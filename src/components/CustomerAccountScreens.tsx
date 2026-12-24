import { useRef, useState } from 'react';
import {
  ArrowLeft,
  Bell,
  Bookmark,
  Camera,
  ChevronDown,
  ChevronRight,
  CreditCard,
  Globe2,
  Headphones,
  LogOut,
  Moon,
  PhoneCall,
  Plus,
  Send,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Trash2,
  User,
  Wallet,
  WifiOff,
  Banknote,
} from 'lucide-react';
import { CustomerProfile, SavedPlace } from '../types/ride';
import { AppLanguage } from './OnboardingFlow';

export type AccountScreenTab =
  | 'settings'
  | 'edit_profile'
  | 'payments'
  | 'saved_places'
  | 'notifications'
  | 'privacy'
  | 'help';

export interface NotificationPrefs {
  rideUpdates: boolean;
  offers: boolean;
  promotions: boolean;
  sound: boolean;
  vibration: boolean;
}

export interface SavedPaymentItem {
  id: string;
  type: 'cash' | 'wallet' | 'card';
  label: string;
  detail: string;
  isDefault: boolean;
}

interface CustomerAccountScreensProps {
  initialTab: AccountScreenTab;
  profile: CustomerProfile;
  savedPlaces: SavedPlace[];
  language: AppLanguage;
  darkMode: boolean;
  notifPrefs: NotificationPrefs;
  onUpdateProfile: (next: CustomerProfile) => void;
  onChangeLanguage: (lang: AppLanguage) => void;
  onToggleDarkMode: () => void;
  onUpdateNotifPrefs: (next: NotificationPrefs) => void;
  onAddSavedPlace: (label: string, name: string, area: string) => void;
  onDeleteSavedPlace: (id: string) => void;
  onDeleteAccount: () => void;
  onLogOut: () => void;
  onBack: () => void;
  onNotify: (msg: string) => void;
  onOpenTafseel?: () => void;
}

const FAQS = [
  {
    q: 'Main apna kiraya khud kaise set kar sakta hoon?',
    a: 'Home screen par pickup aur drop-off select karein, vehicle chunein aur +/- buttons se apna fare offer set karke Request Ride dabayein.',
  },
  {
    q: 'Driver radar ki range kitni hai?',
    a: 'City Ride ke liye driver radar ki had 3 km hai. Filhaal yeh service driver aur passenger dono ke liye sirf Suba Punjab mein active hai.',
  },
  {
    q: 'Payment ke kaunse tarike available hain?',
    a: 'Cash, EasyPaisa, JazzCash, aur Bank / Card transfer sab available hain. Trip complete hone par payment summary screen par nazar aati hai.',
  },
  {
    q: 'Emergency mein kya karna chahiye?',
    a: 'Side menu mein SOS / SMS Emergency ya ride ke dauran Safety button dabakar Rescue 1122, Police 15, ya Fire Brigade 16 se rabta karein.',
  },
];

