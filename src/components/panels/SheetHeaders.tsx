import type { FeedStatus } from '@/hooks/useVehicles';
import { CloseIcon, SwapIcon } from '../icons';
import styles from './panels.module.css';

const FEED_LABEL: Record<FeedStatus, string> = {
  loading: 'Connecting…',
  live: 'Live',
  offline: 'Live times unavailable',
};

export function NearbyHeader({ placeName, isMe, feed }: { placeName: string | null; isMe: boolean; feed: FeedStatus }) {
  return (
    <div className={styles.header}>
      <div className={styles.headerText}>
        <div className={styles.title}>{isMe ? 'Near you' : 'Near pin'}</div>
        <div className={styles.subtitle}>
          <span className={styles.feedDot} data-status={feed} />
          {FEED_LABEL[feed]}
          {placeName && ` · ${placeName}`}
        </div>
      </div>
    </div>
  );
}

interface TripHeaderProps {
  from: string;
  to: string;
  onSwap: () => void;
  onClear: () => void;
}

export function TripHeader({ from, to, onSwap, onClear }: TripHeaderProps) {
  return (
    <div className={styles.header}>
      <div className={styles.headerText}>
        <div className={styles.title}>To {to}</div>
        <div className={styles.subtitle}>From {from}</div>
      </div>
      <button className={styles.iconButton} onClick={onSwap} aria-label="Swap start and destination">
        <SwapIcon />
      </button>
      <button className={styles.iconButton} onClick={onClear} aria-label="Clear destination">
        <CloseIcon />
      </button>
    </div>
  );
}
