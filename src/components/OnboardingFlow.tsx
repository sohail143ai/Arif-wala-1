import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bell,
  Camera,
  Check,
  Globe2,
  MapPin,
  ShieldCheck,
  Smartphone,
  User,
} from 'lucide-react';

export type AppLanguage = 'en' | 'ur' | 'pa';

export interface OnboardingProfileResult {
  firstName: string;
  lastName: string;
  phone: string;
  email: string;
  photoDataUrl?: string;
  language: AppLanguage;
}

type OnboardingStep =
  | 'splash'
  | 'intro1'
  | 'intro2'
  | 'language'
  | 'phone'
  | 'otp'
  | 'profile'
  | 'permissions';

interface OnboardingFlowProps {
  mode: 'customer' | 'driver';
  initialLanguage: AppLanguage;
  onComplete: (result: OnboardingProfileResult) => void;
  onCancel?: () => void;
  onNotify: (msg: string) => void;
}

const LANGUAGES: Array<{ id: AppLanguage; label: string; sub: string }> = [
  { id: 'en', label: 'English', sub: 'International standard' },
  { id: 'ur', label: 'Urdu (Roman)', sub: 'Pakistan mein aam istemal' },
  { id: 'pa', label: 'Punjabi (Roman)', sub: 'Apni boli vich aasan' },
];

