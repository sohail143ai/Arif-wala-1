import { ReactNode, useState } from 'react';
import {
  ArrowRight,
  ArrowUpDown,
  Check,
  ChevronRight,
  LocateFixed,
  MapPin,
  Minus,
  Plus,
  Search,
  SlidersHorizontal,
  Sparkles,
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
  PlatformSettings,
  RideTypeItem,
  SavedPlace,
  VehicleId,
  VehicleOption,
} from '../types/ride';
import { PlaceSearchInput } from './PlaceSearchInput';
import { formatINR } from '../utils/fare';
import {
  AdminFareEstimate,
  formatFareCurrency, formatAdminFareBreakdown,
  getCategoryFareFloor,
  getFallbackRideCategory,
  RideCategoryKey,
} from '../utils/adminFareEngine';
import { CARGO_TYPES } from '../data/mockData';
import { CustomerRideTier } from './CustomerSideDrawer';
import { VehicleImage } from './VehicleImage';
import { getCategoryVehicleDisplay } from '../utils/vehicleImages';
import cityToCityBagsImg from '../assets/images/city_to_city_bags_1798547242080.jpg';
import courierParcelImg from '../assets/images/courier_parcel_box_1798547240688.jpg';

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
  selectedCategoryKey?: RideCategoryKey;
  onSelectCategoryKey?: (key: RideCategoryKey) => void;
  fareEstimate?: AdminFareEstimate;
  categoryEstimatedTotals?: Partial<Record<RideCategoryKey, number>>;
  platformSettings?: PlatformSettings;
  faresLoading?: boolean;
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

