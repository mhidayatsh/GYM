// Phone & Email Normalization Helpers for Firebase Auth + Multi-Tenant Matching

/**
 * Normalizes a phone input into E.164 format (defaults to +91 for 10-digit numbers).
 * Returns empty string if input has insufficient digits.
 */
export function normalizePhoneE164(rawPhone) {
  if (!rawPhone) return '';
  const trimmed = String(rawPhone).trim();
  const digits = trimmed.replace(/\D/g, '');
  if (!digits) return '';

  if (trimmed.startsWith('+')) {
    return digits.length >= 8 ? `+${digits}` : '';
  }

  // Indian 10-digit mobile number -> +91XXXXXXXXXX
  if (digits.length === 10) {
    return `+91${digits}`;
  }

  // Leading 0 + 10 digits -> +91XXXXXXXXXX
  if (digits.length === 11 && digits.startsWith('0')) {
    return `+91${digits.slice(1)}`;
  }

  // 12 digits starting with 91
  if (digits.length === 12 && digits.startsWith('91')) {
    return `+${digits}`;
  }

  return digits.length >= 8 ? `+${digits}` : '';
}

/**
 * Extracts last 10 digits for loose comparison against formatted seed phones.
 */
export function phoneLast10(rawPhone) {
  const digits = String(rawPhone || '').replace(/\D/g, '');
  return digits.length >= 10 ? digits.slice(-10) : digits;
}

export function normalizeEmail(rawEmail) {
  return String(rawEmail || '').trim().toLowerCase();
}
