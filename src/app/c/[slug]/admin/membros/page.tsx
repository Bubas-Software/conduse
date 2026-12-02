import Link from "next/link";
import { ArrowLeft, Check, UsersRound } from "lucide-react";
import { ApproveMemberForm, MembershipRoleForm, RejectMemberForm } from "@/components/member-forms";
import { requireTenant } from "@/lib/tenant";
import type { Membership, Profile } from "@/lib/types";
import { formatDate } from "@/lib/utils";

type MembershipRow = Membership & { email?: string };
const pageSize = 25;

function readPage(value?: string | string[]) {
  const page = Array.isArray(value) ? value[0] : value;
  return /^\d{1,5}$/.test(page ?? "") ? Math.min(10000, Math.max(1, Number(page))) : 1;
}

function memberPageUrl(slug: string, pendingPage: number, activePage: number, status: "pending" | "active", page: number) {
  const query = new URLSearchParams({ pending_page: String(status === "pending" ? page : pendingPage), active_page: String(status === "active" ? page : activePage) });
  return `/c/${slug}/admin/membros?${query.toString()}`;
}

export default async function AdminMembersPage({ params, searchParams }: PageProps<"/c/[slug]/admin/membros">) {
  const { slug } = await params;
  const query = await searchParams;
  const { supabase, condominium, membership: currentMembership } = await requireTenant(slug);
  if (currentMembership.role !== "admin") return <p className="form-status" data-kind="error">Apenas a administração pode acessar esta área.</p>;

  const requestedPendingPage = readPage(query.pending_page);
  const requestedActivePage = readPage(query.active_page);
  async function loadMembershipPage(status: "pending" | "active", requestedPage: number) {
    const fetchPage = (page: number) => supabase.from("memberships").select("id,condominium_id,user_id,requested_unit,role,status,created_at", { count: "exact" })
      .eq("condominium_id", condominium.id).eq("status", status).order("created_at", { ascending: false })
      .range((page - 1) * pageSize, page * pageSize - 1);
    const first = await fetchPage(requestedPage);
    const totalCount = first.count ?? 0;
    const pageCount = Math.ceil(totalCount / pageSize);
    const currentPage = Math.min(requestedPage, Math.max(1, pageCount));
    const result = currentPage === requestedPage ? first : await fetchPage(currentPage);
    return { rows: (result.data ?? []) as unknown as MembershipRow[], totalCount, pageCount, currentPage, error: result.error };
  }
  const [pendingPageData, activePageData] = await Promise.all([
    loadMembershipPage("pending", requestedPendingPage),
    loadMembershipPage("active", requestedActivePage),
  ]);
  const memberships = [...pendingPageData.rows, ...activePageData.rows];
  const userIds = [...new Set(memberships.map((item) => item.user_id))];
  const profilesResult = userIds.length ? await supabase.from("profiles").select("id,full_name").in("id", userIds) : { data: [] };
  const profiles = (profilesResult.data ?? []) as unknown as Profile[];
  const names = new Map(profiles.map((item) => [item.id, item.full_name]));
  const pending = pendingPageData.rows;
  const active = activePageData.rows;

  return (
    <>
      <div className="page-head"><div><p className="eyebrow">Equipe do condomínio</p><h1>Moradores e acessos</h1><p className="muted">Confirme as unidades e gerencie os papéis de administração.</p></div><Link className="button-secondary" href={`/c/${slug}/admin`}><ArrowLeft size={14} /> Painel</Link></div>
      <section className="panel"><div className="panel-head"><div><p className="section-label">Validação de acesso</p><h2>Solicitações pendentes</h2></div><span className="badge">{pending.length} aguardando</span></div>
        {pendingPageData.error ? <p className="form-status" data-kind="error" role="alert">Não foi possível carregar as solicitações.</p> : pending.length ? <><div className="table-scroll"><table className="member-table"><thead><tr><th>Morador</th><th>Apartamento informado</th><th>Solicitado</th><th>Ações</th></tr></thead><tbody>{pending.map((item) => <tr key={item.id}><td><strong>{names.get(item.user_id) ?? "Cadastro sem nome"}</strong><br /><span className="subtle small">Aguardando confirmação do vínculo</span></td><td>{item.requested_unit}</td><td>{formatDate(item.created_at)}</td><td><div className="member-actions"><ApproveMemberForm slug={slug} membership={item} /><RejectMemberForm slug={slug} membershipId={item.id} /></div></td></tr>)}</tbody></table></div>{pendingPageData.pageCount > 1 && <nav className="pagination" aria-label="Paginação de solicitações">{pendingPageData.currentPage > 1 && <Link className="button-secondary" href={memberPageUrl(slug, requestedPendingPage, requestedActivePage, "pending", pendingPageData.currentPage - 1)}>← Anterior</Link>}<span>Página {pendingPageData.currentPage} de {pendingPageData.pageCount} · {pendingPageData.totalCount} solicitações</span>{pendingPageData.currentPage < pendingPageData.pageCount && <Link className="button-secondary" href={memberPageUrl(slug, requestedPendingPage, requestedActivePage, "pending", pendingPageData.currentPage + 1)}>Próxima →</Link>}</nav>}</> : <div className="empty-state"><div><span className="empty-icon"><Check size={18} /></span><h3>Tudo em dia</h3><p>Não há cadastros aguardando aprovação.</p></div></div>}
      </section>
      <section className="panel" style={{ marginBlockStart: 17 }}><div className="panel-head"><div><p className="section-label">Acesso ativo</p><h2>Moradores aprovados</h2></div><span className="badge badge-muted">{active.length}</span></div>
        {activePageData.error ? <p className="form-status" data-kind="error" role="alert">Não foi possível carregar os moradores aprovados.</p> : active.length ? <><div className="table-scroll"><table className="member-table"><thead><tr><th>Morador</th><th>Unidade</th><th>Papel</th><th>Gerenciar</th></tr></thead><tbody>{active.map((item) => <tr key={item.id}><td><strong>{names.get(item.user_id) ?? "Morador"}</strong></td><td>{item.requested_unit ?? "Sem unidade"}</td><td><span className={`badge${item.role === "admin" ? "" : " badge-muted"}`}>{item.role === "admin" ? "Administrador" : "Morador"}</span></td><td><MembershipRoleForm slug={slug} membership={item} /></td></tr>)}</tbody></table></div>{activePageData.pageCount > 1 && <nav className="pagination" aria-label="Paginação de moradores aprovados">{activePageData.currentPage > 1 && <Link className="button-secondary" href={memberPageUrl(slug, requestedPendingPage, requestedActivePage, "active", activePageData.currentPage - 1)}>← Anterior</Link>}<span>Página {activePageData.currentPage} de {activePageData.pageCount} · {activePageData.totalCount} moradores</span>{activePageData.currentPage < activePageData.pageCount && <Link className="button-secondary" href={memberPageUrl(slug, requestedPendingPage, requestedActivePage, "active", activePageData.currentPage + 1)}>Próxima →</Link>}</nav>}</> : <div className="empty-state"><div><span className="empty-icon"><UsersRound size={18} /></span><h3>Nenhum morador aprovado</h3><p>As solicitações aprovadas aparecerão aqui.</p></div></div>}
      </section>
    </>
  );
}
