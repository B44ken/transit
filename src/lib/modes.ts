import type { Route, RouteKind } from './types';

export const WALK_M_PER_MIN = 80; // ~4.8 km/h

interface ModeProfile {
  /** Average in-service speed including stops, metres per minute. */
  speed: number;
  /** Expected wait when no live data is available, minutes. */
  typicalWait: number;
}

export const MODES: Record<RouteKind, ModeProfile> = {
  subway: { speed: 530, typicalWait: 2.5 },
  streetcar: { speed: 230, typicalWait: 5 },
  bus: { speed: 300, typicalWait: 6 },
  nightbus: { speed: 420, typicalWait: 15 },
};

export const walkMinutes = (metres: number) => metres / WALK_M_PER_MIN;

/** The 300-series are Blue Night routes, running roughly 1:30–5:30 am. */
export const isNightRoute = (route: Route) => /^3\d\d$/.test(route.id);

export function isNightTime(date = new Date()): boolean {
  const h = date.getHours() + date.getMinutes() / 60;
  return h >= 1.5 && h < 5.5;
}

/** Whether a route belongs in results at this time of day. */
export const runsNow = (route: Route, night: boolean) => night || !isNightRoute(route);
