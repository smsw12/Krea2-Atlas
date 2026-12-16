'use strict';

const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
const { spawn, execFile } = require('node:child_process');
const { nativeImage } = require('electron');
const { readCanvasDrafts, uiGraphToApi } = require('./comfy-draft.cjs');

const DEFAULT_BASE_URL = 'http://127.0.0.1:8188';
const KREA2_DEFAULT_PROMPT = 'masterpiece,very aesthetic,Kani2reR,NijiSIS,4x0style';
const SAMPLER_TYPES = new Set(['KSampler', 'KSamplerAdvanced']);
const MAX_PROMPT_CHARS = 8000;
const MAX_IMAGE_BYTES = 80 * 1024 * 1024;
const POLL_INTERVAL_MS = 500;
const DESKTOP_READY_TIMEOUT_MS = 150000;
const GENERATE_TIMEOUT_MS = 15 * 60 * 1000;
const COMFY_HOME = 'comfy';
const RESULT_PREFIX = 'gen_';

const KREA2_RATIOS = [
  {
    id: 'vertical',
    label: '16:9 横图',
    sizes: [
      { key: '1920x1080', width: 1920, height: 1080 },
      { key: '1280x720', width: 1280, height: 720 },
    ],
  },
  {
    id: 'horizontal',
    label: '9:16 竖图',
    sizes: [
      { key: '1080x1920', width: 1080, height: 1920 },
      { key: '720x1280', width: 720, height: 1280 },
    ],
  },
  {
    id: 'r43',
    label: '4:3 横图',
    sizes: [
      { key: '1440x1080', width: 1440, height: 1080 },
      { key: '960x720', width: 960, height: 720 },
    ],
  },
  {
    id: 'r34',
    label: '3:4 竖图',
    sizes: [
      { key: '1080x1440', width: 1080, height: 1440 },
      { key: '720x960', width: 720, height: 960 },
    ],
  },
  {
    id: 'square',
    label: '1:1 方图',
    sizes: [{ key: '1024x1024', width: 1024, height: 1024 }],
  },
];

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
  return baseURL.replace(/\/+$/, '') + route;
}

function readJsonSafe(file, fallback) {
  try {
    const data = JSON.parse(fs.readFileSync(file, 'utf8'));
    return data;
  } catch {
    return fallback;
  }
}

