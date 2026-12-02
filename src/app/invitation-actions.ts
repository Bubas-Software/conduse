"use server";

import type { ActionState } from "@/lib/types";
import { requireTenant } from "@/lib/tenant";

export async function createCondominiumInvitationAction(slug: string, _previous: ActionState, _formData: FormData): Promise<ActionState> {
  void _previous;
  void _formData;
  const context = await requireTenant(slug);
  if (context.membership.role !== "admin") return { error: "Esta ação é exclusiva da administração." };

  const { data: token, error } = await context.supabase.rpc("create_unit_invitation", {
    p_condominium_id: context.condominium.id,
    p_unit_id: null,
  });
  if (error || typeof token !== "string") return { error: "Não foi possível gerar o link de moradores. Tente novamente." };
  return {
    success: "Link do condomínio pronto para compartilhar. Os moradores informarão a unidade no cadastro, que ficará pendente de aprovação.",
    href: `/convite/${token}`,
    linkLabel: "Copiar link",
  };
}
