"""Authentication, student roster, meals, menus, and student response endpoints."""

from datetime import date, datetime
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Meal, MealResponse, Menu, Student
from app.schemas import (
    DemoLoginRequest,
    DemoLoginResponse,
    MealCreate,
    MealOut,
    MealResponseCreate,
    MealUpdate,
    StudentCreate,
    StudentOut,
)
from app.services.prediction import calculate_meal_forecast

router = APIRouter(prefix="/api", tags=["Auth, Meals & Responses"])


@router.post("/auth/demo-login", response_model=DemoLoginResponse)
def demo_login(payload: DemoLoginRequest, db: Session = Depends(get_db)):
    """Demo role login for Student, Warden, or Kitchen Staff."""
    if payload.role == "student":
        student = None
        if payload.student_id:
            student = db.query(Student).filter(Student.id == payload.student_id).first()
        elif payload.roll_no:
            student = db.query(Student).filter(Student.roll_no == payload.roll_no).first()
        else:
            student = db.query(Student).filter(Student.is_active.is_(True)).first()

        if not student:
            raise HTTPException(status_code=404, detail="Demo student account not found")
        return DemoLoginResponse(
            role="student",
            user_name=student.name,
            student_id=student.id,
            roll_no=student.roll_no,
            hostel=student.hostel,
            room_number=student.room_number,
            dietary_preference=student.dietary_preference,
            is_demo=True,
        )

    if payload.role == "warden":
        return DemoLoginResponse(
            role="warden",
            user_name="Dr. Arvind Menon (Hostel Warden)",
            hostel="Nilgiri Hostel",
            is_demo=True,
        )

    return DemoLoginResponse(
        role="kitchen",
        user_name="Rameshwar Rao (Head Chef)",
        hostel="Nilgiri Hostel Mess",
        is_demo=True,
    )


@router.get("/students", response_model=List[StudentOut])
def list_students(
    search: Optional[str] = Query(default=None),
    limit: int = Query(default=350, ge=1, le=1000),
    db: Session = Depends(get_db),
):
    q = db.query(Student).filter(Student.is_active.is_(True))
    if search:
        like = f"%{search.strip()}%"
        q = q.filter((Student.name.ilike(like)) | (Student.roll_no.ilike(like)) | (Student.room_number.ilike(like)))
    return q.order_by(Student.id.asc()).limit(limit).all()


@router.post("/students", response_model=StudentOut, status_code=201)
def create_student(payload: StudentCreate, db: Session = Depends(get_db)):
    existing = db.query(Student).filter(Student.roll_no == payload.roll_no).first()
    if existing:
        raise HTTPException(status_code=400, detail=f"Student with roll_no '{payload.roll_no}' already exists")
    st = Student(
        roll_no=payload.roll_no.strip(),
        name=payload.name.strip(),
        hostel=payload.hostel.strip(),
        room_number=payload.room_number.strip(),
        dietary_preference=payload.dietary_preference,
        is_active=True,
        is_demo_data=False,
    )
    db.add(st)
    db.commit()
    db.refresh(st)
    return st


@router.delete("/students/{student_id}")
def deactivate_student(student_id: int, db: Session = Depends(get_db)):
    st = db.query(Student).filter(Student.id == student_id).first()
    if not st:
        raise HTTPException(status_code=404, detail="Student not found")
    st.is_active = False
    db.commit()
    return {"message": f"Student {st.roll_no} deactivated"}


@router.get("/meals/today")
def get_todays_meals(
    student_id: Optional[int] = Query(default=None),
    db: Session = Depends(get_db),
):
    """Fetch today's meals, menus, and optional student's current responses."""
    today = date.today()
    order_map = {"breakfast": 1, "lunch": 2, "snacks": 3, "dinner": 4}
    meals = db.query(Meal).filter(Meal.meal_date == today).all()
    meals.sort(key=lambda m: order_map.get(m.meal_type, 99))

    student_responses = {}
    if student_id:
        resps = (
            db.query(MealResponse)
            .filter(
                MealResponse.student_id == student_id,
                MealResponse.meal_id.in_([m.id for m in meals]),
            )
            .all()
        )
        student_responses = {r.meal_id: r for r in resps}

    now = datetime.now()
    result = []
    for m in meals:
        resp_obj = student_responses.get(m.id)
        seconds_left = max(0, int((m.cutoff_time - now).total_seconds()))
        result.append(
            {
                "id": m.id,
                "meal_date": m.meal_date.isoformat(),
                "meal_type": m.meal_type,
                "title": m.title,
                "service_window": m.service_window,
                "cutoff_time": m.cutoff_time.isoformat(),
                "seconds_until_cutoff": seconds_left,
                "is_past_cutoff": now > m.cutoff_time or m.status != "open",
                "safety_buffer": m.safety_buffer,
                "override_show_up_rate": m.override_show_up_rate,
                "is_holiday": m.is_holiday,
                "holiday_name": m.holiday_name,
                "status": m.status,
                "menu_items": [
                    {
                        "id": item.id,
                        "meal_id": item.meal_id,
                        "item_name": item.item_name,
                        "category": item.category,
                        "diet_type": item.diet_type,
                        "description": item.description,
                        "is_available": item.is_available,
                    }
                    for item in m.menu_items
                ],
                "student_response": {
                    "id": resp_obj.id,
                    "response": resp_obj.response,
                    "diet_choice": resp_obj.diet_choice,
                    "source": resp_obj.source,
                    "updated_at": resp_obj.updated_at.isoformat(),
                }
                if resp_obj
                else None,
            }
        )
    return {"date": today.isoformat(), "meals": result}


