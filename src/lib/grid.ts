import type { XY } from './types';
import { distance } from './geo';

/** Uniform spatial hash for "what's within r metres of p" queries. */
export class Grid<T> {
  private cells = new Map<number, { at: XY; item: T }[]>();

  constructor(private readonly cellSize: number) {}

  insert(at: XY, item: T): void {
    const key = this.key(Math.floor(at[0] / this.cellSize), Math.floor(at[1] / this.cellSize));
    let cell = this.cells.get(key);
    if (!cell) this.cells.set(key, (cell = []));
    cell.push({ at, item });
  }

  /** Items within `radius` of `p`, nearest first. */
  near(p: XY, radius: number): { item: T; dist: number }[] {
    const out: { item: T; dist: number }[] = [];
    const span = Math.ceil(radius / this.cellSize);
    const cx = Math.floor(p[0] / this.cellSize);
    const cy = Math.floor(p[1] / this.cellSize);
    for (let x = cx - span; x <= cx + span; x++) {
      for (let y = cy - span; y <= cy + span; y++) {
        for (const entry of this.cells.get(this.key(x, y)) ?? []) {
          const dist = distance(entry.at, p);
          if (dist <= radius) out.push({ item: entry.item, dist });
        }
      }
    }
    return out.sort((a, b) => a.dist - b.dist);
  }

  /** One number per cell: cell indices stay well under 500,000 across the region. */
  private key(x: number, y: number): number {
    return x * 1_000_000 + y;
  }
}
