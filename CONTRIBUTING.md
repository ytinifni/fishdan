# Contributing

Fishdan is a static PWA with no build step: plain JavaScript ES modules, served as
files. The interface is Persian; code, comments, commit messages and these docs are
English.

## Running locally

```bash
npm run serve        # python3 -m http.server 8000
npm run check        # version consistency and service-worker precache list
```

Open http://localhost:8000. The service worker caches files, so use a hard reload
(or DevTools → Application → "Update on reload") while developing.

## Branches (Git Flow)

| Branch | Purpose | Branches off | Merges into |
|---|---|---|---|
| `main` | Production. Every commit is a release; GitHub Pages deploys it. | — | — |
| `develop` | Integration of finished work for the next release. | `main` | `release/*` |
| `feature/<name>` | New functionality. | `develop` | `develop` |
| `fix/<name>` | Bug fixes not yet released. | `develop` | `develop` |
| `docs/<name>`, `chore/<name>`, `refactor/<name>` | Non-functional work. | `develop` | `develop` |
| `release/X.Y.Z` | Release preparation: version bump, changelog. | `develop` | `main` and `develop` |
| `hotfix/X.Y.Z` | Urgent fix to production. | `main` | `main` and `develop` |

Never commit directly to `main` or `develop`. Merge with `--no-ff` so each branch
stays visible in history, and delete the branch afterwards.

## Commits

Use [Conventional Commits](https://www.conventionalcommits.org/):
`feat:`, `fix:`, `docs:`, `refactor:`, `perf:`, `test:`, `chore:`, with an optional
scope such as `feat(review): ...`. Write the subject in the imperative, under about
72 characters, and explain the why in the body.

## Versioning

The project follows [Semantic Versioning](https://semver.org/). `package.json` is
the source of truth; `scripts/sync-version.mjs` copies the version into
`js/version.js` (shown in Settings) and into the service-worker cache name in
`sw.js`, so installed apps fetch fresh files after every release.

When you add a file under `js/` or `css/`, add it to `FILES` in `sw.js`;
`npm run check` fails otherwise.

## Releasing

```bash
git switch develop && git switch -c release/X.Y.Z
npm version X.Y.Z --no-git-tag-version   # bumps and syncs js/version.js and sw.js
npm run check
# In CHANGELOG.md, move [Unreleased] to [X.Y.Z] - YYYY-MM-DD and update the links
git commit -am "chore(release): X.Y.Z"
git switch main && git merge --no-ff release/X.Y.Z
git tag -a vX.Y.Z -m "vX.Y.Z"
git switch develop && git merge --no-ff release/X.Y.Z
git branch -d release/X.Y.Z
git push origin main develop vX.Y.Z
```

After pushing `main`, check that the GitHub Pages build succeeded and open the site
once to confirm the new version appears in Settings.

## Testing

There is no automated test runner in the repository. Before merging, open the
affected screens on a phone-sized viewport and in dark mode, and try a backup
export and import if the data model changed.
