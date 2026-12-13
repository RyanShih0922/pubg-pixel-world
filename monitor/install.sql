begin;
create schema if not exists pw_private;
revoke all on schema pw_private from public, anon, authenticated;
create table if not exists pw_private.devices (
  device text primary key, owner_id uuid not null references auth.users(id) on delete cascade,
  digest bytea not null unique
);
alter table pw_private.devices enable row level security;
revoke all on table pw_private.devices from public, anon, authenticated;
create table if not exists public.pw_live (
  device text primary key references pw_private.devices on delete cascade,
  updated_at timestamptz not null default now(), state jsonb not null
);
create table if not exists public.pw_events (
  device text references pw_private.devices on delete cascade,
  seq bigint generated always as identity, id uuid not null, received_at timestamptz not null default now(), detail jsonb not null,
  primary key(device,id)
);
create index if not exists pw_history on public.pw_events(received_at desc);
alter table public.pw_live enable row level security;
alter table public.pw_events enable row level security;
revoke all on public.pw_live,public.pw_events from public,anon,authenticated;
grant select on public.pw_live,public.pw_events to authenticated;
create or replace function pw_private.can_view(d text) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from pw_private.devices where device=d and owner_id=auth.uid())
$$;
revoke all on function pw_private.can_view(text) from public,anon;
grant execute on function pw_private.can_view(text) to authenticated;
drop policy if exists read_live on public.pw_live;
create policy read_live on public.pw_live for select to authenticated
 using (pw_private.can_view(device) and updated_at > now()-interval '7 days');
drop policy if exists read_events on public.pw_events;
create policy read_events on public.pw_events for select to authenticated
 using (pw_private.can_view(device) and received_at > now()-interval '7 days');

create or replace function public.pw_upload(token text, snapshot jsonb, batch jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare d text;
begin
 select device into d from pw_private.devices where digest=sha256(convert_to(token,'UTF8'));
 if d is null then raise exception 'Invalid device'; end if;
 if jsonb_typeof(snapshot) <> 'object' or jsonb_array_length(batch)>50
 or octet_length(snapshot::text)>262144 or octet_length(batch::text)>262144
 then raise exception 'Invalid payload'; end if;
 insert into public.pw_live(device,state) values(d,snapshot)
 on conflict(device) do update set state=excluded.state,updated_at=now();
 insert into public.pw_events(device,id,detail)
 select d,(value->>'id')::uuid,value from jsonb_array_elements(batch)
 on conflict do nothing;
end $$;
revoke all on function public.pw_upload(text,jsonb,jsonb) from public,authenticated;
grant execute on function public.pw_upload(text,jsonb,jsonb) to anon;
create extension if not exists pg_cron;
select cron.schedule('pw-cleanup','17 * * * *',$job$
 delete from public.pw_events where received_at < now()-interval '7 days';
 delete from public.pw_live where updated_at < now()-interval '7 days';
$job$);
commit;
