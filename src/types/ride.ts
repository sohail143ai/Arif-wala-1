export type VehicleId = 'mini' | 'sedan' | 'auto' | 'moto' | 'freight' | 'intercity';

export type PaymentMethod = 'cash' | 'upi' | 'card' | 'wallet' | 'easypaisa' | 'jazzcash' | 'bank';

export type DriverPaymentMethod = 'easypaisa' | 'jazzcash' | 'cash' | 'bank';

export interface DriverPaymentAccounts {
  preferredMethod: DriverPaymentMethod;
  easypaisaNumber: string;
  easypaisaTitle: string;
  jazzcashNumber: string;
  jazzcashTitle: string;
  cashEnabled: boolean;
  bankName: string;
  bankAccountTitle: string;
  bankAccountOrIban: string;
}

export type UserRole = 'customer' | 'driver';

export type AppSection = 'ride' | 'intercity' | 'freight' | 'driver' | 'history' | 'admin';

export type CityId =
  | 'arifwala'
  | 'lahore'
  | 'karachi'
  | 'islamabad'
  | 'multan'
  | 'faisalabad'
  | 'peshawar'
  | 'quetta'
  | 'dubai'
  | 'riyadh'
  | 'istanbul'
  | 'london'
  | 'newyork'
  | 'delhi'
  | 'mumbai'
  | 'bengaluru';

export type BookingStage = 'draft' | 'bidding' | 'active' | 'completed';

export type ActiveTripStep = 'en_route' | 'arrived' | 'in_progress' | 'done';

export type MapTypeChoice = 'roadmap' | 'hybrid' | 'terrain';

export type LocationStatus =
  | 'idle'
  | 'checking'
  | 'gps_live'
  | 'ip_online'
  | 'blocked'
  | 'offline'
  | 'error';

export interface DeviceLocationInfo {
  lat: number;
  lng: number;
  source: 'gps' | 'ip';
  accuracyMeters?: number;
  speedKmh?: number | null;
  heading?: number | null;
  altitudeMeters?: number | null;
  city?: string;
  region?: string;
  country?: string;
  countryCode?: string;
  timestamp: number;
}

export interface GpsTrailPoint {
  lat: number;
  lng: number;
  timestamp: number;
}

export interface CityLocation {
  id: string;
  name: string;
  area: string;
  lat: number;
  lng: number;
  isHub?: boolean;
}

export interface WorldRegionPreset {
  id: string;
  label: string;
  group?: 'global' | 'pakistan' | 'world';
  center: { lat: number; lng: number };
  zoom: number;
  pickup?: CityLocation;
  drop?: CityLocation;
  cityId?: CityId;
}

export interface CityConfig {
  id: CityId;
  name: string;
  regionLabel: string;
  locations: CityLocation[];
  intercityDestinations: Array<{
    id: string;
    name: string;
    state: string;
    lat: number;
    lng: number;
    distanceKm: number;
    durationHrs: string;
    baseFare: number;
  }>;
}

export interface VehicleOption {
  id: VehicleId;
  name: string;
  subtitle: string;
  seats: string;
  capacityLabel: string;
  baseFare: number;
  perKmRate: number;
  minFare: number;
  etaBaseMin: number;
  speedKmh: number;
  category: 'city' | 'freight' | 'intercity';
}

export interface DriverProfile {
  id: string;
  name: string;
  avatarUrl: string;
  rating: number;
  trips: number;
  vehicleModel: string;
  plateNumber: string;
  vehicleColor: string;
  ac: boolean;
  verified: boolean;
  defaultVehicles: VehicleId[];
}

export interface DriverOffer {
  id: string;
  driver: DriverProfile;
  claimedFare: number;
  etaMin: number;
  distanceAwayKm: number;
  message?: string;
  status: 'pending' | 'countered' | 'accepted' | 'declined';
  userCounterFare?: number;
  timestamp: number;
}

export interface ChatMessage {
  id: string;
  sender: 'rider' | 'driver';
  text: string;
  time: string;
}

export interface ActiveRide {
  id: string;
  vehicleId: VehicleId;
  pickup: CityLocation;
  drop: CityLocation;
  intercityTarget?: string;
  isRoundTrip?: boolean;
  travelDate?: string;
  cargoType?: string;
  cargoWeightKg?: number;
  helpersCount?: number;
  passengers: number;
  distanceKm: number;
  durationMin: number;
  offeredFare: number;
  agreedFare: number;
  paymentMethod: PaymentMethod;
  note: string;
  driver: DriverProfile;
  otp: string;
  step: ActiveTripStep;
  driverProgress: number; // 0..1 animation progress
  startedAt: number;
  messages: ChatMessage[];
}

export interface CompletedRide {
  id: string;
  vehicleId: VehicleId;
  cityId: CityId;
  pickupName: string;
  dropName: string;
  pickupId: string;
  dropId: string;
  pickupLat?: number;
  pickupLng?: number;
  dropLat?: number;
  dropLng?: number;
  distanceKm: number;
  agreedFare: number;
  offeredFare: number;
  paymentMethod: PaymentMethod;
  driverName: string;
  driverAvatar: string;
  vehicleModel: string;
  completedAt: number;
  rating?: number;
  status: 'completed' | 'cancelled';
  note?: string;
}

