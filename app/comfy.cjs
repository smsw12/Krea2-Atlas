'use strict';

const fs = require('node:fs');
const path = require('node:path');
const net = require('node:net');
const crypto = require('node:crypto');
const { spawn, spawnSync } = require('node:child_process');
const { uiGraphToApi } = require('./comfy-draft.cjs');
const { isSafeMediaName } = require('./library.cjs');
const { renumberGallery } = require('./gallery-renumber.cjs');
const {
  RESOLUTION_RATIOS,
  DEFAULT_RATIO_ID,
  DEFAULT_SIZE_KEY,
  resolveResolution,
} = require('./resolution-presets.cjs');

const DEFAULT_BASE_URL = 'http://127.0.0.1:8188';
const PORT_START = 8188;
const PORT_END = 8288;
const BUILTIN_WORKFLOW_LABEL = 'Krea2 动漫生图';
const BUILTIN_WORKFLOW_API = 'krea2-builtin-workflow-api.json';
const SAMPLER_TYPES = new Set(['KSampler', 'KSamplerAdvanced']);
const LORA_NODE_TYPES = new Set(['LoraLoader']);
const LORA_FILE_EXTENSIONS = new Set(['.safetensors', '.ckpt', '.pt', '.pth', '.bin']);
const LORA_CONFIG_FILE = 'lora-config.json';
const LORA_BACKUP_DIR = 'lora-workflow-backups';
const MAX_PROMPT_CHARS = 8000;
const MAX_IMAGE_BYTES = 80 * 1024 * 1024;
const POLL_INTERVAL_MS = 500;
const READY_TIMEOUT_MS = 180000;
const GENERATE_TIMEOUT_MS = 15 * 60 * 1000;
const RESULT_PREFIX = 'gen_';
const MAX_WORKFLOW_FILES = 60;
const MAX_WORKFLOW_READS = 40;
const WORKFLOWS_DIR = 'workflows';
const WORKFLOW_FILES_DIR = 'workflow';
const WORKFLOW_MODEL_DIRS = ['diffusion_models', 'text_encoders', 'vae', 'loras'];
const WORKFLOW_NAME_MAX = 80;
const NODE_TYPES_FILE = 'comfy-node-types.json';
const FRONTEND_ONLY_NODES = new Set(['Reroute', 'PrimitiveNode', 'Note', 'MarkdownNote']);
const WINDOWS_RESERVED_NAMES = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/i;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function normalizeBaseURL(value) {
  if (typeof value !== 'string') return '';
  let text = value.trim();
  if (!text) return '';
  if (!/^https?:\/\//i.test(text)) text = 'http://' + text;
  try {
    const url = new URL(text);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return '';
    return url.origin + url.pathname.replace(/\/+$/, '');
  } catch {
    return '';
  }
}

function joinUrl(baseURL, route) {
  return String(baseURL || '').replace(/\/+$/, '') + route;
}

function readJsonSafe(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return fallback;
  }
}

function writeJsonAtomic(file, data) {
  const text = JSON.stringify(data, null, 2);
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(tmp, text);
    fs.renameSync(tmp, file);
  } catch {
    try {
      fs.unlinkSync(tmp);
    } catch {
      /* ignore */
    }
    fs.writeFileSync(file, text);
  }
}

function isPortFree(port) {
  return new Promise((resolve) => {
    const server = net.createServer();
    server.unref();
    server.once('error', () => resolve(false));
    server.listen({ port, host: '127.0.0.1', exclusive: true }, () => {
      server.close(() => resolve(true));
    });
  });
}

async function findFreePort(start = PORT_START, end = PORT_END) {
  for (let port = start; port <= end; port += 1) {
    if (await isPortFree(port)) return port;
  }
  throw new Error('没有可用的本地端口用于启动内置 ComfyUI（8188-8288 已占满）');
}

function sniffImageExtension(bytes) {
  if (!bytes || bytes.length < 12) return null;
  const b = bytes;
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return '.png';
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return '.jpg';
  if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 &&
      b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return '.webp';
  if (b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x38) return '.gif';
  if (b[0] === 0x42 && b[1] === 0x4d) return '.bmp';
  if (b.slice(4, 8).toString('ascii') === 'ftyp') {
    const brand = b.slice(8, 12).toString('ascii');
    if (brand === 'avif' || brand === 'avis') return '.avif';
  }
  return null;
}

function upstreamTextNode(graph, sampler, inputKey) {
  const link = sampler && sampler.inputs ? sampler.inputs[inputKey] : null;
  if (!Array.isArray(link) || link.length < 1) return null;
  const queue = [String(link[0])];
  const seen = new Set();
  while (queue.length > 0) {
    const id = queue.shift();
    if (seen.has(id)) continue;
    seen.add(id);
    const node = graph[id];
    if (!node || typeof node !== 'object') continue;
    const inputs = node.inputs && typeof node.inputs === 'object' ? node.inputs : null;
    if (
      inputs &&
      (typeof inputs.text === 'string' || typeof inputs.prompt === 'string')
    ) {
      return node;
    }
    for (const value of Object.values(node.inputs || {})) {
      if (Array.isArray(value) && value.length >= 1 && typeof value[0] === 'string') {
        queue.push(value[0]);
      }
    }
  }
  return null;
}

function analyzeGraph(graph) {
  const result = {
    hasSampler: false,
    hasPositive: false,
    hasNegative: false,
    hasSeed: false,
    hasResolution: false,
    imageInputCount: 0,
  };
  if (!graph || typeof graph !== 'object' || Array.isArray(graph)) return result;
  for (const node of Object.values(graph)) {
    if (!node || typeof node !== 'object') continue;
    const type = String(node.class_type || '');
    const inputs = node.inputs && typeof node.inputs === 'object' ? node.inputs : {};
    if (SAMPLER_TYPES.has(type)) {
      result.hasSampler = true;
      if (!result.hasPositive) result.hasPositive = !!upstreamTextNode(graph, node, 'positive');
      if (!result.hasNegative) result.hasNegative = !!upstreamTextNode(graph, node, 'negative');
      if (
        Object.prototype.hasOwnProperty.call(inputs, 'seed') ||
        Object.prototype.hasOwnProperty.call(inputs, 'noise_seed')
      ) {
        result.hasSeed = true;
      }
    }
    if (type === 'LoadImage') result.imageInputCount += 1;
    if (
      (/^Empty.*Latent/i.test(type) &&
        Object.prototype.hasOwnProperty.call(inputs, 'width') &&
        Object.prototype.hasOwnProperty.call(inputs, 'height')) ||
      /ResolutionSelector$/.test(type)
    ) {
      result.hasResolution = true;
    }
  }
  return result;
}

function looksLikeApiGraph(graph) {
  if (!graph || typeof graph !== 'object' || Array.isArray(graph)) return false;
  const values = Object.values(graph);
  return values.length > 0 && values.some((node) => node && typeof node.class_type === 'string');
}

function isUiGraph(data) {
  return !!(
    data &&
    typeof data === 'object' &&
    !Array.isArray(data) &&
    Array.isArray(data.nodes)
  );
}

function workflowDataFormat(data) {
  if (looksLikeApiGraph(data)) return 'api';
  if (isUiGraph(data)) return 'ui';
  return '';
}

function collectWorkflowNodeTypes(data, includeDefinitions = true) {
  const types = [];
  const subgraphIds = new Set();
  if (isUiGraph(data) && data.definitions && Array.isArray(data.definitions.subgraphs)) {
    for (const subgraph of data.definitions.subgraphs) {
      if (subgraph && typeof subgraph === 'object' && subgraph.id) {
        subgraphIds.add(String(subgraph.id));
      }
    }
  }
  const addNodes = (list) => {
    if (!Array.isArray(list)) return;
    for (const node of list) {
      if (!node || typeof node !== 'object' || typeof node.type !== 'string') continue;
      const type = node.type.trim();
      if (!type || subgraphIds.has(type)) continue;
      types.push(type);
    }
  };
  if (looksLikeApiGraph(data)) {
    for (const node of Object.values(data)) {
      if (node && typeof node === 'object' && typeof node.class_type === 'string' && node.class_type.trim()) {
        types.push(node.class_type.trim());
      }
    }
  } else if (isUiGraph(data)) {
    addNodes(data.nodes);
    if (includeDefinitions && data.definitions && Array.isArray(data.definitions.subgraphs)) {
      for (const subgraph of data.definitions.subgraphs) {
        if (subgraph && typeof subgraph === 'object') addNodes(subgraph.nodes);
      }
    }
  }
  return [...new Set(types)];
}

function analyzeWorkflowFlags(data) {
  if (looksLikeApiGraph(data)) return analyzeGraph(data);
  const result = {
    hasSampler: false,
    hasPositive: false,
    hasNegative: false,
    hasSeed: false,
    hasResolution: false,
    imageInputCount: 0,
  };
  if (!isUiGraph(data)) return result;
  const types = collectWorkflowNodeTypes(data, true);
  result.hasSampler = types.some((type) => SAMPLER_TYPES.has(type));
  result.hasPositive = types.some(
    (type) => type === 'CLIPTextEncode' || /^TextEncodeQwenImage/i.test(type)
  );
  result.hasNegative = result.hasPositive;
  result.hasSeed = result.hasSampler;
  result.hasResolution = types.some(
    (type) => /^Empty.*Latent/i.test(type) || /ResolutionSelector$/.test(type)
  );
  let imageInputCount = 0;
  const countImages = (list) => {
    if (!Array.isArray(list)) return;
    for (const node of list) {
      if (node && typeof node === 'object' && String(node.type || '').trim() === 'LoadImage') {
        imageInputCount += 1;
      }
    }
  };
  countImages(data.nodes);
  if (Array.isArray(data.definitions && data.definitions.subgraphs)) {
    for (const subgraph of data.definitions.subgraphs) {
      if (subgraph && typeof subgraph === 'object') countImages(subgraph.nodes);
    }
  }
  result.imageInputCount = imageInputCount;
  return result;
}

function extractWorkflowModelContext(data) {
  const context = {
    diffusionModels: [],
    textEncoders: [],
    vaes: [],
    loras: [],
  };
  const push = (list, value) => {
    if (typeof value !== 'string') return;
    const text = value.trim();
    if (!text || list.includes(text)) return;
    list.push(text);
  };
  const pushLora = (name, model, clip) => {
    if (typeof name !== 'string' || !name.trim()) return;
    const lora = name.trim();
    const m = Number.isFinite(Number(model)) ? Number(model) : 1;
    const c = Number.isFinite(Number(clip)) ? Number(clip) : 1;
    const existing = context.loras.find((item) => item.lora === lora);
    if (existing) {
      existing.model = m;
      existing.clip = c;
    } else {
      context.loras.push({ lora, model: m, clip: c });
    }
  };
  const handleApiNode = (node) => {
    const type = String(node.class_type || '');
    const inputs = node.inputs && typeof node.inputs === 'object' ? node.inputs : {};
    if (type === 'UNETLoader' || inputs.unet_name) push(context.diffusionModels, inputs.unet_name);
    if (type === 'CheckpointLoaderSimple' || type === 'CheckpointLoader' || inputs.ckpt_name) {
      push(context.diffusionModels, inputs.ckpt_name);
    }
    if (inputs.clip_name) push(context.textEncoders, inputs.clip_name);
    if (inputs.clip_name1) push(context.textEncoders, inputs.clip_name1);
    if (inputs.clip_name2) push(context.textEncoders, inputs.clip_name2);
    if (inputs.clip_name3) push(context.textEncoders, inputs.clip_name3);
    if (type === 'VAELoader' || inputs.vae_name) push(context.vaes, inputs.vae_name);
    if (inputs.lora_name) {
      pushLora(inputs.lora_name, inputs.strength_model, inputs.strength_clip);
    }
  };
  const handleUiNode = (node) => {
    const type = String(node.type || '');
    const widgets = node.widgets_values;
    const obj = widgets && !Array.isArray(widgets) && typeof widgets === 'object' ? widgets : {};
    const pick = (index, key) => {
      if (obj[key] !== undefined) return obj[key];
      return Array.isArray(widgets) ? widgets[index] : undefined;
    };
    if (type === 'UNETLoader') push(context.diffusionModels, pick(0, 'unet_name'));
    if (type === 'CheckpointLoaderSimple' || type === 'CheckpointLoader') {
      push(context.diffusionModels, pick(0, 'ckpt_name'));
    }
    if (type === 'CLIPLoader' || type === 'CLIPLoaderGGUF') {
      push(context.textEncoders, pick(0, 'clip_name'));
    }
    if (type === 'DualCLIPLoader') {
      push(context.textEncoders, pick(0, 'clip_name1'));
      push(context.textEncoders, pick(1, 'clip_name2'));
    }
    if (type === 'TripleCLIPLoader') {
      push(context.textEncoders, pick(0, 'clip_name1'));
      push(context.textEncoders, pick(1, 'clip_name2'));
      push(context.textEncoders, pick(2, 'clip_name3'));
    }
    if (type === 'VAELoader') push(context.vaes, pick(0, 'vae_name'));
    if (type === 'LoraLoader') {
      pushLora(pick(0, 'lora_name'), pick(1, 'strength_model'), pick(2, 'strength_clip'));
    }
    if (type === 'LoraLoaderModelOnly') {
      const clip = pick(2, 'strength_clip');
      pushLora(pick(0, 'lora_name'), pick(1, 'strength_model'), clip === undefined ? 1 : clip);
    }
  };
  if (looksLikeApiGraph(data)) {
    for (const node of Object.values(data)) {
      if (node && typeof node === 'object' && typeof node.class_type === 'string') handleApiNode(node);
    }
  } else if (isUiGraph(data)) {
    const visitedSubgraphs = new Set();
    const walkNodes = (nodes) => {
      if (!Array.isArray(nodes)) return;
      for (const node of nodes) {
        if (node && typeof node === 'object' && typeof node.type === 'string') handleUiNode(node);
      }
    };
    walkNodes(data.nodes);
    const walkSubgraphs = (list) => {
      if (!Array.isArray(list)) return;
      for (const subgraph of list) {
        if (!subgraph || typeof subgraph !== 'object') continue;
        const id = String(subgraph.id || '');
        if (id && visitedSubgraphs.has(id)) continue;
        if (id) visitedSubgraphs.add(id);
        walkNodes(subgraph.nodes);
        walkSubgraphs(subgraph.definitions && subgraph.definitions.subgraphs);
      }
    };
    walkSubgraphs(data.definitions && data.definitions.subgraphs);
  }
  return context;
}

