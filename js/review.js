// مرور فیش‌ها با فاصله‌های افزاینده (جعبه‌ی لایتنر) و «فیش روز»
//
// هر فیش در یکی از جعبه‌های ۰ تا ۶ است. هر بار «خوب بود» → جعبه‌ی بعد و فاصله‌ی بیشتر؛
// «زودتر نشانم بده» → برگشت به جعبه‌ی ۱. فیش تازه یک روز پس از نوشتن وارد مرور می‌شود.

import * as store from './store.js';

const DAY = 86400000;
export const INTERVALS = [1, 2, 4, 8, 16, 35, 90]; // روز، برای جعبه‌ی ۰ تا ۶

const startOfDay = (t = Date.now()) => {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};

export const dailyLimit = () => store.pref('reviewLimit', 10);

export function stateOf(c) {
  const r = store.review(c.id);
  return r || { id: c.id, box: 0, due: startOfDay(c.createdAt) + DAY, off: false };
}

// فیش‌هایی که امروز نوبت مرورشان است (ستاره‌دارها اول، بعد قدیمی‌ترین نوبت)
export function dueCards({ limit = dailyLimit() } = {}) {
  const end = startOfDay() + DAY;
  const doneToday = reviewedToday();
  const list = store
    .cards()
    .map((c) => ({ c, r: stateOf(c) }))
    .filter(({ r }) => !r.off && r.due < end)
    .sort((a, b) => b.c.starred - a.c.starred || a.r.due - b.r.due);
  return {
    cards: list.slice(0, Math.max(0, limit - doneToday)).map((x) => x.c),
    total: list.length,
    doneToday,
  };
}

export function reviewedToday() {
  const start = startOfDay();
  let n = 0;
  for (const c of store.cards()) {
    const r = store.review(c.id);
    if (r?.last >= start) n++;
  }
  return n;
}

// grade: good | again | off
export async function grade(c, how) {
  const r = stateOf(c);
  const now = Date.now();
  const next = { ...r, last: now };
  if (how === 'off') next.off = true;
  else if (how === 'again') {
    next.box = 1;
    next.due = startOfDay(now) + DAY;
  } else {
    next.box = Math.min(INTERVALS.length - 1, r.box + 1);
    next.due = startOfDay(now) + INTERVALS[next.box] * DAY;
  }
  await store.saveReview(next);
  return next;
}

export async function restore(c) {
  const r = stateOf(c);
  await store.saveReview({ ...r, off: false, box: 1, due: startOfDay() });
}

export const daysUntil = (r) => Math.max(0, Math.round((r.due - startOfDay()) / DAY));

// فیش روز: هر روز یکی، ثابت در طول روز؛ ستاره‌دارها و فیش‌های نقل‌قول شانس بیشتری دارند
export function ficheOfDay() {
  const list = store.cards().filter((c) => c.text.trim().length > 20 && !stateOf(c).off);
  if (!list.length) return null;
  const day = Math.floor(startOfDay() / DAY);
  const weighted = list
    .sort((a, b) => a.createdAt - b.createdAt)
    .flatMap((c) => Array((c.starred ? 3 : 1) * (c.type === 'quote' ? 2 : 1)).fill(c));
  // درهم‌سازی ساده تا روزهای پشت سر هم فیش‌های پشت سر هم نیایند
  let h = day * 2654435761;
  h = (h ^ (h >>> 15)) >>> 0;
  return weighted[h % weighted.length];
}
