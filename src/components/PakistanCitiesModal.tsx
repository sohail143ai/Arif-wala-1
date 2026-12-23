import { useEffect, useMemo, useState } from 'react';
import { Globe2, Loader2, MapPin, Navigation, Search, X } from 'lucide-react';
import { useMapsLibrary } from '@vis.gl/react-google-maps';
import { CityLocation } from '../types/ride';
import { useAutocompleteSuggestions } from '../hooks/useAutocompleteSuggestions';
import {
  PAKISTAN_LOCATIONS,
  PAKISTAN_PROVINCES,
  PakistanLocationEntry,
  PakistanProvince,
} from '../data/pakistanLocations';

interface PakistanCitiesModalProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  currentCityLabel?: string;
  isDriverMode?: boolean;
  onSelectEntry: (entry: PakistanLocationEntry) => void;
  onSelectExactPlace: (place: CityLocation) => void;
  onViewAllPakistan: () => void;
}

export function PakistanCitiesModal({
  open,
  onClose,
  title = 'Pakistan Cities, Gaon & Areas',
  currentCityLabel,
  isDriverMode = false,
  onSelectEntry,
  onSelectExactPlace,
  onViewAllPakistan,
}: PakistanCitiesModalProps) {
  const placesLib = useMapsLibrary('places');
  const [query, setQuery] = useState('');
  const [province, setProvince] = useState<'All' | PakistanProvince>('All');
  const [fetchingPlaceId, setFetchingPlaceId] = useState<string | null>(null);

  const { suggestions, isLoading, resetSession } = useAutocompleteSuggestions(
    query,
    open && query.trim().length >= 2
  );

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  const filteredLocations = useMemo(() => {
    const q = query.trim().toLowerCase();
    return PAKISTAN_LOCATIONS.filter((loc) => {
      if (province !== 'All' && loc.province !== province) return false;
      if (!q) return true;
      return (
        loc.name.toLowerCase().includes(q) ||
        loc.province.toLowerCase().includes(q) ||
        (loc.note && loc.note.toLowerCase().includes(q))
      );
    });
  }, [province, query]);

  if (!open) return null;

  const handleSelectPrediction = async (
    suggestion: google.maps.places.AutocompleteSuggestion
  ) => {
    if (!placesLib || !suggestion.placePrediction) return;
    const pid = suggestion.placePrediction.placeId || String(Date.now());
    setFetchingPlaceId(pid);
    try {
      const place = suggestion.placePrediction.toPlace();
      await place.fetchFields({
        fields: ['displayName', 'formattedAddress', 'location'],
      });
      const loc = place.location;
      if (loc) {
        const lat = typeof loc.lat === 'function' ? loc.lat() : Number(loc.lat);
        const lng = typeof loc.lng === 'function' ? loc.lng() : Number(loc.lng);
        const name =
          place.displayName ||
          suggestion.placePrediction.mainText?.text ||
          suggestion.placePrediction.text?.text ||
          'Selected Place';
        const area =
          place.formattedAddress ||
          suggestion.placePrediction.secondaryText?.text ||
          'Pakistan';

        onSelectExactPlace({
          id: `pk_place_${pid}`,
          name,
          area,
          lat,
          lng,
        });
        resetSession();
        setQuery('');
        onClose();
      }
    } catch (err) {
      const text = String(err ?? '');
      if (
        text.includes('RESOURCE_EXHAUSTED') ||
        text.includes('OVER_QUERY_LIMIT') ||
        text.includes('429')
      ) {
        window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
      }
      console.error('Failed to resolve Pakistan place:', err);
    } finally {
      setFetchingPlaceId(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center bg-slate-950/55 backdrop-blur-[2px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <button
        type="button"
        aria-label="Close Pakistan cities menu"
        onClick={onClose}
        className="fixed inset-0 cursor-pointer"
      />

      <div className="relative z-10 flex max-h-[88vh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl border border-slate-200 bg-white text-slate-900 shadow-2xl dark:border-neutral-800 dark:bg-neutral-950 dark:text-neutral-100 sm:rounded-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-4 py-3.5 dark:border-neutral-800">
          <div className="min-w-0">
            <h2 className="font-display text-base font-extrabold text-slate-900 dark:text-white">
              {title}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-neutral-400">
              {isDriverMode
                ? 'Shahar, gaon, mohalla ya gali search karein (Driver Area)'
                : 'Koi bhi shahar, gaon, mohalla ya gali chunein'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-white cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Search Input (Cities + Live Gaon/Mohalla/Gali via Google Places) */}
        <div className="border-b border-slate-100 px-4 py-3 dark:border-neutral-800">
          <div className="relative flex items-center">
            <Search className="pointer-events-none absolute left-3 h-4 w-4 text-slate-400 dark:text-neutral-500" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Shahar, gaon, chak, mohalla, sector ya gali likhein…"
              autoFocus
              className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-9 text-sm font-medium text-slate-900 outline-none transition-colors focus:border-slate-900 focus:bg-white placeholder:text-slate-400 dark:border-neutral-700 dark:bg-neutral-900 dark:text-white dark:focus:border-[#A7F432] dark:placeholder:text-neutral-500"
            />
            {isLoading ? (
              <Loader2 className="absolute right-3 h-4 w-4 animate-spin text-slate-500 dark:text-neutral-400" />
            ) : query ? (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear search"
                className="absolute right-2.5 flex h-6 w-6 items-center justify-center rounded-full text-slate-400 hover:bg-slate-200 hover:text-slate-700 dark:hover:bg-neutral-800 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            ) : null}
          </div>

          {/* Province Filter Tabs */}
          <div className="mt-2.5 flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {PAKISTAN_PROVINCES.map((p) => {
              const active = province === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setProvince(p.id)}
                  className={`min-h-[30px] shrink-0 rounded-lg border px-2.5 text-[11px] font-bold transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'border-[#01411C] bg-[#01411C] text-white dark:border-[#A7F432] dark:bg-[#A7F432] dark:text-slate-950'
                      : 'border-slate-200 bg-white text-slate-600 hover:border-slate-400 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-300 dark:hover:border-neutral-500'
                  }`}
                >
                  {p.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Scrollable List: Live Gaon/Mohalla/Gali Results + Full Cities Directory */}
        <div className="panel-scroll flex-1 overflow-y-auto px-4 py-3 space-y-4">
          {/* Quick All-Pakistan Map Button */}
          {!query.trim() && (
            <button
              type="button"
              onClick={() => {
                onViewAllPakistan();
                onClose();
              }}
              className="flex min-h-[46px] w-full items-center justify-between gap-3 rounded-xl border border-[#01411C]/20 bg-[#01411C]/5 px-3.5 text-left transition-colors hover:bg-[#01411C]/10 dark:border-[#A7F432]/25 dark:bg-[#A7F432]/10 dark:hover:bg-[#A7F432]/15 cursor-pointer"
            >
              <span className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#01411C] text-white dark:bg-[#A7F432] dark:text-slate-950">
                  <Globe2 className="h-4 w-4" />
                </span>
                <span>
                  <span className="block text-xs font-bold text-slate-900 dark:text-white">
                    All Pakistan Map View
                  </span>
                  <span className="block text-[11px] text-slate-600 dark:text-neutral-400">
                    Current: {currentCityLabel || 'Pakistan'}
                  </span>
                </span>
              </span>
              <Navigation className="h-4 w-4 text-[#01411C] dark:text-[#A7F432]" />
            </button>
          )}

          {/* Live Google Maps Results for Villages, Gaon, Chaks, Mohallas & Streets */}
          {query.trim().length >= 2 && suggestions.length > 0 && (
            <div>
              <div className="mb-1.5 text-[11px] font-bold uppercase tracking-wide text-[#01411C] dark:text-[#A7F432]">
                Exact Gaon / Mohalla / Gali / Town (Live Maps)
              </div>
              <div className="space-y-1">
                {suggestions.map((s, idx) => {
                  const pred = s.placePrediction;
                  if (!pred) return null;
                  const pid = pred.placeId || String(idx);
                  const mainText = pred.mainText?.text || pred.text?.text || 'Place';
                  const secondary = pred.secondaryText?.text || 'Pakistan';
                  const loadingThis = fetchingPlaceId === pid;
                  return (
                    <button
                      key={pid}
                      type="button"
                      disabled={Boolean(fetchingPlaceId)}
                      onClick={() => handleSelectPrediction(s)}
                      className="flex min-h-[48px] w-full items-center justify-between gap-2.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-left transition-colors hover:border-[#01411C] hover:bg-emerald-50/40 disabled:opacity-60 dark:border-neutral-800 dark:bg-neutral-900 dark:hover:border-[#A7F432] dark:hover:bg-neutral-800 cursor-pointer"
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#A7F432]/30 text-[#01411C] dark:bg-[#A7F432]/20 dark:text-[#A7F432]">
                          {loadingThis ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <MapPin className="h-4 w-4" />
                          )}
                        </span>
                        <span className="min-w-0">
                          <span className="block truncate text-xs font-bold text-slate-900 dark:text-white">
                            {mainText}
                          </span>
                          <span className="block truncate text-[11px] text-slate-500 dark:text-neutral-400">
                            {secondary}
                          </span>
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Comprehensive Pakistan Cities & Districts List */}
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-neutral-400">
                {province === 'All' ? 'All Pakistan Cities & Towns' : `${province} Cities & Towns`}
              </span>
              <span className="font-mono text-[11px] font-semibold tabular-nums text-slate-400 dark:text-neutral-500">
                {filteredLocations.length}
              </span>
            </div>

            {filteredLocations.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-6 text-center text-xs text-slate-500 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-400">
                {query.trim().length >= 2
                  ? 'Upar Live Maps results se apna gaon, mohalla ya gali select karein.'
                  : 'Is filter mein koi shahar nahi mila.'}
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                {filteredLocations.map((loc) => {
                  const isCurrent =
                    currentCityLabel?.toLowerCase() === loc.name.toLowerCase();
                  return (
                    <button
                      key={loc.id}
                      type="button"
                      onClick={() => {
                        onSelectEntry(loc);
                        setQuery('');
                        onClose();
                      }}
                      className={`flex min-h-[46px] items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left transition-colors cursor-pointer ${
                        isCurrent
                          ? 'border-[#01411C] bg-[#01411C] text-white dark:border-[#A7F432] dark:bg-[#A7F432] dark:text-slate-950'
                          : 'border-slate-200 bg-white text-slate-900 hover:border-slate-900 hover:bg-slate-50 dark:border-neutral-800 dark:bg-neutral-900 dark:text-white dark:hover:border-[#A7F432] dark:hover:bg-neutral-800'
                      }`}
                    >
                      <span className="min-w-0">
                        <span className="block truncate text-xs font-bold leading-tight">
                          {loc.name}
                        </span>
                        <span
                          className={`mt-0.5 block truncate text-[10px] leading-tight ${
                            isCurrent
                              ? 'text-emerald-100 dark:text-slate-800'
                              : 'text-slate-500 dark:text-neutral-400'
                          }`}
                        >
                          {loc.province}
                          {loc.note ? ` · ${loc.note}` : ''}
                        </span>
                      </span>
                      <MapPin
                        className={`h-3.5 w-3.5 shrink-0 ${
                          isCurrent
                            ? 'text-[#A7F432] dark:text-slate-950'
                            : 'text-slate-400 dark:text-neutral-500'
                        }`}
                      />
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
