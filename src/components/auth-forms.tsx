"use client";

import Link from "next/link";
import { ArrowRight, Eye, EyeOff } from "lucide-react";
import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import type { ActionState } from "@/lib/types";
import {
  completeCondominiumAdminInviteAction,
  forgotPasswordAction,
  loginAction,
  requestMembershipFromUnitInviteAction,
  signupWithUnitInviteAction,
  switchAccountForUnitInviteAction,
  updatePasswordAction,
} from "@/app/auth-actions";

function SubmitButton({ children, pendingText }: { children: React.ReactNode; pendingText: string }) {
  const { pending } = useFormStatus();
  return <button className="button" type="submit" disabled={pending}>{pending ? pendingText : children}</button>;
}

function Status({ state }: { state: ActionState }) {
  if (state.error) return <p className="form-status" data-kind="error" role="alert">{state.error}</p>;
  if (state.warning) return <p className="form-status" data-kind="warning" role="status">{state.warning}</p>;
  if (state.success) return <p className="form-status" data-kind="success" role="status">{state.success}</p>;
  return null;
}

export function LoginForm({ errorMessage }: { errorMessage?: string }) {
  const [visible, setVisible] = useState(false);
  const [state, action] = useActionState(loginAction, errorMessage ? { error: errorMessage } : {});
  return (
    <form action={action} className="auth-form">
      <div className="field"><label htmlFor="login-email">E-mail</label><input id="login-email" name="email" type="email" autoComplete="email" required maxLength={254} placeholder="voce@email.com" /></div>
      <div className="field">
        <div className="password-label"><label htmlFor="login-password">Senha</label><Link href="/recuperar-senha">Esqueci minha senha</Link></div>
        <div className="password-control">
          <input id="login-password" name="password" type={visible ? "text" : "password"} autoComplete="current-password" required placeholder="Digite sua senha" />
          <button type="button" aria-label={visible ? "Ocultar senha" : "Mostrar senha"} onClick={() => setVisible(!visible)}>
            {visible ? <EyeOff size={19}/> : <Eye size={19}/>}
          </button>
        </div>
      </div>
      <Status state={state} />
      <SubmitButton pendingText="Entrando…">Entrar <ArrowRight size={18} aria-hidden="true" /></SubmitButton>
    </form>
  );
}

export function UnitInviteSignupForm({ token, condominiumName, unitLabel }: { token: string; condominiumName: string; unitLabel: string | null }) {
  const action = signupWithUnitInviteAction.bind(null, token);
  const [state, formAction] = useActionState(action, {});
  return (
    <form action={formAction} className="auth-form">
      <div className="field"><label htmlFor="invite-full-name">Nome completo</label><input id="invite-full-name" name="full_name" autoComplete="name" required minLength={2} maxLength={120} placeholder="Como você se chama?" /></div>
      {!unitLabel && <div className="field"><label htmlFor="invite-unit-label">Unidade ou apartamento</label><input id="invite-unit-label" name="unit_label" required maxLength={80} placeholder="Ex.: Bloco A, 101" autoComplete="address-line2" /></div>}
      <div className="field"><label htmlFor="invite-email">E-mail</label><input id="invite-email" name="email" type="email" autoComplete="email" required maxLength={254} placeholder="voce@email.com" /></div>
      <div className="field"><label htmlFor="invite-password">Senha</label><input id="invite-password" name="password" type="password" autoComplete="new-password" minLength={8} maxLength={128} required placeholder="Ao menos 8 caracteres" /></div>
      <div className="field"><label htmlFor="invite-password-confirmation">Confirme a senha</label><input id="invite-password-confirmation" name="password_confirmation" type="password" autoComplete="new-password" minLength={8} maxLength={128} required placeholder="Digite a senha novamente" /></div>
      <Status state={state} />
      <SubmitButton pendingText="Enviando cadastro…">Continuar com e-mail</SubmitButton>
      <p className="auth-footnote">{unitLabel ? `Convite para a unidade ${unitLabel} no ${condominiumName}.` : `Convite válido para moradores do ${condominiumName}. Informe sua unidade no cadastro.`} Confirme o e-mail pelo link no mesmo navegador. Depois a administração analisa o pedido e libera o acesso.</p>
      <div className="auth-links"><span>Já tem uma conta?</span><Link href="/login">Entre e abra novamente este convite</Link><Link href="/recuperar-senha">Recuperar senha</Link></div>
    </form>
  );
}

