'use strict';

/**
 * Krea2图鉴 本地数据层
 * - data/library.json  案例元数据
 * - data/media/        图片文件（封面 + 展示图）
 */

const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');

const MAX_TITLE = 80;
const MAX_PROMPT = 100000;
const MAX_PROMPT_HISTORY = 120;
const MAX_IMAGES = 24;
const MAX_MEDIA_BYTES = 80 * 1024 * 1024;
const DEFAULT_TITLE = '未命名案例';

const MIME_BY_EXT = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.bmp': 'image/bmp',
  '.avif': 'image/avif',
};

const EXT_BY_MIME = {
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/webp': '.webp',
  'image/gif': '.gif',
  'image/bmp': '.bmp',
  'image/avif': '.avif',
};

function isSafeMediaName(name) {
  return (
    typeof name === 'string' &&
    name.length > 0 &&
    name.length <= 160 &&
    /^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(name) &&
    !name.includes('..')
  );
}

function asBuffer(value) {
  if (Buffer.isBuffer(value)) return value;
  if (value instanceof ArrayBuffer) return Buffer.from(new Uint8Array(value));
  if (ArrayBuffer.isView(value)) {
    return Buffer.from(value.buffer, value.byteOffset, value.byteLength);
  }
  return null;
}

function sniffImageExt(buf) {
  if (!buf || buf.length < 12) return null;
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return '.png';
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return '.jpg';
  const head4 = buf.subarray(0, 4).toString('ascii');
  if (head4 === 'GIF8') return '.gif';
  if (head4 === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP') return '.webp';
  if (buf[0] === 0x42 && buf[1] === 0x4d) return '.bmp';
  if (buf.subarray(4, 8).toString('ascii') === 'ftyp') {
    const brand = buf.subarray(8, 12).toString('ascii');
    if (/^avi[fs]$/.test(brand)) return '.avif';
  }
  return null;
}

function cleanTitle(value) {
  const t = typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '';
  return (t || DEFAULT_TITLE).slice(0, MAX_TITLE);
}

class Library {
  constructor(dataDir, seedDataDir = null) {
    this.dataDir = dataDir;
    this.mediaDir = path.join(dataDir, 'media');
    this.libraryPath = path.join(dataDir, 'library.json');
    this.seedDataDir = seedDataDir;
    this.data = { version: 1, cases: [] };
    this.warning = null;
    this._queue = Promise.resolve();
  }

  _serialize(fn) {
    const run = this._queue.then(fn, fn);
    this._queue = run.catch(() => {});
    return run;
  }

  async init() {
    await fsp.mkdir(this.mediaDir, { recursive: true });
    if (!fs.existsSync(this.libraryPath)) {
      const seedLibrary = this.seedDataDir ? path.join(this.seedDataDir, 'library.json') : null;
      if (seedLibrary && fs.existsSync(seedLibrary)) {
        const seedMedia = path.join(this.seedDataDir, 'media');
        if (fs.existsSync(seedMedia)) {
          await fsp.cp(seedMedia, this.mediaDir, { recursive: true, force: false, errorOnExist: false });
        }
        await fsp.copyFile(seedLibrary, this.libraryPath);
      } else {
        await this._writeRaw({ version: 1, cases: [] });
      }
    }
    this.data = await this._readSafe();
    await this._cleanupMedia();
  }

  async load() {
    return this._serialize(async () => {
      this.data = await this._readSafe();
      return { library: this.summary() };
    });
  }

  /** 首页横列只需要轻量元数据，不把所有提示词历史发送到渲染进程 */
  summary() {
    const cases = this.data.cases.map((c) => ({
      id: c.id,
      title: c.title,
      cover: c.cover,
      images: c.images,
      imageCount: c.images.length,
      createdAt: c.createdAt,
      updatedAt: c.updatedAt,
    }));
    return { version: 1, cases };
  }

  getCase(id) {
    return this._serialize(async () => {
      const record = this.data.cases.find((c) => c.id === id);
      if (!record) throw new Error('这个案例已经不存在了');
      return { caseRecord: record };
    });
  }

  cleanupUnused() {
    return this._serialize(async () => {
      await this._cleanupMedia();
      return { library: this.summary() };
    });
  }

  _mediaExists(name) {
    if (!isSafeMediaName(name)) return false;
    const file = path.join(this.mediaDir, name);
    if (!file.startsWith(this.mediaDir + path.sep)) return false;
    try {
      return fs.statSync(file).isFile();
    } catch {
      return false;
    }
  }

  _normalize(raw) {
    const data = { version: 1, cases: [] };
    if (!raw || !Array.isArray(raw.cases)) return data;
    for (const c of raw.cases) {
      if (!c || typeof c !== 'object') continue;
      const id = typeof c.id === 'string' && c.id ? c.id : crypto.randomUUID();
      const cover = this._mediaExists(c.cover) ? c.cover : null;
      const seen = new Set();
      const images = [];
      if (Array.isArray(c.images)) {
        for (const f of c.images) {
          if (seen.has(f)) continue;
          if (this._mediaExists(f)) {
            seen.add(f);
            images.push(f);
          }
          if (images.length >= MAX_IMAGES) break;
        }
      }
      const prompt = typeof c.prompt === 'string' ? c.prompt.slice(0, MAX_PROMPT) : '';
      const negativePrompt =
        typeof c.negativePrompt === 'string' ? c.negativePrompt.slice(0, MAX_PROMPT) : '';
      const hasNegativePrompt =
        c.hasNegativePrompt === true ||
        (c.hasNegativePrompt === undefined && negativePrompt.trim() !== '');
      const promptHistory = [];
      if (Array.isArray(c.promptHistory)) {
        for (const h of c.promptHistory) {
          if (!h || typeof h.prompt !== 'string') continue;
          const histNegative =
            typeof h.negativePrompt === 'string' ? h.negativePrompt.slice(0, MAX_PROMPT) : '';
          promptHistory.push({
            prompt: h.prompt.slice(0, MAX_PROMPT),
            negativePrompt: histNegative,
            hasNegativePrompt:
              h.hasNegativePrompt === true ||
              (h.hasNegativePrompt === undefined && histNegative.trim() !== ''),
            at: Number(h.at) || Date.now(),
          });
        }
      }
      data.cases.push({
        id,
        title: cleanTitle(c.title),
        prompt,
        negativePrompt,
        hasNegativePrompt,
        cover,
        images,
        promptHistory: promptHistory.slice(-MAX_PROMPT_HISTORY),
        createdAt: Number(c.createdAt) || Date.now(),
        updatedAt: Number(c.updatedAt) || Number(c.createdAt) || Date.now(),
      });
    }
    return data;
  }

  async _readSafe() {
    let text;
    try {
      text = await fsp.readFile(this.libraryPath, 'utf8');
    } catch (err) {
      if (err && err.code === 'ENOENT') {
        await this._writeRaw({ version: 1, cases: [] });
        return { version: 1, cases: [] };
      }
      throw err;
    }
    try {
      const parsed = JSON.parse(text);
      return this._normalize(parsed);
    } catch {
      const backup = path.join(this.dataDir, `library.corrupt-${Date.now()}.json`);
      try {
        await fsp.copyFile(this.libraryPath, backup);
      } catch {
        /* ignore */
      }
      this.warning = '数据文件 library.json 读取失败，已备份为 ' + path.basename(backup) + '，并重新开始。';
      await this._writeRaw({ version: 1, cases: [] });
      return { version: 1, cases: [] };
    }
  }

  async _writeRaw(obj) {
    await fsp.mkdir(this.dataDir, { recursive: true });
    const tmp = this.libraryPath + '.tmp';
    await fsp.writeFile(tmp, JSON.stringify(obj, null, 2), 'utf8');
    await fsp.rename(tmp, this.libraryPath);
  }

  async _write() {
    await this._writeRaw(this.data);
  }

  /** 删除没有被任何案例引用的媒体文件 */
  async _cleanupMedia() {
    try {
      const refs = new Set();
      for (const c of this.data.cases) {
        if (c.cover) refs.add(c.cover);
        for (const f of c.images) refs.add(f);
      }
      const files = await fsp.readdir(this.mediaDir).catch(() => []);
      for (const f of files) {
        if (refs.has(f)) continue;
        if (f.endsWith('.tmp') || /^(cover|img)_[A-Za-z0-9_-]+\.[a-z0-9]+$/i.test(f)) {
          await fsp.unlink(path.join(this.mediaDir, f)).catch(() => {});
        }
      }
    } catch {
      /* 清理失败不影响数据 */
    }
  }

  /** 导入图片（封面或展示图），返回保存后的文件名 */
  importMedia(items, kind = 'image') {
    return this._serialize(async () => {
      if (!Array.isArray(items) || items.length === 0) throw new Error('没有可导入的图片');
      if (items.length > MAX_IMAGES) throw new Error('一次最多导入 ' + MAX_IMAGES + ' 张图片');
      const results = [];
      for (const item of items) {
        if (!item || typeof item !== 'object') throw new Error('图片数据无效');
        const displayName =
          typeof item.name === 'string' && item.name ? item.name.slice(0, 255) : '';
        if (typeof item.path === 'string' && item.path) {
          const src = path.resolve(item.path);
          let stat;
          try {
            stat = await fsp.stat(src);
          } catch {
            throw new Error('图片文件不存在或无法读取');
          }
          if (!stat.isFile()) throw new Error('图片文件无效');
          if (stat.size <= 0) throw new Error('图片内容为空');
          if (stat.size > MAX_MEDIA_BYTES) throw new Error('图片超过 80MB 限制');
          let head;
          try {
            const fh = await fsp.open(src, 'r');
            try {
              const buf = Buffer.alloc(16);
              const { bytesRead } = await fh.read(buf, 0, 16, 0);
              head = buf.subarray(0, bytesRead);
            } finally {
              await fh.close();
            }
          } catch {
            throw new Error('图片文件无法读取');
          }
          const ext = sniffImageExt(head) || EXT_BY_MIME[String(item.mime || '').toLowerCase()] || null;
          if (!ext || !MIME_BY_EXT[ext]) {
            throw new Error('仅支持 PNG、JPG、WebP、GIF、BMP、AVIF 图片');
          }
          const prefix = kind === 'cover' ? 'cover' : 'img';
          const fileName = `${prefix}_${Date.now().toString(36)}_${crypto.randomBytes(5).toString('hex')}${ext}`;
          await fsp.copyFile(src, path.join(this.mediaDir, fileName));
          results.push({ file: fileName, name: displayName || path.basename(src) });
          continue;
        }
        const buf = asBuffer(item.buffer);
        if (!buf || buf.length === 0) throw new Error('图片内容为空');
        if (buf.length > MAX_MEDIA_BYTES) throw new Error('图片超过 80MB 限制');
        const ext = sniffImageExt(buf) || EXT_BY_MIME[String(item.mime || '').toLowerCase()] || null;
        if (!ext || !MIME_BY_EXT[ext]) {
          throw new Error('仅支持 PNG、JPG、WebP、GIF、BMP、AVIF 图片');
        }
        const prefix = kind === 'cover' ? 'cover' : 'img';
        const fileName = `${prefix}_${Date.now().toString(36)}_${crypto.randomBytes(5).toString('hex')}${ext}`;
        await fsp.writeFile(path.join(this.mediaDir, fileName), buf);
        results.push({ file: fileName, name: displayName || fileName });
      }
      return results;
    });
  }

  saveCase(input) {
    return this._serialize(async () => {
      if (!input || typeof input !== 'object') throw new Error('无效的案例数据');
      const backup = JSON.parse(JSON.stringify(this.data));
      try {
        const now = Date.now();
        let record;
        let isNew = false;
        if (typeof input.id === 'string' && input.id) {
          record = this.data.cases.find((c) => c.id === input.id) || null;
          if (!record) throw new Error('这个案例已经不存在了');
        } else {
          record = {
            id: crypto.randomUUID(),
            title: DEFAULT_TITLE,
            prompt: '',
            negativePrompt: '',
            hasNegativePrompt: false,
            cover: null,
            images: [],
            promptHistory: [],
            createdAt: now,
            updatedAt: now,
          };
          isNew = true;
        }

        const title = cleanTitle(input.title);
        const prompt = typeof input.prompt === 'string' ? input.prompt.slice(0, MAX_PROMPT) : '';
        const negativePrompt =
          typeof input.negativePrompt === 'string'
            ? input.negativePrompt.slice(0, MAX_PROMPT)
            : '';
        const hasNegativePrompt = input.hasNegativePrompt === true;
        const cover = this._mediaExists(input.cover) ? input.cover : null;
        const images = [];
        const seen = new Set();
        if (Array.isArray(input.images)) {
          for (const f of input.images) {
            if (seen.has(f)) continue;
            if (this._mediaExists(f)) {
              seen.add(f);
              images.push(f);
            }
            if (images.length >= MAX_IMAGES) break;
          }
        }

        const history = Array.isArray(record.promptHistory) ? record.promptHistory.slice() : [];
        const last = history[history.length - 1];
        const hasHistoryContent =
          prompt.trim() !== '' || (hasNegativePrompt && negativePrompt.trim() !== '');
        const historyChanged =
          !last ||
          last.prompt !== prompt ||
          (last.negativePrompt || '') !== negativePrompt ||
          (last.hasNegativePrompt === true) !== hasNegativePrompt;
        if (hasHistoryContent && historyChanged) {
          history.push({ prompt, negativePrompt, hasNegativePrompt, at: now });
          while (history.length > MAX_PROMPT_HISTORY) history.shift();
        }

        record.title = title;
        record.prompt = prompt;
        record.negativePrompt = negativePrompt;
        record.hasNegativePrompt = hasNegativePrompt;
        record.cover = cover;
        record.images = images;
        record.promptHistory = history;
        record.updatedAt = now;
        if (isNew) {
          record.createdAt = now;
          this.data.cases.push(record);
        }

        await this._write();
        await this._cleanupMedia();

        return { library: this.summary(), caseRecord: record };
      } catch (err) {
        this.data = backup;
        throw err;
      }
    });
  }

  deleteCase(id) {
    return this._serialize(async () => {
      const idx = this.data.cases.findIndex((c) => c.id === id);
      if (idx === -1) throw new Error('这个案例已经不存在了');
      this.data.cases.splice(idx, 1);
      await this._write();
      await this._cleanupMedia();
      return { library: this.summary() };
    });
  }
}

module.exports = {
  Library,
  isSafeMediaName,
  MIME_BY_EXT,
  DEFAULT_TITLE,
  MAX_IMAGES,
};
