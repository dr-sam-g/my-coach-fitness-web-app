-- My Coach reminders. Paste all of this into the SQL editor of a NEW, separate Supabase project and tap Run.
-- It stores push addresses and reminder times only. It is safe to run twice.
create extension if not exists pg_cron;
create extension if not exists pg_net;
create extension if not exists supabase_vault;

create schema if not exists coach_private;
revoke all on schema coach_private from public, anon, authenticated;

create table if not exists coach_private.devices (
  id uuid primary key default gen_random_uuid(),
  secret_hash text not null, endpoint text not null unique, p256dh text not null, auth text not null,
  created_at timestamptz not null default now(), seen_at timestamptz not null default now()
);
create table if not exists coach_private.reminders (
  id bigint generated always as identity primary key,
  device_id uuid not null references coach_private.devices(id) on delete cascade,
  at timestamptz not null, kind text not null check (kind in ('daily','upcoming','missed','weekly')),
  unique (device_id, at, kind)
);
create index if not exists reminders_at on coach_private.reminders(at);
create table if not exists coach_private.config (only_row boolean primary key default true check (only_row), url text);
insert into coach_private.config(only_row) values (true) on conflict do nothing;
alter table coach_private.devices enable row level security;
alter table coach_private.reminders enable row level security;
alter table coach_private.config enable row level security;
revoke all on all tables in schema coach_private from public, anon, authenticated;

-- a random password between the timer and the sender, kept in the vault
do $$ begin
  if not exists (select 1 from vault.secrets where name = 'coach_cron') then
    perform vault.create_secret(replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''), 'coach_cron');
  end if;
end $$;

create or replace function public.coach_keys(p_new text default null, p_url text default null) returns json
language plpgsql security definer set search_path = '' as $$
begin
  if p_url is not null then update coach_private.config set url = p_url where url is distinct from p_url; end if;
  if p_new is not null then
    perform pg_advisory_xact_lock(7291);
    if not exists (select 1 from vault.secrets where name = 'coach_vapid') then perform vault.create_secret(p_new, 'coach_vapid'); end if;
  end if;
  return json_build_object(
    'vapid', (select decrypted_secret from vault.decrypted_secrets where name = 'coach_vapid'),
    'cron', (select decrypted_secret from vault.decrypted_secrets where name = 'coach_cron'));
end $$;

create or replace function public.coach_register(p_endpoint text, p_p256dh text, p_auth text, p_hash text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v uuid;
begin
  perform pg_advisory_xact_lock(7292);
  delete from coach_private.devices where seen_at < now() - interval '90 days';
  if not exists (select 1 from coach_private.devices where endpoint = p_endpoint) and (select count(*) from coach_private.devices) >= 5 then return null; end if;
  insert into coach_private.devices(endpoint, p256dh, auth, secret_hash) values (p_endpoint, p_p256dh, p_auth, p_hash)
  on conflict (endpoint) do update set p256dh = excluded.p256dh, auth = excluded.auth, secret_hash = excluded.secret_hash, seen_at = now()
  returning id into v;
  return v;
end $$;

create or replace function public.coach_sync(p_id uuid, p_hash text, p_items jsonb) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  update coach_private.devices set seen_at = now() where id = p_id and secret_hash = p_hash;
  if not found then return false; end if;
  delete from coach_private.reminders where device_id = p_id;
  insert into coach_private.reminders(device_id, at, kind)
    select p_id, (x->>'at')::timestamptz, x->>'kind' from jsonb_array_elements(p_items) x
    where (x->>'at')::timestamptz between now() and now() + interval '40 days' limit 150
  on conflict do nothing;
  return true;
end $$;

create or replace function public.coach_device(p_id uuid, p_hash text) returns json
language sql security definer set search_path = '' as $$
  select json_build_object('id', id, 'endpoint', endpoint, 'p256dh', p256dh, 'auth', auth) from coach_private.devices where id = p_id and secret_hash = p_hash;
$$;

create or replace function public.coach_remove(p_id uuid, p_hash text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  -- without a password hash this is the sender reporting that the phone is gone
  delete from coach_private.devices where id = p_id and (p_hash is null or secret_hash = p_hash);
  return found;
end $$;

-- takes due reminders off the list in one step, so nothing is ever sent twice
create or replace function public.coach_due() returns json
language sql security definer set search_path = '' as $$
  with gone as (delete from coach_private.reminders where at <= now() returning device_id, at, kind)
  select coalesce(json_agg(json_build_object('id', d.id, 'endpoint', d.endpoint, 'p256dh', d.p256dh, 'auth', d.auth, 'kind', g.kind, 'at', g.at)), '[]'::json)
  from gone g join coach_private.devices d on d.id = g.device_id where g.at > now() - interval '30 minutes';
$$;

create or replace function coach_private.tick() returns void
language plpgsql security definer set search_path = '' as $$
declare u text;
begin
  if not exists (select 1 from coach_private.reminders where at <= now()) then return; end if;
  select url into u from coach_private.config; if u is null then return; end if;
  perform net.http_post(url := u, headers := jsonb_build_object('content-type', 'application/json', 'x-coach-cron', (select decrypted_secret from vault.decrypted_secrets where name = 'coach_cron')), body := '{"action":"run"}'::jsonb);
end $$;

-- only the server key may call these
do $$ declare f text; begin
  foreach f in array array['public.coach_keys(text,text)', 'public.coach_register(text,text,text,text)', 'public.coach_sync(uuid,text,jsonb)', 'public.coach_device(uuid,text)', 'public.coach_remove(uuid,text)', 'public.coach_due()', 'coach_private.tick()'] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
  end loop;
  foreach f in array array['public.coach_keys(text,text)', 'public.coach_register(text,text,text,text)', 'public.coach_sync(uuid,text,jsonb)', 'public.coach_device(uuid,text)', 'public.coach_remove(uuid,text)', 'public.coach_due()'] loop
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;

select cron.schedule('coach-push', '* * * * *', 'select coach_private.tick()');
