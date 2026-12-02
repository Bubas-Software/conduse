drop policy memberships_self_read on public.memberships;
drop policy memberships_active_roster_read on public.memberships;
drop policy memberships_admin_read on public.memberships;
create policy memberships_scoped_read on public.memberships
for select to authenticated using (
  user_id = (select auth.uid())
  or (status = 'active' and private.is_condominium_member(condominium_id))
  or private.is_condominium_admin(condominium_id)
);

drop policy profiles_same_condominium_read on public.profiles;
drop policy profiles_admin_read on public.profiles;
create policy profiles_scoped_read on public.profiles
for select to authenticated using (
  id = (select auth.uid())
  or exists (
    select 1 from public.memberships target
    where target.user_id = profiles.id
      and (
        (target.status = 'active' and private.is_condominium_member(target.condominium_id))
        or private.is_condominium_admin(target.condominium_id)
      )
  )
);

create index announcements_created_by_idx on public.announcements (created_by);
create index documents_created_by_idx on public.documents (created_by);
create index file_assets_created_by_idx on public.file_assets (created_by);
create index financial_reports_created_by_idx on public.financial_reports (created_by);
create index meeting_minutes_created_by_idx on public.meeting_minutes (created_by);
create index memberships_reviewed_by_idx on public.memberships (reviewed_by);
create index reservable_spaces_created_by_idx on public.reservable_spaces (created_by);
create index reservations_space_condo_fk_idx on public.reservations (reservable_space_id, condominium_id);
create index unit_memberships_membership_condo_fk_idx on public.unit_memberships (membership_id, condominium_id);
create index unit_memberships_unit_condo_fk_idx on public.unit_memberships (unit_id, condominium_id);
create index vote_history_created_by_idx on public.vote_history (created_by);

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
  if (select auth.uid()) is null then
    raise exception 'Sessão autenticada obrigatória.' using errcode = '42501';
  end if;
  if p_role is null or p_role not in ('resident', 'admin') then
    raise exception 'Papel inválido.' using errcode = '22023';
  end if;
  if p_unit_label is null or char_length(trim(p_unit_label)) < 1 or char_length(trim(p_unit_label)) > 80 then
    raise exception 'Apartamento inválido.' using errcode = '22023';
  end if;

  select m.* into target from public.memberships m where m.id = p_membership_id for update;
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
  if (select auth.uid()) is null then
    raise exception 'Sessão autenticada obrigatória.' using errcode = '42501';
  end if;
  select m.* into target from public.memberships m where m.id = p_membership_id for update;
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
  if (select auth.uid()) is null then
    raise exception 'Sessão autenticada obrigatória.' using errcode = '42501';
  end if;
  if p_role is null or p_role not in ('resident', 'admin') then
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

revoke all on function public.approve_membership(uuid, text, text) from public, anon;
revoke all on function public.reject_membership(uuid) from public, anon;
revoke all on function public.set_membership_role(uuid, text) from public, anon;
grant execute on function public.approve_membership(uuid, text, text) to authenticated;
grant execute on function public.reject_membership(uuid) to authenticated;
grant execute on function public.set_membership_role(uuid, text) to authenticated;
