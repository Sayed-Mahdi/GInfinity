"""Central application account-access enforcement for verified Clerk sessions.

Does not alter Clerk's own session state. Every authenticated StalkMoney request
passes backend.auth.get_current_user, where this function is hooked in V2.23.
"""
from fastapi import HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session


def enforce_user_active(db: Session, user) -> None:
    blocked = db.execute(
        text('SELECT suspended FROM control_user_access WHERE user_id = :uid'),
        {'uid': user.id},
    ).scalar()
    if blocked is True:
        raise HTTPException(status_code=403, detail='This StalkMoney workspace is temporarily suspended. Contact support.')
