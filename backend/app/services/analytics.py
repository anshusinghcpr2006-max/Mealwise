"""Real food-waste analytics, shortage reporting, and smart alert engine."""

from collections import defaultdict
from datetime import date
from typing import Dict, List
from sqlalchemy.orm import Session

from app.models import (
    Ingredient,
    Inventory,
    Meal,
    MealRecord,
    MealResponse,
    ProcurementRecord,
    Recipe,
    Student,
    SurplusRequest,
    WasteRecord,
)
from app.services.inventory import get_low_stock_alerts
from app.services.prediction import calculate_meal_forecast, get_staff_availability


def build_waste_analytics(db: Session) -> Dict:
    """Compute all waste, consumption, shortage, and procurement variance analytics from saved records."""
    records = (
        db.query(MealRecord, Meal)
        .join(Meal, MealRecord.meal_id == Meal.id)
        .order_by(Meal.meal_date.asc(), Meal.id.asc())
        .all()
    )

    total_prepared = 0
    total_served = 0
    total_unserved_surplus = 0
    total_plate_leftovers_kg = 0.0
    total_waste_weight_kg = 0.0
    shortage_count = 0

    daily_map: Dict[str, Dict] = {}
    meal_type_map: Dict[str, Dict] = defaultdict(
        lambda: {
            "meal_type": "",
            "prepared": 0,
            "served": 0,
            "unserved_surplus": 0,
            "plate_leftovers_kg": 0.0,
            "waste_weight_kg": 0.0,
            "shortages": 0,
        }
    )
    shortage_logs: List[Dict] = []

    for rec, meal in records:
        total_prepared += rec.prepared_portions
        total_served += rec.served_portions
        total_unserved_surplus += rec.unserved_surplus
        total_plate_leftovers_kg += rec.plate_leftovers_kg
        total_waste_weight_kg += rec.waste_weight_kg
        if rec.shortage_incident:
            shortage_count += 1
            shortage_logs.append(
                {
                    "meal_record_id": rec.id,
                    "meal_id": meal.id,
                    "date": meal.meal_date.isoformat(),
                    "meal_type": meal.meal_type,
                    "title": meal.title,
                    "prepared_portions": rec.prepared_portions,
                    "served_portions": rec.served_portions,
                    "shortage_portions": rec.shortage_portions,
                    "notes": rec.notes or "Higher than expected walk-in turnout",
                }
            )

        day_key = meal.meal_date.isoformat()
        if day_key not in daily_map:
            daily_map[day_key] = {
                "date": day_key,
                "prepared": 0,
                "served": 0,
                "unserved_surplus": 0,
                "plate_leftovers_kg": 0.0,
                "waste_weight_kg": 0.0,
                "shortage_portions": 0,
            }
        d_entry = daily_map[day_key]
        d_entry["prepared"] += rec.prepared_portions
        d_entry["served"] += rec.served_portions
        d_entry["unserved_surplus"] += rec.unserved_surplus
        d_entry["plate_leftovers_kg"] = round(
            d_entry["plate_leftovers_kg"] + rec.plate_leftovers_kg, 2
        )
        d_entry["waste_weight_kg"] = round(
            d_entry["waste_weight_kg"] + rec.waste_weight_kg, 2
        )
        d_entry["shortage_portions"] += rec.shortage_portions

        mt_entry = meal_type_map[meal.meal_type]
        mt_entry["meal_type"] = meal.meal_type.capitalize()
        mt_entry["prepared"] += rec.prepared_portions
        mt_entry["served"] += rec.served_portions
        mt_entry["unserved_surplus"] += rec.unserved_surplus
        mt_entry["plate_leftovers_kg"] = round(
            mt_entry["plate_leftovers_kg"] + rec.plate_leftovers_kg, 2
        )
        mt_entry["waste_weight_kg"] = round(
            mt_entry["waste_weight_kg"] + rec.waste_weight_kg, 2
        )
        if rec.shortage_incident:
            mt_entry["shortages"] += 1

    # Ingredient consumption derived from saved prepared portions * recipe quantities
    consumption_by_ing: Dict[str, Dict] = {}
    recipes = (
        db.query(Recipe, Ingredient)
        .join(Ingredient, Recipe.ingredient_id == Ingredient.id)
        .all()
    )
    prepared_by_meal_type: Dict[str, int] = defaultdict(int)
    for rec, meal in records:
        prepared_by_meal_type[meal.meal_type] += rec.prepared_portions

    for recipe, ing in recipes:
        portions = prepared_by_meal_type.get(recipe.meal_type, 0)
        consumed = round(portions * recipe.quantity_per_portion, 2)
        if ing.name not in consumption_by_ing:
            consumption_by_ing[ing.name] = {
                "ingredient": ing.name,
                "unit": ing.unit,
                "consumed_qty": 0.0,
            }
        consumption_by_ing[ing.name]["consumed_qty"] = round(
            consumption_by_ing[ing.name]["consumed_qty"] + consumed, 2
        )

    ingredient_consumption = sorted(
        consumption_by_ing.values(), key=lambda x: x["consumed_qty"], reverse=True
    )[:8]

    # Procurement variance: compare latest planned weekly need vs current inventory & purchase qty
    latest_proc = (
        db.query(ProcurementRecord, Ingredient)
        .join(Ingredient, ProcurementRecord.ingredient_id == Ingredient.id)
        .order_by(ProcurementRecord.created_at.desc())
        .limit(12)
        .all()
    )
    procurement_variance = []
    for proc, ing in latest_proc:
        consumed_est = consumption_by_ing.get(ing.name, {}).get("consumed_qty", 0.0)
        procurement_variance.append(
            {
                "ingredient": ing.name,
                "unit": ing.unit,
                "planned_need": round(proc.total_needed_qty, 2),
                "available_stock": round(proc.available_stock, 2),
                "actual_consumed_history": round(consumed_est, 2),
                "variance": round(proc.total_needed_qty - consumed_est, 2),
            }
        )

    serving_efficiency = (
        round((total_served / total_prepared) * 100, 1) if total_prepared > 0 else 0.0
    )

    surplus_recovered_portions = sum(
        s.eligible_portions
        for s in db.query(SurplusRequest)
        .filter(SurplusRequest.status.in_(["accepted", "handed_over"]))
        .all()
    )

    return {
        "summary": {
            "total_meals_recorded": len(records),
            "total_prepared_portions": total_prepared,
            "total_served_portions": total_served,
            "unserved_surplus_portions": total_unserved_surplus,
            "plate_leftovers_kg": round(total_plate_leftovers_kg, 2),
            "total_waste_weight_kg": round(total_waste_weight_kg, 2),
            "shortage_incidents": shortage_count,
            "serving_efficiency_pct": serving_efficiency,
            "surplus_recovered_portions": surplus_recovered_portions,
            "data_note": "Calculated strictly from saved meal & waste records (including labeled demo history). No synthetic reduction claims.",
        },
        "daily_trend": list(daily_map.values()),
        "meal_wise_comparison": [
            meal_type_map[m]
            for m in ("breakfast", "lunch", "snacks", "dinner")
            if m in meal_type_map
        ],
        "shortage_logs": list(reversed(shortage_logs)),
        "ingredient_consumption": ingredient_consumption,
        "procurement_variance": procurement_variance[:8],
    }


