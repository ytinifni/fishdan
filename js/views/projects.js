// Writing projects: gather fiches from different books into one plan (paper, thesis, book),
// order them under headings and export a Word draft with citations and a bibliography
import * as store from '../store.js';
import { esc, toFa, uid, norm, debounce, faDate, fileDate } from '../util.js';
import { icon, topbar, empty, toast, confirmBox, promptBox, sheet, ficheRow } from '../ui.js';
import { inText, bibliography } from '../cite.js';
import { buildDocx } from '../docx.js';

// The project whose move/remove tools are showing; tools stay hidden otherwise so
// fiche text gets the full width on small screens
let arrangingId = null;

// ---------- Project list ----------

export function renderList(view) {
  arrangingId = null;
  const list = store.projects();
  view.innerHTML = `
    ${topbar({ title: 'نوشته‌ها', sub: 'فیش‌ها را برای نوشتن مقاله یا کتاب کنار هم بچینید' })}
    <main class="page narrow">
      ${
        list.length
          ? `<div class="project-list">${list
              .map((p) => {
                const n = p.sections.reduce((a, s) => a + s.items.filter((i) => i.cardId && store.card(i.cardId)).length, 0);
                return `
              <a class="project-tile" href="#/project/${p.id}">
                ${icon('pen')}
                <span><b>${esc(p.title)}</b><small>${toFa(p.sections.length)} بخش، ${toFa(n)} فیش، ${faDate(p.updatedAt)}</small></span>
                ${icon('chevron')}
              </a>`;
              })
              .join('')}</div>`
          : empty({
              art: 'cards',
              title: 'هنوز نوشته‌ای ندارید',
              text: 'می‌خواهید مقاله، یادداشت یا پایان‌نامه بنویسید؟ یک «نوشته» بسازید، سرفصل‌هایش را بچینید و فیش‌های مرتبط را از همه‌ی کتاب‌ها زیر هر سرفصل بیاورید. آخر کار یک پیش‌نویس Word با ارجاع و فهرست منابع می‌گیرید.',
            })
      }
    </main>
    <button class="fab" data-new>${icon('plus')}<span>نوشته‌ی تازه</span></button>`;
  view.querySelector('[data-new]').onclick = () => newProject();
}

export async function newProject({ withCard = null } = {}) {
  const title = await promptBox({ title: 'نوشته‌ی تازه', label: 'عنوان (مثلاً «مقاله‌ی معنای زندگی»)', value: '', ok: 'ساختن' });
  if (!title) return null;
  const p = await store.saveProject({
    title,
    sections: [{ id: uid(), title: 'بخش اول', items: withCard ? [{ id: uid(), cardId: withCard }] : [] }],
  });
  if (!withCard) location.hash = `#/project/${p.id}`;
  return p;
}

// ---------- A single project ----------

const cardsIn = (p) => p.sections.flatMap((s) => s.items.filter((i) => i.cardId).map((i) => i.cardId));

