import { useCallback, useEffect, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  ArrowLeft,
  CalendarClock,
  Car,
  Check,
  CheckCircle2,
  Clock3,
  Cloud,
  Copy,
  Database,
  ExternalLink,
  Eye,
  FileText,
  Landmark,
  Loader2,
  Lock,
  LogOut,
  Plus,
  RefreshCw,
  Save,
  Search,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Truck,
  UserCheck,
  UserPlus,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import {
  AdminSettings,
  CampaignItem,
  CompanyLedgerEntry,
  CompletedRide,
  CustomerProfile,
  DriverRegistrationData,
  FareRuleItem,
  GovTaxLedgerEntry,
  PaymentMethodItem,
  RideTypeItem,
} from '../types/ride';
import { formatINR } from '../utils/fare';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  FIREBASE_PROJECT_ID,
  FIRESTORE_DATABASE_ID,
  signInWithGoogle,
  signOutFirebase,
} from '../lib/firebase';
import {
  CloudCustomerRecord,
  CloudDriverRecord,
  CloudUserRecord,
  addAdminEmailUid,
  adminUpdateCustomerStatus,
  adminUpdateDriverStatus,
  checkIsAdminUser,
  deleteCampaign,
  fetchAllCustomersForAdmin,
  fetchAllDriversForAdmin,
  fetchCloudAdminSettings,
  fetchCompanyLedgerForAdmin,
  fetchRidesForAdmin,
  saveCampaign,
  saveCloudAdminSettings,
  saveFareRule,
  savePaymentMethod,
  saveRideType,
  seedSharedCollectionsIfEmpty,
  subscribeAllRidesAdmin,
  subscribeCampaigns,
  subscribeCompanyLedgerAdmin,
  subscribeCustomersAdmin,
  subscribeDriversAdmin,
  subscribeFareRules,
  subscribePaymentMethods,
  subscribeRideTypes,
  subscribeSettings,
  subscribeUsersAdmin,
} from '../lib/firestoreService';
import { ServerStatusBadge } from './ServerStatusBadge';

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

