/**
 * Customer signup & account policy validators (Arifwala PK).
 * Shared across AuthGateScreen (new customer registration),
 * CustomerSignUpPanel (in-app customer verification),
 * and CustomerGmailGate (existing logged-in customer Gmail requirement).
 */

export const PAKISTAN_MOBILE_REGEX = /^(?:\+92|0092|92|0)?3\d{9}$/;
export const CNIC_FORMAT_REGEX = /^\d{5}-\d{7}-\d$/;
export const GMAIL_REGEX = /^[a-zA-Z0-9._%+-]+@gmail\.com$/i;
export const OTP_EXPIRY_SECONDS = 180; // 3 minutes (03:00)
export const OTP_MAX_ATTEMPTS = 5;

export interface CustomerSignupValidationInput {
  fullName: string;
  phone: string;
  cnicNumber: string;
  email: string;
  livePhotoDataUrl?: string;
  requireLivePhoto?: boolean;
  livePhotoConfirmed?: boolean;
  cnicFrontDataUrl?: string;
  cnicBackDataUrl?: string;
  requireCnicImages?: boolean;
}

export interface CustomerSignupValidationErrors {
  fullName?: string;
  phone?: string;
  cnicNumber?: string;
  email?: string;
  livePhoto?: string;
  cnicFront?: string;
  cnicBack?: string;
}

export const CUSTOMER_KYC_PRIVACY_NOTICE =
  'Privacy & Security: Your live camera selfie and CNIC images are collected exclusively to verify passenger identity, protect drivers, and prevent fraud on Arifwala PK rides. All images are held in encrypted administrative review and are NEVER shared with drivers, other passengers, or public booking screens.';

/**
 * Strips non-digits and normalizes Pakistani mobile numbers for validation.
 */
export function cleanPhoneInput(raw: string): string {
  return raw.replace(/[\s\-()]/g, '');
}

/**
 * Normalizes a valid Pakistani mobile number to E.164 (+923XXXXXXXXX).
 */
export function normalizePakistanMobile(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.startsWith('0092')) {
    return `+${digits.slice(2)}`;
  }
  if (digits.startsWith('92') && digits.length === 12) {
    return `+${digits}`;
  }
  if (digits.startsWith('0') && digits.length === 11) {
    return `+92${digits.slice(1)}`;
  }
  if (digits.length === 10 && digits.startsWith('3')) {
    return `+92${digits}`;
  }
  return raw.trim();
}

/**
 * Formats user typing into strict Pakistani CNIC mask: #####-#######-# (13 digits).
 */
export function formatCnicInput(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 13);
  if (digits.length <= 5) return digits;
  if (digits.length <= 12) return `${digits.slice(0, 5)}-${digits.slice(5)}`;
  return `${digits.slice(0, 5)}-${digits.slice(5, 12)}-${digits.slice(12)}`;
}

export function normalizeCnic(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 13) {
    return `${digits.slice(0, 5)}-${digits.slice(5, 12)}-${digits.slice(12)}`;
  }
  return raw.trim();
}

export function maskCnic(raw: string | undefined | null): string {
  if (!raw) return 'Not provided';
  const digits = raw.replace(/\D/g, '');
  if (digits.length < 4) return '****';
  return `*****-*******-${digits.slice(-1)}`;
}

export function isValidPakistanMobile(raw: string): boolean {
  const cleaned = cleanPhoneInput(raw);
  return PAKISTAN_MOBILE_REGEX.test(cleaned);
}

export function isValidCnic(raw: string): boolean {
  const normalized = normalizeCnic(raw);
  return CNIC_FORMAT_REGEX.test(normalized);
}

export function isValidGmail(raw: string): boolean {
  return GMAIL_REGEX.test(raw.trim());
}

export function formatCountdownMMSS(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = String(Math.floor(safe / 60)).padStart(2, '0');
  const secs = String(safe % 60).padStart(2, '0');
  return `${mins}:${secs}`;
}

