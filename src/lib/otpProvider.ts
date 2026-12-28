import { OTP_EXPIRY_SECONDS, OTP_MAX_ATTEMPTS } from '../utils/customerPolicy';

/**
 * Free Gmail / Email-only OTP provider integration layer.
 *
 * Policy: OTP delivery uses FREE email ONLY to the customer's mandatory
 * `@gmail.com` address. No paid SMS or WhatsApp OTP channels are used.
 * The customer's Pakistani mobile number is kept strictly as a contact and
 * identity field.
 *
 * IMPORTANT: No email/SMTP backend credentials are configured in this preview
 * environment. This module MUST NOT fake successful delivery or generate/expose
 * any OTP code in the browser client.
 *
 * TODO (Free Server-Side Email Setup Required for Production):
 * Implement two server-side proxy routes in `server.ts` (never expose SMTP
 * passwords or API keys in client-side `VITE_*` variables):
 *   1. POST /api/otp/send
 *      - Accepts: {
 *          email: string,
 *          channel: 'email',
 *          purpose: 'customer_signup' | 'customer_gmail_gate'
 *        }
 *      - Validates `email` ends with `@gmail.com`.
 *      - Generates a cryptographically random 6-digit OTP on the server ONLY,
 *        stores a salted hash with TTL = 180 seconds (3 minutes) and
 *        maxAttempts = 5 in a protected server-side store (or Redis).
 *      - Rate-limits sends by email address and IP address.
 *      - Sends the OTP using a FREE email method:
 *          * Option A — Free Gmail SMTP (with a Google App Password):
 *              SMTP_HOST=smtp.gmail.com
 *              SMTP_PORT=465
 *              SMTP_USER=your-sender@gmail.com
 *              SMTP_PASS=your-16-char-google-app-password
 *              EMAIL_FROM_ADDRESS=your-sender@gmail.com
 *          * Option B — Free-tier transactional email API (e.g. Resend / Brevo):
 *              EMAIL_PROVIDER=resend (or brevo)
 *              EMAIL_API_KEY=your-free-tier-api-key
 *              EMAIL_FROM_ADDRESS=no-reply@your-verified-domain
 *      - Returns: {
 *          configured: true,
 *          email: string,
 *          channel: 'email',
 *          emailQueued: true,
 *          expiresInSeconds: 180,
 *          maxAttempts: 5,
 *          requestId: string,
 *          statusMessage: 'OTP sent to your Gmail.'
 *        }
 *
 *   2. POST /api/otp/verify
 *      - Accepts: { requestId?: string, email: string, code: string }
 *      - Checks expiration (<= 180s), max attempts (<= 5), and constant-time
 *        hash match on the server.
 *      - Returns: {
 *          configured: true,
 *          verified: boolean,
 *          attemptsRemaining?: number,
 *          statusMessage: string
 *        }
 */

export type OtpChannel = 'email';
export type OtpPurpose = 'customer_signup' | 'customer_gmail_gate';

export interface EmailOtpDispatchResult {
  configured: boolean;
  email: string;
  channel: OtpChannel;
  emailQueued: boolean;
  expiresInSeconds: number;
  maxAttempts: number;
  requestId?: string;
  statusMessage: string;
}

export interface EmailOtpVerifyResult {
  configured: boolean;
  verified: boolean;
  attemptsRemaining?: number;
  statusMessage: string;
}

const OTP_API_BASE = ''; // TODO: Configure server-side /api/otp/* endpoints when backend is added

export function isOtpProviderConfigured(): boolean {
  // No free Gmail SMTP / email API backend is wired up in this preview build.
  return Boolean(OTP_API_BASE);
}

/**
 * Requests FREE email-only 6-digit OTP delivery to the customer's `@gmail.com` address.
 * Returns honest `configured: false` status when no backend email route exists.
 */
