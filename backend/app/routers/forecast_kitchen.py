"""Demand forecasting, What-If simulator, staff management, and kitchen operations APIs."""

from datetime import date, datetime
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import (
    Meal,
    MealRecord,
    Staff,
    StaffAbsence,
    SystemSetting,
    WasteRecord,
)
from app.schemas import (
    ForecastCalculateRequest,
    ForecastResult,
    MealRecordCreate,
    SettingsUpdate,
    StaffAbsenceCreate,
)
from app.services.inventory import calculate_meal_ingredient_needs
from app.services.prediction import calculate_meal_forecast, get_setting_value

router = APIRouter(prefix="/api", tags=["Forecast, Staff & Kitchen"])


@router.get("/forecast/{meal_id}", response_model=ForecastResult)
def get_meal_forecast(meal_id: int, db: Session = Depends(get_db)):
    meal = db.query(Meal).filter(Meal.id == meal_id).first()
    if not meal:
        raise HTTPException(status_code=404, detail="Meal not found")
    return calculate_meal_forecast(db, meal, save_snapshot=False)


@router.post("/forecast/calculate", response_model=ForecastResult)
def calculate_or_simulate_forecast(
    payload: ForecastCalculateRequest, db: Session = Depends(get_db)
):
    meal = db.query(Meal).filter(Meal.id == payload.meal_id).first()
    if not meal:
        raise HTTPException(status_code=404, detail="Meal not found")
    return calculate_meal_forecast(
        db,
        meal,
        override_confirmed=payload.override_confirmed,
        override_unconfirmed=payload.override_unconfirmed,
        override_show_up_rate=payload.override_show_up_rate,
        override_absent_staff=payload.override_absent_staff,
        override_safety_buffer=payload.override_safety_buffer,
        save_snapshot=payload.save_snapshot,
    )


@router.get("/staff")
def list_staff_and_absences(
    target_date: Optional[date] = Query(default=None),
    db: Session = Depends(get_db),
):
    d = target_date or date.today()
    staff_list = db.query(Staff).filter(Staff.is_active.is_(True)).order_by(Staff.id.asc()).all()
    absences = (
        db.query(StaffAbsence, Staff)
        .join(Staff, StaffAbsence.staff_id == Staff.id)
        .filter(StaffAbsence.absence_date == d)
        .all()
    )
    normal_staff_count = int(float(get_setting_value(db, "normal_staff_count", "20")))
    return {
        "date": d.isoformat(),
        "normal_staff_count": normal_staff_count,
        "staff": [
            {
                "id": s.id,
                "staff_code": s.staff_code,
                "name": s.name,
                "role": s.role,
                "is_active": s.is_active,
            }
            for s in staff_list
        ],
        "absences": [
            {
                "id": a.id,
                "staff_id": a.staff_id,
                "staff_name": st.name,
                "staff_code": st.staff_code,
                "absence_date": a.absence_date.isoformat(),
                "meal_type": a.meal_type,
                "reason": a.reason,
            }
            for a, st in absences
        ],
    }


@router.post("/staff/absence", status_code=201)
def record_staff_absence(payload: StaffAbsenceCreate, db: Session = Depends(get_db)):
    staff_member = db.query(Staff).filter(Staff.id == payload.staff_id, Staff.is_active.is_(True)).first()
    if not staff_member:
        raise HTTPException(status_code=404, detail="Staff member not found")

    existing = (
        db.query(StaffAbsence)
        .filter(
            StaffAbsence.staff_id == payload.staff_id,
            StaffAbsence.absence_date == payload.absence_date,
            StaffAbsence.meal_type == payload.meal_type,
        )
        .first()
    )
    if existing:
        raise HTTPException(status_code=400, detail="Absence already recorded for this staff member and meal")

    absence = StaffAbsence(
        staff_id=payload.staff_id,
        absence_date=payload.absence_date,
        meal_type=payload.meal_type,
        reason=payload.reason,
    )
    db.add(absence)
    db.commit()
    db.refresh(absence)

    # Recalculate affected meals for that date
    affected_meals = db.query(Meal).filter(Meal.meal_date == payload.absence_date).all()
    for meal in affected_meals:
        if payload.meal_type in ("all", meal.meal_type):
            calculate_meal_forecast(db, meal, save_snapshot=True)

    return {
        "message": f"Absence recorded for {staff_member.name} ({payload.meal_type})",
        "id": absence.id,
    }


