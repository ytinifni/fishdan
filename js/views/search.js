// Search: everything, fiches, books, author, translator, publisher, keyword

import * as store from '../store.js';
import { esc, toFa, debounce, joinFa } from '../util.js';
import { icon, topbar, cover, fichesGrid, empty, hydrateImages } from '../ui.js';
import { openExport } from '../export.js';

const SCOPES = {
  all: 'همه',
  cards: 'فیش‌ها',
  books: 'کتاب‌ها',
  author: 'نویسنده',
  translator: 'مترجم',
  publisher: 'ناشر',
  keyword: 'واژه‌ی کلیدی',
};

const PLACEHOLDER = {
  all: 'یک کلمه از فیش، نام کتاب، نویسنده یا موضوع…',
  cards: 'متن، موضوع، فصل یا واژه‌ی کلیدی فیش…',
  books: 'نام کتاب، نویسنده، مترجم، ناشر یا سال…',
  author: 'نام نویسنده…',
  translator: 'نام مترجم…',
  publisher: 'نام ناشر…',
  keyword: 'واژه‌ی کلیدی…',
};

const st = { scope: 'all', q: '' };

const bookRow = (b) => `
  <a class="book-row" href="#/book/${b.id}">${cover(b, 'sm')}
    <span><b>${esc(b.title)}</b><small>${esc([joinFa(b.authors), b.publisher, toFa(b.year)].filter(Boolean).join('، '))}</small></span>
  </a>`;

export function render(view, scope, q) {
  if (scope && SCOPES[scope]) st.scope = scope;
  if (q !== undefined && q !== '') st.q = q;
  else if (scope) st.q = '';

  view.innerHTML = `
    ${topbar({ title: 'جستجو' })}
    <main class="page">
      <label class="searchbox">
        ${icon('search')}
        <input type="search" placeholder="${PLACEHOLDER[st.scope]}" value="${esc(st.q)}" enterkeyhint="search" aria-label="جستجو">
      </label>
      <div class="chips scopes" role="tablist">
        ${Object.entries(SCOPES)
          .map(([k, label]) => `<button class="chip ${st.scope === k ? 'on' : ''}" data-scope="${k}">${label}</button>`)
          .join('')}
      </div>
      <div class="results"></div>
    </main>`;

  const input = view.querySelector('input');
  const out = view.querySelector('.results');

  const paint = () => {
    const query = input.value.trim();
    st.q = query;
    const r = store.search(query, st.scope);

    // List view when nothing has been typed
    if (!query) {
      if (st.scope in store.PEOPLE) return (out.innerHTML = peopleList(r.people, true));
      if (st.scope === 'keyword') return (out.innerHTML = keywordCloud());
      if (st.scope === 'books') return (out.innerHTML = booksList(store.books()));
      out.innerHTML = store.cards().length
        ? `<p class="hint">در متن فیش‌ها، موضوع‌ها، واژه‌های کلیدی، جدول‌ها، نام کتاب‌ها و نام نویسندگان، مترجمان و ناشران جستجو می‌شود.</p>`
        : empty({ title: 'هنوز فیشی نیست', text: 'وقتی فیش بنویسید، اینجا می‌توانید در همه‌شان جستجو کنید.' });
      return;
    }

    if (!r.books.length && !r.people.length && !r.cards.length) {
      out.innerHTML = `<p class="hint">چیزی با «${esc(query)}» پیدا نشد.</p>`;
      return;
    }
    out.innerHTML = `
      ${r.people.length ? peopleList(r.people, st.scope in store.PEOPLE) : ''}
      ${r.books.length ? booksList(r.books) : ''}
      ${
        r.cards.length
          ? `<h3 class="section-title">فیش‌ها <small>${toFa(r.cards.length)}</small>
               <button class="link" data-export>${icon('printer')}خروجی</button></h3>
             ${fichesGrid(r.cards, { showBook: true, query })}`
          : ''
      }`;
    hydrateImages(out);
    out.querySelector('[data-export]')?.addEventListener('click', () =>
      openExport({ title: `نتیجه‌ی جستجوی «${query}»`, cards: r.cards }),
    );
  };

  input.addEventListener('input', debounce(paint, 150));
  view.querySelectorAll('[data-scope]').forEach((el) => {
    el.onclick = () => {
      st.scope = el.dataset.scope;
      view.querySelectorAll('[data-scope]').forEach((c) => c.classList.toggle('on', c === el));
      input.placeholder = PLACEHOLDER[st.scope];
      paint();
      input.focus();
    };
  });
  paint();
  if (matchMedia('(pointer: fine)').matches || !st.q) input.focus();
}

function booksList(books) {
  if (!books.length) return '<p class="hint">هنوز کتابی ندارید.</p>';
  return `<h3 class="section-title">کتاب‌ها <small>${toFa(books.length)}</small></h3>
    <div class="book-rows">${books.sort((a, b) => a.title.localeCompare(b.title, 'fa')).map(bookRow).join('')}</div>`;
}

// Authors/translators/publishers with their books
function peopleList(list, standalone) {
  if (!list.length) return '<p class="hint">کسی پیدا نشد.</p>';
  return `
    ${standalone ? '' : '<h3 class="section-title">افراد و ناشران</h3>'}
    <div class="people">
      ${list
        .map(
          (p) => `
        <section class="person-card">
          <h4>${icon(p.kind === 'publisher' ? 'folder' : 'user')}${esc(p.name)}
            <small>${store.PEOPLE[p.kind].label}، ${toFa(p.books.length)} کتاب</small></h4>
          <div class="book-rows">${p.books.map(bookRow).join('')}</div>
        </section>`,
        )
        .join('')}
    </div>`;
}

function keywordCloud() {
  const list = store.allKeywords();
  if (!list.length) return '<p class="hint">هنوز واژه‌ی کلیدی‌ای ننوشته‌اید. در هر فیش، بخش «واژه‌های کلیدی» را پر کنید.</p>';
  const max = list[0].count;
  return `<div class="topic-cloud">${list
    .map(
      (k) =>
        `<a class="topic small" href="#/search/keyword/${encodeURIComponent(k.name)}" style="--w:${Math.min(1, 0.3 + k.count / max)}">${esc(k.name)}<small>${toFa(k.count)}</small></a>`,
    )
    .join('')}</div>`;
}