@router.get("/meals", response_model=List[MealOut])
def list_meals(
    meal_date: Optional[date] = Query(default=None),
    db: Session = Depends(get_db),
):
    q = db.query(Meal)
    if meal_date:
        q = q.filter(Meal.meal_date == meal_date)
    return q.order_by(Meal.meal_date.desc(), Meal.id.asc()).limit(40).all()


@router.post("/meals", response_model=MealOut, status_code=201)
def create_meal(payload: MealCreate, db: Session = Depends(get_db)):
    existing = (
        db.query(Meal)
        .filter(Meal.meal_date == payload.meal_date, Meal.meal_type == payload.meal_type)
        .first()
    )
    if existing:
        raise HTTPException(
            status_code=400,
            detail=f"A {payload.meal_type} meal already exists for {payload.meal_date}",
        )
    meal = Meal(
        meal_date=payload.meal_date,
        meal_type=payload.meal_type,
        title=payload.title,
        service_window=payload.service_window,
        cutoff_time=payload.cutoff_time,
        safety_buffer=payload.safety_buffer,
        is_holiday=payload.is_holiday,
        holiday_name=payload.holiday_name,
        status="open",
    )
    db.add(meal)
    db.flush()
    for item in payload.menu_items:
        db.add(
            Menu(
                meal_id=meal.id,
                item_name=item.item_name,
                category=item.category,
                diet_type=item.diet_type,
                description=item.description,
                is_available=item.is_available,
            )
        )
    db.commit()
    db.refresh(meal)
    return meal


@router.put("/meals/{meal_id}", response_model=MealOut)
def update_meal(meal_id: int, payload: MealUpdate, db: Session = Depends(get_db)):
    meal = db.query(Meal).filter(Meal.id == meal_id).first()
    if not meal:
        raise HTTPException(status_code=404, detail="Meal not found")

    if payload.title is not None:
        meal.title = payload.title
    if payload.service_window is not None:
        meal.service_window = payload.service_window
    if payload.cutoff_time is not None:
        meal.cutoff_time = payload.cutoff_time
    if payload.safety_buffer is not None:
        meal.safety_buffer = payload.safety_buffer
    if "override_show_up_rate" in payload.model_fields_set:
        meal.override_show_up_rate = payload.override_show_up_rate
    if payload.is_holiday is not None:
        meal.is_holiday = payload.is_holiday
    if payload.holiday_name is not None:
        meal.holiday_name = payload.holiday_name
    if payload.status is not None:
        meal.status = payload.status

    if payload.menu_items is not None:
        db.query(Menu).filter(Menu.meal_id == meal.id).delete()
        for item in payload.menu_items:
            db.add(
                Menu(
                    meal_id=meal.id,
                    item_name=item.item_name,
                    category=item.category,
                    diet_type=item.diet_type,
                    description=item.description,
                    is_available=item.is_available,
                )
            )

    db.commit()
    db.refresh(meal)
    calculate_meal_forecast(db, meal, save_snapshot=True)
    return meal


