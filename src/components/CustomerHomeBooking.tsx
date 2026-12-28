import { ReactNode, useState } from 'react';
import {
  ArrowRight,
  ArrowUpDown,
  Bike,
  Car,
  Check,
  ChevronRight,
  LocateFixed,
  MapPin,
  Minus,
  Navigation,
  Plus,
  Search,
  SlidersHorizontal,
  Sparkles,
  Truck,
  Users,
  X,
} from 'lucide-react';
import {
  AppSection,
  CampaignItem,
  CityConfig,
  CityLocation,
  PaymentMethod,
  PaymentMethodItem,
  RideTypeItem,
  SavedPlace,
  VehicleId,
  VehicleOption,
} from '../types/ride';
import { PlaceSearchInput } from './PlaceSearchInput';
import { formatINR } from '../utils/fare';
import { CARGO_TYPES } from '../data/mockData';
import { CustomerRideTier } from './CustomerSideDrawer';

interface CustomerHomeBookingProps {
  activeSection: AppSection;
  onSelectSection: (section: AppSection) => void;
  city: CityConfig;
  pickup: CityLocation;
  drop: CityLocation;
  effectiveDrop: CityLocation;
  onSetPickup: (loc: CityLocation) => void;
  onSetDrop: (loc: CityLocation) => void;
  onSetSelectionTarget: (target: 'pickup' | 'drop') => void;
  onSwapLocations: () => void;
  onSyncPickupToDevice: () => void;
  hasLiveDeviceLocation: boolean;
  onStartLiveGps: () => void;
  onOpenCitiesModal: (mode: 'city' | 'drop') => void;
  onSetCustomIntercityDrop: (loc: CityLocation | null) => void;
  selectedIntercity: {
    id: string;
    name: string;
    state: string;
    lat: number;
    lng: number;
    distanceKm: number;
    durationHrs: string;
    baseFare: number;
  };
  vehicleOptions: VehicleOption[];
  rideTypes: RideTypeItem[];
  effectiveVehicleId: VehicleId;
  onSelectVehicleId: (id: VehicleId) => void;
  offeredFare: number;
  onChangeOfferedFare: (val: number) => void;
  fareStep: number;
  distanceKm: number;
  durationMin: number;
  paymentMethod: PaymentMethod;
  onChangePaymentMethod: (method: PaymentMethod) => void;
  paymentMethods: PaymentMethodItem[];
  campaigns: CampaignItem[];
  savedPlaces: SavedPlace[];
  onUseSavedPlace: (place: SavedPlace, as: 'pickup' | 'drop') => void;
  rideTier: CustomerRideTier;
  isRoundTrip: boolean;
  onChangeRoundTrip: (val: boolean) => void;
  travelDate: string;
  onChangeTravelDate: (val: string) => void;
  passengers: number;
  onChangePassengers: (val: number) => void;
  cargoType: string;
  onChangeCargoType: (val: string) => void;
  cargoWeightKg: number;
  onChangeCargoWeightKg: (val: number) => void;
  helpersCount: number;
  onChangeHelpersCount: (val: number) => void;
  rideNote: string;
  onChangeRideNote: (val: string) => void;
  onStartBidding: () => void;
  onNotify: (msg: string) => void;
}

function getVehicleIcon(id: VehicleId, className = 'h-4 w-4') {
  switch (id) {
    case 'moto':
      return <Bike className={className} />;
    case 'freight':
      return <Truck className={className} />;
    case 'auto':
      return <Navigation className={className} />;
    default:
      return <Car className={className} />;
  }
}

function CityRideVectorSvg() {
  return (
    <svg viewBox="0 0 120 90" className="h-24 w-full max-w-[130px]" aria-hidden="true">
      <rect x="8" y="20" width="22" height="46" rx="3" fill="#2A2E2A" />
      <rect x="34" y="10" width="26" height="56" rx="3" fill="#242824" />
      <rect x="64" y="26" width="22" height="40" rx="3" fill="#2A2E2A" />
      <rect x="4" y="65" width="112" height="4" rx="2" fill="#323732" />
      <path
        d="M22 60h74c3.5 0 6-2.5 6-6v-6c0-2.8-1.9-5.2-4.6-5.8l-13.4-2.8-10-12.4c-1.8-2.2-4.5-3.5-7.4-3.5H45c-3.1 0-6 1.5-7.8 4L28 40l-8.5 2.4C16.8 43.2 15 45.6 15 48.5V54c0 3.3 2.7 6 7 6Z"
        fill="#E2E8F0"
      />
      <path
        d="M44 28h19.5c1.8 0 3.4.8 4.5 2.2l6.8 8.8H35.5l6-8.4c.6-1.6 1.5-2.6 2.5-2.6Z"
        fill="#0F172A"
      />
      <circle cx="35" cy="60" r="8.5" fill="#0F172A" stroke="#B6FF1A" strokeWidth="3" />
      <circle cx="83" cy="60" r="8.5" fill="#0F172A" stroke="#B6FF1A" strokeWidth="3" />
      <rect x="94" y="47" width="7" height="3.5" rx="1.5" fill="#B6FF1A" />
    </svg>
  );
}

