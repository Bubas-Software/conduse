"use client";

import { useEffect } from "react";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error("Erro não tratado em uma rota do Conduse", error);
  }, [error]);

  return (
    <main className="main-content" style={{ marginInline: "auto", maxWidth: 700 }}>
      <section className="panel" aria-labelledby="error-title">
        <p className="eyebrow">Conduse · erro</p>
        <h1 id="error-title">Não foi possível carregar esta página.</h1>
        <p className="muted">Tente novamente. Se o problema continuar, informe à administração o código {error.digest ?? "indisponível"}.</p>
        <button className="button" type="button" onClick={() => reset()}>Tentar novamente</button>
      </section>
    </main>
  );
}
