import Link from "next/link";
import { Clock3, MailCheck } from "lucide-react";
import { AuthFrame } from "@/components/auth-frame";
import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";

export default async function PendingPage({ searchParams }: PageProps<"/acesso-pendente">) {
  const { condominio } = await searchParams;
  const slug = typeof condominio === "string" && /^[a-z0-9-]{2,80}$/.test(condominio) ? condominio : null;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect(slug ? `/login?condominio=${encodeURIComponent(slug)}` : "/login");
  const { data: isPlatformAdmin } = await supabase.rpc("is_platform_admin");
  if (isPlatformAdmin === true) redirect("/plataforma");
  if (!slug) redirect("/condominios");

  const { data: condominium } = await supabase.from("condominiums").select("id,name,slug,is_active").eq("slug", slug).maybeSingle();
  if (!condominium) redirect(`/cadastro/${encodeURIComponent(slug)}`);
  const { data: membership } = await supabase.from("memberships").select("status")
    .eq("condominium_id", condominium.id).eq("user_id", user.id).maybeSingle();
  if (!membership) redirect(`/cadastro/${encodeURIComponent(slug)}`);
  if (condominium.is_active && membership.status === "active") redirect(`/c/${encodeURIComponent(condominium.slug)}`);

  const name = condominium.name;
  const paused = !condominium.is_active;
  const status = membership.status === "pending" ? "pending" : "inativo";
  const title = paused ? "Condomínio temporariamente indisponível" : status === "inativo" ? "Acesso indisponível" : "Seu pedido está em análise";
  return (
    <AuthFrame quote="Seu pedido foi encaminhado à administração do condomínio.">
      <div className="pending-card">
        <div className="pending-illustration">{status === "inativo" || paused ? <MailCheck size={25} /> : <Clock3 size={25} />}</div>
        <p className="eyebrow">Acesso ao condomínio</p><h1>{title}</h1>
        <p className="muted">{paused ? `O acesso ao ${name} está pausado no momento. Entre em contato com a administração da plataforma.` : status === "inativo" ? `Fale com a administração do ${name} para confirmar a situação do seu cadastro.` : `Seu pedido de acesso${user?.email ? ` (${user.email})` : ""} foi enviado. A administração do ${name} precisa aprovar sua unidade antes de liberar os módulos.`}</p>
        <div className="form-actions"><Link className="button-secondary" href="/condominios">Voltar aos meus acessos</Link></div>
      </div>
    </AuthFrame>
  );
}
