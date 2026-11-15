export const STATE_KEY = "tt2";
export const MAX_LEN = 280;
const DAY = 86_400_000;
const TOMBSTONE_TTL = 30 * DAY;

export const DEFAULT_SETTINGS = {
    whisper: false,
    theme: "auto",
    textSize: "m",
    mutedSites: [],
    updatedAt: 0,
};

export function emptyState() {
    return { v: 2, tasks: {}, gone: {}, settings: { ...DEFAULT_SETTINGS } };
}

export function normalise(state) {
    const s = state && typeof state === "object" ? state : {};
    return {
        v: 2,
        tasks: s.tasks && typeof s.tasks === "object" ? s.tasks : {},
        gone: s.gone && typeof s.gone === "object" ? s.gone : {},
        settings: { ...DEFAULT_SETTINGS, ...(s.settings ?? {}) },
    };
}

export function siteFromUrl(url) {
    try {
        const u = new URL(url);
        if (u.protocol !== "http:" && u.protocol !== "https:") return null;
        return cleanSite(u.hostname);
    } catch {
        return null;
    }
}

export function cleanSite(host) {
    return String(host ?? "").trim().toLowerCase().replace(/^www\./, "");
}

export function startOfDay(now) {
    const d = new Date(now);
    d.setHours(0, 0, 0, 0);
    return d.getTime();
}

export function newId() {
    return crypto.randomUUID().replace(/-/g, "").slice(0, 16);
}

export function cleanText(text) {
    const clean = String(text ?? "").replace(/\s+/g, " ").trim();
    if (clean.length <= MAX_LEN) return clean;
    const cut = clean.slice(0, MAX_LEN - 1);
    const space = cut.lastIndexOf(" ");
    return (space > MAX_LEN * 0.6 ? cut.slice(0, space) : cut).trimEnd() + "…";
}

export function addTask(state, { text, site, now = Date.now(), id = newId() }) {
    const clean = cleanText(text);
    const host = cleanSite(site);
    if (!clean || !host) return null;
    const task = {
        id,
        text: clean,
        site: host,
        done: false,
        doneAt: 0,
        laterUntil: 0,
        order: now,
        createdAt: now,
        updatedAt: now,
    };
    state.tasks[id] = task;
    return task;
}

function touch(state, id, now, change) {
    const task = state.tasks[id];
    if (!task) return null;
    Object.assign(task, change, { updatedAt: now });
    return task;
}

export function setDone(state, id, done, now = Date.now()) {
    return touch(state, id, now, { done, doneAt: done ? now : 0, laterUntil: 0 });
}

export function editText(state, id, text, now = Date.now()) {
    const clean = cleanText(text);
    return clean ? touch(state, id, now, { text: clean }) : null;
}

export function setLater(state, id, now = Date.now()) {
    return touch(state, id, now, { laterUntil: startOfDay(now) + DAY });
}

export function bringBack(state, id, now = Date.now()) {
    return touch(state, id, now, { laterUntil: 0 });
}

export function moveToTop(state, id, now = Date.now()) {
    const task = state.tasks[id];
    if (!task) return null;
    const lowest = Math.min(...Object.values(state.tasks).filter(t => t.site === task.site).map(t => t.order));
    return touch(state, id, now, { order: lowest - 1 });
}

export function removeTask(state, id, now = Date.now()) {
    const task = state.tasks[id];
    if (!task) return null;
    delete state.tasks[id];
    state.gone[id] = now;
    return task;
}

export function restoreTask(state, task, now = Date.now()) {
    delete state.gone[task.id];
    state.tasks[task.id] = { ...task, updatedAt: now };
    return state.tasks[task.id];
}

export function tasksForSite(state, site, now = Date.now()) {
    const all = Object.values(state.tasks).filter(t => t.site === site).sort((a, b) => a.order - b.order);
    return {
        open: all.filter(t => !t.done && t.laterUntil <= now),
        later: all.filter(t => !t.done && t.laterUntil > now),
        done: all.filter(t => t.done).sort((a, b) => b.doneAt - a.doneAt),
    };
}

export function openCount(state, site, now = Date.now()) {
    let n = 0;
    for (const t of Object.values(state.tasks)) if (t.site === site && !t.done && t.laterUntil <= now) n++;
    return n;
}

