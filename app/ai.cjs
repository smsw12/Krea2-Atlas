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
  '   第二段（人物主体）：年龄与气质、清晰的性别特征（原文有或可由上下文自然判断时，按原设定自然呈现：面部轮廓、眉形、眼型、鼻梁鼻型、唇形、下颌线与骨骼感）、肤色与肌肤质感、发型发色与碎发、瞳色与眼神、表情、唇色、面部小特征与体型；',
  '   第三段（服装与随身物品）：逐件写出款式、颜色、版型、材质、垂坠感、配饰与数量关系（例如 one champagne-ivory silk slip dress、one oversized white linen shirt、one thin gold waist chain、one pair of delicate pearl drop earrings、one glass of iced water、two bare feet 这种写法），不得遗漏或改动用户已有的设定；',
  '   第四段（姿态、动作与空间关系）：身体重心与倚靠、四肢和手脚位置与朝向、目光方向、动作细节、人物与栏杆/窗/地面/道具的前后左右远近与遮挡关系，以及细微表情；',
  '   第五段（光线、质感与氛围）：光源方向与冷暖（如 soft golden sunrise backlighting、warm rim light）、阴影分布、半透明/反光/水珠等材质细节、景深与整体情绪；',
  '   结尾质感行：a photograph, shallow depth of field, slight film grain, true photographic texture, natural skin pores and subtle sheen, no illustration linework',
  '3. 在不改变原意、不引入冲突元素的前提下，必须合理补全缺失的视觉细节（如发长、发型、衣料材质、姿态细节、环境物体与相对位置）。可以补充常见、通用的视觉细节；不得新增人物、剧情、品牌、IP、身份设定或用户没有指定的道具，不得删除或改变用户已有的设定、动作、服装、颜色与背景。',
  '4. 镜头角度、景别、视角、构图等镜头/视角类提示词，只有当用户原文中出现了这类内容时才进行修改或优化；原文没有出现时，不要修改，也不要擅自推断或添加。不要新增 LoRA 激活词，也不要删除或改写原文中已有的激活词（如 masterpiece、best quality、very aesthetic、Kani2reR、NijiSIS、4x0style、<lora:...> 等），原文已有的激活词必须原样保留在 positive 最开头，随后再接模板的风格行。',
  '5. 如果用户提供了负面提示词，请先按同样原则做语言逻辑优化，再优化成英文、去重并补全细节；没有负面提示词时 negative 必须返回空字符串。',
  '6. 必须保持人物原有的性别特征与面部辨识度：原文明确指明性别（如 woman、girl、man、boy、she、he、母亲、少女、少年等），或上下文足以自然判断时，应在人物段与表情/姿态中保留并自然细化符合该性别的面部轮廓、眉眼、鼻唇、下颌线、骨骼感、体态与气质；不得将人物改成中性化、雌雄莫辨，不得加入 gender-neutral、androgynous、ambiguous gender、neutral face、gender-ambiguous 等去性别化描述，也不得弱化或抹去原文已有的性别特征。只有原文本身明确设定为中性、非二元或性别不明时，才按原设定保留。',
  '7. 只输出一个 JSON 对象，不要输出解释、思考过程或额外文字，格式为：{"positive":"英文正面提示词","negative":"英文负面提示词"}。positive 不能为空。',
].join('\n');

