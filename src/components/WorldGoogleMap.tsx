import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AdvancedMarker,
  Map as GoogleMap,
  MapMouseEvent,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import {
  Bike,
  Car,
  Compass,
  Loader2,
  LocateFixed,
  MapPin,
  Navigation,
  RefreshCw,
  Trash2,
  Truck,
  Wifi,
  WifiOff,
} from 'lucide-react';
import {
  ActiveRide,
  CityLocation,
  DeviceLocationInfo,
  GpsTrailPoint,
  LocationStatus,
  MapTypeChoice,
  VehicleId,
  WorldRegionPreset,
} from '../types/ride';
import { PAKISTAN_MAP_HUBS } from '../data/mockData';
import { formatDevicePlaceLabel } from '../utils/deviceLocation';
import { haversineDistanceKm } from '../utils/fare';

interface WorldGoogleMapProps {
  presets: WorldRegionPreset[];
  activePresetId: string;
  onSelectPreset: (preset: WorldRegionPreset) => void;
  pickup: CityLocation;
  drop: CityLocation;
  selectionTarget: 'pickup' | 'drop';
  onSetSelectionTarget: (target: 'pickup' | 'drop') => void;
  onMapClickLocation: (lat: number, lng: number, target: 'pickup' | 'drop') => void;
  selectedVehicle: VehicleId;
  activeRide: ActiveRide | null;
  distanceKm: number;
  durationMin: number;
  isBidding: boolean;
  onRouteComputed?: (distanceKm: number, durationMin: number) => void;
  userLocation: { lat: number; lng: number } | null;
  userLocationInfo: DeviceLocationInfo | null;
  locationStatus: LocationStatus;
  locationStatusMessage: string;
  isOnline: boolean;
  liveTracking: boolean;
  followDevice: boolean;
  gpsTrail: GpsTrailPoint[];
  gpsDistanceKm: number;
  onStartLiveGps: () => void;
  onStopLiveGps: () => void;
  onToggleFollowDevice: () => void;
  onClearGpsTrail: () => void;
  onSyncPickupToDevice?: () => void;
  gpsFixCount?: number;
  onUserPanMap?: () => void;
  locatingDevice: boolean;
  onLocateMe: () => void;
  focusCamera: { center: { lat: number; lng: number }; zoom: number; key: string } | null;
}

type ComputeRoutesPromise = ReturnType<typeof google.maps.routes.Route.computeRoutes>;

function isQuotaError(err: unknown): boolean {
  const msg = String(err ?? '');
  return (
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('OVER_QUERY_LIMIT') ||
    msg.includes('QuotaExceeded') ||
    msg.includes('429')
  );
}

interface RouteOverlayControllerProps {
  origin: { lat: number; lng: number };
  destination: { lat: number; lng: number };
  suppressAutoFit?: boolean;
  onRouteComputed?: (distanceKm: number, durationMin: number) => void;
  onRoutePathReady?: (path: Array<{ lat: number; lng: number }>) => void;
}

