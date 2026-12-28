import type { HaikuLines } from '../types';
import type { NebulaRenderer } from './nebulaRenderer';

export type PrintFormatId = 'a5' | 'a4' | 'a3' | 'square';

export interface PrintFormatSpec {
  id: PrintFormatId;
  label: string;
  subtitle: string;
  dimensionsMm: string;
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

export function slugifyHaikuFilename(lines: HaikuLines, suffix: string): string {
  const firstWords = lines
    .join(' ')
    .toLowerCase()
    .replace(/[^a-z0-9\s]+/g, '')
    .trim()
    .split(/\s+/)
    .slice(0, 4)
    .join('-');
  return `haiko-${firstWords || 'poem'}-${suffix}.png`;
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
 * Opens the system print dialog pre-sized to the chosen A5 / A4 / A3 / Square paper format
 * using an isolated hidden iframe so the live app UI is untouched.
 */
export function printArtworkAtFormat(
  dataUrl: string,
  spec: PrintFormatSpec,
  title: string,
): void {
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.setAttribute('aria-hidden', 'true');
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow?.document;
  if (!doc || !iframe.contentWindow) {
    document.body.removeChild(iframe);
    return;
  }

  doc.open();
  doc.write(`<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <title>${title.replace(/</g, '&lt;')}</title>
    <style>
      @page {
        size: ${spec.cssPageSize};
        margin: 0;
      }
      html, body {
        margin: 0;
        padding: 0;
        width: 100%;
        height: 100%;
        background: #ffffff;
        display: flex;
        align-items: center;
        justify-content: center;
      }
      img {
        display: block;
        width: 100%;
        height: 100%;
        object-fit: contain;
      }
    </style>
  </head>
  <body>
    <img src="${dataUrl}" alt="haiko print" />
  </body>
</html>`);
  doc.close();

  const cleanup = () => {
    window.setTimeout(() => {
      if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
    }, 600);
  };

  const triggerPrint = () => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } finally {
      cleanup();
    }
  };

  const img = doc.querySelector('img');
  if (img && !img.complete) {
    img.onload = triggerPrint;
    img.onerror = cleanup;
  } else {
    window.setTimeout(triggerPrint, 80);
  }
}
