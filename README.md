# Transit

A Toronto transit app (TTC and GO) built around doing as little as possible:

- **Open it** → departures near you, plus your usual places with live trip times. No taps.
- **Tap the map** → that's your destination (B). Tap again to move it.
- **Drag** either pin to adjust. Your start (A) follows you until you drag it; the locate button snaps it back.
- **Search** (top right) finds your places, stations, stops, and any Toronto address or landmark
  (via Photon, an OpenStreetMap geocoder).

B clears itself when you arrive or when you come back to the app after 30 minutes.
Places are learned: keep a destination for 20 seconds and it counts as a visit.

## Run

```sh
npm install
npm run dev        # http://localhost:3000
npm test           # core logic (geometry, planner, departures, places, search)
npm run typecheck
npm run build      # static export into dist/
```

Deployed by pushing `main`: the git-connected Cloudflare Pages project `transit` builds it to
https://transit.boratto.ca.

## Layout

```
src/
  app/
    page.tsx, layout.tsx, globals.css
  lib/                      plain TypeScript, no React — all the logic lives here
    geo.ts                  projection to metres, polyline maths
    network.ts              indexes routes/stops/stations; "what's near here"
    departures.ts           nearby departures and live ETAs from vehicle positions
    headsign.ts             which direction a vehicle/trip is heading
    planner/                trip planner (graph + Dijkstra), run in a Web Worker
    places.ts               learned destinations and their ranking
    search.ts               destination search: local network, plus Photon for addresses
public/sw.js                service worker: repeat visits load from the device
functions/api/vehicles.ts   Pages Function: slimmed, edge-cached TTC vehicle positions
  hooks/                    one concern each: network, vehicles, location, trips, places, journey
  components/
    TransitApp.tsx          app state and layout
    map/                    MapLibre map, layers and markers
    panels/                 sheet contents: nearby board, trip answer
    BottomSheet.tsx         the one draggable sheet
scripts/
  build-data.mjs            regenerates public/data/network.json: TTC export + every GTFS feed
  feeds.mjs                 the GTFS feeds to merge (one entry per agency)
  gtfs.mjs                  downloads a feed (cached in scripts/cache) and reads its tables
  convert.mjs               one feed → routes with stops, measured speed and frequency
```

## Data

`public/data/network.json` holds route shapes, stops and subway stations, derived from the
TTC's GTFS feed (via the original prototype's export in `scripts/source/`). Run
`npm run build:data` to regenerate it.

Other agencies come from their GTFS feeds, listed in `scripts/feeds.mjs` (so far GO Transit).
Each route is measured on the feed's busiest weekday: its stop patterns, median speed and
daytime headway. These routes are boarded only at their stops, and show "about every N min"
until live data is wired in. Delete `scripts/cache/<feed>.zip` to pull a fresh feed.

Live positions come from the public umoiq (NextBus) feed, through `functions/api/vehicles.ts`,
which slims it from ~120 KB to what the app needs and caches it at the edge for 10 s. Locally,
`npx wrangler pages dev dist` serves the function too. ETAs are estimated from where each
vehicle is and how fast that mode usually moves. When the feed is down the app says so: subway
shows "every few min" and surface routes show "no live times", never invented countdowns.

## Known gaps

- No GTFS schedules, so there are no timetabled departures — only live or "frequent".
- The planner uses typical waits per mode, not real headways.
- Places are stored on the device only.
- Map tiles are OpenFreeMap's dark style (free, no key).
