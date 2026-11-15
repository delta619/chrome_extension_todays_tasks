import {
    addTask, bringBack, editText, isV1, merge, migrateV1, moveToTop, normalise, parseQuickAdd,
    removeTask, restoreTask, setDone, setLater, siteFromUrl, sites, tasksForSite,
} from "../core/model.js";
import { load, onChange, tidy, update } from "../core/store.js";
import { SYNC_KEY, syncInfo, turnOff, turnOn } from "../core/sync.js";

const PAGES = ["http://*/*", "https://*/*"];
const $ = id => document.getElementById(id);
const t = (key, ...subs) => chrome.i18n.getMessage(key, subs) || key;

const ICONS = {
    settings: '<svg viewBox="0 0 20 20"><path d="M4 6h7M15 6h1M4 14h1M9 14h7"/><circle cx="13" cy="6" r="2"/><circle cx="7" cy="14" r="2"/></svg>',
    back: '<svg viewBox="0 0 20 20"><path d="M12 5l-5 5 5 5"/></svg>',
    add: '<svg viewBox="0 0 20 20"><path d="M10 4v12M4 10h12"/></svg>',
    first: '<svg viewBox="0 0 20 20"><path d="M5 4h10M10 16V8M6 11l4-4 4 4"/></svg>',
    later: '<svg viewBox="0 0 20 20"><path d="M15.5 12.5A6.5 6.5 0 0 1 7.5 4.5a6.5 6.5 0 1 0 8 8z"/></svg>',
    bringBack: '<svg viewBox="0 0 20 20"><path d="M7 5L3 9l4 4M3 9h9a5 5 0 0 1 0 10h-1" transform="translate(0 -2)"/></svg>',
    remove: '<svg viewBox="0 0 20 20"><path d="M5 5l10 10M15 5L5 15"/></svg>',
    open: '<svg viewBox="0 0 20 20"><path d="M11 4h5v5M16 4l-7 7M14 12v4H4V6h4"/></svg>',
    tick: '<svg viewBox="0 0 48 48"><circle cx="24" cy="24" r="20"/><path d="M15 25l6 6 12-13"/></svg>',
};

const list = $("list");
const input = $("new_task");
const toast = $("toast");

let state = null;
let sync = { enabled: false, status: "off" };
let site = null;
let view = "here";
let undo = null;
let toastTimer = null;
let justCleared = false;
let editing = false;

function el(tag, props = {}, ...children) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(props)) {
        if (key === "class") node.className = value;
        else if (key === "html") node.innerHTML = value;
        else if (key === "data") Object.assign(node.dataset, value);
        else if (value !== undefined && value !== false) node.setAttribute(key, value === true ? "" : value);
    }
    node.append(...children.filter(child => child !== null && child !== undefined));
    return node;
}

function localise() {
    document.documentElement.lang = chrome.i18n.getUILanguage();
    document.documentElement.dir = t("@@bidi_dir") === "rtl" ? "rtl" : "ltr";
    for (const node of document.querySelectorAll("[data-i18n]")) node.textContent = t(node.dataset.i18n);
    for (const node of document.querySelectorAll("[data-i18n-title]")) {
        const label = t(node.dataset.i18nTitle);
        node.title = label;
        node.setAttribute("aria-label", label);
    }
    $("settings_btn").innerHTML = ICONS.settings;
    $("settings_back").innerHTML = ICONS.back;
    $("add_btn").innerHTML = ICONS.add;
}

function hue(text) {
    let h = 0;
    for (const ch of text) h = (h * 31 + ch.codePointAt(0)) % 360;
    return h;
}

function paintAvatar(node, name) {
    node.textContent = [...name][0]?.toUpperCase() ?? "";
    node.style.setProperty("--hue", hue(name));
}

function actionButton(act, label) {
    return el("button", { class: "icon-btn act", type: "button", title: label, "aria-label": label, data: { act }, html: ICONS[act] });
}

function taskRow(task, kind) {
    const check = el("input", { type: "checkbox", class: "check", "aria-label": task.text, checked: task.done });
    const text = el("span", { class: "text", tabindex: "0", title: t("actEdit") }, task.text);
    const acts = el("div", { class: "acts" });
    if (kind === "open") acts.append(actionButton("first", t("actFirst")), actionButton("later", t("actLater")));
    if (kind === "later") acts.append(actionButton("bringBack", t("actBringBack")));
    acts.append(actionButton("remove", t("actDelete")));
    return el("div", { class: `task ${kind}`, data: { id: task.id } }, check, text, acts);
}

