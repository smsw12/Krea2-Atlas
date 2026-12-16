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

  const el = {
    openGenBtn: $('openGenBtn'),
    genOverlay: $('genOverlay'),
    genCloseBtn: $('genCloseBtn'),
    genInstanceText: $('genInstanceText'),
    genConfigToggleBtn: $('genConfigToggleBtn'),
    genReconnectBtn: $('genReconnectBtn'),
    genConfigPanel: $('genConfigPanel'),
    genConfigUrl: $('genConfigUrl'),
    genConfigDir: $('genConfigDir'),
    genConfigSaveBtn: $('genConfigSaveBtn'),
    genWorkflowSelect: $('genWorkflowSelect'),
    genReloadWorkflowsBtn: $('genReloadWorkflowsBtn'),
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
    ratios: FALLBACK_RATIOS,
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
    return {
      result,
      adopted: null,
      savedGallery: false,
      caseAdded: false,
    };
  }

  function applyPromptFields(prompt, negativePrompt) {
    if (typeof prompt === 'string' && prompt.trim() !== '') el.genPositiveInput.value = prompt;
    if (typeof negativePrompt === 'string' && negativePrompt.trim() !== '') {
      el.genNegativeInput.value = negativePrompt;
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
      ? '正在拉起 Krea2 实例…'
      : gen.connected
        ? '已连接 Krea2 实例，点击重新检测'
        : '检测并拉起 Krea2 实例';
    el.genReloadWorkflowsBtn.disabled = generating || preparing || gen.continuous || !gen.connected;
    el.genConfigSaveBtn.disabled = generating || preparing || gen.continuous;
    el.genWorkflowSelect.disabled = generating || preparing || gen.workflows.length === 0;
    el.genRatioSelect.disabled = generating || preparing;
    el.genSizeSelect.disabled = generating || preparing;

    const item = currentItem();
    el.genSaveGalleryBtn.textContent =
      item && item.savedGallery ? '已保存到画廊' : '保存到画廊';
    el.genSaveGalleryBtn.disabled =
      !item || item.savedGallery || gen.savingGallery || gen.addingCase;
    el.genToCaseBtn.textContent = item && item.caseAdded ? '已存为案例' : '存为案例';
    el.genToCaseBtn.disabled =
      !item || item.caseAdded || gen.addingCase || generating || preparing;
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
      instance: res.instance || null,
      error: res.error || '',
    };
    gen.connected = info.found && info.healthy;
    const label = (info.instance && (info.instance.label || info.instance.id)) || 'Krea2';
    const base = (info.instance && info.instance.baseURL) || '';
    if (info.healthy) {
      setInstanceText(`已连接：${label} · ${base}${info.version ? ' · v' + info.version : ''}`);
    } else if (info.found) {
      setInstanceText(`已找到 ${label}（${base}），尚未连接`);
    } else {
      setInstanceText('未检测到 Krea 实例，可点击“启动 / 连接”或“手动配置”');
    }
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
    if (res.instance) {
      setInstanceText(
        `已连接：${res.instance.label || res.instance.id || 'Krea2'} · ${res.instance.baseURL || ''}`
      );
    }
    updateButtons();
    setStatus(
      gen.workflows.length
        ? `已检测到 ${gen.workflows.length} 个可用工作流`
        : '没有检测到可用的 Krea2 工作流'
    );
    return res;
  }

  async function ensureConnected(auto, forceReload) {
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
      if (auto) {
        setStatus('未检测到 Krea2 实例。可点击“手动配置”填写地址或安装目录，再点“启动 / 连接”。');
      } else {
        setStatus('未检测到名字含 Krea 的实例，请手动填写 ComfyUI 地址或安装目录', 'error');
        el.genConfigPanel.hidden = false;
        el.genConfigToggleBtn.setAttribute('aria-expanded', 'true');
      }
      updateButtons();
      return;
    }
    gen.preparing = true;
    updateButtons();
    setStatus('正在启动 Krea2 实例…（首次启动可能需要几十秒，请稍候）');
    try {
      const res = await api.comfyPrepare();
      if (!res || !res.ok) throw new Error((res && res.error) || '启动 Krea2 失败');
      setStatus('实例已连接，正在读取工作流…');
      await refreshStatus();
      await loadWorkflows({ resetChoices: gen.workflows.length === 0 });
    } catch (err) {
      gen.connected = false;
      const msg = errorText(err, '启动 Krea2 失败');
      setStatus(msg, 'error');
      if (!auto) toast(msg, 'error');
    } finally {
      gen.preparing = false;
      updateButtons();
    }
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
    if (item) showResult(item.result);
    else clearResult();
  }

  function selectItem(id) {
    const item = gen.items.find((it) => it.result.id === id);
    if (!item) return;
    closeThumbMenu();
    gen.currentId = id;
    closeCaseChooser();
    renderResultArea();
  }

  function addResult(result) {
    let item = gen.items.find((it) => it.result.id === result.id);
    if (item) item.result = result;
    else {
      item = makeItem(result);
      gen.items.push(item);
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
    if (!item || item.savedGallery || gen.savingGallery || gen.addingCase) return;
    const result = item.result;
    gen.savingGallery = true;
    setStatus('正在保存到画廊…');
    updateButtons();
    try {
      const res = await api.comfySaveToGallery(result.id);
      if (!res || !res.ok) throw new Error((res && res.error) || '保存到画廊失败');
      item.savedGallery = true;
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

  async function ensureAdopted(item) {
    if (item.adopted) return item.adopted;
    const res = await api.comfyAdopt(item.result.id);
    if (!res || !res.ok) throw new Error((res && res.error) || '保存生成图失败');
    item.adopted = { image: res.image, cover: res.cover, meta: res.meta || item.result };
    return item.adopted;
  }

  async function newCaseNow() {
    const item = currentItem();
    if (!item || item.caseAdded || gen.addingCase) return;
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
      if (!item || item.caseAdded || gen.addingCase || gen.importingPrompt) return;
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
    if (!item || item.caseAdded || gen.addingCase) return;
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
      gen.pickOpen = false;
      closeOverlay(el.genCasePickOverlay);
      el.genCaseRail.replaceChildren();
      if (currentItem() === item) closeCaseChooser();
      setStatus(`已添加到案例「${added.title}」`, 'success');
      toast(`已添加到案例「${added.title}」`);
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

  async function saveConfigNow() {
    if (isBusy()) return;
    const baseURL = el.genConfigUrl.value.trim();
    const installDir = el.genConfigDir.value.trim();
    try {
      const res = await api.comfyConfigure({ baseURL, installDir, label: '' });
      if (!res || !res.ok) throw new Error((res && res.error) || '保存配置失败');
      setStatus('配置已保存，正在连接…');
      el.genConfigPanel.hidden = true;
      el.genConfigToggleBtn.setAttribute('aria-expanded', 'false');
      gen.workflows = [];
      gen.connected = false;
      updateButtons();
      await ensureConnected(false, true);
      if (gen.connected) {
        el.genConfigUrl.value = '';
        el.genConfigDir.value = '';
      }
    } catch (err) {
      const msg = errorText(err, '保存配置失败');
      setStatus(msg, 'error');
      toast(msg, 'error');
    }
  }

  async function reloadWorkflowsNow() {
    if (isBusy()) return;
    try {
      const info = await refreshStatus();
      if (!info.healthy) {
        await ensureConnected(false, true);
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
      toast('桌面接口不可用，请通过 Krea2图鉴.exe 启动', 'error');
      return;
    }
    gen.open = true;
    openOverlay(el.genOverlay);
    if (!gen.ratiosFilled) fillRatios(FALLBACK_RATIOS, 'vertical', '1280x720', true);
    closeCaseChooser();
    closeThumbMenu();
    updateButtons();
    if (gen.preparing) {
      setStatus('正在启动 Krea2 实例…（首次启动可能需要几十秒，请稍候）');
    } else if (gen.generating) {
      const secs = Math.floor((Date.now() - gen.generatingStart) / 1000);
      setStatus(`正在生成… 已用 ${secs} 秒`);
    } else if (gen.continuous) {
      /* 连续生成进行中，保留当前状态文案 */
    } else {
      setStatus('');
      void ensureConnected(true, false);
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
    closeOverlay(el.genOverlay);
    gen.open = false;
    closeCaseChooser();
    updateButtons();
  }

  function bindEvents() {
    if (!el.openGenBtn || !el.genOverlay) return;
    el.openGenBtn.addEventListener('click', openGen);
    el.genCloseBtn.addEventListener('click', closeGen);
    el.genOverlay.addEventListener('mousedown', (e) => {
      if (e.target === el.genOverlay) closeGen();
    });
    el.genConfigToggleBtn.addEventListener('click', () => {
      const hidden = !el.genConfigPanel.hidden;
      el.genConfigPanel.hidden = hidden;
      el.genConfigToggleBtn.setAttribute('aria-expanded', hidden ? 'false' : 'true');
      if (!hidden) el.genConfigUrl.focus();
    });
    el.genConfigSaveBtn.addEventListener('click', () => {
      void saveConfigNow();
    });
    el.genReconnectBtn.addEventListener('click', () => {
      void ensureConnected(false, true);
    });
    el.genReloadWorkflowsBtn.addEventListener('click', () => {
      void reloadWorkflowsNow();
    });
    if (el.genImportPromptBtn) {
      el.genImportPromptBtn.addEventListener('click', () => openCasePicker('import'));
    }
    el.genRatioSelect.addEventListener('change', () => {
      fillSizes(el.genRatioSelect.value, null);
    });
    el.genGenerateBtn.addEventListener('click', () => {
      void generateNow();
    });
    el.genContinuousBtn.addEventListener('click', startContinuous);
    el.genCancelBtn.addEventListener('click', () => {
      void cancelNow();
    });
    el.genPreviewImg.addEventListener('click', () => {
      const result = currentResult();
      if (!result) return;
      if (appBridge && typeof appBridge.openLightbox === 'function') {
        appBridge.openLightbox(resultUrl(result.file, false));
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
      if (!item || item.caseAdded || gen.addingCase) return;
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
        if (el.genThumbMenu && !el.genThumbMenu.hidden) {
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
  updateButtons();
})();
