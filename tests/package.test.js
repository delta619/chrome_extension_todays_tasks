import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";

const read = path => JSON.parse(readFileSync(new URL(`../${path}`, import.meta.url), "utf8"));
const exists = path => existsSync(new URL(`../${path}`, import.meta.url));
const locales = readdirSync(new URL("../_locales", import.meta.url)).filter(name => !name.startsWith("."));
const english = read("_locales/en/messages.json");
const tokens = text => (text.match(/\$\d|%s/g) ?? []).sort().join(",");

test("every language has every message, with the same placeholders", () => {
    assert.ok(locales.length >= 12);
    for (const locale of locales) {
        const messages = read(`_locales/${locale}/messages.json`);
        assert.deepEqual(Object.keys(messages).sort(), Object.keys(english).sort(), locale);
        for (const [key, { message }] of Object.entries(messages)) {
            assert.ok(message.trim(), `${locale}.${key} is empty`);
            assert.equal(tokens(message), tokens(english[key].message), `${locale}.${key} placeholders`);
        }
        assert.ok(messages.extDescription.message.length <= 132, `${locale} description is too long for the store`);
    }
});

test("every message used in the code exists", () => {
    const sources = ["src/popup/popup.js", "src/popup/index.html", "src/content/whisper.js", "src/background.js"]
        .map(path => readFileSync(new URL(`../${path}`, import.meta.url), "utf8")).join("\n");
    const used = new Set([
        ...[...sources.matchAll(/\bt\("([A-Za-z]+)"/g)].map(m => m[1]),
        ...[...sources.matchAll(/getMessage\("([A-Za-z]+)"/g)].map(m => m[1]),
        ...[...sources.matchAll(/data-i18n(?:-title)?="([A-Za-z]+)"/g)].map(m => m[1]),
    ]);
    for (const key of used) assert.ok(english[key], `missing message: ${key}`);
    const unused = Object.keys(english).filter(key => !used.has(key) && !key.startsWith("ext"));
    assert.deepEqual(unused, []);
});

test("both manifests point at files that exist and differ only in name and icons", () => {
    const dev = read("manifest.json"), prod = read("manifest.prod.json");
    for (const manifest of [dev, prod]) {
        assert.ok(exists(manifest.background.service_worker));
        assert.ok(exists(manifest.action.default_popup));
        for (const icon of Object.values(manifest.icons)) assert.ok(exists(icon), icon);
        assert.ok(exists(`_locales/${manifest.default_locale}/messages.json`));
    }
    const strip = ({ name, icons, action, ...rest }) => ({ ...rest, popup: action.default_popup });
    assert.deepEqual(strip(dev), strip(prod));
});
