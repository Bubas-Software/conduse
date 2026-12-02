"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { CONTENT_MODULES } from "@/lib/content";
import { requireTenant } from "@/lib/tenant";
import type { ActionState, ContentKind } from "@/lib/types";

const titleSchema = z.string().trim().min(2, "Informe um título.").max(160, "O título deve ter até 160 caracteres.");
const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Informe uma data válida.")
  .refine((value) => !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value, "Informe uma data válida.");
const allowedMime = new Set([
  "application/pdf", "image/jpeg", "image/png", "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "text/csv",
]);

function field(formData: FormData, name: string) {
  return String(formData.get(name) ?? "").trim();
}

function fileNameForStorage(name: string) {
  const lastPart = name.split(/[\\/]/).pop() ?? "arquivo";
  return lastPart.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9._-]+/g, "-").slice(-140) || "arquivo";
}

function contentValues(kind: ContentKind, formData: FormData) {
  const title = titleSchema.safeParse(field(formData, "title"));
  if (!title.success) return { error: title.error.issues[0]?.message ?? "Título inválido." };

  if (kind === "contas") {
    const basics = z.object({
      period_start: dateSchema,
      period_end: dateSchema,
      summary: z.string().trim().min(1, "O resumo é obrigatório.").max(12000, "O resumo deve ter até 12.000 caracteres."),
    }).safeParse({
      period_start: field(formData, "period_start"), period_end: field(formData, "period_end"), summary: field(formData, "summary"),
    });
    if (!basics.success) return { error: basics.error.issues[0]?.message ?? "Confira os dados do demonstrativo." };
    if (basics.data.period_end < basics.data.period_start) return { error: "O fim do período deve ser igual ou posterior ao início." };
    let rawEntries: unknown;
    try {
      rawEntries = JSON.parse(field(formData, "entries") || "[]");
    } catch {
      return { error: "Confira as linhas de receitas e despesas." };
    }
    const entries = z.array(z.object({
      kind: z.enum(["income", "expense"]),
      description: z.string().trim().min(1, "Cada lançamento precisa de uma descrição.").max(120),
      amount_cents: z.string().regex(/^\d{1,14}$/, "Informe valores em reais válidos."),
    })).max(200, "Use até 200 lançamentos por demonstrativo.").safeParse(rawEntries);
    if (!entries.success) return { error: entries.error.issues[0]?.message ?? "Confira as linhas de receitas e despesas." };
    let incomeCents = BigInt("0");
    let expenseCents = BigInt("0");
    for (const entry of entries.data) {
      if (entry.kind === "income") incomeCents += BigInt(entry.amount_cents);
      else expenseCents += BigInt(entry.amount_cents);
    }
    const maximumCents = BigInt("99999999999999");
    if (incomeCents > maximumCents || expenseCents > maximumCents) return { error: "A soma dos lançamentos ultrapassa o limite permitido." };
    return { data: {
      title: title.data,
      ...basics.data,
      entries: entries.data,
      income_total: Number(incomeCents) / 100,
      expense_total: Number(expenseCents) / 100,
    } };
  }

  if (kind === "comunicados") {
    const body = z.string().trim().min(1, "Escreva o comunicado.").max(12000, "O comunicado deve ter até 12.000 caracteres.").safeParse(field(formData, "body"));
    if (!body.success) return { error: body.error.issues[0]?.message ?? "Comunicado inválido." };
    return { data: { title: title.data, body: body.data, is_pinned: formData.get("is_pinned") === "on" } };
  }

  if (kind === "atas") {
    const data = z.object({ meeting_date: dateSchema, summary: z.string().trim().max(12000) }).safeParse({
      meeting_date: field(formData, "meeting_date"), summary: field(formData, "summary"),
    });
    if (!data.success) return { error: data.error.issues[0]?.message ?? "Confira a data e o resumo da ata." };
    return { data: { title: title.data, ...data.data } };
  }

  if (kind === "votacoes") {
    const data = z.object({ vote_date: dateSchema, result: z.string().trim().min(1, "Descreva o resultado.").max(5000), summary: z.string().trim().max(12000) }).safeParse({
      vote_date: field(formData, "vote_date"), result: field(formData, "result"), summary: field(formData, "summary"),
    });
    if (!data.success) return { error: data.error.issues[0]?.message ?? "Confira os dados da votação." };
    return { data: { title: title.data, ...data.data } };
  }

  const data = z.object({ description: z.string().trim().max(12000), visibility: z.enum(["members", "admin"]) }).safeParse({
    description: field(formData, "description"), visibility: field(formData, "visibility") || "members",
  });
  if (!data.success) return { error: "Confira os dados do documento." };
  return { data: { title: title.data, ...data.data } };
}