@router.delete("/staff/absence/{absence_id}")
def delete_staff_absence(absence_id: int, db: Session = Depends(get_db)):
    absence = db.query(StaffAbsence).filter(StaffAbsence.id == absence_id).first()
    if not absence:
        raise HTTPException(status_code=404, detail="Staff absence record not found")
    target_date = absence.absence_date
    db.delete(absence)
    db.commit()

    for meal in db.query(Meal).filter(Meal.meal_date == target_date).all():
        calculate_meal_forecast(db, meal, save_snapshot=True)
    return {"message": "Staff absence removed and forecasts updated"}


@router.get("/settings")
def get_settings(db: Session = Depends(get_db)):
    return {
        "normal_staff_count": int(float(get_setting_value(db, "normal_staff_count", "20"))),
        "default_safety_buffer": int(float(get_setting_value(db, "default_safety_buffer", "10"))),
        "default_show_up_rate": float(get_setting_value(db, "default_show_up_rate", "0.60")),
        "hostel_name": get_setting_value(db, "hostel_name", "Nilgiri Hostel"),
    }


@router.put("/settings")
def update_settings(payload: SettingsUpdate, db: Session = Depends(get_db)):
    updates = {}
    if payload.normal_staff_count is not None:
        updates["normal_staff_count"] = str(payload.normal_staff_count)
    if payload.default_safety_buffer is not None:
        updates["default_safety_buffer"] = str(payload.default_safety_buffer)
    if payload.default_show_up_rate is not None:
        updates["default_show_up_rate"] = str(payload.default_show_up_rate)

    for key, val in updates.items():
        row = db.query(SystemSetting).filter(SystemSetting.key == key).first()
        if row:
            row.value = val
        else:
            db.add(SystemSetting(key=key, value=val))
    db.commit()

    today = date.today()
    for meal in db.query(Meal).filter(Meal.meal_date == today).all():
        if payload.default_safety_buffer is not None:
            meal.safety_buffer = payload.default_safety_buffer
        calculate_meal_forecast(db, meal, save_snapshot=True)
    db.commit()

    return get_settings(db)


@router.get("/kitchen/dashboard")
def get_kitchen_dashboard(
    meal_id: Optional[int] = Query(default=None),
    meal_type: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
):
    """Kitchen-first dashboard payload with prominent portion recommendation, ingredients, and outcomes."""
    today = date.today()
    order_map = {"breakfast": 1, "lunch": 2, "snacks": 3, "dinner": 4}
    todays_meals = db.query(Meal).filter(Meal.meal_date == today).all()
    todays_meals.sort(key=lambda m: order_map.get(m.meal_type, 99))

    if not todays_meals:
        raise HTTPException(status_code=404, detail="No meals scheduled for today")

    selected_meal = None
    if meal_id:
        selected_meal = db.query(Meal).filter(Meal.id == meal_id).first()
    elif meal_type:
        selected_meal = next((m for m in todays_meals if m.meal_type == meal_type), None)

    if not selected_meal:
        # Default to Lunch for immediate demo impact ("PREPARE 290 PORTIONS"), or first available
        selected_meal = next((m for m in todays_meals if m.meal_type == "lunch"), todays_meals[0])

    forecast = calculate_meal_forecast(db, selected_meal, save_snapshot=False)
    ingredient_needs = calculate_meal_ingredient_needs(
        db, selected_meal.meal_type, forecast["predicted_portions"]
    )
    actual_record = (
        db.query(MealRecord)
        .filter(MealRecord.meal_id == selected_meal.id)
        .order_by(MealRecord.recorded_at.desc())
        .first()
    )

    recent_shortages = (
        db.query(MealRecord, Meal)
        .join(Meal, MealRecord.meal_id == Meal.id)
        .filter(MealRecord.shortage_incident.is_(True))
        .order_by(Meal.meal_date.desc())
        .limit(5)
        .all()
    )

    return {
        "today_date": today.isoformat(),
        "available_meals": [
            {
                "id": m.id,
                "meal_type": m.meal_type,
                "title": m.title,
                "service_window": m.service_window,
                "status": m.status,
            }
            for m in todays_meals
        ],
        "selected_meal": {
            "id": selected_meal.id,
            "meal_date": selected_meal.meal_date.isoformat(),
            "meal_type": selected_meal.meal_type,
            "title": selected_meal.title,
            "service_window": selected_meal.service_window,
            "status": selected_meal.status,
            "menu_items": [i.item_name for i in selected_meal.menu_items],
        },
        "recommendation": {
            "headline": f"PREPARE {forecast['predicted_portions']} PORTIONS",
            "predicted_portions": forecast["predicted_portions"],
            "confirmed_students": forecast["confirmed_count"],
            "estimated_unconfirmed_students": round(forecast["estimated_unconfirmed_showups"], 1),
            "unconfirmed_pool": forecast["unconfirmed_total"],
            "show_up_probability": forecast["show_up_probability"],
            "staff_meal_count": forecast["available_staff"],
            "safety_buffer": forecast["safety_buffer"],
            "veg_portions": forecast["veg_portions"],
            "non_veg_portions": forecast["non_veg_portions"],
            "formula_text": forecast["formula_text"],
        },
        "ingredient_requirements": ingredient_needs,
        "actual_record": {
            "id": actual_record.id,
            "prepared_portions": actual_record.prepared_portions,
            "served_portions": actual_record.served_portions,
            "unserved_surplus": actual_record.unserved_surplus,
            "plate_leftovers_kg": actual_record.plate_leftovers_kg,
            "waste_weight_kg": actual_record.waste_weight_kg,
            "shortage_incident": actual_record.shortage_incident,
            "shortage_portions": actual_record.shortage_portions,
            "notes": actual_record.notes,
            "recorded_at": actual_record.recorded_at.isoformat(),
        }
        if actual_record
        else None,
        "recent_shortages": [
            {
                "date": m.meal_date.isoformat(),
                "meal_type": m.meal_type,
                "shortage_portions": r.shortage_portions,
                "notes": r.notes,
            }
            for r, m in recent_shortages
        ],
    }


