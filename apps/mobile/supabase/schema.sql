-- Run once in a user-owned Supabase project. Never embed a service role key.
create table if not exists public.lumi_sync (
  owner uuid not null references auth.users(id) on delete cascade,
  record_id text not null check (length(record_id) between 1 and 120),
  version bigint not null check (version >= 0),
  ciphertext text not null,
  primary key(owner,record_id)
);
alter table public.lumi_sync enable row level security;
-- Explicit least-privilege grants for projects with automatic API grants disabled.
revoke all on table public.lumi_sync from public, anon, authenticated;
grant select, insert, update on table public.lumi_sync to authenticated;
drop policy if exists lumi_read_own on public.lumi_sync;
create policy lumi_read_own on public.lumi_sync for select to authenticated using (owner=auth.uid());
drop policy if exists lumi_insert_own on public.lumi_sync;
create policy lumi_insert_own on public.lumi_sync for insert to authenticated with check (owner=auth.uid());
drop policy if exists lumi_update_own on public.lumi_sync;
create policy lumi_update_own on public.lumi_sync for update to authenticated using (owner=auth.uid()) with check (owner=auth.uid());
create or replace function public.lumi_sync_put(p_record_id text,p_version bigint,p_ciphertext text)
returns void language sql security invoker set search_path=public as $$
insert into public.lumi_sync(owner,record_id,version,ciphertext) values(auth.uid(),p_record_id,p_version,p_ciphertext)
on conflict(owner,record_id) do update set version=excluded.version,ciphertext=excluded.ciphertext where lumi_sync.version<excluded.version;
$$;
revoke all on function public.lumi_sync_put(text,bigint,text) from public,anon;
grant execute on function public.lumi_sync_put(text,bigint,text) to authenticated;

-- V2 compare-and-set. A stale upload never overwrites a concurrent edit.
create or replace function public.lumi_sync_compare_put(p_record_id text,p_version bigint,p_ciphertext text,p_expected_version bigint)
returns boolean language plpgsql security invoker set search_path=public as $$
declare affected integer;
begin
  if auth.uid() is null then return false; end if;
  if p_expected_version is null then
    insert into public.lumi_sync(owner,record_id,version,ciphertext)
      values(auth.uid(),p_record_id,p_version,p_ciphertext)
      on conflict(owner,record_id) do nothing;
  else
    update public.lumi_sync set version=p_version,ciphertext=p_ciphertext
      where owner=auth.uid() and record_id=p_record_id and version=p_expected_version and p_version>version;
  end if;
  get diagnostics affected = row_count;
  return affected=1;
end;
$$;
revoke all on function public.lumi_sync_compare_put(text,bigint,text,bigint) from public,anon;
grant execute on function public.lumi_sync_compare_put(text,bigint,text,bigint) to authenticated;
