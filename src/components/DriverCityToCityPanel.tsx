import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Compass,
  Search,
  Star,
  Users,
} from 'lucide-react';
import { PaymentMethod } from '../types/ride';
import { formatINR } from '../utils/fare';
import { formatDriverPaymentLabel } from './DriverPaymentsPanel';

const INTERCITY_HUB_CITIES = [
  'Arifwala',
  'Pakpattan',
  'Sahiwal',
  'Burewala',
  'Okara',
  'Lahore',
  'Multan',
  'Bahawalnagar',
  'Faisalabad',
  'Chichawatni',
  'Kasur',
  'Islamabad',
];

interface IntercityDriverLead {
  id: string;
  riderName: string;
  riderRating: number;
  fromCity: string;
  toCity: string;
  distanceKm: number;
  passengers: number;
  departureTime: string;
  offeredFare: number;
  paymentMethod: PaymentMethod;
  note?: string;
}

const INTERCITY_LEADS: IntercityDriverLead[] = [
  {
    id: 'ic_1',
    riderName: 'Tariq Mahmood',
    riderRating: 4.91,
    fromCity: 'Arifwala',
    toCity: 'Sahiwal',
    distanceKm: 44,
    passengers: 3,
    departureTime: 'Today · 10:30 AM',
    offeredFare: 2600,
    paymentMethod: 'cash',
    note: 'AC Car preferred, 2 bags',
  },
  {
    id: 'ic_2',
    riderName: 'Ayesha Siddiqui',
    riderRating: 4.96,
    fromCity: 'Arifwala',
    toCity: 'Pakpattan',
    distanceKm: 28,
    passengers: 2,
    departureTime: 'Today · 11:15 AM',
    offeredFare: 1700,
    paymentMethod: 'easypaisa',
    note: 'Pickup near Fawara Chowk',
  },
  {
    id: 'ic_3',
    riderName: 'Muhammad Imran',
    riderRating: 4.84,
    fromCity: 'Arifwala',
    toCity: 'Burewala',
    distanceKm: 52,
    passengers: 4,
    departureTime: 'Today · 12:00 PM',
    offeredFare: 3100,
    paymentMethod: 'jazzcash',
  },
  {
    id: 'ic_4',
    riderName: 'Nadia Bashir',
    riderRating: 4.9,
    fromCity: 'Pakpattan',
    toCity: 'Lahore',
    distanceKm: 192,
    passengers: 3,
    departureTime: 'Today · 02:00 PM',
    offeredFare: 9500,
    paymentMethod: 'bank',
    note: 'Drop near Thokar Niaz Baig',
  },
  {
    id: 'ic_5',
    riderName: 'Salman Gill',
    riderRating: 4.88,
    fromCity: 'Sahiwal',
    toCity: 'Okara',
    distanceKm: 39,
    passengers: 2,
    departureTime: 'Today · 01:30 PM',
    offeredFare: 2400,
    paymentMethod: 'easypaisa',
  },
  {
    id: 'ic_6',
    riderName: 'Faisal Nadeem',
    riderRating: 4.92,
    fromCity: 'Burewala',
    toCity: 'Multan',
    distanceKm: 128,
    passengers: 4,
    departureTime: 'Today · 03:00 PM',
    offeredFare: 6800,
    paymentMethod: 'jazzcash',
    note: 'Family trip',
  },
  {
    id: 'ic_7',
    riderName: 'Zara Khalid',
    riderRating: 4.95,
    fromCity: 'Arifwala',
    toCity: 'Lahore',
    distanceKm: 205,
    passengers: 2,
    departureTime: 'Tomorrow · 07:00 AM',
    offeredFare: 10200,
    paymentMethod: 'bank',
  },
  {
    id: 'ic_8',
    riderName: 'Hamza Qureshi',
    riderRating: 4.82,
    fromCity: 'Bahawalnagar',
    toCity: 'Arifwala',
    distanceKm: 64,
    passengers: 3,
    departureTime: 'Today · 04:00 PM',
    offeredFare: 3600,
    paymentMethod: 'cash',
  },
  {
    id: 'ic_9',
    riderName: 'Sobia Rasheed',
    riderRating: 4.93,
    fromCity: 'Faisalabad',
    toCity: 'Sahiwal',
    distanceKm: 112,
    passengers: 2,
    departureTime: 'Today · 05:30 PM',
    offeredFare: 5900,
    paymentMethod: 'easypaisa',
  },
  {
    id: 'ic_10',
    riderName: 'Adnan Malik',
    riderRating: 4.87,
    fromCity: 'Chichawatni',
    toCity: 'Arifwala',
    distanceKm: 58,
    passengers: 1,
    departureTime: 'Today · 06:00 PM',
    offeredFare: 3200,
    paymentMethod: 'cash',
  },
  {
    id: 'ic_11',
    riderName: 'Rizwan Akram',
    riderRating: 4.9,
    fromCity: 'Kasur',
    toCity: 'Lahore',
    distanceKm: 56,
    passengers: 3,
    departureTime: 'Today · 04:30 PM',
    offeredFare: 3400,
    paymentMethod: 'jazzcash',
  },
  {
    id: 'ic_12',
    riderName: 'Hina Safdar',
    riderRating: 4.94,
    fromCity: 'Lahore',
    toCity: 'Islamabad',
    distanceKm: 375,
    passengers: 2,
    departureTime: 'Tomorrow · 08:00 AM',
    offeredFare: 16500,
    paymentMethod: 'bank',
    note: 'Motorway M2 route',
  },
];

