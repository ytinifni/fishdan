// خلاصه‌ی استخراجی — مهم‌ترین جمله‌های خود متن را برمی‌گزیند، بدون مدل زبانی
//
// امتیاز هر جمله:
//   ۱) وزن TF-IDF واژه‌هایش (واژه‌هایی که در این متن پرتکرار و در کل فیش‌ها کم‌یاب‌اند)
//   ۲) شباهت به «مرکز» متن (جمله‌ای که چکیده‌ی کل متن است، نه یک جزئیات حاشیه‌ای)
//   ۳) کمی امتیاز برای جمله‌ی اول بندها
// جمله‌های خیلی کوتاه یا خیلی شبیه به جمله‌های برگزیده‌ی قبلی کنار گذاشته می‌شوند
// و جمله‌ها به ترتیب اصلی خود در متن برگردانده می‌شوند.

import { tokens, isCandidate, stem, docFreq } from './keywords.js';

// جدا کردن جمله‌ها؛ نقطه‌ی بعد از عدد (مثل ۱.۵) جمله را تمام نمی‌کند
export function sentences(text) {
  const out = [];
  String(text || '')
    .replace(/\r/g, '')
    .split(/\n\s*\n/)
    .forEach((para, pi) => {
      const parts = para
        .replace(/\n/g, ' ')
        .split(/(?<=[.!?؟؛…])(?![\d۰-۹])\s+|(?<=[.!?؟…][»"”)])\s+/)
        .map((s) => s.trim())
        .filter(Boolean);
      parts.forEach((s, i) => out.push({ text: s, para: pi, first: i === 0 }));
    });
  return out;
}

function vector(sentence, df, n) {
  const v = new Map();
  for (const t of tokens(sentence)) {
    if (!isCandidate(t)) continue;
    const s = stem(t);
    v.set(s, (v.get(s) || 0) + 1);
  }
  for (const [s, f] of v) v.set(s, (1 + Math.log(f)) * (Math.log((n + 1) / ((df.get(s) || 0) + 1)) + 1));
  return v;
}

const len = (v) => Math.sqrt([...v.values()].reduce((a, w) => a + w * w, 0)) || 1;
const cos = (a, b) => {
  let dot = 0;
  for (const [s, w] of a) if (b.has(s)) dot += w * b.get(s);
  return dot / (len(a) * len(b));
};

/**
 * items: [{text, ref}] — یک متن یا چند فیش؛ ref برای نشان دادن منبع جمله برمی‌گردد
 * ratio: چه کسری از جمله‌ها (حداقل min و حداکثر max جمله)
 */
export function summarize(items, { ratio = 0.3, min = 2, max = 8 } = {}) {
  const list = (Array.isArray(items) ? items : [{ text: items }]).flatMap((it, ii) =>
    sentences(it.text).map((s) => ({ ...s, ref: it.ref, item: ii })),
  );
  if (list.length <= min) return list;
  const { df, n } = docFreq();
  const centroid = new Map();
  for (const s of list) {
    s.v = vector(s.text, df, n);
    s.words = tokens(s.text).length;
    for (const [k, w] of s.v) centroid.set(k, (centroid.get(k) || 0) + w);
  }
  for (const s of list) {
    const weight = [...s.v.values()].reduce((a, w) => a + w, 0) / Math.sqrt(Math.max(s.words, 4));
    s.score = weight * (0.6 + cos(s.v, centroid)) * (s.first ? 1.15 : 1) * (s.words < 5 ? 0.4 : 1);
  }
  const k = Math.max(min, Math.min(max, Math.round(list.length * ratio)));
  const chosen = [];
  for (const s of [...list].sort((a, b) => b.score - a.score)) {
    if (chosen.length >= k) break;
    if (!s.v.size) continue;
    if (chosen.some((c) => cos(c.v, s.v) > 0.6)) continue; // تکراری
    chosen.push(s);
  }
  return list.filter((s) => chosen.includes(s)).map(({ text, ref, item }) => ({ text, ref, item }));
}
