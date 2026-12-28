import { FormEvent, useState } from 'react';
import {
  AlertCircle,
  Car,
  CheckCircle2,
  CreditCard,
  Loader2,
  Lock,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
  User,
  UserPlus,
} from 'lucide-react';
import { UserRole, VehicleId } from '../types/ride';
import { signInWithGoogle } from '../lib/firebase';
import {
  CustomerSignupValidationErrors,
  formatCnicInput,
  hasValidationErrors,
  normalizePakistanMobile,
  validateCustomerSignupForm,
} from '../utils/customerPolicy';
import { CustomerLivePhotoCapture } from './CustomerLivePhotoCapture';
import { CustomerCnicImagesCapture } from './CustomerCnicImagesCapture';
import { CustomerOtpVerificationStep } from './CustomerOtpVerificationStep';
import { PWAInstallButton } from './PWAInstallButton';
import { ServerStatusBadge } from './ServerStatusBadge';

export type AuthGateMode = 'login' | 'register';

export interface RegistrationDraft {
  role: UserRole;
  fullName: string;
  phone: string;
  city: string;
  cnicNumber?: string;
  email?: string;
  photoDataUrl?: string;
  cnicFrontDataUrl?: string;
  cnicBackDataUrl?: string;
  vehicleType?: VehicleId;
  vehicleModel?: string;
}

interface AuthGateScreenProps {
  mode: AuthGateMode;
  onChangeMode: (mode: AuthGateMode) => void;
  selectedRole: UserRole;
  onSelectRole: (role: UserRole) => void;
  redirectNotice?: string | null;
  onAuthenticated: (draft?: RegistrationDraft) => Promise<void> | void;
  onNotify: (msg: string) => void;
}

const POPULAR_CITIES = [
  'Arifwala',
  'Pakpattan',
  'Sahiwal',
  'Lahore',
  'Islamabad',
  'Karachi',
  'Multan',
  'Faisalabad',
];

