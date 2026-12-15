import Link from "next/link";
import { notFound } from "next/navigation";
import { AuthFrame } from "@/components/auth-frame";

export default async function LegacySignupPage({ params }: PageProps<"/cadastro/[slug]">) {
  const { slug } = await params;
  if (!/^[a-z0-9-]{2,80}$/.test(slug)) notFound();
  return (
    <AuthFrame>
      <div className="auth-heading"><p className="eyebrow">Acesso por convite</p><h1>Use seu link de unidade</h1><p>Para acessar um condomínio, use o convite enviado pela administração.</p></div>
      <p className="form-status" data-kind="info" role="status">Peça à administração do condomínio um link de convite da sua unidade.</p>
      <div className="auth-links"><Link href="/login">Já tem uma conta? Entrar</Link></div>
    </AuthFrame>
  );
}