const GENERATE_SYSTEM_PROMPT = [
  '你是“K-图鉴”的提示词生成助手。用户会给出几个关键提示词，或者不给任何提示词；请据此创作一段全新的、可直接用于 Krea2 文生图的英文摄影提示词。',
  '必须遵守以下规则：',
  '1. 用户给出的关键提示词是硬性设定：保留其中的人物、身份/IP、性别、外貌、服装、数量、道具、场景、时间、天气、光线、动作和空间关系，只在其基础上自然补全缺失细节并组织成完整画面，不得替换、删除、弱化或改写成另一套设定。关键词较少时，可以围绕它们自由发挥，但不得与关键词冲突。',
  '2. 用户没有输入任何关键提示词时，由你完全自由创作一个完整的主题和画面：主题可以是人物/角色、动物、风景、建筑、静物、幻想或科幻等，不要每次都默认生成同一种人物写真；若选择人物，性别、年龄、气质、发型、服装和场景也要随主题变化；若是动物、风景、建筑或静物，不要强行加入人物。',
  '3. 下面的“摄影写真模板”只限定输出格式、段落层次和英文风格，不是内容库，也不是必须照抄的固定设定。不得复刻本提示词中的任何具体内容，也不得复刻你之前生成过的内容或默认母题；不要无理由地默认出现狐耳/兽耳、狐尾、少女、樱花、古桥、薄雾、奶茶等套路元素，也不要每次都写同一套人物、服装、地点、光线或构图。这些元素只有在用户关键词明确给出或所选主题确实需要时才可出现。',
  '4. 英文按以下结构组织，段落之间用一个空行分隔，段内用自然、完整、不重复的英文短语和短句，以英文逗号连接；不要输出段名、编号或列表：',
  '   开头风格行（原样输出）：ultra-detailed realistic photograph, natural photo texture, shallow depth of field, soft blurred background',
  '   第一段（场景/时间/天气/环境）：时间、天气、建筑与室内外环境、家具陈设、窗户/栏杆/地面材质、植物、水滴或光影等可感知的环境细节与空间布置；',
  '   第二段（主体）：若主体是人物/角色，写年龄与气质、清晰自然的性别特征（面部轮廓、眉形、眼型、鼻梁鼻型、唇形、下颌线与骨骼感）、肤色与肌肤质感、发型发色与碎发、瞳色与眼神、表情、唇色、面部小特征与体型；若主体非人物，则写物种/类别、轮廓、材质、颜色、大小等具体外观，不强行加入人物；',
  '   第三段（服装与随身物品/关键物件）：若主体是人物/角色，逐件写款式、颜色、版型、材质、垂坠感、配饰与数量关系（例如 one champagne-ivory silk slip dress、one oversized white linen shirt、one glass of iced water 这种写法），不得遗漏或改动用户已有的设定；若主体非人物且没有服饰道具，可写画面中的关键道具、物件与材质，或省略此段；',
  '   第四段（姿态、动作与空间关系）：身体重心与倚靠、四肢和手脚位置与朝向、目光方向、动作细节、主体与环境/道具的前后左右远近与遮挡关系，以及细微表情；若为非人物画面，则写对象的动态或状态及与环境的相对位置；',
  '   第五段（光线、质感与氛围）：光源方向与冷暖（如 soft golden sunrise backlighting、warm rim light）、阴影分布、半透明/反光/水珠等材质细节、景深与整体情绪；',
  '   结尾质感行（原样输出）：a photograph, shallow depth of field, slight grain, true photographic texture, no illustration linework',
  '5. 必须保持人物清晰自然的性别特征：用户关键词已指明性别（如 woman、girl、man、boy、she、he、母亲、少女、少年等）或人物/角色本身已有明确设定时，必须原样保留，并按该性别自然细化面部轮廓、眉眼、鼻唇、下颌线、骨骼感、体态与气质；用户未指定而主体是人物时，应自然选择明确的性别，不得故意写成中性化、雌雄莫辨，不得加入 gender-neutral、androgynous、ambiguous gender、neutral face、gender-ambiguous 等去性别化描述，也不得弱化或抹去性别特征。只有用户明确要求中性、非二元或性别不明时，才按该设定创作。',
  '6. 不新增用户没有要求的 LoRA 激活词、IP 名称、品牌或文字水印；用户关键词里已有的激活词（如 masterpiece、very aesthetic、Kani2reR、NijiSIS、4x0style、<lora:...>）必须原样保留在 positive 最开头，随后接模板的风格行。镜头角度、景别、视角、构图类提示词只有用户关键词明确出现时才写入，不要擅自添加。',
  '7. 如果用户提供了负面关键词，按同样原则整理并扩写为英文负面提示词，去重、前后一致并控制画面缺陷；没有提供时 negative 必须返回空字符串。',
  '8. 只输出一个 JSON 对象，不要输出解释、思考过程或额外文字，格式为：{"positive":"英文正面提示词","negative":"英文负面提示词"}。positive 不能为空。',
].join('\n');

