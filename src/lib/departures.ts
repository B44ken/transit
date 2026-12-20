import type { Route, Vehicle, XY } from './types';
import { angleBetween, bearingAt, nearestOnPolyline, toXY, type LineHit } from './geo';
import { headsignFor, shortHeadsign } from './headsign';
import { MODES, runsNow, walkMinutes } from './modes';
import { linesNear, placeName, type Network, type RouteLine } from './network';

export type Arrival =
  /** Minutes until each of the next vehicles arrives (from live positions). */
  | { kind: 'live'; minutes: number[] }
  /** No live feed, but the line runs every few minutes (subway). */
  | { kind: 'frequent' }
  | { kind: 'unknown' };

export interface Departure {
  route: Route;
  towards: string;
  stopName: string | null;
  walkMeters: number;
  arrival: Arrival;
  /** Minutes until you could realistically be on board. Lower is better. */
  score: number;
}

export type VehiclesByRoute = Map<string, Vehicle[]>;

export function groupVehicles(vehicles: Vehicle[]): VehiclesByRoute {
  const out: VehiclesByRoute = new Map();
  for (const v of vehicles) {
    const list = out.get(v.routeId);
    if (list) list.push(v);
    else out.set(v.routeId, [v]);
  }
  return out;
}

const MAX_SNAP_M = 80; // a vehicle further than this from the line is on another branch
const MAX_ETA_MIN = 60;

interface Approach {
  minutes: number;
  /** Direction the vehicle will be travelling as it passes the stop. */
  bearing: number;
}

/** Vehicles on `line` heading towards `hit`, with their ETA. */
function approaching(line: RouteLine, hit: LineHit, vehicles: Vehicle[]): Approach[] {
  const { speed } = MODES[line.route.kind];
  const out: Approach[] = [];
  for (const v of vehicles) {
    const at = nearestOnPolyline(line.path, toXY([v.lon, v.lat]));
    if (at.dist > MAX_SNAP_M) continue;
    const forward = angleBetween(v.heading, bearingAt(line.path, at.along)) < 90;
    const gap = forward ? hit.along - at.along : at.along - hit.along;
    if (gap < 0) continue; // already passed
    const minutes = Math.max(0, gap / speed - v.ageSec / 60);
    if (minutes > MAX_ETA_MIN) continue;
    const lineBearing = bearingAt(line.path, hit.along);
    out.push({ minutes, bearing: forward ? lineBearing : (lineBearing + 180) % 360 });
  }
  return out.sort((a, b) => a.minutes - b.minutes);
}

/**
 * Everything you could catch near `at`, one entry per route and direction,
 * best first. `vehicles` is null when the live feed is unavailable.
 */
export function nearbyDepartures(
  net: Network,
  at: XY,
  vehicles: VehiclesByRoute | null,
  { radius = 450, night = false } = {},
): Departure[] {
  const out: Departure[] = [];

  for (const { line, hit } of linesNear(net, at, radius)) {
    const { route } = line;
    if (!runsNow(route, night)) continue;
    const walkMin = walkMinutes(hit.dist);
    const base = { route, stopName: placeName(net, hit.point), walkMeters: hit.dist };
    const live = vehicles?.get(route.id);

    if (live) {
      const byDirection = new Map<string, number[]>();
      for (const a of approaching(line, hit, live)) {
        const towards = headsignFor(net, route, hit.point, a.bearing) ?? route.name;
        byDirection.set(towards, [...(byDirection.get(towards) ?? []), a.minutes]);
      }
      for (const [towards, minutes] of byDirection) {
        const catchable = minutes.find((m) => m >= walkMin);
        out.push({
          ...base,
          towards,
          arrival: { kind: 'live', minutes: minutes.slice(0, 2) },
          score: catchable ?? walkMin + MAX_ETA_MIN,
        });
      }
      continue;
    }

    // With a working feed, a surface route with no vehicles isn't running.
    if (vehicles && route.kind !== 'subway') continue;

    const arrival: Arrival = route.kind === 'subway' ? { kind: 'frequent' } : { kind: 'unknown' };
    // Unknown times rank below anything we can actually promise.
    const penalty = arrival.kind === 'unknown' ? 10 : 0;
    for (const headsign of route.headsigns) {
      out.push({
        ...base,
        towards: shortHeadsign(headsign),
        arrival,
        score: walkMin + MODES[route.kind].typicalWait + penalty,
      });
    }
  }

  return out.sort((a, b) => a.score - b.score);
}

/**
 * Live arrivals of `routeId` at `at` for travel in `travelBearing`.
 * Used to turn a planned trip into "leave in N minutes".
 */
export function arrivalsAt(
  net: Network,
  routeId: string,
  at: XY,
  travelBearing: number,
  vehicles: VehiclesByRoute | null,
): number[] | null {
  const live = vehicles?.get(routeId);
  if (!live) return null;
  const near = linesNear(net, at, 120).find((n) => n.line.route.id === routeId);
  if (!near) return null;
  return approaching(near.line, near.hit, live)
    .filter((a) => angleBetween(a.bearing, travelBearing) < 90)
    .map((a) => a.minutes);
}
