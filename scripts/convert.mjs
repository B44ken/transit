// Turns one GTFS feed into the app's network: routes, stops and stations.
//
// Each route is measured on one reference day, the same for the whole feed: the
// weekday with the most trips (routes that don't run then use their own
// busiest day). Measuring every route on a typical weekday keeps weekend
// replacement buses and holiday timetables out of the numbers.
//   • lines / boardAt — one polyline per distinct stop pattern, with the stops
//     along it (express patterns whose stops are a subset of another are dropped)
//   • speed           — median in-service speed over that day's trips, m/min
//   • headwayMin      — average gap between daytime departures (7 am–7 pm) in
//     the busier direction
//   • headsigns       — the most common headsign in each direction

import { hasTable, minutesOf, readTable } from './gtfs.mjs';

/** Points closer than this to the simplified line are dropped; invisible at street zoom. */
export const SIMPLIFY_M = 5;
const DAY_START = 7 * 60;
const DAY_END = 19 * 60;

export function convertFeed(feed, zip) {
  const routeRows = readTable(zip, 'routes.txt').filter((r) => feed.kinds[r.route_type]);
  const routeRowById = new Map(routeRows.map((r) => [r.route_id, r]));

  const stops = new Map(readTable(zip, 'stops.txt').map((s) => [s.stop_id, s]));
  const trips = readTable(zip, 'trips.txt').filter((t) => routeRowById.has(t.route_id));
  const datesOf = serviceDates(zip);
  const referenceDay = busiestWeekday(trips, datesOf);
  const runsOn = (trip, date) => datesOf.get(trip.service_id)?.has(date);
  const tripIds = new Set(trips.map((t) => t.trip_id));

  const stopTimes = new Map();
  for (const st of readTable(zip, 'stop_times.txt')) {
    if (!tripIds.has(st.trip_id)) continue;
    const list = stopTimes.get(st.trip_id) ?? [];
    list.push({ stop: st.stop_id, seq: Number(st.stop_sequence), arr: st.arrival_time, dep: st.departure_time });
    stopTimes.set(st.trip_id, list);
  }
  for (const list of stopTimes.values()) list.sort((a, b) => a.seq - b.seq);

  const shapes = new Map();
  for (const p of readTable(zip, 'shapes.txt')) {
    const list = shapes.get(p.shape_id) ?? [];
    list.push({ seq: Number(p.shape_pt_sequence), at: [Number(p.shape_pt_lon), Number(p.shape_pt_lat)] });
    shapes.set(p.shape_id, list);
  }
  const shapeLine = (id) => shapes.get(id)?.sort((a, b) => a.seq - b.seq).map((p) => p.at) ?? [];

  // Agencies re-issue route_ids per schedule period; the public name is stable.
  const tripsByRoute = new Map();
  for (const trip of trips) {
    const label = routeRowById.get(trip.route_id).route_short_name;
    tripsByRoute.set(label, [...(tripsByRoute.get(label) ?? []), trip]);
  }

  const routes = [];
  const served = new Map(); // stop_id → whether a rail route stops there
  for (const [label, routeTrips] of tripsByRoute) {
    const row = routeRowById.get(routeTrips[0].route_id);
    const kind = feed.kinds[row.route_type];
    const onReference = routeTrips.filter((t) => runsOn(t, referenceDay));
    const dayTrips = (onReference.length ? onReference : busiestDay(routeTrips, datesOf, runsOn)).filter(
      (t) => stopTimes.get(t.trip_id)?.length >= 2,
    );
    if (!dayTrips.length) continue;

    const patterns = stopPatterns(dayTrips, stopTimes);
    const lines = [];
    const boardAt = [];
    for (const { trip, stopIds } of patterns) {
      const shape = shapeLine(trip.shape_id);
      const stopPoints = stopIds.map((id) => lngLat(stops.get(id)));
      lines.push(simplify(shape.length >= 2 ? shape : stopPoints).map(roundLngLat));
      boardAt.push(stopPoints.map(roundLngLat));
      for (const id of stopIds) served.set(id, served.get(id) || kind === 'rail');
    }

    routes.push({
      id: `${feed.agency}-${label}`,
      agency: feed.agency,
      label,
      kind,
      name: row.route_long_name || label,
      color: `#${row.route_color || '888888'}`,
      textColor: `#${row.route_text_color || 'FFFFFF'}`,
      headsigns: headsigns(dayTrips),
      lines,
      boardAt,
      speed: Math.round(medianSpeed(dayTrips, stopTimes, shapeLine)),
      headwayMin: Math.round(headway(dayTrips, stopTimes)),
    });
  }

  const outStops = [];
  const stations = [];
  for (const [id, isRail] of served) {
    const s = stops.get(id);
    const [lon, lat] = roundLngLat(lngLat(s));
    if (isRail) stations.push({ name: s.stop_name, line: feed.agency, lon, lat });
    else outStops.push({ name: s.stop_name, lon, lat });
  }

  return { routes, stops: outStops, stations };
}

