import {
  AdminFareRuleType,
  FareRuleItem,
  PlatformSettings,
  RideTypeItem,
  VehicleId,
  VehicleOption,
} from '../types/ride';

export type RideCategoryKey =
  | 'economy'
  | 'comfort'
  | 'business'
  | 'bike'
  | 'auto'
  | 'courier'
  | 'freight'
  | 'intercity';

export interface EffectiveRideCategory {
  key: RideCategoryKey;
  rawId: string;
  storageVehicleId: VehicleId;
  nameEn: string;
  nameUr: string;
  subtitle: string;
  seats: string;
  capacity: number;
  baseFare: number;
  perKmRate: number;
  perMinRate: number;
  minFare: number;
  surgeCap: number;
  active: boolean;
  category: 'city' | 'freight' | 'intercity';
  imageKey?: string;
  approvedVehicleId?: string;
  vehicleMake?: string;
  vehicleModel?: string;
  vehicleImage?: string;
  speedKmh: number;
  etaBaseMin: number;
  source: 'firestore' | 'fallback';
}

export interface AppliedFareRuleSummary {
  id: string;
  name: string;
  ruleType: AdminFareRuleType;
  multiplier: number;
  flatAdjustment: number;
  activeWindow?: string;
}

export interface AdminFareEstimate {
  categoryKey: RideCategoryKey;
  categoryName: string;
  currency: string;
  distanceKm: number;
  durationMin: number;
  baseFare: number;
  perKmRate: number;
  perMinRate: number;
  minFare: number;
  surgeCap: number;
  distanceCharge: number;
  timeCharge: number;
  extrasCharge: number;
  rawMeteredFare: number;
  minFareApplied: boolean;
  baseSubtotal: number;
  surgeMultiplierApplied: number;
  surgeFlatApplied: number;
  zoneFlatApplied: number;
  promoDiscountApplied: number;
  appliedRules: AppliedFareRuleSummary[];
  subtotal: number;
  taxPercent: number;
  tax: number;
  total: number;
  commissionPercent: number;
  commission: number;
  driverNet: number;
}

/**
 * Verified live Admin settings/platform fallback constants.
 * Used ONLY while loading, on listener error, or if Firestore docs are missing.
 * NEVER written to Firestore.
 */
export const ADMIN_FALLBACK_PLATFORM_SETTINGS: PlatformSettings = {
  currency: 'PKR',
  commissionPercent: 18,
  taxPercent: 5,
  surgeEnabled: true,
  cancellationFee: 200,
  dispatchRadiusKm: 3,
  defaultCity: 'Arifwala',
  appNameEn: 'Arifwala pk',
  updatedAtMs: 0,
};

/**
 * Verified live Admin rideTypes fallback constants.
 * Economy: 170 / 72 / 6 / min 250 / cap 2.0
 * Comfort: 220 / 90 / 35 / min 350 / cap 2.2
 * Business: 350 / 130 / 45 / min 600 / cap 2.5
 * Bike: 80 / 25 / 45 / min 120 / cap 1.8
 * Auto Rickshaw: 120 / 45 / 45 / min 180 / cap 1.8
 *
 * Non-Admin operational fallbacks for freight/intercity (used only if no matching
 * Admin rideType exists in Firestore).
 */
