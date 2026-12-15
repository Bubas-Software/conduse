import { reservationsOnlyPilot } from "@/lib/pilot-scope";
import Link from "next/link";
import { LogOut } from "lucide-react";
import { AppBrand, AppNavigation, CondoGlyph } from "@/components/app-navigation";
import { logoutAction } from "@/app/auth-actions";
import { requireTenant } from "@/lib/tenant";
import { initials } from "@/lib/utils";

export default async function CondominiumLayout({ children, params }: LayoutProps<"/c/[slug]">) {
  const { slug } = await params;
  const { profile, membership, condominium } = await requireTenant(slug);
  const isAdmin = membership.role === "admin";
  const roleLabel = isAdmin ? "Administração" : "Morador";

  return (
    <div className="app-shell">
      <a className="skip-link" href="#conteudo">Pular para o conteúdo</a>
      <aside className="sidebar" aria-label="Navegação do condomínio">
        <Link className="brand" href={`/c/${slug}`}>
          <span className="brand-mark" aria-hidden="true">c</span>
          <span className="brand-name">conduse<span className="brand-note">gestão condominial</span></span>
        </Link>
        <p className="nav-label">Menu</p>
        <AppNavigation slug={slug} isAdmin={isAdmin} reservationsOnly={reservationsOnlyPilot()} />
        <div className="sidebar-bottom">
          <div className="condo-chip"><CondoGlyph /><div className="condo-copy"><strong>{condominium.name}</strong><span>Seu condomínio</span></div><Link className="condo-switch-link" href="/condominios">Trocar</Link></div>
          <div className="user-row">
            <span className="avatar" aria-hidden="true">{initials(profile.full_name)}</span>
            <div className="user-copy"><strong>{profile.full_name}</strong><span>{roleLabel}</span></div>
            <form action={logoutAction}><button className="icon-button" type="submit" aria-label="Sair da conta"><LogOut size={16} /></button></form>
          </div>
        </div>
      </aside>
      <div className="main-column">
        <header className="mobile-header">
          <AppBrand />
          <div className="mobile-header-tools">
            <span className="mobile-role">{roleLabel}</span>
            <AppNavigation slug={slug} isAdmin={isAdmin} reservationsOnly={reservationsOnlyPilot()} />
            <form action={logoutAction}><button className="icon-button" type="submit" aria-label="Sair da conta"><LogOut size={16} /></button></form>
          </div>
        </header>
        <main id="conteudo" className="main-content">{children}</main>
      </div>
    </div>
  );
}
