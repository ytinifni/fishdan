import * as store from '../store.js';
import { esc, toFa } from '../util.js';
import { icon, topbar, cover, byline, fichesGrid, empty, confirmBox, toast, hydrateImages } from '../ui.js';
import { bookForm } from './library.js';
import { openExport } from '../export.js';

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
  const counts = { all: all.length };
  for (const k of Object.keys(store.CARD_TYPES)) counts[k] = all.filter((c) => c.type === k).length;
  if (viewState.type !== 'all' && !counts[viewState.type]) viewState.type = 'all';

  let list = viewState.type === 'all' ? all : all.filter((c) => c.type === viewState.type);
  list = list.sort(
    viewState.sort === 'page'
      ? (a, c) => (Number(a.page) || 1e9) - (Number(c.page) || 1e9) || a.createdAt - c.createdAt
      : (a, c) => c.createdAt - a.createdAt,
  );

  const chips = [['all', 'همه', null], ...Object.entries(store.CARD_TYPES).map(([k, t]) => [k, t.label, t.icon])]
    .filter(([k]) => k === 'all' || counts[k])
    .map(
      ([k, label, ic]) =>
        `<button class="chip ${k !== 'all' ? `t-${k}` : ''} ${viewState.type === k ? 'on' : ''}" data-type="${k}">${ic ? icon(ic) : ''}${label}<small>${toFa(counts[k])}</small></button>`,
    )
    .join('');

  const info = byline(b);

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
        </div>
      </section>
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
