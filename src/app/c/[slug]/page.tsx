import { reservationsOnlyPilot } from "@/lib/pilot-scope";
import Link from "next/link";
import {
  ArrowUpRight, CalendarDays, FileText, FolderClosed, Megaphone, ShieldCheck, Vote, Wallet,
} from "lucide-react";
import { requireTenant } from "@/lib/tenant";
import type { ContentRecord } from "@/lib/types";
import { formatCurrency, formatDate } from "@/lib/utils";

type ReservationItem = { reserved_on: string; reservable_space_id: string };
type SpaceItem = { id: string; name: string };

const quickLinks = [
  { href: "reservas", label: "Reservar um espaço", icon: CalendarDays },
  { href: "contas", label: "Ver prestação de contas", icon: Wallet },
  { href: "comunicados", label: "Ler comunicados", icon: Megaphone },
  { href: "atas", label: "Consultar atas", icon: FileText },
  { href: "votacoes", label: "Ver votações", icon: Vote },
  { href: "documentos", label: "Acessar documentos", icon: FolderClosed },
];

export default async function DashboardPage({ params }: PageProps<"/c/[slug]">) {
  const { slug } = await params;
  const { supabase, condominium, profile, membership } = await requireTenant(slug);
  const todayParts = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
  const todayPart = (type: string) => todayParts.find((item) => item.type === type)?.value ?? "00";
  const today = `${todayPart("year")}-${todayPart("month")}-${todayPart("day")}`;
  const next31Days = new Date(Date.parse(`${today}T00:00:00Z`) + 31 * 86_400_000).toISOString().slice(0, 10);
  const reservationsOnly = reservationsOnlyPilot();
  const [announcementsResult, reportsResult, reservationsResult, documentsCount, pendingCount] = await Promise.all([
    reservationsOnly ? Promise.resolve({ data: null, count: null }) : supabase.from("announcements").select("id,title,body,created_at,is_pinned", { count: "exact" }).eq("condominium_id", condominium.id).order("is_pinned", { ascending: false }).order("created_at", { ascending: false }).limit(4),
    reservationsOnly ? Promise.resolve({ data: null, count: null }) : supabase.from("financial_reports").select("id,title,period_start,period_end,income_total,expense_total").eq("condominium_id", condominium.id).order("period_start", { ascending: false }).limit(1),
    supabase.rpc("list_reservation_occupancy", { p_condominium_id: condominium.id, p_start: today, p_end: next31Days }, { count: "exact" }).limit(5),
    reservationsOnly ? Promise.resolve({ data: null, count: null }) : supabase.from("documents").select("id", { count: "exact", head: true }).eq("condominium_id", condominium.id),
    membership.role === "admin"
      ? supabase.from("memberships").select("id", { count: "exact", head: true }).eq("condominium_id", condominium.id).eq("status", "pending")
      : Promise.resolve({ count: 0, data: null, error: null }),
  ]);
  const announcements = (announcementsResult.data ?? []) as unknown as Pick<ContentRecord, "id" | "title" | "body" | "created_at" | "is_pinned">[];
  const latestReport = (reportsResult.data?.[0] ?? null) as unknown as ContentRecord | null;
  const reservations = (reservationsResult.data ?? []) as unknown as ReservationItem[];
  const spaceIds = [...new Set(reservations.map((row) => row.reservable_space_id))];
  const { data: spaceData } = spaceIds.length
    ? await supabase.from("reservable_spaces").select("id,name").in("id", spaceIds)
    : { data: [] };
  const spaceNames = new Map(((spaceData ?? []) as unknown as SpaceItem[]).map((space) => [space.id, space.name]));
  const pending = pendingCount.count ?? 0;

  return (
    <>
      <div className="page-head">
        <div><p className="eyebrow">Visão geral · {condominium.name}</p><h1>Olá, {profile.full_name.split(" ")[0]}.</h1><p className="muted">Aqui estão as novidades do seu condomínio.</p></div>
        <div className="toolbar-actions"><Link className="button" href={`/c/${slug}/reservas`}><CalendarDays size={15} /> Fazer uma reserva</Link></div>
      </div>

      {pending > 0 && <Link className="notice-banner" href={`/c/${slug}/admin/membros`}><ShieldCheck size={18} /><span><strong>{pending} pedido{pending === 1 ? "" : "s"} aguardando aprovação.</strong> Revise os cadastros na área de administração.</span><ArrowUpRight size={15} /></Link>}

      <section className="stat-grid" aria-label="Resumo do condomínio">
        <article className="stat-card"><div className="stat-head"><span>Reservas futuras</span><span className="stat-icon"><CalendarDays size={16} /></span></div><strong className="stat-value">{reservationsResult.error ? "—" : (reservationsResult.count ?? reservations.length)}</strong><span className="stat-foot">Próximos 31 dias</span></article>
        {!reservationsOnly && <>
        <article className="stat-card"><div className="stat-head"><span>Comunicados</span><span className="stat-icon"><Megaphone size={16} /></span></div><strong className="stat-value">{announcementsResult.count ?? announcements.length}</strong><span className="stat-foot">{announcements.length ? "Atualizações recentes" : "Nenhum aviso publicado"}</span></article>
        <article className="stat-card"><div className="stat-head"><span>Documentos</span><span className="stat-icon"><FolderClosed size={16} /></span></div><strong className="stat-value">{documentsCount.count ?? 0}</strong><span className="stat-foot">Arquivos disponíveis para consulta</span></article>
        </>}
      </section>

      <div className="dashboard-grid">
        <div className="list-stack">
          {!reservationsOnly && (
          <section className="panel">
            <div className="panel-head"><div><p className="section-label">Atualizações</p><h2>Comunicados recentes</h2></div><Link className="text-link" href={`/c/${slug}/comunicados`}>Ver todos <span aria-hidden="true">→</span></Link></div>
            {announcements.length ? <div className="list-stack">{announcements.map((item) => <article className="list-item" key={item.id}><span className="list-icon"><Megaphone size={16} /></span><div className="list-item-main"><h3>{item.title}{item.is_pinned && <span className="badge" style={{ marginInlineStart: 8 }}>Fixado</span>}</h3><p>{item.body?.slice(0, 180)}{(item.body?.length ?? 0) > 180 ? "…" : ""}</p><div className="list-item-meta"><span>{formatDate(item.created_at)}</span></div></div></article>)}</div> : <div className="empty-state"><div><span className="empty-icon"><Megaphone size={18} /></span><h3>Sem comunicados por enquanto</h3><p>Quando a administração publicar um aviso, ele aparecerá aqui.</p></div></div>}
          </section>
          )}
          <section className="panel"><div className="panel-head"><div><p className="section-label">Próximos dias</p><h2>Reservas do condomínio</h2></div><Link className="text-link" href={`/c/${slug}/reservas`}>Abrir calendário <span aria-hidden="true">→</span></Link></div>
            {reservationsResult.error ? <p role="alert" className="muted small">Não foi possível carregar as reservas.</p> : reservations.length ? <div className="list-stack">{reservations.slice(0, 3).map((item) => <div className="list-item" key={`${item.reserved_on}:${item.reservable_space_id}`}><span className="list-icon"><CalendarDays size={16} /></span><div className="list-item-main"><h3>{spaceNames.get(item.reservable_space_id) ?? "Espaço comum"}</h3><p>Ocupado</p><div className="list-item-meta"><span>{formatDate(`${item.reserved_on}T12:00:00-03:00`)}</span><span>Dia inteiro</span></div></div></div>)}</div> : <p className="muted small">Nenhuma reserva futura publicada.</p>}
          </section>
        </div>
        <div className="list-stack">
          <section className="panel"><div className="panel-head"><div><p className="section-label">Acesso rápido</p><h2>O que você procura?</h2></div></div><nav className="quick-grid" aria-label="Acesso rápido">{(reservationsOnly ? quickLinks.slice(0, 1) : quickLinks).map(({ href, label, icon: Icon }) => <Link className="quick-link" href={`/c/${slug}/${href}`} key={href}><Icon size={17} /><span>{label}</span></Link>)}</nav></section>
          {!reservationsOnly && (
          <section className="panel"><div className="panel-head"><div><p className="section-label">Transparência</p><h2>Último demonstrativo</h2></div><Wallet size={17} color="var(--accent)" /></div>
            {latestReport ? <><h3>{latestReport.title}</h3><p className="muted small">Período {formatDate(latestReport.period_start ?? "")} a {formatDate(latestReport.period_end ?? "")}</p><div className="list-item-meta"><span>Receitas: {formatCurrency(latestReport.income_total)}</span><span>Despesas: {formatCurrency(latestReport.expense_total)}</span></div><Link className="text-link" href={`/c/${slug}/contas`}>Consultar prestação de contas →</Link></> : <p className="muted small">O próximo demonstrativo aparecerá aqui quando for publicado.</p>}
          </section>
          )}
        </div>
      </div>
    </>
  );
}
