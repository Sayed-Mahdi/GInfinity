import os
from pathlib import Path

from dotenv import load_dotenv
from sqlalchemy import create_engine
from sqlalchemy.engine import URL

load_dotenv(Path(__file__).resolve().parent.parent / ".env")

DATABASE_URL = URL.create(
    drivername="postgresql+psycopg",
    username="ginfinity",
    password=os.environ["POSTGRES_PASSWORD"],
    host="127.0.0.1",
    port=5432,
    database="ginfinity_v2_dev",
)

engine = create_engine(DATABASE_URL, pool_pre_ping=True)