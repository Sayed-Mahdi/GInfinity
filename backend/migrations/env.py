from alembic import context
from backend.database import engine
from backend.models import Base
import backend.account_models  # noqa: F401 -- registers tables

# Existing v0.1 `transactions` table is assumed to exist already.
config = context.config


def run_migrations_online():
    with engine.connect() as connection:
        context.configure(connection=connection, target_metadata=Base.metadata,
                          compare_type=True, transactional_ddl=True)
        with context.begin_transaction():
            context.run_migrations()


run_migrations_online()
