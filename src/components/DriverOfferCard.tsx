import { useState } from 'react';
import { Check, Star, UserRound, X } from 'lucide-react';
import { DriverOffer } from '../types/ride';
import { formatINR } from '../utils/fare';

interface DriverOfferCardProps {
  offer: DriverOffer;
  riderOfferedFare: number;
  minFareFloor?: number;
  onAccept: (offer: DriverOffer) => void;
  onCounter: (offerId: string, counterFare: number) => void;
  onDecline: (offerId: string) => void;
}

export function DriverOfferCard({
  offer,
  riderOfferedFare,
  minFareFloor,
  onAccept,
  onCounter,
  onDecline,
}: DriverOfferCardProps) {
  const effectiveFloor = Math.max(0, minFareFloor ?? riderOfferedFare);
  const [imgFailed, setImgFailed] = useState(false);
  const [showCounter, setShowCounter] = useState(false);
  const [counterValue, setCounterValue] = useState(
    Math.max(effectiveFloor, riderOfferedFare, Math.round((riderOfferedFare + offer.claimedFare) / 2 / 5) * 5)
  );

  const diff = offer.claimedFare - riderOfferedFare;
  const isExactMatch = diff === 0;

  return (
    <article className="rounded-2xl border border-slate-200 bg-white p-4 transition-colors hover:border-slate-300">
      <div className="flex items-start gap-3">
        {/* Driver Portrait Avatar with resilient fallback */}
        <div className="h-12 w-12 shrink-0 overflow-hidden rounded-full bg-slate-100">
          {!imgFailed ? (
            <img
              src={offer.driver.avatarUrl}
              alt={offer.driver.name}
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-slate-400">
              <UserRound className="h-6 w-6" />
            </div>
          )}
        </div>

        {/* Driver info & unboxed metadata */}
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h4 className="truncate font-display text-sm font-bold text-slate-900">
                {offer.driver.name}
              </h4>
              <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                <span className="inline-flex items-center gap-0.5 font-medium text-slate-800">
                  <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                  <span className="tabular-nums">{offer.driver.rating}</span>
                </span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{offer.driver.trips} trips</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{offer.etaMin} min</span>
              </div>
            </div>

            <div className="text-right shrink-0">
              <div className="font-mono text-lg font-bold tabular-nums text-slate-900">
                {formatINR(offer.claimedFare)}
              </div>
              <div
                className={`text-[11px] font-semibold ${
                  diff <= 0 ? 'text-emerald-700' : 'text-amber-700'
                }`}
              >
                {diff < 0 ? `${formatINR(diff)} below your fare` : isExactMatch ? 'Matches offer' : `+${formatINR(diff)} counter`}
              </div>
            </div>
          </div>

          <div className="mt-2 text-xs text-slate-600">
            <span>{offer.driver.vehicleModel}</span>
            <span aria-hidden="true" className="mx-1.5 text-slate-300">
              ·
            </span>
            <span className="font-mono text-[11px] text-slate-500">
              {offer.driver.plateNumber}
            </span>
          </div>

          {offer.message && (
            <p className="mt-1.5 text-xs text-slate-500">{offer.message}</p>
          )}
        </div>
      </div>

      {/* Counter-offer status or inline counter controls */}
      {offer.status === 'countered' ? (
        <div className="mt-3 flex items-center justify-between rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-900">
          <span>
            Counter-bid sent:{' '}
            <strong className="font-mono tabular-nums">
              {formatINR(offer.userCounterFare ?? riderOfferedFare)}
            </strong>
            . Waiting for response…
          </span>
        </div>
      ) : showCounter ? (
        <div className="mt-3 flex items-center gap-2 rounded-xl bg-slate-50 p-2">
          <div className="flex flex-1 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5">
            <span className="font-mono text-xs text-slate-500">Rs.</span>
            <input
              type="number"
              min={effectiveFloor}
              step={10}
              value={counterValue}
              onChange={(e) => setCounterValue(Math.max(0, Number(e.target.value) || 0))}
              onBlur={() => {
                if (effectiveFloor > 0 && counterValue < effectiveFloor) {
                  setCounterValue(effectiveFloor);
                }
              }}
              className="w-full font-mono text-sm font-semibold tabular-nums text-slate-900 outline-none"
              aria-label="Counter fare amount"
            />
          </div>
          <button
            type="button"
            onClick={() => {
              const safeBid = Math.max(effectiveFloor, counterValue);
              onCounter(offer.id, safeBid);
              setShowCounter(false);
            }}
            className="min-h-[38px] rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white transition-colors hover:bg-slate-800 whitespace-nowrap cursor-pointer"
          >
            Send Bid
          </button>
          <button
            type="button"
            onClick={() => setShowCounter(false)}
            aria-label="Cancel counter"
            className="flex h-[38px] w-[38px] items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      ) : (
        <div className="mt-3 flex items-center gap-2">
          <button
            type="button"
            onClick={() => onAccept(offer)}
            className="flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#A7F432] px-4 text-sm font-bold text-slate-900 transition-colors hover:bg-[#95E31F] active:scale-[0.98] cursor-pointer"
          >
            <Check className="h-4 w-4" strokeWidth={2.5} />
            Accept {formatINR(offer.claimedFare)}
          </button>
          <button
            type="button"
            onClick={() => setShowCounter(true)}
            className="min-h-[42px] rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 whitespace-nowrap cursor-pointer"
          >
            Counter
          </button>
          <button
            type="button"
            onClick={() => onDecline(offer.id)}
            aria-label={`Decline offer from ${offer.driver.name}`}
            className="flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-xl border border-slate-200 text-slate-500 transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-600 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
    </article>
  );
}
