// Builds public/data/network.json: the TTC from the prototype's export in
// scripts/source, plus every GTFS feed in feeds.mjs (downloaded into
// scripts/cache; delete a zip there to refresh that feed).
//
// TTC source files (exported from the original prototype, itself derived from
// the TTC's GTFS feed):
//   routes.json   – route geometry in Web Mercator pixels at zoom 13
//   stops.json    – every surface stop, same coordinate space
//   stations.json – subway stations in lat/lon
//
// Output is plain lat/lon so nothing downstream has to know about the old
// projection.

import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { encodeNetwork } from '../src/lib/networkFile.ts';
import { convertFeed, simplify } from './convert.mjs';
import { FEEDS } from './feeds.mjs';
import { fetchFeed } from './gtfs.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const read = (name) => JSON.parse(readFileSync(join(here, 'source', name), 'utf8'));

const WORLD = 256 * 2 ** 13;

/** Mercator pixel → [lon, lat], rounded to ~1 m. */
function unproject([x, y]) {
  const lon = (x / WORLD) * 360 - 180;
  const lat = (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / WORLD))) * 180) / Math.PI;
  return [round(lon), round(lat)];
}

const round = (n) => Math.round(n * 1e5) / 1e5;

const COLOR_VARS = {
  'var(--white-veh)': '#f4f4f4',
  'var(--red)': '#da291c',
};

const routes = read('routes.json').map((r) => ({
  id: r.i,
  agency: 'TTC',
  label: r.g,
  kind: r.k,
  name: r.t,
  color: COLOR_VARS[r.c] ?? r.c,
  textColor: r.n,
  headsigns: Object.keys(r.h ?? {})
    .sort()
    .map((k) => r.h[k]),
  lines: r.s.map((segment) => simplify(segment.map(unproject))),
}));

const stops = read('stops.json').map((s) => ({
  name: s.n,
  lon: unproject([s.x, s.y])[0],
  lat: unproject([s.x, s.y])[1],
}));

const stations = read('stations.json').map((s) => ({
  name: s.name,
  line: s.line,
  lon: round(s.lon),
  lat: round(s.lat),
}));

const network = { routes, stops, stations };
for (const feed of FEEDS) {
  const part = convertFeed(feed, await fetchFeed(feed, join(here, 'cache')));
  console.log(`${feed.agency}: ${part.routes.length} routes, ${part.stops.length} stops, ${part.stations.length} stations`);
  for (const key of Object.keys(network)) network[key].push(...part[key]);
}

const out = join(here, '..', 'public', 'data', 'network.json');
writeFileSync(out, JSON.stringify(encodeNetwork(network)));
console.log(`wrote ${routes.length} routes, ${stops.length} stops, ${stations.length} stations → ${out}`);
