'use client';

import { leaveLabel } from '@/lib/format';
import type { Network } from '@/lib/network';
import type { Place } from '@/lib/places';
import { tripTiming } from '@/lib/planner/timing';
import type { LngLat } from '@/lib/types';
import type { LiveVehicles } from '@/hooks/useVehicles';
import { useTrips } from '@/hooks/useTrips';
import { TripChips } from './TripChips';
import styles from './panels.module.css';

interface Props {
  network: Network;
  origin: LngLat;
  place: Place;
  vehicles: LiveVehicles;
  onPick: () => void;
}

/** A learned place with its best trip, readable without a tap. */
export function PlaceRow({ network, origin, place, vehicles, onPick }: Props) {
  const state = useTrips(origin, place.at);
  const trip = state.status === 'ready' ? state.trips[0] : undefined;
  const timing = trip && tripTiming(network, trip, vehicles.byRoute);

  return (
    <li>
      <button className={`${styles.row} ${styles.rowButton}`} onClick={onPick}>
        <div className={styles.rowMain}>
          <div className={styles.rowTitle}>{place.name}</div>
          <div className={styles.rowDetail}>
            {trip ? <TripChips network={network} trip={trip} size="sm" /> : 'Planning…'}
          </div>
        </div>
        {timing && (
          <div className={styles.placeTiming}>
            <span className={styles.timeNext}>{Math.round(timing.arriveMin)}</span>
            <span className={styles.timeUnit}>min</span>
            {timing.kind === 'live' && (
              <div className={styles.rowDetail}>{leaveLabel(timing.leaveInMin)}</div>
            )}
          </div>
        )}
      </button>
    </li>
  );
}