export function JoinUnitInviteForm({ token, condominiumName, unitLabel, email, fullName }: {
  token: string; condominiumName: string; unitLabel: string | null; email: string; fullName: string;
}) {
  const action = requestMembershipFromUnitInviteAction.bind(null, token);
  const [state, formAction] = useActionState(action, {});
  const switchAction = switchAccountForUnitInviteAction.bind(null, token);
  const [switchState, switchFormAction] = useActionState(switchAction, {});
  return (
    <>
      <form action={formAction} className="auth-form">
        <div className="field"><label htmlFor="join-full-name">Nome completo</label><input id="join-full-name" name="full_name" autoComplete="name" required minLength={2} maxLength={120} defaultValue={fullName} /></div>
        {!unitLabel && <div className="field"><label htmlFor="join-unit-label">Unidade ou apartamento</label><input id="join-unit-label" name="unit_label" required maxLength={80} placeholder="Ex.: Bloco A, 101" autoComplete="address-line2" /></div>}
        <p className="form-hint">A solicitação usará a conta {email} e ficará vinculada a {unitLabel ? `unidade ${unitLabel}` : "unidade que você informar"} do {condominiumName}.</p>
        <Status state={state} />
        <SubmitButton pendingText="Enviando…">Solicitar acesso a este condomínio</SubmitButton>
        <div className="auth-links"><Link href="/condominios">Escolher outro condomínio</Link></div>
      </form>
      <form action={switchFormAction} className="auth-account-switch">
        <p>Quer cadastrar outra pessoa ou usar outro e-mail? Troque a conta para escolher o endereço.</p>
        <button className="button-secondary" type="submit">Cadastrar com outro e-mail</button>
        <Status state={switchState} />
      </form>
    </>
  );
}

export function AdminInvitationPasswordForm() {
  const [state, action] = useActionState(completeCondominiumAdminInviteAction, {});
  return (
    <form action={action} className="auth-form">
      <div className="field"><label htmlFor="admin-invite-name">Nome completo</label><input id="admin-invite-name" name="full_name" autoComplete="name" required minLength={2} maxLength={120} placeholder="Como você se chama?" /></div>
      <div className="field"><label htmlFor="admin-invite-password">Senha</label><input id="admin-invite-password" name="password" type="password" autoComplete="new-password" required minLength={8} maxLength={128} placeholder="Ao menos 8 caracteres" /></div>
      <div className="field"><label htmlFor="admin-invite-confirmation">Confirme a senha</label><input id="admin-invite-confirmation" name="password_confirmation" type="password" autoComplete="new-password" required minLength={8} maxLength={128} placeholder="Digite a senha novamente" /></div>
      <Status state={state} />
      <SubmitButton pendingText="Salvando…">Ativar acesso de administrador</SubmitButton>
    </form>
  );
}

export function ForgotPasswordForm() {
  const [state, action] = useActionState(forgotPasswordAction, {});
  return (
    <form action={action} className="auth-form">
      <div className="field"><label htmlFor="reset-email">E-mail cadastrado</label><input id="reset-email" name="email" type="email" autoComplete="email" required maxLength={254} placeholder="voce@email.com" /></div>
      <Status state={state} />
      <SubmitButton pendingText="Enviando…">Enviar link de recuperação</SubmitButton>
      <div className="auth-links"><Link href="/login">Voltar para entrar</Link></div>
    </form>
  );
}

export function UpdatePasswordForm() {
  const [state, action] = useActionState(updatePasswordAction, {});
  return (
    <form action={action} className="auth-form">
      <div className="field"><label htmlFor="new-password">Nova senha</label><input id="new-password" name="password" type="password" autoComplete="new-password" minLength={8} maxLength={128} required /></div>
      <div className="field"><label htmlFor="new-password-confirm">Confirme a nova senha</label><input id="new-password-confirm" name="password_confirmation" type="password" autoComplete="new-password" minLength={8} maxLength={128} required /></div>
      <Status state={state} />
      <SubmitButton pendingText="Salvando…">Salvar nova senha</SubmitButton>
    </form>
  );
}
