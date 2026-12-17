// Persian text recognition from photos, entirely on the device (Tesseract + Persian language data)
//
// The engine files live in vendor/tesseract and are only downloaded the first time
// the feature is used (about 4 MB). The service worker caches them so that afterwards
// it works offline too.

import { esc, loadImage, imageErrorMessage } from './util.js';
import { icon, sheet, toast } from './ui.js';

const base = () => new URL('vendor/tesseract/', document.baseURI).href;

let workerPromise = null;
let onLog = null;

async function getWorker() {
  workerPromise ??= (async () => {
    const { default: Tesseract } = await import('../vendor/tesseract/tesseract.esm.min.js');
    return Tesseract.createWorker('fas', 1, {
      workerPath: `${base()}worker.min.js`,
      corePath: `${base()}core`,
      langPath: `${base()}lang`,
      workerBlobURL: false, // So the service worker can cache the files
      cacheMethod: 'none', // Caching is handled by the service worker
      gzip: true,
      logger: (m) => onLog?.(m),
    });
  })().catch((e) => {
    workerPromise = null;
    throw e;
  });
  return workerPromise;
}

// For "prepare for offline use" in settings
export async function prepareOffline(progress) {
  onLog = progress;
  try {
    await getWorker();
  } finally {
    onLog = null;
  }
}

export async function isReadyOffline() {
  if (!('caches' in window)) return false;
  return !!(await caches.match(`${base()}lang/fas.traineddata.gz`));
}

