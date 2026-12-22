import { useState } from 'react';
import {
  ArrowLeft,
  Banknote,
  Building2,
  Check,
  Save,
  Smartphone,
  Wallet,
} from 'lucide-react';
import {
  DriverPaymentAccounts,
  DriverPaymentMethod,
  PaymentMethod,
} from '../types/ride';

export const DEFAULT_DRIVER_PAYMENT_ACCOUNTS: DriverPaymentAccounts = {
  preferredMethod: 'cash',
  easypaisaNumber: '',
  easypaisaTitle: '',
  jazzcashNumber: '',
  jazzcashTitle: '',
  cashEnabled: true,
  bankName: 'Meezan Bank',
  bankAccountTitle: '',
  bankAccountOrIban: '',
};

export const DRIVER_PAYMENT_OPTIONS: Array<{
  id: DriverPaymentMethod;
  label: string;
  shortDesc: string;
  accentBg: string;
  accentText: string;
  accentBorder: string;
}> = [
  {
    id: 'easypaisa',
    label: 'EasyPaisa',
    shortDesc: 'Mobile Wallet',
    accentBg: 'bg-emerald-50',
    accentText: 'text-emerald-700',
    accentBorder: 'border-emerald-300',
  },
  {
    id: 'jazzcash',
    label: 'JazzCash',
    shortDesc: 'Mobile Wallet',
    accentBg: 'bg-rose-50',
    accentText: 'text-rose-700',
    accentBorder: 'border-rose-300',
  },
  {
    id: 'cash',
    label: 'Cash',
    shortDesc: 'Hand to Hand',
    accentBg: 'bg-lime-50',
    accentText: 'text-lime-800',
    accentBorder: 'border-lime-300',
  },
  {
    id: 'bank',
    label: 'Bank',
    shortDesc: 'IBAN / Account',
    accentBg: 'bg-sky-50',
    accentText: 'text-sky-700',
    accentBorder: 'border-sky-300',
  },
];

const PAKISTAN_BANKS = [
  'Meezan Bank',
  'HBL (Habib Bank)',
  'UBL (United Bank)',
  'MCB Bank',
  'Allied Bank (ABL)',
  'Bank Alfalah',
  'NBP (National Bank)',
  'Faysal Bank',
  'Askari Bank',
  'Bank of Punjab (BOP)',
  'Other Bank',
];

export function formatDriverPaymentLabel(method: PaymentMethod): string {
  switch (method) {
    case 'easypaisa':
      return 'EasyPaisa';
    case 'jazzcash':
    case 'upi':
      return 'JazzCash';
    case 'bank':
    case 'card':
      return 'Bank';
    case 'wallet':
      return 'Wallet';
    default:
      return 'Cash';
  }
}

export function getDriverPaymentIcon(id: DriverPaymentMethod, className = 'h-4 w-4') {
  switch (id) {
    case 'easypaisa':
      return <Smartphone className={className} />;
    case 'jazzcash':
      return <Wallet className={className} />;
    case 'bank':
      return <Building2 className={className} />;
    default:
      return <Banknote className={className} />;
  }
}

export function getMethodStatusSummary(
  method: DriverPaymentMethod,
  accounts: DriverPaymentAccounts
): string {
  switch (method) {
    case 'easypaisa':
      return accounts.easypaisaNumber.trim()
        ? accounts.easypaisaNumber.trim()
        : 'Add number';
    case 'jazzcash':
      return accounts.jazzcashNumber.trim()
        ? accounts.jazzcashNumber.trim()
        : 'Add number';
    case 'bank':
      return accounts.bankAccountOrIban.trim()
        ? `${accounts.bankName.split(' ')[0]} · ${accounts.bankAccountOrIban.trim().slice(-4)}`
        : 'Add IBAN';
    default:
      return accounts.cashEnabled ? 'Enabled' : 'Paused';
  }
}

interface DriverPaymentsPanelProps {
  accounts: DriverPaymentAccounts;
  initialFocus?: DriverPaymentMethod;
  onSave: (next: DriverPaymentAccounts) => void;
  onBack: () => void;
  onNotify: (msg: string) => void;
}

