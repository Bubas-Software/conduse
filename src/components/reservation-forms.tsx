"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import type { ActionState } from "@/lib/types";

type FormAction = (previous: ActionState, formData: FormData) => Promise<ActionState>;
type SpaceOption = { id: string; name: string; is_active: boolean };

function Submit({ text, pendingText, secondary = false, danger = false }: { text: string; pendingText: string; secondary?: boolean; danger?: boolean }) {
  const { pending } = useFormStatus();
  return <button className={danger ? "button-danger" : secondary ? "button-secondary" : "button"} type="submit" disabled={pending}>{pending ? pendingText : text}</button>;
}

function Message({ state }: { state: ActionState }) {
  if (state.error) return <p className="form-status" data-kind="error" role="alert">{state.error}</p>;
  if (state.success) return <p className="form-status" data-kind="success" role="status">{state.success}</p>;
  return null;
}

export function ReservationForm({ action, spaces, current, reservedOn, compact = false }: {
  action: FormAction;
  spaces: SpaceOption[];
  current?: { id: string; title: string; reservable_space_id: string; reserved_on: string };
  reservedOn: string;
  compact?: boolean;
}) {
  const [state, formAction] = useActionState(action, {});
  const availableSpaces = spaces.filter((space) => space.is_active || space.id === current?.reservable_space_id);
  return (
    <form action={formAction}>
      {current && <input type="hidden" name="id" value={current.id} />}
      <input type="hidden" name="reserved_on" value={reservedOn} />
      <div className="form-grid">
        <div className="field field-full"><label htmlFor={current ? `edit-title-${current.id}` : "reservation-title"}>Motivo da reserva</label><input id={current ? `edit-title-${current.id}` : "reservation-title"} name="title" required minLength={2} maxLength={120} defaultValue={current?.title} placeholder="Ex.: aniversário da família" /></div>
        <div className="field field-full"><label htmlFor={current ? `edit-space-${current.id}` : "reservation-space"}>Espaço comum</label><select id={current ? `edit-space-${current.id}` : "reservation-space"} name="space_id" required defaultValue={current?.reservable_space_id ?? ""}><option value="" disabled>Escolha um espaço</option>{availableSpaces.map((space) => <option key={space.id} value={space.id}>{space.name}{!space.is_active ? " (pausado)" : ""}</option>)}</select></div>
      </div>
      <div className="form-actions"><Submit text={current ? "Salvar alterações" : "Confirmar reserva"} pendingText="Salvando…" secondary={compact} /></div>
      <Message state={state} />
    </form>
  );
}

export function SpaceForm({ action, current, submitText = "Adicionar espaço" }: { action: FormAction; current?: { id: string; name: string; opens_at: string; closes_at: string; capacity: number; rules: string }; submitText?: string }) {
  const [state, formAction] = useActionState(action, {});
  return (
    <form action={formAction}>
      {current && <input type="hidden" name="id" value={current.id} />}
      <div className="form-grid">
        <div className="field field-full"><label htmlFor={current ? `space-name-${current.id}` : "space-name"}>Nome do espaço</label><input id={current ? `space-name-${current.id}` : "space-name"} name="name" required maxLength={100} defaultValue={current?.name} placeholder="Ex.: Salão de festas" /></div>
        <div className="field"><label htmlFor={current ? `space-opens-${current.id}` : "space-opens"}>Abre às</label><input id={current ? `space-opens-${current.id}` : "space-opens"} name="opens_at" type="time" required defaultValue={current?.opens_at.slice(0, 5) ?? "08:00"} /></div>
        <div className="field"><label htmlFor={current ? `space-closes-${current.id}` : "space-closes"}>Fecha às</label><input id={current ? `space-closes-${current.id}` : "space-closes"} name="closes_at" type="time" required defaultValue={current?.closes_at.slice(0, 5) ?? "22:00"} /></div>
        <div className="field"><label htmlFor={current ? `space-capacity-${current.id}` : "space-capacity"}>Capacidade de pessoas</label><input id={current ? `space-capacity-${current.id}` : "space-capacity"} name="capacity" type="number" min="1" max="1000" step="1" required defaultValue={current?.capacity ?? 1} /></div>
        <div className="field field-full"><label htmlFor={current ? `space-rules-${current.id}` : "space-rules"}>Regras</label><textarea id={current ? `space-rules-${current.id}` : "space-rules"} name="rules" maxLength={2000} defaultValue={current?.rules ?? ""} placeholder="Regras de uso do espaço" /></div>
      </div>
      <div className="form-actions"><Submit text={submitText} pendingText="Salvando…" /></div><Message state={state} />
    </form>
  );
}

export function SpaceToggleForm({ action, active }: { action: FormAction; active: boolean }) {
  const [state, formAction] = useActionState(action, {});
  return <form action={formAction}><input type="hidden" name="is_active" value={active ? "false" : "true"} /><Submit text={active ? "Pausar" : "Reativar"} pendingText="Salvando…" secondary /><Message state={state} /></form>;
}

export function CancelReservationForm({ action }: { action: FormAction }) {
  const [state, formAction] = useActionState(action, {});
  return <form action={formAction} onSubmit={(event) => { if (!window.confirm("Cancelar esta reserva?")) event.preventDefault(); }}><Submit text="Cancelar reserva" pendingText="Cancelando…" danger /><Message state={state} /></form>;
}
