import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  AdminFareRate,
  AdminFareRuleType,
  AdminSettings,
  BankTopUpConfig,
  CampaignItem,
  CityId,
  CompanyLedgerEntry,
  CompletedRide,
  CustomerProfile,
  DriverDocumentKey,
  DriverOffer,
  DriverRegistrationData,
  DriverRequestItem,
  FareRuleItem,
  PaymentMethod,
  PaymentMethodItem,
  PlatformSettings,
  RideTypeItem,
  StoredFareComponents,
  VehicleId,
  WalletTransaction,
} from '../types/ride';
import {
  getDefaultCategoryKeyForVehicleId,
  getFallbackRideCategory,
  getStorageVehicleIdForKey,
  normalizeRideCategoryKey,
} from '../utils/adminFareEngine';
import {
  ALLOWED_ADMIN_EMAILS,
  OperationType,
  auth,
  db,
  handleFirestoreError,
  reportFirestoreListenerError,
} from './firebase';
import { compressDataUrlToMaxBytes } from '../utils/imageCompress';
import { normalizeCnic } from '../utils/customerPolicy';

export type IdentityDocType =
  | 'cnicFront'
  | 'cnicBack'
  | 'livePhoto'
  | 'licenseFront'
  | 'licenseBack'
  | 'vehiclePhotoFront'
  | 'vehiclePhotoSide'
  | 'vehicleDocument';

export const DRIVER_IDENTITY_DOC_TYPES: IdentityDocType[] = [
  'cnicFront',
  'cnicBack',
  'livePhoto',
  'licenseFront',
  'licenseBack',
  'vehiclePhotoFront',
  'vehiclePhotoSide',
  'vehicleDocument',
];

export const IDENTITY_DOCUMENTS_COLLECTION = 'identityDocuments';

export interface IdentityDocumentRecord {
  docId: string;
  ownerId: string;
  role: 'driver' | 'customer';
  docType: IdentityDocType;
  contentType: string;
  sizeBytes: number;
  dataUrl: string;
  updatedAtMs: number;
}

export interface CloudDriverRecord {
  id: string;
  ownerId: string;
  fullName: string;
  phone: string;
  email?: string;
  city: string;
  vehicleType: DriverRegistrationData['vehicleType'];
  vehicleModel: string;
  approvedVehicleId?: string;
  vehicleMake?: string;
  vehicleOrigin?: 'Pakistan-assembled' | 'JDM';
  plateNumber: string;
  cnicNumber: string;
  licenseNumber: string;
  docsCount: number;
  hasPhoto?: boolean;
  hasCnicFront?: boolean;
  hasCnicBack?: boolean;
  hasLicenseFront?: boolean;
  hasLicenseBack?: boolean;
  hasVehiclePhotoFront?: boolean;
  hasVehiclePhotoSide?: boolean;
  hasVehicleDocument?: boolean;
  cnicFrontDocId?: string;
  cnicBackDocId?: string;
  livePhotoDocId?: string;
  registrationStatus: DriverRegistrationData['registrationStatus'] | 'suspended';
  rejectionReason?: string;
  isOnline: boolean;
  preferredPayment: 'easypaisa' | 'jazzcash' | 'cash' | 'bank';
  intercityCities: string[];
  walletBalance: number;
  rating: number;
  tripsCount: number;
  lat?: number;
  lng?: number;
  docs?: Partial<Record<DriverDocumentKey, string>>;
  updatedAtMs: number;
}

export interface CloudCustomerRecord {
  id: string;
  ownerId: string;
  fullName: string;
  phone: string;
  email: string;
  cnicNumber: string;
  hasPhoto: boolean;
  hasCnicFront: boolean;
  hasCnicBack: boolean;
  cnicFrontDocId?: string;
  cnicBackDocId?: string;
  livePhotoDocId?: string;
  photoDataUrl?: string;
  cnicFrontDataUrl?: string;
  cnicBackDataUrl?: string;
  status: CustomerProfile['status'];
  rejectionReason?: string;
  updatedAtMs: number;
}

export interface CloudUserRecord {
  id: string;
  uid: string;
  ownerId: string;
  fullName: string;
  phone: string;
  email: string;
  city: string;
  role: 'passenger' | 'driver';
  status: 'active' | 'unregistered' | 'pending_approval' | 'otp_sent' | 'verified' | 'rejected' | 'suspended';
  walletBalance: number;
  rating: number;
  tripsCount: number;
  updatedAtMs: number;
}

export interface CloudRideRecord extends CompletedRide {
  ownerId: string;
  passengerId?: string;
  riderName: string;
  driverId?: string;
  tripPhase?: string;
  pickupAwayKm?: number;
  recommendedFare?: number;
}

function clampStr(val: string | undefined, maxLen: number): string {
  return (val ?? '').trim().slice(0, maxLen);
}

function toMs(ts: unknown): number {
  if (ts instanceof Timestamp) return ts.toMillis();
  return Date.now();
}

function formatDateLabel(ms: number): string {
  return new Date(ms).toLocaleDateString('en-PK', {
    day: 'numeric',
    month: 'short',
  });
}

function parseAdminSettingsDoc(d: Record<string, unknown>): AdminSettings {
  const rawRates = Array.isArray(d.fareRates) ? (d.fareRates as AdminFareRate[]) : [];
  return {
    commissionPct: Number(d.commissionPct ?? 10),
    praTaxPct: Number(d.praTaxPct ?? 5),
    whtTaxPct: Number(d.whtTaxPct ?? 2),
    fedTaxPct: Number(d.fedTaxPct ?? 0),
    autoDeductCommission: d.autoDeductCommission !== false,
    payoutCutoff: String(d.payoutCutoff ?? '08:00 PM PKT'),
    taxFilingDay: Number(d.taxFilingDay ?? 15),
    adminPhone: String(d.adminPhone ?? '+92 300 1234567'),
    adminEmail: String(d.adminEmail ?? 'admin@arifwalaride.pk'),
    webhookEndpoint: String(d.webhookEndpoint ?? ''),
    fareRates: rawRates,
  };
}

