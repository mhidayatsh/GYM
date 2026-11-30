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

/**
 * Normalizes a scanned QR value or manual desk token into a displayable raw string
 * and lowercase lookup key (supporting MEM- prefix and URL token parameters).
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

  const lookupKey = raw.replace(/^MEM-/i, '').trim().toLowerCase();
  return { displayToken: raw, lookupKey };
}

/**
 * Resolves a scanned pass token against the active club directory first, then checks
 * loaded multi-gym directories (if any) to distinguish wrong-club passes from outsiders.
 */
export function resolveMemberByQrToken(
  rawToken,
  activeGymMembers = [],
  allMembers = [],
  activeGym = null,
  getGymById = null
) {
  const { displayToken, lookupKey } = extractMemberTokenFromQr(rawToken);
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
    return Boolean(id === lookupKey || (lookupKey.length >= 6 && phone.includes(lookupKey)));
  };

  const found = (activeGymMembers || []).find(matchesMember);
  if (found) {
    return { matched: true, member: found, displayToken, lookupKey, activeGymName };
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
