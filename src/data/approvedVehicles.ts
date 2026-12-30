import { VehicleId } from '../types/ride';
import { RideCategoryKey } from '../utils/adminFareEngine';

export type VehicleOrigin = 'Pakistan-assembled' | 'JDM';

export type VehicleBodyStyle =
  | 'kei_hatch'
  | 'hatchback'
  | 'sedan'
  | 'premium_sedan'
  | 'suv'
  | 'mpv_van'
  | 'pickup'
  | 'rickshaw'
  | 'bike';

export interface ApprovedVehicle {
  id: string;
  make: string;
  model: string;
  origin: VehicleOrigin;
  bodyStyle: VehicleBodyStyle;
  approvedCategoryKey: RideCategoryKey;
  approvedCategoryLabel: string;
  storageVehicleId: VehicleId;
  seats: number;
  aliases?: string[];
  isDefaultForCategory?: boolean;
}

export const BODY_STYLE_LABELS: Record<VehicleBodyStyle, string> = {
  kei_hatch: 'Kei / Compact Hatch',
  hatchback: 'Hatchback',
  sedan: 'Sedan',
  premium_sedan: 'Executive Sedan',
  suv: 'SUV / Crossover',
  mpv_van: 'MPV / Van',
  pickup: 'Pickup / Loader',
  rickshaw: 'Auto Rickshaw',
  bike: 'Motorcycle',
};