export async function checkIsAdminUser(
  uid: string,
  email?: string | null,
  emailVerified?: boolean
): Promise<boolean> {
  if (!uid || !emailVerified) return false;
  if (email && ALLOWED_ADMIN_EMAILS.some((adm) => adm.toLowerCase() === email.toLowerCase())) {
    return true;
  }
  const path = `admins/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'admins', uid));
    return snap.exists();
  } catch {
    return false;
  }
}

export async function fetchCloudAdminSettings(): Promise<AdminSettings | null> {
  try {
    const globalSnap = await getDoc(doc(db, 'settings', 'global'));
    if (globalSnap.exists()) {
      return parseAdminSettingsDoc(globalSnap.data());
    }
    const snap = await getDoc(doc(db, 'appConfig', 'adminSettings'));
    if (!snap.exists()) return null;
    return parseAdminSettingsDoc(snap.data());
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, 'settings/global');
  }
}

const warnedListenerKeys = new Set<string>();
function warnListenerOnce(error: unknown, op: OperationType, path: string): void {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code ?? '')
      : '';
  const key = `${op}:${path}:${code}`;
  if (warnedListenerKeys.has(key)) return;
  warnedListenerKeys.add(key);
  reportFirestoreListenerError(error, op, path);
}

function pickFiniteNumber(
  d: Record<string, unknown>,
  keys: string[]
): number | undefined {
  for (const key of keys) {
    const val = d[key];
    if (typeof val === 'number' && Number.isFinite(val)) return val;
    if (typeof val === 'string' && val.trim() !== '') {
      const parsed = Number(val);
      if (Number.isFinite(parsed)) return parsed;
    }
  }
  return undefined;
}

function parsePlatformSettingsDoc(d: Record<string, unknown>): PlatformSettings {
  const commissionPercent = pickFiniteNumber(d, ['commissionPercent', 'commissionPct']);
  const taxPercent = pickFiniteNumber(d, ['taxPercent', 'taxPct']);
  const cancellationFee = pickFiniteNumber(d, ['cancellationFee']);
  const dispatchRadiusKm = pickFiniteNumber(d, ['dispatchRadiusKm']);
  return {
    currency: String(d.currency ?? 'PKR'),
    commissionPercent: commissionPercent !== undefined ? commissionPercent : 18,
    taxPercent: taxPercent !== undefined ? taxPercent : 5,
    surgeEnabled: d.surgeEnabled !== false,
    cancellationFee: cancellationFee !== undefined ? cancellationFee : 200,
    dispatchRadiusKm: dispatchRadiusKm !== undefined ? dispatchRadiusKm : 3,
    defaultCity: d.defaultCity ? String(d.defaultCity) : 'Arifwala',
    appNameEn: d.appNameEn ? String(d.appNameEn) : 'Arifwala pk',
    appNameUr: d.appNameUr ? String(d.appNameUr) : undefined,
    updatedAtMs: toMs(d.updatedAt),
  };
}

/**
 * Live listener for Admin's single source of truth platform settings (settings/platform).
 * Never writes fallback data to Firestore. Deduplicates error logs.
 */
export function subscribePlatformSettings(
  onData: (settings: PlatformSettings) => void,
  onError?: (error: unknown) => void
): () => void {
  const path = 'settings/platform';
  return onSnapshot(
    doc(db, 'settings', 'platform'),
    (snap) => {
      if (snap.exists()) {
        onData(parsePlatformSettingsDoc(snap.data()));
      }
    },
    (error) => {
      warnListenerOnce(error, OperationType.GET, path);
      onError?.(error);
    }
  );
}

export function subscribeSettings(onData: (settings: AdminSettings) => void): () => void {
  const unsubGlobal = onSnapshot(
    doc(db, 'settings', 'global'),
    (snap) => {
      if (snap.exists()) {
        onData(parseAdminSettingsDoc(snap.data()));
      }
    },
    (error) => warnListenerOnce(error, OperationType.GET, 'settings/global')
  );
  const unsubLegacy = onSnapshot(
    doc(db, 'appConfig', 'adminSettings'),
    (snap) => {
      if (snap.exists()) {
        onData(parseAdminSettingsDoc(snap.data()));
      }
    },
    (error) => warnListenerOnce(error, OperationType.GET, 'appConfig/adminSettings')
  );
  return () => {
    unsubGlobal();
    unsubLegacy();
  };
}

export async function saveCloudAdminSettings(settings: AdminSettings): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Sign in with Admin Google account first');
  const safeRates = (settings.fareRates.length > 0
    ? settings.fareRates
    : [
        { vehicleId: 'moto' as VehicleId, name: 'Bike', baseFare: 80, perKmRate: 25, minFare: 120 },
      ]
  ).slice(0, 12);

  const payload = {
    commissionPct: Math.min(50, Math.max(0, Number(settings.commissionPct) || 0)),
    praTaxPct: Math.min(30, Math.max(0, Number(settings.praTaxPct) || 0)),
    whtTaxPct: Math.min(20, Math.max(0, Number(settings.whtTaxPct) || 0)),
    fedTaxPct: Math.min(20, Math.max(0, Number(settings.fedTaxPct) || 0)),
    autoDeductCommission: settings.autoDeductCommission !== false,
    payoutCutoff: clampStr(settings.payoutCutoff, 60) || '08:00 PM PKT',
    taxFilingDay: Math.min(28, Math.max(1, Math.round(Number(settings.taxFilingDay) || 15))),
    adminPhone: clampStr(settings.adminPhone, 40),
    adminEmail: clampStr(settings.adminEmail, 120),
    webhookEndpoint: clampStr(settings.webhookEndpoint, 240),
    fareRates: safeRates,
    updatedBy: uid,
    updatedAt: serverTimestamp(),
  };

  try {
    await Promise.all([
      setDoc(doc(db, 'appConfig', 'adminSettings'), payload),
      setDoc(doc(db, 'settings', 'global'), payload),
    ]);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'settings/global');
  }
}

// ---- Shared Users Collection (/users/{uid}) ----
export async function syncUserToCloud(input: {
  fullName?: string;
  phone?: string;
  email?: string;
  city?: string;
  role: 'passenger' | 'driver';
  status?: CloudUserRecord['status'];
  walletBalance?: number;
  rating?: number;
  tripsCount?: number;
}): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const path = `users/${uid}`;
  try {
    const ref = doc(db, 'users', uid);
    const existingSnap = await getDoc(ref);
    const existingData = existingSnap.exists() ? existingSnap.data() : null;

    const cleanName =
      clampStr(input.fullName, 100) ||
      clampStr(existingData?.fullName as string | undefined, 100) ||
      clampStr(auth.currentUser?.displayName ?? undefined, 100) ||
      'Arifwala User';

    const cleanPhone =
      clampStr(input.phone, 32) || clampStr(existingData?.phone as string | undefined, 32);
    const cleanEmail =
      clampStr(input.email, 120) ||
      clampStr(auth.currentUser?.email ?? undefined, 120) ||
      clampStr(existingData?.email as string | undefined, 120);
    const cleanCity =
      clampStr(input.city, 60) ||
      clampStr(existingData?.city as string | undefined, 60) ||
      'Arifwala';

    const walletBalance = Math.min(
      10000000,
      Math.max(0, Number(input.walletBalance ?? existingData?.walletBalance ?? 0) || 0)
    );
    const rating = Math.min(5, Math.max(0, Number(input.rating ?? existingData?.rating ?? 5) || 5));
    const tripsCount = Math.min(
      100000,
      Math.max(0, Math.round(Number(input.tripsCount ?? existingData?.tripsCount ?? 0) || 0))
    );

    if (existingSnap.exists() && existingData) {
      await updateDoc(ref, {
        fullName: cleanName,
        phone: cleanPhone,
        email: cleanEmail,
        city: cleanCity,
        walletBalance,
        rating,
        tripsCount,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        uid,
        ownerId: uid,
        fullName: cleanName,
        phone: cleanPhone,
        email: cleanEmail,
        city: cleanCity,
        role: input.role,
        status: input.status && ['active', 'unregistered', 'pending_approval'].includes(input.status)
          ? input.status
          : 'active',
        walletBalance,
        rating,
        tripsCount,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeMyUserRecord(
  uid: string,
  onData: (user: CloudUserRecord | null) => void
): () => void {
  const path = `users/${uid}`;
  return onSnapshot(
    doc(db, 'users', uid),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      const d = snap.data();
      onData({
        id: snap.id,
        uid: String(d.uid ?? snap.id),
        ownerId: String(d.ownerId ?? snap.id),
        fullName: String(d.fullName ?? 'User'),
        phone: String(d.phone ?? ''),
        email: String(d.email ?? ''),
        city: String(d.city ?? 'Arifwala'),
        role: d.role === 'driver' ? 'driver' : 'passenger',
        status: d.status ?? 'active',
        walletBalance: Number(d.walletBalance ?? 0),
        rating: Number(d.rating ?? 5),
        tripsCount: Number(d.tripsCount ?? 0),
        updatedAtMs: toMs(d.updatedAt),
      });
    },
    (error) => reportFirestoreListenerError(error, OperationType.GET, path)
  );
}

export function subscribeUsersAdmin(onData: (users: CloudUserRecord[]) => void): () => void {
  const path = 'users';
  return onSnapshot(
    query(collection(db, path), limit(100)),
    (snap) => {
      const items = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          uid: String(data.uid ?? d.id),
          ownerId: String(data.ownerId ?? d.id),
          fullName: String(data.fullName ?? 'User'),
          phone: String(data.phone ?? ''),
          email: String(data.email ?? ''),
          city: String(data.city ?? 'Arifwala'),
          role: (data.role === 'driver' ? 'driver' : 'passenger') as 'passenger' | 'driver',
          status: (data.status ?? 'active') as CloudUserRecord['status'],
          walletBalance: Number(data.walletBalance ?? 0),
          rating: Number(data.rating ?? 5),
          tripsCount: Number(data.tripsCount ?? 0),
          updatedAtMs: toMs(data.updatedAt),
        };
      });
      onData(items.sort((a, b) => b.updatedAtMs - a.updatedAtMs));
    },
    (error) => reportFirestoreListenerError(error, OperationType.LIST, path)
  );
}

// ---- Restricted Identity Documents (/identityDocuments/{uid}_{docType}) ----
export function buildIdentityDocId(uid: string, docType: IdentityDocType): string {
  return `${uid}_${docType}`;
}

export async function uploadIdentityDocument(params: {
  role: 'driver' | 'customer';
  docType: IdentityDocType;
  dataUrl: string;
}): Promise<{ docId: string; sizeBytes: number; contentType: string; dataUrl: string }> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Please sign in with Gmail before uploading identity photos.');
  const docId = buildIdentityDocId(uid, params.docType);
  const path = `${IDENTITY_DOCUMENTS_COLLECTION}/${docId}`;
  try {
    const compressed = await compressDataUrlToMaxBytes(params.dataUrl, 650 * 1024, 1280);
    const ref = doc(db, IDENTITY_DOCUMENTS_COLLECTION, docId);
    let exists = false;
    try {
      const existingSnap = await getDoc(ref);
      exists = existingSnap.exists();
    } catch {
      exists = false;
    }

    if (exists) {
      await updateDoc(ref, {
        role: params.role,
        docType: params.docType,
        contentType: compressed.contentType,
        sizeBytes: compressed.sizeBytes,
        dataBase64: compressed.dataBase64,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ownerId: uid,
        role: params.role,
        docType: params.docType,
        contentType: compressed.contentType,
        sizeBytes: compressed.sizeBytes,
        dataBase64: compressed.dataBase64,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    return {
      docId,
      sizeBytes: compressed.sizeBytes,
      contentType: compressed.contentType,
      dataUrl: compressed.dataUrl,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchIdentityDocument(docId: string): Promise<IdentityDocumentRecord | null> {
  if (!docId || !auth.currentUser) return null;
  const path = `${IDENTITY_DOCUMENTS_COLLECTION}/${docId}`;
  try {
    const snap = await getDoc(doc(db, IDENTITY_DOCUMENTS_COLLECTION, docId));
    if (!snap.exists()) return null;
    const d = snap.data();
    const contentType = String(d.contentType ?? 'image/jpeg');
    const dataBase64 = String(d.dataBase64 ?? '');
    if (!dataBase64) return null;
    return {
      docId: snap.id,
      ownerId: String(d.ownerId ?? ''),
      role: (d.role === 'driver' ? 'driver' : 'customer'),
      docType: (d.docType as IdentityDocType) ?? 'livePhoto',
      contentType,
      sizeBytes: Number(d.sizeBytes ?? 0),
      dataUrl: `data:${contentType};base64,${dataBase64}`,
      updatedAtMs: toMs(d.updatedAt),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function fetchDriverAllIdentityDocuments(
  uid: string
): Promise<Partial<Record<IdentityDocType, IdentityDocumentRecord>>> {
  if (!uid || !auth.currentUser) return {};
  const entries = await Promise.all(
    DRIVER_IDENTITY_DOC_TYPES.map(async (t) => {
      try {
        const rec = await fetchIdentityDocument(buildIdentityDocId(uid, t));
        return [t, rec] as const;
      } catch {
        return [t, null] as const;
      }
    })
  );
  const result: Partial<Record<IdentityDocType, IdentityDocumentRecord>> = {};
  for (const [t, rec] of entries) {
    if (rec) result[t] = rec;
  }
  return result;
}

export async function fetchMyIdentityDocuments(): Promise<
  Partial<Record<IdentityDocType, IdentityDocumentRecord>>
> {
  const uid = auth.currentUser?.uid;
  if (!uid) return {};
  return fetchDriverAllIdentityDocuments(uid);
}

// ---- Shared Drivers & DriverProfiles Sync ----
export async function syncDriverProfileToCloud(
  profile: DriverRegistrationData,
  extra?: { isOnline?: boolean; walletBalance?: number; lat?: number; lng?: number; tripsCount?: number }
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const docs = profile.documents;
  const hasCnicFront = Boolean(profile.hasCnicFront || profile.cnicFrontDocId || docs.cnicFront);
  const hasCnicBack = Boolean(profile.hasCnicBack || profile.cnicBackDocId || docs.cnicBack);
  const hasPhoto = Boolean(profile.hasPhoto || profile.livePhotoDocId || docs.liveSelfie);
  const hasLicenseFront = Boolean(profile.hasLicenseFront || docs.licenseFront);
  const hasLicenseBack = Boolean(profile.hasLicenseBack || docs.licenseBack);
  const hasVehiclePhotoFront = Boolean(profile.hasVehiclePhotoFront || docs.vehiclePhotoFront);
  const hasVehiclePhotoSide = Boolean(profile.hasVehiclePhotoSide || docs.vehiclePhotoSide);
  const hasVehicleDocument = Boolean(profile.hasVehicleDocument || docs.vehicleDocument);

  const computedDocsCount = [
    Boolean(hasCnicFront && hasCnicBack),
    Boolean(hasLicenseFront && hasLicenseBack),
    Boolean(hasVehiclePhotoFront && hasVehiclePhotoSide),
    Boolean(hasVehicleDocument),
    Boolean(hasPhoto),
  ].filter(Boolean).length;
  const docsCount = Math.max(
    computedDocsCount,
    typeof profile.docsCount === 'number' && Number.isFinite(profile.docsCount)
      ? Math.min(5, Math.max(0, profile.docsCount))
      : 0
  );

  const pathProfile = `driverProfiles/${uid}`;
  try {
    const existingProfileSnap = await getDoc(doc(db, 'driverProfiles', uid));
    const existingDriverSnap = await getDoc(doc(db, 'drivers', uid));

    const existingStatus =
      (existingDriverSnap.exists() ? existingDriverSnap.data().registrationStatus : undefined) ||
      (existingProfileSnap.exists() ? existingProfileSnap.data().registrationStatus : undefined);

    const isAlreadyVerified = existingStatus === 'verified';
    const isCurrentlyRejected = existingStatus === 'rejected';

    const safeStatus: DriverRegistrationData['registrationStatus'] = isAlreadyVerified
      ? 'verified'
      : profile.registrationStatus === 'submitted'
      ? 'submitted'
      : profile.registrationStatus === 'rejected' || isCurrentlyRejected
      ? 'rejected'
      : 'draft';

    const commonProfile: Record<string, unknown> = {
      fullName: clampStr(profile.fullName, 100) || 'Driver',
      phone: clampStr(profile.phone, 32),
      email: clampStr(profile.email || auth.currentUser?.email || '', 120),
      city: clampStr(profile.city, 60) || 'Arifwala',
      vehicleType: profile.vehicleType,
      vehicleModel: clampStr(profile.vehicleModel, 80),
      plateNumber: clampStr(profile.plateNumber, 32),
      cnicNumber: clampStr(normalizeCnic(profile.cnicNumber || ''), 32),
      licenseNumber: clampStr(profile.licenseNumber, 40),
      docsCount,
      hasPhoto,
      hasCnicFront,
      hasCnicBack,
      hasLicenseFront,
      hasLicenseBack,
      hasVehiclePhotoFront,
      hasVehiclePhotoSide,
      hasVehicleDocument,
      registrationStatus: safeStatus,
      preferredPayment: profile.paymentAccounts?.preferredMethod ?? 'cash',
      intercityCities: (profile.intercityCities ?? ['Arifwala', 'Pakpattan', 'Sahiwal']).slice(0, 5),
      updatedAt: serverTimestamp(),
    };
    if (safeStatus === 'submitted' || safeStatus === 'verified') {
      commonProfile.rejectionReason = '';
    }
    if (profile.cnicFrontDocId) {
      commonProfile.cnicFrontDocId = clampStr(profile.cnicFrontDocId, 160);
    }
    if (profile.cnicBackDocId) {
      commonProfile.cnicBackDocId = clampStr(profile.cnicBackDocId, 160);
    }
    if (profile.livePhotoDocId) {
      commonProfile.livePhotoDocId = clampStr(profile.livePhotoDocId, 160);
    }
    if (profile.approvedVehicleId !== undefined) {
      commonProfile.approvedVehicleId = clampStr(profile.approvedVehicleId, 64);
    }
    if (profile.vehicleMake !== undefined) {
      commonProfile.vehicleMake = clampStr(profile.vehicleMake, 60);
    }
    if (profile.vehicleOrigin === 'Pakistan-assembled' || profile.vehicleOrigin === 'JDM') {
      commonProfile.vehicleOrigin = profile.vehicleOrigin;
    }

    if (existingProfileSnap.exists()) {
      await updateDoc(doc(db, 'driverProfiles', uid), commonProfile);
    } else {
      await setDoc(doc(db, 'driverProfiles', uid), {
        ownerId: uid,
        ...commonProfile,
        createdAt: serverTimestamp(),
      });
    }

    const driverExtra: Record<string, unknown> = {
      ...commonProfile,
      isOnline:
        safeStatus === 'verified'
          ? (extra?.isOnline ?? (existingDriverSnap.exists() ? Boolean(existingDriverSnap.data().isOnline) : false))
          : false,
      walletBalance: Math.min(
        10000000,
        Math.max(-500000, Number(extra?.walletBalance ?? existingDriverSnap.data()?.walletBalance ?? 0) || 0)
      ),
    };
    if (extra?.lat != null && Number.isFinite(extra.lat)) driverExtra.lat = extra.lat;
    if (extra?.lng != null && Number.isFinite(extra.lng)) driverExtra.lng = extra.lng;

    if (existingDriverSnap.exists()) {
      await updateDoc(doc(db, 'drivers', uid), driverExtra);
    } else {
      await setDoc(doc(db, 'drivers', uid), {
        uid,
        ownerId: uid,
        ...driverExtra,
        rating: 5,
        tripsCount: Math.max(0, Math.round(extra?.tripsCount ?? 0)),
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, pathProfile);
  }
}

function mapRawDriverDoc(id: string, data: Record<string, unknown>, fromDriverCol: boolean): CloudDriverRecord {
  const hasPhoto = Boolean(data.hasPhoto || data.livePhotoDocId);
  const hasCnicFront = Boolean(data.hasCnicFront || data.cnicFrontDocId);
  const hasCnicBack = Boolean(data.hasCnicBack || data.cnicBackDocId);
  const hasLicenseFront = Boolean(data.hasLicenseFront);
  const hasLicenseBack = Boolean(data.hasLicenseBack);
  const hasVehiclePhotoFront = Boolean(data.hasVehiclePhotoFront);
  const hasVehiclePhotoSide = Boolean(data.hasVehiclePhotoSide);
  const hasVehicleDocument = Boolean(data.hasVehicleDocument);
  const computedDocsCount = [
    hasCnicFront && hasCnicBack,
    hasLicenseFront && hasLicenseBack,
    hasVehiclePhotoFront && hasVehiclePhotoSide,
    hasVehicleDocument,
    hasPhoto,
  ].filter(Boolean).length;
  const docsCount = Math.max(computedDocsCount, Number(data.docsCount ?? 0));

  return {
    id,
    ownerId: String(data.ownerId ?? id),
    fullName: String(data.fullName ?? 'Driver'),
    phone: String(data.phone ?? ''),
    email: typeof data.email === 'string' && data.email ? data.email : undefined,
    city: String(data.city ?? 'Arifwala'),
    vehicleType: (data.vehicleType as DriverRegistrationData['vehicleType']) ?? 'mini',
    vehicleModel: String(data.vehicleModel ?? ''),
    approvedVehicleId:
      typeof data.approvedVehicleId === 'string' && data.approvedVehicleId
        ? data.approvedVehicleId
        : undefined,
    vehicleMake:
      typeof data.vehicleMake === 'string' && data.vehicleMake
        ? data.vehicleMake
        : undefined,
    vehicleOrigin:
      data.vehicleOrigin === 'Pakistan-assembled' || data.vehicleOrigin === 'JDM'
        ? data.vehicleOrigin
        : undefined,
    plateNumber: String(data.plateNumber ?? ''),
    cnicNumber: String(data.cnicNumber ?? ''),
    licenseNumber: String(data.licenseNumber ?? ''),
    docsCount,
    hasPhoto,
    hasCnicFront,
    hasCnicBack,
    hasLicenseFront,
    hasLicenseBack,
    hasVehiclePhotoFront,
    hasVehiclePhotoSide,
    hasVehicleDocument,
    cnicFrontDocId: typeof data.cnicFrontDocId === 'string' && data.cnicFrontDocId ? data.cnicFrontDocId : undefined,
    cnicBackDocId: typeof data.cnicBackDocId === 'string' && data.cnicBackDocId ? data.cnicBackDocId : undefined,
    livePhotoDocId: typeof data.livePhotoDocId === 'string' && data.livePhotoDocId ? data.livePhotoDocId : undefined,
    registrationStatus: (data.registrationStatus as CloudDriverRecord['registrationStatus']) ?? 'draft',
    rejectionReason: typeof data.rejectionReason === 'string' && data.rejectionReason ? data.rejectionReason : undefined,
    isOnline: fromDriverCol ? Boolean(data.isOnline) : false,
    preferredPayment: (data.preferredPayment as CloudDriverRecord['preferredPayment']) ?? 'cash',
    intercityCities: Array.isArray(data.intercityCities) ? (data.intercityCities as string[]) : [],
    walletBalance: fromDriverCol ? Number(data.walletBalance ?? 0) : 0,
    rating: fromDriverCol ? Number(data.rating ?? 5) : 5,
    tripsCount: fromDriverCol ? Number(data.tripsCount ?? 0) : 0,
    lat: typeof data.lat === 'number' ? data.lat : undefined,
    lng: typeof data.lng === 'number' ? data.lng : undefined,
    docs: !fromDriverCol ? ((data.documents as Partial<Record<DriverDocumentKey, string>>) || undefined) : undefined,
    updatedAtMs: toMs(data.updatedAt),
  };
}

export function subscribeDriversAdmin(onData: (drivers: CloudDriverRecord[]) => void): () => void {
  let fromDrivers: CloudDriverRecord[] = [];
  let fromProfiles: CloudDriverRecord[] = [];

  const emit = () => {
    const map = new Map<string, CloudDriverRecord>();
    fromProfiles.forEach((d) => map.set(d.id, d));
    fromDrivers.forEach((d) => {
      const prev = map.get(d.id);
      if (!prev) {
        map.set(d.id, d);
        return;
      }
      map.set(d.id, {
        ...prev,
        ...d,
        hasPhoto: Boolean(d.hasPhoto || prev.hasPhoto),
        hasCnicFront: Boolean(d.hasCnicFront || prev.hasCnicFront),
        hasCnicBack: Boolean(d.hasCnicBack || prev.hasCnicBack),
        hasLicenseFront: Boolean(d.hasLicenseFront || prev.hasLicenseFront),
        hasLicenseBack: Boolean(d.hasLicenseBack || prev.hasLicenseBack),
        hasVehiclePhotoFront: Boolean(d.hasVehiclePhotoFront || prev.hasVehiclePhotoFront),
        hasVehiclePhotoSide: Boolean(d.hasVehiclePhotoSide || prev.hasVehiclePhotoSide),
        hasVehicleDocument: Boolean(d.hasVehicleDocument || prev.hasVehicleDocument),
        docsCount: Math.max(d.docsCount, prev.docsCount),
      });
    });
    onData(Array.from(map.values()).sort((a, b) => b.updatedAtMs - a.updatedAtMs));
  };

  const unsubDrivers = onSnapshot(
    query(collection(db, 'drivers'), limit(100)),
    (snap) => {
      fromDrivers = snap.docs.map((d) => mapRawDriverDoc(d.id, d.data() as Record<string, unknown>, true));
      emit();
    },
    (error) => reportFirestoreListenerError(error, OperationType.LIST, 'drivers')
  );

  const unsubProfiles = onSnapshot(
    query(collection(db, 'driverProfiles'), limit(100)),
    (snap) => {
      fromProfiles = snap.docs.map((d) => mapRawDriverDoc(d.id, d.data() as Record<string, unknown>, false));
      emit();
    },
    (error) => reportFirestoreListenerError(error, OperationType.LIST, 'driverProfiles')
  );

  return () => {
    unsubDrivers();
    unsubProfiles();
  };
}

export async function syncCustomerProfileToCloud(profile: CustomerProfile): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid || profile.status === 'unregistered') return;
  const path = `customerProfiles/${uid}`;
  try {
    const existingSnap = await getDoc(doc(db, 'customerProfiles', uid));
    const hasPhoto = Boolean(profile.hasPhoto || profile.photoDataUrl || profile.livePhotoDocId);
    const hasCnicFront = Boolean(profile.hasCnicFront || profile.cnicFrontDataUrl || profile.cnicFrontDocId);
    const hasCnicBack = Boolean(profile.hasCnicBack || profile.cnicBackDataUrl || profile.cnicBackDocId);
    const baseData: Record<string, unknown> = {
      fullName: clampStr(profile.fullName, 100) || 'Customer',
      phone: clampStr(profile.phone, 32),
      email: clampStr(profile.email || auth.currentUser?.email || '', 120),
      cnicNumber: clampStr(normalizeCnic(profile.cnicNumber || ''), 32),
      hasPhoto,
      hasCnicFront,
      hasCnicBack,
      status: 'pending_approval' as const,
      rejectionReason: '',
      updatedAt: serverTimestamp(),
    };
    if (profile.cnicFrontDocId) {
      baseData.cnicFrontDocId = clampStr(profile.cnicFrontDocId, 160);
    }
    if (profile.cnicBackDocId) {
      baseData.cnicBackDocId = clampStr(profile.cnicBackDocId, 160);
    }
    if (profile.livePhotoDocId) {
      baseData.livePhotoDocId = clampStr(profile.livePhotoDocId, 160);
    }

    if (existingSnap.exists()) {
      if (existingSnap.data().status === 'verified') return;
      await updateDoc(doc(db, 'customerProfiles', uid), baseData);
    } else {
      await setDoc(doc(db, 'customerProfiles', uid), {
        ownerId: uid,
        ...baseData,
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

/**
 * Submits customer CNIC verification metadata + restricted image references
 * to the separate admin-only `/adminVerification/{uid}` collection.
 *
 * Security: Firestore rules enforce `allow get, list: if isAdmin()`.
 * Drivers, other customers, and public screens cannot read this record.
 * Raw base64 images are intentionally NOT written to Firestore (use Firebase
 * Storage once configured via `uploadCustomerCnicImageStub`).
 */
export async function syncAdminVerificationSubmission(payload: {
  cnicNumber: string;
  hasLivePhoto: boolean;
  hasCnicFront: boolean;
  hasCnicBack: boolean;
  cnicFrontImage?: string | null;
  cnicBackImage?: string | null;
}): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const path = `adminVerification/${uid}`;
  try {
    const data: Record<string, unknown> = {
      ownerId: uid,
      cnicNumber: clampStr(payload.cnicNumber, 32),
      hasLivePhoto: Boolean(payload.hasLivePhoto),
      hasCnicFront: Boolean(payload.hasCnicFront),
      hasCnicBack: Boolean(payload.hasCnicBack),
      status: 'pending_review',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (payload.cnicFrontImage) {
      data.cnicFrontImage = clampStr(payload.cnicFrontImage, 500);
    }
    if (payload.cnicBackImage) {
      data.cnicBackImage = clampStr(payload.cnicBackImage, 500);
    }
    await setDoc(doc(db, 'adminVerification', uid), data);
  } catch (error) {
    // Non-admin resubmission cannot read existing doc; keep signup non-blocking if already submitted
    reportFirestoreListenerError(error, OperationType.WRITE, path);
  }
}

export function subscribeCustomersAdmin(
  onData: (customers: CloudCustomerRecord[]) => void
): () => void {
  const path = 'customerProfiles';
  return onSnapshot(
    query(collection(db, path), limit(100)),
    (snap) => {
      const items = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          ownerId: String(data.ownerId ?? d.id),
          fullName: String(data.fullName ?? 'Customer'),
          phone: String(data.phone ?? ''),
          email: String(data.email ?? ''),
          cnicNumber: String(data.cnicNumber ?? ''),
          hasPhoto: Boolean(data.hasPhoto || data.livePhotoDocId),
          hasCnicFront: Boolean(data.hasCnicFront || data.cnicFrontDocId),
          hasCnicBack: Boolean(data.hasCnicBack || data.cnicBackDocId),
          cnicFrontDocId: typeof data.cnicFrontDocId === 'string' && data.cnicFrontDocId ? data.cnicFrontDocId : undefined,
          cnicBackDocId: typeof data.cnicBackDocId === 'string' && data.cnicBackDocId ? data.cnicBackDocId : undefined,
          livePhotoDocId: typeof data.livePhotoDocId === 'string' && data.livePhotoDocId ? data.livePhotoDocId : undefined,
          status: (data.status ?? 'pending_approval') as CustomerProfile['status'],
          rejectionReason: typeof data.rejectionReason === 'string' && data.rejectionReason ? data.rejectionReason : undefined,
          updatedAtMs: toMs(data.updatedAt),
        };
      });
      onData(items.sort((a, b) => b.updatedAtMs - a.updatedAtMs));
    },
    (error) => reportFirestoreListenerError(error, OperationType.LIST, path)
  );
}

export async function fetchMyCustomerProfile(): Promise<Partial<CustomerProfile> | null> {
  const uid = auth.currentUser?.uid;
  if (!uid) return null;
  const path = `customerProfiles/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'customerProfiles', uid));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      fullName: String(d.fullName ?? ''),
      phone: String(d.phone ?? ''),
      email: String(d.email ?? ''),
      cnicNumber: String(d.cnicNumber ?? ''),
      hasPhoto: Boolean(d.hasPhoto || d.livePhotoDocId),
      hasCnicFront: Boolean(d.hasCnicFront || d.cnicFrontDocId),
      hasCnicBack: Boolean(d.hasCnicBack || d.cnicBackDocId),
      cnicFrontDocId: typeof d.cnicFrontDocId === 'string' && d.cnicFrontDocId ? d.cnicFrontDocId : undefined,
      cnicBackDocId: typeof d.cnicBackDocId === 'string' && d.cnicBackDocId ? d.cnicBackDocId : undefined,
      livePhotoDocId: typeof d.livePhotoDocId === 'string' && d.livePhotoDocId ? d.livePhotoDocId : undefined,
      status: (d.status as CustomerProfile['status']) ?? 'unregistered',
      rejectionReason: typeof d.rejectionReason === 'string' && d.rejectionReason ? d.rejectionReason : undefined,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

