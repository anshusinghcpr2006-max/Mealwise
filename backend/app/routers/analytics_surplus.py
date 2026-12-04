"""Warden overview, waste analytics, smart alerts, and simulated NGO food recovery endpoints."""

from datetime import date, datetime, timedelta
import io
from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
import pandas as pd
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Meal, MealRecord, NGOPartner, Student, SurplusRequest
from app.schemas import SurplusAction, SurplusCreate
from app.services.analytics import build_waste_analytics, generate_smart_alerts
from app.services.prediction import calculate_meal_forecast, get_staff_availability

router = APIRouter(prefix="/api", tags=["Analytics, Alerts & Surplus Recovery"])


@router.get("/analytics")
def get_analytics(db: Session = Depends(get_db)):
    return build_waste_analytics(db)


@router.get("/analytics/export")
def export_analytics_csv(db: Session = Depends(get_db)):
    analytics = build_waste_analytics(db)
    df = pd.DataFrame(analytics["daily_trend"])
    stream = io.StringIO()
    df.to_csv(stream, index=False)
    stream.seek(0)
    return StreamingResponse(
        iter([stream.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=mealwise_waste_analytics.csv"},
    )


@router.get("/alerts")
def get_smart_alerts(db: Session = Depends(get_db)):
    return {"date": date.today().isoformat(), "alerts": generate_smart_alerts(db, date.today())}


@router.get("/warden/overview")
def get_warden_overview(db: Session = Depends(get_db)):
    today = date.today()
    total_students = db.query(Student).filter(Student.is_active.is_(True)).count()
    order_map = {"breakfast": 1, "lunch": 2, "snacks": 3, "dinner": 4}
    meals = db.query(Meal).filter(Meal.meal_date == today).all()
    meals.sort(key=lambda m: order_map.get(m.meal_type, 99))

    forecasts = []
    for m in meals:
        fc = calculate_meal_forecast(db, m, save_snapshot=False)
        forecasts.append(
            {
                **fc,
                "title": m.title,
                "service_window": m.service_window,
                "status": m.status,
            }
        )

    normal_staff, absent_staff, available_staff = get_staff_availability(db, today, "lunch")
    alerts = generate_smart_alerts(db, today)
    analytics = build_waste_analytics(db)

    return {
        "date": today.isoformat(),
        "total_students": total_students,
        "staff_summary": {
            "normal_staff": normal_staff,
            "absent_today_lunch": absent_staff,
            "available_lunch": available_staff,
        },
        "todays_forecasts": forecasts,
        "alerts": alerts,
        "shortage_logs": analytics["shortage_logs"][:5],
        "waste_summary": analytics["summary"],
    }


@router.get("/surplus")
def list_surplus_and_ngos(db: Session = Depends(get_db)):
    """Return NGO partners, eligible unserved meal records, and active/past surplus requests."""
    partners = db.query(NGOPartner).order_by(NGOPartner.id.asc()).all()
    requests = (
        db.query(SurplusRequest, Meal, NGOPartner)
        .join(Meal, SurplusRequest.meal_id == Meal.id)
        .outerjoin(NGOPartner, SurplusRequest.ngo_partner_id == NGOPartner.id)
        .order_by(SurplusRequest.created_at.desc())
        .all()
    )

    # Meal records with unserved surplus >= 5 portions that haven't been fully donated yet
    already_requested_record_ids = {req.meal_record_id for req, _, _ in requests}
    eligible_records = (
        db.query(MealRecord, Meal)
        .join(Meal, MealRecord.meal_id == Meal.id)
        .filter(MealRecord.unserved_surplus >= 5)
        .order_by(Meal.meal_date.desc(), MealRecord.id.desc())
        .limit(12)
        .all()
    )

    return {
        "food_safety_notice": "Simulated workflow only: Plate leftovers are strictly ineligible. Only hygienically stored, unserved surplus meeting FSSAI handling guidelines may be listed.",
        "partners": [
            {
                "id": p.id,
                "name": p.name,
                "contact_person": p.contact_person,
                "phone": p.phone,
                "area": p.area,
                "fssai_verified_partner": p.fssai_verified_partner,
                "vehicle_type": p.vehicle_type,
            }
            for p in partners
        ],
        "eligible_unserved_records": [
            {
                "meal_record_id": rec.id,
                "meal_id": meal.id,
                "meal_date": meal.meal_date.isoformat(),
                "meal_type": meal.meal_type,
                "title": meal.title,
                "unserved_surplus_portions": rec.unserved_surplus,
                "estimated_weight_kg": round(rec.unserved_surplus * 0.35, 2),
                "already_listed": rec.id in already_requested_record_ids,
            }
            for rec, meal in eligible_records
        ],
        "requests": [
            {
                "id": req.id,
                "meal_record_id": req.meal_record_id,
                "meal_id": req.meal_id,
                "meal_date": meal.meal_date.isoformat(),
                "meal_type": meal.meal_type,
                "ngo_partner_id": req.ngo_partner_id,
                "ngo_name": ngo.name if ngo else "Unassigned NGO Partner",
                "ngo_contact": ngo.contact_person if ngo else None,
                "food_description": req.food_description,
                "eligible_portions": req.eligible_portions,
                "estimated_weight_kg": req.estimated_weight_kg,
                "safety_confirmed": req.safety_confirmed,
                "pickup_deadline": req.pickup_deadline.isoformat(),
                "status": req.status,
                "handover_notes": req.handover_notes,
                "handed_over_at": req.handed_over_at.isoformat() if req.handed_over_at else None,
                "is_demo_data": req.is_demo_data,
            }
            for req, meal, ngo in requests
        ],
    }


@router.post("/surplus", status_code=201)
def create_surplus_request(payload: SurplusCreate, db: Session = Depends(get_db)):
    if not payload.safety_confirmed:
        raise HTTPException(
            status_code=400,
            detail="Food safety confirmation required: only hygienically handled, unserved surplus (never plate leftovers) is eligible.",
        )

    meal_record = (
        db.query(MealRecord).filter(MealRecord.id == payload.meal_record_id).first()
    )
    if not meal_record:
        raise HTTPException(status_code=404, detail="Meal record not found")

    if meal_record.unserved_surplus <= 0:
        raise HTTPException(
            status_code=400,
            detail="This meal record has 0 unserved surplus portions. Plate leftovers cannot be donated.",
        )

    if payload.eligible_portions > meal_record.unserved_surplus:
        raise HTTPException(
            status_code=400,
            detail=f"Excessive surplus value: requested {payload.eligible_portions} portions, but only {meal_record.unserved_surplus} unserved portions exist.",
        )

    ngo_id = payload.ngo_partner_id
    if ngo_id:
        ngo = db.query(NGOPartner).filter(NGOPartner.id == ngo_id).first()
        if not ngo:
            raise HTTPException(status_code=404, detail="NGO partner not found")

    req = SurplusRequest(
        meal_record_id=meal_record.id,
        meal_id=meal_record.meal_id,
        ngo_partner_id=ngo_id,
        food_description=payload.food_description.strip(),
        eligible_portions=payload.eligible_portions,
        estimated_weight_kg=round(payload.estimated_weight_kg, 2),
        safety_confirmed=True,
        pickup_deadline=datetime.now() + timedelta(hours=payload.pickup_hours_from_now),
        status="available",
        is_demo_data=False,
    )
    db.add(req)
    db.commit()
    db.refresh(req)
    return {"message": "Eligible unserved surplus listed for NGO recovery", "id": req.id}


@router.post("/surplus/{surplus_id}/accept")
def accept_surplus_request(
    surplus_id: int,
    payload: SurplusAction = SurplusAction(),
    db: Session = Depends(get_db),
):
    req = db.query(SurplusRequest).filter(SurplusRequest.id == surplus_id).first()
    if not req:
        raise HTTPException(status_code=404, detail="Surplus request not found")
    if req.status != "available":
        raise HTTPException(status_code=400, detail=f"Cannot accept request in '{req.status}' state")

    if payload.ngo_partner_id:
        ngo = db.query(NGOPartner).filter(NGOPartner.id == payload.ngo_partner_id).first()
        if not ngo:
            raise HTTPException(status_code=404, detail="NGO partner not found")
        req.ngo_partner_id = ngo.id
    elif not req.ngo_partner_id:
        first_ngo = db.query(NGOPartner).first()
        if first_ngo:
            req.ngo_partner_id = first_ngo.id

    req.status = "accepted"
    db.commit()
    return {"message": "Surplus request accepted by NGO partner", "status": req.status}


@router.post("/surplus/{surplus_id}/reject")
def reject_surplus_request(surplus_id: int, db: Session = Depends(get_db)):
    req = db.query(SurplusRequest).filter(SurplusRequest.id == surplus_id).first()
    if not req:
        raise HTTPException(status_code=404, detail="Surplus request not found")
    if req.status not in ("available", "accepted"):
        raise HTTPException(status_code=400, detail=f"Cannot reject request in '{req.status}' state")
    req.status = "rejected"
    db.commit()
    return {"message": "Surplus request marked rejected", "status": req.status}


@router.post("/surplus/{surplus_id}/handover")
def confirm_surplus_handover(
    surplus_id: int,
    payload: SurplusAction = SurplusAction(),
    db: Session = Depends(get_db),
):
    req = db.query(SurplusRequest).filter(SurplusRequest.id == surplus_id).first()
    if not req:
        raise HTTPException(status_code=404, detail="Surplus request not found")
    if req.status != "accepted":
        raise HTTPException(
            status_code=400,
            detail="Surplus request must be accepted by an NGO partner before handover confirmation",
        )
    req.status = "handed_over"
    req.handed_over_at = datetime.utcnow()
    req.handover_notes = payload.handover_notes or "Hygienically packed & handed over within pickup window."
    db.commit()
    return {"message": "Surplus food handover confirmed", "status": req.status}
