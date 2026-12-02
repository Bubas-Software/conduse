"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { ActionState } from "@/lib/types";
import { siteUrl } from "@/lib/site-url";
import { requirePlatformAdmin } from "@/lib/platform";

const emailSchema = z.string().trim().email("Informe um e-mail válido.").max(254);

async function sendCondominiumAdminInvite(supabase: Awaited<ReturnType<typeof import("@/lib/supabase/server").createClient>>, condominiumId: string, email: string) {
  const { data, error } = await supabase.functions.invoke("send-condominium-admin-invite", {
    body: {
      condominiumId,
      email,
      appOrigin: siteUrl(),
    },
  });

  if (!error && data?.success === true) {
    return { success: `Convite enviado para ${email}. A pessoa receberá um link para definir o nome e a senha.` };
  }

  let detail: string | null = typeof data?.error === "string" ? data.error : null;
  if (error && !detail) {
    const context = (error as { context?: { json?: () => Promise<unknown> } }).context;
    if (context && typeof context.json === "function") {
      const body = await context.json().catch(() => null) as { error?: unknown } | null;
      if (typeof body?.error === "string") detail = body.error;
    }
  }
  return { warning: `O convite foi registrado, mas o e-mail não foi enviado. ${detail ?? "Verifique a configuração de SMTP e o endereço permitido para redirecionamento no projeto Supabase."}` };
}

export async function createCondominiumAction(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase } = await requirePlatformAdmin();
  const parsed = z.object({
    name: z.string().trim().min(2, "Informe o nome do condomínio.").max(120),
    slug: z.string().trim().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Use letras minúsculas, números e hífens.").max(80),
    adminEmail: emailSchema,
  }).safeParse({
    name: formData.get("name"), slug: formData.get("slug"), adminEmail: formData.get("admin_email"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Confira os dados e tente novamente." };

  const { data: condominiumId, error } = await supabase.rpc("create_condominium_with_admin_invite", {
    p_name: parsed.data.name,
    p_slug: parsed.data.slug,
    p_admin_email: parsed.data.adminEmail.toLowerCase(),
    p_unit_label: null,
  });
  if (error || typeof condominiumId !== "string") {
    return { error: "Não foi possível cadastrar o condomínio. Confira se o identificador já está em uso e tente novamente." };
  }

  const invitation = await sendCondominiumAdminInvite(supabase, condominiumId, parsed.data.adminEmail.toLowerCase());
  revalidatePath("/plataforma");
  return invitation;
}

export async function inviteCondominiumAdminAction(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase } = await requirePlatformAdmin();
  const parsed = z.object({
    condominiumId: z.string().uuid(),
    email: emailSchema,
  }).safeParse({
    condominiumId: formData.get("condominium_id"),
    email: formData.get("admin_email"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Confira o e-mail do administrador." };

  const { data: inviteId, error } = await supabase.rpc("invite_condominium_admin", {
    p_condominium_id: parsed.data.condominiumId,
    p_email: parsed.data.email.toLowerCase(),
    p_unit_label: null,
  });
  if (error || typeof inviteId !== "string") {
    return { error: "Não foi possível registrar o convite. Verifique se o condomínio está ativo e ainda não tem administrador." };
  }

  const invitation = await sendCondominiumAdminInvite(supabase, parsed.data.condominiumId, parsed.data.email.toLowerCase());
  revalidatePath("/plataforma");
  return invitation;
}

export async function setCondominiumActiveAction(formData: FormData) {
  const { supabase } = await requirePlatformAdmin();
  const parsed = z.object({
    condominiumId: z.string().uuid(),
    isActive: z.enum(["true", "false"]),
  }).safeParse({
    condominiumId: formData.get("condominium_id"),
    isActive: formData.get("is_active"),
  });
  if (!parsed.success) return;

  const { error } = await supabase.rpc("set_condominium_active", {
    p_condominium_id: parsed.data.condominiumId,
    p_active: parsed.data.isActive === "true",
  });
  if (!error) revalidatePath("/plataforma");
}

export async function revokeCondominiumAdminInviteAction(formData: FormData) {
  const { supabase } = await requirePlatformAdmin();
  const condominiumId = z.string().uuid().safeParse(formData.get("condominium_id"));
  if (!condominiumId.success) return;

  const { error } = await supabase.rpc("revoke_condominium_admin_invite", {
    p_condominium_id: condominiumId.data,
  });
  if (!error) revalidatePath("/plataforma");
}
