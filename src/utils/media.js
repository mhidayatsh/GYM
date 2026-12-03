import { normalizePhoneE164 } from './phone.js';

/**
 * Safely escapes HTML special characters for rendering user-authored text.
 */
export function escapeHtml(value = '') {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Validates and returns a safe CSS hex color (#RGB, #RRGGBB, or #RRGGBBAA), or fallback.
 */
export function sanitizeHexColor(value, fallback = '#10b981') {
  const s = String(value || '').trim();
  return /^#[0-9a-fA-F]{3,8}$/.test(s) ? s : fallback;
}

/**
 * Computes WCAG-friendly foreground ink (#09090b dark or #ffffff light)
 * for any 3- or 6-digit hex button/badge fill color.
 */
export function getContrastTextColor(hexColor, fallback = '#09090b') {
  const clean = sanitizeHexColor(hexColor, '');
  if (!clean) return fallback;
  let hex = clean.slice(1);
  if (hex.length === 3) {
    hex = hex.split('').map(c => c + c).join('');
  }
  if (hex.length < 6) return fallback;
  const r = parseInt(hex.slice(0, 2), 16) / 255;
  const g = parseInt(hex.slice(2, 4), 16) / 255;
  const b = parseInt(hex.slice(4, 6), 16) / 255;
  const lin = (c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const L = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  const ratioDark = (L + 0.05) / (0.0029 + 0.05);
  const ratioLight = (1.0 + 0.05) / (L + 0.05);
  return ratioDark >= ratioLight ? '#09090b' : '#ffffff';
}

/**
 * Validates that an image reference is empty, a safe HTTPS URL (<= 1500 chars),
 * or a compressed raster base64 data URI (png/jpeg/webp, <= 120KB).
 */
export function isValidImageReference(val = '') {
  const s = String(val || '').trim();
  if (!s) return true;
  if (/^https:\/\/[^<>\"'\s]+$/.test(s) && s.length <= 1500) {
    return true;
  }
  if (/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(s) && s.length <= 120000) {
    return true;
  }
  return false;
}

/**
 * Compresses an uploaded image File on a Canvas into a lightweight base64 data URI
 * suitable for storing directly in Firestore/LocalStorage without requiring Firebase Storage billing.
 */
export function compressImageFileToDataUrl(file, { maxSize = 180, quality = 0.78 } = {}) {
  return new Promise((resolve, reject) => {
    if (!file || !file.type || !file.type.startsWith('image/')) {
      reject(new Error('Please select a valid PNG, JPG, or WebP image file.'));
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      reject(new Error('Image file is too large (max 10 MB before compression).'));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read selected image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Selected file could not be decoded as an image.'));
      img.onload = () => {
        const renderAtSize = (limit, q) => {
          const scale = Math.min(1, limit / Math.max(img.width || limit, img.height || limit));
          const width = Math.max(1, Math.round((img.width || limit) * scale));
          const height = Math.max(1, Math.round((img.height || limit) * scale));
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) return null;
          ctx.drawImage(img, 0, 0, width, height);
          return canvas.toDataURL('image/jpeg', q);
        };

        let dataUrl = renderAtSize(maxSize, quality);
        if (!dataUrl) {
          reject(new Error('Browser canvas is unavailable for image compression.'));
          return;
        }
        if (dataUrl.length > 65000) {
          dataUrl = renderAtSize(maxSize, 0.58) || dataUrl;
        }
        if (dataUrl.length > 65000) {
          dataUrl = renderAtSize(128, 0.55) || dataUrl;
        }
        if (dataUrl.length > 90000) {
          reject(new Error('Compressed image still exceeds size limit. Please choose a simpler/smaller photo.'));
          return;
        }
        resolve(dataUrl);
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

/**
 * Builds a clean WhatsApp click-to-chat URL for a member phone number.
 */
export function buildWhatsAppLink(rawPhone, prefilledText = '') {
  const e164 = normalizePhoneE164(rawPhone);
  const digits = (e164 || String(rawPhone || '')).replace(/\D/g, '');
  if (!digits) return '';
  const query = prefilledText ? `?text=${encodeURIComponent(prefilledText)}` : '';
  return `https://wa.me/${digits}${query}`;
}

/**
 * Neutralizes Excel / spreadsheet formula injection in CSV cell values.
 */
export function sanitizeCsvCell(value) {
  if (value === null || value === undefined) return '';
  let str = value instanceof Date ? value.toISOString() : String(value);
  if (/^\s*[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  str = str.replace(/"/g, '""');
  if (/[",\n\r]/.test(str)) {
    return `"${str}"`;
  }
  return str;
}

/**
 * Computes two-letter initials from a person or club name.
 */
export function getInitials(name = 'FP') {
  return String(name || 'FP')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part[0])
    .join('')
    .substring(0, 2)
    .toUpperCase() || 'FP';
}

/**
 * Generates a lightweight crisp SVG monogram avatar data URL for UI display
 * whenever a member or club has no custom photo uploaded.
 */
export function getAvatarFallbackDataUrl(name = 'FP', accent = '#10b981') {
  const safeInitials = getInitials(name).replace(/[^A-Z0-9]/g, '') || 'FP';
  const safeBg = /^#[0-9a-fA-F]{6}$/.test(String(accent || '')) ? accent : '#10b981';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80"><rect width="80" height="80" rx="40" fill="#18181b"/><rect x="2" y="2" width="76" height="76" rx="38" fill="${safeBg}" fill-opacity="0.16" stroke="${safeBg}" stroke-opacity="0.45" stroke-width="2"/><text x="50%" y="53%" dominant-baseline="middle" text-anchor="middle" fill="#fafafa" font-family="Inter,system-ui,-apple-system,sans-serif" font-size="27" font-weight="600">${safeInitials}</text></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

/**
 * Generates a unique cryptographically strong per-account temporary password
 * (avoids hardcoded/shared defaults across bulk-created staff or members).
 */
export function generateSecureTempPassword(length = 12) {
  const targetLen = Math.max(10, Math.min(24, Math.round(Number(length) || 12)));
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnpqrstuvwxyz';
  const digits = '23456789';
  const symbols = '@#%!';
  const all = upper + lower + digits + symbols;

  const cryptoApi = globalThis.crypto;
  if (!cryptoApi?.getRandomValues) {
    throw new Error('Secure random password generator is unavailable in this environment.');
  }

  const pick = (pool) => {
    const arr = new Uint32Array(1);
    const limit = Math.floor(0x100000000 / pool.length) * pool.length;
    do {
      cryptoApi.getRandomValues(arr);
    } while (arr[0] >= limit);
    return pool[arr[0] % pool.length];
  };

  const chars = [pick(upper), pick(lower), pick(digits), pick(symbols)];
  while (chars.length < targetLen) {
    chars.push(pick(all));
  }

  // Fisher-Yates shuffle using crypto.getRandomValues
  for (let i = chars.length - 1; i > 0; i--) {
    const arr = new Uint32Array(1);
    const jRange = i + 1;
    const limit = Math.floor(0x100000000 / jRange) * jRange;
    do {
      cryptoApi.getRandomValues(arr);
    } while (arr[0] >= limit);
    const j = arr[0] % jRange;
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}

/**
 * Generates a cryptographically random hex secret (default 16 bytes = 32 hex chars).
 */
export function generateRandomHexSecret(byteLength = 16) {
  const cryptoApi = globalThis.crypto;
  if (!cryptoApi?.getRandomValues) {
    throw new Error('Secure random generator is unavailable in this environment.');
  }
  const bytes = new Uint8Array(Math.max(8, Math.min(64, byteLength)));
  cryptoApi.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Validates password strength for new accounts and password changes.
 * Enforces >= 8 chars, <= 128 chars, and at least one letter and one digit.
 */
export function validatePasswordStrength(password = '') {
  const pwd = String(password || '');
  if (pwd.length < 8) {
    return { valid: false, error: 'Password must be at least 8 characters long.' };
  }
  if (pwd.length > 128) {
    return { valid: false, error: 'Password cannot exceed 128 characters.' };
  }
  if (!/[A-Za-z]/.test(pwd) || !/\d/.test(pwd)) {
    return { valid: false, error: 'Password must include at least one letter and one number.' };
  }
  return { valid: true };
}
