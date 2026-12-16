"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import type { ActionState } from "@/lib/types";
import { createClient, createResidentAuthClient } from "@/lib/supabase/server";
import { safeRedirectPath } from "@/lib/utils";
import { authCallbackUrl, siteUrl } from "@/lib/site-url";
import { beginResidentSignup, residentConfirmationPath } from "@/lib/resident-signup";

const emailSchema = z.string().trim().email("Informe um e-mail válido.").max(254);
const passwordSchema = z.string().min(8, "A senha precisa ter ao menos 8 caracteres.").max(128);
const invitationTokenSchema = z.string().uuid("Este link de convite é inválido.");

export async function loginAction(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = z.object({ email: emailSchema, password: z.string().min(1, "Informe sua senha.") })
    .safeParse({ email: formData.get("email"), password: formData.get("password") });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Confira os dados e tente novamente." };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email: parsed.data.email.toLowerCase(), password: parsed.data.password });
  if (error) return { error: "Não foi possível entrar. Confira seu e-mail, sua senha e a confirmação do endereço." };

  const { error: inviteError } = await supabase.rpc("accept_condominium_admin_invites");
  if (inviteError) return { error: "Não foi possível validar os convites da conta. Tente entrar novamente." };

  const [{ data: isPlatformAdmin, error: platformError }, { data: { user } }] = await Promise.all([
    supabase.rpc("is_platform_admin"),
    supabase.auth.getUser(),
  ]);
  if (platformError) return { error: "Não foi possível validar o acesso da conta. Tente novamente." };
  if (isPlatformAdmin === true) redirect("/plataforma");
  if (!user) return { error: "Não foi possível validar a sessão. Entre novamente." };

  const { data: activeMemberships, error: membershipsError } = await supabase.from("memberships")
    .select("condominium_id").eq("user_id", user.id).eq("status", "active");
  if (membershipsError) return { error: "Não foi possível carregar os condomínios desta conta." };
  const condominiumIds = [...new Set((activeMemberships ?? []).map((item) => item.condominium_id))];
  if (condominiumIds.length > 0) {
    const { data: condominiums, error: condominiumsError } = await supabase.from("condominiums")
      .select("id,slug,is_active").in("id", condominiumIds).order("slug");
    if (condominiumsError) return { error: "Não foi possível carregar os condomínios desta conta." };
    const activeCondominiums = condominiums ?? [];
    if (activeCondominiums.length > 1) redirect("/condominios");
    if (activeCondominiums.length === 1) {
      const condominium = activeCondominiums[0];
      if (!condominium.is_active) redirect(`/acesso-pendente?condominio=${encodeURIComponent(condominium.slug)}&status=pausado`);
      redirect(`/c/${encodeURIComponent(condominium.slug)}`);
    }
  }

  const { data: pendingMemberships } = await supabase.from("memberships").select("condominium_id,created_at")
    .eq("user_id", user.id).eq("status", "pending").order("created_at", { ascending: false }).limit(10);
  const pendingIds = [...new Set((pendingMemberships ?? []).map((item) => item.condominium_id))];
  if (pendingIds.length === 1) {
    const { data: condominium } = await supabase.from("condominiums").select("slug,is_active").eq("id", pendingIds[0]).maybeSingle();
    if (condominium) redirect(`/acesso-pendente?condominio=${encodeURIComponent(condominium.slug)}${condominium.is_active ? "" : "&status=pausado"}`);
  }
  if (pendingIds.length > 1) redirect("/condominios");
  return { error: "Esta conta ainda não tem um condomínio vinculado. Abra o convite enviado pela administração." };
}

