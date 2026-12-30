import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bookmark,
  Clock,
  Copy,
  Eye,
  EyeOff,
  FileText,
  Info,
  Landmark,
  Loader2,
  Paperclip,
  Plus,
  RotateCcw,
  Star,
  Trash2,
  Upload,
  Wallet,
  X,
} from 'lucide-react';
import {
  BankTopUpConfig,
  CityConfig,
  CompletedRide,
  SavedPlace,
  WalletTransaction,
} from '../types/ride';
import {
  ALLOWED_RECEIPT_MIME_TYPES,
  DriverTopUpMethod,
  DriverTopUpRequestInput,
  RECEIPT_MAX_BINARY_BYTES,
  RECEIPT_MAX_IMAGE_INPUT_BYTES,
  WalletProviderDetailsMap,
  fetchFirestoreReceiptBlob,
} from '../lib/firestoreService';
import { formatINR, getVehicleOption } from '../utils/fare';
import { formatDriverPaymentLabel } from './DriverPaymentsPanel';
import { FareBreakdownDetails } from './FareBreakdownDetails';
import { EffectiveRideCategory } from '../utils/adminFareEngine';
import { VehicleImage } from './VehicleImage';

interface RidesAndWalletPanelProps {
  rides: CompletedRide[];
  savedPlaces: SavedPlace[];
  city: CityConfig;
  walletBalance: number;
  transactions: WalletTransaction[];
  effectiveCategories?: EffectiveRideCategory[];
  initialTab?: 'rides' | 'places' | 'wallet';
  isAuthenticated?: boolean;
  bankConfig?: BankTopUpConfig | null;
  bankConfigLoaded?: boolean;
  bankConfigError?: string | null;
  walletProviderDetails?: WalletProviderDetailsMap | null;
  walletProviderDetailsLoaded?: boolean;
  onRebookRide: (ride: CompletedRide) => void;
  onUseSavedPlace: (place: SavedPlace, as: 'pickup' | 'drop') => void;
  onAddSavedPlace: (label: string, locationId: string) => void;
  onRemoveSavedPlace: (id: string) => void;
  onSubmitTopUpRequest: (input: DriverTopUpRequestInput) => Promise<void>;
  onNotify?: (msg: string) => void;
}

const TOPUP_PRESETS = [300, 500, 1000, 2000];

function maskAccountRef(ref: string): string {
  const clean = ref.trim();
  if (clean.length <= 4) return clean;
  return `••••${clean.slice(-4)}`;
}

