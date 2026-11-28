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
