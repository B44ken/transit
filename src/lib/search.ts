import type { LngLat } from './types';
import type { Network } from './network';
import type { Place } from './places';

export interface SearchResult {
  name: string;
  kind: 'place' | 'station' | 'stop';
  at: LngLat;
}

/**
 * Destinations matching every word of `query`: your places first, then subway
 * stations, then stops (whose names are intersections, e.g. "King St at Bay St").
 */
export function searchDestinations(net: Network, places: Place[], query: string, limit = 12): SearchResult[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const matches = (name: string) => {
    const lower = name.toLowerCase();
    return words.every((w) => lower.includes(w));
  };

  const results: SearchResult[] = [];
  const seen = new Set<string>();
  const add = (r: SearchResult) => {
    const key = r.name.toLowerCase();
    if (seen.has(key) || results.length >= limit) return;
    seen.add(key);
    results.push(r);
  };

  for (const p of places) if (matches(p.name)) add({ name: p.name, kind: 'place', at: p.at });
  for (const s of net.stations) {
    const name = `${s.name} Station`;
    if (matches(name)) add({ name, kind: 'station', at: [s.lon, s.lat] });
  }
  for (const s of net.stops) if (matches(s.name)) add({ name: s.name, kind: 'stop', at: [s.lon, s.lat] });

  return results;
}
