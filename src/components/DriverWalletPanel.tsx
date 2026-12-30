import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowLeft,
  ArrowUpRight,
  Clock,
  Copy,
  Eye,
  EyeOff,
  FileText,
  Info,
  Landmark,
  Loader2,
  Paperclip,
  Upload,
  Wallet,
  X,
} from 'lucide-react';
import { BankTopUpConfig, DriverPaymentAccounts, WalletTransaction } from '../types/ride';
import {
  ALLOWED_RECEIPT_MIME_TYPES,
  DriverTopUpMethod,
  DriverTopUpRequestInput,
  RECEIPT_MAX_BINARY_BYTES,
  RECEIPT_MAX_IMAGE_INPUT_BYTES,
  WalletProviderDetailsMap,
  fetchFirestoreReceiptBlob,
} from '../lib/firestoreService';
import { formatINR } from '../utils/fare';
import {
  formatDriverPaymentLabel,
  getDriverPaymentIcon,
  getMethodStatusSummary,
} from './DriverPaymentsPanel';

interface DriverWalletPanelProps {
  walletBalance: number;
  walletLoaded?: boolean;
  commissionPct: number;
  totalTaxPct: number;
  todayEarnings: number;
  todayTrips: number;
  companyBalance: number;
  govTaxBalance: number;
  transactions: WalletTransaction[];
  paymentAccounts: DriverPaymentAccounts;
  bankConfig: BankTopUpConfig | null;
  bankConfigLoaded: boolean;
  bankConfigError?: string | null;
  walletProviderDetails?: WalletProviderDetailsMap | null;
  walletProviderDetailsLoaded?: boolean;
  onSubmitTopUpRequest: (input: DriverTopUpRequestInput) => Promise<void>;
  onWithdraw: (amount: number, methodLabel: string) => void;
  onOpenPayments: () => void;
  onBack: () => void;
  onNotify: (msg: string) => void;
  openTopUpNonce?: number;
}

const TOPUP_PRESETS = [300, 500, 1000, 2000];

function formatTxTypeLabel(type: WalletTransaction['type']): string {
  switch (type) {
    case 'topup_request':
      return 'Top-up Request';
    case 'topup':
      return 'Top-up';
    case 'commission':
      return 'Company Commission';
    case 'tax':
      return 'Govt Tax';
    case 'driver_earning':
      return 'Ride Earning';
    case 'payout':
      return 'Payout Request';
    case 'ride':
    default:
      return 'Ride Entry';
  }
}

function formatStatusLabel(status: WalletTransaction['status']): {
  label: string;
  className: string;
} {
  switch (status) {
    case 'pending_verification':
      return {
        label: 'Pending verification',
        className: 'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800',
      };
    case 'rejected':
      return {
        label: 'Rejected',
        className: 'bg-red-100 text-red-700 border-red-200 dark:bg-red-950/60 dark:text-red-300 dark:border-red-800',
      };
    case 'approved':
      return {
        label: 'Approved',
        className: 'bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800',
      };
    case 'completed':
    default:
      return {
        label: 'Completed',
        className: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-neutral-800 dark:text-neutral-300 dark:border-neutral-700',
      };
  }
}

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

