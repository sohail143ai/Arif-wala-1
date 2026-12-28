import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  Check,
  Info,
  LocateFixed,
  MapPin,
  Minus,
  Phone,
  Plus,
  Radio,
  RefreshCw,
  X,
  Zap,
} from 'lucide-react';
import { DriverRequestItem } from '../types/ride';
import { formatINR } from '../utils/fare';

interface DriverDemandMapPanelProps {
  isOnline: boolean;
  onToggleOnline: () => void;
  cityName: string;
  requests: DriverRequestItem[];
  onClaimFare: (reqId: string, fare: number) => void;
  onDeclineRequest?: (reqId: string) => void;
  onRefreshRequests: () => void;
  userLocation?: { lat: number; lng: number } | null;
  onNotify: (msg: string) => void;
}

// Center around Bola Duba / Pakpattan / Arifwala district shown in screenshot
const DEFAULT_MAP_CENTER = { lat: 30.3080, lng: 73.0720 };
const DEFAULT_MAP_ZOOM = 13;

// Places shown in screenshot
const SCREENSHOT_LOCALITIES = [
  { name: 'Chak 157/9-L', lat: 30.3480, lng: 73.0300 },
  { name: 'Kamir Chichawatni Road', lat: 30.3480, lng: 73.1100 },
  { name: 'Chak 58 EB Pakpattan', lat: 30.3280, lng: 73.0680 },
  { name: 'Chak 64 EB', lat: 30.2780, lng: 73.0500 },
  { name: 'Chak No 52/EB', lat: 30.2810, lng: 73.1080 },
  { name: 'Chak No 54/EB', lat: 30.2980, lng: 73.1480 },
  { name: 'Chak', lat: 30.2620, lng: 73.1300 },
];

