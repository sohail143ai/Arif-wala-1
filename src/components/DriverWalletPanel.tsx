import { useState } from 'react';
import {
  ArrowDownLeft,
  ArrowLeft,
  ArrowUpRight,
  Building2,
  Landmark,
  Plus,
  Wallet,
} from 'lucide-react';
import { DriverPaymentAccounts, WalletTransaction } from '../types/ride';
import { formatINR } from '../utils/fare';
import {
  formatDriverPaymentLabel,
  getDriverPaymentIcon,
  getMethodStatusSummary,
} from './DriverPaymentsPanel';

interface DriverWalletPanelProps {
  walletBalance: number;
  todayEarnings: number;
  todayTrips: number;
  companyBalance: number;
  govTaxBalance: number;
  transactions: WalletTransaction[];
  paymentAccounts: DriverPaymentAccounts;
  onTopUp: (amount: number) => void;
  onWithdraw: (amount: number, methodLabel: string) => void;
  onOpenPayments: () => void;
  onBack: () => void;
  onNotify: (msg: string) => void;
}

const TOPUP_PRESETS = [480, 960, 1440];

export function DriverWalletPanel({
  walletBalance,
  todayEarnings,
  todayTrips,
  companyBalance,
  govTaxBalance,
  transactions,
  paymentAccounts,
  onTopUp,
  onWithdraw,
  onOpenPayments,
  onBack,
  onNotify,
}: DriverWalletPanelProps) {
  const [withdrawAmount, setWithdrawAmount] = useState('1000'); const [showTopUp, setShowTopUp] = useState(false); const [topUpAmount, setTopUpAmount] = useState(0); const [topUpMethod, setTopUpMethod] = useState('Easypaisa'); const [topUpBank, setTopUpBank] = useState('Meezan Bank'); const [topUpAccount, setTopUpAccount] = useState('');
  const [earningsPeriod, setEarningsPeriod] = useState<'today' | 'week' | 'month'>('today');
  const preferred = paymentAccounts.preferredMethod;
  const periodLabel =
    earningsPeriod === 'today' ? 'Today' : earningsPeriod === 'week' ? 'This Week' : 'This Month';
  const periodEarnings = todayEarnings;
  const preferredLabel = formatDriverPaymentLabel(preferred);
  const preferredSummary = getMethodStatusSummary(preferred, paymentAccounts);

  const handleRequestPayout = () => {
    const amount = Math.round(Number(withdrawAmount) || 0);
    if (amount < 100) {
      onNotify('Kam az kam Rs. 100 payout request karein');
      return;
    }
    if (amount > walletBalance) {
      onNotify('Aapke wallet mein kaafi balance nahi hai');
      return;
    }
    if (
      (preferred === 'easypaisa' && !paymentAccounts.easypaisaNumber.trim()) ||
      (preferred === 'jazzcash' && !paymentAccounts.jazzcashNumber.trim()) ||
      (preferred === 'bank' && !paymentAccounts.bankAccountOrIban.trim())
    ) {
      onNotify(`Pehle apna ${preferredLabel} account number save karein`);
      onOpenPayments();
      return;
    }
    onWithdraw(amount, preferredLabel);
  };

  return (
    <div className="space-y-4">
      {/* Header with Back Arrow */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-[38px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-900 shadow-sm transition-colors hover:bg-slate-900 hover:text-[#A7F432] dark:border-neutral-700 dark:bg-neutral-900 dark:text-white cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" strokeWidth={2.5} />
          Driver Mode
        </button>
        <span className="text-[11px] font-semibold text-slate-500 dark:text-neutral-400">
          Driver Wallet
        </span>
      </div>

      {/* Main Dark Balance Card */}
      <div className="rounded-2xl border border-slate-900 bg-slate-900 p-4 text-white space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#A7F432]">
              <Wallet className="h-3.5 w-3.5" />
              Pakistan Driver Wallet
            </div>
            <div className="mt-1 font-mono text-3xl font-extrabold tabular-nums">
              {formatINR(walletBalance)}
            </div>
          </div>
          <div className="rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-right">
            <div className="text-[10px] text-slate-400">{periodLabel}</div>
            <div className="font-mono text-sm font-bold tabular-nums text-[#A7F432]">
              {formatINR(periodEarnings)}
            </div>
            <div className="text-[10px] text-slate-400">{todayTrips} trips</div>
          </div>
        </div>

        {/* Earnings Period Toggle: Today / Week / Month */}
        <div className="grid grid-cols-3 gap-1 rounded-xl bg-slate-800 p-1">
          {(
            [
              { id: 'today', label: 'Today' },
              { id: 'week', label: 'Week' },
              { id: 'month', label: 'Month' },
            ] as const
          ).map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setEarningsPeriod(p.id)}
              className={`min-h-[32px] rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                earningsPeriod === p.id
                  ? 'bg-[#A7F432] text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>

        {/* Active Payout Account Preview */}
        <button
          type="button"
          onClick={onOpenPayments}
          className="flex w-full items-center justify-between gap-3 rounded-xl border border-slate-700 bg-slate-800/80 px-3 py-2.5 text-left transition-colors hover:border-[#A7F432] cursor-pointer"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#A7F432] text-slate-900">
              {getDriverPaymentIcon(preferred, 'h-4 w-4')}
            </span>
            <div className="min-w-0">
              <div className="text-xs font-bold text-white">
                Payout: {preferredLabel}
              </div>
              <div className="truncate text-[11px] text-slate-300">
                {preferredSummary}
              </div>
            </div>
          </div>
          <span className="text-[11px] font-bold text-[#A7F432] whitespace-nowrap">
            Change
          </span>
        </button>

        <button type="button" onClick={() => setShowTopUp(true)} className="flex min-h-[44px] w-full items-center justify-center rounded-xl bg-[#A7F432] font-bold text-slate-950">Top up</button><div className="space-y-1.5"><div className="text-[11px] font-medium text-slate-300">Payment methods</div>{['Easypaisa','JazzCash','Bank transfer','Virtual credit card'].map((m) => (<div key={m} className="flex items-center justify-between rounded-xl border border-slate-700 px-3 py-2.5"><span className="text-sm font-semibold text-white">{m}{m === 'Bank transfer' ? ' · All banks' : ''}</span><button type="button" onClick={() => { setTopUpMethod(m); setShowTopUp(true); }} className="text-xs font-bold text-[#A7F432]">Connect</button></div>))}</div>{showTopUp && (<div className="space-y-3 rounded-2xl border border-[#A7F432]/40 bg-slate-900 p-3"><div className="flex items-center justify-between"><span className="font-bold text-white">Top up wallet</span><button type="button" onClick={() => setShowTopUp(false)} className="text-slate-300">✕</button></div><div className="text-xs text-slate-300">Balance {formatINR(walletBalance)} · Connected with Admin Panel</div><div className="grid grid-cols-3 gap-2">{[480,960,1440].map((amt) => (<button key={amt} type="button" onClick={() => setTopUpAmount(amt)} className={topUpAmount === amt ? 'rounded-xl bg-[#A7F432] py-2 font-bold text-slate-950' : 'rounded-xl border border-slate-700 py-2 font-bold text-white'}>Rs. {amt}</button>))}</div><div className="grid grid-cols-2 gap-2">{['Easypaisa','JazzCash','Bank transfer','Virtual credit card'].map((m) => (<button key={m} type="button" onClick={() => setTopUpMethod(m)} className={topUpMethod === m ? 'rounded-xl bg-white py-2 text-sm font-bold text-slate-950' : 'rounded-xl border border-slate-700 py-2 text-sm font-semibold text-white'}>{m}</button>))}</div>{topUpMethod === 'Bank transfer' && (<select value={topUpBank} onChange={(e) => setTopUpBank(e.target.value)} className="w-full rounded-xl border border-slate-700 bg-slate-800 px-3 py-2.5 text-white">{['Meezan Bank','HBL','UBL','MCB Bank','Allied Bank','Bank Alfalah','Faysal Bank','Askari Bank','Bank of Punjab','JS Bank','Soneri Bank','Standard Chartered','Habib Metropolitan','BankIslami','Dubai Islamic Bank','Al Baraka Bank','National Bank of Pakistan','Zarai Taraqiati Bank','Sindh Bank','Bank of Khyber','First Women Bank','SME Bank','Industrial Development Bank'].map((b) => (<option key={b} value={b}>{b}</option>))}</select>)}<input value={topUpAccount} onChange={(e) => setTopUpAccount(e.target.value)} placeholder={topUpMethod === 'Virtual credit card' ? 'Virtual credit card number' : topUpMethod + ' account number'} className="w-full rounded-xl border border-slate-700 bg-slate-800 px-3 py-2.5 text-white" /><button type="button" onClick={() => { if (!topUpAmount) return; onTopUp(topUpAmount); setShowTopUp(false); }} className="flex min-h-[44px] w-full items-center justify-center rounded-xl bg-[#A7F432] font-bold text-slate-950">Confirm top up Rs. {topUpAmount} via {topUpMethod === 'Bank transfer' ? topUpBank : topUpMethod}</button></div>)}{/* Quick Top-Up Buttons */}
        <div className="space-y-1.5">
          <div className="text-[11px] font-medium text-slate-300">Quick Top-up</div>
          <div className="grid grid-cols-3 gap-2">
            {TOPUP_PRESETS.map((amt) => (
              <button
                key={amt}
                type="button"
                onClick={() => { setTopUpAmount(amt); setShowTopUp(true); }}
                className="flex min-h-[38px] items-center justify-center gap-1 rounded-xl border border-slate-700 bg-slate-800 text-xs font-bold text-white transition-colors hover:border-[#A7F432] hover:text-[#A7F432] cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                {formatINR(amt)}
              </button>
            ))}
          </div>
        </div>
      </div>



      {/* Payout / Withdraw Card */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-100">
        <div>
          <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
            Withdraw to {preferredLabel}
          </h3>
          <p className="mt-0.5 text-[11px] text-slate-500 dark:text-neutral-400">
            Apni earnings {preferredLabel} ({preferredSummary}) mein nikalne ke liye request lagayein.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex flex-1 items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 dark:border-neutral-700 dark:bg-neutral-800">
            <span className="font-mono text-xs font-semibold text-slate-500 dark:text-neutral-400">Rs.</span>
            <input
              type="number"
              min={100}
              step={100}
              value={withdrawAmount}
              onChange={(e) => setWithdrawAmount(e.target.value)}
              className="w-full bg-transparent font-mono text-sm font-bold tabular-nums text-slate-900 outline-none dark:text-white"
              aria-label="Withdraw amount"
            />
          </div>
          <button
            type="button"
            onClick={handleRequestPayout}
            className="min-h-[44px] rounded-xl bg-[#A7F432] px-4 text-xs font-bold text-slate-900 transition-colors hover:bg-[#95E31F] whitespace-nowrap cursor-pointer"
          >
            Request Payout
          </button>
        </div>
      </div>

      {/* Recent Transactions Ledger */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-100">
        <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
          Wallet History ({transactions.length})
        </h3>
        {transactions.length === 0 ? (
          <p className="py-4 text-center text-xs text-slate-500 dark:text-neutral-400">
            Abhi koi transaction maujood nahi hai.
          </p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-neutral-800">
            {transactions.slice(0, 10).map((tx) => {
              const isCredit = tx.amount >= 0;
              return (
                <div
                  key={tx.id}
                  className="flex items-center justify-between gap-3 py-2.5"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                        isCredit
                          ? 'bg-[#ECFCCB] text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300'
                          : 'bg-slate-100 text-slate-600 dark:bg-neutral-800 dark:text-neutral-300'
                      }`}
                    >
                      {isCredit ? (
                        <ArrowDownLeft className="h-4 w-4" />
                      ) : (
                        <ArrowUpRight className="h-4 w-4" />
                      )}
                    </span>
                    <div className="min-w-0">
                      <div className="truncate text-xs font-semibold text-slate-900 dark:text-white">
                        {tx.title}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-neutral-400">{tx.date}</div>
                    </div>
                  </div>
                  <div
                    className={`font-mono text-xs font-bold tabular-nums whitespace-nowrap ${
                      isCredit ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-800 dark:text-neutral-200'
                    }`}
                  >
                    {isCredit ? '+' : '-'}
                    {formatINR(Math.abs(tx.amount))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
