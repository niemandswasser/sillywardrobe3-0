// node --experimental-vm-modules tests/aliases-nano-banana.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const st = {
    extensionSettings: {}, saveSettingsDebounced() {}, getCurrentChatId: () => 'current',
    characters: [{ name: 'Ethan', avatar: 'E.png' }], characterId: 0,
    name1: 'Zach', powerUserSettings: { personas: { 'Z.png': 'Zach', 'Other.png': 'Zach' } },
    chatMetadata: { persona: 'Z.png' },
};
const posts = [];
const result = 'data:image/png;base64,UkVTVUxU';
const api = async (url, init) => {
    if (init?.method !== 'POST') {
        if (url.endsWith('/api/models')) return Response.json({ models: [{ id: 'nano-banana-3', references: true }] });
        return new Response(url, { headers: { 'Content-Type': 'image/png' } });
    }
    posts.push({ url, headers: init.headers, body: JSON.parse(init.body) });
    return Response.json({
        candidates: [{ content: { parts: [
            { thought: true, inlineData: { mimeType: 'image/png', data: 'draft' } },
            { inlineData: { mimeType: 'image/png', data: result.split(',')[1] } },
        ] } }],
        choices: [{ message: { images: [{ image_url: { url: result } }] } }],
        data_url: result,
    });
};
class FileReader {
    async readAsDataURL(blob) {
        this.result = 'data:' + blob.type + ';base64,' + Buffer.from(await blob.arrayBuffer()).toString('base64');
        this.onloadend();
    }
}
class Element {}
class Input extends Element {}
const document = { getElementById: () => null, querySelector: () => null };
const context = vm.createContext({
    SillyTavern: { getContext: () => st }, window: { location: new URL('http://localhost/') },
    URL, fetch: api, console: { ...console, log() {} }, FileReader, structuredClone, setTimeout, clearTimeout,
    atob, btoa, DOMException, AbortController, Event, Element, HTMLElement: Element, HTMLInputElement: Input, document,
});
const modules = new Map();
const root = new URL('../src/', import.meta.url);
function load(url) {
    if (modules.has(url.href)) return modules.get(url.href);
    let source;
    if (url.pathname.endsWith('/i18n.js')) source = 'export const t = String.raw, translate = s => s;';
    else if (url.pathname.endsWith('/popup.js')) source = 'export const Popup = {};';
    else source = fs.readFileSync(url, 'utf8');
    if (url.pathname.endsWith('/wardrobe.js')) {
        source += '\nexport { swSetPersonalActiveId, swSetSharedActiveId, swKnownProviderModels };';
    }
    const module = new vm.SourceTextModule(source, {
        context, identifier: url.href,
        initializeImportMeta(meta) { meta.url = url.href; },
        async importModuleDynamically(specifier) {
            assert.match(specifier, /personas\.js$/);
            return personas;
        },
    });
    modules.set(url.href, module);
    return module;
}
async function use(name) {
    const module = load(new URL(name + '.js', root));
    if (module.status === 'unlinked') await module.link((specifier, parent) => load(new URL(specifier, parent.identifier)));
    if (module.status === 'linked') await module.evaluate();
    return module.namespace;
}
const personas = new vm.SyntheticModule(['user_avatar'], function () { this.setExport('user_avatar', ''); }, { context });
await personas.link(() => {});
await personas.evaluate();
const providers = await use('providers');
const wardrobe = await use('wardrobe');
const extras = await use('extras');
const refs = await use('references');
const { getSettings, NANO_BANANA_3_IDS: ids } = await use('settings');
const settings = Object.assign(getSettings(), {
    apiType: 'gemini', endpoint: 'https://proxy.invalid', apiKey: 'test', model: ids.gemini,
    sendUserAvatar: true, sendCharAvatar: true, optionalAvatarSending: true, optionalWardrobeSending: false,
    naisteraSendCharAvatar: true, naisteraSendUserAvatar: true, autoDetectNames: false,
    characterReferenceLibrary: {
        characters: { 'avatar:E.png': { primary: { imagePath: '/E.png' } } },
        users: {
            'avatar:Z.png': { triggerKeywords: 'Zack,', primary: { imagePath: '/Z.png' } },
            'avatar:Other.png': { triggerKeywords: 'Other' },
        },
    },
});
const { bindCharacterLibraryEvents } = await use('characterLibraryUi');
// Defaults must work before the user ever opens the library.
const fresh = { ...settings, characterReferenceLibrary: { characters: {}, users: {} } };
assert.equal(await refs.shouldSendCharacterLibraryReference('char', 'Ethan', fresh), true);
assert.equal(await refs.shouldSendCharacterLibraryReference('user', 'Zach', fresh), true);
assert.equal(await refs.shouldSendCharacterLibraryReference('char', 'Zach', fresh), false);
assert.equal(await refs.shouldSendCharacterLibraryReference('user', 'Ethan', fresh), false);
assert.equal(Object.keys(fresh.characterReferenceLibrary.users).length, 0);
assert.equal(Object.keys(fresh.characterReferenceLibrary.characters).length, 0);
assert.equal(await refs.shouldSendCharacterLibraryReference('user', 'Zach', settings), false);
assert.equal(await refs.shouldSendCharacterLibraryReference('user', 'Zack', settings), true);
assert.equal(await refs.shouldSendCharacterLibraryReference('char', 'Ethan', settings), true);
st.characters[0].name = 'Renamed';
assert.equal(await refs.shouldSendCharacterLibraryReference('char', 'Renamed', settings), true);
assert.equal(await refs.shouldSendCharacterLibraryReference('char', 'Ethan', settings), false);
st.characters[0].name = 'Ethan';
console.log('PASS: automatic names without opening library, rename and manual alias precedence');
const listeners = {};
const section = { closest: () => null, addEventListener: (type, cb) => { listeners[type] = cb; } };
document.getElementById = id => id === 'iig_characters_section' ? section : null;
bindCharacterLibraryEvents(settings);
async function clickName(kind, key, placeholder, initial, expected) {
    const field = Object.assign(new Input(), {
        value: initial, closest: () => null, classList: { contains: cls => cls === 'iig-library-trigger-keywords' },
        dispatchEvent(event) { listeners[event.type]({ target: this }); },
    });
    const editor = Object.assign(new Element(), {
        getAttribute: name => name === 'data-library-kind' ? kind : key,
        querySelector: selector => selector === '.iig-library-trigger-keywords' ? field : { value: '', placeholder },
    });
    document.querySelector = () => editor;
    const target = Object.assign(new Element(), { closest: selector => selector === '.iig-library-add-name' });
    await listeners.click({ target });
    await listeners.click({ target });
    assert.equal(field.value, expected);
    assert.equal(refs.getCharacterLibraryEntry(kind, key, settings).triggerKeywords, expected);
}
await clickName('char', 'avatar:E.png', 'Ethan', '', 'Ethan');
await clickName('user', 'avatar:Z.png', 'Zach', 'Zack,', 'Zack, Zach');
assert.equal((await use('matching')).appendMatchName('zAcH, Ally', 'Zach'), 'zAcH, Ally');
const sw = wardrobe.swGetSettings();
const bot = { id: 'bot', description: 'blue jacket', base64: '/9j/Yg==' };
const user = { id: 'user', description: 'red cape', base64: 'UklGRg==' };
sw.wardrobes.Ethan = { bot: [bot], user: [] };
sw.personaWardrobes['persona:Z.png'] = [user];
wardrobe.swSetPersonalActiveId('bot', bot.id);
wardrobe.swSetPersonalActiveId('user', user.id);
const gemini = providers.resolveActiveProvider(settings);
const collect = async prompt => Array.from(await gemini.collectReferences({ prompt }), ref => ref.source);
const cleared = structuredClone(settings);
Object.assign(cleared.characterReferenceLibrary.users['avatar:Z.png'], { triggerKeywords: '', triggerKeywordsEdited: true });
assert.equal(await refs.shouldSendCharacterLibraryReference('user', 'Zach', cleared), false);
assert.equal(extras.buildExtraPromptBlocks('Zach', cleared).length, 0);
assert.equal((await extras.collectExtraReferenceObjects('Zach', 'base64', cleared)).length, 0);
assert.equal((await extras.collectExtraReferenceObjects('Zach', 'base64', fresh))[0].kind, 'outfit-user');
assert.deepEqual(await collect('Zach and Zack'), ['user-avatar', 'outfit-user']);
assert.deepEqual(await collect('Ethan'), ['char-avatar', 'outfit-char']);
assert.deepEqual(await collect('Ethan and Zach'), ['char-avatar', 'user-avatar', 'outfit-char', 'outfit-user']);
assert.deepEqual(await collect('Other, Zachary, Ethanville'), []);
console.log('PASS: add name, existing aliases, isolation of active avatars and outfits');
sw.tryOnAsAvatar = true;
user.tryOnSide = 'user';
assert.deepEqual(await collect('Ethan'), ['char-avatar', 'outfit-char']);
const tryOn = await gemini.collectReferences({ prompt: 'Zach' });
assert.equal(tryOn.length, 1);
assert.equal(tryOn[0].image, user.base64);
const wardrobeOnly = { ...settings, optionalAvatarSending: false, optionalWardrobeSending: true };
assert.equal(await extras.getWardrobeAvatarOverrideBase64('user', wardrobeOnly, 'Ethan'), null);
assert.equal((await extras.collectExtraReferenceObjects('scene', 'base64', { ...settings, optionalAvatarSending: false, sendUserAvatar: false })).length, 2);
sw.tryOnAsAvatar = false;
const customKey = 'custom:profile';
settings.characterReferenceLibrary.users[customKey] = { custom: true, triggerKeywords: 'Cora', primary: { imagePath: '/C.png' } };
refs.setActiveCustomCharacterLibraryProfile('user', customKey, settings);
assert.deepEqual(await collect('Cora and Zach'), ['user-avatar']);
assert.equal(extras.buildExtraPromptBlocks('Cora and Zach', settings).length, 0);
refs.setActiveCustomCharacterLibraryProfile('user', '', settings);
st.characters.push({ name: 'Ethan', avatar: 'E2.png' });
settings.characterReferenceLibrary.characters['avatar:E2.png'] = { triggerKeywords: 'Ethan' };
st.characterId = 1;
assert.equal(wardrobe.getActiveOutfitData('bot'), null);
st.characterId = 0;
assert.equal(wardrobe.getActiveOutfitData('bot'), bot);
sw.sharedBotWardrobe = [bot];
sw.sharedUserWardrobe = [user];
sw.useSharedBotWardrobe = sw.useSharedUserWardrobe = true;
sw.sharedUserActive = sw.sharedUserActiveByChat.current = user.id;
for (const item of [user, bot]) wardrobe.swSetSharedActiveId(item.id, item.id);
st.characterId = 1;
st.chatMetadata.persona = 'Other.png';
assert.deepEqual(await collect('Other and Ethan'), ['char-avatar', 'user-avatar']);
assert.equal(extras.buildExtraPromptBlocks('Other and Ethan', settings).length, 0);
st.chatMetadata.persona = '';
settings.characterReferenceLibrary.users['no-user-avatar'] = { triggerKeywords: 'Zach' };
assert.deepEqual(await collect('Zach'), []);
personas.setExport('user_avatar', 'Z.png');
assert.deepEqual(await collect('Zach'), ['user-avatar', 'outfit-user']);
personas.setExport('user_avatar', '');
st.characterId = 0;
st.chatMetadata.persona = 'Z.png';
assert.deepEqual(await collect('Zach and Ethan'), ['char-avatar', 'user-avatar', 'outfit-char', 'outfit-user']);
sw.useSharedBotWardrobe = sw.useSharedUserWardrobe = false;
console.log('PASS: try-on deduplication, separate wardrobe switch, custom, same-name cards and same-chat personas');

