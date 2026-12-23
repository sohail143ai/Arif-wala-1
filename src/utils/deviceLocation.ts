import { CityConfig, CityId, DeviceLocationInfo } from '../types/ride';
import { haversineDistanceKm } from './fare';

interface IpLookupResult {
  lat: number;
  lng: number;
  city?: string;
  region?: string;
  country?: string;
  countryCode?: string;
}

async function fetchJsonWithTimeout(url: string, timeoutMs = 4500): Promise<unknown> {
  const controller = new AbortController();
  const timerId = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    window.clearTimeout(timerId);
  }
}

function isValidCoord(lat: unknown, lng: unknown): lat is number {
  return (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    Math.abs(lat) <= 90 &&
    Math.abs(lng) <= 180
  );
}

/**
 * Detects the device's approximate online location directly from the browser
 * (so it resolves the user's real device IP/city in Pakistan or worldwide,
 * rather than a backend server IP).
 */
export async function fetchOnlineIpLocation(): Promise<IpLookupResult | null> {
  // Provider 1: ipwho.is (HTTPS, CORS *, no API key required)
  const ipWho = (await fetchJsonWithTimeout('https://ipwho.is/')) as Record<string, unknown> | null;
  if (
    ipWho &&
    ipWho.success !== false &&
    isValidCoord(Number(ipWho.latitude), Number(ipWho.longitude)) &&
    ipWho.latitude != null &&
    ipWho.longitude != null
  ) {
    return {
      lat: Number(ipWho.latitude),
      lng: Number(ipWho.longitude),
      city: typeof ipWho.city === 'string' && ipWho.city.trim() ? ipWho.city.trim() : undefined,
      region:
        typeof ipWho.region === 'string' && ipWho.region.trim() ? ipWho.region.trim() : undefined,
      country:
        typeof ipWho.country === 'string' && ipWho.country.trim()
          ? ipWho.country.trim()
          : undefined,
      countryCode:
        typeof ipWho.country_code === 'string' && ipWho.country_code.trim()
          ? ipWho.country_code.trim().toUpperCase()
          : undefined,
    };
  }

  // Provider 2: ipapi.co
  const ipApi = (await fetchJsonWithTimeout('https://ipapi.co/json/')) as Record<
    string,
    unknown
  > | null;
  if (
    ipApi &&
    !ipApi.error &&
    isValidCoord(Number(ipApi.latitude), Number(ipApi.longitude)) &&
    ipApi.latitude != null &&
    ipApi.longitude != null
  ) {
    return {
      lat: Number(ipApi.latitude),
      lng: Number(ipApi.longitude),
      city: typeof ipApi.city === 'string' && ipApi.city.trim() ? ipApi.city.trim() : undefined,
      region:
        typeof ipApi.region === 'string' && ipApi.region.trim() ? ipApi.region.trim() : undefined,
      country:
        typeof ipApi.country_name === 'string' && ipApi.country_name.trim()
          ? ipApi.country_name.trim()
          : undefined,
      countryCode:
        typeof ipApi.country_code === 'string' && ipApi.country_code.trim()
          ? ipApi.country_code.trim().toUpperCase()
          : undefined,
    };
  }

  // Provider 3: geojs.io
  const geoJs = (await fetchJsonWithTimeout('https://get.geojs.io/v1/ip/geo.json')) as Record<
    string,
    unknown
  > | null;
  if (
    geoJs &&
    isValidCoord(Number(geoJs.latitude), Number(geoJs.longitude)) &&
    geoJs.latitude != null &&
    geoJs.longitude != null
  ) {
    return {
      lat: Number(geoJs.latitude),
      lng: Number(geoJs.longitude),
      city: typeof geoJs.city === 'string' && geoJs.city.trim() ? geoJs.city.trim() : undefined,
      region:
        typeof geoJs.region === 'string' && geoJs.region.trim() ? geoJs.region.trim() : undefined,
      country:
        typeof geoJs.country === 'string' && geoJs.country.trim()
          ? geoJs.country.trim()
          : undefined,
      countryCode:
        typeof geoJs.country_code === 'string' && geoJs.country_code.trim()
          ? geoJs.country_code.trim().toUpperCase()
          : undefined,
    };
  }

  return null;
}

