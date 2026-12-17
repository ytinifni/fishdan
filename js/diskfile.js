// Optional automatic save to a file on the user's disk (File System Access API).
//
// The user picks a file once; from then on every change is written to it (a full backup in the
// usual backup format). When the app opens, or comes back to the foreground, a file that changed
// elsewhere (e.g. synced by Google Drive or OneDrive from another device) is merged in first, so
// the same file can keep two devices in step. The file handle is kept in IndexedDB; browsers ask
// again for permission after a restart unless the user allowed it permanently.
import * as store from './store.js';
import { debounce, toFa } from './util.js';
import { toast } from './ui.js';

const KEY = 'diskFile';
const SAVED = 'diskSavedAt';
const TYPES = [{ description: 'فایل داده‌ی فیش‌دان', accept: { 'application/json': ['.json'] } }];

// off: not connected · ok: saving · permission: needs the user's OK again · error: see message
const status = { state: 'off', name: '', error: '' };
let handle = null;
let onChange = () => {};
let pending = false;

export const diskSupported = () => typeof window.showSaveFilePicker === 'function' && typeof window.showOpenFilePicker === 'function';
export const diskStatus = () => ({ ...status, savedAt: store.meta(SAVED) || 0 });

const set = (patch) => {
  Object.assign(status, patch);
  onChange();
};

async function permitted(h, ask) {
  const opts = { mode: 'readwrite' };
  if (!h.queryPermission || (await h.queryPermission(opts)) === 'granted') return true;
  return ask ? (await h.requestPermission(opts)) === 'granted' : false;
}

function fail(e) {
  if (e?.name === 'NotAllowedError' || e?.name === 'SecurityError') set({ state: 'permission', error: '' });
  else if (e?.name === 'NotFoundError') set({ state: 'error', error: 'فایل پیدا نشد؛ شاید جابه‌جا یا پاک شده است. دوباره انتخابش کنید.' });
  else set({ state: 'error', error: 'ذخیره روی دیسک انجام نشد. اگر دیسک پر است یا فایل باز است، بررسی کنید.' });
}

// Writes are serialized; a change during a write triggers one more write afterwards
let writing = null;
let again = false;
async function write() {
  pending = false;
  if (!handle || status.state !== 'ok') return;
  if (writing) {
    again = true;
    return;
  }
  writing = (async () => {
    try {
      const json = JSON.stringify(await store.exportData());
      const w = await handle.createWritable();
      await w.write(new Blob([json], { type: 'application/json' }));
      await w.close();
      await store.setMeta(SAVED, Date.now(), false);
      if (status.error) set({ error: '' });
      else onChange();
    } catch (e) {
      fail(e);
    }
  })();
  await writing;
  writing = null;
  if (again) {
    again = false;
    await write();
  }
}
const schedule = debounce(write, 1500);

// Merge the file's contents if it changed since our last write (another device, or an older app)
async function pull({ quiet = false } = {}) {
  const file = await handle.getFile();
  if (!file.size || file.lastModified <= (store.meta(SAVED) || 0)) return 0;
  const r = await store.mergeData(JSON.parse(await file.text()));
  if (r.updated && !quiet) toast(`${toFa(r.updated)} مورد از فایل روی دیسک به‌روز شد`);
  return r.updated;
}

async function activate(h) {
  handle = h;
  set({ state: 'ok', name: h.name, error: '' });
  try {
    await pull();
  } catch (e) {
    if (e instanceof SyntaxError || e?.message === 'invalid') {
      set({ state: 'error', error: 'محتوای فایل روی دیسک خوانا نیست؛ فیش‌دان آن را با داده‌ی همین دستگاه بازنویسی نمی‌کند. فایل دیگری انتخاب کنید.' });
      return;
    }
    fail(e);
    return;
  }
  if ((store.meta('lastChange') || 0) > (store.meta(SAVED) || 0)) await write();
}

export async function initDisk(rerender) {
  onChange = rerender;
  if (!diskSupported()) return;
  store.subscribe(() => {
    if (status.state !== 'ok') return;
    pending = true;
    schedule();
  });
  // Before the app goes to the background: write now. Back in front: pick up changes from elsewhere.
  document.addEventListener('visibilitychange', () => {
    if (status.state !== 'ok') return;
    if (document.visibilityState === 'hidden') {
      if (pending) schedule.flush();
    } else pull().catch(() => {});
  });
  const h = store.meta(KEY);
  if (!h) return;
  handle = h;
  status.name = h.name;
  if (await permitted(h, false).catch(() => false)) await activate(h);
  else set({ state: 'permission' });
}

// ---------- Actions from Settings ----------

// A new file: everything on this device is written into it
export async function connectNew() {
  const h = await window.showSaveFilePicker({ suggestedName: 'fishdan-data.json', types: TYPES });
  await store.setMeta(SAVED, 0, false);
  await store.setMeta(KEY, h, false);
  handle = h;
  set({ state: 'ok', name: h.name, error: '' });
  await write();
}

// An existing file (e.g. made on another device): its contents are merged in first
export async function connectExisting() {
  const [h] = await window.showOpenFilePicker({ types: TYPES, multiple: false });
  const file = await h.getFile();
  let data = null;
  if (file.size) {
    try {
      data = JSON.parse(await file.text());
    } catch {
      data = null;
    }
    if (data?.app !== 'fishdan') throw new Error('not-fishdan');
  }
  if (!(await permitted(h, true))) throw Object.assign(new Error('denied'), { name: 'NotAllowedError' });
  const r = data ? await store.mergeData(data) : { updated: 0 };
  await store.setMeta(SAVED, 0, false);
  await store.setMeta(KEY, h, false);
  handle = h;
  set({ state: 'ok', name: h.name, error: '' });
  await write();
  return r;
}

// After a restart the browser may ask again; this needs a tap (user gesture)
export async function reconnect() {
  if (!handle) return;
  if (await permitted(handle, true)) await activate(handle);
}

export async function disconnect() {
  schedule.cancel();
  handle = null;
  await store.setMeta(KEY, null, false);
  set({ state: 'off', name: '', error: '' });
}

export const saveNow = () => write();
