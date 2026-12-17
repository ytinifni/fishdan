// Local storage (IndexedDB) + in-memory app state
//
// All data stays on this device. Deleted items are kept as "tombstones"
// ({id, deleted: true, updatedAt}) so that when backup files from two devices
// are merged, deletions carry over too.
//
// Data model:
//   book:    {id, title, authors[], translators[], publisher, place, year, edition, pages,
//             currentPage, status, cover, finishedAt, loan:{to, at}|null, createdAt, updatedAt}
//   card:    {id, bookId, type, text, page, chapter, topic, subtopic, keywords[], starred,
//             images[{id,w,h}], tables[{id, rows[][]}], links[cardId], createdAt, updatedAt}
//   image:   {id, blob, createdAt}   ← kept separately so many photos don't slow the app down
//   review:  {id: cardId, box, due, off, updatedAt}   ← review state, kept apart from the fiche so reviewing
//            doesn't change the fiche's "last edited" time
//   project: {id, title, sections[{id, title, items[{id, cardId} | {id, note}]}], createdAt, updatedAt}
//   prefs:   {key, value, updatedAt} in meta under pref:… keys (e.g. the yearly goal), included in backups

import { uid, norm, uniqSorted, blobToDataURL, dataURLToBlob, posInt } from './util.js';

const DB_NAME = 'fishdan';
const DB_VERSION = 3;