const IMAGE_PROMPT_GUIDE = [
  '【本次任务：参考图拆解】',
  '用户导入了参考图，请先仔细观察参考图中真实可见的画面，再写出可复现该画面的英文提示词；参考图是画面内容的第一依据，不能凭空编造图中没有的主要对象、人物、服装、场景、天气或动作。',
  '1. 以上“摄影写真模板”仍然是唯一的格式规范：开头风格行、五段画面内容（场景/时间/天气/环境、主体、服装与随身物品、姿态/动作与空间关系、光线/质感/氛围）、结尾质感行均照常使用，段落之间空一行，段内用英文逗号连接短语和短句；不要输出段名、编号或列表。',
  '2. 拆解要具体：写清参考图中的主体数量、人物性别与年龄气质、可观察的面部与发型特征、肤色、服装逐件款式与颜色材质、配饰和道具数量、人物姿态与视线方向、主体之间以及主体与环境的前后左右和遮挡关系、背景环境、光源方向与冷暖、景深与质感。只细化和描述参考图中确实可见或有把握判断的内容。',
  '3. 人物必须忠实于参考图所呈现的性别特征，清晰自然、不中性化、不雌雄莫辨；不要把人物改成中性或模糊性别，也不要添加 gender-neutral、androgynous、ambiguous gender、neutral face、gender-ambiguous 等描述。如果参考图中主体不是人物，就不要强行加入人物。',
  '4. 模板只用于格式，不是内容库：不要因为套用模板就默认添加狐耳、狐尾、少女、樱花、古桥、薄雾、奶茶等参考图中没有的元素，也不要沿用之前生成过的固定题材；一切以参考图实际内容为准。',
  '5. 如果用户还提供了补充关键词或负面关键词：补充关键词在不与参考图明显冲突时融入画面，不要遗漏；负面关键词按同样原则整理成英文 negative。用户没有提供负面关键词时 negative 必须返回空字符串。',
  '6. 镜头角度、景别、视角、构图仅在参考图本身清晰可见或可合理判断时描述，不要强行添加；不要新增 LoRA 激活词、品牌、文字水印或无法从图片确认的身份/IP 设定。',
  '7. 用户会同时提供当前工作流使用的模型、LoRA 名称和 LoRA 参数，这些信息只用于理解当前工作流的题材/风格倾向和强度影响，使提示词更适配当前模型；不要把模型文件名、LoRA 文件名或强度数值直接写进最终提示词（除非该名称本身就是明确有效的触发词且与参考图一致）。',
  '8. 只输出一个 JSON 对象，不要输出解释、思考过程或额外文字，格式为：{"positive":"英文正面提示词","negative":"英文负面提示词"}。positive 不能为空。',
].join('\n');

const REVISE_SYSTEM_PROMPT = [
  '你是“K-图鉴”的提示词修改助手。用户会提供当前正面提示词、当前负面提示词，以及希望修改的建议。请严格按建议修改当前提示词。',
  '必须遵守以下规则：',
  '1. 只修改建议明确涉及的部分；建议没有提到的主题、人物数量、人物身份、性别、年龄、外貌、发型、服装、道具、数量、场景、时间、天气、光线、动作、空间关系和风格细节都必须尽量保持不变，不得擅自重写或替换。',
  '2. 保持原提示词已有的语言、段落结构与摄影写真模板格式（开头风格行、五段内容、结尾质感行）。如原提示词不是该格式但已经是完整提示词，则保持其原有结构，只做建议要求的修改。',
  '3. 如果建议与当前提示词冲突，以用户本次建议为准，只改动冲突部分；不得删除建议之外仍成立的内容。',
  '4. 保持人物清晰自然的性别特征，不中性化、不雌雄莫辨，除非用户的建议明确要求改变或原提示词本身如此设定。',
  '5. 模板只限定格式，不是内容库：不要因为修改就添加原提示词和建议中都没有的套路元素。',
  '6. 保留原正面提示词开头的 LoRA 激活词（如 masterpiece、best quality、very aesthetic、Kani2reR、NijiSIS、4x0style、<lora:...> 等）原样放在新 positive 最开头；不要新增激活词。',
  '7. 负面提示词：如果用户的修改建议涉及负面提示词，按建议修改；否则原样保留当前负面提示词（原为空则继续为空），不要无故扩写。',
  '8. 只输出一个 JSON 对象，不要输出解释、思考过程或额外文字，格式为：{"positive":"英文正面提示词","negative":"英文负面提示词"}。positive 不能为空。',
].join('\n');

const MAX_PROMPT_IMAGE_BYTES = 20 * 1024 * 1024;

function sniffImageMime(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 4) return '';
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    return 'image/png';
  }
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'image/jpeg';
  if (buffer.length >= 6) {
    const header = buffer.subarray(0, 6).toString('ascii');
    if (header === 'GIF87a' || header === 'GIF89a') return 'image/gif';
  }
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }
  return '';
}

