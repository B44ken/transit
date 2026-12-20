/** [longitude, latitude] — the order MapLibre and GeoJSON use. */
export type LngLat = [lon: number, lat: number];

/** Planar metres around Toronto (see geo.ts). All geometry maths uses this. */
export type XY = [x: number, y: number];

export type RouteKind = 'subway' | 'streetcar' | 'bus' | 'nightbus';

export interface Route {
  id: string;
  label: string;
  kind: RouteKind;
  name: string;
  color: string;
  textColor: string;
  /** e.g. "East - 504 King towards Dundas West Station" */
  headsigns: string[];
  lines: LngLat[][];
}

export interface Stop {
  name: string;
  lon: number;
  lat: number;
}

export interface Station extends Stop {
  line: string;
}

/** Shape of public/data/network.json. */
export interface NetworkData {
  routes: Route[];
  stops: Stop[];
  stations: Station[];
}

export interface Vehicle {
  id: string;
  routeId: string;
  lon: number;
  lat: number;
  /** Compass degrees, 0 = north. */
  heading: number;
  /** Seconds since the vehicle last reported. */
  ageSec: number;
}
