"""Inventory, recipe requirements, and holiday-aware weekly procurement engine."""

from datetime import date, timedelta
from typing import Dict, List, Optional
from sqlalchemy.orm import Session

from app.models import (
    HolidayCalendar,
    Ingredient,
    Inventory,
    Meal,
    ProcurementRecord,
    Recipe,
)


def calculate_meal_ingredient_needs(
    db: Session, meal_type: str, planned_portions: int
) -> List[Dict]:
    """Compute ingredient needs and stock shortfalls for a single meal."""
    recipes = (
        db.query(Recipe, Ingredient, Inventory)
        .join(Ingredient, Recipe.ingredient_id == Ingredient.id)
        .outerjoin(Inventory, Inventory.ingredient_id == Ingredient.id)
        .filter(Recipe.meal_type == meal_type)
        .all()
    )

    requirements = []
    for recipe, ingredient, inv in recipes:
        available = inv.available_quantity if inv else 0.0
        needed = round(planned_portions * recipe.quantity_per_portion, 2)
        purchase_qty = round(max(0.0, needed - available), 2)
        is_low_stock = available <= ingredient.reorder_threshold or purchase_qty > 0
        requirements.append(
            {
                "ingredient_id": ingredient.id,
                "ingredient_name": ingredient.name,
                "dish_name": recipe.dish_name,
                "unit": recipe.unit,
                "quantity_per_portion": recipe.quantity_per_portion,
                "planned_portions": planned_portions,
                "needed_quantity": needed,
                "available_stock": round(available, 2),
                "purchase_quantity": purchase_qty,
                "reorder_threshold": ingredient.reorder_threshold,
                "is_low_stock": is_low_stock,
            }
        )
    return requirements


def get_low_stock_alerts(db: Session) -> List[Dict]:
    """Return all ingredients at or below reorder threshold."""
    rows = (
        db.query(Ingredient, Inventory)
        .outerjoin(Inventory, Inventory.ingredient_id == Ingredient.id)
        .all()
    )
    alerts = []
    for ing, inv in rows:
        avail = inv.available_quantity if inv else 0.0
        if avail <= ing.reorder_threshold:
            alerts.append(
                {
                    "ingredient_id": ing.id,
                    "name": ing.name,
                    "unit": ing.unit,
                    "available_quantity": round(avail, 2),
                    "reorder_threshold": ing.reorder_threshold,
                    "severity": "critical" if avail <= ing.reorder_threshold * 0.4 else "warning",
                }
            )
    return alerts


