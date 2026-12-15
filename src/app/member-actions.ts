"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireTenant } from "@/lib/tenant";
import type { ActionState } from "@/lib/types";

function requireAdmin(role: string): ActionState | null {
  return role === "admin" ? null : { error: "Esta ação é exclusiva da administração." };
}

export async function approveMembershipAction(slug: string, _previous: ActionState, formData: FormData): Promise<ActionState> {
  const context = await requireTenant(slug);
  const denied = requireAdmin(context.membership.role);
  if (denied) return denied;
  const parsed = z.object({ id: z.string().uuid(), unit: z.string().trim().min(1).max(80), role: z.enum(["resident", "admin"]) }).safeParse({
    id: formData.get("membership_id"), unit: formData.get("unit_label"), role: formData.get("role"),
  });
  if (!parsed.success) return { error: "Confira o apartamento informado." };
  const { error } = await context.supabase.rpc("approve_membership", {
    p_membership_id: parsed.data.id, p_unit_label: parsed.data.unit, p_role: parsed.data.role,
  });
  if (error?.code === "PCE01") return { error: "O morador ainda precisa confirmar o e-mail antes de você aprovar este cadastro." };
  if (error) return { error: "Não foi possível aprovar este cadastro. Atualize a página e tente novamente." };
  revalidatePath(`/c/${slug}/admin/membros`);
  revalidatePath(`/c/${slug}`);
  return { success: "Cadastro aprovado. O morador já pode entrar no condomínio." };
}

export async function rejectMembershipAction(slug: string, _previous: ActionState, formData: FormData): Promise<ActionState> {
  const context = await requireTenant(slug);
  const denied = requireAdmin(context.membership.role);
  if (denied) return denied;
  const parsed = z.string().uuid().safeParse(formData.get("membership_id"));
  if (!parsed.success) return { error: "Cadastro inválido." };
  const { error } = await context.supabase.rpc("reject_membership", { p_membership_id: parsed.data });
  if (error) return { error: "Não foi possível recusar este cadastro." };
  revalidatePath(`/c/${slug}/admin/membros`);
  revalidatePath(`/c/${slug}`);
  return { success: "Solicitação recusada." };
}

export async function setMembershipRoleAction(slug: string, _previous: ActionState, formData: FormData): Promise<ActionState> {
  const context = await requireTenant(slug);
  const denied = requireAdmin(context.membership.role);
  if (denied) return denied;
  const parsed = z.object({ id: z.string().uuid(), role: z.enum(["resident", "admin"]) }).safeParse({
    id: formData.get("membership_id"), role: formData.get("role"),
  });
  if (!parsed.success) return { error: "Confira o papel escolhido." };
  const { error } = await context.supabase.rpc("set_membership_role", { p_membership_id: parsed.data.id, p_role: parsed.data.role });
  if (error) return { error: "Não foi possível atualizar o papel. O condomínio precisa manter ao menos uma conta administradora." };
  revalidatePath(`/c/${slug}/admin/membros`);
  return { success: "Papel atualizado." };
}