export function renderProject(view, id) {
  const p = store.project(id);
  if (!p) {
    location.replace('#/projects');
    return;
  }
  const arranging = arrangingId === id;
  const ids = cardsIn(p).filter((cid) => store.card(cid));
  const books = new Set(ids.map((cid) => store.card(cid).bookId));

  const save = (mutate) => {
    const next = structuredClone(store.project(id));
    mutate(next);
    return store.saveProject(next);
  };
  const move = (arr, i, d) => {
    const j = i + d;
    if (j < 0 || j >= arr.length) return;
    [arr[i], arr[j]] = [arr[j], arr[i]];
  };

  view.innerHTML = `
    ${topbar({
      title: p.title,
      sub: `${toFa(p.sections.length)} بخش، ${toFa(ids.length)} فیش، ${toFa(books.size)} منبع`,
      back: '#/projects',
      actions: `
        <button class="icon-btn" data-export aria-label="پیش‌نویس Word یا چاپ" title="پیش‌نویس Word یا چاپ">${icon('printer')}</button>
        <button class="icon-btn" data-rename aria-label="تغییر عنوان" title="تغییر عنوان">${icon('edit')}</button>
        <button class="icon-btn" data-delete aria-label="حذف نوشته" title="حذف نوشته">${icon('trash')}</button>`,
    })}
    <main class="page narrow project${arranging ? ' arranging' : ''}">
      ${
        ids.length || p.sections.length > 1
          ? `<div class="project-bar">
              <p class="hint">${arranging ? 'با پیکان‌ها جابه‌جا کنید؛ با × از نوشته بردارید.' : ''}</p>
              <button class="btn small ${arranging ? 'primary' : 'ghost'}" data-arrange aria-pressed="${arranging}">${arranging ? `${icon('check')}تمام` : `${icon('arrange')}چیدمان`}</button>
            </div>`
          : ''
      }
      ${p.sections
        .map(
          (s, si) => `
        <section class="psection" data-s="${si}">
          <header class="psection-head">
            <span class="psection-num">${toFa(si + 1)}</span>
            <h2>${esc(s.title) || '<i>بی‌عنوان</i>'}</h2>
            <div class="psection-tools">
              <button class="icon-btn small" data-sop="up" aria-label="بخش بالاتر" title="بالاتر" ${si === 0 ? 'disabled' : ''}>${icon('up')}</button>
              <button class="icon-btn small" data-sop="down" aria-label="بخش پایین‌تر" title="پایین‌تر" ${si === p.sections.length - 1 ? 'disabled' : ''}>${icon('down')}</button>
              <button class="icon-btn small" data-sop="rename" aria-label="تغییر عنوان بخش" title="تغییر عنوان">${icon('edit')}</button>
              <button class="icon-btn small" data-sop="del" aria-label="حذف بخش" title="حذف بخش">${icon('trash')}</button>
            </div>
          </header>
          <div class="pitems">
            ${
              s.items.length
                ? s.items
                    .map((it, ii) => {
                      const tools = `
                    <div class="pitem-tools">
                      <button class="icon-btn small" data-iop="up" data-i="${ii}" aria-label="بالاتر" ${ii === 0 && si === 0 ? 'disabled' : ''}>${icon('up')}</button>
                      <button class="icon-btn small" data-iop="down" data-i="${ii}" aria-label="پایین‌تر" ${ii === s.items.length - 1 && si === p.sections.length - 1 ? 'disabled' : ''}>${icon('down')}</button>
                      <button class="icon-btn small" data-iop="del" data-i="${ii}" aria-label="برداشتن از نوشته">${icon('close')}</button>
                    </div>`;
                      if (it.note !== undefined) {
                        return `<div class="pitem pnote">${icon('pen')}<textarea data-note="${ii}" data-no-rerender rows="2" placeholder="یادداشت خودتان: پیوند میان فیش‌ها، جمله‌ی آغاز بخش…">${esc(it.note)}</textarea>${tools}</div>`;
                      }
                      const c = store.card(it.cardId);
                      if (!c) return `<div class="pitem missing"><span>این فیش حذف شده است</span>${tools}</div>`;
                      return `<div class="pitem">${ficheRow(c, `<small class="pcite">${esc(inText(store.book(c.bookId), c.page))}</small>`)}${tools}</div>`;
                    })
                    .join('')
                : '<p class="hint pempty">هنوز چیزی در این بخش نیست.</p>'
            }
          </div>
          <div class="psection-add">
            <button class="btn small" data-add-cards>${icon('plus')}فیش</button>
            <button class="btn small ghost" data-add-note>${icon('pen')}یادداشت</button>
          </div>
        </section>`,
        )
        .join('')}
      <button class="btn add-section" data-add-section>${icon('plus')}بخش تازه</button>
      ${books.size ? `<p class="hint">ارجاع‌ها از اطلاعات کتاب ساخته می‌شوند؛ برای ارجاع درست، سال و محل نشر و ناشر هر کتاب را کامل کنید.</p>` : ''}
    </main>`;

  const arrangeBtn = view.querySelector('[data-arrange]');
  if (arrangeBtn)
    arrangeBtn.onclick = () => {
      arrangingId = arranging ? null : id;
      renderProject(view, id);
    };
  view.querySelector('[data-rename]').onclick = async () => {
    const t = await promptBox({ title: 'عنوان نوشته', value: p.title });
    if (t) save((n) => (n.title = t));
  };
  view.querySelector('[data-delete]').onclick = async () => {
    const ok = await confirmBox({ title: `«${p.title}» حذف شود؟`, text: 'فیش‌ها سر جایشان می‌مانند؛ فقط این نوشته و چیدمانش پاک می‌شود.', ok: 'حذف نوشته', danger: true });
    if (!ok) return;
    await store.deleteProject(id);
    location.hash = '#/projects';
    toast('نوشته حذف شد');
  };
  view.querySelector('[data-export]').onclick = () => exportSheet(store.project(id));
  view.querySelector('[data-add-section]').onclick = async () => {
    const t = await promptBox({ title: 'بخش تازه', label: 'عنوان بخش', value: `بخش ${toFa(p.sections.length + 1)}`, ok: 'افزودن' });
    if (t) save((n) => n.sections.push({ id: uid(), title: t, items: [] }));
  };

  view.querySelectorAll('.psection').forEach((el) => {
    const si = Number(el.dataset.s);
    el.querySelectorAll('[data-sop]').forEach((btn) => {
      btn.onclick = async () => {
        const op = btn.dataset.sop;
        if (op === 'rename') {
          const t = await promptBox({ title: 'عنوان بخش', value: p.sections[si].title });
          if (t) save((n) => (n.sections[si].title = t));
        } else if (op === 'del') {
          const sec = p.sections[si];
          if (sec.items.length && !(await confirmBox({ title: `بخش «${sec.title}» حذف شود؟`, text: 'فیش‌ها فقط از این نوشته برداشته می‌شوند.', ok: 'حذف بخش', danger: true }))) return;
          save((n) => n.sections.splice(si, 1));
        } else save((n) => move(n.sections, si, op === 'up' ? -1 : 1));
      };
    });
    el.querySelectorAll('[data-iop]').forEach((btn) => {
      btn.onclick = () => {
        const ii = Number(btn.dataset.i);
        const op = btn.dataset.iop;
        save((n) => {
          const items = n.sections[si].items;
          if (op === 'del') items.splice(ii, 1);
          // At a section boundary, the item moves into the previous/next section
          else if (op === 'up' && ii === 0 && si > 0) n.sections[si - 1].items.push(items.shift());
          else if (op === 'down' && ii === items.length - 1 && si < n.sections.length - 1) n.sections[si + 1].items.unshift(items.pop());
          else move(items, ii, op === 'up' ? -1 : 1);
        });
      };
    });
    el.querySelectorAll('[data-note]').forEach((ta) => {
      const ii = Number(ta.dataset.note);
      const grow = () => {
        ta.style.height = 'auto';
        ta.style.height = `${ta.scrollHeight + 2}px`;
      };
      requestAnimationFrame(grow);
      // Looked up by id, not position: the order may have changed in the meantime
      const itemId = p.sections[si].items[ii].id;
      let pending = false;
      const write = () => {
        if (!pending) return;
        pending = false;
        save((n) => {
          const it = n.sections.flatMap((x) => x.items).find((x) => x.id === itemId);
          if (it) it.note = ta.value;
        });
      };
      const persist = debounce(write, 500);
      ta.addEventListener('input', () => {
        pending = true;
        grow();
        persist();
      });
      // Shortly after blur, so a click on a button isn't lost to the re-render
      ta.addEventListener('blur', () => setTimeout(write, 250));
    });
    el.querySelector('[data-add-note]').onclick = async () => {
      await save((n) => n.sections[si].items.push({ id: uid(), note: '' }));
      view.querySelector(`.psection[data-s="${si}"] .pitem:last-child textarea`)?.focus();
    };
    el.querySelector('[data-add-cards]').onclick = () =>
      pickCards(new Set(cardsIn(store.project(id))), (chosen) => {
        save((n) => n.sections[si].items.push(...chosen.map((cid) => ({ id: uid(), cardId: cid }))));
        toast(`${toFa(chosen.length)} فیش به «${p.sections[si].title}» اضافه شد`);
      });
  });
}

