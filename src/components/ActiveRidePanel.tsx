import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  MessageSquare,
  Phone,
  Send,
  ShieldAlert,
  Star,
  UserRound,
  X,
} from 'lucide-react';
import { ActiveRide, ActiveTripStep } from '../types/ride';
import { formatINR } from '../utils/fare';
import { formatDriverPaymentLabel } from './DriverPaymentsPanel';
import { FareBreakdownDetails } from './FareBreakdownDetails';
import { EffectiveRideCategory } from '../utils/adminFareEngine';
import { VehicleImage } from './VehicleImage';

interface ActiveRidePanelProps {
  ride: ActiveRide;
  categoryMeta?: EffectiveRideCategory;
  onAdvanceStep: (nextStep: ActiveTripStep) => void;
  onSendMessage: (text: string) => void;
  onCancelRide: () => void;
  onCompleteWithRating: (rating: number) => void;
  cancellationFee?: number;
}

const QUICK_MESSAGES = [
  "I'm outside",
  'Wait two minutes',
  'I am waiting at the main gate',
  'How many minutes away?',
];

const CANCEL_REASONS = [
  'Changed my mind',
  'Driver asked to cancel',
  'Wait time is too long',
  'Wrong pickup location',
  'Other',
];

const RATING_TAGS = ['Clean car', 'Polite driver', 'Safe driving', 'On time'];

const STEP_COPY: Record<ActiveTripStep, { title: string; subtitle: string; cta?: string }> = {
  en_route: {
    title: 'Driver is on the way',
    subtitle: 'Head to your pickup point and share the OTP when boarding',
    cta: 'Simulate Driver Arrived',
  },
  arrived: {
    title: 'Driver has arrived',
    subtitle: 'Match the plate number and share your 4-digit OTP to start',
    cta: 'Verify OTP & Start Trip',
  },
  in_progress: {
    title: 'Trip in progress',
    subtitle: 'Live route active · Your fare is locked and will not change',
    cta: 'Complete Trip & Pay',
  },
  done: {
    title: 'You have arrived',
    subtitle: 'Rate your driver to finish and save this trip receipt',
  },
};

