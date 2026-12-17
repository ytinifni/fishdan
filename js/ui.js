// Shared UI pieces: icons, fiche, book cover, chip input, images, toasts and dialogs

import { esc, toFa, faShortDate, coverColor, highlight, norm, joinFa, editionFa } from './util.js';
import * as store from './store.js';

const PATHS = {
  bookmark: '<path d="M6 3h12v18l-6-4-6 4z"/>',
  arrange: '<path d="m7 15 5 5 5-5"/><path d="m7 9 5-5 5 5"/>',
  books: '<path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/>',
  search: '<circle cx="11" cy="11" r="7.5"/><path d="m21 21-4.3-4.3"/>',
  tag: '<path d="M12.6 2.6A2 2 0 0 0 11.2 2H4a2 2 0 0 0-2 2v7.2a2 2 0 0 0 .6 1.4l8.7 8.7a2.4 2.4 0 0 0 3.4 0l6.6-6.6a2.4 2.4 0 0 0 0-3.4z"/><circle cx="7.5" cy="7.5" r="1.2" fill="currentColor"/>',
  settings: '<path d="M4 21v-7"/><path d="M4 10V3"/><path d="M12 21v-9"/><path d="M12 8V3"/><path d="M20 21v-5"/><path d="M20 12V3"/><path d="M2 14h4"/><path d="M10 8h4"/><path d="M18 16h4"/>',
  plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
  minus: '<path d="M5 12h14"/>',
  back: '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>',
  chevron: '<path d="m15 18-6-6 6-6"/>',
  edit: '<path d="M21.2 6.8a1 1 0 0 0-4-4L3.8 16.2a2 2 0 0 0-.5.8l-1.3 4.4a.5.5 0 0 0 .6.6l4.4-1.3a2 2 0 0 0 .8-.5z"/>',
  trash: '<path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/>',
  quote: '<path d="M16 3a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2 1 1 0 0 1 1 1v1a2 2 0 0 1-2 2 1 1 0 0 0-1 1v2a1 1 0 0 0 1 1 6 6 0 0 0 6-6V5a2 2 0 0 0-2-2z"/><path d="M5 3a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2 1 1 0 0 1 1 1v1a2 2 0 0 1-2 2 1 1 0 0 0-1 1v2a1 1 0 0 0 1 1 6 6 0 0 0 6-6V5a2 2 0 0 0-2-2z"/>',
  summary: '<path d="M21 6H3"/><path d="M21 12H8"/><path d="M21 18H10"/>',
  idea: '<path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5"/><path d="M9 18h6"/><path d="M10 22h4"/>',
  question: '<circle cx="12" cy="12" r="10"/><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3"/><path d="M12 17h.01"/>',
  word: '<path d="M4 7V4h16v3"/><path d="M9 20h6"/><path d="M12 4v16"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/><path d="M12 15V3"/>',
  upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m17 8-5-5-5 5"/><path d="M12 3v12"/>',
  share: '<path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><path d="m16 6-4-4-4 4"/><path d="M12 2v13"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  close: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
  image: '<rect width="18" height="18" x="3" y="3" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.1-3.1a2 2 0 0 0-2.8 0L6 21"/>',
  camera: '<path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3z"/><circle cx="12" cy="13" r="3"/>',
  table: '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M3 9h18"/><path d="M3 15h18"/><path d="M12 3v18"/>',
  link: '<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/>',
  printer: '<path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><path d="M6 9V3a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v6"/><rect x="6" y="14" width="12" height="8" rx="1"/>',
  file: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M9 13h6"/><path d="M9 17h4"/>',
  cards: '<rect width="16" height="12" x="2" y="8" rx="1.5"/><path d="M6 4h14a2 2 0 0 1 2 2v10"/>',
  scan: '<path d="M3 7V5a2 2 0 0 1 2-2h2"/><path d="M17 3h2a2 2 0 0 1 2 2v2"/><path d="M21 17v2a2 2 0 0 1-2 2h-2"/><path d="M7 21H5a2 2 0 0 1-2-2v-2"/><path d="M9 8h8"/><path d="M7 12h10"/><path d="M11 16h6"/>',
  rotate: '<path d="M21 12a9 9 0 1 1-9-9c2.5 0 4.9 1 6.7 2.7L21 8"/><path d="M21 3v5h-5"/>',
  sparkle: '<path d="M9.9 15.5A2 2 0 0 0 8.5 14.1l-6.1-1.6a.5.5 0 0 1 0-1l6.1-1.6a2 2 0 0 0 1.4-1.4l1.6-6.1a.5.5 0 0 1 1 0l1.6 6.1a2 2 0 0 0 1.4 1.4l6.1 1.6a.5.5 0 0 1 0 1l-6.1 1.6a2 2 0 0 0-1.4 1.4l-1.6 6.1a.5.5 0 0 1-1 0z"/><path d="M20 3v4"/><path d="M22 5h-4"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.9 4.9 1.4 1.4"/><path d="m17.7 17.7 1.4 1.4"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.3 17.7-1.4 1.4"/><path d="m19.1 4.9-1.4 1.4"/>',
  moon: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>',
  shield: '<path d="M20 13c0 5-3.5 7.5-7.7 9a1 1 0 0 1-.7 0C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.2-2.7a1.2 1.2 0 0 1 1.5 0C14.5 3.8 17 5 19 5a1 1 0 0 1 1 1z"/>',
  laptop: '<rect width="18" height="12" x="3" y="4" rx="2"/><path d="M2 20h20"/>',
  phone: '<rect width="14" height="20" x="5" y="2" rx="2"/><path d="M12 18h.01"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  key: '<circle cx="7.5" cy="15.5" r="5.5"/><path d="m21 2-9.6 9.6"/><path d="m15.5 7.5 3 3L22 7l-3-3"/>',
  folder: '<path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.7-.9l-.8-1.2A2 2 0 0 0 7.9 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/>',
  star: '<path d="M11.5 2.3a.6.6 0 0 1 1 0l2.6 5.3 5.8.9a.6.6 0 0 1 .3 1l-4.2 4.1 1 5.8a.6.6 0 0 1-.9.6L12 17.3 6.8 20a.6.6 0 0 1-.9-.6l1-5.8L2.8 9.5a.6.6 0 0 1 .3-1l5.8-.9z"/>',
  pen: '<path d="M12 20h9"/><path d="M16.4 3.6a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
  up: '<path d="m18 15-6-6-6 6"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  chart: '<path d="M3 3v16a2 2 0 0 0 2 2h16"/><path d="M8 17v-4"/><path d="M13 17V8"/><path d="M18 17v-7"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1" fill="currentColor"/>',
  calendar: '<rect width="18" height="18" x="3" y="4" rx="2"/><path d="M16 2v4"/><path d="M8 2v4"/><path d="M3 10h18"/>',
  loan: '<path d="M8 3 4 7l4 4"/><path d="M4 7h16"/><path d="m16 21 4-4-4-4"/><path d="M20 17H4"/>',
  copy: '<rect width="13" height="13" x="9" y="9" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
  graph: '<circle cx="5" cy="6" r="2.5"/><circle cx="19" cy="5" r="2.5"/><circle cx="12" cy="18" r="2.5"/><circle cx="18" cy="15" r="1.8"/><path d="m7.3 7 3.4 8.8"/><path d="M7.5 5.8 16.5 5.2"/><path d="m14.3 17.2 2.1-1.2"/><path d="M18.8 7.5 18.2 13"/>',
  cite: '<path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"/><path d="M9 7h6"/><path d="M9 11h4"/>',
};

