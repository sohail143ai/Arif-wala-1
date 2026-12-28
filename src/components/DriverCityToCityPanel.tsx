import { useEffect, useMemo, useState } from 'react';

import {
  ArrowLeft,
  Calendar,
  Check,
  ChevronRight,
  HelpCircle,
  MapPin,
  PhoneCall,
  Plus,
  Star,
  Users,
  X,
} from 'lucide-react';
import { DriverRequestItem, PaymentMethod } from '../types/ride';
import DriverAcceptedCustomerCard from './DriverAcceptedCustomerCard'; import { formatINR } from '../utils/fare';
import { formatDriverPaymentLabel } from './DriverPaymentsPanel';

const PUNJAB_CITIES_LIST = [
  'Lahore',
  'Rawalpindi',
  'Faisalabad',
  'Multan',
  'Gujranwala',
  'Sialkot',
  'Bahawalpur',
  'Sargodha',
  'Arifwala',
  'Sheikhupura',
  'Jhang',
  'Rahim Yar Khan',
  'Gujrat',
  'Kasur',
  'Sahiwal',
  'Wah Cantonment',
  'Dera Ghazi Khan',
  'Okara',
  'Chiniot',
  'Kamoke',
  'Hafizabad',
  'Sadiqabad',
  'Burewala',
  'Khanewal',
  'Muzaffargarh',
  'Mandi Bahauddin',
  'Abbottabad',
  'Jhelum',
  'Khanpur',
  'Pakpattan',
  'Daska',
  'Gojra',
  'Muridke',
  'Bahawalnagar',
  'Samundri',
  'Jaranwala',
  'Chishtian',
  'Attock',
  'Vehari',
  'Kot Addu',
  'Chakwal',
  'Mian Channu',
  'Layyah',
  'Taxila',
  'Nowshera',
  'Khushab',
  'Mianwali',
  'Lodhran',
  'Hasilpur',
  'Bhalwal',
];

interface IntercityDriverLead {
  id: string;
  riderName: string;
  riderPhone: string;
  riderRating: number;
  ordersCount: number;
  fromCity: string;
  toCity: string;
  distanceKm: number;
  passengers: number;
  departureTime: string;
  offeredFare: number;
  paymentMethod: PaymentMethod;
  rideType: 'Fast pickup' | 'Private ride' | 'Standard';
  note?: string;
}

const DEFAULT_INTERCITY_LEADS: IntercityDriverLead[] = [
  {
    id: 'ic_demo_1',
    riderName: 'Tajammal',
    riderPhone: '+92 300 1234567',
    riderRating: 4.9,
    ordersCount: 29,
    fromCity: 'Pakistan, Lahore Junction, Swami Nagar, Lahore',
    toCity: 'Chak 14/8 R, Mian Channu, Pakistan, Chak 14/8-AR',
    distanceKm: 260,
    passengers: 4,
    departureTime: 'As soon as possible',
    offeredFare: 13800,
    paymentMethod: 'cash',
    rideType: 'Fast pickup',
    note: 'Family trip with luggage',
  },
  {
    id: 'ic_demo_2',
    riderName: 'Muhammad Usman',
    riderPhone: '+92 301 9876543',
    riderRating: 4.85,
    ordersCount: 44,
    fromCity: 'Arifwala City Adda',
    toCity: 'Islamabad G-9 Markaz, Islamabad',
    distanceKm: 390,
    passengers: 3,
    departureTime: 'Today at 4:00 PM',
    offeredFare: 16500,
    paymentMethod: 'easypaisa',
    rideType: 'Private ride',
  },
  {
    id: 'ic_demo_3',
    riderName: 'Rashid Minhas',
    riderPhone: '+92 305 5551122',
    riderRating: 4.92,
    ordersCount: 62,
    fromCity: 'Multan Ghanta Ghar',
    toCity: 'Lahore Badshahi Mosque, Lahore',
    distanceKm: 340,
    passengers: 2,
    departureTime: 'Tomorrow morning',
    offeredFare: 11200,
    paymentMethod: 'cash',
    rideType: 'Fast pickup',
  },
];

