# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [1.5.0] - 2026-12-17

### Added
- Edition number for each book («نوبت چاپ»), shown in the byline and exports and
  cited from the second edition on (Persian: «چاپ سوم.», APA: "(3rd ed.)").
- Reading progress: page count in the book form, «ثبت صفحه» on the book page with a
  progress bar and percentage, a suggestion taken from the last fiche's page, a thin
  bar on library tiles, and an offer to mark the book as read on the last page.
- Text size setting (Settings → «ظاهر» → «اندازه‌ی متن»: small, normal, large,
  extra large), kept per device and applied before the page renders; printing
  keeps the normal size.
- Desktop install on laptops: a «فیش‌دان روی دسکتاپ» section in Settings with a
  one-click «افزودن به دسکتاپ» button, per-browser steps for Edge and Chrome
  (including how to add a missing desktop icon), and a downloadable Windows
  shortcut file for browsers that cannot install web apps, such as Firefox. The
  library banner speaks of the desktop on computers.
- Install dialog screenshots and `launch_handler` (focus the open window instead
  of opening a second one) in the web app manifest.

### Fixed
- Missing `favicon.ico` (now generated from the app icon).

## [1.4.0] - 2026-12-17

### Added
- Optional automatic save to a file on disk (Settings → «ذخیره‌ی خودکار روی دیسک»),
  using the File System Access API in Chrome and Edge. Every change is written to
  the chosen file a moment later; a file changed elsewhere (for example synced by
  Google Drive or OneDrive from another device) is merged in when the app opens or
  returns to the foreground. When the browser asks for permission again after a
  restart, Settings and the library show a one-tap prompt. A working disk file
  counts as a backup for the weekly reminder.

## [1.3.0] - 2026-12-17

### Added
- In-app guide («راهنمای فیش‌دان», `#/help`) covering every feature in plain
  language, with screenshots, diagrams (overview, fiche types, topic tree, review
  boxes, backup between devices) and common questions. Opens from the library
  header, the welcome screen and Settings, and works offline.

## [1.2.0] - 2026-12-17

### Added
- Daily review with Leitner boxes (intervals of 1, 2, 4, 8, 16, 35 and 90 days), a
  configurable daily limit and a "fiche of the day" on the library page.
- Writing projects («نوشته‌ها»): gather fiches from many books under sections, add
  your own notes, reorder in an arrange mode, and export a Word draft or print it
  with in-text citations and a bibliography.
- Citations and bibliography for books: a Persian style for Persian books and APA 7
  for Latin-script books, copyable from the book page.
- Similar fiches, found on the device with TF-IDF cosine similarity, shown in the
  editor and optionally on the link map.
- Reading statistics: yearly goal, fiches per month, a writing-days heatmap with
  streaks, and breakdowns by type, book, topic and author, each with a table view.
- Extractive summary of a book's fiches, saved as a new summary fiche.
- Starred fiches, and lending books out (who has it and since when).
- Link map: an interactive graph of linked fiches with zoom, pan and focus.
- Version tooling: `npm version` keeps `js/version.js` and the service-worker cache
  name in step, and `npm run check` verifies the version and the precache list.

### Changed
- Backups use format version 3 and include review state, projects and preferences;
  older backups still import.
- Code comments and docstrings are in English; the interface stays Persian.
- Bylines use the Persian separator «؛» instead of a middle dot, which read as a
  zero next to digits.

### Fixed
- The link map leaked a window resize listener each time its similar-fiches option
  was toggled.
- Similar fiches could fail after merging a backup that added an older fiche while
  deleting another one.
- Labels on the link map are no longer clipped at the edges.
- Floating add buttons no longer cover the last item on a page.

## [1.1.1] - 2026-12-16

### Fixed
- Photos that failed to open on some phones («این عکس خوانده نشد»).

## [1.1.0] - 2026-12-16

### Added
- On-device Persian OCR (text from a photo of a page) with a crop frame and an
  offline engine download.
- Keyword suggestions from a fiche's text, based on keywords already in use and
  rare words across all fiches.

## [1.0.0] - 2026-12-16

### Added
- First public release: library, five kinds of fiche with pages, topics, keywords,
  images, tables and links; search; print, PDF and Word export; share cards; dark
  mode; single-file backup and merge between devices; offline PWA.

[Unreleased]: https://github.com/ytinifni/fishdan/compare/v1.5.0...develop
[1.5.0]: https://github.com/ytinifni/fishdan/compare/v1.4.0...v1.5.0
[1.4.0]: https://github.com/ytinifni/fishdan/compare/v1.3.0...v1.4.0
[1.3.0]: https://github.com/ytinifni/fishdan/compare/v1.2.0...v1.3.0
[1.2.0]: https://github.com/ytinifni/fishdan/compare/v1.1.1...v1.2.0
[1.1.1]: https://github.com/ytinifni/fishdan/compare/v1.1.0...v1.1.1
[1.1.0]: https://github.com/ytinifni/fishdan/compare/v1.0.0...v1.1.0
[1.0.0]: https://github.com/ytinifni/fishdan/releases/tag/v1.0.0