@router.post("/meal-records", status_code=201)
def record_actual_meal_results(payload: MealRecordCreate, db: Session = Depends(get_db)):
    """Record actual prepared, served, surplus, plate leftovers, and shortage incidents."""
    meal = db.query(Meal).filter(Meal.id == payload.meal_id).first()
    if not meal:
        raise HTTPException(status_code=404, detail="Invalid meal ID")

    if payload.served_portions > payload.prepared_portions and not payload.shortage_incident:
        raise HTTPException(
            status_code=400,
            detail="Served portions cannot exceed prepared portions unless recording a shortage incident",
        )

    effective_served = min(payload.prepared_portions, payload.served_portions)
    unserved_surplus = max(0, payload.prepared_portions - effective_served)

    if payload.waste_weight_kg is not None:
        total_waste_kg = payload.waste_weight_kg
    else:
        total_waste_kg = round(payload.plate_leftovers_kg + unserved_surplus * 0.35, 2)

    if total_waste_kg < payload.plate_leftovers_kg:
        raise HTTPException(
            status_code=400,
            detail="Total waste weight cannot be less than plate leftovers weight",
        )

    rec = MealRecord(
        meal_id=payload.meal_id,
        prepared_portions=payload.prepared_portions,
        served_portions=effective_served,
        veg_prepared=payload.veg_prepared or effective_served,
        non_veg_prepared=payload.non_veg_prepared,
        unserved_surplus=unserved_surplus,
        plate_leftovers_kg=round(payload.plate_leftovers_kg, 2),
        waste_weight_kg=round(total_waste_kg, 2),
        shortage_incident=payload.shortage_incident,
        shortage_portions=payload.shortage_portions if payload.shortage_incident else 0,
        notes=payload.notes,
        recorded_by=payload.recorded_by,
        is_demo_data=False,
        recorded_at=datetime.utcnow(),
    )
    db.add(rec)
    db.flush()

    if unserved_surplus > 0:
        db.add(
            WasteRecord(
                meal_record_id=rec.id,
                meal_id=meal.id,
                waste_type="unserved_surplus",
                portions_wasted=unserved_surplus,
                weight_kg=round(unserved_surplus * 0.35, 2),
                reason="Unserved kitchen surplus (eligible for safety-checked NGO recovery)",
                is_demo_data=False,
            )
        )
    if payload.plate_leftovers_kg > 0:
        db.add(
            WasteRecord(
                meal_record_id=rec.id,
                meal_id=meal.id,
                waste_type="plate_leftovers",
                portions_wasted=0,
                weight_kg=round(payload.plate_leftovers_kg, 2),
                reason="Plate scrapings (strictly ineligible for donation)",
                is_demo_data=False,
            )
        )

    meal.status = "completed"
    db.commit()
    db.refresh(rec)

    return {
        "message": "Actual meal results recorded and analytics updated",
        "record": {
            "id": rec.id,
            "meal_id": rec.meal_id,
            "prepared_portions": rec.prepared_portions,
            "served_portions": rec.served_portions,
            "unserved_surplus": rec.unserved_surplus,
            "plate_leftovers_kg": rec.plate_leftovers_kg,
            "waste_weight_kg": rec.waste_weight_kg,
            "shortage_incident": rec.shortage_incident,
            "shortage_portions": rec.shortage_portions,
        },
    }
