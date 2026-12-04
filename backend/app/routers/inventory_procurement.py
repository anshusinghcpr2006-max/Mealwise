"""Inventory, recipes, holidays, weekly procurement, and CSV/Excel upload endpoints."""

from datetime import date, datetime
import io
import json
from typing import Dict, List, Optional
from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile
from fastapi.responses import StreamingResponse
import pandas as pd
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import (
    HolidayCalendar,
    Ingredient,
    Inventory,
    ProcurementRecord,
    Recipe,
    Student,
)
from app.schemas import (
    HolidayCreate,
    IngredientCreate,
    InventoryUpdate,
    ProcurementRequest,
    RecipeCreate,
    VALID_UNITS,
)
from app.services.inventory import (
    calculate_meal_ingredient_needs,
    calculate_weekly_procurement,
    get_low_stock_alerts,
)

router = APIRouter(prefix="/api", tags=["Inventory & Procurement"])


@router.get("/inventory")
def get_inventory(db: Session = Depends(get_db)):
    rows = (
        db.query(Ingredient, Inventory)
        .outerjoin(Inventory, Inventory.ingredient_id == Ingredient.id)
        .order_by(Ingredient.name.asc())
        .all()
    )
    items = []
    for ing, inv in rows:
        avail = inv.available_quantity if inv else 0.0
        items.append(
            {
                "ingredient_id": ing.id,
                "name": ing.name,
                "unit": ing.unit,
                "category": ing.category,
                "available_quantity": round(avail, 2),
                "reorder_threshold": ing.reorder_threshold,
                "unit_cost_inr": ing.unit_cost_inr,
                "is_low_stock": avail <= ing.reorder_threshold,
                "last_updated": inv.last_updated.isoformat() if inv else None,
            }
        )
    return {"items": items, "low_stock_alerts": get_low_stock_alerts(db)}


@router.post("/inventory", status_code=201)
def add_ingredient_or_stock(payload: IngredientCreate, db: Session = Depends(get_db)):
    existing = db.query(Ingredient).filter(Ingredient.name.ilike(payload.name.strip())).first()
    if existing:
        raise HTTPException(
            status_code=400,
            detail=f"Ingredient '{payload.name}' already exists (ID {existing.id})",
        )
    ing = Ingredient(
        name=payload.name.strip(),
        unit=payload.unit,
        category=payload.category.strip(),
        reorder_threshold=payload.reorder_threshold,
        unit_cost_inr=payload.unit_cost_inr,
    )
    db.add(ing)
    db.flush()
    db.add(Inventory(ingredient_id=ing.id, available_quantity=payload.initial_stock))
    db.commit()
    db.refresh(ing)
    return {"message": f"Ingredient '{ing.name}' added", "ingredient_id": ing.id}


@router.put("/inventory/{ingredient_id}")
def update_stock(
    ingredient_id: int, payload: InventoryUpdate, db: Session = Depends(get_db)
):
    if payload.ingredient_id != ingredient_id:
        raise HTTPException(status_code=400, detail="Ingredient ID mismatch")
    ing = db.query(Ingredient).filter(Ingredient.id == ingredient_id).first()
    if not ing:
        raise HTTPException(status_code=404, detail="Ingredient not found")

    inv = db.query(Inventory).filter(Inventory.ingredient_id == ingredient_id).first()
    if inv:
        inv.available_quantity = round(payload.available_quantity, 2)
        inv.last_updated = datetime.utcnow()
    else:
        inv = Inventory(
            ingredient_id=ingredient_id,
            available_quantity=round(payload.available_quantity, 2),
        )
        db.add(inv)
    db.commit()
    return {
        "message": f"Stock updated for {ing.name}: {inv.available_quantity} {ing.unit}",
        "ingredient_id": ingredient_id,
        "available_quantity": inv.available_quantity,
    }


