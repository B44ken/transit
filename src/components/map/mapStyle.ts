import type { LayerSpecification, StyleSpecification } from 'maplibre-gl';

// Dark raster basemap without labels, so the transit network is the loudest
// thing on screen. Network layers are added on top once data has loaded.

export const BASE_STYLE: StyleSpecification = {
  version: 8,
  glyphs: 'https://demotiles.maplibre.org/font/{fontstack}/{range}.pbf',
  sources: {
    basemap: {
      type: 'raster',
      tiles: [
        'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}',
      ],
      tileSize: 256,
      maxzoom: 16,
      attribution: 'Esri, HERE, Garmin, © OpenStreetMap contributors',
    },
  },
  layers: [
    { id: 'background', type: 'background', paint: { 'background-color': '#05070b' } },
    { id: 'basemap', type: 'raster', source: 'basemap' },
  ],
};

export const SOURCES = {
  routes: 'routes',
  stations: 'stations',
  vehicles: 'vehicles',
  trip: 'trip',
} as const;

/** Route layers in draw order: quietest first. */
const ROUTE_LAYERS: { kind: string; width: number; opacity: number; minzoom?: number }[] = [
  { kind: 'nightbus', width: 1.2, opacity: 0.45, minzoom: 13 },
  { kind: 'bus', width: 2, opacity: 0.55 },
  { kind: 'streetcar', width: 2.6, opacity: 0.9 },
  { kind: 'subway', width: 4.5, opacity: 1 },
];

export const ROUTE_LAYER_IDS = ROUTE_LAYERS.map((l) => `routes-${l.kind}`);

/** Base opacity per route layer, so dimming can be undone. */
export const ROUTE_OPACITY = Object.fromEntries(ROUTE_LAYERS.map((l) => [`routes-${l.kind}`, l.opacity]));

const zoomScaled = (width: number) =>
  ['interpolate', ['linear'], ['zoom'], 11, width * 0.5, 14, width, 17, width * 2] as const;

export const NETWORK_LAYERS: LayerSpecification[] = [
  ...ROUTE_LAYERS.map(
    (l): LayerSpecification => ({
      id: `routes-${l.kind}`,
      type: 'line',
      source: SOURCES.routes,
      filter: ['==', ['get', 'kind'], l.kind],
      ...(l.minzoom ? { minzoom: l.minzoom } : {}),
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': ['get', 'color'],
        'line-width': zoomScaled(l.width) as never,
        'line-opacity': l.opacity,
      },
    }),
  ),
  {
    id: 'stations',
    type: 'circle',
    source: SOURCES.stations,
    minzoom: 12.5,
    paint: {
      'circle-radius': 3.2,
      'circle-color': '#0a0c10',
      'circle-stroke-color': '#ffffff',
      'circle-stroke-width': 1.2,
    },
  },
  {
    id: 'trip-walk',
    type: 'line',
    source: SOURCES.trip,
    filter: ['==', ['get', 'kind'], 'walk'],
    layout: { 'line-cap': 'round' },
    paint: { 'line-color': '#ffffff', 'line-width': 3, 'line-dasharray': [0.1, 2], 'line-opacity': 0.9 },
  },
  {
    id: 'trip-ride-casing',
    type: 'line',
    source: SOURCES.trip,
    filter: ['==', ['get', 'kind'], 'ride'],
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: { 'line-color': '#05070b', 'line-width': 9 },
  },
  {
    id: 'trip-ride',
    type: 'line',
    source: SOURCES.trip,
    filter: ['==', ['get', 'kind'], 'ride'],
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: { 'line-color': ['get', 'color'], 'line-width': 6 },
  },
  {
    id: 'vehicles',
    type: 'circle',
    source: SOURCES.vehicles,
    paint: {
      'circle-radius': ['interpolate', ['linear'], ['zoom'], 11, 2.5, 14, 4, 16, 9],
      'circle-color': ['get', 'color'],
      'circle-stroke-color': 'rgba(0,0,0,0.6)',
      'circle-stroke-width': 1.2,
    },
  },
  {
    id: 'vehicle-labels',
    type: 'symbol',
    source: SOURCES.vehicles,
    minzoom: 15,
    layout: {
      'text-field': ['get', 'label'],
      'text-font': ['Open Sans Bold'],
      'text-size': 10,
      'text-allow-overlap': true,
    },
    paint: { 'text-color': ['get', 'textColor'] },
  },
];
