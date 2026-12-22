import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import TitleBar from './components/TitleBar';
import AlbumWall from './components/AlbumWall';
import AlbumDetail from './components/AlbumDetail';
import PlaylistsView from './components/PlaylistsView';
import PlayerBar from './components/PlayerBar';
import LyricsOverlay from './components/LyricsOverlay';
import {
  InstrumentalModal,
  SettingsModal,
  AddToPlaylistModal,
  ConfirmDeleteModal,
  SilenceTrimmerModal,
} from './components/Modals';
import { formatBytes, getContrastTextColor, hexToRgba, isValidHexColor, parseLrc } from './utils/lrc';
import { createTranslator } from './i18n/translations';
import useDragScroll from './utils/useDragScroll';

const PLAY_MODES = ['sequence', 'loop-all', 'loop-one', 'shuffle'];
const DEFAULT_ACCENT_FALLBACK = '#0099db';
const DEFAULT_COLORS_FALLBACK = {
  ep: '#ff5a9e',
  ost: '#ffffff',
  cc: '#630606',
  mode: '#966ec3',
  special: '#abff57',
};

function computeGain(uiVolume, isMuted) {
  if (isMuted || uiVolume <= 0) return 0;
  const clamped = Math.min(1, Math.max(0, uiVolume));
  return Math.pow(clamped, 1.15) * 0.7;
}

