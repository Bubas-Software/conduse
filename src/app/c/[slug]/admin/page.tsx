import { requireTenant } from "@/lib/tenant";
import { CreateCondominiumInvitationForm } from "@/components/unit-invite-forms";
import { CondominiumAdmin } from "@/components/condominium-admin";
import { redirect } from "next/navigation";

export default async function AdminPage({ params }: PageProps<"/c/[slug]/admin">) {
  const { slug } = await params;
  const { supabase, condominium, membership } = await requireTenant(slug);
  if (membership.role !== "admin") redirect(`/c/${slug}`);
  const [pending, residents, spaces] = await Promise.all([
    supabase.from("memberships").select("id", { count: "exact", head: true }).eq("condominium_id", condominium.id).eq("status", "pending"),
    supabase.from("memberships").select("id", { count: "exact", head: true }).eq("condominium_id", condominium.id).eq("status", "active"),
    supabase.from("reservable_spaces").select("id", { count: "exact", head: true }).eq("condominium_id", condominium.id),
  ]);
  return <CondominiumAdmin basePath={`/c/${slug}`} name={condominium.name} pending={pending.count} residents={residents.count} spaces={spaces.count} invitation={<CreateCondominiumInvitationForm slug={slug} />} />;
}
