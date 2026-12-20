'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { contextBridge, ipcRenderer, webUtils } = require('electron');
const { RESOLUTION_RATIOS } = require('./resolution-presets.cjs');

const EDITION = (() => {
  try {
    const data = JSON.parse(fs.readFileSync(path.join(__dirname, 'edition.json'), 'utf8'));
    return data && data.edition === 'builtin' ? 'builtin' : 'full';
  } catch {
    return 'full';
  }
})();

const api = {
  edition: EDITION,
  ratios: RESOLUTION_RATIOS,
  loadLibrary: () => ipcRenderer.invoke('library:load'),
  getCase: (id) => ipcRenderer.invoke('case:get', id),
  saveCase: (payload) => ipcRenderer.invoke('case:save', payload),
  deleteCase: (id) => ipcRenderer.invoke('case:delete', id),
  importMedia: (items, kind) => ipcRenderer.invoke('media:import', { items, kind }),
  mediaRead: (name) => ipcRenderer.invoke('media:read', { name }),
  cleanupMedia: () => ipcRenderer.invoke('media:cleanup'),
  galleryList: () => ipcRenderer.invoke('gallery:list'),
  galleryRead: (names) => ipcRenderer.invoke('gallery:read', { names }),
  galleryImport: (names) => ipcRenderer.invoke('gallery:import', { names }),
  galleryDelete: (names) => ipcRenderer.invoke('gallery:delete', { names }),
  referenceList: () => ipcRenderer.invoke('reference:list'),
  getFilePath: (file) => {
    try {
      return webUtils.getPathForFile(file) || '';
    } catch {
      return '';
    }
  },
  openDataFolder: () => ipcRenderer.invoke('app:openDataFolder'),
  openGalleryFolder: () => ipcRenderer.invoke('app:openGalleryFolder'),
  openReferenceFolder: () => ipcRenderer.invoke('app:openReferenceFolder'),
  openGithub: () =>
    ipcRenderer.invoke('app:openExternal', {
      url: 'https://github.com/smsw12/Krea2-Atlas/releases',
    }),
  settingsGet: () => ipcRenderer.invoke('settings:get'),
  settingsUpdate: (payload) => ipcRenderer.invoke('settings:update', payload),
  systemUsage: () => ipcRenderer.invoke('system:usage'),
  comfyStatus: () => ipcRenderer.invoke('comfy:status'),
  comfyPrepare: () => ipcRenderer.invoke('comfy:prepare'),
  comfyStop: () => ipcRenderer.invoke('comfy:stop'),
  comfyWorkflows: (payload) => ipcRenderer.invoke('comfy:workflows', payload),
  comfyWorkflowCheck: (payload) => ipcRenderer.invoke('comfy:workflowCheck', payload),
  comfyWorkflowCreate: (payload) => ipcRenderer.invoke('comfy:workflowCreate', payload),
  comfyWorkflowImport: (payload) => ipcRenderer.invoke('comfy:workflowImport', payload),
  comfyLora: (payload) => ipcRenderer.invoke('comfy:lora', payload),
  comfyLoraSave: (payload) => ipcRenderer.invoke('comfy:loraSave', payload),
  comfyLoraReset: (payload) => ipcRenderer.invoke('comfy:loraReset', payload),
  comfyGenerate: (payload) => ipcRenderer.invoke('comfy:generate', payload),
  comfyCancel: () => ipcRenderer.invoke('comfy:cancel'),
  comfySaveToGallery: (id) => ipcRenderer.invoke('comfy:saveToGallery', { id }),
  comfyGalleryStatus: (id) => ipcRenderer.invoke('comfy:galleryStatus', { id }),
  comfyRemoveFromGallery: (id) => ipcRenderer.invoke('comfy:removeFromGallery', { id }),
  comfyAdopt: (id) => ipcRenderer.invoke('comfy:adopt', { id }),
  comfyDeleteResult: (id) => ipcRenderer.invoke('comfy:deleteResult', { id }),
  comfyClearResults: () => ipcRenderer.invoke('comfy:clearResults'),
  comfyResults: () => ipcRenderer.invoke('comfy:results'),
  aiStatus: () => ipcRenderer.invoke('ai:status'),
  aiConfigure: (payload) => ipcRenderer.invoke('ai:configure', payload),
  aiOptions: (payload) => ipcRenderer.invoke('ai:options', payload),
  aiOptimize: (payload) => ipcRenderer.invoke('ai:optimize', payload),
  aiGeneratePrompt: (payload) => ipcRenderer.invoke('ai:generatePrompt', payload),
  aiRevisePrompt: (payload) => ipcRenderer.invoke('ai:revisePrompt', payload),
  aiBalance: () => ipcRenderer.invoke('ai:balance'),
  onWindowStateChanged: (callback) => {
    if (typeof callback !== 'function') return () => {};
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on('window:state-changed', listener);
    return () => ipcRenderer.removeListener('window:state-changed', listener);
  },
  onResultsCleared: (callback) => {
    if (typeof callback !== 'function') return () => {};
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on('comfy:results-cleared', listener);
    return () => ipcRenderer.removeListener('comfy:results-cleared', listener);
  },
  onReferenceChanged: (callback) => {
    if (typeof callback !== 'function') return () => {};
    const listener = () => callback();
    ipcRenderer.on('reference:changed', listener);
    return () => ipcRenderer.removeListener('reference:changed', listener);
  },
  setDirty: (value) => ipcRenderer.send('app:set-dirty', !!value),
};

if (EDITION === 'full') {
  api.comfyConfigure = (payload) => ipcRenderer.invoke('comfy:configure', payload);
}

contextBridge.exposeInMainWorld('krea', api);
