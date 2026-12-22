import { useCallback, useEffect, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  ArrowLeft,
  CalendarClock,
  CheckCircle2,
  Cloud,
  Copy,
  Landmark,
  Loader2,
  Lock,
  LogOut,
  RefreshCw,
  Save,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import {
  AdminSettings,
  CompanyLedgerEntry,
  CompletedRide,
  CustomerProfile,
  DriverRegistrationData,
} from '../types/ride';
import { formatINR } from '../utils/fare';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  FIREBASE_PROJECT_ID,
  signInWithGoogle,
  signOutFirebase,
} from '../lib/firebase';
import {
  CloudCustomerRecord,
  CloudDriverRecord,
  addAdminEmailUid,
  adminUpdateCustomerStatus,
  adminUpdateDriverStatus,
  checkIsAdminUser,
  fetchAllCustomersForAdmin,
  fetchAllDriversForAdmin,
  fetchCloudAdminSettings,
  fetchCompanyLedgerForAdmin,
  fetchRidesForAdmin,
  saveCloudAdminSettings,
} from '../lib/firestoreService';

export const DEFAULT_ADMIN_SETTINGS: AdminSettings = {
  commissionPct: 10,
  praTaxPct: 5,
  whtTaxPct: 2,
  fedTaxPct: 0,
  payoutCutoff: '08:00 PM PKT',
  taxFilingDay: 15,
  adminPhone: '+92 300 1234567',
  adminEmail: 'admin@arifwalaride.pk',
  webhookEndpoint: '',
  autoDeductCommission: true,
  fareRates: [
    { vehicleId: 'moto', name: 'Bike (Moto)', baseFare: 60, perKmRate: 18, minFare: 80 },
    { vehicleId: 'auto', name: 'Auto / Rickshaw', baseFare: 90, perKmRate: 28, minFare: 120 },
    { vehicleId: 'mini', name: 'Mini Car', baseFare: 150, perKmRate: 42, minFare: 200 },
    { vehicleId: 'sedan', name: 'AC Sedan', baseFare: 220, perKmRate: 58, minFare: 300 },
    { vehicleId: 'freight', name: 'Loader / Freight', baseFare: 650, perKmRate: 95, minFare: 900 },
    { vehicleId: 'intercity', name: 'City to City', baseFare: 450, perKmRate: 52, minFare: 1200 },
  ],
};

type AdminTab = 'overview' | 'rates' | 'schedule' | 'approvals';

interface AdminLedgerPanelProps {
  firebaseUser: User | null;
  authReady: boolean;
  settings: AdminSettings;
  onUpdateSettings: (next: AdminSettings) => void;
  rides: CompletedRide[];
  driverEarnings: number;
  driverTrips: number;
  walletBalance: number;
  companyBalance: number;
  companyLedger: CompanyLedgerEntry[];
  driverProfile: DriverRegistrationData;
  onUpdateDriverProfile: (next: DriverRegistrationData) => void;
  customerProfile: CustomerProfile;
  onUpdateCustomerProfile: (next: CustomerProfile) => void;
  onBack: () => void;
  onNotify: (msg: string) => void;
}

