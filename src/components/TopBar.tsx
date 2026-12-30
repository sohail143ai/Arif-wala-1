import { Menu } from 'lucide-react';
import { AppSection, UserRole } from '../types/ride';
import { PWAInstallButton } from './PWAInstallButton';
import { ServerStatusBadge } from './ServerStatusBadge';

interface TopBarProps {
  userRole: UserRole;
  activeSection: AppSection;
  onSelectSection: (section: AppSection) => void;
  onOpenDrawer: () => void;
  onPrimaryAction: () => void;
  onOpenTafseel?: () => void;
  hasActiveRide: boolean;
  isDriverOnline: boolean; logoUrl?: string; appVersion?: string;
}

const SECTION_TITLES: Record<AppSection, string> = {
  ride: 'City Ride',
  intercity: 'City to City',
  freight: 'Courier',
  history: 'My Rides',
  driver: 'Driver Mode',
  admin: 'Admin',
};

export function TopBar({
  userRole,
  activeSection,
  onSelectSection,
  onOpenDrawer,
  onPrimaryAction,
  hasActiveRide,
  isDriverOnline, logoUrl, appVersion,
}: TopBarProps) {
  const isDriverMode = userRole === 'driver';

  if (isDriverMode) {
    return (
      <header className="sticky top-0 z-40 flex h-14 items-center justify-between gap-3 border-b border-neutral-800/80 bg-[#161816]/95 px-3 text-white backdrop-blur-md lg:h-16 lg:px-5">
        {/* Left: Hamburger menu + Brand on desktop */}
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onOpenDrawer}
            aria-label="Open driver menu and settings"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-white transition-colors hover:bg-white/10 active:scale-[0.97] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B6FF1A]"
          >
            <Menu className="h-5 w-5" strokeWidth={2.2} />
          </button>

          <button
            type="button"
            onClick={() => onSelectSection('driver')}
            className="hidden sm:flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#B6FF1A]"
          >
            <span className="flex h-8 w-8 items-center justify-center overflow-hidden rounded-lg bg-[#0F172A] ring-1 ring-white/15">
              <img
                src={logoUrl || "/assets/aistudio/Screenshot_2026-12-22-17-06-02-14_ae33c6f1cf6771e633bcb779de95c7e0_19cbf66b.jpg"}
                alt={appVersion ? 'Arifwala PK logo v' + appVersion : 'Arifwala PK logo'} title={appVersion ? 'Version ' + appVersion : undefined}
                className="h-full w-full scale-110 object-cover"
              />
            </span>
            <span className="font-display text-sm font-extrabold tracking-tight text-white">
              Arifwala <span className="text-[#B6FF1A]">PK</span>
            </span>
          </button>
        </div>

        {/* Center: Screenshot-style dark pill track with sliding Online / Offline lime capsule */}
        <button
          type="button"
          role="switch"
          aria-checked={isDriverOnline}
          onClick={onPrimaryAction}
          aria-label={isDriverOnline ? 'Switch driver offline' : 'Switch driver online'}
          className="relative inline-flex h-11 min-w-[196px] items-center rounded-full bg-[#262924] p-1 ring-1 ring-white/10 transition-colors cursor-pointer shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B6FF1A]"
        >
          <span
            className={`flex h-9 flex-1 items-center justify-center rounded-full px-3 text-xs font-bold transition-all whitespace-nowrap ${
              !isDriverOnline
                ? 'bg-neutral-700 text-white shadow-sm'
                : 'text-transparent select-none'
            }`}
          >
            Offline
          </span>
          <span
            className={`flex h-9 flex-1 items-center justify-center rounded-full px-4 text-xs font-extrabold transition-all whitespace-nowrap ${
              isDriverOnline
                ? 'bg-[#B6FF1A] text-slate-950 shadow-sm'
                : 'text-neutral-400'
            }`}
          >
            Online
          </span>
        </button>

        {/* Right: Live status + compact PWA install + Settings gear */}
        <div className="flex items-center gap-1.5 shrink-0">
          <div className="hidden md:block">
            <ServerStatusBadge darkSurface compact />
          </div>
          <div className="hidden sm:block">
            <PWAInstallButton compact />
          </div>
          </div>
      </header>
    );
  }

  return (
    <header className="sticky top-0 z-40 flex h-14 items-center justify-between gap-4 border-b border-slate-200 bg-white/95 px-3 backdrop-blur-md transition-colors dark:border-neutral-800 dark:bg-neutral-950/95 lg:h-16 lg:px-5">
      {/* Zone 1: Side-drawer hamburger trigger + single-line brand wordmark */}
      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={onOpenDrawer}
          aria-label="Open menu and settings"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-slate-800 transition-colors hover:bg-slate-100 active:scale-[0.97] dark:text-neutral-100 dark:hover:bg-neutral-800 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
        >
          <Menu className="h-5 w-5" strokeWidth={2.2} />
        </button>

        <button
          type="button"
          onClick={() => onSelectSection('ride')}
          className="flex items-center gap-2.5 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-slate-900"
        >
          <span className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-xl bg-[#0F172A] shadow-sm ring-1 ring-slate-200 dark:ring-neutral-800">
            <img
              src={logoUrl || "/assets/aistudio/Screenshot_2026-12-22-17-06-02-14_ae33c6f1cf6771e633bcb779de95c7e0_19cbf66b.jpg"}
              alt={appVersion ? 'Arifwala PK logo v' + appVersion : 'Arifwala PK logo'} title={appVersion ? 'Version ' + appVersion : undefined}
              className="h-full w-full scale-110 object-cover"
            />
          </span>
          <span className="font-display text-base font-extrabold tracking-tight text-slate-900 dark:text-white lg:text-lg">
            Arifwala <span className="text-[#01411C] dark:text-[#A7F432]">PK</span>
          </span>
        </button>
      </div>

      {/* Zone 2: Live Server Status & Title */}
      <div className="hidden items-center gap-2.5 sm:flex whitespace-nowrap">
        <span className="text-sm font-semibold text-slate-700 dark:text-neutral-200">
          {SECTION_TITLES[activeSection]}
        </span>
        <ServerStatusBadge compact />
      </div>

      {/* Zone 3: Live badge on mobile + compact Install App + Active Ride shortcut when active */}
      <div className="flex items-center gap-1.5 shrink-0">
        <div className="sm:hidden">
          <ServerStatusBadge compact />
        </div>
        <PWAInstallButton compact />
        {hasActiveRide && (
          <button
            type="button"
            onClick={onPrimaryAction}
            className="min-h-[40px] rounded-xl bg-[#A7F432] px-4 py-2 text-xs font-bold text-slate-900 transition-colors hover:bg-[#95E31F] active:scale-[0.98] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 lg:text-sm"
          >
            View Active Ride
          </button>
        )}
      </div>
    </header>
  );
}
