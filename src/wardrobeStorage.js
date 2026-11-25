// File-backed wardrobe images. Adapters keep the migration testable without ST or a DOM.
export const WARDROBE_IMAGE_FOLDER = 'silly_wardrobe';
const PREFIX = `/user/images/${WARDROBE_IMAGE_FOLDER}/`;

export function collectWardrobeImageEntries(settings) {
    const entries = [], seen = new Set();
    const add = list => {
        const outfits = list();
        if (!Array.isArray(outfits)) return;
        for (const item of outfits) {
            if (!item || typeof item !== 'object' || seen.has(item)) continue;
            seen.add(item); entries.push({ item, list });
        }
    };
    for (const key of ['sharedBotWardrobe', 'sharedUserWardrobe']) add(() => settings[key]);
    for (const owner of Object.keys(settings.wardrobes || {})) {
        for (const side of ['bot', 'user']) add(() => settings.wardrobes?.[owner]?.[side]);
    }
    for (const owner of Object.keys(settings.personaWardrobes || {})) add(() => settings.personaWardrobes?.[owner]);
    return entries;
}

export function embeddedWardrobeImage(item) {
    if (typeof item?.base64 === 'string' && item.base64.trim()) return item.base64;
    return typeof item?.imagePath === 'string' && /^data:image\//i.test(item.imagePath.trim()) ? item.imagePath : '';
}

export function decodeWardrobeImage(value) {
    const raw = String(value || '').trim();
    const isDataUrl = /^data:/i.test(raw);
    const encoded = isDataUrl ? raw.slice(raw.indexOf(',') + 1) : raw;
    if (isDataUrl && !/^data:image\/[^;,]+;base64,/i.test(raw)) throw new Error('Unsupported image data URL');
    const base64 = encoded.replace(/\s+/g, '');
    const binary = atob(base64);
    const bytes = Uint8Array.from(binary, char => char.charCodeAt(0));
    const head = (...values) => values.every((value, index) => bytes[index] === value);
    let format;
    if (head(137, 80, 78, 71, 13, 10, 26, 10)) format = 'png';
    else if (head(255, 216, 255)) format = 'jpg';
    else if (head(71, 73, 70, 56)) format = 'gif';
    else if (head(82, 73, 70, 70) && String.fromCharCode(...bytes.slice(8, 12)) === 'WEBP') format = 'webp';
    else if (head(66, 77)) format = 'bmp';
    if (!format) throw new Error('Unrecognized wardrobe image; original data retained');
    return { base64, bytes, format };
}

const sameBytes = (left, right) => left?.length === right?.length && left.every((byte, index) => byte === right[index]);

