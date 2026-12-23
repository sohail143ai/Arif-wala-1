import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Compass,
  Search,
  Star,
  Users,
} from 'lucide-react';
import { DriverRequestItem, PaymentMethod } from '../types/ride';
import { formatINR } from '../utils/fare';
import { formatDriverPaymentLabel } from './DriverPaymentsPanel';

const INTERCITY_HUB_CITIES = [
  'Lahore',
  'Karachi',
  'Islamabad',
  'Rawalpindi',
  'Multan',
  'Faisalabad',
  'Peshawar',
  'Quetta',
  'Hyderabad',
  'Sukkur',
  'Sialkot',
  'Gujranwala',
  'Bahawalpur',
  'Rahim Yar Khan',
  'Sargodha',
  'Abbottabad',
  'Murree',
  'Swat',
  'Gilgit',
  'Skardu',
  'Gwadar',
  'Muzaffarabad',
  'Arifwala',
  'Pakpattan',
  'Sahiwal',
  'Burewala',
  'Okara',
  'Kasur',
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

const INTERCITY_LEADS: IntercityDriverLead[] = [];

interface DriverCityToCityPanelProps {
  selectedCities: string[];
  commissionPct: number;
  autoDeductCommission: boolean;
  liveRequests: DriverRequestItem[];
  onClaimLiveRequest: (reqId: string, fare: number) => void;
  onUpdateSelectedCities: (cities: string[]) => void;
  onAcceptLead: (title: string, fare: number) => boolean;
  onBack: () => void;
  onNotify: (msg: string) => void;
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
  onNotify,
}: DriverCityToCityPanelProps) {
  const [searchText, setSearchText] = useState('');
  const [customCityInput, setCustomCityInput] = useState('');
  const [showAllPakistan, setShowAllPakistan] = useState(true);
  const [claimedIds, setClaimedIds] = useState<string[]>([]);
  const [packageActive, setPackageActive] = useState(false);
  const [ridesRemaining, setRidesRemaining] = useState(10);

  const handleBuyPackage = () => {
    setPackageActive(true);
    setRidesRemaining(10);
    onNotify('All-Pakistan City to City 10-Ride Package (Rs. 800, 24 Hours) activated!');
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
      onNotify('Pinned hubs limit 5 hai — "Pure Pakistan" mode se sab shahar dekh sakte hain');
      return;
    }
    onUpdateSelectedCities([...selectedCities, cityName]);
  };

  const handleAddCustomCity = () => {
    const clean = customCityInput.trim();
    if (!clean) return;
    if (selectedCities.includes(clean)) {
      setCustomCityInput('');
      return;
    }
    if (selectedCities.length >= 5) {
      onUpdateSelectedCities([...selectedCities.slice(1), clean]);
    } else {
      onUpdateSelectedCities([...selectedCities, clean]);
    }
    setCustomCityInput('');
    onNotify(`${clean} added to your Pakistan route list`);
  };

  const filteredLeads = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    const mappedLive: IntercityDriverLead[] = liveRequests
      .filter((r) => r.vehicleId === 'intercity' && r.status !== 'declined')
      .map((r) => ({
        id: r.id,
        riderName: r.riderName,
        riderRating: r.riderRating,
        fromCity: r.pickupName,
        toCity: r.dropName,
        distanceKm: r.distanceKm,
        passengers: 1,
        departureTime: 'Live Now',
        offeredFare: r.offeredFare,
        paymentMethod: r.paymentMethod,
        note: r.note,
      }));
    const combined = [...mappedLive, ...INTERCITY_LEADS];
    return combined.filter((lead) => {
      if (!showAllPakistan) {
        const fromLower = lead.fromCity.toLowerCase();
        const toLower = lead.toCity.toLowerCase();
        const matchesSelected = selectedCities.some(
          (c) =>
            fromLower.includes(c.toLowerCase()) || toLower.includes(c.toLowerCase())
        );
        if (!matchesSelected) return false;
      }
      if (!q) return true;
      return (
        lead.fromCity.toLowerCase().includes(q) ||
        lead.toCity.toLowerCase().includes(q) ||
        lead.riderName.toLowerCase().includes(q)
      );
    });
  }, [liveRequests, selectedCities, searchText, showAllPakistan]);

  const handleClaimLead = (lead: IntercityDriverLead) => {
    if (claimedIds.includes(lead.id)) return;
    const isLive = liveRequests.some((r) => r.id === lead.id);
    if (isLive) {
      onClaimLiveRequest(lead.id, lead.offeredFare);
      setClaimedIds((prev) => [...prev, lead.id]);
      if (packageActive && ridesRemaining > 0) {
        setRidesRemaining((c) => Math.max(0, c - 1));
      }
      return;
    }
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
        : `City to City request accepted: ${lead.fromCity} → ${lead.toCity}`
    );
  };

  return (
    <div className="space-y-4">
      {/* Header with Back Arrow */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-[38px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-900 shadow-sm transition-colors hover:bg-slate-900 hover:text-[#A7F432] dark:border-neutral-700 dark:bg-neutral-900 dark:text-white cursor-pointer"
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
              City to City Special Pass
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

      {/* All-Pakistan City Selector Card */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-100">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-[#01411C] dark:text-[#A7F432]">
              <Compass className="h-3.5 w-3.5" />
              All-Pakistan Sawari Finder
            </div>
            <h3 className="mt-0.5 font-display text-base font-extrabold text-slate-900 dark:text-white">
              Pure Pakistan mein sawari uthayein
            </h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-neutral-400">
              Punjab, Sindh, KPK, Balochistan, Islamabad &amp; GB — kahin bhi route add karein.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowAllPakistan((v) => !v)}
            className={`shrink-0 rounded-xl px-2.5 py-1.5 text-[10px] font-extrabold transition-colors cursor-pointer ${
              showAllPakistan
                ? 'bg-[#01411C] text-white dark:bg-[#A7F432] dark:text-slate-950'
                : 'border border-slate-200 bg-slate-50 text-slate-700 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200'
            }`}
          >
            {showAllPakistan ? 'All PK ON' : 'My Cities'}
          </button>
        </div>

        {/* Custom Pakistan city input */}
        <div className="flex items-center gap-1.5">
          <input
            type="text"
            value={customCityInput}
            onChange={(e) => setCustomCityInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleAddCustomCity();
              }
            }}
            placeholder="Koi bhi Pakistani shahar add karein (e.g. Vehari, Turbat, Hunza)…"
            className="h-9 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs text-slate-900 outline-none focus:border-slate-900 focus:bg-white dark:border-neutral-700 dark:bg-neutral-800 dark:text-white dark:placeholder:text-neutral-500 dark:focus:border-[#A7F432] dark:focus:bg-neutral-800"
          />
          <button
            type="button"
            onClick={handleAddCustomCity}
            className="h-9 rounded-xl bg-slate-900 px-3 text-xs font-bold text-[#A7F432] hover:bg-slate-800 dark:bg-[#A7F432] dark:text-slate-950 dark:hover:bg-[#95E31F] cursor-pointer"
          >
            Add
          </button>
        </div>

        {/* City Selection Grid */}
        <div className="flex max-h-36 flex-wrap gap-1.5 overflow-y-auto pr-1">
          {INTERCITY_HUB_CITIES.map((cityName) => {
            const active = selectedCities.includes(cityName);
            return (
              <button
                key={cityName}
                type="button"
                onClick={() => {
                  setShowAllPakistan(false);
                  toggleCity(cityName);
                }}
                className={`inline-flex min-h-[30px] items-center gap-1 rounded-xl border px-2.5 text-[11px] font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'border-[#01411C] bg-[#01411C] text-white dark:border-[#A7F432] dark:bg-[#A7F432] dark:text-slate-950'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-900 hover:bg-white dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-300 dark:hover:border-neutral-500 dark:hover:text-white'
                }`}
              >
                {active && <Check className="h-3 w-3" strokeWidth={3} />}
                {cityName}
              </button>
            );
          })}
        </div>

        {/* Search bar inside routes */}
        <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-neutral-700 dark:bg-neutral-800">
          <Search className="h-4 w-4 shrink-0 text-slate-400 dark:text-neutral-500" />
          <input
            type="text"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            placeholder="Route ya passenger name search karein…"
            className="w-full bg-transparent text-xs text-slate-900 outline-none placeholder:text-slate-400 dark:text-white dark:placeholder:text-neutral-500"
          />
        </div>
      </div>

      {/* Intercity Cancellation Warning Banner */}
      <div className="rounded-2xl border border-amber-200 bg-amber-50/80 p-3 text-xs text-amber-900 space-y-1 dark:border-amber-800/60 dark:bg-amber-950/50 dark:text-amber-200">
        <div className="font-bold flex items-center justify-between">
          <span>⚠️ City to City Driver Cancellation Warning</span>
          <span className="text-[10px] bg-amber-200 px-1.5 py-0.5 rounded text-amber-900">Rs. 200 Penalty</span>
        </div>
        <p className="text-[11px]">
          City-to-city sawari accept karne ke baad be-waja cancel karne par <strong>Rs. 200 jurmana (penalty)</strong> wallet se deduct hoga aur account temporary restrict ho sakta hai.
        </p>
      </div>

      {/* Matching Intercity Rides */}
      <div className="flex items-center justify-between px-0.5">
        <h4 className="font-display text-sm font-bold text-slate-900 dark:text-white">
          Available Sawariyan ({filteredLeads.length})
        </h4>
        <span className="truncate max-w-[180px] text-[11px] font-medium text-slate-500 dark:text-neutral-400">
          {showAllPakistan ? 'All Pakistan Routes' : selectedCities.join(', ')}
        </span>
      </div>

      {filteredLeads.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-5 py-8 text-center dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100">
          <p className="text-sm font-semibold text-slate-800 dark:text-white">
            Abhi koi live City to City ride request maujood nahi hai
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-neutral-400">
            Jab real passenger booking karega to yahan khud-ba-khud show ho jayegi.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredLeads.map((lead) => {
            const isClaimed = claimedIds.includes(lead.id);
            return (
              <article
                key={lead.id}
                className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2.5 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-100"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-neutral-400">
                      <span className="font-semibold text-slate-900 dark:text-white">{lead.riderName}</span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-0.5 text-slate-700 dark:text-neutral-300">
                        <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                        {lead.riderRating}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-0.5">
                        <Users className="h-3 w-3" />
                        {lead.passengers}
                      </span>
                    </div>
                    <div className="mt-1 font-display text-sm font-extrabold text-slate-900 dark:text-white">
                      {lead.fromCity} → {lead.toCity}
                    </div>
                    <div className="mt-0.5 font-mono text-[11px] tabular-nums text-slate-500 dark:text-neutral-400">
                      {lead.distanceKm} km · {lead.departureTime} ·{' '}
                      <span className="font-sans font-semibold text-slate-700 dark:text-neutral-300">
                        {formatDriverPaymentLabel(lead.paymentMethod)}
                      </span>
                    </div>
                    {lead.note && (
                      <p className="mt-1 text-xs text-slate-500 dark:text-neutral-400">“{lead.note}”</p>
                    )}
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-mono text-base font-bold tabular-nums text-slate-900 dark:text-white">
                      {formatINR(lead.offeredFare)}
                    </div>
                    <div className="text-[10px] text-slate-500 dark:text-neutral-400">Offer</div>
                    {autoDeductCommission && (
                      <div className="mt-0.5 font-mono text-[10px] font-semibold text-amber-700 dark:text-amber-400">
                        Fee: -{formatINR(Math.round((lead.offeredFare * commissionPct) / 100))}
                      </div>
                    )}
                  </div>
                </div>

                {isClaimed ? (
                  <div className="rounded-xl bg-[#ECFCCB] px-3 py-2 text-center text-xs font-bold text-emerald-900 dark:bg-emerald-950/70 dark:text-emerald-200">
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
