// پیشنهاد واژه‌ی کلیدی از متن فیش — آماری و سبک، بدون مدل هوش مصنوعی
//
// ۱) واژه‌های کلیدی‌ای که قبلاً در فیش‌های دیگر به کار رفته و در این متن آمده‌اند، اول پیشنهاد می‌شوند
//    (تا واژه‌ها یکدست بمانند).
// ۲) بعد واژه‌هایی که در این متن پرتکرارند ولی در بقیه‌ی فیش‌ها کم‌یاب‌اند (TF-IDF).
// ۳) ترکیب‌های دوکلمه‌ای که در متن تکرار شده‌اند (مثل «ساختار اجتماعی»).

import * as store from './store.js';

const ZWNJ = '‌';

const STOP = new Set(
  `هیچکس هیچچیز هرکس هرچیز کسی چیزی همگی و در به از که این آن با را برای تا یا هم نیز اما ولی اگر چون چه هر همه هیچ بر پس پیش بین روی زیر بالا درباره
  مانند مثل همین همان چنین چنان آنها اینها آن‌ها این‌ها او ما شما من تو ایشان وی خود خویش ای یک دو سه چهار پنج چند
  بسیار خیلی بیشتر کمتر کم زیاد باید نباید شاید است هست نیست بود بودند باشد باشند شد شده شدن شود شوند
  کرد کرده کردن کند کنند کنیم کنم کردند دارد دارند داشت داشته داشتن داریم گفت گفته گوید گویند آید آمد آمده
  رفت رفته دیگر حتی فقط تنها نه بله آری اینکه آنکه چرا چگونه کجا کی وقتی زمانی هنگامی هنگام سپس بعد قبل
  اکنون حال الان هنوز همچنین بلکه زیرا لذا بنابراین درحالی همچون نزد سوی جز غیر بدون طی طبق علیه توسط
  وسیله مورد طور گونه نوع جا چیز کار کسی کسانی چیزی همواره هرگز گاهی دیگری یکی تمام کل برخی بعضی بیش کمی
  آنچه هرچه هرکس نمی می ها های هایی اند ام ایم اید ست همه‌ی همهٔ دیگران خیر چیزها کارها اول دوم سوم
  آنان اینان کدام چندین بسی بس نخست باری آری ایم آیا مگر یعنی ضمن البته واقعا واقعاً اصلا اصلاً کاملا کاملاً
  دارای شامل نسبت جهت باره خاطر لحاظ عنوان صورت حالی وجود ابتدا انتها سر دست راه بار جای
  خواهد خواهند خواهم توان تواند توانند توانست گیرد گیرند دهد دهند داد دادن گرفت گرفتن ساخت شوید کنید باشیم`
    .split(/\s+/)
    .filter(Boolean),
);

// یکسان‌سازی با حفظ نیم‌فاصله (برخلاف norm که نیم‌فاصله را فاصله می‌کند)
const clean = (s) =>
  String(s ?? '')
    .replace(/[يى]/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/ة/g, 'ه')
    .replace(/[أإ]/g, 'ا')
    .replace(/ؤ/g, 'و')
    .replace(/[ً-ٰٟـ]/g, '')
    .replace(/[‎‏]/g, '')
    .toLowerCase();

const tokens = (text) =>
  clean(text)
    // نشانه‌گذاری فارسی/عربی (، ؛ ؟ ٪ …) هم در بازه‌ی حروف عربی است
    .replace(/[\u060C\u060D\u061B\u061E\u061F\u066A-\u066D\u06D4]/g, ' ')
    .split(/[^؀-ۿ‌a-z0-9]+/)
    .map((w) => w.replace(/^‌+|‌+$/g, ''))
    .filter(Boolean);

const plain = (w) => w.replaceAll(ZWNJ, '');

function isCandidate(w) {
  const p = plain(w);
  if (p.length < 3 || /^[\d۰-۹]+$/.test(p)) return false;
  if (STOP.has(w) || STOP.has(p)) return false;
  // فعل‌های «می‌…/نمی‌…»
  if (/^(ن?می)(‌|$)/.test(w)) return false;
  // حرف‌های اضافه‌ی چسبیده
  if (/^(ب|ن)(‌)/.test(w)) return false;
  // فعل‌های التزامی و امری مثل «بگیرد»، «بدهند»
  if (/^ب[^ا\u200c]/.test(p) && /(د|ند|ید|یم)$/.test(p) && p.length >= 4 && p.length <= 7) return false;
  return true;
}

// ریشه‌یابی خیلی سبک: فقط نشانه‌های جمع و «ی» اضافه
// ضمیر و «ی» نکره که با نیم‌فاصله چسبیده‌اند: آزادی‌اش ← آزادی، کتاب‌های ← کتاب
function base(w) {
  const s = w.replace(/‌(اش|ام|ات|مان|تان|شان|ای|ی)$/, '');
  return plain(s).length >= 3 ? s : w;
}

function stem(w) {
  let s = base(w).replace(/‌?(هایی|های|ها)$/, '');
  if (plain(s).length < 3) s = w;
  return plain(s);
}

// متن فیش‌ها برای محاسبه‌ی کمیابی واژه‌ها (با کش ساده)
let dfCache = { key: '', df: new Map(), n: 0 };
function docFreq() {
  const all = store.cards();
  const key = `${all.length}:${all.reduce((m, c) => Math.max(m, c.updatedAt), 0)}`;
  if (dfCache.key === key) return dfCache;
  const df = new Map();
  for (const c of all) {
    const seen = new Set(tokens(c.text).filter(isCandidate).map(stem));
    for (const s of seen) df.set(s, (df.get(s) || 0) + 1);
  }
  dfCache = { key, df, n: all.length };
  return dfCache;
}

