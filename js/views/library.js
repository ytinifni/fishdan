import * as store from '../store.js';
import { esc, toFa, toEn, joinFa, resizeImage, imageErrorMessage, posInt, readPercent } from '../util.js';
import { icon, topbar, cover, empty, sheet, toast, chipInput, suggestList } from '../ui.js';
import { installable, promptInstall, backupDue, isDesktop } from '../pwa.js';
import { diskStatus, reconnect } from '../diskfile.js';
import { isDark, toggleTheme } from '../theme.js';
import { dueCards, ficheOfDay } from '../review.js';
import { jalali } from './stats.js';

let filter = 'all';

export const themeButton = () =>
  `<button class="icon-btn" data-theme-toggle aria-label="${isDark() ? 'حالت روز' : 'حالت شب'}" title="${isDark() ? 'حالت روز' : 'حالت شب'}">${icon(isDark() ? 'sun' : 'moon')}</button>`;

export function bindThemeButton(view, rerender) {
  view.querySelector('[data-theme-toggle]')?.addEventListener('click', () => {
    toggleTheme();
    rerender();
  });
}

export function render(view) {
  const all = store.books().sort((a, b) => store.lastActivity(b) - store.lastActivity(a));
  const again = () => render(view);

  if (!all.length) {
    view.innerHTML = `
      ${topbar({ title: 'فیش‌دان', sub: 'دفتر یادداشت کتاب‌های شما', actions: `<a class="icon-btn" href="#/help" aria-label="راهنما" title="راهنما">${icon('question')}</a>${themeButton()}` })}
      <main class="page">
        ${empty({
          art: 'welcome',
          title: 'به فیش‌دان خوش آمدید',
          text: 'هر کتابی که می‌خوانید را اینجا اضافه کنید و هنگام خواندن، برایش فیش بنویسید — درست مثل برگه‌های یادداشت کاغذی، اما همیشه مرتب و قابل جستجو.',
          action: `<button class="btn primary big" data-add-book>${icon('plus')}افزودن اولین کتاب</button>`,
        })}
        <ol class="steps">
          <li><b>کتاب را اضافه کنید</b><span>نام کتاب، نویسندگان، مترجمان و اگر خواستید عکس جلدش.</span></li>
          <li><b>هنگام خواندن فیش بنویسید</b><span>نقل‌قول، خلاصه، برداشت خودتان یا پرسش — همراه شماره صفحه. عکس صفحه یا جدول هم می‌شود گذاشت.</span></li>
          <li><b>موضوع بدهید</b><span>موضوع اصلی و فرعی؛ بعداً همه‌ی فیش‌های یک موضوع را از همه‌ی کتاب‌ها یک‌جا می‌بینید.</span></li>
        </ol>
        <p class="welcome-help"><a class="btn ghost" href="#/help">${icon('question')}راهنمای کامل فیش‌دان</a></p>
      </main>`;
    view.querySelector('[data-add-book]').onclick = () => bookForm();
    bindThemeButton(view, again);
    return;
  }

  const counts = { all: all.length, loaned: all.filter((b) => b.loan).length };
  for (const k of Object.keys(store.BOOK_STATUS)) counts[k] = all.filter((b) => b.status === k).length;
  if (filter !== 'all' && !counts[filter]) filter = 'all';
  const list = filter === 'all' ? all : filter === 'loaned' ? all.filter((b) => b.loan) : all.filter((b) => b.status === filter);
  const totalCards = store.cards().length;

  const chips = [['all', 'همه'], ...Object.entries(store.BOOK_STATUS), ['loaned', 'امانت‌داده']]
    .filter(([k]) => k === 'all' || counts[k])
    .map(
      ([k, label]) =>
        `<button class="chip ${filter === k ? 'on' : ''}" data-filter="${k}">${label}<small>${toFa(counts[k])}</small></button>`,
    )
    .join('');

  view.innerHTML = `
    ${topbar({
      title: 'فیش‌دان',
      sub: `${toFa(all.length)} کتاب، ${toFa(totalCards)} فیش`,
      actions: `<a class="icon-btn" href="#/help" aria-label="راهنما" title="راهنما">${icon('question')}</a><a class="icon-btn" href="#/stats" aria-label="آمار مطالعه" title="آمار و هدف مطالعه">${icon('chart')}</a><a class="icon-btn" href="#/search/books" aria-label="جستجوی کتاب" title="جستجوی کتاب">${icon('search')}</a>${themeButton()}`,
    })}
    <main class="page">
      ${banners()}
      ${today()}
      <div class="chips" role="tablist">${chips}</div>
      <div class="shelf">
        ${list
          .map((b) => {
            const n = store.cardsOf(b.id).length;
            const pct = b.status === 'reading' ? readPercent(b) : null;
            return `
            <a class="book-tile" href="#/book/${b.id}">
              ${b.loan ? `<span class="loan-badge" title="نزد ${esc(b.loan.to)}">${icon('loan')}</span>` : ''}
              ${cover(b)}
              <div class="book-tile-info">
                <b>${esc(b.title)}</b>
                ${b.authors.length ? `<span>${esc(joinFa(b.authors))}</span>` : ''}
                <small>${n ? `${toFa(n)} فیش` : 'بدون فیش'}${pct !== null ? `؛ ${toFa(pct)}٪ خوانده` : ''}</small>
                ${pct !== null ? `<i class="mini-track" aria-hidden="true"><i style="--w:${pct}%"></i></i>` : ''}
              </div>
            </a>`;
          })
          .join('')}
      </div>
    </main>
    <button class="fab" data-add-book>${icon('plus')}<span>کتاب تازه</span></button>`;

  view.querySelectorAll('[data-filter]').forEach((el) => {
    el.onclick = () => {
      filter = el.dataset.filter;
      again();
    };
  });
  view.querySelector('[data-add-book]').onclick = () => bookForm();
  view.querySelector('[data-install]')?.addEventListener('click', promptInstall);
  view.querySelector('[data-disk-reconnect]')?.addEventListener('click', () => reconnect().catch(() => {}));
  bindThemeButton(view, again);
}

