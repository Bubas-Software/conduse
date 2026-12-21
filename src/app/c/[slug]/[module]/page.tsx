import Link from "next/link";
import { notFound } from "next/navigation";
import { FileText, LockKeyhole, Paperclip, Plus } from "lucide-react";
import { ContentForm } from "@/components/content-form";
import { FinancialSummary } from "@/components/financial-summary";
import { saveContentAction } from "@/app/content-actions";
import { CONTENT_MODULES, isContentKind } from "@/lib/content";
import { requireTenant } from "@/lib/tenant";
import type { ContentRecord, FileAsset, FinancialEntry } from "@/lib/types";
import { formatCurrency, formatDate } from "@/lib/utils";

function recordText(kind: keyof typeof CONTENT_MODULES, record: ContentRecord) {
  if (kind === "comunicados") return record.body ?? "";
  if (kind === "contas") return record.summary ?? "";
  if (kind === "atas") return record.summary ?? "";
  if (kind === "votacoes") return record.result ?? "";
  return record.description ?? "";
}

function recordDate(kind: keyof typeof CONTENT_MODULES, record: ContentRecord) {
  if (kind === "contas") return record.period_start ? `Período ${formatDate(record.period_start)} a ${formatDate(record.period_end ?? record.period_start)}` : "";
  if (kind === "atas") return record.meeting_date ? formatDate(record.meeting_date) : "";
  if (kind === "votacoes") return record.vote_date ? formatDate(record.vote_date) : "";
  return formatDate(record.created_at);
}

const pageSize = 25;

