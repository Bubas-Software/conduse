export type OccupiedSlot = { reserved_on: string; reservable_space_id: string };

type ReservationDetail = OccupiedSlot & { condominium_id: string; created_by: string };
type ReservationViewer = { condominiumId: string; userId: string; isAdmin: boolean };

export function reservationSlotKey(slot: OccupiedSlot) {
  return `${slot.reserved_on}:${slot.reservable_space_id}`;
}

// Defense in depth: only these rows may be used to load and serialize details.
export function reservationDetailsForViewer<T extends ReservationDetail>(details: readonly T[], viewer: ReservationViewer): T[] {
  return details.filter((row) =>
    row.condominium_id === viewer.condominiumId && (viewer.isAdmin || row.created_by === viewer.userId),
  );
}

export function occupiedSlotsWithoutDetails(occupancy: readonly OccupiedSlot[], details: readonly OccupiedSlot[]): OccupiedSlot[] {
  const known = new Set(details.map(reservationSlotKey));
  const slots: OccupiedSlot[] = [];
  for (const { reserved_on, reservable_space_id } of occupancy) {
    const slot = { reserved_on, reservable_space_id };
    const key = reservationSlotKey(slot);
    if (known.has(key)) continue;
    known.add(key);
    slots.push(slot);
  }
  return slots;
}
