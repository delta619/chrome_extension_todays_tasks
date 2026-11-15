import { STATE_KEY, addTask, openCount, siteFromUrl } from "./core/model.js";
import { load, tidy, update } from "./core/store.js";
import { SYNC_KEY, getToken, syncInfo, syncNow } from "./core/sync.js";

const WHISPER_ID = "tt-whisper";
const MENU_ID = "tt-remember";
const PAGES = ["http://*/*", "https://*/*"];

async function paintBadge(tab, state) {
    if (!tab?.id) return;
    const site = siteFromUrl(tab.url);
    const count = site ? openCount(state, site) : 0;
    await chrome.action.setBadgeText({ tabId: tab.id, text: count ? String(count) : "" }).catch(() => {});
}

async function paintActiveBadges() {
    const [state, tabs] = await Promise.all([load(), chrome.tabs.query({ active: true })]);
    await Promise.all(tabs.map(tab => paintBadge(tab, state)));
}

async function applyWhisper() {
    const state = await load();
    const allowed = await chrome.permissions.contains({ origins: PAGES });
    const registered = (await chrome.scripting.getRegisteredContentScripts({ ids: [WHISPER_ID] })).length > 0;
    const wanted = state.settings.whisper && allowed;

    if (wanted && !registered) {
        await chrome.scripting.registerContentScripts([{
            id: WHISPER_ID,
            js: ["src/content/whisper.js"],
            matches: PAGES,
            runAt: "document_idle",
        }]);
    } else if (!wanted && registered) {
        await chrome.scripting.unregisterContentScripts({ ids: [WHISPER_ID] });
    }
}

function createMenu() {
    chrome.contextMenus.removeAll(() => {
        chrome.contextMenus.create({
            id: MENU_ID,
            title: chrome.i18n.getMessage("ctxRemember"),
            contexts: ["selection"],
            documentUrlPatterns: PAGES,
        });
    });
}

let syncTimer = null;
function scheduleSync() {
    clearTimeout(syncTimer);
    syncTimer = setTimeout(syncNow, 1500);
}

async function resumeSyncAfterUpgrade() {
    const info = await syncInfo();
    if (info.enabled || info.status !== "off" || info.at) return;
    // v1 synced whenever a Google token was already granted; keep that working without a new prompt.
    const token = await getToken(false).catch(() => null);
    if (token) await chrome.storage.local.set({ [SYNC_KEY]: { enabled: true, status: "syncing", at: 0 } });
}

async function start(reason) {
    chrome.action.setBadgeBackgroundColor({ color: "#4f46e5" });
    chrome.action.setBadgeTextColor?.({ color: "#ffffff" });
    await tidy();
    if (reason === "update") await resumeSyncAfterUpgrade();
    await Promise.all([paintActiveBadges(), applyWhisper()]);
    syncNow();
}

chrome.runtime.onInstalled.addListener(({ reason }) => {
    createMenu();
    start(reason);
});

chrome.runtime.onStartup.addListener(() => start("startup"));

chrome.tabs.onActivated.addListener(async ({ tabId }) => {
    const [tab, state] = await Promise.all([chrome.tabs.get(tabId).catch(() => null), load()]);
    paintBadge(tab, state);
});

chrome.tabs.onUpdated.addListener(async (tabId, change, tab) => {
    if (change.url || change.status === "loading") paintBadge(tab, await load());
});

chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "local") return;
    if (changes[STATE_KEY]) {
        paintActiveBadges();
        applyWhisper();
        scheduleSync();
    }
    if (changes[SYNC_KEY]?.newValue?.enabled && !changes[SYNC_KEY]?.oldValue?.enabled) syncNow();
});

chrome.permissions.onAdded.addListener(applyWhisper);
chrome.permissions.onRemoved.addListener(applyWhisper);

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
    if (info.menuItemId !== MENU_ID) return;
    const site = siteFromUrl(info.pageUrl ?? tab?.url);
    if (!site || !info.selectionText) return;
    await update(state => addTask(state, { text: info.selectionText, site }));
});

chrome.runtime.onMessage.addListener((message, _sender, reply) => {
    if (message?.type !== "sync") return;
    syncNow().then(reply);
    return true;
});
