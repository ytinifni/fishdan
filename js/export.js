// Exporting fiches: print/PDF (list or card layout) and Word files

import * as store from './store.js';
import { esc, toFa, faDate, fileDate, joinFa, editionFa } from './util.js';
import { icon, sheet, toast, topicLabel, tableHTML, imageURL } from './ui.js';
import { buildDocx } from './docx.js';

const FORMATS = {
  list: { icon: 'printer', title: 'چاپ یا PDF — فهرستی', text: 'همه‌ی فیش‌ها پشت سر هم، مرتب بر اساس کتاب و صفحه.' },
  cards: { icon: 'cards', title: 'چاپ فیش‌های کارتی', text: 'هر برگه‌ی A4 چهار فیش در اندازه‌ی کارت (A6) با خط برش.', single: 'یک صفحه‌ی هم‌اندازه‌ی کارت (A6) — مناسب PDF یا چاپ روی کارت.' },
  word: { icon: 'file', title: 'فایل Word', text: 'برای ویرایش یا ادامه‌ی نوشتن در Word یا Google Docs.' },
};

// Sort and group by book, then by page
function groupByBook(cards) {
  const groups = new Map();
  for (const c of cards) {
    if (!groups.has(c.bookId)) groups.set(c.bookId, []);
    groups.get(c.bookId).push(c);
  }
  return [...groups.entries()]
    .map(([id, cs]) => ({
      book: store.book(id),
      cards: cs.sort((a, b) => (Number(a.page) || 1e9) - (Number(b.page) || 1e9) || a.createdAt - b.createdAt),
    }))
    .filter((g) => g.book)
    .sort((a, b) => a.book.title.localeCompare(b.book.title, 'fa'));
}

const plainByline = (b) =>
  [
    b.authors.length && `نوشته‌ی ${joinFa(b.authors)}`,
    b.translators.length && `ترجمه‌ی ${joinFa(b.translators)}`,
    [b.publisher, b.place, editionFa(b.edition), toFa(b.year)].filter(Boolean).join('، '),
  ]
    .filter(Boolean)
    .join('؛ ');

const where = (c) => [c.page ? `ص ${toFa(c.page)}` : '', c.chapter].filter(Boolean).join('، ');

export function openExport({ title, cards }) {
  if (!cards.length) {
    toast('فیشی برای خروجی گرفتن نیست');
    return;
  }
  const hasImages = cards.some((c) => c.images.length);
  sheet(
    `<form method="dialog" class="export-form">
      <h2>${cards.length === 1 ? 'چاپ یا خروجی این فیش' : `خروجی از ${toFa(cards.length)} فیش`}</h2>
      <p class="hint">${esc(title)}</p>
      <div class="option-list">
        ${Object.entries(FORMATS)
          .map(
            ([k, f], i) => `
          <label class="option">
            <input type="radio" name="format" value="${k}" ${i === 0 ? 'checked' : ''}>
            <span>${icon(f.icon)}<b>${f.title}</b><small>${cards.length === 1 && f.single ? f.single : f.text}</small></span>
          </label>`,
          )
          .join('')}
      </div>
      ${hasImages ? `<label class="check"><input type="checkbox" name="images" checked> تصویرها هم بیاید</label>` : ''}
      <p class="hint" data-pdf-hint>برای PDF: در پنجره‌ی چاپ، به‌جای چاپگر «ذخیره به‌صورت PDF» (Save as PDF) را انتخاب کنید.</p>
      <div class="row-end">
        <button type="button" class="btn ghost" data-cancel>انصراف</button>
        <button class="btn primary">${icon('download')}ساختن</button>
      </div>
    </form>`,
    (d) => {
      const form = d.querySelector('form');
      const hint = d.querySelector('[data-pdf-hint]');
      form.addEventListener('change', () => (hint.hidden = form.format.value === 'word'));
      d.querySelector('[data-cancel]').onclick = () => d.close();
      form.onsubmit = async (e) => {
        e.preventDefault();
        const format = form.format.value;
        const withImages = form.images ? form.images.checked : false;
        d.close();
        try {
          if (format === 'word') await exportWord(title, cards, withImages);
          else await printCards(title, cards, format, withImages);
        } catch (err) {
          console.error(err);
          toast('ساختن خروجی ناموفق بود');
        }
      };
    },
  );
}

// ---------- Print ----------

