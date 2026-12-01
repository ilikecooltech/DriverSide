-- DriverSide money blockers: durable promo single-use, durable rate limits,
-- and the pass columns the server-side entitlement check needs.
--
-- ADDITIVE ONLY. Nothing here drops or rewrites existing data. Safe to run
-- again: every statement is idempotent. NOT applied by the code change that
-- added it; run it yourself in Supabase -> SQL Editor (or `supabase db push`).
--
-- All of these tables are written and read only by the server with the
-- service role (SUPABASE_SERVICE_ROLE_KEY). RLS is on with no policies, so
-- the anon and authenticated roles see nothing.

-- ── promo_redemptions: one row per spent code ──────────────────────────
-- The primary key is what makes single-use real: two requests racing for
-- the same code cannot both insert. Only a SHA-256 of the code is stored,
-- so a database read never yields a usable code.
create table if not exists public.promo_redemptions (
  code_hash   text primary key check (code_hash ~ '^[0-9a-f]{64}$'),
  batch       text not null,
  user_id     uuid references auth.users (id) on delete set null,
  redeemed_at timestamptz not null default now()
);
alter table public.promo_redemptions enable row level security;
revoke all on public.promo_redemptions from public, anon, authenticated;

-- ── passes: what the server needs to enforce gifts ─────────────────────
alter table public.passes add column if not exists gifted_at  timestamptz;
alter table public.passes add column if not exists gift_depth integer not null default 0 check (gift_depth >= 0);

-- ── rate_limits: fixed-window counters for /api/ask and /api/listing ───
create table if not exists public.rate_limits (
  key          text not null,
  window_start timestamptz not null,
  hits         integer not null default 0,
  primary key (key, window_start)
);
alter table public.rate_limits enable row level security;
revoke all on public.rate_limits from public, anon, authenticated;

-- One atomic call: count this hit and say whether it is within the cap.
-- The upsert takes the row lock, so concurrent callers cannot both slip
-- under the cap.
create or replace function public.hit_rate_limit(p_key text, p_window_seconds integer, p_max integer)
returns boolean language plpgsql security definer set search_path = public as $$
declare
  w timestamptz := to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds);
  n integer;
begin
  if p_window_seconds < 1 or p_max < 1 then return false; end if;
  insert into public.rate_limits as r (key, window_start, hits)
  values (p_key, w, 1)
  on conflict (key, window_start) do update set hits = r.hits + 1
  returning r.hits into n;
  -- Opportunistic cleanup keeps the table small without a cron job.
  if random() < 0.01 then
    delete from public.rate_limits where window_start < now() - interval '2 days';
  end if;
  return n <= p_max;
end $$;
revoke all on function public.hit_rate_limit(text, integer, integer) from public, anon, authenticated;
grant execute on function public.hit_rate_limit(text, integer, integer) to service_role;
