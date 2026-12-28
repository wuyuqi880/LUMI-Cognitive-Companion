-- Optional M4 background delivery. Run only on the user's own Supabase project.
-- The server stores endpoints and due times, never titles or plaintext Life data.
begin;
create schema if not exists lumi_push;
revoke all on schema lumi_push from public, anon, authenticated;
create table if not exists lumi_push.config (
  singleton boolean primary key default true check(singleton),
  public_key text not null check(public_key ~ '^[A-Za-z0-9_-]{87}$')
);
create table if not exists lumi_push.devices (
  owner uuid not null references auth.users(id) on delete cascade,
  device uuid not null,
  endpoint text not null unique,
  primary key(owner,device)
);
create table if not exists lumi_push.jobs (
  owner uuid not null,
  device uuid not null,
  due bigint not null,
  attempts integer not null default 0,
  next_attempt timestamptz not null default now(),
  state text not null default 'pending' check(state in ('pending','sending','sent','dead')),
  primary key(owner,device,due),
  foreign key(owner,device) references lumi_push.devices(owner,device) on delete cascade
);
create index if not exists lumi_push_due on lumi_push.jobs(state,next_attempt,due);
alter table lumi_push.config enable row level security;
alter table lumi_push.devices enable row level security;
alter table lumi_push.jobs enable row level security;
revoke all on all tables in schema lumi_push from public, anon, authenticated;
create or replace function public.lumi_push_public_key() returns text
language sql security definer set search_path='' as $$
  select public_key from lumi_push.config where singleton and auth.uid() is not null
$$;
create or replace function public.lumi_push_replace(p_device uuid,p_endpoint text,p_due bigint[])
returns integer language plpgsql security definer set search_path='' as $$
declare
  who uuid:=auth.uid();
  current_ms bigint:=floor(extract(epoch from clock_timestamp())*1000)::bigint;
  count_jobs integer;
begin
  if who is null or p_device is null then raise exception 'Authentication required'; end if;
  perform pg_advisory_xact_lock(hashtext(who::text));
  if p_endpoint is null then
    delete from lumi_push.devices where owner=who and device=p_device;
    return 0;
  end if;
  if length(p_endpoint)>2048 or p_endpoint !~ '^https://(web\.push\.apple\.com|fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com)/[^[:space:]#]+$' then
    raise exception 'Unsupported push endpoint';
  end if;
  if p_due is null or cardinality(p_due)>128 or exists(select 1 from unnest(p_due) d where d is null or d>current_ms+2592000000) then
    raise exception 'Invalid reminder schedule';
  end if;
  if not exists(select 1 from lumi_push.config where singleton) then raise exception 'Push is not configured'; end if;
  if not exists(select 1 from lumi_push.devices where owner=who and device=p_device)
    and (select count(*) from lumi_push.devices where owner=who)>=5 then raise exception 'Device limit'; end if;
  -- A changed browser endpoint invalidates old jobs.
  delete from lumi_push.devices where owner=who and device=p_device and endpoint<>p_endpoint;
  insert into lumi_push.devices(owner,device,endpoint) values(who,p_device,p_endpoint)
    on conflict(owner,device) do nothing;
  -- Only replace the outstanding schedule; keep existing sent entries for deduplication.
  delete from lumi_push.jobs where owner=who and device=p_device
    and state in ('pending','sending') and not(due=any(p_due));
  insert into lumi_push.jobs(owner,device,due)
    select who,p_device,d from (select distinct unnest(p_due) d) s where d>current_ms
    on conflict(owner,device,due) do nothing;
  select count(*) into count_jobs from lumi_push.jobs where owner=who and device=p_device and state in ('pending','sending');
  return count_jobs;
end;
$$;
create or replace function public.lumi_push_claim()
returns table(owner uuid,device uuid,due bigint,attempt integer,endpoint text)
language plpgsql security definer set search_path='' as $$
begin
  delete from lumi_push.jobs j where j.due < floor(extract(epoch from now())*1000)::bigint-43200000;
  return query
    with picked as (
      select j.owner,j.device,j.due from lumi_push.jobs j
      where j.state in ('pending','sending') and j.next_attempt<=now()
        and j.due<=floor(extract(epoch from now())*1000)::bigint and j.attempts<5
      order by j.due limit 20 for update skip locked
    ), changed as (
      update lumi_push.jobs j set state='sending',attempts=j.attempts+1,next_attempt=now()+interval '2 minutes'
      from picked p where (j.owner,j.device,j.due)=(p.owner,p.device,p.due)
      returning j.owner,j.device,j.due,j.attempts
    )
    select c.owner,c.device,c.due,c.attempts,d.endpoint from changed c
      join lumi_push.devices d on (d.owner,d.device)=(c.owner,c.device);
end;
$$;
create or replace function public.lumi_push_finish(p_owner uuid,p_device uuid,p_due bigint,p_attempt integer,p_endpoint text,p_outcome text)
returns void language plpgsql security definer set search_path='' as $$
begin
  if p_outcome not in ('sent','retry','expired','dead') then raise exception 'Invalid outcome'; end if;
  if not exists(select 1 from lumi_push.devices d where d.owner=p_owner and d.device=p_device and d.endpoint=p_endpoint) then return; end if;
  if not exists(select 1 from lumi_push.jobs j where j.owner=p_owner and j.device=p_device and j.due=p_due and j.attempts=p_attempt and j.state='sending') then return; end if;
  if p_outcome='expired' then
    delete from lumi_push.devices where owner=p_owner and device=p_device and endpoint=p_endpoint;
  else
    update lumi_push.jobs set state=case when p_outcome='sent' then 'sent' when p_outcome='retry' and p_attempt<5 then 'pending' else 'dead' end,
      next_attempt=now()+interval '2 minutes'
      where owner=p_owner and device=p_device and due=p_due and attempts=p_attempt and state='sending';
  end if;
end;
$$;
revoke all on function public.lumi_push_public_key() from public,anon,authenticated;
revoke all on function public.lumi_push_replace(uuid,text,bigint[]) from public,anon,authenticated;
revoke all on function public.lumi_push_claim() from public,anon,authenticated;
revoke all on function public.lumi_push_finish(uuid,uuid,bigint,integer,text,text) from public,anon,authenticated;
grant execute on function public.lumi_push_public_key() to authenticated;
grant execute on function public.lumi_push_replace(uuid,text,bigint[]) to authenticated;
grant execute on function public.lumi_push_claim() to service_role;
grant execute on function public.lumi_push_finish(uuid,uuid,bigint,integer,text,text) to service_role;
commit;
