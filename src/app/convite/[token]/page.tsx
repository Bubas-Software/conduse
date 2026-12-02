import Link from "next/link";
import { AuthFrame } from "@/components/auth-frame";
import { JoinUnitInviteForm, UnitInviteSignupForm } from "@/components/auth-forms";
import { createClient } from "@/lib/supabase/server";

export default async function UnitInvitationPage({ params }: PageProps<"/convite/[token]">) {
  const { token } = await params;
  const supabase = await createClient();
  const validToken = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(token);
  const { data: invitationData } = validToken
    ? await supabase.rpc("resolve_unit_invitation", { p_token: token })
    : { data: null };
  const invitation = Array.isArray(invitationData) ? invitationData[0] : invitationData;

  if (!invitation?.condominium_name) {
    return (
      <AuthFrame>
        <div className="auth-heading"><p className="eyebrow">Convite do condomínio</p><h2>Este link não está mais válido</h2><p>Peça à administração do condomínio um novo link de convite.</p></div>
        <div className="auth-links"><Link href="/login">Voltar ao login</Link></div>
      </AuthFrame>
    );
  }

  const { data: { user } } = await supabase.auth.getUser();
  const unitLabel = typeof invitation.unit_label === "string" ? invitation.unit_label : null;
  return (
    <AuthFrame quote={unitLabel ? "Seu acesso ficará vinculado à unidade indicada no convite." : "Informe sua unidade para solicitar acesso ao condomínio."}>
      <div className="auth-heading"><p className="eyebrow">Convite do condomínio</p><h2>Acesse {invitation.condominium_name}</h2><p>{unitLabel ? `Este convite corresponde à unidade ${unitLabel}.` : "Preencha seus dados e informe a unidade onde você mora."}</p></div>
      {user
        ? <JoinUnitInviteForm token={token} condominiumName={invitation.condominium_name} unitLabel={unitLabel} email={user.email ?? "sua conta"} fullName={String(user.user_metadata?.full_name ?? "")} />
        : <UnitInviteSignupForm token={token} condominiumName={invitation.condominium_name} unitLabel={unitLabel} />}
    </AuthFrame>
  );
}
