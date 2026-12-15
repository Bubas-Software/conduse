import Link from "next/link";
import { Clock3, MailCheck } from "lucide-react";
import { AuthFrame } from "@/components/auth-frame";
import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";

export default async function PendingPage({ searchParams }: { searchParams: Promise<{ condominio?: string; status?: string }> }) {
  const { condominio, status } = await searchParams;
  const supabase = await createClient();
  const [{ data: { user } }, { data: condominium }] = await Promise.all([
    supabase.auth.getUser(),
    condominio && /^[a-z0-9-]{2,80}$/.test(condominio)
      ? supabase.from("condominiums").select("id,name,slug,is_active").eq("slug", condominio).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);
  if (user) {
    const { data: isPlatformAdmin } = await supabase.rpc("is_platform_admin");
    if (isPlatformAdmin === true) redirect("/plataforma");
    if (condominium?.is_active) {
      const { data: membership } = await supabase.from("memberships").select("status")
        .eq("condominium_id", condominium.id).eq("user_id", user.id).maybeSingle();
      if (membership?.status === "active") redirect(`/c/${encodeURIComponent(condominium.slug)}`);
    }
  }
  const name = condominium?.name ?? "seu condomínio";
  const paused = status === "pausado" || condominium?.is_active === false;
  const title = paused ? "Condomínio temporariamente indisponível" : status === "inativo" ? "Acesso indisponível" : "Seu pedido está em análise";
  return (
    <AuthFrame quote="Seu pedido foi encaminhado à administração do condomínio.">
      <div className="pending-card">
        <div className="pending-illustration">{status === "inativo" || paused ? <MailCheck size={25} /> : <Clock3 size={25} />}</div>
        <p className="eyebrow">Acesso ao condomínio</p><h2>{title}</h2>
        <p className="muted">{paused ? `O acesso ao ${name} está pausado no momento. Entre em contato com a administração da plataforma.` : status === "inativo" ? `Fale com a administração do ${name} para confirmar a situação do seu cadastro.` : `Seu pedido de acesso${user?.email ? ` (${user.email})` : ""} foi enviado. A administração do ${name} precisa aprovar sua unidade antes de liberar os módulos.`}</p>
        <div className="form-actions"><Link className="button-secondary" href={condominium ? `/login?condominio=${encodeURIComponent(condominium.slug)}` : "/login"}>Voltar ao login</Link></div>
      </div>
    </AuthFrame>
  );
}
