'use client';

import { useEffect, useRef, useState } from 'react';
import maplibregl, { type GeoJSONSource, type Map as MapLibreMap } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import type { Network } from '@/lib/network';
import type { Place } from '@/lib/places';
import type { Trip } from '@/lib/planner/types';
import type { LngLat, Vehicle } from '@/lib/types';
import { routesGeoJSON, stationsGeoJSON, tripGeoJSON, vehiclesGeoJSON } from './mapData';
import { BASE_STYLE, HIDDEN_BASE_LAYERS, NETWORK_LAYERS, ROUTE_LAYER_IDS, ROUTE_OPACITY, SOURCES } from './mapStyle';
import { useMarker } from './useMarker';
import styles from './TransitMap.module.css';

/** Ask the camera to frame these points. A new object means a new request. */
export interface CameraRequest {
  points: LngLat[];
}

interface Props {
  /** Null while the network downloads; the basemap loads meanwhile. */
  network: Network | null;
  origin: LngLat;
  originIsMe: boolean;
  destination: LngLat | null;
  places: Place[];
  trip: Trip | null;
  vehicles: Vehicle[];
  camera: CameraRequest | null;
  /** Height of UI covering the bottom of the map, for camera padding. */
  bottomInset: number;
  onTap: (at: LngLat) => void;
  onMoveOrigin: (at: LngLat) => void;
  onMoveDestination: (at: LngLat) => void;
  onPickPlace: (place: Place) => void;
}

export default function TransitMap(props: Props) {
  const { network, trip, vehicles, camera, bottomInset } = props;
  const container = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<MapLibreMap | null>(null);
  const onTap = useRef(props.onTap);
  onTap.current = props.onTap;

  // Create the map once, with the network layers.
  useEffect(() => {
    const m = new maplibregl.Map({
      container: container.current!,
      style: BASE_STYLE,
      center: props.origin,
      zoom: 14.5,
      minZoom: 10,
      maxZoom: 18,
      attributionControl: { compact: true },
      pitchWithRotate: false,
      dragRotate: false,
    });
    m.touchZoomRotate.disableRotation();
    m.on('click', (e) => onTap.current([e.lngLat.lng, e.lngLat.lat]));
    m.on('load', () => {
      HIDDEN_BASE_LAYERS.forEach((id) => m.setLayoutProperty(id, 'visibility', 'none'));
      const empty = { type: 'FeatureCollection' as const, features: [] };
      m.addSource(SOURCES.routes, { type: 'geojson', data: empty });
      m.addSource(SOURCES.stations, { type: 'geojson', data: empty });
      m.addSource(SOURCES.trip, { type: 'geojson', data: empty });
      m.addSource(SOURCES.vehicles, { type: 'geojson', data: empty });
      NETWORK_LAYERS.forEach((layer) => m.addLayer(layer));
      setMap(m);
    });
    return () => m.remove();
    // The map is created once; later prop changes are applied by the effects below.
  }, []);

  useEffect(() => {
    if (!map || !network) return;
    (map.getSource(SOURCES.routes) as GeoJSONSource).setData(routesGeoJSON(network));
    (map.getSource(SOURCES.stations) as GeoJSONSource).setData(stationsGeoJSON(network));
  }, [map, network]);

  // Selected trip: draw it and fade the rest of the network.
  useEffect(() => {
    if (!map || !network) return;
    (map.getSource(SOURCES.trip) as GeoJSONSource).setData(tripGeoJSON(network, trip));
    for (const id of ROUTE_LAYER_IDS) {
      map.setPaintProperty(id, 'line-opacity', trip ? ROUTE_OPACITY[id] * 0.25 : ROUTE_OPACITY[id]);
    }
  }, [map, network, trip]);

  useEffect(() => {
    if (!map || !network) return;
    (map.getSource(SOURCES.vehicles) as GeoJSONSource).setData(vehiclesGeoJSON(network, vehicles));
  }, [map, network, vehicles]);

  useEffect(() => {
    if (!map || !camera) return;
    const bounds = new maplibregl.LngLatBounds();
    camera.points.forEach((p) => bounds.extend(p));
    map.fitBounds(bounds, {
      padding: { top: 90, left: 48, right: 48, bottom: bottomInset + 48 },
      maxZoom: 16,
      duration: 600,
    });
    // Only a new request should move the camera, not a sheet resize.
  }, [map, camera]);

  useMarker({
    map,
    at: props.origin,
    className: props.originIsMe ? styles.me : styles.origin,
    draggable: true,
    onDragEnd: props.onMoveOrigin,
  });
  useMarker({
    map,
    at: props.destination,
    className: styles.destination,
    draggable: true,
    onDragEnd: props.onMoveDestination,
  });

  return (
    <div ref={container} className={styles.map}>
      {props.places.map((place) => (
        <PlaceMarker key={place.id} map={map} place={place} onPick={props.onPickPlace} />
      ))}
    </div>
  );
}

function PlaceMarker({ map, place, onPick }: { map: MapLibreMap | null; place: Place; onPick: (p: Place) => void }) {
  useMarker({ map, at: place.at, className: styles.place, onClick: () => onPick(place) });
  return null;
}