export function AdminLedgerPanel({
  firebaseUser,
  authReady,
  settings,
  onUpdateSettings,
  rides,
  driverEarnings,
  driverTrips,
  walletBalance,
  companyBalance,
  companyLedger,
  driverProfile,
  onUpdateDriverProfile,
  customerProfile,
  onUpdateCustomerProfile,
  onBack,
  onNotify,
}: AdminLedgerPanelProps) {
  const [tab, setTab] = useState<AdminTab>('overview');
  const [draft, setDraft] = useState<AdminSettings>(settings);

  // Auth & RBAC verification state
  const [isAdmin, setIsAdmin] = useState(false);
  const [checkingRole, setCheckingRole] = useState(true);
  const [authBusy, setAuthBusy] = useState(false);

  // Live Firestore admin datasets
  const [loadingCloud, setLoadingCloud] = useState(false);
  const [savingCloud, setSavingCloud] = useState(false);
  const [cloudError, setCloudError] = useState<string | null>(null);
  const [cloudDrivers, setCloudDrivers] = useState<CloudDriverRecord[]>([]);
  const [cloudCustomers, setCloudCustomers] = useState<CloudCustomerRecord[]>([]);
  const [cloudLedger, setCloudLedger] = useState<CompanyLedgerEntry[]>([]);
  const [cloudRides, setCloudRides] = useState<CompletedRide[]>([]);
  const [cloudSyncedAt, setCloudSyncedAt] = useState<number | null>(null);

  // Add second admin form
  const [newAdminUid, setNewAdminUid] = useState('');
  const [newAdminEmail, setNewAdminEmail] = useState('');

  useEffect(() => {
    setDraft(settings);
  }, [settings]);

  useEffect(() => {
    if (!authReady) return;
    if (!firebaseUser) {
      setIsAdmin(false);
      setCheckingRole(false);
      return;
    }
    let active = true;
    setCheckingRole(true);
    checkIsAdminUser(firebaseUser.uid, firebaseUser.email, firebaseUser.emailVerified)
      .then((ok) => {
        if (active) setIsAdmin(ok);
      })
      .finally(() => {
        if (active) setCheckingRole(false);
      });
    return () => {
      active = false;
    };
  }, [authReady, firebaseUser]);

  const loadCloudData = useCallback(async () => {
    if (!firebaseUser || !isAdmin) return;
    setLoadingCloud(true);
    setCloudError(null);
    try {
      const [cloudCfg, drvList, custList, ledgerList, ridesList] = await Promise.all([
        fetchCloudAdminSettings().catch(() => null),
        fetchAllDriversForAdmin().catch(() => []),
        fetchAllCustomersForAdmin().catch(() => []),
        fetchCompanyLedgerForAdmin().catch(() => []),
        fetchRidesForAdmin().catch(() => []),
      ]);
      if (cloudCfg && cloudCfg.fareRates.length > 0) {
        setDraft(cloudCfg);
        onUpdateSettings(cloudCfg);
      }
      setCloudDrivers(drvList);
      setCloudCustomers(custList);
      setCloudLedger(ledgerList);
      setCloudRides(ridesList);
      setCloudSyncedAt(Date.now());
    } catch (err) {
      setCloudError(err instanceof Error ? err.message : 'Cloud sync failed');
    } finally {
      setLoadingCloud(false);
    }
  }, [firebaseUser, isAdmin, onUpdateSettings]);

  useEffect(() => {
    if (isAdmin && firebaseUser) {
      loadCloudData();
    }
  }, [isAdmin, firebaseUser, loadCloudData]);

  const mergedLedger = useMemo(() => {
    const map = new Map<string, CompanyLedgerEntry>();
    cloudLedger.forEach((e) => map.set(e.id, e));
    companyLedger.forEach((e) => {
      if (!map.has(e.id)) map.set(e.id, e);
    });
    return Array.from(map.values()).sort((a, b) => b.timestamp - a.timestamp);
  }, [cloudLedger, companyLedger]);

  const cloudCompanyBalance = useMemo(
    () => cloudLedger.reduce((sum, e) => sum + e.commissionAmount, 0),
    [cloudLedger]
  );

  const effectiveCompanyBalance = Math.max(cloudCompanyBalance, companyBalance);

  const metrics = useMemo(() => {
    const allRides = cloudRides.length > 0 ? cloudRides : rides;
    const completedRides = allRides.filter((r) => r.status === 'completed');
    const rideVolume = completedRides.reduce((sum, r) => sum + r.agreedFare, 0);
    const grossTotal = rideVolume + driverEarnings;
    const totalTrips = completedRides.length + driverTrips;

    const commissionPct = Math.max(0, Math.min(50, draft.commissionPct));
    const praPct = Math.max(0, Math.min(30, draft.praTaxPct));
    const whtPct = Math.max(0, Math.min(20, draft.whtTaxPct));
    const fedPct = Math.max(0, Math.min(20, draft.fedTaxPct));

    const companyCommission = Math.round((grossTotal * commissionPct) / 100);
    const praTax = Math.round((grossTotal * praPct) / 100);
    const whtTax = Math.round((grossTotal * whtPct) / 100);
    const fedTax = Math.round((grossTotal * fedPct) / 100);
    const totalGovtTaxes = praTax + whtTax + fedTax;
    const driverNetPayout = Math.max(0, grossTotal - companyCommission - totalGovtTaxes);

    return {
      grossTotal,
      totalTrips,
      companyCommission,
      praTax,
      whtTax,
      fedTax,
      totalGovtTaxes,
      driverNetPayout,
      totalTaxPct: praPct + whtPct + fedPct,
    };
  }, [cloudRides, rides, driverEarnings, driverTrips, draft]);

  const handleGoogleSignIn = async () => {
    setAuthBusy(true);
    setCloudError(null);
    try {
      await signInWithGoogle();
      onNotify('Signed in with Google');
    } catch (err) {
      setCloudError(err instanceof Error ? err.message : 'Google Sign-In cancelled');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    await signOutFirebase();
    setIsAdmin(false);
    onNotify('Signed out from Admin Panel');
  };

  const handleSaveSettings = async () => {
    setSavingCloud(true);
    setCloudError(null);
    try {
      await saveCloudAdminSettings(draft);
      onUpdateSettings(draft);
      setCloudSyncedAt(Date.now());
      onNotify('Rates, commission & taxes saved live to Firestore!');
    } catch (err) {
      setCloudError(err instanceof Error ? err.message : 'Could not save to Firestore');
      onNotify('Failed to save to cloud — check connection');
    } finally {
      setSavingCloud(false);
    }
  };

  const handleCopyReport = () => {
    const lines = [
      'Arifwala Ride App — Live Admin Ledger Report',
      `Project: ${FIREBASE_PROJECT_ID}`,
      `Total Trips: ${metrics.totalTrips}`,
      `Gross Fare Volume: ${formatINR(metrics.grossTotal)}`,
      `Company Khata (Auto-Cut): ${formatINR(effectiveCompanyBalance)}`,
      `Company Commission (${draft.commissionPct}%): ${formatINR(metrics.companyCommission)}`,
      `Govt Taxes (${metrics.totalTaxPct}%): ${formatINR(metrics.totalGovtTaxes)}`,
      `  - PRA Sales Tax (${draft.praTaxPct}%): ${formatINR(metrics.praTax)}`,
      `  - Withholding Tax (${draft.whtTaxPct}%): ${formatINR(metrics.whtTax)}`,
      `  - FED / Levy (${draft.fedTaxPct}%): ${formatINR(metrics.fedTax)}`,
      `Net Driver Payout: ${formatINR(metrics.driverNetPayout)}`,
      `Payout Cutoff: ${draft.payoutCutoff}`,
      `Monthly Tax Filing Day: ${draft.taxFilingDay}`,
    ];
    navigator.clipboard
      ?.writeText(lines.join('\n'))
      .then(() => onNotify('Ledger report copied to clipboard'))
      .catch(() => onNotify('Copy not supported in this browser'));
  };

  const handleUpdateFareRate = (
    idx: number,
    field: 'baseFare' | 'perKmRate' | 'minFare',
    val: number
  ) => {
    setDraft((prev) => ({
      ...prev,
      fareRates: prev.fareRates.map((item, i) =>
        i === idx ? { ...item, [field]: Math.max(0, val) } : item
      ),
    }));
  };

  const handleCloudDriverAction = async (
    driverId: string,
    status: DriverRegistrationData['registrationStatus']
  ) => {
    try {
      await adminUpdateDriverStatus(driverId, status);
      setCloudDrivers((prev) =>
        prev.map((d) => (d.id === driverId ? { ...d, registrationStatus: status } : d))
      );
      if (firebaseUser && driverId === firebaseUser.uid) {
        onUpdateDriverProfile({ ...driverProfile, registrationStatus: status });
      }
      onNotify(`Driver status updated to ${status}`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Update failed');
    }
  };

  const handleCloudCustomerAction = async (
    customerId: string,
    status: CustomerProfile['status']
  ) => {
    try {
      await adminUpdateCustomerStatus(customerId, status);
      setCloudCustomers((prev) =>
        prev.map((c) => (c.id === customerId ? { ...c, status } : c))
      );
      if (firebaseUser && customerId === firebaseUser.uid) {
        const otpCode =
          status === 'otp_sent'
            ? String(Math.floor(100000 + Math.random() * 900000))
            : customerProfile.otpCode;
        onUpdateCustomerProfile({
          ...customerProfile,
          status,
          adminApprovedAt: Date.now(),
          otpCode,
          otpExpiresAt: status === 'otp_sent' ? Date.now() + 180000 : customerProfile.otpExpiresAt,
        });
      }
      onNotify(`Customer status updated to ${status}`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Update failed');
    }
  };

  const handleAddAdmin = async () => {
    if (!newAdminUid.trim() || !newAdminEmail.trim()) {
      onNotify('Enter both Firebase Auth UID and Gmail address');
      return;
    }
    try {
      await addAdminEmailUid(newAdminUid.trim(), newAdminEmail.trim(), 'admin');
      setNewAdminUid('');
      setNewAdminEmail('');
      onNotify('New Admin UID added to Firestore /admins');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not add admin');
    }
  };

  // ---- AUTH GATE 1: Loading / Not Signed In ----
  if (!authReady || checkingRole) {
    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-[38px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-900 shadow-sm cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" strokeWidth={2.5} />
          Back
        </button>
        <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white p-8 text-center">
          <Loader2 className="h-6 w-6 animate-spin text-slate-900" />
          <p className="mt-2 text-xs font-semibold text-slate-600">
            Checking Firebase Admin access…
          </p>
        </div>
      </div>
    );
  }

  if (!firebaseUser) {
    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-[38px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-900 shadow-sm hover:bg-slate-900 hover:text-[#A7F432] cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" strokeWidth={2.5} />
          Back
        </button>

        <div className="rounded-2xl border border-slate-900 bg-slate-900 p-6 text-white space-y-4 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#A7F432] text-slate-900">
            <Lock className="h-6 w-6" />
          </div>
          <div>
            <h2 className="font-display text-lg font-extrabold">
              Protected Admin Panel
            </h2>
            <p className="mt-1 text-xs text-slate-300">
              Firebase Firestore database se live jurne aur rates, commission, taxes, aur KYC control karne ke liye apne verified Google Admin account se login karein.
            </p>
          </div>
          {cloudError && (
            <div className="rounded-xl bg-red-500/20 px-3 py-2 text-xs text-red-200">
              {cloudError}
            </div>
          )}
          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={authBusy}
            className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#A7F432] px-4 text-sm font-bold text-slate-900 hover:bg-[#95E31F] disabled:opacity-60 cursor-pointer"
          >
            {authBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
            Sign in with Google
          </button>
          <p className="text-[11px] text-slate-400">
            Owner account: <span className="font-mono text-slate-200">{BOOTSTRAPPED_ADMIN_EMAIL}</span>
          </p>
        </div>
      </div>
    );
  }

  // ---- AUTH GATE 2: Signed In, Not Admin ----
  if (!isAdmin) {
    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-[38px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-900 shadow-sm cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" strokeWidth={2.5} />
          Back
        </button>

        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-center space-y-3">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-amber-100 text-amber-800">
            <ShieldAlert className="h-5 w-5" />
          </div>
          <h2 className="font-display text-base font-extrabold text-slate-900">
            Admin Access Restricted
          </h2>
          <p className="text-xs text-slate-700">
            Aap <strong>{firebaseUser.email}</strong> se login hain, lekin yeh account Admin registry mein shamil nahi hai.
          </p>
          <p className="font-mono text-[10px] text-slate-500">
            UID: {firebaseUser.uid}
          </p>
          <button
            type="button"
            onClick={handleSignOut}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-slate-900 px-4 text-xs font-bold text-white cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out &amp; Switch Account
          </button>
        </div>
      </div>
    );
  }

  // ---- AUTHORIZED ADMIN DASHBOARD ----
  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-[38px] items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-900 shadow-sm transition-colors hover:bg-slate-900 hover:text-[#A7F432] cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" strokeWidth={2.5} />
          Back
        </button>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={loadCloudData}
            disabled={loadingCloud}
            aria-label="Refresh Firestore data"
            className="flex h-[36px] w-[36px] items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:border-slate-900 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loadingCloud ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            onClick={handleSignOut}
            className="inline-flex h-[36px] items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 text-[11px] font-bold text-slate-700 hover:bg-red-50 hover:text-red-700 cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            Logout
          </button>
        </div>
      </div>

      {/* Live Cloud Status Strip */}
      <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11px]">
        <div className="flex items-center gap-1.5 min-w-0 font-semibold text-emerald-900">
          <Cloud className="h-3.5 w-3.5 shrink-0 text-emerald-700" />
          <span className="truncate">
            Firestore Live · {firebaseUser.email}
          </span>
        </div>
        <span className="font-mono text-[10px] text-emerald-700 shrink-0">
          {cloudSyncedAt ? 'Synced' : 'Ready'}
        </span>
      </div>

      {cloudError && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
          {cloudError}
        </div>
      )}

      {/* Sub-Navigation Tabs */}
      <div className="grid grid-cols-4 gap-1 rounded-xl border border-slate-200 bg-white p-1">
        {(
          [
            { id: 'overview', label: 'Kamai', Icon: Landmark },
            { id: 'rates', label: 'Rates/Tax', Icon: SlidersHorizontal },
            { id: 'schedule', label: 'Schedule', Icon: CalendarClock },
            { id: 'approvals', label: `KYC (${cloudDrivers.length + cloudCustomers.length})`, Icon: UserCheck },
          ] as Array<{ id: AdminTab; label: string; Icon: typeof Landmark }>
        ).map(({ id, label, Icon }) => {
          const active = tab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`flex min-h-[40px] flex-col items-center justify-center gap-0.5 rounded-lg text-[10px] font-bold transition-colors cursor-pointer ${
                active
                  ? 'bg-slate-900 text-[#A7F432]'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span className="truncate max-w-full px-1">{label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: OVERVIEW */}
      {tab === 'overview' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-900 bg-slate-900 p-4 text-white space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-[11px] font-semibold text-[#A7F432]">
                  Gross Fare Volume ({metrics.totalTrips} trips)
                </div>
                <div className="mt-1 font-mono text-3xl font-extrabold tabular-nums">
                  {formatINR(metrics.grossTotal)}
                </div>
              </div>
              <button
                type="button"
                onClick={handleCopyReport}
                className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 text-[11px] font-bold text-white hover:border-[#A7F432] hover:text-[#A7F432] cursor-pointer"
              >
                <Copy className="h-3.5 w-3.5" />
                Copy
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2 border-t border-slate-800 pt-3">
              <div className="rounded-xl bg-slate-800/80 p-2.5">
                <div className="text-[10px] text-slate-400">
                  Company Commission ({draft.commissionPct}%)
                </div>
                <div className="mt-0.5 font-mono text-base font-bold tabular-nums text-[#A7F432]">
                  {formatINR(metrics.companyCommission)}
                </div>
              </div>
              <div className="rounded-xl bg-slate-800/80 p-2.5">
                <div className="text-[10px] text-slate-400">
                  Govt Taxes ({metrics.totalTaxPct}%)
                </div>
                <div className="mt-0.5 font-mono text-base font-bold tabular-nums text-amber-300">
                  {formatINR(metrics.totalGovtTaxes)}
                </div>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2.5">
            <h3 className="font-display text-sm font-bold text-slate-900">
              Revenue &amp; Tax Breakdown
            </h3>
            <div className="divide-y divide-slate-100 text-xs">
              <div className="flex items-center justify-between py-2">
                <span className="text-slate-600">Net Driver Payout</span>
                <span className="font-mono font-bold tabular-nums text-slate-900">
                  {formatINR(metrics.driverNetPayout)}
                </span>
              </div>
              <div className="flex items-center justify-between py-2">
                <span className="text-slate-600">PRA Sales Tax ({draft.praTaxPct}%)</span>
                <span className="font-mono font-bold tabular-nums text-slate-900">
                  {formatINR(metrics.praTax)}
                </span>
              </div>
              <div className="flex items-center justify-between py-2">
                <span className="text-slate-600">WHT Tax ({draft.whtTaxPct}%)</span>
                <span className="font-mono font-bold tabular-nums text-slate-900">
                  {formatINR(metrics.whtTax)}
                </span>
              </div>
              <div className="flex items-center justify-between py-2">
                <span className="text-slate-600">FED / Levy ({draft.fedTaxPct}%)</span>
                <span className="font-mono font-bold tabular-nums text-slate-900">
                  {formatINR(metrics.fedTax)}
                </span>
              </div>
              <div className="flex items-center justify-between py-2">
                <span className="text-slate-600">Active Wallet Float</span>
                <span className="font-mono font-bold tabular-nums text-slate-900">
                  {formatINR(walletBalance)}
                </span>
              </div>
            </div>
          </div>

          {/* Live Company Khata */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                  Company ka Khata (Live Firestore)
                </div>
                <div className="mt-0.5 font-mono text-2xl font-extrabold tabular-nums text-emerald-700">
                  {formatINR(effectiveCompanyBalance)}
                </div>
              </div>
              <span
                className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${
                  settings.autoDeductCommission !== false
                    ? 'bg-[#ECFCCB] text-emerald-900'
                    : 'bg-slate-100 text-slate-600'
                }`}
              >
                {settings.autoDeductCommission !== false ? 'AUTO ON' : 'OFF'}
              </span>
            </div>

            {mergedLedger.length === 0 ? (
              <p className="rounded-xl bg-slate-50 px-3 py-3 text-center text-xs text-slate-500">
                Abhi koi commission auto-cut nahi hua. Driver ride uthate hi entry Firestore mein save hogi.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {mergedLedger.slice(0, 10).map((entry) => (
                  <div
                    key={entry.id}
                    className="flex items-center justify-between gap-2 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-semibold text-slate-900">{entry.title}</div>
                      <div className="text-[10px] text-slate-500">
                        {entry.driverName} · Fare {formatINR(entry.grossFare)} ({entry.commissionPct}%) · {entry.date}
                      </div>
                    </div>
                    <div className="font-mono font-bold tabular-nums text-emerald-700 whitespace-nowrap">
                      +{formatINR(entry.commissionAmount)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: RATES, COMMISSION & TAXES */}
      {tab === 'rates' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
            <h3 className="font-display text-sm font-bold text-slate-900">
              Commission &amp; Government Tax (%)
            </h3>
            <div className="grid grid-cols-2 gap-2.5">
              <label className="space-y-1">
                <span className="text-[11px] font-semibold text-slate-600">Company Fee (%)</span>
                <input
                  type="number"
                  min={0}
                  max={50}
                  step={0.5}
                  value={draft.commissionPct}
                  onChange={(e) =>
                    setDraft((p) => ({ ...p, commissionPct: Number(e.target.value) || 0 }))
                  }
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-sm font-bold text-slate-900 outline-none focus:border-slate-900"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] font-semibold text-slate-600">PRA Sales Tax (%)</span>
                <input
                  type="number"
                  min={0}
                  max={30}
                  step={0.5}
                  value={draft.praTaxPct}
                  onChange={(e) =>
                    setDraft((p) => ({ ...p, praTaxPct: Number(e.target.value) || 0 }))
                  }
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-sm font-bold text-slate-900 outline-none focus:border-slate-900"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] font-semibold text-slate-600">WHT Tax (%)</span>
                <input
                  type="number"
                  min={0}
                  max={20}
                  step={0.5}
                  value={draft.whtTaxPct}
                  onChange={(e) =>
                    setDraft((p) => ({ ...p, whtTaxPct: Number(e.target.value) || 0 }))
                  }
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-sm font-bold text-slate-900 outline-none focus:border-slate-900"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] font-semibold text-slate-600">FED / Levy (%)</span>
                <input
                  type="number"
                  min={0}
                  max={20}
                  step={0.5}
                  value={draft.fedTaxPct}
                  onChange={(e) =>
                    setDraft((p) => ({ ...p, fedTaxPct: Number(e.target.value) || 0 }))
                  }
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-sm font-bold text-slate-900 outline-none focus:border-slate-900"
                />
              </label>
            </div>

            <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5">
              <div>
                <div className="text-xs font-bold text-slate-900">
                  Auto-Deduct Commission on Ride Pickup
                </div>
                <div className="text-[11px] text-slate-500">
                  Driver ride accept karte hi commission khud cut kar Firestore Company Khata mein save hoga.
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={draft.autoDeductCommission !== false}
                onClick={() =>
                  setDraft((p) => ({
                    ...p,
                    autoDeductCommission: p.autoDeductCommission === false ? true : false,
                  }))
                }
                className={`relative h-6 w-11 shrink-0 rounded-full transition-colors cursor-pointer ${
                  draft.autoDeductCommission !== false ? 'bg-slate-900' : 'bg-slate-300'
                }`}
              >
                <span
                  className={`absolute top-0.5 h-5 w-5 rounded-full transition-all ${
                    draft.autoDeductCommission !== false ? 'left-5 bg-[#A7F432]' : 'left-0.5 bg-white'
                  }`}
                />
              </button>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
            <h3 className="font-display text-sm font-bold text-slate-900">
              Company ke Kiraye (Fare Rate Card)
            </h3>
            <div className="space-y-2.5">
              {draft.fareRates.map((rate, idx) => (
                <div
                  key={rate.vehicleId}
                  className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2"
                >
                  <div className="text-xs font-bold text-slate-900">{rate.name}</div>
                  <div className="grid grid-cols-3 gap-2">
                    <label className="space-y-0.5">
                      <span className="text-[10px] text-slate-500">Base (Rs.)</span>
                      <input
                        type="number"
                        min={0}
                        value={rate.baseFare}
                        onChange={(e) =>
                          handleUpdateFareRate(idx, 'baseFare', Number(e.target.value) || 0)
                        }
                        className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 font-mono text-xs font-bold text-slate-900 outline-none focus:border-slate-900"
                      />
                    </label>
                    <label className="space-y-0.5">
                      <span className="text-[10px] text-slate-500">Per KM</span>
                      <input
                        type="number"
                        min={0}
                        value={rate.perKmRate}
                        onChange={(e) =>
                          handleUpdateFareRate(idx, 'perKmRate', Number(e.target.value) || 0)
                        }
                        className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 font-mono text-xs font-bold text-slate-900 outline-none focus:border-slate-900"
                      />
                    </label>
                    <label className="space-y-0.5">
                      <span className="text-[10px] text-slate-500">Min Fare</span>
                      <input
                        type="number"
                        min={0}
                        value={rate.minFare}
                        onChange={(e) =>
                          handleUpdateFareRate(idx, 'minFare', Number(e.target.value) || 0)
                        }
                        className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 font-mono text-xs font-bold text-slate-900 outline-none focus:border-slate-900"
                      />
                    </label>
                  </div>
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={handleSaveSettings}
              disabled={savingCloud}
              className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 text-sm font-bold text-[#A7F432] transition-colors hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
            >
              {savingCloud ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              Save Live to Firestore
            </button>
          </div>
        </div>
      )}

      {/* TAB 3: SCHEDULE & ADMIN MANAGEMENT */}
      {tab === 'schedule' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
            <h3 className="font-display text-sm font-bold text-slate-900">
              Payout &amp; Tax Schedule
            </h3>
            <div className="space-y-2 text-xs">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <div className="font-bold text-slate-900">Daily · Driver Payouts</div>
                <div className="mt-0.5 text-slate-600">
                  EasyPaisa / JazzCash / Bank transfer cutoff: <strong>{draft.payoutCutoff}</strong>
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <div className="font-bold text-slate-900">Weekly · Company Commission Closing</div>
                <div className="mt-0.5 text-slate-600">
                  Har Sunday shaam 6:00 PM PKT — net kamai &amp; pending driver balances reconciliation.
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <div className="font-bold text-slate-900">Monthly · Government Tax Challan (PRA)</div>
                <div className="mt-0.5 text-slate-600">
                  Har mahine ki <strong>{draft.taxFilingDay} tarikh</strong> tak sales tax report &amp; challan jama karein.
                </div>
              </div>
            </div>

            <div className="space-y-2 border-t border-slate-100 pt-3">
              <label className="block space-y-1">
                <span className="text-[11px] font-semibold text-slate-600">Payout Cutoff Time</span>
                <input
                  type="text"
                  value={draft.payoutCutoff}
                  onChange={(e) => setDraft((p) => ({ ...p, payoutCutoff: e.target.value }))}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 outline-none focus:border-slate-900"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[11px] font-semibold text-slate-600">Monthly Tax Filing Day (1–28)</span>
                <input
                  type="number"
                  min={1}
                  max={28}
                  value={draft.taxFilingDay}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      taxFilingDay: Math.min(28, Math.max(1, Number(e.target.value) || 15)),
                    }))
                  }
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-900 outline-none focus:border-slate-900"
                />
              </label>
              <button
                type="button"
                onClick={handleSaveSettings}
                disabled={savingCloud}
                className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 text-xs font-bold text-[#A7F432] hover:bg-slate-800 cursor-pointer"
              >
                <Save className="h-3.5 w-3.5" />
                Save Schedule to Cloud
              </button>
            </div>
          </div>

          {/* Add Extra Admin Account */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
            <div className="flex items-center gap-1.5 font-display text-sm font-bold text-slate-900">
              <UserPlus className="h-4 w-4" />
              Add Extra Admin Account
            </div>
            <p className="text-[11px] text-slate-500">
              Project: <span className="font-mono text-slate-800">{FIREBASE_PROJECT_ID}</span>. Kisi aur manager ko Admin Panel access dene ke liye uski Firebase UID aur Gmail add karein.
            </p>
            <input
              type="text"
              placeholder="Firebase Auth UID"
              value={newAdminUid}
              onChange={(e) => setNewAdminUid(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs outline-none focus:border-slate-900"
            />
            <input
              type="email"
              placeholder="manager@gmail.com"
              value={newAdminEmail}
              onChange={(e) => setNewAdminEmail(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs outline-none focus:border-slate-900"
            />
            <button
              type="button"
              onClick={handleAddAdmin}
              className="min-h-[40px] w-full rounded-xl border border-slate-900 bg-white text-xs font-bold text-slate-900 hover:bg-slate-900 hover:text-[#A7F432] cursor-pointer"
            >
              Grant Admin Access
            </button>
          </div>
        </div>
      )}

      {/* TAB 4: LIVE CLOUD KYC APPROVALS */}
      {tab === 'approvals' && (
        <div className="space-y-3">
          <h3 className="font-display text-sm font-bold text-slate-900">
            Drivers in Firestore ({cloudDrivers.length})
          </h3>
          {cloudDrivers.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-5 text-center text-xs text-slate-500">
              Abhi koi driver profile Firestore mein sync nahi hua. Driver Mode mein profile/registration save karein.
            </div>
          ) : (
            cloudDrivers.map((d) => (
              <div
                key={d.id}
                className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-sm font-bold text-slate-900">{d.fullName}</div>
                    <div className="text-xs text-slate-500">
                      {d.phone || 'No phone'} · {d.plateNumber} · {d.docsCount}/5 Docs · {d.preferredPayment.toUpperCase()}
                    </div>
                  </div>
                  <span
                    className={`rounded-md px-2 py-0.5 text-[10px] font-bold uppercase ${
                      d.registrationStatus === 'verified'
                        ? 'bg-emerald-100 text-emerald-800'
                        : d.registrationStatus === 'submitted'
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {d.registrationStatus}
                  </span>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => handleCloudDriverAction(d.id, 'verified')}
                    className="flex min-h-[36px] flex-1 items-center justify-center gap-1 rounded-xl bg-[#A7F432] text-xs font-bold text-slate-900 hover:bg-[#95E31F] cursor-pointer"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Approve Driver
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCloudDriverAction(d.id, 'draft')}
                    className="min-h-[36px] rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    Pending
                  </button>
                </div>
              </div>
            ))
          )}

          <h3 className="pt-2 font-display text-sm font-bold text-slate-900">
            Customers in Firestore ({cloudCustomers.length})
          </h3>
          {cloudCustomers.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-5 text-center text-xs text-slate-500">
              Abhi koi customer sign-up Firestore mein sync nahi hua.
            </div>
          ) : (
            cloudCustomers.map((c) => (
              <div
                key={c.id}
                className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-sm font-bold text-slate-900">{c.fullName}</div>
                    <div className="text-xs text-slate-500">
                      {c.phone} · {c.email} · CNIC: {c.cnicNumber || '—'}
                    </div>
                  </div>
                  <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-bold uppercase text-slate-700">
                    {c.status}
                  </span>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => handleCloudCustomerAction(c.id, 'otp_sent')}
                    className="flex min-h-[36px] flex-1 items-center justify-center gap-1 rounded-xl bg-slate-900 text-xs font-bold text-[#A7F432] cursor-pointer"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Approve &amp; Send OTP
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCloudCustomerAction(c.id, 'verified')}
                    className="min-h-[36px] rounded-xl bg-[#A7F432] px-3 text-xs font-bold text-slate-900 cursor-pointer"
                  >
                    Verify
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