export const icon = (name, cls = '') =>
  `<svg class="icon ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${PATHS[name] || ''}</svg>`;

// ---------- Page header ----------

export function topbar({ title, sub = '', back = null, actions = '' }) {
  return `
    <header class="topbar">
      ${back ? `<a class="icon-btn" href="${back}" aria-label="بازگشت">${icon('back')}</a>` : ''}
      <div class="topbar-title">
        <h1>${esc(title)}</h1>
        ${sub ? `<p>${sub}</p>` : ''}
      </div>
      <div class="topbar-actions">${actions}</div>
    </header>`;
}

// ---------- Book ----------

export function cover(b, size = '') {
  if (b.cover) {
    return `<div class="cover ${size}"><img src="${esc(b.cover)}" alt="" loading="lazy"></div>`;
  }
  return `
    <div class="cover cover-gen ${size}" style="--c:${coverColor(b.id + b.title)}">
      <div class="cover-inner">
        <span class="cover-title">${esc(b.title)}</span>
        ${b.authors[0] ? `<span class="cover-author">${esc(b.authors[0])}</span>` : ''}
      </div>
    </div>`;
}

const personLink = (kind, name) => `<a class="person" href="#/search/${kind}/${encodeURIComponent(name)}">${esc(name)}</a>`;

// Byline, e.g. «نوشته‌ی الف و ب؛ ترجمه‌ی ج؛ نشر د، تهران، چاپ سوم، ۱۴۰۲»
export function byline(b, { links = true } = {}) {
  const fmt = (kind, list) => joinFa(list.map((n) => (links ? personLink(kind, n) : esc(n))));
  const pub = [
    b.publisher ? (links ? personLink('publisher', b.publisher) : esc(b.publisher)) : '',
    esc(b.place),
    editionFa(b.edition),
    esc(toFa(b.year)),
  ].filter(Boolean);
  return [
    b.authors.length && `نوشته‌ی ${fmt('author', b.authors)}`,
    b.translators.length && `ترجمه‌ی ${fmt('translator', b.translators)}`,
    pub.length && `${b.publisher && !/^(نشر|انتشارات|نشریه)/.test(b.publisher.trim()) ? 'نشر ' : ''}${pub.join('، ')}`,
  ]
    .filter(Boolean)
    .join('؛ ');
}

