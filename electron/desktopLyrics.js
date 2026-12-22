const path = require('path');
const { BrowserWindow, screen } = require('electron');

class DesktopLyricsManager {
  constructor(store, onConfigSync) {
    this.store = store;
    this.onConfigSync = onConfigSync;
    this.win = null;
    this.hasActiveTrack = false;
    this.lastPayload = {
      trackCid: null,
      lines: [],
      activeIndex: -1,
      trackName: '',
      albumName: '',
      isPlaying: false,
      lockLabel: 'Lock',
    };
    this.lastTime = { currentTime: 0, duration: 0 };
    this._saveBoundsTimer = null;
  }

  _getSettings() {
    const cfg = this.store.getAll();
    return {
      enabled: false,
      locked: false,
      x: null,
      y: null,
      width: 740,
      height: 168,
      fontSize: 24,
      opacity: 65,
      style: 'glass',
      ...(cfg.desktopLyrics || {}),
      accentColor: cfg.accentColor || '#0099db',
    };
  }

  _persistBoundsNow() {
    if (!this.win || this.win.isDestroyed()) return;
    const b = this.win.getBounds();
    if (!b || b.width < 100 || b.height < 60) return;
    const cur = this.store.get('desktopLyrics') || {};
    if (
      cur.x === b.x &&
      cur.y === b.y &&
      cur.width === b.width &&
      cur.height === b.height
    ) {
      return;
    }
    const updated = this.store.update({
      desktopLyrics: {
        ...cur,
        x: b.x,
        y: b.y,
        width: b.width,
        height: b.height,
      },
    });
    this.onConfigSync?.(updated);
  }

  applyConfig() {
    const dl = this._getSettings();
    // Never pop up on cold start; only show once a track is actively loaded/played
    if (!dl.enabled || !this.hasActiveTrack) {
      this.destroy();
      return;
    }

    if (!this.win || this.win.isDestroyed()) {
      this._createWindow(dl);
    } else {
      this.win.setIgnoreMouseEvents(Boolean(dl.locked), { forward: false });
      this._pushState();
    }
  }

  _createWindow(dl) {
    const display = screen.getPrimaryDisplay();
    const area = display.workArea;
    // Faithfully restore the user's saved width & height without overriding them
    const width = Math.max(320, Math.min(area.width, Math.round(Number(dl.width) || 740)));
    const height = Math.max(104, Math.min(500, Math.round(Number(dl.height) || 168)));

    let x = typeof dl.x === 'number' ? Math.round(dl.x) : Math.round(area.x + (area.width - width) / 2);
    let y = typeof dl.y === 'number' ? Math.round(dl.y) : Math.round(area.y + area.height - height - 28);

    // Ensure coordinates remain visible on at least one connected display
    const allDisplays = screen.getAllDisplays();
    const isVisibleOnAny = allDisplays.some((d) => {
      const b = d.workArea;
      return x + 80 >= b.x && x <= b.x + b.width - 80 && y + 40 >= b.y && y <= b.y + b.height - 40;
    });
    if (!isVisibleOnAny) {
      x = Math.round(area.x + (area.width - width) / 2);
      y = Math.round(area.y + area.height - height - 28);
    }

    this.win = new BrowserWindow({
      x,
      y,
      width,
      height,
      minWidth: 320,
      minHeight: 104,
      maxHeight: 500,
      frame: false,
      transparent: true,
      hasShadow: false,
      resizable: true,
      skipTaskbar: true,
      alwaysOnTop: true,
      focusable: false,
      show: false,
      backgroundColor: '#00000000',
      webPreferences: {
        preload: path.join(__dirname, 'lyricsPreload.js'),
        contextIsolation: true,
        nodeIntegration: false,
        spellcheck: false,
        backgroundThrottling: false,
      },
    });

    // Enforce exact saved bounds on Windows DPI-scaled displays
    this.win.setBounds({ x, y, width, height });
    this.win.setAlwaysOnTop(true, 'screen-saver');
    this.win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
    this.win.setIgnoreMouseEvents(Boolean(dl.locked), { forward: false });

    this.win.loadFile(path.join(__dirname, 'lyrics.html'));

    this.win.webContents.once('did-finish-load', () => {
      this._pushState();
      if (this.win && !this.win.isDestroyed()) {
        this.win.showInactive();
      }
    });

    const scheduleSaveBounds = () => {
      if (!this.win || this.win.isDestroyed()) return;
      if (this._saveBoundsTimer) clearTimeout(this._saveBoundsTimer);
      this._saveBoundsTimer = setTimeout(() => {
        this._saveBoundsTimer = null;
        this._persistBoundsNow();
      }, 250);
    };

    this.win.on('move', scheduleSaveBounds);
    this.win.on('moved', () => this._persistBoundsNow());
    this.win.on('resize', scheduleSaveBounds);
    this.win.on('resized', () => this._persistBoundsNow());
    this.win.on('closed', () => {
      this.win = null;
    });
  }

  updateLyrics(payload) {
    this.lastPayload = { ...this.lastPayload, ...payload };
    this.hasActiveTrack = Boolean(this.lastPayload.trackCid);
    this.applyConfig();
  }

  updateTime(payload) {
    if (!payload) return;
    this.lastTime = {
      currentTime: Number(payload.currentTime) || 0,
      duration: Number(payload.duration) || 0,
    };
    if (this.win && !this.win.isDestroyed()) {
      this.win.webContents.send('lyrics:time', this.lastTime);
    }
  }

  _pushState() {
    if (!this.win || this.win.isDestroyed()) return;
    const dl = this._getSettings();
    this.win.webContents.send('lyrics:state', {
      ...this.lastPayload,
      currentTime: this.lastTime.currentTime,
      duration: this.lastTime.duration,
      locked: Boolean(dl.locked),
      fontSize: dl.fontSize,
      opacity: typeof dl.opacity === 'number' ? dl.opacity : 65,
      style: dl.style,
      accentColor: dl.accentColor,
    });
  }

  toggleLock() {
    const cur = this.store.get('desktopLyrics') || {};
    const updated = this.store.update({
      desktopLyrics: {
        ...cur,
        locked: !cur.locked,
      },
    });
    this.applyConfig();
    this.onConfigSync?.(updated);
    return updated;
  }

  disable() {
    this._persistBoundsNow();
    const cur = this.store.get('desktopLyrics') || {};
    const updated = this.store.update({
      desktopLyrics: {
        ...cur,
        enabled: false,
      },
    });
    this.destroy();
    this.onConfigSync?.(updated);
    return updated;
  }

  destroy() {
    if (this._saveBoundsTimer) {
      clearTimeout(this._saveBoundsTimer);
      this._saveBoundsTimer = null;
    }
    if (this.win && !this.win.isDestroyed()) {
      this._persistBoundsNow();
      this.win.close();
      this.win = null;
    }
  }
}

module.exports = DesktopLyricsManager;
