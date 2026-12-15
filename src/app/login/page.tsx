import { redirect } from "next/navigation";
import { AuthFrame } from "@/components/auth-frame";
import { LoginForm } from "@/components/auth-forms";
import { createClient } from "@/lib/supabase/server";

const errors: Record<string, string> = {
  confirmacao: "Não foi possível confirmar o e-mail. Use o mesmo navegador onde iniciou o cadastro. Se o link expirou, abra novamente o convite e solicite o cadastro. Se já confirmou seu e-mail, entre na sua conta.",
  plataforma: "Esta conta não tem permissão de administração da plataforma.",
  condominio: "Este acesso não está disponível. Abra o convite enviado pela administração do condomínio.",
  acesso: "Esta conta ainda não tem um condomínio vinculado. Abra o convite enviado pela administração.",
  link: "Este link expirou ou já foi usado. Solicite um novo convite.",
};

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const params = await searchParams;
  const errorCode = Array.isArray(params.erro) ? params.erro[0] : params.erro;
  const errorMessage = errorCode ? errors[errorCode] : null;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (user) {
    const [{ data: isPlatformAdmin }, { data: activeMemberships }] = await Promise.all([
      supabase.rpc("is_platform_admin"),
      supabase.from("memberships").select("id").eq("user_id", user.id).eq("status", "active").limit(1),
    ]);
    if (isPlatformAdmin === true) redirect("/plataforma");
    if (activeMemberships?.length) redirect("/condominios");
  }

  return (
    <AuthFrame>
      <div className="auth-heading"><p className="eyebrow">Bem-vindo de volta</p><h1>Entre na sua conta</h1><p>Use o mesmo e-mail e senha para acessar seus condomínios.</p></div>
      {params.senha === "atualizada" && <p className="form-status" data-kind="success" role="status">Senha atualizada. Entre com a nova senha.</p>}
      {errorMessage && <p className="form-status" data-kind="error" role="alert">{errorMessage}</p>}
      <LoginForm />
      <p className="auth-footnote">Se sua conta tiver acesso a mais de um condomínio, você poderá escolher qual abrir depois de entrar.</p>
    </AuthFrame>
  );
}
