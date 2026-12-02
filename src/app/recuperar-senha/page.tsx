import { AuthFrame } from "@/components/auth-frame";
import { ForgotPasswordForm } from "@/components/auth-forms";

export default function ForgotPasswordPage() {
  return (
    <AuthFrame quote="A recuperação da conta é enviada para o e-mail cadastrado.">
      <div className="auth-heading"><p className="eyebrow">Recuperação de acesso</p><h2>Redefina sua senha</h2><p>Informe seu e-mail para receber um link seguro.</p></div>
      <ForgotPasswordForm />
      <p className="auth-footnote">Se houver uma conta com esse endereço, o e-mail chegará em alguns instantes.</p>
    </AuthFrame>
  );
}
