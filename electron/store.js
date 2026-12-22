const fs = require('fs');
const path = require('path');
const os = require('os');
const { app } = require('electron');
const { DEFAULT_ACCENT_COLOR, DEFAULT_CATEGORY_COLORS } = require('./classifier');

const DEFAULT_MUSIC_DIR = path.join(os.homedir(), 'Music', 'MonsterSiren');

const DEFAULT_RANDOM_CATEGORIES = ['ep', 'ost', 'cc', 'mode', 'special'];

const DEFAULT_DESKTOP_LYRICS = {
  enabled: false,
  locked: false,
  x: null,
  y: null,
  width: 740,
  height: 172,
  fontSize: 24,
  opacity: 65, // 0..100 frame background opacity (%)
  style: 'glass', // glass (Arknights Tactical Frame) | stroked
};

function detectDefaultLanguage() {
  try {
    const loc = (app.getLocale() || '').toLowerCase();
    if (loc.startsWith('zh-cn') || loc.startsWith('zh-sg') || loc.includes('hans')) return 'zh-CN';
    if (loc.startsWith('zh')) return 'zh-TW';
    if (loc.startsWith('ja')) return 'ja';
    if (loc.startsWith('ko')) return 'ko';
    if (loc.startsWith('en')) return 'en';
  } catch {
    // fallback
  }
  return 'zh-TW';
}

const DEFAULT_CONFIG = {
  language: 'zh-TW', // zh-TW | zh-CN | en | ja | ko
  downloadDir: DEFAULT_MUSIC_DIR,
  concurrency: 3,
  sortOrder: 'newest', // newest | oldest | downloaded | name
  coverSize: 175, // px (120..240)
  instrumentalPolicy: 'ask', // ask | include | skip
  hideInstrumental: false,
  randomCategories: [...DEFAULT_RANDOM_CATEGORIES],
  autoPlayRandomAlbum: false,
  autoRandomCategories: [...DEFAULT_RANDOM_CATEGORIES],
  accentColor: DEFAULT_ACCENT_COLOR,
  desktopLyrics: { ...DEFAULT_DESKTOP_LYRICS },
  volume: 0.8,
  playMode: 'sequence', // sequence | loop-all | loop-one | shuffle
  categoryColors: { ...DEFAULT_CATEGORY_COLORS },
  categoryOverrides: {}, // { [albumCid]: 'ep'|'ost'|'cc'|'mode'|'special' }
  blacklistedAlbums: [], // [albumCid, ...]
  blacklistedSongs: [], // [songCid, ...]
  playlists: [], // [{ id, name, createdAt, songCids: [] }]
};

class Store {
  constructor() {
    this.userDataDir = app.getPath('userData');
    this.filePath = path.join(this.userDataDir, 'msr-config.json');
    this._migrateLegacyIfNeeded();
    this.data = this._load();
    this._ensureDownloadDir();
  }

  // Seamlessly preserve user's config when rebranding from 塞壬唱片音樂庫 -> MSRP
  _migrateLegacyIfNeeded() {
    try {
      if (fs.existsSync(this.filePath)) return;
      const appDataRoot = app.getPath('appData');
      const legacyCandidates = [
        path.join(appDataRoot, '塞壬唱片音樂庫', 'msr-config.json'),
        path.join(appDataRoot, 'msr-music', 'msr-config.json'),
      ];
      for (const oldPath of legacyCandidates) {
        if (fs.existsSync(oldPath)) {
          fs.mkdirSync(this.userDataDir, { recursive: true });
          fs.copyFileSync(oldPath, this.filePath);
          break;
        }
      }
    } catch (err) {
      console.error('[Store] Legacy migration skipped:', err.message);
    }
  }