export function CustomerAccountScreens({
  initialTab,
  profile,
  savedPlaces,
  language,
  darkMode,
  notifPrefs,
  onUpdateProfile,
  onChangeLanguage,
  onToggleDarkMode,
  onUpdateNotifPrefs,
  onAddSavedPlace,
  onDeleteSavedPlace,
  onDeleteAccount,
  onLogOut,
  onBack,
  onNotify,
  onOpenTafseel,
}: CustomerAccountScreensProps) {
  const [tab, setTab] = useState<AccountScreenTab>(initialTab);
  const [firstName, setFirstName] = useState(profile.fullName.split(' ')[0] || '');
  const [lastName, setLastName] = useState(profile.fullName.split(' ').slice(1).join(' ') || '');
  const [email, setEmail] = useState(profile.email || '');
  const [phone, setPhone] = useState(profile.phone || '');
  const [photoDataUrl, setPhotoDataUrl] = useState(profile.photoDataUrl || '');
  const fileRef = useRef<HTMLInputElement | null>(null);

  const [paymentMethods, setPaymentMethods] = useState<SavedPaymentItem[]>([
    { id: 'pm_cash', type: 'cash', label: 'Cash', detail: 'Pay directly to driver', isDefault: true },
    { id: 'pm_wallet', type: 'wallet', label: 'Mobile Wallet', detail: 'EasyPaisa / JazzCash', isDefault: false },
    { id: 'pm_card', type: 'card', label: 'Card / Bank', detail: 'Debit or credit transfer', isDefault: false },
  ]);
  const [newMethodLabel, setNewMethodLabel] = useState('');
  const [newMethodDetail, setNewMethodDetail] = useState('');
  const [showAddMethod, setShowAddMethod] = useState(false);

  const [newPlaceLabel, setNewPlaceLabel] = useState<'Home' | 'Work' | 'Other'>('Home');
  const [newPlaceName, setNewPlaceName] = useState('');
  const [newPlaceArea, setNewPlaceArea] = useState('');

  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [supportMsg, setSupportMsg] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  const handleSaveProfile = () => {
    const fullName = `${firstName.trim()} ${lastName.trim()}`.trim();
    onUpdateProfile({
      ...profile,
      fullName: fullName || profile.fullName,
      email: email.trim(),
      phone: phone.trim(),
      photoDataUrl: photoDataUrl || undefined,
    });
    onNotify('Profile saved');
    setTab('settings');
  };

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setPhotoDataUrl(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleAddPayment = () => {
    if (!newMethodLabel.trim() || !newMethodDetail.trim()) {
      onNotify('Method ka naam aur number darj karein');
      return;
    }
    setPaymentMethods((prev) => [
      ...prev,
      {
        id: `pm_${Date.now()}`,
        type: 'wallet',
        label: newMethodLabel.trim(),
        detail: newMethodDetail.trim(),
        isDefault: false,
      },
    ]);
    setNewMethodLabel('');
    setNewMethodDetail('');
    setShowAddMethod(false);
    onNotify('Payment method added');
  };

  const handleSetDefaultPayment = (id: string) => {
    setPaymentMethods((prev) => prev.map((m) => ({ ...m, isDefault: m.id === id })));
    onNotify('Default payment method updated');
  };

  const handleAddPlaceSubmit = () => {
    if (!newPlaceName.trim()) {
      onNotify('Jagah ka naam darj karein');
      return;
    }
    onAddSavedPlace(newPlaceLabel, newPlaceName.trim(), newPlaceArea.trim() || 'Pakistan');
    setNewPlaceName('');
    setNewPlaceArea('');
    onNotify('Saved place added');
  };

  const titles: Record<AccountScreenTab, string> = {
    settings: 'Settings',
    edit_profile: 'Edit Profile',
    payments: 'Payment Methods',
    saved_places: 'Saved Places',
    notifications: 'Notifications',
    privacy: 'Privacy & Account',
    help: 'Help & Support',
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => (tab === 'settings' ? onBack() : setTab('settings'))}
          className="inline-flex min-h-[38px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-900 shadow-sm hover:bg-slate-900 hover:text-[#A7F432] dark:border-neutral-700 dark:bg-neutral-900 dark:text-white cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" strokeWidth={2.5} />
          {tab === 'settings' ? 'Home' : 'Settings'}
        </button>
        <span className="font-display text-sm font-extrabold text-slate-900 dark:text-white">
          {titles[tab]}
        </span>
      </div>

      {tab === 'settings' && (
        <div className="space-y-3">
          <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white dark:divide-neutral-800 dark:border-neutral-800 dark:bg-neutral-900">
            {[
              { id: 'edit_profile' as AccountScreenTab, label: 'Edit profile', sub: profile.fullName || 'Add name & photo', Icon: User },
              { id: 'payments' as AccountScreenTab, label: 'Payment methods', sub: 'Cash, Wallet, Card', Icon: CreditCard },
              { id: 'saved_places' as AccountScreenTab, label: 'Saved places', sub: `${savedPlaces.length} saved`, Icon: Bookmark },
              { id: 'notifications' as AccountScreenTab, label: 'Notifications', sub: 'Ride alerts, offers & sound', Icon: Bell },
              { id: 'privacy' as AccountScreenTab, label: 'Privacy & account', sub: 'Policy, terms, delete account', Icon: ShieldCheck },
              { id: 'help' as AccountScreenTab, label: 'Help & support', sub: 'FAQ, message & call', Icon: Headphones },
            ].map(({ id, label, sub, Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className="flex min-h-[56px] w-full items-center justify-between gap-3 px-4 text-left hover:bg-slate-50 dark:hover:bg-neutral-800/70 cursor-pointer"
              >
                <span className="flex items-center gap-3 min-w-0">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-700 dark:bg-neutral-800 dark:text-neutral-200">
                    <Icon className="h-4.5 w-4.5" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold text-slate-900 dark:text-white">{label}</span>
                    <span className="block truncate text-xs text-slate-500 dark:text-neutral-400">{sub}</span>
                  </span>
                </span>
                <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
              </button>
            ))}

            {/* Language Selector */}
            <div className="flex min-h-[56px] items-center justify-between gap-3 px-4">
              <span className="flex items-center gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-700 dark:bg-neutral-800 dark:text-neutral-200">
                  <Globe2 className="h-4.5 w-4.5" />
                </span>
                <span className="text-sm font-semibold text-slate-900 dark:text-white">Language</span>
              </span>
              <div className="flex gap-1 rounded-lg bg-slate-100 p-0.5 dark:bg-neutral-800">
                {(
                  [
                    { id: 'en' as AppLanguage, label: 'EN' },
                    { id: 'ur' as AppLanguage, label: 'UR' },
                    { id: 'pa' as AppLanguage, label: 'PA' },
                  ] as const
                ).map((l) => (
                  <button
                    key={l.id}
                    type="button"
                    onClick={() => {
                      onChangeLanguage(l.id);
                      onNotify(`Language: ${l.id === 'en' ? 'English' : l.id === 'ur' ? 'Urdu' : 'Punjabi'}`);
                    }}
                    className={`min-h-[30px] rounded-md px-2.5 text-xs font-bold cursor-pointer ${
                      language === l.id
                        ? 'bg-[#A7F432] text-slate-950'
                        : 'text-slate-600 dark:text-neutral-400'
                    }`}
                  >
                    {l.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Dark Mode Toggle */}
            <button
              type="button"
              role="switch"
              aria-checked={darkMode}
              onClick={onToggleDarkMode}
              className="flex min-h-[56px] w-full items-center justify-between gap-3 px-4 cursor-pointer"
            >
              <span className="flex items-center gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-700 dark:bg-neutral-800 dark:text-neutral-200">
                  <Moon className="h-4.5 w-4.5" />
                </span>
                <span className="text-sm font-semibold text-slate-900 dark:text-white">Dark mode</span>
              </span>
              <span
                className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                  darkMode ? 'bg-[#A7F432]' : 'bg-slate-300'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 rounded-full bg-slate-900 transition-transform ${
                    darkMode ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </span>
            </button>
          </div>

          <button
            type="button"
            onClick={onLogOut}
            className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl border border-red-200 bg-white text-xs font-bold text-red-700 hover:bg-red-50 dark:border-red-900/60 dark:bg-neutral-900 dark:text-red-400 cursor-pointer"
          >
            <LogOut className="h-4 w-4" />
            Log out
          </button>

          {/* App Name & Tafseel Badge */}
          <div className="flex flex-col items-center justify-center pt-2 pb-1 text-center">
            <span className="font-display text-xs font-extrabold text-slate-900 dark:text-white">
              Arifwala PK
            </span>
            {onOpenTafseel && (
              <button
                type="button"
                onClick={onOpenTafseel}
                className="mt-1 text-xs font-bold text-emerald-600 underline hover:text-emerald-800 dark:text-emerald-400 cursor-pointer"
              >
                App Ki Puri Tafseel Dekhein
              </button>
            )}
            <span className="mt-0.5 text-[10px] text-slate-400 dark:text-neutral-500">
              Version 2.4.0 · Punjab Province Service
            </span>
          </div>
        </div>
      )}

      {tab === 'edit_profile' && (
        <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-4 dark:border-neutral-800 dark:bg-neutral-900">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="relative flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-full border border-slate-200 bg-slate-100 dark:border-neutral-700 dark:bg-neutral-800 cursor-pointer"
            >
              {photoDataUrl ? (
                <img src={photoDataUrl} alt="Profile" className="h-full w-full object-cover" />
              ) : (
                <User className="h-7 w-7 text-slate-400" />
              )}
              <span className="absolute bottom-0 right-0 flex h-6 w-6 items-center justify-center rounded-full bg-slate-900 text-[#A7F432]">
                <Camera className="h-3 w-3" />
              </span>
            </button>
            <input ref={fileRef} type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
            <div className="text-xs text-slate-500 dark:text-neutral-400">Tap photo to update</div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <input
              type="text"
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
              placeholder="First name"
              className="h-11 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm outline-none focus:border-slate-900 dark:border-neutral-700 dark:bg-neutral-800 dark:text-white"
            />
            <input
              type="text"
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
              placeholder="Last name"
              className="h-11 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm outline-none focus:border-slate-900 dark:border-neutral-700 dark:bg-neutral-800 dark:text-white"
            />
          </div>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Email address"
            className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm outline-none focus:border-slate-900 dark:border-neutral-700 dark:bg-neutral-800 dark:text-white"
          />
          <input
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="+92 300 1234567"
            className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 font-mono text-sm outline-none focus:border-slate-900 dark:border-neutral-700 dark:bg-neutral-800 dark:text-white"
          />
          <button
            type="button"
            onClick={handleSaveProfile}
            className="min-h-[46px] w-full rounded-xl bg-[#A7F432] text-sm font-bold text-slate-950 hover:bg-[#95E31F] cursor-pointer"
          >
            Save Profile
          </button>
        </div>
      )}

      {tab === 'payments' && (
        <div className="space-y-3">
          <div className="space-y-2">
            {paymentMethods.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => handleSetDefaultPayment(m.id)}
                className={`flex min-h-[58px] w-full items-center justify-between gap-3 rounded-2xl border px-4 text-left cursor-pointer ${
                  m.isDefault
                    ? 'border-[#01411C] bg-[#01411C]/5 dark:border-[#A7F432] dark:bg-[#A7F432]/10'
                    : 'border-slate-200 bg-white dark:border-neutral-800 dark:bg-neutral-900'
                }`}
              >
                <span className="flex items-center gap-3">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-800 dark:bg-neutral-800 dark:text-white">
                    {m.type === 'cash' ? (
                      <Banknote className="h-4.5 w-4.5" />
                    ) : m.type === 'wallet' ? (
                      <Smartphone className="h-4.5 w-4.5" />
                    ) : (
                      <Wallet className="h-4.5 w-4.5" />
                    )}
                  </span>
                  <span>
                    <span className="block text-sm font-bold text-slate-900 dark:text-white">{m.label}</span>
                    <span className="block text-xs text-slate-500 dark:text-neutral-400">{m.detail}</span>
                  </span>
                </span>
                {m.isDefault && (
                  <span className="text-xs font-extrabold text-[#01411C] dark:text-[#A7F432]">Default</span>
                )}
              </button>
            ))}
          </div>

          {!showAddMethod ? (
            <button
              type="button"
              onClick={() => setShowAddMethod(true)}
              className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 bg-white text-xs font-bold text-slate-800 hover:border-slate-900 dark:border-neutral-700 dark:bg-neutral-900 dark:text-white cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              Add new method
            </button>
          ) : (
            <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2.5 dark:border-neutral-800 dark:bg-neutral-900">
              <input
                type="text"
                value={newMethodLabel}
                onChange={(e) => setNewMethodLabel(e.target.value)}
                placeholder="Method name (e.g. EasyPaisa)"
                className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs outline-none dark:border-neutral-700 dark:bg-neutral-800 dark:text-white"
              />
              <input
                type="text"
                value={newMethodDetail}
                onChange={(e) => setNewMethodDetail(e.target.value)}
                placeholder="Number or IBAN"
                className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 font-mono text-xs outline-none dark:border-neutral-700 dark:bg-neutral-800 dark:text-white"
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleAddPayment}
                  className="min-h-[40px] flex-1 rounded-xl bg-[#A7F432] text-xs font-bold text-slate-950 cursor-pointer"
                >
                  Save
                </button>
                <button
                  type="button"
                  onClick={() => setShowAddMethod(false)}
                  className="min-h-[40px] rounded-xl border border-slate-200 px-4 text-xs font-semibold text-slate-600 dark:border-neutral-700 dark:text-neutral-300 cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {tab === 'saved_places' && (
        <div className="space-y-3">
          {savedPlaces.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center text-xs text-slate-500 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-400">
              Abhi koi saved place nahi hai. Home, Work ya custom jagah neeche add karein.
            </div>
          ) : (
            <div className="space-y-2">
              {savedPlaces.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3 dark:border-neutral-800 dark:bg-neutral-900"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-900 dark:text-white">
                      {p.label} · {p.locationName}
                    </div>
                    <div className="truncate text-[11px] text-slate-500 dark:text-neutral-400">
                      {p.area}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteSavedPlace(p.id)}
                    aria-label="Delete saved place"
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2.5 dark:border-neutral-800 dark:bg-neutral-900">
            <div className="text-xs font-bold text-slate-900 dark:text-white">Add Place</div>
            <div className="grid grid-cols-3 gap-1.5">
              {(['Home', 'Work', 'Other'] as const).map((lbl) => (
                <button
                  key={lbl}
                  type="button"
                  onClick={() => setNewPlaceLabel(lbl)}
                  className={`min-h-[34px] rounded-lg text-xs font-bold cursor-pointer ${
                    newPlaceLabel === lbl
                      ? 'bg-slate-900 text-[#A7F432] dark:bg-[#A7F432] dark:text-slate-950'
                      : 'bg-slate-100 text-slate-700 dark:bg-neutral-800 dark:text-neutral-300'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
            <input
              type="text"
              value={newPlaceName}
              onChange={(e) => setNewPlaceName(e.target.value)}
              placeholder="Place name (e.g. Qaboola Chowk)"
              className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs outline-none dark:border-neutral-700 dark:bg-neutral-800 dark:text-white"
            />
            <input
              type="text"
              value={newPlaceArea}
              onChange={(e) => setNewPlaceArea(e.target.value)}
              placeholder="Area / City"
              className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs outline-none dark:border-neutral-700 dark:bg-neutral-800 dark:text-white"
            />
            <button
              type="button"
              onClick={handleAddPlaceSubmit}
              className="min-h-[42px] w-full rounded-xl bg-[#A7F432] text-xs font-bold text-slate-950 cursor-pointer"
            >
              Add Place
            </button>
          </div>
        </div>
      )}

      {tab === 'notifications' && (
        <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white dark:divide-neutral-800 dark:border-neutral-800 dark:bg-neutral-900">
          {(
            [
              { key: 'rideUpdates', label: 'Ride updates', sub: 'Arrival, OTP & completion alerts' },
              { key: 'offers', label: 'Driver offers', sub: 'Jab drivers fare offer karein' },
              { key: 'promotions', label: 'Promotions', sub: 'Discounts aur naye shehar updates' },
              { key: 'sound', label: 'Sound', sub: 'Alert ringtone bajayein' },
              { key: 'vibration', label: 'Vibration', sub: 'Incoming offer par vibrate' },
            ] as const
          ).map(({ key, label, sub }) => {
            const on = notifPrefs[key];
            return (
              <button
                key={key}
                type="button"
                role="switch"
                aria-checked={on}
                onClick={() => onUpdateNotifPrefs({ ...notifPrefs, [key]: !on })}
                className="flex min-h-[58px] w-full items-center justify-between gap-3 px-4 text-left cursor-pointer"
              >
                <div>
                  <div className="text-sm font-semibold text-slate-900 dark:text-white">{label}</div>
                  <div className="text-xs text-slate-500 dark:text-neutral-400">{sub}</div>
                </div>
                <span
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                    on ? 'bg-[#A7F432]' : 'bg-slate-300 dark:bg-neutral-700'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 rounded-full bg-slate-900 transition-transform ${
                      on ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </span>
              </button>
            );
          })}
        </div>
      )}

      {tab === 'privacy' && (
        <div className="space-y-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3 text-xs leading-relaxed text-slate-600 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-300">
            <div>
              <h3 className="font-bold text-slate-900 dark:text-white">Privacy Policy</h3>
              <p className="mt-1">
                Aapka location aur phone number sirf ride booking, live tracking aur safety ke liye use hota hai.
              </p>
            </div>
            <div className="border-t border-slate-100 pt-3 dark:border-neutral-800">
              <h3 className="font-bold text-slate-900 dark:text-white">Terms &amp; Conditions</h3>
              <p className="mt-1">
                Passenger aur driver aapas mein kiraya tay karte hain. Qanoon ke khilaf istemal ya fake bookings par account band kiya ja sakta hai.
              </p>
            </div>
          </div>

          {!confirmDelete ? (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl border border-red-200 bg-red-50 text-xs font-bold text-red-700 cursor-pointer"
            >
              <ShieldAlert className="h-4 w-4" />
              Delete Account
            </button>
          ) : (
            <div className="rounded-2xl border border-red-300 bg-red-50 p-4 space-y-2.5 text-xs text-red-900">
              <p className="font-bold">Warning: Delete account karne se aapka profile aur saved history hamesha ke liye clear ho jayegi.</p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={onDeleteAccount}
                  className="min-h-[40px] flex-1 rounded-xl bg-red-600 font-bold text-white cursor-pointer"
                >
                  Confirm Delete
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="min-h-[40px] rounded-xl bg-white px-4 font-semibold text-slate-700 border border-slate-200 cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={onLogOut}
            className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-800 dark:border-neutral-700 dark:bg-neutral-900 dark:text-white cursor-pointer"
          >
            <LogOut className="h-4 w-4" />
            Log out
          </button>
        </div>
      )}

      {tab === 'help' && (
        <div className="space-y-3">
          <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white dark:divide-neutral-800 dark:border-neutral-800 dark:bg-neutral-900">
            {FAQS.map((f, idx) => (
              <div key={idx}>
                <button
                  type="button"
                  onClick={() => setOpenFaq(openFaq === idx ? null : idx)}
                  className="flex min-h-[48px] w-full items-center justify-between gap-2 px-4 py-2.5 text-left text-xs font-bold text-slate-900 dark:text-white cursor-pointer"
                >
                  <span>{f.q}</span>
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${
                      openFaq === idx ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {openFaq === idx && (
                  <p className="px-4 pb-3 text-xs leading-relaxed text-slate-600 dark:text-neutral-300">
                    {f.a}
                  </p>
                )}
              </div>
            ))}
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2.5 dark:border-neutral-800 dark:bg-neutral-900">
            <div className="text-xs font-bold text-slate-900 dark:text-white">Message Support</div>
            <textarea
              rows={3}
              value={supportMsg}
              onChange={(e) => setSupportMsg(e.target.value)}
              placeholder="Apna masla ya sawaal likhein…"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs outline-none focus:border-slate-900 dark:border-neutral-700 dark:bg-neutral-800 dark:text-white"
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  if (!supportMsg.trim()) return;
                  setSupportMsg('');
                  onNotify('Aapka paigham support team ko bhej diya gaya hai');
                }}
                className="flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#A7F432] text-xs font-bold text-slate-950 cursor-pointer"
              >
                <Send className="h-3.5 w-3.5" />
                Send Message
              </button>
              <a
                href="tel:1122"
                className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-bold text-slate-900 dark:border-neutral-700 dark:bg-neutral-800 dark:text-white"
              >
                <PhoneCall className="h-3.5 w-3.5 text-emerald-600" />
                Call Support
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/** Screen #36: Offline / No Internet & Error State */
export function NoInternetScreen({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="flex min-h-[260px] flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-10 text-center dark:border-neutral-700 dark:bg-neutral-900">
      <div className="flex h-14 w-14 items-center justify-center rounded-full bg-red-50 text-red-600 dark:bg-red-950/60 dark:text-red-300">
        <WifiOff className="h-7 w-7" />
      </div>
      <h3 className="mt-4 font-display text-base font-extrabold text-slate-900 dark:text-white">
        No internet connection
      </h3>
      <p className="mt-1 text-xs text-slate-500 dark:text-neutral-400">
        Apna mobile data ya Wi-Fi check karein aur dobara koshish karein.
      </p>
      <button
        type="button"
        onClick={onRetry}
        className="mt-4 min-h-[42px] rounded-xl bg-[#A7F432] px-5 text-xs font-extrabold text-slate-950 hover:bg-[#95E31F] cursor-pointer"
      >
        Try again
      </button>
    </div>
  );
}
