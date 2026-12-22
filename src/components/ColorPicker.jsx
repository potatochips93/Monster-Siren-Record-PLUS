import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { hexToHsv, hexToRgb, hsvToHex, isValidHexColor, rgbToHex } from '../utils/lrc';

const PRESET_SWATCHES = [
  '#0099db',
  '#ff5a9e',
  '#ffffff',
  '#630606',
  '#966ec3',
  '#abff57',
  '#22d3ee',
  '#f59e0b',
  '#10b981',
];

export default function DarkColorPicker({ value, onChange }) {
  const safeHex = isValidHexColor(value) ? value.toLowerCase() : '#22d3ee';
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState({ left: 0, top: 0 });
  const [hsv, setHsv] = useState(() => hexToHsv(safeHex));
  const [hexDraft, setHexDraft] = useState(safeHex);

  const btnRef = useRef(null);
  const popRef = useRef(null);
  const svRef = useRef(null);
  const hueRef = useRef(null);
  const draggingRef = useRef(null);

  useEffect(() => {
    setHexDraft(safeHex);
    setHsv(hexToHsv(safeHex));
  }, [safeHex]);

  const openPopover = () => {
    if (open) {
      setOpen(false);
      return;
    }
    const rect = btnRef.current?.getBoundingClientRect();
    if (rect) {
      const popW = 248;
      const popH = 264;
      let left = rect.left;
      if (left + popW > window.innerWidth - 14) {
        left = window.innerWidth - popW - 14;
      }
      left = Math.max(14, left);

      let top = rect.bottom + 8;
      if (top + popH > window.innerHeight - 14) {
        top = Math.max(14, rect.top - popH - 8);
      }
      setPos({ left, top });
    }
    setOpen(true);
  };

  useEffect(() => {
    if (!open) return;
    const onDown = (e) => {
      if (
        popRef.current?.contains(e.target) ||
        btnRef.current?.contains(e.target)
      ) {
        return;
      }
      setOpen(false);
    };
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
      }
    };
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey, true);
    };
  }, [open]);

  const commitHsv = (nextHsv) => {
    setHsv(nextHsv);
    const nextHex = hsvToHex(nextHsv.h, nextHsv.s, nextHsv.v);
    setHexDraft(nextHex);
    onChange(nextHex);
  };

  const updateFromSV = (clientX, clientY) => {
    const el = svRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const s = Math.max(0, Math.min(1, (clientX - r.left) / r.width));
    const v = Math.max(0, Math.min(1, 1 - (clientY - r.top) / r.height));
    commitHsv({ ...hsv, s, v });
  };

  const updateFromHue = (clientX) => {
    const el = hueRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const h = Math.max(0, Math.min(359.9, ((clientX - r.left) / r.width) * 360));
    commitHsv({ ...hsv, h });
  };

  useEffect(() => {
    if (!open) return;
    const onMove = (e) => {
      if (draggingRef.current === 'sv') {
        updateFromSV(e.clientX, e.clientY);
      } else if (draggingRef.current === 'hue') {
        updateFromHue(e.clientX);
      }
    };
    const onUp = () => {
      draggingRef.current = null;
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  });

  const rgb = hexToRgb(safeHex);
  const pureHueHex = hsvToHex(hsv.h, 1, 1);

  const handleRgbChange = (channel, val) => {
    const num = Math.max(0, Math.min(255, parseInt(val || '0', 10) || 0));
    const next = { ...rgb, [channel]: num };
    const nextHex = rgbToHex(next.r, next.g, next.b);
    setHexDraft(nextHex);
    setHsv(hexToHsv(nextHex));
    onChange(nextHex);
  };

  return (
    <>
      <div className="color-inputs">
        <button
          ref={btnRef}
          type="button"
          className="color-swatch-btn"
          style={{ background: safeHex }}
          onClick={openPopover}
          title="開啟深色調色盤"
        />
        <input
          type="text"
          className="hex-input"
          maxLength={7}
          value={hexDraft}
          onChange={(e) => {
            let v = e.target.value.trim();
            if (v && !v.startsWith('#')) v = '#' + v;
            setHexDraft(v);
            if (isValidHexColor(v)) {
              const lc = v.toLowerCase();
              setHsv(hexToHsv(lc));
              onChange(lc);
            }
          }}
          onBlur={() => {
            if (!isValidHexColor(hexDraft)) setHexDraft(safeHex);
          }}
        />
      </div>

      {open &&
        createPortal(
          <div
            ref={popRef}
            className="dark-color-popover"
            style={{ left: pos.left, top: pos.top }}
            onMouseDown={(e) => e.stopPropagation()}
          >
            {/* 2D Saturation / Value Canvas */}
            <div
              ref={svRef}
              className="dcp-sv-box"
              style={{ backgroundColor: pureHueHex }}
              onMouseDown={(e) => {
                draggingRef.current = 'sv';
                updateFromSV(e.clientX, e.clientY);
              }}
            >
              <div className="dcp-sv-white" />
              <div className="dcp-sv-black" />
              <div
                className="dcp-sv-thumb"
                style={{
                  left: `${hsv.s * 100}%`,
                  top: `${(1 - hsv.v) * 100}%`,
                  background: safeHex,
                }}
              />
            </div>

            {/* Hue Rainbow Bar */}
            <div
              ref={hueRef}
              className="dcp-hue-bar"
              onMouseDown={(e) => {
                draggingRef.current = 'hue';
                updateFromHue(e.clientX);
              }}
            >
              <div
                className="dcp-hue-thumb"
                style={{ left: `${(hsv.h / 360) * 100}%` }}
              />
            </div>

            {/* RGB Inputs */}
            <div className="dcp-rgb-row">
              {(['r', 'g', 'b']).map((ch) => (
                <label key={ch} className="dcp-rgb-field">
                  <input
                    type="number"
                    min={0}
                    max={255}
                    value={rgb[ch]}
                    onChange={(e) => handleRgbChange(ch, e.target.value)}
                  />
                  <span>{ch.toUpperCase()}</span>
                </label>
              ))}
            </div>

            {/* Quick Presets */}
            <div className="dcp-presets">
              {PRESET_SWATCHES.map((sw) => (
                <button
                  key={sw}
                  type="button"
                  className={`dcp-preset-dot ${safeHex === sw ? 'active' : ''}`}
                  style={{ background: sw }}
                  onClick={() => {
                    setHsv(hexToHsv(sw));
                    setHexDraft(sw);
                    onChange(sw);
                  }}
                  title={sw.toUpperCase()}
                />
              ))}
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