export function sites(state, now = Date.now()) {
    const bySite = new Map();
    for (const t of Object.values(state.tasks)) {
        const entry = bySite.get(t.site) ?? { site: t.site, open: 0, total: 0 };
        entry.total++;
        if (!t.done && t.laterUntil <= now) entry.open++;
        bySite.set(t.site, entry);
    }
    return [...bySite.values()].sort((a, b) => b.open - a.open || a.site.localeCompare(b.site));
}

export function sweep(state, now = Date.now()) {
    const today = startOfDay(now);
    let changed = false;
    for (const t of Object.values(state.tasks)) {
        if (t.done && t.doneAt < today) {
            removeTask(state, t.id, now);
            changed = true;
        }
    }
    for (const [id, at] of Object.entries(state.gone)) {
        if (now - at > TOMBSTONE_TTL) {
            delete state.gone[id];
            changed = true;
        }
    }
    return changed;
}

export function parseQuickAdd(input, knownSites, currentSite) {
    const text = cleanText(input);
    const match = text.match(/^@(\S+)\s+(.+)$/);
    if (!match) return { text, site: currentSite };
    const wanted = cleanSite(match[1]);
    const known = knownSites.find(s => s === wanted)
        ?? knownSites.find(s => s.startsWith(wanted))
        ?? knownSites.find(s => s.includes(wanted));
    if (known) return { text: match[2], site: known };
    if (/^[^\s.]+(\.[^\s.]+)+$/.test(wanted)) return { text: match[2], site: wanted };
    return { text, site: currentSite };
}

export function isV1(raw) {
    return Object.entries(raw ?? {}).some(([key, value]) => key !== STATE_KEY && isV1List(value));
}

function isV1List(value) {
    return Array.isArray(value) && value.every(t => t && typeof t.val === "string");
}

function v1Tasks(raw) {
    const out = [];
    for (const [key, value] of Object.entries(raw ?? {})) {
        if (isV1List(value)) out.push([key, value]);
        else if (key === "__drive_cache__" && value && typeof value === "object") out.push(...v1Tasks(value));
    }
    return out;
}

// v1 had no ids and matched tasks by text, so the id is derived from site and text to keep
// two devices that migrate separately from doubling every task when they next sync.
export function migrateV1(raw, now = Date.now()) {
    const state = emptyState();
    let order = now - 1_000_000;
    for (const [domain, list] of v1Tasks(raw)) {
        const site = cleanSite(domain);
        if (!site) continue;
        for (const old of list) {
            const text = cleanText(old.val);
            if (!text) continue;
            const id = "v1" + hash(site + "\n" + text);
            const at = old.updatedAt ?? now;
            const existing = state.tasks[id];
            if (existing && existing.updatedAt >= at) continue;
            state.tasks[id] = {
                id, text, site,
                done: Boolean(old.done),
                doneAt: old.done ? now : 0,
                laterUntil: 0,
                order: existing?.order ?? order++,
                createdAt: at,
                updatedAt: at,
            };
        }
    }
    return state;
}

function hash(text) {
    let a = 0x811c9dc5, b = 0x1b873593;
    for (let i = 0; i < text.length; i++) {
        const c = text.charCodeAt(i);
        a = Math.imul(a ^ c, 0x01000193);
        b = Math.imul(b ^ c, 0x85ebca6b) ^ (b >>> 13);
    }
    return (a >>> 0).toString(36) + (b >>> 0).toString(36);
}

export function merge(a, b) {
    const left = normalise(a), right = normalise(b);
    const out = emptyState();

    for (const side of [left, right]) {
        for (const [id, at] of Object.entries(side.gone)) out.gone[id] = Math.max(out.gone[id] ?? 0, at);
    }
    for (const side of [left, right]) {
        for (const task of Object.values(side.tasks)) {
            const current = out.tasks[task.id];
            if (!current || task.updatedAt > current.updatedAt) out.tasks[task.id] = task;
        }
    }
    for (const [id, at] of Object.entries(out.gone)) {
        const task = out.tasks[id];
        if (!task) continue;
        if (task.updatedAt > at) delete out.gone[id];
        else delete out.tasks[id];
    }
    out.settings = (right.settings.updatedAt > left.settings.updatedAt ? right : left).settings;
    return out;
}

export function stable(value) {
    if (Array.isArray(value)) return "[" + value.map(stable).join(",") + "]";
    if (value && typeof value === "object") {
        return "{" + Object.keys(value).sort().map(k => JSON.stringify(k) + ":" + stable(value[k])).join(",") + "}";
    }
    return JSON.stringify(value);
}

export function sameState(a, b) {
    return stable(normalise(a)) === stable(normalise(b));
}