function validateWorkflowName(value) {
  if (typeof value !== 'string') throw new Error('请输入工作流名称');
  const name = value.trim();
  if (!name) throw new Error('请输入工作流名称');
  if (name.length > WORKFLOW_NAME_MAX) {
    throw new Error(`工作流名称不能超过 ${WORKFLOW_NAME_MAX} 个字符`);
  }
  if (
    name === '.' ||
    name === '..' ||
    /[<>:"/\\|?*\u0000-\u001f]/.test(name) ||
    /[. ]$/.test(name) ||
    WINDOWS_RESERVED_NAMES.test(name)
  ) {
    throw new Error('工作流名称包含不允许的字符');
  }
  return name;
}

function safeWorkflowFileName(value, fallbackName) {
  let name = path.basename(String(value || '').trim());
  name = name.replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_').trim();
  if (!name || name === '.' || name === '..') name = fallbackName || 'workflow';
  if (!/\.json$/i.test(name)) name += '.json';
  if (name.length > 180) {
    name = name.slice(0, 175).replace(/\.json$/i, '') + '.json';
  }
  return name;
}

/**
 * 把提示词直接写入工作流传入的文本节点；缺少正/负面节点时保留原工作流内容。
 * 不添加任何内置默认提示词，不修改采样器的 cfg 等参数。
 */
function injectPromptInputs(graph, options) {
  const prompt = options.prompt;
  const negativePrompt = options.negativePrompt;
  const seed = options.seed;
  let positive = false;
  let negative = false;
  let seeded = false;
  for (const node of Object.values(graph)) {
    if (!node || typeof node !== 'object') continue;
    if (!SAMPLER_TYPES.has(String(node.class_type || ''))) continue;
    if (!positive) {
      const target = upstreamTextNode(graph, node, 'positive');
      if (target) {
        if (typeof target.inputs.text === 'string') {
          target.inputs.text = prompt;
        } else if (typeof target.inputs.prompt === 'string') {
          target.inputs.prompt = prompt;
        }
        positive = true;
      }
    }
    if (!negative) {
      const target = upstreamTextNode(graph, node, 'negative');
      if (target) {
        if (typeof target.inputs.text === 'string') {
          target.inputs.text = negativePrompt;
        } else if (
          typeof target.inputs.prompt === 'string' &&
          Object.prototype.hasOwnProperty.call(target.inputs, 'negative_prompt')
        ) {
          target.inputs.negative_prompt = negativePrompt;
        }
        negative = true;
      }
    }
    if (node.inputs && typeof node.inputs === 'object') {
      if (Object.prototype.hasOwnProperty.call(node.inputs, 'seed')) {
        node.inputs.seed = seed;
        seeded = true;
      }
      if (Object.prototype.hasOwnProperty.call(node.inputs, 'noise_seed')) {
        node.inputs.noise_seed = seed;
        seeded = true;
      }
    }
  }
  if (!seeded) throw new Error('工作流里找不到随机种子参数（seed / noise_seed）');
  return { positive, negative };
}

function applyResolution(graph, ratio, size) {
  const w = Number(size.width);
  const h = Number(size.height);
  if (!Number.isFinite(w) || !Number.isFinite(h) || w < 64 || h < 64) {
    throw new Error('分辨率无效');
  }
  let count = 0;
  for (const node of Object.values(graph)) {
    if (!node || typeof node !== 'object' || !node.inputs) continue;
    const type = String(node.class_type || '');
    const inputs = node.inputs;
    if (/ResolutionSelector$/.test(type)) {
      if (Object.prototype.hasOwnProperty.call(inputs, 'aspect_ratio') && ratio.selector) {
        inputs.aspect_ratio = ratio.selector;
      }
      if (Object.prototype.hasOwnProperty.call(inputs, 'megapixels')) {
        inputs.megapixels = Number(((w * h) / (1024 * 1024)).toFixed(4));
      }
      if (Object.prototype.hasOwnProperty.call(inputs, 'multiple') && !(Number(inputs.multiple) > 0)) {
        inputs.multiple = 8;
      }
      count += 1;
      continue;
    }
    if (/^Empty.*Latent/i.test(type) &&
        Object.prototype.hasOwnProperty.call(inputs, 'width') &&
        Object.prototype.hasOwnProperty.call(inputs, 'height')) {
      inputs.width = Math.round(w);
      inputs.height = Math.round(h);
      count += 1;
    }
  }
  if (count === 0) {
    throw new Error('工作流里找不到可设置分辨率的节点（空 Latent 图像或分辨率选择器），暂时不支持该工作流');
  }
  return { width: Math.round(w), height: Math.round(h), applied: count };
}

function normalizeLoraEntries(value) {
  if (!Array.isArray(value)) throw new Error('LoRA 设置格式不正确');
  const out = [];
  const seen = new Set();
  for (const item of value) {
    const raw = item && typeof item === 'object' ? item : {};
    const lora = typeof raw.lora === 'string' ? raw.lora.trim() : '';
    if (!lora) continue;
    if (lora.length > 400) throw new Error('LoRA 文件名过长');
    if (seen.has(lora)) throw new Error(`同一个 LoRA 不能重复添加：${lora}`);
    seen.add(lora);
    const model = Number(raw.model);
    const clip = Number(raw.clip);
    if (!Number.isFinite(model) || !Number.isFinite(clip)) {
      throw new Error(`LoRA 强度必须是数字：${lora}`);
    }
    out.push({ lora, model, clip });
  }
  return out;
}

function multipleLoraChainError() {
  return new Error('当前工作流有多个lora串，无法替换');
}

function loraEntryFromValues(loraRaw, modelRaw, clipRaw) {
  const lora = typeof loraRaw === 'string' ? loraRaw.trim() : String(loraRaw || '').trim();
  if (!lora) throw new Error('当前工作流的 LoRA 节点缺少 LoRA 名称，无法设置 LoRA');
  const model = Number(modelRaw);
  const clip = Number(clipRaw);
  if (!Number.isFinite(model) || !Number.isFinite(clip)) {
    throw new Error('当前工作流的 LoRA 节点强度无效，无法设置 LoRA');
  }
  return { lora, model, clip };
}

function analyzeApiLoraChain(graph) {
  if (!graph || typeof graph !== 'object' || Array.isArray(graph)) {
    throw new Error('无法识别工作流文件格式');
  }
  const loraIds = Object.keys(graph).filter((id) => {
    const node = graph[id];
    return node && typeof node === 'object' && LORA_NODE_TYPES.has(String(node.class_type || ''));
  });
  if (!loraIds.length) throw new Error('当前工作流里没有 LoRA 加载器，无法设置 LoRA');
  const loraSet = new Set(loraIds);
  const predModel = new Map();
  const predClip = new Map();
  const succModel = new Map(loraIds.map((id) => [id, []]));
  for (const id of loraIds) {
    const node = graph[id];
    const inputs = node && node.inputs && typeof node.inputs === 'object' ? node.inputs : {};
    const modelIn = Array.isArray(inputs.model) ? String(inputs.model[0]) : '';
    const clipIn = Array.isArray(inputs.clip) ? String(inputs.clip[0]) : '';
    if (loraSet.has(modelIn)) {
      predModel.set(id, modelIn);
      succModel.get(modelIn).push(id);
    }
    if (loraSet.has(clipIn)) predClip.set(id, clipIn);
  }
  const heads = loraIds.filter((id) => !predModel.has(id));
  if (heads.length !== 1) throw multipleLoraChainError();
  const order = [];
  const visited = new Set();
  let cur = heads[0];
  while (cur) {
    if (visited.has(cur)) throw multipleLoraChainError();
    visited.add(cur);
    order.push(cur);
    const succ = succModel.get(cur) || [];
    if (succ.length > 1) throw multipleLoraChainError();
    cur = succ[0] || '';
  }
  if (order.length !== loraIds.length) throw multipleLoraChainError();
  const entries = [];
  for (let i = 0; i < order.length; i += 1) {
    const id = order[i];
    const inputs = graph[id] && graph[id].inputs ? graph[id].inputs : {};
    if (!Array.isArray(inputs.model) || !Array.isArray(inputs.clip)) {
      throw new Error('当前工作流的 LoRA 连接方式无法识别，无法替换');
    }
    const modelOrigin = String(inputs.model[0]);
    const clipOrigin = String(inputs.clip[0]);
    if (i === 0) {
      if (loraSet.has(modelOrigin) || loraSet.has(clipOrigin)) throw multipleLoraChainError();
    } else {
      if (modelOrigin !== order[i - 1] || clipOrigin !== order[i - 1]) {
        throw multipleLoraChainError();
      }
    }
    entries.push(loraEntryFromValues(inputs.lora_name, inputs.strength_model, inputs.strength_clip));
  }
  const chainSet = new Set(order);
  const tail = order[order.length - 1];
  for (const [targetId, node] of Object.entries(graph)) {
    if (!node || typeof node !== 'object' || !node.inputs) continue;
    for (const value of Object.values(node.inputs)) {
      if (!Array.isArray(value)) continue;
      const origin = String(value[0]);
      if (chainSet.has(origin) && !chainSet.has(String(targetId)) && origin !== tail) {
        throw multipleLoraChainError();
      }
    }
  }
  return { order, chainSet, entries, head: order[0], tail };
}

function replaceApiLoraChain(graph, rawEntries) {
  const info = analyzeApiLoraChain(graph);
  const entries = normalizeLoraEntries(rawEntries);
  const headInputs = graph[info.head].inputs || {};
  if (!Array.isArray(headInputs.model) || !Array.isArray(headInputs.clip)) {
    throw new Error('当前工作流的 LoRA 串缺少模型或 CLIP 输入，无法替换');
  }
  const upstreamModel = headInputs.model.slice();
  const upstreamClip = headInputs.clip.slice();
  const outgoing = [];
  for (const [targetId, node] of Object.entries(graph)) {
    if (!node || typeof node !== 'object' || !node.inputs) continue;
    for (const [inputName, value] of Object.entries(node.inputs)) {
      if (!Array.isArray(value)) continue;
      if (String(value[0]) === info.tail && !info.chainSet.has(String(targetId))) {
        outgoing.push({ targetId, inputName, slot: Number(value[1]) || 0 });
      }
    }
  }
  if (!outgoing.length) throw new Error('当前工作流的 LoRA 串没有连接到下游节点，无法替换');
  for (const id of info.chainSet) delete graph[id];
  if (!entries.length) {
    for (const out of outgoing) {
      const src = out.slot === 0 ? upstreamModel : upstreamClip;
      graph[out.targetId].inputs[out.inputName] = [String(src[0]), Number(src[1]) || 0];
    }
    return graph;
  }
  let maxId = 0;
  for (const id of Object.keys(graph)) {
    if (/^\d+$/.test(id)) maxId = Math.max(maxId, Number(id));
  }
  const newIds = [];
  for (let i = 0; i < entries.length; i += 1) {
    maxId += 1;
    const id = String(maxId);
    newIds.push(id);
    const entry = entries[i];
    graph[id] = {
      class_type: 'LoraLoader',
      inputs: {
        model: i === 0 ? [String(upstreamModel[0]), Number(upstreamModel[1]) || 0] : [newIds[i - 1], 0],
        clip: i === 0 ? [String(upstreamClip[0]), Number(upstreamClip[1]) || 0] : [newIds[i - 1], 1],
        lora_name: entry.lora,
        strength_model: entry.model,
        strength_clip: entry.clip,
      },
      _meta: { title: `LoRA ${String(i + 1).padStart(2, '0')}` },
    };
  }
  const newTail = newIds[newIds.length - 1];
  for (const out of outgoing) {
    graph[out.targetId].inputs[out.inputName] = [newTail, out.slot];
  }
  return graph;
}

function uiLinkId(link) {
  return Number(Array.isArray(link) ? link[0] : link && link.id);
}

function uiLinkOrigin(link) {
  if (Array.isArray(link)) return { id: Number(link[1]), slot: Number(link[2]) };
  return { id: Number(link && link.origin_id), slot: Number(link && link.origin_slot) };
}

function uiLinkTarget(link) {
  if (Array.isArray(link)) return { id: Number(link[3]), slot: Number(link[4]) };
  return { id: Number(link && link.target_id), slot: Number(link && link.target_slot) };
}

function uiLinkType(link) {
  return String(Array.isArray(link) ? link[5] || '' : (link && link.type) || '');
}

function uiFindLink(links, id) {
  return links.find((link) => uiLinkId(link) === Number(id)) || null;
}

function uiInputByName(node, name) {
  if (!node || !Array.isArray(node.inputs)) return null;
  return node.inputs.find((item) => item && item.name === name) || null;
}

function uiLoraEntryFromNode(node) {
  const widgets = node && node.widgets_values;
  let lora = '';
  let model = 1;
  let clip = 1;
  if (Array.isArray(widgets)) {
    lora = widgets[0];
    model = widgets[1];
    clip = widgets[2];
  } else if (widgets && typeof widgets === 'object') {
    lora = widgets.lora_name != null ? widgets.lora_name : widgets.lora;
    model = widgets.strength_model;
    clip = widgets.strength_clip;
  }
  return loraEntryFromValues(lora, model, clip);
}

function analyzeUiLoraChain(ui) {
  if (!ui || typeof ui !== 'object' || !Array.isArray(ui.nodes)) {
    throw new Error('无法识别工作流文件格式');
  }
  const links = Array.isArray(ui.links) ? ui.links : [];
  const loraNodes = ui.nodes.filter(
    (node) => node && typeof node === 'object' && LORA_NODE_TYPES.has(String(node.type || ''))
  );
  if (!loraNodes.length) throw new Error('当前工作流里没有 LoRA 加载器，无法设置 LoRA');
  const byId = new Map(loraNodes.map((node) => [String(node.id), node]));
  const predModel = new Map();
  const predClip = new Map();
  const succModel = new Map(Array.from(byId.keys()).map((id) => [id, []]));
  for (const node of loraNodes) {
    const id = String(node.id);
    const modelInput = uiInputByName(node, 'model');
    const clipInput = uiInputByName(node, 'clip');
    if (!modelInput || modelInput.link == null || !clipInput || clipInput.link == null) {
      throw new Error('当前工作流的 LoRA 连接方式无法识别，无法替换');
    }
    const modelLink = uiFindLink(links, modelInput.link);
    const clipLink = uiFindLink(links, clipInput.link);
    if (!modelLink || !clipLink) {
      throw new Error('当前工作流的 LoRA 连接方式无法识别，无法替换');
    }
    const modelOrigin = String(uiLinkOrigin(modelLink).id);
    const clipOrigin = String(uiLinkOrigin(clipLink).id);
    if (byId.has(modelOrigin)) {
      predModel.set(id, modelOrigin);
      succModel.get(modelOrigin).push(id);
    }
    if (byId.has(clipOrigin)) predClip.set(id, clipOrigin);
  }
  const heads = Array.from(byId.keys()).filter((id) => !predModel.has(id));
  if (heads.length !== 1) throw multipleLoraChainError();
  const order = [];
  const visited = new Set();
  let cur = heads[0];
  while (cur) {
    if (visited.has(cur)) throw multipleLoraChainError();
    visited.add(cur);
    order.push(cur);
    const succ = succModel.get(cur) || [];
    if (succ.length > 1) throw multipleLoraChainError();
    cur = succ[0] || '';
  }
  if (order.length !== byId.size) throw multipleLoraChainError();
  for (let i = 0; i < order.length; i += 1) {
    const id = order[i];
    const pred = predClip.get(id);
    if (i === 0) {
      if (pred) throw multipleLoraChainError();
    } else if (pred !== order[i - 1]) {
      throw multipleLoraChainError();
    }
  }
  const chainSet = new Set(order);
  const tail = order[order.length - 1];
  for (const link of links) {
    const origin = uiLinkOrigin(link);
    const target = uiLinkTarget(link);
    if (
      chainSet.has(String(origin.id)) &&
      !chainSet.has(String(target.id)) &&
      String(origin.id) !== tail
    ) {
      throw multipleLoraChainError();
    }
  }
  const entries = order.map((id) => uiLoraEntryFromNode(byId.get(id)));
  return { nodes: loraNodes, links, byId, order, chainSet, entries, head: order[0], tail };
}

function replaceUiLoraChain(ui, rawEntries) {
  const info = analyzeUiLoraChain(ui);
  const entries = normalizeLoraEntries(rawEntries);
  const links = ui.links;
  const linksAreObjects = Array.isArray(links) && links.length > 0 && !!links[0] && !Array.isArray(links[0]);
  const headNode = info.byId.get(info.head);
  const headModelInput = uiInputByName(headNode, 'model');
  const headClipInput = uiInputByName(headNode, 'clip');
  const headModelLink = headModelInput ? uiFindLink(links, headModelInput.link) : null;
  const headClipLink = headClipInput ? uiFindLink(links, headClipInput.link) : null;
  if (!headModelLink || !headClipLink) {
    throw new Error('当前工作流的 LoRA 串缺少模型或 CLIP 输入，无法替换');
  }
  const upstreamModel = { ...uiLinkOrigin(headModelLink) };
  const upstreamClip = { ...uiLinkOrigin(headClipLink) };
  const modelLinkType = uiLinkType(headModelLink) || 'MODEL';
  const clipLinkType = uiLinkType(headClipLink) || 'CLIP';
  const outgoing = [];
  for (const link of links) {
    const origin = uiLinkOrigin(link);
    const target = uiLinkTarget(link);
    if (String(origin.id) === info.tail && !info.chainSet.has(String(target.id))) {
      outgoing.push({
        origin,
        target,
        type: uiLinkType(link) || (origin.slot === 0 ? 'MODEL' : 'CLIP'),
      });
    }
  }
  if (!outgoing.length) throw new Error('当前工作流的 LoRA 串没有连接到下游节点，无法替换');
  let maxNodeId = 0;
  for (const node of ui.nodes) {
    const id = Number(node && node.id);
    if (Number.isFinite(id)) maxNodeId = Math.max(maxNodeId, id);
  }
  let maxLinkId = 0;
  for (const link of links) {
    const id = uiLinkId(link);
    if (Number.isFinite(id)) maxLinkId = Math.max(maxLinkId, id);
  }
  const removedLinkIds = new Set();
  ui.nodes = ui.nodes.filter((node) => !info.chainSet.has(String(node && node.id)));
  ui.links = links.filter((link) => {
    const origin = uiLinkOrigin(link);
    const target = uiLinkTarget(link);
    const remove =
      info.chainSet.has(String(origin.id)) || info.chainSet.has(String(target.id));
    if (remove) removedLinkIds.add(uiLinkId(link));
    return !remove;
  });
  for (const node of ui.nodes) {
    if (!node || !Array.isArray(node.outputs)) continue;
    for (const out of node.outputs) {
      if (out && Array.isArray(out.links)) {
        out.links = out.links.filter((id) => !removedLinkIds.has(Number(id)));
      }
    }
  }
  const nodesById = new Map(ui.nodes.map((node) => [String(node.id), node]));
  const template = JSON.parse(JSON.stringify(headNode));
  const basePos = Array.isArray(template.pos) ? template.pos : [0, 0];
  const newNodes = [];
  const newIds = [];
  for (let i = 0; i < entries.length; i += 1) {
    maxNodeId += 1;
    const node = JSON.parse(JSON.stringify(template));
    node.id = maxNodeId;
    node.pos = [Number(basePos[0]) || 0, (Number(basePos[1]) || 0) + i * 180];
    node.mode = 0;
    node.flags = {};
    if (Array.isArray(node.inputs)) node.inputs = node.inputs.map((inp) => ({ ...inp, link: null }));
    if (Array.isArray(node.outputs)) node.outputs = node.outputs.map((out) => ({ ...out, links: [] }));
    node.widgets_values = [entries[i].lora, entries[i].model, entries[i].clip];
    if (node.widgets_values_named && typeof node.widgets_values_named === 'object') {
      node.widgets_values_named = {
        ...node.widgets_values_named,
        lora_name: entries[i].lora,
        strength_model: entries[i].model,
        strength_clip: entries[i].clip,
      };
    }
    node.title = `LoRA ${String(i + 1).padStart(2, '0')}`;
    ui.nodes.push(node);
    nodesById.set(String(node.id), node);
    newNodes.push(node);
    newIds.push(String(node.id));
  }
  const addLink = (originId, originSlot, targetId, targetSlot, type) => {
    maxLinkId += 1;
    const linkId = maxLinkId;
    const link = linksAreObjects
      ? {
          id: linkId,
          origin_id: Number(originId),
          origin_slot: Number(originSlot),
          target_id: Number(targetId),
          target_slot: Number(targetSlot),
          type: type || 'MODEL',
        }
      : [linkId, Number(originId), Number(originSlot), Number(targetId), Number(targetSlot), type || 'MODEL'];
    ui.links.push(link);
    const originNode = nodesById.get(String(originId));
    if (originNode && Array.isArray(originNode.outputs)) {
      const out = originNode.outputs[Number(originSlot)];
      if (out) {
        if (!Array.isArray(out.links)) out.links = [];
        out.links.push(linkId);
      }
    }
    const targetNode = nodesById.get(String(targetId));
    if (targetNode && Array.isArray(targetNode.inputs)) {
      const inp = targetNode.inputs[Number(targetSlot)];
      if (inp) inp.link = linkId;
    }
  };
  const findInputSlot = (node, name) => {
    if (!node || !Array.isArray(node.inputs)) return -1;
    return node.inputs.findIndex((inp) => inp && inp.name === name);
  };
  if (!newNodes.length) {
    for (const out of outgoing) {
      const src = out.origin.slot === 0 ? upstreamModel : upstreamClip;
      addLink(src.id, src.slot, out.target.id, out.target.slot, out.type);
    }
  } else {
    const first = newNodes[0];
    const firstModelSlot = findInputSlot(first, 'model');
    const firstClipSlot = findInputSlot(first, 'clip');
    if (firstModelSlot < 0 || firstClipSlot < 0) {
      throw new Error('当前工作流的 LoRA 节点缺少模型或 CLIP 输入，无法替换');
    }
    addLink(upstreamModel.id, upstreamModel.slot, first.id, firstModelSlot, modelLinkType);
    addLink(upstreamClip.id, upstreamClip.slot, first.id, firstClipSlot, clipLinkType);
    for (let i = 1; i < newNodes.length; i += 1) {
      const node = newNodes[i];
      const modelSlot = findInputSlot(node, 'model');
      const clipSlot = findInputSlot(node, 'clip');
      if (modelSlot < 0 || clipSlot < 0) {
        throw new Error('当前工作流的 LoRA 节点缺少模型或 CLIP 输入，无法替换');
      }
      addLink(newNodes[i - 1].id, 0, node.id, modelSlot, 'MODEL');
      addLink(newNodes[i - 1].id, 1, node.id, clipSlot, 'CLIP');
    }
    const last = newNodes[newNodes.length - 1];
    for (const out of outgoing) {
      addLink(last.id, out.origin.slot, out.target.id, out.target.slot, out.type);
    }
  }
  ui.last_node_id = Math.max(Number(ui.last_node_id) || 0, maxNodeId);
  ui.last_link_id = Math.max(Number(ui.last_link_id) || 0, maxLinkId);
  return ui;
}

function analyzeWorkflowLora(data) {
  if (looksLikeApiGraph(data)) return { format: 'api', ...analyzeApiLoraChain(data) };
  if (data && typeof data === 'object' && !Array.isArray(data) && Array.isArray(data.nodes)) {
    return { format: 'ui', ...analyzeUiLoraChain(data) };
  }
  throw new Error('无法识别工作流文件格式');
}

function replaceWorkflowLora(data, entries) {
  const clone = JSON.parse(JSON.stringify(data));
  if (looksLikeApiGraph(clone)) replaceApiLoraChain(clone, entries);
  else if (clone && typeof clone === 'object' && !Array.isArray(clone) && Array.isArray(clone.nodes)) {
    replaceUiLoraChain(clone, entries);
  } else {
    throw new Error('无法识别工作流文件格式');
  }
  return clone;
}

function historyErrorMessage(record) {
  const messages = record && record.status && Array.isArray(record.status.messages)
    ? record.status.messages
    : [];
  let detail = '';
  for (const entry of messages) {
    if (!Array.isArray(entry) || entry[0] !== 'execution_error') continue;
    const info = entry[1] || {};
    detail = String(info.exception_message || info.exception_type || '').trim();
    if (detail) break;
  }
  return detail || 'ComfyUI 生成失败，请查看 ComfyUI 运行日志';
}

async function saveGalleryImage(bytes, galleryDir) {
  const ext = sniffImageExtension(bytes);
  if (!ext) throw new Error('生成的文件不是可识别的图片格式');
  await fs.promises.mkdir(galleryDir, { recursive: true });
  for (let attempt = 0; attempt < 100; attempt += 1) {
    let max = 0;
    const names = await fs.promises.readdir(galleryDir).catch(() => []);
    for (const name of names) {
      const match = /^精品(\d+)\.(png|jpe?g|webp|gif|bmp|avif)$/i.exec(name);
      if (match) max = Math.max(max, Number(match[1]));
    }
    const next = max + 1;
    const name = `精品${next}${ext}`;
    try {
      await fs.promises.writeFile(path.join(galleryDir, name), bytes, { flag: 'wx' });
      return { name, dir: galleryDir, size: bytes.length };
    } catch (err) {
      if (err && err.code === 'EEXIST') continue;
      throw err;
    }
  }
  throw new Error('无法在画廊中分配文件名');
}

class ComfyService {
  constructor({ dataDir, galleryDir, library, resourcesDir, edition, modelRoot }) {
    this.dataDir = dataDir;
    this.galleryDir = galleryDir;
    this.library = library;
    this.resourcesDir = resourcesDir;
    this.edition = edition === 'builtin' ? 'builtin' : 'full';
    this.appRoot = path.resolve(resourcesDir, '..', '..');
    this.modelRoot = modelRoot ? path.resolve(modelRoot) : this.appRoot;
    this.comfyDir = path.join(this.appRoot, 'comfyui');
    this.configPath = path.join(dataDir, 'comfy-config.json');
    this.prefsPath = path.join(dataDir, 'comfy-prefs.json');
    this.runtimeDir = path.join(dataDir, '.runtime');
    this.resultDir = path.join(this.runtimeDir, 'generated');
    this.comfyOutputDir = path.join(this.runtimeDir, 'comfy-output');
    this.comfyInputDir = path.join(this.runtimeDir, 'comfy-input');
    this.comfyTempDir = path.join(this.runtimeDir, 'comfy-temp');
    this.comfyUserDir = path.join(this.runtimeDir, 'comfy-user');
    this.extraModelPathsFile = path.join(this.runtimeDir, 'extra_model_paths.yaml');
    this.launchLogPath = path.join(this.runtimeDir, 'comfyui.log');
    this.results = new Map();
    this.workflowGraphs = null;
    this.workflowBase = '';
    this.builtinWorkflows = new Map();
    this.nodeTypes = null;
    this._activeModelPathsText = '';
    this.objectInfo = null;
    this.objectInfoBase = '';
    this.active = null;
    this._preparePromise = null;
    this._builtinChild = null;
    this.prefs = this._loadPrefs();
    this.builtinWorkflowPath = path.join(resourcesDir, 'comfy', BUILTIN_WORKFLOW_API);
    this.nodeTypesPath = path.join(resourcesDir, 'comfy', NODE_TYPES_FILE);
    this.externalBaseURL = this.edition === 'builtin' ? '' : this._readExternalBaseURL();
  }

  _loadPrefs() {
    const raw = readJsonSafe(this.prefsPath, {});
    const obj = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
    const ports = {};
    if (obj.ports && typeof obj.ports === 'object' && !Array.isArray(obj.ports)) {
      for (const [key, value] of Object.entries(obj.ports)) {
        const port = Number(value);
        if (Number.isInteger(port) && port >= 1 && port <= 65535) ports[String(key)] = port;
      }
    }
    return { ports };
  }

  _savePrefs() {
    try {
      writeJsonAtomic(this.prefsPath, this.prefs);
    } catch {
      /* 偏好写入失败不影响当前会话 */
    }
  }

  _readExternalBaseURL() {
    if (this.edition === 'builtin') return '';
    const raw = readJsonSafe(this.configPath, {});
    const cfg = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
    return normalizeBaseURL(cfg.baseURL);
  }

  async init() {
    this._migrateLegacyLayout();
    await fs.promises.mkdir(this.resultDir, { recursive: true }).catch(() => {});
    await this.loadStoredResults();
  }

  async loadStoredResults() {
    this.results.clear();
    let entries = [];
    try {
      entries = await fs.promises.readdir(this.resultDir, { withFileTypes: true });
    } catch {
      return;
    }
    const metas = [];
    for (const entry of entries) {
      if (!entry.isFile() || !entry.name.endsWith('.json')) continue;
      const id = entry.name.slice(0, -5);
      if (!this.isSafeResultId(id)) continue;
      const data = readJsonSafe(path.join(this.resultDir, entry.name), null);
      if (!data || data.id !== id || typeof data.file !== 'string') continue;
      if (path.basename(data.file) !== data.file || !data.file.startsWith(id + '.')) continue;
      if (!fs.existsSync(path.join(this.resultDir, data.file))) continue;
      metas.push(data);
    }
    metas.sort((a, b) => Number(a.createdAt || 0) - Number(b.createdAt || 0));
    for (const meta of metas) this.results.set(meta.id, meta);
  }

  getResults() {
    return Array.from(this.results.values()).sort(
      (a, b) => Number(a.createdAt || 0) - Number(b.createdAt || 0)
    );
  }

  _persistResultMeta(meta) {
    try {
      writeJsonAtomic(path.join(this.resultDir, meta.id + '.json'), meta);
    } catch {
      /* sidecar 写失败不影响当前会话 */
    }
  }

  mode() {
    return this.externalBaseURL ? 'external' : 'builtin';
  }

  configure(input) {
    if (this.edition === 'builtin') {
      throw new Error('内置版不支持接入外部 ComfyUI');
    }
    const payload = input && typeof input === 'object' ? input : {};
    let baseURL = '';
    if (typeof payload.baseURL === 'string' && payload.baseURL.trim() !== '') {
      baseURL = normalizeBaseURL(payload.baseURL);
      if (!baseURL) throw new Error('ComfyUI 地址无效，示例：http://127.0.0.1:8188');
    }
    writeJsonAtomic(this.configPath, { baseURL });
    this.externalBaseURL = baseURL;
    this.workflowGraphs = null;
    this.workflowBase = '';
    this.objectInfo = null;
    this.objectInfoBase = '';
    return { config: { baseURL }, mode: this.mode() };
  }

  _portFreeCheck(port) {
    return isPortFree(port);
  }

  builtinBaseURL() {
    const port = this.prefs.ports.builtin || PORT_START;
    return `http://127.0.0.1:${port}`;
  }

  resolveBundledLaunch() {
    const dir = this.comfyDir;
    const main = path.join(dir, 'ComfyUI', 'main.py');
    const candidates = [
      {
        python: path.join(dir, 'ComfyUI', '.venv', 'Scripts', 'python.exe'),
        main,
        cwd: path.join(dir, 'ComfyUI'),
      },
      {
        python: path.join(dir, 'standalone-env', 'python.exe'),
        main,
        cwd: path.join(dir, 'ComfyUI'),
      },
      {
        python: path.join(dir, 'ComfyUI', 'python_embeded', 'python.exe'),
        main,
        cwd: path.join(dir, 'ComfyUI'),
      },
    ];
    return candidates.find((item) => fs.existsSync(item.python) && fs.existsSync(item.main)) || null;
  }

  isBundledReady() {
    return !!this.resolveBundledLaunch();
  }

  _workflowsRoot() {
    return path.join(this.modelRoot, WORKFLOWS_DIR);
  }

  _listWorkflowFolderNames() {
    let entries;
    try {
      entries = fs.readdirSync(this._workflowsRoot(), { withFileTypes: true });
    } catch {
      return [];
    }
    return entries
      .filter((entry) => entry && entry.isDirectory() && !entry.name.startsWith('.'))
      .map((entry) => entry.name)
      .sort((a, b) => a.localeCompare(b, 'zh-CN', { sensitivity: 'base' }));
  }

  _moveDirContents(src, dest) {
    try {
      fs.mkdirSync(dest, { recursive: true });
    } catch {
      return;
    }
    let entries;
    try {
      entries = fs.readdirSync(src, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const from = path.join(src, entry.name);
      const to = path.join(dest, entry.name);
      if (fs.existsSync(to)) continue;
      try {
        fs.renameSync(from, to);
      } catch {
        try {
          fs.cpSync(from, to, { recursive: true });
          fs.rmSync(from, { recursive: true, force: true });
        } catch {
          /* 迁移失败时保留原文件，不阻断启动 */
        }
      }
    }
  }

  _ensureWorkflowFolders(folderName) {
    const name = validateWorkflowName(folderName);
    const folder = path.join(this._workflowsRoot(), name);
    for (const sub of [WORKFLOW_FILES_DIR, ...WORKFLOW_MODEL_DIRS]) {
      fs.mkdirSync(path.join(folder, sub), { recursive: true });
    }
    return folder;
  }

  _ensureDefaultWorkflowFolder() {
    if (this._listWorkflowFolderNames().length) return;
    const folder = path.join(this._workflowsRoot(), 'Krea2');
    try {
      for (const sub of [WORKFLOW_FILES_DIR, ...WORKFLOW_MODEL_DIRS]) {
        fs.mkdirSync(path.join(folder, sub), { recursive: true });
      }
      const filesDir = path.join(folder, WORKFLOW_FILES_DIR);
      const existing = fs.readdirSync(filesDir).filter((name) => /\.json$/i.test(name));
      if (!existing.length) {
        const data = readJsonSafe(this.builtinWorkflowPath, null);
        if (workflowDataFormat(data)) {
          fs.writeFileSync(
            path.join(filesDir, 'Krea2动漫生图.json'),
            JSON.stringify(data, null, 2),
            'utf8'
          );
        }
      }
    } catch {
      /* 无法创建默认工作流时，由列表状态提示用户 */
    }
  }

  _migrateLegacyLayout() {
    try {
      const legacyDirs = WORKFLOW_MODEL_DIRS.filter((name) => {
        const dir = path.join(this.modelRoot, name);
        try {
          return fs.statSync(dir).isDirectory();
        } catch {
          return false;
        }
      });
      if (!legacyDirs.length) return;
      const folder = path.join(this._workflowsRoot(), 'Krea2');
      for (const sub of [WORKFLOW_FILES_DIR, ...WORKFLOW_MODEL_DIRS]) {
        fs.mkdirSync(path.join(folder, sub), { recursive: true });
      }
      for (const name of legacyDirs) {
        const from = path.join(this.modelRoot, name);
        const to = path.join(folder, name);
        this._moveDirContents(from, to);
        try {
          if (!fs.readdirSync(from).length) fs.rmdirSync(from);
        } catch {
          /* ignore */
        }
      }
      this._ensureDefaultWorkflowFolder();
    } catch {
      /* 自动迁移失败不阻断启动，保留原目录让用户手动处理 */
    }
  }

  _buildExtraModelPathsText() {
    const sections = [];
    const names = this._listWorkflowFolderNames();
    if (!names.length) {
      // 兼容尚未迁移的旧目录结构
      const legacyBase = this.modelRoot.replace(/\\/g, '/').replace(/\/+$/, '');
      const hasLegacy = WORKFLOW_MODEL_DIRS.some((name) =>
        fs.existsSync(path.join(this.modelRoot, name))
      );
      if (hasLegacy) {
        sections.push(
          [
            'krea2_app:',
            `    base_path: ${legacyBase}`,
            '    diffusion_models: diffusion_models/',
            '    text_encoders: text_encoders/',
            '    vae: vae/',
            '    loras: loras/',
          ].join('\n')
        );
      }
    } else {
      names.forEach((name, index) => {
        const base = path.join(this._workflowsRoot(), name).replace(/\\/g, '/').replace(/\/+$/, '');
        sections.push(
          [
            `workflow_${index}:`,
            `    base_path: ${base}`,
            '    diffusion_models: diffusion_models/',
            '    text_encoders: text_encoders/',
            '    vae: vae/',
            '    loras: loras/',
          ].join('\n')
        );
      });
    }
    return (sections.length ? sections.join('\n') : '# no model folders') + '\n';
  }

  writeExtraModelPaths() {
    const text = this._buildExtraModelPathsText();
    fs.mkdirSync(path.dirname(this.extraModelPathsFile), { recursive: true });
    fs.writeFileSync(this.extraModelPathsFile, text, 'utf8');
    return text;
  }

  async probe(baseURL, timeoutMs = 1500) {
    if (!baseURL) return { healthy: false, error: '地址为空' };
    try {
      const res = await fetch(joinUrl(baseURL, '/system_stats'), {
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!res.ok) return { healthy: false, error: `HTTP ${res.status}` };
      const data = await res.json().catch(() => ({}));
      const version =
        (data && data.system && data.system.comfyui_version) ||
        (data && data.comfyui_version) ||
        '';
      return { healthy: true, version: String(version || ''), error: '' };
    } catch (err) {
      const msg =
        err && err.name === 'TimeoutError'
          ? '连接超时'
          : err && err.message
            ? err.message
            : String(err);
      return { healthy: false, error: msg };
    }
  }

  async status() {
    const mode = this.mode();
    const baseURL = mode === 'external' ? this.externalBaseURL : this.builtinBaseURL();
    const base = {
      edition: this.edition,
      mode,
      externalBaseURL: this.externalBaseURL,
      baseURL,
      found: true,
    };
    if (mode === 'builtin' && !this.isBundledReady()) {
      return {
        ...base,
        healthy: false,
        version: '',
        error: '内置 ComfyUI 运行文件缺失，请重新下载完整软件压缩包',
      };
    }
    const health =
      mode === 'builtin'
        ? await this.probe(baseURL, 1200)
        : await this.probe(baseURL, 2500);
    return {
      ...base,
      healthy: health.healthy,
      version: health.version || '',
      error: health.healthy
        ? ''
        : mode === 'external'
          ? `外部 ComfyUI 未连接：${baseURL}`
          : '内置 ComfyUI 尚未启动',
    };
  }

  async prepare() {
    if (this._preparePromise) return this._preparePromise;
    this._preparePromise = (async () => {
      if (this.mode() === 'external') {
        const baseURL = this.externalBaseURL;
        const health = await this.probe(baseURL, 3000);
        if (!health.healthy) {
          throw new Error(
            `无法连接外部 ComfyUI（${baseURL}）：${health.error || '连接失败'}。请确认外部 ComfyUI 已启动且地址正确`
          );
        }
        return { mode: 'external', baseURL, version: health.version || '' };
      }
      if (!this.isBundledReady()) {
        throw new Error('内置 ComfyUI 运行文件缺失，请重新下载完整软件压缩包');
      }
      const desiredPaths = this._buildExtraModelPathsText();
      let existing = await this.probe(this.builtinBaseURL(), 1200);
      if (
        existing.healthy &&
        this._builtinChild &&
        this._activeModelPathsText &&
        desiredPaths !== this._activeModelPathsText
      ) {
        this.shutdownLaunched();
        await sleep(600);
        existing = { healthy: false };
      }
      if (existing.healthy) {
        this.writeExtraModelPaths();
        this._activeModelPathsText = desiredPaths;
        return { mode: 'builtin', baseURL: this.builtinBaseURL(), version: existing.version || '' };
      }
      const launched = await this.launchBuiltin();
      return { mode: 'builtin', baseURL: launched.baseURL, version: launched.version || '' };
    })();
    try {
      return await this._preparePromise;
    } finally {
      this._preparePromise = null;
    }
  }

  async launchBuiltin() {
    const launch = this.resolveBundledLaunch();
    if (!launch) throw new Error('内置 ComfyUI 运行文件缺失，请重新下载完整软件压缩包');
    const existing = await this.probe(this.builtinBaseURL(), 1200);
    if (existing.healthy) {
      return { baseURL: this.builtinBaseURL(), version: existing.version || '' };
    }
    let port = this.prefs.ports.builtin || 0;
    if (!port || !(await isPortFree(port))) {
      port = await findFreePort();
      this.prefs.ports.builtin = port;
      this._savePrefs();
    }
    const baseURL = `http://127.0.0.1:${port}`;
    await fs.promises.mkdir(this.comfyOutputDir, { recursive: true }).catch(() => {});
    await fs.promises.mkdir(this.comfyInputDir, { recursive: true }).catch(() => {});
    await fs.promises.mkdir(this.comfyTempDir, { recursive: true }).catch(() => {});
    await fs.promises.mkdir(this.comfyUserDir, { recursive: true }).catch(() => {});
    this._activeModelPathsText = this.writeExtraModelPaths();
    const args = [
      '-s',
      launch.main,
      '--port',
      String(port),
      '--listen',
      '127.0.0.1',
      '--extra-model-paths-config',
      this.extraModelPathsFile,
      '--output-directory',
      this.comfyOutputDir,
      '--input-directory',
      this.comfyInputDir,
      '--temp-directory',
      this.comfyTempDir,
      '--user-directory',
      this.comfyUserDir,
      '--preview-method',
      'none',
      '--disable-auto-launch',
    ];
    const env = { ...process.env };
    delete env.ELECTRON_RUN_AS_NODE;
    env.PYTHONUNBUFFERED = '1';
    env.PYTHONIOENCODING = 'utf-8';
    env.PYTHONUTF8 = '1';
    if (!env.PYTORCH_CUDA_ALLOC_CONF) env.PYTORCH_CUDA_ALLOC_CONF = 'expandable_segments:True';
    try {
      fs.mkdirSync(this.runtimeDir, { recursive: true });
      fs.writeFileSync(
        this.launchLogPath,
        `[${new Date().toISOString()}] launch builtin\n${launch.python} ${args.join(' ')}\n`
      );
    } catch {
      /* 日志失败不影响启动 */
    }
    let logFd = -1;
    try {
      logFd = fs.openSync(this.launchLogPath, 'a');
    } catch {
      logFd = -1;
    }
    const child = spawn(launch.python, args, {
      cwd: launch.cwd,
      env,
      detached: false,
      stdio: logFd >= 0 ? ['ignore', logFd, logFd] : 'ignore',
      windowsHide: true,
    });
    if (logFd >= 0) {
      try {
        fs.closeSync(logFd);
      } catch {
        /* ignore */
      }
    }
    let state = null;
    child.once('error', (error) => {
      state = { error };
    });
    child.once('exit', (code, signal) => {
      state = { code, signal };
      if (this._builtinChild === child) this._builtinChild = null;
    });
    child.unref && child.unref();
    this._builtinChild = child;
    const launched = {
      pid: child.pid,
      child,
      baseURL,
      logPath: this.launchLogPath,
      hasExited: () => state !== null && (!!state.error || Number(state.code) !== 0),
      describeExit: () =>
        state && state.error
          ? `无法启动进程：${state.error.message || state.error}`
          : state
            ? `进程已退出（code=${state.code ?? '-'} signal=${state.signal ?? '-'}）`
            : '',
    };
    try {
      const health = await this.waitForHealth(baseURL, READY_TIMEOUT_MS, launched);
      return { baseURL, version: health.version || '' };
    } catch (err) {
      if (child.pid) this._killPid(child.pid);
      if (this._builtinChild === child) this._builtinChild = null;
      throw err;
    }
  }

  _killPid(pid) {
    if (!pid) return;
    try {
      spawnSync('taskkill', ['/PID', String(pid), '/T', '/F'], {
        windowsHide: true,
        stdio: 'ignore',
      });
    } catch {
      /* ignore */
    }
  }

  shutdownLaunched() {
    const child = this._builtinChild;
    this._builtinChild = null;
    if (!child) return 0;
    if (child.pid) this._killPid(child.pid);
    return 1;
  }

  _listeningPid(baseURL) {
    let port = 0;
    try {
      const url = new URL(baseURL);
      port = Number(url.port || (url.protocol === 'https:' ? 443 : 80));
    } catch {
      return 0;
    }
    if (!Number.isInteger(port) || port <= 0) return 0;
    try {
      const script =
        `$c = Get-NetTCPConnection -State Listen -LocalPort ${port} -ErrorAction SilentlyContinue | Select-Object -First 1; ` +
        'if ($c) { [Console]::Out.Write([string]$c.OwningProcess) }';
      const res = spawnSync(
        'powershell.exe',
        ['-NoProfile', '-NonInteractive', '-Command', script],
        { encoding: 'utf8', windowsHide: true, timeout: 8000 }
      );
      const pid = Number.parseInt(String(res.stdout || '').trim(), 10);
      return Number.isInteger(pid) && pid > 0 ? pid : 0;
    } catch {
      return 0;
    }
  }

  _processCommandLine(pid) {
    if (!pid) return '';
    try {
      const script =
        `$p = Get-CimInstance Win32_Process -Filter "ProcessId=${Number(pid)}" -ErrorAction SilentlyContinue; ` +
        'if ($p) { [Console]::Out.Write([string]$p.CommandLine) }';
      const res = spawnSync(
        'powershell.exe',
        ['-NoProfile', '-NonInteractive', '-Command', script],
        { encoding: 'utf8', windowsHide: true, timeout: 8000 }
      );
      return String(res.stdout || '').trim();
    } catch {
      return '';
    }
  }

  async _waitClosed(baseURL, timeoutMs = 5000) {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      const health = await this.probe(baseURL, 600);
      if (!health.healthy) return true;
      await sleep(300);
    }
    return false;
  }

  async stop() {
    const mode = this.mode();
    if (mode === 'builtin') {
      const baseURL = this.builtinBaseURL();
      let stopped = this.shutdownLaunched();
      if (!stopped) {
        const pid = this._listeningPid(baseURL);
        if (pid) {
          const cmd = this._processCommandLine(pid);
          if (cmd && /comfyui/i.test(cmd)) {
            this._killPid(pid);
            stopped = 1;
          }
        }
      }
      if (!stopped) {
        const health = await this.probe(baseURL, 800);
        if (health.healthy) {
          throw new Error('正在运行的内置 ComfyUI 不是由本软件启动的，无法安全关闭');
        }
        return { stopped: false, mode, baseURL };
      }
      const closed = await this._waitClosed(baseURL, 6000);
      if (!closed) throw new Error('已发送关闭指令，但内置 ComfyUI 仍未退出，请稍后重试');
      return { stopped: true, mode, baseURL };
    }
    const baseURL = this.externalBaseURL;
    let url;
    try {
      url = new URL(baseURL);
    } catch {
      throw new Error('外部 ComfyUI 地址无效');
    }
    const host = String(url.hostname || '').toLowerCase();
    if (!['127.0.0.1', 'localhost', '::1', '[::1]'].includes(host)) {
      throw new Error('外部 ComfyUI 不在本机，无法自动关闭，请手动关闭外部 ComfyUI');
    }
    const pid = this._listeningPid(baseURL);
    if (!pid) {
      return { stopped: false, mode, baseURL };
    }
    const cmd = this._processCommandLine(pid);
    if (!cmd || !/comfy/i.test(cmd)) {
      throw new Error('端口上的进程不是可识别的 ComfyUI，无法安全关闭');
    }
    this._killPid(pid);
    const closed = await this._waitClosed(baseURL, 6000);
    if (!closed) throw new Error('已向外部 ComfyUI 发送关闭指令，但端口仍未释放');
    return { stopped: true, mode, baseURL };
  }

  _readLogTail(file, maxChars = 1200) {
    try {
      const text = fs.readFileSync(file, 'utf8');
      return text.length > maxChars ? text.slice(-maxChars).trim() : text.trim();
    } catch {
      return '';
    }
  }

  async waitForHealth(baseURL, timeoutMs, launched) {
    const deadline = Date.now() + timeoutMs;
    let lastError = '';
    while (Date.now() < deadline) {
      if (launched && launched.hasExited()) {
        throw new Error('启动内置 ComfyUI 失败：' + launched.describeExit());
      }
      const health = await this.probe(baseURL, 2000);
      if (health.healthy) return health;
      lastError = health.error || '未探测到服务';
      await sleep(800);
    }
    const tail = launched && launched.logPath ? this._readLogTail(launched.logPath) : '';
    throw new Error(`等待内置 ComfyUI 启动超时：${lastError}${tail ? '\n' + tail : ''}`);
  }

  loadBuiltinGraph() {
    const data = readJsonSafe(this.builtinWorkflowPath, null);
    if (!workflowDataFormat(data)) {
      throw new Error('软件内置工作流文件缺失或损坏');
    }
    return data;
  }

  _scanBuiltinWorkflowEntries() {
    const map = new Map();
    for (const name of this._listWorkflowFolderNames()) {
      const folder = path.join(this._workflowsRoot(), name);
      const filesDir = path.join(folder, WORKFLOW_FILES_DIR);
      let files = [];
      try {
        files = fs
          .readdirSync(filesDir, { withFileTypes: true })
          .filter((entry) => entry && entry.isFile() && /\.json$/i.test(entry.name))
          .map((entry) => entry.name)
          .sort((a, b) => a.localeCompare(b, 'zh-CN', { sensitivity: 'base' }));
      } catch {
        files = [];
      }
      const entry = {
        id: `builtin:${name}`,
        name,
        source: 'builtin',
        builtin: true,
        folder,
        fileName: '',
        raw: null,
        format: '',
        error: '',
        graph: null,
        hasSampler: false,
        hasPositive: false,
        hasNegative: false,
        hasSeed: false,
        hasResolution: false,
      };
      if (!files.length) {
        entry.error = '工作流文件夹下没有工作流文件，请放入一个 .json 工作流文件';
        map.set(entry.id, entry);
        continue;
      }
      if (files.length > 1) {
        entry.error = '工作流文件夹下有多个工作流文件，请只保留一个';
        map.set(entry.id, entry);
        continue;
      }
      entry.fileName = files[0];
      const raw = readJsonSafe(path.join(filesDir, files[0]), null);
      if (raw === null) {
        entry.error = '工作流文件不是有效的 JSON';
        map.set(entry.id, entry);
        continue;
      }
      const format = workflowDataFormat(raw);
      if (!format) {
        entry.error = '工作流文件不是有效的 ComfyUI 工作流';
        map.set(entry.id, entry);
        continue;
      }
      entry.raw = raw;
      entry.format = format;
      Object.assign(entry, analyzeWorkflowFlags(raw));
      map.set(entry.id, entry);
    }
    return map;
  }

  _builtinWorkflowEntry(workflowId) {
    if (!this.builtinWorkflows || !this.builtinWorkflows.size) {
      this.builtinWorkflows = this._scanBuiltinWorkflowEntries();
    }
    let id = String(workflowId || '');
    if (!id || id === 'builtin') {
      id = this.builtinWorkflows.has('builtin:Krea2')
        ? 'builtin:Krea2'
        : this.builtinWorkflows.keys().next().value || '';
    }
    const entry = this.builtinWorkflows.get(id);
    if (!entry) throw new Error('选择的工作流已不存在，请刷新工作流列表后重试');
    if (entry.error) throw new Error(entry.error);
    return entry;
  }

  _readNodeTypes() {
    if (this.nodeTypes) return this.nodeTypes;
    const raw = readJsonSafe(this.nodeTypesPath, null);
    const list = Array.isArray(raw)
      ? raw
      : raw && Array.isArray(raw.nodeTypes)
        ? raw.nodeTypes
        : null;
    if (!list) throw new Error('软件的 ComfyUI 节点清单文件缺失，无法校验工作流');
    this.nodeTypes = new Set(
      list.map((value) => String(value || '').trim()).filter(Boolean)
    );
    return this.nodeTypes;
  }

  async checkWorkflow(payload) {
    const input = payload && typeof payload === 'object' ? payload : {};
    const content = typeof input.content === 'string' ? input.content : '';
    let data;
    try {
      data = JSON.parse(content);
    } catch {
      return { valid: false, error: '工作流文件不是有效的 JSON' };
    }
    const format = workflowDataFormat(data);
    if (!format) return { valid: false, error: '工作流文件不是有效的 ComfyUI 工作流' };
    let allowed;
    try {
      allowed = this._readNodeTypes();
    } catch (err) {
      return { valid: false, error: (err && err.message) || '无法读取节点清单' };
    }
    const unknown = [
      ...new Set(
        collectWorkflowNodeTypes(data).filter(
          (type) => !FRONTEND_ONLY_NODES.has(type) && !allowed.has(type)
        )
      ),
    ];
    if (unknown.length) {
      return {
        valid: false,
        error: '工作流含有本软件未包含节点，请使用comfyui桌面端。',
        unknownNodes: unknown,
      };
    }
    return { valid: true, format };
  }

  async createWorkflow(payload) {
    const input = payload && typeof payload === 'object' ? payload : {};
    const name = validateWorkflowName(input.name);
    const folder = path.join(this._workflowsRoot(), name);
    if (fs.existsSync(folder)) throw new Error('已存在同名的工作流文件夹，请换一个名称');
    this._ensureWorkflowFolders(name);
    this.builtinWorkflows = this._scanBuiltinWorkflowEntries();
    return { id: `builtin:${name}`, name };
  }

  async importWorkflow(payload) {
    const input = payload && typeof payload === 'object' ? payload : {};
    const name = validateWorkflowName(input.name);
    const content = typeof input.content === 'string' ? input.content : '';
    const checked = await this.checkWorkflow({ content });
    if (!checked.valid) {
      const err = new Error(checked.error || '工作流校验失败');
      if (Array.isArray(checked.unknownNodes)) err.unknownNodes = checked.unknownNodes;
      throw err;
    }
    let data;
    try {
      data = JSON.parse(content);
    } catch {
      throw new Error('工作流文件不是有效的 JSON');
    }
    const folder = path.join(this._workflowsRoot(), name);
    if (fs.existsSync(folder)) throw new Error('已存在同名的工作流文件夹，请换一个名称');
    const fileName = safeWorkflowFileName(input.fileName, name);
    this._ensureWorkflowFolders(name);
    fs.writeFileSync(
      path.join(folder, WORKFLOW_FILES_DIR, fileName),
      JSON.stringify(data, null, 2),
      'utf8'
    );
    this.builtinWorkflows = this._scanBuiltinWorkflowEntries();
    return { id: `builtin:${name}`, name, fileName };
  }

  async getObjectInfo(baseURL) {
    if (this.objectInfo && this.objectInfoBase === baseURL) return this.objectInfo;
    try {
      const res = await fetch(joinUrl(baseURL, '/object_info'), {
        signal: AbortSignal.timeout(30000),
      });
      if (!res.ok) return {};
      const data = await res.json();
      if (data && typeof data === 'object' && !Array.isArray(data)) {
        this.objectInfo = data;
        this.objectInfoBase = baseURL;
        return data;
      }
    } catch {
      /* ignore */
    }
    return {};
  }

  _workflowPublic(entry) {
    return {
      id: entry.id,
      name: entry.name,
      source: entry.source,
      builtin: !!entry.builtin,
      hasSampler: !!entry.hasSampler,
      hasPositive: !!entry.hasPositive,
      hasNegative: !!entry.hasNegative,
      hasSeed: !!entry.hasSeed,
      hasResolution: !!entry.hasResolution,
      imageInputCount: Number(entry.imageInputCount) || 0,
      hasImage: (Number(entry.imageInputCount) || 0) > 0,
      modelContext: extractWorkflowModelContext(entry.raw),
      error: entry.error || '',
    };
  }

  async listWorkflows() {
    const defaults = {
      ratios: RESOLUTION_RATIOS,
      defaultRatio: DEFAULT_RATIO_ID,
      defaultSize: DEFAULT_SIZE_KEY,
    };
    if (this.mode() === 'builtin') {
      this._ensureDefaultWorkflowFolder();
      this.builtinWorkflows = this._scanBuiltinWorkflowEntries();
      const list = [...this.builtinWorkflows.values()].map((entry) =>
        this._workflowPublic(entry)
      );
      let defaultId = 'builtin:Krea2';
      if (!this.builtinWorkflows.has(defaultId)) {
        defaultId =
          (list.find((entry) => !entry.error) || {}).id || (list[0] && list[0].id) || '';
      }
      return {
        edition: this.edition,
        mode: 'builtin',
        instance: null,
        workflows: list,
        defaultId,
        ...defaults,
      };
    }
    const baseURL = this.externalBaseURL;
    const health = await this.probe(baseURL, 2500);
    if (!health.healthy) {
      throw new Error(`外部 ComfyUI 未连接：${baseURL}（${health.error || '连接失败'}）`);
    }
    const graphMap = new Map();
    const list = [];
    let objectInfo = null;
    try {
      const res = await fetch(joinUrl(baseURL, '/userdata?dir=workflows'), {
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) throw new Error(`读取工作流文件夹失败（HTTP ${res.status}）`);
      const names = await res.json();
      if (!Array.isArray(names)) throw new Error('外部 ComfyUI 返回的工作流列表格式不正确');
      const files = names
        .map((value) => String(value || ''))
        .filter((name) => name && /\.json$/i.test(name))
        .slice(0, MAX_WORKFLOW_FILES);
      let fetched = 0;
      for (const name of files) {
        if (fetched >= MAX_WORKFLOW_READS) break;
        fetched += 1;
        try {
          const wfRes = await fetch(
            joinUrl(baseURL, '/userdata/workflows%2F' + encodeURIComponent(name)),
            { signal: AbortSignal.timeout(8000) }
          );
          if (!wfRes.ok) continue;
          const wfData = await wfRes.json();
          let graph = null;
          if (looksLikeApiGraph(wfData)) {
            graph = wfData;
          } else {
            if (!objectInfo) objectInfo = await this.getObjectInfo(baseURL);
            graph = uiGraphToApi(wfData, objectInfo);
          }
          if (!graph || !looksLikeApiGraph(graph)) continue;
          const flags = analyzeGraph(graph);
          if (!flags.hasSampler) continue;
          const id = `user:${name}`;
          if (graphMap.has(id)) continue;
          const entry = {
            id,
            name: name.replace(/\.json$/i, ''),
            source: 'user',
            builtin: false,
            graph,
            ...flags,
          };
          graphMap.set(id, entry);
          list.push(this._workflowPublic(entry));
        } catch {
          /* 单个工作流解析失败时跳过 */
        }
      }
    } catch (err) {
      throw new Error(
        '读取外部 ComfyUI 工作流文件夹失败：' + (err && err.message ? err.message : String(err))
      );
    }
    this.workflowGraphs = graphMap;
    this.workflowBase = baseURL;
    return {
      edition: this.edition,
      mode: 'external',
      instance: { id: 'external', label: '外部 ComfyUI', baseURL },
      workflows: list,
      defaultId: (list[0] && list[0].id) || '',
      ...defaults,
    };
  }

  async resolveWorkflowGraph(workflowId, baseURL, mode) {
    if (mode === 'builtin') {
      this._ensureDefaultWorkflowFolder();
      this.builtinWorkflows = this._scanBuiltinWorkflowEntries();
      const entry = this._builtinWorkflowEntry(workflowId);
      let graph;
      if (entry.format === 'api') {
        graph = JSON.parse(JSON.stringify(entry.raw));
      } else {
        const info = await this.getObjectInfo(baseURL);
        graph = uiGraphToApi(JSON.parse(JSON.stringify(entry.raw)), info);
        if (!looksLikeApiGraph(graph)) {
          throw new Error('工作流转换失败，请检查工作流节点是否完整');
        }
      }
      const flags = analyzeGraph(graph);
      return { ...entry, graph, ...flags };
    }
    const id = String(workflowId || '');
    if (!this.workflowGraphs || this.workflowBase !== baseURL) {
      await this.listWorkflows();
    }
    let entry = this.workflowGraphs ? this.workflowGraphs.get(id) : null;
    if (!entry) {
      await this.listWorkflows();
      entry = this.workflowGraphs ? this.workflowGraphs.get(id) : null;
    }
    if (!entry) throw new Error('选择的工作流已不存在，请刷新工作流列表后重试');
    return entry;
  }

  _loraConfigPath() {
    return path.join(this.dataDir, LORA_CONFIG_FILE);
  }

  _loraBackupDir() {
    return path.join(this.dataDir, LORA_BACKUP_DIR);
  }

  _loraBackupPath(filename) {
    const hash = crypto.createHash('sha256').update(String(filename)).digest('hex').slice(0, 20);
    return path.join(this._loraBackupDir(), hash + '.json');
  }

  _scanLoras(workflowName) {
    const roots = [];
    if (workflowName) {
      roots.push(path.join(this._workflowsRoot(), workflowName, 'loras'));
    } else {
      roots.push(path.join(this.modelRoot, 'loras'));
      for (const name of this._listWorkflowFolderNames()) {
        roots.push(path.join(this._workflowsRoot(), name, 'loras'));
      }
    }
    const results = [];
    const seen = new Set();
    const walk = (dir, rel, depth) => {
      if (depth > 6) return;
      let entries;
      try {
        entries = fs.readdirSync(dir, { withFileTypes: true });
      } catch {
        return;
      }
      for (const entry of entries) {
        if (!entry || !entry.name || entry.name.startsWith('.')) continue;
        const full = path.join(dir, entry.name);
        const relName = rel ? rel + '/' + entry.name : entry.name;
        if (entry.isDirectory()) walk(full, relName, depth + 1);
        else if (
          entry.isFile() &&
          LORA_FILE_EXTENSIONS.has(path.extname(entry.name).toLowerCase())
        ) {
          if (!seen.has(relName)) {
            seen.add(relName);
            results.push(relName);
          }
        }
      }
    };
    for (const root of roots) {
      try {
        if (!fs.statSync(root).isDirectory()) continue;
      } catch {
        continue;
      }
      walk(root, '', 0);
    }
    results.sort((a, b) => a.localeCompare(b, 'zh-CN', { sensitivity: 'base' }));
    return results;
  }

  _loraConfigMap() {
    const file = this._loraConfigPath();
    const raw = readJsonSafe(file, {});
    const obj = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
    const map =
      obj.workflows && typeof obj.workflows === 'object' && !Array.isArray(obj.workflows)
        ? { ...obj.workflows }
        : {};
    if (Array.isArray(obj.entries) && !Object.prototype.hasOwnProperty.call(map, 'builtin:Krea2')) {
      map['builtin:Krea2'] = obj.entries;
    }
    return map;
  }

  _readBuiltinLoraConfig(workflowId) {
    const map = this._loraConfigMap();
    if (!Object.prototype.hasOwnProperty.call(map, workflowId)) return null;
    try {
      return normalizeLoraEntries(map[workflowId]);
    } catch {
      return null;
    }
  }

  _writeBuiltinLoraConfig(workflowId, entries) {
    const map = this._loraConfigMap();
    map[workflowId] = entries;
    writeJsonAtomic(this._loraConfigPath(), { workflows: map });
  }

  _removeBuiltinLoraConfig(workflowId) {
    const map = this._loraConfigMap();
    delete map[workflowId];
    if (Object.keys(map).length) {
      writeJsonAtomic(this._loraConfigPath(), { workflows: map });
    } else {
      fs.rmSync(this._loraConfigPath(), { force: true });
    }
  }

  _externalWorkflowFilename(workflowId) {
    const id = String(workflowId || '');
    if (!id.startsWith('user:')) throw new Error('请先选择工作流');
    const name = id.slice(5);
    if (
      !name ||
      name.length > 255 ||
      name.includes('/') ||
      name.includes('\\') ||
      name.includes('..') ||
      !/\.json$/i.test(name)
    ) {
      throw new Error('工作流文件名无效');
    }
    return name;
  }

  async _fetchExternalWorkflow(baseURL, filename) {
    const res = await fetch(
      joinUrl(baseURL, '/userdata/workflows%2F' + encodeURIComponent(filename)),
      { signal: AbortSignal.timeout(10000) }
    );
    if (!res.ok) throw new Error(`读取工作流失败（HTTP ${res.status}）`);
    const text = await res.text();
    try {
      return JSON.parse(text);
    } catch {
      throw new Error('工作流文件不是有效的 JSON');
    }
  }

  async _postExternalWorkflow(baseURL, filename, data) {
    const res = await fetch(
      joinUrl(baseURL, '/userdata/workflows%2F' + encodeURIComponent(filename)),
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data, null, 2),
        signal: AbortSignal.timeout(10000),
      }
    );
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new Error(
        `保存工作流失败（HTTP ${res.status}${text ? '：' + text.slice(0, 200) : ''}）`
      );
    }
  }

  async loraState(payload) {
    const input = payload && typeof payload === 'object' ? payload : {};
    const loras = this._scanLoras();
    if (this.mode() === 'builtin') {
      this._ensureDefaultWorkflowFolder();
      this.builtinWorkflows = this._scanBuiltinWorkflowEntries();
      const workflowId = String(input.workflowId || 'builtin:Krea2');
      const entry = this._builtinWorkflowEntry(workflowId);
      const info = analyzeWorkflowLora(entry.raw);
      const saved = this._readBuiltinLoraConfig(entry.id);
      return {
        mode: 'builtin',
        workflowId: entry.id,
        workflowName: entry.name,
        loras: this._scanLoras(entry.name),
        entries: saved !== null ? saved : info.entries,
        canRestore: saved !== null,
      };
    }
    const workflowId = String(input.workflowId || '');
    if (!workflowId) throw new Error('请先选择工作流');
    const baseURL = this.externalBaseURL;
    const health = await this.probe(baseURL, 2500);
    if (!health.healthy) {
      throw new Error(`外部 ComfyUI 未连接：${baseURL}（${health.error || '连接失败'}）`);
    }
    const filename = this._externalWorkflowFilename(workflowId);
    const raw = await this._fetchExternalWorkflow(baseURL, filename);
    const info = analyzeWorkflowLora(raw);
    return {
      mode: 'external',
      workflowId,
      workflowName: filename.replace(/\.json$/i, ''),
      loras,
      entries: info.entries,
      canRestore: fs.existsSync(this._loraBackupPath(filename)),
    };
  }

  async saveLora(payload) {
    const input = payload && typeof payload === 'object' ? payload : {};
    const entries = normalizeLoraEntries(input.entries);
    if (this.mode() === 'builtin') {
      this._ensureDefaultWorkflowFolder();
      this.builtinWorkflows = this._scanBuiltinWorkflowEntries();
      const workflowId = String(input.workflowId || 'builtin:Krea2');
      const entry = this._builtinWorkflowEntry(workflowId);
      replaceWorkflowLora(entry.raw, entries);
      this._writeBuiltinLoraConfig(entry.id, entries);
      return { saved: true, entries };
    }
    if (!entries.length) {
      throw new Error('外部工作流至少需要保留一个 LoRA 加载器，否则无法再次识别 LoRA 串');
    }
    const workflowId = String(input.workflowId || '');
    if (!workflowId) throw new Error('请先选择工作流');
    const baseURL = this.externalBaseURL;
    const health = await this.probe(baseURL, 2500);
    if (!health.healthy) {
      throw new Error(`外部 ComfyUI 未连接：${baseURL}（${health.error || '连接失败'}）`);
    }
    const filename = this._externalWorkflowFilename(workflowId);
    const raw = await this._fetchExternalWorkflow(baseURL, filename);
    const modified = replaceWorkflowLora(raw, entries);
    const backupPath = this._loraBackupPath(filename);
    if (!fs.existsSync(backupPath)) writeJsonAtomic(backupPath, raw);
    await this._postExternalWorkflow(baseURL, filename, modified);
    this.workflowGraphs = null;
    this.workflowBase = '';
    return { saved: true, entries };
  }

  async resetLora(payload) {
    const input = payload && typeof payload === 'object' ? payload : {};
    if (this.mode() === 'builtin') {
      this._ensureDefaultWorkflowFolder();
      this.builtinWorkflows = this._scanBuiltinWorkflowEntries();
      const workflowId = String(input.workflowId || 'builtin:Krea2');
      const entry = this._builtinWorkflowEntry(workflowId);
      const info = analyzeWorkflowLora(entry.raw);
      this._removeBuiltinLoraConfig(entry.id);
      return { reset: true, entries: info.entries, canRestore: false };
    }
    const workflowId = String(input.workflowId || '');
    if (!workflowId) throw new Error('请先选择工作流');
    const baseURL = this.externalBaseURL;
    const health = await this.probe(baseURL, 2500);
    if (!health.healthy) {
      throw new Error(`外部 ComfyUI 未连接：${baseURL}（${health.error || '连接失败'}）`);
    }
    const filename = this._externalWorkflowFilename(workflowId);
    const backupPath = this._loraBackupPath(filename);
    if (!fs.existsSync(backupPath)) throw new Error('没有可恢复的默认工作流');
    const raw = readJsonSafe(backupPath, null);
    if (!raw) throw new Error('默认工作流备份已损坏，无法恢复');
    const info = analyzeWorkflowLora(raw);
    await this._postExternalWorkflow(baseURL, filename, raw);
    await fs.promises.rm(backupPath, { force: true }).catch(() => {});
    this.workflowGraphs = null;
    this.workflowBase = '';
    return { reset: true, entries: info.entries, canRestore: false };
  }

  async generate(payload) {
    if (this.active) throw new Error('已有图片正在生成，请先等待完成或点击取消');
    const input = payload && typeof payload === 'object' ? payload : {};
    const mode = this.mode();
    let prepared;
    try {
      prepared = await this.prepare();
    } catch (err) {
      throw new Error((err && err.message) || 'ComfyUI 尚未就绪');
    }
    const baseURL = prepared.baseURL;
    const prompt = String(input.prompt || '').slice(0, MAX_PROMPT_CHARS);
    const negativePrompt = String(input.negativePrompt || '').slice(0, MAX_PROMPT_CHARS);
    const referenceImages = (Array.isArray(input.images)
      ? input.images
      : Array.isArray(input.imagePaths)
        ? input.imagePaths
        : []
    )
      .map((value) => (typeof value === 'string' ? value.trim() : ''))
      .filter(Boolean)
      .slice(0, 2);
    let workflowId = String(input.workflowId || '');
    if (mode !== 'builtin' && !workflowId) throw new Error('请先选择工作流');
    const { ratio, size } = resolveResolution(
      String(input.ratioId || DEFAULT_RATIO_ID),
      input.sizeKey ? String(input.sizeKey) : ''
    );
    const entry = await this.resolveWorkflowGraph(workflowId, baseURL, mode);
    workflowId = entry.id || workflowId;
    const graph = JSON.parse(JSON.stringify(entry.graph));
    if (mode === 'builtin') {
      const savedLoras = this._readBuiltinLoraConfig(workflowId);
      if (savedLoras !== null) {
        try {
          replaceApiLoraChain(graph, savedLoras);
        } catch (err) {
          throw new Error(
            '保存的 LoRA 设置无法应用到内置工作流：' + ((err && err.message) || String(err))
          );
        }
      }
    }
    if (referenceImages.length) {
      const loadIds = Object.keys(graph)
        .filter((id) => graph[id] && String(graph[id].class_type || '') === 'LoadImage')
        .sort((a, b) => Number(a) - Number(b) || a.localeCompare(b));
      const uploadCount = Math.min(loadIds.length, referenceImages.length);
      for (let i = 0; i < uploadCount; i += 1) {
        const uploaded = await this._uploadReferenceImage(baseURL, referenceImages[i]);
        if (!graph[loadIds[i]].inputs || typeof graph[loadIds[i]].inputs !== 'object') {
          graph[loadIds[i]].inputs = {};
        }
        graph[loadIds[i]].inputs.image = uploaded;
      }
      // 只导入少量参考图时，跳过工作流里多余的图片输入节点，避免使用默认占位图片
      for (let i = uploadCount; i < loadIds.length; i += 1) {
        const unusedId = loadIds[i];
        for (const nodeId of Object.keys(graph)) {
          if (nodeId === unusedId) continue;
          const node = graph[nodeId];
          if (!node || !node.inputs || typeof node.inputs !== 'object') continue;
          for (const key of Object.keys(node.inputs)) {
            const value = node.inputs[key];
            if (Array.isArray(value) && value.length >= 2 && String(value[0]) === String(unusedId)) {
              delete node.inputs[key];
            }
          }
        }
        delete graph[unusedId];
      }
    }
    const seed = crypto.randomBytes(4).readUInt32BE(0);
    injectPromptInputs(graph, { prompt, negativePrompt, seed });
    applyResolution(graph, ratio, size);
    const controller = new AbortController();
    const job = { controller, promptId: '', baseURL, cancelled: false };
    this.active = job;
    const startedAt = Date.now();
    try {
      const submit = await fetch(joinUrl(baseURL, '/prompt'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: graph }),
        signal: controller.signal,
      });
      const submitData = await submit.json().catch(() => ({}));
      if (!submit.ok) {
        const detail =
          (submitData && submitData.error && (submitData.error.message || submitData.error)) ||
          `HTTP ${submit.status}`;
        throw new Error('提交生成任务失败：' + String(detail));
      }
      if (submitData && submitData.node_errors && Object.keys(submitData.node_errors).length > 0) {
        throw new Error('工作流节点报错：' + JSON.stringify(submitData.node_errors).slice(0, 300));
      }
      const promptId = String((submitData && submitData.prompt_id) || '');
      if (!promptId) throw new Error('ComfyUI 没有返回任务编号');
      job.promptId = promptId;
      const deadline = Date.now() + GENERATE_TIMEOUT_MS;
      let output = null;
      while (Date.now() < deadline) {
        if (controller.signal.aborted) throw new Error('已取消生成');
        await sleep(POLL_INTERVAL_MS);
        if (controller.signal.aborted) throw new Error('已取消生成');
        const histRes = await fetch(joinUrl(baseURL, '/history/' + encodeURIComponent(promptId)), {
          signal: controller.signal,
        });
        if (!histRes.ok) continue;
        const hist = await histRes.json().catch(() => ({}));
        const record = hist && hist[promptId];
        if (!record) continue;
        const status = record.status && record.status.status_str;
        if (status === 'error') throw new Error(historyErrorMessage(record));
        for (const outputNode of Object.values(record.outputs || {})) {
          const images = (outputNode && outputNode.images) || [];
          for (const image of images) {
            if (image && image.filename) {
              output = image;
              break;
            }
          }
          if (output) break;
        }
        if (output) break;
        if (status === 'success') throw new Error('生成完成但没有找到输出图片');
      }
      if (!output) throw new Error('生成超时，请稍后重试');
      const query = new URLSearchParams({
        filename: output.filename,
        subfolder: output.subfolder || '',
        type: output.type || 'output',
      });
      const viewRes = await fetch(joinUrl(baseURL, '/view?' + query.toString()), {
        signal: controller.signal,
      });
      if (!viewRes.ok) throw new Error(`下载生成结果失败（HTTP ${viewRes.status}）`);
      const bytes = Buffer.from(await viewRes.arrayBuffer());
      if (!bytes.length || bytes.length > MAX_IMAGE_BYTES) throw new Error('生成结果图片大小异常');
      const ext = sniffImageExtension(bytes);
      if (!ext) throw new Error('ComfyUI 返回的不是可识别的图片');
      const id = RESULT_PREFIX + Date.now().toString(36) + '_' + crypto.randomBytes(4).toString('hex');
      const resultFileName = id + ext;
      await fs.promises.mkdir(this.resultDir, { recursive: true });
      const resultPath = path.join(this.resultDir, resultFileName);
      await fs.promises.writeFile(resultPath, bytes);
      const meta = {
        id,
        file: resultFileName,
        filename: output.filename || resultFileName,
        prompt,
        negativePrompt,
        hasNegativePrompt: negativePrompt.trim() !== '',
        ratioId: ratio.id,
        sizeKey: size.key,
        width: size.width,
        height: size.height,
        seed,
        workflowId,
        workflowName: entry.name,
        mode,
        elapsedMs: Date.now() - startedAt,
        createdAt: Date.now(),
        bytes: bytes.length,
        savedGallery: false,
        adopted: null,
      };
      this.results.set(id, meta);
      this._persistResultMeta(meta);
      return { result: meta };
    } catch (err) {
      if (err && err.name === 'AbortError') throw new Error('已取消生成');
      throw err;
    } finally {
      this.active = null;
    }
  }

  async cancel() {
    const job = this.active;
    if (!job) return { cancelled: false };
    job.cancelled = true;
    try {
      job.controller.abort();
    } catch {
      /* ignore */
    }
    if (job.promptId) {
      try {
        await fetch(joinUrl(job.baseURL, '/interrupt'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: '{}',
          signal: AbortSignal.timeout(4000),
        });
      } catch {
        /* ignore */
      }
      try {
        await fetch(joinUrl(job.baseURL, '/queue'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ delete: [job.promptId] }),
          signal: AbortSignal.timeout(4000),
        });
      } catch {
        /* ignore */
      }
    }
    return { cancelled: true };
  }

  isSafeResultId(id) {
    return typeof id === 'string' && /^gen_[a-z0-9]+_[a-f0-9]+$/.test(id);
  }

  async findResult(id) {
    if (!this.isSafeResultId(id)) throw new Error('生成结果编号无效');
    let meta = this.results.get(id) || null;
    if (!meta) {
      const sidecar = path.join(this.resultDir, id + '.json');
      const data = readJsonSafe(sidecar, null);
      if (data && data.file) meta = data;
    }
    if (!meta) throw new Error('生成结果已不存在，请重新生成');
    const filePath = path.join(this.resultDir, meta.file);
    if (!filePath.startsWith(this.resultDir + path.sep) || !fs.existsSync(filePath)) {
      throw new Error('生成结果文件已不存在，请重新生成');
    }
    return { meta, filePath };
  }

  async _findGalleryCopy(meta) {
    if (!meta) return '';
    if (
      typeof meta.galleryName === 'string' &&
      meta.galleryName &&
      path.basename(meta.galleryName) === meta.galleryName &&
      fs.existsSync(path.join(this.galleryDir, meta.galleryName))
    ) {
      return meta.galleryName;
    }
    return '';
  }

  _forgetGalleryFile(name) {
    if (!name) return;
    for (const meta of this.results.values()) {
      if (meta && meta.galleryName === name) {
        meta.savedGallery = false;
        delete meta.galleryName;
        delete meta.savedGalleryAt;
        this._persistResultMeta(meta);
      }
    }
  }

  _applyGalleryRenames(renamed) {
    if (!Array.isArray(renamed) || !renamed.length) return;
    const map = new Map();
    for (const item of renamed) {
      if (item && item.from && item.to) map.set(item.from, item.to);
    }
    if (!map.size) return;
    for (const meta of this.results.values()) {
      if (meta && meta.galleryName && map.has(meta.galleryName)) {
        meta.galleryName = map.get(meta.galleryName);
        meta.savedGallery = true;
        this._persistResultMeta(meta);
      }
    }
  }

  handleGalleryRemoved(names) {
    if (!Array.isArray(names)) return;
    for (const name of names) this._forgetGalleryFile(name);
  }

  handleGalleryRenamed(renamed) {
    this._applyGalleryRenames(renamed);
  }

  async _ensureGallerySaved(meta, filePath) {
    let name = await this._findGalleryCopy(meta);
    if (name) {
      if (meta.galleryName !== name || meta.savedGallery !== true) {
        meta.galleryName = name;
        meta.savedGallery = true;
        if (!meta.savedGalleryAt) meta.savedGalleryAt = Date.now();
        this.results.set(meta.id, meta);
        this._persistResultMeta(meta);
      }
      return name;
    }
    const bytes = await fs.promises.readFile(filePath);
    const saved = await saveGalleryImage(bytes, this.galleryDir);
    meta.savedGallery = true;
    meta.savedGalleryAt = Date.now();
    meta.galleryName = saved.name;
    this.results.set(meta.id, meta);
    this._persistResultMeta(meta);
    return saved.name;
  }

  async saveToGallery(id) {
    const { meta, filePath } = await this.findResult(id);
    const bytes = await fs.promises.readFile(filePath);
    const saved = await saveGalleryImage(bytes, this.galleryDir);
    meta.savedGallery = true;
    meta.savedGalleryAt = Date.now();
    meta.galleryName = saved.name;
    this.results.set(meta.id, meta);
    this._persistResultMeta(meta);
    return { ...saved, galleryName: saved.name, result: meta };
  }

  async galleryStatus(id) {
    const { meta, filePath } = await this.findResult(id);
    const name = await this._findGalleryCopy(meta);
    if (name) {
      if (meta.galleryName !== name || meta.savedGallery !== true) {
        meta.galleryName = name;
        meta.savedGallery = true;
        if (!meta.savedGalleryAt) meta.savedGalleryAt = Date.now();
        this.results.set(meta.id, meta);
        this._persistResultMeta(meta);
      }
      return { saved: true, galleryName: name };
    }
    if (meta.savedGallery || meta.galleryName) {
      meta.savedGallery = false;
      delete meta.galleryName;
      delete meta.savedGalleryAt;
      this.results.set(meta.id, meta);
      this._persistResultMeta(meta);
    }
    return { saved: false, galleryName: '' };
  }

  async removeFromGallery(id) {
    const { meta } = await this.findResult(id);
    let name = await this._findGalleryCopy(meta);
    let removed = false;
    if (name) {
      const target = path.join(this.galleryDir, name);
      if (target.startsWith(this.galleryDir + path.sep)) {
        try {
          await fs.promises.unlink(target);
          removed = true;
        } catch (err) {
          if (!err || err.code !== 'ENOENT') throw err;
        }
      }
      try {
        const result = await renumberGallery(this.galleryDir);
        this._applyGalleryRenames(result.renamed);
      } catch {
        /* 重命名失败不影响移除结果 */
      }
    }
    this._forgetGalleryFile(meta.galleryName || name);
    return { removed, galleryName: name || '' };
  }

  async adopt(id) {
    const { meta, filePath } = await this.findResult(id);
    const existing = meta.adopted;
    if (
      existing &&
      existing.image &&
      typeof existing.image.file === 'string' &&
      isSafeMediaName(existing.image.file) &&
      fs.existsSync(path.join(this.library.mediaDir, existing.image.file))
    ) {
      const galleryName = await this._ensureGallerySaved(meta, filePath);
      return {
        image: existing.image,
        cover: existing.cover || { file: existing.image.file, name: existing.image.name },
        meta,
        galleryName,
      };
    }
    const files = await this.library.importMedia(
      [{ path: filePath, name: meta.filename || meta.file }],
      'image'
    );
    if (!files.length) throw new Error('无法把生成图保存到数据目录');
    const image = files[0];
    let cover = null;
    try {
      const { nativeImage } = require('electron');
      const full = nativeImage.createFromPath(filePath);
      if (full && !full.isEmpty()) {
        const size = full.getSize();
        const edge = Math.min(size.width, size.height);
        if (edge >= 8) {
          const crop = full.crop({
            x: Math.round((size.width - edge) / 2),
            y: Math.round((size.height - edge) / 2),
            width: edge,
            height: edge,
          });
          const resized = crop.resize({ width: 512, height: 512, quality: 'good' });
          const jpeg = resized.toJPEG(90);
          if (jpeg && jpeg.length) {
            const coverFiles = await this.library.importMedia(
              [{ buffer: jpeg, name: 'cover.jpg', mime: 'image/jpeg' }],
              'cover'
            );
            if (coverFiles.length) cover = coverFiles[0];
          }
        }
      }
    } catch {
      cover = null;
    }
    if (!cover) cover = { file: image.file, name: image.name };
    meta.adopted = { image, cover };
    this.results.set(meta.id, meta);
    this._persistResultMeta(meta);
    const galleryName = await this._ensureGallerySaved(meta, filePath);
    return { image, cover, meta, galleryName };
  }

  async deleteResult(id) {
    if (!this.isSafeResultId(id)) throw new Error('生成结果编号无效');
    const sidecar = path.join(this.resultDir, id + '.json');
    let meta = this.results.get(id) || null;
    if (!meta) {
      const data = readJsonSafe(sidecar, null);
      if (data && data.file) meta = data;
    }
    const candidates = [];
    if (meta && typeof meta.file === 'string' && meta.file.startsWith(id + '.')) {
      candidates.push(path.join(this.resultDir, meta.file));
    }
    try {
      const entries = await fs.promises.readdir(this.resultDir);
      for (const entry of entries) {
        if (entry.startsWith(id + '.')) candidates.push(path.join(this.resultDir, entry));
      }
    } catch {
      /* ignore */
    }
    const seen = new Set();
    for (const filePath of candidates) {
      if (seen.has(filePath)) continue;
      seen.add(filePath);
      if (!filePath.startsWith(this.resultDir + path.sep)) continue;
      await fs.promises.rm(filePath, { force: true }).catch(() => {});
    }
    await fs.promises.rm(sidecar, { force: true }).catch(() => {});
    this.results.delete(id);
    return { deleted: true };
  }

  async clearResults() {
    let count = 0;
    try {
      const entries = await fs.promises.readdir(this.resultDir, { withFileTypes: true });
      for (const entry of entries) {
        if (!entry.isFile() || !entry.name.startsWith(RESULT_PREFIX)) continue;
        await fs.promises.rm(path.join(this.resultDir, entry.name), { force: true }).catch(() => {});
        count += 1;
      }
    } catch {
      /* 目录不存在时视为已清空 */
    }
    this.results.clear();
    return { cleared: count };
  }

  async _uploadReferenceImage(baseURL, filePath) {
    const source = String(filePath || '').trim();
    if (!source) throw new Error('参考图路径为空');
    let stat;
    try {
      stat = await fs.promises.stat(source);
    } catch {
      throw new Error('参考图不存在：' + source);
    }
    if (!stat.isFile()) throw new Error('参考图不是文件：' + source);
    if (stat.size <= 0 || stat.size > MAX_IMAGE_BYTES) throw new Error('参考图大小异常');
    const bytes = await fs.promises.readFile(source);
    const ext = sniffImageExtension(bytes);
    if (!ext) throw new Error('参考图不是可识别的图片格式：' + path.basename(source));
    const mimeByExt = {
      '.png': 'image/png',
      '.jpg': 'image/jpeg',
      '.webp': 'image/webp',
      '.gif': 'image/gif',
      '.bmp': 'image/bmp',
      '.avif': 'image/avif',
    };
    const fileName = `ref_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}${ext}`;
    const form = new FormData();
    form.append('image', new Blob([bytes], { type: mimeByExt[ext] || 'application/octet-stream' }), fileName);
    form.append('type', 'input');
    form.append('overwrite', 'true');
    const res = await fetch(joinUrl(baseURL, '/upload/image'), {
      method: 'POST',
      body: form,
      signal: AbortSignal.timeout(60000),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const detail = (data && (data.error || data.message)) || `HTTP ${res.status}`;
      throw new Error('上传参考图失败：' + String(detail));
    }
    const name = String((data && data.name) || '').trim();
    if (!name) throw new Error('ComfyUI 没有返回参考图文件名');
    return data && data.subfolder ? `${data.subfolder}/${name}` : name;
  }
}

module.exports = {
  ComfyService,
  KREA2_RATIOS: RESOLUTION_RATIOS,
  sniffImageExtension,
  saveGalleryImage,
  normalizeLoraEntries,
  analyzeApiLoraChain,
  replaceApiLoraChain,
  analyzeUiLoraChain,
  replaceUiLoraChain,
};
