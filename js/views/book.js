import * as store from '../store.js';
import { esc, toFa, faDate } from '../util.js';
import { icon, topbar, cover, byline, fichesGrid, empty, confirmBox, toast, hydrateImages, promptBox, sheet } from '../ui.js';
import { bookForm } from './library.js';
import { openExport } from '../export.js';
import { inText, reference } from '../cite.js';
import { summarySheet } from './editor.js';
import { sentences } from '../summarize.js';

const viewState = { type: 'all', sort: 'page' };
let lastBookId = null;

export function render(view, id) {
  const b = store.book(id);
  if (!b) {
    location.replace('#/');
    return;
  }
  if (lastBookId !== id) {
    viewState.type = 'all';
    lastBookId = id;
  }

  const all = store.cardsOf(id);
  const counts = { all: all.length, starred: all.filter((c) => c.starred).length };
  for (const k of Object.keys(store.CARD_TYPES)) counts[k] = all.filter((c) => c.type === k).length;
  if (viewState.type !== 'all' && !counts[viewState.type]) viewState.type = 'all';

  let list =
    viewState.type === 'all' ? all : viewState.type === 'starred' ? all.filter((c) => c.starred) : all.filter((c) => c.type === viewState.type);
  list = list.sort(
    viewState.sort === 'page'
      ? (a, c) => (Number(a.page) || 1e9) - (Number(c.page) || 1e9) || a.createdAt - c.createdAt
      : (a, c) => c.createdAt - a.createdAt,
  );

  const chips = [['all', 'همه', null], ['starred', 'ستاره‌دار', 'star'], ...Object.entries(store.CARD_TYPES).map(([k, t]) => [k, t.label, t.icon])]
    .filter(([k]) => k === 'all' || counts[k])
    .map(
      ([k, label, ic]) =>
        `<button class="chip ${k !== 'all' && k !== 'starred' ? `t-${k}` : ''} ${viewState.type === k ? 'on' : ''}" data-type="${k}">${ic ? icon(ic) : ''}${label}<small>${toFa(counts[k])}</small></button>`,
    )
    .join('');

  const info = byline(b);
  const textCount = all.filter((c) => sentences(c.text).length).length;

  view.innerHTML = `
    ${topbar({
      title: b.title,
      back: '#/',
      actions: `
        ${all.length ? `<button class="icon-btn" data-export aria-label="چاپ و خروجی" title="چاپ، PDF و Word">${icon('printer')}</button>` : ''}
        <button class="icon-btn" data-edit aria-label="ویرایش کتاب" title="ویرایش کتاب">${icon('edit')}</button>
        <button class="icon-btn" data-delete aria-label="حذف کتاب" title="حذف کتاب">${icon('trash')}</button>`,
    })}
    <main class="page">
      <section class="book-hero">
        ${cover(b, 'lg')}
        <div class="book-hero-info">
          <h2>${esc(b.title)}</h2>
          ${info ? `<p class="byline">${info}</p>` : ''}
          <p class="book-count">${all.length ? `${toFa(all.length)} فیش` : 'هنوز فیشی ندارد'}</p>
          <div class="book-tools">
            <button class="btn small" data-cite>${icon('cite')}ارجاع</button>
            ${textCount >= 3 ? `<button class="btn small" data-book-summary>${icon('summary')}چکیده‌ی فیش‌ها</button>` : ''}
            ${b.loan ? '' : `<button class="btn small ghost" data-loan>${icon('loan')}امانت دادم</button>`}
          </div>
        </div>
      </section>
      ${
        b.loan
          ? `<div class="banner loan">${icon('loan')}<span><b>نزد ${esc(b.loan.to)}</b>از ${faDate(b.loan.at)} امانت داده‌اید.</span><button class="btn small" data-returned>${icon('check')}برگشت</button></div>`
          : ''
      }
      <div class="status-row">
        <div class="segmented" role="radiogroup" aria-label="وضعیت کتاب">
          ${Object.entries(store.BOOK_STATUS)
            .map(
              ([k, label]) =>
                `<label><input type="radio" name="bstatus" value="${k}" ${b.status === k ? 'checked' : ''}><span>${label}</span></label>`,
            )
            .join('')}
        </div>
      </div>

      ${
        all.length
          ? `
        <div class="list-tools">
          <div class="chips">${chips}</div>
          <label class="sort">
            ترتیب:
            <select data-sort>
              <option value="page" ${viewState.sort === 'page' ? 'selected' : ''}>شماره صفحه</option>
              <option value="new" ${viewState.sort === 'new' ? 'selected' : ''}>تازه‌ترین</option>
            </select>
          </label>
        </div>
        ${fichesGrid(list)}`
          : empty({
              title: 'هنوز فیشی ننوشته‌اید',
              text: 'هر جای کتاب که نکته‌ای دیدید، دکمه‌ی «فیش تازه» را بزنید. شماره صفحه را هم بنویسید تا بعداً راحت پیدایش کنید.',
            })
      }
    </main>
    <a class="fab" href="#/new/${b.id}">${icon('plus')}<span>فیش تازه</span></a>`;

  hydrateImages(view);

  view.querySelectorAll('[data-type]').forEach((el) => {
    el.onclick = () => {
      viewState.type = el.dataset.type;
      render(view, id);
    };
  });
  view.querySelector('[data-sort]')?.addEventListener('change', (e) => {
    viewState.sort = e.target.value;
    render(view, id);
  });
  view.querySelectorAll('input[name=bstatus]').forEach((el) => {
    el.onchange = () => store.saveBook({ id, status: el.value });
  });
  view.querySelector('[data-export]')?.addEventListener('click', () => openExport({ title: `فیش‌های «${b.title}»`, cards: all }));
  view.querySelector('[data-edit]').onclick = () => bookForm(b);
  view.querySelector('[data-cite]').onclick = () => citeSheet(b);
  view.querySelector('[data-book-summary]')?.addEventListener('click', () => {
    const sorted = [...all].sort((x, y) => (Number(x.page) || 1e9) - (Number(y.page) || 1e9));
    summarySheet({ items: sorted.filter((c) => c.text.trim()).map((c) => ({ text: c.text, ref: c })), book: b, title: `چکیده‌ی فیش‌های «${b.title}»` });
  });
  view.querySelector('[data-loan]')?.addEventListener('click', async () => {
    const to = await promptBox({ title: 'امانت به چه کسی؟', label: 'نام', ok: 'ثبت' });
    if (to) store.saveBook({ id, loan: { to, at: Date.now() } });
  });
  view.querySelector('[data-returned]')?.addEventListener('click', () => {
    store.saveBook({ id, loan: null });
    toast('کتاب برگشت');
  });
  view.querySelector('[data-delete]').onclick = async () => {
    const ok = await confirmBox({
      title: `«${b.title}» حذف شود؟`,
      text: all.length
        ? `${toFa(all.length)} فیش این کتاب هم پاک می‌شود. این کار برگشت‌پذیر نیست، مگر از روی فایل پشتیبان.`
        : 'این کار برگشت‌پذیر نیست.',
      ok: 'حذف کتاب',
      danger: true,
    });
    if (!ok) return;
    await store.deleteBook(id);
    location.hash = '#/';
    toast('کتاب حذف شد');
  };
}

