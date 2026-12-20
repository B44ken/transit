'use client';

import { useEffect, useState } from 'react';
import { isNightTime } from '@/lib/modes';
import { requestPlan } from '@/lib/planner/client';
import type { Trip } from '@/lib/planner/types';
import type { LngLat } from '@/lib/types';

export type TripsState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'ready'; trips: Trip[] }
  | { status: 'error' };

/** Trips from `from` to `to`, planned in a worker. Idle when `to` is null. */
export function useTrips(from: LngLat, to: LngLat | null): TripsState {
  const [state, setState] = useState<TripsState>({ status: 'idle' });
  const key = to ? [...from, ...to].join(',') : '';

  useEffect(() => {
    if (!to) {
      setState({ status: 'idle' });
      return;
    }
    let alive = true;
    setState((s) => (s.status === 'ready' ? s : { status: 'loading' })); // keep old trips while replanning
    requestPlan(from, to, isNightTime()).then(
      (trips) => alive && setState({ status: 'ready', trips }),
      () => alive && setState({ status: 'error' }),
    );
    return () => {
      alive = false;
    };
    // `key` captures from/to by value; the arrays themselves change identity often.
  }, [key]);

  return state;
}
