import { redirect } from "next/navigation";
import { AuthFrame } from "@/components/auth-frame";
import { AdminInvitationPasswordForm } from "@/components/auth-forms";
import { createClient } from "@/lib/supabase/server";

export default async function FirstAdminAccessPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login?erro=link");
  const { error: inviteError } = await supabase.rpc("accept_condominium_admin_invites");
  if (inviteError) redirect("/login?erro=link");
  const { data: memberships } = await supabase.from("memberships").select("id")
    .eq("user_id", user.id).eq("role", "admin").eq("status", "active").limit(1);
  if (!memberships?.length) redirect("/login?erro=link");

  return (
    <AuthFrame quote="Você foi convidado para administrar um condomínio no Conduse.">
      <div className="auth-heading"><p className="eyebrow">Convite de administrador</p><h2>Finalize seu acesso</h2><p>Informe seu nome e defina uma senha para entrar nos condomínios que você administra.</p></div>
      <AdminInvitationPasswordForm />
    </AuthFrame>
  );
}