let dbPromise;
function openDb() {
  dbPromise ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      for (const name of ['books', 'cards', 'images', 'reviews', 'projects']) {
        if (!db.objectStoreNames.contains(name)) db.createObjectStore(name, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta', { keyPath: 'key' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

async function run(storeNames, mode, fn) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeNames, mode);
    const result = fn(tx);
    tx.oncomplete = () => resolve(result?.result ?? result);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

const getAll = (name) => run([name], 'readonly', (tx) => tx.objectStore(name).getAll());

// ---------- Constants ----------

export const CARD_TYPES = {
  quote: { label: 'نقل‌قول', icon: 'quote', hint: 'جمله‌ی نویسنده را عیناً بنویسید…' },
  summary: { label: 'خلاصه', icon: 'summary', hint: 'چکیده‌ی این بخش را به زبان خودتان بنویسید…' },
  idea: { label: 'برداشت من', icon: 'idea', hint: 'چه فکری به ذهنتان رسید؟ موافقید؟ مخالفید؟' },
  question: { label: 'پرسش', icon: 'question', hint: 'چه سؤالی برایتان پیش آمد؟' },
  word: { label: 'واژه', icon: 'word', hint: 'واژه یا اصطلاح — و معنی‌اش…' },
};

export const BOOK_STATUS = {
  reading: 'در حال خواندن',
  done: 'خوانده‌ام',
  want: 'می‌خواهم بخوانم',
};

// ---------- Compatibility with older data ----------

const arr = (v) => (Array.isArray(v) ? v : v ? [v] : []);

function normalizeBook(b) {
  if (!b || b.deleted) return b;
  const out = { ...b };
  out.authors = arr(b.authors ?? b.author);
  out.translators = arr(b.translators ?? b.translator);
  delete out.author;
  delete out.translator;
  out.publisher ??= '';
  out.place ??= '';
  out.year ??= '';
  // Edition number and reading progress: positive integers, or '' when unknown
  out.edition = posInt(out.edition);
  out.pages = posInt(out.pages);
  out.currentPage = posInt(out.currentPage);
  out.loan ??= null;
  // "Read" books from older versions have no finish date
  if (out.status === 'done' && !out.finishedAt) out.finishedAt = out.updatedAt || out.createdAt || 0;
  return out;
}

function normalizeCard(c) {
  if (!c || c.deleted) return c;
  const out = { ...c };
  if (Array.isArray(c.tags)) {
    // Version 1: "topics" was a list → the first becomes the main topic, the rest keywords
    out.topic ??= c.tags[0] || '';
    out.keywords ??= c.tags.slice(1);
    delete out.tags;
  }
  out.topic ??= '';
  out.subtopic ??= '';
  out.keywords = arr(out.keywords);
  out.images = arr(out.images);
  out.tables = arr(out.tables);
  out.links = arr(out.links);
  out.text ??= '';
  out.starred = !!out.starred;
  return out;
}

function normalizeProject(p) {
  if (!p || p.deleted) return p;
  const out = { ...p };
  out.title ??= 'بی‌نام';
  out.sections = arr(out.sections).map((sec) => ({ ...sec, title: sec.title ?? '', items: arr(sec.items) }));
  return out;
}

// ---------- State ----------

const state = { books: new Map(), cards: new Map(), reviews: new Map(), projects: new Map(), meta: {} };

const listeners = new Set();
export const subscribe = (fn) => (listeners.add(fn), () => listeners.delete(fn));
const emit = () => listeners.forEach((fn) => fn());

export async function load() {
  const [books, cards, meta, reviews, projects] = await Promise.all(['books', 'cards', 'meta', 'reviews', 'projects'].map(getAll));
  books.forEach((b) => state.books.set(b.id, normalizeBook(b)));
  cards.forEach((c) => state.cards.set(c.id, normalizeCard(c)));
  reviews.forEach((r) => state.reviews.set(r.id, r));
  projects.forEach((p) => state.projects.set(p.id, normalizeProject(p)));
  meta.forEach((m) => (state.meta[m.key] = m.value));
}

// ---------- Reading ----------

export const books = () => [...state.books.values()].filter((b) => !b.deleted);
export const book = (id) => {
  const b = state.books.get(id);
  return b && !b.deleted ? b : null;
};
export const cards = () => [...state.cards.values()].filter((c) => !c.deleted && book(c.bookId));
export const card = (id) => {
  const c = state.cards.get(id);
  return c && !c.deleted && book(c.bookId) ? c : null;
};
export const cardsOf = (bookId) => cards().filter((c) => c.bookId === bookId);
export const meta = (key) => state.meta[key];

export const review = (cardId) => state.reviews.get(cardId) || null;
export const projects = () => [...state.projects.values()].filter((p) => !p.deleted).sort((a, b) => b.updatedAt - a.updatedAt);
export const project = (id) => {
  const p = state.projects.get(id);
  return p && !p.deleted ? p : null;
};

// Preferences synced between devices (e.g. the yearly goal)
export const pref = (key, fallback = null) => state.meta[`pref:${key}`]?.value ?? fallback;
export const setPref = (key, value) => setMeta(`pref:${key}`, { value, updatedAt: Date.now() });

export function lastActivity(b) {
  let t = b.updatedAt || 0;
  for (const c of cardsOf(b.id)) if (c.updatedAt > t) t = c.updatedAt;
  return t;
}

// Fiches that link to this fiche
export const backlinks = (id) => cards().filter((c) => c.links.includes(id) && c.id !== id);
// Two-way links, without duplicates
export function related(c) {
  const out = new Map();
  for (const id of c.links) {
    const x = card(id);
    if (x) out.set(x.id, x);
  }
  for (const x of backlinks(c.id)) out.set(x.id, x);
  return [...out.values()];
}

// Topics as a tree: main topic → subtopics
export function topicTree() {
  const tree = new Map();
  for (const c of cards()) {
    if (!c.topic) continue;
    const key = norm(c.topic);
    if (!tree.has(key)) tree.set(key, { name: c.topic, count: 0, subs: new Map() });
    const node = tree.get(key);
    node.count++;
    if (c.subtopic) {
      const sk = norm(c.subtopic);
      const s = node.subs.get(sk) || { name: c.subtopic, count: 0 };
      s.count++;
      node.subs.set(sk, s);
    }
  }
  return [...tree.values()]
    .map((n) => ({ ...n, subs: [...n.subs.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'fa')) }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'fa'));
}

export const topicNames = () => uniqSorted(cards().map((c) => c.topic));
export const subtopicNames = (topic) =>
  uniqSorted(cards().filter((c) => !topic || norm(c.topic) === norm(topic)).map((c) => c.subtopic));

export function allKeywords() {
  const counts = new Map();
  for (const c of cards())
    for (const k of c.keywords) {
      const key = norm(k);
      const cur = counts.get(key) || { name: k, count: 0 };
      cur.count++;
      counts.set(key, cur);
    }
  return [...counts.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'fa'));
}

