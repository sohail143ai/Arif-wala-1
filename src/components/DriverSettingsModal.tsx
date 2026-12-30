import { useState } from 'react';
import {
  ArrowLeft,
  Bell,
  Check,
  ChevronRight,
  ChevronsRight,
  HelpCircle,
  Moon,
  Navigation,
  Sparkles,
} from 'lucide-react';
import { DriverThemeMode } from './DriverSideDrawer';
import { VehicleImage } from './VehicleImage';
import { EffectiveRideCategory } from '../utils/adminFareEngine';
import { getCategoryVehicleDisplay } from '../utils/vehicleImages';

interface DriverSettingsModalProps {
  open: boolean;
  onClose: () => void;
  themeMode: DriverThemeMode;
  onChangeThemeMode: (mode: DriverThemeMode) => void;
  soundOn?: boolean;
  onChangeSoundOn?: (val: boolean) => void;
  chainRequestsOn?: boolean;
  onChangeChainRequestsOn?: (val: boolean) => void;
  navApp?: 'osm' | 'google' | 'osmand';
  onChangeNavApp?: (app: 'osm' | 'google' | 'osmand') => void;
  onNotify: (msg: string) => void;
  effectiveCategories?: EffectiveRideCategory[];
}

const TARIFF_OPTIONS = [
  {
    id: 'mini',
    categoryKey: 'economy',
    vehicleId: 'mini' as const,
    title: 'City Mini / Economy',
    desc: 'Suzuki Alto hatchback tariff',
    activeDefault: true,
  },
  {
    id: 'sedan',
    categoryKey: 'comfort',
    vehicleId: 'sedan' as const,
    title: 'AC Car / Comfort',
    desc: 'Toyota Corolla sedan tariff',
    activeDefault: true,
  },
  {
    id: 'rickshaw',
    categoryKey: 'auto',
    vehicleId: 'auto' as const,
    title: 'Rickshaw / Auto',
    desc: '3-wheeler, Qingqi, Auto',
    activeDefault: true,
  },
  {
    id: 'bike',
    categoryKey: 'bike',
    vehicleId: 'moto' as const,
    title: 'Moto / Bike',
    desc: 'Pakistani commuter bike (Honda CD 70 style)',
    activeDefault: true,
  },
  {
    id: 'intercity',
    categoryKey: 'intercity',
    vehicleId: 'intercity' as const,
    title: 'City to City Intercity',
    desc: 'Pure Suba Punjab ke intercity safar',
    activeDefault: true,
  },
];

