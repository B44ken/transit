import type { LngLat } from '../types';

export interface WalkLeg {
  kind: 'walk';
  from: LngLat;
  to: LngLat;
  meters: number;
  minutes: number;
}

export interface RideLeg {
  kind: 'ride';
  routeId: string;
  from: LngLat;
  to: LngLat;
  /** Geometry of the ride, in travel order. */
  path: LngLat[];
  meters: number;
  /** Time on board. */
  minutes: number;
  /** Planned wait before boarding (a typical wait, not a live one). */
  waitMinutes: number;
  /** Compass bearing of travel where you board. */
  bearing: number;
  towards: string | null;
  boardAt: string | null;
  alightAt: string | null;
}

export type Leg = WalkLeg | RideLeg;

export interface Trip {
  legs: Leg[];
  /** Door-to-door estimate using typical waits. */
  minutes: number;
}

export const rides = (trip: Trip) => trip.legs.filter((l): l is RideLeg => l.kind === 'ride');
