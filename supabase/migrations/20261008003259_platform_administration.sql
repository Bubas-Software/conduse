alter table public.condominiums
  add column is_active boolean not null default true;

create table private.platform_admin_allowlist (
  email text primary key check (email = lower(trim(email))),
  created_at timestamptz not null default now()
);

insert into private.platform_admin_allowlist (email)
values ('lucas.bueno@bubassoftware.com.br')
on conflict (email) do nothing;

create table public.platform_admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  email text not null unique check (email = lower(trim(email))),
  created_at timestamptz not null default now()
);

alter table private.platform_admin_allowlist enable row level security;
alter table public.platform_admins enable row level security;
revoke all on table private.platform_admin_allowlist from public, anon, authenticated;
revoke all on table public.platform_admins from public, anon, authenticated;

create table public.condominium_admin_invites (
  id uuid primary key default gen_random_uuid(),
  condominium_id uuid not null references public.condominiums (id) on delete cascade,
  email text not null check (email = lower(trim(email))),
  unit_label text not null check (char_length(trim(unit_label)) between 1 and 80),
  created_by uuid not null references auth.users (id) on delete restrict,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  accepted_by uuid references auth.users (id) on delete set null,
  accepted_at timestamptz,
  revoked_at timestamptz,
  revoked_by uuid references auth.users (id) on delete set null
);

create unique index condominium_admin_invites_one_open_per_condo_idx
  on public.condominium_admin_invites (condominium_id)
  where accepted_at is null and revoked_at is null;
create index condominium_admin_invites_email_idx
  on public.condominium_admin_invites (email, expires_at)
  where accepted_at is null and revoked_at is null;

alter table public.condominium_admin_invites enable row level security;
revoke all on table public.condominium_admin_invites from public, anon, authenticated;

create or replace function private.is_condominium_member(p_condominium_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.memberships m
    join public.condominiums c on c.id = m.condominium_id
    where m.condominium_id = p_condominium_id
      and m.user_id = (select auth.uid())
      and m.status = 'active'
      and c.is_active
  );
$$;

create or replace function private.is_condominium_admin(p_condominium_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.memberships m
    join public.condominiums c on c.id = m.condominium_id
    where m.condominium_id = p_condominium_id
      and m.user_id = (select auth.uid())
      and m.status = 'active'
      and m.role = 'admin'
      and c.is_active
  );
$$;

create or replace function private.is_platform_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.platform_admins pa
    join auth.users u on u.id = pa.user_id
    join private.platform_admin_allowlist allowed
      on allowed.email = lower(u.email)
    where pa.user_id = (select auth.uid())
      and pa.email = lower(u.email)
      and u.email_confirmed_at is not null
  );
$$;

create or replace function public.is_platform_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_platform_admin();
$$;

create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  selected_condominium_id uuid;
  submitted_name text := trim(coalesce(new.raw_user_meta_data ->> 'full_name', ''));
  submitted_unit text := trim(coalesce(new.raw_user_meta_data ->> 'apartment_label', ''));
  submitted_slug text := trim(coalesce(new.raw_user_meta_data ->> 'condominium_slug', ''));
begin
  if char_length(submitted_name) < 2 or char_length(submitted_name) > 120 then
    raise exception 'Nome inválido para cadastro.' using errcode = '22023';
  end if;

  insert into public.profiles (id, full_name)
  values (new.id, submitted_name);

  if exists (
    select 1 from private.platform_admin_allowlist allowed
    where allowed.email = lower(new.email)
  ) then
    insert into public.platform_admins (user_id, email)
    values (new.id, lower(new.email));
    return new;
  end if;

  if char_length(submitted_unit) < 1 or char_length(submitted_unit) > 80 then
    raise exception 'Apartamento inválido para cadastro.' using errcode = '22023';
  end if;

  select c.id into selected_condominium_id
  from public.condominiums c
  where c.slug = submitted_slug and c.is_active;

  if selected_condominium_id is null then
    raise exception 'Condomínio não encontrado ou indisponível.' using errcode = '22023';
  end if;

  insert into public.memberships (condominium_id, user_id, requested_unit)
  values (selected_condominium_id, new.id, submitted_unit);

  return new;