// ---------- Fiche ----------

export function topicLabel(c) {
  if (!c.topic && !c.subtopic) return '';
  return `${esc(c.topic || '—')}${c.subtopic ? `<span> ‹ ${esc(c.subtopic)}</span>` : ''}`;
}

export function tableHTML(t, { max = Infinity, cls = '' } = {}) {
  const rows = t.rows.slice(0, max);
  const cut = t.rows.length > max;
  return `<table class="ftable ${cls}">${rows
    .map((r, i) => `<tr>${r.map((cell) => (i === 0 ? `<th>${esc(cell)}</th>` : `<td>${esc(cell)}</td>`)).join('')}</tr>`)
    .join('')}${cut ? `<tr class="more"><td colspan="${t.rows[0]?.length || 1}">…</td></tr>` : ''}</table>`;
}

export function fiche(c, { showBook = false, query = '' } = {}) {
  const t = store.CARD_TYPES[c.type] || store.CARD_TYPES.quote;
  const b = showBook ? store.book(c.bookId) : null;
  const text = query ? highlight(c.text, query) : esc(c.text);
  const where = [c.page ? `ص ${toFa(c.page)}` : '', c.chapter ? esc(c.chapter) : ''].filter(Boolean).join('، ');
  const imgs = c.images.slice(0, 3);
  const nLinks = store.related(c).length;
  return `
    <a class="fiche t-${c.type}" href="#/card/${c.id}">
      <div class="fiche-head">
        <span class="fiche-type">${icon(t.icon)}${t.label}</span>
        ${c.starred ? `<span class="star-mark" title="ستاره‌دار">${icon('star')}</span>` : ''}
        ${where ? `<span class="fiche-where">${where}</span>` : ''}
      </div>
      ${c.topic || c.subtopic ? `<div class="fiche-topic">${topicLabel(c)}</div>` : ''}
      ${c.text ? `<div class="fiche-text">${text}</div>` : ''}
      ${
        imgs.length
          ? `<div class="fiche-imgs">${imgs.map((i) => `<img data-img="${i.id}" alt="">`).join('')}${
              c.images.length > 3 ? `<span class="more">+${toFa(c.images.length - 3)}</span>` : ''
            }</div>`
          : ''
      }
      ${c.tables.length ? tableHTML(c.tables[0], { max: 4, cls: 'mini' }) : ''}
      <div class="fiche-foot">
        <span class="fiche-tags">${c.keywords.map((k) => `<span class="tag">${esc(k)}</span>`).join('')}</span>
        <span class="fiche-date">
          ${nLinks ? `<span class="fiche-links" title="فیش‌های مرتبط">${icon('link')}${toFa(nLinks)}</span>` : ''}
          ${b ? `${esc(b.title)}، ` : ''}${faShortDate(c.createdAt)}
        </span>
      </div>
    </a>`;
}

export function fichesGrid(list, opts) {
  return `<div class="fiches">${list.map((c) => fiche(c, opts)).join('')}</div>`;
}

