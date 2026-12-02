-- First condominium admins are email-invited and do not need an apartment.
alter table public.memberships
  alter column requested_unit drop not null;

alter table public.condominium_admin_invites
  alter column unit_label drop not null;

update public.condominium_admin_invites
set unit_label = null
where accepted_at is null and revoked_at is null;

-- Resident signups are bound to an opaque, unit-specific invitation.
create table private.unit_invitations (
  id uuid primary key default gen_random_uuid(),
  token uuid not null unique default gen_random_uuid(),
  condominium_id uuid not null references public.condominiums (id) on delete cascade,
  unit_id uuid not null references public.units (id) on delete cascade,
  created_by uuid not null references auth.users (id) on delete restrict,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz
);

create index unit_invitations_unit_active_idx
  on private.unit_invitations (unit_id, expires_at desc)
  where revoked_at is null;

alter table private.unit_invitations enable row level security;
revoke all on table private.unit_invitations from public, anon, authenticated;

-- The Auth trigger creates profiles only for the platform allowlist or valid invitations.
create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  selected_condominium_id uuid;
  selected_unit_label text;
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
    join public.units unit on unit.id = invitation.unit_id and unit.condominium_id = invitation.condominium_id
    where invitation.token = invitation_token
      and invitation.revoked_at is null
      and invitation.expires_at > now()
      and condominium.is_active
      and unit.is_active;

    if selected_condominium_id is null then
      raise exception 'Este convite expirou ou foi cancelado.' using errcode = '42501';
    end if;
  end if;

  insert into public.profiles (id, full_name)
  values (new.id, submitted_name);

  if selected_condominium_id is not null then
    insert into public.memberships (condominium_id, user_id, requested_unit, role, status)
    values (selected_condominium_id, new.id, selected_unit_label, 'resident', 'pending');
  end if;

  return new;
end;
$$;

create or replace function public.invite_condominium_admin(
  p_condominium_id uuid,
  p_email text,
  p_unit_label text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_email text := lower(trim(coalesce(p_email, '')));
  invite_id uuid;
begin
  if not private.is_platform_admin() then
    raise exception 'Apenas a administração da plataforma pode convidar administradores.' using errcode = '42501';
  end if;
  if target_email !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' or char_length(target_email) > 254 then
    raise exception 'E-mail inválido.' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_condominium_id::text, 1));

  if not exists (
    select 1 from public.condominiums condominium
    where condominium.id = p_condominium_id and condominium.is_active
  ) then
    raise exception 'Condomínio não encontrado ou suspenso.' using errcode = 'P0002';
  end if;
  if exists (
    select 1 from public.memberships membership
    where membership.condominium_id = p_condominium_id
      and membership.status = 'active'
      and membership.role = 'admin'
  ) then
    raise exception 'Este condomínio já tem um administrador ativo.' using errcode = '23505';
  end if;

  update public.condominium_admin_invites invitation
  set email = target_email,
      unit_label = null,
      created_by = (select auth.uid()),
      created_at = now(),
      expires_at = now() + interval '30 days'
  where invitation.id = (
    select current_invite.id
    from public.condominium_admin_invites current_invite
    where current_invite.condominium_id = p_condominium_id
      and current_invite.accepted_at is null
      and current_invite.revoked_at is null
    order by current_invite.created_at desc
    limit 1
    for update
  )
  returning invitation.id into invite_id;

  if invite_id is null then
    insert into public.condominium_admin_invites (
      condominium_id, email, unit_label, created_by, expires_at
    ) values (
      p_condominium_id, target_email, null, (select auth.uid()), now() + interval '30 days'
    )
    returning id into invite_id;
  end if;

  return invite_id;
end;
$$;

