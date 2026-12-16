"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Building2, CalendarDays, FileText, FolderClosed, LayoutDashboard, Megaphone,
  Settings2, Vote, Wallet,
} from "lucide-react";

const items = [
  { suffix: "", label: "Visão geral", icon: LayoutDashboard },
  { suffix: "/reservas", label: "Reservas", icon: CalendarDays },
  { suffix: "/contas", label: "Prestação de contas", icon: Wallet },
  { suffix: "/comunicados", label: "Comunicados", icon: Megaphone },
  { suffix: "/atas", label: "Atas de reuniões", icon: FileText },
  { suffix: "/votacoes", label: "Histórico de votações", icon: Vote },
  { suffix: "/documentos", label: "Documentos", icon: FolderClosed },
];

export function AppNavigation({ slug, isAdmin, basePath }: { slug: string; isAdmin: boolean; basePath?: string }) {
  const pathname = usePathname();
  const base = basePath ?? `/c/${slug}`;
  const links = items.map((item) => ({ ...item, href: `${base}${item.suffix}`, active: pathname === `${base}${item.suffix}` }));
  if (isAdmin) links.push({ suffix: "/admin", label: "Administração", icon: Settings2, href: `${base}/admin`, active: pathname.startsWith(`${base}/admin`) });

  return (
    <>
      <nav className="side-nav" aria-label="Principal">
        {links.map(({ href, label, icon: Icon, active }) => (
          <Link key={href} className="nav-link" href={href} aria-current={active ? "page" : undefined}>
            <Icon size={16} aria-hidden="true" /><span>{label}</span>
          </Link>
        ))}
      </nav>
      <details key={pathname} className="mobile-menu">
        <summary aria-label="Abrir navegação"><span aria-hidden="true">☰</span></summary>
        <nav className="mobile-nav-panel" aria-label="Principal">
          <Link className="nav-link" href="/condominios"><Building2 size={16} />Trocar condomínio</Link>
          <div className="nav-label">Menu</div>
          {links.map(({ href, label, icon: Icon, active }) => (
            <Link key={href} className="nav-link" href={href} aria-current={active ? "page" : undefined}>
              <Icon size={16} aria-hidden="true" /><span>{label}</span>
            </Link>
          ))}
        </nav>
      </details>
    </>
  );
}

export function AppBrand() {
  return <div className="mobile-brand"><span className="brand-mark" aria-hidden="true">c</span><span className="brand-name">conduse</span></div>;
}

export function CondoGlyph() {
  return <span className="condo-symbol"><Building2 size={17} aria-hidden="true" /></span>;
}
