import React, { useEffect, useMemo, useState } from 'react';
import {
  X,
  Download,
  Settings,
  FolderOpen,
  RefreshCw,
  HardDrive,
  ListPlus,
  Plus,
  Palette,
  RotateCcw,
  Dices,
  Repeat,
  AlertTriangle,
  Trash2,
  Globe,
  Monitor,
  EyeOff,
  Scissors,
  Check,
} from 'lucide-react';
import { formatBytes, formatTime, hexToRgba } from '../utils/lrc';
import { LANGUAGES, getCategoryLabel } from '../i18n/translations';
import DarkColorPicker from './ColorPicker';

const EDITABLE_CATS = ['ep', 'ost', 'cc', 'mode', 'special'];

export function InstrumentalModal({
  t,
  title,
  totalCount,
  instrumentalCount,
  onConfirm,
  onClose,
}) {
  const [dontAskAgain, setDontAskAgain] = useState(false);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-box" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-title">
            <Download size={16} color="var(--accent-cyan)" />
            <span>{title || t('instModalTitle')}</span>
          </div>
          <button type="button" className="icon-btn" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <div className="modal-body">
          <p style={{ fontSize: 13.5, lineHeight: 1.65, color: 'var(--text-primary)' }}>
            {t('instModalBody1', { total: totalCount, inst: instrumentalCount })}
          </p>
          <p style={{ fontSize: 13, lineHeight: 1.6, color: 'var(--text-secondary)' }}>
            {t('instModalBody2')}
          </p>

          <label className="checkbox-row" style={{ marginTop: 4 }}>
            <input
              type="checkbox"
              checked={dontAskAgain}
              onChange={(e) => setDontAskAgain(e.target.checked)}
            />
            <span>{t('instModalRemember')}</span>
          </label>
        </div>

        <div className="modal-footer">
          <button
            type="button"
            className="btn"
            onClick={() => onConfirm({ includeInstrumental: false, dontAskAgain })}
          >
            {t('instModalSkip', { n: totalCount - instrumentalCount })}
          </button>
          <button
            type="button"
            className="btn accent"
            onClick={() => onConfirm({ includeInstrumental: true, dontAskAgain })}
          >
            {t('instModalInclude', { n: totalCount })}
          </button>
        </div>
      </div>
    </div>
  );
}

