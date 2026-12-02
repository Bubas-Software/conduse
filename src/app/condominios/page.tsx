import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowUpRight, Building2 } from "lucide-react";
import { AuthFrame } from "@/components/auth-frame";
import { createClient } from "@/lib/supabase/server";

export default async function CondominiumPickerPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: isPlatformAdmin } = await supabase.rpc("is_platform_admin");
  if (isPlatformAdmin === true) redirect("/plataforma");

  const { data: memberships } = await supabase.from("memberships")
    .select("condominium_id,role,status,created_at")
    .eq("user_id", user.id).in("status", ["active", "pending"])
    .order("created_at", { ascending: false }).limit(50);
  const condominiumIds = [...new Set((memberships ?? []).map((item) => item.condominium_id))];
  const { data: condominiums } = condominiumIds.length
    ? await supabase.from("condominiums").select("id,name,slug,is_active").in("id", condominiumIds).order("name")
    : { data: [] };
  const byId = new Map((condominiums ?? []).map((condominium) => [condominium.id, condominium]));
  const accessOptions = (memberships ?? []).flatMap((membership) => {
    const condominium = byId.get(membership.condominium_id);
    return condominium ? [{ ...membership, condominium }] : [];
  });

  return (
    <AuthFrame quote="Uma conta pode reunir todos os seus condomínios.">
      <div className="condo-picker">
        <div className="auth-heading"><p className="eyebrow">Seus acessos</p><h2>Escolha um condomínio</h2><p>Esta conta está vinculada a {accessOptions.length} condomínio{accessOptions.length === 1 ? "" : "s"}.</p></div>
        {accessOptions.length > 0 ? <div className="condo-picker-list">
          {accessOptions.map((option) => {
            const pending = option.status === "pending";
            const paused = !option.condominium.is_active;
            const href = pending
              ? `/acesso-pendente?condominio=${encodeURIComponent(option.condominium.slug)}`
              : paused
                ? `/acesso-pendente?condominio=${encodeURIComponent(option.condominium.slug)}&status=pausado`
                : `/c/${encodeURIComponent(option.condominium.slug)}`;
            return (
              <Link className="condo-picker-option" href={href} key={option.condominium.id}>
                <span className="condo-symbol"><Building2 size={18} aria-hidden="true" /></span>
                <span className="condo-picker-copy"><strong>{option.condominium.name}</strong><span>{pending ? "Aguardando aprovação" : paused ? "Acesso temporariamente pausado" : option.role === "admin" ? "Administrador" : "Morador"}</span></span>
                <ArrowUpRight size={16} aria-hidden="true" />
              </Link>
            );
          })}
        </div> : <div className="empty-state"><div><span className="empty-icon"><Building2 size={18} aria-hidden="true" /></span><h3>Nenhum condomínio vinculado</h3><p>Abra o link de convite de uma unidade para solicitar acesso.</p></div></div>}
        <p className="auth-footnote">Conta: {user.email}</p>
      </div>
    </AuthFrame>
  );
}
