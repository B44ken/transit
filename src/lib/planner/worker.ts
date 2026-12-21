/// <reference lib="webworker" />
// Runs the trip planner off the main thread so dragging pins stays smooth.

import { buildNetwork, type Network } from '../network';
import { decodeNetwork, type NetworkFile } from '../networkFile';
import type { PlanRequest, PlanResponse } from './client';
import { planTrips } from './plan';

let network: Promise<Network> | null = null;

const loadNetwork = () =>
  (network ??= fetch('/data/network.json')
    .then((r) => r.json() as Promise<NetworkFile>)
    .then((file) => buildNetwork(decodeNetwork(file))));

self.onmessage = async ({ data }: MessageEvent<PlanRequest>) => {
  let response: PlanResponse;
  try {
    const trips = planTrips(await loadNetwork(), data.from, data.to, { night: data.night });
    response = { id: data.id, trips };
  } catch (err) {
    response = { id: data.id, error: String(err) };
  }
  self.postMessage(response);
};
