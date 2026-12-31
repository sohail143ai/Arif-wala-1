import { useState } from 'react';
import {
  Check,
  ExternalLink,
  Navigation,
  Radio,
  Star,
  X,
} from 'lucide-react';
import {
  BankTopUpConfig,
  DriverPaymentAccounts,
  DriverPaymentMethod,
  DriverReadinessReport,
  DriverRegistrationData,
  DriverRequestItem,
  WalletTransaction,
} from '../types/ride';
import { formatINR, getVehicleOption } from '../utils/fare';
import { DriverHubTab, DriverProfileHub } from './DriverProfileHub';
import {
  DEFAULT_DRIVER_PAYMENT_ACCOUNTS,
  DriverPaymentsPanel,
  formatDriverPaymentLabel,
} from './DriverPaymentsPanel';
import { DriverDemandMapPanel } from './DriverDemandMapPanel';
import { DriverCityToCityPanel } from './DriverCityToCityPanel';
import { DriverWalletPanel } from './DriverWalletPanel';
import DriverPromotionPanel from './DriverPromotionPanel';
import DriverInboxPanel from './DriverInboxPanel';
import DriverAcceptedCustomerCard from './DriverAcceptedCustomerCard';
import { DriverPageView } from './DriverSideDrawer';
import { SlideToConfirm } from './SlideToConfirm';
import { VehicleImage } from './VehicleImage';
import { EffectiveRideCategory } from '../utils/adminFareEngine';
import { DriverTopUpRequestInput, WalletProviderDetailsMap } from '../lib/firestoreService';
import { getCategoryVehicleDisplay } from '../utils/vehicleImages';

interface DriverModePanelProps {
  isOnline: boolean;
  onToggleOnline: () => void;
  requests: DriverRequestItem[];
  cityName: string;
  todayEarnings: number;
  todayTrips: number;
  walletBalance: number;
  walletLoaded?: boolean;
  readiness: DriverReadinessReport;
  highlightChecklistNonce?: number;
  onRequestLocation: () => void;
  companyBalance: number;
  govTaxBalance: number;
  commissionPct: number;
  totalTaxPct: number;
  autoDeductCommission: boolean;
  transactions: WalletTransaction[];
  bankConfig: BankTopUpConfig | null;
  bankConfigLoaded: boolean;
  bankConfigError?: string | null;
  walletProviderDetails?: WalletProviderDetailsMap | null;
  walletProviderDetailsLoaded?: boolean;
  driverProfile: DriverRegistrationData;
  onUpdateDriverProfile: (next: DriverRegistrationData) => void;
  onClaimFare: (reqId: string, fare: number) => void;
  onAcceptIntercityLead: (title: string, fare: number) => boolean;
  onDeclineRequest: (reqId: string) => void;
  onAdvanceTripPhase: (
    reqId: string,
    phase: 'to_pickup' | 'arrived_pickup' | 'to_drop'
  ) => void;
  onCompleteDriverTrip: (reqId: string) => void;
  onRefreshRequests: () => void;
  onSubmitTopUpRequest: (input: DriverTopUpRequestInput) => Promise<void>;
  onWithdrawWallet: (amount: number, methodLabel: string) => void;
  onNotify: (msg: string) => void;
  // Controlled sub-view state synced with DriverSideDrawer
  activeView: DriverPageView;
  onChangeView: (view: DriverPageView) => void;
  hubOpen: DriverHubTab | null;
  onChangeHubOpen: (tab: DriverHubTab | null) => void;
  paymentOpen: DriverPaymentMethod | null;
  onChangePaymentOpen: (method: DriverPaymentMethod | null) => void;
  onOpenDriverMenu: () => void;
  userLocation?: { lat: number; lng: number } | null;
  effectiveCategories?: EffectiveRideCategory[];
  openTopUpNonce?: number;
}

const DEFAULT_INTERCITY_CITIES = ['Lahore', 'Islamabad', 'Karachi', 'Multan', 'Arifwala'];

