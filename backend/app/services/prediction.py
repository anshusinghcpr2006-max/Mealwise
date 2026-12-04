"""Explainable Demand Prediction Engine for MealWise.

Implements the transparent formula:
    D = C + (U * P) + S + B
where:
    C = Confirmed student meals (YES)
    U = Unconfirmed student meals (UNSURE + non-responsive; explicit NO excluded)
    P = Historical meal-wise show-up rate (with fallback when data is sparse)
    S = Available kitchen staff after subtracting recorded absences
    B = Configurable safety buffer
"""

from datetime import datetime
import json
from typing import Dict, List, Optional, Tuple
from sqlalchemy.orm import Session

from app.models import (
    Forecast,
    Meal,
    MealRecord,
    MealResponse,
    Menu,
    Staff,
    StaffAbsence,
    Student,
    SystemSetting,
)


def get_setting_value(db: Session, key: str, default: str) -> str:
    row = db.query(SystemSetting).filter(SystemSetting.key == key).first()
    return row.value if row else default


def compute_historical_show_up_rate(
    db: Session, meal_type: str, fallback_rate: float = 0.60
) -> Tuple[float, int, str]:
    """Estimate P using previously saved meal records and responses for this meal type.

    Never claims to be a trained ML model: uses a transparent weighted average of
    observed unconfirmed show-ups across prior completed meals, falling back to
    the configured default when fewer than 2 historical records exist.
    """
    past_records = (
        db.query(MealRecord, Meal)
        .join(Meal, MealRecord.meal_id == Meal.id)
        .filter(Meal.meal_type == meal_type)
        .order_by(Meal.meal_date.desc())
        .limit(14)
        .all()
    )

    if not past_records:
        return round(fallback_rate, 4), 0, "Fallback rate (no historical records yet)"

    total_students = db.query(Student).filter(Student.is_active.is_(True)).count() or 300
    rates: List[float] = []

    for record, past_meal in past_records:
        responses = (
            db.query(MealResponse)
            .filter(MealResponse.meal_id == past_meal.id)
            .all()
        )
        if not responses:
            continue

        confirmed = sum(1 for r in responses if r.response == "YES")
        explicit_no = sum(1 for r in responses if r.response == "NO")
        unconfirmed = max(0, total_students - confirmed - explicit_no)
        if unconfirmed <= 0:
            continue

        # Estimate how many unconfirmed students showed up:
        # served_portions minus confirmed students and staff estimate
        staff_est = 18
        implied_unconfirmed_served = max(0, record.served_portions - confirmed - staff_est)
        observed_rate = min(1.0, max(0.15, implied_unconfirmed_served / unconfirmed))
        rates.append(observed_rate)

    if len(rates) < 2:
        blend = fallback_rate if not rates else (0.7 * fallback_rate + 0.3 * rates[0])
        return (
            round(blend, 4),
            len(rates),
            f"Blended with default fallback ({len(rates)} historical record)",
        )

    avg_rate = sum(rates) / len(rates)
    # Smooth slightly toward fallback if sample is small (<5)
    if len(rates) < 5:
        avg_rate = 0.75 * avg_rate + 0.25 * fallback_rate
    return (
        round(avg_rate, 4),
        len(rates),
        f"Historical average from {len(rates)} past {meal_type} records",
    )


def get_staff_availability(db: Session, target_date, meal_type: str) -> Tuple[int, int, int]:
    """Return (normal_staff_count, absent_staff_count, available_staff)."""
    setting_staff = int(float(get_setting_value(db, "normal_staff_count", "20")))
    active_staff_rows = db.query(Staff).filter(Staff.is_active.is_(True)).count()
    normal_staff = setting_staff if setting_staff > 0 else active_staff_rows

    absences = (
        db.query(StaffAbsence)
        .filter(
            StaffAbsence.absence_date == target_date,
            StaffAbsence.meal_type.in_(["all", meal_type]),
        )
        .all()
    )
    unique_absent_ids = {a.staff_id for a in absences}
    absent_count = min(normal_staff, len(unique_absent_ids))
    available = max(0, normal_staff - absent_count)
    return normal_staff, absent_count, available


