/**
 * Settings, defaults, migration и logger для Inline Image Generation.
 *
 * Содержит только код, который не зависит от других модулей расширения.
 * Все остальные модули могут безопасно импортировать отсюда.
 */

import { t } from './i18n.js';

export const MODULE_NAME = 'inline_image_gen';

// Limits / глобальные константы размерностей.
export const MAX_CONTEXT_IMAGES = 3;
export const MAX_GENERATION_REFERENCE_IMAGES = 5;
// Hard cap на размер коллекции additional references. В v2.0 старый лимит 8
// был UI-ограничением; теперь «лорбук» даёт пользователю намного больше
// записей, а на этап генерации всё равно попадает только столько, сколько
// поддерживает активная модель (см. provider capabilities).
export const MAX_ADDITIONAL_REFERENCES = 256;

// Дефолтная «критическая» инструкция, которая дописывается в начало prompt'а
// когда хотя бы один референс отправляется провайдеру. Раньше была
// захардкожена в 3 местах `providers.js` (Gemini / OpenRouter / Naistera).
// Теперь редактируется в настройках и может быть отключена целиком.
export const DEFAULT_REF_INSTRUCTION = '[CRITICAL: The reference image(s) above show the EXACT appearance of the character(s). You MUST precisely copy their: face structure, eye color, hair color and style, skin tone, body type, clothing, and all distinctive features. Do not deviate from the reference appearances.]';
export const DEFAULT_NOVELAI_NEGATIVE_PROMPT = 'low quality, worst quality, bad quality, normal quality, jpeg artifacts, signature, watermark, username, artist name, text, letters, blurry, ugly, deformed, disfigured, poor anatomy, bad anatomy, malformed hands, mutated hands, extra fingers, fewer fingers, poorly drawn hands, extra limbs, missing limbs, long neck, bad proportions, mutated, mutation, poorly drawn face, bad eyes, cross-eyed, asymmetrical eyes, cloned face, duplicate, bots';

// ----- Logger -----

const MAX_LOG_ENTRIES = 200;
const logBuffer = [];

export function iigLog(level, ...args) {
    const timestamp = new Date().toISOString();
    const message = args.map(a => typeof a === 'object' ? JSON.stringify(a) : String(a)).join(' ');
    const entry = `[${timestamp}] [${level}] ${message}`;

    logBuffer.push(entry);
    if (logBuffer.length > MAX_LOG_ENTRIES) {
        logBuffer.shift();
    }

    if (level === 'ERROR') {
        console.error('[IIG]', ...args);
    } else if (level === 'WARN') {
        console.warn('[IIG]', ...args);
    } else {
        console.log('[IIG]', ...args);
    }
}

