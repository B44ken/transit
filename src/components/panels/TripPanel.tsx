'use client';

import { clockIn, formatDistance, leaveLabel } from '@/lib/format';
import type { Network } from '@/lib/network';
import { tripTiming, type TripTiming } from '@/lib/planner/timing';
import type { Leg } from '@/lib/planner/types';
import type { LiveVehicles } from '@/hooks/useVehicles';
import type { TripsState } from '@/hooks/useTrips';
import { RouteBadge } from '../RouteBadge';
import { WalkIcon } from '../icons';
import { TripChips } from './TripChips';
import styles from './panels.module.css';

interface Props {
  network: Network;
  state: TripsState;
  vehicles: LiveVehicles;
  selected: number;
  onSelect: (index: number) => void;
}

/** One answer up front: when to leave and how. Alternatives below. */
export function TripPanel({ network, state, vehicles, selected, onSelect }: Props) {
  if (state.status === 'idle' || state.status === 'loading') {
    return <p className={styles.empty}>Finding the best way…</p>;
  }
  if (state.status === 'error' || state.trips.length === 0) {
    return <p className={styles.empty}>No route found. Try moving a pin closer to a line.</p>;
  }

  const trip = state.trips[selected] ?? state.trips[0];
  const timing = tripTiming(network, trip, vehicles.byRoute);

  return (
    <>
      <div className={styles.answer}>
        <div className={styles.answerTop}>
          <span className={styles.leave}>{answerHeadline(timing)}</span>
          <span className={styles.duration}>
            {Math.round(timing.arriveMin)}
            <small>min</small>
          </span>
        </div>
        <div className={styles.answerBottom}>
          <TripChips network={network} trip={trip} />
          <span className={styles.rowDetail}>
            arrive {clockIn(timing.arriveMin)}
            {timing.kind === 'estimate' && ' · estimated'}
          </span>
        </div>
      </div>

      <ol className={styles.steps}>
        {trip.legs.map((leg, i) => (
          <Step key={i} network={network} leg={leg} next={trip.legs[i + 1]} />
        ))}
      </ol>

      {state.trips.length > 1 && (
        <>
          <h3 className={styles.sectionTitle}>Other ways</h3>
          <ul className={styles.list}>
            {state.trips.map((other, i) =>
              i === selected ? null : (
                <li key={i}>
                  <button className={`${styles.row} ${styles.rowButton}`} onClick={() => onSelect(i)}>
                    <div className={styles.rowMain}>
                      <TripChips network={network} trip={other} />
                    </div>
                    <span className={styles.timeNext}>{Math.round(other.minutes)}</span>
                    <span className={styles.timeUnit}>min</span>
                  </button>
                </li>
              ),
            )}
          </ul>
        </>
      )}
    </>
  );
}

function answerHeadline(timing: TripTiming): string {
  switch (timing.kind) {
    case 'walk':
      return 'Walk there';
    case 'live':
      return leaveLabel(timing.leaveInMin);
    case 'estimate':
      return 'Leave now';
  }
}

function Step({ network, leg, next }: { network: Network; leg: Leg; next?: Leg }) {
  if (leg.kind === 'walk') {
    const to = next?.kind === 'ride' ? next.boardAt : null;
    return (
      <li className={styles.step}>
        <span className={styles.stepIcon}>
          <WalkIcon />
        </span>
        <div className={styles.rowMain}>
          <div className={styles.rowTitle}>Walk {to ? `to ${to}` : 'to destination'}</div>
          <div className={styles.rowDetail}>
            {formatDistance(leg.meters)} · {Math.max(1, Math.round(leg.minutes))} min
          </div>
        </div>
      </li>
    );
  }

  const route = network.routeById.get(leg.routeId)!;
  return (
    <li className={styles.step}>
      <span className={styles.stepIcon}>
        <RouteBadge route={route} size="sm" />
      </span>
      <div className={styles.rowMain}>
        <div className={styles.rowTitle}>{leg.towards ? `Towards ${leg.towards}` : route.name}</div>
        <div className={styles.rowDetail}>
          {leg.boardAt ?? 'Board'} → {leg.alightAt ?? 'get off'} · {Math.max(1, Math.round(leg.minutes))} min
        </div>
      </div>
    </li>
  );
}
