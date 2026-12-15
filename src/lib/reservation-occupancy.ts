export type OccupiedSlot = { reserved_on: string; reservable_space_id: string };

export function reservationSlotKey(slot: OccupiedSlot) {
  return `${slot.reserved_on}:${slot.reservable_space_id}`;
}

// Only the table's RLS-protected detail rows may replace a generic slot.
export function occupiedSlotsWithoutDetails(occupancy: OccupiedSlot[], details: OccupiedSlot[]) {
  const known = new Set(details.map(reservationSlotKey));
  return occupancy.filter((slot) => {
    const key = reservationSlotKey(slot);
    if (known.has(key)) return false;
    known.add(key);
    return true;
  });
}