// "Today": fiche of the day, review and yearly goal
function today() {
  const cards = store.cards();
  if (!cards.length) return '';
  const f = ficheOfDay();
  const { cards: due, total, doneToday } = dueCards();
  const y = jalali(Date.now()).y;
  const goal = store.pref(`goal:${y}`, 0);
  const done = store.books().filter((b) => b.status === 'done' && b.finishedAt && jalali(b.finishedAt).y === y).length;
  const fb = f && store.book(f.bookId);
  return `
    <section class="today">
      ${
        f
          ? `<a class="today-fiche t-${f.type}" href="#/card/${f.id}">
              <small>${icon('sparkle')}فیش روز</small>
              <span class="today-text">${esc(f.text.length > 240 ? `${f.text.slice(0, 240)}…` : f.text)}</span>
              <small class="today-src">${esc(fb.title)}${f.page ? `، ص ${toFa(f.page)}` : ''}</small>
            </a>`
          : ''
      }
      <div class="today-side">
        <a class="today-tile ${due.length ? 'due' : ''}" href="#/review">
          ${icon(due.length ? 'cards' : 'check')}
          <span><b>${due.length ? `${toFa(due.length)} فیش برای مرور` : doneToday ? 'مرور امروز انجام شد' : 'مرور فیش‌ها'}</b>
          <small>${due.length ? 'چند دقیقه، تا فراموش نشوند' : total ? `${toFa(total)} فیش دیگر هم منتظرند` : 'فردا دوباره سر بزنید'}</small></span>
        </a>
        <a class="today-tile" href="#/stats">
          ${icon('target')}
          <span><b>${goal ? `${toFa(done)} از ${toFa(goal)} کتاب` : `${toFa(done)} کتاب در ${toFa(y)}`}</b>
          ${goal ? `<i class="mini-track"><i style="--w:${Math.min(100, (done / goal) * 100)}%"></i></i>` : '<small>هدف سالانه بگذارید</small>'}</span>
        </a>
      </div>
    </section>`;
}

function banners() {
  let html = '';
  const disk = diskStatus();
  if (disk.state === 'permission' || disk.state === 'error') {
    html += `
      ${disk.state === 'permission' ? '<button class="banner warn" data-disk-reconnect>' : '<a class="banner warn" href="#/settings">'}
        ${icon('download')}
        <span><b>ذخیره روی دیسک متوقف است</b>${disk.state === 'permission' ? `برای ادامه‌ی ذخیره در «${esc(disk.name)}» اینجا بزنید و اجازه بدهید.` : esc(disk.error)}</span>
      ${disk.state === 'permission' ? '</button>' : '</a>'}`;
  }
  if (backupDue()) {
    html += `
      <a class="banner warn" href="#/settings">
        ${icon('shield')}
        <span><b>وقت پشتیبان‌گیری است</b>چند روز است از فیش‌هایتان نسخه‌ی پشتیبان نگرفته‌اید.</span>
      </a>`;
  }
  if (installable()) {
    html += isDesktop()
      ? `
      <button class="banner" data-install>
        ${icon('laptop')}
        <span><b>فیش‌دان را روی دسکتاپ بیاورید</b>با یک کلیک نصب کنید تا آیکونش روی دسکتاپ و منوی Start بیاید و در پنجره‌ی جدا، بدون نوار مرورگر، باز شود.</span>
      </button>`
      : `
      <button class="banner" data-install>
        ${icon('phone')}
        <span><b>نصب فیش‌دان</b>برنامه را روی این دستگاه نصب کنید تا مثل یک اپ معمولی باز شود.</span>
      </button>`;
  }
  return html;
}

// ---------- Add / edit book form ----------

