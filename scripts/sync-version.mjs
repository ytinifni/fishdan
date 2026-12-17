#!/usr/bin/env node
// Keeps the app version in one place.
//
// package.json "version" is the source of truth. This script writes it to
// js/version.js (shown in the app) and sw.js (the cache name, so installed
// apps pick up the new release).
//
//   node scripts/sync-version.mjs          write the version into both files
//   node scripts/sync-version.mjs --check  only verify (exit 1 on mismatch); also
//                                          verifies every app file is precached in sw.js
//
// `npm version <major|minor|patch> --no-git-tag-version` runs this automatically.
import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const { version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const check = process.argv.includes('--check');

if (!/^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/.test(version)) {
  console.error(`package.json version "${version}" is not SemVer`);
  process.exit(1);
}

const targets = [
  { file: 'js/version.js', re: /(export const VERSION = ')[^']*(';)/ },
  { file: 'sw.js', re: /(const VERSION = ')[^']*(';)/ },
];

let ok = true;
for (const { file, re } of targets) {
  const path = join(root, file);
  const src = readFileSync(path, 'utf8');
  const m = src.match(re);
  if (!m) {
    console.error(`${file}: VERSION line not found`);
    ok = false;
    continue;
  }
  const current = src.slice(m.index + m[1].length, m.index + m[0].length - m[2].length);
  if (current === version) continue;
  if (check) {
    console.error(`${file}: ${current} ≠ package.json ${version}`);
    ok = false;
  } else {
    writeFileSync(path, src.replace(re, `$1${version}$2`));
    console.log(`${file}: ${current} → ${version}`);
  }
}

// Every app file must be in the service worker's precache list, or it breaks offline.
const walk = (dir) =>
  readdirSync(join(root, dir)).flatMap((f) => {
    const p = join(dir, f);
    return statSync(join(root, p)).isDirectory() ? walk(p) : [p];
  });
const sw = readFileSync(join(root, 'sw.js'), 'utf8');
const missing = ['js', 'css'].flatMap(walk).filter((f) => !sw.includes(`'./${relative('.', f)}'`));
if (missing.length) {
  console.error(`sw.js FILES is missing: ${missing.join(', ')}`);
  ok = false;
}

if (!ok) process.exit(1);
console.log(`version ${version} ${check ? 'consistent' : 'synced'}`);
