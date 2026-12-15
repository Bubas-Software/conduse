import Link from "next/link";
import { Building2, Leaf } from "lucide-react";

export function AuthFrame({ children, quote = "Um lugar melhor começa com uma boa convivência." }: { children: React.ReactNode; quote?: string }) {
  return (
    <main className="auth-layout">
      <aside className="auth-aside" aria-label="Sobre o Conduse">
        <Link className="brand" href="/" aria-label="Conduse, página inicial">
          <span className="brand-mark" aria-hidden="true">c</span>
          <span className="brand-name">conduse<span className="brand-note">gestão condominial</span></span>
        </Link>
        <div className="auth-aside-content">
          <div className="auth-kicker"><Leaf size={15} aria-hidden="true" /> Seu condomínio, em harmonia</div>
          <p className="auth-aside-headline">Viver bem é cuidar do que é de todos.</p>
          <p className="auth-aside-copy">Reservas, comunicados e documentos do seu condomínio em um só lugar, com acesso simples e seguro.</p>
        </div>
        <p className="auth-quote"><Building2 size={13} aria-hidden="true" /> {quote}</p>
      </aside>
      <section className="auth-main"><div className="auth-card">{children}</div></section>
    </main>
  );
}
