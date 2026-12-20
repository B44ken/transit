'use client';

import { useEffect, useRef } from 'react';
import maplibregl, { type Map as MapLibreMap } from 'maplibre-gl';
import type { LngLat } from '@/lib/types';

interface MarkerOptions {
  map: MapLibreMap | null;
  /** Hidden when null. */
  at: LngLat | null;
  className: string;
  draggable?: boolean;
  onDragEnd?: (at: LngLat) => void;
  onClick?: () => void;
}

/** A DOM marker kept in sync with React props. */
export function useMarker({ map, at, className, draggable = false, onDragEnd, onClick }: MarkerOptions): void {
  const marker = useRef<maplibregl.Marker | null>(null);
  // MapLibre owns the marker element's classes, so we style a child instead.
  const face = useRef<HTMLDivElement | null>(null);
  const handlers = useRef({ onDragEnd, onClick });
  handlers.current = { onDragEnd, onClick };

  const visible = map !== null && at !== null;

  useEffect(() => {
    if (!map || !visible) return;
    const element = document.createElement('div');
    face.current = element.appendChild(document.createElement('div'));
    element.addEventListener('click', (e) => {
      if (!handlers.current.onClick) return;
      e.stopPropagation(); // don't also count as a map tap
      handlers.current.onClick();
    });
    const m = new maplibregl.Marker({ element, draggable }).setLngLat([0, 0]).addTo(map);
    m.on('dragend', () => {
      const { lng, lat } = m.getLngLat();
      handlers.current.onDragEnd?.([lng, lat]);
    });
    marker.current = m;
    return () => {
      m.remove();
      marker.current = null;
    };
  }, [map, visible, draggable]);

  useEffect(() => {
    if (marker.current && at) marker.current.setLngLat(at);
  }, [at, visible]);

  useEffect(() => {
    if (face.current) face.current.className = className;
  }, [className, visible]);
}
