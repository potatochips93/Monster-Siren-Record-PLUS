import React from 'react';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
  Repeat,
  Repeat1,
  Shuffle,
  AlignLeft,
  Disc3,
  ListEnd,
  Monitor,
  Lock,
  Unlock,
} from 'lucide-react';
import { formatTime } from '../utils/lrc';

const MODE_META = {
  sequence: { key: 'modeSequence', Icon: ListEnd },
  'loop-all': { key: 'modeLoopAll', Icon: Repeat },
  'loop-one': { key: 'modeLoopOne', Icon: Repeat1 },
  shuffle: { key: 'modeShuffle', Icon: Shuffle },
};

export default function PlayerBar({
  t,
  currentTrack,
  currentAlbum,
  localRecord,
  isPlaying,
  currentTime,
  duration,
  volume,
  muted,
  playMode,
  showLyrics,
  desktopLyricsEnabled,
  desktopLyricsLocked,
  onTogglePlay,
  onPrev,
  onNext,
  onSeek,
  onChangeVolume,
  onToggleMute,
  onCyclePlayMode,
  onToggleLyrics,
  onToggleDesktopLyrics,
  onToggleDesktopLyricsLock,
  onOpenCurrentAlbum,
}) {
  const modeInfo = MODE_META[playMode] || MODE_META.sequence;
  const ModeIcon = modeInfo.Icon;

  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;
  const displayVol = muted ? 0 : Math.round(volume * 100);

  const handleVolumeWheel = (e) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.05 : -0.05;
    const base = muted ? 0 : volume;
    const next = Math.round(Math.min(1, Math.max(0, base + delta)) * 100) / 100;
    onChangeVolume(next);
  };

  return (
    <footer className="player-bar">
      <div className="player-left">
        <button
          type="button"
          className="player-cover-btn"
          disabled={!currentTrack}
          onClick={onToggleLyrics}
          title={currentTrack ? t('toggleLyricsTip') : ''}
        >
          {currentAlbum?.coverUrl ? (
            <img src={currentAlbum.coverUrl} alt={currentTrack?.name || ''} draggable={false} />
          ) : (
            <div style={{ width: '100%', height: '100%', display: 'grid', placeItems: 'center', color: 'var(--text-muted)' }}>
              <Disc3 size={22} />
            </div>
          )}
        </button>

        <div className="player-track-meta">
          <div className="player-track-title">
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {currentTrack ? currentTrack.name : t('playerIdle')}
            </span>
            {localRecord?.format && (
              <span className="mini-tag lossless">{localRecord.format}</span>
            )}
          </div>
          <div
            className="player-track-album"
            onClick={() => currentAlbum && onOpenCurrentAlbum(currentAlbum)}
          >
            {currentAlbum ? currentAlbum.displayName || currentAlbum.name : 'Monster Siren Record PLUS'}
          </div>
        </div>
      </div>

      <div className="player-center">
        <div className="player-controls">
          <button
            type="button"
            className="icon-btn"
            style={{ color: playMode !== 'sequence' ? 'var(--accent-cyan)' : undefined }}
            title={t('playModeTip', { mode: t(modeInfo.key) })}
            onClick={onCyclePlayMode}
          >
            <ModeIcon size={16} />
          </button>

          <button
            type="button"
            className="icon-btn"
            disabled={!currentTrack}
            title={t('prevTrack')}
            onClick={onPrev}
          >
            <SkipBack size={18} fill="currentColor" />
          </button>

          <button
            type="button"
            className="play-main-btn"
            disabled={!currentTrack}
            title={isPlaying ? `${t('pause')} (Space)` : `${t('play')} (Space)`}
            onClick={onTogglePlay}
          >
            {isPlaying ? (
              <Pause size={18} fill="currentColor" />
            ) : (
              <Play size={18} fill="currentColor" style={{ marginLeft: 2 }} />
            )}
          </button>

          <button
            type="button"
            className="icon-btn"
            disabled={!currentTrack}
            title={t('nextTrack')}
            onClick={onNext}
          >
            <SkipForward size={18} fill="currentColor" />
          </button>

          <button
            type="button"
            className="icon-btn"
            disabled={!currentTrack}
            style={{ color: showLyrics ? 'var(--accent-cyan)' : undefined }}
            title={t('toggleLyricsTip')}
            onClick={onToggleLyrics}
          >
            <AlignLeft size={16} />
          </button>
        </div>

        <div className="player-progress-row">
          <span className="time-label">{formatTime(currentTime)}</span>
          <input
            type="range"
            min={0}
            max={duration || 1}
            step={0.1}
            value={Math.min(currentTime, duration || 1)}
            disabled={!currentTrack}
            onChange={(e) => onSeek(Number(e.target.value))}
            className="seek-slider"
            style={{
              background: `linear-gradient(to right, var(--accent-cyan) ${progressPct}%, rgba(255,255,255,0.12) ${progressPct}%)`,
            }}
          />
          <span className="time-label">{formatTime(duration)}</span>
        </div>
      </div>

      <div className="player-right">
        {desktopLyricsEnabled && (
          <button
            type="button"
            className="icon-btn"
            style={{ color: desktopLyricsLocked ? 'var(--accent-amber)' : 'var(--text-secondary)' }}
            title={desktopLyricsLocked ? t('desktopLyricsUnlockTip') : t('desktopLyricsLockTip')}
            onClick={onToggleDesktopLyricsLock}
          >
            {desktopLyricsLocked ? <Lock size={14} /> : <Unlock size={14} />}
          </button>
        )}

        <button
          type="button"
          className="icon-btn"
          style={{ color: desktopLyricsEnabled ? 'var(--accent-cyan)' : undefined }}
          title={t('desktopLyricsTip')}
          onClick={onToggleDesktopLyrics}
        >
          <Monitor size={15} />
        </button>

        <div
          className="volume-box"
          onWheel={handleVolumeWheel}
          title={t('volumeWheelTip')}
        >
          <button
            type="button"
            className="icon-btn"
            style={{ width: 26, height: 26 }}
            title={muted ? t('unmute') : t('mute')}
            onClick={onToggleMute}
          >
            {muted || volume === 0 ? <VolumeX size={16} /> : <Volume2 size={16} />}
          </button>
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={muted ? 0 : volume}
            onChange={(e) => onChangeVolume(Number(e.target.value))}
            className="volume-slider"
          />
          <span className="volume-pct">{displayVol}%</span>
        </div>
      </div>
    </footer>
  );
}