export async function signupWithUnitInviteAction(token: string, _previous: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = z.object({
    fullName: z.string().trim().min(2, "Informe seu nome completo.").max(120),
    email: emailSchema,
    password: passwordSchema,
    passwordConfirmation: z.string().min(1, "Confirme sua senha."),
    unitLabel: z.string().trim().max(80).optional(),
  }).safeParse({
    fullName: formData.get("full_name"),
    email: formData.get("email"), password: formData.get("password"), passwordConfirmation: formData.get("password_confirmation"),
    unitLabel: typeof formData.get("unit_label") === "string" ? formData.get("unit_label") : undefined,
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Confira os dados e tente novamente." };
  if (parsed.data.password !== parsed.data.passwordConfirmation) return { error: "As senhas não coincidem." };
  const validToken = invitationTokenSchema.safeParse(token);
  if (!validToken.success) return { error: "Este link de convite é inválido." };

  const { supabase, sessionState, applyCookies } = await createResidentAuthClient();
  const { data: invitationData, error: invitationError } = await supabase.rpc("resolve_unit_invitation", { p_token: token });
  const invitation = Array.isArray(invitationData) ? invitationData[0] : invitationData;
  if (invitationError || !invitation?.condominium_slug) return { error: "Este convite expirou ou foi cancelado. Peça um novo link à administração." };
  const fixedUnitLabel = typeof invitation.unit_label === "string" ? invitation.unit_label : null;
  const requestedUnitLabel = fixedUnitLabel ?? parsed.data.unitLabel?.trim() ?? "";
  if (!requestedUnitLabel || requestedUnitLabel.length > 80) return { error: "Informe sua unidade ou apartamento (até 80 caracteres)." };

  const result = await beginResidentSignup({
    email: parsed.data.email.toLowerCase(),
    password: parsed.data.password,
    options: {
      emailRedirectTo: new URL(residentConfirmationPath, siteUrl()).toString(),
      data: {
        full_name: parsed.data.fullName,
        invitation_token: validToken.data,
        requested_unit: requestedUnitLabel,
      },
    },
  }, {
    sessionState,
    signUp: (credentials) => supabase.auth.signUp(credentials),
    applyCookies,
  });
  if (result === "check_email") {
    return { success: "Se o cadastro precisar de confirmação, você receberá um link. Abra o link no mesmo navegador. Se já tiver conta, entre ou recupere a senha e abra novamente o convite." };
  }
  if (result === "signed_in") {
    return { error: "Você já está conectado. Reabra este convite para solicitar acesso com sua conta ou saia dela para fazer outro cadastro." };
  }
  return { error: "Não foi possível iniciar o cadastro. Confira seus dados e o convite e tente de novo mais tarde." };
}

export async function requestMembershipFromUnitInviteAction(token: string, _previous: ActionState, formData: FormData): Promise<ActionState> {
  const validToken = invitationTokenSchema.safeParse(token);
  if (!validToken.success) return { error: "Este link de convite é inválido." };
  const parsed = z.object({
    fullName: z.string().trim().min(2, "Informe seu nome completo.").max(120),
    unitLabel: z.string().trim().max(80).optional(),
  }).safeParse({
    fullName: formData.get("full_name"),
    unitLabel: typeof formData.get("unit_label") === "string" ? formData.get("unit_label") : undefined,
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Confira seu nome." };

  const supabase = await createClient();
  const { data: invitationData, error: invitationError } = await supabase.rpc("resolve_unit_invitation", { p_token: token });
  const invitation = Array.isArray(invitationData) ? invitationData[0] : invitationData;
  if (invitationError || !invitation?.condominium_name) return { error: "Este convite expirou ou foi cancelado. Peça um novo link à administração." };
  const fixedUnitLabel = typeof invitation.unit_label === "string" ? invitation.unit_label : null;
  const requestedUnitLabel = fixedUnitLabel ?? parsed.data.unitLabel?.trim() ?? "";
  if (!requestedUnitLabel || requestedUnitLabel.length > 80) return { error: "Informe sua unidade ou apartamento (até 80 caracteres)." };
  const { error } = await supabase.rpc("request_condominium_membership_from_invite", {
    p_token: token,
    p_full_name: parsed.data.fullName,
    p_unit_label: requestedUnitLabel,
  });
  if (error) return { error: "Não foi possível solicitar acesso. Confira se você já tem vínculo ou se o convite continua válido." };
  return { success: `Pedido enviado para ${invitation.condominium_name}, unidade ${requestedUnitLabel}. A administração precisa aprovar o acesso.` };
}

export async function completeCondominiumAdminInviteAction(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = z.object({
    fullName: z.string().trim().min(2, "Informe seu nome completo.").max(120),
    password: passwordSchema,
    confirmation: z.string().min(1, "Confirme sua senha."),
  }).safeParse({
    fullName: formData.get("full_name"), password: formData.get("password"),
    confirmation: formData.get("password_confirmation"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Confira seus dados." };
  if (parsed.data.password !== parsed.data.confirmation) return { error: "As senhas não coincidem." };

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "O convite expirou. Peça um novo e-mail à administração da plataforma." };
  const { error: inviteError } = await supabase.rpc("accept_condominium_admin_invites");
  if (inviteError) return { error: "Não foi possível validar o convite. Peça um novo e-mail à administração da plataforma." };
  const { data: adminMemberships, error: membershipError } = await supabase.from("memberships").select("id")
    .eq("user_id", user.id).eq("role", "admin").eq("status", "active").limit(1);
  if (membershipError || !adminMemberships?.length) return { error: "Este acesso não corresponde a um convite válido de administrador." };

  const { error: profileError } = await supabase.from("profiles").update({ full_name: parsed.data.fullName }).eq("id", user.id);
  if (profileError) return { error: "Não foi possível salvar seu nome. Tente novamente." };
  const { error: passwordError } = await supabase.auth.updateUser({
    password: parsed.data.password,
    data: { full_name: parsed.data.fullName },
  });
  if (passwordError) return { error: "Não foi possível definir sua senha. Tente novamente." };
  redirect("/condominios");
}

export async function forgotPasswordAction(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = emailSchema.safeParse(formData.get("email"));
  if (!parsed.success) return { error: "Informe um e-mail válido." };
  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.toLowerCase(), { redirectTo: authCallbackUrl("/definir-senha") });
  if (error?.code === "over_email_send_rate_limit") {
    return { error: "Um link acabou de ser solicitado. Aguarde alguns segundos e use o e-mail mais recente." };
  }
  if (error) return { error: "Não foi possível solicitar a recuperação. Tente novamente em instantes." };
  return { success: "Se houver uma conta com esse e-mail, enviaremos um link para criar uma nova senha." };
}

export async function updatePasswordAction(_previous: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = z.object({ password: passwordSchema, confirmation: z.string().min(1) }).safeParse({
    password: formData.get("password"), confirmation: formData.get("password_confirmation"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Confira sua nova senha." };
  if (parsed.data.password !== parsed.data.confirmation) return { error: "As senhas não coincidem." };
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Seu link expirou. Solicite outra recuperação de senha." };
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) return { error: "Não foi possível salvar a senha. Tente novamente." };
  await supabase.auth.signOut();
  redirect("/login?senha=atualizada");
}

export async function logoutAction() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}

export async function switchAccountForUnitInviteAction(token: string, _previous: ActionState, _formData: FormData): Promise<ActionState> {
  void _previous;
  void _formData;
  const validToken = invitationTokenSchema.safeParse(token);
  if (!validToken.success) return { error: "Este link de convite é inválido." };

  const supabase = await createClient();
  const { error } = await supabase.auth.signOut({ scope: "local" });
  if (error) return { error: "Não foi possível trocar de conta. Tente novamente." };
  redirect(`/convite/${validToken.data}`);
}

export async function safeNextPath(value: string | null) {
  return safeRedirectPath(value);
}
