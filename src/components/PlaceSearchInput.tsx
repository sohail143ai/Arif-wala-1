import { useEffect, useRef, useState } from 'react';
import { Loader2, MapPin, Search, X } from 'lucide-react';
import { useMapsLibrary } from '@vis.gl/react-google-maps';
import { CityLocation } from '../types/ride';
import { useAutocompleteSuggestions } from '../hooks/useAutocompleteSuggestions';

interface PlaceSearchInputProps {
  id: string;
  label: string;
  value: CityLocation;
  quickLocations: CityLocation[];
  placeholder?: string;
  onFocusField?: () => void;
  onSelect: (location: CityLocation) => void;
}

export function PlaceSearchInput({
  id,
  label,
  value,
  quickLocations,
  placeholder = 'Search any city, chowk, or road in Pakistan…',
  onFocusField,
  onSelect,
}: PlaceSearchInputProps) {
  const placesLib = useMapsLibrary('places');
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [fetchingPlace, setFetchingPlace] = useState(false);
  const wrapperRef = useRef<HTMLDivElement | null>(null);

  const { suggestions, isLoading, error, retry, resetSession } =
    useAutocompleteSuggestions(query, isOpen);

  // Close dropdown on outside click
  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setIsOpen(false);
        setQuery('');
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const handleSelectPrediction = async (
    suggestion: google.maps.places.AutocompleteSuggestion
  ) => {
    if (!placesLib || !suggestion.placePrediction) return;
    setFetchingPlace(true);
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
          'Selected Location';
        const area =
          place.formattedAddress ||
          suggestion.placePrediction.secondaryText?.text ||
          `${lat.toFixed(4)}, ${lng.toFixed(4)}`;

        onSelect({
          id: `gmp_${suggestion.placePrediction.placeId || Date.now()}`,
          name,
          area,
          lat,
          lng,
        });
      }
      resetSession();
      setQuery('');
      setIsOpen(false);
    } catch (err) {
      const text = String(err ?? '');
      if (text.includes('RESOURCE_EXHAUSTED') || text.includes('OVER_QUERY_LIMIT') || text.includes('429')) {
        window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
      }
      console.error('Place details lookup stopped:', err);
    } finally {
      setFetchingPlace(false);
    }
  };

  return (
    <div ref={wrapperRef} className="relative">
      <label htmlFor={id} className="block text-[11px] font-medium text-slate-500">
        {label}
      </label>

      <div className="relative mt-0.5 flex items-center">
        <Search className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-slate-400" />
        <input
          id={id}
          type="text"
          value={isOpen ? query : value.name}
          onFocus={() => {
            setIsOpen(true);
            onFocusField?.();
          }}
          onChange={(e) => {
            setQuery(e.target.value);
            if (!isOpen) setIsOpen(true);
          }}
          placeholder={placeholder}
          className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 pl-8 pr-8 text-sm font-semibold text-slate-900 outline-none transition-colors focus:border-slate-900 focus:bg-white placeholder:font-normal placeholder:text-slate-400"
          autoComplete="off"
        />
        {(isLoading || fetchingPlace) ? (
          <Loader2 className="absolute right-2.5 h-3.5 w-3.5 animate-spin text-slate-500" />
        ) : isOpen && query ? (
          <button
            type="button"
            onClick={() => setQuery('')}
            aria-label="Clear search"
            className="absolute right-2 rounded-md p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        ) : null}
      </div>

      {isOpen && (
        <div className="panel-scroll absolute inset-x-0 top-[calc(100%+4px)] z-30 max-h-60 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg">
          {error && (
            <div className="flex items-center justify-between gap-2 rounded-lg bg-amber-50 px-2.5 py-2 text-xs text-amber-900">
              <span>Search unavailable.</span>
              <button
                type="button"
                onClick={retry}
                className="font-semibold underline cursor-pointer"
              >
                Retry
              </button>
            </div>
          )}

          {query.trim().length >= 2 && suggestions.length > 0 ? (
            <ul className="space-y-0.5">
              {suggestions.map((s) => {
                const pred = s.placePrediction;
                if (!pred) return null;
                return (
                  <li key={pred.placeId || pred.text.text}>
                    <button
                      type="button"
                      onClick={() => void handleSelectPrediction(s)}
                      className="flex w-full items-start gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition-colors hover:bg-slate-100 cursor-pointer"
                    >
                      <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-500" />
                      <div className="min-w-0">
                        <div className="truncate font-semibold text-slate-900">
                          {pred.mainText?.text || pred.text.text}
                        </div>
                        {pred.secondaryText?.text && (
                          <div className="truncate text-[11px] text-slate-500">
                            {pred.secondaryText.text}
                          </div>
                        )}
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : query.trim().length >= 2 && !isLoading && !error ? (
            <div className="px-2.5 py-3 text-xs text-slate-500">
              No places found for “{query}”. Try clicking directly on the map.
            </div>
          ) : (
            <div>
              <div className="px-2.5 py-1 text-[10px] font-semibold text-slate-400">
                Quick hubs · or type any city worldwide
              </div>
              <ul className="space-y-0.5">
                {quickLocations.map((loc) => (
                  <li key={loc.id}>
                    <button
                      type="button"
                      onClick={() => {
                        onSelect(loc);
                        setIsOpen(false);
                        setQuery('');
                      }}
                      className="flex w-full items-start gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition-colors hover:bg-slate-100 cursor-pointer"
                    >
                      <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-500" />
                      <div className="min-w-0">
                        <div className="truncate font-semibold text-slate-900">
                          {loc.name}
                        </div>
                        <div className="truncate text-[11px] text-slate-500">
                          {loc.area}
                        </div>
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
