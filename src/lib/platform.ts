import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export async function requirePlatformAdmin() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login?area=plataforma");

  const { data: isPlatformAdmin, error } = await supabase.rpc("is_platform_admin");
  if (error || isPlatformAdmin !== true) redirect("/login?erro=plataforma");

  return { supabase, user };
}