export function bookForm(existing = null) {
  const b = existing || { status: 'reading', authors: [], translators: [] };
  let coverData = b.cover || '';

  sheet(
    `
    <form method="dialog" class="book-form">
      <h2>${existing ? 'ویرایش کتاب' : 'کتاب تازه'}</h2>
      <div class="cover-pick">
        <label class="cover-slot" title="عکس جلد">
          <input type="file" accept="image/*" hidden>
          <span class="cover-preview"></span>
        </label>
        <div class="cover-pick-text">
          <b>عکس جلد</b>
          <span>اختیاری — از جلد کتاب عکس بگیرید یا از گالری انتخاب کنید.</span>
          <button type="button" class="link danger" data-remove-cover hidden>حذف عکس</button>
        </div>
      </div>
      <label class="field">
        <span>نام کتاب <em>*</em></span>
        <input name="title" required autocomplete="off" value="${esc(b.title || '')}">
      </label>
      <div class="field">
        <span>نویسنده‌ها</span>
        <div data-authors></div>
      </div>
      <div class="field">
        <span>مترجم‌ها</span>
        <div data-translators></div>
      </div>
      <div class="field-row three">
        <label class="field">
          <span>ناشر</span>
          <input name="publisher" autocomplete="off" value="${esc(b.publisher || '')}">
        </label>
        <label class="field">
          <span>محل نشر</span>
          <input name="place" autocomplete="off" value="${esc(b.place || '')}" placeholder="مثلاً تهران">
        </label>
        <label class="field">
          <span>سال نشر</span>
          <input name="year" inputmode="numeric" autocomplete="off" value="${esc(toFa(b.year || ''))}" placeholder="مثلاً ۱۴۰۲">
        </label>
      </div>
      <div class="field-row">
        <label class="field">
          <span>نوبت چاپ</span>
          <input name="edition" inputmode="numeric" autocomplete="off" value="${esc(toFa(b.edition || ''))}" placeholder="مثلاً ۳">
        </label>
        <label class="field">
          <span>تعداد صفحه‌ها</span>
          <input name="pages" inputmode="numeric" autocomplete="off" value="${esc(toFa(b.pages || ''))}" placeholder="برای نوار پیشرفت">
        </label>
      </div>
      <p class="hint form-hint">شماره‌ی صفحه‌ها در چاپ‌های مختلف فرق می‌کند؛ نوبت چاپ را بنویسید تا ارجاع‌هایتان دقیق باشد.</p>
      <fieldset class="field">
        <legend>وضعیت</legend>
        <div class="segmented">
          ${Object.entries(store.BOOK_STATUS)
            .map(
              ([k, label]) =>
                `<label><input type="radio" name="status" value="${k}" ${b.status === k ? 'checked' : ''}><span>${label}</span></label>`,
            )
            .join('')}
        </div>
      </fieldset>
      <div class="row-end sticky-actions">
        <button type="button" class="btn ghost" data-cancel>انصراف</button>
        <button class="btn primary" value="save">${existing ? 'ذخیره' : 'افزودن کتاب'}</button>
      </div>
    </form>`,
    (d) => {
      const form = d.querySelector('form');
      const preview = d.querySelector('.cover-preview');
      const removeBtn = d.querySelector('[data-remove-cover]');
      const paint = () => {
        preview.innerHTML = coverData ? `<img src="${coverData}" alt="">` : icon('image');
        removeBtn.hidden = !coverData;
      };
      paint();

      const authors = chipInput(d.querySelector('[data-authors]'), {
        values: b.authors,
        placeholder: 'نام نویسنده و Enter',
        label: 'نویسنده‌ها',
        suggest: () => store.names('author'),
      });
      const translators = chipInput(d.querySelector('[data-translators]'), {
        values: b.translators,
        placeholder: 'نام مترجم و Enter',
        label: 'مترجم‌ها',
        suggest: () => store.names('translator'),
      });
      suggestList(form.publisher, () => store.names('publisher'));
      suggestList(form.place, store.places);

      d.querySelector('input[type=file]').onchange = async (e) => {
        const file = e.target.files[0];
        if (!file) return;
        try {
          coverData = await resizeImage(file);
          paint();
        } catch (err) {
          console.warn(err);
          toast(imageErrorMessage(err), { ms: 8000 });
        }
      };
      removeBtn.onclick = () => {
        coverData = '';
        paint();
      };
      d.querySelector('[data-cancel]').onclick = () => d.close();

      form.onsubmit = async (e) => {
        e.preventDefault();
        const f = new FormData(form);
        const title = f.get('title').trim();
        if (!title) return form.title.focus();
        const saved = await store.saveBook({
          id: existing?.id,
          title,
          authors: authors.values(),
          translators: translators.values(),
          publisher: f.get('publisher').trim(),
          place: f.get('place').trim(),
          year: toEn(f.get('year')).trim(),
          edition: posInt(f.get('edition')),
          pages: posInt(f.get('pages')),
          status: f.get('status') || 'reading',
          cover: coverData,
        });
        d.close();
        if (!existing) location.hash = `#/book/${saved.id}`;
        else toast('کتاب به‌روز شد');
      };
      if (!existing) setTimeout(() => form.title.focus(), 50);
    },
  );
}