export function exportLogs() {
    const logsText = logBuffer.join('\n');
    const blob = new Blob([logsText], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `iig-logs-${new Date().toISOString().replace(/[:.]/g, '-')}.txt`;
    a.click();
    URL.revokeObjectURL(url);
    toastr.success(t`Logs exported`, t`Image Generation`);
}

// ----- Defaults -----

export const defaultSettings = Object.freeze({
    enabled: true,
    externalBlocks: false,
    extBlocksProfileRoutingEnabled: false,
    extBlocksProfileBindings: {
        big: '',
        medium: '',
        small: '',
    },
    extBlocksPromptRoutingEnabled: false,
    extBlocksPromptBindings: {
        big: { styleId: '', prefixId: '', suffixId: '' },
        medium: { styleId: '', prefixId: '', suffixId: '' },
        small: { styleId: '', prefixId: '', suffixId: '' },
    },
    censorOnGenerate: false,
    prettyErrorImages: false,
    imageActionPosition: 'top-right',
    showRegenerationMenu: true,
    imageContextEnabled: false,
    imageContextCount: 1,
    styles: [],
    activeStyleId: '',
    prefixes: [],
    activePrefixId: '',
    suffixes: [],
    activeSuffixId: '',
    styleTags: ['GPT', 'Nano Banana', 'NovelAI', 'character', 'girl', 'boy', 'lighting'],
    apiType: 'openai', // 'openai' | 'gemini' | 'openrouter' | 'electronhub' | 'naistera' | 'void' | 'novelai'
    endpoint: '',
    /**
     * Если true — endpoint используется «как есть» для генерации (никаких
     * /v1/images/generations, /v1beta/models/..., /chat/completions не
     * дописывается). Fetchmodels в этом режиме отключён: юзер вводит имя
     * модели вручную.
     */
    rawEndpoint: false,
    apiKey: '',
    model: '',
    size: '1024x1024',
    quality: 'standard',
    maxRetries: 0, // No auto-retry - user clicks error image to retry manually
    retryDelay: 1000,
    // Nano-banana specific
    sendCharAvatar: false,
    sendUserAvatar: false,
    optionalAvatarSending: false,
    useActiveUserPersonaAvatar: true,
    userAvatarFile: '', // Selected user avatar filename from /User Avatars/
    aspectRatio: '1:1', // "1:1", "2:3", "3:2", "3:4", "4:3", "4:5", "5:4", "9:16", "16:9", "21:9"
    overrideAspectRatio: false,
    imageSize: '1K', // 1K, 2K, 4K, 8K (Nano Banana 3)
    overrideImageSize: false,
    // Naistera specific
    naisteraAspectRatio: '1:1',
    naisteraModel: 'nano-banana-2',
    naisteraSendCharAvatar: false,
    naisteraSendUserAvatar: false,
    naisteraVideoTest: false,
    naisteraVideoEveryN: 1,
    // ElectronHub specific
    electronhubStyle: '', // 'vivid', 'natural', etc. - model-specific styles
    electronhubNegativePrompt: '',
    electronhubGuidanceScale: 7.5,
    electronhubSteps: 50,
    electronhubEnableReferences: false, // Experimental: try to use /v1/images/edits with references
    // NovelAI specific (via ST server proxy)
    novelaiModel: 'nai-diffusion-4-5-full',
    novelaiCustomModel: '',
    novelaiSampler: 'k_euler_ancestral',
    novelaiScheduler: 'native',
    novelaiSteps: 28,
    novelaiScale: 5,
    novelaiCfgRescale: 0,
    novelaiSize: 'Portrait',
    novelaiNegativePrompt: DEFAULT_NOVELAI_NEGATIVE_PROMPT,
    novelaiNegativePresets: [{
        id: 'novelai-negative-default',
        name: 'Default quality / anatomy',
        value: DEFAULT_NOVELAI_NEGATIVE_PROMPT,
        favorite: false,
        enabled: true,
        createdAt: 0,
        tags: [],
    }],
    activeNovelaiNegativePresetId: 'novelai-negative-default',
    novelaiAnlasGuard: true,
    novelaiDecrisper: false,
    novelaiVarietyBoost: false,
    novelaiSm: false,
    novelaiSmDyn: false,
    novelaiEnableReferences: true,
    novelaiReferenceType: 'character&style',
    novelaiReferenceStrength: 1,
    novelaiReferenceFidelity: 0.75,
    // NovelAI tag presets — text substitutions for character/object names in prompts.
    novelaiPresets: [],
    activeNovelaiPresetId: '',
    // Устаревшее поле: хранилось плоским массивом до v2.0-D.1. Сейчас это
    // refs первого лорбука. При старте `migrateAdditionalReferencesToLorebook`
    // перекладывает его в `lorebooks[0]` и очищает здесь.
    additionalReferences: [],
    // Лорбуки — коллекции ref-записей. У каждого свой `enabled` (matcher
    // собирает refs из всех enabled одновременно). `activeLorebookId` хранит
    // тот, что открыт для редактирования в UI-секции References.
    lorebooks: [],
    activeLorebookId: '',
    // Ref instruction — критический префикс, дописываемый к prompt'у когда
    // хотя бы один reference image отправляется провайдеру. Глобальный
    // (не привязан к connection profile).
    refInstructionEnabled: true,
    refInstruction: DEFAULT_REF_INSTRUCTION,
    // Connection profiles — именованные snapshot'ы настроек подключения
    // (apiType / endpoint / apiKey / model / provider-specific). Переключение
    // профиля копирует все поля из профиля в settings. См. CONNECTION_FIELDS.
    connectionProfiles: [],
    activeConnectionProfileId: '',

    // ----- Extras (порт из MG) -----
    // NPC: список с аватаркой+внешностью+алиасами. При совпадении имени в
    // промпте — аватар добавляется как референс, внешность — текстом.
    npcList: [],
    autoDetectNames: true,
    // Wardrobe v4 (SLAYimages-style): global items, per-character active outfits.
    swItems: [],
    swActiveOutfits: {},
    swMaxDimension: 512,
    swAutoDescribe: true,
    swDescribePromptStyle: 'detailed',
    swDescribeApiFormat: 'auto',
    swExperimentalCollage: false,
    swSkipDescriptionWarning: false,
    swModalWidth: 'normal',
    swShowHidden: false,
    swSendOutfitImageBot: true,
    swSendOutfitImageUser: true,
    optionalWardrobeSending: false,
    // Custom avatars (avatar library) — заменяет дефолт из карточки/persona.
    avatarItems: [],
    avatarTags: [],
    activeAvatarChar: null,
    activeAvatarUser: null,
    // Unified character/persona reference library from sillyimages-master 2.0.
    // Legacy avatarItems are kept intact for safe migration/fallback.
    characterReferenceLibrary: {
        characters: {},
        users: {},
    },
    activeCustomReferenceProfiles: {
        char: '',
        user: '',
    },
    legacyAvatarLibraryMigratedIds: [],
    sendRefDescriptions: true,
    // Wardrobe injection в LLM-промпт через setExtensionPrompt.
    injectWardrobeToChat: true,
    wardrobeInjectionDepth: 1,
    // Avatar appearance injection — описание внешности активного аватара
    // инжектится в промпт генерации и/или LLM-контекст (setExtensionPrompt).
    injectAvatarAppearanceToGeneration: false,
    injectAvatarAppearanceToChatEnabled: false,
    avatarAppearanceInjectionDepth: 1,
    // Vision API для авто-генерации описаний одежды по картинке.
    visionEndpoint: '',
    visionApiKey: '',
    visionModel: '',
    visionPrompt: '',
    // Размещение кнопки гардероба: bar | wand | both | hidden.
    wardrobeButtonPlacement: 'bar',
    // Legacy key kept for compatibility with older settings.
    showFloatingWardrobeBtn: false,
});

// ----- Connection profiles -----

/**
 * Список полей, которые входят в профиль подключения. Всё остальное
 * (styles, additionalReferences, imageContext*, maxRetries, enabled, ...)
 * — глобально и общее для всех профилей.
 */
export const CONNECTION_FIELDS = Object.freeze([
    'apiType',
    'endpoint',
    'rawEndpoint',
    'apiKey',
    'model',
    'size',
    'quality',
    'aspectRatio',
    'overrideAspectRatio',
    'imageSize',
    'overrideImageSize',
    'sendCharAvatar',
    'sendUserAvatar',
    'optionalAvatarSending',
    'useActiveUserPersonaAvatar',
    'userAvatarFile',
    'naisteraAspectRatio',
    'naisteraModel',
    'naisteraSendCharAvatar',
    'naisteraSendUserAvatar',
    'naisteraVideoTest',
    'naisteraVideoEveryN',
    'electronhubStyle',
    'electronhubNegativePrompt',
    'electronhubGuidanceScale',
    'electronhubSteps',
    'electronhubEnableReferences',
    'novelaiModel',
    'novelaiCustomModel',
    'novelaiSampler',
    'novelaiScheduler',
    'novelaiSteps',
    'novelaiScale',
    'novelaiCfgRescale',
    'novelaiSize',
    'novelaiNegativePrompt',
    'novelaiAnlasGuard',
    'novelaiDecrisper',
    'novelaiVarietyBoost',
    'novelaiSm',
    'novelaiSmDyn',
    'novelaiEnableReferences',
    'novelaiReferenceType',
    'novelaiReferenceStrength',
    'novelaiReferenceFidelity',
]);

const REMOVED_PROVIDER_IDS = new Set(['problembo', 'wellflow', 'aigate']);
const REMOVED_PROVIDER_FIELDS = Object.freeze([
    'problemboNegativePrompt',
    'problemboStyle',
    'problemboSeed',
    'problemboAspectRatio',
    'problemboResolution',
    'problemboEnableReferences',
    'wellflowSize',
    'wellflowUseProxy',
]);

// Remove retired provider connections without touching wardrobe or reference data.
export function migrateRemovedProviders(settings = getSettings()) {
    let changed = false;
    const profiles = Array.isArray(settings.connectionProfiles) ? settings.connectionProfiles : [];
    const removedIds = new Set(profiles.filter(profile => REMOVED_PROVIDER_IDS.has(profile?.apiType)).map(profile => profile.id));
    const remainingProfiles = profiles.filter(profile => !REMOVED_PROVIDER_IDS.has(profile?.apiType));
    if (remainingProfiles.length !== profiles.length) {
        settings.connectionProfiles = remainingProfiles;
        changed = true;
    }

    if (REMOVED_PROVIDER_IDS.has(settings.apiType)) {
        const fallback = remainingProfiles.find(profile => profile.id === settings.activeConnectionProfileId)
            || remainingProfiles[0]
            || null;
        if (fallback) {
            for (const key of CONNECTION_FIELDS) settings[key] = fallback[key] ?? defaultSettings[key];
            settings.activeConnectionProfileId = fallback.id;
        } else {
            settings.apiType = 'openai';
            settings.endpoint = '';
            settings.rawEndpoint = false;
            settings.apiKey = '';
            settings.model = '';
            settings.activeConnectionProfileId = '';
        }
        changed = true;
    } else if (!remainingProfiles.some(profile => profile.id === settings.activeConnectionProfileId)) {
        const nextId = remainingProfiles[0]?.id || '';
        if (settings.activeConnectionProfileId !== nextId) changed = true;
        settings.activeConnectionProfileId = nextId;
    }

    for (const field of REMOVED_PROVIDER_FIELDS) {
        if (Object.hasOwn(settings, field)) {
            delete settings[field];
            changed = true;
        }
        for (const profile of remainingProfiles) {
            if (Object.hasOwn(profile, field)) {
                delete profile[field];
                changed = true;
            }
        }
    }
    for (const preset of ['big', 'medium', 'small']) {
        if (removedIds.has(settings.extBlocksProfileBindings?.[preset])) {
            settings.extBlocksProfileBindings[preset] = '';
            changed = true;
        }
    }
    if (changed) iigLog('INFO', 'Cleaned up retired provider connections');
    return changed;
}

function makeProfileId() {
    return `iig-profile-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

/** Извлекает из settings только те поля, что входят в профиль. */
export function extractConnectionFields(settings = getSettings()) {
    const snapshot = {};
    for (const key of CONNECTION_FIELDS) {
        snapshot[key] = settings[key];
    }
    return snapshot;
}

/** Гарантирует валидность structure `connectionProfiles` и возвращает массив. */
export function ensureConnectionProfiles(settings = getSettings()) {
    if (!Array.isArray(settings.connectionProfiles)) {
        settings.connectionProfiles = [];
    }
    // Нормализация каждого профиля.
    settings.connectionProfiles = settings.connectionProfiles.map((raw) => {
        const id = String(raw?.id || '').trim() || makeProfileId();
        const name = String(raw?.name || '').trim() || t`Untitled`;
        const fields = {};
        for (const key of CONNECTION_FIELDS) {
            fields[key] = raw?.[key] ?? defaultSettings[key];
        }
        return { id, name, ...fields };
    });
    // Активный id валиден?
    if (!settings.connectionProfiles.some(p => p.id === settings.activeConnectionProfileId)) {
        settings.activeConnectionProfileId = settings.connectionProfiles[0]?.id || '';
    }
    return settings.connectionProfiles;
}

/** Возвращает активный профиль или null. */
export function getActiveConnectionProfile(settings = getSettings()) {
    const profiles = ensureConnectionProfiles(settings);
    return profiles.find(p => p.id === settings.activeConnectionProfileId) || null;
}

/**
 * Миграция: если connectionProfiles пусты, создаёт `Default` профиль
 * со snapshot'ом текущих top-level connection-полей. Вызывать однократно
 * при инициализации.
 */
export function migrateConnectionProfilesFromLegacy(settings = getSettings()) {
    ensureConnectionProfiles(settings);
    if (settings.connectionProfiles.length > 0) {
        return false;
    }
    const id = makeProfileId();
    settings.connectionProfiles.push({
        id,
        name: 'Default',
        ...extractConnectionFields(settings),
    });
    settings.activeConnectionProfileId = id;
    return true;
}

/**
 * Returns a non-mutating settings view with connection fields taken from the
 * requested profile. It is used for one-off routed generations (for example,
 * an ExtBlocks preset) without switching the profile selected in the UI.
 */
export function buildConnectionProfileSettings(profileId, settings = getSettings()) {
    const targetId = String(profileId || '').trim();
    if (!targetId) return settings;
    const profile = ensureConnectionProfiles(settings).find(item => item.id === targetId);
    if (!profile) return settings;
    return {
        ...settings,
        ...profile,
        connectionProfiles: settings.connectionProfiles,
        activeConnectionProfileId: profile.id,
    };
}

/**
 * Создаёт новый профиль со snapshot'ом текущих connection-полей.
 * Активным становится новый профиль. Возвращает созданный профиль.
 */
export function createConnectionProfile(name, settings = getSettings()) {
    ensureConnectionProfiles(settings);
    const profile = {
        id: makeProfileId(),
        name: String(name || '').trim() || t`Profile ${settings.connectionProfiles.length + 1}`,
        ...extractConnectionFields(settings),
    };
    settings.connectionProfiles.push(profile);
    settings.activeConnectionProfileId = profile.id;
    return profile;
}

/**
 * Записывает текущие connection-поля settings в указанный профиль.
 * По умолчанию — в активный. Возвращает обновлённый профиль или null.
 */
export function saveCurrentIntoProfile(profileId = null, settings = getSettings()) {
    const targetId = profileId || settings.activeConnectionProfileId;
    const profile = ensureConnectionProfiles(settings).find(p => p.id === targetId);
    if (!profile) return null;
    Object.assign(profile, extractConnectionFields(settings));
    return profile;
}

/**
 * Загружает профиль в top-level settings (копирует connection-поля).
 * Обновляет `activeConnectionProfileId`. Возвращает загруженный профиль
 * или null если не найден.
 */
export function loadConnectionProfile(profileId, settings = getSettings()) {
    const profile = ensureConnectionProfiles(settings).find(p => p.id === profileId);
    if (!profile) return null;
    for (const key of CONNECTION_FIELDS) {
        settings[key] = profile[key];
    }
    settings.activeConnectionProfileId = profile.id;
    return profile;
}

export function renameConnectionProfile(profileId, newName, settings = getSettings()) {
    const profile = ensureConnectionProfiles(settings).find(p => p.id === profileId);
    if (!profile) return null;
    profile.name = String(newName || '').trim() || profile.name;
    return profile;
}

/**
 * Удаляет профиль. Если удалённый был активным — активным становится первый
 * оставшийся профиль (без загрузки его в settings — это отдельный шаг).
 * Запрещает удаление последнего профиля (возвращает false).
 */
export function removeConnectionProfile(profileId, settings = getSettings()) {
    const profiles = ensureConnectionProfiles(settings);
    if (profiles.length <= 1) return false;
    const index = profiles.findIndex(p => p.id === profileId);
    if (index === -1) return false;
    profiles.splice(index, 1);
    if (settings.activeConnectionProfileId === profileId) {
        settings.activeConnectionProfileId = profiles[0]?.id || '';
    }
    if (settings.extBlocksProfileBindings && typeof settings.extBlocksProfileBindings === 'object') {
        for (const preset of ['big', 'medium', 'small']) {
            if (settings.extBlocksProfileBindings[preset] === profileId) {
                settings.extBlocksProfileBindings[preset] = '';
            }
        }
    }
    return true;
}

// ----- Image/Video model keyword lists (used by providers.js) -----

export const IMAGE_MODEL_KEYWORDS = [
    'dall-e', 'midjourney', 'mj', 'journey', 'stable-diffusion', 'sdxl', 'flux',
    'imagen', 'drawing', 'paint', 'image', 'seedream', 'hidream', 'dreamshaper',
    'ideogram', 'nano-banana', 'nano banana', 'nano_banana', 'nanobanana', 'gpt-image', 'wanx', 'qwen',
];

export const VIDEO_MODEL_KEYWORDS = [
    'sora', 'kling', 'jimeng', 'veo', 'pika', 'runway', 'luma',
    'video', 'gen-3', 'minimax', 'cogvideo', 'mochi', 'seedance',
    'vidu', 'wan-ai', 'hunyuan', 'hailuo',
];

// ----- Endpoint constants (UI + provider helpers) -----

// Public-catalog fallback for places that cannot load models asynchronously.
// The main API settings UI loads the live catalog from Naistera's /api/models.
export const NANO_BANANA_3_IDS = Object.freeze({
    gemini: 'gemini-nano-banana-3',
    openrouter: 'google/gemini-nano-banana-3',
    naistera: 'nano-banana-3',
});

export const NAISTERA_MODELS = Object.freeze([
    'nano-banana-2',
    NANO_BANANA_3_IDS.naistera,
    'nano-banana-2-lite',
    'novelai-v4.5',
    'novelai-v5',
]);
export const NOVELAI_MODELS = Object.freeze([
    { value: 'nai-diffusion-5-full', text: 'NAI Diffusion V5 (Full)' },
    { value: 'nai-diffusion-5-full-medium', text: 'NAI Diffusion V5 (Full Medium)' },
    { value: 'nai-diffusion-5-curated', text: 'NAI Diffusion V5 (Curated)' },
    { value: 'nai-diffusion-4-5-full', text: 'NAI Diffusion V4.5 (Full)' },
    { value: 'nai-diffusion-4-5-curated', text: 'NAI Diffusion V4.5 (Curated)' },
    { value: 'nai-diffusion-4-full', text: 'NAI Diffusion V4 (Full)' },
    { value: 'nai-diffusion-4-curated-preview', text: 'NAI Diffusion V4 (Curated)' },
    { value: 'nai-diffusion-3', text: 'NAI Diffusion V3' },
    { value: 'nai-diffusion-furry-3', text: 'NAI Diffusion Furry V3' },
    { value: '__custom__', text: 'NovelAI V5 / Custom model ID' },
]);

export const NOVELAI_SAMPLERS = Object.freeze([
    'k_euler', 'k_euler_ancestral', 'k_dpmpp_2s_ancestral',
    'k_dpmpp_2m', 'k_dpmpp_2m_sde', 'k_dpmpp_sde', 'ddim',
]);

export const NOVELAI_SCHEDULERS = Object.freeze([
    'native', 'karras', 'exponential', 'polyexponential',
]);

export const NOVELAI_SIZES = Object.freeze([
    { value: 'Portrait', text: 'Portrait (832×1216)', width: 832, height: 1216 },
    { value: 'Landscape', text: 'Landscape (1216×832)', width: 1216, height: 832 },
    { value: 'Square', text: 'Square (1024×1024)', width: 1024, height: 1024 },
]);

export function resolveNovelaiSize(sizeValue) {
    return NOVELAI_SIZES.find(s => s.value === sizeValue) || NOVELAI_SIZES[0];
}

export const DEFAULT_ENDPOINTS = Object.freeze({
    naistera: 'https://naistera.org',
    openrouter: 'https://openrouter.ai/api/v1',
    electronhub: 'https://api.electronhub.ai',
    void: 'https://api.voidai.app',
});

export const ENDPOINT_PLACEHOLDERS = Object.freeze({
    openai: 'https://api.openai.com',
    gemini: 'https://generativelanguage.googleapis.com',
    openrouter: 'https://openrouter.ai/api/v1',
    electronhub: 'https://api.electronhub.ai',
    naistera: 'https://naistera.org',
    void: 'https://api.voidai.app',
});

// ----- Settings accessors -----

/**
 * Возвращает настройки расширения, создавая их при первом вызове
 * и добавляя недостающие дефолтные ключи (дешёвая миграция).
 */
export function getSettings() {
    const context = SillyTavern.getContext();

    if (!context.extensionSettings[MODULE_NAME]) {
        context.extensionSettings[MODULE_NAME] = structuredClone(defaultSettings);
    }

    const needsNovelaiNegativeDefaults = !Object.hasOwn(
        context.extensionSettings[MODULE_NAME],
        'novelaiNegativePresets',
    );

    // Ensure all default keys exist
    for (const key of Object.keys(defaultSettings)) {
        if (!Object.hasOwn(context.extensionSettings[MODULE_NAME], key)) {
            context.extensionSettings[MODULE_NAME][key] = defaultSettings[key];
        }
    }

    if (needsNovelaiNegativeDefaults) {
        context.extensionSettings[MODULE_NAME].novelaiNegativePresets = structuredClone(defaultSettings.novelaiNegativePresets);
        context.extensionSettings[MODULE_NAME].activeNovelaiNegativePresetId = 'novelai-negative-default';
        if (!String(context.extensionSettings[MODULE_NAME].novelaiNegativePrompt || '').trim()) {
            context.extensionSettings[MODULE_NAME].novelaiNegativePrompt = DEFAULT_NOVELAI_NEGATIVE_PROMPT;
        }
    }

    const settings = context.extensionSettings[MODULE_NAME];
    const rawExtBlocksBindings = settings.extBlocksProfileBindings;
    settings.extBlocksProfileBindings = {
        big: String(rawExtBlocksBindings?.big || ''),
        medium: String(rawExtBlocksBindings?.medium || ''),
        small: String(rawExtBlocksBindings?.small || ''),
    };
    settings.extBlocksPromptBindings = normalizeExtBlocksPromptBindings(settings.extBlocksPromptBindings);

    migrateNovelaiPresetsFormat(settings);

    return settings;
}

// Empty means active; __none__ disables the extension preset for that component.
export function normalizeExtBlocksPromptBindings(raw) {
    return Object.fromEntries(['big', 'medium', 'small'].map(preset => [preset,
        Object.fromEntries(['styleId', 'prefixId', 'suffixId'].map(key => [key,
            typeof raw?.[preset]?.[key] === 'string' ? raw[preset][key].trim() : '',
        ])),
    ]));
}
export function saveSettings() {
    const context = SillyTavern.getContext();
    context.saveSettingsDebounced();
}

/**
 * Removes obsolete embedded image copies that are no longer consumed by the
 * current character library / wardrobe implementation. Old avatar data is
 * cleared only after every image-bearing entry is confirmed as migrated and
 * no legacy avatar is still selected. An interrupted or partial migration
 * therefore leaves the source data untouched.
 */
export function cleanupObsoleteEmbeddedMedia(settings = getSettings()) {
    const report = {
        changed: false,
        avatars: 0,
        wardrobe: 0,
        hairstyles: 0,
        avatarsDeferred: false,
    };

    const legacyAvatars = Array.isArray(settings.avatarItems) ? settings.avatarItems : [];
    if (legacyAvatars.length > 0) {
        const migratedIds = new Set(
            (Array.isArray(settings.legacyAvatarLibraryMigratedIds)
                ? settings.legacyAvatarLibraryMigratedIds
                : [])
                .map(id => String(id || '').trim())
                .filter(Boolean),
        );
        const imageEntries = legacyAvatars.filter(item => String(item?.imageData || '').trim());
        const allImagesMigrated = imageEntries.every(item => {
            const id = String(item?.id || '').trim();
            return Boolean(id) && migratedIds.has(id);
        });
        const legacySelectionInactive = !settings.activeAvatarChar && !settings.activeAvatarUser;

        if (allImagesMigrated && legacySelectionInactive) {
            report.avatars = legacyAvatars.length;
            settings.avatarItems = [];
            report.changed = true;
        } else {
            report.avatarsDeferred = true;
        }
    }

    // These arrays belonged to superseded UI implementations. The live
    // wardrobe is stored under extension_settings.silly_wardrobe instead.
    if (Array.isArray(settings.swItems) && settings.swItems.length > 0) {
        report.wardrobe = settings.swItems.length;
        settings.swItems = [];
        report.changed = true;
    }
    if (Array.isArray(settings.hairstyleItems) && settings.hairstyleItems.length > 0) {
        report.hairstyles = settings.hairstyleItems.length;
        settings.hairstyleItems = [];
        report.changed = true;
    }

    if (report.changed) {
        iigLog(
            'INFO',
            `Removed obsolete embedded media: avatars=${report.avatars}, wardrobe=${report.wardrobe}, hairstyles=${report.hairstyles}`,
        );
    }
    if (report.avatarsDeferred) {
        iigLog('WARN', 'Legacy avatar cleanup deferred until every avatar is safely migrated and inactive');
    }
    return report;
}

// ----- Naistera helpers (знают про настройки, но не про провайдеров) -----

export function normalizeNaisteraModel(model) {
    const raw = String(model || '').trim().toLowerCase();
    if (!raw) return '';
    if (raw === 'grok pro') return 'grok-pro';
    if (raw === 'grok-pro') return 'grok-pro';
    if (raw === 'grok-imagine-pro') return 'grok-pro';
    if (raw === 'imagine-pro') return 'grok-pro';
    if (raw === 'nano-banana' || raw === 'nano banana') return 'nano-banana-2';
    if (raw === 'nano-banana-pro' || raw === 'nano banana pro') return 'nano-banana-2';
    if (raw === 'nano banana 2') return 'nano-banana-2';
    if (raw === 'nano banana 3' || raw === NANO_BANANA_3_IDS.gemini) return NANO_BANANA_3_IDS.naistera;
    if (raw === 'nano banana 2 lite') return 'nano-banana-2-lite';
    if (raw === 'novel ai' || raw === 'novelai') return 'novelai-v5';
    return raw;
}

export function naisteraModelSupportsReferences(model) {
    const normalized = normalizeNaisteraModel(model);
    return Boolean(normalized) && !normalized.startsWith('novelai') && normalized !== 'grok-pro';
}

export function shouldUseNaisteraVideoTest(model) {
    const normalized = normalizeNaisteraModel(model);
    return normalized === 'grok' || normalized === 'grok-pro' || normalized.startsWith('nano-banana');
}

export function normalizeNaisteraVideoFrequency(value) {
    const numeric = Number.parseInt(String(value ?? '').trim(), 10);
    if (!Number.isFinite(numeric) || numeric < 1) return 1;
    return Math.min(numeric, 999);
}

export function normalizeImageContextCount(value) {
    const numeric = Number.parseInt(String(value ?? '').trim(), 10);
    if (!Number.isFinite(numeric) || numeric < 1) return 1;
    return Math.min(numeric, MAX_CONTEXT_IMAGES);
}

export function getAssistantMessageOrdinal(messageId) {
    const context = SillyTavern.getContext();
    const chat = Array.isArray(context?.chat) ? context.chat : [];
    let ordinal = 0;
    for (let i = 0; i < chat.length; i++) {
        const message = chat[i];
        if (!message || message.is_user || message.is_system) {
            continue;
        }
        ordinal += 1;
        if (i === messageId) {
            return ordinal;
        }
    }
    return Math.max(1, messageId + 1);
}

export function shouldTriggerNaisteraVideoForMessage(messageId, everyN) {
    const normalizedEveryN = normalizeNaisteraVideoFrequency(everyN);
    if (normalizedEveryN <= 1) return true;
    const ordinal = getAssistantMessageOrdinal(messageId);
    return ordinal % normalizedEveryN === 0;
}

// ----- NovelAI presets helpers -----

/**
 * Migration: old presets had { id, name, tags: string } where `tags` was
 * the replacement text. New format uses `value` for content and `tags` as
 * classification array (like styles). Run before factory ensure.
 */
export function migrateNovelaiPresetsFormat(settings = getSettings()) {
    if (!Array.isArray(settings.novelaiPresets)) return;
    let migrated = false;
    for (const raw of settings.novelaiPresets) {
        if (!raw || typeof raw !== 'object') continue;
        if (typeof raw.tags === 'string' && !Object.hasOwn(raw, 'value')) {
            raw.value = raw.tags;
            raw.tags = [];
            raw.favorite = false;
            raw.createdAt = raw.createdAt || 0;
            migrated = true;
        }
    }
    if (migrated) iigLog('INFO', 'Migrated NovelAI presets to new format (tags string → value)');
}

/**
 * Applies preset substitutions to a prompt string.
 * For each preset, replaces occurrences of the trigger word (case-insensitive,
 * whole word) with the preset's value (replacement text).
 */
export function applyNovelaiPresets(prompt, settings = getSettings()) {
    const presets = ensureNovelaiPresets(settings);
    if (presets.length === 0) return prompt;

    let result = prompt;
    for (const preset of presets) {
        if (!preset.enabled || !preset.name || !preset.value) continue;
        const escaped = preset.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const regex = new RegExp(`\\b${escaped}\\b`, 'gi');
        result = result.replace(regex, preset.value);
    }
    return result;
}

// ----- Endpoint normalization -----

export function getEndpointPlaceholder(apiType) {
    return ENDPOINT_PLACEHOLDERS[apiType] || 'https://api.example.com';
}

export function normalizeConfiguredEndpoint(apiType, endpoint) {
    const trimmed = String(endpoint || '').trim().replace(/\/+$/, '');
    if (!trimmed) {
        if (apiType === 'naistera') return DEFAULT_ENDPOINTS.naistera;
        if (apiType === 'void') return DEFAULT_ENDPOINTS.void;
        if (apiType === 'openrouter') return DEFAULT_ENDPOINTS.openrouter;
        if (apiType === 'electronhub') return DEFAULT_ENDPOINTS.electronhub;
        return '';
    }
    if (apiType === 'naistera') {
        return trimmed.replace(/\/api\/generate$/i, '');
    }

    return trimmed;
}

export function shouldReplaceEndpointForApiType(apiType, endpoint) {
    const trimmed = String(endpoint || '').trim();
    if (!trimmed) return true;

    // Если в endpoint уже записан чужой дефолт из ENDPOINT_PLACEHOLDERS —
    // значит юзер переключает тип API и не правил endpoint вручную. В этом
    // случае заменяем на дефолт нового типа. Сравниваем без протокола/слэшей,
    // чтобы поймать и `https://api.openai.com` и `https://api.openai.com/`.
    const norm = trimmed.replace(/^https?:\/\//i, '').replace(/\/+$/, '').toLowerCase();
    for (const [type, url] of Object.entries(ENDPOINT_PLACEHOLDERS)) {
        if (type === apiType) continue;
        const otherNorm = String(url).replace(/^https?:\/\//i, '').replace(/\/+$/, '').toLowerCase();
        if (norm === otherNorm) {
            return true;
        }
    }

    // Оригинальная Naistera-ветка (не трогать).
    if (apiType !== 'naistera') return false;
    return /\/v1\/images\/generations\/?$/i.test(trimmed)
        || /\/v1\/models\/?$/i.test(trimmed)
        || /\/v1beta\/models\//i.test(trimmed);
}

export function getEffectiveEndpoint(settings = getSettings()) {
    return normalizeConfiguredEndpoint(settings.apiType, settings.endpoint);
}

// ----- Styles -----

export function ensureStyleTags(settings = getSettings()) {
    if (!Array.isArray(settings.styleTags)) {
        settings.styleTags = ['GPT', 'Nano Banana', 'NovelAI'];
    }
    settings.styleTags = settings.styleTags
        .map((tag) => String(tag || '').trim())
        .filter(Boolean);
    if (settings.styleTags.length === 0) {
        settings.styleTags = ['GPT', 'Nano Banana', 'NovelAI'];
    }
    return settings.styleTags;
}

export function addStyleTag(tagName, settings = getSettings()) {
    const tags = ensureStyleTags(settings);
    const name = String(tagName || '').trim();
    if (!name) return false;
    if (tags.some((t2) => t2.toLowerCase() === name.toLowerCase())) return false;
    tags.push(name);
    return true;
}

export function removeStyleTag(tagName, settings = getSettings()) {
    const tags = ensureStyleTags(settings);
    const idx = tags.findIndex((t2) => t2 === tagName);
    if (idx === -1) return false;
    tags.splice(idx, 1);
    for (const style of ensureStyles(settings)) {
        const si = style.tags.indexOf(tagName);
        if (si !== -1) style.tags.splice(si, 1);
    }
    return true;
}

// ---- Avatar tags ----

export function ensureAvatarTags(settings = getSettings()) {
    if (!Array.isArray(settings.avatarTags)) settings.avatarTags = [];
    settings.avatarTags = settings.avatarTags.map((t) => String(t || '').trim()).filter(Boolean);
    return settings.avatarTags;
}

export function addAvatarTag(tagName, settings = getSettings()) {
    const tags = ensureAvatarTags(settings);
    const name = String(tagName || '').trim();
    if (!name || tags.some((t) => t.toLowerCase() === name.toLowerCase())) return false;
    tags.push(name);
    return true;
}

export function removeAvatarTag(tagName, settings = getSettings()) {
    const tags = ensureAvatarTags(settings);
    const idx = tags.findIndex((t) => t === tagName);
    if (idx === -1) return false;
    tags.splice(idx, 1);
    const items = Array.isArray(settings.avatarItems) ? settings.avatarItems : [];
    for (const item of items) {
        if (!Array.isArray(item.tags)) continue;
        const si = item.tags.indexOf(tagName);
        if (si !== -1) item.tags.splice(si, 1);
    }
    return true;
}

export function ensureStyles(settings = getSettings()) {
    if (!Array.isArray(settings.styles)) {
        const migratedPresets = Array.isArray(settings.stylePresets) ? settings.stylePresets : [];
        settings.styles = migratedPresets.map((preset) => ({
            id: String(preset?.id || `iig-style-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`),
            name: String(preset?.name || '').trim(),
            value: String(preset?.style || '').trim(),
            favorite: false,
            createdAt: 0,
            tags: [],
        }));
    }

    settings.styles = settings.styles.map((style, index) => ({
        id: String(style?.id || `iig-style-${Date.now()}-${index}-${Math.random().toString(36).slice(2, 8)}`),
        name: String(style?.name || t`Style ${index + 1}`).trim() || t`Style ${index + 1}`,
        value: String(style?.value ?? style?.style ?? '').trim(),
        favorite: style?.favorite === true,
        createdAt: Number.isFinite(style?.createdAt) ? style.createdAt : 0,
        tags: Array.isArray(style?.tags) ? style.tags.filter((t2) => typeof t2 === 'string' && t2.trim()) : [],
    }));

    if (!settings.styles.some((style) => style.id === settings.activeStyleId)) {
        settings.activeStyleId = '';
    }

    return settings.styles;
}

export function createStyle(name = '') {
    const settings = getSettings();
    const styles = ensureStyles(settings);
    const style = {
        id: `iig-style-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        name: String(name || '').trim() || t`Style ${styles.length + 1}`,
        value: '',
        favorite: false,
        createdAt: Date.now(),
        tags: [],
    };
    styles.push(style);
    settings.activeStyleId = style.id;
    return style;
}

export function toggleStyleFavorite(styleId) {
    const settings = getSettings();
    const style = ensureStyles(settings).find((item) => item.id === styleId);
    if (!style) return null;
    style.favorite = !style.favorite;
    return style;
}

export function getActiveStyle(settings = getSettings()) {
    const styles = ensureStyles(settings);
    return styles.find((style) => style.id === settings.activeStyleId) || null;
}

export function updateStyle(styleId, patch) {
    const settings = getSettings();
    const style = ensureStyles(settings).find((item) => item.id === styleId);
    if (!style) {
        return null;
    }

    if (Object.hasOwn(patch, 'name')) {
        style.name = String(patch.name || '').trim() || style.name;
    }
    if (Object.hasOwn(patch, 'value')) {
        style.value = String(patch.value || '').trim();
    }
    if (Object.hasOwn(patch, 'favorite')) {
        style.favorite = Boolean(patch.favorite);
    }
    if (Object.hasOwn(patch, 'tags') && Array.isArray(patch.tags)) {
        style.tags = patch.tags.filter((t2) => typeof t2 === 'string' && t2.trim());
    }

    return style;
}

export function removeStyle(styleId) {
    const settings = getSettings();
    const styles = ensureStyles(settings);
    const index = styles.findIndex((item) => item.id === styleId);
    if (index === -1) {
        return false;
    }

    styles.splice(index, 1);
    if (settings.activeStyleId === styleId) {
        settings.activeStyleId = styles[0]?.id || '';
    }
    return true;
}

// ----- Generic preset CRUD factory (prefixes / suffixes) -----

function makePresetOps(collectionKey, activeIdKey, label) {
    function ensure(settings = getSettings()) {
        if (!Array.isArray(settings[collectionKey])) {
            settings[collectionKey] = [];
        }
        settings[collectionKey] = settings[collectionKey].map((raw, index) => ({
            id: String(raw?.id || `iig-${collectionKey}-${Date.now()}-${index}-${Math.random().toString(36).slice(2, 8)}`),
            name: String(raw?.name || `${label} ${index + 1}`).trim() || `${label} ${index + 1}`,
            value: String(raw?.value ?? '').trim(),
            favorite: raw?.favorite === true,
            enabled: raw?.enabled !== false,
            createdAt: Number.isFinite(raw?.createdAt) ? raw.createdAt : 0,
            tags: Array.isArray(raw?.tags) ? raw.tags.filter((t2) => typeof t2 === 'string' && t2.trim()) : [],
        }));
        if (!settings[collectionKey].some((item) => item.id === settings[activeIdKey])) {
            settings[activeIdKey] = '';
        }
        return settings[collectionKey];
    }

    function create(name = '') {
        const settings = getSettings();
        const items = ensure(settings);
        const item = {
            id: `iig-${collectionKey}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            name: String(name || '').trim() || `${label} ${items.length + 1}`,
            value: '',
            favorite: false,
            enabled: true,
            createdAt: Date.now(),
            tags: [],
        };
        items.push(item);
        settings[activeIdKey] = item.id;
        return item;
    }

    function getActive(settings = getSettings()) {
        const items = ensure(settings);
        return items.find((item) => item.id === settings[activeIdKey]) || null;
    }

    function update(id, patch) {
        const settings = getSettings();
        const item = ensure(settings).find((i) => i.id === id);
        if (!item) return null;
        if (Object.hasOwn(patch, 'name')) item.name = String(patch.name || '').trim() || item.name;
        if (Object.hasOwn(patch, 'value')) item.value = String(patch.value || '').trim();
        if (Object.hasOwn(patch, 'favorite')) item.favorite = Boolean(patch.favorite);
        if (Object.hasOwn(patch, 'enabled')) item.enabled = Boolean(patch.enabled);
        if (Object.hasOwn(patch, 'tags') && Array.isArray(patch.tags)) {
            item.tags = patch.tags.filter((t2) => typeof t2 === 'string' && t2.trim());
        }
        return item;
    }

    function remove(id) {
        const settings = getSettings();
        const items = ensure(settings);
        const index = items.findIndex((i) => i.id === id);
        if (index === -1) return false;
        items.splice(index, 1);
        if (settings[activeIdKey] === id) {
            settings[activeIdKey] = items[0]?.id || '';
        }
        return true;
    }

    function toggleFavorite(id) {
        const settings = getSettings();
        const item = ensure(settings).find((i) => i.id === id);
        if (!item) return null;
        item.favorite = !item.favorite;
        return item;
    }

    return { ensure, create, getActive, update, remove, toggleFavorite };
}

const _prefixOps = makePresetOps('prefixes', 'activePrefixId', 'Prefix');
export const ensurePrefixes = _prefixOps.ensure;
export const createPrefix = _prefixOps.create;
export const getActivePrefix = _prefixOps.getActive;
export const updatePrefix = _prefixOps.update;
export const removePrefix = _prefixOps.remove;
export const togglePrefixFavorite = _prefixOps.toggleFavorite;

const _suffixOps = makePresetOps('suffixes', 'activeSuffixId', 'Suffix');
export const ensureSuffixes = _suffixOps.ensure;
export const createSuffix = _suffixOps.create;
export const getActiveSuffix = _suffixOps.getActive;
export const updateSuffix = _suffixOps.update;
export const removeSuffix = _suffixOps.remove;
export const toggleSuffixFavorite = _suffixOps.toggleFavorite;

const _naiPresetOps = makePresetOps('novelaiPresets', 'activeNovelaiPresetId', 'NAI Preset');
export const ensureNovelaiPresets = _naiPresetOps.ensure;
export const createNovelaiPreset = _naiPresetOps.create;
export const getActiveNovelaiPreset = _naiPresetOps.getActive;
export const updateNovelaiPreset = _naiPresetOps.update;
export const removeNovelaiPreset = _naiPresetOps.remove;
export const toggleNovelaiPresetFavorite = _naiPresetOps.toggleFavorite;

const _naiNegativePresetOps = makePresetOps('novelaiNegativePresets', 'activeNovelaiNegativePresetId', 'Negative preset');
export const ensureNovelaiNegativePresets = _naiNegativePresetOps.ensure;
export const createNovelaiNegativePreset = _naiNegativePresetOps.create;
export const getActiveNovelaiNegativePreset = _naiNegativePresetOps.getActive;
export const updateNovelaiNegativePreset = _naiNegativePresetOps.update;
export const removeNovelaiNegativePreset = _naiNegativePresetOps.remove;

// ----- Last request snapshot (in-memory, NOT persisted) -----

/**
 * Снимок последнего запроса генерации для UI «Show last request».
 * Живёт только в памяти страницы: при перезагрузке SillyTavern сбрасывается.
 * НЕ входит в defaultSettings и НЕ сохраняется в `context.extensionSettings`.
 *
 * @type {null | {
 *   timestamp: number,
 *   prompt: string,
 *   references: Array<{ dataUrl: string, label: string }>,
 *   metadata: {
 *     provider: string,
 *     apiType: string,
 *     model: string,
 *     aspectRatio?: string,
 *     imageSize?: string,
 *     size?: string,
 *     quality?: string,
 *     refInstructionApplied: boolean,
 *   }
 * }}
 */
let lastRequestSnapshot = null;

export function setLastRequestSnapshot(snapshot) {
    lastRequestSnapshot = snapshot || null;
}

export function getLastRequestSnapshot() {
    return lastRequestSnapshot;
}

export function clearLastRequestSnapshot() {
    lastRequestSnapshot = null;
}

// ----- Ref instruction -----

/**
 * Возвращает актуальную «критическую инструкцию» для провайдера или пустую
 * строку, если юзер её выключил. Пустое значение `refInstruction` trimmed до
 * нуля тоже трактуется как «выключено», чтобы случайный clear textarea не
 * ломал логику `if (refInstruction)` в провайдерах.
 */
export function getEffectiveRefInstruction(settings = getSettings()) {
    if (settings.refInstructionEnabled === false) {
        return '';
    }
    const raw = String(settings.refInstruction ?? '').trim();
    return raw || DEFAULT_REF_INSTRUCTION;
}

// ----- Lorebooks & additional references -----

/**
 * Генерирует стабильный id для ref-записи (нужен для drag-reorder и
 * детерминированных операций UI).
 */
function makeReferenceId() {
    return `iig-ref-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function makeLorebookId() {
    return `iig-lb-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Нормализует строку с secondary-ключами в массив. Разделитель — запятая,
 * игнорируем пустые и повторяющиеся (после нормализации). Оставляем
 * comma-separated строку в хранилище — в matcher разбирается по месту.
 */
export function normalizeSecondaryKeysString(raw) {
    return String(raw || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .join(', ');
}

/**
 * Нормализует имя группы. Пустое → '' (ungrouped).
 */
export function normalizeGroupName(raw) {
    return String(raw || '').trim();
}

/**
 * Нормализует одну ref-запись: добавляет id, приводит поля к ожидаемым типам,
 * применяет defaults для новых полей из v2.0 (group / priority / regex / etc).
 */
function normalizeReferenceEntry(raw) {
    const priorityRaw = Number.parseInt(String(raw?.priority ?? 0), 10);
    return {
        id: String(raw?.id || '').trim() || makeReferenceId(),
        name: String(raw?.name || '').trim(),
        description: String(raw?.description || '').trim(),
        imagePath: String(raw?.imagePath || '').trim(),
        matchMode: raw?.matchMode === 'always' ? 'always' : 'match',
        enabled: raw?.enabled !== false,
        group: normalizeGroupName(raw?.group),
        priority: Number.isFinite(priorityRaw) ? priorityRaw : 0,
        useRegex: raw?.useRegex === true,
        secondaryKeys: normalizeSecondaryKeysString(raw?.secondaryKeys),
    };
}

/**
 * Нормализует массив refs одного лорбука + применяет hard-cap.
 */
function normalizeReferencesArrayInternal(raw) {
    const arr = Array.isArray(raw) ? raw : [];
    return arr.slice(0, MAX_ADDITIONAL_REFERENCES).map(normalizeReferenceEntry);
}

/**
 * Нормализует структуру `settings.lorebooks`: добавляет id / enabled / meta,
 * приводит refs к каноничному виду. Гарантирует как минимум один лорбук
 * («My library») — если массив пустой.
 *
 * Валидирует `activeLorebookId`: если он указывает на удалённый/отсутствующий
 * лорбук — выставляется первый существующий.
 */
export function ensureLorebooks(settings = getSettings()) {
    if (!Array.isArray(settings.lorebooks)) {
        settings.lorebooks = [];
    }

    settings.lorebooks = settings.lorebooks.map((raw) => ({
        id: String(raw?.id || '').trim() || makeLorebookId(),
        name: String(raw?.name || '').trim() || 'Untitled',
        enabled: raw?.enabled !== false,
        refs: normalizeReferencesArrayInternal(raw?.refs),
        meta: {
            sourceUrl: String(raw?.meta?.sourceUrl || '').trim(),
            importedAt: Number.isFinite(raw?.meta?.importedAt) ? raw.meta.importedAt : null,
            version: Number.isFinite(raw?.meta?.version) ? raw.meta.version : null,
        },
    }));

    if (settings.lorebooks.length === 0) {
        settings.lorebooks.push({
            id: makeLorebookId(),
            name: 'My library',
            enabled: true,
            refs: [],
            meta: { sourceUrl: '', importedAt: null, version: null },
        });
    }

    if (!settings.lorebooks.some((lb) => lb.id === settings.activeLorebookId)) {
        settings.activeLorebookId = settings.lorebooks[0].id;
    }

    return settings.lorebooks;
}

/**
 * One-time migration из старого `settings.additionalReferences` (flat array)
 * в `settings.lorebooks[0]`. Вызывается из init. Идемпотентно.
 */
export function migrateAdditionalReferencesToLorebook(settings = getSettings()) {
    ensureLorebooks(settings);

    const legacyRefs = Array.isArray(settings.additionalReferences) ? settings.additionalReferences : [];
    if (legacyRefs.length === 0) {
        settings.additionalReferences = [];
        return false;
    }

    // Переливаем в refs первого лорбука (обычно «My library»). Существующие
    // refs в лорбуке сохраняются, legacy добавляются в конец (не перезаписывают).
    const target = settings.lorebooks[0];
    const existingIds = new Set(target.refs.map((r) => r.id));
    const migrated = normalizeReferencesArrayInternal(legacyRefs)
        .filter((r) => !existingIds.has(r.id));
    target.refs = target.refs.concat(migrated).slice(0, MAX_ADDITIONAL_REFERENCES);

    // Очищаем legacy-поле после успешной миграции.
    settings.additionalReferences = [];
    iigLog('INFO', `Migrated ${migrated.length} additional references to lorebook "${target.name}"`);
    return true;
}

/**
 * Возвращает активный лорбук (тот, что редактируется в UI) или первый, если
 * `activeLorebookId` битый. Никогда не возвращает null при валидном settings.
 */
export function getActiveLorebook(settings = getSettings()) {
    const lorebooks = ensureLorebooks(settings);
    return lorebooks.find((lb) => lb.id === settings.activeLorebookId) || lorebooks[0] || null;
}

/**
 * Массив refs активного лорбука (read-write: мутация возвращённого массива
 * изменит state в settings).
 *
 * Имя `ensureAdditionalReferencesArray` сохранено ради минимальной diff — до
 * миграции все consumer-места считали это главным массивом refs. Теперь оно
 * эквивалентно «refs активного лорбука».
 */
export function ensureAdditionalReferencesArray(settings = getSettings()) {
    const active = getActiveLorebook(settings);
    if (!active) {
        return [];
    }
    active.refs = normalizeReferencesArrayInternal(active.refs);
    return active.refs;
}

// Name used by sillyimages-master 2.0 reference/library modules.
export function getActiveLorebookReferences(settings = getSettings()) {
    return ensureAdditionalReferencesArray(settings);
}

/**
 * Все refs из всех enabled лорбуков в один плоский массив. Matcher использует
 * это для поиска совпадений по prompt. Порядок сохраняет: refs внутри лорбука
 * в исходном порядке, лорбуки — в порядке массива `settings.lorebooks`.
 *
 * К каждому ref добавляется «невидимое» поле `_lorebookName` (underscore-
 * префикс, чтобы не путали с persisted-полями). UI/debug используют это
 * чтобы показать, из какого лорбука пришёл сматченный ref.
 */
export function getAllEnabledLorebookReferences(settings = getSettings()) {
    const lorebooks = ensureLorebooks(settings);
    const result = [];
    for (const lb of lorebooks) {
        if (!lb.enabled) continue;
        for (const ref of lb.refs) {
            result.push({ ...ref, _lorebookName: lb.name });
        }
    }
    return result;
}

/**
 * Возвращает массив уникальных имён групп из refs активного лорбука в порядке
 * первого появления. Пустая группа ('') не включается.
 */
export function getAdditionalReferenceGroups(settings = getSettings()) {
    const refs = ensureAdditionalReferencesArray(settings);
    const seen = new Set();
    const groups = [];
    for (const ref of refs) {
        const name = normalizeGroupName(ref.group);
        if (!name || seen.has(name)) continue;
        seen.add(name);
        groups.push(name);
    }
    return groups;
}

// ----- Lorebook CRUD -----

export function createLorebook(name, settings = getSettings()) {
    ensureLorebooks(settings);
    const lorebook = {
        id: makeLorebookId(),
        name: String(name || '').trim() || `Lorebook ${settings.lorebooks.length + 1}`,
        enabled: true,
        refs: [],
        meta: { sourceUrl: '', importedAt: Date.now(), version: null },
    };
    settings.lorebooks.push(lorebook);
    settings.activeLorebookId = lorebook.id;
    return lorebook;
}

export function renameLorebook(lorebookId, newName, settings = getSettings()) {
    const lb = ensureLorebooks(settings).find((x) => x.id === lorebookId);
    if (!lb) return null;
    lb.name = String(newName || '').trim() || lb.name;
    return lb;
}

export function setLorebookEnabled(lorebookId, enabled, settings = getSettings()) {
    const lb = ensureLorebooks(settings).find((x) => x.id === lorebookId);
    if (!lb) return null;
    lb.enabled = Boolean(enabled);
    return lb;
}

/**
 * Удаляет лорбук. Запрещает удаление последнего. Если удалённый был активным —
 * активным становится первый оставшийся.
 */
export function removeLorebook(lorebookId, settings = getSettings()) {
    const lorebooks = ensureLorebooks(settings);
    if (lorebooks.length <= 1) return false;
    const index = lorebooks.findIndex((x) => x.id === lorebookId);
    if (index === -1) return false;
    lorebooks.splice(index, 1);
    if (settings.activeLorebookId === lorebookId) {
        settings.activeLorebookId = lorebooks[0]?.id || '';
    }
    return true;
}

export function setActiveLorebook(lorebookId, settings = getSettings()) {
    const lb = ensureLorebooks(settings).find((x) => x.id === lorebookId);
    if (!lb) return null;
    settings.activeLorebookId = lb.id;
    return lb;
}
