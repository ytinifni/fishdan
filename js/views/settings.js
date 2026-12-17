// Settings: dark mode, text size, export, backup, file sync, install

import * as store from '../store.js';
import { esc, toFa, faDate, fileDate } from '../util.js';
import { icon, topbar, toast } from '../ui.js';
import { installable, isInstalled, promptInstall, isDesktop, isWindows, browserName, downloadShortcut } from '../pwa.js';
import { THEMES, getTheme, setTheme, TEXT_SIZES, getTextSize, setTextSize } from '../theme.js';
import { openExport } from '../export.js';
import { prepareOffline, isReadyOffline } from '../ocr.js';
import { VERSION } from '../version.js';
import { diskSupported, diskStatus, connectNew, connectExisting, reconnect, disconnect, saveNow } from '../diskfile.js';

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

// The "save to disk" panel, by state
function diskPanel() {
  if (!diskSupported()) {
    return `<p>با این گزینه فیش‌دان هر تغییر را خودکار در فایلی روی کامپیوتر شما هم ذخیره می‌کند.</p>
      <p class="status">این مرورگر اجازه‌ی نوشتن در فایل‌های دیسک را نمی‌دهد. در Chrome یا Edge (ویندوز، مک یا اندروید) باز کنید، یا از «ذخیره‌ی فایل پشتیبان» استفاده کنید.</p>`;
  }
  const d = diskStatus();
  if (d.state === 'off') {
    return `<p>یک فایل روی کامپیوتر یا گوشی‌تان انتخاب کنید تا فیش‌دان <b>هر تغییر را خودکار در آن ذخیره کند</b>؛ دیگر لازم نیست پشتیبان‌گیری را به خاطر بسپارید.
         اگر این فایل را در پوشه‌ی Google Drive، OneDrive یا Dropbox بگذارید، روی دستگاه‌های دیگرتان هم می‌رسد.</p>
      <div class="row-start">
        <button class="btn primary" data-disk-new>${icon('plus')}ساختن فایل تازه</button>
        <button class="btn" data-disk-open>${icon('file')}انتخاب فایل موجود</button>
      </div>
      <p class="hint">«انتخاب فایل موجود» برای فایلی است که قبلاً با فیش‌دان ساخته‌اید (مثلاً در دستگاه دیگر)؛ اول محتوایش با این دستگاه یکی می‌شود.</p>`;
  }
  const name = `<b dir="auto">${esc(d.name)}</b>`;
  if (d.state === 'permission') {
    return `<p class="status warn">ذخیره در ${name} متوقف است: مرورگر بعد از بسته شدن برنامه دوباره اجازه می‌خواهد.</p>
      <div class="row-start">
        <button class="btn primary" data-disk-reconnect>${icon('check')}اجازه دادن و ادامه</button>
        <button class="btn ghost" data-disk-off>${icon('close')}قطع اتصال</button>
      </div>
      <p class="hint">در پنجره‌ی مرورگر «اجازه در همه‌ی بازدیدها» را بزنید تا دیگر نپرسد.</p>`;
  }
  if (d.state === 'error') {
    return `<p class="status warn">${esc(d.error)}</p>
      <div class="row-start">
        <button class="btn primary" data-disk-new>${icon('plus')}ساختن فایل تازه</button>
        <button class="btn" data-disk-open>${icon('file')}انتخاب فایل موجود</button>
        <button class="btn ghost" data-disk-off>${icon('close')}قطع اتصال</button>
      </div>`;
  }
  return `<p class="status ok">هر تغییر خودکار در ${name} ذخیره می‌شود.${d.savedAt ? ` آخرین ذخیره: ${faDate(d.savedAt)}، ساعت ${toFa(new Date(d.savedAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }))}` : ''}</p>
    <div class="row-start">
      <button class="btn" data-disk-save>${icon('download')}الان ذخیره کن</button>
      <button class="btn ghost" data-disk-off>${icon('close')}قطع اتصال</button>
    </div>
    <p class="hint">فایل را جابه‌جا یا پاک نکنید. قطع اتصال فقط ذخیره‌ی خودکار را خاموش می‌کند و چیزی پاک نمی‌شود.</p>`;
}