function RouteOverlayController({
  origin,
  destination,
  suppressAutoFit = false,
  onRouteComputed,
  onRoutePathReady,
}: RouteOverlayControllerProps) {
  const map = useMap();
  const routesLib = useMapsLibrary('routes');

  const polylinesRef = useRef<google.maps.Polyline[]>([]);
  const lastFetchedKeyRef = useRef<string | null>(null);
  const inFlightRef = useRef<{ key: string; promise: ComputeRoutesPromise } | null>(null);
  const onRouteComputedRef = useRef(onRouteComputed);
  const onRoutePathReadyRef = useRef(onRoutePathReady);
  const suppressAutoFitRef = useRef(suppressAutoFit);

  useEffect(() => {
    onRouteComputedRef.current = onRouteComputed;
    onRoutePathReadyRef.current = onRoutePathReady;
    suppressAutoFitRef.current = suppressAutoFit;
  });

  const originKey = `${origin.lat.toFixed(5)},${origin.lng.toFixed(5)}`;
  const destKey = `${destination.lat.toFixed(5)},${destination.lng.toFixed(5)}`;

  useEffect(() => {
    if (!map) return;

    const clearOverlays = () => {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
    };

    const drawGeodesicFallback = () => {
      clearOverlays();
      const line = new google.maps.Polyline({
        path: [
          { lat: origin.lat, lng: origin.lng },
          { lat: destination.lat, lng: destination.lng },
        ],
        geodesic: true,
        strokeColor: '#0F172A',
        strokeOpacity: 0.78,
        strokeWeight: 3,
        icons: [
          {
            icon: { path: 'M 0,-1 0,1', strokeOpacity: 1, scale: 3, strokeColor: '#A7F432' },
            offset: '0',
            repeat: '16px',
          },
        ],
        map,
      });
      polylinesRef.current = [line];

      if (!suppressAutoFitRef.current) {
        const bounds = new google.maps.LatLngBounds();
        bounds.extend(origin);
        bounds.extend(destination);
        map.fitBounds(bounds, 64);
      }

      const km = haversineDistanceKm(origin, destination);
      onRoutePathReadyRef.current?.([origin, destination]);
      onRouteComputedRef.current?.(km, Math.max(10, Math.round((km / 42) * 60)));
    };

    const samePoint =
      Math.abs(origin.lat - destination.lat) < 0.0002 &&
      Math.abs(origin.lng - destination.lng) < 0.0002;
    if (samePoint) {
      clearOverlays();
      return;
    }

    const straightKm = haversineDistanceKm(origin, destination);
    if (straightKm > 2500 || !routesLib) {
      if (straightKm > 2500) {
        drawGeodesicFallback();
      }
      return;
    }

    const requestKey = `${originKey}->${destKey}:DRIVING`;
    if (lastFetchedKeyRef.current === requestKey) {
      polylinesRef.current.forEach((p) => {
        if (p.getMap() !== map) p.setMap(map);
      });
      return;
    }

    let cancelled = false;
    let activePromise: ComputeRoutesPromise;

    if (inFlightRef.current?.key === requestKey) {
      activePromise = inFlightRef.current.promise;
    } else {
      clearOverlays();
      lastFetchedKeyRef.current = null;
      const request: google.maps.routes.ComputeRoutesRequest = {
        origin: { lat: origin.lat, lng: origin.lng },
        destination: { lat: destination.lat, lng: destination.lng },
        travelMode: 'DRIVING',
        fields: ['path', 'distanceMeters', 'durationMillis', 'viewport'],
      };
      activePromise = routesLib.Route.computeRoutes(request);
      inFlightRef.current = { key: requestKey, promise: activePromise };
    }

    activePromise
      .then(({ routes }) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) {
          inFlightRef.current = null;
        }
        lastFetchedKeyRef.current = requestKey;

        if (!routes || routes.length === 0) {
          drawGeodesicFallback();
          return;
        }

        const primaryRoute = routes[0];
        clearOverlays();
        const created = primaryRoute.createPolylines();
        created.forEach((polyline: google.maps.Polyline) => {
          polyline.setOptions({
            strokeColor: '#0F172A',
            strokeOpacity: 0.9,
            strokeWeight: 5,
          });
          polyline.setMap(map);
        });
        polylinesRef.current = created;

        if (primaryRoute.viewport && !suppressAutoFitRef.current) {
          map.fitBounds(primaryRoute.viewport, 60);
        }

        const rawPath = primaryRoute.path ?? [];
        if (rawPath.length > 0) {
          onRoutePathReadyRef.current?.(
            rawPath.map((pt) => {
              const p = pt as { lat: number | (() => number); lng: number | (() => number) };
              return {
                lat: typeof p.lat === 'function' ? p.lat() : Number(p.lat),
                lng: typeof p.lng === 'function' ? p.lng() : Number(p.lng),
              };
            })
          );
        }

        const distKm = Math.max(
          0.5,
          Math.round(((primaryRoute.distanceMeters ?? 0) / 1000) * 10) / 10
        );
        const durMin = Math.max(
          4,
          Math.round((primaryRoute.durationMillis ?? 0) / 60000)
        );
        onRouteComputedRef.current?.(distKm, durMin);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) {
          inFlightRef.current = null;
        }
        lastFetchedKeyRef.current = requestKey;
        if (isQuotaError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        drawGeodesicFallback();
      });

    return () => {
      cancelled = true;
    };
  }, [map, routesLib, originKey, destKey]);

  useEffect(() => {
    return () => {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
    };
  }, []);

  return null;
}

