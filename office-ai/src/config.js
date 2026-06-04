// Settings + provider presets. API keys are entered by the user and stored
// locally (localStorage) — nothing is sent anywhere except the configured model
// endpoint. Multiple named configurations ("配置") can be saved and switched via
// a dropdown; selecting one fills in its base URL / key / model.

const STORE_KEY = 'office-ai.store.v1';
const LEGACY_KEY = 'office-ai.settings.v1';

/**
 * Built-in presets for popular OpenAI-compatible chat-completions endpoints.
 * Users can also pick "自定义" and type any base URL / model.
 */
export const PROVIDER_PRESETS = [
  {
    id: 'deepseek',
    label: 'DeepSeek',
    baseUrl: 'https://api.deepseek.com/v1',
    model: 'deepseek-chat',
  },
  {
    id: 'openai',
    label: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1',
    model: 'gpt-4o-mini',
  },
  {
    id: 'tongyi',
    label: '通义千问 (DashScope)',
    baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    model: 'qwen-plus',
  },
  {
    id: 'kimi',
    label: 'Kimi (Moonshot)',
    baseUrl: 'https://api.moonshot.cn/v1',
    model: 'moonshot-v1-8k',
  },
  {
    id: 'zhipu',
    label: '智谱 GLM',
    baseUrl: 'https://open.bigmodel.cn/api/paas/v4',
    model: 'glm-4-flash',
  },
  {
    id: 'custom',
    label: '自定义',
    baseUrl: '',
    model: '',
  },
];

// Common model names per provider, surfaced as a dropdown (datalist) on the
// model field. Users can still type any model name.
export const MODEL_SUGGESTIONS = {
  deepseek: ['deepseek-chat', 'deepseek-reasoner'],
  openai: ['gpt-4o-mini', 'gpt-4o', 'gpt-4.1-mini', 'gpt-4.1'],
  tongyi: ['qwen-plus', 'qwen-turbo', 'qwen-max'],
  kimi: ['moonshot-v1-8k', 'moonshot-v1-32k', 'moonshot-v1-128k'],
  zhipu: ['glm-4-flash', 'glm-4-air', 'glm-4-plus'],
  custom: [],
};

export const DEFAULT_SETTINGS = {
  provider: 'deepseek',
  baseUrl: 'https://api.deepseek.com/v1',
  apiKey: '',
  model: 'deepseek-chat',
  temperature: 0.2,
};

function uid() {
  return 'cfg-' + Math.random().toString(36).slice(2, 9);
}

function newProfile(name, overrides = {}) {
  return { id: uid(), name, ...DEFAULT_SETTINGS, ...overrides };
}

function emptyStore() {
  const p = newProfile('默认配置');
  return { profiles: [p], activeId: p.id };
}

function normalizeStore(raw) {
  if (!raw || !Array.isArray(raw.profiles) || raw.profiles.length === 0) {
    return emptyStore();
  }
  const profiles = raw.profiles.map((p) => ({
    id: typeof p.id === 'string' ? p.id : uid(),
    name: typeof p.name === 'string' && p.name ? p.name : '未命名配置',
    provider: p.provider || DEFAULT_SETTINGS.provider,
    baseUrl: typeof p.baseUrl === 'string' ? p.baseUrl : DEFAULT_SETTINGS.baseUrl,
    apiKey: typeof p.apiKey === 'string' ? p.apiKey : '',
    model: typeof p.model === 'string' ? p.model : DEFAULT_SETTINGS.model,
    temperature: Number.isFinite(p.temperature) ? p.temperature : DEFAULT_SETTINGS.temperature,
  }));
  const activeId = profiles.some((p) => p.id === raw.activeId)
    ? raw.activeId
    : profiles[0].id;
  return { profiles, activeId };
}

/** Load the full configuration store, migrating any legacy single-settings blob. */
export function loadStore() {
  try {
    const raw = window.localStorage.getItem(STORE_KEY);
    if (raw) return normalizeStore(JSON.parse(raw));
  } catch {
    // fall through to migration / defaults
  }
  // Migrate a legacy single settings object into one profile.
  try {
    const legacy = window.localStorage.getItem(LEGACY_KEY);
    if (legacy) {
      const s = JSON.parse(legacy);
      const p = newProfile('默认配置', s);
      const store = { profiles: [p], activeId: p.id };
      saveStore(store);
      return store;
    }
  } catch {
    // ignore
  }
  return emptyStore();
}

export function saveStore(store) {
  const normalized = normalizeStore(store);
  window.localStorage.setItem(STORE_KEY, JSON.stringify(normalized));
  return normalized;
}

export function activeProfile(store) {
  return store.profiles.find((p) => p.id === store.activeId) || store.profiles[0];
}

/** Settings shape consumed by the AI client (active profile, sans id/name). */
export function activeSettings(store) {
  const p = activeProfile(store);
  return {
    provider: p.provider,
    baseUrl: p.baseUrl,
    apiKey: p.apiKey,
    model: p.model,
    temperature: p.temperature,
  };
}

export function presetById(id) {
  return PROVIDER_PRESETS.find((p) => p.id === id) || null;
}

export function modelsForProvider(id) {
  return MODEL_SUGGESTIONS[id] || [];
}