function writeJsonAtomic(file, data) {
  const text = JSON.stringify(data, null, 2);
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  try {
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
    if (
      String(node.class_type || '') === 'CLIPTextEncode' &&
      node.inputs &&
      typeof node.inputs.text === 'string'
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

function isKrea2Graph(graph) {
  if (!graph || typeof graph !== 'object' || Array.isArray(graph)) return false;
  let kreaUnet = false;
  let sampler = false;
  for (const node of Object.values(graph)) {
    if (!node || typeof node !== 'object') continue;
    const inputs = node.inputs || {};
    const type = String(node.class_type || '');
    if (type === 'UNETLoader' && /krea/i.test(String(inputs.unet_name || ''))) kreaUnet = true;
    if (SAMPLER_TYPES.has(type)) sampler = true;
  }
  return kreaUnet && sampler;
}

function looksLikeApiGraph(graph) {
  if (!graph || typeof graph !== 'object' || Array.isArray(graph)) return false;
  const values = Object.values(graph);
  return values.length > 0 && values.some((node) => node && typeof node.class_type === 'string');
}

function injectKrea2Inputs(graph, options) {
  const prompt = options.prompt;
  const negativePrompt = options.negativePrompt;
  const seed = options.seed;
  let positive = null;
  let negative = null;
  let seeded = false;
  for (const node of Object.values(graph)) {
    if (!node || typeof node !== 'object') continue;
    if (!SAMPLER_TYPES.has(String(node.class_type || ''))) continue;
    if (positive === null) {
      positive = upstreamTextNode(graph, node, 'positive');
      if (positive !== null) {
        positive.inputs.text =
          typeof prompt === 'string' && prompt.trim() !== ''
            ? `${KREA2_DEFAULT_PROMPT}, ${prompt}`
            : KREA2_DEFAULT_PROMPT;
      }
    }
    if (negative === null) {
      negative = upstreamTextNode(graph, node, 'negative');
      if (negative !== null) negative.inputs.text = negativePrompt;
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
  if (positive === null) throw new Error('Krea2 画布工作流里找不到正面提示词节点');
  if (negative === null) throw new Error('Krea2 画布工作流里找不到负面提示词节点');
  if (!seeded) throw new Error('Krea2 画布工作流里找不到随机种子');
}

function applyKrea2Resolution(graph, width, height) {
  const w = Number(width);
  const h = Number(height);
  if (!Number.isFinite(w) || !Number.isFinite(h) || w < 64 || h < 64) {
    throw new Error('分辨率无效');
  }
  let count = 0;
  for (const node of Object.values(graph)) {
    if (!node || typeof node !== 'object' || !node.inputs) continue;
    if (!/^Empty.*Latent/i.test(String(node.class_type || ''))) continue;
    if (
      !Object.prototype.hasOwnProperty.call(node.inputs, 'width') ||
      !Object.prototype.hasOwnProperty.call(node.inputs, 'height')
    ) {
      continue;
    }
    node.inputs.width = Math.round(w);
    node.inputs.height = Math.round(h);
    count += 1;
  }
  if (count === 0) throw new Error('Krea2 画布工作流里找不到“空Latent图像”节点，无法设置分辨率');
}

function workflowFromHistoryRecord(record) {
  const prompt = record && record.prompt;
  if (Array.isArray(prompt)) return prompt[2];
  if (prompt && typeof prompt === 'object') return prompt.prompt || prompt;
  return null;
}

function historyRecordSucceeded(record) {
  const status = record && record.status;
  if (status && status.status_str === 'error') return false;
  if (typeof (status && status.status_str) === 'string' && status.status_str !== '' &&
      status.status_str !== 'success') return false;
  if (status && status.status_str === 'success') return true;
  return !!(record && record.outputs && Object.keys(record.outputs).length > 0);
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
  return detail || 'ComfyUI 生成失败，请查看 ComfyUI 窗口中的报错';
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
  throw new Error('无法在方案库中分配文件名');
}

class ComfyService {
  constructor({ dataDir, galleryDir, library, resourcesDir }) {
    this.dataDir = dataDir;
    this.galleryDir = galleryDir;
    this.library = library;
    this.resourcesDir = resourcesDir;
    this.configPath = path.join(dataDir, 'comfy-config.json');
    this.runtimeDir = path.join(dataDir, '.runtime');
    this.resultDir = path.join(this.runtimeDir, 'generated');
    this.desktopDir = path.join(
      process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming'),
      'Comfy Desktop'
    );
    this.results = new Map();
    this.workflowGraphs = null;
    this.workflowBase = '';
    this.objectInfo = null;
    this.objectInfoBase = '';
    this.active = null;
    this._preparePromise = null;
  }

  async init() {
    await fs.promises.rm(this.resultDir, { recursive: true, force: true }).catch(() => {});
    await fs.promises.mkdir(this.resultDir, { recursive: true }).catch(() => {});
  }

  loadConfig() {
    const raw = readJsonSafe(this.configPath, {});
    const cfg = raw && typeof raw === 'object' ? raw : {};
    return {
      baseURL: normalizeBaseURL(cfg.baseURL),
      installDir: typeof cfg.installDir === 'string' ? cfg.installDir.trim() : '',
      label: typeof cfg.label === 'string' ? cfg.label.trim() : '',
    };
  }

  configure(input) {
    const payload = input && typeof input === 'object' ? input : {};
    const cfg = { baseURL: '', installDir: '', label: '' };
    if (typeof payload.baseURL === 'string' && payload.baseURL.trim() !== '') {
      const normalized = normalizeBaseURL(payload.baseURL);
      if (!normalized) throw new Error('ComfyUI 地址无效，示例：http://127.0.0.1:8188');
      cfg.baseURL = normalized;
    }
    if (typeof payload.installDir === 'string') cfg.installDir = payload.installDir.trim();
    if (typeof payload.label === 'string') cfg.label = payload.label.trim();
    writeJsonAtomic(this.configPath, cfg);
    this.workflowGraphs = null;
    this.workflowBase = '';
    this.objectInfo = null;
    this.objectInfoBase = '';
    return { config: cfg };
  }

  discover() {
    const cfg = this.loadConfig();
    if (cfg.baseURL) {
      return {
        id: 'custom',
        label: cfg.label || '手动配置的实例',
        baseURL: cfg.baseURL,
        installPath: cfg.installDir || '',
        launchArgs: [],
        source: 'custom',
      };
    }
    if (cfg.installDir) {
      return {
        id: 'custom',
        label: cfg.label || '手动配置的实例',
        baseURL: DEFAULT_BASE_URL,
        installPath: cfg.installDir,
        launchArgs: [],
        source: 'custom',
      };
    }
    const installations = readJsonSafe(path.join(this.desktopDir, 'installations.json'), []);
    const list = Array.isArray(installations)
      ? installations
      : Array.isArray(installations && installations.installations)
        ? installations.installations
        : [];
    const found = list.find(
      (item) =>
        item &&
        typeof item.installPath === 'string' &&
        item.installPath.trim() !== '' &&
        /krea/i.test(`${item.id || ''} ${item.name || ''}`)
    );
    if (!found) return null;
    return {
      id: String(found.id || 'krea2'),
      label: String(found.name || 'Krea2'),
      baseURL: DEFAULT_BASE_URL,
      installPath: found.installPath.trim(),
      launchArgs: Array.isArray(found.launchArgs) ? found.launchArgs.map(String) : [],
      source: 'desktop',
    };
  }

  publicInstance(instance) {
    if (!instance) return null;
    return {
      id: instance.id,
      label: instance.label,
      baseURL: instance.baseURL,
      installPath: instance.installPath ? instance.installPath : '',
      source: instance.source,
    };
  }

  async probe(baseURL, timeoutMs = 1500) {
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
      const msg = err && err.name === 'TimeoutError' ? '连接超时' : err && err.message ? err.message : String(err);
      return { healthy: false, error: msg };
    }
  }

  async status() {
    const instance = this.discover();
    if (!instance) {
      return {
        found: false,
        healthy: false,
        instance: null,
        error: '未检测到名字含 Krea 的 ComfyUI 实例，可以手动填写地址或安装目录',
      };
    }
    const health = await this.probe(instance.baseURL, 1500);
    return {
      found: true,
      healthy: health.healthy,
      version: health.version || '',
      instance: this.publicInstance(instance),
      error: health.healthy ? '' : health.error || '尚未连接',
    };
  }

  async prepare() {
    if (this._preparePromise) return this._preparePromise;
    this._preparePromise = (async () => {
      const instance = this.discover();
      if (!instance) {
        throw new Error('未检测到名字含 Krea 的 ComfyUI 实例，请手动填写 ComfyUI 地址或安装目录');
      }
      const health = await this.probe(instance.baseURL, 1500);
      if (health.healthy) {
        return { instance: this.publicInstance(instance), version: health.version || '' };
      }
      await this.launchInstance(instance);
      return { instance: this.publicInstance(instance) };
    })();
    try {
      return await this._preparePromise;
    } finally {
      this._preparePromise = null;
    }
  }

  async launchInstance(instance) {
    if (instance.source === 'custom') {
      await this.launchCustom(instance);
      return;
    }
    const pyRows = await this.queryPythonProcesses().catch(() => []);
    const pyComfy = pyRows.filter((row) => /ComfyUI[\\/]main\.py/i.test(row.commandLine || ''));
    const targetPy = pyComfy.filter(
      (row) =>
        instance.installPath &&
        String(row.commandLine || '').toLowerCase().includes(instance.installPath.toLowerCase())
    );
    if (targetPy.length > 0) {
      await this.waitForHealth(instance.baseURL, 60000, null);
      return;
    }
    const desktopRows = await this.queryDesktopProcesses().catch(() => []);
    if (desktopRows.length > 0) {
      const closeRes = await this.closeDesktop(desktopRows).catch(() => null);
      if (!closeRes) {
        throw new Error('关闭当前 ComfyUI 桌面端实例失败，请先在桌面端退出后再试');
      }
    } else if (pyComfy.length > 0) {
      throw new Error('检测到其他 ComfyUI 进程正在运行，请先关闭它或手动配置地址');
    }
    const exe = await this.findDesktopExe();
    this.writeDesktopAutoLaunch(instance.id);
    this.writeDesktopLastSession(instance.id);
    this.rememberDesktopExe(exe);
    const launched = this.launchDesktopApp(exe);
    await this.waitForHealth(instance.baseURL, DESKTOP_READY_TIMEOUT_MS, launched);
  }

  async launchCustom(instance) {
    const dir = instance.installPath;
    if (!dir) {
      throw new Error('无法连接手动配置的 ComfyUI 地址，且没有填写安装目录');
    }
    const candidates = [
      {
        python: path.join(dir, 'ComfyUI', '.venv', 'Scripts', 'python.exe'),
        main: path.join(dir, 'ComfyUI', 'main.py'),
        cwd: path.join(dir, 'ComfyUI'),
      },
      {
        python: path.join(dir, '.venv', 'Scripts', 'python.exe'),
        main: path.join(dir, 'main.py'),
        cwd: dir,
      },
      {
        python: path.join(dir, 'python_embeded', 'python.exe'),
        main: path.join(dir, 'ComfyUI', 'main.py'),
        cwd: path.join(dir, 'ComfyUI'),
      },
    ];
    const found = candidates.find(
      (c) => fs.existsSync(c.python) && fs.existsSync(c.main)
    );
    if (!found) {
      throw new Error('安装目录里找不到可启动的 ComfyUI（缺少 python 或 main.py）');
    }
    const env = { ...process.env };
    delete env.ELECTRON_RUN_AS_NODE;
    const child = spawn(found.python, ['-s', found.main], {
      cwd: found.cwd,
      env,
      detached: true,
      stdio: 'ignore',
      windowsHide: true,
    });
    let state = null;
    child.once('error', (error) => {
      state = { error };
    });
    child.once('exit', (code, signal) => {
      state = { code, signal };
    });
    child.unref && child.unref();
    const launched = {
      hasExited: () => state !== null,
      describeExit: () =>
        state && state.error
          ? `无法启动进程：${state.error.message || state.error}`
          : state
            ? `进程已退出（code=${state.code ?? '-'} signal=${state.signal ?? '-'}）`
            : '',
    };
    await this.waitForHealth(instance.baseURL, 120000, launched);
  }

  async waitForHealth(baseURL, timeoutMs, launched) {
    const deadline = Date.now() + timeoutMs;
    let lastError = '';
    while (Date.now() < deadline) {
      if (launched && launched.hasExited()) {
        throw new Error('启动 ComfyUI 失败：' + launched.describeExit());
      }
      const health = await this.probe(baseURL, 2000);
      if (health.healthy) return health;
      lastError = health.error || '未探测到服务';
      await sleep(1000);
    }
    throw new Error(`等待 ComfyUI 启动超时：${lastError}`);
  }

  execFileAsync(file, args, timeoutMs = 10000) {
    return new Promise((resolve, reject) => {
      execFile(file, args, { timeout: timeoutMs, windowsHide: true }, (err, stdout, stderr) => {
        if (err) reject(new Error(String(stderr || err.message || err).trim()));
        else resolve(String(stdout || '').trim());
      });
    });
  }

  async queryDesktopProcesses() {
    const script = path.join(this.resourcesDir, 'comfy', 'list-comfy-desktop.ps1');
    const text = await this.execFileAsync('powershell.exe', [
      '-NoProfile',
      '-NonInteractive',
      '-ExecutionPolicy',
      'Bypass',
      '-File',
      script,
    ]);
    const parsed = text ? JSON.parse(text) : [];
    const rows = Array.isArray(parsed) ? parsed : [parsed];
    return rows
      .filter((row) => row && Number.isFinite(Number(row.ProcessId)))
      .map((row) => ({
        pid: Number(row.ProcessId),
        executable: typeof row.ExecutablePath === 'string' ? row.ExecutablePath : '',
      }));
  }

  async queryPythonProcesses() {
    const script = path.join(this.resourcesDir, 'comfy', 'list-python.ps1');
    const text = await this.execFileAsync('powershell.exe', [
      '-NoProfile',
      '-NonInteractive',
      '-ExecutionPolicy',
      'Bypass',
      '-File',
      script,
    ]);
    const parsed = text ? JSON.parse(text) : [];
    const rows = Array.isArray(parsed) ? parsed : [parsed];
    return rows
      .filter((row) => row && Number.isFinite(Number(row.ProcessId)))
      .map((row) => ({
        pid: Number(row.ProcessId),
        commandLine: typeof row.CommandLine === 'string' ? row.CommandLine : '',
        executable: typeof row.ExecutablePath === 'string' ? row.ExecutablePath : '',
      }));
  }

  async closeDesktop(desktopRows) {
    const script = path.join(this.resourcesDir, 'comfy', 'close-comfy-windows.ps1');
    try {
      await this.execFileAsync('powershell.exe', [
        '-NoProfile',
        '-NonInteractive',
        '-ExecutionPolicy',
        'Bypass',
        '-File',
        script,
        '-ProcessIds',
        desktopRows.map((row) => row.pid).join(','),
      ]);
    } catch {
      /* 继续等待进程退出 */
    }
    const deadline = Date.now() + 30000;
    while (Date.now() < deadline) {
      const desktop = await this.queryDesktopProcesses().catch(() => []);
      if (desktop.length === 0) {
        // 等待对应的 python 后端退出
        for (let i = 0; i < 20; i += 1) {
          const py = await this.queryPythonProcesses().catch(() => []);
          const comfy = py.filter((row) => /ComfyUI[\\/]main\.py/i.test(row.commandLine || ''));
          if (comfy.length === 0) return true;
          await sleep(500);
        }
        return false;
      }
      await sleep(500);
    }
    return false;
  }

  async findDesktopExe() {
    const cacheFile = path.join(this.runtimeDir, 'comfy-desktop-exe.txt');
    let cached = '';
    try {
      cached = fs.readFileSync(cacheFile, 'utf8').trim();
    } catch {
      cached = '';
    }
    const rows = await this.queryDesktopProcesses().catch(() => []);
    const running = rows.find((row) => row.executable && fs.existsSync(row.executable));
    if (running) {
      this.rememberDesktopExe(running.executable);
      return running.executable;
    }
    const candidates = [
      cached,
      'D:\\ComfyUI\\Comfy Desktop\\Comfy Desktop.exe',
      process.env.LOCALAPPDATA
        ? path.join(process.env.LOCALAPPDATA, 'Programs', 'Comfy Desktop', 'Comfy Desktop.exe')
        : '',
      process.env.ProgramFiles
        ? path.join(process.env.ProgramFiles, 'Comfy Desktop', 'Comfy Desktop.exe')
        : '',
    ].filter((item) => typeof item === 'string' && item !== '');
    const found = candidates.find((item) => fs.existsSync(item));
    if (found) {
      this.rememberDesktopExe(found);
      return found;
    }
    throw new Error('找不到 ComfyUI 桌面端程序（Comfy Desktop.exe），请先手动打开一次桌面端');
  }

  rememberDesktopExe(executable) {
    try {
      fs.mkdirSync(this.runtimeDir, { recursive: true });
      fs.writeFileSync(path.join(this.runtimeDir, 'comfy-desktop-exe.txt'), executable);
    } catch {
      /* ignore */
    }
  }

  writeDesktopAutoLaunch(installationId) {
    const file = path.join(this.desktopDir, 'settings.json');
    const data = readJsonSafe(file, {});
    const obj = data && typeof data === 'object' && !Array.isArray(data) ? data : {};
    obj.autoLaunchOnStartup = installationId;
    writeJsonAtomic(file, obj);
  }

  writeDesktopLastSession(installationId) {
    const file = path.join(this.desktopDir, 'last-session.json');
    writeJsonAtomic(file, { kind: 'instance', installationId });
  }

  launchDesktopApp(executable) {
    const env = { ...process.env };
    delete env.ELECTRON_RUN_AS_NODE;
    const child = spawn(executable, [], {
      cwd: path.dirname(executable),
      env,
      detached: true,
      stdio: 'ignore',
      windowsHide: false,
    });
    let state = null;
    child.once('error', (error) => {
      state = { error };
    });
    child.once('exit', (code, signal) => {
      state = { code, signal };
    });
    child.unref && child.unref();
    return {
      hasExited: () => state !== null,
      describeExit: () =>
        state && state.error
          ? `无法启动进程：${state.error.message || state.error}`
          : `进程已退出（code=${state.code ?? '-'} signal=${state.signal ?? '-'}）`,
    };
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

  async listWorkflows(params) {
    const payload = params && typeof params === 'object' ? params : {};
    const instance = this.discover();
    if (!instance) {
      throw new Error('未检测到名字含 Krea 的 ComfyUI 实例，请先手动配置 ComfyUI 地址或安装目录');
    }
    const health = await this.probe(instance.baseURL, 1500);
    if (!health.healthy) {
      throw new Error('ComfyUI 尚未连接，请先点击“启动 / 连接”');
    }
    const graphMap = new Map();
    const list = [];
    const add = (id, name, source, graph) => {
      if (!graph || !isKrea2Graph(graph)) return;
      if (graphMap.has(id)) return;
      graphMap.set(id, { id, name, source, graph });
      list.push({ id, name, source });
    };
    const baseURL = instance.baseURL;
    const objectInfo = await this.getObjectInfo(baseURL);
    // 1) 当前桌面端画布草稿
    if (instance.source === 'desktop') {
      try {
        const drafts = readCanvasDrafts(instance.id, this.desktopDir).slice(0, 8);
        let canvasIndex = 0;
        for (const draft of drafts) {
          let graph = null;
          try {
            graph = uiGraphToApi(draft.graph, objectInfo);
          } catch {
            graph = null;
          }
          if (!graph || !isKrea2Graph(graph)) continue;
          canvasIndex += 1;
          const name = draft.name ? `画布：${draft.name}` : `当前桌面端画布 ${canvasIndex}`;
          add(`draft:${draft.id}`, name, 'draft', graph);
        }
      } catch {
        /* 读取本地草稿失败不影响其他来源 */
      }
    }
    // 2) ComfyUI 保存的 user workflow
    if (payload.includeSaved !== false) {
      try {
        const res = await fetch(joinUrl(baseURL, '/userdata?dir=workflows'), {
          signal: AbortSignal.timeout(8000),
        });
        if (res.ok) {
          const names = await res.json();
          if (Array.isArray(names)) {
            let fetched = 0;
            for (const rawName of names.slice(0, 60)) {
              const name = String(rawName || '');
              if (!name) continue;
              fetched += 1;
              if (fetched > 40) break;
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
                  graph = uiGraphToApi(wfData, objectInfo);
                }
                if (!graph || !isKrea2Graph(graph)) continue;
                const cleanName = name.replace(/\.json$/i, '');
                add(`user:${name}`, cleanName, 'user', graph);
              } catch {
                /* 单个工作流读取失败时跳过 */
              }
            }
          }
        }
      } catch {
        /* 旧版本不支持 /userdata 时跳过 */
      }
    }
    // 3) 最近一次成功的 Krea2 历史
    try {
      const res = await fetch(joinUrl(baseURL, '/history?max_items=6'), {
        signal: AbortSignal.timeout(8000),
      });
      if (res.ok) {
        const data = await res.json();
        const records = Object.values(data || {});
        for (let i = records.length - 1; i >= 0; i -= 1) {
          const record = records[i];
          if (!historyRecordSucceeded(record)) continue;
          const graph = workflowFromHistoryRecord(record);
          if (!graph || !isKrea2Graph(graph)) continue;
          add('history', '最近一次生成（历史工作流）', 'history', JSON.parse(JSON.stringify(graph)));
          break;
        }
      }
    } catch {
      /* ignore */
    }
    // 4) 内置工作流兜底
    try {
      const bundled = readJsonSafe(
        path.join(this.resourcesDir, 'comfy', 'krea2-workflow.json'),
        null
      );
      const graph = bundled && bundled.prompt ? bundled.prompt : bundled;
      if (graph) add('bundled', '内置 Krea2 工作流（默认）', 'bundled', JSON.parse(JSON.stringify(graph)));
    } catch {
      /* ignore */
    }
    this.workflowGraphs = graphMap;
    this.workflowBase = baseURL;
    if (this.workflowGraphs.size === 0) {
      throw new Error('没有检测到可用的 Krea2 工作流（需要包含 Krea 的 UNETLoader 和 KSampler）');
    }
    const defaultId =
      (list.find((item) => item.source === 'draft') || list[0]).id || '';
    return {
      instance: this.publicInstance(instance),
      workflows: list,
      defaultId,
      ratios: KREA2_RATIOS,
      defaultRatio: 'vertical',
      defaultSize: '1280x720',
    };
  }

  async resolveWorkflowGraph(workflowId, baseURL, instance) {
    if (!this.workflowGraphs || this.workflowBase !== baseURL) {
      await this.listWorkflows({ includeSaved: true });
    }
    let entry = this.workflowGraphs ? this.workflowGraphs.get(String(workflowId)) : null;
    if (!entry) {
      await this.listWorkflows({ includeSaved: true });
      entry = this.workflowGraphs ? this.workflowGraphs.get(String(workflowId)) : null;
    }
    if (!entry) throw new Error('选择的工作流已不存在，请刷新工作流列表后重试');
    return entry;
  }

  async generate(payload) {
    if (this.active) throw new Error('已有图片正在生成，请先等待完成或点击取消');
    const input = payload && typeof payload === 'object' ? payload : {};
    const instance = this.discover();
    if (!instance) {
      throw new Error('未检测到名字含 Krea 的 ComfyUI 实例，请先手动配置');
    }
    const health = await this.probe(instance.baseURL, 1500);
    if (!health.healthy) throw new Error('ComfyUI 尚未连接，请先启动或连接实例');
    const prompt = String(input.prompt || '').slice(0, MAX_PROMPT_CHARS);
    const negativePrompt = String(input.negativePrompt || '').slice(0, MAX_PROMPT_CHARS);
    const workflowId = String(input.workflowId || '');
    if (!workflowId) throw new Error('请先选择工作流');
    const ratioId = String(input.ratioId || 'vertical');
    const ratio = KREA2_RATIOS.find((item) => item.id === ratioId);
    if (!ratio) throw new Error('分辨率比例无效');
    const sizeKey = input.sizeKey ? String(input.sizeKey) : '';
    const size =
      ratio.sizes.find((item) => item.key === sizeKey) ||
      ratio.sizes[ratio.sizes.length - 1];
    const entry = await this.resolveWorkflowGraph(workflowId, instance.baseURL, instance);
    const graph = JSON.parse(JSON.stringify(entry.graph));
    const seed = crypto.randomBytes(4).readUInt32BE(0);
    injectKrea2Inputs(graph, { prompt, negativePrompt, seed });
    applyKrea2Resolution(graph, size.width, size.height);
    const controller = new AbortController();
    const job = { controller, promptId: '', baseURL: instance.baseURL, cancelled: false };
    this.active = job;
    const startedAt = Date.now();
    try {
      const submit = await fetch(joinUrl(instance.baseURL, '/prompt'), {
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
        const histRes = await fetch(joinUrl(instance.baseURL, '/history/' + encodeURIComponent(promptId)), {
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
      const viewRes = await fetch(joinUrl(instance.baseURL, '/view?' + query.toString()), {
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
        elapsedMs: Date.now() - startedAt,
        createdAt: Date.now(),
        bytes: bytes.length,
      };
      this.results.set(id, meta);
      try {
        writeJsonAtomic(path.join(this.resultDir, id + '.json'), meta);
      } catch {
        /* sidecar 写失败不影响当前会话 */
      }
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

  async saveToGallery(id) {
    const { meta, filePath } = await this.findResult(id);
    const bytes = await fs.promises.readFile(filePath);
    const saved = await saveGalleryImage(bytes, this.galleryDir);
    return { ...saved, result: meta };
  }

  async adopt(id) {
    const { meta, filePath } = await this.findResult(id);
    const files = await this.library.importMedia(
      [{ path: filePath, name: meta.filename || meta.file }],
      'image'
    );
    if (!files.length) throw new Error('无法把生成图保存到数据目录');
    const image = files[0];
    let cover = null;
    try {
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
    return { image, cover, meta };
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
}

module.exports = { ComfyService, KREA2_RATIOS, sniffImageExtension, saveGalleryImage };