/**
 * Attempts browser geolocation with high accuracy first, then falls back once
 * to network/Wi-Fi accuracy (helpful on desktops and indoor mobile connections).
 */
export function getBrowserGpsPosition(): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject({ code: 2, message: 'Geolocation unavailable' });
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => resolve(pos),
      (err) => {
        // Do not retry if the user/browser explicitly blocked permission
        if (err.code === err.PERMISSION_DENIED) {
          reject(err);
          return;
        }
        navigator.geolocation.getCurrentPosition(
          (fallbackPos) => resolve(fallbackPos),
          (fallbackErr) => reject(fallbackErr),
          {
            enableHighAccuracy: false,
            timeout: 7000,
            maximumAge: 120000,
          }
        );
      },
      {
        enableHighAccuracy: true,
        timeout: 8000,
        maximumAge: 30000,
      }
    );
  });
}

export function findNearestCity(
  coords: { lat: number; lng: number },
  cities: Record<CityId, CityConfig>
): { cityId: CityId; distanceKm: number } {
  let nearestCityId: CityId = 'arifwala';
  let nearestDist = Infinity;
  (Object.values(cities) as CityConfig[]).forEach((c) => {
    const centerLoc = c.locations[0];
    if (!centerLoc) return;
    const d = haversineDistanceKm(coords, { lat: centerLoc.lat, lng: centerLoc.lng });
    if (d < nearestDist) {
      nearestDist = d;
      nearestCityId = c.id;
    }
  });
  return { cityId: nearestCityId, distanceKm: nearestDist };
}

export function formatDevicePlaceLabel(info: DeviceLocationInfo): string {
  const parts = [info.city, info.country].filter(Boolean);
  if (parts.length > 0) return parts.join(', ');
  return `${info.lat.toFixed(4)}° N, ${info.lng.toFixed(4)}° E`;
}

const reverseCache = new Map<
  string,
  { area?: string; city?: string; region?: string; country?: string; countryCode?: string }
>();

/**
 * Resolves exact street / mohalla / city name for live GPS coordinates
 * using OpenStreetMap Nominatim (cached by ~110m grid).
 */
export async function reverseGeocodeDeviceCoords(
  lat: number,
  lng: number
): Promise<{
  area?: string;
  city?: string;
  region?: string;
  country?: string;
  countryCode?: string;
} | null> {
  const cacheKey = `${lat.toFixed(3)},${lng.toFixed(3)}`;
  const cached = reverseCache.get(cacheKey);
  if (cached) return cached;

  const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(
    lat
  )}&lon=${encodeURIComponent(lng)}&zoom=16&addressdetails=1`;

  const data = (await fetchJsonWithTimeout(url, 4500)) as {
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
      state_district?: string;
      state?: string;
      country?: string;
      country_code?: string;
    };
  } | null;

  if (!data) return null;
  const addr = data.address ?? {};
  const locality =
    addr.neighbourhood ||
    addr.suburb ||
    addr.road ||
    addr.village ||
    data.name ||
    undefined;
  const city =
    addr.city ||
    addr.town ||
    addr.village ||
    addr.state_district ||
    addr.county ||
    undefined;
  const region = addr.state || undefined;
  const country = addr.country || undefined;
  const countryCode = addr.country_code ? addr.country_code.toUpperCase() : undefined;

  const result = {
    area: locality && locality !== city ? `${locality}${city ? `, ${city}` : ''}` : city,
    city,
    region,
    country,
    countryCode,
  };
  reverseCache.set(cacheKey, result);
  return result;
}

