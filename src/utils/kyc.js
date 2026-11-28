/**
 * Privacy-first KYC (Aadhaar / PAN / Govt ID), DOB, Blood Group & Address utilities.
 * Enforces UIDAI/DPDP data minimization by automatically masking Aadhaar & Govt IDs
 * before storing or displaying them.
 */

export const BLOOD_GROUPS = ['', 'A+', 'A-', 'B+', 'B-', 'O+', 'O-', 'AB+', 'AB-'];
export const GOVT_ID_TYPES = ['', 'Aadhaar', 'PAN', 'Driving License', 'Passport', 'Voter ID', 'Student ID'];

/**
 * Validates and masks Government ID numbers cleanly.
 * Raw 12-digit Aadhaar numbers are NEVER persisted — only masked "XXXX-XXXX-1234".
 */
export function normalizeAndMaskGovtId(idType = '', rawNumber = '') {
  const cleanType = GOVT_ID_TYPES.includes(String(idType || '').trim())
    ? String(idType || '').trim()
    : '';
  const raw = String(rawNumber || '').trim();

  if (!raw) {
    return { valid: true, idProofType: '', idProofMasked: '' };
  }

  const effectiveType = cleanType || 'Aadhaar';

  if (effectiveType === 'Aadhaar') {
    const maskedMatch = raw.toUpperCase().match(/^X{4}[\s-]?X{4}[\s-]?(\d{4})$/);
    if (maskedMatch) {
      return {
        valid: true,
        idProofType: 'Aadhaar',
        idProofMasked: `XXXX-XXXX-${maskedMatch[1]}`
      };
    }
    const digits = raw.replace(/[\s-]/g, '');
    if (!/^[2-9]\d{11}$/.test(digits) || /^(\d)\1{11}$/.test(digits)) {
      return {
        valid: false,
        error: 'Enter a valid 12-digit Aadhaar number (cannot start with 0 or 1, e.g. 4123 5678 9012).'
      };
    }
    return {
      valid: true,
      idProofType: 'Aadhaar',
      idProofMasked: `XXXX-XXXX-${digits.slice(-4)}`
    };
  }

  if (effectiveType === 'PAN') {
    const up = raw.replace(/\s+/g, '').toUpperCase();
    const maskedPan = up.match(/^X{6}([A-Z0-9]{4})$/);
    if (maskedPan) {
      return { valid: true, idProofType: 'PAN', idProofMasked: `XXXXXX${maskedPan[1]}` };
    }
    if (!/^[A-Z]{5}\d{4}[A-Z]$/.test(up)) {
      return {
        valid: false,
        error: 'Enter a valid 10-character PAN number (e.g. ABCDE1234F).'
      };
    }
    return {
      valid: true,
      idProofType: 'PAN',
      idProofMasked: `XXXXXX${up.slice(-4)}`
    };
  }

  // Driving License / Passport / Voter ID / Student ID
  const cleanAlnum = raw.toUpperCase().replace(/[^A-Z0-9/-]/g, '');
  if (cleanAlnum.length < 4 || cleanAlnum.length > 24) {
    return {
      valid: false,
      error: `${effectiveType} number must be 4–24 letters or digits.`
    };
  }
  const maskedOther = cleanAlnum.length > 4
    ? `${'X'.repeat(Math.min(8, cleanAlnum.length - 4))}${cleanAlnum.slice(-4)}`
    : cleanAlnum;
  return {
    valid: true,
    idProofType: effectiveType,
    idProofMasked: maskedOther.slice(0, 32)
  };
}

/**
 * Validates Date of Birth (YYYY-MM-DD), ensuring realistic gym age (10..110 years) and not in future.
 */
export function validateMemberDob(rawDob = '') {
  const s = String(rawDob || '').trim();
  if (!s) return { valid: true, dob: '' };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    return { valid: false, error: 'Date of Birth must be in YYYY-MM-DD format.' };
  }
  const [y, m, d] = s.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (Number.isNaN(dt.getTime()) || dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) {
    return { valid: false, error: 'Please enter a valid calendar Date of Birth.' };
  }
  const now = new Date();
  const todayYmd = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  if (s > todayYmd) {
    return { valid: false, error: 'Date of Birth cannot be in the future.' };
  }
  const age = calculateAgeYears(s, now);
  if (age < 10 || age > 110) {
    return { valid: false, error: 'Member age must be between 10 and 110 years.' };
  }
  return { valid: true, dob: s };
}

export function calculateAgeYears(dobYmd = '', refDate = new Date()) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(dobYmd || ''))) return null;
  const [y, m, d] = dobYmd.split('-').map(Number);
  let age = refDate.getFullYear() - y;
  const monthDiff = (refDate.getMonth() + 1) - m;
  if (monthDiff < 0 || (monthDiff === 0 && refDate.getDate() < d)) {
    age--;
  }
  return age;
}

export function normalizeMemberAddress(rawAddr) {
  if (!rawAddr) {
    return { street: '', city: '', state: '', pincode: '' };
  }
  if (typeof rawAddr === 'string') {
    return { street: rawAddr.trim().slice(0, 200), city: '', state: '', pincode: '' };
  }
  return {
    street: String(rawAddr.street || '').trim().slice(0, 200),
    city: String(rawAddr.city || '').trim().slice(0, 80),
    state: String(rawAddr.state || '').trim().slice(0, 80),
    pincode: String(rawAddr.pincode || '').replace(/[^a-zA-Z0-9\s-]/g, '').trim().slice(0, 12)
  };
}

export function formatMemberAddress(addr) {
  if (!addr) return '';
  if (typeof addr === 'string') return addr.trim();
  const main = [addr.street, addr.city, addr.state].map((s) => String(s || '').trim()).filter(Boolean).join(', ');
  const pin = String(addr.pincode || '').trim();
  if (main && pin) return `${main} - ${pin}`;
  return main || pin || '';
}
