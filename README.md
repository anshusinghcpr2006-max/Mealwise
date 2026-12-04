# MealWise — AI-Assisted Hostel Food Demand Prediction & Waste Reduction Platform

**PARALLAX 2026 Hackathon Project**

> *"MealWise doesn't just count meals. It predicts demand, plans preparation, manages resources, and helps prevent avoidable food waste."*

---

## Core Workflow

`Student Meal Booking` → `Demand Prediction (D = C + (U × P) + S + B)` → `Kitchen Preparation` → `Actual Consumption` → `Waste Analytics & NGO Recovery` → `Holiday-Aware Weekly Procurement`

---

## Technology Stack

- **Frontend**: React 18, Vite, Tailwind CSS v4, React Router, Recharts, Axios, Lucide React, PWA (Service Worker + IndexedDB offline queue)
- **Backend**: Python 3.14, FastAPI, Pydantic v2, Pandas, OpenPyXL
- **Database**: SQLite + SQLAlchemy ORM (16 relational tables)
- **Zero Paid APIs**: Runs 100% locally with no external paid AI dependencies.

---

## Architecture & Key Modules

```text
mealwise/
├── backend/
│   ├── app/
│   │   ├── main.py                         # FastAPI lifecycle, CORS, auto-seeding
│   │   ├── database.py                     # SQLite engine & pragma FK setup
│   │   ├── models.py                       # 16 relational SQLAlchemy models
│   │   ├── schemas.py                      # Strict Pydantic validation
│   │   ├── seed.py                         # 300-student realistic Indian hostel dataset
│   │   ├── services/
│   │   │   ├── prediction.py               # Explainable D = C + (U * P) + S + B engine
│   │   │   ├── inventory.py                # Recipe needs & holiday-aware procurement
│   │   │   └── analytics.py                # Waste metrics, shortages & smart alerts
│   │   └── routers/
│   │       ├── auth_meals.py               # Demo auth, students, menus, RSVPs
│   │       ├── forecast_kitchen.py         # Forecasts, What-If simulator, staff, kitchen
│   │       ├── inventory_procurement.py    # Stock, recipes, holidays, CSV/Excel upload
│   │       └── analytics_surplus.py        # Waste analytics, alerts, NGO surplus workflow
│   ├── tests/test_workflow.py              # End-to-end & validation pytest suite
│   ├── init_db.py                          # CLI DB initialization & reset (--reset)
│   ├── requirements.txt
│   └── .env.example
└── frontend/
    ├── public/
    │   ├── manifest.webmanifest            # PWA manifest
    │   └── sw.js                           # Service Worker offline menu/kitchen cache
    └── src/
        ├── services/api.js                 # Axios client + offline-safe handlers
        ├── services/offlineSync.js         # IndexedDB snapshot cache & pending sync queue
        ├── components/Layout.jsx           # Responsive dark-navy sidebar & sync status pill
        └── pages/
            ├── LandingPage.jsx             # Product overview & formula showcase
            ├── LoginPage.jsx               # Role selector (Student / Warden / Kitchen)
            ├── StudentDashboard.jsx        # Daily menus, cutoff countdown, YES/NO/UNSURE
            ├── WardenDashboard.jsx         # Response stats, What-If Simulator, CSV/Excel upload
            ├── KitchenDashboard.jsx        # "PREPARE 290 PORTIONS" kitchen-first view
            ├── InventoryDashboard.jsx      # Stock, recipes & holiday-aware procurement
            ├── AnalyticsDashboard.jsx      # 6 Recharts visualizations & shortage logs
            └── SurplusDashboard.jsx        # FSSAI-safe simulated NGO surplus recovery
```

---

## Quick Start (Local Development)

### 1. Start the Backend (FastAPI + SQLite)
Open Terminal 1:
```powershell
cd C:\Users\HP\.gemini\antigravity\scratch\mealwise\backend
.\.venv\Scripts\python.exe init_db.py --reset
.\.venv\Scripts\uvicorn.exe app.main:app --reload --port 8000
```
- Interactive Swagger API Docs: `http://127.0.0.1:8000/docs`
- Health Check: `http://127.0.0.1:8000/api/health`

