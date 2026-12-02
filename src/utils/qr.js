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

function hashFnv32(str, seed) {
  let h = seed >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
    h ^= h >>> 15;
  }
  return h >>> 0;
}

function computeDynamicQrSignature({ memberId, gymId, clubBinding, joiningDate, slot }) {
  const payload = `${DYNAMIC_QR_PREFIX}|${gymId}|${clubBinding}|${memberId.toUpperCase()}|${joiningDate}|${slot}`;
  const h1 = hashFnv32(`FP_A:${payload}`, 0x811c9dc5);
  const h2 = hashFnv32(`FP_B:${h1}:${payload}`, 0x9e3779b1);
  return `${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0').slice(0, 4)}`;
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
 *   FPDYN1.<memberId>.<slot>.<sig12>
 */
export function createDynamicMemberQrToken({ member, gym, nowMs = Date.now() }) {
  const memberId = String(member?.memberId || '').trim();
  const gymId = String(gym?.gymId || member?.gymId || '').trim();
  if (!memberId) return '';
  const { slot } = getDynamicQrWindowState(nowMs);
  const clubBinding = String(gym?.ownerUid || gym?.slug || gymId).trim();
  const joiningDate = String(member?.joiningDate || '').trim();
  const sig = computeDynamicQrSignature({ memberId, gymId, clubBinding, joiningDate, slot });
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
 * Verifies cryptographic signature + time window freshness for a parsed FPDYN1 token.
 */
export function verifyDynamicMemberQrToken({ parsed, member, gym, nowMs = Date.now(), graceSlots = 1 }) {
  if (!parsed || !member) return { valid: false, reason: 'invalid_sig', ageMinutes: 0 };
  const gymId = String(gym?.gymId || member?.gymId || '').trim();
  const clubBinding = String(gym?.ownerUid || gym?.slug || gymId).trim();
  const joiningDate = String(member?.joiningDate || '').trim();
  const expectedSig = computeDynamicQrSignature({
    memberId: member.memberId,
    gymId,
    clubBinding,
    joiningDate,
    slot: parsed.slot
  });
  if (parsed.sig !== expectedSig) {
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
    const phone = String(m?.phone || '').trim().toLowerCase();
    return Boolean(id === lookupKey || (!dynamicParsed && lookupKey.length >= 6 && phone.includes(lookupKey)));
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
