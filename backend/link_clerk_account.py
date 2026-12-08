"""Explicitly link a pre-Clerk local account to its verified Clerk identity.

LOCAL ADMINISTRATOR SHELL ONLY: not exposed over HTTP.
Usage: python -m backend.link_clerk_account --email local@example.com --clerk-user-id user_...
Does not merge two different users' financial data.
"""
import argparse
from sqlalchemy import select
from sqlalchemy.orm import Session
from backend.auth import fetch_clerk_profile
from backend.database import engine
from backend.user_models import User


def main():
    p = argparse.ArgumentParser()
    p.add_argument('--email', required=True, help='Email of the v0.4 local account')
    p.add_argument('--clerk-user-id', required=True, help='Exact Clerk user ID from Clerk Dashboard -> Users')
    args = p.parse_args()
    local_email = args.email.strip().lower()
    clerk_id = args.clerk_user_id.strip()
    if not clerk_id.startswith('user_'):
        raise SystemExit('Invalid Clerk user ID. Do not use a secret key.')
    verified_email, _name = fetch_clerk_profile(clerk_id)
    if verified_email != local_email:
        raise SystemExit('Clerk verified email does not match the local account. No changes made.')
    with Session(engine) as db:
        user = db.scalar(select(User).where(User.email == local_email, User.is_legacy.is_(False)).with_for_update())
        if user is None:
            raise SystemExit('No matching local user; the legacy vault cannot be linked here.')
        if user.clerk_user_id:
            raise SystemExit('Local user is already linked to Clerk; no changes made.')
        if db.scalar(select(User.id).where(User.clerk_user_id == clerk_id)):
            raise SystemExit('That Clerk ID is already linked to another user; no changes made.')
        print(f'Link Clerk identity {clerk_id} to EXISTING local StalkMoney user #{user.id} ({user.email})?')
        print('The financial data remains with its existing owner; no other data is moved.')
        if input('Type LINK to confirm: ').strip() != 'LINK':
            raise SystemExit('Cancelled.')
        user.clerk_user_id = clerk_id
        db.commit()
        print('Linked. Refresh the StalkMoney browser tab.')


if __name__ == '__main__':
    main()
