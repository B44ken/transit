import type { Vehicle } from '../../src/lib/types';

// Live TTC vehicle positions, as a Cloudflare Pages Function. The upstream feed
// is ~120 KB and uncompressed; this returns only what the app uses, compressed,
// and caches it at the edge for 10 s so every visitor shares one upstream fetch.

const FEED = 'https://webservices.umoiq.com/service/publicJSONFeed?command=vehicleLocations&a=ttc&t=0';
const CACHE_SECONDS = 10;

interface RawVehicle {
  id: string;
  routeTag?: string;
  lat: string;
  lon: string;
  heading?: string;
  secsSinceReport?: string;
}

interface Context {
  request: Request;
  waitUntil(promise: Promise<unknown>): void;
}

export async function onRequestGet({ request, waitUntil }: Context): Promise<Response> {
  const cache = await caches.open('vehicles');
  const key = new Request(new URL('/api/vehicles', request.url));
  const hit = await cache.match(key);
  if (hit) return hit;

  const upstream = await fetch(FEED, { signal: AbortSignal.timeout(6000) });
  if (!upstream.ok) return Response.json({ error: `Feed returned ${upstream.status}` }, { status: 502 });
  const body = (await upstream.json()) as { vehicle?: RawVehicle | RawVehicle[] };
  const vehicles = [body.vehicle ?? []].flat().map(normalize).filter((v) => v !== null);

  const response = Response.json(
    { vehicles },
    { headers: { 'Cache-Control': `public, max-age=${CACHE_SECONDS}` } },
  );
  waitUntil(cache.put(key, response.clone()));
  return response;
}

function normalize(raw: RawVehicle): Vehicle | null {
  // "504A" → "504"
  const routeId = raw.routeTag?.match(/^\d+/)?.[0];
  const lat = Number(raw.lat);
  const lon = Number(raw.lon);
  if (!routeId || !Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  // Drop vehicles reporting from outside Toronto (garage glitches, 0,0).
  if (lat < 43.55 || lat > 43.9 || lon < -79.7 || lon > -79.05) return null;
  return {
    id: raw.id,
    routeId,
    lat: Math.round(lat * 1e5) / 1e5,
    lon: Math.round(lon * 1e5) / 1e5,
    heading: Number(raw.heading) || 0,
    ageSec: Number(raw.secsSinceReport) || 0,
  };
}
