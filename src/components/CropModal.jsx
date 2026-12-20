import React, { useEffect, useRef, useState } from 'react';
import { createDefaultCrop } from '../core/imageProcessor.js';

function clamp(v, min, max) {
  return v < min ? min : (v > max ? max : v);
}

const ASPECT_OPTIONS = [
  { key: '0.8', value: 0.8, label: '4:5 Portrait' },
  { key: '0.75', value: 0.75, label: '3:4 Classic' },
  { key: '1', value: 1, label: '1:1 Square' },
  { key: 'original', value: 'original', label: 'Original' }
];

export function CropModal({ isOpen, sourceEl, initialCrop, onConfirm, onReplace, onCancel }) {
  const canvasRef = useRef(null);
  const dragRef = useRef({ active: false, lastX: 0, lastY: 0 });
  const frameRef = useRef({ w: 300, h: 300, dw: 300, dh: 300 });
  const [crop, setCrop] = useState(null);

  useEffect(() => {
    if (!isOpen || !sourceEl) return;
    const srcW = sourceEl.naturalWidth || sourceEl.width;
    const srcH = sourceEl.naturalHeight || sourceEl.height;
    setCrop(initialCrop ? { ...initialCrop } : createDefaultCrop(srcW, srcH, 0.8));
  }, [isOpen, sourceEl, initialCrop]);

  const computeAspectRatio = (nextCrop) => {
    const srcW = sourceEl.naturalWidth || sourceEl.width;
    const srcH = sourceEl.naturalHeight || sourceEl.height;
    const rotated = (nextCrop.rotation % 180) !== 0;
    const effW = rotated ? srcH : srcW;
    const effH = rotated ? srcW : srcH;
    return nextCrop.aspect === 'original'
      ? clamp(effW / effH, 0.55, 1.85)
      : clamp(Number(nextCrop.aspect) || 0.8, 0.55, 1.85);
  };

  const clampOffsets = (nextCrop, fw, fh) => {
    const srcW = sourceEl.naturalWidth || sourceEl.width;
    const srcH = sourceEl.naturalHeight || sourceEl.height;
    const rotated = (nextCrop.rotation % 180) !== 0;
    const effW = rotated ? srcH : srcW;
    const effH = rotated ? srcW : srcH;
    const coverScale = Math.max(fw / effW, fh / effH);
    const scale = coverScale * clamp(nextCrop.zoom, 1, 3.5);
    const dw = effW * scale;
    const dh = effH * scale;
    const maxX = Math.max(0, (dw - fw) * 0.5) / Math.max(1, dw);
    const maxY = Math.max(0, (dh - fh) * 0.5) / Math.max(1, dh);
    return {
      offsetX: clamp(nextCrop.offsetX, -maxX, maxX),
      offsetY: clamp(nextCrop.offsetY, -maxY, maxY),
      dw,
      dh
    };
  };

  useEffect(() => {
    if (!isOpen || !sourceEl || !crop || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    const size = Math.max(200, Math.round(rect.width || 380));
    const dpr = clamp(window.devicePixelRatio || 1, 1, 2);

    if (canvas.width !== size * dpr || canvas.height !== size * dpr) {
      canvas.width = size * dpr;
      canvas.height = size * dpr;
    }

    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#040404';
    ctx.fillRect(0, 0, size, size);

    const maxFrame = size * 0.84;
    const ratio = crop.aspectRatio;
    const fw = ratio >= 1 ? maxFrame : maxFrame * ratio;
    const fh = ratio >= 1 ? maxFrame / ratio : maxFrame;
    const fx = (size - fw) * 0.5;
    const fy = (size - fh) * 0.5;

    const srcW = sourceEl.naturalWidth || sourceEl.width;
    const srcH = sourceEl.naturalHeight || sourceEl.height;
    const rot = (((crop.rotation || 0) % 360) + 360) % 360;
    const rotated = rot === 90 || rot === 270;
    const effW = rotated ? srcH : srcW;
    const effH = rotated ? srcW : srcH;

    const coverScale = Math.max(fw / effW, fh / effH);
    const scale = coverScale * clamp(crop.zoom, 1, 3.5);
    const clamped = clampOffsets(crop, fw, fh);
    frameRef.current = { w: fw, h: fh, dw: clamped.dw, dh: clamped.dh };

    const tx = clamped.offsetX * clamped.dw;
    const ty = clamped.offsetY * clamped.dh;

    ctx.save();
    ctx.translate(size * 0.5 + tx, size * 0.5 + ty);
    ctx.rotate((rot * Math.PI) / 180);
    ctx.globalAlpha = 0.25;
    ctx.drawImage(sourceEl, -srcW * scale * 0.5, -srcH * scale * 0.5, srcW * scale, srcH * scale);
    ctx.restore();

    ctx.save();
    ctx.beginPath();
    ctx.rect(fx, fy, fw, fh);
    ctx.clip();
    ctx.filter = 'grayscale(100%) contrast(108%)';
    ctx.translate(size * 0.5 + tx, size * 0.5 + ty);
    ctx.rotate((rot * Math.PI) / 180);
    ctx.drawImage(sourceEl, -srcW * scale * 0.5, -srcH * scale * 0.5, srcW * scale, srcH * scale);
    ctx.restore();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.lineWidth = 1;
    for (let i = 1; i <= 2; i++) {
      ctx.beginPath();
      ctx.moveTo(fx + (fw * i) / 3, fy);
      ctx.lineTo(fx + (fw * i) / 3, fy + fh);
      ctx.moveTo(fx, fy + (fh * i) / 3);
      ctx.lineTo(fx + fw, fy + (fh * i) / 3);
      ctx.stroke();
    }

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(fx, fy, fw, fh);
  }, [isOpen, sourceEl, crop]);

  const handleAspect = (val) => {
    if (!crop || !sourceEl) return;
    const next = { ...crop, aspect: val, offsetX: 0, offsetY: 0 };
    next.aspectRatio = computeAspectRatio(next);
    setCrop(next);
  };

  const handleZoom = (nextZoom) => {
    if (!crop || !sourceEl) return;
    const clampedZoom = clamp(nextZoom, 1, 3.5);
    const next = { ...crop, zoom: clampedZoom };
    const off = clampOffsets(next, frameRef.current.w, frameRef.current.h);
    next.offsetX = off.offsetX;
    next.offsetY = off.offsetY;
    setCrop(next);
  };

  const handleRotate = () => {
    if (!crop || !sourceEl) return;
    const next = { ...crop, rotation: (crop.rotation + 90) % 360, offsetX: 0, offsetY: 0 };
    if (next.aspect === 'original') next.aspectRatio = computeAspectRatio(next);
    setCrop(next);
  };

  const handlePointerDown = (e) => {
    if (!crop) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = { active: true, lastX: e.clientX, lastY: e.clientY };
  };

  const handlePointerMove = (e) => {
    if (!dragRef.current.active || !crop) return;
    const dx = e.clientX - dragRef.current.lastX;
    const dy = e.clientY - dragRef.current.lastY;
    dragRef.current.lastX = e.clientX;
    dragRef.current.lastY = e.clientY;
    setCrop((prev) => {
      if (!prev) return prev;
      const next = {
        ...prev,
        offsetX: prev.offsetX + dx / Math.max(1, frameRef.current.dw),
        offsetY: prev.offsetY + dy / Math.max(1, frameRef.current.dh)
      };
      const off = clampOffsets(next, frameRef.current.w, frameRef.current.h);
      next.offsetX = off.offsetX;
      next.offsetY = off.offsetY;
      return next;
    });
  };

  const stopDrag = () => {
    dragRef.current.active = false;
  };

  if (!isOpen) return null;

  return (
    <div
      className="modal-backdrop is-open"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cropModalTitle"
      onClick={(e) => { if (e.target === e.currentTarget) onCancel(); }}
    >
      <div className="modal">
        <div className="modal__header">
          <div>
            <span className="eyebrow">PREPARE PHOTOGRAPH</span>
            <h2 className="modal__title" id="cropModalTitle">Crop &amp; Reposition</h2>
          </div>
          <button type="button" className="icon-btn" onClick={onCancel} aria-label="Close crop dialog">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        <div className="modal__body">
          <div className="crop-stage-wrap">
            <canvas
              ref={canvasRef}
              className="crop-canvas"
              aria-label="Interactive crop preview — drag to reposition photograph"
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={stopDrag}
              onPointerCancel={stopDrag}
              onWheel={(e) => {
                e.preventDefault();
                if (crop) handleZoom(crop.zoom + (e.deltaY < 0 ? 0.08 : -0.08));
              }}
            />
            <p className="crop-hint">Drag to reposition &middot; Scroll to zoom</p>
          </div>

          <div className="crop-controls">
            <div className="crop-aspect-row" role="radiogroup" aria-label="Crop aspect ratio">
              {ASPECT_OPTIONS.map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  className={`aspect-btn${crop && String(crop.aspect) === opt.key ? ' is-active' : ''}`}
                  onClick={() => handleAspect(opt.value)}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="slider-row">
              <div className="slider-row__head">
                <label className="control-label" htmlFor="cropZoomSlider">Zoom</label>
                <span className="slider-value">{(crop ? crop.zoom : 1).toFixed(2)}×</span>
              </div>
              <input
                type="range"
                id="cropZoomSlider"
                min={1}
                max={3.5}
                step={0.02}
                value={crop ? crop.zoom : 1}
                onChange={(e) => handleZoom(parseFloat(e.target.value))}
              />
            </div>

            <div className="crop-meta-actions">
              <button type="button" className="btn btn--ghost btn--sm" onClick={handleRotate}>Rotate 90°</button>
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={() => crop && setCrop({ ...crop, offsetX: 0, offsetY: 0 })}
              >
                Center Frame
              </button>
              <button type="button" className="btn btn--ghost btn--sm" onClick={onReplace}>Choose Another Photo</button>
            </div>

            <div className="crop-privacy-note">
              Processed 100% locally in your browser. Your photograph is converted to brightness values and never displayed behind the portrait or included in share links.
            </div>
          </div>
        </div>

        <div className="modal__footer">
          <button type="button" className="btn btn--ghost" onClick={onCancel}>Cancel</button>
          <button type="button" className="btn btn--primary" onClick={() => crop && onConfirm({ ...crop })}>
            Generate Portrait
          </button>
        </div>
      </div>
    </div>
  );
}