create or replace function public.create_condominium_with_admin_invite(
  p_name text,
  p_slug text,
  p_admin_email text,
  p_unit_label text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_name text := trim(coalesce(p_name, ''));
  target_slug text := trim(coalesce(p_slug, ''));
  new_condominium_id uuid;
begin
  if not private.is_platform_admin() then
    raise exception 'Apenas a administração da plataforma pode cadastrar condomínios.' using errcode = '42501';
  end if;
  if char_length(target_name) < 2 or char_length(target_name) > 120 then
    raise exception 'Informe o nome do condomínio.' using errcode = '22023';
  end if;
  if target_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' or char_length(target_slug) > 80 then
    raise exception 'Use um identificador com letras minúsculas, números e hífens.' using errcode = '22023';
  end if;

  insert into public.condominiums (name, slug)
  values (target_name, target_slug)
  returning id into new_condominium_id;

  perform public.invite_condominium_admin(new_condominium_id, p_admin_email, null);
  return new_condominium_id;
end;
$$;

create or replace function public.accept_condominium_admin_invites()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := (select auth.uid());
  current_email text;
  invitation public.condominium_admin_invites%rowtype;
  accepted_count integer := 0;
begin
  if current_user_id is null then
    raise exception 'Entre na sua conta para aceitar o convite.' using errcode = '42501';
  end if;

  select lower(auth_user.email) into current_email
  from auth.users auth_user
  where auth_user.id = current_user_id
    and auth_user.email_confirmed_at is not null;
  if current_email is null then
    raise exception 'Confirme seu e-mail antes de aceitar o convite.' using errcode = '42501';
  end if;

  for invitation in
    select admin_invite.*
    from public.condominium_admin_invites admin_invite
    join public.condominiums condominium on condominium.id = admin_invite.condominium_id
    where admin_invite.email = current_email
      and admin_invite.accepted_at is null
      and admin_invite.revoked_at is null
      and admin_invite.expires_at > now()
      and condominium.is_active
    order by admin_invite.created_at
    for update of admin_invite
  loop
    insert into public.memberships (
      condominium_id, user_id, requested_unit, role, status, reviewed_by, reviewed_at
    ) values (
      invitation.condominium_id, current_user_id, null, 'admin', 'active', invitation.created_by, now()
    )
    on conflict (condominium_id, user_id) do update
      set requested_unit = null,
          role = 'admin',
          status = 'active',
          reviewed_by = excluded.reviewed_by,
          reviewed_at = excluded.reviewed_at;

    update public.condominium_admin_invites
    set accepted_by = current_user_id, accepted_at = now()
    where id = invitation.id;

    accepted_count := accepted_count + 1;
  end loop;

  return accepted_count;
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
  join public.units unit on unit.id = invitation.unit_id and unit.condominium_id = invitation.condominium_id
  where invitation.token = p_token
    and invitation.revoked_at is null
    and invitation.expires_at > now()
    and condominium.is_active
    and unit.is_active;
$$;

create or replace function public.create_unit_invitation(p_condominium_id uuid, p_unit_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_token uuid := gen_random_uuid();
begin
  if (select auth.uid()) is null then
    raise exception 'Sessão autenticada obrigatória.' using errcode = '42501';
  end if;
  if not private.is_condominium_admin(p_condominium_id) then
    raise exception 'Apenas a administração do condomínio pode gerar convites.' using errcode = '42501';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_unit_id::text, 2));

  if not exists (
    select 1 from public.units unit
    where unit.id = p_unit_id
      and unit.condominium_id = p_condominium_id
      and unit.is_active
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

create or replace function public.request_condominium_membership_from_invite(p_token uuid, p_full_name text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := (select auth.uid());
  target_condominium_id uuid;
  target_unit_label text;
  target_token uuid;
  existing_membership public.memberships%rowtype;
  cleaned_name text := trim(coalesce(p_full_name, ''));
begin
  if current_user_id is null then
    raise exception 'Entre na sua conta para solicitar acesso.' using errcode = '42501';
  end if;
  if char_length(cleaned_name) < 2 or char_length(cleaned_name) > 120 then
    raise exception 'Informe seu nome completo.' using errcode = '22023';
  end if;

  select invitation.condominium_id, unit.label, invitation.token
  into target_condominium_id, target_unit_label, target_token
  from private.unit_invitations invitation
  join public.condominiums condominium on condominium.id = invitation.condominium_id
  join public.units unit on unit.id = invitation.unit_id and unit.condominium_id = invitation.condominium_id
  where invitation.token = p_token
    and invitation.revoked_at is null
    and invitation.expires_at > now()
    and condominium.is_active
    and unit.is_active
  for update of invitation;

  if target_condominium_id is null then
    raise exception 'Este convite expirou ou foi cancelado.' using errcode = 'P0002';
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

revoke all on function private.handle_new_user() from public, anon, authenticated;
revoke all on function public.invite_condominium_admin(uuid, text, text) from public, anon;
revoke all on function public.create_condominium_with_admin_invite(text, text, text, text) from public, anon;
revoke all on function public.accept_condominium_admin_invites() from public, anon;
revoke all on function public.resolve_unit_invitation(uuid) from public;
revoke all on function public.create_unit_invitation(uuid, uuid) from public, anon;
revoke all on function public.request_condominium_membership_from_invite(uuid, text) from public, anon;

grant execute on function public.invite_condominium_admin(uuid, text, text) to authenticated;
grant execute on function public.create_condominium_with_admin_invite(text, text, text, text) to authenticated;
grant execute on function public.accept_condominium_admin_invites() to authenticated;
grant execute on function public.resolve_unit_invitation(uuid) to anon, authenticated;
grant execute on function public.create_unit_invitation(uuid, uuid) to authenticated;
grant execute on function public.request_condominium_membership_from_invite(uuid, text) to authenticated;
