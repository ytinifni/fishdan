// Small shared helpers

export const uid = () =>
  (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));

const FA_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
export const toFa = (v) => String(v ?? '').replace(/\d/g, (d) => FA_DIGITS[d]);

// Converts Persian/Arabic digits to Latin (for storing page numbers)
export const toEn = (v) =>
  String(v ?? '')
    .replace(/[۰-۹]/g, (d) => d.charCodeAt(0) - 0x06f0)
    .replace(/[٠-٩]/g, (d) => d.charCodeAt(0) - 0x0660);

export const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const dateFmt = new Intl.DateTimeFormat('fa-IR-u-ca-persian', { year: 'numeric', month: 'long', day: 'numeric' });
const shortFmt = new Intl.DateTimeFormat('fa-IR-u-ca-persian', { month: 'long', day: 'numeric' });
export const faDate = (ts) => (ts ? dateFmt.format(new Date(ts)) : '');
export const faShortDate = (ts) => (ts ? shortFmt.format(new Date(ts)) : '');

// Solar Hijri date with Latin digits for file names: 1405-09-25
export const fileDate = (ts = Date.now()) => {
  const parts = new Intl.DateTimeFormat('en-US-u-ca-persian-nu-latn', { year: 'numeric', month: '2-digit', day: '2-digit' })
    .formatToParts(new Date(ts));
  const get = (t) => parts.find((p) => p.type === t)?.value ?? '';
  return `${get('year')}-${get('month')}-${get('day')}`;
};

// Normalize text for search: Arabic ي/ك, diacritics, ZWNJ, kashida
export const norm = (s) =>
  toEn(s)
    .toLowerCase()
    .replace(/[يى]/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/[ؤ]/g, 'و')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/[ً-ٰٟـ]/g, '')
    .replace(/[‌‏‎]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

// Highlight the search terms in the text (on already escaped text)
export function highlight(text, query) {
  const safe = esc(text);
  const q = norm(query);
  if (!q) return safe;
  // Mapping characters between the normalized and the original text is not trivial;
  // for simplicity we build a lenient regex for each search word.
  const words = q.split(' ').filter((w) => w.length > 1);
  if (!words.length) return safe;
  const flex = (w) =>
    [...w]
      .map((ch) => {
        if (ch === 'ی') return '[یيى]';
        if (ch === 'ک') return '[کك]';
        if (ch === 'ا') return '[اأإآ]';
        if (ch === 'و') return '[وؤ]';
        if (ch === 'ه') return '[هة]';
        if (/\d/.test(ch)) return `[${ch}${FA_DIGITS[ch]}${String.fromCharCode(0x0660 + Number(ch))}]`;
        return ch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      })
      .join('[\\u064B-\\u065F\\u0670\\u0640\\u200c]*');
  try {
    const re = new RegExp(`(${words.map(flex).join('|')})`, 'gi');
    return safe.replace(re, '<mark>$1</mark>');
  } catch {
    return safe;
  }
}

export const debounce = (fn, ms) => {
  let t;
  const d = (...a) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...a), ms);
  };
  d.flush = (...a) => {
    clearTimeout(t);
    fn(...a);
  };
  d.cancel = () => clearTimeout(t);
  return d;
};

// Stable color for books without a cover photo
const COVER_COLORS = ['#7a3b2e', '#2f4f6f', '#3d5a40', '#6b4c7a', '#8a6a2f', '#2e5e5e', '#5a3d2b', '#4a4e69', '#7d4e57', '#355c4b'];
export const coverColor = (key) => {
  let h = 0;
  for (const ch of String(key)) h = (h * 31 + ch.codePointAt(0)) >>> 0;
  return COVER_COLORS[h % COVER_COLORS.length];
};

// ---------- Robust image loading ----------

export class ImageLoadError extends Error {
  constructor(code) {
    super(`image: ${code}`);
    this.code = code; // heic | unreadable | empty | format
  }
}

// The real file type from the first few bytes (extension and type are unreliable on phones)
async function sniffImage(file) {
  let head;
  try {
    head = new Uint8Array(await file.slice(0, 32).arrayBuffer());
  } catch {
    throw new ImageLoadError('unreadable'); // e.g. a photo that only exists in cloud storage
  }
  if (!head.length) throw new ImageLoadError('empty');
  const brand = String.fromCharCode(...head.slice(4, 12));
  return /^ftyp(heic|heix|hevc|hevx|heim|heis|mif1|msf1)/.test(brand) ? 'heic' : '';
}

