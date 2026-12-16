"use client";

import { Building2, X } from "lucide-react";
import { useActionState, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import type { ActionState } from "@/lib/types";
import {
  createCondominiumAction,
  inviteCondominiumAdminAction,
  revokeCondominiumAdminInviteAction,
  setCondominiumActiveAction,
} from "@/app/platform-actions";

function SubmitButton({ children, pendingText }: { children: React.ReactNode; pendingText: string }) {
  const { pending } = useFormStatus();
  return <button className="button" type="submit" disabled={pending}>{pending ? pendingText : children}</button>;
}

function FormStatus({ state }: { state: ActionState }) {
  if (state.error) return <p className="form-status" data-kind="error" role="alert">{state.error}</p>;
  if (state.warning) return <p className="form-status" data-kind="warning" role="status">{state.warning}</p>;
  if (state.success) {
    return (
      <div className="form-status" data-kind="success" role="status">
        <span>{state.success}</span>
        {state.href && <a href={state.href}>{state.linkLabel ?? "Abrir"}</a>}
      </div>
    );
  }
  return null;
}

export function CreateCondominiumDialog() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [formKey, setFormKey] = useState(0);
  return (
    <>
      <button type="button" className="button" aria-haspopup="dialog" onClick={() => dialog.current?.showModal()}>
        <Building2 size={16} aria-hidden="true" />Novo condomínio
      </button>
      <dialog ref={dialog} className="condo-dialog" aria-labelledby="condo-dialog-title"
        onClose={() => setFormKey(key => key + 1)}>
        <div className="panel-head">
          <h2 id="condo-dialog-title">Novo condomínio</h2>
          <button type="button" className="icon-button" aria-label="Fechar cadastro" onClick={() => dialog.current?.close()}>
            <X size={20} aria-hidden="true" />
          </button>
        </div>
        <p className="muted">O primeiro administrador receberá um convite por e-mail.</p>
        <CreateCondominiumForm key={formKey} />
      </dialog>
    </>
  );
}

function CreateCondominiumForm() {
  const [state, action] = useActionState(createCondominiumAction, {});
  return (
    <form action={action} className="platform-form">
      <div className="field"><label htmlFor="new-condo-name">Nome do condomínio</label><input id="new-condo-name" autoFocus name="name" required minLength={2} maxLength={120} placeholder="Ex.: Residencial das Flores" /></div>
      <div className="field"><label htmlFor="new-condo-slug">Identificador do link</label><input id="new-condo-slug" name="slug" required pattern="[a-z0-9]+(-[a-z0-9]+)*" maxLength={80} placeholder="residencial-das-flores" /><span className="form-hint">Use letras minúsculas, números e hífens.</span></div>
      <div className="field"><label htmlFor="new-condo-admin-email">E-mail do primeiro administrador</label><input id="new-condo-admin-email" name="admin_email" type="email" autoComplete="email" required maxLength={254} placeholder="admin@condominio.com.br" /></div>
      <FormStatus state={state} />
      <SubmitButton pendingText="Cadastrando e enviando…">Cadastrar condomínio e enviar convite</SubmitButton>
    </form>
  );
}

export function InviteCondominiumAdminForm({ condominiumId, currentEmail }: { condominiumId: string; currentEmail?: string | null }) {
  const [state, action] = useActionState(inviteCondominiumAdminAction, {});
  return (
    <form action={action} className="platform-invite-form">
      <input type="hidden" name="condominium_id" value={condominiumId} />
      <div className="field"><label htmlFor={`admin-email-${condominiumId}`}>{currentEmail ? "E-mail convidado" : "E-mail do primeiro administrador"}</label><input id={`admin-email-${condominiumId}`} name="admin_email" type="email" autoComplete="email" required maxLength={254} defaultValue={currentEmail ?? ""} placeholder="admin@condominio.com.br" /></div>
      <FormStatus state={state} />
      <SubmitButton pendingText="Enviando convite…">{currentEmail ? "Reenviar convite por e-mail" : "Enviar convite por e-mail"}</SubmitButton>
    </form>
  );
}

export function CondominiumStatusForm({ condominiumId, isActive }: { condominiumId: string; isActive: boolean }) {
  return (
    <form action={setCondominiumActiveAction}>
      <input type="hidden" name="condominium_id" value={condominiumId} />
      <input type="hidden" name="is_active" value={String(!isActive)} />
      <button className={isActive ? "button-secondary" : "button"} type="submit">{isActive ? "Suspender acesso" : "Reativar condomínio"}</button>
    </form>
  );
}

export function RevokeAdminInviteForm({ condominiumId }: { condominiumId: string }) {
  return (
    <form action={revokeCondominiumAdminInviteAction}>
      <input type="hidden" name="condominium_id" value={condominiumId} />
      <button className="button-secondary" type="submit">Cancelar convite</button>
    </form>
  );
}
