-- Agent War Room completion: the code under src/lib/agent-room*.ts and
-- src/routes/api/war-room/* also needs attachment columns, the invited-people
-- roster and the invite links. This adds exactly those, and the GRANTs the
-- Data API requires on every public table (the room stays closed to
-- anon/authenticated: only the /api/war-room/* routes, which use the service
-- role, can read or write it).

-- ── Messages: attachments ─────────────────────────────────────────────────
ALTER TABLE public.agent_room_messages
  ADD COLUMN IF NOT EXISTS attachment_url text,
  ADD COLUMN IF NOT EXISTS attachment_type text,
  ADD COLUMN IF NOT EXISTS attachment_name text;

-- ── People (invited humans) ───────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.agent_room_people (
  email text PRIMARY KEY,
  display_name text NOT NULL,
  role text NOT NULL DEFAULT 'member' CHECK (role IN ('owner', 'admin', 'member')),
  invited_by text,
  joined_at timestamptz NOT NULL DEFAULT now(),
  last_seen timestamptz
);

GRANT ALL ON public.agent_room_people TO service_role;

ALTER TABLE public.agent_room_people ENABLE ROW LEVEL SECURITY;

-- ── Invite links ──────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.agent_room_invites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  token text NOT NULL UNIQUE,
  role text NOT NULL DEFAULT 'member' CHECK (role IN ('owner', 'admin', 'member')),
  created_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  max_uses int NOT NULL DEFAULT 50 CHECK (max_uses BETWEEN 1 AND 500),
  used_count int NOT NULL DEFAULT 0 CHECK (used_count >= 0)
);

GRANT ALL ON public.agent_room_invites TO service_role;

ALTER TABLE public.agent_room_invites ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS agent_room_invites_created_idx
  ON public.agent_room_invites (created_at DESC);

-- ── Grants the first migration left out ───────────────────────────────────
GRANT ALL ON public.agent_room_members TO service_role;
GRANT ALL ON public.agent_room_messages TO service_role;