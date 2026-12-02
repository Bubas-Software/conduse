import { redirect } from "next/navigation";
import { AuthFrame } from "@/components/auth-frame";
import { UpdatePasswordForm } from "@/components/auth-forms";
import { createClient } from "@/lib/supabase/server";

export default async function UpdatePasswordPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/recuperar-senha");
  return (
    <AuthFrame quote="Use uma senha longa e exclusiva para o Conduse.">
      <div className="auth-heading"><p className="eyebrow">Quase lá</p><h2>Crie uma nova senha</h2><p>Escolha uma senha com pelo menos 8 caracteres.</p></div>
      <UpdatePasswordForm />
    </AuthFrame>
  );
}
