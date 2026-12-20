'use client';

import { useMemo, useState } from 'react';
import type { Network } from '@/lib/network';
import type { Place } from '@/lib/places';
import { searchDestinations, type SearchResult } from '@/lib/search';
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
};

/** The fallback for destinations you can't easily tap on the map. */
export function SearchScreen({ network, places, onPick, onClose }: Props) {
  const [query, setQuery] = useState('');
  const results = useMemo(() => searchDestinations(network, places, query), [network, places, query]);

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
          placeholder="Station, stop or intersection"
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
          <li key={`${r.kind}-${r.name}`}>
            <button className={styles.result} onClick={() => onPick(r)}>
              <span className={styles.name}>{r.name}</span>
              <span className={styles.kind}>{KIND_LABEL[r.kind]}</span>
            </button>
          </li>
        ))}
        {query.trim() && results.length === 0 && <li className={styles.none}>No matches</li>}
      </ul>
    </div>
  );
}
