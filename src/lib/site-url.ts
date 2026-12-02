export function siteUrl() {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  const value = configured || "http://127.0.0.1:3002";
  const parsed = new URL(value);
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("NEXT_PUBLIC_SITE_URL precisa usar HTTP ou HTTPS.");
  }
  return parsed.origin;
}

export function authCallbackUrl(next: string) {
  const callback = new URL("/auth/callback", siteUrl());
  callback.searchParams.set("next", next);
  return callback.toString();
}