export type AdminTab =
  | 'overview'
  | 'ledger'
  | 'drivers'
  | 'customers'
  | 'users'
  | 'rates'
  | 'campaigns'
  | 'rides'
  | 'settings';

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
  govTaxBalance?: number;
  govTaxLedger?: GovTaxLedgerEntry[];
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
  govTaxBalance = 0,
  govTaxLedger = [],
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
  const [cloudUsers, setCloudUsers] = useState<CloudUserRecord[]>([]);
  const [cloudLedger, setCloudLedger] = useState<CompanyLedgerEntry[]>([]);
  const [cloudRides, setCloudRides] = useState<CompletedRide[]>([]);
  const [cloudFareRules, setCloudFareRules] = useState<FareRuleItem[]>([]);
  const [cloudRideTypes, setCloudRideTypes] = useState<RideTypeItem[]>([]);
  const [cloudCampaigns, setCloudCampaigns] = useState<CampaignItem[]>([]);
  const [cloudPayments, setCloudPayments] = useState<PaymentMethodItem[]>([]);
  const [cloudSyncedAt, setCloudSyncedAt] = useState<number | null>(null);

  // New Campaign form state
  const [newCampTitle, setNewCampTitle] = useState('');
  const [newCampSub, setNewCampSub] = useState('');
  const [newCampCode, setNewCampCode] = useState('');
  const [newCampPct, setNewCampPct] = useState(10);

  // Filter & Search states
  const [driverFilter, setDriverFilter] = useState<'all' | 'verified' | 'submitted' | 'draft'>('all');
  const [driverSearch, setDriverSearch] = useState('');
  const [customerSearch, setCustomerSearch] = useState('');
  const [ledgerSearch, setLedgerSearch] = useState('');

  // Lightbox / Image inspection modal state
  const [activeImageModal, setActiveImageModal] = useState<{ url: string; title: string } | null>(null);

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

  // Real-time Firestore onSnapshot listeners for Admin Panel
  useEffect(() => {
    if (!authReady || !isAdmin || !firebaseUser) return;
    const unsubs: Array<() => void> = [];
    try {
      unsubs.push(
        subscribeSettings((cfg) => {
          if (cfg.fareRates.length > 0) {
            setDraft(cfg);
            onUpdateSettings(cfg);
          }
          setCloudSyncedAt(Date.now());
        }),
        subscribeDriversAdmin((list) => {
          setCloudDrivers(list);
          setCloudSyncedAt(Date.now());
        }),
        subscribeCustomersAdmin((list) => {
          setCloudCustomers(list);
          setCloudSyncedAt(Date.now());
        }),
        subscribeUsersAdmin((list) => {
          setCloudUsers(list);
          setCloudSyncedAt(Date.now());
        }),
        subscribeCompanyLedgerAdmin((list) => {
          setCloudLedger(list);
          setCloudSyncedAt(Date.now());
        }),
        subscribeAllRidesAdmin((list) => {
          setCloudRides(list);
          setCloudSyncedAt(Date.now());
        }),
        subscribeFareRules((list) => setCloudFareRules(list)),
        subscribeRideTypes((list) => setCloudRideTypes(list)),
        subscribeCampaigns((list) => setCloudCampaigns(list)),
        subscribePaymentMethods((list) => setCloudPayments(list))
      );
    } catch (err) {
      setCloudError(err instanceof Error ? err.message : 'Realtime listener error');
    }
    return () => {
      unsubs.forEach((u) => u());
    };
  }, [authReady, isAdmin, firebaseUser, onUpdateSettings]);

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
      await Promise.all(
        draft.fareRates.map((fr) =>
          saveFareRule({
            id: `rule_${fr.vehicleId}`,
            vehicleId: fr.vehicleId,
            name: fr.name,
            baseFare: fr.baseFare,
            perKmRate: fr.perKmRate,
            minFare: fr.minFare,
            active: true,
          })
        )
      );
      onUpdateSettings(draft);
      setCloudSyncedAt(Date.now());
      onNotify('Rates, fareRules & taxes saved live to shared Firestore!');
    } catch (err) {
      setCloudError(err instanceof Error ? err.message : 'Could not save to Firestore');
      onNotify('Failed to save to cloud — check connection');
    } finally {
      setSavingCloud(false);
    }
  };

  const handleSeedSharedDefaults = async () => {
    setSavingCloud(true);
    try {
      await seedSharedCollectionsIfEmpty(draft);
      onNotify('Shared Rasta Fleet defaults synced to Firestore!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not initialize defaults');
    } finally {
      setSavingCloud(false);
    }
  };

  const handleAddCampaign = async () => {
    if (!newCampTitle.trim()) {
      onNotify('Enter campaign title');
      return;
    }
    try {
      await saveCampaign({
        id: `camp_${Date.now()}`,
        title: newCampTitle.trim(),
        subtitle: newCampSub.trim() || 'Live Arifwala promo offer',
        code: newCampCode.trim().toUpperCase(),
        discountPct: Math.min(100, Math.max(0, Number(newCampPct) || 0)),
        active: true,
      });
      setNewCampTitle('');
      setNewCampSub('');
      setNewCampCode('');
      onNotify('Campaign saved live to Firestore!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save campaign');
    }
  };

  const handleCopyReport = () => {
    const lines = [
      '========================================',
      'ARIFWALA RIDE APP — MASTER ADMIN REPORT',
      `Firebase Project: ${FIREBASE_PROJECT_ID}`,
      `Generated At: ${new Date().toLocaleString('en-PK')}`,
      '========================================',
      `Total Trips: ${metrics.totalTrips}`,
      `Gross Ride Volume: ${formatINR(metrics.grossTotal)}`,
      `Company Khata (Auto-Cut): ${formatINR(effectiveCompanyBalance)}`,
      `Company Commission (${draft.commissionPct}%): ${formatINR(metrics.companyCommission)}`,
      `Total Govt Taxes (${metrics.totalTaxPct}%): ${formatINR(metrics.totalGovtTaxes)}`,
      `  - PRA Sales Tax (${draft.praTaxPct}%): ${formatINR(metrics.praTax)}`,
      `  - Withholding Tax (${draft.whtTaxPct}%): ${formatINR(metrics.whtTax)}`,
      `  - FED / Levy (${draft.fedTaxPct}%): ${formatINR(metrics.fedTax)}`,
      `Net Driver Payout: ${formatINR(metrics.driverNetPayout)}`,
      `Payout Cutoff: ${draft.payoutCutoff}`,
      `Monthly Tax Filing Day: ${draft.taxFilingDay}`,
      '========================================',
    ];
    navigator.clipboard
      ?.writeText(lines.join('\n'))
      .then(() => onNotify('Financial report copied to clipboard'))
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
        onUpdateCustomerProfile({
          ...customerProfile,
          status,
          adminApprovedAt: Date.now(),
          otpCode: undefined,
          otpExpiresAt: undefined,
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

  // Filtered lists
  const filteredDrivers = useMemo(() => {
    const q = driverSearch.trim().toLowerCase();
    return cloudDrivers.filter((d) => {
      if (driverFilter !== 'all' && d.registrationStatus !== driverFilter) return false;
      if (!q) return true;
      return (
        d.fullName.toLowerCase().includes(q) ||
        d.plateNumber.toLowerCase().includes(q) ||
        d.phone.toLowerCase().includes(q)
      );
    });
  }, [cloudDrivers, driverFilter, driverSearch]);

  const filteredCustomers = useMemo(() => {
    const q = customerSearch.trim().toLowerCase();
    return cloudCustomers.filter((c) => {
      if (!q) return true;
      return (
        c.fullName.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        (c.cnicNumber && c.cnicNumber.toLowerCase().includes(q))
      );
    });
  }, [cloudCustomers, customerSearch]);

  const filteredLedger = useMemo(() => {
    const q = ledgerSearch.trim().toLowerCase();
    return mergedLedger.filter((e) => {
      if (!q) return true;
      return (
        e.title.toLowerCase().includes(q) ||
        e.driverName.toLowerCase().includes(q) ||
        e.source.toLowerCase().includes(q)
      );
    });
  }, [mergedLedger, ledgerSearch]);

  // ---- AUTH GATE 1: Loading / Not Signed In ----
  if (!authReady || checkingRole) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-slate-950 p-6 text-white">
        <div className="flex flex-col items-center justify-center rounded-3xl border border-slate-800 bg-slate-900/90 p-8 shadow-2xl text-center max-w-sm w-full">
          <Loader2 className="h-8 w-8 animate-spin text-[#A7F432]" />
          <h2 className="mt-4 font-display text-base font-bold">Verifying Admin Access…</h2>
          <p className="mt-1 text-xs text-slate-400">Connecting to Firebase Firestore</p>
          <button
            type="button"
            onClick={onBack}
            className="mt-6 inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-slate-700 bg-slate-800 px-4 text-xs font-bold text-white hover:bg-slate-700 cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to App
          </button>
        </div>
      </div>
    );
  }

  if (!firebaseUser) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-slate-950 p-4 sm:p-6 text-white">
        <div className="w-full max-w-md rounded-3xl border border-slate-800 bg-slate-900/95 p-8 shadow-2xl text-center space-y-5">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#A7F432] text-slate-950 shadow-lg shadow-[#A7F432]/20">
            <Lock className="h-7 w-7" />
          </div>
          <div>
            <span className="rounded-full bg-slate-800 px-3 py-1 text-[11px] font-semibold text-[#A7F432]">
              Management Console
            </span>
            <h1 className="mt-2 font-display text-2xl font-extrabold text-white">
              Pakistan Admin Portal
            </h1>
            <p className="mt-2 text-xs leading-relaxed text-slate-300">
              Rates, company khata, government taxes, aur driver/customer KYC approvals manage karne ke liye authorized Google account se login karein.
            </p>
          </div>

          {cloudError && (
            <div className="rounded-xl border border-red-500/30 bg-red-500/20 px-3.5 py-2.5 text-xs text-red-200">
              {cloudError}
            </div>
          )}

          <div className="space-y-3 pt-2">
            <button
              type="button"
              onClick={handleGoogleSignIn}
              disabled={authBusy}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#A7F432] px-4 font-display text-sm font-extrabold text-slate-950 transition-colors hover:bg-[#95E31F] disabled:opacity-60 cursor-pointer"
            >
              {authBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
              Sign in with Google (Owner)
            </button>
            <button
              type="button"
              onClick={onBack}
              className="min-h-[42px] w-full rounded-xl border border-slate-800 bg-slate-900 text-xs font-semibold text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
            >
              Cancel &amp; Return to Passenger App
            </button>
          </div>

          <div className="border-t border-slate-800 pt-4 text-[11px] text-slate-500">
            Primary Owner: <span className="font-mono text-slate-300">{BOOTSTRAPPED_ADMIN_EMAIL}</span>
          </div>
        </div>
      </div>
    );
  }

  // ---- AUTH GATE 2: Signed In, Not Admin ----
  if (!isAdmin) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-slate-950 p-6 text-white">
        <div className="w-full max-w-md rounded-3xl border border-amber-900/50 bg-slate-900 p-8 shadow-2xl text-center space-y-4">
          <div className="mx-auto flex h-13 w-13 items-center justify-center rounded-2xl bg-amber-500/20 text-amber-400">
            <ShieldAlert className="h-7 w-7" />
          </div>
          <h2 className="font-display text-xl font-extrabold text-white">
            Admin Access Restricted
          </h2>
          <p className="text-xs text-slate-300 leading-relaxed">
            Aap <strong>{firebaseUser.email}</strong> se login hain, lekin yeh email Admin permissions mein shamil nahi hai.
          </p>
          <div className="rounded-xl bg-slate-950 p-2.5 font-mono text-[10px] text-slate-400">
            UID: {firebaseUser.uid}
          </div>
          <div className="flex gap-2 pt-2">
            <button
              type="button"
              onClick={handleSignOut}
              className="min-h-[44px] flex-1 rounded-xl bg-red-600 px-4 text-xs font-bold text-white hover:bg-red-700 cursor-pointer"
            >
              Switch Account
            </button>
            <button
              type="button"
              onClick={onBack}
              className="min-h-[44px] rounded-xl border border-slate-700 bg-slate-800 px-4 text-xs font-bold text-slate-300 hover:bg-slate-700 cursor-pointer"
            >
              Back to App
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ---- FULLSCREEN DEDICATED ADMIN DASHBOARD WEBSITE ----
  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans">
      {/* Lightbox / Document Zoom Modal */}
      {activeImageModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm">
          <div className="relative max-w-2xl w-full rounded-2xl border border-slate-700 bg-slate-900 p-4 space-y-3 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 pb-2">
              <h4 className="font-display text-sm font-bold text-white">{activeImageModal.title}</h4>
              <button
                type="button"
                onClick={() => setActiveImageModal(null)}
                aria-label="Close photo preview"
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="overflow-hidden rounded-xl bg-black flex items-center justify-center max-h-[75vh]">
              <img
                src={activeImageModal.url}
                alt={activeImageModal.title}
                className="max-h-[72vh] w-auto object-contain"
              />
            </div>
          </div>
        </div>
      )}

      {/* Top Admin Website Header */}
      <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between border-b border-slate-800/80 bg-slate-900/90 px-4 backdrop-blur-md lg:px-8">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-xl bg-[#0F172A] ring-2 ring-[#A7F432]/40 shadow-md">
            <img
              src="/assets/aistudio/Screenshot_2026-12-22-17-06-02-14_ae33c6f1cf6771e633bcb779de95c7e0_19cbf66b.jpg"
              alt="Arifwala PK Logo"
              className="h-full w-full scale-110 object-cover"
            />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-display text-base font-extrabold tracking-tight text-white">
                Pakistan Master Portal
              </h1>
              <ServerStatusBadge darkSurface compact />
            </div>
            <div className="text-[11px] text-slate-400 hidden sm:block">
              {firebaseUser.email} · {cloudSyncedAt ? 'Live Stream' : 'Syncing…'} · DB: {FIRESTORE_DATABASE_ID}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadCloudData}
            disabled={loadingCloud}
            title="Refresh live cloud records"
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-700 bg-slate-800 text-slate-300 hover:border-[#A7F432] hover:text-[#A7F432] cursor-pointer"
          >
            <RefreshCw className={`h-4 w-4 ${loadingCloud ? 'animate-spin' : ''}`} />
          </button>

          <button
            type="button"
            onClick={handleCopyReport}
            title="Copy financial ledger report"
            className="hidden sm:inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3 text-xs font-bold text-slate-200 hover:border-[#A7F432] hover:text-[#A7F432] cursor-pointer"
          >
            <Copy className="h-3.5 w-3.5" />
            Report
          </button>

          <button
            type="button"
            onClick={onBack}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#A7F432] px-3.5 text-xs font-extrabold text-slate-950 hover:bg-[#95E31F] shadow-sm cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Back to Passenger App</span>
            <span className="sm:hidden">App</span>
          </button>

          <button
            type="button"
            onClick={handleSignOut}
            title="Sign out of Admin Console"
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-700 bg-slate-800 text-slate-400 hover:bg-red-500/20 hover:text-red-300 hover:border-red-500/40 cursor-pointer"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Main Container */}
      <div className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 lg:p-8 space-y-6">
        {/* Top KPI Cards (4 Column Grid) */}
        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4 sm:p-5 space-y-1 shadow-sm">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Gross Fare Volume
            </div>
            <div className="font-mono text-2xl sm:text-3xl font-extrabold tabular-nums text-white">
              {formatINR(metrics.grossTotal)}
            </div>
            <div className="text-[11px] text-slate-400">
              {metrics.totalTrips} completed trips
            </div>
          </div>

          <div className="rounded-2xl border border-emerald-500/30 bg-emerald-950/20 p-4 sm:p-5 space-y-1 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-400">
                Company Khata (Auto-Cut)
              </span>
              <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[9px] font-bold text-emerald-300">
                {draft.commissionPct}% Cut
              </span>
            </div>
            <div className="font-mono text-2xl sm:text-3xl font-extrabold tabular-nums text-[#A7F432]">
              {formatINR(effectiveCompanyBalance)}
            </div>
            <div className="text-[11px] text-emerald-300/80">
              Live in Firestore ledger
            </div>
          </div>

          <div className="rounded-2xl border border-amber-500/30 bg-amber-950/20 p-4 sm:p-5 space-y-1 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-amber-400">
                Govt Tax Khata (Alag)
              </span>
              <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[9px] font-bold text-amber-300">
                {govTaxLedger.length} entries
              </span>
            </div>
            <div className="font-mono text-2xl sm:text-3xl font-extrabold tabular-nums text-amber-300">
              {formatINR(govTaxBalance > 0 ? govTaxBalance : metrics.totalGovtTaxes)}
            </div>
            <div className="text-[11px] text-amber-400/80">
              PRA {draft.praTaxPct}% + WHT {draft.whtTaxPct}% · Separate from Company
            </div>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4 sm:p-5 space-y-1 shadow-sm">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Driver Net Payouts
            </div>
            <div className="font-mono text-2xl sm:text-3xl font-extrabold tabular-nums text-slate-200">
              {formatINR(metrics.driverNetPayout)}
            </div>
            <div className="text-[11px] text-slate-400">
              Cutoff: {draft.payoutCutoff}
            </div>
          </div>
        </div>

        {/* Navigation Tabs Bar */}
        <div className="flex items-center gap-1.5 overflow-x-auto rounded-2xl border border-slate-800 bg-slate-900/90 p-1.5 text-xs font-bold scrollbar-none">
          {(
            [
              { id: 'overview', label: 'Kamai Summary', Icon: Landmark },
              { id: 'ledger', label: `Company Khata (${mergedLedger.length})`, Icon: FileText },
              { id: 'drivers', label: `Drivers (${cloudDrivers.length})`, Icon: Truck },
              { id: 'customers', label: `Customers (${cloudCustomers.length})`, Icon: Users },
              { id: 'users', label: `Users (${cloudUsers.length})`, Icon: UserCheck },
              { id: 'rates', label: 'Rates & Taxes', Icon: SlidersHorizontal },
              { id: 'campaigns', label: `Campaigns & Pay (${cloudCampaigns.length})`, Icon: Sparkles },
              { id: 'rides', label: `Rides Log (${(cloudRides.length || rides.length)})`, Icon: Car },
              { id: 'settings', label: 'Schedule & Delegation', Icon: CalendarClock },
            ] as Array<{ id: AdminTab; label: string; Icon: typeof Landmark }>
          ).map(({ id, label, Icon }) => {
            const active = tab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`flex min-h-[40px] items-center gap-2 rounded-xl px-4 py-2 transition-all whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-[#A7F432] text-slate-950 font-extrabold shadow-sm'
                    : 'text-slate-400 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>

        {cloudError && (
          <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-4 text-xs text-red-200 flex items-center justify-between">
            <span>{cloudError}</span>
            <button
              type="button"
              onClick={loadCloudData}
              className="font-bold underline cursor-pointer"
            >
              Retry
            </button>
          </div>
        )}

        {/* TAB 1: OVERVIEW & KAMAI */}
        {tab === 'overview' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 rounded-3xl border border-slate-800 bg-slate-900/80 p-6 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <h3 className="font-display text-base font-extrabold text-white">
                  Revenue &amp; Tax Distribution
                </h3>
                <span className="text-xs font-semibold text-slate-400">
                  Total Volume: {formatINR(metrics.grossTotal)}
                </span>
              </div>

              <div className="divide-y divide-slate-800/80 text-sm">
                <div className="flex items-center justify-between py-3">
                  <div className="space-y-0.5">
                    <span className="font-semibold text-white">Net Driver Payout</span>
                    <p className="text-xs text-slate-400">Drivers ka hissa (after commission &amp; tax)</p>
                  </div>
                  <span className="font-mono font-bold tabular-nums text-white">
                    {formatINR(metrics.driverNetPayout)}
                  </span>
                </div>
                <div className="flex items-center justify-between py-3">
                  <div className="space-y-0.5">
                    <span className="font-semibold text-[#A7F432]">Company Net Commission ({draft.commissionPct}%)</span>
                    <p className="text-xs text-slate-400">Platform operational cut deposited to Khata</p>
                  </div>
                  <span className="font-mono font-bold tabular-nums text-[#A7F432]">
                    {formatINR(metrics.companyCommission)}
                  </span>
                </div>
                <div className="flex items-center justify-between py-3">
                  <div className="space-y-0.5">
                    <span className="font-semibold text-amber-300">Punjab Revenue Authority (PRA Sales Tax {draft.praTaxPct}%)</span>
                    <p className="text-xs text-slate-400">Punjab provincial sales tax on ride hailing</p>
                  </div>
                  <span className="font-mono font-bold tabular-nums text-amber-300">
                    {formatINR(metrics.praTax)}
                  </span>
                </div>
                <div className="flex items-center justify-between py-3">
                  <div className="space-y-0.5">
                    <span className="font-semibold text-amber-300">Withholding Tax (WHT {draft.whtTaxPct}%)</span>
                    <p className="text-xs text-slate-400">Federal income withholding tax</p>
                  </div>
                  <span className="font-mono font-bold tabular-nums text-amber-300">
                    {formatINR(metrics.whtTax)}
                  </span>
                </div>
                <div className="flex items-center justify-between py-3">
                  <div className="space-y-0.5">
                    <span className="font-semibold text-slate-300">Active Wallet Float (User Balances)</span>
                    <p className="text-xs text-slate-400">Total stored wallet credit across passengers</p>
                  </div>
                  <span className="font-mono font-bold tabular-nums text-white">
                    {formatINR(walletBalance)}
                  </span>
                </div>
              </div>
            </div>

            <div className="rounded-3xl border border-slate-800 bg-slate-900/80 p-6 space-y-4">
              <h3 className="font-display text-base font-extrabold text-white">
                Quick Actions
              </h3>
              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={() => setTab('rates')}
                  className="w-full flex items-center justify-between p-3.5 rounded-2xl bg-slate-800/80 hover:bg-slate-800 border border-slate-700 text-xs font-bold text-white cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <SlidersHorizontal className="h-4 w-4 text-[#A7F432]" />
                    Kiraye (Rates) Change Karein
                  </span>
                  <span className="text-slate-400">→</span>
                </button>
                <button
                  type="button"
                  onClick={() => setTab('drivers')}
                  className="w-full flex items-center justify-between p-3.5 rounded-2xl bg-slate-800/80 hover:bg-slate-800 border border-slate-700 text-xs font-bold text-white cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <Truck className="h-4 w-4 text-[#A7F432]" />
                    Driver KYC Verify Karein
                  </span>
                  <span className="rounded bg-slate-700 px-2 py-0.5 text-[10px] text-white">
                    {cloudDrivers.length}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setTab('customers')}
                  className="w-full flex items-center justify-between p-3.5 rounded-2xl bg-slate-800/80 hover:bg-slate-800 border border-slate-700 text-xs font-bold text-white cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <Users className="h-4 w-4 text-[#A7F432]" />
                    Customer Sign-Ups &amp; OTP
                  </span>
                  <span className="rounded bg-slate-700 px-2 py-0.5 text-[10px] text-white">
                    {cloudCustomers.length}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={handleCopyReport}
                  className="w-full flex items-center justify-between p-3.5 rounded-2xl bg-slate-800/80 hover:bg-slate-800 border border-slate-700 text-xs font-bold text-white cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <Copy className="h-4 w-4 text-[#A7F432]" />
                    Financial Report Copy Karein
                  </span>
                  <span className="text-slate-400">Copy</span>
                </button>
              </div>

              <div className="pt-2 border-t border-slate-800 space-y-3">
                <div className="rounded-2xl border border-slate-800 bg-slate-950 p-4 space-y-1.5 text-xs">
                  <div className="flex items-center gap-1.5 font-bold text-white">
                    <Database className="h-3.5 w-3.5 text-[#A7F432]" />
                    <span>Shared Canonical Firestore</span>
                  </div>
                  <div className="text-[11px] text-slate-400 font-mono break-all">
                    Project: {FIREBASE_PROJECT_ID}
                  </div>
                  <div className="text-[11px] text-slate-400 font-mono break-all">
                    Database: {FIRESTORE_DATABASE_ID}
                  </div>
                  <div className="text-[11px] text-emerald-400 font-mono">
                    {cloudFareRules.length} fareRules · {cloudRideTypes.length} rideTypes · {cloudPayments.length} paymentMethods
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleSeedSharedDefaults}
                  disabled={savingCloud}
                  className="w-full min-h-[40px] rounded-xl border border-[#A7F432]/50 bg-[#A7F432]/10 px-3 text-xs font-bold text-[#A7F432] hover:bg-[#A7F432] hover:text-slate-950 transition-colors cursor-pointer"
                >
                  Sync / Initialize Shared Defaults
                </button>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: COMPANY KHATA (LEDGER) */}
        {tab === 'ledger' && (
          <div className="rounded-3xl border border-slate-800 bg-slate-900/80 p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-4">
              <div>
                <h3 className="font-display text-lg font-extrabold text-white">
                  Company Ka Khata (Live Firestore Ledger)
                </h3>
                <p className="text-xs text-slate-400">
                  Har ride accept hone par kata hua commission direct yahan jama hota hai.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <div className="flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs">
                  <Search className="h-3.5 w-3.5 text-slate-500" />
                  <input
                    type="text"
                    placeholder="Search ledger…"
                    value={ledgerSearch}
                    onChange={(e) => setLedgerSearch(e.target.value)}
                    className="bg-transparent text-white outline-none w-28 sm:w-44"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleCopyReport}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3 text-xs font-bold text-white hover:border-[#A7F432] cursor-pointer"
                >
                  <Copy className="h-3.5 w-3.5" />
                  Export
                </button>
              </div>
            </div>

            {filteredLedger.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-800 bg-slate-950/60 p-8 text-center text-xs text-slate-400">
                Abhi koi commission entry record nahi hui. Driver ride uthate hi automatic commission cut hokar yahan aayega.
              </div>
            ) : (
              <div className="overflow-x-auto rounded-2xl border border-slate-800">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-950 text-slate-400 uppercase text-[10px] tracking-wider">
                    <tr>
                      <th className="p-3.5">Date &amp; Time</th>
                      <th className="p-3.5">Ride Details</th>
                      <th className="p-3.5">Driver</th>
                      <th className="p-3.5">Source</th>
                      <th className="p-3.5 text-right">Gross Fare</th>
                      <th className="p-3.5 text-right">Cut %</th>
                      <th className="p-3.5 text-right">Company Commission</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800 bg-slate-900/50">
                    {filteredLedger.map((entry) => (
                      <tr key={entry.id} className="hover:bg-slate-800/40">
                        <td className="p-3.5 text-slate-400 font-mono whitespace-nowrap">{entry.date}</td>
                        <td className="p-3.5 font-semibold text-white whitespace-nowrap">{entry.title}</td>
                        <td className="p-3.5 text-slate-300">{entry.driverName}</td>
                        <td className="p-3.5">
                          <span className="rounded bg-slate-800 px-2 py-0.5 text-[10px] font-semibold uppercase text-slate-300">
                            {entry.source}
                          </span>
                        </td>
                        <td className="p-3.5 text-right font-mono font-bold text-slate-300">
                          {formatINR(entry.grossFare)}
                        </td>
                        <td className="p-3.5 text-right font-mono text-slate-400">
                          {entry.commissionPct}%
                        </td>
                        <td className="p-3.5 text-right font-mono font-extrabold text-[#A7F432]">
                          +{formatINR(entry.commissionAmount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* TAB 3: DRIVERS MANAGEMENT & KYC */}
        {tab === 'drivers' && (
          <div className="rounded-3xl border border-slate-800 bg-slate-900/80 p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-4">
              <div>
                <h3 className="font-display text-lg font-extrabold text-white">
                  Driver KYC &amp; Verification Console
                </h3>
                <p className="text-xs text-slate-400">
                  Tamam registered drivers ke Shanakhti Card, Driving License, Gadi ke documents aur Live Selfie check karke approve karein.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs">
                  <Search className="h-3.5 w-3.5 text-slate-500" />
                  <input
                    type="text"
                    placeholder="Search driver…"
                    value={driverSearch}
                    onChange={(e) => setDriverSearch(e.target.value)}
                    className="bg-transparent text-white outline-none w-32 sm:w-44"
                  />
                </div>
                <div className="inline-flex rounded-xl bg-slate-950 p-1 border border-slate-800 text-xs">
                  {(['all', 'verified', 'submitted', 'draft'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setDriverFilter(st)}
                      className={`px-2.5 py-1 rounded-lg uppercase text-[10px] font-bold cursor-pointer ${
                        driverFilter === st ? 'bg-[#A7F432] text-slate-950' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {filteredDrivers.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-800 bg-slate-950/60 p-8 text-center text-xs text-slate-400">
                Koi driver match nahi hua.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {filteredDrivers.map((drv) => {
                  return (
                    <div
                      key={drv.id}
                      className="rounded-2xl border border-slate-800 bg-slate-950/70 p-5 space-y-4 shadow-sm"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3">
                          {(() => {
                            const selfie = drv.docs?.liveSelfie;
                            return (
                              <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-2xl border-2 border-slate-700 bg-slate-900">
                                {selfie ? (
                                  <img
                                    src={selfie}
                                    alt={drv.fullName}
                                    className="h-full w-full object-cover cursor-pointer"
                                    onClick={() =>
                                      setActiveImageModal({ url: selfie, title: `${drv.fullName} — Live Selfie` })
                                    }
                                  />
                                ) : (
                                  <div className="flex h-full w-full items-center justify-center text-slate-500">
                                    <Truck className="h-6 w-6" />
                                  </div>
                                )}
                              </div>
                            );
                          })()}
                          <div>
                            <div className="font-display text-base font-bold text-white">{drv.fullName}</div>
                            <div className="text-xs text-slate-400">
                              {drv.phone} · Plate: <span className="font-mono text-slate-200">{drv.plateNumber}</span>
                            </div>
                            <div className="text-[11px] text-slate-500">
                              Payment: {drv.preferredPayment.toUpperCase()} · Model 2005+
                            </div>
                          </div>
                        </div>

                        <span
                          className={`rounded-lg px-2.5 py-1 text-[10px] font-extrabold uppercase ${
                            drv.registrationStatus === 'verified'
                              ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                              : drv.registrationStatus === 'submitted'
                              ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                              : 'bg-slate-800 text-slate-400'
                          }`}
                        >
                          {drv.registrationStatus}
                        </span>
                      </div>

                      {/* Documents Grid Thumbnails */}
                      <div className="space-y-1.5 border-t border-slate-800/80 pt-3">
                        <div className="text-[11px] font-bold text-slate-400">
                          Uploaded Documents ({drv.docsCount}/5 Lazmi Docs):
                        </div>
                        <div className="grid grid-cols-4 gap-2">
                          {[
                            { key: 'cnicFront', label: 'CNIC Front', src: drv.docs?.cnicFront },
                            { key: 'cnicBack', label: 'CNIC Back', src: drv.docs?.cnicBack },
                            { key: 'licenseFront', label: 'License', src: drv.docs?.licenseFront },
                            { key: 'vehicleDocument', label: 'Reg Book', src: drv.docs?.vehicleDocument },
                          ].map((doc) => (
                            <div
                              key={doc.key}
                              onClick={() => {
                                if (doc.src) {
                                  setActiveImageModal({ url: doc.src, title: `${drv.fullName} — ${doc.label}` });
                                }
                              }}
                              className={`flex flex-col items-center justify-center p-2 rounded-xl border text-center transition-all ${
                                doc.src
                                  ? 'border-slate-700 bg-slate-900 hover:border-[#A7F432] cursor-pointer'
                                  : 'border-slate-800/60 bg-slate-900/40 opacity-40'
                              }`}
                            >
                              {doc.src ? (
                                <Eye className="h-4 w-4 text-[#A7F432]" />
                              ) : (
                                <X className="h-4 w-4 text-slate-600" />
                              )}
                              <span className="mt-1 text-[9px] font-bold text-slate-300 truncate w-full">
                                {doc.label}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>

                      {/* Driver Action Buttons */}
                      <div className="flex gap-2 pt-1 border-t border-slate-800/80">
                        <button
                          type="button"
                          onClick={() => handleCloudDriverAction(drv.id, 'verified')}
                          className="flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#A7F432] px-3 text-xs font-extrabold text-slate-950 hover:bg-[#95E31F] cursor-pointer"
                        >
                          <CheckCircle2 className="h-4 w-4" />
                          Approve Driver
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCloudDriverAction(drv.id, 'draft')}
                          className="min-h-[40px] rounded-xl border border-slate-700 bg-slate-800 px-3.5 text-xs font-semibold text-slate-300 hover:bg-slate-700 cursor-pointer"
                        >
                          Mark Pending
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 4: CUSTOMERS MANAGEMENT & KYC */}
        {tab === 'customers' && (
          <div className="rounded-3xl border border-slate-800 bg-slate-900/80 p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-4">
              <div>
                <h3 className="font-display text-lg font-extrabold text-white">
                  Customer Sign-Up &amp; Verification Console
                </h3>
                <p className="text-xs text-slate-400">
                  Customers ki photo aur Shanakhti Card (CNIC) check karke OTP send ya direct verify karein.
                </p>
              </div>

              <div className="flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs">
                <Search className="h-3.5 w-3.5 text-slate-500" />
                <input
                  type="text"
                  placeholder="Search customer…"
                  value={customerSearch}
                  onChange={(e) => setCustomerSearch(e.target.value)}
                  className="bg-transparent text-white outline-none w-44"
                />
              </div>
            </div>

            {filteredCustomers.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-800 bg-slate-950/60 p-8 text-center text-xs text-slate-400">
                Koi customer record nahi mila.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredCustomers.map((c) => (
                  <div
                    key={c.id}
                    className="rounded-2xl border border-slate-800 bg-slate-950/70 p-4 space-y-3 shadow-sm"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="h-12 w-12 shrink-0 overflow-hidden rounded-xl border border-slate-700 bg-slate-900">
                          {c.photoDataUrl ? (
                            <img
                              src={c.photoDataUrl}
                              alt={c.fullName}
                              className="h-full w-full object-cover cursor-pointer"
                              onClick={() =>
                                setActiveImageModal({ url: c.photoDataUrl!, title: `${c.fullName} — Photo` })
                              }
                            />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center text-slate-500">
                              <Users className="h-5 w-5" />
                            </div>
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="font-display text-sm font-bold text-white truncate">{c.fullName}</div>
                          <div className="text-xs text-slate-400 truncate">{c.phone}</div>
                          <div className="text-[10px] text-slate-500 truncate">{c.email}</div>
                        </div>
                      </div>

                      <span
                        className={`rounded-md px-2 py-0.5 text-[9px] font-bold uppercase ${
                          c.status === 'verified'
                            ? 'bg-emerald-500/20 text-emerald-400'
                            : 'bg-amber-500/20 text-amber-300'
                        }`}
                      >
                        {c.status}
                      </span>
                    </div>

                    {/* CNIC preview buttons */}
                    <div className="flex gap-2 pt-2 border-t border-slate-800 text-[10px]">
                      {c.cnicFrontDataUrl && (
                        <button
                          type="button"
                          onClick={() =>
                            setActiveImageModal({ url: c.cnicFrontDataUrl!, title: `${c.fullName} — CNIC Front` })
                          }
                          className="flex-1 flex items-center justify-center gap-1 p-1.5 rounded-lg border border-slate-700 bg-slate-900 text-slate-300 hover:border-[#A7F432] cursor-pointer"
                        >
                          <Eye className="h-3 w-3 text-[#A7F432]" />
                          CNIC Front
                        </button>
                      )}
                      {c.cnicBackDataUrl && (
                        <button
                          type="button"
                          onClick={() =>
                            setActiveImageModal({ url: c.cnicBackDataUrl!, title: `${c.fullName} — CNIC Back` })
                          }
                          className="flex-1 flex items-center justify-center gap-1 p-1.5 rounded-lg border border-slate-700 bg-slate-900 text-slate-300 hover:border-[#A7F432] cursor-pointer"
                        >
                          <Eye className="h-3 w-3 text-[#A7F432]" />
                          CNIC Back
                        </button>
                      )}
                    </div>

                    <div className="flex gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => handleCloudCustomerAction(c.id, 'verified')}
                        className="flex min-h-[36px] w-full items-center justify-center rounded-xl bg-[#A7F432] px-3.5 text-xs font-bold text-slate-950 hover:bg-[#95E31F] cursor-pointer"
                      >
                        Approve &amp; Verify
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB: USERS COLLECTION (/users) */}
        {tab === 'users' && (
          <div className="rounded-3xl border border-slate-800 bg-slate-900/80 p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <h3 className="font-display text-lg font-extrabold text-white">
                  Shared Users Registry (/users)
                </h3>
                <p className="text-xs text-slate-400">
                  Real-time passengers and drivers synced with Rasta Fleet Admin.
                </p>
              </div>
              <span className="font-mono text-xs text-[#A7F432]">{cloudUsers.length} users</span>
            </div>
            {cloudUsers.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-800 bg-slate-950 p-8 text-center text-xs text-slate-400">
                No users synced yet. Users appear automatically when passengers or drivers sign in.
              </div>
            ) : (
              <div className="overflow-x-auto rounded-2xl border border-slate-800">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-950 text-slate-400 uppercase text-[10px]">
                    <tr>
                      <th className="p-3">Name</th>
                      <th className="p-3">Phone / Email</th>
                      <th className="p-3">City</th>
                      <th className="p-3">Role</th>
                      <th className="p-3 text-right">Wallet</th>
                      <th className="p-3 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800 bg-slate-900/50">
                    {cloudUsers.map((u) => (
                      <tr key={u.id}>
                        <td className="p-3 font-bold text-white">{u.fullName}</td>
                        <td className="p-3 text-slate-300">
                          <div>{u.phone || '—'}</div>
                          <div className="text-[10px] text-slate-500">{u.email}</div>
                        </td>
                        <td className="p-3 text-slate-300">{u.city}</td>
                        <td className="p-3 uppercase font-mono text-[10px] text-[#A7F432]">{u.role}</td>
                        <td className="p-3 text-right font-mono font-bold text-white">{formatINR(u.walletBalance)}</td>
                        <td className="p-3 text-right uppercase text-[10px] font-bold text-emerald-400">{u.status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* TAB: CAMPAIGNS & PAYMENT METHODS */}
        {tab === 'campaigns' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-3xl border border-slate-800 bg-slate-900/80 p-6 space-y-4">
              <h3 className="font-display text-base font-extrabold text-white">
                Promo Campaigns (/campaigns)
              </h3>
              <div className="grid grid-cols-2 gap-2.5">
                <input
                  type="text"
                  placeholder="Campaign title"
                  value={newCampTitle}
                  onChange={(e) => setNewCampTitle(e.target.value)}
                  className="col-span-2 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white outline-none focus:border-[#A7F432]"
                />
                <input
                  type="text"
                  placeholder="Subtitle / offer details"
                  value={newCampSub}
                  onChange={(e) => setNewCampSub(e.target.value)}
                  className="col-span-2 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white outline-none focus:border-[#A7F432]"
                />
                <input
                  type="text"
                  placeholder="Code (e.g. ARIFWALA10)"
                  value={newCampCode}
                  onChange={(e) => setNewCampCode(e.target.value)}
                  className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-mono text-white outline-none focus:border-[#A7F432]"
                />
                <input
                  type="number"
                  min={0}
                  max={100}
                  placeholder="Discount %"
                  value={newCampPct}
                  onChange={(e) => setNewCampPct(Number(e.target.value) || 0)}
                  className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-mono text-[#A7F432] outline-none focus:border-[#A7F432]"
                />
                <button
                  type="button"
                  onClick={handleAddCampaign}
                  className="col-span-2 flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-[#A7F432] text-xs font-extrabold text-slate-950 hover:bg-[#95E31F] cursor-pointer"
                >
                  <Plus className="h-4 w-4" />
                  Publish Campaign Live
                </button>
              </div>
              <div className="space-y-2 pt-2">
                {cloudCampaigns.map((c) => (
                  <div
                    key={c.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950 px-3.5 py-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-white truncate">{c.title}</div>
                      <div className="text-[11px] text-slate-400 truncate">
                        {c.subtitle} {c.code ? `· ${c.code}` : ''} ({c.discountPct}%)
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => deleteCampaign(c.id).catch(() => {})}
                      aria-label="Delete campaign"
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-red-500/20 hover:text-red-300 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-3xl border border-slate-800 bg-slate-900/80 p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-base font-extrabold text-white">
                  Payment Methods (/paymentMethods)
                </h3>
                <button
                  type="button"
                  onClick={handleSeedSharedDefaults}
                  className="rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-[11px] font-bold text-[#A7F432] hover:bg-slate-700 cursor-pointer"
                >
                  Sync Defaults
                </button>
              </div>
              <div className="space-y-2">
                {cloudPayments.map((pm) => (
                  <div
                    key={pm.id}
                    className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950 px-3.5 py-3 text-xs"
                  >
                    <div>
                      <div className="font-bold text-white">{pm.label}</div>
                      <div className="text-[11px] text-slate-400">{pm.hint}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        savePaymentMethod({
                          id: pm.id,
                          label: pm.label,
                          hint: pm.hint,
                          enabled: !pm.enabled,
                          sortOrder: pm.sortOrder,
                        }).catch(() => {})
                      }
                      className={`rounded-lg px-2.5 py-1 text-[10px] font-extrabold uppercase cursor-pointer ${
                        pm.enabled
                          ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                          : 'bg-slate-800 text-slate-400'
                      }`}
                    >
                      {pm.enabled ? 'Enabled' : 'Disabled'}
                    </button>
                  </div>
                ))}
              </div>

              <div className="pt-2 border-t border-slate-800">
                <h4 className="font-display text-sm font-bold text-white mb-2">
                  Ride Types (/rideTypes: {cloudRideTypes.length})
                </h4>
                <div className="grid grid-cols-2 gap-2">
                  {cloudRideTypes.map((rt) => (
                    <button
                      key={rt.id}
                      type="button"
                      onClick={() =>
                        saveRideType({
                          id: rt.id,
                          name: rt.name,
                          subtitle: rt.subtitle,
                          seats: rt.seats,
                          category: rt.category,
                          baseFare: rt.baseFare,
                          perKmRate: rt.perKmRate,
                          minFare: rt.minFare,
                          active: !rt.active,
                        }).catch(() => {})
                      }
                      className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-left text-xs cursor-pointer"
                    >
                      <span className="font-semibold text-white truncate">{rt.name}</span>
                      <span
                        className={`text-[10px] font-bold ${
                          rt.active ? 'text-[#A7F432]' : 'text-slate-500'
                        }`}
                      >
                        {rt.active ? 'ON' : 'OFF'}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 5: RATES & TAXES (KIRAYA CONFIG) */}
        {tab === 'rates' && (
          <div className="space-y-6">
            {/* Commission & Government Taxes */}
            <div className="rounded-3xl border border-slate-800 bg-slate-900/80 p-6 space-y-5">
              <div>
                <h3 className="font-display text-lg font-extrabold text-white">
                  Commission &amp; Government Tax Rates (%)
                </h3>
                <p className="text-xs text-slate-400">
                  Yeh percentages tamam rides par live apply hongi aur Firestore database mein save rahengi.
                </p>
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <label className="space-y-1.5">
                  <span className="text-xs font-bold text-slate-300">Company Fee (%)</span>
                  <input
                    type="number"
                    min={0}
                    max={50}
                    step={0.5}
                    value={draft.commissionPct}
                    onChange={(e) =>
                      setDraft((p) => ({ ...p, commissionPct: Number(e.target.value) || 0 }))
                    }
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 font-mono text-sm font-bold text-[#A7F432] outline-none focus:border-[#A7F432]"
                  />
                </label>

                <label className="space-y-1.5">
                  <span className="text-xs font-bold text-slate-300">PRA Sales Tax (%)</span>
                  <input
                    type="number"
                    min={0}
                    max={30}
                    step={0.5}
                    value={draft.praTaxPct}
                    onChange={(e) =>
                      setDraft((p) => ({ ...p, praTaxPct: Number(e.target.value) || 0 }))
                    }
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 font-mono text-sm font-bold text-amber-300 outline-none focus:border-[#A7F432]"
                  />
                </label>

                <label className="space-y-1.5">
                  <span className="text-xs font-bold text-slate-300">Withholding Tax (WHT %)</span>
                  <input
                    type="number"
                    min={0}
                    max={20}
                    step={0.5}
                    value={draft.whtTaxPct}
                    onChange={(e) =>
                      setDraft((p) => ({ ...p, whtTaxPct: Number(e.target.value) || 0 }))
                    }
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 font-mono text-sm font-bold text-amber-300 outline-none focus:border-[#A7F432]"
                  />
                </label>

                <label className="space-y-1.5">
                  <span className="text-xs font-bold text-slate-300">FED / Local Levy (%)</span>
                  <input
                    type="number"
                    min={0}
                    max={20}
                    step={0.5}
                    value={draft.fedTaxPct}
                    onChange={(e) =>
                      setDraft((p) => ({ ...p, fedTaxPct: Number(e.target.value) || 0 }))
                    }
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 font-mono text-sm font-bold text-amber-300 outline-none focus:border-[#A7F432]"
                  />
                </label>
              </div>

              {/* Auto Deduct Switch */}
              <div className="flex items-center justify-between gap-4 rounded-2xl border border-slate-800 bg-slate-950 p-4">
                <div>
                  <div className="text-sm font-bold text-white">
                    Auto-Deduct Commission on Ride Pickup
                  </div>
                  <div className="text-xs text-slate-400">
                    Driver jab ride accept karega toh company commission khud-ba-khud cut ho kar Firestore Company Khata mein credit ho jayega.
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
                  className={`relative h-7 w-12 shrink-0 rounded-full transition-colors cursor-pointer ${
                    draft.autoDeductCommission !== false ? 'bg-[#A7F432]' : 'bg-slate-700'
                  }`}
                >
                  <span
                    className={`absolute top-1 h-5 w-5 rounded-full transition-all ${
                      draft.autoDeductCommission !== false ? 'left-6 bg-slate-950' : 'left-1 bg-white'
                    }`}
                  />
                </button>
              </div>
            </div>

            {/* Vehicle Fare Rate Cards */}
            <div className="rounded-3xl border border-slate-800 bg-slate-900/80 p-6 space-y-5">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-display text-lg font-extrabold text-white">
                    Vehicle Fare Rate Cards (Kiraya Rate Card)
                  </h3>
                  <p className="text-xs text-slate-400">
                    Base Fare, Per Kilometer Rate aur Minimum Fare har gadi category ke liye live set karein.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {draft.fareRates.map((rate, idx) => (
                  <div
                    key={rate.vehicleId}
                    className="rounded-2xl border border-slate-800 bg-slate-950 p-4 space-y-3"
                  >
                    <div className="flex items-center justify-between font-bold text-sm text-white">
                      <span>{rate.name}</span>
                      <span className="font-mono text-xs text-[#A7F432]">Rs. {rate.minFare} min</span>
                    </div>

                    <div className="grid grid-cols-3 gap-2">
                      <label className="space-y-1">
                        <span className="text-[10px] text-slate-400">Base Fare</span>
                        <input
                          type="number"
                          min={0}
                          value={rate.baseFare}
                          onChange={(e) =>
                            handleUpdateFareRate(idx, 'baseFare', Number(e.target.value) || 0)
                          }
                          className="w-full rounded-xl border border-slate-700 bg-slate-900 px-2.5 py-1.5 font-mono text-xs font-bold text-white outline-none focus:border-[#A7F432]"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-[10px] text-slate-400">Per KM</span>
                        <input
                          type="number"
                          min={0}
                          value={rate.perKmRate}
                          onChange={(e) =>
                            handleUpdateFareRate(idx, 'perKmRate', Number(e.target.value) || 0)
                          }
                          className="w-full rounded-xl border border-slate-700 bg-slate-900 px-2.5 py-1.5 font-mono text-xs font-bold text-white outline-none focus:border-[#A7F432]"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-[10px] text-slate-400">Min Fare</span>
                        <input
                          type="number"
                          min={0}
                          value={rate.minFare}
                          onChange={(e) =>
                            handleUpdateFareRate(idx, 'minFare', Number(e.target.value) || 0)
                          }
                          className="w-full rounded-xl border border-slate-700 bg-slate-900 px-2.5 py-1.5 font-mono text-xs font-bold text-white outline-none focus:border-[#A7F432]"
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
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-[#A7F432] px-6 font-display text-sm font-extrabold text-slate-950 hover:bg-[#95E31F] disabled:opacity-60 cursor-pointer"
              >
                {savingCloud ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                Save Rates &amp; Taxes Live to Firestore
              </button>
            </div>
          </div>
        )}

        {/* TAB 6: ALL RIDES LOG */}
        {tab === 'rides' && (
          <div className="rounded-3xl border border-slate-800 bg-slate-900/80 p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <h3 className="font-display text-lg font-extrabold text-white">
                  Live Rides History &amp; Trips Log
                </h3>
                <p className="text-xs text-slate-400">
                  Network ki tamam completed aur cancelled rides ka mukammal record.
                </p>
              </div>
              <span className="text-xs font-mono text-slate-400">
                {(cloudRides.length || rides.length)} Total
              </span>
            </div>

            {(cloudRides.length > 0 ? cloudRides : rides).length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-800 bg-slate-950 p-8 text-center text-xs text-slate-400">
                Abhi koi ride complete nahi hui.
              </div>
            ) : (
              <div className="overflow-x-auto rounded-2xl border border-slate-800">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-950 text-slate-400 uppercase text-[10px] tracking-wider">
                    <tr>
                      <th className="p-3.5">Pickup → Drop</th>
                      <th className="p-3.5">Driver</th>
                      <th className="p-3.5">Vehicle</th>
                      <th className="p-3.5">Distance</th>
                      <th className="p-3.5 text-right">Fare</th>
                      <th className="p-3.5 text-right">Payment</th>
                      <th className="p-3.5 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800 bg-slate-900/50">
                    {(cloudRides.length > 0 ? cloudRides : rides).map((r) => (
                      <tr key={r.id} className="hover:bg-slate-800/40">
                        <td className="p-3.5 font-bold text-white whitespace-nowrap">
                          {r.pickupName} → {r.dropName}
                        </td>
                        <td className="p-3.5 text-slate-300">{r.driverName}</td>
                        <td className="p-3.5 text-slate-400 font-mono uppercase">{r.vehicleId}</td>
                        <td className="p-3.5 font-mono text-slate-300">{r.distanceKm} km</td>
                        <td className="p-3.5 text-right font-mono font-bold text-[#A7F432]">
                          {formatINR(r.agreedFare)}
                        </td>
                        <td className="p-3.5 text-right font-mono uppercase text-slate-300">
                          {r.paymentMethod}
                        </td>
                        <td className="p-3.5 text-right">
                          <span
                            className={`rounded px-2 py-0.5 text-[9px] font-bold uppercase ${
                              r.status === 'completed'
                                ? 'bg-emerald-500/20 text-emerald-400'
                                : 'bg-red-500/20 text-red-400'
                            }`}
                          >
                            {r.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* TAB 7: SCHEDULE & DELEGATION */}
        {tab === 'settings' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Payout & Tax Schedule */}
            <div className="rounded-3xl border border-slate-800 bg-slate-900/80 p-6 space-y-4">
              <h3 className="font-display text-base font-extrabold text-white">
                Payout &amp; Tax Filing Schedule
              </h3>
              <div className="space-y-3">
                <label className="block space-y-1.5">
                  <span className="text-xs font-semibold text-slate-300">Daily Payout Cutoff Time</span>
                  <input
                    type="text"
                    value={draft.payoutCutoff}
                    onChange={(e) => setDraft((p) => ({ ...p, payoutCutoff: e.target.value }))}
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-xs text-white outline-none focus:border-[#A7F432]"
                  />
                </label>
                <label className="block space-y-1.5">
                  <span className="text-xs font-semibold text-slate-300">Monthly Tax Filing Day (1–28)</span>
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
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 font-mono text-xs text-white outline-none focus:border-[#A7F432]"
                  />
                </label>
                <button
                  type="button"
                  onClick={handleSaveSettings}
                  disabled={savingCloud}
                  className="w-full min-h-[44px] flex items-center justify-center gap-2 rounded-xl bg-[#A7F432] text-xs font-bold text-slate-950 hover:bg-[#95E31F] cursor-pointer"
                >
                  <Save className="h-4 w-4" />
                  Save Schedule to Cloud
                </button>
              </div>
            </div>

            {/* Manager Delegation */}
            <div className="rounded-3xl border border-slate-800 bg-slate-900/80 p-6 space-y-4">
              <div className="flex items-center gap-2 font-display text-base font-extrabold text-white">
                <UserPlus className="h-5 w-5 text-[#A7F432]" />
                Add Extra Admin Manager
              </div>
              <p className="text-xs text-slate-400">
                Kisi aur partner ya accountant ko is console ka access dene ke liye unki Firebase UID aur Gmail add karein.
              </p>
              <div className="space-y-3">
                <input
                  type="text"
                  placeholder="Firebase Auth UID"
                  value={newAdminUid}
                  onChange={(e) => setNewAdminUid(e.target.value)}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 font-mono text-xs text-white outline-none focus:border-[#A7F432]"
                />
                <input
                  type="email"
                  placeholder="manager@gmail.com"
                  value={newAdminEmail}
                  onChange={(e) => setNewAdminEmail(e.target.value)}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-xs text-white outline-none focus:border-[#A7F432]"
                />
                <button
                  type="button"
                  onClick={handleAddAdmin}
                  className="w-full min-h-[44px] rounded-xl border border-[#A7F432] bg-slate-900 text-xs font-bold text-[#A7F432] hover:bg-[#A7F432] hover:text-slate-950 transition-colors cursor-pointer"
                >
                  Grant Admin Access
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
