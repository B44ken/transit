'use client';

import { useEffect, useMemo, useState } from 'react';
import { groupVehicles, type VehiclesByRoute } from '@/lib/departures';
import type { Vehicle } from '@/lib/types';

const POLL_MS = 15_000;
// Public TTC feed; it allows cross-origin requests, so the browser polls it directly.
const FEED = 'https://webservices.umoiq.com/service/publicJSONFeed?command=vehicleLocations&a=ttc&t=0';

interface RawVehicle {
  id: string;
  routeTag?: string;
  lat: string;
  lon: string;
  heading?: string;
  secsSinceReport?: string;
}

export type FeedStatus = 'loading' | 'live' | 'offline';

export interface LiveVehicles {
  list: Vehicle[];
  /** Null while the feed is unavailable, so callers can tell "none" from "unknown". */
  byRoute: VehiclesByRoute | null;
  status: FeedStatus;
}

/** Polls live vehicle positions while the page is visible. */
export function useVehicles(): LiveVehicles {
  const [list, setList] = useState<Vehicle[]>([]);
  const [status, setStatus] = useState<FeedStatus>('loading');

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let alive = true;

    const poll = async () => {
      try {
        const res = await fetch(FEED, { signal: AbortSignal.timeout(6000) });
        const body = (await res.json()) as { vehicle?: RawVehicle | RawVehicle[] };
        const vehicles = [body.vehicle ?? []].flat().map(normalize).filter((v) => v !== null);
        if (!alive) return;
        setList(vehicles);
        setStatus(res.ok && vehicles.length ? 'live' : 'offline');
      } catch {
        if (alive) setStatus('offline');
      }
      if (alive && document.visibilityState === 'visible') timer = setTimeout(poll, POLL_MS);
    };

    const onVisibility = () => {
      clearTimeout(timer);
      if (document.visibilityState === 'visible') poll();
    };

    poll();
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      alive = false;
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  const byRoute = useMemo(() => (status === 'live' ? groupVehicles(list) : null), [list, status]);
  return { list, byRoute, status };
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
    lat,
    lon,
    heading: Number(raw.heading) || 0,
    ageSec: Number(raw.secsSinceReport) || 0,
  };
}
