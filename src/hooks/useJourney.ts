'use client';

import { useCallback, useEffect, useState } from 'react';
import { distance, toXY } from '@/lib/geo';
import type { LngLat } from '@/lib/types';

const LEARN_AFTER_MS = 20_000; // keeping a destination this long counts as a visit
const ARRIVED_M = 75;
const STALE_AFTER_MS = 30 * 60_000;

/**
 * Start (A) and destination (B).
 * • A is your location unless you drag it somewhere else.
 * • B is set by a tap, a place or search, and cleared by hand, on arrival,
 *   or when you come back to the app after a while.
 */
export function useJourney(myPosition: LngLat, onVisit: (at: LngLat) => void) {
  const [pinnedOrigin, setPinnedOrigin] = useState<LngLat | null>(null);
  const [destination, setDestination] = useState<LngLat | null>(null);
  const origin = pinnedOrigin ?? myPosition;

  const clearDestination = useCallback(() => setDestination(null), []);
  const resetOrigin = useCallback(() => setPinnedOrigin(null), []);

  const swap = useCallback(() => {
    if (!destination) return;
    setPinnedOrigin(destination);
    setDestination(origin);
  }, [origin, destination]);

  // Learn destinations you actually keep.
  useEffect(() => {
    if (!destination) return;
    const timer = setTimeout(() => onVisit(destination), LEARN_AFTER_MS);
    return () => clearTimeout(timer);
  }, [destination, onVisit]);

  // Arrived: you're following your own location and came within reach of B.
  // Only counts after you've been away from it, so a B set close by stays put.
  const [awayFromDestination, setAwayFromDestination] = useState(false);
  useEffect(() => setAwayFromDestination(false), [destination]);
  useEffect(() => {
    if (pinnedOrigin || !destination) return;
    const metres = distance(toXY(myPosition), toXY(destination));
    if (metres > ARRIVED_M * 2) setAwayFromDestination(true);
    else if (metres < ARRIVED_M && awayFromDestination) setDestination(null);
  }, [myPosition, pinnedOrigin, destination, awayFromDestination]);

  // Coming back after a while starts fresh.
  useEffect(() => {
    let hiddenAt = 0;
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        hiddenAt = Date.now();
      } else if (hiddenAt && Date.now() - hiddenAt > STALE_AFTER_MS) {
        setDestination(null);
        setPinnedOrigin(null);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  return {
    origin,
    originIsMe: pinnedOrigin === null,
    destination,
    setDestination,
    moveOrigin: setPinnedOrigin,
    resetOrigin,
    clearDestination,
    swap,
  };
}
