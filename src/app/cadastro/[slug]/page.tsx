import Link from "next/link";
import { notFound } from "next/navigation";
import { AuthFrame } from "@/components/auth-frame";
import { createClient } from "@/lib/supabase/server";

export default async function LegacySignupPage({ params }: PageProps<"/cadastro/[slug]">) {
  const { slug } = await params;
  if (!/^[a-z0-9-]{2,80}$/.test(slug)) notFound();
  const supabase = await createClient();
  const { data: condominium } = await supabase.from("condominiums").select("name").eq("slug", slug).maybeSingle();
  if (!condominium) notFound();

  return (
    <AuthFrame>
      <div className="auth-heading"><p className="eyebrow">Acesso por convite</p><h2>Use seu link de unidade</h2><p>O cadastro do {condominium.name} agora é feito por um convite vinculado a uma unidade.</p></div>
      <p className="form-status" data-kind="info" role="status">Peça à administração do condomínio um link de convite da sua unidade.</p>
      <div className="auth-links"><Link href="/login">Já tem uma conta? Entrar</Link></div>
    </AuthFrame>
  );
}
