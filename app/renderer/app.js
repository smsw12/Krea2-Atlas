'use strict';

(() => {
  const api = window.krea;
  const $ = (id) => document.getElementById(id);

  const COVER_SIZE = 512;
  const COVER_QUALITY = 0.92;
  const MAX_IMAGES = 24;
  const MAX_MEDIA_BYTES = 80 * 1024 * 1024;
  const MAX_UNDO = 400;
  const BURST_GAP = 700;

  const IMG_MIME = new Set([
    'image/png',
    'image/jpeg',
    'image/webp',
    'image/gif',
    'image/bmp',
    'image/avif',
  ]);
  const EXT_MIME = {
    png: 'image/png',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    webp: 'image/webp',
    gif: 'image/gif',
    bmp: 'image/bmp',
    avif: 'image/avif',
  };
  const ACCEPT_EXT = new Set(Object.keys(EXT_MIME));

  const el = {
    rail: $('rail'),
    railViewport: $('railViewport'),
    caseCount: $('caseCount'),
    searchInput: $('searchInput'),
    searchClearBtn: $('searchClearBtn'),
    openGalleryBtn: $('openGalleryBtn'),
    dataPath: $('dataPath'),

    detailOverlay: $('detailOverlay'),
    detailBody: $('detailBody'),
    detailBackBtn: $('detailBackBtn'),
    titleInput: $('titleInput'),
    dirtyState: $('dirtyState'),
    deleteCaseBtn: $('deleteCaseBtn'),
    saveCaseBtn: $('saveCaseBtn'),

    partCover: $('partCover'),
    coverSlot: $('coverSlot'),
    coverPreview: $('coverPreview'),
    coverHoverText: $('coverHoverText'),
    changeCoverBtn: $('changeCoverBtn'),
    coverFileInput: $('coverFileInput'),

    gallery: $('gallery'),
    galleryFileInput: $('galleryFileInput'),

    undoBtn: $('undoBtn'),
    redoBtn: $('redoBtn'),
    historyBtn: $('historyBtn'),
    historyCount: $('historyCount'),
    promptStats: $('promptStats'),
    promptInput: $('promptInput'),
    negativePromptToggle: $('negativePromptToggle'),
    negativePromptInput: $('negativePromptInput'),
    promptInputs: $('promptInputs'),
    negativeField: $('negativeField'),
    promptLen: $('promptLen'),

    historyOverlay: $('historyOverlay'),
    historyList: $('historyList'),
    historyCloseBtn: $('historyCloseBtn'),

    cropOverlay: $('cropOverlay'),
    cropCloseBtn: $('cropCloseBtn'),
    cropStage: $('cropStage'),
    cropImg: $('cropImg'),
    cropFrame: $('cropFrame'),
    cropZoom: $('cropZoom'),
    cropZoomVal: $('cropZoomVal'),
    cropResetBtn: $('cropResetBtn'),
    cropCancelBtn: $('cropCancelBtn'),
    cropConfirmBtn: $('cropConfirmBtn'),

    lightbox: $('lightbox'),
    lightboxImg: $('lightboxImg'),
    lightboxCloseBtn: $('lightboxCloseBtn'),

    galleryOverlay: $('galleryOverlay'),
    galleryPanel: $('galleryPanel'),
    galleryCloseBtn: $('galleryCloseBtn'),
    galleryRefreshBtn: $('galleryRefreshBtn'),
    galleryFolderBtn: $('galleryFolderBtn'),
    galleryDeleteBtn: $('galleryDeleteBtn'),
    galleryDeleteLabel: $('galleryDeleteLabel'),
    galleryHint: $('galleryHint'),
    galleryDeleteBar: $('galleryDeleteBar'),
    gallerySelectedCount: $('gallerySelectedCount'),
    galleryConfirmDeleteBtn: $('galleryConfirmDeleteBtn'),
    galleryCancelDeleteBtn: $('galleryCancelDeleteBtn'),
    galleryCount: $('galleryCount'),
    galleryPath: $('galleryPath'),
    galleryGrid: $('galleryGrid'),

    pickerOverlay: $('pickerOverlay'),
    pickerPanel: $('pickerPanel'),
    pickerCloseBtn: $('pickerCloseBtn'),
    pickerTitle: $('pickerTitle'),
    pickerHint: $('pickerHint'),
    pickerCount: $('pickerCount'),
    pickerOtherBtn: $('pickerOtherBtn'),
    pickerGrid: $('pickerGrid'),
    pickerSelectedCount: $('pickerSelectedCount'),
    pickerCancelBtn: $('pickerCancelBtn'),
    pickerConfirmBtn: $('pickerConfirmBtn'),

    modalLayer: $('modalLayer'),
    modalTitle: $('modalTitle'),
    modalText: $('modalText'),
    modalActions: $('modalActions'),

    toastRoot: $('toastRoot'),
  };

  const state = {
    library: { version: 1, cases: [] },
    dataDir: '',
    draft: null,
    undoStack: [],
    redoStack: [],
    lastPromptSnapshot: null,
    lastBurst: 0,
    lastBurstKey: '',
    lastPromptField: 'positive',
    saving: false,
    closing: false,
    modalResolve: null,
    modalCancelValue: 'cancel',
    crop: null,
    lastSentDirty: false,
    searchQuery: '',
    galleryFiles: [],
    galleryDir: '',
    galleryLoaded: false,
    galleryLoading: false,
    galleryDeleteMode: false,
    gallerySelection: new Set(),
    galleryDeleting: false,
    picker: null,
    openingDetail: false,
  };

  /* ───────── 工具函数 ───────── */

  function mediaUrl(file) {
    return 'krea-media://media/' + encodeURIComponent(file);
  }

  function mediaThumbUrl(file) {
    return mediaUrl(file) + '?thumb=1';
  }

  function galleryMediaUrl(name) {
    return 'krea-media://gallery/' + encodeURIComponent(name);
  }

  function galleryThumbUrl(file) {
    const name = typeof file === 'string' ? file : file && file.name;
    const mtime = file && typeof file.mtimeMs === 'number' ? Math.round(file.mtimeMs) : 0;
    return galleryMediaUrl(name) + '?thumb=1' + (mtime ? '&v=' + mtime : '');
  }

  function formatTime(ts) {
    const d = new Date(ts);
    if (Number.isNaN(d.getTime())) return '';
    const p = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(
      d.getMinutes()
    )}`;
  }

  function toast(message, kind = '') {
    const node = document.createElement('div');
    node.className = 'toast' + (kind ? ' ' + kind : '');
    node.textContent = message;
    el.toastRoot.appendChild(node);
    while (el.toastRoot.children.length > 3) {
      el.toastRoot.firstElementChild.remove();
    }
    const life = kind === 'error' ? 4200 : 2600;
    setTimeout(() => {
      node.classList.add('leaving');
      setTimeout(() => node.remove(), 320);
    }, life);
  }

  function openOverlay(node) {
    node.classList.add('open');
  }

  function closeOverlay(node) {
    node.classList.remove('open');
  }

  function isBlobUrl(url) {
    return typeof url === 'string' && url.startsWith('blob:');
  }

  function isAcceptedImageFile(file) {
    if (!file) return false;
    const type = (file.type || '').toLowerCase();
    if (IMG_MIME.has(type)) return true;
    if (type && type !== 'application/octet-stream') return false;
    const m = String(file.name || '').match(/\.([a-z0-9]+)$/i);
    return !!(m && ACCEPT_EXT.has(m[1].toLowerCase()));
  }

  function mimeForImage(img) {
    const type = (img.blob && img.blob.type ? img.blob.type : '').toLowerCase();
    if (IMG_MIME.has(type)) return type;
    const m = String(img.name || '').match(/\.([a-z0-9]+)$/i);
    return (m && EXT_MIME[m[1].toLowerCase()]) || 'application/octet-stream';
  }

  /* ───────── 草稿与脏状态 ───────── */

  function makeNewDraft() {
    const now = Date.now();
    return {
      id: null,
      title: '',
      prompt: '',
      negativePrompt: '',
      hasNegativePrompt: false,
      cover: null,
      images: [],
      promptHistory: [],
      createdAt: now,
      updatedAt: now,
      base: null,
      hasStaged: false,
    };
  }

  function makeDraftFromCase(c) {
    return {
      id: c.id,
      title: c.title || '',
      prompt: c.prompt || '',
      negativePrompt: c.negativePrompt || '',
      hasNegativePrompt: c.hasNegativePrompt === true,
      cover: c.cover
        ? { file: c.cover, blob: null, url: mediaUrl(c.cover), isNew: false, name: c.cover }
        : null,
      images: (c.images || []).map((f) => ({
        file: f,
        blob: null,
        url: mediaUrl(f),
        isNew: false,
        name: f,
      })),
      promptHistory: Array.isArray(c.promptHistory) ? c.promptHistory.slice() : [],
      createdAt: c.createdAt || Date.now(),
      updatedAt: c.updatedAt || Date.now(),
      base: null,
      hasStaged: false,
    };
  }

  function coverKey(cover) {
    if (!cover) return '';
    return cover.isNew ? 'new:' + cover.url : 'file:' + cover.file;
  }

  function imagesKey(images) {
    return images.map((img) => (img.isNew ? 'new:' + img.url : 'file:' + img.file)).join('|');
  }

  function snapshotDraft(draft) {
    draft.base = {
      title: draft.title,
      prompt: draft.prompt,
      negativePrompt: draft.negativePrompt,
      hasNegativePrompt: !!draft.hasNegativePrompt,
      coverKey: coverKey(draft.cover),
      imagesKey: imagesKey(draft.images),
    };
  }

  function computeDirty() {
    const d = state.draft;
    if (!d || !d.base) return false;
    return (
      d.title !== d.base.title ||
      d.prompt !== d.base.prompt ||
      d.negativePrompt !== d.base.negativePrompt ||
      !!d.hasNegativePrompt !== !!d.base.hasNegativePrompt ||
      coverKey(d.cover) !== d.base.coverKey ||
      imagesKey(d.images) !== d.base.imagesKey
    );
  }

  function syncDirty() {
    const dirty = computeDirty();
    el.dirtyState.textContent = dirty ? '未保存' : '已保存';
    el.dirtyState.classList.toggle('dirty', dirty);
    if (state.lastSentDirty !== dirty) {
      state.lastSentDirty = dirty;
      if (api) api.setDirty(dirty);
    }
  }

  function revokeDraftMedia(draft) {
    if (draft.cover && isBlobUrl(draft.cover.url)) URL.revokeObjectURL(draft.cover.url);
    for (const img of draft.images) {
      if (isBlobUrl(img.url)) URL.revokeObjectURL(img.url);
    }
  }

  /* ───────── 主页面展示横列 ───────── */

  /** 只切换卡片的显示/隐藏，不重建 DOM，搜索时不会反复解码封面或重放动画 */
  function applySearchFilter() {
    const query = state.searchQuery.trim();
    const needle = query.toLowerCase();
    const allCases = state.library.cases || [];
    let shown = 0;
    for (const node of el.rail.querySelectorAll('.case-card:not(.add-card)')) {
      const title = node.dataset.search || '';
      const match = !needle || title.includes(needle);
      node.hidden = !match;
      if (match) shown += 1;
    }
    const add = el.rail.querySelector('.add-card');
    if (add) add.hidden = !!needle;
    const empty = el.rail.querySelector('.rail-empty');
    if (empty) {
      const isEmpty = !!needle && shown === 0;
      empty.hidden = !isEmpty;
      if (isEmpty) {
        empty.querySelector('strong').textContent = '没有找到匹配的案例';
        empty.querySelector('span').textContent = `没有名称包含“${query}”的案例，换个关键词试试`;
      }
    }
    el.caseCount.textContent = needle ? `${shown} / ${allCases.length} 个案例` : `${allCases.length} 个案例`;
  }

  function renderRail() {
    const allCases = state.library.cases || [];
    el.rail.replaceChildren();
    const frag = document.createDocumentFragment();

    allCases.forEach((c, i) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'case-card';
      btn.dataset.caseId = c.id;
      btn.dataset.search = String(c.title || '未命名案例').toLowerCase();
      btn.style.setProperty('--d', `${Math.min(i * 0.05, 0.4)}s`);
      btn.title = c.title || '未命名案例';

      const cover = document.createElement('div');
      cover.className = 'card-cover';
      if (c.cover) {
        const img = document.createElement('img');
        img.src = mediaUrl(c.cover);
        img.alt = c.title || '封面';
        img.draggable = false;
        img.loading = 'lazy';
        img.decoding = 'async';
        cover.appendChild(img);
      } else {
        const empty = document.createElement('div');
        empty.className = 'card-cover-empty';
        empty.textContent = '暂无封面';
        cover.appendChild(empty);
      }

      const meta = document.createElement('div');
      meta.className = 'card-meta';
      const title = document.createElement('div');
      title.className = 'card-title';
      title.textContent = c.title || '未命名案例';
      const sub = document.createElement('div');
      sub.className = 'card-sub';
      sub.textContent = `${(c.images || []).length} 张图片`;
      meta.append(title, sub);

      btn.append(cover, meta);
      btn.addEventListener('click', () => openDetail(c.id));
      frag.appendChild(btn);
    });

    const add = document.createElement('button');
    add.type = 'button';
    add.className = 'case-card add-card';
    add.title = '添加新案例';
    const inner = document.createElement('div');
    inner.className = 'add-inner';
    const plus = document.createElement('span');
    plus.className = 'add-plus';
    plus.innerHTML = '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>';
    const label = document.createElement('span');
    label.className = 'add-label';
    label.textContent = '新建案例';
    inner.append(plus, label);
    add.appendChild(inner);
    add.addEventListener('click', () => openDetail(null));
    frag.appendChild(add);

    const empty = document.createElement('div');
    empty.className = 'rail-empty';
    empty.hidden = true;
    const strong = document.createElement('strong');
    strong.textContent = '没有找到匹配的案例';
    const small = document.createElement('span');
    small.textContent = '';
    empty.append(strong, small);
    frag.appendChild(empty);

    el.rail.appendChild(frag);
    applySearchFilter();
  }

  /* ───────── 详情页 ───────── */

  function beginDetail(saved) {
    const draft = saved ? makeDraftFromCase(saved) : makeNewDraft();
    state.draft = draft;
    state.undoStack = [];
    state.redoStack = [];
    state.lastPromptSnapshot = promptSnapshot(draft);
    state.lastBurst = 0;
    state.lastBurstKey = '';
    state.lastPromptField = 'positive';

    el.titleInput.value = draft.title;
    el.promptInput.value = draft.prompt;
    el.negativePromptInput.value = draft.negativePrompt;
    el.negativePromptToggle.checked = draft.hasNegativePrompt;
    el.deleteCaseBtn.hidden = !draft.id;
    el.detailBody.scrollTop = 0;

    snapshotDraft(draft);
    renderCover();
    renderGallery();
    syncPromptMode();
    renderHistoryMeta();
    updateUndoUI();
    syncDirty();
    openOverlay(el.detailOverlay);

    if (!saved) {
      setTimeout(() => {
        if (state.draft) el.titleInput.focus();
      }, 80);
    }
  }

  function openDetail(caseId) {
    if (state.draft || state.openingDetail) return;
    if (!caseId) {
      beginDetail(null);
      return;
    }
    const summary = (state.library.cases || []).find((c) => c.id === caseId) || null;
    if (!summary) {
      toast('这个案例已经不存在了', 'error');
      renderRail();
      return;
    }
    state.openingDetail = true;
    (async () => {
      try {
        let saved = null;
        if (api && api.getCase) {
          const res = await api.getCase(caseId);
          if (!res || !res.ok) throw new Error((res && res.error) || '读取案例失败');
          saved = res.caseRecord;
        } else {
          saved = summary;
        }
        if (!saved) throw new Error('这个案例已经不存在了');
        if (state.draft) return;
        beginDetail(saved);
      } catch (err) {
        toast(err && err.message ? err.message : '读取案例失败', 'error');
        renderRail();
      } finally {
        state.openingDetail = false;
      }
    })();
  }

  function closeDetail() {
    const draft = state.draft;
    const hadStaged = !!(draft && draft.hasStaged);
    if (draft) revokeDraftMedia(draft);
    state.draft = null;
    state.undoStack = [];
    state.redoStack = [];
    state.lastPromptSnapshot = null;
    state.lastBurst = 0;
    state.lastBurstKey = '';
    state.lastPromptField = 'positive';

    if (el.historyOverlay.classList.contains('open')) closeHistory();
    if (state.picker) closeGalleryPicker(true);
    if (state.crop) closeCrop();
    if (el.lightbox.classList.contains('open')) closeLightbox();
    closeOverlay(el.detailOverlay);
    el.coverSlot.classList.remove('has-cover');
    el.coverPreview.removeAttribute('src');
    el.gallery.replaceChildren();

    syncDirty();
    renderRail();
    if (hadStaged && api && api.cleanupMedia) {
      Promise.resolve(api.cleanupMedia()).catch(() => {});
    }
  }

  async function requestCloseDetail() {
    const draft = state.draft;
    if (!draft || state.closing) return;
    if (!computeDirty()) {
      closeDetail();
      return;
    }
    state.closing = true;
    let choice = 'cancel';
    try {
      choice = await askModal({
        title: '当前案例有未保存的修改',
        text: '离开这个页面之前，要先把这些修改保存下来吗？',
        cancelValue: 'cancel',
        buttons: [
          { label: '继续编辑', value: 'cancel', kind: 'ghost' },
          { label: '不保存', value: 'discard', kind: 'ghost' },
          { label: '保存并关闭', value: 'save', kind: 'primary' },
        ],
      });
    } finally {
      state.closing = false;
    }
    if (!state.draft || state.draft !== draft) return;
    if (choice === 'save') {
      await saveDraft();
    } else if (choice === 'discard') {
      closeDetail();
    }
  }

  async function saveDraft() {
    const draft = state.draft;
    if (!draft) return false;
    if (state.saving) return false;
    state.saving = true;
    el.saveCaseBtn.disabled = true;
    el.saveCaseBtn.classList.add('is-busy');
    const wasNew = !draft.id;
    try {
      const title = el.titleInput.value.trim();
      const prompt = el.promptInput.value;
      const negativePrompt = el.negativePromptInput.value;
      const hasNegativePrompt = !!el.negativePromptToggle.checked;
      draft.title = el.titleInput.value;
      draft.prompt = prompt;
      draft.negativePrompt = negativePrompt;
      draft.hasNegativePrompt = hasNegativePrompt;

      /* 1. 新封面先写入媒体目录 */
      let coverFile = draft.cover ? draft.cover.file || null : null;
      if (draft.cover && draft.cover.isNew) {
        const buffer = await draft.cover.blob.arrayBuffer();
        const res = await api.importMedia(
          [{ buffer, mime: draft.cover.blob.type || 'image/jpeg' }],
          'cover'
        );
        if (!res || !res.ok) throw new Error((res && res.error) || '封面保存失败');
        const file = res.files && res.files[0] && res.files[0].file;
        if (!file) throw new Error('封面保存失败');
        coverFile = file;
        const oldUrl = draft.cover.url;
        const name = draft.cover.name;
        draft.cover = { file, blob: null, url: mediaUrl(file), isNew: false, name };
        if (isBlobUrl(oldUrl)) URL.revokeObjectURL(oldUrl);
      }

      /* 2. 新图片批量写入媒体目录 */
      const pending = draft.images.filter((img) => img.isNew);
      const uploaded = new Map();
      if (pending.length) {
        const items = [];
        for (const img of pending) {
          let sourcePath = '';
          try {
            sourcePath =
              img.sourcePath || (img.blob && api.getFilePath ? api.getFilePath(img.blob) : '');
          } catch {
            sourcePath = '';
          }
          if (sourcePath) {
            items.push({ path: sourcePath, name: img.name || '', mime: mimeForImage(img) });
          } else {
            if (!img.blob) throw new Error('图片数据无效，请重新选择图片');
            const buffer = await img.blob.arrayBuffer();
            items.push({ buffer, mime: mimeForImage(img), name: img.name || '' });
          }
        }
        const res = await api.importMedia(items, 'image');
        if (!res || !res.ok) throw new Error((res && res.error) || '图片保存失败');
        const files = res.files || [];
        if (files.length !== pending.length) throw new Error('图片保存失败');
        pending.forEach((img, i) => uploaded.set(img, files[i].file));
      }
      for (const img of draft.images) {
        if (img.isNew) {
          const file = uploaded.get(img);
          const oldUrl = img.url;
          img.file = file;
          img.isNew = false;
          img.blob = null;
          img.sourcePath = '';
          img.url = mediaUrl(file);
          if (isBlobUrl(oldUrl)) URL.revokeObjectURL(oldUrl);
        }
        if (img.staged) img.staged = false;
        img.sourcePath = '';
      }
      const nameByFile = new Map();
      for (const img of draft.images) {
        if (img.file && img.name) nameByFile.set(img.file, img.name);
      }

      /* 3. 提交案例记录 */
      const payload = {
        title,
        prompt,
        negativePrompt,
        hasNegativePrompt,
        cover: coverFile,
        images: draft.images.map((i) => i.file).filter(Boolean),
      };
      if (draft.id) payload.id = draft.id;
      const res = await api.saveCase(payload);
      if (!res || !res.ok) throw new Error((res && res.error) || '保存失败');
      state.library = res.library || state.library;
      const rec = res.caseRecord;
      if (rec) {
        draft.id = rec.id;
        draft.title = rec.title;
        draft.prompt = rec.prompt;
        draft.negativePrompt = rec.negativePrompt || '';
        draft.hasNegativePrompt = rec.hasNegativePrompt === true;
        el.titleInput.value = rec.title;
        el.promptInput.value = rec.prompt;
        el.negativePromptInput.value = draft.negativePrompt;
        el.negativePromptToggle.checked = draft.hasNegativePrompt;
        state.lastPromptSnapshot = promptSnapshot(draft);
        state.lastBurst = 0;
        state.lastBurstKey = '';
        syncPromptMode();
        el.deleteCaseBtn.hidden = false;

        draft.cover = rec.cover
          ? {
              file: rec.cover,
              blob: null,
              url: mediaUrl(rec.cover),
              isNew: false,
              name: (draft.cover && draft.cover.name) || rec.cover,
            }
          : null;
        draft.images = (rec.images || []).map((f) => ({
          file: f,
          blob: null,
          url: mediaUrl(f),
          isNew: false,
          name: nameByFile.get(f) || f,
        }));
        draft.promptHistory = Array.isArray(rec.promptHistory)
          ? rec.promptHistory.slice()
          : [];
        draft.createdAt = rec.createdAt;
        draft.updatedAt = rec.updatedAt;
        draft.hasStaged = false;
      }

      const savedId = draft.id;
      snapshotDraft(draft);
      syncDirty();
      closeDetail();

      if (wasNew && savedId) {
        const card = Array.from(el.rail.querySelectorAll('.case-card')).find(
          (b) => b.dataset.caseId === savedId
        );
        if (card) {
          requestAnimationFrame(() =>
            card.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' })
          );
        }
      }
      toast('已保存');
      return true;
    } catch (err) {
      toast(err && err.message ? err.message : '保存失败', 'error');
      return false;
    } finally {
      state.saving = false;
      el.saveCaseBtn.disabled = false;
      el.saveCaseBtn.classList.remove('is-busy');
    }
  }

  async function deleteCurrentCase() {
    const draft = state.draft;
    if (!draft || !draft.id) return;
    const choice = await askModal({
      title: '删除这个案例？',
      text: `“${draft.title || '未命名案例'}”的封面、图片和提示词记录都会从本机删除，且无法恢复。`,
      cancelValue: 'cancel',
      buttons: [
        { label: '取消', value: 'cancel', kind: 'ghost' },
        { label: '删除', value: 'delete', kind: 'danger' },
      ],
    });
    if (choice !== 'delete') return;
    const res = await api.deleteCase(draft.id);
    if (!res || !res.ok) {
      toast((res && res.error) || '删除失败', 'error');
      return;
    }
    state.library = res.library || state.library;
    closeDetail();
    toast('已删除案例');
  }

  /* ───────── 封面 ───────── */

  function renderCover() {
    const draft = state.draft;
    if (!draft) return;
    const has = !!draft.cover;
    el.coverSlot.classList.toggle('has-cover', has);
    if (has && draft.cover.url) {
      el.coverPreview.src = draft.cover.url;
    } else {
      el.coverPreview.removeAttribute('src');
    }
    el.coverHoverText.textContent = has ? '更换封面' : '选择封面';
    el.changeCoverBtn.textContent = has ? '更换封面图片' : '选择封面图片';
  }

  function pickCover() {
    if (!state.draft) return;
    openGalleryPicker('cover');
  }

  function startCropFromFile(file) {
    if (!file) return;
    if (!isAcceptedImageFile(file)) {
      toast('请选择 PNG、JPG、WebP、GIF、BMP 或 AVIF 图片', 'warn');
      return;
    }
    if (file.size > MAX_MEDIA_BYTES) {
      toast('图片超过 80MB，无法用作封面', 'error');
      return;
    }
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      if (state.crop) closeCrop();
      openCrop({ url, img, name: file.name || '封面.jpg' });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      toast('无法读取这张图片，文件可能已损坏', 'error');
    };
    img.src = url;
  }

  function openCrop({ url, img, name }) {
    state.crop = {
      url,
      img,
      name,
      zoom: 1,
      baseScale: 1,
      x: 0,
      y: 0,
      frame: { x: 0, y: 0, side: 200 },
      stageW: 0,
      stageH: 0,
      drag: null,
      busy: false,
    };
    el.cropImg.src = url;
    el.cropZoom.value = '100';
    el.cropZoomVal.textContent = '100%';
    openOverlay(el.cropOverlay);
    layoutCrop(true);
    requestAnimationFrame(() => {
      const c = state.crop;
      if (c && c.stageW < 40) layoutCrop(true);
    });
  }

  function layoutCrop(reset) {
    const c = state.crop;
    if (!c) return;
    const stageW = el.cropStage.clientWidth;
    const stageH = el.cropStage.clientHeight;
    if (stageW < 40 || stageH < 40) return;

    const side = Math.max(120, Math.min(stageW, stageH) - 56);
    const fx = Math.round((stageW - side) / 2);
    const fy = Math.round((stageH - side) / 2);

    const oldF = c.frame;
    const oldScale = c.baseScale * c.zoom || 1;
    const oldCx = oldF.x + oldF.side / 2;
    const oldCy = oldF.y + oldF.side / 2;
    const imgX = (oldCx - c.x) / oldScale;
    const imgY = (oldCy - c.y) / oldScale;

    c.stageW = stageW;
    c.stageH = stageH;
    c.frame = { x: fx, y: fy, side };
    el.cropFrame.style.left = fx + 'px';
    el.cropFrame.style.top = fy + 'px';
    el.cropFrame.style.width = side + 'px';
    el.cropFrame.style.height = side + 'px';

    const minDim = Math.min(c.img.naturalWidth, c.img.naturalHeight) || 1;
    c.baseScale = side / minDim;

    if (reset) {
      centerCrop();
      return;
    }
    const newScale = c.baseScale * c.zoom;
    c.x = fx + side / 2 - imgX * newScale;
    c.y = fy + side / 2 - imgY * newScale;
    applyCropTransform();
  }

  function centerCrop() {
    const c = state.crop;
    if (!c) return;
    const scale = c.baseScale * c.zoom;
    const w = c.img.naturalWidth * scale;
    const h = c.img.naturalHeight * scale;
    c.x = c.frame.x + (c.frame.side - w) / 2;
    c.y = c.frame.y + (c.frame.side - h) / 2;
    applyCropTransform();
  }

  function applyCropTransform() {
    const c = state.crop;
    if (!c) return;
    const scale = c.baseScale * c.zoom;
    const w = c.img.naturalWidth * scale;
    const h = c.img.naturalHeight * scale;
    const f = c.frame;
    /* 图片必须始终盖住取景框 */
    c.x = Math.min(f.x, Math.max(f.x + f.side - w, c.x));
    c.y = Math.min(f.y, Math.max(f.y + f.side - h, c.y));
    el.cropImg.style.left = c.x + 'px';
    el.cropImg.style.top = c.y + 'px';
    el.cropImg.style.width = w + 'px';
    el.cropImg.style.height = h + 'px';
  }

  function updateCropZoomUI() {
    const c = state.crop;
    if (!c) return;
    const pct = Math.round(c.zoom * 100);
    el.cropZoom.value = String(pct);
    el.cropZoomVal.textContent = pct + '%';
  }

  function setCropZoom(zoom, anchor) {
    const c = state.crop;
    if (!c) return;
    const next = Math.min(3.5, Math.max(1, Number(zoom) || 1));
    if (next === c.zoom) {
      updateCropZoomUI();
      return;
    }
    const oldScale = c.baseScale * c.zoom;
    const f = c.frame;
    const ax = anchor ? anchor.x : f.x + f.side / 2;
    const ay = anchor ? anchor.y : f.y + f.side / 2;
    const ix = (ax - c.x) / oldScale;
    const iy = (ay - c.y) / oldScale;
    c.zoom = next;
    const newScale = c.baseScale * c.zoom;
    c.x = ax - ix * newScale;
    c.y = ay - iy * newScale;
    applyCropTransform();
    updateCropZoomUI();
  }

  function closeCrop() {
    const c = state.crop;
    if (!c) return;
    state.crop = null;
    if (isBlobUrl(c.url)) URL.revokeObjectURL(c.url);
    el.cropImg.removeAttribute('src');
    el.cropStage.classList.remove('grabbing');
    el.cropConfirmBtn.disabled = false;
    closeOverlay(el.cropOverlay);
  }

  async function confirmCrop() {
    const c = state.crop;
    if (!c || c.busy) return;
    c.busy = true;
    el.cropConfirmBtn.disabled = true;
    try {
      const scale = c.baseScale * c.zoom;
      const sx = (c.frame.x - c.x) / scale;
      const sy = (c.frame.y - c.y) / scale;
      const sw = c.frame.side / scale;

      const canvas = document.createElement('canvas');
      canvas.width = COVER_SIZE;
      canvas.height = COVER_SIZE;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('无法创建画布');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, COVER_SIZE, COVER_SIZE);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(c.img, sx, sy, sw, sw, 0, 0, COVER_SIZE, COVER_SIZE);

      const blob = await new Promise((resolve) =>
        canvas.toBlob(resolve, 'image/jpeg', COVER_QUALITY)
      );
      if (!blob) throw new Error('裁剪失败');

      const draft = state.draft;
      if (!draft) return;
      if (draft.cover && isBlobUrl(draft.cover.url)) URL.revokeObjectURL(draft.cover.url);
      draft.cover = {
        file: null,
        blob,
        url: URL.createObjectURL(blob),
        isNew: true,
        name: c.name,
      };
      closeCrop();
      renderCover();
      syncDirty();
    } catch (err) {
      toast(err && err.message ? err.message : '裁剪失败', 'error');
      if (state.crop) state.crop.busy = false;
    } finally {
      el.cropConfirmBtn.disabled = false;
      if (state.crop) state.crop.busy = false;
    }
  }

  /* ───────── 图片展示 ───────── */

  function renderGallery() {
    const draft = state.draft;
    if (!draft) return;
    el.gallery.replaceChildren();

    draft.images.forEach((img, index) => {
      const tile = document.createElement('div');
      tile.className = 'gallery-tile';
      tile.tabIndex = 0;
      tile.setAttribute('role', 'button');
      tile.title = '点击查看大图';

      const image = document.createElement('img');
      const previewUrl = img.file ? mediaThumbUrl(img.file) : img.url;
      const fullUrl = img.file ? mediaUrl(img.file) : img.url;
      image.src = previewUrl;
      image.alt = img.name || `展示图 ${index + 1}`;
      image.draggable = false;
      image.decoding = 'async';

      const rm = document.createElement('button');
      rm.type = 'button';
      rm.className = 'tile-remove';
      rm.title = '移除这张图片';
      rm.setAttribute('aria-label', '移除这张图片');
      rm.innerHTML = '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>';
      rm.addEventListener('click', (e) => {
        e.stopPropagation();
        removeImage(index);
      });

      const name = document.createElement('span');
      name.className = 'tile-name';
      name.textContent = img.name || `图片 ${index + 1}`;

      tile.append(image, rm, name);
      tile.addEventListener('click', () => openLightbox(fullUrl));
      tile.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          openLightbox(fullUrl);
        }
      });
      el.gallery.appendChild(tile);
    });

    const add = document.createElement('button');
    add.type = 'button';
    add.className = 'add-tile';
    add.title = '添加展示图片';
    add.innerHTML = '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg><span>添加图片</span>';
    add.addEventListener('click', pickGalleryFiles);
    el.gallery.appendChild(add);
  }

  function pickGalleryFiles() {
    if (!state.draft) return;
    openGalleryPicker('image');
  }

  /* ───────── 画廊选择器（封面 / 展示图片） ───────── */

  function pickerRoom() {
    if (!state.draft) return 0;
    return Math.max(0, MAX_IMAGES - state.draft.images.length);
  }

  function openGalleryPicker(mode) {
    if (!state.draft) return;
    if (!api || !api.galleryList || !api.galleryRead) {
      toast('桌面接口不可用，无法读取画廊', 'error');
      return;
    }
    if (mode === 'image' && pickerRoom() <= 0) {
      toast(`每个案例最多放 ${MAX_IMAGES} 张图片`, 'warn');
      return;
    }
    const picker = {
      mode: mode === 'cover' ? 'cover' : 'image',
      dir: '',
      files: [],
      selected: new Set(),
      loading: true,
      loaded: false,
      busy: false,
      error: '',
    };
    state.picker = picker;
    el.pickerTitle.textContent = picker.mode === 'cover' ? '选择封面图片' : '选择展示图片';
    el.pickerHint.textContent =
      (picker.mode === 'cover'
        ? '优先从画廊中挑选封面，选中后进入方形裁剪；'
        : '优先从画廊中挑选展示图片，可一次选择多张；') +
      '要使用其他位置的图片，请点击右上角的“其他文件夹”。';
    el.pickerCount.textContent = '读取中…';
    el.pickerGrid.replaceChildren();
    el.pickerSelectedCount.textContent = '已选择 0 张';
    updatePickerUI();
    openOverlay(el.pickerOverlay);
    void loadGalleryPicker();
  }

  async function loadGalleryPicker() {
    const picker = state.picker;
    if (!picker) return;
    picker.loading = true;
    picker.loaded = false;
    picker.error = '';
    renderPickerGrid();
    updatePickerUI();
    try {
      const res = await api.galleryList();
      if (!res || !res.ok) throw new Error((res && res.error) || '读取画廊失败');
      if (state.picker !== picker) return;
      picker.dir = res.dir || '';
      picker.files = Array.isArray(res.files) ? res.files : [];
      picker.loaded = true;
      const names = new Set(picker.files.map((file) => file.name));
      for (const name of Array.from(picker.selected)) {
        if (!names.has(name)) picker.selected.delete(name);
      }
    } catch (err) {
      if (state.picker === picker) {
        picker.error = err && err.message ? err.message : String(err);
      }
      toast('读取画廊失败：' + (err && err.message ? err.message : err), 'error');
    } finally {
      if (state.picker === picker) {
        picker.loading = false;
        renderPickerGrid();
        updatePickerUI();
      }
    }
  }

  function renderPickerGrid() {
    const picker = state.picker;
    if (!picker) return;
    el.pickerGrid.replaceChildren();
    if (picker.loading && !picker.loaded) {
      const empty = document.createElement('div');
      empty.className = 'gallery-empty';
      empty.textContent = '正在读取画廊…';
      el.pickerGrid.appendChild(empty);
      return;
    }
    if (picker.error) {
      const empty = document.createElement('div');
      empty.className = 'gallery-empty';
      empty.textContent =
        '读取画廊失败：' + picker.error + '。可以点击右上角“其他文件夹”选择其他位置，或取消后重试。';
      el.pickerGrid.appendChild(empty);
      return;
    }
    if (!picker.files.length) {
      const empty = document.createElement('div');
      empty.className = 'gallery-empty';
      empty.textContent = '画廊文件夹里还没有图片。点击右上角“其他文件夹”从其他位置选择图片。';
      el.pickerGrid.appendChild(empty);
      return;
    }
    const frag = document.createDocumentFragment();
    for (const file of picker.files) {
      const selected = picker.selected.has(file.name);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'gallery-photo selecting' + (selected ? ' is-selected' : '');
      btn.dataset.galleryName = file.name;
      btn.setAttribute('aria-pressed', selected ? 'true' : 'false');
      btn.title = selected ? `取消选择 ${file.name}` : `选择 ${file.name}`;
      const image = document.createElement('img');
      image.src = galleryThumbUrl(file);
      image.alt = file.name;
      image.loading = 'lazy';
      image.decoding = 'async';
      image.draggable = false;
      const check = document.createElement('span');
      check.className = 'gallery-check';
      check.setAttribute('aria-hidden', 'true');
      const name = document.createElement('span');
      name.className = 'gallery-photo-name';
      name.textContent = file.name;
      btn.append(image, check, name);
      btn.addEventListener('click', () => togglePickerSelection(file.name));
      frag.appendChild(btn);
    }
    el.pickerGrid.appendChild(frag);
  }

  function togglePickerSelection(name) {
    const picker = state.picker;
    if (!picker || picker.loading || picker.busy) return;
    if (picker.mode === 'cover') {
      picker.selected.clear();
      picker.selected.add(name);
    } else if (picker.selected.has(name)) {
      picker.selected.delete(name);
    } else {
      const room = pickerRoom();
      if (picker.selected.size >= room) {
        toast(`每个案例最多放 ${MAX_IMAGES} 张图片，当前还能添加 ${room} 张`, 'warn');
        return;
      }
      picker.selected.add(name);
    }
    for (const tile of Array.from(el.pickerGrid.children)) {
      if (!tile.dataset || !tile.dataset.galleryName) continue;
      const on = picker.selected.has(tile.dataset.galleryName);
      tile.classList.toggle('is-selected', on);
      tile.setAttribute('aria-pressed', on ? 'true' : 'false');
      tile.title = on
        ? `取消选择 ${tile.dataset.galleryName}`
        : `选择 ${tile.dataset.galleryName}`;
    }
    updatePickerUI();
  }

  function updatePickerUI() {
    const picker = state.picker;
    if (!picker) return;
    const count = picker.selected.size;
    el.pickerCount.textContent =
      picker.loading && !picker.loaded ? '读取中…' : `${picker.files.length} 张图片`;
    el.pickerSelectedCount.textContent = `已选择 ${count} 张`;
    el.pickerConfirmBtn.disabled = picker.loading || picker.busy || count === 0;
    el.pickerConfirmBtn.textContent = picker.busy
      ? '读取中…'
      : picker.mode === 'cover'
        ? count
          ? `使用所选 (${count})`
          : '使用所选'
        : count
          ? `添加所选 (${count})`
          : '添加所选';
    el.pickerOtherBtn.disabled = picker.busy;
    el.pickerCloseBtn.disabled = picker.busy;
    el.pickerCancelBtn.disabled = picker.busy;
  }

  function closeGalleryPicker(force = false) {
    const picker = state.picker;
    if (!picker) return;
    if (picker.busy && !force) return;
    state.picker = null;
    el.pickerGrid.replaceChildren();
    closeOverlay(el.pickerOverlay);
  }

  function pickOtherFolder() {
    const picker = state.picker;
    if (!picker || picker.busy) return;
    const mode = picker.mode;
    closeGalleryPicker(true);
    if (mode === 'cover') {
      el.coverFileInput.value = '';
      el.coverFileInput.click();
    } else {
      el.galleryFileInput.value = '';
      el.galleryFileInput.click();
    }
  }

  function dataUrlToFile(dataUrl, name, fallbackMime) {
    const text = String(dataUrl || '');
    const comma = text.indexOf(',');
    if (comma < 0) throw new Error('图片数据无效');
    const head = text.slice(0, comma);
    const match = /^data:([^;]+)/i.exec(head);
    const type = (match && match[1]) || fallbackMime || 'application/octet-stream';
    const binary = atob(text.slice(comma + 1));
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return new File([bytes], name, { type });
  }

  async function confirmGalleryPicker() {
    const picker = state.picker;
    if (!picker || picker.busy || picker.loading) return;
    const names = Array.from(picker.selected);
    if (!names.length) {
      toast('请先选择图片', 'warn');
      return;
    }
    if (!api || (!api.galleryImport && !api.galleryRead)) {
      toast('桌面接口不可用，无法读取画廊图片', 'error');
      return;
    }
    const mode = picker.mode;
    picker.busy = true;
    updatePickerUI();
    try {
      if (mode === 'cover') {
        if (!api.galleryRead) throw new Error('桌面接口不可用，无法读取画廊图片');
        const res = await api.galleryRead([names[0]]);
        if (!res || !res.ok) throw new Error((res && res.error) || '读取画廊图片失败');
        const item = Array.isArray(res.items) ? res.items[0] : null;
        if (!item) throw new Error('读取画廊图片失败');
        const file = dataUrlToFile(item.dataUrl, item.name || names[0], item.mime);
        if (state.picker !== picker || !state.draft) return;
        closeGalleryPicker(true);
        startCropFromFile(file);
        return;
      }
      if (api.galleryImport) {
        const res = await api.galleryImport(names);
        if (!res || !res.ok) throw new Error((res && res.error) || '读取画廊图片失败');
        if (state.picker !== picker || !state.draft) return;
        const files = Array.isArray(res.files) ? res.files : [];
        if (!files.length) throw new Error('读取画廊图片失败');
        closeGalleryPicker(true);
        addStagedImages(files);
        return;
      }
      const res = await api.galleryRead(names);
      if (!res || !res.ok) throw new Error((res && res.error) || '读取画廊图片失败');
      if (state.picker !== picker || !state.draft) return;
      const items = Array.isArray(res.items) ? res.items : [];
      if (!items.length) throw new Error('读取画廊图片失败');
      const files = items.map((item, index) =>
        dataUrlToFile(item.dataUrl, item.name || `图片${index + 1}`, item.mime)
      );
      closeGalleryPicker(true);
      if (mode === 'cover') startCropFromFile(files[0]);
      else addImages(files);
    } catch (err) {
      if (state.picker === picker) {
        picker.busy = false;
        updatePickerUI();
      }
      toast('读取画廊图片失败：' + (err && err.message ? err.message : err), 'error');
    }
  }

  function addImages(fileList) {
    const draft = state.draft;
    if (!draft) return;
    const files = Array.from(fileList || []);
    if (!files.length) return;

    const room = MAX_IMAGES - draft.images.length;
    if (room <= 0) {
      toast(`每个案例最多放 ${MAX_IMAGES} 张图片`, 'warn');
      return;
    }
    const accepted = files.filter(isAcceptedImageFile);
    const rejected = files.length - accepted.length;
    const withinSize = accepted.filter((f) => f.size <= MAX_MEDIA_BYTES);
    const tooBig = accepted.length - withinSize.length;
    if (!withinSize.length) {
      toast('没有可添加的图片（支持 PNG/JPG/WebP/GIF/BMP/AVIF，且不超过 80MB）', 'warn');
      return;
    }
    const take = withinSize.slice(0, room);
    const overflow = withinSize.length - take.length;
    for (const file of take) {
      const sourcePath = api && api.getFilePath ? api.getFilePath(file) : '';
      draft.images.push({
        file: null,
        blob: file,
        url: URL.createObjectURL(file),
        isNew: true,
        name: file.name || '图片',
        sourcePath: sourcePath || '',
      });
    }
    renderGallery();
    syncDirty();

    const skipped = rejected + tooBig;
    if (overflow > 0) {
      toast(`每个案例最多放 ${MAX_IMAGES} 张图片，多出的 ${overflow} 张已忽略`, 'warn');
    } else if (skipped > 0) {
      toast(`${skipped} 个文件格式不支持或超过 80MB，已跳过`, 'warn');
    }
  }

  /** 从画廊选择的图片由主进程直接复制进数据目录，这里只登记文件名 */
  function addStagedImages(files) {
    const draft = state.draft;
    if (!draft) return;
    const room = MAX_IMAGES - draft.images.length;
    if (room <= 0) {
      toast(`每个案例最多放 ${MAX_IMAGES} 张图片`, 'warn');
      return;
    }
    const list = Array.isArray(files) ? files : [];
    const take = list
      .filter((f) => f && typeof f.file === 'string' && f.file)
      .slice(0, room);
    if (!take.length) {
      toast('没有可添加的图片', 'warn');
      return;
    }
    for (const f of take) {
      draft.images.push({
        file: f.file,
        blob: null,
        url: mediaUrl(f.file),
        isNew: false,
        staged: true,
        name: f.name || f.file,
        sourcePath: '',
      });
    }
    draft.hasStaged = true;
    renderGallery();
    syncDirty();
    const overflow = list.length - take.length;
    if (overflow > 0) {
      toast(`每个案例最多放 ${MAX_IMAGES} 张图片，多出的 ${overflow} 张已忽略`, 'warn');
    }
  }

  function removeImage(index) {
    const draft = state.draft;
    if (!draft) return;
    const [removed] = draft.images.splice(index, 1);
    if (removed && isBlobUrl(removed.url)) URL.revokeObjectURL(removed.url);
    renderGallery();
    syncDirty();
  }

  function openLightbox(url) {
    if (!url) return;
    el.lightboxImg.src = url;
    el.lightbox.classList.add('open');
  }

  function closeLightbox() {
    el.lightbox.classList.remove('open');
    el.lightboxImg.removeAttribute('src');
  }

  /* ───────── 画廊页 ───────── */

  function updateGalleryDeleteUI() {
    const count = state.gallerySelection.size;
    const mode = state.galleryDeleteMode;
    const busy = state.galleryDeleting;
    el.galleryPanel.classList.toggle('delete-mode', mode);
    el.galleryDeleteBtn.classList.toggle('active', mode);
    el.galleryDeleteBtn.setAttribute('aria-pressed', mode ? 'true' : 'false');
    el.galleryDeleteLabel.textContent = mode ? '退出删除' : '删除';
    el.galleryDeleteBtn.title = mode ? '退出删除状态' : '选择并删除画廊里的图片';
    el.galleryDeleteBtn.disabled =
      busy || state.galleryLoading || !state.galleryLoaded || state.galleryFiles.length === 0;
    el.galleryDeleteBar.hidden = !mode;
    el.gallerySelectedCount.textContent = `已选择 ${count} 张`;
    el.galleryConfirmDeleteBtn.disabled = busy || count === 0;
    el.galleryConfirmDeleteBtn.textContent = busy ? '删除中…' : count ? `确认删除 (${count})` : '确认删除';
    el.galleryCancelDeleteBtn.disabled = busy;
    el.galleryRefreshBtn.disabled = busy || state.galleryLoading;
    el.galleryCloseBtn.disabled = busy;
    el.galleryHint.textContent = mode
      ? '点击图片进行勾选，然后点击“确认删除”；再次点击右上角“退出删除”或“取消”可退出删除状态。'
      : '显示画廊文件夹里的图片。新下载的图片不会自动出现，点击右上角的圆形刷新按钮后才会显示。';
  }

  function exitGalleryDeleteMode() {
    if (state.galleryDeleting) return;
    if (!state.galleryDeleteMode && state.gallerySelection.size === 0) return;
    state.galleryDeleteMode = false;
    state.gallerySelection.clear();
    renderGalleryPage();
  }

  function toggleGalleryDeleteMode() {
    if (state.galleryDeleting) return;
    if (state.galleryDeleteMode) {
      exitGalleryDeleteMode();
      return;
    }
    if (!state.galleryLoaded) {
      toast('画廊还没有加载完成', 'warn');
      return;
    }
    if (!state.galleryFiles.length) {
      toast('画廊里还没有可删除的图片', 'warn');
      return;
    }
    state.galleryDeleteMode = true;
    state.gallerySelection.clear();
    renderGalleryPage();
  }

  function toggleGallerySelection(name) {
    if (!state.galleryDeleteMode || state.galleryDeleting) return;
    if (state.gallerySelection.has(name)) state.gallerySelection.delete(name);
    else state.gallerySelection.add(name);
    const selected = state.gallerySelection.has(name);
    const tile = Array.from(el.galleryGrid.children).find(
      (node) => node.dataset && node.dataset.galleryName === name
    );
    if (tile) {
      tile.classList.toggle('is-selected', selected);
      tile.setAttribute('aria-pressed', selected ? 'true' : 'false');
      tile.title = selected ? `取消选择 ${name}` : `选择 ${name}`;
    }
    updateGalleryDeleteUI();
  }

  function pruneGallerySelection() {
    if (state.gallerySelection.size === 0) return;
    const names = new Set(state.galleryFiles.map((file) => file.name));
    for (const name of Array.from(state.gallerySelection)) {
      if (!names.has(name)) state.gallerySelection.delete(name);
    }
  }

  function renderGalleryPage() {
    el.galleryPath.textContent = state.galleryDir || '画廊文件夹';
    const files = state.galleryFiles;
    el.galleryCount.textContent = `${files.length} 张图片`;
    el.galleryGrid.replaceChildren();
    const deleteMode = state.galleryDeleteMode;
    if (!files.length) {
      const empty = document.createElement('div');
      empty.className = 'gallery-empty';
      empty.textContent = state.galleryLoaded
        ? '画廊文件夹里还没有图片。生成并下载的图片会出现在这里，点击右上角圆形刷新按钮可重新读取。'
        : '正在读取画廊…';
      el.galleryGrid.appendChild(empty);
      updateGalleryDeleteUI();
      return;
    }
    const frag = document.createDocumentFragment();
    for (const file of files) {
      const selected = deleteMode && state.gallerySelection.has(file.name);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'gallery-photo' + (deleteMode ? ' selecting' : '') + (selected ? ' is-selected' : '');
      btn.dataset.galleryName = file.name;
      btn.title = deleteMode ? (selected ? `取消选择 ${file.name}` : `选择 ${file.name}`) : `查看 ${file.name}`;
      if (deleteMode) btn.setAttribute('aria-pressed', selected ? 'true' : 'false');
      const image = document.createElement('img');
      image.src = galleryThumbUrl(file);
      image.alt = file.name;
      image.loading = 'lazy';
      image.decoding = 'async';
      image.draggable = false;
      const check = document.createElement('span');
      check.className = 'gallery-check';
      check.setAttribute('aria-hidden', 'true');
      const name = document.createElement('span');
      name.className = 'gallery-photo-name';
      name.textContent = file.name;
      btn.append(image, check, name);
      if (deleteMode) {
        btn.addEventListener('click', () => toggleGallerySelection(file.name));
      } else {
        btn.addEventListener('click', () => openLightbox(galleryMediaUrl(file.name)));
      }
      frag.appendChild(btn);
    }
    el.galleryGrid.appendChild(frag);
    updateGalleryDeleteUI();
  }

  async function loadGalleryPage() {
    if (state.galleryLoading) return;
    if (!api || !api.galleryList) {
      toast('桌面接口不可用，无法读取画廊', 'error');
      return;
    }
    state.galleryLoading = true;
    el.galleryRefreshBtn.classList.add('spinning');
    updateGalleryDeleteUI();
    if (!state.galleryLoaded) renderGalleryPage();
    try {
      const res = await api.galleryList();
      if (!res || !res.ok) throw new Error((res && res.error) || '读取画廊失败');
      state.galleryDir = res.dir || '';
      state.galleryFiles = Array.isArray(res.files) ? res.files : [];
      state.galleryLoaded = true;
      pruneGallerySelection();
      renderGalleryPage();
    } catch (err) {
      toast('读取画廊失败：' + (err && err.message ? err.message : err), 'error');
      if (!state.galleryLoaded) {
        el.galleryGrid.replaceChildren();
        const empty = document.createElement('div');
        empty.className = 'gallery-empty';
        empty.textContent = '无法读取画廊，点击右上角刷新按钮重试。';
        el.galleryGrid.appendChild(empty);
      }
    } finally {
      state.galleryLoading = false;
      el.galleryRefreshBtn.classList.remove('spinning');
      updateGalleryDeleteUI();
    }
  }

  async function confirmGalleryDelete() {
    if (!state.galleryDeleteMode || state.galleryDeleting) return;
    const names = Array.from(state.gallerySelection);
    if (!names.length) {
      toast('请先勾选要删除的图片', 'warn');
      return;
    }
    if (!api || !api.galleryDelete) {
      toast('桌面接口不可用，无法删除画廊图片', 'error');
      return;
    }
    const choice = await askModal({
      title: `删除选中的 ${names.length} 张图片？`,
      text: '图片会从画廊文件夹中直接删除，无法恢复。',
      buttons: [
        { label: '取消', value: 'cancel' },
        { label: '确认删除', value: 'delete', kind: 'danger' },
      ],
      cancelValue: 'cancel',
    });
    if (choice !== 'delete') return;
    state.galleryDeleting = true;
    updateGalleryDeleteUI();
    try {
      const res = await api.galleryDelete(names);
      if (!res || !res.ok) throw new Error((res && res.error) || '删除画廊图片失败');
      const failed = Array.isArray(res.failed) ? res.failed : [];
      const failedNames = failed.map((item) => item && item.name).filter((name) => typeof name === 'string');
      state.galleryDir = res.dir || state.galleryDir;
      state.galleryFiles = Array.isArray(res.files) ? res.files : [];
      state.galleryLoaded = true;
      const renameError = typeof res.renameError === 'string' ? res.renameError : '';
      if (failed.length) {
        state.gallerySelection = new Set(failedNames);
        state.galleryDeleteMode = failedNames.length > 0;
        toast(
          `已删除 ${res.deleted || 0} 张，${failed.length} 张删除失败：${failed[0].error || '无法删除'}`,
          'error'
        );
      } else if (renameError) {
        state.gallerySelection.clear();
        state.galleryDeleteMode = false;
        toast(`已删除 ${res.deleted || 0} 张图片，但重命名失败：${renameError}`, 'error');
      } else {
        state.gallerySelection.clear();
        state.galleryDeleteMode = false;
        const renamed = Number(res.renamed) || 0;
        toast(`已删除 ${res.deleted || 0} 张图片${renamed > 0 ? `，已重命名 ${renamed} 张` : ''}`);
      }
    } catch (err) {
      toast('删除画廊图片失败：' + (err && err.message ? err.message : err), 'error');
    } finally {
      state.galleryDeleting = false;
      if (el.galleryOverlay.classList.contains('open')) renderGalleryPage();
      else updateGalleryDeleteUI();
    }
  }

  function openGalleryPage() {
    if (state.draft) return;
    state.galleryDeleteMode = false;
    state.gallerySelection.clear();
    openOverlay(el.galleryOverlay);
    renderGalleryPage();
    loadGalleryPage();
  }

  function closeGalleryPage() {
    if (state.galleryDeleting) return;
    state.galleryDeleteMode = false;
    state.gallerySelection.clear();
    if (el.lightbox.classList.contains('open')) closeLightbox();
    closeOverlay(el.galleryOverlay);
    el.galleryGrid.replaceChildren();
  }

  /* ───────── 提示词与回退 ───────── */

  function promptSnapshot(source) {
    const s = source || {};
    return {
      prompt: typeof s.prompt === 'string' ? s.prompt : '',
      negativePrompt: typeof s.negativePrompt === 'string' ? s.negativePrompt : '',
      hasNegativePrompt: s.hasNegativePrompt === true,
    };
  }

  function promptSnapshotKey(snapshot) {
    const s = promptSnapshot(snapshot);
    return JSON.stringify([s.prompt, s.negativePrompt, s.hasNegativePrompt]);
  }

  function syncPromptMode() {
    const draft = state.draft;
    const hasNegative = !!(draft && draft.hasNegativePrompt);
    el.negativePromptToggle.checked = hasNegative;
    el.negativeField.hidden = !hasNegative;
    el.promptInputs.classList.toggle('split', hasNegative);
    updatePromptMeta();
  }

  function updatePromptMeta() {
    const draft = state.draft;
    const pos = el.promptInput.value.length;
    const neg = el.negativePromptInput.value.length;
    el.promptLen.textContent =
      draft && draft.hasNegativePrompt ? `正面 ${pos} 字 · 负面 ${neg} 字` : `${pos} 字`;
  }

  function renderHistoryMeta() {
    const draft = state.draft;
    const count = draft ? draft.promptHistory.length : 0;
    el.historyCount.textContent = String(count);
    el.historyCount.hidden = count === 0;
    el.promptStats.textContent =
      draft && draft.id ? `上次保存：${formatTime(draft.updatedAt)}` : '尚未保存';
  }

  function updateUndoUI() {
    el.undoBtn.disabled = state.undoStack.length === 0;
    el.redoBtn.disabled = state.redoStack.length === 0;
  }

  function focusPromptEnd(field) {
    const draft = state.draft;
    const useNegative = field === 'negative' && draft && draft.hasNegativePrompt;
    const target = useNegative ? el.negativePromptInput : el.promptInput;
    const len = target.value.length;
    target.focus();
    target.setSelectionRange(len, len);
  }

  function applyPromptState(snapshot) {
    const draft = state.draft;
    if (!draft) return;
    const snap = promptSnapshot(snapshot);
    draft.prompt = snap.prompt;
    draft.negativePrompt = snap.negativePrompt;
    draft.hasNegativePrompt = snap.hasNegativePrompt;
    el.promptInput.value = snap.prompt;
    el.negativePromptInput.value = snap.negativePrompt;
    state.lastPromptSnapshot = promptSnapshot(snap);
    state.lastBurst = 0;
    state.lastBurstKey = '';
    syncPromptMode();
    updateUndoUI();
    syncDirty();
  }

  function onPromptInput(field = 'positive') {
    const draft = state.draft;
    if (!draft) return;
    const negative = field === 'negative';
    const value = negative ? el.negativePromptInput.value : el.promptInput.value;
    if (negative) draft.negativePrompt = value;
    else draft.prompt = value;
    const current = promptSnapshot(draft);
    const prev = state.lastPromptSnapshot || current;
    if (promptSnapshotKey(current) !== promptSnapshotKey(prev)) {
      const now = Date.now();
      if (now - state.lastBurst > BURST_GAP || state.lastBurstKey !== field) {
        state.undoStack.push(prev);
        if (state.undoStack.length > MAX_UNDO) state.undoStack.shift();
        state.redoStack = [];
      }
      state.lastBurst = now;
      state.lastBurstKey = field;
      state.lastPromptSnapshot = current;
    }
    state.lastPromptField = field;
    updatePromptMeta();
    updateUndoUI();
    syncDirty();
  }

  function onNegativeToggle() {
    const draft = state.draft;
    if (!draft) return;
    const enabled = !!el.negativePromptToggle.checked;
    const prev = promptSnapshot(draft);
    const next = { ...prev, hasNegativePrompt: enabled };
    if (promptSnapshotKey(prev) === promptSnapshotKey(next)) return;
    state.undoStack.push(prev);
    if (state.undoStack.length > MAX_UNDO) state.undoStack.shift();
    state.redoStack = [];
    draft.hasNegativePrompt = enabled;
    state.lastPromptSnapshot = promptSnapshot(draft);
    state.lastBurst = 0;
    state.lastBurstKey = '';
    state.lastPromptField = enabled ? 'negative' : 'positive';
    syncPromptMode();
    updateUndoUI();
    syncDirty();
    if (enabled) {
      setTimeout(() => {
        if (state.draft === draft && draft.hasNegativePrompt) el.negativePromptInput.focus();
      }, 30);
    }
  }

  function doUndo() {
    if (!state.draft || state.undoStack.length === 0) return;
    const current = promptSnapshot(state.draft);
    const snapshot = state.undoStack.pop();
    state.redoStack.push(current);
    if (state.redoStack.length > MAX_UNDO) state.redoStack.shift();
    applyPromptState(snapshot);
    focusPromptEnd(state.lastPromptField);
  }

  function doRedo() {
    if (!state.draft || state.redoStack.length === 0) return;
    const current = promptSnapshot(state.draft);
    const snapshot = state.redoStack.pop();
    state.undoStack.push(current);
    if (state.undoStack.length > MAX_UNDO) state.undoStack.shift();
    applyPromptState(snapshot);
    focusPromptEnd(state.lastPromptField);
  }

  function openHistory() {
    if (!state.draft) return;
    renderHistoryList();
    openOverlay(el.historyOverlay);
  }

  function closeHistory() {
    closeOverlay(el.historyOverlay);
  }

  function renderHistoryList() {
    const draft = state.draft;
    if (!draft) return;
    el.historyList.replaceChildren();
    const list = draft.promptHistory || [];
    if (!list.length) {
      const empty = document.createElement('div');
      empty.className = 'history-empty';
      empty.textContent =
        '还没有保存过提示词。点击右上角“保存”之后，这里会留下历史版本，之后随时可以回退。';
      el.historyList.appendChild(empty);
      return;
    }
    for (let i = list.length - 1; i >= 0; i--) {
      const entry = list[i];
      const item = document.createElement('div');
      item.className = 'history-item';

      const top = document.createElement('div');
      top.className = 'history-item-top';

      const time = document.createElement('span');
      time.className = 'history-time';
      time.textContent = `${formatTime(entry.at)}${i === list.length - 1 ? ' · 最近保存' : ''}`;

      const restore = document.createElement('button');
      restore.type = 'button';
      restore.className = 'soft-btn tiny history-restore';
      restore.textContent = '恢复此版本';
      restore.addEventListener('click', () => restoreHistoryVersion(entry));

      top.append(time, restore);

      const text = document.createElement('div');
      text.className = 'history-text';
      text.textContent = entry.prompt || '（无正面提示词）';
      text.title = '点击展开 / 收起';
      text.addEventListener('click', () => item.classList.toggle('expanded'));

      item.append(top, text);
      const negText = typeof entry.negativePrompt === 'string' ? entry.negativePrompt : '';
      if (entry.hasNegativePrompt === true && negText.trim() !== '') {
        const neg = document.createElement('div');
        neg.className = 'history-text history-neg';
        neg.textContent = '负面：' + negText;
        neg.title = '点击展开 / 收起';
        neg.addEventListener('click', () => item.classList.toggle('expanded'));
        item.append(neg);
      }
      el.historyList.appendChild(item);
    }
  }

  function restoreHistoryVersion(entry) {
    const draft = state.draft;
    if (!draft) return;
    closeHistory();
    const target = promptSnapshot(entry);
    if (promptSnapshotKey(promptSnapshot(draft)) === promptSnapshotKey(target)) {
      toast('当前提示词已经是这个版本');
      return;
    }
    state.undoStack.push(promptSnapshot(draft));
    if (state.undoStack.length > MAX_UNDO) state.undoStack.shift();
    state.redoStack = [];
    applyPromptState(target);
    focusPromptEnd(state.lastPromptField);
    toast('已回退到历史版本，点击“保存”后写入');
  }

  /* ───────── 确认弹窗 ───────── */

  function askModal({ title, text, buttons, cancelValue = 'cancel' }) {
    return new Promise((resolve) => {
      if (state.modalResolve) {
        const prev = state.modalResolve;
        state.modalResolve = null;
        prev(state.modalCancelValue);
      }
      el.modalTitle.textContent = title || '';
      el.modalText.textContent = text || '';
      el.modalActions.replaceChildren();
      let focusTarget = null;
      for (const b of buttons || []) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className =
          b.kind === 'primary' ? 'primary-btn' : b.kind === 'danger' ? 'ghost-btn danger' : 'ghost-btn';
        btn.textContent = b.label;
        btn.addEventListener('click', () => resolveModal(b.value));
        el.modalActions.appendChild(btn);
        if (b.value === cancelValue && !focusTarget) focusTarget = btn;
      }
      if (!focusTarget) focusTarget = el.modalActions.querySelector('button');
      state.modalResolve = resolve;
      state.modalCancelValue = cancelValue;
      openOverlay(el.modalLayer);
      setTimeout(() => {
        if (focusTarget && state.modalResolve === resolve) focusTarget.focus();
      }, 30);
    });
  }

  function resolveModal(value) {
    const resolve = state.modalResolve;
    state.modalResolve = null;
    if (el.modalLayer.contains(document.activeElement)) document.activeElement.blur();
    closeOverlay(el.modalLayer);
    if (resolve) resolve(value);
  }

  /* ───────── 事件绑定 ───────── */

  function hasFiles(e) {
    const dt = e.dataTransfer;
    if (!dt) return false;
    const types = dt.types;
    if (!types) return false;
    for (let i = 0; i < types.length; i++) {
      if (types[i] === 'Files') return true;
    }
    return false;
  }

  function handleEscape() {
    if (state.modalResolve) {
      resolveModal(state.modalCancelValue);
      return;
    }
    if (el.lightbox.classList.contains('open')) {
      closeLightbox();
      return;
    }
    if (state.picker) {
      closeGalleryPicker();
      return;
    }
    if (state.crop) {
      closeCrop();
      return;
    }
    if (el.historyOverlay.classList.contains('open')) {
      closeHistory();
      return;
    }
    if (el.detailOverlay.classList.contains('open')) requestCloseDetail();
    else if (el.galleryOverlay.classList.contains('open')) {
      if (state.galleryDeleting) return;
      if (state.galleryDeleteMode) exitGalleryDeleteMode();
      else closeGalleryPage();
    }
  }

  function onKeyDown(e) {
    if (e.key === 'Escape') {
      handleEscape();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 's') {
      if (state.draft && !state.modalResolve && !state.crop) {
        e.preventDefault();
        saveDraft();
      }
    }
  }

  function onDragEnter(e) {
    if (!state.draft || !hasFiles(e)) return;
    e.preventDefault();
    el.detailBody.classList.add('is-dragover');
  }

  function onDragOver(e) {
    if (!state.draft || !hasFiles(e)) return;
    e.preventDefault();
    if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
    el.detailBody.classList.add('is-dragover');
  }

  function onDragLeave(e) {
    if (!state.draft || !hasFiles(e)) return;
    if (e.relatedTarget && el.detailBody.contains(e.relatedTarget)) return;
    el.detailBody.classList.remove('is-dragover');
  }

  function onDrop(e) {
    if (!state.draft) return;
    const files = e.dataTransfer && e.dataTransfer.files ? Array.from(e.dataTransfer.files) : [];
    el.detailBody.classList.remove('is-dragover');
    if (!files.length) return;
    e.preventDefault();
    const targetIsCover = !!(e.target && e.target.closest && e.target.closest('#partCover'));
    if (targetIsCover) {
      const file = files.find(isAcceptedImageFile);
      if (file) startCropFromFile(file);
      else toast('请拖入 PNG、JPG、WebP、GIF、BMP 或 AVIF 图片', 'warn');
    } else {
      addImages(files);
    }
  }

  function bindEvents() {
    const applySearch = () => {
      state.searchQuery = el.searchInput.value;
      el.searchClearBtn.hidden = el.searchInput.value.length === 0;
      el.railViewport.scrollLeft = 0;
      applySearchFilter();
    };
    el.searchInput.addEventListener('input', applySearch);
    el.searchClearBtn.addEventListener('click', () => {
      el.searchInput.value = '';
      applySearch();
      el.searchInput.focus();
    });

    el.openGalleryBtn.addEventListener('click', openGalleryPage);
    el.galleryCloseBtn.addEventListener('click', closeGalleryPage);
    el.galleryRefreshBtn.addEventListener('click', loadGalleryPage);
    el.galleryFolderBtn.addEventListener('click', async () => {
      if (!api || !api.openGalleryFolder) {
        toast('桌面接口不可用，无法打开画廊文件夹', 'error');
        return;
      }
      const res = await api.openGalleryFolder();
      if (!res || !res.ok) toast((res && res.error) || '无法打开画廊文件夹', 'error');
    });
    el.galleryDeleteBtn.addEventListener('click', toggleGalleryDeleteMode);
    el.galleryCancelDeleteBtn.addEventListener('click', exitGalleryDeleteMode);
    el.galleryConfirmDeleteBtn.addEventListener('click', () => {
      void confirmGalleryDelete();
    });
    el.galleryOverlay.addEventListener('mousedown', (e) => {
      if (e.target === el.galleryOverlay && !state.galleryDeleting) closeGalleryPage();
    });

    el.pickerCloseBtn.addEventListener('click', () => closeGalleryPicker());
    el.pickerCancelBtn.addEventListener('click', () => closeGalleryPicker());
    el.pickerOtherBtn.addEventListener('click', pickOtherFolder);
    el.pickerConfirmBtn.addEventListener('click', () => {
      void confirmGalleryPicker();
    });
    el.pickerOverlay.addEventListener('mousedown', (e) => {
      if (e.target === el.pickerOverlay) closeGalleryPicker();
    });

    /* 详情页 */
    el.detailBackBtn.addEventListener('click', requestCloseDetail);
    el.saveCaseBtn.addEventListener('click', () => {
      saveDraft();
    });
    el.deleteCaseBtn.addEventListener('click', deleteCurrentCase);
    el.detailOverlay.addEventListener('mousedown', (e) => {
      if (e.target === el.detailOverlay) requestCloseDetail();
    });
    el.titleInput.addEventListener('input', () => {
      if (!state.draft) return;
      state.draft.title = el.titleInput.value;
      syncDirty();
    });

    /* 封面 */
    el.coverSlot.addEventListener('click', pickCover);
    el.changeCoverBtn.addEventListener('click', pickCover);
    el.coverFileInput.addEventListener('change', () => {
      const file = el.coverFileInput.files && el.coverFileInput.files[0];
      el.coverFileInput.value = '';
      if (file) startCropFromFile(file);
    });

    /* 展示图片 */
    el.galleryFileInput.addEventListener('change', () => {
      const files = Array.from(el.galleryFileInput.files || []);
      el.galleryFileInput.value = '';
      if (files.length) addImages(files);
    });

    /* 提示词 */
    el.promptInput.addEventListener('input', () => onPromptInput('positive'));
    el.negativePromptInput.addEventListener('input', () => onPromptInput('negative'));
    el.promptInput.addEventListener('focus', () => {
      state.lastPromptField = 'positive';
    });
    el.negativePromptInput.addEventListener('focus', () => {
      state.lastPromptField = 'negative';
    });
    el.negativePromptToggle.addEventListener('change', onNegativeToggle);
    el.undoBtn.addEventListener('click', doUndo);
    el.redoBtn.addEventListener('click', doRedo);
    el.historyBtn.addEventListener('click', openHistory);
    el.historyCloseBtn.addEventListener('click', closeHistory);
    el.historyOverlay.addEventListener('mousedown', (e) => {
      if (e.target === el.historyOverlay) closeHistory();
    });

    /* 裁剪 */
    el.cropCloseBtn.addEventListener('click', closeCrop);
    el.cropCancelBtn.addEventListener('click', closeCrop);
    el.cropConfirmBtn.addEventListener('click', confirmCrop);
    el.cropOverlay.addEventListener('mousedown', (e) => {
      if (e.target === el.cropOverlay) closeCrop();
    });
    el.cropResetBtn.addEventListener('click', () => {
      const c = state.crop;
      if (!c) return;
      c.zoom = 1;
      centerCrop();
      updateCropZoomUI();
    });
    el.cropZoom.addEventListener('input', () => {
      setCropZoom(Number(el.cropZoom.value) / 100);
    });

    el.cropStage.addEventListener('pointerdown', (e) => {
      const c = state.crop;
      if (!c || c.busy || e.button !== 0) return;
      e.preventDefault();
      c.drag = { id: e.pointerId, sx: e.clientX, sy: e.clientY, ox: c.x, oy: c.y };
      try {
        el.cropStage.setPointerCapture(e.pointerId);
      } catch {
        /* 忽略 */
      }
      el.cropStage.classList.add('grabbing');
    });
    el.cropStage.addEventListener('pointermove', (e) => {
      const c = state.crop;
      if (!c || !c.drag || c.drag.id !== e.pointerId) return;
      c.x = c.drag.ox + (e.clientX - c.drag.sx);
      c.y = c.drag.oy + (e.clientY - c.drag.sy);
      applyCropTransform();
    });
    const endCropDrag = (e) => {
      const c = state.crop;
      if (!c || !c.drag || c.drag.id !== e.pointerId) return;
      c.drag = null;
      el.cropStage.classList.remove('grabbing');
      try {
        el.cropStage.releasePointerCapture(e.pointerId);
      } catch {
        /* 忽略 */
      }
    };
    el.cropStage.addEventListener('pointerup', endCropDrag);
    el.cropStage.addEventListener('pointercancel', endCropDrag);
    el.cropStage.addEventListener(
      'wheel',
      (e) => {
        const c = state.crop;
        if (!c || c.busy) return;
        e.preventDefault();
        const rect = el.cropStage.getBoundingClientRect();
        const factor = e.deltaY < 0 ? 1.08 : 1 / 1.08;
        setCropZoom(c.zoom * factor, {
          x: e.clientX - rect.left,
          y: e.clientY - rect.top,
        });
      },
      { passive: false }
    );

    /* 预览大图 */
    el.lightboxCloseBtn.addEventListener('click', closeLightbox);
    el.lightbox.addEventListener('mousedown', (e) => {
      if (e.target === el.lightbox) closeLightbox();
    });

    /* 拖放图片 */
    el.detailBody.addEventListener('dragenter', onDragEnter);
    el.detailBody.addEventListener('dragover', onDragOver);
    el.detailBody.addEventListener('dragleave', onDragLeave);
    el.detailBody.addEventListener('drop', onDrop);
    window.addEventListener('dragover', (e) => e.preventDefault());
    window.addEventListener('drop', (e) => e.preventDefault());

    /* 横向滚轮 */
    el.railViewport.addEventListener(
      'wheel',
      (e) => {
        if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
          el.railViewport.scrollLeft += e.deltaY;
          e.preventDefault();
        }
      },
      { passive: false }
    );

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', () => {
      if (state.crop) layoutCrop(false);
    });
  }

  /* ───────── 生图功能桥接 ───────── */

  async function reloadLibraryFromDisk() {
    const res = await api.loadLibrary();
    if (!res || !res.ok) throw new Error((res && res.error) || '读取数据失败');
    state.library = res.library || { version: 1, cases: [] };
    renderRail();
    return state.library;
  }

  function titleFromPrompt(prompt) {
    const text = String(prompt || '').replace(/\s+/g, ' ').trim();
    if (!text) return '未命名案例';
    return text.length > 24 ? text.slice(0, 24) + '…' : text;
  }

  function generatedFileOf(value) {
    if (typeof value === 'string') return value;
    return value && typeof value.file === 'string' ? value.file : '';
  }

  async function createCaseFromGenerated(data) {
    if (!data || !data.image || !data.cover) throw new Error('生成图片数据不完整');
    if (state.draft) throw new Error('请先关闭当前打开的案例，再新建生成案例');
    if (!api) throw new Error('桌面接口不可用');
    const imageFile = generatedFileOf(data.image);
    const coverFile = generatedFileOf(data.cover);
    if (!imageFile) throw new Error('生成图片数据不完整');
    const meta = data.meta || {};
    const negativePrompt = String(meta.negativePrompt || '');
    const hasNegativePrompt = meta.hasNegativePrompt === true || negativePrompt.trim() !== '';
    const res = await api.saveCase({
      title: titleFromPrompt(meta.prompt),
      prompt: String(meta.prompt || ''),
      negativePrompt,
      hasNegativePrompt,
      cover: coverFile || null,
      images: [imageFile],
    });
    if (!res || !res.ok) throw new Error((res && res.error) || '新建案例失败');
    state.library = res.library || state.library;
    renderRail();
    const rec = res.caseRecord || {};
    return { id: rec.id, title: rec.title || '未命名案例' };
  }

  async function addGeneratedToCase(caseId, data) {
    if (!data || !data.image) throw new Error('生成图片数据不完整');
    if (state.draft) throw new Error('请先关闭当前打开的案例，再添加到已有案例');
    if (!api) throw new Error('桌面接口不可用');
    const imageFile = generatedFileOf(data.image);
    if (!imageFile) throw new Error('生成图片数据不完整');
    const got = await api.getCase(caseId);
    if (!got || !got.ok) throw new Error((got && got.error) || '读取案例失败');
    const rec = got.caseRecord;
    if (!rec) throw new Error('案例不存在');
    const existing = Array.isArray(rec.images) ? rec.images : [];
    if (existing.includes(imageFile)) return { id: rec.id, title: rec.title, unchanged: true };
    if (existing.length >= 24) throw new Error('每个案例最多保留 24 张展示图片');
    const res = await api.saveCase({
      id: rec.id,
      title: rec.title,
      prompt: rec.prompt || '',
      negativePrompt: rec.negativePrompt || '',
      hasNegativePrompt: rec.hasNegativePrompt === true,
      cover: rec.cover || generatedFileOf(data.cover) || null,
      images: existing.concat(imageFile),
    });
    if (!res || !res.ok) throw new Error((res && res.error) || '添加到案例失败');
    state.library = res.library || state.library;
    renderRail();
    return { id: rec.id, title: rec.title };
  }

  window.kreaApp = {
    refreshLibrary: reloadLibraryFromDisk,
    createCaseFromGenerated,
    addGeneratedToCase,
    toast: (message, kind = '') => toast(message, kind),
    mediaThumbUrl: (file) => mediaThumbUrl(file),
    formatTime: (ts) => formatTime(ts),
    openLightbox: (url) => openLightbox(url),
  };

  /* ───────── 启动 ───────── */

  async function init() {
    bindEvents();
    if (!api) {
      toast('桌面接口不可用，请通过 Krea2图鉴.exe 启动', 'error');
      renderRail();
      return;
    }
    try {
      const res = await api.loadLibrary();
      if (!res || !res.ok) {
        toast(`读取数据失败：${(res && res.error) || '未知错误'}`, 'error');
        renderRail();
        return;
      }
      state.library = res.library || { version: 1, cases: [] };
      state.dataDir = res.dataDir || '';
      el.dataPath.textContent = state.dataDir
        ? `数据保存在：${state.dataDir}`
        : '所有内容仅保存在本机';
      if (res.warning) toast(res.warning, 'warn');
      renderRail();
    } catch (err) {
      toast('读取数据失败：' + (err && err.message ? err.message : err), 'error');
      renderRail();
    }
  }

  init();
})();