export function DriverModePanel({
  isOnline,
  onToggleOnline,
  requests,
  cityName,
  todayEarnings,
  todayTrips,
  walletBalance,
  walletLoaded = true,
  companyBalance,
  govTaxBalance,
  commissionPct,
  totalTaxPct,
  autoDeductCommission,
  transactions,
  bankConfig,
  bankConfigLoaded,
  bankConfigError,
  walletProviderDetails,
  walletProviderDetailsLoaded = false,
  driverProfile,
  onUpdateDriverProfile,
  onClaimFare,
  onAcceptIntercityLead,
  onDeclineRequest,
  onAdvanceTripPhase,
  onCompleteDriverTrip,
  onRefreshRequests,
  onSubmitTopUpRequest,
  onWithdrawWallet,
  onNotify,
  activeView,
  onChangeView,
  hubOpen,
  onChangeHubOpen,
  paymentOpen,
  onChangePaymentOpen,
  userLocation,
  effectiveCategories = [],
  openTopUpNonce = 0,
}: DriverModePanelProps) {
  const [counterDrafts, setCounterDrafts] = useState<Record<string, number>>({});
  const [openCounterId, setOpenCounterId] = useState<string | null>(null);

  const selectedIntercityCities =
    driverProfile.intercityCities && driverProfile.intercityCities.length > 0
      ? driverProfile.intercityCities.slice(0, 5)
      : DEFAULT_INTERCITY_CITIES;

  const paymentAccounts: DriverPaymentAccounts = {
    ...DEFAULT_DRIVER_PAYMENT_ACCOUNTS,
    ...(driverProfile.paymentAccounts ?? {}),
  };

  if (activeView === 'inbox') {
    return <DriverInboxPanel driverProfile={driverProfile} onBack={() => onChangeView('home')} />;
  }
  if (activeView === 'performance') {
    return (
      <DriverPromotionPanel
        driverProfile={driverProfile}
        todayEarnings={todayEarnings}
        transactions={transactions}
        requests={requests}
        onNotify={onNotify}
      />
    );
  } if (hubOpen) {
    return (
      <DriverProfileHub
        profile={driverProfile}
        initialTab={hubOpen}
        onUpdateProfile={onUpdateDriverProfile}
        onBack={() => onChangeHubOpen(null)}
        onNotify={onNotify}
      />
    );
  }

  if (paymentOpen) {
    return (
      <DriverPaymentsPanel
        accounts={paymentAccounts}
        initialFocus={paymentOpen}
        onSave={(nextAccounts) =>
          onUpdateDriverProfile({
            ...driverProfile,
            paymentAccounts: nextAccounts,
          })
        }
        onBack={() => onChangePaymentOpen(null)}
        onNotify={onNotify}
      />
    );
  }

  if (activeView === 'demand') {
    return (
      <DriverDemandMapPanel
        isOnline={isOnline}
        onToggleOnline={onToggleOnline}
        cityName={cityName}
        requests={requests}
        onClaimFare={onClaimFare}
        onDeclineRequest={onDeclineRequest}
        onRefreshRequests={onRefreshRequests}
        userLocation={userLocation}
        onNotify={onNotify}
      />
    );
  }

  if (activeView === 'intercity') {
    return (
      <DriverCityToCityPanel
        selectedCities={selectedIntercityCities}
        commissionPct={commissionPct}
        autoDeductCommission={autoDeductCommission}
        liveRequests={requests.filter((r) => r.vehicleId === 'intercity' && r.status !== 'declined')}
        onClaimLiveRequest={onClaimFare}
        onUpdateSelectedCities={(nextCities) =>
          onUpdateDriverProfile({
            ...driverProfile,
            intercityCities: nextCities,
          })
        }
        onAcceptLead={onAcceptIntercityLead} walletBalance={walletBalance} onWithdrawWallet={(amount) => onWithdrawWallet(amount, 'City to City Pass')}
        onBack={() => onChangeView('home')}
        onNotify={onNotify}
      />
    );
  }

  if (activeView === 'wallet') {
    return (
      <DriverWalletPanel
        walletBalance={walletBalance}
        walletLoaded={walletLoaded}
        commissionPct={commissionPct}
        totalTaxPct={totalTaxPct}
        todayEarnings={todayEarnings}
        todayTrips={todayTrips}
        companyBalance={companyBalance}
        govTaxBalance={govTaxBalance}
        transactions={transactions}
        paymentAccounts={paymentAccounts}
        bankConfig={bankConfig}
        bankConfigLoaded={bankConfigLoaded}
        bankConfigError={bankConfigError}
        walletProviderDetails={walletProviderDetails}
        walletProviderDetailsLoaded={walletProviderDetailsLoaded}
        onSubmitTopUpRequest={onSubmitTopUpRequest}
        onWithdraw={onWithdrawWallet}
        onOpenPayments={() => {
          onChangeView('home');
          onChangePaymentOpen(paymentAccounts.preferredMethod);
        }}
        onBack={() => onChangeView('home')}
        onNotify={onNotify}
        openTopUpNonce={openTopUpNonce}
      />
    );
  }

  const CITY_RIDE_RADIUS_KM = 3;
  const visibleRequests = requests.filter(
    (r) =>
      r.status !== 'declined' &&
      r.status !== 'accepted' &&
      (r.status === 'bid_sent' ||
        r.vehicleId === 'intercity' ||
        r.pickupAwayKm <= CITY_RIDE_RADIUS_KM)
  );
  const acceptedTrip = requests.find((r) => r.status === 'accepted');

  return (
    <div className="space-y-4 pb-28 pt-1">
      {/* Active Trip Navigation & Steps if trip accepted */}
      {acceptedTrip && (() => {
        const phase = acceptedTrip.tripPhase ?? 'to_pickup';
        const targetLat = phase === 'to_drop' ? acceptedTrip.dropLat : acceptedTrip.pickupLat;
        const targetLng = phase === 'to_drop' ? acceptedTrip.dropLng : acceptedTrip.pickupLng;
        const targetName = phase === 'to_drop' ? acceptedTrip.dropName : acceptedTrip.pickupName;
        const mapsUrl =
          targetLat != null && targetLng != null
            ? `https://www.openstreetmap.org/?mlat=${targetLat}&mlon=${targetLng}#map=16/${targetLat}/${targetLng}`
            : `https://www.openstreetmap.org/search?query=${encodeURIComponent(targetName)}`;

        const acceptedCategory = effectiveCategories.find(
          (c) => c.storageVehicleId === acceptedTrip.vehicleId
        );

        return (
          <div className="space-y-3">
            <div className="rounded-2xl border-2 border-[#A7F432] bg-slate-950 p-4 text-white space-y-3.5 shadow-xl">
              {/* Phase Progress Dots */}
              <div className="flex items-center justify-between gap-2 text-[10px] font-bold uppercase tracking-wider">
                <span className={phase === 'to_pickup' ? 'text-[#A7F432]' : 'text-slate-400'}>
                  1. Pickup
                </span>
                <span className="h-px flex-1 bg-slate-800" />
                <span className={phase === 'arrived_pickup' ? 'text-[#A7F432]' : 'text-slate-400'}>
                  2. Sawari
                </span>
                <span className="h-px flex-1 bg-slate-800" />
                <span className={phase === 'to_drop' ? 'text-[#A7F432]' : 'text-slate-400'}>
                  3. Drop-off
                </span>
              </div>

              {/* Active Trip Step Status */}
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#A7F432]">
                    <Navigation className="h-3.5 w-3.5 shrink-0" />
                    <span>
                      {phase === 'to_pickup'
                        ? 'Passenger Location · km + Timer · Auto Navigation'
                        : phase === 'arrived_pickup'
                        ? 'Customer Ruko ⏱ 03:00 · Swipe to Start Drop-off'
                        : 'Auto Navigation → Destination Drop-off'}
                    </span>
                  </div>
                  <p className="mt-1 text-xs font-semibold text-slate-300">
                    Payment: <span className="text-white">{formatDriverPaymentLabel(acceptedTrip.paymentMethod)}</span>
                  </p>
                </div>
                <VehicleImage
                  categoryKey={acceptedCategory?.key}
                  vehicleId={acceptedTrip.vehicleId}
                  label={acceptedCategory?.nameEn || acceptedTrip.cargoLabel}
                  imageKey={acceptedCategory?.imageKey}
                  approvedVehicleId={acceptedCategory?.approvedVehicleId}
                  vehicleMake={acceptedCategory?.vehicleMake}
                  vehicleModel={acceptedCategory?.vehicleModel}
                  vehicleImage={acceptedCategory?.vehicleImage}
                  className="h-9 w-12 shrink-0 rounded-lg border border-neutral-700 bg-[#161816]"
                />
              </div>

              {/* OpenStreetMap Live Launch Row */}
              <a
                href={mapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-3 text-xs font-bold text-white hover:bg-blue-500"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                {phase === 'to_drop' ? 'OpenStreetMap (Drop)' : 'OpenStreetMap (Pickup)'}
              </a>

              {/* Tactile Swipe Controls for Each Stage */}
              {phase === 'to_pickup' && (
                <SlideToConfirm
                  label="Pahunch Gaya (Arrived) · Passenger ko 3 minute"
                  tone="lime"
                  onConfirm={() => onAdvanceTripPhase(acceptedTrip.id, 'arrived_pickup')}
                />
              )}

              {phase === 'arrived_pickup' && (
                <SlideToConfirm
                  label="Slide: Sawari baith gayi → Drop-off shuru"
                  tone="amber"
                  onConfirm={() => onAdvanceTripPhase(acceptedTrip.id, 'to_drop')}
                />
              )}

              {phase === 'to_drop' && (
                <SlideToConfirm
                  label="Slide: Complete Karein → Payment Dikhayein"
                  tone="emerald"
                  onConfirm={() => onCompleteDriverTrip(acceptedTrip.id)}
                />
              )}
            </div>
            <DriverAcceptedCustomerCard request={acceptedTrip} />
          </div>
        );
      })()}

      {/* LIVE RADAR: Empty/Scanning Radar State vs Live Incoming Request Cards */}
      {visibleRequests.length === 0 ? (
        <div className="relative overflow-hidden rounded-3xl border border-neutral-800 bg-[#141714] p-6 text-center text-white shadow-xl">
          {/* Circular Radar Graphic & Sweep Animation */}
          <div className="relative mx-auto my-3 flex h-52 w-52 items-center justify-center sm:h-60 sm:w-60">
            {/* Concentric Range Rings */}
            <div className="absolute inset-0 rounded-full border border-neutral-800/80 bg-neutral-900/40" />
            <div className="absolute h-40 w-40 rounded-full border border-neutral-700/50" />
            <div className="absolute h-24 w-24 rounded-full border border-neutral-700/60" />
            <div className="absolute h-10 w-10 rounded-full border border-[#A7F432]/30" />

            {/* Radar Crosshairs */}
            <div className="absolute h-full w-px bg-neutral-800/80" />
            <div className="absolute h-px w-full bg-neutral-800/80" />

            {/* Active Radar Scanner Sweeper */}
            {isOnline ? (
              <>
                <div
                  className="pointer-events-none absolute inset-0 rounded-full animate-spin"
                  style={{
                    animationDuration: '3.5s',
                    background:
                      'conic-gradient(from 0deg at 50% 50%, rgba(167, 244, 50, 0.28) 0deg, rgba(167, 244, 50, 0.05) 60deg, transparent 90deg, transparent 360deg)',
                  }}
                />
                {/* Center Pulsing Beacon */}
                <div className="relative flex h-4 w-4 items-center justify-center">
                  <span className="absolute inline-flex h-8 w-8 animate-ping rounded-full bg-[#A7F432]/40" />
                  <span className="relative inline-flex h-3.5 w-3.5 rounded-full bg-[#A7F432] shadow-[0_0_12px_#A7F432]" />
                </div>
              </>
            ) : (
              <div className="relative flex h-3.5 w-3.5 items-center justify-center">
                <span className="h-3 w-3 rounded-full bg-neutral-600" />
              </div>
            )}
          </div>

          {/* Radar Status Badge & Info */}
          <div className="mt-2 space-y-1.5">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-extrabold uppercase tracking-wide ${
                isOnline
                  ? 'border border-[#A7F432]/40 bg-[#A7F432]/10 text-[#A7F432]'
                  : 'border border-neutral-700 bg-neutral-800/70 text-neutral-400'
              }`}
            >
              <Radio className={`h-3 w-3 ${isOnline ? 'animate-pulse text-[#A7F432]' : 'text-neutral-500'}`} />
              <span>{isOnline ? 'Live Radar Scanning Active' : 'Radar Standby (Offline)'}</span>
            </span>

            <h3 className="font-display text-base font-extrabold text-white">
              {isOnline ? 'Scanning 3 km Radar Range' : 'Live Driver Radar Paused'}
            </h3>

            <p className="mx-auto max-w-sm text-xs leading-relaxed text-neutral-400">
              {isOnline
                ? `Pure Suba Punjab aur ${cityName} ke 3 km radar range mein jaise hi sawari ride offer karegi, yahan live bell aur request card aye ga.`
                : 'Upar top bar mein Offline switch ko Online karein taake 3 km range ke live ride requests scan hona shuru hon.'}
            </p>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {/* Live Request Count Status Strip */}
          <div className="flex items-center justify-between rounded-xl border border-neutral-800 bg-[#161816] px-3.5 py-2 text-xs text-white">
            <div className="flex items-center gap-2">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#A7F432] opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-[#A7F432]" />
              </span>
              <span className="font-bold text-[#A7F432]">
                Live Radar: {visibleRequests.length} Incoming Request{visibleRequests.length > 1 ? 's' : ''}
              </span>
            </div>
            <span className="font-mono text-[11px] text-neutral-400">{cityName} · 3 km</span>
          </div>

          {/* Incoming Request Cards List */}
          {visibleRequests.map((req) => {
            const vehicle = getVehicleOption(req.vehicleId);
            const matchedCategory = effectiveCategories.find(
              (c) => c.storageVehicleId === req.vehicleId
            );
            const catDisplay = getCategoryVehicleDisplay({
              categoryKey: matchedCategory?.key,
              vehicleId: req.vehicleId,
              label: matchedCategory?.nameEn || vehicle.name,
              imageKey: matchedCategory?.imageKey,
              approvedVehicleId: matchedCategory?.approvedVehicleId,
              vehicleMake: matchedCategory?.vehicleMake,
              vehicleModel: matchedCategory?.vehicleModel,
              vehicleImage: matchedCategory?.vehicleImage,
            });
            const draftFare = counterDrafts[req.id] ?? req.offeredFare + 30;
            const isOpenCounter = openCounterId === req.id;

            return (
              <article
                key={req.id}
                className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-neutral-800 dark:bg-neutral-900"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-neutral-400">
                      <span className="font-semibold text-slate-900 dark:text-white">🔔 {req.riderName}</span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-0.5 text-slate-700 dark:text-neutral-200">
                        <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                        {req.riderRating}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1.5">
                        <VehicleImage
                          categoryKey={matchedCategory?.key}
                          vehicleId={req.vehicleId}
                          label={matchedCategory?.nameEn || vehicle.name}
                          imageKey={matchedCategory?.imageKey}
                          approvedVehicleId={matchedCategory?.approvedVehicleId}
                          vehicleMake={matchedCategory?.vehicleMake}
                          vehicleModel={matchedCategory?.vehicleModel}
                          vehicleImage={matchedCategory?.vehicleImage}
                          className="h-6 w-8 rounded-md border border-slate-200 bg-[#161816] dark:border-neutral-700"
                        />
                        <span>
                          {catDisplay.isCustomAdminVehicle
                            ? `${matchedCategory?.nameEn || vehicle.name} · ${catDisplay.shortName}`
                            : vehicle.name}
                        </span>
                      </span>
                    </div>

                    <div className="mt-2 space-y-1 text-xs">
                      <div className="font-semibold text-slate-900 dark:text-white">
                        {req.pickupName} → {req.dropName}
                      </div>
                      <div className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-neutral-400">
                        {req.distanceKm} km trip · {req.pickupAwayKm} km away ·{' '}
                        <span className="font-sans font-semibold text-slate-700 dark:text-neutral-200">
                          {formatDriverPaymentLabel(req.paymentMethod)}
                        </span>
                      </div>
                    </div>

                    {req.cargoLabel && (
                      <p className="mt-1.5 text-xs font-medium text-slate-700 dark:text-neutral-200">
                        {req.cargoLabel}
                      </p>
                    )}
                    {req.note && (
                      <p className="mt-1 text-xs text-slate-500 dark:text-neutral-400">“{req.note}”</p>
                    )}
                  </div>

                  <div className="text-right shrink-0">
                    <div className="font-mono text-lg font-bold tabular-nums text-slate-900 dark:text-white">
                      {formatINR(req.offeredFare)}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-neutral-400">
                      Est. {formatINR(req.recommendedFare)}
                    </div>
                  </div>
                </div>

                {req.status === 'bid_sent' ? (
                  <div className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-900">
                    Your tariff bid of{' '}
                    <strong className="font-mono tabular-nums">
                      {formatINR(req.myBidFare ?? req.offeredFare)}
                    </strong>{' '}
                    sent. Waiting for rider…
                  </div>
                ) : isOpenCounter ? (
                  <div className="mt-3 space-y-2 rounded-xl bg-slate-50 p-2.5">
                    <div className="grid grid-cols-3 gap-1.5">
                      {[-800, -500, -200, 200, 500, 800, 1000].map((inc) => (
                        <button
                          key={inc}
                          type="button"
                          onClick={() =>
                            setCounterDrafts((prev) => ({
                              ...prev,
                              [req.id]: Math.max(20, req.offeredFare + inc),
                            }))
                          }
                          className="min-h-[34px] flex-1 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-800 hover:bg-slate-100 cursor-pointer"
                        >
                          {inc > 0 ? '+' : ''}{formatINR(inc)}
                        </button>
                      ))}
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="flex flex-1 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5">
                        <span className="font-mono text-xs text-slate-500">Rs.</span>
                        <input
                          type="number"
                          min={20}
                          step={1}
                          value={draftFare}
                          onChange={(e) =>
                            setCounterDrafts((prev) => ({
                              ...prev,
                              [req.id]: Number(e.target.value) || req.offeredFare,
                            }))
                          }
                          className="w-full font-mono text-sm font-semibold tabular-nums text-slate-900 outline-none"
                          aria-label="Your bid fare"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          onClaimFare(req.id, Math.max(20, draftFare));
                          setOpenCounterId(null);
                        }}
                        className="min-h-[38px] rounded-lg bg-slate-900 px-3.5 text-xs font-bold text-white hover:bg-slate-800 cursor-pointer"
                      >
                        Send Bid
                      </button>
                      <button
                        type="button"
                        onClick={() => setOpenCounterId(null)}
                        aria-label="Close bid input"
                        className="flex h-[38px] w-[38px] items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200 cursor-pointer"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="mt-3 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onClaimFare(req.id, req.offeredFare)}
                      className="flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#A7F432] px-3 text-xs font-bold text-slate-900 hover:bg-[#95E31F] cursor-pointer"
                    >
                      <Check className="h-3.5 w-3.5" strokeWidth={2.5} />
                      Claim {formatINR(req.offeredFare)}
                    </button>
                    <button
                      type="button"
                      onClick={() => setOpenCounterId(req.id)}
                      className="min-h-[42px] rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100 dark:hover:bg-neutral-700 whitespace-nowrap cursor-pointer"
                    >
                      Make Offer
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeclineRequest(req.id)}
                      aria-label="Skip request"
                      className="flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-xl border border-slate-200 text-slate-500 hover:border-red-200 hover:bg-red-50 hover:text-red-600 dark:border-neutral-700 dark:text-neutral-400 dark:hover:border-red-800 dark:hover:bg-red-950/60 dark:hover:text-red-400 cursor-pointer"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
