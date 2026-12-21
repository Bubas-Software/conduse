import { ArrowDownLeft, ArrowUpRight, Wallet } from "lucide-react";
import { financialSummary } from "@/lib/financial-summary";
import type { TenantContext } from "@/lib/types";
import { formatCurrency, formatDate, localDateTimeInput } from "@/lib/utils";

export async function FinancialSummary({ supabase, condominium }: Pick<TenantContext, "supabase" | "condominium">) {
  const today = localDateTimeInput(new Date().toISOString()).slice(0, 10);
  const reports = [];
  const batchSize = 500;
  do {
    const { data, error, count } = await supabase.from("financial_reports")
      .select("period_start,income_total,expense_total", { count: "exact" })
      .eq("condominium_id", condominium.id).lte("period_start", today)
      .order("id").range(reports.length, reports.length + batchSize - 1);
    if (error || count === null || (!data.length && reports.length < count)) {
      return <p className="form-status" data-kind="error" role="alert">Não foi possível carregar o resumo financeiro.</p>;
    }
    reports.push(...data);
    if (reports.length >= count) break;
  } while (true);

  const totals = financialSummary(reports, today);
  const month = formatDate(today, { month: "long", year: "numeric" });
  const cards = [
    { label: "Saldo em caixa", value: totals.cash, icon: Wallet, note: "Estimativa acumulada", tone: "cash" },
    { label: "Receitas do mês", value: totals.income, icon: ArrowDownLeft, note: month, tone: "income" },
    { label: "Despesas do mês", value: totals.expenses, icon: ArrowUpRight, note: month, tone: "expenses" },
  ];
  return (
    <section className="financial-summary" aria-label="Resumo financeiro">
      <div className="stat-grid">
        {cards.map(({ label, value, icon: Icon, note, tone }) => (
          <div className="stat-card" key={tone} data-tone={tone}>
            <div className="stat-head">{label}<span className="stat-icon"><Icon size={18} aria-hidden="true" /></span></div>
            <strong className="stat-value">{reports.length ? formatCurrency(value) : "—"}</strong>
            <span className="stat-foot">{note}</span>
          </div>
        ))}
      </div>
      <p className="form-hint">{reports.length
        ? "O caixa soma receitas e desconta despesas desde o primeiro demonstrativo, sem saldo inicial. Cada demonstrativo entra no mês de início do período."
        : "Ainda não há demonstrativos com período iniciado."}</p>
    </section>
  );
}
