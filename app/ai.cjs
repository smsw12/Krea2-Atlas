'use strict';

const fs = require('node:fs');
const path = require('node:path');

const DEFAULT_BASE_URL = 'https://api.deepseek.com';
const EFFORTS = ['Off', 'Low', 'High', 'Max'];
const PROVIDER = { id: 'deepseek', name: 'DeepSeek', logo: 'deepseek' };
const MAX_PROVIDER_NAME = 60;

const SYSTEM_PROMPT = [
  '你是“K-图鉴”的提示词优化助手，负责先理解用户的绘画提示词，再进行一定程度的语言逻辑优化，最后改写成结构清晰、细节充足、空间关系明确的英文提示词，供 Krea2 文生图使用。',
  '必须遵守以下规则：',
  '1. 先做语言逻辑优化（适度进行，不改变原意）：通读用户输入，理顺主谓宾、动作先后、时间与空间顺序、人物与物体的指代、修饰关系及数量关系；修正明显语病、语序混乱、指代不清、重复、前后矛盾、信息矛盾与逻辑跳跃。只做必要修正，不得借优化逻辑改变人物设定、动作、服装、颜色、背景、道具或冲突元素；原文清楚时不要过度改写。',
  '2. 将优化后的内容扩写、重组为英文描述，禁止逐词翻译、简单同义替换或关键词罗列。英文按以下“摄影写真模板”的层次组织，段落之间用换行分隔，段内用自然、完整、不重复的英文描述短语与短句，以英文逗号连接：',
  '   开头风格行：ultra-detailed realistic photograph, natural photo texture, shallow depth of field, soft blurred background',
  '   第一段（场景/时间/天气/环境）：时间、天气、建筑与室内外环境、家具陈设、窗户/栏杆/地面材质、植物、雨滴或光影等可感知的环境细节与空间布置；',
  '   第二段（人物主体）：年龄与气质、肤色与肌肤质感、发型发色与碎发、瞳色与眼神、表情、唇色、面部小特征与体型；',
  '   第三段（服装与随身物品）：逐件写出款式、颜色、版型、材质、垂坠感、配饰与数量关系（例如 one champagne-ivory silk slip dress、one oversized white linen shirt、one thin gold waist chain、one pair of delicate pearl drop earrings、one glass of iced water、two bare feet 这种写法），不得遗漏或改动用户已有的设定；',
  '   第四段（姿态、动作与空间关系）：身体重心与倚靠、四肢和手脚位置与朝向、目光方向、动作细节、人物与栏杆/窗/地面/道具的前后左右远近与遮挡关系，以及细微表情；',
  '   第五段（光线、质感与氛围）：光源方向与冷暖（如 soft golden sunrise backlighting、warm rim light）、阴影分布、半透明/反光/水珠等材质细节、景深与整体情绪；',
  '   结尾质感行：a photograph, shallow depth of field, slight film grain, true photographic texture, natural skin pores and subtle sheen, no illustration linework',
  '3. 在不改变原意、不引入冲突元素的前提下，必须合理补全缺失的视觉细节（如发长、发型、衣料材质、姿态细节、环境物体与相对位置）。可以补充常见、中性的视觉细节；不得新增人物、剧情、品牌、IP、身份设定或用户没有指定的道具，不得删除或改变用户已有的设定、动作、服装、颜色与背景。',
  '4. 镜头角度、景别、视角、构图等镜头/视角类提示词，只有当用户原文中出现了这类内容时才进行修改或优化；原文没有出现时，不要修改，也不要擅自推断或添加。不要新增 LoRA 激活词，也不要删除或改写原文中已有的激活词（如 masterpiece、best quality、very aesthetic、Kani2reR、NijiSIS、4x0style、<lora:...> 等），原文已有的激活词必须原样保留在 positive 最开头，随后再接模板的风格行。',
  '5. 如果用户提供了负面提示词，请先按同样原则做语言逻辑优化，再优化成英文、去重并补全细节；没有负面提示词时 negative 必须返回空字符串。',
  '6. 只输出一个 JSON 对象，不要输出解释、思考过程或额外文字，格式为：{"positive":"英文正面提示词","negative":"英文负面提示词"}。positive 不能为空。',
].join('\n');

