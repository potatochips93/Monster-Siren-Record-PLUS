const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('msr', {
  // Catalog & API (cache-first + background sync)
  getCachedCatalog: () => ipcRenderer.invoke('catalog:getCached'),
  syncCatalog: () => ipcRenderer.invoke('catalog:sync'),
  getCatalog: (forceRefresh = false) => ipcRenderer.invoke('catalog:get', forceRefresh),
  getCachedAlbumDetail: (albumCid) => ipcRenderer.invoke('album:getCachedDetail', albumCid),
  getAllCachedAlbumDetails: () => ipcRenderer.invoke('album:getAllCachedDetails'),
  prefetchAllAlbumDetails: (albumCids) => ipcRenderer.invoke('album:prefetchAll', albumCids),
  onAlbumDetailsBatch: (cb) => {
    const handler = (_e, batch) => cb(batch);
    ipcRenderer.on('album:detailsBatch', handler);
    return () => ipcRenderer.removeListener('album:detailsBatch', handler);
  },
  onCatalogUpdated: (cb) => {
    const handler = (_e, catalog) => cb(catalog);
    ipcRenderer.on('catalog:updated', handler);
    return () => ipcRenderer.removeListener('catalog:updated', handler);
  },
  getAlbumDetail: (albumCid, forceRefresh = false) =>
    ipcRenderer.invoke('album:detail', albumCid, forceRefresh),
  getCategories: () => ipcRenderer.invoke('categories:get'),
  getDefaultCategoryColors: () => ipcRenderer.invoke('categories:defaultColors'),

  // Config & Settings
  getConfig: () => ipcRenderer.invoke('config:get'),
  updateConfig: (patch) => ipcRenderer.invoke('config:update', patch),
  onConfigUpdated: (cb) => {
    const handler = (_e, cfg) => cb(cfg);
    ipcRenderer.on('config:updated', handler);
    return () => ipcRenderer.removeListener('config:updated', handler);
  },
  selectDownloadDir: () => ipcRenderer.invoke('config:selectDir'),
  openDownloadDir: (subFolder) => ipcRenderer.invoke('config:openDir', subFolder),
  setCategoryOverride: (albumCid, categoryId) =>
    ipcRenderer.invoke('config:setCategoryOverride', albumCid, categoryId),

  // Desktop Floating Lyrics
  updateDesktopLyrics: (payload) => ipcRenderer.send('lyrics:update', payload),
  updateDesktopLyricsTime: (payload) => ipcRenderer.send('lyrics:time', payload),
  toggleDesktopLyricsLock: () => ipcRenderer.send('lyrics:toggleLock'),

  // Library Scanner & Local Files
  scanLibrary: () => ipcRenderer.invoke('library:scan'),
  readLyrics: (lrcPath) => ipcRenderer.invoke('library:readLyrics', lrcPath),
  deleteLocalSong: (songCid) => ipcRenderer.invoke('library:deleteSong', songCid),
  deleteAllInstrumentals: () => ipcRenderer.invoke('library:deleteAllInstrumentals'),
  getMediaUrl: (filePath) => ipcRenderer.invoke('media:url', filePath),

  // Trailing Silence Trimmer
  scanTrailingSilence: (opts) => ipcRenderer.invoke('silence:scan', opts),
  trimTrailingSilence: (items) => ipcRenderer.invoke('silence:trim', items),
  cancelSilenceTask: () => ipcRenderer.invoke('silence:cancel'),
  onSilenceProgress: (cb) => {
    const handler = (_e, data) => cb(data);
    ipcRenderer.on('silence:progress', handler);
    return () => ipcRenderer.removeListener('silence:progress', handler);
  },

  // Downloads
  enqueueDownloads: (tasks) => ipcRenderer.invoke('download:enqueue', tasks),
  cancelSongDownload: (songCid) => ipcRenderer.invoke('download:cancelSong', songCid),
  cancelAllDownloads: () => ipcRenderer.invoke('download:cancelAll'),
  getDownloadStates: () => ipcRenderer.invoke('download:states'),
  onDownloadProgress: (cb) => {
    const handler = (_e, data) => cb(data);
    ipcRenderer.on('download:progress', handler);
    return () => ipcRenderer.removeListener('download:progress', handler);
  },
  onLibraryUpdated: (cb) => {
    const handler = (_e, data) => cb(data);
    ipcRenderer.on('library:updated', handler);
    return () => ipcRenderer.removeListener('library:updated', handler);
  },

  // Playlists
  createPlaylist: (name, songCids) => ipcRenderer.invoke('playlist:create', name, songCids),
  renamePlaylist: (id, name) => ipcRenderer.invoke('playlist:rename', id, name),
  deletePlaylist: (id) => ipcRenderer.invoke('playlist:delete', id),
  addSongsToPlaylist: (id, songCids) => ipcRenderer.invoke('playlist:addSongs', id, songCids),
  removeSongsFromPlaylist: (id, songCids) => ipcRenderer.invoke('playlist:removeSongs', id, songCids),

  // Window controls & native mouse side-button navigation
  minimize: () => ipcRenderer.send('window:minimize'),
  maximize: () => ipcRenderer.send('window:maximize'),
  close: () => ipcRenderer.send('window:close'),
  onWindowMaximized: (cb) => {
    const handler = (_e, isMax) => cb(isMax);
    ipcRenderer.on('window:maximized', handler);
    return () => ipcRenderer.removeListener('window:maximized', handler);
  },
  onNavigate: (cb) => {
    const handler = (_e, dir) => cb(dir);
    ipcRenderer.on('window:navigate', handler);
    return () => ipcRenderer.removeListener('window:navigate', handler);
  },
});
