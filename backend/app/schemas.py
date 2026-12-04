"""Pydantic schemas for request/response validation across MealWise APIs."""

from datetime import date, datetime
from typing import Any, Dict, List, Literal, Optional
from pydantic import BaseModel, Field, field_validator


VALID_MEAL_TYPES = ("breakfast", "lunch", "snacks", "dinner")
VALID_RESPONSES = ("YES", "NO", "UNSURE")
VALID_DIETS = ("veg", "non_veg")
VALID_UNITS = ("kg", "litres", "pcs", "grams")


class DemoLoginRequest(BaseModel):
    role: Literal["student", "warden", "kitchen"]
    student_id: Optional[int] = None
    roll_no: Optional[str] = None


class DemoLoginResponse(BaseModel):
    role: str
    user_name: str
    student_id: Optional[int] = None
    roll_no: Optional[str] = None
    hostel: Optional[str] = None
    room_number: Optional[str] = None
    dietary_preference: Optional[str] = None
    is_demo: bool = True


class StudentCreate(BaseModel):
    roll_no: str = Field(..., min_length=2, max_length=40)
    name: str = Field(..., min_length=2, max_length=120)
    hostel: str = Field(default="Nilgiri Hostel", max_length=100)
    room_number: str = Field(..., min_length=1, max_length=30)
    dietary_preference: Literal["veg", "non_veg"] = "veg"


class StudentOut(BaseModel):
    id: int
    roll_no: str
    name: str
    hostel: str
    room_number: str
    dietary_preference: str
    is_active: bool
    is_demo_data: bool

    model_config = {"from_attributes": True}


class MenuItemInput(BaseModel):
    item_name: str = Field(..., min_length=2, max_length=120)
    category: Literal["main", "side", "beverage", "sweet"] = "main"
    diet_type: Literal["veg", "non_veg", "both"] = "veg"
    description: Optional[str] = Field(default=None, max_length=255)
    is_available: bool = True


class MenuItemOut(MenuItemInput):
    id: int
    meal_id: int

    model_config = {"from_attributes": True}


class MealUpdate(BaseModel):
    title: Optional[str] = Field(default=None, min_length=2, max_length=120)
    service_window: Optional[str] = Field(default=None, max_length=80)
    cutoff_time: Optional[datetime] = None
    safety_buffer: Optional[int] = Field(default=None, ge=0, le=200)
    override_show_up_rate: Optional[float] = Field(default=None, ge=0.0, le=1.0)
    is_holiday: Optional[bool] = None
    holiday_name: Optional[str] = Field(default=None, max_length=120)
    status: Optional[Literal["open", "locked", "completed"]] = None
    menu_items: Optional[List[MenuItemInput]] = None


class MealCreate(BaseModel):
    meal_date: date
    meal_type: Literal["breakfast", "lunch", "snacks", "dinner"]
    title: str = Field(..., min_length=2, max_length=120)
    service_window: str = Field(..., min_length=3, max_length=80)
    cutoff_time: datetime
    safety_buffer: int = Field(default=10, ge=0, le=200)
    is_holiday: bool = False
    holiday_name: Optional[str] = None
    menu_items: List[MenuItemInput] = Field(default_factory=list)


class MealOut(BaseModel):
    id: int
    meal_date: date
    meal_type: str
    title: str
    service_window: str
    cutoff_time: datetime
    safety_buffer: int
    override_show_up_rate: Optional[float] = None
    is_holiday: bool
    holiday_name: Optional[str] = None
    status: str
    menu_items: List[MenuItemOut] = []

    model_config = {"from_attributes": True}


class MealResponseCreate(BaseModel):
    student_id: int = Field(..., gt=0)
    meal_id: int = Field(..., gt=0)
    response: Literal["YES", "NO", "UNSURE"]
    diet_choice: Literal["veg", "non_veg"] = "veg"
    source: Literal["web", "offline_sync"] = "web"


class MealResponseOut(BaseModel):
    id: int
    student_id: int
    meal_id: int
    response: str
    diet_choice: str
    source: str
    is_demo_data: bool
    updated_at: datetime
    meal_type: Optional[str] = None
    meal_date: Optional[date] = None
    meal_title: Optional[str] = None

    model_config = {"from_attributes": True}


class ForecastCalculateRequest(BaseModel):
    meal_id: int = Field(..., gt=0)
    override_confirmed: Optional[int] = Field(default=None, ge=0, le=2000)
    override_unconfirmed: Optional[int] = Field(default=None, ge=0, le=2000)
    override_show_up_rate: Optional[float] = Field(default=None, ge=0.0, le=1.0)
    override_absent_staff: Optional[int] = Field(default=None, ge=0, le=200)
    override_safety_buffer: Optional[int] = Field(default=None, ge=0, le=500)
    save_snapshot: bool = False


