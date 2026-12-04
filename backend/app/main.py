"""MealWise FastAPI application entry point."""

from contextlib import asynccontextmanager
import os
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.database import Base, SessionLocal, engine
from app.routers import analytics_surplus, auth_meals, forecast_kitchen, inventory_procurement
from app.seed import seed_database


@asynccontextmanager
async def lifespan(_app: FastAPI):
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        seed_database(db, force=False)
    finally:
        db.close()
    yield


app = FastAPI(
    title="MealWise API",
    description="AI-Assisted Hostel Food Demand Prediction & Waste Reduction Platform",
    version="1.0.0",
    lifespan=lifespan,
)

cors_origins = os.getenv(
    "CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173"
).split(",")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[origin.strip() for origin in cors_origins if origin.strip()],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth_meals.router)
app.include_router(forecast_kitchen.router)
app.include_router(inventory_procurement.router)
app.include_router(analytics_surplus.router)


@app.get("/api/health")
def health_check():
    return {"status": "ok", "service": "MealWise API", "version": "1.0.0"}
