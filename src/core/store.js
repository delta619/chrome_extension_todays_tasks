import { STATE_KEY, emptyState, isV1, migrateV1, normalise, sweep } from "./model.js";

const V1_BACKUP_KEY = "tt1_backup";
let queue = Promise.resolve();

export async function load() {
    const raw = await chrome.storage.local.get(null);
    if (raw[STATE_KEY]) return normalise(raw[STATE_KEY]);
    if (!isV1(raw)) return emptyState();

    const state = migrateV1(raw);
    const oldKeys = Object.keys(raw).filter(k => k !== STATE_KEY && k !== V1_BACKUP_KEY && !k.startsWith("tt2"));
    const backup = Object.fromEntries(oldKeys.map(k => [k, raw[k]]));
    await chrome.storage.local.set({ [STATE_KEY]: state, [V1_BACKUP_KEY]: backup });
    await chrome.storage.local.remove(oldKeys);
    return state;
}

export function save(state) {
    return chrome.storage.local.set({ [STATE_KEY]: state });
}

// Read, change, write as one queued step so quick successive edits in one context cannot overwrite each other.
export function update(change) {
    queue = queue.catch(() => {}).then(async () => {
        const state = await load();
        const result = change(state);
        await save(state);
        return { state, result };
    });
    return queue;
}

export async function tidy() {
    const state = await load();
    if (sweep(state)) await save(state);
    return state;
}

export function onChange(listener) {
    chrome.storage.onChanged.addListener((changes, area) => {
        if (area === "local" && changes[STATE_KEY]) listener(normalise(changes[STATE_KEY].newValue));
    });
}