export function ActiveRidePanel({
  ride,
  categoryMeta,
  onAdvanceStep,
  onSendMessage,
  onCancelRide,
  onCompleteWithRating,
  cancellationFee = 200,
}: ActiveRidePanelProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [sosOpen, setSosOpen] = useState(false);
  const [callToast, setCallToast] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [draftMsg, setDraftMsg] = useState('');
  const [rating, setRating] = useState(5);
  const [ratingTags, setRatingTags] = useState<string[]>([]);
  const [ratingComment, setRatingComment] = useState('');
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [cancelReason, setCancelReason] = useState(CANCEL_REASONS[0]);
  const [problemText, setProblemText] = useState('');
  const [problemSent, setProblemSent] = useState(false);

  // 3-minute waiting timer state for 'arrived' step
  const [waitingSeconds, setWaitingSeconds] = useState(0);
  useEffect(() => {
    if (ride.step !== 'arrived') {
      setWaitingSeconds(0);
      return;
    }
    const timer = window.setInterval(() => {
      setWaitingSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [ride.step]);

  const freeWaitingLimitSec = 3 * 60; // 3 minutes
  const extraWaitingSec = Math.max(0, waitingSeconds - freeWaitingLimitSec);

  const info = STEP_COPY[ride.step];
  const stepOrder: ActiveTripStep[] = ['en_route', 'arrived', 'in_progress', 'done'];
  const currentIndex = stepOrder.indexOf(ride.step);

  const handleNextStage = () => {
    if (ride.step === 'en_route') onAdvanceStep('arrived');
    else if (ride.step === 'arrived') onAdvanceStep('in_progress');
    else if (ride.step === 'in_progress') onAdvanceStep('done');
  };

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draftMsg.trim();
    if (!trimmed) return;
    onSendMessage(trimmed);
    setDraftMsg('');
  };

  const handleCopyTrackLink = () => {
    const shareUrl = `${window.location.origin}/?track=${ride.id}`;
    navigator.clipboard?.writeText(shareUrl).catch(() => {});
    setCopiedLink(true);
    window.setTimeout(() => setCopiedLink(false), 2000);
  };

  const handleCallDriver = () => {
    setCallToast(true);
    window.setTimeout(() => setCallToast(false), 2400);
  };

  return (
    <div className="space-y-4">
      {/* Step Header & Linear Progress */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900">{info.title}</h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-500">{info.subtitle}</p>
          </div>
          {ride.step !== 'done' && (
            <div className="shrink-0 rounded-xl bg-slate-900 px-3 py-1.5 text-center">
              <div className="text-[10px] font-medium text-slate-300">OTP</div>
              <div className="font-mono text-base font-bold tracking-widest tabular-nums text-[#A7F432]">
                {ride.otp}
              </div>
            </div>
          )}
        </div>

        {/* Distance-based ETA when en_route */}
        {ride.step === 'en_route' && (
          <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs flex items-center justify-between">
            <span className="text-slate-600">Distance-based ETA to Pickup:</span>
            <span className="font-mono font-bold text-slate-900">
              ~{Math.max(1, Math.round((1 - ride.driverProgress) * 5))} mins (~{(Math.max(0.1, (1 - ride.driverProgress) * 2)).toFixed(1)} km)
            </span>
          </div>
        )}

        {/* 3-Minute Free Waiting Timer when arrived */}
        {ride.step === 'arrived' && (
          <div className={`mt-3 rounded-xl border p-3 space-y-1 ${extraWaitingSec > 0 ? 'border-amber-300 bg-amber-50' : 'border-slate-200 bg-slate-50'}`}>
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-slate-900">
                {extraWaitingSec > 0 ? '⚠️ Waiting Time Exceeded (3 Mins)' : '⏱️ 3-Min Free Waiting Timer'}
              </span>
              <span className={`font-mono font-bold tabular-nums ${extraWaitingSec > 0 ? 'text-amber-800' : 'text-slate-900'}`}>
                {extraWaitingSec > 0
                  ? `+${Math.ceil(extraWaitingSec / 60)} min`
                  : `${Math.floor((freeWaitingLimitSec - waitingSeconds) / 60)}:${String((freeWaitingLimitSec - waitingSeconds) % 60).padStart(2, '0')}`}
              </span>
            </div>
            <p className="text-[11px] text-slate-600">
              {extraWaitingSec > 0
                ? 'Free 3-minute waiting limit khatam ho chuki hai. Please meet your driver at pickup.'
                : 'Driver arrived! 3 minute tak free wait karega.'}
            </p>
          </div>
        )}

        {/* 4-Step Progress Bar */}
        <div className="mt-4 grid grid-cols-4 gap-1.5">
          {stepOrder.map((st, idx) => (
            <div
              key={st}
              className={`h-1.5 rounded-full transition-colors ${
                idx <= currentIndex ? 'bg-[#A7F432]' : 'bg-slate-200'
              }`}
            />
          ))}
        </div>
        <div className="mt-1.5 flex justify-between text-[11px] font-medium text-slate-500">
          <span>Pickup</span>
          <span>Arrived</span>
          <span>On Trip</span>
          <span>Done</span>
        </div>
      </div>

      {/* Assigned Driver Details Card */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4">
        <div className="flex items-center gap-3">
          <div className="h-14 w-14 shrink-0 overflow-hidden rounded-full bg-slate-100">
            {!imgFailed ? (
              <img
                src={ride.driver.avatarUrl}
                alt={ride.driver.name}
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center text-slate-400">
                <UserRound className="h-7 w-7" />
              </div>
            )}
          </div>
          <div className="min-w-0 flex-1">
            <h3 className="truncate font-display text-base font-bold text-slate-900">
              {ride.driver.name}
            </h3>
            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-600">
              <span className="inline-flex items-center gap-0.5 font-semibold text-slate-900">
                <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                {ride.driver.rating}
              </span>
              <span aria-hidden="true">·</span>
              <span>{ride.driver.vehicleModel}</span>
            </div>
            <div className="mt-1 flex items-center gap-2 font-mono text-xs font-semibold text-slate-800">
              <VehicleImage
                categoryKey={categoryMeta?.key}
                vehicleId={ride.vehicleId}
                label={categoryMeta?.nameEn || ride.driver.vehicleModel}
                imageKey={categoryMeta?.imageKey}
                approvedVehicleId={categoryMeta?.approvedVehicleId}
                vehicleMake={categoryMeta?.vehicleMake}
                vehicleModel={categoryMeta?.vehicleModel || ride.driver.vehicleModel}
                vehicleImage={categoryMeta?.vehicleImage}
                className="h-7 w-10 shrink-0 rounded-md border border-slate-200 bg-[#161920]"
              />
              <span>
                {ride.driver.plateNumber}
                <span className="ml-2 font-sans font-normal text-slate-500">
                  {ride.driver.vehicleColor}
                </span>
              </span>
            </div>
          </div>
        </div>

        {/* Driver Quick Actions */}
        {ride.step !== 'done' && (
          <div className="mt-4 grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={handleCallDriver}
              className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 cursor-pointer"
            >
              <Phone className="h-3.5 w-3.5" />
              Call
            </button>
            <button
              type="button"
              onClick={() => {
                setChatOpen((v) => !v);
                setSosOpen(false);
              }}
              className={`flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border px-2 text-xs font-semibold transition-colors cursor-pointer ${
                chatOpen
                  ? 'border-slate-900 bg-slate-900 text-white'
                  : 'border-slate-200 bg-white text-slate-800 hover:bg-slate-50'
              }`}
            >
              <MessageSquare className="h-3.5 w-3.5" />
              Chat ({ride.messages.length})
            </button>
          </div>
        )}

        {callToast && (
          <div className="mt-2.5 rounded-xl bg-slate-900 px-3 py-2 text-center text-xs font-medium text-white">
            Masked call connected to {ride.driver.name} (+92 ••• •••4812)
</div>          
        )}
      </div>

      {/* In-Ride Quick Chat Drawer */}
      {chatOpen && ride.step !== 'done' && (
        <div className="rounded-2xl border border-slate-200 bg-white p-3.5">
          <div className="flex items-center justify-between border-b border-slate-100 pb-2">
            <span className="text-xs font-bold text-slate-900">Chat with {ride.driver.name}</span>
            <button
              type="button"
              onClick={() => setChatOpen(false)}
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
              aria-label="Close chat"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="panel-scroll my-3 max-h-44 space-y-2 overflow-y-auto pr-1">
            {ride.messages.map((m) => (
              <div
                key={m.id}
                className={`flex flex-col ${m.sender === 'rider' ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-3 py-2 text-xs leading-relaxed ${
                    m.sender === 'rider'
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-800'
                  }`}
                >
                  {m.text}
                </div>
                <span className="mt-0.5 text-[10px] text-slate-400">{m.time}</span>
              </div>
            ))}
          </div>

          <div className="mb-2 flex flex-wrap gap-1.5">
            {QUICK_MESSAGES.map((qm) => (
              <button
                key={qm}
                type="button"
                onClick={() => onSendMessage(qm)}
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700 transition-colors hover:bg-slate-100 cursor-pointer"
              >
                {qm}
              </button>
            ))}
          </div>

          <form onSubmit={handleSend} className="flex items-center gap-2">
            <input
              type="text"
              value={draftMsg}
              onChange={(e) => setDraftMsg(e.target.value)}
              placeholder="Write a message..."
              className="h-10 flex-1 rounded-xl border border-slate-200 px-3 text-xs text-slate-900 outline-none focus:border-slate-900"
            />
            <button
              type="submit"
              aria-label="Send message"
              className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#A7F432] text-slate-900 hover:bg-[#95E31F] cursor-pointer"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        </div>
      )}

      {/* Safety SOS Drawer */}
      {sosOpen && ride.step !== 'done' && (
        <div className="rounded-2xl border border-red-200 bg-red-50/70 p-4 text-xs text-red-950">
          <div className="flex items-center justify-between">
            <h4 className="font-display text-sm font-bold text-red-900">Safety Toolkit</h4>
            <button
              type="button"
              onClick={() => setSosOpen(false)}
              className="rounded-lg p-1 text-red-700 hover:bg-red-100 cursor-pointer"
              aria-label="Close safety panel"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <p className="mt-1.5 leading-relaxed text-red-900/80">
            Share your live trip link with family or reach emergency response anytime.
          </p>
          <div className="mt-3 flex flex-col gap-2">
            <button
              type="button"
              onClick={handleCopyTrackLink}
              className="flex min-h-[40px] items-center justify-center gap-2 rounded-xl bg-white px-3 text-xs font-semibold text-slate-900 border border-slate-200 hover:bg-slate-50 cursor-pointer"
            >
              <Copy className="h-3.5 w-3.5" />
              {copiedLink ? 'Live trip link copied' : 'Copy live trip link'}
            </button>
            <div className="flex items-center justify-between rounded-xl bg-red-600 px-3.5 py-2.5 font-semibold text-white">
              <span>Emergency Helpline</span>
              <span className="font-mono text-sm">1122</span>
            </div>
            <div className="border-t border-red-200 pt-2">
              <div className="mb-1 text-[11px] font-bold text-red-900">Report a problem</div>
              {problemSent ? (
                <div className="rounded-xl bg-white px-3 py-2 text-[11px] font-semibold text-emerald-700 border border-emerald-200">
                  Report submitted. Safety team notified.
                </div>
              ) : (
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={problemText}
                    onChange={(e) => setProblemText(e.target.value)}
                    placeholder="Masla likhein…"
                    className="h-9 flex-1 rounded-lg border border-red-200 bg-white px-2.5 text-xs text-slate-900 outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!problemText.trim()) return;
                      setProblemText('');
                      setProblemSent(true);
                    }}
                    className="min-h-[36px] rounded-lg bg-red-700 px-3 text-xs font-bold text-white cursor-pointer"
                  >
                    Send
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Locked Fare & Route Summary */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4">
        <div className="space-y-2.5 border-b border-slate-100 pb-3 text-xs">
          <div className="flex items-start gap-2.5">
            <span className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full bg-[#A7F432] ring-2 ring-slate-900" />
            <div>
              <div className="font-semibold text-slate-900">{ride.pickup.name}</div>
              <div className="text-slate-500">{ride.pickup.area}</div>
            </div>
          </div>
          <div className="flex items-start gap-2.5">
            <span className="mt-1 h-2.5 w-2.5 shrink-0 rounded-sm bg-slate-900" />
            <div>
              <div className="font-semibold text-slate-900">
                {ride.intercityTarget ?? ride.drop.name}
              </div>
              <div className="text-slate-500">
                {ride.distanceKm} km · {ride.durationMin} min est.
              </div>
            </div>
          </div>
        </div>

        <div className="mt-3 flex items-center justify-between">
          <div className="text-xs text-slate-600">
            Locked Fare · <span className="font-semibold text-slate-900">{formatDriverPaymentLabel(ride.paymentMethod)}</span>
          </div>
          <div className="font-mono text-xl font-bold tabular-nums text-slate-900">
            {formatINR(ride.agreedFare)}
          </div>
        </div>
      </div>

      {/* Trip Completed Rating Flow vs Active Stage Actions */}
      {ride.step === 'done' ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#ECFCCB] text-emerald-700">
            <CheckCircle2 className="h-6 w-6" />
          </div>
          <h3 className="mt-3 font-display text-base font-bold text-slate-900">
            Rate your ride with {ride.driver.name}
          </h3>
          <p className="mt-1 text-xs text-slate-500">
            Paid {formatINR(ride.agreedFare)} via {formatDriverPaymentLabel(ride.paymentMethod)}
          </p>
          <div className="mt-3">
            <FareBreakdownDetails
              breakdown={ride.fareBreakdown}
              agreedFare={ride.agreedFare}
              offeredFare={ride.offeredFare} distanceKm={ride.distanceKm}
            />
          </div>
          <div className="my-4 flex items-center justify-center gap-2">
            {[1, 2, 3, 4, 5].map((star) => (
              <button
                key={star}
                type="button"
                onClick={() => setRating(star)}
                aria-label={`Rate ${star} stars`}
                className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 transition-colors hover:bg-slate-50 cursor-pointer"
              >
                <Star
                  className={`h-5 w-5 ${
                    star <= rating
                      ? 'fill-amber-400 text-amber-400'
                      : 'text-slate-300'
                  }`}
                />
              </button>
            ))}
          </div>
          <div className="mb-3 flex flex-wrap justify-center gap-1.5">
            {RATING_TAGS.map((tag) => {
              const active = ratingTags.includes(tag);
              return (
                <button
                  key={tag}
                  type="button"
                  onClick={() =>
                    setRatingTags((prev) =>
                      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
                    )
                  }
                  className={`min-h-[32px] rounded-lg border px-2.5 text-[11px] font-semibold cursor-pointer ${
                    active
                      ? 'border-slate-900 bg-slate-900 text-[#A7F432]'
                      : 'border-slate-200 bg-slate-50 text-slate-700'
                  }`}
                >
                  {tag}
                </button>
              );
            })}
          </div>
          <textarea
            rows={2}
            value={ratingComment}
            onChange={(e) => setRatingComment(e.target.value)}
            placeholder="Optional comment…"
            className="mb-3 w-full rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-xs text-slate-900 outline-none focus:border-slate-900"
          />
          <button
            type="button"
            onClick={() => onCompleteWithRating(rating)}
            className="min-h-[46px] w-full rounded-xl bg-[#A7F432] px-4 text-sm font-bold text-slate-900 transition-colors hover:bg-[#95E31F] cursor-pointer"
          >
            Submit Rating &amp; Book Another
          </button>
        </div>
      ) : (
        <div className="space-y-2">
          {info.cta && (
            <button
              type="button"
              onClick={handleNextStage}
              className="min-h-[46px] w-full rounded-xl bg-[#A7F432] px-4 text-sm font-bold text-slate-900 transition-colors hover:bg-[#95E31F] active:scale-[0.98] cursor-pointer"
            >
              {info.cta}
            </button>
          )}
          {!confirmCancel ? (
            <div className="space-y-1.5">
              <button
                type="button"
                onClick={() => setConfirmCancel(true)}
                className="min-h-[42px] w-full rounded-xl border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-600 transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-700 cursor-pointer"
              >
                Cancel Ride
              </button>
              <p className="text-[10px] text-center text-slate-400">
                ⚠️ Driver assign hone ke baad cancel karne par {formatINR(cancellationFee)} jurmana (penalty) lag sakta hai.
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-2 rounded-xl border border-red-200 bg-red-50 p-3">
              <div className="text-xs font-bold text-red-900">
                Cancel ride — reason chunein
              </div>
              <div className="space-y-1.5">
                {CANCEL_REASONS.map((r) => (
                  <label
                    key={r}
                    className="flex items-center gap-2 rounded-lg bg-white px-2.5 py-2 text-xs text-slate-800 border border-red-100 cursor-pointer"
                  >
                    <input
                      type="radio"
                      name="cancel-reason"
                      checked={cancelReason === r}
                      onChange={() => setCancelReason(r)}
                      className="accent-red-600"
                    />
                    <span>{r}</span>
                  </label>
                ))}
              </div>
              <div className="text-[11px] text-red-800">
                Driver ke accept karne ke baad be-waja ride cancel karne par <strong>{formatINR(cancellationFee)} jurmana (penalty)</strong> charge ho sakta hai.
              </div>
              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={onCancelRide}
                  className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700 cursor-pointer"
                >
                  Confirm Cancel
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmCancel(false)}
                  className="rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 border border-slate-200 cursor-pointer"
                >
                  Keep Trip
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
