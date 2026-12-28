import type { HaikuLines } from '../types';
import type { NebulaRenderer } from './nebulaRenderer';

export type PrintFormatId = 'a5' | 'a4' | 'a3' | 'square';

export interface PrintFormatSpec {
  id: PrintFormatId;
  label: string;
  subtitle: string;
  dimensionsMm: string;
  widthMm: number;
  heightMm: number;
  widthPx: number; // 300 DPI
  heightPx: number; // 300 DPI
  cssPageSize: string;
  ringRadiusRatio: number;
  centerYRatio: number;
}

export const PRINT_FORMATS: readonly PrintFormatSpec[] = [
  {
    id: 'a5',
    label: 'A5',
    subtitle: 'Card / Small Frame',
    dimensionsMm: '148 × 210 mm',
    widthMm: 148,
    heightMm: 210,
    widthPx: 1748,
    heightPx: 2480,
    cssPageSize: '148mm 210mm',
    ringRadiusRatio: 0.315,
    centerYRatio: 0.475,
  },
  {
    id: 'a4',
    label: 'A4',
    subtitle: 'Standard Print',
    dimensionsMm: '210 × 297 mm',
    widthMm: 210,
    heightMm: 297,
    widthPx: 2480,
    heightPx: 3508,
    cssPageSize: 'A4 portrait',
    ringRadiusRatio: 0.315,
    centerYRatio: 0.475,
  },
  {
    id: 'a3',
    label: 'A3',
    subtitle: 'Wall Poster',
    dimensionsMm: '297 × 420 mm',
    widthMm: 297,
    heightMm: 420,
    widthPx: 3508,
    heightPx: 4961,
    cssPageSize: 'A3 portrait',
    ringRadiusRatio: 0.31,
    centerYRatio: 0.475,
  },
  {
    id: 'square',
    label: 'Square',
    subtitle: 'Gallery Print',
    dimensionsMm: '200 × 200 mm',
    widthMm: 200,
    heightMm: 200,
    widthPx: 2362,
    heightPx: 2362,
    cssPageSize: '200mm 200mm',
    ringRadiusRatio: 0.305,
    centerYRatio: 0.485,
  },
];

export interface SharedHaikuPayload {
  lines: HaikuLines;
  masterSeed: number;
  createdAt: number;
}

const HASH_PREFIX = '#haiko=';

