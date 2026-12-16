import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { siteUrl } from "@/lib/site-url";
import { safeRedirectPath } from "@/lib/utils";

const callbackPayloadSchema = z.union([
  z.object({
    token_hash: z.string().min(1).max(512),
    type: z.literal("recovery"),
    next: z.string().max(2048).optional(),
  }),
  z.object({
    access_token: z.string().min(1).max(8192),
    refresh_token: z.string().min(1).max(512),
    next: z.string().max(2048).optional(),
  }),
]);

function callbackHtml() {
  return `<!doctype html>
<html lang="pt-BR">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="referrer" content="no-referrer">
    <title>Validando acesso | Conduse</title>
    <style>
      * { box-sizing:border-box }
      body { margin:0; color:#16294a; background:#fcfaf5; font:16px/1.55 system-ui,sans-serif }
      .layout { min-height:100svh; display:grid; place-content:center; padding:24px }
      .brand { color:inherit; display:flex; gap:10px; align-items:center; font-weight:800; font-size:28px; letter-spacing:-.05em; text-decoration:none; margin-bottom:40px }
      .brand::before { content:""; background:url(/portal.svg) center/contain no-repeat; width:40px; height:40px }
      .card { max-width:420px }
      h2 { font:normal 36px/1.12 Georgia,serif; letter-spacing:-.04em; margin:8px 0 }
      .eyebrow { color:#244cc5; font-weight:650 }
      .status,.detail { color:#4a5971 }
      .continue,.back { background:#244cc5; color:white; border:0; padding:13px 18px; border-radius:10px; font:inherit; cursor:pointer; text-decoration:none }
      .back:not([hidden]) { display:inline-block }
      :focus-visible { outline:2px solid #244cc5; outline-offset:3px }
    </style>
  </head>
  <body>
    <main class="layout">
      <a class="brand" href="/">conduse</a>
      <section class="main"><div class="card" aria-live="polite">
        <p class="eyebrow">Acesso seguro</p>
        <h2 id="status-title">Validando seu acesso</h2>
        <p class="detail" id="status-description">Aguarde enquanto confirmamos seu e-mail.</p>
        <p class="status" id="status-message" role="status" hidden></p>
        <button class="continue" id="continue-button" type="button" hidden>Continuar para redefinir senha</button>
        <a class="back" id="login-link" href="/login" hidden>Voltar ao login</a>
      </div></section>
    </main>
    <script>
      (async function () {
        var title = document.getElementById("status-title");
        var description = document.getElementById("status-description");
        var status = document.getElementById("status-message");
        var continueButton = document.getElementById("continue-button");
        var login = document.getElementById("login-link");
        var url = new URL(window.location.href);
        var fragment = new URLSearchParams(url.hash.replace(/^#/, ""));
        var tokenHash = url.searchParams.get("token_hash");
        var tokenType = url.searchParams.get("type");
        var accessToken = fragment.get("access_token") || url.searchParams.get("access_token");
        var refreshToken = fragment.get("refresh_token") || url.searchParams.get("refresh_token");
        var callbackError = url.searchParams.get("error") || url.searchParams.get("error_code") || fragment.get("error");
        var next = url.searchParams.get("next") || (tokenType === "recovery" ? "/definir-senha" : "/acesso-pendente");

        window.history.replaceState(null, "", url.pathname);

        function showError(message) {
          continueButton.hidden = true;
          title.textContent = "Não foi possível validar o link";
          description.textContent = "Solicite um novo link de acesso ou de recuperação de senha.";
          status.textContent = message;
          status.hidden = false;
          login.hidden = false;
        }

        async function submitCallback(payload) {
          var controller = new AbortController();
          var timeout = window.setTimeout(function () { controller.abort(); }, 15000);
          try {
            var response = await fetch("/auth/callback", {
              method: "POST",
              credentials: "same-origin",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(payload),
              signal: controller.signal
            });
            var result = await response.json();
            if (!response.ok || typeof result.redirectTo !== "string") throw new Error("invalid_callback");
            window.location.replace(result.redirectTo);
          } catch (error) {
            showError(error && error.name === "AbortError"
              ? "A confirmação demorou mais que o esperado. Recarregue esta página para tentar novamente."
              : "Este link expirou ou já foi usado. Solicite um novo link de recuperação.");
          } finally {
            window.clearTimeout(timeout);
          }
        }

        if (callbackError) {
          showError("Este link expirou ou já foi usado. Solicite um novo link.");
          return;
        }

        if (tokenHash) {
          if (tokenType !== "recovery") {
            showError("Este link não corresponde a uma redefinição de senha.");
            return;
          }
          title.textContent = "Confirme a redefinição de senha";
          description.textContent = "Continue para abrir a tela de criação da sua nova senha.";
          status.textContent = "Por segurança, o link só será validado quando você continuar.";
          status.hidden = false;
          continueButton.hidden = false;
          continueButton.addEventListener("click", function () {
            continueButton.disabled = true;
            continueButton.textContent = "Validando link…";
            submitCallback({ token_hash: tokenHash, type: "recovery", next: next });
          }, { once: true });
          return;
        }

        if (!accessToken || !refreshToken) {
          showError("Este link expirou ou já foi usado. Solicite um novo link.");
          return;
        }

        await submitCallback({ access_token: accessToken, refresh_token: refreshToken, next: next });
      })();
    </script>
  </body>
</html>`;
}

