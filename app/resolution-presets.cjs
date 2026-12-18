'use strict';

/**
 * 生图分辨率预设（主进程与渲染进程共用同一份数据）
 * tier 用于在切换比例时保持同一档位的默认分辨率。
 */
const RESOLUTION_RATIOS = [
  {
    id: '16:9',
    label: '16:9 横图',
    selector: '16:9 (Widescreen)',
    sizes: [
      { key: '1280x720', tier: '720P', width: 1280, height: 720 },
      { key: '1920x1080', tier: '1080P', width: 1920, height: 1080 },
      { key: '2560x1440', tier: '2K', width: 2560, height: 1440 },
      { key: '3840x2160', tier: '4K', width: 3840, height: 2160 },
    ],
  },
  {
    id: '9:16',
    label: '9:16 竖图',
    selector: '9:16 (Portrait Widescreen)',
    sizes: [
      { key: '720x1280', tier: '720P', width: 720, height: 1280 },
      { key: '1080x1920', tier: '1080P', width: 1080, height: 1920 },
      { key: '1440x2560', tier: '2K', width: 1440, height: 2560 },
      { key: '2160x3840', tier: '4K', width: 2160, height: 3840 },
    ],
  },
  {
    id: '4:3',
    label: '4:3 横图',
    selector: '4:3 (Standard)',
    sizes: [
      { key: '960x720', tier: '720P', width: 960, height: 720 },
      { key: '1440x1080', tier: '1080P', width: 1440, height: 1080 },
      { key: '1920x1440', tier: '2K', width: 1920, height: 1440 },
      { key: '2880x2160', tier: '4K', width: 2880, height: 2160 },
    ],
  },
  {
    id: '3:4',
    label: '3:4 竖图',
    selector: '3:4 (Portrait Standard)',
    sizes: [
      { key: '720x960', tier: '720P', width: 720, height: 960 },
      { key: '1080x1440', tier: '1080P', width: 1080, height: 1440 },
      { key: '1440x1920', tier: '2K', width: 1440, height: 1920 },
      { key: '2160x2880', tier: '4K', width: 2160, height: 2880 },
    ],
  },
  {
    id: '3:2',
    label: '3:2 横图',
    selector: '3:2 (Photo)',
    sizes: [
      { key: '1080x720', tier: '720P', width: 1080, height: 720 },
      { key: '1620x1080', tier: '1080P', width: 1620, height: 1080 },
      { key: '2160x1440', tier: '2K', width: 2160, height: 1440 },
      { key: '3240x2160', tier: '4K', width: 3240, height: 2160 },
    ],
  },
  {
    id: '2:3',
    label: '2:3 竖图',
    selector: '2:3 (Portrait Photo)',
    sizes: [
      { key: '720x1080', tier: '720P', width: 720, height: 1080 },
      { key: '1080x1620', tier: '1080P', width: 1080, height: 1620 },
      { key: '1440x2160', tier: '2K', width: 1440, height: 2160 },
      { key: '2160x3240', tier: '4K', width: 2160, height: 3240 },
    ],
  },
  {
    id: '1:1',
    label: '1:1 方图',
    selector: '1:1 (Square)',
    sizes: [
      { key: '1024x1024', tier: '720P', width: 1024, height: 1024 },
      { key: '1536x1536', tier: '1080P', width: 1536, height: 1536 },
      { key: '2048x2048', tier: '2K', width: 2048, height: 2048 },
      { key: '3072x3072', tier: '4K', width: 3072, height: 3072 },
    ],
  },
  {
    id: '21:9',
    label: '21:9 超宽屏',
    selector: '21:9 (Ultrawide)',
    sizes: [
      { key: '1680x720', tier: '720P', width: 1680, height: 720 },
      { key: '2520x1080', tier: '1080P', width: 2520, height: 1080 },
      { key: '3360x1440', tier: '2K', width: 3360, height: 1440 },
      { key: '5040x2160', tier: '4K', width: 5040, height: 2160 },
    ],
  },
];

const DEFAULT_RATIO_ID = '16:9';
const DEFAULT_SIZE_KEY = '1920x1080';

function findRatio(ratioId) {
  return RESOLUTION_RATIOS.find((item) => item.id === String(ratioId || '')) || null;
}

function findSize(ratio, sizeKey) {
  if (!ratio) return null;
  return ratio.sizes.find((item) => item.key === String(sizeKey || '')) || null;
}

function sizeTier(sizeKey) {
  for (const ratio of RESOLUTION_RATIOS) {
    const size = findSize(ratio, sizeKey);
    if (size) return size.tier;
  }
  return '1080P';
}

function resolveResolution(ratioId, sizeKey) {
  const ratio = findRatio(ratioId) || findRatio(DEFAULT_RATIO_ID);
  let size = findSize(ratio, sizeKey);
  if (!size) {
    const tier = sizeTier(sizeKey);
    size = ratio.sizes.find((item) => item.tier === tier) || ratio.sizes[1] || ratio.sizes[0];
  }
  return { ratio, size };
}

module.exports = {
  RESOLUTION_RATIOS,
  DEFAULT_RATIO_ID,
  DEFAULT_SIZE_KEY,
  findRatio,
  findSize,
  sizeTier,
  resolveResolution,
};
