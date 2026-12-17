// Spaced review of fiches (Leitner boxes) and the "fiche of the day"
//
// Each fiche sits in one of boxes 0 to 6. Each "good" → next box and a longer interval;
// "show me sooner" → back to box 1. A new fiche enters review one day after it is written.

import * as store from './store.js';

const DAY = 86400000;
export const INTERVALS = [1, 2, 4, 8, 16, 35, 90]; // Days, for boxes 0 to 6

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

// Fiches due for review today (starred first, then the oldest due date)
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

// Fiche of the day: one per day, stable through the day; starred and quote fiches are more likely
export function ficheOfDay() {
  const list = store.cards().filter((c) => c.text.trim().length > 20 && !stateOf(c).off);
  if (!list.length) return null;
  const day = Math.floor(startOfDay() / DAY);
  const weighted = list
    .sort((a, b) => a.createdAt - b.createdAt)
    .flatMap((c) => Array((c.starred ? 3 : 1) * (c.type === 'quote' ? 2 : 1)).fill(c));
  // Simple hash so consecutive days don't pick consecutive fiches
  let h = day * 2654435761;
  h = (h ^ (h >>> 15)) >>> 0;
  return weighted[h % weighted.length];
}
