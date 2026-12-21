import type { LngLat, NetworkData, Route, Station, Stop, XY } from './types';
import { Grid } from './grid';
import { nearestOnPolyline, polyline, toXY, type LineHit, type Polyline } from './geo';

/** One drawn polyline of a route (routes have one per branch/direction). */
export interface RouteLine {
  route: Route;
  path: Polyline;
  /** Boarding points along the path, for routes that only stop at stops. */
  stops?: { at: XY; along: number }[];
}

export interface Network {
  routes: Route[];
  routeById: Map<string, Route>;
  lines: RouteLine[];
  stations: Station[];
  stops: Stop[];
  index: {
    lineGrid: Grid<RouteLine>;
    stopGrid: Grid<Stop>;
    stationGrid: Grid<Station>;
  };
}

// Lookups widen their radius by this spacing, so a coarser one only costs a few more candidates.
const LINE_SAMPLE_M = 150;

export function buildNetwork(data: NetworkData): Network {
  const lines: RouteLine[] = data.routes.flatMap((route) =>
    route.lines.flatMap((l, i) => {
      if (l.length < 2) return [];
      const path = polyline(l.map(toXY));
      const stops = route.boardAt?.[i].map((p) => {
        const at = toXY(p);
        return { at, along: nearestOnPolyline(path, at).along };
      });
      return [{ route, path, ...(stops && { stops }) }];
    }),
  );

  // Index each line by points sampled along it, so lookups find a line even
  // where its vertices are far apart.
  const lineGrid = new Grid<RouteLine>(250);
  for (const line of lines) {
    const { points } = line.path;
    for (let i = 1; i < points.length; i++) {
      const [a, b] = [points[i - 1], points[i]];
      const steps = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / LINE_SAMPLE_M));
      for (let s = 0; s < steps; s++) {
        const t = s / steps;
        lineGrid.insert([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])], line);
      }
    }
    lineGrid.insert(points[points.length - 1], line);
  }

  const stopGrid = new Grid<Stop>(200);
  for (const stop of data.stops) stopGrid.insert(toXY([stop.lon, stop.lat]), stop);

  const stationGrid = new Grid<Station>(400);
  for (const station of data.stations) stationGrid.insert(toXY([station.lon, station.lat]), station);

  return {
    routes: data.routes,
    routeById: new Map(data.routes.map((r) => [r.id, r])),
    lines,
    stations: data.stations,
    stops: data.stops,
    index: { lineGrid, stopGrid, stationGrid },
  };
}

export interface NearbyLine {
  line: RouteLine;
  hit: LineHit;
}

/** The closest line of each route within `radius` metres, nearest first. */
export function linesNear(net: Network, p: XY, radius: number): NearbyLine[] {
  const candidates = new Set(net.index.lineGrid.near(p, radius + LINE_SAMPLE_M).map((c) => c.item));
  const bestByRoute = new Map<string, NearbyLine>();
  for (const line of candidates) {
    const hit = nearestOnPolyline(line.path, p);
    if (hit.dist > radius) continue;
    const current = bestByRoute.get(line.route.id);
    if (!current || hit.dist < current.hit.dist) bestByRoute.set(line.route.id, { line, hit });
  }
  return [...bestByRoute.values()].sort((a, b) => a.hit.dist - b.hit.dist);
}

/** "Union Station" for the subway; GTFS station names are already whole ("Whitby GO"). */
export const stationLabel = (station: Station) =>
  station.line === 'GO' ? station.name : `${station.name} Station`;

/** A human name for a point: the station or stop nearest to it. */
export function placeName(net: Network, p: XY): string | null {
  const station = net.index.stationGrid.near(p, 250)[0];
  if (station) return stationLabel(station.item);
  return net.index.stopGrid.near(p, 400)[0]?.item.name ?? null;
}

export function stationNamed(net: Network, name: string): Station | undefined {
  const clean = name.replace(/\s+Station$/i, '').toLowerCase();
  return net.stations.find((s) => s.name.toLowerCase() === clean);
}

export function stopXY(stop: Stop): XY {
  return toXY([stop.lon, stop.lat]);
}

export function stopLngLat(stop: Stop): LngLat {
  return [stop.lon, stop.lat];
}
