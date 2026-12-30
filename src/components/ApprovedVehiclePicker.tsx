import { useMemo, useState } from 'react';
import { Check, Search, Sparkles, X } from 'lucide-react';
import {
  APPROVED_PAKISTAN_VEHICLES,
  ApprovedVehicle,
  BODY_STYLE_LABELS,
  VehicleOrigin,
  findApprovedVehicleById,
  findApprovedVehicleByMakeModel,
  formatApprovedVehicleName,
  searchApprovedVehicles,
} from '../data/approvedVehicles';
import { VehicleId } from '../types/ride';
import { RideCategoryKey } from '../utils/adminFareEngine';
import { VehicleImage } from './VehicleImage';

interface ApprovedVehiclePickerProps {
  selectedVehicleId?: string;
  vehicleModel: string;
  vehicleType?: VehicleId;
  onSelectApprovedVehicle: (vehicle: ApprovedVehicle) => void;
  onCustomVehicleChange: (customModel: string) => void;
  filterCategoryKey?: RideCategoryKey | 'all';
  compact?: boolean;
  label?: string;
}

export function ApprovedVehiclePicker({
  selectedVehicleId,
  vehicleModel,
  vehicleType,
  onSelectApprovedVehicle,
  onCustomVehicleChange,
  filterCategoryKey = 'all',
  compact = false,
  label = 'Approved Pakistani & JDM Vehicle',
}: ApprovedVehiclePickerProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [originFilter, setOriginFilter] = useState<VehicleOrigin | 'all'>('all');
  const [categoryFilter, setCategoryFilter] = useState<RideCategoryKey | 'all'>(filterCategoryKey);
  const [isOpen, setIsOpen] = useState(false);

  const matchedVehicle = useMemo(() => {
    return (
      findApprovedVehicleById(selectedVehicleId) ||
      findApprovedVehicleByMakeModel(undefined, vehicleModel)
    );
  }, [selectedVehicleId, vehicleModel]);

  const results = useMemo(() => {
    return searchApprovedVehicles(searchQuery, {
      origin: originFilter,
      categoryKey: categoryFilter,
    }).slice(0, 24);
  }, [searchQuery, originFilter, categoryFilter]);

  const originCounts = useMemo(() => {
    const pk = APPROVED_PAKISTAN_VEHICLES.filter((v) => v.origin === 'Pakistan-assembled').length;
    const jdm = APPROVED_PAKISTAN_VEHICLES.filter((v) => v.origin === 'JDM').length;
    return { pk, jdm };
  }, []);

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">
          {label}
        </label>
        {matchedVehicle ? (
          <span
            className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold ${
              matchedVehicle.origin === 'JDM'
                ? 'bg-sky-500/15 text-sky-700 border border-sky-500/30 dark:text-sky-300'
                : 'bg-emerald-500/15 text-emerald-700 border border-emerald-500/30 dark:text-emerald-300'
            }`}
          >
            <Sparkles className="h-2.5 w-2.5" />
            {matchedVehicle.origin} · {matchedVehicle.approvedCategoryLabel}
          </span>
        ) : vehicleModel.trim() ? (
          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600 border border-slate-200 dark:bg-white/5 dark:text-slate-400 dark:border-white/10">
            Custom Entry
          </span>
        ) : null}
      </div>

      {/* Selected preview + Quick Trigger */}
      <div
        className={`flex items-center gap-3 rounded-xl border p-2.5 transition ${
          isOpen
            ? 'border-emerald-500/60 bg-slate-950'
            : 'border-white/10 bg-slate-950/80 hover:border-white/20'
        }`}
      >
        <VehicleImage
          approvedVehicleId={matchedVehicle?.id || selectedVehicleId}
          vehicleMake={matchedVehicle?.make}
          vehicleModel={vehicleModel}
          vehicleId={matchedVehicle?.storageVehicleId || vehicleType}
          categoryKey={matchedVehicle?.approvedCategoryKey}
          className="h-10 w-14 shrink-0 rounded-lg bg-[#161920] border border-white/10"
        />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="truncate text-xs font-semibold text-white">
              {matchedVehicle
                ? formatApprovedVehicleName(matchedVehicle)
                : vehicleModel.trim() || 'Select or type vehicle'}
            </span>
          </div>
          <p className="truncate text-[10px] text-slate-400">
            {matchedVehicle
              ? `${BODY_STYLE_LABELS[matchedVehicle.bodyStyle]} · ${matchedVehicle.seats} seats · ${matchedVehicle.approvedCategoryLabel}`
              : 'Search approved Pakistani / JDM list or type custom model below'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setIsOpen((v) => !v)}
          className="shrink-0 rounded-lg bg-emerald-500/15 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-300 border border-emerald-500/30 hover:bg-emerald-500/25"
        >
          {isOpen ? 'Done' : 'Browse List'}
        </button>
      </div>

      {/* Searchable Picker Drawer */}
      {isOpen && (
        <div className="rounded-xl border border-emerald-500/30 bg-[#0d121d] p-2.5 space-y-2.5 shadow-xl">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search Alto, Mira, Corolla, Aqua, Civic, CD 70, Sazgar..."
              className="w-full rounded-lg border border-white/10 bg-slate-950 py-1.5 pl-8 pr-7 text-xs text-white placeholder:text-slate-500 outline-none focus:border-emerald-500"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {/* Origin + Category Filters */}
          <div className="flex flex-wrap items-center gap-1.5">
            {([
              { id: 'all', text: `All (${APPROVED_PAKISTAN_VEHICLES.length})` },
              { id: 'Pakistan-assembled', text: `Pakistan-assembled (${originCounts.pk})` },
              { id: 'JDM', text: `JDM (${originCounts.jdm})` },
            ] as const).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setOriginFilter(tab.id)}
                className={`rounded-md px-2 py-1 text-[10px] font-semibold transition ${
                  originFilter === tab.id
                    ? 'bg-emerald-500 text-slate-950'
                    : 'bg-white/5 text-slate-300 hover:bg-white/10'
                }`}
              >
                {tab.text}
              </button>
            ))}
          </div>

          {!compact && (
            <div className="flex flex-wrap items-center gap-1">
              {([
                { id: 'all', label: 'All Classes' },
                { id: 'economy', label: 'Economy' },
                { id: 'comfort', label: 'Comfort' },
                { id: 'business', label: 'Business' },
                { id: 'auto', label: 'Auto Rickshaw' },
                { id: 'bike', label: 'Bike' },
                { id: 'freight', label: 'Freight' },
                { id: 'intercity', label: 'City-to-City' },
              ] as Array<{ id: RideCategoryKey | 'all'; label: string }>).map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCategoryFilter(cat.id)}
                  className={`rounded px-1.5 py-0.5 text-[10px] font-medium transition ${
                    categoryFilter === cat.id
                      ? 'bg-sky-500/25 text-sky-300 border border-sky-500/40'
                      : 'bg-slate-900 text-slate-400 hover:text-white border border-white/5'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>
          )}

          {/* Scrollable Matches */}
          <div className="max-h-56 overflow-y-auto space-y-1.5 pr-0.5">
            {results.length === 0 ? (
              <div className="rounded-lg border border-dashed border-white/10 px-3 py-4 text-center text-[11px] text-slate-400">
                No matching approved vehicle. You can type a custom make/model below.
              </div>
            ) : (
              results.map((v) => {
                const isSelected = matchedVehicle?.id === v.id;
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => {
                      onSelectApprovedVehicle(v);
                      setIsOpen(false);
                    }}
                    className={`w-full flex items-center gap-2.5 rounded-lg border px-2 py-1.5 text-left transition ${
                      isSelected
                        ? 'border-emerald-500 bg-emerald-500/15'
                        : 'border-white/5 bg-slate-950/70 hover:border-white/20 hover:bg-slate-900'
                    }`}
                  >
                    <VehicleImage
                      approvedVehicleId={v.id}
                      vehicleMake={v.make}
                      vehicleModel={v.model}
                      vehicleId={v.storageVehicleId}
                      categoryKey={v.approvedCategoryKey}
                      className="h-9 w-12 shrink-0 rounded-md bg-[#161920] border border-white/10"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-xs font-semibold text-white">
                          {formatApprovedVehicleName(v)}
                        </span>
                        {v.isDefaultForCategory && (
                          <span className="rounded bg-amber-500/15 px-1 py-0.5 text-[9px] font-bold text-amber-300">
                            Default
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                        <span
                          className={`rounded px-1 py-0.2 text-[9px] font-semibold ${
                            v.origin === 'JDM'
                              ? 'bg-sky-500/15 text-sky-300'
                              : 'bg-emerald-500/15 text-emerald-300'
                          }`}
                        >
                          {v.origin}
                        </span>
                        <span className="text-[10px] text-slate-400">
                          {v.approvedCategoryLabel} · {BODY_STYLE_LABELS[v.bodyStyle]}
                        </span>
                      </div>
                    </div>
                    {isSelected && <Check className="h-4 w-4 shrink-0 text-emerald-400" />}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* Existing free-text input remains available & synced */}
      <input
        type="text"
        value={vehicleModel}
        onChange={(e) => onCustomVehicleChange(e.target.value)}
        placeholder="Make, Model & Year (e.g. Suzuki Alto VXR 2023 or Daihatsu Mira 2020)"
        className="w-full rounded-xl border border-white/10 bg-slate-950 px-3 py-2 text-xs text-white placeholder:text-slate-500 outline-none focus:border-emerald-500"
      />
    </div>
  );
}