function fold(key, label, rows) {
    if (!rows.length) return null;
    const summary = el("summary", {}, label, el("span", { class: "count" }, String(rows.length)));
    return el("details", { class: "fold", data: { fold: key } }, summary, ...rows);
}

function message(text, celebrate) {
    const tick = celebrate ? el("div", { class: "tick", "aria-hidden": "true", html: ICONS.tick }) : null;
    return el("div", { class: "empty" + (celebrate ? " celebrate" : "") }, tick, el("p", {}, text));
}

function hereNodes() {
    const { open, later, done } = tasksForSite(state, site);
    const nodes = open.map((task, i) => {
        const row = taskRow(task, "open");
        if (i === 0 && open.length > 1) row.classList.add("lead");
        return row;
    });
    if (!open.length) nodes.push(done.length ? message(t("allDoneHere"), justCleared) : message(t("emptyHere")));
    nodes.push(fold("later", t("tuckedAway"), later.map(task => taskRow(task, "later"))));
    nodes.push(fold("done", t("doneToday"), done.map(task => taskRow(task, "done"))));
    return nodes;
}

function allNodes() {
    const groups = [];
    for (const entry of sites(state)) {
        const { open, later } = tasksForSite(state, entry.site);
        if (!open.length && !later.length) continue;
        const avatar = el("span", { class: "avatar small", "aria-hidden": "true" });
        paintAvatar(avatar, entry.site);
        const label = t("actOpenSite", entry.site);
        const head = el("button", { class: "group-head", type: "button", title: label, "aria-label": label, data: { open: entry.site } },
            avatar, el("span", { class: "site-name" }, entry.site), el("span", { class: "go", html: ICONS.open }));
        groups.push(el("section", { class: "group" + (entry.site === site ? " current" : "") },
            head,
            ...open.map(task => taskRow(task, "open")),
            ...later.map(task => taskRow(task, "later"))));
    }
    return groups.length ? groups : [message(t("emptyEverywhere"))];
}

function render() {
    if (!state || editing) return;
    const root = document.documentElement;
    root.dataset.theme = state.settings.theme;
    root.dataset.size = state.settings.textSize;

    const openFolds = new Set([...list.querySelectorAll("details[open]")].map(d => d.dataset.fold));
    const focus = focusKey();

    const here = view === "here";
    $("tab_here").setAttribute("aria-selected", String(here));
    $("tab_all").setAttribute("aria-selected", String(!here));
    $("tab_here").disabled = !site;
    $("site_name").textContent = here ? site : t("tabEverywhere");
    $("avatar").hidden = !here;
    if (here) paintAvatar($("avatar"), site);
    input.placeholder = here ? t("inputPlaceholder") : t("inputPlaceholderAll");
    $("notice").hidden = Boolean(site);
    $("notice").textContent = site ? "" : t("noSite");

    list.replaceChildren(...(here ? hereNodes() : allNodes()).filter(Boolean));
    for (const d of list.querySelectorAll("details")) d.open = openFolds.has(d.dataset.fold);
    restoreFocus(focus);
    justCleared = false;
    renderSettings();
    renderSync();
}

function focusKey() {
    const active = document.activeElement;
    const row = active?.closest?.(".task");
    if (!row) return null;
    return { id: row.dataset.id, act: active.dataset.act, check: active.classList.contains("check") };
}

function restoreFocus(key) {
    if (!key) return;
    const row = list.querySelector(`.task[data-id="${key.id}"]`);
    if (!row) return input.focus();
    const target = key.check ? row.querySelector(".check")
        : key.act ? row.querySelector(`[data-act="${key.act}"]`) ?? row.querySelector(".check")
        : row.querySelector(".text");
    target?.focus();
}

