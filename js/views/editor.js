// نوشتن و ویرایش فیش — ذخیره‌ی خودکار، بدون دکمه‌ی «ذخیره»

import * as store from '../store.js';
import { esc, toEn, toFa, norm, debounce, faDate, uid, resizeToBlob, imageErrorMessage } from '../util.js';
import { icon, topbar, toast, chipInput, suggestList, hydrateImages, lightbox, ficheRow, sheet } from '../ui.js';
import { openExport } from '../export.js';
import { openShareCard } from '../sharecard.js';
import { openOcr } from '../ocr.js';
import { suggestKeywords } from '../keywords.js';

const CARRY_KEY = 'fishdan-carry'; // «فیش بعدی» موضوع را به فیش تازه منتقل می‌کند

export function render(view, { cardId, bookId }) {
  const existing = cardId ? store.card(cardId) : null;
  if (cardId && !existing) {
    location.replace('#/');
    return;
  }
  const b = store.book(existing ? existing.bookId : bookId);
  if (!b) {
    location.replace('#/');
    return;
  }

  // برای فیش تازه: نوع، صفحه و فصل فیش قبلی همین کتاب را پیشنهاد می‌دهیم
  const last = store.meta(`last:${b.id}`) || {};
  const carry = JSON.parse(sessionStorage.getItem(CARRY_KEY) || 'null');
  sessionStorage.removeItem(CARRY_KEY);
  const draft = existing
    ? structuredClone(existing)
    : {
        id: uid(),
        bookId: b.id,
        type: last.type || 'quote',
        page: last.page || '',
        chapter: last.chapter || '',
        topic: carry?.bookId === b.id ? carry.topic : '',
        subtopic: carry?.bookId === b.id ? carry.subtopic : '',
        text: '',
        keywords: [],
        images: [],
        tables: [],
        links: [],
      };
  let saved = !!existing;

  view.innerHTML = `
    ${topbar({
      title: existing ? 'فیش' : 'فیش تازه',
      sub: esc(b.title),
      back: `#/book/${b.id}`,
      actions: `<span class="save-state" aria-live="polite"></span>
        <button class="icon-btn" data-sharecard aria-label="کارت برای استوری و پست" title="کارت برای استوری و پست">${icon('sparkle')}</button>
        <button class="icon-btn" data-print aria-label="چاپ یا PDF این فیش" title="چاپ، PDF یا Word این فیش">${icon('printer')}</button>`,
    })}
    <main class="page editor">
      <div class="type-picker" role="radiogroup" aria-label="نوع فیش">
        ${Object.entries(store.CARD_TYPES)
          .map(
            ([k, t]) => `
          <label class="t-${k}">
            <input type="radio" name="type" value="${k}" ${draft.type === k ? 'checked' : ''}>
            <span>${icon(t.icon)}${t.label}</span>
          </label>`,
          )
          .join('')}
      </div>

      <div class="paper t-${draft.type}">
        <textarea class="paper-text" rows="5" placeholder="${store.CARD_TYPES[draft.type].hint}" aria-label="متن فیش">${esc(draft.text)}</textarea>
        <div class="attach-images"></div>
        <div class="attach-tables"></div>
        <div class="attach-bar">
          <label class="btn small ghost">${icon('scan')}متن از عکس<input type="file" accept="image/*" hidden data-ocr-file></label>
          <label class="btn small ghost">${icon('camera')}تصویر<input type="file" accept="image/*" multiple hidden data-add-image></label>
          <button type="button" class="btn small ghost" data-add-table>${icon('table')}جدول</button>
          <button type="button" class="btn small ghost" data-add-link>${icon('link')}پیوند به فیش</button>
        </div>
      </div>

      <div class="field-row meta-row">
        <label class="field page-field">
          <span>صفحه</span>
          <input name="page" inputmode="numeric" autocomplete="off" value="${esc(toFa(draft.page))}" placeholder="مثلاً ۴۲">
        </label>
        <label class="field">
          <span>فصل یا بخش</span>
          <input name="chapter" autocomplete="off" value="${esc(draft.chapter || '')}" placeholder="اختیاری">
        </label>
      </div>

      <div class="field-row">
        <div class="field">
          <label for="f-topic">موضوع اصلی</label>
          <input id="f-topic" name="topic" autocomplete="off" value="${esc(draft.topic)}" placeholder="مثلاً روان‌شناسی">
        </div>
        <div class="field">
          <label for="f-sub">موضوع فرعی</label>
          <input id="f-sub" name="subtopic" autocomplete="off" value="${esc(draft.subtopic)}" placeholder="مثلاً معنای زندگی">
        </div>
      </div>

      <div class="field">
        <span class="field-label">واژه‌های کلیدی</span>
        <div data-keywords></div>
        <div class="kw-auto" hidden>
          <span>${icon('sparkle')}پیشنهاد از متن:</span>
          <span class="kw-auto-list"></span>
        </div>
      </div>

      <section class="related" hidden>
        <h3 class="field-label">${icon('link')}فیش‌های مرتبط</h3>
        <div class="related-list"></div>
      </section>

      ${existing ? `<p class="editor-date">نوشته‌شده در ${faDate(existing.createdAt)}</p>` : ''}

      <div class="editor-actions">
        ${existing ? `<button type="button" class="btn ghost danger" data-delete>${icon('trash')}حذف</button>` : '<span></span>'}
        <div class="row-end">
          <button type="button" class="btn ghost" data-next title="Ctrl+Enter">${icon('plus')}فیش بعدی</button>
          <button type="button" class="btn primary" data-done>${icon('check')}تمام</button>
        </div>
      </div>
    </main>`;

  const $ = (s) => view.querySelector(s);
  const textarea = $('.paper-text');
  const paper = $('.paper');
  const stateEl = $('.save-state');
  let dirty = false;

  // ---------- ذخیره ----------

  const hasContent = () =>
    draft.text.trim() || draft.images.length || draft.tables.some((t) => t.rows.flat().some((x) => x.trim()));

  const persist = async () => {
    if (!dirty) return;
    dirty = false;
    if (!saved && !hasContent()) return; // فیش خالی ساخته نمی‌شود
    await store.saveCard(draft);
    if (!saved) {
      saved = true;
      history.replaceState(null, '', `#/card/${draft.id}`);
    }
    await store.setMeta(`last:${b.id}`, { type: draft.type, page: draft.page, chapter: draft.chapter }, false);
    stateEl.innerHTML = `${icon('check')}ذخیره شد`;
    stateEl.classList.add('show');
  };
  const save = debounce(persist, 600);
  const changed = () => {
    dirty = true;
    stateEl.classList.remove('show');
    save();
  };

  // ---------- متن ----------

  const grow = () => {
    textarea.style.height = 'auto';
    textarea.style.height = `${Math.max(textarea.scrollHeight, 136)}px`;
  };
  textarea.addEventListener('input', () => {
    draft.text = textarea.value;
    grow();
    changed();
  });
  requestAnimationFrame(grow);
  if (!existing) textarea.focus();

  view.querySelectorAll('input[name=type]').forEach((el) => {
    el.onchange = () => {
      draft.type = el.value;
      paper.className = `paper t-${draft.type}`;
      textarea.placeholder = store.CARD_TYPES[draft.type].hint;
      changed();
    };
  });

  // ---------- صفحه، فصل، موضوع ----------

  $('input[name=page]').addEventListener('input', (e) => {
    draft.page = toEn(e.target.value).replace(/[^\d\-–]/g, '');
    changed();
  });
  $('input[name=page]').addEventListener('blur', (e) => (e.target.value = toFa(draft.page)));
  for (const name of ['chapter', 'topic', 'subtopic']) {
    $(`input[name=${name}]`).addEventListener('input', (e) => {
      draft[name] = e.target.value.trim() ? e.target.value : '';
      changed();
    });
  }
  suggestList($('input[name=topic]'), store.topicNames);
  suggestList($('input[name=subtopic]'), () => store.subtopicNames(draft.topic));

  const keywords = chipInput($('[data-keywords]'), {
    values: draft.keywords,
    placeholder: 'واژه بنویسید و Enter بزنید',
    label: 'واژه‌های کلیدی',
    suggest: () => store.allKeywords().map((k) => k.name),
    onChange: (v) => {
      draft.keywords = v;
      changed();
      autoKeywords?.();
    },
  });

  // ---------- پیشنهاد واژه‌ی کلیدی از متن ----------

  const paintAutoKeywords = () => {
    // با تأخیر اجرا می‌شود؛ شاید کاربر تا آن موقع از ویرایشگر رفته باشد
    const row = $('.kw-auto');
    if (!row?.isConnected) return;
    const list = suggestKeywords(draft.text, { exclude: draft.keywords, selfId: draft.id });
    row.hidden = !list.length;
    $('.kw-auto-list').innerHTML = list.map((w) => `<button type="button" class="tag auto">${esc(w)}</button>`).join('');
    $('.kw-auto-list')
      .querySelectorAll('button')
      .forEach((btn, i) => {
        btn.onclick = () => {
          keywords.add(list[i]);
          paintAutoKeywords();
        };
      });
  };
  const autoKeywords = debounce(paintAutoKeywords, 500);
  textarea.addEventListener('input', autoKeywords);
  paintAutoKeywords();

  // ---------- تصویرها ----------

  const paintImages = () => {
    const box = $('.attach-images');
    box.innerHTML = draft.images
      .map(
        (img, i) => `
        <div class="thumb">
          <img data-img="${img.id}" alt="" data-open="${img.id}">
          <button type="button" class="thumb-x" data-i="${i}" aria-label="حذف تصویر">${icon('close')}</button>
          <button type="button" class="thumb-ocr" data-ocr="${img.id}" aria-label="خواندن متن این تصویر" title="خواندن متن این تصویر">${icon('scan')}</button>
        </div>`,
      )
      .join('');
    hydrateImages(box);
    box.querySelectorAll('[data-open]').forEach((el) => (el.onclick = () => lightbox(el.dataset.open)));
    box.querySelectorAll('[data-ocr]').forEach((btn) => {
      btn.onclick = async () => {
        const blob = await store.getImage(btn.dataset.ocr);
        if (blob) openOcr(blob, { onDone: (text) => (insertText(text), save.flush()) });
      };
    });
    box.querySelectorAll('.thumb-x').forEach((btn) => {
      btn.onclick = () => {
        draft.images.splice(Number(btn.dataset.i), 1);
        paintImages();
        changed();
      };
    });
  };
  // متن خوانده‌شده به انتهای متن فیش اضافه می‌شود
  const insertText = (text) => {
    draft.text = draft.text.trim() ? `${draft.text.trimEnd()}\n\n${text}` : text;
    textarea.value = draft.text;
    grow();
    changed();
    paintAutoKeywords();
  };
  const attachFile = async (file) => {
    const { blob, width, height } = await resizeToBlob(file);
    const id = await store.putImage(blob);
    draft.images.push({ id, w: width, h: height });
  };
  // ورودی فایل پیش از باز شدن انتخابگر خالی می‌شود (نه بعد از انتخاب) تا فایل انتخاب‌شده
  // تا وقتی خوانده می‌شود معتبر بماند و انتخاب دوباره‌ی همان عکس هم کار کند
  $('[data-ocr-file]').onclick = $('[data-add-image]').onclick = (e) => {
    e.target.value = '';
  };
  $('[data-ocr-file]').onchange = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    openOcr(file, {
      canAttach: true,
      onDone: async (text, { attach }) => {
        insertText(text);
        if (attach) {
          await attachFile(file).catch((err) => toast(imageErrorMessage(err), { ms: 8000 }));
          paintImages();
          changed();
        }
        save.flush();
      },
    });
  };

  $('[data-add-image]').onchange = async (e) => {
    const files = [...e.target.files];
    for (const file of files) {
      try {
        await attachFile(file);
      } catch (err) {
        console.warn(err);
        toast(imageErrorMessage(err), { ms: 8000 });
      }
    }
    paintImages();
    changed();
    save.flush();
  };
  paintImages();

  // ---------- جدول‌ها ----------

  const paintTables = () => {
    const box = $('.attach-tables');
    box.innerHTML = draft.tables
      .map(
        (t, ti) => `
        <div class="table-edit" data-t="${ti}">
          <div class="table-scroll">
            <table class="ftable">
              ${t.rows
                .map(
                  (r, ri) =>
                    `<tr>${r
                      .map(
                        (cell, ci) =>
                          `<${ri === 0 ? 'th' : 'td'} contenteditable="plaintext-only" data-r="${ri}" data-c="${ci}">${esc(cell)}</${ri === 0 ? 'th' : 'td'}>`,
                      )
                      .join('')}</tr>`,
                )
                .join('')}
            </table>
          </div>
          <div class="table-tools">
            <button type="button" class="btn small ghost" data-op="row+">${icon('plus')}سطر</button>
            <button type="button" class="btn small ghost" data-op="row-">${icon('minus')}سطر</button>
            <button type="button" class="btn small ghost" data-op="col+">${icon('plus')}ستون</button>
            <button type="button" class="btn small ghost" data-op="col-">${icon('minus')}ستون</button>
            <button type="button" class="btn small ghost danger" data-op="del">${icon('trash')}حذف جدول</button>
          </div>
        </div>`,
      )
      .join('');
    box.querySelectorAll('.table-edit').forEach((el) => {
      const t = draft.tables[Number(el.dataset.t)];
      el.querySelectorAll('[data-r]').forEach((cell) => {
        cell.addEventListener('input', () => {
          t.rows[Number(cell.dataset.r)][Number(cell.dataset.c)] = cell.textContent;
          changed();
        });
      });
      el.querySelectorAll('[data-op]').forEach((btn) => {
        btn.onclick = () => {
          const cols = t.rows[0].length;
          switch (btn.dataset.op) {
            case 'row+':
              t.rows.push(Array(cols).fill(''));
              break;
            case 'row-':
              if (t.rows.length > 1) t.rows.pop();
              break;
            case 'col+':
              t.rows.forEach((r) => r.push(''));
              break;
            case 'col-':
              if (cols > 1) t.rows.forEach((r) => r.pop());
              break;
            case 'del':
              draft.tables.splice(Number(el.dataset.t), 1);
              break;
          }
          paintTables();
          changed();
        };
      });
    });
  };
  $('[data-add-table]').onclick = () => {
    draft.tables.push({ id: uid(), rows: [['', '', ''], ['', '', ''], ['', '', '']] });
    paintTables();
    changed();
    $('.attach-tables .table-edit:last-child th')?.focus();
  };
  paintTables();

  // ---------- پیوند به فیش‌های دیگر ----------

  const paintRelated = () => {
    const own = draft.links.map(store.card).filter(Boolean);
    const back = store.backlinks(draft.id).filter((c) => !draft.links.includes(c.id));
    $('.related').hidden = !own.length && !back.length;
    $('.related-list').innerHTML =
      own.map((c) => ficheRow(c, `<button type="button" class="icon-btn" data-unlink="${c.id}" aria-label="برداشتن پیوند">${icon('close')}</button>`)).join('') +
      back.map((c) => ficheRow(c, '<small class="backlink">به این فیش ارجاع داده</small>')).join('');
    $('.related-list')
      .querySelectorAll('[data-unlink]')
      .forEach((btn) => {
        btn.onclick = () => {
          draft.links = draft.links.filter((id) => id !== btn.dataset.unlink);
          paintRelated();
          changed();
        };
      });
  };
  $('[data-add-link]').onclick = () => {
    if (!saved && !hasContent()) {
      toast('اول کمی از متن فیش را بنویسید');
      return textarea.focus();
    }
    pickCard(draft, (id) => {
      draft.links.push(id);
      paintRelated();
      changed();
      save.flush();
    });
  };
  paintRelated();

  // ---------- دکمه‌ها ----------

  // پیش از چاپ یا ساختن کارت، آخرین تغییرات ذخیره می‌شود
  const savedCard = async () => {
    if (!hasContent()) {
      toast('اول متن فیش را بنویسید');
      textarea.focus();
      return null;
    }
    keywords.values();
    save.cancel();
    dirty = true;
    await persist();
    return store.card(draft.id);
  };
  $('[data-print]').onclick = async () => {
    const c = await savedCard();
    if (c) openExport({ title: `فیش «${b.title}»${c.page ? ` — ص ${toFa(c.page)}` : ''}`, cards: [c] });
  };
  $('[data-sharecard]').onclick = async () => {
    const c = await savedCard();
    if (c) openShareCard(c);
  };

  const finish = async (to) => {
    keywords.values();
    save.cancel();
    await persist();
    location.hash = to;
  };
  $('[data-done]').onclick = () => finish(`#/book/${b.id}`);
  $('[data-next]').onclick = async () => {
    if (!hasContent()) return textarea.focus();
    sessionStorage.setItem(CARRY_KEY, JSON.stringify({ bookId: b.id, topic: draft.topic, subtopic: draft.subtopic }));
    await finish(`#/new/${b.id}`);
    toast('فیش ذخیره شد — فیش بعدی را بنویسید');
  };
  $('[data-delete]')?.addEventListener('click', async () => {
    save.cancel();
    dirty = false;
    const prev = await store.deleteCard(draft.id);
    location.hash = `#/book/${b.id}`;
    toast('فیش حذف شد', { action: 'بازگرداندن', onAction: () => store.restoreCard(prev) });
  });

  const onKey = (e) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      $('[data-next]').click();
    } else if (e.key === 'Escape' && !document.querySelector('dialog[open]')) {
      $('[data-done]').click();
    }
  };
  const onHide = () => document.visibilityState === 'hidden' && persist();
  document.addEventListener('keydown', onKey);
  document.addEventListener('visibilitychange', onHide);

  // پاک‌سازی هنگام رفتن به صفحه‌ی دیگر
  return () => {
    document.removeEventListener('keydown', onKey);
    document.removeEventListener('visibilitychange', onHide);
    save.cancel();
    if (dirty) persist();
  };
}

