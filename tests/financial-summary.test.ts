import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";

const load = createRequire(import.meta.url);
const { financialSummary } = load("../src/lib/financial-summary.ts") as typeof import("../src/lib/financial-summary");
const { formatDate, localDateTimeInput } = load("../src/lib/utils.ts") as typeof import("../src/lib/utils");

test("cash includes past reports while monthly totals use the period start", () => {
  const reports = [
    { period_start: "2026-10-01", income_total: 47000, expense_total: 38000 },
    { period_start: "2026-11-01", income_total: 48000, expense_total: 36500 },
    { period_start: "2026-12-17", income_total: 0, expense_total: 1500 },
    { period_start: "2026-12-22", income_total: 500, expense_total: 0 },
  ];
  assert.deepEqual(financialSummary(reports, "2026-12-21"), { cash: 19000, income: 0, expenses: 1500 });
  assert.deepEqual(financialSummary(reports, "2027-01-01"), { cash: 19500, income: 0, expenses: 0 });
});

test("sums cents and allows a negative balance", () => {
  const reports = Array.from({ length: 30 }, () => ({
    period_start: "2026-12-01", income_total: "0.10", expense_total: "0.12",
  }));
  assert.deepEqual(financialSummary(reports, "2026-12-01"), { cash: -0.6, income: 3, expenses: 3.6 });
});

test("period dates retain their day while timestamps follow São Paulo", () => {
  assert.equal(formatDate("2026-11-01", { day: "numeric" }), "1");
  assert.equal(localDateTimeInput("2026-11-01T02:59:00Z"), "2026-10-31T23:59");
  assert.equal(formatDate("2026-11-01T02:59:00Z", { day: "numeric" }), "31");
});