// Small one-line fiche (for link lists)
export function ficheRow(c, extra = '') {
  const b = store.book(c.bookId);
  const t = store.CARD_TYPES[c.type];
  const snippet = c.text || (c.images.length ? '[تصویر]' : c.tables.length ? '[جدول]' : '');
  return `
    <div class="fiche-row t-${c.type}">
      <a href="#/card/${c.id}">
        <span class="fiche-type">${icon(t.icon)}</span>
        <span class="fiche-row-text"><b>${esc(snippet.slice(0, 120))}</b><small>${esc(b?.title || '')}${c.page ? `، ص ${toFa(c.page)}` : ''}</small></span>
      </a>
      ${extra}
    </div>`;
}

export function empty({ art = 'cards', title, text = '', action = '' }) {
  return `
    <div class="empty">
      <div class="empty-art empty-${art}" aria-hidden="true"><i></i><i></i><i></i></div>
      <h2>${title}</h2>
      ${text ? `<p>${text}</p>` : ''}
      ${action}
    </div>`;
}

// ---------- Multi-value input (authors, translators, keywords) ----------

export function chipInput(root, { values = [], placeholder = '', suggest = () => [], onChange = () => {}, label = '' }) {
  const list = [...values];
  root.classList.add('chip-field');
  root.innerHTML = `
    <div class="tag-input">
      <span class="tag-list"></span>
      <input autocomplete="off" enterkeyhint="done" placeholder="${esc(placeholder)}" aria-label="${esc(label || placeholder)}">
    </div>
    <div class="tag-suggest"></div>`;
  const input = root.querySelector('input');
  const listEl = root.querySelector('.tag-list');
  const sugEl = root.querySelector('.tag-suggest');

  const paint = () => {
    listEl.innerHTML = list
      .map((t, i) => `<span class="tag on">${esc(t)}<button type="button" data-i="${i}" aria-label="حذف ${esc(t)}">${icon('close')}</button></span>`)
      .join('');
    listEl.querySelectorAll('button').forEach((btn) => {
      btn.onclick = () => {
        list.splice(Number(btn.dataset.i), 1);
        paint();
        onChange([...list]);
      };
    });
    paintSuggest();
  };
  const paintSuggest = () => {
    const q = norm(input.value);
    const have = new Set(list.map(norm));
    const items = suggest()
      .filter((t) => !have.has(norm(t)) && (!q || norm(t).includes(q)))
      .slice(0, q ? 8 : 6);
    // Suggestions only show while the user is typing or the field has focus
    const show = items.length && (q || root.contains(document.activeElement));
    sugEl.innerHTML = show ? items.map((t) => `<button type="button" class="tag">${esc(t)}</button>`).join('') : '';
    sugEl.querySelectorAll('button').forEach((btn, i) => {
      btn.onmousedown = (e) => e.preventDefault(); // Keep focus in the input
      btn.onclick = () => add(items[i]);
    });
  };
  const add = (raw) => {
    const t = String(raw).replace(/^#+/, '').replace(/[،,]/g, ' ').replace(/\s+/g, ' ').trim();
    input.value = '';
    if (t && !list.some((x) => norm(x) === norm(t))) {
      list.push(t);
      onChange([...list]);
    }
    paint();
  };
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ',' || e.key === '،') {
      e.preventDefault();
      if (input.value.trim()) add(input.value);
    } else if (e.key === 'Backspace' && !input.value && list.length) {
      list.pop();
      paint();
      onChange([...list]);
    }
  });
  input.addEventListener('input', () => (/[،,]$/.test(input.value) ? add(input.value) : paintSuggest()));
  input.addEventListener('focus', paintSuggest);
  input.addEventListener('blur', () => {
    if (input.value.trim()) add(input.value);
    setTimeout(paintSuggest, 150);
  });
  paint();
  return {
    add,
    values: () => {
      if (input.value.trim()) add(input.value);
      return [...list];
    },
  };
}

// Simple suggestion list for an input (topic, publisher, place of publication)
export function suggestList(input, getItems) {
  const box = document.createElement('div');
  box.className = 'tag-suggest';
  input.after(box);
  const paint = () => {
    const q = norm(input.value);
    const items = getItems()
      .filter((t) => norm(t) !== q && (!q || norm(t).includes(q)))
      .slice(0, 8);
    box.innerHTML = document.activeElement === input && items.length ? items.map((t) => `<button type="button" class="tag">${esc(t)}</button>`).join('') : '';
    box.querySelectorAll('button').forEach((btn, i) => {
      btn.onmousedown = (e) => e.preventDefault();
      btn.onclick = () => {
        input.value = items[i];
        input.dispatchEvent(new Event('input', { bubbles: true }));
        box.innerHTML = '';
      };
    });
  };
  input.addEventListener('input', paint);
  input.addEventListener('focus', paint);
  input.addEventListener('blur', () => setTimeout(() => (box.innerHTML = ''), 150));
}

