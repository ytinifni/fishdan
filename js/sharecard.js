// Builds an image card from a fiche for a story or post (Instagram, Telegram, …)
// Everything is drawn on a canvas; the output is a 1080px-wide PNG.

import * as store from './store.js';
import { esc, toFa, joinFa, coverColor } from './util.js';
import { icon, sheet, toast } from './ui.js';

export const FORMATS = {
  story: { label: 'استوری', ratio: '۹:۱۶', w: 1080, h: 1920, safeTop: 250, safeBottom: 270, max: 74 },
  post: { label: 'پست', ratio: '۴:۵', w: 1080, h: 1350, safeTop: 80, safeBottom: 80, max: 58 },
  square: { label: 'مربع', ratio: '۱:۱', w: 1080, h: 1080, safeTop: 70, safeBottom: 70, max: 46 },
};

export const THEMES = {
  paper: { label: 'کاغذی', swatch: 'linear-gradient(160deg,#fffcf5 55%,#e6dac4)' },
  night: { label: 'شب', swatch: 'linear-gradient(160deg,#2a211b,#120f0d)' },
  cover: { label: 'جلد کتاب', swatch: null }, // The book's own cover color
  minimal: { label: 'ساده', swatch: 'linear-gradient(90deg,#fbf8f2 80%,var(--tc) 80%)' },
};

const TYPE_COLORS = { quote: '#34598a', summary: '#3f7a4f', idea: '#b5641c', question: '#8b3f72', word: '#6b5e4b' };
const FONT = 'Vazirmatn';
const font = (weight, size) => `${weight} ${size}px ${FONT}, Tahoma, sans-serif`;

// ---------- Color helpers ----------

function mix(hex, target, amount) {
  const p = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const a = p(hex);
  const b = p(target);
  return `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * amount)).join(',')})`;
}

// ---------- Text helpers ----------

function wrap(ctx, text, maxW) {
  const lines = [];
  for (const para of text.split('\n')) {
    if (!para.trim()) {
      if (lines.length && lines[lines.length - 1] !== '') lines.push('');
      continue;
    }
    let line = '';
    for (const word of para.trim().split(/\s+/)) {
      const t = line ? `${line} ${word}` : word;
      if (!line || ctx.measureText(t).width <= maxW) line = t;
      else {
        lines.push(line);
        line = word;
      }
    }
    lines.push(line);
  }
  while (lines[lines.length - 1] === '') lines.pop();
  return lines;
}

// The largest font size at which the text fits in the box
function fit(ctx, text, { maxW, maxH, max, min = 28, weight = 500, lh = 1.85 }) {
  for (let s = max; s >= min; s -= 2) {
    ctx.font = font(weight, s);
    const lines = wrap(ctx, text, maxW);
    if (lines.length * s * lh <= maxH) return { size: s, lines, lineH: s * lh, truncated: false };
  }
  ctx.font = font(weight, min);
  let lines = wrap(ctx, text, maxW);
  const n = Math.max(1, Math.floor(maxH / (min * lh)));
  if (lines.length > n) {
    lines = lines.slice(0, n);
    lines[n - 1] = `${lines[n - 1].replace(/\s*\S+$/, '')} …`;
  }
  return { size: min, lines, lineH: min * lh, truncated: true };
}

function ellipsize(ctx, text, maxW) {
  if (ctx.measureText(text).width <= maxW) return text;
  let t = text;
  while (t.length > 1 && ctx.measureText(`${t}…`).width > maxW) t = t.slice(0, -1);
  return `${t.trim()}…`;
}

function drawLines(ctx, lines, x, top, lineH) {
  ctx.textBaseline = 'middle';
  lines.forEach((l, i) => ctx.fillText(l, x, top + i * lineH + lineH / 2));
}

