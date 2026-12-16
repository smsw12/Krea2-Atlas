'use strict';

const { contextBridge, ipcRenderer, webUtils } = require('electron');

contextBridge.exposeInMainWorld('krea', {
  loadLibrary: () => ipcRenderer.invoke('library:load'),
  getCase: (id) => ipcRenderer.invoke('case:get', id),
  saveCase: (payload) => ipcRenderer.invoke('case:save', payload),
  deleteCase: (id) => ipcRenderer.invoke('case:delete', id),
  importMedia: (items, kind) => ipcRenderer.invoke('media:import', { items, kind }),
  cleanupMedia: () => ipcRenderer.invoke('media:cleanup'),
  galleryList: () => ipcRenderer.invoke('gallery:list'),
  galleryRead: (names) => ipcRenderer.invoke('gallery:read', { names }),
  galleryImport: (names) => ipcRenderer.invoke('gallery:import', { names }),
  galleryDelete: (names) => ipcRenderer.invoke('gallery:delete', { names }),
  getFilePath: (file) => {
    try {
      return webUtils.getPathForFile(file) || '';
    } catch {
      return '';
    }
  },
  openDataFolder: () => ipcRenderer.invoke('app:openDataFolder'),
  openGalleryFolder: () => ipcRenderer.invoke('app:openGalleryFolder'),
  comfyStatus: () => ipcRenderer.invoke('comfy:status'),
  comfyPrepare: () => ipcRenderer.invoke('comfy:prepare'),
  comfyWorkflows: (payload) => ipcRenderer.invoke('comfy:workflows', payload),
  comfyConfigure: (payload) => ipcRenderer.invoke('comfy:configure', payload),
  comfyGenerate: (payload) => ipcRenderer.invoke('comfy:generate', payload),
  comfyCancel: () => ipcRenderer.invoke('comfy:cancel'),
  comfySaveToGallery: (id) => ipcRenderer.invoke('comfy:saveToGallery', { id }),
  comfyAdopt: (id) => ipcRenderer.invoke('comfy:adopt', { id }),
  comfyDeleteResult: (id) => ipcRenderer.invoke('comfy:deleteResult', { id }),
  comfyClearResults: () => ipcRenderer.invoke('comfy:clearResults'),
  setDirty: (value) => ipcRenderer.send('app:set-dirty', !!value),
});