// ---------- Multi-select fiche picker ----------

function pickCards(already, onDone) {
  let topic = '';
  const chosen = new Set();
  sheet(
    `<div class="picker">
      <h2>کدام فیش‌ها؟</h2>
      <label class="searchbox">${icon('search')}<input type="search" placeholder="جستجو در فیش‌ها…" aria-label="جستجو"></label>
      <div class="chips picker-topics"></div>
      <div class="picker-list"></div>
      <div class="row-end">
        <button type="button" class="btn ghost" data-all>انتخاب همه</button>
        <button type="button" class="btn ghost" data-close>انصراف</button>
        <button type="button" class="btn primary" data-ok disabled>${icon('plus')}افزودن</button>
      </div>
    </div>`,
    (d) => {
      const input = d.querySelector('input');
      const listEl = d.querySelector('.picker-list');
      const ok = d.querySelector('[data-ok]');
      let items = [];
      const topics = store.topicTree().slice(0, 12);
      d.querySelector('.picker-topics').innerHTML = topics
        .map((t) => `<button type="button" class="chip" data-topic="${esc(t.name)}">${esc(t.name)}<small>${toFa(t.count)}</small></button>`)
        .join('');
      const sync = () => {
        ok.disabled = !chosen.size;
        ok.innerHTML = `${icon('plus')}افزودن${chosen.size ? ` ${toFa(chosen.size)} فیش` : ''}`;
      };
      const paint = () => {
        const q = input.value.trim();
        items = (q ? store.search(q, 'cards').cards : store.cards().sort((a, b) => b.updatedAt - a.updatedAt))
          .filter((c) => !already.has(c.id) && (!topic || norm(c.topic) === norm(topic)))
          .slice(0, 80);
        listEl.innerHTML = items.length
          ? items
              .map((c) => `<label class="pick multi"><input type="checkbox" value="${c.id}" ${chosen.has(c.id) ? 'checked' : ''}>${ficheRow(c)}</label>`)
              .join('')
          : '<p class="hint">فیشی پیدا نشد.</p>';
        listEl.querySelectorAll('.pick a').forEach((a) => a.removeAttribute('href'));
        listEl.querySelectorAll('input').forEach((cb) => {
          cb.onchange = () => {
            if (cb.checked) chosen.add(cb.value);
            else chosen.delete(cb.value);
            sync();
          };
        });
      };
      d.querySelectorAll('[data-topic]').forEach((chip) => {
        chip.onclick = () => {
          topic = topic === chip.dataset.topic ? '' : chip.dataset.topic;
          d.querySelectorAll('[data-topic]').forEach((x) => x.classList.toggle('on', x.dataset.topic === topic));
          paint();
        };
      });
      d.querySelector('[data-all]').onclick = () => {
        items.forEach((c) => chosen.add(c.id));
        paint();
        sync();
      };
      input.addEventListener('input', debounce(paint, 150));
      d.querySelector('[data-close]').onclick = () => d.close();
      ok.onclick = () => {
        d.close();
        // In the order they appear in the list
        onDone([...chosen]);
      };
      paint();
    },
  );
}

