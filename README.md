# Todays tasks

A to-do list that lives on the site where you do the task. Open GitHub and you see your GitHub tasks; open YouTube and you see why you went there.

[Chrome Web Store](https://chromewebstore.google.com/detail/todays-tasks/naoadfjjkejkbofeemadehcmbifpcclf)

[Try the interactive preview](https://todays-tasks-preview.vercel.app)

## Why

You open a tab to do one thing, and twenty minutes later you've forgotten what it was. A to-do app in another tab doesn't help, because the reminder is somewhere you aren't. Todays tasks puts each task on the site it belongs to, so the reminder is right where you need it. It was built for ADHD brains first, and it's kind to anyone who gets pulled off course.

## What it does

- **Tasks per site.** Each site keeps its own list. The toolbar icon shows how many are waiting on the page you're on.
- **Remind me when I arrive** (optional). A small card shows your open tasks when you open a site, at most once every 20 minutes. Tick tasks off from the card, or turn it off for any site with "Not on this site".
- **No guilt.** "Not today" sets a task aside until tomorrow. Finished tasks stay visible for the rest of the day, then clear themselves. Every removal can be undone.
- **Do this first.** Move a task to the top. The top task is highlighted so you know where to start.
- **Save from anywhere.** Type `@github review the PR` to save a task for another site. Right-click selected text to remember it for the current site.
- **Everywhere view.** All your sites and their tasks on one screen; click a site to open it.
- **Keyboard first.** `Alt+Shift+T` opens it with the cursor ready. Enter edits a task, Delete removes it, `Cmd/Ctrl+Z` undoes.
- **For everyone.** 12 languages, including right-to-left Arabic. Light, dark and system themes, three text sizes, reduced motion respected.
- **Your data.** Export and import a JSON backup at any time.

## Privacy

There's no server, no account and no analytics. Tasks are stored in Chrome on your device.

If you turn on Google Drive sync, tasks are saved to a hidden app folder in your own Drive. Only this extension can see that folder; it can't read any of your other files.

The arrival card only reads the page's address to know which site you're on. It never reads page content.

## Permissions

| Permission | Why |
|---|---|
| `storage` | Saves your tasks on this device |
| `tabs` | Reads the current tab's address to know which site you're on, and shows the count on the icon |
| `identity` | Google sign-in, only if you turn on Drive sync |
| `contextMenus` | The right-click "Remember for this site" item |
| `scripting` | Shows the arrival card, only if you turn it on |
| `https://www.googleapis.com/*` | Talks to Google Drive, only if you turn on sync |
| All sites (optional) | Requested only when you turn on "Remind me when I arrive"; removed when you turn it off |

## Development

```
npm test        # logic, storage, translations and manifest checks (Node 20+)
./build.sh      # runs the tests, then writes dist/todays-tasks-v<version>.zip for the store
```

To try it in Chrome, open `chrome://extensions`, turn on Developer mode, click "Load unpacked" and choose this folder. The dev build is named "Todays tasks [dev]" with its own icon, so it can sit next to the store version.

| Path | What |
|---|---|
| `src/core/model.js` | Task logic, with no Chrome APIs, so it is fully unit tested |
| `src/core/store.js` | Saving to `chrome.storage.local`, and the one-time upgrade from v1 data |
| `src/core/sync.js` | Google Drive sync, merging changes from several devices |
| `src/background.js` | Toolbar count, right-click menu, arrival card registration, sync timing |
| `src/content/whisper.js` | The arrival card |
| `src/popup/` | The popup |
| `_locales/` | Translations |
| `manifest.json` / `manifest.prod.json` | Dev and store manifests; `build.sh` packages the store one |

### Adding a language

1. Copy `_locales/en/messages.json` to `_locales/<code>/messages.json`, using a [Chrome locale code](https://developer.chrome.com/docs/extensions/reference/api/i18n#locales).
2. Translate each `message`, keeping `$1` and `%s` exactly where they make sense in your language. Keep `extDescription` under 132 characters.
3. Run `npm test`; it fails if a message is missing, empty or has the wrong placeholders.

The current translations other than English were machine-written and would benefit from review by native speakers.
