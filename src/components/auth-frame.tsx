import Link from "next/link";

export function AuthFrame({ children }: {
  children: React.ReactNode;
  quote?: string;
}) {
  return (
    <main className="auth-layout">
      <section className="auth-main">
        <Link className="brand" href="/" aria-label="Conduse, página inicial">
          <span className="brand-mark" aria-hidden="true" />
          <span className="brand-name">conduse</span>
        </Link>
        <div className="auth-card">{children}</div>
      </section>
      <div className="auth-art" aria-hidden="true" />
    </main>
  );
}