export const ADMIN_FALLBACK_RIDE_TYPES: EffectiveRideCategory[] = [
  {
    key: 'economy',
    rawId: 'economy',
    storageVehicleId: 'mini',
    nameEn: 'Economy',
    nameUr: 'اکانومی',
    subtitle: 'Compact AC hatchback',
    seats: '4 seats',
    capacity: 4,
    baseFare: 170,
    perKmRate: 72,
    perMinRate: 6,
    minFare: 250,
    surgeCap: 2.0,
    active: true,
    category: 'city',
    imageKey: 'economy',
    speedKmh: 28,
    etaBaseMin: 4,
    source: 'fallback',
  },
  {
    key: 'comfort',
    rawId: 'comfort',
    storageVehicleId: 'sedan',
    nameEn: 'Comfort',
    nameUr: 'کمفرٹ',
    subtitle: 'Spacious AC sedan',
    seats: '4 seats',
    capacity: 4,
    baseFare: 220,
    perKmRate: 90,
    perMinRate: 35,
    minFare: 350,
    surgeCap: 2.2,
    active: true,
    category: 'city',
    imageKey: 'comfort',
    speedKmh: 30,
    etaBaseMin: 5,
    source: 'fallback',
  },
  {
    key: 'business',
    rawId: 'business',
    storageVehicleId: 'sedan',
    nameEn: 'Business',
    nameUr: 'بزنس',
    subtitle: 'Executive premium sedan',
    seats: '4 seats',
    capacity: 4,
    baseFare: 350,
    perKmRate: 130,
    perMinRate: 45,
    minFare: 600,
    surgeCap: 2.5,
    active: true,
    category: 'city',
    imageKey: 'business',
    speedKmh: 32,
    etaBaseMin: 6,
    source: 'fallback',
  },
  {
    key: 'bike',
    rawId: 'bike',
    storageVehicleId: 'moto',
    nameEn: 'Bike',
    nameUr: 'بائیک',
    subtitle: 'Beat traffic on two wheels',
    seats: '1 rider',
    capacity: 1,
    baseFare: 170,
    perKmRate: 72,    perMinRate: 6,
    minFare: 250,
    surgeCap: 1.8,
    active: true,
    category: 'city',
    imageKey: 'bike',
    speedKmh: 32,
    etaBaseMin: 2,
    source: 'fallback',
  },
  {
    key: 'auto',
    rawId: 'auto',
    storageVehicleId: 'auto',
    nameEn: 'Auto Rickshaw',
    nameUr: 'آٹو رکشہ',
    subtitle: 'Classic 3-wheeler ride',
    seats: '3 seats',
    capacity: 3,
    baseFare: 120,
    perKmRate: 45,
    perMinRate: 45,
    minFare: 180,
    surgeCap: 1.8,
    active: true,
    category: 'city',
    imageKey: 'auto',
    speedKmh: 22,
    etaBaseMin: 3,
    source: 'fallback',
  },
  {
    key: 'freight',
    rawId: 'freight',
    storageVehicleId: 'freight',
    nameEn: 'Loader / Shehzore',
    nameUr: 'لوڈر / شہزور',
    subtitle: 'Mini truck / Suzuki pickup',
    seats: '1,200 kg',
    capacity: 2,
    baseFare: 650,
    perKmRate: 85,
    perMinRate: 0,
    minFare: 1100,
    surgeCap: 1.8,
    active: true,
    category: 'freight',
    speedKmh: 24,
    etaBaseMin: 11,
    source: 'fallback',
  },
  {
    key: 'intercity',
    rawId: 'intercity',
    storageVehicleId: 'intercity',
    nameEn: 'City to City AC',
    nameUr: 'شہر سے شہر',
    subtitle: 'Motorway sedan or SUV',
    seats: '4–6 seats',
    capacity: 4,
    baseFare: 1200,
    perKmRate: 36,
    perMinRate: 0,
    minFare: 3200,
    surgeCap: 1.8,
    active: true,
    category: 'intercity',
    speedKmh: 78,
    etaBaseMin: 15,
    source: 'fallback',
  },
];

