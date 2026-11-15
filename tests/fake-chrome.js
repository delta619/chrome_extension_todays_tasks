export function fakeChrome(initial = {}) {
    let data = structuredClone(initial);
    const listeners = [];
    const pick = keys => {
        if (keys === null || keys === undefined) return structuredClone(data);
        const names = typeof keys === "string" ? [keys] : keys;
        return structuredClone(Object.fromEntries(names.filter(k => k in data).map(k => [k, data[k]])));
    };
    return {
        storage: {
            local: {
                get: async keys => pick(keys),
                set: async items => {
                    const changes = {};
                    for (const [key, value] of Object.entries(items)) {
                        changes[key] = { oldValue: data[key], newValue: structuredClone(value) };
                        data[key] = structuredClone(value);
                    }
                    for (const listener of listeners) listener(changes, "local");
                },
                remove: async keys => { for (const key of [keys].flat()) delete data[key]; },
            },
            onChanged: { addListener: listener => listeners.push(listener) },
        },
    };
}