// Small Fishdan mark: two stacked cards + the name
function brand(ctx, cx, cy, color, cardColor = color) {
  ctx.save();
  ctx.font = font(700, 26);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const tw = ctx.measureText('فیش‌دان').width;
  const ix = cx + tw / 2 + 26;
  ctx.globalAlpha = 0.9;
  ctx.strokeStyle = cardColor;
  ctx.lineWidth = 2.5;
  ctx.translate(ix, cy);
  ctx.rotate(-0.16);
  ctx.strokeRect(-14, -12, 26, 18);
  ctx.rotate(0.3);
  ctx.fillStyle = cardColor;
  ctx.fillRect(-10, -6, 26, 18);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = color;
  ctx.fillText('فیش‌دان', cx - 8, cy + 1);
  ctx.restore();
}

function diamondRule(ctx, cx, y, w, color) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx - w / 2, y);
  ctx.lineTo(cx - 16, y);
  ctx.moveTo(cx + 16, y);
  ctx.lineTo(cx + w / 2, y);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx, y - 8);
  ctx.lineTo(cx + 8, y);
  ctx.lineTo(cx, y + 8);
  ctx.lineTo(cx - 8, y);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function miniCover(ctx, x, y, w, h, data) {
  ctx.save();
  ctx.shadowColor = 'rgba(60,40,20,.35)';
  ctx.shadowBlur = 16;
  ctx.shadowOffsetY = 6;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, [8, 3, 3, 8]);
  ctx.fillStyle = data.coverColor;
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.clip();
  if (data.coverImg) ctx.drawImage(data.coverImg, x, y, w, h);
  else {
    ctx.strokeStyle = 'rgba(255,236,200,.45)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x + 7, y + 8, w - 20, h - 16);
  }
  const g = ctx.createLinearGradient(x + w, 0, x + w - 9, 0);
  g.addColorStop(0, 'rgba(0,0,0,.25)');
  g.addColorStop(1, 'rgba(255,255,255,.12)');
  ctx.fillStyle = g;
  ctx.fillRect(x + w - 9, y, 9, h);
  ctx.restore();
}

// ---------- Templates ----------
// Each template: (ctx, W, H, f, d) where f = format, d = data; returns {truncated}