// Clean up the output: lines of one paragraph are joined, Arabic letters normalized
export function cleanText(raw) {
  return raw
    .replace(/ي/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/\r/g, '')
    .split(/\n\s*\n/)
    .map((para) =>
      para
        .split('\n')
        .map((l) => l.trim())
        // Meaningless lines (no letter or digit at all) are dropped
        .filter((l) => /[؀-ۿA-Za-z0-9]/.test(l))
        .join(' '),
    )
    .filter(Boolean)
    // A paragraph that ends mid-sentence is really a continuation of the same paragraph
    .reduce((out, p) => {
      if (out.length && !/[.!؟?:»"…]$/.test(out[out.length - 1])) out[out.length - 1] += ` ${p}`;
      else out.push(p);
      return out;
    }, [])
    .join('\n\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/ +([،؛:.!؟?)\]»])/g, '$1')
    .replace(/([(\[«]) +/g, '$1')
    .trim();
}

/**
 * Prepares a region of the image for recognition: upscales to the target width and
 * (in gray mode) converts to grayscale so paper color and shadows are less confusing.
 */
function prepCrop(src, r, target, gray = true) {
  const up = Math.max(1, Math.min(3, target / r.w)); // Only upscale, never downscale
  const c = document.createElement('canvas');
  c.width = Math.round(r.w * up);
  c.height = Math.round(r.h * up);
  const cx = c.getContext('2d', { willReadFrequently: true });
  cx.imageSmoothingQuality = 'high';
  cx.drawImage(src, r.x, r.y, r.w, r.h, 0, 0, c.width, c.height);
  if (gray) {
    const img = cx.getImageData(0, 0, c.width, c.height);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      d[i] = d[i + 1] = d[i + 2] = (d[i] * 299 + d[i + 1] * 587 + d[i + 2] * 114) / 1000;
    }
    cx.putImageData(img, 0, 0);
  }
  return c;
}

/**
 * How many text lines are in the image? (horizontal ink profile in narrow vertical strips)
 * Tesseract sometimes skips a whole line; this count lets us detect that.
 * Narrow strips keep a skewed photo from merging lines; taking the max over strips keeps
 * a dark frame edge or the short last line of a paragraph from spoiling the count.
 */
function countRows(c) {
  const w = c.width, h = c.height;
  const d = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data;
  // Otsu threshold to separate ink from paper
  const hist = new Uint32Array(256);
  for (let i = 0; i < d.length; i += 4) hist[d[i]]++;
  const n = w * h;
  let sum = 0;
  for (let v = 0; v < 256; v++) sum += v * hist[v];
  let sB = 0, wB = 0, bestVar = 0, th = 128;
  for (let v = 0; v < 256; v++) {
    wB += hist[v];
    if (!wB) continue;
    const wF = n - wB;
    if (!wF) break;
    sB += v * hist[v];
    const between = wB * wF * (sB / wB - (sum - sB) / wF) ** 2;
    if (between > bestVar) { bestVar = between; th = v; }
  }
  const strip = (f0, f1) => {
    const x0 = Math.round(w * f0), x1 = Math.round(w * f1);
    const prof = new Float32Array(h);
    let max = 0;
    for (let y = 0; y < h; y++) {
      let k = 0;
      for (let x = x0; x < x1; x++) if (d[(y * w + x) * 4] < th) k++;
      prof[y] = k / (x1 - x0);
      if (prof[y] > max) max = prof[y];
    }
    const on = max * 0.15, minH = h * 0.02;
    let rows = 0, inRow = false, len = 0;
    for (let y = 0; y <= h; y++) {
      if (y < h && prof[y] > on) {
        if (!inRow) { inRow = true; len = 0; }
        len++;
      } else if (inRow) {
        inRow = false;
        if (len >= minH) rows++;
      }
    }
    return rows;
  };
  let most = 0;
  for (let f = 0.05; f < 0.9; f += 0.1) most = Math.max(most, strip(f, f + 0.1));
  return most;
}

const textLines = (t) => t.split('\n').filter((l) => /[؀-ۿ]/.test(l)).length;
const letterCount = (t) => (t.match(/[؀-ۿ]/g) || []).length;

// If a line was skipped, recognition is retried with these settings (in order)
const RETRIES = [
  { target: 2000, gray: true, psm: '4' },
  { target: 1600, gray: false, psm: '6' },
  { target: 2400, gray: true, psm: '6' },
];

/** Reads one region of the image; with a crop box, retries a few times to recover skipped lines */
async function recognizeRegion(worker, src, r, boxed, onRetry) {
  const first = prepCrop(src, r, 1600);
  // With a crop box: a single column of text (PSM 4); without: automatic page analysis (PSM 3)
  await worker.setParameters({ tessedit_pageseg_mode: boxed ? '4' : '3' });
  let text = (await worker.recognize(first)).data.text || '';
  if (!boxed) return text;
  const rows = countRows(first);
  for (const t of RETRIES) {
    if (textLines(text) >= rows) break;
    onRetry?.();
    await worker.setParameters({ tessedit_pageseg_mode: t.psm });
    const again = (await worker.recognize(prepCrop(src, r, t.target, t.gray))).data.text || '';
    if (letterCount(again) > letterCount(text)) text = again;
  }
  return text;
}

// ---------- Crop and read dialog ----------

/**
 * source: image File or Blob
 * onDone(text, { attach }): attach is only meaningful when canAttach is set
 */
export function openOcr(source, { onDone, canAttach = false }) {
  let img = null; // Original ImageBitmap
  let rot = 0; // 0, 90, 180, 270
  let work = null; // Canvas in the correct orientation
  let sel = null; // {x,y,w,h} in work-canvas pixels
  let busy = false;

  sheet(
    `<div class="ocr">
      <h2>${icon('scan')}متن از عکس</h2>
      <p class="hint" data-hint>با انگشت دور پاراگرافی که می‌خواهید کادر بکشید تا دقیق‌تر و سریع‌تر خوانده شود. اگر کادر نکشید، کل عکس خوانده می‌شود.</p>
      <div class="crop-stage">
        <canvas class="crop-img"></canvas>
        <div class="crop-box" hidden></div>
      </div>
      <div class="row-start crop-tools">
        <button type="button" class="btn small ghost" data-rotate>${icon('rotate')}چرخاندن</button>
        <button type="button" class="btn small ghost" data-clear hidden>${icon('close')}برداشتن کادر</button>
      </div>
      <div class="ocr-progress" hidden>
        <div class="bar"><i></i></div>
        <span></span>
      </div>
      <label class="field" data-result hidden>
        <span>متن خوانده‌شده — پیش از افزودن، اشتباه‌ها را درست کنید</span>
        <textarea rows="7"></textarea>
      </label>
      ${canAttach ? '<label class="check" data-attach-row><input type="checkbox" name="attach"> عکس هم به فیش پیوست شود</label>' : ''}
      <div class="row-end">
        <button type="button" class="btn ghost" data-close>انصراف</button>
        <button type="button" class="btn" data-again hidden>${icon('scan')}دوباره</button>
        <button type="button" class="btn primary" data-read>${icon('scan')}خواندن متن</button>
        <button type="button" class="btn primary" data-use hidden>${icon('check')}افزودن به فیش</button>
      </div>
    </div>`,
    async (d) => {
      const $ = (s) => d.querySelector(s);
      const view = $('.crop-img');
      const stage = $('.crop-stage');
      const box = $('.crop-box');
      const progress = $('.ocr-progress');
      const bar = $('.ocr-progress i');
      const status = $('.ocr-progress span');

      d.addEventListener('close', () => {
        onLog = null;
        img?.close?.();
      });

      // Before the image loads, so "cancel" also works during the first few seconds
      $('[data-close]').onclick = () => d.close();

      // ---- Loading and rotating the image ----
      const MAX = 2600;
      progress.hidden = false;
      status.textContent = 'در حال باز کردن عکس…';
      try {
        img = await loadImage(source, MAX); // Canvas, at most MAX pixels
      } catch (err) {
        console.warn(err);
        toast(imageErrorMessage(err), { ms: 8000 });
        d.close();
        return;
      } finally {
        progress.hidden = true;
      }
      if (!d.open) return; // "Cancel" was pressed in the meantime
      const paint = () => {
        const s = Math.min(1, MAX / Math.max(img.width, img.height));
        const w = Math.round(img.width * s);
        const h = Math.round(img.height * s);
        const turned = rot % 180 !== 0;
        work = document.createElement('canvas');
        work.width = turned ? h : w;
        work.height = turned ? w : h;
        const ctx = work.getContext('2d');
        ctx.translate(work.width / 2, work.height / 2);
        ctx.rotate((rot * Math.PI) / 180);
        ctx.drawImage(img, -w / 2, -h / 2, w, h);
        view.width = work.width;
        view.height = work.height;
        view.getContext('2d').drawImage(work, 0, 0);
        setSel(null);
      };
      const setSel = (r) => {
        sel = r && r.w > 20 && r.h > 20 ? r : null;
        box.hidden = !sel;
        $('[data-clear]').hidden = !sel;
        if (!sel) return;
        const k = view.clientWidth / work.width;
        Object.assign(box.style, {
          left: `${view.offsetLeft + sel.x * k}px`,
          top: `${view.offsetTop + sel.y * k}px`,
          width: `${sel.w * k}px`,
          height: `${sel.h * k}px`,
        });
      };
      paint();
      $('[data-rotate]').onclick = () => {
        rot = (rot + 90) % 360;
        paint();
      };
      $('[data-clear]').onclick = () => setSel(null);

      // ---- Dragging the crop box ----
      let start = null;
      const point = (e) => {
        const r = view.getBoundingClientRect();
        const k = work.width / r.width;
        return {
          x: Math.max(0, Math.min(work.width, (e.clientX - r.left) * k)),
          y: Math.max(0, Math.min(work.height, (e.clientY - r.top) * k)),
        };
      };
      stage.addEventListener('pointerdown', (e) => {
        if (busy) return;
        start = point(e);
        stage.setPointerCapture(e.pointerId);
      });
      stage.addEventListener('pointermove', (e) => {
        if (!start) return;
        const p = point(e);
        setSel({ x: Math.min(start.x, p.x), y: Math.min(start.y, p.y), w: Math.abs(p.x - start.x), h: Math.abs(p.y - start.y) });
      });
      const end = () => (start = null);
      stage.addEventListener('pointerup', end);
      stage.addEventListener('pointercancel', end);

      // ---- Reading ----
      const STATUS = {
        'loading tesseract core': 'آماده‌سازی موتور (فقط بار اول)…',
        'initializing tesseract': 'آماده‌سازی موتور…',
        'loading language traineddata': 'بارگیری داده‌ی زبان فارسی (فقط بار اول)…',
        'initializing api': 'آماده‌سازی…',
        'recognizing text': 'در حال خواندن متن…',
      };
      const read = async () => {
        if (busy) return;
        busy = true;
        progress.hidden = false;
        $('[data-read]').disabled = true;
        $('[data-again]').disabled = true;
        bar.style.width = '4%';
        status.textContent = 'آماده‌سازی…';
        onLog = (m) => {
          status.textContent = STATUS[m.status] || 'در حال کار…';
          if (typeof m.progress === 'number') bar.style.width = `${Math.max(4, Math.round(m.progress * 100))}%`;
        };
        try {
          const worker = await getWorker();
          // The selected region; small regions are upscaled so they read better
          const r = sel || { x: 0, y: 0, w: work.width, h: work.height };
          const raw = await recognizeRegion(worker, work, r, !!sel, () => {
            onLog = null;
            status.textContent = 'بررسی دوباره‌ی سطرهای جاافتاده…';
            bar.style.width = '90%';
          });
          const text = cleanText(raw);
          $('[data-result]').hidden = false;
          $('[data-result] textarea').value = text;
          $('[data-hint]').hidden = true;
          $('[data-read]').hidden = true;
          $('[data-use]').hidden = false;
          $('[data-again]').hidden = false;
          if (!text) toast('متنی پیدا نشد؛ کادر را دقیق‌تر بکشید یا عکس واضح‌تری بگیرید.', { ms: 5000 });
          $('[data-result] textarea').focus();
        } catch (err) {
          console.error(err);
          toast(navigator.onLine ? 'خواندن متن ناموفق بود' : 'بار اول برای آماده‌سازی تشخیص متن، اینترنت لازم است', { ms: 5000 });
        } finally {
          busy = false;
          onLog = null;
          progress.hidden = true;
          $('[data-read]').disabled = false;
          $('[data-again]').disabled = false;
        }
      };
      $('[data-read]').onclick = read;
      $('[data-again]').onclick = read;
      $('[data-use]').onclick = () => {
        const text = $('[data-result] textarea').value.trim();
        if (!text) return toast('متنی برای افزودن نیست');
        onDone(text, { attach: !!d.querySelector('input[name=attach]')?.checked });
        d.close();
      };
    },
  );
}

export const ocrStatusHTML = (ready) =>
  ready
    ? `<p class="status ok">${esc('آماده است و بدون اینترنت هم کار می‌کند.')}</p>`
    : `<p class="status">${esc('بار اول که استفاده شود، حدود ۴ مگابایت دانلود می‌کند.')}</p>`;