function renderSettings() {
    $("whisper_toggle").setAttribute("aria-checked", String(state.settings.whisper));
    for (const button of $("theme_choice").children) button.setAttribute("aria-pressed", String(button.dataset.value === state.settings.theme));
    for (const button of $("size_choice").children) button.setAttribute("aria-pressed", String(button.dataset.value === state.settings.textSize));

    const muted = state.settings.mutedSites;
    $("muted").hidden = !muted.length;
    $("muted").replaceChildren(
        el("span", { class: "chips-label" }, t("mutedOn")),
        ...muted.map(name => el("button", { class: "chip", type: "button", title: t("actDelete"), data: { unmute: name } }, name, el("span", { html: ICONS.remove }))));
}

function renderSync() {
    const text = {
        off: t("syncOff"), ok: t("syncOn"), syncing: t("syncing"), offline: t("syncOffline"), error: t("syncError"),
    }[sync.enabled ? sync.status : "off"] ?? t("syncOff");
    $("sync_status").textContent = text;
    $("sync_status").dataset.status = sync.enabled ? sync.status : "off";
    $("sync_toggle").setAttribute("aria-checked", String(sync.enabled));
    $("sync_help").textContent = sync.enabled && sync.status === "error" ? t("syncError") : t("setSyncHelp");
}

async function mutate(change) {
    const { state: next, result } = await update(change);
    state = next;
    render();
    return result;
}

function setSetting(patch) {
    return mutate(s => Object.assign(s.settings, patch, { updatedAt: Date.now() }));
}

function showToast(text, undoAction) {
    undo = undoAction ?? null;
    $("toast_text").textContent = text;
    $("toast_undo").hidden = !undo;
    toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toast.hidden = true; undo = null; }, 6000);
}

async function runUndo() {
    if (!undo) return;
    const action = undo;
    undo = null;
    toast.hidden = true;
    await mutate(action);
}

async function addFromInput() {
    const raw = input.value;
    const parsed = parseQuickAdd(raw, sites(state).map(entry => entry.site), view === "here" ? site : null);
    if (!parsed.text) return;
    if (!parsed.site) {
        input.classList.remove("nudge");
        void input.offsetWidth;
        input.classList.add("nudge");
        showToast(t("inputPlaceholderAll"));
        return;
    }
    input.value = "";
    await mutate(s => addTask(s, parsed));
    if (parsed.site !== site || view !== "here") showToast(t("toastSavedFor", parsed.site));
    input.focus();
}

async function toggle(id, done) {
    const before = tasksForSite(state, state.tasks[id]?.site).open.length;
    if (done && before === 1 && state.tasks[id]?.site === site) justCleared = true;
    await mutate(s => setDone(s, id, done));
}

async function act(id, name) {
    const task = state.tasks[id];
    if (!task) return;
    if (name === "first") await mutate(s => moveToTop(s, id));
    if (name === "bringBack") await mutate(s => bringBack(s, id));
    if (name === "later") {
        await mutate(s => setLater(s, id));
        showToast(t("toastLater"), s => bringBack(s, id));
    }
    if (name === "remove") {
        const copy = { ...task };
        await mutate(s => removeTask(s, id));
        showToast(t("toastRemoved"), s => restoreTask(s, copy));
    }
}

function startEdit(textNode) {
    const row = textNode.closest(".task");
    const task = state.tasks[row.dataset.id];
    if (!task || editing) return;
    editing = true;
    const box = el("input", { type: "text", class: "edit", "aria-label": t("actEdit") });
    box.value = task.text;
    textNode.replaceWith(box);
    box.focus();
    box.select();

    let finished = false;
    const finish = async keep => {
        if (finished) return;
        finished = true;
        editing = false;
        if (keep && box.value.trim() && box.value.trim() !== task.text) await mutate(s => editText(s, task.id, box.value));
        else render();
        list.querySelector(`.task[data-id="${task.id}"] .text`)?.focus();
    };
    box.addEventListener("keydown", e => {
        if (e.key === "Enter") { e.preventDefault(); finish(true); }
        if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); finish(false); }
    });
    box.addEventListener("blur", () => finish(true));
}

async function toggleWhisper() {
    if (state.settings.whisper) {
        await setSetting({ whisper: false });
        chrome.permissions.remove({ origins: PAGES }).catch(() => {});
        return;
    }
    const granted = await chrome.permissions.request({ origins: PAGES }).catch(() => false);
    if (granted) await setSetting({ whisper: true });
}

