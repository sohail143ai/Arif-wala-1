import { DRIVER_ROSTER, VEHICLE_OPTIONS } from '../data/mockData';
import { CityLocation, DriverOffer, VehicleId } from '../types/ride';
import {
  calculateAdminFareEstimate,
  getDefaultCategoryKeyForVehicleId,
  getFallbackRideCategory,
} from './adminFareEngine';

export function getVehicleOption(vehicleId: VehicleId) {
  return VEHICLE_OPTIONS.find((v) => v.id === vehicleId) ?? VEHICLE_OPTIONS[0];
}

export function haversineDistanceKm(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number }
): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
  return Math.max(0.5, Math.round(R * c * 10) / 10);
}

export function calculateRouteDistanceKm(
  pickup: CityLocation,
  drop: CityLocation
): number {
  if (Math.abs(pickup.lat - drop.lat) < 0.0001 && Math.abs(pickup.lng - drop.lng) < 0.0001) {
    return 1.2;
  }
  const directKm = haversineDistanceKm(pickup, drop);
  // Apply realistic 1.22x road winding factor for short/medium trips
  const factor = directKm > 500 ? 1.0 : 1.22;
  return Math.max(1.2, Math.round(directKm * factor * 10) / 10);
}

export function calculateDurationMin(distanceKm: number, vehicleId: VehicleId): number {
  const vehicle = getVehicleOption(vehicleId);
  const rawMin = (distanceKm / vehicle.speedKmh) * 60;
  return Math.max(5, Math.round(rawMin + 3));
}

export function calculateRecommendedFare(params: {
  vehicleId: VehicleId;
  distanceKm: number;
  durationMin?: number;
  cargoWeightKg?: number;
  helpersCount?: number;
  isRoundTrip?: boolean;
}): number {
  const {
    vehicleId,
    distanceKm,
    durationMin,
    cargoWeightKg = 0,
    helpersCount = 0,
    isRoundTrip = false,
  } = params;
  const key = getDefaultCategoryKeyForVehicleId(vehicleId);
  const category = getFallbackRideCategory(key);
  const est = calculateAdminFareEstimate({
    category,
    distanceKm,
    durationMin: durationMin ?? calculateDurationMin(distanceKm, vehicleId),
    cargoWeightKg,
    helpersCount,
    isRoundTrip,
  });
  return est.total;
}

export function getAcceptanceLikelihood(offeredFare: number, recommendedFare: number): {
  label: string;
  description: string;
  tone: 'low' | 'fair' | 'fast';
} {
  const ratio = recommendedFare > 0 ? offeredFare / recommendedFare : 1;
  if (ratio < 0.82) {
    return {
      label: 'Low acceptance',
      description: 'Drivers may send higher counter-offers',
      tone: 'low',
    };
  }
  if (ratio < 0.96) {
    return {
      label: 'Moderate chance',
      description: 'Near minimum fair tariff for this route',
      tone: 'fair',
    };
  }
  return {
    label: 'Fast acceptance',
    description: 'High chance a nearby driver claims immediately',
    tone: 'fast',
  };
}

export function formatINR(amount: number): string {
  const rounded = Math.round(Number(amount) || 0);
  if (rounded < 0) {
    return `-Rs. ${Math.abs(rounded).toLocaleString('en-PK')}`;
  }
  return `Rs. ${rounded.toLocaleString('en-PK')}`;
}

export function generateOtp(): string {
  return String(Math.floor(1000 + Math.random() * 9000));
}

export function generateIncomingDriverOffers(params: {
  vehicleId: VehicleId;
  offeredFare: number;
  recommendedFare: number;
}): DriverOffer[] {
  const { vehicleId, offeredFare, recommendedFare } = params;

  const matching = DRIVER_ROSTER.filter((d) => d.defaultVehicles.includes(vehicleId));
  const others = DRIVER_ROSTER.filter((d) => !d.defaultVehicles.includes(vehicleId));
  const pool = [...matching, ...others].slice(0, 4);

  const stepUnit = vehicleId === 'intercity' ? 250 : vehicleId === 'freight' ? 150 : 30;

  return pool.map((driver, idx) => {
    let claimedFare = offeredFare;
    let message: string | undefined;

    if (idx === 0) {
      if (offeredFare >= recommendedFare * 0.94) {
        claimedFare = offeredFare;
        message = 'Ready to pick you up now';
      } else {
        claimedFare = Math.round((offeredFare + stepUnit * 2) / 5) * 5;
        message = 'Fuel & traffic route counter-offer';
      }
    } else if (idx === 1) {
      claimedFare = Math.round((Math.max(offeredFare, recommendedFare) + stepUnit) / 5) * 5;
      message = driver.ac ? 'Clean AC vehicle nearby' : 'Loading strap & tarp ready';
    } else if (idx === 2) {
      claimedFare = offeredFare >= recommendedFare ? offeredFare : Math.round((offeredFare + stepUnit * 3) / 5) * 5;
      message = 'Highest-rated driver in area';
    } else {
      claimedFare = Math.round((offeredFare + stepUnit * 4) / 5) * 5;
      message = 'Can reach faster via expressway';
    }

    const baseEta = getVehicleOption(vehicleId).etaBaseMin;
    return {
      id: `offer_${Date.now()}_${idx}`,
      driver,
      claimedFare,
      etaMin: baseEta + idx * 2,
      distanceAwayKm: Math.round((0.8 + idx * 0.9) * 10) / 10,
      message,
      status: 'pending',
      timestamp: Date.now() + idx * 1400,
    };
  });
}

export function getSmartDriverReply(riderText: string): string {
  const lower = riderText.toLowerCase();
  if (lower.includes('where') || lower.includes('kahan')) {
    return 'I am 2 minutes away on the main road, approaching your pickup point.';
  }
  if (lower.includes('gate') || lower.includes('exit') || lower.includes('metro')) {
    return 'Got it, I will pull up directly near that gate with hazard lights on.';
  }
  if (lower.includes('wait') || lower.includes('min') || lower.includes('ruk')) {
    return 'No worries, take your time. I will wait right at the pin.';
  }
  if (lower.includes('ac') || lower.includes('cool')) {
    return 'Yes, AC is already running comfortably inside.';
  }
  if (lower.includes('bag') || lower.includes('luggage') || lower.includes('box') || lower.includes('load')) {
    return 'Plenty of space available. I will help you load it safely.';
  }
  if (lower.includes('otp')) {
    return 'Please share the 4-digit OTP once you step inside the vehicle.';
  }
  return 'Understood! On my way to your pickup location.';
}
