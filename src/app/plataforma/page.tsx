import Link from "next/link";
import { Building2, Clock3, LogOut, ShieldCheck, UsersRound } from "lucide-react";
import { logoutAction } from "@/app/auth-actions";
import {
  CondominiumStatusForm,
  CreateCondominiumForm,
  InviteCondominiumAdminForm,
  RevokeAdminInviteForm,
} from "@/components/platform-forms";
import { requirePlatformAdmin } from "@/lib/platform";
import type { PlatformCondominium } from "@/lib/types";
import { formatDate, initials } from "@/lib/utils";

function InviteStatus({ status }: { status: string | null }) {
  if (!status) return <span className="badge badge-muted">Sem convite</span>;
  const labels: Record<string, string> = { ativo: "Administrador ativo", pendente: "Convite pendente", aceito: "Convite aceito", cancelado: "Convite cancelado", expirado: "Convite expirado" };
  return <span className={status === "pendente" || status === "ativo" ? "badge" : "badge badge-muted"}>{labels[status] ?? status}</span>;
}

export default async function PlatformDashboardPage() {
  const { supabase, user } = await requirePlatformAdmin();
  const { data, error } = await supabase.rpc("platform_list_condominiums");
  const condominiums = (data ?? []) as PlatformCondominium[];
  const activeCondominiums = condominiums.filter((condominium) => condominium.is_active).length;
  const activeMembers = condominiums.reduce((total, condominium) => total + Number(condominium.active_members), 0);
  const pendingResidents = condominiums.reduce((total, condominium) => total + Number(condominium.pending_members), 0);

  return (
    <div className="app-shell">
      <a className="skip-link" href="#conteudo">Pular para o conteúdo</a>
      <aside className="sidebar" aria-label="Navegação da plataforma">
        <Link className="brand" href="/plataforma"><span className="brand-mark" aria-hidden="true">c</span><span className="brand-name">conduse<span className="brand-note">administração da plataforma</span></span></Link>
        <p className="nav-label">Plataforma</p>
        <nav className="side-nav"><Link className="nav-link" href="/plataforma" aria-current="page"><Building2 size={17} aria-hidden="true" />Condomínios</Link></nav>
        <div className="sidebar-bottom">
          <div className="platform-account"><span className="avatar" aria-hidden="true">{initials(user.email ?? "Admin")}</span><div className="user-copy"><strong>Administração</strong><span>{user.email}</span></div></div>
          <form action={logoutAction}><button className="button-secondary platform-logout" type="submit"><LogOut size={15} aria-hidden="true" />Sair da conta</button></form>
        </div>
      </aside>

      <div className="main-column">
        <header className="mobile-header">
          <Link className="mobile-brand" href="/plataforma"><span className="brand-mark" aria-hidden="true">c</span><span className="brand-name">conduse<span className="brand-note">plataforma</span></span></Link>
          <form action={logoutAction}><button className="icon-button" type="submit" aria-label="Sair da conta"><LogOut size={17} /></button></form>
        </header>
        <main className="main-content" id="conteudo">
          <header className="page-head">
            <div><p className="eyebrow">Painel global</p><h1>Condomínios</h1><p className="muted">Cadastre condomínios e envie por e-mail o convite do primeiro administrador.</p></div>
            <a className="button" href="#novo-condominio"><Building2 size={16} aria-hidden="true" />Novo condomínio</a>
          </header>

          <section className="stat-grid platform-stat-grid" aria-label="Resumo da plataforma">
            <article className="stat-card"><div className="stat-head"><span>Condomínios ativos</span><span className="stat-icon"><Building2 size={17} aria-hidden="true" /></span></div><strong className="stat-value">{activeCondominiums}</strong><span className="stat-foot">de {condominiums.length} cadastrados</span></article>
            <article className="stat-card"><div className="stat-head"><span>Acessos liberados</span><span className="stat-icon"><UsersRound size={17} aria-hidden="true" /></span></div><strong className="stat-value">{activeMembers}</strong><span className="stat-foot">moradores e administradores</span></article>
            <article className="stat-card"><div className="stat-head"><span>Pedidos em análise</span><span className="stat-icon"><Clock3 size={17} aria-hidden="true" /></span></div><strong className="stat-value">{pendingResidents}</strong><span className="stat-foot">aguardando revisão local</span></article>
          </section>

          <section className="platform-content-grid">
            <div className="panel platform-create-panel" id="novo-condominio">
              <div className="panel-head"><div><p className="eyebrow">Onboarding</p><h2>Cadastrar condomínio</h2><p className="muted small">O primeiro administrador recebe um convite por e-mail.</p></div><span className="stat-icon"><ShieldCheck size={17} aria-hidden="true" /></span></div>
              <CreateCondominiumForm />
            </div>

            <section aria-labelledby="condo-list-title">
              <div className="panel-head"><div><p className="eyebrow">Visão geral</p><h2 id="condo-list-title">Todos os condomínios</h2></div><span className="badge badge-muted">{condominiums.length}</span></div>
              {error && <p className="form-status" data-kind="error" role="alert">Não foi possível carregar a lista agora. Atualize a página para tentar novamente.</p>}
              {!error && condominiums.length === 0 && <div className="empty-state"><div><span className="empty-icon"><Building2 size={19} aria-hidden="true" /></span><h3>Nenhum condomínio cadastrado</h3><p>Use o formulário para cadastrar o primeiro e indicar seu administrador.</p></div></div>}
              {!error && condominiums.length > 0 && <div className="platform-condo-list">
                {condominiums.map((condominium) => {
                  const invitationIsPending = condominium.first_admin_status === "pendente";
                  return (
                    <article className="panel platform-condo-card" key={condominium.condominium_id}>
                      <div className="platform-condo-head">
                        <div><p className="eyebrow">{condominium.is_active ? "Ativo" : "Suspenso"}</p><h3>{condominium.condominium_name}</h3><p className="platform-condo-slug">/{condominium.slug}</p></div>
                        <span className="stat-icon"><Building2 size={18} aria-hidden="true" /></span>
                      </div>
                      <div className="platform-condo-stats"><span><strong>{Number(condominium.active_members)}</strong> acessos ativos</span><span><strong>{Number(condominium.pending_members)}</strong> pedidos</span><span><strong>{Number(condominium.active_admins)}</strong> admins locais</span></div>
                      <div className="platform-invite-summary">
                        <div><p className="section-label">Primeiro administrador</p>{condominium.first_admin_email ? <p className="platform-invite-email">{condominium.first_admin_email}</p> : <p className="muted small">Ainda não indicado</p>}</div>
                        <InviteStatus status={condominium.first_admin_status} />
                      </div>
                      {condominium.active_admins === 0 && condominium.is_active && <InviteCondominiumAdminForm condominiumId={condominium.condominium_id} currentEmail={invitationIsPending ? condominium.first_admin_email : null} />}
                      {invitationIsPending && <div className="platform-invite-actions"><RevokeAdminInviteForm condominiumId={condominium.condominium_id} /></div>}
                      {Number(condominium.active_admins) > 0 && <p className="form-hint">A gestão dos administradores locais é feita dentro do condomínio.</p>}
                      <div className="platform-condo-footer"><span className="subtle small">Cadastrado em {formatDate(condominium.created_at)}</span><CondominiumStatusForm condominiumId={condominium.condominium_id} isActive={condominium.is_active} /></div>
                    </article>
                  );
                })}
              </div>}
            </section>
          </section>
        </main>
      </div>
    </div>
  );
}
