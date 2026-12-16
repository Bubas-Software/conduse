import Link from "next/link";
import { AppBrand, AppNavigation, CondoGlyph } from "@/components/app-navigation";
import { initials } from "@/lib/utils";
import "@/app/c/[slug]/varanda.css";

export function CondominiumShell({ children, slug, basePath, switchPath, name, fullName, isAdmin, logout }: { children: React.ReactNode; slug: string; basePath: string; switchPath: string; name: string; fullName: string; isAdmin: boolean; logout: React.ReactNode }) {
  const condominium = { name };
  const profile = { full_name: fullName };
  const roleLabel = isAdmin ? "Administração" : "Morador";
  return (
    <div className="app-shell tenant">
      <a className="skip-link" href="#conteudo">Pular para o conteúdo</a>
      <aside className="sidebar" aria-label="Navegação do condomínio">
        <Link className="brand" href={basePath}>
          <span className="brand-mark" aria-hidden="true">c</span>
          <span className="brand-name">conduse<span className="brand-note">gestão condominial</span></span>
        </Link>
        <div className="condo-chip"><CondoGlyph /><div className="condo-copy"><strong>{condominium.name}</strong></div><Link className="condo-switch-link" href={switchPath}>Trocar</Link></div>
        <p className="nav-label">Menu</p>
        <AppNavigation slug={slug} isAdmin={isAdmin} basePath={basePath} />
        <div className="sidebar-bottom">
          <div className="user-row">
            <span className="avatar" aria-hidden="true">{initials(profile.full_name)}</span>
            <div className="user-copy"><strong>{profile.full_name}</strong><span>{roleLabel}</span></div>
            {logout}
          </div>
        </div>
      </aside>
      <div className="main-column">
        <header className="mobile-header">
          <AppBrand />
          <div className="mobile-header-tools">
            <span className="mobile-role">{roleLabel}</span>
            <AppNavigation slug={slug} isAdmin={isAdmin} basePath={basePath} />
            {logout}
          </div>
        </header>
        <main id="conteudo" className="main-content">{children}</main>
      </div>
    </div>
  );
}
