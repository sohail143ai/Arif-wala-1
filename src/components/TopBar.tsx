import { Car, Clock3, Compass, Lock, ShieldCheck, Truck } from 'lucide-react';
import { AppSection } from '../types/ride';

interface TopBarProps {
  activeSection: AppSection;
  onSelectSection: (section: AppSection) => void;
  onPrimaryAction: () => void;
  hasActiveRide: boolean;
  isDriverOnline: boolean;
}

const NAV_ITEMS: Array<{ id: AppSection; label: string }> = [
  { id: 'ride', label: 'City Ride' },
  { id: 'intercity', label: 'Intercity' },
  { id: 'freight', label: 'Freight' },
  { id: 'driver', label: 'Driver Mode' },
  { id: 'history', label: 'My Rides' },
];

export function TopBar({
  activeSection,
  onSelectSection,
  onPrimaryAction,
  hasActiveRide,
  isDriverOnline,
}: TopBarProps) {
  return (
    <>
      <header className="sticky top-0 z-40 flex h-16 items-center justify-between gap-8 border-b border-slate-200 bg-white/95 px-4 backdrop-blur-md lg:px-6">
        {/* Zone 1: Arifwala brand logo mark & wordmark */}
        <button
          type="button"
          onClick={() => onSelectSection('ride')}
          className="flex items-center gap-2.5 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-slate-900"
        >
          <span className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-xl bg-[#0F172A] shadow-sm">
            <img
              src="/src/assets/images/arifwala_logo_v2_1797945887361.jpg"
              alt="Arifwala logo"
              className="h-full w-full scale-110 object-cover"
            />
          </span>
          <span className="font-display text-xl font-extrabold tracking-tight text-slate-900">
            Arifwala
          </span>
        </button>

        {/* Zone 2: 5 clean single-line text navigation links */}
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
          {NAV_ITEMS.map((item) => {
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectSection(item.id)}
                className={`relative py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-slate-900 ${
                  isActive
                    ? 'text-slate-900 font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {item.label}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 -bottom-[19px] h-[2px] bg-slate-900"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Admin Panel trigger + 1 primary action */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onSelectSection('admin')}
            aria-label="Open Admin Panel"
            title="Admin Panel"
            className={`inline-flex min-h-[40px] items-center gap-1 rounded-xl border px-2.5 text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeSection === 'admin'
                ? 'border-slate-900 bg-slate-900 text-[#A7F432]'
                : 'border-slate-200 bg-white text-slate-700 hover:border-slate-900 hover:text-slate-900'
            }`}
          >
            <Lock className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Admin</span>
          </button>
          <button
            type="button"
            onClick={onPrimaryAction}
            className="min-h-[40px] rounded-xl bg-[#A7F432] px-4 py-2 text-xs font-bold text-slate-900 transition-colors hover:bg-[#95E31F] active:scale-[0.98] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 lg:text-sm"
          >
            {hasActiveRide
              ? 'View Active Ride'
              : activeSection === 'driver'
              ? isDriverOnline
                ? 'Go Offline'
                : 'Go Online'
              : 'Offer Your Fare'}
          </button>
        </div>
      </header>

      {/* Mobile Bottom Tab Bar (<= 64px height, strictly compact) */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-40 grid h-16 grid-cols-5 items-center border-t border-slate-200 bg-white/95 backdrop-blur-md md:hidden"
      >
        {[
          { id: 'ride' as AppSection, label: 'Ride', Icon: Car },
          { id: 'intercity' as AppSection, label: 'Outstation', Icon: Compass },
          { id: 'freight' as AppSection, label: 'Freight', Icon: Truck },
          { id: 'driver' as AppSection, label: 'Drive', Icon: ShieldCheck },
          { id: 'history' as AppSection, label: 'Trips', Icon: Clock3 },
        ].map(({ id, label, Icon }) => {
          const isActive = activeSection === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelectSection(id)}
              className={`flex h-full min-h-[44px] flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors cursor-pointer ${
                isActive ? 'text-slate-900 font-semibold' : 'text-slate-500'
              }`}
            >
              <span
                className={`flex h-7 w-10 items-center justify-center rounded-full transition-colors ${
                  isActive ? 'bg-[#A7F432] text-slate-900' : ''
                }`}
              >
                <Icon className="h-4 w-4" strokeWidth={isActive ? 2.4 : 2} />
              </span>
              <span className="whitespace-nowrap">{label}</span>
            </button>
          );
        })}
      </nav>
    </>
  );
}
