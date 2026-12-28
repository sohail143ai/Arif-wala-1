import { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Mail,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import {
  formatCountdownMMSS,
  normalizePakistanMobile,
  OTP_EXPIRY_SECONDS,
  OTP_MAX_ATTEMPTS,
} from '../utils/customerPolicy';
import {
  OtpPurpose,
  requestEmailCustomerOtp,
  verifyEmailCustomerOtp,
} from '../lib/otpProvider';

interface CustomerOtpVerificationStepProps {
  phone?: string;
  fullName: string;
  gmail: string;
  cnicNumber?: string;
  photoPreviewUrl?: string;
  purpose?: OtpPurpose;
  stepLabel?: string;
  backButtonLabel?: string;
  onVerified: () => void;
  onBackToForm: () => void;
}

/**
 * FREE Gmail / Email-only OTP verification step with a strict 03:00 countdown,
 * resend gated on expiry, and attempt limit tracking.
 *
 * Mobile number is kept for contact/identity only — no SMS or WhatsApp OTP is
 * sent. Does NOT fake real delivery or expose any generated OTP code to the user.
 */
export function CustomerOtpVerificationStep({
  phone,
  fullName,
  gmail,
  cnicNumber,
  photoPreviewUrl,
  purpose = 'customer_signup',
  stepLabel = 'Step 2 of 2 · Gmail OTP',
  backButtonLabel = 'Edit Details',
  onVerified,
  onBackToForm,
}: CustomerOtpVerificationStepProps) {
  const phoneE164 = phone && phone.trim() ? normalizePakistanMobile(phone) : '';
  const cleanGmail = gmail.trim().toLowerCase();
  const [secondsLeft, setSecondsLeft] = useState<number>(OTP_EXPIRY_SECONDS);
  const [maxAttempts, setMaxAttempts] = useState<number>(OTP_MAX_ATTEMPTS);
  const [attemptsLeft, setAttemptsLeft] = useState<number>(OTP_MAX_ATTEMPTS);
  const [otpInput, setOtpInput] = useState('');
  const [requestId, setRequestId] = useState<string | undefined>(undefined);
  const [providerConfigured, setProviderConfigured] = useState<boolean>(false);
  const [emailQueued, setEmailQueued] = useState<boolean>(false);
  const [statusMessage, setStatusMessage] = useState<string>(
    'Preparing free Gmail OTP delivery…'
  );
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const dispatchOtp = async () => {
    setBusy(true);
    setVerifyError(null);
    try {
      const res = await requestEmailCustomerOtp(cleanGmail, purpose);
      const nextMax = res.maxAttempts || OTP_MAX_ATTEMPTS;
      setProviderConfigured(res.configured);
      setEmailQueued(res.configured && res.emailQueued);
      setRequestId(res.requestId);
      setStatusMessage(res.statusMessage);
      setSecondsLeft(res.expiresInSeconds || OTP_EXPIRY_SECONDS);
      setMaxAttempts(nextMax);
      setAttemptsLeft(nextMax);
    } catch (err) {
      setEmailQueued(false);
      setStatusMessage(
        err instanceof Error
          ? err.message
          : 'Could not send OTP to your Gmail. Please retry when the timer ends.'
      );
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    void dispatchOtp();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cleanGmail, purpose]);

  useEffect(() => {
    if (secondsLeft <= 0) return;
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [secondsLeft > 0]);

  const handleVerify = async () => {
    setVerifyError(null);
    if (secondsLeft <= 0) {
      setVerifyError(
        'OTP timer expired (00:00). Please tap Resend OTP to Gmail to start a new 03:00 code.'
      );
      return;
    }
    if (attemptsLeft <= 0) {
      setVerifyError(
        'Maximum OTP attempts reached. Wait for the timer to expire and resend a new OTP to your Gmail.'
      );
      return;
    }
    const clean = otpInput.replace(/\D/g, '');
    if (clean.length !== 6) {
      setVerifyError('Please enter the 6-digit OTP code from your Gmail.');
      return;
    }

    setBusy(true);
    try {
      const res = await verifyEmailCustomerOtp(cleanGmail, clean, requestId);
      if (res.verified) {
        onVerified();
      } else {
        if (typeof res.attemptsRemaining === 'number') {
          setAttemptsLeft(Math.max(0, res.attemptsRemaining));
        } else if (res.configured) {
          setAttemptsLeft((prev) => Math.max(0, prev - 1));
        }
        setVerifyError(res.statusMessage);
      }
    } finally {
      setBusy(false);
    }
  };

  const canResend = secondsLeft <= 0 && !busy;
  const attemptsLocked = attemptsLeft <= 0;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBackToForm}
          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-800 hover:bg-slate-50 cursor-pointer dark:border-neutral-700 dark:bg-neutral-800 dark:text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          {backButtonLabel}
        </button>
        <span className="text-[11px] font-bold text-emerald-700 dark:text-[#A7F432]">
          {stepLabel}
        </span>
      </div>

      {/* Customer verification summary */}
      <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-3 dark:border-neutral-700 dark:bg-neutral-800/80">
        {photoPreviewUrl && (
          <img
            src={photoPreviewUrl}
            alt={fullName}
            className="h-12 w-12 shrink-0 rounded-xl border border-emerald-500 object-cover"
          />
        )}
        <div className="min-w-0 flex-1 text-[11px]">
          <div className="truncate font-extrabold text-slate-900 dark:text-white">
            {fullName}
          </div>
          {(phoneE164 || cnicNumber) && (
            <div className="truncate font-mono text-slate-600 dark:text-neutral-300">
              {[phoneE164, cnicNumber].filter(Boolean).join(' · ')}
            </div>
          )}
          <div className="truncate font-semibold text-emerald-800 dark:text-[#A7F432]">
            {cleanGmail}
          </div>
        </div>
      </div>

      {/* Free Gmail-only OTP banner */}
      <div className="space-y-2 rounded-2xl border border-emerald-200 bg-emerald-50 p-3.5 dark:border-emerald-900/60 dark:bg-emerald-950/30">
        <div className="flex items-center justify-between gap-2">
          <div className="text-xs font-extrabold text-slate-900 dark:text-white">
            {emailQueued ? 'OTP sent to your Gmail' : 'Free Gmail OTP Verification'}
          </div>
          <span className="text-[10px] font-bold text-emerald-700 dark:text-[#A7F432]">
            Email Only · Free
          </span>
        </div>

        <div className="flex flex-wrap gap-2 text-[11px] font-bold">
          <span className="inline-flex items-center gap-1.5 rounded-lg bg-white px-2.5 py-1 text-slate-800 shadow-sm dark:bg-neutral-900 dark:text-neutral-100">
            <Mail className="h-3.5 w-3.5 text-emerald-600" />
            {cleanGmail}
          </span>
        </div>

        <p className="text-[10px] text-slate-600 dark:text-neutral-300">
          Your mobile number is saved for contact &amp; identity only. No OTP is sent by
          phone call or text message.
        </p>

        {/* 03:00 Countdown Timer + Attempt Limit */}
        <div className="mt-1 flex items-center justify-between rounded-xl border border-emerald-200 bg-white px-3.5 py-2.5 dark:border-neutral-700 dark:bg-neutral-900">
          <div>
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-neutral-300">
              <Clock className="h-4 w-4 text-emerald-600" />
              OTP Valid For
            </span>
            <div className="mt-0.5 text-[10px] font-semibold text-slate-500 dark:text-neutral-400">
              Attempts remaining: {attemptsLeft}/{maxAttempts}
            </div>
          </div>
          <span
            aria-live="polite"
            className={`font-mono text-xl font-extrabold tabular-nums ${
              secondsLeft <= 0
                ? 'text-red-600 dark:text-red-400'
                : 'text-emerald-700 dark:text-[#A7F432]'
            }`}
          >
            {formatCountdownMMSS(secondsLeft)}
          </span>
        </div>
      </div>

      {/* Honest Provider Status Notice (Never fakes delivery or shows an OTP) */}
      <div
        role="status"
        className={`flex items-start gap-2 rounded-xl border px-3 py-2.5 text-[11px] font-medium ${
          emailQueued
            ? 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200'
            : 'border-amber-300 bg-amber-50 text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200'
        }`}
      >
        {emailQueued ? (
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
        ) : (
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
        )}
        <span>
          {statusMessage}
          {!providerConfigured && (
            <> (No OTP code is generated or shown on screen for security.)</>
          )}
        </span>
      </div>

      {/* OTP Input */}
      <div className="space-y-2.5">
        <div>
          <label
            htmlFor="customer-otp-code"
            className="block text-[11px] font-bold text-slate-600 dark:text-neutral-300"
          >
            Enter 6-Digit Gmail OTP Code
          </label>
          <input
            id="customer-otp-code"
            type="text"
            inputMode="numeric"
            maxLength={6}
            value={otpInput}
            onChange={(e) => {
              setOtpInput(e.target.value.replace(/\D/g, '').slice(0, 6));
              if (verifyError) setVerifyError(null);
            }}
            placeholder="••••••"
            className="mt-1 h-12 w-full rounded-xl border border-slate-300 bg-white px-4 text-center font-mono text-lg font-extrabold tracking-[0.45em] text-slate-900 outline-none focus:border-slate-900 dark:border-neutral-700 dark:bg-neutral-800 dark:text-white dark:focus:border-[#A7F432]"
          />
        </div>

        {verifyError && (
          <p
            role="alert"
            className="flex items-start gap-1.5 rounded-xl bg-red-50 px-3 py-2 text-[11px] font-semibold text-red-700 dark:bg-red-950/40 dark:text-red-300"
          >
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{verifyError}</span>
          </p>
        )}

        <button
          type="button"
          disabled={busy || secondsLeft <= 0 || attemptsLocked}
          onClick={() => void handleVerify()}
          className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-[#A7F432] px-4 font-display text-sm font-extrabold text-slate-950 shadow-sm transition-colors hover:bg-[#95E31F] disabled:opacity-50 cursor-pointer"
        >
          <ShieldCheck className="h-4 w-4" />
          <span>{busy ? 'Checking…' : 'Verify Gmail OTP'}</span>
        </button>

        <button
          type="button"
          disabled={!canResend}
          onClick={() => {
            setOtpInput('');
            void dispatchOtp();
          }}
          className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-3 text-xs font-bold text-slate-800 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          <span>
            {secondsLeft > 0
              ? `Resend OTP in ${formatCountdownMMSS(secondsLeft)}`
              : 'Resend OTP to Gmail'}
          </span>
        </button>
      </div>
    </div>
  );
}
