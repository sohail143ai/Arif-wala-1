import { useEffect, useRef, useState } from 'react';
import { Loader2, MapPin, Search, X } from 'lucide-react';
import { CityLocation } from '../types/ride';
import {
  OpenPlaceSuggestion,
  useAutocompleteSuggestions,
} from '../hooks/useAutocompleteSuggestions';

interface PlaceSearchInputProps {
  id: string;
  label: string;
  value: CityLocation;
  quickLocations: CityLocation[];
  placeholder?: string;
  onFocusField?: () => void;
  onSelect: (location: CityLocation) => void;
  onClear?: () => void;
  rightAction?: React.ReactNode;
}

export function PlaceSearchInput({
  id,
  label,
  value,
  placeholder = 'Search any city, chowk, or road in Pakistan…',
  onFocusField,
  onSelect,
  onClear,
  rightAction,
}: PlaceSearchInputProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const wrapperRef = useRef<HTMLDivElement | null>(null);

  const { suggestions, isLoading, error, retry, resetSession } =
    useAutocompleteSuggestions(query, isOpen);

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

  const handleSelectSuggestion = (item: OpenPlaceSuggestion) => {
    onSelect({
      id: item.id,
      name: item.name,
      area: item.area,
      lat: item.lat,
      lng: item.lng,
    });
    resetSession();
    setQuery('');
    setIsOpen(false);
  };

  return (
    <div ref={wrapperRef} className="relative">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={id} className="block text-[11px] font-medium text-slate-500">
          {label}
        </label>
        {rightAction}
      </div>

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
        {isLoading ? (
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
        ) : !isOpen && value.name && onClear ? (
          <button
            type="button"
            onClick={onClear}
            aria-label="Clear selected location"
            className="absolute right-2 rounded-md p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        ) : null}
      </div>

      {isOpen && (
        <div className="panel-scroll absolute inset-x-0 top-[calc(100%+4px)] z-30 max-h-60 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg">
          {error && suggestions.length === 0 && (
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
              {suggestions.map((s) => (
                <li key={s.id}>
                  <button
                    type="button"
                    onClick={() => handleSelectSuggestion(s)}
                    className="flex w-full items-start gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition-colors hover:bg-slate-100 cursor-pointer"
                  >
                    <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-500" />
                    <div className="min-w-0">
                      <div className="truncate font-semibold text-slate-900">
                        {s.name}
                      </div>
                      {s.area && (
                        <div className="truncate text-[11px] text-slate-500">
                          {s.area}
                        </div>
                      )}
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          ) : query.trim().length >= 2 && !isLoading && !error ? (
            <div className="px-2.5 py-3 text-xs text-slate-500">
              No places found for “{query}”. Try clicking directly on the map.
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}
