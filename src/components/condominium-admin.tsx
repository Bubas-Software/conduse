import Link from "next/link";
import { ArrowUpRight, CalendarDays, ShieldCheck, UsersRound } from "lucide-react";

export function CondominiumAdmin({ basePath, name, pending, residents, spaces, invitation }: { basePath: string; name: string; pending: number | null; residents: number | null; spaces: number | null; invitation: React.ReactNode }) {
  return (
    <>
      <div className="page-head varanda-head">
        <div><p className="eyebrow">{name}</p><h1>Administração</h1></div>
        <div className="toolbar-actions"><Link className="button" href={`${basePath}/admin/membros`}><UsersRound size={16} />Gerenciar acessos</Link></div>
      </div>
      <section className="stat-grid overview" aria-label="Resumo da administração">
        {[
          { label: "Pedidos pendentes", count: pending, icon: UsersRound, path: "admin/membros" },
          { label: "Acessos ativos", count: residents, icon: ShieldCheck, path: "admin/membros" },
          { label: "Espaços cadastrados", count: spaces, icon: CalendarDays, path: "reservas" },
        ].map(({ label, count, icon: Icon, path }) => (
          <Link className="stat-card" key={label} href={`${basePath}/${path}`}>
            <div className="stat-head"><span>{label}</span><span className="stat-icon"><Icon size={16} /></span></div>
            <strong className="stat-value">{count ?? "—"}</strong>
          </Link>
        ))}
      </section>
      <section className="panel unit-invitation-panel" aria-labelledby="unit-invitation-title">
        <div className="panel-head"><div><p className="eyebrow">Acesso de moradores</p><h2 id="unit-invitation-title">Convite do condomínio</h2><p className="muted small">Compartilhe o mesmo link com todos os moradores. Cada pessoa informa a unidade e aguarda sua aprovação.</p></div></div>
        {invitation}
      </section>
      <div className="quick-grid">
        <Link className="quick-link" href={`${basePath}/reservas`}><CalendarDays size={19} /><span>Configurar espaços comuns</span><ArrowUpRight size={14} /></Link>
        <Link className="quick-link" href={`${basePath}/comunicados`}><ShieldCheck size={19} /><span>Publicar comunicado</span><ArrowUpRight size={14} /></Link>
      </div>
    </>
  );
}