// Install on a phone or tablet
function phoneInstall() {
  return `<div class="panel-head">${icon('phone')}<h2>نصب برنامه</h2></div>
    ${
      isInstalled()
        ? '<p class="status ok">فیش‌دان روی این دستگاه نصب شده است.</p>'
        : installable()
          ? `<p>فیش‌دان را نصب کنید تا آیکونش کنار بقیه‌ی برنامه‌ها بیاید و بدون اینترنت هم باز شود.</p>
             <button class="btn primary" data-install>${icon('download')}نصب فیش‌دان</button>`
          : `<ul class="howto">
               <li><b>اندروید (Chrome):</b> منوی ⋮ بالای صفحه ← «نصب برنامه» یا «افزودن به صفحه‌ی اصلی».</li>
               <li><b>آیفون (Safari):</b> دکمه‌ی اشتراک‌گذاری ← «Add to Home Screen».</li>
             </ul>`
    }`;
}

// How to make a desktop icon when the app is already installed, per browser
const shortcutHelp = (browser) =>
  browser === 'edge'
    ? `در Edge نشانی <code dir="ltr">edge://apps</code> را باز کنید، روی فیش‌دان راست‌کلیک کنید و «ایجاد میان‌بر دسکتاپ» (Create desktop shortcut) را بزنید. «سنجاق به نوار وظیفه» هم همان‌جاست.`
    : `در Chrome نشانی <code dir="ltr">chrome://apps</code> را باز کنید، روی فیش‌دان راست‌کلیک کنید، «ایجاد میان‌برها…» (Create shortcuts) را بزنید و «دسکتاپ» را تیک بزنید.`;