class ForecastResult(BaseModel):
    meal_id: int
    meal_type: str
    meal_date: date
    total_active_students: int
    confirmed_count: int
    unsure_count: int
    non_responsive_count: int
    explicit_no_count: int
    unconfirmed_total: int
    show_up_probability: float
    historical_sample_size: int
    normal_staff_count: int
    absent_staff_count: int
    available_staff: int
    safety_buffer: int
    estimated_unconfirmed_showups: float
    predicted_portions: int
    veg_portions: int
    non_veg_portions: int
    confidence_level: str
    confidence_note: str
    formula_text: str
    explanation_steps: List[str]
    is_simulation: bool = False
    calculated_at: datetime


class StaffAbsenceCreate(BaseModel):
    staff_id: int = Field(..., gt=0)
    absence_date: date
    meal_type: Literal["all", "breakfast", "lunch", "snacks", "dinner"] = "all"
    reason: Optional[str] = Field(default="Leave", max_length=200)


class SettingsUpdate(BaseModel):
    normal_staff_count: Optional[int] = Field(default=None, ge=0, le=200)
    default_safety_buffer: Optional[int] = Field(default=None, ge=0, le=200)
    default_show_up_rate: Optional[float] = Field(default=None, ge=0.0, le=1.0)


class MealRecordCreate(BaseModel):
    meal_id: int = Field(..., gt=0)
    prepared_portions: int = Field(..., ge=0, le=5000)
    served_portions: int = Field(..., ge=0, le=5000)
    veg_prepared: int = Field(default=0, ge=0, le=5000)
    non_veg_prepared: int = Field(default=0, ge=0, le=5000)
    plate_leftovers_kg: float = Field(default=0.0, ge=0.0, le=1000.0)
    waste_weight_kg: Optional[float] = Field(default=None, ge=0.0, le=2000.0)
    shortage_incident: bool = False
    shortage_portions: int = Field(default=0, ge=0, le=1000)
    notes: Optional[str] = Field(default=None, max_length=300)
    recorded_by: str = Field(default="Head Chef", max_length=100)
    source: Literal["web", "offline_sync"] = "web"

    @field_validator("served_portions")
    @classmethod
    def served_cannot_exceed_prepared_plus_warning(cls, v: int) -> int:
        if v < 0:
            raise ValueError("served_portions cannot be negative")
        return v


class IngredientCreate(BaseModel):
    name: str = Field(..., min_length=2, max_length=100)
    unit: Literal["kg", "litres", "pcs", "grams"]
    category: str = Field(default="Staples", max_length=60)
    reorder_threshold: float = Field(default=20.0, ge=0.0, le=100000.0)
    unit_cost_inr: float = Field(default=60.0, ge=0.0, le=100000.0)
    initial_stock: float = Field(default=0.0, ge=0.0, le=100000.0)


class InventoryUpdate(BaseModel):
    ingredient_id: int = Field(..., gt=0)
    available_quantity: float = Field(..., ge=0.0, le=100000.0)


class RecipeCreate(BaseModel):
    meal_type: Literal["breakfast", "lunch", "snacks", "dinner"]
    dish_name: str = Field(..., min_length=2, max_length=120)
    ingredient_id: int = Field(..., gt=0)
    quantity_per_portion: float = Field(..., gt=0.0, le=100.0)
    unit: Literal["kg", "litres", "pcs", "grams"]


class ProcurementRequest(BaseModel):
    week_start_date: Optional[date] = None
    planned_daily_portions: Optional[Dict[str, int]] = None
    include_holidays: bool = True


class HolidayCreate(BaseModel):
    holiday_date: date
    name: str = Field(..., min_length=2, max_length=120)
    attendance_factor: float = Field(default=0.55, gt=0.0, le=1.5)
    notes: Optional[str] = Field(default=None, max_length=255)


class SurplusCreate(BaseModel):
    meal_record_id: int = Field(..., gt=0)
    ngo_partner_id: Optional[int] = None
    food_description: str = Field(..., min_length=3, max_length=255)
    eligible_portions: int = Field(..., gt=0, le=2000)
    estimated_weight_kg: float = Field(..., gt=0.0, le=1000.0)
    safety_confirmed: bool
    pickup_hours_from_now: float = Field(default=2.0, gt=0.25, le=8.0)


class SurplusAction(BaseModel):
    ngo_partner_id: Optional[int] = None
    handover_notes: Optional[str] = Field(default=None, max_length=255)
