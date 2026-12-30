import { VehicleId } from '../types/ride';
import {
  VehicleBodyStyle,
  VehicleOrigin,
  findApprovedVehicleById,
  findApprovedVehicleByMakeModel,
  formatApprovedVehicleName,
  getDefaultApprovedVehicleForCategory,
  inferBodyStyleFromVehicle,
} from '../data/approvedVehicles';
import suzukiAltoImg from '../assets/images/suzuki_alto_economy_1798478400624.jpg';
import pkHatchbackSwiftImg from '../assets/images/pk_hatchback_swift_1798479114038.jpg';
import toyotaCorollaImg from '../assets/images/toyota_corolla_comfort_1798478401279.jpg';
import hondaCivicImg from '../assets/images/honda_civic_business_1798478402883.jpg';
import pkSuvCrossoverImg from '../assets/images/pk_suv_crossover_1798479114682.jpg';
import pkMpvVanImg from '../assets/images/pk_mpv_van_1798479115546.jpg';
import pkPickupLoaderImg from '../assets/images/pk_pickup_loader_1798479114493.jpg';
import pakistaniAutoRickshawImg from '../assets/images/pakistani_auto_rickshaw_1798478403271.jpg';
import pakistaniCd70BikeImg from '../assets/images/pakistani_cd70_bike_1798478402767.jpg';
import cityToCityBagsImg from '../assets/images/city_to_city_bags_1798547242080.jpg';
import courierParcelImg from '../assets/images/courier_parcel_box_1798547240688.jpg';

export type PakistaniVehicleKey = 'economy' | 'comfort' | 'business' | 'auto' | 'bike';

export const BODY_STYLE_IMAGES: Record<VehicleBodyStyle, string> = {
  kei_hatch: suzukiAltoImg,
  hatchback: pkHatchbackSwiftImg,
  sedan: toyotaCorollaImg,
  premium_sedan: hondaCivicImg,
  suv: pkSuvCrossoverImg,
  mpv_van: pkMpvVanImg,
  pickup: pkPickupLoaderImg,
  rickshaw: pakistaniAutoRickshawImg,
  bike: pakistaniCd70BikeImg,
};

export interface VehicleMediaSpec {
  key: PakistaniVehicleKey | VehicleBodyStyle | 'intercity' | 'courier';
  bodyStyle: VehicleBodyStyle;
  src: string;
  fallbackSrc: string;
  modelName: string;
  shortName: string;
  categoryLabel: string;
  origin?: VehicleOrigin;
  alt: string;
}

export const PAKISTANI_VEHICLE_MEDIA: Record<PakistaniVehicleKey, VehicleMediaSpec> = {
  economy: {
    key: 'economy',
    bodyStyle: 'kei_hatch',
    src: suzukiAltoImg,
    fallbackSrc: suzukiAltoImg,
    modelName: 'Suzuki Alto',
    shortName: 'Alto',
    categoryLabel: 'Economy',
    origin: 'Pakistan-assembled',
    alt: 'Economy — Suzuki Alto',
  },
  comfort: {
    key: 'comfort',
    bodyStyle: 'sedan',
    src: toyotaCorollaImg,
    fallbackSrc: toyotaCorollaImg,
    modelName: 'Toyota Corolla',
    shortName: 'Corolla',
    categoryLabel: 'Comfort',
    origin: 'Pakistan-assembled',
    alt: 'Comfort — Toyota Corolla',
  },
  business: {
    key: 'business',
    bodyStyle: 'premium_sedan',
    src: hondaCivicImg,
    fallbackSrc: hondaCivicImg,
    modelName: 'Honda Civic',
    shortName: 'Civic',
    categoryLabel: 'Business',
    origin: 'Pakistan-assembled',
    alt: 'Business — Honda Civic',
  },
  auto: {
    key: 'auto',
    bodyStyle: 'rickshaw',
    src: pakistaniAutoRickshawImg,
    fallbackSrc: pakistaniAutoRickshawImg,
    modelName: 'Pakistani Auto Rickshaw',
    shortName: 'Auto Rickshaw',
    categoryLabel: 'Auto Rickshaw',
    origin: 'Pakistan-assembled',
    alt: 'Auto Rickshaw — Pakistani Auto Rickshaw',
  },
  bike: {
    key: 'bike',
    bodyStyle: 'bike',
    src: pakistaniCd70BikeImg,
    fallbackSrc: pakistaniCd70BikeImg,
    modelName: 'Honda CD 70',
    shortName: 'CD 70',
    categoryLabel: 'Bike',
    origin: 'Pakistan-assembled',
    alt: 'Bike — Pakistani Commuter Motorcycle (Honda CD 70 style)',
  },
};

