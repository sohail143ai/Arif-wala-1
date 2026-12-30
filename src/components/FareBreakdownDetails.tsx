import { FareBreakdownSnapshot, StoredFareComponents } from '../types/ride';
import { formatFareCurrency } from '../utils/adminFareEngine';

interface FareBreakdownDetailsProps {
  breakdown?: FareBreakdownSnapshot;
  storedFare?: StoredFareComponents;
  agreedFare: number;
  offeredFare?: number;
  currency?: string;
}

/**
 * Post-completion fare breakdown (rendered ONLY after a ride is completed).
 * Prefers the persisted completion snapshot, then any already-stored Firestore
 * fare fields, and gracefully shows the stored total + offered/bidding diff
 * for legacy rides without inventing missing amounts.
 */
export function FareBreakdownDetails({
  breakdown,
  storedFare,
  agreedFare,
  offeredFare,
  currency,
}: FareBreakdownDetailsProps) {
  const effectiveCurrency = breakdown?.currency || storedFare?.currency || currency || 'PKR';
  const fmt = (amount: number) => formatFareCurrency(amount, effectiveCurrency);

  if (!breakdown) {
    const hasStoredLines = Boolean(
      storedFare &&
        (storedFare.baseFare !== undefined ||
          storedFare.distanceCharge !== undefined ||
          storedFare.timeCharge !== undefined ||
          storedFare.extrasCharge !== undefined ||
          (storedFare.surgeMultiplier !== undefined && storedFare.surgeMultiplier > 1) ||
          (storedFare.surcharge !== undefined && storedFare.surcharge > 0) ||
          (storedFare.discount !== undefined && storedFare.discount > 0) ||
          storedFare.subtotal !== undefined ||
          storedFare.tax !== undefined)
    );
    const baseTotalForAdj =
      storedFare?.total !== undefined ? storedFare.total : offeredFare;
    const adjDiff =
      baseTotalForAdj !== undefined ? Math.round(agreedFare - baseTotalForAdj) : 0;

    return (
      <div className="space-y-1.5 rounded-xl border border-slate-200 bg-slate-50 p-3 text-left text-xs text-slate-600">
        <div className="font-bold text-slate-900">Fare Breakdown</div>

        {storedFare?.baseFare !== undefined && (
          <div className="flex items-center justify-between">
            <span>Base fare</span>
            <span className="font-mono tabular-nums text-slate-800">
              {fmt(storedFare.baseFare)}
            </span>
          </div>
        )}

        {storedFare?.distanceCharge !== undefined && (
          <div className="flex items-center justify-between">
            <span>Distance charge</span>
            <span className="font-mono tabular-nums text-slate-800">
              {fmt(storedFare.distanceCharge)}
            </span>
          </div>
        )}

        {storedFare?.timeCharge !== undefined && (
          <div className="flex items-center justify-between">
            <span>Time charge</span>
            <span className="font-mono tabular-nums text-slate-800">
              {fmt(storedFare.timeCharge)}
            </span>
          </div>
        )}

        {storedFare?.extrasCharge !== undefined && storedFare.extrasCharge > 0 && (
          <div className="flex items-center justify-between">
            <span>Cargo &amp; helpers</span>
            <span className="font-mono tabular-nums text-slate-800">
              +{fmt(storedFare.extrasCharge)}
            </span>
          </div>
        )}

        {storedFare?.surgeMultiplier !== undefined && storedFare.surgeMultiplier > 1 && (
          <div className="flex items-center justify-between text-amber-700">
            <span>Surge multiplier</span>
            <span className="font-mono tabular-nums">×{storedFare.surgeMultiplier}</span>
          </div>
        )}

        {storedFare?.surcharge !== undefined && storedFare.surcharge > 0 && (
          <div className="flex items-center justify-between text-amber-700">
            <span>Surcharge</span>
            <span className="font-mono tabular-nums">+{fmt(storedFare.surcharge)}</span>
          </div>
        )}

        {storedFare?.discount !== undefined && storedFare.discount > 0 && (
          <div className="flex items-center justify-between text-emerald-700">
            <span>Promo / Discount</span>
            <span className="font-mono tabular-nums">-{fmt(storedFare.discount)}</span>
          </div>
        )}

        {storedFare?.subtotal !== undefined && (
          <div className="flex items-center justify-between border-t border-slate-200 pt-1.5">
            <span>Subtotal</span>
            <span className="font-mono tabular-nums text-slate-800">
              {fmt(storedFare.subtotal)}
            </span>
          </div>
        )}

        {storedFare?.tax !== undefined && (
          <div className="flex items-center justify-between">
            <span>
              Tax{storedFare.taxPercent !== undefined ? ` (${storedFare.taxPercent}%)` : ''}
            </span>
            <span className="font-mono tabular-nums text-slate-800">
              {fmt(storedFare.tax)}
            </span>
          </div>
        )}

        {offeredFare != null && offeredFare !== agreedFare && (
          <div className="flex items-center justify-between">
            <span>Offered fare</span>
            <span className="font-mono tabular-nums text-slate-800">
              {fmt(offeredFare)}
            </span>
          </div>
        )}

        {storedFare?.total !== undefined && storedFare.total !== agreedFare && (
          <div className="flex items-center justify-between">
            <span>Estimated total</span>
            <span className="font-mono tabular-nums text-slate-800">
              {fmt(storedFare.total)}
            </span>
          </div>
        )}

        {adjDiff !== 0 && (
          <div className="flex items-center justify-between text-slate-700">
            <span>Bidding adjustment</span>
            <span className="font-mono tabular-nums">
              {adjDiff > 0 ? `+${fmt(adjDiff)}` : `-${fmt(Math.abs(adjDiff))}`}
            </span>
          </div>
        )}

        <div className="flex items-center justify-between border-t border-slate-200 pt-1.5 font-bold text-slate-900">
          <span>Total charged</span>
          <span className="font-mono tabular-nums">{fmt(agreedFare)}</span>
        </div>

        <p className="text-[11px] text-slate-500">
          {hasStoredLines
            ? 'Showing all stored fare fields available for this ride.'
            : 'Full itemized breakdown is unavailable for this older ride.'}
        </p>
      </div>
    );
  }

  const minFareAdjustment = breakdown.minFareApplied
    ? Math.max(0, breakdown.minFare - breakdown.rawMeteredFare)
    : 0;
  const surgePercentIncrease =
    breakdown.surgeMultiplierApplied > 1
      ? Math.round(breakdown.baseSubtotal * (breakdown.surgeMultiplierApplied - 1))
      : 0;
  const totalFlatSurcharge = breakdown.surgeFlatApplied + breakdown.zoneFlatApplied;
  const bidAdjustment = Math.round(agreedFare - breakdown.total);

  return (
    <div className="space-y-1.5 rounded-xl border border-slate-200 bg-slate-50 p-3 text-left text-xs text-slate-600">
      <div className="font-bold text-slate-900">Fare Breakdown</div>

      <div className="flex items-center justify-between">
        <span>Base fare</span>
        <span className="font-mono tabular-nums text-slate-800">
          {fmt(breakdown.baseFare)}
        </span>
      </div>

      <div className="flex items-center justify-between">
        <span>Distance charge ({breakdown.distanceKm} km)</span>
        <span className="font-mono tabular-nums text-slate-800">
          {fmt(breakdown.distanceCharge)}
        </span>
      </div>

      <div className="flex items-center justify-between">
        <span>Time charge ({breakdown.durationMin} min)</span>
        <span className="font-mono tabular-nums text-slate-800">
          {fmt(breakdown.timeCharge)}
        </span>
      </div>

      {breakdown.extrasCharge > 0 && (
        <div className="flex items-center justify-between">
          <span>Cargo &amp; helpers</span>
          <span className="font-mono tabular-nums text-slate-800">
            +{fmt(breakdown.extrasCharge)}
          </span>
        </div>
      )}

      {breakdown.minFareApplied && minFareAdjustment > 0 && (
        <div className="flex items-center justify-between text-amber-700">
          <span>Minimum fare adjustment</span>
          <span className="font-mono tabular-nums">+{fmt(minFareAdjustment)}</span>
        </div>
      )}

      {surgePercentIncrease > 0 && (
        <div className="flex items-center justify-between text-amber-700">
          <span>Surge / Zone (×{breakdown.surgeMultiplierApplied})</span>
          <span className="font-mono tabular-nums">+{fmt(surgePercentIncrease)}</span>
        </div>
      )}

      {totalFlatSurcharge > 0 && (
        <div className="flex items-center justify-between text-amber-700">
          <span>Surcharge</span>
          <span className="font-mono tabular-nums">+{fmt(totalFlatSurcharge)}</span>
        </div>
      )}

      {breakdown.promoDiscountApplied > 0 && (
        <div className="flex items-center justify-between text-emerald-700">
          <span>Promo / Discount</span>
          <span className="font-mono tabular-nums">
            -{fmt(breakdown.promoDiscountApplied)}
          </span>
        </div>
      )}

      <div className="flex items-center justify-between border-t border-slate-200 pt-1.5">
        <span>Subtotal</span>
        <span className="font-mono tabular-nums text-slate-800">
          {fmt(breakdown.subtotal)}
        </span>
      </div>

      <div className="flex items-center justify-between">
        <span>Tax ({breakdown.taxPercent}%)</span>
        <span className="font-mono tabular-nums text-slate-800">
          {fmt(breakdown.tax)}
        </span>
      </div>

      {bidAdjustment !== 0 && (
        <>
          <div className="flex items-center justify-between text-slate-700">
            <span>Estimated total</span>
            <span className="font-mono tabular-nums">{fmt(breakdown.total)}</span>
          </div>
          <div className="flex items-center justify-between text-slate-700">
            <span>Bidding adjustment</span>
            <span className="font-mono tabular-nums">
              {bidAdjustment > 0 ? `+${fmt(bidAdjustment)}` : `-${fmt(Math.abs(bidAdjustment))}`}
            </span>
          </div>
        </>
      )}

      <div className="flex items-center justify-between border-t border-slate-200 pt-1.5 text-sm font-bold text-slate-900">
        <span>Total charged</span>
        <span className="font-mono tabular-nums">{fmt(agreedFare)}</span>
      </div>
    </div>
  );
}
