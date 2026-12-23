import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  AlertTriangle,
  Compass,
  Loader2,
  LocateFixed,
  MapPin,
  Navigation,
  RefreshCw,
  Trash2,
  Wifi,
  WifiOff,
  X,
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

export interface LiveGpsFixPayload {
  lat: number;
  lng: number;
  accuracyMeters: number;
  heading: number | null;
  speedKmh: number | null;
  altitudeMeters: number | null;
  timestamp: number;
}

export type GeoWatchErrorCode =
  | 'permission_denied'
  | 'unavailable'
  | 'timeout'
  | 'unsupported';

const DEFAULT_PAKISTAN_CENTER = { lat: 30.3753, lng: 69.3451 };
const DEFAULT_PAKISTAN_ZOOM = 5;

interface WorldLeafletMapProps {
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
  onLiveGpsFix?: (fix: LiveGpsFixPayload) => void;
  onLiveGpsError?: (code: GeoWatchErrorCode, message: string) => void;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const VEHICLE_SVG_BIKE = `<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="18.5" cy="17.5" r="3.5"/><circle cx="5.5" cy="17.5" r="3.5"/><circle cx="15" cy="5" r="1"/><path d="M12 17.5V14l-3-3 4-3 2 3h2"/></svg>`;
const VEHICLE_SVG_CAR = `<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2"/><circle cx="7" cy="17" r="2"/><path d="M9 17h6"/><circle cx="17" cy="17" r="2"/></svg>`;
const VEHICLE_SVG_TRUCK = `<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"/><path d="M15 18H9"/><path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14"/><circle cx="17" cy="18" r="2"/><circle cx="7" cy="18" r="2"/></svg>`;
const PIN_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0"/><circle cx="12" cy="10" r="3"/></svg>`;
const NAV_ARROW_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="white" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="3 11 22 2 13 21 11 13 3 11"/></svg>`;

export function WorldLeafletMap({
  presets,
  activePresetId,
  onSelectPreset,
  pickup,
  drop,
  selectionTarget,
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
  onStartLiveGps,
  onStopLiveGps,
  onToggleFollowDevice,
  onClearGpsTrail,
  onSyncPickupToDevice,
  onUserPanMap,
  locatingDevice,
  onLocateMe,
  focusCamera,
  onLiveGpsFix,
  onLiveGpsError,
}: WorldLeafletMapProps) {
  const [mapType, setMapType] = useState<MapTypeChoice>('roadmap');
  const [currentZoom, setCurrentZoom] = useState<number>(DEFAULT_PAKISTAN_ZOOM);
  const [cameraTrigger, setCameraTrigger] = useState<{
    center: { lat: number; lng: number };
    zoom: number;
    key: string;
  }>(() => ({
    center: userLocation ?? DEFAULT_PAKISTAN_CENTER,
    zoom: userLocation ? 15 : DEFAULT_PAKISTAN_ZOOM,
    key: userLocation ? 'init_user_loc' : 'init_pk_overview',
  }));
  const [localGpsFix, setLocalGpsFix] = useState<LiveGpsFixPayload | null>(null);
  const [geoErrorState, setGeoErrorState] = useState<{
    code: GeoWatchErrorCode;
    message: string;
  } | null>(null);
  const [routePath, setRoutePath] = useState<Array<{ lat: number; lng: number }>>([]);
  const [tick, setTick] = useState(0);

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileGroupRef = useRef<L.LayerGroup | null>(null);
  const routeGroupRef = useRef<L.LayerGroup | null>(null);
  const trailGroupRef = useRef<L.LayerGroup | null>(null);
  const accuracyGroupRef = useRef<L.LayerGroup | null>(null);
  const hubsGroupRef = useRef<L.LayerGroup | null>(null);
  const markersGroupRef = useRef<L.LayerGroup | null>(null);
  const ambientGroupRef = useRef<L.LayerGroup | null>(null);
  const driverGroupRef = useRef<L.LayerGroup | null>(null);
  const userGroupRef = useRef<L.LayerGroup | null>(null);

  const geoWatchIdRef = useRef<number | null>(null);
  const hasCenteredOnLiveFixRef = useRef<boolean>(false);
  const lastCameraKeyRef = useRef<string>('');
  const lastRouteKeyRef = useRef<string>('');

  // Keep latest callbacks in refs so Leaflet & geolocation listeners never go stale
  const onMapClickRef = useRef(onMapClickLocation);
  const selectionTargetRef = useRef(selectionTarget);
  const activeRideRef = useRef(activeRide);
  const onUserPanRef = useRef(onUserPanMap);
  const onRouteComputedRef = useRef(onRouteComputed);
  const suppressAutoFitRef = useRef(false);
  const onSelectPresetRef = useRef(onSelectPreset);
  const onLiveGpsFixRef = useRef(onLiveGpsFix);
  const onLiveGpsErrorRef = useRef(onLiveGpsError);

  useEffect(() => {
    onMapClickRef.current = onMapClickLocation;
    selectionTargetRef.current = selectionTarget;
    activeRideRef.current = activeRide;
    onUserPanRef.current = onUserPanMap;
    onRouteComputedRef.current = onRouteComputed;
    suppressAutoFitRef.current =
      (liveTracking && followDevice) ||
      activePresetId === 'device' ||
      activePresetId === 'pakistan';
    onSelectPresetRef.current = onSelectPreset;
    onLiveGpsFixRef.current = onLiveGpsFix;
    onLiveGpsErrorRef.current = onLiveGpsError;
  });

  // Live device coordinates prioritize real-time watchPosition fix, falling back to parent prop
  const effectiveLocation = useMemo<{ lat: number; lng: number } | null>(
    () =>
      localGpsFix
        ? { lat: localGpsFix.lat, lng: localGpsFix.lng }
        : userLocation,
    [localGpsFix, userLocation]
  );

  const effectiveLocationInfo = useMemo<DeviceLocationInfo | null>(() => {
    if (localGpsFix) {
      return {
        lat: localGpsFix.lat,
        lng: localGpsFix.lng,
        source: 'gps',
        accuracyMeters: localGpsFix.accuracyMeters,
        heading: localGpsFix.heading,
        speedKmh: localGpsFix.speedKmh,
        altitudeMeters: localGpsFix.altitudeMeters,
        city: userLocationInfo?.source === 'gps' ? userLocationInfo.city : undefined,
        region: userLocationInfo?.source === 'gps' ? userLocationInfo.region : undefined,
        country: userLocationInfo?.source === 'gps' ? userLocationInfo.country : undefined,
        countryCode:
          userLocationInfo?.source === 'gps' ? userLocationInfo.countryCode : undefined,
        timestamp: localGpsFix.timestamp,
      };
    }
    return userLocationInfo;
  }, [localGpsFix, userLocationInfo]);

  const stopMapGpsWatch = useCallback(() => {
    if (
      geoWatchIdRef.current != null &&
      typeof navigator !== 'undefined' &&
      navigator.geolocation
    ) {
      navigator.geolocation.clearWatch(geoWatchIdRef.current);
      geoWatchIdRef.current = null;
    }
  }, []);

  const startMapGpsWatch = useCallback(
    (recenterOnFix = false) => {
      if (typeof navigator === 'undefined' || !navigator.geolocation) {
        const msg = 'Geolocation is not supported by this browser.';
        setGeoErrorState({ code: 'unsupported', message: msg });
        onLiveGpsErrorRef.current?.('unsupported', msg);
        return;
      }

      stopMapGpsWatch();
      setGeoErrorState(null);
      if (recenterOnFix) {
        hasCenteredOnLiveFixRef.current = false;
      }

      const id = navigator.geolocation.watchPosition(
        (pos) => {
          const fix: LiveGpsFixPayload = {
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            accuracyMeters: pos.coords.accuracy,
            heading:
              pos.coords.heading != null && Number.isFinite(pos.coords.heading)
                ? pos.coords.heading
                : null,
            speedKmh:
              pos.coords.speed != null &&
              Number.isFinite(pos.coords.speed) &&
              pos.coords.speed >= 0
                ? pos.coords.speed * 3.6
                : null,
            altitudeMeters: pos.coords.altitude ?? null,
            timestamp: pos.timestamp || Date.now(),
          };

          setGeoErrorState(null);
          setLocalGpsFix(fix);

          if (!hasCenteredOnLiveFixRef.current) {
            hasCenteredOnLiveFixRef.current = true;
            const targetZoom = fix.accuracyMeters < 200 ? 16 : 14;
            setCameraTrigger({
              center: { lat: fix.lat, lng: fix.lng },
              zoom: targetZoom,
              key: `live_gps_lock_${fix.timestamp}`,
            });
          }

          onLiveGpsFixRef.current?.(fix);
        },
        (err) => {
          if (err.code === err.PERMISSION_DENIED) {
            stopMapGpsWatch();
            const inFrame = (() => {
              try {
                return window.self !== window.top;
              } catch {
                return true;
              }
            })();
            const msg = inFrame
              ? 'Location access blocked in preview frame — open app in browser or allow GPS.'
              : 'Location permission denied — please allow GPS access in browser settings.';
            setGeoErrorState({ code: 'permission_denied', message: msg });
            onLiveGpsErrorRef.current?.('permission_denied', msg);
            return;
          }

          if (err.code === err.POSITION_UNAVAILABLE) {
            const msg = 'Device GPS position is currently unavailable. Check device location toggle.';
            setGeoErrorState({ code: 'unavailable', message: msg });
            onLiveGpsErrorRef.current?.('unavailable', msg);
            return;
          }

          if (err.code === err.TIMEOUT) {
            const msg = 'GPS fix timed out — keep location on and tap Retry if outdoors.';
            setGeoErrorState({ code: 'timeout', message: msg });
            onLiveGpsErrorRef.current?.('timeout', msg);
          }
        },
        {
          enableHighAccuracy: true,
          maximumAge: 0,
          timeout: 15000,
        }
      );

      geoWatchIdRef.current = id;
    },
    [stopMapGpsWatch]
  );

  // Run navigator.geolocation.watchPosition with enableHighAccuracy: true whenever liveTracking is active
  useEffect(() => {
    if (liveTracking) {
      startMapGpsWatch(false);
    } else {
      stopMapGpsWatch();
    }
    return () => {
      stopMapGpsWatch();
    };
  }, [liveTracking, startMapGpsWatch, stopMapGpsWatch]);

  // Sync camera whenever parent requests focus on device GPS location or Pakistan preset
  useEffect(() => {
    if (!focusCamera) return;
    setCameraTrigger(focusCamera);
  }, [focusCamera]);

  useEffect(() => {
    const id = window.setInterval(() => {
      setTick((t) => (t + 1) % 3600);
    }, 900);
    return () => window.clearInterval(id);
  }, []);

  // Initialize Leaflet map once without any hardcoded Arifwala center
  useEffect(() => {
    const el = mapContainerRef.current;
    if (!el || mapRef.current) return;

    const initialCenter = effectiveLocation ?? DEFAULT_PAKISTAN_CENTER;
    const initialZoom = effectiveLocation ? 15 : DEFAULT_PAKISTAN_ZOOM;

    const map = L.map(el, {
      center: [initialCenter.lat, initialCenter.lng],
      zoom: initialZoom,
      minZoom: 4,
      maxZoom: 19,
      zoomControl: false,
      attributionControl: true,
    });

    L.control.zoom({ position: 'bottomright' }).addTo(map);
    map.attributionControl.setPrefix(false);

    // Dedicated panes so the live device nukta is always visible above pickup/drop markers
    const accPane = map.createPane('deviceAccuracyPane');
    accPane.style.zIndex = '640';
    accPane.style.pointerEvents = 'none';

    const devPane = map.createPane('deviceMarkerPane');
    devPane.style.zIndex = '690';

    tileGroupRef.current = L.layerGroup().addTo(map);
    accuracyGroupRef.current = L.layerGroup().addTo(map);
    routeGroupRef.current = L.layerGroup().addTo(map);
    trailGroupRef.current = L.layerGroup().addTo(map);
    hubsGroupRef.current = L.layerGroup().addTo(map);
    ambientGroupRef.current = L.layerGroup().addTo(map);
    markersGroupRef.current = L.layerGroup().addTo(map);
    driverGroupRef.current = L.layerGroup().addTo(map);
    userGroupRef.current = L.layerGroup().addTo(map);

    map.on('click', (ev: L.LeafletMouseEvent) => {
      if (activeRideRef.current) return;
      onMapClickRef.current(ev.latlng.lat, ev.latlng.lng, selectionTargetRef.current);
    });

    map.on('zoomend', () => {
      setCurrentZoom(map.getZoom());
    });

    map.on('dragstart', () => {
      onUserPanRef.current?.();
    });

    mapRef.current = map;
    setCurrentZoom(map.getZoom());

    const observer = new ResizeObserver(() => {
      map.invalidateSize({ animate: false });
    });
    observer.observe(el);

    return () => {
      observer.disconnect();
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Update tile layer based on Map / Satellite / Terrain selection
  useEffect(() => {
    const group = tileGroupRef.current;
    if (!group) return;
    group.clearLayers();

    if (mapType === 'hybrid') {
      L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
        {
          maxZoom: 19,
          attribution: '&copy; Esri & OpenStreetMap',
        }
      ).addTo(group);
      L.tileLayer(
        'https://{s}.basemaps.cartocdn.com/light_only_labels/{z}/{x}/{y}{r}.png',
        {
          maxZoom: 19,
          subdomains: 'abcd',
        }
      ).addTo(group);
    } else if (mapType === 'terrain') {
      L.tileLayer('https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png', {
        maxZoom: 17,
        attribution: '&copy; OpenStreetMap, &copy; OpenTopoMap',
      }).addTo(group);
    } else {
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; OpenStreetMap contributors',
      }).addTo(group);
    }
  }, [mapType]);

  // Camera focus trigger
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !cameraTrigger.key || lastCameraKeyRef.current === cameraTrigger.key) {
      return;
    }
    lastCameraKeyRef.current = cameraTrigger.key;
    map.setView([cameraTrigger.center.lat, cameraTrigger.center.lng], cameraTrigger.zoom, {
      animate: true,
    });
  }, [cameraTrigger]);

  // Follow device live GPS
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !liveTracking || !followDevice || !effectiveLocation) return;
    map.panTo([effectiveLocation.lat, effectiveLocation.lng], { animate: true });
  }, [liveTracking, followDevice, effectiveLocation?.lat, effectiveLocation?.lng]);

  const hasOrigin = Boolean(
    activeRide || (pickup.name.trim() && (pickup.lat !== 0 || pickup.lng !== 0))
  );
  const hasDest = Boolean(
    activeRide || (drop.name.trim() && (drop.lat !== 0 || drop.lng !== 0))
  );

  const routeOrigin = useMemo(
    () =>
      activeRide
        ? { lat: activeRide.pickup.lat, lng: activeRide.pickup.lng }
        : { lat: pickup.lat, lng: pickup.lng },
    [activeRide, pickup.lat, pickup.lng]
  );

  const routeDest = useMemo(
    () =>
      activeRide
        ? { lat: activeRide.drop.lat, lng: activeRide.drop.lng }
        : { lat: drop.lat, lng: drop.lng },
    [activeRide, drop.lat, drop.lng]
  );

  // Compute and draw route via free OpenStreetMap OSRM service (with geodesic fallback)
  useEffect(() => {
    const map = mapRef.current;
    const group = routeGroupRef.current;
    if (!map || !group) return;

    if (!hasOrigin || !hasDest) {
      group.clearLayers();
      lastRouteKeyRef.current = '';
      setRoutePath([]);
      return;
    }

    const originKey = `${routeOrigin.lat.toFixed(5)},${routeOrigin.lng.toFixed(5)}`;
    const destKey = `${routeDest.lat.toFixed(5)},${routeDest.lng.toFixed(5)}`;
    const samePoint =
      Math.abs(routeOrigin.lat - routeDest.lat) < 0.0002 &&
      Math.abs(routeOrigin.lng - routeDest.lng) < 0.0002;

    if (samePoint) {
      group.clearLayers();
      lastRouteKeyRef.current = '';
      setRoutePath([]);
      return;
    }

    const requestKey = `${originKey}->${destKey}`;
    if (lastRouteKeyRef.current === requestKey) return;
    lastRouteKeyRef.current = requestKey;

    const drawFallback = () => {
      group.clearLayers();
      const latlngs: L.LatLngExpression[] = [
        [routeOrigin.lat, routeOrigin.lng],
        [routeDest.lat, routeDest.lng],
      ];
      L.polyline(latlngs, {
        color: '#0F172A',
        weight: 4,
        opacity: 0.8,
        dashArray: '8, 8',
      }).addTo(group);

      if (!suppressAutoFitRef.current) {
        map.fitBounds(L.latLngBounds(latlngs), { padding: [56, 56] });
      }
      const km = haversineDistanceKm(routeOrigin, routeDest);
      setRoutePath([routeOrigin, routeDest]);
      onRouteComputedRef.current?.(km, Math.max(10, Math.round((km / 42) * 60)));
    };

    const straightKm = haversineDistanceKm(routeOrigin, routeDest);
    if (straightKm > 2500) {
      drawFallback();
      return;
    }

    let cancelled = false;
    const controller = new AbortController();

    const osrmUrl = `https://router.project-osrm.org/route/v1/driving/${routeOrigin.lng},${routeOrigin.lat};${routeDest.lng},${routeDest.lat}?overview=full&geometries=geojson`;

