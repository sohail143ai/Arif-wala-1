import { useState } from 'react';
import {
  Check,
  ExternalLink,
  Navigation,
  ShieldCheck,
  Star,
  X,
} from 'lucide-react';
import {
  DriverPaymentAccounts,
  DriverPaymentMethod,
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
import { DriverCityRadarPanel } from './DriverCityRadarPanel';
import { DriverCityToCityPanel } from './DriverCityToCityPanel';
import { DriverWalletPanel } from './DriverWalletPanel';
import DriverPromotionPanel from './DriverPromotionPanel'; import DriverInboxPanel from './DriverInboxPanel'; import DriverAcceptedCustomerCard from './DriverAcceptedCustomerCard';
import { DriverPageView } from './DriverSideDrawer';
import { SlideToConfirm } from './SlideToConfirm';
import defaultDriverPhoto from '../assets/images/driver_avatar_1_1797943695805.jpg';

const DEFAULT_DRIVER_PHOTO = defaultDriverPhoto;

interface DriverModePanelProps {
  isOnline: boolean;
  onToggleOnline: () => void;
  requests: DriverRequestItem[];
  cityName: string;
  todayEarnings: number;
  todayTrips: number;
  walletBalance: number;
  companyBalance: number;
  govTaxBalance: number;
  commissionPct: number;
  totalTaxPct: number;
  autoDeductCommission: boolean;
  transactions: WalletTransaction[];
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
  onTopUpWallet: (amount: number) => void;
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
  onOpenAllPakistanLocations?: () => void;
  radarRadiusKm?: number;
  onChangeRadarRadiusKm?: (km: number) => void;
  userLocation?: { lat: number; lng: number } | null;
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
  companyBalance,
  govTaxBalance,
  commissionPct,
  totalTaxPct,
  autoDeductCommission,
  transactions,
  driverProfile,
  onUpdateDriverProfile,
  onClaimFare,
  onAcceptIntercityLead,
  onDeclineRequest,
  onAdvanceTripPhase,
  onCompleteDriverTrip,
  onRefreshRequests,
  onTopUpWallet,
  onWithdrawWallet,
  onNotify,
  activeView,
  onChangeView,
  hubOpen,
  onChangeHubOpen,
  paymentOpen,
  onChangePaymentOpen,
  radarRadiusKm = 3,
  userLocation, onOpenDriverMenu,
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

  const docs = driverProfile.documents;
  const docsCompleted = [
    Boolean(docs.cnicFront && docs.cnicBack),
    Boolean(docs.licenseFront && docs.licenseBack),
    Boolean(docs.vehiclePhotoFront && docs.vehiclePhotoSide),
    Boolean(docs.vehicleDocument),
    Boolean(docs.liveSelfie),
  ].filter(Boolean).length;

  const avatarSrc = docs.liveSelfie || '';

  if (activeView === 'inbox') { return (<DriverInboxPanel driverProfile={driverProfile} onBack={() => onChangeView('home')} />); } if (activeView === 'performance') { return (<DriverPromotionPanel driverProfile={driverProfile} todayEarnings={todayEarnings} walletBalance={walletBalance} transactions={transactions} requests={requests} onOpenDriverMenu={onOpenDriverMenu} onTopUpWallet={() => onChangeView('wallet')} onNotify={onNotify} />); } if (hubOpen) {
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

  if (activeView === 'radar') {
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
        todayEarnings={todayEarnings}
        todayTrips={todayTrips}
        companyBalance={companyBalance}
        govTaxBalance={govTaxBalance}
        transactions={transactions}
        paymentAccounts={paymentAccounts}
        onTopUp={onTopUpWallet}
        onWithdraw={onWithdrawWallet}
        onOpenPayments={() => {
          onChangeView('home');
          onChangePaymentOpen(paymentAccounts.preferredMethod);
        }}
        onBack={() => onChangeView('home')}
        onNotify={onNotify}
      />
    );
  }

  const activeRadius = Math.min(3, Math.max(1, radarRadiusKm));
  const visibleRequests = requests.filter(
    (r) =>
      r.status !== 'declined' &&
      (r.status === 'accepted' ||
        r.status === 'bid_sent' ||
        r.vehicleId === 'intercity' ||
        r.pickupAwayKm <= activeRadius)
  );
  const acceptedTrip = requests.find((r) => r.status === 'accepted');

  return (
    <div className="space-y-4">
      {/* Compact Driver Summary Card — all pages & settings live cleanly in the side menu */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3 dark:border-neutral-800 dark:bg-neutral-900">
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <span className="h-12 w-12 shrink-0 overflow-hidden rounded-full border border-slate-200 bg-slate-100 dark:border-neutral-700 dark:bg-neutral-800">
              <img
                src={avatarSrc} style={{display: avatarSrc ? 'block' : 'none'}}
                alt={driverProfile.fullName || 'Driver profile'}
                className="h-full w-full object-cover"
              />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span className="truncate font-display text-sm font-extrabold text-slate-900 dark:text-white">
                  {driverProfile.fullName || 'Driver Profile'}
                </span>
                <ShieldCheck
                  className={`h-4 w-4 shrink-0 ${
                    driverProfile.registrationStatus === 'submitted' ||
                    driverProfile.registrationStatus === 'verified'
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-amber-500'
                  }`}
                />
              </div>
              <div className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-neutral-400">
                {driverProfile.vehicleModel || 'Add vehicle'} · {docsCompleted}/5 Docs
              </div>
            </div>
          </div>
        </div>

        {/* Clean 3-column metrics strip */}
        <div className="grid grid-cols-3 gap-2 border-t border-slate-100 pt-3 dark:border-neutral-800">
          <div>
            <div className="text-[11px] font-medium text-slate-500 dark:text-neutral-400">Today</div>
            <div className="mt-0.5 font-mono text-base font-bold tabular-nums text-slate-900 dark:text-white">
              {formatINR(todayEarnings)}
            </div>
          </div>
          <div>
            <div className="text-[11px] font-medium text-slate-500 dark:text-neutral-400">Trips</div>
            <div className="mt-0.5 font-mono text-base font-bold tabular-nums text-slate-900 dark:text-white">
              {todayTrips}
            </div>
          </div>
          <div>
            <div className="text-[11px] font-medium text-slate-500 dark:text-neutral-400">Rating</div>
            <div className="mt-0.5 flex items-center gap-1 font-mono text-base font-bold tabular-nums text-slate-900 dark:text-white">
              <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
              5.0
            </div>
          </div>
        </div>
      </div>

      {/* Currently Accepted Driver Trip with OpenStreetMap Navigation & Swipe Steps */}
      {acceptedTrip && (() => {
        const phase = acceptedTrip.tripPhase ?? 'to_pickup';
        const fareAmount = acceptedTrip.myBidFare ?? acceptedTrip.offeredFare;
        const estCompanyFee = autoDeductCommission
          ? Math.round((fareAmount * commissionPct) / 100)
          : 0;
        const estTax = Math.round((fareAmount * totalTaxPct) / 100);
        const estNet = Math.max(0, fareAmount - estCompanyFee - estTax);

        const targetLat =
          phase === 'to_drop'
            ? acceptedTrip.dropLat
            : acceptedTrip.pickupLat;
        const targetLng =
          phase === 'to_drop'
            ? acceptedTrip.dropLng
            : acceptedTrip.pickupLng;
        const targetName =
          phase === 'to_drop'
            ? acceptedTrip.dropName
            : acceptedTrip.pickupName;
        const mapsUrl =
          targetLat != null && targetLng != null
            ? `https://www.openstreetmap.org/?mlat=${targetLat}&mlon=${targetLng}#map=16/${targetLat}/${targetLng}`
            : `https://www.openstreetmap.org/search?query=${encodeURIComponent(
                targetName
              )}`;

        return (
          <div className="rounded-2xl border-2 border-[#A7F432] bg-slate-950 p-4 text-white space-y-3.5 shadow-lg">
            {/* Phase Progress Dots */}
            <div className="flex items-center justify-between gap-2 text-[10px] font-bold uppercase tracking-wider">
              <span
                className={
                  phase === 'to_pickup' ? 'text-[#A7F432]' : 'text-slate-400'
                }
              >
                1. Pickup
              </span>
              <span className="h-px flex-1 bg-slate-800" />
              <span
                className={
                  phase === 'arrived_pickup' ? 'text-[#A7F432]' : 'text-slate-400'
                }
              >
                2. Sawari
              </span>
              <span className="h-px flex-1 bg-slate-800" />
              <span
                className={
                  phase === 'to_drop' ? 'text-[#A7F432]' : 'text-slate-400'
                }
              >
                3. Drop-off
              </span>
            </div>

            {/* Route & Passenger Summary */}
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#A7F432]">
                  <Navigation className="h-3.5 w-3.5" />
                  {phase === 'to_pickup'
                    ? 'Passenger Location · km + Timer · Auto Navigation'
                    : phase === 'arrived_pickup'
                    ? 'Customer Ruko ⏱ 03:00 · Bad Passenger Na Aye To Waiting Charges · Swipe to Start Drop-off'
                    : 'Auto Navigation → Destination Drop-off'}
                </div>
                <h3 className="mt-1 font-display text-base font-extrabold leading-snug">
                  {acceptedTrip.pickupName} → {acceptedTrip.dropName}
                </h3>
                <p className="mt-0.5 text-xs text-slate-300">
                  {acceptedTrip.riderName} · {acceptedTrip.distanceKm} km ·{' '}
                  <span className="font-semibold text-white">
                    {formatDriverPaymentLabel(acceptedTrip.paymentMethod)}
                  </span>
                </p>
              </div>
              <div className="text-right shrink-0">
                <div className="font-mono text-xl font-extrabold tabular-nums text-[#A7F432]">
                  {formatINR(fareAmount)}
                </div>
                <div className="font-mono text-[10px] text-slate-400">
                  Net: {formatINR(estNet)}
                </div>
              </div>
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
        );
      })()}



      {requests.filter((r) => r.status === 'accepted').slice(-1).map((r) => (<DriverAcceptedCustomerCard key={r.id} request={r} />))} {!isOnline ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-5 py-8 text-center dark:border-neutral-700 dark:bg-neutral-900">
          <p className="text-sm font-semibold text-slate-800 dark:text-white">You are currently offline</p>
          <p className="mt-1 text-xs text-slate-500 dark:text-neutral-400">
            Use the Online switch in the top bar to start claiming rides and freight transport requests.
          </p>
        </div>
      ) : visibleRequests.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-5 py-8 text-center dark:border-neutral-700 dark:bg-neutral-900">
          <p className="text-sm font-semibold text-slate-800 dark:text-white">🔔 No open requests — Customer ride aye gi to driver bell chalegi</p>
          <p className="mt-1 text-xs text-slate-500 dark:text-neutral-400">
            City Ride radar ki had 3 km hai — City to City pure Suba Punjab se aa sakti hai.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {visibleRequests.map((req) => {
            const vehicle = getVehicleOption(req.vehicleId);
            const draftFare = counterDrafts[req.id] ?? req.offeredFare + 30;
            const isOpenCounter = openCounterId === req.id;

            return (
              <article
                key={req.id}
                className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-900"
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
                      <span>{vehicle.name}</span>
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
                ) : req.status === 'accepted' ? (
                  <div className="mt-3 rounded-xl bg-[#ECFCCB] px-3 py-2 text-xs font-semibold text-emerald-900">
                    Assigned to you · Complete above to credit earnings
                  </div>
                ) : isOpenCounter ? (
                  <div className="mt-3 space-y-2 rounded-xl bg-slate-50 p-2.5">
                    <div className="flex items-center gap-1.5">
                      {[50, 100, 200].map((inc) => (
                        <button
                          key={inc}
                          type="button"
                          onClick={() =>
                            setCounterDrafts((prev) => ({
                              ...prev,
                              [req.id]: req.offeredFare + inc,
                            }))
                          }
                          className="min-h-[34px] flex-1 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-800 hover:bg-slate-100 cursor-pointer"
                        >
                          +{formatINR(inc)}
                        </button>
                      ))}
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="flex flex-1 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5">
                        <span className="font-mono text-xs text-slate-500">Rs.</span>
                        <input
                          type="number"
                          min={20}
                          step={5}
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
                      Bid Higher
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