export function createWardrobeImageStorage({ getSettings, getHeaders, hash, fetch: fetcher = globalThis.fetch,
    save = () => {}, onError = () => {}, yieldTask = () => new Promise(resolve => setTimeout(resolve, 0)) }) {
    const uploads = new Map(), listeners = new Set();
    let migration = null, activeStores = 0;
    let status = { running: false, migrated: 0, processed: 0, failed: 0, total: 0, backup: '', error: '' };
    const pending = () => collectWardrobeImageEntries(getSettings()).filter(entry => embeddedWardrobeImage(entry.item));
    const emit = patch => {
        status = { ...status, ...patch };
        for (const listener of listeners) { try { listener({ ...status }); } catch { /* UI cannot invalidate storage. */ } }
    };
    async function request(url, init, read) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 120_000);
        try {
            const response = await fetcher(url, { ...init, signal: controller.signal });
            return await read(response);
        } catch (error) {
            error.storageNetwork = true;
            throw error;
        } finally { clearTimeout(timer); }
    }
    const json = (url, body = {}) => request(url, {
        method: 'POST', headers: getHeaders(), body: JSON.stringify(body),
    }, async response => {
        if (!response.ok) throw new Error(`Wardrobe storage HTTP ${response.status}`);
        return response.status === 204 ? null : response.json();
    });
    const readBytes = path => request(path, { cache: 'no-store' }, async response => {
        if (response.status === 404) return null;
        if (!response.ok) throw new Error(`Wardrobe image verification HTTP ${response.status}`);
        return new Uint8Array(await response.arrayBuffer());
    });
    async function backupSettings() {
        const before = await json('/api/settings/get-snapshots');
        if (!Array.isArray(before)) throw new Error('Cannot list settings backups');
        await json('/api/settings/make-snapshot');
        const after = await json('/api/settings/get-snapshots');
        if (!Array.isArray(after)) throw new Error('Cannot verify settings backup');
        const known = new Set(before.map(item => item.name));
        const added = after.filter(item => typeof item.name === 'string' && !known.has(item.name) && item.size > 0)
            .sort((a, b) => b.date - a.date)[0];
        if (!added) throw new Error('Settings backup was not confirmed; original images retained');
        return added.name;
    }
    async function store(value, cache = null) {
        activeStores++;
        try {
            const image = decodeWardrobeImage(value);
            const digest = String(await hash(image.bytes)).toLowerCase();
            if (!/^[a-f0-9]{64}$/.test(digest)) throw new Error('Image hash unavailable');
            const path = `${PREFIX}sw_${digest}.${image.format}`;
            if (cache?.has(digest)) return cache.get(digest);
            if (uploads.has(digest)) return await uploads.get(digest);
            const job = (async () => {
                if (sameBytes(await readBytes(path), image.bytes)) return path;
                const result = await json('/api/images/upload', { image: image.base64, format: image.format,
                    ch_name: WARDROBE_IMAGE_FOLDER, filename: `sw_${digest}` });
                const saved = '/' + String(result?.path || '').replace(/^\/+/, '');
                if (saved !== path) throw new Error('Unexpected wardrobe upload path; original data retained');
                if (!sameBytes(await readBytes(path), image.bytes)) throw new Error('Image verification failed; original data retained');
                return path;
            })();
            uploads.set(digest, job);
            try {
                const saved = await job;
                cache?.set(digest, saved);
                return saved;
            } finally { uploads.delete(digest); }
        } finally { activeStores--; }
    }
    async function migrateRun() {
        const settings = getSettings();
        if (!pending().length) return { ...status, running: false, remaining: 0 };
        emit({ running: true, migrated: 0, processed: 0, failed: 0, total: pending().length, error: '', backup: '' });
        const attempted = new WeakSet(), cache = new Map();
        let consecutiveNetworkErrors = 0;
        try {
            const backup = await backupSettings();
            emit({ backup });
            // Rescan for persona clones introduced while storage was awaiting the server.
            let stopped = false;
            while (!stopped) {
                const entries = pending().filter(entry => !attempted.has(entry.item));
                if (!entries.length) break;
                emit({ total: status.processed + entries.length });
                for (const entry of entries) {
                    attempted.add(entry.item);
                    const original = embeddedWardrobeImage(entry.item), previousPath = entry.item.imagePath;
                    try {
                        const path = await store(original, cache);
                        // Never resurrect a removed outfit or overwrite a newer edit.
                        if (getSettings() === settings && entry.list()?.includes(entry.item)
                            && embeddedWardrobeImage(entry.item) === original && entry.item.imagePath === previousPath) {
                            entry.item.imagePath = path;
                            delete entry.item.base64;
                            emit({ migrated: status.migrated + 1 });
                        }
                        consecutiveNetworkErrors = 0;
                    } catch (error) {
                        emit({ failed: status.failed + 1, error: String(error.message || error) });
                        onError(error);
                        if (error.storageNetwork && ++consecutiveNetworkErrors >= 3) stopped = true;
                    }
                    emit({ processed: status.processed + 1 });
                    await yieldTask();
                    if (getSettings() !== settings) { stopped = true; break; }
                    if (stopped) break;
                }
            }
        } catch (error) {
            emit({ error: String(error.message || error) });
            onError(error);
        } finally {
            const remaining = pending().length;
            if (getSettings() === settings && status.backup) {
                settings.imageStorageMigration = { version: 1, backup: status.backup, remaining, lastRun: Date.now() };
                // One save at the end, not serialization of a 150 MB settings object per image.
                try { save(); } catch (error) { emit({ error: String(error.message || error) }); onError(error); }
            }
            emit({ running: false, remaining });
        }
        return { ...status };
    }
    return {
        store,
        migrate() {
            if (migration) return migration;
            migration = migrateRun().finally(() => { migration = null; });
            return migration;
        },
        get busy() { return Boolean(migration) || activeStores > 0; },
        getStatus: () => ({ ...status, backup: status.backup || getSettings().imageStorageMigration?.backup || '', remaining: pending().length }),
        subscribe(listener) { listeners.add(listener); listener({ ...status, backup: status.backup || getSettings().imageStorageMigration?.backup || '', remaining: pending().length }); return () => listeners.delete(listener); },
    };
}