@router.get("/recipes")
def list_recipes(
    meal_type: Optional[str] = Query(default=None),
    planned_portions: int = Query(default=290, ge=1, le=5000),
    db: Session = Depends(get_db),
):
    q = db.query(Recipe, Ingredient).join(Ingredient, Recipe.ingredient_id == Ingredient.id)
    if meal_type:
        q = q.filter(Recipe.meal_type == meal_type)
    rows = q.order_by(Recipe.meal_type.asc(), Recipe.dish_name.asc()).all()

    meal_needs = (
        calculate_meal_ingredient_needs(db, meal_type, planned_portions)
        if meal_type
        else []
    )
    return {
        "recipes": [
            {
                "id": r.id,
                "meal_type": r.meal_type,
                "dish_name": r.dish_name,
                "ingredient_id": i.id,
                "ingredient_name": i.name,
                "quantity_per_portion": r.quantity_per_portion,
                "unit": r.unit,
            }
            for r, i in rows
        ],
        "portion_simulation": meal_needs,
    }


@router.post("/recipes", status_code=201)
def create_or_update_recipe(payload: RecipeCreate, db: Session = Depends(get_db)):
    ing = db.query(Ingredient).filter(Ingredient.id == payload.ingredient_id).first()
    if not ing:
        raise HTTPException(status_code=404, detail="Ingredient not found")

    existing = (
        db.query(Recipe)
        .filter(
            Recipe.meal_type == payload.meal_type,
            Recipe.ingredient_id == payload.ingredient_id,
        )
        .first()
    )
    if existing:
        existing.dish_name = payload.dish_name.strip()
        existing.quantity_per_portion = payload.quantity_per_portion
        existing.unit = payload.unit
        db.commit()
        return {"message": "Recipe updated", "id": existing.id}

    recipe = Recipe(
        meal_type=payload.meal_type,
        dish_name=payload.dish_name.strip(),
        ingredient_id=payload.ingredient_id,
        quantity_per_portion=payload.quantity_per_portion,
        unit=payload.unit,
    )
    db.add(recipe)
    db.commit()
    db.refresh(recipe)
    return {"message": "Recipe added", "id": recipe.id}


@router.delete("/recipes/{recipe_id}")
def delete_recipe(recipe_id: int, db: Session = Depends(get_db)):
    rec = db.query(Recipe).filter(Recipe.id == recipe_id).first()
    if not rec:
        raise HTTPException(status_code=404, detail="Recipe not found")
    db.delete(rec)
    db.commit()
    return {"message": "Recipe removed"}


@router.get("/holidays")
def list_holidays(db: Session = Depends(get_db)):
    rows = db.query(HolidayCalendar).order_by(HolidayCalendar.holiday_date.asc()).all()
    return [
        {
            "id": h.id,
            "holiday_date": h.holiday_date.isoformat(),
            "name": h.name,
            "attendance_factor": h.attendance_factor,
            "notes": h.notes,
        }
        for h in rows
    ]


@router.post("/holidays", status_code=201)
def add_holiday(payload: HolidayCreate, db: Session = Depends(get_db)):
    existing = (
        db.query(HolidayCalendar)
        .filter(HolidayCalendar.holiday_date == payload.holiday_date)
        .first()
    )
    if existing:
        existing.name = payload.name
        existing.attendance_factor = payload.attendance_factor
        existing.notes = payload.notes
        db.commit()
        return {"message": "Holiday updated", "id": existing.id}
    h = HolidayCalendar(
        holiday_date=payload.holiday_date,
        name=payload.name,
        attendance_factor=payload.attendance_factor,
        notes=payload.notes,
    )
    db.add(h)
    db.commit()
    db.refresh(h)
    return {"message": "Holiday added", "id": h.id}


@router.delete("/holidays/{holiday_id}")
def delete_holiday(holiday_id: int, db: Session = Depends(get_db)):
    h = db.query(HolidayCalendar).filter(HolidayCalendar.id == holiday_id).first()
    if not h:
        raise HTTPException(status_code=404, detail="Holiday not found")
    db.delete(h)
    db.commit()
    return {"message": "Holiday deleted"}


