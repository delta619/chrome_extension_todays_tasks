// Runs as a classic content script, so it cannot import the shared modules and keeps its own small copy of the logic.
(async () => {
    if (window.top !== window || window.__ttWhisper) return;
    window.__ttWhisper = true;

    const STATE_KEY = "tt2";
    const SEEN_KEY = "tt2_seen";
    const QUIET_FOR = 20 * 60 * 1000;
    const STAY_FOR = 9000;
    const SHOWN = 3;
    const t = (key, arg) => chrome.i18n.getMessage(key, arg) || key;

    const site = location.hostname.toLowerCase().replace(/^www\./, "");
    const now = Date.now();
    const got = await chrome.storage.local.get([STATE_KEY, SEEN_KEY]);
    const state = got[STATE_KEY];
    if (!state?.settings?.whisper || state.settings.mutedSites?.includes(site)) return;

    const open = Object.values(state.tasks ?? {})
        .filter(task => task.site === site && !task.done && (task.laterUntil ?? 0) <= now)
        .sort((a, b) => a.order - b.order);
    if (!open.length) return;

    const seen = got[SEEN_KEY] ?? {};
    if (now - (seen[site] ?? 0) < QUIET_FOR) return;
    await chrome.storage.local.set({ [SEEN_KEY]: { ...seen, [site]: now } });

    const host = document.createElement("div");
    host.style.cssText = "all:initial;position:fixed;z-index:2147483647;bottom:20px;inset-inline-end:20px;";
    const root = host.attachShadow({ mode: "closed" });
    const dir = chrome.i18n.getMessage("@@bidi_dir") || "ltr";

    const style = document.createElement("style");
    style.textContent = `
        :host { all: initial; }
        .card {
            font: 13px/1.45 -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Noto Sans", sans-serif;
            width: 280px; box-sizing: border-box; padding: 14px 14px 10px;
            background: #ffffff; color: #1f2333; border: 1px solid #e3e5ee; border-radius: 14px;
            box-shadow: 0 12px 32px rgba(20, 22, 40, .18);
            animation: rise .28s cubic-bezier(.2, .8, .2, 1);
        }
        .card.leaving { opacity: 0; transform: translateY(8px); transition: opacity .25s, transform .25s; }
        @keyframes rise { from { opacity: 0; transform: translateY(10px); } }
        h2 { margin: 0 0 8px; font-size: 11px; font-weight: 600; letter-spacing: .02em; color: #6b7088; }
        label { display: flex; gap: 9px; align-items: flex-start; padding: 4px 0; cursor: pointer; }
        input {
            appearance: none; margin: 1px 0 0; width: 17px; height: 17px; flex: none; cursor: pointer;
            border: 1.6px solid #9a9eb5; border-radius: 50%; transition: background .15s, border-color .15s;
        }
        input:hover { border-color: #4f46e5; }
        input:checked {
            border-color: #1f9d6b;
            background: #1f9d6b url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16' fill='none' stroke='white' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M4 8.5l2.5 2.5L12 5.5'/%3E%3C/svg%3E") center / 100% no-repeat;
        }
        input:focus-visible { outline: 2px solid #4f46e5; outline-offset: 2px; }
        span { overflow-wrap: anywhere; }
        label.done span { text-decoration: line-through; color: #9a9eb5; }
        .more { margin: 2px 0 0; padding-inline-start: 24px; font-size: 12px; color: #6b7088; }
        .row { display: flex; justify-content: space-between; gap: 8px; margin-top: 8px; }
        button {
            font: inherit; font-size: 12px; padding: 5px 9px; border-radius: 8px; border: 0; cursor: pointer;
            background: transparent; color: #6b7088;
        }
        button:hover, button:focus-visible { background: #f1f2f8; color: #1f2333; outline: none; }
        button.main { color: #4f46e5; font-weight: 600; }
        @media (prefers-color-scheme: dark) {
            .card { background: #1d1f2b; color: #e9eaf2; border-color: #33364a; box-shadow: 0 12px 32px rgba(0, 0, 0, .5); }
            h2, .more, button { color: #a2a6bd; }
            label.done span { color: #6d7189; }
            button:hover, button:focus-visible { background: #2a2d3e; color: #e9eaf2; }
            button.main { color: #a5a8ff; }
            input { border-color: #6d7189; }
            input:hover, input:focus-visible { border-color: #9a9dff; outline-color: #9a9dff; }
            input:checked { border-color: #4fd1a0; background-color: #4fd1a0; }
        }
        @media (prefers-reduced-motion: reduce) { .card, .card.leaving { animation: none; transition: none; } }
    `;

    const card = document.createElement("div");
    card.className = "card";
    card.dir = dir;
    card.setAttribute("role", "status");

    const title = document.createElement("h2");
    title.textContent = t("whisperTitle");
    card.append(title);

    for (const task of open.slice(0, SHOWN)) {
        const row = document.createElement("label");
        const box = document.createElement("input");
        const text = document.createElement("span");
        box.type = "checkbox";
        text.textContent = task.text;
        box.addEventListener("change", () => {
            row.classList.toggle("done", box.checked);
            setDone(task.id, box.checked);
        });
        row.append(box, text);
        card.append(row);
    }

    if (open.length > SHOWN) {
        const more = document.createElement("p");
        more.className = "more";
        more.textContent = t("whisperMore", String(open.length - SHOWN));
        card.append(more);
    }

    const row = document.createElement("div");
    row.className = "row";
    const mute = document.createElement("button");
    const ok = document.createElement("button");
    mute.textContent = t("whisperMute");
    ok.textContent = t("whisperGotIt");
    ok.className = "main";
    row.append(mute, ok);
    card.append(row);

    root.append(style, card);
    document.documentElement.append(host);

    let timer = setTimeout(leave, STAY_FOR);
    card.addEventListener("pointerenter", () => clearTimeout(timer));
    card.addEventListener("focusin", () => clearTimeout(timer));
    card.addEventListener("pointerleave", () => { timer = setTimeout(leave, 4000); });
    ok.addEventListener("click", leave);
    mute.addEventListener("click", async () => {
        await change(current => {
            const muted = new Set(current.settings.mutedSites ?? []);
            muted.add(site);
            current.settings.mutedSites = [...muted];
            current.settings.updatedAt = Date.now();
        });
        leave();
    });

    function leave() {
        clearTimeout(timer);
        card.classList.add("leaving");
        setTimeout(() => host.remove(), 260);
    }

    function setDone(id, done) {
        return change(current => {
            const task = current.tasks?.[id];
            if (!task) return;
            const at = Date.now();
            Object.assign(task, { done, doneAt: done ? at : 0, laterUntil: 0, updatedAt: at });
        });
    }

    async function change(apply) {
        const current = (await chrome.storage.local.get(STATE_KEY))[STATE_KEY];
        if (!current) return;
        apply(current);
        await chrome.storage.local.set({ [STATE_KEY]: current });
    }
})();