/**
 * Opens an image and draws it onto a canvas (on a white background), at most maxSide in size.
 * First tries <img> (lighter on phones for very large photos, and honors EXIF rotation),
 * then falls back to createImageBitmap.
 */
export async function loadImage(file, maxSide = 2600) {
  const kind = await sniffImage(file);
  const url = URL.createObjectURL(file);
  let src = null;
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    if (img.naturalWidth) src = img;
  } catch {
    /* fall back to the second method */
  }
  if (!src) {
    try {
      src = await createImageBitmap(file);
    } catch {
      /* neither method worked */
    }
  }
  if (!src) {
    URL.revokeObjectURL(url);
    throw new ImageLoadError(kind === 'heic' ? 'heic' : 'format');
  }
  const W = src.naturalWidth || src.width;
  const H = src.naturalHeight || src.height;
  const s = Math.min(1, maxSide / Math.max(W, H));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(W * s));
  canvas.height = Math.max(1, Math.round(H * s));
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(src, 0, 0, canvas.width, canvas.height);
  src.close?.();
  URL.revokeObjectURL(url);
  return canvas;
}

// A message the user can understand
export function imageErrorMessage(err) {
  switch (err?.code) {
    case 'heic':
      return 'این عکس با قالب HEIC ذخیره شده که مرورگر آن را باز نمی‌کند. از همین عکس اسکرین‌شات بگیرید و آن را انتخاب کنید، یا در تنظیمات دوربین قالب عکس را JPEG کنید.';
    case 'unreadable':
    case 'empty':
      return 'فایل عکس باز نشد. اگر عکس فقط در فضای ابری (مثل Google Photos) است، اول آن را روی گوشی دانلود کنید، یا مستقیم با دوربین عکس بگیرید.';
    default:
      return 'این عکس باز نشد. عکس دیگری امتحان کنید یا مستقیم با دوربین عکس بگیرید.';
  }
}

// Shrink an image before saving
const drawResized = (file, maxSide) => loadImage(file, maxSide);

// For book covers: a small dataURL
export async function resizeImage(file, maxSide = 480) {
  return (await drawResized(file, maxSide)).toDataURL('image/jpeg', 0.82);
}

// For fiche images (e.g. a photo of a book page): a Blob good enough to read the text
export async function resizeToBlob(file, maxSide = 1800) {
  const canvas = await drawResized(file, maxSide);
  const blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', 0.86));
  return { blob, width: canvas.width, height: canvas.height };
}

export const blobToDataURL = (blob) =>
  new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });

export const dataURLToBlob = async (url) => (await fetch(url)).blob();

// A list of names joined the Persian way, e.g. «الف، ب و ج»
export const joinFa = (list) => {
  const a = list.filter(Boolean);
  return a.length <= 1 ? a.join('') : `${a.slice(0, -1).join('، ')} و ${a[a.length - 1]}`;
};

export const uniqSorted = (arr) =>
  [...new Map(arr.filter(Boolean).map((s) => [norm(s), s])).values()].sort((a, b) => a.localeCompare(b, 'fa'));

export const plural = (n, word) => `${toFa(n)} ${word}`;

// Positive whole number from user input (Persian or Latin digits), or '' if there is none
export const posInt = (v) => {
  const n = parseInt(toEn(v), 10);
  return n > 0 ? n : '';
};

const FA_ORDINALS = ['', 'اول', 'دوم', 'سوم', 'چهارم', 'پنجم', 'ششم', 'هفتم', 'هشتم', 'نهم', 'دهم', 'یازدهم', 'دوازدهم', 'سیزدهم', 'چهاردهم', 'پانزدهم', 'شانزدهم', 'هفدهم', 'هجدهم', 'نوزدهم', 'بیستم'];

// Edition label, e.g. «چاپ سوم»
export const editionFa = (n) => (n ? `چاپ ${FA_ORDINALS[n] || `${toFa(n)}م`}` : '');

// English ordinal for APA references, e.g. 3 → "3rd"
export const ordinalEn = (n) => {
  const t = n % 100;
  return `${n}${t >= 11 && t <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th'}`;
};

// Reading progress of a book in percent, or null if pages or current page are unknown
export const readPercent = (b) =>
  b.pages && b.currentPage ? Math.min(100, Math.round((b.currentPage / b.pages) * 100)) : null;
