// Enable explicitly on a dedicated pilot. This is intentionally server-side.
export function reservationsOnlyPilot() {
  return process.env.CONDUSE_PILOT_SCOPE === "reservations";
}
