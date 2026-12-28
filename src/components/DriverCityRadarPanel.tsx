import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  MapPin,
  Radar,
  RefreshCw,
  Search,
  Star,
  X,
} from 'lucide-react';
import { DriverRequestItem } from '../types/ride';
import { formatINR, getVehicleOption } from '../utils/fare';
import { formatDriverPaymentLabel } from './DriverPaymentsPanel';

interface DriverRadarStageProps {
  isOnline: boolean;
  onToggleOnline: () => void;
  requests: DriverRequestItem[];
  cityName: string;
  radiusKm: number;
  onChangeRadiusKm: (km: number) => void;
  onRefreshRequests: () => void;
  onOpenAllPakistanLocations?: () => void;
  onOpenDemandView?: () => void;
  onSelectRequest?: (reqId: string) => void;
}

interface DriverCityRadarPanelProps {
  isOnline: boolean;
  onToggleOnline: () => void;
  requests: DriverRequestItem[];
  cityName: string;
  radiusKm?: number;
  onChangeRadiusKm?: (km: number) => void;
  onClaimFare: (reqId: string, fare: number) => void;
  onDeclineRequest: (reqId: string) => void;
  onRefreshRequests: () => void;
  onBack: () => void;
  onOpenAllPakistanLocations?: () => void;
  hideRadarScope?: boolean;
}

const MAX_RADAR_RADIUS_KM = 3;

const RADIUS_OPTIONS = [
  { km: 1, label: '1 km' },
  { km: 2, label: '2 km' },
  { km: 3, label: '3 km (Wider)' },
];

// Deterministic radar blip angle from request id so blips never jump wildly
function getBlipAngleDeg(id: string, idx: number): number {
  let hash = 0;
  for (let i = 0; i < id.length; i++) {
    hash = (hash * 31 + id.charCodeAt(i)) % 360;
  }
  return (hash + idx * 67) % 360;
}