async function toggleSync() {
    try {
        if (sync.enabled) await turnOff();
        else await turnOn();
    } catch {
        showToast(t("syncError"));
    }
    sync = await syncInfo();
    renderSync();
}

function exportData() {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
    const link = el("a", { href: URL.createObjectURL(blob), download: `todays-tasks-${new Date().toLocaleDateString("sv")}.json` });
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

async function importData(file) {
    try {
        const data = JSON.parse(await file.text());
        const incoming = data?.v === 2 ? normalise(data) : isV1(data) ? migrateV1(data) : null;
        if (!incoming) throw new Error("unknown format");
        await mutate(s => Object.assign(s, merge(s, incoming)));
        showToast(t("importDone"));
    } catch {
        showToast(t("importBad"));
    }
}

function openSettings(open) {
    $("settings").hidden = !open;
    (open ? $("settings_back") : input).focus();
}

function wire() {
    $("add_form").addEventListener("submit", e => { e.preventDefault(); addFromInput(); });
    $("tab_here").addEventListener("click", () => { view = "here"; render(); input.focus(); });
    $("tab_all").addEventListener("click", () => { view = "all"; render(); input.focus(); });
    $("settings_btn").addEventListener("click", () => openSettings(true));
    $("settings_back").addEventListener("click", () => openSettings(false));
    $("sync_status").addEventListener("click", () => openSettings(true));
    $("toast_undo").addEventListener("click", runUndo);

    list.addEventListener("change", e => {
        if (e.target.classList.contains("check")) toggle(e.target.closest(".task").dataset.id, e.target.checked);
    });
    list.addEventListener("click", e => {
        const button = e.target.closest("[data-act]");
        if (button) return act(button.closest(".task").dataset.id, button.dataset.act);
        const head = e.target.closest("[data-open]");
        if (head) chrome.tabs.create({ url: `https://${head.dataset.open}` });
    });
    list.addEventListener("dblclick", e => { if (e.target.classList.contains("text")) startEdit(e.target); });
    list.addEventListener("keydown", e => {
        if (!e.target.classList.contains("text")) return;
        if (e.key === "Enter" || e.key === "F2") { e.preventDefault(); startEdit(e.target); }
        if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); act(e.target.closest(".task").dataset.id, "remove"); }
    });

    document.addEventListener("keydown", e => {
        if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z" && undo && !editing && document.activeElement !== input) {
            e.preventDefault();
            runUndo();
        }
        if (e.key === "Escape" && !$("settings").hidden) { e.preventDefault(); openSettings(false); }
    });

    $("whisper_toggle").addEventListener("click", toggleWhisper);
    $("sync_toggle").addEventListener("click", toggleSync);
    $("theme_choice").addEventListener("click", e => { if (e.target.dataset.value) setSetting({ theme: e.target.dataset.value }); });
    $("size_choice").addEventListener("click", e => { if (e.target.dataset.value) setSetting({ textSize: e.target.dataset.value }); });
    $("muted").addEventListener("click", e => {
        const chip = e.target.closest("[data-unmute]");
        if (chip) setSetting({ mutedSites: state.settings.mutedSites.filter(name => name !== chip.dataset.unmute) });
    });
    $("export_btn").addEventListener("click", exportData);
    $("import_btn").addEventListener("click", () => $("import_file").click());
    $("import_file").addEventListener("change", e => { if (e.target.files[0]) importData(e.target.files[0]); e.target.value = ""; });

    onChange(next => { state = next; render(); });
    chrome.storage.onChanged.addListener((changes, area) => {
        if (area === "local" && changes[SYNC_KEY]) { sync = { ...sync, ...changes[SYNC_KEY].newValue }; renderSync(); }
    });
}

async function showShortcut() {
    const commands = await chrome.commands?.getAll?.() ?? [];
    const key = commands.find(c => c.name === "_execute_action")?.shortcut;
    $("shortcut").textContent = key ? t("shortcutHint", key) : "";
}

async function init() {
    localise();
    wire();
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    site = siteFromUrl(tab?.url);
    view = site ? "here" : "all";
    [state, sync] = await Promise.all([tidy(), syncInfo()]);
    render();
    input.focus();
    showShortcut();
    chrome.runtime.sendMessage({ type: "sync" }).catch(() => {});
}

init();
