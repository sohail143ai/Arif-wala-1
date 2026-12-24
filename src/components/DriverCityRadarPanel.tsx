import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  MapPin,
  Power,
  Radar,
  RefreshCw,
  Search,
  Star,
  X,
} from 'lucide-react';
import { DriverRequestItem } from '../types/ride';
import { formatINR, getVehicleOption } from '../utils/fare';
import { formatDriverPaymentLabel } from './DriverPaymentsPanel';

interface DriverCityRadarPanelProps {
  isOnline: boolean;
  onToggleOnline: () => void;
  requests: DriverRequestItem[];
  cityName: string;
  onClaimFare: (reqId: string, fare: number) => void;
  onDeclineRequest: (reqId: string) => void;
  onRefreshRequests: () => void;
  onBack: () => void;
  onOpenAllPakistanLocations?: () => void;
}

const MAX_RADAR_RADIUS_KM = 3;

const RADIUS_OPTIONS = [
  { km: 1, label: '1 km' },
  { km: 2, label: '2 km' },
  { km: 3, label: '3 km (Max)' },
];

// Deterministic radar blip angle from request id so blips never jump wildly
function getBlipAngleDeg(id: string, idx: number): number {
  let hash = 0;
  for (let i = 0; i < id.length; i++) {
    hash = (hash * 31 + id.charCodeAt(i)) % 360;
  }
  return (hash + idx * 57) % 360;
}