// ---------- Images ----------

const urlCache = new Map();
export async function imageURL(id) {
  if (!urlCache.has(id)) {
    const blob = await store.getImage(id);
    urlCache.set(id, blob ? URL.createObjectURL(blob) : '');
  }
  return urlCache.get(id);
}

export function hydrateImages(root = document) {
  root.querySelectorAll('img[data-img]:not([src])').forEach(async (img) => {
    const url = await imageURL(img.dataset.img);
    if (url) img.src = url;
    else img.classList.add('missing');
  });
}

export async function lightbox(id) {
  const url = await imageURL(id);
  if (!url) return;
  const d = document.createElement('dialog');
  d.className = 'lightbox';
  d.innerHTML = `<img src="${url}" alt=""><button class="icon-btn" aria-label="بستن">${icon('close')}</button>`;
  document.body.append(d);
  d.addEventListener('close', () => d.remove());
  d.addEventListener('click', () => d.close());
  d.showModal();
}

// ---------- Toast ----------

let toastTimer;
export function toast(message, { action, onAction, ms = 3500 } = {}) {
  const el = document.getElementById('toast');
  el.innerHTML = `<span>${esc(message)}</span>${action ? `<button type="button">${esc(action)}</button>` : ''}`;
  el.classList.add('show');
  clearTimeout(toastTimer);
  if (action) {
    el.querySelector('button').onclick = () => {
      el.classList.remove('show');
      onAction?.();
    };
  }
  toastTimer = setTimeout(() => el.classList.remove('show'), action ? Math.max(ms, 6000) : ms);
}

// ---------- Dialogs ----------

export function confirmBox({ title, text = '', ok = 'بله', cancel = 'انصراف', danger = false }) {
  return new Promise((resolve) => {
    const d = document.createElement('dialog');
    d.className = 'sheet confirm';
    d.innerHTML = `
      <form method="dialog">
        <h2>${esc(title)}</h2>
        ${text ? `<p>${esc(text)}</p>` : ''}
        <div class="row-end">
          <button class="btn ghost" value="no">${esc(cancel)}</button>
          <button class="btn ${danger ? 'danger' : 'primary'}" value="yes">${esc(ok)}</button>
        </div>
      </form>`;
    document.body.append(d);
    d.addEventListener('close', () => {
      resolve(d.returnValue === 'yes');
      d.remove();
    });
    d.addEventListener('click', (e) => e.target === d && d.close('no'));
    d.showModal();
  });
}

export function promptBox({ title, value = '', ok = 'ذخیره', label = '' }) {
  return new Promise((resolve) => {
    let result = null;
    const d = sheet(
      `<form method="dialog">
        <h2>${esc(title)}</h2>
        <label class="field"><span>${esc(label)}</span><input name="v" value="${esc(value)}" autocomplete="off"></label>
        <div class="row-end">
          <button type="button" class="btn ghost" data-cancel>انصراف</button>
          <button class="btn primary">${esc(ok)}</button>
        </div>
      </form>`,
      (dlg) => {
        const form = dlg.querySelector('form');
        dlg.querySelector('[data-cancel]').onclick = () => dlg.close();
        form.onsubmit = (e) => {
          e.preventDefault();
          result = form.v.value.trim() || null;
          dlg.close();
        };
        // Select the preset value only if the user has not started typing yet,
        // otherwise the first keystrokes would be selected and overwritten.
        setTimeout(() => (form.v.value === value ? form.v.select() : form.v.focus()), 50);
      },
    );
    d.addEventListener('close', () => resolve(result));
  });
}

// Generic dialog; the setup function runs on the dialog element
export function sheet(html, setup) {
  const d = document.createElement('dialog');
  d.className = 'sheet';
  d.innerHTML = html;
  document.body.append(d);
  d.addEventListener('close', () => d.remove());
  d.addEventListener('click', (e) => e.target === d && d.close());
  setup?.(d);
  d.showModal();
  return d;
}
