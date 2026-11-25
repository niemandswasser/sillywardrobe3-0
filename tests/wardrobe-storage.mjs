// Synthetic images/settings only. Never read or rewrite a real user's settings.json.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import { createWardrobeImageStorage, collectWardrobeImageEntries, embeddedWardrobeImage,
    decodeWardrobeImage } from '../src/wardrobeStorage.js';

const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl6xJ8AAAAASUVORK5CYII=', 'base64');
const large = Buffer.concat([png, Buffer.alloc(200_000, 17)]).toString('base64');
const other = Buffer.concat([png, Buffer.from('different image bytes')]).toString('base64');
const outfit = (id, base64 = large) => ({ id, name: id, base64, description: 'keep description', type: 'formal', tryOnSide: 'user', addedAt: 123 });
function settings() {
    return { wardrobes: { Ethan: { bot: [outfit('same')], user: [outfit('same')] },
        Other: { bot: [outfit('other', other)], user: [] } },
        personaWardrobes: { 'persona:z.png': [outfit('persona')] },
        sharedBotWardrobe: [outfit('shared')], sharedUserWardrobe: [outfit('data-uri', 'data:image/png;base64,' + large)],
        activeOutfits: { Ethan: { bot: 'same', user: 'same' } }, personaActiveOutfits: { 'persona:z.png': 'persona' },
        sharedBotActive: 'shared', sharedUserActiveByPersona: { 'persona:z.png': 'data-uri' },
        sharedDeletedSourceIds: { bot: ['deleted'], user: [] } };
}
function environment(initial = settings()) {
    const env = { settings: initial, files: new Map(), backups: new Map(), log: [], saves: 0, errors: [],
        badBackup: false, unconfirmedBackup: false, corrupt: false, badPath: false, offline: false, beforeUpload: null };
    const snapshots = [{ name: 'old-settings.json', date: 1, size: 100 }];
    const json = (value, status = 200) => new Response(JSON.stringify(value), { status, headers: { 'Content-Type': 'application/json' } });
    env.adapters = {
        getSettings: () => env.settings, getHeaders: () => ({ 'Content-Type': 'application/json' }),
        hash: bytes => createHash('sha256').update(bytes).digest('hex'),
        save: () => { env.saves++; }, onError: error => env.errors.push(error.message), yieldTask: async () => {},
        fetch: async (url, init) => {
            const body = init.body ? JSON.parse(init.body) : null;
            env.log.push({ url, method: init.method || 'GET', body });
            if (url === '/api/settings/get-snapshots') return json(snapshots);
            if (url === '/api/settings/make-snapshot') {
                if (env.badBackup) return json({ error: 'disk full' }, 500);
                if (env.unconfirmedBackup) return new Response(null, { status: 204 });
                const name = `settings-backup-${snapshots.length}.json`;
                env.backups.set(name, structuredClone(env.settings));
                snapshots.push({ name, date: snapshots.length + 1, size: JSON.stringify(env.settings).length });
                return new Response(null, { status: 204 });
            }
            if (env.offline) return new Response('offline', { status: 503 });
            if (url === '/api/images/upload') {
                if (env.beforeUpload) await env.beforeUpload(body);
                const path = `/user/images/${body.ch_name}/${body.filename}.${body.format}`;
                env.files.set(path, env.corrupt ? Buffer.from('truncated') : Buffer.from(body.image, 'base64'));
                return json({ path: env.badPath ? '/user/images/wrong/image.png' : path });
            }
            return env.files.has(url) ? new Response(env.files.get(url)) : new Response(null, { status: 404 });
        },
    };
    env.storage = createWardrobeImageStorage(env.adapters);
    return env;
}
const entries = s => collectWardrobeImageEntries(s);
const pending = s => entries(s).filter(({ item }) => embeddedWardrobeImage(item));
const uploads = env => env.log.filter(row => row.url === '/api/images/upload');
const metadata = s => {
    const copy = structuredClone(s); delete copy.imageStorageMigration;
    for (const { item } of entries(copy)) { delete item.base64; delete item.imagePath; }
    return copy;
};

let env = environment();
const before = metadata(env.settings), sizeBefore = JSON.stringify(env.settings).length;
let report = await env.storage.migrate();
assert.equal(report.migrated, 6); assert.equal(report.remaining, 0);
assert.equal(env.saves, 1, 'one final save, not one 150 MB serialization per outfit');
assert.equal(uploads(env).length, 2, 'all byte-identical copies share one content-addressed image');
assert.equal(pending(env.settings).length, 0);
assert.deepEqual(metadata(env.settings), before, 'IDs, order, active clothing, owners, descriptions and tombstones stay intact');
assert.ok(JSON.stringify(env.settings).length < sizeBefore / 100);
assert.equal(pending(env.backups.get(report.backup)).length, 6, 'confirmed backup still contains all original bytes');
for (const { item } of entries(env.settings)) assert.ok(env.files.has(item.imagePath));
assert.ok(env.log.findIndex(row => row.url === '/api/settings/make-snapshot') < env.log.findIndex(row => row.url === '/api/images/upload'));
const count = env.log.length;
await env.storage.migrate(); assert.equal(env.log.length, count, 'completed migration is a no-op');
assert.equal(env.storage.busy, false);
const same = entries(env.settings).filter(({ item }) => item.id !== 'other').map(({ item }) => item.imagePath);
assert.equal(new Set(same).size, 1);

