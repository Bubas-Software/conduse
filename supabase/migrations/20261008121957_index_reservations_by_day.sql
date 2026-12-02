create index reservations_condo_reserved_on_idx
  on public.reservations (condominium_id, reserved_on)
  where status = 'active';
