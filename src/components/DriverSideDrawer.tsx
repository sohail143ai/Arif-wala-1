import { useEffect, useState } from 'react';
import {
  ArrowRight,
  Bell,
  Check,
  ChevronDown,
  ChevronRight,
  Compass,
  FileCheck2,
  Globe2,
  Headphones,
  Info,
  ListFilter,
  LocateFixed,
  LogOut,
  MapPin,
  MessageSquare,
  Moon,
  Navigation,
  Power,
  Radar,
  RefreshCw,
  ShieldCheck,
  Sun,
  SunMoon,
  Truck,
  Volume2,
  Wallet,
  X,
} from 'lucide-react';
import {
  DriverPaymentAccounts,
  DriverPaymentMethod,
  DriverRegistrationData,
} from '../types/ride';
import { formatINR } from '../utils/fare';
import {
  DRIVER_PAYMENT_OPTIONS,
  getDriverPaymentIcon,
  getMethodStatusSummary,
} from './DriverPaymentsPanel';
import { DriverHubTab } from './DriverProfileHub';
import defaultDriverPhoto from '../assets/images/driver_avatar_1_1797943695805.jpg';

const DEFAULT_DRIVER_PHOTO = defaultDriverPhoto;

export type DriverPageView = 'home' | 'radar' | 'intercity' | 'wallet';
export type DriverThemeMode = 'auto' | 'light' | 'dark';

interface DriverSideDrawerProps {
  open: boolean;
  onClose: () => void;
  activeView: DriverPageView;
  activeHub: DriverHubTab | null;
  activePayment: DriverPaymentMethod | null;
  onSelectView: (view: DriverPageView) => void;
  onOpenHub: (tab: DriverHubTab) => void;
  onOpenPayment: (method: DriverPaymentMethod) => void;
  onOpenFreight: () => void;
  onSwitchToPassenger: () => void;
  onOpenTafseel?: () => void;
  isOnline: boolean;
  onToggleOnline: () => void;
  driverProfile: DriverRegistrationData;
  paymentAccounts: DriverPaymentAccounts;
  selectedCitiesCount: number;
  walletBalance: number;
  onRefreshRequests: () => void;
  liveTracking: boolean;
  onStartLiveGps: () => void;
  onStopLiveGps: () => void;
  themeMode: DriverThemeMode;
  resolvedDark: boolean;
  onChangeThemeMode: (mode: DriverThemeMode) => void;
  currentCityLabel?: string;
  onOpenCityMenu: () => void;
  authEmail?: string | null;
  onSignOut?: () => void;
  onNotify: (msg: string) => void;
}

