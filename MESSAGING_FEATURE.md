# In-app Messaging Between Artists and Businesses

---

## Overview

This feature adds a full in-app messaging system so businesses and artists can communicate directly inside Good Neighbors — no Instagram or external links needed. Messages are tied to a specific gig for context, both sides have an inbox, and there is a live unread badge in the navbar.

---

## Files Changed

---

### 1. `backend/db/schema.sql`
**Type:** Edited

**What was added:**
```sql
CREATE TABLE IF NOT EXISTS conversations (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    gig_id          UUID REFERENCES gigs(id) ON DELETE SET NULL,
    participant_a   UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    participant_b   UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at      TIMESTAMPTZ DEFAULT NOW(),
    last_message_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS messages (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    conversation_id UUID NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
    sender_id       UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    body            TEXT NOT NULL,
    created_at      TIMESTAMPTZ DEFAULT NOW(),
    read_at         TIMESTAMPTZ DEFAULT NULL
);

CREATE INDEX IF NOT EXISTS idx_conversations_a  ON conversations(participant_a);
CREATE INDEX IF NOT EXISTS idx_conversations_b  ON conversations(participant_b);
CREATE INDEX IF NOT EXISTS idx_messages_conv    ON messages(conversation_id);
CREATE INDEX IF NOT EXISTS idx_messages_sender  ON messages(sender_id);
```

**Explanation:**
- `conversations` — stores one record per thread between two users. `participant_a` and `participant_b` are the two users in the chat. `gig_id` links the conversation to a specific gig so both sides always know the context. `last_message_at` is updated every time a new message is sent, which is used to sort the inbox by most-recent.
- `messages` — stores every individual message. `read_at` starts as NULL and gets a timestamp the moment the receiver opens the conversation, which powers the unread count badge.
- Indexes on `participant_a`, `participant_b`, `conversation_id`, and `sender_id` make inbox and thread queries fast even as the table grows.

---

### 2. `backend/routes/messages.py`
**Type:** New file

**Endpoints:**

| Method | Path | What it does |
|---|---|---|
| `GET` | `/api/messages/unread-count` | Returns total unread messages for the logged-in user |
| `GET` | `/api/messages/conversations` | Lists all conversations for the logged-in user |
| `POST` | `/api/messages/conversations` | Creates a new conversation or returns the existing one |
| `GET` | `/api/messages/conversations/{conv_id}` | Fetches all messages in a conversation + marks them read |
| `POST` | `/api/messages/conversations/{conv_id}` | Sends a new message |

**Key logic explained:**

- **Get or create conversation** (`POST /conversations`): Before inserting, it checks if a conversation already exists between these two users for the same gig. If it does, it returns the existing `conversation_id` instead of creating a duplicate. This means clicking "Message" multiple times always lands you in the same thread.

- **Participant check**: Every endpoint that reads or writes messages first verifies that the logged-in user is actually `participant_a` or `participant_b` of that conversation. If not, it returns a `403 Forbidden` — users can never read each other's private threads.

- **Mark as read**: When a user opens a conversation (`GET /conversations/{conv_id}`), all messages they received (where `sender_id != their own id`) that have `read_at IS NULL` are updated with the current timestamp in the same database call. This keeps the unread badge accurate.

- **Inbox query**: Uses a single SQL query with `COALESCE(ap.display_name, bp.business_name)` to resolve the other participant's name regardless of whether they're an artist or business. Also computes `unread_count` and `last_message` as subqueries in the same round-trip.

---

### 3. `backend/main.py`
**Type:** Edited

**What was added:**
```python
from routes import auth, profiles, gigs, applications, match, messages
...
app.include_router(messages.router, prefix="/api/messages", tags=["Messages"])
```

**Explanation:**
Registers the new messages router so FastAPI exposes all `/api/messages/...` endpoints. Follows the same pattern as all other routers in the app.

---

### 4. `frontend/src/pages/Messages.jsx`
**Type:** New file

**What it does:**
The inbox page at `/messages`. Shows all conversations for the logged-in user sorted by most recent activity. Each row shows the other person's name, the gig it's about, the last message preview, and an unread count badge.

**Key details:**
- Fetches `GET /api/messages/conversations` on mount.
- Each conversation row is a `<Link>` to `/messages/{conv_id}`.
- `timeAgo()` helper converts timestamps to human-readable relative time (e.g. "2m ago", "3h ago").
- Empty state shown when there are no conversations yet.
- Back link adapts based on role — businesses go back to `/business`, artists to `/artist`.

