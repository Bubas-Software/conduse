import Link from "next/link";

export default function NotFound() {
  return (
    <main className="main-content" style={{ marginInline: "auto", maxWidth: 700 }}>
      <section className="panel" aria-labelledby="not-found-title">
        <p className="eyebrow">Conduse · página não encontrada</p>
        <h1 id="not-found-title">Este endereço não está disponível.</h1>
        <p className="muted">Confira o link ou volte para a página inicial.</p>
        <Link className="button" href="/">Voltar ao início</Link>
      </section>
    </main>
  );
}