export function DriverCityRadarPanel({
  isOnline,
  onToggleOnline,
  requests,
  cityName,
  onClaimFare,
  onDeclineRequest,
  onRefreshRequests,
  onBack,
  onOpenAllPakistanLocations,
}: DriverCityRadarPanelProps) {
  const [radiusKm, setRadiusKm] = useState<number>(MAX_RADAR_RADIUS_KM);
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
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-900 shadow-sm transition-colors hover:bg-slate-900 hover:text-[#A7F432] dark:border-neutral-700 dark:bg-neutral-900 dark:text-white cursor-pointer whitespace-nowrap"
          >
            <ArrowLeft className="h-4 w-4 shrink-0" strokeWidth={2.5} />
            <span className="hidden sm:inline">Back</span>
          </button>
        </div>

        <div className="text-center">
          <div className="font-display text-sm font-extrabold text-slate-900 dark:text-white">
            Driver Radar
          </div>
          <div className="text-[10px] font-medium text-slate-500 dark:text-neutral-400">
            Suba Punjab Service
          </div>
        </div>

        <div className="justify-self-end">
          <button
            type="button"
            onClick={handleScanNow}
            disabled={!isOnline}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-bold text-slate-900 shadow-sm transition-colors hover:border-slate-900 disabled:opacity-45 dark:border-neutral-700 dark:bg-neutral-900 dark:text-white cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className={`h-3.5 w-3.5 shrink-0 ${scanningPulse ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Scan</span>
          </button>
        </div>
      </div>

      {/* Prominent ON / OFF Button directly ABOVE the Radar */}
      <div className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm space-y-2.5 dark:border-neutral-800 dark:bg-neutral-900">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-900 dark:text-white">
              <span
                className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                  isOnline ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'
                }`}
              />
              {isOnline ? 'Radar is ON (Online)' : 'Radar is OFF (Offline)'}
            </div>
            <p className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-neutral-400">
              {isOnline
                ? `Active in ${cityName} · Receiving live ride bids`
                : 'ON karein taake sawariyan scan ho sakein'}
            </p>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={isOnline}
            aria-label={isOnline ? 'Turn driver radar off' : 'Turn driver radar on'}
            onClick={onToggleOnline}
            className={`inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full border p-1 shadow-sm transition-colors cursor-pointer ${
              isOnline
                ? 'border-[#8BD61D] bg-[#A7F432] text-slate-900'
                : 'border-slate-300 bg-slate-100 text-slate-700 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-300'
            }`}
          >
            <span
              className={`inline-flex min-h-[34px] items-center gap-1 rounded-full px-3 text-xs font-extrabold transition-colors whitespace-nowrap ${
                !isOnline
                  ? 'bg-slate-900 text-white shadow-sm dark:bg-neutral-600'
                  : 'text-slate-700/70'
              }`}
            >
              OFF
            </span>
            <span
              className={`inline-flex min-h-[34px] items-center gap-1 rounded-full px-3 text-xs font-extrabold transition-colors whitespace-nowrap ${
                isOnline
                  ? 'bg-slate-900 text-[#A7F432] shadow-sm'
                  : 'text-slate-500 dark:text-neutral-400'
              }`}
            >
              <Power className="h-3 w-3" strokeWidth={2.6} />
              ON
            </span>
          </button>
        </div>

        {/* All-Pakistan Cities, Villages (Gaon) & Stops Picker */}
        {onOpenAllPakistanLocations && (
          <button
            type="button"
            onClick={onOpenAllPakistanLocations}
            className="flex min-h-[42px] w-full items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 text-left text-xs transition-colors hover:border-slate-900 hover:bg-white dark:border-neutral-700 dark:bg-neutral-800 dark:hover:border-[#A7F432] cursor-pointer"
          >
            <span className="flex min-w-0 items-center gap-2">
              <MapPin className="h-4 w-4 shrink-0 text-[#01411C] dark:text-[#A7F432]" />
              <span className="min-w-0">
                <span className="block truncate font-bold text-slate-900 dark:text-white">
                  {cityName} · Punjab Search
                </span>
                <span className="block truncate text-[10px] text-slate-500 dark:text-neutral-400">
                  Punjab ke Tamam Shahar, Gaon, Chaks &amp; Stops
                </span>
              </span>
            </span>
            <Search className="h-3.5 w-3.5 shrink-0 text-slate-500 dark:text-neutral-400" />
          </button>
        )}
      </div>

      {/* Live Radar Scope Card */}
      <div className="overflow-hidden rounded-2xl border border-slate-900 bg-slate-900 p-4 text-white space-y-4">
        <div className="text-center">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-[#A7F432]">
            <Radar className={`h-3.5 w-3.5 ${isOnline ? 'animate-pulse' : ''}`} />
            {isOnline ? 'Radar Live' : 'Radar Paused'}
          </div>
          <h3 className="mt-0.5 font-display text-base font-extrabold">
            {cityName} · {Math.min(radiusKm, MAX_RADAR_RADIUS_KM)} km range
          </h3>
        </div>

        {/* Concentric Radar Scope */}
        <div className="relative mx-auto aspect-square w-full max-w-[238px] overflow-hidden rounded-full border border-emerald-500/30 bg-[#0B1220]">
          {/* Crosshairs */}
          <div className="absolute inset-x-0 top-1/2 h-px bg-emerald-500/20" />
          <div className="absolute inset-y-0 left-1/2 w-px bg-emerald-500/20" />

          {/* Concentric rings */}
          <div className="absolute inset-[16%] rounded-full border border-emerald-500/25" />
          <div className="absolute inset-[33%] rounded-full border border-emerald-500/25" />
          <div className="absolute inset-[49%] rounded-full border border-emerald-500/35" />

          {/* Sweeping radar beam */}
          {isOnline && (
            <div
              className="absolute inset-0 animate-spin rounded-full"
              style={{
                animationDuration: '3.2s',
                background:
                  'conic-gradient(from 0deg, rgba(167,244,50,0.28) 0deg, rgba(167,244,50,0.06) 45deg, transparent 90deg)',
              }}
            />
          )}

          {/* Range labels */}
          <span className="absolute left-1/2 top-2 -translate-x-1/2 font-mono text-[9px] text-emerald-300/70">
            {Math.min(radiusKm, MAX_RADAR_RADIUS_KM)} km max
          </span>
          <span className="absolute left-1/2 top-[22%] -translate-x-1/2 font-mono text-[9px] text-emerald-300/50">
            {Math.round((Math.min(radiusKm, MAX_RADAR_RADIUS_KM) / 2) * 10) / 10} km
          </span>

          {/* Clean Center Driver Marker (ON/OFF button moved above the radar) */}
          <div className="pointer-events-none absolute left-1/2 top-1/2 z-10 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center">
            <span className="relative flex h-6 w-6 items-center justify-center">
              {isOnline && (
                <span className="absolute inset-0 animate-ping rounded-full bg-[#A7F432]/40" />
              )}
              <span
                className={`relative h-3.5 w-3.5 rounded-full border-2 border-white shadow-md ${
                  isOnline ? 'bg-[#A7F432]' : 'bg-slate-500'
                }`}
              />
            </span>
            <span className="mt-0.5 rounded bg-slate-950/90 px-1.5 py-0.5 font-mono text-[8px] font-extrabold tracking-wide text-white">
              YOU
            </span>
          </div>

          {/* Ride request blips */}
          {isOnline &&
            cityRequests.map((req, idx) => {
              const angleRad = (getBlipAngleDeg(req.id, idx) * Math.PI) / 180;
              const ratio = Math.min(0.88, Math.max(0.18, req.pickupAwayKm / radiusKm));
              const xPct = 50 + Math.cos(angleRad) * ratio * 44;
              const yPct = 50 + Math.sin(angleRad) * ratio * 44;
              return (
                <div
                  key={req.id}
                  title={`${req.pickupName} · ${req.pickupAwayKm} km · ${formatINR(req.offeredFare)}`}
                  style={{ left: `${xPct}%`, top: `${yPct}%` }}
                  className="absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center"
                >
                  <span className="h-3 w-3 rounded-full border border-slate-950 bg-[#A7F432] shadow" />
                  <span className="mt-0.5 rounded bg-slate-950/90 px-1 font-mono text-[8px] font-bold text-[#A7F432] whitespace-nowrap">
                    {req.pickupAwayKm}km
                  </span>
                </div>
              );
            })}
        </div>

        {/* Radius Filter Chips */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px] text-slate-300">
            <span>Scan Radius (Max 3 km)</span>
            <span className="font-mono font-bold text-[#A7F432]">
              {isOnline ? cityRequests.length : 0} sawari mili
            </span>
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {RADIUS_OPTIONS.map((opt) => (
              <button
                key={opt.km}
                type="button"
                onClick={() => setRadiusKm(opt.km)}
                className={`min-h-[36px] rounded-lg border text-xs font-bold tabular-nums transition-colors cursor-pointer ${
                  radiusKm === opt.km
                    ? 'border-[#A7F432] bg-[#A7F432] text-slate-900'
                    : 'border-slate-700 bg-slate-800 text-slate-200 hover:border-slate-500'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Matching Requests List */}
      {!isOnline ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-5 py-8 text-center dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100">
          <p className="text-sm font-semibold text-slate-800 dark:text-white">City Radar is paused</p>
          <p className="mt-1 text-xs text-slate-500 dark:text-neutral-400">
            Radar live karein taake {cityName} ki qareebi sawariyan scan ho sakein.
          </p>
          <button
            type="button"
            onClick={onToggleOnline}
            className="mt-4 min-h-[42px] rounded-xl bg-[#A7F432] px-5 text-xs font-bold text-slate-900 hover:bg-[#95E31F] cursor-pointer"
          >
            Start Live Radar
          </button>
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
