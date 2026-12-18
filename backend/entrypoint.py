import time

from sqlalchemy.exc import OperationalError

from app import create_app
from app.extensions import db


app = create_app()


def initialize_database():
    for attempt in range(12):
        try:
            with app.app_context():
                db.create_all()
            return
        except OperationalError:
            if attempt == 11:
                raise
            time.sleep(min(attempt + 1, 5))


initialize_database()

if __name__ == "__main__":
    # Gunicorn is used in the container; this branch supports direct local execution.
    app.run(host="0.0.0.0", port=5000)