end;
$$;

create or replace function public.platform_list_condominiums()
returns table (
  condominium_id uuid,
  condominium_name text,
  slug text,
  is_active boolean,
  created_at timestamptz,
  active_members bigint,
  pending_members bigint,
  active_admins bigint,
  first_admin_email text,
  first_admin_status text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.is_platform_admin() then
    raise exception 'Apenas a administração da plataforma pode consultar os condomínios.' using errcode = '42501';
  end if;

  return query
  select
    c.id,
    c.name,
    c.slug,
    c.is_active,
    c.created_at,
    (select count(*) from public.memberships m where m.condominium_id = c.id and m.status = 'active'),
    (select count(*) from public.memberships m where m.condominium_id = c.id and m.status = 'pending'),
    (select count(*) from public.memberships m where m.condominium_id = c.id and m.status = 'active' and m.role = 'admin'),
    latest_invite.email,
    case
      when latest_invite.accepted_at is not null then 'aceito'
      when latest_invite.revoked_at is not null then 'cancelado'
      when latest_invite.expires_at <= now() then 'expirado'
      when latest_invite.id is not null then 'pendente'
      else null
    end
  from public.condominiums c
  left join lateral (
    select i.id, i.email, i.accepted_at, i.revoked_at, i.expires_at
    from public.condominium_admin_invites i
    where i.condominium_id = c.id
    order by i.created_at desc
    limit 1
  ) latest_invite on true
  order by c.created_at desc, c.name;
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
  target_unit text := trim(coalesce(p_unit_label, ''));
  invite_id uuid;
begin
  if not private.is_platform_admin() then
    raise exception 'Apenas a administração da plataforma pode convidar administradores.' using errcode = '42501';
  end if;
  if target_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' or char_length(target_email) > 254 then
    raise exception 'E-mail inválido.' using errcode = '22023';
  end if;
  if char_length(target_unit) < 1 or char_length(target_unit) > 80 then
    raise exception 'Informe a unidade do primeiro administrador.' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_condominium_id::text, 1));

  if not exists (
    select 1 from public.condominiums c where c.id = p_condominium_id and c.is_active
  ) then
    raise exception 'Condomínio não encontrado ou suspenso.' using errcode = 'P0002';
  end if;
  if exists (
    select 1 from public.memberships m
    where m.condominium_id = p_condominium_id and m.status = 'active' and m.role = 'admin'
  ) then
    raise exception 'Este condomínio já tem um administrador ativo.' using errcode = '23505';
  end if;

  update public.condominium_admin_invites i
  set email = target_email,
      unit_label = target_unit,
      created_by = (select auth.uid()),
      created_at = now(),
      expires_at = now() + interval '30 days'
  where i.id = (
    select current_invite.id
    from public.condominium_admin_invites current_invite
    where current_invite.condominium_id = p_condominium_id
      and current_invite.accepted_at is null
      and current_invite.revoked_at is null
    order by current_invite.created_at desc
    limit 1
    for update
  )
  returning i.id into invite_id;

  if invite_id is null then
    insert into public.condominium_admin_invites (
      condominium_id, email, unit_label, created_by, expires_at
    ) values (
      p_condominium_id, target_email, target_unit, (select auth.uid()), now() + interval '30 days'
    ) returning id into invite_id;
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

  perform public.invite_condominium_admin(new_condominium_id, p_admin_email, p_unit_label);
  return new_condominium_id;
end;
$$;

