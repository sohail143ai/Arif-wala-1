import { Inbox, LayoutGrid, List, Wallet, Zap } from 'lucide-react';
import { DriverPageView } from './DriverSideDrawer';

interface DriverBottomNavProps {
  activeView: DriverPageView | 'inbox';
  hasIntercityAlert?: boolean;
  onSelectView: (view: DriverPageView) => void;
  onTopUp: () => void;
}

export function DriverBottomNav({
  activeView,
  onSelectView,
  onTopUp,
}: DriverBottomNavProps) {
  const tabs: Array<{
    id: DriverPageView | 'inbox';
    label: string;
    Icon: typeof List;
  }> = [
    { id: 'home', label: 'Ride requests', Icon: List },
    { id: 'demand', label: 'Demand', Icon: Zap },
    { id: 'performance', label: 'Performance', Icon: LayoutGrid },
    { id: 'wallet', label: 'Wallet', Icon: Wallet },
    { id: 'inbox', label: 'Inbox', Icon: Inbox },
  ];

  return (
    <div className="pointer-events-none fixed bottom-0 left-0 right-0 z-30">
      {activeView !== 'demand' && activeView !== 'wallet' && (
        <div className="mx-auto flex max-w-xl justify-end px-2 pb-1.5">
          <button
            type="button"
            onClick={onTopUp}
            className="pointer-events-auto inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border border-[#B6FF1A]/60 bg-[#161816]/95 px-3 py-1.5 text-[11px] font-extrabold text-[#B6FF1A] shadow-lg backdrop-blur-md transition-colors hover:bg-[#B6FF1A] hover:text-slate-950 cursor-pointer"
          >
            <Wallet className="h-3.5 w-3.5" strokeWidth={2.3} />
            <span>Top Up Wallet</span>
          </button>
        </div>
      )}
      <nav
        aria-label="Driver quick navigation"
        className="pointer-events-auto border-t border-neutral-800 bg-[#161816]/95 backdrop-blur-md"
      >
        <div className="mx-auto grid h-14 max-w-xl grid-cols-5 items-center px-1">
          {tabs.map(({ id, label, Icon }) => {
            const isActive = activeView === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onSelectView(id as DriverPageView)}
                className={`relative flex min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-lg px-1 transition-colors cursor-pointer ${
                  isActive
                    ? 'text-white font-semibold'
                    : 'text-neutral-400 hover:text-neutral-200'
                }`}
              >
                <span className="relative flex items-center justify-center">
                  <Icon
                    className={`h-5 w-5 ${isActive ? 'text-[#B6FF1A]' : ''}`}
                    strokeWidth={isActive ? 2.3 : 1.9}
                  />
                </span>
                <span className="max-w-full truncate text-[10px] leading-tight whitespace-nowrap">
                  {label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