export function SettingsModal({
  t,
  config,
  defaultColors,
  localInstStats,
  albumsByCid,
  songsByCid,
  onUpdateConfig,
  onSelectDir,
  onOpenDir,
  onRescan,
  onRefreshCatalog,
  onRequestDeleteAllInstrumentals,
  onUnblacklistAlbum,
  onUnblacklistSong,
  onClearBlacklist,
  onOpenSilenceTrimmer,
  onClose,
}) {
  const colors = config.categoryColors || defaultColors;
  const accentColor = config.accentColor || '#0099db';
  const dlCfg = {
    enabled: false,
    locked: false,
    fontSize: 26,
    style: 'glass',
    ...(config.desktopLyrics || {}),
  };

  const randomCats =
    Array.isArray(config.randomCategories) && config.randomCategories.length > 0
      ? config.randomCategories
      : EDITABLE_CATS;

  const autoRandomCats =
    Array.isArray(config.autoRandomCategories) && config.autoRandomCategories.length > 0
      ? config.autoRandomCategories
      : EDITABLE_CATS;

  const togglePoolCategory = (key, currentList, catId) => {
    const exists = currentList.includes(catId);
    if (exists && currentList.length <= 1) return;
    const next = exists ? currentList.filter((id) => id !== catId) : [...currentList, catId];
    onUpdateConfig({ [key]: next });
  };

  const handleResetColors = () => {
    onUpdateConfig({
      accentColor: '#0099db',
      categoryColors: { ...defaultColors },
    });
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-box" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-title">
            <Settings size={16} color="var(--accent-cyan)" />
            <span>{t('settingsTitle')}</span>
          </div>
          <button type="button" className="icon-btn" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <div className="modal-body">
          {/* Language Selector */}
          <div className="field-group">
            <label className="field-label">
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <Globe size={13} color="var(--accent-cyan)" />
                {t('languageLabel')}
              </span>
            </label>
            <select
              className="select-dark"
              value={config.language || 'zh-TW'}
              onChange={(e) => onUpdateConfig({ language: e.target.value })}
            >
              {LANGUAGES.map((lang) => (
                <option key={lang.id} value={lang.id}>
                  {lang.label}
                </option>
              ))}
            </select>
          </div>

          {/* Download Directory */}
          <div className="field-group">
            <label className="field-label">
              <span>{t('downloadDirLabel')}</span>
            </label>
            <div className="field-row">
              <input
                type="text"
                className="input-dark"
                value={config.downloadDir || ''}
                readOnly
                style={{ fontFamily: 'var(--font-mono)', fontSize: 12 }}
              />
              <button type="button" className="btn outline-cyan" onClick={onSelectDir} style={{ flexShrink: 0 }}>
                {t('changeBtn')}
              </button>
              <button type="button" className="btn" onClick={onOpenDir} title={t('openDirTip')} style={{ flexShrink: 0, padding: '0 10px' }}>
                <FolderOpen size={15} />
              </button>
            </div>
          </div>

          {/* Concurrency */}
          <div className="field-group">
            <label className="field-label">
              <span>{t('concurrencyLabel')}</span>
              <span style={{ fontFamily: 'var(--font-mono)', color: 'var(--accent-cyan)' }}>
                {t('concurrencyVal', { n: config.concurrency || 3 })}
              </span>
            </label>
            <input
              type="range"
              min={1}
              max={6}
              step={1}
              value={config.concurrency || 3}
              onChange={(e) => onUpdateConfig({ concurrency: Number(e.target.value) })}
              className="seek-slider"
            />
          </div>

          {/* Sort Order */}
          <div className="field-group">
            <label className="field-label">{t('sortLabel')}</label>
            <select
              className="select-dark"
              value={config.sortOrder || 'newest'}
              onChange={(e) => onUpdateConfig({ sortOrder: e.target.value })}
            >
              <option value="newest">{t('sortNewest')}</option>
              <option value="oldest">{t('sortOldest')}</option>
              <option value="downloaded">{t('sortDownloaded')}</option>
              <option value="name">{t('sortName')}</option>
            </select>
          </div>

          {/* Floating Desktop Lyrics */}
          <div className="field-group">
            <label className="field-label">
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <Monitor size={13} color="var(--accent-cyan)" />
                {t('desktopLyricsSection')}
              </span>
            </label>
            <label className="checkbox-row" style={{ padding: '2px 0' }}>
              <input
                type="checkbox"
                checked={Boolean(dlCfg.enabled)}
                onChange={(e) =>
                  onUpdateConfig({ desktopLyrics: { enabled: e.target.checked } })
                }
              />
              <span>{t('desktopLyricsEnable')}</span>
            </label>
            {dlCfg.enabled && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10, paddingLeft: 4, marginTop: 4 }}>
                <label className="checkbox-row">
                  <input
                    type="checkbox"
                    checked={Boolean(dlCfg.locked)}
                    onChange={(e) =>
                      onUpdateConfig({ desktopLyrics: { locked: e.target.checked } })
                    }
                  />
                  <span>{t('desktopLyricsLock')}</span>
                </label>

                <div className="field-row">
                  <span style={{ fontSize: 12, color: 'var(--text-secondary)', width: 112, flexShrink: 0, whiteSpace: 'nowrap' }}>
                    {t('desktopLyricsStyle')}
                  </span>
                  <select
                    className="select-dark"
                    style={{ height: 32 }}
                    value={dlCfg.style || 'glass'}
                    onChange={(e) =>
                      onUpdateConfig({ desktopLyrics: { style: e.target.value } })
                    }
                  >
                    <option value="glass">{t('desktopLyricsStyleGlass')}</option>
                    <option value="stroked">{t('desktopLyricsStyleStroked')}</option>
                  </select>
                </div>

                {(dlCfg.style || 'glass') === 'glass' && (
                  <div className="field-row">
                    <span style={{ fontSize: 12, color: 'var(--text-secondary)', width: 112, flexShrink: 0, whiteSpace: 'nowrap' }}>
                      {t('desktopLyricsOpacity')} ({typeof dlCfg.opacity === 'number' ? dlCfg.opacity : 65}%)
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      value={typeof dlCfg.opacity === 'number' ? dlCfg.opacity : 65}
                      onChange={(e) =>
                        onUpdateConfig({ desktopLyrics: { opacity: Number(e.target.value) } })
                      }
                      className="seek-slider"
                    />
                  </div>
                )}

                <div className="field-row">
                  <span style={{ fontSize: 12, color: 'var(--text-secondary)', width: 112, flexShrink: 0, whiteSpace: 'nowrap' }}>
                    {t('desktopLyricsFontSize')} ({dlCfg.fontSize || 24}px)
                  </span>
                  <input
                    type="range"
                    min={18}
                    max={44}
                    step={2}
                    value={dlCfg.fontSize || 24}
                    onChange={(e) =>
                      onUpdateConfig({ desktopLyrics: { fontSize: Number(e.target.value) } })
                    }
                    className="seek-slider"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Instrumental Options */}
          <div className="field-group">
            <label className="field-label">{t('instSection')}</label>
            <label className="checkbox-row" style={{ padding: '4px 0' }}>
              <input
                type="checkbox"
                checked={Boolean(config.hideInstrumental)}
                onChange={(e) => onUpdateConfig({ hideInstrumental: e.target.checked })}
              />
              <span>{t('hideInstLabel')}</span>
            </label>
            <select
              className="select-dark"
              value={config.instrumentalPolicy || 'ask'}
              onChange={(e) => onUpdateConfig({ instrumentalPolicy: e.target.value })}
            >
              <option value="ask">{t('instPolicyAsk')}</option>
              <option value="include">{t('instPolicyInclude')}</option>
              <option value="skip">{t('instPolicySkip')}</option>
            </select>
            <button
              type="button"
              className="btn danger"
              style={{ justifyContent: 'center', marginTop: 2 }}
              disabled={!localInstStats || localInstStats.count === 0}
              onClick={onRequestDeleteAllInstrumentals}
            >
              <Trash2 size={14} />
              <span>
                {localInstStats && localInstStats.count > 0
                  ? t('deleteAllInstBtn', {
                      n: localInstStats.count,
                      size: formatBytes(localInstStats.bytes),
                    })
                  : t('noLocalInstBtn')}
              </span>
            </button>
          </div>

          {/* Left-top Random Picker Pool */}
          <div className="field-group">
            <label className="field-label">
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <Dices size={13} color="var(--accent-cyan)" />
                {t('randomPoolLabel')}
              </span>
            </label>
            <div className="random-cat-grid">
              {EDITABLE_CATS.map((catId) => {
                const checked = randomCats.includes(catId);
                const c = colors[catId] || defaultColors[catId] || '#0099db';
                return (
                  <label
                    key={catId}
                    className={`random-cat-chip ${checked ? 'checked' : ''}`}
                    style={
                      checked
                        ? {
                            '--chip-border': hexToRgba(c, 0.48),
                            '--chip-bg': hexToRgba(c, 0.14),
                          }
                        : undefined
                    }
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => togglePoolCategory('randomCategories', randomCats, catId)}
                    />
                    <span style={{ width: 7, height: 7, borderRadius: '50%', background: c }} />
                    <span>{getCategoryLabel(catId, t)}</span>
                  </label>
                );
              })}
            </div>
          </div>

          {/* Auto-play Next Random Album */}
          <div className="field-group">
            <label className="field-label">
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <Repeat size={13} color="var(--accent-cyan)" />
                {t('autoNextSection')}
              </span>
            </label>
            <label className="checkbox-row" style={{ padding: '3px 0' }}>
              <input
                type="checkbox"
                checked={Boolean(config.autoPlayRandomAlbum)}
                onChange={(e) => onUpdateConfig({ autoPlayRandomAlbum: e.target.checked })}
              />
              <span>{t('autoNextLabel')}</span>
            </label>
            <div
              className="random-cat-grid"
              style={{ opacity: config.autoPlayRandomAlbum ? 1 : 0.48, transition: 'opacity 0.16s' }}
            >
              {EDITABLE_CATS.map((catId) => {
                const checked = autoRandomCats.includes(catId);
                const c = colors[catId] || defaultColors[catId] || '#0099db';
                return (
                  <label
                    key={catId}
                    className={`random-cat-chip ${checked ? 'checked' : ''}`}
                    style={
                      checked
                        ? {
                            '--chip-border': hexToRgba(c, 0.48),
                            '--chip-bg': hexToRgba(c, 0.14),
                          }
                        : undefined
                    }
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        togglePoolCategory('autoRandomCategories', autoRandomCats, catId)
                      }
                    />
                    <span style={{ width: 7, height: 7, borderRadius: '50%', background: c }} />
                    <span>{getCategoryLabel(catId, t)}</span>
                  </label>
                );
              })}
            </div>
          </div>

          {/* Custom Dark Color Picker */}
          <div className="field-group">
            <label className="field-label">
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <Palette size={13} color="var(--accent-cyan)" />
                {t('colorSection')}
              </span>
              <button
                type="button"
                className="btn"
                style={{ height: 24, padding: '0 8px', fontSize: 11 }}
                onClick={handleResetColors}
              >
                <RotateCcw size={11} />
                <span>{t('resetDefaults')}</span>
              </button>
            </label>

            <div className="color-grid">
              <div className="color-item" style={{ gridColumn: '1 / -1' }}>
                <span className="color-item-label" style={{ fontWeight: 600 }}>
                  {t('accentColorLabel')}
                </span>
                <DarkColorPicker
                  value={accentColor}
                  onChange={(hex) => onUpdateConfig({ accentColor: hex })}
                />
              </div>

              {EDITABLE_CATS.map((catId) => {
                const curHex = colors[catId] || defaultColors[catId] || '#0099db';
                return (
                  <div key={catId} className="color-item">
                    <span className="color-item-label">{getCategoryLabel(catId, t)}</span>
                    <DarkColorPicker
                      value={curHex}
                      onChange={(hex) =>
                        onUpdateConfig({ categoryColors: { [catId]: hex } })
                      }
                    />
                  </div>
                );
              })}
            </div>
          </div>

          {/* Blacklist Management */}
          <div className="field-group">
            <label className="field-label">
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <EyeOff size={13} color="#fca5a5" />
                {t('blacklistSection')}
              </span>
              {((config.blacklistedAlbums?.length || 0) + (config.blacklistedSongs?.length || 0)) > 0 && (
                <button
                  type="button"
                  className="btn"
                  style={{ height: 24, padding: '0 8px', fontSize: 11 }}
                  onClick={onClearBlacklist}
                >
                  <RotateCcw size={11} />
                  <span>{t('blacklistClearAll')}</span>
                </button>
              )}
            </label>
            {((config.blacklistedAlbums?.length || 0) + (config.blacklistedSongs?.length || 0)) === 0 ? (
              <p style={{ fontSize: 11.5, color: 'var(--text-muted)', lineHeight: 1.5 }}>
                {t('blacklistEmpty')}
              </p>
            ) : (
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                  maxHeight: 170,
                  overflowY: 'auto',
                  padding: '6px 8px',
                  borderRadius: 8,
                  background: 'rgba(7, 10, 16, 0.56)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                {(config.blacklistedAlbums || []).map((cid) => {
                  const alb = albumsByCid?.[cid];
                  return (
                    <div
                      key={`alb_${cid}`}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 8,
                        fontSize: 12.5,
                      }}
                    >
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                        <span className="mini-tag inst">{t('blacklistAlbumTag')}</span>
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {alb?.displayName || alb?.name || cid}
                        </span>
                      </span>
                      <button
                        type="button"
                        className="btn"
                        style={{ height: 24, padding: '0 8px', fontSize: 11, flexShrink: 0 }}
                        onClick={() => onUnblacklistAlbum?.(cid)}
                      >
                        {t('blacklistRestoreBtn')}
                      </button>
                    </div>
                  );
                })}
                {(config.blacklistedSongs || []).map((cid) => {
                  const song = songsByCid?.[cid];
                  return (
                    <div
                      key={`song_${cid}`}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 8,
                        fontSize: 12.5,
                      }}
                    >
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                        <span className="mini-tag lossless">{t('blacklistSongTag')}</span>
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {song?.name || cid}
                        </span>
                      </span>
                      <button
                        type="button"
                        className="btn"
                        style={{ height: 24, padding: '0 8px', fontSize: 11, flexShrink: 0 }}
                        onClick={() => onUnblacklistSong?.(cid)}
                      >
                        {t('blacklistRestoreBtn')}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Maintenance */}
          <div className="field-group">
            <label className="field-label">{t('maintenanceSection')}</label>
            <div className="field-row">
              <button type="button" className="btn" style={{ flex: 1, justifyContent: 'center' }} onClick={onRescan}>
                <HardDrive size={14} />
                <span>{t('rescanBtn')}</span>
              </button>
              <button type="button" className="btn" style={{ flex: 1, justifyContent: 'center' }} onClick={onRefreshCatalog}>
                <RefreshCw size={14} />
                <span>{t('syncOfficialBtn')}</span>
              </button>
            </div>
            <button
              type="button"
              className="btn outline-cyan"
              style={{ width: '100%', justifyContent: 'center', marginTop: 4 }}
              onClick={onOpenSilenceTrimmer}
            >
              <Scissors size={14} />
              <span>{t('silenceTrimBtn')}</span>
            </button>
          </div>

          <p style={{ fontSize: 11.5, color: 'var(--text-muted)', lineHeight: 1.55 }}>
            {t('qualityNote')}
          </p>
        </div>

        <div className="modal-footer">
          <button type="button" className="btn accent" onClick={onClose}>
            {t('doneBtn')}
          </button>
        </div>
      </div>
    </div>
  );
}

