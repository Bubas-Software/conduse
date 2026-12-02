import type { ContentKind } from "@/lib/types";

export const CONTENT_MODULES: Record<ContentKind, {
  table: string;
  parentType: string;
  title: string;
  eyebrow: string;
  description: string;
  orderColumn: string;
}> = {
  contas: {
    table: "financial_reports", parentType: "financial_report", title: "Prestação de contas",
    eyebrow: "Transparência financeira", description: "Demonstrativos publicados pela administração do condomínio.", orderColumn: "period_start",
  },
  comunicados: {
    table: "announcements", parentType: "announcement", title: "Comunicados",
    eyebrow: "Fique por dentro", description: "Avisos e atualizações importantes do condomínio.", orderColumn: "created_at",
  },
  atas: {
    table: "meeting_minutes", parentType: "meeting_minutes", title: "Atas de reuniões",
    eyebrow: "Decisões compartilhadas", description: "Registros das reuniões e assembleias do condomínio.", orderColumn: "meeting_date",
  },
  votacoes: {
    table: "vote_history", parentType: "vote_history", title: "Histórico de votações",
    eyebrow: "Decisões do condomínio", description: "Resultados registrados pela administração.", orderColumn: "vote_date",
  },
  documentos: {
    table: "documents", parentType: "document", title: "Documentos",
    eyebrow: "Arquivos do condomínio", description: "Materiais públicos para moradores e arquivos restritos à administração.", orderColumn: "created_at",
  },
};

export function isContentKind(value: string): value is ContentKind {
  return value in CONTENT_MODULES;
}
