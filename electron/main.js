const fs = require('fs');
const http = require('http');
const crypto = require('crypto');
const path = require('path');
const { app, BrowserWindow, ipcMain, dialog, shell } = require('electron');
const Store = require('./store');
const MsrApi = require('./msrApi');
const DownloadManager = require('./downloader');
const DesktopLyricsManager = require('./desktopLyrics');
const SilenceTrimmer = require('./silenceTrimmer');
const { CATEGORIES, DEFAULT_CATEGORY_COLORS } = require('./classifier');
const { scanLibrary, readLyricsFile, deleteLocalSong, sanitizeFilename } = require('./scanner');

let mainWindow = null;
let store = null;
let api = null;
let downloader = null;
let desktopLyrics = null;
let silenceTrimmer = null;
let downloadedMap = {};

// Local loopback HTTP streaming server for rock-solid Chromium <audio> FLAC/WAV/MP3 playback & seeking
let mediaServer = null;
let mediaPort = 0;
const mediaToken = crypto.randomBytes(16).toString('hex');

function getMimeType(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === '.flac') return 'audio/flac';
  if (ext === '.wav') return 'audio/wav';
  if (ext === '.mp3') return 'audio/mpeg';
  return 'application/octet-stream';
}

function startMediaServer() {
  return new Promise((resolve, reject) => {
    mediaServer = http.createServer((req, res) => {
      try {
        const parsedUrl = new URL(req.url, 'http://127.0.0.1');
        if (parsedUrl.pathname !== '/audio') {
          res.writeHead(404);
          res.end('Not Found');
          return;
        }
        if (parsedUrl.searchParams.get('t') !== mediaToken) {
          res.writeHead(403);
          res.end('Forbidden');
          return;
        }
        const encoded = parsedUrl.searchParams.get('p');
        if (!encoded) {
          res.writeHead(400);
          res.end('Missing file path');
          return;
        }

        const filePath = Buffer.from(encoded, 'base64url').toString('utf8');
        if (!fs.existsSync(filePath)) {
          res.writeHead(404);
          res.end('File not found');
          return;
        }

        const stat = fs.statSync(filePath);
        const fileSize = stat.size;
        const mime = getMimeType(filePath);
        const commonHeaders = {
          'Content-Type': mime,
          'Accept-Ranges': 'bytes',
          'Access-Control-Allow-Origin': '*',
          'Cache-Control': 'no-cache',
        };

        if (req.method === 'HEAD') {
          res.writeHead(200, { ...commonHeaders, 'Content-Length': fileSize });
          res.end();
          return;
        }

        const rangeHeader = req.headers.range;
        if (rangeHeader) {
          const match = /bytes=(\d*)-(\d*)/.exec(rangeHeader);
          if (match) {
            let start = match[1] ? parseInt(match[1], 10) : 0;
            let end = match[2] ? parseInt(match[2], 10) : fileSize - 1;
            if (!match[1] && match[2]) {
              // Suffix range: bytes=-500
              const suffixLen = parseInt(match[2], 10);
              start = Math.max(0, fileSize - suffixLen);
              end = fileSize - 1;
            }
            end = Math.min(end, fileSize - 1);
            if (start >= fileSize || start > end) {
              res.writeHead(416, { ...commonHeaders, 'Content-Range': `bytes */${fileSize}` });
              res.end();
              return;
            }

            const chunkSize = end - start + 1;
            res.writeHead(206, {
              ...commonHeaders,
              'Content-Range': `bytes ${start}-${end}/${fileSize}`,
              'Content-Length': chunkSize,
            });
            const stream = fs.createReadStream(filePath, { start, end });
            stream.on('error', () => {
              if (!res.headersSent) res.writeHead(500);
              res.end();
            });
            req.on('close', () => stream.destroy());
            stream.pipe(res);
            return;
          }
        }

        res.writeHead(200, { ...commonHeaders, 'Content-Length': fileSize });
        const stream = fs.createReadStream(filePath);
        stream.on('error', () => {
          if (!res.headersSent) res.writeHead(500);
          res.end();
        });
        req.on('close', () => stream.destroy());
        stream.pipe(res);
      } catch (err) {
        console.error('[MediaServer] Error:', err);
        if (!res.headersSent) res.writeHead(500);
        res.end();
      }
    });

    mediaServer.on('error', reject);
    mediaServer.listen(0, '127.0.0.1', () => {
      mediaPort = mediaServer.address().port;
      resolve(mediaPort);
    });
  });
}