### 2. Start the Frontend (React + Vite)
Open Terminal 2:
```powershell
cd C:\Users\HP\.gemini\antigravity\scratch\mealwise\frontend
npm run dev
```
- Open App: `http://localhost:5173`

---

## Demo Credentials & Sample Dataset

No password required — click **Launch Live Demo** (`/login`) and select any role:
- **Student Portal**: Select any of the 300 seeded Nilgiri Hostel students (`NLG-001` through `NLG-300`). Tip: choose `NLG-245` or higher to test booking a meal as a previously non-responsive student and watch the live forecast update!
- **Warden / Admin**: `Dr. Arvind Menon (Hostel Warden)`
- **Kitchen Staff**: `Rameshwar Rao (Head Chef)`

All seeded historical records are explicitly flagged with `is_demo_data=True`.

---

## Explainable Demand Prediction Formula

$$D = C + (U \times P) + S + B$$

- **C**: Confirmed student meals (`YES`)
- **U**: Unconfirmed students (`UNSURE` + non-responsive; explicit `NO` excluded)
- **P**: Historical meal-wise show-up probability (computed transparently from past saved `MealRecord`s, falling back to `0.60` when sparse)
- **S**: Available kitchen staff (`normal_staff_count - absences`)
- **B**: Configurable safety buffer (default `10`)

Default seeded Lunch example: `200 + (100 × 0.60) + 20 + 10 = 290 portions`.

---

## Key API Endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| `POST` | `/api/auth/demo-login` | Demo login as Student, Warden, or Kitchen Staff |
| `GET` | `/api/meals/today` | Today's meals, menus, cutoff timers & student RSVP |
| `POST` | `/api/responses` | Submit or update `YES` / `NO` / `UNSURE` + diet choice |
| `GET` | `/api/responses/summary` | Meal-wise response counts & response rate |
| `GET` | `/api/forecast/{meal_id}` | Explainable demand forecast |
| `POST` | `/api/forecast/calculate` | Dynamic What-If simulation |
| `POST` | `/api/staff/absence` | Record staff absence & recalculate affected meals |
| `GET` | `/api/kitchen/dashboard` | Kitchen-first recommendation & ingredient needs |
| `POST` | `/api/meal-records` | Log actual prepared, served, surplus & shortages |
| `GET/POST/PUT` | `/api/inventory` | View, add & update ingredient stock |
| `POST` | `/api/procurement/calculate` | Holiday-aware 7-day procurement planner |
| `POST` | `/api/upload/preview` & `/commit` | Validate CSV/XLSX datasets before import |
| `GET` | `/api/analytics` | Waste trends, shortages & consumption metrics |
| `POST` | `/api/surplus` & `/{id}/accept` & `/{id}/handover` | Simulated FSSAI-safe NGO food recovery |

---

## Running Tests

```powershell
cd C:\Users\HP\.gemini\antigravity\scratch\mealwise\backend
.\.venv\Scripts\pytest.exe -v
```

---

## Live Hackathon Demo Script (3 Minutes)

1. **Kitchen Display (`/kitchen`)**: Show `"PREPARE 290 PORTIONS"` for Today's Lunch (`200 + 100×0.60 + 20 + 10`) alongside exact Rice (`43.5 kg`), Dal (`14.5 kg`), and Oil (`5.8 L`) quantities.
2. **Student Portal (`/student`)**: Switch to an unbooked student (`NLG-250`) and click **YES** for Lunch — show the instant confirmation and forecast update (`290` -> `291`, or note unconfirmed pool drops by 1).
3. **Warden Command (`/warden`)**: Use the **What-If Simulator** sliders (e.g., 3 absent staff or 45% show-up rate) to demonstrate instant recalculation, then inspect Smart Alerts.
4. **Record Consumption & Waste (`/kitchen` -> `/analytics`)**: Submit actual portions (`290` prepared, `272` served, `18` unserved surplus), then view updated Recharts analytics.
5. **NGO Recovery & Procurement (`/surplus` -> `/inventory`)**: Route the `18` hygienically stored unserved portions (never plate leftovers!) to Robin Hood Army, and generate the holiday-aware 7-day procurement CSV.