/** service_id → the dates (YYYYMMDD) it runs, from calendar.txt and calendar_dates.txt. */
function serviceDates(zip) {
  const dates = new Map();
  const add = (id, date) => (dates.get(id) ?? dates.set(id, new Set()).get(id)).add(date);
  const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
  for (const c of tryTable(zip, 'calendar.txt')) {
    for (let d = parseDate(c.start_date); d <= parseDate(c.end_date); d.setUTCDate(d.getUTCDate() + 1)) {
      if (c[WEEKDAYS[d.getUTCDay()]] === '1') add(c.service_id, formatDate(d));
    }
  }
  for (const e of tryTable(zip, 'calendar_dates.txt')) {
    if (e.exception_type === '1') add(e.service_id, e.date);
    else dates.get(e.service_id)?.delete(e.date);
  }
  return dates;
}

/** The Monday–Friday date with the most trips. */
function busiestWeekday(trips, datesOf) {
  const count = tripsPerDate(trips, datesOf);
  const weekdays = [...count].filter(([date]) => ![0, 6].includes(parseDate(date).getUTCDay()));
  return weekdays.sort((a, b) => b[1] - a[1])[0]?.[0];
}

/** A route's trips on its own busiest date, for routes absent on the reference day. */
function busiestDay(trips, datesOf, runsOn) {
  const [date] = [...tripsPerDate(trips, datesOf)].sort((a, b) => b[1] - a[1])[0] ?? [];
  return date ? trips.filter((t) => runsOn(t, date)) : [];
}

function tripsPerDate(trips, datesOf) {
  const count = new Map();
  for (const t of trips) for (const date of datesOf.get(t.service_id) ?? []) count.set(date, (count.get(date) ?? 0) + 1);
  return count;
}

const parseDate = (s) => new Date(Date.UTC(+s.slice(0, 4), +s.slice(4, 6) - 1, +s.slice(6, 8)));
const formatDate = (d) => d.toISOString().slice(0, 10).replaceAll('-', '');

/** calendar.txt and calendar_dates.txt are each optional in GTFS. */
const tryTable = (zip, name) => (hasTable(zip, name) ? readTable(zip, name) : []);

/** One representative trip per distinct stop sequence, ignoring direction and express subsets. */
function stopPatterns(trips, stopTimes) {
  const byKey = new Map();
  for (const trip of trips) {
    const stopIds = stopTimes.get(trip.trip_id).map((st) => st.stop);
    const forward = stopIds.join('>');
    const backward = [...stopIds].reverse().join('>');
    const key = forward < backward ? forward : backward;
    if (!byKey.has(key)) byKey.set(key, { trip, stopIds });
  }
  const patterns = [...byKey.values()];
  return patterns.filter(
    (p) =>
      !patterns.some((other) => {
        if (other === p || other.stopIds.length <= p.stopIds.length) return false;
        const set = new Set(other.stopIds);
        return p.stopIds.every((id) => set.has(id));
      }),
  );
}

