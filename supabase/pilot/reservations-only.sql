-- Optional setup for a dedicated pilot DB ONLY. Not an automatic migration.
-- Verify the project identity and confirm there are no real content files
-- or unexpired signed URLs before selecting the dedicated project.
-- Set CONDUSE_PILOT_SCOPE=reservations in the paired Next.js environment.
begin;
set local lock_timeout = '5s';
do $$
declare
  target text;
begin
  if not exists (select 1 from pg_catalog.pg_class where oid = 'storage.objects'::regclass and relrowsecurity)
     or not exists (select 1 from storage.buckets where id = 'condominium-files' and public is false) then
    raise exception 'O piloto exige bucket privado e RLS do Storage.';
  end if;
  foreach target in array array['financial_reports','announcements','meeting_minutes','vote_history','documents','file_assets']
  loop
    if not exists (
      select 1 from pg_catalog.pg_class
      where oid = pg_catalog.to_regclass(format('public.%I',target)) and relrowsecurity
    ) then
      raise exception 'RLS ausente em public.%', target;
    end if;
    execute format('drop policy if exists conduse_pilot_disable_content on public.%I', target);
    execute format('create policy conduse_pilot_disable_content on public.%I as restrictive for all to anon, authenticated using (false) with check (false)', target);
  end loop;
end;
$$;
drop policy if exists conduse_pilot_disable_files on storage.objects;
create policy conduse_pilot_disable_files on storage.objects
as restrictive for all to anon, authenticated
using (bucket_id is distinct from 'condominium-files')
with check (bucket_id is distinct from 'condominium-files');
commit;
