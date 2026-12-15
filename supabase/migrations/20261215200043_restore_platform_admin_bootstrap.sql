-- Restore controlled bootstrap without changing either condominium invitation flow.
create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  selected_condominium_id uuid;
  selected_unit_label text;
  submitted_unit_label text := trim(coalesce(new.raw_user_meta_data ->> 'requested_unit', ''));
  submitted_name text := trim(coalesce(new.raw_user_meta_data ->> 'full_name', ''));
  invitation_token uuid;
  normalized_email text := lower(trim(coalesce(new.email, '')));
begin
  if char_length(submitted_name) < 2 or char_length(submitted_name) > 120 then
    submitted_name := split_part(coalesce(new.email, 'morador@conduse.invalid'), '@', 1);
  end if;

  -- Auth records the invitation after creating the passwordless account.
  -- This step creates only its profile, not a global role.
  if coalesce(new.encrypted_password, '') = '' and exists (
    select 1 from private.platform_admin_allowlist allowed
    where allowed.email = normalized_email
  ) then
    insert into public.profiles (id, full_name) values (new.id, submitted_name);
    return new;
  end if;

  if not exists (
    select 1
    from public.condominium_admin_invites invitation
    join public.condominiums condominium on condominium.id = invitation.condominium_id
    where invitation.email = lower(new.email)
      and invitation.accepted_at is null
      and invitation.revoked_at is null
      and invitation.expires_at > now()
      and condominium.is_active
  ) then
    begin
      invitation_token := nullif(new.raw_user_meta_data ->> 'invitation_token', '')::uuid;
    exception when invalid_text_representation then
      invitation_token := null;
    end;

    if invitation_token is null then
      raise exception 'Este cadastro precisa de um convite válido.' using errcode = '42501';
    end if;

    select invitation.condominium_id, unit.label
    into selected_condominium_id, selected_unit_label
    from private.unit_invitations invitation
    join public.condominiums condominium on condominium.id = invitation.condominium_id
    left join public.units unit
      on unit.id = invitation.unit_id
      and unit.condominium_id = invitation.condominium_id
    where invitation.token = invitation_token
      and invitation.revoked_at is null
      and invitation.expires_at > now()
      and condominium.is_active
      and (invitation.unit_id is null or unit.is_active);

    if selected_condominium_id is null then
      raise exception 'Este convite expirou ou foi cancelado.' using errcode = '42501';
    end if;

    if selected_unit_label is null then
      if char_length(submitted_unit_label) < 1 or char_length(submitted_unit_label) > 80 then
        raise exception 'Informe uma unidade válida.' using errcode = '22023';
      end if;
    else
      -- A unidade em convites antigos vem do token, nunca do metadata do cliente.
      submitted_unit_label := selected_unit_label;
    end if;
  end if;

  insert into public.profiles (id, full_name)
  values (new.id, submitted_name);

  if selected_condominium_id is not null then
    insert into public.memberships (condominium_id, user_id, requested_unit, role, status)
    values (selected_condominium_id, new.id, submitted_unit_label, 'resident', 'pending');
  end if;

  return new;
end;
$$;


-- invited_at is set by Auth administration, not from user-controlled metadata.
-- The existing is_platform_admin() also requires a verified email.
create or replace function private.provision_invited_platform_admin()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.platform_admins (user_id, email)
  select new.id, allowed.email
  from private.platform_admin_allowlist allowed
  where allowed.email = lower(trim(new.email))
  on conflict do nothing;
  return new;
end;
$$;

revoke all on function private.provision_invited_platform_admin() from public, anon, authenticated;

drop trigger if exists on_auth_platform_admin_invited on auth.users;
create trigger on_auth_platform_admin_invited
after insert or update of invited_at on auth.users
for each row
when (new.invited_at is not null)
execute function private.provision_invited_platform_admin();