@router.post("/procurement/calculate")
def generate_procurement_plan(
    payload: ProcurementRequest, db: Session = Depends(get_db)
):
    return calculate_weekly_procurement(
        db,
        week_start=payload.week_start_date,
        planned_daily_portions=payload.planned_daily_portions,
        include_holidays=payload.include_holidays,
    )


@router.get("/procurement/latest")
def get_latest_procurement(db: Session = Depends(get_db)):
    return calculate_weekly_procurement(db, include_holidays=True)


@router.get("/procurement/export")
def export_procurement_csv(db: Session = Depends(get_db)):
    plan = calculate_weekly_procurement(db, include_holidays=True)
    df = pd.DataFrame(plan["items"])
    stream = io.StringIO()
    df.to_csv(stream, index=False)
    stream.seek(0)
    filename = f"mealwise_procurement_{plan['week_start_date']}.csv"
    return StreamingResponse(
        iter([stream.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": f"attachment; filename={filename}"},
    )


def _read_uploaded_dataframe(file: UploadFile) -> pd.DataFrame:
    content = file.file.read()
    filename = (file.filename or "").lower()
    if filename.endswith(".csv"):
        return pd.read_csv(io.BytesIO(content))
    if filename.endswith((".xlsx", ".xls")):
        return pd.read_excel(io.BytesIO(content))
    raise HTTPException(
        status_code=400, detail="Unsupported file format. Please upload .csv or .xlsx"
    )


def _validate_dataset_df(df: pd.DataFrame, dataset_type: str) -> Dict:
    df.columns = [str(c).strip().lower() for c in df.columns]
    valid_rows = []
    errors = []

    if dataset_type == "students":
        required = {"roll_no", "name", "room_number"}
        missing = required - set(df.columns)
        if missing:
            raise HTTPException(
                status_code=400, detail=f"Missing required columns: {', '.join(sorted(missing))}"
            )
        seen_rolls = set()
        for idx, row in df.iterrows():
            roll = str(row.get("roll_no", "")).strip()
            name = str(row.get("name", "")).strip()
            room = str(row.get("room_number", "")).strip()
            hostel = str(row.get("hostel", "Nilgiri Hostel")).strip() or "Nilgiri Hostel"
            diet = str(row.get("dietary_preference", "veg")).strip().lower() or "veg"

            if not roll or roll == "nan" or not name or name == "nan":
                errors.append(f"Row {idx + 2}: roll_no and name are required")
                continue
            if roll in seen_rolls:
                errors.append(f"Row {idx + 2}: duplicate roll_no '{roll}' in file")
                continue
            if diet not in ("veg", "non_veg"):
                errors.append(f"Row {idx + 2}: invalid dietary_preference '{diet}' (use veg or non_veg)")
                continue
            seen_rolls.add(roll)
            valid_rows.append(
                {
                    "roll_no": roll,
                    "name": name,
                    "hostel": hostel,
                    "room_number": room,
                    "dietary_preference": diet,
                }
            )
    elif dataset_type == "inventory":
        required = {"name", "unit", "available_quantity"}
        missing = required - set(df.columns)
        if missing:
            raise HTTPException(
                status_code=400, detail=f"Missing required columns: {', '.join(sorted(missing))}"
            )
        for idx, row in df.iterrows():
            name = str(row.get("name", "")).strip()
            unit = str(row.get("unit", "")).strip().lower()
            category = str(row.get("category", "Staples")).strip() or "Staples"
            try:
                qty = float(row.get("available_quantity"))
                thresh = float(row.get("reorder_threshold", 20.0))
                cost = float(row.get("unit_cost_inr", 60.0))
            except (TypeError, ValueError):
                errors.append(f"Row {idx + 2}: numeric values required for quantity/threshold/cost")
                continue

            if not name or name == "nan":
                errors.append(f"Row {idx + 2}: ingredient name is required")
                continue
            if unit not in VALID_UNITS:
                errors.append(f"Row {idx + 2}: invalid unit '{unit}' (allowed: {', '.join(VALID_UNITS)})")
                continue
            if qty < 0 or thresh < 0 or cost < 0:
                errors.append(f"Row {idx + 2}: negative quantities/costs are not allowed")
                continue

            valid_rows.append(
                {
                    "name": name,
                    "unit": unit,
                    "category": category,
                    "available_quantity": round(qty, 2),
                    "reorder_threshold": round(thresh, 2),
                    "unit_cost_inr": round(cost, 2),
                }
            )
    else:
        raise HTTPException(status_code=400, detail="dataset_type must be 'students' or 'inventory'")

    return {
        "dataset_type": dataset_type,
        "total_rows": len(df),
        "valid_count": len(valid_rows),
        "error_count": len(errors),
        "errors": errors[:25],
        "valid_rows": valid_rows,
        "preview": valid_rows[:12],
    }


@router.post("/upload/preview")
def preview_uploaded_dataset(
    dataset_type: str = Form(...),
    file: UploadFile = File(...),
):
    """Parse and validate CSV/Excel dataset before applying changes to database."""
    try:
        df = _read_uploaded_dataframe(file)
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Failed to parse file: {str(exc)}")
    return _validate_dataset_df(df, dataset_type)


@router.post("/upload/commit")
def commit_uploaded_dataset(
    dataset_type: str = Form(...),
    replace_existing: bool = Form(default=False),
    rows_json: str = Form(...),
    db: Session = Depends(get_db),
):
    """Commit validated preview rows into SQLite."""
    try:
        rows = json.loads(rows_json)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid rows_json payload")

    if not isinstance(rows, list) or not rows:
        raise HTTPException(status_code=400, detail="No valid rows to import")

    imported = 0
    if dataset_type == "students":
        if replace_existing:
            db.query(Student).update({Student.is_active: False})
        for r in rows:
            existing = db.query(Student).filter(Student.roll_no == r["roll_no"]).first()
            if existing:
                existing.name = r["name"]
                existing.hostel = r.get("hostel", "Nilgiri Hostel")
                existing.room_number = r["room_number"]
                existing.dietary_preference = r.get("dietary_preference", "veg")
                existing.is_active = True
            else:
                db.add(
                    Student(
                        roll_no=r["roll_no"],
                        name=r["name"],
                        hostel=r.get("hostel", "Nilgiri Hostel"),
                        room_number=r["room_number"],
                        dietary_preference=r.get("dietary_preference", "veg"),
                        is_active=True,
                        is_demo_data=False,
                    )
                )
            imported += 1
    elif dataset_type == "inventory":
        for r in rows:
            existing = db.query(Ingredient).filter(Ingredient.name.ilike(r["name"])).first()
            if existing:
                existing.unit = r["unit"]
                existing.category = r.get("category", existing.category)
                existing.reorder_threshold = r.get("reorder_threshold", existing.reorder_threshold)
                existing.unit_cost_inr = r.get("unit_cost_inr", existing.unit_cost_inr)
                inv = db.query(Inventory).filter(Inventory.ingredient_id == existing.id).first()
                if inv:
                    inv.available_quantity = r["available_quantity"]
                else:
                    db.add(Inventory(ingredient_id=existing.id, available_quantity=r["available_quantity"]))
            else:
                ing = Ingredient(
                    name=r["name"],
                    unit=r["unit"],
                    category=r.get("category", "Staples"),
                    reorder_threshold=r.get("reorder_threshold", 20.0),
                    unit_cost_inr=r.get("unit_cost_inr", 60.0),
                )
                db.add(ing)
                db.flush()
                db.add(Inventory(ingredient_id=ing.id, available_quantity=r["available_quantity"]))
            imported += 1
    else:
        raise HTTPException(status_code=400, detail="Unsupported dataset_type")

    db.commit()
    return {"message": f"Successfully imported {imported} {dataset_type} records", "imported_count": imported}
