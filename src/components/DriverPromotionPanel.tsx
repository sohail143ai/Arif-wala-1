import React, { useState } from 'react';
import { Menu, Gem, Star, Gift, Users, ChevronRight, Wallet } from 'lucide-react';
import type { DriverRegistrationData, DriverRequestItem, WalletTransaction } from '../types/ride';

interface Props {
  driverProfile: DriverRegistrationData | null;
  todayEarnings: number;
  walletBalance: number;
  transactions: WalletTransaction[];
  requests: DriverRequestItem[];
  onOpenDriverMenu?: () => void;
  onTopUpWallet?: () => void;
  onNotify?: (message: string) => void;
}

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const fmt = (n: number) => Math.round(n || 0).toLocaleString('en-PK');

function Gauge({ value, max, label, display, sub }: { value: number; max: number; label: string; display: string; sub: string }) {
  const pct = Math.max(0, Math.min(1, max > 0 ? value / max : 0));
  const r = 52;
  const arc = Math.PI * r;
  return (
    <div className="flex-1 rounded-3xl bg-white p-4 shadow-sm border border-emerald-100">
      <div className="text-center text-sm font-bold text-slate-700">{label}</div>
      <svg viewBox="0 0 130 78" className="mx-auto mt-2 w-full max-w-[150px]">
        <path d="M13 70 A52 52 0 0 1 117 70" fill="none" stroke="#e2e8f0" strokeWidth="13" strokeLinecap="round" />
        <path d="M13 70 A52 52 0 0 1 117 70" fill="none" stroke="#059669" strokeWidth="13" strokeLinecap="round" strokeDasharray={`${arc * pct} ${arc}`} />
      </svg>
      <div className="-mt-9 text-center text-2xl font-black text-slate-900">{display}</div>
      <div className="mt-4 text-center text-xs font-semibold text-slate-500">{sub}</div>
    </div>
  );
}