export function DriverSettingsModal({
  open,
  onClose,
  themeMode,
  onChangeThemeMode,
  soundOn: controlledSoundOn,
  onChangeSoundOn,
  chainRequestsOn: controlledChainRequestsOn,
  onChangeChainRequestsOn,
  navApp: controlledNavApp = 'osm',
  onChangeNavApp,
  onNotify,
  effectiveCategories = [],
}: DriverSettingsModalProps) {
  const [activeTab, setActiveTab] = useState<'tariffs' | 'requests'>('requests');
  const [localSoundOn, setLocalSoundOn] = useState<boolean>(true);
  const [localChainOn, setLocalChainOn] = useState<boolean>(true);
  const [localNavApp, setLocalNavApp] = useState<'osm' | 'google' | 'osmand'>('osm');
  const [showChainHelp, setShowChainHelp] = useState<boolean>(false);
  const [showNavPicker, setShowNavPicker] = useState<boolean>(false); const [distanceUnits, setDistanceUnits] = useState('Kilometres'); const [appLanguage, setAppLanguage] = useState('English'); const [doNotLockScreen, setDoNotLockScreen] = useState(false);
  const [activeTariffs, setActiveTariffs] = useState<Record<string, boolean>>({
    mini: true,
    sedan: true,
    rickshaw: true,
    bike: true,
    intercity: true,
  });

  const soundOn = controlledSoundOn ?? localSoundOn;
  const setSoundOn = (val: boolean) => {
    setLocalSoundOn(val);
    onChangeSoundOn?.(val);
    onNotify(val ? 'Ride request sounds enabled' : 'Ride request sounds muted');
  };

  const chainOn = controlledChainRequestsOn ?? localChainOn;
  const setChainOn = (val: boolean) => {
    setLocalChainOn(val);
    onChangeChainRequestsOn?.(val);
    onNotify(
      val
        ? 'Chain of requests ON: Rutte par agli sawari auto scan hogi'
        : 'Chain of requests paused'
    );
  };

  const navApp = controlledNavApp ?? localNavApp;
  const setNavApp = (app: 'osm' | 'google' | 'osmand') => {
    setLocalNavApp(app);
    onChangeNavApp?.(app);
    setShowNavPicker(false);
    onNotify(
      `Navigation map set to ${
        app === 'osm' ? 'OpenStreetMap (OSM)' : app === 'google' ? 'Google Maps' : 'OsmAnd'
      }`
    );
  };

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Driver Settings"
      className="fixed inset-0 z-50 flex flex-col bg-[#121412] text-white overflow-hidden"
    >
      {/* Top Header: Back arrow left + centered Title */}
      <header className="relative flex h-14 shrink-0 items-center justify-between border-b border-neutral-800/80 px-4">
        <button
          type="button"
          onClick={onClose}
          aria-label="Back"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-white transition-colors hover:bg-white/10 active:scale-95 cursor-pointer"
        >
          <ArrowLeft className="h-6 w-6" strokeWidth={2.2} />
        </button>

        <h1 className="font-display text-lg font-bold text-white tracking-tight">
          Settings
        </h1>

        <span className="w-11" aria-hidden="true" />
      </header>

      {/* Two Tabs: Tariffs | Ride requests (exact match from screenshot) */}
      <div className="grid grid-cols-2 shrink-0 border-b border-neutral-800 bg-[#161816]">
        <button
          type="button"
          onClick={() => setActiveTab('tariffs')}
          className={`flex min-h-[46px] items-center justify-center text-sm font-bold transition-colors cursor-pointer border-b-2 ${
            activeTab === 'tariffs'
              ? 'border-white text-white'
              : 'border-transparent text-neutral-400 hover:text-neutral-200'
          }`}
        >
          Tariffs
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('requests')}
          className={`flex min-h-[46px] items-center justify-center text-sm font-bold transition-colors cursor-pointer border-b-2 ${
            activeTab === 'requests'
              ? 'border-white text-white'
              : 'border-transparent text-neutral-400 hover:text-neutral-200'
          }`}
        >
          Ride requests
        </button>
      </div>

      {/* Main Scrollable Content */}
      <div className="panel-scroll flex-1 overflow-y-auto px-4 py-5 space-y-6 max-w-xl mx-auto w-full">
        {activeTab === 'requests' ? (
          <>
            {/* 1. Dark mode row with Off / On / System pills */}
            <div className="space-y-3">
              <div className="flex items-center gap-3">
                <Moon className="h-5 w-5 text-white shrink-0" strokeWidth={2} />
                <span className="text-sm font-bold text-white">Dark mode</span>
              </div>

              <div className="flex items-center gap-2 pl-8">
                {(
                  [
                    { id: 'light', label: 'Off' },
                    { id: 'dark', label: 'On' },
                    { id: 'auto', label: 'System' },
                  ] as const
                ).map(({ id, label }) => {
                  const isSelected = themeMode === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => {
                        onChangeThemeMode(id as DriverThemeMode);
                        onNotify(
                          id === 'auto'
                            ? 'Dark mode: System (Din Light, Raat Dark)'
                            : id === 'dark'
                            ? 'Dark mode: On'
                            : 'Dark mode: Off'
                        );
                      }}
                      className={`min-h-[40px] px-5 rounded-full text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                        isSelected
                          ? 'bg-white text-slate-950 shadow-md'
                          : 'bg-[#262925] text-white hover:bg-[#323631]'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>

            <hr className="border-neutral-800/80" />

            {/* 2. Ride requests sounds row */}
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                <Bell className="mt-0.5 h-5 w-5 text-white shrink-0" strokeWidth={2} />
                <div className="min-w-0">
                  <div className="text-sm font-bold text-white">
                    Ride requests sounds
                  </div>
                  <p className="mt-0.5 text-xs text-neutral-400 leading-snug">
                    Receive notifications for new rides in the request list
                  </p>
                </div>
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={soundOn}
                aria-label="Toggle ride requests sound"
                onClick={() => setSoundOn(!soundOn)}
                className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                  soundOn ? 'bg-[#A7F432]' : 'bg-[#323631]'
                }`}
              >
                <span
                  className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-md transition-transform ${
                    soundOn ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>

            <hr className="border-neutral-800/80" />

            {/* 3. Chain of requests row */}
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                <ChevronsRight className="mt-0.5 h-5 w-5 text-white shrink-0" strokeWidth={2.2} />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-sm font-bold text-white">
                      Chain of requests
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowChainHelp((v) => !v)}
                      aria-label="Chain of requests info"
                      className="text-neutral-400 hover:text-white cursor-pointer"
                    >
                      <HelpCircle className="h-4 w-4" />
                    </button>
                  </div>
                  {showChainHelp && (
                    <div className="mt-1.5 rounded-xl border border-neutral-700 bg-[#222521] p-2.5 text-[11px] text-neutral-300">
                      Jab aap active ride drop-off ke qareeb pohonchte hain, app agle qareebi passenger ki request auto-scan karti hai taake aap ka waqt zaya na ho.
                    </div>
                  )}
                </div>
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={chainOn}
                aria-label="Toggle chain of requests"
                onClick={() => setChainOn(!chainOn)}
                className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                  chainOn ? 'bg-[#A7F432]' : 'bg-[#323631]'
                }`}
              >
                <span
                  className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-md transition-transform ${
                    chainOn ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>

            <hr className="border-neutral-800/80" />

            {/* 4. Navigation row */}
            <div>
              <button
                type="button"
                onClick={() => setShowNavPicker((v) => !v)}
                className="flex min-h-[46px] w-full items-center justify-between gap-3 rounded-xl p-1 text-left transition-colors hover:bg-white/5 cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Navigation className="h-5 w-5 text-white shrink-0" strokeWidth={2} />
                  <span className="text-sm font-bold text-white">Navigation</span>
                </div>

                <div className="flex items-center gap-2 text-xs font-semibold text-neutral-400">
                  <span>
                    {navApp === 'osm'
                      ? 'OpenStreetMap'
                      : navApp === 'google'
                      ? 'Google Maps'
                      : 'OsmAnd'}
                  </span>
                  <ChevronRight className="h-4 w-4 text-neutral-400" />
                </div>
              </button>

              {showNavPicker && (
                <div className="mt-2 ml-8 space-y-1.5 rounded-xl border border-neutral-800 bg-[#1E201E] p-2">
                  {(
                    [
                      { id: 'osm', label: 'OpenStreetMap (Built-in Pakistan roads)' },
                      { id: 'google', label: 'Google Maps (External GPS)' },
                      { id: 'osmand', label: 'OsmAnd (Offline Navigation)' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setNavApp(opt.id)}
                      className={`flex min-h-[40px] w-full items-center justify-between rounded-lg px-3 text-xs font-medium transition-colors cursor-pointer ${
                        navApp === opt.id
                          ? 'bg-[#2A2E28] font-bold text-[#A7F432]'
                          : 'text-neutral-300 hover:bg-neutral-800'
                      }`}
                    >
                      <span>{opt.label}</span>
                      {navApp === opt.id && <Check className="h-4 w-4" />}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-1 pt-1"><button type="button" onClick={() => setDistanceUnits(distanceUnits === 'Kilometres' ? 'Miles' : 'Kilometres')} className="flex w-full items-center justify-between rounded-xl px-1 py-3 text-left"><span className="text-sm font-semibold">Distance units</span><span className="text-sm text-neutral-400">{distanceUnits}</span></button><button type="button" onClick={() => setAppLanguage(appLanguage === 'English' ? 'Urdu' : 'English')} className="flex w-full items-center justify-between rounded-xl px-1 py-3 text-left"><span className="text-sm font-semibold">Language</span><span className="text-sm text-neutral-400">{appLanguage}</span></button><div className="flex w-full items-center justify-between rounded-xl px-1 py-3"><span className="text-sm font-semibold">Do not lock screen</span><button type="button" role="switch" aria-checked={doNotLockScreen} aria-label="Do not lock screen" onClick={async () => { const next = !doNotLockScreen; setDoNotLockScreen(next); try { if (next) await (navigator as any).wakeLock?.request('screen'); } catch {} onNotify?.(next ? 'Do not lock screen: On' : 'Do not lock screen: Off'); }} className={doNotLockScreen ? 'h-7 w-12 rounded-full bg-[#CCFF00] p-1' : 'h-7 w-12 rounded-full bg-neutral-700 p-1'}><span className={doNotLockScreen ? 'block h-5 w-5 translate-x-5 rounded-full bg-slate-950 transition-transform' : 'block h-5 w-5 rounded-full bg-white transition-transform'} /></button></div><button type="button" onClick={() => onNotify?.('Legal documents')} className="flex w-full items-center justify-between rounded-xl px-1 py-3 text-left"><span className="text-sm font-semibold">Legal documents</span><span className="text-neutral-400">›</span></button><div className="flex w-full items-center justify-between rounded-xl px-1 py-3"><span className="text-sm font-semibold">App version</span><span className="text-sm text-neutral-400">1.0.0</span></div><button type="button" onClick={() => { if (window.confirm('Delete your driver account? This cannot be undone.')) onNotify?.('Account deletion requested. Support will confirm before deleting.'); }} className="flex w-full items-center rounded-xl px-1 py-3 text-left text-sm font-semibold text-red-500">Delete account</button></div>
          </>
        ) : (
          /* Tariffs Tab Content */
          <div className="space-y-4">
            <div>
              <h2 className="text-sm font-bold text-white">Punjab Vehicle Tariffs</h2>
              <p className="mt-0.5 text-xs text-neutral-400">
                Choose ride categories to receive requests.
              </p>
            </div>

            <div className="space-y-2">
              {TARIFF_OPTIONS.map((t) => {
                const isEnabled = activeTariffs[t.id] !== false;
                const catMeta = effectiveCategories.find(
                  (c) => c.key === t.categoryKey || c.storageVehicleId === t.vehicleId
                );
                const display = getCategoryVehicleDisplay({
                  categoryKey: t.categoryKey,
                  vehicleId: t.vehicleId,
                  label: catMeta?.nameEn || t.title,
                  imageKey: catMeta?.imageKey,
                  approvedVehicleId: catMeta?.approvedVehicleId,
                  vehicleMake: catMeta?.vehicleMake,
                  vehicleModel: catMeta?.vehicleModel,
                  vehicleImage: catMeta?.vehicleImage,
                });
                return (
                  <div
                    key={t.id}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-neutral-800 bg-[#1A1D1A] p-3.5"
                  >
                    <VehicleImage
                      categoryKey={t.categoryKey}
                      vehicleId={t.vehicleId}
                      label={catMeta?.nameEn || t.title}
                      imageKey={catMeta?.imageKey}
                      approvedVehicleId={catMeta?.approvedVehicleId}
                      vehicleMake={catMeta?.vehicleMake}
                      vehicleModel={catMeta?.vehicleModel}
                      vehicleImage={catMeta?.vehicleImage}
                      className="h-10 w-14 shrink-0 rounded-xl border border-neutral-700 bg-[#161920]"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-white">{t.title}</span>
                      </div>
                      <p className="mt-0.5 truncate text-[11px] text-neutral-400">
                        {display.isCustomAdminVehicle ? `${display.vehicleName} tariff` : t.desc}
                      </p>
                    </div>

                    <button
                      type="button"
                      role="switch"
                      aria-checked={isEnabled}
                      aria-label={`Toggle ${t.title}`}
                      onClick={() => {
                        const next = !isEnabled;
                        setActiveTariffs((prev) => ({ ...prev, [t.id]: next }));
                        onNotify(`${t.title} ${next ? 'activated' : 'paused'}`);
                      }}
                      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                        isEnabled ? 'bg-[#A7F432]' : 'bg-[#323631]'
                      }`}
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-md transition-transform ${
                          isEnabled ? 'translate-x-6' : 'translate-x-1'
                        }`}
                      />
                    </button>
                  </div>
                );
              })}
            </div>

            <div className="rounded-2xl border border-neutral-800 bg-[#161816] p-4 text-xs text-neutral-300 space-y-1">
              <div className="flex items-center gap-1.5 font-bold text-white">
                <Sparkles className="h-4 w-4 text-[#A7F432]" />
                Fair Bidding Tariff System
              </div>
              <p className="text-[11px] text-neutral-400 leading-relaxed">
                Rider aur driver aapas mein fare bid negotiate kar sakte hain. Tamam rides par Suba Punjab flat fair rate lagoo hota hai.
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
