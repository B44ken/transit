import type { XY } from '../types';
import { distance, pointAt } from '../geo';
import { Grid } from '../grid';
import { runsNow, speedOf, waitOf, walkMinutes } from '../modes';
import type { Network } from '../network';

// The planner works on a sampled graph of the network around the trip:
//   • ride edges     — consecutive samples along one line
//   • transfer edges — samples of different routes within a short walk
//   • access/egress  — walks from the origin and to the destination
// Walking is an ordinary edge, so a transfer can happen anywhere two routes
// pass close to each other, not only where they cross.

const SAMPLE_M = 200;
const ACCESS_M = 900;
const TRANSFER_M = 250;
const REGION_PAD_M = 1500;

export const ORIGIN = 0;
export const DESTINATION = 1;

export type EdgeKind = 'ride' | 'walk';

export interface Edge {
  to: number;
  minutes: number;
  kind: EdgeKind;
  /** Part of `minutes` spent waiting to board (walk edges into a route). */
  waitMinutes: number;
  /** The direct origin → destination walk. */
  direct?: boolean;
}

export interface GraphNode {
  at: XY;
  /** Index into network.lines; -1 for origin/destination. */
  line: number;
  along: number;
}

export interface Graph {
  nodes: GraphNode[];
  edges: Edge[][];
  routeOf(node: number): string | null;
}

export function buildGraph(net: Network, origin: XY, destination: XY, night: boolean): Graph {
  const nodes: GraphNode[] = [
    { at: origin, line: -1, along: 0 },
    { at: destination, line: -1, along: 0 },
  ];
  const edges: Edge[][] = [[], []];
  const routeOf = (n: number) => (nodes[n].line < 0 ? null : net.lines[nodes[n].line].route.id);
  const waitAt = (n: number) => waitOf(net.lines[nodes[n].line].route);
  const add = (from: number, edge: Edge) => edges[from].push(edge);

  const pad = Math.max(REGION_PAD_M, distance(origin, destination) * 0.3);
  const inRegion = ([x, y]: XY) =>
    x >= Math.min(origin[0], destination[0]) - pad &&
    x <= Math.max(origin[0], destination[0]) + pad &&
    y >= Math.min(origin[1], destination[1]) - pad &&
    y <= Math.max(origin[1], destination[1]) + pad;

  // Ride edges: sample each line (or take its stops, if it only stops at
  // stops), connecting consecutive in-region points.
  const grid = new Grid<number>(TRANSFER_M);
  net.lines.forEach((line, lineIndex) => {
    if (!runsNow(line.route, night)) return;
    const speed = speedOf(line.route);
    const steps = Math.max(1, Math.round(line.path.length / SAMPLE_M));
    const points =
      line.stops ??
      Array.from({ length: steps + 1 }, (_, s) => {
        const along = (s / steps) * line.path.length;
        return { at: pointAt(line.path, along), along };
      });
    let prev = -1;
    for (const { at, along } of points) {
      if (!inRegion(at)) {
        prev = -1;
        continue;
      }
      const id = nodes.push({ at, line: lineIndex, along }) - 1;
      edges.push([]);
      grid.insert(at, id);
      if (prev >= 0) {
        const minutes = Math.abs(along - nodes[prev].along) / speed;
        add(prev, { to: id, minutes, kind: 'ride', waitMinutes: 0 });
        add(id, { to: prev, minutes, kind: 'ride', waitMinutes: 0 });
      }
      prev = id;
    }
  });

  // Transfers between different routes. Boarding costs a typical wait.
  for (let id = 2; id < nodes.length; id++) {
    for (const { item: other, dist } of grid.near(nodes[id].at, TRANSFER_M)) {
      if (routeOf(other) === routeOf(id)) continue;
      const wait = waitAt(other);
      add(id, { to: other, minutes: walkMinutes(dist) + wait, kind: 'walk', waitMinutes: wait });
    }
  }

  // Access from the origin and egress to the destination.
  for (const { item: id, dist } of grid.near(origin, ACCESS_M)) {
    const wait = waitAt(id);
    add(ORIGIN, { to: id, minutes: walkMinutes(dist) + wait, kind: 'walk', waitMinutes: wait });
  }
  for (const { item: id, dist } of grid.near(destination, ACCESS_M)) {
    add(id, { to: DESTINATION, minutes: walkMinutes(dist), kind: 'walk', waitMinutes: 0 });
  }
  add(ORIGIN, {
    to: DESTINATION,
    minutes: walkMinutes(distance(origin, destination)),
    kind: 'walk',
    waitMinutes: 0,
    direct: true,
  });

  return { nodes, edges, routeOf };
}
