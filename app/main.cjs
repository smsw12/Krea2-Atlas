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
const { pathToFileURL } = require('node:url');
const { Library, isSafeMediaName } = require('./library.cjs');
const { renumberGallery } = require('./gallery-renumber.cjs');
const { ComfyService } = require('./comfy.cjs');

const APP_NAME = 'Krea2图鉴';
const MEDIA_SCHEME = 'krea-media';
const GALLERY_DIR_NAME = '图库';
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
    : path.join(path.dirname(process.execPath), 'data', '.runtime')
);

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
  let comfy = null;
  let rendererDirty = false;
  let isQuitting = false;
  let tray = null;
  let initWarning = null;
  const thumbJobs = new Map();
  const thumbQueue = [];
  let thumbActive = 0;

  function resolveDataDir() {
    if (process.env.KREA2_DATA_DIR) return path.resolve(process.env.KREA2_DATA_DIR);
    return path.join(path.dirname(app.getPath('exe')), 'data');
  }

  function resolveGalleryDir() {
    if (process.env.KREA2_GALLERY_DIR) return path.resolve(process.env.KREA2_GALLERY_DIR);
    return path.join(path.dirname(app.getPath('exe')), GALLERY_DIR_NAME);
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
        const isResult = url.hostname === 'result';
        const baseDir = isGallery ? galleryDir : isResult ? (comfy ? comfy.resultDir : '') : mediaDir;
        const valid = isResult
          ? isSafeResultName(name)
          : isGallery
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
        { label: '打开 Krea2图鉴', click: () => showMainWindow() },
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
        backgroundThrottling: true,
      },
    });

    Menu.setApplicationMenu(null);
    mainWindow.setMenuBarVisibility(false);
    mainWindow.once('ready-to-show', () => {
      if (mainWindow) mainWindow.show();
    });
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

    handle('comfy:status', async () => comfy.status());
    handle('comfy:prepare', async () => comfy.prepare());
    handle('comfy:workflows', async (payload) => comfy.listWorkflows(payload));
    handle('comfy:configure', async (payload) => comfy.configure(payload));
    handle('comfy:generate', async (payload) => comfy.generate(payload));
    handle('comfy:cancel', async () => comfy.cancel());
    handle('comfy:saveToGallery', async (payload) => comfy.saveToGallery(payload && payload.id));
    handle('comfy:adopt', async (payload) => comfy.adopt(payload && payload.id));
    handle('comfy:deleteResult', async (payload) => comfy.deleteResult(payload && payload.id));
    handle('comfy:clearResults', async () => comfy.clearResults());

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
    comfy = new ComfyService({
      dataDir,
      galleryDir,
      library,
      resourcesDir: __dirname,
    });
    await comfy.init();
    registerMediaProtocol();
    registerIpc();
    createWindow();
    createTray();

    app.on('activate', () => {
      showMainWindow();
    });
  });

  app.on('before-quit', () => {
    isQuitting = true;
  });

  app.on('will-quit', () => {
    if (tray) {
      tray.destroy();
      tray = null;
    }
  });

  app.on('window-all-closed', () => {
    if (isQuitting) app.quit();
  });
}
