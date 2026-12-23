// Real wardrobe integration with isolated data and storage adapters; no actual ST files.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';
import { collectWardrobeImageEntries, WARDROBE_IMAGE_FOLDER } from '../src/wardrobeStorage.js';

const source = await fs.readFile(new URL('../src/wardrobe.js', import.meta.url), 'utf8');
const settings = { wardrobes: { Ethan: { bot: [{ id: 'shirt', imagePath: '/user/images/silly_wardrobe/shirt.png', description: 'green shirt' }], user: [] } },
    personaWardrobes: { 'persona:z.png': [{ id: 'robe', imagePath: '/user/images/silly_wardrobe/robe.png' }] },
    personaMigrationByCharacter: { Ethan: 'persona:z.png' }, activeOutfits: { Ethan: { bot: 'shirt', user: null } },
    personaActiveOutfits: { 'persona:z.png': 'robe' }, sharedBotWardrobe: [], sharedUserWardrobe: [], sharedDeletedSourceIds: { bot: [], user: [] } };
const mainSettings = { characterLibrary: { char: { Ethan: { primary: { imagePath: '/user/images/silly_wardrobe/library.png' } } } },
    lorebooks: [{ refs: [{ imagePath: '/user/images/iig_refs/lore.png' }] }] };
const loads = [], deletions = [], timers = [], handlers = new Map();
let migrationCalls = 0, buttonAction, disposed = 0;
const settingsRoot = {};
const context = vm.createContext({ structuredClone, console, URL,
    setTimeout: callback => timers.push(callback), clearTimeout() {},
    document: { getElementById: id => id === 'iig_wardrobe_storage_settings' ? settingsRoot : null },
    toastr: { info() {}, warning() {}, success() {} },
    window: { location: { href: 'http://localhost:8000/' } },
    SillyTavern: { getContext: () => ({ extensionSettings: { silly_wardrobe: settings, inline_image_gen: mainSettings },
        characterId: 0, characters: [{ name: 'Ethan' }], name1: 'Zach', powerUserSettings: { personas: { 'z.png': 'Zach' } },
        chatMetadata: {}, saveSettingsDebounced() {}, getRequestHeaders: () => ({}),
        eventSource: { on: (event, callback) => handlers.set(event, callback) },
        event_types: { APP_READY: 'ready', CHAT_CHANGED: 'chat', PERSONA_CHANGED: 'persona' } }) },
    fetch: async (_url, options) => { deletions.push(JSON.parse(options.body).path); return { ok: true }; },
});
const module = new vm.SourceTextModule(source + `
export { swCollectReferencedFiles, swDeleteFiles, swPrepareOutfitsForCopy };
export function storageMock(storage, load) { swStorageInstance = storage; swLoadRefImageAsBase64 = load; swUpdatePromptInjection = () => {}; swInjectBarBtn = () => {}; }
`, { context });
const values = { MODULE_NAME: 'inline_image_gen', collectWardrobeImageEntries, WARDROBE_IMAGE_FOLDER,
    embeddedWardrobeImage: item => item?.base64 || '', iigLog() {}, loadPersonasModule: async () => null,
    getCurrentUserReferenceKeySync: () => 'avatar:z.png',
    renderWardrobeStorageStatus: (root, storage, migrate) => {
        assert.equal(root, settingsRoot); buttonAction = migrate; return () => { disposed++; };
    } };