  _load() {
    try {
      if (fs.existsSync(this.filePath)) {
        const raw = fs.readFileSync(this.filePath, 'utf8');
        const parsed = JSON.parse(raw);
        return {
          ...DEFAULT_CONFIG,
          ...parsed,
          randomCategories:
            Array.isArray(parsed.randomCategories) && parsed.randomCategories.length > 0
              ? parsed.randomCategories
              : [...DEFAULT_RANDOM_CATEGORIES],
          autoRandomCategories:
            Array.isArray(parsed.autoRandomCategories) && parsed.autoRandomCategories.length > 0
              ? parsed.autoRandomCategories
              : [...DEFAULT_RANDOM_CATEGORIES],
          accentColor: parsed.accentColor || DEFAULT_ACCENT_COLOR,
          language: parsed.language || 'zh-TW',
          desktopLyrics: {
            ...DEFAULT_DESKTOP_LYRICS,
            ...(parsed.desktopLyrics || {}),
          },
          categoryColors: {
            ...DEFAULT_CATEGORY_COLORS,
            ...(parsed.categoryColors || {}),
          },
          categoryOverrides: parsed.categoryOverrides || {},
          blacklistedAlbums: Array.isArray(parsed.blacklistedAlbums)
            ? [...new Set(parsed.blacklistedAlbums.map(String))]
            : [],
          blacklistedSongs: Array.isArray(parsed.blacklistedSongs)
            ? [...new Set(parsed.blacklistedSongs.map(String))]
            : [],
          playlists: Array.isArray(parsed.playlists) ? parsed.playlists : [],
        };
      }
    } catch (err) {
      console.error('[Store] Failed to load config:', err);
    }
    return {
      ...DEFAULT_CONFIG,
      language: detectDefaultLanguage(),
      categoryColors: { ...DEFAULT_CATEGORY_COLORS },
    };
  }

  _save() {
    try {
      fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
      fs.writeFileSync(this.filePath, JSON.stringify(this.data, null, 2), 'utf8');
    } catch (err) {
      console.error('[Store] Failed to save config:', err);
    }
  }

  _ensureDownloadDir() {
    try {
      if (this.data.downloadDir) {
        fs.mkdirSync(this.data.downloadDir, { recursive: true });
      }
    } catch (err) {
      console.error('[Store] Failed to ensure downloadDir:', err);
    }
  }

  getAll() {
    return {
      ...this.data,
      categoryColors: {
        ...DEFAULT_CATEGORY_COLORS,
        ...(this.data.categoryColors || {}),
      },
    };
  }

  get(key) {
    return this.data[key];
  }

  update(patch) {
    const next = { ...this.data, ...patch };
    if (patch.categoryColors) {
      next.categoryColors = {
        ...DEFAULT_CATEGORY_COLORS,
        ...(this.data.categoryColors || {}),
        ...patch.categoryColors,
      };
    }
    if (patch.desktopLyrics) {
      next.desktopLyrics = {
        ...DEFAULT_DESKTOP_LYRICS,
        ...(this.data.desktopLyrics || {}),
        ...patch.desktopLyrics,
      };
    }
    this.data = next;
    if (patch.downloadDir) {
      this._ensureDownloadDir();
    }
    this._save();
    return this.getAll();
  }

  setCategoryOverride(albumCid, categoryId) {
    const overrides = { ...(this.data.categoryOverrides || {}) };
    if (!categoryId || categoryId === 'auto') {
      delete overrides[String(albumCid)];
    } else {
      overrides[String(albumCid)] = categoryId;
    }
    return this.update({ categoryOverrides: overrides });
  }

  createPlaylist(name, initialSongCids = []) {
    const id = 'pl_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6);
    const unique = [...new Set(initialSongCids.map(String))];
    const playlist = {
      id,
      name: (name || '未命名歌單').trim(),
      createdAt: Date.now(),
      songCids: unique,
    };
    const playlists = [playlist, ...(this.data.playlists || [])];
    this.update({ playlists });
    return playlist;
  }

  renamePlaylist(id, name) {
    const playlists = (this.data.playlists || []).map((pl) =>
      pl.id === id ? { ...pl, name: (name || pl.name).trim() } : pl
    );
    this.update({ playlists });
    return playlists;
  }

  deletePlaylist(id) {
    const playlists = (this.data.playlists || []).filter((pl) => pl.id !== id);
    this.update({ playlists });
    return playlists;
  }

  addSongsToPlaylist(id, songCids) {
    const toAdd = songCids.map(String);
    const playlists = (this.data.playlists || []).map((pl) => {
      if (pl.id !== id) return pl;
      const existing = new Set(pl.songCids.map(String));
      const next = [...pl.songCids];
      for (const cid of toAdd) {
        if (!existing.has(cid)) {
          existing.add(cid);
          next.push(cid);
        }
      }
      return { ...pl, songCids: next };
    });
    this.update({ playlists });
    return playlists;
  }

  removeSongsFromPlaylist(id, songCids) {
    const removeSet = new Set(songCids.map(String));
    const playlists = (this.data.playlists || []).map((pl) =>
      pl.id === id ? { ...pl, songCids: pl.songCids.filter((c) => !removeSet.has(String(c))) } : pl
    );
    this.update({ playlists });
    return playlists;
  }
}

module.exports = Store;
