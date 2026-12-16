import Link from "next/link";
import { ArrowRight, ArrowUpRight, CalendarCheck, Mail, MessageCircle, Plus } from "lucide-react";
import { ProductTour } from "@/components/product-tour";
import "./landing.css";

const questions = [
  ["Como os moradores entram?", "A administração compartilha um link do condomínio. Cada morador informa sua unidade e aguarda a aprovação da administração."],
  ["Posso acessar mais de um condomínio?", "Sim. Com a mesma conta, você escolhe qual condomínio abrir. Os avisos, documentos e reservas ficam separados."],
  ["Quem pode consultar os documentos?", "Moradores aprovados consultam os documentos compartilhados no condomínio. Arquivos privados ficam restritos à administração."],
];

export default function HomePage() {
  const email = "comercial@bubassoftware.com.br";
  const whatsapp = "https://wa.me/556231901862?text=" + encodeURIComponent("Olá! Gostaria de conhecer o Conduse.");
  const subject = encodeURIComponent("Quero conhecer o Conduse");
  const body = encodeURIComponent("Olá! Gostaria de agendar uma demonstração do Conduse.\n\nCondomínio: \nCidade: \nNúmero de unidades: ");
  return (
    <div className="landing">
      <a href="#inicio" className="skip-link">Pular para o conteúdo</a>
      <header className="site-nav">
        <Link className="brand" href="/" aria-label="Conduse"><span className="brand-mark"/><span className="brand-name">conduse</span></Link>
        <nav aria-label="Sobre o Conduse">
          <a href="#recursos">Recursos</a><a href="#duvidas">Dúvidas</a><a href="#contato">Contato</a>
        </nav>
        <Link className="site-login" href="/login">Entrar <ArrowUpRight size={18}/></Link>
      </header>
      <main id="inicio">
        <section className="site-hero">
          <div>
            <p className="site-label">Gestão condominial</p>
            <h1>A vida em<br/>condomínio,<br/><em>mais simples.</em></h1>
            <p className="site-lead">Avisos, reservas e prestação de contas em um só lugar para quem administra e para quem mora.</p>
            <a className="button" href="#contato">Agendar demonstração <ArrowRight size={18}/></a>
          </div>
          <div className="site-scene" aria-hidden="true">
            <div className="site-receipt"><CalendarCheck size={25}/><div><strong>Reserva confirmada</strong>Salão de festas · 18 de maio</div></div>
          </div>
        </section>
        <ProductTour />
        <section id="duvidas" className="site-faq">
          <h2>Dúvidas frequentes</h2>
          <div>{questions.map(([question, answer]) => <details key={question}>
            <summary>{question}<Plus size={20}/></summary><p>{answer}</p>
          </details>)}</div>
        </section>
        <section id="contato" className="site-contact">
          <h2>Agende uma demonstração</h2>
          <div className="contact-options">
            <a href={`mailto:${email}?subject=${subject}&body=${body}`}>
              <Mail size={21} aria-hidden="true"/>
              <span><strong>E-mail</strong>{email}</span>
              <ArrowUpRight size={18} aria-hidden="true"/>
            </a>
            <a href={whatsapp} target="_blank" rel="noopener noreferrer">
              <MessageCircle size={21} aria-hidden="true"/>
              <span><strong>WhatsApp</strong>+55 62 3190-1862</span>
              <ArrowUpRight size={18} aria-hidden="true"/>
            </a>
          </div>
        </section>
      </main>
      <footer>Conduse · Gestão condominial<Link href="/login">Entrar na minha conta <ArrowRight size={16}/></Link></footer>
    </div>
  );
}
