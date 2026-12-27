-- Run once in a user-owned Supabase project. Never embed a service role key.
create table if not exists public.lumi_sync (
  owner uuid not null references auth.users(id) on delete cascade,
  record_id text not null check (length(record_id) between 1 and 120),
  version bigint not null check (version >= 0),
  ciphertext text not null,
  primary key(owner,record_id)
);
alter table public.lumi_sync enable row level security;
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