function mergeDriverProfileSnapshots(
  profileData: Record<string, unknown> | null,
  driverData: Record<string, unknown> | null
): (Partial<DriverRegistrationData> & { isOnline?: boolean; walletBalance?: number }) | null {
  if (!profileData && !driverData) return null;
  const p = profileData ?? {};
  const dr = driverData ?? {};
  const pickStr = (key: string): string => {
    const dv = typeof dr[key] === 'string' ? (dr[key] as string) : '';
    const pv = typeof p[key] === 'string' ? (p[key] as string) : '';
    return dv || pv;
  };
  const hasPhoto = Boolean(dr.hasPhoto || p.hasPhoto || dr.livePhotoDocId || p.livePhotoDocId);
  const hasCnicFront = Boolean(dr.hasCnicFront || p.hasCnicFront || dr.cnicFrontDocId || p.cnicFrontDocId);
  const hasCnicBack = Boolean(dr.hasCnicBack || p.hasCnicBack || dr.cnicBackDocId || p.cnicBackDocId);
  const hasLicenseFront = Boolean(dr.hasLicenseFront || p.hasLicenseFront);
  const hasLicenseBack = Boolean(dr.hasLicenseBack || p.hasLicenseBack);
  const hasVehiclePhotoFront = Boolean(dr.hasVehiclePhotoFront || p.hasVehiclePhotoFront);
  const hasVehiclePhotoSide = Boolean(dr.hasVehiclePhotoSide || p.hasVehiclePhotoSide);
  const hasVehicleDocument = Boolean(dr.hasVehicleDocument || p.hasVehicleDocument);
  const computedDocsCount = [
    hasCnicFront && hasCnicBack,
    hasLicenseFront && hasLicenseBack,
    hasVehiclePhotoFront && hasVehiclePhotoSide,
    hasVehicleDocument,
    hasPhoto,
  ].filter(Boolean).length;
  const rawDocsCount = Math.max(Number(dr.docsCount ?? 0), Number(p.docsCount ?? 0), computedDocsCount);

  const regStatus =
    (dr.registrationStatus as DriverRegistrationData['registrationStatus'] | undefined) ||
    (p.registrationStatus as DriverRegistrationData['registrationStatus'] | undefined) ||
    'draft';

  const rejectionReason =
    regStatus === 'rejected'
      ? pickStr('rejectionReason') || undefined
      : undefined;

  const vehicleOriginRaw = pickStr('vehicleOrigin');
  const vehicleOrigin =
    vehicleOriginRaw === 'Pakistan-assembled' || vehicleOriginRaw === 'JDM'
      ? vehicleOriginRaw
      : undefined;

  const latVal = typeof dr.lat === 'number' && Number.isFinite(dr.lat) ? dr.lat : undefined;
  const lngVal = typeof dr.lng === 'number' && Number.isFinite(dr.lng) ? dr.lng : undefined;

  return {
    fullName: pickStr('fullName'),
    phone: pickStr('phone'),
    email: pickStr('email') || undefined,
    city: pickStr('city') || 'Arifwala',
    vehicleType:
      ((dr.vehicleType || p.vehicleType) as DriverRegistrationData['vehicleType']) ?? 'mini',
    vehicleModel: pickStr('vehicleModel'),
    approvedVehicleId: pickStr('approvedVehicleId') || undefined,
    vehicleMake: pickStr('vehicleMake') || undefined,
    vehicleOrigin,
    plateNumber: pickStr('plateNumber'),
    cnicNumber: pickStr('cnicNumber'),
    licenseNumber: pickStr('licenseNumber'),
    docsCount: Math.min(5, Math.max(0, rawDocsCount)),
    hasPhoto,
    hasCnicFront,
    hasCnicBack,
    hasLicenseFront,
    hasLicenseBack,
    hasVehiclePhotoFront,
    hasVehiclePhotoSide,
    hasVehicleDocument,
    cnicFrontDocId: pickStr('cnicFrontDocId') || undefined,
    cnicBackDocId: pickStr('cnicBackDocId') || undefined,
    livePhotoDocId: pickStr('livePhotoDocId') || undefined,
    registrationStatus: regStatus,
    rejectionReason,
    intercityCities: Array.isArray(dr.intercityCities)
      ? (dr.intercityCities as string[])
      : Array.isArray(p.intercityCities)
      ? (p.intercityCities as string[])
      : undefined,
    lat: latVal,
    lng: lngVal,
    isOnline: typeof dr.isOnline === 'boolean' ? dr.isOnline : false,
    walletBalance: typeof dr.walletBalance === 'number' ? dr.walletBalance : undefined,
    updatedAtMs: Math.max(toMs(dr.updatedAt), toMs(p.updatedAt)),
  };
}

export async function fetchMyDriverProfile(): Promise<
  (Partial<DriverRegistrationData> & { isOnline?: boolean; walletBalance?: number }) | null
