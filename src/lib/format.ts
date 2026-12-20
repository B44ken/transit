export function formatMinutes(min: number): string {
  return min < 1 ? 'now' : `${Math.round(min)}`;
}

export function formatDistance(m: number): string {
  return m < 950 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(1)} km`;
}

/** Wall-clock time `min` minutes from now, e.g. "14:32". */
export function clockIn(min: number, now = new Date()): string {
  return new Date(now.getTime() + min * 60_000).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

/** "Leave now" / "Leave in 4 min". */
export function leaveLabel(min: number): string {
  return min < 1 ? 'Leave now' : `Leave in ${Math.round(min)} min`;
}
