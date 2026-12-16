import Link from "next/link";
import {
  ArrowUpRight, CalendarDays, FileText, FolderClosed, Megaphone, ShieldCheck, Vote, Wallet,
} from "lucide-react";
import type { ContentRecord } from "@/lib/types";
import { formatCurrency, formatDate } from "@/lib/utils";

type ReservationItem = { reserved_on: string; reservable_space_id: string };


const quickLinks = [
  { href: "reservas", label: "Reservar um espaço", icon: CalendarDays },
  { href: "contas", label: "Ver prestação de contas", icon: Wallet },
  { href: "comunicados", label: "Ler comunicados", icon: Megaphone },
  { href: "atas", label: "Consultar atas", icon: FileText },
  { href: "votacoes", label: "Ver votações", icon: Vote },
  { href: "documentos", label: "Acessar documentos", icon: FolderClosed },
];

export function CondominiumDashboard({ slug, condominium, profile, pending, announcements, reservations, spaceNames, latestReport, reservationCount, reservationError, announcementCount, documentCount }: {
 slug: string; condominium: { name: string }; profile: { full_name: string }; pending: number; announcements: Pick<ContentRecord, "id" | "title" | "body" | "created_at" | "is_pinned">[]; reservations: ReservationItem[]; spaceNames: Map<string,string>; latestReport: ContentRecord | null; reservationCount: number | null; reservationError: boolean; announcementCount: number | null; documentCount: number | null;
}) {
  return (
    <>
      <div className="page-head varanda-head">
        <div><p className="eyebrow">{condominium.name}</p><h1>Olá, {profile.full_name.split(" ")[0]}.</h1></div>
        <div className="toolbar-actions"><Link className="button" href={`${slug}/reservas`}><CalendarDays size={15} /> Fazer uma reserva</Link></div>
      </div>

      {pending > 0 && <Link className="notice-banner" href={`${slug}/admin/membros`}><ShieldCheck size={18} /><span><strong>{pending} pedido{pending === 1 ? "" : "s"} aguardando aprovação.</strong> Revise os cadastros na área de administração.</span><ArrowUpRight size={15} /></Link>}

      <section className="stat-grid overview" aria-label="Resumo do condomínio">
        <Link className="stat-card" href={`${slug}/reservas`}> <div className="stat-head"><span>Reservas futuras</span><span className="stat-icon"><CalendarDays size={16} /></span></div><strong className="stat-value">{reservationCount ?? "—"}</strong><span className="stat-foot">Próximos compromissos</span></Link>
        <Link className="stat-card" href={`${slug}/comunicados`}> <div className="stat-head"><span>Comunicados</span><span className="stat-icon"><Megaphone size={16} /></span></div><strong className="stat-value">{announcementCount ?? announcements.length}</strong><span className="stat-foot">{announcements.length ? "Atualizações recentes" : "Nenhum aviso publicado"}</span></Link>
        <Link className="stat-card" href={`${slug}/documentos`}> <div className="stat-head"><span>Documentos</span><span className="stat-icon"><FolderClosed size={16} /></span></div><strong className="stat-value">{documentCount ?? 0}</strong><span className="stat-foot">Arquivos disponíveis para consulta</span></Link>
      </section>

      <div className="dashboard-grid">
        <div className="list-stack">
          <section className="panel">
            <div className="panel-head"><div><h2>Comunicados recentes</h2></div><Link className="text-link" href={`${slug}/comunicados`}>Ver todos <span aria-hidden="true">→</span></Link></div>
            {announcements.length ? <div className="list-stack">{announcements.map((item) => <article className="list-item" key={item.id}><span className="list-icon"><Megaphone size={16} /></span><div className="list-item-main"><h3>{item.title}{item.is_pinned && <span className="badge" style={{ marginInlineStart: 8 }}>Fixado</span>}</h3><p>{item.body?.slice(0, 180)}{(item.body?.length ?? 0) > 180 ? "…" : ""}</p><div className="list-item-meta"><span>{formatDate(item.created_at)}</span></div></div></article>)}</div> : <div className="empty-state"><div><span className="empty-icon"><Megaphone size={18} /></span><h3>Sem comunicados por enquanto</h3><p>Quando a administração publicar um aviso, ele aparecerá aqui.</p></div></div>}
          </section>
          <section className="panel"><div className="panel-head"><div><h2>Reservas do condomínio</h2></div><Link className="text-link" href={`${slug}/reservas`}>Abrir calendário <span aria-hidden="true">→</span></Link></div>
            {reservationError ? <p role="alert">Não foi possível carregar as reservas.</p> : reservations.length ? <div className="list-stack">{reservations.map((item) => <div className="list-item" key={`${item.reserved_on}:${item.reservable_space_id}`}><span className="list-icon"><CalendarDays size={16} /></span><div className="list-item-main"><h3>{spaceNames.get(item.reservable_space_id) ?? "Espaço comum"}</h3><p>Ocupado</p><div className="list-item-meta"><span>{formatDate(`${item.reserved_on}T12:00:00-03:00`)}</span><span>Dia inteiro</span></div></div></div>)}</div> : <p className="muted small">Nenhuma reserva futura publicada.</p>}
          </section>
        </div>
        <div className="list-stack">
          <section className="panel"><div className="panel-head"><div><h2>Acesso rápido</h2></div></div><nav className="quick-grid" aria-label="Acesso rápido">{quickLinks.map(({ href, label, icon: Icon }) => <Link className="quick-link" href={`${slug}/${href}`} key={href}><Icon size={17} /><span>{label}</span></Link>)}</nav></section>
          <section className="panel"><div className="panel-head"><div><h2>Último demonstrativo</h2></div><Wallet size={17} color="var(--accent)" /></div>
            {latestReport ? <><h3>{latestReport.title}</h3><p className="muted small">Período {formatDate(latestReport.period_start ?? "")} a {formatDate(latestReport.period_end ?? "")}</p><div className="list-item-meta"><span>Receitas: {formatCurrency(latestReport.income_total)}</span><span>Despesas: {formatCurrency(latestReport.expense_total)}</span></div><Link className="text-link" href={`${slug}/contas`}>Consultar prestação de contas →</Link></> : <p className="muted small">O próximo demonstrativo aparecerá aqui quando for publicado.</p>}
          </section>
        </div>
      </div>
    </>
  );
}