// ---------- Add a fiche to a project (from the editor) ----------

export function addToProject(cardId) {
  const list = store.projects();
  sheet(
    `<div class="picker">
      <h2>افزودن به کدام نوشته؟</h2>
      <div class="picker-list">
        ${list
          .map(
            (p) => `
          <div class="pick-project">
            <b>${esc(p.title)}</b>
            ${p.sections
              .map((s, si) => {
                const has = s.items.some((i) => i.cardId === cardId);
                return `<button type="button" class="btn small ${has ? '' : 'ghost'}" data-p="${p.id}" data-s="${si}" ${has ? 'disabled' : ''}>${has ? icon('check') : icon('plus')}${esc(s.title)}</button>`;
              })
              .join('')}
          </div>`,
          )
          .join('')}
      </div>
      <div class="row-end">
        <button type="button" class="btn ghost" data-close>بستن</button>
        <button type="button" class="btn" data-new>${icon('plus')}نوشته‌ی تازه</button>
      </div>
    </div>`,
    (d) => {
      d.querySelector('[data-close]').onclick = () => d.close();
      d.querySelector('[data-new]').onclick = async () => {
        d.close();
        const p = await newProject({ withCard: cardId });
        if (p) toast(`به «${p.title}» اضافه شد`);
      };
      d.querySelectorAll('[data-p]').forEach((btn) => {
        btn.onclick = async () => {
          const p = structuredClone(store.project(btn.dataset.p));
          const sec = p.sections[Number(btn.dataset.s)];
          sec.items.push({ id: uid(), cardId });
          await store.saveProject(p);
          d.close();
          toast(`به «${p.title}» ‹ ${sec.title} اضافه شد`);
        };
      });
    },
  );
}

export const projectsOf = (cardId) => store.projects().filter((p) => cardsIn(p).includes(cardId));

// ---------- Export ----------

