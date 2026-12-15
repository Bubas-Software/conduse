-- A verified email and condominium approval are separate requirements.
create function private.require_email_before_resident_approval()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1
    from auth.users as resident
    where resident.id = new.user_id and resident.email_confirmed_at is not null
  ) then
    raise exception 'O morador ainda precisa confirmar o e-mail.'
      using errcode = 'PCE01';
  end if;
  return new;
end;
$$;

revoke all on function private.require_email_before_resident_approval() from public, anon, authenticated;

create trigger memberships_require_confirmed_resident_email
before update of status on public.memberships
for each row
when (old.status = 'pending' and old.role = 'resident' and new.status = 'active')
execute function private.require_email_before_resident_approval();

-- The Next.js application no longer needs the previous administrative RPC.
-- This also prevents older deployed Edge code from using that RPC after migration.
revoke execute on function public.prepare_resident_invite_signup(uuid, text, text, text) from service_role;
