// Topics: the main topic → subtopic tree, and every fiche of a topic across all books

import * as store from '../store.js';
import { esc, toFa, norm } from '../util.js';
import { icon, topbar, fichesGrid, empty, hydrateImages, promptBox, toast } from '../ui.js';
import { openExport } from '../export.js';

const href = (topic, sub) => `#/topic/${encodeURIComponent(topic)}${sub ? `/${encodeURIComponent(sub)}` : ''}`;

export function render(view, topic, sub) {
  if (topic) return renderTopic(view, topic, sub);

  const tree = store.topicTree();
  const untopiced = store.cards().filter((c) => !c.topic).length;

  view.innerHTML = `
    ${topbar({ title: 'موضوع‌ها', sub: tree.length ? `${toFa(tree.length)} موضوع اصلی` : '', actions: `<a class="icon-btn" href="#/graph" aria-label="نقشه‌ی پیوندها" title="نقشه‌ی پیوند فیش‌ها">${icon('graph')}</a>` })}
    <main class="page">
      ${
        tree.length
          ? `<p class="hint">روی هر موضوع بزنید تا همه‌ی فیش‌های آن را از همه‌ی کتاب‌ها کنار هم ببینید.</p>
             <div class="topic-tree">
               ${tree
                 .map(
                   (t) => `
                 <section class="topic-node">
                   <a class="topic-main" href="${href(t.name)}">
                     <b>${esc(t.name)}</b><small>${toFa(t.count)} فیش</small>${icon('chevron')}
                   </a>
                   ${
                     t.subs.length
                       ? `<div class="topic-subs">${t.subs
                           .map((s) => `<a class="tag" href="${href(t.name, s.name)}">${esc(s.name)} <small>${toFa(s.count)}</small></a>`)
                           .join('')}</div>`
                       : ''
                   }
                 </section>`,
                 )
                 .join('')}
             </div>
             ${untopiced ? `<p class="hint">${toFa(untopiced)} فیش هنوز موضوع ندارد.</p>` : ''}`
          : empty({
              art: 'tags',
              title: 'هنوز موضوعی ندارید',
              text: 'هنگام نوشتن فیش، «موضوع اصلی» (مثلاً «تاریخ ایران») و در صورت نیاز «موضوع فرعی» (مثلاً «دوره‌ی قاجار») را بنویسید. اینجا همه‌ی فیش‌های هر موضوع، از همه‌ی کتاب‌ها، کنار هم جمع می‌شوند.',
            })
      }
    </main>`;
}

function renderTopic(view, topic, sub) {
  const tk = norm(topic);
  const inTopic = store.cards().filter((c) => norm(c.topic) === tk);
  const node = store.topicTree().find((t) => norm(t.name) === tk);
  const list = (sub ? inTopic.filter((c) => norm(c.subtopic) === norm(sub)) : inTopic).sort((a, b) => b.createdAt - a.createdAt);

  if (!node && !list.length) {
    view.innerHTML = `${topbar({ title: topic, back: '#/topics' })}<main class="page">${empty({ art: 'tags', title: 'فیشی با این موضوع نمانده است' })}</main>`;
    return;
  }

  const groups = new Map();
  for (const c of list) {
    if (!groups.has(c.bookId)) groups.set(c.bookId, []);
    groups.get(c.bookId).push(c);
  }
  const title = sub ? `${topic} ‹ ${sub}` : topic;

  view.innerHTML = `
    ${topbar({
      title,
      sub: `${toFa(list.length)} فیش از ${toFa(groups.size)} کتاب`,
      back: sub ? href(topic) : '#/topics',
      actions: `
        <button class="icon-btn" data-export aria-label="چاپ و خروجی" title="چاپ، PDF و Word">${icon('printer')}</button>
        <button class="icon-btn" data-rename aria-label="تغییر نام موضوع" title="تغییر نام موضوع">${icon('edit')}</button>`,
    })}
    <main class="page">
      ${
        node?.subs.length
          ? `<div class="chips">
              <a class="chip ${!sub ? 'on' : ''}" href="${href(topic)}">همه<small>${toFa(node.count)}</small></a>
              ${node.subs.map((s) => `<a class="chip ${sub && norm(sub) === norm(s.name) ? 'on' : ''}" href="${href(topic, s.name)}">${esc(s.name)}<small>${toFa(s.count)}</small></a>`).join('')}
            </div>`
          : ''
      }
      ${[...groups.entries()]
        .map(([bookId, cs]) => {
          const b = store.book(bookId);
          return `<h3 class="section-title"><a href="#/book/${bookId}">${esc(b.title)}</a><small>${toFa(cs.length)}</small></h3>${fichesGrid(cs)}`;
        })
        .join('')}
    </main>`;

  hydrateImages(view);
  view.querySelector('[data-export]').onclick = () => openExport({ title: `موضوع: ${title}`, cards: list });
  view.querySelector('[data-rename]').onclick = async () => {
    const current = sub || topic;
    const name = await promptBox({
      title: sub ? 'تغییر نام موضوع فرعی' : 'تغییر نام موضوع',
      label: 'نام تازه — در همه‌ی فیش‌ها عوض می‌شود',
      value: current,
    });
    if (!name || name === current) return;
    const n = sub ? await store.renameTopic(sub, name, topic) : await store.renameTopic(topic, name);
    location.replace(sub ? href(topic, name) : href(name));
    toast(`نام موضوع در ${toFa(n)} فیش عوض شد`);
  };
}
