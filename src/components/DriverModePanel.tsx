import { useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronRight,
  Compass,
  FileCheck2,
  Headphones,
  MessageSquare,
  Power,
  Radar,
  ShieldCheck,
  Star,
  Truck,
  Wallet,
  X,
} from 'lucide-react';
import {
  AppSection,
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
  DRIVER_PAYMENT_OPTIONS,
  DriverPaymentsPanel,
  formatDriverPaymentLabel,
  getDriverPaymentIcon,
  getMethodStatusSummary,
} from './DriverPaymentsPanel';
import { DriverCityRadarPanel } from './DriverCityRadarPanel';
import { DriverCityToCityPanel } from './DriverCityToCityPanel';
import { DriverWalletPanel } from './DriverWalletPanel';

const DEFAULT_DRIVER_PHOTO = '/src/assets/images/driver_avatar_1_1797943695805.jpg';

interface DriverModePanelProps {
  isOnline: boolean;
  onToggleOnline: () => void;
  requests: DriverRequestItem[];
  cityName: string;
  todayEarnings: number;
  todayTrips: number;
  walletBalance: number;
  commissionPct: number;
  autoDeductCommission: boolean;
  companyBalance: number;
  onToggleAutoCommission: () => void;
  transactions: WalletTransaction[];
  driverProfile: DriverRegistrationData;
  onUpdateDriverProfile: (next: DriverRegistrationData) => void;
  onClaimFare: (reqId: string, fare: number) => void;
  onAcceptIntercityLead: (title: string, fare: number) => boolean;
  onDeclineRequest: (reqId: string) => void;
  onCompleteDriverTrip: (reqId: string) => void;
  onRefreshRequests: () => void;
  onSwitchToPassenger: () => void;
  onNavigateSection: (section: AppSection) => void;
  onTopUpWallet: (amount: number) => void;
  onWithdrawWallet: (amount: number, methodLabel: string) => void;
  onNotify: (msg: string) => void;
}

const DEFAULT_INTERCITY_CITIES = ['Arifwala', 'Pakpattan', 'Sahiwal'];