@router.post("/responses")
def submit_meal_response(payload: MealResponseCreate, db: Session = Depends(get_db)):
    """Create or update a student's meal booking response before cutoff."""
    student = (
        db.query(Student)
        .filter(Student.id == payload.student_id, Student.is_active.is_(True))
        .first()
    )
    if not student:
        raise HTTPException(status_code=404, detail="Active student not found")

    meal = db.query(Meal).filter(Meal.id == payload.meal_id).first()
    if not meal:
        raise HTTPException(status_code=404, detail="Invalid meal ID")

    if meal.status != "open":
        raise HTTPException(status_code=400, detail=f"Meal booking is {meal.status} and cannot be modified")

    now = datetime.now()
    if now > meal.cutoff_time and payload.source != "offline_sync":
        raise HTTPException(status_code=400, detail="Booking cutoff deadline has passed for this meal")

    existing = (
        db.query(MealResponse)
        .filter(
            MealResponse.student_id == payload.student_id,
            MealResponse.meal_id == payload.meal_id,
        )
        .first()
    )

    if existing:
        if existing.response == payload.response and existing.diet_choice == payload.diet_choice:
            # Idempotent check: clearly indicate no duplicate row created
            action = "unchanged"
        else:
            existing.response = payload.response
            existing.diet_choice = payload.diet_choice
            existing.source = payload.source
            existing.is_demo_data = False
            existing.updated_at = datetime.utcnow()
            action = "updated"
        resp_row = existing
    else:
        resp_row = MealResponse(
            student_id=payload.student_id,
            meal_id=payload.meal_id,
            response=payload.response,
            diet_choice=payload.diet_choice,
            source=payload.source,
            is_demo_data=False,
        )
        db.add(resp_row)
        action = "created"

    db.commit()
    db.refresh(resp_row)

    updated_forecast = calculate_meal_forecast(db, meal, save_snapshot=True)
    return {
        "status": action,
        "message": f"Meal response {action}: {resp_row.response} ({resp_row.diet_choice})",
        "response": {
            "id": resp_row.id,
            "student_id": resp_row.student_id,
            "meal_id": resp_row.meal_id,
            "response": resp_row.response,
            "diet_choice": resp_row.diet_choice,
            "source": resp_row.source,
            "updated_at": resp_row.updated_at.isoformat(),
        },
        "updated_forecast_portions": updated_forecast["predicted_portions"],
    }


@router.get("/responses/summary")
def get_responses_summary(
    meal_id: Optional[int] = Query(default=None),
    db: Session = Depends(get_db),
):
    """Return response breakdown (YES / NO / UNSURE / Non-Responsive) for today's meals or a single meal."""
    total_students = db.query(Student).filter(Student.is_active.is_(True)).count()
    if meal_id:
        meals = db.query(Meal).filter(Meal.id == meal_id).all()
        if not meals:
            raise HTTPException(status_code=404, detail="Meal not found")
    else:
        today = date.today()
        order_map = {"breakfast": 1, "lunch": 2, "snacks": 3, "dinner": 4}
        meals = db.query(Meal).filter(Meal.meal_date == today).all()
        meals.sort(key=lambda m: order_map.get(m.meal_type, 99))

    summaries = []
    for meal in meals:
        resps = db.query(MealResponse).filter(MealResponse.meal_id == meal.id).all()
        yes_c = sum(1 for r in resps if r.response == "YES")
        no_c = sum(1 for r in resps if r.response == "NO")
        unsure_c = sum(1 for r in resps if r.response == "UNSURE")
        non_resp_c = max(0, total_students - (yes_c + no_c + unsure_c))
        veg_yes = sum(1 for r in resps if r.response == "YES" and r.diet_choice == "veg")
        nv_yes = sum(1 for r in resps if r.response == "YES" and r.diet_choice == "non_veg")
        summaries.append(
            {
                "meal_id": meal.id,
                "meal_date": meal.meal_date.isoformat(),
                "meal_type": meal.meal_type,
                "title": meal.title,
                "total_students": total_students,
                "confirmed": yes_c,
                "rejected": no_c,
                "unsure": unsure_c,
                "non_responsive": non_resp_c,
                "veg_confirmed": veg_yes,
                "non_veg_confirmed": nv_yes,
                "response_rate_pct": round(((yes_c + no_c + unsure_c) / total_students) * 100, 1)
                if total_students
                else 0.0,
            }
        )

    return {"total_students": total_students, "meals": summaries}


@router.get("/responses/student/{student_id}")
def get_student_booking_history(student_id: int, db: Session = Depends(get_db)):
    student = db.query(Student).filter(Student.id == student_id).first()
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")

    rows = (
        db.query(MealResponse, Meal)
        .join(Meal, MealResponse.meal_id == Meal.id)
        .filter(MealResponse.student_id == student_id)
        .order_by(Meal.meal_date.desc(), Meal.id.desc())
        .limit(32)
        .all()
    )
    history = [
        {
            "id": r.id,
            "meal_id": m.id,
            "meal_date": m.meal_date.isoformat(),
            "meal_type": m.meal_type,
            "meal_title": m.title,
            "response": r.response,
            "diet_choice": r.diet_choice,
            "source": r.source,
            "is_demo_data": r.is_demo_data,
            "updated_at": r.updated_at.isoformat(),
        }
        for r, m in rows
    ]
    return {"student_id": student.id, "student_name": student.name, "history": history}
