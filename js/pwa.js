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
    toast('فیش‌دان نصب شد');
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
