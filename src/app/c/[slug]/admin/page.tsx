import { reservationsOnlyPilot } from "@/lib/pilot-scope";
import Link from "next/link";
import { ArrowUpRight, CalendarDays, ShieldCheck, UsersRound } from "lucide-react";
import { requireTenant } from "@/lib/tenant";
import { CreateCondominiumInvitationForm } from "@/components/unit-invite-forms";
import { redirect } from "next/navigation";

export default async function AdminPage({ params }: PageProps<"/c/[slug]/admin">) {
  const { slug } = await params;
  const { supabase, condominium, membership } = await requireTenant(slug);
  if (membership.role !== "admin") redirect(`/c/${slug}`);
  const [pending, residents, spaces] = await Promise.all([
    supabase.from("memberships").select("id", { count: "exact", head: true }).eq("condominium_id", condominium.id).eq("status", "pending"),
    supabase.from("memberships").select("id", { count: "exact", head: true }).eq("condominium_id", condominium.id).eq("status", "active"),
    supabase.from("reservable_spaces").select("id", { count: "exact", head: true }).eq("condominium_id", condominium.id),
  ]);
  return (
    <>
      <div className="page-head"><div><p className="eyebrow">Painel administrativo · {condominium.name}</p><h1>Administração</h1><p className="muted">Gerencie o acesso e as informações do condomínio.</p></div></div>
      <section className="stat-grid"><article className="stat-card"><div className="stat-head"><span>Cadastros pendentes</span><span className="stat-icon"><UsersRound size={16} /></span></div><strong className="stat-value">{pending.count ?? 0}</strong><span className="stat-foot">Aguardando validação do vínculo</span></article><article className="stat-card"><div className="stat-head"><span>Moradores aprovados</span><span className="stat-icon"><ShieldCheck size={16} /></span></div><strong className="stat-value">{residents.count ?? 0}</strong><span className="stat-foot">Acessos ativos neste condomínio</span></article><article className="stat-card"><div className="stat-head"><span>Espaços cadastrados</span><span className="stat-icon"><CalendarDays size={16} /></span></div><strong className="stat-value">{spaces.count ?? 0}</strong><span className="stat-foot">Configure em Reservas</span></article></section>
      <section className="panel unit-invitation-panel" aria-labelledby="unit-invitation-title">
        <div className="panel-head"><div><p className="eyebrow">Acesso de moradores</p><h2 id="unit-invitation-title">Convite do condomínio</h2><p className="muted small">Gere um link reutilizável para compartilhar com os moradores. No cadastro, cada pessoa informa a própria unidade; o acesso só é liberado após aprovação.</p></div><span className="stat-icon"><UsersRound size={17} aria-hidden="true" /></span></div>
        <CreateCondominiumInvitationForm slug={slug} />
      </section>
      <div className="quick-grid">
        <Link className="quick-link" href={`/c/${slug}/admin/membros`}><UsersRound size={19} /><span>Revisar cadastros e papéis</span><ArrowUpRight size={14} /></Link>
        <Link className="quick-link" href={`/c/${slug}/reservas`}><CalendarDays size={19} /><span>Configurar espaços comuns</span><ArrowUpRight size={14} /></Link>
        {!reservationsOnlyPilot() && <Link className="quick-link" href={`/c/${slug}/comunicados`}><ShieldCheck size={19} /><span>Publicar informações</span><ArrowUpRight size={14} /></Link>}
      </div>
    </>
  );
}
