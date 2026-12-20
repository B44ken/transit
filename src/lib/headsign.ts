import type { Route, XY } from './types';
import { angleBetween, bearing, toXY } from './geo';
import { stationNamed, type Network } from './network';

const COMPASS: Record<string, number> = { North: 0, East: 90, South: 180, West: 270 };

/** "East - 504 King towards Dundas West Station" → "Dundas West" */
export function shortHeadsign(headsign: string): string {
  const towards = headsign.match(/towards\s+(.+)$/i)?.[1] ?? headsign;
  return towards.replace(/\s+Station$/i, '').trim();
}

/**
 * Which of a route's headsigns matches travel in `travelBearing` from `at`.
 * Surface routes prefix headsigns with a compass word ("East - …"); subway
 * headsigns name a terminus station, so we compare against its direction.
 */
export function headsignFor(net: Network, route: Route, at: XY, travelBearing: number): string | null {
  let best: string | null = null;
  let bestDiff = Infinity;
  for (const headsign of route.headsigns) {
    const target = headsignBearing(net, headsign, at);
    if (target == null) continue;
    const diff = angleBetween(target, travelBearing);
    if (diff < bestDiff) {
      bestDiff = diff;
      best = headsign;
    }
  }
  return best ? shortHeadsign(best) : null;
}

function headsignBearing(net: Network, headsign: string, at: XY): number | null {
  const word = headsign.match(/^(North|East|South|West)\b/)?.[1];
  if (word) return COMPASS[word];
  const station = stationNamed(net, shortHeadsign(headsign));
  return station ? bearing(at, toXY([station.lon, station.lat])) : null;
}