interface CameraPresetControllerProps {
  center: { lat: number; lng: number };
  zoom: number;
  triggerKey: string;
}

function CameraPresetController({ center, zoom, triggerKey }: CameraPresetControllerProps) {
  const map = useMap();
  const lastKeyRef = useRef<string>('');

  useEffect(() => {
    if (!map || !triggerKey || lastKeyRef.current === triggerKey) return;
    lastKeyRef.current = triggerKey;
    map.panTo(center);
    map.setZoom(zoom);
  }, [map, center.lat, center.lng, zoom, triggerKey]);

  return null;
}

function AccuracyCircleController({
  center,
  radiusMeters,
}: {
  center: { lat: number; lng: number } | null;
  radiusMeters?: number;
}) {
  const map = useMap();
  const circleRef = useRef<google.maps.Circle | null>(null);

  useEffect(() => {
    if (!map || !center || !radiusMeters || radiusMeters <= 10 || radiusMeters > 25000) {
      if (circleRef.current) {
        circleRef.current.setMap(null);
        circleRef.current = null;
      }
      return;
    }

    if (!circleRef.current) {
      circleRef.current = new google.maps.Circle({
        map,
        center,
        radius: radiusMeters,
        strokeColor: '#2563EB',
        strokeOpacity: 0.45,
        strokeWeight: 1.5,
        fillColor: '#3B82F6',
        fillOpacity: 0.12,
        clickable: false,
      });
    } else {
      circleRef.current.setCenter(center);
      circleRef.current.setRadius(radiusMeters);
      if (circleRef.current.getMap() !== map) {
        circleRef.current.setMap(map);
      }
    }
  }, [map, center?.lat, center?.lng, radiusMeters]);

  useEffect(() => {
    return () => {
      if (circleRef.current) {
        circleRef.current.setMap(null);
        circleRef.current = null;
      }
    };
  }, []);

  return null;
}

function GpsTrailController({ trail }: { trail: GpsTrailPoint[] }) {
  const map = useMap();
  const polylineRef = useRef<google.maps.Polyline | null>(null);

  useEffect(() => {
    if (!map || trail.length < 2) {
      if (polylineRef.current) {
        polylineRef.current.setMap(null);
        polylineRef.current = null;
      }
      return;
    }

    const path = trail.map((pt) => ({ lat: pt.lat, lng: pt.lng }));
    if (!polylineRef.current) {
      polylineRef.current = new google.maps.Polyline({
        map,
        path,
        strokeColor: '#2563EB',
        strokeOpacity: 0.9,
        strokeWeight: 4,
        geodesic: true,
        zIndex: 15,
      });
    } else {
      polylineRef.current.setPath(path);
      if (polylineRef.current.getMap() !== map) {
        polylineRef.current.setMap(map);
      }
    }
  }, [map, trail]);

  useEffect(() => {
    return () => {
      if (polylineRef.current) {
        polylineRef.current.setMap(null);
        polylineRef.current = null;
      }
    };
  }, []);

  return null;
}

