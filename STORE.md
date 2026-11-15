# Chrome Web Store listing for v2.0.0

Paste these into the developer dashboard. The short description comes from `_locales/*/messages.json` (`extDescription`), so the store shows it in each user's language automatically.

## Detailed description

You open a tab to do one thing. Twenty minutes later you've forgotten what it was.

Todays tasks puts each to-do on the site where you'll do it. Open GitHub and your GitHub tasks are there. Open YouTube and you're reminded which talk you meant to watch, before the recommendations get you.

Built for ADHD brains first, and kind to anyone who gets pulled off course.

WHAT IT DOES
• Tasks per site. The toolbar icon shows how many are waiting on the page you're on.
• Remind me when I arrive (optional). A small card shows your tasks when you open a site, at most once every 20 minutes. Tick them off right there, or quiet it for any site.
• No guilt. "Not today" sets a task aside until tomorrow. Finished tasks clear themselves the next day. Every removal can be undone.
• Do this first. Put one task on top and start there.
• Save from anywhere. Type "@github review the PR" to save a task for another site, or right-click any text to remember it for this site.
• Everywhere view. Every site and its tasks on one screen.
• Keyboard first. Alt+Shift+T opens it, ready to type.
• For everyone. 12 languages including Arabic, light and dark themes, three text sizes, reduced motion respected.

PRIVATE BY DESIGN
No account. No server. No analytics. Your tasks stay in Chrome on your device. Turn on Google Drive sync if you want them on every computer; they go to a hidden app folder in your own Drive that only this extension can open.

## What's new in 2.0

The reminder now finds you. Turn on "Remind me when I arrive" and a small card shows what you came for when you open a site. Also new: Not today, Do this first, undo everywhere, @site quick add, right-click to remember, longer tasks, editing, dark mode, text sizes, export and import, and 12 languages. Your existing tasks move over automatically.

## Single purpose

Keep a to-do list for each website and show it when the user is on that website.

## Permission justifications

| Permission | Justification |
|---|---|
| `storage` | Stores the user's tasks and settings locally. |
| `tabs` | Reads the active tab's URL to know which site's tasks to show, and to update the task count on the toolbar icon when the user switches tabs. |
| `identity` | Signs the user in to Google, only when they turn on Drive sync. |
| `contextMenus` | Adds "Remember … for this site" to the right-click menu for selected text. |
| `scripting` | Registers the arrival card that shows the user's tasks on a site, only after the user turns the feature on. |
| Host `https://www.googleapis.com/*` | Reads and writes the sync file in the user's Drive app-data folder, only when sync is on. |
| Optional hosts `http://*/*`, `https://*/*` | Requested at runtime only when the user turns on "Remind me when I arrive", so the card can appear on the sites they visit. The card reads only the page's address, never its content. Removed when the feature is turned off. |
| Remote code | None. All code ships in the package. |

## Data usage disclosures

- Collects: none. Website content: not collected. Web history: the extension uses the current site's hostname locally to file tasks; nothing leaves the device unless the user turns on sync to their own Google Drive.
- Not sold, not used for anything unrelated to the single purpose, not used for creditworthiness or lending.

## Before submitting

- Upload `dist/todays-tasks-v2.0.0.zip` from `./build.sh`.
- Check the upload preview does not show a new install-time warning. If it does, existing users will have the extension disabled until they accept; reconsider before publishing.
- Upload the five screenshots in `assets/v2/` (1280×800) in place of the v1 ones. The promo tiles and YouTube thumbnail in `assets/` still show v1.
- Have native speakers review the translations, especially Hindi, Arabic, Japanese, Korean and Chinese.
