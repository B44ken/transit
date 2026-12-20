'use client';

import { useCallback, useEffect, useState } from 'react';
import { loadPlaces, recordVisit, savePlaces, type Place } from '@/lib/places';
import type { LngLat } from '@/lib/types';

/** Learned destinations, persisted in localStorage. */
export function usePlaces() {
  const [places, setPlaces] = useState<Place[]>([]);

  useEffect(() => setPlaces(loadPlaces()), []);

  const record = useCallback((at: LngLat, name: string) => {
    setPlaces((current) => {
      const next = recordVisit(current, at, name);
      savePlaces(next);
      return next;
    });
  }, []);

  return { places, record };
}
