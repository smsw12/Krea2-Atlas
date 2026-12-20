'use strict';

const {
  app,
  BrowserWindow,
  Menu,
  dialog,
  ipcMain,
  shell,
  protocol,
  net,
  nativeImage,
  Tray,
} = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const crypto = require('node:crypto');
const os = require('node:os');
const { execFile } = require('node:child_process');
const { pathToFileURL } = require('node:url');
const { Library, isSafeMediaName } = require('./library.cjs');
const { renumberGallery } = require('./gallery-renumber.cjs');
const { renumberReferences } = require('./reference-renumber.cjs');
const { ComfyService } = require('./comfy.cjs');
const { AiService } = require('./ai.cjs');
const {
  DEFAULT_RATIO_ID,
  DEFAULT_SIZE_KEY,
  resolveResolution,
} = require('./resolution-presets.cjs');

const EDITION = (() => {
  try {
    const data = JSON.parse(fs.readFileSync(path.join(__dirname, 'edition.json'), 'utf8'));
    return data && data.edition === 'builtin' ? 'builtin' : 'full';
  } catch {
    return 'full';
  }
})();
const APP_NAME = EDITION === 'builtin' ? 'K-图鉴内置版' : 'K-图鉴';
const EXE_DIR = path.dirname(process.execPath);
function resolveDataRoot() {
  if (process.env.KREA2_DATA_ROOT) return path.resolve(process.env.KREA2_DATA_ROOT);
  return EXE_DIR;
}
const DATA_ROOT = resolveDataRoot();
const MEDIA_SCHEME = 'krea-media';
const GALLERY_DIR_NAME = '图库';
const REFERENCE_DIR_NAME = 'ReferenceImages';
const IMAGE_EXTS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif', '.bmp', '.avif']);
const MAX_MEDIA_BYTES = 80 * 1024 * 1024;
const MAX_GALLERY_READ = 24;
const THUMB_EDGE = 360;
const THUMB_QUALITY = 82;
const CACHE_CONTROL = 'public, max-age=31536000, immutable';

/* Electron 运行时缓存跟随数据目录，便携运行，不写入 C 盘用户目录 */
app.setPath(
  'userData',
  process.env.KREA2_DATA_DIR
    ? path.join(path.resolve(process.env.KREA2_DATA_DIR), '.runtime')
    : path.join(DATA_ROOT, 'data', '.runtime')
);
/* 修复 Windows 最大化后 Chromium 遮挡检测导致的界面局部卡死 */
app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion');
app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');
app.commandLine.appendSwitch('disable-renderer-backgrounding');

