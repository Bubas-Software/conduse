import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { siteUrl } from "@/lib/site-url";
import { safeRedirectPath } from "@/lib/utils";

const callbackPayloadSchema = z.object({
  access_token: z.string().min(1).max(8192),
  refresh_token: z.string().min(1).max(512),
  next: z.string().max(2048).optional(),
});

function callbackHtml() {
  return `<!doctype html>
<html lang="pt-BR">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="referrer" content="no-referrer">
    <title>Validando acesso | Conduse</title>
    <style>
      :root { color-scheme: dark; font-family: Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; background: #101411; color: #f2f4ef; }
      * { box-sizing: border-box; }
      body { margin: 0; min-height: 100vh; background: #101411; }
      .layout { display: grid; grid-template-columns: 1.1fr .9fr; min-height: 100vh; }
      .intro { position: relative; display: flex; flex-direction: column; justify-content: space-between; overflow: hidden; padding: clamp(28px, 6vw, 72px); background: #171f1a; border-right: 1px solid #303a32; }
      .brand { display: inline-flex; align-items: center; gap: 12px; width: fit-content; color: inherit; text-decoration: none; font-size: 15px; font-weight: 750; }
      .mark { display: grid; width: 35px; height: 35px; place-items: center; border-radius: 11px; background: #c6e89c; color: #101411; font-size: 18px; }
      .brand small { display: block; margin-top: 4px; color: #819087; font-size: 9px; font-weight: 600; letter-spacing: .16em; text-transform: uppercase; }
      .message { position: relative; z-index: 1; max-width: 620px; margin-block: 72px; }
      .eyebrow { color: #c6e89c; font-size: 11px; font-weight: 750; letter-spacing: .16em; text-transform: uppercase; }
      h1 { margin: 25px 0 18px; font-size: clamp(38px, 5vw, 64px); line-height: 1.06; letter-spacing: -.055em; }
      .description, .foot, .detail { color: #aab8ae; line-height: 1.65; }
      .description { max-width: 390px; font-size: 15px; }
      .foot { position: relative; z-index: 1; max-width: 400px; font-size: 11px; }
      .intro::after, .intro::before { position: absolute; right: -120px; bottom: -260px; width: 470px; height: 470px; border: 1px solid #28362c; border-radius: 50%; content: ""; }
      .intro::before { right: -60px; bottom: -200px; width: 350px; height: 350px; }
      .main { display: grid; place-items: center; padding: 32px; background: #101411; }
      .card { width: min(100%, 440px); }
      h2 { margin: 8px 0; font-size: 22px; letter-spacing: -.035em; }
      .detail { margin: 0; font-size: 14px; }
      .status { margin-top: 24px; padding: 13px 15px; border: 1px solid #42533c; border-radius: 10px; background: #202b22; color: #d7edc0; font-size: 13px; line-height: 1.5; }
      .status[hidden], .back[hidden] { display: none; }
      .back { display: inline-flex; margin-top: 20px; padding: 11px 15px; border: 1px solid #344037; border-radius: 9px; color: #f2f4ef; font-size: 13px; text-decoration: none; }
      @media (max-width: 760px) { .layout { grid-template-columns: 1fr; } .intro { min-height: 260px; padding: 26px; border-right: 0; border-bottom: 1px solid #303a32; } .message { margin-block: 45px 24px; } h1 { max-width: 540px; font-size: clamp(36px, 11vw, 50px); } .foot { display: none; } .main { min-height: 390px; padding: 40px 24px; } }
    </style>
  </head>
  <body>
    <main class="layout">
      <aside class="intro" aria-label="Sobre o Conduse">
        <a class="brand" href="/"><span class="mark" aria-hidden="true">c</span><span>conduse<small>gestão condominial</small></span></a>
        <div class="message"><p class="eyebrow">Seu condomínio, em harmonia</p><h1>Viver bem é cuidar do que é de todos.</h1><p class="description">Reservas, comunicados e documentos do seu condomínio em um só lugar, com acesso simples e seguro.</p></div>
        <p class="foot">Seu acesso está sendo preparado com segurança.</p>
      </aside>
      <section class="main"><div class="card" aria-live="polite">
        <p class="eyebrow">Acesso seguro</p>
        <h2 id="status-title">Validando seu acesso</h2>
        <p class="detail" id="status-description">Aguarde enquanto confirmamos seu e-mail.</p>
        <p class="status" id="status-message" role="status" hidden></p>
        <a class="back" id="login-link" href="/login" hidden>Voltar ao login</a>
      </div></section>
    </main>
    <script>
      (async function () {
        var title = document.getElementById("status-title");
        var description = document.getElementById("status-description");
        var status = document.getElementById("status-message");
        var login = document.getElementById("login-link");
        var url = new URL(window.location.href);
        var fragment = new URLSearchParams(url.hash.replace(/^#/, ""));
        var accessToken = fragment.get("access_token") || url.searchParams.get("access_token");
        var refreshToken = fragment.get("refresh_token") || url.searchParams.get("refresh_token");
        var callbackError = url.searchParams.get("error") || url.searchParams.get("error_code") || fragment.get("error");
        var next = url.searchParams.get("next") || "/acesso-pendente";

        window.history.replaceState(null, "", url.pathname + url.search);

        function showError(message) {
          title.textContent = "Não foi possível validar o link";
          description.textContent = "Solicite um novo convite ou link de acesso à administração.";
          status.textContent = message;
          status.hidden = false;
          login.hidden = false;
        }

        if (callbackError || !accessToken || !refreshToken) {
          showError("Este link expirou ou já foi usado. Solicite um novo convite.");
          return;
        }

        var controller = new AbortController();
        var timeout = window.setTimeout(function () { controller.abort(); }, 15000);
        try {
          var response = await fetch("/auth/callback", {
            method: "POST",
            credentials: "same-origin",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ access_token: accessToken, refresh_token: refreshToken, next: next }),
            signal: controller.signal
          });
          var result = await response.json();
          if (!response.ok || typeof result.redirectTo !== "string") throw new Error("invalid_callback");
          window.location.replace(result.redirectTo);
        } catch (error) {
          showError(error && error.name === "AbortError"
            ? "A confirmação demorou mais que o esperado. Recarregue esta página para tentar novamente."
            : "Este link expirou ou já foi usado. Solicite um novo convite.");
        } finally {
          window.clearTimeout(timeout);
        }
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
      "Content-Security-Policy": "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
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
    const { error } = await supabase.auth.setSession({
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