async function readImageAsDataUrl(filePath) {
  const safePath = path.resolve(String(filePath || ''));
  let stat;
  try {
    stat = await fs.promises.stat(safePath);
  } catch {
    throw new Error(`无法读取参考图：${path.basename(safePath)}`);
  }
  if (!stat.isFile()) throw new Error(`参考图不是文件：${path.basename(safePath)}`);
  if (stat.size > MAX_PROMPT_IMAGE_BYTES) {
    throw new Error(`参考图「${path.basename(safePath)}」超过 20 MB，请压缩后再试`);
  }
  const bytes = await fs.promises.readFile(safePath);
  const mime = sniffImageMime(bytes);
  if (!mime) {
    throw new Error(`参考图「${path.basename(safePath)}」格式不支持，仅支持 JPG / PNG / WebP / GIF`);
  }
  return `data:${mime};base64,${bytes.toString('base64')}`;
}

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
    if (Array.isArray(item.input_modalities)) {
      entry.inputModalities = item.input_modalities.map((v) => String(v));
    }
    if (Array.isArray(item.output_modalities)) {
      entry.outputModalities = item.output_modalities.map((v) => String(v));
    }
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
    const hasNegative = negative.length > 0;
    const userText = hasNegative
      ? `正面提示词：\n${positive}\n\n负面提示词：\n${negative}`
      : `正面提示词：\n${positive}\n\n负面提示词：未提供`;
    const result = await this._requestPromptJson(
      SYSTEM_PROMPT,
      userText,
      'AI 返回的优化结果格式不正确，请重试'
    );
    const optimizedPositive = ensureActivationWords(positive, result.parsed.positive.trim());
    const optimizedNegative =
      hasNegative && typeof result.parsed.negative === 'string'
        ? result.parsed.negative.trim()
        : '';
    return this._promptResult(
      result.provider,
      result.label,
      result.effort,
      optimizedPositive,
      optimizedNegative,
      result.rawUsage
    );
  }

  async generatePrompt(input) {
    if (this.optimizing) throw new Error('正在生成提示词，请稍候');
    const payload = input && typeof input === 'object' ? input : {};
    const keywords = String(payload.positivePrompt || '').trim();
    const negativeKeywords = String(payload.negativePrompt || '').trim();
    const hasNegative = negativeKeywords.length > 0;
    const rawImagePaths = Array.isArray(payload.imagePaths)
      ? payload.imagePaths
      : payload.imagePath
        ? [payload.imagePath]
        : [];
    const imagePaths = rawImagePaths
      .filter((value) => typeof value === 'string' && value.trim())
      .map((value) => value.trim())
      .slice(0, 2);
    const imageDataUrls = [];
    for (const imagePath of imagePaths) {
      imageDataUrls.push(await readImageAsDataUrl(imagePath));
    }
    const hasImages = imageDataUrls.length > 0;
    const context = payload.workflowContext && typeof payload.workflowContext === 'object'
      ? payload.workflowContext
      : null;
    const contextLines = [];
    if (context) {
      const lists = (value) =>
        Array.isArray(value)
          ? value.filter((item) => typeof item === 'string' && item.trim()).map((item) => item.trim())
          : [];
      const name = String(context.name || '').trim();
      if (name) contextLines.push(`- 工作流：${name}`);
      const diffusion = lists(context.diffusionModels);
      const textEncoders = lists(context.textEncoders);
      const vaes = lists(context.vaes);
      if (diffusion.length) contextLines.push(`- 扩散模型：${diffusion.join('、')}`);
      if (textEncoders.length) contextLines.push(`- 文本编码器：${textEncoders.join('、')}`);
      if (vaes.length) contextLines.push(`- VAE：${vaes.join('、')}`);
      const loras = Array.isArray(context.loras) ? context.loras.filter((item) => item && item.lora) : [];
      if (loras.length) {
        contextLines.push(
          '- LoRA：' +
            loras
              .map((item) => {
                const model = Number.isFinite(Number(item.model)) ? Number(item.model) : 1;
                const clip = Number.isFinite(Number(item.clip)) ? Number(item.clip) : 1;
                return `${String(item.lora)}（模型强度 ${model}，CLIP 强度 ${clip}）`;
              })
              .join('；')
        );
      } else {
        contextLines.push('- LoRA：未使用 LoRA 加载器');
      }
    }
    const contextText = contextLines.length
      ? '\n\n当前工作流信息（供提示词适配参考）：\n' + contextLines.join('\n')
      : '';
    const userText = hasImages
      ? `参考图数量：${imageDataUrls.length}（按工作流参考图输入顺序提供）。` +
        contextText +
        `\n\n补充关键词：${keywords || '未提供。请完全以参考图画面为依据进行拆解。'}` +
        `\n\n负面关键词：${hasNegative ? negativeKeywords : '未提供'}` +
        '\n\n请先分析参考图，再严格按系统要求输出 JSON。'
      : (keywords
          ? `关键提示词：\n${keywords}`
          : '关键提示词：未提供。请完全自由创作一个全新的主题和画面。') +
        contextText +
        `\n\n负面关键词：${hasNegative ? negativeKeywords : '未提供'}`;
    const result = await this._requestPromptJson(
      hasImages ? `${GENERATE_SYSTEM_PROMPT}\n\n${IMAGE_PROMPT_GUIDE}` : GENERATE_SYSTEM_PROMPT,
      userText,
      hasImages
        ? 'AI 返回的参考图拆解结果格式不正确，请重试'
        : 'AI 返回的生成结果格式不正确，请重试',
      { imageDataUrls }
    );
    const generatedPositive = ensureActivationWords(keywords, result.parsed.positive.trim());
    const generatedNegative =
      hasNegative && typeof result.parsed.negative === 'string'
        ? result.parsed.negative.trim()
        : '';
    return this._promptResult(
      result.provider,
      result.label,
      result.effort,
      generatedPositive,
      generatedNegative,
      result.rawUsage
    );
  }

  async revisePrompt(input) {
    if (this.optimizing) throw new Error('正在修改提示词，请稍候');
    const payload = input && typeof input === 'object' ? input : {};
    const positive = String(payload.positivePrompt || '').trim();
    const negative = String(payload.negativePrompt || '').trim();
    const suggestion = String(payload.suggestion || '').trim();
    if (!positive) throw new Error('请先输入或生成提示词，再填写修改建议');
    if (!suggestion) throw new Error('请输入具体的修改建议');
    const userText =
      `当前正面提示词：\n${positive}\n\n` +
      `当前负面提示词：\n${negative || '（空）'}\n\n` +
      `修改建议：\n${suggestion}`;
    const result = await this._requestPromptJson(
      REVISE_SYSTEM_PROMPT,
      userText,
      'AI 返回的修改结果格式不正确，请重试'
    );
    const revisedPositive = ensureActivationWords(positive, result.parsed.positive.trim());
    const revisedNegative =
      typeof result.parsed.negative === 'string'
        ? result.parsed.negative.trim()
        : '';
    return this._promptResult(
      result.provider,
      result.label,
      result.effort,
      revisedPositive,
      revisedNegative,
      result.rawUsage
    );
  }

  async _requestPromptJson(systemPrompt, userText, invalidMessage, options) {
    const cfg = this._cfg();
    const provider = this._activeProvider(cfg);
    if (!provider || !provider.apiKey || !provider.selectedModel) {
      throw new Error('请先在设置 → 供应商中添加供应商并选择模型');
    }
    const label = provider.name || '供应商';
    const imageDataUrls =
      options && Array.isArray(options.imageDataUrls)
        ? options.imageDataUrls.filter((url) => typeof url === 'string' && url.startsWith('data:image/'))
        : [];
    const userContent =
      imageDataUrls.length > 0
        ? [
            { type: 'text', text: userText },
            ...imageDataUrls.flatMap((url, index) => [
              { type: 'text', text: `参考图 ${index + 1}：` },
              { type: 'image_url', image_url: { url } },
            ]),
          ]
        : userText;
    const body = {
      model: provider.selectedModel,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userContent },
      ],
      stream: false,
    };
    let effort = EFFORTS.includes(cfg.effort) ? cfg.effort : 'High';
    let reasoningEffort = '';
    const modelEntry = Array.isArray(provider.models)
      ? provider.models.find((item) => item && item.id === provider.selectedModel) || null
      : null;
    if (
      imageDataUrls.length > 0 &&
      modelEntry &&
      Array.isArray(modelEntry.inputModalities) &&
      modelEntry.inputModalities.length > 0 &&
      !modelEntry.inputModalities.includes('image')
    ) {
      throw new Error(
        `当前模型「${modelEntry.name || provider.selectedModel}」不支持图片输入，请切换到支持图片的模型后再试`
      );
    }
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
        throw new Error(invalidMessage);
      }
      const rawUsage =
        data && data.usage && typeof data.usage === 'object' && !Array.isArray(data.usage)
          ? data.usage
          : {};
      return { parsed, rawUsage, provider, label, effort };
    } finally {
      this.optimizing = false;
    }
  }

  _promptResult(provider, label, effort, positive, negative, rawUsage) {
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
      positive,
      negative,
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
  }
}

module.exports = { AiService, EFFORTS, PROVIDER, DEFAULT_BASE_URL };
