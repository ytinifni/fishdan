// App entry point: simple hash routing and wiring of the views

import * as store from './store.js';
import { initPwa } from './pwa.js';
import { initDisk } from './diskfile.js';
import { applyTheme } from './theme.js';
import * as library from './views/library.js';
import * as bookView from './views/book.js';
import * as editor from './views/editor.js';
import * as search from './views/search.js';
import * as topics from './views/topics.js';
import * as settings from './views/settings.js';
import * as review from './views/review.js';
import * as projects from './views/projects.js';
import * as stats from './views/stats.js';
import * as graph from './views/graph.js';
import * as help from './views/help.js';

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
  review: 'library',
  stats: 'library',
  projects: 'projects',
  project: 'projects',
  graph: 'topics',
  help: 'settings',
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
    case 'review':
      result = review.render(view);
      break;
    case 'projects':
      result = projects.renderList(view);
      break;
    case 'project':
      result = projects.renderProject(view, args[0]);
      break;
    case 'stats':
      result = stats.render(view, args[0]);
      break;
    case 'graph':
      result = graph.render(view, args[0]);
      break;
    case 'help':
      result = help.render(view, args[0]);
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

// The editor manages its own state and must not be rebuilt on every save
function rerender() {
  if (currentRoute && (currentRoute.name === 'new' || currentRoute.name === 'card')) return;
  if (document.querySelector('dialog[open]')) return;
  // While the user is typing in a text box (e.g. project notes), don't swap the page out from under them
  if (document.activeElement?.closest('[data-no-rerender]')) return;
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
  initDisk(rerender);
  render();
  document.documentElement.classList.add('ready');
}

start();
