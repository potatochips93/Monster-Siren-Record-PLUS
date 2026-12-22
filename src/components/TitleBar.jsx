import React, { useEffect, useRef, useState } from 'react';
import {
  Dices,
  Download,
  Settings,
  ListMusic,
  Grid,
  Minus,
  Square,
  Copy,
  X,
  StopCircle,
} from 'lucide-react';
import { hexToRgba } from '../utils/lrc';
import { getCategoryLabel } from '../i18n/translations';

export default function TitleBar({
  t,
  categories,
  categoryCounts,
  categoryColors,
  activeView,
  activeCategory,
  onRandomAlbum,
  onSelectCategory,
  onSelectPlaylists,
  coverSize,
  onChangeCoverSize,
  activeDownloadCount,
  onDownloadAll,
  onCancelAllDownloads,
  onOpenSettings,
  isMaximized,
  playlistsCount,
}) {
  const navRef = useRef(null);
  const [scrollFade, setScrollFade] = useState({ left: false, right: false });

  useEffect(() => {
    const el = navRef.current;
    if (!el) return;

    const updateFade = () => {
      const canLeft = el.scrollLeft > 4;
      const canRight = el.scrollLeft + el.clientWidth < el.scrollWidth - 4;
      setScrollFade((prev) =>
        prev.left === canLeft && prev.right === canRight
          ? prev
          : { left: canLeft, right: canRight }
      );
    };

    const onWheel = (e) => {
      if (el.scrollWidth <= el.clientWidth) return;
      const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      if (delta !== 0) {
        e.preventDefault();
        el.scrollLeft += delta * 0.85;
        updateFade();
      }
    };

    updateFade();
    el.addEventListener('wheel', onWheel, { passive: false });
    el.addEventListener('scroll', updateFade, { passive: true });

    const ro = new ResizeObserver(updateFade);
    ro.observe(el);

    return () => {
      el.removeEventListener('wheel', onWheel);
      el.removeEventListener('scroll', updateFade);
      ro.disconnect();
    };
  }, [categories.length, playlistsCount, t]);

  const fadeClass =
    scrollFade.left && scrollFade.right
      ? 'fade-both'
      : scrollFade.left
      ? 'fade-left'
      : scrollFade.right
      ? 'fade-right'
      : '';

  const ensureVisible = (e) => {
    e.currentTarget?.scrollIntoView?.({
      behavior: 'smooth',
      inline: 'nearest',
      block: 'nearest',
    });
  };

  return (
    <header className="titlebar">
      <div className="titlebar-left">
        <button
          type="button"
          className="random-pick-btn"
          onClick={onRandomAlbum}
          title={t('randomPickTip')}
        >
          <Dices size={15} />
          <span>{t('randomPick')}</span>
        </button>

        <nav
          ref={navRef}
          className={`nav-tabs ${fadeClass}`}
          title={scrollFade.left || scrollFade.right ? t('navWheelTip') : undefined}
        >
          {categories.map((cat) => {
            const isActive = activeView !== 'playlists' && activeCategory === cat.id;
            const customColor = cat.id !== 'all' ? categoryColors?.[cat.id] : null;
            const tabStyle = customColor
              ? {
                  '--tab-color': customColor,
                  '--tab-bg': hexToRgba(customColor, 0.15),
                  '--tab-border': hexToRgba(customColor, 0.42),
                }
              : undefined;

            return (
              <button
                key={cat.id}
                type="button"
                className={`nav-tab ${isActive ? 'active' : ''}`}
                style={tabStyle}
                onClick={(e) => {
                  ensureVisible(e);
                  onSelectCategory(cat.id);
                }}
              >
                {customColor && (
                  <span
                    className="nav-tab-dot"
                    style={{
                      background: customColor,
                      boxShadow: isActive ? `0 0 8px ${customColor}` : 'none',
                    }}
                  />
                )}
                <span>{getCategoryLabel(cat.id, t)}</span>
                <span className="nav-tab-count">{categoryCounts[cat.id] ?? 0}</span>
              </button>
            );
          })}

          <div className="nav-divider" />

          <button
            type="button"
            className={`nav-tab ${activeView === 'playlists' ? 'active' : ''}`}
            onClick={(e) => {
              ensureVisible(e);
              onSelectPlaylists();
            }}
          >
            <ListMusic size={14} />
            <span>{t('myPlaylists')}</span>
            <span className="nav-tab-count">{playlistsCount}</span>
          </button>
        </nav>
      </div>

      <div className="titlebar-right">
        {activeView !== 'playlists' && (
          <div className="size-slider-wrap" title={t('coverSizeTip')}>
            <Grid size={13} />
            <input
              type="range"
              min={120}
              max={240}
              step={5}
              value={coverSize}
              onChange={(e) => onChangeCoverSize(Number(e.target.value))}
              className="size-slider"
            />
          </div>
        )}

        {activeDownloadCount > 0 ? (
          <button
            type="button"
            className="tb-btn active-dl"
            onClick={onCancelAllDownloads}
            title={t('stopAllTip')}
          >
            <StopCircle size={14} />
            <span>{t('downloadingCount', { n: activeDownloadCount })}</span>
          </button>
        ) : (
          <button
            type="button"
            className="tb-btn primary"
            onClick={onDownloadAll}
            title={t('downloadAllTip')}
          >
            <Download size={14} />
            <span>{t('downloadAll')}</span>
          </button>
        )}

        <button
          type="button"
          className="tb-btn icon-only"
          onClick={onOpenSettings}
          title={t('settings')}
        >
          <Settings size={15} />
        </button>

        <div className="win-controls">
          <button
            type="button"
            className="win-btn"
            onClick={() => window.msr.minimize()}
            title={t('minimize')}
          >
            <Minus size={15} />
          </button>
          <button
            type="button"
            className="win-btn"
            onClick={() => window.msr.maximize()}
            title={isMaximized ? t('restore') : t('maximize')}
          >
            {isMaximized ? <Copy size={13} /> : <Square size={13} />}
          </button>
          <button
            type="button"
            className="win-btn close"
            onClick={() => window.msr.close()}
            title={t('close')}
          >
            <X size={16} />
          </button>
        </div>
      </div>
    </header>
  );
}
