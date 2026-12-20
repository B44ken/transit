import type { Route } from '@/lib/types';
import styles from './RouteBadge.module.css';

/** A route's number in its colour. Subway lines are round. */
export function RouteBadge({ route, size = 'md' }: { route: Route; size?: 'sm' | 'md' }) {
  return (
    <span
      className={`${styles.badge} ${styles[size]} ${route.kind === 'subway' ? styles.subway : ''}`}
      style={{ background: route.color, color: route.textColor }}
      aria-label={route.kind === 'subway' ? `Line ${route.label}` : `Route ${route.label}`}
    >
      {route.label}
    </span>
  );
}
