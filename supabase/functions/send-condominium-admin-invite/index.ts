import { createClient } from "@supabase/supabase-js";

const defaultAppOrigins = ["http://127.0.0.1:3001", "http://localhost:3001", "http://127.0.0.1:3002", "http://localhost:3002"];

function allowedAppOrigins() {
  const configured = Deno.env.get("CONDUSE_APP_URL");
  const candidates = [...defaultAppOrigins, ...(configured ? [configured] : [])];
  return new Set(candidates.flatMap((candidate) => {
    try {
      const url = new URL(candidate);
      if (!["http:", "https:"].includes(url.protocol) || url.pathname !== "/" || url.search || url.hash) return [];
      return [url.origin];
    } catch {
      return [];
    }
  }));
}

function corsHeaders(origin: string | null) {
  return {
    "Access-Control-Allow-Origin": origin && allowedAppOrigins().has(origin) ? origin : "null",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
}

function jsonResponse(body: Record<string, unknown>, status = 200, origin: string | null = null) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders(origin), "Content-Type": "application/json" },
  });
}

function emailDeliveryMessage(message: string) {
  const normalized = message.toLowerCase();
  if (/\b535\b|badcredentials|username and password not accepted|authentication failed|invalid credentials/i.test(normalized)) {
    return "O Gmail rejeitou a autenticação SMTP (535). Confira se o usuário é o e-mail completo da conta e se a senha de app configurada está correta.";
  }
  if (normalized.includes("email address not authorized")) {
    return "O SMTP padrão do Supabase não permite enviar para este endereço. Configure um SMTP personalizado nas configurações de Auth do projeto.";
  }
  if (normalized.includes("redirect") || normalized.includes("allowlist")) {
    return "O Supabase recusou o endereço de retorno do convite. Adicione a URL do app à lista de redirecionamentos permitidos do Auth.";
  }
  if (/\b429\b|rate limit|too many|for security purposes|only request this after|try again in/i.test(normalized)) {
    const waitSeconds = normalized.match(/after\s+(\d+)\s+seconds?/i)?.[1];
    return waitSeconds
      ? `O Supabase limitou o reenvio por segurança. Aguarde ${waitSeconds} segundos e tente novamente.`
      : "O Supabase limitou temporariamente o reenvio por segurança. Aguarde alguns segundos e tente novamente.";
  }
  return "O Supabase não conseguiu enviar o convite. Verifique o SMTP e a URL de retorno permitida nas configurações de Auth.";
}

Deno.serve(async (request) => {
  const origin = request.headers.get("Origin");
  if (origin && !allowedAppOrigins().has(origin)) {
    return jsonResponse({ error: "Origem não autorizada." }, 403);
  }
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders(origin) });
  if (request.method !== "POST") return jsonResponse({ error: "Método não permitido." }, 405, origin);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const authorization = request.headers.get("Authorization");
  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    return jsonResponse({ error: "O serviço de convite não está configurado." }, 500, origin);
  }
  if (!authorization?.startsWith("Bearer ")) {
    return jsonResponse({ error: "Entre na conta da plataforma para enviar convites." }, 401, origin);
  }

  let body: { condominiumId?: unknown; email?: unknown; appOrigin?: unknown };
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ error: "Os dados do convite são inválidos." }, 400, origin);
  }
  const condominiumId = typeof body.condominiumId === "string" ? body.condominiumId : "";
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const appOrigin = typeof body.appOrigin === "string" ? body.appOrigin : "";
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(condominiumId)) {
    return jsonResponse({ error: "O condomínio indicado não é válido." }, 400, origin);
  }
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return jsonResponse({ error: "Informe um e-mail válido para o administrador." }, 400, origin);
  }
  if (!allowedAppOrigins().has(appOrigin)) {
    return jsonResponse({ error: "O endereço do app não está autorizado para receber o convite." }, 400, origin);
  }

  const callback = new URL("/auth/callback", appOrigin);
  callback.searchParams.set("next", "/primeiro-acesso");

  const userClient = createClient(supabaseUrl, anonKey, {
    auth: { autoRefreshToken: false, persistSession: false },
    global: { headers: { Authorization: authorization } },
  });
  const accessToken = authorization.slice("Bearer ".length);
  const { data: { user }, error: userError } = await userClient.auth.getUser(accessToken);
  if (userError || !user) {
    return jsonResponse({ error: "Sua sessão expirou. Entre novamente na plataforma." }, 401, origin);
  }
  const { data: isPlatformAdmin, error: roleError } = await userClient.rpc("is_platform_admin");
  if (roleError || isPlatformAdmin !== true) {
    return jsonResponse({ error: "Apenas a administração da plataforma pode enviar este convite." }, 403, origin);
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data: invitation, error: invitationError } = await adminClient.from("condominium_admin_invites")
    .select("id,email,expires_at")
    .eq("condominium_id", condominiumId)
    .eq("email", email)
    .is("accepted_at", null)
    .is("revoked_at", null)
    .gt("expires_at", new Date().toISOString())
    .maybeSingle();
  if (invitationError || !invitation) {
    return jsonResponse({ error: "Não há convite ativo para este e-mail e condomínio." }, 404, origin);
  }

  const fullName = email.split("@")[0].replace(/[._-]+/g, " ").trim().slice(0, 120) || "Administrador";
  const { error: sendError } = await adminClient.auth.admin.inviteUserByEmail(email, {
    redirectTo: callback.toString(),
    data: { full_name: fullName, invitation_kind: "condominium_admin" },
  });
  if (!sendError) return jsonResponse({ success: true, mode: "invitation" }, 200, origin);

  const sendErrorMessage = sendError.message ?? "";
  const userAlreadyExists = /already (?:been )?registered|already exists|email_exists|user_already_exists/i.test(sendErrorMessage);
  if (userAlreadyExists) {
    const recoveryClient = createClient(supabaseUrl, anonKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { error: recoveryError } = await recoveryClient.auth.resetPasswordForEmail(email, { redirectTo: callback.toString() });
    if (!recoveryError) return jsonResponse({ success: true, mode: "existing_account" }, 200, origin);
    return jsonResponse({ error: emailDeliveryMessage(recoveryError.message ?? "") }, 502, origin);
  }

  return jsonResponse({ error: emailDeliveryMessage(sendErrorMessage) }, 502, origin);
});
