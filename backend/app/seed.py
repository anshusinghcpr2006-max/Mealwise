"""Realistic 300-student Indian hostel demo data seeder for MealWise."""

from datetime import date, datetime, timedelta
import random
from sqlalchemy.orm import Session

from app.models import (
    HolidayCalendar,
    Ingredient,
    Inventory,
    Meal,
    MealRecord,
    MealResponse,
    Menu,
    NGOPartner,
    Recipe,
    Staff,
    StaffAbsence,
    Student,
    SurplusRequest,
    SystemSetting,
    WasteRecord,
)
from app.services.inventory import calculate_weekly_procurement
from app.services.prediction import calculate_meal_forecast

FIRST_NAMES = [
    "Aarav", "Vivaan", "Aditya", "Vihaan", "Arjun", "Sai", "Reyansh", "Ayaan",
    "Krishna", "Ishaan", "Shaurya", "Atharv", "Advik", "Pranav", "Kabir", "Rohan",
    "Karthik", "Siddharth", "Nikhil", "Rahul", "Ananya", "Diya", "Saanvi", "Aadhya",
    "Kiara", "Myra", "Pari", "Anika", "Navya", "Riya", "Sneha", "Pooja",
    "Meera", "Tanvi", "Shruti", "Neha", "Harsh", "Yash", "Dev", "Varun",
]

LAST_NAMES = [
    "Sharma", "Verma", "Patel", "Reddy", "Nair", "Iyer", "Kulkarni", "Gupta",
    "Singh", "Kumar", "Joshi", "Deshmukh", "Mehta", "Agarwal", "Rao", "Pillai",
    "Choudhary", "Mishra", "Bhat", "Menon",
]

MEAL_TEMPLATES = {
    "breakfast": {
        "title": "South Indian & Poha Breakfast",
        "window": "07:30 AM - 09:30 AM",
        "items": [
            ("Idli & Sambar", "main", "veg", "Steamed rice cakes with lentil sambar & coconut chutney"),
            ("Masala Dosa", "main", "veg", "Crisp dosa with spiced potato filling"),
            ("Kanda Poha", "side", "veg", "Flattened rice tempered with mustard, peanuts & curry leaves"),
            ("Rava Upma", "side", "veg", "Roasted semolina with vegetables"),
            ("Hot Milk & Filter Coffee", "beverage", "veg", "Morning tea, milk & coffee service"),
        ],
    },
    "lunch": {
        "title": "North-South Thali Lunch",
        "window": "12:30 PM - 02:30 PM",
        "items": [
            ("Steamed Rice", "main", "veg", "Long-grain steamed rice"),
            ("Dal Tadka", "main", "veg", "Yellow toor dal tempered with cumin & garlic"),
            ("Whole Wheat Roti", "main", "veg", "Fresh tawa phulka rotis"),
            ("Mix Vegetable Curry", "side", "veg", "Seasonal vegetables in mild gravy"),
            ("Homestyle Chicken Curry", "main", "non_veg", "Spiced chicken curry (non-veg counter)"),
        ],
    },
    "snacks": {
        "title": "Evening Snacks & Tea/Milk",
        "window": "05:00 PM - 06:15 PM",
        "items": [
            ("Masala Tea", "beverage", "veg", "Freshly brewed ginger-cardamom chai"),
            ("Hot Milk", "beverage", "veg", "Plain or turmeric warm milk"),
            ("Crispy Samosa", "main", "veg", "Potato-pea stuffed samosa with mint chutney"),
            ("Fresh Seasonal Fruit", "side", "veg", "Banana / Apple / Papaya portion"),
        ],
    },
    "dinner": {
        "title": "Comfort Hostel Dinner",
        "window": "07:45 PM - 09:45 PM",
        "items": [
            ("Jeera Rice", "main", "veg", "Cumin-scented basmati rice"),
            ("Soft Chapati", "main", "veg", "Whole wheat chapatis"),
            ("Paneer Butter Masala", "main", "veg", "Cottage cheese cubes in rich tomato gravy"),
            ("Dal Fry", "side", "veg", "Slow-simmered lentils"),
            ("Masala Egg Bhurji", "main", "non_veg", "Spiced scrambled eggs (non-veg counter)"),
        ],
    },
}


