"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import type { ActionState, Membership } from "@/lib/types";
import { approveMembershipAction, rejectMembershipAction, setMembershipRoleAction } from "@/app/member-actions";

function Submit({ children, danger = false }: { children: React.ReactNode; danger?: boolean }) {
  const { pending } = useFormStatus();
  return <button className={danger ? "button-danger" : "button"} type="submit" disabled={pending}>{pending ? "Salvando…" : children}</button>;
}

function Message({ state }: { state: ActionState }) {
  if (state.error) return <p className="form-status" data-kind="error" role="alert">{state.error}</p>;
  if (state.success) return <p className="form-status" data-kind="success" role="status">{state.success}</p>;
  return null;
}

export function ApproveMemberForm({ slug, membership }: { slug: string; membership: Membership }) {
  const action = approveMembershipAction.bind(null, slug);
  const [state, formAction] = useActionState(action, {});
  return <form action={formAction} className="member-approval-form"><input type="hidden" name="membership_id" value={membership.id} /><label className="sr-only" htmlFor={`unit-${membership.id}`}>Apartamento para {membership.requested_unit ?? "morador"}</label><input id={`unit-${membership.id}`} className="member-unit-input" name="unit_label" required maxLength={80} defaultValue={membership.requested_unit ?? ""} aria-label="Confirmar apartamento" /><select className="role-select" name="role" aria-label="Papel inicial"><option value="resident">Morador</option><option value="admin">Administrador</option></select><Submit>Aprovar</Submit><Message state={state} /></form>;
}

export function RejectMemberForm({ slug, membershipId }: { slug: string; membershipId: string }) {
  const action = rejectMembershipAction.bind(null, slug);
  const [state, formAction] = useActionState(action, {});
  return <form action={formAction} onSubmit={(event) => { if (!window.confirm("Recusar esta solicitação de acesso?")) event.preventDefault(); }}><input type="hidden" name="membership_id" value={membershipId} /><Submit danger>Recusar</Submit><Message state={state} /></form>;
}

export function MembershipRoleForm({ slug, membership }: { slug: string; membership: Membership }) {
  const action = setMembershipRoleAction.bind(null, slug);
  const [state, formAction] = useActionState(action, {});
  return <form action={formAction} className="member-approval-form"><input type="hidden" name="membership_id" value={membership.id} /><select className="role-select" name="role" defaultValue={membership.role} aria-label={`Papel de ${membership.requested_unit}`}><option value="resident">Morador</option><option value="admin">Administrador</option></select><Submit>Salvar papel</Submit><Message state={state} /></form>;
}