export function OnboardingFlow({
  mode,
  initialLanguage,
  onComplete,
  onCancel,
  onNotify,
}: OnboardingFlowProps) {
  const [step, setStep] = useState<OnboardingStep>('splash');
  const [language, setLanguage] = useState<AppLanguage>(initialLanguage);
  const [phone, setPhone] = useState('');
  const [otpDigits, setOtpDigits] = useState<string[]>(['', '', '', '', '', '']);
  const [resendSec, setResendSec] = useState(30);
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [photoDataUrl, setPhotoDataUrl] = useState<string | undefined>(undefined);
  const [locationAllowed, setLocationAllowed] = useState(false);
  const [notifAllowed, setNotifAllowed] = useState(false);
  const [legalModal, setLegalModal] = useState<'terms' | 'privacy' | null>(null);
  const otpRefs = useRef<Array<HTMLInputElement | null>>([]);
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  // Auto-advance splash after 1.5s
  useEffect(() => {
    if (step !== 'splash') return;
    const t = window.setTimeout(() => {
      setStep(mode === 'driver' ? 'language' : 'intro1');
    }, 1500);
    return () => window.clearTimeout(t);
  }, [step, mode]);

  // Resend OTP countdown timer
  useEffect(() => {
    if (step !== 'otp' || resendSec <= 0) return;
    const t = window.setInterval(() => setResendSec((s) => Math.max(0, s - 1)), 1000);
    return () => window.clearInterval(t);
  }, [step, resendSec]);

  const handleOtpChange = (index: number, raw: string) => {
    const digit = raw.replace(/\D/g, '').slice(-1);
    const next = [...otpDigits];
    next[index] = digit;
    setOtpDigits(next);
    if (digit && index < 5) {
      otpRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !otpDigits[index] && index > 0) {
      otpRefs.current[index - 1]?.focus();
    }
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

  const handleSendPhone = () => {
    const digits = phone.replace(/\D/g, '');
    if (digits.length < 10) {
      onNotify('Sahih 10-digit Pakistan mobile number darj karein (e.g. 3001234567)');
      return;
    }
    setResendSec(30);
    setStep('otp');
    onNotify(`Verification code +92 ${digits} par bheja gaya`);
  };

  const handleVerifyOtp = () => {
    const code = otpDigits.join('');
    if (code.length < 6) {
      onNotify('6-digit OTP code mukammal darj karein');
      return;
    }
    if (mode === 'driver') {
      onComplete({
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        phone: `+92${phone.replace(/\D/g, '')}`,
        email: email.trim(),
        photoDataUrl,
        language,
      });
      return;
    }
    setStep('profile');
  };

  const handleFinishProfile = () => {
    if (!firstName.trim()) {
      onNotify('Apna First Name darj karein');
      return;
    }
    setStep('permissions');
  };

  const handleAllowLocation = () => {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        () => {
          setLocationAllowed(true);
          onNotify('Location permission enabled');
        },
        () => {
          setLocationAllowed(true);
          onNotify('Location permission request recorded');
        }
      );
    } else {
      setLocationAllowed(true);
    }
  };

  const handleAllowNotif = () => {
    if (typeof Notification !== 'undefined' && Notification.requestPermission) {
      Notification.requestPermission().finally(() => {
        setNotifAllowed(true);
        onNotify('Notifications enabled');
      });
    } else {
      setNotifAllowed(true);
      onNotify('Notifications enabled');
    }
  };

  const finishOnboarding = () => {
    onComplete({
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      phone: phone.replace(/\D/g, '') ? `+92${phone.replace(/\D/g, '')}` : '',
      email: email.trim(),
      photoDataUrl,
      language,
    });
  };

  return (
    <div className="fixed inset-0 z-[90] flex flex-col bg-white text-slate-900 dark:bg-neutral-950 dark:text-neutral-100">
      {/* Legal Policy Sheet */}
      {legalModal && (
        <div className="fixed inset-0 z-[95] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
          <div className="max-h-[80vh] w-full max-w-md overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-neutral-800 dark:bg-neutral-900">
            <h3 className="font-display text-base font-extrabold text-slate-900 dark:text-white">
              {legalModal === 'terms' ? 'Terms of Service' : 'Privacy Policy'}
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-neutral-300">
              {legalModal === 'terms'
                ? 'Arifwala PK ek ride-bidding platform hai jahan passenger aur driver khud kiraya tay karte hain. Jhooti maloomat ya qanoon khilaf istemal par account band kiya ja sakta hai. Company commission aur government tax alag alag khate mein darj hota hai.'
                : 'Aapka phone number, location aur CNIC/profile documents sirf ride matching, safety aur verification ke liye mehfooz rakhe jaate hain. Kisi gair-mutaliqa idaray ke sath aapka data share nahi kiya jaata.'}
            </p>
            <button
              type="button"
              onClick={() => setLegalModal(null)}
              className="mt-4 min-h-[42px] w-full rounded-xl bg-slate-900 text-xs font-bold text-white dark:bg-[#A7F432] dark:text-slate-950 cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      )}

      {/* Top Navigation (for steps after splash) */}
      {step !== 'splash' && (
        <div className="flex h-14 items-center justify-between px-4">
          <button
            type="button"
            onClick={() => {
              if (step === 'intro1') {
                if (onCancel) onCancel();
                else setStep('language');
              } else if (step === 'intro2') setStep('intro1');
              else if (step === 'language') setStep(mode === 'driver' ? 'splash' : 'intro2');
              else if (step === 'phone') setStep('language');
              else if (step === 'otp') setStep('phone');
              else if (step === 'profile') setStep('otp');
              else if (step === 'permissions') setStep('profile');
            }}
            className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-700 hover:bg-slate-100 dark:text-neutral-200 dark:hover:bg-neutral-800 cursor-pointer"
            aria-label="Back"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>

          {(step === 'intro1' || step === 'intro2') && (
            <button
              type="button"
              onClick={() => setStep('language')}
              className="min-h-[36px] px-3 text-xs font-bold text-slate-500 hover:text-slate-900 dark:text-neutral-400 dark:hover:text-white cursor-pointer"
            >
              Skip
            </button>
          )}

          {step !== 'intro1' && step !== 'intro2' && onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="min-h-[36px] px-3 text-xs font-semibold text-slate-500 hover:text-slate-900 dark:text-neutral-400 dark:hover:text-white cursor-pointer"
            >
              Close
            </button>
          )}
        </div>
      )}

      {/* Centered Content Frame */}
      <div className="flex flex-1 flex-col justify-between px-6 pb-8 pt-4 mx-auto w-full max-w-md">
        {step === 'splash' && (
          <div className="flex flex-1 flex-col items-center justify-center text-center">
            <div className="flex h-24 w-24 items-center justify-center overflow-hidden rounded-3xl bg-[#0F172A] shadow-xl ring-4 ring-[#A7F432]/30">
              <img
                src="/assets/aistudio/Screenshot_2026-12-22-17-06-02-14_ae33c6f1cf6771e633bcb779de95c7e0_19cbf66b.jpg"
                alt="Arifwala PK"
                className="h-full w-full scale-110 object-cover"
              />
            </div>
            <h1 className="mt-5 font-display text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
              Arifwala <span className="text-[#01411C] dark:text-[#A7F432]">PK</span>
            </h1>
            <p className="mt-2 text-sm text-slate-500 dark:text-neutral-400">
              {mode === 'driver' ? 'Driver Partner App · Pure Pakistan' : 'Apna Kiraya Khud Tay Karein'}
            </p>
            <button
              type="button"
              onClick={() => setStep(mode === 'driver' ? 'language' : 'intro1')}
              className="mt-8 min-h-[44px] rounded-xl bg-[#A7F432] px-6 text-xs font-extrabold text-slate-950 hover:bg-[#95E31F] cursor-pointer"
            >
              Continue
            </button>
          </div>
        )}

        {step === 'intro1' && (
          <>
            <div className="flex flex-1 flex-col items-center justify-center text-center">
              <div className="relative flex h-56 w-56 items-center justify-center rounded-full bg-[#F4F6F8] dark:bg-neutral-900">
                <div className="rounded-2xl border border-slate-200 bg-white px-6 py-4 shadow-md dark:border-neutral-800 dark:bg-neutral-950">
                  <div className="text-[11px] font-semibold text-slate-500 dark:text-neutral-400">
                    Your Fare Offer
                  </div>
                  <div className="mt-1 font-mono text-3xl font-extrabold text-slate-900 dark:text-white tabular-nums">
                    Rs. 250
                  </div>
                  <div className="mt-2 flex items-center justify-center gap-2 text-[11px] font-bold">
                    <span className="rounded-lg bg-slate-100 px-2 py-1 text-slate-700 dark:bg-neutral-800 dark:text-neutral-300">-</span>
                    <span className="rounded-lg bg-[#A7F432] px-2 py-1 text-slate-950">+</span>
                  </div>
                </div>
              </div>
              <h2 className="mt-8 font-display text-2xl font-extrabold text-slate-900 dark:text-white">
                Set your own fare
              </h2>
              <p className="mt-2 text-sm text-slate-500 dark:text-neutral-400">
                Koi fixed ya mehnga kiraya nahi — apni marzi ka munasib kiraya offer karein.
              </p>
            </div>
            <div className="space-y-3">
              <div className="flex justify-center gap-1.5">
                <span className="h-1.5 w-6 rounded-full bg-slate-900 dark:bg-[#A7F432]" />
                <span className="h-1.5 w-2 rounded-full bg-slate-300 dark:bg-neutral-700" />
              </div>
              <button
                type="button"
                onClick={() => setStep('intro2')}
                className="min-h-[48px] w-full rounded-xl bg-[#A7F432] font-display text-sm font-extrabold text-slate-950 hover:bg-[#95E31F] cursor-pointer"
              >
                Next
              </button>
            </div>
          </>
        )}

        {step === 'intro2' && (
          <>
            <div className="flex flex-1 flex-col items-center justify-center text-center">
              <div className="flex h-56 w-56 flex-col items-center justify-center gap-2.5 rounded-full bg-[#F4F6F8] p-5 dark:bg-neutral-900">
                {[
                  { rating: '4.9', price: 'Rs. 240', eta: '3 min' },
                  { rating: '4.8', price: 'Rs. 260', eta: '2 min' },
                ].map((c, idx) => (
                  <div
                    key={idx}
                    className="flex w-full items-center justify-between rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 shadow-sm dark:border-neutral-800 dark:bg-neutral-950"
                  >
                    <div className="text-left">
                      <div className="text-xs font-bold text-slate-900 dark:text-white">
                        ★ {c.rating} · Driver {idx + 1}
                      </div>
                      <div className="text-[10px] text-slate-500 dark:text-neutral-400">{c.eta} away</div>
                    </div>
                    <div className="font-mono text-xs font-extrabold text-[#01411C] dark:text-[#A7F432]">
                      {c.price}
                    </div>
                  </div>
                ))}
              </div>
              <h2 className="mt-8 font-display text-2xl font-extrabold text-slate-900 dark:text-white">
                Pick your driver by rating and offer
              </h2>
              <p className="mt-2 text-sm text-slate-500 dark:text-neutral-400">
                Drivers ki rating, car aur offer dekh kar khud behtareen sawari chunein.
              </p>
            </div>
            <div className="space-y-3">
              <div className="flex justify-center gap-1.5">
                <span className="h-1.5 w-2 rounded-full bg-slate-300 dark:bg-neutral-700" />
                <span className="h-1.5 w-6 rounded-full bg-slate-900 dark:bg-[#A7F432]" />
              </div>
              <button
                type="button"
                onClick={() => setStep('language')}
                className="min-h-[48px] w-full rounded-xl bg-[#A7F432] font-display text-sm font-extrabold text-slate-950 hover:bg-[#95E31F] cursor-pointer"
              >
                Next
              </button>
            </div>
          </>
        )}

        {step === 'language' && (
          <>
            <div className="pt-4">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#01411C]/10 text-[#01411C] dark:bg-[#A7F432]/15 dark:text-[#A7F432]">
                <Globe2 className="h-6 w-6" />
              </div>
              <h2 className="mt-4 font-display text-2xl font-extrabold text-slate-900 dark:text-white">
                Select Language
              </h2>
              <p className="mt-1 text-sm text-slate-500 dark:text-neutral-400">
                Apni pasandida zaban chunein
              </p>
              <div className="mt-6 space-y-2.5">
                {LANGUAGES.map((lang) => {
                  const active = language === lang.id;
                  return (
                    <button
                      key={lang.id}
                      type="button"
                      onClick={() => setLanguage(lang.id)}
                      className={`flex min-h-[60px] w-full items-center justify-between rounded-2xl border px-4 text-left transition-colors cursor-pointer ${
                        active
                          ? 'border-[#01411C] bg-[#01411C]/5 dark:border-[#A7F432] dark:bg-[#A7F432]/10'
                          : 'border-slate-200 bg-white hover:border-slate-400 dark:border-neutral-800 dark:bg-neutral-900'
                      }`}
                    >
                      <div>
                        <div className="text-sm font-bold text-slate-900 dark:text-white">
                          {lang.label}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-neutral-400">
                          {lang.sub}
                        </div>
                      </div>
                      {active && (
                        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#01411C] text-white dark:bg-[#A7F432] dark:text-slate-950">
                          <Check className="h-3.5 w-3.5" strokeWidth={3} />
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setStep('phone')}
              className="min-h-[48px] w-full rounded-xl bg-[#A7F432] font-display text-sm font-extrabold text-slate-950 hover:bg-[#95E31F] cursor-pointer"
            >
              Continue
            </button>
          </>
        )}

        {step === 'phone' && (
          <>
            <div className="pt-4">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#01411C]/10 text-[#01411C] dark:bg-[#A7F432]/15 dark:text-[#A7F432]">
                <Smartphone className="h-6 w-6" />
              </div>
              <p className="mt-4 text-[11px] font-bold tracking-wide text-[#01411C] dark:text-[#A7F432]">
                Welcome to Arifwala
              </p>
              <h2 className="mt-0.5 font-display text-2xl font-extrabold text-slate-900 dark:text-white">
                Enter your phone number
              </h2>
              <p className="mt-1 text-sm text-slate-500 dark:text-neutral-400">
                Verification ke liye SMS code bheja jayega
              </p>

              <div className="mt-6 flex items-center gap-2">
                <div className="flex h-12 shrink-0 items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 font-mono text-sm font-bold text-slate-900 dark:border-neutral-700 dark:bg-neutral-900 dark:text-white">
                  <span>PK</span>
                  <span>+92</span>
                </div>
                <input
                  type="tel"
                  inputMode="numeric"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value.replace(/[^\d\s-]/g, '').slice(0, 12))}
                  placeholder="300 1234567"
                  className="h-12 flex-1 rounded-xl border border-slate-200 bg-white px-4 font-mono text-base font-bold text-slate-900 outline-none focus:border-slate-900 dark:border-neutral-700 dark:bg-neutral-900 dark:text-white dark:focus:border-[#A7F432]"
                />
              </div>

              <p className="mt-4 text-xs leading-relaxed text-slate-500 dark:text-neutral-400">
                Continue karke aap hamari{' '}
                <button
                  type="button"
                  onClick={() => setLegalModal('terms')}
                  className="font-bold text-slate-900 underline dark:text-[#A7F432] cursor-pointer"
                >
                  Terms
                </button>{' '}
                aur{' '}
                <button
                  type="button"
                  onClick={() => setLegalModal('privacy')}
                  className="font-bold text-slate-900 underline dark:text-[#A7F432] cursor-pointer"
                >
                  Privacy Policy
                </button>{' '}
                se razamand hain.
              </p>
            </div>
            <button
              type="button"
              onClick={handleSendPhone}
              className="min-h-[48px] w-full rounded-xl bg-[#A7F432] font-display text-sm font-extrabold text-slate-950 hover:bg-[#95E31F] cursor-pointer"
            >
              Continue
            </button>
          </>
        )}

        {step === 'otp' && (
          <>
            <div className="pt-4">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#01411C]/10 text-[#01411C] dark:bg-[#A7F432]/15 dark:text-[#A7F432]">
                <ShieldCheck className="h-6 w-6" />
              </div>
              <h2 className="mt-4 font-display text-2xl font-extrabold text-slate-900 dark:text-white">
                Enter 6-digit OTP
              </h2>
              <p className="mt-1 text-sm text-slate-500 dark:text-neutral-400">
                Sent to <strong className="font-mono text-slate-900 dark:text-white">+92 {phone}</strong>
              </p>

              <div className="mt-6 grid grid-cols-6 gap-2">
                {otpDigits.map((d, idx) => (
                  <input
                    key={idx}
                    ref={(el) => {
                      otpRefs.current[idx] = el;
                    }}
                    type="text"
                    inputMode="numeric"
                    maxLength={1}
                    value={d}
                    onChange={(e) => handleOtpChange(idx, e.target.value)}
                    onKeyDown={(e) => handleOtpKeyDown(idx, e)}
                    aria-label={`OTP digit ${idx + 1}`}
                    className="h-14 w-full rounded-xl border border-slate-300 bg-slate-50 text-center font-mono text-xl font-extrabold text-slate-900 outline-none focus:border-slate-900 focus:bg-white dark:border-neutral-700 dark:bg-neutral-900 dark:text-white dark:focus:border-[#A7F432]"
                  />
                ))}
              </div>

              <div className="mt-5 text-center text-xs text-slate-500 dark:text-neutral-400">
                {resendSec > 0 ? (
                  <span>Resend code in {resendSec}s</span>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setResendSec(30);
                      onNotify('New OTP code sent');
                    }}
                    className="font-bold text-[#01411C] underline dark:text-[#A7F432] cursor-pointer"
                  >
                    Resend code
                  </button>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={handleVerifyOtp}
              className="min-h-[48px] w-full rounded-xl bg-[#A7F432] font-display text-sm font-extrabold text-slate-950 hover:bg-[#95E31F] cursor-pointer"
            >
              Verify &amp; Continue
            </button>
          </>
        )}

        {step === 'profile' && (
          <>
            <div className="pt-2 space-y-4">
              <div>
                <p className="text-[11px] font-bold tracking-wide text-[#01411C] dark:text-[#A7F432]">
                  Welcome to Arifwala
                </p>
                <h2 className="mt-0.5 font-display text-2xl font-extrabold text-slate-900 dark:text-white">
                  Create your profile
                </h2>
                <p className="mt-1 text-sm text-slate-500 dark:text-neutral-400">
                  Apna naam aur optional photo &amp; email shamil karein
                </p>
              </div>

              <div className="flex items-center gap-4">
                <button
                  type="button"
                  onClick={() => photoInputRef.current?.click()}
                  className="relative flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-full border border-slate-200 bg-slate-100 text-slate-500 dark:border-neutral-700 dark:bg-neutral-900 cursor-pointer"
                >
                  {photoDataUrl ? (
                    <img src={photoDataUrl} alt="Profile" className="h-full w-full object-cover" />
                  ) : (
                    <User className="h-8 w-8" />
                  )}
                  <span className="absolute bottom-0 right-0 flex h-7 w-7 items-center justify-center rounded-full bg-slate-900 text-[#A7F432]">
                    <Camera className="h-3.5 w-3.5" />
                  </span>
                </button>
                <input
                  ref={photoInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handlePhotoUpload}
                  className="hidden"
                />
                <div className="text-xs text-slate-500 dark:text-neutral-400">
                  Profile photo (optional)
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-neutral-300">
                    First Name
                  </label>
                  <input
                    type="text"
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    placeholder="First name"
                    className="mt-1 h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-medium outline-none focus:border-slate-900 dark:border-neutral-700 dark:bg-neutral-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-neutral-300">
                    Last Name
                  </label>
                  <input
                    type="text"
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    placeholder="Last name"
                    className="mt-1 h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-medium outline-none focus:border-slate-900 dark:border-neutral-700 dark:bg-neutral-900 dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-neutral-300">
                  Email (optional)
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.com"
                  className="mt-1 h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-medium outline-none focus:border-slate-900 dark:border-neutral-700 dark:bg-neutral-900 dark:text-white"
                />
              </div>
            </div>
            <button
              type="button"
              onClick={handleFinishProfile}
              className="min-h-[48px] w-full rounded-xl bg-[#A7F432] font-display text-sm font-extrabold text-slate-950 hover:bg-[#95E31F] cursor-pointer"
            >
              Finish
            </button>
          </>
        )}

        {step === 'permissions' && (
          <>
            <div className="pt-4 space-y-4">
              <div>
                <h2 className="font-display text-2xl font-extrabold text-slate-900 dark:text-white">
                  App Permissions
                </h2>
                <p className="mt-1 text-sm text-slate-500 dark:text-neutral-400">
                  Behtar experience ke liye location aur notifications allow karein
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-900">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#A7F432]/25 text-[#01411C] dark:text-[#A7F432]">
                      <MapPin className="h-5 w-5" />
                    </span>
                    <div>
                      <div className="text-sm font-bold text-slate-900 dark:text-white">
                        Location Access
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-neutral-400">
                        Qareebi drivers dhoondhne aur pickup point dikhane ke liye zaroori hai.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleAllowLocation}
                    className={`min-h-[36px] shrink-0 rounded-lg px-3 text-xs font-bold cursor-pointer ${
                      locationAllowed
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-900 text-white dark:bg-[#A7F432] dark:text-slate-950'
                    }`}
                  >
                    {locationAllowed ? 'Allowed' : 'Allow'}
                  </button>
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-900">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300">
                      <Bell className="h-5 w-5" />
                    </span>
                    <div>
                      <div className="text-sm font-bold text-slate-900 dark:text-white">
                        Notifications
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-neutral-400">
                        Driver bids, arrival alerts aur live ride updates hasil karne ke liye.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleAllowNotif}
                    className={`min-h-[36px] shrink-0 rounded-lg px-3 text-xs font-bold cursor-pointer ${
                      notifAllowed
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-900 text-white dark:bg-[#A7F432] dark:text-slate-950'
                    }`}
                  >
                    {notifAllowed ? 'Allowed' : 'Allow'}
                  </button>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={finishOnboarding}
              className="min-h-[48px] w-full rounded-xl bg-[#A7F432] font-display text-sm font-extrabold text-slate-950 hover:bg-[#95E31F] cursor-pointer"
            >
              Start Using Arifwala PK
            </button>
          </>
        )}
      </div>
    </div>
  );
}