const matchKey = (s) => plain(clean(s)).replace(/\s+/g, ' ').trim();

export function suggestKeywords(text, { exclude = [], selfId = null, limit = 6 } = {}) {
  const toks = tokens(text);
  if (!toks.length) return [];
  const excluded = new Set(exclude.map(matchKey));
  const scores = new Map(); // key → {word, score}
  const bump = (key, word, score) => {
    if (excluded.has(key)) return;
    const cur = scores.get(key);
    if (cur) cur.score += score;
    else scores.set(key, { word, score });
  };

  // ۱) واژه‌های کلیدی موجود که در متن آمده‌اند
  const flat = ` ${toks.map(plain).join(' ')} `;
  for (const k of store.allKeywords()) {
    const key = matchKey(k.name);
    if (key.length < 2) continue;
    const re = new RegExp(`\\s${key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(ها|های|هایی|اش|ام|ات|مان|تان|شان)?\\s`);
    if (re.test(flat)) bump(key, k.name, 100 + k.count);
  }

  // ۲) واژه‌های تکی با TF-IDF
  const { df, n } = docFreq();
  const tf = new Map();
  const forms = new Map();
  for (let w of toks) {
    if (!isCandidate(w)) continue;
    w = base(w);
    if (!isCandidate(w)) continue;
    const s = stem(w);
    tf.set(s, (tf.get(s) || 0) + 1);
    const f = forms.get(s) || new Map();
    f.set(w, (f.get(w) || 0) + 1);
    forms.set(s, f);
  }
  const selfCounted = selfId && store.card(selfId) ? 1 : 0;
  for (const [s, count] of tf) {
    const d = Math.max(0, (df.get(s) || 0) - selfCounted);
    const idf = Math.log((n + 1) / (d + 1)) + 1;
    // صورت رایج‌تر واژه در همین متن؛ اگر صورت مفرد هم آمده، همان
    const best = [...forms.get(s).entries()].sort((a, b) => b[1] - a[1])[0][0];
    const word = forms.get(s).has(s) ? s : best;
    bump(matchKey(word), word, count * idf * (1 + Math.min(plain(word).length, 8) / 16));
  }

  // ۳) ترکیب‌های دوکلمه‌ای تکرارشده
  const pairs = new Map();
  for (let i = 0; i < toks.length - 1; i++) {
    if (isCandidate(toks[i]) && isCandidate(toks[i + 1])) {
      const p = `${toks[i]} ${toks[i + 1]}`;
      pairs.set(p, (pairs.get(p) || 0) + 1);
    }
  }
  for (const [p, c] of pairs) if (c >= 2) bump(matchKey(p), p, c * 3);

  // متن خیلی کوتاه: فقط واژه‌های پرتکرار یا موجود
  const minScore = toks.length < 12 ? 100 : 0; // متن خیلی کوتاه: فقط واژه‌های کلیدی موجود
  return [...scores.values()]
    .filter((x) => x.score >= minScore)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((x) => x.word);
}

// ---------- فیش‌های شبیه (شباهت کسینوسی TF-IDF) ----------

export { tokens, isCandidate, stem, docFreq };

// واژه‌های متن، واژه‌های کلیدی و موضوع فیش — واژه‌ی کلیدی و موضوع وزن بیشتری دارند
function cardTerms(c) {
  const tf = new Map();
  const add = (text, w) => {
    for (const t of tokens(text)) {
      if (!isCandidate(t)) continue;
      const s = stem(base(t));
      tf.set(s, (tf.get(s) || 0) + w);
    }
  };
  add(c.text, 1);
  add(c.tables.flatMap((t) => t.rows.flat()).join(' '), 1);
  add(c.keywords.join(' '), 3);
  add(`${c.topic} ${c.subtopic}`, 2);
  return tf;
}

let vecCache = { key: '', vecs: new Map() };
function vectorOf(c, { df, n }) {
  const tf = cardTerms(c);
  const v = new Map();
  let norm2 = 0;
  for (const [s, f] of tf) {
    const idf = Math.log((n + 1) / ((df.get(s) || 0) + 1)) + 1;
    const w = (1 + Math.log(f)) * idf;
    v.set(s, w);
    norm2 += w * w;
  }
  return { v, len: Math.sqrt(norm2) || 1 };
}

function vectors() {
  const d = docFreq();
  if (vecCache.key !== d.key) {
    const vecs = new Map();
    for (const c of store.cards()) vecs.set(c.id, vectorOf(c, d));
    vecCache = { key: d.key, vecs };
  }
  return vecCache.vecs;
}

const cosine = (a, b) => {
  const [small, big] = a.v.size < b.v.size ? [a, b] : [b, a];
  let dot = 0;
  for (const [s, w] of small.v) {
    const o = big.v.get(s);
    if (o) dot += w * o;
  }
  return dot / (a.len * b.len);
};

/** فیش‌هایی که از نظر محتوا به این فیش نزدیک‌اند (به جز خودش و فیش‌هایی که در exclude هستند) */
export function similarCards(c, { limit = 5, exclude = [], min = 0.12 } = {}) {
  const vecs = vectors();
  const me = vectorOf(c, docFreq()); // همیشه از متن فعلی (شاید فیش در حال ویرایش باشد)
  if (!me.v.size) return [];
  const skip = new Set([c.id, ...exclude]);
  const out = [];
  for (const other of store.cards()) {
    if (skip.has(other.id)) continue;
    const sim = cosine(me, vecs.get(other.id));
    if (sim >= min) out.push({ card: other, sim });
  }
  return out.sort((a, b) => b.sim - a.sim).slice(0, limit);
}
