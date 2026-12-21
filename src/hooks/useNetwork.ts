'use client';

import { useEffect, useState } from 'react';
import { buildNetwork, type Network } from '@/lib/network';
import { decodeNetwork, type NetworkFile } from '@/lib/networkFile';

let loading: Promise<Network> | null = null;

const load = () =>
  (loading ??= fetch('/data/network.json')
    .then((r) => r.json() as Promise<NetworkFile>)
    .then((file) => buildNetwork(decodeNetwork(file))));

/** The transit network, loaded once per page. Null until ready. */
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
