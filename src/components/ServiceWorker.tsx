'use client';

import { useEffect } from 'react';

/** Registers public/sw.js, which serves repeat visits from the device. Production only. */
export function ServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV === 'production' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js');
    }
  }, []);
  return null;
}
