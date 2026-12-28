import React, { useEffect, useState } from 'react';
import {
  Bookmark,
  Plus,
  RotateCcw,
  Star,
  Trash2,
  Wallet,
} from 'lucide-react';
import {
  CityConfig,
  CompletedRide,
  SavedPlace,
  WalletTransaction,
} from '../types/ride';
import { formatINR, getVehicleOption } from '../utils/fare';
import { formatDriverPaymentLabel } from './DriverPaymentsPanel';

interface RidesAndWalletPanelProps {
  rides: CompletedRide[];
  savedPlaces: SavedPlace[];
  city: CityConfig;
  walletBalance: number;
  transactions: WalletTransaction[];
  initialTab?: 'rides' | 'places' | 'wallet';
  onRebookRide: (ride: CompletedRide) => void;
  onUseSavedPlace: (place: SavedPlace, as: 'pickup' | 'drop') => void;
  onAddSavedPlace: (label: string, locationId: string) => void;
  onRemoveSavedPlace: (id: string) => void;
  onTopUpWallet: (amount: number) => void;
}

export function RidesAndWalletPanel({
  rides,
  savedPlaces,
  city,
  walletBalance,
  transactions,
  initialTab = 'rides',
  onRebookRide,
  onUseSavedPlace,
  onAddSavedPlace,
  onRemoveSavedPlace,
  onTopUpWallet,
}: RidesAndWalletPanelProps) {
  const [subTab, setSubTab] = useState<'rides' | 'places' | 'wallet'>(initialTab);
  useEffect(() => {
    setSubTab(initialTab);
  }, [initialTab]);
  const [newLabel, setNewLabel] = useState('');
  const [newLocId, setNewLocId] = useState(city.locations[0]?.id ?? '');

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newLabel.trim() || !newLocId) return;
    onAddSavedPlace(newLabel.trim(), newLocId);
    setNewLabel('');
  };

  return (
    <div className="space-y-4">
      {/* Segmented filter tabs */}
      <div className="grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1">
        {(
          [
            { id: 'rides', label: 'Trip History' },
            { id: 'places', label: 'Saved Places' },
            { id: 'wallet', label: 'Wallet' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSubTab(tab.id)}
            className={`min-h-[38px] rounded-lg px-2 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              subTab === tab.id
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {subTab === 'rides' && (
        <div className="space-y-3">
          <p className="text-sm font-bold">Booking Rides: {rides.length} · Completed: {rides.filter((r) => r.status === 'completed').length} · Cancelled: {rides.filter((r) => r.status === 'cancelled').length}</p>{rides.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-5 py-8 text-center">
              <p className="text-sm font-semibold text-slate-800">No trips yet</p>
              <p className="mt-1 text-xs text-slate-500">
                Completed rides and freight bookings will appear here.
              </p>
            </div>
          ) : (
            rides.map((r) => {
              const v = getVehicleOption(r.vehicleId);
              const dateStr = new Date(r.completedAt).toLocaleDateString('en-IN', {
                day: 'numeric',
                month: 'short',
              });
              return (
                <article
                  key={r.id}
                  className="rounded-2xl border border-slate-200 bg-white p-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-xs text-slate-500">
                        <span className="font-semibold text-slate-900">{v.name}</span>
                        <span aria-hidden="true">·</span>
                        <span>{dateStr}</span>
                        <span aria-hidden="true">·</span>
                        <span
                          className={
                            r.status === 'cancelled'
                              ? 'font-medium text-red-600'
                              : 'font-medium text-emerald-700'
                          }
                        >
                          {r.status === 'cancelled' ? 'Cancelled' : 'Completed'}
                        </span>
                      </div>
                      <h4 className="mt-1.5 text-sm font-bold text-slate-900">
                        {r.pickupName} → {r.dropName}
                      </h4>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                        <span>{r.driverName}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">{r.distanceKm} km</span>
                        {r.rating && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-0.5 text-slate-700">
                              <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                              {r.rating}.0
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-mono text-base font-bold tabular-nums text-slate-900">
                        {formatINR(r.agreedFare)}
                      </div>
                      <div className="text-[11px] font-medium text-slate-500">
                        {formatDriverPaymentLabel(r.paymentMethod)}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onRebookRide(r)}
                    className="mt-3 flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-100 cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Book This Route Again
                  </button>
                </article>
              );
            })
          )}
        </div>
      )}

      {subTab === 'places' && (
        <div className="space-y-3">
          {savedPlaces.map((place) => (
            <div
              key={place.id}
              className="rounded-2xl border border-slate-200 bg-white p-3.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2.5">
                  <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
                    <Bookmark className="h-4 w-4" />
                  </span>
                  <div>
                    <div className="font-display text-sm font-bold text-slate-900">
                      {place.label}
                    </div>
                    <div className="text-xs text-slate-600">{place.locationName}</div>
                    <div className="text-[11px] text-slate-400">{place.area}</div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onRemoveSavedPlace(place.id)}
                  aria-label={`Delete ${place.label}`}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
              <div className="mt-3 flex gap-2">
                <button
                  type="button"
                  onClick={() => onUseSavedPlace(place, 'pickup')}
                  className="min-h-[36px] flex-1 rounded-lg bg-[#A7F432] text-xs font-bold text-slate-900 hover:bg-[#95E31F] cursor-pointer"
                >
                  Set Pickup
                </button>
                <button
                  type="button"
                  onClick={() => onUseSavedPlace(place, 'drop')}
                  className="min-h-[36px] flex-1 rounded-lg bg-slate-900 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
                >
                  Set Drop-off
                </button>
              </div>
            </div>
          ))}

          <form
            onSubmit={handleSave}
            className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2.5"
          >
            <h4 className="text-xs font-bold text-slate-900">Add a Saved Place</h4>
            <input
              type="text"
              value={newLabel}
              onChange={(e) => setNewLabel(e.target.value)}
              placeholder="Label (e.g., Gym, Mom's House)"
              className="h-10 w-full rounded-xl border border-slate-200 px-3 text-xs outline-none focus:border-slate-900"
            />
            <select
              value={newLocId}
              onChange={(e) => setNewLocId(e.target.value)}
              className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs outline-none focus:border-slate-900"
            >
              {city.locations.map((loc) => (
                <option key={loc.id} value={loc.id}>
                  {loc.name} — {loc.area}
                </option>
              ))}
            </select>
            <button
              type="submit"
              className="flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl bg-slate-900 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              Save Location
            </button>
          </form>
        </div>
      )}

      {subTab === 'wallet' && (
        <div className="space-y-4">
          <div className="rounded-2xl bg-slate-900 p-5 text-white">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-300">
                Pakistan Ride Wallet Balance
              </span>
              <Wallet className="h-4 w-4 text-[#A7F432]" />
            </div>
            <div className="mt-2 font-mono text-3xl font-bold tabular-nums">
              {formatINR(walletBalance)}
            </div>
            <div className="mt-3 space-y-1.5"><div className="text-[11px] font-medium text-slate-300">Payment methods · Top up</div>{['Easypaisa','JazzCash','Bank transfer · All banks','Virtual credit card'].map((m) => (<div key={m} className="flex items-center justify-between rounded-xl border border-slate-700 px-3 py-2.5"><span className="text-sm font-semibold text-white">{m}</span><span className="text-xs font-bold text-[#A7F432]">Connect</span></div>))}</div><div className="mt-4 flex gap-2">
              {[480, 960, 1440].map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => onTopUpWallet(amt)}
                  className="min-h-[38px] flex-1 rounded-xl bg-[#A7F432] text-xs font-bold text-slate-900 hover:bg-[#95E31F] cursor-pointer"
                >
                  +{formatINR(amt)}
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white divide-y divide-slate-100">
            {transactions.map((tx) => (
              <div
                key={tx.id}
                className="flex items-center justify-between px-4 py-3 text-xs"
              >
                <div className="min-w-0 pr-3">
                  <div className="truncate font-semibold text-slate-900">
                    {tx.title}
                  </div>
                  <div className="text-[11px] text-slate-400">{tx.date}</div>
                </div>
                <div
                  className={`font-mono text-sm font-bold tabular-nums shrink-0 ${
                    tx.amount >= 0 ? 'text-emerald-700' : 'text-slate-900'
                  }`}
                >
                  {tx.amount >= 0 ? '+' : ''}
                  {formatINR(tx.amount)}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