export interface DriverRequestItem {
  id: string;
  riderName: string;
  riderRating: number;
  riderTrips: number;
  vehicleId: VehicleId;
  pickupName: string;
  dropName: string;
  pickupLat?: number;
  pickupLng?: number;
  dropLat?: number;
  dropLng?: number;
  distanceKm: number;
  pickupAwayKm: number;
  offeredFare: number;
  recommendedFare: number;
  paymentMethod: PaymentMethod;
  note?: string;
  cargoLabel?: string;
  status: 'open' | 'bid_sent' | 'accepted' | 'declined';
  tripPhase?: 'to_pickup' | 'arrived_pickup' | 'to_drop' | 'completed';
  myBidFare?: number;
  commissionDeducted?: number;
  taxDeducted?: number;
  netDriverEarning?: number; riderPhone?: string; riderPhotoUrl?: string; pickupAddress?: string; dropAddress?: string; acceptedAt?: number; startedAt?: number; completedAt?: number;
  createdAt: number;
}

export interface SavedPlace {
  id: string;
  label: string;
  locationId: string;
  cityId: CityId;
  locationName: string;
  area: string;
  lat?: number;
  lng?: number;
}

export interface WalletTransaction {
  id: string;
  title: string;
  date: string;
  amount: number; // positive = credit, negative = debit
  type: 'topup' | 'ride' | 'driver_earning';
}

export type DriverDocumentKey =
  | 'cnicFront'
  | 'cnicBack'
  | 'licenseFront'
  | 'licenseBack'
  | 'vehiclePhotoFront'
  | 'vehiclePhotoSide'
  | 'vehicleDocument'
  | 'liveSelfie';

export interface DriverRegistrationData {
  fullName: string;
  phone: string;
  city: string;
  vehicleType: VehicleId;
  vehicleModel: string;
  plateNumber: string;
  cnicNumber: string;
  licenseNumber: string;
  documents: Partial<Record<DriverDocumentKey, string>>;
  registrationStatus: 'draft' | 'submitted' | 'verified';
  submittedAt?: number;
  paymentAccounts?: DriverPaymentAccounts;
  intercityCities?: string[];
}

export type CustomerVerificationStatus =
  | 'unregistered'
  | 'pending_approval'
  | 'otp_sent'
  | 'verified';

export interface CustomerProfile {
  fullName: string;
  phone: string;
  email: string;
  cnicNumber: string;
  photoDataUrl?: string;
  cnicFrontDataUrl?: string;
  cnicBackDataUrl?: string;
  status: CustomerVerificationStatus;
  otpCode?: string;
  otpExpiresAt?: number;
  adminApprovedAt?: number;
  verifiedAt?: number;
  rating?: number;
  tripsCount?: number;
}

export interface AdminFareRate {
  vehicleId: VehicleId;
  name: string;
  baseFare: number;
  perKmRate: number;
  minFare: number;
}

export interface AdminSettings {
  commissionPct: number;
  praTaxPct: number;
  whtTaxPct: number;
  fedTaxPct: number;
  payoutCutoff: string;
  taxFilingDay: number;
  adminPhone: string;
  adminEmail: string;
  webhookEndpoint: string;
  fareRates: AdminFareRate[];
  autoDeductCommission?: boolean;
}

export interface CompanyLedgerEntry {
  id: string;
  title: string;
  driverName: string;
  grossFare: number;
  commissionPct: number;
  commissionAmount: number;
  source: 'city_ride' | 'intercity' | 'radar';
  date: string;
  timestamp: number;
}

export interface GovTaxLedgerEntry {
  id: string;
  title: string;
  driverName: string;
  grossFare: number;
  praTaxPct: number;
  praTaxAmount: number;
  whtTaxPct: number;
  whtTaxAmount: number;
  fedTaxPct: number;
  fedTaxAmount: number;
  totalTaxAmount: number;
  source: 'city_ride' | 'intercity' | 'radar';
  date: string;
  timestamp: number;
}

export interface DriverSettlementReceipt {
  rideId: string;
  riderName: string;
  pickupName: string;
  dropName: string;
  distanceKm: number;
  paymentMethod: PaymentMethod;
  grossFare: number;
  companyCommissionPct: number;
  companyCommission: number;
  praTaxPct: number;
  praTaxAmount: number;
  whtTaxPct: number;
  whtTaxAmount: number;
  fedTaxPct: number;
  fedTaxAmount: number;
  totalGovtTax: number;
  driverNetEarning: number;
  companyKhataTotal: number;
  govTaxKhataTotal: number;
  completedAt: number;
}

export type ServerConnectionStatus = 'connecting' | 'connected' | 'offline';

export interface FareRuleItem {
  id: string;
  vehicleId: VehicleId;
  name: string;
  baseFare: number;
  perKmRate: number;
  minFare: number;
  active: boolean;
  updatedAtMs: number;
}

export interface RideTypeItem {
  id: VehicleId;
  name: string;
  subtitle: string;
  seats: string;
  category: 'city' | 'freight' | 'intercity';
  baseFare: number;
  perKmRate: number;
  minFare: number;
  active: boolean;
  updatedAtMs: number;
}

export interface CampaignItem {
  id: string;
  title: string;
  subtitle: string;
  code: string;
  discountPct: number;
  active: boolean;
  updatedAtMs: number;
}

export interface PaymentMethodItem {
  id: string;
  label: string;
  hint: string;
  enabled: boolean;
  sortOrder: number;
  updatedAtMs: number;
}

