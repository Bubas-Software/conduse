import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const load = createRequire(import.meta.url);
const { occupiedSlotsWithoutDetails, reservationDetailsForViewer } = load("../src/lib/reservation-occupancy.ts") as typeof import("../src/lib/reservation-occupancy");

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

test("só devolve os detalhes do autor ao morador, sem perder ocupações de terceiros", () => {
  const otherSlot = { ...slot, reservable_space_id: "quadra" };
  const own = { ...slot, id: "reserva-propria", title: "Motivo do autor", condominium_id: "condo-a", created_by: "morador-a" };
  const other = { ...otherSlot, id: "reserva-terceiro", title: "Motivo de outro morador", condominium_id: "condo-a", created_by: "morador-b" };
  const details = reservationDetailsForViewer([own, other], { condominiumId: "condo-a", userId: "morador-a", isAdmin: false });
  assert.deepEqual(details, [own]);
  assert.deepEqual(occupiedSlotsWithoutDetails([slot, otherSlot], details), [otherSlot]);
});

test("a administração vê os detalhes do próprio condomínio sem duplicá-los na agenda", () => {
  const ownCondominium = { ...slot, id: "reserva-a", title: "Motivo A", condominium_id: "condo-a", created_by: "morador-a" };
  const otherCondominium = { ...slot, id: "reserva-b", title: "Motivo B", condominium_id: "condo-b", created_by: "morador-a" };
  assert.deepEqual(reservationDetailsForViewer([ownCondominium, otherCondominium], {
    condominiumId: "condo-a", userId: "morador-a", isAdmin: false,
  }), [ownCondominium]);
  const details = reservationDetailsForViewer([ownCondominium, otherCondominium], {
    condominiumId: "condo-a", userId: "admin-a", isAdmin: true,
  });
  assert.deepEqual(details, [ownCondominium]);
  assert.deepEqual(occupiedSlotsWithoutDetails([slot], details), []);
});

test("projeta a ocupação em data e espaço, descartando campos que não devem chegar ao calendário", () => {
  const fixture = { ...slot, id: "reserva", title: "Motivo de outro morador", created_by: "morador-b", owner_name: "Nome de teste", unit_label: "42" };
  assert.deepEqual(occupiedSlotsWithoutDetails([fixture], []), [slot]);
});
