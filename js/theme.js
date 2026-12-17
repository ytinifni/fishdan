// Dark mode (automatic, light or dark) and text size, both kept per device
// (index.html runs the same logic before the CSS loads so the page doesn't flash)

const KEY = 'fishdan-theme';
const media = matchMedia('(prefers-color-scheme: dark)');

export const THEMES = { auto: 'خودکار (مثل دستگاه)', light: 'روشن', dark: 'شب' };

export const getTheme = () => localStorage.getItem(KEY) || 'auto';
export const isDark = () => document.documentElement.dataset.theme === 'dark';

export function applyTheme(t = getTheme()) {
  const dark = t === 'dark' || (t === 'auto' && media.matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', dark ? '#1b1815' : '#f4eee3');
}

export function setTheme(t) {
  localStorage.setItem(KEY, t);
  applyTheme(t);
}

export const toggleTheme = () => setTheme(isDark() ? 'light' : 'dark');

media.addEventListener('change', () => getTheme() === 'auto' && applyTheme());

// Text size: a multiplier for every font size in the CSS (see --fs in app.css)
const TEXT_KEY = 'fishdan-text';

export const TEXT_SIZES = { sm: 'کوچک', md: 'معمولی', lg: 'بزرگ', xl: 'خیلی بزرگ' };

export const getTextSize = () => localStorage.getItem(TEXT_KEY) || 'md';

export function setTextSize(size) {
  localStorage.setItem(TEXT_KEY, size);
  document.documentElement.dataset.text = size;
}

// Current multiplier, for text drawn on a canvas
export const textScale = () => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--fs')) || 1;