await module.link(specifier => {
    const match = [...source.matchAll(/import\s*\{([^}]+)\}\s*from\s*['"]([^'"]+)['"]/g)].find(match => match[2] === specifier);
    const names = match[1].split(',').map(name => name.trim().split(/\s+as\s+/)[0]).filter(Boolean);
    return new vm.SyntheticModule(names, function () { for (const name of names) this.setExport(name, values[name]); }, { context });
});
await module.evaluate();
const api = module.namespace;
const storage = { busy: false, getStatus: () => ({ remaining: 0 }), migrate: async () => ({ remaining: 0 }) };
api.storageMock(storage, async path => { loads.push(path); return 'BASE64_FROM_FILE'; });
assert.equal(await api.getActiveOutfitBase64('bot'), 'BASE64_FROM_FILE');
assert.equal(await api.getActiveOutfitBase64('bot'), 'BASE64_FROM_FILE');
assert.equal(loads.length, 1, 'active personal image is cached in memory, not settings');
assert.equal(await api.getActiveOutfitBase64('user'), 'BASE64_FROM_FILE');
assert.equal(loads.at(-1), '/user/images/silly_wardrobe/robe.png');
assert.equal(settings.personaWardrobes['persona:z.png'][0].base64, undefined);
const referenced = api.swCollectReferencedFiles('silly_wardrobe').referenced;
for (const file of ['shirt.png', 'robe.png', 'library.png']) assert.ok(referenced.has(file));
assert.ok(api.swCollectReferencedFiles('iig_refs').referenced.has('lore.png'));
await api.swDeleteFiles('/user/images/silly_wardrobe/', ['shirt.png', 'library.png', 'unused.png', '../bad.png']);
assert.deepEqual(deletions, ['/user/images/silly_wardrobe/unused.png'], 'live outfits and library references cannot be deleted by orphan cleanup');
storage.busy = true;
await assert.rejects(api.swDeleteFiles('/user/images/silly_wardrobe/', ['unused.png']));
storage.busy = false;
await assert.rejects(api.swDeleteFiles('/user/images/other/', ['other.png']));
const legacy = { id: 'legacy', base64: 'OLD_DATA' };
storage.getStatus = () => ({ remaining: 1 });
settings.wardrobes.Ethan.bot.push(legacy);
storage.migrate = async () => { migrationCalls++; return { remaining: 1 }; };
await assert.rejects(api.swPrepareOutfitsForCopy([legacy]), /перенос/);
assert.equal(legacy.base64, 'OLD_DATA', 'copy is refused instead of multiplying old base64');
api.initWardrobe();
await Promise.resolve();
for (const handler of handlers.values()) handler();
while (timers.length) timers.shift()();
await Promise.resolve();
api.bindWardrobeStorageSettings();
api.bindWardrobeStorageSettings();
assert.equal(disposed, 1, 'rebinding settings disposes the previous subscription');
assert.equal(migrationCalls, 0, 'startup, chat/persona changes, settings mounting and copying never migrate');
assert.equal(legacy.base64, 'OLD_DATA');
storage.migrate = async () => { migrationCalls++; legacy.imagePath = '/user/images/silly_wardrobe/legacy.png'; delete legacy.base64; return { remaining: 0 }; };
await buttonAction();
assert.equal(migrationCalls, 1, 'only the explicit settings action starts migration');
await api.swPrepareOutfitsForCopy([legacy]);
assert.equal(legacy.base64, undefined);
assert.equal(migrationCalls, 1, 'copy after migration uses existing files without starting another job');
const openModalBody = source.slice(source.indexOf('export function swOpenModal()'), source.indexOf('function swEsc('));
assert.doesNotMatch(openModalBody, /swMigrateWardrobeImages|\.migrate\(/, 'opening wardrobe cannot start image migration');
const uiSource = await fs.readFile(new URL('../src/ui.js', import.meta.url), 'utf8');
assert.match(uiSource, /bindWardrobeStorageSettings\(\)/, 'settings mount the manual migration widget');
const refsSource = await fs.readFile(new URL('../src/ui/referencesSection.js', import.meta.url), 'utf8');
assert.match(refsSource, /id="iig_open_wardrobe_modal"[\s\S]*?id="iig_wardrobe_storage_settings"/);
console.log('PASS: file references, bounded cache, cleanup protection, migration/delete lock, no base64 copies and manual-only migration through settings');
