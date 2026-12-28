import { Inbox, LayoutGrid, List, Wallet, Zap } from 'lucide-react';
import { DriverPageView } from './DriverSideDrawer';

interface DriverBottomNavProps {
  activeView: DriverPageView | 'inbox';
  hasIntercityAlert?: boolean;
  onSelectView: (view: DriverPageView) => void;
}

export function DriverBottomNav({
  activeView,
  hasIntercityAlert = false,
  onSelectView,
}: DriverBottomNavProps) {
  const tabs: Array<{
    id: DriverPageView | 'inbox';
    label: string;
    Icon: typeof List;
  }> = [
    { id: 'home', label: 'Ride requests', Icon: List },
    { id: 'radar', label: 'Demand', Icon: Zap },
    { id: 'performance', label: 'Performance', Icon: LayoutGrid },
    { id: 'wallet', label: 'Wallet', Icon: Wallet },
    { id: 'inbox', label: 'Inbox', Icon: Inbox },
  ];

  return (
    <nav
      aria-label="Driver quick navigation"
      className="fixed bottom-0 left-0 right-0 z-30 border-t border-neutral-800 bg-[#161816]/95 backdrop-blur-md lg:hidden"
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
  );
}
