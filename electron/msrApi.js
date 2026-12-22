const fs = require('fs');
const path = require('path');
const { app } = require('electron');
const { classifyAlbum, getAlbumDisplayName, isInstrumental } = require('./classifier');
const { JpCatalog } = require('./jpCatalog');

const API_BASE = 'https://monster-siren.hypergryph.com/api';

async function fetchJsonWithRetry(url, retries = 3, timeoutMs = 15000) {
  let lastErr;
  for (let attempt = 1; attempt <= retries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, {
        signal: controller.signal,
        headers: {
          'User-Agent': 'MSRP/1.0',
          Accept: 'application/json',
        },
      });
      clearTimeout(timer);
      if (!res.ok) {
        throw new Error(`HTTP ${res.status} for ${url}`);
      }
      const json = await res.json();
      if (json && json.code !== undefined && json.code !== 0) {
        throw new Error(`API error code ${json.code}: ${json.msg || ''}`);
      }
      return json.data;
    } catch (err) {
      clearTimeout(timer);
      lastErr = err;
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, 600 * attempt));
      }
    }
  }
  throw lastErr;
}

class MsrApi {
  constructor() {
    this.cacheDir = path.join(app.getPath('userData'), 'cache');
    this.catalogCacheFile = path.join(this.cacheDir, 'catalog.json');
    this.albumDetailsCacheFile = path.join(this.cacheDir, 'album-details.json');
    this.albumDetailCache = new Map();
    this.songDetailCache = new Map();
    this.catalog = null;
    this._saveDetailsTimer = null;
    this.jpCatalog = new JpCatalog();

    this._migrateLegacyCacheIfNeeded();
    this._loadAlbumDetailsCache();
  }

  _migrateLegacyCacheIfNeeded() {
    try {
      if (fs.existsSync(this.catalogCacheFile)) return;
      const appDataRoot = app.getPath('appData');
      const legacyCache = path.join(appDataRoot, '塞壬唱片音樂庫', 'cache', 'catalog.json');
      if (fs.existsSync(legacyCache)) {
        fs.mkdirSync(this.cacheDir, { recursive: true });
        fs.copyFileSync(legacyCache, this.catalogCacheFile);
      }
    } catch {
      // ignore
    }
  }

  _loadAlbumDetailsCache() {
    try {
      if (fs.existsSync(this.albumDetailsCacheFile)) {
        const obj = JSON.parse(fs.readFileSync(this.albumDetailsCacheFile, 'utf8'));
        for (const [k, v] of Object.entries(obj || {})) {
          this.albumDetailCache.set(String(k), v);
        }
      }
    } catch (err) {
      console.error('[MsrApi] Failed to read album details disk cache:', err.message);
    }
  }

  _scheduleSaveAlbumDetailsCache() {
    if (this._saveDetailsTimer) clearTimeout(this._saveDetailsTimer);
    this._saveDetailsTimer = setTimeout(() => {
      try {
        fs.mkdirSync(this.cacheDir, { recursive: true });
        const obj = Object.fromEntries(this.albumDetailCache.entries());
        fs.writeFileSync(this.albumDetailsCacheFile, JSON.stringify(obj), 'utf8');
      } catch (err) {
        console.error('[MsrApi] Failed to write album details disk cache:', err.message);
      }
    }, 400);
  }

  _saveCatalogCache(data) {
    try {
      fs.mkdirSync(this.cacheDir, { recursive: true });
      fs.writeFileSync(this.catalogCacheFile, JSON.stringify(data), 'utf8');
    } catch (err) {
      console.error('[MsrApi] Failed to write catalog cache:', err);
    }
  }

  _loadCatalogCache() {
    try {
      if (fs.existsSync(this.catalogCacheFile)) {
        return JSON.parse(fs.readFileSync(this.catalogCacheFile, 'utf8'));
      }
    } catch (err) {
      console.error('[MsrApi] Failed to read catalog cache:', err);
    }
    return null;
  }

  // Instant SSD read (<5ms) so startup shows album wall immediately without waiting on network
  getCachedCatalog(categoryOverrides = {}) {
    if (this.catalog) {
      return this._applyCategories(this.catalog, categoryOverrides);
    }
    const cached = this._loadCatalogCache();
    if (cached) {
      this.catalog = cached;
      return this._applyCategories(this.catalog, categoryOverrides);
    }
    return null;
  }