export function AuthGateScreen({
  mode,
  onChangeMode,
  selectedRole,
  onSelectRole,
  redirectNotice,
  onAuthenticated,
  onNotify,
}: AuthGateScreenProps) {
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Registration form fields
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [cnicNumber, setCnicNumber] = useState('');
  const [gmail, setGmail] = useState('');
  const [livePhotoDataUrl, setLivePhotoDataUrl] = useState<string | undefined>(undefined);
  const [cnicFrontDataUrl, setCnicFrontDataUrl] = useState<string | undefined>(undefined);
  const [cnicBackDataUrl, setCnicBackDataUrl] = useState<string | undefined>(undefined);
  const [fieldErrors, setFieldErrors] = useState<CustomerSignupValidationErrors>({});
  const [customerOtpStep, setCustomerOtpStep] = useState(false);
  const [city, setCity] = useState('Arifwala');
  const [vehicleType, setVehicleType] = useState<VehicleId>('mini');
  const [vehicleModel, setVehicleModel] = useState('');

  const handleGoogleSignIn = async () => {
    setBusy(true);
    setErrorMsg(null);
    try {
      await signInWithGoogle();
      await onAuthenticated();
      onNotify('Signed in successfully — Welcome to Arifwala PK!');
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Google Sign-In could not be completed.';
      if (msg.includes('popup-closed-by-user')) {
        setErrorMsg('Sign-in popup was closed. Please try again to continue.');
      } else if (msg.includes('popup-blocked')) {
        setErrorMsg('Browser blocked the sign-in popup. Please allow popups and retry.');
      } else {
        setErrorMsg(msg);
      }
    } finally {
      setBusy(false);
    }
  };

  const finishRegistrationAfterAuth = async () => {
    setBusy(true);
    setErrorMsg(null);
    try {
      await signInWithGoogle();
      await onAuthenticated({
        role: selectedRole,
        fullName: fullName.trim(),
        phone:
          selectedRole === 'customer'
            ? normalizePakistanMobile(phone)
            : phone.trim(),
        city: city.trim() || 'Arifwala',
        cnicNumber: selectedRole === 'customer' ? cnicNumber.trim() : undefined,
        email: selectedRole === 'customer' ? gmail.trim().toLowerCase() : undefined,
        photoDataUrl: selectedRole === 'customer' ? livePhotoDataUrl : undefined,
        cnicFrontDataUrl: selectedRole === 'customer' ? cnicFrontDataUrl : undefined,
        cnicBackDataUrl: selectedRole === 'customer' ? cnicBackDataUrl : undefined,
        vehicleType: selectedRole === 'driver' ? vehicleType : undefined,
        vehicleModel: selectedRole === 'driver' ? vehicleModel.trim() : undefined,
      });
      onNotify('Registration & sign-in complete — Welcome to Arifwala PK!');
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Registration sign-in could not be completed.';
      if (msg.includes('popup-closed-by-user')) {
        setErrorMsg('Google verification popup was closed. Complete Google Sign-In to finish registration.');
      } else if (msg.includes('popup-blocked')) {
        setErrorMsg('Browser blocked the verification popup. Please allow popups and retry.');
      } else {
        setErrorMsg(msg);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleRegisterSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (selectedRole === 'customer') {
      const errors = validateCustomerSignupForm({
        fullName,
        phone,
        cnicNumber,
        email: gmail,
        livePhotoDataUrl,
        requireLivePhoto: true,
        cnicFrontDataUrl,
        cnicBackDataUrl,
        requireCnicImages: true,
      });
      setFieldErrors(errors);
      if (hasValidationErrors(errors)) {
        setErrorMsg(
          'Please complete all required fields, capture your live photo, and provide both CNIC Card Front and Back photos.'
        );
        return;
      }
      // Valid form + live photo + CNIC Front & Back -> move to free Gmail-only OTP step
      setCustomerOtpStep(true);
      return;
    }

    // Existing Driver registration flow (preserved unchanged)
    const cleanName = fullName.trim();
    const cleanPhone = phone.trim();

    if (cleanName.length < 2) {
      setErrorMsg('Please enter your full name (minimum 2 characters).');
      return;
    }
    if (cleanPhone.replace(/\D/g, '').length < 10) {
      setErrorMsg('Please enter a valid 10+ digit Pakistan mobile number (e.g. 0300 1234567).');
      return;
    }

    await finishRegistrationAfterAuth();
  };

  return (
    <div className="flex min-h-screen flex-col justify-between bg-[#F4F6F8] px-4 py-6 text-slate-900 dark:bg-neutral-950 dark:text-neutral-100">
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center">
        {/* Brand Header */}
        <div className="mb-5 flex flex-col items-center text-center">
          <div className="flex h-18 w-18 items-center justify-center overflow-hidden rounded-3xl bg-[#0F172A] shadow-lg ring-4 ring-[#A7F432]/30">
            <img
              src="/assets/aistudio/Screenshot_2026-12-22-17-06-02-14_ae33c6f1cf6771e633bcb779de95c7e0_19cbf66b.jpg"
              alt="Arifwala PK"
              className="h-full w-full scale-110 object-cover"
            />
          </div>
          <p className="mt-3 text-[11px] font-bold uppercase tracking-wider text-[#01411C] dark:text-[#A7F432]">
            Welcome to Arifwala
          </p>
          <h1 className="mt-0.5 font-display text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            Arifwala <span className="text-[#01411C] dark:text-[#A7F432]">PK</span>
          </h1>
          <div className="mt-2.5 flex justify-center">
            <ServerStatusBadge />
          </div>
          <p className="mt-2 text-xs text-slate-500 dark:text-neutral-400">
            Sign in or register to unlock ride booking, live map, wallet &amp; driver mode.
          </p>
        </div>

        {/* Redirect Notice when user tried accessing a protected route */}
        {redirectNotice && (
          <div
            role="status"
            className="mb-4 flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-950 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200"
          >
            <Lock className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
            <span>{redirectNotice}</span>
          </div>
        )}

        {/* Main Auth Card */}
        <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm dark:border-neutral-800 dark:bg-neutral-900">
          {/* Sign In / Register Switcher */}
          <div className="grid grid-cols-2 gap-1.5 rounded-2xl bg-slate-100 p-1 dark:bg-neutral-800">
            <button
              type="button"
              onClick={() => {
                setErrorMsg(null);
                onChangeMode('login');
              }}
              className={`min-h-[40px] rounded-xl text-xs font-extrabold transition-colors cursor-pointer ${
                mode === 'login'
                  ? 'bg-slate-900 text-[#A7F432] shadow-sm dark:bg-[#A7F432] dark:text-slate-950'
                  : 'text-slate-600 hover:text-slate-900 dark:text-neutral-400 dark:hover:text-white'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setErrorMsg(null);
                onChangeMode('register');
              }}
              className={`min-h-[40px] rounded-xl text-xs font-extrabold transition-colors cursor-pointer ${
                mode === 'register'
                  ? 'bg-slate-900 text-[#A7F432] shadow-sm dark:bg-[#A7F432] dark:text-slate-950'
                  : 'text-slate-600 hover:text-slate-900 dark:text-neutral-400 dark:hover:text-white'
              }`}
            >
              Register
            </button>
          </div>

          {/* Account Role Choice */}
          <div className="mt-4">
            <span className="block text-[11px] font-bold text-slate-500 dark:text-neutral-400">
              Select Account Mode
            </span>
            <div className="mt-1.5 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setErrorMsg(null);
                  setFieldErrors({});
                  setCustomerOtpStep(false);
                  onSelectRole('customer');
                }}
                className={`flex min-h-[46px] items-center justify-center gap-2 rounded-xl border px-3 text-xs font-bold transition-colors cursor-pointer ${
                  selectedRole === 'customer'
                    ? 'border-[#01411C] bg-[#ECFCCB] text-slate-900 dark:border-[#A7F432] dark:bg-[#A7F432]/20 dark:text-white'
                    : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-400 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-300'
                }`}
              >
                <User className="h-4 w-4" />
                <span>Passenger</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setErrorMsg(null);
                  setFieldErrors({});
                  setCustomerOtpStep(false);
                  onSelectRole('driver');
                }}
                className={`flex min-h-[46px] items-center justify-center gap-2 rounded-xl border px-3 text-xs font-bold transition-colors cursor-pointer ${
                  selectedRole === 'driver'
                    ? 'border-[#01411C] bg-[#ECFCCB] text-slate-900 dark:border-[#A7F432] dark:bg-[#A7F432]/20 dark:text-white'
                    : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-400 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-300'
                }`}
              >
                <Car className="h-4 w-4" />
                <span>Driver Partner</span>
              </button>
            </div>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="mt-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-xs font-medium text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600 dark:text-red-400" />
              <span>{errorMsg}</span>
            </div>
          )}

          {mode === 'login' ? (
            <div className="mt-5 space-y-4">
              <div className="rounded-2xl border border-slate-100 bg-slate-50 p-3.5 text-xs text-slate-600 dark:border-neutral-800 dark:bg-neutral-800/60 dark:text-neutral-300">
                <div className="font-bold text-slate-900 dark:text-white">
                  {selectedRole === 'driver'
                    ? 'Driver Partner Sign In'
                    : 'Passenger Sign In'}
                </div>
                <p className="mt-1 leading-relaxed">
                  {selectedRole === 'driver'
                    ? 'Apne Google account se sign in karein aur Live City Radar, City-to-City leads, aur Driver Wallet access karein.'
                    : 'City Ride, City to City, Courier booking aur live GPS map ke liye apne Google account se sign in karein.'}
                </p>
              </div>

              <button
                type="button"
                disabled={busy}
                onClick={handleGoogleSignIn}
                className="flex min-h-[50px] w-full items-center justify-center gap-2.5 rounded-2xl bg-[#A7F432] px-4 font-display text-sm font-extrabold text-slate-950 shadow-sm transition-colors hover:bg-[#95E31F] disabled:opacity-60 cursor-pointer"
              >
                {busy ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <ShieldCheck className="h-4.5 w-4.5" />
                )}
                <span>{busy ? 'Signing in…' : 'Continue with Google'}</span>
              </button>

              <div className="text-center text-xs text-slate-500 dark:text-neutral-400">
                New to Arifwala PK?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg(null);
                    onChangeMode('register');
                  }}
                  className="font-bold text-[#01411C] underline dark:text-[#A7F432] cursor-pointer"
                >
                  Create an account
                </button>
              </div>
            </div>
          ) : selectedRole === 'customer' && customerOtpStep ? (
            <div className="mt-4">
              <CustomerOtpVerificationStep
                phone={phone}
                fullName={fullName.trim()}
                gmail={gmail.trim().toLowerCase()}
                cnicNumber={cnicNumber.trim()}
                photoPreviewUrl={livePhotoDataUrl}
                onBackToForm={() => {
                  setErrorMsg(null);
                  setCustomerOtpStep(false);
                }}
                onVerified={() => {
                  void finishRegistrationAfterAuth();
                }}
              />
            </div>
          ) : (
            <form onSubmit={handleRegisterSubmit} className="mt-4 space-y-3" noValidate>
              <div>
                <label
                  htmlFor="auth-reg-name"
                  className="block text-[11px] font-semibold text-slate-600 dark:text-neutral-300"
                >
                  Full Name *
                </label>
                <div className="mt-1 flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 focus-within:border-slate-900 focus-within:bg-white dark:border-neutral-700 dark:bg-neutral-800">
                  <User className="h-4 w-4 shrink-0 text-slate-400" />
                  <input
                    id="auth-reg-name"
                    type="text"
                    value={fullName}
                    onChange={(e) => {
                      setFullName(e.target.value);
                      if (fieldErrors.fullName) {
                        setFieldErrors((p) => ({ ...p, fullName: undefined }));
                      }
                    }}
                    placeholder="e.g. Muhammad Usman"
                    className="h-10 w-full bg-transparent text-xs font-semibold text-slate-900 outline-none dark:text-white"
                  />
                </div>
                {fieldErrors.fullName && (
                  <p role="alert" className="mt-1 text-[11px] font-semibold text-red-600 dark:text-red-400">
                    {fieldErrors.fullName}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="auth-reg-phone"
                  className="block text-[11px] font-semibold text-slate-600 dark:text-neutral-300"
                >
                  Mobile Number (Pakistan) *
                </label>
                <div className="mt-1 flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 focus-within:border-slate-900 focus-within:bg-white dark:border-neutral-700 dark:bg-neutral-800">
                  <Phone className="h-4 w-4 shrink-0 text-slate-400" />
                  <input
                    id="auth-reg-phone"
                    type="tel"
                    value={phone}
                    onChange={(e) => {
                      setPhone(e.target.value);
                      if (fieldErrors.phone) {
                        setFieldErrors((p) => ({ ...p, phone: undefined }));
                      }
                    }}
                    placeholder="03001234567 or +923001234567"
                    className="h-10 w-full bg-transparent text-xs font-semibold text-slate-900 outline-none dark:text-white"
                  />
                </div>
                {fieldErrors.phone && (
                  <p role="alert" className="mt-1 text-[11px] font-semibold text-red-600 dark:text-red-400">
                    {fieldErrors.phone}
                  </p>
                )}
              </div>

              {selectedRole === 'customer' && (
                <>
                  <div>
                    <label
                      htmlFor="auth-reg-cnic"
                      className="block text-[11px] font-semibold text-slate-600 dark:text-neutral-300"
                    >
                      CNIC Card Number (13 digits) *
                    </label>
                    <div className="mt-1 flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 focus-within:border-slate-900 focus-within:bg-white dark:border-neutral-700 dark:bg-neutral-800">
                      <CreditCard className="h-4 w-4 shrink-0 text-slate-400" />
                      <input
                        id="auth-reg-cnic"
                        type="text"
                        inputMode="numeric"
                        maxLength={15}
                        value={cnicNumber}
                        onChange={(e) => {
                          setCnicNumber(formatCnicInput(e.target.value));
                          if (fieldErrors.cnicNumber) {
                            setFieldErrors((p) => ({ ...p, cnicNumber: undefined }));
                          }
                        }}
                        placeholder="#####-#######-#"
                        className="h-10 w-full bg-transparent font-mono text-xs font-semibold text-slate-900 outline-none dark:text-white"
                      />
                    </div>
                    {fieldErrors.cnicNumber && (
                      <p role="alert" className="mt-1 text-[11px] font-semibold text-red-600 dark:text-red-400">
                        {fieldErrors.cnicNumber}
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="auth-reg-gmail"
                      className="block text-[11px] font-semibold text-slate-600 dark:text-neutral-300"
                    >
                      Gmail Address (@gmail.com) *
                    </label>
                    <div className="mt-1 flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 focus-within:border-slate-900 focus-within:bg-white dark:border-neutral-700 dark:bg-neutral-800">
                      <Mail className="h-4 w-4 shrink-0 text-slate-400" />
                      <input
                        id="auth-reg-gmail"
                        type="email"
                        value={gmail}
                        onChange={(e) => {
                          setGmail(e.target.value);
                          if (fieldErrors.email) {
                            setFieldErrors((p) => ({ ...p, email: undefined }));
                          }
                        }}
                        placeholder="yourname@gmail.com"
                        className="h-10 w-full bg-transparent text-xs font-semibold text-slate-900 outline-none dark:text-white"
                      />
                    </div>
                    {fieldErrors.email && (
                      <p role="alert" className="mt-1 text-[11px] font-semibold text-red-600 dark:text-red-400">
                        {fieldErrors.email}
                      </p>
                    )}
                  </div>

                  <CustomerLivePhotoCapture
                    photoDataUrl={livePhotoDataUrl}
                    onPhotoChange={(dataUrl) => {
                      setLivePhotoDataUrl(dataUrl);
                      if (dataUrl && fieldErrors.livePhoto) {
                        setFieldErrors((p) => ({ ...p, livePhoto: undefined }));
                      }
                    }}
                    error={fieldErrors.livePhoto}
                  />

                  <CustomerCnicImagesCapture
                    frontDataUrl={cnicFrontDataUrl}
                    backDataUrl={cnicBackDataUrl}
                    onFrontChange={(dataUrl) => {
                      setCnicFrontDataUrl(dataUrl);
                      if (dataUrl && fieldErrors.cnicFront) {
                        setFieldErrors((p) => ({ ...p, cnicFront: undefined }));
                      }
                    }}
                    onBackChange={(dataUrl) => {
                      setCnicBackDataUrl(dataUrl);
                      if (dataUrl && fieldErrors.cnicBack) {
                        setFieldErrors((p) => ({ ...p, cnicBack: undefined }));
                      }
                    }}
                    frontError={fieldErrors.cnicFront}
                    backError={fieldErrors.cnicBack}
                    onNotify={onNotify}
                  />
                </>
              )}

              <div>
                <label
                  htmlFor="auth-reg-city"
                  className="block text-[11px] font-semibold text-slate-600 dark:text-neutral-300"
                >
                  City *
                </label>
                <div className="mt-1 flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 focus-within:border-slate-900 focus-within:bg-white dark:border-neutral-700 dark:bg-neutral-800">
                  <MapPin className="h-4 w-4 shrink-0 text-slate-400" />
                  <select
                    id="auth-reg-city"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="h-10 w-full bg-transparent text-xs font-semibold text-slate-900 outline-none dark:text-white"
                  >
                    {POPULAR_CITIES.map((c) => (
                      <option key={c} value={c} className="text-slate-900">
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {selectedRole === 'driver' && (
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label
                      htmlFor="auth-reg-vehicle"
                      className="block text-[11px] font-semibold text-slate-600 dark:text-neutral-300"
                    >
                      Vehicle Type
                    </label>
                    <select
                      id="auth-reg-vehicle"
                      value={vehicleType}
                      onChange={(e) => setVehicleType(e.target.value as VehicleId)}
                      className="mt-1 h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 text-xs font-semibold text-slate-900 outline-none focus:border-slate-900 dark:border-neutral-700 dark:bg-neutral-800 dark:text-white"
                    >
                      <option value="moto">Bike (Moto)</option>
                      <option value="auto">Auto / Rickshaw</option>
                      <option value="mini">Mini Car</option>
                      <option value="sedan">AC Sedan</option>
                      <option value="freight">Loader / Freight</option>
                    </select>
                  </div>
                  <div>
                    <label
                      htmlFor="auth-reg-model"
                      className="block text-[11px] font-semibold text-slate-600 dark:text-neutral-300"
                    >
                      Vehicle Model
                    </label>
                    <input
                      id="auth-reg-model"
                      type="text"
                      value={vehicleModel}
                      onChange={(e) => setVehicleModel(e.target.value)}
                      placeholder="e.g. Alto / CD 70"
                      className="mt-1 h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-900 outline-none focus:border-slate-900 dark:border-neutral-700 dark:bg-neutral-800 dark:text-white"
                    />
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={busy}
                className="mt-2 flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl bg-[#A7F432] px-4 font-display text-sm font-extrabold text-slate-950 shadow-sm transition-colors hover:bg-[#95E31F] disabled:opacity-60 cursor-pointer"
              >
                {busy ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <UserPlus className="h-4 w-4" />
                )}
                <span>
                  {busy
                    ? 'Creating Account…'
                    : selectedRole === 'customer'
                    ? 'Continue to Gmail OTP'
                    : 'Verify with Google & Register'}
                </span>
              </button>

              <div className="text-center text-xs text-slate-500 dark:text-neutral-400">
                Already have an account?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg(null);
                    onChangeMode('login');
                  }}
                  className="font-bold text-[#01411C] underline dark:text-[#A7F432] cursor-pointer"
                >
                  Sign In
                </button>
              </div>
            </form>
          )}

          {/* Protected Features Guarantee */}
          <div className="mt-5 grid grid-cols-3 gap-2 border-t border-slate-100 pt-3.5 text-[10px] font-semibold text-slate-500 dark:border-neutral-800 dark:text-neutral-400">
            <span className="flex items-center justify-center gap-1">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
              Ride Booking
            </span>
            <span className="flex items-center justify-center gap-1">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
              Live GPS Map
            </span>
            <span className="flex items-center justify-center gap-1">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
              Driver &amp; Wallet
            </span>
          </div>
        </div>

        <div className="mt-4">
          <PWAInstallButton />
        </div>
      </div>

      <p className="mt-6 text-center text-[11px] text-slate-400 dark:text-neutral-500">
        Arifwala PK · Secure Authentication Required
      </p>
    </div>
  );
}