> {
  const uid = auth.currentUser?.uid;
  if (!uid) return null;
  const path = `driverProfiles/${uid}`;
  try {
    const [profileSnap, driverSnap] = await Promise.all([
      getDoc(doc(db, 'driverProfiles', uid)).catch(() => null),
      getDoc(doc(db, 'drivers', uid)).catch(() => null),
    ]);
    return mergeDriverProfileSnapshots(
      profileSnap?.exists() ? (profileSnap.data() as Record<string, unknown>) : null,
      driverSnap?.exists() ? (driverSnap.data() as Record<string, unknown>) : null
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export function subscribeMyDriverProfile(
  uid: string,
  onData: (
    profile: (Partial<DriverRegistrationData> & { isOnline?: boolean; walletBalance?: number }) | null
  ) => void,
  onError?: (error: unknown) => void
): () => void {
  let profileData: Record<string, unknown> | null = null;
  let driverData: Record<string, unknown> | null = null;
  let gotProfile = false;
  let gotDriver = false;

  const emit = () => {
    if (!gotProfile && !gotDriver) return;
    onData(mergeDriverProfileSnapshots(profileData, driverData));
  };

  const unsubProfile = onSnapshot(
    doc(db, 'driverProfiles', uid),
    (snap) => {
      gotProfile = true;
      profileData = snap.exists() ? (snap.data() as Record<string, unknown>) : null;
      emit();
    },
    (error) => {
      gotProfile = true;
      reportFirestoreListenerError(error, OperationType.GET, `driverProfiles/${uid}`);
      onError?.(error);
    }
  );

  const unsubDriver = onSnapshot(
    doc(db, 'drivers', uid),
    (snap) => {
      gotDriver = true;
      driverData = snap.exists() ? (snap.data() as Record<string, unknown>) : null;
      emit();
    },
    (error) => {
      gotDriver = true;
      reportFirestoreListenerError(error, OperationType.GET, `drivers/${uid}`);
      onError?.(error);
    }
  );

  return () => {
    unsubProfile();
    unsubDriver();
  };
}

// ---- Rides & Bookings Live Sync (/rides & /bookings) ----
export async function createCloudBooking(params: {
  riderName: string;
  pickupName: string;
  dropName: string;
  pickupLat?: number;
  pickupLng?: number;
  dropLat?: number;
  dropLng?: number;
  cityId: CityId;
  vehicleId: VehicleId;
  distanceKm: number;
  offeredFare: number;
  agreedFare?: number;
  paymentMethod: PaymentMethod;
  status?: 'open' | 'bidding' | 'completed' | 'cancelled';
  note?: string;
}): Promise<string> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Sign in first');
  const rideId = `ride_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

  const catKey = getDefaultCategoryKeyForVehicleId(params.vehicleId);
  const fb = getFallbackRideCategory(catKey);
  const minFloor = Math.max(0, fb.minFare || 0);

  const payload: Record<string, unknown> = {
    ownerId: uid,
    passengerId: uid,
    riderName: clampStr(params.riderName, 100) || 'Passenger',
    pickupName: clampStr(params.pickupName, 120) || 'Pickup',
    dropName: clampStr(params.dropName, 120) || 'Drop-off',
    cityId: clampStr(params.cityId, 40) || 'arifwala',
    vehicleId: params.vehicleId,
    distanceKm: Math.min(5000, Math.max(0, Number(params.distanceKm) || 0)),
    offeredFare: Math.min(500000, Math.max(minFloor, Number(params.offeredFare) || 0)),
    agreedFare: Math.min(
      500000,
      Math.max(minFloor, Number(params.agreedFare ?? params.offeredFare) || 0)
    ),
    paymentMethod: params.paymentMethod,
    status: params.status ?? 'bidding',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (typeof params.pickupLat === 'number' && Number.isFinite(params.pickupLat)) {
    payload.pickupLat = params.pickupLat;
  }
  if (typeof params.pickupLng === 'number' && Number.isFinite(params.pickupLng)) {
    payload.pickupLng = params.pickupLng;
  }
  if (typeof params.dropLat === 'number' && Number.isFinite(params.dropLat)) {
    payload.dropLat = params.dropLat;
  }
  if (typeof params.dropLng === 'number' && Number.isFinite(params.dropLng)) {
    payload.dropLng = params.dropLng;
  }
  if (params.note?.trim()) {
    payload.note = clampStr(params.note, 240);
  }

  try {
    await Promise.all([
      setDoc(doc(db, 'rides', rideId), payload),
      setDoc(doc(db, 'bookings', rideId), payload),
    ]);
    return rideId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `rides/${rideId}`);
  }
}

export async function updateCloudBooking(
  rideId: string,
  patch: {
    offeredFare?: number;
    agreedFare?: number;
    driverId?: string;
    driverName?: string;
    status?: string;
    tripPhase?: string;
    rating?: number;
  }
): Promise<void> {
  if (!rideId) return;
  const cleanPatch: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (patch.offeredFare !== undefined) {
    cleanPatch.offeredFare = Math.min(500000, Math.max(0, Number(patch.offeredFare) || 0));
  }
  if (patch.agreedFare !== undefined) {
    cleanPatch.agreedFare = Math.min(500000, Math.max(0, Number(patch.agreedFare) || 0));
  }
  if (patch.driverId !== undefined) {
    cleanPatch.driverId = clampStr(patch.driverId, 128);
  }
  if (patch.driverName !== undefined) {
    cleanPatch.driverName = clampStr(patch.driverName, 100);
  }
  if (patch.status !== undefined) {
    cleanPatch.status = patch.status;
  }
  if (patch.tripPhase !== undefined) {
    cleanPatch.tripPhase = clampStr(patch.tripPhase, 40);
  }
  if (patch.rating !== undefined) {
    cleanPatch.rating = Math.min(5, Math.max(0, Number(patch.rating) || 0));
  }

  try {
    await updateDoc(doc(db, 'rides', rideId), cleanPatch);
    await updateDoc(doc(db, 'bookings', rideId), cleanPatch).catch(() => {});
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `rides/${rideId}`);
  }
}

export function subscribeOpenRidesForDrivers(
  onData: (requests: DriverRequestItem[]) => void
): () => void {
  const path = 'rides';
  const q = query(
    collection(db, path),
    where('status', 'in', ['open', 'bidding']),
    limit(50)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items: DriverRequestItem[] = snap.docs.map((d) => {
        const data = d.data();
        const createdMs = toMs(data.createdAt);
        return {
          id: d.id,
          riderName: String(data.riderName ?? 'Passenger'),
          riderRating: 4.9,
          riderTrips: 12,
          vehicleId: (data.vehicleId ?? 'mini') as VehicleId,
          pickupName: String(data.pickupName ?? 'Pickup'),
          dropName: String(data.dropName ?? 'Drop-off'),
          pickupLat: typeof data.pickupLat === 'number' ? data.pickupLat : undefined,
          pickupLng: typeof data.pickupLng === 'number' ? data.pickupLng : undefined,
          dropLat: typeof data.dropLat === 'number' ? data.dropLat : undefined,
          dropLng: typeof data.dropLng === 'number' ? data.dropLng : undefined,
          distanceKm: Number(data.distanceKm ?? 0),
          pickupAwayKm: 1.2,
          offeredFare: Number(data.offeredFare ?? 0),
          recommendedFare: Number(data.offeredFare ?? 0),
          paymentMethod: (data.paymentMethod ?? 'cash') as PaymentMethod,
          note: data.note ? String(data.note) : undefined,
          status: 'open',
          createdAt: createdMs,
        };
      });
      onData(items.sort((a, b) => b.createdAt - a.createdAt));
    },
    (error) => reportFirestoreListenerError(error, OperationType.LIST, path)
  );
}

export function subscribeMyDriverActiveRides(
  driverUid: string,
  onData: (requests: DriverRequestItem[]) => void
): () => void {
  const path = 'rides';
  const q = query(collection(db, path), where('driverId', '==', driverUid), limit(30));
  return onSnapshot(
    q,
    (snap) => {
      const items: DriverRequestItem[] = snap.docs
        .filter((d) => {
          const st = d.data().status;
          return st === 'accepted' || st === 'en_route' || st === 'arrived' || st === 'in_progress';
        })
        .map((d) => {
          const data = d.data();
          const st = String(data.status ?? 'accepted');
          const tripPhase: DriverRequestItem['tripPhase'] =
            data.tripPhase === 'arrived_pickup' || st === 'arrived'
              ? 'arrived_pickup'
              : data.tripPhase === 'to_drop' || st === 'in_progress'
              ? 'to_drop'
              : 'to_pickup';
          return {
            id: d.id,
            riderName: String(data.riderName ?? 'Passenger'),
            riderRating: 4.9,
            riderTrips: 12,
            vehicleId: (data.vehicleId ?? 'mini') as VehicleId,
            pickupName: String(data.pickupName ?? 'Pickup'),
            dropName: String(data.dropName ?? 'Drop-off'),
            pickupLat: typeof data.pickupLat === 'number' ? data.pickupLat : undefined,
            pickupLng: typeof data.pickupLng === 'number' ? data.pickupLng : undefined,
            dropLat: typeof data.dropLat === 'number' ? data.dropLat : undefined,
            dropLng: typeof data.dropLng === 'number' ? data.dropLng : undefined,
            distanceKm: Number(data.distanceKm ?? 0),
            pickupAwayKm: 1.0,
            offeredFare: Number(data.offeredFare ?? 0),
            recommendedFare: Number(data.offeredFare ?? 0),
            paymentMethod: (data.paymentMethod ?? 'cash') as PaymentMethod,
            note: data.note ? String(data.note) : undefined,
            status: 'accepted',
            tripPhase,
            myBidFare: Number(data.agreedFare ?? data.offeredFare ?? 0),
            createdAt: toMs(data.createdAt),
          };
        });
      onData(items.sort((a, b) => b.createdAt - a.createdAt));
    },
    (error) => reportFirestoreListenerError(error, OperationType.LIST, path)
  );
}

function extractStoredFareComponents(data: Record<string, unknown>): StoredFareComponents | undefined {
  const baseFare = pickFiniteNumber(data, ['baseFare']);
  const distanceCharge = pickFiniteNumber(data, ['distanceCharge']);
  const timeCharge = pickFiniteNumber(data, ['timeCharge']);
  const extrasCharge = pickFiniteNumber(data, ['extrasCharge']);
  const surgeMultiplier = pickFiniteNumber(data, ['surgeMultiplierApplied', 'surgeMultiplier']);
  const surcharge = pickFiniteNumber(data, ['surcharge', 'surgeFlatApplied', 'zoneFlatApplied']);
  const discount = pickFiniteNumber(data, ['promoDiscountApplied', 'promoDiscount', 'discount']);
  const subtotal = pickFiniteNumber(data, ['subtotal']);
  const taxPercent = pickFiniteNumber(data, ['taxPercent', 'taxPct']);
  const tax = pickFiniteNumber(data, ['tax', 'taxAmount']);
  const total = pickFiniteNumber(data, ['totalFare', 'total']);
  const currency = typeof data.currency === 'string' && data.currency.trim() ? data.currency.trim() : undefined;

  const hasAny =
    baseFare !== undefined ||
    distanceCharge !== undefined ||
    timeCharge !== undefined ||
    extrasCharge !== undefined ||
    surgeMultiplier !== undefined ||
    surcharge !== undefined ||
    discount !== undefined ||
    subtotal !== undefined ||
    taxPercent !== undefined ||
    tax !== undefined ||
    total !== undefined;

  if (!hasAny) return undefined;

  return {
    ...(currency !== undefined ? { currency } : {}),
    ...(baseFare !== undefined ? { baseFare } : {}),
    ...(distanceCharge !== undefined ? { distanceCharge } : {}),
    ...(timeCharge !== undefined ? { timeCharge } : {}),
    ...(extrasCharge !== undefined ? { extrasCharge } : {}),
    ...(surgeMultiplier !== undefined ? { surgeMultiplier } : {}),
    ...(surcharge !== undefined ? { surcharge } : {}),
    ...(discount !== undefined ? { discount } : {}),
    ...(subtotal !== undefined ? { subtotal } : {}),
    ...(taxPercent !== undefined ? { taxPercent } : {}),
    ...(tax !== undefined ? { tax } : {}),
    ...(total !== undefined ? { total } : {}),
  };
}

export function subscribeMyPassengerRideHistory(
  ownerUid: string,
  onData: (rides: CompletedRide[]) => void
): () => void {
  const path = 'rides';
  const q = query(collection(db, path), where('ownerId', '==', ownerUid), limit(60));
  return onSnapshot(
    q,
    (snap) => {
      const list: CompletedRide[] = snap.docs
        .filter((d) => {
          const st = d.data().status;
          return st === 'completed' || st === 'cancelled';
        })
        .map((d) => {
          const data = d.data() as Record<string, unknown>;
          const ms = toMs(data.createdAt);
          const storedFare = extractStoredFareComponents(data);
          return {
            id: d.id,
            vehicleId: (data.vehicleId ?? 'mini') as VehicleId,
            cityId: (data.cityId ?? 'arifwala') as CityId,
            pickupName: String(data.pickupName ?? ''),
            dropName: String(data.dropName ?? ''),
            pickupId: 'cloud',
            dropId: 'cloud',
            pickupLat: typeof data.pickupLat === 'number' ? data.pickupLat : undefined,
            pickupLng: typeof data.pickupLng === 'number' ? data.pickupLng : undefined,
            dropLat: typeof data.dropLat === 'number' ? data.dropLat : undefined,
            dropLng: typeof data.dropLng === 'number' ? data.dropLng : undefined,
            distanceKm: Number(data.distanceKm ?? 0),
            agreedFare: Number(data.agreedFare ?? 0),
            offeredFare: Number(data.offeredFare ?? data.agreedFare ?? 0),
            paymentMethod: (data.paymentMethod ?? 'cash') as PaymentMethod,
            driverName: String(data.driverName ?? 'Driver'),
            driverAvatar: '',
            vehicleModel: '',
            completedAt: ms,
            rating: typeof data.rating === 'number' ? data.rating : undefined,
            status: data.status === 'cancelled' ? 'cancelled' : 'completed',
            note: data.note ? String(data.note) : undefined,
            ...(storedFare ? { storedFare } : {}),
          };
        });
      onData(list.sort((a, b) => b.completedAt - a.completedAt));
    },
    (error) => reportFirestoreListenerError(error, OperationType.LIST, path)
  );
}

export function subscribeAllRidesAdmin(
  onData: (rides: Array<CompletedRide & { liveStatus: string }>) => void
): () => void {
  let fromRides: Array<CompletedRide & { liveStatus: string }> = [];
  let fromBookings: Array<CompletedRide & { liveStatus: string }> = [];

  const emit = () => {
    const map = new Map<string, CompletedRide & { liveStatus: string }>();
    fromBookings.forEach((r) => map.set(r.id, r));
    fromRides.forEach((r) => map.set(r.id, r));
    onData(Array.from(map.values()).sort((a, b) => b.completedAt - a.completedAt));
  };

  const mapDoc = (d: { id: string; data: () => Record<string, unknown> }) => {
    const data = d.data();
    const ms = toMs(data.createdAt);
    const liveStatus = String(data.status ?? 'open');
    return {
      id: d.id,
      vehicleId: (data.vehicleId ?? 'mini') as VehicleId,
      cityId: (data.cityId ?? 'arifwala') as CityId,
      pickupName: String(data.pickupName ?? ''),
      dropName: String(data.dropName ?? ''),
      pickupId: 'cloud',
      dropId: 'cloud',
      distanceKm: Number(data.distanceKm ?? 0),
      agreedFare: Number(data.agreedFare ?? data.offeredFare ?? 0),
      offeredFare: Number(data.offeredFare ?? data.agreedFare ?? 0),
      paymentMethod: (data.paymentMethod ?? 'cash') as PaymentMethod,
      driverName: String(data.driverName ?? 'Pending Driver'),
      driverAvatar: '',
      vehicleModel: '',
      completedAt: ms,
      status: (liveStatus === 'cancelled' ? 'cancelled' : 'completed') as CompletedRide['status'],
      liveStatus,
    };
  };

  const unsubRides = onSnapshot(
    query(collection(db, 'rides'), limit(100)),
    (snap) => {
      fromRides = snap.docs.map(mapDoc);
      emit();
    },
    (error) => reportFirestoreListenerError(error, OperationType.LIST, 'rides')
  );

  const unsubBookings = onSnapshot(
    query(collection(db, 'bookings'), limit(100)),
    (snap) => {
      fromBookings = snap.docs.map(mapDoc);
      emit();
    },
    (error) => reportFirestoreListenerError(error, OperationType.LIST, 'bookings')
  );

  return () => {
    unsubRides();
    unsubBookings();
  };
}

// ---- Ride Offers (/rides/{rideId}/offers) ----
export async function submitDriverRideOffer(params: {
  rideId: string;
  driverName: string;
  vehicleModel?: string;
  plateNumber?: string;
  claimedFare: number;
  etaMin: number;
  distanceAwayKm: number;
}): Promise<string> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Sign in required');
  const offerId = `offer_${uid}_${Date.now()}`;
  const path = `rides/${params.rideId}/offers/${offerId}`;
  try {
    await setDoc(doc(db, 'rides', params.rideId, 'offers', offerId), {
      rideId: params.rideId,
      driverId: uid,
      driverName: clampStr(params.driverName, 100) || 'Driver',
      vehicleModel: clampStr(params.vehicleModel, 80) || 'Arifwala Ride',
      plateNumber: clampStr(params.plateNumber, 32) || 'PK-000',
      rating: 4.9,
      trips: 1,
      claimedFare: Math.min(500000, Math.max(10, Number(params.claimedFare) || 120)),
      etaMin: Math.min(180, Math.max(1, Math.round(params.etaMin || 4))),
      distanceAwayKm: Math.min(500, Math.max(0, Number(params.distanceAwayKm) || 1)),
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return offerId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateRideOfferStatus(
  rideId: string,
  offerId: string,
  patch: {
    status?: DriverOffer['status'];
    userCounterFare?: number;
    claimedFare?: number;
  }
): Promise<void> {
  const path = `rides/${rideId}/offers/${offerId}`;
  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (patch.status) payload.status = patch.status;
  if (patch.userCounterFare !== undefined) {
    payload.userCounterFare = Math.min(500000, Math.max(10, Number(patch.userCounterFare) || 10));
  }
  if (patch.claimedFare !== undefined) {
    payload.claimedFare = Math.min(500000, Math.max(10, Number(patch.claimedFare) || 10));
  }
  try {
    await updateDoc(doc(db, 'rides', rideId, 'offers', offerId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribeRideOffers(
  rideId: string,
  onData: (offers: DriverOffer[]) => void
): () => void {
  const path = `rides/${rideId}/offers`;
  return onSnapshot(
    query(collection(db, 'rides', rideId, 'offers'), limit(30)),
    (snap) => {
      const items: DriverOffer[] = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            driver: {
              id: String(data.driverId ?? d.id),
              name: String(data.driverName ?? 'Driver'),
              avatarUrl: '',
              rating: Number(data.rating ?? 4.9),
              trips: Number(data.trips ?? 1),
              vehicleModel: String(data.vehicleModel ?? 'Verified Ride'),
              plateNumber: String(data.plateNumber ?? 'PK'),
              vehicleColor: 'White',
              ac: true,
              verified: true,
              defaultVehicles: ['mini', 'sedan', 'auto', 'moto'] as VehicleId[],
            },
            claimedFare: Number(data.claimedFare ?? 0),
            etaMin: Number(data.etaMin ?? 4),
            distanceAwayKm: Number(data.distanceAwayKm ?? 1),
            status: (data.status ?? 'pending') as DriverOffer['status'],
            userCounterFare:
              typeof data.userCounterFare === 'number' ? data.userCounterFare : undefined,
            timestamp: toMs(data.createdAt),
          };
        })
        .filter((o) => o.status !== 'declined');
      onData(items.sort((a, b) => a.timestamp - b.timestamp));
    },
    (error) => reportFirestoreListenerError(error, OperationType.LIST, path)
  );
}

// ---- Fare Rules, Ride Types, Campaigns, Payment Methods ----
export function subscribeFareRules(
  onData: (rules: FareRuleItem[]) => void,
  onError?: (error: unknown) => void
): () => void {
  const path = 'fareRules';
  return onSnapshot(
    query(collection(db, path), limit(50)),
    (snap) => {
      onData(
        snap.docs.map((d) => {
          const data = d.data();
          const rawRuleType = String(data.ruleType ?? '').trim();
          const ruleType: AdminFareRuleType | undefined =
            rawRuleType === 'peak_surge' ||
            rawRuleType === 'promo_discount' ||
            rawRuleType === 'zone_surcharge'
              ? rawRuleType
              : undefined;
          const baseFare = pickFiniteNumber(data, ['baseFare', 'base_fare']) ?? 0;
          const perKmRate = pickFiniteNumber(data, ['perKmRate', 'perKm', 'per_km_rate']) ?? 0;
          const minFare = pickFiniteNumber(data, ['minFare', 'min_fare']) ?? 0;
          const multiplier = pickFiniteNumber(data, ['multiplier']);
          const flatAdjustment = pickFiniteNumber(data, ['flatAdjustment', 'flat_adjustment']);
          return {
            id: d.id,
            vehicleId: (data.vehicleId ?? 'mini') as VehicleId,
            name: String(data.name ?? data.nameEn ?? data.title ?? d.id),
            baseFare,
            perKmRate,
            minFare,
            active: data.active !== false,
            updatedAtMs: toMs(data.updatedAt),
            ruleType,
            multiplier,
            flatAdjustment,
            activeWindow:
              typeof data.activeWindow === 'string' ? data.activeWindow : undefined,
          };
        })
      );
    },
    (error) => {
      warnListenerOnce(error, OperationType.LIST, path);
      onError?.(error);
    }
  );
}

export async function saveFareRule(rule: Omit<FareRuleItem, 'updatedAtMs'>): Promise<void> {
  const path = `fareRules/${rule.id}`;
  try {
    await setDoc(doc(db, 'fareRules', rule.id), {
      vehicleId: rule.vehicleId,
      name: clampStr(rule.name, 80) || rule.vehicleId,
      baseFare: Math.min(50000, Math.max(0, Number(rule.baseFare) || 0)),
      perKmRate: Math.min(5000, Math.max(0, Number(rule.perKmRate) || 0)),
      minFare: Math.min(50000, Math.max(0, Number(rule.minFare) || 0)),
      active: rule.active !== false,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeRideTypes(
  onData: (types: RideTypeItem[]) => void,
  onError?: (error: unknown) => void
): () => void {
  const path = 'rideTypes';
  return onSnapshot(
    query(collection(db, path), limit(50)),
    (snap) => {
      onData(
        snap.docs.map((d) => {
          const data = d.data();
          const rawId = String(data.id ?? d.id);
          const nameEn = String(data.nameEn ?? data.name ?? d.id).trim();
          const normalizedKey = normalizeRideCategoryKey(rawId, nameEn);
          const mappedVehicleId: VehicleId = normalizedKey
            ? getStorageVehicleIdForKey(normalizedKey)
            : ((rawId as VehicleId) || 'mini');
          const capacity =
            typeof data.capacity === 'number' && Number.isFinite(data.capacity)
              ? data.capacity
              : undefined;
          const descEn = String(data.descriptionEn ?? data.subtitle ?? '').trim();
          const seatsLabel = String(
            data.seats ?? (capacity ? (capacity === 1 ? '1 rider' : `${capacity} seats`) : '4 seats')
          );
          const mappedCategory: RideTypeItem['category'] =
            normalizedKey === 'freight' || normalizedKey === 'courier'
              ? 'freight'
              : normalizedKey === 'intercity'
              ? 'intercity'
              : ((data.category ?? 'city') as RideTypeItem['category']);

          const fb = normalizedKey ? getFallbackRideCategory(normalizedKey) : undefined;
          const baseFare = pickFiniteNumber(data, ['baseFare', 'base_fare']);
          const perKmRate = pickFiniteNumber(data, ['perKmRate', 'perKm', 'per_km_rate']);
          const perMinRate = pickFiniteNumber(data, ['perMinRate', 'perMin', 'per_min_rate']);
          const minFare = pickFiniteNumber(data, ['minFare', 'min_fare']);
          const surgeCap = pickFiniteNumber(data, ['surgeCap', 'surge_cap']);

          return {
            id: mappedVehicleId,
            rawId,
            name: nameEn,
            nameEn,
            nameUr: typeof data.nameUr === 'string' ? data.nameUr : undefined,
            subtitle: descEn,
            descriptionEn: descEn || undefined,
            descriptionUr:
              typeof data.descriptionUr === 'string' ? data.descriptionUr : undefined,
            seats: seatsLabel,
            capacity,
            imageKey: typeof data.imageKey === 'string' ? data.imageKey : undefined,
            approvedVehicleId:
              typeof data.approvedVehicleId === 'string' && data.approvedVehicleId.trim()
                ? data.approvedVehicleId.trim()
                : undefined,
            vehicleMake:
              typeof data.vehicleMake === 'string' && data.vehicleMake.trim()
                ? data.vehicleMake.trim()
                : undefined,
            vehicleModel:
              typeof data.vehicleModel === 'string' && data.vehicleModel.trim()
                ? data.vehicleModel.trim()
                : undefined,
            vehicleImage:
              typeof data.vehicleImage === 'string' && data.vehicleImage.trim()
                ? data.vehicleImage.trim()
                : undefined,
            category: mappedCategory,
            baseFare: baseFare !== undefined ? baseFare : (fb?.baseFare ?? 0),
            perKmRate: perKmRate !== undefined ? perKmRate : (fb?.perKmRate ?? 0),
            perMinRate: perMinRate !== undefined ? perMinRate : (fb?.perMinRate ?? 0),
            minFare: minFare !== undefined ? minFare : (fb?.minFare ?? 0),
            surgeCap:
              surgeCap !== undefined && surgeCap >= 1 ? surgeCap : (fb?.surgeCap ?? 2.0),
            active: data.active !== false,
            updatedAtMs: toMs(data.updatedAt),
          };
        })
      );
    },
    (error) => {
      warnListenerOnce(error, OperationType.LIST, path);
      onError?.(error);
    }
  );
}

/**
 * Updates ONLY a rideType's Admin-selected vehicle / image fields (plus updatedAt),
 * keeping baseFare, perKmRate, perMinRate, minFare, surgeCap and all pricing intact.
 */
export async function saveRideTypeVehicleSelection(
  docId: string,
  selection: {
    imageKey?: string;
    approvedVehicleId?: string;
    vehicleMake?: string;
    vehicleModel?: string;
    vehicleImage?: string;
  }
): Promise<void> {
  const cleanId = clampStr(docId, 64) || 'economy';
  const path = `rideTypes/${cleanId}`;
  try {
    await setDoc(
      doc(db, 'rideTypes', cleanId),
      {
        imageKey: clampStr(selection.imageKey, 64),
        approvedVehicleId: clampStr(selection.approvedVehicleId, 64),
        vehicleMake: clampStr(selection.vehicleMake, 60),
        vehicleModel: clampStr(selection.vehicleModel, 80),
        vehicleImage: clampStr(selection.vehicleImage, 500),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function toggleRideTypeActive(docId: string, active: boolean): Promise<void> {
  const cleanId = clampStr(docId, 64);
  if (!cleanId) return;
  const path = `rideTypes/${cleanId}`;
  try {
    await setDoc(
      doc(db, 'rideTypes', cleanId),
      {
        active: Boolean(active),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveRideType(item: Omit<RideTypeItem, 'updatedAtMs'>): Promise<void> {
  const targetId = item.rawId || item.id;
  const path = `rideTypes/${targetId}`;
  try {
    await setDoc(
      doc(db, 'rideTypes', targetId),
      {
        id: targetId,
        name: clampStr(item.name, 80) || targetId,
        subtitle: clampStr(item.subtitle, 160),
        seats: clampStr(item.seats, 40) || '4 seats',
        category: item.category,
        baseFare: Math.min(50000, Math.max(0, Number(item.baseFare) || 0)),
        perKmRate: Math.min(5000, Math.max(0, Number(item.perKmRate) || 0)),
        minFare: Math.min(50000, Math.max(0, Number(item.minFare) || 0)),
        active: item.active !== false,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeCampaigns(onData: (campaigns: CampaignItem[]) => void): () => void {
  const path = 'campaigns';
  return onSnapshot(
    query(collection(db, path), limit(30)),
    (snap) => {
      const list = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          title: String(data.title ?? ''),
          subtitle: String(data.subtitle ?? ''),
          code: String(data.code ?? ''),
          discountPct: Number(data.discountPct ?? 0),
          active: data.active !== false,
          updatedAtMs: toMs(data.updatedAt),
        };
      });
      onData(list.sort((a, b) => b.updatedAtMs - a.updatedAtMs));
    },
    (error) => reportFirestoreListenerError(error, OperationType.LIST, path)
  );
}

export async function saveCampaign(campaign: Omit<CampaignItem, 'updatedAtMs'>): Promise<void> {
  const path = `campaigns/${campaign.id}`;
  try {
    await setDoc(doc(db, 'campaigns', campaign.id), {
      title: clampStr(campaign.title, 100) || 'Arifwala Promo',
      subtitle: clampStr(campaign.subtitle, 180),
      code: clampStr(campaign.code, 40),
      discountPct: Math.min(100, Math.max(0, Number(campaign.discountPct) || 0)),
      active: campaign.active !== false,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCampaign(campaignId: string): Promise<void> {
  const path = `campaigns/${campaignId}`;
  try {
    await deleteDoc(doc(db, 'campaigns', campaignId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export const PAYMENT_METHODS_COLLECTION = 'paymentMethods';
export const PUBLIC_PAYMENT_METHODS_COLLECTION = 'publicPaymentMethods';
export const MEEZAN_PAYMENT_METHOD_DOC_ID = 'pm-1798533870854';

export const ALLOWED_WALLET_PROVIDER_KEYS = ['easypaisa', 'jazzcash', 'meezan'] as const;
export type AllowedWalletProviderKey = (typeof ALLOWED_WALLET_PROVIDER_KEYS)[number];

export interface WalletProviderAccountDetail {
  docId: string;
  providerKey: 'easypaisa' | 'jazzcash';
  label: string;
  accountTitle: string;
  accountNumber: string;
  instructions?: string;
  minAmount?: number;
  maxAmount?: number;
  active: boolean;
  updatedAtMs: number;
}

export interface WalletProviderDetailsMap {
  easypaisa: WalletProviderAccountDetail | null;
  jazzcash: WalletProviderAccountDetail | null;
}

export function resolveWalletProviderKey(
  id: string,
  data?: Record<string, unknown>
): AllowedWalletProviderKey | null {
  const rawKey =
    typeof data?.providerKey === 'string' ? data.providerKey.trim().toLowerCase() : '';
  if (rawKey === 'easypaisa' || rawKey === 'jazzcash' || rawKey === 'meezan') {
    return rawKey;
  }
  const cleanId = id.trim().toLowerCase();
  if (cleanId === MEEZAN_PAYMENT_METHOD_DOC_ID.toLowerCase() || cleanId === 'bank' || cleanId === 'meezan') {
    return 'meezan';
  }
  if (cleanId === 'easypaisa') return 'easypaisa';
  if (cleanId === 'jazzcash') return 'jazzcash';
  return null;
}

export function isAllowedPublicPaymentDoc(
  id: string,
  data: Record<string, unknown>
): boolean {
  const cleanId = id.trim().toLowerCase();
  if (cleanId === 'cash') return true;
  return resolveWalletProviderKey(id, data) !== null;
}

function getCanonicalWalletLabel(key: AllowedWalletProviderKey, fallback: string): string {
  if (key === 'easypaisa') return 'EasyPaisa';
  if (key === 'jazzcash') return 'JazzCash';
  if (key === 'meezan') return 'Meezan Bank';
  return fallback;
}

function mapPaymentMethodItem(id: string, data: Record<string, unknown>): PaymentMethodItem {
  const providerKey = resolveWalletProviderKey(id, data);
  const isBankDoc =
    providerKey === 'meezan' ||
    id === MEEZAN_PAYMENT_METHOD_DOC_ID ||
    data.category === 'bank' ||
    typeof data.iban === 'string';
  const rawLabel = String(data.label ?? data.nameEn ?? data.bankName ?? id);
  const label =
    providerKey === 'meezan'
      ? String(data.nameEn ?? data.label ?? 'Meezan Bank')
      : providerKey
      ? getCanonicalWalletLabel(providerKey, rawLabel)
      : id === 'cash'
      ? 'Cash'
      : rawLabel;
  const hint = isBankDoc
    ? 'Protected Meezan Bank transfer (verified wallet users)'
    : providerKey === 'easypaisa' || providerKey === 'jazzcash'
    ? String(data.hint ?? `${label} wallet transfer`)
    : String(data.hint ?? '');
  const enabled =
    typeof data.enabled === 'boolean'
      ? data.enabled
      : typeof data.active === 'boolean'
      ? data.active
      : true;
  const defaultOrder =
    id === 'cash' ? 1 : providerKey === 'easypaisa' ? 2 : providerKey === 'jazzcash' ? 3 : providerKey === 'meezan' ? 4 : 99;
  return {
    id: String(data.id ?? id),
    label,
    hint,
    enabled,
    sortOrder: Number(data.sortOrder ?? defaultOrder),
    updatedAtMs: toMs(data.updatedAt),
  };
}

/**
 * Admin / Registered Driver / Registered Customer subscription to /paymentMethods.
 * Firestore rules block public/unauthenticated users from reading sensitive bank/wallet details.
 * Filters strictly to {easypaisa, jazzcash, meezan} plus ride cash (id == 'cash').
 */
export function subscribePaymentMethods(
  onData: (methods: PaymentMethodItem[]) => void
): () => void {
  const path = PAYMENT_METHODS_COLLECTION;
  return onSnapshot(
    query(collection(db, path), limit(30)),
    (snap) => {
      const list = snap.docs
        .filter((d) => isAllowedPublicPaymentDoc(d.id, d.data() as Record<string, unknown>))
        .map((d) => mapPaymentMethodItem(d.id, d.data() as Record<string, unknown>));
      onData(list.sort((a, b) => a.sortOrder - b.sortOrder));
    },
    (error) => reportFirestoreListenerError(error, OperationType.LIST, path)
  );
}

/**
 * Admin-only subscription returning legacy/non-allowed paymentMethods docs so Admin can delete them.
 */
export function subscribeLegacyPaymentMethodsAdmin(
  onData: (methods: Array<{ id: string; label: string; providerKey?: string }>) => void
): () => void {
  const path = PAYMENT_METHODS_COLLECTION;
  return onSnapshot(
    query(collection(db, path), limit(30)),
    (snap) => {
      const list = snap.docs
        .filter((d) => !isAllowedPublicPaymentDoc(d.id, d.data() as Record<string, unknown>))
        .map((d) => {
          const data = d.data() as Record<string, unknown>;
          return {
            id: d.id,
            label: String(data.label ?? data.nameEn ?? data.bankName ?? d.id),
            providerKey: typeof data.providerKey === 'string' ? data.providerKey : undefined,
          };
        });
      onData(list);
    },
    (error) => reportFirestoreListenerError(error, OperationType.LIST, path)
  );
}

/**
 * Public-safe subscription to /publicPaymentMethods projection.
 * This collection explicitly forbids iban, accountNumber, accountTitle, branch, and branchCode.
 * Filtered strictly to ride cash + {easypaisa, jazzcash, meezan} so legacy docs never show.
 */
export function subscribePublicPaymentMethods(
  onData: (methods: PaymentMethodItem[]) => void
): () => void {
  const path = PUBLIC_PAYMENT_METHODS_COLLECTION;
  return onSnapshot(
    query(collection(db, path), limit(30)),
    (snap) => {
      const list = snap.docs
        .filter((d) => isAllowedPublicPaymentDoc(d.id, d.data() as Record<string, unknown>))
        .map((d) => mapPaymentMethodItem(d.id, d.data() as Record<string, unknown>));
      onData(list.sort((a, b) => a.sortOrder - b.sortOrder));
    },
    (error) => reportFirestoreListenerError(error, OperationType.LIST, path)
  );
}

async function syncPublicPaymentMethodProjection(input: {
  id: string;
  label: string;
  hint?: string;
  category?: string;
  providerKey?: AllowedWalletProviderKey;
  enabled: boolean;
  active?: boolean;
  minAmount?: number;
  maxAmount?: number;
  feePercent?: number;
  sortOrder?: number;
}): Promise<void> {
  const cleanId = clampStr(input.id, 64);
  if (!cleanId) return;
  const projection: Record<string, unknown> = {
    id: cleanId,
    label: clampStr(input.label, 80) || cleanId,
    enabled: input.enabled !== false,
    sortOrder: Math.min(100, Math.max(0, Math.round(Number(input.sortOrder ?? 0) || 0))),
    updatedAt: serverTimestamp(),
  };
  if (input.hint !== undefined) projection.hint = clampStr(input.hint, 160);
  if (input.category) projection.category = clampStr(input.category, 40);
  if (input.providerKey) projection.providerKey = input.providerKey;
  if (typeof input.active === 'boolean') projection.active = input.active;
  if (typeof input.minAmount === 'number' && Number.isFinite(input.minAmount)) {
    projection.minAmount = Math.min(10000000, Math.max(0, input.minAmount));
  }
  if (typeof input.maxAmount === 'number' && Number.isFinite(input.maxAmount)) {
    projection.maxAmount = Math.min(100000000, Math.max(0, input.maxAmount));
  }
  if (typeof input.feePercent === 'number' && Number.isFinite(input.feePercent)) {
    projection.feePercent = Math.min(100, Math.max(0, input.feePercent));
  }
  await setDoc(doc(db, PUBLIC_PAYMENT_METHODS_COLLECTION, cleanId), projection);
}

export async function savePaymentMethod(
  method: Omit<PaymentMethodItem, 'updatedAtMs'>
): Promise<void> {
  const path = `${PAYMENT_METHODS_COLLECTION}/${method.id}`;
  const isCash = method.id === 'cash';
  const resolvedKey = isCash ? null : resolveWalletProviderKey(method.id, { label: method.label });
  if (!isCash && !resolvedKey) {
    throw new Error(
      'Only EasyPaisa, JazzCash, Meezan Bank, and ride Cash are allowed payment methods.'
    );
  }
  const isBankDoc = resolvedKey === 'meezan';
  try {
    // Use merge: true so toggling enabled/active NEVER wipes sensitive bank/wallet fields on live docs.
    const updates: Record<string, unknown> = {
      id: clampStr(method.id, 40),
      enabled: method.enabled !== false,
      active: method.enabled !== false,
      sortOrder: Math.min(100, Math.max(0, Math.round(method.sortOrder || 0))),
      updatedAt: serverTimestamp(),
    };
    if (resolvedKey) {
      updates.providerKey = resolvedKey;
    }
    if (!isBankDoc) {
      updates.label = clampStr(method.label, 60) || method.id;
      updates.hint = clampStr(method.hint, 160);
    } else if (method.label.trim()) {
      updates.nameEn = clampStr(method.label, 60);
    }
    await setDoc(doc(db, PAYMENT_METHODS_COLLECTION, method.id), updates, { merge: true });
    await syncPublicPaymentMethodProjection({
      id: method.id,
      label: resolvedKey ? getCanonicalWalletLabel(resolvedKey, method.label) : 'Cash',
      hint: isBankDoc ? 'Meezan Bank transfer' : method.hint,
      category: isBankDoc ? 'bank' : isCash ? 'cash' : 'wallet',
      providerKey: resolvedKey ?? undefined,
      enabled: method.enabled !== false,
      active: method.enabled !== false,
      sortOrder: method.sortOrder,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deletePaymentMethod(methodId: string): Promise<void> {
  const cleanId = clampStr(methodId, 64);
  if (!cleanId) return;
  const path = `${PAYMENT_METHODS_COLLECTION}/${cleanId}`;
  try {
    await deleteDoc(doc(db, PAYMENT_METHODS_COLLECTION, cleanId));
    await deleteDoc(doc(db, PUBLIC_PAYMENT_METHODS_COLLECTION, cleanId)).catch(() => {});
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/**
 * Subscribes to live company EasyPaisa & JazzCash account details saved in /paymentMethods.
 * Read-restricted by Firestore rules to verified Admins, registered Drivers, and registered Customers.
 * Never returns invented/hardcoded account numbers.
 */
export function subscribeWalletProviderDetails(
  onData: (details: WalletProviderDetailsMap) => void,
  onError?: (error: unknown) => void
): () => void {
  const q = query(
    collection(db, PAYMENT_METHODS_COLLECTION),
    where('providerKey', 'in', ['easypaisa', 'jazzcash']),
    limit(10)
  );
  return onSnapshot(
    q,
    (snap) => {
      let easypaisa: WalletProviderAccountDetail | null = null;
      let jazzcash: WalletProviderAccountDetail | null = null;
      snap.docs.forEach((d) => {
        const data = d.data() as Record<string, unknown>;
        const pk = resolveWalletProviderKey(d.id, data);
        if (pk !== 'easypaisa' && pk !== 'jazzcash') return;
        const accountNumber =
          typeof data.accountNumber === 'string' ? data.accountNumber.trim() : '';
        const accountTitle =
          typeof data.accountTitle === 'string' ? data.accountTitle.trim() : '';
        const active =
          typeof data.active === 'boolean'
            ? data.active
            : typeof data.enabled === 'boolean'
            ? data.enabled
            : false;
        const detail: WalletProviderAccountDetail = {
          docId: d.id,
          providerKey: pk,
          label: pk === 'easypaisa' ? 'EasyPaisa' : 'JazzCash',
          accountTitle,
          accountNumber,
          instructions:
            typeof data.instructions === 'string' && data.instructions.trim()
              ? data.instructions.trim()
              : undefined,
          minAmount:
            typeof data.minAmount === 'number' && Number.isFinite(data.minAmount) && data.minAmount > 0
              ? data.minAmount
              : undefined,
          maxAmount:
            typeof data.maxAmount === 'number' && Number.isFinite(data.maxAmount) && data.maxAmount > 0
              ? data.maxAmount
              : undefined,
          active,
          updatedAtMs: toMs(data.updatedAt),
        };
        if (pk === 'easypaisa') {
          if (!easypaisa || (detail.active && !easypaisa.active) || detail.accountNumber) {
            easypaisa = detail;
          }
        } else if (pk === 'jazzcash') {
          if (!jazzcash || (detail.active && !jazzcash.active) || detail.accountNumber) {
            jazzcash = detail;
          }
        }
      });
      onData({ easypaisa, jazzcash });
    },
    (error) => {
      reportFirestoreListenerError(error, OperationType.LIST, PAYMENT_METHODS_COLLECTION);
      onError?.(error);
    }
  );
}

/**
 * Admin save for company EasyPaisa / JazzCash wallet details in /paymentMethods.
 * Syncs only non-sensitive metadata (no accountNumber/accountTitle) to /publicPaymentMethods.
 */
export async function saveAdminMobileWalletConfig(input: {
  providerKey: 'easypaisa' | 'jazzcash';
  accountTitle: string;
  accountNumber: string;
  instructions?: string;
  minAmount?: number;
  maxAmount?: number;
  active: boolean;
}): Promise<void> {
  const docId = input.providerKey;
  const label = docId === 'easypaisa' ? 'EasyPaisa' : 'JazzCash';
  const accountTitle = clampStr(input.accountTitle, 120);
  const accountNumber = clampStr(input.accountNumber.replace(/[\s\-]/g, ''), 32);
  if (input.active && (!accountTitle || !accountNumber)) {
    throw new Error(`${label} account title and mobile/account number are required when enabled.`);
  }
  const minAmount =
    typeof input.minAmount === 'number' && Number.isFinite(input.minAmount) && input.minAmount >= 0
      ? Math.round(input.minAmount)
      : 100;
  const maxAmount =
    typeof input.maxAmount === 'number' && Number.isFinite(input.maxAmount) && input.maxAmount >= 0
      ? Math.round(input.maxAmount)
      : 500000;
  if (maxAmount < minAmount) {
    throw new Error('Maximum amount must be greater than or equal to minimum amount.');
  }
  const path = `${PAYMENT_METHODS_COLLECTION}/${docId}`;
  try {
    await setDoc(
      doc(db, PAYMENT_METHODS_COLLECTION, docId),
      {
        id: docId,
        providerKey: docId,
        category: 'wallet',
        label,
        nameEn: label,
        hint: `Pay via ${label} mobile wallet`,
        accountTitle,
        accountNumber,
        instructions: input.instructions ? clampStr(input.instructions, 300) : '',
        minAmount,
        maxAmount,
        enabled: input.active !== false,
        active: input.active !== false,
        sortOrder: docId === 'easypaisa' ? 2 : 3,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
    await syncPublicPaymentMethodProjection({
      id: docId,
      label,
      hint: `Pay via ${label} mobile wallet`,
      category: 'wallet',
      providerKey: docId,
      enabled: input.active !== false,
      active: input.active !== false,
      minAmount,
      maxAmount,
      sortOrder: docId === 'easypaisa' ? 2 : 3,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// ---- Driver Wallet Constants & Live Balance (/drivers/{uid}.walletBalance) ----
// Drivers can go online at Rs. 0 (or negative pending due); ride acceptance strictly checks walletBalance > 0.
export const WALLET_RECEIPTS_COLLECTION = 'walletReceipts';
export const RECEIPT_MAX_BINARY_BYTES = 650 * 1024; // 650 KB binary -> safely under 1 MiB Firestore doc limit after base64
export const RECEIPT_MAX_BASE64_LEN = 920000;
export const RECEIPT_MAX_IMAGE_INPUT_BYTES = 12 * 1024 * 1024; // raw camera photo limit before canvas JPEG compression
export const ALLOWED_RECEIPT_MIME_TYPES = [
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'application/pdf',
] as const;

export type DriverTopUpMethod = 'easypaisa' | 'jazzcash' | 'bank';

export interface DriverTopUpRequestInput {
  amount: number;
  method: DriverTopUpMethod;
  walletScope?: 'driver' | 'customer';
  mobileNumber?: string;
  bankName?: string;
  accountOrIban?: string;
  transferRef?: string;
  transferDate?: string;
  receiptFile?: File;
}

interface PreparedWalletReceiptPayload {
  fileName: string;
  contentType: string;
  sizeBytes: number;
  dataBase64: string;
}

// ---- Single Source of Truth for Meezan Bank Transfer Details (/paymentMethods/pm-1798533870854) ----
// NEVER contains hardcoded/placeholder bank or IBAN details.
// Firestore rules restrict read/list of bank paymentMethods docs strictly to Admins & verified registered Drivers.

function parseBankConfigDoc(
  docId: string,
  data: Record<string, unknown>
): BankTopUpConfig | null {
  const bankName =
    typeof data.bankName === 'string' && data.bankName.trim()
      ? data.bankName.trim()
      : typeof data.nameEn === 'string' && data.nameEn.trim()
      ? data.nameEn.trim()
      : '';
  const accountTitle =
    typeof data.accountTitle === 'string' ? data.accountTitle.trim() : '';
  const iban = typeof data.iban === 'string' ? data.iban.trim() : '';
  if (!bankName || !accountTitle || !iban) return null;

  const activeFlag =
    typeof data.active === 'boolean'
      ? data.active
      : typeof data.enabled === 'boolean'
      ? data.enabled
      : false;

  const minAmount =
    typeof data.minAmount === 'number' && Number.isFinite(data.minAmount) && data.minAmount > 0
      ? data.minAmount
      : undefined;
  const maxAmount =
    typeof data.maxAmount === 'number' && Number.isFinite(data.maxAmount) && data.maxAmount > 0
      ? data.maxAmount
      : undefined;
  const feePercent =
    typeof data.feePercent === 'number' && Number.isFinite(data.feePercent) && data.feePercent >= 0
      ? data.feePercent
      : undefined;

  return {
    docId,
    bankName,
    nameEn: typeof data.nameEn === 'string' && data.nameEn.trim() ? data.nameEn.trim() : undefined,
    accountTitle,
    iban,
    accountNumber:
      typeof data.accountNumber === 'string' && data.accountNumber.trim()
        ? data.accountNumber.trim()
        : undefined,
    branch:
      typeof data.branch === 'string' && data.branch.trim()
        ? data.branch.trim()
        : undefined,
    branchCode:
      typeof data.branchCode === 'string' && data.branchCode.trim()
        ? data.branchCode.trim()
        : undefined,
    instructions:
      typeof data.instructions === 'string' && data.instructions.trim()
        ? data.instructions.trim()
        : undefined,
    providerKey:
      typeof data.providerKey === 'string' && data.providerKey.trim()
        ? data.providerKey.trim()
        : undefined,
    category:
      typeof data.category === 'string' && data.category.trim()
        ? data.category.trim()
        : undefined,
    minAmount,
    maxAmount,
    feePercent,
    supportsCollection:
      typeof data.supportsCollection === 'boolean' ? data.supportsCollection : undefined,
    supportsPayout:
      typeof data.supportsPayout === 'boolean' ? data.supportsPayout : undefined,
    active: activeFlag,
    updatedAtMs: toMs(data.updatedAt),
  };
}

/**
 * Subscribes to the live Meezan Bank paymentMethods document (source of truth: pm-1798533870854).
 * Queries providerKey == "meezan" & category == "bank", with direct fallback read on pm-1798533870854.
 */
export function subscribeDriverBankConfig(
  onData: (config: BankTopUpConfig | null) => void,
  onError?: (error: unknown) => void
): () => void {
  const path = `${PAYMENT_METHODS_COLLECTION}/${MEEZAN_PAYMENT_METHOD_DOC_ID}`;
  const q = query(
    collection(db, PAYMENT_METHODS_COLLECTION),
    where('providerKey', '==', 'meezan'),
    where('category', '==', 'bank'),
    limit(5)
  );
  let cancelled = false;
  return onSnapshot(
    q,
    async (snap) => {
      if (cancelled) return;
      if (!snap.empty) {
        const docs = snap.docs
          .map((d) => ({
            id: d.id,
            parsed: parseBankConfigDoc(d.id, d.data() as Record<string, unknown>),
          }))
          .filter((x): x is { id: string; parsed: BankTopUpConfig } => Boolean(x.parsed));

        const chosen =
          docs.find((x) => x.parsed.active && x.id === MEEZAN_PAYMENT_METHOD_DOC_ID) ??
          docs.find((x) => x.parsed.active) ??
          docs.find((x) => x.id === MEEZAN_PAYMENT_METHOD_DOC_ID) ??
          docs[0];

        onData(chosen ? chosen.parsed : null);
        return;
      }

      // Direct fallback read on the known live document ID in case providerKey/category differed.
      try {
        const directSnap = await getDoc(
          doc(db, PAYMENT_METHODS_COLLECTION, MEEZAN_PAYMENT_METHOD_DOC_ID)
        );
        if (cancelled) return;
        if (!directSnap.exists()) {
          onData(null);
          return;
        }
        onData(
          parseBankConfigDoc(directSnap.id, directSnap.data() as Record<string, unknown>)
        );
      } catch (err) {
        if (cancelled) return;
        reportFirestoreListenerError(err, OperationType.GET, path);
        onError?.(err);
      }
    },
    (error) => {
      if (cancelled) return;
      reportFirestoreListenerError(error, OperationType.LIST, PAYMENT_METHODS_COLLECTION);
      onError?.(error);
    }
  );
}

/**
 * Admin update for the single-source-of-truth Meezan Bank document in /paymentMethods.
 * Uses merge: true so ownerId, createdAt, feePercent, supportsCollection, supportsPayout, etc. are preserved.
 * Also syncs a non-sensitive projection (NO iban/accountNumber/accountTitle/branchCode) to /publicPaymentMethods.
 */
export async function saveAdminBankConfig(input: {
  docId?: string;
  bankName: string;
  nameEn?: string;
  accountTitle: string;
  iban: string;
  accountNumber?: string;
  branchCode?: string;
  instructions?: string;
  minAmount?: number;
  maxAmount?: number;
  feePercent?: number;
  active: boolean;
}): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) {
    throw new Error('Admin sign-in is required to update bank details.');
  }
  const targetDocId = clampStr(input.docId || MEEZAN_PAYMENT_METHOD_DOC_ID, 64);
  const bankName = clampStr(input.bankName, 80);
  const nameEn = clampStr(input.nameEn || 'Meezan Bank', 80);
  const accountTitle = clampStr(input.accountTitle, 120);
  const iban = clampStr(input.iban.replace(/\s+/g, '').toUpperCase(), 40);
  if (!bankName || !accountTitle || iban.length < 8) {
    throw new Error('Bank name, account title, and a valid IBAN/account number are required.');
  }

  const minAmount =
    typeof input.minAmount === 'number' && Number.isFinite(input.minAmount) && input.minAmount >= 0
      ? Math.round(input.minAmount)
      : undefined;
  const maxAmount =
    typeof input.maxAmount === 'number' && Number.isFinite(input.maxAmount) && input.maxAmount >= 0
      ? Math.round(input.maxAmount)
      : undefined;
  if (minAmount !== undefined && maxAmount !== undefined && maxAmount < minAmount) {
    throw new Error('Maximum amount must be greater than or equal to minimum amount.');
  }

  const payload: Record<string, unknown> = {
    bankName,
    nameEn,
    accountTitle,
    iban,
    accountNumber: input.accountNumber ? clampStr(input.accountNumber, 40) : '',
    branchCode: input.branchCode ? clampStr(input.branchCode, 40) : '',
    instructions: input.instructions ? clampStr(input.instructions, 300) : '',
    category: 'bank',
    providerKey: 'meezan',
    active: input.active !== false,
    updatedAt: serverTimestamp(),
  };
  if (minAmount !== undefined) payload.minAmount = minAmount;
  if (maxAmount !== undefined) payload.maxAmount = maxAmount;

  const path = `${PAYMENT_METHODS_COLLECTION}/${targetDocId}`;
  try {
    await setDoc(doc(db, PAYMENT_METHODS_COLLECTION, targetDocId), payload, { merge: true });
    await syncPublicPaymentMethodProjection({
      id: targetDocId,
      label: nameEn || bankName,
      hint: 'Bank transfer',
      category: 'bank',
      providerKey: 'meezan',
      enabled: input.active !== false,
      active: input.active !== false,
      minAmount,
      maxAmount,
      feePercent: input.feePercent,
      sortOrder: 40,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

function validateReceiptMime(file: File): string {
  if (!file || file.size <= 0) {
    throw new Error('Selected receipt file is empty.');
  }
  const mime = (file.type || '').toLowerCase();
  const isAllowed = (ALLOWED_RECEIPT_MIME_TYPES as readonly string[]).includes(mime);
  if (!isAllowed) {
    throw new Error('Invalid receipt file type. Upload a JPG, PNG, WebP image or PDF.');
  }
  return mime === 'image/jpg' ? 'image/jpeg' : mime;
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, Math.min(i + chunkSize, bytes.length));
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

function base64ToBlob(base64: string, contentType: string): Blob {
  const clean = base64.includes(',') ? base64.split(',').pop() || '' : base64;
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: contentType });
}

function loadImageElementFromFile(file: File): Promise<{ img: HTMLImageElement; cleanup: () => void }> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => resolve({ img, cleanup: () => URL.revokeObjectURL(url) });
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Could not decode the selected image. Please try another screenshot or photo.'));
    };
    img.src = url;
  });
}

function canvasToJpegBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('Could not compress the receipt image. Please try another photo.'));
          return;
        }
        resolve(blob);
      },
      'image/jpeg',
      quality
    );
  });
}

async function compressImageToJpegPayload(file: File): Promise<PreparedWalletReceiptPayload> {
  if (file.size > RECEIPT_MAX_IMAGE_INPUT_BYTES) {
    throw new Error('Image file is too large (max 12 MB before compression). Please choose a smaller photo or screenshot.');
  }
  const { img, cleanup } = await loadImageElementFromFile(file);
  try {
    const maxDims = [1600, 1280, 1024, 800];
    const qualities = [0.85, 0.72, 0.58, 0.45, 0.35];
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Image compression is not supported in this browser.');
    }

    const srcW = img.naturalWidth || img.width;
    const srcH = img.naturalHeight || img.height;
    if (srcW <= 0 || srcH <= 0) {
      throw new Error('Selected image has invalid dimensions.');
    }

    for (const maxDim of maxDims) {
      const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
      const targetW = Math.max(1, Math.round(srcW * scale));
      const targetH = Math.max(1, Math.round(srcH * scale));
      canvas.width = targetW;
      canvas.height = targetH;
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, targetW, targetH);
      ctx.drawImage(img, 0, 0, targetW, targetH);

      for (const quality of qualities) {
        const blob = await canvasToJpegBlob(canvas, quality);
        if (blob.size > 0 && blob.size <= RECEIPT_MAX_BINARY_BYTES) {
          const dataBase64 = arrayBufferToBase64(await blob.arrayBuffer());
          if (dataBase64.length > 0 && dataBase64.length <= RECEIPT_MAX_BASE64_LEN) {
            const baseName = file.name.replace(/\.[^.]+$/, '') || 'receipt';
            return {
              fileName: clampStr(`${baseName}.jpg`, 140),
              contentType: 'image/jpeg',
              sizeBytes: blob.size,
              dataBase64,
            };
          }
        }
      }
    }

    throw new Error(
      'Could not compress this image under 650 KB. Please crop or take a smaller screenshot of the receipt.'
    );
  } finally {
    cleanup();
  }
}

async function prepareWalletReceiptPayload(file: File): Promise<PreparedWalletReceiptPayload> {
  const mime = validateReceiptMime(file);
  if (mime === 'application/pdf') {
    if (file.size > RECEIPT_MAX_BINARY_BYTES) {
      throw new Error(
        'PDF receipt is larger than 650 KB. Please upload a screenshot or photo of the receipt instead.'
      );
    }
    const dataBase64 = arrayBufferToBase64(await file.arrayBuffer());
    if (!dataBase64 || dataBase64.length > RECEIPT_MAX_BASE64_LEN) {
      throw new Error(
        'PDF receipt exceeds the size limit after encoding. Please upload a screenshot or photo of the receipt instead.'
      );
    }
    return {
      fileName: clampStr(file.name || 'receipt.pdf', 140),
      contentType: 'application/pdf',
      sizeBytes: file.size,
      dataBase64,
    };
  }
  return compressImageToJpegPayload(file);
}

/**
 * Loads a protected receipt document from Firestore (/walletReceipts/{receiptId})
 * and decodes its base64 payload into an in-memory Blob.
 * Caller MUST revoke the returned object URL after closing the preview.
 */
export async function fetchFirestoreReceiptBlob(
  receiptId: string
): Promise<{ blob: Blob; contentType: string; fileName?: string }> {
  const cleanId = receiptId.trim();
  if (!/^rcpt_[a-zA-Z0-9_\-]{4,80}$/.test(cleanId)) {
    throw new Error('Invalid receipt ID.');
  }
  const path = `${WALLET_RECEIPTS_COLLECTION}/${cleanId}`;
  try {
    const snap = await getDoc(doc(db, WALLET_RECEIPTS_COLLECTION, cleanId));
    if (!snap.exists()) {
      throw new Error('Receipt document not found.');
    }
    const data = snap.data() as Record<string, unknown>;
    const dataBase64 = typeof data.dataBase64 === 'string' ? data.dataBase64 : '';
    const contentType =
      typeof data.contentType === 'string' && data.contentType
        ? data.contentType
        : 'application/octet-stream';
    if (!dataBase64) {
      throw new Error('Receipt image/file data is missing.');
    }
    const blob = base64ToBlob(dataBase64, contentType);
    const fileName =
      typeof data.fileName === 'string' && data.fileName ? data.fileName : undefined;
    return { blob, contentType, fileName };
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message === 'Receipt document not found.' ||
        error.message === 'Receipt image/file data is missing.')
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export interface DriverRideSettlementResult {
  alreadySettled: boolean;
  commissionAmount: number;
  taxAmount: number;
  totalCharges: number;
  actualDeducted: number;
  shortfall: number;
  balanceBefore: number;
  balanceAfter: number;
  commTxId: string;
  taxTxId: string;
}

function sanitizeSafeId(raw: string, maxLen = 88): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_\-]/g, '_').replace(/_+/g, '_').slice(0, maxLen);
  return cleaned || `ride_${Date.now()}`;
}

export function subscribeDriverWalletBalance(
  uid: string,
  onData: (state: { balance: number; exists: boolean }) => void,
  onError?: (error: unknown) => void
): () => void {
  const path = `drivers/${uid}`;
  return onSnapshot(
    doc(db, 'drivers', uid),
    (snap) => {
      if (!snap.exists()) {
        onData({ balance: 0, exists: false });
        return;
      }
      const raw = Number(snap.data()?.walletBalance ?? 0);
      const balance = Number.isFinite(raw) ? Math.min(10000000, Math.max(-500000, raw)) : 0;
      onData({ balance, exists: true });
    },
    (error) => {
      reportFirestoreListenerError(error, OperationType.GET, path);
      onError?.(error);
    }
  );
}

/**
 * Records a pending driver top-up request ONLY in /walletTransactions.
 * NEVER modifies drivers/{uid}.walletBalance.
 * For bank transfer: MUST upload a payment receipt FIRST; if upload fails, aborts with the real error.
 */
export async function submitDriverTopUpRequest(
  input: DriverTopUpRequestInput
): Promise<{ id: string }> {
  const uid = auth.currentUser?.uid;
  if (!uid) {
    throw new Error('Please sign in to submit a top-up request.');
  }
  const amount = Math.round(Number(input.amount) || 0);
  const maxAllowed = input.method === 'bank' ? 1000000 : 500000;
  if (!Number.isFinite(amount) || amount < 100 || amount > maxAllowed) {
    throw new Error(
      `Enter a valid amount between Rs. 100 and Rs. ${maxAllowed.toLocaleString('en-PK')}.`
    );
  }

  let accountRef = '';
  let bankName = '';
  let preparedReceipt: PreparedWalletReceiptPayload | null = null;
  const transferRef = clampStr(input.transferRef ?? '', 80);
  const transferDate = clampStr(input.transferDate ?? '', 20);

  if (input.method === 'jazzcash' || input.method === 'easypaisa') {
    const cleaned = (input.mobileNumber ?? '').replace(/[\s\-]/g, '');
    if (!/^(\+92|0)3\d{9}$/.test(cleaned)) {
      throw new Error('Enter a valid Pakistani mobile number (e.g. 03001234567).');
    }
    accountRef = clampStr(cleaned, 32);
  } else if (input.method === 'bank') {
    bankName = clampStr(input.bankName ?? '', 80);
    if (!bankName) {
      throw new Error('Bank-transfer details are not available yet.');
    }
    if (!input.receiptFile) {
      throw new Error('Please upload your bank transfer receipt (JPG, PNG, WebP, or PDF).');
    }
    // Validate & compress receipt BEFORE writing anything to Firestore.
    preparedReceipt = await prepareWalletReceiptPayload(input.receiptFile);
    if (input.accountOrIban?.trim()) {
      accountRef = clampStr(input.accountOrIban.replace(/\s+/g, '').toUpperCase().slice(-6), 60);
    }
  }

  const methodLabel =
    input.method === 'easypaisa'
      ? 'EasyPaisa'
      : input.method === 'jazzcash'
      ? 'JazzCash'
      : bankName || 'Meezan Bank';
  const scopePrefix =
    input.walletScope === 'customer' ? 'Customer Wallet · ' : '';

  const txId = `tur_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const receiptId = preparedReceipt
    ? `rcpt_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`
    : null;
  const path = `walletTransactions/${txId}`;
  const payload: Record<string, unknown> = {
    ownerId: uid,
    title: `${scopePrefix}Top-up Request · ${methodLabel} (Pending verification)`,
    amount,
    type: 'topup_request',
    status: 'pending_verification',
    paymentMethod: input.method,
    dateLabel: clampStr(formatDateLabel(Date.now()), 40),
    createdAt: serverTimestamp(),
  };
  if (accountRef) payload.accountRef = accountRef;
  if (bankName) payload.bankName = bankName;
  if (transferRef) payload.transferRef = transferRef;
  if (transferDate) payload.transferDate = transferDate;
  if (preparedReceipt && receiptId) {
    payload.receiptId = receiptId;
    payload.receiptFileName = preparedReceipt.fileName;
    payload.receiptContentType = preparedReceipt.contentType;
    payload.receiptSizeBytes = preparedReceipt.sizeBytes;
  }

  try {
    if (preparedReceipt && receiptId) {
      // Atomic writeBatch: EITHER both receipt & pending request commit, OR neither does (no orphans).
      const batch = writeBatch(db);
      batch.set(doc(db, WALLET_RECEIPTS_COLLECTION, receiptId), {
        driverId: uid,
        ownerId: uid,
        txId,
        fileName: preparedReceipt.fileName,
        contentType: preparedReceipt.contentType,
        sizeBytes: preparedReceipt.sizeBytes,
        dataBase64: preparedReceipt.dataBase64,
        createdAt: serverTimestamp(),
      });
      batch.set(doc(db, 'walletTransactions', txId), payload);
      await batch.commit();
    } else {
      await setDoc(doc(db, 'walletTransactions', txId), payload);
    }
    return { id: txId };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export const submitWalletTopUpRequest = submitDriverTopUpRequest;

/**
 * Exact-once Admin approval for a pending driver OR customer wallet top-up request.
 * Credits users/{ownerId}.walletBalance for Customer Wallet requests,
 * or drivers/{ownerId}.walletBalance for Driver Wallet requests,
 * ONLY when status transitions from 'pending_verification' -> 'approved'.
 */
export async function adminApproveTopUpRequest(
  txId: string
): Promise<{
  alreadyProcessed: boolean;
  balanceAfter: number;
  amount: number;
  dueSettled?: number;
  walletScope: 'driver' | 'customer';
}> {
  const adminUid = auth.currentUser?.uid;
  if (!adminUid) {
    throw new Error('Admin sign-in is required.');
  }
  const txRef = doc(db, 'walletTransactions', txId);
  try {
    return await runTransaction(db, async (tx) => {
      const txSnap = await tx.get(txRef);
      if (!txSnap.exists()) {
        throw new Error('Top-up request not found.');
      }
      const txData = txSnap.data() as Record<string, unknown>;
      if (txData.type !== 'topup_request') {
        throw new Error('This record is not a top-up request.');
      }
      const titleStr = String(txData.title ?? '');
      const isCustomerReq = titleStr.toLowerCase().includes('customer wallet');
      if (txData.status !== 'pending_verification') {
        return {
          alreadyProcessed: true,
          balanceAfter: Number(txData.balanceAfter ?? 0),
          amount: Number(txData.amount ?? 0),
          walletScope: isCustomerReq ? 'customer' : 'driver',
        };
      }
      const ownerId = String(txData.ownerId ?? '');
      const amount = Math.round(Number(txData.amount ?? 0));
      if (!ownerId || amount <= 0) {
        throw new Error('Invalid top-up request owner or amount.');
      }

      const driverRef = doc(db, 'drivers', ownerId);
      const userRef = doc(db, 'users', ownerId);
      const [driverSnap, userSnap] = await Promise.all([
        isCustomerReq ? Promise.resolve(null) : tx.get(driverRef),
        isCustomerReq ? tx.get(userRef) : Promise.resolve(null),
      ]);

      let targetRef = isCustomerReq ? userRef : driverRef;
      let targetSnap = isCustomerReq ? userSnap : driverSnap;
      let resolvedScope: 'driver' | 'customer' = isCustomerReq ? 'customer' : 'driver';

      if (!targetSnap?.exists() && !isCustomerReq) {
        const fallbackUserSnap = await tx.get(userRef);
        if (fallbackUserSnap.exists()) {
          targetRef = userRef;
          targetSnap = fallbackUserSnap;
          resolvedScope = 'customer';
        }
      }

      if (!targetSnap || !targetSnap.exists()) {
        throw new Error(
          `${resolvedScope === 'customer' ? 'Customer' : 'Driver'} record (${resolvedScope === 'customer' ? 'users' : 'drivers'}/${ownerId}) does not exist yet — cannot credit wallet.`
        );
      }

      const currentBalance = Math.min(
        10000000,
        Math.max(-500000, Number(targetSnap.data()?.walletBalance ?? 0) || 0)
      );
      const dueBefore = currentBalance < 0 ? Math.abs(currentBalance) : 0;
      const dueSettled = Math.min(amount, dueBefore);
      const nextBalance = Math.min(10000000, currentBalance + amount);

      tx.update(targetRef, {
        walletBalance: nextBalance,
        updatedAt: serverTimestamp(),
      });
      tx.update(txRef, {
        status: 'approved',
        balanceAfter: nextBalance,
        reviewedBy: adminUid,
        reviewedAt: serverTimestamp(),
      });

      return {
        alreadyProcessed: false,
        balanceAfter: nextBalance,
        amount,
        dueSettled,
        walletScope: resolvedScope,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `walletTransactions/${txId}`);
  }
}

/**
 * Exact-once Admin rejection for a pending driver wallet top-up request.
 * NEVER modifies drivers/{ownerId}.walletBalance.
 */
export async function adminRejectTopUpRequest(
  txId: string,
  reviewNote?: string
): Promise<{ alreadyProcessed: boolean }> {
  const adminUid = auth.currentUser?.uid;
  if (!adminUid) {
    throw new Error('Admin sign-in is required.');
  }
  const txRef = doc(db, 'walletTransactions', txId);
  try {
    return await runTransaction(db, async (tx) => {
      const txSnap = await tx.get(txRef);
      if (!txSnap.exists()) {
        throw new Error('Top-up request not found.');
      }
      const txData = txSnap.data() as Record<string, unknown>;
      if (txData.type !== 'topup_request') {
        throw new Error('This record is not a top-up request.');
      }
      if (txData.status !== 'pending_verification') {
        return { alreadyProcessed: true };
      }
      const updates: Record<string, unknown> = {
        status: 'rejected',
        reviewedBy: adminUid,
        reviewedAt: serverTimestamp(),
      };
      if (reviewNote?.trim()) {
        updates.reviewNote = clampStr(reviewNote, 240);
      }
      tx.update(txRef, updates);
      return { alreadyProcessed: false };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `walletTransactions/${txId}`);
  }
}

/**
 * Idempotently deducts company commission AND tax from drivers/{uid}.walletBalance
 * when a ride/trip completes, writing separate ledger entries keyed deterministically
 * by rideId + driver uid inside a Firestore transaction.
 */
export async function settleDriverRideCommissionAndTax(params: {
  rideId: string;
  fare: number;
  commissionPct: number;
  taxPct: number;
  autoCommission: boolean;
  routeTitle: string;
  driverName: string;
  source: CompanyLedgerEntry['source'];
}): Promise<DriverRideSettlementResult> {
  const uid = auth.currentUser?.uid;
  if (!uid) {
    throw new Error('Driver must be signed in to settle ride deductions.');
  }

  const safeRideId = sanitizeSafeId(params.rideId, 80);
  const uidSuffix = sanitizeSafeId(uid, 12);
  const commTxId = `comm_${safeRideId}_${uidSuffix}`;
  const taxTxId = `tax_${safeRideId}_${uidSuffix}`;
  const clId = `cl_${safeRideId}_${uidSuffix}`;

  const fare = Math.max(0, Math.round(Number(params.fare) || 0));
  const commissionPct = Math.max(0, Math.min(50, Number(params.commissionPct) || 0));
  const taxPct = Math.max(0, Math.min(50, Number(params.taxPct) || 0));

  const commissionAmount =
    params.autoCommission && commissionPct > 0 && fare > 0
      ? Math.round((fare * commissionPct) / 100)
      : 0;
  const taxAmount = taxPct > 0 && fare > 0 ? Math.round((fare * taxPct) / 100) : 0;
  const totalCharges = commissionAmount + taxAmount;

  const commRef = doc(db, 'walletTransactions', commTxId);
  const taxRef = doc(db, 'walletTransactions', taxTxId);
  const clRef = doc(db, 'companyLedger', clId);
  const driverRef = doc(db, 'drivers', uid);

  try {
    return await runTransaction(db, async (tx) => {
      // All reads must precede writes in a Firestore transaction
      const [commSnap, taxSnap, clSnap, driverSnap] = await Promise.all([
        tx.get(commRef),
        tx.get(taxRef),
        tx.get(clRef),
        tx.get(driverRef),
      ]);

      const balanceBefore = driverSnap.exists()
        ? Math.min(10000000, Math.max(-500000, Number(driverSnap.data()?.walletBalance ?? 0) || 0))
        : 0;

      if (commSnap.exists() || taxSnap.exists()) {
        return {
          alreadySettled: true,
          commissionAmount: 0,
          taxAmount: 0,
          totalCharges: 0,
          actualDeducted: 0,
          shortfall: 0,
          balanceBefore,
          balanceAfter: balanceBefore,
          commTxId,
          taxTxId,
        };
      }

      if (totalCharges <= 0) {
        return {
          alreadySettled: false,
          commissionAmount: 0,
          taxAmount: 0,
          totalCharges: 0,
          actualDeducted: 0,
          shortfall: 0,
          balanceBefore,
          balanceAfter: balanceBefore,
          commTxId,
          taxTxId,
        };
      }

      const balanceAfterComm = Math.max(-500000, balanceBefore - commissionAmount);
      const balanceAfter = Math.max(-500000, balanceAfterComm - taxAmount);
      const actualDeducted = Math.max(0, balanceBefore - balanceAfter);
      const pendingDue = balanceAfter < 0 ? Math.abs(balanceAfter) : 0;
      const shortfall = pendingDue;
      const dateLabel = clampStr(formatDateLabel(Date.now()), 40);
      const route = clampStr(params.routeTitle || 'Ride', 90);
      const dueSuffix = pendingDue > 0 ? ` (Pending due: Rs. ${pendingDue})` : '';

      if (commissionAmount > 0) {
        tx.set(commRef, {
          ownerId: uid,
          title: clampStr(`Commission (${commissionPct}%) · ${route}${dueSuffix}`, 160),
          amount: -commissionAmount,
          type: 'commission',
          status: 'completed',
          rideId: safeRideId,
          fareAmount: fare,
          commissionAmount,
          taxAmount,
          netEffect: -totalCharges,
          balanceAfter: balanceAfterComm,
          dateLabel,
          createdAt: serverTimestamp(),
        });
      }

      if (taxAmount > 0) {
        tx.set(taxRef, {
          ownerId: uid,
          title: clampStr(`Tax (${taxPct}%) · ${route}${dueSuffix}`, 160),
          amount: -taxAmount,
          type: 'tax',
          status: 'completed',
          rideId: safeRideId,
          fareAmount: fare,
          commissionAmount,
          taxAmount,
          netEffect: -totalCharges,
          balanceAfter,
          dateLabel,
          createdAt: serverTimestamp(),
        });
      }

      if (commissionAmount > 0 && fare > 0 && !clSnap.exists()) {
        tx.set(clRef, {
          driverId: uid,
          driverName: clampStr(params.driverName, 100) || 'Driver',
          title: clampStr(params.routeTitle, 140) || 'Ride Commission',
          grossFare: Math.min(500000, Math.max(1, fare)),
          commissionPct,
          commissionAmount: Math.min(250000, Math.max(1, commissionAmount)),
          source: params.source,
          createdAt: serverTimestamp(),
        });
      }

      if (driverSnap.exists()) {
        tx.update(driverRef, {
          walletBalance: Math.min(10000000, Math.max(-500000, balanceAfter)),
          updatedAt: serverTimestamp(),
        });
      }

      return {
        alreadySettled: false,
        commissionAmount,
        taxAmount,
        totalCharges,
        actualDeducted,
        shortfall,
        balanceBefore,
        balanceAfter,
        commTxId,
        taxTxId,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `walletTransactions/${commTxId}`);
  }
}

// ---- Wallet Transactions (/walletTransactions) ----
const ALLOWED_WALLET_TX_TYPES = new Set<WalletTransaction['type']>([
  'topup',
  'topup_request',
  'ride',
  'driver_earning',
  'payout',
  'commission',
  'tax',
]);

const ALLOWED_WALLET_TX_STATUSES = new Set<NonNullable<WalletTransaction['status']>>([
  'completed',
  'pending_verification',
  'approved',
  'rejected',
]);

function mapWalletTransactionData(id: string, data: Record<string, unknown>): WalletTransaction {
  const ms = toMs(data.createdAt);
  const rawType = String(data.type ?? 'ride') as WalletTransaction['type'];
  const safeType: WalletTransaction['type'] = ALLOWED_WALLET_TX_TYPES.has(rawType)
    ? rawType
    : 'ride';
  const rawStatus = typeof data.status === 'string' ? (data.status as NonNullable<WalletTransaction['status']>) : undefined;
  const safeStatus = rawStatus && ALLOWED_WALLET_TX_STATUSES.has(rawStatus)
    ? rawStatus
    : safeType === 'topup_request'
    ? 'pending_verification'
    : 'completed';

  return {
    id,
    title: String(data.title ?? 'Transaction'),
    date: String(data.dateLabel ?? formatDateLabel(ms)),
    amount: Number(data.amount ?? 0),
    type: safeType,
    status: safeStatus,
    rideId: typeof data.rideId === 'string' && data.rideId ? data.rideId : undefined,
    paymentMethod:
      typeof data.paymentMethod === 'string' && data.paymentMethod
        ? (data.paymentMethod as PaymentMethod)
        : undefined,
    bankName: typeof data.bankName === 'string' && data.bankName ? data.bankName : undefined,
    accountRef:
      typeof data.accountRef === 'string' && data.accountRef ? data.accountRef : undefined,
    receiptId:
      typeof data.receiptId === 'string' && data.receiptId ? data.receiptId : undefined,
    receiptPath:
      typeof data.receiptPath === 'string' && data.receiptPath ? data.receiptPath : undefined,
    receiptFileName:
      typeof data.receiptFileName === 'string' && data.receiptFileName
        ? data.receiptFileName
        : undefined,
    receiptContentType:
      typeof data.receiptContentType === 'string' && data.receiptContentType
        ? data.receiptContentType
        : undefined,
    receiptSizeBytes:
      typeof data.receiptSizeBytes === 'number' ? data.receiptSizeBytes : undefined,
    transferRef:
      typeof data.transferRef === 'string' && data.transferRef ? data.transferRef : undefined,
    transferDate:
      typeof data.transferDate === 'string' && data.transferDate ? data.transferDate : undefined,
    reviewedBy:
      typeof data.reviewedBy === 'string' && data.reviewedBy ? data.reviewedBy : undefined,
    reviewedAtMs: data.reviewedAt ? toMs(data.reviewedAt) : undefined,
    reviewNote:
      typeof data.reviewNote === 'string' && data.reviewNote ? data.reviewNote : undefined,
    fareAmount: typeof data.fareAmount === 'number' ? data.fareAmount : undefined,
    commissionAmount:
      typeof data.commissionAmount === 'number' ? data.commissionAmount : undefined,
    taxAmount: typeof data.taxAmount === 'number' ? data.taxAmount : undefined,
    netEffect: typeof data.netEffect === 'number' ? data.netEffect : undefined,
    balanceAfter: typeof data.balanceAfter === 'number' ? data.balanceAfter : undefined,
    createdAtMs: ms,
  };
}

export async function recordCloudWalletTransaction(tx: {
  title: string;
  amount: number;
  type: 'topup' | 'topup_request' | 'ride' | 'driver_earning' | 'payout' | 'commission' | 'tax';
  dateLabel?: string;
  status?: WalletTransaction['status'];
  paymentMethod?: PaymentMethod;
  accountRef?: string;
  bankName?: string;
}): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const txId = `wtx_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const path = `walletTransactions/${txId}`;
  const payload: Record<string, unknown> = {
    ownerId: uid,
    title: clampStr(tx.title, 160) || 'Wallet Activity',
    amount: Math.min(500000, Math.max(-500000, Number(tx.amount) || 0)),
    type: tx.type,
    dateLabel: clampStr(tx.dateLabel ?? formatDateLabel(Date.now()), 40),
    createdAt: serverTimestamp(),
  };
  if (tx.status) payload.status = tx.status;
  if (tx.paymentMethod) payload.paymentMethod = tx.paymentMethod;
  if (tx.accountRef) payload.accountRef = clampStr(tx.accountRef, 60);
  if (tx.bankName) payload.bankName = clampStr(tx.bankName, 80);

  try {
    await setDoc(doc(db, 'walletTransactions', txId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export function subscribeMyWalletTransactions(
  uid: string,
  onData: (txns: WalletTransaction[]) => void
): () => void {
  const path = 'walletTransactions';
  const q = query(collection(db, path), where('ownerId', '==', uid), limit(80));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) =>
        mapWalletTransactionData(d.id, d.data() as Record<string, unknown>)
      );
      items.sort((a, b) => (b.createdAtMs ?? 0) - (a.createdAtMs ?? 0));
      onData(items);
    },
    (error) => reportFirestoreListenerError(error, OperationType.LIST, path)
  );
}

export function subscribeAllWalletTransactionsAdmin(
  onData: (txns: Array<WalletTransaction & { ownerId: string }>) => void
): () => void {
  const path = 'walletTransactions';
  return onSnapshot(
    query(collection(db, path), limit(100)),
    (snap) => {
      const items = snap.docs.map((d) => {
        const data = d.data() as Record<string, unknown>;
        return {
          ...mapWalletTransactionData(d.id, data),
          ownerId: String(data.ownerId ?? ''),
        };
      });
      items.sort((a, b) => (b.createdAtMs ?? 0) - (a.createdAtMs ?? 0));
      onData(items);
    },
    (error) => reportFirestoreListenerError(error, OperationType.LIST, path)
  );
}

// ---- Company Commission Ledger ----
export async function recordCloudCommissionEntry(
  entry: Omit<CompanyLedgerEntry, 'id' | 'date' | 'timestamp'>
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid || entry.commissionAmount <= 0) return;
  const entryId = `cl_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const path = `companyLedger/${entryId}`;
  try {
    await setDoc(doc(db, 'companyLedger', entryId), {
      driverId: uid,
      driverName: clampStr(entry.driverName, 100) || 'Driver',
      title: clampStr(entry.title, 140) || 'Ride Commission',
      grossFare: Math.min(500000, Math.max(1, Number(entry.grossFare) || 1)),
      commissionPct: Math.min(50, Math.max(0, Number(entry.commissionPct) || 0)),
      commissionAmount: Math.min(250000, Math.max(1, Number(entry.commissionAmount) || 1)),
      source: entry.source,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function recordCloudRide(ride: CompletedRide): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const rideId = `ride_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const path = `rides/${rideId}`;
  const payload = {
    ownerId: uid,
    driverName: clampStr(ride.driverName, 100),
    pickupName: clampStr(ride.pickupName, 120) || 'Pickup',
    dropName: clampStr(ride.dropName, 120) || 'Drop-off',
    cityId: clampStr(ride.cityId, 40) || 'arifwala',
    vehicleId: ride.vehicleId,
    distanceKm: Math.min(5000, Math.max(0, Number(ride.distanceKm) || 0)),
    offeredFare: Math.min(500000, Math.max(0, Number(ride.offeredFare || ride.agreedFare) || 0)),
    agreedFare: Math.min(500000, Math.max(0, Number(ride.agreedFare) || 0)),
    paymentMethod: ride.paymentMethod,
    status: ride.status,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  try {
    await Promise.all([
      setDoc(doc(db, 'rides', rideId), payload),
      setDoc(doc(db, 'bookings', rideId), payload),
    ]);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export function subscribeCompanyLedgerAdmin(
  onData: (entries: CompanyLedgerEntry[]) => void
): () => void {
  const path = 'companyLedger';
  return onSnapshot(
    query(collection(db, path), limit(100)),
    (snap) => {
      const items = snap.docs.map((d) => {
        const data = d.data();
        const ms = toMs(data.createdAt);
        return {
          id: d.id,
          title: String(data.title ?? 'Commission'),
          driverName: String(data.driverName ?? 'Driver'),
          grossFare: Number(data.grossFare ?? 0),
          commissionPct: Number(data.commissionPct ?? 10),
          commissionAmount: Number(data.commissionAmount ?? 0),
          source: (data.source ?? 'city_ride') as CompanyLedgerEntry['source'],
          date: formatDateLabel(ms),
          timestamp: ms,
        };
      });
      onData(items.sort((a, b) => b.timestamp - a.timestamp));
    },
    (error) => reportFirestoreListenerError(error, OperationType.LIST, path)
  );
}

// ---- Legacy / One-time Admin Fetch & Update Helpers ----
export async function fetchAllDriversForAdmin(): Promise<CloudDriverRecord[]> {
  const path = 'driverProfiles';
  try {
    const [profilesSnap, driversSnap] = await Promise.all([
      getDocs(query(collection(db, 'driverProfiles'), limit(100))),
      getDocs(query(collection(db, 'drivers'), limit(100))),
    ]);
    const map = new Map<string, CloudDriverRecord>();
    profilesSnap.docs.forEach((d) =>
      map.set(d.id, mapRawDriverDoc(d.id, d.data() as Record<string, unknown>, false))
    );
    driversSnap.docs.forEach((d) => {
      const mapped = mapRawDriverDoc(d.id, d.data() as Record<string, unknown>, true);
      const prev = map.get(d.id);
      map.set(
        d.id,
        prev
          ? {
              ...prev,
              ...mapped,
              hasPhoto: Boolean(mapped.hasPhoto || prev.hasPhoto),
              hasCnicFront: Boolean(mapped.hasCnicFront || prev.hasCnicFront),
              hasCnicBack: Boolean(mapped.hasCnicBack || prev.hasCnicBack),
              hasLicenseFront: Boolean(mapped.hasLicenseFront || prev.hasLicenseFront),
              hasLicenseBack: Boolean(mapped.hasLicenseBack || prev.hasLicenseBack),
              hasVehiclePhotoFront: Boolean(mapped.hasVehiclePhotoFront || prev.hasVehiclePhotoFront),
              hasVehiclePhotoSide: Boolean(mapped.hasVehiclePhotoSide || prev.hasVehiclePhotoSide),
              hasVehicleDocument: Boolean(mapped.hasVehicleDocument || prev.hasVehicleDocument),
              docsCount: Math.max(mapped.docsCount, prev.docsCount),
            }
          : mapped
      );
    });
    return Array.from(map.values()).sort((a, b) => b.updatedAtMs - a.updatedAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function adminUpdateDriverStatus(
  driverId: string,
  status: DriverRegistrationData['registrationStatus'],
  rejectionReason?: string
): Promise<void> {
  const path = `drivers/${driverId}`;
  const reasonVal = status === 'rejected' ? clampStr(rejectionReason || '', 300) : '';
  const profileRef = doc(db, 'driverProfiles', driverId);
  const driverRef = doc(db, 'drivers', driverId);
  const userRef = doc(db, 'users', driverId);

  try {
    const [profileSnap, driverSnap, userSnap] = await Promise.all([
      getDoc(profileRef),
      getDoc(driverRef),
      getDoc(userRef),
    ]);

    const pData = profileSnap.exists() ? (profileSnap.data() as Record<string, unknown>) : {};
    const dData = driverSnap.exists() ? (driverSnap.data() as Record<string, unknown>) : {};
    const mergedSource = { ...pData, ...dData };

    const batch = writeBatch(db);

    if (profileSnap.exists()) {
      batch.update(profileRef, {
        registrationStatus: status,
        rejectionReason: reasonVal,
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(profileRef, {
        ownerId: driverId,
        fullName: clampStr(String(mergedSource.fullName ?? ''), 100) || 'Driver',
        phone: clampStr(String(mergedSource.phone ?? ''), 32),
        email: clampStr(String(mergedSource.email ?? ''), 120),
        city: clampStr(String(mergedSource.city ?? ''), 60) || 'Arifwala',
        vehicleType: (mergedSource.vehicleType as DriverRegistrationData['vehicleType']) ?? 'mini',
        vehicleModel: clampStr(String(mergedSource.vehicleModel ?? ''), 80),
        plateNumber: clampStr(String(mergedSource.plateNumber ?? ''), 32),
        cnicNumber: clampStr(String(mergedSource.cnicNumber ?? ''), 32),
        licenseNumber: clampStr(String(mergedSource.licenseNumber ?? ''), 40),
        docsCount: Number(mergedSource.docsCount ?? 0),
        registrationStatus: status,
        rejectionReason: reasonVal,
        preferredPayment: (mergedSource.preferredPayment as CloudDriverRecord['preferredPayment']) ?? 'cash',
        intercityCities: Array.isArray(mergedSource.intercityCities)
          ? mergedSource.intercityCities.slice(0, 5)
          : ['Arifwala', 'Pakpattan', 'Sahiwal'],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    if (driverSnap.exists()) {
      const driverUpdate: Record<string, unknown> = {
        registrationStatus: status,
        rejectionReason: reasonVal,
        updatedAt: serverTimestamp(),
      };
      if (status !== 'verified') {
        driverUpdate.isOnline = false;
      }
      batch.update(driverRef, driverUpdate);
    } else {
      batch.set(driverRef, {
        uid: driverId,
        ownerId: driverId,
        fullName: clampStr(String(mergedSource.fullName ?? ''), 100) || 'Driver',
        phone: clampStr(String(mergedSource.phone ?? ''), 32),
        email: clampStr(String(mergedSource.email ?? ''), 120),
        city: clampStr(String(mergedSource.city ?? ''), 60) || 'Arifwala',
        vehicleType: (mergedSource.vehicleType as DriverRegistrationData['vehicleType']) ?? 'mini',
        vehicleModel: clampStr(String(mergedSource.vehicleModel ?? ''), 80),
        plateNumber: clampStr(String(mergedSource.plateNumber ?? ''), 32),
        cnicNumber: clampStr(String(mergedSource.cnicNumber ?? ''), 32),
        licenseNumber: clampStr(String(mergedSource.licenseNumber ?? ''), 40),
        docsCount: Number(mergedSource.docsCount ?? 0),
        registrationStatus: status,
        rejectionReason: reasonVal,
        isOnline: false,
        preferredPayment: (mergedSource.preferredPayment as CloudDriverRecord['preferredPayment']) ?? 'cash',
        intercityCities: Array.isArray(mergedSource.intercityCities)
          ? mergedSource.intercityCities.slice(0, 5)
          : ['Arifwala', 'Pakpattan', 'Sahiwal'],
        walletBalance: 0,
        rating: 5,
        tripsCount: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    if (userSnap.exists() && userSnap.data()?.role === 'driver') {
      const mappedUserStatus: CloudUserRecord['status'] =
        status === 'verified'
          ? 'verified'
          : status === 'rejected'
          ? 'rejected'
          : status === 'submitted'
          ? 'pending_approval'
          : 'active';
      batch.update(userRef, {
        status: mappedUserStatus,
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchAllCustomersForAdmin(): Promise<CloudCustomerRecord[]> {
  const path = 'customerProfiles';
  try {
    const snap = await getDocs(query(collection(db, path), limit(100)));
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        ownerId: String(data.ownerId ?? d.id),
        fullName: String(data.fullName ?? 'Customer'),
        phone: String(data.phone ?? ''),
        email: String(data.email ?? ''),
        cnicNumber: String(data.cnicNumber ?? ''),
        hasPhoto: Boolean(data.hasPhoto || data.livePhotoDocId),
        hasCnicFront: Boolean(data.hasCnicFront || data.cnicFrontDocId),
        hasCnicBack: Boolean(data.hasCnicBack || data.cnicBackDocId),
        cnicFrontDocId: typeof data.cnicFrontDocId === 'string' && data.cnicFrontDocId ? data.cnicFrontDocId : undefined,
        cnicBackDocId: typeof data.cnicBackDocId === 'string' && data.cnicBackDocId ? data.cnicBackDocId : undefined,
        livePhotoDocId: typeof data.livePhotoDocId === 'string' && data.livePhotoDocId ? data.livePhotoDocId : undefined,
        status: data.status ?? 'pending_approval',
        rejectionReason: typeof data.rejectionReason === 'string' && data.rejectionReason ? data.rejectionReason : undefined,
        updatedAtMs: toMs(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function adminUpdateCustomerStatus(
  customerId: string,
  status: CustomerProfile['status'],
  rejectionReason?: string
): Promise<void> {
  const path = `customerProfiles/${customerId}`;
  const reasonVal = status === 'rejected' ? clampStr(rejectionReason || '', 300) : '';
  try {
    await updateDoc(doc(db, 'customerProfiles', customerId), {
      status,
      rejectionReason: reasonVal,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchCompanyLedgerForAdmin(): Promise<CompanyLedgerEntry[]> {
  const path = 'companyLedger';
  try {
    const snap = await getDocs(query(collection(db, path), limit(100)));
    const items = snap.docs.map((d) => {
      const data = d.data();
      const ms = toMs(data.createdAt);
      return {
        id: d.id,
        title: String(data.title ?? 'Commission'),
        driverName: String(data.driverName ?? 'Driver'),
        grossFare: Number(data.grossFare ?? 0),
        commissionPct: Number(data.commissionPct ?? 10),
        commissionAmount: Number(data.commissionAmount ?? 0),
        source: (data.source ?? 'city_ride') as CompanyLedgerEntry['source'],
        date: formatDateLabel(ms),
        timestamp: ms,
      };
    });
    return items.sort((a, b) => b.timestamp - a.timestamp);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchRidesForAdmin(): Promise<CompletedRide[]> {
  const path = 'rides';
  try {
    const snap = await getDocs(query(collection(db, path), limit(100)));
    return snap.docs.map((d) => {
      const data = d.data();
      const ms = toMs(data.createdAt);
      return {
        id: d.id,
        vehicleId: data.vehicleId ?? 'mini',
        cityId: (data.cityId ?? 'arifwala') as CityId,
        pickupName: String(data.pickupName ?? ''),
        dropName: String(data.dropName ?? ''),
        pickupId: 'cloud',
        dropId: 'cloud',
        distanceKm: Number(data.distanceKm ?? 0),
        agreedFare: Number(data.agreedFare ?? 0),
        offeredFare: Number(data.offeredFare ?? data.agreedFare ?? 0),
        paymentMethod: data.paymentMethod ?? 'cash',
        driverName: String(data.driverName ?? 'Driver'),
        driverAvatar: '',
        vehicleModel: '',
        completedAt: ms,
        status: data.status === 'cancelled' ? 'cancelled' : 'completed',
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function addAdminEmailUid(
  targetUid: string,
  email: string,
  role: 'admin' | 'owner' = 'admin'
): Promise<void> {
  const path = `admins/${targetUid}`;
  try {
    await setDoc(doc(db, 'admins', targetUid), {
      uid: clampStr(targetUid, 128),
      email: clampStr(email, 160),
      role,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

// Explicit Admin seeding for shared Rasta Fleet Admin + BidDrive defaults
export async function seedSharedCollectionsIfEmpty(
  defaultSettings: AdminSettings
): Promise<void> {
  await saveCloudAdminSettings(defaultSettings);

  const defaultRideTypes: Array<Omit<RideTypeItem, 'updatedAtMs'>> = [
    {
      id: 'moto',
      name: 'Bike',
      subtitle: 'Beat traffic on two wheels',
      seats: '1 rider',
      category: 'city',
      baseFare: 80,
      perKmRate: 25,
      minFare: 120,
      active: true,
    },
    {
      id: 'auto',
      name: 'Auto Rickshaw',
      subtitle: 'Classic 3-wheeler ride',
      seats: '3 seats',
      category: 'city',
      baseFare: 120,
      perKmRate: 45,
      minFare: 180,
      active: true,
    },
    {
      id: 'mini',
      name: 'Economy',
      subtitle: 'Compact AC hatchback',
      seats: '4 seats',
      category: 'city',
      baseFare: 170,
      perKmRate: 72,
      minFare: 250,
      active: true,
    },
    {
      id: 'sedan',
      name: 'Comfort',
      subtitle: 'Spacious AC sedan',
      seats: '4 seats',
      category: 'city',
      baseFare: 220,
      perKmRate: 90,
      minFare: 350,
      active: true,
    },
    {
      id: 'intercity',
      name: 'City to City',
      subtitle: 'Outstation AC car',
      seats: '4–6 seats',
      category: 'intercity',
      baseFare: 1200,
      perKmRate: 36,
      minFare: 3200,
      active: true,
    },
    {
      id: 'freight',
      name: 'Freight & Couriers',
      subtitle: 'Loader pickup & parcel delivery',
      seats: '1,200 kg',
      category: 'freight',
      baseFare: 650,
      perKmRate: 85,
      minFare: 1100,
      active: true,
    },
  ];

  const defaultPaymentMethods: Array<Omit<PaymentMethodItem, 'updatedAtMs'>> = [
    { id: 'cash', label: 'Cash', hint: 'Pay driver in cash on arrival', enabled: true, sortOrder: 1 },
    { id: 'easypaisa', label: 'EasyPaisa', hint: 'Pay via EasyPaisa mobile wallet', enabled: true, sortOrder: 2 },
    { id: 'jazzcash', label: 'JazzCash', hint: 'Pay via JazzCash mobile wallet', enabled: true, sortOrder: 3 },
  ];

  await Promise.all([
    ...defaultRideTypes.map((rt) => saveRideType(rt)),
    ...defaultSettings.fareRates.map((fr) =>
      saveFareRule({
        id: `rule_${fr.vehicleId}`,
        vehicleId: fr.vehicleId,
        name: fr.name,
        baseFare: fr.baseFare,
        perKmRate: fr.perKmRate,
        minFare: fr.minFare,
        active: true,
      })
    ),
    ...defaultPaymentMethods.map((pm) => savePaymentMethod(pm)),
    saveCampaign({
      id: 'arifwala_launch',
      title: 'Arifwala Zero-Surge Rides',
      subtitle: 'Apna kiraya khud offer karein across Arifwala & Punjab',
      code: 'ARIFWALA10',
      discountPct: 10,
      active: true,
    }),
  ]);
}

// ---- In-App Support Tickets (/supportTickets) ----
export interface CloudSupportTicketMessage {
  id: string;
  sender: 'user' | 'support' | 'admin';
  text: string;
  timestamp: number;
  ticketRef?: string;
  topic?: string;
}

export interface CloudSupportTicket {
  id: string;
  ticketRef: string;
  ownerId: string;
  userName: string;
  userRole: 'customer' | 'driver';
  userEmail: string;
  topic: string;
  lastMessage: string;
  status: 'open' | 'resolved';
  messages: CloudSupportTicketMessage[];
  adminReply?: string;
  createdAtMs: number;
  updatedAtMs: number;
}

function parseSupportTicketDoc(
  d: { id: string; data: () => Record<string, unknown> }
): CloudSupportTicket {
  const data = d.data();
  const rawMsgs = Array.isArray(data.messages) ? data.messages : [];
  const messages: CloudSupportTicketMessage[] = rawMsgs
    .filter((m): m is Record<string, unknown> => typeof m === 'object' && m !== null)
    .map((m, idx) => ({
      id: String(m.id ?? `msg_${idx}`),
      sender:
        m.sender === 'admin' ? 'admin' : m.sender === 'support' ? 'support' : 'user',
      text: String(m.text ?? ''),
      timestamp: typeof m.timestamp === 'number' ? m.timestamp : Date.now(),
      ...(typeof m.ticketRef === 'string' && m.ticketRef ? { ticketRef: m.ticketRef } : {}),
      ...(typeof m.topic === 'string' && m.topic ? { topic: m.topic } : {}),
    }));

  return {
    id: d.id,
    ticketRef: String(data.ticketRef ?? d.id),
    ownerId: String(data.ownerId ?? ''),
    userName: String(data.userName ?? 'User'),
    userRole: data.userRole === 'driver' ? 'driver' : 'customer',
    userEmail: String(data.userEmail ?? ''),
    topic: String(data.topic ?? 'general'),
    lastMessage: String(data.lastMessage ?? ''),
    status: data.status === 'resolved' ? 'resolved' : 'open',
    messages,
    adminReply: typeof data.adminReply === 'string' ? data.adminReply : undefined,
    createdAtMs: toMs(data.createdAt),
    updatedAtMs: toMs(data.updatedAt),
  };
}

export async function upsertSupportTicket(params: {
  ticketId: string;
  ticketRef: string;
  userName: string;
  userRole: 'customer' | 'driver';
  userEmail?: string;
  topic: string;
  lastMessage: string;
  messages: CloudSupportTicketMessage[];
}): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const safeId = clampStr(params.ticketId, 128).replace(/[^a-zA-Z0-9_-]/g, '_');
  if (!safeId) return;
  const path = `supportTickets/${safeId}`;
  const boundedMsgs = params.messages.slice(-45).map((m) => ({
    id: clampStr(m.id, 64) || `m_${Date.now()}`,
    sender: m.sender,
    text: clampStr(m.text, 1000),
    timestamp: Number(m.timestamp) || Date.now(),
    ...(m.ticketRef ? { ticketRef: clampStr(m.ticketRef, 32) } : {}),
    ...(m.topic ? { topic: clampStr(m.topic, 64) } : {}),
  }));

  try {
    const ref = doc(db, 'supportTickets', safeId);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        userName: clampStr(params.userName, 100) || 'User',
        userRole: params.userRole,
        userEmail: clampStr(params.userEmail, 120),
        topic: clampStr(params.topic, 64) || 'general',
        lastMessage: clampStr(params.lastMessage, 500) || 'Support message',
        status: 'open',
        messages: boundedMsgs,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ticketRef: clampStr(params.ticketRef, 32) || 'SUP-100000',
        ownerId: uid,
        userName: clampStr(params.userName, 100) || 'User',
        userRole: params.userRole,
        userEmail: clampStr(params.userEmail, 120),
        topic: clampStr(params.topic, 64) || 'general',
        lastMessage: clampStr(params.lastMessage, 500) || 'Support message',
        status: 'open',
        messages: boundedMsgs,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    warnListenerOnce(error, OperationType.WRITE, path);
  }
}

export function subscribeMySupportTickets(
  ownerUid: string,
  onData: (tickets: CloudSupportTicket[]) => void
): () => void {
  const path = 'supportTickets';
  const q = query(collection(db, path), where('ownerId', '==', ownerUid), limit(15));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map(parseSupportTicketDoc);
      onData(list.sort((a, b) => b.updatedAtMs - a.updatedAtMs));
    },
    (error) => warnListenerOnce(error, OperationType.LIST, path)
  );
}

export function subscribeSupportTicketsAdmin(
  onData: (tickets: CloudSupportTicket[]) => void
): () => void {
  const path = 'supportTickets';
  return onSnapshot(
    query(collection(db, path), limit(80)),
    (snap) => {
      const list = snap.docs.map(parseSupportTicketDoc);
      onData(list.sort((a, b) => b.updatedAtMs - a.updatedAtMs));
    },
    (error) => reportFirestoreListenerError(error, OperationType.LIST, path)
  );
}

export async function adminReplySupportTicket(
  ticket: CloudSupportTicket,
  replyText: string,
  nextStatus: 'open' | 'resolved' = 'open'
): Promise<void> {
  const path = `supportTickets/${ticket.id}`;
  const trimmed = clampStr(replyText, 600);
  const nextMessages = trimmed
    ? [
        ...ticket.messages.slice(-44),
        {
          id: `adm_${Date.now()}`,
          sender: 'admin' as const,
          text: trimmed,
          timestamp: Date.now(),
          ticketRef: ticket.ticketRef,
        },
      ]
    : ticket.messages.slice(-45);

  try {
    await updateDoc(doc(db, 'supportTickets', ticket.id), {
      ...(trimmed ? { adminReply: trimmed, lastMessage: trimmed } : {}),
      messages: nextMessages,
      status: nextStatus,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
