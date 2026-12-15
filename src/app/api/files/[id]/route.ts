import { reservationsOnlyPilot } from "@/lib/pilot-scope";
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (reservationsOnlyPilot()) return new Response("Arquivo não encontrado.", { status: 404 });
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new Response("Arquivo não encontrado.", { status: 404 });
  const supabase = await createClient();
  const { data: asset } = await supabase.from("file_assets").select("id,storage_path").eq("id", id).maybeSingle();
  if (!asset) return new Response("Arquivo não encontrado.", { status: 404 });
  const { data, error } = await supabase.storage.from("condominium-files").createSignedUrl(asset.storage_path, 120);
  if (error || !data?.signedUrl) return new Response("Não foi possível abrir o arquivo.", { status: 403 });
  const response = NextResponse.redirect(data.signedUrl);
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}
