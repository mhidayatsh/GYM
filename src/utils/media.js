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
 * Validates that an image reference is empty, an HTTP(S) URL (<= 500 chars),
 * or a safe compressed raster base64 data URI (png/jpeg/webp, <= 90KB).
 */
export function isValidImageReference(val = '') {
  const s = String(val || '').trim();
  if (!s) return true;
  if ((s.startsWith('https://') || s.startsWith('http://')) && s.length <= 1500) {
    return true;
  }
  if (/^data:image\/(png|jpeg|webp);base64,/.test(s) && s.length <= 120000 && !/[<>&"'\s]/.test(s)) {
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
  if (/^[=+\-@\t\r]/.test(str)) {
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
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80"><rect width="80" height="80" rx="40" fill="#0f172a"/><rect x="2" y="2" width="76" height="76" rx="38" fill="${safeBg}" fill-opacity="0.16" stroke="${safeBg}" stroke-opacity="0.45" stroke-width="2"/><text x="50%" y="53%" dominant-baseline="middle" text-anchor="middle" fill="#f8fafc" font-family="system-ui,-apple-system,sans-serif" font-size="28" font-weight="800">${safeInitials}</text></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