// پنجره‌ی انتخاب فیش برای پیوند
function pickCard(draft, onPick) {
  sheet(
    `<div class="picker">
      <h2>پیوند به کدام فیش؟</h2>
      <label class="searchbox">${icon('search')}<input type="search" placeholder="جستجو در فیش‌ها…" aria-label="جستجو"></label>
      <div class="picker-list"></div>
      <div class="row-end"><button type="button" class="btn ghost" data-close>بستن</button></div>
    </div>`,
    (d) => {
      const input = d.querySelector('input');
      const listEl = d.querySelector('.picker-list');
      const paint = () => {
        const q = norm(input.value);
        const exclude = new Set([draft.id, ...draft.links]);
        const items = (q ? store.search(input.value, 'cards').cards : store.cards().sort((a, b) => b.updatedAt - a.updatedAt))
          .filter((c) => !exclude.has(c.id))
          .slice(0, 40);
        listEl.innerHTML = items.length
          ? items.map((c) => `<button type="button" class="pick" data-id="${c.id}">${ficheRow(c)}</button>`).join('')
          : '<p class="hint">فیشی پیدا نشد.</p>';
        // ficheRow یک لینک دارد؛ اینجا فقط انتخاب می‌خواهیم
        listEl.querySelectorAll('.pick a').forEach((a) => a.removeAttribute('href'));
        listEl.querySelectorAll('.pick').forEach((btn) => {
          btn.onclick = () => {
            onPick(btn.dataset.id);
            d.close();
            toast('پیوند برقرار شد');
          };
        });
      };
      input.addEventListener('input', debounce(paint, 150));
      d.querySelector('[data-close]').onclick = () => d.close();
      paint();
    },
  );
}