---

### 5. `frontend/src/pages/Conversation.jsx`
**Type:** New file

**What it does:**
The thread view at `/messages/:convId`. Shows all messages in a conversation as chat bubbles and lets the user send replies.

**Key details:**
- **Polling**: Calls `GET /api/messages/conversations/{convId}` every 3 seconds to show new messages in near-real-time without needing WebSockets.
- **Chat bubbles**: Messages sent by the current user appear on the right in green. Messages from the other person appear on the left in white/dark.
- **Auto-scroll**: Automatically scrolls to the bottom when the message count increases (new message arrives or is sent).
- **Header**: Shows the other person's name and the gig title (if the conversation is linked to a gig).
- **Full-height layout**: Uses `calc(100vh - 56px)` (56px = navbar height) so the input bar is always pinned to the bottom of the screen.

---

### 6. `frontend/src/App.jsx`
**Type:** Edited

**What was added:**
```jsx
import Messages from './pages/Messages'
import Conversation from './pages/Conversation'
...
<Route path="/messages" element={
  <ProtectedRoute><Messages /></ProtectedRoute>
} />
<Route path="/messages/:convId" element={
  <ProtectedRoute><Conversation /></ProtectedRoute>
} />
```

**Explanation:**
Registers two new protected routes. Both require login — unauthenticated users are redirected to `/login`. No role restriction is applied since both artists and businesses can send and receive messages.

---

### 7. `frontend/src/pages/PublicProfile.jsx`
**Type:** Edited

**What was added:**
A `useStartConversation` hook and a "Message" button in both `ArtistView` and `BusinessView`.

```jsx
function useStartConversation() {
  // POSTs to /api/messages/conversations
  // then navigates to /messages/{conv_id}
}
```

**Explanation:**
- The hook handles the async flow: POST to create/get a conversation, then `navigate()` to the thread.
- The "Message" button is only shown when `canMessage` is true — meaning the viewer is logged in AND is not viewing their own profile (`user.user_id !== id`). This prevents users from messaging themselves.
- The button shows `...` while the request is in flight to prevent double-clicks.
- No gig is linked when messaging from a public profile — the conversation has `gig_id: null`.

---

### 8. `frontend/src/pages/Applicants.jsx`
**Type:** Edited

**What was added:**
A `handleMessage` function and a "Message" button on each applicant card.

```jsx
const handleMessage = async (artistId) => {
  // POSTs to /api/messages/conversations with gig_id included
  // then navigates to /messages/{conv_id}
}
```

**Explanation:**
- Unlike the public profile button, this one passes the `gigId` from the URL params when creating the conversation. This means the thread is automatically linked to the gig the artist applied to — giving both sides full context.
- `msgLoadingId` tracks which specific card is loading, so only the clicked button shows `...` while others remain interactive.

---

### 9. `frontend/src/components/Navbar.jsx`
**Type:** Edited

**What was added:**
A `useEffect` that polls `/api/messages/unread-count` every 30 seconds and a badge on the Messages link.

```jsx
<Link to="/messages" className="relative ...">
  Messages
  {unreadCount > 0 && (
    <span className="absolute -top-2 -right-3 bg-green-600 text-white ...">
      {unreadCount}
    </span>
  )}
</Link>
```

**Explanation:**
- Polls every 30 seconds (not 3s like the thread view — the navbar is always mounted so a slower interval avoids unnecessary requests).
- The badge only appears when `unreadCount > 0` and disappears the moment the user reads their messages.
- Clears the count and stops polling when the user logs out.

---

## How the Full Flow Works

**Business messages an artist from their applicant list:**
1. Business opens `/business/gig/:gigId/applicants`
2. Clicks "Message" on an applicant card
3. App POSTs `{ other_user_id, gig_id }` → gets back a `conversation_id`
4. Navigates to `/messages/{conversation_id}`
5. Business types and sends a message
6. Artist sees an unread badge appear on their navbar within 30 seconds
7. Artist clicks "Messages" → sees the conversation in their inbox
8. Artist opens it → messages marked as read → artist types a reply
9. Business sees the reply within 3 seconds (polling in the thread view)

**Business messages an artist from their public profile:**
Same flow but without a `gig_id` — the conversation has no gig context attached.