export function DriverPaymentsPanel({
  accounts,
  initialFocus,
  onSave,
  onBack,
  onNotify,
}: DriverPaymentsPanelProps) {
  const [draft, setDraft] = useState<DriverPaymentAccounts>({
    ...DEFAULT_DRIVER_PAYMENT_ACCOUNTS,
    ...accounts,
  });
  const [activeTab, setActiveTab] = useState<DriverPaymentMethod>(
    initialFocus ?? accounts.preferredMethod ?? 'easypaisa'
  );

  const handleSave = () => {
    if (draft.preferredMethod === 'easypaisa' && !draft.easypaisaNumber.trim()) {
      onNotify('Please enter your EasyPaisa mobile number or pick another default method');
      setActiveTab('easypaisa');
      return;
    }
    if (draft.preferredMethod === 'jazzcash' && !draft.jazzcashNumber.trim()) {
      onNotify('Please enter your JazzCash mobile number or pick another default method');
      setActiveTab('jazzcash');
      return;
    }
    if (draft.preferredMethod === 'bank' && !draft.bankAccountOrIban.trim()) {
      onNotify('Please enter your Bank account number / IBAN or pick another default method');
      setActiveTab('bank');
      return;
    }

    onSave(draft);
    onNotify(`Saved! Default method: ${formatDriverPaymentLabel(draft.preferredMethod)}`);
    onBack();
  };

  return (
    <div className="space-y-4">
      {/* Header with Back Arrow */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-[38px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-900 shadow-sm transition-colors hover:bg-slate-900 hover:text-[#A7F432] cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" strokeWidth={2.5} />
          Driver Mode
        </button>
        <span className="text-[11px] font-semibold text-slate-500">
          Payment &amp; Payouts
        </span>
      </div>

      {/* Main Card */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-4">
        <div>
          <h3 className="font-display text-base font-extrabold text-slate-900">
            Payment Methods
          </h3>
          <p className="mt-0.5 text-xs text-slate-500">
            Apne rides aur payouts ke liye EasyPaisa, JazzCash, Cash ya Bank account set karein.
          </p>
        </div>

        {/* 2x2 Method Selector Grid */}
        <div className="grid grid-cols-2 gap-2">
          {DRIVER_PAYMENT_OPTIONS.map((opt) => {
            const isPreferred = draft.preferredMethod === opt.id;
            const isFocused = activeTab === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setActiveTab(opt.id);
                  setDraft((prev) => ({ ...prev, preferredMethod: opt.id }));
                }}
                className={`relative flex flex-col items-start rounded-xl border p-3 text-left transition-colors cursor-pointer ${
                  isFocused
                    ? 'border-slate-900 bg-slate-900 text-white'
                    : isPreferred
                    ? `${opt.accentBorder} ${opt.accentBg} text-slate-900`
                    : 'border-slate-200 bg-slate-50 text-slate-800 hover:border-slate-400 hover:bg-white'
                }`}
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <span
                    className={`flex h-8 w-8 items-center justify-center rounded-lg ${
                      isFocused
                        ? 'bg-[#A7F432] text-slate-900'
                        : `${opt.accentBg} ${opt.accentText} border ${opt.accentBorder}`
                    }`}
                  >
                    {getDriverPaymentIcon(opt.id, 'h-4 w-4')}
                  </span>
                  {isPreferred && (
                    <span
                      className={`inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
                        isFocused
                          ? 'bg-[#A7F432] text-slate-900'
                          : 'bg-slate-900 text-[#A7F432]'
                      }`}
                    >
                      <Check className="h-2.5 w-2.5" strokeWidth={3} />
                      Default
                    </span>
                  )}
                </div>
                <div className="mt-2 font-display text-sm font-bold">{opt.label}</div>
                <div
                  className={`mt-0.5 truncate w-full text-[11px] font-medium ${
                    isFocused ? 'text-slate-300' : 'text-slate-500'
                  }`}
                >
                  {getMethodStatusSummary(opt.id, draft)}
                </div>
              </button>
            );
          })}
        </div>

        {/* Active Method Form */}
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-3">
          {activeTab === 'easypaisa' && (
            <>
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-900">EasyPaisa Account Details</span>
                <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800">
                  Mobile Wallet
                </span>
              </div>
              <div className="space-y-2.5">
                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-slate-600">
                    EasyPaisa Mobile Number
                  </span>
                  <input
                    type="tel"
                    inputMode="tel"
                    placeholder="0345-1234567"
                    value={draft.easypaisaNumber}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, easypaisaNumber: e.target.value }))
                    }
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 font-mono text-sm text-slate-900 outline-none focus:border-slate-900"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-slate-600">
                    Account Title (Name)
                  </span>
                  <input
                    type="text"
                    placeholder="e.g. Bilal Ahmed"
                    value={draft.easypaisaTitle}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, easypaisaTitle: e.target.value }))
                    }
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-slate-900"
                  />
                </label>
              </div>
            </>
          )}

          {activeTab === 'jazzcash' && (
            <>
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-900">JazzCash Account Details</span>
                <span className="rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold text-rose-800">
                  Mobile Wallet
                </span>
              </div>
              <div className="space-y-2.5">
                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-slate-600">
                    JazzCash Mobile Number
                  </span>
                  <input
                    type="tel"
                    inputMode="tel"
                    placeholder="0300-1234567"
                    value={draft.jazzcashNumber}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, jazzcashNumber: e.target.value }))
                    }
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 font-mono text-sm text-slate-900 outline-none focus:border-slate-900"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-slate-600">
                    Account Title (Name)
                  </span>
                  <input
                    type="text"
                    placeholder="e.g. Bilal Ahmed"
                    value={draft.jazzcashTitle}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, jazzcashTitle: e.target.value }))
                    }
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-slate-900"
                  />
                </label>
              </div>
            </>
          )}

          {activeTab === 'cash' && (
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-xs font-bold text-slate-900">Accept Cash Payments</div>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  Customer se ride complete hone par seedha naqad (cash) kiraya wasool karein.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={draft.cashEnabled}
                onClick={() =>
                  setDraft((prev) => ({ ...prev, cashEnabled: !prev.cashEnabled }))
                }
                className={`relative h-7 w-12 shrink-0 rounded-full transition-colors cursor-pointer ${
                  draft.cashEnabled ? 'bg-slate-900' : 'bg-slate-300'
                }`}
              >
                <span
                  className={`absolute top-1 h-5 w-5 rounded-full transition-transform ${
                    draft.cashEnabled
                      ? 'left-6 bg-[#A7F432]'
                      : 'left-1 bg-white'
                  }`}
                />
              </button>
            </div>
          )}

          {activeTab === 'bank' && (
            <>
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-900">Bank Account Details</span>
                <span className="rounded bg-sky-100 px-1.5 py-0.5 text-[10px] font-bold text-sky-800">
                  IBAN / Transfer
                </span>
              </div>
              <div className="space-y-2.5">
                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-slate-600">Select Bank</span>
                  <select
                    value={draft.bankName}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, bankName: e.target.value }))
                    }
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-slate-900"
                  >
                    {PAKISTAN_BANKS.map((bank) => (
                      <option key={bank} value={bank}>
                        {bank}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-slate-600">
                    Account Title
                  </span>
                  <input
                    type="text"
                    placeholder="e.g. Bilal Ahmed"
                    value={draft.bankAccountTitle}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, bankAccountTitle: e.target.value }))
                    }
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-slate-900"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-slate-600">
                    Account Number / IBAN
                  </span>
                  <input
                    type="text"
                    placeholder="PK00 MEZN 0000 0000 0000 0000"
                    value={draft.bankAccountOrIban}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, bankAccountOrIban: e.target.value }))
                    }
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 font-mono text-xs text-slate-900 outline-none focus:border-slate-900"
                  />
                </label>
              </div>
            </>
          )}
        </div>

        {/* Save Button */}
        <button
          type="button"
          onClick={handleSave}
          className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 text-sm font-bold text-[#A7F432] transition-colors hover:bg-slate-800 cursor-pointer"
        >
          <Save className="h-4 w-4" />
          Save Payment Methods
        </button>
      </div>
    </div>
  );
}
