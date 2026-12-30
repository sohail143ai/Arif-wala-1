import { FareBreakdownSnapshot, StoredFareComponents } from '../types/ride';
import { formatFareCurrency } from '../utils/adminFareEngine';

interface FareBreakdownDetailsProps { breakdown?: FareBreakdownSnapshot; storedFare?: StoredFareComponents; agreedFare: number; offeredFare?: number; currency?: string; distanceKm?: number; }

/** Post-completion only (City, City to City, Private, Shared): fare, company cut, sales tax, tax cut, remaining, kilometers. Never before booking. */
export function FareBreakdownDetails({ breakdown, storedFare, agreedFare, currency, distanceKm }: FareBreakdownDetailsProps) {
  const effectiveCurrency = breakdown?.currency || storedFare?.currency || currency || 'PKR';
  const fmt = (amount: number) => formatFareCurrency(Math.round(amount), effectiveCurrency);
  const fare = Math.max(0, Math.round(agreedFare || breakdown?.total || storedFare?.total || 0));
  const companyCut = Math.round((fare * (breakdown?.companyCutPercent ?? 18)) / 100);
  const salesTaxPercent = breakdown?.taxPercent ?? storedFare?.taxPercent;
  const salesTax = salesTaxPercent !== undefined ? Math.round((fare * salesTaxPercent) / 100) : Math.round(breakdown?.tax ?? storedFare?.tax ?? 0);
  const taxCut = salesTax;
  const remaining = Math.max(0, fare - companyCut - taxCut);
  const kilometers = distanceKm ?? breakdown?.distanceKm;
  const row = (label: string, value: string, strong = false) => (<div className={strong ? 'flex items-center justify-between border-t border-slate-200 pt-1.5 text-sm font-bold text-slate-900' : 'flex items-center justify-between'}><span>{label}</span><span className="font-mono tabular-nums text-slate-800">{value}</span></div>);
  return (<div className="space-y-1.5 rounded-xl border border-slate-200 bg-slate-50 p-3 text-left text-xs text-slate-600"><div className="font-bold text-slate-900">Fare detail</div>{row('Fare', fmt(fare))}{row('Company cut', '-' + fmt(companyCut))}{row('Sales tax', fmt(salesTax))}{row('Tax cut', '-' + fmt(taxCut))}{row('Remaining', fmt(remaining), true)}{kilometers !== undefined && row('Kilometers', Number(kilometers).toFixed(1) + ' km')}</div>);
}