async function resolveCallbackDestination(next: string, supabase: Awaited<ReturnType<typeof createClient>>) {
  let destination = new URL(safeRedirectPath(next), "http://conduse.local");
  if (destination.origin !== "http://conduse.local") {
    destination = new URL("/acesso-pendente", "http://conduse.local");
  }

  if (destination.pathname !== "/definir-senha") {
    const { error: inviteError } = await supabase.rpc("accept_condominium_admin_invites");
    if (!inviteError) {
      const { data: isPlatformAdmin } = await supabase.rpc("is_platform_admin");
      if (isPlatformAdmin === true) return "/plataforma";
    }

    if (destination.pathname === "/acesso-pendente") {
      const slug = destination.searchParams.get("condominio");
      if (slug && /^[a-z0-9-]{2,80}$/.test(slug)) {
        const [{ data: condominium }, { data: { user } }] = await Promise.all([
          supabase.from("condominiums").select("id,is_active").eq("slug", slug).maybeSingle(),
          supabase.auth.getUser(),
        ]);
        if (condominium && user) {
          if (!condominium.is_active) destination.searchParams.set("status", "pausado");
          else {
            const { data: membership } = await supabase.from("memberships").select("status")
              .eq("condominium_id", condominium.id).eq("user_id", user.id).maybeSingle();
            if (membership?.status === "active") return `/c/${encodeURIComponent(slug)}`;
          }
        }
      }
    }
  }

  return `${destination.pathname}${destination.search}`;
}

function isAllowedCallbackOrigin(request: NextRequest, origin: string | null) {
  if (!origin) return true;

  let receivedOrigin: URL;
  try {
    receivedOrigin = new URL(origin);
  } catch {
    return false;
  }

  if (receivedOrigin.origin === siteUrl()) return true;

  // Supabase's local redirect can use 127.0.0.1 while the app is open at localhost.
  // Both names resolve to this machine, but the browser still sends a different Origin.
  if (process.env.NODE_ENV !== "production") {
    const localHosts = new Set(["localhost", "127.0.0.1", "[::1]"]);
    return receivedOrigin.protocol === request.nextUrl.protocol
      && receivedOrigin.port === request.nextUrl.port
      && localHosts.has(receivedOrigin.hostname.toLowerCase())
      && localHosts.has(request.nextUrl.hostname.toLowerCase());
  }

  return false;
}

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const authError = request.nextUrl.searchParams.has("error") || request.nextUrl.searchParams.has("error_code");
  const next = safeRedirectPath(request.nextUrl.searchParams.get("next"), "/login?erro=link");

  if (authError) return NextResponse.redirect(new URL("/login?erro=link", siteUrl()));

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) return NextResponse.redirect(new URL("/login?erro=link", siteUrl()));
    const destination = await resolveCallbackDestination(next, supabase);
    return NextResponse.redirect(new URL(destination, siteUrl()));
  }

  return new NextResponse(callbackHtml(), {
    headers: {
      "Cache-Control": "no-store, max-age=0",
      "Content-Security-Policy": "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src 'self'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
      "Content-Type": "text/html; charset=utf-8",
      "Referrer-Policy": "no-referrer",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

export async function POST(request: NextRequest) {
  const origin = request.headers.get("origin");
  if (!isAllowedCallbackOrigin(request, origin)) {
    return NextResponse.json({ error: "Requisição inválida." }, { status: 403 });
  }

  let input: unknown;
  try {
    input = await request.json();
  } catch {
    return NextResponse.json({ error: "Requisição inválida." }, { status: 400 });
  }

  const parsed = callbackPayloadSchema.safeParse(input);
  if (!parsed.success) return NextResponse.json({ error: "Link inválido." }, { status: 400 });

  try {
    const supabase = await createClient();
    const { error } = "token_hash" in parsed.data
      ? await supabase.auth.verifyOtp({ token_hash: parsed.data.token_hash, type: parsed.data.type })
      : await supabase.auth.setSession({
          access_token: parsed.data.access_token,
          refresh_token: parsed.data.refresh_token,
        });
    if (error) return NextResponse.json({ error: "Link expirado ou inválido." }, { status: 401 });

    const destination = await resolveCallbackDestination(parsed.data.next ?? "/acesso-pendente", supabase);
    const response = NextResponse.json({ redirectTo: destination }, { headers: { "Cache-Control": "no-store" } });
    response.headers.set("Referrer-Policy", "no-referrer");
    return response;
  } catch {
    return NextResponse.json({ error: "Não foi possível validar o link." }, { status: 500 });
  }
}
