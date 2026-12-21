// The GTFS feeds merged into the network, one entry per agency.
//
// `kinds` maps GTFS route_type to the app's route kinds; route types not
// listed are skipped.

export const FEEDS = [
  {
    id: 'go',
    agency: 'GO',
    url: 'https://assets.metrolinx.com/raw/upload/Documents/Metrolinx/Open%20Data/GO-GTFS.zip',
    kinds: { 2: 'rail', 3: 'bus' },
  },
];
