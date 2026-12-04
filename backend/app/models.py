"""SQLAlchemy ORM models for MealWise."""

from datetime import datetime, date
from sqlalchemy import (
    Boolean,
    Column,
    Date,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import relationship

from app.database import Base


class SystemSetting(Base):
    """Global configurable hostel and prediction parameters."""

    __tablename__ = "system_settings"

    id = Column(Integer, primary_key=True, index=True)
    key = Column(String(100), unique=True, nullable=False, index=True)
    value = Column(String(255), nullable=False)
    description = Column(String(255), nullable=True)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)


class Student(Base):
    """Hostel student roster."""

    __tablename__ = "students"

    id = Column(Integer, primary_key=True, index=True)
    roll_no = Column(String(40), unique=True, nullable=False, index=True)
    name = Column(String(120), nullable=False)
    hostel = Column(String(100), nullable=False, default="Nilgiri Hostel")
    room_number = Column(String(30), nullable=False)
    dietary_preference = Column(String(20), nullable=False, default="veg")  # veg | non_veg
    is_active = Column(Boolean, nullable=False, default=True)
    is_demo_data = Column(Boolean, nullable=False, default=False)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    responses = relationship(
        "MealResponse", back_populates="student", cascade="all, delete-orphan"
    )


class Staff(Base):
    """Kitchen staff directory."""

    __tablename__ = "staff"

    id = Column(Integer, primary_key=True, index=True)
    staff_code = Column(String(40), unique=True, nullable=False, index=True)
    name = Column(String(120), nullable=False)
    role = Column(String(80), nullable=False, default="Cook")
    is_active = Column(Boolean, nullable=False, default=True)
    is_demo_data = Column(Boolean, nullable=False, default=False)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    absences = relationship(
        "StaffAbsence", back_populates="staff_member", cascade="all, delete-orphan"
    )


class StaffAbsence(Base):
    """Daily staff absence tracking affecting staff meal counts and kitchen capacity."""

    __tablename__ = "staff_absences"

    id = Column(Integer, primary_key=True, index=True)
    staff_id = Column(Integer, ForeignKey("staff.id", ondelete="CASCADE"), nullable=False)
    absence_date = Column(Date, nullable=False, index=True)
    meal_type = Column(String(30), nullable=False, default="all")  # all | breakfast | lunch | snacks | dinner
    reason = Column(String(200), nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    staff_member = relationship("Staff", back_populates="absences")


class Meal(Base):
    """Scheduled meal slot for a given date."""

    __tablename__ = "meals"
    __table_args__ = (
        UniqueConstraint("meal_date", "meal_type", name="uq_meal_date_type"),
    )

    id = Column(Integer, primary_key=True, index=True)
    meal_date = Column(Date, nullable=False, index=True)
    meal_type = Column(String(30), nullable=False, index=True)  # breakfast | lunch | snacks | dinner
    title = Column(String(120), nullable=False)
    service_window = Column(String(80), nullable=False)
    cutoff_time = Column(DateTime, nullable=False)
    safety_buffer = Column(Integer, nullable=False, default=10)
    override_show_up_rate = Column(Float, nullable=True)
    is_holiday = Column(Boolean, nullable=False, default=False)
    holiday_name = Column(String(120), nullable=True)
    status = Column(String(30), nullable=False, default="open")  # open | locked | completed
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    menu_items = relationship("Menu", back_populates="meal", cascade="all, delete-orphan")
    responses = relationship(
        "MealResponse", back_populates="meal", cascade="all, delete-orphan"
    )
    forecasts = relationship(
        "Forecast", back_populates="meal", cascade="all, delete-orphan"
    )
    meal_records = relationship(
        "MealRecord", back_populates="meal", cascade="all, delete-orphan"
    )


class Menu(Base):
    """Individual dish items on a meal's menu."""

    __tablename__ = "menus"

    id = Column(Integer, primary_key=True, index=True)
    meal_id = Column(Integer, ForeignKey("meals.id", ondelete="CASCADE"), nullable=False, index=True)
    item_name = Column(String(120), nullable=False)
    category = Column(String(50), nullable=False, default="main")  # main | side | beverage | sweet
    diet_type = Column(String(20), nullable=False, default="veg")  # veg | non_veg | both
    description = Column(String(255), nullable=True)
    is_available = Column(Boolean, nullable=False, default=True)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    meal = relationship("Meal", back_populates="menu_items")


class MealResponse(Base):
    """Student RSVP for a specific meal."""

    __tablename__ = "meal_responses"
    __table_args__ = (
        UniqueConstraint("student_id", "meal_id", name="uq_student_meal_response"),
    )

    id = Column(Integer, primary_key=True, index=True)
    student_id = Column(Integer, ForeignKey("students.id", ondelete="CASCADE"), nullable=False, index=True)
    meal_id = Column(Integer, ForeignKey("meals.id", ondelete="CASCADE"), nullable=False, index=True)
    response = Column(String(20), nullable=False)  # YES | NO | UNSURE
    diet_choice = Column(String(20), nullable=False, default="veg")  # veg | non_veg
    source = Column(String(30), nullable=False, default="web")  # web | offline_sync | demo_seed
    is_demo_data = Column(Boolean, nullable=False, default=False)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)

    student = relationship("Student", back_populates="responses")
    meal = relationship("Meal", back_populates="responses")


