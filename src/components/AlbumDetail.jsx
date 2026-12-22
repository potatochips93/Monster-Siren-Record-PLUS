import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Play,
  Pause,
  Download,
  CheckSquare,
  ListPlus,
  Trash2,
  RotateCcw,
  X,
  FolderOpen,
  EyeOff,
} from 'lucide-react';
import { formatSpeed, hexToRgba } from '../utils/lrc';
import useDragScroll from '../utils/useDragScroll';
import { getCategoryLabel } from '../i18n/translations';

export default function AlbumDetail({
  t,
  album,
  albumDetail,
  songsByCid,
  categoryColors,
  hideInstrumental,
  blacklistedSongSet,
  downloadedMap,
  downloadStates,
  currentSongCid,
  isPlaying,
  isClosing,
  onBack,
  onPlayTrack,
  onTogglePlay,
  onPlayAllDownloaded,
  onDownloadAlbum,
  onDownloadSongs,
  onCancelSongDownload,
  onOpenAddToPlaylist,
  onDeleteLocalSong,
  onBlacklistSong,
  onOpenFolder,
}) {
  const sheetRef = useRef(null);
  useDragScroll(sheetRef, true);
  const [selectMode, setSelectMode] = useState(false);
  const [selectedCids, setSelectedCids] = useState(() => new Set());
  const [trackCtx, setTrackCtx] = useState(null);

  useEffect(() => {
    if (!trackCtx) return;
    const close = () => setTrackCtx(null);
    window.addEventListener('click', close);
    window.addEventListener('scroll', close, true);
    return () => {
      window.removeEventListener('click', close);
      window.removeEventListener('scroll', close, true);
    };
  }, [trackCtx]);

  const handleTrackContextMenu = (e, song) => {
    e.preventDefault();
    e.stopPropagation();
    const x = Math.min(e.clientX, window.innerWidth - 220);
    const y = Math.min(e.clientY, window.innerHeight - 130);
    setTrackCtx({ x, y, song });
  };

  const allSongs = useMemo(() => {
    if (albumDetail && albumDetail.songs && albumDetail.songs.length > 0) {
      return albumDetail.songs;
    }
    return (album.songCids || [])
      .map((scid, idx) => {
        const s = songsByCid?.[scid];
        return s ? { ...s, trackNumber: idx + 1 } : null;
      })
      .filter(Boolean);
  }, [album, albumDetail, songsByCid]);

  const nonBlacklistedSongs = useMemo(() => {
    if (!blacklistedSongSet || blacklistedSongSet.size === 0) return allSongs;
    return allSongs.filter((s) => !blacklistedSongSet.has(s.cid));
  }, [allSongs, blacklistedSongSet]);

  const songs = useMemo(() => {
    if (!hideInstrumental) return nonBlacklistedSongs;
    return nonBlacklistedSongs.filter((s) => !s.isInstrumental);
  }, [nonBlacklistedSongs, hideInstrumental]);

  const hiddenInstCount = nonBlacklistedSongs.length - songs.length;

  const downloadedCount = useMemo(
    () => songs.filter((s) => Boolean(downloadedMap[s.cid])).length,
    [songs, downloadedMap]
  );

  const toggleSelect = (cid) => {
    setSelectedCids((prev) => {
      const next = new Set(prev);
      if (next.has(cid)) next.delete(cid);
      else next.add(cid);
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (selectedCids.size === songs.length) {
      setSelectedCids(new Set());
    } else {
      setSelectedCids(new Set(songs.map((s) => s.cid)));
    }
  };

  const handleBatchDownload = () => {
    const targets = songs.filter((s) => selectedCids.has(s.cid) && !downloadedMap[s.cid]);
    if (targets.length > 0) {
      onDownloadSongs(
        targets.map((s) => ({
          songCid: s.cid,
          albumCid: album.cid,
          songName: s.name,
          albumName: album.name,
          trackNumber: s.trackNumber,
        }))
      );
    }
    setSelectMode(false);
    setSelectedCids(new Set());
  };

  const handleBatchAddToPlaylist = () => {
    const list = [...selectedCids];
    if (list.length > 0) {
      onOpenAddToPlaylist(list);
    }
  };

  const heroBg = albumDetail?.coverDeUrl || album.coverUrl;
  const catColor = categoryColors?.[album.category] || '#0099db';

  return (
    <div
      className={`album-sheet-backdrop ${isClosing ? 'closing' : ''}`}
      onClick={onBack}
    >
      <div
        ref={sheetRef}
        className={`album-sheet ${isClosing ? 'closing' : ''}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="detail-hero">
          <div className="detail-hero-bg" style={{ backgroundImage: `url(${heroBg})` }} />
          <div className="detail-hero-gradient" />

          <div className="detail-hero-inner">
            <div className="detail-top-controls">
              <button type="button" className="back-btn" onClick={onBack}>
                <ArrowLeft size={14} />
                <span>{t('back')}</span>
              </button>
              <button
                type="button"
                className="icon-btn"
                style={{ background: 'rgba(9,12,19,0.55)', backdropFilter: 'blur(10px)' }}
                onClick={onBack}
                title={`${t('close')} (Esc)`}
              >
                <X size={16} />
              </button>
            </div>

            <div className="detail-header-row">
              <img src={album.coverUrl} alt={album.name} className="detail-cover" draggable={false} />
              <div className="detail-info">
                <div className="detail-pills">
                  <span
                    className="pill"
                    style={{
                      color: catColor,
                      background: hexToRgba(catColor, 0.16),
                      borderColor: hexToRgba(catColor, 0.35),
                    }}
                  >
                    {getCategoryLabel(album.category, t)}
                  </span>
                  {album.isJpExclusive && (
                    <span
                      className="pill"
                      style={{
                        color: '#fff',
                        background: 'rgba(244, 63, 94, 0.78)',
                        borderColor: 'rgba(244, 63, 94, 0.9)',
                      }}
                    >
                      JP EXCLUSIVE
                    </span>
                  )}
                  <span className="pill">{t('totalTracks', { n: songs.length })}</span>
                  {hiddenInstCount > 0 && (
                    <span className="pill">{t('hiddenInstPill', { n: hiddenInstCount })}</span>
                  )}
                  {downloadedCount > 0 && (
                    <span className="pill emerald">{t('downloadedTracks', { n: downloadedCount })}</span>
                  )}
                </div>

                <h1 className="detail-title">{album.displayName || album.name}</h1>

                {albumDetail?.intro && (
                  <p className="detail-intro" title={albumDetail.intro}>
                    {albumDetail.intro}
                  </p>
                )}

                <div className="detail-actions">
                  <button
                    type="button"
                    className="btn accent"
                    disabled={downloadedCount === 0}
                    onClick={() => onPlayAllDownloaded(songs, album)}
                  >
                    <Play size={15} fill="currentColor" />
                    <span>{t('playDownloadedBtn', { n: downloadedCount })}</span>
                  </button>

                  <button
                    type="button"
                    className="btn outline-cyan"
                    disabled={songs.length > 0 && downloadedCount >= songs.length}
                    onClick={() => onDownloadAlbum(album, hideInstrumental ? songs : allSongs)}
                  >
                    <Download size={15} />
                    <span>
                      {songs.length > 0 && downloadedCount >= songs.length
                        ? t('albumAllDownloaded')
                        : t('downloadAlbumBtn')}
                    </span>
                  </button>

                  <button
                    type="button"
                    className={`btn ${selectMode ? 'outline-cyan' : ''}`}
                    onClick={() => {
                      setSelectMode((v) => !v);
                      setSelectedCids(new Set());
                    }}
                  >
                    <CheckSquare size={15} />
                    <span>{selectMode ? t('endBatchSelect') : t('batchSelect')}</span>
                  </button>

                  {downloadedCount > 0 && (
                    <button
                      type="button"
                      className="btn"
                      onClick={() => onOpenFolder(album.name)}
                      title={t('openAlbumFolderTip')}
                    >
                      <FolderOpen size={15} />
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="track-list-wrap">
          {selectMode && (
            <div className="batch-bar">
              <div className="batch-bar-left">
                <button type="button" className="btn" style={{ height: 30 }} onClick={toggleSelectAll}>
                  {selectedCids.size === songs.length ? t('unselectAll') : t('selectAll')}
                </button>
                <span>{t('selectedCount', { n: selectedCids.size })}</span>
              </div>
              <div className="batch-bar-right">
                <button
                  type="button"
                  className="btn outline-cyan"
                  style={{ height: 30 }}
                  disabled={selectedCids.size === 0}
                  onClick={handleBatchDownload}
                >
                  <Download size={14} />
                  <span>{t('downloadSelected')}</span>
                </button>
                <button
                  type="button"
                  className="btn accent"
                  style={{ height: 30 }}
                  disabled={selectedCids.size === 0}
                  onClick={handleBatchAddToPlaylist}
                >
                  <ListPlus size={14} />
                  <span>{t('addToPlaylist')}</span>
                </button>
              </div>
            </div>
          )}

          {songs.length === 0 ? (
            <div className="center-state">
              <p>{t('noVisibleTracks')}</p>
            </div>
          ) : (
            songs.map((song, displayIdx) => {
              const local = downloadedMap[song.cid];
              const dl = downloadStates[song.cid];
              const isActiveDl =
                dl &&
                (dl.status === 'queued' ||
                  dl.status === 'downloading' ||
                  dl.status === 'converting' ||
                  dl.status === 'error');
              const isCurrent = currentSongCid === song.cid;
              const isSelected = selectedCids.has(song.cid);

              return (
                <div
                  key={song.cid}
                  className={`track-row ${isCurrent ? 'playing' : ''} ${
                    !local ? 'not-downloaded' : ''
                  } ${isSelected ? 'selected' : ''}`}
                  onContextMenu={(e) => handleTrackContextMenu(e, song)}
                  onClick={() => {
                    if (selectMode) {
                      toggleSelect(song.cid);
                    } else if (local) {
                      if (isCurrent) onTogglePlay?.();
                      else onPlayTrack(song, songs, album);
                    } else if (!isActiveDl || dl?.status === 'error') {
                      onDownloadSongs([
                        {
                          songCid: song.cid,
                          albumCid: album.cid,
                          songName: song.name,
                          albumName: album.name,
                          trackNumber: song.trackNumber,
                        },
                      ]);
                    }
                  }}
                >
                  {selectMode && (
                    <input
                      type="checkbox"
                      className="track-checkbox"
                      checked={isSelected}
                      onChange={() => toggleSelect(song.cid)}
                      onClick={(e) => e.stopPropagation()}
                    />
                  )}

                  <div className="track-num">
                    {isCurrent ? (
                      <div className={`eq-bars ${!isPlaying ? 'paused' : ''}`}>
                        <span />
                        <span />
                        <span />
                      </div>
                    ) : (
                      String(displayIdx + 1).padStart(2, '0')
                    )}
                  </div>

                  <div className="track-main">
                    <div className="track-title-line">
                      <span className="track-name">{song.name}</span>
                      {song.isInstrumental && <span className="mini-tag inst">INST</span>}
                      {local && <span className="mini-tag lossless">{local.format}</span>}
                      {local?.lrcPath && <span className="mini-tag lrc">LRC</span>}
                    </div>
                    <div className="track-artist">
                      {(song.artists || ['塞壬唱片-MSR']).join(' / ')}
                    </div>

                    {isActiveDl && (
                      <div className="inline-dl-wrap" onClick={(e) => e.stopPropagation()}>
                        <div className="inline-dl-bar">
                          <div
                            className={`inline-dl-fill ${
                              dl.status === 'converting'
                                ? 'converting'
                                : dl.status === 'error'
                                ? 'error'
                                : ''
                            }`}
                            style={{
                              width:
                                dl.status === 'queued'
                                  ? '6%'
                                  : dl.status === 'converting' || dl.status === 'error'
                                  ? '100%'
                                  : `${Math.max(4, dl.percent || 0)}%`,
                            }}
                          />
                        </div>
                        <div className={`inline-dl-meta ${dl.status === 'error' ? 'error' : ''}`}>
                          <span>
                            {dl.status === 'queued' && t('dlQueued')}
                            {dl.status === 'downloading' &&
                              t('dlRunning', {
                                pct: dl.percent || 0,
                                speed: dl.speed ? `· ${formatSpeed(dl.speed)}` : '',
                              })}
                            {dl.status === 'converting' && t('dlConverting')}
                            {dl.status === 'error' && t('dlError', { err: dl.error || 'Error' })}
                          </span>
                          <span style={{ display: 'inline-flex', gap: 6 }}>
                            {dl.status === 'error' ? (
                              <button
                                type="button"
                                className="icon-btn cyan"
                                style={{ width: 22, height: 22 }}
                                title={t('dlRetry')}
                                onClick={() =>
                                  onDownloadSongs([
                                    {
                                      songCid: song.cid,
                                      albumCid: album.cid,
                                      songName: song.name,
                                      albumName: album.name,
                                      trackNumber: song.trackNumber,
                                    },
                                  ])
                                }
                              >
                                <RotateCcw size={12} />
                              </button>
                            ) : (
                              <button
                                type="button"
                                className="icon-btn danger"
                                style={{ width: 22, height: 22 }}
                                title={t('dlCancel')}
                                onClick={() => onCancelSongDownload(song.cid)}
                              >
                                <X size={12} />
                              </button>
                            )}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="track-actions" onClick={(e) => e.stopPropagation()}>
                    {local ? (
                      <>
                        <button
                          type="button"
                          className="icon-btn cyan"
                          title={isCurrent && isPlaying ? t('pause') : isCurrent ? t('resume') : t('play')}
                          onClick={() => {
                            if (isCurrent) onTogglePlay?.();
                            else onPlayTrack(song, songs, album);
                          }}
                        >
                          {isCurrent && isPlaying ? (
                            <Pause size={15} fill="currentColor" />
                          ) : (
                            <Play size={15} fill="currentColor" />
                          )}
                        </button>
                        <button
                          type="button"
                          className="icon-btn"
                          title={t('addToPlaylist')}
                          onClick={() => onOpenAddToPlaylist([song.cid])}
                        >
                          <ListPlus size={15} />
                        </button>
                        <button
                          type="button"
                          className="icon-btn danger"
                          title={t('deleteLocalFile')}
                          onClick={() => onDeleteLocalSong(song.cid, song.name)}
                        >
                          <Trash2 size={14} />
                        </button>
                      </>
                    ) : (
                      <>
                        {!isActiveDl && (
                          <button
                            type="button"
                            className="icon-btn cyan"
                            title={t('downloadHighest')}
                            onClick={() =>
                              onDownloadSongs([
                                {
                                  songCid: song.cid,
                                  albumCid: album.cid,
                                  songName: song.name,
                                  albumName: album.name,
                                  trackNumber: song.trackNumber,
                                },
                              ])
                            }
                          >
                            <Download size={15} />
                          </button>
                        )}
                        <button
                          type="button"
                          className="icon-btn"
                          title={t('addToPlaylist')}
                          onClick={() => onOpenAddToPlaylist([song.cid])}
                        >
                          <ListPlus size={15} />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {trackCtx && (
        <div
          className="context-menu"
          style={{ left: trackCtx.x, top: trackCtx.y }}
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            className="ctx-item"
            onClick={() => {
              onOpenAddToPlaylist([trackCtx.song.cid]);
              setTrackCtx(null);
            }}
          >
            <span>{t('addToPlaylist')}</span>
            <ListPlus size={13} />
          </button>
          <div className="ctx-sep" />
          <button
            type="button"
            className="ctx-item"
            style={{ color: '#fca5a5' }}
            onClick={() => {
              onBlacklistSong?.(trackCtx.song);
              setTrackCtx(null);
            }}
          >
            <span>{t('ctxBlacklistSong')}</span>
            <EyeOff size={13} />
          </button>
        </div>
      )}
    </div>
  );
}
