import { toXY } from '../geo';
import { arrivalsAt, type VehiclesByRoute } from '../departures';
import type { Network } from '../network';
import { rides, type Trip } from './types';

export type TripTiming =
  /** No transit involved. */
  | { kind: 'walk'; arriveMin: number }
  /** Based on a real vehicle you can catch. */
  | { kind: 'live'; leaveInMin: number; arriveMin: number }
  /** Based on typical waits; leave now. */
  | { kind: 'estimate'; arriveMin: number };

/** When to leave and when you'll arrive, using live vehicles if possible. */
export function tripTiming(net: Network, trip: Trip, vehicles: VehiclesByRoute | null): TripTiming {
  const firstIndex = trip.legs.findIndex((l) => l.kind === 'ride');
  if (firstIndex < 0) return { kind: 'walk', arriveMin: trip.minutes };

  const first = rides(trip)[0];
  const walkBefore = trip.legs.slice(0, firstIndex).reduce((sum, l) => sum + l.minutes, 0);
  const arrivals = arrivalsAt(net, first.routeId, toXY(first.from), first.bearing, vehicles);
  const catchable = arrivals?.find((m) => m >= walkBefore);
  if (catchable == null) return { kind: 'estimate', arriveMin: trip.minutes };

  const afterBoarding = trip.minutes - walkBefore - first.waitMinutes;
  return { kind: 'live', leaveInMin: catchable - walkBefore, arriveMin: catchable + afterBoarding };
}
