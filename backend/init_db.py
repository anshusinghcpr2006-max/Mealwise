"""Initialize or reset and seed the MealWise SQLite database."""

import sys
from app.database import Base, SessionLocal, engine
from app.seed import seed_database


def main():
    force = "--reset" in sys.argv
    if force:
        Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        seeded = seed_database(db, force=force)
        if seeded:
            print("MealWise database initialized and seeded with 300-student demo dataset.")
        else:
            print("MealWise database already contains data. Pass --reset to reseed.")
    finally:
        db.close()


if __name__ == "__main__":
    main()
