import type { LngLat } from '../types';
import type { Trip } from './types';

export interface PlanRequest {
  id: number;
  from: LngLat;
  to: LngLat;
  night: boolean;
}

export type PlanResponse = { id: number; trips: Trip[] } | { id: number; error: string };

let worker: Worker | null = null;
let nextId = 0;
const pending = new Map<number, { resolve: (t: Trip[]) => void; reject: (e: Error) => void }>();

// Results keyed by ~10 m rounded endpoints, so GPS jitter and repeated place
// rows don't replan.
const cache = new Map<string, Promise<Trip[]>>();
const CACHE_SIZE = 40;

function getWorker(): Worker {
  if (worker) return worker;
  worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
  worker.onmessage = ({ data }: MessageEvent<PlanResponse>) => {
    const request = pending.get(data.id);
    if (!request) return;
    pending.delete(data.id);
    if ('error' in data) request.reject(new Error(data.error));
    else request.resolve(data.trips);
  };
  return worker;
}

export function requestPlan(from: LngLat, to: LngLat, night: boolean): Promise<Trip[]> {
  const key = [...from, ...to].map((n) => n.toFixed(4)).join(',') + (night ? 'n' : '');
  const cached = cache.get(key);
  if (cached) return cached;

  const id = nextId++;
  const promise = new Promise<Trip[]>((resolve, reject) => {
    pending.set(id, { resolve, reject });
    getWorker().postMessage({ id, from, to, night } satisfies PlanRequest);
  });
  promise.catch(() => cache.delete(key));

  cache.set(key, promise);
  if (cache.size > CACHE_SIZE) cache.delete(cache.keys().next().value!);
  return promise;
}
