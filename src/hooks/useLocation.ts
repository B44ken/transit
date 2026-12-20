'use client';

import { useEffect, useState } from 'react';
import type { LngLat } from '@/lib/types';

/** Used when location is unavailable or outside the TTC area. */
export const FALLBACK_LOCATION: LngLat = [-79.3806, 43.6453]; // Union Station

export type LocationStatus = 'locating' | 'located' | 'denied' | 'outside';

const inToronto = ([lon, lat]: LngLat) => lat > 43.58 && lat < 43.86 && lon > -79.65 && lon < -79.11;

/** Watches the device's position. Falls back to downtown Toronto. */
export function useLocation(): { position: LngLat; status: LocationStatus } {
  const [position, setPosition] = useState<LngLat>(FALLBACK_LOCATION);
  const [status, setStatus] = useState<LocationStatus>('locating');

  useEffect(() => {
    if (!('geolocation' in navigator)) {
      setStatus('denied');
      return;
    }
    const id = navigator.geolocation.watchPosition(
      ({ coords }) => {
        const here: LngLat = [coords.longitude, coords.latitude];
        if (inToronto(here)) {
          setPosition(here);
          setStatus('located');
        } else {
          setStatus('outside');
        }
      },
      () => setStatus('denied'),
      { enableHighAccuracy: true, maximumAge: 10_000 },
    );
    return () => navigator.geolocation.clearWatch(id);
  }, []);

  return { position, status };
}
