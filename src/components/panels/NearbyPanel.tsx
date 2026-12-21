'use client';

import { useMemo } from 'react';
import { toXY } from '@/lib/geo';
import { nearbyDepartures, type Arrival, type Departure } from '@/lib/departures';
import { formatDistance, formatMinutes } from '@/lib/format';
import { isNightTime } from '@/lib/modes';
import type { Network } from '@/lib/network';
import type { Place } from '@/lib/places';
import type { LngLat } from '@/lib/types';
import type { LiveVehicles } from '@/hooks/useVehicles';
import { RouteBadge } from '../RouteBadge';
import { PlaceRow } from './PlaceRow';
import styles from './panels.module.css';

interface Props {
  network: Network;
  at: LngLat;
  vehicles: LiveVehicles;
  places: Place[];
  onPickPlace: (place: Place) => void;
}

/** The idle state: where you might go, and what's leaving near you. */
export function NearbyPanel({ network, at, vehicles, places, onPickPlace }: Props) {
  const departures = useMemo(
    () => nearbyDepartures(network, toXY(at), vehicles.byRoute, { night: isNightTime() }),
    [network, at, vehicles.byRoute],
  );

  return (
    <>
      {places.length > 0 && (
        <ul className={styles.list} aria-label="Your places">
          {places.map((place) => (
            <PlaceRow
              key={place.id}
              network={network}
              origin={at}
              place={place}
              vehicles={vehicles}
              onPick={() => onPickPlace(place)}
            />
          ))}
        </ul>
      )}

      <h3 className={styles.sectionTitle}>Leaving nearby</h3>
      {departures.length === 0 ? (
        <p className={styles.empty}>Nothing running within a 5-minute walk.</p>
      ) : (
        <ul className={styles.list}>
          {departures.map((d) => (
            <DepartureRow key={`${d.route.id}-${d.towards}`} departure={d} />
          ))}
        </ul>
      )}
    </>
  );
}

function DepartureRow({ departure: d }: { departure: Departure }) {
  return (
    <li className={styles.row}>
      <RouteBadge route={d.route} />
      <div className={styles.rowMain}>
        <div className={styles.rowTitle}>{d.towards}</div>
        <div className={styles.rowDetail}>
          {d.stopName ?? 'Nearby'} · {formatDistance(d.walkMeters)}
        </div>
      </div>
      <ArrivalTimes arrival={d.arrival} />
    </li>
  );
}

function ArrivalTimes({ arrival }: { arrival: Arrival }) {
  switch (arrival.kind) {
    case 'live': {
      const [next, after] = arrival.minutes;
      return (
        <div className={styles.times}>
          <span className={styles.timeNext}>{formatMinutes(next)}</span>
          {after != null && <span className={styles.timeAfter}>{formatMinutes(after)}</span>}
          {next >= 1 && <span className={styles.timeUnit}>min</span>}
        </div>
      );
    }
    case 'frequent':
      return <div className={styles.timeNote}>Every few min</div>;
    case 'every':
      return <div className={styles.timeNote}>About every {arrival.minutes} min</div>;
    case 'unknown':
      return <div className={styles.timeNote}>No live times</div>;
  }
}
