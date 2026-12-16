'use strict';

/**
 * 图库“精品N”文件的删除后重命名。
 *
 * 采用消耗最少的“末尾回填”方案：
 * 删除后只剩 M 张图，编号大于 M 的文件数量一定等于 1..M 中缺失的编号数量；
 * 把多余的大号文件改名填入空缺即可，最多只需改名“被删除的图片数量”个文件，
 * 不移动/不重写图片内容，也不重命名没有空缺的那些文件。
 * 例：10 张图删掉 精品6 → 只需把 精品10 改为 精品6，共 1 次 rename。
 *
 * 仅在编号重复/编号为 0 等异常情况下，退回“全部按序重排”的兜底方案。
 */

const fsp = require('node:fs/promises');
const path = require('node:path');

const GALLERY_PREFIX = '精品';
const GALLERY_NAME_PATTERN = /^精品(\d+)(\.[^.]+)$/;
const GALLERY_EXTS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif', '.bmp', '.avif']);

function compareNumberDesc(a, b) {
  if (a.number > b.number) return -1;
  if (a.number < b.number) return 1;
  return 0;
}

/**
 * 把目录里的 精品N.<ext> 图片重命名为连续编号。
 * @param {string} dir 图库目录
 * @returns {Promise<{ algorithm: 'none' | 'tail-fill' | 'shift-all', renamed: {from: string, to: string}[] }>}
 */
async function renumberGallery(dir) {
  const entries = await fsp.readdir(dir, { withFileTypes: true });
  const numbered = [];
  for (const entry of entries) {
    if (!entry.isFile()) continue;
    const match = GALLERY_NAME_PATTERN.exec(entry.name);
    if (!match) continue;
    const ext = match[2];
    if (!GALLERY_EXTS.has(ext.toLowerCase())) continue;
    numbered.push({ name: entry.name, number: BigInt(match[1]), ext });
  }
  if (numbered.length === 0) return { algorithm: 'none', renamed: [] };

  const numberKeys = new Set(numbered.map((item) => item.number.toString()));
  const unique = numberKeys.size === numbered.length && numbered.every((item) => item.number >= 1n);
  if (unique) {
    const total = BigInt(numbered.length);
    const holes = [];
    for (let n = 1n; n <= total; n += 1n) {
      if (!numberKeys.has(n.toString())) holes.push(n);
    }
    const sources = numbered.filter((item) => item.number > total);
    if (holes.length === 0 && sources.length === 0) return { algorithm: 'none', renamed: [] };
    if (holes.length === sources.length) {
      // 末尾的文件按编号从大到小填入空缺；目标编号不存在任何文件，不会覆盖。
      holes.sort((a, b) => (a > b ? -1 : a < b ? 1 : 0));
      sources.sort(compareNumberDesc);
      const renamed = [];
      for (let i = 0; i < sources.length; i += 1) {
        const src = sources[i];
        const toName = `${GALLERY_PREFIX}${holes[i].toString()}${src.ext}`;
        await fsp.rename(path.join(dir, src.name), path.join(dir, toName));
        renamed.push({ from: src.name, to: toName });
      }
      return { algorithm: 'tail-fill', renamed };
    }
  }

  // 异常情况兜底：按编号顺序整体重排为 1..N；先改成临时名避免覆盖。
  const sorted = [...numbered].sort((a, b) => {
    if (a.number < b.number) return -1;
    if (a.number > b.number) return 1;
    return a.name.localeCompare(b.name);
  });
  const tag = `${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const staged = [];
  for (let i = 0; i < sorted.length; i += 1) {
    const src = sorted[i];
    const tempName = `.krea2-renumber-${tag}-${i}.tmp`;
    await fsp.rename(path.join(dir, src.name), path.join(dir, tempName));
    staged.push({ tempName, ext: src.ext, original: src.name });
  }
  const renamed = [];
  for (let i = 0; i < staged.length; i += 1) {
    const item = staged[i];
    const toName = `${GALLERY_PREFIX}${i + 1}${item.ext}`;
    await fsp.rename(path.join(dir, item.tempName), path.join(dir, toName));
    renamed.push({ from: item.original, to: toName });
  }
  return { algorithm: 'shift-all', renamed };
}

module.exports = { renumberGallery };