def seed_database(db: Session, force: bool = False) -> bool:
    """Populate SQLite with realistic demo data if empty (or when force=True)."""
    if not force and db.query(Student).count() > 0:
        return False

    rng = random.Random(2026)
    today = date.today()
    now = datetime.now()

    # 1. System Settings
    settings = [
        ("normal_staff_count", "20", "Normal daily kitchen staff count"),
        ("default_safety_buffer", "10", "Default safety buffer portions"),
        ("default_show_up_rate", "0.60", "Fallback historical show-up rate for unconfirmed students"),
        ("hostel_name", "Nilgiri Hostel", "Primary demo hostel name"),
    ]
    for key, val, desc in settings:
        existing = db.query(SystemSetting).filter(SystemSetting.key == key).first()
        if not existing:
            db.add(SystemSetting(key=key, value=val, description=desc))

    # 2. 300 Students
    students = []
    for i in range(1, 301):
        fname = FIRST_NAMES[(i - 1) % len(FIRST_NAMES)]
        lname = LAST_NAMES[((i - 1) // len(FIRST_NAMES) + i) % len(LAST_NAMES)]
        block = ["A", "B", "C"][(i - 1) % 3]
        floor = ((i - 1) // 30) % 4 + 1
        room_num = ((i - 1) % 25) + 1
        diet = "non_veg" if i % 10 in (2, 5, 8) else "veg"
        student = Student(
            roll_no=f"NLG-{i:03d}",
            name=f"{fname} {lname}",
            hostel="Nilgiri Hostel",
            room_number=f"{block}-{floor}{room_num:02d}",
            dietary_preference=diet,
            is_active=True,
            is_demo_data=True,
        )
        db.add(student)
        students.append(student)
    db.flush()

    # 3. 20 Kitchen Staff
    staff_roles = [
        "Head Chef", "Sous Chef", "Senior Cook", "Tandoor & Roti Chef",
        "Prep Cook", "Serving Assistant", "Storekeeper", "Kitchen Helper",
    ]
    staff_names = [
        "Rameshwar Rao", "Suresh Kumar", "Mahesh Yadav", "Prakash Nair",
        "Dinesh Verma", "Kamlesh Tiwari", "Ganesh Patil", "Rajesh Gupta",
        "Vikram Singh", "Santosh Das", "Lakshmi Devi", "Anita Kumari",
        "Sunita Sharma", "Kavita Joshi", "Deepak Chauhan", "Manoj Mishra",
        "Ashok Patel", "Babu Shetty", "Harish Gowda", "Naresh Kulkarni",
    ]
    staff_members = []
    for idx, sname in enumerate(staff_names, start=1):
        st = Staff(
            staff_code=f"STF-{idx:03d}",
            name=sname,
            role=staff_roles[(idx - 1) % len(staff_roles)],
            is_active=True,
            is_demo_data=True,
        )
        db.add(st)
        staff_members.append(st)
    db.flush()

    # Add 2 staff absences for today's DINNER only (so Lunch stays cleanly at 20 staff -> 290 portions!)
    db.add(
        StaffAbsence(
            staff_id=staff_members[18].id,
            absence_date=today,
            meal_type="dinner",
            reason="Medical leave (evening shift)",
        )
    )
    db.add(
        StaffAbsence(
            staff_id=staff_members[19].id,
            absence_date=today,
            meal_type="dinner",
            reason="Family travel",
        )
    )

    # 4. Ingredients, Inventory & Recipes
    ingredient_specs = [
        ("Rice", "kg", "Grains", 40.0, 58.0, 125.0),
        ("Toor Dal", "kg", "Pulses", 25.0, 135.0, 22.0),          # Low stock alert
        ("Wheat Flour (Atta)", "kg", "Grains", 35.0, 44.0, 110.0),
        ("Cooking Oil", "litres", "Oils", 15.0, 145.0, 11.5),      # Critical/Warning low stock
        ("Paneer", "kg", "Dairy", 18.0, 380.0, 14.0),              # Low stock alert
        ("Chicken", "kg", "Protein", 20.0, 240.0, 38.0),
        ("Mix Vegetables", "kg", "Produce", 30.0, 55.0, 82.0),
        ("Potatoes & Onions", "kg", "Produce", 35.0, 38.0, 95.0),
        ("Milk", "litres", "Dairy", 30.0, 62.0, 74.0),
        ("Tea Leaves", "kg", "Beverages", 4.0, 360.0, 9.5),
        ("Poha & Semolina", "kg", "Grains", 20.0, 52.0, 54.0),
        ("Seasonal Fruits", "pcs", "Produce", 120.0, 12.0, 260.0),
        ("Eggs", "pcs", "Protein", 100.0, 7.5, 190.0),
    ]
    ing_map = {}
    for name, unit, cat, thresh, cost, stock in ingredient_specs:
        ing = Ingredient(
            name=name,
            unit=unit,
            category=cat,
            reorder_threshold=thresh,
            unit_cost_inr=cost,
        )
        db.add(ing)
        db.flush()
        db.add(Inventory(ingredient_id=ing.id, available_quantity=stock))
        ing_map[name] = ing

    recipe_specs = [
        # Breakfast
        ("breakfast", "Idli / Dosa / Poha", "Poha & Semolina", 0.12, "kg"),
        ("breakfast", "Idli & Sambar", "Toor Dal", 0.03, "kg"),
        ("breakfast", "Morning Filter Coffee & Milk", "Milk", 0.15, "litres"),
        ("breakfast", "Masala Dosa & Upma", "Cooking Oil", 0.015, "litres"),
        # Lunch (exact prompt example: Rice 0.15, Dal 0.05, Oil 0.02!)
        ("lunch", "Steamed Rice", "Rice", 0.15, "kg"),
        ("lunch", "Dal Tadka", "Toor Dal", 0.05, "kg"),
        ("lunch", "Cooking Oil Base", "Cooking Oil", 0.02, "litres"),
        ("lunch", "Whole Wheat Roti", "Wheat Flour (Atta)", 0.10, "kg"),
        ("lunch", "Mix Vegetable Curry", "Mix Vegetables", 0.12, "kg"),
        ("lunch", "Chicken Curry (Non-Veg)", "Chicken", 0.06, "kg"),
        # Snacks
        ("snacks", "Masala Tea & Hot Milk", "Milk", 0.14, "litres"),
        ("snacks", "Masala Tea", "Tea Leaves", 0.006, "kg"),
        ("snacks", "Crispy Samosa", "Potatoes & Onions", 0.08, "kg"),
        ("snacks", "Crispy Samosa", "Cooking Oil", 0.015, "litres"),
        ("snacks", "Fresh Fruit Service", "Seasonal Fruits", 1.0, "pcs"),
        # Dinner
        ("dinner", "Jeera Rice", "Rice", 0.13, "kg"),
        ("dinner", "Soft Chapati", "Wheat Flour (Atta)", 0.10, "kg"),
        ("dinner", "Paneer Butter Masala", "Paneer", 0.07, "kg"),
        ("dinner", "Dal Fry", "Toor Dal", 0.04, "kg"),
        ("dinner", "Egg Bhurji (Non-Veg)", "Eggs", 0.6, "pcs"),
    ]
    for m_type, dish, ing_name, qty, unit in recipe_specs:
        db.add(
            Recipe(
                meal_type=m_type,
                dish_name=dish,
                ingredient_id=ing_map[ing_name].id,
                quantity_per_portion=qty,
                unit=unit,
            )
        )

    # 5. Historical 7 Days of Meals, Responses, MealRecords, WasteRecords
    historical_meals = {}
    for days_ago in range(7, 0, -1):
        m_date = today - timedelta(days=days_ago)
        for m_type in ("breakfast", "lunch", "snacks", "dinner"):
            tmpl = MEAL_TEMPLATES[m_type]
            cutoff_dt = datetime.combine(m_date, datetime.min.time()) + timedelta(hours=10)
            meal = Meal(
                meal_date=m_date,
                meal_type=m_type,
                title=tmpl["title"],
                service_window=tmpl["window"],
                cutoff_time=cutoff_dt,
                safety_buffer=10,
                status="completed",
            )
            db.add(meal)
            db.flush()
            historical_meals[(m_date, m_type)] = meal

            for item_name, cat, diet, desc in tmpl["items"]:
                db.add(
                    Menu(
                        meal_id=meal.id,
                        item_name=item_name,
                        category=cat,
                        diet_type=diet,
                        description=desc,
                    )
                )

            # Seed deterministic responses so historical show-up learning is clean
            # Lunch: 190 YES, 30 NO, 35 UNSURE, 45 Non-responsive => U = 80
            # At 60% show-up + 18 staff => served = 190 + 48 + 18 = 256!
            if m_type == "lunch":
                yes_n, no_n, unsure_n = 190, 30, 35
                unconf_rate = 0.60
                prepared = 268 + (days_ago % 3) * 4
                served = 257
                shortage = days_ago == 4
                if shortage:
                    prepared = 250
                    served = 250
            elif m_type == "breakfast":
                yes_n, no_n, unsure_n = 165, 50, 35
                unconf_rate = 0.55
                prepared = 232 + (days_ago % 2) * 6
                served = 224 - (days_ago % 3) * 2
                shortage = False
            elif m_type == "snacks":
                yes_n, no_n, unsure_n = 150, 65, 35
                unconf_rate = 0.50
                prepared = 218 + (days_ago % 3) * 5
                served = 205 - (days_ago % 2) * 3
                shortage = False
            else:  # dinner
                yes_n, no_n, unsure_n = 188, 32, 35
                unconf_rate = 0.62
                prepared = 262 + (days_ago % 2) * 5
                served = 252
                shortage = days_ago == 2
                if shortage:
                    prepared = 244
                    served = 244

            for idx, st in enumerate(students):
                if idx < yes_n:
                    resp = "YES"
                elif idx < yes_n + no_n:
                    resp = "NO"
                elif idx < yes_n + no_n + unsure_n:
                    resp = "UNSURE"
                else:
                    continue
                db.add(
                    MealResponse(
                        student_id=st.id,
                        meal_id=meal.id,
                        response=resp,
                        diet_choice=st.dietary_preference,
                        source="demo_seed",
                        is_demo_data=True,
                    )
                )

            surplus = max(0, prepared - served)
            plate_leftovers = round(served * rng.uniform(0.025, 0.042), 2)
            unserved_kg = round(surplus * 0.35, 2)
            total_waste = round(plate_leftovers + unserved_kg, 2)
            shortage_portions = 14 if shortage else 0

            rec = MealRecord(
                meal_id=meal.id,
                prepared_portions=prepared,
                served_portions=served,
                veg_prepared=int(round(prepared * 0.72)),
                non_veg_prepared=prepared - int(round(prepared * 0.72)),
                unserved_surplus=surplus,
                plate_leftovers_kg=plate_leftovers,
                waste_weight_kg=total_waste,
                shortage_incident=shortage,
                shortage_portions=shortage_portions,
                notes="Weekend festival spillover" if shortage else "Normal mess service",
                recorded_by="Rameshwar Rao (Head Chef)",
                is_demo_data=True,
                recorded_at=datetime.combine(m_date, datetime.min.time()) + timedelta(hours=20),
            )
            db.add(rec)
            db.flush()

            if surplus > 0:
                db.add(
                    WasteRecord(
                        meal_record_id=rec.id,
                        meal_id=meal.id,
                        waste_type="unserved_surplus",
                        portions_wasted=surplus,
                        weight_kg=unserved_kg,
                        reason="Overestimated walk-in turnout",
                        is_demo_data=True,
                    )
                )
            db.add(
                WasteRecord(
                    meal_record_id=rec.id,
                    meal_id=meal.id,
                    waste_type="plate_leftovers",
                    portions_wasted=0,
                    weight_kg=plate_leftovers,
                    reason="Student plate scrapings (ineligible for donation)",
                    is_demo_data=True,
                )
            )

    # 6. Today's 4 Meals (open for live demo!)
    todays_meals = {}
    cutoff_offsets = {
        "breakfast": timedelta(hours=2),
        "lunch": timedelta(hours=4),
        "snacks": timedelta(hours=6),
        "dinner": timedelta(hours=9),
    }
    today_counts = {
        # Breakfast: 175 YES, 45 NO, 35 UNSURE, 45 non-resp
        "breakfast": (175, 45, 35),
        # Lunch: 200 YES, 0 NO, 40 UNSURE, 60 non-resp => U=100, P=0.60, S=20, B=10 => D=290!
        "lunch": (200, 0, 40),
        # Snacks: 155 YES, 65 NO, 30 UNSURE, 50 non-resp
        "snacks": (155, 65, 30),
        # Dinner: 195 YES, 25 NO, 40 UNSURE, 40 non-resp (and 2 staff absent => S=18)
        "dinner": (195, 25, 40),
    }

    for m_type in ("breakfast", "lunch", "snacks", "dinner"):
        tmpl = MEAL_TEMPLATES[m_type]
        meal = Meal(
            meal_date=today,
            meal_type=m_type,
            title=tmpl["title"],
            service_window=tmpl["window"],
            cutoff_time=now + cutoff_offsets[m_type],
            safety_buffer=10,
            status="open",
        )
        db.add(meal)
        db.flush()
        todays_meals[m_type] = meal

        for item_name, cat, diet, desc in tmpl["items"]:
            db.add(
                Menu(
                    meal_id=meal.id,
                    item_name=item_name,
                    category=cat,
                    diet_type=diet,
                    description=desc,
                )
            )

        yes_n, no_n, unsure_n = today_counts[m_type]
        for idx, st in enumerate(students):
            if idx < yes_n:
                resp = "YES"
            elif idx < yes_n + no_n:
                resp = "NO"
            elif idx < yes_n + no_n + unsure_n:
                resp = "UNSURE"
            else:
                continue
            db.add(
                MealResponse(
                    student_id=st.id,
                    meal_id=meal.id,
                    response=resp,
                    diet_choice=st.dietary_preference,
                    source="demo_seed",
                    is_demo_data=True,
                )
            )

    # Save initial forecast snapshots for today's meals
    db.flush()
    for meal in todays_meals.values():
        calculate_meal_forecast(db, meal, save_snapshot=True)

    # 7. Upcoming Holiday Calendar & Initial Weekly Procurement Plan
    db.add(
        HolidayCalendar(
            holiday_date=today + timedelta(days=3),
            name="Inter-College Cultural Fest & Holiday",
            attendance_factor=0.55,
            notes="Expected 45% student travel/out-station dining drop",
        )
    )
    db.add(
        HolidayCalendar(
            holiday_date=today + timedelta(days=6),
            name="Regional Harvest Festival",
            attendance_factor=0.65,
            notes="Special festive lunch planned; lower evening turnout",
        )
    )
    db.flush()
    calculate_weekly_procurement(db, week_start=today + timedelta(days=1), include_holidays=True)

    # 8. Mock NGO Partners & Surplus Recovery Records
    ngos = [
        NGOPartner(
            name="Robin Hood Army - Campus Chapter",
            contact_person="Meera Krishnan",
            phone="+91-98765-43210",
            area="University Circle (2.4 km)",
            fssai_verified_partner=True,
            vehicle_type="Insulated Van",
        ),
        NGOPartner(
            name="Asha Annapurna Trust",
            contact_person="Vikram Deshpande",
            phone="+91-98111-22334",
            area="Sector 14 Shelter (4.1 km)",
            fssai_verified_partner=True,
            vehicle_type="Food Carrier Van",
        ),
        NGOPartner(
            name="Seva Kitchen Network",
            contact_person="Farhan Siddiqui",
            phone="+91-97654-11220",
            area="Railway Station Community Kitchen",
            fssai_verified_partner=True,
            vehicle_type="E-Cargo Van",
        ),
    ]
    for ngo in ngos:
        db.add(ngo)
    db.flush()

    yesterday_dinner = historical_meals[(today - timedelta(days=1), "dinner")]
    yesterday_rec = (
        db.query(MealRecord).filter(MealRecord.meal_id == yesterday_dinner.id).first()
    )
    if yesterday_rec and yesterday_rec.unserved_surplus > 0:
        db.add(
            SurplusRequest(
                meal_record_id=yesterday_rec.id,
                meal_id=yesterday_dinner.id,
                ngo_partner_id=ngos[0].id,
                food_description="Unserved Jeera Rice, Dal Fry & Chapati (Hygienically sealed hot-case)",
                eligible_portions=yesterday_rec.unserved_surplus,
                estimated_weight_kg=round(yesterday_rec.unserved_surplus * 0.35, 2),
                safety_confirmed=True,
                pickup_deadline=now + timedelta(hours=2),
                status="available",
                is_demo_data=True,
            )
        )

    two_days_ago_lunch = historical_meals[(today - timedelta(days=2), "lunch")]
    old_rec = (
        db.query(MealRecord).filter(MealRecord.meal_id == two_days_ago_lunch.id).first()
    )
    if old_rec and old_rec.unserved_surplus > 0:
        db.add(
            SurplusRequest(
                meal_record_id=old_rec.id,
                meal_id=two_days_ago_lunch.id,
                ngo_partner_id=ngos[1].id,
                food_description="Unserved Steamed Rice & Mix Veg Curry (Chafing dish surplus)",
                eligible_portions=max(10, old_rec.unserved_surplus),
                estimated_weight_kg=round(max(10, old_rec.unserved_surplus) * 0.35, 2),
                safety_confirmed=True,
                pickup_deadline=now - timedelta(days=2),
                status="handed_over",
                handover_notes="Verified temperature >65C at handover; signed by Vikram Deshpande.",
                handed_over_at=now - timedelta(days=2),
                is_demo_data=True,
            )
        )

    db.commit()
    return True
