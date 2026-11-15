# Handoff: Todays tasks v2 revamp

Instructions for whoever continues this work. Delete this file when the revamp ships.

## The brief

The owner asked to revamp this Chrome extension "to make it revolutionary and top in the current market, usable by many people worldwide; be human, creative and empathetic with it."

## Product direction (decided)

v1 was a per-site to-do list you had to remember to open. v2's idea: **the extension reminds you why you came to a site, without being asked.** Built for people with ADHD first.

- Toolbar badge shows open tasks for the current site.
- Opt-in "arrival card": a small card on the page saying "You came here for…" (needs optional host permission, requested only when the user turns it on).
- Kind wording, no guilt: "Not today" sets a task aside until tomorrow; finished tasks vanish the next day; every removal has Undo.
- Save a task for another site from anywhere: `@github review PR`.
- Right-click selected text → remember it for this site.
- Worldwide: 12 languages, right-to-left support, dark mode, text size, keyboard use.
- Private: no server, no analytics. Optional Google Drive sync in the hidden app folder.

## State of the work

Branch `v2-revamp`, **nothing committed**. Do not commit, push or publish unless the owner asks.

Done and passing (`npm test`, 19 tests):

| Path | What |
|---|---|
| `src/core/model.js` | Pure task logic: add, done, later, remove, merge, v1 migration, `@site` parsing |
| `src/core/store.js` | `chrome.storage.local` wrapper, state under key `tt2`, one-time v1 migration with backup in `tt1_backup` |
| `src/core/sync.js` | Drive sync: new file `todays-tasks.v2.json`, imports v1 `tasks.json` once, merges by task id |
| `src/background.js` | Service worker: badge, context menu, arrival-card registration, sync scheduling |
| `src/content/whisper.js` | The arrival card (classic script, shadow DOM, self-contained) |
| `src/popup/` | `index.html`, `popup.js`, `popup.css`: Here / Everywhere tabs, settings sheet, undo toast |
| `_locales/` | en, es, pt_BR, fr, de, hi, ja, zh_CN, ko, ar, ru, id (52 messages each) |
| `manifest.json`, `manifest.prod.json` | v2.0.0, MV3, module service worker, `Alt+Shift+T` shortcut |
| `tests/` | Model, store, locale and manifest tests |

Old `src/index.html`, `src/scripts/`, `src/styles/` are deleted (staged).

## Done in the second session (2026-11-16)

Tested in real headless Chrome 157, driven over the DevTools protocol, all passing with no console or service-worker errors:

- Popup: add, tick, edit, "Do this first", "Not today", remove + Undo, Cmd/Ctrl+Z, `@site` quick add, Everywhere view, no-site page, settings (theme, text size, export, import, Escape).
- Toolbar count on add, tick, and tab switches.
- Arrival card: appears on arrival, ticking works, quiet for 20 minutes, "Not on this site" mutes, chip unmutes, turning it off unregisters it. Tested with the page permission pre-granted, since headless Chrome cannot click the prompt.
- Upgrade from the published 1.2.4: all tasks and done states carried over, old data backed up in `tt1_backup`, sync stays off.
- Arabic (right-to-left) and light/dark.
- The store build from `./build.sh` loads and passes the same checks.

Fixed from those checks: long tasks were cut mid-word at 140 characters (now 280, ending on a word with "…"); hidden row buttons wasted a column (now overlay on hover); a refused add on a no-site page gave no reason (now a hint); exports were named with the UTC date; the settings sheet needed scrolling; the card's checkboxes did not match the popup.

Also done: `build.sh` now packages an explicit file list and runs the tests first; real `README.md`; `STORE.md` with listing text, permission justifications and data disclosures; five 1280×800 store screenshots in `assets/v2/`.

## Still to do

1. **Owner checks by hand in normal Chrome** (headless cannot do these): the permission prompt when turning on "Remind me when I arrive", the right-click "Remember … for this site" menu, and Drive sync on/off with a real Google sign-in. The OAuth client id is tied to the published extension id, so sync may only work in the store build.
2. **Store upload preview**: confirm the update shows no new install-time warning.
3. **Promo tiles and YouTube thumbnail** in `assets/` still show v1.
4. **Translations were written by the model.** Native speakers should review before publishing; Hindi, Arabic, Japanese, Korean and Chinese most of all.

## Things to know

- **Permissions:** `storage`, `tabs`, `identity` were already in v1. Added `contextMenus`, `scripting`, and optional `http://*/*`, `https://*/*`. None of the additions should trigger a new install-time warning, so existing users should not be disabled on update. Verify this in the store's upload preview.
- **v1 Drive file is left untouched** so a device still on v1 keeps working.
- **Migrated task ids are derived from site + text** so two devices migrating separately do not duplicate tasks on first sync.
- **`whisper.js` cannot import modules** (registered content scripts are classic), so it carries its own small copy of the read and tick logic. Keep its state shape in step with `model.js`.
- **Sync loop guard:** `syncNow` only writes when the merged state differs from each side. Keep that if you touch it.
- **Known gap:** popup, service worker and content script each do read-modify-write on the same storage key, so two contexts writing in the same instant can lose one edit. Acceptable for now; mention it if it shows up.
- **Ideas deliberately left out:** per-page (not per-site) tasks, drag to reorder, side panel, Firefox/Edge builds. Offer them, do not build them unasked.

## House rules from the owner

- No comments in code unless the why is non-obvious. No TODO comments.
- Short, direct replies.
- Never commit, push or open a PR unless explicitly asked.
- Do what was asked; mention anything bigger instead of doing it.
- Run the relevant checks and report results honestly, including failures.
