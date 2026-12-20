'use client';

import { useEffect, useMemo, useState } from 'react';
import type { Network } from '@/lib/network';
import type { Place } from '@/lib/places';
import { geocode, searchDestinations, type SearchResult } from '@/lib/search';
import { BackIcon } from './icons';
import styles from './SearchScreen.module.css';

interface Props {
  network: Network;
  places: Place[];
  onPick: (result: SearchResult) => void;
  onClose: () => void;
}

const KIND_LABEL: Record<SearchResult['kind'], string> = {
  place: 'Your place',
  station: 'Subway station',
  stop: 'Stop',
  address: 'Address',
};

const GEOCODE_DELAY_MS = 250;

/** The fallback for destinations you can't easily tap on the map. */
export function SearchScreen({ network, places, onPick, onClose }: Props) {
  const [query, setQuery] = useState('');
  const local = useMemo(() => searchDestinations(network, places, query), [network, places, query]);
  /** Null while a lookup is pending. */
  const [addresses, setAddresses] = useState<SearchResult[] | null>([]);
  const [geocodeFailed, setGeocodeFailed] = useState(false);

  // Look the query up as an address once typing pauses; a newer query cancels the older one.
  useEffect(() => {
    setGeocodeFailed(false);
    const q = query.trim();
    setAddresses(q.length < 3 ? [] : null);
    if (q.length < 3) return;
    const abort = new AbortController();
    const timer = setTimeout(() => {
      geocode(q, abort.signal).then(setAddresses, (err: Error) => {
        if (err.name === 'AbortError') return;
        setAddresses([]);
        setGeocodeFailed(true);
      });
    }, GEOCODE_DELAY_MS);
    return () => {
      clearTimeout(timer);
      abort.abort();
    };
  }, [query]);

  const results = [...local, ...(addresses ?? [])];

  return (
    <div className={styles.screen} role="dialog" aria-label="Search">
      <div className={styles.bar}>
        <button className={styles.back} onClick={onClose} aria-label="Back">
          <BackIcon />
        </button>
        <input
          className={styles.input}
          autoFocus
          type="search"
          placeholder="Address, place, station or stop"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') onClose();
            if (e.key === 'Enter' && results[0]) onPick(results[0]);
          }}
        />
      </div>
      <ul className={styles.results}>
        {results.map((r) => (
          <li key={`${r.kind}-${r.name}-${r.at.join()}`}>
            <button className={styles.result} onClick={() => onPick(r)}>
              <span className={styles.name}>{r.name}</span>
              <span className={styles.kind}>{r.detail || KIND_LABEL[r.kind]}</span>
            </button>
          </li>
        ))}
        {geocodeFailed && <li className={styles.none}>Address search is unavailable right now</li>}
        {query.trim() && results.length === 0 && addresses && !geocodeFailed && <li className={styles.none}>No matches</li>}
      </ul>
    </div>
  );
}
