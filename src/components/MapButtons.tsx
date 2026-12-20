import { LocateIcon, SearchIcon } from './icons';
import styles from './MapButtons.module.css';

interface Props {
  onSearch: () => void;
  onLocate: () => void;
  /** Highlights locate when the start pin has been moved away from you. */
  originMoved: boolean;
}

export function MapButtons({ onSearch, onLocate, originMoved }: Props) {
  return (
    <div className={styles.stack}>
      <button className={styles.button} onClick={onSearch} aria-label="Search for a destination">
        <SearchIcon />
      </button>
      <button
        className={`${styles.button} ${originMoved ? styles.attention : ''}`}
        onClick={onLocate}
        aria-label={originMoved ? 'Start from my location' : 'Show my location'}
      >
        <LocateIcon />
      </button>
    </div>
  );
}