export default async function ContentModulePage({ params, searchParams }: PageProps<"/c/[slug]/[module]">) {
  const { slug, module } = await params;
  const query = await searchParams;
  if (!isContentKind(module)) notFound();
  const kind = module;
  const config = CONTENT_MODULES[kind];
  const { supabase, condominium, membership } = await requireTenant(slug);
  const isAdmin = membership.role === "admin";
  const pageParam = Array.isArray(query.page) ? query.page[0] : query.page;
  const requestedPage = /^\d{1,5}$/.test(pageParam ?? "") ? Math.min(10000, Math.max(1, Number(pageParam))) : 1;
  const fetchPage = (page: number) => supabase.from(config.table).select("*").eq("condominium_id", condominium.id)
    .order(config.orderColumn, { ascending: false }).range((page - 1) * pageSize, page * pageSize - 1);
  const [countResult, firstPageResult] = await Promise.all([
    supabase.from(config.table).select("id", { count: "exact", head: true }).eq("condominium_id", condominium.id),
    fetchPage(requestedPage),
  ]);
  const totalCount = countResult.count ?? 0;
  const pageCount = Math.ceil(totalCount / pageSize);
  const currentPage = Math.min(requestedPage, Math.max(1, pageCount));
  const { data, error } = currentPage === requestedPage ? firstPageResult : await fetchPage(currentPage);
  const records = (data ?? []) as unknown as ContentRecord[];
  const parentIds = records.map((record) => record.id);
  const assetsResult = parentIds.length ? await supabase.from("file_assets")
    .select("id,parent_id,original_name,visibility,byte_size")
    .eq("condominium_id", condominium.id).eq("parent_type", config.parentType).in("parent_id", parentIds)
    : { data: [] };
  const assets = (assetsResult.data ?? []) as unknown as (FileAsset & { parent_id: string })[];
  const assetsByParent = new Map<string, (FileAsset & { parent_id: string })[]>();
  for (const asset of assets) assetsByParent.set(asset.parent_id, [...(assetsByParent.get(asset.parent_id) ?? []), asset]);
  const action = saveContentAction.bind(null, slug, kind);

  return (
    <>
      <div className="page-head"><div><p className="eyebrow">{config.eyebrow} · {condominium.name}</p><h1>{config.title}</h1><p className="muted">{config.description}</p></div>{isAdmin && <div className="toolbar-actions"><a className="button" href="#nova-publicacao"><Plus size={15} /> Nova publicação</a></div>}</div>
      {kind === "contas" && <FinancialSummary supabase={supabase} condominium={condominium} />}
      {isAdmin && <section className="form-card" id="nova-publicacao"><div className="panel-head"><div><p className="section-label">Área administrativa</p><h2>Nova publicação</h2></div></div><ContentForm kind={kind} action={action} condominiumId={condominium.id} /></section>}
      <section style={{ marginBlockStart: isAdmin ? 24 : 0 }}>
        <div className="panel-head"><div><p className="section-label">Arquivo do condomínio</p><h2>{isAdmin ? "Publicações" : "Disponível para consulta"}</h2></div><span className="badge badge-muted">{totalCount}</span></div>
        {error || countResult.error ? (
          <div className="form-status" data-kind="error" role="alert">Não foi possível carregar este conteúdo. Atualize a página para tentar novamente.</div>
        ) : records.length === 0 ? (
          <div className="empty-state"><div><span className="empty-icon"><FileText size={18} /></span><h3>Nenhuma publicação ainda</h3><p>Quando houver conteúdo cadastrado, ele aparecerá nesta área.</p>{!isAdmin && <Link className="text-link" href={`/c/${slug}`}>Voltar à visão geral</Link>}</div></div>
        ) : (
          <>
            <div className="content-list">
              {records.map((record) => {
                const summaryText = recordText(kind, record);
                const rowAssets = assetsByParent.get(record.id) ?? [];
                return <article className="content-card" key={record.id}>
                  <div className="content-card-head"><div><h3>{record.title}</h3><div className="content-card-meta"><span>{recordDate(kind, record)}</span>{kind === "contas" && <span>Receitas {formatCurrency(record.income_total)} · Despesas {formatCurrency(record.expense_total)}</span>}{kind === "comunicados" && record.is_pinned && <span className="badge">Fixado</span>}{kind === "documentos" && <span className="badge">{record.visibility === "admin" ? <><LockKeyhole size={10} /> Administração</> : "Moradores"}</span>}</div></div></div>
                  {kind === "contas" && <div className="financial-report-entries">
                    {record.entries?.length ? (record.entries as FinancialEntry[]).map((entry, index) => <div className="financial-report-entry" key={`${record.id}-${index}`}><span>{entry.kind === "income" ? "Receita" : "Despesa"} · {entry.description}</span><strong>{formatCurrency(Number(entry.amount_cents) / 100)}</strong></div>) : <p className="muted small">Receitas {formatCurrency(record.income_total)} · Despesas {formatCurrency(record.expense_total)}</p>}
                  </div>}
                  {summaryText && <p className="content-card-body">{summaryText}</p>}
                  {!!rowAssets.length && <div className="attachment-list" aria-label="Anexos">{rowAssets.map((asset) => <a className="attachment-link" href={`/api/files/${asset.id}`} key={asset.id}><Paperclip size={13} /><span>{asset.original_name}</span><span className="subtle">{Math.max(1, Math.ceil(asset.byte_size / 1024))} KB</span></a>)}</div>}
                  {isAdmin && <details className="edit-details"><summary>Editar publicação</summary><div style={{ marginBlockStart: 14 }}><ContentForm kind={kind} action={action} condominiumId={condominium.id} record={kind === "documentos" ? { ...record, summary: record.summary ?? record.body } : record} /></div></details>}
                </article>;
              })}
            </div>
            {pageCount > 1 && <nav className="pagination" aria-label="Paginação das publicações">
              {currentPage > 1 && <Link className="button-secondary" href={`/c/${slug}/${kind}?page=${currentPage - 1}`}>← Anterior</Link>}
              <span>Página {currentPage} de {pageCount}</span>
              {currentPage < pageCount && <Link className="button-secondary" href={`/c/${slug}/${kind}?page=${currentPage + 1}`}>Próxima →</Link>}
            </nav>}
          </>
        )}
      </section>
      <p className="form-hint" style={{ marginBlockStart: 18 }}>Acesso restrito a membros aprovados do condomínio. Os anexos privados abrem por links temporários.</p>
    </>
  );
}
