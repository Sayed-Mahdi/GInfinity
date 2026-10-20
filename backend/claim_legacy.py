"""Locally claim quarantined v0.1/v0.2 demo data for a signed-up account.

Requires shell access to the development database; deliberately not exposed over HTTP.
"""
import argparse
from sqlalchemy import func, select, update
from sqlalchemy.orm import Session
from backend.database import engine
from backend.user_models import User
from backend.models import Transaction
from backend.account_models import Account, AccountTransfer


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--email", required=True, help="Email used when registering in the local UI")
    args = parser.parse_args()
    email = args.email.strip().lower()
    with Session(engine) as db:
        vault = db.scalar(select(User).where(User.is_legacy.is_(True)).with_for_update())
        user = db.scalar(select(User).where(User.email == email, User.is_legacy.is_(False)))
        if vault is None or user is None:
            raise SystemExit("Account or legacy vault missing. Register first; check the email.")
        counts = [db.scalar(select(func.count()).select_from(model).where(model.user_id == vault.id)) for model in (Account, Transaction, AccountTransfer)]
        if not any(counts):
            raise SystemExit("There are no unclaimed legacy records.")
        own = [db.scalar(select(func.count()).select_from(model).where(model.user_id == user.id)) for model in (Account, Transaction, AccountTransfer)]
        if any(own):
            raise SystemExit("Target user already has financial records. Claim into an empty account only.")
        print(f"Will move {counts[0]} accounts, {counts[1]} transactions, {counts[2]} transfers into {email}.")
        if input("Type CLAIM to confirm: ").strip() != "CLAIM":
            raise SystemExit("Cancelled. Nothing changed.")
        # Composite account-owner FKs are DEFERRABLE INITIALLY DEFERRED.
        for model in (Account, Transaction, AccountTransfer):
            db.execute(update(model).where(model.user_id == vault.id).values(user_id=user.id))
        db.commit()
        print("Legacy records claimed successfully. Refresh the signed-in dashboard.")


if __name__ == "__main__":
    main()
