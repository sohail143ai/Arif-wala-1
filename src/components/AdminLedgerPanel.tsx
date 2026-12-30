import { useCallback, useEffect, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  ArrowLeft,
  CalendarClock,
  Camera,
  Car,
  Check,
  CheckCircle2,
  Clock3,
  Cloud,
  Copy,
  Database,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  Landmark,
  Loader2,
  Lock,
  LogOut,
  MessageSquare,
  Plus,
  RefreshCw,
  Save,
  Search,
  Send,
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
  BankTopUpConfig,
  CampaignItem,
  CompanyLedgerEntry,
  CompletedRide,
  CustomerProfile,
  DriverRegistrationData,
  FareRuleItem,
  GovTaxLedgerEntry,
  PaymentMethodItem,
  RideTypeItem,
  WalletTransaction,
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
  CloudSupportTicket,
  CloudUserRecord,
  WalletProviderDetailsMap,
  addAdminEmailUid,
  adminApproveTopUpRequest,
  adminRejectTopUpRequest,
  adminReplySupportTicket,
  adminUpdateCustomerStatus,
  adminUpdateDriverStatus,
  checkIsAdminUser,
  deleteCampaign,
  deletePaymentMethod,
  fetchAllCustomersForAdmin,
  fetchAllDriversForAdmin,
  fetchCloudAdminSettings,
  fetchCompanyLedgerForAdmin,
  fetchDriverAllIdentityDocuments,
  fetchFirestoreReceiptBlob,
  fetchIdentityDocument,
  fetchRidesForAdmin,
  saveAdminBankConfig,
  saveAdminMobileWalletConfig,
  saveCampaign,
  saveCloudAdminSettings,
  saveFareRule,
  savePaymentMethod,
  saveRideTypeVehicleSelection,
  seedSharedCollectionsIfEmpty,
  subscribeAllRidesAdmin,
  subscribeAllWalletTransactionsAdmin,
  subscribeCampaigns,
  subscribeCompanyLedgerAdmin,
  subscribeCustomersAdmin,
  subscribeDriverBankConfig,
  subscribeDriversAdmin,
  subscribeFareRules,
  subscribeLegacyPaymentMethodsAdmin,
  subscribePaymentMethods,
  subscribeRideTypes,
  subscribeSettings,
  subscribeSupportTicketsAdmin,
  subscribeUsersAdmin,
  subscribeWalletProviderDetails,
  toggleRideTypeActive,
} from '../lib/firestoreService';
import {
  APPROVED_PAKISTAN_VEHICLES,
  BODY_STYLE_LABELS,
  findApprovedVehicleById,
  findApprovedVehicleByMakeModel,
  formatApprovedVehicleName,
  searchApprovedVehicles,
} from '../data/approvedVehicles';
import { normalizeRideCategoryKey } from '../utils/adminFareEngine';
import { formatCnicInput, maskCnic } from '../utils/customerPolicy';
import { getCategoryVehicleDisplay } from '../utils/vehicleImages';
import { ServerStatusBadge } from './ServerStatusBadge';
import { VehicleImage } from './VehicleImage';