// Authors, translators, publishers and places of publication
export const PEOPLE = {
  author: { label: 'نویسنده', plural: 'نویسندگان', of: (b) => b.authors },
  translator: { label: 'مترجم', plural: 'مترجمان', of: (b) => b.translators },
  publisher: { label: 'ناشر', plural: 'ناشران', of: (b) => [b.publisher] },
};

export function people(kind) {
  const map = new Map();
  for (const b of books())
    for (const name of PEOPLE[kind].of(b)) {
      if (!name) continue;
      const key = norm(name);
      const cur = map.get(key) || { kind, name, books: [] };
      cur.books.push(b);
      map.set(key, cur);
    }
  return [...map.values()].sort((a, b) => a.name.localeCompare(b.name, 'fa'));
}

export const names = (kind) => people(kind).map((p) => p.name);
export const places = () => uniqSorted(books().map((b) => b.place));

const bookText = (b) => [b.title, ...b.authors, ...b.translators, b.publisher, b.place, b.year].join(' ');
const cardText = (c) =>
  [c.text, c.chapter, c.topic, c.subtopic, ...c.keywords, ...c.tables.flatMap((t) => t.rows.flat()), book(c.bookId)?.title].join(' ');

// scope: all | cards | books | author | translator | publisher | keyword
export function search(query, scope = 'all') {
  const words = norm(query).split(' ').filter(Boolean);
  const hit = (text) => {
    const t = norm(text);
    return words.every((w) => t.includes(w));
  };
  const out = { books: [], people: [], cards: [] };
  const recent = (a, b) => b.updatedAt - a.updatedAt;

  if (scope in PEOPLE) {
    out.people = people(scope).filter((p) => !words.length || hit(p.name));
    return out;
  }
  if (scope === 'keyword') {
    if (words.length) out.cards = cards().filter((c) => c.keywords.some(hit)).sort(recent);
    return out;
  }
  if (!words.length) return out;
  if (scope === 'all' || scope === 'books') out.books = books().filter((b) => hit(bookText(b)));
  if (scope === 'all') {
    for (const kind of Object.keys(PEOPLE)) out.people.push(...people(kind).filter((p) => hit(p.name)));
  }
  if (scope === 'all' || scope === 'cards') out.cards = cards().filter((c) => hit(cardText(c))).sort(recent);
  return out;
}

// ---------- Writing ----------

async function put(storeName, item) {
  const map = state[storeName];
  map.set(item.id, item);
  await run([storeName], 'readwrite', (tx) => tx.objectStore(storeName).put(item));
  await setMeta('lastChange', Date.now(), false);
  emit();
  requestPersistence();
}

export async function setMeta(key, value, notify = true) {
  state.meta[key] = value;
  await run(['meta'], 'readwrite', (tx) => tx.objectStore('meta').put({ key, value }));
  if (notify) emit();
}

export async function saveBook(data) {
  const now = Date.now();
  const prev = data.id ? state.books.get(data.id) : null;
  // Date the book was finished, for yearly stats
  if (data.status === 'done' && prev?.status !== 'done' && !data.finishedAt) data = { ...data, finishedAt: now };
  if (data.status && data.status !== 'done' && prev?.status === 'done') data = { ...data, finishedAt: null };
  const b = normalizeBook({
    status: 'reading',
    ...(prev && !prev.deleted ? prev : {}),
    ...data,
    id: data.id || uid(),
    createdAt: prev?.createdAt || now,
    updatedAt: now,
  });
  await put('books', b);
  return b;
}