function paper(ctx, W, H, f, d) {
  const bg = ctx.createRadialGradient(W / 2, H * 0.4, 100, W / 2, H / 2, H * 0.8);
  bg.addColorStop(0, '#f7f0e2');
  bg.addColorStop(1, '#e2d5bd');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  const L = 70;
  const R = W - 70;
  const T = f.safeTop;
  const B = H - f.safeBottom - 76;
  const cw = R - L;

  // Card
  ctx.save();
  ctx.shadowColor = 'rgba(80,50,20,.28)';
  ctx.shadowBlur = 50;
  ctx.shadowOffsetY = 18;
  ctx.beginPath();
  ctx.roundRect(L, T, cw, B - T, 14);
  ctx.fillStyle = '#fffcf5';
  ctx.fill();
  ctx.restore();
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(L, T, cw, B - T, 14);
  ctx.clip();
  ctx.fillStyle = d.tc;
  ctx.fillRect(L, T, cw, 14);

  // Notebook margin line
  const marginX = R - 58;
  ctx.fillStyle = 'rgba(178,58,44,.32)';
  ctx.fillRect(marginX, T + 14, 2, B - T - 14);

  ctx.direction = 'rtl';
  // Header
  let y = T + 74;
  ctx.fillStyle = d.tc;
  ctx.beginPath();
  ctx.arc(marginX - 34, y, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.font = font(700, 30);
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.fillText(d.typeLabel, marginX - 56, y + 2);
  if (d.page) {
    ctx.textAlign = 'left';
    ctx.fillStyle = '#8a7e6c';
    ctx.font = font(500, 28);
    ctx.fillText(d.page, L + 56, y + 2);
  }
  if (d.topic) {
    y += 56;
    ctx.textAlign = 'right';
    ctx.fillStyle = '#873b20';
    ctx.font = font(700, 30);
    ctx.fillText(ellipsize(ctx, d.topic, cw - 140), marginX - 30, y);
  }

  // Text on the ruled lines
  const footH = 190;
  const textTop = y + 56;
  const textBottom = B - footH - 20;
  const tx = marginX - 30;
  const r = fit(ctx, d.text, { maxW: tx - L - 56, maxH: textBottom - textTop, max: f.max, weight: 500, lh: 1.9 });
  const blockH = r.lines.length * r.lineH;
  const start = textTop + Math.max(0, (textBottom - textTop - blockH) / 2);
  ctx.fillStyle = '#ece2d0';
  for (let ly = start - r.lineH * Math.floor((start - textTop) / r.lineH); ly + r.lineH <= textBottom + 1; ly += r.lineH) {
    ctx.fillRect(L + 36, ly + r.lineH - 2, cw - 72, 2);
  }
  ctx.fillStyle = d.type === 'quote' ? '#26364d' : '#2a241d';
  ctx.font = font(500, r.size);
  ctx.textAlign = 'right';
  drawLines(ctx, r.lines, tx, start - r.lineH * 0.06, r.lineH);

  // Footer: the book
  const fy = B - footH;
  ctx.setLineDash([3, 7]);
  ctx.strokeStyle = '#cdbfa8';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(L + 40, fy);
  ctx.lineTo(R - 40, fy);
  ctx.stroke();
  ctx.setLineDash([]);
  const cvW = 84;
  const cvH = 126;
  miniCover(ctx, L + 52, fy + (footH - cvH) / 2, cvW, cvH, d);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#2a241d';
  ctx.font = font(800, 36);
  const infoW = R - 52 - (L + 52 + cvW + 30);
  ctx.fillText(ellipsize(ctx, d.title, infoW), R - 52, fy + footH / 2 - 22);
  if (d.authors) {
    ctx.fillStyle = '#766a58';
    ctx.font = font(500, 28);
    ctx.fillText(ellipsize(ctx, d.authors, infoW), R - 52, fy + footH / 2 + 28);
  }
  ctx.restore();

  brand(ctx, W / 2, H - f.safeBottom - 30, '#8a7e6c', '#a04a2c');
  return r;
}

function centered(ctx, W, H, f, d, s) {
  // Shared layout for the "night" and "book cover" templates: everything centered
  const top = f.safeTop + s.inset;
  const bottom = H - f.safeBottom - s.inset - 70;
  const maxW = W - 2 * (s.inset + 90);
  const headH = d.type === 'quote' ? 150 : 70;
  ctx.font = font(800, 36);
  const attrH = 40 + 50 + (d.authors ? 42 : 0) + (d.topic ? 50 : 0);
  const gap = 56;
  const r = fit(ctx, d.text, { maxW, maxH: bottom - top - headH - attrH - gap * 2, max: f.max + 6, weight: s.weight, lh: 1.8 });
  const blockH = r.lines.length * r.lineH;
  const total = headH + gap + blockH + gap + attrH;
  let y = top + Math.max(0, (bottom - top - total) / 2);
  const cx = W / 2 - (s.shiftX || 0);

  ctx.direction = 'rtl';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (d.type === 'quote') {
    ctx.fillStyle = s.accent;
    ctx.font = font(900, 230);
    ctx.fillText('«', cx, y + 100);
  } else {
    ctx.font = font(700, 28);
    const w = ctx.measureText(d.typeLabel).width + 56;
    ctx.strokeStyle = s.accent;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(cx - w / 2, y + 8, w, 54, 27);
    ctx.stroke();
    ctx.fillStyle = s.accent;
    ctx.fillText(d.typeLabel, cx, y + 37);
  }
  y += headH + gap;

  ctx.fillStyle = s.ink;
  ctx.font = font(s.weight, r.size);
  drawLines(ctx, r.lines, cx, y, r.lineH);
  y += blockH + gap;

  if (s.rule === 'diamond') diamondRule(ctx, cx, y + 10, 170, s.accent);
  else {
    ctx.fillStyle = s.accent;
    ctx.fillRect(cx - 40, y + 8, 80, 4);
  }
  y += 40;
  ctx.fillStyle = s.title;
  ctx.font = font(800, 36);
  ctx.fillText(ellipsize(ctx, d.title, maxW), cx, y + 25);
  y += 50;
  if (d.authors) {
    ctx.fillStyle = s.muted;
    ctx.font = font(500, 28);
    ctx.fillText(ellipsize(ctx, [d.authors, d.page].filter(Boolean).join(' · '), maxW), cx, y + 21);
    y += 42;
  } else if (d.page) {
    ctx.fillStyle = s.muted;
    ctx.font = font(500, 28);
    ctx.fillText(d.page, cx, y + 21);
    y += 42;
  }
  if (d.topic) {
    ctx.fillStyle = s.muted;
    ctx.globalAlpha = 0.85;
    ctx.font = font(600, 26);
    ctx.fillText(ellipsize(ctx, `# ${d.topic}`, maxW), cx, y + 30);
    ctx.globalAlpha = 1;
  }
  brand(ctx, cx, H - f.safeBottom - s.inset - 22, s.muted, s.accent);
  return r;
}

function night(ctx, W, H, f, d) {
  const bg = ctx.createLinearGradient(0, 0, W * 0.4, H);
  bg.addColorStop(0, '#2a221c');
  bg.addColorStop(1, '#100d0b');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  const glow = ctx.createRadialGradient(W * 0.85, H * 0.12, 0, W * 0.85, H * 0.12, W * 0.9);
  glow.addColorStop(0, 'rgba(214,120,70,.22)');
  glow.addColorStop(1, 'rgba(214,120,70,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);
  // Tiny specks of light
  let seed = 7;
  const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
  ctx.fillStyle = 'rgba(255,230,200,.10)';
  for (let i = 0; i < 70; i++) {
    ctx.beginPath();
    ctx.arc(rnd() * W, rnd() * H, rnd() * 2.2 + 0.4, 0, Math.PI * 2);
    ctx.fill();
  }
  return centered(ctx, W, H, f, d, {
    inset: 0,
    accent: '#e2865c',
    ink: '#f3eadb',
    title: '#e9a07a',
    muted: '#a89c8a',
    weight: 500,
  });
}

function bookCover(ctx, W, H, f, d) {
  const c = d.coverColor;
  const bg = ctx.createLinearGradient(0, 0, W * 0.3, H);
  bg.addColorStop(0, mix(c, '#ffffff', 0.12));
  bg.addColorStop(0.55, c);
  bg.addColorStop(1, mix(c, '#000000', 0.32));
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  const hl = ctx.createRadialGradient(W * 0.25, H * 0.08, 0, W * 0.25, H * 0.08, W);
  hl.addColorStop(0, 'rgba(255,255,255,.16)');
  hl.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = hl;
  ctx.fillRect(0, 0, W, H);
  // Book spine on the right side
  const spine = ctx.createLinearGradient(W, 0, W - 60, 0);
  spine.addColorStop(0, 'rgba(0,0,0,.30)');
  spine.addColorStop(0.7, 'rgba(255,255,255,.10)');
  spine.addColorStop(1, 'rgba(0,0,0,.08)');
  ctx.fillStyle = spine;
  ctx.fillRect(W - 60, 0, 60, H);
  // Double gold frame
  const t = f.safeTop - 20;
  const b = H - f.safeBottom + 20;
  ctx.strokeStyle = 'rgba(255,232,190,.5)';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(54, t, W - 54 - 110, b - t);
  ctx.strokeStyle = 'rgba(255,232,190,.25)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(68, t + 14, W - 68 - 124, b - t - 28);
  return centered(ctx, W, H, f, d, {
    inset: 40,
    shiftX: 28,
    accent: 'rgba(255,228,180,.85)',
    ink: '#fcf4e4',
    title: '#ffe6bd',
    muted: 'rgba(252,240,220,.72)',
    weight: 600,
    rule: 'diamond',
  });
}

function minimal(ctx, W, H, f, d) {
  ctx.fillStyle = '#fbf8f2';
  ctx.fillRect(0, 0, W, H);
  const P = 100;
  const top = f.safeTop + 30;
  const bottom = H - f.safeBottom - 90;
  const x = W - P - 40;
  const maxW = W - 2 * P - 40;
  const headH = 60 + (d.topic ? 48 : 0);
  const attrH = 46 + (d.authors ? 44 : 0);
  const gap = 60;
  const r = fit(ctx, d.text, { maxW, maxH: bottom - top - headH - attrH - gap * 2, max: f.max + 8, weight: 600, lh: 1.7 });
  const blockH = r.lines.length * r.lineH;
  let y = top + Math.max(0, (bottom - top - (headH + gap + blockH + gap + attrH)) / 2);

  ctx.direction = 'rtl';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = d.tc;
  ctx.font = font(800, 28);
  ctx.fillText(d.typeLabel, x, y + 20);
  if (d.page) {
    ctx.textAlign = 'left';
    ctx.fillStyle = '#a3978a';
    ctx.font = font(500, 26);
    ctx.fillText(d.page, P, y + 20);
    ctx.textAlign = 'right';
  }
  if (d.topic) {
    ctx.fillStyle = '#9a8e7e';
    ctx.font = font(500, 28);
    ctx.fillText(ellipsize(ctx, d.topic, maxW), x, y + 70);
  }
  y += headH + gap;

  ctx.fillStyle = d.tc;
  ctx.fillRect(W - P - 8, y + 6, 8, blockH - 12);
  ctx.fillStyle = '#231e18';
  ctx.font = font(600, r.size);
  drawLines(ctx, r.lines, x, y, r.lineH);
  y += blockH + gap;

  ctx.fillStyle = '#231e18';
  ctx.font = font(800, 34);
  ctx.fillText(ellipsize(ctx, `— ${d.title}`, maxW), x, y + 23);
  if (d.authors) {
    ctx.fillStyle = '#8a7e6c';
    ctx.font = font(500, 28);
    ctx.fillText(ellipsize(ctx, d.authors, maxW), x, y + 70);
  }
  ctx.fillStyle = '#e6dccb';
  ctx.fillRect(P, H - f.safeBottom - 60, W - 2 * P, 2);
  brand(ctx, W / 2, H - f.safeBottom - 22, '#a3978a', d.tc);
  return r;
}

const DRAW = { paper, night, cover: bookCover, minimal };

// ---------- Drawing ----------

async function loadImage(src) {
  if (!src) return null;
  const img = new Image();
  img.src = src;
  try {
    await img.decode();
    return img;
  } catch {
    return null;
  }
}

export async function renderCard(canvas, card, { format = 'story', theme = 'paper', text, showPage = true, showTopic = true }) {
  const f = FORMATS[format];
  const b = store.book(card.bookId);
  await Promise.all([document.fonts.load(font(500, 40), 'فیش'), document.fonts.load(font(800, 40), 'فیش')]);
  const body = (text ?? card.text).trim() || '…';
  const d = {
    type: card.type,
    typeLabel: store.CARD_TYPES[card.type].label,
    tc: TYPE_COLORS[card.type],
    text: card.type === 'quote' && theme !== 'night' && theme !== 'cover' ? `«${body}»` : body,
    title: b.title,
    authors: joinFa(b.authors),
    page: showPage && card.page ? `ص ${toFa(card.page)}` : '',
    topic: showTopic ? [card.topic, card.subtopic].filter(Boolean).join(' ‹ ') : '',
    coverColor: coverColor(b.id + b.title),
    coverImg: await loadImage(b.cover),
  };
  canvas.width = f.w;
  canvas.height = f.h;
  const ctx = canvas.getContext('2d');
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, f.w, f.h);
  return DRAW[theme](ctx, f.w, f.h, f, d);
}

// ---------- Dialog ----------

const PREF_KEY = 'fishdan-sharecard';

export function openShareCard(card) {
  const b = store.book(card.bookId);
  const pref = { format: 'story', theme: 'paper', showPage: true, showTopic: true, ...JSON.parse(localStorage.getItem(PREF_KEY) || '{}') };
  const st = { ...pref, text: card.text };
  const canShare = (() => {
    try {
      return !!navigator.canShare?.({ files: [new File(['x'], 'x.png', { type: 'image/png' })] });
    } catch {
      return false;
    }
  })();

  sheet(
    `<div class="share t-${card.type}">
      <h2>کارت برای استوری و پست</h2>
      <div class="share-grid">
        <div class="share-preview"><canvas aria-label="پیش‌نمایش کارت"></canvas></div>
        <div class="share-controls">
          <div class="field">
            <span>اندازه</span>
            <div class="segmented wide">
              ${Object.entries(FORMATS)
                .map(([k, f]) => `<label><input type="radio" name="format" value="${k}" ${st.format === k ? 'checked' : ''}><span>${f.label} <small>${f.ratio}</small></span></label>`)
                .join('')}
            </div>
          </div>
          <div class="field">
            <span>طرح</span>
            <div class="theme-picker">
              ${Object.entries(THEMES)
                .map(
                  ([k, t]) => `
                <label>
                  <input type="radio" name="theme" value="${k}" ${st.theme === k ? 'checked' : ''}>
                  <span><i style="background:${t.swatch || coverColor(b.id + b.title)}"></i>${t.label}</span>
                </label>`,
                )
                .join('')}
            </div>
          </div>
          <label class="field">
            <span>متن کارت <small class="muted">(فقط برای این کارت؛ فیش عوض نمی‌شود)</small></span>
            <textarea name="text" rows="4">${esc(card.text)}</textarea>
          </label>
          <p class="hint warn-text" data-trunc hidden>متن برای این اندازه طولانی است و کوتاه شده؛ بخشی از آن را بردارید یا «پست» را امتحان کنید.</p>
          <div class="row-start checks">
            <label class="check"><input type="checkbox" name="showPage" ${st.showPage ? 'checked' : ''}> شماره صفحه</label>
            <label class="check"><input type="checkbox" name="showTopic" ${st.showTopic ? 'checked' : ''}> موضوع</label>
          </div>
          <div class="row-end share-actions">
            <button type="button" class="btn ghost" data-close>بستن</button>
            <button type="button" class="btn ${canShare ? '' : 'primary'}" data-save>${icon('download')}ذخیره‌ی تصویر</button>
            ${canShare ? `<button type="button" class="btn primary" data-share>${icon('share')}اشتراک‌گذاری</button>` : ''}
          </div>
        </div>
      </div>
    </div>`,
    (d) => {
      d.classList.add('wide');
      const canvas = d.querySelector('canvas');
      const truncHint = d.querySelector('[data-trunc]');
      let busy = Promise.resolve();
      const redraw = () => {
        busy = busy.then(async () => {
          const r = await renderCard(canvas, card, st);
          truncHint.hidden = !r.truncated;
          d.querySelector('.share-preview').dataset.format = st.format;
        });
        return busy;
      };
      const savePref = () =>
        localStorage.setItem(PREF_KEY, JSON.stringify({ format: st.format, theme: st.theme, showPage: st.showPage, showTopic: st.showTopic }));

      d.querySelectorAll('input[name=format], input[name=theme]').forEach((el) => {
        el.onchange = () => {
          st[el.name] = el.value;
          savePref();
          redraw();
        };
      });
      d.querySelectorAll('input[type=checkbox]').forEach((el) => {
        el.onchange = () => {
          st[el.name] = el.checked;
          savePref();
          redraw();
        };
      });
      let t;
      d.querySelector('textarea').addEventListener('input', (e) => {
        st.text = e.target.value;
        clearTimeout(t);
        t = setTimeout(redraw, 250);
      });
      d.querySelector('[data-close]').onclick = () => d.close();

      const toBlob = async () => {
        await redraw();
        return new Promise((r) => canvas.toBlob(r, 'image/png'));
      };
      const fileName = () => `fishdan-${st.format}.png`;
      d.querySelector('[data-save]').onclick = async () => {
        const blob = await toBlob();
        const url = URL.createObjectURL(blob);
        const a = Object.assign(document.createElement('a'), { href: url, download: fileName() });
        document.body.append(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 10000);
        toast('تصویر در پوشه‌ی دانلودها ذخیره شد');
      };
      d.querySelector('[data-share]')?.addEventListener('click', async () => {
        try {
          const blob = await toBlob();
          await navigator.share({ files: [new File([blob], fileName(), { type: 'image/png' })], title: b.title });
        } catch (e) {
          if (e.name !== 'AbortError') toast('اشتراک‌گذاری نشد؛ «ذخیره‌ی تصویر» را امتحان کنید.');
        }
      });
      redraw();
    },
  );
}
