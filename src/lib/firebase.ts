import { initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  getAuth,
  signInWithPopup,
  signOut, RecaptchaVerifier, signInWithPhoneNumber, type ConfirmationResult,
} from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore, addDoc, collection, serverTimestamp,
} from 'firebase/firestore';
import { getStorage } from 'firebase/storage';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);

// CRITICAL: pass explicit firestoreDatabaseId (never rely on default)
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const storage = getStorage(app);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider(); export type OtpChannel = 'whatsapp' | 'sms'; export function normalizePkPhone(phone: string): string { const d = phone.replace(/[^0-9]/g, ''); if (d.startsWith('92')) return '+' + d; if (d.startsWith('0')) return '+92' + d.slice(1); return '+92' + d; } let smsVerifier: RecaptchaVerifier | null = null; export async function sendSmsOtp(phone: string, containerId: string): Promise<ConfirmationResult> { const e164 = normalizePkPhone(phone); if (!smsVerifier) smsVerifier = new RecaptchaVerifier(auth, containerId, { size: 'invisible' }); return signInWithPhoneNumber(auth, e164, smsVerifier); } export async function verifySmsOtp(confirmation: ConfirmationResult, code: string) { return confirmation.confirm(code); } export async function sendWhatsAppOtp(phone: string): Promise<string> { const e164 = normalizePkPhone(phone); const ref = await addDoc(collection(db, 'otpRequests'), { phone: e164, channel: 'whatsapp', status: 'pending', purpose: 'login', createdAt: serverTimestamp() }); return ref.id; } export async function sendOtpWithFallback(phone: string, preferred: OtpChannel, containerId: string): Promise<{ channel: OtpChannel; confirmation?: ConfirmationResult; requestId?: string }> { const order: OtpChannel[] = preferred === 'whatsapp' ? ['whatsapp', 'sms'] : ['sms', 'whatsapp']; let lastError: unknown = null; for (const channel of order) { try { if (channel === 'sms') return { channel, confirmation: await sendSmsOtp(phone, containerId) }; return { channel, requestId: await sendWhatsAppOtp(phone) }; } catch (err) { lastError = err; } } throw lastError; }

export const BOOTSTRAPPED_ADMIN_EMAIL = 'sohail81467153@gmail.com';
export const SECONDARY_ADMIN_EMAIL = 'amir81467153@gmail.com';
export const ALLOWED_ADMIN_EMAILS = [
  'sohail81467153@gmail.com',
  'amir81467153@gmail.com',
];
export const FIREBASE_PROJECT_ID = firebaseConfig.projectId;
export const FIRESTORE_DATABASE_ID = firebaseConfig.firestoreDatabaseId;

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: Array<{
      providerId?: string | null;
      email?: string | null;
    }>;
  };
}

export function reportFirestoreListenerError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): void {
  const errMsg = error instanceof Error ? error.message : String(error);
  console.warn(`Firestore listener notice (${operationType} ${path ?? ''}):`, errMsg);
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.warn('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'appConfig', 'serverStatus'));
    return true;
  } catch (error) {
    const code =
      typeof error === 'object' && error !== null && 'code' in error
        ? String((error as { code?: unknown }).code ?? '').toLowerCase()
        : '';
    const msg = (error instanceof Error ? error.message : String(error)).toLowerCase();
    if (
      code === 'unavailable' ||
      msg.includes('the client is offline') ||
      (typeof navigator !== 'undefined' && !navigator.onLine)
    ) {
      console.warn('Firestore client is offline.');
      return false;
    }
    return true; // Server reachable even if document does not exist or rules restrict read
  }
}

export async function signInWithGoogle() {
  return signInWithPopup(auth, googleProvider);
}

export async function signOutFirebase() {
  return signOut(auth);
}
