-- AI assist: per-user daily call counter (abuse guard). Stores counts only, never content.
create table public.ai_usage (
  user_id uuid not null references auth.users on delete cascade,
  day date not null,
  count int not null default 0,
  primary key (user_id, day)
);
alter table public.ai_usage enable row level security;
create policy "read own ai usage" on public.ai_usage for select using (user_id = auth.uid());
-- written only by the `ai` edge function (service role)
