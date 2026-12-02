"use client";

import { startTransition, useState, type FormEvent } from "react";
import { useActionState } from "react";
import { FileUp, Plus, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { ActionState, ContentKind, ContentRecord, FinancialEntry } from "@/lib/types";
import { dateInputValue } from "@/lib/utils";

type FormAction = (previous: ActionState, formData: FormData) => Promise<ActionState>;
const MAX_FILE_SIZE = 15 * 1024 * 1024;
const ALLOWED_MIME = new Set([
  "application/pdf", "image/jpeg", "image/png", "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "text/csv",
]);
type EntryKind = "income" | "expense";
type EntryDraft = { id: string; kind: EntryKind; description: string; amountCents: string };

function formatCents(value: string) {
  return new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(value || "0") / 100);
}

function formatCurrencyCents(value: bigint) {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(Number(value) / 100);
}

function previousEntries(record?: ContentRecord): EntryDraft[] {
  if (record?.entries?.length) return record.entries.map((entry: FinancialEntry, index) => ({
    id: `${record.id}-${entry.kind}-${index}`,
    kind: entry.kind,
    description: entry.description,
    amountCents: String(entry.amount_cents).replace(/\D/g, "").slice(0, 14) || "0",
  }));
  const oldTotal = (kind: EntryKind) => String(Math.round(Number(kind === "income" ? record?.income_total ?? 0 : record?.expense_total ?? 0) * 100));
  const incomeCents = oldTotal("income");
  const expenseCents = oldTotal("expense");
  const migrated: EntryDraft[] = [];
  if (Number(incomeCents) > 0) migrated.push({ id: `${record?.id ?? "new"}-income-migrated`, kind: "income", description: "Receitas lançadas anteriormente", amountCents: incomeCents });
  if (Number(expenseCents) > 0) migrated.push({ id: `${record?.id ?? "new"}-expense-migrated`, kind: "expense", description: "Despesas lançadas anteriormente", amountCents: expenseCents });
  return migrated.length ? migrated : [
    { id: `${record?.id ?? "new"}-income-empty`, kind: "income", description: "", amountCents: "0" },
    { id: `${record?.id ?? "new"}-expense-empty`, kind: "expense", description: "", amountCents: "0" },
  ];
}

function normalizedName(name: string) {
  const lastPart = name.split(/[\\/]/).pop() ?? "arquivo";
  return lastPart.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9._-]+/g, "-").slice(-140) || "arquivo";
}

function acceptedType(file: File) {
  if (ALLOWED_MIME.has(file.type)) return file.type;
  const extension = file.name.split(".").pop()?.toLowerCase();
  const inferred: Record<string, string> = {
    pdf: "application/pdf", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png",
    xls: "application/vnd.ms-excel",
    xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    csv: "text/csv",
  };
  return inferred[extension ?? ""] ?? "";
}

function Submit({ editing, uploading, pending }: { editing: boolean; uploading: boolean; pending: boolean }) {
  const disabled = uploading || pending;
  const label = uploading ? "Enviando anexos…" : pending ? "Salvando…" : editing ? "Salvar alterações" : "Publicar";
  return <button className="button" type="submit" disabled={disabled}>{label}</button>;
}

function Message({ state, uploadError }: { state: ActionState; uploadError: string }) {
  if (uploadError) return <p className="form-status" data-kind="error" role="alert">{uploadError}</p>;
  if (state.error) return <p className="form-status" data-kind="error" role="alert">{state.error}</p>;
  if (state.success) return <p className="form-status" data-kind="success" role="status">{state.success}</p>;
  return null;
}

