import { useCallback, useEffect, useRef, useState } from 'react';
import { CITIES } from '../data/mockData';
import { PAKISTAN_LOCATIONS } from '../data/pakistanLocations';

export interface OpenPlaceSuggestion {
  id: string;
  name: string;
  area: string;
  lat: number;
  lng: number;
  source: 'local' | 'osm';
}

export interface UseAutocompleteSuggestionsReturn {
  suggestions: OpenPlaceSuggestion[];
  isLoading: boolean;
  error: Error | null;
  retry: () => void;
  resetSession: () => void;
}

interface NominatimResult {
  place_id: number;
  lat: string;
  lon: string;
  name?: string;
  display_name?: string;
  address?: {
    road?: string;
    neighbourhood?: string;
    suburb?: string;
    village?: string;
    town?: string;
    city?: string;
    county?: string;
    state?: string;
  };
}

function getLocalMatches(query: string): OpenPlaceSuggestion[] {
  const q = query.trim().toLowerCase();
  if (q.length < 2) return [];

  const matches: OpenPlaceSuggestion[] = [];
  const seen = new Set<string>();

  for (const city of Object.values(CITIES)) {
    for (const loc of city.locations) {
      if (
        loc.name.toLowerCase().includes(q) ||
        loc.area.toLowerCase().includes(q) ||
        city.name.toLowerCase().includes(q)
      ) {
        const key = `${loc.name.toLowerCase()}_${loc.lat.toFixed(2)}`;
        if (!seen.has(key)) {
          seen.add(key);
          matches.push({
            id: loc.id,
            name: loc.name,
            area: loc.area,
            lat: loc.lat,
            lng: loc.lng,
            source: 'local',
          });
        }
      }
    }
  }

  for (const entry of PAKISTAN_LOCATIONS) {
    if (
      entry.name.toLowerCase().includes(q) ||
      entry.province.toLowerCase().includes(q) ||
      (entry.note && entry.note.toLowerCase().includes(q))
    ) {
      const key = `${entry.name.toLowerCase()}_${entry.lat.toFixed(2)}`;
      if (!seen.has(key)) {
        seen.add(key);
        matches.push({
          id: `pk_${entry.id}`,
          name: entry.name,
          area: entry.note ? `${entry.note}, ${entry.province}` : `${entry.province}, Pakistan`,
          lat: entry.lat,
          lng: entry.lng,
          source: 'local',
        });
      }
    }
  }

  return matches.slice(0, 6);
}

/**
 * Fetches debounced OpenStreetMap Nominatim place suggestions across Pakistan,
 * combined with instant local city, chowk, adda, and village matches.
 */
export function useAutocompleteSuggestions(
  inputString: string,
  enabled: boolean
): UseAutocompleteSuggestionsReturn {
  const lastFetchedKeyRef = useRef<string | null>(null);

  const [suggestions, setSuggestions] = useState<OpenPlaceSuggestion[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const [retryCount, setRetryCount] = useState(0);

  const trimmed = inputString.trim();

  useEffect(() => {
    if (!enabled) return;

    if (trimmed.length < 2) {
      lastFetchedKeyRef.current = null;
      setSuggestions((prev) => (prev.length > 0 ? [] : prev));
      setError(null);
      setIsLoading(false);
      return;
    }

    const localResults = getLocalMatches(trimmed);
    setSuggestions(localResults);

    const requestKey = `${trimmed.toLowerCase()}::${retryCount}`;
    if (lastFetchedKeyRef.current === requestKey) return;

    let cancelled = false;
    const controller = new AbortController();

    const timerId = window.setTimeout(() => {
      if (cancelled) return;
      lastFetchedKeyRef.current = requestKey;
      setIsLoading(true);
      setError(null);

      const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&countrycodes=pk&addressdetails=1&limit=7&q=${encodeURIComponent(
        trimmed
      )}`;

      fetch(url, {
        signal: controller.signal,
        headers: {
          Accept: 'application/json',
        },
      })
        .then(async (res) => {
          if (!res.ok) {
            throw new Error(`OpenStreetMap search error (${res.status})`);
          }
          return (await res.json()) as NominatimResult[];
        })
        .then((rows) => {
          if (cancelled) return;
          const osmResults: OpenPlaceSuggestion[] = [];
          const seen = new Set(
            localResults.map((r) => `${r.name.toLowerCase()}_${r.lat.toFixed(2)}`)
          );

          for (const item of rows) {
            const lat = Number(item.lat);
            const lng = Number(item.lon);
            if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;

            const parts = (item.display_name || '')
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean);
            const primaryName =
              item.name?.trim() ||
              item.address?.road ||
              item.address?.neighbourhood ||
              item.address?.village ||
              item.address?.town ||
              item.address?.city ||
              parts[0] ||
              trimmed;
            const secondaryArea = parts.slice(1, 4).join(', ') || 'Pakistan';

            const key = `${primaryName.toLowerCase()}_${lat.toFixed(2)}`;
            if (seen.has(key)) continue;
            seen.add(key);

            osmResults.push({
              id: `osm_${item.place_id}`,
              name: primaryName,
              area: secondaryArea,
              lat,
              lng,
              source: 'osm',
            });
          }

          setSuggestions([...localResults, ...osmResults].slice(0, 10));
          setIsLoading(false);
        })
        .catch((err: unknown) => {
          if (cancelled || (err instanceof DOMException && err.name === 'AbortError')) {
            return;
          }
          setIsLoading(false);
          if (localResults.length === 0) {
            setError(err instanceof Error ? err : new Error(String(err)));
          }
        });
    }, 350);

    return () => {
      cancelled = true;
      window.clearTimeout(timerId);
      controller.abort();
    };
  }, [enabled, trimmed, retryCount]);

  const retry = useCallback(() => {
    lastFetchedKeyRef.current = null;
    setError(null);
    setRetryCount((c) => c + 1);
  }, []);

  const resetSession = useCallback(() => {
    lastFetchedKeyRef.current = null;
    setError(null);
    setSuggestions([]);
    setIsLoading(false);
  }, []);

  return {
    suggestions,
    isLoading,
    error,
    retry,
    resetSession,
  };
}
