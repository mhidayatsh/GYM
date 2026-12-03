import QRCode from 'qrcode';

const qrCache = new Map();

/**
 * Generates a crisp, zero-network SVG Data URL QR code locally in the browser
 * so sensitive UPI VPAs, payment amounts, and member IDs never leave the device.
 */
export function generateQrDataUrl(text, size = 180) {
  const content = String(text ?? '').trim();
  if (!content) return '';

  const px = Math.max(80, Math.min(480, Math.round(Number(size) || 180)));
  const cacheKey = `${px}:${content}`;
  if (qrCache.has(cacheKey)) return qrCache.get(cacheKey);

  try {
    const qr = QRCode.create(content, { errorCorrectionLevel: 'M' });
    const count = qr.modules.size;
    const margin = 2;
    const dim = count + margin * 2;
    const segments = [];

    for (let r = 0; r < count; r++) {
      for (let c = 0; c < count; c++) {
        if (qr.modules.get(r, c)) {
          segments.push(`M${c + margin},${r + margin}h1v1h-1z`);
        }
      }
    }

    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${dim} ${dim}" width="${px}" height="${px}" shape-rendering="crispEdges"><rect width="${dim}" height="${dim}" fill="#ffffff"/><path fill="#0f172a" d="${segments.join('')}"/></svg>`;
    const dataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
    if (qrCache.size > 200) qrCache.clear();
    qrCache.set(cacheKey, dataUrl);
    return dataUrl;
  } catch (_) {
    return '';
  }
}

export const QR_ROTATION_SECONDS = 60;
const DYNAMIC_QR_PREFIX = 'FPDYN1';
const UTF8_ENCODER = new TextEncoder();

const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
]);

function rotr(x, n) {
  return (x >>> n) | (x << (32 - n));
}

