import { Info, Menu } from 'lucide-react';
import { AppSection, UserRole } from '../types/ride';
import { PWAInstallButton } from './PWAInstallButton';

interface TopBarProps {
  userRole: UserRole;
  activeSection: AppSection;
  onSelectSection: (section: AppSection) => void;
  onOpenDrawer: () => void;
  onPrimaryAction: () => void;
  onOpenTafseel?: () => void;
  hasActiveRide: boolean;
  isDriverOnline: boolean;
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
  onOpenTafseel,
  hasActiveRide,
  isDriverOnline,
}: TopBarProps) {
  const isDriverMode = userRole === 'driver';

  return (
    <header className="sticky top-0 z-40 flex h-14 items-center justify-between gap-4 border-b border-slate-200 bg-white/95 px-3 backdrop-blur-md transition-colors dark:border-neutral-800 dark:bg-neutral-950/95 lg:h-16 lg:px-5">
      {/* Zone 1: Side-drawer hamburger trigger + single-line brand wordmark + App Tafseel */}
      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={onOpenDrawer}
          aria-label={isDriverMode ? 'Open driver menu and settings' : 'Open menu and settings'}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-slate-800 transition-colors hover:bg-slate-100 active:scale-[0.97] dark:text-neutral-100 dark:hover:bg-neutral-800 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
        >
          <Menu className="h-5 w-5" strokeWidth={2.2} />
        </button>

        <button
          type="button"
          onClick={() => onSelectSection(isDriverMode ? 'driver' : 'ride')}
          className="flex items-center gap-2.5 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-slate-900"
        >
          <span className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-xl bg-[#0F172A] shadow-sm ring-1 ring-slate-200 dark:ring-neutral-800">
            <img
              src="/assets/aistudio/Screenshot_2026-12-22-17-06-02-14_ae33c6f1cf6771e633bcb779de95c7e0_19cbf66b.jpg"
              alt="Arifwala PK logo"
              className="h-full w-full scale-110 object-cover"
            />
          </span>
          <span className="font-display text-base font-extrabold tracking-tight text-slate-900 dark:text-white lg:text-lg">
            Arifwala <span className="text-[#01411C] dark:text-[#A7F432]">PK</span>
          </span>
        </button>

        {onOpenTafseel && (
          <button
            type="button"
            onClick={onOpenTafseel}
            className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-800 transition-colors hover:bg-emerald-100 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-300 cursor-pointer"
            title="App Ki Puri Tafseel (About & Features)"
          >
            <Info className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>App Tafseel</span>
          </button>
        )}
      </div>

      {/* Zone 2: Centered Android-style Online/Offline toggle in Driver Mode, or quiet title */}
      {isDriverMode ? (
        <button
          type="button"
          role="switch"
          aria-checked={isDriverOnline}
          onClick={onPrimaryAction}
          aria-label={isDriverOnline ? 'Switch offline' : 'Switch online'}
          className={`inline-flex min-h-[40px] items-center gap-0.5 rounded-full border p-1 transition-colors cursor-pointer shrink-0 ${
            isDriverOnline
              ? 'border-[#8BD61D] bg-[#A7F432]'
              : 'border-slate-300 bg-slate-100 dark:border-neutral-700 dark:bg-neutral-900'
          }`}
        >
          <span
            className={`inline-flex min-h-[30px] items-center rounded-full px-3 text-xs font-extrabold transition-colors whitespace-nowrap ${
              !isDriverOnline ? 'bg-slate-900 text-white shadow-sm dark:bg-neutral-700' : 'text-slate-800/70'
            }`}
          >
            Offline
          </span>
          <span
            className={`inline-flex min-h-[30px] items-center rounded-full px-3 text-xs font-extrabold transition-colors whitespace-nowrap ${
              isDriverOnline ? 'bg-slate-900 text-[#A7F432] shadow-sm' : 'text-slate-500 dark:text-neutral-400'
            }`}
          >
            Online
          </span>
        </button>
      ) : (
        <div className="hidden text-sm font-semibold text-slate-700 dark:text-neutral-200 sm:block whitespace-nowrap">
          {SECTION_TITLES[activeSection]}
        </div>
      )}

      {/* Zone 3: Single contextual action */}
      <div className="flex items-center gap-2 shrink-0">
        <PWAInstallButton compact />
        {!isDriverMode && hasActiveRide ? (
          <button
            type="button"
            onClick={onPrimaryAction}
            className="min-h-[40px] rounded-xl bg-[#A7F432] px-4 py-2 text-xs font-bold text-slate-900 transition-colors hover:bg-[#95E31F] active:scale-[0.98] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 lg:text-sm"
          >
            View Active Ride
          </button>
        ) : isDriverMode ? (
          <span className="hidden w-11 sm:block" aria-hidden="true" />
        ) : (
          <button
            type="button"
            onClick={onOpenDrawer}
            className="min-h-[40px] rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 active:scale-[0.98] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 sm:hidden"
          >
            {SECTION_TITLES[activeSection]}
          </button>
        )}
      </div>
    </header>
  );
}