  // Background or manual sync with official API
  async syncCatalog(categoryOverrides = {}, onJpDiscovered = null) {
    const prevAlbumCids = new Set((this.catalog?.albums || []).map((a) => String(a.cid)));
    const prevSongCount = Object.keys(this.catalog?.songsByCid || {}).length;

    const [albumsRaw, songsRaw] = await Promise.all([
      fetchJsonWithRetry(`${API_BASE}/albums`),
      fetchJsonWithRetry(`${API_BASE}/songs`),
    ]);

    const songsList = songsRaw?.list || [];
    const songsByAlbum = {};
    const songsByCid = {};

    for (const s of songsList) {
      const cid = String(s.cid);
      const albumCid = String(s.albumCid);
      const songObj = {
        cid,
        name: (s.name || '').trim(),
        albumCid,
        artists: s.artists || ['塞壬唱片-MSR'],
        isInstrumental: isInstrumental(s.name),
      };
      songsByCid[cid] = songObj;
      if (!songsByAlbum[albumCid]) songsByAlbum[albumCid] = [];
      songsByAlbum[albumCid].push(songObj);
    }

    const albums = (albumsRaw || []).map((a, index) => {
      const cid = String(a.cid);
      const albumSongs = songsByAlbum[cid] || [];
      return {
        cid,
        index,
        name: (a.name || '').trim(),
        coverUrl: a.coverUrl || '',
        artistes: a.artistes || ['塞壬唱片-MSR'],
        songCids: albumSongs.map((s) => s.cid),
        songCount: albumSongs.length,
        instrumentalCount: albumSongs.filter((s) => s.isInstrumental).length,
      };
    });

    const newAlbumsCount =
      prevAlbumCids.size > 0
        ? albums.filter((a) => !prevAlbumCids.has(a.cid)).length
        : 0;
    const hasChanges =
      prevAlbumCids.size === 0 ||
      newAlbumsCount > 0 ||
      albums.length !== prevAlbumCids.size ||
      songsList.length !== prevSongCount;

    this.catalog = {
      albums,
      songsByCid,
      fetchedAt: Date.now(),
      offline: false,
    };
    this._saveCatalogCache(this.catalog);

    // Fire-and-forget discovery for future JP-exclusive Yostar anniversary albums
    this.jpCatalog
      .discoverNewJpAlbums()
      .then((added) => {
        if (added > 0) onJpDiscovered?.(added);
      })
      .catch(() => {});

    return {
      catalog: this._applyCategories(this.catalog, categoryOverrides),
      newAlbumsCount,
      hasChanges,
    };
  }

  async getCatalog(forceRefresh = false, categoryOverrides = {}) {
    if (!forceRefresh) {
      const cached = this.getCachedCatalog(categoryOverrides);
      if (cached) return cached;
    }
    try {
      const { catalog } = await this.syncCatalog(categoryOverrides);
      return catalog;
    } catch (err) {
      console.error('[MsrApi] Online catalog fetch failed, trying offline cache:', err.message);
      const cached = this.getCachedCatalog(categoryOverrides);
      if (cached) return { ...cached, offline: true };
      throw err;
    }
  }

