// Settings: dark mode, export, backup, file sync, install

import * as store from '../store.js';
import { toFa, faDate, fileDate } from '../util.js';
import { icon, topbar, toast } from '../ui.js';
import { installable, isInstalled, promptInstall } from '../pwa.js';
import { THEMES, getTheme, setTheme } from '../theme.js';
import { openExport } from '../export.js';
import { prepareOffline, isReadyOffline } from '../ocr.js';
import { VERSION } from '../version.js';

async function backupFile(ext) {
  const json = JSON.stringify(await store.exportData());
  // "Send" needs a .txt extension; Android won't accept .json files when sharing
  const type = ext === 'txt' ? 'text/plain' : 'application/json';
  return new File([json], `fishdan-${fileDate()}.${ext}`, { type });
}

const canShareFiles = () => {
  try {
    return !!navigator.canShare?.({ files: [new File(['x'], 'x.txt', { type: 'text/plain' })] });
  } catch {
    return false;
  }
};

export function render(view) {
  const nBooks = store.books().length;
  const nCards = store.cards().length;
  const last = store.meta('lastBackup');
  const share = canShareFiles();

  view.innerHTML = `
    ${topbar({ title: 'تنظیمات و پشتیبان' })}
    <main class="page narrow">
      <a class="panel help-entry" href="#/help">
        ${icon('question')}
        <span><b>راهنمای فیش‌دان</b><small>همه‌ی امکانات، قدم به قدم و با تصویر</small></span>
        ${icon('chevron')}
      </a>

      <section class="panel">
        <div class="panel-head">${icon('moon')}<h2>ظاهر</h2></div>
        <div class="segmented wide" role="radiogroup" aria-label="حالت نمایش">
          ${Object.entries(THEMES)
            .map(([k, label]) => `<label><input type="radio" name="theme" value="${k}" ${getTheme() === k ? 'checked' : ''}><span>${label}</span></label>`)
            .join('')}
        </div>
      </section>

      <section class="panel">
        <div class="panel-head">${icon('shield')}<h2>نسخه‌ی پشتیبان</h2></div>
        <p>همه‌ی کتاب‌ها و فیش‌هایتان (${toFa(nBooks)} کتاب، ${toFa(nCards)} فیش، همراه تصویرها) فقط روی همین دستگاه ذخیره شده‌اند.
           برای اینکه هیچ‌وقت از دست نروند، هر چند وقت یک بار یک فایل پشتیبان بسازید و جای امنی نگه دارید.</p>
        <p class="status ${last ? 'ok' : 'warn'}">
          ${last ? `آخرین پشتیبان: ${faDate(last)}` : 'هنوز هیچ پشتیبانی نگرفته‌اید.'}
        </p>
        <div class="row-start">
          <button class="btn primary" data-download>${icon('download')}ذخیره‌ی فایل پشتیبان</button>
          ${share ? `<button class="btn" data-share>${icon('share')}فرستادن فایل…</button>` : ''}
        </div>
        ${share ? '<p class="hint">با «فرستادن» می‌توانید فایل را مثلاً در «پیام‌های ذخیره‌شده»‌ی تلگرام یا ایمیل خودتان نگه دارید.</p>' : ''}
      </section>

      <section class="panel">
        <div class="panel-head">${icon('upload')}<h2>بازگردانی و یکی کردن</h2></div>
        <p>فایل پشتیبان را انتخاب کنید تا محتوایش به این دستگاه اضافه شود.
           چیزی از فیش‌های فعلی گم نمی‌شود: اگر یک فیش در هر دو جا باشد، جدیدترین نسخه‌اش می‌ماند.</p>
        <label class="btn">
          ${icon('upload')}انتخاب فایل پشتیبان
          <input type="file" data-import hidden>
        </label>
      </section>

      <section class="panel">
        <div class="panel-head">${icon('phone')}<h2>گوشی و لپ‌تاپ را هم‌زمان کنید</h2></div>
        <ol class="howto">
          <li>در دستگاهی که فیش تازه نوشته‌اید، <b>«ذخیره‌ی فایل پشتیبان»</b> یا <b>«فرستادن فایل»</b> را بزنید.</li>
          <li>فایل را به دستگاه دیگر برسانید (تلگرام، ایمیل، فلش یا کابل).</li>
          <li>در دستگاه دیگر، همین صفحه را باز کنید و <b>«انتخاب فایل پشتیبان»</b> را بزنید.</li>
        </ol>
        <p class="hint">اگر در هر دو دستگاه فیش می‌نویسید، این کار را از هر دو طرف انجام دهید تا هر دو کامل شوند.</p>
      </section>

      <section class="panel">
        <div class="panel-head">${icon('printer')}<h2>چاپ و خروجی</h2></div>
        <p>از همه‌ی فیش‌ها یک‌جا خروجی بگیرید: چاپ، PDF یا فایل Word.
           برای خروجی از یک کتاب یا یک موضوع، دکمه‌ی ${icon('printer', 'inline')} را در صفحه‌ی همان کتاب یا موضوع بزنید.</p>
        <button class="btn" data-export ${nCards ? '' : 'disabled'}>${icon('printer')}خروجی از همه‌ی فیش‌ها</button>
      </section>

      <section class="panel">
        <div class="panel-head">${icon('scan')}<h2>تشخیص متن از عکس</h2></div>
        <p>در صفحه‌ی هر فیش، «متن از عکس» را بزنید، از صفحه‌ی کتاب عکس بگیرید و دور پاراگراف کادر بکشید.
           خواندن متن کاملاً روی همین دستگاه انجام می‌شود و عکس جایی فرستاده نمی‌شود.</p>
        <p class="status" data-ocr-status>…</p>
        <button class="btn" data-ocr-prepare hidden>${icon('download')}آماده‌سازی برای استفاده بدون اینترنت</button>
      </section>

      <section class="panel">
        <div class="panel-head">${icon('download')}<h2>نصب برنامه</h2></div>
        ${
          isInstalled()
            ? '<p class="status ok">فیش‌دان روی این دستگاه نصب شده است.</p>'
            : installable()
              ? `<p>فیش‌دان را نصب کنید تا آیکونش کنار بقیه‌ی برنامه‌ها بیاید و بدون اینترنت هم باز شود.</p>
                 <button class="btn primary" data-install>${icon('download')}نصب فیش‌دان</button>`
              : `<ul class="howto">
                   <li><b>گوشی اندروید (Chrome):</b> منوی ⋮ بالای صفحه ← «نصب برنامه» یا «افزودن به صفحه‌ی اصلی».</li>
                   <li><b>ویندوز (Edge یا Chrome):</b> آیکون نصب در انتهای نوار آدرس، یا منو ← «نصب فیش‌دان».</li>
                 </ul>`
        }
        <p class="status" data-persist></p>
      </section>
      <p class="app-version">فیش‌دان، نسخه‌ی ${toFa(VERSION)}</p>
    </main>`;

  const $ = (s) => view.querySelector(s);

  view.querySelectorAll('input[name=theme]').forEach((el) => {
    el.onchange = () => setTheme(el.value);
  });

  $('[data-download]').onclick = async () => {
    const file = await backupFile('json');
    const url = URL.createObjectURL(file);
    const a = Object.assign(document.createElement('a'), { href: url, download: file.name });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    await store.setMeta('lastBackup', Date.now());
    toast(`فایل «${file.name}» در پوشه‌ی دانلودها ذخیره شد`);
  };

  $('[data-share]')?.addEventListener('click', async () => {
    try {
      await navigator.share({ files: [await backupFile('txt')], title: 'پشتیبان فیش‌دان' });
      await store.setMeta('lastBackup', Date.now());
      toast('فایل پشتیبان فرستاده شد');
    } catch (e) {
      if (e.name !== 'AbortError') toast('فرستادن نشد؛ «ذخیره‌ی فایل پشتیبان» را امتحان کنید.');
    }
  });

  $('[data-import]').onchange = async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      const r = await store.mergeData(data);
      if (!r.updated) toast('همه‌چیز از قبل به‌روز بود؛ چیز تازه‌ای در این فایل نبود.');
      else {
        const parts = [];
        if (r.books) parts.push(`${toFa(r.books)} کتاب`);
        if (r.cards) parts.push(`${toFa(r.cards)} فیش`);
        if (r.projects) parts.push(`${toFa(r.projects)} نوشته`);
        toast(parts.length ? `${parts.join(' و ')} تازه اضافه شد` : `${toFa(r.updated)} مورد به‌روز شد`, { ms: 5000 });
      }
    } catch {
      toast('این فایل، فایل پشتیبان فیش‌دان نیست یا خراب است.', { ms: 5000 });
    }
  };

  $('[data-export]').onclick = () => openExport({ title: 'همه‌ی فیش‌ها', cards: store.cards() });
  $('[data-install]')?.addEventListener('click', promptInstall);

  const ocrStatus = async () => {
    const ready = await isReadyOffline();
    const el = $('[data-ocr-status]');
    if (!el) return;
    el.className = `status ${ready ? 'ok' : ''}`;
    el.textContent = ready ? 'آماده است و بدون اینترنت هم کار می‌کند.' : 'بار اول حدود ۴ مگابایت دانلود می‌کند.';
    $('[data-ocr-prepare]').hidden = ready;
  };
  ocrStatus();
  $('[data-ocr-prepare]').onclick = async (e) => {
    const btn = e.currentTarget;
    btn.disabled = true;
    btn.lastChild.textContent = 'در حال آماده‌سازی…';
    try {
      await prepareOffline();
      toast('تشخیص متن آماده شد');
    } catch {
      toast('آماده‌سازی نشد؛ اتصال اینترنت را بررسی کنید.');
    }
    btn.disabled = false;
    btn.lastChild.textContent = 'آماده‌سازی برای استفاده بدون اینترنت';
    ocrStatus();
  };

  navigator.storage?.persisted?.().then((p) => {
    const el = $('[data-persist]');
    if (!el) return;
    el.className = `status ${p ? 'ok' : ''}`;
    el.textContent = p
      ? 'مرورگر داده‌های فیش‌دان را به‌صورت ماندگار نگه می‌دارد.'
      : 'نکته: داده‌ها را از طریق «پاک کردن داده‌های مرورگر» پاک نکنید — پشتیبان فراموش نشود.';
  });
}