// In-text citation and full reference, for copying into a paper
function citeSheet(b) {
  const ref = reference(b);
  const cite = inText(b, '42');
  const missing = [!b.authors.length && 'نویسنده', !b.year && 'سال نشر', !b.publisher && 'ناشر', !b.place && 'محل نشر'].filter(Boolean);
  sheet(
    `<div class="cite-sheet">
      <h2>${icon('cite')}ارجاع به این کتاب</h2>
      <div class="cite-box"><small>در فهرست منابع</small><p dir="auto">${esc(ref)}</p><button class="btn small" data-copy="${esc(ref)}">${icon('copy')}کپی</button></div>
      <div class="cite-box"><small>درون متن (مثلاً برای صفحه‌ی ۴۲)</small><p dir="auto">${esc(cite)}</p><button class="btn small" data-copy="${esc(cite)}">${icon('copy')}کپی</button></div>
      ${missing.length ? `<p class="hint warn-text">برای ارجاع کامل، ${missing.join('، ')} را در «ویرایش کتاب» وارد کنید.</p>` : ''}
      <p class="hint">نام خانوادگی، آخرین بخش نام نویسنده در نظر گرفته می‌شود. در «نوشته‌ها» ارجاع هر فیش و فهرست منابع خودکار ساخته می‌شود.</p>
      <div class="row-end"><button type="button" class="btn ghost" data-close>بستن</button></div>
    </div>`,
    (d) => {
      d.querySelector('[data-close]').onclick = () => d.close();
      d.querySelectorAll('[data-copy]').forEach((btn) => {
        btn.onclick = async () => {
          try {
            await navigator.clipboard.writeText(btn.dataset.copy);
            toast('کپی شد');
          } catch {
            toast('کپی نشد؛ متن را نگه دارید و دستی کپی کنید');
          }
        };
      });
    },
  );
}
