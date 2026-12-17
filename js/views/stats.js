// Reading stats and goal
import * as store from '../store.js';
import { esc, toFa, toEn, joinFa } from '../util.js';
import { icon, topbar, cover, empty, promptBox, toast } from '../ui.js';

const MONTHS = ['فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور', 'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند'];
const WEEKDAYS = ['ش', 'ی', 'د', 'س', 'چ', 'پ', 'ج'];
const DAY = 86400000;

const jFmt = new Intl.DateTimeFormat('en-US-u-ca-persian', { year: 'numeric', month: 'numeric', day: 'numeric' });
// Solar Hijri date of a timestamp: {y, m (1 to 12), d}
export function jalali(ts) {
  const parts = Object.fromEntries(jFmt.formatToParts(new Date(ts)).map((p) => [p.type, p.value]));
  return { y: parseInt(parts.year, 10), m: parseInt(parts.month, 10), d: parseInt(parts.day, 10) };
}

const dayKey = (ts) => {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};

const words = (t) => (String(t || '').match(/[^\s‌]+/g) || []).length;

// Horizontal rows with a label and a number: identity by text, not color
function barList(rows, { href = null } = {}) {
  const max = Math.max(1, ...rows.map((r) => r.n));
  return `<div class="hbars">${rows
    .map(
      (r) => `
      <${href ? `a href="${href(r)}"` : 'div'} class="hbar">
        <span class="hbar-label">${r.icon ? icon(r.icon) : ''}<span dir="auto">${esc(r.label)}</span></span>
        <span class="hbar-track"><i style="--w:${(r.n / max) * 100}%"></i></span>
        <b>${toFa(r.n)}</b>
      </${href ? 'a' : 'div'}>`,
    )
    .join('')}</div>`;
}

const top = (map, n = 5) =>
  [...map.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, n)
    .map(([label, count]) => ({ label, n: count }));

