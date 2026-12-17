// In-text citations and bibliography entries built from book metadata
//
// Persian books (the style common in Persian papers, based on APA):
//   in-text:    (فرانکل، ۱۴۰۲: ۴۲)
//   reference:  فرانکل، ویکتور (۱۴۰۲). انسان در جستجوی معنا. ترجمه‌ی نهضت صالحیان. چاپ سوم. تهران: درسا.
// Latin-script books (APA 7):
//   in-text:    (Frankl, 2006, p. 42)
//   reference:  Frankl, V. (2006). Man's search for meaning (3rd ed.). Beacon Press.
//
// The edition is mentioned only from the second edition on, as both styles do.
// Surname = last word of the name (multi-part names may need fixing by hand in Word).

import { toFa, joinFa, editionFa, ordinalEn } from './util.js';

const isLatin = (s) => /[A-Za-z]/.test(s || '') && !/[؀-ۿ]/.test(s || '');

function splitName(full) {
  const parts = String(full).trim().split(/\s+/);
  if (parts.length < 2) return { last: parts[0] || '', first: '' };
  return { last: parts.at(-1), first: parts.slice(0, -1).join(' ') };
}

const faPage = (page) => toFa(String(page).replace(/-/g, '–'));

export function inText(b, page = '') {
  if (!b) return '';
  const latin = isLatin(b.title);
  const lasts = b.authors.map((a) => splitName(a).last);
  if (latin) {
    const who = lasts.length === 0 ? b.title : lasts.length === 1 ? lasts[0] : lasts.length === 2 ? `${lasts[0]} & ${lasts[1]}` : `${lasts[0]} et al.`;
    const p = page ? `, ${String(page).includes('-') ? 'pp.' : 'p.'} ${page}` : '';
    return `(${who}, ${b.year || 'n.d.'}${p})`;
  }
  const who = lasts.length === 0 ? `«${b.title}»` : lasts.length === 1 ? lasts[0] : lasts.length === 2 ? `${lasts[0]} و ${lasts[1]}` : `${lasts[0]} و دیگران`;
  return `(${who}، ${b.year ? toFa(b.year) : 'بی‌تا'}${page ? `: ${faPage(page)}` : ''})`;
}

export function reference(b) {
  if (!b) return '';
  if (isLatin(b.title)) {
    const names = b.authors.map((a) => {
      const { last, first } = splitName(a);
      const initials = first
        .split(/[\s-]+/)
        .filter(Boolean)
        .map((x) => `${x[0].toUpperCase()}.`)
        .join(' ');
      return initials ? `${last}, ${initials}` : last;
    });
    const who = names.length <= 1 ? names[0] || '' : `${names.slice(0, -1).join(', ')}, & ${names.at(-1)}`;
    // APA 7 puts edition and translators in one parenthesis: (2nd ed., A. B. Name, Trans.)
    const notes = [b.edition > 1 && `${ordinalEn(b.edition)} ed.`, b.translators.length && `${b.translators.join(', ')}, Trans.`].filter(Boolean);
    const tr = notes.length ? ` (${notes.join(', ')})` : '';
    const head = who ? `${who} (${b.year || 'n.d.'}). ${b.title}${tr}.` : `${b.title}${tr}. (${b.year || 'n.d.'}).`;
    return [head, b.publisher ? `${b.publisher}.` : ''].filter(Boolean).join(' ');
  }
  const names = b.authors.map((a) => {
    const { last, first } = splitName(a);
    return first ? `${last}، ${first}` : last;
  });
  const who = joinFa(names);
  const year = b.year ? toFa(b.year) : 'بی‌تا';
  const parts = [who ? `${who} (${year}). ${b.title}.` : `${b.title} (${year}).`];
  if (b.translators.length) parts.push(`ترجمه‌ی ${joinFa(b.translators)}.`);
  if (b.edition > 1) parts.push(`${editionFa(b.edition)}.`);
  const pub = b.place && b.publisher ? `${b.place}: ${b.publisher}.` : b.publisher || b.place ? `${b.publisher || b.place}.` : '';
  if (pub) parts.push(pub);
  return parts.join(' ');
}

// Sorted bibliography (Persian first, alphabetically, then Latin)
export function bibliography(books) {
  const key = (b) => (b.authors[0] ? splitName(b.authors[0]).last : b.title);
  const fa = books.filter((b) => !isLatin(b.title)).sort((a, b) => key(a).localeCompare(key(b), 'fa'));
  const en = books.filter((b) => isLatin(b.title)).sort((a, b) => key(a).localeCompare(key(b), 'en'));
  return [...fa, ...en].map(reference);
}
