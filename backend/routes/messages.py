from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from typing import Optional
import uuid

from db.connection import get_pool
from services.auth import get_current_user

router = APIRouter()


class ConversationCreate(BaseModel):
    other_user_id: str
    gig_id: Optional[str] = None


class MessageCreate(BaseModel):
    body: str


@router.get("/unread-count")
async def get_unread_count(current_user: dict = Depends(get_current_user)):
    pool = get_pool()
    user_id = uuid.UUID(current_user["user_id"])
    async with pool.acquire() as conn:
        row = await conn.fetchrow(
            """
            SELECT COUNT(*) AS count FROM messages m
            JOIN conversations c ON c.id = m.conversation_id
            WHERE (c.participant_a = $1 OR c.participant_b = $1)
              AND m.sender_id != $1
              AND m.read_at IS NULL
            """,
            user_id,
        )
    return {"count": row["count"]}


@router.get("/conversations")
async def list_conversations(current_user: dict = Depends(get_current_user)):
    pool = get_pool()
    user_id = uuid.UUID(current_user["user_id"])
    async with pool.acquire() as conn:
        rows = await conn.fetch(
            """
            SELECT
                c.id,
                c.gig_id,
                c.last_message_at,
                CASE WHEN c.participant_a = $1 THEN c.participant_b ELSE c.participant_a END AS other_user_id,
                COALESCE(ap.display_name, bp.business_name) AS other_user_name,
                u.role AS other_user_role,
                g.title AS gig_title,
                (SELECT COUNT(*) FROM messages m2
                 WHERE m2.conversation_id = c.id
                   AND m2.sender_id != $1
                   AND m2.read_at IS NULL) AS unread_count,
                (SELECT m3.body FROM messages m3
                 WHERE m3.conversation_id = c.id
                 ORDER BY m3.created_at DESC LIMIT 1) AS last_message
            FROM conversations c
            JOIN users u ON u.id = CASE WHEN c.participant_a = $1 THEN c.participant_b ELSE c.participant_a END
            LEFT JOIN artist_profiles ap ON ap.user_id = u.id
            LEFT JOIN business_profiles bp ON bp.user_id = u.id
            LEFT JOIN gigs g ON g.id = c.gig_id
            WHERE c.participant_a = $1 OR c.participant_b = $1
            ORDER BY c.last_message_at DESC
            """,
            user_id,
        )
    return {"conversations": [dict(r) for r in rows]}


@router.post("/conversations")
async def get_or_create_conversation(
    payload: ConversationCreate,
    current_user: dict = Depends(get_current_user),
):
    pool = get_pool()
    user_id = uuid.UUID(current_user["user_id"])
    other_id = uuid.UUID(payload.other_user_id)
    gig_id = uuid.UUID(payload.gig_id) if payload.gig_id else None

    if user_id == other_id:
        raise HTTPException(status_code=400, detail="Cannot message yourself.")

    async with pool.acquire() as conn:
        other_user = await conn.fetchrow("SELECT id FROM users WHERE id = $1", other_id)
        if not other_user:
            raise HTTPException(status_code=404, detail="User not found.")

        if gig_id:
            existing = await conn.fetchrow(
                """
                SELECT id FROM conversations
                WHERE gig_id = $3
                  AND ((participant_a = $1 AND participant_b = $2)
                    OR (participant_a = $2 AND participant_b = $1))
                """,
                user_id, other_id, gig_id,
            )
        else:
            existing = await conn.fetchrow(
                """
                SELECT id FROM conversations
                WHERE gig_id IS NULL
                  AND ((participant_a = $1 AND participant_b = $2)
                    OR (participant_a = $2 AND participant_b = $1))
                """,
                user_id, other_id,
            )

        if existing:
            return {"conversation_id": str(existing["id"])}

        row = await conn.fetchrow(
            """
            INSERT INTO conversations (gig_id, participant_a, participant_b)
            VALUES ($1, $2, $3)
            RETURNING id
            """,
            gig_id, user_id, other_id,
        )
    return {"conversation_id": str(row["id"])}


@router.get("/conversations/{conv_id}")
async def get_messages(conv_id: str, current_user: dict = Depends(get_current_user)):
    pool = get_pool()
    user_id = uuid.UUID(current_user["user_id"])
    conv_uuid = uuid.UUID(conv_id)

    async with pool.acquire() as conn:
        conv = await conn.fetchrow(
            "SELECT id, participant_a, participant_b, gig_id FROM conversations WHERE id = $1",
            conv_uuid,
        )
        if not conv:
            raise HTTPException(status_code=404, detail="Conversation not found.")
        if conv["participant_a"] != user_id and conv["participant_b"] != user_id:
            raise HTTPException(status_code=403, detail="Not your conversation.")

        other_id = conv["participant_b"] if conv["participant_a"] == user_id else conv["participant_a"]

        other_user = await conn.fetchrow(
            """
            SELECT u.role, COALESCE(ap.display_name, bp.business_name) AS name
            FROM users u
            LEFT JOIN artist_profiles ap ON ap.user_id = u.id
            LEFT JOIN business_profiles bp ON bp.user_id = u.id
            WHERE u.id = $1
            """,
            other_id,
        )

        gig_title = None
        if conv["gig_id"]:
            gig = await conn.fetchrow("SELECT title FROM gigs WHERE id = $1", conv["gig_id"])
            if gig:
                gig_title = gig["title"]

        rows = await conn.fetch(
            """
            SELECT id, sender_id, body, created_at, read_at
            FROM messages
            WHERE conversation_id = $1
            ORDER BY created_at ASC
            """,
            conv_uuid,
        )

        await conn.execute(
            """
            UPDATE messages SET read_at = NOW()
            WHERE conversation_id = $1 AND sender_id != $2 AND read_at IS NULL
            """,
            conv_uuid, user_id,
        )

    return {
        "conversation_id": conv_id,
        "other_user_id": str(other_id),
        "other_user_name": other_user["name"] if other_user else "Unknown",
        "other_user_role": other_user["role"] if other_user else None,
        "gig_title": gig_title,
        "messages": [dict(m) for m in rows],
    }


@router.post("/conversations/{conv_id}")
async def send_message(
    conv_id: str,
    payload: MessageCreate,
    current_user: dict = Depends(get_current_user),
):
    pool = get_pool()
    user_id = uuid.UUID(current_user["user_id"])
    conv_uuid = uuid.UUID(conv_id)

    if not payload.body.strip():
        raise HTTPException(status_code=400, detail="Message cannot be empty.")

    async with pool.acquire() as conn:
        conv = await conn.fetchrow(
            "SELECT participant_a, participant_b FROM conversations WHERE id = $1",
            conv_uuid,
        )
        if not conv:
            raise HTTPException(status_code=404, detail="Conversation not found.")
        if conv["participant_a"] != user_id and conv["participant_b"] != user_id:
            raise HTTPException(status_code=403, detail="Not your conversation.")

        row = await conn.fetchrow(
            """
            INSERT INTO messages (conversation_id, sender_id, body)
            VALUES ($1, $2, $3)
            RETURNING id, sender_id, body, created_at
            """,
            conv_uuid, user_id, payload.body.strip(),
        )
        await conn.execute(
            "UPDATE conversations SET last_message_at = NOW() WHERE id = $1",
            conv_uuid,
        )

    return dict(row)
