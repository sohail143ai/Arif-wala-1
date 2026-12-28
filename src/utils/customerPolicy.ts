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

export function isValidPakistanMobile(raw: string): boolean {
  const cleaned = cleanPhoneInput(raw);
  return PAKISTAN_MOBILE_REGEX.test(cleaned);
}

export function isValidCnic(raw: string): boolean {
  return CNIC_FORMAT_REGEX.test(raw.trim());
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
    errors.cnicNumber = 'CNIC must be 13 digits in format #####-#######-#.';
  }

  const email = input.email.trim();
  if (!email) {
    errors.email = 'Gmail address is required.';
  } else if (!isValidGmail(email)) {
    errors.email = 'Please enter a valid Gmail address ending with @gmail.com.';
  }

  if (input.requireLivePhoto && !input.livePhotoDataUrl) {
    errors.livePhoto =
      'A live camera photo is required before continuing to OTP verification.';
  }

  if (input.requireCnicImages && !input.cnicFrontDataUrl) {
    errors.cnicFront = 'CNIC Card Front photo is required.';
  }

  if (input.requireCnicImages && !input.cnicBackDataUrl) {
    errors.cnicBack = 'CNIC Card Back photo is required.';
  }

  return errors;
}

export function hasValidationErrors(
  errors: CustomerSignupValidationErrors
): boolean {
  return Object.keys(errors).length > 0;
}