function cardBody(c, withImages) {
  const t = store.CARD_TYPES[c.type];
  return `
    <div class="p-head">
      <span class="p-type">${t.label}</span>
      ${where(c) ? `<span>${esc(where(c))}</span>` : ''}
    </div>
    ${c.topic || c.subtopic ? `<div class="p-topic">${topicLabel(c)}</div>` : ''}
    ${c.text ? `<div class="p-text">${esc(c.text)}</div>` : ''}
    ${withImages ? c.images.map((i) => `<img data-print-img="${i.id}" alt="">`).join('') : ''}
    ${c.tables.map((tb) => tableHTML(tb)).join('')}
    ${c.keywords.length ? `<div class="p-keys">واژه‌های کلیدی: ${esc(c.keywords.join('، '))}</div>` : ''}`;
}

async function printCards(title, cards, format, withImages) {
  const groups = groupByBook(cards);
  let html;
  if (format === 'cards') {
    html = `<div class="print-cards ${cards.length === 1 ? 'single' : ''}">${groups
      .flatMap((g) =>
        g.cards.map(
          (c) => `
        <article class="p-card t-${c.type}">
          <div class="p-book">${esc(g.book.title)}${g.book.authors.length ? ` — ${esc(joinFa(g.book.authors))}` : ''}</div>
          ${cardBody(c, withImages)}
        </article>`,
        ),
      )
      .join('')}</div>`;
  } else {
    html = `
      <div class="print-list">
        <header class="p-header"><h1>${esc(title)}</h1><p>فیش‌دان، ${toFa(cards.length)} فیش، ${faDate(Date.now())}</p></header>
        ${groups
          .map(
            (g) => `
          <section>
            <h2>${esc(g.book.title)}</h2>
            ${plainByline(g.book) ? `<p class="p-by">${esc(plainByline(g.book))}</p>` : ''}
            ${g.cards.map((c) => `<article class="p-item t-${c.type}">${cardBody(c, withImages)}</article>`).join('')}
          </section>`,
          )
          .join('')}
      </div>`;
  }

  const root = document.getElementById('print-root');
  root.innerHTML = html;
  root.dataset.format = format;
  await Promise.all(
    [...root.querySelectorAll('img[data-print-img]')].map(async (img) => {
      img.src = await imageURL(img.dataset.printImg);
      await img.decode().catch(() => {});
    }),
  );
  await document.fonts.ready;
  window.print();
}

// ---------- Word ----------

const TYPE_COLORS = { quote: '#34598a', summary: '#3f7a4f', idea: '#b5641c', question: '#8b3f72', word: '#6b5e4b' };

async function exportWord(title, cards, withImages) {
  toast('در حال ساختن فایل Word…');
  const blocks = [
    { type: 'title', text: title },
    { type: 'meta', text: `فیش‌دان، ${toFa(cards.length)} فیش، ${faDate(Date.now())}` },
  ];
  for (const g of groupByBook(cards)) {
    blocks.push({ type: 'h1', text: g.book.title });
    if (plainByline(g.book)) blocks.push({ type: 'meta', text: plainByline(g.book) });
    for (const c of g.cards) {
      const t = store.CARD_TYPES[c.type];
      blocks.push({ type: 'label', text: [t.label, where(c)].filter(Boolean).join('، '), color: TYPE_COLORS[c.type] });
      if (c.topic || c.subtopic) {
        blocks.push({ type: 'p', text: `موضوع: ${[c.topic, c.subtopic].filter(Boolean).join(' ‹ ')}`, size: 20, color: '#873B20' });
      }
      if (c.text) blocks.push({ type: 'p', text: c.type === 'quote' ? `«${c.text}»` : c.text });
      if (withImages) {
        for (const img of c.images) {
          const blob = await store.getImage(img.id);
          if (!blob) continue;
          let { w, h } = img;
          if (!w || !h) {
            const bmp = await createImageBitmap(blob);
            [w, h] = [bmp.width, bmp.height];
          }
          blocks.push({ type: 'image', data: new Uint8Array(await blob.arrayBuffer()), w, h });
        }
      }
      for (const tb of c.tables) blocks.push({ type: 'table', rows: tb.rows });
      if (c.keywords.length) blocks.push({ type: 'p', text: `واژه‌های کلیدی: ${c.keywords.join('، ')}`, size: 19, color: '#766a58' });
      blocks.push({ type: 'sep' });
    }
  }
  const blob = buildDocx(blocks);
  const name = `fishdan-${fileDate()}.docx`;
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 20000);
  toast(`فایل «${name}» ذخیره شد`);
}
