import {
  Timestamp,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  AdminSettings,
  CompanyLedgerEntry,
  CompletedRide,
  CustomerProfile,
  DriverDocumentKey,
  DriverRegistrationData,
} from '../types/ride';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  OperationType,
  auth,
  db,
  handleFirestoreError,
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
  registrationStatus: DriverRegistrationData['registrationStatus'];
  preferredPayment: 'easypaisa' | 'jazzcash' | 'cash' | 'bank';
  intercityCities: string[];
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

function clampStr(val: string | undefined, maxLen: number): string {
  return (val ?? '').trim().slice(0, maxLen);
}

function toMs(ts: unknown): number {
  if (ts instanceof Timestamp) return ts.toMillis();
  return Date.now();
}

export async function checkIsAdminUser(uid: string, email?: string | null, emailVerified?: boolean): Promise<boolean> {
  if (!uid || !emailVerified) return false;
  if (email && email.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()) {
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
  const path = 'appConfig/adminSettings';
  try {
    const snap = await getDoc(doc(db, 'appConfig', 'adminSettings'));
    if (!snap.exists()) return null;
    const d = snap.data();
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
      fareRates: Array.isArray(d.fareRates) ? d.fareRates : [],
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveCloudAdminSettings(settings: AdminSettings): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Sign in with Admin Google account first');
  const path = 'appConfig/adminSettings';
  try {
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
      fareRates: settings.fareRates.slice(0, 12),
      updatedBy: uid,
      updatedAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'appConfig', 'adminSettings'), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function syncDriverProfileToCloud(profile: DriverRegistrationData): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const path = `driverProfiles/${uid}`;
  const docs = profile.documents;
  const docsCount = [
    Boolean(docs.cnicFront && docs.cnicBack),
    Boolean(docs.licenseFront && docs.licenseBack),
    Boolean(docs.vehiclePhotoFront && docs.vehiclePhotoSide),
    Boolean(docs.vehicleDocument),
    Boolean(docs.liveSelfie),
  ].filter(Boolean).length;

  try {
    const existingSnap = await getDoc(doc(db, 'driverProfiles', uid));
    const safeStatus: DriverRegistrationData['registrationStatus'] =
      profile.registrationStatus === 'submitted' ? 'submitted' : 'draft';
    const common = {
      fullName: clampStr(profile.fullName, 100) || 'Driver',
      phone: clampStr(profile.phone, 32),
      city: clampStr(profile.city, 60) || 'Arifwala',
      vehicleType: profile.vehicleType,
      vehicleModel: clampStr(profile.vehicleModel, 80),
      plateNumber: clampStr(profile.plateNumber, 32),
      cnicNumber: clampStr(profile.cnicNumber, 32),
      licenseNumber: clampStr(profile.licenseNumber, 40),
      docsCount,
      registrationStatus: existingSnap.exists() && existingSnap.data().registrationStatus === 'verified'
        ? 'verified'
        : safeStatus,
      preferredPayment: profile.paymentAccounts?.preferredMethod ?? 'cash',
      intercityCities: (profile.intercityCities ?? ['Arifwala', 'Pakpattan', 'Sahiwal']).slice(0, 5),
      updatedAt: serverTimestamp(),
    };

    if (existingSnap.exists()) {
      await updateDoc(doc(db, 'driverProfiles', uid), common);
    } else {
      await setDoc(doc(db, 'driverProfiles', uid), {
        ownerId: uid,
        ...common,
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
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
      registrationStatus: (d.registrationStatus as DriverRegistrationData['registrationStatus']) ?? 'draft',
      intercityCities: Array.isArray(d.intercityCities) ? d.intercityCities : undefined,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function recordCloudCommissionEntry(entry: Omit<CompanyLedgerEntry, 'id' | 'date' | 'timestamp'>): Promise<void> {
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
  try {
    await setDoc(doc(db, 'rides', rideId), {
      ownerId: uid,
      driverName: clampStr(ride.driverName, 100),
      pickupName: clampStr(ride.pickupName, 120) || 'Pickup',
      dropName: clampStr(ride.dropName, 120) || 'Drop-off',
      vehicleId: ride.vehicleId,
      distanceKm: Math.min(5000, Math.max(0, Number(ride.distanceKm) || 0)),
      agreedFare: Math.min(500000, Math.max(0, Number(ride.agreedFare) || 0)),
      paymentMethod: ride.paymentMethod,
      status: ride.status,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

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
        preferredPayment: data.preferredPayment ?? 'cash',
        intercityCities: Array.isArray(data.intercityCities) ? data.intercityCities : [],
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
    });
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
        photoDataUrl: data.photoDataUrl ? String(data.photoDataUrl) : undefined,
        cnicFrontDataUrl: data.cnicFrontDataUrl ? String(data.cnicFrontDataUrl) : undefined,
        cnicBackDataUrl: data.cnicBackDataUrl ? String(data.cnicBackDataUrl) : undefined,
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
        date: new Date(ms).toLocaleDateString('en-PK', {
          day: 'numeric',
          month: 'short',
        }),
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
        cityId: 'arifwala',
        pickupName: String(data.pickupName ?? ''),
        dropName: String(data.dropName ?? ''),
        pickupId: 'cloud',
        dropId: 'cloud',
        distanceKm: Number(data.distanceKm ?? 0),
        agreedFare: Number(data.agreedFare ?? 0),
        offeredFare: Number(data.agreedFare ?? 0),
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

export async function addAdminEmailUid(targetUid: string, email: string, role: 'admin' | 'owner' = 'admin'): Promise<void> {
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
