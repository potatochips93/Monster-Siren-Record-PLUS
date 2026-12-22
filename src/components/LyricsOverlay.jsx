import React, { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { ChevronDown } from 'lucide-react';

export default function LyricsOverlay({
  t,
  currentTrack,
  currentAlbum,
  lyricsLines,
  currentTime,
  isClosing,
  onSeek,
  onClose,
}) {
  const scrollRef = useRef(null);
  const activeLineRef = useRef(null);
  const didInitialScrollRef = useRef(false);

  const activeIndex = useMemo(() => {
    if (!lyricsLines.length) return -1;
    let idx = -1;
    for (let i = 0; i < lyricsLines.length; i++) {
      if (currentTime + 0.15 >= lyricsLines[i].time) {
        idx = i;
      } else {
        break;
      }
    }
    return idx;
  }, [lyricsLines, currentTime]);

  useEffect(() => {
    didInitialScrollRef.current = false;
  }, [currentTrack?.cid]);

  useLayoutEffect(() => {
    if (!activeLineRef.current || !scrollRef.current) return;
    if (!didInitialScrollRef.current) {
      activeLineRef.current.scrollIntoView({
        behavior: 'instant',
        block: 'center',
      });
      didInitialScrollRef.current = true;
    } else {
      activeLineRef.current.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
    }
  }, [activeIndex, lyricsLines.length]);

  if (!currentTrack) return null;

  return (
    <div className={`lyrics-overlay ${isClosing ? 'closing' : ''}`}>
      <div
        className="lyrics-bg"
        style={{ backgroundImage: `url(${currentAlbum?.coverUrl || ''})` }}
      />
      <button
        type="button"
        className="back-btn"
        style={{ position: 'absolute', top: 18, right: 24, zIndex: 5 }}
        onClick={onClose}
      >
        <ChevronDown size={15} />
        <span>{t('collapse')}</span>
      </button>

      <div className="lyrics-inner">
        <div className="lyrics-art-col">
          {currentAlbum?.coverUrl && (
            <img src={currentAlbum.coverUrl} alt={currentTrack.name} className="lyrics-cover" draggable={false} />
          )}
          <div>
            <h2 style={{ fontSize: 22, fontWeight: 700, marginBottom: 6 }}>
              {currentTrack.name}
            </h2>
            <p style={{ fontSize: 13.5, color: 'var(--text-secondary)' }}>
              {currentAlbum?.displayName || currentAlbum?.name || ''}
            </p>
            <p style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>
              {(currentTrack.artists || ['塞壬唱片-MSR']).join(' / ')}
            </p>
          </div>
        </div>

        <div ref={scrollRef} className="lyrics-scroll">
          {lyricsLines.length === 0 ? (
            <div style={{ color: 'var(--text-muted)', fontSize: 16 }}>
              {t('noLyrics')}
            </div>
          ) : (
            lyricsLines.map((line, i) => (
              <div
                key={`${line.time}-${i}`}
                ref={i === activeIndex ? activeLineRef : null}
                className={`lyric-line ${i === activeIndex ? 'active' : ''}`}
                onClick={() => onSeek(line.time)}
              >
                {line.text}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
