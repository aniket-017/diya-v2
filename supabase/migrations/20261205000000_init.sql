-- Diya: initial schema.
-- Privacy rule: the server NEVER stores diary text. Only "who lit which day" (+ optional mood).


-- ---------- profiles ----------
create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  name text not null default 'Friend' check (char_length(name) between 1 and 24),
  created_at timestamptz not null default now()
);

-- ---------- pairs (Jodi) ----------
create table public.pairs (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now()
);

-- one pair per user for v1 (groups come later: drop the unique on user_id)
create table public.pair_members (
  pair_id uuid not null references public.pairs on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (pair_id, user_id),
  unique (user_id)
);

create table public.invites (
  code text primary key,
  inviter uuid not null references auth.users on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '14 days',
  used_by uuid references auth.users,
  used_at timestamptz
);

-- ---------- streak data ----------
create table public.lit_days (
  user_id uuid not null references auth.users on delete cascade,
  day date not null,
  mood smallint check (mood between 1 and 5),
  created_at timestamptz not null default now(),
  primary key (user_id, day)
);

create table public.refills (
  pair_id uuid not null references public.pairs on delete cascade,
  day date not null,
  used_by uuid not null references auth.users,
  created_at timestamptz not null default now(),
  primary key (pair_id, day)
);

create table public.push_tokens (
  token text primary key,
  user_id uuid not null references auth.users on delete cascade,
  created_at timestamptz not null default now()
);

create table public.nudges (
  id bigserial primary key,
  pair_id uuid not null references public.pairs on delete cascade,
  from_user uuid not null references auth.users,
  created_at timestamptz not null default now()
);

-- ---------- helpers ----------
create or replace function public.my_pair_id() returns uuid
language sql stable security definer set search_path = public as $$
  select pair_id from pair_members where user_id = auth.uid()
$$;

create or replace function public.partner_id() returns uuid
language sql stable security definer set search_path = public as $$
  select pm.user_id from pair_members pm
  where pm.pair_id = public.my_pair_id() and pm.user_id <> auth.uid()
  limit 1
$$;

-- ---------- RLS ----------
alter table public.profiles enable row level security;
alter table public.pairs enable row level security;
alter table public.pair_members enable row level security;
alter table public.invites enable row level security;
alter table public.lit_days enable row level security;
alter table public.refills enable row level security;
alter table public.push_tokens enable row level security;
alter table public.nudges enable row level security;

create policy "read own + partner profile" on public.profiles for select
  using (id = auth.uid() or id = public.partner_id());
create policy "write own profile" on public.profiles for insert with check (id = auth.uid());
create policy "update own profile" on public.profiles for update using (id = auth.uid());

create policy "read my pair" on public.pairs for select using (id = public.my_pair_id());
create policy "read my pair members" on public.pair_members for select using (pair_id = public.my_pair_id());

create policy "read own invites" on public.invites for select using (inviter = auth.uid());

create policy "read own + partner lit days" on public.lit_days for select
  using (user_id = auth.uid() or user_id = public.partner_id());
create policy "insert own lit day" on public.lit_days for insert with check (user_id = auth.uid());
create policy "update own lit day" on public.lit_days for update using (user_id = auth.uid());

create policy "read my refills" on public.refills for select using (pair_id = public.my_pair_id());

create policy "manage own push tokens" on public.push_tokens for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- pairs / pair_members / invites / nudges are written only by edge functions (service role).

-- ---------- RPCs ----------
create or replace function public.my_pair()
returns table (pair_id uuid, friend_id uuid, friend_name text, friend_days date[], refills date[])
language sql stable security definer set search_path = public as $$
  select
    public.my_pair_id(),
    p.id,
    p.name,
    coalesce((select array_agg(l.day order by l.day) from lit_days l
              where l.user_id = p.id and l.day > current_date - 120), '{}'),
    coalesce((select array_agg(r.day order by r.day) from refills r
              where r.pair_id = public.my_pair_id()), '{}')
  from profiles p
  where p.id = public.partner_id()
$$;

-- One refill per pair per ISO week, only for a missed day in the last 2 days.
create or replace function public.use_refill(p_pair uuid, p_day date)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  if p_pair is distinct from public.my_pair_id() then raise exception 'not your pair'; end if;
  if p_day < current_date - 2 or p_day >= current_date then raise exception 'day out of range'; end if;
  if exists (select 1 from refills where pair_id = p_pair
             and date_trunc('week', day) = date_trunc('week', p_day)) then
    raise exception 'refill already used this week';
  end if;
  insert into refills (pair_id, day, used_by) values (p_pair, p_day, auth.uid());
  return true;
end $$;

grant execute on function public.my_pair() to authenticated;
grant execute on function public.use_refill(uuid, date) to authenticated;

-- Realtime: the friend's diya lights up live on your screen.
alter publication supabase_realtime add table public.lit_days;