export async function saveCard(data) {
  const now = Date.now();
  const prev = data.id ? state.cards.get(data.id) : null;
  const c = normalizeCard({
    type: 'quote',
    ...(prev && !prev.deleted ? prev : {}),
    ...data,
    id: data.id || uid(),
    createdAt: prev?.createdAt || data.createdAt || now,
    updatedAt: now,
  });
  await put('cards', c);
  return c;
}

export async function deleteCard(id) {
  const prev = state.cards.get(id);
  await put('cards', { id, deleted: true, updatedAt: Date.now() });
  return prev; // For "undo"
}

export async function restoreCard(prev) {
  await put('cards', { ...prev, updatedAt: Date.now() });
}

export async function deleteBook(id) {
  const now = Date.now();
  const tombstones = cardsOf(id).map((c) => ({ id: c.id, deleted: true, updatedAt: now }));
  const bookStone = { id, deleted: true, updatedAt: now };
  tombstones.forEach((t) => state.cards.set(t.id, t));
  state.books.set(id, bookStone);
  await run(['books', 'cards'], 'readwrite', (tx) => {
    tx.objectStore('books').put(bookStone);
    const s = tx.objectStore('cards');
    tombstones.forEach((t) => s.put(t));
  });
  await setMeta('lastChange', now, false);
  emit();
}

// Rename a topic across all fiches
export async function renameTopic(oldName, newName, parent = null) {
  const key = norm(oldName);
  const changed = cards().filter((c) =>
    parent === null ? norm(c.topic) === key : norm(c.topic) === norm(parent) && norm(c.subtopic) === key,
  );
  const now = Date.now();
  const updated = changed.map((c) => (parent === null ? { ...c, topic: newName, updatedAt: now } : { ...c, subtopic: newName, updatedAt: now }));
  updated.forEach((c) => state.cards.set(c.id, c));
  await run(['cards'], 'readwrite', (tx) => updated.forEach((c) => tx.objectStore('cards').put(c)));
  await setMeta('lastChange', now, false);
  emit();
  return updated.length;
}

// ---------- Review ----------

export async function saveReview(r) {
  const item = { ...r, updatedAt: Date.now() };
  state.reviews.set(item.id, item);
  await run(['reviews'], 'readwrite', (tx) => tx.objectStore('reviews').put(item));
  await setMeta('lastChange', item.updatedAt, false);
  emit();
}

// ---------- Writing projects ----------

export async function saveProject(data) {
  const now = Date.now();
  const prev = data.id ? state.projects.get(data.id) : null;
  const p = normalizeProject({
    sections: [],
    ...(prev && !prev.deleted ? prev : {}),
    ...data,
    id: data.id || uid(),
    createdAt: prev?.createdAt || now,
    updatedAt: now,
  });
  await put('projects', p);
  return p;
}

export async function deleteProject(id) {
  await put('projects', { id, deleted: true, updatedAt: Date.now() });
}

// ---------- Images ----------

export async function putImage(blob) {
  const id = uid();
  await run(['images'], 'readwrite', (tx) => tx.objectStore('images').put({ id, blob, createdAt: Date.now() }));
  return id;
}

export async function getImage(id) {
  const rec = await run(['images'], 'readonly', (tx) => tx.objectStore('images').get(id));
  return rec?.blob || null;
}

// ---------- Backup ----------

