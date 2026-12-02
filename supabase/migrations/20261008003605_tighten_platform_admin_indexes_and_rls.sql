create policy platform_admin_allowlist_deny_api
  on private.platform_admin_allowlist
  for all to public
  using (false) with check (false);

create policy platform_admins_deny_api
  on public.platform_admins
  for all to anon, authenticated
  using (false) with check (false);

create policy condominium_admin_invites_deny_api
  on public.condominium_admin_invites
  for all to anon, authenticated
  using (false) with check (false);

create index condominium_admin_invites_created_by_idx
  on public.condominium_admin_invites (created_by);
create index condominium_admin_invites_accepted_by_idx
  on public.condominium_admin_invites (accepted_by);
create index condominium_admin_invites_revoked_by_idx
  on public.condominium_admin_invites (revoked_by);
