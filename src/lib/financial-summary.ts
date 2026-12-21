type Report = {
  period_start: string;
  income_total: number | string;
  expense_total: number | string;
};

export function financialSummary(reports: Report[], today: string) {
  let cash = 0;
  let income = 0;
  let expenses = 0;
  const month = today.slice(0, 7);
  for (const report of reports) {
    if (report.period_start > today) continue;
    const received = Math.round(Number(report.income_total) * 100);
    const spent = Math.round(Number(report.expense_total) * 100);
    cash += received - spent;
    if (report.period_start.startsWith(month)) {
      income += received;
      expenses += spent;
    }
  }
  return { cash: cash / 100, income: income / 100, expenses: expenses / 100 };
}
