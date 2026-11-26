from sqlalchemy import create_engine

from backend.settings import database_url

# DATABASE_URL in production; local POSTGRES_* defaults in development (see backend/settings.py).
DATABASE_URL = database_url()

engine = create_engine(DATABASE_URL, pool_pre_ping=True)
