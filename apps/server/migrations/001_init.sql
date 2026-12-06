-- Diya server: initial schema (plain PostgreSQL 14+).
-- Privacy rule: the server NEVER stores diary text or plans. Only "who lit which day" (+ optional mood).

create table users (
  id uuid primary key default gen_random_uuid(),
  name text not null default 'Friend' check (char_length(name) between 1 and 24),
  created_at timestamptz not null default now(),
  last_seen timestamptz not null default now()
);

-- Optional accountability buddy (one per user in v1)
create table pairs (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now()
);

create table pair_members (
  pair_id uuid not null references pairs on delete cascade,
  user_id uuid not null references users on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (pair_id, user_id),
  unique (user_id)
);

create table invites (
  code text primary key,
  inviter uuid not null references users on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '14 days',
  used_by uuid references users on delete set null,
  used_at timestamptz
);
create index invites_inviter_idx on invites (inviter);

-- Days are the user's LOCAL calendar day as 'YYYY-MM-DD' text (no timezone surprises).
create table lit_days (
  user_id uuid not null references users on delete cascade,
  day text not null check (day ~ '^\d{4}-\d{2}-\d{2}$'),
  mood smallint check (mood between 1 and 5),
  created_at timestamptz not null default now(),
  primary key (user_id, day)
);

create table refills (
  pair_id uuid not null references pairs on delete cascade,
  day text not null check (day ~ '^\d{4}-\d{2}-\d{2}$'),
  used_by uuid not null references users on delete cascade,
  created_at timestamptz not null default now(),
  primary key (pair_id, day)
);

create table push_tokens (
  token text primary key,
  user_id uuid not null references users on delete cascade,
  created_at timestamptz not null default now()
);
create index push_tokens_user_idx on push_tokens (user_id);

create table nudges (
  id bigserial primary key,
  pair_id uuid not null references pairs on delete cascade,
  from_user uuid not null references users on delete cascade,
  created_at timestamptz not null default now()
);
create index nudges_pair_idx on nudges (pair_id, from_user, created_at);

-- AI abuse guard: counts only, never content.
create table ai_usage (
  user_id uuid not null references users on delete cascade,
  day text not null,
  count int not null default 0,
  primary key (user_id, day)
);