export function DriverRadarStage({
  isOnline,
  onToggleOnline,
  requests,
  cityName,
  radiusKm,
  onChangeRadiusKm,
  onRefreshRequests,
  onOpenAllPakistanLocations,
  onOpenDemandView,
  onSelectRequest,
}: DriverRadarStageProps) {
  const [scanningPulse, setScanningPulse] = useState<boolean>(false);
  const [activeBlipId, setActiveBlipId] = useState<string | null>(null);

  const activeLimitKm = Math.min(radiusKm, MAX_RADAR_RADIUS_KM);
  const cityRequests = useMemo(() => {
    return requests.filter(
      (r) =>
        r.status !== 'declined' &&
        r.vehicleId !== 'intercity' &&
        r.pickupAwayKm <= activeLimitKm
    );
  }, [requests, activeLimitKm]);

  const seenRequestIds = useRef<Set<string>>(new Set()); useEffect(() => { const fresh = cityRequests.filter((r) => !seenRequestIds.current.has(r.id)); cityRequests.forEach((r) => seenRequestIds.current.add(r.id)); if (!isOnline || fresh.length === 0) return; try { navigator.vibrate?.([200, 100, 200]); const Ctx = window.AudioContext || (window as any).webkitAudioContext; if (Ctx) { const ctx = new Ctx(); [880, 1174, 880].forEach((freq, i) => { const osc = ctx.createOscillator(); const gain = ctx.createGain(); osc.type = 'sine'; osc.frequency.value = freq; gain.gain.setValueAtTime(0.18, ctx.currentTime + i * 0.22); gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + i * 0.22 + 0.2); osc.connect(gain); gain.connect(ctx.destination); osc.start(ctx.currentTime + i * 0.22); osc.stop(ctx.currentTime + i * 0.22 + 0.21); }); } } catch { /* sound is best-effort */ } }, [cityRequests, isOnline]); const selectedBlip = useMemo(
    () => cityRequests.find((r) => r.id === activeBlipId) ?? null,
    [cityRequests, activeBlipId]
  );

  const handleScanNow = () => {
    setScanningPulse(true);
    onRefreshRequests();
    window.setTimeout(() => setScanningPulse(false), 900);
  };

  return (
    <div className="relative flex min-h-[470px] sm:min-h-[520px] lg:min-h-[580px] flex-col justify-between overflow-hidden rounded-3xl border border-neutral-800 bg-[#161816] text-white shadow-xl">
      {/* Full-bleed Concentric Radar Rings & Sweeping Wedge */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden"
      >
        <div className="relative flex h-[760px] w-[760px] shrink-0 items-center justify-center -translate-y-4">
          {/* Outer to inner olive-lime concentric circles */}
          <span className="absolute h-[700px] w-[700px] rounded-full border border-[#B6FF1A]/22" />
          <span className="absolute h-[510px] w-[510px] rounded-full border border-[#B6FF1A]/24" />
          <span className="absolute h-[330px] w-[330px] rounded-full border border-[#B6FF1A]/28" />
          <span className="absolute h-[170px] w-[170px] rounded-full border border-[#B6FF1A]/32" />

          {/* Rotating sweeping beam wedge when Online */}
          {isOnline && (
            <div
              className={`absolute h-[700px] w-[700px] rounded-full ${cityRequests.length === 0 ? 'animate-spin' : ''} motion-reduce:animate-none`}
              style={{
                animationDuration: '3.8s',
                background:
                  'conic-gradient(from 255deg, rgba(182, 255, 26, 0.24) 0deg, rgba(182, 255, 26, 0.11) 28deg, rgba(182, 255, 26, 0.03) 48deg, transparent 62deg)',
              }}
            />
          )}

          {/* Center Driver Dot */}
          <span
            className={`relative z-10 h-4 w-4 rounded-full transition-colors ${
              isOnline
                ? 'bg-[#B6FF1A] shadow-[0_0_18px_rgba(182,255,26,0.55)]'
                : 'bg-neutral-500'
            }`}
          />

          {/* Subtle Olive-Lime Request Dots on Rings */}
          {isOnline &&
            cityRequests.map((req, idx) => {
              const angleRad = (getBlipAngleDeg(req.id, idx) * Math.PI) / 180;
              const ratio = Math.min(0.86, Math.max(0.24, req.pickupAwayKm / activeLimitKm));
              const distPx = ratio * 245;
              const dx = Math.cos(angleRad) * distPx;
              const dy = Math.sin(angleRad) * distPx;
              const isSelected = activeBlipId === req.id;

              return (
                <button
                  key={req.id}
                  type="button"
                  onClick={() => {
                    setActiveBlipId(req.id);
                    onSelectRequest?.(req.id);
                  }}
                  aria-label={`${req.pickupName} to ${req.dropName}, ${formatINR(req.offeredFare)}`}
                  style={{
                    transform: `translate(${dx}px, ${dy}px)`,
                  }}
                  className="pointer-events-auto absolute z-20 flex h-8 w-8 items-center justify-center rounded-full cursor-pointer focus-visible:outline-2 focus-visible:outline-[#B6FF1A]"
                >
                  <span
                    className={`rounded-full transition-all ${
                      isSelected
                        ? 'h-3.5 w-3.5 bg-[#B6FF1A] ring-4 ring-[#B6FF1A]/35'
                        : 'h-2.5 w-2.5 bg-[#B6FF1A]/70 hover:bg-[#B6FF1A] hover:scale-125'
                    }`}
                  />
                </button>
              );
            })}
        </div>
      </div>

      {/* Top Subtle Utility Strip: Punjab City Search + Quick ON/OFF & Scan */}
      <div className="relative z-20 flex items-center justify-between gap-2 px-4 pt-3.5">
        {onOpenAllPakistanLocations ? (
          <button
            type="button"
            onClick={onOpenAllPakistanLocations}
            className="inline-flex min-h-[40px] max-w-[62%] items-center gap-1.5 rounded-full bg-[#242723]/90 px-3 py-1.5 text-xs font-semibold text-neutral-100 ring-1 ring-white/10 backdrop-blur-md transition-colors hover:bg-[#2F332D] cursor-pointer"
          >
            <MapPin className="h-3.5 w-3.5 shrink-0 text-[#B6FF1A]" />
            <span className="truncate">{cityName} · Suba Punjab</span>
            <Search className="h-3 w-3 shrink-0 text-neutral-400" />
          </button>
        ) : (
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-300">
            <Radar className="h-3.5 w-3.5 text-[#B6FF1A]" />
            {cityName}
          </span>
        )}

        <div className="flex items-center gap-2 shrink-0">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#242723]/90 px-3 py-1.5 text-xs font-extrabold text-[#B6FF1A] ring-1 ring-white/10 backdrop-blur-md">
            <span
              className={`h-2 w-2 rounded-full ${
                isOnline ? 'bg-[#B6FF1A] animate-pulse' : 'bg-neutral-500'
              }`}
            />
            {isOnline ? 'LIVE' : 'OFFLINE'}
          </span>
          <button
            type="button"
            onClick={handleScanNow}
            disabled={!isOnline}
            aria-label="Scan nearby rides"
            className="flex h-[38px] w-[38px] items-center justify-center rounded-full bg-[#242723]/90 text-neutral-100 ring-1 ring-white/10 backdrop-blur-md transition-colors hover:bg-[#2F332D] disabled:opacity-40 cursor-pointer"
          >
            <RefreshCw className={`h-4 w-4 ${scanningPulse ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Center Radar Area kept completely clear and unobstructed */}
      <div className="relative z-10 flex-1 pointer-events-none" />

      {/* Selected Ride Blip detail banner if user taps a dot */}
      {selectedBlip && (
        <div className="relative z-20 px-3.5 sm:px-4 -mb-1">
          <div className="flex items-center justify-between gap-2 rounded-xl border border-[#B6FF1A]/35 bg-[#232621]/95 px-3 py-2 text-xs text-white shadow-lg backdrop-blur-md">
            <div className="min-w-0 flex-1 truncate">
              <span className="font-bold text-[#B6FF1A]">
                {selectedBlip.pickupName} → {selectedBlip.dropName}
              </span>
              <span className="ml-1.5 text-neutral-300">
                ({selectedBlip.pickupAwayKm} km · {formatINR(selectedBlip.offeredFare)})
              </span>
            </div>
            <button
              type="button"
              onClick={() => setActiveBlipId(null)}
              aria-label="Close ride preview"
              className="p-1 text-neutral-400 hover:text-white cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Bottom Floating Dark Card */}
      <div className="relative z-20 p-3.5 sm:p-4">
        <div className="rounded-2xl border border-white/10 bg-[#232621]/95 p-4 shadow-2xl backdrop-blur-md space-y-3.5">
          <div className="min-w-0">
            <p className="text-sm font-semibold leading-snug text-white">
              {isOnline
                ? 'Request dhoondh rahe hain right now'
                : 'Turn Online to start receiving ride requests'}
            </p>
            <p className="mt-0.5 font-mono text-[11px] tabular-nums text-neutral-400">
              {isOnline
                ? `${cityRequests.length} sawari mili · ${activeLimitKm} km range · Suba Punjab`
                : 'Online hote hi qareebi sawariyan radar par nazar aayengi'}
            </p>
          </div>

          {/* Compact Radius Switcher */}
          <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-[#181A17] p-1">
            {RADIUS_OPTIONS.map((opt) => (
              <button
                key={opt.km}
                type="button"
                onClick={() => onChangeRadiusKm(opt.km)}
                className={`min-h-[36px] rounded-lg text-[11px] font-bold tabular-nums transition-colors cursor-pointer whitespace-nowrap ${
                  activeLimitKm === opt.km
                    ? 'bg-[#2E322B] text-[#B6FF1A] ring-1 ring-[#B6FF1A]/35'
                    : 'text-neutral-400 hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Primary Lime CTA Button when Online */}
          {isOnline && (
            <button
              type="button"
              onClick={() => {
                if (onOpenDemandView) {
                  onOpenDemandView();
                } else {
                  handleScanNow();
                }
              }}
              className="inline-flex min-h-[46px] w-full sm:w-auto items-center justify-center rounded-xl bg-[#B6FF1A] px-6 font-display text-sm font-extrabold text-slate-950 transition-colors hover:bg-[#A5EC10] active:scale-[0.98] cursor-pointer whitespace-nowrap"
            >
              Go to demand radar
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export function DriverCityRadarPanel({
  isOnline,
  onToggleOnline,
  requests,
  cityName,
  radiusKm: controlledRadiusKm,
  onChangeRadiusKm,
  onClaimFare,
  onDeclineRequest,
  onRefreshRequests,
  onBack,
  onOpenAllPakistanLocations,
  hideRadarScope = false,
}: DriverCityRadarPanelProps) {
  const [localRadiusKm, setLocalRadiusKm] = useState<number>(MAX_RADAR_RADIUS_KM);
  const radiusKm = controlledRadiusKm ?? localRadiusKm;
  const setRadiusKm = onChangeRadiusKm ?? setLocalRadiusKm;

  const [counterDrafts, setCounterDrafts] = useState<Record<string, number>>({});
  const [openCounterId, setOpenCounterId] = useState<string | null>(null);
  const [scanningPulse, setScanningPulse] = useState<boolean>(false);

  const cityRequests = useMemo(() => {
    const activeLimitKm = Math.min(radiusKm, MAX_RADAR_RADIUS_KM);
    return requests.filter(
      (r) =>
        r.status !== 'declined' &&
        r.vehicleId !== 'intercity' &&
        r.pickupAwayKm <= activeLimitKm
    );
  }, [requests, radiusKm]);

  const handleScanNow = () => {
    setScanningPulse(true);
    onRefreshRequests();
    window.setTimeout(() => setScanningPulse(false), 900);
  };

  return (
    <div className="space-y-4">
      {/* Header: Back left · Title center · Scan right */}
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
        <div className="justify-self-start">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back to Driver Mode"
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-900 shadow-sm transition-colors hover:bg-slate-900 hover:text-[#A7F432] dark:border-neutral-700 dark:bg-neutral-900 dark:text-white cursor-pointer whitespace-nowrap"
          >
            <ArrowLeft className="h-4 w-4 shrink-0" strokeWidth={2.5} />
            <span>Back</span>
          </button>
        </div>

        <div className="text-center">
          <div className="font-display text-sm font-extrabold text-slate-900 dark:text-white">
            City Radar Rides
          </div>
          <div className="text-[10px] font-medium text-slate-500 dark:text-neutral-400">
            {cityName} · {Math.min(radiusKm, MAX_RADAR_RADIUS_KM)} km
          </div>
        </div>

        <div className="justify-self-end">
          {hideRadarScope && (
            <button
              type="button"
              onClick={handleScanNow}
              disabled={!isOnline}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-900 shadow-sm transition-colors hover:border-slate-900 disabled:opacity-45 dark:border-neutral-700 dark:bg-neutral-900 dark:text-white cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className={`h-3.5 w-3.5 shrink-0 ${scanningPulse ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Scan</span>
            </button>
          )}
        </div>
      </div>

      {!hideRadarScope && (
        <DriverRadarStage
          isOnline={isOnline}
          onToggleOnline={onToggleOnline}
          requests={requests}
          cityName={cityName}
          radiusKm={radiusKm}
          onChangeRadiusKm={setRadiusKm}
          onRefreshRequests={onRefreshRequests}
          onOpenAllPakistanLocations={onOpenAllPakistanLocations}
        />
      )}

      {/* Matching Requests List */}
      {!isOnline ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-5 py-8 text-center dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100">
          <p className="text-sm font-semibold text-slate-800 dark:text-white">City Radar is paused</p>
          <p className="mt-1 text-xs text-slate-500 dark:text-neutral-400">
            Top bar se Online switch on karein taake {cityName} ki qareebi sawariyan scan ho sakein.
          </p>
        </div>
      ) : cityRequests.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-5 py-8 text-center dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100">
          <p className="text-sm font-semibold text-slate-800 dark:text-white">
            {Math.min(radiusKm, MAX_RADAR_RADIUS_KM)} km ke andar koi City Ride nahi mili
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-neutral-400">
            3 km ki had sirf City Ride ke liye hai — City to City rides pure Suba Punjab se aa sakti hain.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {cityRequests.map((req) => {
            const vehicle = getVehicleOption(req.vehicleId);
            const draftFare = counterDrafts[req.id] ?? req.offeredFare + 30;
            const isOpenCounter = openCounterId === req.id;

            return (
              <article
                key={req.id}
                className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-100"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-neutral-400">
                      <span className="font-semibold text-slate-900 dark:text-white">{req.riderName}</span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-0.5 text-slate-700 dark:text-neutral-300">
                        <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                        {req.riderRating}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{vehicle.name}</span>
                    </div>
                    <div className="mt-1.5 text-xs font-semibold text-slate-900 dark:text-white">
                      {req.pickupName} → {req.dropName}
                    </div>
                    <div className="mt-0.5 font-mono text-[11px] tabular-nums text-slate-500 dark:text-neutral-400">
                      {req.pickupAwayKm} km away · {req.distanceKm} km trip ·{' '}
                      <span className="font-sans font-semibold text-slate-700 dark:text-neutral-300">
                        {formatDriverPaymentLabel(req.paymentMethod)}
                      </span>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-mono text-base font-bold tabular-nums text-slate-900 dark:text-white">
                      {formatINR(req.offeredFare)}
                    </div>
                    <div className="text-[10px] text-slate-500 dark:text-neutral-400">
                      Est. {formatINR(req.recommendedFare)}
                    </div>
                  </div>
                </div>

                {req.status === 'bid_sent' ? (
                  <div className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:bg-amber-950/60 dark:text-amber-200">
                    Bid of{' '}
                    <strong className="font-mono tabular-nums">
                      {formatINR(req.myBidFare ?? req.offeredFare)}
                    </strong>{' '}
                    sent. Waiting for rider…
                  </div>
                ) : req.status === 'accepted' ? (
                  <button
                    type="button"
                    onClick={onBack}
                    className="mt-3 flex min-h-[40px] w-full items-center justify-center rounded-xl bg-[#ECFCCB] px-3 py-2 text-xs font-bold text-emerald-900 hover:bg-[#D9F99D] dark:bg-emerald-950/70 dark:text-emerald-200 cursor-pointer"
                  >
                    Ride accepted! Open OpenStreetMap Navigation →
                  </button>
                ) : isOpenCounter ? (
                  <div className="mt-3 flex items-center gap-2 rounded-xl bg-slate-50 p-2 dark:bg-neutral-800">
                    <div className="flex flex-1 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 dark:border-neutral-700 dark:bg-neutral-900">
                      <span className="font-mono text-xs text-slate-500 dark:text-neutral-400">Rs.</span>
                      <input
                        type="number"
                        min={20}
                        step={10}
                        value={draftFare}
                        onChange={(e) =>
                          setCounterDrafts((prev) => ({
                            ...prev,
                            [req.id]: Number(e.target.value) || req.offeredFare,
                          }))
                        }
                        className="w-full bg-transparent font-mono text-sm font-semibold tabular-nums text-slate-900 outline-none dark:text-white"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        onClaimFare(req.id, Math.max(20, draftFare));
                        setOpenCounterId(null);
                      }}
                      className="min-h-[38px] rounded-lg bg-slate-900 px-3 text-xs font-bold text-white dark:bg-[#A7F432] dark:text-slate-950 cursor-pointer"
                    >
                      Send
                    </button>
                    <button
                      type="button"
                      onClick={() => setOpenCounterId(null)}
                      aria-label="Close"
                      className="flex h-[38px] w-[38px] items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200 dark:text-neutral-400 dark:hover:bg-neutral-700 cursor-pointer"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                ) : (
                  <div className="mt-3 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onClaimFare(req.id, req.offeredFare)}
                      className="flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#A7F432] px-3 text-xs font-bold text-slate-900 hover:bg-[#95E31F] cursor-pointer"
                    >
                      <Check className="h-3.5 w-3.5" strokeWidth={2.5} />
                      Claim {formatINR(req.offeredFare)}
                    </button>
                    <button
                      type="button"
                      onClick={() => setOpenCounterId(req.id)}
                      className="min-h-[40px] rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-700 cursor-pointer"
                    >
                      Bid Higher
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeclineRequest(req.id)}
                      aria-label="Skip"
                      className="flex h-[40px] w-[40px] shrink-0 items-center justify-center rounded-xl border border-slate-200 text-slate-500 hover:bg-red-50 hover:text-red-600 dark:border-neutral-700 dark:text-neutral-400 dark:hover:bg-red-950/60 dark:hover:text-red-300 cursor-pointer"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