env = environment(); env.badBackup = true;
const unchanged = JSON.stringify(env.settings);
report = await env.storage.migrate();
assert.equal(JSON.stringify(env.settings), unchanged); assert.equal(uploads(env).length, 0);
assert.equal(report.remaining, 6); assert.ok(report.error);
env = environment(); env.unconfirmedBackup = true;
const beforeUnconfirmed = JSON.stringify(env.settings);
report = await env.storage.migrate();
assert.equal(JSON.stringify(env.settings), beforeUnconfirmed); assert.equal(uploads(env).length, 0);
assert.match(report.error, /not confirmed/);

env = environment({ sharedBotWardrobe: [outfit('only')], sharedUserWardrobe: [] });
env.corrupt = true;
report = await env.storage.migrate();
assert.equal(report.remaining, 1); assert.equal(env.settings.sharedBotWardrobe[0].base64, large);
assert.equal(env.settings.sharedBotWardrobe[0].imagePath, undefined, 'no link to an unverified file');
env.corrupt = false;
report = await env.storage.migrate(); assert.equal(report.remaining, 0);
assert.deepEqual(env.files.get(env.settings.sharedBotWardrobe[0].imagePath), Buffer.from(large, 'base64'));

env = environment({ sharedBotWardrobe: [outfit('only')], sharedUserWardrobe: [] }); env.badPath = true;
report = await env.storage.migrate(); assert.equal(report.remaining, 1);
assert.equal(env.settings.sharedBotWardrobe[0].base64, large, 'unexpected upload URL cannot erase the original');

env = environment(); env.offline = true;
report = await env.storage.migrate();
assert.equal(report.processed, 3); assert.equal(report.remaining, 6);
assert.equal(pending(env.settings).length, 6, 'repeated network failures stop without losing data');
env.offline = false;
report = await env.storage.migrate(); assert.equal(report.remaining, 0);

env = environment();
let yields = 0;
env.storage = createWardrobeImageStorage({ ...env.adapters, yieldTask: async () => { if (++yields === 1) throw new Error('simulated interruption'); } });
report = await env.storage.migrate(); assert.equal(report.migrated, 1); assert.equal(report.remaining, 5);
const filesBeforeResume = uploads(env).length;
env.settings = JSON.parse(JSON.stringify(env.settings));
env.storage = createWardrobeImageStorage(env.adapters);
report = await env.storage.migrate(); assert.equal(report.remaining, 0);
assert.equal(uploads(env).length - filesBeforeResume, 1, 'resume reuses an existing verified file');

for (const action of ['delete', 'edit', 'clone']) {
    env = environment({ wardrobes: { Ethan: { bot: [outfit('race')], user: [] } }, personaWardrobes: {}, sharedBotWardrobe: [], sharedUserWardrobe: [] });
    const original = env.settings.wardrobes.Ethan.bot[0];
    let release, paused;
    const wait = new Promise(resolve => { paused = resolve; });
    env.beforeUpload = () => { paused(); return new Promise(resolve => { release = resolve; }); };
    const running = env.storage.migrate();
    await wait;
    assert.equal(env.storage.migrate(), running, 'one migration job per settings instance');
    if (action === 'delete') env.settings.wardrobes.Ethan.bot = [];
    if (action === 'edit') original.base64 = other;
    if (action === 'clone') env.settings.personaWardrobes.new = [structuredClone(original)];
    release(); report = await running;
    if (action === 'delete') { assert.equal(env.settings.wardrobes.Ethan.bot.length, 0); assert.equal(original.base64, large); }
    if (action === 'edit') { assert.equal(original.base64, other); assert.equal(original.imagePath, undefined); assert.equal(report.remaining, 1); }
    if (action === 'clone') { assert.equal(report.remaining, 0); assert.equal(uploads(env).length, 1); assert.equal(original.imagePath, env.settings.personaWardrobes.new[0].imagePath); }
}

env = environment({ sharedBotWardrobe: [], sharedUserWardrobe: [] });
const [first, second] = await Promise.all([env.storage.store(large), env.storage.store(large)]);
assert.equal(first, second); assert.equal(uploads(env).length, 1); assert.equal(env.backups.size, 0, 'new drafts are not embedded in settings');
env.files.delete(first);
assert.equal(await env.storage.store(large), first); assert.equal(uploads(env).length, 2, 'no stale verified-path cache after file deletion');
assert.equal(decodeWardrobeImage(Buffer.from([255, 216, 255, 224, 1, 2, 3]).toString('base64')).format, 'jpg');
assert.throws(() => decodeWardrobeImage('not!base64'));
assert.throws(() => decodeWardrobeImage('data:image/svg+xml;base64,PHN2Zz4='));
const source = await fs.readFile(new URL('../src/wardrobe.js', import.meta.url), 'utf8');
assert.doesNotMatch(source, /newItem\.base64\s*=|item\.base64\s*=|fallback to base64/);
console.log('PASS: backup-before-mutation, byte-exact verification, deduplication, all wardrobe scopes, unchanged metadata/active clothing, bounded saves, interruption/resume, deletion/edit/clone races, strict new saves, wrong/corrupt URLs and no stale file cache');
