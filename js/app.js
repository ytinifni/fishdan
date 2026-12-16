// نقطه‌ی شروع برنامه: مسیریابی ساده با # و اتصال بخش‌ها

import * as store from './store.js';
import { initPwa } from './pwa.js';
import { applyTheme } from './theme.js';
import * as library from './views/library.js';
import * as bookView from './views/book.js';
import * as editor from './views/editor.js';
import * as search from './views/search.js';
import * as topics from './views/topics.js';
import * as settings from './views/settings.js';

const view = document.getElementById('view');
let cleanup = null;
let currentRoute = null;
const scrollMemory = new Map();

function parse(hash) {
  const [name = '', ...args] = hash.replace(/^#\/?/, '').split('/');
  return { name, args: args.map((a) => decodeURIComponent(a)) };
}

const TAB_OF = {
  '': 'library',
  book: 'library',
  new: 'library',
  card: 'library',
  topics: 'topics',
  topic: 'topics',
  search: 'search',
  settings: 'settings',
  backup: 'settings',
};

function render() {
  const route = parse(location.hash);
  cleanup?.();
  cleanup = null;
  currentRoute = route;

  const { name, args } = route;
  let result;
  switch (name) {
    case 'book':
      result = bookView.render(view, args[0]);
      break;
    case 'new':
      result = editor.render(view, { bookId: args[0] });
      break;
    case 'card':
      result = editor.render(view, { cardId: args[0] });
      break;
    case 'search':
      result = search.render(view, args[0], args[1]);
      break;
    case 'topics':
      result = topics.render(view);
      break;
    case 'topic':
      result = topics.render(view, args[0], args[1]);
      break;
    case 'settings':
    case 'backup':
      result = settings.render(view);
      break;
    default:
      result = library.render(view);
  }
  if (typeof result === 'function') cleanup = result;

  const tab = TAB_OF[name] || 'library';
  document.querySelectorAll('.tabbar a').forEach((a) => a.classList.toggle('on', a.dataset.tab === tab));
  document.body.dataset.route = name || 'library';
}

// ویرایشگر خودش وضعیتش را مدیریت می‌کند و نباید با هر ذخیره دوباره ساخته شود
function rerender() {
  if (currentRoute && (currentRoute.name === 'new' || currentRoute.name === 'card')) return;
  if (document.querySelector('dialog[open]')) return;
  const y = scrollY;
  render();
  scrollTo(0, y);
}

let lastHash = location.hash;
window.addEventListener('hashchange', () => {
  scrollMemory.set(lastHash, scrollY);
  lastHash = location.hash;
  document.getElementById('print-root').innerHTML = '';
  render();
  scrollTo(0, scrollMemory.get(location.hash) || 0);
});

async function start() {
  applyTheme();
  try {
    await store.load();
  } catch (e) {
    view.innerHTML = `<div class="fatal"><h2>فیش‌دان باز نشد</h2><p>مرورگر اجازه‌ی ذخیره‌سازی نمی‌دهد. اگر در حالت «ناشناس» (Incognito) هستید، برنامه را در حالت عادی باز کنید.</p></div>`;
    console.error(e);
    return;
  }
  if (!store.meta('firstUse')) await store.setMeta('firstUse', Date.now(), false);
  store.subscribe(rerender);
  initPwa(rerender);
  render();
  document.documentElement.classList.add('ready');
}

start();