export function render(view, yearArg) {
  const cards = store.cards();
  const books = store.books();
  const nowJ = jalali(Date.now());
  const year = Number(toEn(yearArg || '')) || nowJ.y;

  const years = new Set([nowJ.y]);
  cards.forEach((c) => years.add(jalali(c.createdAt).y));
  books.forEach((b) => b.finishedAt && years.add(jalali(b.finishedAt).y));
  const yearList = [...years].sort((a, b) => b - a);

  if (!cards.length && !books.length) {
    view.innerHTML = `${topbar({ title: 'آمار مطالعه', back: '#/' })}<main class="page narrow">${empty({
      title: 'هنوز آماری نیست',
      text: 'با اضافه کردن کتاب و نوشتن فیش، اینجا می‌بینید هر ماه چقدر خوانده و نوشته‌اید و به هدف سالانه‌تان چقدر نزدیک شده‌اید.',
    })}</main>`;
    return;
  }

  const yCards = cards.filter((c) => jalali(c.createdAt).y === year);
  const finished = books.filter((b) => b.status === 'done' && b.finishedAt && jalali(b.finishedAt).y === year).sort((a, b) => a.finishedAt - b.finishedAt);
  const goal = store.pref(`goal:${year}`, 0);

  // Expected progress up to today (current year only)
  let pace = '';
  if (goal && year === nowJ.y) {
    const dayOfYear = (nowJ.m <= 6 ? (nowJ.m - 1) * 31 : 186 + (nowJ.m - 7) * 30) + nowJ.d;
    const expected = (goal * dayOfYear) / 365;
    const diff = finished.length - expected;
    pace =
      diff >= 1
        ? `${toFa(Math.floor(diff))} کتاب جلوتر از برنامه‌اید`
        : diff > -1
          ? 'درست طبق برنامه پیش می‌روید'
          : `برای رسیدن به هدف، تا امروز حدود ${toFa(Math.round(expected))} کتاب لازم بود؛ هنوز وقت هست.`;
    if (finished.length >= goal) pace = 'به هدف امسال رسیدید!';
  }

  // Fiches per month
  const perMonth = Array(12).fill(0);
  yCards.forEach((c) => perMonth[jalali(c.createdAt).m - 1]++);
  const doneMonth = Array(12).fill(0);
  finished.forEach((b) => doneMonth[jalali(b.finishedAt).m - 1]++);
  const maxMonth = Math.max(1, ...perMonth);

  // Fiche-writing days: the last 26 weeks, weeks starting on Saturday
  const perDay = new Map();
  cards.forEach((c) => perDay.set(dayKey(c.createdAt), (perDay.get(dayKey(c.createdAt)) || 0) + 1));
  const today = dayKey(Date.now());
  const sinceSat = (new Date(today).getDay() + 1) % 7; // Saturday = 0
  const gridStart = today - (sinceSat + 25 * 7) * DAY;
  const cells = [];
  for (let t = gridStart; t <= today; t += DAY) cells.push({ t, n: perDay.get(dayKey(t + DAY / 2)) || 0 });
  const maxDay = Math.max(1, ...cells.map((c) => c.n));
  const level = (n) => (n === 0 ? 0 : Math.min(4, Math.ceil((n / maxDay) * 4)));

  // Streak of consecutive days (today or yesterday must have a fiche)
  let streak = 0;
  for (let t = perDay.has(today) ? today : today - DAY; perDay.has(dayKey(t + DAY / 2)); t -= DAY) streak++;
  let best = 0;
  let run = 0;
  let prev = null;
  [...perDay.keys()]
    .sort((a, b) => a - b)
    .forEach((d) => {
      run = prev !== null && Math.round((d - prev) / DAY) === 1 ? run + 1 : 1;
      best = Math.max(best, run);
      prev = d;
    });
  const yDays = new Set(yCards.map((c) => dayKey(c.createdAt))).size;

  // Top items this year
  const byBook = new Map();
  const byTopic = new Map();
  const byAuthor = new Map();
  const byType = new Map(Object.keys(store.CARD_TYPES).map((k) => [k, 0]));
  for (const c of yCards) {
    const b = store.book(c.bookId);
    byBook.set(b.id, (byBook.get(b.id) || 0) + 1);
    if (c.topic) byTopic.set(c.topic, (byTopic.get(c.topic) || 0) + 1);
    b.authors.forEach((a) => byAuthor.set(a, (byAuthor.get(a) || 0) + 1));
    byType.set(c.type, (byType.get(c.type) || 0) + 1);
  }
  const bookRows = [...byBook.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([id, n]) => ({ id, label: store.book(id).title, n }));
  const loans = books.filter((b) => b.loan);

  view.innerHTML = `
    ${topbar({ title: 'آمار مطالعه', sub: `سال ${toFa(year)}`, back: '#/' })}
    <main class="page narrow stats">
      ${
        yearList.length > 1
          ? `<div class="chips">${yearList.map((y) => `<a class="chip ${y === year ? 'on' : ''}" href="#/stats/${y}">${toFa(y)}</a>`).join('')}</div>`
          : ''
      }

      <section class="panel goal">
        <div class="panel-head">${icon('target')}<h2>هدف ${toFa(year)}</h2>
          <button class="btn small ghost" data-goal>${icon('edit')}${goal ? 'تغییر' : 'گذاشتن هدف'}</button>
        </div>
        ${
          goal
            ? `<div class="goal-big"><b>${toFa(finished.length)}</b><span>از ${toFa(goal)} کتاب</span></div>
               <div class="goal-track" role="progressbar" aria-valuemin="0" aria-valuemax="${goal}" aria-valuenow="${finished.length}"><i style="--w:${Math.min(100, (finished.length / goal) * 100)}%"></i></div>
               ${pace ? `<p class="goal-pace">${pace}</p>` : ''}`
            : `<p>امسال می‌خواهید چند کتاب بخوانید؟ هدف بگذارید تا پیشرفتتان را ببینید. ${finished.length ? `تا اینجا ${toFa(finished.length)} کتاب را تمام کرده‌اید.` : ''}</p>`
        }
      </section>

      <div class="stat-tiles">
        <div class="stat-tile"><b>${toFa(finished.length)}</b><span>کتاب تمام‌شده</span></div>
        <div class="stat-tile"><b>${toFa(yCards.length)}</b><span>فیش</span></div>
        <div class="stat-tile"><b>${toFa(yCards.reduce((a, c) => a + words(c.text), 0))}</b><span>واژه نوشته‌اید</span></div>
        <div class="stat-tile"><b>${toFa(yDays)}</b><span>روز فیش‌نویسی</span></div>
      </div>

      <section class="panel">
        <div class="panel-head">${icon('chart')}<h2>فیش‌ها در هر ماه</h2></div>
        ${
          yCards.length
            ? `<div class="months" role="img" aria-label="تعداد فیش در هر ماه سال ${toFa(year)}">
            ${perMonth
              .map(
                (n, i) => `
              <div class="month ${year === nowJ.y && i === nowJ.m - 1 ? 'now' : ''}" tabindex="0" data-tip="${MONTHS[i]}: ${toFa(n)} فیش${doneMonth[i] ? `، ${toFa(doneMonth[i])} کتاب تمام شد` : ''}">
                <span class="month-bar"><i style="--h:${(n / maxMonth) * 100}%">${n === maxMonth && n ? `<em>${toFa(n)}</em>` : ''}</i></span>
                ${doneMonth[i] ? `<span class="month-done" title="کتاب تمام‌شده">${icon('books')}${doneMonth[i] > 1 ? toFa(doneMonth[i]) : ''}</span>` : '<span class="month-done"></span>'}
                <small>${MONTHS[i]}</small>
              </div>`,
              )
              .join('')}
          </div>
          <details class="table-view"><summary>نمایش به‌صورت جدول</summary>
            <table class="ftable"><tr><th>ماه</th><th>فیش</th><th>کتاب تمام‌شده</th></tr>
            ${perMonth.map((n, i) => `<tr><td>${MONTHS[i]}</td><td>${toFa(n)}</td><td>${toFa(doneMonth[i])}</td></tr>`).join('')}</table>
          </details>`
            : `<p>در سال ${toFa(year)} فیشی ننوشته‌اید.</p>`
        }
      </section>

      <section class="panel">
        <div class="panel-head">${icon('calendar')}<h2>روزهای فیش‌نویسی</h2></div>
        <p class="streak">${streak ? `${toFa(streak)} روز پشت سر هم فیش نوشته‌اید.` : 'امروز هنوز فیشی ننوشته‌اید.'} ${best > 1 ? `بیشترین: ${toFa(best)} روز.` : ''}</p>
        <div class="heat-wrap">
          <div class="heat-days">${WEEKDAYS.map((d, i) => `<small>${i % 2 ? '' : d}</small>`).join('')}</div>
          <div class="heat" aria-label="۲۶ هفته‌ی اخیر">
            ${cells.map((c) => `<i class="l${level(c.n)}" data-tip="${new Intl.DateTimeFormat('fa-IR-u-ca-persian', { day: 'numeric', month: 'long' }).format(c.t)}: ${c.n ? `${toFa(c.n)} فیش` : 'بدون فیش'}" tabindex="-1"></i>`).join('')}
          </div>
        </div>
        <div class="heat-legend"><small>کم</small><i class="l1"></i><i class="l2"></i><i class="l3"></i><i class="l4"></i><small>زیاد</small></div>
      </section>

      ${
        yCards.length
          ? `
      <section class="panel">
        <div class="panel-head">${icon('cards')}<h2>نوع فیش‌ها</h2></div>
        ${barList([...byType.entries()].map(([k, n]) => ({ label: store.CARD_TYPES[k].label, icon: store.CARD_TYPES[k].icon, n })))}
      </section>
      <section class="panel">
        <div class="panel-head">${icon('books')}<h2>پرفیش‌ترین کتاب‌ها</h2></div>
        ${barList(bookRows, { href: (r) => `#/book/${r.id}` })}
      </section>
      ${byTopic.size ? `<section class="panel"><div class="panel-head">${icon('tag')}<h2>موضوع‌ها</h2></div>${barList(top(byTopic), { href: (r) => `#/topic/${encodeURIComponent(r.label)}` })}</section>` : ''}
      ${byAuthor.size ? `<section class="panel"><div class="panel-head">${icon('user')}<h2>نویسنده‌ها</h2></div>${barList(top(byAuthor), { href: (r) => `#/search/author/${encodeURIComponent(r.label)}` })}</section>` : ''}`
          : ''
      }

      ${
        finished.length
          ? `<h3 class="section-title">${icon('check')}کتاب‌های تمام‌شده در ${toFa(year)}<small>${toFa(finished.length)}</small></h3>
        <div class="book-rows">${finished
          .map(
            (b) => `<a class="book-row" href="#/book/${b.id}">${cover(b, 'sm')}<span><b>${esc(b.title)}</b><small>${esc(joinFa(b.authors))}${b.authors.length ? '، ' : ''}${new Intl.DateTimeFormat('fa-IR-u-ca-persian', { day: 'numeric', month: 'long' }).format(b.finishedAt)}</small></span></a>`,
          )
          .join('')}</div>`
          : ''
      }
      ${
        loans.length
          ? `<h3 class="section-title">${icon('loan')}کتاب‌های امانت‌داده<small>${toFa(loans.length)}</small></h3>
        <div class="book-rows">${loans.map((b) => `<a class="book-row" href="#/book/${b.id}">${cover(b, 'sm')}<span><b>${esc(b.title)}</b><small>نزد ${esc(b.loan.to)}</small></span></a>`).join('')}</div>`
          : ''
      }
    </main>`;

  view.querySelector('[data-goal]').onclick = async () => {
    const v = await promptBox({ title: `هدف ${toFa(year)}`, label: 'چند کتاب؟', value: goal ? toFa(goal) : '', ok: 'ذخیره' });
    if (v === null) return;
    const n = parseInt(toEn(v), 10);
    if (!(n > 0 && n < 1000)) return toast('یک عدد بنویسید، مثلاً ۲۰');
    store.setPref(`goal:${year}`, n);
  };
}