export function DriverSideDrawer({
  open,
  onClose,
  activeView,
  activeHub,
  activePayment,
  onSelectView,
  onOpenHub,
  onOpenPayment,
  onOpenFreight,
  onSwitchToPassenger,
  onOpenTafseel,
  isOnline,
  onToggleOnline,
  driverProfile,
  paymentAccounts,
  selectedCitiesCount,
  walletBalance,
  onRefreshRequests,
  liveTracking,
  onStartLiveGps,
  onStopLiveGps,
  themeMode,
  resolvedDark,
  onChangeThemeMode,
  currentCityLabel,
  onOpenCityMenu,
  authEmail,
  onSignOut,
  onNotify,
}: DriverSideDrawerProps) {
  const [paymentsExpanded, setPaymentsExpanded] = useState(false);
  const [soundOn, setSoundOn] = useState(true);
  const [notifsOn, setNotifsOn] = useState(true);
  const [navApp, setNavApp] = useState<'osm' | 'osmand'>('osm');
  const [driverLang, setDriverLang] = useState<'en' | 'ur' | 'pa'>('ur');

  useEffect(() => {
    if (!open) return;
    const handleKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  const docs = driverProfile.documents;
  const docsCompleted = [
    Boolean(docs.cnicFront && docs.cnicBack),
    Boolean(docs.licenseFront && docs.licenseBack),
    Boolean(docs.vehiclePhotoFront && docs.vehiclePhotoSide),
    Boolean(docs.vehicleDocument),
    Boolean(docs.liveSelfie),
  ].filter(Boolean).length;

  const avatarSrc = docs.liveSelfie || DEFAULT_DRIVER_PHOTO;

  const driverPages: Array<{
    id: string;
    label: string;
    meta?: string;
    Icon: typeof ListFilter;
    active: boolean;
    onClick: () => void;
  }> = [
    {
      id: 'home',
      label: 'Live Requests',
      Icon: ListFilter,
      active: activeView === 'home' && !activeHub && !activePayment,
      onClick: () => {
        onSelectView('home');
        onClose();
      },
    },
    {
      id: 'radar',
      label: 'City Radar',
      meta: 'Punjab',
      Icon: Radar,
      active: activeView === 'radar' && !activeHub && !activePayment,
      onClick: () => {
        onSelectView('radar');
        onClose();
      },
    },
    {
      id: 'intercity',
      label: 'City to City',
      meta: `${selectedCitiesCount}/5`,
      Icon: Compass,
      active: activeView === 'intercity' && !activeHub && !activePayment,
      onClick: () => {
        onSelectView('intercity');
        onClose();
      },
    },
    {
      id: 'wallet',
      label: 'Driver Wallet',
      meta: formatINR(walletBalance),
      Icon: Wallet,
      active: activeView === 'wallet' && !activeHub && !activePayment,
      onClick: () => {
        onSelectView('wallet');
        onClose();
      },
    },
    {
      id: 'freight',
      label: 'Courier & Freight',
      Icon: Truck,
      active: false,
      onClick: () => {
        onOpenFreight();
        onClose();
      },
    },
  ];

  const preferredLabel =
    DRIVER_PAYMENT_OPTIONS.find((o) => o.id === paymentAccounts.preferredMethod)
      ?.label ?? 'Cash';

  return (
    <div
      className={`fixed inset-0 z-50 transition-opacity duration-200 ${
        open ? 'pointer-events-auto opacity-100' : 'pointer-events-none opacity-0'
      }`}
      aria-hidden={!open}
    >
      {/* Backdrop */}
      <button
        type="button"
        aria-label="Close driver menu"
        onClick={onClose}
        className="absolute inset-0 bg-slate-950/45 backdrop-blur-[2px] cursor-pointer"
      />

      {/* Slide-out Driver Side Drawer */}
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Driver menu and settings"
        className={`relative z-10 flex h-full w-[308px] max-w-[88vw] flex-col bg-white text-slate-900 shadow-2xl transition-transform duration-200 ease-out motion-reduce:transition-none dark:bg-neutral-950 dark:text-neutral-100 ${
          open ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Drawer Header: Driver Profile */}
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-4 dark:border-neutral-800">
          <button
            type="button"
            onClick={() => {
              onOpenHub('register');
              onClose();
            }}
            className="flex min-w-0 flex-1 items-center gap-3 text-left transition-opacity hover:opacity-80 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
          >
            <span className="h-12 w-12 shrink-0 overflow-hidden rounded-full bg-slate-100 ring-1 ring-slate-200 dark:bg-neutral-800 dark:ring-neutral-700">
              <img
                src={avatarSrc}
                alt={driverProfile.fullName || 'Driver'}
                className="h-full w-full object-cover"
              />
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-1.5">
                <span className="truncate font-display text-sm font-bold text-slate-900 dark:text-white">
                  {driverProfile.fullName || 'Driver Profile'}
                </span>
                <ShieldCheck
                  className={`h-3.5 w-3.5 shrink-0 ${
                    driverProfile.registrationStatus === 'verified' ||
                    driverProfile.registrationStatus === 'submitted'
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-amber-500'
                  }`}
                />
              </span>
              <span className="mt-0.5 block truncate text-xs text-slate-500 dark:text-neutral-400">
                {driverProfile.vehicleModel || 'Add vehicle'} ·{' '}
                {driverProfile.plateNumber || 'Plate'}
              </span>
              <span className="mt-0.5 block text-[11px] font-medium text-slate-600 dark:text-neutral-300">
                {docsCompleted}/5 Docs ·{' '}
                {driverProfile.registrationStatus === 'verified'
                  ? 'Verified'
                  : driverProfile.registrationStatus === 'submitted'
                  ? 'Submitted'
                  : 'Complete KYC'}
              </span>
              {authEmail && (
                <span className="mt-0.5 block truncate text-[10px] text-slate-400 dark:text-neutral-500">
                  {authEmail}
                </span>
              )}
            </span>
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close driver menu"
            className="ml-2 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-white cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Ordered List of Driver Pages & Settings */}
        <div className="panel-scroll flex-1 overflow-y-auto px-2 py-3">
          {/* Group 1: Driver Pages */}
          <div className="space-y-0.5">
            {driverPages.map(({ id, label, meta, Icon, active, onClick }) => (
              <button
                key={id}
                type="button"
                onClick={onClick}
                className={`flex min-h-[46px] w-full items-center justify-between gap-3 rounded-xl px-3 text-sm transition-colors cursor-pointer ${
                  active
                    ? 'bg-slate-100 font-bold text-slate-900 dark:bg-neutral-800 dark:text-white'
                    : 'font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-900 dark:text-neutral-300 dark:hover:bg-neutral-900 dark:hover:text-white'
                }`}
              >
                <span className="flex items-center gap-3 whitespace-nowrap">
                  <span
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                      active
                        ? 'bg-[#A7F432] text-slate-900'
                        : 'bg-slate-100 text-slate-600 dark:bg-neutral-800 dark:text-neutral-300'
                    }`}
                  >
                    <Icon className="h-4 w-4" strokeWidth={active ? 2.4 : 2} />
                  </span>
                  <span>{label}</span>
                </span>
                {meta ? (
                  <span className="font-mono text-xs font-semibold tabular-nums text-slate-600 dark:text-neutral-400">
                    {meta}
                  </span>
                ) : (
                  <ChevronRight className="h-4 w-4 shrink-0 text-slate-400 dark:text-neutral-500" />
                )}
              </button>
            ))}
          </div>

          <hr className="my-3 border-slate-100 dark:border-neutral-800" />

          {/* Group 2: Driver Controls & Settings */}
          <div className="px-3 pb-1.5 text-xs font-semibold text-slate-500 dark:text-neutral-400">
            Driver settings
          </div>

          {/* Theme Mode: Auto (Day Light / Night Dark), Light, Dark */}
          <div className="mx-1 mb-2 rounded-xl border border-slate-200 bg-slate-50 p-2.5 dark:border-neutral-800 dark:bg-neutral-900">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-800 dark:text-neutral-200">
              <span>Screen Mode</span>
              <span className="text-[11px] font-medium text-slate-500 dark:text-neutral-400">
                {themeMode === 'auto'
                  ? resolvedDark
                    ? 'Auto · Night'
                    : 'Auto · Day'
                  : themeMode === 'dark'
                  ? 'Dark'
                  : 'Light'}
              </span>
            </div>
            <div className="mt-2 grid grid-cols-3 gap-1 rounded-lg bg-slate-200/70 p-1 dark:bg-neutral-950">
              {(
                [
                  { id: 'auto' as DriverThemeMode, label: 'Auto', Icon: SunMoon },
                  { id: 'light' as DriverThemeMode, label: 'Light', Icon: Sun },
                  { id: 'dark' as DriverThemeMode, label: 'Dark', Icon: Moon },
                ] as const
              ).map(({ id, label, Icon }) => {
                const selected = themeMode === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      onChangeThemeMode(id);
                      onNotify(
                        id === 'auto'
                          ? 'Auto mode on: Day Light, Night Dark (6 PM–6 AM)'
                          : id === 'dark'
                          ? 'Dark mode active'
                          : 'Light mode active'
                      );
                    }}
                    className={`flex min-h-[34px] items-center justify-center gap-1 rounded-md text-xs font-bold transition-colors cursor-pointer ${
                      selected
                        ? 'bg-[#A7F432] text-slate-950 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900 dark:text-neutral-400 dark:hover:text-white'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>
            <p className="mt-1.5 text-[10px] text-slate-500 dark:text-neutral-400">
              {themeMode === 'auto'
                ? 'Din mein White (6 AM–6 PM), Raat mein Black (6 PM–6 AM).'
                : themeMode === 'dark'
                ? 'Hamesha Dark / Black screen rahegi.'
                : 'Hamesha Light / White screen rahegi.'}
            </p>
          </div>

          <div className="space-y-0.5">
            {/* Pakistan Cities, Gaon, Mohalla & Gali Selector */}
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenCityMenu();
              }}
              className="flex min-h-[46px] w-full items-center justify-between gap-3 rounded-xl px-3 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 dark:text-neutral-200 dark:hover:bg-neutral-900 dark:hover:text-white cursor-pointer"
            >
              <span className="flex items-center gap-3 whitespace-nowrap">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#01411C]/10 text-[#01411C] dark:bg-[#A7F432]/15 dark:text-[#A7F432]">
                  <MapPin className="h-4 w-4" />
                </span>
                <span>City, Gaon &amp; Area</span>
              </span>
              <span className="flex items-center gap-1 text-xs font-semibold text-slate-600 dark:text-neutral-400 max-w-[100px]">
                <span className="truncate">{currentCityLabel || 'Pakistan'}</span>
                <ChevronRight className="h-4 w-4 shrink-0 text-slate-400 dark:text-neutral-500" />
              </span>
            </button>

            {/* 1. Online / Offline Duty */}
            <button
              type="button"
              role="switch"
              aria-checked={isOnline}
              onClick={onToggleOnline}
              className="flex min-h-[46px] w-full items-center justify-between gap-3 rounded-xl px-3 text-sm font-medium text-slate-700 transition-colors dark:text-neutral-200 dark:hover:bg-neutral-900 dark:hover:text-white cursor-pointer"
            >
              <span className="flex items-center gap-3 whitespace-nowrap">
                <span
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                    isOnline
                      ? 'bg-[#A7F432] text-slate-900'
                      : 'bg-slate-100 text-slate-600 dark:bg-neutral-800 dark:text-neutral-300'
                  }`}
                >
                  <Power className="h-4 w-4" />
                </span>
                <span>{isOnline ? 'Online (Receiving)' : 'Offline Duty'}</span>
              </span>
              <span
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                  isOnline ? 'bg-slate-900 dark:bg-neutral-700' : 'bg-slate-300 dark:bg-neutral-700'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full transition-transform ${
                    isOnline
                      ? 'translate-x-6 bg-[#A7F432]'
                      : 'translate-x-1 bg-white'
                  }`}
                />
              </span>
            </button>

            {/* 2. Payment Methods Accordion */}
            <div>
              <button
                type="button"
                onClick={() => setPaymentsExpanded((v) => !v)}
                aria-expanded={paymentsExpanded}
                className={`flex min-h-[46px] w-full items-center justify-between gap-3 rounded-xl px-3 text-sm transition-colors cursor-pointer ${
                  activePayment
                    ? 'bg-slate-100 font-bold text-slate-900 dark:bg-neutral-800 dark:text-white'
                    : 'font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-900 dark:text-neutral-300 dark:hover:bg-neutral-900 dark:hover:text-white'
                }`}
              >
                <span className="flex items-center gap-3 whitespace-nowrap">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600 dark:bg-neutral-800 dark:text-neutral-300">
                    {getDriverPaymentIcon(
                      paymentAccounts.preferredMethod,
                      'h-4 w-4'
                    )}
                  </span>
                  <span>Payment Methods</span>
                </span>
                <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-neutral-400">
                  <span className="whitespace-nowrap">{preferredLabel}</span>
                  <ChevronDown
                    className={`h-4 w-4 text-slate-400 dark:text-neutral-500 transition-transform ${
                      paymentsExpanded ? 'rotate-180' : ''
                    }`}
                  />
                </span>
              </button>

              {paymentsExpanded && (
                <div className="ml-4 mr-1 mt-1 mb-2 space-y-1 border-l border-slate-200 pl-3 dark:border-neutral-800">
                  {DRIVER_PAYMENT_OPTIONS.map((opt) => {
                    const isPreferred =
                      paymentAccounts.preferredMethod === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          onOpenPayment(opt.id);
                          onClose();
                        }}
                        className={`flex min-h-[44px] w-full items-center justify-between gap-2 rounded-lg px-2.5 text-left text-xs transition-colors cursor-pointer ${
                          isPreferred
                            ? 'bg-slate-900 font-bold text-[#A7F432] dark:bg-neutral-800'
                            : 'font-medium text-slate-700 hover:bg-slate-100 dark:text-neutral-300 dark:hover:bg-neutral-900 dark:hover:text-white'
                        }`}
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <span className="shrink-0">
                            {getDriverPaymentIcon(opt.id, 'h-3.5 w-3.5')}
                          </span>
                          <span className="min-w-0">
                            <span className="block truncate">{opt.label}</span>
                            <span
                              className={`block truncate text-[10px] font-normal ${
                                isPreferred ? 'text-slate-300' : 'text-slate-500 dark:text-neutral-400'
                              }`}
                            >
                              {getMethodStatusSummary(opt.id, paymentAccounts)}
                            </span>
                          </span>
                        </span>
                        {isPreferred ? (
                          <Check className="h-3.5 w-3.5 shrink-0" strokeWidth={3} />
                        ) : (
                          <ArrowRight className="h-3 w-3 shrink-0 opacity-60" />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* 3. Online Registration & Documents (KYC) */}
            <button
              type="button"
              onClick={() => {
                onOpenHub('register');
                onClose();
              }}
              className={`flex min-h-[46px] w-full items-center justify-between gap-3 rounded-xl px-3 text-sm transition-colors cursor-pointer ${
                activeHub === 'register'
                  ? 'bg-slate-100 font-bold text-slate-900 dark:bg-neutral-800 dark:text-white'
                  : 'font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-900 dark:text-neutral-300 dark:hover:bg-neutral-900 dark:hover:text-white'
              }`}
            >
              <span className="flex items-center gap-3 whitespace-nowrap">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600 dark:bg-neutral-800 dark:text-neutral-300">
                  <FileCheck2 className="h-4 w-4" />
                </span>
                <span>Online Registration</span>
              </span>
              <span className="font-mono text-xs font-semibold tabular-nums text-slate-600 dark:text-neutral-400">
                {docsCompleted}/5
              </span>
            </button>

            {/* 5. Refresh Ride Requests */}
            <button
              type="button"
              onClick={() => {
                onRefreshRequests();
                onNotify('Ride requests refreshed');
                onClose();
              }}
              className="flex min-h-[46px] w-full items-center justify-between gap-3 rounded-xl px-3 text-sm font-medium text-slate-700 transition-colors dark:text-neutral-200 dark:hover:bg-neutral-900 dark:hover:text-white cursor-pointer"
            >
              <span className="flex items-center gap-3 whitespace-nowrap">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600 dark:bg-neutral-800 dark:text-neutral-300">
                  <RefreshCw className="h-4 w-4" />
                </span>
                <span>Refresh Requests</span>
              </span>
              <ChevronRight className="h-4 w-4 shrink-0 text-slate-400 dark:text-neutral-500" />
            </button>

            {/* 6. Live GPS Tracking */}
            <button
              type="button"
              onClick={() => {
                if (liveTracking) {
                  onStopLiveGps();
                } else {
                  onStartLiveGps();
                }
                onClose();
              }}
              className="flex min-h-[46px] w-full items-center justify-between gap-3 rounded-xl px-3 text-sm font-medium text-slate-700 transition-colors dark:text-neutral-200 dark:hover:bg-neutral-900 dark:hover:text-white cursor-pointer"
            >
              <span className="flex items-center gap-3 whitespace-nowrap">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600 dark:bg-neutral-800 dark:text-neutral-300">
                  <LocateFixed className="h-4 w-4" />
                </span>
                <span>{liveTracking ? 'Stop Live GPS' : 'Track Live GPS'}</span>
              </span>
              <span className="text-xs font-medium text-slate-500 dark:text-neutral-400">
                {liveTracking ? 'On' : 'Off'}
              </span>
            </button>

            {/* 7. Support */}
            <button
              type="button"
              onClick={() => {
                onOpenHub('support');
                onClose();
              }}
              className={`flex min-h-[46px] w-full items-center justify-between gap-3 rounded-xl px-3 text-sm transition-colors cursor-pointer ${
                activeHub === 'support'
                  ? 'bg-slate-100 font-bold text-slate-900 dark:bg-neutral-800 dark:text-white'
                  : 'font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-900 dark:text-neutral-300 dark:hover:bg-neutral-900 dark:hover:text-white'
              }`}
            >
              <span className="flex items-center gap-3 whitespace-nowrap">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600 dark:bg-neutral-800 dark:text-neutral-300">
                  <Headphones className="h-4 w-4" />
                </span>
                <span>Support</span>
              </span>
              <ChevronRight className="h-4 w-4 shrink-0 text-slate-400 dark:text-neutral-500" />
            </button>

            {/* 8. Sound & Notifications */}
            <button
              type="button"
              role="switch"
              aria-checked={soundOn}
              onClick={() => {
                setSoundOn((v) => !v);
                onNotify(soundOn ? 'Sound muted' : 'Sound alerts enabled');
              }}
              className="flex min-h-[44px] w-full items-center justify-between gap-3 rounded-xl px-3 text-sm font-medium text-slate-700 dark:text-neutral-200 dark:hover:bg-neutral-900 cursor-pointer"
            >
              <span className="flex items-center gap-3 whitespace-nowrap">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600 dark:bg-neutral-800 dark:text-neutral-300">
                  <Volume2 className="h-4 w-4" />
                </span>
                <span>Ride Alert Sound</span>
              </span>
              <span className="text-xs font-bold text-slate-600 dark:text-[#A7F432]">
                {soundOn ? 'On' : 'Off'}
              </span>
            </button>

            <button
              type="button"
              role="switch"
              aria-checked={notifsOn}
              onClick={() => {
                setNotifsOn((v) => !v);
                onNotify(notifsOn ? 'Notifications paused' : 'Notifications enabled');
              }}
              className="flex min-h-[44px] w-full items-center justify-between gap-3 rounded-xl px-3 text-sm font-medium text-slate-700 dark:text-neutral-200 dark:hover:bg-neutral-900 cursor-pointer"
            >
              <span className="flex items-center gap-3 whitespace-nowrap">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600 dark:bg-neutral-800 dark:text-neutral-300">
                  <Bell className="h-4 w-4" />
                </span>
                <span>Notifications</span>
              </span>
              <span className="text-xs font-bold text-slate-600 dark:text-[#A7F432]">
                {notifsOn ? 'On' : 'Off'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                const next = navApp === 'osm' ? 'osmand' : 'osm';
                setNavApp(next);
                onNotify(`Navigation map: ${next === 'osm' ? 'OpenStreetMap' : 'OsmAnd'}`);
              }}
              className="flex min-h-[44px] w-full items-center justify-between gap-3 rounded-xl px-3 text-sm font-medium text-slate-700 dark:text-neutral-200 dark:hover:bg-neutral-900 cursor-pointer"
            >
              <span className="flex items-center gap-3 whitespace-nowrap">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600 dark:bg-neutral-800 dark:text-neutral-300">
                  <Navigation className="h-4 w-4" />
                </span>
                <span>Navigation Map</span>
              </span>
              <span className="text-xs font-bold text-slate-600 dark:text-neutral-300">
                {navApp === 'osm' ? 'OpenStreetMap' : 'OsmAnd'}
              </span>
            </button>

            <div className="flex min-h-[44px] items-center justify-between gap-2 rounded-xl px-3">
              <span className="flex items-center gap-3 text-sm font-medium text-slate-700 dark:text-neutral-200">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600 dark:bg-neutral-800 dark:text-neutral-300">
                  <Globe2 className="h-4 w-4" />
                </span>
                <span>Language</span>
              </span>
              <div className="flex gap-1 rounded-lg bg-slate-100 p-0.5 dark:bg-neutral-800">
                {(['en', 'ur', 'pa'] as const).map((l) => (
                  <button
                    key={l}
                    type="button"
                    onClick={() => {
                      setDriverLang(l);
                      onNotify(`Language: ${l === 'en' ? 'English' : l === 'ur' ? 'Urdu' : 'Punjabi'}`);
                    }}
                    className={`rounded-md px-2 py-1 text-[10px] font-bold uppercase cursor-pointer ${
                      driverLang === l
                        ? 'bg-[#A7F432] text-slate-950'
                        : 'text-slate-600 dark:text-neutral-400'
                    }`}
                  >
                    {l}
                  </button>
                ))}
              </div>
            </div>

            {/* 9. SMS Alerts */}
            <button
              type="button"
              onClick={() => {
                onOpenHub('support');
                onClose();
              }}
              className="flex min-h-[46px] w-full items-center justify-between gap-3 rounded-xl px-3 text-sm font-medium text-slate-700 transition-colors dark:text-neutral-200 dark:hover:bg-neutral-900 dark:hover:text-white cursor-pointer"
            >
              <span className="flex items-center gap-3 whitespace-nowrap">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600 dark:bg-neutral-800 dark:text-neutral-300">
                  <MessageSquare className="h-4 w-4" />
                </span>
                <span>SMS &amp; Alerts</span>
              </span>
              <ChevronRight className="h-4 w-4 shrink-0 text-slate-400 dark:text-neutral-500" />
            </button>

            {/* 10. App Ki Puri Tafseel */}
            {onOpenTafseel && (
              <button
                type="button"
                onClick={() => {
                  onOpenTafseel();
                  onClose();
                }}
                className="flex min-h-[46px] w-full items-center justify-between gap-3 rounded-xl px-3 text-sm font-semibold text-emerald-800 transition-colors hover:bg-emerald-50 dark:text-emerald-300 dark:hover:bg-neutral-900 cursor-pointer"
              >
                <span className="flex items-center gap-3 whitespace-nowrap">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-400">
                    <Info className="h-4 w-4" />
                  </span>
                  <span>App Ki Puri Tafseel</span>
                </span>
                <ChevronRight className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
              </button>
            )}
          </div>
        </div>

        {/* App Name & Tafseel Badge */}
        <div className="border-t border-slate-100 bg-slate-50/70 px-4 py-2.5 dark:border-neutral-800 dark:bg-neutral-900/60">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-[#0F172A] shadow-xs">
                <img
                  src="/assets/aistudio/Screenshot_2026-12-22-17-06-02-14_ae33c6f1cf6771e633bcb779de95c7e0_19cbf66b.jpg"
                  alt="Arifwala PK"
                  className="h-full w-full scale-110 object-cover"
                />
              </span>
              <span className="font-display text-xs font-extrabold text-slate-900 dark:text-white">
                Arifwala PK
              </span>
            </div>
            {onOpenTafseel && (
              <button
                type="button"
                onClick={() => {
                  onOpenTafseel();
                  onClose();
                }}
                className="rounded-lg bg-emerald-100 px-2 py-1 text-[11px] font-bold text-emerald-800 hover:bg-emerald-200 dark:bg-emerald-950 dark:text-emerald-300 cursor-pointer"
              >
                Tafseel
              </button>
            )}
          </div>
        </div>

        {/* Bottom Pinned Switch: Passenger Mode & Sign Out */}
        <div className="border-t border-slate-200 bg-white p-4 space-y-2 dark:border-neutral-800 dark:bg-neutral-950">
          <button
            type="button"
            onClick={() => {
              onSwitchToPassenger();
              onClose();
            }}
            className="flex min-h-[46px] w-full items-center justify-center rounded-xl bg-[#A7F432] px-4 font-display text-sm font-extrabold text-slate-900 transition-colors hover:bg-[#95E31F] active:scale-[0.98] cursor-pointer"
          >
            Passenger mode
          </button>
          {onSignOut && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onSignOut();
              }}
              className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 text-xs font-bold text-slate-700 transition-colors hover:bg-red-50 hover:text-red-700 hover:border-red-200 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-300 dark:hover:bg-red-950/40 dark:hover:text-red-300 cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </button>
          )}
        </div>
      </aside>
    </div>
  );
}
