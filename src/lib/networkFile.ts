import type { LngLat, NetworkData, Route, Station } from './types';

// public/data/network.json is the network with every line, and all stop
// positions, stored as encoded polylines (Google's format, 1e-5° ≈ 1 m):
// about a quarter of the size of plain coordinate arrays, compressed.
// scripts/build-data.mjs writes it with encodeNetwork; the app reads it with
// decodeNetwork.

export interface NetworkFile {
  routes: (Omit<Route, 'lines' | 'boardAt'> & { lines: string[]; boardAt?: string[] })[];
  /** Stop names, and their positions as one polyline in the same order. */
  stops: { names: string[]; at: string };
  stations: Station[];
}

export function encodeNetwork(data: NetworkData): NetworkFile {
  return {
    routes: data.routes.map(({ lines, boardAt, ...route }) => ({
      ...route,
      lines: lines.map(encodePolyline),
      ...(boardAt && { boardAt: boardAt.map(encodePolyline) }),
    })),
    stops: {
      names: data.stops.map((s) => s.name),
      at: encodePolyline(data.stops.map((s): LngLat => [s.lon, s.lat])),
    },
    stations: data.stations,
  };
}

export function decodeNetwork(file: NetworkFile): NetworkData {
  const at = decodePolyline(file.stops.at);
  return {
    routes: file.routes.map(({ lines, boardAt, ...route }) => ({
      ...route,
      lines: lines.map(decodePolyline),
      ...(boardAt && { boardAt: boardAt.map(decodePolyline) }),
    })),
    stops: file.stops.names.map((name, i) => ({ name, lon: at[i][0], lat: at[i][1] })),
    stations: file.stations,
  };
}

const SCALE = 1e5;

/** [lon, lat] points → polyline string (the format stores latitude first). */
export function encodePolyline(points: LngLat[]): string {
  let out = '';
  let prevLat = 0;
  let prevLon = 0;
  for (const [lon, lat] of points) {
    const y = Math.round(lat * SCALE);
    const x = Math.round(lon * SCALE);
    out += encodeValue(y - prevLat) + encodeValue(x - prevLon);
    prevLat = y;
    prevLon = x;
  }
  return out;
}

function encodeValue(delta: number): string {
  let v = delta < 0 ? ~(delta << 1) : delta << 1;
  let out = '';
  while (v >= 0x20) {
    out += String.fromCharCode((0x20 | (v & 0x1f)) + 63);
    v >>= 5;
  }
  return out + String.fromCharCode(v + 63);
}

export function decodePolyline(encoded: string): LngLat[] {
  const points: LngLat[] = [];
  let i = 0;
  let lat = 0;
  let lon = 0;
  const next = () => {
    let shift = 0;
    let result = 0;
    let byte: number;
    do {
      byte = encoded.charCodeAt(i++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20);
    return result & 1 ? ~(result >> 1) : result >> 1;
  };
  while (i < encoded.length) {
    lat += next();
    lon += next();
    points.push([lon / SCALE, lat / SCALE]);
  }
  return points;
}