function MotoAutoVectorSvg() {
  return (
    <svg viewBox="0 0 110 56" className="h-12 w-24" aria-hidden="true">
      <path
        d="M12 42V22c0-4 3-7 7-7h22c4 0 7 3 8 7l3 10v10H12Z"
        fill="#B6FF1A"
      />
      <rect x="17" y="19" width="12" height="10" rx="2" fill="#161816" />
      <circle cx="19" cy="44" r="5.5" fill="#0F172A" stroke="#fff" strokeWidth="2" />
      <circle cx="44" cy="44" r="5.5" fill="#0F172A" stroke="#fff" strokeWidth="2" />
      <path d="M64 42l8-13h14l8 13" stroke="#E2E8F0" strokeWidth="3.5" strokeLinecap="round" fill="none" />
      <path d="M72 29l-4-7h-6" stroke="#B6FF1A" strokeWidth="3" strokeLinecap="round" fill="none" />
      <circle cx="64" cy="44" r="6" fill="#0F172A" stroke="#B6FF1A" strokeWidth="2.5" />
      <circle cx="94" cy="44" r="6" fill="#0F172A" stroke="#B6FF1A" strokeWidth="2.5" />
    </svg>
  );
}

function CityToCityVectorSvg() {
  return (
    <svg viewBox="0 0 110 56" className="h-12 w-24" aria-hidden="true">
      <rect x="14" y="6" width="3" height="38" rx="1.5" fill="#475569" />
      <path d="M17 10h22l5 4.5-5 4.5H17V10Z" fill="#B6FF1A" />
      <path d="M14 21H2l-4 4 4 4h12v-8Z" fill="#22C55E" />
      <path
        d="M32 45h48c2.8 0 5-2 5-4.5v-4.2c0-2-1.4-3.7-3.4-4.2l-9-2-6.5-8.1c-1.3-1.6-3.2-2.5-5.3-2.5H45c-2.2 0-4.2 1-5.5 2.8L34 30l-5 1.8c-1.8.6-3 2.3-3 4.2v4.5c0 2.5 2.2 4.5 6 4.5Z"
        fill="#F8FAFC"
      />
      <circle cx="42" cy="45" r="5.5" fill="#0F172A" stroke="#B6FF1A" strokeWidth="2.2" />
      <circle cx="71" cy="45" r="5.5" fill="#0F172A" stroke="#B6FF1A" strokeWidth="2.2" />
      <rect x="87" y="23" width="16" height="23" rx="3.5" fill="#FACC15" />
      <rect x="91" y="18" width="8" height="5" rx="1.5" fill="none" stroke="#FACC15" strokeWidth="2" />
    </svg>
  );
}