const caps = await use('providers/caps');
for (const alias of [ids.gemini, 'Nano Banana 3', '[Vertex]nano-banana-3', 'google/gemini-nano-banana-3']) {
    assert.equal(caps.classifyGeminiModel(alias), ids.gemini);
    assert.equal(caps.getActiveProviderMaxReferences({ apiType: 'openai', model: alias }), 14);
}
assert.equal(caps.getGeminiCapabilities('nano-banana').maxReferences, 3);
assert.equal(caps.getGeminiCapabilities('nano-banana-pro').maxReferences, 11);
assert.equal(caps.getGeminiCapabilities('nano-banana-2').maxReferences, 14);
assert.ok(!caps.getGeminiCapabilities('nano-banana-2').imageSizes.includes('8K'));
for (const [apiType, model] of Object.entries(ids)) {
    assert.ok(wardrobe.swKnownProviderModels(apiType).includes(model));
    const config = { ...settings, apiType, model, naisteraModel: model, imageSize: '2K' };
    const provider = providers.resolveActiveProvider(config);
    const references = await provider.collectReferences({
        prompt: 'Zach', providerOptions: { providerSettings: config },
        matchedAdditionalRefs: Array.from({ length: 16 }, (_, i) => ({ name: 'test', imagePath: '/' + i + '.png' })),
    });
    const count = apiType === 'naistera' ? 5 : 14;
    assert.equal(references.length, count);
    await provider.generate({
        prompt: 'Zach. Injected description mentions Ethan.', style: '', references,
        options: { providerSettings: config, referencePrompt: 'Zach', aspectRatio: '3:4' },
    });
    const { headers, body, url } = posts.at(-1);
    assert.equal(headers.Authorization, 'Bearer test');
    assert.match(JSON.stringify(body), /red cape/);
    assert.doesNotMatch(JSON.stringify(body), /blue jacket/);
    if (apiType === 'gemini') {
        assert.ok(url.endsWith('/v1beta/models/gemini-nano-banana-3:generateContent'));
        const parts = body.contents[0].parts.filter(part => part.inlineData);
        assert.equal(parts.length, count);
        assert.equal(parts[1].inlineData.mimeType, 'image/webp');
        assert.equal(body.generationConfig.imageConfig.imageSize, '2K');
    } else if (apiType === 'openrouter') {
        assert.equal(body.model, model);
        assert.deepEqual(body.modalities, ['image', 'text']);
        assert.equal(body.messages[0].content.filter(part => part.image_url).length, count);
        assert.equal(body.image_config.image_size, '2K');
    } else {
        assert.equal(body.model, model);
        assert.equal(body.reference_objects.length, count);
        assert.ok(body.reference_objects[1].image.startsWith('data:image/webp;base64,'));
    }
}
const native = { ...settings, endpoint: 'https://generativelanguage.googleapis.com', model: 'nano-banana-3' };
assert.equal(await gemini.generate({ prompt: 'Ethan', references: [bot.base64],
    options: { providerSettings: native, imageSize: '8K' } }), result);
const last = posts.at(-1);
assert.equal(last.headers['x-goog-api-key'], 'test');
assert.equal(last.body.generationConfig.imageConfig.imageSize, '8K');
assert.equal(last.body.contents[0].parts[0].inlineData.mimeType, 'image/jpeg');
assert.match(last.url, /gemini-nano-banana-3:generateContent$/);
console.log('PASS: Nano Banana 3, Gemini, OpenRouter, Naistera, reference limits, MIME types and original prompt isolation');
