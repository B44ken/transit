'use client';

import { useEffect, useState } from 'react';
import { buildNetwork, type Network } from '@/lib/network';
import type { NetworkData } from '@/lib/types';

let loading: Promise<Network> | null = null;

const load = () =>
  (loading ??= fetch('/data/network.json')
    .then((r) => r.json() as Promise<NetworkData>)
    .then(buildNetwork));

/** The TTC network, loaded once per page. Null until ready. */
export function useNetwork(): Network | null {
  const [network, setNetwork] = useState<Network | null>(null);
  useEffect(() => {
    let alive = true;
    load().then((n) => alive && setNetwork(n));
    return () => {
      alive = false;
    };
  }, []);
  return network;
}
