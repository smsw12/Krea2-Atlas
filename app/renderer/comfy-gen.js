(() => {
  'use strict';

  const api = window.krea;
  const appBridge = window.kreaApp;
  const $ = (id) => document.getElementById(id);

  const FALLBACK_RATIOS = [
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
  const RATIOS =
    api && Array.isArray(api.ratios) && api.ratios.length ? api.ratios : FALLBACK_RATIOS;
  const EDITION = (api && api.edition) || 'full';
  const NEW_WORKFLOW_VALUE = '__new_workflow__';
  const WORKFLOW_UNSUPPORTED_MESSAGE = '工作流含有本软件未包含节点，请使用comfyui桌面端。';
  const MAX_REF_IMAGE_BYTES = 80 * 1024 * 1024;
  const IMAGE_FILE_RE = /\.(png|jpe?g|webp|gif|bmp|avif)$/i;

  const EFFORTS = ['Off', 'Low', 'High', 'Max'];
  const EFFORT_CANDIDATES = {
    Low: ['low', 'minimal', 'medium'],
    High: ['high', 'medium', 'xhigh', 'low', 'minimal'],
    Max: ['max', 'xhigh', 'high', 'medium', 'low', 'minimal'],
  };

  const el = {
    openGenBtn: $('openGenBtn'),
    genOverlay: $('genOverlay'),
    genCloseBtn: $('genCloseBtn'),
    genInstanceText: $('genInstanceText'),
    genExternalToggleBtn: $('genExternalToggleBtn'),
    genExternalPanel: $('genExternalPanel'),
    genExternalUrl: $('genExternalUrl'),
    genExternalSaveBtn: $('genExternalSaveBtn'),
    genExternalClearBtn: $('genExternalClearBtn'),
    genReconnectBtn: $('genReconnectBtn'),
    genReconnectLabel: $('genReconnectLabel'),
    genWorkflowRow: $('genWorkflowRow'),
    genWorkflowSelect: $('genWorkflowSelect'),
    genReloadWorkflowsBtn: $('genReloadWorkflowsBtn'),
    genWorkflowWarn: $('genWorkflowWarn'),
    genWorkflowWarnText: $('genWorkflowWarnText'),
    genRefSegment: $('genRefSegment'),
    genRefHint: $('genRefHint'),
    genRefSlots: $('genRefSlots'),
    genRefFileInput: $('genRefFileInput'),
    genRefPick0: $('genRefPick0'),
    genRefPick1: $('genRefPick1'),
    genRefImg0: $('genRefImg0'),
    genRefImg1: $('genRefImg1'),
    genRefEmpty0: $('genRefEmpty0'),
    genRefEmpty1: $('genRefEmpty1'),
    genRefRemove0: $('genRefRemove0'),
    genRefRemove1: $('genRefRemove1'),
    genRefPickerOverlay: $('genRefPickerOverlay'),
    genRefPickerPanel: $('genRefPickerPanel'),
    genRefPickerCloseBtn: $('genRefPickerCloseBtn'),
    genRefPickerTitle: $('genRefPickerTitle'),
    genRefPickerHint: $('genRefPickerHint'),
    genRefPickerCount: $('genRefPickerCount'),
    genRefPickerFolderBtn: $('genRefPickerFolderBtn'),
    genRefPickerOtherBtn: $('genRefPickerOtherBtn'),
    genRefPickerGrid: $('genRefPickerGrid'),
    genRefPickerSelectedCount: $('genRefPickerSelectedCount'),
    genRefPickerCancelBtn: $('genRefPickerCancelBtn'),
    genRefPickerConfirmBtn: $('genRefPickerConfirmBtn'),
    genVramUsage: $('genVramUsage'),
    genRamUsage: $('genRamUsage'),
    genCpuUsage: $('genCpuUsage'),
    genResourcePill: $('genResourcePill'),
    genPromptWarn: $('genPromptWarn'),
    genPromptWarnText: $('genPromptWarnText'),
    genLoraToggle: $('genLoraToggle'),
    genLoraPanel: $('genLoraPanel'),
    genLoraCount: $('genLoraCount'),
    genLoraAddBtn: $('genLoraAddBtn'),
    genLoraPrevBtn: $('genLoraPrevBtn'),
    genLoraNextBtn: $('genLoraNextBtn'),
    genLoraPickerBtn: $('genLoraPickerBtn'),
    genLoraModelDec: $('genLoraModelDec'),
    genLoraModelInput: $('genLoraModelInput'),
    genLoraModelInc: $('genLoraModelInc'),
    genLoraClipDec: $('genLoraClipDec'),
    genLoraClipInput: $('genLoraClipInput'),
    genLoraClipInc: $('genLoraClipInc'),
    genLoraSaveBtn: $('genLoraSaveBtn'),
    genLoraResetBtn: $('genLoraResetBtn'),
    genLoraListPanel: $('genLoraListPanel'),
    genLoraSections: $('genLoraSections'),
    genModelBtn: $('genModelBtn'),
    genModelMenu: $('genModelMenu'),
    genEffortBar: $('genEffortBar'),
    genEffortIndicator: $('genEffortIndicator'),
    genAiBalance: $('genAiBalance'),
    genAiTokens: $('genAiTokens'),
    genOptimizeBtn: $('genOptimizeBtn'),
    genGeneratePromptBtn: $('genGeneratePromptBtn'),
    genSuggestBtn: $('genSuggestBtn'),
    genImportPromptBtn: $('genImportPromptBtn'),
    genPromptUndoBtn: $('genPromptUndoBtn'),
    genSuggestOverlay: $('genSuggestOverlay'),
    genSuggestCloseBtn: $('genSuggestCloseBtn'),
    genSuggestInput: $('genSuggestInput'),
    genSuggestStatus: $('genSuggestStatus'),
    genSuggestCancelBtn: $('genSuggestCancelBtn'),
    genSuggestConfirmBtn: $('genSuggestConfirmBtn'),
    genPositiveInput: $('genPositiveInput'),
    genNegativeInput: $('genNegativeInput'),
    genRatioSelect: $('genRatioSelect'),
    genSizeSelect: $('genSizeSelect'),
    genGenerateBtn: $('genGenerateBtn'),
    genContinuousBtn: $('genContinuousBtn'),
    genCancelBtn: $('genCancelBtn'),
    genStatus: $('genStatus'),
    genPreviewImg: $('genPreviewImg'),
    genPreviewEmpty: $('genPreviewEmpty'),
    genThumbStrip: $('genThumbStrip'),
    genThumbViewport: $('genThumbViewport'),
    genThumbs: $('genThumbs'),
    genThumbTools: $('genThumbTools'),
    genThumbCount: $('genThumbCount'),
    genDeleteBtn: $('genDeleteBtn'),
    genDeleteAllBtn: $('genDeleteAllBtn'),
    genPreviewMeta: $('genPreviewMeta'),
    genActions: $('genActions'),
    genSaveGalleryBtn: $('genSaveGalleryBtn'),
    genToCaseBtn: $('genToCaseBtn'),
    genCaseChooserOverlay: $('genCaseChooserOverlay'),
    genChooserCloseBtn: $('genChooserCloseBtn'),
    genNewCaseBtn: $('genNewCaseBtn'),
    genExistingCaseBtn: $('genExistingCaseBtn'),
    genChooserCancelBtn: $('genChooserCancelBtn'),
    genCasePickOverlay: $('genCasePickOverlay'),
    genCasePickCloseBtn: $('genCasePickCloseBtn'),
    genCasePickTitle: $('genCasePickTitle'),
    genCasePickHint: $('genCasePickHint'),
    genCaseSearchInput: $('genCaseSearchInput'),
    genCaseRailViewport: $('genCaseRailViewport'),
    genCaseRail: $('genCaseRail'),
    genCasePickCount: $('genCasePickCount'),
    genThumbMenu: $('genThumbMenu'),
    genThumbPromptBtn: $('genThumbPromptBtn'),
    genWorkflowNameOverlay: $('genWorkflowNameOverlay'),
    genWorkflowNameTitle: $('genWorkflowNameTitle'),
    genWorkflowNameText: $('genWorkflowNameText'),
    genWorkflowNameInput: $('genWorkflowNameInput'),
    genWorkflowNameError: $('genWorkflowNameError'),
    genWorkflowNameCancel: $('genWorkflowNameCancel'),
    genWorkflowNameConfirm: $('genWorkflowNameConfirm'),
    genWorkflowAlertOverlay: $('genWorkflowAlertOverlay'),
    genWorkflowAlertTitle: $('genWorkflowAlertTitle'),
    genWorkflowAlertText: $('genWorkflowAlertText'),
    genWorkflowAlertOk: $('genWorkflowAlertOk'),
  };

  const gen = {
    open: false,
    preparing: false,
    generating: false,
    generatingStart: 0,
    timer: 0,
    continuous: false,
    continuousStopping: false,
    workflows: [],
    ratios: RATIOS,
    connected: false,
    ratiosFilled: false,
    items: [],
    currentId: '',
    savingGallery: false,
    deleting: false,
    clearing: false,
    addingCase: false,
    importingPrompt: false,
    pickOpen: false,
    pickMode: 'add',
    caseItems: [],
    caseQuery: '',
    menuId: '',
    resultsLoaded: false,
    resultsLoading: false,
    clearedBound: false,
    defaultRatio: '16:9',
    defaultSize: '1920x1080',
    mode: 'builtin',
    baseURL: '',
    externalBaseURL: '',
    ai: null,
    aiLoading: false,
    aiAdjusting: false,
    modelMenuOpen: false,
    optimizing: false,
    stopping: false,
    suggestOpen: false,
    suggesting: false,
    promptHistory: [],
    pendingPromptEdit: null,
    aiBalance: null,
    aiBalanceLoading: false,
    aiBalanceError: '',
    lastTokenUsage: null,
    refMode: 0,
    refImages: [null, null],
    refPicker: null,
    refPickerSeq: 0,
    refChangeTimer: 0,
    resourceTimer: 0,
    resourceBusy: false,
    lora: {
      open: false,
      listOpen: false,
      loading: false,
      saving: false,
      loadSeq: 0,
      mode: '',
      workflowId: '',
      workflowName: '',
      loras: [],
      entries: [],
      savedEntries: [],
      index: 0,
      canRestore: false,
      savedCanRestore: false,
    },
    workflowDialog: {
      mode: '',
      fileName: '',
      content: '',
      previousId: '',
    },
    workflowAlertText: '',
    lastWorkflowId: '',
  };

  function openOverlay(node) {
    node.classList.add('open');
  }

  function closeOverlay(node) {
    node.classList.remove('open');
  }

  function toast(message, kind = '') {
    if (appBridge && typeof appBridge.toast === 'function') appBridge.toast(message, kind);
  }

  function errorText(err, fallback) {
    return err && err.message ? err.message : fallback || String(err);
  }

  function setStatus(text, kind = '') {
    el.genStatus.textContent = text || '';
    el.genStatus.className = 'gen-status' + (kind ? ' ' + kind : '');
  }

  function isBusy() {
    return gen.generating || gen.preparing || gen.continuous;
  }

  function currentItem() {
    return gen.items.find((it) => it.result.id === gen.currentId) || null;
  }

  function currentResult() {
    const item = currentItem();
    return item ? item.result : null;
  }

  function resultUrl(file, thumb) {
    return 'krea-media://result/' + encodeURIComponent(file) + (thumb ? '?thumb=1' : '');
  }

  function referenceUrl(name) {
    return 'krea-media://reference/' + encodeURIComponent(name);
  }

  function referenceThumbUrl(name) {
    return referenceUrl(name) + '?thumb=1';
  }

  function makeItem(result) {
    const raw = result && typeof result === 'object' ? result : {};
    const adoptedRaw = raw.adopted;
    const adopted =
      adoptedRaw && adoptedRaw.image && adoptedRaw.cover
        ? {
            image: adoptedRaw.image,
            cover: adoptedRaw.cover,
            meta: adoptedRaw.meta || result,
          }
        : null;
    return {
      result,
      adopted,
      savedGallery: raw.savedGallery === true || !!raw.savedGalleryAt,
      caseAdded: false,
      caseTitle: '',
    };
  }

  /** 生成图是否已经属于某个案例：直接用当前案例库实时判断，已删案例会自动复原 */
  function detectItemCaseState(item) {
    if (!item || !item.result) return false;
    try {
      const adoptedName =
        item.adopted && item.adopted.image && typeof item.adopted.image === 'object'
          ? item.adopted.image.file
          : '';
      const mediaName = adoptedName || item.result.file;
      const found =
        appBridge && typeof appBridge.findCaseByMedia === 'function'
          ? appBridge.findCaseByMedia(mediaName)
          : null;
      item.caseAdded = !!found;
      item.caseTitle = found && found.title ? found.title : '';
    } catch {
      /* 桥接不可用时保持原状态 */
    }
    return !!item.caseAdded;
  }

  /** 生成图是否还在画廊：直接检查画廊文件（记录编号失效时按内容匹配） */
  async function detectItemGalleryState(item) {
    if (!item || !item.result || !api || !api.comfyGalleryStatus) return false;
    const seq = (item.galleryCheckSeq = (item.galleryCheckSeq || 0) + 1);
    try {
      const res = await api.comfyGalleryStatus(item.result.id);
      if (seq !== item.galleryCheckSeq) return !!item.savedGallery;
      if (!gen.items.includes(item)) return false;
      const saved = !!(res && res.ok && res.saved === true);
      const galleryName = (res && res.ok && res.galleryName) || '';
      item.savedGallery = saved;
      if (galleryName) item.galleryName = galleryName;
      else delete item.galleryName;
      item.result = { ...item.result, savedGallery: saved };
      if (galleryName) item.result.galleryName = galleryName;
      else delete item.result.galleryName;
      if (!saved) delete item.result.savedGalleryAt;
      return saved;
    } catch {
      return !!item.savedGallery;
    } finally {
      updateButtons();
    }
  }

  function currentWorkflow() {
    return gen.workflows.find((wf) => wf.id === el.genWorkflowSelect.value) || null;
  }

  /* ───────── 参考图与资源占用 ───────── */

  function currentImageInputCount() {
    const wf = currentWorkflow();
    if (!wf) return 0;
    const count = Number(wf.imageInputCount);
    if (Number.isFinite(count) && count >= 0) return count;
    return wf.hasImage ? 1 : 0;
  }

  function refImageLimit() {
    return Math.max(0, Math.min(2, currentImageInputCount()));
  }

  function refVisibleSlotLimit() {
    if (gen.refMode === 1) return 1;
    if (gen.refMode === 2) return 2;
    return 0;
  }

  function refUsableSlotLimit() {
    if (gen.refMode === 1) return 1;
    if (gen.refMode === 2) return refImageLimit();
    return 0;
  }

  function isRefSlotUsable(index) {
    if (index < 0 || index >= 2) return false;
    return index < refUsableSlotLimit();
  }

  function syncRefAvailability() {
    const limit = refImageLimit();
    if (gen.refMode !== 0 && gen.refMode !== 1 && gen.refMode !== 2) gen.refMode = 0;
    if (gen.refMode === 2 && limit <= 0) gen.refMode = 0;
    const refBusy = gen.generating || gen.preparing || gen.continuous;
    if (el.genRefSegment) {
      for (const btn of el.genRefSegment.querySelectorAll('button[data-ref-count]')) {
        const n = Number(btn.dataset.refCount) || 0;
        const unavailable = n === 2 && limit <= 0;
        const active = n === gen.refMode;
        btn.disabled = refBusy || unavailable;
        btn.classList.toggle('is-unavailable', unavailable);
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-disabled', unavailable ? 'true' : 'false');
        btn.setAttribute('aria-checked', active ? 'true' : 'false');
        if (n === 2) {
          btn.title = limit <= 0
            ? '当前工作流没有图片输入节点，无法使用编辑模式'
            : '编辑：最多使用 2 张参考图，按工作流图片输入节点依次传入';
        } else if (n === 1) {
          btn.title = '开：使用 1 张参考图，点击「一键生成」时由 AI 分析第 1 张';
        } else {
          btn.title = '关：不使用参考图';
        }
      }
      el.genRefSegment.classList.remove('is-disabled');
      el.genRefSegment.title = '';
    }
    for (let i = 0; i < 2; i += 1) {
      const pick = el[`genRefPick${i}`];
      const remove = el[`genRefRemove${i}`];
      const usable = isRefSlotUsable(i);
      if (pick) {
        pick.disabled = refBusy || !usable;
        pick.classList.toggle('is-disabled', !usable);
        if (!usable && gen.refMode === 2) {
          pick.title = `当前工作流没有第 ${i + 1} 个图片输入节点`;
        }
      }
      if (remove) remove.disabled = refBusy;
    }
  }

  function isImageFile(file) {
    return !!file && ((file.type || '').startsWith('image/') || IMAGE_FILE_RE.test(file.name || ''));
  }

  function updateRefHint() {
    if (!el.genRefHint) return;
    const wf = currentWorkflow();
    let text = '';
    if (wf && !wf.error) {
      const limit = refImageLimit();
      if (gen.refMode === 1) {
        text = limit > 0
          ? '1 张：一键生成分析第 1 张，并传入工作流'
          : '1 张：仅用于一键生成分析（当前工作流无图片输入节点）';
      } else if (gen.refMode === 2) {
        if (limit <= 0) {
          text = '当前工作流没有图片输入节点';
        } else if (limit === 1) {
          text = '工作流只有 1 个图片输入节点，只使用第 1 张';
        } else {
          text = '最多 2 张；只导入 1 张时自动跳过第 2 张';
        }
      }
    }
    el.genRefHint.textContent = text;
    el.genRefHint.title = text;
    el.genRefHint.classList.remove('is-warn');
    if (el.genGeneratePromptBtn) {
      const hasRefImage = firstReferenceImagePathForAi() !== '';
      el.genGeneratePromptBtn.title = hasRefImage
        ? '根据第 1 张参考图生成拆解提示词，并自动参考当前工作流的模型、LoRA 与参数'
        : '让 AI 根据关键词生成完整提示词；不输入关键词时由 AI 自由创作';
    }
  }

  function renderRefUI() {
    syncRefAvailability();
    const visibleCount = refVisibleSlotLimit();
    if (el.genRefSlots) el.genRefSlots.hidden = visibleCount === 0;
    for (let i = 0; i < 2; i += 1) {
      const slot = el.genRefSlots && el.genRefSlots.querySelector(`.gen-ref-slot[data-slot="${i}"]`);
      if (slot) slot.hidden = i >= visibleCount;
      const img = el[`genRefImg${i}`];
      const empty = el[`genRefEmpty${i}`];
      const remove = el[`genRefRemove${i}`];
      const pick = el[`genRefPick${i}`];
      const record = gen.refImages[i];
      const usable = isRefSlotUsable(i);
      if (slot) slot.classList.toggle('is-disabled', !usable);
      if (img) {
        if (record) {
          if (img.getAttribute('src') !== record.url) img.src = record.url;
          img.hidden = false;
        } else {
          img.hidden = true;
          img.removeAttribute('src');
        }
      }
      if (empty) empty.hidden = !!record;
      if (remove) remove.hidden = !record;
      if (pick) {
        pick.classList.toggle('has-image', !!record);
        if (usable) {
          pick.title = record ? `${record.name}（点击更换）` : `选择参考图 ${i + 1}`;
          pick.setAttribute('aria-label', record ? `${record.name}（点击更换）` : `选择参考图 ${i + 1}`);
        } else {
          pick.title = gen.refMode === 2 ? `当前工作流没有第 ${i + 1} 个图片输入节点` : '';
          pick.setAttribute('aria-label', pick.title || `参考图 ${i + 1}`);
        }
      }
    }
    updateRefHint();
  }

  function clearRefImage(index) {
    const old = gen.refImages[index];
    if (old && old.url && String(old.url).startsWith('blob:')) {
      try { URL.revokeObjectURL(old.url); } catch { /* 释放失败忽略 */ }
    }
    gen.refImages[index] = null;
    renderRefUI();
    updateButtons();
  }

  function setRefImage(index, file) {
    if (!file) return;
    if (!isRefSlotUsable(index)) {
      toast('当前工作流没有对应的图片输入节点', 'error');
      return;
    }
    if (!isImageFile(file)) {
      toast('请选择图片文件', 'error');
      return;
    }
    if (Number(file.size) > MAX_REF_IMAGE_BYTES) {
      toast('参考图不能超过 80 MB', 'error');
      return;
    }
    const filePath = api && typeof api.getFilePath === 'function' ? api.getFilePath(file) : '';
    if (!filePath) {
      toast('无法读取图片文件路径', 'error');
      return;
    }
    const old = gen.refImages[index];
    if (old && old.url && String(old.url).startsWith('blob:')) {
      try { URL.revokeObjectURL(old.url); } catch { /* 释放失败忽略 */ }
    }
    let url = '';
    try { url = URL.createObjectURL(file); } catch { url = ''; }
    gen.refImages[index] = {
      path: filePath,
      name: file.name || `参考图 ${index + 1}`,
      url,
      size: Number(file.size) || 0,
      source: 'external',
      mtimeMs: Number(file.lastModified) || 0,
    };
    renderRefUI();
    updateButtons();
  }

  function applyReferenceRecord(index, file) {
    if (!file || !file.path) {
      toast('读取参考图失败', 'error');
      return;
    }
    if (!isRefSlotUsable(index)) {
      toast('当前工作流没有对应的图片输入节点', 'error');
      return;
    }
    if (Number(file.size) > MAX_REF_IMAGE_BYTES) {
      toast('参考图不能超过 80 MB', 'error');
      return;
    }
    const old = gen.refImages[index];
    if (old && old.url && String(old.url).startsWith('blob:')) {
      try { URL.revokeObjectURL(old.url); } catch { /* 释放失败忽略 */ }
    }
    gen.refImages[index] = {
      path: file.path,
      name: file.name,
      url: referenceUrl(file.name),
      size: Number(file.size) || 0,
      source: 'reference',
      referenceName: file.name,
      mtimeMs: Number(file.mtimeMs) || 0,
    };
    renderRefUI();
    updateButtons();
  }

  function referencePickerOpen() {
    return !!(gen.refPicker && gen.refPicker.open);
  }

  function renderRefPickerGrid() {
    const grid = el.genRefPickerGrid;
    if (!grid) return;
    const picker = gen.refPicker;
    grid.replaceChildren();
    if (!picker || !picker.open) return;
    const empty = (text) => {
      const node = document.createElement('div');
      node.className = 'gallery-empty';
      node.textContent = text;
      return node;
    };
    if (picker.loading && !picker.loaded) {
      grid.appendChild(empty('正在读取参考图文件夹…'));
      return;
    }
    if (picker.error) {
      grid.appendChild(empty(`读取参考图文件夹失败：${picker.error}`));
      return;
    }
    if (!picker.loaded || !picker.files.length) {
      grid.appendChild(empty('参考图文件夹里还没有图片。把你找的参考图放进去，软件会自动命名为 参考1、参考2…；也可以点击右上角“其他文件夹”。'));
      return;
    }
    const frag = document.createDocumentFragment();
    for (const file of picker.files) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'gallery-photo selecting';
      btn.dataset.refName = file.name;
      btn.title = file.name;
      const selected = picker.selected === file.name;
      btn.classList.toggle('is-selected', selected);
      const img = document.createElement('img');
      img.src = referenceThumbUrl(file.name);
      img.alt = file.name;
      img.loading = 'lazy';
      img.draggable = false;
      const check = document.createElement('span');
      check.className = 'gallery-check';
      check.setAttribute('aria-hidden', 'true');
      const name = document.createElement('span');
      name.className = 'gallery-photo-name';
      name.textContent = file.name;
      btn.append(img, check, name);
      btn.addEventListener('click', () => {
        if (!gen.refPicker || !gen.refPicker.open || gen.refPicker.loading) return;
        selectRefPickerFile(file.name);
      });
      btn.addEventListener('dblclick', () => {
        if (!gen.refPicker || !gen.refPicker.open || gen.refPicker.loading) return;
        selectRefPickerFile(file.name);
        confirmRefPicker();
      });
      frag.appendChild(btn);
    }
    grid.appendChild(frag);
  }

  function updateRefPickerUI() {
    const picker = gen.refPicker;
    if (!el.genRefPickerOverlay) return;
    const open = !!(picker && picker.open);
    const loading = !!(picker && picker.loading);
    if (el.genRefPickerTitle && picker) {
      el.genRefPickerTitle.textContent = `选择参考图 ${picker.slot + 1}`;
    }
    if (el.genRefPickerHint && picker) {
      el.genRefPickerHint.textContent = picker.dir
        ? `参考图文件夹：${picker.dir}（优先从这里挑选；其他位置请点“其他文件夹”）`
        : '优先从参考图文件夹中挑选；要使用其他位置的图片，请点击“其他文件夹”';
      el.genRefPickerHint.title = el.genRefPickerHint.textContent;
    }
    if (el.genRefPickerCount) {
      if (!open) el.genRefPickerCount.textContent = '0 张图片';
      else if (loading && !picker.loaded) el.genRefPickerCount.textContent = '读取中…';
      else el.genRefPickerCount.textContent = `${picker.files.length} 张图片`;
    }
    if (el.genRefPickerSelectedCount) {
      el.genRefPickerSelectedCount.textContent = picker && picker.selected ? '已选择 1 张' : '已选择 0 张';
    }
    if (el.genRefPickerConfirmBtn) {
      el.genRefPickerConfirmBtn.disabled = !open || loading || !picker || !picker.selected;
    }
    for (const btn of [el.genRefPickerFolderBtn, el.genRefPickerOtherBtn]) {
      if (btn) btn.disabled = open && loading;
    }
  }

  function selectRefPickerFile(name) {
    const picker = gen.refPicker;
    if (!picker || !picker.open) return;
    picker.selected = picker.selected === name ? '' : name;
    if (el.genRefPickerGrid) {
      for (const tile of el.genRefPickerGrid.querySelectorAll('.gallery-photo')) {
        tile.classList.toggle('is-selected', tile.dataset.refName === picker.selected);
      }
    }
    updateRefPickerUI();
  }

  async function loadRefPicker() {
    const picker = gen.refPicker;
    if (!picker || !picker.open) return;
    const seq = picker.seq;
    picker.loading = true;
    picker.error = '';
    updateRefPickerUI();
    let res = null;
    let failure = '';
    try {
      res = await api.referenceList();
    } catch (err) {
      failure = errorText(err, '读取参考图文件夹失败');
    }
    if (!gen.refPicker || !gen.refPicker.open || gen.refPicker.seq !== seq) return;
    const current = gen.refPicker;
    current.loading = false;
    current.loaded = true;
    if (!res || !res.ok) {
      current.error = (res && res.error) || failure || '读取参考图文件夹失败';
      renderRefPickerGrid();
      updateRefPickerUI();
      return;
    }
    current.dir = res.dir || '';
    current.files = Array.isArray(res.files) ? res.files : [];
    if (current.selected && !current.files.some((file) => file.name === current.selected)) {
      current.selected = '';
    }
    renderRefPickerGrid();
    updateRefPickerUI();
  }

  async function openRefPicker(index) {
    if (gen.generating || gen.preparing || gen.continuous) return;
    if (!isRefSlotUsable(index)) return;
    if (!el.genRefPickerOverlay) {
      if (!el.genRefFileInput) return;
      el.genRefFileInput.dataset.slot = String(index);
      el.genRefFileInput.value = '';
      el.genRefFileInput.click();
      return;
    }
    const existing = gen.refImages[index];
    gen.refPickerSeq += 1;
    gen.refPicker = {
      open: true,
      seq: gen.refPickerSeq,
      slot: index,
      loading: true,
      loaded: false,
      error: '',
      dir: '',
      files: [],
      selected: existing && existing.source === 'reference' ? existing.referenceName || existing.name : '',
    };
    if (el.genRefPickerGrid) el.genRefPickerGrid.replaceChildren();
    openOverlay(el.genRefPickerOverlay);
    renderRefPickerGrid();
    updateRefPickerUI();
    await loadRefPicker();
  }

  function closeRefPicker(force) {
    if (!el.genRefPickerOverlay) return;
    void force;
    gen.refPickerSeq += 1;
    if (gen.refPicker) {
      gen.refPicker.open = false;
      gen.refPicker.loading = false;
    }
    closeOverlay(el.genRefPickerOverlay);
    updateRefPickerUI();
  }

  function confirmRefPicker() {
    const picker = gen.refPicker;
    if (!picker || !picker.open || picker.loading || !picker.selected) return;
    const file = picker.files.find((item) => item.name === picker.selected);
    if (!file) {
      toast('参考图已不在文件夹中，请刷新后重试', 'error');
      return;
    }
    const slot = picker.slot;
    closeRefPicker(true);
    applyReferenceRecord(slot, file);
  }

  function pickRefOtherFolder() {
    const picker = gen.refPicker;
    if (!picker || !picker.open || picker.loading) return;
    const slot = picker.slot;
    closeRefPicker(true);
    if (!el.genRefFileInput) return;
    el.genRefFileInput.dataset.slot = String(slot);
    el.genRefFileInput.value = '';
    el.genRefFileInput.click();
  }

  async function openReferenceFolder() {
    if (!api || typeof api.openReferenceFolder !== 'function') return;
    try {
      const res = await api.openReferenceFolder();
      if (res && res.ok === false) toast(res.error || '打开参考图文件夹失败', 'error');
    } catch (err) {
      toast(errorText(err, '打开参考图文件夹失败'), 'error');
    }
  }

  async function refreshReferenceState() {
    if (!api || typeof api.referenceList !== 'function') return;
    let res = null;
    try {
      res = await api.referenceList();
    } catch {
      return;
    }
    if (!res || !res.ok) return;
    const files = Array.isArray(res.files) ? res.files : [];
    let changed = false;
    let lost = false;
    for (let i = 0; i < 2; i += 1) {
      const rec = gen.refImages[i];
      if (!rec || rec.source !== 'reference') continue;
      const sameName = rec.referenceName || rec.name;
      const match =
        files.find(
          (f) =>
            f.name === sameName &&
            Number(f.size) === Number(rec.size) &&
            Math.abs(Number(f.mtimeMs) - Number(rec.mtimeMs)) < 5
        ) ||
        files.find(
          (f) =>
            Number(f.size) === Number(rec.size) &&
            Math.abs(Number(f.mtimeMs) - Number(rec.mtimeMs)) < 5
        );
      if (!match) {
        gen.refImages[i] = null;
        changed = true;
        lost = true;
        continue;
      }
      if (match.name !== rec.referenceName || match.path !== rec.path || match.name !== rec.name) {
        rec.path = match.path;
        rec.name = match.name;
        rec.referenceName = match.name;
        rec.url = referenceUrl(match.name);
        rec.size = Number(match.size) || rec.size;
        rec.mtimeMs = Number(match.mtimeMs) || rec.mtimeMs;
        changed = true;
      }
    }
    if (changed) {
      renderRefUI();
      updateButtons();
      if (lost) toast('参考图文件夹中的图片已变化，请重新选择参考图', 'warn');
    }
    const picker = gen.refPicker;
    if (picker && picker.open) {
      picker.dir = res.dir || picker.dir;
      picker.files = files;
      picker.loaded = true;
      picker.loading = false;
      picker.error = '';
      if (picker.selected && !files.some((file) => file.name === picker.selected)) picker.selected = '';
      renderRefPickerGrid();
      updateRefPickerUI();
    }
  }

  function handleReferenceFolderChanged() {
    if (gen.refChangeTimer) return;
    gen.refChangeTimer = setTimeout(() => {
      gen.refChangeTimer = 0;
      void refreshReferenceState();
    }, 120);
  }

  function setRefMode(count) {
    if (gen.generating || gen.preparing || gen.continuous) return;
    const raw = Number(count) || 0;
    if (raw === 2 && refImageLimit() <= 0) return;
    const next = raw === 0 ? 0 : raw === 1 ? 1 : 2;
    if (gen.refMode === next) return;
    gen.refMode = next;
    renderRefUI();
    updateButtons();
  }

  function referenceImagePathsForGenerate() {
    const count = refUsableSlotLimit();
    if (count <= 0) return [];
    return gen.refImages
      .slice(0, count)
      .map((record) => (record && record.path ? record.path : ''))
      .filter(Boolean);
  }

  function firstReferenceImagePathForAi() {
    const count = refUsableSlotLimit();
    if (count <= 0) return '';
    for (let i = 0; i < count; i += 1) {
      const record = gen.refImages[i];
      if (record && record.path) return record.path;
    }
    return '';
  }

  function firstReferenceImagePathsForAi() {
    const path = firstReferenceImagePathForAi();
    return path ? [path] : [];
  }

  function stopResourcePolling() {
    if (gen.resourceTimer) {
      clearInterval(gen.resourceTimer);
      gen.resourceTimer = 0;
    }
  }

  function setResourceText(node, value) {
    if (node) node.textContent = Number.isFinite(Number(value)) ? `${Math.round(Number(value))}%` : '—';
  }

  function gbText(bytes) {
    const value = Number(bytes);
    if (!Number.isFinite(value) || value <= 0) return '';
    return `${(value / 1024 / 1024 / 1024).toFixed(1)} GB`;
  }

  async function refreshSystemUsage() {
    if (!api || typeof api.systemUsage !== 'function' || gen.resourceBusy) return;
    gen.resourceBusy = true;
    try {
      const res = await api.systemUsage();
      if (!res || !res.ok) return;
      setResourceText(el.genVramUsage, res.gpuPercent);
      setResourceText(el.genRamUsage, res.memoryPercent);
      setResourceText(el.genCpuUsage, res.cpuPercent);
      if (el.genResourcePill) {
        const vram = res.gpuPercent == null
          ? '显存 不可用'
          : `显存 ${Math.round(Number(res.gpuPercent))}% ${gbText(res.gpuUsedBytes)}${res.gpuTotalBytes ? ' / ' + gbText(res.gpuTotalBytes) : ''}`.replace(/\s+/g, ' ').trim();
        const ram = `内存 ${res.memoryPercent == null ? '—' : Math.round(Number(res.memoryPercent)) + '%'} ${gbText(res.memoryUsedBytes)} / ${gbText(res.memoryTotalBytes)}`.replace(/\s+/g, ' ').trim();
        const cpu = `CPU ${res.cpuPercent == null ? '—' : Math.round(Number(res.cpuPercent)) + '%'}`;
        el.genResourcePill.title = `${vram} · ${ram} · ${cpu}`;
      }
    } catch {
      /* 占用显示失败不影响生图 */
    } finally {
      gen.resourceBusy = false;
    }
  }

  function startResourcePolling() {
    stopResourcePolling();
    void refreshSystemUsage();
    gen.resourceTimer = setInterval(() => { void refreshSystemUsage(); }, 2500);
  }

  function updateWorkflowWarning() {
    if (!el.genWorkflowWarn) return;
    const wf = currentWorkflow();
    const count = wf ? Number(wf.unetCount) || 0 : 0;
    if (wf && wf.error) {
      if (el.genWorkflowWarnText) {
        el.genWorkflowWarnText.textContent = wf.error;
      }
      el.genWorkflowWarn.hidden = false;
    } else if (count > 1) {
      if (el.genWorkflowWarnText) {
        el.genWorkflowWarnText.textContent =
          `检测到工作流包含 ${count} 个 UNet 加载器，请只保留 1 个，` +
          `关闭或删除其他 ${count - 1} 个加载器后重新保存工作流，否则可能生成失败或结果异常。`;
      }
      el.genWorkflowWarn.hidden = false;
    } else {
      if (el.genWorkflowWarnText) el.genWorkflowWarnText.textContent = '';
      el.genWorkflowWarn.hidden = true;
    }
    if (el.genPromptWarn) {
      const missing = [];
      if (wf) {
        if (wf.hasPositive === false) missing.push('正面提示词');
        if (wf.hasNegative === false) missing.push('负面提示词');
      }
      if (missing.length) {
        if (el.genPromptWarnText) {
          el.genPromptWarnText.textContent =
            `当前工作流里缺少${missing.join('、')}节点，` +
            `你仍然可以填写对应内容，但不会写入工作流。`;
        }
        el.genPromptWarn.hidden = false;
      } else {
      if (el.genPromptWarnText) el.genPromptWarnText.textContent = '';
      el.genPromptWarn.hidden = true;
      }
    }
    renderRefUI();
  }

  function currentPromptSnapshot() {
    return {
      positive: el.genPositiveInput ? el.genPositiveInput.value : '',
      negative: el.genNegativeInput ? el.genNegativeInput.value : '',
    };
  }

  function updatePromptUndoButton() {
    if (!el.genPromptUndoBtn) return;
    el.genPromptUndoBtn.disabled =
      (gen.promptHistory.length === 0 && !hasPendingPromptChange()) ||
      gen.optimizing ||
      gen.suggesting;
  }

  function hasPendingPromptChange() {
    if (!gen.pendingPromptEdit) return false;
    const current = currentPromptSnapshot();
    return (
      current.positive !== gen.pendingPromptEdit.positive ||
      current.negative !== gen.pendingPromptEdit.negative
    );
  }

  function beginPromptEdit() {
    if (!gen.pendingPromptEdit) gen.pendingPromptEdit = currentPromptSnapshot();
    updatePromptUndoButton();
  }

  function commitPromptEdit() {
    const pending = gen.pendingPromptEdit;
    gen.pendingPromptEdit = null;
    if (!pending) {
      updatePromptUndoButton();
      return;
    }
    const current = currentPromptSnapshot();
    if (pending.positive !== current.positive || pending.negative !== current.negative) {
      pushPromptHistory(pending);
    } else {
      updatePromptUndoButton();
    }
  }

  function pushPromptHistory(snapshot) {
    const snap = snapshot && typeof snapshot === 'object' ? snapshot : currentPromptSnapshot();
    const last = gen.promptHistory[gen.promptHistory.length - 1];
    if (!last || last.positive !== snap.positive || last.negative !== snap.negative) {
      gen.promptHistory.push({ positive: snap.positive, negative: snap.negative });
      if (gen.promptHistory.length > 30) gen.promptHistory.shift();
    }
    updatePromptUndoButton();
  }

  function applyPromptFields(prompt, negativePrompt) {
    const before = currentPromptSnapshot();
    let changed = false;
    if (typeof prompt === 'string' && prompt.trim() !== '' && el.genPositiveInput.value !== prompt) {
      el.genPositiveInput.value = prompt;
      changed = true;
    }
    if (
      typeof negativePrompt === 'string' &&
      negativePrompt.trim() !== '' &&
      el.genNegativeInput.value !== negativePrompt
    ) {
      el.genNegativeInput.value = negativePrompt;
      changed = true;
    }
    if (changed) pushPromptHistory(before);
  }

  function undoPromptChange() {
    if (gen.optimizing || gen.suggesting) return;
    if (gen.pendingPromptEdit) {
      const pending = gen.pendingPromptEdit;
      gen.pendingPromptEdit = null;
      const current = currentPromptSnapshot();
      if (pending.positive !== current.positive || pending.negative !== current.negative) {
        el.genPositiveInput.value = pending.positive;
        el.genNegativeInput.value = pending.negative;
        updatePromptUndoButton();
        setStatus('已撤回上一步提示词修改', 'success');
        toast('已撤回上一步提示词修改');
        return;
      }
      updatePromptUndoButton();
    }
    if (!gen.promptHistory.length) return;
    const snap = gen.promptHistory.pop();
    el.genPositiveInput.value = snap.positive;
    el.genNegativeInput.value = snap.negative;
    updatePromptUndoButton();
    setStatus('已撤回上一步提示词修改', 'success');
    toast('已撤回上一步提示词修改');
  }

  /* ───────── LoRA 设置 ───────── */

  function currentLoraEntry() {
    return gen.lora.entries[gen.lora.index] || null;
  }

  function loraDisplayName(name) {
    const raw = String(name || '');
    const base = raw.replace(/^.*\//, '');
    const dot = base.lastIndexOf('.');
    return dot > 0 ? base.slice(0, dot) : base;
  }

  function cloneLoraEntry(item) {
    const raw = item && typeof item === 'object' ? item : {};
    const model = Number(raw.model);
    const clip = Number(raw.clip);
    return {
      lora: typeof raw.lora === 'string' ? raw.lora : '',
      model: Number.isFinite(model) ? model : 1,
      clip: Number.isFinite(clip) ? clip : 1,
    };
  }

  function formatLoraStrength(value) {
    const num = Number(value);
    if (!Number.isFinite(num)) return '1';
    return String(Math.round(num * 1000) / 1000);
  }

  function renderLoraList() {
    if (!el.genLoraSections) return;
    const L = gen.lora;
    const container = el.genLoraSections;
    container.replaceChildren();
    const selectedNames = [];
    for (const entry of L.entries) {
      if (entry && entry.lora && !selectedNames.includes(entry.lora)) {
        selectedNames.push(entry.lora);
      }
    }
    const unselected = L.loras.filter((name) => !selectedNames.includes(name));
    const current = currentLoraEntry();
    if (!L.loras.length && !selectedNames.length) {
      const empty = document.createElement('div');
      empty.className = 'gen-lora-empty';
      empty.textContent = 'loras 文件夹里没有检测到 LoRA 文件';
      container.appendChild(empty);
      return;
    }
    const addSection = (title, names, isSelected) => {
      const section = document.createElement('div');
      section.className = 'gen-lora-section';
      const head = document.createElement('div');
      head.className = 'gen-lora-section-title';
      head.textContent = title;
      const capsules = document.createElement('div');
      capsules.className = 'gen-lora-capsules';
      if (!names.length) {
        const empty = document.createElement('div');
        empty.className = 'gen-lora-empty';
        empty.textContent = isSelected ? '还没有选择 LoRA' : '全部 LoRA 都已选择';
        capsules.appendChild(empty);
      }
      for (const name of names) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className =
          'gen-lora-capsule' +
          (isSelected ? ' is-selected' : '') +
          (current && current.lora === name ? ' is-current' : '');
        btn.textContent = loraDisplayName(name);
        btn.title = name;
        btn.addEventListener('click', () => {
          pickLora(name);
        });
        capsules.appendChild(btn);
      }
      section.append(head, capsules);
      container.appendChild(section);
    };
    addSection('已选择', selectedNames, true);
    addSection('未选择', unselected, false);
  }

  function renderLoraUI() {
    const L = gen.lora;
    if (el.genLoraToggle) {
      el.genLoraToggle.setAttribute('aria-expanded', L.open ? 'true' : 'false');
      el.genLoraToggle.disabled = L.loading;
    }
    if (el.genLoraPanel) el.genLoraPanel.hidden = !L.open;
    if (!L.open) return;
    const count = L.entries.length;
    if (L.index >= count) L.index = Math.max(0, count - 1);
    if (L.index < 0) L.index = 0;
    const entry = currentLoraEntry();
    const busy = L.loading || L.saving;
    if (el.genLoraCount) el.genLoraCount.textContent = count ? `${L.index + 1} / ${count}` : '0 / 0';
    if (el.genLoraPrevBtn) el.genLoraPrevBtn.disabled = busy || !entry || L.index <= 0;
    if (el.genLoraNextBtn) el.genLoraNextBtn.disabled = busy || !entry || L.index >= count - 1;
    if (el.genLoraAddBtn) el.genLoraAddBtn.disabled = busy;
    if (el.genLoraPickerBtn) {
      el.genLoraPickerBtn.disabled = busy || !entry;
      el.genLoraPickerBtn.textContent = L.loading
        ? '读取中…'
        : entry && entry.lora
          ? loraDisplayName(entry.lora)
          : '选择 LoRA';
      el.genLoraPickerBtn.classList.toggle('is-empty', !L.loading && (!entry || !entry.lora));
      el.genLoraPickerBtn.title = entry && entry.lora ? entry.lora : '选择 LoRA';
    }
    if (el.genLoraModelInput) {
      el.genLoraModelInput.disabled = busy || !entry;
      if (document.activeElement !== el.genLoraModelInput) {
        el.genLoraModelInput.value = entry ? formatLoraStrength(entry.model) : '';
      }
    }
    if (el.genLoraClipInput) {
      el.genLoraClipInput.disabled = busy || !entry;
      if (document.activeElement !== el.genLoraClipInput) {
        el.genLoraClipInput.value = entry ? formatLoraStrength(entry.clip) : '';
      }
    }
    for (const btn of [
      el.genLoraModelDec,
      el.genLoraModelInc,
      el.genLoraClipDec,
      el.genLoraClipInc,
    ]) {
      if (btn) btn.disabled = busy || !entry;
    }
    if (el.genLoraSaveBtn) el.genLoraSaveBtn.disabled = busy;
    if (el.genLoraResetBtn) el.genLoraResetBtn.disabled = busy || !L.canRestore;
    if (el.genLoraListPanel) el.genLoraListPanel.hidden = !L.listOpen;
    if (L.listOpen) renderLoraList();
  }

  async function loadLoraState() {
    const L = gen.lora;
    const seq = ++L.loadSeq;
    L.loading = true;
    renderLoraUI();
    try {
      const workflowId = el.genWorkflowSelect.value || '';
      const res = await api.comfyLora({ workflowId });
      if (seq !== L.loadSeq) return;
      if (!res || res.ok === false) throw new Error((res && res.error) || '读取 LoRA 设置失败');
      L.mode = res.mode || gen.mode;
      L.workflowId = res.workflowId || workflowId;
      L.workflowName = res.workflowName || '';
      L.loras = Array.isArray(res.loras) ? res.loras.filter((n) => typeof n === 'string') : [];
      L.entries = Array.isArray(res.entries) ? res.entries.map(cloneLoraEntry) : [];
      L.savedEntries = L.entries.map(cloneLoraEntry);
      L.index = 0;
      L.canRestore = res.canRestore === true;
      L.savedCanRestore = L.canRestore;
      L.loading = false;
      renderLoraUI();
    } catch (err) {
      if (seq !== L.loadSeq) return;
      L.loading = false;
      L.entries = [];
      L.loras = [];
      L.canRestore = false;
      L.savedCanRestore = false;
      L.index = 0;
      const msg = errorText(err, '读取 LoRA 设置失败');
      toast(msg, 'error');
      setStatus(msg, 'error');
      renderLoraUI();
    }
  }

  function toggleLoraPanel() {
    const L = gen.lora;
    if (L.loading || L.saving) return;
    L.open = !L.open;
    L.listOpen = false;
    if (!L.open) {
      L.loadSeq += 1;
      L.loading = false;
      L.entries = L.savedEntries.map(cloneLoraEntry);
      L.canRestore = L.savedCanRestore;
      L.index = 0;
      renderLoraUI();
      return;
    }
    renderLoraUI();
    if (!api || typeof api.comfyLora !== 'function') {
      toast('桌面接口不可用，请通过 K-图鉴.exe 启动', 'error');
      L.open = false;
      renderLoraUI();
      return;
    }
    void loadLoraState();
  }

  function addLoraEntry() {
    const L = gen.lora;
    if (L.loading || L.saving) return;
    const at = L.entries.length ? L.index + 1 : 0;
    L.entries.splice(at, 0, { lora: '', model: 1, clip: 1 });
    L.index = at;
    renderLoraUI();
  }

  function pickLora(name) {
    const L = gen.lora;
    if (L.loading || L.saving) return;
    const entry = currentLoraEntry();
    if (!entry) return;
    if (entry.lora !== name) {
      const otherIndex = L.entries.findIndex(
        (item, idx) => idx !== L.index && item && item.lora === name
      );
      if (otherIndex >= 0) {
        const other = L.entries[otherIndex];
        entry.lora = name;
        entry.model = other.model;
        entry.clip = other.clip;
        other.lora = '';
        other.model = 1;
        other.clip = 1;
      } else {
        entry.lora = name;
      }
    }
    L.listOpen = false;
    renderLoraUI();
  }

  function adjustLoraStrength(field, delta) {
    const L = gen.lora;
    if (L.loading || L.saving) return;
    const entry = currentLoraEntry();
    if (!entry) return;
    const cur = Number(entry[field]);
    const base = Number.isFinite(cur) ? cur : 1;
    entry[field] = Math.round((base + delta) * 100) / 100;
    renderLoraUI();
  }

  async function saveLoraSettings() {
    const L = gen.lora;
    if (L.loading || L.saving) return;
    if (!api || typeof api.comfyLoraSave !== 'function') {
      toast('桌面接口不可用，请通过 K-图鉴.exe 启动', 'error');
      return;
    }
    const entries = L.entries
      .filter((item) => item && item.lora)
      .map((item) => ({
        lora: item.lora,
        model: Number(item.model),
        clip: Number(item.clip),
      }));
    L.saving = true;
    renderLoraUI();
    try {
      const res = await api.comfyLoraSave({
        workflowId: el.genWorkflowSelect.value || '',
        entries,
      });
      if (!res || res.ok === false) throw new Error((res && res.error) || '保存 LoRA 设置失败');
      L.entries = Array.isArray(res.entries) ? res.entries.map(cloneLoraEntry) : entries.map(cloneLoraEntry);
      L.savedEntries = L.entries.map(cloneLoraEntry);
      L.index = 0;
      L.canRestore = true;
      L.savedCanRestore = true;
      L.saving = false;
      L.open = false;
      L.listOpen = false;
      renderLoraUI();
      toast('LoRA 设置已保存', 'success');
    } catch (err) {
      L.saving = false;
      const msg = errorText(err, '保存 LoRA 设置失败');
      if (/多个lora串/.test(msg)) {
        L.open = false;
        L.listOpen = false;
      }
      toast(msg, 'error');
      setStatus(msg, 'error');
      renderLoraUI();
    }
  }

  async function resetLoraSettings() {
    const L = gen.lora;
    if (L.loading || L.saving || !L.canRestore) return;
    if (!api || typeof api.comfyLoraReset !== 'function') {
      toast('桌面接口不可用，请通过 K-图鉴.exe 启动', 'error');
      return;
    }
    L.saving = true;
    renderLoraUI();
    try {
      const res = await api.comfyLoraReset({
        workflowId: el.genWorkflowSelect.value || '',
      });
      if (!res || res.ok === false) throw new Error((res && res.error) || '恢复默认 LoRA 设置失败');
      L.entries = Array.isArray(res.entries) ? res.entries.map(cloneLoraEntry) : [];
      L.savedEntries = L.entries.map(cloneLoraEntry);
      L.index = 0;
      L.canRestore = res.canRestore === true;
      L.savedCanRestore = L.canRestore;
      L.saving = false;
      L.listOpen = false;
      renderLoraUI();
      toast('已恢复默认 LoRA 设置', 'success');
    } catch (err) {
      L.saving = false;
      const msg = errorText(err, '恢复默认 LoRA 设置失败');
      toast(msg, 'error');
      setStatus(msg, 'error');
      renderLoraUI();
    }
  }

  /* ───────── 工作流文件夹 / 新建与拖入 ───────── */

  function showWorkflowNameError(message) {
    if (!el.genWorkflowNameError) return;
    el.genWorkflowNameError.textContent = message || '';
    el.genWorkflowNameError.hidden = !message;
  }

  function showWorkflowAlert(message, title = '提示') {
    if (!el.genWorkflowAlertOverlay) {
      toast(message, 'error');
      return;
    }
    if (el.genWorkflowAlertTitle) el.genWorkflowAlertTitle.textContent = title;
    if (el.genWorkflowAlertText) el.genWorkflowAlertText.textContent = message;
    openOverlay(el.genWorkflowAlertOverlay);
    if (el.genWorkflowAlertOk) el.genWorkflowAlertOk.focus();
  }

  function closeWorkflowAlert() {
    if (el.genWorkflowAlertOverlay) closeOverlay(el.genWorkflowAlertOverlay);
  }

  function openWorkflowNameDialog(dialog) {
    const d = gen.workflowDialog;
    d.mode = dialog.mode || '';
    d.fileName = dialog.fileName || '';
    d.content = dialog.content || '';
    d.previousId = dialog.previousId || '';
    if (el.genWorkflowNameTitle) {
      el.genWorkflowNameTitle.textContent = d.mode === 'create' ? '新建工作流' : '导入工作流';
    }
    if (el.genWorkflowNameText) {
      el.genWorkflowNameText.textContent =
        d.mode === 'create'
          ? '输入新建工作流文件夹的名称。'
          : `要导入的工作流文件：${d.fileName}。输入新建工作流文件夹的名称。`;
    }
    if (el.genWorkflowNameInput) el.genWorkflowNameInput.value = '';
    showWorkflowNameError('');
    if (el.genWorkflowNameConfirm) el.genWorkflowNameConfirm.disabled = false;
    openOverlay(el.genWorkflowNameOverlay);
    setTimeout(() => {
      if (el.genWorkflowNameInput) {
        el.genWorkflowNameInput.focus();
        el.genWorkflowNameInput.select();
      }
    }, 0);
  }

  function closeWorkflowNameDialog(cancelled = false) {
    if (!el.genWorkflowNameOverlay) return;
    closeOverlay(el.genWorkflowNameOverlay);
    const d = gen.workflowDialog;
    if (
      cancelled &&
      d.mode === 'create' &&
      d.previousId &&
      el.genWorkflowSelect &&
      [...el.genWorkflowSelect.options].some((opt) => opt.value === d.previousId)
    ) {
      el.genWorkflowSelect.value = d.previousId;
    }
    d.mode = '';
    d.fileName = '';
    d.content = '';
    d.previousId = '';
    showWorkflowNameError('');
  }

  async function submitWorkflowNameDialog() {
    const d = gen.workflowDialog;
    if (!d.mode) return;
    const name = el.genWorkflowNameInput ? el.genWorkflowNameInput.value.trim() : '';
    if (!name) {
      showWorkflowNameError('请输入工作流名称');
      return;
    }
    if (el.genWorkflowNameConfirm) el.genWorkflowNameConfirm.disabled = true;
    try {
      const res =
        d.mode === 'create'
          ? await api.comfyWorkflowCreate({ name })
          : await api.comfyWorkflowImport({
              name,
              fileName: d.fileName,
              content: d.content,
            });
      if (!res || res.ok === false) {
        throw new Error(
          (res && res.error) ||
            (d.mode === 'create' ? '新建工作流失败' : '导入工作流失败')
        );
      }
      const mode = d.mode;
      const label = name;
      const id = res.id || '';
      closeWorkflowNameDialog(false);
      toast(mode === 'create' ? `已新建工作流：${label}` : `已导入工作流：${label}`, 'success');
      try {
        await loadWorkflows({ resetChoices: false, selectId: id });
        updateWorkflowWarning();
        if (gen.lora.open) void loadLoraState();
      } catch (err) {
        toast(errorText(err, '刷新工作流列表失败'), 'error');
      }
      setStatus(
        mode === 'create'
          ? '工作流已新建，可在该文件夹中放入工作流文件'
          : '工作流已导入',
        'success'
      );
    } catch (err) {
      if (el.genWorkflowNameConfirm) el.genWorkflowNameConfirm.disabled = false;
      showWorkflowNameError(
        errorText(err, d.mode === 'create' ? '新建工作流失败' : '导入工作流失败')
      );
    }
  }

  function handleWorkflowSelectChange() {
    const value = el.genWorkflowSelect.value;
    if (value === NEW_WORKFLOW_VALUE) {
      const prev =
        gen.lastWorkflowId || (gen.workflows[0] && gen.workflows[0].id) || '';
      if (
        prev &&
        [...el.genWorkflowSelect.options].some((opt) => opt.value === prev)
      ) {
        el.genWorkflowSelect.value = prev;
      }
      openWorkflowNameDialog({ mode: 'create', previousId: prev });
      return;
    }
    gen.lastWorkflowId = value;
    updateWorkflowWarning();
    if (gen.lora.open) {
      gen.lora.listOpen = false;
      void loadLoraState();
    }
  }

  function entryFile(entry) {
    return new Promise((resolve, reject) => entry.file(resolve, reject));
  }

  function readAllDirEntries(reader) {
    return new Promise((resolve, reject) => {
      const out = [];
      const read = () => {
        reader.readEntries(
          (batch) => {
            if (!batch.length) {
              resolve(out);
              return;
            }
            out.push(...batch);
            read();
          },
          reject
        );
      };
      read();
    });
  }

  async function collectEntryJson(entry, depth) {
    if (!entry) return [];
    if (entry.isFile) {
      if (!/\.json$/i.test(entry.name)) return [];
      const file = await entryFile(entry);
      return [{ fileName: entry.name, content: await file.text() }];
    }
    if (!entry.isDirectory || depth > 4) return [];
    const skip = new Set([
      'loras',
      'diffusion_models',
      'text_encoders',
      'vae',
      '.git',
      'comfyui',
      'models',
      '__pycache__',
    ]);
    if (skip.has(String(entry.name || '').toLowerCase())) return [];
    const children = await readAllDirEntries(entry.createReader());
    const workflowDir = children.find(
      (child) => child.isDirectory && child.name.toLowerCase() === 'workflow'
    );
    if (workflowDir) {
      const wfChildren = await readAllDirEntries(workflowDir.createReader());
      const found = [];
      for (const child of wfChildren) {
        if (!child.isFile || !/\.json$/i.test(child.name)) continue;
        const file = await entryFile(child);
        found.push({ fileName: child.name, content: await file.text() });
      }
      if (found.length) return found;
    }
    let found = [];
    for (const child of children) {
      if (child.isFile && /\.json$/i.test(child.name)) {
        const file = await entryFile(child);
        found.push({ fileName: child.name, content: await file.text() });
      } else if (child.isDirectory) {
        found = found.concat(await collectEntryJson(child, depth + 1));
      }
    }
    return found;
  }

  async function collectDropWorkflowJson(dataTransfer) {
    const items = dataTransfer && dataTransfer.items ? Array.from(dataTransfer.items) : [];
    const entries = [];
    for (const item of items) {
      if (item.kind && item.kind !== 'file') continue;
      const entry =
        typeof item.webkitGetAsEntry === 'function' ? item.webkitGetAsEntry() : null;
      if (entry) entries.push(entry);
    }
    const out = [];
    if (entries.length) {
      for (const entry of entries) {
        out.push(...(await collectEntryJson(entry, 0)));
      }
      return out;
    }
    const files = dataTransfer && dataTransfer.files ? Array.from(dataTransfer.files) : [];
    for (const file of files) {
      if (/\.json$/i.test(file.name)) {
        out.push({ fileName: file.name, content: await file.text() });
      }
    }
    return out;
  }

  async function handleWorkflowDrop(e) {
    e.preventDefault();
    e.stopPropagation();
    if (el.genOverlay) el.genOverlay.classList.remove('is-drop-target');
    if (!gen.open) return;
    if (gen.mode !== 'builtin') {
      toast('外部模式请使用外部 ComfyUI 管理工作流', 'error');
      return;
    }
    try {
      setStatus('正在检查工作流文件…');
      const files = await collectDropWorkflowJson(e.dataTransfer);
      if (!files.length) {
        setStatus('');
        showWorkflowAlert('请拖入工作流文件（.json）或包含工作流文件的文件夹。');
        return;
      }
      if (files.length > 1) {
        setStatus('');
        showWorkflowAlert('拖入的文件夹里有多个工作流文件，请只保留一个');
        return;
      }
      const file = files[0];
      const res = await api.comfyWorkflowCheck({ content: file.content });
      if (!res || res.ok === false) {
        throw new Error((res && res.error) || '检测工作流失败');
      }
      if (!res.valid) {
        const msg = res.error || '工作流文件不是有效的 ComfyUI 工作流';
        setStatus('');
        showWorkflowAlert(/未包含节点/.test(msg) ? WORKFLOW_UNSUPPORTED_MESSAGE : msg);
        return;
      }
      if (Array.isArray(res.unknownNodes) && res.unknownNodes.length) {
        setStatus('');
        showWorkflowAlert(WORKFLOW_UNSUPPORTED_MESSAGE);
        return;
      }
      setStatus('');
      openWorkflowNameDialog({ mode: 'import', fileName: file.fileName, content: file.content });
    } catch (err) {
      const msg = errorText(err, '读取工作流失败');
      setStatus(msg, 'error');
      toast(msg, 'error');
    }
  }

  function resolutionTierForKey(sizeKey) {
    if (!sizeKey) return '';
    for (const ratio of gen.ratios) {
      const size = (ratio.sizes || []).find((item) => item.key === sizeKey);
      if (size && size.tier) return size.tier;
    }
    return '';
  }

  function fillSizes(ratioId, preferredKey, fallbackKey) {
    const ratio = gen.ratios.find((r) => r.id === ratioId) || gen.ratios[0];
    el.genSizeSelect.replaceChildren();
    const sizes = (ratio && ratio.sizes) || [];
    for (const size of sizes) {
      const opt = document.createElement('option');
      opt.value = size.key;
      opt.textContent = `${size.width} × ${size.height}`;
      el.genSizeSelect.appendChild(opt);
    }
    const keys = sizes.map((s) => s.key);
    let pick = '';
    if (preferredKey && keys.includes(preferredKey)) {
      pick = preferredKey;
    } else {
      const tier = resolutionTierForKey(preferredKey || fallbackKey);
      const matched = tier ? sizes.find((size) => size.tier === tier) : null;
      if (matched) {
        pick = matched.key;
      } else {
        const fallbackSize = sizes.find((size) => size.tier === '1080P') || sizes[0];
        pick = fallbackSize ? fallbackSize.key : '';
      }
    }
    el.genSizeSelect.value = pick;
  }

  function fillRatios(ratios, defaultRatio, defaultSize, resetChoices) {
    if (Array.isArray(ratios) && ratios.length) gen.ratios = ratios;
    const prevRatio = el.genRatioSelect.value;
    const prevSize = el.genSizeSelect.value;
    el.genRatioSelect.replaceChildren();
    for (const ratio of gen.ratios) {
      const opt = document.createElement('option');
      opt.value = ratio.id;
      opt.textContent = ratio.label;
      el.genRatioSelect.appendChild(opt);
    }
    const ratioIds = gen.ratios.map((r) => r.id);
    const pickRatio =
      !resetChoices && ratioIds.includes(prevRatio)
        ? prevRatio
        : ratioIds.includes(defaultRatio)
          ? defaultRatio
          : ratioIds[0] || '';
    el.genRatioSelect.value = pickRatio;
    fillSizes(pickRatio, !resetChoices && prevRatio === pickRatio ? prevSize : defaultSize);
    gen.ratiosFilled = true;
  }

  function fillWorkflows(workflows, defaultId, resetChoices) {
    const prev = el.genWorkflowSelect.value;
    el.genWorkflowSelect.replaceChildren();
    for (const wf of workflows) {
      const opt = document.createElement('option');
      opt.value = wf.id;
      opt.textContent = wf.name || wf.id;
      el.genWorkflowSelect.appendChild(opt);
    }
    if (gen.mode === 'builtin') {
      const opt = document.createElement('option');
      opt.value = NEW_WORKFLOW_VALUE;
      opt.textContent = '新建工作流';
      el.genWorkflowSelect.appendChild(opt);
    }
    const ids = workflows.map((w) => w.id);
    const pick =
      !resetChoices && ids.includes(prev)
        ? prev
        : ids.includes(defaultId)
          ? defaultId
          : ids[0] || '';
    el.genWorkflowSelect.value = pick;
    if (pick) gen.lastWorkflowId = pick;
  }

  function aiStatusFromResult(res) {
    if (!res || res.ok === false) return null;
    return res.ai || res;
  }

  function aiActiveProvider(status) {
    const s = status || gen.ai;
    if (!s) return null;
    const providers = Array.isArray(s.providers) ? s.providers : [];
    if (!providers.length) return null;
    const id = s.selectedProviderId || s.provider || s.activeProviderId || '';
    return (
      providers.find((p) => p && p.id === id) ||
      providers.find((p) => p && p.active) ||
      providers[0] ||
      null
    );
  }

  function aiProvidersWithModels() {
    const s = gen.ai;
    return (s && Array.isArray(s.providers) ? s.providers : []).filter(
      (p) => p && Array.isArray(p.models) && p.models.length > 0
    );
  }

  function selectedAiModel() {
    const s = gen.ai;
    const provider = aiActiveProvider(s);
    if (!provider) return null;
    const models = Array.isArray(provider.models) ? provider.models : [];
    return (
      models.find((m) => m && m.id === provider.selectedModel) ||
      models.find((m) => m && m.id === s.selectedModel) ||
      null
    );
  }

  function effortOptionEnabled(effort) {
    if (effort === 'Off') return true;
    const model = selectedAiModel();
    if (!model) return false;
    // 接口没有返回模型的能力元数据时，也允许选择全部强度；
    // 具体映射交由主进程按接口返回的 supported_levels 做兼容。
    return true;
  }

  function closeModelMenu() {
    gen.modelMenuOpen = false;
    if (el.genModelMenu) el.genModelMenu.hidden = true;
    if (el.genModelBtn) el.genModelBtn.setAttribute('aria-expanded', 'false');
  }

  function positionEffortIndicator(effort) {
    if (!el.genEffortBar || !el.genEffortIndicator) return;
    const target = effort || (gen.ai && gen.ai.effort) || 'High';
    const btn = el.genEffortBar.querySelector(`button[data-effort="${target}"]`);
    if (!btn) return;
    const barRect = el.genEffortBar.getBoundingClientRect();
    const btnRect = btn.getBoundingClientRect();
    if (!btnRect.width) return;
    const first = !el.genEffortIndicator.style.width;
    if (first) el.genEffortIndicator.style.transition = 'none';
    el.genEffortIndicator.style.width = `${btnRect.width}px`;
    el.genEffortIndicator.style.transform = `translateX(${btnRect.left - barRect.left}px)`;
    if (first) {
      requestAnimationFrame(() => {
        el.genEffortIndicator.style.transition = '';
      });
    }
  }

  function updateAiControls() {
    if (!el.genModelBtn) return;
    const s = gen.ai;
    const conf = !!(s && s.configured);
    const model = selectedAiModel();
    const provider = aiActiveProvider(s);
    const providerModels = aiProvidersWithModels();
    el.genModelBtn.textContent =
      conf && model
        ? providerModels.length > 1 && provider
          ? `${provider.name || provider.id} · ${model.name || model.id}`
          : model.name || model.id
        : conf
          ? '未选择模型'
          : '选择模型';
    el.genModelBtn.title = conf
      ? '选择用于优化和生成提示词的 AI 模型'
      : '请先在 设置 → 供应商 中添加供应商并保存 API Key';
    el.genModelBtn.disabled = gen.optimizing || gen.aiLoading;
    const buttons = el.genEffortBar ? el.genEffortBar.querySelectorAll('button[data-effort]') : [];
    for (const btn of buttons) {
      const effort = btn.dataset.effort;
      const enabled = !!model && effortOptionEnabled(effort);
      btn.disabled = !enabled || gen.optimizing;
      btn.setAttribute('aria-checked', s && s.effort === effort ? 'true' : 'false');
    }
    positionEffortIndicator(s && s.effort);
    const aiBusy = gen.optimizing || gen.suggesting;
    if (el.genOptimizeBtn) el.genOptimizeBtn.disabled = aiBusy;
    if (el.genGeneratePromptBtn) el.genGeneratePromptBtn.disabled = aiBusy;
    if (el.genSuggestBtn) el.genSuggestBtn.disabled = aiBusy;
    updatePromptUndoButton();
    updateAiMeta();
  }

  function formatBalanceAmount(entry) {
    const symbols = { CNY: '¥', USD: '$' };
    const currency = String((entry && entry.currency) || '');
    const num = Number(entry && entry.total);
    const amount = Number.isFinite(num) ? num.toFixed(2) : String((entry && entry.total) || '0');
    const symbol = symbols[currency] || (currency ? currency + ' ' : '');
    return symbol + amount;
  }

  function updateAiMeta() {
    const active = (gen.ai && gen.ai.name) || (aiActiveProvider(gen.ai) && aiActiveProvider(gen.ai).name) || 'AI 供应商';
    if (el.genAiBalance) {
      const s = gen.ai;
      if (!s || !s.configured) {
        el.genAiBalance.textContent = '余额 —';
        el.genAiBalance.title = '配置供应商 API Key 后显示账户余额（目前 DeepSeek 支持余额查询）';
      } else if (gen.aiBalanceLoading) {
        el.genAiBalance.textContent = '余额 查询中…';
        el.genAiBalance.title = `正在查询 ${active} 账户余额`;
      } else if (gen.aiBalanceError) {
        el.genAiBalance.textContent = '余额 —';
        el.genAiBalance.title = '余额查询失败：' + gen.aiBalanceError;
      } else if (gen.aiBalance && gen.aiBalance.supported === false) {
        el.genAiBalance.textContent = '余额 不支持';
        el.genAiBalance.title = `${active} 没有提供余额查询接口`;
      } else if (gen.aiBalance && Array.isArray(gen.aiBalance.balances) && gen.aiBalance.balances.length) {
        const infos = gen.aiBalance.balances;
        el.genAiBalance.textContent =
          '余额 ' + infos.map(formatBalanceAmount).join(' / ');
        el.genAiBalance.title =
          infos
            .map(
              (b) =>
                `${b.currency} 总余额 ${b.total}（赠送 ${b.granted} / 充值 ${b.toppedUp}）`
            )
            .join('\n') + (gen.aiBalance.available ? '' : '\n账户当前不可用');
      } else {
        el.genAiBalance.textContent = '余额 —';
        el.genAiBalance.title = '未获取到余额信息';
      }
    }
    if (el.genAiTokens) {
      const u = gen.lastTokenUsage;
      if (u) {
        el.genAiTokens.textContent = `本次 ${u.totalTokens} tokens`;
        const parts = [`输入 ${u.promptTokens}`, `输出 ${u.completionTokens}`];
        if (u.reasoningTokens) parts.push(`其中思考 ${u.reasoningTokens}`);
        if (u.promptCacheHitTokens) parts.push(`缓存命中 ${u.promptCacheHitTokens}`);
        el.genAiTokens.title = '本次 AI 处理提示词 Token 消耗：' + parts.join(' · ');
      } else {
        el.genAiTokens.textContent = '本次 — tokens';
        el.genAiTokens.title = '点击“一键优化”或“一键生成”后显示本次消耗的 Token 数量';
      }
    }
  }

  function recordTokenUsage(usage) {
    gen.lastTokenUsage =
      usage && typeof usage === 'object'
        ? {
            promptTokens: Number(usage.promptTokens) || 0,
            completionTokens: Number(usage.completionTokens) || 0,
            totalTokens: Number(usage.totalTokens) || 0,
            promptCacheHitTokens: Number(usage.promptCacheHitTokens) || 0,
            promptCacheMissTokens: Number(usage.promptCacheMissTokens) || 0,
            reasoningTokens: Number(usage.reasoningTokens) || 0,
          }
        : null;
  }

  async function refreshAiBalance() {
    if (!api || !api.aiBalance) return;
    const s = gen.ai;
    if (!s || !s.configured) {
      gen.aiBalance = null;
      gen.aiBalanceError = '';
      gen.aiBalanceLoading = false;
      updateAiMeta();
      return;
    }
    gen.aiBalanceLoading = true;
    gen.aiBalanceError = '';
    updateAiMeta();
    try {
      const res = await api.aiBalance();
      if (!res || res.ok === false) throw new Error((res && res.error) || '余额查询失败');
      gen.aiBalance = {
        supported: res.supported !== false,
        available: res.available !== false,
        balances: Array.isArray(res.balances) ? res.balances : [],
      };
    } catch (err) {
      gen.aiBalance = null;
      gen.aiBalanceError = errorText(err, '余额查询失败');
    } finally {
      gen.aiBalanceLoading = false;
      updateAiMeta();
    }
  }

  function renderModelMenu() {
    if (!el.genModelMenu) return;
    el.genModelMenu.replaceChildren();
    const s = gen.ai;
    const providers = aiProvidersWithModels();
    if (!s || !providers.length) {
      const p = document.createElement('p');
      p.className = 'gen-model-empty';
      p.textContent = '请先在 设置 → 供应商 中添加供应商并保存 API Key';
      el.genModelMenu.appendChild(p);
      return;
    }
    const active = aiActiveProvider(s);
    for (const provider of providers) {
      const head = document.createElement('div');
      head.className = 'gen-model-provider';
      head.textContent = provider.name || provider.id;
      el.genModelMenu.appendChild(head);
      for (const model of provider.models) {
        const btn = document.createElement('button');
        const selected =
          !!active &&
          provider.id === active.id &&
          model.id === (provider.selectedModel || s.selectedModel);
        btn.type = 'button';
        btn.className = 'gen-model-item' + (selected ? ' selected' : '');
        btn.dataset.providerId = provider.id;
        btn.dataset.modelId = model.id;
        btn.setAttribute('role', 'option');
        btn.setAttribute('aria-selected', selected ? 'true' : 'false');
        btn.textContent = model.name || model.id;
        btn.title = `${provider.name || provider.id} / ${model.id}`;
        btn.addEventListener('click', () => {
          void selectAiModel(provider.id, model.id);
        });
        el.genModelMenu.appendChild(btn);
      }
    }
  }

  function toggleModelMenu() {
    if (!el.genModelMenu) return;
    gen.modelMenuOpen = !gen.modelMenuOpen;
    if (gen.modelMenuOpen) {
      renderModelMenu();
      el.genModelMenu.hidden = false;
    } else {
      el.genModelMenu.hidden = true;
    }
    if (el.genModelBtn) el.genModelBtn.setAttribute('aria-expanded', gen.modelMenuOpen ? 'true' : 'false');
  }

  async function ensureValidAiEffort() {
    const s = gen.ai;
    if (!s || !s.selectedModel || gen.aiAdjusting) return;
    const current = EFFORTS.includes(s.effort) ? s.effort : 'High';
    if (effortOptionEnabled(current)) return;
    const fallback = ['Max', 'High', 'Low'].find((e) => effortOptionEnabled(e)) || 'Off';
    gen.aiAdjusting = true;
    try {
      const res = await api.aiOptions({ effort: fallback });
      const st = aiStatusFromResult(res);
      if (res && res.ok && st && typeof st === 'object') gen.ai = st;
    } catch {
      /* 优化时后端会按模型能力兜底裁剪 */
    } finally {
      gen.aiAdjusting = false;
    }
  }

  async function refreshAiStatus() {
    if (!api || !api.aiStatus) return;
    gen.aiLoading = true;
    updateAiControls();
    try {
      const st = aiStatusFromResult(await api.aiStatus());
      gen.ai = st && typeof st === 'object' ? st : null;
    } catch {
      gen.ai = null;
    } finally {
      gen.aiLoading = false;
    }
    await ensureValidAiEffort();
    if (gen.modelMenuOpen) renderModelMenu();
    updateAiControls();
    void refreshAiBalance();
  }

  async function selectAiModel(providerId, modelId) {
    if (gen.optimizing || !providerId || !modelId) return;
    closeModelMenu();
    const current = gen.ai;
    const provider = current && Array.isArray(current.providers)
      ? current.providers.find((p) => p && p.id === providerId) || null
      : null;
    if (provider && current.selectedProviderId === provider.id && provider.selectedModel === modelId) return;
    try {
      const res = await api.aiOptions({ providerId, model: modelId });
      const st = aiStatusFromResult(res);
      if (!res || !res.ok || !st) throw new Error((res && res.error) || '切换模型失败');
      gen.ai = st;
      await ensureValidAiEffort();
      if (gen.modelMenuOpen) renderModelMenu();
      updateAiControls();
      const model = selectedAiModel();
      const active = aiActiveProvider(st);
      const display = model ? model.name || model.id : modelId;
      toast(
        aiProvidersWithModels().length > 1 && active
          ? `已切换模型：${active.name || active.id} / ${display}`
          : '已切换模型：' + display
      );
    } catch (err) {
      const msg = errorText(err, '切换模型失败');
      setStatus(msg, 'error');
      toast(msg, 'error');
    }
  }

  async function changeAiEffort(effort) {
    if (gen.optimizing || !EFFORTS.includes(effort)) return;
    if (effort !== 'Off' && !effortOptionEnabled(effort)) return;
    const prevEffort = gen.ai && gen.ai.effort;
    if (gen.ai && gen.ai.effort !== effort) {
      gen.ai = { ...gen.ai, effort };
    }
    updateAiControls();
    const seq = (gen.effortSeq = (gen.effortSeq || 0) + 1);
    try {
      const res = await api.aiOptions({ effort });
      const st = aiStatusFromResult(res);
      if (!res || !res.ok || !st) throw new Error((res && res.error) || '设置思考强度失败');
      if (seq !== gen.effortSeq) return;
      gen.ai = st;
      updateAiControls();
    } catch (err) {
      if (seq !== gen.effortSeq) return;
      if (gen.ai && prevEffort) {
        gen.ai = { ...gen.ai, effort: prevEffort };
        updateAiControls();
      }
      const msg = errorText(err, '设置思考强度失败');
      setStatus(msg, 'error');
      toast(msg, 'error');
    }
  }

  async function optimizePromptNow() {
    if (gen.optimizing) return;
    const positive = el.genPositiveInput.value.trim();
    const negative = el.genNegativeInput.value.trim();
    if (!positive) {
      const msg = '请先输入正面提示词，再点击“一键优化”';
      setStatus(msg, 'error');
      toast(msg, 'error');
      return;
    }
    if (!api || !api.aiOptimize) {
      const msg = 'AI 优化接口不可用';
      setStatus(msg, 'error');
      toast(msg, 'error');
      return;
    }
    const s = gen.ai;
    if (!s || !s.configured) {
      const msg = '请先在 设置 → 供应商 中添加供应商并保存 API Key';
      setStatus(msg, 'error');
      toast(msg, 'error');
      return;
    }
    gen.optimizing = true;
    updateButtons();
    updateAiControls();
    const providerName = (aiActiveProvider(s) && aiActiveProvider(s).name) || s.name || 'AI';
    setStatus(`正在用 ${providerName} 优化提示词…`);
    try {
      const res = await api.aiOptimize({ positivePrompt: positive, negativePrompt: negative });
      if (!res || !res.ok) throw new Error((res && res.error) || '优化提示词失败');
      const outPositive = String(res.positive || '').trim();
      const outNegative = String(res.negative || '').trim();
      if (outPositive || (negative && outNegative)) {
        const before = currentPromptSnapshot();
        if (outPositive) el.genPositiveInput.value = outPositive;
        if (negative && outNegative) el.genNegativeInput.value = outNegative;
        pushPromptHistory(before);
      }
      recordTokenUsage(res.usage);
      const model = selectedAiModel();
      const usedProvider = res.providerName || providerName;
      const label = [usedProvider, model ? model.name || model.id : '', res.effort || s.effort]
        .filter(Boolean)
        .join(' · ');
      setStatus(
        '提示词已优化' + (label ? `（${label}）` : ''),
        'success'
      );
      toast('提示词已优化');
      updateAiMeta();
      void refreshAiBalance();
    } catch (err) {
      const msg = errorText(err, '优化提示词失败');
      setStatus('优化提示词失败：' + msg, 'error');
      toast('优化提示词失败：' + msg, 'error');
    } finally {
      gen.optimizing = false;
      updateButtons();
      updateAiControls();
    }
  }

  async function collectWorkflowContextForAi() {
    const wf = currentWorkflow();
    if (!wf) return null;
    const source = wf.modelContext && typeof wf.modelContext === 'object' ? wf.modelContext : {};
    const ctx = {
      name: wf.name || '',
      diffusionModels: Array.isArray(source.diffusionModels) ? source.diffusionModels.slice() : [],
      textEncoders: Array.isArray(source.textEncoders) ? source.textEncoders.slice() : [],
      vaes: Array.isArray(source.vaes) ? source.vaes.slice() : [],
      loras: Array.isArray(source.loras) ? source.loras.map((item) => ({ ...item })) : [],
    };
    if (!wf.error && api && typeof api.comfyLora === 'function') {
      try {
        const res = await api.comfyLora({ workflowId: wf.id });
        if (res && Array.isArray(res.entries)) {
          ctx.loras = res.entries
            .filter((item) => item && item.lora)
            .map((item) => ({
              lora: String(item.lora),
              model: Number(item.model),
              clip: Number(item.clip),
            }));
        }
      } catch {
        /* 使用工作流文件里的 LoRA 信息作为回退 */
      }
    }
    return ctx;
  }

  async function generatePromptNow() {
    if (gen.optimizing) return;
    const keywords = el.genPositiveInput.value.trim();
    const negativeKeywords = el.genNegativeInput.value.trim();
    const imagePaths = firstReferenceImagePathsForAi();
    if (!api || !api.aiGeneratePrompt) {
      const msg = 'AI 生成接口不可用';
      setStatus(msg, 'error');
      toast(msg, 'error');
      return;
    }
    const s = gen.ai;
    if (!s || !s.configured) {
      const msg = '请先在 设置 → 供应商 中添加供应商并保存 API Key';
      setStatus(msg, 'error');
      toast(msg, 'error');
      return;
    }
    gen.optimizing = true;
    updateButtons();
    updateAiControls();
    const providerName = (aiActiveProvider(s) && aiActiveProvider(s).name) || s.name || 'AI';
    setStatus(
      imagePaths.length > 0
        ? `正在用 ${providerName} 分析参考图并生成提示词…`
        : `正在用 ${providerName} 生成提示词…`
    );
    try {
      const workflowContext = await collectWorkflowContextForAi();
      const res = await api.aiGeneratePrompt({
        positivePrompt: keywords,
        negativePrompt: negativeKeywords,
        imagePaths,
        workflowContext,
      });
      if (!res || !res.ok) throw new Error((res && res.error) || '生成提示词失败');
      const outPositive = String(res.positive || '').trim();
      const outNegative = String(res.negative || '').trim();
      if (!outPositive) throw new Error('AI 没有返回提示词，请重试');
      const before = currentPromptSnapshot();
      el.genPositiveInput.value = outPositive;
      if (negativeKeywords && outNegative) el.genNegativeInput.value = outNegative;
      pushPromptHistory(before);
      recordTokenUsage(res.usage);
      const model = selectedAiModel();
      const usedProvider = res.providerName || providerName;
      const label = [usedProvider, model ? model.name || model.id : '', res.effort || s.effort]
        .filter(Boolean)
        .join(' · ');
      const doneText = imagePaths.length > 0 ? '已根据参考图生成提示词' : '提示词已生成';
      setStatus(doneText + (label ? `（${label}）` : ''), 'success');
      toast(doneText);
      updateAiMeta();
      void refreshAiBalance();
    } catch (err) {
      const msg = errorText(err, '生成提示词失败');
      setStatus('生成提示词失败：' + msg, 'error');
      toast('生成提示词失败：' + msg, 'error');
    } finally {
      gen.optimizing = false;
      updateButtons();
      updateAiControls();
    }
  }

  function openSuggestDialog() {
    if (!gen.open || gen.optimizing || gen.suggesting) return;
    if (!el.genPositiveInput || !el.genPositiveInput.value.trim()) {
      const msg = '请先输入或生成提示词，再填写修改建议';
      setStatus(msg, 'error');
      toast(msg, 'error');
      return;
    }
    const s = gen.ai;
    if (!s || !s.configured) {
      const msg = '请先在 设置 → 供应商 中添加供应商并保存 API Key';
      setStatus(msg, 'error');
      toast(msg, 'error');
      return;
    }
    gen.suggestOpen = true;
    if (el.genSuggestInput) el.genSuggestInput.value = '';
    if (el.genSuggestStatus) el.genSuggestStatus.textContent = '';
    if (el.genSuggestOverlay) openOverlay(el.genSuggestOverlay);
    setTimeout(() => {
      try {
        if (el.genSuggestInput) el.genSuggestInput.focus();
      } catch {
        /* ignore */
      }
    }, 60);
    updateButtons();
  }

  function closeSuggestDialog(force = false) {
    if (gen.suggesting && !force) return;
    gen.suggestOpen = false;
    if (el.genSuggestOverlay) closeOverlay(el.genSuggestOverlay);
    if (el.genSuggestStatus) el.genSuggestStatus.textContent = '';
  }

  async function confirmSuggestNow() {
    if (gen.suggesting || gen.optimizing) return;
    const positive = el.genPositiveInput.value.trim();
    const negative = el.genNegativeInput.value.trim();
    const suggestion = el.genSuggestInput ? el.genSuggestInput.value.trim() : '';
    if (!positive) {
      if (el.genSuggestStatus) el.genSuggestStatus.textContent = '请先输入或生成提示词';
      return;
    }
    if (!suggestion) {
      if (el.genSuggestStatus) el.genSuggestStatus.textContent = '请输入具体的修改建议';
      try {
        if (el.genSuggestInput) el.genSuggestInput.focus();
      } catch {
        /* ignore */
      }
      return;
    }
    const s = gen.ai;
    if (!s || !s.configured) {
      const msg = '请先在 设置 → 供应商 中添加供应商并保存 API Key';
      if (el.genSuggestStatus) el.genSuggestStatus.textContent = msg;
      setStatus(msg, 'error');
      toast(msg, 'error');
      return;
    }
    if (!api || !api.aiRevisePrompt) {
      const msg = 'AI 修改建议接口不可用';
      if (el.genSuggestStatus) el.genSuggestStatus.textContent = msg;
      setStatus(msg, 'error');
      toast(msg, 'error');
      return;
    }
    gen.suggesting = true;
    gen.optimizing = true;
    if (el.genSuggestStatus) el.genSuggestStatus.textContent = '正在按建议修改…';
    updateButtons();
    updateAiControls();
    const providerName = (aiActiveProvider(s) && aiActiveProvider(s).name) || s.name || 'AI';
    setStatus(`正在用 ${providerName} 按建议修改提示词…`);
    try {
      const res = await api.aiRevisePrompt({
        positivePrompt: positive,
        negativePrompt: negative,
        suggestion,
      });
      if (!res || !res.ok) throw new Error((res && res.error) || '按建议修改提示词失败');
      const outPositive = String(res.positive || '').trim();
      const outNegative = String(res.negative || '').trim();
      if (!outPositive) throw new Error('AI 没有返回修改后的提示词，请重试');
      const before = currentPromptSnapshot();
      el.genPositiveInput.value = outPositive;
      el.genNegativeInput.value = outNegative;
      pushPromptHistory(before);
      recordTokenUsage(res.usage);
      const model = selectedAiModel();
      const label = [res.providerName || providerName, model ? model.name || model.id : '', res.effort || s.effort]
        .filter(Boolean)
        .join(' · ');
      setStatus('已按建议修改提示词' + (label ? `（${label}）` : ''), 'success');
      toast('已按建议修改提示词');
      if (el.genSuggestStatus) el.genSuggestStatus.textContent = '';
      gen.suggesting = false;
      gen.optimizing = false;
      closeSuggestDialog(true);
      updateAiMeta();
      void refreshAiBalance();
    } catch (err) {
      const msg = errorText(err, '按建议修改提示词失败');
      if (el.genSuggestStatus) el.genSuggestStatus.textContent = msg;
      setStatus('按建议修改提示词失败：' + msg, 'error');
      toast('按建议修改提示词失败：' + msg, 'error');
    } finally {
      gen.suggesting = false;
      gen.optimizing = false;
      updateButtons();
      updateAiControls();
    }
  }

  async function stopWorkflowNow() {
    if (isBusy() || gen.stopping) return;
    if (!api || !api.comfyStop) {
      const msg = '关闭 ComfyUI 接口不可用';
      setStatus(msg, 'error');
      toast(msg, 'error');
      return;
    }
    gen.stopping = true;
    updateButtons();
    setInstanceText('正在关闭 ComfyUI…');
    setStatus('正在关闭 ComfyUI 工作流…');
    try {
      const res = await api.comfyStop();
      if (!res || !res.ok) throw new Error((res && res.error) || '关闭 ComfyUI 失败');
      gen.stopping = false;
      gen.connected = false;
      gen.workflows = [];
      fillWorkflows([], '', true);
      updateWorkflowWarning();
      const stopped = res.stopped !== false;
      const label = gen.mode === 'builtin' ? '内置 ComfyUI' : '外部 ComfyUI';
      setStatus(stopped ? `已关闭${label}，内存已释放` : `${label}当前未在运行`);
      toast(stopped ? `已关闭${label}` : `${label}当前未在运行`);
      await refreshStatus();
      await ensureConnected(false, true, false);
    } catch (err) {
      const msg = errorText(err, '关闭 ComfyUI 失败');
      setStatus('关闭 ComfyUI 失败：' + msg, 'error');
      toast('关闭 ComfyUI 失败：' + msg, 'error');
      await refreshStatus();
    } finally {
      gen.stopping = false;
      updateButtons();
    }
  }

  function updateButtons() {
    const generating = gen.generating;
    const preparing = gen.preparing;
    const noWorkflow = !gen.connected || gen.workflows.length === 0;
    const backgroundRunning = (generating || preparing || gen.continuous) && !gen.open;
    if (el.openGenBtn) {
      el.openGenBtn.classList.toggle('gen-running', backgroundRunning);
      el.openGenBtn.title = backgroundRunning ? '生图正在后台进行，点击返回生图页面' : '生图';
      el.openGenBtn.setAttribute('aria-label', backgroundRunning ? '生图（后台进行中）' : '生图');
    }
    el.genGenerateBtn.disabled = generating || preparing || noWorkflow || gen.continuous;
    el.genGenerateBtn.textContent = generating ? '生成中…' : '生成';
    if (el.genContinuousBtn) {
      el.genContinuousBtn.disabled =
        preparing || noWorkflow || gen.continuousStopping;
      el.genContinuousBtn.textContent = gen.continuous
        ? gen.continuousStopping
          ? '正在结束…'
          : '结束生成'
        : '连续生成';
    }
    el.genCancelBtn.hidden = !generating;
    el.genReconnectBtn.disabled =
      generating || preparing || gen.continuous || gen.stopping;
    el.genReconnectBtn.dataset.connState = preparing || gen.stopping
      ? 'starting'
      : gen.connected
        ? 'on'
        : 'off';
    if (el.genReconnectLabel) {
      el.genReconnectLabel.textContent = preparing
        ? '正在启动…'
        : gen.stopping
          ? '正在关闭…'
          : gen.connected
            ? '关闭工作流'
            : '启动 / 连接';
    }
    el.genReconnectBtn.title = preparing
      ? '正在启动 ComfyUI…'
      : gen.stopping
        ? '正在关闭 ComfyUI…'
        : gen.connected
          ? '关闭当前 ComfyUI 工作流以释放内存'
          : gen.mode === 'builtin'
            ? '启动内置 ComfyUI'
            : '检测并连接外部 ComfyUI';
    el.genReloadWorkflowsBtn.disabled = generating || preparing || gen.continuous || !gen.connected;
    el.genWorkflowSelect.disabled = generating || preparing || gen.workflows.length === 0;
    el.genRatioSelect.disabled = generating || preparing;
    el.genSizeSelect.disabled = generating || preparing;
    const refBusy = generating || preparing || gen.continuous;
    syncRefAvailability();
    if (el.genRefFileInput) el.genRefFileInput.disabled = refBusy;
    for (let i = 0; i < 2; i += 1) {
      if (el[`genRefPick${i}`]) el[`genRefPick${i}`].disabled = refBusy || !isRefSlotUsable(i);
      if (el[`genRefRemove${i}`]) el[`genRefRemove${i}`].disabled = refBusy;
    }

    const item = currentItem();
    el.genSaveGalleryBtn.textContent =
      item && item.savedGallery ? '已保存到画廊' : '添加到画廊';
    el.genSaveGalleryBtn.title =
      item && item.savedGallery
        ? '这张图已在画廊中，再次点击可从画廊删除'
        : '把这张图添加到画廊';
    el.genSaveGalleryBtn.disabled =
      !item || gen.savingGallery || gen.addingCase;
    el.genToCaseBtn.textContent = item && item.caseAdded ? '已添加到案例' : '添加案例';
    el.genToCaseBtn.title =
      item && item.caseAdded
        ? '这张图已在案例中，仍可再次添加到新案例或已有案例'
        : '把这张生成图添加到新案例或已有案例';
    el.genToCaseBtn.disabled = !item || gen.addingCase;
    el.genDeleteBtn.disabled =
      !item || gen.deleting || gen.clearing || gen.addingCase || gen.savingGallery;
    el.genDeleteAllBtn.disabled =
      gen.items.length === 0 ||
      gen.deleting ||
      gen.clearing ||
      gen.addingCase ||
      gen.savingGallery;
    el.genNewCaseBtn.disabled = gen.addingCase || gen.importingPrompt;
    el.genExistingCaseBtn.disabled = gen.addingCase || gen.importingPrompt;
    el.genChooserCancelBtn.disabled = gen.addingCase || gen.importingPrompt;
    if (el.genImportPromptBtn) {
      el.genImportPromptBtn.disabled =
        gen.addingCase || gen.importingPrompt || gen.optimizing || gen.suggesting;
    }
    if (el.genSuggestConfirmBtn) {
      el.genSuggestConfirmBtn.disabled = gen.suggesting || gen.optimizing;
    }
    if (el.genSuggestCancelBtn) el.genSuggestCancelBtn.disabled = gen.suggesting;
    if (el.genSuggestCloseBtn) el.genSuggestCloseBtn.disabled = gen.suggesting;
    if (el.genSuggestInput) el.genSuggestInput.disabled = gen.suggesting;
    for (const card of el.genCaseRail.querySelectorAll('.gen-case-card')) {
      card.disabled = gen.addingCase || gen.importingPrompt;
    }
    updateAiControls();
  }

  function setInstanceText(text) {
    el.genInstanceText.textContent = text;
  }

  async function refreshStatus() {
    let res;
    try {
      res = await api.comfyStatus();
    } catch (err) {
      res = { ok: false, error: errorText(err, '检测 ComfyUI 失败') };
    }
    if (!res || !res.ok) {
      gen.connected = false;
      setInstanceText('检测 ComfyUI 失败：' + ((res && res.error) || '未知错误'));
      updateButtons();
      return { found: false, healthy: false, error: (res && res.error) || '未知错误' };
    }
    const info = {
      found: res.found === true,
      healthy: res.healthy === true,
      version: res.version || '',
      error: res.error || '',
      edition: res.edition || EDITION,
      mode: res.mode || (res.externalBaseURL ? 'external' : 'builtin'),
      baseURL: res.baseURL || '',
      externalBaseURL: res.externalBaseURL || '',
    };
    gen.mode = info.mode;
    gen.baseURL = info.baseURL;
    gen.externalBaseURL = info.externalBaseURL;
    gen.connected = info.found && info.healthy;
    if (el.genExternalUrl && document.activeElement !== el.genExternalUrl && info.externalBaseURL) {
      el.genExternalUrl.value = info.externalBaseURL;
    }
    const label = info.mode === 'builtin' ? '内置 ComfyUI' : '外部 ComfyUI';
    if (info.healthy) {
      setInstanceText(
        `已连接${label} · ${info.baseURL}${info.version ? ' · v' + info.version : ''}`
      );
    } else if (info.mode === 'builtin') {
      setInstanceText('内置 ComfyUI 未启动，点击“启动 / 连接”启动');
    } else {
      setInstanceText(`外部 ComfyUI 未连接：${info.baseURL || info.externalBaseURL || ''}`);
    }
    if (el.genExternalToggleBtn) el.genExternalToggleBtn.hidden = EDITION !== 'full';
    updateButtons();
    return info;
  }

  async function loadWorkflows(options = {}) {
    const resetChoices = options.resetChoices === true;
    setStatus('正在检测可用工作流…');
    const res = await api.comfyWorkflows({ includeSaved: true });
    if (!res || !res.ok) throw new Error((res && res.error) || '读取工作流失败');
    gen.connected = res.mode === 'builtin' ? gen.connected : true;
    gen.mode = res.mode || gen.mode;
    gen.workflows = Array.isArray(res.workflows) ? res.workflows : [];
    fillWorkflows(
      gen.workflows,
      options.selectId || res.defaultId,
      resetChoices || gen.workflows.length === 0
    );
    if (options.selectId && gen.workflows.some((w) => w.id === options.selectId)) {
      el.genWorkflowSelect.value = options.selectId;
      gen.lastWorkflowId = options.selectId;
    }
    if (gen.ratiosFilled) {
      fillRatios(res.ratios, res.defaultRatio, res.defaultSize, false);
    } else if (Array.isArray(res.ratios) && res.ratios.length) {
      gen.ratios = res.ratios;
    }
    updateWorkflowWarning();
    if (el.genWorkflowRow) el.genWorkflowRow.hidden = false;
    if (gen.lora.open) void loadLoraState();
    if (res.mode === 'builtin') {
      if (gen.connected) {
        setInstanceText('已连接内置 ComfyUI · 使用内置工作流');
      }
    } else if (res.instance) {
      setInstanceText(
        `已连接外部 ComfyUI · ${res.instance.baseURL || ''}`
      );
    }
    updateButtons();
    setStatus(
      gen.workflows.length
        ? res.mode === 'builtin'
          ? `已就绪：共 ${gen.workflows.length} 个工作流`
          : `已检测到 ${gen.workflows.length} 个可用工作流`
        : '当前外部 ComfyUI 的工作流文件夹里没有可用工作流'
    );
    return res;
  }

  async function ensureConnected(auto, forceReload, allowLaunch = true) {
    if (isBusy()) return;
    const info = await refreshStatus();
    if (info.mode === 'builtin' && (forceReload || gen.workflows.length === 0)) {
      try {
        await loadWorkflows({ resetChoices: gen.workflows.length === 0 });
      } catch (err) {
        const msg = errorText(err, '读取工作流失败');
        updateButtons();
        if (!auto || forceReload) toast(msg, 'error');
        if (info.healthy) {
          setStatus(msg, 'error');
          return;
        }
      }
    }
    if (info.healthy) {
      if (info.mode === 'builtin') {
        updateButtons();
        return;
      }
      if (gen.workflows.length && !forceReload) {
        setStatus('');
        updateButtons();
        return;
      }
      try {
        await loadWorkflows({ resetChoices: gen.workflows.length === 0 });
      } catch (err) {
        const msg = errorText(err, '读取工作流失败');
        gen.connected = false;
        updateButtons();
        setStatus(msg, 'error');
        if (!auto) toast(msg, 'error');
      }
      return;
    }
    if (!info.found) {
      if (info.mode === 'builtin') {
        setStatus(auto ? '内置 ComfyUI 尚未启动，点击“启动 / 连接”启动。' : '点击“启动 / 连接”启动内置 ComfyUI。');
      } else {
        setStatus('外部 ComfyUI 未连接，请确认地址已启动，或在“外部设置”中修改。', auto ? '' : 'error');
      }
      updateButtons();
      return;
    }
    if (!allowLaunch) {
      setStatus(info.mode === 'builtin' ? '点击“启动 / 连接”启动内置 ComfyUI。' : '外部 ComfyUI 尚未就绪，点击“启动 / 连接”重新检测。');
      updateButtons();
      return;
    }
    gen.preparing = true;
    updateButtons();
    setInstanceText(
      info.mode === 'builtin'
        ? '正在启动内置 ComfyUI…（首次启动可能需要一些时间，请稍候）'
        : '正在连接外部 ComfyUI…'
    );
    setStatus(
      info.mode === 'builtin' ? '正在启动内置 ComfyUI…' : '正在连接外部 ComfyUI…'
    );
    try {
      const res = await api.comfyPrepare();
      if (!res || !res.ok) throw new Error((res && res.error) || '启动 ComfyUI 失败');
      setStatus('实例已连接，正在读取工作流…');
      await refreshStatus();
      await loadWorkflows({ resetChoices: gen.workflows.length === 0 });
    } catch (err) {
      gen.connected = false;
      const msg = errorText(err, '启动 ComfyUI 失败');
      setInstanceText(
        info.mode === 'builtin'
          ? '内置 ComfyUI 启动失败，点击“启动 / 连接”重试'
          : '未能连接外部 ComfyUI，点击“启动 / 连接”重试'
      );
      setStatus(msg, 'error');
      if (!auto) toast(msg, 'error');
    } finally {
      gen.preparing = false;
      updateButtons();
    }
  }

  async function loadStoredResults() {
    if (!api || !api.comfyResults || gen.resultsLoading) return;
    gen.resultsLoading = true;
    try {
      const res = await api.comfyResults();
      if (!res || !res.ok) throw new Error((res && res.error) || '读取生图记录失败');
      const previousCurrent = gen.currentId;
      gen.items = (Array.isArray(res.results) ? res.results : [])
        .filter((r) => r && r.id && r.file)
        .sort((a, b) => (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0))
        .map(makeItem);
      for (const item of gen.items) detectItemCaseState(item);
      if (api && api.comfyGalleryStatus) {
        await Promise.all(
          gen.items.map((item) => detectItemGalleryState(item).catch(() => false))
        );
      }
      if (!gen.items.some((item) => item.result.id === previousCurrent)) {
        gen.currentId = gen.items.length ? gen.items[0].result.id : '';
      }
      gen.resultsLoaded = true;
      renderResultArea();
      updateButtons();
    } catch {
      gen.resultsLoaded = true;
    } finally {
      gen.resultsLoading = false;
    }
  }

  function bindResultsCleared() {
    if (!api || !api.onResultsCleared || gen.clearedBound) return;
    gen.clearedBound = true;
    api.onResultsCleared((payload) => {
      if (gen.generating || gen.continuous || gen.preparing) return;
      const count = Number(payload && payload.count) || 0;
      gen.items = [];
      gen.currentId = '';
      closeThumbMenu();
      closeCaseChooser();
      renderResultArea();
      updateButtons();
      if (count > 0) toast(`已清理 ${count} 张生图预览`);
    });
  }

  /* ───────── 预览列表（缩略图、提示词菜单、删除） ───────── */

  function thumbTitle(result) {
    const positive = String(result.prompt || '').trim();
    const negative = String(result.negativePrompt || '').trim();
    const lines = [];
    if (positive) lines.push('正面：' + positive);
    if (negative) lines.push('负面：' + negative);
    return lines.join('\n');
  }

  function closeThumbMenu() {
    gen.menuId = '';
    if (el.genThumbMenu) el.genThumbMenu.hidden = true;
  }

  function openThumbMenu(id, x, y) {
    if (!el.genThumbMenu) return;
    gen.menuId = id;
    el.genThumbMenu.hidden = false;
    el.genThumbMenu.style.left = '0px';
    el.genThumbMenu.style.top = '0px';
    const rect = el.genThumbMenu.getBoundingClientRect();
    const left = Math.max(8, Math.min(x, window.innerWidth - rect.width - 8));
    const top = Math.max(8, Math.min(y, window.innerHeight - rect.height - 8));
    el.genThumbMenu.style.left = left + 'px';
    el.genThumbMenu.style.top = top + 'px';
  }

  function fillPromptsFromMenuItem() {
    const item = gen.items.find((it) => it.result.id === gen.menuId);
    closeThumbMenu();
    if (!item) return;
    applyPromptFields(item.result.prompt, item.result.negativePrompt);
  }

  function renderThumbs() {
    closeThumbMenu();
    const hasItems = gen.items.length > 0;
    if (el.genThumbStrip) el.genThumbStrip.hidden = !hasItems;
    if (el.genThumbTools) el.genThumbTools.hidden = !hasItems;
    if (el.genThumbCount) el.genThumbCount.textContent = `${gen.items.length} 张`;
    if (!el.genThumbs) return;
    el.genThumbs.replaceChildren();
    if (!hasItems) return;
    const frag = document.createDocumentFragment();
    for (const item of gen.items) {
      const result = item.result;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'gen-thumb' + (result.id === gen.currentId ? ' selected' : '');
      btn.dataset.resultId = result.id;
      btn.setAttribute('aria-pressed', result.id === gen.currentId ? 'true' : 'false');
      const tip = thumbTitle(result);
      if (tip) btn.title = tip;
      const img = document.createElement('img');
      img.src = resultUrl(result.file, true);
      img.alt = result.file;
      img.loading = 'lazy';
      img.decoding = 'async';
      img.draggable = false;
      btn.appendChild(img);
      btn.addEventListener('click', () => {
        selectItem(result.id);
      });
      btn.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        e.stopPropagation();
        openThumbMenu(result.id, e.clientX, e.clientY);
      });
      frag.appendChild(btn);
    }
    el.genThumbs.appendChild(frag);
  }

  function openCaseChooser() {
    if (!el.genCaseChooserOverlay) return;
    closeThumbMenu();
    openOverlay(el.genCaseChooserOverlay);
  }

  function closeCaseChooser() {
    if (!el.genCaseChooserOverlay) return;
    closeOverlay(el.genCaseChooserOverlay);
  }

  function clearResult() {
    el.genPreviewImg.hidden = true;
    el.genPreviewImg.removeAttribute('src');
    el.genPreviewEmpty.hidden = false;
    el.genPreviewMeta.hidden = true;
    el.genPreviewMeta.textContent = '';
    el.genActions.hidden = true;
    closeCaseChooser();
    updateButtons();
  }

  function showResult(result) {
    el.genPreviewImg.src = resultUrl(result.file, false);
    el.genPreviewImg.hidden = false;
    el.genPreviewEmpty.hidden = true;
    try {
      el.genPreviewImg.decode().catch(() => {});
    } catch {
      /* ignore */
    }
    const parts = [
      `${result.width} × ${result.height}`,
      `${(Number(result.elapsedMs || 0) / 1000).toFixed(1)} 秒`,
      `seed ${result.seed}`,
      result.workflowName || '',
    ].filter(Boolean);
    el.genPreviewMeta.textContent = parts.join(' · ');
    el.genPreviewMeta.hidden = false;
    el.genActions.hidden = false;
    closeCaseChooser();
    updateButtons();
  }

  function renderResultArea() {
    renderThumbs();
    const item = currentItem();
    if (item) {
      detectItemCaseState(item);
      void detectItemGalleryState(item);
      showResult(item.result);
    }
    else clearResult();
  }

  function selectItem(id) {
    const item = gen.items.find((it) => it.result.id === id);
    if (!item) return;
    closeThumbMenu();
    gen.currentId = id;
    detectItemCaseState(item);
    closeCaseChooser();
    renderResultArea();
  }

  function addResult(result) {
    let item = gen.items.find((it) => it.result.id === result.id);
    if (item) item.result = result;
    else {
      item = makeItem(result);
      gen.items.unshift(item);
    }
    gen.currentId = item.result.id;
    closeCaseChooser();
    renderResultArea();
  }

  function removeResultItem(id) {
    const index = gen.items.findIndex((it) => it.result.id === id);
    if (index < 0) return;
    gen.items.splice(index, 1);
    if (gen.currentId === id) {
      const next = gen.items[index] || gen.items[index - 1] || null;
      gen.currentId = next ? next.result.id : '';
    }
    closeThumbMenu();
    closeCaseChooser();
    renderResultArea();
  }

  async function deleteCurrentResult() {
    const item = currentItem();
    if (!item || gen.deleting || gen.clearing || gen.addingCase || gen.savingGallery) return;
    const id = item.result.id;
    gen.deleting = true;
    updateButtons();
    try {
      const res = await api.comfyDeleteResult(id);
      if (!res || !res.ok) throw new Error((res && res.error) || '删除预览图失败');
      removeResultItem(id);
      setStatus('已删除预览图');
      toast('已删除预览图');
    } catch (err) {
      const msg = errorText(err, '删除预览图失败');
      setStatus('删除预览图失败：' + msg, 'error');
      toast('删除预览图失败：' + msg, 'error');
    } finally {
      gen.deleting = false;
      updateButtons();
    }
  }

  async function deleteAllResults() {
    if (!gen.items.length || gen.deleting || gen.clearing || gen.addingCase || gen.savingGallery) {
      return;
    }
    gen.clearing = true;
    updateButtons();
    try {
      const res = await api.comfyClearResults();
      if (!res || !res.ok) throw new Error((res && res.error) || '清空预览列表失败');
      gen.items = [];
      gen.currentId = '';
      closeThumbMenu();
      closeCaseChooser();
      renderResultArea();
      setStatus('已清空预览列表');
      toast('已清空预览列表');
    } catch (err) {
      const msg = errorText(err, '清空预览列表失败');
      setStatus('清空预览列表失败：' + msg, 'error');
      toast('清空预览列表失败：' + msg, 'error');
    } finally {
      gen.clearing = false;
      updateButtons();
    }
  }

  /* ───────── 生成 ───────── */

  function ensureCanGenerate() {
    if (!gen.connected) {
      setStatus('ComfyUI 尚未连接，请先点击“启动 / 连接”', 'error');
      return false;
    }
    if (!el.genWorkflowSelect.value || el.genWorkflowSelect.value === NEW_WORKFLOW_VALUE) {
      setStatus('请先选择工作流', 'error');
      return false;
    }
    const wf = currentWorkflow();
    if (wf && !wf.error) {
      const limit = refImageLimit();
      if (limit > 0 && gen.refMode === 0) {
        setStatus('当前工作流包含图片输入节点，请选择“开”或“编辑”并导入参考图', 'error');
        return false;
      }
      if (limit > 0 && gen.refMode > 0) {
        const paths = referenceImagePathsForGenerate();
        if (paths.length === 0) {
          setStatus('请先导入第 1 张参考图', 'error');
          return false;
        }
      }
    }
    return true;
  }

  async function generateOnce() {
    gen.generating = true;
    gen.generatingStart = Date.now();
    setStatus('正在生成… 已用 0 秒');
    updateButtons();
    if (gen.timer) clearInterval(gen.timer);
    gen.timer = setInterval(() => {
      if (!gen.generating) return;
      const secs = Math.floor((Date.now() - gen.generatingStart) / 1000);
      setStatus(`正在生成… 已用 ${secs} 秒`);
    }, 1000);
    try {
      const res = await api.comfyGenerate({
        workflowId: el.genWorkflowSelect.value,
        prompt: el.genPositiveInput.value,
        negativePrompt: el.genNegativeInput.value,
        ratioId: el.genRatioSelect.value,
        sizeKey: el.genSizeSelect.value,
        images: referenceImagePathsForGenerate(),
      });
      if (!res || !res.ok) throw new Error((res && res.error) || '生成失败');
      const result = res.result;
      if (!result || !result.file) throw new Error('生成结果无效');
      addResult(result);
      setStatus(
        `生成完成 · ${result.width} × ${result.height} · 用时 ${(Number(result.elapsedMs || 0) / 1000).toFixed(1)} 秒`,
        'success'
      );
      if (!gen.open && !gen.continuous) toast('生成完成，点击“生图”查看');
      return true;
    } catch (err) {
      const msg = errorText(err, '生成失败');
      if (/取消|abort/i.test(msg)) {
        setStatus('已取消生成');
      } else {
        setStatus('生成失败：' + msg, 'error');
        toast('生成失败：' + msg, 'error');
      }
      return false;
    } finally {
      gen.generating = false;
      if (gen.timer) {
        clearInterval(gen.timer);
        gen.timer = 0;
      }
      updateButtons();
    }
  }

  async function generateNow() {
    if (isBusy() || gen.continuous) return;
    if (!ensureCanGenerate()) return;
    await generateOnce();
  }

  async function loopContinuous() {
    let lastOk = false;
    let stoppedByUser = false;
    try {
      while (gen.continuous) {
        lastOk = await generateOnce();
        if (!lastOk) break;
        if (gen.continuousStopping) {
          stoppedByUser = true;
          break;
        }
        await new Promise((resolve) => setTimeout(resolve, 150));
      }
    } finally {
      const wasStopped = gen.continuousStopping || stoppedByUser;
      gen.continuous = false;
      gen.continuousStopping = false;
      updateButtons();
      if (wasStopped && lastOk) {
        if (gen.open) setStatus('连续生成已结束', 'success');
        else toast('连续生成已结束');
      }
    }
  }

  function startContinuous() {
    if (gen.continuous) {
      if (gen.continuousStopping) return;
      gen.continuousStopping = true;
      updateButtons();
      if (!gen.generating) {
        gen.continuous = false;
        gen.continuousStopping = false;
        updateButtons();
        setStatus('已结束连续生成');
      } else {
        setStatus('将在当前图片生成完成后结束连续生成');
      }
      return;
    }
    if (isBusy()) return;
    if (!ensureCanGenerate()) return;
    gen.continuous = true;
    gen.continuousStopping = false;
    updateButtons();
    void loopContinuous();
  }

  async function cancelNow() {
    if (!gen.generating) return;
    gen.continuous = false;
    gen.continuousStopping = false;
    setStatus('正在取消生成…');
    updateButtons();
    try {
      await api.comfyCancel();
    } catch {
      /* ignore */
    }
  }

  async function saveGalleryNow() {
    const item = currentItem();
    if (!item || gen.savingGallery || gen.addingCase) return;
    if (item.savedGallery) {
      await removeGalleryNow(item);
      return;
    }
    const result = item.result;
    gen.savingGallery = true;
    setStatus('正在保存到画廊…');
    updateButtons();
    try {
      const res = await api.comfySaveToGallery(result.id);
      if (!res || !res.ok) throw new Error((res && res.error) || '保存到画廊失败');
      item.savedGallery = true;
      if (res.name) item.galleryName = res.name;
      item.result = {
        ...item.result,
        savedGallery: true,
        savedGalleryAt: Date.now(),
        ...(res.name ? { galleryName: res.name } : {}),
      };
      setStatus(`已保存到画廊：${res.name}`, 'success');
      toast(`已保存到画廊：${res.name}`);
    } catch (err) {
      const msg = errorText(err, '保存到画廊失败');
      setStatus('保存到画廊失败：' + msg, 'error');
      toast('保存到画廊失败：' + msg, 'error');
    } finally {
      gen.savingGallery = false;
      updateButtons();
    }
  }

  async function removeGalleryNow(item) {
    if (!item || !item.savedGallery || gen.savingGallery || gen.addingCase) return;
    gen.savingGallery = true;
    setStatus('正在从画廊移除…');
    updateButtons();
    try {
      const res = await api.comfyRemoveFromGallery(item.result.id);
      if (!res || !res.ok) throw new Error((res && res.error) || '从画廊移除失败');
      item.savedGallery = false;
      delete item.galleryName;
      item.result = { ...item.result, savedGallery: false };
      delete item.result.galleryName;
      delete item.result.savedGalleryAt;
      const removedName = (res && res.galleryName) || '';
      if (res && res.removed) {
        setStatus(`已从画廊移除${removedName ? '：' + removedName : ''}`, 'success');
        toast('已从画廊移除');
      } else {
        setStatus('图片已不在画廊，状态已更新', 'success');
        toast('图片已不在画廊');
      }
    } catch (err) {
      const msg = errorText(err, '从画廊移除失败');
      setStatus('从画廊移除失败：' + msg, 'error');
      toast('从画廊移除失败：' + msg, 'error');
    } finally {
      gen.savingGallery = false;
      updateButtons();
    }
  }

  async function ensureAdopted(item) {
    const res = await api.comfyAdopt(item.result.id);
    if (!res || !res.ok) throw new Error((res && res.error) || '保存生成图失败');
    const meta = res.meta || item.result;
    item.adopted = { image: res.image, cover: res.cover, meta };
    const galleryName = res.galleryName || (meta && meta.galleryName) || '';
    if (galleryName) item.galleryName = galleryName;
    if ((meta && meta.savedGallery) || galleryName) {
      item.savedGallery = true;
      item.result = {
        ...item.result,
        savedGallery: true,
        ...(galleryName ? { galleryName } : {}),
      };
    }
    return item.adopted;
  }

  async function newCaseNow() {
    const item = currentItem();
    if (!item || gen.addingCase) return;
    if (!appBridge) {
      setStatus('案例功能不可用', 'error');
      return;
    }
    gen.addingCase = true;
    updateButtons();
    setStatus('正在创建新案例…');
    try {
      const adopted = await ensureAdopted(item);
      const created = await appBridge.createCaseFromGenerated({
        image: adopted.image,
        cover: adopted.cover,
        meta: item.result,
      });
      item.caseAdded = true;
      item.caseTitle = created.title || '';
      if (currentItem() === item) closeCaseChooser();
      setStatus(`已新建案例「${created.title}」`, 'success');
      toast(`已新建案例「${created.title}」`);
    } catch (err) {
      const msg = errorText(err, '新建案例失败');
      setStatus('新建案例失败：' + msg, 'error');
      toast('新建案例失败：' + msg, 'error');
    } finally {
      gen.addingCase = false;
      updateButtons();
    }
  }

  function renderCaseRail() {
    const query = gen.caseQuery.trim();
    const needle = query.toLowerCase();
    const items = gen.caseItems.filter(
      (c) => !needle || String(c.title || '未命名案例').toLowerCase().includes(needle)
    );
    el.genCaseRail.replaceChildren();
    if (!items.length) {
      const empty = document.createElement('div');
      empty.className = 'gen-case-empty';
      empty.textContent = needle
        ? `没有名称包含“${query}”的案例，换个关键词试试`
        : '还没有已有案例，可以先新建一个案例';
      el.genCaseRail.appendChild(empty);
    } else {
      const frag = document.createDocumentFragment();
      for (const c of items) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'gen-case-card';
        btn.dataset.caseId = c.id;
        btn.title = c.title || '未命名案例';
        const cover = document.createElement('div');
        cover.className = 'gen-case-cover';
        if (c.cover) {
          const img = document.createElement('img');
          img.src = appBridge.mediaThumbUrl(c.cover);
          img.alt = '';
          img.loading = 'lazy';
          img.decoding = 'async';
          img.draggable = false;
          cover.appendChild(img);
        } else {
          cover.textContent = '暂无封面';
        }
        const name = document.createElement('div');
        name.className = 'gen-case-name';
        name.textContent = c.title || '未命名案例';
        const meta = document.createElement('div');
        meta.className = 'gen-case-meta';
        meta.textContent = `${Number(c.imageCount) || 0} 张图片`;
        btn.append(cover, name, meta);
        btn.addEventListener('click', () => {
          if (gen.pickMode === 'import') void importPromptFromCase(c.id);
          else void addToExistingNow(c.id);
        });
        frag.appendChild(btn);
      }
      el.genCaseRail.appendChild(frag);
    }
    el.genCasePickCount.textContent = needle
      ? `${items.length} / ${gen.caseItems.length} 个案例`
      : `${gen.caseItems.length} 个案例`;
    updateButtons();
  }

  async function loadCasePickItems() {
    el.genCasePickCount.textContent = '正在读取案例…';
    try {
      const res = await api.loadLibrary();
      if (!res || !res.ok) throw new Error((res && res.error) || '读取案例失败');
      gen.caseItems = (res.library && res.library.cases) || [];
      renderCaseRail();
    } catch (err) {
      gen.caseItems = [];
      const empty = document.createElement('div');
      empty.className = 'gen-case-empty';
      empty.textContent = '读取案例失败：' + errorText(err, '未知错误');
      el.genCaseRail.replaceChildren(empty);
      el.genCasePickCount.textContent = '读取失败';
      toast('读取案例失败：' + errorText(err, '未知错误'), 'error');
    }
  }

  function openCasePicker(mode = 'add') {
    if (mode === 'import') {
      if (gen.addingCase || gen.importingPrompt) return;
    } else {
      const item = currentItem();
      if (!item || gen.addingCase || gen.importingPrompt) return;
    }
    gen.pickMode = mode === 'import' ? 'import' : 'add';
    el.genCasePickTitle.textContent = gen.pickMode === 'import' ? '导入提示词' : '选择已有案例';
    el.genCasePickHint.textContent =
      gen.pickMode === 'import'
        ? '点击案例即可把对应提示词导入到输入框'
        : '点击案例即可把当前生成图添加进去';
    closeCaseChooser();
    gen.caseQuery = '';
    el.genCaseSearchInput.value = '';
    gen.pickOpen = true;
    openOverlay(el.genCasePickOverlay);
    setTimeout(() => {
      try {
        el.genCaseSearchInput.focus({ preventScroll: true });
      } catch {
        /* ignore */
      }
    }, 60);
    void loadCasePickItems();
  }

  function closeCasePicker() {
    if (gen.addingCase || gen.importingPrompt) return;
    gen.pickOpen = false;
    gen.pickMode = 'add';
    closeOverlay(el.genCasePickOverlay);
    el.genCaseRail.replaceChildren();
  }

  async function importPromptFromCase(caseId) {
    if (gen.importingPrompt || gen.addingCase) return;
    gen.importingPrompt = true;
    updateButtons();
    try {
      const res = await api.getCase(caseId);
      if (!res || !res.ok) throw new Error((res && res.error) || '读取案例失败');
      const rec = res.caseRecord || {};
      applyPromptFields(rec.prompt, rec.negativePrompt);
      gen.pickOpen = false;
      gen.pickMode = 'add';
      closeOverlay(el.genCasePickOverlay);
      el.genCaseRail.replaceChildren();
    } catch (err) {
      const msg = errorText(err, '读取案例失败');
      setStatus('导入提示词失败：' + msg, 'error');
      toast('导入提示词失败：' + msg, 'error');
      el.genCasePickCount.textContent = '读取失败';
    } finally {
      gen.importingPrompt = false;
      updateButtons();
    }
  }

  async function addToExistingNow(caseId) {
    const item = currentItem();
    if (!item || gen.addingCase) return;
    if (!appBridge) {
      setStatus('案例功能不可用', 'error');
      return;
    }
    gen.addingCase = true;
    updateButtons();
    el.genCasePickCount.textContent = '正在添加…';
    try {
      const adopted = await ensureAdopted(item);
      const added = await appBridge.addGeneratedToCase(caseId, {
        image: adopted.image,
        cover: adopted.cover,
        meta: item.result,
      });
      item.caseAdded = true;
      item.caseTitle = added.title || '';
      gen.pickOpen = false;
      closeOverlay(el.genCasePickOverlay);
      el.genCaseRail.replaceChildren();
      if (currentItem() === item) closeCaseChooser();
      if (added.unchanged) {
        setStatus(`这张图已经在案例「${added.title}」中`, 'success');
        toast(`这张图已经在案例「${added.title}」中`);
      } else {
        setStatus(`已添加到案例「${added.title}」`, 'success');
        toast(`已添加到案例「${added.title}」`);
      }
    } catch (err) {
      const msg = errorText(err, '添加到案例失败');
      setStatus('添加到案例失败：' + msg, 'error');
      toast('添加到案例失败：' + msg, 'error');
      el.genCasePickCount.textContent = '添加失败，请重试';
    } finally {
      gen.addingCase = false;
      updateButtons();
    }
  }

  async function saveExternalConfigNow() {
    if (isBusy()) return;
    if (!api || typeof api.comfyConfigure !== 'function') return;
    const baseURL = el.genExternalUrl ? el.genExternalUrl.value.trim() : '';
    try {
      const res = await api.comfyConfigure({ baseURL });
      if (!res || !res.ok) throw new Error((res && res.error) || '保存配置失败');
      setStatus('配置已保存，正在连接…');
      if (el.genExternalPanel) el.genExternalPanel.hidden = true;
      if (el.genExternalToggleBtn) el.genExternalToggleBtn.setAttribute('aria-expanded', 'false');
      gen.workflows = [];
      gen.connected = false;
      updateWorkflowWarning();
      updateButtons();
      await ensureConnected(false, true, false);
      if (gen.lora.open) void loadLoraState();
    } catch (err) {
      const msg = errorText(err, '保存配置失败');
      setStatus(msg, 'error');
      toast(msg, 'error');
    }
  }

  async function clearExternalConfigNow() {
    if (isBusy()) return;
    if (!api || typeof api.comfyConfigure !== 'function') return;
    try {
      const res = await api.comfyConfigure({ baseURL: '' });
      if (!res || !res.ok) throw new Error((res && res.error) || '切换失败');
      if (el.genExternalPanel) el.genExternalPanel.hidden = true;
      if (el.genExternalUrl) el.genExternalUrl.value = '';
      gen.workflows = [];
      gen.connected = false;
      updateWorkflowWarning();
      updateButtons();
      setStatus('已改回内置 ComfyUI');
      await ensureConnected(false, true, false);
      if (gen.lora.open) void loadLoraState();
    } catch (err) {
      const msg = errorText(err, '切换失败');
      setStatus(msg, 'error');
      toast(msg, 'error');
    }
  }

  async function reloadWorkflowsNow() {
    if (isBusy()) return;
    try {
      const info = await refreshStatus();
      if (!info.healthy) {
        await ensureConnected(false, true, false);
        return;
      }
      await loadWorkflows({ resetChoices: false });
    } catch (err) {
      const msg = errorText(err, '读取工作流失败');
      setStatus(msg, 'error');
      toast(msg, 'error');
    }
  }

  function openGen() {
    if (gen.open) return;
    if (!api) {
      toast('桌面接口不可用，请通过 K-图鉴.exe 启动', 'error');
      return;
    }
    gen.open = true;
    startResourcePolling();
    openOverlay(el.genOverlay);
    closeCaseChooser();
    closeThumbMenu();
    if (!gen.resultsLoaded && !gen.resultsLoading && !gen.generating && !gen.continuous) {
      void loadStoredResults();
    } else {
      const item = currentItem();
      if (item) {
        detectItemCaseState(item);
        void detectItemGalleryState(item);
      }
    }
    updateButtons();
    void refreshAiStatus();
    if (gen.preparing) {
      setStatus('正在启动 ComfyUI 实例…（首次启动可能需要几十秒，请稍候）');
    } else if (gen.generating) {
      const secs = Math.floor((Date.now() - gen.generatingStart) / 1000);
      setStatus(`正在生成… 已用 ${secs} 秒`);
    } else if (gen.continuous) {
      /* 连续生成进行中，保留当前状态文案 */
    } else {
      setStatus('');
      void ensureConnected(true, false, false);
    }
  }

  function closeGen() {
    if (gen.addingCase) return;
    if (gen.pickOpen) {
      gen.pickOpen = false;
      gen.pickMode = 'add';
      closeOverlay(el.genCasePickOverlay);
      el.genCaseRail.replaceChildren();
    }
    closeThumbMenu();
    closeModelMenu();
    if (gen.suggestOpen) closeSuggestDialog(true);
    closeWorkflowAlert();
    closeWorkflowNameDialog(false);
    if (referencePickerOpen()) closeRefPicker(true);
    gen.lora.open = false;
    gen.lora.listOpen = false;
    gen.lora.loadSeq += 1;
    gen.lora.loading = false;
    renderLoraUI();
    closeOverlay(el.genOverlay);
    gen.open = false;
    stopResourcePolling();
    closeCaseChooser();
    updateButtons();
  }

  function bindEvents() {
    if (!el.openGenBtn || !el.genOverlay) return;
    window.addEventListener('krea-settings-changed', (e) => {
      const settings = e && e.detail && e.detail.settings;
      if (!settings) return;
      if (settings.defaultRatio) gen.defaultRatio = settings.defaultRatio;
      if (settings.defaultSize) gen.defaultSize = settings.defaultSize;
    });
    el.openGenBtn.addEventListener('click', openGen);
    el.genCloseBtn.addEventListener('click', closeGen);
    el.genOverlay.addEventListener('mousedown', (e) => {
      if (e.target === el.genOverlay) closeGen();
    });
    if (el.genExternalToggleBtn) {
      el.genExternalToggleBtn.hidden = EDITION !== 'full';
      el.genExternalToggleBtn.addEventListener('click', () => {
        if (!el.genExternalPanel) return;
        const hidden = !el.genExternalPanel.hidden;
        el.genExternalPanel.hidden = hidden;
        el.genExternalToggleBtn.setAttribute('aria-expanded', hidden ? 'false' : 'true');
        if (!hidden) {
          if (el.genExternalUrl && !el.genExternalUrl.value) {
            el.genExternalUrl.value = gen.externalBaseURL || gen.baseURL || '';
          }
          if (el.genExternalUrl) el.genExternalUrl.focus();
        }
      });
    }
    if (el.genExternalSaveBtn) {
      el.genExternalSaveBtn.addEventListener('click', () => {
        void saveExternalConfigNow();
      });
    }
    if (el.genExternalClearBtn) {
      el.genExternalClearBtn.addEventListener('click', () => {
        void clearExternalConfigNow();
      });
    }
    el.genReconnectBtn.addEventListener('click', () => {
      if (gen.stopping || gen.preparing || gen.generating || gen.continuous) return;
      if (gen.connected) {
        void stopWorkflowNow();
      } else {
        void ensureConnected(false, true);
      }
    });
    if (el.genModelBtn) {
      el.genModelBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        toggleModelMenu();
      });
    }
    if (el.genModelMenu) {
      el.genModelMenu.addEventListener('mousedown', (e) => e.stopPropagation());
    }
    if (el.genEffortBar) {
      let dragging = false;
      let dragPointerId = null;
      let dragMoved = false;
      let dragStartX = 0;
      let downButton = null;
      let suppressClick = false;
      let suppressTimer = null;
      const effortButtons = () =>
        Array.from(el.genEffortBar.querySelectorAll('button[data-effort]'));
      const effortButtonAt = (clientX) => {
        let best = null;
        let bestDist = Infinity;
        for (const btn of effortButtons()) {
          if (btn.disabled) continue;
          const rect = btn.getBoundingClientRect();
          const dist = Math.abs(clientX - (rect.left + rect.width / 2));
          if (dist < bestDist) {
            bestDist = dist;
            best = btn;
          }
        }
        return best;
      };
      const paintEffort = (effort) => {
        for (const btn of effortButtons()) {
          btn.setAttribute('aria-checked', btn.dataset.effort === effort ? 'true' : 'false');
        }
      };
      const paintDragAt = (clientX, btn) => {
        if (!btn || !el.genEffortIndicator) return;
        const barRect = el.genEffortBar.getBoundingClientRect();
        const btnRect = btn.getBoundingClientRect();
        if (!btnRect.width) return;
        const left = Math.max(
          0,
          Math.min(barRect.width - btnRect.width, clientX - barRect.left - btnRect.width / 2)
        );
        el.genEffortIndicator.style.width = `${btnRect.width}px`;
        el.genEffortIndicator.style.transform = `translateX(${left}px)`;
      };
      el.genEffortBar.addEventListener('click', (e) => {
        if (suppressClick) {
          suppressClick = false;
          if (suppressTimer) clearTimeout(suppressTimer);
          return;
        }
        const btn = e.target.closest && e.target.closest('button[data-effort]');
        if (!btn || btn.disabled) return;
        void changeAiEffort(btn.dataset.effort);
      });
      el.genEffortBar.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 || gen.optimizing || gen.suggesting) return;
        downButton = e.target.closest && e.target.closest('button[data-effort]');
        if (!downButton || downButton.disabled) {
          downButton = null;
          return;
        }
        dragging = true;
        dragPointerId = e.pointerId;
        dragMoved = false;
        dragStartX = e.clientX;
        el.genEffortBar.classList.add('is-dragging');
        try {
          el.genEffortBar.setPointerCapture(e.pointerId);
        } catch {
          /* 合成事件可能无法捕获指针 */
        }
      });
      el.genEffortBar.addEventListener('pointermove', (e) => {
        if (!dragging || e.pointerId !== dragPointerId || gen.optimizing || gen.suggesting) return;
        if (!dragMoved && Math.abs(e.clientX - dragStartX) < 4) return;
        dragMoved = true;
        const btn = effortButtonAt(e.clientX);
        if (!btn) return;
        paintEffort(btn.dataset.effort);
        paintDragAt(e.clientX, btn);
      });
      const endDrag = (e, allowTap) => {
        if (!dragging || e.pointerId !== dragPointerId) return;
        dragging = false;
        dragPointerId = null;
        const tapButton = downButton;
        downButton = null;
        const moved = dragMoved;
        dragMoved = false;
        el.genEffortBar.classList.remove('is-dragging');
        try {
          if (el.genEffortBar.hasPointerCapture(e.pointerId)) {
            el.genEffortBar.releasePointerCapture(e.pointerId);
          }
        } catch {
          /* ignore */
        }
        if (!allowTap) {
          updateAiControls();
          return;
        }
        const target = moved ? effortButtonAt(e.clientX) : tapButton;
        suppressClick = true;
        if (suppressTimer) clearTimeout(suppressTimer);
        suppressTimer = setTimeout(() => {
          suppressClick = false;
        }, 0);
        if (target && !target.disabled) {
          const current = (gen.ai && gen.ai.effort) || '';
          if (target.dataset.effort === current) {
            updateAiControls();
          } else {
            void changeAiEffort(target.dataset.effort);
          }
        } else {
          updateAiControls();
        }
      };
      el.genEffortBar.addEventListener('pointerup', (e) => endDrag(e, true));
      el.genEffortBar.addEventListener('pointercancel', (e) => endDrag(e, false));
    }
    if (el.genOptimizeBtn) {
      el.genOptimizeBtn.addEventListener('click', () => {
        void optimizePromptNow();
      });
    }
    if (el.genGeneratePromptBtn) {
      el.genGeneratePromptBtn.addEventListener('click', () => {
        void generatePromptNow();
      });
    }
    if (el.genSuggestBtn) {
      el.genSuggestBtn.addEventListener('click', openSuggestDialog);
    }
    if (el.genPromptUndoBtn) {
      el.genPromptUndoBtn.addEventListener('click', undoPromptChange);
    }
    for (const input of [el.genPositiveInput, el.genNegativeInput]) {
      if (!input) continue;
      input.addEventListener('focus', beginPromptEdit);
      input.addEventListener('blur', commitPromptEdit);
      input.addEventListener('input', updatePromptUndoButton);
    }
    if (el.genSuggestCloseBtn) {
      el.genSuggestCloseBtn.addEventListener('click', () => closeSuggestDialog());
    }
    if (el.genSuggestCancelBtn) {
      el.genSuggestCancelBtn.addEventListener('click', () => closeSuggestDialog());
    }
    if (el.genSuggestConfirmBtn) {
      el.genSuggestConfirmBtn.addEventListener('click', () => {
        void confirmSuggestNow();
      });
    }
    if (el.genSuggestOverlay) {
      el.genSuggestOverlay.addEventListener('mousedown', (e) => {
        if (e.target === el.genSuggestOverlay) closeSuggestDialog();
      });
    }
    if (el.genSuggestInput) {
      el.genSuggestInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
          e.preventDefault();
          void confirmSuggestNow();
        }
      });
    }
    el.genReloadWorkflowsBtn.addEventListener('click', () => {
      void reloadWorkflowsNow();
    });
    if (el.genImportPromptBtn) {
      el.genImportPromptBtn.addEventListener('click', () => openCasePicker('import'));
    }
    el.genRatioSelect.addEventListener('change', () => {
      fillSizes(el.genRatioSelect.value, null, el.genSizeSelect.value);
    });
    el.genWorkflowSelect.addEventListener('change', handleWorkflowSelectChange);
    if (el.genWorkflowNameConfirm) {
      el.genWorkflowNameConfirm.addEventListener('click', () => {
        void submitWorkflowNameDialog();
      });
    }
    if (el.genWorkflowNameCancel) {
      el.genWorkflowNameCancel.addEventListener('click', () => closeWorkflowNameDialog(true));
    }
    if (el.genWorkflowNameOverlay) {
      el.genWorkflowNameOverlay.addEventListener('mousedown', (e) => {
        if (e.target === el.genWorkflowNameOverlay) closeWorkflowNameDialog(true);
      });
    }
    if (el.genWorkflowNameInput) {
      el.genWorkflowNameInput.addEventListener('input', () => showWorkflowNameError(''));
      el.genWorkflowNameInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          void submitWorkflowNameDialog();
        }
      });
    }
    if (el.genWorkflowAlertOk) {
      el.genWorkflowAlertOk.addEventListener('click', closeWorkflowAlert);
    }
    if (el.genWorkflowAlertOverlay) {
      el.genWorkflowAlertOverlay.addEventListener('mousedown', (e) => {
        if (e.target === el.genWorkflowAlertOverlay) closeWorkflowAlert();
      });
    }
    if (el.genRefSegment) {
      el.genRefSegment.addEventListener('click', (e) => {
        const btn = e.target && e.target.closest ? e.target.closest('button[data-ref-count]') : null;
        if (!btn || btn.disabled) return;
        setRefMode(btn.dataset.refCount);
      });
    }
    const pickRefSlot = (index) => {
      if (gen.generating || gen.preparing || gen.continuous) return;
      if (!isRefSlotUsable(index)) return;
      if (el.genRefPickerOverlay) {
        void openRefPicker(index);
        return;
      }
      if (!el.genRefFileInput) return;
      el.genRefFileInput.dataset.slot = String(index);
      el.genRefFileInput.value = '';
      el.genRefFileInput.click();
    };
    const dragHasImage = (e) => {
      const dt = e.dataTransfer;
      if (!dt) return false;
      if (dt.files && dt.files.length) return Array.from(dt.files).some(isImageFile);
      return Array.from(dt.types || []).includes('Files');
    };
    for (let i = 0; i < 2; i += 1) {
      const pick = el[`genRefPick${i}`];
      const remove = el[`genRefRemove${i}`];
      if (pick) pick.addEventListener('click', () => pickRefSlot(i));
      if (remove) {
        remove.addEventListener('click', (e) => {
          e.stopPropagation();
          clearRefImage(i);
        });
      }
      const slot = el.genRefSlots && el.genRefSlots.querySelector(`.gen-ref-slot[data-slot="${i}"]`);
      if (!slot) continue;
      slot.addEventListener('dragenter', (e) => {
        if (!dragHasImage(e) || !isRefSlotUsable(i)) return;
        e.preventDefault();
        e.stopPropagation();
        if (el.genOverlay) el.genOverlay.classList.remove('is-drop-target');
        slot.classList.add('is-dragover');
      });
      slot.addEventListener('dragover', (e) => {
        if (!dragHasImage(e) || !isRefSlotUsable(i)) return;
        e.preventDefault();
        e.stopPropagation();
        if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
        slot.classList.add('is-dragover');
      });
      slot.addEventListener('dragleave', (e) => {
        if (!slot.contains(e.relatedTarget)) slot.classList.remove('is-dragover');
      });
      slot.addEventListener('drop', (e) => {
        const files = e.dataTransfer && e.dataTransfer.files ? Array.from(e.dataTransfer.files) : [];
        const file = files.find(isImageFile);
        if (!file || !isRefSlotUsable(i)) return;
        e.preventDefault();
        e.stopPropagation();
        slot.classList.remove('is-dragover');
        if (el.genOverlay) el.genOverlay.classList.remove('is-drop-target');
        if (gen.generating || gen.preparing || gen.continuous) return;
        setRefImage(i, file);
      });
    }
    if (el.genRefFileInput) {
      el.genRefFileInput.addEventListener('change', () => {
        const file = el.genRefFileInput.files && el.genRefFileInput.files[0];
        const slot = Number(el.genRefFileInput.dataset.slot);
        const index = slot === 1 ? 1 : 0;
        if (file) setRefImage(index, file);
        el.genRefFileInput.value = '';
      });
    }
    if (el.genRefPickerOverlay) {
      el.genRefPickerOverlay.addEventListener('mousedown', (e) => {
        if (e.target === el.genRefPickerOverlay) closeRefPicker(true);
      });
      if (el.genRefPickerCloseBtn) {
        el.genRefPickerCloseBtn.addEventListener('click', () => closeRefPicker(true));
      }
      if (el.genRefPickerCancelBtn) {
        el.genRefPickerCancelBtn.addEventListener('click', () => closeRefPicker(true));
      }
      if (el.genRefPickerConfirmBtn) {
        el.genRefPickerConfirmBtn.addEventListener('click', confirmRefPicker);
      }
      if (el.genRefPickerOtherBtn) {
        el.genRefPickerOtherBtn.addEventListener('click', pickRefOtherFolder);
      }
      if (el.genRefPickerFolderBtn) {
        el.genRefPickerFolderBtn.addEventListener('click', () => {
          void openReferenceFolder();
        });
      }
    }
    if (api && typeof api.onReferenceChanged === 'function') {
      api.onReferenceChanged(handleReferenceFolderChanged);
    }
    if (el.genOverlay) {
      const dragHasFiles = (e) =>
        !!(e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files'));
      el.genOverlay.addEventListener('dragenter', (e) => {
        if (!gen.open || gen.mode !== 'builtin' || !dragHasFiles(e)) return;
        e.preventDefault();
        e.stopPropagation();
        el.genOverlay.classList.add('is-drop-target');
      });
      el.genOverlay.addEventListener('dragover', (e) => {
        if (!gen.open || gen.mode !== 'builtin' || !dragHasFiles(e)) return;
        e.preventDefault();
        e.stopPropagation();
        if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
        el.genOverlay.classList.add('is-drop-target');
      });
      el.genOverlay.addEventListener('dragleave', (e) => {
        if (!el.genOverlay.contains(e.relatedTarget)) {
          el.genOverlay.classList.remove('is-drop-target');
        }
      });
      el.genOverlay.addEventListener('drop', (e) => {
        void handleWorkflowDrop(e);
      });
    }
    if (el.genLoraToggle) {
      el.genLoraToggle.addEventListener('click', toggleLoraPanel);
    }
    if (el.genLoraAddBtn) {
      el.genLoraAddBtn.addEventListener('click', addLoraEntry);
    }
    if (el.genLoraPrevBtn) {
      el.genLoraPrevBtn.addEventListener('click', () => {
        if (gen.lora.index <= 0) return;
        gen.lora.index -= 1;
        renderLoraUI();
      });
    }
    if (el.genLoraNextBtn) {
      el.genLoraNextBtn.addEventListener('click', () => {
        if (gen.lora.index >= gen.lora.entries.length - 1) return;
        gen.lora.index += 1;
        renderLoraUI();
      });
    }
    if (el.genLoraPickerBtn) {
      el.genLoraPickerBtn.addEventListener('click', () => {
        if (gen.lora.loading || gen.lora.saving) return;
        gen.lora.listOpen = !gen.lora.listOpen;
        renderLoraUI();
      });
    }
    if (el.genLoraModelDec) {
      el.genLoraModelDec.addEventListener('click', () => adjustLoraStrength('model', -0.01));
    }
    if (el.genLoraModelInc) {
      el.genLoraModelInc.addEventListener('click', () => adjustLoraStrength('model', 0.01));
    }
    if (el.genLoraClipDec) {
      el.genLoraClipDec.addEventListener('click', () => adjustLoraStrength('clip', -0.01));
    }
    if (el.genLoraClipInc) {
      el.genLoraClipInc.addEventListener('click', () => adjustLoraStrength('clip', 0.01));
    }
    const bindLoraStrengthInput = (input, field) => {
      if (!input) return;
      input.addEventListener('input', () => {
        const entry = currentLoraEntry();
        if (!entry) return;
        const raw = input.value.trim();
        const num = Number(raw);
        if (raw !== '' && Number.isFinite(num)) entry[field] = num;
      });
      input.addEventListener('change', () => renderLoraUI());
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          input.blur();
        }
      });
    };
    bindLoraStrengthInput(el.genLoraModelInput, 'model');
    bindLoraStrengthInput(el.genLoraClipInput, 'clip');
    if (el.genLoraSaveBtn) {
      el.genLoraSaveBtn.addEventListener('click', () => {
        void saveLoraSettings();
      });
    }
    if (el.genLoraResetBtn) {
      el.genLoraResetBtn.addEventListener('click', () => {
        void resetLoraSettings();
      });
    }
    el.genGenerateBtn.addEventListener('click', () => {
      void generateNow();
    });
    el.genContinuousBtn.addEventListener('click', startContinuous);
    el.genCancelBtn.addEventListener('click', () => {
      void cancelNow();
    });
    el.genPreviewImg.addEventListener('click', () => {
      const item = currentItem();
      if (!item) return;
      detectItemCaseState(item);
      updateButtons();
      const list = gen.items.map((it) => ({
        url: resultUrl(it.result.file, false),
        id: it.result.id,
      }));
      const idx = Math.max(
        0,
        gen.items.findIndex((it) => it.result.id === item.result.id)
      );
      if (appBridge && typeof appBridge.openLightbox === 'function') {
        appBridge.openLightbox(list, idx, (nextIndex) => {
          const target = gen.items[nextIndex];
          if (target) selectItem(target.result.id);
        });
      }
    });
    el.genDeleteBtn.addEventListener('click', () => {
      void deleteCurrentResult();
    });
    el.genDeleteAllBtn.addEventListener('click', () => {
      void deleteAllResults();
    });
    if (el.genThumbPromptBtn) {
      el.genThumbPromptBtn.addEventListener('click', fillPromptsFromMenuItem);
    }
    document.addEventListener('mousedown', (e) => {
      if (el.genThumbMenu && !el.genThumbMenu.hidden && !el.genThumbMenu.contains(e.target)) {
        closeThumbMenu();
      }
      if (
        gen.modelMenuOpen &&
        e.target.closest &&
        !e.target.closest('.gen-model-picker')
      ) {
        closeModelMenu();
      }
    });
    el.genThumbViewport.addEventListener(
      'wheel',
      (e) => {
        if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
          el.genThumbViewport.scrollLeft += e.deltaY;
          e.preventDefault();
        }
        closeThumbMenu();
      },
      { passive: false }
    );
    el.genSaveGalleryBtn.addEventListener('click', () => {
      void saveGalleryNow();
    });
    el.genToCaseBtn.addEventListener('click', () => {
      const item = currentItem();
      if (!item || gen.addingCase) return;
      detectItemCaseState(item);
      updateButtons();
      openCaseChooser();
    });
    el.genChooserCancelBtn.addEventListener('click', () => {
      closeCaseChooser();
    });
    if (el.genChooserCloseBtn) {
      el.genChooserCloseBtn.addEventListener('click', closeCaseChooser);
    }
    if (el.genCaseChooserOverlay) {
      el.genCaseChooserOverlay.addEventListener('mousedown', (e) => {
        if (e.target === el.genCaseChooserOverlay) closeCaseChooser();
      });
    }
    el.genNewCaseBtn.addEventListener('click', () => {
      void newCaseNow();
    });
    el.genExistingCaseBtn.addEventListener('click', () => openCasePicker('add'));
    el.genCasePickCloseBtn.addEventListener('click', closeCasePicker);
    el.genCasePickOverlay.addEventListener('mousedown', (e) => {
      if (e.target === el.genCasePickOverlay) closeCasePicker();
    });
    el.genCaseSearchInput.addEventListener('input', () => {
      gen.caseQuery = el.genCaseSearchInput.value;
      renderCaseRail();
    });
    el.genCaseRailViewport.addEventListener(
      'wheel',
      (e) => {
        if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
          el.genCaseRailViewport.scrollLeft += e.deltaY;
          e.preventDefault();
        }
      },
      { passive: false }
    );
    window.addEventListener(
      'keydown',
      (e) => {
        if (e.key !== 'Escape') return;
        if (
          el.genWorkflowAlertOverlay &&
          el.genWorkflowAlertOverlay.classList.contains('open')
        ) {
          e.preventDefault();
          e.stopPropagation();
          closeWorkflowAlert();
          return;
        }
        if (
          el.genWorkflowNameOverlay &&
          el.genWorkflowNameOverlay.classList.contains('open')
        ) {
          e.preventDefault();
          e.stopPropagation();
          closeWorkflowNameDialog(true);
          return;
        }
        if (referencePickerOpen()) {
          e.preventDefault();
          e.stopPropagation();
          closeRefPicker(true);
          return;
        }
        if (gen.suggestOpen) {
          e.preventDefault();
          e.stopPropagation();
          closeSuggestDialog();
          return;
        }
        const lightbox = $('lightbox');
        if (lightbox && lightbox.classList.contains('open')) return;
        if (gen.modelMenuOpen) {
          e.preventDefault();
          e.stopPropagation();
          closeModelMenu();
        } else if (el.genThumbMenu && !el.genThumbMenu.hidden) {
          e.preventDefault();
          e.stopPropagation();
          closeThumbMenu();
        } else if (el.genCaseChooserOverlay && el.genCaseChooserOverlay.classList.contains('open')) {
          e.preventDefault();
          e.stopPropagation();
          closeCaseChooser();
        } else if (gen.pickOpen) {
          e.preventDefault();
          e.stopPropagation();
          closeCasePicker();
        } else if (gen.open) {
          e.preventDefault();
          e.stopPropagation();
          closeGen();
        }
      },
      true
    );
  }

  bindEvents();
  bindResultsCleared();
  renderRefUI();
  updateButtons();
  renderLoraUI();
  if (el.genExternalToggleBtn) el.genExternalToggleBtn.hidden = EDITION !== 'full';
  if (api && typeof api.settingsGet === 'function') {
    api
      .settingsGet()
      .then((res) => {
        const settings = res && res.settings;
        if (settings) {
          if (settings.defaultRatio) gen.defaultRatio = settings.defaultRatio;
          if (settings.defaultSize) gen.defaultSize = settings.defaultSize;
        }
        if (!gen.ratiosFilled) {
          fillRatios(gen.ratios, gen.defaultRatio, gen.defaultSize, true);
        }
      })
      .catch(() => {
        if (!gen.ratiosFilled) {
          fillRatios(gen.ratios, gen.defaultRatio, gen.defaultSize, true);
        }
      });
  } else {
    fillRatios(gen.ratios, gen.defaultRatio, gen.defaultSize, true);
  }
})();
