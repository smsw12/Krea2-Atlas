'use strict';

/**
 * 参考图文件夹“参考N”自动编号。
 *
 * - 已存在的 参考N.<ext> 图片按图库相同规则压缩为连续编号（优先末尾回填，异常时整体重排）。
 * - 文件夹里没有编号的图片（即用户刚放入的参考图）会在压缩后按修改时间顺序命名为
 *   参考M+1、参考M+2……（M 为已有编号图片数）。
 * - 仅处理图片扩展名，不触碰其他文件。
 */

const fsp = require('node:fs/promises');
const path = require('node:path');

const REFERENCE_PREFIX = '参考';
const REFERENCE_NAME_PATTERN = /^参考(\d+)(\.[^.]+)$/;
const REFERENCE_EXTS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif', '.bmp', '.avif']);

function compareNumberDesc(a, b) {
  if (a.number > b.number) return -1;
  if (a.number < b.number) return 1;
  return 0;
}

/**
 * 把目录里的 参考N.<ext> 图片重命名为连续编号，并把未命名图片纳入编号。
 * @param {string} dir 参考图目录
 * @returns {Promise<{ algorithm: 'none' | 'tail-fill' | 'shift-all' | 'adopt', renamed: {from: string, to: string}[] }>}
 */
async function renumberReferences(dir) {
  const entries = await fsp.readdir(dir, { withFileTypes: true });
  const numbered = [];
  const unnumbered = [];
  for (const entry of entries) {
    if (!entry.isFile()) continue;
    const ext = path.extname(entry.name);
    if (!REFERENCE_EXTS.has(ext.toLowerCase())) continue;
    const match = REFERENCE_NAME_PATTERN.exec(entry.name);
    if (match) {
      numbered.push({ name: entry.name, number: BigInt(match[1]), ext: match[2] });
    } else {
      unnumbered.push({ name: entry.name, ext, path: path.join(dir, entry.name) });
    }
  }

  let algorithm = 'none';
  const renamed = [];

  if (numbered.length > 0) {
    const numberKeys = new Set(numbered.map((item) => item.number.toString()));
    const unique = numberKeys.size === numbered.length && numbered.every((item) => item.number >= 1n);
    if (unique) {
      const total = BigInt(numbered.length);
      const holes = [];
      for (let n = 1n; n <= total; n += 1n) {
        if (!numberKeys.has(n.toString())) holes.push(n);
      }
      const sources = numbered.filter((item) => item.number > total);
      if (holes.length === 0 && sources.length === 0) {
        algorithm = 'none';
      } else if (holes.length === sources.length) {
        holes.sort((a, b) => (a > b ? -1 : a < b ? 1 : 0));
        sources.sort(compareNumberDesc);
        for (let i = 0; i < sources.length; i += 1) {
          const src = sources[i];
          const toName = `${REFERENCE_PREFIX}${holes[i].toString()}${src.ext}`;
          await fsp.rename(path.join(dir, src.name), path.join(dir, toName));
          renamed.push({ from: src.name, to: toName });
        }
        algorithm = 'tail-fill';
      } else {
        const sorted = [...numbered].sort((a, b) => {
          if (a.number < b.number) return -1;
          if (a.number > b.number) return 1;
          return a.name.localeCompare(b.name);
        });
        const tag = `${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2)}`;
        const staged = [];
        for (let i = 0; i < sorted.length; i += 1) {
          const src = sorted[i];
          const tempName = `.krea2-refrenumber-${tag}-${i}.tmp`;
          await fsp.rename(path.join(dir, src.name), path.join(dir, tempName));
          staged.push({ tempName, ext: src.ext, original: src.name });
        }
        for (let i = 0; i < staged.length; i += 1) {
          const item = staged[i];
          const toName = `${REFERENCE_PREFIX}${i + 1}${item.ext}`;
          await fsp.rename(path.join(dir, item.tempName), path.join(dir, toName));
          renamed.push({ from: item.original, to: toName });
        }
        algorithm = 'shift-all';
      }
    } else {
      const sorted = [...numbered].sort((a, b) => {
        if (a.number < b.number) return -1;
        if (a.number > b.number) return 1;
        return a.name.localeCompare(b.name);
      });
      const tag = `${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2)}`;
      const staged = [];
      for (let i = 0; i < sorted.length; i += 1) {
        const src = sorted[i];
        const tempName = `.krea2-refrenumber-${tag}-${i}.tmp`;
        await fsp.rename(path.join(dir, src.name), path.join(dir, tempName));
        staged.push({ tempName, ext: src.ext, original: src.name });
      }
      for (let i = 0; i < staged.length; i += 1) {
        const item = staged[i];
        const toName = `${REFERENCE_PREFIX}${i + 1}${item.ext}`;
        await fsp.rename(path.join(dir, item.tempName), path.join(dir, toName));
        renamed.push({ from: item.original, to: toName });
      }
      algorithm = 'shift-all';
    }
  }

  if (unnumbered.length > 0) {
    const titled = [];
    for (const item of unnumbered) {
      try {
        const stat = await fsp.stat(item.path);
        if (!stat.isFile()) continue;
        titled.push({ ...item, mtimeMs: stat.mtimeMs });
      } catch {
        // 文件可能在扫描期间被移走，跳过即可。
      }
    }
    titled.sort((a, b) => {
      if (a.mtimeMs !== b.mtimeMs) return a.mtimeMs - b.mtimeMs;
      return a.name.localeCompare(b.name);
    });
    let next = BigInt(numbered.length) + 1n;
    for (const item of titled) {
      const toName = `${REFERENCE_PREFIX}${next.toString()}${item.ext}`;
      await fsp.rename(path.join(dir, item.name), path.join(dir, toName));
      renamed.push({ from: item.name, to: toName });
      next += 1n;
    }
    algorithm = algorithm === 'none' ? 'adopt' : algorithm;
  }

  return { algorithm, renamed };
}

module.exports = { renumberReferences };