function exportSheet(p) {
  sheet(
    `<form method="dialog" class="export-form">
      <h2>پیش‌نویس «${esc(p.title)}»</h2>
      <div class="option-list">
        <label class="option"><input type="radio" name="format" value="word" checked><span>${icon('file')}<b>فایل Word</b><small>برای ادامه‌ی نوشتن در Word یا Google Docs.</small></span></label>
        <label class="option"><input type="radio" name="format" value="print"><span>${icon('printer')}<b>چاپ یا PDF</b><small>برای خواندن و یادداشت گذاشتن روی کاغذ.</small></span></label>
      </div>
      <label class="check"><input type="checkbox" name="cite" checked> ارجاع درون‌متنی بعد از هر فیش، مثل (فرانکل، ۱۴۰۲: ۴۲)</label>
      <label class="check"><input type="checkbox" name="bib" checked> فهرست منابع در پایان</label>
      <label class="check"><input type="checkbox" name="labels"> نوع فیش (نقل‌قول، خلاصه، …) هم بیاید</label>
      <div class="row-end">
        <button type="button" class="btn ghost" data-cancel>انصراف</button>
        <button class="btn primary">${icon('download')}ساختن</button>
      </div>
    </form>`,
    (d) => {
      const form = d.querySelector('form');
      d.querySelector('[data-cancel]').onclick = () => d.close();
      form.onsubmit = (e) => {
        e.preventDefault();
        const opts = { cite: form.cite.checked, bib: form.bib.checked, labels: form.labels.checked };
        const format = form.format.value;
        d.close();
        try {
          if (format === 'word') exportWord(p, opts);
          else printProject(p, opts);
        } catch (err) {
          console.error(err);
          toast('ساختن خروجی ناموفق بود');
        }
      };
    },
  );
}

// Project content as format-independent blocks
function outline(p, { cite, labels }) {
  const used = new Map();
  const sections = p.sections.map((s) => ({
    title: s.title,
    items: s.items
      .map((it) => {
        if (it.note !== undefined) return it.note.trim() ? { note: it.note.trim() } : null;
        const c = store.card(it.cardId);
        if (!c) return null;
        const b = store.book(c.bookId);
        used.set(b.id, b);
        const text = c.type === 'quote' ? `«${c.text.trim()}»` : c.text.trim();
        return {
          label: labels ? store.CARD_TYPES[c.type].label : '',
          text,
          cite: cite ? inText(b, c.page) : '',
          tables: c.tables,
          type: c.type,
        };
      })
      .filter(Boolean),
  }));
  return { sections, books: [...used.values()] };
}

function exportWord(p, opts) {
  const { sections, books } = outline(p, opts);
  const blocks = [
    { type: 'title', text: p.title },
    { type: 'meta', text: `پیش‌نویس، فیش‌دان، ${faDate(Date.now())}` },
  ];
  for (const s of sections) {
    blocks.push({ type: 'h1', text: s.title });
    for (const it of s.items) {
      if (it.note) {
        blocks.push({ type: 'p', text: it.note });
        continue;
      }
      if (it.label) blocks.push({ type: 'label', text: it.label, color: '#766a58' });
      const runs = [{ text: it.text }];
      if (it.cite) runs.push({ text: ` ${it.cite}`, color: '#766a58', size: 21 });
      if (it.text) blocks.push({ type: 'rich', runs });
      for (const tb of it.tables) blocks.push({ type: 'table', rows: tb.rows });
      if (!it.text && it.cite) blocks.push({ type: 'p', text: it.cite, color: '#766a58', size: 21 });
    }
  }
  if (opts.bib && books.length) {
    blocks.push({ type: 'h1', text: 'منابع' });
    for (const ref of bibliography(books)) blocks.push({ type: 'p', text: ref, size: 22 });
  }
  const blob = buildDocx(blocks);
  const name = `fishdan-${fileDate()}.docx`;
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 20000);
  toast(`فایل «${name}» ذخیره شد`);
}

async function printProject(p, opts) {
  const { sections, books } = outline(p, opts);
  const root = document.getElementById('print-root');
  root.dataset.format = 'list';
  root.innerHTML = `
    <div class="print-list print-project">
      <header class="p-header"><h1>${esc(p.title)}</h1><p>پیش‌نویس، فیش‌دان، ${faDate(Date.now())}</p></header>
      ${sections
        .map(
          (s) => `
        <section>
          <h2>${esc(s.title)}</h2>
          ${s.items
            .map((it) =>
              it.note
                ? `<p class="p-note">${esc(it.note)}</p>`
                : `${it.label ? `<div class="p-type">${esc(it.label)}</div>` : ''}<p class="p-text">${esc(it.text)}${it.cite ? ` <span class="p-cite">${esc(it.cite)}</span>` : ''}</p>`,
            )
            .join('')}
        </section>`,
        )
        .join('')}
      ${opts.bib && books.length ? `<section><h2>منابع</h2>${bibliography(books).map((r) => `<p class="p-ref">${esc(r)}</p>`).join('')}</section>` : ''}
    </div>`;
  await document.fonts.ready;
  window.print();
}