class Ingredient(Base):
    """Master list of kitchen ingredients."""

    __tablename__ = "ingredients"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(100), unique=True, nullable=False, index=True)
    unit = Column(String(20), nullable=False)  # kg | litres | pcs | grams
    category = Column(String(60), nullable=False, default="Staples")
    reorder_threshold = Column(Float, nullable=False, default=20.0)
    unit_cost_inr = Column(Float, nullable=False, default=60.0)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    inventory = relationship(
        "Inventory", back_populates="ingredient", uselist=False, cascade="all, delete-orphan"
    )
    recipes = relationship(
        "Recipe", back_populates="ingredient", cascade="all, delete-orphan"
    )
    procurement_records = relationship(
        "ProcurementRecord", back_populates="ingredient", cascade="all, delete-orphan"
    )


class Inventory(Base):
    """Current available stock per ingredient."""

    __tablename__ = "inventory"

    id = Column(Integer, primary_key=True, index=True)
    ingredient_id = Column(
        Integer, ForeignKey("ingredients.id", ondelete="CASCADE"), unique=True, nullable=False
    )
    available_quantity = Column(Float, nullable=False, default=0.0)
    last_updated = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)

    ingredient = relationship("Ingredient", back_populates="inventory")


class Recipe(Base):
    """Per-portion ingredient requirements connected to meal types."""

    __tablename__ = "recipes"
    __table_args__ = (
        UniqueConstraint("meal_type", "ingredient_id", name="uq_recipe_meal_ingredient"),
    )

    id = Column(Integer, primary_key=True, index=True)
    meal_type = Column(String(30), nullable=False, index=True)  # breakfast | lunch | snacks | dinner
    dish_name = Column(String(120), nullable=False)
    ingredient_id = Column(
        Integer, ForeignKey("ingredients.id", ondelete="CASCADE"), nullable=False, index=True
    )
    quantity_per_portion = Column(Float, nullable=False)
    unit = Column(String(20), nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    ingredient = relationship("Ingredient", back_populates="recipes")


class Forecast(Base):
    """Saved explainable demand forecast snapshots for meals."""

    __tablename__ = "forecasts"

    id = Column(Integer, primary_key=True, index=True)
    meal_id = Column(Integer, ForeignKey("meals.id", ondelete="CASCADE"), nullable=False, index=True)
    confirmed_count = Column(Integer, nullable=False)
    unsure_count = Column(Integer, nullable=False)
    non_responsive_count = Column(Integer, nullable=False)
    explicit_no_count = Column(Integer, nullable=False)
    unconfirmed_total = Column(Integer, nullable=False)
    show_up_probability = Column(Float, nullable=False)
    available_staff = Column(Integer, nullable=False)
    safety_buffer = Column(Integer, nullable=False)
    predicted_portions = Column(Integer, nullable=False)
    veg_portions = Column(Integer, nullable=False, default=0)
    non_veg_portions = Column(Integer, nullable=False, default=0)
    confidence_level = Column(String(30), nullable=False, default="Medium")
    explanation_json = Column(Text, nullable=False)
    calculated_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    meal = relationship("Meal", back_populates="forecasts")


class MealRecord(Base):
    """Actual kitchen preparation, serving, surplus and shortage outcome."""

    __tablename__ = "meal_records"

    id = Column(Integer, primary_key=True, index=True)
    meal_id = Column(Integer, ForeignKey("meals.id", ondelete="CASCADE"), nullable=False, index=True)
    prepared_portions = Column(Integer, nullable=False)
    served_portions = Column(Integer, nullable=False)
    veg_prepared = Column(Integer, nullable=False, default=0)
    non_veg_prepared = Column(Integer, nullable=False, default=0)
    unserved_surplus = Column(Integer, nullable=False, default=0)
    plate_leftovers_kg = Column(Float, nullable=False, default=0.0)
    waste_weight_kg = Column(Float, nullable=False, default=0.0)
    shortage_incident = Column(Boolean, nullable=False, default=False)
    shortage_portions = Column(Integer, nullable=False, default=0)
    notes = Column(String(300), nullable=True)
    recorded_by = Column(String(100), nullable=False, default="Head Chef")
    is_demo_data = Column(Boolean, nullable=False, default=False)
    recorded_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    meal = relationship("Meal", back_populates="meal_records")
    waste_records = relationship(
        "WasteRecord", back_populates="meal_record", cascade="all, delete-orphan"
    )
    surplus_requests = relationship(
        "SurplusRequest", back_populates="meal_record", cascade="all, delete-orphan"
    )


class WasteRecord(Base):
    """Separated tracking of unserved surplus vs plate leftovers (food safety separation)."""

    __tablename__ = "waste_records"

    id = Column(Integer, primary_key=True, index=True)
    meal_record_id = Column(
        Integer, ForeignKey("meal_records.id", ondelete="CASCADE"), nullable=False, index=True
    )
    meal_id = Column(Integer, ForeignKey("meals.id", ondelete="CASCADE"), nullable=False, index=True)
    waste_type = Column(String(40), nullable=False)  # unserved_surplus | plate_leftovers
    portions_wasted = Column(Integer, nullable=False, default=0)
    weight_kg = Column(Float, nullable=False, default=0.0)
    reason = Column(String(200), nullable=True)
    is_demo_data = Column(Boolean, nullable=False, default=False)
    recorded_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    meal_record = relationship("MealRecord", back_populates="waste_records")


class HolidayCalendar(Base):
    """Upcoming holidays / festivals affecting weekly procurement planning."""

    __tablename__ = "holiday_calendar"

    id = Column(Integer, primary_key=True, index=True)
    holiday_date = Column(Date, unique=True, nullable=False, index=True)
    name = Column(String(120), nullable=False)
    attendance_factor = Column(Float, nullable=False, default=0.55)
    notes = Column(String(255), nullable=True)


class ProcurementRecord(Base):
    """Weekly procurement plan items generated from recipes, menus, holidays and stock."""

    __tablename__ = "procurement_records"

    id = Column(Integer, primary_key=True, index=True)
    week_start_date = Column(Date, nullable=False, index=True)
    week_end_date = Column(Date, nullable=False)
    ingredient_id = Column(
        Integer, ForeignKey("ingredients.id", ondelete="CASCADE"), nullable=False, index=True
    )
    total_needed_qty = Column(Float, nullable=False)
    available_stock = Column(Float, nullable=False)
    purchase_qty = Column(Float, nullable=False)
    estimated_cost_inr = Column(Float, nullable=False, default=0.0)
    holiday_adjusted = Column(Boolean, nullable=False, default=False)
    status = Column(String(30), nullable=False, default="planned")  # planned | ordered | received
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    ingredient = relationship("Ingredient", back_populates="procurement_records")


class NGOPartner(Base):
    """Mock food-recovery NGO partners for simulated surplus workflow."""

    __tablename__ = "ngo_partners"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(140), unique=True, nullable=False)
    contact_person = Column(String(100), nullable=False)
    phone = Column(String(30), nullable=False)
    area = Column(String(120), nullable=False)
    fssai_verified_partner = Column(Boolean, nullable=False, default=True)
    vehicle_type = Column(String(60), nullable=False, default="Insulated Van")
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    surplus_requests = relationship("SurplusRequest", back_populates="ngo_partner")


