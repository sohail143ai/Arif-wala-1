import { useEffect, useState } from 'react'; import SafetyPanel from './SafetyPanel';
import {
  Car,
  ChevronRight,
  Facebook,
  Globe,
  GraduationCap,
  Instagram,
  LogOut,
  MessageSquare,
  Settings,
  Shield,
  SquarePen,
  Star,
  Truck,
  Wallet,
  X,
} from 'lucide-react';
import {
  DriverPaymentAccounts,
  DriverPaymentMethod,
  DriverRegistrationData,
} from '../types/ride';
import { DriverHubTab } from './DriverProfileHub';
import defaultDriverPhoto from '../assets/images/driver_avatar_1_1797943695805.jpg';

const DEFAULT_DRIVER_PHOTO = defaultDriverPhoto;

export type DriverPageView = 'inbox' | 'home' | 'radar' | 'intercity' | 'performance' | 'wallet';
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
  onOpenDriverSettings?: () => void;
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
  driverProfile,
  onOpenDriverSettings,
  onSignOut,
  onNotify,
}: DriverSideDrawerProps) {
  useEffect(() => {
    if (!open) return;
    const handleKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  const docs = driverProfile.documents;
  const avatarSrc = docs.liveSelfie || DEFAULT_DRIVER_PHOTO;
  const driverName = driverProfile.fullName ? driverProfile.fullName.trim() : 'AMIR';

  const [safetyOpen, setSafetyOpen] = useState(false); const menuItems = [
    {
      id: 'city_rides',
      label: 'City rides',
      Icon: Car,
      active: activeView === 'home' && !activeHub && !activePayment,
      onClick: () => {
        onSelectView('home');
        onClose();
      },
    },
    {
      id: 'academy',
      label: 'Drivers Academy',
      Icon: GraduationCap,
      active: false,
      onClick: () => {
        onClose();
        if (onOpenTafseel) {
          onOpenTafseel();
        } else {
          onNotify('Drivers Academy: 5-star rating aur safety guide');
        }
      },
    },
    {
      id: 'wallet',
      label: 'Wallet',
      Icon: Wallet,
      active: activeView === 'wallet' && !activeHub && !activePayment,
      onClick: () => {
        onSelectView('wallet');
        onClose();
      },
    },
    {
      id: 'my_vehicles', label: 'My vehicles', Icon: Car, active: false, onClick: () => { onOpenHub('register'); onClose(); } },
{ id: 'change_documents', label: 'Change documents', Icon: SquarePen, active: false, onClick: () => { onOpenHub('register'); onClose(); } },
{ id: 'verification', label: 'Verification', Icon: Shield, active: false, onClick: () => { onOpenHub('register'); onClose(); } },
{ id: 'city', label: 'City', Icon: Globe, active: false, onClick: () => { onNotify('City: '); } },
{ id: 'city_to_city',
      label: 'City to City',
      Icon: Globe,
      active: activeView === 'intercity' && !activeHub && !activePayment,
      onClick: () => {
        onSelectView('intercity');
        onClose();
      },
    },
    {
      id: 'freight',
      label: 'Freight',
      Icon: Truck,
      active: false,
      onClick: () => {
        onOpenFreight();
        onClose();
      },
    },
    {
      id: 'safety',
      label: 'Safety',
      Icon: Shield,
      active: false,
      onClick: () => {
        
        setSafetyOpen(true);
      },
    },
    {
      id: 'settings', label: 'Settings', Icon: Settings, active: false, onClick: () => { onClose(); onOpenDriverSettings?.(); }, }, { id: 'support',
      label: 'Support',
      Icon: MessageSquare,
      active: activeHub === 'support',
      onClick: () => {
        onOpenHub('support');
        onClose();
      },
    },
    {
      id: 'online_registration',
      label: 'Online registration',
      Icon: SquarePen,
      active: activeHub === 'register',
      onClick: () => {
        onOpenHub('register');
        onClose();
      },
    },
  ];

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
        className="absolute inset-0 bg-black/60 backdrop-blur-[2px] cursor-pointer"
      />

      {/* Slide-out Drawer matching Screenshot Structure */}
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Driver main menu"
        className={`relative z-10 flex h-full w-[290px] sm:w-[320px] max-w-[85vw] flex-col bg-[#181A18] text-white shadow-2xl transition-transform duration-200 ease-out motion-reduce:transition-none ${
          open ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Header: Driver Profile (Avatar + AMIR + 5 Gold Stars 4.75 (332) + Chevron >) */}
        <div className="flex items-center justify-between border-b border-neutral-800 px-4 py-4">
          <button
            type="button"
            onClick={() => {
              onOpenHub('register');
              onClose();
            }}
            className="flex min-w-0 flex-1 items-center gap-3.5 text-left transition-opacity hover:opacity-90 cursor-pointer"
          >
            <span className="relative flex h-14 w-14 shrink-0 overflow-hidden rounded-full ring-2 ring-white/10 bg-neutral-800">
              <img
                src={avatarSrc}
                alt={driverName}
                className="h-full w-full object-cover"
              />
            </span>

            <div className="min-w-0 flex-1">
              <div className="font-display text-lg font-bold tracking-tight text-white uppercase truncate">
                {driverName}
              </div>
              <div className="mt-1 flex items-center gap-1 text-xs font-semibold text-neutral-300">
                <div className="flex items-center gap-0.5 text-amber-400">
                  <Star className="h-3.5 w-3.5 fill-amber-400" />
                  <Star className="h-3.5 w-3.5 fill-amber-400" />
                  <Star className="h-3.5 w-3.5 fill-amber-400" />
                  <Star className="h-3.5 w-3.5 fill-amber-400" />
                  <Star className="h-3.5 w-3.5 fill-amber-400" />
                </div>
                <span className="font-mono text-xs text-neutral-300 ml-0.5">4.75 (332)</span>
              </div>
            </div>

            <ChevronRight className="h-5 w-5 shrink-0 text-neutral-400 ml-1" />
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close menu"
            className="ml-1 flex h-8 w-8 items-center justify-center rounded-lg text-neutral-400 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Menu Items List in Screenshot Order */}
        <nav
          aria-label="Driver main navigation"
          className="panel-scroll flex-1 overflow-y-auto px-2 py-2 space-y-0.5"
        >
          {menuItems.map(({ id, label, Icon, active, onClick }) => (
            <button
              key={id}
              type="button"
              onClick={onClick}
              className={`flex min-h-[50px] w-full items-center gap-4 rounded-xl px-3.5 text-left transition-colors cursor-pointer ${
                active
                  ? 'bg-neutral-800/90 text-white font-semibold'
                  : 'text-neutral-200 hover:bg-white/5 hover:text-white font-medium'
              }`}
            >
              <Icon className="h-5 w-5 shrink-0 text-neutral-300" strokeWidth={2} />
              <span className="text-sm tracking-wide flex-1 truncate">{label}</span>
            </button>
          ))}
        </nav>

        <SafetyPanel open={safetyOpen} onClose={() => setSafetyOpen(false)} onNotify={onNotify} role="Driver" />{/* Bottom Pinned Passenger Mode Button & Social Icons */}
        <div className="border-t border-neutral-800/80 bg-[#161816] p-4 space-y-4">
          <button
            type="button"
            onClick={() => {
              onSwitchToPassenger();
              onClose();
            }}
            className="flex min-h-[52px] w-full items-center justify-center rounded-2xl bg-[#CCFF00] px-4 font-display text-base font-extrabold text-slate-950 transition-colors hover:bg-[#B6FF1A] active:scale-[0.98] cursor-pointer shadow-md"
          >
            Passenger mode
          </button>

          {/* Social Icons matching screenshot: Facebook + Instagram */}
          <div className="flex items-center justify-center gap-6 pt-1">
            <a
              href="https://facebook.com"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Facebook"
              className="flex h-10 w-10 items-center justify-center rounded-full text-white/90 transition-colors hover:text-white hover:bg-white/10"
            >
              <Facebook className="h-5 w-5 fill-current" />
            </a>

            <a
              href="https://instagram.com"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Instagram"
              className="flex h-10 w-10 items-center justify-center rounded-full text-white/90 transition-colors hover:text-white hover:bg-white/10"
            >
              <Instagram className="h-5 w-5" />
            </a>
          </div>

          {onSignOut && (
            <div className="pt-1 text-center">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onSignOut();
                }}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-400 hover:text-rose-400 transition-colors cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Sign Out</span>
              </button>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
