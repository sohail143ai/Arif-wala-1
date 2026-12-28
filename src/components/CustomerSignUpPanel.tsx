import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Mail,
  Phone,
  ShieldCheck,
  Star,
  User,
} from 'lucide-react';
import { CustomerProfile } from '../types/ride';
import {
  CustomerSignupValidationErrors,
  formatCnicInput,
  hasValidationErrors,
  normalizePakistanMobile,
  validateCustomerSignupForm,
} from '../utils/customerPolicy';
import {
  uploadCustomerCnicImageStub,
  uploadCustomerLivePhotoStub,
} from '../lib/otpProvider';
import { syncAdminVerificationSubmission } from '../lib/firestoreService';
import { CustomerLivePhotoCapture } from './CustomerLivePhotoCapture';
import { CustomerCnicImagesCapture } from './CustomerCnicImagesCapture';
import { CustomerOtpVerificationStep } from './CustomerOtpVerificationStep';

interface CustomerSignUpPanelProps {
  profile: CustomerProfile;
  onUpdateProfile: (next: CustomerProfile) => void;
  onBack: () => void;
  onNotify: (msg: string) => void;
}

export function CustomerSignUpPanel({
  profile,
  onUpdateProfile,
  onBack,
  onNotify,
}: CustomerSignUpPanelProps) {
  const [draft, setDraft] = useState<CustomerProfile>(profile);
  const [fieldErrors, setFieldErrors] = useState<CustomerSignupValidationErrors>({});
  const [otpStepOpen, setOtpStepOpen] = useState(false);

  useEffect(() => {
    setDraft(profile);
  }, [profile]);

  const handleSubmitSignUp = () => {
    const errors = validateCustomerSignupForm({
      fullName: draft.fullName,
      phone: draft.phone,
      cnicNumber: draft.cnicNumber,
      email: draft.email,
      livePhotoDataUrl: draft.photoDataUrl,
      requireLivePhoto: true,
      cnicFrontDataUrl: draft.cnicFrontDataUrl,
      cnicBackDataUrl: draft.cnicBackDataUrl,
      requireCnicImages: true,
    });
    setFieldErrors(errors);

    if (hasValidationErrors(errors)) {
      onNotify(
        'Please complete all required fields, live photo, and both CNIC Card Front and Back photos.'
      );
      return;
    }

    // Valid signup form + live photo + CNIC Front & Back -> proceed to free Gmail-only OTP step
    setOtpStepOpen(true);
  };

  const handleOtpVerifiedSubmit = async () => {
    const [liveRes, frontRes, backRes] = await Promise.all([
      draft.photoDataUrl
        ? uploadCustomerLivePhotoStub(draft.photoDataUrl)
        : Promise.resolve({ uploaded: false, url: null, note: '' }),
      draft.cnicFrontDataUrl
        ? uploadCustomerCnicImageStub('front', draft.cnicFrontDataUrl)
        : Promise.resolve({ uploaded: false, url: null, note: '' }),
      draft.cnicBackDataUrl
        ? uploadCustomerCnicImageStub('back', draft.cnicBackDataUrl)
        : Promise.resolve({ uploaded: false, url: null, note: '' }),
    ]);

    const next: CustomerProfile = {
      ...draft,
      fullName: draft.fullName.trim(),
      phone: normalizePakistanMobile(draft.phone),
      email: draft.email.trim().toLowerCase(),
      cnicNumber: draft.cnicNumber.trim(),
      status: 'pending_approval',
      otpCode: undefined,
      otpExpiresAt: undefined,
      adminApprovedAt: undefined,
      verifiedAt: undefined,
    };
    setDraft(next);
    onUpdateProfile(next);
    void syncAdminVerificationSubmission({
      cnicNumber: next.cnicNumber,
      hasLivePhoto: Boolean(next.photoDataUrl || liveRes.url),
      hasCnicFront: Boolean(next.cnicFrontDataUrl || frontRes.url),
      hasCnicBack: Boolean(next.cnicBackDataUrl || backRes.url),
      cnicFrontImage: frontRes.url,
      cnicBackImage: backRes.url,
    }).catch(() => {});
    setOtpStepOpen(false);
    onNotify('OTP verified & details submitted! Admin verification pending.');
  };

  const handleResetToEdit = () => {
    const next: CustomerProfile = {
      ...profile,
      status: 'unregistered',
      otpCode: undefined,
      otpExpiresAt: undefined,
    };
    setOtpStepOpen(false);
    setFieldErrors({});
    setDraft(next);
    onUpdateProfile(next);
  };

  return (
    <div className="space-y-4">
      {/* Top Back Arrow Bar */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-[38px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-900 shadow-sm transition-colors hover:bg-slate-900 hover:text-[#A7F432] cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" strokeWidth={2.5} />
          Back to Rides
        </button>
        <span className="text-[11px] font-semibold text-slate-500">
          Customer Account
        </span>
      </div>

      {/* Verified Account View */}
      {profile.status === 'verified' ? (
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <div className="flex items-center gap-3.5">
              <div className="h-16 w-16 shrink-0 overflow-hidden rounded-2xl border-2 border-emerald-600 bg-slate-100">
                {profile.photoDataUrl ? (
                  <img
                    src={profile.photoDataUrl}
                    alt={profile.fullName}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-slate-400">
                    <User className="h-7 w-7" />
                  </div>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <h2 className="truncate font-display text-lg font-extrabold text-slate-900">
                    {profile.fullName}
                  </h2>
                  <ShieldCheck className="h-5 w-5 shrink-0 text-emerald-600" />
                </div>
                <p className="mt-0.5 truncate text-xs font-medium text-slate-600">
                  {profile.phone}
                </p>
                <div className="mt-1 flex items-center gap-1.5 text-xs">
                  <span className="inline-flex items-center gap-1 font-bold text-slate-900 bg-amber-50 px-2 py-0.5 rounded-lg border border-amber-200">
                    <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                    {profile.rating ?? 4.98} · 5-Star Passenger
                  </span>
                </div>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2 border-t border-slate-100 pt-3">
              {profile.cnicFrontDataUrl && (
                <div className="overflow-hidden rounded-xl border border-slate-200">
                  <img
                    src={profile.cnicFrontDataUrl}
                    alt="CNIC Front"
                    className="h-20 w-full object-cover"
                  />
                </div>
              )}
              {profile.cnicBackDataUrl && (
                <div className="overflow-hidden rounded-xl border border-slate-200">
                  <img
                    src={profile.cnicBackDataUrl}
                    alt="CNIC Back"
                    className="h-20 w-full object-cover"
                  />
                </div>
              )}
            </div>

            <div className="mt-3 rounded-xl bg-[#ECFCCB] px-3 py-2 text-xs font-semibold text-emerald-900">
              Admin Approved &amp; Verified · Ready to book rides across Suba Punjab
            </div>

            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={onBack}
                className="min-h-[44px] flex-1 rounded-xl bg-[#A7F432] px-4 text-xs font-extrabold text-slate-900 hover:bg-[#95E31F] cursor-pointer"
              >
                Book a Ride
              </button>
              <button
                type="button"
                onClick={handleResetToEdit}
                className="min-h-[44px] rounded-xl border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Edit Profile
              </button>
            </div>
          </div>
        </div>
      ) : profile.status === 'pending_approval' || profile.status === 'otp_sent' ? (
        /* Admin Approval Pending View (No OTP Form) */
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-4">
            <div>
              <h2 className="font-display text-base font-extrabold text-slate-900">
                Waiting for Admin Approval
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Admin aapki tasveer aur Shanakhti Card verify karke account approve karega.
              </p>
            </div>

            {/* Submitted summary */}
            <div className="flex items-center gap-3 rounded-xl border border-slate-100 bg-slate-50 p-2.5">
              {profile.photoDataUrl && (
                <img
                  src={profile.photoDataUrl}
                  alt={profile.fullName}
                  className="h-11 w-11 shrink-0 rounded-xl object-cover border border-slate-200"
                />
              )}
              <div className="min-w-0 flex-1 text-xs">
                <div className="truncate font-bold text-slate-900">{profile.fullName}</div>
                <div className="truncate text-[11px] text-slate-500">
                  {profile.phone}
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 space-y-2.5">
              <div className="text-[11px] font-semibold text-amber-950">
                Admin Verification Pending
              </div>
              <p className="text-[11px] text-amber-900">
                Aapki tasveer aur Shanakhti Card verification ke liye submit ho chuke hain. Approve hote hi aapka account verified ho jayega.
              </p>
            </div>

            <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
              <button
                type="button"
                onClick={onBack}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#A7F432] px-4 text-xs font-extrabold text-slate-900 hover:bg-[#95E31F] cursor-pointer"
              >
                Back to Rides
              </button>
              <button
                type="button"
                onClick={handleResetToEdit}
                className="text-xs font-semibold text-slate-500 hover:text-slate-900 underline-offset-4 hover:underline cursor-pointer"
              >
                Edit details
              </button>
            </div>
          </div>
        </div>
      ) : otpStepOpen ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <CustomerOtpVerificationStep
            phone={draft.phone}
            fullName={draft.fullName.trim()}
            gmail={draft.email.trim().toLowerCase()}
            cnicNumber={draft.cnicNumber.trim()}
            photoPreviewUrl={draft.photoDataUrl}
            onBackToForm={() => setOtpStepOpen(false)}
            onVerified={() => {
              void handleOtpVerifiedSubmit();
            }}
          />
        </div>
      ) : (
        /* Customer Sign Up Form */
        <div className="space-y-4">
          <div className="px-0.5">
            <p className="text-[11px] font-bold tracking-wide text-emerald-700">
              Welcome to Arifwala
            </p>
            <h2 className="mt-0.5 font-display text-lg font-extrabold text-slate-900">
              Customer Sign Up
            </h2>
          </div>

          {/* Mandatory Basic Info Fields */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
            <div>
              <label htmlFor="cust-name" className="block text-[11px] font-medium text-slate-500">
                Full Name *
              </label>
              <div className="mt-1 flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 focus-within:border-slate-900 focus-within:bg-white">
                <User className="h-4 w-4 shrink-0 text-slate-400" />
                <input
                  id="cust-name"
                  type="text"
                  value={draft.fullName}
                  onChange={(e) => {
                    setDraft((p) => ({ ...p, fullName: e.target.value }));
                    if (fieldErrors.fullName) {
                      setFieldErrors((p) => ({ ...p, fullName: undefined }));
                    }
                  }}
                  placeholder="e.g. Muhammad Usman"
                  className="h-10 w-full bg-transparent text-xs font-semibold text-slate-900 outline-none"
                />
              </div>
              {fieldErrors.fullName && (
                <p role="alert" className="mt-1 text-[11px] font-semibold text-red-600">
                  {fieldErrors.fullName}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="cust-phone" className="block text-[11px] font-medium text-slate-500">
                Mobile Number (Pakistan) *
              </label>
              <div className="mt-1 flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 focus-within:border-slate-900 focus-within:bg-white">
                <Phone className="h-4 w-4 shrink-0 text-slate-400" />
                <input
                  id="cust-phone"
                  type="tel"
                  value={draft.phone}
                  onChange={(e) => {
                    setDraft((p) => ({ ...p, phone: e.target.value }));
                    if (fieldErrors.phone) {
                      setFieldErrors((p) => ({ ...p, phone: undefined }));
                    }
                  }}
                  placeholder="03001234567 or +923001234567"
                  className="h-10 w-full bg-transparent text-xs font-semibold text-slate-900 outline-none"
                />
              </div>
              {fieldErrors.phone && (
                <p role="alert" className="mt-1 text-[11px] font-semibold text-red-600">
                  {fieldErrors.phone}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="cust-email" className="block text-[11px] font-medium text-slate-500">
                Gmail Address (@gmail.com) *
              </label>
              <div className="mt-1 flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 focus-within:border-slate-900 focus-within:bg-white">
                <Mail className="h-4 w-4 shrink-0 text-slate-400" />
                <input
                  id="cust-email"
                  type="email"
                  value={draft.email}
                  onChange={(e) => {
                    setDraft((p) => ({ ...p, email: e.target.value }));
                    if (fieldErrors.email) {
                      setFieldErrors((p) => ({ ...p, email: undefined }));
                    }
                  }}
                  placeholder="yourname@gmail.com"
                  className="h-10 w-full bg-transparent text-xs font-semibold text-slate-900 outline-none"
                />
              </div>
              {fieldErrors.email && (
                <p role="alert" className="mt-1 text-[11px] font-semibold text-red-600">
                  {fieldErrors.email}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="cust-cnic" className="block text-[11px] font-medium text-slate-500">
                CNIC Card Number (13 digits) *
              </label>
              <input
                id="cust-cnic"
                type="text"
                inputMode="numeric"
                maxLength={15}
                value={draft.cnicNumber}
                onChange={(e) => {
                  const formatted = formatCnicInput(e.target.value);
                  setDraft((p) => ({ ...p, cnicNumber: formatted }));
                  if (fieldErrors.cnicNumber) {
                    setFieldErrors((p) => ({ ...p, cnicNumber: undefined }));
                  }
                }}
                placeholder="#####-#######-#"
                className="mt-1 h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 font-mono text-xs font-semibold text-slate-900 outline-none focus:border-slate-900 focus:bg-white"
              />
              {fieldErrors.cnicNumber && (
                <p role="alert" className="mt-1 text-[11px] font-semibold text-red-600">
                  {fieldErrors.cnicNumber}
                </p>
              )}
            </div>
          </div>

          {/* Mandatory Live Customer Photo (Camera Only — no gallery upload) */}
          <div className="rounded-2xl border border-slate-200 bg-white p-3">
            <CustomerLivePhotoCapture
              photoDataUrl={draft.photoDataUrl}
              onPhotoChange={(dataUrl) => {
                const next: CustomerProfile = { ...draft, photoDataUrl: dataUrl };
                setDraft(next);
                onUpdateProfile(next);
                if (dataUrl && fieldErrors.livePhoto) {
                  setFieldErrors((p) => ({ ...p, livePhoto: undefined }));
                }
                if (dataUrl) {
                  onNotify('Live customer photo captured');
                }
              }}
              error={fieldErrors.livePhoto}
            />
          </div>

          {/* Mandatory Shanakhti Card (CNIC Card Front & Back — Admin Review Only) */}
          <CustomerCnicImagesCapture
            frontDataUrl={draft.cnicFrontDataUrl}
            backDataUrl={draft.cnicBackDataUrl}
            onFrontChange={(dataUrl) => {
              const next: CustomerProfile = { ...draft, cnicFrontDataUrl: dataUrl };
              setDraft(next);
              onUpdateProfile(next);
              if (dataUrl && fieldErrors.cnicFront) {
                setFieldErrors((p) => ({ ...p, cnicFront: undefined }));
              }
            }}
            onBackChange={(dataUrl) => {
              const next: CustomerProfile = { ...draft, cnicBackDataUrl: dataUrl };
              setDraft(next);
              onUpdateProfile(next);
              if (dataUrl && fieldErrors.cnicBack) {
                setFieldErrors((p) => ({ ...p, cnicBack: undefined }));
              }
            }}
            frontError={fieldErrors.cnicFront}
            backError={fieldErrors.cnicBack}
            onNotify={onNotify}
          />

          <button
            type="button"
            onClick={handleSubmitSignUp}
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-[#A7F432] px-4 font-display text-sm font-extrabold text-slate-900 shadow-sm transition-colors hover:bg-[#95E31F] cursor-pointer"
          >
            <ShieldCheck className="h-4 w-4" />
            Continue to Gmail OTP
          </button>
        </div>
      )}
    </div>
  );
}
