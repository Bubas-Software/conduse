import { LogOut } from "lucide-react";
import { CondominiumShell } from "@/components/condominium-shell";
import { logoutAction } from "@/app/auth-actions";
import { requireTenant } from "@/lib/tenant";

export default async function CondominiumLayout({ children, params }: LayoutProps<"/c/[slug]">) {
  const { slug } = await params;
  const { profile, membership, condominium } = await requireTenant(slug);
  const isAdmin = membership.role === "admin";


  return <CondominiumShell slug={slug} basePath={`/c/${slug}`} switchPath="/condominios" name={condominium.name} fullName={profile.full_name} isAdmin={isAdmin} logout={<form action={logoutAction}><button className="icon-button" type="submit" aria-label="Sair da conta"><LogOut size={16} /></button></form>}>{children}</CondominiumShell>;
}