create or replace function public.set_condominium_active(p_condominium_id uuid, p_active boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_platform_admin() then
    raise exception 'Apenas a administração da plataforma pode alterar o status do condomínio.' using errcode = '42501';
  end if;
  update public.condominiums set is_active = p_active where id = p_condominium_id;
  if not found then
    raise exception 'Condomínio não encontrado.' using errcode = 'P0002';
  end if;
end;
$$;

create or replace function public.revoke_condominium_admin_invite(p_condominium_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_platform_admin() then
    raise exception 'Apenas a administração da plataforma pode cancelar convites.' using errcode = '42501';
  end if;
  update public.condominium_admin_invites i
  set revoked_at = now(), revoked_by = (select auth.uid())
  where i.id = (
    select current_invite.id
    from public.condominium_admin_invites current_invite
    where current_invite.condominium_id = p_condominium_id
      and current_invite.accepted_at is null
      and current_invite.revoked_at is null
    order by current_invite.created_at desc
    limit 1
    for update
  );
  if not found then
    raise exception 'Não há convite pendente para cancelar.' using errcode = 'P0002';
  end if;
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
  target_unit_id uuid;
  accepted_count integer := 0;
begin
  if current_user_id is null then
    raise exception 'Entre na sua conta para aceitar o convite.' using errcode = '42501';
  end if;

  select lower(u.email) into current_email
  from auth.users u
  where u.id = current_user_id and u.email_confirmed_at is not null;
  if current_email is null then
    raise exception 'Confirme seu e-mail antes de aceitar o convite.' using errcode = '42501';
  end if;

  for invitation in
    select i.*
    from public.condominium_admin_invites i
    join public.condominiums c on c.id = i.condominium_id
    where i.email = current_email
      and i.accepted_at is null
      and i.revoked_at is null
      and i.expires_at > now()
      and c.is_active
    order by i.created_at
    for update of i
  loop
    insert into public.units (condominium_id, label)
    values (invitation.condominium_id, invitation.unit_label)
    on conflict (condominium_id, label) do update set is_active = true
    returning id into target_unit_id;

    insert into public.memberships (
      condominium_id, user_id, requested_unit, role, status, reviewed_by, reviewed_at
    ) values (
      invitation.condominium_id, current_user_id, invitation.unit_label, 'admin', 'active', invitation.created_by, now()
    )
    on conflict (condominium_id, user_id) do update
      set requested_unit = excluded.requested_unit,
          role = 'admin',
          status = 'active',
          reviewed_by = excluded.reviewed_by,
          reviewed_at = excluded.reviewed_at;

    insert into public.unit_memberships (condominium_id, membership_id, unit_id)
    select invitation.condominium_id, m.id, target_unit_id
    from public.memberships m
    where m.condominium_id = invitation.condominium_id and m.user_id = current_user_id
    on conflict (membership_id, unit_id) do nothing;

    update public.condominium_admin_invites
    set accepted_by = current_user_id, accepted_at = now()
    where id = invitation.id;

    accepted_count := accepted_count + 1;
  end loop;

  return accepted_count;
end;
$$;

revoke select on table public.condominiums from anon, authenticated;
grant select (id, name, slug, is_active) on table public.condominiums to anon, authenticated;

revoke all on function private.is_platform_admin() from public, anon, authenticated;
revoke all on function private.is_condominium_member(uuid) from public;
revoke all on function private.is_condominium_admin(uuid) from public;
revoke all on function private.handle_new_user() from public;

revoke all on function public.is_platform_admin() from public, anon;
revoke all on function public.platform_list_condominiums() from public, anon;
revoke all on function public.invite_condominium_admin(uuid, text, text) from public, anon;
revoke all on function public.create_condominium_with_admin_invite(text, text, text, text) from public, anon;
revoke all on function public.set_condominium_active(uuid, boolean) from public, anon;
revoke all on function public.revoke_condominium_admin_invite(uuid) from public, anon;
revoke all on function public.accept_condominium_admin_invites() from public, anon;

grant execute on function public.is_platform_admin() to authenticated;
grant execute on function public.platform_list_condominiums() to authenticated;
grant execute on function public.invite_condominium_admin(uuid, text, text) to authenticated;
grant execute on function public.create_condominium_with_admin_invite(text, text, text, text) to authenticated;
grant execute on function public.set_condominium_active(uuid, boolean) to authenticated;
grant execute on function public.revoke_condominium_admin_invite(uuid) to authenticated;
grant execute on function public.accept_condominium_admin_invites() to authenticated;