export async function exportData() {
  // Only images of existing fiches
  const imageIds = new Set(cards().flatMap((c) => c.images.map((i) => i.id)));
  const images = [];
  for (const id of imageIds) {
    const blob = await getImage(id);
    if (blob) images.push({ id, data: await blobToDataURL(blob) });
  }
  const prefs = Object.entries(state.meta)
    .filter(([k]) => k.startsWith('pref:'))
    .map(([k, v]) => ({ key: k.slice(5), ...v }));
  return {
    app: 'fishdan',
    version: 3,
    exportedAt: Date.now(),
    books: [...state.books.values()],
    cards: [...state.cards.values()],
    reviews: [...state.reviews.values()],
    projects: [...state.projects.values()],
    prefs,
    images,
  };
}

// Merge backup data into the current data: for each item, the newer version wins.
export async function mergeData(data) {
  if (!data || data.app !== 'fishdan' || !Array.isArray(data.books) || !Array.isArray(data.cards)) {
    throw new Error('invalid');
  }
  const report = { books: 0, cards: 0, reviews: 0, projects: 0, updated: 0 };
  const pick = (map, items, key, normalize) => {
    const out = [];
    for (const raw of items) {
      if (!raw || typeof raw.id !== 'string') continue;
      const item = normalize(raw);
      const cur = map.get(item.id);
      if (!cur || (item.updatedAt || 0) > (cur.updatedAt || 0)) {
        out.push(item);
        if (!item.deleted && (!cur || cur.deleted)) report[key]++;
      }
    }
    return out;
  };
  const newBooks = pick(state.books, data.books, 'books', normalizeBook);
  const newCards = pick(state.cards, data.cards, 'cards', normalizeCard);
  // Older backup files don't have these sections
  const newReviews = pick(state.reviews, Array.isArray(data.reviews) ? data.reviews : [], 'reviews', (r) => r);
  const newProjects = pick(state.projects, Array.isArray(data.projects) ? data.projects : [], 'projects', normalizeProject);
  const newPrefs = (Array.isArray(data.prefs) ? data.prefs : []).filter(
    (p) => p && typeof p.key === 'string' && (p.updatedAt || 0) > (state.meta[`pref:${p.key}`]?.updatedAt || 0),
  );

  // Images are immutable; only the ones we don't have are added
  const newImages = [];
  for (const img of Array.isArray(data.images) ? data.images : []) {
    if (!img?.id || typeof img.data !== 'string') continue;
    if (await getImage(img.id)) continue;
    newImages.push({ id: img.id, blob: await dataURLToBlob(img.data), createdAt: Date.now() });
  }

  report.updated = newBooks.length + newCards.length + newReviews.length + newProjects.length + newPrefs.length;
  if (!report.updated && !newImages.length) return report;

  newBooks.forEach((b) => state.books.set(b.id, b));
  newCards.forEach((c) => state.cards.set(c.id, c));
  newReviews.forEach((r) => state.reviews.set(r.id, r));
  newProjects.forEach((p) => state.projects.set(p.id, p));
  const prefRecs = newPrefs.map((p) => ({ key: `pref:${p.key}`, value: { value: p.value, updatedAt: p.updatedAt } }));
  prefRecs.forEach((m) => (state.meta[m.key] = m.value));
  await run(['books', 'cards', 'images', 'reviews', 'projects', 'meta'], 'readwrite', (tx) => {
    newBooks.forEach((b) => tx.objectStore('books').put(b));
    newCards.forEach((c) => tx.objectStore('cards').put(c));
    newImages.forEach((i) => tx.objectStore('images').put(i));
    newReviews.forEach((r) => tx.objectStore('reviews').put(r));
    newProjects.forEach((p) => tx.objectStore('projects').put(p));
    prefRecs.forEach((m) => tx.objectStore('meta').put(m));
  });
  await setMeta('lastChange', Date.now(), false);
  emit();
  return report;
}

// Ask the browser never to evict our data automatically
let persistAsked = false;
export async function requestPersistence() {
  if (persistAsked || !navigator.storage?.persist) return;
  persistAsked = true;
  try {
    if (!(await navigator.storage.persisted())) await navigator.storage.persist();
  } catch {
    /* not important */
  }
}
