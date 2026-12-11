import { create } from 'qrcode';

/**
 * QR code for `text` as an SVG data URI (`<img src="…">` in certificate templates). Built
 * synchronously and offline, so the PDF renderer never fetches anything. The URI only contains
 * base64 characters, so HTML-escaping it is a no-op.
 */
export function qrCodeDataUri(text: string, margin = 2): string {
  const qr = create(text, { errorCorrectionLevel: 'M' });
  const size = qr.modules.size;
  let path = '';
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (qr.modules.get(y, x)) path += `M${x + margin} ${y + margin}h1v1h-1z`;
    }
  }
  const full = size + margin * 2;
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${full} ${full}" shape-rendering="crispEdges">` +
    `<rect width="${full}" height="${full}" fill="#fff"/><path d="${path}" fill="#000"/></svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
}
