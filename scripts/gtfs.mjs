// Reading GTFS feeds: download a feed's zip once, then read its tables.

import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/** Path of the feed's zip in `cacheDir`, downloading it if missing. */
export async function fetchFeed(feed, cacheDir) {
  mkdirSync(cacheDir, { recursive: true });
  const zip = join(cacheDir, `${feed.id}.zip`);
  if (!existsSync(zip)) {
    const res = await fetch(feed.url);
    if (!res.ok) throw new Error(`${feed.id}: ${feed.url} returned ${res.status}`);
    writeFileSync(zip, Buffer.from(await res.arrayBuffer()));
  }
  return zip;
}

/** Whether the feed has a table; some (calendar.txt, calendar_dates.txt) are optional. */
export function hasTable(zip, name) {
  return execFileSync('unzip', ['-Z1', zip], { encoding: 'utf8' }).split('\n').includes(name);
}

/** Rows of one table (e.g. 'stops.txt') as objects keyed by column name. */
export function readTable(zip, name) {
  const text = execFileSync('unzip', ['-p', zip, name], { maxBuffer: 1 << 30, encoding: 'utf8' });
  const [header, ...rows] = parseCsv(text.replace(/^\uFEFF/, ''));
  return rows
    .filter((row) => row.length > 1 || row[0] !== '')
    .map((row) => Object.fromEntries(header.map((key, i) => [key, row[i] ?? ''])));
}

/** RFC 4180 CSV: quoted fields may hold commas, newlines and doubled quotes. */
function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') field += text[i++];
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') {
      row.push(field);
      field = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else field += c;
  }
  if (field !== '' || row.length) rows.push([...row, field]);
  return rows;
}

/** "25:10:00" → minutes after midnight of the service day (GTFS allows > 24 h). */
export function minutesOf(time) {
  const [h, m, s] = time.split(':').map(Number);
  return h * 60 + m + s / 60;
}