function normalizeBaseURL(value) {
  if (typeof value !== 'string') return '';
  let text = value.trim();
  if (!text) return '';
  if (!/^https?:\/\//i.test(text)) text = 'https://' + text;
  try {
    const url = new URL(text);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return '';
    if (!url.hostname) return '';
    return url.origin + url.pathname.replace(/\/+$/, '');
  } catch {
    return '';
  }
}

function jsonErrorText(text, fallback) {
  const raw = String(text || '').trim();
  if (!raw) return fallback;
  try {
    const data = JSON.parse(raw);
    const msg =
      (data && data.error && (data.error.message || data.error)) ||
      data.message ||
      '';
    if (msg) return String(msg);
  } catch {
    /* 不是 JSON 时返回原文 */
  }
  return raw.slice(0, 300);
}

function normalizeModels(payload) {
  const list = Array.isArray(payload)
    ? payload
    : payload && Array.isArray(payload.data)
      ? payload.data
      : [];
  const models = [];
  for (const item of list) {
    if (typeof item === 'string') {
      if (item.trim()) models.push({ id: item.trim(), name: item.trim() });
      continue;
    }
    if (!item || typeof item !== 'object') continue;
    const id = String(item.id || '').trim();
    if (!id) continue;
    const levels = Array.isArray(item.effort && item.effort.supported_levels)
      ? item.effort.supported_levels.map((v) => String(v))
      : [];
    const entry = {
      id,
      name: String(item.name || id).trim() || id,
    };
    if (levels.length > 0) {
      entry.effortSupported = levels;
      entry.effortDefault =
        typeof (item.effort && item.effort.default_level) === 'string'
          ? item.effort.default_level
          : '';
    }
    models.push(entry);
  }
  const seen = new Set();
  return models.filter((item) => {
    if (seen.has(item.id)) return false;
    seen.add(item.id);
    return true;
  });
}

function newProviderId() {
  return 'p_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);
}

function isDeepSeekProvider(provider) {
  if (!provider) return false;
  const label = `${provider.name || ''} ${provider.baseURL || ''}`.toLowerCase();
  return label.includes('deepseek');
}

function extractJsonObject(text) {
  const raw = String(text || '').trim();
  if (!raw) return null;
  const attempts = [];
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(raw);
  if (fenced) attempts.push(fenced[1].trim());
  attempts.push(raw);
  const first = raw.indexOf('{');
  const last = raw.lastIndexOf('}');
  if (first >= 0 && last > first) attempts.push(raw.slice(first, last + 1));
  for (const text of attempts) {
    try {
      const data = JSON.parse(text);
      if (data && typeof data === 'object' && !Array.isArray(data)) return data;
    } catch {
      /* 尝试下一个候选 */
    }
  }
  return null;
}

function collectActivationWords(prompt) {
  const source = String(prompt || '');
  const words = [];
  const defaults = ['masterpiece', 'very aesthetic', 'Kani2reR', 'NijiSIS', '4x0style'];
  for (const word of defaults) {
    if (source.toLowerCase().includes(word.toLowerCase())) words.push(word);
  }
  const lora = /<lora:[^>]+>/gi;
  let match;
  while ((match = lora.exec(source))) {
    if (!words.some((w) => w.toLowerCase() === match[0].toLowerCase())) words.push(match[0]);
  }
  return words;
}

function ensureActivationWords(original, optimized) {
  const words = collectActivationWords(original);
  if (words.length === 0) return optimized;
  let text = String(optimized || '').trim();
  const missing = [];
  for (const word of words) {
    const has = text.toLowerCase().includes(word.toLowerCase());
    if (!has) missing.push(word);
  }
  if (missing.length === 0) return text;
  const prefix = missing.join(', ');
  return text ? `${prefix}, ${text}` : prefix;
}

class AiService {
  constructor({ dataDir }) {
    this.dataDir = dataDir;
    this.configPath = path.join(dataDir, 'ai-config.json');
    this.config = this._defaultConfig();
    this.optimizing = false;
  }

  _defaultConfig() {
    return {
      version: 2,
      providers: [],
      activeProviderId: '',
      effort: 'High',
    };
  }

  _cfg() {
    return this.config && Array.isArray(this.config.providers) ? this.config : this._loadConfig();
  }

  _normalizeProvider(raw, seen) {
    if (!raw || typeof raw !== 'object') return null;
    let id = typeof raw.id === 'string' ? raw.id.trim() : '';
    if (!id || (seen && seen.has(id))) id = newProviderId();
    if (seen) seen.add(id);
    let name = String(raw.name || '').trim().slice(0, MAX_PROVIDER_NAME);
    if (!name) name = /deepseek/i.test(String(raw.baseURL || '')) ? 'DeepSeek' : '供应商';
    const baseURL = normalizeBaseURL(raw.baseURL) || (id === 'deepseek' ? DEFAULT_BASE_URL : '');
    const apiKey = typeof raw.apiKey === 'string' ? raw.apiKey.trim() : '';
    const models = normalizeModels(Array.isArray(raw.models) ? raw.models : []);
    let selectedModel = typeof raw.selectedModel === 'string' ? raw.selectedModel : '';
    if (!models.some((m) => m.id === selectedModel)) selectedModel = models[0] ? models[0].id : '';
    return {
      id,
      name,
      baseURL,
      apiKey,
      models,
      selectedModel,
      createdAt: Number(raw.createdAt) || Date.now(),
      updatedAt: Number(raw.updatedAt) || Date.now(),
    };
  }

  _loadConfig() {
    let raw = {};
    try {
      raw = JSON.parse(fs.readFileSync(this.configPath, 'utf8'));
    } catch {
      raw = {};
    }
    const obj = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
    const cfg = this._defaultConfig();
    const providers = [];
    const seen = new Set();
    if (Array.isArray(obj.providers)) {
      for (const item of obj.providers) {
        const provider = this._normalizeProvider(item, seen);
        if (provider && provider.baseURL) providers.push(provider);
      }
    } else if (obj.baseURL || obj.apiKey || (Array.isArray(obj.models) && obj.models.length)) {
      // 旧版单供应商配置：迁移为 DeepSeek 供应商，保留用户已有 Key 与模型
      const legacy = this._normalizeProvider(
        {
          id: 'deepseek',
          name: 'DeepSeek',
          baseURL: obj.baseURL || DEFAULT_BASE_URL,
          apiKey: obj.apiKey,
          models: obj.models,
          selectedModel: obj.selectedModel,
          createdAt: obj.createdAt,
          updatedAt: obj.updatedAt,
        },
        seen
      );
      if (legacy) providers.push(legacy);
    }
    cfg.providers = providers;
    let active =
      typeof obj.activeProviderId === 'string' && providers.some((p) => p.id === obj.activeProviderId)
        ? obj.activeProviderId
        : '';
    if (!active && providers.length) {
      active = providers.some((p) => p.id === 'deepseek') ? 'deepseek' : providers[0].id;
    }
    cfg.activeProviderId = active;
    cfg.effort = EFFORTS.includes(obj.effort) ? obj.effort : 'High';
    return cfg;
  }

  _saveConfig() {
    const tmp = this.configPath + '.tmp';
    const text = JSON.stringify(this.config, null, 2);
    fs.mkdirSync(path.dirname(this.configPath), { recursive: true });
    fs.writeFileSync(tmp, text, 'utf8');
    fs.renameSync(tmp, this.configPath);
  }

  init() {
    this.config = this._loadConfig();
  }

  _activeProvider(cfg) {
    const config = cfg || this._cfg();
    return (config.providers || []).find((p) => p.id === config.activeProviderId) || null;
  }

  status() {
    const cfg = this._cfg();
    const active = this._activeProvider(cfg);
    const providers = (cfg.providers || []).map((p) => ({
      id: p.id,
      name: p.name,
      logo: isDeepSeekProvider(p) ? 'deepseek' : '',
      baseURL: p.baseURL,
      apiKeySet: !!p.apiKey,
      models: p.models,
      selectedModel: p.selectedModel,
      configured: !!p.apiKey && !!p.selectedModel,
      active: !!active && active.id === p.id,
    }));
    return {
      version: 2,
      provider: active ? active.id : '',
      selectedProviderId: active ? active.id : '',
      name: active ? active.name : '',
      logo: active && isDeepSeekProvider(active) ? 'deepseek' : '',
      baseURL: active ? active.baseURL : '',
      apiKeySet: !!(active && active.apiKey),
      models: active ? active.models : [],
      selectedModel: active ? active.selectedModel : '',
      providers,
      activeProviderId: cfg.activeProviderId || '',
      effort: cfg.effort,
      configured: !!(active && active.apiKey && active.selectedModel),
      efforts: EFFORTS,
    };
  }

  async fetchModels(baseURL, apiKey, label) {
    const display = String(label || '供应商');
    let res;
    try {
      res = await fetch(baseURL.replace(/\/+$/, '') + '/models', {
        headers: {
          Authorization: 'Bearer ' + apiKey,
          Accept: 'application/json',
        },
        signal: AbortSignal.timeout(20000),
      });
    } catch (err) {
      throw new Error(
        `无法连接 ${display}：` +
          (err && err.name === 'TimeoutError'
            ? '请求超时'
            : err && err.message
              ? err.message
              : String(err))
      );
    }
    const text = await res.text();
    if (!res.ok) {
      throw new Error(
        `${display} 接口返回 HTTP ${res.status}：` + jsonErrorText(text, '请求失败')
      );
    }
    let payload;
    try {
      payload = JSON.parse(text);
    } catch {
      throw new Error(`${display} 返回的模型列表不是有效 JSON`);
    }
    const models = normalizeModels(payload);
    if (models.length === 0) throw new Error(`${display} 没有返回可用模型`);
    return models;
  }

  async fetchBalance() {
    const cfg = this._cfg();
    const provider = this._activeProvider(cfg);
    if (!provider || !provider.apiKey) {
      throw new Error('请先在设置 → 供应商中添加供应商并保存 API Key');
    }
    const baseURL = normalizeBaseURL(provider.baseURL);
    if (!baseURL) throw new Error(`${provider.name} 接口地址无效`);
    if (!isDeepSeekProvider(provider)) {
      return { supported: false, available: true, balances: [] };
    }
    let res;
    try {
      res = await fetch(baseURL.replace(/\/+$/, '') + '/user/balance', {
        headers: {
          Authorization: 'Bearer ' + provider.apiKey,
          Accept: 'application/json',
        },
        signal: AbortSignal.timeout(15000),
      });
    } catch (err) {
      throw new Error(
        `无法获取 ${provider.name} 账户余额：` +
          (err && err.name === 'TimeoutError'
            ? '请求超时'
            : err && err.message
              ? err.message
              : String(err))
      );
    }
    const text = await res.text();
    if (!res.ok) {
      throw new Error(
        `${provider.name} 余额接口返回 HTTP ${res.status}：` + jsonErrorText(text, '请求失败')
      );
    }
    let payload;
    try {
      payload = JSON.parse(text);
    } catch {
      throw new Error(`${provider.name} 返回的余额信息不是有效 JSON`);
    }
    const infos = payload && Array.isArray(payload.balance_infos) ? payload.balance_infos : [];
    return {
      supported: true,
      available: !payload || payload.is_available !== false,
      balances: infos
        .filter((item) => item && typeof item === 'object')
        .map((item) => ({
          currency: String(item.currency || 'CNY'),
          total: String(item.total_balance ?? '0'),
          granted: String(item.granted_balance ?? '0'),
          toppedUp: String(item.topped_up_balance ?? '0'),
        })),
    };
  }

  async configure(input) {
    const payload = input && typeof input === 'object' ? input : {};
    const cfg = this._cfg();
    const editId = typeof payload.id === 'string' ? payload.id.trim() : '';
    const existingIndex = editId ? cfg.providers.findIndex((p) => p.id === editId) : -1;
    const existing = existingIndex >= 0 ? cfg.providers[existingIndex] : null;
    if (editId && !existing) throw new Error('供应商不存在，请重新打开配置');
    let name = typeof payload.name === 'string' ? payload.name.trim() : '';
    if (!name && existing) name = existing.name;
    if (!name) throw new Error('请输入供应商名称');
    if (name.length > MAX_PROVIDER_NAME) throw new Error(`供应商名称不能超过 ${MAX_PROVIDER_NAME} 个字`);
    let baseURL = '';
    if (typeof payload.baseURL === 'string' && payload.baseURL.trim()) {
      baseURL = normalizeBaseURL(payload.baseURL);
      if (!baseURL) throw new Error('接口 URL 无效（需为 http:// 或 https:// 地址）');
    } else if (existing) {
      baseURL = existing.baseURL;
    }
    if (!baseURL) throw new Error('请输入接口 URL');
    const apiKey =
      typeof payload.apiKey === 'string' && payload.apiKey.trim()
        ? payload.apiKey.trim()
        : existing
          ? existing.apiKey
          : '';
    if (!apiKey) throw new Error('请输入 API Key');
    const models = await this.fetchModels(baseURL, apiKey, name);
    const selectedModel =
      existing && models.some((m) => m.id === existing.selectedModel)
        ? existing.selectedModel
        : models[0].id;
    const provider = {
      id: existing ? existing.id : newProviderId(),
      name,
      baseURL,
      apiKey,
      models,
      selectedModel,
      createdAt: existing ? existing.createdAt : Date.now(),
      updatedAt: Date.now(),
    };
    if (existing) cfg.providers[existingIndex] = provider;
    else cfg.providers.push(provider);
    if (!existing || !cfg.activeProviderId || !cfg.providers.some((p) => p.id === cfg.activeProviderId)) {
      cfg.activeProviderId = provider.id;
    }
    if (!EFFORTS.includes(cfg.effort)) cfg.effort = 'High';
    this.config = cfg;
    this._saveConfig();
    return this.status();
  }

  updateOptions(input) {
    const payload = input && typeof input === 'object' ? input : {};
    const cfg = this._cfg();
    if (Object.prototype.hasOwnProperty.call(payload, 'providerId')) {
      const providerId = String(payload.providerId || '');
      const target = cfg.providers.find((p) => p.id === providerId);
      if (!target) throw new Error('选择的供应商不存在，请重新配置');
      cfg.activeProviderId = target.id;
      if (!target.selectedModel && target.models.length) target.selectedModel = target.models[0].id;
    }
    if (Object.prototype.hasOwnProperty.call(payload, 'model')) {
      const model = String(payload.model || '');
      const requestedProviderId =
        typeof payload.providerId === 'string' && payload.providerId ? payload.providerId : '';
      let target = requestedProviderId
        ? cfg.providers.find((p) => p.id === requestedProviderId)
        : cfg.providers.find((p) => p.id === cfg.activeProviderId);
      if (!target || !target.models.some((item) => item.id === model)) {
        target = cfg.providers.find((p) => p.models.some((item) => item.id === model));
      }
      if (!target || !target.models.some((item) => item.id === model)) {
        throw new Error('选择的模型不存在，请重新保存供应商配置');
      }
      target.selectedModel = model;
      cfg.activeProviderId = target.id;
    }
    if (Object.prototype.hasOwnProperty.call(payload, 'effort')) {
      const effort = String(payload.effort || '');
      if (!EFFORTS.includes(effort)) throw new Error('思考强度无效');
      cfg.effort = effort;
    }
    this.config = cfg;
    this._saveConfig();
    return this.status();
  }

  async optimize(input) {
    if (this.optimizing) throw new Error('正在优化提示词，请稍候');
    const payload = input && typeof input === 'object' ? input : {};
    const positive = String(payload.positivePrompt || '').trim();
    const negative = String(payload.negativePrompt || '').trim();
    if (!positive) throw new Error('请先输入正面提示词');
    const cfg = this._cfg();
    const provider = this._activeProvider(cfg);
    if (!provider || !provider.apiKey || !provider.selectedModel) {
      throw new Error('请先在设置 → 供应商中添加供应商并选择模型');
    }
    const label = provider.name || '供应商';
    const hasNegative = negative.length > 0;
    const userText = hasNegative
      ? `正面提示词：\n${positive}\n\n负面提示词：\n${negative}`
      : `正面提示词：\n${positive}\n\n负面提示词：未提供`;
    const body = {
      model: provider.selectedModel,
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: userText },
      ],
      stream: false,
    };
    let effort = EFFORTS.includes(cfg.effort) ? cfg.effort : 'High';
    let reasoningEffort = '';
    const modelEntry = Array.isArray(provider.models)
      ? provider.models.find((item) => item && item.id === provider.selectedModel) || null
      : null;
    const supportedLevels =
      modelEntry && Array.isArray(modelEntry.effortSupported)
        ? modelEntry.effortSupported.map((v) => String(v).toLowerCase())
        : null;
    if (effort !== 'Off' && supportedLevels) {
      const candidates =
        effort === 'Low'
          ? ['low', 'minimal', 'medium']
          : effort === 'High'
            ? ['high', 'medium', 'xhigh', 'low', 'minimal']
            : ['max', 'xhigh', 'high', 'medium', 'low', 'minimal'];
      const picked = candidates.find((level) => supportedLevels.includes(level));
      reasoningEffort =
        picked ||
        supportedLevels[0] ||
        effort.toLowerCase();
    } else if (effort !== 'Off') {
      reasoningEffort = effort.toLowerCase();
    }
    if (effort === 'Off') {
      body.thinking = { type: 'disabled' };
    } else {
      body.thinking = { type: 'enabled' };
      body.reasoning_effort = reasoningEffort;
    }
    this.optimizing = true;
    try {
      let res;
      try {
        res = await fetch(provider.baseURL.replace(/\/+$/, '') + '/chat/completions', {
          method: 'POST',
          headers: {
            Authorization: 'Bearer ' + provider.apiKey,
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(180000),
        });
      } catch (err) {
        throw new Error(
          `无法连接 ${label}：` +
            (err && err.name === 'TimeoutError'
              ? '请求超时'
              : err && err.message
                ? err.message
                : String(err))
        );
      }
      const resText = await res.text();
      if (!res.ok) {
        throw new Error(
          `${label} 接口返回 HTTP ${res.status}：` + jsonErrorText(resText, '请求失败')
        );
      }
      let data;
      try {
        data = JSON.parse(resText);
      } catch {
        throw new Error(`${label} 返回的内容不是有效 JSON`);
      }
      const content =
        data &&
        Array.isArray(data.choices) &&
        data.choices[0] &&
        data.choices[0].message &&
        typeof data.choices[0].message.content === 'string'
          ? data.choices[0].message.content
          : '';
      const parsed = extractJsonObject(content);
      if (!parsed || typeof parsed.positive !== 'string' || !parsed.positive.trim()) {
        throw new Error('AI 返回的优化结果格式不正确，请重试');
      }
      const optimizedPositive = ensureActivationWords(positive, parsed.positive.trim());
      const optimizedNegative =
        hasNegative && typeof parsed.negative === 'string' ? parsed.negative.trim() : '';
      const rawUsage =
        data && data.usage && typeof data.usage === 'object' && !Array.isArray(data.usage)
          ? data.usage
          : {};
      const promptTokens = Number(rawUsage.prompt_tokens) || 0;
      const completionTokens = Number(rawUsage.completion_tokens) || 0;
      const promptCacheHitTokens = Number(rawUsage.prompt_cache_hit_tokens) || 0;
      const promptCacheMissTokens = Number(rawUsage.prompt_cache_miss_tokens) || 0;
      const reasoningTokens =
        Number(
          rawUsage.completion_tokens_details &&
            rawUsage.completion_tokens_details.reasoning_tokens
        ) || 0;
      const totalTokens =
        Number(rawUsage.total_tokens) || promptTokens + completionTokens;
      return {
        positive: optimizedPositive,
        negative: optimizedNegative,
        model: provider.selectedModel,
        provider: provider.id,
        providerName: label,
        effort,
        usage: {
          promptTokens,
          completionTokens,
          totalTokens,
          promptCacheHitTokens,
          promptCacheMissTokens,
          reasoningTokens,
        },
      };
    } finally {
      this.optimizing = false;
    }
  }
}

module.exports = { AiService, EFFORTS, PROVIDER, DEFAULT_BASE_URL };
