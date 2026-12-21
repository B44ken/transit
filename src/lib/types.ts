/** [longitude, latitude] — the order MapLibre and GeoJSON use. */
export type LngLat = [lon: number, lat: number];

/** Planar metres around Toronto (see geo.ts). All geometry maths uses this. */
export type XY = [x: number, y: number];

/** `rail` is regional rail (GO trains). */
export type RouteKind = 'subway' | 'streetcar' | 'bus' | 'nightbus' | 'rail';

export interface Route {
  /** Unique across agencies, e.g. "504" (TTC) or "GO-LW". */
  id: string;
  /** "TTC", "GO", … Live vehicle positions only cover the TTC. */
  agency: string;
  label: string;
  kind: RouteKind;
  name: string;
  color: string;
  textColor: string;
  /** e.g. "East - 504 King towards Dundas West Station" */
  headsigns: string[];
  lines: LngLat[][];
  /**
   * Where each line can be boarded, parallel to `lines`. Routes from GTFS feeds
   * have it; without it a route can be boarded anywhere along its lines.
   */
  boardAt?: LngLat[][];
  /** Measured in-service speed, metres per minute. */
  speed?: number;
  /** Measured daytime gap between departures, minutes. */
  headwayMin?: number;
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