export async function saveContentAction(slug: string, kind: ContentKind, _previous: ActionState, formData: FormData): Promise<ActionState> {
  const context = await requireTenant(slug);
  if (context.membership.role !== "admin") return { error: "Apenas a administração pode publicar conteúdo." };
  const config = CONTENT_MODULES[kind];
  const prepared = contentValues(kind, formData);
  if (!prepared.data) return { error: prepared.error ?? "Confira os campos do formulário." };

  const id = field(formData, "id");
  const mode = field(formData, "record_mode");
  const isUpdate = mode === "update";
  if (!z.uuid().safeParse(id).success || (mode !== "create" && mode !== "update")) {
    return { error: "A publicação não pôde ser identificada. Atualize a página e tente novamente." };
  }
  const values = prepared.data;
  const documentVisibility = kind === "documentos" && "visibility" in values && values.visibility === "admin" ? "admin" : "members";
  const row = { ...values, condominium_id: context.condominium.id, ...(isUpdate ? {} : { created_by: context.user.id }) };

  const attachmentSchema = z.array(z.object({
    id: z.uuid(),
    path: z.string().min(1).max(500),
    original_name: z.string().min(1).max(240),
    content_type: z.string().refine((value) => allowedMime.has(value)),
    byte_size: z.number().int().positive().max(15 * 1024 * 1024),
    visibility: z.enum(["members", "admin"]),
  })).max(8);
  let attachments: z.infer<typeof attachmentSchema>;
  try {
    const parsed = attachmentSchema.safeParse(JSON.parse(field(formData, "uploaded_attachments") || "[]"));
    if (!parsed.success) return { error: "Um ou mais anexos estão inválidos. Selecione os arquivos novamente." };
    attachments = parsed.data;
  } catch {
    return { error: "Não foi possível validar os anexos. Selecione os arquivos novamente." };
  }
  const uploadedAssets = attachments.map(({ id: assetId, path, original_name, content_type, byte_size, visibility }) => ({
    id: assetId,
    path,
    row: {
      id: assetId, condominium_id: context.condominium.id, parent_type: config.parentType, parent_id: id,
      storage_path: path, original_name, content_type, byte_size, visibility, created_by: context.user.id,
    },
  }));
  for (const asset of uploadedAssets) {
    const expectedPath = `${context.condominium.id}/${asset.row.visibility}/${asset.id}/${fileNameForStorage(asset.row.original_name)}`;
    if (asset.path !== expectedPath || asset.row.visibility !== documentVisibility) {
      return { error: "Um ou mais anexos não correspondem a esta publicação. Selecione os arquivos novamente." };
    }
  }

  const cleanupAttachments = async () => {
    if (!uploadedAssets.length) return;
    await context.supabase.from("file_assets").delete().in("id", uploadedAssets.map((asset) => asset.id));
    await context.supabase.storage.from("condominium-files").remove(uploadedAssets.map((asset) => asset.path));
  };

  if (uploadedAssets.length) {
    const { error } = await context.supabase.from("file_assets").insert(uploadedAssets.map((asset) => asset.row));
    if (error) {
      await context.supabase.storage.from("condominium-files").remove(uploadedAssets.map((asset) => asset.path));
      return { error: "Não foi possível registrar os anexos com segurança. A publicação não foi concluída." };
    }
  }

  if (isUpdate) {
    const { error } = await context.supabase.from(config.table).update(row).eq("id", id).eq("condominium_id", context.condominium.id);
    if (error) {
      await cleanupAttachments();
      return { error: "Não foi possível atualizar a publicação. Confira os dados e tente novamente." };
    }
  } else {
    const { error } = await context.supabase.from(config.table).insert({ ...row, id });
    if (error) {
      await cleanupAttachments();
      return { error: "Não foi possível salvar a publicação. Confira os dados e tente novamente." };
    }
  }

  if (kind === "documentos") {
    await context.supabase.from("file_assets").update({ visibility: documentVisibility })
      .eq("condominium_id", context.condominium.id).eq("parent_type", config.parentType).eq("parent_id", id);
  }

  revalidatePath(`/c/${slug}/${kind}`);
  revalidatePath(`/c/${slug}`);
  return { success: isUpdate ? "Publicação atualizada." : "Publicação criada." };
}
