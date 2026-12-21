import type { LngLat, XY } from './types';

// Equirectangular projection centred on Toronto. Across the TTC's ~40 km
// service area the distortion is well under 1%, and it turns every distance
// into a cheap Euclidean one.
const LAT0 = 43.7;
const M_PER_DEG_LAT = 111_132;
const M_PER_DEG_LON = 111_320 * Math.cos((LAT0 * Math.PI) / 180);

export function toXY([lon, lat]: LngLat): XY {
  return [lon * M_PER_DEG_LON, (lat - LAT0) * M_PER_DEG_LAT];
}

export function toLngLat([x, y]: XY): LngLat {
  return [x / M_PER_DEG_LON, y / M_PER_DEG_LAT + LAT0];
}

export function distance(a: XY, b: XY): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

/** Compass bearing from a to b in degrees, 0 = north, 90 = east. */
export function bearing(a: XY, b: XY): number {
  const deg = (Math.atan2(b[0] - a[0], b[1] - a[1]) * 180) / Math.PI;
  return (deg + 360) % 360;
}

/** Smallest absolute difference between two bearings, 0–180. */
export function angleBetween(a: number, b: number): number {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
}

/** A polyline with cumulative distances, for along-the-line queries. */
export interface Polyline {
  points: XY[];
  /** cum[i] = distance along the line from points[0] to points[i]. */
  cum: number[];
  length: number;
}

export function polyline(points: XY[]): Polyline {
  const cum = [0];
  for (let i = 1; i < points.length; i++) {
    cum.push(cum[i - 1] + distance(points[i - 1], points[i]));
  }
  return { points, cum, length: cum[cum.length - 1] ?? 0 };
}

export interface LineHit {
  point: XY;
  /** Distance along the polyline to `point`. */
  along: number;
  /** Distance from the query point to `point`. */
  dist: number;
}

export function nearestOnPolyline(line: Polyline, p: XY): LineHit {
  // Hot path (network build, every lookup): track the best segment in plain
  // numbers and build the result once, rather than allocating per segment.
  const { points } = line;
  let bestI = 0;
  let bestT = 0;
  let bestD2 = (points[0][0] - p[0]) ** 2 + (points[0][1] - p[1]) ** 2;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len2 = dx * dx + dy * dy;
    const t = len2 === 0 ? 0 : clamp(((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len2, 0, 1);
    const d2 = (a[0] + t * dx - p[0]) ** 2 + (a[1] + t * dy - p[1]) ** 2;
    if (d2 < bestD2) {
      bestD2 = d2;
      bestI = i;
      bestT = t;
    }
  }
  if (bestI === 0) return { point: points[0], along: 0, dist: Math.sqrt(bestD2) };
  const a = points[bestI - 1];
  const b = points[bestI];
  const point: XY = [a[0] + bestT * (b[0] - a[0]), a[1] + bestT * (b[1] - a[1])];
  const along = line.cum[bestI - 1] + bestT * (line.cum[bestI] - line.cum[bestI - 1]);
  return { point, along, dist: Math.sqrt(bestD2) };
}

export function pointAt(line: Polyline, along: number): XY {
  const s = clamp(along, 0, line.length);
  const i = segmentIndex(line, s);
  const a = line.points[i];
  const b = line.points[i + 1] ?? a;
  const span = line.cum[i + 1] - line.cum[i] || 1;
  const t = (s - line.cum[i]) / span;
  return [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])];
}

/** Bearing of travel at `along`, moving towards increasing distance. */
export function bearingAt(line: Polyline, along: number): number {
  const i = segmentIndex(line, clamp(along, 0, line.length));
  return bearing(line.points[i], line.points[i + 1] ?? line.points[i]);
}

/** The part of the line between two along-distances, in travel order. */
export function slice(line: Polyline, from: number, to: number): XY[] {
  const lo = Math.min(from, to);
  const hi = Math.max(from, to);
  const out: XY[] = [pointAt(line, lo)];
  for (let i = 0; i < line.points.length; i++) {
    if (line.cum[i] > lo && line.cum[i] < hi) out.push(line.points[i]);
  }
  out.push(pointAt(line, hi));
  return from <= to ? out : out.reverse();
}

function segmentIndex(line: Polyline, along: number): number {
  // binary search for the last cum[i] <= along
  let lo = 0;
  let hi = line.cum.length - 2;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (line.cum[mid] <= along) lo = mid;
    else hi = mid - 1;
  }
  return Math.max(0, lo);
}

export function clamp(n: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, n));
}
