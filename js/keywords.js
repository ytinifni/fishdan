// Keyword suggestions from fiche text: statistical and lightweight, no AI model
//
// 1) Existing keywords already used on other fiches that appear in this text come first
//    (so the vocabulary stays consistent).
// 2) Then words frequent in this text but rare across other fiches (TF-IDF).
// 3) Two-word phrases repeated in the text (e.g. «ساختار اجتماعی»).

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

// Normalization that keeps the ZWNJ (unlike norm, which turns it into a space)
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
    // Persian/Arabic punctuation (، ؛ ؟ ٪ …) also lies in the Arabic letter range
    .replace(/[\u060C\u060D\u061B\u061E\u061F\u066A-\u066D\u06D4]/g, ' ')
    .split(/[^؀-ۿ‌a-z0-9]+/)
    .map((w) => w.replace(/^‌+|‌+$/g, ''))
    .filter(Boolean);

const plain = (w) => w.replaceAll(ZWNJ, '');

function isCandidate(w) {
  const p = plain(w);
  if (p.length < 3 || /^[\d۰-۹]+$/.test(p)) return false;
  if (STOP.has(w) || STOP.has(p)) return false;
  // Verbs starting with «می‌…/نمی‌…»
  if (/^(ن?می)(‌|$)/.test(w)) return false;
  // Attached prepositions
  if (/^(ب|ن)(‌)/.test(w)) return false;
  // Subjunctive and imperative verbs such as «بگیرد»، «بدهند»
  if (/^ب[^ا\u200c]/.test(p) && /(د|ند|ید|یم)$/.test(p) && p.length >= 4 && p.length <= 7) return false;
  return true;
}

// Very light stemming: only plural markers and the ezafe «ی»
// Pronoun and indefinite «ی» suffixes attached with a ZWNJ: آزادی‌اش → آزادی، کتاب‌های → کتاب
function base(w) {
  const s = w.replace(/‌(اش|ام|ات|مان|تان|شان|ای|ی)$/, '');
  return plain(s).length >= 3 ? s : w;
}

function stem(w) {
  let s = base(w).replace(/‌?(هایی|های|ها)$/, '');
  if (plain(s).length < 3) s = w;
  return plain(s);
}

// Fiche texts used to compute word rarity (with a simple cache)
let dfCache = { key: '', df: new Map(), n: 0 };
function docFreq() {
  const all = store.cards();
  // Count plus the sum of update times: changes on any add, delete or edit, including
  // merges that bring in older fiches (a max alone would miss those)
  const key = `${all.length}:${all.reduce((sum, c) => sum + (c.updatedAt || 0), 0)}`;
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

  // 1) Existing keywords that appear in the text
  const flat = ` ${toks.map(plain).join(' ')} `;
  for (const k of store.allKeywords()) {
    const key = matchKey(k.name);
    if (key.length < 2) continue;
    const re = new RegExp(`\\s${key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(ها|های|هایی|اش|ام|ات|مان|تان|شان)?\\s`);
    if (re.test(flat)) bump(key, k.name, 100 + k.count);
  }

  // 2) Single words by TF-IDF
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
    // The more common form of the word in this text; if the singular form occurs too, use it
    const best = [...forms.get(s).entries()].sort((a, b) => b[1] - a[1])[0][0];
    const word = forms.get(s).has(s) ? s : best;
    bump(matchKey(word), word, count * idf * (1 + Math.min(plain(word).length, 8) / 16));
  }

  // 3) Repeated two-word phrases
  const pairs = new Map();
  for (let i = 0; i < toks.length - 1; i++) {
    if (isCandidate(toks[i]) && isCandidate(toks[i + 1])) {
      const p = `${toks[i]} ${toks[i + 1]}`;
      pairs.set(p, (pairs.get(p) || 0) + 1);
    }
  }
  for (const [p, c] of pairs) if (c >= 2) bump(matchKey(p), p, c * 3);

  // Very short text: only frequent or existing words
  const minScore = toks.length < 12 ? 100 : 0; // Very short text: only existing keywords
  return [...scores.values()]
    .filter((x) => x.score >= minScore)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((x) => x.word);
}

// ---------- Similar fiches (TF-IDF cosine similarity) ----------

export { tokens, isCandidate, stem, docFreq };

// Text words, keywords and the fiche's topic; keywords and topic weigh more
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

/** Fiches whose content is close to this one (excluding itself and any ids in exclude) */
export function similarCards(c, { limit = 5, exclude = [], min = 0.12 } = {}) {
  const vecs = vectors();
  const me = vectorOf(c, docFreq()); // Always from the current text (the fiche may be being edited)
  if (!me.v.size) return [];
  const skip = new Set([c.id, ...exclude]);
  const out = [];
  for (const other of store.cards()) {
    if (skip.has(other.id)) continue;
    let vec = vecs.get(other.id);
    if (!vec) vecs.set(other.id, (vec = vectorOf(other, docFreq())));
    const sim = cosine(me, vec);
    if (sim >= min) out.push({ card: other, sim });
  }
  return out.sort((a, b) => b.sim - a.sim).slice(0, limit);
}