interface DriverCityToCityPanelProps {
  selectedCities: string[];
  commissionPct: number;
  autoDeductCommission: boolean;
  onUpdateSelectedCities: (cities: string[]) => void;
  onAcceptLead: (title: string, fare: number) => boolean;
  onBack: () => void;
  onNotify: (msg: string) => void;
}

export function DriverCityToCityPanel({
  selectedCities,
  commissionPct,
  autoDeductCommission,
  onUpdateSelectedCities,
  onAcceptLead,
  onBack,
  onNotify,
}: DriverCityToCityPanelProps) {
  const [searchText, setSearchText] = useState('');
  const [claimedIds, setClaimedIds] = useState<string[]>([]);
  const [packageActive, setPackageActive] = useState(false);
  const [ridesRemaining, setRidesRemaining] = useState(10);

  const handleBuyPackage = () => {
    setPackageActive(true);
    setRidesRemaining(10);
    onNotify('Intercity 10-Ride Package (Rs. 800, 24 Hours) activated successfully!');
  };

  const toggleCity = (cityName: string) => {
    const exists = selectedCities.includes(cityName);
    if (exists) {
      if (selectedCities.length <= 1) {
        onNotify('Kam az kam 1 shahar muntakhib rehna zaroori hai');
        return;
      }
      onUpdateSelectedCities(selectedCities.filter((c) => c !== cityName));
      return;
    }
    if (selectedCities.length >= 5) {
      onNotify('Aap zyada se zyada 5 shahar select kar sakte hain');
      return;
    }
    onUpdateSelectedCities([...selectedCities, cityName]);
  };

  const filteredLeads = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return INTERCITY_LEADS.filter((lead) => {
      const matchesSelected =
        selectedCities.includes(lead.fromCity) || selectedCities.includes(lead.toCity);
      if (!matchesSelected) return false;
      if (!q) return true;
      return (
        lead.fromCity.toLowerCase().includes(q) ||
        lead.toCity.toLowerCase().includes(q) ||
        lead.riderName.toLowerCase().includes(q)
      );
    });
  }, [selectedCities, searchText]);

  const handleClaimLead = (lead: IntercityDriverLead) => {
    if (claimedIds.includes(lead.id)) return;
    const accepted = onAcceptLead(`${lead.fromCity} → ${lead.toCity}`, lead.offeredFare);
    if (!accepted) return;
    setClaimedIds((prev) => [...prev, lead.id]);
    if (packageActive && ridesRemaining > 0) {
      setRidesRemaining((c) => Math.max(0, c - 1));
    }
    const fee = autoDeductCommission
      ? Math.round((lead.offeredFare * commissionPct) / 100)
      : 0;
    onNotify(
      autoDeductCommission && fee > 0
        ? `Accepted! ${formatINR(fee)} (${commissionPct}%) commission auto-cut to Company Khata`
        : `Intercity request accepted: ${lead.fromCity} → ${lead.toCity}`
    );
  };

  return (
    <div className="space-y-4">
      {/* Header with Back Arrow */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-[38px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-900 shadow-sm transition-colors hover:bg-slate-900 hover:text-[#A7F432] cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" strokeWidth={2.5} />
          Driver Mode
        </button>
        <span className="rounded-lg bg-slate-900 px-2.5 py-1 font-mono text-[11px] font-bold text-[#A7F432]">
          {selectedCities.length}/5 Cities
        </span>
      </div>

      {/* City-to-City 10-Ride / Rs. 800 / 24-Hour Package Card */}
      <div className="rounded-2xl border border-slate-900 bg-slate-900 p-4 text-white space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-[11px] font-bold text-[#A7F432]">
              Intercity Special Pass (City-to-City)
            </div>
            <h3 className="mt-0.5 font-display text-base font-extrabold">
              10 Rides · Rs. 800 · 24 Hours
            </h3>
            <p className="mt-1 text-xs text-slate-300">
              City-to-city safar ke liye yeh special package active karein aur 24 ghante mein 10 intercity rides claim karein.
            </p>
          </div>
          <div className="font-mono text-xl font-bold tabular-nums text-[#A7F432] shrink-0">
            Rs. 800
          </div>
        </div>

        {packageActive ? (
          <div className="flex items-center justify-between rounded-xl bg-slate-800 p-3 text-xs">
            <div>
              <div className="font-bold text-[#A7F432]">Package Active</div>
              <div className="text-[11px] text-slate-300">
                {ridesRemaining} rides remaining · 24h validity
              </div>
            </div>
            <span className="rounded-lg bg-[#A7F432] px-3 py-1.5 font-bold text-slate-900 text-xs">
              Active Pass
            </span>
          </div>
        ) : (
          <button
            type="button"
            onClick={handleBuyPackage}
            className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#A7F432] px-4 text-xs font-bold text-slate-900 transition-colors hover:bg-[#95E31F] cursor-pointer"
          >
            <span>Activate 10-Ride Package (Rs. 800)</span>
          </button>
        )}
      </div>

      {/* Up to 5 Cities Selector Card */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-slate-500">
              <Compass className="h-3.5 w-3.5 text-slate-900" />
              City to City Sawari Finder
            </div>
            <h3 className="mt-0.5 font-display text-base font-extrabold text-slate-900">
              Apne 5 shahar select karein
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              In selected shahron ke darmiyan jaane wali intercity sawariyan neeche dikhengi.
            </p>
          </div>
        </div>

        {/* City Selection Grid */}
        <div className="flex flex-wrap gap-1.5">
          {INTERCITY_HUB_CITIES.map((cityName) => {
            const active = selectedCities.includes(cityName);
            const disabledAdd = !active && selectedCities.length >= 5;
            return (
              <button
                key={cityName}
                type="button"
                onClick={() => toggleCity(cityName)}
                className={`inline-flex min-h-[34px] items-center gap-1 rounded-xl border px-3 text-xs font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'border-slate-900 bg-slate-900 text-[#A7F432]'
                    : disabledAdd
                    ? 'border-slate-200 bg-slate-50 text-slate-400 hover:border-amber-300'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-900 hover:bg-white'
                }`}
              >
                {active && <Check className="h-3 w-3" strokeWidth={3} />}
                {cityName}
              </button>
            );
          })}
        </div>

        {/* Search bar inside selected routes */}
        <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
          <Search className="h-4 w-4 shrink-0 text-slate-400" />
          <input
            type="text"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            placeholder="Route ya passenger name search karein…"
            className="w-full bg-transparent text-xs text-slate-900 outline-none placeholder:text-slate-400"
          />
        </div>
      </div>

      {/* Intercity Cancellation Warning Banner */}
      <div className="rounded-2xl border border-amber-200 bg-amber-50/80 p-3 text-xs text-amber-900 space-y-1">
        <div className="font-bold flex items-center justify-between">
          <span>⚠️ Intercity Driver Cancellation Warning</span>
          <span className="text-[10px] bg-amber-200 px-1.5 py-0.5 rounded text-amber-900">Rs. 200 Penalty</span>
        </div>
        <p className="text-[11px]">
          City-to-city sawari accept karne ke baad be-waja cancel karne par <strong>Rs. 200 jurmana (penalty)</strong> wallet se deduct hoga aur account temporary restrict ho sakta hai.
        </p>
      </div>

      {/* Matching Intercity Rides */}
      <div className="flex items-center justify-between px-0.5">
        <h4 className="font-display text-sm font-bold text-slate-900">
          Available Sawariyan ({filteredLeads.length})
        </h4>
        <span className="truncate max-w-[180px] text-[11px] font-medium text-slate-500">
          {selectedCities.join(', ')}
        </span>
      </div>

      {filteredLeads.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-5 py-8 text-center">
          <p className="text-sm font-semibold text-slate-800">
            In shahron ke liye abhi koi matching sawari nahi
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Upar se Arifwala, Pakpattan, Sahiwal, Burewala ya Lahore add karein.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredLeads.map((lead) => {
            const isClaimed = claimedIds.includes(lead.id);
            return (
              <article
                key={lead.id}
                className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                      <span className="font-semibold text-slate-900">{lead.riderName}</span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-0.5 text-slate-700">
                        <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                        {lead.riderRating}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-0.5">
                        <Users className="h-3 w-3" />
                        {lead.passengers}
                      </span>
                    </div>
                    <div className="mt-1 font-display text-sm font-extrabold text-slate-900">
                      {lead.fromCity} → {lead.toCity}
                    </div>
                    <div className="mt-0.5 font-mono text-[11px] tabular-nums text-slate-500">
                      {lead.distanceKm} km · {lead.departureTime} ·{' '}
                      <span className="font-sans font-semibold text-slate-700">
                        {formatDriverPaymentLabel(lead.paymentMethod)}
                      </span>
                    </div>
                    {lead.note && (
                      <p className="mt-1 text-xs text-slate-500">“{lead.note}”</p>
                    )}
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-mono text-base font-bold tabular-nums text-slate-900">
                      {formatINR(lead.offeredFare)}
                    </div>
                    <div className="text-[10px] text-slate-500">Offer</div>
                    {autoDeductCommission && (
                      <div className="mt-0.5 font-mono text-[10px] font-semibold text-amber-700">
                        Fee: -{formatINR(Math.round((lead.offeredFare * commissionPct) / 100))}
                      </div>
                    )}
                  </div>
                </div>

                {isClaimed ? (
                  <div className="rounded-xl bg-[#ECFCCB] px-3 py-2 text-center text-xs font-bold text-emerald-900">
                    Sawari Accepted · Contact ready for {lead.fromCity} pickup
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleClaimLead(lead)}
                    className="flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-xl bg-[#A7F432] px-4 text-xs font-bold text-slate-900 transition-colors hover:bg-[#95E31F] cursor-pointer"
                  >
                    <Check className="h-3.5 w-3.5" strokeWidth={2.5} />
                    Sawari Accept Karein · {formatINR(lead.offeredFare)}
                  </button>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