function createWindow() {
  mainWindow = new BrowserWindow({
    title: 'MSRP — Monster Siren Record PLUS',
    width: 1280,
    height: 820,
    minWidth: 760,
    minHeight: 560,
    backgroundColor: '#06080d',
    icon: path.join(__dirname, '..', 'resources', 'icon.png'),
    frame: false,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      spellcheck: false,
      backgroundThrottling: false,
    },
  });

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
  });

  mainWindow.on('maximize', () => {
    mainWindow?.webContents.send('window:maximized', true);
  });
  mainWindow.on('unmaximize', () => {
    mainWindow?.webContents.send('window:maximized', false);
  });

  mainWindow.on('closed', () => {
    desktopLyrics?.destroy();
    mainWindow = null;
  });

  // Windows native mouse side buttons (Back / Forward)
  mainWindow.on('app-command', (_e, cmd) => {
    if (cmd === 'browser-backward') {
      mainWindow?.webContents.send('window:navigate', 'back');
    } else if (cmd === 'browser-forward') {
      mainWindow?.webContents.send('window:navigate', 'forward');
    }
  });

  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) {
    mainWindow.loadURL(devUrl);
  } else {
    mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }
}

function performScan() {
  const dir = store.get('downloadDir');
  const fullCatalog = api.getCachedCatalog(store.get('categoryOverrides') || {}) || api.catalog;
  downloadedMap = scanLibrary(dir, fullCatalog);
  mainWindow?.webContents.send('library:updated', downloadedMap);
  return downloadedMap;
}

