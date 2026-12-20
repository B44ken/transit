import { Fragment } from 'react';
import type { Network } from '@/lib/network';
import type { Trip } from '@/lib/planner/types';
import { RouteBadge } from '../RouteBadge';
import { WalkIcon } from '../icons';
import styles from './panels.module.css';

const SHOW_WALK_MIN = 2; // short walks are implied, not worth a chip

/** A trip at a glance: walk 4 → 504 → Line 1. */
export function TripChips({ network, trip, size = 'md' }: { network: Network; trip: Trip; size?: 'sm' | 'md' }) {
  const legs = trip.legs.filter((l) => l.kind === 'ride' || l.minutes >= SHOW_WALK_MIN || trip.legs.length === 1);
  return (
    <span className={styles.chips}>
      {legs.map((leg, i) => (
        <Fragment key={i}>
          {i > 0 && <span className={styles.chipArrow}>›</span>}
          {leg.kind === 'ride' ? (
            <RouteBadge route={network.routeById.get(leg.routeId)!} size={size} />
          ) : (
            <span className={styles.walkChip}>
              <WalkIcon />
              {Math.round(leg.minutes)}
            </span>
          )}
        </Fragment>
      ))}
    </span>
  );
}
