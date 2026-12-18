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
    genWorkflowRow: $('genWorkflowRow'),
    genWorkflowSelect: $('genWorkflowSelect'),
    genReloadWorkflowsBtn: $('genReloadWorkflowsBtn'),
    genWorkflowWarn: $('genWorkflowWarn'),
    genWorkflowWarnText: $('genWorkflowWarnText'),
    genPromptWarn: $('genPromptWarn'),
    genPromptWarnText: $('genPromptWarnText'),
    genLoraToggle: $('genLoraToggle'),
    genLoraPanel: $('genLoraPanel'),
    genLoraIndex: $('genLoraIndex'),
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
    genImportPromptBtn: $('genImportPromptBtn'),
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
    aiBalance: null,
    aiBalanceLoading: false,
    aiBalanceError: '',
    lastTokenUsage: null,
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
      index: 0,
      canRestore: false,
    },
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

  function updateWorkflowWarning() {
    if (!el.genWorkflowWarn) return;
    const wf = currentWorkflow();
    const count = wf ? Number(wf.unetCount) || 0 : 0;
    if (count > 1) {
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
  }

  function applyPromptFields(prompt, negativePrompt) {
    if (typeof prompt === 'string' && prompt.trim() !== '') el.genPositiveInput.value = prompt;
    if (typeof negativePrompt === 'string' && negativePrompt.trim() !== '') {
      el.genNegativeInput.value = negativePrompt;
    }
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
    if (el.genLoraIndex) el.genLoraIndex.textContent = count ? `第${L.index + 1}条` : '第0条';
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
      const workflowId =
        (gen.mode === 'external' ? el.genWorkflowSelect.value : '') || '';
      const res = await api.comfyLora({ workflowId });
      if (seq !== L.loadSeq) return;
      if (!res || res.ok === false) throw new Error((res && res.error) || '读取 LoRA 设置失败');
      L.mode = res.mode || gen.mode;
      L.workflowId = res.workflowId || workflowId;
      L.workflowName = res.workflowName || '';
      L.loras = Array.isArray(res.loras) ? res.loras.filter((n) => typeof n === 'string') : [];
      L.entries = Array.isArray(res.entries) ? res.entries.map(cloneLoraEntry) : [];
      L.index = 0;
      L.canRestore = res.canRestore === true;
      L.loading = false;
      renderLoraUI();
    } catch (err) {
      if (seq !== L.loadSeq) return;
      L.loading = false;
      L.entries = [];
      L.loras = [];
      L.canRestore = false;
      L.index = 0;
      const msg = errorText(err, '读取 LoRA 设置失败');
      toast(msg, 'error');
      setStatus(msg, 'error');
      renderLoraUI();
    }
  }

  function toggleLoraPanel() {
    const L = gen.lora;
    if (L.loading) return;
    L.open = !L.open;
    L.listOpen = false;
    if (!L.open) {
      L.loadSeq += 1;
      L.loading = false;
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
        workflowId: (L.mode === 'external' ? el.genWorkflowSelect.value : '') || '',
        entries,
      });
      if (!res || res.ok === false) throw new Error((res && res.error) || '保存 LoRA 设置失败');
      L.entries = Array.isArray(res.entries) ? res.entries.map(cloneLoraEntry) : entries.map(cloneLoraEntry);
      L.index = 0;
      L.canRestore = true;
      L.saving = false;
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
        workflowId: (L.mode === 'external' ? el.genWorkflowSelect.value : '') || '',
      });
      if (!res || res.ok === false) throw new Error((res && res.error) || '恢复默认 LoRA 设置失败');
      L.entries = Array.isArray(res.entries) ? res.entries.map(cloneLoraEntry) : [];
      L.index = 0;
      L.canRestore = res.canRestore === true;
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

  function fillSizes(ratioId, preferredKey) {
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
    const pick =
      preferredKey && keys.includes(preferredKey) ? preferredKey : keys[keys.length - 1] || '';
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
    const ids = workflows.map((w) => w.id);
    const pick =
      !resetChoices && ids.includes(prev)
        ? prev
        : ids.includes(defaultId)
          ? defaultId
          : ids[0] || '';
    el.genWorkflowSelect.value = pick;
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
      ? '选择用于优化提示词的 AI 模型'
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
    if (el.genOptimizeBtn) el.genOptimizeBtn.disabled = gen.optimizing;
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
        el.genAiTokens.title = '本次一键优化 Token 消耗：' + parts.join(' · ');
      } else {
        el.genAiTokens.textContent = '本次 — tokens';
        el.genAiTokens.title = '点击“一键优化”后显示本次消耗的 Token 数量';
      }
    }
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
      if (outPositive) el.genPositiveInput.value = outPositive;
      if (negative && outNegative) el.genNegativeInput.value = outNegative;
      gen.lastTokenUsage =
        res.usage && typeof res.usage === 'object'
          ? {
              promptTokens: Number(res.usage.promptTokens) || 0,
              completionTokens: Number(res.usage.completionTokens) || 0,
              totalTokens: Number(res.usage.totalTokens) || 0,
              promptCacheHitTokens: Number(res.usage.promptCacheHitTokens) || 0,
              promptCacheMissTokens: Number(res.usage.promptCacheMissTokens) || 0,
              reasoningTokens: Number(res.usage.reasoningTokens) || 0,
            }
          : null;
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
    el.genReconnectBtn.disabled = generating || preparing || gen.continuous;
    el.genReconnectBtn.dataset.connState = preparing
      ? 'starting'
      : gen.connected
        ? 'on'
        : 'off';
    el.genReconnectBtn.title = preparing
      ? '正在启动 ComfyUI…'
      : gen.connected
        ? '已连接 ComfyUI，点击重新检测'
        : gen.mode === 'builtin'
          ? '启动内置 ComfyUI'
          : '检测外部 ComfyUI';
    el.genReloadWorkflowsBtn.disabled = generating || preparing || gen.continuous || !gen.connected;
    el.genWorkflowSelect.disabled = generating || preparing || gen.workflows.length === 0;
    el.genRatioSelect.disabled = generating || preparing;
    el.genSizeSelect.disabled = generating || preparing;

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
    if (el.genImportPromptBtn) el.genImportPromptBtn.disabled = gen.addingCase || gen.importingPrompt;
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
    gen.connected = true;
    gen.workflows = Array.isArray(res.workflows) ? res.workflows : [];
    fillWorkflows(gen.workflows, res.defaultId, resetChoices || gen.workflows.length === 0);
    fillRatios(res.ratios, res.defaultRatio, res.defaultSize, resetChoices);
    updateWorkflowWarning();
    if (el.genWorkflowRow) el.genWorkflowRow.hidden = res.mode === 'builtin';
    if (gen.lora.open) void loadLoraState();
    if (res.mode === 'builtin') {
      setInstanceText('已连接内置 ComfyUI · 使用内置工作流');
    } else if (res.instance) {
      setInstanceText(
        `已连接外部 ComfyUI · ${res.instance.baseURL || ''}`
      );
    }
    updateButtons();
    setStatus(
      gen.workflows.length
        ? res.mode === 'builtin'
          ? '已就绪：使用内置工作流'
          : `已检测到 ${gen.workflows.length} 个可用工作流`
        : '当前外部 ComfyUI 的工作流文件夹里没有可用工作流'
    );
    return res;
  }

  async function ensureConnected(auto, forceReload, allowLaunch = true) {
    if (isBusy()) return;
    const info = await refreshStatus();
    if (info.healthy) {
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
    if (!el.genWorkflowSelect.value) {
      setStatus('请先选择工作流', 'error');
      return false;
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
    openOverlay(el.genOverlay);
    if (!isBusy()) {
      fillRatios(gen.ratios, gen.defaultRatio, gen.defaultSize, true);
    }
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
    gen.lora.open = false;
    gen.lora.listOpen = false;
    gen.lora.loadSeq += 1;
    gen.lora.loading = false;
    renderLoraUI();
    closeOverlay(el.genOverlay);
    gen.open = false;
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
      void ensureConnected(false, true);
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
      let dragChanged = false;
      let dragEffort = '';
      let downButton = null;
      let suppressClick = false;
      let suppressTimer = null;
      const effortButtons = () =>
        Array.from(el.genEffortBar.querySelectorAll('button[data-effort]'));
      const effortButtonAt = (clientX) => {
        let best = null;
        let bestDist = Infinity;
        for (const btn of effortButtons()) {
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
        positionEffortIndicator(effort);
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
        if (e.button !== 0 || gen.optimizing) return;
        downButton = e.target.closest && e.target.closest('button[data-effort]');
        dragging = true;
        dragPointerId = e.pointerId;
        dragChanged = false;
        dragEffort = (gen.ai && gen.ai.effort) || 'High';
        try {
          el.genEffortBar.setPointerCapture(e.pointerId);
        } catch {
          /* 合成事件可能无法捕获指针 */
        }
      });
      el.genEffortBar.addEventListener('pointermove', (e) => {
        if (!dragging || e.pointerId !== dragPointerId || gen.optimizing) return;
        const btn = effortButtonAt(e.clientX);
        if (!btn || btn.dataset.effort === dragEffort) return;
        if (btn.disabled) return;
        dragEffort = btn.dataset.effort;
        dragChanged = true;
        paintEffort(dragEffort);
        void changeAiEffort(dragEffort);
      });
      const endDrag = (e, allowTap) => {
        if (!dragging || e.pointerId !== dragPointerId) return;
        dragging = false;
        dragPointerId = null;
        const tapButton = downButton;
        downButton = null;
        try {
          if (el.genEffortBar.hasPointerCapture(e.pointerId)) {
            el.genEffortBar.releasePointerCapture(e.pointerId);
          }
        } catch {
          /* ignore */
        }
        if (dragChanged || (allowTap && tapButton && !tapButton.disabled)) {
          if (!dragChanged && allowTap && tapButton && !tapButton.disabled) {
            void changeAiEffort(tapButton.dataset.effort);
          }
          dragChanged = false;
          suppressClick = true;
          if (suppressTimer) clearTimeout(suppressTimer);
          suppressTimer = setTimeout(() => {
            suppressClick = false;
          }, 0);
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
    el.genReloadWorkflowsBtn.addEventListener('click', () => {
      void reloadWorkflowsNow();
    });
    if (el.genImportPromptBtn) {
      el.genImportPromptBtn.addEventListener('click', () => openCasePicker('import'));
    }
    el.genRatioSelect.addEventListener('change', () => {
      fillSizes(el.genRatioSelect.value, null);
    });
    el.genWorkflowSelect.addEventListener('change', () => {
      updateWorkflowWarning();
      if (gen.lora.open) {
        gen.lora.listOpen = false;
        void loadLoraState();
      }
    });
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
  updateButtons();
  renderLoraUI();
  if (el.genExternalToggleBtn) el.genExternalToggleBtn.hidden = EDITION !== 'full';
  if (api && typeof api.settingsGet === 'function') {
    api
      .settingsGet()
      .then((res) => {
        const settings = res && res.settings;
        if (!settings) return;
        if (settings.defaultRatio) gen.defaultRatio = settings.defaultRatio;
        if (settings.defaultSize) gen.defaultSize = settings.defaultSize;
        if (!gen.ratiosFilled) {
          fillRatios(gen.ratios, gen.defaultRatio, gen.defaultSize, true);
        }
      })
      .catch(() => {});
  }
})();
