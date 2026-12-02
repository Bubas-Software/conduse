create index unit_invitations_condominium_id_idx
  on private.unit_invitations (condominium_id);

create index unit_invitations_created_by_idx
  on private.unit_invitations (created_by);
