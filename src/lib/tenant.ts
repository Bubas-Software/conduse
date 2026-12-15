import { cache } from "react";
import { redirect } from "next/navigation";
import type { Condominium, Membership, Profile, TenantContext } from "@/lib/types";
import { createClient } from "@/lib/supabase/server";

export type TenantResult =
  | { kind: "signed-out" }
  | { kind: "unknown-condominium" }
  | { kind: "suspended-condominium"; condominium: Condominium }
  | { kind: "no-membership"; condominium: Condominium }
  | { kind: "pending"; condominium: Condominium; membership: Membership }
  | { kind: "inactive"; condominium: Condominium }
  | { kind: "active"; context: TenantContext };

export const getTenant = cache(async (slug: string): Promise<TenantResult> => {
  const supabase = await createClient();
  const [{ data: { user } }, { data: condominium }] = await Promise.all([
    supabase.auth.getUser(),
    supabase.from("condominiums").select("id,name,slug,is_active").eq("slug", slug).maybeSingle(),
  ]);

  if (!user) return { kind: "signed-out" };
  if (!condominium) return { kind: "unknown-condominium" };
  const condo = condominium as Condominium;
  if (!condo.is_active) return { kind: "suspended-condominium", condominium: condo };
  const [{ data: membership }, { data: profile }] = await Promise.all([
    supabase.from("memberships")
      .select("id,condominium_id,user_id,requested_unit,role,status,created_at")
      .eq("condominium_id", condo.id).eq("user_id", user.id).maybeSingle(),
    supabase.from("profiles").select("id,full_name").eq("id", user.id).maybeSingle(),
  ]);
  if (!membership) return { kind: "no-membership", condominium: condo };
  const member = membership as Membership;
  if (member.status === "pending") return { kind: "pending", condominium: condo, membership: member };
  if (member.status !== "active") return { kind: "inactive", condominium: condo };

  const currentProfile = profile as Profile | null;
  if (!currentProfile) return { kind: "inactive", condominium: condo };
  return {
    kind: "active",
    context: { supabase, user: { id: user.id, email: user.email }, profile: currentProfile, membership: member, condominium: condo },
  };
});

export async function requireTenant(slug: string): Promise<TenantContext> {
  const result = await getTenant(slug);
  if (result.kind === "signed-out") redirect(`/login?condominio=${encodeURIComponent(slug)}`);
  if (result.kind === "unknown-condominium") redirect(`/cadastro/${encodeURIComponent(slug)}`);
  if (result.kind === "suspended-condominium") redirect(`/acesso-pendente?condominio=${encodeURIComponent(slug)}&status=pausado`);
  if (result.kind === "no-membership") redirect(`/cadastro/${encodeURIComponent(slug)}`);
  if (result.kind === "pending") redirect(`/acesso-pendente?condominio=${encodeURIComponent(slug)}`);
  if (result.kind === "inactive") redirect(`/acesso-pendente?condominio=${encodeURIComponent(slug)}&status=inativo`);
  return result.context;
}
