import { useState } from 'react';
import {
  Car,
  CheckCircle2,
  ChevronRight,
  Clock,
  Compass,
  FileText,
  Globe2,
  Headphones,
  Info,
  MapPin,
  PhoneCall,
  Receipt,
  Shield,
  ShieldCheck,
  Smartphone,
  Truck,
  Users,
  Wallet,
  X,
} from 'lucide-react';

interface AppTafseelModalProps {
  isOpen: boolean;
  onClose: () => void;
  onStartRide?: () => void;
  onSwitchDriver?: () => void;
}

type TafseelTab = 'about' | 'services' | 'bidding' | 'driver' | 'safety' | 'contact';

export function AppTafseelModal({
  isOpen,
  onClose,
  onStartRide,
  onSwitchDriver,
}: AppTafseelModalProps) {
  const [activeTab, setActiveTab] = useState<TafseelTab>('about');
  const [lang, setLang] = useState<'ur' | 'en'>('ur');

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="tafseel-title"
      className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/70 p-3 sm:p-5 backdrop-blur-sm transition-opacity"
    >
      <div className="relative flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl dark:border-neutral-800 dark:bg-neutral-900">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/80 px-5 py-4 dark:border-neutral-800 dark:bg-neutral-900/80">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-[#0F172A] shadow-md ring-2 ring-[#A7F432]/40">
              <img
                src="/public/assets/aistudio/Screenshot_2026-12-22-17-06-02-14_ae33c6f1cf6771e633bcb779de95c7e0_19cbf66b.jpg"
                alt="Arifwala PK Logo"
                className="h-full w-full scale-110 object-cover"
              />
            </span>
            <div className="flex flex-col text-left">
              <div className="flex items-center gap-2">
                <h2 id="tafseel-title" className="font-display text-lg font-black tracking-tight text-slate-900 dark:text-white">
                  Arifwala <span className="text-[#01411C] dark:text-[#A7F432]">PK</span>
                </h2>
                <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                  {lang === 'ur' ? 'مکمل تفصیل' : 'Full Details'}
                </span>
              </div>
              <p className="text-xs font-semibold text-slate-500 dark:text-neutral-400">
                {lang === 'ur'
                  ? 'پاکستان کی شفاف فیئر-فیئر رائیڈ اور کارگو سروس'
                  : 'Pakistan Fair-Fare Ride, Intercity & Cargo Network'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setLang(lang === 'ur' ? 'en' : 'ur')}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-700 shadow-2xs hover:bg-slate-50 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200 cursor-pointer"
              title="Change Language"
            >
              <Globe2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>{lang === 'ur' ? 'English' : 'اردو'}</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close modal"
              className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-200/60 dark:text-neutral-400 dark:hover:bg-neutral-800 cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex border-b border-slate-100 bg-white px-4 overflow-x-auto no-scrollbar dark:border-neutral-800 dark:bg-neutral-900">
          {[
            { id: 'about' as const, ur: 'تعارف', en: 'Overview' },
            { id: 'services' as const, ur: 'سروسز', en: 'Services' },
            { id: 'bidding' as const, ur: 'کرایہ کیسے طے ہوتا ہے؟', en: 'Fare Bidding' },
            { id: 'driver' as const, ur: 'ڈرائیور اور کمائی', en: 'Driver Guide' },
            { id: 'safety' as const, ur: 'تحفظ اور 1122', en: 'Safety' },
            { id: 'contact' as const, ur: 'رابطہ اور ہیلپ لائن', en: 'Helpline' },
          ].map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`whitespace-nowrap border-b-2 px-3.5 py-3 text-xs font-bold transition-colors cursor-pointer ${
                  isActive
                    ? 'border-[#01411C] text-[#01411C] dark:border-[#A7F432] dark:text-[#A7F432]'
                    : 'border-transparent text-slate-500 hover:text-slate-900 dark:text-neutral-400 dark:hover:text-white'
                }`}
              >
                {lang === 'ur' ? tab.ur : tab.en}
              </button>
            );
          })}
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5 text-left text-slate-800 dark:text-neutral-200">
          {/* TAB 1: ABOUT / OVERVIEW */}
          {activeTab === 'about' && (
            <div className="space-y-4">
              <div className="rounded-2xl bg-emerald-50/70 p-4 border border-emerald-100 dark:bg-emerald-950/30 dark:border-emerald-900/50">
                <h3 className="font-display text-base font-extrabold text-slate-900 dark:text-white">
                  {lang === 'ur' ? 'Arifwala PK کیا ہے؟' : 'What is Arifwala PK?'}
                </h3>
                <p className="mt-1.5 text-xs sm:text-sm leading-relaxed text-slate-700 dark:text-neutral-300">
                  {lang === 'ur'
                    ? 'Arifwala PK پاکستان کا جدید، منصفانہ اور شفاف رائیڈ ہیلنگ اور کارگو پلیٹ فارم ہے۔ یہاں مسافر اور ڈرائیور بغیر کسی خودکار یا مصنوعی اضافی کرائے (Surge Pricing) کے، براہ راست اپنی پسند اور رضامندی سے کرایہ طے کرتے ہیں۔'
                    : 'Arifwala PK is Pakistan’s transparent fair-fare ride hailing and cargo platform. Passengers and drivers agree directly on fares without forced surge multipliers or hidden corporate deductions.'}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-2xl border border-slate-200 p-3.5 bg-white dark:border-neutral-800 dark:bg-neutral-900">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                      <Car className="h-4 w-4" />
                    </span>
                    <span className="font-bold text-xs text-slate-900 dark:text-white">
                      {lang === 'ur' ? 'اپنی مرضی کا کرایہ' : 'You Choose Your Fare'}
                    </span>
                  </div>
                  <p className="mt-2 text-xs text-slate-600 dark:text-neutral-400">
                    {lang === 'ur'
                      ? 'مسافر تجویز کردہ کرائے میں کمی بیشی کر سکتا ہے اور ڈرائیور مرضی کے مطابق قبول یا جوابی پیشکش کرتا ہے۔'
                      : 'Riders offer what they wish to pay; drivers accept or submit transparent counter-offers.'}
                  </p>
                </div>

                <div className="rounded-2xl border border-slate-200 p-3.5 bg-white dark:border-neutral-800 dark:bg-neutral-900">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300">
                      <Receipt className="h-4 w-4" />
                    </span>
                    <span className="font-bold text-xs text-slate-900 dark:text-white">
                      {lang === 'ur' ? 'الگ الگ شفاف کھاتے' : '3 Separate Ledgers'}
                    </span>
                  </div>
                  <p className="mt-2 text-xs text-slate-600 dark:text-neutral-400">
                    {lang === 'ur'
                      ? 'ڈرائیور کی اصل کمائی، کمپنی فیس اور سرکاری ٹیکس کا واضح حساب بغیر کسی خفیہ کٹوتی کے دستیاب ہے۔'
                      : 'Driver Net Earnings, Company Khata, and Govt Tax are tracked in separate transparent ledgers.'}
                  </p>
                </div>

                <div className="rounded-2xl border border-slate-200 p-3.5 bg-white dark:border-neutral-800 dark:bg-neutral-900">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300">
                      <Shield className="h-4 w-4" />
                    </span>
                    <span className="font-bold text-xs text-slate-900 dark:text-white">
                      {lang === 'ur' ? '1122 ریسکیو انٹیگریشن' : '1122 Rescue Integration'}
                    </span>
                  </div>
                  <p className="mt-2 text-xs text-slate-600 dark:text-neutral-400">
                    {lang === 'ur'
                      ? 'سفر کے دوران ہنگامی صورتحال کے لیے 1122 ریسکیو، 15 پولیس، اور لائیو لوکیشن ایس ایم ایس فوری دستیاب ہے۔'
                      : 'Instant emergency buttons for Rescue 1122, Police 15, and live SMS location sharing.'}
                  </p>
                </div>

                <div className="rounded-2xl border border-slate-200 p-3.5 bg-white dark:border-neutral-800 dark:bg-neutral-900">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                      <Compass className="h-4 w-4" />
                    </span>
                    <span className="font-bold text-xs text-slate-900 dark:text-white">
                      {lang === 'ur' ? 'پورے پاکستان میں سروس' : 'All Pakistan Routes'}
                    </span>
                  </div>
                  <p className="mt-2 text-xs text-slate-600 dark:text-neutral-400">
                    {lang === 'ur'
                      ? 'شہر کے اندر فوری سواری کے علاوہ موٹروے انٹرسٹی سفر اور کارگو پارسل ڈلیوری بھی شامل ہے۔'
                      : 'City rides, intercity motorway travels, and goods cargo deliveries across all Pakistani cities.'}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: SERVICES */}
          {activeTab === 'services' && (
            <div className="space-y-4">
              <div className="border border-slate-200 rounded-2xl p-4 bg-white dark:border-neutral-800 dark:bg-neutral-900 space-y-2">
                <div className="flex items-center gap-3">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-400">
                    <Car className="h-5 w-5" />
                  </span>
                  <div>
                    <h4 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                      1. City Ride (شہر کے اندر سواری)
                    </h4>
                    <span className="text-[11px] font-semibold text-slate-500">
                      {lang === 'ur' ? '3 کلومیٹر ریڈار رینج · فوری پک اپ' : '3 km Radar Limit · Fast Pickup'}
                    </span>
                  </div>
                </div>
                <p className="text-xs text-slate-600 dark:text-neutral-300 leading-relaxed">
                  {lang === 'ur'
                    ? 'موٹرسائیکل، آٹو رکشہ، منی کار (مہران/آلٹو)، اور سیڈان کار (سٹی/یارس/کرولا) دستیاب ہیں۔ ڈرائیور پہنچنے پر مسافر کو 3 منٹ کا مفت انتظار ملتا ہے اور 4 ہندسوں کا سیکیور او ٹی پی کوڈ سفر شروع کرنے سے پہلے تصدیق ہوتا ہے۔'
                    : 'Bike, Auto Rickshaw, Mini Car (Mehran/Alto), and AC Sedan (City/Yaris/Corolla). Includes 3 minutes free waiting timer and 4-digit start OTP.'}
                </p>
              </div>

              <div className="border border-slate-200 rounded-2xl p-4 bg-white dark:border-neutral-800 dark:bg-neutral-900 space-y-2">
                <div className="flex items-center gap-3">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-400">
                    <Compass className="h-5 w-5" />
                  </span>
                  <div>
                    <h4 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                      2. City to City (انٹرسٹی سفر)
                    </h4>
                    <span className="text-[11px] font-semibold text-slate-500">
                      {lang === 'ur' ? 'موٹروے اور جی ٹی روڈ · کوئی فاصلے کی پابندی نہیں' : 'Motorway & GT Road · No Distance Limit'}
                    </span>
                  </div>
                </div>
                <p className="text-xs text-slate-600 dark:text-neutral-300 leading-relaxed">
                  {lang === 'ur'
                    ? 'لاہور، ملتان، ساہیوال، اسلام آباد، کراچی، پشاور، اور کوئٹہ سمیت پاکستان کے تمام بڑے شہروں کے لیے ایک شہر سے دوسرے شہر کا آرام دہ اے سی کار سفر۔'
                    : 'Comfortable intercity travel between Lahore, Multan, Sahiwal, Islamabad, Karachi, Quetta, and all cities with AC sedans and vetted highway captains.'}
                </p>
              </div>

              <div className="border border-slate-200 rounded-2xl p-4 bg-white dark:border-neutral-800 dark:bg-neutral-900 space-y-2">
                <div className="flex items-center gap-3">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-400">
                    <Truck className="h-5 w-5" />
                  </span>
                  <div>
                    <h4 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                      3. Courier & Cargo (کارگو اور پارسل ڈلیوری)
                    </h4>
                    <span className="text-[11px] font-semibold text-slate-500">
                      {lang === 'ur' ? 'چھوٹے پارسل سے لے کر بھاری سامان تک' : 'Documents to Heavy Freight Cargo'}
                    </span>
                  </div>
                </div>
                <p className="text-xs text-slate-600 dark:text-neutral-300 leading-relaxed">
                  {lang === 'ur'
                    ? 'دستاویزات، ادویات، الیکٹرانکس، کپڑے اور کمرشل مال کی محفوظ منتقلی۔ بھیجنے والا سامان کی تفصیلات اور وزن درج کر کے محفوظ ترسیل حاصل کر سکتا ہے۔'
                    : 'Safe transport of documents, electronics, cartons, furniture, and commercial freight with live delivery tracking.'}
                </p>
              </div>
            </div>
          )}

          {/* TAB 3: FARE BIDDING */}
          {activeTab === 'bidding' && (
            <div className="space-y-4">
              <div className="rounded-2xl bg-slate-50 p-4 border border-slate-200 dark:bg-neutral-800/60 dark:border-neutral-700">
                <h4 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                  {lang === 'ur' ? 'کرایہ طے کرنے کا 5 مرحلہ وار طریقہ' : '5-Step Fair Bidding Process'}
                </h4>
                <div className="mt-3 space-y-3">
                  {[
                    {
                      step: '1',
                      titleUr: 'پک اپ اور ڈراپ لوکیشن منتخب کریں',
                      titleEn: 'Select Pickup & Destination',
                      descUr: 'نقشے پر جگہ چنیں یا اڈا، فوارہ چوک، ریلوے اسٹیشن یا ہسپتال وغیرہ درج کریں۔',
                      descEn: 'Pick on interactive Pakistan map or type major landmarks, chowks, and addas.',
                    },
                    {
                      step: '2',
                      titleUr: 'سواری کی قسم اور کرایہ آفر درج کریں',
                      titleEn: 'Choose Vehicle & Enter Fare Offer',
                      descUr: 'سسٹم مناسب کرایہ تجویز کرے گا، آپ +/- بٹنوں سے اپنی پسند کا ریٹ سیٹ کریں۔',
                      descEn: 'System provides a benchmark fare; you adjust it up or down to your budget.',
                    },
                    {
                      step: '3',
                      titleUr: 'قریبی ڈرائیورز کو اطلاع جاتی ہے',
                      titleEn: 'Nearby Drivers Receive Offer',
                      descUr: '3 کلومیٹر کے دائرے میں موجود تمام آن لائن ڈرائیورز آپ کی آفر دیکھتے ہیں۔',
                      descEn: 'Verified drivers in radar range instantly view pickup distance and your offer.',
                    },
                    {
                      step: '4',
                      titleUr: 'ڈرائیور کی پیشکشیں اور کاؤنٹر آفرز',
                      titleEn: 'Driver Claims & Counter Bids',
                      descUr: 'ڈرائیور یا تو اسی کرائے پر قبول کرتے ہیں یا اپنی جوابی آفر بھیجتے ہیں۔',
                      descEn: 'Drivers accept directly or propose a fair counter-bid.',
                    },
                    {
                      step: '5',
                      titleUr: 'بہترین ڈرائیور کا انتخاب',
                      titleEn: 'Passenger Confirms Best Driver',
                      descUr: 'ڈرائیور کی ریٹنگ، کار ماڈل اور وقت دیکھ کر اپنی مرضی کا ڈرائیور منتخب کریں۔',
                      descEn: 'Compare ratings, arrival time, vehicle model, and pick the best captain.',
                    },
                  ].map((item) => (
                    <div key={item.step} className="flex items-start gap-3 text-left">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#01411C] text-xs font-black text-white dark:bg-[#A7F432] dark:text-slate-950">
                        {item.step}
                      </span>
                      <div>
                        <div className="text-xs font-bold text-slate-900 dark:text-white">
                          {lang === 'ur' ? item.titleUr : item.titleEn}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-neutral-400">
                          {lang === 'ur' ? item.descUr : item.descEn}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: DRIVER GUIDE */}
          {activeTab === 'driver' && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-900 space-y-3">
                <h4 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                  {lang === 'ur' ? 'ڈرائیور پارٹنر کے لیے رہنما اصول' : 'Driver Partner Requirements & Earnings'}
                </h4>
                <div className="space-y-2 text-xs text-slate-600 dark:text-neutral-300">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                    <span>
                      {lang === 'ur'
                        ? 'شناختی کارڈ (CNIC Front & Back) کی تصدیق لازمی ہے۔'
                        : 'Valid Pakistani CNIC front and back verification required.'}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                    <span>
                      {lang === 'ur'
                        ? 'ڈرائیونگ لائسنس اور گاڑی کی رجسٹریشن بک۔'
                        : 'Original Driving License and vehicle registration certificate.'}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                    <span>
                      {lang === 'ur'
                        ? 'جاز کیش، ایزی پیسہ، یا بینک اکاؤنٹ کے ذریعے فوری روزانہ کیش آؤٹ۔'
                        : 'Daily wallet cash-outs via JazzCash, EasyPaisa, or direct Bank IBAN.'}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                    <span>
                      {lang === 'ur'
                        ? '3 کلومیٹر سٹی ریڈار اور موٹروے پر پورے پاکستان کے لیے انٹرسٹی رائڈز۔'
                        : '3 km City Ride radar limit & unlimited nationwide intercity requests.'}
                    </span>
                  </div>
                </div>
              </div>

              {/* 3 Khatas Breakdown */}
              <div className="rounded-2xl bg-emerald-50/70 p-4 border border-emerald-100 dark:bg-emerald-950/40 dark:border-emerald-900/60">
                <div className="font-display text-xs font-black uppercase tracking-wider text-emerald-900 dark:text-emerald-300">
                  {lang === 'ur' ? '3 الگ الگ کھاتے (شفاف اکاؤنٹنگ)' : '3 Separate Ledgers'}
                </div>
                <div className="mt-2.5 grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <div className="rounded-xl bg-white p-2.5 border border-emerald-200 dark:bg-neutral-900 dark:border-neutral-800">
                    <div className="text-[11px] font-bold text-slate-500">1. Driver Net Earning</div>
                    <div className="mt-0.5 text-xs font-extrabold text-emerald-700 dark:text-emerald-400">
                      85% - 90%
                    </div>
                    <div className="text-[10px] text-slate-500 mt-1">ڈرائیور کی خالص کمائی</div>
                  </div>
                  <div className="rounded-xl bg-white p-2.5 border border-emerald-200 dark:bg-neutral-900 dark:border-neutral-800">
                    <div className="text-[11px] font-bold text-slate-500">2. Company Khata</div>
                    <div className="mt-0.5 text-xs font-extrabold text-blue-700 dark:text-blue-400">
                      10% Platform Fee
                    </div>
                    <div className="text-[10px] text-slate-500 mt-1">ایپ کا نیٹ ورک کمیشن</div>
                  </div>
                  <div className="rounded-xl bg-white p-2.5 border border-emerald-200 dark:bg-neutral-900 dark:border-neutral-800">
                    <div className="text-[11px] font-bold text-slate-500">3. Govt Tax Khata</div>
                    <div className="mt-0.5 text-xs font-extrabold text-purple-700 dark:text-purple-400">
                      PNT / PRA Tax
                    </div>
                    <div className="text-[10px] text-slate-500 mt-1">حکومتی ٹیکس کا کھاتا</div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 5: SAFETY */}
          {activeTab === 'safety' && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-red-200 bg-red-50/50 p-4 dark:border-red-900/60 dark:bg-red-950/20 space-y-3">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-red-600 text-white">
                    <Shield className="h-4 w-4" />
                  </span>
                  <div>
                    <h4 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                      {lang === 'ur' ? 'ہنگامی تحفظ اور 1122 انٹیگریشن' : 'Emergency & Passenger Safety'}
                    </h4>
                    <span className="text-[11px] text-slate-500">24/7 Rapid Response Network</span>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <a
                    href="tel:1122"
                    className="flex items-center justify-between rounded-xl bg-white p-2.5 border border-red-200 text-red-700 font-bold hover:bg-red-50 dark:bg-neutral-900 dark:border-red-900"
                  >
                    <span>Rescue Ambulance</span>
                    <span className="font-mono">1122</span>
                  </a>
                  <a
                    href="tel:15"
                    className="flex items-center justify-between rounded-xl bg-white p-2.5 border border-red-200 text-blue-700 font-bold hover:bg-blue-50 dark:bg-neutral-900 dark:border-blue-900"
                  >
                    <span>Emergency Police</span>
                    <span className="font-mono">15</span>
                  </a>
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 p-4 bg-white dark:border-neutral-800 dark:bg-neutral-900 space-y-2 text-xs text-slate-600 dark:text-neutral-300">
                <div className="font-bold text-slate-900 dark:text-white">
                  {lang === 'ur' ? 'تحفظ کی اہم خصوصیات:' : 'Key Safety Features:'}
                </div>
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                  <span>
                    {lang === 'ur'
                      ? '4 ہندسوں کا سیکیورٹی پن (Start OTP) جو سفر شروع کرتے وقت ڈرائیور کو بتانا ہوتا ہے۔'
                      : '4-Digit Start OTP must be validated before ride departure.'}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                  <span>
                    {lang === 'ur'
                      ? 'ڈرائیور کی لائیو لوکیشن اور جی پی ایس ٹریکنگ نقشے پر ہر سیکنڈ اپ ڈیٹ ہوتی ہے۔'
                      : 'Live GPS location track updated every second along the travel route.'}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                  <span>
                    {lang === 'ur'
                      ? 'سفر کے دوران لائیو ٹریکنگ لنک گھر والوں کے ساتھ شیئر کرنے کی سہولت۔'
                      : 'One-tap SMS location share with friends or family.'}
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* TAB 6: CONTACT & HELPLINE */}
          {activeTab === 'contact' && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-900 space-y-3">
                <h4 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                  {lang === 'ur' ? 'مرکزی رابطہ اور ہیلپ لائن' : 'Central Support & Office Desk'}
                </h4>
                <div className="space-y-2.5 text-xs">
                  <a
                    href="tel:+923001234567"
                    className="flex items-center justify-between rounded-xl bg-slate-50 p-3 hover:bg-emerald-50 dark:bg-neutral-800"
                  >
                    <div className="flex items-center gap-2.5">
                      <PhoneCall className="h-4 w-4 text-emerald-600" />
                      <span className="font-semibold text-slate-900 dark:text-white">24/7 Call Helpline</span>
                    </div>
                    <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400">+92 300 1234567</span>
                  </a>

                  <a
                    href="https://wa.me/923001234567"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between rounded-xl bg-slate-50 p-3 hover:bg-emerald-50 dark:bg-neutral-800"
                  >
                    <div className="flex items-center gap-2.5">
                      <Smartphone className="h-4 w-4 text-emerald-600" />
                      <span className="font-semibold text-slate-900 dark:text-white">WhatsApp Support</span>
                    </div>
                    <span className="font-bold text-emerald-700 dark:text-emerald-400">Chat Now</span>
                  </a>

                  <div className="flex items-center justify-between rounded-xl bg-slate-50 p-3 dark:bg-neutral-800">
                    <div className="flex items-center gap-2.5">
                      <MapPin className="h-4 w-4 text-emerald-600" />
                      <span className="font-semibold text-slate-900 dark:text-white">Main Office</span>
                    </div>
                    <span className="font-medium text-slate-600 dark:text-neutral-300">Fawara Chowk, Arifwala</span>
                  </div>

                  <div className="flex items-center justify-between rounded-xl bg-slate-50 p-3 dark:bg-neutral-800">
                    <div className="flex items-center gap-2.5">
                      <Headphones className="h-4 w-4 text-emerald-600" />
                      <span className="font-semibold text-slate-900 dark:text-white">Admin / Official Email</span>
                    </div>
                    <span className="font-mono text-xs text-slate-600 dark:text-neutral-300">amir81467153@gmail.com</span>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 border-t border-slate-100 bg-slate-50/90 px-5 py-3.5 dark:border-neutral-800 dark:bg-neutral-900/90">
          <div className="text-[11px] font-semibold text-slate-500 dark:text-neutral-400">
            Arifwala PK · Transparent Ride &amp; Cargo Network
          </div>
          <div className="flex items-center gap-2 w-full sm:w-auto">
            {onStartRide && (
              <button
                type="button"
                onClick={() => {
                  onStartRide();
                  onClose();
                }}
                className="flex-1 sm:flex-none min-h-[40px] rounded-xl bg-[#A7F432] px-4 text-xs font-extrabold text-slate-950 transition-colors hover:bg-[#95E31F] cursor-pointer"
              >
                {lang === 'ur' ? 'سواری بک کریں' : 'Book Ride'}
              </button>
            )}
            {onSwitchDriver && (
              <button
                type="button"
                onClick={() => {
                  onSwitchDriver();
                  onClose();
                }}
                className="flex-1 sm:flex-none min-h-[40px] rounded-xl border border-slate-300 bg-white px-4 text-xs font-bold text-slate-800 transition-colors hover:bg-slate-50 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100 cursor-pointer"
              >
                {lang === 'ur' ? 'ڈرائیور بنیں' : 'Drive'}
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="flex-1 sm:flex-none min-h-[40px] rounded-xl bg-slate-900 px-4 text-xs font-bold text-white transition-colors hover:bg-slate-800 dark:bg-neutral-700 cursor-pointer"
            >
              {lang === 'ur' ? 'بند کریں' : 'Close'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