export async function requestEmailCustomerOtp(
  rawEmail: string,
  purpose: OtpPurpose = 'customer_signup'
): Promise<EmailOtpDispatchResult> {
  const email = rawEmail.trim().toLowerCase();

  if (!isOtpProviderConfigured()) {
    return {
      configured: false,
      email,
      channel: 'email',
      emailQueued: false,
      expiresInSeconds: OTP_EXPIRY_SECONDS,
      maxAttempts: OTP_MAX_ATTEMPTS,
      statusMessage: `Free Gmail OTP backend not configured yet. Configure server-side Gmail SMTP (App Password) or a free-tier email API route to send a real 6-digit OTP to ${email}.`,
    };
  }

  // TODO: Replace with real fetch to POST /api/otp/send once backend routes exist.
  const res = await fetch(`${OTP_API_BASE}/api/otp/send`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email,
      channel: 'email',
      purpose,
    }),
  });
  if (!res.ok) {
    throw new Error('Could not send OTP to your Gmail address. Please try again.');
  }
  return (await res.json()) as EmailOtpDispatchResult;
}

/**
 * Verifies a 6-digit Gmail OTP code against the server-side OTP backend.
 * Never accepts a client-side or hardcoded OTP code.
 */
export async function verifyEmailCustomerOtp(
  rawEmail: string,
  code: string,
  requestId?: string
): Promise<EmailOtpVerifyResult> {
  const email = rawEmail.trim().toLowerCase();
  const cleanCode = code.replace(/\D/g, '');

  if (cleanCode.length !== 6) {
    return {
      configured: isOtpProviderConfigured(),
      verified: false,
      statusMessage: 'Please enter the 6-digit OTP code from your Gmail.',
    };
  }

  if (!isOtpProviderConfigured()) {
    return {
      configured: false,
      verified: false,
      statusMessage:
        'Free Gmail OTP backend not configured — real server-side email verification is required before this code can be verified.',
    };
  }

  // TODO: Replace with real fetch to POST /api/otp/verify once backend routes exist.
  const res = await fetch(`${OTP_API_BASE}/api/otp/verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      requestId,
      email,
      code: cleanCode,
    }),
  });
  if (!res.ok) {
    let payload: { statusMessage?: string; attemptsRemaining?: number } | null = null;
    try {
      payload = (await res.json()) as {
        statusMessage?: string;
        attemptsRemaining?: number;
      };
    } catch {
      payload = null;
    }
    return {
      configured: true,
      verified: false,
      attemptsRemaining: payload?.attemptsRemaining,
      statusMessage:
        payload?.statusMessage || 'Invalid or expired Gmail OTP code. Please try again.',
    };
  }
  return (await res.json()) as EmailOtpVerifyResult;
}

/**
 * Live customer signup photo upload integration point.
 *
 * TODO (Cloud Storage Backend Required for Production):
 * Firebase Storage bucket / upload credentials are NOT configured in this
 * preview environment. Do NOT fake a cloud upload URL or store large raw base64
 * images in Firestore documents (1 MiB limit).
 * Once Firebase Storage (or S3/GCS signed upload URLs) is configured:
 *   - Upload the compressed JPEG Blob to `customerLivePhotos/{uid}/signup.jpg`
 *   - Save only the returned HTTPS URL (`photoUrl`) in `customerProfiles/{uid}`
 */
export async function uploadCustomerLivePhotoStub(
  _dataUrl: string
): Promise<{ uploaded: boolean; url: string | null; note: string }> {
  return {
    uploaded: false,
    url: null,
    note: 'Photo storage backend not configured — live photo is kept locally in preview state only.',
  };
}

/**
 * Admin-only CNIC Card Front / Back image upload integration point.
 *
 * TODO (Cloud Storage Backend Required for Production):
 * Firebase Storage bucket / upload credentials are NOT configured in this
 * preview environment. Do NOT fake a cloud upload URL or store raw base64
 * CNIC images inside Firestore documents (1 MiB limit / PII isolation).
 * Once Firebase Storage (or signed S3/GCS upload URLs) is configured:
 *   - Upload compressed JPEG Blob to `adminVerification/{uid}/cnicFront.jpg`
 *     or `adminVerification/{uid}/cnicBack.jpg`
 *   - Restrict Storage rules strictly: owner can write on signup, ONLY admins
 *     can read/get/list (never drivers, other customers, or public URLs)
 *   - Store only the returned restricted reference (`cnicFrontImage`,
 *     `cnicBackImage`) in `/adminVerification/{uid}`
 */
export async function uploadCustomerCnicImageStub(
  slot: 'front' | 'back',
  _dataUrl: string
): Promise<{ uploaded: boolean; url: string | null; note: string }> {
  return {
    uploaded: false,
    url: null,
    note: `CNIC ${slot} cloud storage not configured — kept locally in preview state only for admin-only review.`,
  };
}
