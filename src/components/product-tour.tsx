"use client";

import { useState } from "react";
import { CalendarDays, Megaphone, UsersRound, Wallet, FolderOpen } from "lucide-react";

const resources = [
  [
    { icon: UsersRound, title: "Acesso por convite", text: "Compartilhe um único link com o prédio e confira a unidade de cada morador antes de liberar o acesso." },
    { icon: Megaphone, title: "Mural de comunicados", text: "Publique avisos de manutenção, fixe os mais importantes e mantenha as atas disponíveis para consulta." },
    { icon: Wallet, title: "Contas por período", text: "Reúna receitas, despesas e comprovantes no mesmo demonstrativo para prestar contas aos moradores." },
  ],
  [
    { icon: CalendarDays, title: "Reserva de espaços", text: "Escolha um dia no calendário, confira as regras do espaço e confirme a reserva se ele estiver livre." },
    { icon: Megaphone, title: "Avisos do prédio", text: "Consulte os comunicados da administração e encontre os avisos fixados sem procurar em conversas antigas." },
    { icon: FolderOpen, title: "Documentos à mão", text: "Encontre atas, resultados de votações e demonstrativos do seu condomínio sempre que precisar." },
  ],
];

export function ProductTour() {
  const [role, setRole] = useState(0);
  return (
    <section id="recursos" className="site-tour">
      <div className="tour-head">
        <h2>O dia a dia no Conduse</h2>
        <div role="group" aria-label="Ver recursos por perfil">
          {["Administração", "Moradores"].map((label, index) => (
            <button type="button" aria-pressed={role === index} onClick={() => setRole(index)} key={label}>{label}</button>
          ))}
        </div>
      </div>
      <div className="tour-items" aria-live="polite">
        {resources[role].map(({ icon: Icon, title, text }) => (
          <article key={title}><Icon size={28} aria-hidden="true"/><h3>{title}</h3><p>{text}</p></article>
        ))}
      </div>
    </section>
  );
}