function normalizeToken(value?: string | null): string {
  return (value ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function isLoadableImageUrl(value?: string | null): value is string {
  if (!value) return false;
  const trimmed = value.trim();
  return (
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('data:image/') ||
    trimmed.startsWith('/') ||
    trimmed.startsWith('blob:')
  );
}

export function resolvePakistaniVehicleKey(params: {
  categoryKey?: string | null;
  vehicleId?: VehicleId | string | null;
  label?: string | null;
  imageKey?: string | null;
}): PakistaniVehicleKey | null {
  if (params.vehicleId === 'freight' || params.vehicleId === 'intercity') {
    return null;
  }

  const tokens = [
    normalizeToken(params.categoryKey),
    normalizeToken(params.imageKey),
    normalizeToken(params.label),
  ].filter(Boolean);

  for (const t of tokens) {
    if (
      t === 'freight' ||
      t === 'courier' ||
      t === 'intercity' ||
      t.includes('freight') ||
      t.includes('loader') ||
      t.includes('shehzore') ||
      t.includes('courier') ||
      t.includes('city to city') ||
      t.includes('intercity')
    ) {
      return null;
    }
    if (
      t === 'business' ||
      t === 'premium' ||
      t === 'executive' ||
      t === 'vip' ||
      t.includes('business') ||
      t.includes('premium') ||
      t.includes('civic')
    ) {
      return 'business';
    }
    if (
      t === 'comfort' ||
      t === 'ac car' ||
      t === 'ac sedan' ||
      t.includes('comfort') ||
      t.includes('corolla')
    ) {
      return 'comfort';
    }
    if (
      t === 'economy' ||
      t === 'mini' ||
      t === 'car' ||
      t.includes('economy') ||
      t.includes('alto') ||
      t.includes('mini')
    ) {
      return 'economy';
    }
    if (
      t === 'auto' ||
      t === 'rickshaw' ||
      t === 'auto rickshaw' ||
      t.includes('rickshaw') ||
      t.includes('qingqi') ||
      t.includes('sazgar')
    ) {
      return 'auto';
    }
    if (
      t === 'bike' ||
      t === 'moto' ||
      t === 'motorcycle' ||
      t === 'motorbike' ||
      t.includes('bike') ||
      t.includes('moto') ||
      t.includes('cd 70') ||
      t.includes('cd70')
    ) {
      return 'bike';
    }
  }

  switch (params.vehicleId) {
    case 'mini':
      return 'economy';
    case 'sedan':
      return 'comfort';
    case 'auto':
      return 'auto';
    case 'moto':
      return 'bike';
    default:
      return null;
  }
}

export interface VehicleMediaResolveParams {
  categoryKey?: string | null;
  vehicleId?: VehicleId | string | null;
  label?: string | null;
  imageKey?: string | null;
  approvedVehicleId?: string | null;
  vehicleMake?: string | null;
  vehicleModel?: string | null;
  vehicleImage?: string | null;
}

export function resolveVehicleMedia(params: VehicleMediaResolveParams): VehicleMediaSpec | null {
  const remoteSrc = isLoadableImageUrl(params.vehicleImage)
    ? params.vehicleImage.trim()
    : null;
  const catToken = normalizeToken(params.categoryKey || params.imageKey || params.label);

  if (catToken === 'courier' || catToken === 'couriers') {
    return {
      key: 'courier',
      bodyStyle: 'pickup',
      src: remoteSrc || courierParcelImg,
      fallbackSrc: courierParcelImg,
      modelName: 'Courier Parcel',
      shortName: 'Parcel',
      categoryLabel: 'Couriers',
      alt: 'Couriers — Sealed cardboard delivery parcel box',
    };
  }

  if (
    (catToken === 'intercity' || catToken === 'city to city' || params.vehicleId === 'intercity') &&
    !params.approvedVehicleId &&
    !params.vehicleMake?.trim()
  ) {
    return {
      key: 'intercity',
      bodyStyle: 'sedan',
      src: remoteSrc || cityToCityBagsImg,
      fallbackSrc: cityToCityBagsImg,
      modelName: 'City to City AC',
      shortName: 'City to City',
      categoryLabel: 'City to City',
      origin: 'Pakistan-assembled',
      alt: 'City to City — Sedan car with two travel bags',
    };
  }

  const defaultApproved = getDefaultApprovedVehicleForCategory(
    params.categoryKey,
    params.vehicleId
  );
  const byId = findApprovedVehicleById(params.approvedVehicleId);
  const byMakeModel = findApprovedVehicleByMakeModel(
    params.vehicleMake,
    params.vehicleModel || params.label
  );
  const matchedVehicle = byId || byMakeModel || defaultApproved;

  const inferredBodyStyle = inferBodyStyleFromVehicle({
    approvedVehicleId: params.approvedVehicleId,
    vehicleMake: params.vehicleMake,
    vehicleModel: params.vehicleModel,
    imageKey: params.imageKey || (!isLoadableImageUrl(params.vehicleImage) ? params.vehicleImage : undefined),
    categoryKey: params.categoryKey,
    vehicleId: params.vehicleId,
    label: params.label,
  });

  const pakKey = resolvePakistaniVehicleKey(params);
  const baseMedia = pakKey ? PAKISTANI_VEHICLE_MEDIA[pakKey] : null;

  const resolvedBodyStyle: VehicleBodyStyle | null =
    inferredBodyStyle || baseMedia?.bodyStyle || matchedVehicle?.bodyStyle || null;

  if (!resolvedBodyStyle && !isLoadableImageUrl(params.vehicleImage)) {
    return baseMedia;
  }

  const bundledSrc = resolvedBodyStyle
    ? BODY_STYLE_IMAGES[resolvedBodyStyle]
    : baseMedia?.src || suzukiAltoImg;

  const explicitVehicleName = [params.vehicleMake, params.vehicleModel]
    .filter((s) => Boolean(s && s.trim()))
    .join(' ')
    .trim();

  const modelName =
    explicitVehicleName ||
    (matchedVehicle ? formatApprovedVehicleName(matchedVehicle) : '') ||
    baseMedia?.modelName ||
    params.label?.trim() ||
    'Vehicle';

  const shortName =
    params.vehicleModel?.trim() ||
    matchedVehicle?.model ||
    baseMedia?.shortName ||
    modelName;

  const categoryLabel =
    baseMedia?.categoryLabel ||
    matchedVehicle?.approvedCategoryLabel ||
    params.label?.trim() ||
    'Ride';

  return {
    key: pakKey || resolvedBodyStyle || 'kei_hatch',
    bodyStyle: resolvedBodyStyle || 'kei_hatch',
    src: remoteSrc || bundledSrc,
    fallbackSrc: bundledSrc,
    modelName,
    shortName,
    categoryLabel,
    origin: matchedVehicle?.origin,
    alt: `${categoryLabel} — ${modelName}`,
  };
}

export function getCategoryVehicleDisplay(params: {
  categoryKey?: string | null;
  vehicleId?: VehicleId | string | null;
  label?: string | null;
  imageKey?: string | null;
  approvedVehicleId?: string | null;
  vehicleMake?: string | null;
  vehicleModel?: string | null;
  vehicleImage?: string | null;
}) {
  const media = resolveVehicleMedia(params);
  const defaultVehicle = getDefaultApprovedVehicleForCategory(
    params.categoryKey,
    params.vehicleId
  );
  const isCustomAdminVehicle = Boolean(
    params.approvedVehicleId ||
      params.vehicleMake?.trim() ||
      params.vehicleModel?.trim()
  );

  const vehicleName =
    media?.modelName ||
    (defaultVehicle ? formatApprovedVehicleName(defaultVehicle) : 'Vehicle');

  const shortName =
    media?.shortName || defaultVehicle?.model || vehicleName;

  return {
    vehicleName,
    shortName,
    alt: media?.alt || `${params.label || 'Ride'} — ${vehicleName}`,
    origin: media?.origin || defaultVehicle?.origin,
    bodyStyle: media?.bodyStyle,
    isCustomAdminVehicle,
  };
}
