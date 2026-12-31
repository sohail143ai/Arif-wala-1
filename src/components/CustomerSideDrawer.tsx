import { useEffect, useState } from 'react';import SafetyPanel from './SafetyPanel';
import {
  Ambulance,
  Banknote,
  Building2,
  Car,
  ChevronDown,
  ChevronRight,
  Compass,
  Flame,
  Headphones,
  Info,
  LogOut,
  MapPin,
  MessageSquareWarning,
  PhoneCall,
  Settings,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Truck,
  User,
  Wallet,
  X,
} from 'lucide-react';
import { AppSection, CustomerProfile, PaymentMethod } from '../types/ride';
import { formatINR } from '../utils/fare';
import { AccountScreenTab } from './CustomerAccountScreens';
import { PWAInstallButton } from './PWAInstallButton';
import { VehicleImage } from './VehicleImage';
import { getCategoryVehicleDisplay } from '../utils/vehicleImages';
import { EffectiveRideCategory } from '../utils/adminFareEngine';

export type CustomerRideTier = 'economy' | 'comfort' | 'premium';

interface CustomerSideDrawerProps {
  open: boolean;
  onClose: () => void;
  activeSection: AppSection;
  onSelectSection: (section: AppSection) => void;
  onOpenWallet: () => void;
  onOpenCustomerSignUp: () => void;
  onSwitchToDriverMode: () => void;
  onOpenTafseel: () => void;
  customerProfile: CustomerProfile;
  walletBalance: number;
  rideTier: CustomerRideTier;
  onChangeRideTier: (tier: CustomerRideTier) => void;
  paymentMethod?: PaymentMethod;
  onChangePaymentMethod?: (method: PaymentMethod) => void;
  locationLabel?: string;
  currentCityLabel?: string;
  onOpenCityMenu: () => void;
  onOpenAccountTab: (tab: AccountScreenTab) => void;
  userCoords?: { lat: number; lng: number } | null;
  authEmail?: string | null;
  onSignOut?: () => void;
  onNotify: (msg: string) => void;
  effectiveCategories?: EffectiveRideCategory[];
  onOpenSupport?: () => void;
}