    fetch(osrmUrl, { signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) throw new Error(`OSRM ${res.status}`);
        return (await res.json()) as {
          routes?: Array<{
            distance: number;
            duration: number;
            geometry?: { coordinates: Array<[number, number]> };
          }>;
        };
      })
      .then((data) => {
        if (cancelled) return;
        const primary = data.routes?.[0];
        const coords = primary?.geometry?.coordinates;
        if (!primary || !coords || coords.length < 2) {
          drawFallback();
          return;
        }

        const latlngs: Array<[number, number]> = coords.map(([lng, lat]) => [lat, lng]);
        group.clearLayers();

        // Dark outer road line + lime core highlight
        L.polyline(latlngs, {
          color: '#0F172A',
          weight: 6,
          opacity: 0.9,
          lineCap: 'round',
          lineJoin: 'round',
        }).addTo(group);
        L.polyline(latlngs, {
          color: '#A7F432',
          weight: 2.2,
          opacity: 0.95,
          lineCap: 'round',
          lineJoin: 'round',
        }).addTo(group);

        if (!suppressAutoFitRef.current) {
          map.fitBounds(L.latLngBounds(latlngs), { padding: [54, 54] });
        }

        setRoutePath(latlngs.map(([lat, lng]) => ({ lat, lng })));
        const distKm = Math.max(0.5, Math.round((primary.distance / 1000) * 10) / 10);
        const durMin = Math.max(4, Math.round(primary.duration / 60));
        onRouteComputedRef.current?.(distKm, durMin);
      })
      .catch((err: unknown) => {
        if (cancelled || (err instanceof DOMException && err.name === 'AbortError')) {
          return;
        }
        drawFallback();
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [hasOrigin, hasDest, routeOrigin.lat, routeOrigin.lng, routeDest.lat, routeDest.lng]);

  // Accuracy circle & live device marker ("map ka nukta")
  useEffect(() => {
    const accGroup = accuracyGroupRef.current;
    const userGroup = userGroupRef.current;
    const map = mapRef.current;
    if (!accGroup || !userGroup) return;

    accGroup.clearLayers();
    userGroup.clearLayers();

    if (!effectiveLocation) return;

    const isGps = effectiveLocationInfo?.source === 'gps';
    const accMeters = isGps ? effectiveLocationInfo?.accuracyMeters : undefined;
    if (accMeters && accMeters > 8 && accMeters <= 25000) {
      L.circle([effectiveLocation.lat, effectiveLocation.lng], {
        pane: 'deviceAccuracyPane',
        radius: accMeters,
        color: '#2563EB',
        weight: 1.5,
        opacity: 0.45,
        fillColor: '#3B82F6',
        fillOpacity: 0.14,
        interactive: false,
      }).addTo(accGroup);
    }

    const hasHeading =
      isGps &&
      effectiveLocationInfo?.heading != null &&
      Number.isFinite(effectiveLocationInfo.heading);

    const pulseColor = isGps ? 'rgba(37,99,235,0.42)' : 'rgba(5,150,105,0.38)';
    const dotBg = isGps ? '#2563EB' : '#059669';

    const html = hasHeading
      ? `<div style="position:relative;display:flex;height:40px;width:40px;align-items:center;justify-content:center;">
           <span class="device-nukta-ring" style="position:absolute;inset:2px;border-radius:9999px;background:${pulseColor};"></span>
           <span style="position:absolute;inset:5px;border-radius:9999px;background:rgba(59,130,246,0.22);border:2px solid rgba(59,130,246,0.5);"></span>
           <div style="position:relative;display:flex;height:24px;width:24px;align-items:center;justify-content:center;border-radius:9999px;border:2.5px solid #fff;background:#2563EB;color:#fff;box-shadow:0 2px 8px rgba(0,0,0,0.38);transform:rotate(${Math.round(
             effectiveLocationInfo!.heading!
           )}deg);">${NAV_ARROW_SVG}</div>
         </div>`
      : `<div style="position:relative;display:flex;height:36px;width:36px;align-items:center;justify-content:center;">
           <span class="device-nukta-ring" style="position:absolute;inset:2px;border-radius:9999px;background:${pulseColor};"></span>
           <span style="position:absolute;inset:6px;border-radius:9999px;background:${
             isGps ? 'rgba(59,130,246,0.24)' : 'rgba(16,185,129,0.24)'
           };border:2px solid ${
          isGps ? 'rgba(37,99,235,0.45)' : 'rgba(5,150,105,0.45)'
        };"></span>
           <span style="position:relative;height:15px;width:15px;border-radius:9999px;border:2.5px solid #fff;background:${dotBg};box-shadow:0 2px 6px rgba(0,0,0,0.4);"></span>
         </div>`;

    const placeLabel = effectiveLocationInfo
      ? formatDevicePlaceLabel(effectiveLocationInfo)
      : 'Your Device';
    const title = `${isGps ? 'Live Device GPS' : 'Online Device Location'}: ${placeLabel}`;

    const popupLines = [
      `<div style="font-family:inherit;min-width:165px;">`,
      `<div style="font-weight:800;font-size:12px;color:#0F172A;">${
        isGps ? '📍 Device Live Location' : '🌐 Online Device Location'
      }</div>`,
      `<div style="margin-top:2px;font-size:11px;color:#334155;font-weight:600;">${escapeHtml(
        placeLabel
      )}</div>`,
      `<div style="margin-top:3px;font-family:monospace;font-size:10px;color:#64748B;">${effectiveLocation.lat.toFixed(
        5
      )}, ${effectiveLocation.lng.toFixed(5)}${
        accMeters != null ? ` · ±${Math.round(accMeters)}m` : ''
      }</div>`,
      isGps && effectiveLocationInfo?.speedKmh != null && effectiveLocationInfo.speedKmh > 1
        ? `<div style="margin-top:2px;font-size:10px;font-weight:700;color:#2563EB;">Speed: ${Math.round(
            effectiveLocationInfo.speedKmh
          )} km/h</div>`
        : '',
      `</div>`,
    ].join('');

    const marker = L.marker([effectiveLocation.lat, effectiveLocation.lng], {
      pane: 'deviceMarkerPane',
      zIndexOffset: 2000,
      title,
      icon: L.divIcon({
        className: '',
        html,
        iconSize: hasHeading ? [40, 40] : [36, 36],
        iconAnchor: hasHeading ? [20, 20] : [18, 18],
      }),
    });

    marker.bindPopup(popupLines, { offset: [0, -10], closeButton: true });
    marker.on('click', () => {
      map?.panTo([effectiveLocation.lat, effectiveLocation.lng], { animate: true });
    });
    marker.addTo(userGroup);
  }, [effectiveLocation, effectiveLocationInfo]);

  // GPS breadcrumb trail
  useEffect(() => {
    const group = trailGroupRef.current;
    if (!group) return;
    group.clearLayers();
    if (gpsTrail.length < 2) return;

    L.polyline(
      gpsTrail.map((pt) => [pt.lat, pt.lng] as [number, number]),
      {
        color: '#2563EB',
        weight: 4,
        opacity: 0.9,
      }
    ).addTo(group);
  }, [gpsTrail]);

  // Pakistan City Hub markers when zoomed out
  useEffect(() => {
    const group = hubsGroupRef.current;
    if (!group) return;
    group.clearLayers();

    if (activeRide || currentZoom > 7) return;

    PAKISTAN_MAP_HUBS.forEach((hub) => {
      const matchedPreset = presets.find((p) => p.id === hub.presetId);
      const html = `<div style="display:flex;flex-direction:column;align-items:center;cursor:pointer;">
        <span style="white-space:nowrap;border-radius:6px;border:1px solid rgba(1,65,28,0.3);background:rgba(255,255,255,0.95);padding:2px 6px;font-size:10px;font-weight:700;color:#01411C;box-shadow:0 1px 4px rgba(0,0,0,0.12);">${escapeHtml(
          hub.name
        )}</span>
        <span style="margin-top:2px;height:10px;width:10px;border-radius:9999px;border:2px solid #fff;background:#01411C;box-shadow:0 1px 3px rgba(0,0,0,0.3);"></span>
      </div>`;

      const marker = L.marker([hub.lat, hub.lng], {
        title: `${hub.name} (${hub.province})`,
        icon: L.divIcon({
          className: '',
          html,
          iconSize: [110, 32],
          iconAnchor: [55, 27],
        }),
      });

      marker.on('click', () => {
        if (matchedPreset) {
          setCameraTrigger({
            center: matchedPreset.center,
            zoom: matchedPreset.zoom,
            key: `hub_${hub.id}_${Date.now()}`,
          });
          onSelectPresetRef.current(matchedPreset);
        }
      });

      marker.addTo(group);
    });
  }, [activeRide, currentZoom, presets]);

  // Pickup & Drop markers (only shown when selected)
  useEffect(() => {
    const group = markersGroupRef.current;
    if (!group) return;
    group.clearLayers();

    const pickupLabel = activeRide ? activeRide.pickup.name : pickup.name;
    const dropLabel = activeRide ? activeRide.drop.name : drop.name;

    if (hasOrigin) {
      const pickupHtml = `<div style="display:flex;flex-direction:column;align-items:center;">
        <div style="white-space:nowrap;border-radius:6px;background:#0F172A;padding:2px 8px;font-size:10px;font-weight:700;color:#fff;box-shadow:0 2px 6px rgba(0,0,0,0.2);">Pickup · ${escapeHtml(
          pickupLabel
        )}</div>
        <div style="margin-top:3px;display:flex;height:22px;width:22px;align-items:center;justify-content:center;border-radius:9999px;border:2px solid #0F172A;background:#A7F432;box-shadow:0 2px 6px rgba(0,0,0,0.25);">
          <div style="height:7px;width:7px;border-radius:9999px;background:#0F172A;"></div>
        </div>
      </div>`;

      L.marker([routeOrigin.lat, routeOrigin.lng], {
        title: `Pickup: ${pickupLabel}`,
        icon: L.divIcon({
          className: '',
          html: pickupHtml,
          iconSize: [180, 46],
          iconAnchor: [90, 35],
        }),
      }).addTo(group);
    }

    if (hasDest) {
      const dropHtml = `<div style="display:flex;flex-direction:column;align-items:center;">
        <div style="white-space:nowrap;border-radius:6px;border:1px solid #0F172A;background:#fff;padding:2px 8px;font-size:10px;font-weight:700;color:#0F172A;box-shadow:0 2px 6px rgba(0,0,0,0.18);">Drop · ${escapeHtml(
          dropLabel
        )}</div>
        <div style="margin-top:3px;display:flex;height:22px;width:22px;align-items:center;justify-content:center;border-radius:9999px;border:2px solid #fff;background:#0F172A;color:#A7F432;box-shadow:0 2px 6px rgba(0,0,0,0.25);">${PIN_SVG}</div>
      </div>`;

      L.marker([routeDest.lat, routeDest.lng], {
        title: `Drop-off: ${dropLabel}`,
        icon: L.divIcon({
          className: '',
          html: dropHtml,
          iconSize: [180, 46],
          iconAnchor: [90, 35],
        }),
      }).addTo(group);
    }
  }, [activeRide, hasOrigin, hasDest, pickup.name, drop.name, routeOrigin, routeDest]);

  const ambientVehicles = useMemo(() => {
    const base = hasOrigin ? routeOrigin : effectiveLocation;
    if (!base) return [];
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
  }, [hasOrigin, routeOrigin.lat, routeOrigin.lng, effectiveLocation?.lat, effectiveLocation?.lng, tick]);

  // Ambient vehicles layer
  useEffect(() => {
    const group = ambientGroupRef.current;
    if (!group) return;
    group.clearLayers();
    if (activeRide) return;

    ambientVehicles.forEach((v) => {
      const iconSvg =
        v.kind === 'bike'
          ? VEHICLE_SVG_BIKE
          : v.kind === 'truck'
          ? VEHICLE_SVG_TRUCK
          : VEHICLE_SVG_CAR;
      const html = `<div style="display:flex;height:24px;width:24px;align-items:center;justify-content:center;border-radius:9999px;border:1px solid #CBD5E1;background:#fff;color:#334155;box-shadow:0 1px 4px rgba(0,0,0,0.16);">${iconSvg}</div>`;
      L.marker([v.position.lat, v.position.lng], {
        interactive: false,
        icon: L.divIcon({
          className: '',
          html,
          iconSize: [24, 24],
          iconAnchor: [12, 12],
        }),
      }).addTo(group);
    });
  }, [activeRide, ambientVehicles]);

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

  // Active assigned driver moving marker
  useEffect(() => {
    const group = driverGroupRef.current;
    if (!group) return;
    group.clearLayers();
    if (!activeRide || !activeDriverPos) return;

    const iconSvg =
      selectedVehicle === 'moto'
        ? VEHICLE_SVG_BIKE
        : selectedVehicle === 'freight'
        ? VEHICLE_SVG_TRUCK
        : VEHICLE_SVG_CAR;
    const html = `<div style="display:flex;height:36px;width:36px;align-items:center;justify-content:center;border-radius:9999px;border:2px solid #A7F432;background:#0F172A;color:#A7F432;box-shadow:0 4px 12px rgba(0,0,0,0.3);">${iconSvg}</div>`;

    L.marker([activeDriverPos.lat, activeDriverPos.lng], {
      title: activeRide.driver.name,
      icon: L.divIcon({
        className: '',
        html,
        iconSize: [36, 36],
        iconAnchor: [18, 18],
      }),
    }).addTo(group);
  }, [activeRide, activeDriverPos, selectedVehicle]);

  return (
    <div className="relative isolate z-0 h-full w-full overflow-hidden bg-[#E5EBF0]">
      {/* Top Floating Controls: Live GPS Bar */}
      <div className="pointer-events-none absolute inset-x-3 top-3 z-[1000] flex flex-col gap-2 lg:inset-x-4 lg:top-4">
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

            <div className="flex items-center gap-1">
              {liveTracking ? (
                <button
                  type="button"
                  onClick={() => {
                    stopMapGpsWatch();
                    onStopLiveGps();
                  }}
                  className="rounded-md border border-blue-600 bg-blue-600 px-2 py-0.5 text-[10px] font-bold text-white transition-colors hover:bg-blue-700 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Stop GPS
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    onStartLiveGps();
                    startMapGpsWatch(true);
                  }}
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

              {effectiveLocation && onSyncPickupToDevice && (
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
                locationStatus === 'offline' ||
                geoErrorState !== null) && (
                <button
                  type="button"
                  onClick={() => {
                    onLocateMe();
                    startMapGpsWatch(true);
                  }}
                  disabled={locatingDevice}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-bold text-slate-800 transition-colors hover:bg-slate-100 disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <RefreshCw className="h-2.5 w-2.5" />
                  Retry
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Clean inline Geolocation Permission / Error Notice */}
        {geoErrorState && (
          <div
            role="alert"
            className="pointer-events-auto flex max-w-md items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50/95 px-3 py-1.5 text-[11px] font-medium text-amber-950 shadow-sm backdrop-blur-md"
          >
            <div className="flex items-center gap-1.5 min-w-0">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-600" />
              <span className="truncate">{geoErrorState.message}</span>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              {geoErrorState.code !== 'unsupported' && (
                <button
                  type="button"
                  onClick={() => {
                    onStartLiveGps();
                    startMapGpsWatch(true);
                  }}
                  className="rounded-md bg-amber-900 px-2 py-0.5 text-[10px] font-bold text-white hover:bg-amber-950 cursor-pointer"
                >
                  Retry GPS
                </button>
              )}
              <button
                type="button"
                onClick={() => setGeoErrorState(null)}
                aria-label="Dismiss location notice"
                className="rounded p-0.5 text-amber-800 hover:bg-amber-200/70 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Bottom-Left Route Summary + OpenStreetMap Layer Switcher */}
      <div className="pointer-events-none absolute bottom-5 left-3 z-[1000] flex flex-wrap items-end gap-2 lg:bottom-6 lg:left-4">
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
            {activeRide || (hasOrigin && hasDest) ? (
              <>
                <div className="max-w-[260px] truncate font-semibold text-slate-900">
                  {activeRide ? activeRide.pickup.name : pickup.name} →{' '}
                  {activeRide ? activeRide.drop.name : drop.name}
                </div>
                <div className="mt-0.5 font-mono text-[11px] tabular-nums text-slate-500">
                  {activeRide ? activeRide.distanceKm : distanceKm} km ·{' '}
                  {activeRide ? activeRide.durationMin : durationMin} min est.
                  {isBidding ? ' · Searching drivers' : ''}
                </div>
              </>
            ) : (
              <>
                <div className="max-w-[260px] truncate font-semibold text-slate-900">
                  {hasOrigin
                    ? `Pickup: ${pickup.name}`
                    : hasDest
                    ? `Drop: ${drop.name}`
                    : effectiveLocationInfo
                    ? formatDevicePlaceLabel(effectiveLocationInfo)
                    : 'Live Device Location'}
                </div>
                <div className="mt-0.5 text-[11px] text-slate-500">
                  {hasOrigin && !hasDest
                    ? 'Select drop-off destination'
                    : !hasOrigin && hasDest
                    ? 'Select pickup location'
                    : 'Tap map or search pickup & drop-off'}
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Bottom-Right Floating My Device Location Button (above Leaflet zoom controls) */}
      <div className="pointer-events-none absolute right-[10px] bottom-[84px] z-[1000]">
        <button
          type="button"
          onClick={() => {
            if (effectiveLocation && mapRef.current) {
              const targetZoom =
                effectiveLocationInfo?.source === 'gps' &&
                effectiveLocationInfo.accuracyMeters != null &&
                effectiveLocationInfo.accuracyMeters < 250
                  ? 16
                  : 15;
              mapRef.current.setView(
                [effectiveLocation.lat, effectiveLocation.lng],
                targetZoom,
                { animate: true }
              );
              if (!liveTracking) {
                onStartLiveGps();
                startMapGpsWatch(true);
              } else if (!followDevice) {
                onToggleFollowDevice();
              }
            } else {
              onStartLiveGps();
              startMapGpsWatch(true);
            }
          }}
          title="Center map on my device live location"
          aria-label="Center map on my device live location"
          className={`pointer-events-auto flex h-9 w-9 items-center justify-center rounded-xl border shadow-md transition-colors cursor-pointer ${
            liveTracking && followDevice
              ? 'border-blue-600 bg-blue-600 text-white hover:bg-blue-700'
              : 'border-slate-200 bg-white/95 text-slate-800 hover:bg-slate-900 hover:text-[#A7F432]'
          }`}
        >
          {locatingDevice ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <LocateFixed className="h-4 w-4" strokeWidth={2.4} />
          )}
        </button>
      </div>

      {/* Real Interactive OpenStreetMap via Leaflet */}
      <div ref={mapContainerRef} className="h-full w-full" />
    </div>
  );
}