function FollowDeviceController({
  center,
  enabled,
  onUserPanMap,
}: {
  center: { lat: number; lng: number } | null;
  enabled: boolean;
  onUserPanMap?: () => void;
}) {
  const map = useMap();
  const onUserPanRef = useRef(onUserPanMap);

  useEffect(() => {
    onUserPanRef.current = onUserPanMap;
  });

  useEffect(() => {
    if (!map) return;
    const listener = map.addListener('dragstart', () => {
      onUserPanRef.current?.();
    });
    return () => {
      listener.remove();
    };
  }, [map]);

  useEffect(() => {
    if (!map || !enabled || !center) return;
    map.panTo(center);
  }, [map, enabled, center?.lat, center?.lng]);

  return null;
}

export function WorldGoogleMap({
  presets,
  activePresetId,
  onSelectPreset,
  pickup,
  drop,
  selectionTarget,
  onSetSelectionTarget,
  onMapClickLocation,
  selectedVehicle,
  activeRide,
  distanceKm,
  durationMin,
  isBidding,
  onRouteComputed,
  userLocation,
  userLocationInfo,
  locationStatus,
  locationStatusMessage,
  isOnline,
  liveTracking,
  followDevice,
  gpsTrail,
  gpsDistanceKm,
  onStartLiveGps,
  onStopLiveGps,
  onToggleFollowDevice,
  onClearGpsTrail,
  onSyncPickupToDevice,
  gpsFixCount = 0,
  onUserPanMap,
  locatingDevice,
  onLocateMe,
  focusCamera,
}: WorldGoogleMapProps) {
  const [mapType, setMapType] = useState<MapTypeChoice>('roadmap');
  const [currentZoom, setCurrentZoom] = useState<number>(6);
  const [cameraTrigger, setCameraTrigger] = useState<{
    center: { lat: number; lng: number };
    zoom: number;
    key: string;
  }>({
    center: { lat: 30.3753, lng: 69.3451 },
    zoom: 6,
    key: 'init_pk',
  });
  const [routePath, setRoutePath] = useState<Array<{ lat: number; lng: number }>>([]);
  const [tick, setTick] = useState(0);

  // Sync camera whenever parent requests focus on device GPS location or Pakistan preset
  useEffect(() => {
    if (!focusCamera) return;
    setCameraTrigger(focusCamera);
  }, [focusCamera]);

  useEffect(() => {
    const id = window.setInterval(() => {
      setTick((t) => (t + 1) % 3600);
    }, 800);
    return () => window.clearInterval(id);
  }, []);

  const routeOrigin = useMemo(
    () => (activeRide ? { lat: activeRide.pickup.lat, lng: activeRide.pickup.lng } : { lat: pickup.lat, lng: pickup.lng }),
    [activeRide, pickup.lat, pickup.lng]
  );

  const routeDest = useMemo(
    () => (activeRide ? { lat: activeRide.drop.lat, lng: activeRide.drop.lng } : { lat: drop.lat, lng: drop.lng }),
    [activeRide, drop.lat, drop.lng]
  );

  const ambientVehicles = useMemo(() => {
    const base = routeOrigin;
    const offsets = [
      { id: 'av1', dLat: 0.012, dLng: 0.015, kind: 'car' as const },
      { id: 'av2', dLat: -0.010, dLng: 0.017, kind: 'bike' as const },
      { id: 'av3', dLat: 0.016, dLng: -0.013, kind: 'car' as const },
      { id: 'av4', dLat: -0.013, dLng: -0.015, kind: 'truck' as const },
    ];
    return offsets.map((o, idx) => ({
      id: o.id,
      kind: o.kind,
      position: {
        lat: base.lat + o.dLat + Math.sin(tick * 0.2 + idx) * 0.002,
        lng: base.lng + o.dLng + Math.cos(tick * 0.2 + idx) * 0.002,
      },
    }));
  }, [routeOrigin.lat, routeOrigin.lng, tick]);

  const activeDriverPos = useMemo(() => {
    if (!activeRide) return null;
    if (activeRide.step === 'arrived') {
      return { lat: activeRide.pickup.lat, lng: activeRide.pickup.lng };
    }
    if (activeRide.step === 'done') {
      return { lat: activeRide.drop.lat, lng: activeRide.drop.lng };
    }
    if (activeRide.step === 'en_route') {
      const startLat = activeRide.pickup.lat - 0.015;
      const startLng = activeRide.pickup.lng - 0.016;
      const t = Math.min(1, Math.max(0, activeRide.driverProgress));
      return {
        lat: startLat + (activeRide.pickup.lat - startLat) * t,
        lng: startLng + (activeRide.pickup.lng - startLng) * t,
      };
    }
    if (routePath.length >= 2) {
      const idx = Math.min(
        routePath.length - 1,
        Math.floor(activeRide.driverProgress * (routePath.length - 1))
      );
      return routePath[idx];
    }
    const t = Math.min(1, Math.max(0, activeRide.driverProgress));
    return {
      lat: activeRide.pickup.lat + (activeRide.drop.lat - activeRide.pickup.lat) * t,
      lng: activeRide.pickup.lng + (activeRide.drop.lng - activeRide.pickup.lng) * t,
    };
  }, [activeRide, routePath]);

  const handleMapClick = (ev: MapMouseEvent) => {
    if (activeRide) return;
    const latLng = ev.detail?.latLng;
    if (!latLng) return;
    onMapClickLocation(latLng.lat, latLng.lng, selectionTarget);
  };

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#E5EBF0]">
      {/* Top Floating Controls: Live GPS Bar + Pickup/Drop Tap + Pakistan Cities Strip */}
      <div className="pointer-events-none absolute inset-x-3 top-3 z-20 flex flex-col gap-2 lg:inset-x-4 lg:top-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
        {/* Compact Live GPS & Online Device Location Control Bar */}
        <div className="pointer-events-auto flex max-w-full flex-wrap items-center gap-1.5 rounded-xl border border-slate-200 bg-white/95 px-2.5 py-1.5 text-[11px] shadow-sm backdrop-blur-md">
          {!isOnline || locationStatus === 'offline' ? (
            <WifiOff className="h-3.5 w-3.5 shrink-0 text-red-600" />
          ) : locationStatus === 'checking' ? (
            <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-blue-600" />
          ) : locationStatus === 'gps_live' ? (
            <LocateFixed className="h-3.5 w-3.5 shrink-0 text-blue-600" />
          ) : locationStatus === 'ip_online' ? (
            <Wifi className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
          ) : (
            <MapPin className="h-3.5 w-3.5 shrink-0 text-amber-600" />
          )}

          <span className="max-w-[230px] truncate font-semibold text-slate-800 sm:max-w-[340px]">
            {locationStatusMessage}
          </span>

          {locationStatus === 'gps_live' &&
            userLocationInfo?.speedKmh != null &&
            Number.isFinite(userLocationInfo.speedKmh) && (
              <span className="rounded bg-blue-50 px-1.5 py-0.5 font-mono text-[10px] font-bold tabular-nums text-blue-700 whitespace-nowrap shrink-0">
                {Math.round(userLocationInfo.speedKmh)} km/h
              </span>
            )}

          {gpsDistanceKm >= 0.01 && (
            <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-bold tabular-nums text-slate-700 whitespace-nowrap shrink-0">
              {gpsDistanceKm.toFixed(2)} km
            </span>
          )}

          <div className="flex items-center gap-1">
            {liveTracking ? (
              <button
                type="button"
                onClick={onStopLiveGps}
                className="rounded-md border border-blue-600 bg-blue-600 px-2 py-0.5 text-[10px] font-bold text-white transition-colors hover:bg-blue-700 whitespace-nowrap shrink-0 cursor-pointer"
              >
                Stop GPS
              </button>
            ) : (
              <button
                type="button"
                onClick={onStartLiveGps}
                disabled={locatingDevice}
                className="inline-flex items-center gap-1 rounded-md border border-slate-900 bg-slate-900 px-2 py-0.5 text-[10px] font-bold text-[#A7F432] transition-colors hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Compass className="h-2.5 w-2.5" />
                Track Live GPS
              </button>
            )}

            {liveTracking && (
              <button
                type="button"
                onClick={onToggleFollowDevice}
                className={`rounded-md border px-1.5 py-0.5 text-[10px] font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  followDevice
                    ? 'border-slate-900 bg-[#A7F432] text-slate-900'
                    : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                }`}
              >
                {followDevice ? 'Following' : 'Follow'}
              </button>
            )}

            {userLocation && onSyncPickupToDevice && (
              <button
                type="button"
                onClick={onSyncPickupToDevice}
                className="rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-semibold text-slate-800 transition-colors hover:bg-slate-900 hover:text-[#A7F432] whitespace-nowrap shrink-0 cursor-pointer"
              >
                Pickup Here
              </button>
            )}

            {gpsTrail.length >= 2 && (
              <button
                type="button"
                onClick={onClearGpsTrail}
                title="Clear GPS path trail"
                aria-label="Clear GPS path trail"
                className="inline-flex items-center gap-0.5 rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 transition-colors hover:bg-red-50 hover:text-red-700 hover:border-red-200 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Trash2 className="h-2.5 w-2.5" />
              </button>
            )}

            {(locationStatus === 'blocked' ||
              locationStatus === 'error' ||
              locationStatus === 'offline') && (
              <button
                type="button"
                onClick={onLocateMe}
                disabled={locatingDevice}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-bold text-slate-800 transition-colors hover:bg-slate-100 disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RefreshCw className="h-2.5 w-2.5" />
                Retry
              </button>
            )}

            {locationStatus !== 'gps_live' &&
              typeof window !== 'undefined' &&
              (() => {
                try {
                  return window.self !== window.top;
                } catch {
                  return true;
                }
              })() && (
                <a
                  href={window.location.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-950 transition-colors hover:bg-amber-100 whitespace-nowrap shrink-0"
                >
                  Open in Browser
                </a>
              )}
          </div>

          {userLocationInfo?.source === 'gps' && (
            <span className="hidden font-mono text-[10px] tabular-nums text-slate-500 sm:inline">
              {userLocationInfo.lat.toFixed(5)}, {userLocationInfo.lng.toFixed(5)}
              {gpsFixCount > 0 ? ` · #${gpsFixCount}` : ''}
            </span>
          )}
        </div>

        {!activeRide && (
          <div className="pointer-events-auto flex items-center gap-1 rounded-xl border border-slate-200 bg-white/95 p-1 shadow-sm backdrop-blur-md">
            <span className="hidden pl-2 pr-1 text-[11px] font-medium text-slate-500 xl:inline">
              Tap map:
            </span>
            <button
              type="button"
              onClick={() => onSetSelectionTarget('pickup')}
              className={`min-h-[34px] rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                selectionTarget === 'pickup'
                  ? 'bg-[#A7F432] text-slate-900'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              Pickup
            </button>
            <button
              type="button"
              onClick={() => onSetSelectionTarget('drop')}
              className={`min-h-[34px] rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                selectionTarget === 'drop'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              Drop-off
            </button>
          </div>
        )}
      </div>
      </div>

      {/* Bottom-Left Route Summary + Map Type Switcher */}
      <div className="pointer-events-none absolute bottom-5 left-3 z-20 flex flex-wrap items-end gap-2 lg:bottom-6 lg:left-4">
        <div className="pointer-events-auto flex items-center gap-1 rounded-xl border border-slate-200 bg-white/95 p-1 shadow-sm backdrop-blur-md">
          {(
            [
              { id: 'roadmap', label: 'Map' },
              { id: 'hybrid', label: 'Satellite' },
              { id: 'terrain', label: 'Terrain' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setMapType(t.id)}
              className={`min-h-[32px] rounded-lg px-2.5 text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                mapType === t.id
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="hidden items-center gap-2.5 rounded-xl border border-slate-200 bg-white/95 px-3 py-2 shadow-sm backdrop-blur-md sm:flex">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#01411C] text-[#A7F432]">
            <Navigation className="h-3.5 w-3.5" />
          </div>
          <div className="text-xs leading-tight">
            <div className="max-w-[260px] truncate font-semibold text-slate-900">
              {activeRide ? activeRide.pickup.name : pickup.name} →{' '}
              {activeRide ? activeRide.drop.name : drop.name}
            </div>
            <div className="mt-0.5 font-mono text-[11px] tabular-nums text-slate-500">
              {activeRide ? activeRide.distanceKm : distanceKm} km ·{' '}
              {activeRide ? activeRide.durationMin : durationMin} min est.
              {isBidding ? ' · Searching drivers' : ''}
            </div>
          </div>
        </div>
      </div>

      {/* Real Interactive Google Map of Pakistan (nationwide coverage from Karachi/Gwadar to Gilgit/Skardu) */}
      <GoogleMap
        mapId="DEMO_MAP_ID"
        defaultCenter={{ lat: 30.3753, lng: 69.3451 }}
        defaultZoom={6}
        minZoom={4}
        maxZoom={20}
        mapTypeId={mapType}
        gestureHandling="greedy"
        disableDefaultUI={false}
        mapTypeControl={false}
        streetViewControl={false}
        fullscreenControl={false}
        zoomControl={true}
        onClick={handleMapClick}
        onZoomChanged={(ev) => {
          const z = ev.detail?.zoom;
          if (typeof z === 'number' && Number.isFinite(z)) {
            setCurrentZoom(z);
          }
        }}
        internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
        style={{ width: '100%', height: '100%' }}
      >
        <CameraPresetController
          center={cameraTrigger.center}
          zoom={cameraTrigger.zoom}
          triggerKey={cameraTrigger.key}
        />

        <RouteOverlayController
          origin={routeOrigin}
          destination={routeDest}
          suppressAutoFit={(liveTracking && followDevice) || activePresetId === 'pakistan'}
          onRouteComputed={onRouteComputed}
          onRoutePathReady={setRoutePath}
        />

        <GpsTrailController trail={gpsTrail} />

        <FollowDeviceController
          center={userLocation}
          enabled={liveTracking && followDevice}
          onUserPanMap={onUserPanMap}
        />

        <AccuracyCircleController
          center={userLocation}
          radiusMeters={
            userLocationInfo?.source === 'gps' ? userLocationInfo.accuracyMeters : undefined
          }
        />

        {/* Real Live Device Location Marker (directional arrow when heading available) */}
        {userLocation && (
          <AdvancedMarker
            position={userLocation}
            title={
              userLocationInfo
                ? `${userLocationInfo.source === 'gps' ? 'Live GPS' : 'Online IP'}: ${formatDevicePlaceLabel(userLocationInfo)}`
                : 'Your device location'
            }
          >
            {userLocationInfo?.source === 'gps' &&
            userLocationInfo.heading != null &&
            Number.isFinite(userLocationInfo.heading) ? (
              <div className="relative flex h-9 w-9 items-center justify-center">
                <span className="absolute h-9 w-9 rounded-full bg-blue-500/20 ring-2 ring-blue-500/35" />
                <div
                  className="relative flex h-6 w-6 items-center justify-center rounded-full border-2 border-white bg-blue-600 text-white shadow-md"
                  style={{ transform: `rotate(${Math.round(userLocationInfo.heading)}deg)` }}
                >
                  <Navigation className="h-3.5 w-3.5 fill-white" />
                </div>
              </div>
            ) : (
              <div className="relative flex h-7 w-7 items-center justify-center">
                <span
                  className={`absolute h-7 w-7 rounded-full ring-2 ${
                    userLocationInfo?.source === 'ip'
                      ? 'bg-emerald-500/20 ring-emerald-500/40'
                      : 'bg-blue-500/25 ring-blue-500/40'
                  }`}
                />
                <span
                  className={`relative h-3.5 w-3.5 rounded-full border-2 border-white shadow ${
                    userLocationInfo?.source === 'ip' ? 'bg-emerald-600' : 'bg-blue-600'
                  }`}
                />
              </div>
            )}
          </AdvancedMarker>
        )}

        {/* Interactive All-Pakistan City Hub Markers when zoomed out */}
        {!activeRide &&
          currentZoom <= 7 &&
          PAKISTAN_MAP_HUBS.map((hub) => {
            const matchedPreset = presets.find((p) => p.id === hub.presetId);
            return (
              <AdvancedMarker
                key={hub.id}
                position={{ lat: hub.lat, lng: hub.lng }}
                title={`${hub.name} (${hub.province})`}
                onClick={() => {
                  if (matchedPreset) {
                    setCameraTrigger({
                      center: matchedPreset.center,
                      zoom: matchedPreset.zoom,
                      key: `hub_${hub.id}_${Date.now()}`,
                    });
                    onSelectPreset(matchedPreset);
                  }
                }}
              >
                <div className="flex flex-col items-center cursor-pointer transition-transform hover:scale-110">
                  <span className="whitespace-nowrap rounded-md border border-[#01411C]/30 bg-white/95 px-1.5 py-0.5 text-[10px] font-bold text-[#01411C] shadow-sm">
                    {hub.name}
                  </span>
                  <span className="mt-0.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-[#01411C] shadow" />
                </div>
              </AdvancedMarker>
            );
          })}

        {/* Pickup Marker */}
        <AdvancedMarker position={routeOrigin} title={`Pickup: ${pickup.name}`}>
          <div className="flex flex-col items-center">
            <div className="whitespace-nowrap rounded-md bg-slate-900 px-2 py-0.5 text-[10px] font-bold text-white shadow">
              Pickup · {pickup.name}
            </div>
            <div className="mt-1 flex h-6 w-6 items-center justify-center rounded-full border-2 border-slate-900 bg-[#A7F432] shadow">
              <div className="h-2 w-2 rounded-full bg-slate-900" />
            </div>
          </div>
        </AdvancedMarker>

        {/* Drop-off Marker */}
        <AdvancedMarker position={routeDest} title={`Drop-off: ${drop.name}`}>
          <div className="flex flex-col items-center">
            <div className="whitespace-nowrap rounded-md border border-slate-900 bg-white px-2 py-0.5 text-[10px] font-bold text-slate-900 shadow">
              Drop · {drop.name}
            </div>
            <div className="mt-1 flex h-6 w-6 items-center justify-center rounded-full border-2 border-white bg-slate-900 text-[#A7F432] shadow">
              <MapPin className="h-3.5 w-3.5" />
            </div>
          </div>
        </AdvancedMarker>

        {/* Ambient Nearby Vehicles */}
        {!activeRide &&
          ambientVehicles.map((v) => (
            <AdvancedMarker key={v.id} position={v.position}>
              <div className="flex h-6 w-6 items-center justify-center rounded-full border border-slate-300 bg-white text-slate-700 shadow-sm">
                {v.kind === 'bike' ? (
                  <Bike className="h-3 w-3" />
                ) : v.kind === 'truck' ? (
                  <Truck className="h-3 w-3" />
                ) : (
                  <Car className="h-3 w-3" />
                )}
              </div>
            </AdvancedMarker>
          ))}

        {/* Active Assigned Driver Live Moving Marker */}
        {activeRide && activeDriverPos && (
          <AdvancedMarker position={activeDriverPos} title={activeRide.driver.name}>
            <div className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-[#A7F432] bg-slate-900 text-[#A7F432] shadow-lg">
              {selectedVehicle === 'moto' ? (
                <Bike className="h-4 w-4" />
              ) : selectedVehicle === 'freight' ? (
                <Truck className="h-4 w-4" />
              ) : (
                <Car className="h-4 w-4" />
              )}
            </div>
          </AdvancedMarker>
        )}
      </GoogleMap>
    </div>
  );
}
