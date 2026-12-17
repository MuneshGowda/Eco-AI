-- Eco-AI database schema (PostgreSQL / Supabase)
-- Run this in Supabase: SQL Editor -> New query -> paste -> Run.

create table if not exists pollution_points (
  id bigint primary key,
  name text not null,
  latitude double precision not null,
  longitude double precision not null,
  ocean text not null,
  concentration integer not null,
  risk_level text not null check (risk_level in ('Low','Medium','High')),
  source text,
  current_speed double precision,
  current_direction integer,
  trend integer[],
  last_updated date
);

create table if not exists observations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id),
  location text not null,
  description text not null,
  severity text not null default 'Medium' check (severity in ('Low','Medium','High')),
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  created_at timestamptz not null default now()
);

create table if not exists alerts (
  id uuid primary key default gen_random_uuid(),
  point_id bigint references pollution_points(id) on delete cascade,
  threshold integer not null,
  message text,
  created_at timestamptz not null default now()
);

alter table pollution_points enable row level security;
alter table observations enable row level security;
alter table alerts enable row level security;

create policy "Anyone can read pollution points" on pollution_points for select using (true);
create policy "Anyone can read alerts" on alerts for select using (true);
create policy "Anyone can read observations" on observations for select using (true);
create policy "Anyone can submit observations" on observations for insert with check (true);
-- Demo policy so the admin toggle in the app works. Replace with a real admin role before production.
create policy "Demo update of observations" on observations for update using (true);
