-- Condominium names and identifiers are scoped to the user's own memberships.
-- Pending or inactive members can still see the status of their own access.
drop policy condominiums_public_lookup on public.condominiums;
revoke select on public.condominiums from public, anon;
revoke select (id, name, slug, is_active) on public.condominiums from public, anon;
create policy condominiums_own_membership_read on public.condominiums
for select to authenticated using (
  exists (
    select 1 from public.memberships m
    where m.condominium_id = condominiums.id and m.user_id = (select auth.uid())
  )
);

drop policy reservations_member_read on public.reservations;
create policy reservations_owner_or_admin_read on public.reservations
for select to authenticated using (
  private.is_condominium_member(condominium_id)
  and (created_by = (select auth.uid()) or private.is_condominium_admin(condominium_id))
);

-- Calendar availability must not disclose reservation titles, people or units.
-- The definer reads occupied slots only after checking active membership.
create function public.list_reservation_occupancy(p_condominium_id uuid, p_start date, p_end date)
returns table (reserved_on date, reservable_space_id uuid)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p_start is null or p_end is null or not pg_catalog.isfinite(p_start)
     or not pg_catalog.isfinite(p_end) or p_start > p_end then
    return;
  end if;
  if p_start not between date '1900-01-01' and date '9999-12-31'
     or p_end not between date '1900-01-01' and date '9999-12-31' then
    return;
  end if;
  if p_end - p_start > 42 or not private.is_condominium_member(p_condominium_id) then
    return;
  end if;
  return query
    select r.reserved_on, r.reservable_space_id
    from public.reservations r
    where r.condominium_id = p_condominium_id and r.status = 'active'
      and r.reserved_on >= p_start and r.reserved_on < p_end
    order by r.reserved_on, r.reservable_space_id;
end;
$$;
revoke all on function public.list_reservation_occupancy(uuid, date, date) from public, anon, authenticated;
grant execute on function public.list_reservation_occupancy(uuid, date, date) to authenticated;
