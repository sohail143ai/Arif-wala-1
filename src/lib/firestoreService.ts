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
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  AdminFareRate,
  AdminSettings,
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
  RideTypeItem,
  VehicleId,
  WalletTransaction,
} from '../types/ride';
import {
  ALLOWED_ADMIN_EMAILS,
  OperationType,
  auth,
  db,
  handleFirestoreError,
  reportFirestoreListenerError,
} from './firebase';

export interface CloudDriverRecord {
  id: string;
  ownerId: string;
  fullName: string;
  phone: string;
  city: string;
  vehicleType: DriverRegistrationData['vehicleType'];
  vehicleModel: string;
  plateNumber: string;
  cnicNumber: string;
  licenseNumber: string;
  docsCount: number;
  registrationStatus: DriverRegistrationData['registrationStatus'] | 'suspended';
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
  photoDataUrl?: string;
  cnicFrontDataUrl?: string;
  cnicBackDataUrl?: string;
  status: CustomerProfile['status'];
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
  status: 'active' | 'unregistered' | 'pending_approval' | 'otp_sent' | 'verified' | 'suspended';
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

export function subscribeSettings(onData: (settings: AdminSettings) => void): () => void {
  const unsubGlobal = onSnapshot(
    doc(db, 'settings', 'global'),
    (snap) => {
      if (snap.exists()) {
        onData(parseAdminSettingsDoc(snap.data()));
      }
    },
    (error) => reportFirestoreListenerError(error, OperationType.GET, 'settings/global')
  );
  const unsubLegacy = onSnapshot(
    doc(db, 'appConfig', 'adminSettings'),
    (snap) => {
      if (snap.exists()) {
        onData(parseAdminSettingsDoc(snap.data()));
      }
    },
    (error) => reportFirestoreListenerError(error, OperationType.GET, 'appConfig/adminSettings')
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
        { vehicleId: 'moto' as VehicleId, name: 'Bike (Moto)', baseFare: 60, perKmRate: 18, minFare: 80 },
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

// ---- Shared Drivers & DriverProfiles Sync ----
export async function syncDriverProfileToCloud(
  profile: DriverRegistrationData,
  extra?: { isOnline?: boolean; walletBalance?: number; lat?: number; lng?: number; tripsCount?: number }
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const docs = profile.documents;
  const docsCount = [
    Boolean(docs.cnicFront && docs.cnicBack),
    Boolean(docs.licenseFront && docs.licenseBack),
    Boolean(docs.vehiclePhotoFront && docs.vehiclePhotoSide),
    Boolean(docs.vehicleDocument),
    Boolean(docs.liveSelfie),
  ].filter(Boolean).length;

  const pathProfile = `driverProfiles/${uid}`;
  try {
    const existingProfileSnap = await getDoc(doc(db, 'driverProfiles', uid));
    const existingDriverSnap = await getDoc(doc(db, 'drivers', uid));

    const isAlreadyVerified =
      (existingProfileSnap.exists() && existingProfileSnap.data().registrationStatus === 'verified') ||
      (existingDriverSnap.exists() && existingDriverSnap.data().registrationStatus === 'verified');

    const safeStatus: DriverRegistrationData['registrationStatus'] = isAlreadyVerified
      ? 'verified'
      : profile.registrationStatus === 'submitted'
      ? 'submitted'
      : 'draft';

    const commonProfile = {
      fullName: clampStr(profile.fullName, 100) || 'Driver',
      phone: clampStr(profile.phone, 32),
      city: clampStr(profile.city, 60) || 'Arifwala',
      vehicleType: profile.vehicleType,
      vehicleModel: clampStr(profile.vehicleModel, 80),
      plateNumber: clampStr(profile.plateNumber, 32),
      cnicNumber: clampStr(profile.cnicNumber, 32),
      licenseNumber: clampStr(profile.licenseNumber, 40),
      docsCount,
      registrationStatus: safeStatus,
      preferredPayment: profile.paymentAccounts?.preferredMethod ?? 'cash',
      intercityCities: (profile.intercityCities ?? ['Arifwala', 'Pakpattan', 'Sahiwal']).slice(0, 5),
      updatedAt: serverTimestamp(),
    };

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
      isOnline: extra?.isOnline ?? (existingDriverSnap.exists() ? Boolean(existingDriverSnap.data().isOnline) : true),
      walletBalance: Math.min(
        10000000,
        Math.max(0, Number(extra?.walletBalance ?? existingDriverSnap.data()?.walletBalance ?? 0) || 0)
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

export function subscribeDriversAdmin(onData: (drivers: CloudDriverRecord[]) => void): () => void {
  let fromDrivers: CloudDriverRecord[] = [];
  let fromProfiles: CloudDriverRecord[] = [];

  const emit = () => {
    const map = new Map<string, CloudDriverRecord>();
    fromProfiles.forEach((d) => map.set(d.id, d));
    fromDrivers.forEach((d) => {
      const prev = map.get(d.id);
      map.set(d.id, prev ? { ...prev, ...d } : d);
    });
    onData(Array.from(map.values()).sort((a, b) => b.updatedAtMs - a.updatedAtMs));
  };

  const unsubDrivers = onSnapshot(
    query(collection(db, 'drivers'), limit(100)),
    (snap) => {
      fromDrivers = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          ownerId: String(data.ownerId ?? d.id),
          fullName: String(data.fullName ?? 'Driver'),
          phone: String(data.phone ?? ''),
          city: String(data.city ?? 'Arifwala'),
          vehicleType: data.vehicleType ?? 'mini',
          vehicleModel: String(data.vehicleModel ?? ''),
          plateNumber: String(data.plateNumber ?? ''),
          cnicNumber: String(data.cnicNumber ?? ''),
          licenseNumber: String(data.licenseNumber ?? ''),
          docsCount: Number(data.docsCount ?? 0),
          registrationStatus: data.registrationStatus ?? 'draft',
          isOnline: Boolean(data.isOnline),
          preferredPayment: data.preferredPayment ?? 'cash',
          intercityCities: Array.isArray(data.intercityCities) ? data.intercityCities : [],
          walletBalance: Number(data.walletBalance ?? 0),
          rating: Number(data.rating ?? 5),
          tripsCount: Number(data.tripsCount ?? 0),
          lat: typeof data.lat === 'number' ? data.lat : undefined,
          lng: typeof data.lng === 'number' ? data.lng : undefined,
          updatedAtMs: toMs(data.updatedAt),
        };
      });
      emit();
    },
    (error) => reportFirestoreListenerError(error, OperationType.LIST, 'drivers')
  );

  const unsubProfiles = onSnapshot(
    query(collection(db, 'driverProfiles'), limit(100)),
    (snap) => {
      fromProfiles = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          ownerId: String(data.ownerId ?? d.id),
          fullName: String(data.fullName ?? 'Driver'),
          phone: String(data.phone ?? ''),
          city: String(data.city ?? 'Arifwala'),
          vehicleType: data.vehicleType ?? 'mini',
          vehicleModel: String(data.vehicleModel ?? ''),
          plateNumber: String(data.plateNumber ?? ''),
          cnicNumber: String(data.cnicNumber ?? ''),
          licenseNumber: String(data.licenseNumber ?? ''),
          docsCount: Number(data.docsCount ?? 0),
          registrationStatus: data.registrationStatus ?? 'draft',
          isOnline: false,
          preferredPayment: data.preferredPayment ?? 'cash',
          intercityCities: Array.isArray(data.intercityCities) ? data.intercityCities : [],
          walletBalance: 0,
          rating: 5,
          tripsCount: 0,
          docs: (data.documents as Partial<Record<DriverDocumentKey, string>>) || undefined,
          updatedAtMs: toMs(data.updatedAt),
        };
      });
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
    const baseData = {
      fullName: clampStr(profile.fullName, 100) || 'Customer',
      phone: clampStr(profile.phone, 32),
      email: clampStr(profile.email, 120),
      cnicNumber: clampStr(profile.cnicNumber, 32),
      hasPhoto: Boolean(profile.photoDataUrl),
      hasCnicFront: Boolean(profile.cnicFrontDataUrl),
      hasCnicBack: Boolean(profile.cnicBackDataUrl),
      status: 'pending_approval' as const,
      updatedAt: serverTimestamp(),
    };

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
          hasPhoto: Boolean(data.hasPhoto),
          hasCnicFront: Boolean(data.hasCnicFront),
          hasCnicBack: Boolean(data.hasCnicBack),
          status: (data.status ?? 'pending_approval') as CustomerProfile['status'],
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
      status: (d.status as CustomerProfile['status']) ?? 'unregistered',
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function fetchMyDriverProfile(): Promise<Partial<DriverRegistrationData> | null> {
  const uid = auth.currentUser?.uid;
  if (!uid) return null;
  const path = `driverProfiles/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'driverProfiles', uid));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      fullName: String(d.fullName ?? ''),
      phone: String(d.phone ?? ''),
      city: String(d.city ?? 'Arifwala'),
      vehicleType: (d.vehicleType as DriverRegistrationData['vehicleType']) ?? 'mini',
      vehicleModel: String(d.vehicleModel ?? ''),
      plateNumber: String(d.plateNumber ?? ''),
      cnicNumber: String(d.cnicNumber ?? ''),
      licenseNumber: String(d.licenseNumber ?? ''),
      registrationStatus:
        (d.registrationStatus as DriverRegistrationData['registrationStatus']) ?? 'draft',
      intercityCities: Array.isArray(d.intercityCities) ? d.intercityCities : undefined,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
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

  const payload: Record<string, unknown> = {
    ownerId: uid,
    passengerId: uid,
    riderName: clampStr(params.riderName, 100) || 'Passenger',
    pickupName: clampStr(params.pickupName, 120) || 'Pickup',
    dropName: clampStr(params.dropName, 120) || 'Drop-off',
    cityId: clampStr(params.cityId, 40) || 'arifwala',
    vehicleId: params.vehicleId,
    distanceKm: Math.min(5000, Math.max(0, Number(params.distanceKm) || 0)),
    offeredFare: Math.min(500000, Math.max(0, Number(params.offeredFare) || 0)),
    agreedFare: Math.min(
      500000,
      Math.max(0, Number(params.agreedFare ?? params.offeredFare) || 0)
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
          const data = d.data();
          const ms = toMs(data.createdAt);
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
      claimedFare: Math.min(500000, Math.max(10, Number(params.claimedFare) || 50)),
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
export function subscribeFareRules(onData: (rules: FareRuleItem[]) => void): () => void {
  const path = 'fareRules';
  return onSnapshot(
    query(collection(db, path), limit(30)),
    (snap) => {
      onData(
        snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            vehicleId: (data.vehicleId ?? 'mini') as VehicleId,
            name: String(data.name ?? d.id),
            baseFare: Number(data.baseFare ?? 100),
            perKmRate: Number(data.perKmRate ?? 30),
            minFare: Number(data.minFare ?? 150),
            active: data.active !== false,
            updatedAtMs: toMs(data.updatedAt),
          };
        })
      );
    },
    (error) => reportFirestoreListenerError(error, OperationType.LIST, path)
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

export function subscribeRideTypes(onData: (types: RideTypeItem[]) => void): () => void {
  const path = 'rideTypes';
  return onSnapshot(
    query(collection(db, path), limit(30)),
    (snap) => {
      onData(
        snap.docs.map((d) => {
          const data = d.data();
          return {
            id: (data.id ?? d.id) as VehicleId,
            name: String(data.name ?? d.id),
            subtitle: String(data.subtitle ?? ''),
            seats: String(data.seats ?? '4 seats'),
            category: (data.category ?? 'city') as RideTypeItem['category'],
            baseFare: Number(data.baseFare ?? 100),
            perKmRate: Number(data.perKmRate ?? 30),
            minFare: Number(data.minFare ?? 150),
            active: data.active !== false,
            updatedAtMs: toMs(data.updatedAt),
          };
        })
      );
    },
    (error) => reportFirestoreListenerError(error, OperationType.LIST, path)
  );
}

export async function saveRideType(item: Omit<RideTypeItem, 'updatedAtMs'>): Promise<void> {
  const path = `rideTypes/${item.id}`;
  try {
    await setDoc(doc(db, 'rideTypes', item.id), {
      id: item.id,
      name: clampStr(item.name, 80) || item.id,
      subtitle: clampStr(item.subtitle, 160),
      seats: clampStr(item.seats, 40) || '4 seats',
      category: item.category,
      baseFare: Math.min(50000, Math.max(0, Number(item.baseFare) || 0)),
      perKmRate: Math.min(5000, Math.max(0, Number(item.perKmRate) || 0)),
      minFare: Math.min(50000, Math.max(0, Number(item.minFare) || 0)),
      active: item.active !== false,
      updatedAt: serverTimestamp(),
    });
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

export function subscribePaymentMethods(
  onData: (methods: PaymentMethodItem[]) => void
): () => void {
  const path = 'paymentMethods';
  return onSnapshot(
    query(collection(db, path), limit(30)),
    (snap) => {
      const list = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: String(data.id ?? d.id),
          label: String(data.label ?? d.id),
          hint: String(data.hint ?? ''),
          enabled: data.enabled !== false,
          sortOrder: Number(data.sortOrder ?? 0),
          updatedAtMs: toMs(data.updatedAt),
        };
      });
      onData(list.sort((a, b) => a.sortOrder - b.sortOrder));
    },
    (error) => reportFirestoreListenerError(error, OperationType.LIST, path)
  );
}

export async function savePaymentMethod(
  method: Omit<PaymentMethodItem, 'updatedAtMs'>
): Promise<void> {
  const path = `paymentMethods/${method.id}`;
  try {
    await setDoc(doc(db, 'paymentMethods', method.id), {
      id: clampStr(method.id, 40),
      label: clampStr(method.label, 60) || method.id,
      hint: clampStr(method.hint, 160),
      enabled: method.enabled !== false,
      sortOrder: Math.min(100, Math.max(0, Math.round(method.sortOrder || 0))),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// ---- Wallet Transactions (/walletTransactions) ----
export async function recordCloudWalletTransaction(tx: {
  title: string;
  amount: number;
  type: 'topup' | 'ride' | 'driver_earning' | 'payout' | 'commission';
  dateLabel?: string;
}): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const txId = `wtx_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const path = `walletTransactions/${txId}`;
  try {
    await setDoc(doc(db, 'walletTransactions', txId), {
      ownerId: uid,
      title: clampStr(tx.title, 160) || 'Wallet Activity',
      amount: Math.min(500000, Math.max(-500000, Number(tx.amount) || 0)),
      type: tx.type,
      dateLabel: clampStr(tx.dateLabel ?? formatDateLabel(Date.now()), 40),
      createdAt: serverTimestamp(),
    });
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
      const items = snap.docs.map((d) => {
        const data = d.data();
        const ms = toMs(data.createdAt);
        const rawType = String(data.type ?? 'ride');
        const safeType: WalletTransaction['type'] =
          rawType === 'topup'
            ? 'topup'
            : rawType === 'driver_earning'
            ? 'driver_earning'
            : 'ride';
        return {
          id: d.id,
          title: String(data.title ?? 'Transaction'),
          date: String(data.dateLabel ?? formatDateLabel(ms)),
          amount: Number(data.amount ?? 0),
          type: safeType,
          _ms: ms,
        };
      });
      items.sort((a, b) => b._ms - a._ms);
      onData(items.map(({ _ms: _, ...rest }) => rest));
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
        const data = d.data();
        const ms = toMs(data.createdAt);
        const rawType = String(data.type ?? 'ride');
        const safeType: WalletTransaction['type'] =
          rawType === 'topup'
            ? 'topup'
            : rawType === 'driver_earning'
            ? 'driver_earning'
            : 'ride';
        return {
          id: d.id,
          ownerId: String(data.ownerId ?? ''),
          title: String(data.title ?? 'Transaction'),
          date: String(data.dateLabel ?? formatDateLabel(ms)),
          amount: Number(data.amount ?? 0),
          type: safeType,
          _ms: ms,
        };
      });
      items.sort((a, b) => b._ms - a._ms);
      onData(items.map(({ _ms: _, ...rest }) => rest));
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
    const snap = await getDocs(query(collection(db, path), limit(100)));
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        ownerId: String(data.ownerId ?? d.id),
        fullName: String(data.fullName ?? 'Driver'),
        phone: String(data.phone ?? ''),
        city: String(data.city ?? 'Arifwala'),
        vehicleType: data.vehicleType ?? 'mini',
        vehicleModel: String(data.vehicleModel ?? ''),
        plateNumber: String(data.plateNumber ?? ''),
        cnicNumber: String(data.cnicNumber ?? ''),
        licenseNumber: String(data.licenseNumber ?? ''),
        docsCount: Number(data.docsCount ?? 0),
        registrationStatus: data.registrationStatus ?? 'draft',
        isOnline: Boolean(data.isOnline),
        preferredPayment: data.preferredPayment ?? 'cash',
        intercityCities: Array.isArray(data.intercityCities) ? data.intercityCities : [],
        walletBalance: Number(data.walletBalance ?? 0),
        rating: Number(data.rating ?? 5),
        tripsCount: Number(data.tripsCount ?? 0),
        docs: (data.documents as Partial<Record<DriverDocumentKey, string>>) || undefined,
        updatedAtMs: toMs(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function adminUpdateDriverStatus(
  driverId: string,
  status: DriverRegistrationData['registrationStatus']
): Promise<void> {
  const path = `driverProfiles/${driverId}`;
  try {
    await updateDoc(doc(db, 'driverProfiles', driverId), {
      registrationStatus: status,
      updatedAt: serverTimestamp(),
    }).catch(() => {});
    await updateDoc(doc(db, 'drivers', driverId), {
      registrationStatus: status,
      updatedAt: serverTimestamp(),
    }).catch(() => {});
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
        hasPhoto: Boolean(data.hasPhoto),
        hasCnicFront: Boolean(data.hasCnicFront),
        hasCnicBack: Boolean(data.hasCnicBack),
        status: data.status ?? 'pending_approval',
        updatedAtMs: toMs(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function adminUpdateCustomerStatus(
  customerId: string,
  status: CustomerProfile['status']
): Promise<void> {
  const path = `customerProfiles/${customerId}`;
  try {
    await updateDoc(doc(db, 'customerProfiles', customerId), {
      status,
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
      name: 'Moto Bike',
      subtitle: 'Quick 2-wheeler city rides',
      seats: '1 rider',
      category: 'city',
      baseFare: 45,
      perKmRate: 16,
      minFare: 70,
      active: true,
    },
    {
      id: 'auto',
      name: 'Auto Rickshaw',
      subtitle: 'Open 3-wheeler across Arifwala',
      seats: '3 seats',
      category: 'city',
      baseFare: 70,
      perKmRate: 24,
      minFare: 110,
      active: true,
    },
    {
      id: 'mini',
      name: 'City Ride Mini',
      subtitle: 'Compact AC car',
      seats: '4 seats',
      category: 'city',
      baseFare: 120,
      perKmRate: 38,
      minFare: 180,
      active: true,
    },
    {
      id: 'sedan',
      name: 'Ride AC Sedan',
      subtitle: 'Spacious family AC sedan',
      seats: '4 seats',
      category: 'city',
      baseFare: 180,
      perKmRate: 48,
      minFare: 260,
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
    { id: 'bank', label: 'Bank Transfer', hint: 'IBAN or direct bank transfer', enabled: true, sortOrder: 4 },
    { id: 'wallet', label: 'Ride Wallet', hint: 'Use BidDrive Arifwala Wallet credit', enabled: true, sortOrder: 5 },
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
