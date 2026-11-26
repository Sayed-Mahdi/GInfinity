"""Private G Split group inbox. Read/write requires a linked user or group ownership."""
from datetime import datetime, timezone
from typing import Annotated
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from backend.auth import DB, CurrentUser
from backend.split_models import SplitGroup, SplitMember
from backend.split_chat_models import SplitChatMessage, SplitChatCursor
from backend.split_api import owned_group, actor_name

router = APIRouter(prefix='/api/split', tags=['G Split Chat'])


class ChatMessageCreate(BaseModel):
    body: str = Field(min_length=1, max_length=1500)


def permitted_group(db, group_id: int, user_id: int) -> SplitGroup:
    # Never accept client-controlled member ids or rely on a hidden UI tab.
    return owned_group(db, group_id, user_id)


def render_message(message: SplitChatMessage, user_id: int):
    return {'id': message.id, 'sender_name': message.sender_name,
            'mine': message.sender_user_id == user_id, 'body': message.body,
            'created_at': message.created_at.isoformat()}


def unread_count(db, group_id: int, user_id: int):
    cursor = db.scalar(select(SplitChatCursor).where(SplitChatCursor.group_id == group_id,
                                                    SplitChatCursor.user_id == user_id))
    last_read = cursor.last_read_message_id if cursor else 0
    return db.scalar(select(func.count(SplitChatMessage.id)).where(
        SplitChatMessage.group_id == group_id,
        SplitChatMessage.id > last_read,
        SplitChatMessage.sender_user_id != user_id)) or 0


@router.get('/groups/{group_id}/chat')
def list_chat(group_id: int, db: DB, user: CurrentUser, before: int | None = None):
    group = permitted_group(db, group_id, user.id)
    if before is not None and before < 1:
        raise HTTPException(422, 'Invalid message cursor.')
    query = select(SplitChatMessage).where(SplitChatMessage.group_id == group.id)
    if before is not None:
        query = query.where(SplitChatMessage.id < before)
    messages = list(db.scalars(query.order_by(SplitChatMessage.id.desc()).limit(60)).all())
    messages.reverse()
    return {'messages': [render_message(m, user.id) for m in messages],
            'unread_count': unread_count(db, group.id, user.id),
            'has_older': len(messages) == 60}


@router.get('/groups/{group_id}/chat/unread')
def chat_unread(group_id: int, db: DB, user: CurrentUser):
    group = permitted_group(db, group_id, user.id)
    return {'unread_count': unread_count(db, group.id, user.id)}


@router.post('/groups/{group_id}/chat', status_code=201)
def send_chat(group_id: int, data: ChatMessageCreate, db: DB, user: CurrentUser):
    group = permitted_group(db, group_id, user.id)
    body = data.body.strip()
    if not body:
        raise HTTPException(422, 'Enter a message.')
    # Explicit content cap, including combined Unicode code points.
    if len(body) > 1500:
        raise HTTPException(422, 'Message is too long.')
    sender = actor_name(db, group, user.id)
    # The group's owner has a linked slot from group creation; non-owners must be linked.
    if group.user_id != user.id and sender == 'A member':
        raise HTTPException(403, 'Join the group to send messages.')
    db.add(SplitChatMessage(group_id=group.id, sender_user_id=user.id,
                            sender_name=sender, body=body))
    db.commit()
    latest = db.scalar(select(SplitChatMessage).where(SplitChatMessage.group_id == group.id)
                       .order_by(SplitChatMessage.id.desc()).limit(1))
    return render_message(latest, user.id)


@router.post('/groups/{group_id}/chat/read')
def mark_chat_read(group_id: int, db: DB, user: CurrentUser):
    group = permitted_group(db, group_id, user.id)
    latest = db.scalar(select(func.max(SplitChatMessage.id)).where(SplitChatMessage.group_id == group.id)) or 0
    cursor = db.scalar(select(SplitChatCursor).where(SplitChatCursor.group_id == group.id,
                                                    SplitChatCursor.user_id == user.id).with_for_update())
    if cursor is None:
        db.add(SplitChatCursor(group_id=group.id, user_id=user.id, last_read_message_id=latest))
    else:
        cursor.last_read_message_id = max(cursor.last_read_message_id, latest)
    db.commit()
    return {'unread_count': unread_count(db, group.id, user.id)}