def calculate_meal_forecast(
    db: Session,
    meal: Meal,
    override_confirmed: Optional[int] = None,
    override_unconfirmed: Optional[int] = None,
    override_show_up_rate: Optional[float] = None,
    override_absent_staff: Optional[int] = None,
    override_safety_buffer: Optional[int] = None,
    save_snapshot: bool = False,
) -> Dict:
    """Compute explainable demand prediction D = C + (U * P) + S + B."""
    active_students = db.query(Student).filter(Student.is_active.is_(True)).all()
    total_active = len(active_students)
    student_map = {s.id: s for s in active_students}

    responses = db.query(MealResponse).filter(MealResponse.meal_id == meal.id).all()
    resp_by_student = {r.student_id: r for r in responses if r.student_id in student_map}

    confirmed_resps = [r for r in resp_by_student.values() if r.response == "YES"]
    unsure_resps = [r for r in resp_by_student.values() if r.response == "UNSURE"]
    no_resps = [r for r in resp_by_student.values() if r.response == "NO"]

    confirmed_count = len(confirmed_resps)
    unsure_count = len(unsure_resps)
    explicit_no_count = len(no_resps)
    non_responsive_students = [
        s for sid, s in student_map.items() if sid not in resp_by_student
    ]
    non_responsive_count = len(non_responsive_students)
    unconfirmed_total = unsure_count + non_responsive_count

    is_simulation = any(
        v is not None
        for v in (
            override_confirmed,
            override_unconfirmed,
            override_show_up_rate,
            override_absent_staff,
            override_safety_buffer,
        )
    )

    if override_confirmed is not None:
        confirmed_count = override_confirmed
    if override_unconfirmed is not None:
        unconfirmed_total = override_unconfirmed

    fallback_rate = float(get_setting_value(db, "default_show_up_rate", "0.60"))
    learned_rate, sample_size, rate_source = compute_historical_show_up_rate(
        db, meal.meal_type, fallback_rate=fallback_rate
    )

    if override_show_up_rate is not None:
        show_up_probability = round(override_show_up_rate, 4)
        rate_note = "Manual what-if override"
    elif meal.override_show_up_rate is not None:
        show_up_probability = round(meal.override_show_up_rate, 4)
        rate_note = "Warden configured rate for this meal"
    else:
        show_up_probability = learned_rate
        rate_note = rate_source

    normal_staff, db_absent_staff, _ = get_staff_availability(
        db, meal.meal_date, meal.meal_type
    )
    absent_staff = (
        min(normal_staff, override_absent_staff)
        if override_absent_staff is not None
        else db_absent_staff
    )
    available_staff = max(0, normal_staff - absent_staff)

    default_buffer = int(float(get_setting_value(db, "default_safety_buffer", "10")))
    safety_buffer = (
        override_safety_buffer
        if override_safety_buffer is not None
        else (meal.safety_buffer if meal.safety_buffer is not None else default_buffer)
    )

    estimated_unconfirmed_showups = round(unconfirmed_total * show_up_probability, 2)
    predicted_portions = int(
        round(confirmed_count + estimated_unconfirmed_showups + available_staff + safety_buffer)
    )

    # Veg / Non-Veg Split
    has_non_veg_menu = (
        db.query(Menu)
        .filter(
            Menu.meal_id == meal.id,
            Menu.diet_type.in_(["non_veg", "both"]),
            Menu.is_available.is_(True),
        )
        .count()
        > 0
    )

    if not has_non_veg_menu:
        veg_portions = predicted_portions
        non_veg_portions = 0
    else:
        confirmed_nv = sum(1 for r in confirmed_resps if r.diet_choice == "non_veg")
        confirmed_nv_ratio = (
            confirmed_nv / len(confirmed_resps) if confirmed_resps else 0.30
        )
        if override_confirmed is not None:
            est_confirmed_nv = int(round(confirmed_count * confirmed_nv_ratio))
        else:
            est_confirmed_nv = confirmed_nv

        unconf_students = [
            student_map[r.student_id] for r in unsure_resps if r.student_id in student_map
        ] + non_responsive_students
        unconf_nv_ratio = (
            sum(1 for s in unconf_students if s.dietary_preference == "non_veg")
            / len(unconf_students)
            if unconf_students
            else confirmed_nv_ratio
        )
        est_unconf_nv = int(round(estimated_unconfirmed_showups * unconf_nv_ratio))
        est_staff_buf_nv = int(
            round((available_staff + safety_buffer) * confirmed_nv_ratio * 0.6)
        )
        non_veg_portions = min(
            predicted_portions, est_confirmed_nv + est_unconf_nv + est_staff_buf_nv
        )
        veg_portions = max(0, predicted_portions - non_veg_portions)

    # Confidence Assessment
    response_coverage = (
        (total_active - non_responsive_count) / total_active if total_active else 0.0
    )
    if response_coverage >= 0.78 and unsure_count <= total_active * 0.15:
        confidence_level = "High"
        confidence_note = (
            f"{round(response_coverage * 100)}% of students responded; low uncertainty band (+/- {max(5, int(unconfirmed_total * 0.1))})."
        )
    elif response_coverage >= 0.55:
        confidence_level = "Moderate"
        confidence_note = (
            f"{unconfirmed_total} unconfirmed students create a +/- {max(8, int(unconfirmed_total * 0.15))} portion variance band."
        )
    else:
        confidence_level = "Low"
        confidence_note = (
            f"High non-response ({non_responsive_count} students). Prediction relies heavily on {int(show_up_probability * 100)}% historical show-up rate."
        )

    formula_text = (
        f"D = {confirmed_count} + ({unconfirmed_total} x {show_up_probability:.2f}) "
        f"+ {available_staff} + {safety_buffer} = {predicted_portions} portions"
    )
    explanation_steps = [
        f"Confirmed student meals (C): {confirmed_count} students selected YES.",
        f"Unconfirmed students (U): {unsure_count} UNSURE + {non_responsive_count} non-responsive = {unconfirmed_total} (explicit {explicit_no_count} NO responses excluded).",
        f"Estimated unconfirmed show-ups (U x P): {unconfirmed_total} x {round(show_up_probability * 100, 1)}% = {estimated_unconfirmed_showups:.1f} portions ({rate_note}).",
        f"Kitchen staff meals (S): {normal_staff} normal staff - {absent_staff} absent = {available_staff} meals.",
        f"Safety buffer (B): +{safety_buffer} portions to guard against late walk-ins.",
        f"Total Recommendation: {predicted_portions} portions ({veg_portions} Veg / {non_veg_portions} Non-Veg).",
    ]

    result = {
        "meal_id": meal.id,
        "meal_type": meal.meal_type,
        "meal_date": meal.meal_date,
        "total_active_students": total_active,
        "confirmed_count": confirmed_count,
        "unsure_count": unsure_count,
        "non_responsive_count": non_responsive_count,
        "explicit_no_count": explicit_no_count,
        "unconfirmed_total": unconfirmed_total,
        "show_up_probability": show_up_probability,
        "historical_sample_size": sample_size,
        "normal_staff_count": normal_staff,
        "absent_staff_count": absent_staff,
        "available_staff": available_staff,
        "safety_buffer": safety_buffer,
        "estimated_unconfirmed_showups": estimated_unconfirmed_showups,
        "predicted_portions": predicted_portions,
        "veg_portions": veg_portions,
        "non_veg_portions": non_veg_portions,
        "confidence_level": confidence_level,
        "confidence_note": confidence_note,
        "formula_text": formula_text,
        "explanation_steps": explanation_steps,
        "is_simulation": is_simulation,
        "calculated_at": datetime.utcnow(),
    }

    if save_snapshot and not is_simulation:
        snapshot = Forecast(
            meal_id=meal.id,
            confirmed_count=confirmed_count,
            unsure_count=unsure_count,
            non_responsive_count=non_responsive_count,
            explicit_no_count=explicit_no_count,
            unconfirmed_total=unconfirmed_total,
            show_up_probability=show_up_probability,
            available_staff=available_staff,
            safety_buffer=safety_buffer,
            predicted_portions=predicted_portions,
            veg_portions=veg_portions,
            non_veg_portions=non_veg_portions,
            confidence_level=confidence_level,
            explanation_json=json.dumps(explanation_steps),
        )
        db.add(snapshot)
        db.commit()

    return result