export const APPROVED_PAKISTAN_VEHICLES: ApprovedVehicle[] = [
  // ================= ECONOMY (Default: Suzuki Alto) =================
  {
    id: 'pk-suzuki-alto',
    make: 'Suzuki',
    model: 'Alto',
    origin: 'Pakistan-assembled',
    bodyStyle: 'kei_hatch',
    approvedCategoryKey: 'economy',
    approvedCategoryLabel: 'Economy',
    storageVehicleId: 'mini',
    seats: 4,
    aliases: ['alto', 'alto vxr', 'alto vxl', 'ags', 'mehdi alto', 'mehran'],
    isDefaultForCategory: true,
  },
  {
    id: 'pk-suzuki-wagonr',
    make: 'Suzuki',
    model: 'Wagon R',
    origin: 'Pakistan-assembled',
    bodyStyle: 'kei_hatch',
    approvedCategoryKey: 'economy',
    approvedCategoryLabel: 'Economy',
    storageVehicleId: 'mini',
    seats: 4,
    aliases: ['wagonr', 'wagon r'],
  },
  {
    id: 'pk-suzuki-cultus',
    make: 'Suzuki',
    model: 'Cultus',
    origin: 'Pakistan-assembled',
    bodyStyle: 'hatchback',
    approvedCategoryKey: 'economy',
    approvedCategoryLabel: 'Economy',
    storageVehicleId: 'mini',
    seats: 4,
    aliases: ['cultus', 'celerio'],
  },
  {
    id: 'pk-kia-picanto',
    make: 'Kia',
    model: 'Picanto',
    origin: 'Pakistan-assembled',
    bodyStyle: 'hatchback',
    approvedCategoryKey: 'economy',
    approvedCategoryLabel: 'Economy',
    storageVehicleId: 'mini',
    seats: 4,
    aliases: ['picanto'],
  },
  {
    id: 'pk-united-bravo',
    make: 'United',
    model: 'Bravo',
    origin: 'Pakistan-assembled',
    bodyStyle: 'kei_hatch',
    approvedCategoryKey: 'economy',
    approvedCategoryLabel: 'Economy',
    storageVehicleId: 'mini',
    seats: 4,
    aliases: ['bravo'],
  },
  {
    id: 'pk-prince-pearl',
    make: 'Prince',
    model: 'Pearl',
    origin: 'Pakistan-assembled',
    bodyStyle: 'kei_hatch',
    approvedCategoryKey: 'economy',
    approvedCategoryLabel: 'Economy',
    storageVehicleId: 'mini',
    seats: 4,
    aliases: ['pearl'],
  },
  {
    id: 'jdm-daihatsu-mira',
    make: 'Daihatsu',
    model: 'Mira',
    origin: 'JDM',
    bodyStyle: 'kei_hatch',
    approvedCategoryKey: 'economy',
    approvedCategoryLabel: 'Economy',
    storageVehicleId: 'mini',
    seats: 4,
    aliases: ['mira', 'mira es'],
  },
  {
    id: 'jdm-suzuki-alto-660',
    make: 'Suzuki',
    model: 'Alto JDM 660cc',
    origin: 'JDM',
    bodyStyle: 'kei_hatch',
    approvedCategoryKey: 'economy',
    approvedCategoryLabel: 'Economy',
    storageVehicleId: 'mini',
    seats: 4,
    aliases: ['alto 660', 'alto jdm', 'ene-charge'],
  },
  {
    id: 'jdm-nissan-dayz',
    make: 'Nissan',
    model: 'Dayz',
    origin: 'JDM',
    bodyStyle: 'kei_hatch',
    approvedCategoryKey: 'economy',
    approvedCategoryLabel: 'Economy',
    storageVehicleId: 'mini',
    seats: 4,
    aliases: ['dayz', 'dayz highway star'],
  },
  {
    id: 'jdm-daihatsu-move',
    make: 'Daihatsu',
    model: 'Move',
    origin: 'JDM',
    bodyStyle: 'kei_hatch',
    approvedCategoryKey: 'economy',
    approvedCategoryLabel: 'Economy',
    storageVehicleId: 'mini',
    seats: 4,
    aliases: ['move', 'move custom'],
  },
  {
    id: 'jdm-daihatsu-tanto',
    make: 'Daihatsu',
    model: 'Tanto',
    origin: 'JDM',
    bodyStyle: 'kei_hatch',
    approvedCategoryKey: 'economy',
    approvedCategoryLabel: 'Economy',
    storageVehicleId: 'mini',
    seats: 4,
    aliases: ['tanto'],
  },
  {
    id: 'jdm-honda-nwgn',
    make: 'Honda',
    model: 'N-WGN',
    origin: 'JDM',
    bodyStyle: 'kei_hatch',
    approvedCategoryKey: 'economy',
    approvedCategoryLabel: 'Economy',
    storageVehicleId: 'mini',
    seats: 4,
    aliases: ['n wgn', 'nwgn', 'n-box', 'nbox', 'n one'],
  },
  {
    id: 'jdm-suzuki-hustler',
    make: 'Suzuki',
    model: 'Hustler',
    origin: 'JDM',
    bodyStyle: 'kei_hatch',
    approvedCategoryKey: 'economy',
    approvedCategoryLabel: 'Economy',
    storageVehicleId: 'mini',
    seats: 4,
    aliases: ['hustler', 'spacia'],
  },
  {
    id: 'jdm-toyota-passo',
    make: 'Toyota',
    model: 'Passo',
    origin: 'JDM',
    bodyStyle: 'hatchback',
    approvedCategoryKey: 'economy',
    approvedCategoryLabel: 'Economy',
    storageVehicleId: 'mini',
    seats: 4,
    aliases: ['passo', 'moda'],
  },
  {
    id: 'jdm-toyota-vitz',
    make: 'Toyota',
    model: 'Vitz',
    origin: 'JDM',
    bodyStyle: 'hatchback',
    approvedCategoryKey: 'economy',
    approvedCategoryLabel: 'Economy',
    storageVehicleId: 'mini',
    seats: 4,
    aliases: ['vitz', 'yaris hatch'],
  },
  {
    id: 'pk-suzuki-swift',
    make: 'Suzuki',
    model: 'Swift',
    origin: 'Pakistan-assembled',
    bodyStyle: 'hatchback',
    approvedCategoryKey: 'economy',
    approvedCategoryLabel: 'Economy',
    storageVehicleId: 'mini',
    seats: 4,
    aliases: ['swift', 'glx'],
  },
  {
    id: 'jdm-nissan-note',
    make: 'Nissan',
    model: 'Note e-POWER',
    origin: 'JDM',
    bodyStyle: 'hatchback',
    approvedCategoryKey: 'economy',
    approvedCategoryLabel: 'Economy',
    storageVehicleId: 'mini',
    seats: 4,
    aliases: ['note', 'epower', 'e-power'],
  },

  // ================= COMFORT (Default: Toyota Corolla) =================
  {
    id: 'pk-toyota-corolla',
    make: 'Toyota',
    model: 'Corolla',
    origin: 'Pakistan-assembled',
    bodyStyle: 'sedan',
    approvedCategoryKey: 'comfort',
    approvedCategoryLabel: 'Comfort',
    storageVehicleId: 'sedan',
    seats: 4,
    aliases: ['corolla', 'gli', 'xli', 'altis'],
    isDefaultForCategory: true,
  },
  {
    id: 'pk-toyota-yaris',
    make: 'Toyota',
    model: 'Yaris',
    origin: 'Pakistan-assembled',
    bodyStyle: 'sedan',
    approvedCategoryKey: 'comfort',
    approvedCategoryLabel: 'Comfort',
    storageVehicleId: 'sedan',
    seats: 4,
    aliases: ['yaris', 'ativ'],
  },
  {
    id: 'pk-honda-city',
    make: 'Honda',
    model: 'City',
    origin: 'Pakistan-assembled',
    bodyStyle: 'sedan',
    approvedCategoryKey: 'comfort',
    approvedCategoryLabel: 'Comfort',
    storageVehicleId: 'sedan',
    seats: 4,
    aliases: ['city', 'aspire', 'ivtec'],
  },
  {
    id: 'pk-changan-alsvin',
    make: 'Changan',
    model: 'Alsvin',
    origin: 'Pakistan-assembled',
    bodyStyle: 'sedan',
    approvedCategoryKey: 'comfort',
    approvedCategoryLabel: 'Comfort',
    storageVehicleId: 'sedan',
    seats: 4,
    aliases: ['alsvin', 'lumiere'],
  },
  {
    id: 'pk-proton-saga',
    make: 'Proton',
    model: 'Saga',
    origin: 'Pakistan-assembled',
    bodyStyle: 'sedan',
    approvedCategoryKey: 'comfort',
    approvedCategoryLabel: 'Comfort',
    storageVehicleId: 'sedan',
    seats: 4,
    aliases: ['saga'],
  },
  {
    id: 'pk-honda-brv',
    make: 'Honda',
    model: 'BR-V',
    origin: 'Pakistan-assembled',
    bodyStyle: 'mpv_van',
    approvedCategoryKey: 'comfort',
    approvedCategoryLabel: 'Comfort',
    storageVehicleId: 'sedan',
    seats: 6,
    aliases: ['brv', 'br-v'],
  },
  {
    id: 'pk-suzuki-every',
    make: 'Suzuki',
    model: 'Every',
    origin: 'Pakistan-assembled',
    bodyStyle: 'mpv_van',
    approvedCategoryKey: 'comfort',
    approvedCategoryLabel: 'Comfort',
    storageVehicleId: 'sedan',
    seats: 5,
    aliases: ['every', 'every wagon'],
  },
  {
    id: 'jdm-toyota-aqua',
    make: 'Toyota',
    model: 'Aqua',
    origin: 'JDM',
    bodyStyle: 'hatchback',
    approvedCategoryKey: 'comfort',
    approvedCategoryLabel: 'Comfort',
    storageVehicleId: 'sedan',
    seats: 4,
    aliases: ['aqua', 'aqua hybrid'],
  },
  {
    id: 'jdm-toyota-axio',
    make: 'Toyota',
    model: 'Corolla Axio',
    origin: 'JDM',
    bodyStyle: 'sedan',
    approvedCategoryKey: 'comfort',
    approvedCategoryLabel: 'Comfort',
    storageVehicleId: 'sedan',
    seats: 4,
    aliases: ['axio', 'corolla axio', 'fielder'],
  },
  {
    id: 'jdm-toyota-prius',
    make: 'Toyota',
    model: 'Prius',
    origin: 'JDM',
    bodyStyle: 'sedan',
    approvedCategoryKey: 'comfort',
    approvedCategoryLabel: 'Comfort',
    storageVehicleId: 'sedan',
    seats: 4,
    aliases: ['prius', 'prius hybrid'],
  },
  {
    id: 'jdm-honda-fit',
    make: 'Honda',
    model: 'Fit Hybrid',
    origin: 'JDM',
    bodyStyle: 'hatchback',
    approvedCategoryKey: 'comfort',
    approvedCategoryLabel: 'Comfort',
    storageVehicleId: 'sedan',
    seats: 4,
    aliases: ['fit', 'jazz'],
  },
  {
    id: 'jdm-honda-grace',
    make: 'Honda',
    model: 'Grace',
    origin: 'JDM',
    bodyStyle: 'sedan',
    approvedCategoryKey: 'comfort',
    approvedCategoryLabel: 'Comfort',
    storageVehicleId: 'sedan',
    seats: 4,
    aliases: ['grace', 'insight'],
  },
  {
    id: 'jdm-toyota-raize',
    make: 'Toyota',
    model: 'Raize',
    origin: 'JDM',
    bodyStyle: 'suv',
    approvedCategoryKey: 'comfort',
    approvedCategoryLabel: 'Comfort',
    storageVehicleId: 'sedan',
    seats: 4,
    aliases: ['raize', 'rocky'],
  },
  {
    id: 'jdm-suzuki-every',
    make: 'Suzuki',
    model: 'Every JDM',
    origin: 'JDM',
    bodyStyle: 'mpv_van',
    approvedCategoryKey: 'comfort',
    approvedCategoryLabel: 'Comfort',
    storageVehicleId: 'sedan',
    seats: 5,
    aliases: ['every jdm', 'hijet'],
  },

  // ================= BUSINESS (Default: Honda Civic) =================
  {
    id: 'pk-honda-civic',
    make: 'Honda',
    model: 'Civic',
    origin: 'Pakistan-assembled',
    bodyStyle: 'premium_sedan',
    approvedCategoryKey: 'business',
    approvedCategoryLabel: 'Business',
    storageVehicleId: 'sedan',
    seats: 4,
    aliases: ['civic', 'civic rs', 'oriel', 'turbo'],
    isDefaultForCategory: true,
  },
  {
    id: 'pk-toyota-grande',
    make: 'Toyota',
    model: 'Corolla Grande',
    origin: 'Pakistan-assembled',
    bodyStyle: 'premium_sedan',
    approvedCategoryKey: 'business',
    approvedCategoryLabel: 'Business',
    storageVehicleId: 'sedan',
    seats: 4,
    aliases: ['grande', 'altis grande', '1.8'],
  },
  {
    id: 'pk-hyundai-elantra',
    make: 'Hyundai',
    model: 'Elantra',
    origin: 'Pakistan-assembled',
    bodyStyle: 'premium_sedan',
    approvedCategoryKey: 'business',
    approvedCategoryLabel: 'Business',
    storageVehicleId: 'sedan',
    seats: 4,
    aliases: ['elantra'],
  },
  {
    id: 'pk-hyundai-sonata',
    make: 'Hyundai',
    model: 'Sonata',
    origin: 'Pakistan-assembled',
    bodyStyle: 'premium_sedan',
    approvedCategoryKey: 'business',
    approvedCategoryLabel: 'Business',
    storageVehicleId: 'sedan',
    seats: 4,
    aliases: ['sonata'],
  },
  {
    id: 'pk-kia-sportage',
    make: 'Kia',
    model: 'Sportage',
    origin: 'Pakistan-assembled',
    bodyStyle: 'suv',
    approvedCategoryKey: 'business',
    approvedCategoryLabel: 'Business',
    storageVehicleId: 'sedan',
    seats: 4,
    aliases: ['sportage', 'stonic', 'sorento'],
  },
  {
    id: 'pk-hyundai-tucson',
    make: 'Hyundai',
    model: 'Tucson',
    origin: 'Pakistan-assembled',
    bodyStyle: 'suv',
    approvedCategoryKey: 'business',
    approvedCategoryLabel: 'Business',
    storageVehicleId: 'sedan',
    seats: 4,
    aliases: ['tucson'],
  },
  {
    id: 'pk-mg-hs',
    make: 'MG',
    model: 'HS',
    origin: 'Pakistan-assembled',
    bodyStyle: 'suv',
    approvedCategoryKey: 'business',
    approvedCategoryLabel: 'Business',
    storageVehicleId: 'sedan',
    seats: 4,
    aliases: ['mg hs', 'mg zs', 'hs', 'phev'],
  },
  {
    id: 'pk-haval-h6',
    make: 'Haval',
    model: 'H6 / Jolion',
    origin: 'Pakistan-assembled',
    bodyStyle: 'suv',
    approvedCategoryKey: 'business',
    approvedCategoryLabel: 'Business',
    storageVehicleId: 'sedan',
    seats: 4,
    aliases: ['haval', 'h6', 'jolion'],
  },
  {
    id: 'pk-toyota-fortuner',
    make: 'Toyota',
    model: 'Fortuner',
    origin: 'Pakistan-assembled',
    bodyStyle: 'suv',
    approvedCategoryKey: 'business',
    approvedCategoryLabel: 'Business',
    storageVehicleId: 'sedan',
    seats: 6,
    aliases: ['fortuner', 'legender', 'sigma'],
  },
  {
    id: 'pk-changan-karvaan',
    make: 'Changan',
    model: 'Oshan X7 / Karvaan',
    origin: 'Pakistan-assembled',
    bodyStyle: 'mpv_van',
    approvedCategoryKey: 'business',
    approvedCategoryLabel: 'Business',
    storageVehicleId: 'sedan',
    seats: 7,
    aliases: ['oshan', 'x7', 'karvaan', 'apv', 'carnival'],
  },
  {
    id: 'jdm-honda-vezel',
    make: 'Honda',
    model: 'Vezel Hybrid',
    origin: 'JDM',
    bodyStyle: 'suv',
    approvedCategoryKey: 'business',
    approvedCategoryLabel: 'Business',
    storageVehicleId: 'sedan',
    seats: 4,
    aliases: ['vezel', 'hr-v', 'hrv'],
  },
  {
    id: 'jdm-toyota-chr',
    make: 'Toyota',
    model: 'C-HR / Corolla Cross',
    origin: 'JDM',
    bodyStyle: 'suv',
    approvedCategoryKey: 'business',
    approvedCategoryLabel: 'Business',
    storageVehicleId: 'sedan',
    seats: 4,
    aliases: ['chr', 'c-hr', 'corolla cross', 'prado', 'crown'],
  },
  {
    id: 'jdm-toyota-camry',
    make: 'Toyota',
    model: 'Camry / Crown Hybrid',
    origin: 'JDM',
    bodyStyle: 'premium_sedan',
    approvedCategoryKey: 'business',
    approvedCategoryLabel: 'Business',
    storageVehicleId: 'sedan',
    seats: 4,
    aliases: ['camry', 'crown', 'accord'],
  },

  // ================= AUTO RICKSHAW (Default: Sazgar / Pakistani Auto Rickshaw) =================
  {
    id: 'pk-sazgar-rickshaw',
    make: 'Sazgar',
    model: '4-Stroke Auto Rickshaw',
    origin: 'Pakistan-assembled',
    bodyStyle: 'rickshaw',
    approvedCategoryKey: 'auto',
    approvedCategoryLabel: 'Auto Rickshaw',
    storageVehicleId: 'auto',
    seats: 3,
    aliases: ['sazgar', 'auto rickshaw', 'rickshaw', 'cng rickshaw'],
    isDefaultForCategory: true,
  },
  {
    id: 'pk-qingqi-rickshaw',
    make: 'Qingqi',
    model: '100cc / 150cc Auto',
    origin: 'Pakistan-assembled',
    bodyStyle: 'rickshaw',
    approvedCategoryKey: 'auto',
    approvedCategoryLabel: 'Auto Rickshaw',
    storageVehicleId: 'auto',
    seats: 4,
    aliases: ['qingqi', 'chingchi', 'new asia', 'rozgar'],
  },
  {
    id: 'pk-united-auto-rickshaw',
    make: 'United / Road Prince',
    model: 'Auto Rickshaw 200cc',
    origin: 'Pakistan-assembled',
    bodyStyle: 'rickshaw',
    approvedCategoryKey: 'auto',
    approvedCategoryLabel: 'Auto Rickshaw',
    storageVehicleId: 'auto',
    seats: 3,
    aliases: ['united auto', 'road prince rickshaw', 'tezz raftaar'],
  },

  // ================= BIKE (Default: Honda CD 70) =================
  {
    id: 'pk-honda-cd70',
    make: 'Honda',
    model: 'CD 70',
    origin: 'Pakistan-assembled',
    bodyStyle: 'bike',
    approvedCategoryKey: 'bike',
    approvedCategoryLabel: 'Bike',
    storageVehicleId: 'moto',
    seats: 1,
    aliases: ['cd 70', 'cd70', '70cc', 'atlas honda'],
    isDefaultForCategory: true,
  },
  {
    id: 'pk-honda-cg125',
    make: 'Honda',
    model: 'CG 125 / Pridor',
    origin: 'Pakistan-assembled',
    bodyStyle: 'bike',
    approvedCategoryKey: 'bike',
    approvedCategoryLabel: 'Bike',
    storageVehicleId: 'moto',
    seats: 1,
    aliases: ['cg 125', 'cg125', '125', 'pridor', 'cb 125f'],
  },
  {
    id: 'pk-yamaha-ybr125',
    make: 'Yamaha',
    model: 'YBR 125 / YBR 125G',
    origin: 'Pakistan-assembled',
    bodyStyle: 'bike',
    approvedCategoryKey: 'bike',
    approvedCategoryLabel: 'Bike',
    storageVehicleId: 'moto',
    seats: 1,
    aliases: ['ybr', 'ybr 125', 'yb 125z'],
  },
  {
    id: 'pk-suzuki-gd110s',
    make: 'Suzuki',
    model: 'GD 110S / GS 150',
    origin: 'Pakistan-assembled',
    bodyStyle: 'bike',
    approvedCategoryKey: 'bike',
    approvedCategoryLabel: 'Bike',
    storageVehicleId: 'moto',
    seats: 1,
    aliases: ['gd 110', 'gd110s', 'gs 150'],
  },
  {
    id: 'pk-united-us70',
    make: 'United / Road Prince',
    model: 'US 70 / RP 70',
    origin: 'Pakistan-assembled',
    bodyStyle: 'bike',
    approvedCategoryKey: 'bike',
    approvedCategoryLabel: 'Bike',
    storageVehicleId: 'moto',
    seats: 1,
    aliases: ['united 70', 'us 70', 'road prince 70', 'unique 70', 'super power'],
  },

  // ================= FREIGHT / LOADER / INTERCITY =================
  {
    id: 'pk-suzuki-ravi',
    make: 'Suzuki',
    model: 'Ravi Pickup',
    origin: 'Pakistan-assembled',
    bodyStyle: 'pickup',
    approvedCategoryKey: 'freight',
    approvedCategoryLabel: 'Freight / Loader',
    storageVehicleId: 'freight',
    seats: 2,
    aliases: ['ravi', 'suzuki pickup'],
    isDefaultForCategory: true,
  },
  {
    id: 'pk-hyundai-shehzore',
    make: 'Hyundai',
    model: 'Shehzore H-100',
    origin: 'Pakistan-assembled',
    bodyStyle: 'pickup',
    approvedCategoryKey: 'freight',
    approvedCategoryLabel: 'Freight / Loader',
    storageVehicleId: 'freight',
    seats: 2,
    aliases: ['shehzore', 'h100', 'h-100', 'porter'],
  },
  {
    id: 'pk-toyota-hilux',
    make: 'Toyota',
    model: 'Hilux Revo',
    origin: 'Pakistan-assembled',
    bodyStyle: 'pickup',
    approvedCategoryKey: 'freight',
    approvedCategoryLabel: 'Freight / Loader',
    storageVehicleId: 'freight',
    seats: 4,
    aliases: ['hilux', 'revo', 'rocco', 'dalla'],
  },
  {
    id: 'pk-suzuki-bolan',
    make: 'Suzuki',
    model: 'Bolan / APV Van',
    origin: 'Pakistan-assembled',
    bodyStyle: 'mpv_van',
    approvedCategoryKey: 'intercity',
    approvedCategoryLabel: 'City to City',
    storageVehicleId: 'intercity',
    seats: 7,
    aliases: ['bolan', 'carry dabba', 'hiace', 'hiace grand cabin', 'apv'],
  },
  {
    id: 'pk-toyota-corolla-intercity',
    make: 'Toyota',
    model: 'Corolla / Yaris AC Intercity',
    origin: 'Pakistan-assembled',
    bodyStyle: 'sedan',
    approvedCategoryKey: 'intercity',
    approvedCategoryLabel: 'City to City',
    storageVehicleId: 'intercity',
    seats: 4,
    aliases: ['intercity sedan', 'motorway sedan'],
    isDefaultForCategory: true,
  },
];

