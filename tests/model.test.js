import test from "node:test";
import assert from "node:assert/strict";
import {
    MAX_LEN, addTask, bringBack, emptyState, merge, migrateV1, moveToTop, openCount, parseQuickAdd,
    removeTask, restoreTask, sameState, setDone, setLater, siteFromUrl, sites, sweep, tasksForSite,
} from "../src/core/model.js";

const NOON = new Date(2026, 10, 16, 12).getTime();
const DAY = 86_400_000;

test("siteFromUrl keeps only web pages and drops www", () => {
    assert.equal(siteFromUrl("https://www.GitHub.com/a/b?c#d"), "github.com");
    assert.equal(siteFromUrl("http://docs.google.com/x"), "docs.google.com");
    assert.equal(siteFromUrl("chrome://extensions"), null);
    assert.equal(siteFromUrl("about:blank"), null);
    assert.equal(siteFromUrl(undefined), null);
});

test("addTask cleans text and rejects empty input", () => {
    const state = emptyState();
    assert.equal(addTask(state, { text: "   ", site: "a.com" }), null);
    assert.equal(addTask(state, { text: "x", site: "" }), null);
    const task = addTask(state, { text: "  review \n PR  ", site: "www.GitHub.com", now: NOON });
    assert.equal(task.text, "review PR");
    assert.equal(task.site, "github.com");
    assert.equal(addTask(state, { text: "y".repeat(500), site: "a.com" }).text.length, MAX_LEN);
    const long = addTask(state, { text: "word ".repeat(100), site: "a.com" }).text;
    assert.ok(long.length <= MAX_LEN && long.endsWith("word…"), long.slice(-12));
});

test("tasks sort into open, later and done", () => {
    const state = emptyState();
    const a = addTask(state, { text: "a", site: "a.com", now: NOON });
    const b = addTask(state, { text: "b", site: "a.com", now: NOON + 1 });
    const c = addTask(state, { text: "c", site: "a.com", now: NOON + 2 });
    addTask(state, { text: "other", site: "b.com", now: NOON + 3 });

    setDone(state, a.id, true, NOON + 10);
    setLater(state, b.id, NOON + 10);

    const view = tasksForSite(state, "a.com", NOON + 20);
    assert.deepEqual(view.open.map(t => t.text), ["c"]);
    assert.deepEqual(view.later.map(t => t.text), ["b"]);
    assert.deepEqual(view.done.map(t => t.text), ["a"]);
    assert.equal(openCount(state, "a.com", NOON + 20), 1);
    assert.equal(c.done, false);
});

test("a task set aside comes back the next day or when brought back", () => {
    const state = emptyState();
    const a = addTask(state, { text: "a", site: "a.com", now: NOON });
    setLater(state, a.id, NOON);
    assert.equal(openCount(state, "a.com", NOON + 1000), 0);
    assert.equal(openCount(state, "a.com", NOON + DAY), 1);
    bringBack(state, a.id, NOON + 5);
    assert.equal(openCount(state, "a.com", NOON + 1000), 1);
});

test("moveToTop puts a task first on its site", () => {
    const state = emptyState();
    addTask(state, { text: "a", site: "a.com", now: NOON });
    const b = addTask(state, { text: "b", site: "a.com", now: NOON + 1 });
    moveToTop(state, b.id, NOON + 2);
    assert.deepEqual(tasksForSite(state, "a.com", NOON + 3).open.map(t => t.text), ["b", "a"]);
});

test("remove can be undone", () => {
    const state = emptyState();
    const a = addTask(state, { text: "a", site: "a.com", now: NOON });
    const copy = { ...removeTask(state, a.id, NOON + 1) };
    assert.equal(openCount(state, "a.com", NOON + 2), 0);
    restoreTask(state, copy, NOON + 3);
    assert.equal(openCount(state, "a.com", NOON + 4), 1);
    assert.equal(state.gone[a.id], undefined);
});

test("sweep clears tasks finished before today and keeps today's", () => {
    const state = emptyState();
    const old = addTask(state, { text: "old", site: "a.com", now: NOON - DAY });
    const fresh = addTask(state, { text: "fresh", site: "a.com", now: NOON });
    const open = addTask(state, { text: "open", site: "a.com", now: NOON - 5 * DAY });
    setDone(state, old.id, true, NOON - DAY);
    setDone(state, fresh.id, true, NOON);

    assert.equal(sweep(state, NOON + 1), true);
    assert.deepEqual(Object.keys(state.tasks).sort(), [fresh.id, open.id].sort());
    assert.ok(state.gone[old.id]);
    assert.equal(sweep(state, NOON + 2), false);
    sweep(state, NOON + 40 * DAY);
    assert.equal(state.gone[old.id], undefined);
});

