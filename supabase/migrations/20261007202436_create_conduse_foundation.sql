create schema if not exists extensions;
create extension if not exists btree_gist with schema extensions;

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

create table public.condominiums (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  created_at timestamptz not null default now()
);

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null check (char_length(trim(full_name)) between 2 and 120),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.memberships (
  id uuid primary key default gen_random_uuid(),
  condominium_id uuid not null references public.condominiums (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  requested_unit text not null check (char_length(trim(requested_unit)) between 1 and 80),
  role text not null default 'resident' check (role in ('resident', 'admin')),
  status text not null default 'pending' check (status in ('pending', 'active', 'rejected', 'suspended')),
  reviewed_by uuid references auth.users (id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (condominium_id, user_id),
  unique (id, condominium_id)
);

create table public.units (
  id uuid primary key default gen_random_uuid(),
  condominium_id uuid not null references public.condominiums (id) on delete cascade,
  label text not null check (char_length(trim(label)) between 1 and 80),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (condominium_id, label),
  unique (id, condominium_id)
);

create table public.unit_memberships (
  id uuid primary key default gen_random_uuid(),
  condominium_id uuid not null references public.condominiums (id) on delete cascade,
  membership_id uuid not null,
  unit_id uuid not null,
  created_at timestamptz not null default now(),
  unique (membership_id, unit_id),
  foreign key (membership_id, condominium_id)
    references public.memberships (id, condominium_id) on delete cascade,
  foreign key (unit_id, condominium_id)
    references public.units (id, condominium_id) on delete cascade
);

create table public.reservable_spaces (
  id uuid primary key default gen_random_uuid(),
  condominium_id uuid not null references public.condominiums (id) on delete cascade,
  name text not null check (char_length(trim(name)) between 2 and 100),
  description text not null default '',
  is_active boolean not null default true,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, condominium_id),
  unique (condominium_id, name)
);

create table public.reservations (
  id uuid primary key default gen_random_uuid(),
  condominium_id uuid not null references public.condominiums (id) on delete cascade,
  reservable_space_id uuid not null,
  created_by uuid not null references auth.users (id) on delete cascade,
  title text not null check (char_length(trim(title)) between 2 and 120),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  status text not null default 'active' check (status in ('active', 'cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at > starts_at),
  foreign key (reservable_space_id, condominium_id)
    references public.reservable_spaces (id, condominium_id) on delete restrict,
  constraint reservations_no_overlap
    exclude using gist (
      reservable_space_id with =,
      tstzrange(starts_at, ends_at, '[)') with &&
    ) where (status = 'active')
);

create table public.financial_reports (
  id uuid primary key default gen_random_uuid(),
  condominium_id uuid not null references public.condominiums (id) on delete cascade,
  title text not null check (char_length(trim(title)) between 2 and 160),
  period_start date not null,
  period_end date not null,
  summary text not null default '',
  income_total numeric(14, 2) not null default 0 check (income_total >= 0),
  expense_total numeric(14, 2) not null default 0 check (expense_total >= 0),
  created_by uuid not null references auth.users (id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (period_end >= period_start)
);

create table public.announcements (
  id uuid primary key default gen_random_uuid(),
  condominium_id uuid not null references public.condominiums (id) on delete cascade,
  title text not null check (char_length(trim(title)) between 2 and 160),
  body text not null check (char_length(trim(body)) between 1 and 12000),
  is_pinned boolean not null default false,
  created_by uuid not null references auth.users (id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.meeting_minutes (
  id uuid primary key default gen_random_uuid(),
  condominium_id uuid not null references public.condominiums (id) on delete cascade,
  title text not null check (char_length(trim(title)) between 2 and 160),
  meeting_date date not null,
  summary text not null default '',
  created_by uuid not null references auth.users (id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.vote_history (
  id uuid primary key default gen_random_uuid(),
  condominium_id uuid not null references public.condominiums (id) on delete cascade,
  title text not null check (char_length(trim(title)) between 2 and 160),
  vote_date date not null,
  result text not null check (char_length(trim(result)) between 1 and 5000),
  summary text not null default '',
  created_by uuid not null references auth.users (id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.documents (
  id uuid primary key default gen_random_uuid(),
  condominium_id uuid not null references public.condominiums (id) on delete cascade,
  title text not null check (char_length(trim(title)) between 2 and 160),
  description text not null default '',
  visibility text not null default 'members' check (visibility in ('members', 'admin')),
  created_by uuid not null references auth.users (id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.file_assets (
  id uuid primary key default gen_random_uuid(),
  condominium_id uuid not null references public.condominiums (id) on delete cascade,
  parent_type text not null check (parent_type in ('financial_report', 'announcement', 'meeting_minutes', 'vote_history', 'document')),
  parent_id uuid not null,
  storage_path text not null unique,
  original_name text not null check (char_length(trim(original_name)) between 1 and 240),
  content_type text not null check (content_type in ('application/pdf', 'image/jpeg', 'image/png', 'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'text/csv')),
  byte_size bigint not null check (byte_size between 1 and 15728640),
  visibility text not null default 'members' check (visibility in ('members', 'admin')),
  created_by uuid not null references auth.users (id) on delete restrict,
  created_at timestamptz not null default now()
);

create index memberships_user_condo_status_idx on public.memberships (user_id, condominium_id, status);
create index memberships_condo_status_idx on public.memberships (condominium_id, status);
create index unit_memberships_condo_membership_idx on public.unit_memberships (condominium_id, membership_id);
create index reservations_condo_starts_at_idx on public.reservations (condominium_id, starts_at) where status = 'active';
create index reservations_owner_idx on public.reservations (created_by, starts_at desc);
create index financial_reports_condo_period_idx on public.financial_reports (condominium_id, period_start desc);
create index announcements_condo_created_idx on public.announcements (condominium_id, created_at desc);
create index meeting_minutes_condo_date_idx on public.meeting_minutes (condominium_id, meeting_date desc);
create index vote_history_condo_date_idx on public.vote_history (condominium_id, vote_date desc);
create index documents_condo_created_idx on public.documents (condominium_id, created_at desc);
create index file_assets_parent_idx on public.file_assets (condominium_id, parent_type, parent_id);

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
    where m.condominium_id = p_condominium_id
      and m.user_id = (select auth.uid())
      and m.status = 'active'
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
    where m.condominium_id = p_condominium_id
      and m.user_id = (select auth.uid())
      and m.status = 'active'
      and m.role = 'admin'
  );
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
  if char_length(submitted_unit) < 1 or char_length(submitted_unit) > 80 then
    raise exception 'Apartamento inválido para cadastro.' using errcode = '22023';
  end if;

  select c.id into selected_condominium_id
  from public.condominiums c
  where c.slug = submitted_slug;

  if selected_condominium_id is null then
    raise exception 'Condomínio não encontrado.' using errcode = '22023';
  end if;

  insert into public.profiles (id, full_name)
  values (new.id, submitted_name);

  insert into public.memberships (condominium_id, user_id, requested_unit)
  values (selected_condominium_id, new.id, submitted_unit);

  return new;
end;
$$;

create trigger on_auth_user_created_conduse
after insert on auth.users
for each row execute function private.handle_new_user();

create or replace function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger profiles_set_updated_at before update on public.profiles
for each row execute function private.set_updated_at();
create trigger memberships_set_updated_at before update on public.memberships
for each row execute function private.set_updated_at();
create trigger reservable_spaces_set_updated_at before update on public.reservable_spaces
for each row execute function private.set_updated_at();
create trigger reservations_set_updated_at before update on public.reservations
for each row execute function private.set_updated_at();
create trigger financial_reports_set_updated_at before update on public.financial_reports
for each row execute function private.set_updated_at();
create trigger announcements_set_updated_at before update on public.announcements
for each row execute function private.set_updated_at();
create trigger meeting_minutes_set_updated_at before update on public.meeting_minutes
for each row execute function private.set_updated_at();
create trigger vote_history_set_updated_at before update on public.vote_history
for each row execute function private.set_updated_at();
create trigger documents_set_updated_at before update on public.documents
for each row execute function private.set_updated_at();

create or replace function public.approve_membership(p_membership_id uuid, p_unit_label text, p_role text default 'resident')
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  target public.memberships%rowtype;
  target_unit_id uuid;
begin
  if p_role not in ('resident', 'admin') then
    raise exception 'Papel inválido.' using errcode = '22023';
  end if;
  if char_length(trim(p_unit_label)) < 1 or char_length(trim(p_unit_label)) > 80 then
    raise exception 'Apartamento inválido.' using errcode = '22023';
  end if;

  select m.* into target
  from public.memberships m
  where m.id = p_membership_id
  for update;

  if target.id is null or target.status <> 'pending' then
    raise exception 'Solicitação pendente não encontrada.' using errcode = 'P0002';
  end if;
  if not private.is_condominium_admin(target.condominium_id) then
    raise exception 'Apenas a administração pode aprovar moradores.' using errcode = '42501';
  end if;

  insert into public.units (condominium_id, label)
  values (target.condominium_id, trim(p_unit_label))
  on conflict (condominium_id, label) do update set is_active = true
  returning id into target_unit_id;

  update public.memberships
  set status = 'active', role = p_role, requested_unit = trim(p_unit_label),
      reviewed_by = (select auth.uid()), reviewed_at = now()
  where id = p_membership_id;

  insert into public.unit_memberships (condominium_id, membership_id, unit_id)
  values (target.condominium_id, target.id, target_unit_id)
  on conflict (membership_id, unit_id) do nothing;
end;
$$;

create or replace function public.reject_membership(p_membership_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  target public.memberships%rowtype;
begin
  select m.* into target
  from public.memberships m
  where m.id = p_membership_id
  for update;

  if target.id is null or target.status <> 'pending' then
    raise exception 'Solicitação pendente não encontrada.' using errcode = 'P0002';
  end if;
  if not private.is_condominium_admin(target.condominium_id) then
    raise exception 'Apenas a administração pode recusar cadastros.' using errcode = '42501';
  end if;

  update public.memberships
  set status = 'rejected', reviewed_by = (select auth.uid()), reviewed_at = now()
  where id = p_membership_id;
end;
$$;

create or replace function public.set_membership_role(p_membership_id uuid, p_role text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  target public.memberships%rowtype;
begin
  if p_role not in ('resident', 'admin') then
    raise exception 'Papel inválido.' using errcode = '22023';
  end if;
  select m.* into target from public.memberships m where m.id = p_membership_id for update;
  if target.id is null or target.status <> 'active' then
    raise exception 'Morador ativo não encontrado.' using errcode = 'P0002';
  end if;
  if not private.is_condominium_admin(target.condominium_id) then
    raise exception 'Apenas a administração pode alterar papéis.' using errcode = '42501';
  end if;
  if target.role = 'admin' and p_role = 'resident' then
    perform pg_advisory_xact_lock(hashtextextended(target.condominium_id::text, 0));
    if (select count(*) from public.memberships m
        where m.condominium_id = target.condominium_id
          and m.status = 'active' and m.role = 'admin') <= 1 then
      raise exception 'O condomínio precisa manter ao menos uma conta administradora.' using errcode = '23514';
    end if;
  end if;
  update public.memberships set role = p_role where id = p_membership_id;
end;
$$;

alter table public.condominiums enable row level security;
alter table public.profiles enable row level security;
alter table public.memberships enable row level security;
alter table public.units enable row level security;
alter table public.unit_memberships enable row level security;
alter table public.reservable_spaces enable row level security;
alter table public.reservations enable row level security;
alter table public.financial_reports enable row level security;
alter table public.announcements enable row level security;
alter table public.meeting_minutes enable row level security;
alter table public.vote_history enable row level security;
alter table public.documents enable row level security;
alter table public.file_assets enable row level security;

create policy condominiums_public_lookup on public.condominiums
for select to anon, authenticated using (true);

create policy profiles_same_condominium_read on public.profiles
for select to authenticated using (
  id = (select auth.uid()) or exists (
    select 1 from public.memberships target
    where target.user_id = profiles.id
      and target.status = 'active'
      and private.is_condominium_member(target.condominium_id)
  )
);
create policy profiles_admin_read on public.profiles
for select to authenticated using (exists (
  select 1 from public.memberships target
  where target.user_id = profiles.id
    and private.is_condominium_admin(target.condominium_id)
));
create policy profiles_self_update on public.profiles
for update to authenticated using (id = (select auth.uid()))
with check (id = (select auth.uid()));

create policy memberships_self_read on public.memberships
for select to authenticated using (user_id = (select auth.uid()));
create policy memberships_active_roster_read on public.memberships
for select to authenticated using (
  status = 'active' and private.is_condominium_member(condominium_id)
);
create policy memberships_admin_read on public.memberships
for select to authenticated using (private.is_condominium_admin(condominium_id));

create policy units_member_read on public.units
for select to authenticated using (private.is_condominium_member(condominium_id));
create policy units_admin_insert on public.units
for insert to authenticated with check (private.is_condominium_admin(condominium_id));
create policy units_admin_update on public.units
for update to authenticated using (private.is_condominium_admin(condominium_id))
with check (private.is_condominium_admin(condominium_id));

create policy unit_memberships_member_read on public.unit_memberships
for select to authenticated using (private.is_condominium_member(condominium_id));
create policy unit_memberships_admin_insert on public.unit_memberships
for insert to authenticated with check (private.is_condominium_admin(condominium_id));
create policy unit_memberships_admin_delete on public.unit_memberships
for delete to authenticated using (private.is_condominium_admin(condominium_id));

create policy spaces_member_read on public.reservable_spaces
for select to authenticated using (private.is_condominium_member(condominium_id));
create policy spaces_admin_insert on public.reservable_spaces
for insert to authenticated with check (private.is_condominium_admin(condominium_id));
create policy spaces_admin_update on public.reservable_spaces
for update to authenticated using (private.is_condominium_admin(condominium_id))
with check (private.is_condominium_admin(condominium_id));

create policy reservations_member_read on public.reservations
for select to authenticated using (private.is_condominium_member(condominium_id));
create policy reservations_self_or_admin_insert on public.reservations
for insert to authenticated with check (
  created_by = (select auth.uid()) and private.is_condominium_member(condominium_id)
);
create policy reservations_owner_or_admin_update on public.reservations
for update to authenticated using (
  private.is_condominium_member(condominium_id)
  and (created_by = (select auth.uid()) or private.is_condominium_admin(condominium_id))
) with check (
  private.is_condominium_member(condominium_id)
  and (created_by = (select auth.uid()) or private.is_condominium_admin(condominium_id))
);

create policy financial_reports_member_read on public.financial_reports
for select to authenticated using (private.is_condominium_member(condominium_id));
create policy financial_reports_admin_insert on public.financial_reports
for insert to authenticated with check (created_by = (select auth.uid()) and private.is_condominium_admin(condominium_id));
create policy financial_reports_admin_update on public.financial_reports
for update to authenticated using (private.is_condominium_admin(condominium_id))
with check (private.is_condominium_admin(condominium_id));

create policy announcements_member_read on public.announcements
for select to authenticated using (private.is_condominium_member(condominium_id));
create policy announcements_admin_insert on public.announcements
for insert to authenticated with check (created_by = (select auth.uid()) and private.is_condominium_admin(condominium_id));
create policy announcements_admin_update on public.announcements
for update to authenticated using (private.is_condominium_admin(condominium_id))
with check (private.is_condominium_admin(condominium_id));

create policy meeting_minutes_member_read on public.meeting_minutes
for select to authenticated using (private.is_condominium_member(condominium_id));
create policy meeting_minutes_admin_insert on public.meeting_minutes
for insert to authenticated with check (created_by = (select auth.uid()) and private.is_condominium_admin(condominium_id));
create policy meeting_minutes_admin_update on public.meeting_minutes
for update to authenticated using (private.is_condominium_admin(condominium_id))
with check (private.is_condominium_admin(condominium_id));

create policy vote_history_member_read on public.vote_history
for select to authenticated using (private.is_condominium_member(condominium_id));
create policy vote_history_admin_insert on public.vote_history
for insert to authenticated with check (created_by = (select auth.uid()) and private.is_condominium_admin(condominium_id));
create policy vote_history_admin_update on public.vote_history
for update to authenticated using (private.is_condominium_admin(condominium_id))
with check (private.is_condominium_admin(condominium_id));

create policy documents_visible_read on public.documents
for select to authenticated using (
  private.is_condominium_member(condominium_id)
  and (visibility = 'members' or private.is_condominium_admin(condominium_id))
);
create policy documents_admin_insert on public.documents
for insert to authenticated with check (created_by = (select auth.uid()) and private.is_condominium_admin(condominium_id));
create policy documents_admin_update on public.documents
for update to authenticated using (private.is_condominium_admin(condominium_id))
with check (private.is_condominium_admin(condominium_id));

create policy file_assets_visible_read on public.file_assets
for select to authenticated using (
  private.is_condominium_member(condominium_id)
  and (visibility = 'members' or private.is_condominium_admin(condominium_id))
);
create policy file_assets_admin_insert on public.file_assets
for insert to authenticated with check (created_by = (select auth.uid()) and private.is_condominium_admin(condominium_id));
create policy file_assets_admin_update on public.file_assets
for update to authenticated using (private.is_condominium_admin(condominium_id))
with check (private.is_condominium_admin(condominium_id));
create policy file_assets_admin_delete on public.file_assets
for delete to authenticated using (private.is_condominium_admin(condominium_id));

grant select on public.condominiums to anon, authenticated;
grant select on public.profiles to authenticated;
grant update (full_name) on public.profiles to authenticated;
grant select on public.memberships to authenticated;
grant select, insert, update, delete on public.units to authenticated;
grant select, insert, delete on public.unit_memberships to authenticated;
grant select, insert, update on public.reservable_spaces to authenticated;
grant select, insert, update on public.reservations to authenticated;
grant select, insert, update on public.financial_reports to authenticated;
grant select, insert, update on public.announcements to authenticated;
grant select, insert, update on public.meeting_minutes to authenticated;
grant select, insert, update on public.vote_history to authenticated;
grant select, insert, update on public.documents to authenticated;
grant select, insert, update, delete on public.file_assets to authenticated;

revoke all on function private.is_condominium_member(uuid) from public;
revoke all on function private.is_condominium_admin(uuid) from public;
revoke all on function private.handle_new_user() from public;
revoke all on function private.set_updated_at() from public;
grant execute on function private.is_condominium_member(uuid) to authenticated;
grant execute on function private.is_condominium_admin(uuid) to authenticated;

revoke all on function public.approve_membership(uuid, text, text) from public, anon;
revoke all on function public.reject_membership(uuid) from public, anon;
revoke all on function public.set_membership_role(uuid, text) from public, anon;
grant execute on function public.approve_membership(uuid, text, text) to authenticated;
grant execute on function public.reject_membership(uuid) to authenticated;
grant execute on function public.set_membership_role(uuid, text) to authenticated;

insert into public.condominiums (name, slug)
values ('Condomínio Graziela Veloso', 'graziela-veloso')
on conflict (slug) do update set name = excluded.name;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'condominium-files',
  'condominium-files',
  false,
  15728640,
  array['application/pdf', 'image/jpeg', 'image/png', 'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'text/csv']
)
on conflict (id) do update
set public = false, file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

create policy condominium_files_member_read on storage.objects
for select to authenticated using (
  bucket_id = 'condominium-files'
  and exists (
    select 1 from public.file_assets asset
    where asset.storage_path = name
      and asset.condominium_id::text = (storage.foldername(name))[1]
      and (
        asset.visibility = 'members'
        or private.is_condominium_admin(asset.condominium_id)
      )
  )
);

create policy condominium_files_admin_insert on storage.objects
for insert to authenticated with check (
  bucket_id = 'condominium-files'
  and private.is_condominium_admin(((storage.foldername(name))[1])::uuid)
);

create policy condominium_files_admin_delete on storage.objects
for delete to authenticated using (
  bucket_id = 'condominium-files'
  and private.is_condominium_admin(((storage.foldername(name))[1])::uuid)
);