export function validateCustomerSignupForm(
  input: CustomerSignupValidationInput
): CustomerSignupValidationErrors {
  const errors: CustomerSignupValidationErrors = {};

  const name = input.fullName.trim();
  if (!name) {
    errors.fullName = 'Full name is required.';
  } else if (name.length < 3) {
    errors.fullName = 'Please enter your full name (at least 3 characters).';
  }

  const phone = input.phone.trim();
  if (!phone) {
    errors.phone = 'Mobile number is required.';
  } else if (!isValidPakistanMobile(phone)) {
    errors.phone =
      'Enter a valid Pakistani mobile number (e.g. 03001234567 or +923001234567).';
  }

  const cnic = input.cnicNumber.trim();
  if (!cnic) {
    errors.cnicNumber = 'CNIC card number is required.';
  } else if (!isValidCnic(cnic)) {
    errors.cnicNumber = 'CNIC must be 13 digits (with or without dashes).';
  }

  const email = input.email.trim();
  if (!email) {
    errors.email = 'Gmail address is required.';
  } else if (!isValidGmail(email)) {
    errors.email = 'Please enter a valid Gmail address ending with @gmail.com.';
  }

  if (input.requireLivePhoto) {
    if (!input.livePhotoDataUrl) {
      errors.livePhoto =
        'A live camera photo is required before continuing to OTP verification.';
    } else if (input.livePhotoConfirmed === false) {
      errors.livePhoto =
        'Please confirm your captured live photo before proceeding.';
    } else if (
      !input.livePhotoDataUrl.startsWith('data:image/') &&
      !input.livePhotoDataUrl.startsWith('http')
    ) {
      errors.livePhoto = 'Invalid live photo format captured.';
    }
  }

  if (input.requireCnicImages) {
    if (!input.cnicFrontDataUrl) {
      errors.cnicFront = 'CNIC Card Front photo is required.';
    } else if (
      !input.cnicFrontDataUrl.startsWith('data:image/') &&
      !input.cnicFrontDataUrl.startsWith('http')
    ) {
      errors.cnicFront = 'Invalid CNIC Front photo format.';
    }

    if (!input.cnicBackDataUrl) {
      errors.cnicBack = 'CNIC Card Back photo is required.';
    } else if (
      !input.cnicBackDataUrl.startsWith('data:image/') &&
      !input.cnicBackDataUrl.startsWith('http')
    ) {
      errors.cnicBack = 'Invalid CNIC Back photo format.';
    }

    // Mandatory: CNIC Front and Back must be separate images, not the same file
    if (
      input.cnicFrontDataUrl &&
      input.cnicBackDataUrl &&
      input.cnicFrontDataUrl === input.cnicBackDataUrl
    ) {
      errors.cnicBack =
        'CNIC Front and Back photos cannot be the same image. Please upload a separate photo of the back side.';
    }
  }

  return errors;
}

export function hasValidationErrors(
  errors: CustomerSignupValidationErrors
): boolean {
  return Object.keys(errors).length > 0;
}

export interface CustomerVerificationCheckTarget {
  fullName?: string;
  phone?: string;
  email?: string;
  cnicNumber?: string;
  photoDataUrl?: string;
  cnicFrontDataUrl?: string;
  cnicBackDataUrl?: string;
  hasPhoto?: boolean;
  hasCnicFront?: boolean;
  hasCnicBack?: boolean;
  status?: string;
  otpVerified?: boolean;
  verifiedAt?: number;
}

/**
 * Enforces complete customer identity verification.
 * Blocks access to customer booking flows until ALL mandatory verification
 * elements are present and verified.
 */
export function isCustomerIdentityComplete(
  profile: CustomerVerificationCheckTarget | null | undefined
): boolean {
  if (!profile) return false;
  if (!profile.fullName || profile.fullName.trim().length < 3) return false;
  if (!profile.phone || !isValidPakistanMobile(profile.phone)) return false;
  if (!profile.email || !isValidGmail(profile.email)) return false;
  if (!profile.cnicNumber || !isValidCnic(profile.cnicNumber)) return false;

  const hasPhoto = Boolean(profile.photoDataUrl || profile.hasPhoto);
  const hasCnicFront = Boolean(profile.cnicFrontDataUrl || profile.hasCnicFront);
  const hasCnicBack = Boolean(profile.cnicBackDataUrl || profile.hasCnicBack);

  if (!hasPhoto || !hasCnicFront || !hasCnicBack) return false;

  // Front and Back images cannot be identical
  if (
    profile.cnicFrontDataUrl &&
    profile.cnicBackDataUrl &&
    profile.cnicFrontDataUrl === profile.cnicBackDataUrl
  ) {
    return false;
  }

  // Must not be unregistered
  if (!profile.status || profile.status === 'unregistered') {
    return false;
  }

  return true;
}

/**
 * Returns human-readable labels of missing verification items for user error notices.
 */
export function getCustomerVerificationMissingItems(
  profile: CustomerVerificationCheckTarget | null | undefined
): string[] {
  if (!profile) {
    return [
      'Full Name',
      'Mobile Number',
      'Gmail (@gmail.com)',
      '13-Digit CNIC Number',
      'Live Camera Selfie',
      'CNIC Card Front',
      'CNIC Card Back',
      'Gmail OTP Verification',
    ];
  }

  const missing: string[] = [];
  if (!profile.fullName || profile.fullName.trim().length < 3) {
    missing.push('Full Name (min 3 chars)');
  }
  if (!profile.phone || !isValidPakistanMobile(profile.phone)) {
    missing.push('Valid Pakistan Mobile');
  }
  if (!profile.email || !isValidGmail(profile.email)) {
    missing.push('Valid Gmail (@gmail.com)');
  }
  if (!profile.cnicNumber || !isValidCnic(profile.cnicNumber)) {
    missing.push('Valid 13-Digit CNIC (XXXXX-XXXXXXX-X)');
  }
  if (!profile.photoDataUrl && !profile.hasPhoto) {
    missing.push('Live Camera Selfie');
  }
  if (!profile.cnicFrontDataUrl && !profile.hasCnicFront) {
    missing.push('CNIC Card Front Photo');
  }
  if (!profile.cnicBackDataUrl && !profile.hasCnicBack) {
    missing.push('CNIC Card Back Photo');
  }
  if (
    profile.cnicFrontDataUrl &&
    profile.cnicBackDataUrl &&
    profile.cnicFrontDataUrl === profile.cnicBackDataUrl
  ) {
    missing.push('Separate CNIC Back Photo (cannot match Front)');
  }
  if (!profile.status || profile.status === 'unregistered') {
    missing.push('Verified Gmail OTP');
  }

  return missing;
}
