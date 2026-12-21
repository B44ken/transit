'use client';

import dynamic from 'next/dynamic';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { toXY } from '@/lib/geo';
import { placeName } from '@/lib/network';
import { rankPlaces, type Place } from '@/lib/places';
import type { SearchResult } from '@/lib/search';
import type { LngLat } from '@/lib/types';
import { useJourney } from '@/hooks/useJourney';
import { useLocation } from '@/hooks/useLocation';
import { useNetwork } from '@/hooks/useNetwork';
import { usePlaces } from '@/hooks/usePlaces';
import { useTrips } from '@/hooks/useTrips';
import { useVehicles } from '@/hooks/useVehicles';
import { BottomSheet } from './BottomSheet';
import { MapButtons } from './MapButtons';
import { SearchScreen } from './SearchScreen';
import type { CameraRequest } from './map/TransitMap';
import { NearbyPanel } from './panels/NearbyPanel';
import { NearbyHeader, TripHeader } from './panels/SheetHeaders';
import { TripPanel } from './panels/TripPanel';
import styles from './TransitApp.module.css';

// MapLibre needs the browser, so the map is client-only.
const TransitMap = dynamic(() => import('./map/TransitMap'), { ssr: false });

export function TransitApp() {
  const network = useNetwork();
  const vehicles = useVehicles();
  const location = useLocation();
  const { places, record } = usePlaces();

  // The last search pick, so B keeps the name it was found by until it moves.
  const [picked, setPicked] = useState<SearchResult | null>(null);
  const nameOf = useCallback(
    (at: LngLat) => {
      if (picked && picked.at[0] === at[0] && picked.at[1] === at[1]) return picked.name;
      return (network && placeName(network, toXY(at))) ?? 'Dropped pin';
    },
    [network, picked],
  );
  const learn = useCallback((at: LngLat) => record(at, nameOf(at)), [record, nameOf]);
  const journey = useJourney(location.position, learn);
  const trips = useTrips(journey.origin, journey.destination);

  const [selectedTrip, setSelectedTrip] = useState(0);
  const [searchOpen, setSearchOpen] = useState(false);
  const [camera, setCamera] = useState<CameraRequest | null>(null);
  const [sheetHeight, setSheetHeight] = useState(0);

  // A new A or B means a new set of trips; start from the best one.
  useEffect(() => setSelectedTrip(0), [journey.origin, journey.destination]);

  // Recentre when your real location first arrives (not on every GPS update).
  useEffect(() => {
    if (location.status === 'located') setCamera({ points: [location.position] });
  }, [location.status]);

  const likelyPlaces = useMemo(
    () => rankPlaces(places, Date.now(), 3, journey.origin),
    [places, journey.origin],
  );

  /** Set B somewhere off-screen (place or search) and frame the trip. */
  const goTo = (at: LngLat) => {
    journey.setDestination(at);
    setCamera({ points: [journey.origin, at] });
  };

  const locate = () => {
    journey.resetOrigin();
    setCamera({ points: [location.position] });
  };

  const trip = trips.status === 'ready' ? (trips.trips[selectedTrip] ?? null) : null;

  return (
    <main className={styles.app}>
      <TransitMap
        network={network}
        origin={journey.origin}
        originIsMe={journey.originIsMe}
        destination={journey.destination}
        places={journey.destination ? [] : likelyPlaces}
        trip={trip}
        vehicles={vehicles.list}
        camera={camera}
        bottomInset={sheetHeight}
        onTap={journey.setDestination}
        onMoveOrigin={journey.moveOrigin}
        onMoveDestination={journey.setDestination}
        onPickPlace={(place: Place) => goTo(place.at)}
      />

      {/* The map loads its tiles while the network downloads. */}
      {!network && <div className={styles.loading}>Loading the network…</div>}

      {network && (
        <>
          <MapButtons onSearch={() => setSearchOpen(true)} onLocate={locate} originMoved={!journey.originIsMe} />

          {journey.destination ? (
            <BottomSheet
              key="trip"
              onHeightChange={setSheetHeight}
              header={
                <TripHeader
                  from={journey.originIsMe ? 'your location' : nameOf(journey.origin)}
                  to={nameOf(journey.destination)}
                  onSwap={journey.swap}
                  onClear={journey.clearDestination}
                />
              }
            >
              <TripPanel
                network={network}
                state={trips}
                vehicles={vehicles}
                selected={selectedTrip}
                onSelect={setSelectedTrip}
              />
            </BottomSheet>
          ) : (
            <BottomSheet
              key="nearby"
              onHeightChange={setSheetHeight}
              header={
                <NearbyHeader
                  placeName={nameOf(journey.origin)}
                  isMe={journey.originIsMe}
                  feed={vehicles.status}
                />
              }
            >
              <NearbyPanel
                network={network}
                at={journey.origin}
                vehicles={vehicles}
                places={likelyPlaces}
                onPickPlace={(place) => goTo(place.at)}
              />
            </BottomSheet>
          )}

          {searchOpen && (
            <SearchScreen
              network={network}
              places={places}
              onClose={() => setSearchOpen(false)}
              onPick={(result: SearchResult) => {
                setSearchOpen(false);
                setPicked(result);
                goTo(result.at);
              }}
            />
          )}
        </>
      )}
    </main>
  );
}