function maskIbanValue(iban: string): string {
  const clean = iban.replace(/\s+/g, '');
  if (clean.length <= 4) return '••••';
  return `•••• •••• •••• ${clean.slice(-4)}`;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatTxStatus(status?: WalletTransaction['status']): {
  label: string;
  className: string;
} {
  switch (status) {
    case 'pending_verification':
      return {
        label: 'Pending verification',
        className: 'bg-amber-100 text-amber-800 border-amber-200',
      };
    case 'approved':
      return {
        label: 'Approved',
        className: 'bg-emerald-100 text-emerald-800 border-emerald-200',
      };
    case 'rejected':
      return {
        label: 'Rejected',
        className: 'bg-red-100 text-red-700 border-red-200',
      };
    default:
      return {
        label: 'Completed',
        className: 'bg-slate-100 text-slate-700 border-slate-200',
      };
  }
}

export function RidesAndWalletPanel({
  rides,
  savedPlaces,
  city,
  walletBalance,
  transactions,
  effectiveCategories = [],
  initialTab = 'rides',
  isAuthenticated = false,
  bankConfig = null,
  bankConfigLoaded = false,
  bankConfigError = null,
  walletProviderDetails = null,
  walletProviderDetailsLoaded = false,
  onRebookRide,
  onUseSavedPlace,
  onAddSavedPlace,
  onRemoveSavedPlace,
  onSubmitTopUpRequest,
  onNotify,
}: RidesAndWalletPanelProps) {
  const [subTab, setSubTab] = useState<'rides' | 'places' | 'wallet'>(initialTab);
  useEffect(() => {
    setSubTab(initialTab);
  }, [initialTab]);
  const [newLabel, setNewLabel] = useState('');
  const [newLocId, setNewLocId] = useState(city.locations[0]?.id ?? '');
  const [expandedRideId, setExpandedRideId] = useState<string | null>(null);

  // Customer Wallet Top-Up state (EasyPaisa, JazzCash, Meezan Bank ONLY — pending verification)
  const [topUpMethod, setTopUpMethod] = useState<DriverTopUpMethod>('easypaisa');
  const [topUpAmountInput, setTopUpAmountInput] = useState('');
  const [mobileNumber, setMobileNumber] = useState('');
  const [showProviderAccount, setShowProviderAccount] = useState(false);
  const [showFullIban, setShowFullIban] = useState(false);
  const [transferRef, setTransferRef] = useState('');
  const [transferDate, setTransferDate] = useState('');
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [receiptError, setReceiptError] = useState<string | null>(null);
  const [topUpError, setTopUpError] = useState<string | null>(null);
  const [topUpNotice, setTopUpNotice] = useState<string | null>(null);
  const [submittingTopUp, setSubmittingTopUp] = useState(false);
  const submitLockRef = useRef(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [previewReceipt, setPreviewReceipt] = useState<{
    url: string;
    contentType: string;
    title: string;
  } | null>(null);
  const [loadingReceiptId, setLoadingReceiptId] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (previewReceipt?.url) URL.revokeObjectURL(previewReceipt.url);
    };
  }, [previewReceipt]);

  const notify = (msg: string) => onNotify?.(msg);

  const bankDetailsReady = Boolean(
    isAuthenticated &&
      bankConfigLoaded &&
      !bankConfigError &&
      bankConfig &&
      bankConfig.active &&
      bankConfig.bankName.trim() &&
      bankConfig.accountTitle.trim() &&
      bankConfig.iban.trim()
  );

  const selectedMobileDetail =
    topUpMethod === 'easypaisa'
      ? walletProviderDetails?.easypaisa ?? null
      : topUpMethod === 'jazzcash'
      ? walletProviderDetails?.jazzcash ?? null
      : null;

  const effectiveMinTopUp =
    topUpMethod === 'bank' && bankConfig?.minAmount && bankConfig.minAmount > 0
      ? Math.round(bankConfig.minAmount)
      : selectedMobileDetail?.minAmount && selectedMobileDetail.minAmount > 0
      ? Math.round(selectedMobileDetail.minAmount)
      : 100;

  const effectiveMaxTopUp =
    topUpMethod === 'bank' && bankConfig?.maxAmount && bankConfig.maxAmount > 0
      ? Math.round(bankConfig.maxAmount)
      : selectedMobileDetail?.maxAmount && selectedMobileDetail.maxAmount > 0
      ? Math.round(selectedMobileDetail.maxAmount)
      : 500000;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newLabel.trim() || !newLocId) return;
    onAddSavedPlace(newLabel.trim(), newLocId);
    setNewLabel('');
  };

  const handleReceiptChange = (file: File | null) => {
    setReceiptError(null);
    setTopUpError(null);
    if (!file) {
      setReceiptFile(null);
      return;
    }
    const mime = (file.type || '').toLowerCase();
    if (!(ALLOWED_RECEIPT_MIME_TYPES as readonly string[]).includes(mime)) {
      setReceiptFile(null);
      setReceiptError('Invalid file type. Please upload a JPG, PNG, WebP image or PDF receipt.');
      return;
    }
    if (file.size <= 0) {
      setReceiptFile(null);
      setReceiptError('Selected file is empty.');
      return;
    }
    if (mime === 'application/pdf' && file.size > RECEIPT_MAX_BINARY_BYTES) {
      setReceiptFile(null);
      setReceiptError(
        'PDF receipt is larger than 650 KB. Please upload a screenshot or photo of the receipt instead.'
      );
      return;
    }
    if (mime !== 'application/pdf' && file.size > RECEIPT_MAX_IMAGE_INPUT_BYTES) {
      setReceiptFile(null);
      setReceiptError('Image exceeds 12 MB before compression. Please choose a smaller photo.');
      return;
    }
    setReceiptFile(file);
  };

  const handleCopyIban = async () => {
    if (!bankConfig?.iban) return;
    try {
      await navigator.clipboard.writeText(bankConfig.iban);
      notify('Meezan Bank IBAN copied to clipboard.');
    } catch {
      notify('Could not copy automatically — reveal and copy manually.');
    }
  };

  const handleOpenMyReceipt = async (tx: WalletTransaction) => {
    if (!tx.receiptId) return;
    setLoadingReceiptId(tx.id);
    try {
      const { blob, contentType } = await fetchFirestoreReceiptBlob(tx.receiptId);
      const url = URL.createObjectURL(blob);
      setPreviewReceipt((prev) => {
        if (prev?.url) URL.revokeObjectURL(prev.url);
        return {
          url,
          contentType,
          title: tx.receiptFileName || tx.title,
        };
      });
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not load receipt preview.');
    } finally {
      setLoadingReceiptId(null);
    }
  };

  const closePreviewReceipt = () => {
    setPreviewReceipt((prev) => {
      if (prev?.url) URL.revokeObjectURL(prev.url);
      return null;
    });
  };

  const handleSubmitTopUp = async () => {
    if (submitLockRef.current || submittingTopUp) return;
    setTopUpError(null);
    setTopUpNotice(null);

    if (!isAuthenticated) {
      setTopUpError('Please sign in with a verified account to submit a wallet top-up request.');
      return;
    }

    const parsedAmount = Math.round(Number(topUpAmountInput) || 0);
    if (
      !Number.isFinite(parsedAmount) ||
      parsedAmount < effectiveMinTopUp ||
      parsedAmount > effectiveMaxTopUp
    ) {
      setTopUpError(
        `Enter a valid amount between ${formatINR(effectiveMinTopUp)} and ${formatINR(effectiveMaxTopUp)}.`
      );
      return;
    }

    if (topUpMethod === 'easypaisa' || topUpMethod === 'jazzcash') {
      const cleaned = mobileNumber.replace(/[\s\-]/g, '');
      if (!/^(\+92|0)3\d{9}$/.test(cleaned)) {
        setTopUpError(
          `Enter a valid Pakistani mobile number for ${topUpMethod === 'easypaisa' ? 'EasyPaisa' : 'JazzCash'} (e.g. 03001234567).`
        );
        return;
      }
    } else {
      if (!bankDetailsReady || !bankConfig) {
        setTopUpError('Meezan Bank transfer details are not available yet. Submission is disabled.');
        return;
      }
      if (!receiptFile) {
        setReceiptError('Payment receipt (image or PDF) is required before submitting.');
        return;
      }
    }

    submitLockRef.current = true;
    setSubmittingTopUp(true);
    try {
      await onSubmitTopUpRequest({
        amount: parsedAmount,
        method: topUpMethod,
        walletScope: 'customer',
        mobileNumber: topUpMethod !== 'bank' ? mobileNumber : undefined,
        bankName: topUpMethod === 'bank' ? bankConfig?.bankName : undefined,
        accountOrIban: topUpMethod === 'bank' ? bankConfig?.iban : undefined,
        transferRef: topUpMethod === 'bank' ? transferRef.trim() || undefined : undefined,
        transferDate: topUpMethod === 'bank' ? transferDate.trim() || undefined : undefined,
        receiptFile: topUpMethod === 'bank' ? receiptFile ?? undefined : undefined,
      });
      setTopUpNotice('Request recorded — pending verification, balance unchanged.');
      setTopUpAmountInput('');
      setMobileNumber('');
      setTransferRef('');
      setTransferDate('');
      setReceiptFile(null);
      setReceiptError(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
    } catch (err) {
      setTopUpError(
        err instanceof Error && err.message
          ? err.message
          : 'Could not submit top-up request. Please try again.'
      );
    } finally {
      submitLockRef.current = false;
      setSubmittingTopUp(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Segmented filter tabs */}
      <div className="grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1">
        {(
          [
            { id: 'rides', label: 'Trip History' },
            { id: 'places', label: 'Saved Places' },
            { id: 'wallet', label: 'Wallet' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSubTab(tab.id)}
            className={`min-h-[38px] rounded-lg px-2 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              subTab === tab.id
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {subTab === 'rides' && (
        <div className="space-y-3">
          <p className="text-sm font-bold">
            Booking Rides: {rides.length} · Completed:{' '}
            {rides.filter((r) => r.status === 'completed').length} · Cancelled:{' '}
            {rides.filter((r) => r.status === 'cancelled').length}
          </p>
          {rides.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-5 py-8 text-center">
              <p className="text-sm font-semibold text-slate-800">No trips yet</p>
              <p className="mt-1 text-xs text-slate-500">
                Completed rides and freight bookings will appear here.
              </p>
            </div>
          ) : (
            rides.map((r) => {
              const v = getVehicleOption(r.vehicleId);
              const matchedCat = effectiveCategories.find((c) => c.storageVehicleId === r.vehicleId);
              const dateStr = new Date(r.completedAt).toLocaleDateString('en-IN', {
                day: 'numeric',
                month: 'short',
              });
              return (
                <article
                  key={r.id}
                  className="rounded-2xl border border-slate-200 bg-white p-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-xs text-slate-500">
                        <VehicleImage
                          categoryKey={matchedCat?.key}
                          vehicleId={r.vehicleId}
                          label={matchedCat?.nameEn || r.vehicleModel || v.name}
                          imageKey={matchedCat?.imageKey}
                          approvedVehicleId={matchedCat?.approvedVehicleId}
                          vehicleMake={matchedCat?.vehicleMake}
                          vehicleModel={matchedCat?.vehicleModel || r.vehicleModel}
                          vehicleImage={matchedCat?.vehicleImage}
                          className="h-8 w-11 shrink-0 rounded-lg border border-slate-200 bg-[#161920]"
                        />
                        <span className="font-semibold text-slate-900">{matchedCat?.nameEn || v.name}</span>
                        <span aria-hidden="true">·</span>
                        <span>{dateStr}</span>
                        <span aria-hidden="true">·</span>
                        <span
                          className={
                            r.status === 'cancelled'
                              ? 'font-medium text-red-600'
                              : 'font-medium text-emerald-700'
                          }
                        >
                          {r.status === 'cancelled' ? 'Cancelled' : 'Completed'}
                        </span>
                      </div>
                      <h4 className="mt-1.5 text-sm font-bold text-slate-900">
                        {r.pickupName} → {r.dropName}
                      </h4>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                        <span>{r.driverName}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">{r.distanceKm} km</span>
                        {r.rating && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-0.5 text-slate-700">
                              <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                              {r.rating}.0
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-mono text-base font-bold tabular-nums text-slate-900">
                        {formatINR(r.agreedFare)}
                      </div>
                      <div className="text-[11px] font-medium text-slate-500">
                        {formatDriverPaymentLabel(r.paymentMethod)}
                      </div>
                    </div>
                  </div>

                  {r.status === 'completed' && (
                    <div className="mt-3">
                      <button
                        type="button"
                        aria-expanded={expandedRideId === r.id}
                        onClick={() =>
                          setExpandedRideId((prev) => (prev === r.id ? null : r.id))
                        }
                        className="flex min-h-[34px] w-full items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3 text-[11px] font-semibold text-slate-700 transition-colors hover:bg-slate-100 cursor-pointer"
                      >
                        <span>
                          {expandedRideId === r.id ? 'Hide fare breakdown' : 'View fare breakdown'}
                        </span>
                        <span aria-hidden="true">{expandedRideId === r.id ? '−' : '+'}</span>
                      </button>
                      {expandedRideId === r.id && (
                        <div className="mt-2">
                          <FareBreakdownDetails
                            breakdown={r.fareBreakdown}
                            storedFare={r.storedFare}
                            agreedFare={r.agreedFare}
                            offeredFare={r.offeredFare} distanceKm={r.distanceKm}
                          />
                        </div>
                      )}
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => onRebookRide(r)}
                    className="mt-3 flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-100 cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Book This Route Again
                  </button>
                </article>
              );
            })
          )}
        </div>
      )}

      {subTab === 'places' && (
        <div className="space-y-3">
          {savedPlaces.map((place) => (
            <div
              key={place.id}
              className="rounded-2xl border border-slate-200 bg-white p-3.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2.5">
                  <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
                    <Bookmark className="h-4 w-4" />
                  </span>
                  <div>
                    <div className="font-display text-sm font-bold text-slate-900">
                      {place.label}
                    </div>
                    <div className="text-xs text-slate-600">{place.locationName}</div>
                    <div className="text-[11px] text-slate-400">{place.area}</div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onRemoveSavedPlace(place.id)}
                  aria-label={`Delete ${place.label}`}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
              <div className="mt-3 flex gap-2">
                <button
                  type="button"
                  onClick={() => onUseSavedPlace(place, 'pickup')}
                  className="min-h-[36px] flex-1 rounded-lg bg-[#A7F432] text-xs font-bold text-slate-900 hover:bg-[#95E31F] cursor-pointer"
                >
                  Set Pickup
                </button>
                <button
                  type="button"
                  onClick={() => onUseSavedPlace(place, 'drop')}
                  className="min-h-[36px] flex-1 rounded-lg bg-slate-900 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
                >
                  Set Drop-off
                </button>
              </div>
            </div>
          ))}

          <form
            onSubmit={handleSave}
            className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2.5"
          >
            <h4 className="text-xs font-bold text-slate-900">Add a Saved Place</h4>
            <input
              type="text"
              value={newLabel}
              onChange={(e) => setNewLabel(e.target.value)}
              placeholder="Label (e.g., Gym, Mom's House)"
              className="h-10 w-full rounded-xl border border-slate-200 px-3 text-xs outline-none focus:border-slate-900"
            />
            <select
              value={newLocId}
              onChange={(e) => setNewLocId(e.target.value)}
              className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs outline-none focus:border-slate-900"
            >
              {city.locations.map((loc) => (
                <option key={loc.id} value={loc.id}>
                  {loc.name} — {loc.area}
                </option>
              ))}
            </select>
            <button
              type="submit"
              className="flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl bg-slate-900 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              Save Location
            </button>
          </form>
        </div>
      )}

      {subTab === 'wallet' && (
        <div className="space-y-4">
          <div className="rounded-2xl bg-slate-900 p-5 text-white space-y-4">
            <div>
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-300">
                  Pakistan Ride Wallet Balance
                </span>
                <Wallet className="h-4 w-4 text-[#A7F432]" />
              </div>
              <div className="mt-2 font-mono text-3xl font-bold tabular-nums">
                {formatINR(walletBalance)}
              </div>
              <p className="mt-1 text-[11px] text-slate-400">
                Top-up options: EasyPaisa, JazzCash, and Meezan Bank only.
              </p>
            </div>

            {/* Honesty Banner */}
            <div className="flex items-start gap-2 rounded-xl border border-amber-400/40 bg-amber-950/60 px-3 py-2.5 text-[11px] leading-relaxed text-amber-100">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
              <span>
                {topUpMethod === 'bank' ? (
                  <>
                    <strong>Manual verification required</strong> — transfer to the Meezan Bank account below, upload your receipt, and submit. Your balance will NOT change until Admin verifies the transfer.
                  </>
                ) : (
                  <>
                    <strong>Payment gateway pending</strong> — online top-up is not active yet. Your balance will NOT change until payment is verified.
                  </>
                )}
              </span>
            </div>

            {/* Payment Method Selector: EXACTLY EasyPaisa, JazzCash, Meezan Bank */}
            <div>
              <div className="mb-1.5 text-[11px] font-semibold text-slate-300">
                Top-up method
              </div>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'easypaisa', label: 'EasyPaisa' },
                    { id: 'jazzcash', label: 'JazzCash' },
                    { id: 'bank', label: 'Meezan Bank' },
                  ] as const
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      setTopUpMethod(m.id);
                      setShowProviderAccount(false);
                      setShowFullIban(false);
                      setTopUpError(null);
                      setReceiptError(null);
                      setTopUpNotice(null);
                    }}
                    className={
                      topUpMethod === m.id
                        ? 'min-h-[40px] rounded-xl bg-white px-2 text-xs font-bold text-slate-950 cursor-pointer'
                        : 'min-h-[40px] rounded-xl border border-slate-700 bg-slate-950 px-2 text-xs font-semibold text-white hover:border-slate-500 cursor-pointer'
                    }
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            {!isAuthenticated && (
              <div className="flex items-start gap-2 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-xs text-amber-200">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                <span>
                  Please sign in with a verified account to view saved wallet transfer details or submit a top-up request.
                </span>
              </div>
            )}

            {/* EasyPaisa / JazzCash live Admin details (never invented) */}
            {isAuthenticated && (topUpMethod === 'easypaisa' || topUpMethod === 'jazzcash') && (
              <div className="rounded-xl border border-slate-700 bg-slate-950 p-3 space-y-2 text-xs">
                {!walletProviderDetailsLoaded ? (
                  <div className="flex items-center gap-2 text-slate-300">
                    <Loader2 className="h-4 w-4 animate-spin text-[#A7F432]" />
                    <span>Checking saved {topUpMethod === 'easypaisa' ? 'EasyPaisa' : 'JazzCash'} details…</span>
                  </div>
                ) : !selectedMobileDetail || !selectedMobileDetail.active || !selectedMobileDetail.accountNumber ? (
                  <div className="flex items-start gap-2 text-amber-200">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                    <span>
                      {topUpMethod === 'easypaisa' ? 'EasyPaisa' : 'JazzCash'} company account details are not available yet. You can still submit a pending-verification request with your mobile number below — your balance will NOT change until verified.
                    </span>
                  </div>
                ) : (
                  <>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-[#A7F432]">
                        {selectedMobileDetail.label} Account
                      </span>
                      <span className="rounded-md border border-emerald-500/30 bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300">
                        Verified Customer View
                      </span>
                    </div>
                    {selectedMobileDetail.accountTitle && (
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-400">Account Title</span>
                        <span className="font-semibold text-white text-right">
                          {selectedMobileDetail.accountTitle}
                        </span>
                      </div>
                    )}
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-400">Account / Mobile</span>
                      <span className="font-mono font-bold text-white">
                        {showProviderAccount
                          ? selectedMobileDetail.accountNumber
                          : maskAccountRef(selectedMobileDetail.accountNumber)}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setShowProviderAccount((v) => !v)}
                        className="inline-flex min-h-[32px] items-center justify-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2 text-[11px] font-bold text-white hover:border-[#A7F432] cursor-pointer"
                      >
                        {showProviderAccount ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                        {showProviderAccount ? 'Hide' : 'Show'}
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await navigator.clipboard.writeText(selectedMobileDetail.accountNumber);
                            notify(`${selectedMobileDetail.label} account copied.`);
                          } catch {
                            notify('Could not copy automatically — reveal and copy manually.');
                          }
                        }}
                        className="inline-flex min-h-[32px] items-center justify-center gap-1 rounded-lg bg-[#A7F432] px-2 text-[11px] font-bold text-slate-950 hover:bg-[#95E31F] cursor-pointer"
                      >
                        <Copy className="h-3.5 w-3.5" /> Copy
                      </button>
                    </div>
                    {selectedMobileDetail.instructions && (
                      <p className="text-[11px] text-slate-300 leading-relaxed pt-0.5">
                        {selectedMobileDetail.instructions}
                      </p>
                    )}
                  </>
                )}
              </div>
            )}

            {/* Meezan Bank live details (restricted to verified registered customers/drivers/admins) */}
            {isAuthenticated && topUpMethod === 'bank' && (
              <div className="rounded-xl border border-slate-700 bg-slate-950 p-3 space-y-2.5">
                {!bankConfigLoaded ? (
                  <div className="flex items-center gap-2 text-xs text-slate-300">
                    <Loader2 className="h-4 w-4 animate-spin text-[#A7F432]" />
                    <span>Loading saved Meezan Bank details…</span>
                  </div>
                ) : bankConfigError ? (
                  <div className="flex items-start gap-2 text-xs text-amber-200">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                    <span>
                      Meezan Bank transfer details could not be loaded. Please ensure your account is registered and your email is verified.
                    </span>
                  </div>
                ) : !bankConfig ? (
                  <div className="flex items-start gap-2 text-xs text-amber-200">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                    <span>
                      Meezan Bank transfer details are not available yet. Submission is disabled until Admin saves them.
                    </span>
                  </div>
                ) : !bankConfig.active ? (
                  <div className="flex items-start gap-2 text-xs text-amber-200">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                    <span>
                      {bankConfig.bankName} transfers are currently disabled by Admin. Submission is disabled until re-enabled.
                    </span>
                  </div>
                ) : !bankDetailsReady ? (
                  <div className="flex items-start gap-2 text-xs text-amber-200">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                    <span>
                      Meezan Bank transfer details are incomplete. Submission is disabled until Admin completes them.
                    </span>
                  </div>
                ) : (
                  <>
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-[#A7F432]">
                        <Landmark className="h-4 w-4 shrink-0" />
                        <span>{bankConfig.bankName}</span>
                      </div>
                      <span className="rounded-md border border-emerald-500/30 bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300">
                        Verified Customer View
                      </span>
                    </div>
                    <div className="space-y-1.5 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-400">Account Title</span>
                        <span className="font-semibold text-white text-right">
                          {bankConfig.accountTitle}
                        </span>
                      </div>
                      {(bankConfig.branch || bankConfig.branchCode) && (
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-slate-400">Branch</span>
                          <span className="text-slate-200 text-right">
                            {bankConfig.branch || bankConfig.branchCode}
                          </span>
                        </div>
                      )}
                      {bankConfig.accountNumber && (
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-slate-400">Account No.</span>
                          <span className="font-mono text-slate-200">
                            {showFullIban
                              ? bankConfig.accountNumber
                              : maskAccountRef(bankConfig.accountNumber)}
                          </span>
                        </div>
                      )}
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="text-slate-400">Allowed Range</span>
                        <span className="font-mono text-slate-300">
                          {formatINR(effectiveMinTopUp)} – {formatINR(effectiveMaxTopUp)}
                        </span>
                      </div>
                      <div className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] text-slate-400">IBAN</span>
                          <span className="font-mono text-xs font-bold text-white break-all text-right">
                            {showFullIban ? bankConfig.iban : maskIbanValue(bankConfig.iban)}
                          </span>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => setShowFullIban((v) => !v)}
                            className="inline-flex min-h-[34px] items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-2 text-[11px] font-bold text-white hover:border-[#A7F432] cursor-pointer"
                          >
                            {showFullIban ? (
                              <>
                                <EyeOff className="h-3.5 w-3.5" /> Hide IBAN
                              </>
                            ) : (
                              <>
                                <Eye className="h-3.5 w-3.5" /> Show IBAN
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={handleCopyIban}
                            className="inline-flex min-h-[34px] items-center justify-center gap-1.5 rounded-lg bg-[#A7F432] px-2 text-[11px] font-bold text-slate-950 hover:bg-[#95E31F] cursor-pointer"
                          >
                            <Copy className="h-3.5 w-3.5" /> Copy IBAN
                          </button>
                        </div>
                      </div>
                      {bankConfig.instructions && (
                        <p className="text-[11px] text-slate-300 leading-relaxed pt-0.5">
                          {bankConfig.instructions}
                        </p>
                      )}
                    </div>
                  </>
                )}
              </div>
            )}

            {/* Amount Presets & Input */}
            <div>
              <div className="mb-1.5 text-[11px] font-semibold text-slate-300">
                Select or enter amount (PKR)
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {TOPUP_PRESETS.map((amt) => {
                  const active = Math.round(Number(topUpAmountInput) || 0) === amt;
                  return (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => {
                        setTopUpAmountInput(String(amt));
                        setTopUpError(null);
                      }}
                      className={
                        active
                          ? 'min-h-[38px] rounded-xl bg-[#A7F432] text-xs font-bold text-slate-950 cursor-pointer'
                          : 'min-h-[38px] rounded-xl border border-slate-700 bg-slate-950 text-xs font-bold text-white hover:border-slate-500 cursor-pointer'
                      }
                    >
                      {formatINR(amt)}
                    </button>
                  );
                })}
              </div>
              <div className="mt-2 flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3 py-2.5">
                <span className="font-mono text-xs font-semibold text-slate-400">Rs.</span>
                <input
                  type="number"
                  min={effectiveMinTopUp}
                  max={effectiveMaxTopUp}
                  step={50}
                  value={topUpAmountInput}
                  onChange={(e) => {
                    setTopUpAmountInput(e.target.value);
                    setTopUpError(null);
                  }}
                  placeholder={`Custom amount (min ${effectiveMinTopUp})`}
                  className="w-full bg-transparent font-mono text-sm font-bold tabular-nums text-white outline-none placeholder:text-slate-500"
                  aria-label="Custom wallet top-up amount"
                />
              </div>
            </div>

            {topUpMethod === 'bank' ? (
              <div className="space-y-2.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={transferRef}
                    onChange={(e) => setTransferRef(e.target.value)}
                    placeholder="Bank Ref / Trx ID (optional)"
                    maxLength={80}
                    className="w-full rounded-xl border border-slate-700 bg-slate-800 px-3 py-2.5 text-xs text-white outline-none placeholder:text-slate-500"
                    aria-label="Meezan Bank transaction reference ID"
                  />
                  <input
                    type="date"
                    value={transferDate}
                    onChange={(e) => setTransferDate(e.target.value)}
                    className="w-full rounded-xl border border-slate-700 bg-slate-800 px-3 py-2.5 text-xs text-white outline-none"
                    aria-label="Transfer date"
                  />
                </div>
                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold text-slate-200">
                    Payment receipt <span className="text-amber-300">(required · images auto-compressed, PDF max 650 KB)</span>
                  </div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp,application/pdf"
                    onChange={(e) => handleReceiptChange(e.target.files?.[0] ?? null)}
                    className="sr-only"
                    id="customer-meezan-receipt-input"
                  />
                  {!receiptFile ? (
                    <label
                      htmlFor="customer-meezan-receipt-input"
                      className="flex min-h-[54px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-slate-600 bg-slate-950 px-3 py-3 text-xs font-semibold text-slate-200 transition-colors hover:border-[#A7F432] hover:text-[#A7F432]"
                    >
                      <Upload className="h-4 w-4 shrink-0" />
                      <span>Upload Meezan transfer receipt (JPG/PNG/WebP, PDF max 650 KB)</span>
                    </label>
                  ) : (
                    <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-500/40 bg-emerald-950/40 px-3 py-2.5 text-xs text-emerald-100">
                      <div className="flex min-w-0 items-center gap-2">
                        <Paperclip className="h-4 w-4 shrink-0 text-emerald-300" />
                        <div className="min-w-0">
                          <div className="truncate font-semibold">{receiptFile.name}</div>
                          <div className="text-[10px] text-emerald-200/80">
                            {formatFileSize(receiptFile.size)}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setReceiptFile(null);
                          setReceiptError(null);
                          if (fileInputRef.current) fileInputRef.current.value = '';
                        }}
                        aria-label="Remove selected receipt"
                        className="rounded-lg p-1 text-emerald-200 hover:bg-emerald-900/60 hover:text-white cursor-pointer"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  )}
                  {receiptError && (
                    <p className="text-[11px] font-medium text-red-300">{receiptError}</p>
                  )}
                </div>
              </div>
            ) : (
              <input
                type="tel"
                value={mobileNumber}
                onChange={(e) => {
                  setMobileNumber(e.target.value);
                  setTopUpError(null);
                }}
                placeholder={`${topUpMethod === 'easypaisa' ? 'EasyPaisa' : 'JazzCash'} mobile (03XXXXXXXXX)`}
                className="w-full rounded-xl border border-slate-700 bg-slate-800 px-3 py-2.5 text-sm text-white outline-none placeholder:text-slate-500"
                aria-label="Mobile number"
              />
            )}

            {topUpError && (
              <p className="rounded-xl border border-red-500/40 bg-red-950/60 px-3 py-2 text-xs text-red-200">
                {topUpError}
              </p>
            )}

            {topUpNotice && (
              <div className="flex items-start gap-2 rounded-xl border border-amber-400/50 bg-amber-950/70 px-3 py-2.5 text-xs text-amber-100">
                <Clock className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                <span>{topUpNotice}</span>
              </div>
            )}

            <button
              type="button"
              disabled={
                !isAuthenticated ||
                submittingTopUp ||
                (topUpMethod === 'bank' && (!bankDetailsReady || !receiptFile))
              }
              onClick={handleSubmitTopUp}
              className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-amber-400 px-3 text-xs font-extrabold text-slate-950 transition-colors hover:bg-amber-300 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
            >
              {submittingTopUp && <Loader2 className="h-4 w-4 animate-spin" />}
              {submittingTopUp
                ? topUpMethod === 'bank'
                  ? 'Uploading receipt & recording…'
                  : 'Recording request…'
                : topUpMethod === 'bank'
                ? 'Submit Meezan Bank Transfer Request (Pending Verification)'
                : 'Record Top-Up Request (Pending Verification)'}
            </button>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white divide-y divide-slate-100">
            {transactions.length === 0 ? (
              <p className="px-4 py-6 text-center text-xs text-slate-500">
                No wallet transactions recorded yet.
              </p>
            ) : (
              transactions.map((tx) => {
                const badge = formatTxStatus(tx.status);
                const isPending = tx.status === 'pending_verification';
                const isRejected = tx.status === 'rejected';
                return (
                  <div
                    key={tx.id}
                    className="flex items-start justify-between gap-3 px-4 py-3 text-xs"
                  >
                    <div className="min-w-0 pr-2 space-y-1">
                      <div className="font-semibold text-slate-900 leading-snug">
                        {tx.title}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-400">
                        <span>{tx.date}</span>
                        {tx.paymentMethod && (
                          <>
                            <span>·</span>
                            <span>{formatDriverPaymentLabel(tx.paymentMethod)}</span>
                          </>
                        )}
                      </div>
                      {tx.receiptId && (
                        <button
                          type="button"
                          onClick={() => handleOpenMyReceipt(tx)}
                          disabled={loadingReceiptId === tx.id}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-bold text-slate-700 hover:border-slate-400 cursor-pointer"
                        >
                          {loadingReceiptId === tx.id ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <FileText className="h-3 w-3" />
                          )}
                          <span>{tx.receiptFileName || 'View Receipt'}</span>
                        </button>
                      )}
                      {tx.reviewNote && (
                        <div className="text-[10px] text-red-600">Note: {tx.reviewNote}</div>
                      )}
                    </div>
                    <div className="shrink-0 text-right space-y-1">
                      <div
                        className={`font-mono text-sm font-bold tabular-nums ${
                          isPending
                            ? 'text-amber-700'
                            : isRejected
                            ? 'text-red-600 line-through'
                            : tx.amount >= 0
                            ? 'text-emerald-700'
                            : 'text-slate-900'
                        }`}
                      >
                        {isPending || isRejected
                          ? formatINR(Math.abs(tx.amount))
                          : `${tx.amount >= 0 ? '+' : ''}${formatINR(tx.amount)}`}
                      </div>
                      <span
                        className={`inline-block rounded-md border px-1.5 py-0.5 text-[10px] font-bold ${badge.className}`}
                      >
                        {badge.label}
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* Protected Receipt Preview Modal */}
      {previewReceipt && (
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          onClick={closePreviewReceipt}
        >
          <div
            className="w-full max-w-lg rounded-2xl border border-slate-700 bg-slate-950 p-4 text-white shadow-2xl space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
              <div className="min-w-0 truncate text-xs font-bold">{previewReceipt.title}</div>
              <button
                type="button"
                onClick={closePreviewReceipt}
                aria-label="Close receipt preview"
                className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-800 text-slate-300 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {previewReceipt.contentType === 'application/pdf' ? (
              <iframe
                src={previewReceipt.url}
                title={previewReceipt.title}
                className="h-[65vh] w-full rounded-xl bg-white"
              />
            ) : (
              <img
                src={previewReceipt.url}
                alt={previewReceipt.title}
                className="max-h-[65vh] w-full rounded-xl object-contain bg-slate-900"
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
}