export function DriverWalletPanel({
  walletBalance,
  walletLoaded = true,
  commissionPct,
  totalTaxPct,
  todayEarnings,
  todayTrips,
  transactions,
  paymentAccounts,
  bankConfig,
  bankConfigLoaded,
  bankConfigError,
  walletProviderDetails,
  walletProviderDetailsLoaded = false,
  onSubmitTopUpRequest,
  onWithdraw,
  onOpenPayments,
  onBack,
  onNotify,
  openTopUpNonce = 0,
}: DriverWalletPanelProps) {
  const hasPendingDue = walletLoaded && walletBalance < 0;
  const pendingDueAmount = hasPendingDue ? Math.abs(walletBalance) : 0;
  const isAcceptanceLocked = walletLoaded && walletBalance <= 0;
  const [withdrawAmount, setWithdrawAmount] = useState('1000');
  const [showTopUp, setShowTopUp] = useState(isAcceptanceLocked || openTopUpNonce > 0);
  const [topUpAmountInput, setTopUpAmountInput] = useState('');
  const [topUpMethod, setTopUpMethod] = useState<DriverTopUpMethod>('easypaisa');
  const [mobileNumber, setMobileNumber] = useState('');
  const [showProviderAccount, setShowProviderAccount] = useState(false);

  useEffect(() => {
    if (openTopUpNonce > 0) {
      setShowTopUp(true);
    }
  }, [openTopUpNonce]);

  // Bank transfer state (details loaded strictly from Firestore; never hardcoded)
  const [showFullIban, setShowFullIban] = useState(false);
  const [transferRef, setTransferRef] = useState('');
  const [transferDate, setTransferDate] = useState('');
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [receiptError, setReceiptError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [topUpError, setTopUpError] = useState<string | null>(null);
  const [topUpNotice, setTopUpNotice] = useState<string | null>(null);
  const [submittingTopUp, setSubmittingTopUp] = useState(false);
  const submitLockRef = useRef(false);

  // Authenticated receipt viewer state
  const [previewReceipt, setPreviewReceipt] = useState<{
    url: string;
    contentType: string;
    title: string;
  } | null>(null);
  const [loadingReceiptId, setLoadingReceiptId] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (previewReceipt?.url) {
        URL.revokeObjectURL(previewReceipt.url);
      }
    };
  }, [previewReceipt]);

  const bankDetailsReady = Boolean(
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

  const preferred = paymentAccounts.preferredMethod;
  const preferredLabel = formatDriverPaymentLabel(preferred);
  const preferredSummary = getMethodStatusSummary(preferred, paymentAccounts);

  const handleRequestPayout = () => {
    const amount = Math.round(Number(withdrawAmount) || 0);
    if (amount < 100) {
      onNotify('Kam az kam Rs. 100 payout request karein');
      return;
    }
    if (amount > walletBalance) {
      onNotify('Aapke wallet mein kaafi balance nahi hai');
      return;
    }
    if (
      (preferred === 'easypaisa' && !paymentAccounts.easypaisaNumber.trim()) ||
      (preferred === 'jazzcash' && !paymentAccounts.jazzcashNumber.trim()) ||
      (preferred === 'bank' && !paymentAccounts.bankAccountOrIban.trim())
    ) {
      onNotify(`Pehle apna ${preferredLabel} account number save karein`);
      onOpenPayments();
      return;
    }
    onWithdraw(amount, preferredLabel);
  };

  const handleCopyIban = async () => {
    if (!bankConfig?.iban) return;
    try {
      await navigator.clipboard.writeText(bankConfig.iban);
      onNotify('IBAN copied to clipboard.');
    } catch {
      onNotify('Could not copy automatically — reveal and copy manually.');
    }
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
      setReceiptError(
        'Image file exceeds 12 MB before compression. Please choose a smaller screenshot or photo.'
      );
      return;
    }
    setReceiptFile(file);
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
      const msg =
        err instanceof Error && err.message
          ? err.message
          : 'Could not load receipt preview.';
      onNotify(msg);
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

    if (topUpMethod === 'jazzcash' || topUpMethod === 'easypaisa') {
      const cleanedMobile = mobileNumber.replace(/[\s\-]/g, '');
      if (!/^(\+92|0)3\d{9}$/.test(cleanedMobile)) {
        setTopUpError(
          `Enter a valid Pakistani mobile number for ${topUpMethod === 'jazzcash' ? 'JazzCash' : 'EasyPaisa'} (e.g. 03001234567).`
        );
        return;
      }
    } else {
      if (!bankDetailsReady || !bankConfig) {
        setTopUpError('Bank-transfer details are not available yet. Submission is disabled.');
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
      const msg =
        err instanceof Error && err.message
          ? err.message
          : 'Could not submit top-up request. Please try again.';
      setTopUpError(msg);
    } finally {
      submitLockRef.current = false;
      setSubmittingTopUp(false);
    }
  };

  return (
    <div className="space-y-4 pb-20">
      {/* Header with Back Arrow */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-[38px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-900 shadow-sm transition-colors hover:bg-slate-900 hover:text-[#A7F432] dark:border-neutral-700 dark:bg-neutral-900 dark:text-white cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" strokeWidth={2.5} />
          Driver Mode
        </button>
        <span className="text-[11px] font-semibold text-slate-500 dark:text-neutral-400">
          Driver Wallet
        </span>
      </div>

      {/* Ride Acceptance / Pending Due Info Banner (Never blocks going online) */}
      {isAcceptanceLocked && (
        <div
          role="status"
          className={`flex items-start gap-2.5 rounded-2xl border p-3.5 ${
            hasPendingDue
              ? 'border-red-300 bg-red-50 text-red-950 dark:border-red-800 dark:bg-red-950/60 dark:text-red-100'
              : 'border-amber-300 bg-amber-50 text-amber-950 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-100'
          }`}
        >
          <Info
            className={`mt-0.5 h-4 w-4 shrink-0 ${
              hasPendingDue ? 'text-red-600 dark:text-red-400' : 'text-amber-600 dark:text-amber-400'
            }`}
          />
          <div className="min-w-0 text-xs leading-relaxed">
            <div className="font-bold">
              {hasPendingDue
                ? `Pending commission due: ${formatINR(pendingDueAmount)} — top up to accept rides`
                : 'Online allowed at Rs. 0; ride acceptance locked until top-up'}
            </div>
            <p className="mt-0.5 text-[11px] opacity-85">
              {hasPendingDue
                ? 'You can still go online, but ride acceptance stays locked until an approved top-up settles your due and brings your balance above Rs. 0.'
                : 'There is no minimum balance required to go online. Top up your wallet above Rs. 0 to accept new rides; commission & tax auto-deduct on ride completion.'}
            </p>
          </div>
        </div>
      )}

      {/* Main Dark Balance Card */}
      <div className="rounded-2xl border border-slate-900 bg-slate-900 p-4 text-white space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#A7F432]">
              <Wallet className="h-3.5 w-3.5" />
              Live Driver Wallet Balance
            </div>
            <div
              className={`mt-1 font-mono text-3xl font-extrabold tabular-nums ${
                hasPendingDue ? 'text-red-400' : 'text-white'
              }`}
            >
              {walletLoaded ? formatINR(walletBalance) : 'Loading…'}
            </div>
            {hasPendingDue && (
              <div className="mt-1 inline-block rounded-md bg-red-500/20 px-2 py-0.5 text-[10px] font-bold text-red-300">
                Pending commission due: {formatINR(pendingDueAmount)} · settles first on top-up
              </div>
            )}
            <div className="mt-1 text-[11px] text-slate-400">
              Commission {commissionPct}% · Tax {totalTaxPct}% auto-deducted on ride completion
            </div>
          </div>
          <div className="rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-right">
            <div className="text-[10px] text-slate-400">Today</div>
            <div className="font-mono text-sm font-bold tabular-nums text-[#A7F432]">
              {formatINR(todayEarnings)}
            </div>
            <div className="text-[10px] text-slate-400">{todayTrips} trips</div>
          </div>
        </div>

        {/* Active Payout Account Preview */}
        <button
          type="button"
          onClick={onOpenPayments}
          className="flex w-full items-center justify-between gap-3 rounded-xl border border-slate-700 bg-slate-800/80 px-3 py-2.5 text-left transition-colors hover:border-[#A7F432] cursor-pointer"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#A7F432] text-slate-900">
              {getDriverPaymentIcon(preferred, 'h-4 w-4')}
            </span>
            <div className="min-w-0">
              <div className="text-xs font-bold text-white">
                Payout: {preferredLabel}
              </div>
              <div className="truncate text-[11px] text-slate-300">
                {preferredSummary}
              </div>
            </div>
          </div>
          <span className="text-[11px] font-bold text-[#A7F432] whitespace-nowrap">
            Change
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            setShowTopUp((v) => !v);
            setTopUpError(null);
            setTopUpNotice(null);
          }}
          className="flex min-h-[44px] w-full items-center justify-center rounded-xl bg-[#A7F432] font-bold text-slate-950 transition-colors hover:bg-[#95E31F] cursor-pointer"
        >
          {showTopUp ? 'Hide Top-Up Form' : 'Request Top Up'}
        </button>

        {showTopUp && (
          <div className="space-y-3 rounded-2xl border border-amber-400/50 bg-slate-950 p-3.5">
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold text-white">Wallet Top-Up Request</span>
              <button
                type="button"
                onClick={() => setShowTopUp(false)}
                aria-label="Close top-up form"
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Honesty Banner */}
            <div className="text-slate-400 text-[11px] leading-relaxed">
              
              <span>
                {topUpMethod === 'bank' ? (
                  <>
                    <strong>Manual verification required</strong> — transfer to the bank account below, upload your receipt, and submit. Your balance will NOT change until Admin verifies the transfer.
                  </>
                ) : (
                  <>
                    Your balance updates after receipt verification / Admin approval.
                  </>
                )}
              </span>
            </div>

            {/* Payment Method Selector: EasyPaisa, JazzCash, Meezan Bank ONLY */}
            <div>
              <div className="mb-1.5 text-[11px] font-semibold text-slate-300">
                Payment method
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
                      setTopUpError(null);
                      setReceiptError(null);
                      setTopUpNotice(null);
                    }}
                    className={
                      topUpMethod === m.id
                        ? 'min-h-[40px] rounded-xl bg-white px-2 text-xs font-bold text-slate-950 cursor-pointer'
                        : 'min-h-[40px] rounded-xl border border-slate-700 bg-slate-900 px-2 text-xs font-semibold text-white hover:border-slate-500 cursor-pointer'
                    }
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Saved Admin EasyPaisa / JazzCash Details Card (never invented) */}
            {(topUpMethod === 'easypaisa' || topUpMethod === 'jazzcash') && (
              <div className="rounded-xl border border-slate-700 bg-slate-900 p-3 space-y-2 text-xs">
                {!walletProviderDetailsLoaded ? (
                  <div className="flex items-center gap-2 text-slate-300">
                    <Loader2 className="h-4 w-4 animate-spin text-[#A7F432]" />
                    <span>Checking saved {topUpMethod === 'easypaisa' ? 'EasyPaisa' : 'JazzCash'} details…</span>
                  </div>
                ) : !selectedMobileDetail || !selectedMobileDetail.active || !selectedMobileDetail.accountNumber ? (
                  <div className="flex items-start gap-2 text-amber-200">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                    <span>
                      {topUpMethod === 'easypaisa' ? 'EasyPaisa' : 'JazzCash'} company account details are not available yet. You can still record a pending-verification request with your mobile number below — your balance will NOT change until verified.
                    </span>
                  </div>
                ) : (
                  <>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-[#A7F432]">
                        {selectedMobileDetail.label} Account
                      </span>
                      <span className="rounded-md border border-emerald-500/30 bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300">
                        Verified Driver View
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
                            onNotify(`${selectedMobileDetail.label} account copied.`);
                          } catch {
                            onNotify('Could not copy automatically — reveal and copy manually.');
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

            {/* Saved Admin Meezan Bank Details Card (loaded live from Firestore paymentMethods/pm-1798533870854) */}
            {topUpMethod === 'bank' && (
              <div className="rounded-xl border border-slate-700 bg-slate-900 p-3 space-y-2.5">
                {!bankConfigLoaded ? (
                  <div className="flex items-center gap-2 text-xs text-slate-300">
                    <Loader2 className="h-4 w-4 animate-spin text-[#A7F432]" />
                    <span>Loading saved bank-transfer details…</span>
                  </div>
                ) : bankConfigError ? (
                  <div className="flex items-start gap-2 text-xs text-amber-200">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                    <span>
                      Bank-transfer details could not be loaded. Please ensure your driver profile is registered and your email is verified.
                    </span>
                  </div>
                ) : !bankConfig ? (
                  <div className="flex items-start gap-2 text-xs text-amber-200">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                    <span>
                      Bank-transfer details are not available yet. Admin must save verified bank details before bank-transfer top-ups can be submitted.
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
                      Bank-transfer details are incomplete. Submission is disabled until Admin completes them.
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
                        Verified Driver View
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
                      <div className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 space-y-2">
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

            {/* Preset Amount Chips */}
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
                          : 'min-h-[38px] rounded-xl border border-slate-700 bg-slate-900 text-xs font-bold text-white hover:border-slate-500 cursor-pointer'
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
                  placeholder="Custom amount (min 100)"
                  className="w-full bg-transparent font-mono text-sm font-bold tabular-nums text-white outline-none placeholder:text-slate-500"
                  aria-label="Custom top-up amount"
                />
              </div>
            </div>

            {/* Method-specific fields */}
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
                    aria-label="Bank transaction reference ID"
                  />
                  <input
                    type="date"
                    value={transferDate}
                    onChange={(e) => setTransferDate(e.target.value)}
                    className="w-full rounded-xl border border-slate-700 bg-slate-800 px-3 py-2.5 text-xs text-white outline-none"
                    aria-label="Transfer date"
                  />
                </div>

                {/* Required Receipt Upload */}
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
                    id="driver-bank-receipt-input"
                  />
                  {!receiptFile ? (
                    <label
                      htmlFor="driver-bank-receipt-input"
                      className="flex min-h-[54px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-slate-600 bg-slate-900 px-3 py-3 text-xs font-semibold text-slate-200 transition-colors hover:border-[#A7F432] hover:text-[#A7F432]"
                    >
                      <Upload className="h-4 w-4 shrink-0" />
                      <span>Upload transfer receipt (JPG/PNG/WebP auto-compressed, PDF max 650 KB)</span>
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
                placeholder={`${topUpMethod === 'jazzcash' ? 'JazzCash' : 'EasyPaisa'} mobile (03XXXXXXXXX)`}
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
                ? 'Submit Bank Transfer Request (Pending Verification)'
                : 'Record Top-Up Request (Pending Verification)'}
            </button>
          </div>
        )}
      </div>

      {/* Payout / Withdraw Card */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-100">
        <div>
          <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
            Withdraw to {preferredLabel}
          </h3>
          <p className="mt-0.5 text-[11px] text-slate-500 dark:text-neutral-400">
            Apni balance {preferredLabel} ({preferredSummary}) mein nikalne ke liye request lagayein.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex flex-1 items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 dark:border-neutral-700 dark:bg-neutral-800">
            <span className="font-mono text-xs font-semibold text-slate-500 dark:text-neutral-400">
              Rs.
            </span>
            <input
              type="number"
              min={100}
              step={100}
              value={withdrawAmount}
              onChange={(e) => setWithdrawAmount(e.target.value)}
              className="w-full bg-transparent font-mono text-sm font-bold tabular-nums text-slate-900 outline-none dark:text-white"
              aria-label="Withdraw amount"
            />
          </div>
          <button
            type="button"
            onClick={handleRequestPayout}
            className="min-h-[44px] rounded-xl bg-[#A7F432] px-4 text-xs font-bold text-slate-900 transition-colors hover:bg-[#95E31F] whitespace-nowrap cursor-pointer"
          >
            Request Payout
          </button>
        </div>
      </div>

      {/* Persisted Wallet Ledger */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-100">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
            Wallet Ledger ({transactions.length})
          </h3>
          <span className="text-[11px] text-slate-500 dark:text-neutral-400">
            Live history
          </span>
        </div>

        {transactions.length === 0 ? (
          <p className="py-6 text-center text-xs text-slate-500 dark:text-neutral-400">
            No wallet transactions recorded yet.
          </p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-neutral-800">
            {transactions.map((tx) => {
              const isPendingTopUp =
                tx.status === 'pending_verification';
              const isApprovedTopUp =
                tx.type === 'topup_request' && tx.status === 'approved';
              const isRejectedTopUp =
                tx.type === 'topup_request' && tx.status === 'rejected';
              const isCredit = (!isPendingTopUp && !isRejectedTopUp && tx.amount > 0) || isApprovedTopUp;
              const statusBadge = formatStatusLabel(tx.status);

              return (
                <div key={tx.id} className="space-y-1.5 py-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <span
                        className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                          isPendingTopUp
                            ? 'bg-amber-100 text-amber-700 dark:bg-amber-950/70 dark:text-amber-300'
                            : isRejectedTopUp
                            ? 'bg-red-100 text-red-700 dark:bg-red-950/70 dark:text-red-300'
                            : isCredit
                            ? 'bg-[#ECFCCB] text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300'
                            : 'bg-slate-100 text-slate-700 dark:bg-neutral-800 dark:text-neutral-300'
                        }`}
                      >
                        {isPendingTopUp ? (
                          <Clock className="h-4 w-4" />
                        ) : isCredit ? (
                          <ArrowDownLeft className="h-4 w-4" />
                        ) : (
                          <ArrowUpRight className="h-4 w-4" />
                        )}
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-900 dark:text-white leading-snug">
                          {tx.title}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10px] text-slate-500 dark:text-neutral-400">
                          <span>{formatTxTypeLabel(tx.type)}</span>
                          <span>·</span>
                          <span>{tx.date}</span>
                          {tx.rideId && (
                            <>
                              <span>·</span>
                              <span className="font-mono">
                                Ride {tx.rideId.slice(0, 10)}
                              </span>
                            </>
                          )}
                          {tx.transferRef && (
                            <>
                              <span>·</span>
                              <span className="font-mono">Ref {tx.transferRef}</span>
                            </>
                          )}
                          {!tx.transferRef && tx.accountRef && (
                            <>
                              <span>·</span>
                              <span className="font-mono">
                                {maskAccountRef(tx.accountRef)}
                              </span>
                            </>
                          )}
                        </div>
                        {tx.receiptId && (
                          <button
                            type="button"
                            onClick={() => handleOpenMyReceipt(tx)}
                            disabled={loadingReceiptId === tx.id}
                            className="mt-1 inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-bold text-slate-700 hover:border-slate-400 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200 cursor-pointer"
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
                          <div className="mt-1 text-[10px] text-red-600 dark:text-red-400">
                            Note: {tx.reviewNote}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="shrink-0 text-right space-y-1">
                      <div
                        className={`font-mono text-xs font-bold tabular-nums whitespace-nowrap ${
                          isPendingTopUp
                            ? 'text-amber-700 dark:text-amber-300'
                            : isRejectedTopUp
                            ? 'text-red-600 line-through dark:text-red-400'
                            : isCredit
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-slate-900 dark:text-neutral-100'
                        }`}
                      >
                        {isPendingTopUp || isRejectedTopUp
                          ? formatINR(Math.abs(tx.amount))
                          : `${tx.amount >= 0 ? '+' : '-'}${formatINR(Math.abs(tx.amount))}`}
                      </div>
                      <span
                        className={`inline-block rounded-md border px-1.5 py-0.5 text-[10px] font-bold ${statusBadge.className}`}
                      >
                        {statusBadge.label}
                      </span>
                    </div>
                  </div>

                  {/* Breakdown row for ride commission/tax deductions */}
                  {(tx.fareAmount !== undefined || tx.balanceAfter !== undefined) && (
                    <div className="ml-10 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg bg-slate-50 px-2.5 py-1.5 font-mono text-[10px] text-slate-600 dark:bg-neutral-800/70 dark:text-neutral-300">
                      {tx.fareAmount !== undefined && (
                        <span>Fare: {formatINR(tx.fareAmount)}</span>
                      )}
                      {tx.commissionAmount !== undefined && (
                        <span>Comm: -{formatINR(tx.commissionAmount)}</span>
                      )}
                      {tx.taxAmount !== undefined && (
                        <span>Tax: -{formatINR(tx.taxAmount)}</span>
                      )}
                      {tx.netEffect !== undefined && (
                        <span>Net: {tx.netEffect >= 0 ? '+' : '-'}{formatINR(Math.abs(tx.netEffect))}</span>
                      )}
                      {tx.balanceAfter !== undefined && (
                        <span className="font-bold text-slate-900 dark:text-white">
                          Bal: {formatINR(tx.balanceAfter)}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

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
