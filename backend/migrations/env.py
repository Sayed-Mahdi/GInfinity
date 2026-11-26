from alembic import context
from backend.database import engine
from backend.models import Base
import backend.account_models  # noqa: F401
import backend.user_models
import backend.import_models
import backend.receipt_models  # noqa: F401
import backend.manual_subscription_models  # noqa: F401
import backend.subscription_models  # noqa: F401
import backend.split_models  # noqa: F401
import backend.vault_models  # noqa: F401
import backend.reimbursement_models  # noqa: F401
import backend.planning_models  # noqa: F401

config = context.config


def run_migrations_online():
    with engine.connect() as connection:
        context.configure(connection=connection, target_metadata=Base.metadata,
                          compare_type=True, transactional_ddl=True)
        with context.begin_transaction():
            context.run_migrations()


run_migrations_online()
