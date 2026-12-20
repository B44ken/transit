import type { FeatureCollection, LineString, Point } from 'geojson';
import type { Network } from '@/lib/network';
import type { Trip } from '@/lib/planner/types';
import type { Vehicle } from '@/lib/types';

// Pure conversions from app data to the GeoJSON MapLibre draws.

export function routesGeoJSON(net: Network): FeatureCollection<LineString> {
  return {
    type: 'FeatureCollection',
    features: net.routes.flatMap((route) =>
      route.lines.map((coordinates) => ({
        type: 'Feature' as const,
        properties: { id: route.id, kind: route.kind, color: route.color },
        geometry: { type: 'LineString' as const, coordinates },
      })),
    ),
  };
}

export function stationsGeoJSON(net: Network): FeatureCollection<Point> {
  return {
    type: 'FeatureCollection',
    features: net.stations.map((s) => ({
      type: 'Feature' as const,
      properties: { name: s.name },
      geometry: { type: 'Point' as const, coordinates: [s.lon, s.lat] },
    })),
  };
}

export function vehiclesGeoJSON(net: Network, vehicles: Vehicle[]): FeatureCollection<Point> {
  return {
    type: 'FeatureCollection',
    features: vehicles.flatMap((v) => {
      const route = net.routeById.get(v.routeId);
      if (!route) return [];
      return [
        {
          type: 'Feature' as const,
          properties: { label: route.label, color: route.color, textColor: route.textColor },
          geometry: { type: 'Point' as const, coordinates: [v.lon, v.lat] },
        },
      ];
    }),
  };
}

export function tripGeoJSON(net: Network, trip: Trip | null): FeatureCollection<LineString> {
  if (!trip) return { type: 'FeatureCollection', features: [] };
  return {
    type: 'FeatureCollection',
    features: trip.legs.map((leg) => ({
      type: 'Feature' as const,
      properties:
        leg.kind === 'ride'
          ? { kind: 'ride', color: net.routeById.get(leg.routeId)?.color ?? '#fff' }
          : { kind: 'walk', color: '#ffffff' },
      geometry: {
        type: 'LineString' as const,
        coordinates: leg.kind === 'ride' ? leg.path : [leg.from, leg.to],
      },
    })),
  };
}
