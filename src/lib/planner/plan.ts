import type { LngLat } from '../types';
import { bearingAt, distance, slice, toLngLat, toXY } from '../geo';
import { headsignFor } from '../headsign';
import { MODES, walkMinutes } from '../modes';
import { placeName, type Network } from '../network';
import { buildGraph, DESTINATION, ORIGIN, type Edge, type Graph } from './graph';
import { MinHeap } from './heap';
import { rides, type Leg, type Trip } from './types';

const MIN_WALK_LEG_M = 40;

interface SearchOptions {
  allowDirectWalk: boolean;
  bannedRoutes: Set<string>;
}

export interface PlanOptions {
  /** Include Blue Night routes (and only then). */
  night?: boolean;
  limit?: number;
}

/** Up to `limit` distinct trips from `from` to `to`, fastest first. */
export function planTrips(net: Network, from: LngLat, to: LngLat, { night = false, limit = 3 }: PlanOptions = {}): Trip[] {
  const graph = buildGraph(net, toXY(from), toXY(to), night);
  const trips: Trip[] = [];
  const seen = new Set<string>();
  const keep = (trip: Trip | null) => {
    if (!trip) return;
    const key = rides(trip).map((r) => r.routeId).join('>');
    if (seen.has(key)) return;
    seen.add(key);
    trips.push(trip);
  };

  keep(search(net, graph, { allowDirectWalk: true, bannedRoutes: new Set() }));

  // Transit alternatives: each round bans the first route of the last result,
  // forcing the search onto a genuinely different first ride.
  const banned = new Set<string>();
  for (let round = 0; round < limit + 1 && trips.length < limit; round++) {
    const trip = search(net, graph, { allowDirectWalk: false, bannedRoutes: new Set(banned) });
    const firstRide = trip && rides(trip)[0];
    if (!firstRide) break; // only walking left
    keep(trip);
    banned.add(firstRide.routeId);
  }

  const sorted = trips.sort((a, b) => a.minutes - b.minutes);
  const worthShowing = sorted[0] ? sorted[0].minutes * 1.6 + 5 : 0;
  return sorted.filter((t) => t.minutes <= worthShowing).slice(0, limit);
}

function search(net: Network, graph: Graph, opts: SearchOptions): Trip | null {
  const n = graph.nodes.length;
  const best = new Float64Array(n).fill(Infinity);
  const via = new Array<{ from: number; edge: Edge } | undefined>(n);
  const heap = new MinHeap();
  best[ORIGIN] = 0;
  heap.push(ORIGIN, 0);

  while (heap.size) {
    const { id, key } = heap.pop()!;
    if (key > best[id]) continue;
    if (id === DESTINATION) break;
    for (const edge of graph.edges[id]) {
      if (edge.direct && !opts.allowDirectWalk) continue;
      const route = graph.routeOf(edge.to);
      if (route && opts.bannedRoutes.has(route)) continue;
      const cost = key + edge.minutes;
      if (cost < best[edge.to]) {
        best[edge.to] = cost;
        via[edge.to] = { from: id, edge };
        heap.push(edge.to, cost);
      }
    }
  }

  if (!Number.isFinite(best[DESTINATION])) return null;

  const steps: { from: number; to: number; edge: Edge }[] = [];
  for (let at = DESTINATION; at !== ORIGIN; at = via[at]!.from) {
    steps.push({ from: via[at]!.from, to: at, edge: via[at]!.edge });
  }
  steps.reverse();

  return { legs: toLegs(net, graph, steps), minutes: best[DESTINATION] };
}

/** Collapse graph steps into walk and ride legs. */
function toLegs(net: Network, graph: Graph, steps: { from: number; to: number; edge: Edge }[]): Leg[] {
  const legs: Leg[] = [];
  let pendingWait = 0;
  let i = 0;

  while (i < steps.length) {
    const step = steps[i];

    if (step.edge.kind === 'walk') {
      const from = graph.nodes[step.from].at;
      const to = graph.nodes[step.to].at;
      const meters = distance(from, to);
      if (meters >= MIN_WALK_LEG_M) {
        legs.push({ kind: 'walk', from: toLngLat(from), to: toLngLat(to), meters, minutes: walkMinutes(meters) });
      }
      pendingWait = step.edge.waitMinutes;
      i++;
      continue;
    }

    // A run of consecutive ride edges on one line is one ride leg.
    const start = graph.nodes[step.from];
    let end = graph.nodes[step.to];
    while (i + 1 < steps.length && steps[i + 1].edge.kind === 'ride') {
      i++;
      end = graph.nodes[steps[i].to];
    }
    i++;

    const line = net.lines[start.line];
    const forward = end.along >= start.along;
    const lineBearing = bearingAt(line.path, start.along);
    const bearing = forward ? lineBearing : (lineBearing + 180) % 360;
    const meters = Math.abs(end.along - start.along);

    legs.push({
      kind: 'ride',
      routeId: line.route.id,
      from: toLngLat(start.at),
      to: toLngLat(end.at),
      path: slice(line.path, start.along, end.along).map(toLngLat),
      meters,
      minutes: meters / MODES[line.route.kind].speed,
      waitMinutes: pendingWait,
      bearing,
      towards: headsignFor(net, line.route, start.at, bearing),
      boardAt: placeName(net, start.at),
      alightAt: placeName(net, end.at),
    });
    pendingWait = 0;
  }

  return legs;
}
