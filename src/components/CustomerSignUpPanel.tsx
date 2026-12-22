import { ChangeEvent, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Camera,
  CheckCircle2,
  Clock3,
  KeyRound,
  Mail,
  Phone,
  RefreshCw,
  ShieldCheck,
  Star,
  Trash2,
  Upload,
  User,
  X,
} from 'lucide-react';
import { CustomerProfile } from '../types/ride';
import { captureVideoFrame, compressImageFile } from '../utils/imageCompress';

const OTP_DURATION_MS = 3 * 60 * 1000; // 3 minutes countdown

interface CustomerSignUpPanelProps {
  profile: CustomerProfile;
  onUpdateProfile: (next: CustomerProfile) => void;
  onBack: () => void;
  onNotify: (msg: string) => void;
}

function generateFourDigitOtp(): string {
  return String(Math.floor(1000 + Math.random() * 9000));
}

function formatCountdown(msLeft: number): string {
  const totalSec = Math.max(0, Math.ceil(msLeft / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function CustomerSignUpPanel({
  profile,
  onUpdateProfile,
  onBack,
  onNotify,
}: CustomerSignUpPanelProps) {
  const [draft, setDraft] = useState<CustomerProfile>(profile);
  const [uploadingSlot, setUploadingSlot] = useState<'photo' | 'front' | 'back' | null>(null);
  const [otpInput, setOtpInput] = useState('');
  const [otpError, setOtpError] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Live front-camera selfie state
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    setDraft(profile);
  }, [profile]);

  // Live 1-second tick for the 3-minute countdown timer
  useEffect(() => {
    if (
      (profile.status !== 'pending_approval' && profile.status !== 'otp_sent') ||
      !profile.otpExpiresAt
    ) {
      return;
    }
    const interval = window.setInterval(() => {
      setNowMs(Date.now());
    }, 500);
    return () => window.clearInterval(interval);
  }, [profile.status, profile.otpExpiresAt]);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setCameraOpen(false);
  };

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }
    };
  }, []);

  const handleOpenCamera = async () => {
    setCameraError(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError('Camera unavailable in this browser — use Upload Photo below.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraOpen(true);
      window.setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      }, 60);
    } catch {
      setCameraError('Camera permission blocked — please allow camera or upload a selfie.');
    }
  };

  const handleCaptureSelfie = () => {
    if (!videoRef.current) return;
    const dataUrl = captureVideoFrame(videoRef.current, 480, 0.78);
    if (!dataUrl) {
      onNotify('Could not capture photo — try again');
      return;
    }
    const next: CustomerProfile = { ...draft, photoDataUrl: dataUrl };
    setDraft(next);
    onUpdateProfile(next);
    stopCamera();
    onNotify('Customer photo captured');
  };

  const handleUpload = async (
    slot: 'photo' | 'front' | 'back',
    e: ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      onNotify('Please select a valid image file');
      return;
    }
    setUploadingSlot(slot);
    try {
      const compressed = await compressImageFile(file, 640, 0.7);
      const next: CustomerProfile =
        slot === 'photo'
          ? { ...draft, photoDataUrl: compressed }
          : slot === 'front'
          ? { ...draft, cnicFrontDataUrl: compressed }
          : { ...draft, cnicBackDataUrl: compressed };
      setDraft(next);
      onUpdateProfile(next);
      onNotify('Photo saved');
    } catch {
      onNotify('Could not process photo — try a smaller image');
    } finally {
      setUploadingSlot(null);
    }
  };

  const hasInfo = Boolean(
    draft.fullName.trim() && draft.phone.trim() && draft.email.trim().includes('@')
  );
  const hasPhoto = Boolean(draft.photoDataUrl);
  const hasCnicFront = Boolean(draft.cnicFrontDataUrl);
  const hasCnicBack = Boolean(draft.cnicBackDataUrl);

  const checklist = [
    { id: 'info', label: 'Name, Phone Number & Email', done: hasInfo },
    { id: 'photo', label: 'Customer Photo (Tasveer)', done: hasPhoto },
    { id: 'front', label: 'Shanakhti Card Front (CNIC)', done: hasCnicFront },
    { id: 'back', label: 'Shanakhti Card Back (CNIC)', done: hasCnicBack },
  ];
  const readyCount = checklist.filter((c) => c.done).length;

  const handleSubmitSignUp = () => {
    if (!hasInfo) {
      onNotify('Please enter valid Name, Mobile Number, and Email');
      return;
    }
    if (!hasPhoto || !hasCnicFront || !hasCnicBack) {
      onNotify('Customer Photo and Shanakhti Card (Front & Back) are mandatory');
      return;
    }

    const now = Date.now();
    const next: CustomerProfile = {
      ...draft,
      fullName: draft.fullName.trim(),
      phone: draft.phone.trim(),
      email: draft.email.trim(),
      cnicNumber: draft.cnicNumber.trim(),
      status: 'pending_approval',
      otpCode: generateFourDigitOtp(),
      otpExpiresAt: now + OTP_DURATION_MS,
      adminApprovedAt: undefined,
      verifiedAt: undefined,
    };
    setNowMs(now);
    setOtpInput('');
    setOtpError(null);
    setDraft(next);
    onUpdateProfile(next);
    onNotify('Request submitted! Waiting for Admin approval (3:00 timer started)');
  };

  const handleAdminApprove = () => {
    const now = Date.now();
    const code = profile.otpCode || generateFourDigitOtp();
    const next: CustomerProfile = {
      ...profile,
      status: 'otp_sent',
      otpCode: code,
      adminApprovedAt: now,
      otpExpiresAt: now + OTP_DURATION_MS,
    };
    setNowMs(now);
    setOtpError(null);
    setDraft(next);
    onUpdateProfile(next);
    onNotify(`Admin approved! OTP ${code} sent — enter within 3:00`);
  };

  const handleResendOtp = () => {
    const now = Date.now();
    const code = generateFourDigitOtp();
    const next: CustomerProfile = {
      ...profile,
      status: profile.status === 'pending_approval' ? 'pending_approval' : 'otp_sent',
      otpCode: code,
      otpExpiresAt: now + OTP_DURATION_MS,
    };
    setNowMs(now);
    setOtpInput('');
    setOtpError(null);
    setDraft(next);
    onUpdateProfile(next);
    onNotify('3-minute countdown restarted with a fresh OTP');
  };

  const handleVerifyOtp = () => {
    const msLeft = (profile.otpExpiresAt ?? 0) - Date.now();
    if (msLeft <= 0) {
      setOtpError('OTP expired after 3 minutes — please tap Resend OTP.');
      return;
    }
    if (otpInput.trim() !== (profile.otpCode ?? '')) {
      setOtpError('Incorrect OTP code — please check the 4-digit code sent after Admin approval.');
      return;
    }
    const next: CustomerProfile = {
      ...profile,
      status: 'verified',
      verifiedAt: Date.now(),
    };
    setOtpError(null);
    setDraft(next);
    onUpdateProfile(next);
    onNotify('Customer account verified successfully!');
  };

  const handleResetToEdit = () => {
    const next: CustomerProfile = {
      ...profile,
      status: 'unregistered',
      otpCode: undefined,
      otpExpiresAt: undefined,
    };
    setOtpInput('');
    setOtpError(null);
    setDraft(next);
    onUpdateProfile(next);
  };

  const msLeft = Math.max(0, (profile.otpExpiresAt ?? 0) - nowMs);
  const progressPct = Math.min(100, Math.max(0, (msLeft / OTP_DURATION_MS) * 100));
  const isExpired =
    (profile.status === 'pending_approval' || profile.status === 'otp_sent') && msLeft <= 0;

  return (
    <div className="space-y-4">
      {/* Top Back Arrow Bar */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => {
            stopCamera();
            onBack();
          }}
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
                <p className="truncate text-xs text-slate-500">{profile.email}</p>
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
              Admin Approved &amp; OTP Verified · Ready to book rides in Arifwala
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
        /* Admin Approval & 3-Minute Countdown OTP Verification View */
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-extrabold text-slate-900">
                  {profile.status === 'pending_approval'
                    ? 'Waiting for Admin Approval'
                    : 'Enter Your 4-Digit OTP'}
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  {profile.status === 'pending_approval'
                    ? 'Admin will verify your photo & Shanakhti Card, then send your OTP.'
                    : `OTP sent to ${profile.phone} & ${profile.email}`}
                </p>
              </div>
              <span
                className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 font-mono text-sm font-bold tabular-nums whitespace-nowrap shrink-0 ${
                  isExpired
                    ? 'bg-red-50 text-red-700'
                    : 'bg-slate-900 text-[#A7F432]'
                }`}
              >
                <Clock3 className="h-3.5 w-3.5" />
                {formatCountdown(msLeft)}
              </span>
            </div>

            {/* Countdown progress bar */}
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className={`h-full transition-all duration-500 ${
                  isExpired ? 'bg-red-500' : 'bg-[#A7F432]'
                }`}
                style={{ width: `${progressPct}%` }}
              />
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
                  {profile.phone} · {profile.email}
                </div>
              </div>
            </div>

            {/* Admin Review Action (lets user approve in preview since there is no live admin backend) */}
            {profile.status === 'pending_approval' && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 space-y-2.5">
                <div className="text-[11px] font-semibold text-amber-950">
                  Admin Approval Panel (Demo Review)
                </div>
                <p className="text-[11px] text-amber-900">
                  Tap approve below to verify the Shanakhti Card &amp; Photo and release the OTP before the 3:00 timer finishes.
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={handleAdminApprove}
                    className="min-h-[40px] flex-1 rounded-xl bg-slate-900 px-3 text-xs font-bold text-[#A7F432] hover:bg-slate-800 cursor-pointer"
                  >
                    Approve &amp; Send OTP
                  </button>
                  <button
                    type="button"
                    onClick={handleResetToEdit}
                    className="min-h-[40px] rounded-xl border border-amber-300 bg-white px-3 text-xs font-semibold text-amber-900 hover:bg-amber-100 cursor-pointer"
                  >
                    Edit Info
                  </button>
                </div>
              </div>
            )}

            {/* OTP Arrived Banner & Input */}
            {profile.status === 'otp_sent' && (
              <div className="space-y-3">
                <div className="rounded-xl border border-emerald-200 bg-[#ECFCCB] px-3 py-2.5 text-xs text-emerald-950">
                  <div className="font-semibold">Admin Approved! Your OTP code is:</div>
                  <div className="mt-1 font-mono text-2xl font-extrabold tracking-[0.35em] text-slate-900">
                    {profile.otpCode}
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="cust-otp-input"
                    className="block text-[11px] font-medium text-slate-600"
                  >
                    Enter 4-Digit OTP Code
                  </label>
                  <div className="mt-1 flex gap-2">
                    <div className="flex flex-1 items-center gap-2 rounded-xl border-2 border-slate-900 bg-white px-3">
                      <KeyRound className="h-4 w-4 text-slate-400" />
                      <input
                        id="cust-otp-input"
                        type="text"
                        inputMode="numeric"
                        maxLength={4}
                        value={otpInput}
                        onChange={(e) => {
                          setOtpInput(e.target.value.replace(/\D/g, '').slice(0, 4));
                          setOtpError(null);
                        }}
                        placeholder="0000"
                        className="h-11 w-full bg-transparent font-mono text-xl font-bold tracking-[0.3em] text-slate-900 outline-none"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={handleVerifyOtp}
                      disabled={isExpired || otpInput.length < 4}
                      className="min-h-[48px] rounded-xl bg-[#A7F432] px-5 text-xs font-extrabold text-slate-900 hover:bg-[#95E31F] disabled:opacity-50 cursor-pointer"
                    >
                      Verify OTP
                    </button>
                  </div>
                </div>

                {otpError && (
                  <p className="rounded-xl bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                    {otpError}
                  </p>
                )}
              </div>
            )}

            {/* Resend / Cancel Actions */}
            <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
              <button
                type="button"
                onClick={handleResendOtp}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-bold text-slate-800 hover:bg-slate-100 cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                {isExpired ? 'Resend OTP (3:00)' : 'Restart Timer (3:00)'}
              </button>
              <button
                type="button"
                onClick={handleResetToEdit}
                className="text-xs font-semibold text-slate-500 hover:text-slate-900 underline-offset-4 hover:underline cursor-pointer"
              >
                Change details
              </button>
            </div>
          </div>
        </div>
      ) : (
        /* Customer Sign Up Form */
        <div className="space-y-4">
          {/* Legal & Security Warning Notice */}
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-900">
            <strong>⚠️ Qanooni Cheतावनी:</strong> Fake registrations ya jhuthi bookings par sakht qanooni karvayi ho sakti hai.
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="font-display text-lg font-extrabold text-slate-900">
                  Customer Sign Up
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Name, phone, email, customer photo, and Shanakhti Card (CNIC) are required.
                  Admin approves and sends a 3-minute OTP.
                </p>
              </div>
              <span className="rounded-lg bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-800 whitespace-nowrap shrink-0">
                {readyCount}/4 Ready
              </span>
            </div>

            <div className="mt-3 space-y-1.5 border-t border-slate-100 pt-3">
              {checklist.map((item) => (
                <div key={item.id} className="flex items-center gap-2 text-xs">
                  <CheckCircle2
                    className={`h-4 w-4 shrink-0 ${
                      item.done ? 'text-emerald-600' : 'text-slate-300'
                    }`}
                  />
                  <span className={item.done ? 'font-semibold text-slate-900' : 'text-slate-500'}>
                    {item.label}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Basic Info Fields */}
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
                  onChange={(e) => setDraft((p) => ({ ...p, fullName: e.target.value }))}
                  placeholder="e.g. Muhammad Usman"
                  className="h-10 w-full bg-transparent text-xs font-semibold text-slate-900 outline-none"
                />
              </div>
            </div>

            <div>
              <label htmlFor="cust-phone" className="block text-[11px] font-medium text-slate-500">
                Mobile Number *
              </label>
              <div className="mt-1 flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 focus-within:border-slate-900 focus-within:bg-white">
                <Phone className="h-4 w-4 shrink-0 text-slate-400" />
                <input
                  id="cust-phone"
                  type="tel"
                  value={draft.phone}
                  onChange={(e) => setDraft((p) => ({ ...p, phone: e.target.value }))}
                  placeholder="+92 300 1234567"
                  className="h-10 w-full bg-transparent text-xs font-semibold text-slate-900 outline-none"
                />
              </div>
            </div>

            <div>
              <label htmlFor="cust-email" className="block text-[11px] font-medium text-slate-500">
                Email Address *
              </label>
              <div className="mt-1 flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 focus-within:border-slate-900 focus-within:bg-white">
                <Mail className="h-4 w-4 shrink-0 text-slate-400" />
                <input
                  id="cust-email"
                  type="email"
                  value={draft.email}
                  onChange={(e) => setDraft((p) => ({ ...p, email: e.target.value }))}
                  placeholder="you@example.com"
                  className="h-10 w-full bg-transparent text-xs font-semibold text-slate-900 outline-none"
                />
              </div>
            </div>

            <div>
              <label htmlFor="cust-cnic" className="block text-[11px] font-medium text-slate-500">
                CNIC Number (Optional)
              </label>
              <input
                id="cust-cnic"
                type="text"
                value={draft.cnicNumber}
                onChange={(e) => setDraft((p) => ({ ...p, cnicNumber: e.target.value }))}
                placeholder="36401-1234567-1"
                className="mt-1 h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 font-mono text-xs font-semibold text-slate-900 outline-none focus:border-slate-900 focus:bg-white"
              />
            </div>
          </div>

          {/* Mandatory Customer Photo (Tasveer) */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-display text-sm font-bold text-slate-900">
                  Customer Photo (Tasveer) *
                </h3>
                <p className="text-[11px] text-slate-500">
                  Clear face photo via live camera or gallery upload.
                </p>
              </div>
              {hasPhoto && <CheckCircle2 className="h-4 w-4 text-emerald-600" />}
            </div>

            {cameraOpen ? (
              <div className="space-y-2.5">
                <div className="relative overflow-hidden rounded-xl border border-slate-900 bg-slate-950">
                  <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    className="h-48 w-full -scale-x-100 object-cover"
                  />
                  <button
                    type="button"
                    onClick={stopCamera}
                    aria-label="Close camera"
                    className="absolute top-2 right-2 flex h-8 w-8 items-center justify-center rounded-full bg-slate-900/80 text-white cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <button
                  type="button"
                  onClick={handleCaptureSelfie}
                  className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl bg-[#A7F432] text-xs font-extrabold text-slate-900 hover:bg-[#95E31F] cursor-pointer"
                >
                  <Camera className="h-4 w-4" />
                  Capture Photo
                </button>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-3">
                <div className="h-18 w-18 shrink-0 overflow-hidden rounded-2xl border-2 border-slate-900 bg-slate-100">
                  {draft.photoDataUrl ? (
                    <img
                      src={draft.photoDataUrl}
                      alt="Customer photo preview"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-slate-400">
                      <Camera className="h-6 w-6" />
                    </div>
                  )}
                </div>
                <div className="flex flex-1 flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleOpenCamera}
                    className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-3 text-xs font-bold text-[#A7F432] hover:bg-slate-800 whitespace-nowrap cursor-pointer"
                  >
                    <Camera className="h-3.5 w-3.5" />
                    Live Camera
                  </button>
                  <label className="inline-flex min-h-[40px] flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-800 hover:bg-slate-100 whitespace-nowrap">
                    <Upload className="h-3.5 w-3.5" />
                    {uploadingSlot === 'photo' ? 'Saving…' : 'Upload Photo'}
                    <input
                      type="file"
                      accept="image/*"
                      capture="user"
                      onChange={(e) => handleUpload('photo', e)}
                      className="sr-only"
                    />
                  </label>
                </div>
              </div>
            )}

            {cameraError && (
              <p className="rounded-xl bg-amber-50 px-3 py-2 text-[11px] font-medium text-amber-900">
                {cameraError}
              </p>
            )}
          </div>

          {/* Mandatory Shanakhti Card (CNIC Front & Back) */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-bold text-slate-900">
                Shanakhti Card (CNIC Lazmi) *
              </h3>
              {hasCnicFront && hasCnicBack && (
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              )}
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {(
                [
                  { slot: 'front' as const, label: 'CNIC Front', url: draft.cnicFrontDataUrl },
                  { slot: 'back' as const, label: 'CNIC Back', url: draft.cnicBackDataUrl },
                ]
              ).map(({ slot, label, url }) => (
                <div
                  key={slot}
                  className="flex flex-col rounded-xl border border-slate-200 bg-slate-50 p-2.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-slate-800">{label}</span>
                    {url && (
                      <button
                        type="button"
                        onClick={() => {
                          const next =
                            slot === 'front'
                              ? { ...draft, cnicFrontDataUrl: undefined }
                              : { ...draft, cnicBackDataUrl: undefined };
                          setDraft(next);
                          onUpdateProfile(next);
                        }}
                        aria-label={`Remove ${label}`}
                        className="rounded p-0.5 text-slate-400 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                  {url ? (
                    <img
                      src={url}
                      alt={label}
                      className="mt-2 h-22 w-full rounded-lg border border-slate-200 bg-white object-cover"
                    />
                  ) : (
                    <div className="mt-2 flex h-22 flex-col items-center justify-center rounded-lg border border-dashed border-slate-300 bg-white text-center">
                      <Upload className="h-4 w-4 text-slate-400" />
                      <span className="mt-1 text-[10px] text-slate-500">Required</span>
                    </div>
                  )}
                  <label className="mt-2 flex min-h-[34px] cursor-pointer items-center justify-center gap-1 rounded-lg border border-slate-200 bg-white px-2 text-[11px] font-semibold text-slate-800 hover:bg-slate-900 hover:text-[#A7F432]">
                    <Camera className="h-3 w-3" />
                    {uploadingSlot === slot ? 'Saving…' : url ? 'Replace' : 'Upload'}
                    <input
                      type="file"
                      accept="image/*"
                      capture="environment"
                      onChange={(e) => handleUpload(slot, e)}
                      className="sr-only"
                    />
                  </label>
                </div>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={handleSubmitSignUp}
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-[#A7F432] px-4 font-display text-sm font-extrabold text-slate-900 shadow-sm transition-colors hover:bg-[#95E31F] cursor-pointer"
          >
            <ShieldCheck className="h-4 w-4" />
            Submit for Admin Approval &amp; 3:00 OTP
          </button>
        </div>
      )}
    </div>
  );
}