function setupIpc() {
  ipcMain.handle('categories:get', () => CATEGORIES);
  ipcMain.handle('categories:defaultColors', () => DEFAULT_CATEGORY_COLORS);

  ipcMain.handle('catalog:getCached', () => {
    const overrides = store.get('categoryOverrides') || {};
    const catalog = api.getCachedCatalog(overrides);
    if (!catalog) return { catalog: null, downloadedMap: {} };
    downloadedMap = scanLibrary(store.get('downloadDir'), catalog);
    return { catalog, downloadedMap };
  });

  ipcMain.handle('catalog:sync', async () => {
    const overrides = store.get('categoryOverrides') || {};
    const result = await api.syncCatalog(overrides, () => {
      const refreshed = api.getCachedCatalog(store.get('categoryOverrides') || {});
      if (refreshed) {
        mainWindow?.webContents.send('catalog:updated', refreshed);
      }
    });
    downloadedMap = scanLibrary(store.get('downloadDir'), result.catalog);
    return { ...result, downloadedMap };
  });

  ipcMain.handle('catalog:get', async (_e, forceRefresh = false) => {
    const overrides = store.get('categoryOverrides') || {};
    const catalog = await api.getCatalog(forceRefresh, overrides);
    downloadedMap = scanLibrary(store.get('downloadDir'), catalog);
    return { catalog, downloadedMap };
  });

  ipcMain.handle('album:getCachedDetail', (_e, albumCid) => {
    return api.getCachedAlbumDetail(albumCid);
  });

  ipcMain.handle('album:getAllCachedDetails', () => {
    return api.getAllCachedAlbumDetails();
  });

  ipcMain.handle('album:prefetchAll', (_e, albumCids) => {
    // Fire and forget in background, streaming completed batches to renderer
    // and refreshing auto-classification once new intros arrive!
    api
      .prefetchMissingAlbumDetails(albumCids, (batch) => {
        mainWindow?.webContents.send('album:detailsBatch', batch);
      })
      .then(() => {
        const refreshed = api.getCachedCatalog(store.get('categoryOverrides') || {});
        if (refreshed) {
          mainWindow?.webContents.send('catalog:updated', refreshed);
        }
      })
      .catch(() => {});
    return true;
  });

  ipcMain.handle('album:detail', async (_e, albumCid, forceRefresh = false) => {
    return api.getAlbumDetail(albumCid, forceRefresh);
  });

  ipcMain.handle('config:get', () => store.getAll());

  ipcMain.handle('config:update', (_e, patch) => {
    const prevDir = store.get('downloadDir');
    const updated = store.update(patch);
    if (patch.downloadDir && patch.downloadDir !== prevDir) {
      performScan();
    }
    if (patch.concurrency) {
      downloader?._pump();
    }
    if (patch.desktopLyrics || patch.accentColor) {
      desktopLyrics?.applyConfig();
    }
    return updated;
  });

  ipcMain.handle('config:selectDir', async () => {
    const result = await dialog.showOpenDialog(mainWindow, {
      title: '選擇音樂存放資料夾',
      defaultPath: store.get('downloadDir'),
      properties: ['openDirectory', 'createDirectory'],
    });
    if (result.canceled || !result.filePaths.length) return null;
    const newDir = result.filePaths[0];
    const updated = store.update({ downloadDir: newDir });
    const scanned = performScan();
    return { config: updated, downloadedMap: scanned };
  });

  ipcMain.handle('config:openDir', async (_e, subFolder) => {
    const base = store.get('downloadDir');
    const target = subFolder ? path.join(base, sanitizeFilename(subFolder)) : base;
    if (fs.existsSync(target)) {
      await shell.openPath(target);
    } else if (fs.existsSync(base)) {
      await shell.openPath(base);
    }
    return true;
  });

  ipcMain.handle('config:setCategoryOverride', async (_e, albumCid, categoryId) => {
    const updated = store.setCategoryOverride(albumCid, categoryId);
    const catalog =
      api.getCachedCatalog(updated.categoryOverrides) ||
      (await api.getCatalog(false, updated.categoryOverrides));
    return { config: updated, catalog };
  });

  ipcMain.handle('library:scan', () => performScan());

  ipcMain.handle('library:readLyrics', (_e, lrcPath) => readLyricsFile(lrcPath));

  ipcMain.handle('library:deleteSong', (_e, songCid) => {
    const cid = String(songCid);
    const rec = downloadedMap[cid];
    if (!rec) return { ok: false, downloadedMap };
    const ok = deleteLocalSong(rec.filePath, rec.lrcPath);
    if (ok) {
      delete downloadedMap[cid];
      mainWindow?.webContents.send('library:updated', downloadedMap);
    }
    return { ok, downloadedMap };
  });

  ipcMain.handle('library:deleteAllInstrumentals', () => {
    const fullCatalog = api.getCachedCatalog(store.get('categoryOverrides') || {}) || api.catalog;
    const songsByCid = fullCatalog?.songsByCid || {};
    let deletedCount = 0;
    let freedBytes = 0;
    const deletedCids = [];

    for (const [cid, rec] of Object.entries(downloadedMap)) {
      if (songsByCid[cid]?.isInstrumental) {
        const size = rec.size || 0;
        const ok = deleteLocalSong(rec.filePath, rec.lrcPath);
        if (ok) {
          deletedCount++;
          freedBytes += size;
          deletedCids.push(cid);
          delete downloadedMap[cid];
        }
      }
    }

    if (deletedCount > 0) {
      mainWindow?.webContents.send('library:updated', downloadedMap);
    }
    return { deletedCount, freedBytes, deletedCids, downloadedMap };
  });

  ipcMain.handle('media:url', (_e, filePath) => {
    if (!filePath || !mediaPort) return null;
    const encoded = Buffer.from(filePath, 'utf8').toString('base64url');
    return `http://127.0.0.1:${mediaPort}/audio?t=${mediaToken}&p=${encoded}`;
  });

  ipcMain.handle('download:enqueue', (_e, tasks) => {
    downloader.enqueue(tasks);
    return true;
  });

  ipcMain.handle('download:cancelSong', (_e, songCid) => {
    downloader.cancelSong(songCid);
    return true;
  });

  ipcMain.handle('download:cancelAll', () => {
    downloader.cancelAll();
    return true;
  });

  ipcMain.handle('download:states', () => downloader.getStates());

  // Trailing silence scanner & lossless trimmer
  ipcMain.handle('silence:scan', async (_e, opts = {}) => {
    const fullCatalog = api.getCachedCatalog(store.get('categoryOverrides') || {}) || api.catalog;
    return silenceTrimmer.scan({
      downloadedMap,
      catalog: fullCatalog,
      minSilenceSec: Number(opts.minSilenceSec) || 2.0,
      noiseDb: Number(opts.noiseDb) || -70,
      onProgress: (p) => mainWindow?.webContents.send('silence:progress', p),
    });
  });

  ipcMain.handle('silence:trim', async (_e, items) => {
    const res = await silenceTrimmer.trim({
      items,
      onProgress: (p) => mainWindow?.webContents.send('silence:progress', p),
    });
    // Refresh recorded file sizes in downloadedMap
    for (const [cid, meta] of Object.entries(res.trimmedRecords || {})) {
      if (downloadedMap[cid]) {
        downloadedMap[cid] = { ...downloadedMap[cid], size: meta.size };
      }
    }
    mainWindow?.webContents.send('library:updated', downloadedMap);
    return { ...res, downloadedMap };
  });

  ipcMain.handle('silence:cancel', () => {
    silenceTrimmer?.cancel();
    return true;
  });

  // Playlists
  ipcMain.handle('playlist:create', (_e, name, songCids) => {
    const created = store.createPlaylist(name, songCids);
    return { playlist: created, playlists: store.get('playlists') };
  });
  ipcMain.handle('playlist:rename', (_e, id, name) => store.renamePlaylist(id, name));
  ipcMain.handle('playlist:delete', (_e, id) => store.deletePlaylist(id));
  ipcMain.handle('playlist:addSongs', (_e, id, songCids) => store.addSongsToPlaylist(id, songCids));
  ipcMain.handle('playlist:removeSongs', (_e, id, songCids) => store.removeSongsFromPlaylist(id, songCids));

  // Desktop floating lyrics IPC
  ipcMain.on('lyrics:update', (_e, payload) => {
    desktopLyrics?.updateLyrics(payload);
  });
  ipcMain.on('lyrics:time', (_e, payload) => {
    desktopLyrics?.updateTime(payload);
  });
  ipcMain.on('lyrics:toggleLock', () => {
    desktopLyrics?.toggleLock();
  });
  ipcMain.on('lyrics:disable', () => {
    desktopLyrics?.disable();
  });

  // Window controls
  ipcMain.on('window:minimize', () => mainWindow?.minimize());
  ipcMain.on('window:maximize', () => {
    if (!mainWindow) return;
    if (mainWindow.isMaximized()) mainWindow.unmaximize();
    else mainWindow.maximize();
  });
  ipcMain.on('window:close', () => {
    desktopLyrics?.destroy();
    mainWindow?.close();
  });
}

app.setName('MSRP');
app.commandLine.appendSwitch('disable-features', 'WinUseBrowserSpellChecker');
if (process.platform === 'win32') {
  app.setAppUserModelId('com.msrp.player');
}

app.whenReady().then(async () => {
  await startMediaServer();
  store = new Store();
  api = new MsrApi();
  silenceTrimmer = new SilenceTrimmer();
  desktopLyrics = new DesktopLyricsManager(store, (updatedConfig) => {
    mainWindow?.webContents.send('config:updated', updatedConfig);
  });
  downloader = new DownloadManager({
    store,
    api,
    onProgress: (payload) => {
      mainWindow?.webContents.send('download:progress', payload);
    },
    onComplete: (songCid, localRecord) => {
      downloadedMap[String(songCid)] = localRecord;
      mainWindow?.webContents.send('library:updated', downloadedMap);
    },
  });

  setupIpc();
  createWindow();
  desktopLyrics.applyConfig();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    downloader?.cancelAll();
    silenceTrimmer?.cancel();
    desktopLyrics?.destroy();
    mediaServer?.close();
    app.quit();
  }
});
