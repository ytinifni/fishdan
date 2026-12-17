// App install, offline support and backup reminders

import * as store from './store.js';
import { toast } from './ui.js';

let deferredPrompt = null;
let onChange = () => {};

export function initPwa(rerender) {
  onChange = rerender;

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
    onChange();
  });
  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    toast(isDesktop() ? 'فیش‌دان نصب شد؛ از این به بعد از آیکونش روی دسکتاپ یا منوی Start باز کنید' : 'فیش‌دان نصب شد', { ms: 6000 });
    onChange();
  });

  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    const hadController = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.register('./sw.js').catch(() => {});
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (hadController) {
        toast('نسخه‌ی تازه‌ی برنامه آماده است', { action: 'بارگذاری', onAction: () => location.reload() });
      }
    });
  }
}

export const isInstalled = () =>
  matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

export const installable = () => !!deferredPrompt && !isInstalled();

// Laptop or desktop computer (as opposed to a phone or tablet)
export const isDesktop = () => !/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);

export const isWindows = () => /Windows/i.test(navigator.userAgent);

// Which browser, for install instructions: edge, chrome, firefox or other
export function browserName() {
  const ua = navigator.userAgent;
  if (/Edg\//.test(ua)) return 'edge';
  if (/Firefox\//.test(ua)) return 'firefox';
  if (/Chrome\//.test(ua)) return 'chrome';
  return 'other';
}

// A Windows Internet Shortcut (.url) that opens Fishdan in the default browser:
// the fallback for browsers that cannot install web apps, such as Firefox
export function downloadShortcut() {
  const url = new URL('./', location.href).href;
  const text = ['[InternetShortcut]', `URL=${url}`, `IconFile=${new URL('icons/favicon.ico', url).href}`, 'IconIndex=0', ''].join('\r\n');
  const a = Object.assign(document.createElement('a'), {
    href: URL.createObjectURL(new Blob([text], { type: 'application/octet-stream' })),
    download: 'فیش‌دان.url',
  });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}

export async function promptInstall() {
  if (!deferredPrompt) return false;
  deferredPrompt.prompt();
  await deferredPrompt.userChoice;
  deferredPrompt = null;
  onChange();
  return true;
}

const WEEK = 7 * 24 * 3600 * 1000;

// If there are changes since the last backup and more than a week has passed
export function backupDue() {
  const last = Math.max(store.meta('lastBackup') || 0, store.meta('diskSavedAt') || 0);
  const change = store.meta('lastChange') || 0;
  if (!store.cards().length || change <= last) return false;
  const since = last || store.meta('firstUse') || change;
  return Date.now() - since > WEEK;
}