function CourierVectorSvg() {
  return (
    <svg viewBox="0 0 96 52" className="h-11 w-20" aria-hidden="true">
      <rect x="14" y="22" width="24" height="22" rx="3" fill="#D6B48C" />
      <path d="M23 22v8h6v-8" fill="#B68D5E" />
      <rect x="40" y="12" width="38" height="32" rx="4" fill="#B6FF1A" />
      <rect x="44" y="18" width="30" height="20" rx="2" fill="#161816" fillOpacity="0.16" />
      <path d="M48 28h22" stroke="#161816" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}

function FreightVectorSvg() {
  return (
    <svg viewBox="0 0 110 54" className="h-11 w-24" aria-hidden="true">
      <rect x="42" y="11" width="54" height="26" rx="3.5" fill="#B6FF1A" />
      <path
        d="M14 39h28V18H26c-2.5 0-4.8 1.3-6 3.5L13 32.5c-.6 1-1 2.2-1 3.4V37c0 1.1.9 2 2 2Z"
        fill="#E2E8F0"
      />
      <path d="M21 22h15v9H17l4-9Z" fill="#0F172A" />
      <rect x="40" y="37" width="58" height="4" rx="2" fill="#475569" />
      <circle cx="26" cy="42" r="6" fill="#0F172A" stroke="#fff" strokeWidth="2.2" />
      <circle cx="78" cy="42" r="6" fill="#0F172A" stroke="#fff" strokeWidth="2.2" />
    </svg>
  );
}

function BikeVectorSvg() { return (<svg viewBox="0 0 120 64" className="h-12 w-20" fill="none" stroke="#34d399" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" aria-label="Bike"><circle cx="26" cy="48" r="12" fill="#111"/><circle cx="94" cy="48" r="12" fill="#111"/><path d="M26 48 L42 34 Q54 24 68 28 L84 40 M42 34 L52 48 H72 L84 40 M68 28 L78 14 H92 M78 14 L94 48 M30 30 H46 L52 38 M52 38 H68" fill="#064e3b"/></svg>); } function AutoRickshawVectorSvg() { return (<svg viewBox="0 0 120 64" className="h-12 w-20" fill="none" stroke="#34d399" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" aria-label="Auto Rickshaw"><path d="M18 50 L24 26 Q30 10 54 9 H72 Q92 11 94 30 L96 50 H84 L80 34 H44 L38 50 Z" fill="#064e3b"/><path d="M80 34 L96 42 L98 50 M44 34 L30 42 M54 9 V34"/><circle cx="90" cy="40" r="4" fill="#fbbf24"/><circle cx="30" cy="52" r="8" fill="#111"/><circle cx="92" cy="52" r="8" fill="#111"/><circle cx="61" cy="54" r="6" fill="#111"/></svg>); } export function CustomerHomeBooking({
  activeSection,
  onSelectSection,
  city,
  pickup,
  drop,
  effectiveDrop,
  onSetPickup,
  onSetDrop,
  onSetSelectionTarget,
  onSwapLocations,
  onSyncPickupToDevice,
  hasLiveDeviceLocation,
  onStartLiveGps,
  onOpenCitiesModal,
  onSetCustomIntercityDrop,
  selectedIntercity,
  vehicleOptions,
  rideTypes,
  effectiveVehicleId,
  onSelectVehicleId,
  offeredFare,
  onChangeOfferedFare,
  fareStep,
  distanceKm,
  durationMin,
  paymentMethod,
  onChangePaymentMethod,
  paymentMethods,
  campaigns,
  savedPlaces,
  onUseSavedPlace,
  rideTier,
  isRoundTrip,
  onChangeRoundTrip,
  travelDate,
  onChangeTravelDate,
  passengers,
  onChangePassengers,
  cargoType,
  onChangeCargoType,
  cargoWeightKg,
  onChangeCargoWeightKg,
  helpersCount,
  onChangeHelpersCount,
  rideNote,
  onChangeRideNote,
  onStartBidding,
  onNotify,
}: CustomerHomeBookingProps) {
  const [composerOpen, setComposerOpen] = useState(
    activeSection === 'intercity' || activeSection === 'freight'
  );
  const [showBookingOptions, setShowBookingOptions] = useState(false); const [servicePage, setServicePage] = useState<string | null>(null);

  const hasOrigin = Boolean(pickup.name.trim() && (pickup.lat !== 0 || pickup.lng !== 0));
  const hasDest = Boolean(effectiveDrop.name.trim() && (effectiveDrop.lat !== 0 || effectiveDrop.lng !== 0));

  const cityVehicles = vehicleOptions.filter((v) => v.category === 'city');
  const activeCampaigns = campaigns.filter((c) => c.active);
  const enabledPayments = paymentMethods.filter((m) => m.enabled);

  const openCategoryComposer = (targetSection: AppSection, targetVehicle: VehicleId) => {
    onSelectSection(targetSection);
    onSelectVehicleId(targetVehicle); setServicePage(targetSection === 'intercity' ? 'City to City' : targetSection === 'freight' ? ((targetVehicle as string) === 'courier' ? 'Couriers' : 'Freight') : targetVehicle === 'auto' ? 'Auto Rickshaw' : targetVehicle === 'moto' ? 'Bike' : 'City Rides');
    setComposerOpen(true);
  };

  return (
    <div className="rounded-t-3xl lg:rounded-3xl bg-[#161816] text-white border border-neutral-800/90 shadow-2xl overflow-hidden">
      {/* Drag Handle */}
      <div className="flex justify-center pt-2.5 pb-2">
        <span className="h-1 w-10 rounded-full bg-neutral-600/80" aria-hidden="true" />
      </div>

      <div className="px-3.5 pb-4 space-y-3.5">
        {servicePage && (<div className="mx-3.5 mt-3 rounded-3xl bg-emerald-600 p-4 text-white"><button type="button" onClick={() => setServicePage(null)} className="inline-flex min-h-[52px] items-center gap-2 rounded-full bg-white px-6 py-3 text-lg font-black text-emerald-800 shadow-lg active:scale-95">← Back · All services</button><h2 className="mt-2 text-3xl font-black leading-tight">{servicePage}</h2><p className="mt-1 text-sm font-semibold text-emerald-50">{servicePage === 'City Rides' ? 'Sheher ke andar car ride book karein — pickup, drop aur apna fare yahan set karein.' : servicePage === 'Auto Rickshaw' ? 'Auto Rickshaw book karein — sheher ke andar sasti sawari, pickup, drop aur fare yahan set karein.' : servicePage === 'Bike' ? 'Bike ride book karein — tez aur sasti sheher ki sawari, pickup, drop aur fare yahan set karein.' : servicePage === 'City to City' ? 'Ek sheher se doosre sheher ka safar book karein — route, date aur fare yahan set karein.' : servicePage === 'Couriers' ? 'Parcel aur documents bhejein — courier pickup aur drop ki detail yahan dein.' : 'Bhaari samaan aur cargo bhejein — freight booking ki detail yahan dein.'}</p></div>)} {!servicePage && (<> {/* 2-Column 5-Card Bento Grid */}
        <div className="grid grid-cols-2 gap-2.5">
          {/* Left tall card spanning 2 rows: City Rides */}
          <button
            type="button"
            onClick={() => openCategoryComposer('ride', 'mini')}
            className={`row-span-2 flex flex-col justify-between rounded-2xl border p-3 text-left transition-all cursor-pointer active:scale-[0.98] ${
              activeSection === 'ride' && (effectiveVehicleId === 'mini' || effectiveVehicleId === 'sedan')
                ? 'border-[#B6FF1A] bg-[#21261E] ring-1 ring-[#B6FF1A]/40'
                : 'border-neutral-800 bg-[#212421] hover:border-neutral-600'
            }`}
          >
            <div className="flex items-start justify-between gap-2 w-full">
              <div>
                <div className="font-display text-sm font-extrabold text-white leading-tight">
                  City Rides
                </div>
                <div className="mt-0.5 text-[10px] font-medium text-neutral-400">
                  Name your fare
                </div>
              </div>
              <span className="rounded-md bg-[#B6FF1A] px-1.5 py-0.5 text-[9px] font-extrabold uppercase text-slate-950">
                LIVE
              </span>
            </div>

            <div className="mt-2 flex flex-1 items-end justify-center pt-2">
              <CityRideVectorSvg />
            </div>
          </button>

          {/* Top-right: Auto Rickshaw */}
          <button
            type="button"
            onClick={() => openCategoryComposer('ride', 'auto')}
            className={`flex flex-col justify-between rounded-2xl border p-3 text-left transition-all cursor-pointer active:scale-[0.98] ${
              activeSection === 'ride' && (effectiveVehicleId === 'moto' || effectiveVehicleId === 'auto')
                ? 'border-[#B6FF1A] bg-[#21261E] ring-1 ring-[#B6FF1A]/40'
                : 'border-neutral-800 bg-[#212421] hover:border-neutral-600'
            }`}
          >
            <div className="font-display text-xs font-extrabold text-white">
              Auto Rickshaw
            </div>
            <div className="mt-1 flex items-end justify-end">
              <AutoRickshawVectorSvg />
            </div>
          </button>

          {/* Bike */} <button type="button" onClick={() => openCategoryComposer('ride', 'moto')} className="flex flex-col justify-between rounded-2xl border border-neutral-800 bg-[#212421] p-3 text-left cursor-pointer hover:border-neutral-600"><div className="font-display text-xs font-extrabold text-white">Bike</div><div className="mt-0.5 text-[10px] font-semibold text-neutral-400">Tez bike ride</div><div className="mt-1 flex items-end justify-end"><BikeVectorSvg /></div></button> {/* Middle-right: City to City */}
          <button
            type="button"
            onClick={() => openCategoryComposer('intercity', 'intercity')}
            className={`flex flex-col justify-between rounded-2xl border p-3 text-left transition-all cursor-pointer active:scale-[0.98] ${
              activeSection === 'intercity'
                ? 'border-[#B6FF1A] bg-[#21261E] ring-1 ring-[#B6FF1A]/40'
                : 'border-neutral-800 bg-[#212421] hover:border-neutral-600'
            }`}
          >
            <div className="font-display text-xs font-extrabold text-white">
              City to City
            </div>
            <div className="mt-1 flex items-end justify-end">
              <CityToCityVectorSvg />
            </div>
          </button>

          {/* Bottom-left: Couriers */}
          <button
            type="button"
            onClick={() => openCategoryComposer('freight', 'courier' as any)}
            className={`flex flex-col justify-between rounded-2xl border p-3 text-left transition-all cursor-pointer active:scale-[0.98] ${
              activeSection === 'freight'
                ? 'border-[#B6FF1A] bg-[#21261E] ring-1 ring-[#B6FF1A]/40'
                : 'border-neutral-800 bg-[#212421] hover:border-neutral-600'
            }`}
          >
            <div className="font-display text-xs font-extrabold text-white">
              Couriers
            </div>
            <div className="mt-1 flex items-end justify-end">
              <CourierVectorSvg />
            </div>
          </button>

          {/* Bottom-right: Freight */}
          <button
            type="button"
            onClick={() => openCategoryComposer('freight', 'freight')}
            className={`flex flex-col justify-between rounded-2xl border p-3 text-left transition-all cursor-pointer active:scale-[0.98] ${
              activeSection === 'freight'
                ? 'border-[#B6FF1A] bg-[#21261E] ring-1 ring-[#B6FF1A]/40'
                : 'border-neutral-800 bg-[#212421] hover:border-neutral-600'
            }`}
          >
            <div className="font-display text-xs font-extrabold text-white">
              Freight
            </div>
            <div className="mt-1 flex items-end justify-end">
              <FreightVectorSvg />
            </div>
          </button>
        </div>

        </>)} {/* Search Trigger Bar: "Where to & for how much?" */}
        <button
          type="button"
          onClick={() => setComposerOpen((prev) => !prev)}
          aria-expanded={composerOpen}
          className="flex min-h-[54px] w-full items-center justify-between gap-3 rounded-2xl border border-neutral-700/80 bg-[#222522] px-4 py-3 text-left transition-colors hover:border-[#B6FF1A]/70 hover:bg-[#272B27] cursor-pointer"
        >
          <div className="flex min-w-0 items-center gap-3">
            <Search className="h-5 w-5 shrink-0 text-white" strokeWidth={2.2} />
            <span className="truncate font-display text-sm font-bold text-white">
              {hasDest ? `${effectiveDrop.name} · ${formatINR(offeredFare)}` : 'Where to & for how much?'}
            </span>
          </div>
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#B6FF1A] text-slate-950">
            {composerOpen ? <X className="h-4 w-4" /> : <ArrowRight className="h-4 w-4" />}
          </span>
        </button>

        {/* Expandable Interactive Booking & Fare Offer Composer */}
        {composerOpen && (
          <div className="space-y-3 rounded-2xl border border-neutral-800 bg-white p-3.5 text-slate-900 shadow-lg">
            <div className="flex items-center justify-between">
              <span className="font-display text-xs font-extrabold uppercase tracking-wider text-slate-700">
                {activeSection === 'freight'
                  ? 'Courier & Freight Loader'
                  : activeSection === 'intercity'
                  ? 'City to City Route'
                  : 'Set Route & Your Fare Offer'}
              </span>
              <span className="text-[11px] font-semibold text-emerald-700">
                {rideTypes.length > 0 ? `${rideTypes.length} live classes` : 'Live Arifwala Rates'}
              </span>
            </div>

            {/* Pickup & Drop Inputs */}
            <div className="flex items-stretch gap-2.5">
              <div className="flex flex-col items-center py-4">
                <span className="h-2.5 w-2.5 rounded-full bg-[#A7F432] ring-2 ring-slate-900" />
                <span className="my-1 w-px flex-1 bg-slate-300" />
                <span className="h-2.5 w-2.5 rounded-sm bg-slate-900" />
              </div>

              <div className="flex-1 space-y-2">
                <PlaceSearchInput
                  id="pickup-search"
                  label="Pickup location"
                  value={pickup}
                  placeholder="Search pickup or tap Use Live GPS…"
                  quickLocations={city.locations}
                  onFocusField={() => onSetSelectionTarget('pickup')}
                  onSelect={(loc) => {
                    onSetPickup(loc);
                    onSetSelectionTarget('drop');
                  }}
                  onClear={() => onSetPickup({ id: '', name: '', area: '', lat: 0, lng: 0 })}
                  rightAction={
                    <button
                      type="button"
                      onClick={() => {
                        if (hasLiveDeviceLocation) {
                          onSyncPickupToDevice();
                        } else {
                          onStartLiveGps();
                          onNotify('Detecting device live GPS location…');
                        }
                      }}
                      className="inline-flex items-center gap-1 rounded-md bg-blue-50 px-1.5 py-0.5 text-[10px] font-bold text-blue-700 transition-colors hover:bg-blue-600 hover:text-white cursor-pointer"
                    >
                      <LocateFixed className="h-3 w-3" />
                      <span>Use Live GPS</span>
                    </button>
                  }
                />

                {activeSection !== 'intercity' ? (
                  <PlaceSearchInput
                    id="drop-search"
                    label="Drop-off destination"
                    value={drop}
                    placeholder="Search drop-off or tap map…"
                    quickLocations={city.locations}
                    onFocusField={() => onSetSelectionTarget('drop')}
                    onSelect={(loc) => onSetDrop(loc)}
                    onClear={() => onSetDrop({ id: '', name: '', area: '', lat: 0, lng: 0 })}
                  />
                ) : (
                  <div className="space-y-1.5">
                    <PlaceSearchInput
                      id="intercity-dest-search"
                      label="Destination city"
                      value={effectiveDrop}
                      placeholder="Lahore, Islamabad, Multan, Sahiwal…"
                      quickLocations={city.intercityDestinations.map((d) => ({
                        id: d.id,
                        name: d.name,
                        area: `${d.state} · ${d.distanceKm} km`,
                        lat: d.lat,
                        lng: d.lng,
                      }))}
                      onFocusField={() => onSetSelectionTarget('drop')}
                      onSelect={(loc) => onSetCustomIntercityDrop(loc)}
                    />
                    <button
                      type="button"
                      onClick={() => onOpenCitiesModal('drop')}
                      className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-[11px] font-bold text-slate-700 hover:border-[#01411C] hover:text-[#01411C] cursor-pointer"
                    >
                      <MapPin className="h-3.5 w-3.5 text-[#01411C]" />
                      <span>Browse all Punjab cities &amp; towns</span>
                    </button>
                  </div>
                )}
              </div>

              {activeSection !== 'intercity' && (
                <div className="flex items-center">
                  <button
                    type="button"
                    onClick={onSwapLocations}
                    aria-label="Swap pickup and drop-off"
                    className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 cursor-pointer"
                  >
                    <ArrowUpDown className="h-4 w-4" />
                  </button>
                </div>
              )}
            </div>

            <div className="flex items-center justify-between border-t border-slate-100 pt-2 text-[11px] text-slate-500">
              <span className="font-mono tabular-nums">
                {activeSection === 'intercity'
                  ? `${distanceKm} km · ${selectedIntercity.durationHrs}`
                  : hasOrigin && hasDest
                  ? `${distanceKm} km · ${durationMin} min`
                  : 'Select pickup & drop-off'}
              </span>
              <span className="font-semibold text-slate-700">Live Firestore Tariff</span>
            </div>

            {/* City Vehicle Selector */}
            {activeSection === 'ride' && (
              <div className="grid grid-cols-2 gap-1.5">
                {cityVehicles.map((v) => {
                  const active = effectiveVehicleId === v.id;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => onSelectVehicleId(v.id)}
                      className={`flex items-center justify-between rounded-xl border px-2.5 py-2 text-left transition-colors cursor-pointer ${
                        active
                          ? 'border-slate-900 bg-slate-900 text-white'
                          : 'border-slate-200 bg-slate-50 text-slate-800 hover:border-slate-400'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
                            active ? 'bg-[#A7F432] text-slate-950' : 'bg-white text-slate-700'
                          }`}
                        >
                          {getVehicleIcon(v.id, 'h-3.5 w-3.5')}
                        </span>
                        <div className="min-w-0">
                          <div className="truncate text-xs font-bold">{v.name}</div>
                          <div
                            className={`text-[10px] ${
                              active ? 'text-slate-300' : 'text-slate-500'
                            }`}
                          >
                            {v.seats}
                          </div>
                        </div>
                      </div>
                      <span
                        className={`font-mono text-[10px] font-bold ${
                          active ? 'text-[#A7F432]' : 'text-slate-600'
                        }`}
                      >
                        Rs.{v.minFare}+
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Fare Stepper */}
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <div className="flex items-center justify-between">
                <span className="font-display text-xs font-bold text-slate-900">
                  Offer your fare
                </span>
                <span className="text-[10px] font-semibold text-slate-500">
                  Apna Kiraya Khud Tay Karein
                </span>
              </div>
              <div className="mt-2 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onChangeOfferedFare(Math.max(50, offeredFare - fareStep))}
                  aria-label="Decrease fare offer"
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-900 hover:bg-slate-100 cursor-pointer"
                >
                  <Minus className="h-4 w-4" />
                </button>
                <div className="flex h-11 flex-1 items-center justify-center rounded-xl border-2 border-slate-900 bg-white px-2">
                  <span className="mr-1 font-mono text-sm font-bold text-slate-400">Rs.</span>
                  <input
                    type="number"
                    min={50}
                    step={10}
                    value={offeredFare}
                    onChange={(e) => onChangeOfferedFare(Math.max(50, Number(e.target.value) || 0))}
                    className="w-24 bg-transparent text-center font-mono text-xl font-bold tabular-nums text-slate-900 outline-none"
                    aria-label="Your offered fare in Pakistani Rupees"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => onChangeOfferedFare(offeredFare + fareStep)}
                  aria-label="Increase fare offer"
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-900 hover:bg-slate-100 cursor-pointer"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Payment & Options Bar */}
            <div className="flex flex-wrap items-center gap-1.5">
              {(enabledPayments.length > 0
                ? enabledPayments
                : [
                    { id: 'cash', label: 'Cash' },
                    { id: 'easypaisa', label: 'EasyPaisa' },
                    { id: 'jazzcash', label: 'JazzCash' },
                    { id: 'bank', label: 'Bank' },
                  ]
              ).map((pm) => {
                const selected = paymentMethod === pm.id;
                return (
                  <button
                    key={pm.id}
                    type="button"
                    onClick={() => onChangePaymentMethod(pm.id as PaymentMethod)}
                    className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold transition-colors cursor-pointer ${
                      selected
                        ? 'border-slate-900 bg-slate-900 text-[#A7F432]'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-slate-400'
                    }`}
                  >
                    {pm.label}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => setShowBookingOptions((v) => !v)}
                className="ml-auto inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-200 cursor-pointer"
              >
                <SlidersHorizontal className="h-3 w-3" />
                {showBookingOptions ? 'Hide' : `Options · ${rideTier}`}
              </button>
            </div>

            {showBookingOptions && (
              <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3">
                {activeSection === 'intercity' && (
                  <div className="grid grid-cols-2 gap-2 border-b border-slate-200 pb-2.5">
                    <button
                      type="button"
                      onClick={() => onChangeRoundTrip(!isRoundTrip)}
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-800 cursor-pointer"
                    >
                      {isRoundTrip ? 'Round trip' : 'One-way'}
                    </button>
                    <input
                      type="date"
                      value={travelDate}
                      onChange={(e) => onChangeTravelDate(e.target.value)}
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900"
                    />
                    <div className="col-span-2 flex items-center justify-between rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs">
                      <span className="inline-flex items-center gap-1 font-semibold text-slate-700">
                        <Users className="h-3.5 w-3.5" />
                        Passengers: {passengers}
                      </span>
                      <div className="flex gap-1">
                        <button
                          type="button"
                          onClick={() => onChangePassengers(Math.max(1, passengers - 1))}
                          className="rounded bg-slate-100 px-2 py-0.5 font-bold cursor-pointer"
                        >
                          -
                        </button>
                        <button
                          type="button"
                          onClick={() => onChangePassengers(Math.min(6, passengers + 1))}
                          className="rounded bg-slate-100 px-2 py-0.5 font-bold cursor-pointer"
                        >
                          +
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {activeSection === 'freight' && (
                  <div className="space-y-2 border-b border-slate-200 pb-2.5">
                    <select
                      value={cargoType}
                      onChange={(e) => onChangeCargoType(e.target.value)}
                      className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-900"
                    >
                      {CARGO_TYPES.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                    <div className="flex items-center justify-between text-xs">
                      <span>Weight: {cargoWeightKg} kg</span>
                      <input
                        type="range"
                        min={50}
                        max={1200}
                        step={50}
                        value={cargoWeightKg}
                        onChange={(e) => onChangeCargoWeightKg(Number(e.target.value))}
                        className="w-32"
                      />
                    </div>
                    <div className="flex items-center justify-between text-xs">
                      <span>Helpers: {helpersCount}</span>
                      <div className="flex gap-1">
                        <button
                          type="button"
                          onClick={() => onChangeHelpersCount(Math.max(0, helpersCount - 1))}
                          className="rounded bg-white border border-slate-200 px-2 py-0.5 font-bold cursor-pointer"
                        >
                          -
                        </button>
                        <button
                          type="button"
                          onClick={() => onChangeHelpersCount(Math.min(3, helpersCount + 1))}
                          className="rounded bg-white border border-slate-200 px-2 py-0.5 font-bold cursor-pointer"
                        >
                          +
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                <input
                  type="text"
                  value={rideNote}
                  onChange={(e) => onChangeRideNote(e.target.value)}
                  placeholder="Optional note for driver (e.g., Gate 2, extra bag)"
                  className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 outline-none"
                />
              </div>
            )}

            <button
              type="button"
              onClick={onStartBidding}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#A7F432] px-4 font-display text-sm font-extrabold text-slate-950 shadow-sm hover:bg-[#95E31F] cursor-pointer"
            >
              <Check className="h-4 w-4" strokeWidth={2.8} />
              Find Drivers for {formatINR(offeredFare)}
            </button>
          </div>
        )}

        {/* Bottom Strip: Live Firestore Campaigns & Saved Arifwala Stops (clean structured strip matching bottom section of screenshot) */}
        <div className="rounded-2xl border border-neutral-800 bg-[#1D201D] p-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#B6FF1A]/15 text-[#B6FF1A]">
                <Sparkles className="h-3.5 w-3.5" />
              </span>
              <span className="font-display text-sm font-extrabold text-white">
                {activeCampaigns.length > 0
                  ? activeCampaigns[0].title
                  : `Arifwala Quick Stops`}
              </span>
            </div>
            <button
              type="button"
              onClick={() => onOpenCitiesModal('drop')}
              aria-label="Browse all Arifwala and Punjab places"
              className="flex h-7 w-7 items-center justify-center rounded-full text-neutral-300 hover:bg-white/10 cursor-pointer"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          {activeCampaigns.length > 0 && (
            <p className="mt-1 text-[11px] text-neutral-400">
              {activeCampaigns[0].subtitle}
              {activeCampaigns[0].code ? ` · Code: ${activeCampaigns[0].code}` : ''}
            </p>
          )}

          <div className="mt-2.5 flex gap-2 overflow-x-auto pb-0.5 scrollbar-none">
            {savedPlaces.length > 0
              ? savedPlaces.filter((sp: any) => /arifwala|sahiwal|pakpattan|punjab/i.test(String(sp.label || '') + ' ' + String(sp.address || ''))).slice(0, 4).map((sp) => (
                  <button
                    key={sp.id}
                    type="button"
                    onClick={() => {
                      onUseSavedPlace(sp, 'drop');
                      setComposerOpen(true);
                    }}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-neutral-700 bg-[#262A26] px-3 py-1.5 text-xs font-semibold text-neutral-100 hover:border-[#B6FF1A] cursor-pointer"
                  >
                    <MapPin className="h-3 w-3 text-[#B6FF1A]" />
                    <span>{sp.label}</span>
                  </button>
                ))
              : city.locations.filter((loc: any) => /arifwala|sahiwal|pakpattan|punjab/i.test(String(loc.name || '') + ' ' + String(loc.address || ''))).slice(0, 4).map((loc) => (
                  <button
                    key={loc.id}
                    type="button"
                    onClick={() => {
                      onSetDrop(loc);
                      setComposerOpen(true);
                    }}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-neutral-700 bg-[#262A26] px-3 py-1.5 text-xs font-semibold text-neutral-100 hover:border-[#B6FF1A] cursor-pointer"
                  >
                    <MapPin className="h-3 w-3 text-[#B6FF1A]" />
                    <span>{loc.name}</span>
                  </button>
                ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export interface CompactMapOverlayHeaderProps {
  pickupLabel: string;
  onOpenDrawer: () => void;
  onClickPickupLabel: () => void;
  children?: ReactNode;
}
