"use client";

import { useState } from "react";
import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { createCondominiumInvitationAction } from "@/app/invitation-actions";
import type { ActionState } from "@/lib/types";

function SubmitButton({ children, pendingText }: { children: React.ReactNode; pendingText: string }) {
  const { pending } = useFormStatus();
  return <button className="button" type="submit" disabled={pending}>{pending ? pendingText : children}</button>;
}

function CopyableLink({ href }: { href: string }) {
  const [copied, setCopied] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false);
  async function copyLink() {
    try {
      await navigator.clipboard.writeText(new URL(href, window.location.origin).toString());
      setCopied(true);
      setCopyFailed(false);
    } catch {
      setCopyFailed(true);
    }
  }
  return (
    <div className="invite-link-output">
      <code>{href}</code>
      <button className="button-secondary" type="button" onClick={copyLink}>{copied ? "Link copiado" : "Copiar link"}</button>
      {copyFailed && <span className="form-hint" role="status">Não foi possível copiar automaticamente. Selecione e copie o link.</span>}
    </div>
  );
}

function FormMessage({ state }: { state: ActionState }) {
  if (state.error) return <p className="form-status" data-kind="error" role="alert">{state.error}</p>;
  if (state.warning) return <p className="form-status" data-kind="warning" role="status">{state.warning}</p>;
  if (state.success) return (
    <div className="form-status" data-kind="success" role="status">
      <span>{state.success}</span>
      {state.href && <CopyableLink href={state.href} />}
    </div>
  );
  return null;
}

export function CreateCondominiumInvitationForm({ slug }: { slug: string }) {
  const action = createCondominiumInvitationAction.bind(null, slug);
  const [state, formAction] = useActionState(action, {});
  return (
    <form action={formAction} className="unit-invite-form">
      <SubmitButton pendingText="Preparando link…">Gerar link do condomínio</SubmitButton>
      <FormMessage state={state} />
    </form>
  );
}
