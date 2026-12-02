-- A condominium invitation is reusable: the resident reports the unit while
-- registering, and the administration validates it when approving the request.
-- Keep unit-specific invitations working for links created before this change.
alter table private.unit_invitations
  alter column unit_id drop not null;

create unique index unit_invitations_one_active_condo_invite_idx
  on private.unit_invitations (condominium_id)
  where unit_id is null and revoked_at is null;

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
begin
  if char_length(submitted_name) < 2 or char_length(submitted_name) > 120 then
    submitted_name := split_part(coalesce(new.email, 'morador@conduse.invalid'), '@', 1);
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

create or replace function public.resolve_unit_invitation(p_token uuid)
returns table (
  condominium_id uuid,
  condominium_name text,
  condominium_slug text,
  unit_id uuid,
  unit_label text,
  expires_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    invitation.condominium_id,
    condominium.name,
    condominium.slug,
    unit.id,
    unit.label,
    invitation.expires_at
  from private.unit_invitations invitation
  join public.condominiums condominium on condominium.id = invitation.condominium_id
  left join public.units unit
    on unit.id = invitation.unit_id
    and unit.condominium_id = invitation.condominium_id
  where invitation.token = p_token
    and invitation.revoked_at is null
    and invitation.expires_at > now()
    and condominium.is_active
    and (invitation.unit_id is null or unit.is_active);
$$;

create or replace function public.create_unit_invitation(p_condominium_id uuid, p_unit_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  existing_token uuid;
  new_token uuid := gen_random_uuid();
begin
  if (select auth.uid()) is null then
    raise exception 'Sessão autenticada obrigatória.' using errcode = '42501';
  end if;
  if not private.is_condominium_admin(p_condominium_id) then
    raise exception 'Apenas a administração do condomínio pode gerar convites.' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.condominiums condominium
    where condominium.id = p_condominium_id and condominium.is_active
  ) then
    raise exception 'Condomínio não encontrado ou inativo.' using errcode = 'P0002';
  end if;

  if p_unit_id is null then
    -- Serialize generation for this condo and reuse its still-valid link.
    perform pg_advisory_xact_lock(hashtextextended(p_condominium_id::text, 2));
    select invitation.token into existing_token
    from private.unit_invitations invitation
    where invitation.condominium_id = p_condominium_id
      and invitation.unit_id is null
      and invitation.revoked_at is null
      and invitation.expires_at > now()
    for update;

    if existing_token is not null then
      return existing_token;
    end if;

    update private.unit_invitations
    set revoked_at = now()
    where condominium_id = p_condominium_id
      and unit_id is null
      and revoked_at is null;

    insert into private.unit_invitations (
      condominium_id, unit_id, created_by, expires_at
    ) values (
      p_condominium_id, null, (select auth.uid()), now() + interval '90 days'
    )
    returning token into new_token;
    return new_token;
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_unit_id::text, 2));
  if not exists (
    select 1
    from public.units unit
    join public.condominiums condominium on condominium.id = unit.condominium_id
    where unit.id = p_unit_id
      and unit.condominium_id = p_condominium_id
      and unit.is_active
      and condominium.is_active
  ) then
    raise exception 'Unidade não encontrada ou inativa.' using errcode = 'P0002';
  end if;

  update private.unit_invitations
  set revoked_at = now()
  where unit_id = p_unit_id
    and revoked_at is null;

  insert into private.unit_invitations (
    condominium_id, unit_id, created_by, expires_at
  ) values (
    p_condominium_id, p_unit_id, (select auth.uid()), now() + interval '90 days'
  )
  returning token into new_token;
  return new_token;
end;
$$;

drop function public.request_condominium_membership_from_invite(uuid, text);

create function public.request_condominium_membership_from_invite(
  p_token uuid,
  p_full_name text,
  p_unit_label text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := (select auth.uid());
  target_condominium_id uuid;
  selected_unit_label text;
  target_unit_label text;
  existing_membership public.memberships%rowtype;
  cleaned_name text := trim(coalesce(p_full_name, ''));
  cleaned_unit_label text := trim(coalesce(p_unit_label, ''));
begin
  if current_user_id is null then
    raise exception 'Entre na sua conta para solicitar acesso.' using errcode = '42501';
  end if;
  if char_length(cleaned_name) < 2 or char_length(cleaned_name) > 120 then
    raise exception 'Informe seu nome completo.' using errcode = '22023';
  end if;

  select invitation.condominium_id, unit.label
  into target_condominium_id, selected_unit_label
  from private.unit_invitations invitation
  join public.condominiums condominium on condominium.id = invitation.condominium_id
  left join public.units unit
    on unit.id = invitation.unit_id
    and unit.condominium_id = invitation.condominium_id
  where invitation.token = p_token
    and invitation.revoked_at is null
    and invitation.expires_at > now()
    and condominium.is_active
    and (invitation.unit_id is null or unit.is_active)
  for update of invitation;

  if target_condominium_id is null then
    raise exception 'Este convite expirou ou foi cancelado.' using errcode = 'P0002';
  end if;

  if selected_unit_label is null then
    if char_length(cleaned_unit_label) < 1 or char_length(cleaned_unit_label) > 80 then
      raise exception 'Informe uma unidade válida.' using errcode = '22023';
    end if;
    target_unit_label := cleaned_unit_label;
  else
    -- Ignore client-supplied unit labels for links that predate this flow.
    target_unit_label := selected_unit_label;
  end if;

  update public.profiles
  set full_name = cleaned_name
  where id = current_user_id;

  select membership.* into existing_membership
  from public.memberships membership
  where membership.condominium_id = target_condominium_id
    and membership.user_id = current_user_id
  for update;

  if existing_membership.id is not null then
    if existing_membership.status = 'pending' then
      update public.memberships
      set requested_unit = target_unit_label
      where id = existing_membership.id;
      return;
    end if;
    raise exception 'Esta conta já tem um vínculo neste condomínio. Fale com a administração para alterar a unidade.' using errcode = 'P0001';
  end if;

  insert into public.memberships (condominium_id, user_id, requested_unit, role, status)
  values (target_condominium_id, current_user_id, target_unit_label, 'resident', 'pending');
end;
$$;

revoke all on function public.request_condominium_membership_from_invite(uuid, text, text) from public, anon;
grant execute on function public.request_condominium_membership_from_invite(uuid, text, text) to authenticated;
