-- Resolve and, when possible, recover a previously created but unconfirmed
-- resident account. This RPC is only callable with the service-role key from
-- the dedicated resident-signup Edge Function.
create function public.prepare_resident_invite_signup(
  p_token uuid,
  p_email text,
  p_full_name text,
  p_unit_label text
)
returns table (
  condominium_id uuid,
  condominium_name text,
  condominium_slug text,
  requested_unit text,
  existing_user_id uuid
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_email text := lower(trim(coalesce(p_email, '')));
  target_name text := trim(coalesce(p_full_name, ''));
  submitted_unit_label text := trim(coalesce(p_unit_label, ''));
  target_condominium_id uuid;
  target_condominium_name text;
  target_condominium_slug text;
  fixed_unit_label text;
  target_unit_label text;
  matching_user_id uuid;
begin
  if target_email !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'
     or char_length(target_email) > 254 then
    raise exception 'E-mail inválido.' using errcode = '22023';
  end if;
  if char_length(target_name) < 2 or char_length(target_name) > 120 then
    raise exception 'Nome inválido.' using errcode = '22023';
  end if;

  select invitation.condominium_id, condominium.name, condominium.slug, unit.label
  into target_condominium_id, target_condominium_name, target_condominium_slug, fixed_unit_label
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

  if target_condominium_id is null then
    raise exception 'Convite inválido, expirado ou cancelado.' using errcode = 'P0002';
  end if;

  if fixed_unit_label is null then
    if char_length(submitted_unit_label) < 1 or char_length(submitted_unit_label) > 80 then
      raise exception 'Informe uma unidade válida.' using errcode = '22023';
    end if;
    target_unit_label := submitted_unit_label;
  else
    target_unit_label := fixed_unit_label;
  end if;

  select auth_user.id into matching_user_id
  from auth.users auth_user
  join public.memberships membership
    on membership.user_id = auth_user.id
    and membership.condominium_id = target_condominium_id
    and membership.status = 'pending'
    and membership.role = 'resident'
  where lower(auth_user.email) = target_email
    and auth_user.email_confirmed_at is null
    and lower(auth_user.raw_user_meta_data ->> 'invitation_token') = lower(p_token::text)
  order by auth_user.created_at desc
  limit 1
  for update of auth_user, membership;

  if matching_user_id is not null then
    update public.profiles
    set full_name = target_name
    where id = matching_user_id;

    update public.memberships
    set requested_unit = target_unit_label
    where user_id = matching_user_id
      and condominium_id = target_condominium_id
      and status = 'pending'
      and role = 'resident';
  end if;

  return query select
    target_condominium_id,
    target_condominium_name,
    target_condominium_slug,
    target_unit_label,
    matching_user_id;
end;
$$;

revoke all on function public.prepare_resident_invite_signup(uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.prepare_resident_invite_signup(uuid, text, text, text) to service_role;
