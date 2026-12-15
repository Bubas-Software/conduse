// Retired: the Next.js app now uses the normal Auth signup with email confirmation.
Deno.serve(() => new Response(JSON.stringify({ ok: false, code: "legacy_signup_disabled" }), {
  status: 410,
  headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
}));