  _extractDateNum(coverUrl, releaseDate) {
    if (releaseDate) {
      const clean = String(releaseDate).replace(/-/g, '');
      if (/^\d{8}$/.test(clean)) return Number(clean);
    }
    const m = String(coverUrl || '').match(/\/(\d{8})\//);
    return m ? Number(m[1]) : 0;
  }

  _applyCategories(catalog, overrides = {}) {
    const songsByCid = { ...(catalog.songsByCid || {}) };
    const msrAlbums = catalog.albums.map((a) => {
      const detail = this.albumDetailCache.get(String(a.cid));
      const songNames = (a.songCids || [])
        .map((scid) => songsByCid[scid]?.name)
        .filter(Boolean);
      return {
        ...a,
        displayName: getAlbumDisplayName(a),
        category: classifyAlbum(a, a.songCount, overrides, {
          songNames,
          intro: detail?.intro || '',
          instrumentalCount: a.instrumentalCount,
        }),
        isManualCategory: Boolean(overrides && overrides[a.cid]),
        isJpExclusive: false,
        source: 'msr',
        _dateNum: this._extractDateNum(a.coverUrl),
      };
    });

    // Merge Yostar JP-exclusive YouTube Music albums cleanly into SP (chronologically interleaved by release date!)
    const jpRaw = this.jpCatalog.getAllJpAlbums();
    const jpAlbums = jpRaw.map((jp) => {
      const songCids = [];
      for (const s of jp.songs || []) {
        songCids.push(s.cid);
        songsByCid[s.cid] = {
          cid: s.cid,
          videoId: s.videoId,
          name: s.name,
          albumCid: jp.cid,
          artists: s.artists || ['Yostar / Arknights JP'],
          isInstrumental: false,
          source: 'ytm',
        };
      }
      const cid = String(jp.cid);
      const overrideCat = overrides && overrides[cid];
      return {
        cid,
        index: 0,
        name: jp.name,
        displayName: jp.name,
        coverUrl: jp.coverUrl,
        artistes: ['Yostar / Arknights JP'],
        songCids,
        songCount: songCids.length,
        instrumentalCount: 0,
        category: overrideCat || 'special',
        isManualCategory: Boolean(overrideCat),
        isJpExclusive: true,
        source: 'ytm',
        releaseDate: jp.releaseDate,
        _dateNum: this._extractDateNum(jp.coverUrl, jp.releaseDate),
      };
    });

    // Interleave JP albums cleanly into the MSR chronological list by releaseDate
    const combined = [...msrAlbums];
    for (const jp of jpAlbums) {
      let insertAt = combined.findIndex((a) => a._dateNum > 0 && a._dateNum < jp._dateNum);
      if (insertAt === -1) insertAt = combined.length;
      combined.splice(insertAt, 0, jp);
    }

    const albums = combined.map((a, idx) => {
      const { _dateNum, ...clean } = a;
      return { ...clean, index: idx };
    });

    return {
      ...catalog,
      albums,
      songsByCid,
    };
  }

  getCachedAlbumDetail(albumCid) {
    if (this.jpCatalog.isJpAlbumCid(albumCid)) {
      return this.jpCatalog.getAlbumDetail(albumCid);
    }
    return this.albumDetailCache.get(String(albumCid)) || null;
  }

  getAllCachedAlbumDetails() {
    const base = Object.fromEntries(this.albumDetailCache.entries());
    for (const jp of this.jpCatalog.getAllJpAlbums()) {
      base[jp.cid] = this.jpCatalog.getAlbumDetail(jp.cid);
    }
    return base;
  }

  // Gently prefetch missing album intros/banners in background so clicking ANY album is 0ms instant forever
  async prefetchMissingAlbumDetails(albumCids, onBatch) {
    if (this._prefetching) return;
    const missing = (albumCids || [])
      .map(String)
      .filter((cid) => !this.jpCatalog.isJpAlbumCid(cid) && !this.albumDetailCache.has(cid));
    if (missing.length === 0) return;

    this._prefetching = true;
    try {
      const BATCH_SIZE = 5;
      for (let i = 0; i < missing.length; i += BATCH_SIZE) {
        const slice = missing.slice(i, i + BATCH_SIZE);
        const batchResult = {};
        await Promise.all(
          slice.map(async (cid) => {
            try {
              const detail = await this.getAlbumDetail(cid, false);
              if (detail) batchResult[cid] = detail;
            } catch {
              // skip transient network error silently
            }
          })
        );
        if (Object.keys(batchResult).length > 0) {
          onBatch?.(batchResult);
        }
        // Polite 60ms breathing room between batches
        await new Promise((r) => setTimeout(r, 60));
      }
    } finally {
      this._prefetching = false;
    }
  }

  async getAlbumDetail(albumCid, forceRefresh = false) {
    const cid = String(albumCid);
    if (this.jpCatalog.isJpAlbumCid(cid)) {
      return this.jpCatalog.getAlbumDetail(cid);
    }
    if (!forceRefresh && this.albumDetailCache.has(cid)) {
      return this.albumDetailCache.get(cid);
    }
    try {
      const data = await fetchJsonWithRetry(`${API_BASE}/album/${cid}/detail`);
      const detail = {
        cid: String(data.cid),
        name: (data.name || '').trim(),
        intro: (data.intro || '').trim(),
        coverUrl: data.coverUrl || '',
        coverDeUrl: data.coverDeUrl || data.coverUrl || '',
        songs: (data.songs || []).map((s, idx) => ({
          cid: String(s.cid),
          trackNumber: idx + 1,
          name: (s.name || '').trim(),
          albumCid: cid,
          artists: s.artistes || s.artists || ['塞壬唱片-MSR'],
          isInstrumental: isInstrumental(s.name),
        })),
      };
      this.albumDetailCache.set(cid, detail);
      this._scheduleSaveAlbumDetailsCache();
      return detail;
    } catch (err) {
      if (this.albumDetailCache.has(cid)) {
        return this.albumDetailCache.get(cid);
      }
      if (this.catalog) {
        const album = this.catalog.albums.find((a) => a.cid === cid);
        if (album) {
          return {
            cid: album.cid,
            name: album.name,
            intro: '',
            coverUrl: album.coverUrl,
            coverDeUrl: album.coverUrl,
            songs: album.songCids
              .map((scid, idx) => {
                const s = this.catalog.songsByCid[scid];
                return s ? { ...s, trackNumber: idx + 1 } : null;
              })
              .filter(Boolean),
          };
        }
      }
      throw err;
    }
  }

  async getSongDetail(songCid) {
    const cid = String(songCid);
    if (this.jpCatalog.isJpSongCid(cid)) {
      const jpSong = this.jpCatalog.getSongDetail(cid);
      if (jpSong) return jpSong;
    }
    if (this.songDetailCache.has(cid)) {
      return this.songDetailCache.get(cid);
    }
    const data = await fetchJsonWithRetry(`${API_BASE}/song/${cid}`);
    const detail = {
      cid: String(data.cid),
      name: (data.name || '').trim(),
      albumCid: String(data.albumCid),
      sourceUrl: data.sourceUrl || '',
      lyricUrl: data.lyricUrl || null,
      artists: data.artists || ['塞壬唱片-MSR'],
      isInstrumental: isInstrumental(data.name),
    };
    this.songDetailCache.set(cid, detail);
    return detail;
  }
}

module.exports = MsrApi;
