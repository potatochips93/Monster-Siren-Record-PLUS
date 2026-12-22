import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Check, Download, EyeOff, FolderOpen, ListPlus, Play, Tag } from 'lucide-react';
import { hexToRgba } from '../utils/lrc';
import { getCategoryLabel } from '../i18n/translations';

const EDITABLE_CATS = ['ep', 'ost', 'cc', 'mode', 'special'];

export default function AlbumWall({
  t,
  albums,
  songsByCid,
  showCategoryTag,
  categoryColors,
  hideInstrumental,
  blacklistedSongSet,
  coverSize,
  downloadedMap,
  downloadStates,
  onOpenAlbum,
  onPrefetchAlbum,
  onPlayAlbum,
  onDownloadAlbum,
  onAddAlbumToPlaylist,
  onReclassifyAlbum,
  onBlacklistAlbum,
  onOpenFolder,
}) {
  const gridRef = useRef(null);
  const cardRefs = useRef(new Map());
  const prevPositions = useRef(new Map());
  const [ctxMenu, setCtxMenu] = useState(null);

  const runFlipAnimation = () => {
    const grid = gridRef.current;
    if (!grid) return;

    const nextPositions = new Map();
    const moves = [];

    const viewport = grid.closest('.main-viewport');
    const scrollTop = viewport ? viewport.scrollTop : 0;
    const viewHeight = viewport ? viewport.clientHeight : window.innerHeight;
    const visTop = scrollTop - 400;
    const visBottom = scrollTop + viewHeight + 400;

    for (const [cid, el] of cardRefs.current.entries()) {
      if (!el) continue;
      const left = el.offsetLeft;
      const top = el.offsetTop;
      nextPositions.set(cid, { left, top });

      const prev = prevPositions.current.get(cid);
      if (prev) {
        const dx = prev.left - left;
        const dy = prev.top - top;
        const isNearViewport =
          (top >= visTop && top <= visBottom) || (prev.top >= visTop && prev.top <= visBottom);

        if ((Math.abs(dx) > 1 || Math.abs(dy) > 1) && isNearViewport) {
          moves.push({ el, dx, dy });
        }
      }
    }

    if (moves.length > 0) {
      for (const { el, dx, dy } of moves) {
        el.style.transition = 'none';
        el.style.transform = `translate3d(${dx}px, ${dy}px, 0)`;
      }
      grid.getBoundingClientRect();
      for (const { el } of moves) {
        el.style.transition = 'transform 340ms cubic-bezier(0.22, 1, 0.36, 1)';
        el.style.transform = 'translate3d(0, 0, 0)';
      }
    }

    prevPositions.current = nextPositions;
  };

  useLayoutEffect(() => {
    runFlipAnimation();
  }, [albums, coverSize]);

  useEffect(() => {
    const grid = gridRef.current;
    if (!grid) return;
    let rafId = null;
    const observer = new ResizeObserver(() => {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        runFlipAnimation();
      });
    });
    observer.observe(grid);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      observer.disconnect();
    };
  }, []);

  useEffect(() => {
    if (!ctxMenu) return;
    const close = () => setCtxMenu(null);
    window.addEventListener('click', close);
    window.addEventListener('scroll', close, true);
    return () => {
      window.removeEventListener('click', close);
      window.removeEventListener('scroll', close, true);
    };
  }, [ctxMenu]);

  const handleContextMenu = (e, album) => {
    e.preventDefault();
    const menuWidth = 215;
    const menuHeight = 360;
    const x = Math.min(e.clientX, window.innerWidth - menuWidth - 10);
    const y = Math.min(e.clientY, window.innerHeight - menuHeight - 10);
    setCtxMenu({ x, y, album });
  };

  if (albums.length === 0) {
    return (
      <div className="center-state">
        <p>{t('emptyCategory')}</p>
      </div>
    );
  }

  return (
    <div className="wall-container">
      <div
        ref={gridRef}
        className="wall-grid"
        style={{
          gridTemplateColumns: `repeat(auto-fill, minmax(${coverSize}px, 1fr))`,
        }}
      >
        {albums.map((album) => {
          const visibleSongCids = (album.songCids || []).filter((scid) => {
            if (blacklistedSongSet?.has(scid)) return false;
            if (hideInstrumental && songsByCid?.[scid]?.isInstrumental) return false;
            return true;
          });
          const total = visibleSongCids.length;

          let dlCount = 0;
          let activePercentSum = 0;
          let activeCount = 0;

          for (const scid of visibleSongCids) {
            if (downloadedMap[scid]) dlCount++;
            const st = downloadStates[scid];
            if (st && (st.status === 'downloading' || st.status === 'converting' || st.status === 'queued')) {
              activeCount++;
              activePercentSum += st.percent || 0;
            }
          }

          const isComplete = total > 0 && dlCount >= total;
          const isPartial = dlCount > 0 && dlCount < total;
          const avgActivePercent = activeCount > 0 ? Math.round(activePercentSum / activeCount) : 0;

          const catColor = categoryColors?.[album.category] || '#0099db';
          const cardStyle = {
            '--card-border': hexToRgba(catColor, 0.58),
            '--card-glow': hexToRgba(catColor, 0.24),
          };

          return (
            <div
              key={album.cid}
              ref={(el) => {
                if (el) cardRefs.current.set(album.cid, el);
                else cardRefs.current.delete(album.cid);
              }}
              className="album-card"
              style={cardStyle}
              onClick={() => onOpenAlbum(album)}
              onMouseEnter={() => onPrefetchAlbum?.(album.cid)}
              onContextMenu={(e) => handleContextMenu(e, album)}
            >
              <div className="album-cover-wrap">
                <img
                  src={album.coverUrl}
                  alt={album.name}
                  className="album-cover-img"
                  draggable={false}
                  loading="lazy"
                  decoding="async"
                />

                {album.isJpExclusive && (
                  <div className="album-badge-jp" title="Yostar JP Exclusive (YouTube Music)">
                    JP
                  </div>
                )}

                {isComplete && (
                  <div className="album-badge-top complete" title={t('downloadedBadge')}>
                    <Check size={11} strokeWidth={3} />
                    <span>{dlCount}</span>
                  </div>
                )}

                {isPartial && (
                  <div className="album-badge-top partial" title={t('partialBadge', { dl: dlCount, total })}>
                    <span>{dlCount}/{total}</span>
                  </div>
                )}

                <div className="album-cover-hover-actions">
                  {dlCount > 0 && (
                    <button
                      type="button"
                      className="card-fab"
                      title={t('playDownloadedTip')}
                      onClick={(e) => {
                        e.stopPropagation();
                        onPlayAlbum(album);
                      }}
                    >
                      <Play size={15} fill="currentColor" />
                    </button>
                  )}
                  {!isComplete && (
                    <button
                      type="button"
                      className="card-fab"
                      title={t('dlAlbumTip')}
                      onClick={(e) => {
                        e.stopPropagation();
                        onDownloadAlbum(album);
                      }}
                    >
                      <Download size={15} />
                    </button>
                  )}
                </div>

                {activeCount > 0 && (
                  <div className="album-dl-bar-overlay">
                    <div
                      className="album-dl-bar-fill"
                      style={{ width: `${Math.max(8, avgActivePercent)}%` }}
                    />
                  </div>
                )}
              </div>

              <div className="album-meta">
                <div className="album-title" title={album.displayName || album.name}>
                  {album.displayName || album.name}
                </div>
                <div className="album-sub-row">
                  {showCategoryTag ? (
                    <span
                      className="cat-dot"
                      style={{
                        color: catColor,
                        background: hexToRgba(catColor, 0.14),
                        borderColor: hexToRgba(catColor, 0.28),
                      }}
                    >
                      {getCategoryLabel(album.category, t)}
                    </span>
                  ) : (
                    <span style={{ color: 'var(--text-muted)', fontSize: 10 }}>
                      {isComplete
                        ? t('statusCollected')
                        : isPartial
                        ? t('statusPartial', { dl: dlCount, total })
                        : t('statusNotDl')}
                    </span>
                  )}
                  <span>{t('trackCount', { n: total })}</span>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {ctxMenu && (
        <div
          className="context-menu"
          style={{ left: ctxMenu.x, top: ctxMenu.y }}
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            className="ctx-item"
            onClick={() => {
              onDownloadAlbum(ctxMenu.album);
              setCtxMenu(null);
            }}
          >
            <span>{t('ctxDlAlbum')}</span>
            <Download size={13} />
          </button>
          <button
            type="button"
            className="ctx-item"
            onClick={() => {
              onAddAlbumToPlaylist?.(ctxMenu.album);
              setCtxMenu(null);
            }}
          >
            <span>{t('ctxAddAlbumPl')}</span>
            <ListPlus size={13} />
          </button>
          <button
            type="button"
            className="ctx-item"
            onClick={() => {
              onOpenFolder(ctxMenu.album.name);
              setCtxMenu(null);
            }}
          >
            <span>{t('ctxOpenFolder')}</span>
            <FolderOpen size={13} />
          </button>
          <div className="ctx-sep" />
          <div className="ctx-label">{t('ctxReclassify')}</div>
          {EDITABLE_CATS.map((catId) => {
            const c = categoryColors?.[catId] || '#0099db';
            return (
              <button
                key={catId}
                type="button"
                className="ctx-item"
                onClick={() => {
                  onReclassifyAlbum(ctxMenu.album.cid, catId);
                  setCtxMenu(null);
                }}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
                  <span style={{ width: 7, height: 7, borderRadius: '50%', background: c }} />
                  {getCategoryLabel(catId, t)}
                </span>
                {ctxMenu.album.category === catId && <Tag size={12} color={c} />}
              </button>
            );
          })}
          {ctxMenu.album.isManualCategory && (
            <>
              <div className="ctx-sep" />
              <button
                type="button"
                className="ctx-item"
                style={{ color: 'var(--text-secondary)', fontSize: 12 }}
                onClick={() => {
                  onReclassifyAlbum(ctxMenu.album.cid, 'auto');
                  setCtxMenu(null);
                }}
              >
                <span>{t('ctxResetAuto')}</span>
              </button>
            </>
          )}
          <div className="ctx-sep" />
          <button
            type="button"
            className="ctx-item"
            style={{ color: '#fca5a5' }}
            onClick={() => {
              onBlacklistAlbum?.(ctxMenu.album);
              setCtxMenu(null);
            }}
          >
            <span>{t('ctxBlacklistAlbum')}</span>
            <EyeOff size={13} />
          </button>
        </div>
      )}
    </div>
  );
}