export function DriverModePanel({
  isOnline,
  onToggleOnline,
  requests,
  cityName,
  todayEarnings,
  todayTrips,
  walletBalance,
  commissionPct,
  autoDeductCommission,
  companyBalance,
  onToggleAutoCommission,
  transactions,
  driverProfile,
  onUpdateDriverProfile,
  onClaimFare,
  onAcceptIntercityLead,
  onDeclineRequest,
  onCompleteDriverTrip,
  onRefreshRequests,
  onSwitchToPassenger,
  onNavigateSection,
  onTopUpWallet,
  onWithdrawWallet,
  onNotify,
}: DriverModePanelProps) {
  const [counterDrafts, setCounterDrafts] = useState<Record<string, number>>({});
  const [openCounterId, setOpenCounterId] = useState<string | null>(null);
  const [hubOpen, setHubOpen] = useState<DriverHubTab | null>(null);
  const [paymentOpen, setPaymentOpen] = useState<DriverPaymentMethod | null>(null);
  const [driverSubView, setDriverSubView] = useState<'radar' | 'intercity' | 'wallet' | null>(null);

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

  const avatarSrc = docs.liveSelfie || DEFAULT_DRIVER_PHOTO;

  if (hubOpen) {
    return (
      <DriverProfileHub
        profile={driverProfile}
        initialTab={hubOpen}
        onUpdateProfile={onUpdateDriverProfile}
        onBack={() => setHubOpen(null)}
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
        onBack={() => setPaymentOpen(null)}
        onNotify={onNotify}
      />
    );
  }

  if (driverSubView === 'radar') {
    return (
      <DriverCityRadarPanel
        isOnline={isOnline}
        onToggleOnline={onToggleOnline}
        requests={requests}
        cityName={cityName}
        onClaimFare={onClaimFare}
        onDeclineRequest={onDeclineRequest}
        onRefreshRequests={onRefreshRequests}
        onBack={() => setDriverSubView(null)}
      />
    );
  }

  if (driverSubView === 'intercity') {
    return (
      <DriverCityToCityPanel
        selectedCities={selectedIntercityCities}
        commissionPct={commissionPct}
        autoDeductCommission={autoDeductCommission}
        onUpdateSelectedCities={(nextCities) =>
          onUpdateDriverProfile({
            ...driverProfile,
            intercityCities: nextCities,
          })
        }
        onAcceptLead={onAcceptIntercityLead}
        onBack={() => setDriverSubView(null)}
        onNotify={onNotify}
      />
    );
  }

  if (driverSubView === 'wallet') {
    return (
      <DriverWalletPanel
        walletBalance={walletBalance}
        todayEarnings={todayEarnings}
        todayTrips={todayTrips}
        transactions={transactions}
        paymentAccounts={paymentAccounts}
        onTopUp={onTopUpWallet}
        onWithdraw={onWithdrawWallet}
        onOpenPayments={() => {
          setDriverSubView(null);
          setPaymentOpen(paymentAccounts.preferredMethod);
        }}
        onBack={() => setDriverSubView(null)}
        onNotify={onNotify}
      />
    );
  }

  const visibleRequests = requests.filter((r) => r.status !== 'declined');
  const acceptedTrip = requests.find((r) => r.status === 'accepted');

  return (
    <div className="space-y-4">
      {/* Back Arrow to Passenger Mode */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onSwitchToPassenger}
          className="inline-flex min-h-[38px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-900 shadow-sm transition-colors hover:bg-slate-900 hover:text-[#A7F432] cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" strokeWidth={2.5} />
          Passenger Mode
        </button>
        <span className="text-[11px] font-semibold text-slate-500">
          Driver Mode Active
        </span>
      </div>

      {/* Driver Profile Icon with Photo + Quick Menu Below */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3.5">
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setHubOpen('register')}
            className="flex min-w-0 flex-1 items-center gap-3 text-left group cursor-pointer"
          >
            <span className="relative h-13 w-13 shrink-0 overflow-hidden rounded-2xl border-2 border-slate-900 bg-slate-100 shadow-sm">
              <img
                src={avatarSrc}
                alt={driverProfile.fullName || 'Driver profile'}
                className="h-full w-full object-cover"
              />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span className="truncate font-display text-sm font-extrabold text-slate-900 group-hover:underline">
                  {driverProfile.fullName || 'Driver Profile'}
                </span>
                <ShieldCheck
                  className={`h-4 w-4 shrink-0 ${
                    driverProfile.registrationStatus === 'submitted' ||
                    driverProfile.registrationStatus === 'verified'
                      ? 'text-emerald-600'
                      : 'text-amber-500'
                  }`}
                />
              </div>
              <div className="mt-0.5 truncate text-[11px] text-slate-500">
                {driverProfile.vehicleModel || 'Add vehicle'} · {driverProfile.plateNumber || 'Plate'}
              </div>
              <div className="mt-0.5 flex items-center gap-1.5 text-[11px] font-semibold">
                <span className="text-slate-700">{docsCompleted}/5 Docs</span>
                <span aria-hidden="true" className="text-slate-300">·</span>
                <span
                  className={
                    driverProfile.registrationStatus === 'submitted' ||
                    driverProfile.registrationStatus === 'verified'
                      ? 'text-emerald-700'
                      : 'text-amber-700'
                  }
                >
                  {driverProfile.registrationStatus === 'verified'
                    ? 'Verified'
                    : driverProfile.registrationStatus === 'submitted'
                    ? 'Submitted'
                    : 'Complete KYC'}
                </span>
              </div>
            </div>
            <ChevronRight className="h-4 w-4 shrink-0 text-slate-400 group-hover:text-slate-900" />
          </button>

          <button
            type="button"
            onClick={onToggleOnline}
            className={`flex min-h-[40px] items-center gap-1.5 rounded-xl px-3.5 text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              isOnline
                ? 'bg-[#A7F432] text-slate-900 hover:bg-[#95E31F]'
                : 'bg-slate-900 text-white hover:bg-slate-800'
            }`}
          >
            <Power className="h-3.5 w-3.5" />
            {isOnline ? 'Online' : 'Offline'}
          </button>
        </div>

        {/* Driver Quick Services Menu (below profile icon) */}
        <div className="grid grid-cols-2 gap-2 border-t border-slate-100 pt-3 sm:grid-cols-3">
          <button
            type="button"
            onClick={() => setDriverSubView('radar')}
            className="flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-900 bg-slate-900 px-2.5 text-left text-xs font-bold text-[#A7F432] transition-colors hover:bg-slate-800 cursor-pointer"
          >
            <Radar className="h-4 w-4 shrink-0" />
            <span className="truncate">City Radar</span>
          </button>

          <button
            type="button"
            onClick={() => setDriverSubView('intercity')}
            className="flex min-h-[44px] items-center justify-between gap-1 rounded-xl border border-slate-200 bg-slate-50 px-2.5 text-left text-xs font-semibold text-slate-800 transition-colors hover:border-slate-900 hover:bg-white cursor-pointer"
          >
            <span className="flex items-center gap-1.5 min-w-0">
              <Compass className="h-4 w-4 shrink-0 text-slate-700" />
              <span className="truncate">City to City</span>
            </span>
            <span className="rounded bg-slate-200 px-1 py-0.5 font-mono text-[9px] font-bold text-slate-800 shrink-0">
              {selectedIntercityCities.length}/5
            </span>
          </button>

          <button
            type="button"
            onClick={() => onNavigateSection('freight')}
            className="flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-2.5 text-left text-xs font-semibold text-slate-800 transition-colors hover:border-slate-900 hover:bg-white cursor-pointer"
          >
            <Truck className="h-4 w-4 shrink-0 text-slate-700" />
            <span className="truncate">Courier</span>
          </button>

          <button
            type="button"
            onClick={() => setDriverSubView('wallet')}
            className="flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-2.5 text-left text-xs font-semibold text-slate-800 transition-colors hover:border-slate-900 hover:bg-white cursor-pointer"
          >
            <Wallet className="h-4 w-4 shrink-0 text-slate-700" />
            <span className="truncate">Wallet · {formatINR(walletBalance)}</span>
          </button>

          <button
            type="button"
            onClick={() => setHubOpen('support')}
            className="flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-2.5 text-left text-xs font-semibold text-slate-800 transition-colors hover:border-slate-900 hover:bg-white cursor-pointer"
          >
            <Headphones className="h-4 w-4 shrink-0 text-slate-700" />
            <span className="truncate">Support</span>
          </button>

          <button
            type="button"
            onClick={() => setHubOpen('support')}
            className="flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-2.5 text-left text-xs font-semibold text-slate-800 transition-colors hover:border-slate-900 hover:bg-white cursor-pointer"
          >
            <MessageSquare className="h-4 w-4 shrink-0 text-slate-700" />
            <span className="truncate">SMS</span>
          </button>
        </div>

        {/* Driver Payment Methods: EasyPaisa, JazzCash, Cash, Bank */}
        <div className="space-y-2 border-t border-slate-100 pt-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
              Payment Methods
            </span>
            <button
              type="button"
              onClick={() => setPaymentOpen(paymentAccounts.preferredMethod)}
              className="text-[11px] font-bold text-slate-900 underline-offset-4 hover:underline cursor-pointer"
            >
              Manage
            </button>
          </div>
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
            {DRIVER_PAYMENT_OPTIONS.map((opt) => {
              const isPreferred = paymentAccounts.preferredMethod === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setPaymentOpen(opt.id)}
                  className={`flex min-h-[52px] flex-col items-start justify-center rounded-xl border px-2.5 py-2 text-left transition-colors cursor-pointer ${
                    isPreferred
                      ? 'border-slate-900 bg-slate-900 text-white'
                      : 'border-slate-200 bg-slate-50 text-slate-800 hover:border-slate-900 hover:bg-white'
                  }`}
                >
                  <div className="flex w-full items-center justify-between gap-1">
                    <span
                      className={
                        isPreferred ? 'text-[#A7F432]' : opt.accentText
                      }
                    >
                      {getDriverPaymentIcon(opt.id, 'h-3.5 w-3.5')}
                    </span>
                    {isPreferred && (
                      <Check
                        className="h-3 w-3 shrink-0 text-[#A7F432]"
                        strokeWidth={3}
                      />
                    )}
                  </div>
                  <span className="mt-1 truncate w-full text-[11px] font-bold leading-tight">
                    {opt.label}
                  </span>
                  <span
                    className={`truncate w-full text-[9px] leading-tight ${
                      isPreferred ? 'text-slate-300' : 'text-slate-500'
                    }`}
                  >
                    {getMethodStatusSummary(opt.id, paymentAccounts)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <button
          type="button"
          onClick={() => setHubOpen('register')}
          className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-3 text-xs font-bold text-[#A7F432] transition-colors hover:bg-slate-800 cursor-pointer"
        >
          <FileCheck2 className="h-4 w-4" />
          Online Registration · CNIC, License, Vehicle &amp; Live Selfie ({docsCompleted}/5)
        </button>

        {/* Auto-Commission Deduction Switch */}
        <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5">
          <div className="min-w-0">
            <div className="text-xs font-bold text-slate-900">
              Auto Commission ({commissionPct}%)
            </div>
            <div className="mt-0.5 text-[11px] text-slate-500">
              {autoDeductCommission
                ? `Ride uthane par ${commissionPct}% fee khud cut kar Company Khata (${formatINR(companyBalance)}) mein jama hogi.`
                : 'Auto-cut off hai — manual settlement active.'}
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={autoDeductCommission}
            onClick={onToggleAutoCommission}
            className={`relative h-6 w-11 shrink-0 rounded-full transition-colors cursor-pointer ${
              autoDeductCommission ? 'bg-slate-900' : 'bg-slate-300'
            }`}
          >
            <span
              className={`absolute top-0.5 h-5 w-5 rounded-full transition-all ${
                autoDeductCommission ? 'left-5 bg-[#A7F432]' : 'left-0.5 bg-white'
              }`}
            />
          </button>
        </div>

        {/* Clean 3-column metrics strip */}
        <div className="grid grid-cols-3 gap-2 border-t border-slate-100 pt-3">
          <div>
            <div className="text-[11px] font-medium text-slate-500">Today</div>
            <div className="mt-0.5 font-mono text-base font-bold tabular-nums text-slate-900">
              {formatINR(todayEarnings)}
            </div>
          </div>
          <div>
            <div className="text-[11px] font-medium text-slate-500">Trips</div>
            <div className="mt-0.5 font-mono text-base font-bold tabular-nums text-slate-900">
              {todayTrips}
            </div>
          </div>
          <div>
            <div className="text-[11px] font-medium text-slate-500">Rating</div>
            <div className="mt-0.5 flex items-center gap-1 font-mono text-base font-bold tabular-nums text-slate-900">
              <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
              4.92
            </div>
          </div>
        </div>
      </div>

      {/* Currently Accepted Driver Trip */}
      {acceptedTrip && (
        <div className="rounded-2xl border border-slate-900 bg-slate-900 p-4 text-white">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="text-[11px] font-semibold text-[#A7F432]">
                Active Trip Claimed
              </div>
              <h3 className="mt-1 font-display text-base font-bold">
                {acceptedTrip.pickupName} → {acceptedTrip.dropName}
              </h3>
              <p className="mt-0.5 text-xs text-slate-300">
                {acceptedTrip.riderName} · {acceptedTrip.distanceKm} km ·{' '}
                <span>{formatDriverPaymentLabel(acceptedTrip.paymentMethod)}</span>
              </p>
              {acceptedTrip.commissionDeducted != null && acceptedTrip.commissionDeducted > 0 && (
                <p className="mt-1 text-[11px] font-semibold text-[#A7F432]">
                  Commission paid to Company Khata: -{formatINR(acceptedTrip.commissionDeducted)}
                </p>
              )}
            </div>
            <div className="font-mono text-xl font-bold tabular-nums text-[#A7F432]">
              {formatINR(acceptedTrip.myBidFare ?? acceptedTrip.offeredFare)}
            </div>
          </div>

          <button
            type="button"
            onClick={() => onCompleteDriverTrip(acceptedTrip.id)}
            className="mt-4 min-h-[44px] w-full rounded-xl bg-[#A7F432] px-4 text-sm font-bold text-slate-900 transition-colors hover:bg-[#95E31F] cursor-pointer"
          >
            Complete Trip &amp; Credit {formatINR(acceptedTrip.myBidFare ?? acceptedTrip.offeredFare)}
          </button>
        </div>
      )}

      {/* Cancellation Penalty & 2005+ Model Notice Banner */}
      <div className="rounded-2xl border border-amber-200 bg-amber-50/80 p-3 text-xs text-amber-900 space-y-1">
        <div className="flex items-center justify-between font-bold">
          <span>⚠️ Driver Policy &amp; Cancellation Warning</span>
          <span className="text-[10px] bg-amber-200 px-1.5 py-0.5 rounded text-amber-900">Model 2005+</span>
        </div>
        <p className="text-[11px]">
          Ride accept karne ke baad be-waja cancel karne par <strong>Rs. 200 jurmana (penalty)</strong> lag sakta hai aur account suspension warning milti hai. Gadi Model 2005 ya is se latest honi chahiye.
        </p>
      </div>

      {/* Incoming Rider Requests */}
      <div className="flex items-center justify-between px-0.5">
        <h3 className="font-display text-sm font-bold text-slate-900">
          Live Fare Requests ({isOnline ? visibleRequests.length : 0})
        </h3>
        {isOnline && (
          <button
            type="button"
            onClick={onRefreshRequests}
            className="text-xs font-semibold text-slate-600 hover:text-slate-900 underline-offset-4 hover:underline cursor-pointer"
          >
            Load new requests
          </button>
        )}
      </div>

      {!isOnline ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-5 py-8 text-center">
          <p className="text-sm font-semibold text-slate-800">You are currently offline</p>
          <p className="mt-1 text-xs text-slate-500">
            Switch Online to start claiming rides and freight transport requests.
          </p>
          <button
            type="button"
            onClick={onToggleOnline}
            className="mt-4 min-h-[42px] rounded-xl bg-[#A7F432] px-5 text-xs font-bold text-slate-900 hover:bg-[#95E31F] cursor-pointer"
          >
            Go Online Now
          </button>
        </div>
      ) : visibleRequests.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-5 py-8 text-center">
          <p className="text-sm font-semibold text-slate-800">No open requests right now</p>
          <button
            type="button"
            onClick={onRefreshRequests}
            className="mt-3 min-h-[40px] rounded-xl bg-slate-900 px-4 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
          >
            Refresh Requests
          </button>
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
                className="rounded-2xl border border-slate-200 bg-white p-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                      <span className="font-semibold text-slate-900">{req.riderName}</span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-0.5 text-slate-700">
                        <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                        {req.riderRating}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{vehicle.name}</span>
                    </div>
                    <div className="mt-2 space-y-1 text-xs">
                      <div className="font-semibold text-slate-900">
                        {req.pickupName} → {req.dropName}
                      </div>
                      <div className="font-mono text-[11px] tabular-nums text-slate-500">
                        {req.distanceKm} km trip · {req.pickupAwayKm} km away ·{' '}
                        <span className="font-sans font-semibold text-slate-700">
                          {formatDriverPaymentLabel(req.paymentMethod)}
                        </span>
                      </div>
                    </div>
                    {req.cargoLabel && (
                      <p className="mt-1.5 text-xs font-medium text-slate-700">
                        {req.cargoLabel}
                      </p>
                    )}
                    {req.note && (
                      <p className="mt-1 text-xs text-slate-500">“{req.note}”</p>
                    )}
                  </div>

                  <div className="text-right shrink-0">
                    <div className="font-mono text-lg font-bold tabular-nums text-slate-900">
                      {formatINR(req.offeredFare)}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Est. {formatINR(req.recommendedFare)}
                    </div>
                    {autoDeductCommission && (
                      <div className="mt-0.5 font-mono text-[10px] font-semibold text-amber-700">
                        Fee: -{formatINR(Math.round((req.offeredFare * commissionPct) / 100))}
                      </div>
                    )}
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
                      className="min-h-[42px] rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
                    >
                      Bid Higher
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeclineRequest(req.id)}
                      aria-label="Skip request"
                      className="flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-xl border border-slate-200 text-slate-500 hover:border-red-200 hover:bg-red-50 hover:text-red-600 cursor-pointer"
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
