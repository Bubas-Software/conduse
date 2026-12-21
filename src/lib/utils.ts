export function formatDate(value: string | Date, options?: Intl.DateTimeFormatOptions) {
  const granular = options && ["weekday", "era", "year", "month", "day"].some((key) => key in options);
  // A calendar date has no time zone. Keep its day when formatting it in Brazil.
  const dateOnly = typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);
  return new Intl.DateTimeFormat("pt-BR", { dateStyle: granular ? undefined : "medium", timeZone: dateOnly ? "UTC" : "America/Sao_Paulo", ...options }).format(new Date(value));
}

export function formatTime(value: string | Date) {
  return new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" }).format(new Date(value));
}

export function formatCurrency(value: number | string | null | undefined) {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(Number(value ?? 0));
}

export function initials(name: string) {
  return name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toLocaleUpperCase("pt-BR") ?? "").join("");
}

export function monthKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

export function localMonthRange(month: string) {
  const match = /^(\d{4})-(\d{2})$/.exec(month);
  const year = match ? Number(match[1]) : new Date().getFullYear();
  const monthNumber = match ? Number(match[2]) - 1 : new Date().getMonth();
  const date = new Date(Date.UTC(year, Math.min(Math.max(monthNumber, 0), 11), 1));
  return {
    start: new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1, 3)).toISOString(),
    end: new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1, 3)).toISOString(),
    date,
  };
}

export function monthGridStart(date: Date) {
  const first = new Date(date.getUTCFullYear(), date.getUTCMonth(), 1);
  const weekday = (first.getDay() + 6) % 7;
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1 - weekday));
}

export function offsetMonth(month: string, offset: number) {
  const match = /^(\d{4})-(\d{2})$/.exec(month);
  const year = match ? Number(match[1]) : new Date().getFullYear();
  const monthNumber = match ? Number(match[2]) - 1 : new Date().getMonth();
  const next = new Date(Date.UTC(year, monthNumber + offset, 1));
  return `${next.getUTCFullYear()}-${String(next.getUTCMonth() + 1).padStart(2, "0")}`;
}

export function monthLabel(date: Date) {
  return new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" }).format(date);
}

export function dateInputValue(value?: string | null) {
  return value?.slice(0, 10) ?? "";
}

export function localDateTimeInput(value: string) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(new Date(value));
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? "00";
  return `${part("year")}-${part("month")}-${part("day")}T${part("hour")}:${part("minute")}`;
}

export function parseSaoPauloDateTime(value: string) {
  return new Date(`${value}:00-03:00`).toISOString();
}

export function isValidSaoPauloDateTime(value: string) {
  const date = new Date(`${value}:00-03:00`);
  return Number.isFinite(date.getTime()) && localDateTimeInput(date.toISOString()) === value;
}

export function safeRedirectPath(value: string | null, fallback = "/acesso-pendente") {
  if (!value?.startsWith("/") || value.startsWith("//")) return fallback;
  return value;
}

export function slugify(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 70);
}
