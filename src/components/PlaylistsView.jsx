import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Plus,
  Play,
  Pause,
  Download,
  Trash2,
  Edit3,
  Check,
  X,
  ListMusic,
  RotateCcw,
  EyeOff,
} from 'lucide-react';
import { formatSpeed } from '../utils/lrc';
import useDragScroll from '../utils/useDragScroll';

export default function PlaylistsView({
  t,
  playlists,
  songsByCid,
  albumsByCid,
  blacklistedAlbumSet,
  blacklistedSongSet,
  downloadedMap,
  downloadStates,
  currentSongCid,
  isPlaying,
  onCreatePlaylist,
  onRenamePlaylist,
  onDeletePlaylist,
  onRemoveSongFromPlaylist,
  onBlacklistSong,
  onPlayPlaylist,
  onTogglePlay,
  onDownloadSongs,
  onCancelSongDownload,
  onOpenAlbumByCid,
}) {
  const sidebarRef = useRef(null);
  const contentRef = useRef(null);
  useDragScroll(sidebarRef, true);
  useDragScroll(contentRef, true);

  const [activeId, setActiveId] = useState(playlists[0]?.id || null);
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const [renamingId, setRenamingId] = useState(null);
  const [renameText, setRenameText] = useState('');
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

  const activePlaylist = useMemo(() => {
    if (!playlists.length) return null;
    return playlists.find((p) => p.id === activeId) || playlists[0];
  }, [playlists, activeId]);

  const tracks = useMemo(() => {
    if (!activePlaylist) return [];
    return activePlaylist.songCids
      .map((cid) => songsByCid[cid])
      .filter((s) => s && !blacklistedSongSet?.has(s.cid) && !blacklistedAlbumSet?.has(s.albumCid));
  }, [activePlaylist, songsByCid, blacklistedSongSet, blacklistedAlbumSet]);

  const downloadedTracks = useMemo(
    () => tracks.filter((tItem) => Boolean(downloadedMap[tItem.cid])),
    [tracks, downloadedMap]
  );

  const missingTracks = useMemo(
    () => tracks.filter((tItem) => !downloadedMap[tItem.cid]),
    [tracks, downloadedMap]
  );

  const handleCreate = async () => {
    const trimmed = newName.trim();
    if (!trimmed) return;
    const created = await onCreatePlaylist(trimmed, []);
    if (created?.id) setActiveId(created.id);
    setNewName('');
    setCreating(false);
  };

  const handleRenameSubmit = async () => {
    if (renamingId && renameText.trim()) {
      await onRenamePlaylist(renamingId, renameText.trim());
    }
    setRenamingId(null);
    setRenameText('');
  };

  return (
    <div className="playlists-layout">
      <aside ref={sidebarRef} className="pl-sidebar">
        <div className="pl-sidebar-header">
          <span className="pl-sidebar-title">{t('plHeader')}</span>
          <button
            type="button"
            className="icon-btn cyan"
            title={t('plCreateTip')}
            onClick={() => setCreating(true)}
          >
            <Plus size={16} />
          </button>
        </div>

        {creating && (
          <div className="field-row" style={{ padding: '4px 0' }}>
            <input
              type="text"
              className="input-dark"
              style={{ height: 32 }}
              placeholder={t('plNamePlaceholder')}
              value={newName}
              autoFocus
              onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleCreate();
                if (e.key === 'Escape') setCreating(false);
              }}
            />
            <button type="button" className="icon-btn cyan" onClick={handleCreate}>
              <Check size={15} />
            </button>
            <button type="button" className="icon-btn" onClick={() => setCreating(false)}>
              <X size={15} />
            </button>
          </div>
        )}

        {playlists.length === 0 ? (
          <div
            style={{
              padding: '20px 8px',
              fontSize: 12.5,
              color: 'var(--text-muted)',
              lineHeight: 1.6,
              whiteSpace: 'pre-line',
            }}
          >
            {t('plEmptySidebar')}
          </div>
        ) : (
          playlists.map((pl) => {
            const isSelected = activePlaylist?.id === pl.id;
            return (
              <div
                key={pl.id}
                className={`pl-item ${isSelected ? 'active' : ''}`}
                onClick={() => setActiveId(pl.id)}
              >
                {renamingId === pl.id ? (
                  <div className="field-row" style={{ flex: 1 }} onClick={(e) => e.stopPropagation()}>
                    <input
                      type="text"
                      className="input-dark"
                      style={{ height: 28, fontSize: 12.5 }}
                      value={renameText}
                      autoFocus
                      onChange={(e) => setRenameText(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleRenameSubmit();
                        if (e.key === 'Escape') setRenamingId(null);
                      }}
                    />
                    <button type="button" className="icon-btn cyan" style={{ width: 24, height: 24 }} onClick={handleRenameSubmit}>
                      <Check size={13} />
                    </button>
                  </div>
                ) : (
                  <>
                    <span className="pl-item-name">{pl.name}</span>
                    <span className="pl-item-count">{pl.songCids.length}</span>
                  </>
                )}
              </div>
            );
          })
        )}
      </aside>

      <section ref={contentRef} className="pl-content">
        {!activePlaylist ? (
          <div className="center-state">
            <ListMusic size={42} style={{ opacity: 0.3 }} />
            <p>{t('plSelectPrompt')}</p>
            <button type="button" className="btn accent" onClick={() => setCreating(true)}>
              <Plus size={15} />
              <span>{t('plCreateBtn')}</span>
            </button>
          </div>
        ) : (
          <div style={{ maxWidth: 1080 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20, gap: 16, flexWrap: 'wrap' }}>
              <div>
                <h1 className="detail-title" style={{ marginBottom: 6 }}>{activePlaylist.name}</h1>
                <div className="detail-pills">
                  <span className="pill">{t('totalTracks', { n: tracks.length })}</span>
                  <span className="pill emerald">{t('downloadedTracks', { n: downloadedTracks.length })}</span>
                </div>
              </div>

              <div className="detail-actions">
                <button
                  type="button"
                  className="btn accent"
                  disabled={downloadedTracks.length === 0}
                  onClick={() => onPlayPlaylist(downloadedTracks, 0)}
                >
                  <Play size={15} fill="currentColor" />
                  <span>{t('plPlayBtn')}</span>
                </button>
                {missingTracks.length > 0 && (
                  <button
                    type="button"
                    className="btn outline-cyan"
                    onClick={() =>
                      onDownloadSongs(
                        missingTracks.map((s) => ({
                          songCid: s.cid,
                          albumCid: s.albumCid,
                          songName: s.name,
                          albumName: albumsByCid[s.albumCid]?.name || '',
                        }))
                      )
                    }
                  >
                    <Download size={15} />
                    <span>{t('plDlMissing', { n: missingTracks.length })}</span>
                  </button>
                )}
                <button
                  type="button"
                  className="btn"
                  title={t('plRenameTip')}
                  onClick={() => {
                    setRenamingId(activePlaylist.id);
                    setRenameText(activePlaylist.name);
                  }}
                >
                  <Edit3 size={14} />
                </button>
                <button
                  type="button"
                  className="btn danger"
                  title={t('plDeleteTip')}
                  onClick={() => onDeletePlaylist(activePlaylist)}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>

            {tracks.length === 0 ? (
              <div className="center-state">
                <p>{t('plEmptyTracks')}</p>
              </div>
            ) : (
              tracks.map((song, idx) => {
                const album = albumsByCid[song.albumCid];
                const local = downloadedMap[song.cid];
                const dl = downloadStates[song.cid];
                const isActiveDl =
                  dl &&
                  (dl.status === 'queued' ||
                    dl.status === 'downloading' ||
                    dl.status === 'converting' ||
                    dl.status === 'error');
                const isCurrent = currentSongCid === song.cid;

                return (
                  <div
                    key={song.cid}
                    className={`track-row ${isCurrent ? 'playing' : ''} ${!local ? 'not-downloaded' : ''}`}
                    onContextMenu={(e) => handleTrackContextMenu(e, song)}
                    onClick={() => {
                      if (local) {
                        if (isCurrent) {
                          onTogglePlay?.();
                        } else {
                          const playIdx = downloadedTracks.findIndex((x) => x.cid === song.cid);
                          onPlayPlaylist(downloadedTracks, playIdx >= 0 ? playIdx : 0);
                        }
                      } else if (!isActiveDl || dl?.status === 'error') {
                        onDownloadSongs([
                          {
                            songCid: song.cid,
                            albumCid: song.albumCid,
                            songName: song.name,
                            albumName: album?.name || '',
                          },
                        ]);
                      }
                    }}
                  >
                    <div className="track-num">
                      {isCurrent ? (
                        <div className={`eq-bars ${!isPlaying ? 'paused' : ''}`}>
                          <span /><span /><span />
                        </div>
                      ) : (
                        String(idx + 1).padStart(2, '0')
                      )}
                    </div>

                    {album?.coverUrl && (
                      <img src={album.coverUrl} alt="" className="pl-thumb" draggable={false} loading="lazy" />
                    )}

                    <div className="track-main">
                      <div className="track-title-line">
                        <span className="track-name">{song.name}</span>
                        {local && <span className="mini-tag lossless">{local.format}</span>}
                        {local?.lrcPath && <span className="mini-tag lrc">LRC</span>}
                      </div>
                      <div
                        className="track-artist"
                        style={{ cursor: 'pointer' }}
                        onClick={(e) => {
                          e.stopPropagation();
                          if (album) onOpenAlbumByCid(album.cid);
                        }}
                      >
                        {album?.displayName || album?.name || ''}
                      </div>

                      {isActiveDl && (
                        <div className="inline-dl-wrap" onClick={(e) => e.stopPropagation()}>
                          <div className="inline-dl-bar">
                            <div
                              className={`inline-dl-fill ${
                                dl.status === 'converting' ? 'converting' : dl.status === 'error' ? 'error' : ''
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
                            {dl.status === 'error' ? (
                              <button
                                type="button"
                                className="icon-btn cyan"
                                style={{ width: 22, height: 22 }}
                                onClick={() =>
                                  onDownloadSongs([
                                    {
                                      songCid: song.cid,
                                      albumCid: song.albumCid,
                                      songName: song.name,
                                      albumName: album?.name || '',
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
                                onClick={() => onCancelSongDownload(song.cid)}
                              >
                                <X size={12} />
                              </button>
                            )}
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="track-actions" onClick={(e) => e.stopPropagation()}>
                      {local && (
                        <button
                          type="button"
                          className="icon-btn cyan"
                          title={isCurrent && isPlaying ? t('pause') : isCurrent ? t('resume') : t('play')}
                          onClick={() => {
                            if (isCurrent) {
                              onTogglePlay?.();
                            } else {
                              const playIdx = downloadedTracks.findIndex((x) => x.cid === song.cid);
                              onPlayPlaylist(downloadedTracks, playIdx >= 0 ? playIdx : 0);
                            }
                          }}
                        >
                          {isCurrent && isPlaying ? (
                            <Pause size={15} fill="currentColor" />
                          ) : (
                            <Play size={15} fill="currentColor" />
                          )}
                        </button>
                      )}
                      {!local && !isActiveDl && (
                        <button
                          type="button"
                          className="icon-btn cyan"
                          title={t('downloadHighest')}
                          onClick={() =>
                            onDownloadSongs([
                              {
                                songCid: song.cid,
                                albumCid: song.albumCid,
                                songName: song.name,
                                albumName: album?.name || '',
                              },
                            ])
                          }
                        >
                          <Download size={15} />
                        </button>
                      )}
                      <button
                        type="button"
                        className="icon-btn danger"
                        title={t('plRemoveTrack')}
                        onClick={() => onRemoveSongFromPlaylist(activePlaylist, song)}
                      >
                        <X size={15} />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}
      </section>

      {trackCtx && (
        <div
          className="context-menu"
          style={{ left: trackCtx.x, top: trackCtx.y }}
          onClick={(e) => e.stopPropagation()}
        >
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
          <div className="ctx-sep" />
          <button
            type="button"
            className="ctx-item"
            style={{ color: 'var(--text-secondary)' }}
            onClick={() => {
              onRemoveSongFromPlaylist(activePlaylist, trackCtx.song);
              setTrackCtx(null);
            }}
          >
            <span>{t('plRemoveTrack')}</span>
            <Trash2 size={13} />
          </button>
        </div>
      )}
    </div>
  );
}
