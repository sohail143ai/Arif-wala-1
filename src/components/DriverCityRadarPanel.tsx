import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Power,
  Radar,
  RefreshCw,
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
}

const RADIUS_OPTIONS = [2, 5, 10, 15];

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
}: DriverCityRadarPanelProps) {
  const [radiusKm, setRadiusKm] = useState<number>(5);
  const [counterDrafts, setCounterDrafts] = useState<Record<string, number>>({});
  const [openCounterId, setOpenCounterId] = useState<string | null>(null);
  const [scanningPulse, setScanningPulse] = useState<boolean>(false);

  const cityRequests = useMemo(
    () =>
      requests.filter(
        (r) =>
          r.status !== 'declined' &&
          r.vehicleId !== 'intercity' &&
          r.pickupAwayKm <= radiusKm
      ),
    [requests, radiusKm]
  );

  const handleScanNow = () => {
    setScanningPulse(true);
    onRefreshRequests();
    window.setTimeout(() => setScanningPulse(false), 900);
  };

  return (
    <div className="space-y-4">
      {/* Header with Back Arrow */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-[38px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-900 shadow-sm transition-colors hover:bg-slate-900 hover:text-[#A7F432] cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" strokeWidth={2.5} />
          Driver Mode
        </button>
        <button
          type="button"
          onClick={onToggleOnline}
          className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-xl px-3 text-xs font-bold transition-colors cursor-pointer ${
            isOnline
              ? 'bg-[#A7F432] text-slate-900 hover:bg-[#95E31F]'
              : 'bg-slate-900 text-white hover:bg-slate-800'
          }`}
        >
          <Power className="h-3.5 w-3.5" />
          {isOnline ? 'Radar Live' : 'Offline'}
        </button>
      </div>

      {/* Live Radar Scope Card */}
      <div className="overflow-hidden rounded-2xl border border-slate-900 bg-slate-900 p-4 text-white space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-[#A7F432]">
              <Radar className={`h-3.5 w-3.5 ${isOnline ? 'animate-pulse' : ''}`} />
              City Ride Radar
            </div>
            <h3 className="mt-0.5 font-display text-base font-extrabold">
              {cityName} · {radiusKm} km range
            </h3>
          </div>
          <button
            type="button"
            onClick={handleScanNow}
            disabled={!isOnline}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3 text-xs font-semibold text-white transition-colors hover:border-[#A7F432] hover:text-[#A7F432] disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${scanningPulse ? 'animate-spin' : ''}`} />
            Scan
          </button>
        </div>

        {/* Concentric Radar Scope */}
        <div className="relative mx-auto aspect-square w-full max-w-[230px] overflow-hidden rounded-full border border-emerald-500/30 bg-[#0B1220]">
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
            {radiusKm} km
          </span>
          <span className="absolute left-1/2 top-[22%] -translate-x-1/2 font-mono text-[9px] text-emerald-300/50">
            {Math.round((radiusKm / 2) * 10) / 10} km
          </span>

          {/* Driver center marker */}
          <div className="absolute left-1/2 top-1/2 flex h-5 w-5 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-slate-950 bg-[#A7F432] shadow-md">
            <div className="h-1.5 w-1.5 rounded-full bg-slate-950" />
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
            <span>Scan Radius</span>
            <span className="font-mono font-bold text-[#A7F432]">
              {isOnline ? cityRequests.length : 0} sawari mili
            </span>
          </div>
          <div className="grid grid-cols-4 gap-1.5">
            {RADIUS_OPTIONS.map((km) => (
              <button
                key={km}
                type="button"
                onClick={() => setRadiusKm(km)}
                className={`min-h-[36px] rounded-lg border text-xs font-bold tabular-nums transition-colors cursor-pointer ${
                  radiusKm === km
                    ? 'border-[#A7F432] bg-[#A7F432] text-slate-900'
                    : 'border-slate-700 bg-slate-800 text-slate-200 hover:border-slate-500'
                }`}
              >
                {km} km
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Matching Requests List */}
      {!isOnline ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-5 py-8 text-center">
          <p className="text-sm font-semibold text-slate-800">City Radar is paused</p>
          <p className="mt-1 text-xs text-slate-500">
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
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-5 py-8 text-center">
          <p className="text-sm font-semibold text-slate-800">
            {radiusKm} km ke andar koi sawari nahi mili
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Radius barha kar 10 km ya 15 km try karein, ya Scan button dabayein.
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
                className="rounded-2xl border border-slate-200 bg-white p-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                      <span className="font-semibold text-slate-900">{req.riderName}</span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-0.5 text-slate-700">
                        <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                        {req.riderRating}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{vehicle.name}</span>
                    </div>
                    <div className="mt-1.5 text-xs font-semibold text-slate-900">
                      {req.pickupName} → {req.dropName}
                    </div>
                    <div className="mt-0.5 font-mono text-[11px] tabular-nums text-slate-500">
                      {req.pickupAwayKm} km away · {req.distanceKm} km trip ·{' '}
                      <span className="font-sans font-semibold text-slate-700">
                        {formatDriverPaymentLabel(req.paymentMethod)}
                      </span>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-mono text-base font-bold tabular-nums text-slate-900">
                      {formatINR(req.offeredFare)}
                    </div>
                    <div className="text-[10px] text-slate-500">
                      Est. {formatINR(req.recommendedFare)}
                    </div>
                  </div>
                </div>

                {req.status === 'bid_sent' ? (
                  <div className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-900">
                    Bid of{' '}
                    <strong className="font-mono tabular-nums">
                      {formatINR(req.myBidFare ?? req.offeredFare)}
                    </strong>{' '}
                    sent. Waiting for rider…
                  </div>
                ) : req.status === 'accepted' ? (
                  <div className="mt-3 rounded-xl bg-[#ECFCCB] px-3 py-2 text-xs font-semibold text-emerald-900">
                    Ride accepted! Return to Driver Mode to complete.
                  </div>
                ) : isOpenCounter ? (
                  <div className="mt-3 flex items-center gap-2 rounded-xl bg-slate-50 p-2">
                    <div className="flex flex-1 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5">
                      <span className="font-mono text-xs text-slate-500">Rs.</span>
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
                        className="w-full font-mono text-sm font-semibold tabular-nums text-slate-900 outline-none"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        onClaimFare(req.id, Math.max(20, draftFare));
                        setOpenCounterId(null);
                      }}
                      className="min-h-[38px] rounded-lg bg-slate-900 px-3 text-xs font-bold text-white cursor-pointer"
                    >
                      Send
                    </button>
                    <button
                      type="button"
                      onClick={() => setOpenCounterId(null)}
                      aria-label="Close"
                      className="flex h-[38px] w-[38px] items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200 cursor-pointer"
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
                      className="min-h-[40px] rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
                    >
                      Bid Higher
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeclineRequest(req.id)}
                      aria-label="Skip"
                      className="flex h-[40px] w-[40px] shrink-0 items-center justify-center rounded-xl border border-slate-200 text-slate-500 hover:bg-red-50 hover:text-red-600 cursor-pointer"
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
