import type { LngLat } from './types';
import { stationLabel, type Network } from './network';
import type { Place } from './places';

export interface SearchResult {
  name: string;
  kind: 'place' | 'station' | 'stop' | 'address';
  at: LngLat;
  /** Street and neighbourhood, for addresses and named places. */
  detail?: string;
}

interface PhotonFeature {
  geometry: { coordinates: LngLat };
  properties: { name?: string; housenumber?: string; street?: string; locality?: string; district?: string; city?: string };
}

// Photon (OSM geocoder made for search-as-you-type), limited to Toronto and biased downtown.
const PHOTON = 'https://photon.komoot.io/api/';
const TORONTO_BBOX = '-79.7,43.55,-79.05,43.9';

/** Addresses, businesses and landmarks matching `query`, from OpenStreetMap. */
export async function geocode(query: string, signal: AbortSignal, limit = 8): Promise<SearchResult[]> {
  const params = new URLSearchParams({
    q: query,
    bbox: TORONTO_BBOX,
    lat: '43.6532',
    lon: '-79.3832',
    limit: String(limit),
    lang: 'en',
  });
  const res = await fetch(`${PHOTON}?${params}`, { signal });
  if (!res.ok) throw new Error(`Geocoder returned ${res.status}`);
  const body = (await res.json()) as { features: PhotonFeature[] };
  return body.features.map(({ geometry, properties: p }) => {
    const street = [p.housenumber, p.street].filter(Boolean).join(' ');
    const area = p.locality ?? p.district ?? p.city;
    const name = p.name ?? street;
    return {
      name,
      kind: 'address',
      at: geometry.coordinates,
      detail: [name === street ? '' : street, area].filter(Boolean).join(', '),
    };
  });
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
    const name = stationLabel(s);
    const detail = s.line === 'GO' ? 'GO station' : undefined;
    if (matches(name)) add({ name, kind: 'station', at: [s.lon, s.lat], ...(detail && { detail }) });
  }
  for (const s of net.stops) if (matches(s.name)) add({ name: s.name, kind: 'stop', at: [s.lon, s.lat] });

  return results;
}
