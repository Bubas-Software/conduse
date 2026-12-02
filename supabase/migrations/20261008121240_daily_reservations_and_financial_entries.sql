alter table public.reservable_spaces
  add column opens_at time not null default '08:00',
  add column closes_at time not null default '22:00',
  add column capacity integer not null default 1 check (capacity > 0),
  add column rules text not null default '';

update public.reservable_spaces as space
set capacity = case
      when lower(space.name) like '%churrasqueira%' then 30
      when lower(space.name) like '%salão%' or lower(space.name) like '%salao%' then 50
      else space.capacity
    end,
    rules = ''
from public.condominiums as condominium
where condominium.id = space.condominium_id
  and condominium.slug = 'graziela-veloso';

alter table public.reservations add column reserved_on date;

update public.reservations
set reserved_on = (starts_at at time zone 'America/Sao_Paulo')::date;

update public.reservations
set starts_at = reserved_on::timestamp at time zone 'America/Sao_Paulo',
    ends_at = (reserved_on + 1)::timestamp at time zone 'America/Sao_Paulo';

alter table public.reservations alter column reserved_on set not null;
alter table public.reservations drop constraint if exists reservations_no_overlap;
create unique index reservations_active_space_day_uq
  on public.reservations (reservable_space_id, reserved_on)
  where status = 'active';

create or replace function public.set_reservation_day_boundaries()
returns trigger
language plpgsql
set search_path = pg_catalog
as $$
begin
  new.starts_at := new.reserved_on::timestamp at time zone 'America/Sao_Paulo';
  new.ends_at := (new.reserved_on + 1)::timestamp at time zone 'America/Sao_Paulo';
  return new;
end;
$$;

revoke all on function public.set_reservation_day_boundaries() from public, anon, authenticated;

create trigger reservations_set_day_boundaries
before insert or update of reserved_on on public.reservations
for each row execute function public.set_reservation_day_boundaries();

alter table public.reservations
  add constraint reservations_match_reserved_day
  check (
    starts_at = reserved_on::timestamp at time zone 'America/Sao_Paulo'
    and ends_at = (reserved_on + 1)::timestamp at time zone 'America/Sao_Paulo'
  );

alter table public.financial_reports
  add column entries jsonb not null default '[]'::jsonb
    check (jsonb_typeof(entries) = 'array');

alter table public.financial_reports
  add constraint financial_reports_summary_required
  check (char_length(trim(summary)) > 0) not valid;