export default function App() {
  const [categories, setCategories] = useState([
    { id: 'all', label: 'ALL' },
    { id: 'ep', label: '幹員EP' },
    { id: 'ost', label: '曲譜' },
    { id: 'cc', label: '危機合約' },
    { id: 'mode', label: '創意模式' },
    { id: 'special', label: 'SP' },
  ]);
  const [defaultColors, setDefaultColors] = useState(DEFAULT_COLORS_FALLBACK);
  const [config, setConfig] = useState({
    language: 'zh-TW',
    downloadDir: '',
    concurrency: 3,
    sortOrder: 'newest',
    coverSize: 175,
    instrumentalPolicy: 'ask',
    hideInstrumental: false,
    randomCategories: ['ep', 'ost', 'cc', 'mode', 'special'],
    autoPlayRandomAlbum: false,
    autoRandomCategories: ['ep', 'ost', 'cc', 'mode', 'special'],
    accentColor: DEFAULT_ACCENT_FALLBACK,
    desktopLyrics: { enabled: false, locked: false, fontSize: 26, style: 'glass' },
    volume: 0.8,
    playMode: 'sequence',
    categoryColors: DEFAULT_COLORS_FALLBACK,
    blacklistedAlbums: [],
    blacklistedSongs: [],
    playlists: [],
  });

  const t = useMemo(() => createTranslator(config.language || 'zh-TW'), [config.language]);

  const [catalog, setCatalog] = useState(null);
  const [downloadedMap, setDownloadedMap] = useState({});
  const [downloadStates, setDownloadStates] = useState({});
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [catalogError, setCatalogError] = useState(null);

  // Navigation history stack (supports Windows mouse side buttons Back / Forward!)
  const [navState, setNavState] = useState({
    entries: [{ view: 'wall', category: 'all', albumCid: null }],
    index: 0,
  });
  const currentNav = navState.entries[navState.index] || {
    view: 'wall',
    category: 'all',
    albumCid: null,
  };
  const activeView = currentNav.view;
  const activeCategory = currentNav.category;
  const selectedAlbumCid = currentNav.albumCid;

  const [albumDetailsCache, setAlbumDetailsCache] = useState({});

  // Modals & UI chrome
  const [isMaximized, setIsMaximized] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showSilenceTrimmer, setShowSilenceTrimmer] = useState(false);
  const [showLyrics, setShowLyrics] = useState(false);
  const [lyricsClosing, setLyricsClosing] = useState(false);
  const showLyricsRef = useRef(false);
  const lyricsCloseTimerRef = useRef(null);
  const [displayedAlbum, setDisplayedAlbum] = useState(null);
  const [albumSheetClosing, setAlbumSheetClosing] = useState(false);
  const albumCloseTimerRef = useRef(null);
  const [instPrompt, setInstPrompt] = useState(null);
  const [addToPlSongCids, setAddToPlSongCids] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [toast, setToast] = useState(null);
  const toastTimerRef = useRef(null);
  const lastNavMouseTsRef = useRef(0);
  const mainViewportRef = useRef(null);
  useDragScroll(mainViewportRef, true);

  // Lossless Audio Player state
  const audioRef = useRef(null);
  const fadeTimerRef = useRef(null);
  const isFadingOutRef = useRef(false);
  const playHistoryRef = useRef([]);
  const playForwardRef = useRef([]);
  const [playQueue, setPlayQueue] = useState([]);
  const [queueIndex, setQueueIndex] = useState(-1);
  const [playTrigger, setPlayTrigger] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [muted, setMuted] = useState(false);
  const [lyricsLines, setLyricsLines] = useState([]);

  const showToast = useCallback((msg) => {
    setToast(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 2800);
  }, []);

  // Background-safe smooth volume fade helper
  const cancelAudioFade = useCallback(() => {
    if (fadeTimerRef.current) {
      clearInterval(fadeTimerRef.current);
      fadeTimerRef.current = null;
    }
    isFadingOutRef.current = false;
  }, []);

  const fadeAudioTo = useCallback(
    (audio, fromVol, toVol, durationMs, onDone) => {
      cancelAudioFade();
      const clampedTo = Math.max(0, Math.min(1, toVol));
      if (!audio || durationMs <= 0 || document.hidden) {
        if (audio) audio.volume = clampedTo;
        onDone?.();
        return;
      }
      const startTime = Date.now();
      const clampedFrom = Math.max(0, Math.min(1, fromVol));
      audio.volume = clampedFrom;

      fadeTimerRef.current = setInterval(() => {
        const tNorm = Math.min(1, (Date.now() - startTime) / durationMs);
        const eased = 1 - Math.pow(1 - tNorm, 2);
        audio.volume = Math.max(0, Math.min(1, clampedFrom + (clampedTo - clampedFrom) * eased));
        if (tNorm >= 1) {
          clearInterval(fadeTimerRef.current);
          fadeTimerRef.current = null;
          audio.volume = clampedTo;
          onDone?.();
        }
      }, 16);
    },
    [cancelAudioFade]
  );

  // Apply dynamic main UI accent color CSS variables
  useEffect(() => {
    const hex = isValidHexColor(config.accentColor) ? config.accentColor : DEFAULT_ACCENT_FALLBACK;
    const root = document.documentElement.style;
    root.setProperty('--accent-cyan', hex);
    root.setProperty('--accent-cyan-dim', hexToRgba(hex, 0.14));
    root.setProperty('--accent-cyan-hover', hexToRgba(hex, 0.22));
    root.setProperty('--accent-cyan-border', hexToRgba(hex, 0.42));
    root.setProperty('--accent-glow', hexToRgba(hex, 0.16));
    root.setProperty('--border-accent', hexToRgba(hex, 0.5));
    root.setProperty('--accent-contrast', getContrastTextColor(hex));
  }, [config.accentColor]);

  useEffect(() => {
    showLyricsRef.current = showLyrics;
  }, [showLyrics]);

  const closeLyricsSmooth = useCallback(() => {
    if (!showLyricsRef.current) return;
    setLyricsClosing(true);
    if (lyricsCloseTimerRef.current) clearTimeout(lyricsCloseTimerRef.current);
    lyricsCloseTimerRef.current = setTimeout(() => {
      setShowLyrics(false);
      setLyricsClosing(false);
    }, 190);
  }, []);

  const toggleLyrics = useCallback(() => {
    if (showLyricsRef.current) {
      closeLyricsSmooth();
    } else {
      if (lyricsCloseTimerRef.current) clearTimeout(lyricsCloseTimerRef.current);
      setLyricsClosing(false);
      setShowLyrics(true);
    }
  }, [closeLyricsSmooth]);

  // Navigation helpers
  const pushNav = useCallback((nextEntry) => {
    setNavState((prev) => {
      const cur = prev.entries[prev.index];
      if (
        cur &&
        cur.view === nextEntry.view &&
        cur.category === nextEntry.category &&
        cur.albumCid === nextEntry.albumCid
      ) {
        return prev;
      }
      const sliced = prev.entries.slice(0, prev.index + 1);
      const nextEntries = [...sliced, nextEntry].slice(-40);
      return { entries: nextEntries, index: nextEntries.length - 1 };
    });
  }, []);

  const goBack = useCallback(() => {
    setNavState((prev) => {
      if (prev.index > 0) {
        return { ...prev, index: prev.index - 1 };
      }
      const cur = prev.entries[prev.index];
      if (cur && cur.albumCid) {
        const nextEntries = [...prev.entries, { view: 'wall', category: cur.category, albumCid: null }];
        return { entries: nextEntries, index: nextEntries.length - 1 };
      }
      return prev;
    });
  }, []);

  const goForward = useCallback(() => {
    setNavState((prev) => {
      if (prev.index < prev.entries.length - 1) {
        return { ...prev, index: prev.index + 1 };
      }
      return prev;
    });
  }, []);

  // Manual or background sync with official API
  const syncFromOfficial = useCallback(
    async (manual = false) => {
      try {
        const res = await window.msr.syncCatalog();
        if (res?.catalog) {
          setCatalog(res.catalog);
          setDownloadedMap(res.downloadedMap || {});
          setCatalogError(null);
          setLoadingCatalog(false);
          window.msr.prefetchAllAlbumDetails(res.catalog.albums.map((a) => a.cid));
          if (manual) {
            showToast(
              res.newAlbumsCount > 0
                ? t('toastSyncedNew', { n: res.newAlbumsCount })
                : t('toastUpToDate')
            );
          } else if (res.newAlbumsCount > 0) {
            showToast(t('toastAutoSynced', { n: res.newAlbumsCount }));
          }
        }
      } catch (err) {
        if (manual) {
          showToast(t('toastSyncFailed', { err: err.message }));
        } else {
          setCatalog((cur) => {
            if (!cur) setCatalogError(err.message || 'Network error');
            return cur;
          });
          setLoadingCatalog(false);
        }
      }
    },
    [showToast, t]
  );

  // Cache-first instant startup + SSD detail hydration + parallel background official sync
  useEffect(() => {
    (async () => {
      try {
        const [cats, defColors, cfg, states, cachedRes, allCachedDetails] = await Promise.all([
          window.msr.getCategories(),
          window.msr.getDefaultCategoryColors(),
          window.msr.getConfig(),
          window.msr.getDownloadStates(),
          window.msr.getCachedCatalog(),
          window.msr.getAllCachedAlbumDetails(),
        ]);
        if (cats) setCategories(cats);
        if (defColors) setDefaultColors(defColors);
        if (cfg) setConfig(cfg);
        if (states) setDownloadStates(states);
        if (allCachedDetails && Object.keys(allCachedDetails).length > 0) {
          setAlbumDetailsCache(allCachedDetails);
        }

        if (cachedRes?.catalog) {
          setCatalog(cachedRes.catalog);
          setDownloadedMap(cachedRes.downloadedMap || {});
          setLoadingCatalog(false);
          window.msr.prefetchAllAlbumDetails(cachedRes.catalog.albums.map((a) => a.cid));
        }
      } catch (err) {
        console.error('Init failed:', err);
      }

      syncFromOfficial(false);
    })();

    const unsubDetailsBatch = window.msr.onAlbumDetailsBatch((batch) => {
      if (batch && Object.keys(batch).length > 0) {
        setAlbumDetailsCache((prev) => ({ ...prev, ...batch }));
      }
    });

    const unsubCatalogUpdated = window.msr.onCatalogUpdated((updatedCatalog) => {
      if (updatedCatalog) setCatalog(updatedCatalog);
    });

    const unsubConfigUpdated = window.msr.onConfigUpdated((updatedCfg) => {
      if (updatedCfg) setConfig(updatedCfg);
    });

    const unsubProgress = window.msr.onDownloadProgress((payload) => {
      setDownloadStates((prev) => {
        const next = { ...prev };
        if (payload.status === 'cancelled' || payload.status === 'done') {
          delete next[payload.songCid];
        } else {
          next[payload.songCid] = payload;
        }
        return next;
      });
    });

    const unsubLib = window.msr.onLibraryUpdated((newMap) => {
      setDownloadedMap(newMap || {});
    });

    const unsubMax = window.msr.onWindowMaximized((flag) => {
      setIsMaximized(flag);
    });

    const unsubNav = window.msr.onNavigate((dir) => {
      const now = Date.now();
      if (now - lastNavMouseTsRef.current < 80) return;
      lastNavMouseTsRef.current = now;
      if (dir === 'back') goBack();
      else if (dir === 'forward') goForward();
    });

    return () => {
      unsubDetailsBatch?.();
      unsubCatalogUpdated?.();
      unsubConfigUpdated?.();
      unsubProgress?.();
      unsubLib?.();
      unsubMax?.();
      unsubNav?.();
    };
  }, [goBack, goForward]);

  // Capture mouse side buttons in DOM (XButton1=3, XButton2=4)
  useEffect(() => {
    const onMouseUp = (e) => {
      if (e.button === 3 || e.button === 4) {
        e.preventDefault();
        const now = Date.now();
        if (now - lastNavMouseTsRef.current < 80) return;
        lastNavMouseTsRef.current = now;
        if (e.button === 3) goBack();
        else goForward();
      }
    };
    window.addEventListener('mouseup', onMouseUp);
    return () => window.removeEventListener('mouseup', onMouseUp);
  }, [goBack, goForward]);

  // Lookup maps
  const albumsByCid = useMemo(() => {
    const map = {};
    for (const a of catalog?.albums || []) map[a.cid] = a;
    return map;
  }, [catalog]);

  const songsByCid = catalog?.songsByCid || {};
  const categoryColors = config.categoryColors || defaultColors;

  const blacklistedAlbumSet = useMemo(
    () => new Set((config.blacklistedAlbums || []).map(String)),
    [config.blacklistedAlbums]
  );
  const blacklistedSongSet = useMemo(
    () => new Set((config.blacklistedSongs || []).map(String)),
    [config.blacklistedSongs]
  );

  const categoryCounts = useMemo(() => {
    const counts = { all: 0, ep: 0, ost: 0, cc: 0, mode: 0, special: 0 };
    for (const a of catalog?.albums || []) {
      if (blacklistedAlbumSet.has(a.cid)) continue;
      counts.all++;
      if (counts[a.category] !== undefined) counts[a.category]++;
    }
    return counts;
  }, [catalog, blacklistedAlbumSet]);

  const activeDownloadCount = useMemo(() => {
    return Object.values(downloadStates).filter(
      (s) => s.status === 'queued' || s.status === 'downloading' || s.status === 'converting'
    ).length;
  }, [downloadStates]);

  const localInstStats = useMemo(() => {
    let count = 0;
    let bytes = 0;
    for (const [cid, rec] of Object.entries(downloadedMap || {})) {
      if (songsByCid[cid]?.isInstrumental) {
        count++;
        bytes += rec?.size || 0;
      }
    }
    return { count, bytes };
  }, [downloadedMap, songsByCid]);

  // Filtered & sorted albums for the adaptive wall
  const visibleAlbums = useMemo(() => {
    const all = (catalog?.albums || []).filter((a) => !blacklistedAlbumSet.has(a.cid));
    const filtered =
      activeCategory === 'all' ? all : all.filter((a) => a.category === activeCategory);

    const list = [...filtered];
    const sortOrder = config.sortOrder || 'newest';

    if (sortOrder === 'oldest') {
      list.sort((a, b) => b.index - a.index);
    } else if (sortOrder === 'name') {
      list.sort((a, b) =>
        (a.displayName || a.name).localeCompare(b.displayName || b.name, 'zh-Hant')
      );
    } else if (sortOrder === 'downloaded') {
      const countDl = (alb) =>
        (alb.songCids || []).reduce((acc, scid) => acc + (downloadedMap[scid] ? 1 : 0), 0);
      list.sort((a, b) => {
        const da = countDl(a);
        const db = countDl(b);
        if ((db > 0) !== (da > 0)) return db > 0 ? 1 : -1;
        if (db !== da) return db - da;
        return a.index - b.index;
      });
    } else {
      list.sort((a, b) => a.index - b.index);
    }
    return list;
  }, [catalog, blacklistedAlbumSet, activeCategory, config.sortOrder, downloadedMap]);

  const handlePrefetchAlbum = useCallback(
    async (albumCid) => {
      if (!albumCid || albumDetailsCache[albumCid]) return;
      try {
        const detail = await window.msr.getAlbumDetail(albumCid);
        if (detail) {
          setAlbumDetailsCache((prev) => (prev[albumCid] ? prev : { ...prev, [albumCid]: detail }));
        }
      } catch {
        // ignore
      }
    },
    [albumDetailsCache]
  );

  const handleAddAlbumToPlaylist = useCallback(
    async (album) => {
      if (!album) return;
      const detail =
        albumDetailsCache[album.cid] || (await window.msr.getCachedAlbumDetail(album.cid));
      const cids = detail?.songs
        ? detail.songs
            .filter((s) => !blacklistedSongSet.has(s.cid) && !(config.hideInstrumental && s.isInstrumental))
            .map((s) => s.cid)
        : (album.songCids || []).filter(
            (scid) =>
              !blacklistedSongSet.has(scid) &&
              !(config.hideInstrumental && songsByCid[scid]?.isInstrumental)
          );
      if (cids.length === 0) {
        showToast(t('toastNoTracksToAdd'));
        return;
      }
      setAddToPlSongCids(cids);
    },
    [albumDetailsCache, blacklistedSongSet, config.hideInstrumental, songsByCid, showToast, t]
  );

  const openAlbum = useCallback(
    async (album) => {
      if (!album) return;
      closeLyricsSmooth();
      pushNav({
        view: activeView === 'playlists' ? 'wall' : activeView,
        category: activeCategory,
        albumCid: album.cid,
      });

      if (albumDetailsCache[album.cid]) return;

      const diskCached = await window.msr.getCachedAlbumDetail(album.cid);
      if (diskCached) {
        setAlbumDetailsCache((prev) => ({ ...prev, [album.cid]: diskCached }));
        return;
      }

      try {
        const detail = await window.msr.getAlbumDetail(album.cid);
        if (detail) {
          setAlbumDetailsCache((prev) => ({ ...prev, [album.cid]: detail }));
        }
      } catch {
        // fallback already visible
      }
    },
    [activeView, activeCategory, albumDetailsCache, pushNav, closeLyricsSmooth]
  );

  const closeAlbumSheet = useCallback(() => {
    pushNav({ view: 'wall', category: activeCategory, albumCid: null });
  }, [activeCategory, pushNav]);

  const handleRandomAlbum = useCallback(() => {
    const all = catalog?.albums || [];
    if (all.length === 0) return;
    const allowed = new Set(
      Array.isArray(config.randomCategories) && config.randomCategories.length > 0
        ? config.randomCategories
        : ['ep', 'ost', 'cc', 'mode', 'special']
    );
    let pool = all.filter((a) => !blacklistedAlbumSet.has(a.cid) && allowed.has(a.category));
    if (pool.length === 0) {
      showToast(t('toastSelectRandomCat'));
      return;
    }
    if (pool.length > 1 && selectedAlbumCid) {
      pool = pool.filter((a) => a.cid !== selectedAlbumCid);
    }
    const picked = pool[Math.floor(Math.random() * pool.length)];
    if (picked) openAlbum(picked);
  }, [catalog, blacklistedAlbumSet, config.randomCategories, selectedAlbumCid, openAlbum, showToast, t]);

  // Config updates
  const updateConfig = useCallback(
    async (patch) => {
      setConfig((prev) => ({
        ...prev,
        ...patch,
        categoryColors: patch.categoryColors
          ? { ...(prev.categoryColors || defaultColors), ...patch.categoryColors }
          : prev.categoryColors,
        desktopLyrics: patch.desktopLyrics
          ? { ...(prev.desktopLyrics || {}), ...patch.desktopLyrics }
          : prev.desktopLyrics,
      }));
      const updated = await window.msr.updateConfig(patch);
      if (updated) setConfig(updated);
    },
    [defaultColors]
  );

  // Download dispatcher with Instrumental confirmation check
  const requestBatchDownload = useCallback(
    (tasks, title) => {
      const pending = tasks.filter((item) => !downloadedMap[item.songCid]);
      if (pending.length === 0) {
        showToast(t('toastAllDownloaded'));
        return;
      }

      const instCount = pending.filter((item) => {
        const s = songsByCid[item.songCid];
        return s ? s.isInstrumental : Boolean(item.isInstrumental);
      }).length;

      const policy = config.instrumentalPolicy || 'ask';

      if (instCount > 0 && policy === 'ask') {
        setInstPrompt({ title, tasks: pending, instCount });
        return;
      }

      const finalTasks =
        instCount > 0 && policy === 'skip'
          ? pending.filter((item) => !(songsByCid[item.songCid]?.isInstrumental || item.isInstrumental))
          : pending;

      if (finalTasks.length === 0) {
        showToast(t('toastSkippedInst'));
        return;
      }

      window.msr.enqueueDownloads(finalTasks);
      showToast(t('toastStartedDl', { n: finalTasks.length }));
    },
    [downloadedMap, songsByCid, config.instrumentalPolicy, showToast, t]
  );

  const handleConfirmInstrumental = useCallback(
    async ({ includeInstrumental, dontAskAgain }) => {
      if (!instPrompt) return;
      const { tasks } = instPrompt;
      setInstPrompt(null);

      if (dontAskAgain) {
        await updateConfig({ instrumentalPolicy: includeInstrumental ? 'include' : 'skip' });
      }

      const finalTasks = includeInstrumental
        ? tasks
        : tasks.filter((item) => !(songsByCid[item.songCid]?.isInstrumental || item.isInstrumental));

      if (finalTasks.length === 0) {
        showToast(t('toastSkippedInst'));
        return;
      }

      window.msr.enqueueDownloads(finalTasks);
      showToast(t('toastStartedDl', { n: finalTasks.length }));
    },
    [instPrompt, songsByCid, updateConfig, showToast, t]
  );

  const handleDownloadAlbum = useCallback(
    async (album, loadedSongs = null) => {
      let songs = loadedSongs;
      if (!songs || songs.length === 0) {
        try {
          const detail =
            albumDetailsCache[album.cid] ||
            (await window.msr.getCachedAlbumDetail(album.cid)) ||
            (await window.msr.getAlbumDetail(album.cid));
          if (detail && !albumDetailsCache[album.cid]) {
            setAlbumDetailsCache((prev) => ({ ...prev, [album.cid]: detail }));
          }
          songs = detail?.songs || [];
        } catch {
          songs = (album.songCids || []).map((cid, idx) => ({
            ...(songsByCid[cid] || { cid, name: cid }),
            trackNumber: idx + 1,
          }));
        }
      }
      const tasks = songs
        .filter((s) => !blacklistedSongSet.has(s.cid))
        .map((s, idx) => ({
          songCid: s.cid,
          albumCid: album.cid,
          songName: s.name,
          albumName: album.name,
          trackNumber: s.trackNumber || idx + 1,
          isInstrumental: s.isInstrumental,
        }));
      requestBatchDownload(tasks, t('dlAlbumModalTitle', { name: album.displayName || album.name }));
    },
    [albumDetailsCache, blacklistedSongSet, songsByCid, requestBatchDownload, t]
  );

  const handleDownloadAll = useCallback(() => {
    if (!catalog?.albums) return;
    const tasks = [];
    for (const album of catalog.albums) {
      if (blacklistedAlbumSet.has(album.cid)) continue;
      for (const scid of album.songCids || []) {
        if (blacklistedSongSet.has(scid)) continue;
        const s = songsByCid[scid];
        if (!s) continue;
        if (config.hideInstrumental && s.isInstrumental) continue;
        tasks.push({
          songCid: s.cid,
          albumCid: album.cid,
          songName: s.name,
          albumName: album.name,
          isInstrumental: s.isInstrumental,
        });
      }
    }
    requestBatchDownload(tasks, t('dlAllModalTitle'));
  }, [catalog, blacklistedAlbumSet, blacklistedSongSet, songsByCid, config.hideInstrumental, requestBatchDownload, t]);

  // Playback engine
  const currentTrack = queueIndex >= 0 && queueIndex < playQueue.length ? playQueue[queueIndex] : null;
  const currentAlbum = currentTrack ? albumsByCid[currentTrack.albumCid] : null;
  const currentLocal = currentTrack ? downloadedMap[currentTrack.cid] : null;

  // Sync active lyric line to standalone floating Desktop Lyrics window
  const activeLyricIdx = useMemo(() => {
    if (!lyricsLines.length) return -1;
    let idx = -1;
    for (let i = 0; i < lyricsLines.length; i++) {
      if (currentTime + 0.15 >= lyricsLines[i].time) idx = i;
      else break;
    }
    return idx;
  }, [lyricsLines, currentTime]);

  const lyricTexts = useMemo(() => lyricsLines.map((l) => l.text || ''), [lyricsLines]);

  useEffect(() => {
    if (!config.desktopLyrics?.enabled) return;
    window.msr.updateDesktopLyrics({
      trackCid: currentTrack?.cid || null,
      lines: lyricTexts,
      activeIndex: activeLyricIdx,
      trackName: currentTrack ? currentTrack.name : '',
      albumName: currentAlbum ? currentAlbum.displayName || currentAlbum.name || '' : '',
      isPlaying,
      lockLabel: t('lockShort'),
    });
  }, [
    config.desktopLyrics?.enabled,
    currentTrack?.cid,
    currentTrack?.name,
    currentAlbum?.displayName,
    currentAlbum?.name,
    lyricTexts,
    activeLyricIdx,
    isPlaying,
    t,
  ]);

  useEffect(() => {
    if (!config.desktopLyrics?.enabled) return;
    window.msr.updateDesktopLyricsTime({
      currentTime,
      duration,
    });
  }, [config.desktopLyrics?.enabled, currentTime, duration]);

  const pushPlayHistory = useCallback((queue, index) => {
    if (!Array.isArray(queue) || queue.length === 0 || index < 0 || index >= queue.length) return;
    const trackCid = queue[index]?.cid;
    if (!trackCid) return;
    const hist = playHistoryRef.current;
    const top = hist[hist.length - 1];
    if (top && top.queue[top.index]?.cid === trackCid) return;
    hist.push({ queue: [...queue], index });
    if (hist.length > 50) hist.shift();
  }, []);

  const pushPlayForward = useCallback((queue, index) => {
    if (!Array.isArray(queue) || queue.length === 0 || index < 0 || index >= queue.length) return;
    const trackCid = queue[index]?.cid;
    if (!trackCid) return;
    const fwd = playForwardRef.current;
    const top = fwd[fwd.length - 1];
    if (top && top.queue[top.index]?.cid === trackCid) return;
    fwd.push({ queue: [...queue], index });
    if (fwd.length > 50) fwd.shift();
  }, []);

  const startPlayback = useCallback(
    async (tracksList, startIdx = 0) => {
      const playable = tracksList.filter((item) => Boolean(downloadedMap[item.cid]));
      if (playable.length === 0) {
        showToast(t('toastNoPlayable'));
        return;
      }
      const target = tracksList[startIdx];
      const mappedIdx = target ? playable.findIndex((item) => item.cid === target.cid) : 0;
      const finalIdx = mappedIdx >= 0 ? mappedIdx : 0;
      const nextCid = playable[finalIdx]?.cid;
      if (
        playQueue.length > 0 &&
        queueIndex >= 0 &&
        playQueue[queueIndex]?.cid &&
        playQueue[queueIndex].cid !== nextCid
      ) {
        pushPlayHistory(playQueue, queueIndex);
      }
      playForwardRef.current = [];
      setPlayQueue(playable);
      setQueueIndex(finalIdx);
      setPlayTrigger((n) => n + 1);
    },
    [downloadedMap, playQueue, queueIndex, pushPlayHistory, showToast, t]
  );

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    if (!currentTrack || !currentLocal?.filePath) {
      audio.pause();
      audio.removeAttribute('src');
      setIsPlaying(false);
      setCurrentTime(0);
      setDuration(0);
      setLyricsLines([]);
      return;
    }

    let cancelled = false;
    (async () => {
      const mediaUrl = await window.msr.getMediaUrl(currentLocal.filePath);
      if (cancelled || !mediaUrl) return;
      cancelAudioFade();
      audio.pause();
      audio.src = mediaUrl;
      audio.load();
      const targetGain = computeGain(config.volume ?? 0.8, muted);
      audio.volume = document.hidden ? targetGain : 0;
      try {
        await audio.play();
        if (!cancelled) {
          setIsPlaying(true);
          if (!document.hidden) {
            fadeAudioTo(audio, 0, targetGain, 120);
          } else {
            audio.volume = targetGain;
          }
        }
      } catch (err) {
        if (!cancelled) {
          console.error('Audio play error:', err);
          showToast(err.message || 'Playback error');
        }
      }

      if (currentLocal.lrcPath) {
        const rawLrc = await window.msr.readLyrics(currentLocal.lrcPath);
        if (!cancelled) setLyricsLines(parseLrc(rawLrc));
      } else {
        if (!cancelled) setLyricsLines([]);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [currentTrack?.cid, currentLocal?.filePath, playTrigger]);

  useEffect(() => {
    if (audioRef.current) {
      cancelAudioFade();
      audioRef.current.volume = computeGain(config.volume ?? 0.8, muted);
    }
  }, [config.volume, muted, cancelAudioFade]);

  const handleTogglePlay = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || !currentTrack) return;
    const targetGain = computeGain(config.volume ?? 0.8, muted);

    if (audio.paused || isFadingOutRef.current) {
      const startVol = audio.paused ? 0 : audio.volume;
      cancelAudioFade();
      audio.volume = startVol;
      setIsPlaying(true);
      audio
        .play()
        .then(() => {
          fadeAudioTo(audio, startVol, targetGain, 180);
        })
        .catch(() => {
          setIsPlaying(false);
        });
    } else {
      isFadingOutRef.current = true;
      setIsPlaying(false);
      fadeAudioTo(audio, audio.volume, 0, 180, () => {
        isFadingOutRef.current = false;
        audio.pause();
      });
    }
  }, [currentTrack, config.volume, muted, cancelAudioFade, fadeAudioTo]);

  const playRandomNextAlbum = useCallback(async () => {
    const all = catalog?.albums || [];
    if (all.length === 0) return false;
    const allowed = new Set(
      Array.isArray(config.autoRandomCategories) && config.autoRandomCategories.length > 0
        ? config.autoRandomCategories
        : ['ep', 'ost', 'cc', 'mode', 'special']
    );

    const getPlayableSongs = (alb) => {
      const detail = albumDetailsCache[alb.cid];
      let songs =
        detail?.songs ||
        (alb.songCids || []).map((cid) => songsByCid[cid]).filter(Boolean);
      songs = songs.filter((s) => !blacklistedSongSet.has(s.cid));
      if (config.hideInstrumental) {
        songs = songs.filter((s) => !s.isInstrumental);
      }
      return songs.filter((s) => Boolean(downloadedMap[s.cid]));
    };

    let candidates = all.filter(
      (a) => !blacklistedAlbumSet.has(a.cid) && allowed.has(a.category) && getPlayableSongs(a).length > 0
    );
    if (candidates.length === 0) return false;
    if (candidates.length > 1 && currentAlbum?.cid) {
      candidates = candidates.filter((a) => a.cid !== currentAlbum.cid);
    }

    const picked = candidates[Math.floor(Math.random() * candidates.length)];
    if (!picked) return false;

    const cachedDetail =
      albumDetailsCache[picked.cid] || (await window.msr.getCachedAlbumDetail(picked.cid));
    let songs =
      cachedDetail?.songs ||
      (picked.songCids || []).map((cid) => songsByCid[cid]).filter(Boolean);
    songs = songs.filter((s) => !blacklistedSongSet.has(s.cid));
    if (config.hideInstrumental) {
      songs = songs.filter((s) => !s.isInstrumental);
    }
    const playable = songs.filter((s) => Boolean(downloadedMap[s.cid]));
    if (playable.length === 0) return false;

    pushPlayHistory(playQueue, queueIndex);
    playForwardRef.current = [];
    setPlayQueue(playable);
    setQueueIndex(0);
    setPlayTrigger((n) => n + 1);
    showToast(t('toastAutoRandom', { name: picked.displayName || picked.name }));
    return true;
  }, [
    catalog,
    config.autoRandomCategories,
    config.hideInstrumental,
    albumDetailsCache,
    blacklistedAlbumSet,
    blacklistedSongSet,
    songsByCid,
    downloadedMap,
    currentAlbum?.cid,
    playQueue,
    queueIndex,
    pushPlayHistory,
    showToast,
    t,
  ]);

  const handleNext = useCallback(
    async (autoEnded = false) => {
      if (playQueue.length === 0) return;
      const mode = config.playMode || 'sequence';
      if (mode === 'loop-one' && autoEnded) {
        if (audioRef.current) {
          audioRef.current.currentTime = 0;
          setCurrentTime(0);
          audioRef.current.play().catch(() => {});
        }
        return;
      }

      // If the user previously navigated back via Prev, step forward through history first
      while (playForwardRef.current.length > 0) {
        const nextEntry = playForwardRef.current.pop();
        const targetTrack = nextEntry?.queue?.[nextEntry.index];
        if (targetTrack && downloadedMap[targetTrack.cid]) {
          pushPlayHistory(playQueue, queueIndex);
          setPlayQueue(nextEntry.queue);
          setQueueIndex(nextEntry.index);
          setPlayTrigger((n) => n + 1);
          return;
        }
      }

      if (mode === 'shuffle' && playQueue.length > 1) {
        let nextIdx = queueIndex;
        while (nextIdx === queueIndex) {
          nextIdx = Math.floor(Math.random() * playQueue.length);
        }
        pushPlayHistory(playQueue, queueIndex);
        setQueueIndex(nextIdx);
        return;
      }

      if (queueIndex + 1 < playQueue.length) {
        pushPlayHistory(playQueue, queueIndex);
        setQueueIndex(queueIndex + 1);
      } else if (config.autoPlayRandomAlbum) {
        // Trigger next random album both on album end AND on manual Next click (including singles & last track)
        const switched = await playRandomNextAlbum();
        if (!switched) {
          if (mode === 'loop-all' || !autoEnded) {
            setQueueIndex(0);
            setPlayTrigger((n) => n + 1);
          } else {
            setIsPlaying(false);
          }
        }
      } else if (mode === 'loop-all' || !autoEnded) {
        if (playQueue.length > 1) {
          pushPlayHistory(playQueue, queueIndex);
        }
        setQueueIndex(0);
        setPlayTrigger((n) => n + 1);
      } else {
        setIsPlaying(false);
      }
    },
    [
      playQueue,
      queueIndex,
      config.playMode,
      config.autoPlayRandomAlbum,
      downloadedMap,
      pushPlayHistory,
      playRandomNextAlbum,
    ]
  );

  const handlePrev = useCallback(() => {
    if (playQueue.length === 0) return;
    if (audioRef.current && audioRef.current.currentTime > 3) {
      audioRef.current.currentTime = 0;
      setCurrentTime(0);
      return;
    }

    // Pop from cross-album playback history first so Prev can return to the previous album/track
    const curCid = playQueue[queueIndex]?.cid;
    while (playHistoryRef.current.length > 0) {
      const prevEntry = playHistoryRef.current.pop();
      const targetTrack = prevEntry?.queue?.[prevEntry.index];
      if (targetTrack && downloadedMap[targetTrack.cid] && targetTrack.cid !== curCid) {
        pushPlayForward(playQueue, queueIndex);
        setPlayQueue(prevEntry.queue);
        setQueueIndex(prevEntry.index);
        setPlayTrigger((n) => n + 1);
        return;
      }
    }

    if (queueIndex > 0) {
      pushPlayForward(playQueue, queueIndex);
      setQueueIndex(queueIndex - 1);
    } else if (playQueue.length > 1) {
      pushPlayForward(playQueue, queueIndex);
      setQueueIndex(playQueue.length - 1);
    } else {
      if (audioRef.current) {
        audioRef.current.currentTime = 0;
        setCurrentTime(0);
      }
      setPlayTrigger((n) => n + 1);
    }
  }, [playQueue, queueIndex, downloadedMap, pushPlayForward]);

  const handleSeek = useCallback((sec) => {
    if (audioRef.current) {
      audioRef.current.currentTime = sec;
      setCurrentTime(sec);
    }
  }, []);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e) => {
      const tag = e.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.code === 'Space') {
        e.preventDefault();
        handleTogglePlay();
      } else if (e.code === 'ArrowRight' && audioRef.current && currentTrack) {
        e.preventDefault();
        handleSeek(Math.min(duration, (audioRef.current.currentTime || 0) + 5));
      } else if (e.code === 'ArrowLeft' && audioRef.current && currentTrack) {
        e.preventDefault();
        handleSeek(Math.max(0, (audioRef.current.currentTime || 0) - 5));
      } else if (e.code === 'Escape') {
        if (confirmDelete) setConfirmDelete(null);
        else if (showLyrics) closeLyricsSmooth();
        else if (showSettings) setShowSettings(false);
        else if (instPrompt) setInstPrompt(null);
        else if (addToPlSongCids) setAddToPlSongCids(null);
        else if (selectedAlbumCid) closeAlbumSheet();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    handleTogglePlay,
    handleSeek,
    currentTrack,
    duration,
    confirmDelete,
    showLyrics,
    closeLyricsSmooth,
    showSettings,
    instPrompt,
    addToPlSongCids,
    selectedAlbumCid,
    closeAlbumSheet,
  ]);

  const handlePlayAlbum = useCallback(
    async (album) => {
      const detail =
        albumDetailsCache[album.cid] || (await window.msr.getCachedAlbumDetail(album.cid));
      let songs =
        detail?.songs ||
        (album.songCids || []).map((cid) => songsByCid[cid]).filter(Boolean);
      songs = songs.filter((s) => !blacklistedSongSet.has(s.cid));
      if (config.hideInstrumental) {
        songs = songs.filter((s) => !s.isInstrumental);
      }
      startPlayback(songs, 0);
    },
    [albumDetailsCache, blacklistedSongSet, songsByCid, config.hideInstrumental, startPlayback]
  );

  const handleBlacklistAlbum = useCallback(
    async (album) => {
      if (!album) return;
      const cur = config.blacklistedAlbums || [];
      if (cur.includes(album.cid)) return;
      await updateConfig({ blacklistedAlbums: [...cur, album.cid] });
      if (selectedAlbumCid === album.cid) closeAlbumSheet();
      showToast(t('toastBlacklistedAlbum', { name: album.displayName || album.name }));
    },
    [config.blacklistedAlbums, updateConfig, selectedAlbumCid, closeAlbumSheet, showToast, t]
  );

  const handleBlacklistSong = useCallback(
    async (song) => {
      if (!song) return;
      const cur = config.blacklistedSongs || [];
      if (cur.includes(song.cid)) return;
      await updateConfig({ blacklistedSongs: [...cur, song.cid] });
      showToast(t('toastBlacklistedSong', { name: song.name }));
    },
    [config.blacklistedSongs, updateConfig, showToast, t]
  );

  const handleUnblacklistAlbum = useCallback(
    async (albumCid) => {
      const next = (config.blacklistedAlbums || []).filter((id) => id !== albumCid);
      await updateConfig({ blacklistedAlbums: next });
      showToast(t('toastBlacklistRestored'));
    },
    [config.blacklistedAlbums, updateConfig, showToast, t]
  );

  const handleUnblacklistSong = useCallback(
    async (songCid) => {
      const next = (config.blacklistedSongs || []).filter((id) => id !== songCid);
      await updateConfig({ blacklistedSongs: next });
      showToast(t('toastBlacklistRestored'));
    },
    [config.blacklistedSongs, updateConfig, showToast, t]
  );

  const handleClearBlacklist = useCallback(async () => {
    await updateConfig({ blacklistedAlbums: [], blacklistedSongs: [] });
    showToast(t('toastBlacklistCleared'));
  }, [updateConfig, showToast, t]);

  const handleReclassify = useCallback(
    async (albumCid, categoryId) => {
      const { config: newCfg, catalog: newCat } = await window.msr.setCategoryOverride(
        albumCid,
        categoryId
      );
      setConfig(newCfg);
      setCatalog(newCat);
      showToast(t('toastCategoryUpdated'));
    },
    [showToast, t]
  );

  const handleDeleteLocalSong = useCallback(
    (songCid, songName) => {
      setConfirmDelete({
        title: t('delSongTitle'),
        message: t('delSongMsg', { name: songName }),
        detail: t('delSongDetail'),
        confirmLabel: t('delSongConfirm'),
        onConfirm: async () => {
          if (currentTrack?.cid === songCid) {
            cancelAudioFade();
            audioRef.current?.pause();
            setQueueIndex(-1);
            setPlayQueue([]);
          }
          const res = await window.msr.deleteLocalSong(songCid);
          if (res?.ok) {
            setDownloadedMap(res.downloadedMap || {});
            showToast(t('toastSongDeleted', { name: songName }));
          }
        },
      });
    },
    [currentTrack?.cid, cancelAudioFade, showToast, t]
  );

  const handleRequestDeletePlaylist = useCallback(
    (playlist) => {
      if (!playlist) return;
      setConfirmDelete({
        title: t('delPlTitle'),
        message: t('delPlMsg', { name: playlist.name }),
        detail: t('delPlDetail'),
        confirmLabel: t('delPlConfirm'),
        onConfirm: async () => {
          const playlists = await window.msr.deletePlaylist(playlist.id);
          setConfig((prev) => ({ ...prev, playlists }));
          showToast(t('toastPlDeleted', { name: playlist.name }));
        },
      });
    },
    [showToast, t]
  );

  const handleRequestRemoveFromPlaylist = useCallback(
    (playlist, song) => {
      if (!playlist || !song) return;
      setConfirmDelete({
        title: t('delFromPlTitle'),
        message: t('delFromPlMsg', { song: song.name, pl: playlist.name }),
        detail: t('delFromPlDetail'),
        confirmLabel: t('delFromPlConfirm'),
        onConfirm: async () => {
          const playlists = await window.msr.removeSongsFromPlaylist(playlist.id, [song.cid]);
          setConfig((prev) => ({ ...prev, playlists }));
          showToast(t('toastPlRemoved', { name: song.name }));
        },
      });
    },
    [showToast, t]
  );

  const handleRequestDeleteAllInstrumentals = useCallback(() => {
    if (localInstStats.count === 0) return;
    setConfirmDelete({
      title: t('delAllInstTitle'),
      message: t('delAllInstMsg', { n: localInstStats.count }),
      detail: t('delAllInstDetail', { size: formatBytes(localInstStats.bytes) }),
      confirmLabel: t('delAllInstConfirm', { n: localInstStats.count }),
      onConfirm: async () => {
        if (currentTrack?.isInstrumental) {
          cancelAudioFade();
          audioRef.current?.pause();
          setQueueIndex(-1);
          setPlayQueue([]);
        }
        const res = await window.msr.deleteAllInstrumentals();
        if (res) {
          setDownloadedMap(res.downloadedMap || {});
          showToast(
            t('toastAllInstDeleted', {
              n: res.deletedCount,
              size: formatBytes(res.freedBytes),
            })
          );
        }
      },
    });
  }, [localInstStats, currentTrack?.isInstrumental, cancelAudioFade, showToast, t]);

  const selectedAlbum = selectedAlbumCid ? albumsByCid[selectedAlbumCid] : null;

  useEffect(() => {
    if (selectedAlbum) {
      if (albumCloseTimerRef.current) clearTimeout(albumCloseTimerRef.current);
      setAlbumSheetClosing(false);
      setDisplayedAlbum(selectedAlbum);
    } else if (displayedAlbum) {
      setAlbumSheetClosing(true);
      if (albumCloseTimerRef.current) clearTimeout(albumCloseTimerRef.current);
      albumCloseTimerRef.current = setTimeout(() => {
        setDisplayedAlbum(null);
        setAlbumSheetClosing(false);
      }, 175);
    }
  }, [selectedAlbum]);

  return (
    <div className="app-shell">
      <audio
        ref={audioRef}
        preload="auto"
        onTimeUpdate={() => setCurrentTime(audioRef.current?.currentTime || 0)}
        onLoadedMetadata={() => setDuration(audioRef.current?.duration || 0)}
        onPlay={() => {
          if (!isFadingOutRef.current) setIsPlaying(true);
        }}
        onPause={() => setIsPlaying(false)}
        onEnded={() => handleNext(true)}
        onError={() => {
          const code = audioRef.current?.error?.code;
          if (currentTrack && code) {
            showToast(`Playback error (code ${code})`);
          }
        }}
      />

      <TitleBar
        t={t}
        categories={categories}
        categoryCounts={categoryCounts}
        categoryColors={categoryColors}
        activeView={activeView}
        activeCategory={activeCategory}
        onRandomAlbum={handleRandomAlbum}
        onSelectCategory={(catId) => {
          closeLyricsSmooth();
          pushNav({ view: 'wall', category: catId, albumCid: null });
        }}
        onSelectPlaylists={() => {
          closeLyricsSmooth();
          pushNav({ view: 'playlists', category: activeCategory, albumCid: null });
        }}
        coverSize={config.coverSize || 175}
        onChangeCoverSize={(sz) => updateConfig({ coverSize: sz })}
        activeDownloadCount={activeDownloadCount}
        onDownloadAll={handleDownloadAll}
        onCancelAllDownloads={() => {
          window.msr.cancelAllDownloads();
          showToast(t('toastStoppedDl'));
        }}
        onOpenSettings={() => setShowSettings(true)}
        isMaximized={isMaximized}
        playlistsCount={(config.playlists || []).length}
      />

      <main ref={mainViewportRef} className="main-viewport">
        {loadingCatalog && !catalog ? (
          <div className="center-state">
            <div className="spinner" />
            <p>{t('loadingInit')}</p>
          </div>
        ) : catalogError && !catalog ? (
          <div className="center-state">
            <p style={{ color: '#fca5a5' }}>{catalogError}</p>
            <button type="button" className="btn accent" onClick={() => syncFromOfficial(true)}>
              {t('retryConnect')}
            </button>
          </div>
        ) : activeView === 'playlists' ? (
          <PlaylistsView
            t={t}
            playlists={config.playlists || []}
            songsByCid={songsByCid}
            albumsByCid={albumsByCid}
            blacklistedAlbumSet={blacklistedAlbumSet}
            blacklistedSongSet={blacklistedSongSet}
            downloadedMap={downloadedMap}
            downloadStates={downloadStates}
            currentSongCid={currentTrack?.cid}
            isPlaying={isPlaying}
            onCreatePlaylist={async (name, cids) => {
              const { playlist, playlists } = await window.msr.createPlaylist(name, cids);
              setConfig((prev) => ({ ...prev, playlists }));
              showToast(t('toastPlCreated', { name: playlist.name }));
              return playlist;
            }}
            onRenamePlaylist={async (id, name) => {
              const playlists = await window.msr.renamePlaylist(id, name);
              setConfig((prev) => ({ ...prev, playlists }));
            }}
            onDeletePlaylist={handleRequestDeletePlaylist}
            onRemoveSongFromPlaylist={handleRequestRemoveFromPlaylist}
            onBlacklistSong={handleBlacklistSong}
            onPlayPlaylist={(tracks, idx) => startPlayback(tracks, idx)}
            onTogglePlay={handleTogglePlay}
            onDownloadSongs={(tasks) => {
              window.msr.enqueueDownloads(tasks);
              showToast(t('toastStartedDl', { n: tasks.length }));
            }}
            onCancelSongDownload={(cid) => window.msr.cancelSongDownload(cid)}
            onOpenAlbumByCid={(cid) => {
              const alb = albumsByCid[cid];
              if (alb) openAlbum(alb);
            }}
          />
        ) : (
          <AlbumWall
            t={t}
            albums={visibleAlbums}
            songsByCid={songsByCid}
            showCategoryTag={activeCategory === 'all'}
            categoryColors={categoryColors}
            hideInstrumental={Boolean(config.hideInstrumental)}
            blacklistedSongSet={blacklistedSongSet}
            coverSize={config.coverSize || 175}
            downloadedMap={downloadedMap}
            downloadStates={downloadStates}
            onOpenAlbum={openAlbum}
            onPrefetchAlbum={handlePrefetchAlbum}
            onPlayAlbum={handlePlayAlbum}
            onDownloadAlbum={(alb) => handleDownloadAlbum(alb)}
            onAddAlbumToPlaylist={handleAddAlbumToPlaylist}
            onReclassifyAlbum={handleReclassify}
            onBlacklistAlbum={handleBlacklistAlbum}
            onOpenFolder={(sub) => window.msr.openDownloadDir(sub)}
          />
        )}
      </main>

      {displayedAlbum && (
        <AlbumDetail
          key={displayedAlbum.cid}
          t={t}
          album={displayedAlbum}
          albumDetail={albumDetailsCache[displayedAlbum.cid]}
          songsByCid={songsByCid}
          categoryColors={categoryColors}
          hideInstrumental={Boolean(config.hideInstrumental)}
          blacklistedSongSet={blacklistedSongSet}
          downloadedMap={downloadedMap}
          downloadStates={downloadStates}
          currentSongCid={currentTrack?.cid}
          isPlaying={isPlaying}
          isClosing={albumSheetClosing}
          onBack={closeAlbumSheet}
          onPlayTrack={(song, allSongs) => {
            const idx = allSongs.findIndex((s) => s.cid === song.cid);
            startPlayback(allSongs, idx >= 0 ? idx : 0);
          }}
          onTogglePlay={handleTogglePlay}
          onPlayAllDownloaded={(allSongs) => startPlayback(allSongs, 0)}
          onDownloadAlbum={(alb, songs) => handleDownloadAlbum(alb, songs)}
          onDownloadSongs={(tasks) => {
            window.msr.enqueueDownloads(tasks);
            showToast(t('toastStartedDl', { n: tasks.length }));
          }}
          onCancelSongDownload={(cid) => window.msr.cancelSongDownload(cid)}
          onOpenAddToPlaylist={(cids) => setAddToPlSongCids(cids)}
          onDeleteLocalSong={handleDeleteLocalSong}
          onBlacklistSong={handleBlacklistSong}
          onOpenFolder={(sub) => window.msr.openDownloadDir(sub)}
        />
      )}

      {showLyrics && currentTrack && (
        <LyricsOverlay
          t={t}
          currentTrack={currentTrack}
          currentAlbum={currentAlbum}
          lyricsLines={lyricsLines}
          currentTime={currentTime}
          isClosing={lyricsClosing}
          onSeek={handleSeek}
          onClose={closeLyricsSmooth}
        />
      )}

      <PlayerBar
        t={t}
        currentTrack={currentTrack}
        currentAlbum={currentAlbum}
        localRecord={currentLocal}
        isPlaying={isPlaying}
        currentTime={currentTime}
        duration={duration}
        volume={config.volume ?? 0.8}
        muted={muted}
        playMode={config.playMode || 'sequence'}
        showLyrics={showLyrics && !lyricsClosing}
        desktopLyricsEnabled={Boolean(config.desktopLyrics?.enabled)}
        desktopLyricsLocked={Boolean(config.desktopLyrics?.locked)}
        onTogglePlay={handleTogglePlay}
        onPrev={handlePrev}
        onNext={() => handleNext(false)}
        onSeek={handleSeek}
        onChangeVolume={(v) => {
          setMuted(false);
          updateConfig({ volume: v });
        }}
        onToggleMute={() => setMuted((m) => !m)}
        onCyclePlayMode={() => {
          const idx = PLAY_MODES.indexOf(config.playMode || 'sequence');
          const nextMode = PLAY_MODES[(idx + 1) % PLAY_MODES.length];
          updateConfig({ playMode: nextMode });
        }}
        onToggleLyrics={toggleLyrics}
        onToggleDesktopLyrics={() =>
          updateConfig({
            desktopLyrics: { enabled: !config.desktopLyrics?.enabled },
          })
        }
        onToggleDesktopLyricsLock={() => window.msr.toggleDesktopLyricsLock()}
        onOpenCurrentAlbum={(alb) => openAlbum(alb)}
      />

      {instPrompt && (
        <InstrumentalModal
          t={t}
          title={instPrompt.title}
          totalCount={instPrompt.tasks.length}
          instrumentalCount={instPrompt.instCount}
          onConfirm={handleConfirmInstrumental}
          onClose={() => setInstPrompt(null)}
        />
      )}

      {showSettings && (
        <SettingsModal
          t={t}
          config={config}
          defaultColors={defaultColors}
          localInstStats={localInstStats}
          albumsByCid={albumsByCid}
          songsByCid={songsByCid}
          onUpdateConfig={updateConfig}
          onSelectDir={async () => {
            const res = await window.msr.selectDownloadDir();
            if (res) {
              setConfig(res.config);
              setDownloadedMap(res.downloadedMap || {});
              showToast(t('toastDirChanged'));
            }
          }}
          onOpenDir={() => window.msr.openDownloadDir()}
          onRescan={async () => {
            const map = await window.msr.scanLibrary();
            setDownloadedMap(map || {});
            showToast(t('toastScanned', { n: Object.keys(map || {}).length }));
          }}
          onRefreshCatalog={() => syncFromOfficial(true)}
          onRequestDeleteAllInstrumentals={handleRequestDeleteAllInstrumentals}
          onUnblacklistAlbum={handleUnblacklistAlbum}
          onUnblacklistSong={handleUnblacklistSong}
          onClearBlacklist={handleClearBlacklist}
          onOpenSilenceTrimmer={() => {
            setShowSettings(false);
            setShowSilenceTrimmer(true);
          }}
          onClose={() => setShowSettings(false)}
        />
      )}

      {showSilenceTrimmer && (
        <SilenceTrimmerModal
          t={t}
          currentSongCid={currentTrack?.cid}
          onStopCurrentPlayback={() => {
            cancelAudioFade();
            audioRef.current?.pause();
            if (audioRef.current) {
              audioRef.current.removeAttribute('src');
              audioRef.current.load();
            }
            setIsPlaying(false);
            setQueueIndex(-1);
            setPlayQueue([]);
          }}
          onTrimComplete={(res) => {
            if (res?.downloadedMap) setDownloadedMap(res.downloadedMap);
            showToast(
              t('toastSilenceTrimmed', {
                n: res?.succeeded || 0,
                sec: res?.savedSeconds || 0,
              })
            );
          }}
          onClose={() => setShowSilenceTrimmer(false)}
        />
      )}

      {addToPlSongCids && (
        <AddToPlaylistModal
          t={t}
          songCids={addToPlSongCids}
          playlists={config.playlists || []}
          onAddToExisting={async (id, cids) => {
            const playlists = await window.msr.addSongsToPlaylist(id, cids);
            setConfig((prev) => ({ ...prev, playlists }));
            showToast(t('toastPlAdded', { n: cids.length }));
          }}
          onCreateAndAdd={async (name, cids) => {
            const { playlist, playlists } = await window.msr.createPlaylist(name, cids);
            setConfig((prev) => ({ ...prev, playlists }));
            showToast(t('toastPlCreatedAdded', { name: playlist.name, n: cids.length }));
          }}
          onClose={() => setAddToPlSongCids(null)}
        />
      )}

      {confirmDelete && (
        <ConfirmDeleteModal
          t={t}
          title={confirmDelete.title}
          message={confirmDelete.message}
          detail={confirmDelete.detail}
          confirmLabel={confirmDelete.confirmLabel}
          onConfirm={confirmDelete.onConfirm}
          onClose={() => setConfirmDelete(null)}
        />
      )}

      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