export default function DriverPromotionPanel({ driverProfile, todayEarnings, walletBalance, transactions, requests, onOpenDriverMenu, onTopUpWallet, onNotify }: Props) {
  const [showBenefits, setShowBenefits] = useState(false);
  const [showBonuses, setShowBonuses] = useState(false);
  const weekStart = Date.now() - WEEK_MS;
  const weekly = (requests || []).filter((r) => (r.createdAt || 0) >= weekStart);
  const completed = weekly.filter((r) => r.tripPhase === 'completed').length;
  const accepted = weekly.filter((r) => r.status === 'accepted').length;
  const cancelled = weekly.filter((r) => (r.status as string) === 'declined' || (r.tripPhase as string) === 'cancelled').length;
  const weeklyEarning = (transactions || []).filter((t) => t.type === 'driver_earning').reduce((sum, t) => {
    const when = Date.parse(t.date);
    return Number.isNaN(when) || when >= weekStart ? sum + (t.amount || 0) : sum;
  }, 0);
  const orders = completed;
  const rating = 5.0;
  const ridesToPlatinum = Math.max(0, 45 - orders);
  const photo = driverProfile?.documents?.liveSelfie || '';
  const name = driverProfile?.fullName?.trim() || 'Driver';
  const goal = 2000;
  const bonuses = (transactions || []).filter((t) => /bonus/i.test(t.title || '') || /bonus/i.test(t.type || ''));
  const invite = async () => {
    const text = 'Join Arifwala PK as a driver and start earning with city rides.';
    try {
      if (navigator.share) { await navigator.share({ title: 'Arifwala PK', text }); return; }
      await navigator.clipboard.writeText(text);
      onNotify?.('Invite message copied. Share it with your friends.');
    } catch { onNotify?.(text); }
  };
  return (
    <div className="min-h-full overflow-y-auto bg-emerald-50/60 px-4 pb-48 pt-4">
      <div className="flex items-center justify-between">
        <button type="button" aria-label="Open menu" onClick={onOpenDriverMenu} className="flex h-11 w-11 items-center justify-center rounded-full bg-white shadow-sm border border-emerald-100"><Menu className="h-5 w-5 text-slate-800" /></button>
        <div className="text-base font-black text-slate-900">Promotion</div>
        <div className="w-11" />
      </div>
      <div className="mt-5 flex flex-col items-center">
        <div className="relative">
          {photo ? <img src={photo} alt={name} className="h-24 w-24 rounded-full object-cover border-4 border-white shadow" /> : <div className="flex h-24 w-24 items-center justify-center rounded-full bg-emerald-600 text-3xl font-black text-white border-4 border-white shadow">{name.charAt(0).toUpperCase()}</div>}
          <div className="absolute -bottom-2 left-1/2 flex -translate-x-1/2 items-center gap-1 whitespace-nowrap rounded-full bg-slate-900 px-2.5 py-1 text-xs font-bold text-white shadow"><Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />{rating.toFixed(1)}</div>
        </div>
        <div className="mt-5 flex items-center gap-2 text-lg font-black text-slate-900"><Gem className="h-5 w-5 text-emerald-600" />Basic tier</div>
        <div className="mt-1 text-sm font-semibold text-slate-600">Your tier this week</div>
        <div className="mt-1 text-sm font-bold text-emerald-700">{ridesToPlatinum} rides to Platinum</div>
      </div>
      <div className="mt-5 flex gap-3">
        <Gauge label="Orders" value={orders} max={45} display={`${orders}/45`} sub="Completed this week" />
        <Gauge label="Rating" value={rating} max={5} display={rating.toFixed(1)} sub="Target 4.8" />
      </div>
      <button type="button" onClick={() => setShowBenefits((v) => !v)} className="mt-4 w-full rounded-2xl bg-emerald-600 py-3.5 text-sm font-black text-white shadow-sm active:bg-emerald-700">See benefits</button>
      {showBenefits && (
        <div className="mt-3 rounded-3xl bg-white p-4 text-sm text-slate-700 shadow-sm border border-emerald-100">
          <div className="font-black text-slate-900">Basic tier</div>
          <p className="mt-1">Standard ride requests and weekly tier tracking.</p>
          <div className="mt-3 font-black text-slate-900">Platinum tier</div>
          <p className="mt-1">Complete 45 rides in a week with a rating of 4.8 or above to reach Platinum and unlock priority benefits.</p>
        </div>
      )}
      <div className="mt-4 rounded-3xl bg-white p-4 shadow-sm border border-emerald-100">
        <div className="flex items-end justify-between">
          <div><div className="text-xs font-bold uppercase tracking-wide text-slate-500">Today's income</div><div className="mt-1 text-2xl font-black text-slate-900">PKR {fmt(todayEarnings)}</div></div>
          <div className="text-right"><div className="text-xs font-bold uppercase tracking-wide text-slate-500">Goal</div><div className="mt-1 text-base font-black text-emerald-700">PKR {fmt(goal)}</div></div>
        </div>
        <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-emerald-500" style={{ width: `${Math.min(100, (todayEarnings / goal) * 100)}%` }} /></div>
        <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-4">
          <div className="flex items-center gap-2"><Wallet className="h-5 w-5 text-emerald-600" /><div><div className="text-xs font-bold uppercase tracking-wide text-slate-500">Wallet balance</div><div className="text-lg font-black text-slate-900">PKR {fmt(walletBalance)}</div></div></div>
          <button type="button" onClick={onTopUpWallet} className="rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-black text-white active:bg-slate-700">Top up</button>
        </div>
      </div>
      <button type="button" onClick={() => setShowBonuses((v) => !v)} className="mt-3 flex w-full items-center justify-between rounded-3xl bg-white p-4 shadow-sm border border-emerald-100">
        <span className="flex items-center gap-3 text-sm font-black text-slate-900"><Gift className="h-5 w-5 text-emerald-600" />Bonuses</span><ChevronRight className="h-5 w-5 text-slate-400" />
      </button>
      {showBonuses && (
        <div className="mt-2 rounded-3xl bg-white p-4 text-sm shadow-sm border border-emerald-100">
          {bonuses.length === 0 ? <p className="font-semibold text-slate-600">No bonuses yet. Complete rides this week to earn tier bonuses.</p> : bonuses.map((b) => <div key={b.id} className="flex justify-between py-1.5"><span className="font-semibold text-slate-700">{b.title}</span><span className="font-black text-emerald-700">PKR {fmt(b.amount)}</span></div>)}
        </div>
      )}
      <button type="button" onClick={invite} className="mt-3 flex w-full items-center justify-between rounded-3xl bg-white p-4 shadow-sm border border-emerald-100">
        <span className="flex items-center gap-3 text-sm font-black text-slate-900"><Users className="h-5 w-5 text-emerald-600" />Invite friends</span><ChevronRight className="h-5 w-5 text-slate-400" />
      </button>
      <div className="mt-4 rounded-3xl bg-white p-4 shadow-sm border border-emerald-100">
        <div className="text-sm font-black text-slate-900">This week</div>
        <div className="mt-3 grid grid-cols-4 gap-2 text-center">
          <div><div className="text-lg font-black text-slate-900">{accepted}</div><div className="text-[11px] font-bold text-slate-500">Accepted</div></div>
          <div><div className="text-lg font-black text-slate-900">{cancelled}</div><div className="text-[11px] font-bold text-slate-500">Cancelled</div></div>
          <div><div className="text-lg font-black text-slate-900">{completed}</div><div className="text-[11px] font-bold text-slate-500">Completed</div></div>
          <div><div className="text-lg font-black text-emerald-700">{fmt(weeklyEarning)}</div><div className="text-[11px] font-bold text-slate-500">Earning PKR</div></div>
        </div>
      </div>
    </div>
  );
}