/** Most common headsign per direction, without the "LW - " route prefix. */
function headsigns(trips) {
  const byDirection = new Map();
  for (const t of trips) {
    const counts = byDirection.get(t.direction_id) ?? new Map();
    counts.set(t.trip_headsign, (counts.get(t.trip_headsign) ?? 0) + 1);
    byDirection.set(t.direction_id, counts);
  }
  return [...byDirection.values()]
    .map((counts) => [...counts].sort((a, b) => b[1] - a[1])[0][0].replace(/^\S+\s+-\s+/, ''))
    .filter((h, i, all) => h && all.indexOf(h) === i);
}

function medianSpeed(trips, stopTimes, shapeLine) {
  const speeds = [];
  for (const trip of trips) {
    const times = stopTimes.get(trip.trip_id);
    const minutes = minutesOf(times.at(-1).arr) - minutesOf(times[0].dep);
    const metres = length(shapeLine(trip.shape_id));
    if (minutes > 0 && metres > 0) speeds.push(metres / minutes);
  }
  speeds.sort((a, b) => a - b);
  return speeds[Math.floor(speeds.length / 2)] ?? 300;
}

function headway(trips, stopTimes) {
  const starts = new Map();
  for (const t of trips) {
    const start = minutesOf(stopTimes.get(t.trip_id)[0].dep);
    starts.set(t.direction_id, [...(starts.get(t.direction_id) ?? []), start]);
  }
  const busiest = [...starts.values()].sort((a, b) => b.length - a.length)[0].sort((a, b) => a - b);
  const daytime = busiest.filter((m) => m >= DAY_START && m < DAY_END);
  if (daytime.length >= 2) return (DAY_END - DAY_START) / daytime.length;
  // Peak-only or sparse routes: the average gap across the day.
  if (busiest.length >= 2) return (busiest.at(-1) - busiest[0]) / (busiest.length - 1);
  return 120;
}

// --- geometry in metres around Toronto -------------------------------------

const M_PER_DEG_LAT = 110_574;
const M_PER_DEG_LON = 111_320 * Math.cos((43.7 * Math.PI) / 180);

const lngLat = (stop) => [Number(stop.stop_lon), Number(stop.stop_lat)];
const roundLngLat = ([lon, lat]) => [Math.round(lon * 1e5) / 1e5, Math.round(lat * 1e5) / 1e5];
const metres = (a, b) => Math.hypot((a[0] - b[0]) * M_PER_DEG_LON, (a[1] - b[1]) * M_PER_DEG_LAT);

function length(line) {
  let sum = 0;
  for (let i = 1; i < line.length; i++) sum += metres(line[i - 1], line[i]);
  return sum;
}

/** Douglas–Peucker: drop points within SIMPLIFY_M of the line through their neighbours. */
export function simplify(line) {
  if (line.length < 3) return line;
  const keep = new Uint8Array(line.length);
  keep[0] = keep[line.length - 1] = 1;
  const stack = [[0, line.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    let worst = -1;
    let worstDist = SIMPLIFY_M;
    for (let i = a + 1; i < b; i++) {
      const d = distanceToSegment(line[i], line[a], line[b]);
      if (d > worstDist) {
        worst = i;
        worstDist = d;
      }
    }
    if (worst >= 0) {
      keep[worst] = 1;
      stack.push([a, worst], [worst, b]);
    }
  }
  return line.filter((_, i) => keep[i]);
}

function distanceToSegment(p, a, b) {
  const [px, py] = [(p[0] - a[0]) * M_PER_DEG_LON, (p[1] - a[1]) * M_PER_DEG_LAT];
  const [bx, by] = [(b[0] - a[0]) * M_PER_DEG_LON, (b[1] - a[1]) * M_PER_DEG_LAT];
  const len2 = bx * bx + by * by;
  const t = len2 ? Math.max(0, Math.min(1, (px * bx + py * by) / len2)) : 0;
  return Math.hypot(px - t * bx, py - t * by);
}