protocol.registerSchemesAsPrivileged([
  {
    scheme: MEDIA_SCHEME,
    privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true },
  },
]);

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.setName(APP_NAME);
  app.setAppUserModelId('com.krea2.atlas');

  let mainWindow = null;
  let library = null;
  let dataDir = '';
  let mediaDir = '';
  let galleryDir = '';
  let referenceDir = '';
  let referenceWatcher = null;
  let referenceScanTimer = null;
  let referenceSyncChain = Promise.resolve();
  let comfy = null;
  let ai = null;
  let rendererDirty = false;
  let isQuitting = false;
  let tray = null;
  let initWarning = null;
  let appSettings = {
    autoStart: false,
    closeToTray: true,
    autoLaunchComfy: false,
    defaultRatio: DEFAULT_RATIO_ID,
    defaultSize: DEFAULT_SIZE_KEY,
  };
  let cleanupTimer = null;
  const thumbJobs = new Map();
  const thumbQueue = [];
  let thumbActive = 0;

  function resolveDataDir() {
    if (process.env.KREA2_DATA_DIR) return path.resolve(process.env.KREA2_DATA_DIR);
    return path.join(DATA_ROOT, 'data');
  }

  function resolveGalleryDir() {
    if (process.env.KREA2_GALLERY_DIR) return path.resolve(process.env.KREA2_GALLERY_DIR);
    return path.join(DATA_ROOT, GALLERY_DIR_NAME);
  }

  function resolveReferenceDir() {
    if (process.env.KREA2_REFERENCE_DIR) return path.resolve(process.env.KREA2_REFERENCE_DIR);
    return path.join(DATA_ROOT, REFERENCE_DIR_NAME);
  }

  function resolveModelRoot() {
    if (process.env.KREA2_MODEL_ROOT) return path.resolve(process.env.KREA2_MODEL_ROOT);
    if (EDITION === 'builtin') {
      const ownWorkflows = path.join(EXE_DIR, 'workflows');
      let ownHasWorkflows = false;
      try {
        ownHasWorkflows =
          fs.existsSync(ownWorkflows) &&
          fs.readdirSync(ownWorkflows, { withFileTypes: true }).some((entry) => entry.isDirectory());
      } catch {
        ownHasWorkflows = false;
      }
      if (!ownHasWorkflows) {
        const siblingFull = path.resolve(EXE_DIR, '..', 'K-图鉴');
        if (fs.existsSync(path.join(siblingFull, 'workflows'))) return siblingFull;
      }
    }
    return DATA_ROOT;
  }

  function readJsonFile(filePath, fallback) {
    try {
      return JSON.parse(fs.readFileSync(filePath, 'utf8'));
    } catch {
      return fallback;
    }
  }

  function readCpuTimes() {
    const cpus = os.cpus();
    let idle = 0;
    let total = 0;
    for (const cpu of cpus) {
      const times = (cpu && cpu.times) || {};
      idle += Number(times.idle) || 0;
      total +=
        (Number(times.user) || 0) +
        (Number(times.nice) || 0) +
        (Number(times.sys) || 0) +
        (Number(times.irq) || 0) +
        (Number(times.idle) || 0);
    }
    return { idle, total };
  }

  let lastCpuTimes = readCpuTimes();
  let cachedSystemUsage = null;
  let cachedSystemUsageAt = 0;
  let systemUsagePending = null;

  function readGpuUsage() {
    return new Promise((resolve) => {
      execFile(
        'nvidia-smi',
        ['--query-gpu=memory.used,memory.total', '--format=csv,noheader,nounits'],
        { timeout: 1500, windowsHide: true },
        (err, stdout) => {
          if (err) return resolve(null);
          const line = String(stdout || '')
            .split(/\r?\n/)
            .map((item) => item.trim())
            .find(Boolean);
          if (!line) return resolve(null);
          const parts = line.split(',').map((item) => Number(item.trim()));
          const usedMiB = parts[0];
          const totalMiB = parts[1];
          if (!Number.isFinite(usedMiB) || !Number.isFinite(totalMiB) || totalMiB <= 0) {
            return resolve(null);
          }
          resolve({
            usedBytes: usedMiB * 1024 * 1024,
            totalBytes: totalMiB * 1024 * 1024,
            percent: Math.round((usedMiB / totalMiB) * 100),
          });
        }
      );
    });
  }

  async function readSystemUsage() {
    const now = Date.now();
    if (cachedSystemUsage && now - cachedSystemUsageAt < 1000) return cachedSystemUsage;
    if (systemUsagePending) return systemUsagePending;
    systemUsagePending = (async () => {
      const currentCpu = readCpuTimes();
      const totalDelta = currentCpu.total - lastCpuTimes.total;
      const idleDelta = currentCpu.idle - lastCpuTimes.idle;
      lastCpuTimes = currentCpu;
      const cpuPercent =
        totalDelta > 0 ? Math.max(0, Math.min(100, Math.round((1 - idleDelta / totalDelta) * 100))) : 0;
      const totalMem = os.totalmem();
      const freeMem = os.freemem();
      const usedMem = Math.max(0, totalMem - freeMem);
      const gpu = await readGpuUsage();
      cachedSystemUsage = {
        cpuPercent,
        memoryUsedBytes: usedMem,
        memoryTotalBytes: totalMem,
        memoryPercent: totalMem > 0 ? Math.round((usedMem / totalMem) * 100) : 0,
        gpuUsedBytes: gpu ? gpu.usedBytes : null,
        gpuTotalBytes: gpu ? gpu.totalBytes : null,
        gpuPercent: gpu ? gpu.percent : null,
      };
      cachedSystemUsageAt = Date.now();
      return cachedSystemUsage;
    })();
    try {
      return await systemUsagePending;
    } finally {
      systemUsagePending = null;
    }
  }

  function writeJsonFile(filePath, value) {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    const tmp = filePath + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(value, null, 2), 'utf8');
    fs.renameSync(tmp, filePath);
  }

  function settingsFilePath() {
    return path.join(dataDir, 'settings.json');
  }

  function loadSettings() {
    const raw = readJsonFile(settingsFilePath(), {});
    const resolution = resolveResolution(
      raw && raw.defaultRatio ? String(raw.defaultRatio) : DEFAULT_RATIO_ID,
      raw && raw.defaultSize ? String(raw.defaultSize) : DEFAULT_SIZE_KEY
    );
    appSettings = {
      autoStart: raw && raw.autoStart === true,
      closeToTray: !(raw && raw.closeToTray === false),
      autoLaunchComfy: !!(raw && raw.autoLaunchComfy === true),
      defaultRatio: resolution.ratio.id,
      defaultSize: resolution.size.key,
    };
  }

  function setAutoStart(enabled) {
    app.setLoginItemSettings({
      openAtLogin: !!enabled,
      path: process.execPath,
      args: [],
    });
  }

  function localDateKey(date = new Date()) {
    return (
      date.getFullYear() +
      '-' +
      String(date.getMonth() + 1).padStart(2, '0') +
      '-' +
      String(date.getDate()).padStart(2, '0')
    );
  }

  function cleanupStatePath() {
    return path.join(dataDir, '.runtime', 'generation-cleanup.json');
  }

  async function runScheduledGenerationCleanup() {
    if (!comfy) return false;
    const today = localDateKey();
    const state = readJsonFile(cleanupStatePath(), {});
    if (state && state.date === today) return false;
    const result = await comfy.clearResults();
    writeJsonFile(cleanupStatePath(), { date: today, cleanedAt: Date.now() });
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('comfy:results-cleared', {
        date: today,
        count: result && result.cleared ? result.cleared : 0,
      });
    }
    return true;
  }

  function syncTray() {
    if (appSettings.closeToTray) {
      createTray();
    } else if (tray) {
      tray.destroy();
      tray = null;
    }
  }

  function mimeForFile(name) {
    const ext = path.extname(name).toLowerCase();
    return (
      {
        '.png': 'image/png',
        '.jpg': 'image/jpeg',
        '.jpeg': 'image/jpeg',
        '.webp': 'image/webp',
        '.gif': 'image/gif',
        '.bmp': 'image/bmp',
        '.avif': 'image/avif',
      }[ext] || 'application/octet-stream'
    );
  }

  function isSafeGalleryName(name) {
    if (typeof name !== 'string' || name === '' || name.length > 255) return false;
    if (name === '.' || name === '..') return false;
    if (name.includes('/') || name.includes('\\') || name.includes('\0')) return false;
    if (path.basename(name) !== name) return false;
    return IMAGE_EXTS.has(path.extname(name).toLowerCase());
  }

  function isSafeResultName(name) {
    if (typeof name !== 'string' || name.length > 120) return false;
    return /^gen_[a-z0-9]+_[a-f0-9]+\.(png|jpe?g|webp|gif|bmp|avif)$/i.test(name);
  }

  async function listGalleryImages() {
    await fs.promises.mkdir(galleryDir, { recursive: true });
    const entries = await fs.promises.readdir(galleryDir, { withFileTypes: true });
    const files = [];
    for (const entry of entries) {
      if (!entry.isFile() || !isSafeGalleryName(entry.name)) continue;
      try {
        const stat = await fs.promises.stat(path.join(galleryDir, entry.name));
        files.push({ name: entry.name, size: stat.size, mtimeMs: stat.mtimeMs });
      } catch {
        /* 扫描时文件被移走，忽略 */
      }
    }
    // 按文件名中的数字顺序排列（精品1、精品2 … 精品10），与删除后的重命名顺序一致
    files.sort((a, b) => a.name.localeCompare(b.name, 'zh-CN', { numeric: true }));
    return files;
  }

  async function syncReferenceFolder() {
    const dir = referenceDir;
    if (!dir) return null;
    const task = async () => {
      try {
        await fs.promises.mkdir(dir, { recursive: true });
        const result = await renumberReferences(dir);
        if (result.renamed.length && mainWindow && !mainWindow.isDestroyed()) {
          try {
            mainWindow.webContents.send('reference:changed');
          } catch {
            /* 窗口可能正在关闭 */
          }
        }
        return result;
      } catch (err) {
        console.error('参考图文件夹同步失败：', err && err.message ? err.message : err);
        if (!isQuitting && referenceDir) {
          if (referenceScanTimer) clearTimeout(referenceScanTimer);
          referenceScanTimer = setTimeout(() => {
            referenceScanTimer = null;
            void syncReferenceFolder();
          }, 1000);
        }
        return null;
      }
    };
    const next = referenceSyncChain.then(task, task);
    referenceSyncChain = next.then(() => undefined, () => undefined);
    return next;
  }

  function scheduleReferenceSync() {
    if (referenceScanTimer) clearTimeout(referenceScanTimer);
    referenceScanTimer = setTimeout(() => {
      referenceScanTimer = null;
      void syncReferenceFolder();
    }, 200);
  }

  function startReferenceWatcher() {
    if (referenceWatcher || !referenceDir) return;
    try {
      referenceWatcher = fs.watch(referenceDir, { persistent: false }, () => {
        scheduleReferenceSync();
      });
      referenceWatcher.on('error', () => {
        try {
          if (referenceWatcher) referenceWatcher.close();
        } catch {
          /* ignore */
        }
        referenceWatcher = null;
        if (!isQuitting && referenceDir) {
          setTimeout(() => startReferenceWatcher(), 1000);
        }
      });
    } catch (err) {
      console.error('启动参考图文件夹监听失败：', err && err.message ? err.message : err);
    }
  }

  async function listReferenceImages() {
    if (!referenceDir) throw new Error('参考图文件夹尚未初始化');
    await fs.promises.mkdir(referenceDir, { recursive: true });
    // 扫描前先把新放进来的图片自动命名为 参考N；并发调用通过 referenceSyncChain 串行化。
    await syncReferenceFolder();
    const entries = await fs.promises.readdir(referenceDir, { withFileTypes: true });
    const files = [];
    for (const entry of entries) {
      if (!entry.isFile() || !isSafeGalleryName(entry.name)) continue;
      const filePath = path.join(referenceDir, entry.name);
      try {
        const stat = await fs.promises.stat(filePath);
        if (!stat.isFile()) continue;
        files.push({ name: entry.name, path: filePath, size: stat.size, mtimeMs: stat.mtimeMs });
      } catch {
        /* 扫描时文件被移走，忽略 */
      }
    }
    files.sort((a, b) => a.name.localeCompare(b.name, 'zh-CN', { numeric: true }));
    return files;
  }

  function drainThumbQueue() {
    while (thumbActive < 2 && thumbQueue.length) {
      const job = thumbQueue.shift();
      thumbActive += 1;
      Promise.resolve()
        .then(job.fn)
        .then(job.resolve, job.reject)
        .finally(() => {
          thumbActive -= 1;
          drainThumbQueue();
        });
    }
  }

  function withThumbSlot(fn) {
    return new Promise((resolve, reject) => {
      thumbQueue.push({ fn, resolve, reject });
      drainThumbQueue();
    });
  }

  /** 为画廊/展示图生成 360px 缩略图并缓存到 data/.cache/thumbs（按路径+大小+修改时间区分） */
  async function getThumbnailPath(filePath) {
    const stat = await fs.promises.stat(filePath);
    const key = crypto
      .createHash('sha1')
      .update(`${filePath}|${stat.size}|${stat.mtimeMs}|${THUMB_EDGE}|${THUMB_QUALITY}`)
      .digest('hex');
    const cacheDir = path.join(dataDir, '.cache', 'thumbs');
    const cachePath = path.join(cacheDir, key + '.jpg');
    if (fs.existsSync(cachePath)) return cachePath;
    if (thumbJobs.has(key)) return thumbJobs.get(key);
    const job = withThumbSlot(async () => {
      if (fs.existsSync(cachePath)) return cachePath;
      await fs.promises.mkdir(cacheDir, { recursive: true });
      let img = null;
      try {
        const full = nativeImage.createFromPath(filePath);
        if (full && !full.isEmpty()) {
          const size = full.getSize();
          const scale = Math.min(1, THUMB_EDGE / Math.max(size.width, size.height, 1));
          img =
            scale < 1
              ? full.resize({
                  width: Math.max(1, Math.round(size.width * scale)),
                  height: Math.max(1, Math.round(size.height * scale)),
                  quality: 'good',
                })
              : full;
        }
      } catch {
        img = null;
      }
      if (!img || img.isEmpty()) {
        try {
          img = await nativeImage.createThumbnailFromPath(filePath, {
            width: THUMB_EDGE,
            height: THUMB_EDGE,
          });
        } catch {
          img = null;
        }
      }
      if (!img || img.isEmpty()) return null;
      const jpeg = img.toJPEG(THUMB_QUALITY);
      if (!jpeg || !jpeg.length) return null;
      const tmp = `${cachePath}.${process.pid}.${Date.now()}.tmp`;
      await fs.promises.writeFile(tmp, jpeg);
      await fs.promises.rename(tmp, cachePath);
      return cachePath;
    });
    thumbJobs.set(key, job);
    try {
      return await job;
    } finally {
      thumbJobs.delete(key);
    }
  }

  /** 优先用 net.fetch(file://) 流式返回，避免把整张图片读进主进程内存 */
  async function serveFile(filePath, contentType) {
    try {
      const res = await net.fetch(pathToFileURL(filePath).toString());
      if (res && res.ok && res.body) {
        return new Response(res.body, {
          status: 200,
          headers: {
            'Content-Type': contentType,
            'Cache-Control': CACHE_CONTROL,
          },
        });
      }
    } catch {
      /* 回退到 readFile */
    }
    const data = await fs.promises.readFile(filePath);
    return new Response(data, {
      status: 200,
      headers: {
        'Content-Type': contentType,
        'Cache-Control': CACHE_CONTROL,
      },
    });
  }

  function registerMediaProtocol() {
    protocol.handle(MEDIA_SCHEME, async (request) => {
      try {
        const url = new URL(request.url);
        const name = decodeURIComponent(url.pathname.replace(/^\/+/, ''));
        const isGallery = url.hostname === 'gallery';
        const isReference = url.hostname === 'reference';
        const isResult = url.hostname === 'result';
        const baseDir = isReference
          ? referenceDir
          : isGallery
            ? galleryDir
            : isResult
              ? (comfy ? comfy.resultDir : '')
              : mediaDir;
        const valid = isResult
          ? isSafeResultName(name)
          : isGallery || isReference
            ? isSafeGalleryName(name)
            : isSafeMediaName(name);
        if (!baseDir || !valid) {
          return new Response('Not found', { status: 404 });
        }
        const filePath = path.join(baseDir, name);
        if (!filePath.startsWith(baseDir + path.sep) || !fs.existsSync(filePath)) {
          return new Response('Not found', { status: 404 });
        }
        if (url.searchParams.get('thumb') === '1') {
          const thumbPath = await getThumbnailPath(filePath).catch(() => null);
          if (thumbPath) return await serveFile(thumbPath, 'image/jpeg');
        }
        return await serveFile(filePath, mimeForFile(name));
      } catch {
        return new Response('Not found', { status: 404 });
      }
    });
  }

  function showMainWindow() {
    if (!mainWindow || mainWindow.isDestroyed()) {
      createWindow();
      return;
    }
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
  }

  function quitApp() {
    if (!isQuitting && rendererDirty && mainWindow && !mainWindow.isDestroyed()) {
      const choice = dialog.showMessageBoxSync(mainWindow, {
        type: 'question',
        title: APP_NAME,
        message: '当前案例还有未保存的修改',
        detail: '退出后会丢失这些修改。',
        buttons: ['取消', '仍然退出'],
        defaultId: 0,
        cancelId: 0,
        noLink: true,
      });
      if (choice !== 1) return;
    }
    isQuitting = true;
    app.quit();
  }

  function createTray() {
    if (tray) return;
    const iconPath = path.join(__dirname, 'assets', 'icon.png');
    let icon = nativeImage.createFromPath(iconPath);
    if (!icon.isEmpty()) icon = icon.resize({ width: 32, height: 32 });
    tray = new Tray(icon);
    tray.setToolTip(APP_NAME);
    tray.setContextMenu(
      Menu.buildFromTemplate([
        { label: '打开 ' + APP_NAME, click: () => showMainWindow() },
        { type: 'separator' },
        { label: '退出', click: () => quitApp() },
      ])
    );
    tray.on('click', () => showMainWindow());
    tray.on('double-click', () => showMainWindow());
  }

  function onWindowClose(event) {
    if (isQuitting) return;
    event.preventDefault();
    if (!appSettings.closeToTray) {
      quitApp();
      return;
    }
    if (mainWindow) mainWindow.hide();
  }

  function createWindow() {
    if (mainWindow && !mainWindow.isDestroyed()) return;
    const iconPath = path.join(__dirname, 'assets', 'icon.png');
    mainWindow = new BrowserWindow({
      width: 1360,
      height: 880,
      minWidth: 1020,
      minHeight: 700,
      show: false,
      title: APP_NAME,
      backgroundColor: '#eef0f3',
      autoHideMenuBar: true,
      icon: fs.existsSync(iconPath) ? iconPath : undefined,
      webPreferences: {
        preload: path.join(__dirname, 'preload.cjs'),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: false,
        spellcheck: false,
        enableWebSQL: false,
        backgroundThrottling: false,
      },
    });

    Menu.setApplicationMenu(null);
    mainWindow.setMenuBarVisibility(false);
    let maximizeSyncPending = false;
    const scheduleRendererViewportSync = () => {
      if (process.platform !== 'win32') return;
      if (maximizeSyncPending) return;
      maximizeSyncPending = true;
      setImmediate(() => {
        maximizeSyncPending = false;
        if (!mainWindow || mainWindow.isDestroyed() || !mainWindow.isMaximized()) return;
        try {
          if (!mainWindow.webContents.isDestroyed()) {
            // Windows 原生最大化后同步重新布局根视图，避免渲染区域停留在旧尺寸导致整页无响应。
            mainWindow.setContentView(mainWindow.contentView);
            mainWindow.webContents.invalidate();
          }
        } catch {
          /* ignore */
        }
      });
    };
    mainWindow.once('ready-to-show', () => {
      if (mainWindow) mainWindow.show();
    });
    mainWindow.on('maximize', () => {
      if (!mainWindow || mainWindow.isDestroyed()) return;
      try {
        mainWindow.webContents.send('window:state-changed', { maximized: true });
      } catch {
        /* ignore */
      }
      scheduleRendererViewportSync();
    });
    mainWindow.on('unmaximize', () => {
      if (!mainWindow || mainWindow.isDestroyed()) return;
      try {
        mainWindow.webContents.send('window:state-changed', { maximized: false });
      } catch {
        /* ignore */
      }
    });
    mainWindow.on('resize', scheduleRendererViewportSync);
    mainWindow.on('close', onWindowClose);
    mainWindow.on('closed', () => {
      mainWindow = null;
    });

    mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    mainWindow.webContents.on('will-navigate', (event) => {
      event.preventDefault();
    });
    mainWindow.webContents.on('will-attach-webview', (event) => {
      event.preventDefault();
    });

    mainWindow.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  }

  function registerIpc() {
    const handle = (channel, fn) => {
      ipcMain.handle(channel, async (_event, ...args) => {
        try {
          const data = await fn(...args);
          return { ok: true, ...(data || {}) };
        } catch (err) {
          return { ok: false, error: err && err.message ? err.message : String(err) };
        }
      });
    };

    handle('library:load', async () => {
      const loaded = await library.load();
      return { library: loaded.library, warning: initWarning, dataDir };
    });

    handle('case:save', async (input) => library.saveCase(input));
    handle('case:delete', async (id) => library.deleteCase(id));
    handle('case:get', async (id) => library.getCase(id));

    handle('media:import', async (payload) => {
      const items = payload && Array.isArray(payload.items) ? payload.items : [];
      const kind = payload && payload.kind === 'cover' ? 'cover' : 'image';
      const files = await library.importMedia(items, kind);
      return { files };
    });

    handle('media:cleanup', async () => library.cleanupUnused());

    handle('gallery:list', async () => {
      if (!galleryDir) throw new Error('画廊文件夹尚未初始化');
      return { dir: galleryDir, files: await listGalleryImages() };
    });

    handle('reference:list', async () => {
      if (!referenceDir) throw new Error('参考图文件夹尚未初始化');
      return { dir: referenceDir, files: await listReferenceImages() };
    });

    handle('gallery:import', async (payload) => {
      if (!galleryDir) throw new Error('画廊文件夹尚未初始化');
      const names = payload && Array.isArray(payload.names) ? payload.names : [];
      const unique = [];
      const seen = new Set();
      for (const name of names) {
        if (!isSafeGalleryName(name)) throw new Error('画廊文件名无效');
        if (!seen.has(name)) {
          seen.add(name);
          unique.push(name);
        }
      }
      if (!unique.length) throw new Error('请先选择图片');
      if (unique.length > MAX_GALLERY_READ) throw new Error(`一次最多选择 ${MAX_GALLERY_READ} 张图片`);
      const items = unique.map((name) => {
        const filePath = path.join(galleryDir, name);
        if (!filePath.startsWith(galleryDir + path.sep)) throw new Error('路径无效');
        return { path: filePath, name };
      });
      try {
        const files = await library.importMedia(items, 'image');
        return { files };
      } catch (err) {
        await library.cleanupUnused().catch(() => {});
        throw err;
      }
    });

    handle('gallery:read', async (payload) => {
      if (!galleryDir) throw new Error('画廊文件夹尚未初始化');
      const names = payload && Array.isArray(payload.names) ? payload.names : [];
      const unique = [];
      const seen = new Set();
      for (const name of names) {
        if (!isSafeGalleryName(name)) throw new Error('画廊文件名无效');
        if (!seen.has(name)) {
          seen.add(name);
          unique.push(name);
        }
      }
      if (!unique.length) throw new Error('请先选择图片');
      if (unique.length > MAX_GALLERY_READ) throw new Error(`一次最多选择 ${MAX_GALLERY_READ} 张图片`);
      const items = [];
      for (const name of unique) {
        const filePath = path.join(galleryDir, name);
        if (!filePath.startsWith(galleryDir + path.sep)) throw new Error('路径无效');
        let data;
        try {
          const stat = await fs.promises.stat(filePath);
          if (!stat.isFile()) continue;
          if (stat.size > MAX_MEDIA_BYTES) throw new Error(`图片 ${name} 超过 80MB`);
          data = await fs.promises.readFile(filePath);
        } catch (err) {
          if (err && err.code === 'ENOENT') continue;
          throw err;
        }
        const mime = mimeForFile(name);
        items.push({
          name,
          mime,
          dataUrl: `data:${mime};base64,${data.toString('base64')}`,
        });
      }
      if (!items.length) throw new Error('选择的图片已不存在');
      return { items };
    });

    handle('gallery:delete', async (payload) => {
      if (!galleryDir) throw new Error('画廊文件夹尚未初始化');
      const names = payload && Array.isArray(payload.names) ? payload.names : [];
      const unique = [];
      const seen = new Set();
      for (const name of names) {
        if (!isSafeGalleryName(name)) throw new Error('画廊文件名无效');
        if (!seen.has(name)) {
          seen.add(name);
          unique.push(name);
        }
      }
      if (!unique.length) throw new Error('请先选择要删除的图片');
      if (unique.length > 5000) throw new Error('一次删除的图片过多');
      let deleted = 0;
      const deletedNames = [];
      const failed = [];
      for (const name of unique) {
        const filePath = path.join(galleryDir, name);
        if (!filePath.startsWith(galleryDir + path.sep)) {
          failed.push({ name, error: '路径无效' });
          continue;
        }
        try {
          await fs.promises.unlink(filePath);
          deleted += 1;
          deletedNames.push(name);
        } catch (err) {
          if (err && err.code === 'ENOENT') continue;
          failed.push({ name, error: err && err.message ? err.message : String(err) });
        }
      }
      let renamed = 0;
      let renameError = '';
      try {
        const result = await renumberGallery(galleryDir);
        renamed = result.renamed.length;
        if (comfy) {
          comfy.handleGalleryRemoved(deletedNames);
          comfy.handleGalleryRenamed(result.renamed);
        }
      } catch (err) {
        renameError = err && err.message ? err.message : String(err);
      }
      return {
        dir: galleryDir,
        files: await listGalleryImages(),
        deleted,
        failed,
        renamed,
        renameError,
      };
    });

    handle('app:openDataFolder', async () => {
      const err = await shell.openPath(dataDir);
      if (err) throw new Error(err);
      return {};
    });

    handle('app:openGalleryFolder', async () => {
      await fs.promises.mkdir(galleryDir, { recursive: true });
      const err = await shell.openPath(galleryDir);
      if (err) throw new Error(err);
      return {};
    });

    handle('app:openReferenceFolder', async () => {
      if (!referenceDir) throw new Error('参考图文件夹尚未初始化');
      await fs.promises.mkdir(referenceDir, { recursive: true });
      const err = await shell.openPath(referenceDir);
      if (err) throw new Error(err);
      return {};
    });

    handle('app:openExternal', async (payload) => {
      const url = String((payload && payload.url) || '');
      if (!/^https:\/\/github\.com\/smsw12\/Krea2-Atlas(?:[\/?#]|$)/i.test(url)) {
        throw new Error('不支持的链接');
      }
      await shell.openExternal(url);
      return {};
    });

    handle('media:read', async (payload) => {
      const name = String((payload && payload.name) || '');
      if (!isSafeMediaName(name)) throw new Error('媒体文件名无效');
      const filePath = path.join(mediaDir, name);
      if (!filePath.startsWith(mediaDir + path.sep) || !fs.existsSync(filePath)) {
        throw new Error('图片不存在');
      }
      const stat = await fs.promises.stat(filePath);
      if (!stat.isFile() || stat.size > MAX_MEDIA_BYTES) throw new Error('图片不存在或过大');
      const bytes = await fs.promises.readFile(filePath);
      const mime = mimeForFile(name);
      return {
        name,
        mime,
        dataUrl: `data:${mime};base64,${bytes.toString('base64')}`,
      };
    });

    handle('settings:get', async () => ({ settings: { ...appSettings }, edition: EDITION }));
    handle('system:usage', async () => readSystemUsage());
    handle('settings:update', async (payload) => {
      const input = payload && typeof payload === 'object' ? payload : {};
      if (Object.prototype.hasOwnProperty.call(input, 'autoStart')) {
        const next = !!input.autoStart;
        setAutoStart(next);
        appSettings.autoStart = next;
      }
      if (Object.prototype.hasOwnProperty.call(input, 'closeToTray')) {
        appSettings.closeToTray = !!input.closeToTray;
      }
      if (Object.prototype.hasOwnProperty.call(input, 'autoLaunchComfy')) {
        appSettings.autoLaunchComfy = !!input.autoLaunchComfy;
      }
      if (
        Object.prototype.hasOwnProperty.call(input, 'defaultRatio') ||
        Object.prototype.hasOwnProperty.call(input, 'defaultSize')
      ) {
        const resolution = resolveResolution(
          Object.prototype.hasOwnProperty.call(input, 'defaultRatio')
            ? String(input.defaultRatio || '')
            : appSettings.defaultRatio,
          Object.prototype.hasOwnProperty.call(input, 'defaultSize')
            ? String(input.defaultSize || '')
            : appSettings.defaultSize
        );
        appSettings.defaultRatio = resolution.ratio.id;
        appSettings.defaultSize = resolution.size.key;
      }
      writeJsonFile(settingsFilePath(), appSettings);
      syncTray();
      return { settings: { ...appSettings }, edition: EDITION };
    });

    handle('comfy:status', async () => comfy.status());
    handle('comfy:prepare', async () => comfy.prepare());
    handle('comfy:stop', async () => comfy.stop());
    handle('comfy:workflows', async (payload) => {
      const res = await comfy.listWorkflows(payload);
      return {
        ...res,
        defaultRatio: appSettings.defaultRatio,
        defaultSize: appSettings.defaultSize,
      };
    });
    handle('comfy:workflowCheck', async (payload) => comfy.checkWorkflow(payload));
    handle('comfy:workflowCreate', async (payload) => comfy.createWorkflow(payload));
    handle('comfy:workflowImport', async (payload) => comfy.importWorkflow(payload));
    handle('comfy:lora', async (payload) => comfy.loraState(payload));
    handle('comfy:loraSave', async (payload) => comfy.saveLora(payload));
    handle('comfy:loraReset', async (payload) => comfy.resetLora(payload));
    handle('comfy:generate', async (payload) => comfy.generate(payload));
    handle('comfy:cancel', async () => comfy.cancel());
    handle('comfy:saveToGallery', async (payload) => comfy.saveToGallery(payload && payload.id));
    handle('comfy:galleryStatus', async (payload) => comfy.galleryStatus(payload && payload.id));
    handle('comfy:removeFromGallery', async (payload) => comfy.removeFromGallery(payload && payload.id));
    handle('comfy:adopt', async (payload) => comfy.adopt(payload && payload.id));
    handle('comfy:deleteResult', async (payload) => comfy.deleteResult(payload && payload.id));
    handle('comfy:clearResults', async () => comfy.clearResults());
    handle('comfy:results', async () => ({ results: comfy.getResults() }));
    if (EDITION === 'full') {
      handle('comfy:configure', async (payload) => comfy.configure(payload));
    }

    handle('ai:status', async () => ai.status());
    handle('ai:configure', async (payload) => {
      const status = await ai.configure(payload);
      return { ai: status };
    });
    handle('ai:options', async (payload) => {
      const status = ai.updateOptions(payload);
      return { ai: status };
    });
    handle('ai:optimize', async (payload) => ai.optimize(payload));
    handle('ai:generatePrompt', async (payload) => ai.generatePrompt(payload));
    handle('ai:revisePrompt', async (payload) => ai.revisePrompt(payload));
    handle('ai:balance', async () => ai.fetchBalance());

    ipcMain.on('app:set-dirty', (_event, value) => {
      rendererDirty = !!value;
    });
  }

  app.on('second-instance', () => {
    showMainWindow();
  });

  app.whenReady().then(async () => {
    dataDir = resolveDataDir();
    const seedDir = path.join(__dirname, 'seed-data');
    library = new Library(dataDir, seedDir);
    try {
      await library.init();
      initWarning = library.warning || null;
    } catch (err) {
      dialog.showErrorBox(
        APP_NAME,
        '数据初始化失败：' + (err && err.message ? err.message : String(err))
      );
      app.quit();
      return;
    }
    mediaDir = library.mediaDir;
    galleryDir = resolveGalleryDir();
    try {
      await fs.promises.mkdir(galleryDir, { recursive: true });
    } catch (err) {
      dialog.showErrorBox(
        APP_NAME,
        '画廊文件夹初始化失败：' + (err && err.message ? err.message : String(err))
      );
      app.quit();
      return;
    }
    referenceDir = resolveReferenceDir();
    try {
      await fs.promises.mkdir(referenceDir, { recursive: true });
    } catch (err) {
      dialog.showErrorBox(
        APP_NAME,
        '参考图文件夹初始化失败：' + (err && err.message ? err.message : String(err))
      );
      app.quit();
      return;
    }
    await syncReferenceFolder();
    startReferenceWatcher();
    comfy = new ComfyService({
      dataDir,
      galleryDir,
      library,
      resourcesDir: __dirname,
      edition: EDITION,
      modelRoot: resolveModelRoot(),
    });
    await comfy.init();
    ai = new AiService({ dataDir });
    ai.init();
    loadSettings();
    if (appSettings.autoStart) {
      try {
        setAutoStart(true);
      } catch {
        /* 开机自启登记失败不影响软件使用 */
      }
    }
    await runScheduledGenerationCleanup().catch(() => {});
    cleanupTimer = setInterval(() => {
      void runScheduledGenerationCleanup().catch(() => {});
    }, 30 * 1000);
    registerMediaProtocol();
    registerIpc();
    createWindow();
    syncTray();
    if (appSettings.autoLaunchComfy) {
      void comfy.prepare().catch((err) => {
        console.error('自动拉起 ComfyUI 实例失败：', err && err.message ? err.message : err);
      });
    }

    app.on('activate', () => {
      showMainWindow();
    });
  });

  app.on('before-quit', () => {
    isQuitting = true;
  });

  app.on('will-quit', () => {
    if (referenceScanTimer) {
      clearTimeout(referenceScanTimer);
      referenceScanTimer = null;
    }
    if (referenceWatcher) {
      try {
        referenceWatcher.close();
      } catch {
        /* ignore */
      }
      referenceWatcher = null;
    }
    if (cleanupTimer) {
      clearInterval(cleanupTimer);
      cleanupTimer = null;
    }
    if (tray) {
      tray.destroy();
      tray = null;
    }
    if (comfy) {
      try {
        comfy.shutdownLaunched();
      } catch {
        /* ignore */
      }
    }
  });

  app.on('window-all-closed', () => {
    if (isQuitting) app.quit();
  });
}
