import test from "node:test";
import assert from "node:assert/strict";
import { fakeChrome } from "./fake-chrome.js";

test("first run after upgrading converts v1 data once and keeps a backup", async () => {
    globalThis.chrome = fakeChrome({
        "www.github.com": [{ val: "Review PR #42", done: false, updatedAt: 100 }],
        "youtube.com": [{ val: "Watch the talk", done: true, updatedAt: 100 }],
    });
    const { load } = await import("../src/core/store.js");

    const state = await load();
    assert.deepEqual(Object.values(state.tasks).map(t => `${t.site}:${t.text}`).sort(), ["github.com:Review PR #42", "youtube.com:Watch the talk"]);

    const stored = await chrome.storage.local.get(null);
    assert.deepEqual(Object.keys(stored).sort(), ["tt1_backup", "tt2"]);
    assert.ok(stored.tt1_backup["www.github.com"]);
    assert.deepEqual(await load(), state);
});

test("update applies changes in order", async () => {
    globalThis.chrome = fakeChrome({});
    const { update, load } = await import("../src/core/store.js");
    const { addTask } = await import("../src/core/model.js");

    await Promise.all(["a", "b", "c"].map(text => update(state => addTask(state, { text, site: "a.com" }))));
    assert.equal(Object.keys((await load()).tasks).length, 3);
});