function norm(value?: string | null): string {
  return (value ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function formatApprovedVehicleName(v: Pick<ApprovedVehicle, 'make' | 'model'>): string {
  const make = v.make.trim();
  const model = v.model.trim();
  if (!make) return model;
  if (!model) return make;
  if (model.toLowerCase().startsWith(make.toLowerCase())) return model;
  return `${make} ${model}`;
}

export function findApprovedVehicleById(id?: string | null): ApprovedVehicle | undefined {
  if (!id) return undefined;
  const clean = id.trim().toLowerCase();
  return APPROVED_PAKISTAN_VEHICLES.find((v) => v.id.toLowerCase() === clean);
}

export function getDefaultApprovedVehicleForCategory(
  categoryKey?: string | null,
  vehicleId?: VehicleId | string | null
): ApprovedVehicle | undefined {
  const cleanKey = norm(categoryKey);
  if (cleanKey === 'economy') return findApprovedVehicleById('pk-suzuki-alto');
  if (cleanKey === 'comfort') return findApprovedVehicleById('pk-toyota-corolla');
  if (cleanKey === 'business') return findApprovedVehicleById('pk-honda-civic');
  if (cleanKey === 'auto' || cleanKey.includes('rickshaw')) {
    return findApprovedVehicleById('pk-sazgar-rickshaw');
  }
  if (cleanKey === 'bike' || cleanKey === 'moto') return findApprovedVehicleById('pk-honda-cd70');
  if (cleanKey === 'freight' || cleanKey === 'courier') {
    return findApprovedVehicleById('pk-suzuki-ravi');
  }
  if (cleanKey === 'intercity') return findApprovedVehicleById('pk-toyota-corolla-intercity');

  switch (vehicleId) {
    case 'mini':
      return findApprovedVehicleById('pk-suzuki-alto');
    case 'sedan':
      return findApprovedVehicleById('pk-toyota-corolla');
    case 'auto':
      return findApprovedVehicleById('pk-sazgar-rickshaw');
    case 'moto':
      return findApprovedVehicleById('pk-honda-cd70');
    case 'freight':
      return findApprovedVehicleById('pk-suzuki-ravi');
    case 'intercity':
      return findApprovedVehicleById('pk-toyota-corolla-intercity');
    default:
      return undefined;
  }
}

export function findApprovedVehicleByMakeModel(
  make?: string | null,
  model?: string | null
): ApprovedVehicle | undefined {
  const m = norm(make);
  const md = norm(model);
  const combined = norm([make, model].filter(Boolean).join(' '));
  if (!combined) return undefined;

  // 1. Exact make + model match
  for (const v of APPROVED_PAKISTAN_VEHICLES) {
    const vMake = norm(v.make);
    const vModel = norm(v.model);
    if (m && md && vMake === m && vModel === md) return v;
    if (combined === norm(`${v.make} ${v.model}`)) return v;
  }

  // 2. Model / alias substring match (longest specific tokens first)
  for (const v of APPROVED_PAKISTAN_VEHICLES) {
    const vModel = norm(v.model);
    if (vModel && combined.includes(vModel)) {
      if (!m || norm(v.make).includes(m) || m.includes(norm(v.make))) return v;
    }
  }

  for (const v of APPROVED_PAKISTAN_VEHICLES) {
    if (v.aliases?.some((alias) => combined.includes(norm(alias)))) {
      return v;
    }
  }

  return undefined;
}

export function inferBodyStyleFromVehicle(params: {
  approvedVehicleId?: string | null;
  vehicleMake?: string | null;
  vehicleModel?: string | null;
  imageKey?: string | null;
  categoryKey?: string | null;
  vehicleId?: VehicleId | string | null;
  label?: string | null;
}): VehicleBodyStyle | null {
  const byId = findApprovedVehicleById(params.approvedVehicleId);
  if (byId) return byId.bodyStyle;

  const byText = findApprovedVehicleByMakeModel(
    params.vehicleMake,
    params.vehicleModel || params.label
  );
  if (byText) return byText.bodyStyle;

  const tokens = [
    norm(params.imageKey),
    norm([params.vehicleMake, params.vehicleModel].filter(Boolean).join(' ')),
    norm(params.label),
    norm(params.categoryKey),
  ].filter(Boolean);

  for (const t of tokens) {
    if (t === 'kei hatch' || t === 'kei_hatch' || t.includes('kei')) return 'kei_hatch';
    if (t === 'hatchback' || t === 'hatch' || t.includes('hatchback')) return 'hatchback';
    if (t === 'premium sedan' || t === 'premium_sedan' || t === 'executive sedan') {
      return 'premium_sedan';
    }
    if (t === 'suv' || t.includes('crossover') || t.includes('suv') || t.includes('4x4')) {
      return 'suv';
    }
    if (t === 'mpv_van' || t === 'mpv' || t === 'van' || t.includes('mpv') || t.includes('hiace')) {
      return 'mpv_van';
    }
    if (
      t === 'pickup' ||
      t.includes('pickup') ||
      t.includes('loader') ||
      t.includes('shehzore') ||
      t.includes('hilux') ||
      t.includes('ravi') ||
      t === 'freight'
    ) {
      return 'pickup';
    }
    if (
      t === 'rickshaw' ||
      t === 'auto' ||
      t.includes('rickshaw') ||
      t.includes('qingqi') ||
      t.includes('sazgar')
    ) {
      return 'rickshaw';
    }
    if (
      t === 'bike' ||
      t === 'moto' ||
      t.includes('bike') ||
      t.includes('moto') ||
      t.includes('cd 70') ||
      t.includes('cd70') ||
      t.includes('125')
    ) {
      return 'bike';
    }
    if (t === 'business' || t.includes('business') || t.includes('civic')) {
      return 'premium_sedan';
    }
    if (t === 'comfort' || t.includes('comfort') || t.includes('corolla') || t === 'sedan') {
      return 'sedan';
    }
    if (t === 'economy' || t === 'mini' || t.includes('economy') || t.includes('alto')) {
      return 'kei_hatch';
    }
  }

  switch (params.vehicleId) {
    case 'mini':
      return 'kei_hatch';
    case 'sedan':
      return norm(params.categoryKey) === 'business' ? 'premium_sedan' : 'sedan';
    case 'auto':
      return 'rickshaw';
    case 'moto':
      return 'bike';
    case 'freight':
      return 'pickup';
    case 'intercity':
      return 'sedan';
    default:
      return null;
  }
}

export function searchApprovedVehicles(
  queryText: string,
  options?: {
    origin?: VehicleOrigin | 'all';
    categoryKey?: RideCategoryKey | 'all';
  }
): ApprovedVehicle[] {
  const q = norm(queryText);
  return APPROVED_PAKISTAN_VEHICLES.filter((v) => {
    if (options?.origin && options.origin !== 'all' && v.origin !== options.origin) {
      return false;
    }
    if (
      options?.categoryKey &&
      options.categoryKey !== 'all' &&
      v.approvedCategoryKey !== options.categoryKey
    ) {
      return false;
    }
    if (!q) return true;
    const hay = [
      v.make,
      v.model,
      v.origin,
      v.approvedCategoryLabel,
      BODY_STYLE_LABELS[v.bodyStyle],
      ...(v.aliases ?? []),
    ]
      .map(norm)
      .join(' ');
    return q.split(' ').every((part) => hay.includes(part));
  });
}

export function getApprovedVehiclesForCategory(categoryKey: RideCategoryKey): ApprovedVehicle[] {
  if (categoryKey === 'courier') {
    return APPROVED_PAKISTAN_VEHICLES.filter(
      (v) => v.approvedCategoryKey === 'bike' || v.approvedCategoryKey === 'freight'
    );
  }
  return APPROVED_PAKISTAN_VEHICLES.filter((v) => v.approvedCategoryKey === categoryKey);
}