function sha256Bytes(inputBytes) {
  const len = inputBytes.length;
  const bitLen = len * 8;
  const paddedLen = Math.ceil((len + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(inputBytes);
  padded[len] = 0x80;
  const dv = new DataView(padded.buffer);
  dv.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  dv.setUint32(paddedLen - 4, bitLen >>> 0, false);

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  const w = new Uint32Array(64);
  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) {
      w[i] = dv.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let f = h5;
    let g = h6;
    let h = h7;

    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }

  const out = new Uint8Array(32);
  const outDv = new DataView(out.buffer);
  outDv.setUint32(0, h0, false);
  outDv.setUint32(4, h1, false);
  outDv.setUint32(8, h2, false);
  outDv.setUint32(12, h3, false);
  outDv.setUint32(16, h4, false);
  outDv.setUint32(20, h5, false);
  outDv.setUint32(24, h6, false);
  outDv.setUint32(28, h7, false);
  return out;
}

export function hmacSha256Hex(keyStr, messageStr) {
  let keyBytes = UTF8_ENCODER.encode(String(keyStr ?? ''));
  if (keyBytes.length > 64) {
    keyBytes = sha256Bytes(keyBytes);
  }
  const blockKey = new Uint8Array(64);
  blockKey.set(keyBytes);

  const msgBytes = UTF8_ENCODER.encode(String(messageStr ?? ''));
  const inner = new Uint8Array(64 + msgBytes.length);
  const outer = new Uint8Array(64 + 32);

  for (let i = 0; i < 64; i++) {
    inner[i] = blockKey[i] ^ 0x36;
    outer[i] = blockKey[i] ^ 0x5c;
  }
  inner.set(msgBytes, 64);
  const innerDigest = sha256Bytes(inner);
  outer.set(innerDigest, 64);
  const mac = sha256Bytes(outer);
  return Array.from(mac, (b) => b.toString(16).padStart(2, '0')).join('');
}

function timingSafeHexEqual(a, b) {
  const s1 = String(a || '').toLowerCase();
  const s2 = String(b || '').toLowerCase();
  if (s1.length !== s2.length || s1.length === 0) return false;
  let diff = 0;
  for (let i = 0; i < s1.length; i++) {
    diff |= s1.charCodeAt(i) ^ s2.charCodeAt(i);
  }
  return diff === 0;
}

function computeDynamicQrSignature({ memberId, gymId, clubBinding, joiningDate, passSecret = '', slot }) {
  const key = `${DYNAMIC_QR_PREFIX}|${gymId}|${clubBinding}|${passSecret}`;
  const payload = `${memberId.toUpperCase()}|${joiningDate}|${slot}`;
  return hmacSha256Hex(key, payload).slice(0, 16);
}

/**
 * Computes the active 60-second time slot, remaining seconds, and progress bar percentage
 * synchronized across devices on UTC minute boundaries.
 */
export function getDynamicQrWindowState(nowMs = Date.now()) {
  const safeNow = Number.isFinite(nowMs) ? nowMs : Date.now();
  const windowMs = QR_ROTATION_SECONDS * 1000;
  const slot = Math.floor(safeNow / windowMs);
  const elapsedInSlotMs = ((safeNow % windowMs) + windowMs) % windowMs;
  const secondsRemaining = Math.max(1, QR_ROTATION_SECONDS - Math.floor(elapsedInSlotMs / 1000));
  const progressPct = Math.max(2, Math.min(100, Math.round((secondsRemaining / QR_ROTATION_SECONDS) * 100)));
  return { slot, secondsRemaining, progressPct, totalSeconds: QR_ROTATION_SECONDS };
}

/**
 * Generates a rotating club-bound anti-screenshot QR payload:
 *   FPDYN1.<memberId>.<slot>.<hmac16>
 */
export function createDynamicMemberQrToken({ member, gym, nowMs = Date.now() }) {
  const memberId = String(member?.memberId || '').trim();
  const gymId = String(gym?.gymId || member?.gymId || '').trim();
  if (!memberId) return '';
  const { slot } = getDynamicQrWindowState(nowMs);
  const clubBinding = String(gym?.ownerUid || gym?.slug || gymId).trim();
  const joiningDate = String(member?.joiningDate || '').trim();
  const passSecret = String(member?.passSecret || '').trim();
  const sig = computeDynamicQrSignature({ memberId, gymId, clubBinding, joiningDate, passSecret, slot });
  return `${DYNAMIC_QR_PREFIX}.${memberId}.${slot}.${sig}`;
}

/**
 * Parses a rotating FPDYN1 QR token string if formatted cleanly; returns null otherwise.
 */
export function parseDynamicQrToken(rawToken = '') {
  const clean = String(rawToken || '').trim();
  if (!clean) return null;
  const parts = clean.split('.');
  if (parts.length < 4 || parts[0].toUpperCase() !== DYNAMIC_QR_PREFIX) return null;
  const sig = String(parts[parts.length - 1] || '').trim().toLowerCase();
  const slotStr = String(parts[parts.length - 2] || '').trim();
  if (!/^\d+$/.test(slotStr) || !/^[0-9a-f]{8,16}$/.test(sig)) return null;
  const memberId = parts.slice(1, -2).join('.').trim();
  if (!memberId) return null;
  return {
    isDynamic: true,
    raw: clean,
    memberId,
    slot: Number(slotStr),
    sig
  };
}

/**
 * Verifies cryptographic HMAC-SHA256 signature + time window freshness for a parsed FPDYN1 token.
 */
export function verifyDynamicMemberQrToken({ parsed, member, gym, nowMs = Date.now(), graceSlots = 1 }) {
  if (!parsed || !member) return { valid: false, reason: 'invalid_sig', ageMinutes: 0 };
  const gymId = String(gym?.gymId || member?.gymId || '').trim();
  const clubBinding = String(gym?.ownerUid || gym?.slug || gymId).trim();
  const joiningDate = String(member?.joiningDate || '').trim();
  const passSecret = String(member?.passSecret || '').trim();
  const expectedSig = computeDynamicQrSignature({
    memberId: member.memberId,
    gymId,
    clubBinding,
    joiningDate,
    passSecret,
    slot: parsed.slot
  });
  if (!timingSafeHexEqual(parsed.sig, expectedSig)) {
    return { valid: false, reason: 'invalid_sig', ageMinutes: 0 };
  }
  const { slot: currentSlot } = getDynamicQrWindowState(nowMs);
  const slotDiff = currentSlot - parsed.slot;
  if (Math.abs(slotDiff) > Math.max(0, Math.round(graceSlots))) {
    const ageMinutes = Math.max(1, Math.round(Math.abs(slotDiff) * (QR_ROTATION_SECONDS / 60)));
    return { valid: false, reason: slotDiff > 0 ? 'expired' : 'clock_mismatch', ageMinutes };
  }
  return { valid: true, reason: 'ok', ageMinutes: 0 };
}

/**
 * Normalizes a scanned QR value or manual desk token into a displayable raw string
 * and lowercase lookup key (supporting FPDYN1, MEM- prefix, and URL token parameters).
 */
export function extractMemberTokenFromQr(rawToken = '') {
  let raw = String(rawToken || '').trim();
  if (!raw) return { displayToken: '', lookupKey: '' };

  if (/^https?:\/\//i.test(raw) || raw.includes('?')) {
    try {
      const parsed = new URL(raw.startsWith('http') ? raw : `https://local.invalid/${raw.replace(/^\/+/, '')}`);
      const hashQuery = parsed.hash && parsed.hash.includes('?')
        ? new URLSearchParams(parsed.hash.slice(parsed.hash.indexOf('?') + 1))
        : null;
      const paramToken =
        parsed.searchParams.get('token') ||
        parsed.searchParams.get('memberId') ||
        parsed.searchParams.get('id') ||
        hashQuery?.get('token') ||
        hashQuery?.get('memberId') ||
        hashQuery?.get('id');
      if (paramToken) raw = paramToken.trim();
    } catch (_) {}
  }

  const dyn = parseDynamicQrToken(raw);
  if (dyn) {
    return {
      displayToken: dyn.memberId,
      lookupKey: dyn.memberId.toLowerCase(),
      dynamicParsed: dyn
    };
  }

  const lookupKey = raw.replace(/^MEM-/i, '').trim().toLowerCase();
  return { displayToken: raw, lookupKey };
}

/**
 * Resolves a scanned pass token against the active club directory first, validates rotating
 * anti-screenshot freshness & signature, and distinguishes wrong-club passes or screenshots.
 */
export function resolveMemberByQrToken(
  rawToken,
  activeGymMembers = [],
  allMembers = [],
  activeGym = null,
  getGymById = null,
  options = {}
) {
  const { nowMs = Date.now(), strictDynamicOnly = false, graceSlots = 1 } = options || {};
  const { displayToken, lookupKey, dynamicParsed } = extractMemberTokenFromQr(rawToken);
  const activeGymName = activeGym?.gymName || 'this club';
  if (!lookupKey) {
    return {
      matched: false,
      reason: 'empty',
      displayToken,
      lookupKey,
      activeGymName,
      message: 'Empty or unreadable QR token.'
    };
  }

  const matchesMember = (m) => {
    const id = String(m?.memberId || '').trim().toLowerCase();
    if (id === lookupKey) return true;
    if (dynamicParsed) return false;
    const lookupDigits = lookupKey.replace(/\D/g, '');
    const phoneDigits = String(m?.phone || '').replace(/\D/g, '');
    if (lookupDigits.length >= 10 && phoneDigits.length >= 10) {
      return phoneDigits.slice(-10) === lookupDigits.slice(-10);
    }
    return false;
  };

  const found = (activeGymMembers || []).find(matchesMember);
  if (found) {
    if (dynamicParsed) {
      const check = verifyDynamicMemberQrToken({
        parsed: dynamicParsed,
        member: found,
        gym: activeGym,
        nowMs,
        graceSlots
      });
      if (!check.valid) {
        if (check.reason === 'expired' || check.reason === 'clock_mismatch') {
          const ageLabel = check.ageMinutes >= 60
            ? `${Math.round(check.ageMinutes / 60)}h old`
            : `${check.ageMinutes}m old`;
          return {
            matched: false,
            reason: 'expired_qr',
            member: found,
            ageMinutes: check.ageMinutes,
            displayToken,
            lookupKey,
            activeGymName,
            message: `QR screenshot expired (${ageLabel}) — ask ${found.fullName} to show their live rotating Pass QR.`
          };
        }
        return {
          matched: false,
          reason: 'invalid_signature',
          member: found,
          displayToken,
          lookupKey,
          activeGymName,
          message: `Invalid Pass QR signature for ${found.fullName} — ask member to refresh their Member Portal.`
        };
      }
      return {
        matched: true,
        member: found,
        verificationMode: 'dynamic_qr',
        slot: dynamicParsed.slot,
        displayToken,
        lookupKey,
        activeGymName
      };
    }

    if (strictDynamicOnly) {
      return {
        matched: false,
        reason: 'static_blocked',
        member: found,
        displayToken,
        lookupKey,
        activeGymName,
        message: `Static QR blocked (Anti-Screenshot Mode ON) — ask ${found.fullName} to show live Pass QR or verify face + enter ID manually.`
      };
    }

    return {
      matched: true,
      member: found,
      verificationMode: 'static_token',
      displayToken,
      lookupKey,
      activeGymName
    };
  }

  const otherGymMatch = (allMembers || []).find(
    (m) => m?.gymId !== activeGym?.gymId && matchesMember(m)
  );
  if (otherGymMatch) {
    const otherGymName = getGymById?.(otherGymMatch.gymId)?.gymName || 'another club';
    return {
      matched: false,
      reason: 'wrong_gym',
      displayToken,
      lookupKey,
      activeGymName,
      otherGymId: otherGymMatch.gymId,
      otherGymName,
      message: `Pass "${displayToken}" belongs to ${otherGymName}, not ${activeGymName}.`
    };
  }

  return {
    matched: false,
    reason: 'not_found',
    displayToken,
    lookupKey,
    activeGymName,
    message: `"${displayToken}" is not a registered member of ${activeGymName}.`
  };
}
