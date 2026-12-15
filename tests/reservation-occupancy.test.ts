import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const load = createRequire(import.meta.url);
const { occupiedSlotsWithoutDetails } = load("../src/lib/reservation-occupancy.ts") as typeof import("../src/lib/reservation-occupancy");

const day = "2026-12-16";
const slot = { reserved_on: day, reservable_space_id: "salao" };

test("mantém a ocupação se os detalhes não estão disponíveis ao morador", () => {
  assert.deepEqual(occupiedSlotsWithoutDetails([slot], []), [slot]);
});

test("não duplica uma reserva visível ao dono ou à administração", () => {
  assert.deepEqual(occupiedSlotsWithoutDetails([slot], [slot]), []);
});

test("só elimina o mesmo espaço no mesmo dia e ignora ocorrências duplicadas", () => {
  const differentSpace = { ...slot, reservable_space_id: "quadra" };
  const differentDay = { ...slot, reserved_on: "2026-12-17" };
  assert.deepEqual(occupiedSlotsWithoutDetails([slot, differentSpace, differentDay, differentSpace], [slot]), [differentSpace, differentDay]);
});