interface DriverCityToCityPanelProps {
  selectedCities: string[];
  commissionPct: number;
  autoDeductCommission: boolean;
  liveRequests: DriverRequestItem[];
  onClaimLiveRequest: (reqId: string, fare: number) => void;
  onUpdateSelectedCities: (cities: string[]) => void;
  onAcceptLead: (title: string, fare: number) => boolean;
  onBack: () => void;
  onNotify: (msg: string) => void; walletBalance?: number; onWithdrawWallet?: (amount: number) => void;
}

export function DriverCityToCityPanel({
  selectedCities,
  commissionPct,
  autoDeductCommission,
  liveRequests,
  onClaimLiveRequest,
  onUpdateSelectedCities,
  onAcceptLead,
  onBack,
  onNotify, walletBalance = 0, onWithdrawWallet,
}: DriverCityToCityPanelProps) {
  const [fromCity, setFromCity] = useState(selectedCities[0] || 'Lahore');
  const [toCity, setToCity] = useState('');
  const [departureDate, setDepartureDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [notifyNewRequests, setNotifyNewRequests] = useState(true);
  const [acceptedOrdersCount, setAcceptedOrdersCount] = useState(8);
  const [claimedIds, setClaimedIds] = useState<string[]>([]);
  const [showCityPickerModal, setShowCityPickerModal] = useState(false);
  const [cityPickerTarget, setCityPickerTarget] = useState<'from' | 'to'>('from');
  const [citySearchQuery, setCitySearchQuery] = useState('');

  // Rs. 650 / 24 Hours / 10 Orders Package state
  const [packageActive, setPackageActive] = useState(false);
  const [ridesRemaining, setRidesRemaining] = useState(8); const [packageSecondsLeft, setPackageSecondsLeft] = useState(0); useEffect(() => { if (packageSecondsLeft <= 0) return; const t = setInterval(() => setPackageSecondsLeft((s) => Math.max(0, s - 1)), 1000); return () => clearInterval(t); }, [packageSecondsLeft > 0]);
  const [showPaymentModal, setShowPaymentModal] = useState(false);

  const filteredPunjabCities = useMemo(() => {
    const q = citySearchQuery.trim().toLowerCase();
    if (!q) return PUNJAB_CITIES_LIST;
    return PUNJAB_CITIES_LIST.filter((c) => c.toLowerCase().includes(q));
  }, [citySearchQuery]);

  const filteredLeads = useMemo(() => {
    const mappedLive: IntercityDriverLead[] = liveRequests
      .filter((r) => r.vehicleId === 'intercity' && r.status !== 'declined')
      .map((r) => ({
        id: r.id,
        riderName: r.riderName,
        riderPhone: r.riderPhone || '',
        riderRating: r.riderRating,
        ordersCount: r.riderTrips || 0,
        fromCity: r.pickupName,
        toCity: r.dropName,
        distanceKm: r.distanceKm,
        passengers: 3,
        departureTime: 'As soon as possible',
        offeredFare: r.offeredFare,
        paymentMethod: r.paymentMethod,
        rideType: 'Fast pickup',
        note: r.note,
      }));
    const combined = [...mappedLive];
    return combined.filter((lead) => {
      if (fromCity.trim() && !lead.fromCity.toLowerCase().includes(fromCity.toLowerCase())) {
        return false;
      }
      if (toCity.trim() && !lead.toCity.toLowerCase().includes(toCity.toLowerCase())) {
        return false;
      }
      return true;
    });
  }, [liveRequests, fromCity, toCity]);

  const handleClaimLead = (lead: IntercityDriverLead) => {
    if (claimedIds.includes(lead.id)) return;
    const isLive = liveRequests.some((r) => r.id === lead.id);
    if (isLive) {
      onClaimLiveRequest(lead.id, lead.offeredFare);
      setClaimedIds((prev) => [...prev, lead.id]);
      setAcceptedOrdersCount((c) => c + 1);
      onNotify(`Sawari accepted! Sawari ko call karein: ${lead.riderPhone}`);
      return;
    }
    const accepted = onAcceptLead(`${lead.fromCity} → ${lead.toCity}`, lead.offeredFare);
    if (!accepted) return;
    setClaimedIds((prev) => [...prev, lead.id]);
    setAcceptedOrdersCount((c) => c + 1);
    const fee = autoDeductCommission
      ? Math.round((lead.offeredFare * commissionPct) / 100)
      : 0;
    onNotify(
      autoDeductCommission && fee > 0
        ? `Accepted! ${formatINR(fee)} commission auto-cut. Call rider: ${lead.riderPhone}`
        : `City to City request accepted! Sawari phone: ${lead.riderPhone}`
    );
  };

  const handlePurchasePass = () => { if (walletBalance < 650) { onNotify('Insufficient Driver Wallet balance. Please top up Rs. 650 in your Driver Wallet first, then activate City to City.'); return; } onWithdrawWallet?.(650);
    setPackageActive(true);
    setRidesRemaining(8); setPackageSecondsLeft(24 * 60 * 60);
    setShowPaymentModal(false);
    onNotify('Punjab City to City Pass (Rs. 650 cut from Driver Wallet, 8 Orders, 24 Hours) successfully activated!');
  };

  return (
    <div className="space-y-4 pb-24 text-white">
      {liveRequests.filter((r) => r.status === 'accepted').slice(-1).map((r) => (<DriverAcceptedCustomerCard key={r.id} request={r} />))} {/* Top Header: Back + Title */}
      <div className="flex items-center justify-between gap-2 border-b border-neutral-800 pb-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-[38px] items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-900 px-3 py-1.5 text-xs font-bold text-white shadow-sm transition-colors hover:border-[#B6FF1A] cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" strokeWidth={2.5} />
          Driver Mode
        </button>
        <span className="font-display text-base font-extrabold text-white">
          City to City
        </span>
        <span className="w-16" aria-hidden="true" />
      </div>

      {/* From (A), To (B) with Plus button listing all Punjab cities */}
      <div className="rounded-2xl border border-neutral-800 bg-[#1A1D1A] p-4 space-y-3 shadow-lg">
        {/* From Field (A) with Plus button */}
        <div className="flex items-center justify-between gap-3 rounded-xl border border-neutral-700/80 bg-[#222521] px-3.5 py-3">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-blue-600 font-bold text-white text-xs">
              A
            </span>
            <input
              type="text"
              value={fromCity}
              onChange={(e) => setFromCity(e.target.value)}
              placeholder="From City (e.g. Lahore)"
              className="w-full bg-transparent text-sm font-bold text-white outline-none placeholder:text-neutral-500"
            />
          </div>
          <button
            type="button"
            onClick={() => {
              setCityPickerTarget('from');
              setCitySearchQuery('');
              setShowCityPickerModal(true);
            }}
            aria-label="Open Punjab cities list"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-neutral-800 text-[#B6FF1A] hover:bg-neutral-700 cursor-pointer"
          >
            <Plus className="h-5 w-5" strokeWidth={2.5} />
          </button>
        </div>

        {/* To Field (B) with Plus button */}
        <div className="flex items-center justify-between gap-3 rounded-xl border border-neutral-700/80 bg-[#222521] px-3.5 py-3">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-600 font-bold text-white text-xs">
              B
            </span>
            <input
              type="text"
              value={toCity}
              onChange={(e) => setToCity(e.target.value)}
              placeholder="To (Destination City)"
              className="w-full bg-transparent text-sm font-bold text-white outline-none placeholder:text-neutral-500"
            />
          </div>
          <button
            type="button"
            onClick={() => {
              setCityPickerTarget('to');
              setCitySearchQuery('');
              setShowCityPickerModal(true);
            }}
            aria-label="Open Punjab destination cities list"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-neutral-800 text-[#B6FF1A] hover:bg-neutral-700 cursor-pointer"
          >
            <Plus className="h-5 w-5" strokeWidth={2.5} />
          </button>
        </div>

        {/* When Field */}
        <div className="flex items-center gap-3 rounded-xl border border-neutral-700/80 bg-[#222521] px-3.5 py-3">
          <Calendar className="h-5 w-5 shrink-0 text-neutral-400" /><button type="button" onClick={() => setDepartureDate(new Date().toISOString().slice(0, 10))} className="rounded-lg bg-[#CCFF00] px-2.5 py-1 text-xs font-extrabold text-slate-950">Today</button>
          <input
            type="date" value={departureDate}
            onChange={(e) => setDepartureDate(e.target.value)}
            placeholder="When (e.g. As soon as possible / Date)"
            className="w-full bg-transparent text-xs font-semibold text-white outline-none placeholder:text-neutral-500"
          />
        </div>
      </div>

      {/* Notify me about new requests toggle */}
      <div className="flex items-center justify-between rounded-2xl border border-neutral-800 bg-[#1A1D1A] px-4 py-3.5">
        <div className="flex items-center gap-2">
          <span className="text-xs font-bold text-white">Notify me about new requests</span>
          <HelpCircle className="h-4 w-4 text-neutral-400" />
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={notifyNewRequests}
          onClick={() => {
            setNotifyNewRequests((v) => !v);
            onNotify(!notifyNewRequests ? 'Live notifications enabled for new intercity requests' : 'Live notifications paused');
          }}
          className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
            notifyNewRequests ? 'bg-[#B6FF1A]' : 'bg-neutral-700'
          }`}
        >
          <span
            className={`inline-block h-4 w-4 transform rounded-full bg-slate-950 transition-transform ${
              notifyNewRequests ? 'translate-x-6' : 'translate-x-1'
            }`}
          />
        </button>
      </div>

      {/* accepted orders · ${packageSecondsLeft > 0 ? String(Math.floor(packageSecondsLeft / 3600)).padStart(2, '0') + ':' + String(Math.floor((packageSecondsLeft % 3600) / 60)).padStart(2, '0') + ':' + String(packageSecondsLeft % 60).padStart(2, '0') : '24:00:00'} / Get Access Card with Rs. 650 / 24 Hours / 10 Orders payment option */}
      <div className="flex items-center justify-between rounded-2xl border border-neutral-800 bg-[#1A1D1A] px-4 py-3.5 shadow-md">
        <div className="flex items-center gap-3 min-w-0">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-neutral-800 text-[#B6FF1A]">
            <Users className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <div className="text-sm font-bold text-white truncate">
              {packageActive ? `${ridesRemaining} orders remaining (24h)` : `${acceptedOrdersCount} accepted orders · ${packageSecondsLeft > 0 ? String(Math.floor(packageSecondsLeft / 3600)).padStart(2, '0') + ':' + String(Math.floor((packageSecondsLeft % 3600) / 60)).padStart(2, '0') + ':' + String(packageSecondsLeft % 60).padStart(2, '0') : '24:00:00'}`}
            </div>
            <div className="text-[11px] text-neutral-400 truncate">
              {packageActive ? 'Rs. 650 Punjab Pass Active · ' + String(Math.floor(packageSecondsLeft / 3600)).padStart(2, '0') + ':' + String(Math.floor((packageSecondsLeft % 3600) / 60)).padStart(2, '0') + ':' + String(packageSecondsLeft % 60).padStart(2, '0') : 'Rs. 650 company fee · 8 orders · 24 hours · Easypaisa / JazzCash / Driver Wallet se cut · 24 hours'}
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setShowPaymentModal(true)}
          className="rounded-xl bg-rose-500 px-4 py-2 font-display text-xs font-bold text-white transition-colors hover:bg-rose-600 cursor-pointer shrink-0 whitespace-nowrap"
        >
          {packageActive ? 'Extend Pass' : 'Get access'}
        </button>
      </div>

      {/* Available Intercity Requests List */}
      <div className="space-y-3 pt-2">
        <div className="text-xs font-extrabold uppercase tracking-wider text-neutral-400">
          Available Intercity Leads ({filteredLeads.length})
        </div>

        {filteredLeads.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-neutral-800 bg-[#1A1D1A] p-8 text-center text-neutral-400 text-xs">
            No intercity requests match your route filters right now.
          </div>
        ) : (
          filteredLeads.map((lead) => {
            const isClaimed = claimedIds.includes(lead.id);
            return (
              <article
                key={lead.id}
                className="rounded-2xl border border-neutral-800 bg-[#1A1D1A] p-4 space-y-3 shadow-md"
              >
                {/* Header Fare & Tags */}
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="font-mono text-xl font-extrabold text-white">
                      {formatINR(lead.offeredFare)}{' '}
                      <span className="text-xs font-normal text-neutral-400">
                        for {lead.passengers} passenger{lead.passengers === 1 ? '' : 's'}
                      </span>
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      <span className="rounded-md bg-[#B6FF1A]/15 px-2 py-0.5 text-[10px] font-bold text-[#B6FF1A]">
                        {lead.rideType}
                      </span>
                      <span className="rounded-md bg-neutral-800 px-2 py-0.5 text-[10px] font-semibold text-neutral-300">
                        Private ride
                      </span>
                      <span className="rounded-md bg-neutral-800 px-2 py-0.5 text-[10px] font-semibold text-neutral-300">
                        {formatDriverPaymentLabel(lead.paymentMethod)}
                      </span>
                    </div>
                  </div>
                  <div className="text-right">
                    <span className="text-[10px] font-medium text-neutral-400">
                      {lead.distanceKm} km trip
                    </span>
                  </div>
                </div>

                {/* Departure Time */}
                <div className="text-xs font-semibold text-neutral-200">
                  {lead.departureTime}
                </div>

                {/* Origin (A) & Destination (B) */}
                <div className="space-y-2 rounded-xl bg-[#222521] p-3 text-xs">
                  <div className="flex items-start gap-2.5">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded bg-blue-600 font-bold text-[10px] text-white">
                      A
                    </span>
                    <span className="leading-snug text-white font-medium">{lead.fromCity}</span>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded bg-emerald-600 font-bold text-[10px] text-white">
                      B
                    </span>
                    <span className="leading-snug text-white font-medium">{lead.toCity}</span>
                  </div>
                </div>

                {/* Footer: Rider info + Call button / Accept button */}
                <div className="flex items-center justify-between border-t border-neutral-800 pt-3">
                  <div className="flex items-center gap-2">
                    <span className="flex h-8 w-8 items-center justify-center rounded-full bg-neutral-800 text-neutral-300">
                      <MapPin className="h-4 w-4" />
                    </span>
                    <div>
                      <div className="text-xs font-bold text-white">{lead.riderName}</div>
                      <div className="flex items-center gap-1 text-[10px] text-neutral-400">
                        <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                        <span>{lead.riderRating}</span>
                        <span>·</span>
                        <span>{lead.ordersCount} orders</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <a
                      href={`tel:${lead.riderPhone.replace(/\s+/g, '')}`}
                      aria-label="Call passenger"
                      className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-600 text-white transition-colors hover:bg-emerald-500 cursor-pointer"
                      title={`Call ${lead.riderName}: ${lead.riderPhone}`}
                    >
                      <PhoneCall className="h-4 w-4" />
                    </a>

                    {isClaimed ? (
                      <span className="rounded-xl bg-[#B6FF1A] px-3 py-2 text-xs font-bold text-slate-950">
                        Accepted
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleClaimLead(lead)}
                        className="inline-flex items-center gap-1 rounded-xl bg-[#B6FF1A] px-4 py-2 font-display text-xs font-extrabold text-slate-950 transition-colors hover:bg-[#A5EC10] cursor-pointer"
                      >
                        <span>Accept Order · ⏱ 05:00</span>
                        <ChevronRight className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })
        )}
      </div>

      {/* Punjab City Picker Modal (triggered by Plus button) */}
      {showCityPickerModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4">
          <div className="w-full max-w-lg rounded-t-3xl sm:rounded-2xl border border-neutral-800 bg-[#1A1D1A] p-5 text-white shadow-2xl space-y-4 max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between border-b border-neutral-800 pb-3">
              <h3 className="font-display text-base font-extrabold text-white">
                Select {cityPickerTarget === 'from' ? 'Origin (A)' : 'Destination (B)'} City (Suba Punjab)
              </h3>
              <button
                type="button"
                onClick={() => setShowCityPickerModal(false)}
                className="flex h-9 w-9 items-center justify-center rounded-xl bg-neutral-800 text-neutral-400 hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="relative">
              <input
                type="text"
                value={citySearchQuery}
                onChange={(e) => setCitySearchQuery(e.target.value)}
                placeholder="Search Punjab city..."
                className="h-10 w-full rounded-xl border border-neutral-700 bg-neutral-900 px-3 text-xs text-white outline-none focus:border-[#B6FF1A]"
              />
            </div>

            <div className="panel-scroll flex-1 overflow-y-auto space-y-1 pr-1">
              {filteredPunjabCities.map((cityName) => (
                <button
                  key={cityName}
                  type="button"
                  onClick={() => {
                    if (cityPickerTarget === 'from') {
                      setFromCity(cityName);
                    } else {
                      setToCity(cityName);
                    }
                    setShowCityPickerModal(false);
                    onNotify(`Selected: ${cityName}`);
                  }}
                  className="flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-left text-xs font-semibold text-neutral-200 transition-colors hover:bg-neutral-800 hover:text-white cursor-pointer"
                >
                  <span>{cityName}</span>
                  <Check className="h-4 w-4 text-[#B6FF1A] opacity-0 hover:opacity-100" />
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Rs. 650 / 24 Hours / 10 Orders Payment Modal */}
      {showPaymentModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl border border-neutral-800 bg-[#1A1D1A] p-6 text-white shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-neutral-800 pb-3">
              <h3 className="font-display text-base font-extrabold text-white">
                City to City Access Pass
              </h3>
              <button
                type="button"
                onClick={() => setShowPaymentModal(false)}
                className="flex h-9 w-9 items-center justify-center rounded-xl bg-neutral-800 text-neutral-400 hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="rounded-xl bg-[#222521] p-3.5 space-y-2">
                <div className="flex items-center justify-between font-bold text-white">
                  <span>Punjab Intercity Pass</span>
                  <span className="font-mono text-base text-[#B6FF1A]">Rs. 650</span>
                </div>
                <p className="text-neutral-300">
                  • 8 Intercity Orders<br />
                  • 24 Hours Validity<br />
                  • Unlimited route lead access across Suba Punjab
                </p>
              </div>

              <div className="space-y-2 pt-1">
                <span className="font-bold text-white">Select Payment Method</span>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={handlePurchasePass}
                    className="flex min-h-[44px] items-center justify-center rounded-xl bg-[#B6FF1A] px-3 font-bold text-slate-950 transition-colors hover:bg-[#A5EC10] cursor-pointer"
                  >
                    Easypaisa (Rs. 650)
                  </button>
                  <button
                    type="button"
                    onClick={handlePurchasePass}
                    className="flex min-h-[44px] items-center justify-center rounded-xl bg-[#B6FF1A] px-3 font-bold text-slate-950 transition-colors hover:bg-[#A5EC10] cursor-pointer"
                  >
                    JazzCash (Rs. 650)</button><button type="button" onClick={handlePurchasePass} className="flex min-h-[44px] items-center justify-center rounded-xl bg-white px-3 font-bold text-slate-950">Driver Wallet (Rs. 650)
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