function normalizeToken(value: string | undefined | null): string {
  return (value ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function normalizeRideCategoryKey(
  id?: string | null,
  nameEn?: string | null
): RideCategoryKey | null {
  const candidates = [normalizeToken(nameEn), normalizeToken(id)].filter(Boolean);
  for (const token of candidates) {
    if (
      token === 'economy' ||
      token === 'ride economy' ||
      token === 'mini' ||
      token === 'mini car' ||
      token.includes('economy')
    ) {
      return 'economy';
    }
    if (
      token === 'comfort' ||
      token === 'ride comfort' ||
      token === 'sedan' ||
      token === 'ac sedan' ||
      token.includes('comfort')
    ) {
      return 'comfort';
    }
    if (
      token === 'business' ||
      token === 'executive' ||
      token === 'premium' ||
      token === 'vip' ||
      token.includes('business')
    ) {
      return 'business';
    }
    if (
      token === 'bike' ||
      token === 'moto' ||
      token === 'moto bike' ||
      token === 'motorcycle' ||
      token === 'motorbike' ||
      token.includes('bike')
    ) {
      return 'bike';
    }
    if (
      token === 'auto' ||
      token === 'auto rickshaw' ||
      token === 'autorickshaw' ||
      token === 'rickshaw' ||
      token === 'qingqi' ||
      token.includes('rickshaw')
    ) {
      return 'auto';
    }
    if (
      token === 'courier' ||
      token === 'couriers' ||
      token === 'parcel' ||
      token === 'delivery' ||
      token.includes('courier')
    ) {
      return 'courier';
    }
    if (
      token === 'freight' ||
      token === 'loader' ||
      token === 'shehzore' ||
      token === 'cargo' ||
      token === 'truck' ||
      token.includes('freight') ||
      token.includes('loader')
    ) {
      return 'freight';
    }
    if (
      token === 'intercity' ||
      token === 'city to city' ||
      token === 'outstation' ||
      token.includes('intercity')
    ) {
      return 'intercity';
    }
  }
  return null;
}

export function getStorageVehicleIdForKey(key: RideCategoryKey): VehicleId {
  switch (key) {
    case 'economy':
      return 'mini';
    case 'comfort':
    case 'business':
      return 'sedan';
    case 'bike':
      return 'moto';
    case 'auto':
      return 'auto';
    case 'courier':
    case 'freight':
      return 'freight';
    case 'intercity':
      return 'intercity';
  }
}

export function getDefaultCategoryKeyForVehicleId(vehicleId: VehicleId): RideCategoryKey {
  switch (vehicleId) {
    case 'mini':
      return 'economy';
    case 'sedan':
      return 'comfort';
    case 'moto':
      return 'bike';
    case 'auto':
      return 'auto';
    case 'freight':
      return 'freight';
    case 'intercity':
      return 'intercity';
  }
}

export function getFallbackRideCategory(key: RideCategoryKey): EffectiveRideCategory {
  return (
    ADMIN_FALLBACK_RIDE_TYPES.find((c) => c.key === key) ?? ADMIN_FALLBACK_RIDE_TYPES[0]
  );
}

export function getCategoryFareFloor(
  item?: { baseFare?: number; minFare?: number } | null
): number {
  if (!item) return 0;
  const base = typeof item.baseFare === 'number' && Number.isFinite(item.baseFare) ? item.baseFare : 0;
  const min = typeof item.minFare === 'number' && Number.isFinite(item.minFare) ? item.minFare : 0;
  return Math.max(0, base, min);
}

/**
 * Merges live Firestore rideTypes into canonical EffectiveRideCategory records.
 * - While loading / on error / when cloudRideTypes is empty, falls back to verified Admin constants.
 * - When a live Admin rideType exists for a category, it ALWAYS wins (including active=false).
 * - Excludes categories with active === false unless includeInactive is true.
 */
export function resolveEffectiveRideCategories(
  cloudRideTypes: RideTypeItem[],
  options?: { includeInactive?: boolean }
): EffectiveRideCategory[] {
  const includeInactive = options?.includeInactive === true;

  if (!cloudRideTypes || cloudRideTypes.length === 0) {
    return includeInactive
      ? [...ADMIN_FALLBACK_RIDE_TYPES]
      : ADMIN_FALLBACK_RIDE_TYPES.filter((c) => c.active);
  }

  const byKey = new Map<RideCategoryKey, EffectiveRideCategory>();

  for (const rt of cloudRideTypes) {
    const rawId = rt.rawId || rt.id;
    const nameEn = (rt.nameEn || rt.name || rawId).trim();
    const key = normalizeRideCategoryKey(rawId, nameEn);
    if (!key) continue;

    const fb = getFallbackRideCategory(key);
    const storageVehicleId = getStorageVehicleIdForKey(key);
    const capacity =
      typeof rt.capacity === 'number' && Number.isFinite(rt.capacity) && rt.capacity > 0
        ? Math.round(rt.capacity)
        : fb.capacity;
    const seats =
      rt.seats && rt.seats.trim() && rt.seats !== '4 seats'
        ? rt.seats
        : capacity === 1
        ? '1 rider'
        : `${capacity} seats`;

    byKey.set(key, {
      key,
      rawId,
      storageVehicleId,
      nameEn: nameEn || fb.nameEn,
      nameUr: (rt.nameUr || fb.nameUr).trim(),
      subtitle: (rt.descriptionEn || rt.subtitle || fb.subtitle).trim(),
      seats,
      capacity,
      baseFare:
        typeof rt.baseFare === 'number' && Number.isFinite(rt.baseFare)
          ? rt.baseFare
          : fb.baseFare,
      perKmRate:
        typeof rt.perKmRate === 'number' && Number.isFinite(rt.perKmRate)
          ? rt.perKmRate
          : fb.perKmRate,
      perMinRate:
        typeof rt.perMinRate === 'number' && Number.isFinite(rt.perMinRate)
          ? rt.perMinRate
          : fb.perMinRate,
      minFare:
        typeof rt.minFare === 'number' && Number.isFinite(rt.minFare)
          ? rt.minFare
          : fb.minFare,
      surgeCap:
        typeof rt.surgeCap === 'number' && Number.isFinite(rt.surgeCap) && rt.surgeCap >= 1
          ? rt.surgeCap
          : fb.surgeCap,
      active: rt.active !== false,
      category:
        key === 'freight' || key === 'courier'
          ? 'freight'
          : key === 'intercity'
          ? 'intercity'
          : 'city',
      imageKey: rt.imageKey || fb.imageKey,
      approvedVehicleId: rt.approvedVehicleId || undefined,
      vehicleMake: rt.vehicleMake || undefined,
      vehicleModel: rt.vehicleModel || undefined,
      vehicleImage: rt.vehicleImage || undefined,
      speedKmh: fb.speedKmh,
      etaBaseMin: fb.etaBaseMin,
      source: 'firestore',
    });
  }

  // Keep operational Freight / Intercity available if Admin has not defined them in rideTypes
  // (Courier uses Admin's courier rideType if one exists; otherwise falls back to freight logic).
  for (const fb of ADMIN_FALLBACK_RIDE_TYPES) {
    if (!byKey.has(fb.key) && ((fb.key === 'courier' || fb.key === 'freight') || fb.key === 'intercity')) {
      byKey.set(fb.key, fb);
    }
  }

  const orderedKeys: RideCategoryKey[] = [
    'economy',
    'comfort',
    'business',
    'bike',
    'auto',
    'courier',
    'freight',
    'intercity',
  ];

  const result: EffectiveRideCategory[] = [];
  for (const k of orderedKeys) {
    const item = byKey.get(k);
    if (!item) continue;
    if (!includeInactive && !item.active) continue;
    result.push(item);
  }
  return result;
}

export function toVehicleOptions(categories: EffectiveRideCategory[]): VehicleOption[] {
  return categories.map((c) => ({
    id: c.storageVehicleId,
    name: c.nameEn,
    subtitle: c.subtitle,
    seats: c.seats,
    capacityLabel: c.subtitle,
    baseFare: c.baseFare,
    perKmRate: c.perKmRate,
    perMinRate: c.perMinRate,
    minFare: c.minFare,
    surgeCap: c.surgeCap,
    active: c.active,
    capacity: c.capacity,
    nameUr: c.nameUr,
    imageKey: c.imageKey,
    approvedVehicleId: c.approvedVehicleId,
    vehicleMake: c.vehicleMake,
    vehicleModel: c.vehicleModel,
    vehicleImage: c.vehicleImage,
    adminRideTypeId: c.rawId,
    adminCategoryKey: c.key,
    etaBaseMin: c.etaBaseMin,
    speedKmh: c.speedKmh,
    category: c.category,
  }));
}

/**
 * Checks whether a fareRule's activeWindow (e.g. "08:00-10:00", "17:00-21:00") matches `now`.
 * Empty, "all", "always", "24/7", or descriptive labels are treated as active.
 */
export function isFareRuleInActiveWindow(
  activeWindow: string | undefined,
  now: Date = new Date()
): boolean {
  const raw = (activeWindow ?? '').trim().toLowerCase();
  if (!raw || raw === 'all' || raw === 'always' || raw === '24/7' || raw === 'all day') {
    return true;
  }
  const match = raw.match(/(\d{1,2}):(\d{2})\s*[-–to]+\s*(\d{1,2}):(\d{2})/);
  if (!match) return true;
  const startMin = Number(match[1]) * 60 + Number(match[2]);
  const endMin = Number(match[3]) * 60 + Number(match[4]);
  const curMin = now.getHours() * 60 + now.getMinutes();
  if (startMin <= endMin) {
    return curMin >= startMin && curMin <= endMin;
  }
  // Overnight window (e.g. 22:00-06:00)
  return curMin >= startMin || curMin <= endMin;
}

/**
 * Exact Admin estimator formula & deterministic fareRules application order:
 * 1. rawMeteredFare = baseFare + perKmRate * distanceKm + perMinRate * durationMin + extras
 *    (intercity round-trip multiplies by 1.78 before minFare floor)
 * 2. baseSubtotal = max(minFare, rawMeteredFare)
 * 3. Active fareRules (in activeWindow) applied on baseSubtotal BEFORE tax/commission:
 *    a) peak_surge (ONLY when platform.surgeEnabled === true):
 *       multiply multipliers, cap effective multiplier at category.surgeCap; add flatAdjustment.
 *    b) zone_surcharge:
 *       multiply multiplier (capped jointly at surgeCap when surgeEnabled); add flatAdjustment.
 *    c) promo_discount:
 *       apply discount multiplier (if 0 < m < 1) and subtract flat discount (abs of flatAdjustment).
 * 4. subtotal = max(0, round(adjustedSubtotal))
 * 5. tax = round(subtotal * taxPercent / 100)
 * 6. total = subtotal + tax
 * 7. commission = round(subtotal * commissionPercent / 100)
 * 8. driverNet = max(0, subtotal - commission)
 */
export function formatAdminFareBreakdown(e: AdminFareEstimate): string { if (!(e.distanceKm > 0)) return 'Select destination to see distance fare breakdown'; const p = ['Base Rs. ' + Math.round(e.baseFare), e.distanceKm.toFixed(1) + ' km x Rs. ' + e.perKmRate + ' per km = Rs. ' + Math.round(e.distanceCharge)]; if (e.timeCharge > 0) p.push(Math.round(e.durationMin) + ' min x Rs. ' + e.perMinRate + ' per min = Rs. ' + Math.round(e.timeCharge)); if (e.extrasCharge > 0) p.push('Extras Rs. ' + Math.round(e.extrasCharge)); if (e.minFareApplied) p.push('Minimum fare Rs. ' + Math.round(e.minFare) + ' applied'); if (e.tax > 0) p.push('Tax Rs. ' + Math.round(e.tax)); return p.join(' + '); } export function calculateAdminFareEstimate(params: {
  category: EffectiveRideCategory;
  distanceKm: number;
  durationMin: number;
  fareRules?: FareRuleItem[];
  platformSettings?: PlatformSettings;
  cargoWeightKg?: number;
  helpersCount?: number;
  isRoundTrip?: boolean;
  now?: Date;
}): AdminFareEstimate {
  const {
    category,
    distanceKm,
    durationMin,
    fareRules = [],
    platformSettings = ADMIN_FALLBACK_PLATFORM_SETTINGS,
    cargoWeightKg = 0,
    helpersCount = 0,
    isRoundTrip = false,
    now = new Date(),
  } = params;

  const safeKm = Math.max(0, Number.isFinite(distanceKm) ? distanceKm : 0);
  const safeMin = Math.max(0, Number.isFinite(durationMin) ? durationMin : 0);
  const surgeCap = Math.max(1, category.surgeCap || 1);
  const taxPercent = Math.max(0, Number.isFinite(platformSettings.taxPercent) ? platformSettings.taxPercent : 5);
  const commissionPercent = Math.max(
    0,
    Math.min(100, Number.isFinite(platformSettings.commissionPercent) ? platformSettings.commissionPercent : 18)
  );
  const surgeEnabled = platformSettings.surgeEnabled !== false;

  const distanceCharge = safeKm * category.perKmRate;
  const timeCharge = safeMin * category.perMinRate;
  let extrasCharge = 0;

  if (category.key === 'freight' || category.key === 'courier') {
    extrasCharge += Math.round((Math.max(0, cargoWeightKg) / 100) * 90);
    extrasCharge += Math.max(0, helpersCount) * 650;
  }

  let rawMeteredFare = category.baseFare + distanceCharge + timeCharge + extrasCharge;
  if (category.key === 'intercity' && isRoundTrip) {
    rawMeteredFare *= 1.78;
  }

  const minFareApplied = rawMeteredFare < category.minFare;
  const baseSubtotal = Math.max(category.minFare, rawMeteredFare);

  // Filter live Admin fareRules matching active === true, ruleType defined, and within activeWindow
  const eligibleRules = fareRules.filter(
    (r) =>
      r.active === true &&
      Boolean(r.ruleType) &&
      isFareRuleInActiveWindow(r.activeWindow, now)
  );

  const peakRules = surgeEnabled ? eligibleRules.filter((r) => r.ruleType === 'peak_surge') : [];
  const zoneRules = eligibleRules.filter((r) => r.ruleType === 'zone_surcharge');
  const promoRules = eligibleRules.filter((r) => r.ruleType === 'promo_discount');

  const appliedRules: AppliedFareRuleSummary[] = [];

  // 3a & 3b. Peak surge (only if surgeEnabled) + Zone surcharge (multiplier capped at surgeCap)
  let rawSurgeMultiplier = 1;
  let surgeFlatApplied = 0;
  for (const r of peakRules) {
    const m = typeof r.multiplier === 'number' && Number.isFinite(r.multiplier) && r.multiplier > 0 ? r.multiplier : 1;
    const f = typeof r.flatAdjustment === 'number' && Number.isFinite(r.flatAdjustment) ? r.flatAdjustment : 0;
    rawSurgeMultiplier *= m;
    surgeFlatApplied += f;
    appliedRules.push({
      id: r.id,
      name: r.name,
      ruleType: 'peak_surge',
      multiplier: m,
      flatAdjustment: f,
      activeWindow: r.activeWindow,
    });
  }

  let zoneMultiplier = 1;
  let zoneFlatApplied = 0;
  for (const r of zoneRules) {
    const m = typeof r.multiplier === 'number' && Number.isFinite(r.multiplier) && r.multiplier > 0 ? r.multiplier : 1;
    const f = typeof r.flatAdjustment === 'number' && Number.isFinite(r.flatAdjustment) ? r.flatAdjustment : 0;
    zoneMultiplier *= m;
    zoneFlatApplied += f;
    appliedRules.push({
      id: r.id,
      name: r.name,
      ruleType: 'zone_surcharge',
      multiplier: m,
      flatAdjustment: f,
      activeWindow: r.activeWindow,
    });
  }

  const combinedUpwardMultiplier = rawSurgeMultiplier * zoneMultiplier;
  const surgeMultiplierApplied = Math.min(surgeCap, Math.max(1, combinedUpwardMultiplier));

  let adjustedSubtotal = baseSubtotal * surgeMultiplierApplied + surgeFlatApplied + zoneFlatApplied;

  // 3c. Promo discounts applied before tax/commission
  let promoDiscountApplied = 0;
  for (const r of promoRules) {
    const m = typeof r.multiplier === 'number' && Number.isFinite(r.multiplier) && r.multiplier > 0 ? r.multiplier : 1;
    const f = typeof r.flatAdjustment === 'number' && Number.isFinite(r.flatAdjustment) ? r.flatAdjustment : 0;
    const beforePromo = adjustedSubtotal;
    if (m > 0 && m < 1) {
      adjustedSubtotal *= m;
    }
    if (f !== 0) {
      adjustedSubtotal -= Math.abs(f);
    }
    promoDiscountApplied += Math.max(0, beforePromo - adjustedSubtotal);
    appliedRules.push({
      id: r.id,
      name: r.name,
      ruleType: 'promo_discount',
      multiplier: m,
      flatAdjustment: f,
      activeWindow: r.activeWindow,
    });
  }

  const subtotal = Math.max(0, Math.round(adjustedSubtotal));
  const tax = Math.round((subtotal * taxPercent) / 100);
  const total = subtotal + tax;
  const commission = Math.round((subtotal * commissionPercent) / 100);
  const driverNet = Math.max(0, subtotal - commission);

  return {
    categoryKey: category.key,
    categoryName: category.nameEn,
    currency: platformSettings.currency || 'PKR',
    distanceKm: Math.round(safeKm * 100) / 100,
    durationMin: Math.round(safeMin),
    baseFare: category.baseFare,
    perKmRate: category.perKmRate,
    perMinRate: category.perMinRate,
    minFare: category.minFare,
    surgeCap,
    distanceCharge: Math.round(distanceCharge),
    timeCharge: Math.round(timeCharge),
    extrasCharge: Math.round(extrasCharge),
    rawMeteredFare: Math.round(rawMeteredFare),
    minFareApplied,
    baseSubtotal: Math.round(baseSubtotal),
    surgeMultiplierApplied: Math.round(surgeMultiplierApplied * 100) / 100,
    surgeFlatApplied: Math.round(surgeFlatApplied),
    zoneFlatApplied: Math.round(zoneFlatApplied),
    promoDiscountApplied: Math.round(promoDiscountApplied),
    appliedRules,
    subtotal,
    taxPercent,
    tax,
    total,
    commissionPercent,
    commission,
    driverNet,
  };
}

export function formatFareCurrency(amount: number, currency = 'PKR'): string {
  const prefix = currency === 'PKR' || !currency ? 'Rs.' : currency;
  return `${prefix} ${Math.round(amount).toLocaleString('en-PK')}`;
}
