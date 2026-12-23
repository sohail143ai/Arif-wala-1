import { useState } from 'react';
import {
  Banknote,
  Building2,
  CheckCircle2,
  Landmark,
  Smartphone,
  Star,
  Wallet,
  X,
} from 'lucide-react';
import {
  DriverPaymentAccounts,
  DriverSettlementReceipt,
} from '../types/ride';
import { formatINR } from '../utils/fare';
import { formatDriverPaymentLabel } from './DriverPaymentsPanel';

interface DriverSettlementModalProps {
  receipt: DriverSettlementReceipt;
  paymentAccounts: DriverPaymentAccounts;
  onConfirmPaid: () => void;
}

export function DriverSettlementModal({
  receipt,
  paymentAccounts,
  onConfirmPaid,
}: DriverSettlementModalProps) {
  const [passengerRating, setPassengerRating] = useState(5);
  const method = receipt.paymentMethod;
  const methodLabel = formatDriverPaymentLabel(method);

  const accountHint =
    method === 'easypaisa'
      ? {
          title: 'EasyPaisa Account',
          detail: paymentAccounts.easypaisaNumber
            ? `${paymentAccounts.easypaisaTitle || 'Driver'} · ${paymentAccounts.easypaisaNumber}`
            : 'Driver ko EasyPaisa number par payment bhejein',
          Icon: Smartphone,
        }
      : method === 'jazzcash'
      ? {
          title: 'JazzCash Account',
          detail: paymentAccounts.jazzcashNumber
            ? `${paymentAccounts.jazzcashTitle || 'Driver'} · ${paymentAccounts.jazzcashNumber}`
            : 'Driver ko JazzCash number par payment bhejein',
          Icon: Wallet,
        }
      : method === 'bank'
      ? {
          title: paymentAccounts.bankName || 'Bank Transfer',
          detail: paymentAccounts.bankAccountOrIban
            ? `${paymentAccounts.bankAccountTitle || 'Driver'} · ${paymentAccounts.bankAccountOrIban}`
            : 'Driver ke Bank Account / IBAN par transfer karein',
          Icon: Building2,
        }
      : {
          title: 'Cash (Naqad Payment)',
          detail: 'Customer se naqad kiraya wasool karein.',
          Icon: Banknote,
        };

  const PayIcon = accountHint.Icon;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Trip complete payment settlement"
      className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm"
    >
      <div className="panel-scroll max-h-[92vh] w-full max-w-md overflow-y-auto rounded-3xl border border-slate-200 bg-white text-slate-900 shadow-2xl dark:border-neutral-800 dark:bg-neutral-950 dark:text-neutral-100">
        {/* Header */}
        <div className="relative bg-slate-950 px-5 pt-5 pb-4 text-white">
          <button
            type="button"
            onClick={onConfirmPaid}
            aria-label="Close receipt"
            className="absolute right-3.5 top-3.5 flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>

          <div className="inline-flex items-center gap-1.5 rounded-full bg-[#A7F432]/15 px-2.5 py-1 text-[11px] font-bold text-[#A7F432]">
            <CheckCircle2 className="h-3.5 w-3.5" />
            Ride Mukammal · Payment Summary
          </div>
          <h2 className="mt-2 font-display text-lg font-extrabold leading-tight">
            {receipt.pickupName} → {receipt.dropName}
          </h2>
          <p className="mt-0.5 text-xs text-slate-300">
            Passenger: {receipt.riderName} · {receipt.distanceKm} km
          </p>
        </div>

        <div className="space-y-4 p-5">
          {/* Customer Payment Method Box */}
          <div className="rounded-2xl border-2 border-[#A7F432] bg-[#F7FEE7] p-4 dark:bg-[#A7F432]/10">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wide text-slate-700 dark:text-[#A7F432]">
                  Customer Payment ({methodLabel})
                </div>
                <div className="mt-0.5 font-mono text-3xl font-extrabold tabular-nums text-slate-950 dark:text-white">
                  {formatINR(receipt.grossFare)}
                </div>
              </div>
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-slate-950 text-[#A7F432]">
                <PayIcon className="h-5 w-5" />
              </span>
            </div>

            <div className="mt-3 rounded-xl border border-slate-200/80 bg-white px-3 py-2 text-xs dark:border-neutral-800 dark:bg-neutral-900">
              <div className="font-bold text-slate-900 dark:text-white">
                Ada Karne ka Tarika: {accountHint.title}
              </div>
              <div className="mt-0.5 font-mono text-[11px] text-slate-600 dark:text-neutral-300">
                {accountHint.detail}
              </div>
            </div>
          </div>

          {/* 3 SEPARATE KHATAS BREAKDOWN */}
          <div className="space-y-2.5">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-neutral-400">
              Auto-Cut Ledger (Alag Alag Khate)
            </div>

            {/* 1. Company Khata */}
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-3.5 dark:border-emerald-800/60 dark:bg-emerald-950/30">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-600 text-white">
                    <Building2 className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold text-emerald-950 dark:text-emerald-200">
                      Company Khata ({receipt.companyCommissionPct}%)
                    </div>
                    <div className="text-[11px] text-emerald-800/80 dark:text-emerald-300/80">
                      Company ki kamai · auto-cut ho gayi
                    </div>
                  </div>
                </div>
                <div className="font-mono text-sm font-extrabold tabular-nums text-emerald-800 dark:text-emerald-300 whitespace-nowrap">
                  -{formatINR(receipt.companyCommission)}
                </div>
              </div>
              <div className="mt-2 flex items-center justify-between border-t border-emerald-200/80 pt-1.5 text-[11px] dark:border-emerald-800/50">
                <span className="text-emerald-900/80 dark:text-emerald-300/80">
                  Total Company Khata
                </span>
                <span className="font-mono font-bold tabular-nums text-emerald-950 dark:text-emerald-200">
                  {formatINR(receipt.companyKhataTotal)}
                </span>
              </div>
            </div>

            {/* 2. Government Tax Khata (completely separate!) */}
            <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-3.5 dark:border-amber-800/60 dark:bg-amber-950/30">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-600 text-white">
                    <Landmark className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold text-amber-950 dark:text-amber-200">
                      Government Tax Khata (Alag)
                    </div>
                    <div className="text-[11px] text-amber-900/80 dark:text-amber-300/80">
                      PRA {receipt.praTaxPct}% ({formatINR(receipt.praTaxAmount)}) · WHT {receipt.whtTaxPct}% ({formatINR(receipt.whtTaxAmount)})
                      {receipt.fedTaxPct > 0 ? ` · FED ${receipt.fedTaxPct}% (${formatINR(receipt.fedTaxAmount)})` : ''}
                    </div>
                  </div>
                </div>
                <div className="font-mono text-sm font-extrabold tabular-nums text-amber-800 dark:text-amber-300 whitespace-nowrap">
                  -{formatINR(receipt.totalGovtTax)}
                </div>
              </div>
              <div className="mt-2 flex items-center justify-between border-t border-amber-200/80 pt-1.5 text-[11px] dark:border-amber-800/50">
                <span className="text-amber-900/80 dark:text-amber-300/80">
                  Total Government Tax Khata
                </span>
                <span className="font-mono font-bold tabular-nums text-amber-950 dark:text-amber-200">
                  {formatINR(receipt.govTaxKhataTotal)}
                </span>
              </div>
            </div>

            {/* 3. Driver Net Earning */}
            <div className="rounded-2xl border border-slate-200 bg-slate-900 p-3.5 text-white dark:border-neutral-700 dark:bg-neutral-900">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-extrabold text-[#A7F432]">
                    Driver ki Saaf Kamai (Net)
                  </div>
                  <div className="text-[11px] text-slate-300">
                    Company fee aur Govt tax katne ke baad
                  </div>
                </div>
                <div className="font-mono text-xl font-extrabold tabular-nums text-[#A7F432] whitespace-nowrap">
                  +{formatINR(receipt.driverNetEarning)}
                </div>
              </div>
            </div>
          </div>

          {/* Rate Passenger (1-5 stars) */}
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3 text-center dark:border-neutral-800 dark:bg-neutral-900">
            <div className="text-xs font-bold text-slate-900 dark:text-white">
              Passenger ko rate karein ({receipt.riderName})
            </div>
            <div className="mt-2 flex items-center justify-center gap-1.5">
              {[1, 2, 3, 4, 5].map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setPassengerRating(s)}
                  aria-label={`Rate passenger ${s} stars`}
                  className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white dark:border-neutral-700 dark:bg-neutral-800 cursor-pointer"
                >
                  <Star
                    className={`h-4.5 w-4.5 ${
                      s <= passengerRating ? 'fill-amber-400 text-amber-400' : 'text-slate-300 dark:text-neutral-600'
                    }`}
                  />
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={onConfirmPaid}
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#A7F432] px-4 font-display text-sm font-extrabold text-slate-950 transition-colors hover:bg-[#95E31F] active:scale-[0.98] cursor-pointer"
          >
            <CheckCircle2 className="h-4 w-4" strokeWidth={2.5} />
            Payment Wasool Ho Gayi · Submit
          </button>
        </div>
      </div>
    </div>
  );
}