export function ContentForm({ kind, action, record, condominiumId }: { kind: ContentKind; action: FormAction; record?: ContentRecord; condominiumId: string }) {
  const [state, formAction, pending] = useActionState(action, {});
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [financialEntries, setFinancialEntries] = useState<EntryDraft[]>(() => previousEntries(record));
  const editing = Boolean(record);
  const descriptionId = record ? `description-${record.id}` : `description-${kind}`;
  const titleId = record ? `title-${record.id}` : `title-${kind}`;
  const fileId = record ? `file-${record.id}` : `file-${kind}`;
  const incomeCents = financialEntries.reduce((total, entry) => entry.kind === "income" ? total + BigInt(entry.amountCents || "0") : total, BigInt(0));
  const expenseCents = financialEntries.reduce((total, entry) => entry.kind === "expense" ? total + BigInt(entry.amountCents || "0") : total, BigInt(0));

  function updateFinancialEntry(id: string, update: Partial<Pick<EntryDraft, "description" | "amountCents">>) {
    setFinancialEntries((items) => items.map((item) => item.id === id ? { ...item, ...update } : item));
  }

  function addFinancialEntry(entryKind: EntryKind) {
    setFinancialEntries((items) => [...items, { id: crypto.randomUUID(), kind: entryKind, description: "", amountCents: "0" }]);
  }

  function financialRows(entryKind: EntryKind, label: string) {
    return <section className="field-full financial-entry-section" aria-label={label}>
      <div className="financial-entry-head"><h3>{label}</h3><button className="button-secondary" type="button" onClick={() => addFinancialEntry(entryKind)}><Plus size={14} /> Adicionar lançamento</button></div>
      {financialEntries.filter((entry) => entry.kind === entryKind).map((entry, index) => {
        const descriptionInputId = `${descriptionId}-${entryKind}-${entry.id}-description`;
        const amountInputId = `${descriptionId}-${entryKind}-${entry.id}-amount`;
        return <div className="financial-entry-row" key={entry.id}>
          <div className="field"><label htmlFor={descriptionInputId}>Descrição</label><input id={descriptionInputId} value={entry.description} maxLength={120} onChange={(event) => updateFinancialEntry(entry.id, { description: event.target.value })} placeholder={entryKind === "income" ? `Receita ${index + 1}` : `Despesa ${index + 1}`} /></div>
          <div className="field"><label htmlFor={amountInputId}>Valor (R$)</label><input id={amountInputId} type="text" inputMode="decimal" value={formatCents(entry.amountCents)} onChange={(event) => {
            const digits = event.target.value.replace(/\D/g, "").slice(0, 14);
            updateFinancialEntry(entry.id, { amountCents: digits || "0" });
          }} /></div>
          <button className="icon-button financial-entry-remove" type="button" aria-label={`Remover ${entry.description || label.toLocaleLowerCase("pt-BR")}`} onClick={() => setFinancialEntries((items) => items.filter((item) => item.id !== entry.id))}><X size={16} /></button>
        </div>;
      })}
    </section>;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const input = form.querySelector<HTMLInputElement>(`#${CSS.escape(fileId)}`);
    const files = Array.from(input?.files ?? []);
    if (files.length > 8) {
      setUploadError("Envie até 8 anexos por publicação.");
      return;
    }
    for (const file of files) {
      if (file.size > MAX_FILE_SIZE) {
        setUploadError(`${file.name} ultrapassa o limite de 15 MB.`);
        return;
      }
      if (!acceptedType(file)) {
        setUploadError(`O formato de ${file.name} não é aceito.`);
        return;
      }
    }

    setUploadError("");
    const id = record?.id ?? crypto.randomUUID();
    const visibility = kind === "documentos" && data.get("visibility") === "admin" ? "admin" : "members";
    const attachments: { id: string; path: string; original_name: string; content_type: string; byte_size: number; visibility: string }[] = [];
    const plannedPaths = files.map((file) => `${condominiumId}/${visibility}/${crypto.randomUUID()}/${normalizedName(file.name)}`);

    if (files.length) {
      setUploading(true);
      const supabase = createClient();
      try {
        for (let offset = 0; offset < files.length; offset += 2) {
          const batch = files.slice(offset, offset + 2);
          const results = await Promise.allSettled(batch.map(async (file, batchIndex) => {
            const path = plannedPaths[offset + batchIndex];
            if (!path) throw new Error("O caminho de um anexo não foi gerado.");
            const contentType = acceptedType(file);
            const assetId = path.split("/")[2];
            const { error } = await supabase.storage.from("condominium-files").upload(path, file, {
              contentType,
              upsert: false,
              cacheControl: "0",
            });
            if (error) throw new Error(`Não foi possível enviar ${file.name}. Confira sua conexão e tente novamente.`);
            return { id: assetId, path, original_name: file.name.slice(0, 240), content_type: contentType, byte_size: file.size, visibility };
          }));
          for (const result of results) {
            if (result.status === "rejected") throw result.reason;
            attachments.push(result.value);
          }
        }
      } catch (error) {
        await supabase.storage.from("condominium-files").remove(plannedPaths);
        setUploadError(error instanceof Error ? error.message : "Não foi possível enviar os anexos.");
        setUploading(false);
        return;
      }
      setUploading(false);
    }

    data.set("id", id);
    data.set("record_mode", editing ? "update" : "create");
    data.set("uploaded_attachments", JSON.stringify(attachments));
    data.delete("attachments");
    startTransition(() => formAction(data));
  }

  return (
    <form onSubmit={handleSubmit}>
      {editing && <input type="hidden" name="id" value={record?.id ?? ""} />}
      <input type="hidden" name="record_mode" value={editing ? "update" : "create"} />
      <input type="hidden" name="uploaded_attachments" value="[]" />
      <div className="form-grid">
        <div className="field field-full"><label htmlFor={titleId}>Título</label><input id={titleId} name="title" required minLength={2} maxLength={160} defaultValue={record?.title} placeholder="Título da publicação" /></div>
        {kind === "contas" && <>
          <div className="field"><label htmlFor={`${descriptionId}-start`}>Início do período</label><input id={`${descriptionId}-start`} type="date" name="period_start" required defaultValue={dateInputValue(record?.period_start)} /></div>
          <div className="field"><label htmlFor={`${descriptionId}-end`}>Fim do período</label><input id={`${descriptionId}-end`} type="date" name="period_end" required defaultValue={dateInputValue(record?.period_end)} /></div>
          {financialRows("income", "Receitas")}
          {financialRows("expense", "Despesas")}
          <input type="hidden" name="entries" value={JSON.stringify(financialEntries.filter((entry) => entry.description.trim() || Number(entry.amountCents) > 0).map(({ kind: entryKind, description, amountCents }) => ({ kind: entryKind, description: description.trim(), amount_cents: amountCents })))} />
          <div className="field-full financial-totals" aria-live="polite"><span>Receitas <strong>{formatCurrencyCents(incomeCents)}</strong></span><span>Despesas <strong>{formatCurrencyCents(expenseCents)}</strong></span><span>Saldo <strong>{formatCurrencyCents(incomeCents - expenseCents)}</strong></span></div>
          <div className="field field-full"><label htmlFor={descriptionId}>Resumo</label><textarea id={descriptionId} name="summary" required maxLength={12000} defaultValue={record?.summary ?? ""} placeholder="Resumo do período, observações e informações para os moradores" /></div>
        </>}
        {kind === "comunicados" && <>
          <div className="field field-full"><label htmlFor={descriptionId}>Comunicado</label><textarea id={descriptionId} name="body" required maxLength={12000} defaultValue={record?.body ?? ""} placeholder="Escreva o aviso com as informações principais" /></div>
          <div className="field field-full"><label><input type="checkbox" name="is_pinned" defaultChecked={record?.is_pinned ?? false} style={{ width: 15, minHeight: 15, marginInlineEnd: 8, verticalAlign: "middle" }} /> Fixar no início da lista</label></div>
        </>}
        {kind === "atas" && <>
          <div className="field"><label htmlFor={`${descriptionId}-date`}>Data da reunião</label><input id={`${descriptionId}-date`} type="date" name="meeting_date" required defaultValue={dateInputValue(record?.meeting_date)} /></div>
          <div className="field field-full"><label htmlFor={descriptionId}>Resumo da ata</label><textarea id={descriptionId} name="summary" maxLength={12000} defaultValue={record?.summary ?? ""} placeholder="Pauta, decisões e encaminhamentos" /></div>
        </>}
        {kind === "votacoes" && <>
          <div className="field"><label htmlFor={`${descriptionId}-date`}>Data da votação</label><input id={`${descriptionId}-date`} type="date" name="vote_date" required defaultValue={dateInputValue(record?.vote_date)} /></div>
          <div className="field field-full"><label htmlFor={`${descriptionId}-result`}>Resultado registrado</label><textarea id={`${descriptionId}-result`} name="result" required maxLength={5000} defaultValue={record?.result ?? ""} placeholder="Informe a decisão e o resultado apurado" /></div>
          <div className="field field-full"><label htmlFor={descriptionId}>Contexto (opcional)</label><textarea id={descriptionId} name="summary" maxLength={12000} defaultValue={record?.summary ?? ""} placeholder="Contexto ou observações adicionais" /></div>
        </>}
        {kind === "documentos" && <>
          <div className="field"><label htmlFor={`${descriptionId}-visibility`}>Quem pode ver</label><select id={`${descriptionId}-visibility`} name="visibility" defaultValue={record?.visibility ?? "members"}><option value="members">Moradores e administração</option><option value="admin">Somente administração</option></select></div>
          <div className="field field-full"><label htmlFor={descriptionId}>Descrição (opcional)</label><textarea id={descriptionId} name="description" maxLength={12000} defaultValue={record?.description ?? ""} placeholder="Explique brevemente o conteúdo do documento" /></div>
        </>}
        <div className="field field-full"><label htmlFor={fileId}>Anexos (opcional)</label><input className="file-input" id={fileId} type="file" name="attachments" multiple accept=".pdf,.jpg,.jpeg,.png,.xls,.xlsx,.csv,application/pdf,image/jpeg,image/png" /><p className="form-hint"><FileUp size={12} style={{ verticalAlign: "middle" }} /> Até 8 arquivos por publicação, 15 MB cada. PDF, planilha e imagem. Os arquivos são enviados diretamente ao armazenamento privado.</p></div>
      </div>
      <div className="form-actions"><Submit editing={editing} uploading={uploading} pending={pending} /></div>
      <Message state={state} uploadError={uploadError} />
    </form>
  );
}