function toBase64Url(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64Url(encoded: string): string {
  const base64 = encoded.replace(/-/g, '+').replace(/_/g, '/');
  const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

/**
 * Builds a deterministic zero-backend interactive link for a preserved haiku.
 */
export function buildShareUrl(payload: SharedHaikuPayload): string {
  const compact = JSON.stringify({
    l: payload.lines,
    s: payload.masterSeed,
    t: payload.createdAt,
  });
  const encoded = toBase64Url(compact);
  if (typeof window === 'undefined') return `${HASH_PREFIX}${encoded}`;
  const base =
    window.location.protocol === 'file:'
      ? 'https://ananalogic.github.io/haikoo/'
      : `${window.location.origin}${window.location.pathname}`;
  return `${base}${HASH_PREFIX}${encoded}`;
}

/**
 * Decodes a shared haiku from `window.location.hash` if present and valid.
 */
export function parseSharedHaikuFromHash(hash: string): SharedHaikuPayload | null {
  if (!hash || !hash.startsWith(HASH_PREFIX)) return null;
  try {
    const raw = hash.slice(HASH_PREFIX.length).trim();
    if (!raw) return null;
    const parsed = JSON.parse(fromBase64Url(raw)) as {
      l?: unknown;
      s?: unknown;
      t?: unknown;
    };
    if (!Array.isArray(parsed.l) || parsed.l.length !== 3) return null;
    const lines: HaikuLines = [
      String(parsed.l[0] ?? '').slice(0, 120),
      String(parsed.l[1] ?? '').slice(0, 120),
      String(parsed.l[2] ?? '').slice(0, 120),
    ];
    if (!lines.some((line) => line.trim().length > 0)) return null;
    const masterSeed =
      typeof parsed.s === 'number' && Number.isFinite(parsed.s)
        ? Math.floor(parsed.s)
        : 424242;
    const createdAt =
      typeof parsed.t === 'number' && Number.isFinite(parsed.t)
        ? parsed.t
        : Date.now();
    return { lines, masterSeed, createdAt };
  } catch {
    return null;
  }
}

export function clearShareHashFromUrl(): void {
  if (typeof window === 'undefined') return;
  if (window.location.hash.startsWith(HASH_PREFIX)) {
    try {
      window.history.replaceState(
        null,
        '',
        `${window.location.pathname}${window.location.search}`,
      );
    } catch {
      // Ignore on restricted origins
    }
  }
}

/**
 * Draws the crisp vector `haiko` open-circle wordmark centered at (cx, cy).
 */
function drawHaikoWordmark(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  heightPx: number,
  color = '#A6A6A6',
): void {
  const scale = heightPx / 26;
  const widthPx = 86 * scale;
  ctx.save();
  ctx.translate(cx - widthPx * 0.5, cy - heightPx * 0.5);
  ctx.scale(scale, scale);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 1.65;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // h
  ctx.beginPath();
  ctx.moveTo(2, 2.2);
  ctx.lineTo(2, 23.8);
  ctx.moveTo(2, 16.5);
  ctx.arc(8.6, 16.5, 6.6, Math.PI, 0, false);
  ctx.lineTo(15.2, 23.8);
  ctx.stroke();

  // a
  ctx.beginPath();
  ctx.arc(28.6, 16.8, 6.9, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(35.5, 9.9);
  ctx.lineTo(35.5, 23.8);
  ctx.stroke();

  // i
  ctx.beginPath();
  ctx.moveTo(43.2, 9.9);
  ctx.lineTo(43.2, 23.8);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(43.2, 4.2, 1.05, 0, Math.PI * 2);
  ctx.fill();

  // k
  ctx.beginPath();
  ctx.moveTo(51, 2.2);
  ctx.lineTo(51, 23.8);
  ctx.moveTo(51.3, 17.1);
  ctx.lineTo(61.2, 9.9);
  ctx.moveTo(55.0, 14.4);
  ctx.lineTo(62.0, 23.8);
  ctx.stroke();

  // open-top o (1 o'clock to 11 o'clock)
  ctx.beginPath();
  ctx.arc(75.1, 16.8, 6.9, -Math.PI / 3, (4 * Math.PI) / 3, false);
  ctx.stroke();

  ctx.restore();
}

/**
 * Renders a crisp high-resolution canvas containing the Arrival ink ring,
 * centered poetic typography, compact date stamp, and subtle `haiko` footer mark.
 */
export function renderHaikuExportCanvas(
  renderer: NebulaRenderer,
  options: {
    lines: HaikuLines;
    formattedDate: string;
    width: number;
    height: number;
    ringRadiusRatio?: number;
    centerYRatio?: number;
  },
): HTMLCanvasElement {
  const { lines, formattedDate, width, height, ringRadiusRatio, centerYRatio } = options;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const { cx, cy, baseR } = renderer.renderToCanvas(ctx, width, height, {
    ringRadiusRatio: ringRadiusRatio ?? 0.31,
    centerYRatio: centerYRatio ?? 0.48,
  });

  // Auto-fit serif font size cleanly inside the inner diameter of the ink circle
  const poeticFontFamily =
    '"Iowan Old Style", "Palatino Linotype", "Book Antiqua", Palatino, Georgia, serif';
  const monoFontFamily =
    'ui-monospace, "SF Mono", Menlo, Monaco, Consolas, monospace';

  const maxLineWidth = baseR * 1.56;
  let fontSize = Math.round(baseR * 0.145);
  const nonEmptyLines = lines.map((l) => l.trim()).filter(Boolean);

  ctx.font = `400 ${fontSize}px ${poeticFontFamily}`;
  for (const line of nonEmptyLines) {
    const measured = ctx.measureText(line).width;
    if (measured > maxLineWidth && measured > 0) {
      fontSize = Math.floor(fontSize * (maxLineWidth / measured));
      ctx.font = `400 ${fontSize}px ${poeticFontFamily}`;
    }
  }

  const lineHeight = fontSize * 1.62;
  const poemBlockHeight = (lines.length - 1) * lineHeight;
  const poemStartY = cy - poemBlockHeight * 0.5 - fontSize * 0.32;

  ctx.save();
  ctx.fillStyle = '#2D2D2D';
  ctx.font = `400 ${fontSize}px ${poeticFontFamily}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  lines.forEach((line, idx) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    ctx.fillText(trimmed, cx, poemStartY + idx * lineHeight);
  });

  // Compact uppercase date stamp well inside the lower arc of the circle
  let dateFontSize = Math.max(9, Math.round(fontSize * 0.28));
  const spacedDate = Array.from(formattedDate).join('\u200A');
  ctx.font = `400 ${dateFontSize}px ${monoFontFamily}`;
  const maxDateWidth = baseR * 1.12;
  const dateMeasured = ctx.measureText(spacedDate).width;
  if (dateMeasured > maxDateWidth && dateMeasured > 0) {
    dateFontSize = Math.max(8, Math.floor(dateFontSize * (maxDateWidth / dateMeasured)));
    ctx.font = `400 ${dateFontSize}px ${monoFontFamily}`;
  }
  const dateY = poemStartY + poemBlockHeight + fontSize * 1.75;
  ctx.fillStyle = '#6B6B74';
  ctx.fillText(spacedDate, cx, dateY);

  // Subtle `haiko` vector wordmark anchored in the quiet lower gallery margin
  const markHeight = Math.max(18, Math.round(Math.min(width, height) * 0.022));
  const markY = height - Math.round(height * 0.058);
  drawHaikoWordmark(ctx, cx, markY, markHeight, '#A6A6A6');

  ctx.restore();
  return canvas;
}

/**
 * Builds a valid, 100% offline single-page PDF (`%PDF-1.4`) sized to the exact physical
 * millimeter dimensions (A5 / A4 / A3 / Square) embedding the high-res canvas as JPEG.
 */
export function buildSinglePagePdfBlob(
  canvas: HTMLCanvasElement,
  spec: PrintFormatSpec,
): Blob {
  const dataUrl = canvas.toDataURL('image/jpeg', 0.95);
  const base64 = dataUrl.split(',')[1] ?? '';
  const binary = atob(base64);
  const jpegBytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    jpegBytes[i] = binary.charCodeAt(i);
  }

  const mmToPt = 72 / 25.4;
  const pageW = (spec.widthMm * mmToPt).toFixed(2);
  const pageH = (spec.heightMm * mmToPt).toFixed(2);
  const imgW = canvas.width;
  const imgH = canvas.height;

  const encoder = new TextEncoder();
  const chunks: Uint8Array[] = [];
  let offset = 0;

  const pushBytes = (bytes: Uint8Array) => {
    chunks.push(bytes);
    offset += bytes.length;
  };
  const pushStr = (str: string) => pushBytes(encoder.encode(str));

  // PDF header + binary marker
  pushBytes(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34, 0x0a, 0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));

  const offsets: number[] = [0];

  // 1: Catalog
  offsets.push(offset);
  pushStr('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

  // 2: Pages
  offsets.push(offset);
  pushStr('2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n');

  // 3: Page with exact physical MediaBox
  offsets.push(offset);
  pushStr(
    `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW} ${pageH}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n`,
  );

  // 4: Embedded high-res JPEG XObject
  offsets.push(offset);
  pushStr(
    `4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${imgW} /Height ${imgH} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.length} >>\nstream\n`,
  );
  pushBytes(jpegBytes);
  pushStr('\nendstream\nendobj\n');

  // 5: Content stream placing image edge-to-edge on the page
  const contentStream = `q ${pageW} 0 0 ${pageH} 0 0 cm /Im0 Do Q\n`;
  offsets.push(offset);
  pushStr(
    `5 0 obj\n<< /Length ${contentStream.length} >>\nstream\n${contentStream}endstream\nendobj\n`,
  );

  // Cross-reference table
  const xrefOffset = offset;
  pushStr(`xref\n0 ${offsets.length}\n`);
  pushStr('0000000000 65535 f \n');
  for (let i = 1; i < offsets.length; i++) {
    pushStr(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  }

  pushStr(
    `trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`,
  );

  return new Blob(chunks as BlobPart[], { type: 'application/pdf' });
}

export function slugifyHaikuFilename(
  lines: HaikuLines,
  suffix: string,
  ext: 'png' | 'pdf' = 'png',
): string {
  const firstWords = lines
    .join(' ')
    .toLowerCase()
    .replace(/[^a-z0-9\s]+/g, '')
    .trim()
    .split(/\s+/)
    .slice(0, 4)
    .join('-');
  return `haiko-${firstWords || 'poem'}-${suffix}.${ext}`;
}

export function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Failed to export PNG blob'));
    }, 'image/png');
  });
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

/**
 * Copies text to clipboard with an offline execCommand fallback.
 */
export async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to legacy textarea copy
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

/**
 * Computes safe export pixel dimensions for the selected format.
 * Mobile Safari enforces a ~16.7 MP canvas ceiling; scaling down gently on coarse-pointer
 * mobile devices keeps A3 razor-sharp (~254 DPI) without hitting Safari's OOM cap.
 */
export function getSafeExportDimensions(spec: PrintFormatSpec): {
  width: number;
  height: number;
} {
  const isMobileDevice =
    typeof window !== 'undefined' &&
    (window.matchMedia?.('(pointer: coarse)').matches || window.innerWidth < 640);
  const maxPixels = isMobileDevice ? 13_000_000 : 22_000_000;
  const totalPixels = spec.widthPx * spec.heightPx;
  if (totalPixels <= maxPixels) {
    return { width: spec.widthPx, height: spec.heightPx };
  }
  const scale = Math.sqrt(maxPixels / totalPixels);
  return {
    width: Math.round(spec.widthPx * scale),
    height: Math.round(spec.heightPx * scale),
  };
}

/**
 * Triggers top-level `window.print()` synchronously using a temporary `@media print`
 * container holding the already-rendered canvas. Works reliably on iOS Safari,
 * Android Chrome, and Desktop browsers (unlike hidden 0x0 iframes, which mobile ignores).
 */
export function printCanvasAtFormat(
  canvas: HTMLCanvasElement,
  spec: PrintFormatSpec,
): void {
  const existingRoot = document.getElementById('haiko-print-root');
  existingRoot?.remove();
  const existingStyle = document.getElementById('haiko-print-style');
  existingStyle?.remove();

  const style = document.createElement('style');
  style.id = 'haiko-print-style';
  style.textContent = `
    @page {
      size: ${spec.cssPageSize};
      margin: 0;
    }
    #haiko-print-root {
      display: none;
    }
    @media print {
      html, body {
        margin: 0 !important;
        padding: 0 !important;
        width: 100% !important;
        height: 100% !important;
        overflow: visible !important;
        background: #ffffff !important;
      }
      body > *:not(#haiko-print-root) {
        display: none !important;
      }
      #haiko-print-root {
        display: flex !important;
        position: fixed !important;
        inset: 0 !important;
        width: 100vw !important;
        height: 100vh !important;
        background: #ffffff !important;
        align-items: center !important;
        justify-content: center !important;
        z-index: 999999 !important;
      }
      #haiko-print-root canvas {
        display: block !important;
        max-width: 100% !important;
        max-height: 100% !important;
        width: auto !important;
        height: auto !important;
        object-fit: contain !important;
      }
    }
  `;

  const root = document.createElement('div');
  root.id = 'haiko-print-root';
  root.setAttribute('aria-hidden', 'true');
  root.appendChild(canvas);

  document.head.appendChild(style);
  document.body.appendChild(root);

  let cleaned = false;
  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    window.removeEventListener('afterprint', cleanup);
    root.remove();
    style.remove();
  };

  window.addEventListener('afterprint', cleanup, { once: true });
  // Fallback cleanup for mobile browsers that don't fire afterprint reliably
  window.setTimeout(cleanup, 60_000);

  window.print();
}