class SurplusRequest(Base):
    """Simulated NGO food recovery workflow for eligible unserved surplus ONLY."""

    __tablename__ = "surplus_requests"

    id = Column(Integer, primary_key=True, index=True)
    meal_record_id = Column(
        Integer, ForeignKey("meal_records.id", ondelete="CASCADE"), nullable=False, index=True
    )
    meal_id = Column(Integer, ForeignKey("meals.id", ondelete="CASCADE"), nullable=False, index=True)
    ngo_partner_id = Column(
        Integer, ForeignKey("ngo_partners.id", ondelete="SET NULL"), nullable=True
    )
    food_description = Column(String(255), nullable=False)
    eligible_portions = Column(Integer, nullable=False)
    estimated_weight_kg = Column(Float, nullable=False)
    safety_confirmed = Column(Boolean, nullable=False, default=True)
    pickup_deadline = Column(DateTime, nullable=False)
    status = Column(
        String(30), nullable=False, default="available"
    )  # available | accepted | rejected | handed_over | expired
    handover_notes = Column(String(255), nullable=True)
    handed_over_at = Column(DateTime, nullable=True)
    is_demo_data = Column(Boolean, nullable=False, default=False)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    meal_record = relationship("MealRecord", back_populates="surplus_requests")
    ngo_partner = relationship("NGOPartner", back_populates="surplus_requests")
