import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";

// Node resolves the .ts file at runtime; the type-only check follows tsconfig's bundler resolution.
const load = createRequire(import.meta.url);
const { isReservableDay, isValidReservationDate } = load("../src/lib/reservation-date.ts") as typeof import("../src/lib/reservation-date");

test("rejects malformed and impossible calendar dates", () => {
  for (const invalid of ["", "2026-2-01", "2026-04-31", "2026-13-01", "2026-12-00", "0000-01-01", "2026-12-01T00:00:00Z"]) {
    assert.equal(isValidReservationDate(invalid), false, invalid);
  }
});

test("validates leap days in the Gregorian calendar", () => {
  assert.equal(isValidReservationDate("2024-02-29"), true);
  assert.equal(isValidReservationDate("2026-02-29"), false);
  assert.equal(isValidReservationDate("2000-02-29"), true);
  assert.equal(isValidReservationDate("2100-02-29"), false);
});

test("accepts today and future days, rejects past or invalid days", () => {
  const now = new Date("2026-12-02T15:00:00Z");
  assert.equal(isReservableDay("2026-12-02", now), true);
  assert.equal(isReservableDay("2026-12-03", now), true);
  assert.equal(isReservableDay("2026-12-01", now), false);
  assert.equal(isReservableDay("2026-12-32", now), false);
});

test("switches days at São Paulo midnight, not at UTC midnight", () => {
  assert.equal(isReservableDay("2026-12-01", new Date("2026-12-02T00:00:00Z")), true);
  assert.equal(isReservableDay("2026-12-01", new Date("2026-12-02T02:59:59Z")), true);
  assert.equal(isReservableDay("2026-12-01", new Date("2026-12-02T03:00:00Z")), false);
  assert.equal(isReservableDay("2026-12-02", new Date("2026-12-02T03:00:00Z")), true);
});
