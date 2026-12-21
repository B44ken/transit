import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { bearing, nearestOnPolyline, polyline, slice, toLngLat, toXY } from './geo';
import { groupVehicles, nearbyDepartures } from './departures';
import { headsignFor, shortHeadsign } from './headsign';
import { buildNetwork, placeName } from './network';
import { decodeNetwork, type NetworkFile } from './networkFile';
import { planTrips } from './planner/plan';
import { rides } from './planner/types';
import { rankPlaces, recordVisit } from './places';
import { searchDestinations } from './search';
import type { LngLat, NetworkData, Vehicle } from './types';

const net = buildNetwork(
  decodeNetwork(
    JSON.parse(readFileSync(new URL('../../public/data/network.json', import.meta.url), 'utf8')) as NetworkFile,
  ),
);

const UNION: LngLat = [-79.3806, 43.6453];
const SPADINA_BLOOR: LngLat = [-79.4037, 43.6672];
const KING_SPADINA: LngLat = [-79.3958, 43.6455];

describe('geo', () => {
  it('round-trips coordinates', () => {
    const [lon, lat] = toLngLat(toXY(UNION));
    expect(lon).toBeCloseTo(UNION[0], 6);
    expect(lat).toBeCloseTo(UNION[1], 6);
  });

  it('measures along a polyline', () => {
    const line = polyline([[0, 0], [100, 0], [100, 100]]);
    expect(line.length).toBe(200);
    const hit = nearestOnPolyline(line, [150, 50]);
    expect(hit.along).toBe(150);
    expect(hit.dist).toBe(50);
    expect(slice(line, 150, 50)).toEqual([[100, 50], [100, 0], [50, 0]]);
  });

  it('computes compass bearings', () => {
    expect(bearing([0, 0], [0, 10])).toBe(0);
    expect(bearing([0, 0], [10, 0])).toBe(90);
  });
});

describe('network', () => {
  it('names places after the nearest station', () => {
    expect(placeName(net, toXY(UNION))).toBe('Union Station');
  });

  it('matches headsigns to travel direction', () => {
    expect(shortHeadsign('Line 1 (Yonge-University) towards Finch Station')).toBe('Finch');
    const line1 = net.routeById.get('1')!;
    // Heading north on Yonge from King → Finch
    expect(headsignFor(net, line1, toXY([-79.3779, 43.6489]), 0)).toBe('Finch');
  });
});

describe('departures', () => {
  it('lists subway as frequent when there is no live feed', () => {
    const deps = nearbyDepartures(net, toXY(UNION), null);
    const subway = deps.filter((d) => d.route.kind === 'subway');
    expect(subway.length).toBeGreaterThan(0);
    expect(subway.every((d) => d.arrival.kind === 'frequent')).toBe(true);
  });

  it('turns an approaching vehicle into an ETA', () => {
    // A 504 streetcar ~1 km west of King & Spadina, heading east.
    const vehicle: Vehicle = { id: 'v1', routeId: '504', lon: -79.4083, lat: 43.6433, heading: 70, ageSec: 0 };
    const deps = nearbyDepartures(net, toXY(KING_SPADINA), groupVehicles([vehicle]));
    const king = deps.find((d) => d.route.id === '504');
    expect(king?.arrival.kind).toBe('live');
    if (king?.arrival.kind === 'live') expect(king.arrival.minutes[0]).toBeGreaterThan(1);
    // Routes with no vehicles in a live feed aren't running, so they're hidden.
    expect(deps.some((d) => d.route.kind === 'bus')).toBe(false);
  });
});

describe('planner', () => {
  it('finds a transit trip between two subway stations', () => {
    const trips = planTrips(net, UNION, SPADINA_BLOOR);
    expect(trips.length).toBeGreaterThan(0);
    const best = trips[0];
    expect(rides(best).length).toBeGreaterThan(0);
    expect(best.minutes).toBeGreaterThan(8);
    expect(best.minutes).toBeLessThan(40);
  });

  it('walks when the destination is around the corner', () => {
    const [best] = planTrips(net, UNION, [-79.3815, 43.6465]);
    expect(best.legs.every((l) => l.kind === 'walk')).toBe(true);
  });
});

describe('places', () => {
  it('merges nearby visits and ranks frequent places first', () => {
    const now = Date.UTC(2026, 0, 15, 17);
    let places = recordVisit([], UNION, 'Union', now - 1000);
    places = recordVisit(places, [-79.3807, 43.6454], 'Union again', now - 500);
    places = recordVisit(places, SPADINA_BLOOR, 'Spadina', now - 200);
    expect(places).toHaveLength(2);
    expect(rankPlaces(places, now)[0].name).toBe('Union');
    expect(rankPlaces(places, now, 3, UNION).map((p) => p.name)).toEqual(['Spadina']);
  });
});

describe('search', () => {
  it('finds stations before stops and needs every word', () => {
    const results = searchDestinations(net, [], 'spadina');
    expect(results[0]).toMatchObject({ name: 'Spadina Station', kind: 'station' });
    expect(searchDestinations(net, [], 'king bathurst').every((r) => /king/i.test(r.name) && /bathurst/i.test(r.name))).toBe(true);
  });
});
