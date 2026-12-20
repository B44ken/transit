import type { LngLat } from './types';
import { distance, toXY } from './geo';

// Destinations are learned, not configured: every time you keep a destination
// for a while it's recorded as a visit, and places are ranked by how often
// you go there, how recently, and at what time of day.

export interface Place {
  id: string;
  name: string;
  at: LngLat;
  /** Visit timestamps (ms), newest last. */
  visits: number[];
}

const MERGE_M = 150;
const MAX_VISITS = 40;
const MAX_PLACES = 30;
const DAY_MS = 86_400_000;

/** Returns a new list with a visit recorded at `at`. */
export function recordVisit(places: Place[], at: LngLat, name: string, now = Date.now()): Place[] {
  const existing = places.find((p) => distance(toXY(p.at), toXY(at)) <= MERGE_M);
  if (existing) {
    return places.map((p) =>
      p === existing ? { ...p, visits: [...p.visits, now].slice(-MAX_VISITS) } : p,
    );
  }
  const created: Place = { id: `${now.toString(36)}-${places.length}`, name, at, visits: [now] };
  // Drop the least useful place when the list is full.
  const kept = places.length >= MAX_PLACES ? rankPlaces(places, now, MAX_PLACES - 1) : places;
  return [...kept, created];
}

/** The places you're most likely heading to now, best first. */
export function rankPlaces(places: Place[], now = Date.now(), limit = 3, awayFrom?: LngLat): Place[] {
  const hour = new Date(now).getHours();
  return places
    .filter((p) => !awayFrom || distance(toXY(p.at), toXY(awayFrom)) > 300)
    .map((p) => ({ p, score: score(p, now, hour) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((s) => s.p);
}

function score(place: Place, now: number, hour: number): number {
  let total = 0;
  for (const t of place.visits) {
    const recency = Math.exp(-(now - t) / (30 * DAY_MS));
    const dh = Math.abs(new Date(t).getHours() - hour);
    const hourGap = Math.min(dh, 24 - dh);
    const sameTimeOfDay = Math.exp(-(hourGap * hourGap) / 8);
    total += recency * (0.3 + sameTimeOfDay);
  }
  return total;
}

// ── persistence ──────────────────────────────────────────────────────────

const STORAGE_KEY = 'transit.places.v1';

export function loadPlaces(): Place[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Place[]) : [];
  } catch {
    return [];
  }
}

export function savePlaces(places: Place[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(places));
  } catch {
    // storage full or unavailable — learning is best-effort
  }
}
