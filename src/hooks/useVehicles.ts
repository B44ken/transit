'use client';

import { useEffect, useMemo, useState } from 'react';
import { groupVehicles, type VehiclesByRoute } from '@/lib/departures';
import type { Vehicle } from '@/lib/types';

const POLL_MS = 15_000;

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
        // Served by functions/api/vehicles.ts.
        const res = await fetch('/api/vehicles');
        const { vehicles = [] } = (await res.json()) as { vehicles?: Vehicle[] };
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

