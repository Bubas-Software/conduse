import { createClient } from "@supabase/supabase-js";

const defaultAppOrigins = [
  "http://127.0.0.1:3001",
  "http://localhost:3001",
  "http://127.0.0.1:3002",
  "http://localhost:3002",
];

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
    Vary: "Origin",
  };
}

function jsonResponse(body: Record<string, unknown>, status = 200, origin: string | null = null) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders(origin), "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

Deno.serve(async (request) => {
  const origin = request.headers.get("Origin");
  if (origin && !allowedAppOrigins().has(origin)) {
    return jsonResponse({ ok: false, code: "origin_not_allowed" }, 403, origin);
  }
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders(origin) });
  if (request.method !== "POST") return jsonResponse({ ok: false, code: "method_not_allowed" }, 405, origin);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceRoleKey) {
    return jsonResponse({ ok: false, code: "service_not_configured" }, 500, origin);
  }

  let body: { token?: unknown; email?: unknown; password?: unknown; fullName?: unknown; unitLabel?: unknown };
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ ok: false, code: "invalid_request" }, 400, origin);
  }

  const token = typeof body.token === "string" ? body.token.trim() : "";
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";
  const fullName = typeof body.fullName === "string" ? body.fullName.trim() : "";
  const unitLabel = typeof body.unitLabel === "string" ? body.unitLabel.trim() : "";
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(token)
    || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254
    || password.length < 8 || password.length > 128
    || fullName.length < 2 || fullName.length > 120
    || unitLabel.length < 1 || unitLabel.length > 80) {
    return jsonResponse({ ok: false, code: "invalid_request" }, 400, origin);
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data: invitationData, error: invitationError } = await adminClient.rpc("prepare_resident_invite_signup", {
    p_token: token,
    p_email: email,
    p_full_name: fullName,
    p_unit_label: unitLabel,
  });
  const invitation = Array.isArray(invitationData) ? invitationData[0] : invitationData;
  if (invitationError || !invitation?.condominium_slug) {
    return jsonResponse({ ok: false, code: "invite_invalid" }, 400, origin);
  }

  const userMetadata = {
    full_name: fullName,
    invitation_token: token,
    requested_unit: invitation.requested_unit,
  };
  if (invitation.existing_user_id) {
    const { error } = await adminClient.auth.admin.updateUserById(invitation.existing_user_id, {
      password,
      email_confirm: true,
      user_metadata: userMetadata,
    });
    if (error) return jsonResponse({ ok: false, code: "signup_failed" }, 502, origin);
  } else {
    const { error } = await adminClient.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: userMetadata,
    });
    if (error) {
      if (["email_exists", "user_already_exists"].includes(error.code ?? "") || /already (?:registered|exists)/i.test(error.message)) {
        return jsonResponse({ ok: false, code: "email_registered" }, 200, origin);
      }
      return jsonResponse({ ok: false, code: "signup_failed" }, 502, origin);
    }
  }

  return jsonResponse({
    ok: true,
    condominiumName: invitation.condominium_name,
    condominiumSlug: invitation.condominium_slug,
    unitLabel: invitation.requested_unit,
  }, 200, origin);
});