export function DriverDemandMapPanel({
  isOnline,
  onToggleOnline,
  cityName,
  requests,
  onClaimFare,
  onDeclineRequest,
  onRefreshRequests,
  userLocation,
  onNotify,
}: DriverDemandMapPanelProps) {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const zonesLayerRef = useRef<L.LayerGroup | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const requestsLayerRef = useRef<L.LayerGroup | null>(null);

  const [showDemandInfo, setShowDemandInfo] = useState(false);
  const [selectedRequest, setSelectedRequest] = useState<DriverRequestItem | null>(null);
  const [counterFare, setCounterFare] = useState<number>(0);

  const effectiveCenter = useMemo(() => {
    return userLocation ?? DEFAULT_MAP_CENTER;
  }, [userLocation]);

  // Initialize Leaflet Map with CartoDB Dark Matter tiles matching dark screenshot
  useEffect(() => {
    const el = mapContainerRef.current;
    if (!el || mapRef.current) return;

    const map = L.map(el, {
      center: [effectiveCenter.lat, effectiveCenter.lng],
      zoom: DEFAULT_MAP_ZOOM,
      zoomControl: false,
      attributionControl: false,
      minZoom: 9,
      maxZoom: 18,
    });

    // OpenStreetMap tile layer
    L.tileLayer(
      'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
      {
        maxZoom: 19,
        attribution: '&copy; OpenStreetMap contributors',
      }
    ).addTo(map);

    const zonesGroup = L.layerGroup().addTo(map);
    const markersGroup = L.layerGroup().addTo(map);
    const reqGroup = L.layerGroup().addTo(map);

    zonesLayerRef.current = zonesGroup;
    markersLayerRef.current = markersGroup;
    requestsLayerRef.current = reqGroup;
    mapRef.current = map;

    // Handle container resize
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

  // Draw Heatmap Zones & Polygons matching Screenshot
  useEffect(() => {
    const map = mapRef.current;
    const group = zonesLayerRef.current;
    if (!map || !group) return;

    group.clearLayers();

    // 1. Upper brown / olive-gold demand zone (Kamir Road / Chak 157 area)
    const upperPolygonCoords: [number, number][] = [
      [30.3700, 72.9300],
      [30.3800, 73.1900],
      [30.3200, 73.1900],
      [30.3160, 73.0900],
      [30.3350, 72.9400],
    ];

    L.polygon(upperPolygonCoords, {
      color: '#8A6832',
      weight: 1.5,
      opacity: 0.65,
      fillColor: '#6B4F23',
      fillOpacity: 0.35,
      interactive: false,
    }).addTo(group);

    // 2. Middle-lower green / emerald demand zone (Bola Duba & south chaks)
    const lowerPolygonCoords: [number, number][] = [
      [30.3160, 73.0900],
      [30.3200, 73.1900],
      [30.2200, 73.1900],
      [30.2200, 72.9300],
      [30.3350, 72.9400],
    ];

    L.polygon(lowerPolygonCoords, {
      color: '#267A44',
      weight: 1.5,
      opacity: 0.65,
      fillColor: '#1A532E',
      fillOpacity: 0.38,
      interactive: false,
    }).addTo(group);

    // 3. Purple Demand Surge Hexagons / Hotspots
    const surgeHotspots: [number, number][] = [
      [30.3080, 73.0720], // Bola Duba center
      [30.3280, 73.0680], // Chak 58 EB
      [30.2925, 73.0645], // Arifwala center
      [30.3210, 73.1350], // Jamia Masjid area
    ];

    surgeHotspots.forEach(([lat, lng]) => {
      L.circle([lat, lng], {
        radius: 650,
        color: '#7C3AED',
        weight: 1.5,
        opacity: 0.8,
        fillColor: '#8B5CF6',
        fillOpacity: 0.22,
        interactive: false,
      }).addTo(group);
    });
  }, []);

  // Place Labels, Mosque Pin & Driver Location Marker (Bola Duba)
  useEffect(() => {
    const group = markersLayerRef.current;
    if (!group) return;

    group.clearLayers();

    // Localities labels
    SCREENSHOT_LOCALITIES.forEach(({ name, lat, lng }) => {
      const labelHtml = `
        <div style="font-family: inherit; font-size: 11px; font-weight: 700; color: #94A3B8; text-shadow: 0 1px 4px rgba(0,0,0,0.9); white-space: nowrap; pointer-events: none;">
          ${name}
        </div>
      `;

      L.marker([lat, lng], {
        icon: L.divIcon({
          className: '',
          html: labelHtml,
          iconSize: [120, 20],
          iconAnchor: [60, 10],
        }),
        interactive: false,
      }).addTo(group);
    });

    // Mosque Marker: Jamia Masjid Chak No 56/EB (circular white badge with minaret/dome)
    const mosqueHtml = `
      <div style="display: flex; align-items: center; gap: 6px; cursor: pointer;">
        <div style="height: 28px; width: 28px; border-radius: 9999px; background: #FFFFFF; color: #0F172A; display: flex; align-items: center; justify-content: center; box-shadow: 0 2px 8px rgba(0,0,0,0.6);">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#0F172A" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M12 2a3 3 0 0 0-3 3v1H5v14h14V6h-4V5a3 3 0 0 0-3-3z"/>
            <path d="M12 2v2"/>
            <circle cx="12" cy="11" r="2"/>
            <path d="M9 18v-3a3 3 0 0 1 6 0v3"/>
          </svg>
        </div>
        <span style="font-size: 11px; font-weight: 700; color: #94A3B8; text-shadow: 0 1px 4px rgba(0,0,0,0.95); white-space: nowrap;">Jamia Masjid Chak No 56/EB</span>
      </div>
    `;

    L.marker([30.3210, 73.1350], {
      icon: L.divIcon({
        className: '',
        html: mosqueHtml,
        iconSize: [220, 30],
        iconAnchor: [14, 15],
      }),
      title: 'Jamia Masjid Chak No 56/EB',
    }).addTo(group);

    // Driver Current Location Marker (Blue dot with white border ring + Bola Duba label)
    const driverLat = effectiveCenter.lat;
    const driverLng = effectiveCenter.lng;

    const driverHtml = `
      <div style="display: flex; flex-direction: column; align-items: center; cursor: pointer;">
        <div style="position: relative; height: 16px; width: 16px; border-radius: 9999px; background: #3B82F6; border: 2.5px solid #FFFFFF; box-shadow: 0 0 12px rgba(59,130,246,0.9);">
          <span style="position: absolute; inset: -4px; border-radius: 9999px; background: rgba(59,130,246,0.3); animation: ping 2s cubic-bezier(0, 0, 0.2, 1) infinite;"></span>
        </div>
        <span style="margin-top: 4px; font-size: 11px; font-weight: 800; color: #94A3B8; text-shadow: 0 1px 4px rgba(0,0,0,0.95); letter-spacing: 0.02em; white-space: nowrap;">Bola Duba</span>
      </div>
    `;

    L.marker([driverLat, driverLng], {
      icon: L.divIcon({
        className: '',
        html: driverHtml,
        iconSize: [100, 40],
        iconAnchor: [50, 8],
      }),
      title: 'Driver Location: Bola Duba',
      zIndexOffset: 1000,
    }).addTo(group);
  }, [effectiveCenter]);

  // Live Ride Requests plotted on the Demand Map
  useEffect(() => {
    const group = requestsLayerRef.current;
    if (!group) return;

    group.clearLayers();

    if (!isOnline) return;

    // Filter active city requests
    const activeRequests = requests.filter(
      (r) => r.status !== 'declined' && r.vehicleId !== 'intercity'
    );

    activeRequests.forEach((req, idx) => {
      // Offset slightly around Bola Duba if mock locations
      const angle = (idx * 72 * Math.PI) / 180;
      const radius = 0.008 + (idx % 3) * 0.006;
      const reqLat = effectiveCenter.lat + Math.sin(angle) * radius;
      const reqLng = effectiveCenter.lng + Math.cos(angle) * radius;

      const reqHtml = `
        <div style="display: flex; align-items: center; gap: 4px; background: #161816; border: 1.5px solid #CCFF00; padding: 2px 7px; border-radius: 9999px; box-shadow: 0 4px 10px rgba(0,0,0,0.6); cursor: pointer; white-space: nowrap;">
          <span style="height: 6px; width: 6px; border-radius: 9999px; background: #CCFF00;"></span>
          <span style="font-family: monospace; font-size: 11px; font-weight: 800; color: #CCFF00;">${formatINR(
            req.offeredFare
          )}</span>
        </div>
      `;

      const marker = L.marker([reqLat, reqLng], {
        icon: L.divIcon({
          className: '',
          html: reqHtml,
          iconSize: [80, 26],
          iconAnchor: [40, 13],
        }),
        title: `${req.pickupName} → ${req.dropName} (${formatINR(req.offeredFare)})`,
      });

      marker.on('click', () => {
        setSelectedRequest(req);
        setCounterFare(req.offeredFare);
      });

      marker.addTo(group);
    });
  }, [isOnline, requests, effectiveCenter]);

  // Map Controls Actions
  const handleZoomIn = () => {
    mapRef.current?.zoomIn();
  };

  const handleZoomOut = () => {
    mapRef.current?.zoomOut();
  };

  const handleLocateCenter = () => {
    if (mapRef.current) {
      mapRef.current.setView(
        [effectiveCenter.lat, effectiveCenter.lng],
        DEFAULT_MAP_ZOOM,
        { animate: true }
      );
      onNotify('Driver location: Bola Duba (Arifwala / Pakpattan)');
    }
  };

  return (
    <div className="relative isolate h-full w-full flex-1 overflow-hidden bg-[#161816] text-white">
      {/* Interactive Fullscreen Leaflet Map Container */}
      <div
        ref={mapContainerRef}
        className="h-full w-full min-h-[460px] sm:min-h-[550px] lg:min-h-[620px]"
        tabIndex={0}
        aria-label="Demand heatmap interactive map"
      />

      {/* Floating Status / Offline Alert when driver is offline */}
      {!isOnline && (
        <div className="pointer-events-none absolute top-3 inset-x-3 z-[1000] flex justify-center">
          <div className="pointer-events-auto flex items-center gap-2 rounded-2xl border border-neutral-700 bg-neutral-900/95 px-3.5 py-2 text-xs font-semibold text-neutral-200 shadow-xl backdrop-blur-md">
            <Radio className="h-4 w-4 shrink-0 text-amber-400" />
            <span>Demand map is in preview mode. Switch Online above to receive live ride bids.</span>
          </div>
        </div>
      )}

      {/* Floating Right Map Controls (Zoom In, Zoom Out, Re-Center Target) matching Screenshot */}
      <div className="pointer-events-none absolute right-4 bottom-20 z-[1000] flex flex-col items-center gap-2.5">
        {/* Zoom In (+) */}
        <button
          type="button"
          onClick={handleZoomIn}
          aria-label="Zoom in map"
          className="pointer-events-auto flex h-11 w-11 items-center justify-center rounded-full border border-neutral-700/80 bg-[#1E201E]/90 text-white shadow-xl backdrop-blur-md transition-colors hover:bg-neutral-800 active:scale-95 cursor-pointer"
        >
          <Plus className="h-5 w-5" strokeWidth={2.4} />
        </button>

        {/* Zoom Out (−) */}
        <button
          type="button"
          onClick={handleZoomOut}
          aria-label="Zoom out map"
          className="pointer-events-auto flex h-11 w-11 items-center justify-center rounded-full border border-neutral-700/80 bg-[#1E201E]/90 text-white shadow-xl backdrop-blur-md transition-colors hover:bg-neutral-800 active:scale-95 cursor-pointer"
        >
          <Minus className="h-5 w-5" strokeWidth={2.4} />
        </button>

        {/* Locate / Center (Crosshair target) */}
        <button
          type="button"
          onClick={handleLocateCenter}
          aria-label="Center map on driver location"
          className="pointer-events-auto flex h-11 w-11 items-center justify-center rounded-full border border-neutral-700/80 bg-[#1E201E]/90 text-white shadow-xl backdrop-blur-md transition-colors hover:bg-neutral-800 active:scale-95 cursor-pointer"
        >
          <LocateFixed className="h-5 w-5" strokeWidth={2.2} />
        </button>
      </div>

      {/* Floating Demand Legend Capsule at Bottom-Left matching Screenshot */}
      <div className="pointer-events-none absolute left-4 bottom-20 z-[1000] flex flex-col items-start gap-2">
        {showDemandInfo && (
          <div className="pointer-events-auto max-w-[240px] rounded-2xl border border-neutral-700 bg-neutral-900/95 p-3 text-[11px] leading-relaxed text-neutral-300 shadow-2xl backdrop-blur-md">
            <div className="flex items-center justify-between pb-1 font-bold text-white">
              <span>Demand Heatmap</span>
              <button
                type="button"
                onClick={() => setShowDemandInfo(false)}
                className="text-neutral-400 hover:text-white cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <p>
              Purple aur green zones mein sawariyon ki bookings zyada hain. In areas mein gaari le jane par jaldi ride milti hai.
            </p>
          </div>
        )}

        {/* Pill Container: Low [Purple Hexagons] High (i) */}
        <div className="pointer-events-auto flex items-center gap-2.5 rounded-full border border-neutral-700/80 bg-[#1A1C1A]/90 px-3.5 py-1.5 text-xs font-semibold text-white shadow-xl backdrop-blur-md">
          <span className="text-neutral-300">Low</span>

          {/* Interlocking Purple / Violet Hexagon Graphic */}
          <div className="flex items-center -space-x-1">
            <span className="h-4 w-4 rounded-sm bg-[#6366F1] rotate-45 opacity-85 shadow-sm" />
            <span className="h-4 w-4 rounded-sm bg-[#8B5CF6] rotate-45 shadow-sm" />
          </div>

          <span className="text-neutral-300">High</span>

          <button
            type="button"
            onClick={() => setShowDemandInfo((v) => !v)}
            aria-label="Demand heatmap details"
            className="flex h-5 w-5 items-center justify-center rounded-full text-neutral-400 transition-colors hover:text-white cursor-pointer"
          >
            <Info className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Subtle Leaflet Attribution matching clean bottom brand in screenshot */}
      <div className="pointer-events-none absolute left-3 bottom-3 z-[1000] text-[10px] font-medium text-neutral-500 select-none">
        Leaflet · Arifwala PK
      </div>

      {/* Interactive Bottom Sheet for Selected Live Ride Request on Demand Map */}
      {selectedRequest && (
        <div className="absolute inset-x-3 bottom-20 z-[1050] mx-auto max-w-md rounded-2xl border border-neutral-700 bg-neutral-900 p-4 text-white shadow-2xl backdrop-blur-md animate-in fade-in slide-in-from-bottom-3 duration-150">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-md bg-[#CCFF00]/15 px-2 py-0.5 text-xs font-extrabold text-[#CCFF00]">
                  <Zap className="h-3 w-3" />
                  Live Demand Request
                </span>
                <span className="font-mono text-xs text-neutral-400">
                  {selectedRequest.pickupAwayKm} km away
                </span>
              </div>
              <h3 className="mt-1 font-display text-sm font-bold text-white">
                {selectedRequest.pickupName} → {selectedRequest.dropName}
              </h3>
            </div>

            <button
              type="button"
              onClick={() => setSelectedRequest(null)}
              className="rounded-lg p-1 text-neutral-400 hover:text-white cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-3 flex items-center justify-between rounded-xl bg-neutral-800/80 px-3 py-2">
            <div>
              <div className="text-[10px] font-medium text-neutral-400">Passenger Fare Offer</div>
              <div className="font-mono text-base font-extrabold text-white">
                {formatINR(selectedRequest.offeredFare)}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onClaimFare(selectedRequest.id, selectedRequest.offeredFare);
                  setSelectedRequest(null);
                  onNotify(`Offer submitted for ${formatINR(selectedRequest.offeredFare)}!`);
                }}
                className="flex items-center gap-1.5 rounded-xl bg-[#CCFF00] px-4 py-2 font-display text-xs font-extrabold text-slate-950 transition-colors hover:bg-[#B6FF1A] active:scale-95 cursor-pointer shadow-md"
              >
                <Check className="h-3.5 w-3.5" strokeWidth={3} />
                Accept {formatINR(selectedRequest.offeredFare)}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