export function CustomerHomeBooking({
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
  selectedCategoryKey,
  onSelectCategoryKey,
  fareEstimate,
  categoryEstimatedTotals,
  platformSettings,
  faresLoading = false,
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
  const [showBookingOptions, setShowBookingOptions] = useState(false); const [servicePage, setServicePage] = useState<string | null>(null);   const [bookingMode, setBookingMode] = useState<'private' | 'shared'>('private');   const [luggage, setLuggage] = useState(0);   const [perSeatFare, setPerSeatFare] = useState(0);   const [privateFare, setPrivateFare] = useState(0);   const [showReview, setShowReview] = useState(false); const [bookingStep, setBookingStep] = useState(1);   const isShared = activeSection === 'intercity' && bookingMode === 'shared';   const safePassengers = Math.min(4, Math.max(1, passengers || 1));   const fullPrivateFare = privateFare || fareEstimate?.total || (isShared && perSeatFare ? perSeatFare * 4 : offeredFare);   const sharedPerSeat = perSeatFare || Math.ceil(fullPrivateFare / 4 / 10) * 10;   const bookingTotal = isShared ? sharedPerSeat * safePassengers : offeredFare;   const syncBookingNote = (mode: 'private' | 'shared', pax: number, lug: number, total: number, seat: number) => {     const cleanNote = rideNote.replace(/^\[Booking:[^\]]*\]\s*/, '');     const detail = mode === 'shared' ? `[Booking: City to City SHARED | Passengers: ${pax}/4 | Luggage: ${lug}/1 | Fare: Rs. ${seat} per seat x ${pax} = Rs. ${total} | Other passengers may share this ride]` : `[Booking: ${activeSection === 'intercity' ? 'City to City' : 'City'} PRIVATE | Passengers: ${pax}/4 | Luggage: ${lug}/1 | Full private fare: Rs. ${total}]`;     onChangeRideNote(cleanNote ? `${detail} ${cleanNote}` : detail);   };   const chooseBookingMode = (mode: 'private' | 'shared') => {     setShowReview(false);     if (mode === 'shared') {       const base = fareEstimate?.total || offeredFare;       const seat = Math.ceil(base / 4 / 10) * 10;       setPrivateFare(base); setPerSeatFare(seat); setBookingMode('shared');       onChangeOfferedFare(seat * safePassengers);       syncBookingNote('shared', safePassengers, luggage, seat * safePassengers, seat);     } else {       const total = privateFare || fareEstimate?.total || offeredFare;       setBookingMode('private'); onChangeOfferedFare(total);       syncBookingNote('private', safePassengers, luggage, total, 0);     }   };   const choosePassengers = (pax: number) => {     const next = Math.min(4, Math.max(1, pax)); setShowReview(false); onChangePassengers(next);     if (isShared) { onChangeOfferedFare(sharedPerSeat * next); syncBookingNote('shared', next, luggage, sharedPerSeat * next, sharedPerSeat); }     else syncBookingNote('private', next, luggage, offeredFare, 0);   };   const chooseLuggage = (lug: number) => {     const next = Math.min(1, Math.max(0, lug)); setShowReview(false); setLuggage(next);     syncBookingNote(isShared ? 'shared' : 'private', safePassengers, next, bookingTotal, sharedPerSeat);   };

  const hasOrigin = Boolean(pickup.name.trim() && (pickup.lat !== 0 || pickup.lng !== 0));
  const hasDest = Boolean(effectiveDrop.name.trim() && (effectiveDrop.lat !== 0 || effectiveDrop.lng !== 0));

  const cityVehicles = vehicleOptions.filter((v) => v.category === 'city' && v.active !== false);
  const cityCarVehicles = cityVehicles.filter(
    (v) => v.adminCategoryKey !== 'bike' && v.adminCategoryKey !== 'auto' && v.id !== 'moto' && v.id !== 'auto'
  );
  const economyVehicle = cityVehicles.find((v) => v.adminCategoryKey === 'economy' || v.id === 'mini');
  const comfortVehicle = cityVehicles.find((v) => v.adminCategoryKey === 'comfort');
  const businessVehicle = cityVehicles.find((v) => v.adminCategoryKey === 'business');
  const autoVehicle = cityVehicles.find((v) => v.adminCategoryKey === 'auto' || v.id === 'auto');
  const bikeVehicle = cityVehicles.find((v) => v.adminCategoryKey === 'bike' || v.id === 'moto');
  const intercityVehicle = vehicleOptions.find(
    (v) => (v.adminCategoryKey === 'intercity' || v.category === 'intercity') && v.active !== false
  );
  const courierVehicle = vehicleOptions.find(
    (v) => v.adminCategoryKey === 'courier' && v.active !== false
  );
  const freightVehicle = vehicleOptions.find(
    (v) => (v.adminCategoryKey === 'freight' || v.id === 'freight') && v.active !== false
  );

  const activeCampaigns = campaigns.filter((c) => c.active);
  const enabledPayments = paymentMethods.filter((m) => {
    if (!m.enabled) return false;
    const id = m.id.trim().toLowerCase();
    return (
      id === 'cash' ||
      id === 'easypaisa' ||
      id === 'jazzcash' ||
      id === 'bank' ||
      id === 'meezan' ||
      id === 'pm-1798533870854'
    );
  });
  const currency = platformSettings?.currency || 'PKR';

  const openCategoryComposer = (
    targetSection: AppSection,
    targetVehicle: VehicleId,
    targetKey?: RideCategoryKey
  ) => {
    onSelectSection(targetSection);
    onSelectVehicleId(targetVehicle);
    if (targetKey && onSelectCategoryKey) {
      onSelectCategoryKey(targetKey);
    }
    const targetOpt = vehicleOptions.find(
      (v) => (targetKey && v.adminCategoryKey === targetKey) || v.id === targetVehicle
    );
    const fallbackCat = targetKey ? getFallbackRideCategory(targetKey) : undefined;
    const targetFloor =
      getCategoryFareFloor(targetOpt) ||
      getCategoryFareFloor(fallbackCat) ||
      (targetKey ? categoryEstimatedTotals?.[targetKey] : 0) ||
      250;
    if (targetFloor > 0 && offeredFare < targetFloor) {
      onChangeOfferedFare(targetFloor);
    }
    setServicePage(
      targetSection === 'intercity'
        ? 'City to City'
        : targetSection === 'freight'
        ? targetKey === 'courier'
          ? 'Couriers'
          : 'Freight'
        : targetKey === 'auto' || targetVehicle === 'auto'
        ? 'Auto Rickshaw'
        : targetKey === 'bike' || targetVehicle === 'moto'
        ? 'Bike'
        : 'City Rides'
    );
    setBookingStep(1); setShowReview(false); setComposerOpen(true);
  };

  return (
    <div className="rounded-t-3xl lg:rounded-3xl bg-[#161816] text-white border border-neutral-800/90 shadow-2xl overflow-hidden">
      {/* Drag Handle */}
      <div className="flex justify-center pt-2.5 pb-2">
        <span className="h-1 w-10 rounded-full bg-neutral-600/80" aria-hidden="true" />
      </div>

      <div className="px-3.5 pb-4 space-y-3.5">
        {servicePage && (<div className="mx-3.5 mt-3 rounded-3xl bg-emerald-600 p-4 text-white"><button type="button" onClick={() => setServicePage(null)} className="inline-flex min-h-[52px] items-center gap-2 rounded-full bg-white px-6 py-3 text-lg font-black text-emerald-800 shadow-lg active:scale-95">← Back · All services</button><h2 className="mt-2 text-3xl font-black leading-tight">{servicePage}</h2><p className="mt-1 text-sm font-semibold text-emerald-50">{servicePage === 'City Rides' ? 'Sheher ke andar car ride book karein — pickup, drop aur apna fare yahan set karein.' : servicePage === 'Auto Rickshaw' ? 'Auto Rickshaw book karein — sheher ke andar sasti sawari, pickup, drop aur fare yahan set karein.' : servicePage === 'Bike' ? 'Bike ride book karein — tez aur sasti sheher ki sawari, pickup, drop aur fare yahan set karein.' : servicePage === 'City to City' ? 'Ek sheher se doosre sheher ka safar book karein — route, date aur fare yahan set karein.' : servicePage === 'Couriers' ? 'Parcel aur documents bhejein — courier pickup aur drop ki detail yahan dein.' : 'Bhaari samaan aur cargo bhejein — freight booking ki detail yahan dein.'}</p></div>)} {!servicePage && (<> {/* 2-Column 5-Card Bento Grid */}
        <div className={composerOpen ? 'hidden' : 'grid grid-cols-2 gap-2.5'}>
          {/* Left tall card spanning 2 rows: City Rides */}
          {cityCarVehicles.length > 0 && (
          <button
            type="button"
            onClick={() =>
              openCategoryComposer(
                'ride',
                cityCarVehicles[0].id,
                cityCarVehicles[0].adminCategoryKey as RideCategoryKey | undefined
              )
            }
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

            <div className="mt-2 flex flex-1 flex-col justify-end gap-2 pt-2 w-full">
              {(() => {
                const heroKey: RideCategoryKey =
                  selectedCategoryKey === 'business' || selectedCategoryKey === 'comfort'
                    ? selectedCategoryKey
                    : 'economy';
                const heroOpt =
                  heroKey === 'business'
                    ? businessVehicle
                    : heroKey === 'comfort'
                    ? comfortVehicle
                    : economyVehicle;
                const heroDisplay = getCategoryVehicleDisplay({
                  categoryKey: heroKey,
                  vehicleId: heroKey === 'economy' ? 'mini' : 'sedan',
                  label: heroOpt?.name,
                  imageKey: heroOpt?.imageKey,
                  approvedVehicleId: heroOpt?.approvedVehicleId,
                  vehicleMake: heroOpt?.vehicleMake,
                  vehicleModel: heroOpt?.vehicleModel,
                  vehicleImage: heroOpt?.vehicleImage,
                });
                return (
                  <VehicleImage
                    categoryKey={heroKey}
                    vehicleId={heroKey === 'economy' ? 'mini' : 'sedan'}
                    label={heroOpt?.name}
                    imageKey={heroOpt?.imageKey}
                    approvedVehicleId={heroOpt?.approvedVehicleId}
                    vehicleMake={heroOpt?.vehicleMake}
                    vehicleModel={heroOpt?.vehicleModel}
                    vehicleImage={heroOpt?.vehicleImage}
                    alt={heroDisplay.alt}
                    className="h-24 w-full rounded-xl border border-neutral-700/70 bg-[#161920]"
                  />
                );
              })()}
              <div className="grid grid-cols-3 gap-1 w-full">
                {(
                  [
                    { key: 'economy', id: 'mini', defaultLabel: 'Alto', opt: economyVehicle },
                    { key: 'comfort', id: 'sedan', defaultLabel: 'Corolla', opt: comfortVehicle },
                    { key: 'business', id: 'sedan', defaultLabel: 'Civic', opt: businessVehicle },
                  ] as const
                ).map((item) => {
                  const display = getCategoryVehicleDisplay({
                    categoryKey: item.key,
                    vehicleId: item.id,
                    label: item.opt?.name,
                    imageKey: item.opt?.imageKey,
                    approvedVehicleId: item.opt?.approvedVehicleId,
                    vehicleMake: item.opt?.vehicleMake,
                    vehicleModel: item.opt?.vehicleModel,
                    vehicleImage: item.opt?.vehicleImage,
                  });
                  return (
                    <div
                      key={item.key}
                      className="flex flex-col items-center gap-0.5 rounded-lg bg-[#161920]/90 p-1 border border-neutral-800"
                    >
                      <VehicleImage
                        categoryKey={item.key}
                        vehicleId={item.id}
                        label={item.opt?.name}
                        imageKey={item.opt?.imageKey}
                        approvedVehicleId={item.opt?.approvedVehicleId}
                        vehicleMake={item.opt?.vehicleMake}
                        vehicleModel={item.opt?.vehicleModel}
                        vehicleImage={item.opt?.vehicleImage}
                        alt={display.alt}
                        className="h-6 w-full rounded-md bg-[#161920]"
                      />
                      <span className="max-w-full truncate text-[9px] font-bold text-neutral-300 leading-none">
                        {display.isCustomAdminVehicle ? display.shortName : item.defaultLabel}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </button>
          )}

          {/* Top-right: Auto Rickshaw */}
          {autoVehicle && (() => {
            const autoDisplay = getCategoryVehicleDisplay({
              categoryKey: 'auto',
              vehicleId: 'auto',
              label: autoVehicle.name || 'Auto Rickshaw',
              imageKey: autoVehicle.imageKey,
              approvedVehicleId: autoVehicle.approvedVehicleId,
              vehicleMake: autoVehicle.vehicleMake,
              vehicleModel: autoVehicle.vehicleModel,
              vehicleImage: autoVehicle.vehicleImage,
            });
            return (
              <button
                type="button"
                onClick={() => openCategoryComposer('ride', 'auto', 'auto')}
                className={`flex flex-col justify-between rounded-2xl border p-3 text-left transition-all cursor-pointer active:scale-[0.98] ${
                  activeSection === 'ride' && (selectedCategoryKey === 'auto' || effectiveVehicleId === 'auto')
                    ? 'border-[#B6FF1A] bg-[#21261E] ring-1 ring-[#B6FF1A]/40'
                    : 'border-neutral-800 bg-[#212421] hover:border-neutral-600'
                }`}
              >
                <div>
                  <div className="font-display text-xs font-extrabold text-white">
                    {autoVehicle.name || 'Auto Rickshaw'}
                  </div>
                  {autoDisplay.isCustomAdminVehicle && (
                    <div className="mt-0.5 truncate text-[10px] font-semibold text-neutral-400">
                      {autoDisplay.vehicleName}
                    </div>
                  )}
                </div>
                <div className="mt-1.5 flex items-end justify-end">
                  <VehicleImage
                    categoryKey="auto"
                    vehicleId="auto"
                    label={autoVehicle.name || 'Auto Rickshaw'}
                    imageKey={autoVehicle.imageKey}
                    approvedVehicleId={autoVehicle.approvedVehicleId}
                    vehicleMake={autoVehicle.vehicleMake}
                    vehicleModel={autoVehicle.vehicleModel}
                    vehicleImage={autoVehicle.vehicleImage}
                    alt={autoDisplay.alt}
                    className="h-14 w-20 rounded-xl border border-neutral-700/70 bg-[#161920]"
                  />
                </div>
              </button>
            );
          })()}

          {/* Bike */}
          {bikeVehicle && (() => {
            const bikeDisplay = getCategoryVehicleDisplay({
              categoryKey: 'bike',
              vehicleId: 'moto',
              label: bikeVehicle.name || 'Bike',
              imageKey: bikeVehicle.imageKey,
              approvedVehicleId: bikeVehicle.approvedVehicleId,
              vehicleMake: bikeVehicle.vehicleMake,
              vehicleModel: bikeVehicle.vehicleModel,
              vehicleImage: bikeVehicle.vehicleImage,
            });
            return (
              <button
                type="button"
                onClick={() => openCategoryComposer('ride', 'moto', 'bike')}
                className={`flex flex-col justify-between rounded-2xl border p-3 text-left cursor-pointer ${
                  activeSection === 'ride' && (selectedCategoryKey === 'bike' || effectiveVehicleId === 'moto')
                    ? 'border-[#B6FF1A] bg-[#21261E] ring-1 ring-[#B6FF1A]/40'
                    : 'border-neutral-800 bg-[#212421] hover:border-neutral-600'
                }`}
              >
                <div className="font-display text-xs font-extrabold text-white">{bikeVehicle.name || 'Bike'}</div>
                <div className="mt-0.5 truncate text-[10px] font-semibold text-neutral-400">
                  {bikeDisplay.isCustomAdminVehicle ? bikeDisplay.vehicleName : 'Tez bike ride'}
                </div>
                <div className="mt-1.5 flex items-end justify-end">
                  <VehicleImage
                    categoryKey="bike"
                    vehicleId="moto"
                    label={bikeVehicle.name || 'Bike'}
                    imageKey={bikeVehicle.imageKey}
                    approvedVehicleId={bikeVehicle.approvedVehicleId}
                    vehicleMake={bikeVehicle.vehicleMake}
                    vehicleModel={bikeVehicle.vehicleModel}
                    vehicleImage={bikeVehicle.vehicleImage}
                    alt={bikeDisplay.alt}
                    className="h-14 w-20 rounded-xl border border-neutral-700/70 bg-[#161920]"
                  />
                </div>
              </button>
            );
          })()}

          {/* Middle-right: City to City */}
          {intercityVehicle && (
          <button
            type="button"
            onClick={() => openCategoryComposer('intercity', 'intercity', 'intercity')}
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
              <img
                src={cityToCityBagsImg}
                alt="City to City — Sedan car with two travel bags"
                referrerPolicy="no-referrer"
                className="h-14 w-20 rounded-xl border border-neutral-700/70 bg-[#161920] object-cover"
              />
            </div>
          </button>
          )}

          {/* Bottom-left: Couriers */}
          {(courierVehicle || freightVehicle) && (
          <button
            type="button"
            onClick={() =>
              openCategoryComposer('freight', 'freight', courierVehicle ? 'courier' : 'freight')
            }
            className={`flex flex-col justify-between rounded-2xl border p-3 text-left transition-all cursor-pointer active:scale-[0.98] ${
              activeSection === 'freight' && selectedCategoryKey === 'courier'
                ? 'border-[#B6FF1A] bg-[#21261E] ring-1 ring-[#B6FF1A]/40'
                : 'border-neutral-800 bg-[#212421] hover:border-neutral-600'
            }`}
          >
            <div className="font-display text-xs font-extrabold text-white">
              {courierVehicle?.name || 'Couriers'}
            </div>
            <div className="mt-1 flex items-end justify-end">
              <img
                src={courierParcelImg}
                alt="Couriers — Sealed cardboard delivery parcel box"
                referrerPolicy="no-referrer"
                className="h-14 w-20 rounded-xl border border-neutral-700/70 bg-[#161920] object-cover"
              />
            </div>
          </button>
          )}

          {/* Bottom-right: Freight */}
          {freightVehicle && (
          <button
            type="button"
            onClick={() => openCategoryComposer('freight', 'freight', 'freight')}
            className={`flex flex-col justify-between rounded-2xl border p-3 text-left transition-all cursor-pointer active:scale-[0.98] ${
              activeSection === 'freight' && selectedCategoryKey !== 'courier'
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
          )}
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
        {composerOpen && !showReview && (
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
                {faresLoading && rideTypes.length === 0
                  ? 'Loading live rates…'
                  : rideTypes.length > 0
                  ? `${cityVehicles.length} live classes`
                  : 'Admin fallback rates'}
              </span>
            </div>

            <div className="flex items-center justify-between gap-2 rounded-xl bg-slate-900 px-3 py-2.5 text-white"> <button type="button" disabled={bookingStep === 1} onClick={() => setBookingStep(Math.max(1, bookingStep - 1))} className="min-h-[40px] rounded-lg bg-white/10 px-3 text-xs font-extrabold disabled:opacity-40 cursor-pointer">← Back</button> <div className="text-center"><div className="text-[10px] font-extrabold uppercase tracking-wider text-[#A7F432]">Step {bookingStep} of 4</div><div className="text-sm font-black">{['Pickup & drop-off', 'Vehicle & booking type', 'Fare', 'Payment & options'][bookingStep - 1]}</div><div className="mt-1 flex justify-center gap-1">{[1, 2, 3, 4].map((n) => (<span key={n} className={`h-1.5 w-7 rounded-full ${n <= bookingStep ? 'bg-[#A7F432]' : 'bg-white/25'}`} />))}</div></div> {bookingStep < 4 ? (<button type="button" onClick={() => setBookingStep(Math.min(4, bookingStep + 1))} className="min-h-[44px] min-w-[76px] rounded-lg bg-[#A7F432] px-3 text-sm font-black text-slate-950 cursor-pointer">Next →</button>) : (<span className="min-w-[76px] text-right text-[11px] font-bold text-slate-300">Last step</span>)} </div> {bookingStep === 1 && (<> {/* Pickup & Drop Inputs */}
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
              <span className="font-semibold text-slate-700">Estimated total</span>
            </div>

            </>)} {bookingStep === 2 && (<> {/* City Vehicle Selector */}
            {activeSection === 'ride' && (
              <div className="grid grid-cols-2 gap-1.5">
                {cityVehicles.map((v) => {
                  const catKey = v.adminCategoryKey as RideCategoryKey | undefined;
                  const active = selectedCategoryKey && catKey
                    ? catKey === selectedCategoryKey
                    : effectiveVehicleId === v.id;
                  return (
                    <button
                      key={catKey || v.id}
                      type="button"
                      onClick={() => {
                        onSelectVehicleId(v.id);
                        if (catKey && onSelectCategoryKey) {
                          onSelectCategoryKey(catKey);
                        }
                        const fallbackCat = catKey ? getFallbackRideCategory(catKey) : undefined;
                        const targetFloor =
                          getCategoryFareFloor(v) ||
                          getCategoryFareFloor(fallbackCat) ||
                          (catKey ? categoryEstimatedTotals?.[catKey] : 0) ||
                          250;
                        if (targetFloor > 0 && offeredFare < targetFloor) {
                          onChangeOfferedFare(targetFloor);
                        }
                      }}
                      className={`flex items-center justify-between gap-1.5 rounded-xl border px-2 py-2 text-left transition-colors cursor-pointer ${
                        active
                          ? 'border-slate-900 bg-slate-900 text-white'
                          : 'border-slate-200 bg-slate-50 text-slate-800 hover:border-slate-400'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        {(() => {
                          const display = getCategoryVehicleDisplay({
                            categoryKey: catKey,
                            vehicleId: v.id,
                            label: v.name,
                            imageKey: v.imageKey,
                            approvedVehicleId: v.approvedVehicleId,
                            vehicleMake: v.vehicleMake,
                            vehicleModel: v.vehicleModel,
                            vehicleImage: v.vehicleImage,
                          });
                          return (
                            <>
                              <VehicleImage
                                categoryKey={catKey}
                                vehicleId={v.id}
                                label={v.name}
                                imageKey={v.imageKey}
                                approvedVehicleId={v.approvedVehicleId}
                                vehicleMake={v.vehicleMake}
                                vehicleModel={v.vehicleModel}
                                vehicleImage={v.vehicleImage}
                                alt={display.alt}
                                className={`h-9 w-12 shrink-0 rounded-lg border bg-[#161920] ${
                                  active ? 'border-[#A7F432]' : 'border-slate-200'
                                }`}
                              />
                              <div className="min-w-0">
                                <div className="truncate text-xs font-bold">{v.name}</div>
                                <div
                                  className={`truncate text-[10px] ${
                                    active ? 'text-slate-300' : 'text-slate-500'
                                  }`}
                                >
                                  {faresLoading && rideTypes.length === 0
                                    ? 'Loading…'
                                    : display.isCustomAdminVehicle
                                    ? `${display.vehicleName} · ${v.seats}`
                                    : v.seats}
                                </div>
                              </div>
                            </>
                          );
                        })()}
                      </div>
                      <span
                        className={`shrink-0 font-mono text-[10px] font-bold tabular-nums ${
                          active ? 'text-[#A7F432]' : 'text-slate-600'
                        }`}
                      >
                        {faresLoading && rideTypes.length === 0
                          ? '—'
                          : catKey && categoryEstimatedTotals?.[catKey] != null
                          ? formatFareCurrency(categoryEstimatedTotals[catKey]!, currency)
                          : formatFareCurrency(fareEstimate?.total ?? offeredFare, currency)}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {activeSection !== 'freight' && (<div className="space-y-3 rounded-xl border-2 border-emerald-600 bg-emerald-50 p-3"> <div className="font-display text-sm font-extrabold text-slate-900">{activeSection === 'intercity' ? 'City to City booking type' : 'City booking type'}</div> {activeSection === 'intercity' ? (<div className="grid grid-cols-2 gap-2"> <button type="button" onClick={() => chooseBookingMode('private')} aria-pressed={!isShared} className={`rounded-xl border-2 p-3 text-left cursor-pointer ${!isShared ? 'border-emerald-700 bg-emerald-700 text-white' : 'border-slate-300 bg-white text-slate-900'}`}><span className="block text-base font-black">Private</span><span className="block text-[11px] font-semibold">Full car only for you</span><span className="mt-1 block font-mono text-sm font-black">{formatINR(fullPrivateFare)} full fare</span></button> <button type="button" onClick={() => chooseBookingMode('shared')} aria-pressed={isShared} className={`rounded-xl border-2 p-3 text-left cursor-pointer ${isShared ? 'border-emerald-700 bg-emerald-700 text-white' : 'border-slate-300 bg-white text-slate-900'}`}><span className="block text-base font-black">Shared</span><span className="block text-[11px] font-semibold">Different passengers can sit together</span><span className="mt-1 block font-mono text-sm font-black">{formatINR(sharedPerSeat)} per seat</span></button> </div>) : (<div className="rounded-xl border-2 border-emerald-700 bg-emerald-700 p-3 text-white"><span className="block text-base font-black">Private</span><span className="block text-[11px] font-semibold">City ride is private — full car only for you. No shared option in city.</span><span className="mt-1 block font-mono text-sm font-black">{formatINR(offeredFare)} full fare</span></div>)} <div> <div className="mb-1.5 text-xs font-extrabold text-slate-800">Passengers (maximum 4)</div> <div className="grid grid-cols-4 gap-2">{[1, 2, 3, 4].map((n) => (<button key={n} type="button" onClick={() => choosePassengers(n)} aria-pressed={safePassengers === n} aria-label={`${n} passenger${n > 1 ? 's' : ''}`} className={`min-h-[46px] rounded-xl border-2 text-base font-black cursor-pointer ${safePassengers === n ? 'border-slate-900 bg-slate-900 text-[#A7F432]' : 'border-slate-300 bg-white text-slate-900'}`}>{n}</button>))}</div> </div> <div> <div className="mb-1.5 text-xs font-extrabold text-slate-800">Luggage (maximum 1 bag)</div> <div className="grid grid-cols-2 gap-2">{[0, 1].map((n) => (<button key={n} type="button" onClick={() => chooseLuggage(n)} aria-pressed={luggage === n} className={`min-h-[44px] rounded-xl border-2 text-sm font-black cursor-pointer ${luggage === n ? 'border-slate-900 bg-slate-900 text-[#A7F432]' : 'border-slate-300 bg-white text-slate-900'}`}>{n === 0 ? 'No luggage' : '1 bag'}</button>))}</div> </div> <div className="rounded-lg bg-white p-2.5 text-xs font-bold text-slate-800">{isShared ? <>Shared fare: {formatINR(sharedPerSeat)} per seat × {safePassengers} passenger{safePassengers > 1 ? 's' : ''} = <span className="font-black text-emerald-800">{formatINR(bookingTotal)}</span>. Other passengers may travel in the same car.</> : <>Private fare: <span className="font-black text-emerald-800">{formatINR(bookingTotal)}</span> for the full car, {safePassengers} passenger{safePassengers > 1 ? 's' : ''}, {luggage} luggage bag.</>}</div> </div>)} </>)} {bookingStep === 3 && (<> {/* Fare Stepper */}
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
                {(() => {
                  const currentOpt = vehicleOptions.find(
                    (v) =>
                      (selectedCategoryKey && v.adminCategoryKey === selectedCategoryKey) ||
                      v.id === effectiveVehicleId
                  );
                  const fallbackCat = getFallbackRideCategory(selectedCategoryKey || 'economy');
                  const minBidFloor =
                    getCategoryFareFloor(fareEstimate) ||
                    getCategoryFareFloor(currentOpt) ||
                    getCategoryFareFloor(fallbackCat) ||
                    250;
                  const isAtFloor = minBidFloor > 0 && offeredFare <= minBidFloor;
                  return (
                    <>
                      <button
                        type="button"
                        disabled={isAtFloor}
                        onClick={() => {
                          if (isAtFloor) return;
                          onChangeOfferedFare(Math.max(minBidFloor, offeredFare - fareStep));
                        }}
                        aria-label="Decrease fare offer"
                        className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border transition-colors ${
                          isAtFloor
                            ? 'border-slate-200 bg-slate-100 text-slate-300 cursor-not-allowed opacity-60'
                            : 'border-slate-200 bg-white text-slate-900 hover:bg-slate-100 cursor-pointer'
                        }`}
                      >
                        <Minus className="h-4 w-4" />
                      </button>
                      <div className="flex h-11 flex-1 items-center justify-center rounded-xl border-2 border-slate-900 bg-white px-2">
                        <span className="mr-1 font-mono text-sm font-bold text-slate-400">Rs.</span>
                        <input
                          type="number"
                          min={minBidFloor}
                          step={10}
                          value={offeredFare}
                          onChange={(e) => onChangeOfferedFare(Math.max(0, Number(e.target.value) || 0))}
                          onBlur={() => {
                            if (minBidFloor > 0 && offeredFare < minBidFloor) {
                              onChangeOfferedFare(minBidFloor);
                            }
                          }}
                          className="w-24 bg-transparent text-center font-mono text-xl font-bold tabular-nums text-slate-900 outline-none"
                          aria-label="Your offered fare in Pakistani Rupees"
                        />
                      </div>
                    </>
                  );
                })()}
                <button
                  type="button"
                  onClick={() => onChangeOfferedFare(offeredFare + fareStep)}
                  aria-label="Increase fare offer"
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-900 hover:bg-slate-100 cursor-pointer"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>

              {fareEstimate && (
                <div className="mt-2.5 flex items-center justify-between border-t border-slate-200 pt-2 text-[11px] font-bold text-slate-900">
                  <span>Est. Total ({fareEstimate.categoryName})<br /><span className="font-normal text-[10px]">{formatAdminFareBreakdown(fareEstimate)}</span></span>
                  <span className="font-mono tabular-nums">
                    {formatFareCurrency(fareEstimate.total, currency)}
                  </span>
                </div>
              )}
            </div>

            </>)} {bookingStep === 4 && (<> {/* Payment & Options Bar */}
            <div className="flex flex-wrap items-center gap-1.5">
              {(enabledPayments.length > 0
                ? enabledPayments
                : [
                    { id: 'cash', label: 'Cash' },
                    { id: 'easypaisa', label: 'EasyPaisa' },
                    { id: 'jazzcash', label: 'JazzCash' },
                    { id: 'bank', label: 'Meezan Bank' },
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
                          onClick={() => choosePassengers(Math.min(4, passengers + 1))}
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
              onClick={() => {
                const currentOpt = vehicleOptions.find(
                  (v) =>
                    (selectedCategoryKey && v.adminCategoryKey === selectedCategoryKey) ||
                    v.id === effectiveVehicleId
                );
                const fallbackCat = getFallbackRideCategory(selectedCategoryKey || 'economy');
                const floor =
                  getCategoryFareFloor(fareEstimate) ||
                  getCategoryFareFloor(currentOpt) ||
                  getCategoryFareFloor(fallbackCat) ||
                  250;
                if (!isShared && floor > 0 && offeredFare < floor) {
                  onChangeOfferedFare(floor);
                }
                if (activeSection !== 'freight' && !showReview) { onChangePassengers(safePassengers); syncBookingNote(isShared ? 'shared' : 'private', safePassengers, luggage, bookingTotal, sharedPerSeat); setShowReview(true); return; } onStartBidding();
              }}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#A7F432] px-4 font-display text-sm font-extrabold text-slate-950 shadow-sm hover:bg-[#95E31F] cursor-pointer"
            >
              <Check className="h-4 w-4" strokeWidth={2.8} />
              {(() => {
                const currentOpt = vehicleOptions.find(
                  (v) =>
                    (selectedCategoryKey && v.adminCategoryKey === selectedCategoryKey) ||
                    v.id === effectiveVehicleId
                );
                const fallbackCat = getFallbackRideCategory(selectedCategoryKey || 'economy');
                const floor =
                  getCategoryFareFloor(fareEstimate) ||
                  getCategoryFareFloor(currentOpt) ||
                  getCategoryFareFloor(fallbackCat) ||
                  250;
                return activeSection !== 'freight' && !showReview ? `Review booking details · ${formatINR(bookingTotal)}` : `Confirm & find drivers for ${formatINR(isShared ? bookingTotal : Math.max(floor, offeredFare))}`;
              })()}
            </button> </>)}
          </div>
        )}

        {showReview && activeSection !== 'freight' && (<div className="space-y-2 rounded-2xl border-2 border-[#A7F432] bg-white p-4 text-slate-900 shadow-xl" role="region" aria-label="Booking details review"> <h3 className="font-display text-lg font-black">Check your booking details</h3> <dl className="space-y-1.5 text-sm"> <div className="flex justify-between gap-3"><dt className="font-bold text-slate-500">Service</dt><dd className="text-right font-extrabold">{activeSection === 'intercity' ? 'City to City' : 'City Ride'} — {isShared ? 'Shared' : 'Private'}</dd></div> <div className="flex justify-between gap-3"><dt className="font-bold text-slate-500">Pickup</dt><dd className="text-right font-semibold">{pickup.name || 'Not selected'}</dd></div> <div className="flex justify-between gap-3"><dt className="font-bold text-slate-500">Drop-off</dt><dd className="text-right font-semibold">{effectiveDrop.name || 'Not selected'}</dd></div> <div className="flex justify-between gap-3"><dt className="font-bold text-slate-500">Distance</dt><dd className="font-semibold">{distanceKm} km{activeSection === 'intercity' ? ` · ${selectedIntercity.durationHrs}` : ` · ${durationMin} min`}</dd></div> {activeSection === 'intercity' && (<div className="flex justify-between gap-3"><dt className="font-bold text-slate-500">Trip</dt><dd className="font-semibold">{isRoundTrip ? 'Round trip' : 'One-way'}{travelDate ? ` · ${travelDate}` : ''}</dd></div>)} <div className="flex justify-between gap-3"><dt className="font-bold text-slate-500">Passengers</dt><dd className="font-extrabold">{safePassengers} of maximum 4</dd></div> <div className="flex justify-between gap-3"><dt className="font-bold text-slate-500">Luggage</dt><dd className="font-extrabold">{luggage} of maximum 1 bag</dd></div> <div className="flex justify-between gap-3"><dt className="font-bold text-slate-500">Payment</dt><dd className="font-semibold capitalize">{paymentMethod}</dd></div> <div className="flex justify-between gap-3 border-t border-slate-200 pt-2"><dt className="font-black">{isShared ? 'Shared fare' : 'Full private fare'}</dt><dd className="text-right font-black text-emerald-800">{isShared ? `${formatINR(sharedPerSeat)} per seat × ${safePassengers} = ${formatINR(bookingTotal)}` : formatINR(bookingTotal)}</dd></div> </dl> {isShared && <p className="rounded-lg bg-amber-50 p-2 text-xs font-bold text-amber-900">Shared ride: different passengers can sit together in the same car. You pay only for your selected seat(s).</p>} {!isShared && <p className="rounded-lg bg-emerald-50 p-2 text-xs font-bold text-emerald-900">Private ride: the full car is only for you and your passengers.</p>} <div className="grid grid-cols-2 gap-2 pt-1"> <button type="button" onClick={() => { setShowReview(false); setBookingStep(1); }} className="min-h-[48px] rounded-xl border-2 border-slate-300 bg-white font-extrabold cursor-pointer">Edit details</button> <button type="button" onClick={() => onStartBidding()} className="min-h-[48px] rounded-xl bg-emerald-700 px-3 font-extrabold text-white cursor-pointer">Confirm &amp; find drivers</button> </div> </div>)} {/* Bottom Strip: Live Firestore Campaigns & Saved Arifwala Stops (clean structured strip matching bottom section of screenshot) */}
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
                      setBookingStep(1); setShowReview(false); setComposerOpen(true);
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
                      setBookingStep(1); setShowReview(false); setComposerOpen(true);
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