// Install on a laptop or desktop computer: one click where the browser allows it,
// otherwise per-browser steps, and a plain shortcut file as the last resort
function desktopInstall() {
  const browser = browserName();
  const head = `<div class="panel-head">${icon('laptop')}<h2>فیش‌دان روی دسکتاپ</h2></div>`;
  if (isInstalled()) {
    return `${head}
      <p class="status ok">فیش‌دان روی این کامپیوتر نصب شده و در پنجره‌ی خودش باز است.</p>
      <details class="install-more">
        <summary>آیکونش روی دسکتاپ نیست؟</summary>
        <p>${shortcutHelp(browser)}</p>
      </details>`;
  }
  const shortcut = isWindows()
    ? `<details class="install-more" ${browser === 'firefox' || browser === 'other' ? 'open' : ''}>
        <summary>میان‌بر ساده، برای هر مرورگری</summary>
        <p>یک فایل میان‌بر دانلود می‌شود؛ آن را از پوشه‌ی دانلودها روی دسکتاپ بکشید. با دو بار کلیک، فیش‌دان در مرورگر همیشگی‌تان باز می‌شود (نه در پنجره‌ی جدا).</p>
        <button class="btn" data-shortcut>${icon('download')}دانلود میان‌بر دسکتاپ</button>
      </details>`
    : '';
  if (installable()) {
    return `${head}
      <p>فیش‌دان را روی کامپیوتر نصب کنید تا <b>آیکونش روی دسکتاپ و منوی Start</b> بیاید و مثل یک برنامه‌ی معمولی در پنجره‌ی جدا، بدون نوار مرورگر، باز شود. بدون اینترنت هم کار می‌کند و فیش‌هایتان همان فیش‌های همین مرورگر است.</p>
      <button class="btn primary" data-install>${icon('laptop')}افزودن به دسکتاپ</button>
      <p class="hint">${browser === 'edge' ? 'بعد از نصب، Edge پنجره‌ای نشان می‌دهد؛ «ایجاد میان‌بر دسکتاپ» را تیک بزنید.' : 'Chrome بعد از نصب خودش آیکون را روی دسکتاپ می‌گذارد.'}</p>
      ${shortcut}`;
  }
  const steps =
    browser === 'edge'
      ? `<ol class="howto">
          <li>منوی <b>⋯</b> بالای Edge را باز کنید.</li>
          <li><b>«برنامه‌ها»</b> (Apps) ← <b>«نصب این سایت به‌عنوان برنامه»</b> (Install this site as an app).</li>
          <li>در پنجره‌ی بعد از نصب، <b>«ایجاد میان‌بر دسکتاپ»</b> را تیک بزنید.</li>
        </ol>`
      : browser === 'chrome'
        ? `<ol class="howto">
            <li>آیکون نصب ${icon('download', 'inline')} را در انتهای نوار نشانی بزنید؛ یا منوی <b>⋮</b> ← <b>«ارسال، ذخیره و هم‌رسانی»</b> (Cast, save, and share) ← <b>«نصب…»</b> (Install).</li>
            <li>Chrome آیکون را خودش روی دسکتاپ می‌گذارد.</li>
          </ol>`
        : `<p class="status">این مرورگر نصب برنامه‌های وب را پشتیبانی نمی‌کند. فیش‌دان را در <b>Edge</b> (که روی ویندوز هست) یا <b>Chrome</b> باز کنید تا بتوانید نصبش کنید.</p>`;
  return `${head}
    <p>فیش‌دان را روی کامپیوتر نصب کنید تا آیکونش روی دسکتاپ بیاید و در پنجره‌ی جدا باز شود.</p>
    ${steps}
    ${browser === 'edge' || browser === 'chrome' ? `<p class="hint">اگر قبلاً نصبش کرده‌اید، از آیکون دسکتاپ یا منوی Start بازش کنید. آیکون نیست؟ ${shortcutHelp(browser)}</p>` : ''}
    ${shortcut}`;
}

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
        <h3 class="sub-head" id="text-size">اندازه‌ی متن</h3>
        <div class="segmented wide text-sizes" role="radiogroup" aria-label="اندازه‌ی متن">
          ${Object.entries(TEXT_SIZES)
            .map(([k, label]) => `<label><input type="radio" name="text" value="${k}" ${getTextSize() === k ? 'checked' : ''}><span class="ts-${k}">${label}</span></label>`)
            .join('')}
        </div>
        <p class="hint">اندازه‌ی نوشته‌ها در همه‌ی صفحه‌ها؛ برای هر دستگاه جدا ذخیره می‌شود.</p>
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

      <section class="panel disk-panel">
        <div class="panel-head">${icon('download')}<h2>ذخیره‌ی خودکار روی دیسک</h2></div>
        ${diskPanel()}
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

      <section class="panel install-panel" id="install">
        ${isDesktop() ? desktopInstall() : phoneInstall()}
        <p class="status" data-persist></p>
      </section>
      <p class="app-version">فیش‌دان، نسخه‌ی ${toFa(VERSION)}</p>
    </main>`;

  const $ = (s) => view.querySelector(s);

  view.querySelectorAll('input[name=theme]').forEach((el) => {
    el.onchange = () => setTheme(el.value);
  });
  view.querySelectorAll('input[name=text]').forEach((el) => {
    el.onchange = () => setTextSize(el.value);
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

  // Save to disk
  const diskAction = (fn) => async () => {
    try {
      await fn();
    } catch (e) {
      if (e?.name === 'AbortError') return; // The user closed the file picker
      if (e?.message === 'not-fishdan') toast('این فایل، فایل داده‌ی فیش‌دان نیست. «ساختن فایل تازه» را بزنید یا فایل دیگری انتخاب کنید.', { ms: 6000 });
      else if (e?.name === 'NotAllowedError') toast('بدون اجازه‌ی شما فیش‌دان نمی‌تواند در فایل بنویسد.', { ms: 5000 });
      else toast('اتصال به فایل انجام نشد. دوباره امتحان کنید.', { ms: 5000 });
    }
  };
  view.querySelectorAll('[data-disk-new]').forEach((b) => (b.onclick = diskAction(async () => {
    await connectNew();
    toast('ذخیره‌ی خودکار روی دیسک روشن شد');
  })));
  view.querySelectorAll('[data-disk-open]').forEach((b) => (b.onclick = diskAction(async () => {
    const r = await connectExisting();
    toast(r.updated ? `فایل وصل شد و ${toFa(r.updated)} مورد از آن به این دستگاه آمد` : 'فایل وصل شد؛ از این به بعد تغییرها در آن ذخیره می‌شوند', { ms: 5000 });
  })));
  $('[data-disk-reconnect]')?.addEventListener('click', diskAction(reconnect));
  $('[data-disk-save]')?.addEventListener('click', diskAction(async () => {
    await saveNow();
    toast('روی دیسک ذخیره شد');
  }));
  $('[data-disk-off]')?.addEventListener('click', diskAction(async () => {
    await disconnect();
    toast('ذخیره‌ی خودکار روی دیسک خاموش شد؛ فایل سر جایش ماند');
  }));
  $('[data-install]')?.addEventListener('click', promptInstall);
  $('[data-shortcut]')?.addEventListener('click', () => {
    downloadShortcut();
    toast('فایل «فیش‌دان.url» دانلود شد؛ آن را روی دسکتاپ بکشید', { ms: 6000 });
  });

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