export function AddToPlaylistModal({
  t,
  songCids,
  playlists,
  onAddToExisting,
  onCreateAndAdd,
  onClose,
}) {
  const [newName, setNewName] = useState('');

  const handleCreate = async () => {
    const trimmed = newName.trim();
    if (!trimmed) return;
    await onCreateAndAdd(trimmed, songCids);
    onClose();
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-box" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-title">
            <ListPlus size={16} color="var(--accent-cyan)" />
            <span>{t('addToPlTitle', { n: songCids.length })}</span>
          </div>
          <button type="button" className="icon-btn" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <div className="modal-body">
          <div className="field-group">
            <label className="field-label">{t('createNewPlLabel')}</label>
            <div className="field-row">
              <input
                type="text"
                className="input-dark"
                placeholder={t('createNewPlPlaceholder')}
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleCreate();
                }}
              />
              <button
                type="button"
                className="btn accent"
                disabled={!newName.trim()}
                onClick={handleCreate}
                style={{ flexShrink: 0 }}
              >
                <Plus size={14} />
                <span>{t('createBtn')}</span>
              </button>
            </div>
          </div>

          {playlists.length > 0 && (
            <div className="field-group">
              <label className="field-label">{t('orPickPlLabel')}</label>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {playlists.map((pl) => (
                  <button
                    key={pl.id}
                    type="button"
                    className="btn"
                    style={{ justifyContent: 'space-between', width: '100%' }}
                    onClick={async () => {
                      await onAddToExisting(pl.id, songCids);
                      onClose();
                    }}
                  >
                    <span>{pl.name}</span>
                    <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--text-muted)' }}>
                      {t('trackCount', { n: pl.songCids.length })}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function ConfirmDeleteModal({
  t,
  title,
  message,
  detail,
  confirmLabel,
  onConfirm,
  onClose,
}) {
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-box" style={{ maxWidth: 420 }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-title" style={{ color: '#fca5a5' }}>
            <AlertTriangle size={17} color="#ef4444" />
            <span>{title || t('confirmDeleteTitle')}</span>
          </div>
          <button type="button" className="icon-btn" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <div className="modal-body">
          <p style={{ fontSize: 13.5, lineHeight: 1.65, color: 'var(--text-primary)' }}>
            {message}
          </p>
          {detail && (
            <p style={{ fontSize: 12.5, lineHeight: 1.55, color: 'var(--text-secondary)' }}>
              {detail}
            </p>
          )}
        </div>

        <div className="modal-footer">
          <button type="button" className="btn" onClick={onClose}>
            {t('cancelBtn')}
          </button>
          <button
            type="button"
            className="btn danger"
            style={{ fontWeight: 700 }}
            onClick={() => {
              onConfirm?.();
              onClose();
            }}
          >
            {confirmLabel || t('confirmDeleteBtn')}
          </button>
        </div>
      </div>
    </div>
  );
}

export function SilenceTrimmerModal({
  t,
  currentSongCid,
  onStopCurrentPlayback,
  onTrimComplete,
  onClose,
}) {
  const [phase, setPhase] = useState('idle'); // idle | scanning | ready | trimming
  const [minSilenceSec, setMinSilenceSec] = useState(2.0);
  const [scope, setScope] = useState('all'); // all | ep
  const [progress, setProgress] = useState({ done: 0, total: 0, found: 0, savedSeconds: 0 });
  const [items, setItems] = useState([]);
  const [selected, setSelected] = useState(() => new Set());

  useEffect(() => {
    const unsub = window.msr.onSilenceProgress((p) => {
      if (p) setProgress(p);
    });
    return () => {
      unsub?.();
      window.msr.cancelSilenceTask();
    };
  }, []);

  const visibleItems = useMemo(() => {
    if (scope === 'ep') return items.filter((it) => it.category === 'ep');
    return items;
  }, [items, scope]);

  const selectedVisibleItems = useMemo(
    () => visibleItems.filter((it) => selected.has(it.songCid)),
    [visibleItems, selected]
  );

  const totalCutSec = useMemo(
    () => Number(selectedVisibleItems.reduce((acc, it) => acc + (it.cutSeconds || 0), 0).toFixed(1)),
    [selectedVisibleItems]
  );

  const handleScan = async () => {
    setPhase('scanning');
    setItems([]);
    setSelected(new Set());
    setProgress({ done: 0, total: 0, found: 0, savedSeconds: 0 });
    try {
      const res = await window.msr.scanTrailingSilence({ minSilenceSec, noiseDb: -70 });
      if (res?.cancelled) {
        setPhase('idle');
        return;
      }
      const found = res?.items || [];
      setItems(found);
      setSelected(new Set(found.map((it) => it.songCid)));
      setPhase('ready');
    } catch {
      setPhase('idle');
    }
  };

  const handleTrim = async () => {
    if (selectedVisibleItems.length === 0) return;
    if (currentSongCid && selectedVisibleItems.some((it) => it.songCid === currentSongCid)) {
      onStopCurrentPlayback?.();
      await new Promise((r) => setTimeout(r, 150));
    }
    setPhase('trimming');
    setProgress({ done: 0, total: selectedVisibleItems.length, succeeded: 0, failed: 0, savedSeconds: 0 });
    try {
      const res = await window.msr.trimTrailingSilence(selectedVisibleItems);
      onTrimComplete?.(res);
      onClose();
    } catch {
      setPhase('ready');
    }
  };

  const handleCancel = () => {
    window.msr.cancelSilenceTask();
    if (phase === 'scanning') setPhase('idle');
    else if (phase === 'trimming') setPhase('ready');
  };

  const toggleItem = (cid) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(cid)) next.delete(cid);
      else next.add(cid);
      return next;
    });
  };

  const toggleAllVisible = () => {
    const allSelected = visibleItems.length > 0 && visibleItems.every((it) => selected.has(it.songCid));
    setSelected((prev) => {
      const next = new Set(prev);
      for (const it of visibleItems) {
        if (allSelected) next.delete(it.songCid);
        else next.add(it.songCid);
      }
      return next;
    });
  };

  const pct = progress.total > 0 ? Math.min(100, Math.round((progress.done / progress.total) * 100)) : 0;

  return (
    <div className="modal-backdrop" onClick={phase === 'scanning' || phase === 'trimming' ? undefined : onClose}>
      <div className="modal-box" style={{ maxWidth: 620 }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-title">
            <Scissors size={16} color="var(--accent-cyan)" />
            <span>{t('silenceTitle')}</span>
          </div>
          <button
            type="button"
            className="icon-btn"
            disabled={phase === 'trimming'}
            onClick={() => {
              window.msr.cancelSilenceTask();
              onClose();
            }}
          >
            <X size={16} />
          </button>
        </div>

        <div className="modal-body">
          <p style={{ fontSize: 12.5, lineHeight: 1.6, color: 'var(--text-secondary)' }}>
            {t('silenceDesc')}
          </p>

          {(phase === 'idle' || phase === 'ready') && (
            <div className="field-row" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
              <div className="field-row" style={{ gap: 8 }}>
                <span style={{ fontSize: 12, color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>
                  {t('silenceMinLabel')}
                </span>
                <select
                  className="select-dark"
                  style={{ height: 30, width: 105 }}
                  value={minSilenceSec}
                  onChange={(e) => setMinSilenceSec(Number(e.target.value))}
                >
                  <option value={2.0}>{t('silenceMinSec', { n: 2 })}</option>
                  <option value={3.0}>{t('silenceMinSec', { n: 3 })}</option>
                  <option value={5.0}>{t('silenceMinSec', { n: 5 })}</option>
                </select>
              </div>

              {phase === 'ready' && (
                <div className="field-row" style={{ gap: 6 }}>
                  <button
                    type="button"
                    className={`btn ${scope === 'all' ? 'outline-cyan' : ''}`}
                    style={{ height: 30, fontSize: 12 }}
                    onClick={() => setScope('all')}
                  >
                    {t('silenceScopeAll')} ({items.length})
                  </button>
                  <button
                    type="button"
                    className={`btn ${scope === 'ep' ? 'outline-cyan' : ''}`}
                    style={{ height: 30, fontSize: 12 }}
                    onClick={() => setScope('ep')}
                  >
                    {t('silenceScopeEp')} ({items.filter((x) => x.category === 'ep').length})
                  </button>
                </div>
              )}

              <button type="button" className="btn accent" style={{ height: 30 }} onClick={handleScan}>
                <RefreshCw size={13} />
                <span>{t('silenceStartScan')}</span>
              </button>
            </div>
          )}

          {(phase === 'scanning' || phase === 'trimming') && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: '14px 4px' }}>
              <div style={{ fontSize: 13, color: 'var(--text-primary)' }}>
                {phase === 'scanning'
                  ? t('silenceScanning', { done: progress.done, total: progress.total, found: progress.found || 0 })
                  : t('silenceTrimming', {
                      done: progress.done,
                      total: progress.total,
                      sec: progress.savedSeconds || 0,
                    })}
              </div>
              <div className="inline-dl-bar" style={{ height: 6 }}>
                <div
                  className={`inline-dl-fill ${phase === 'trimming' ? 'converting' : ''}`}
                  style={{ width: `${Math.max(3, pct)}%` }}
                />
              </div>
            </div>
          )}

          {phase === 'ready' && visibleItems.length === 0 && (
            <div style={{ padding: '24px 8px', textAlign: 'center', fontSize: 13, color: 'var(--text-secondary)' }}>
              <Check size={24} color="var(--accent-emerald)" style={{ marginBottom: 6 }} />
              <div>{t('silenceNoneFound')}</div>
            </div>
          )}

          {phase === 'ready' && visibleItems.length > 0 && (
            <>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 8,
                  fontSize: 12,
                  color: 'var(--text-secondary)',
                }}
              >
                <span>
                  {t('silenceSummary', {
                    n: visibleItems.length,
                    sel: selectedVisibleItems.length,
                    sec: totalCutSec,
                  })}
                </span>
                <button
                  type="button"
                  className="btn"
                  style={{ height: 26, padding: '0 8px', fontSize: 11.5 }}
                  onClick={toggleAllVisible}
                >
                  {visibleItems.every((it) => selected.has(it.songCid)) ? t('unselectAll') : t('selectAll')}
                </button>
              </div>

              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 5,
                  maxHeight: 280,
                  overflowY: 'auto',
                  padding: '6px 8px',
                  borderRadius: 8,
                  background: 'rgba(7, 10, 16, 0.56)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                {visibleItems.map((it) => {
                  const isChecked = selected.has(it.songCid);
                  return (
                    <label
                      key={it.songCid}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 10,
                        padding: '6px 8px',
                        borderRadius: 6,
                        cursor: 'pointer',
                        background: isChecked ? 'rgba(255, 255, 255, 0.04)' : 'transparent',
                      }}
                    >
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, minWidth: 0, flex: 1 }}>
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => toggleItem(it.songCid)}
                          style={{ accentColor: 'var(--accent-cyan)', flexShrink: 0 }}
                        />
                        <span style={{ minWidth: 0, display: 'flex', flexDirection: 'column' }}>
                          <span
                            style={{
                              fontSize: 12.5,
                              fontWeight: 600,
                              color: 'var(--text-primary)',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {it.songName}
                          </span>
                          <span
                            style={{
                              fontSize: 11,
                              color: 'var(--text-muted)',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {it.albumName} · {it.format}
                          </span>
                        </span>
                      </span>

                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 6,
                          fontFamily: 'var(--font-mono)',
                          fontSize: 11.5,
                          flexShrink: 0,
                        }}
                      >
                        <span style={{ color: 'var(--text-muted)' }}>
                          {formatTime(it.totalDur)} → {formatTime(it.trimTo)}
                        </span>
                        <span className="mini-tag inst">-{it.cutSeconds.toFixed(1)}s</span>
                      </span>
                    </label>
                  );
                })}
              </div>
            </>
          )}
        </div>

        <div className="modal-footer">
          {phase === 'scanning' || phase === 'trimming' ? (
            <button type="button" className="btn danger" onClick={handleCancel}>
              {t('silenceStopBtn')}
            </button>
          ) : (
            <>
              <button type="button" className="btn" onClick={onClose}>
                {t('cancelBtn')}
              </button>
              {phase === 'ready' && selectedVisibleItems.length > 0 && (
                <button type="button" className="btn accent" onClick={handleTrim}>
                  <Scissors size={14} />
                  <span>{t('silenceExecBtn', { n: selectedVisibleItems.length })}</span>
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
