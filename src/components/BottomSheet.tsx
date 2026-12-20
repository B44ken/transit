'use client';

import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import styles from './BottomSheet.module.css';

export type Snap = 'peek' | 'full';

interface Props {
  header: ReactNode;
  children: ReactNode;
  /** Reports the visible height, so the map can keep pins clear of the sheet. */
  onHeightChange?: (px: number) => void;
}

const PEEK = 0.42;
const FULL = 0.88;
const TAP_PX = 6;

/**
 * The one sheet the app uses. Drag the header between two heights (peek and
 * full) or tap it to toggle. It never closes: it always shows something.
 */
export function BottomSheet({ header, children, onHeightChange }: Props) {
  const [snap, setSnap] = useState<Snap>('peek');
  const [viewport, setViewport] = useState(800);
  const [dragPx, setDragPx] = useState<number | null>(null);
  const drag = useRef<{ startY: number; startHeight: number; moved: number } | null>(null);

  useEffect(() => {
    const measure = () => setViewport(window.innerHeight);
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, []);

  const snapHeight = viewport * (snap === 'peek' ? PEEK : FULL);
  const height = dragPx ?? snapHeight;

  useEffect(() => {
    onHeightChange?.(snapHeight);
  }, [snapHeight, onHeightChange]);

  const onPointerDown = (e: PointerEvent) => {
    if ((e.target as HTMLElement).closest('button')) return; // let header buttons work
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { startY: e.clientY, startHeight: height, moved: 0 };
  };

  const onPointerMove = (e: PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const dy = e.clientY - d.startY;
    d.moved = Math.max(d.moved, Math.abs(dy));
    if (d.moved < TAP_PX) return;
    setDragPx(Math.min(viewport * FULL, Math.max(viewport * PEEK * 0.6, d.startHeight - dy)));
  };

  const onPointerUp = () => {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    if (d.moved < TAP_PX) {
      setSnap((s) => (s === 'peek' ? 'full' : 'peek'));
    } else if (dragPx != null) {
      const middle = (viewport * (PEEK + FULL)) / 2;
      setSnap(dragPx > middle ? 'full' : 'peek');
    }
    setDragPx(null);
  };

  return (
    <section
      className={styles.sheet}
      style={{ height, transition: dragPx == null ? undefined : 'none' }}
      aria-label="Details"
    >
      <div
        className={styles.header}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        <div className={styles.grabber} />
        {header}
      </div>
      <div className={styles.body}>{children}</div>
    </section>
  );
}