export const DEFAULT_ADMIN_SETTINGS: AdminSettings = {
  commissionPct: 18,
  praTaxPct: 5,
  whtTaxPct: 0,
  fedTaxPct: 0,
  payoutCutoff: '08:00 PM PKT',
  taxFilingDay: 15,
  adminPhone: '+92 300 1234567',
  adminEmail: 'admin@arifwalaride.pk',
  webhookEndpoint: '',
  autoDeductCommission: true,
  fareRates: [
    { vehicleId: 'moto', name: 'Bike', baseFare: 80, perKmRate: 25, minFare: 120 },
    { vehicleId: 'auto', name: 'Auto Rickshaw', baseFare: 120, perKmRate: 45, minFare: 180 },
    { vehicleId: 'mini', name: 'Economy', baseFare: 170, perKmRate: 72, minFare: 250 },
    { vehicleId: 'sedan', name: 'Comfort', baseFare: 220, perKmRate: 90, minFare: 350 },
    { vehicleId: 'freight', name: 'Loader / Shehzore', baseFare: 650, perKmRate: 85, minFare: 1100 },
    { vehicleId: 'intercity', name: 'City to City AC', baseFare: 1200, perKmRate: 36, minFare: 3200 },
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
  | 'support'
  | 'safety'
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
  const [cloudSupportTickets, setCloudSupportTickets] = useState<CloudSupportTicket[]>([]);
  const [cloudWalletTxns, setCloudWalletTxns] = useState<Array<WalletTransaction & { ownerId: string }>>([]);
  const [bankConfig, setBankConfig] = useState<BankTopUpConfig | null>(null);
  const [bankStatusError, setBankStatusError] = useState<string | null>(null);
  const [bankDraft, setBankDraft] = useState({
    bankName: 'Meezan Bank Limited',
    nameEn: 'Meezan Bank',
    accountTitle: '',
    iban: '',
    accountNumber: '',
    branchCode: '',
    instructions: '',
    minAmount: '100',
    maxAmount: '1000000',
    active: true,
  });
  const [bankFormDirty, setBankFormDirty] = useState(false);
  const [showSavedIban, setShowSavedIban] = useState(false);
  const [savingBank, setSavingBank] = useState(false);
  const [legacyPayments, setLegacyPayments] = useState<
    Array<{ id: string; label: string; providerKey?: string }>
  >([]);
  const [walletDetails, setWalletDetails] = useState<WalletProviderDetailsMap>({
    easypaisa: null,
    jazzcash: null,
  });
  const [epDraft, setEpDraft] = useState({
    accountTitle: '',
    accountNumber: '',
    instructions: '',
    minAmount: '100',
    maxAmount: '500000',
    active: false,
  });
  const [jcDraft, setJcDraft] = useState({
    accountTitle: '',
    accountNumber: '',
    instructions: '',
    minAmount: '100',
    maxAmount: '500000',
    active: false,
  });
  const [epDirty, setEpDirty] = useState(false);
  const [jcDirty, setJcDirty] = useState(false);
  const [savingWalletKey, setSavingWalletKey] = useState<'easypaisa' | 'jazzcash' | null>(null);
  const [topUpFilter, setTopUpFilter] = useState<'all' | 'pending_verification' | 'approved' | 'rejected'>('pending_verification');
  const [processingTopUpId, setProcessingTopUpId] = useState<string | null>(null);
  const [rejectNoteDrafts, setRejectNoteDrafts] = useState<Record<string, string>>({});
  const [loadingReceiptTxId, setLoadingReceiptTxId] = useState<string | null>(null);
  const [receiptPreview, setReceiptPreview] = useState<{
    url: string;
    contentType: string;
    title: string;
    fileName?: string;
  } | null>(null);
  const [supportReplyDrafts, setSupportReplyDrafts] = useState<Record<string, string>>({});
  const [sendingSupportId, setSendingSupportId] = useState<string | null>(null);
  const [cloudSyncedAt, setCloudSyncedAt] = useState<number | null>(null);

  // New Campaign form state
  const [newCampTitle, setNewCampTitle] = useState('');
  const [newCampSub, setNewCampSub] = useState('');
  const [newCampCode, setNewCampCode] = useState('');
  const [newCampPct, setNewCampPct] = useState(10);

  // Filter & Search states
  const [driverFilter, setDriverFilter] = useState<'all' | 'verified' | 'submitted' | 'rejected' | 'draft'>('all');
  const [driverSearch, setDriverSearch] = useState('');
  const [customerSearch, setCustomerSearch] = useState('');
  const [ledgerSearch, setLedgerSearch] = useState('');

  // KYC Inspection, CNIC reveal, & Reject Reason Modal state
  const [activeImageModal, setActiveImageModal] = useState<{ url: string; title: string } | null>(null);
  const [revealedCnicIds, setRevealedCnicIds] = useState<Record<string, boolean>>({});
  const [kycInspectionModal, setKycInspectionModal] = useState<{
    title: string;
    subtitle?: string;
    cnicDisplay?: string;
    loading: boolean;
    error?: string;
    isDriver?: boolean;
    livePhoto?: string;
    cnicFront?: string;
    cnicBack?: string;
    licenseFront?: string;
    licenseBack?: string;
    vehiclePhotoFront?: string;
    vehiclePhotoSide?: string;
    vehicleDocument?: string;
  } | null>(null);
  const [rejectTarget, setRejectTarget] = useState<{
    kind: 'driver' | 'customer';
    id: string;
    name: string;
  } | null>(null);
  const [rejectReasonInput, setRejectReasonInput] = useState('');
  const [rejectBusy, setRejectBusy] = useState(false);

  const [editingRideTypeDocId, setEditingRideTypeDocId] = useState<string | null>(null);
  const [rideTypeVehicleQuery, setRideTypeVehicleQuery] = useState('');

  // Add second admin form
  const [newAdminUid, setNewAdminUid] = useState('');
  const [newAdminEmail, setNewAdminEmail] = useState('');

  useEffect(() => {
    setDraft(settings);
  }, [settings]);

  useEffect(() => {
    if (!bankConfig || bankFormDirty) return;
    setBankDraft({
      bankName: bankConfig.bankName || 'Meezan Bank Limited',
      nameEn: bankConfig.nameEn || 'Meezan Bank',
      accountTitle: bankConfig.accountTitle || '',
      iban: bankConfig.iban || '',
      accountNumber: bankConfig.accountNumber || '',
      branchCode: bankConfig.branchCode || bankConfig.branch || '',
      instructions: bankConfig.instructions || '',
      minAmount: bankConfig.minAmount !== undefined ? String(bankConfig.minAmount) : '100',
      maxAmount: bankConfig.maxAmount !== undefined ? String(bankConfig.maxAmount) : '1000000',
      active: bankConfig.active !== false,
    });
  }, [bankConfig, bankFormDirty]);

  useEffect(() => {
    const ep = walletDetails.easypaisa;
    if (ep && !epDirty) {
      setEpDraft({
        accountTitle: ep.accountTitle || '',
        accountNumber: ep.accountNumber || '',
        instructions: ep.instructions || '',
        minAmount: ep.minAmount !== undefined ? String(ep.minAmount) : '100',
        maxAmount: ep.maxAmount !== undefined ? String(ep.maxAmount) : '500000',
        active: ep.active,
      });
    }
  }, [walletDetails.easypaisa, epDirty]);

  useEffect(() => {
    const jc = walletDetails.jazzcash;
    if (jc && !jcDirty) {
      setJcDraft({
        accountTitle: jc.accountTitle || '',
        accountNumber: jc.accountNumber || '',
        instructions: jc.instructions || '',
        minAmount: jc.minAmount !== undefined ? String(jc.minAmount) : '100',
        maxAmount: jc.maxAmount !== undefined ? String(jc.maxAmount) : '500000',
        active: jc.active,
      });
    }
  }, [walletDetails.jazzcash, jcDirty]);

  useEffect(() => {
    return () => {
      if (receiptPreview?.url) {
        URL.revokeObjectURL(receiptPreview.url);
      }
    };
  }, [receiptPreview]);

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
        subscribePaymentMethods((list) => setCloudPayments(list)),
        subscribeLegacyPaymentMethodsAdmin((list) => setLegacyPayments(list)),
        subscribeWalletProviderDetails((details) => setWalletDetails(details)),
        subscribeSupportTicketsAdmin((list) => setCloudSupportTickets(list)),
        subscribeAllWalletTransactionsAdmin((list) => setCloudWalletTxns(list)),
        subscribeDriverBankConfig(
          (cfg) => {
            setBankConfig(cfg);
            setBankStatusError(null);
          },
          (err) => {
            setBankStatusError(
              err instanceof Error ? err.message : 'Could not load driver bank config.'
            );
          }
        )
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

  const driverNameByUid = useMemo(() => {
    const map = new Map<string, string>();
    cloudDrivers.forEach((d) => {
      map.set(d.id, d.fullName || d.phone || d.id.slice(0, 8));
    });
    return map;
  }, [cloudDrivers]);

  const customerNameByUid = useMemo(() => {
    const map = new Map<string, string>();
    cloudCustomers.forEach((c) => {
      map.set(c.id, c.fullName || c.phone || c.email || c.id.slice(0, 8));
    });
    cloudUsers.forEach((u) => {
      if (!map.has(u.id)) {
        map.set(u.id, u.fullName || u.phone || u.email || u.id.slice(0, 8));
      }
    });
    return map;
  }, [cloudCustomers, cloudUsers]);

  const topUpRequests = useMemo(() => {
    const rank = (status?: string) =>
      status === 'pending_verification' ? 0 : status === 'approved' ? 1 : 2;
    return cloudWalletTxns
      .filter((tx) => tx.type === 'topup_request')
      .sort((a, b) => {
        const diff = rank(a.status) - rank(b.status);
        if (diff !== 0) return diff;
        return (b.createdAtMs ?? 0) - (a.createdAtMs ?? 0);
      });
  }, [cloudWalletTxns]);

  const pendingTopUpCount = useMemo(
    () => topUpRequests.filter((t) => t.status === 'pending_verification').length,
    [topUpRequests]
  );

  const filteredTopUpRequests = useMemo(() => {
    if (topUpFilter === 'all') return topUpRequests;
    return topUpRequests.filter((t) => t.status === topUpFilter);
  }, [topUpRequests, topUpFilter]);

  const maskIbanAdmin = (value: string) => {
    const clean = value.replace(/\s+/g, '');
    if (clean.length <= 4) return clean ? '••••' : '';
    return `•••• •••• •••• ${clean.slice(-4)}`;
  };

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

  const handleSaveBankConfig = async () => {
    if (savingBank) return;
    if (!bankDraft.bankName.trim() || !bankDraft.accountTitle.trim() || bankDraft.iban.replace(/\s+/g, '').length < 8) {
      onNotify('Bank name, account title, and a valid IBAN / account number are required.');
      return;
    }
    setSavingBank(true);
    try {
      const parsedMin = bankDraft.minAmount.trim() ? Number(bankDraft.minAmount) : undefined;
      const parsedMax = bankDraft.maxAmount.trim() ? Number(bankDraft.maxAmount) : undefined;
      await saveAdminBankConfig({
        docId: bankConfig?.docId,
        bankName: bankDraft.bankName.trim(),
        nameEn: bankDraft.nameEn.trim() || 'Meezan Bank',
        accountTitle: bankDraft.accountTitle.trim(),
        iban: bankDraft.iban.trim(),
        accountNumber: bankDraft.accountNumber.trim(),
        branchCode: bankDraft.branchCode.trim(),
        instructions: bankDraft.instructions.trim(),
        minAmount: Number.isFinite(parsedMin) ? parsedMin : undefined,
        maxAmount: Number.isFinite(parsedMax) ? parsedMax : undefined,
        feePercent: bankConfig?.feePercent,
        active: bankDraft.active,
      });
      setBankFormDirty(false);
      setShowSavedIban(false);
      onNotify(
        `Saved to paymentMethods/${bankConfig?.docId || 'pm-1798533870854'} (verified wallet users & admin only).`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save bank details');
    } finally {
      setSavingBank(false);
    }
  };

  const handleSaveMobileWallet = async (key: 'easypaisa' | 'jazzcash') => {
    if (savingWalletKey) return;
    const targetDraft = key === 'easypaisa' ? epDraft : jcDraft;
    setSavingWalletKey(key);
    try {
      await saveAdminMobileWalletConfig({
        providerKey: key,
        accountTitle: targetDraft.accountTitle.trim(),
        accountNumber: targetDraft.accountNumber.trim(),
        instructions: targetDraft.instructions.trim(),
        minAmount: targetDraft.minAmount.trim() ? Number(targetDraft.minAmount) : 100,
        maxAmount: targetDraft.maxAmount.trim() ? Number(targetDraft.maxAmount) : 500000,
        active: targetDraft.active,
      });
      if (key === 'easypaisa') setEpDirty(false);
      else setJcDirty(false);
      onNotify(
        `${key === 'easypaisa' ? 'EasyPaisa' : 'JazzCash'} wallet details saved to paymentMethods/${key}.`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save mobile wallet details');
    } finally {
      setSavingWalletKey(null);
    }
  };

  const handleCloseReceiptPreview = () => {
    setReceiptPreview((prev) => {
      if (prev?.url) URL.revokeObjectURL(prev.url);
      return null;
    });
  };

  const handleViewTopUpReceipt = async (tx: WalletTransaction & { ownerId: string }) => {
    if (!tx.receiptId || loadingReceiptTxId) return;
    setLoadingReceiptTxId(tx.id);
    try {
      const { blob, contentType } = await fetchFirestoreReceiptBlob(tx.receiptId);
      const url = URL.createObjectURL(blob);
      setReceiptPreview((prev) => {
        if (prev?.url) URL.revokeObjectURL(prev.url);
        return {
          url,
          contentType: tx.receiptContentType || contentType,
          title: `Receipt · ${driverNameByUid.get(tx.ownerId) || tx.ownerId.slice(0, 8)} · ${formatINR(tx.amount)}`,
          fileName: tx.receiptFileName,
        };
      });
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to load receipt from Firestore.');
    } finally {
      setLoadingReceiptTxId(null);
    }
  };

  const handleApproveTopUp = async (tx: WalletTransaction & { ownerId: string }) => {
    if (processingTopUpId) return;
    setProcessingTopUpId(tx.id);
    try {
      const res = await adminApproveTopUpRequest(tx.id);
      if (res.alreadyProcessed) {
        onNotify('This request was already processed — no duplicate credit applied.');
      } else {
        const dueMsg =
          res.dueSettled && res.dueSettled > 0
            ? ` (settled ${formatINR(res.dueSettled)} pending due)`
            : '';
        onNotify(
          `Approved ${formatINR(res.amount)}${dueMsg} — ${res.walletScope === 'customer' ? 'customer' : 'driver'} wallet updated to ${formatINR(res.balanceAfter)}.`
        );
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to approve top-up request.');
    } finally {
      setProcessingTopUpId(null);
    }
  };

  const handleRejectTopUp = async (tx: WalletTransaction & { ownerId: string }) => {
    if (processingTopUpId) return;
    setProcessingTopUpId(tx.id);
    try {
      const note = rejectNoteDrafts[tx.id]?.trim();
      const res = await adminRejectTopUpRequest(tx.id, note);
      if (res.alreadyProcessed) {
        onNotify('This request was already processed.');
      } else {
        setRejectNoteDrafts((prev) => {
          const next = { ...prev };
          delete next[tx.id];
          return next;
        });
        onNotify('Top-up request rejected — driver balance unchanged.');
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to reject top-up request.');
    } finally {
      setProcessingTopUpId(null);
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
    status: DriverRegistrationData['registrationStatus'],
    rejectionReason?: string
  ) => {
    try {
      await adminUpdateDriverStatus(driverId, status, rejectionReason);
      const nextReason = status === 'rejected' ? rejectionReason?.trim() || '' : '';
      setCloudDrivers((prev) =>
        prev.map((d) =>
          d.id === driverId
            ? { ...d, registrationStatus: status, rejectionReason: nextReason }
            : d
        )
      );
      if (firebaseUser && driverId === firebaseUser.uid) {
        onUpdateDriverProfile({
          ...driverProfile,
          registrationStatus: status,
          rejectionReason: nextReason,
        });
      }
      onNotify(
        status === 'rejected'
          ? 'Driver registration rejected with reason.'
          : `Driver status updated to ${status}`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Update failed');
    }
  };

  const handleCloudCustomerAction = async (
    customerId: string,
    status: CustomerProfile['status'],
    rejectionReason?: string
  ) => {
    try {
      await adminUpdateCustomerStatus(customerId, status, rejectionReason);
      const nextReason = status === 'rejected' ? rejectionReason?.trim() || '' : '';
      setCloudCustomers((prev) =>
        prev.map((c) =>
          c.id === customerId ? { ...c, status, rejectionReason: nextReason } : c
        )
      );
      if (firebaseUser && customerId === firebaseUser.uid) {
        onUpdateCustomerProfile({
          ...customerProfile,
          status,
          rejectionReason: nextReason,
          adminApprovedAt: status === 'verified' ? Date.now() : customerProfile.adminApprovedAt,
          otpCode: undefined,
          otpExpiresAt: undefined,
        });
      }
      onNotify(
        status === 'rejected'
          ? 'Passenger registration rejected with reason.'
          : `Customer status updated to ${status}`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Update failed');
    }
  };

  const handleInspectKycPhotos = async (params: {
    title: string;
    subtitle?: string;
    cnicNumber?: string;
    uid: string;
    isDriver?: boolean;
    frontDocId?: string;
    backDocId?: string;
    liveDocId?: string;
    legacyFront?: string;
    legacyBack?: string;
    legacyLive?: string;
    legacyDocs?: Partial<Record<'cnicFront' | 'cnicBack' | 'licenseFront' | 'licenseBack' | 'vehiclePhotoFront' | 'vehiclePhotoSide' | 'vehicleDocument' | 'liveSelfie', string>>;
  }) => {
    const uid = params.uid;
    setKycInspectionModal({
      title: params.title,
      subtitle: params.subtitle,
      cnicDisplay: params.cnicNumber ? formatCnicInput(params.cnicNumber) : undefined,
      isDriver: params.isDriver,
      loading: true,
    });
    try {
      if (params.isDriver) {
        const allDocs = await fetchDriverAllIdentityDocuments(uid);
        const frontUrl = allDocs.cnicFront?.dataUrl || params.legacyFront || params.legacyDocs?.cnicFront;
        const backUrl = allDocs.cnicBack?.dataUrl || params.legacyBack || params.legacyDocs?.cnicBack;
        const liveUrl = allDocs.livePhoto?.dataUrl || params.legacyLive || params.legacyDocs?.liveSelfie;
        const licenseFront = allDocs.licenseFront?.dataUrl || params.legacyDocs?.licenseFront;
        const licenseBack = allDocs.licenseBack?.dataUrl || params.legacyDocs?.licenseBack;
        const vehiclePhotoFront = allDocs.vehiclePhotoFront?.dataUrl || params.legacyDocs?.vehiclePhotoFront;
        const vehiclePhotoSide = allDocs.vehiclePhotoSide?.dataUrl || params.legacyDocs?.vehiclePhotoSide;
        const vehicleDocument = allDocs.vehicleDocument?.dataUrl || params.legacyDocs?.vehicleDocument;
        const anyFound = Boolean(
          frontUrl ||
            backUrl ||
            liveUrl ||
            licenseFront ||
            licenseBack ||
            vehiclePhotoFront ||
            vehiclePhotoSide ||
            vehicleDocument
        );
        setKycInspectionModal({
          title: params.title,
          subtitle: params.subtitle,
          cnicDisplay: params.cnicNumber ? formatCnicInput(params.cnicNumber) : undefined,
          isDriver: true,
          loading: false,
          cnicFront: frontUrl,
          cnicBack: backUrl,
          livePhoto: liveUrl,
          licenseFront,
          licenseBack,
          vehiclePhotoFront,
          vehiclePhotoSide,
          vehicleDocument,
          error: !anyFound
            ? 'No KYC or vehicle documents have been uploaded for this driver yet.'
            : undefined,
        });
        return;
      }

      const [frontDoc, backDoc, liveDoc] = await Promise.all([
        fetchIdentityDocument(params.frontDocId || `${uid}_cnicFront`).catch(() => null),
        fetchIdentityDocument(params.backDocId || `${uid}_cnicBack`).catch(() => null),
        fetchIdentityDocument(params.liveDocId || `${uid}_livePhoto`).catch(() => null),
      ]);
      const frontUrl = frontDoc?.dataUrl || params.legacyFront;
      const backUrl = backDoc?.dataUrl || params.legacyBack;
      const liveUrl = liveDoc?.dataUrl || params.legacyLive;
      setKycInspectionModal({
        title: params.title,
        subtitle: params.subtitle,
        cnicDisplay: params.cnicNumber ? formatCnicInput(params.cnicNumber) : undefined,
        isDriver: false,
        loading: false,
        cnicFront: frontUrl,
        cnicBack: backUrl,
        livePhoto: liveUrl,
        error:
          !frontUrl && !backUrl && !liveUrl
            ? 'No CNIC or live camera photos have been uploaded for this user yet.'
            : undefined,
      });
    } catch (err) {
      setKycInspectionModal({
        title: params.title,
        subtitle: params.subtitle,
        cnicDisplay: params.cnicNumber ? formatCnicInput(params.cnicNumber) : undefined,
        isDriver: params.isDriver,
        loading: false,
        error: err instanceof Error ? err.message : 'Unable to load KYC documents.',
      });
    }
  };

  const handleConfirmReject = async () => {
    if (!rejectTarget) return;
    const reason = rejectReasonInput.trim();
    if (!reason) {
      onNotify('Please enter a clear rejection reason so the user knows what to fix.');
      return;
    }
    setRejectBusy(true);
    try {
      if (rejectTarget.kind === 'driver') {
        await handleCloudDriverAction(rejectTarget.id, 'rejected', reason);
      } else {
        await handleCloudCustomerAction(rejectTarget.id, 'rejected', reason);
      }
      setRejectTarget(null);
      setRejectReasonInput('');
    } finally {
      setRejectBusy(false);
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
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm">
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

      {/* Restricted KYC Inspection Modal (reads identityDocuments/{uid}_{docType} for Admin only) */}
      {kycInspectionModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm">
          <div className="relative max-w-3xl w-full rounded-2xl border border-slate-700 bg-slate-900 p-5 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3 border-b border-slate-800 pb-3">
              <div>
                <h4 className="font-display text-base font-bold text-white">
                  {kycInspectionModal.title}
                </h4>
                {kycInspectionModal.subtitle && (
                  <p className="text-xs text-slate-400 mt-0.5">{kycInspectionModal.subtitle}</p>
                )}
                {kycInspectionModal.cnicDisplay && (
                  <p className="mt-1 font-mono text-xs text-[#A7F432]">
                    CNIC: {kycInspectionModal.cnicDisplay}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setKycInspectionModal(null)}
                aria-label="Close KYC inspection"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {kycInspectionModal.loading ? (
              <div className="flex flex-col items-center justify-center py-12 text-xs text-slate-400 gap-2">
                <Loader2 className="h-6 w-6 animate-spin text-[#A7F432]" />
                <span>Loading encrypted KYC photos from Firestore…</span>
              </div>
            ) : (
              <>
                {kycInspectionModal.error && (
                  <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
                    {kycInspectionModal.error}
                  </div>
                )}
                <div
                  className={
                    kycInspectionModal.isDriver
                      ? 'grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3'
                      : 'grid grid-cols-1 sm:grid-cols-3 gap-3'
                  }
                >
                  {(kycInspectionModal.isDriver
                    ? [
                        { label: 'Live Camera Selfie', src: kycInspectionModal.livePhoto },
                        { label: 'CNIC Front', src: kycInspectionModal.cnicFront },
                        { label: 'CNIC Back', src: kycInspectionModal.cnicBack },
                        { label: 'License Front', src: kycInspectionModal.licenseFront },
                        { label: 'License Back', src: kycInspectionModal.licenseBack },
                        { label: 'Vehicle Front', src: kycInspectionModal.vehiclePhotoFront },
                        { label: 'Vehicle Side', src: kycInspectionModal.vehiclePhotoSide },
                        { label: 'Vehicle Document', src: kycInspectionModal.vehicleDocument },
                      ]
                    : [
                        { label: 'Live Camera Selfie', src: kycInspectionModal.livePhoto },
                        { label: 'CNIC Front', src: kycInspectionModal.cnicFront },
                        { label: 'CNIC Back', src: kycInspectionModal.cnicBack },
                      ]
                  ).map((item) => (
                    <div
                      key={item.label}
                      className="rounded-xl border border-slate-800 bg-slate-950 p-2.5 space-y-2"
                    >
                      <div className="text-[11px] font-bold text-slate-300">{item.label}</div>
                      {item.src ? (
                        <img
                          src={item.src}
                          alt={item.label}
                          onClick={() =>
                            setActiveImageModal({
                              url: item.src!,
                              title: `${kycInspectionModal.title} — ${item.label}`,
                            })
                          }
                          className="h-44 w-full rounded-lg object-cover border border-slate-800 cursor-pointer hover:opacity-90"
                        />
                      ) : (
                        <div className="flex h-44 w-full items-center justify-center rounded-lg border border-dashed border-slate-800 text-[11px] text-slate-500">
                          Not uploaded
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Reject Registration with Reason Modal */}
      {rejectTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-slate-700 bg-slate-900 p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <h4 className="font-display text-base font-bold text-white">
                  Reject {rejectTarget.kind === 'driver' ? 'Driver' : 'Passenger'} Registration
                </h4>
                <p className="text-xs text-slate-400 mt-0.5">{rejectTarget.name}</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setRejectTarget(null);
                  setRejectReasonInput('');
                }}
                aria-label="Close rejection dialog"
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="space-y-2">
              <label className="block text-xs font-bold text-slate-300">
                Reason shown to user (required)
              </label>
              <textarea
                rows={3}
                value={rejectReasonInput}
                onChange={(e) => setRejectReasonInput(e.target.value)}
                placeholder="e.g., CNIC back photo is blurry or live selfie does not match CNIC. Please recapture."
                className="w-full rounded-xl border border-slate-700 bg-slate-950 p-3 text-xs text-white outline-none focus:border-red-400"
              />
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setRejectTarget(null);
                  setRejectReasonInput('');
                }}
                className="min-h-[40px] flex-1 rounded-xl border border-slate-700 bg-slate-800 text-xs font-bold text-slate-300 hover:bg-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={rejectBusy}
                onClick={handleConfirmReject}
                className="min-h-[40px] flex-1 rounded-xl bg-red-600 text-xs font-bold text-white hover:bg-red-700 disabled:opacity-60 cursor-pointer"
              >
                {rejectBusy ? 'Rejecting…' : 'Confirm Reject'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Protected Wallet Top-Up Receipt Preview Modal (image or PDF loaded from Firestore walletReceipts) */}
      {receiptPreview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm">
          <div className="relative max-w-3xl w-full rounded-2xl border border-slate-700 bg-slate-900 p-4 space-y-3 shadow-2xl">
            <div className="flex items-center justify-between gap-3 border-b border-slate-800 pb-2">
              <div className="min-w-0">
                <h4 className="truncate font-display text-sm font-bold text-white">
                  {receiptPreview.title}
                </h4>
                {receiptPreview.fileName && (
                  <p className="truncate text-[11px] text-slate-400">{receiptPreview.fileName}</p>
                )}
              </div>
              <button
                type="button"
                onClick={handleCloseReceiptPreview}
                aria-label="Close receipt preview"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="overflow-hidden rounded-xl bg-black flex items-center justify-center max-h-[76vh]">
              {receiptPreview.contentType.includes('pdf') ? (
                <iframe
                  src={receiptPreview.url}
                  title={receiptPreview.title}
                  className="h-[72vh] w-full bg-white"
                />
              ) : (
                <img
                  src={receiptPreview.url}
                  alt={receiptPreview.title}
                  className="max-h-[72vh] w-auto object-contain"
                />
              )}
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
                BidDrive Digital Manager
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
              {
                id: 'campaigns',
                label: `Campaigns & Pay (${cloudCampaigns.length}${pendingTopUpCount > 0 ? ` · ${pendingTopUpCount} pending` : ''})`,
                Icon: Sparkles,
              },
              { id: 'rides', label: `Rides Log (${(cloudRides.length || rides.length)})`, Icon: Car },
              { id: 'support', label: `Support (${cloudSupportTickets.filter((t) => t.status === 'open').length})`, Icon: MessageSquare },
              { id: 'safety', label: 'Safety & Audit', Icon: ShieldAlert },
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
                  {(['all', 'verified', 'submitted', 'rejected', 'draft'] as const).map((st) => (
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
                  const drvUid = drv.ownerId || drv.id;
                  const cnicKey = `drv_${drv.id}`;
                  const isRevealed = Boolean(revealedCnicIds[cnicKey]);
                  const hasIdentityDocs = Boolean(
                    drv.hasPhoto ||
                      drv.hasCnicFront ||
                      drv.hasCnicBack ||
                      drv.hasLicenseFront ||
                      drv.hasLicenseBack ||
                      drv.hasVehiclePhotoFront ||
                      drv.hasVehiclePhotoSide ||
                      drv.hasVehicleDocument ||
                      drv.docsCount > 0 ||
                      drv.livePhotoDocId ||
                      drv.cnicFrontDocId ||
                      drv.cnicBackDocId ||
                      drv.docs?.cnicFront ||
                      drv.docs?.liveSelfie
                  );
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
                              {drv.phone || '—'} · Plate:{' '}
                              <span className="font-mono text-slate-200">{drv.plateNumber || '—'}</span>
                            </div>
                            <div className="text-[11px] text-slate-400">
                              License: <span className="font-mono text-slate-200">{drv.licenseNumber || '—'}</span> · Docs:{' '}
                              <span className="font-mono text-slate-200">{drv.docsCount}/5</span> · City:{' '}
                              <span className="text-slate-200">{drv.city || 'Arifwala'}</span> · Wallet:{' '}
                              <span
                                className={`font-mono font-bold ${
                                  drv.walletBalance < 0 ? 'text-red-400' : 'text-[#A7F432]'
                                }`}
                              >
                                {formatINR(drv.walletBalance)}
                              </span>
                            </div>
                            {drv.email && (
                              <div className="text-[11px] text-slate-400 truncate">{drv.email}</div>
                            )}
                            {drv.cnicNumber && (
                              <div className="mt-1 flex items-center gap-1.5 text-[11px]">
                                <span className="font-mono text-slate-300">
                                  CNIC: {isRevealed ? formatCnicInput(drv.cnicNumber) : maskCnic(drv.cnicNumber)}
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setRevealedCnicIds((prev) => ({ ...prev, [cnicKey]: !prev[cnicKey] }))
                                  }
                                  className="inline-flex items-center gap-0.5 rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-semibold text-slate-300 hover:text-white cursor-pointer"
                                >
                                  {isRevealed ? <EyeOff className="h-2.5 w-2.5" /> : <Eye className="h-2.5 w-2.5" />}
                                  {isRevealed ? 'Hide' : 'Show'}
                                </button>
                              </div>
                            )}
                            <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-400">
                              <VehicleImage
                                approvedVehicleId={drv.approvedVehicleId}
                                vehicleMake={drv.vehicleMake}
                                vehicleModel={drv.vehicleModel}
                                vehicleId={drv.vehicleType}
                                className="h-5 w-8 shrink-0 rounded border border-slate-700 bg-[#161920]"
                              />
                              <span className="font-semibold text-slate-200">
                                {drv.vehicleModel || drv.vehicleType}
                              </span>
                              {(() => {
                                const matched =
                                  findApprovedVehicleById(drv.approvedVehicleId) ||
                                  findApprovedVehicleByMakeModel(drv.vehicleMake, drv.vehicleModel);
                                const origin = drv.vehicleOrigin || matched?.origin;
                                return (
                                  <>
                                    {origin && (
                                      <span
                                        className={`rounded px-1.5 py-0.5 text-[9px] font-bold ${
                                          origin === 'JDM'
                                            ? 'bg-sky-500/15 text-sky-300'
                                            : 'bg-emerald-500/15 text-emerald-300'
                                        }`}
                                      >
                                        {origin}
                                      </span>
                                    )}
                                    {matched && (
                                      <span className="rounded bg-[#A7F432]/15 px-1.5 py-0.5 text-[9px] font-bold text-[#A7F432]">
                                        Approved: {matched.approvedCategoryLabel}
                                      </span>
                                    )}
                                  </>
                                );
                              })()}
                            </div>
                          </div>
                        </div>

                        <span
                          className={`rounded-lg px-2.5 py-1 text-[10px] font-extrabold uppercase ${
                            drv.registrationStatus === 'verified'
                              ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                              : drv.registrationStatus === 'rejected'
                              ? 'bg-red-500/20 text-red-300 border border-red-500/30'
                              : drv.registrationStatus === 'submitted'
                              ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                              : 'bg-slate-800 text-slate-400'
                          }`}
                        >
                          {drv.registrationStatus}
                        </span>
                      </div>

                      {drv.registrationStatus === 'rejected' && drv.rejectionReason && (
                        <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-[11px] text-red-200">
                          <span className="font-bold">Rejection Reason:</span> {drv.rejectionReason}
                        </div>
                      )}

                      {/* View Restricted KYC Identity Photos + Legacy Vehicle Docs */}
                      <div className="space-y-2 border-t border-slate-800/80 pt-3">
                        <button
                          type="button"
                          onClick={() =>
                            handleInspectKycPhotos({
                              title: `${drv.fullName} — Driver KYC & Vehicle`,
                              subtitle: `${drv.phone}${drv.email ? ` · ${drv.email}` : ''}`,
                              cnicNumber: drv.cnicNumber,
                              uid: drvUid,
                              isDriver: true,
                              frontDocId: drv.cnicFrontDocId,
                              backDocId: drv.cnicBackDocId,
                              liveDocId: drv.livePhotoDocId,
                              legacyFront: drv.docs?.cnicFront,
                              legacyBack: drv.docs?.cnicBack,
                              legacyLive: drv.docs?.liveSelfie,
                              legacyDocs: drv.docs,
                            })
                          }
                          className="flex min-h-[38px] w-full items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-3 text-xs font-bold text-slate-200 hover:border-[#A7F432] hover:text-white cursor-pointer"
                        >
                          <Camera className="h-4 w-4 text-[#A7F432]" />
                          {hasIdentityDocs
                            ? `Inspect KYC & Vehicle Docs (${drv.docsCount}/5)`
                            : 'Check KYC & Vehicle Docs in Firestore'}
                        </button>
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
                          onClick={() => {
                            setRejectTarget({ kind: 'driver', id: drv.id, name: drv.fullName });
                            setRejectReasonInput(drv.rejectionReason || '');
                          }}
                          className="min-h-[40px] rounded-xl border border-red-500/40 bg-red-500/15 px-3.5 text-xs font-bold text-red-200 hover:bg-red-500/25 cursor-pointer"
                        >
                          Reject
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
                  Passengers ki live camera photo aur Shanakhti Card (CNIC Front/Back) check karke approve ya reason ke sath reject karein.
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
                {filteredCustomers.map((c) => {
                  const custUid = c.ownerId || c.id;
                  const cnicKey = `cust_${c.id}`;
                  const isRevealed = Boolean(revealedCnicIds[cnicKey]);
                  const hasDocs = Boolean(
                    c.hasPhoto ||
                      c.hasCnicFront ||
                      c.hasCnicBack ||
                      c.livePhotoDocId ||
                      c.cnicFrontDocId ||
                      c.cnicBackDocId ||
                      c.photoDataUrl ||
                      c.cnicFrontDataUrl
                  );
                  return (
                    <div
                      key={c.id}
                      className="rounded-2xl border border-slate-800 bg-slate-950/70 p-4 space-y-3 shadow-sm"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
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
                            {c.cnicNumber && (
                              <div className="mt-1 flex items-center gap-1.5 text-[10px]">
                                <span className="font-mono text-slate-300">
                                  {isRevealed ? formatCnicInput(c.cnicNumber) : maskCnic(c.cnicNumber)}
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setRevealedCnicIds((prev) => ({ ...prev, [cnicKey]: !prev[cnicKey] }))
                                  }
                                  className="inline-flex items-center gap-0.5 rounded bg-slate-800 px-1.5 py-0.5 text-[9px] font-semibold text-slate-300 hover:text-white cursor-pointer"
                                >
                                  {isRevealed ? <EyeOff className="h-2.5 w-2.5" /> : <Eye className="h-2.5 w-2.5" />}
                                  {isRevealed ? 'Hide' : 'Show'}
                                </button>
                              </div>
                            )}
                          </div>
                        </div>

                        <span
                          className={`rounded-md px-2 py-0.5 text-[9px] font-bold uppercase shrink-0 ${
                            c.status === 'verified'
                              ? 'bg-emerald-500/20 text-emerald-400'
                              : c.status === 'rejected'
                              ? 'bg-red-500/20 text-red-300'
                              : c.status === 'pending_approval'
                              ? 'bg-amber-500/20 text-amber-300'
                              : 'bg-slate-800 text-slate-400'
                          }`}
                        >
                          {c.status}
                        </span>
                      </div>

                      {c.status === 'rejected' && c.rejectionReason && (
                        <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-2.5 py-1.5 text-[10px] text-red-200">
                          <span className="font-bold">Reason:</span> {c.rejectionReason}
                        </div>
                      )}

                      {/* KYC Photos Inspection Button */}
                      <div className="pt-2 border-t border-slate-800">
                        <button
                          type="button"
                          onClick={() =>
                            handleInspectKycPhotos({
                              title: `${c.fullName} — Passenger KYC`,
                              subtitle: `${c.phone}${c.email ? ` · ${c.email}` : ''}`,
                              cnicNumber: c.cnicNumber,
                              uid: custUid,
                              frontDocId: c.cnicFrontDocId,
                              backDocId: c.cnicBackDocId,
                              liveDocId: c.livePhotoDocId,
                              legacyFront: c.cnicFrontDataUrl,
                              legacyBack: c.cnicBackDataUrl,
                              legacyLive: c.photoDataUrl,
                            })
                          }
                          className="flex min-h-[36px] w-full items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 text-[11px] font-bold text-slate-200 hover:border-[#A7F432] cursor-pointer"
                        >
                          <Camera className="h-3.5 w-3.5 text-[#A7F432]" />
                          {hasDocs ? 'View KYC Photos (Selfie & CNIC)' : 'Check KYC Photos'}
                        </button>
                      </div>

                      <div className="flex gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => handleCloudCustomerAction(c.id, 'verified')}
                          className="flex min-h-[36px] flex-1 items-center justify-center rounded-xl bg-[#A7F432] px-3 text-xs font-bold text-slate-950 hover:bg-[#95E31F] cursor-pointer"
                        >
                          Approve &amp; Verify
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setRejectTarget({ kind: 'customer', id: c.id, name: c.fullName });
                            setRejectReasonInput(c.rejectionReason || '');
                          }}
                          className="min-h-[36px] rounded-xl border border-red-500/40 bg-red-500/15 px-3 text-xs font-bold text-red-200 hover:bg-red-500/25 cursor-pointer"
                        >
                          Reject
                        </button>
                      </div>
                    </div>
                  );
                })}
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
                    <div className="min-w-0">
                      <div className="font-bold text-white flex items-center gap-2">
                        <span>{pm.label}</span>
                        {pm.id === 'cash' && (
                          <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-semibold text-slate-300">
                            Ride cash only
                          </span>
                        )}
                      </div>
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

              {legacyPayments.length > 0 && (
                <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 space-y-2 text-xs">
                  <div className="font-bold text-amber-200">
                    Legacy paymentMethods (hidden from Driver &amp; Customer wallets)
                  </div>
                  {legacyPayments.map((lp) => (
                    <div
                      key={lp.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-amber-500/20 bg-slate-950/60 px-2.5 py-2"
                    >
                      <span className="truncate text-slate-200">
                        {lp.label} <span className="font-mono text-[10px] text-slate-500">({lp.id})</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          deletePaymentMethod(lp.id)
                            .then(() => onNotify(`Deleted legacy method ${lp.id}.`))
                            .catch(() => onNotify(`Could not delete ${lp.id}.`));
                        }}
                        className="rounded-md border border-rose-500/40 bg-rose-500/15 px-2 py-1 text-[10px] font-bold text-rose-200 hover:bg-rose-500/30 cursor-pointer"
                      >
                        Delete
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {/* Company EasyPaisa & JazzCash Wallet Account Details (no invented defaults) */}
              <div className="pt-2 border-t border-slate-800 grid grid-cols-1 gap-3">
                {(
                  [
                    {
                      key: 'easypaisa' as const,
                      title: 'EasyPaisa Wallet Account (/paymentMethods/easypaisa)',
                      draft: epDraft,
                      setDraft: setEpDraft,
                      setDirty: setEpDirty,
                    },
                    {
                      key: 'jazzcash' as const,
                      title: 'JazzCash Wallet Account (/paymentMethods/jazzcash)',
                      draft: jcDraft,
                      setDraft: setJcDraft,
                      setDirty: setJcDirty,
                    },
                  ] as const
                ).map((item) => (
                  <div
                    key={item.key}
                    className="rounded-xl border border-slate-800 bg-slate-950/70 p-3.5 space-y-2.5 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-white">{item.title}</span>
                      <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={item.draft.active}
                          onChange={(e) => {
                            item.setDirty(true);
                            item.setDraft((p) => ({ ...p, active: e.target.checked }));
                          }}
                          className="accent-[#A7F432]"
                        />
                        Active
                      </label>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={item.draft.accountTitle}
                        onChange={(e) => {
                          item.setDirty(true);
                          item.setDraft((p) => ({ ...p, accountTitle: e.target.value }));
                        }}
                        placeholder="Account title"
                        className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 text-xs text-white outline-none focus:border-[#A7F432]"
                      />
                      <input
                        type="text"
                        value={item.draft.accountNumber}
                        onChange={(e) => {
                          item.setDirty(true);
                          item.setDraft((p) => ({ ...p, accountNumber: e.target.value }));
                        }}
                        placeholder="Mobile / account number"
                        className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 font-mono text-xs text-white outline-none focus:border-[#A7F432]"
                      />
                    </div>
                    <input
                      type="text"
                      value={item.draft.instructions}
                      onChange={(e) => {
                        item.setDirty(true);
                        item.setDraft((p) => ({ ...p, instructions: e.target.value }));
                      }}
                      placeholder="Optional transfer instructions"
                      className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 text-xs text-white outline-none focus:border-[#A7F432]"
                    />
                    <div className="flex justify-end">
                      <button
                        type="button"
                        disabled={savingWalletKey === item.key}
                        onClick={() => handleSaveMobileWallet(item.key)}
                        className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-[#A7F432] px-3 text-[11px] font-extrabold text-slate-950 hover:bg-[#95E31F] disabled:opacity-60 cursor-pointer"
                      >
                        {savingWalletKey === item.key ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <Save className="h-3 w-3" />
                        )}
                        Save {item.key === 'easypaisa' ? 'EasyPaisa' : 'JazzCash'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="pt-2 border-t border-slate-800 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="font-display text-sm font-bold text-white">
                    Ride Types (/rideTypes: {cloudRideTypes.length})
                  </h4>
                  <span className="text-[10px] text-slate-400">
                    Vehicle / Image sync only · Rates unchanged
                  </span>
                </div>
                <div className="space-y-2">
                  {cloudRideTypes.map((rt) => {
                    const docId = rt.rawId || rt.id;
                    const catKey = normalizeRideCategoryKey(docId, rt.nameEn || rt.name);
                    const display = getCategoryVehicleDisplay({
                      categoryKey: catKey || docId,
                      vehicleId: rt.id,
                      label: rt.nameEn || rt.name,
                      imageKey: rt.imageKey,
                      approvedVehicleId: rt.approvedVehicleId,
                      vehicleMake: rt.vehicleMake,
                      vehicleModel: rt.vehicleModel,
                      vehicleImage: rt.vehicleImage,
                    });
                    const isEditing = editingRideTypeDocId === docId;
                    const candidateVehicles = isEditing
                      ? searchApprovedVehicles(rideTypeVehicleQuery).slice(0, 18)
                      : [];
                    return (
                      <div
                        key={docId}
                        className="rounded-xl border border-slate-800 bg-slate-950 p-2.5 space-y-2.5 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <VehicleImage
                              categoryKey={catKey || docId}
                              vehicleId={rt.id}
                              label={rt.nameEn || rt.name}
                              imageKey={rt.imageKey}
                              approvedVehicleId={rt.approvedVehicleId}
                              vehicleMake={rt.vehicleMake}
                              vehicleModel={rt.vehicleModel}
                              vehicleImage={rt.vehicleImage}
                              className="h-9 w-13 shrink-0 rounded-lg border border-slate-700 bg-[#161920]"
                            />
                            <div className="min-w-0">
                              <div className="font-semibold text-white truncate">
                                {rt.nameEn || rt.name}
                              </div>
                              <div className="text-[10px] text-slate-400 truncate">
                                {display.vehicleName}
                                {display.origin ? ` · ${display.origin}` : ''}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingRideTypeDocId(isEditing ? null : docId);
                                setRideTypeVehicleQuery('');
                              }}
                              className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-[10px] font-bold text-[#A7F432] hover:border-[#A7F432] cursor-pointer"
                            >
                              {isEditing ? 'Close' : 'Change Vehicle / Image'}
                            </button>
                            <button
                              type="button"
                              onClick={() => toggleRideTypeActive(docId, !rt.active).catch(() => {})}
                              className={`rounded-lg px-2 py-1 text-[10px] font-extrabold cursor-pointer ${
                                rt.active
                                  ? 'bg-emerald-500/20 text-[#A7F432] border border-emerald-500/30'
                                  : 'bg-slate-800 text-slate-400'
                              }`}
                            >
                              {rt.active ? 'ON' : 'OFF'}
                            </button>
                          </div>
                        </div>

                        {isEditing && (
                          <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-2.5 space-y-2">
                            <div className="flex items-center gap-2">
                              <div className="relative flex-1">
                                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3 w-3 -translate-y-1/2 text-slate-400" />
                                <input
                                  type="text"
                                  value={rideTypeVehicleQuery}
                                  onChange={(e) => setRideTypeVehicleQuery(e.target.value)}
                                  placeholder="Search approved Pakistani / JDM vehicle..."
                                  className="w-full rounded-lg border border-slate-700 bg-slate-950 py-1.5 pl-7 pr-2 text-[11px] text-white outline-none focus:border-[#A7F432]"
                                />
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  saveRideTypeVehicleSelection(docId, {
                                    imageKey: catKey || docId,
                                    approvedVehicleId: '',
                                    vehicleMake: '',
                                    vehicleModel: '',
                                    vehicleImage: '',
                                  })
                                    .then(() => {
                                      setEditingRideTypeDocId(null);
                                      onNotify(`${rt.nameEn || rt.name} reset to default Pakistani vehicle`);
                                    })
                                    .catch(() => {});
                                }}
                                className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-[10px] font-semibold text-slate-300 hover:border-slate-500 cursor-pointer whitespace-nowrap"
                              >
                                Reset Default
                              </button>
                            </div>

                            <div className="max-h-44 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                              {(candidateVehicles.length > 0
                                ? candidateVehicles
                                : APPROVED_PAKISTAN_VEHICLES.slice(0, 12)
                              ).map((v) => {
                                const isCurrent = rt.approvedVehicleId === v.id;
                                return (
                                  <button
                                    key={v.id}
                                    type="button"
                                    onClick={() => {
                                      saveRideTypeVehicleSelection(docId, {
                                        imageKey: v.bodyStyle,
                                        approvedVehicleId: v.id,
                                        vehicleMake: v.make,
                                        vehicleModel: v.model,
                                        vehicleImage: '',
                                      })
                                        .then(() => {
                                          setEditingRideTypeDocId(null);
                                          onNotify(
                                            `${rt.nameEn || rt.name} vehicle updated to ${formatApprovedVehicleName(v)} (rates unchanged)`
                                          );
                                        })
                                        .catch(() => {});
                                    }}
                                    className={`flex items-center gap-2 rounded-lg border px-2 py-1.5 text-left transition cursor-pointer ${
                                      isCurrent
                                        ? 'border-[#A7F432] bg-[#A7F432]/10'
                                        : 'border-slate-800 bg-slate-950 hover:border-slate-600'
                                    }`}
                                  >
                                    <VehicleImage
                                      approvedVehicleId={v.id}
                                      vehicleMake={v.make}
                                      vehicleModel={v.model}
                                      vehicleId={v.storageVehicleId}
                                      categoryKey={v.approvedCategoryKey}
                                      className="h-7 w-10 shrink-0 rounded bg-[#161920]"
                                    />
                                    <div className="min-w-0 flex-1">
                                      <div className="truncate text-[11px] font-bold text-white">
                                        {formatApprovedVehicleName(v)}
                                      </div>
                                      <div className="truncate text-[9px] text-slate-400">
                                        {v.origin} · {BODY_STYLE_LABELS[v.bodyStyle]}
                                      </div>
                                    </div>
                                    {isCurrent && <Check className="h-3.5 w-3.5 shrink-0 text-[#A7F432]" />}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* DRIVER TOP-UP BANK DETAILS (SINGLE SOURCE OF TRUTH: paymentMethods/pm-1798533870854) */}
            <div className="lg:col-span-2 rounded-3xl border border-slate-800 bg-slate-900/80 p-6 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="flex items-center gap-2 font-display text-base font-extrabold text-white">
                    <Landmark className="h-4 w-4 text-[#A7F432]" />
                    Wallet Top-Up Meezan Bank Details (/paymentMethods/{bankConfig?.docId || 'pm-1798533870854'})
                  </h3>
                  <p className="mt-1 text-xs text-slate-400">
                    Single source of truth synced directly with Driver &amp; Customer wallet top-ups. Edits preserve existing metadata (fee, ownerId, timestamps) and sync only a non-sensitive label projection to public pages.
                  </p>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/40 bg-emerald-500/10 px-3 py-1 text-[11px] font-bold text-emerald-300">
                  <Lock className="h-3 w-3" />
                  Drivers, Customers &amp; Admin only
                </span>
              </div>

              {bankStatusError && (
                <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200">
                  Could not load bank config: {bankStatusError}
                </div>
              )}

              {!bankConfig && !bankStatusError && (
                <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-200">
                  No active Meezan bank document loaded from paymentMethods yet — bank-transfer top-up stays disabled until loaded or saved below.
                </div>
              )}

              {bankConfig && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-950/70 px-4 py-3 text-xs">
                  <div className="space-y-0.5">
                    <div className="font-bold text-white">
                      Saved ({bankConfig.docId || 'pm-1798533870854'}): {bankConfig.bankName} · {bankConfig.accountTitle}
                    </div>
                    <div className="font-mono text-slate-300">
                      IBAN: {showSavedIban ? bankConfig.iban : maskIbanAdmin(bankConfig.iban)}
                      {bankConfig.accountNumber
                        ? ` · Acct: ${showSavedIban ? bankConfig.accountNumber : maskIbanAdmin(bankConfig.accountNumber)}`
                        : ''}
                      {bankConfig.branchCode ? ` · Branch: ${bankConfig.branchCode}` : ''}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowSavedIban((v) => !v)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-[11px] font-bold text-slate-200 hover:border-[#A7F432] cursor-pointer"
                  >
                    {showSavedIban ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                    {showSavedIban ? 'Hide Details' : 'Show Details'}
                  </button>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                <label className="space-y-1">
                  <span className="text-[11px] font-bold text-slate-300">Bank Name</span>
                  <input
                    type="text"
                    value={bankDraft.bankName}
                    onChange={(e) => {
                      setBankFormDirty(true);
                      setBankDraft((p) => ({ ...p, bankName: e.target.value }));
                    }}
                    placeholder="Meezan Bank Limited"
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-xs text-white outline-none focus:border-[#A7F432]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] font-bold text-slate-300">Display Name</span>
                  <input
                    type="text"
                    value={bankDraft.nameEn}
                    onChange={(e) => {
                      setBankFormDirty(true);
                      setBankDraft((p) => ({ ...p, nameEn: e.target.value }));
                    }}
                    placeholder="Meezan Bank"
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-xs text-white outline-none focus:border-[#A7F432]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] font-bold text-slate-300">Account Title</span>
                  <input
                    type="text"
                    value={bankDraft.accountTitle}
                    onChange={(e) => {
                      setBankFormDirty(true);
                      setBankDraft((p) => ({ ...p, accountTitle: e.target.value }));
                    }}
                    placeholder="Enter exact account title"
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-xs text-white outline-none focus:border-[#A7F432]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] font-bold text-slate-300">IBAN</span>
                  <input
                    type={showSavedIban ? 'text' : 'password'}
                    autoComplete="off"
                    value={bankDraft.iban}
                    onChange={(e) => {
                      setBankFormDirty(true);
                      setBankDraft((p) => ({ ...p, iban: e.target.value }));
                    }}
                    placeholder="Enter company IBAN"
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 font-mono text-xs text-white outline-none focus:border-[#A7F432]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] font-bold text-slate-300">Account Number (optional)</span>
                  <input
                    type={showSavedIban ? 'text' : 'password'}
                    autoComplete="off"
                    value={bankDraft.accountNumber}
                    onChange={(e) => {
                      setBankFormDirty(true);
                      setBankDraft((p) => ({ ...p, accountNumber: e.target.value }));
                    }}
                    placeholder="Optional account number"
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 font-mono text-xs text-white outline-none focus:border-[#A7F432]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] font-bold text-slate-300">Branch Code (optional)</span>
                  <input
                    type="text"
                    value={bankDraft.branchCode}
                    onChange={(e) => {
                      setBankFormDirty(true);
                      setBankDraft((p) => ({ ...p, branchCode: e.target.value }));
                    }}
                    placeholder="Optional branch code"
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-xs text-white outline-none focus:border-[#A7F432]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] font-bold text-slate-300">Min Amount (PKR)</span>
                  <input
                    type="number"
                    min={0}
                    value={bankDraft.minAmount}
                    onChange={(e) => {
                      setBankFormDirty(true);
                      setBankDraft((p) => ({ ...p, minAmount: e.target.value }));
                    }}
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 font-mono text-xs text-white outline-none focus:border-[#A7F432]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] font-bold text-slate-300">Max Amount (PKR)</span>
                  <input
                    type="number"
                    min={0}
                    value={bankDraft.maxAmount}
                    onChange={(e) => {
                      setBankFormDirty(true);
                      setBankDraft((p) => ({ ...p, maxAmount: e.target.value }));
                    }}
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 font-mono text-xs text-white outline-none focus:border-[#A7F432]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] font-bold text-slate-300">Driver Instructions (optional)</span>
                  <input
                    type="text"
                    value={bankDraft.instructions}
                    onChange={(e) => {
                      setBankFormDirty(true);
                      setBankDraft((p) => ({ ...p, instructions: e.target.value }));
                    }}
                    placeholder="e.g. Include registered mobile in remarks"
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-xs text-white outline-none focus:border-[#A7F432]"
                  />
                </label>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={bankDraft.active}
                    onChange={(e) => {
                      setBankFormDirty(true);
                      setBankDraft((p) => ({ ...p, active: e.target.checked }));
                    }}
                    className="h-4 w-4 rounded accent-[#A7F432]"
                  />
                  Enable Meezan Bank Transfer option for verified wallet users
                </label>
                <button
                  type="button"
                  onClick={handleSaveBankConfig}
                  disabled={savingBank}
                  className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-[#A7F432] px-5 py-2 text-xs font-extrabold text-slate-950 hover:bg-[#95E31F] disabled:opacity-60 cursor-pointer"
                >
                  {savingBank ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                  {savingBank ? 'Saving...' : 'Save Bank Details'}
                </button>
              </div>
            </div>

            {/* DRIVER TOP-UP REQUESTS & RECEIPT VERIFICATION */}
            <div className="lg:col-span-2 rounded-3xl border border-slate-800 bg-slate-900/80 p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="flex items-center gap-2 font-display text-base font-extrabold text-white">
                    <Wallet className="h-4 w-4 text-[#A7F432]" />
                    Top-Up Requests &amp; Receipt Verification ({pendingTopUpCount} pending)
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-400">
                    Driver &amp; Customer wallet balances only increase when you click Approve &amp; Credit (exact-once transaction). Reject never changes balance.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { id: 'pending_verification', label: `Pending (${pendingTopUpCount})` },
                      { id: 'approved', label: 'Approved' },
                      { id: 'rejected', label: 'Rejected' },
                      { id: 'all', label: `All (${topUpRequests.length})` },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setTopUpFilter(f.id)}
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition cursor-pointer ${
                        topUpFilter === f.id
                          ? 'bg-[#A7F432] text-slate-950'
                          : 'border border-slate-700 bg-slate-950 text-slate-300 hover:border-slate-500'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              {filteredTopUpRequests.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-700 bg-slate-950/50 px-4 py-8 text-center text-xs text-slate-400">
                  No {topUpFilter === 'all' ? '' : topUpFilter.replace('_', ' ')} driver top-up requests found.
                </div>
              ) : (
                <div className="space-y-3">
                  {filteredTopUpRequests.map((tx) => {
                    const isPending = tx.status === 'pending_verification';
                    const isApproved = tx.status === 'approved';
                    const isBusy = processingTopUpId === tx.id;
                    const isCustomerReq = tx.title.toLowerCase().includes('customer wallet');
                    const ownerLabel = isCustomerReq
                      ? customerNameByUid.get(tx.ownerId) || tx.ownerId.slice(0, 10)
                      : driverNameByUid.get(tx.ownerId) ||
                        customerNameByUid.get(tx.ownerId) ||
                        tx.ownerId.slice(0, 10);
                    return (
                      <div
                        key={tx.id}
                        className="rounded-2xl border border-slate-800 bg-slate-950/80 p-4 space-y-3"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono text-base font-extrabold text-white">
                                {formatINR(tx.amount)}
                              </span>
                              <span
                                className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                                  isCustomerReq
                                    ? 'bg-sky-500/15 text-sky-300 border border-sky-500/40'
                                    : 'bg-lime-500/15 text-[#A7F432] border border-[#A7F432]/40'
                                }`}
                              >
                                {isCustomerReq ? 'Customer Wallet' : 'Driver Wallet'}
                              </span>
                              <span
                                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                                  isPending
                                    ? 'bg-amber-500/15 text-amber-300 border border-amber-500/40'
                                    : isApproved
                                    ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/40'
                                    : 'bg-rose-500/15 text-rose-300 border border-rose-500/40'
                                }`}
                              >
                                {isPending && <Clock3 className="h-3 w-3" />}
                                {isApproved && <CheckCircle2 className="h-3 w-3" />}
                                {isPending ? 'Pending verification' : isApproved ? 'Approved' : 'Rejected'}
                              </span>
                            </div>
                            <div className="text-xs font-semibold text-slate-200">
                              {isCustomerReq ? 'Customer' : 'Driver'}: {ownerLabel}{' '}
                              <span className="font-mono text-[10px] text-slate-500">({tx.ownerId})</span>
                            </div>
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-400">
                              <span>
                                Method:{' '}
                                <strong className="text-slate-200">
                                  {tx.paymentMethod === 'bank'
                                    ? `Meezan Bank${tx.bankName && !tx.bankName.toLowerCase().includes('meezan') ? ` · ${tx.bankName}` : ''}`
                                    : tx.paymentMethod === 'jazzcash'
                                    ? 'JazzCash'
                                    : tx.paymentMethod === 'easypaisa'
                                    ? 'EasyPaisa'
                                    : tx.paymentMethod || 'Unknown'}
                                </strong>
                              </span>
                              <span>Date: {tx.date}</span>
                              {tx.transferRef && (
                                <span className="font-mono text-slate-300">Ref: {tx.transferRef}</span>
                              )}
                              {tx.transferDate && <span>Transfer Date: {tx.transferDate}</span>}
                              {tx.accountRef && (
                                <span className="font-mono">
                                  Acct: {tx.paymentMethod === 'bank' ? maskIbanAdmin(tx.accountRef) : tx.accountRef}
                                </span>
                              )}
                            </div>
                            {tx.reviewNote && (
                              <div className="text-[11px] text-rose-300">
                                Note: {tx.reviewNote}
                              </div>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            {tx.receiptId && (
                              <button
                                type="button"
                                onClick={() => handleViewTopUpReceipt(tx)}
                                disabled={loadingReceiptTxId === tx.id}
                                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-bold text-slate-100 hover:border-[#A7F432] disabled:opacity-60 cursor-pointer"
                              >
                                {loadingReceiptTxId === tx.id ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <Eye className="h-3.5 w-3.5" />
                                )}
                                View Receipt
                              </button>
                            )}
                          </div>
                        </div>

                        {isPending && (
                          <div className="flex flex-wrap items-center gap-2 border-t border-slate-800/80 pt-3">
                            <input
                              type="text"
                              value={rejectNoteDrafts[tx.id] ?? ''}
                              onChange={(e) =>
                                setRejectNoteDrafts((prev) => ({
                                  ...prev,
                                  [tx.id]: e.target.value,
                                }))
                              }
                              placeholder="Optional note (shown if rejecting)"
                              className="min-w-[200px] flex-1 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white outline-none focus:border-[#A7F432]"
                            />
                            <button
                              type="button"
                              onClick={() => handleApproveTopUp(tx)}
                              disabled={isBusy}
                              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-1.5 text-xs font-extrabold text-slate-950 hover:bg-emerald-400 disabled:opacity-60 cursor-pointer"
                            >
                              {isBusy ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <CheckCircle2 className="h-3.5 w-3.5" />
                              )}
                              Approve &amp; Credit
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRejectTopUp(tx)}
                              disabled={isBusy}
                              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-rose-500/50 bg-rose-500/15 px-4 py-1.5 text-xs font-bold text-rose-200 hover:bg-rose-500/25 disabled:opacity-60 cursor-pointer"
                            >
                              <X className="h-3.5 w-3.5" />
                              Reject
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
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
                {draft.fareRates.map((rate, idx) => {
                  const matchedRideType = cloudRideTypes.find(
                    (rt) =>
                      rt.id === rate.vehicleId ||
                      normalizeRideCategoryKey(rt.rawId || rt.id, rt.nameEn || rt.name) ===
                        normalizeRideCategoryKey(rate.vehicleId, rate.name)
                  );
                  return (
                  <div
                    key={rate.vehicleId}
                    className="rounded-2xl border border-slate-800 bg-slate-950 p-4 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2 font-bold text-sm text-white">
                      <span className="flex items-center gap-2 min-w-0">
                        <VehicleImage
                          categoryKey={matchedRideType?.rawId || rate.vehicleId}
                          vehicleId={rate.vehicleId}
                          label={rate.name}
                          imageKey={matchedRideType?.imageKey}
                          approvedVehicleId={matchedRideType?.approvedVehicleId}
                          vehicleMake={matchedRideType?.vehicleMake}
                          vehicleModel={matchedRideType?.vehicleModel}
                          vehicleImage={matchedRideType?.vehicleImage}
                          className="h-9 w-12 shrink-0 rounded-lg border border-slate-700 bg-[#161920]"
                        />
                        <span className="truncate">{rate.name}</span>
                      </span>
                      <span className="font-mono text-xs text-[#A7F432] shrink-0">Rs. {rate.minFare} min</span>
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
                  );
                })}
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
                        <td className="p-3.5 text-slate-400 font-mono uppercase">
                          <span className="inline-flex items-center gap-2">
                            <VehicleImage
                              vehicleId={r.vehicleId}
                              label={r.vehicleModel}
                              className="h-7 w-10 shrink-0 rounded-md border border-slate-700 bg-[#161920]"
                            />
                            <span>{r.vehicleId}</span>
                          </span>
                        </td>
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

        {/* TAB 6B: IN-APP SUPPORT INBOX */}
        {tab === 'support' && (
          <div className="rounded-3xl border border-slate-800 bg-slate-900/80 p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <h3 className="font-display text-lg font-extrabold text-white">
                  In-App Customer &amp; Driver Support Inbox
                </h3>
                <p className="text-xs text-slate-400">
                  Tamam in-app support tickets aur conversation threads jo customers ya drivers ne bheje hain.
                </p>
              </div>
              <span className="text-xs font-mono text-slate-400">
                {cloudSupportTickets.length} Tickets
              </span>
            </div>

            {cloudSupportTickets.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-800 bg-slate-950 p-8 text-center text-xs text-slate-400">
                Abhi tak koi in-app support message submit nahi hua.
              </div>
            ) : (
              <div className="space-y-4">
                {cloudSupportTickets.map((ticket) => {
                  const replyText = supportReplyDrafts[ticket.id] ?? '';
                  const busy = sendingSupportId === ticket.id;
                  return (
                    <div
                      key={ticket.id}
                      className="rounded-2xl border border-slate-800 bg-slate-950/80 p-4 space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-mono font-bold text-[#A7F432]">
                            {ticket.ticketRef}
                          </span>
                          <span className="font-bold text-white">{ticket.userName}</span>
                          <span className="rounded bg-slate-800 px-2 py-0.5 text-[10px] font-bold uppercase text-slate-300">
                            {ticket.userRole}
                          </span>
                          <span className="rounded bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold uppercase text-emerald-300">
                            {ticket.topic}
                          </span>
                        </div>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={async () => {
                            setSendingSupportId(ticket.id);
                            try {
                              await adminReplySupportTicket(
                                ticket,
                                '',
                                ticket.status === 'resolved' ? 'open' : 'resolved'
                              );
                              onNotify(
                                ticket.status === 'resolved'
                                  ? `Ticket ${ticket.ticketRef} reopened`
                                  : `Ticket ${ticket.ticketRef} marked resolved`
                              );
                            } catch (err) {
                              onNotify(
                                err instanceof Error ? err.message : 'Failed to update ticket'
                              );
                            } finally {
                              setSendingSupportId(null);
                            }
                          }}
                          className={`rounded-lg px-2.5 py-1 text-[10px] font-extrabold uppercase cursor-pointer ${
                            ticket.status === 'resolved'
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : 'bg-amber-500/20 text-amber-300'
                          }`}
                        >
                          {ticket.status === 'resolved' ? 'Resolved (Reopen)' : 'Open · Mark Resolved'}
                        </button>
                      </div>

                      <div className="max-h-44 overflow-y-auto space-y-1.5 rounded-xl border border-slate-800/80 bg-slate-900/70 p-3 text-xs">
                        {ticket.messages.slice(-6).map((m) => (
                          <div
                            key={m.id}
                            className={`rounded-lg px-2.5 py-1.5 ${
                              m.sender === 'user'
                                ? 'bg-slate-800 text-white'
                                : m.sender === 'admin'
                                ? 'bg-emerald-950/70 border border-emerald-700/50 text-emerald-200'
                                : 'bg-slate-950 text-slate-300'
                            }`}
                          >
                            <span className="mr-1.5 text-[10px] font-bold uppercase text-slate-400">
                              [{m.sender}]
                            </span>
                            <span className="whitespace-pre-line">{m.text}</span>
                          </div>
                        ))}
                      </div>

                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={replyText}
                          onChange={(e) =>
                            setSupportReplyDrafts((prev) => ({
                              ...prev,
                              [ticket.id]: e.target.value,
                            }))
                          }
                          placeholder="Write an in-app Admin reply..."
                          maxLength={500}
                          className="flex-1 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white outline-none focus:border-[#A7F432]"
                        />
                        <button
                          type="button"
                          disabled={busy || !replyText.trim()}
                          onClick={async () => {
                            if (!replyText.trim()) return;
                            setSendingSupportId(ticket.id);
                            try {
                              await adminReplySupportTicket(ticket, replyText.trim(), 'open');
                              setSupportReplyDrafts((prev) => ({ ...prev, [ticket.id]: '' }));
                              onNotify(`Reply sent to ${ticket.ticketRef}`);
                            } catch (err) {
                              onNotify(
                                err instanceof Error ? err.message : 'Failed to send reply'
                              );
                            } finally {
                              setSendingSupportId(null);
                            }
                          }}
                          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-[#A7F432] px-3.5 text-xs font-extrabold text-slate-950 hover:bg-[#95E31F] disabled:opacity-45 cursor-pointer"
                        >
                          <Send className="h-3.5 w-3.5" />
                          Reply
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB: SAFETY & AUDIT LOG */}
        {tab === 'safety' && (
          <div className="rounded-3xl border border-slate-800 bg-slate-900/80 p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <h3 className="font-display text-lg font-extrabold text-white">
                  Safety Incidents &amp; Activity Audit Log
                </h3>
                <p className="text-xs text-slate-400">
                  SOS emergency alerts, ride incident reports, and manager action audit trails across Arifwala PK.
                </p>
              </div>
              <span className="rounded bg-emerald-500/20 px-2.5 py-1 text-xs font-bold text-emerald-300">
                Secure &amp; Monitored
              </span>
            </div>

            <div className="space-y-3">
              <div className="rounded-2xl border border-slate-800 bg-slate-950 p-4 space-y-2">
                <div className="flex items-center justify-between text-xs font-bold text-white">
                  <span className="flex items-center gap-2 text-emerald-400">
                    <ShieldCheck className="h-4 w-4" />
                    Rescue 1122 &amp; Police 15 Integration Status
                  </span>
                  <span className="font-mono text-[11px] text-slate-400">24/7 Active</span>
                </div>
                <p className="text-xs text-slate-400 leading-relaxed">
                  All active rides have direct in-app emergency triggers linked to public rescue numbers (1122 and 15) and live SMS coordinate broadcasting. Zero unresolved high-severity incidents reported.
                </p>
              </div>

              <div className="rounded-2xl border border-slate-800 bg-slate-950 p-4 space-y-2">
                <div className="flex items-center justify-between text-xs font-bold text-white">
                  <span>Manager Session Audit Trail</span>
                  <span className="font-mono text-[11px] text-[#A7F432]">{firebaseUser?.email || 'Admin'}</span>
                </div>
                <div className="text-xs text-slate-400 space-y-1 font-mono">
                  <div>• Authenticated via Google OAuth &amp; Firestore RBAC</div>
                  <div>• Last cloud sync: {cloudSyncedAt ? new Date(cloudSyncedAt).toLocaleTimeString() : 'Just now'}</div>
                  <div>• Commission auto-cut rule: Active ({draft.commissionPct}%)</div>
                </div>
              </div>
            </div>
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
