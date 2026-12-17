// Daily review of fiches
import * as store from '../store.js';
import { esc, toFa } from '../util.js';
import { icon, topbar, topicLabel, tableHTML, hydrateImages, lightbox, fichesGrid, empty, toast, byline } from '../ui.js';
import { dueCards, grade, stateOf, daysUntil, restore, dailyLimit, INTERVALS } from '../review.js';

let extra = 0; // "A few more fiches" on the same day
let showOff = false;

const LIMITS = [5, 10, 20, 40];

export function fullFiche(c) {
  const b = store.book(c.bookId);
  const t = store.CARD_TYPES[c.type];
  const where = [c.page ? `ص ${toFa(c.page)}` : '', c.chapter ? esc(c.chapter) : ''].filter(Boolean).join('، ');
  return `
    <article class="review-card t-${c.type}">
      <div class="fiche-head">
        <span class="fiche-type">${icon(t.icon)}${t.label}</span>
        ${where ? `<span class="fiche-where">${where}</span>` : ''}
      </div>
      ${c.topic || c.subtopic ? `<div class="fiche-topic">${topicLabel(c)}</div>` : ''}
      ${c.text ? `<div class="review-text">${esc(c.text)}</div>` : ''}
      ${c.images.length ? `<div class="review-imgs">${c.images.map((i) => `<img data-img="${i.id}" data-open="${i.id}" alt="">`).join('')}</div>` : ''}
      ${c.tables.map((tb) => tableHTML(tb)).join('')}
      ${c.keywords.length ? `<div class="fiche-tags">${c.keywords.map((k) => `<span class="tag">${esc(k)}</span>`).join('')}</div>` : ''}
      <div class="review-book">
        <a href="#/book/${b.id}"><b>${esc(b.title)}</b></a>
        ${byline(b, { links: false }) ? `<small>${byline(b, { links: false })}</small>` : ''}
      </div>
    </article>`;
}

export function render(view) {
  const all = store.cards();
  const { cards, total, doneToday } = dueCards({ limit: dailyLimit() + extra });
  const c = cards[0];
  const starred = all.filter((x) => x.starred).sort((a, b) => b.updatedAt - a.updatedAt);
  const off = all.filter((x) => stateOf(x).off);
  const left = Math.min(cards.length, total);

  let body;
  if (!all.length) {
    body = empty({
      title: 'هنوز فیشی برای مرور نیست',
      text: 'هر فیشی که می‌نویسید از فردایش وارد مرور می‌شود: اول زود به زود، بعد با فاصله‌های بیشتر — تا نوشته‌هایتان فراموش نشوند.',
    });
  } else if (c) {
    const r = stateOf(c);
    body = `
      <div class="review-progress">
        <span>${toFa(doneToday + 1)} از ${toFa(doneToday + left)}</span>
        <i style="--p:${(doneToday / (doneToday + left)) * 100}%"></i>
      </div>
      ${fullFiche(c)}
      <div class="review-actions">
        <button class="btn" data-grade="again">${icon('rotate')}زودتر نشانم بده</button>
        <button class="btn primary" data-grade="good">${icon('check')}خوب، بعداً</button>
      </div>
      <p class="hint review-next">«خوب، بعداً»: دوباره ${toFa(INTERVALS[Math.min(INTERVALS.length - 1, r.box + 1)])} روز دیگر، «زودتر»: فردا</p>
      <div class="review-more">
        <button class="btn small ghost" data-star>${icon('star', c.starred ? 'filled' : '')}${c.starred ? 'ستاره‌دار' : 'ستاره'}</button>
        <a class="btn small ghost" href="#/card/${c.id}">${icon('edit')}ویرایش</a>
        <button class="btn small ghost" data-grade="off">${icon('close')}دیگر مرور نشود</button>
      </div>`;
  } else {
    const nextDue = all.map(stateOf).filter((r) => !r.off).sort((a, b) => a.due - b.due)[0];
    body = `
      <div class="review-done">
        <div class="review-done-art" aria-hidden="true">${icon('check')}</div>
        <h2>${doneToday ? 'مرور امروز تمام شد' : 'امروز فیشی برای مرور نیست'}</h2>
        <p>${doneToday ? `امروز ${toFa(doneToday)} فیش را مرور کردید.` : ''} ${
          total > 0 ? `${toFa(total)} فیش دیگر هم نوبتشان رسیده.` : nextDue ? `نوبت بعدی: ${daysUntil(nextDue) <= 1 ? 'فردا' : `${toFa(daysUntil(nextDue))} روز دیگر`}.` : ''
        }</p>
        ${total > 0 ? `<button class="btn primary" data-extra>${icon('plus')}${toFa(Math.min(5, total))} فیش دیگر</button>` : ''}
      </div>`;
  }

  view.innerHTML = `
    ${topbar({ title: 'مرور فیش‌ها', sub: 'هر روز چند فیش قدیمی، تا فراموش نشوند', back: '#/' })}
    <main class="page narrow review">
      ${body}
      ${
        all.length
          ? `
      <section class="panel review-settings">
        <div class="panel-head">${icon('settings')}<h2>هر روز چند فیش؟</h2></div>
        <div class="segmented wide" role="radiogroup" aria-label="تعداد مرور روزانه">
          ${LIMITS.map((n) => `<label><input type="radio" name="limit" value="${n}" ${dailyLimit() === n ? 'checked' : ''}><span>${toFa(n)}</span></label>`).join('')}
        </div>
      </section>`
          : ''
      }
      ${starred.length ? `<h3 class="section-title">${icon('star')}فیش‌های ستاره‌دار<small>${toFa(starred.length)}</small></h3>${fichesGrid(starred, { showBook: true })}` : ''}
      ${
        off.length
          ? `<h3 class="section-title"><button class="link" data-show-off>${icon('close')}کنار گذاشته از مرور <small>${toFa(off.length)}</small></button></h3>
             ${showOff ? `<div class="related-list">${off.map((x) => `<div class="off-row">${fichesGrid([x])}<button class="btn small" data-restore="${x.id}">${icon('rotate')}برگرداندن به مرور</button></div>`).join('')}</div>` : ''}`
          : ''
      }
    </main>`;

  hydrateImages(view);
  view.querySelectorAll('.review-card [data-open]').forEach((el) => (el.onclick = () => lightbox(el.dataset.open)));
  view.querySelectorAll('[data-grade]').forEach((btn) => {
    btn.onclick = async () => {
      btn.disabled = true;
      await grade(c, btn.dataset.grade);
      if (btn.dataset.grade === 'off') toast('این فیش دیگر در مرور نمی‌آید', { action: 'بازگرداندن', onAction: () => restore(c) });
      scrollTo(0, 0);
    };
  });
  view.querySelector('[data-star]')?.addEventListener('click', () => store.saveCard({ id: c.id, starred: !c.starred }));
  view.querySelector('[data-extra]')?.addEventListener('click', () => {
    extra += 5;
    render(view);
  });
  view.querySelectorAll('input[name=limit]').forEach((el) => (el.onchange = () => store.setPref('reviewLimit', Number(el.value))));
  view.querySelector('[data-show-off]')?.addEventListener('click', () => {
    showOff = !showOff;
    render(view);
  });
  view.querySelectorAll('[data-restore]').forEach((btn) => {
    btn.onclick = () => restore(store.card(btn.dataset.restore));
  });
}
