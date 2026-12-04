"""End-to-end workflow and validation test suite for MealWise."""

import io
import os
from datetime import date
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.database import Base, get_db
from app.main import app
from app.seed import seed_database


@pytest.fixture()
def client(tmp_path):
    db_file = tmp_path / "test_mealwise.db"
    engine = create_engine(f"sqlite:///{db_file}", connect_args={"check_same_thread": False})
    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    Base.metadata.create_all(bind=engine)

    db = TestingSessionLocal()
    seed_database(db, force=True)
    db.close()

    def override_get_db():
        session = TestingSessionLocal()
        try:
            yield session
        finally:
            session.close()

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()


def test_initial_lunch_prediction_is_290(client):
    res = client.get("/api/kitchen/dashboard?meal_type=lunch")
    assert res.status_code == 200
    data = res.json()
    assert data["recommendation"]["headline"] == "PREPARE 290 PORTIONS"
    assert data["recommendation"]["confirmed_students"] == 200
    assert data["recommendation"]["unconfirmed_pool"] == 100
    assert data["recommendation"]["staff_meal_count"] == 20
    assert data["recommendation"]["safety_buffer"] == 10


def test_end_to_end_student_booking_forecast_staff_kitchen_analytics_procurement_surplus(client):
    # 1. Demo login as an unbooked student (student 260)
    login_res = client.post("/api/auth/demo-login", json={"role": "student", "student_id": 260})
    assert login_res.status_code == 200
    student_id = login_res.json()["student_id"]

    # Fetch today's lunch ID
    meals_res = client.get(f"/api/meals/today?student_id={student_id}")
    assert meals_res.status_code == 200
    lunch = next(m for m in meals_res.json()["meals"] if m["meal_type"] == "lunch")
    assert lunch["student_response"] is None

    # 2. Student submits YES response -> saved in SQLite & forecast recalculates
    resp1 = client.post(
        "/api/responses",
        json={"student_id": student_id, "meal_id": lunch["id"], "response": "YES", "diet_choice": "veg"},
    )
    assert resp1.status_code == 200
    assert resp1.json()["status"] == "created"

    # Duplicate/idempotent check
    resp_dup = client.post(
        "/api/responses",
        json={"student_id": student_id, "meal_id": lunch["id"], "response": "YES", "diet_choice": "veg"},
    )
    assert resp_dup.status_code == 200
    assert resp_dup.json()["status"] == "unchanged"

    # 3. Warden sees updated response summary (201 confirmed, 99 unconfirmed)
    summary = client.get(f"/api/responses/summary?meal_id={lunch['id']}").json()["meals"][0]
    assert summary["confirmed"] == 201
    assert summary["non_responsive"] == 59

    # 4. Staff absence changes the prediction
    staff_list = client.get("/api/staff").json()["staff"]
    abs_res = client.post(
        "/api/staff/absence",
        json={
            "staff_id": staff_list[0]["id"],
            "absence_date": date.today().isoformat(),
            "meal_type": "lunch",
            "reason": "Sick leave",
        },
    )
    assert abs_res.status_code == 201

    fc_after = client.get(f"/api/forecast/{lunch['id']}").json()
    assert fc_after["available_staff"] == 19
    assert fc_after["confirmed_count"] == 201

    # 5. Kitchen sees updated portions & ingredient requirements
    kitchen = client.get("/api/kitchen/dashboard?meal_type=lunch").json()
    assert kitchen["recommendation"]["staff_meal_count"] == 19
    rice_req = next(i for i in kitchen["ingredient_requirements"] if i["ingredient_name"] == "Rice")
    assert rice_req["needed_quantity"] == round(kitchen["recommendation"]["predicted_portions"] * 0.15, 2)

    # 6. Kitchen records actual servings (15 unserved surplus portions)
    rec_res = client.post(
        "/api/meal-records",
        json={
            "meal_id": lunch["id"],
            "prepared_portions": 290,
            "served_portions": 275,
            "plate_leftovers_kg": 4.2,
            "shortage_incident": False,
        },
    )
    assert rec_res.status_code == 201
    meal_record_id = rec_res.json()["record"]["id"]
    assert rec_res.json()["record"]["unserved_surplus"] == 15

    # 7. Waste analytics updates
    analytics = client.get("/api/analytics").json()
    assert analytics["summary"]["total_meals_recorded"] >= 29

    # 8. Weekly procurement report is generated with holiday adjustments
    proc = client.post("/api/procurement/calculate", json={"include_holidays": True}).json()
    assert len(proc["daily_plan"]) == 7
    assert len(proc["holidays_applied"]) >= 1
    assert len(proc["items"]) > 0

    # 9. Surplus NGO food recovery workflow
    surplus_create = client.post(
        "/api/surplus",
        json={
            "meal_record_id": meal_record_id,
            "food_description": "Unserved Lunch Rice & Dal",
            "eligible_portions": 12,
            "estimated_weight_kg": 4.2,
            "safety_confirmed": True,
        },
    )
    assert surplus_create.status_code == 201
    surplus_id = surplus_create.json()["id"]

    assert client.post(f"/api/surplus/{surplus_id}/accept", json={}).status_code == 200
    assert client.post(f"/api/surplus/{surplus_id}/handover", json={}).status_code == 200


def test_validation_guards(client):
    # Invalid meal ID
    assert client.get("/api/forecast/999999").status_code == 404
    assert (
        client.post(
            "/api/responses",
            json={"student_id": 1, "meal_id": 999999, "response": "YES", "diet_choice": "veg"},
        ).status_code
        == 404
    )

    # Negative stock update rejected
    assert (
        client.put("/api/inventory/1", json={"ingredient_id": 1, "available_quantity": -5}).status_code
        == 422
    )

    # Invalid unit rejected
    assert (
        client.post(
            "/api/inventory",
            json={"name": "Test Item", "unit": "buckets", "initial_stock": 10},
        ).status_code
        == 422
    )

    # Negative meal record quantities rejected
    assert (
        client.post(
            "/api/meal-records",
            json={"meal_id": 1, "prepared_portions": -10, "served_portions": 0},
        ).status_code
        == 422
    )

    # Excessive surplus or missing food safety confirmation rejected
    surplus_list = client.get("/api/surplus").json()
    eligible = surplus_list["eligible_unserved_records"][0]
    assert (
        client.post(
            "/api/surplus",
            json={
                "meal_record_id": eligible["meal_record_id"],
                "food_description": "Test",
                "eligible_portions": 5,
                "estimated_weight_kg": 2.0,
                "safety_confirmed": False,
            },
        ).status_code
        == 400
    )
    assert (
        client.post(
            "/api/surplus",
            json={
                "meal_record_id": eligible["meal_record_id"],
                "food_description": "Excessive",
                "eligible_portions": eligible["unserved_surplus_portions"] + 50,
                "estimated_weight_kg": 20.0,
                "safety_confirmed": True,
            },
        ).status_code
        == 400
    )

    # CSV upload validation catches invalid dietary preference
    csv_bytes = b"roll_no,name,room_number,dietary_preference\nNLG-901,Test Student,A-101,vegan_invalid\n"
    prev = client.post(
        "/api/upload/preview",
        data={"dataset_type": "students"},
        files={"file": ("students.csv", io.BytesIO(csv_bytes), "text/csv")},
    )
    assert prev.status_code == 200
    assert prev.json()["error_count"] == 1
    assert prev.json()["valid_count"] == 0
