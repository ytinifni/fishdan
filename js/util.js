// ابزارهای کوچک مشترک

export const uid = () =>
  (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));

const FA_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
export const toFa = (v) => String(v ?? '').replace(/\d/g, (d) => FA_DIGITS[d]);

// ارقام فارسی/عربی را به لاتین برمی‌گرداند (برای ذخیره‌ی شماره صفحه)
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

// تاریخ شمسی با ارقام لاتین برای نام فایل: 1405-09-25
export const fileDate = (ts = Date.now()) => {
  const parts = new Intl.DateTimeFormat('en-US-u-ca-persian-nu-latn', { year: 'numeric', month: '2-digit', day: '2-digit' })
    .formatToParts(new Date(ts));
  const get = (t) => parts.find((p) => p.type === t)?.value ?? '';
  return `${get('year')}-${get('month')}-${get('day')}`;
};

// یکسان‌سازی متن برای جستجو: ي/ك عربی، اعراب، نیم‌فاصله، کشیده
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

// برجسته کردن کلمه‌ی جستجو در متن (روی متن escape‌شده)
export function highlight(text, query) {
  const safe = esc(text);
  const q = norm(query);
  if (!q) return safe;
  // نگاشت کاراکتر به کاراکتر بین متن نرمال و اصلی ساده نیست؛
  // برای سادگی روی هر کلمه‌ی جستجو یک regex منعطف می‌سازیم.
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

// رنگ پایدار برای جلد کتاب‌های بی‌عکس
const COVER_COLORS = ['#7a3b2e', '#2f4f6f', '#3d5a40', '#6b4c7a', '#8a6a2f', '#2e5e5e', '#5a3d2b', '#4a4e69', '#7d4e57', '#355c4b'];
export const coverColor = (key) => {
  let h = 0;
  for (const ch of String(key)) h = (h * 31 + ch.codePointAt(0)) >>> 0;
  return COVER_COLORS[h % COVER_COLORS.length];
};

// ---------- بارگذاری مطمئن عکس ----------

export class ImageLoadError extends Error {
  constructor(code) {
    super(`image: ${code}`);
    this.code = code; // heic | unreadable | empty | format
  }
}

// نوع واقعی فایل از روی چند بایت اول (پسوند و type روی گوشی قابل اعتماد نیست)
async function sniffImage(file) {
  let head;
  try {
    head = new Uint8Array(await file.slice(0, 32).arrayBuffer());
  } catch {
    throw new ImageLoadError('unreadable'); // مثلاً عکسی که فقط در فضای ابری است
  }
  if (!head.length) throw new ImageLoadError('empty');
  const brand = String.fromCharCode(...head.slice(4, 12));
  return /^ftyp(heic|heix|hevc|hevx|heim|heis|mif1|msf1)/.test(brand) ? 'heic' : '';
}

/**
 * عکس را باز می‌کند و حداکثر در اندازه‌ی maxSide روی canvas (با زمینه‌ی سفید) می‌کشد.
 * اول با <img> (روی گوشی برای عکس‌های خیلی بزرگ کم‌مصرف‌تر است و چرخش EXIF را رعایت می‌کند)،
 * اگر نشد با createImageBitmap.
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
    /* می‌رویم سراغ راه دوم */
  }
  if (!src) {
    try {
      src = await createImageBitmap(file);
    } catch {
      /* هیچ‌کدام نتوانست */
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

// پیام قابل‌فهم برای کاربر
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

// کوچک کردن عکس پیش از ذخیره
const drawResized = (file, maxSide) => loadImage(file, maxSide);

// برای جلد کتاب: dataURL کوچک
export async function resizeImage(file, maxSide = 480) {
  return (await drawResized(file, maxSide)).toDataURL('image/jpeg', 0.82);
}

// برای تصویر فیش (مثلاً عکس صفحه‌ی کتاب): Blob با کیفیت کافی برای خواندن متن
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

// فهرست نام‌ها به فارسی: «الف، ب و ج»
export const joinFa = (list) => {
  const a = list.filter(Boolean);
  return a.length <= 1 ? a.join('') : `${a.slice(0, -1).join('، ')} و ${a[a.length - 1]}`;
};

export const uniqSorted = (arr) =>
  [...new Map(arr.filter(Boolean).map((s) => [norm(s), s])).values()].sort((a, b) => a.localeCompare(b, 'fa'));

export const plural = (n, word) => `${toFa(n)} ${word}`;
