import { FormEvent, useState } from 'react';
import { AlertCircle, LogOut, Mail, ShieldCheck } from 'lucide-react';
import { isValidGmail } from '../utils/customerPolicy';
import { CustomerOtpVerificationStep } from './CustomerOtpVerificationStep';

interface CustomerGmailGateProps {
  currentEmail?: string;
  userName?: string;
  onSaveGmail: (gmail: string) => Promise<void> | void;
  onSignOut: () => void;
}

/**
 * Blocking overlay for already logged-in / existing customer accounts that do
 * not have a valid @gmail.com address on file.
 *
 * Per policy: existing logged-in customers are ONLY asked to add/confirm a
 * valid Gmail address here (no CNIC, mobile, full name, or live photo), and
 * then complete FREE Gmail/email-only OTP verification with a 03:00 countdown
 * before continuing.
 */
export function CustomerGmailGate({
  currentEmail,
  userName,
  onSaveGmail,
  onSignOut,
}: CustomerGmailGateProps) {
  const [gmail, setGmail] = useState(
    currentEmail && currentEmail.trim().toLowerCase().endsWith('@gmail.com')
      ? currentEmail.trim()
      : ''
  );
  const [confirmedGmail, setConfirmedGmail] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleSubmitGmail = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = gmail.trim().toLowerCase();
    if (!cleaned) {
      setError('Gmail address is required to continue using Arifwala PK.');
      return;
    }
    if (!isValidGmail(cleaned)) {
      setError('Please enter a valid Gmail address ending with @gmail.com.');
      return;
    }

    setError(null);
    setConfirmedGmail(cleaned);
  };

  const handleOtpVerified = async () => {
    if (!confirmedGmail) return;
    setSaving(true);
    setError(null);
    try {
      await onSaveGmail(confirmedGmail);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not save Gmail address. Please try again.'
      );
      setConfirmedGmail(null);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="gmail-gate-title"
      className="fixed inset-0 z-[120] flex items-center justify-center overflow-y-auto bg-slate-950/75 p-4 backdrop-blur-sm"
    >
      <div className="my-auto w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 text-slate-900 shadow-2xl dark:border-neutral-800 dark:bg-neutral-900 dark:text-white">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#ECFCCB] text-[#01411C] dark:bg-[#A7F432]/20 dark:text-[#A7F432]">
            <Mail className="h-6 w-6" />
          </div>
          <div className="min-w-0">
            <h2
              id="gmail-gate-title"
              className="font-display text-lg font-extrabold leading-tight"
            >
              {confirmedGmail ? 'Verify Gmail OTP' : 'Gmail Required to Continue'}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-neutral-400">
              {userName ? `Welcome back, ${userName}` : 'Existing customer account'}
            </p>
          </div>
        </div>

        {confirmedGmail ? (
          <div className="mt-4">
            <CustomerOtpVerificationStep
              fullName={userName || 'Existing Customer'}
              gmail={confirmedGmail}
              purpose="customer_gmail_gate"
              stepLabel="Step 2 of 2 · Gmail OTP"
              backButtonLabel="Change Gmail"
              onBackToForm={() => {
                if (!saving) setConfirmedGmail(null);
              }}
              onVerified={() => {
                void handleOtpVerified();
              }}
            />
          </div>
        ) : (
          <>
            <p className="mt-4 text-xs leading-relaxed text-slate-600 dark:text-neutral-300">
              Customer policy ke mutabiq aapke account par valid{' '}
              <strong className="font-bold text-slate-900 dark:text-white">@gmail.com</strong>{' '}
              address aur free{' '}
              <strong className="font-bold text-slate-900 dark:text-white">
                Gmail OTP verification
              </strong>{' '}
              lazmi hai. 6-digit OTP sirf aapke Gmail inbox par bheja jayega.
            </p>

            {currentEmail && !isValidGmail(currentEmail) && (
              <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-medium text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
                Current email on account (<strong>{currentEmail}</strong>) is not a Gmail address.
              </div>
            )}

            <form onSubmit={handleSubmitGmail} className="mt-4 space-y-3" noValidate>
              <div>
                <label
                  htmlFor="gmail-gate-input"
                  className="block text-[11px] font-bold text-slate-600 dark:text-neutral-300"
                >
                  Gmail Address *
                </label>
                <div className="mt-1 flex items-center gap-2 rounded-xl border border-slate-300 bg-slate-50 px-3 focus-within:border-slate-900 focus-within:bg-white dark:border-neutral-700 dark:bg-neutral-800 dark:focus-within:border-[#A7F432]">
                  <Mail className="h-4 w-4 shrink-0 text-slate-400" />
                  <input
                    id="gmail-gate-input"
                    type="email"
                    autoComplete="email"
                    value={gmail}
                    onChange={(e) => {
                      setGmail(e.target.value);
                      if (error) setError(null);
                    }}
                    placeholder="yourname@gmail.com"
                    className="h-11 w-full bg-transparent text-sm font-semibold text-slate-900 outline-none dark:text-white"
                    autoFocus
                  />
                </div>
                {error && (
                  <p
                    role="alert"
                    className="mt-1.5 flex items-start gap-1.5 text-xs font-semibold text-red-600 dark:text-red-400"
                  >
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>{error}</span>
                  </p>
                )}
              </div>

              <button
                type="submit"
                disabled={saving}
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-[#A7F432] px-4 font-display text-sm font-extrabold text-slate-950 shadow-sm transition-colors hover:bg-[#95E31F] disabled:opacity-60 cursor-pointer"
              >
                <ShieldCheck className="h-4 w-4" />
                <span>{saving ? 'Saving Gmail…' : 'Continue to Gmail OTP'}</span>
              </button>
            </form>
          </>
        )}

        <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 dark:border-neutral-800">
          <span className="text-[10px] text-slate-400">
            No CNIC or photo required for existing accounts.
          </span>
          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex items-center gap-1 text-xs font-bold text-slate-500 hover:text-red-600 cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign out
          </button>
        </div>
      </div>
    </div>
  );
}
