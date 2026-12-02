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
    coalesce(active_admin.email, latest_invite.email)::text,
    (case
      when active_admin.user_id is not null then 'ativo'
      when latest_invite.accepted_at is not null then 'aceito'
      when latest_invite.revoked_at is not null then 'cancelado'
      when latest_invite.expires_at <= now() then 'expirado'
      when latest_invite.id is not null then 'pendente'
      else null
    end)::text
  from public.condominiums c
  left join lateral (
    select i.id, i.email, i.accepted_at, i.revoked_at, i.expires_at
    from public.condominium_admin_invites i
    where i.condominium_id = c.id
    order by i.created_at desc
    limit 1
  ) latest_invite on true
  left join lateral (
    select m.user_id, u.email
    from public.memberships m
    join auth.users u on u.id = m.user_id
    where m.condominium_id = c.id and m.status = 'active' and m.role = 'admin'
    order by m.created_at, m.id
    limit 1
  ) active_admin on true
  order by c.created_at desc, c.name;
end;
$$;