test("sites lists the busiest site first", () => {
    const state = emptyState();
    addTask(state, { text: "1", site: "b.com", now: NOON });
    addTask(state, { text: "1", site: "a.com", now: NOON });
    addTask(state, { text: "2", site: "a.com", now: NOON });
    assert.deepEqual(sites(state, NOON + 1).map(s => [s.site, s.open]), [["a.com", 2], ["b.com", 1]]);
});

test("quick add understands @site", () => {
    const known = ["github.com", "docs.google.com", "youtube.com"];
    assert.deepEqual(parseQuickAdd("buy milk", known, "a.com"), { text: "buy milk", site: "a.com" });
    assert.deepEqual(parseQuickAdd("@github review PR", known, "a.com"), { text: "review PR", site: "github.com" });
    assert.deepEqual(parseQuickAdd("@docs fix intro", known, "a.com"), { text: "fix intro", site: "docs.google.com" });
    assert.deepEqual(parseQuickAdd("@www.figma.com tidy frames", known, "a.com"), { text: "tidy frames", site: "figma.com" });
    assert.deepEqual(parseQuickAdd("@mum call back", known, "a.com"), { text: "@mum call back", site: "a.com" });
    assert.deepEqual(parseQuickAdd("@mum call back", known, null), { text: "@mum call back", site: null });
    assert.deepEqual(parseQuickAdd("@github", known, "a.com"), { text: "@github", site: "a.com" });
});

test("v1 data migrates, merging www and the Drive cache", () => {
    const raw = {
        "www.github.com": [{ val: "Review PR #42", done: false, updatedAt: 100 }],
        "github.com": [{ val: "Merge branch", done: true, updatedAt: 200 }],
        "__drive_cache__": { "figma.com": [{ val: "Tidy frames", done: false }], "github.com": [{ val: "Review PR #42", done: true, updatedAt: 300 }] },
        "unrelated": { some: "object" },
    };
    const state = migrateV1(raw, NOON);
    const github = tasksForSite(state, "github.com", NOON);
    assert.deepEqual(github.open.map(t => t.text), []);
    assert.deepEqual(github.done.map(t => t.text).sort(), ["Merge branch", "Review PR #42"]);
    assert.deepEqual(tasksForSite(state, "figma.com", NOON).open.map(t => t.text), ["Tidy frames"]);
});

test("two devices migrating the same v1 data do not double tasks", () => {
    const raw = { "github.com": [{ val: "Review PR #42", done: false, updatedAt: 100 }] };
    const merged = merge(migrateV1(raw, NOON), migrateV1(raw, NOON + 5000));
    assert.equal(Object.keys(merged.tasks).length, 1);
});

test("merge keeps the newest edit and respects deletions", () => {
    const base = emptyState();
    const a = addTask(base, { text: "a", site: "a.com", now: NOON });
    const b = addTask(base, { text: "b", site: "a.com", now: NOON });
    const left = structuredClone(base), right = structuredClone(base);

    setDone(left, a.id, true, NOON + 10);
    removeTask(right, b.id, NOON + 20);
    const c = addTask(right, { text: "c", site: "a.com", now: NOON + 30 });

    const merged = merge(left, right);
    assert.equal(merged.tasks[a.id].done, true);
    assert.equal(merged.tasks[b.id], undefined);
    assert.ok(merged.tasks[c.id]);
    assert.ok(sameState(merged, merge(right, left)));
    assert.ok(sameState(merged, merge(merged, left)));
});

test("a task edited after it was deleted elsewhere survives", () => {
    const base = emptyState();
    const a = addTask(base, { text: "a", site: "a.com", now: NOON });
    const left = structuredClone(base), right = structuredClone(base);
    removeTask(left, a.id, NOON + 10);
    setDone(right, a.id, true, NOON + 20);
    const merged = merge(left, right);
    assert.equal(merged.tasks[a.id].done, true);
    assert.equal(merged.gone[a.id], undefined);
});

test("merge takes the most recently changed settings", () => {
    const left = emptyState(), right = emptyState();
    Object.assign(left.settings, { theme: "dark", updatedAt: 5 });
    Object.assign(right.settings, { theme: "light", updatedAt: 9 });
    assert.equal(merge(left, right).settings.theme, "light");
    assert.equal(merge(right, left).settings.theme, "light");
});