def calculate_weekly_procurement(
    db: Session,
    week_start: Optional[date] = None,
    planned_daily_portions: Optional[Dict[str, int]] = None,
    include_holidays: bool = True,
) -> Dict:
    """Weekly holiday-aware procurement planner (kept separate from daily RSVP forecasting)."""
    start_date = week_start or (date.today() + timedelta(days=1))
    end_date = start_date + timedelta(days=6)

    baseline_portions = planned_daily_portions or {
        "breakfast": 250,
        "lunch": 290,
        "snacks": 220,
        "dinner": 275,
    }

    holidays = (
        db.query(HolidayCalendar)
        .filter(
            HolidayCalendar.holiday_date >= start_date,
            HolidayCalendar.holiday_date <= end_date,
        )
        .all()
    )
    holiday_by_date = {h.holiday_date: h for h in holidays}

    # Check if upcoming meals exist in the calendar window
    scheduled_meals = (
        db.query(Meal)
        .filter(Meal.meal_date >= start_date, Meal.meal_date <= end_date)
        .all()
    )
    meal_lookup = {(m.meal_date, m.meal_type): m for m in scheduled_meals}

    daily_plan = []
    total_portions_by_meal: Dict[str, float] = {
        "breakfast": 0.0,
        "lunch": 0.0,
        "snacks": 0.0,
        "dinner": 0.0,
    }

    for offset in range(7):
        day = start_date + timedelta(days=offset)
        holiday = holiday_by_date.get(day) if include_holidays else None
        is_weekend = day.weekday() in (5, 6)
        day_factor = 1.0
        day_label = "Regular Weekday"

        if holiday:
            day_factor = holiday.attendance_factor
            day_label = f"Holiday: {holiday.name}"
        elif is_weekend:
            day_factor = 0.85
            day_label = "Weekend"

        day_meals = {}
        for meal_type in ("breakfast", "lunch", "snacks", "dinner"):
            scheduled = meal_lookup.get((day, meal_type))
            if scheduled and scheduled.is_holiday and include_holidays and not holiday:
                factor = 0.60
            else:
                factor = day_factor
            portions = int(round(baseline_portions.get(meal_type, 250) * factor))
            total_portions_by_meal[meal_type] += portions
            day_meals[meal_type] = portions

        daily_plan.append(
            {
                "date": day.isoformat(),
                "day_name": day.strftime("%a"),
                "label": day_label,
                "attendance_factor": day_factor,
                "meals": day_meals,
                "total_day_portions": sum(day_meals.values()),
            }
        )

    # Aggregate ingredient requirements from recipes across all 4 meal types
    recipes = db.query(Recipe).all()
    needed_by_ing: Dict[int, float] = {}
    for recipe in recipes:
        meal_portions = total_portions_by_meal.get(recipe.meal_type, 0.0)
        needed_by_ing[recipe.ingredient_id] = needed_by_ing.get(
            recipe.ingredient_id, 0.0
        ) + (meal_portions * recipe.quantity_per_portion)

    ingredients = db.query(Ingredient).all()
    inventories = {inv.ingredient_id: inv.available_quantity for inv in db.query(Inventory).all()}

    # Replace previous plan for the exact week window
    db.query(ProcurementRecord).filter(
        ProcurementRecord.week_start_date == start_date
    ).delete()

    items = []
    total_estimated_cost = 0.0
    holiday_adjusted = len(holidays) > 0 and include_holidays

    for ing in ingredients:
        total_needed = round(needed_by_ing.get(ing.id, 0.0), 2)
        if total_needed <= 0:
            continue
        avail = round(inventories.get(ing.id, 0.0), 2)
        purchase_qty = round(max(0.0, total_needed - avail), 2)
        est_cost = round(purchase_qty * ing.unit_cost_inr, 2)
        total_estimated_cost += est_cost

        rec = ProcurementRecord(
            week_start_date=start_date,
            week_end_date=end_date,
            ingredient_id=ing.id,
            total_needed_qty=total_needed,
            available_stock=avail,
            purchase_qty=purchase_qty,
            estimated_cost_inr=est_cost,
            holiday_adjusted=holiday_adjusted,
            status="planned",
        )
        db.add(rec)
        items.append(
            {
                "ingredient_id": ing.id,
                "ingredient_name": ing.name,
                "category": ing.category,
                "unit": ing.unit,
                "total_needed_qty": total_needed,
                "available_stock": avail,
                "purchase_qty": purchase_qty,
                "unit_cost_inr": ing.unit_cost_inr,
                "estimated_cost_inr": est_cost,
                "status": "Purchase Required" if purchase_qty > 0 else "Sufficient Stock",
            }
        )

    db.commit()
    items.sort(key=lambda x: x["purchase_qty"], reverse=True)

    return {
        "week_start_date": start_date.isoformat(),
        "week_end_date": end_date.isoformat(),
        "holidays_applied": [
            {
                "date": h.holiday_date.isoformat(),
                "name": h.name,
                "attendance_factor": h.attendance_factor,
            }
            for h in holidays
        ]
        if include_holidays
        else [],
        "daily_plan": daily_plan,
        "items": items,
        "total_estimated_cost_inr": round(total_estimated_cost, 2),
        "items_to_purchase_count": sum(1 for i in items if i["purchase_qty"] > 0),
    }