export function CustomerSideDrawer({
  open,
  onClose,
  activeSection,
  onSelectSection,
  onOpenWallet,
  onOpenCustomerSignUp,
  onSwitchToDriverMode,
  onOpenTafseel,
  customerProfile,
  walletBalance,
  rideTier,
  onChangeRideTier,
  paymentMethod = 'cash',
  onChangePaymentMethod,
  locationLabel,
  currentCityLabel,
  onOpenCityMenu,
  onOpenAccountTab,
  userCoords,
  authEmail,
  onSignOut,
  onNotify,
  effectiveCategories = [],
  onOpenSupport,
}: CustomerSideDrawerProps) {
  const [safetyOpen, setSafetyOpen] = useState(false);
  const [tierOpen, setTierOpen] = useState(false);
  const [paymentOpen, setPaymentOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const handleKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  const smsBody = encodeURIComponent(
    userCoords
      ? `EMERGENCY! I need immediate help. Location: ${locationLabel || 'Pakistan'} (https://www.openstreetmap.org/?mlat=${userCoords.lat.toFixed(5)}&mlon=${userCoords.lng.toFixed(5)}#map=16/${userCoords.lat.toFixed(5)}/${userCoords.lng.toFixed(5)})`
      : `EMERGENCY! I need immediate help. Location: ${locationLabel || 'Pakistan'}`
  );

  const menuItems: Array<{
    id: string;
    label: string;
    meta?: string;
    Icon: typeof Car;
    active: boolean;
    onClick: () => void;
  }> = [
    {
      id: 'ride',
      label: 'City Ride',
      Icon: Car,
      active: activeSection === 'ride',
      onClick: () => {
        onSelectSection('ride');
        onClose();
      },
    },
    {
      id: 'intercity',
      label: 'City to City',
      Icon: Compass,
      active: activeSection === 'intercity',
      onClick: () => {
        onSelectSection('intercity');
        onClose();
      },
    },
    {
      id: 'freight',
      label: 'Courier',
      Icon: Truck,
      active: activeSection === 'freight',
      onClick: () => {
        onSelectSection('freight');
        onClose();
      },
    },
    {
      id: 'tafseel',
      label: 'App Ki Puri Tafseel',
      meta: 'Guide & About',
      Icon: Info,
      active: false,
      onClick: () => {
        onOpenTafseel();
        onClose();
      },
    },
    {
      id: 'support',
      label: 'Message Support',
      meta: 'In-app chat',
      Icon: Headphones,
      active: false,
      onClick: () => {
        if (onOpenSupport) {
          onOpenSupport();
        } else {
          onOpenAccountTab('help');
        }
        onClose();
      },
    },
    {
      id: 'wallet',
      label: 'Wallet',
      meta: formatINR(walletBalance),
      Icon: Wallet,
      active: activeSection === 'history',
      onClick: () => {
        onOpenWallet();
        onClose();
      },
    },
  ];

  const emergencyServices = [
    {
      id: 'ambulance',
      label: 'Ambulance / Rescue',
      number: '1122',
      Icon: Ambulance,
      colorClass: 'text-red-600 bg-red-50',
      href: 'tel:1122',
    },
    {
      id: 'fire',
      label: 'Fire Brigade',
      number: '16',
      Icon: Flame,
      colorClass: 'text-orange-600 bg-orange-50',
      href: 'tel:16',
    },
    {
      id: 'police',
      label: 'Emergency Police',
      number: '15',
      Icon: ShieldAlert,
      colorClass: 'text-blue-700 bg-blue-50',
      href: 'tel:15',
    },
    {
      id: 'sms',
      label: 'Emergency SMS',
      number: 'Send',
      Icon: MessageSquareWarning,
      colorClass: 'text-slate-900 bg-amber-100',
      href: `sms:?body=${smsBody}`,
    },
  ];

  const rideTiers: Array<{
    id: CustomerRideTier;
    label: string;
    subtitle: string;
  }> = [
    { id: 'economy', label: 'Economy Ride', subtitle: 'Affordable everyday ride' },
    { id: 'comfort', label: 'Comfort Ride', subtitle: 'AC car · Spacious seating' },
    { id: 'premium', label: 'Premium Ride', subtitle: 'Executive car · Top drivers' },
  ];

  const activeTierLabel =
    rideTiers.find((t) => t.id === rideTier)?.label ?? 'Economy Ride';

  const paymentOptions: Array<{
    id: PaymentMethod;
    label: string;
    subtitle: string;
    Icon: typeof Banknote;
  }> = [
    {
      id: 'easypaisa',
      label: 'EasyPaisa',
      subtitle: 'Pay via EasyPaisa mobile wallet',
      Icon: Smartphone,
    },
    {
      id: 'jazzcash',
      label: 'JazzCash',
      subtitle: 'Pay via JazzCash mobile wallet',
      Icon: Wallet,
    },
    {
      id: 'cash',
      label: 'Cash',
      subtitle: 'Pay cash directly to driver',
      Icon: Banknote,
    },
    {
      id: 'bank',
      label: 'Bank',
      subtitle: 'Transfer via Bank / IBAN',
      Icon: Building2,
    },
  ];

  const activePaymentLabel =
    paymentOptions.find((p) => p.id === paymentMethod)?.label ?? 'Cash';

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
        aria-label="Close side menu"
        onClick={onClose}
        className="absolute inset-0 bg-slate-950/45 backdrop-blur-[2px] cursor-pointer"
      />

      {/* Slide-out Side Drawer */}
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Customer menu"
        className={`relative z-10 flex h-full w-[296px] max-w-[86vw] flex-col bg-white shadow-2xl transition-transform duration-200 ease-out motion-reduce:transition-none ${
          open ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Top Profile / Sign Up Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-4">
          <button
            type="button"
            onClick={() => {
              onOpenCustomerSignUp();
              onClose();
            }}
            className="flex min-w-0 flex-1 items-center gap-3 text-left transition-opacity hover:opacity-80 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
          >
            <span className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full bg-slate-100 text-slate-600 ring-1 ring-slate-200">
              {customerProfile.photoDataUrl ? (
                <img
                  src={customerProfile.photoDataUrl}
                  alt={customerProfile.fullName || 'Customer'}
                  className="h-full w-full object-cover"
                />
              ) : (
                <User className="h-6 w-6" />
              )}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-display text-sm font-bold text-slate-900">
                {customerProfile.fullName?.trim() || 'Sign Up'}
              </span>
              <span className="mt-0.5 flex items-center gap-1 truncate text-xs text-slate-500">
                {customerProfile.status === 'verified' ? (
                  <>
                    <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                    <span className="truncate font-medium text-emerald-700">
                      Verified
                    </span>
                  </>
                ) : (
                  <span className="truncate">{authEmail || 'Tap to sign up'}</span>
                )}
              </span>
            </span>
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close menu"
            className="ml-2 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Ordered Menu List: City Ride, City to City, Courier, Support, Wallet, SOS/SMS */}
        <nav
          aria-label="Customer side navigation"
          className="panel-scroll flex-1 overflow-y-auto px-2.5 py-3"
        >
          <div className="space-y-1">
            {menuItems.map(({ id, label, meta, Icon, active, onClick }) => (
              <button
                key={id}
                type="button"
                onClick={onClick}
                className={`flex min-h-[50px] w-full items-center justify-between gap-3 rounded-xl px-3 text-sm transition-colors cursor-pointer ${
                  active
                    ? 'bg-slate-100 font-bold text-slate-900'
                    : 'font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <span className="flex items-center gap-3 whitespace-nowrap">
                  <span
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                      active
                        ? 'bg-[#A7F432] text-slate-900'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    <Icon className="h-4.5 w-4.5" strokeWidth={active ? 2.4 : 2} />
                  </span>
                  <span>{label}</span>
                </span>
                {meta ? (
                  <span className="font-mono text-xs font-semibold tabular-nums text-slate-600">
                    {meta}
                  </span>
                ) : (
                  <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
                )}
              </button>
            ))}

            {/* Pakistan Cities, Gaon, Mohalla & Gali Menu */}
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenCityMenu();
              }}
              className="flex min-h-[50px] w-full items-center justify-between gap-3 rounded-xl px-3 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 cursor-pointer"
            >
              <span className="flex items-center gap-3 whitespace-nowrap">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#01411C]/10 text-[#01411C]">
                  <MapPin className="h-4.5 w-4.5" />
                </span>
                <span>City, Gaon &amp; Area</span>
              </span>
              <span className="flex items-center gap-1 text-xs font-semibold text-slate-600 max-w-[100px]">
                <span className="truncate">{currentCityLabel || 'Pakistan'}</span>
                <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
              </span>
            </button>

            {/* Account & Settings (Edit profile, Language, Dark mode, Saved places, Privacy, Payments) */}
            <button
              type="button"
              onClick={() => {
                onOpenAccountTab('settings');
                onClose();
              }}
              className="flex min-h-[50px] w-full items-center justify-between gap-3 rounded-xl px-3 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 cursor-pointer"
            >
              <span className="flex items-center gap-3 whitespace-nowrap">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
                  <Settings className="h-4.5 w-4.5" />
                </span>
                <span>Settings</span>
              </span>
              <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
            </button>

            {/* Payment Method Selector: EasyPaisa, JazzCash, Cash, Bank */}
            {onChangePaymentMethod && (
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => setPaymentOpen((v) => !v)}
                  aria-expanded={paymentOpen}
                  className="flex min-h-[50px] w-full items-center justify-between gap-3 rounded-xl px-3 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 cursor-pointer"
                >
                  <span className="flex items-center gap-3 whitespace-nowrap">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#A7F432]/30 text-slate-900">
                      <Wallet className="h-4.5 w-4.5" />
                    </span>
                    <span>Payment Method</span>
                  </span>
                  <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-600">
                    <span className="whitespace-nowrap">{activePaymentLabel}</span>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${
                        paymentOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </span>
                </button>

                {paymentOpen && (
                  <div className="mt-1.5 ml-3 mr-1 space-y-1.5 border-l border-slate-200 pl-3">
                    {paymentOptions.map(({ id, label, subtitle, Icon }) => {
                      const selected = paymentMethod === id;
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => {
                            onChangePaymentMethod(id);
                            onNotify(`Payment method set to ${label}`);
                          }}
                          className={`flex min-h-[46px] w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left transition-colors cursor-pointer ${
                            selected
                              ? 'border-slate-900 bg-slate-900 text-white'
                              : 'border-slate-200 bg-white text-slate-800 hover:border-slate-900'
                          }`}
                        >
                          <span className="flex min-w-0 items-center gap-2.5">
                            <Icon
                              className={`h-4 w-4 shrink-0 ${
                                selected ? 'text-[#A7F432]' : 'text-slate-600'
                              }`}
                            />
                            <span className="min-w-0">
                              <span className="block text-xs font-bold leading-tight">
                                {label}
                              </span>
                              <span
                                className={`mt-0.5 block truncate text-[10px] leading-tight ${
                                  selected ? 'text-slate-300' : 'text-slate-500'
                                }`}
                              >
                                {subtitle}
                              </span>
                            </span>
                          </span>
                          {selected && (
                            <span className="shrink-0 text-[11px] font-bold text-[#A7F432]">
                              Active
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Ride Tier Selector: Economy Ride, Comfort Ride, Premium Ride */}
            {(() => {
              const activeKey = rideTier === 'premium' ? 'business' : rideTier;
              const activeCat = effectiveCategories.find((c) => c.key === activeKey);
              return (
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() => setTierOpen((v) => !v)}
                    aria-expanded={tierOpen}
                    className="flex min-h-[50px] w-full items-center justify-between gap-3 rounded-xl px-3 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 cursor-pointer"
                  >
                    <span className="flex items-center gap-3 whitespace-nowrap">
                      <VehicleImage
                        categoryKey={activeKey}
                        vehicleId={rideTier === 'economy' ? 'mini' : 'sedan'}
                        label={activeCat?.nameEn}
                        imageKey={activeCat?.imageKey}
                        approvedVehicleId={activeCat?.approvedVehicleId}
                        vehicleMake={activeCat?.vehicleMake}
                        vehicleModel={activeCat?.vehicleModel}
                        vehicleImage={activeCat?.vehicleImage}
                        className="h-9 w-12 shrink-0 rounded-lg border border-slate-200 bg-[#161920]"
                      />
                      <span>Ride Class</span>
                    </span>
                    <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-600">
                      <span className="whitespace-nowrap">
                        {activeTierLabel.replace(' Ride', '')}
                      </span>
                      <ChevronDown
                        className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${
                          tierOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </span>
                  </button>

                  {tierOpen && (
                    <div className="mt-1.5 ml-3 mr-1 space-y-1.5 border-l border-slate-200 pl-3">
                      {rideTiers.map((tier) => {
                        const selected = rideTier === tier.id;
                        const mappedCategory = tier.id === 'premium' ? 'business' : tier.id;
                        const mappedVehicleId = tier.id === 'economy' ? 'mini' : 'sedan';
                        const cat = effectiveCategories.find((c) => c.key === mappedCategory);
                        const display = getCategoryVehicleDisplay({
                          categoryKey: mappedCategory,
                          vehicleId: mappedVehicleId,
                          label: cat?.nameEn || tier.label,
                          imageKey: cat?.imageKey,
                          approvedVehicleId: cat?.approvedVehicleId,
                          vehicleMake: cat?.vehicleMake,
                          vehicleModel: cat?.vehicleModel,
                          vehicleImage: cat?.vehicleImage,
                        });
                        return (
                          <button
                            key={tier.id}
                            type="button"
                            onClick={() => {
                              onChangeRideTier(tier.id);
                              onNotify(`${tier.label} selected`);
                            }}
                            className={`flex min-h-[46px] w-full items-center justify-between gap-2 rounded-xl border px-2.5 py-2 text-left transition-colors cursor-pointer ${
                              selected
                                ? 'border-slate-900 bg-slate-900 text-white'
                                : 'border-slate-200 bg-white text-slate-800 hover:border-slate-900'
                            }`}
                          >
                            <span className="flex min-w-0 items-center gap-2.5">
                              <VehicleImage
                                categoryKey={mappedCategory}
                                vehicleId={mappedVehicleId}
                                label={cat?.nameEn || tier.label}
                                imageKey={cat?.imageKey}
                                approvedVehicleId={cat?.approvedVehicleId}
                                vehicleMake={cat?.vehicleMake}
                                vehicleModel={cat?.vehicleModel}
                                vehicleImage={cat?.vehicleImage}
                                alt={display.alt}
                                className="h-9 w-12 shrink-0 rounded-lg border border-slate-200 bg-[#161920]"
                              />
                              <span className="min-w-0">
                                <span className="block text-xs font-bold leading-tight">
                                  {tier.label}
                                </span>
                                <span
                                  className={`mt-0.5 block truncate text-[10px] leading-tight ${
                                    selected ? 'text-slate-300' : 'text-slate-500'
                                  }`}
                                >
                                  {display.isCustomAdminVehicle ? display.vehicleName : tier.subtitle}
                                </span>
                              </span>
                            </span>
                            {selected && (
                              <span className="shrink-0 text-[11px] font-bold text-[#A7F432]">
                                Active
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })()}

            {/* SOS / Emergency SMS Button inside Side Menu */}
            <div className="pt-1">
              <button
                type="button"
                onClick={() => setSafetyOpen((v) => !v)}
                aria-expanded={safetyOpen}
                className="flex min-h-[50px] w-full items-center justify-between gap-3 rounded-xl px-3 text-sm font-bold text-red-700 transition-colors hover:bg-red-50 cursor-pointer"
              >
                <span className="flex items-center gap-3 whitespace-nowrap">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-red-600 text-white">
                    <ShieldAlert className="h-4.5 w-4.5" strokeWidth={2.4} />
                  </span>
                  <span>Safety</span>
                </span>
                <ChevronDown
                  className={`h-4 w-4 shrink-0 text-red-500 transition-transform ${
                    safetyOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              <SafetyPanel open={safetyOpen} onClose={() => setSafetyOpen(false)} onNotify={onNotify} role="Customer" onOpenSupport={onOpenSupport} />{false && (
                <div className="mt-1.5 ml-3 mr-1 space-y-1.5 border-l border-red-200 pl-3">
                  {emergencyServices.map(({ id, label, number, Icon, colorClass, href }) => (
                    <a
                      key={id}
                      href={href}
                      onClick={() =>
                        onNotify(
                          id === 'sms'
                            ? 'Opening Emergency SMS with your location…'
                            : `Calling ${label} (${number})…`
                        )
                      }
                      className="flex min-h-[44px] w-full items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold text-slate-900 transition-colors hover:border-red-300 hover:bg-red-50/40"
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${colorClass}`}
                        >
                          <Icon className="h-4 w-4" />
                        </span>
                        <span className="truncate">{label}</span>
                      </span>
                      <span className="inline-flex shrink-0 items-center gap-1 font-mono text-xs font-bold text-slate-700">
                        {id !== 'sms' && <PhoneCall className="h-3 w-3 text-red-600" />}
                        {number}
                      </span>
                    </a>
                  ))}
                </div>
              )}
            </div> <button type="button" onClick={async () => { const u = 'https://arif-wala-pk.pages.dev'; if (navigator.share) { try { await navigator.share({ title: 'Arifwala PK', text: 'Join Arifwala PK', url: u }); } catch { /* cancelled */ } } else { await navigator.clipboard.writeText(u); onNotify('Invite link copied: ' + u); } }} className="flex min-h-[50px] w-full items-center gap-3 rounded-xl px-3 text-sm font-semibold text-slate-900 transition-colors hover:bg-slate-100"><Share2 className="h-5 w-5 text-emerald-700" /><span>Invite</span></button> </div> </nav>

        {/* App Brand Footer */}
        <div className="border-t border-slate-100 bg-slate-50/70 px-4 py-2.5">
          <div className="flex items-center gap-2.5">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-[#0F172A] shadow-xs">
              <img
                src="/assets/aistudio/Screenshot_2026-12-22-17-06-02-14_ae33c6f1cf6771e633bcb779de95c7e0_19cbf66b.jpg"
                alt="Arifwala PK"
                className="h-full w-full scale-110 object-cover"
              />
            </span>
            <span className="font-display text-xs font-extrabold text-slate-900">
              Arifwala PK
            </span>
          </div>
        </div>

        {/* Bottom Pinned Driver Mode Switch & Sign Out */}
        <div className="border-t border-slate-200 bg-white p-4 space-y-2">
          <PWAInstallButton />
          <button
            type="button"
            onClick={() => {
              onSwitchToDriverMode();
              onClose();
            }}
            className="flex min-h-[46px] w-full items-center justify-center rounded-xl bg-[#A7F432] px-4 font-display text-sm font-extrabold text-slate-900 transition-colors hover:bg-[#95E31F] active:scale-[0.98] cursor-pointer"
          >
            Driver mode
          </button>
          {onSignOut && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onSignOut();
              }}
              className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 text-xs font-bold text-slate-700 transition-colors hover:bg-red-50 hover:text-red-700 hover:border-red-200 cursor-pointer"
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