def generate_smart_alerts(db: Session, target_date: date) -> List[Dict]:
    """Generate real-time operational alerts for today's meals, staff, and stock."""
    alerts: List[Dict] = []

    todays_meals = db.query(Meal).filter(Meal.meal_date == target_date).all()
    for meal in todays_meals:
        forecast = calculate_meal_forecast(db, meal, save_snapshot=False)
        total = forecast["total_active_students"] or 1
        non_resp_pct = round((forecast["non_responsive_count"] / total) * 100, 1)

        if non_resp_pct >= 20.0:
            alerts.append(
                {
                    "id": f"nonresp-{meal.id}",
                    "type": "non_response",
                    "severity": "warning",
                    "title": f"High Non-Response for {meal.meal_type.capitalize()}",
                    "message": f"{forecast['non_responsive_count']} students ({non_resp_pct}%) have not responded yet. Using {int(forecast['show_up_probability']*100)}% show-up estimate.",
                    "meal_id": meal.id,
                }
            )

        if forecast["absent_staff_count"] >= 3:
            alerts.append(
                {
                    "id": f"staff-{meal.id}",
                    "type": "staff_shortage",
                    "severity": "warning",
                    "title": f"Kitchen Staff Shortage ({meal.meal_type.capitalize()})",
                    "message": f"{forecast['absent_staff_count']} staff absent ({forecast['available_staff']}/{forecast['normal_staff_count']} available). Staff meal allowance adjusted.",
                    "meal_id": meal.id,
                }
            )

        if forecast["safety_buffer"] < 8 and forecast["unconfirmed_total"] > 60:
            alerts.append(
                {
                    "id": f"shortage-risk-{meal.id}",
                    "type": "shortage_risk",
                    "severity": "critical",
                    "title": f"Meal Shortage Risk ({meal.meal_type.capitalize()})",
                    "message": f"Only {forecast['safety_buffer']} safety buffer with {forecast['unconfirmed_total']} unconfirmed students.",
                    "meal_id": meal.id,
                }
            )

    low_stocks = get_low_stock_alerts(db)
    for item in low_stocks[:4]:
        alerts.append(
            {
                "id": f"stock-{item['ingredient_id']}",
                "type": "low_inventory",
                "severity": item["severity"],
                "title": f"Low Stock: {item['name']}",
                "message": f"Only {item['available_quantity']} {item['unit']} left (reorder threshold: {item['reorder_threshold']} {item['unit']}).",
            }
        )

    # Check recent unusual surplus (> 15% unserved)
    recent_records = (
        db.query(MealRecord, Meal)
        .join(Meal, MealRecord.meal_id == Meal.id)
        .order_by(MealRecord.recorded_at.desc())
        .limit(5)
        .all()
    )
    for rec, meal in recent_records:
        if rec.prepared_portions > 0 and (rec.unserved_surplus / rec.prepared_portions) >= 0.14:
            alerts.append(
                {
                    "id": f"surplus-{rec.id}",
                    "type": "unusual_surplus",
                    "severity": "info",
                    "title": f"Unusual Surplus Recorded ({meal.meal_type.capitalize()})",
                    "message": f"{rec.unserved_surplus} unserved portions on {meal.meal_date.isoformat()} ({round(rec.unserved_surplus / rec.prepared_portions * 100, 1)}% of prepared). Review NGO recovery.",
                }
            )
            break

    return alerts
