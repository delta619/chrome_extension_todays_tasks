import { emptyState, merge, migrateV1, normalise, sameState } from "./model.js";
import { load, save } from "./store.js";

export const SYNC_KEY = "tt2_sync";
const FILE_V2 = "todays-tasks.v2.json";
const FILE_V1 = "tasks.json";
const API = "https://www.googleapis.com";

export async function syncInfo() {
    const got = await chrome.storage.local.get(SYNC_KEY);
    return { enabled: false, status: "off", at: 0, ...(got[SYNC_KEY] ?? {}) };
}

async function setInfo(patch) {
    const info = { ...(await syncInfo()), ...patch };
    await chrome.storage.local.set({ [SYNC_KEY]: info });
    return info;
}

export function getToken(interactive) {
    return new Promise((resolve, reject) => {
        chrome.identity.getAuthToken({ interactive }, token => {
            if (chrome.runtime.lastError || !token) reject(new Error(chrome.runtime.lastError?.message ?? "no token"));
            else resolve(token);
        });
    });
}

async function request(url, options = {}) {
    const send = token => fetch(url, { ...options, headers: { Authorization: `Bearer ${token}`, ...options.headers } });
    let token = await getToken(false);
    let res = await send(token);
    if (res.status === 401) {
        await chrome.identity.removeCachedAuthToken({ token });
        token = await getToken(false);
        res = await send(token);
    }
    if (!res.ok) throw new Error(`drive ${res.status}`);
    return res;
}

async function findFile(name) {
    const query = encodeURIComponent(`name='${name}'`);
    const res = await request(`${API}/drive/v3/files?spaces=appDataFolder&q=${query}&fields=files(id)`);
    return (await res.json()).files?.[0]?.id ?? null;
}

async function readFile(id) {
    return (await request(`${API}/drive/v3/files/${id}?alt=media`)).json();
}

async function writeFile(id, data) {
    const body = JSON.stringify(data);
    if (id) {
        await request(`${API}/upload/drive/v3/files/${id}?uploadType=media`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body,
        });
        return;
    }
    const form = new FormData();
    form.append("metadata", new Blob([JSON.stringify({ name: FILE_V2, parents: ["appDataFolder"] })], { type: "application/json" }));
    form.append("file", new Blob([body], { type: "application/json" }));
    await request(`${API}/upload/drive/v3/files?uploadType=multipart`, { method: "POST", body: form });
}

async function readRemote() {
    const id = await findFile(FILE_V2);
    if (id) return { id, state: normalise(await readFile(id)) };
    // The v1 file is left in place so a device still on v1 keeps working.
    const oldId = await findFile(FILE_V1);
    return { id: null, state: oldId ? migrateV1(await readFile(oldId)) : emptyState() };
}

let running = null;

export function syncNow() {
    running ??= run().finally(() => { running = null; });
    return running;
}

async function run() {
    const info = await syncInfo();
    if (!info.enabled) return info;
    if (!navigator.onLine) return setInfo({ status: "offline" });

    await setInfo({ status: "syncing" });
    try {
        const remote = await readRemote();
        const local = await load();
        const merged = merge(local, remote.state);
        if (!remote.id || !sameState(merged, remote.state)) await writeFile(remote.id, merged);
        if (!sameState(merged, await load())) await save(merge(await load(), merged));
        return setInfo({ status: "ok", at: Date.now() });
    } catch (error) {
        return setInfo({ status: "error", error: String(error?.message ?? error) });
    }
}

export async function turnOn() {
    await getToken(true);
    await setInfo({ enabled: true, status: "syncing" });
}

export async function turnOff() {
    const token = await getToken(false).catch(() => null);
    if (token) {
        await chrome.identity.removeCachedAuthToken({ token });
        await fetch(`https://accounts.google.com/o/oauth2/revoke?token=${token}`).catch(() => {});
    }
    await setInfo({ enabled: false, status: "off" });
}
