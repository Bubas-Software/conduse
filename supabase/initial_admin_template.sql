-- Execute apenas depois de criar a conta pelo cadastro e confirmar o e-mail.
-- Troque os dois valores de exemplo antes de executar no SQL Editor do projeto correto.
do $$
declare
  target_email text := lower(trim('troque-pelo-email-da-admin@example.com'));
  condo_id uuid;
  user_id uuid;
  membership_id uuid;
  unit_id uuid;
  unit_label text;
begin
  if target_email = '' or target_email = 'troque-pelo-email-da-admin@example.com' then
    raise exception 'Edite o e-mail de exemplo antes de executar este script.';
  end if;

  select c.id into condo_id from public.condominiums c where c.slug = 'graziela-veloso';
  if condo_id is null then
    raise exception 'Condomínio Graziela Veloso não encontrado.';
  end if;

  if exists (
    select 1 from public.memberships m
    where m.condominium_id = condo_id and m.status = 'active' and m.role = 'admin'
  ) then
    raise exception 'Já existe um administrador ativo neste condomínio.';
  end if;

  select u.id into user_id from auth.users u
  where lower(u.email) = target_email and u.email_confirmed_at is not null;
  if user_id is null then
    raise exception 'Conta não encontrada ou e-mail ainda não confirmado.';
  end if;

  select m.id, nullif(trim(m.requested_unit), '') into membership_id, unit_label
  from public.memberships m
  where m.condominium_id = condo_id and m.user_id = user_id and m.status = 'pending';
  if membership_id is null or unit_label is null then
    raise exception 'Solicitação pendente ou apartamento não encontrado para esta conta.';
  end if;

  insert into public.units (condominium_id, label)
  values (condo_id, unit_label)
  on conflict (condominium_id, label) do update set is_active = true
  returning id into unit_id;

  update public.memberships
  set status = 'active', role = 'admin', reviewed_by = user_id,
      reviewed_at = now(), requested_unit = unit_label
  where id = membership_id;

  insert into public.unit_memberships (condominium_id, membership_id, unit_id)
  values (condo_id, membership_id, unit_id)
  on conflict (membership_id, unit_id) do nothing;
end;
$$;
