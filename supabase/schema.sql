create table if not exists guests(
  seq bigint generated always as identity unique,
  id uuid primary key default gen_random_uuid(),
  device_id text unique not null,
  fp text, ip_hash text,
  first_seen timestamptz default now(), last_seen timestamptz default now(),
  opens int default 1,
  name text, rsvp boolean default false, rsvp_at timestamptz,
  lat double precision, lng double precision, accuracy real,
  maps_url text, location_at timestamptz);
create index if not exists guests_fp_ip on guests(fp, ip_hash);
create table if not exists settings(key text primary key, value text);
insert into settings values('sent_count','0') on conflict do nothing;
-- Only the server (service role key) can touch these tables.
alter table guests enable row level security;
alter table settings enable row level security;

-- duas (added later; already applied to the live project)
alter table public.guests add column if not exists duas int not null default 0;
create or replace function public.bump_dua(p_id uuid, p_n int) returns int language sql security definer set search_path=public as $$
  update public.guests set duas = duas + greatest(p_n,0) where id = p_id returning duas $$;
create or replace function public.dua_total() returns bigint language sql security definer set search_path=public stable as $$
  select coalesce(sum(duas),0)::bigint from public.guests $$;
revoke all on function public.bump_dua(uuid,int) from public, anon, authenticated;
revoke all on function public.dua_total() from public, anon, authenticated;
