/**
 * High-DPI Interactive Canvas Renderer (ES Module)
 * Supports overview tile caching, live vector zoom-in, dirty-tile hover glow & repulsion,
 * cursor-anchored wheel/pinch zoom, pan inertia, and demand-driven requestAnimationFrame.
 */
import { drawWord, TILE_SIZE } from './typographyEngine.js';

function clamp(v, min, max) {
  return v < min ? min : (v > max ? max : v);
}

export class PortraitCanvasRenderer {
  constructor(canvas, callbacks = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.callbacks = callbacks;

    this.portrait = null;
    this.tileCanvases = [];
    this.tileBakedLift = -1;

    this.viewW = 1;
    this.viewH = 1;
    this.dpr = 1;

    this.camX = 0;
    this.camY = 0;
    this.scale = 1;
    this.targetCamX = 0;
    this.targetCamY = 0;
    this.targetScale = 1;
    this.fitScale = 1;
    this.closeUpScale = 1;
    this.minScale = 0.1;
    this.maxScale = 5;

    this.isDragging = false;
    this.dragMoved = false;
    this.lastPointerX = 0;
    this.lastPointerY = 0;
    this.panVelX = 0;
    this.panVelY = 0;
    this.lastDragTime = 0;

    this.activePointers = new Map();
    this.lastPinchDist = 0;

    this.hoverEnabled = true;
    this.pointerActive = false;
    this.pointerScreenX = -9999;
    this.pointerScreenY = -9999;
    this.hoveredWordId = -1;
    this.wordStates = new Map();

    this.rafId = 0;
    this.lastFrameTime = 0;
    this.destroyed = false;
    this.cameraAnimLerp = 0.14;

    this._dirtyTiles = new Set();
    this._seenWords = new Set();
    this._glowList = [];

    this._bindEvents();
    this._updateCanvasSize();
  }

  _bindEvents() {
    this._onResize = () => {
      this._updateCanvasSize();
      this._recomputeScaleBounds();
      this._clampTargets();
      this.requestRender();
    };

    if (typeof ResizeObserver !== 'undefined') {
      this._resizeObserver = new ResizeObserver(this._onResize);
      this._resizeObserver.observe(this.canvas.parentElement || this.canvas);
    } else {
      window.addEventListener('resize', this._onResize);
    }

    this._onWheel = (e) => this._handleWheel(e);
    this._onDown = (e) => this._handlePointerDown(e);
    this._onMove = (e) => this._handlePointerMove(e);
    this._onUp = (e) => this._handlePointerUp(e);
    this._onLeave = () => this._handlePointerLeave();
    this._onDbl = (e) => this._handleDoubleClick(e);

    this.canvas.addEventListener('wheel', this._onWheel, { passive: false });
    this.canvas.addEventListener('pointerdown', this._onDown);
    this.canvas.addEventListener('pointermove', this._onMove);
    this.canvas.addEventListener('pointerup', this._onUp);
    this.canvas.addEventListener('pointercancel', this._onUp);
    this.canvas.addEventListener('pointerleave', this._onLeave);
    this.canvas.addEventListener('dblclick', this._onDbl);
  }

  _updateCanvasSize() {
    const rect = this.canvas.getBoundingClientRect();
    this.viewW = Math.max(1, rect.width || window.innerWidth);
    this.viewH = Math.max(1, rect.height || window.innerHeight);
    this.dpr = clamp(window.devicePixelRatio || 1, 1, 2.25);

    const targetW = Math.round(this.viewW * this.dpr);
    const targetH = Math.round(this.viewH * this.dpr);
    if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
      this.canvas.width = targetW;
      this.canvas.height = targetH;
    }
  }

  _recomputeScaleBounds() {
    if (!this.portrait) return;
    const padX = this.viewW > 760 ? 0.90 : 0.94;
    const padY = this.viewH > 700 ? 0.84 : 0.88;
    this.fitScale = Math.min(
      (this.viewW * padX) / this.portrait.worldW,
      (this.viewH * padY) / this.portrait.worldH
    );
    const desiredCloseUp = 14.5 / Math.max(4, this.portrait.baseFontSize);
    this.closeUpScale = clamp(desiredCloseUp, this.fitScale * 3.0, this.fitScale * 7.5);
    this.minScale = this.fitScale * 0.55;
    this.maxScale = Math.max(this.closeUpScale * 2.8, 48 / Math.max(4, this.portrait.baseFontSize));
  }

  setPortrait(portrait, viewMode = 'closeup') {
    this.portrait = portrait;
    this.wordStates.clear();
    this.hoveredWordId = -1;
    this.tileCanvases = new Array(portrait.tileCols * portrait.tileRows).fill(null);
    this.tileBakedLift = -1;

    this._updateCanvasSize();
    this._recomputeScaleBounds();

    if (viewMode === 'closeup') {
      this.camX = portrait.worldW * 0.5;
      this.camY = portrait.worldH * 0.42;
      this.scale = this.closeUpScale;
      this.targetCamX = this.camX;
      this.targetCamY = this.camY;
      this.targetScale = this.scale;
    } else if (viewMode === 'preserve') {
      this._clampTargets();
    } else {
      this.camX = portrait.worldW * 0.5;
      this.camY = portrait.worldH * 0.5;
      this.scale = this.fitScale;
      this.targetCamX = this.camX;
      this.targetCamY = this.camY;
      this.targetScale = this.scale;
    }

    this._emitCameraChange();
    this.requestRender();
  }

  clearPortrait() {
    this.portrait = null;
    this.tileCanvases = [];
    this.wordStates.clear();
    this.requestRender();
  }

  setHoverEnabled(enabled) {
    this.hoverEnabled = !!enabled;
    if (!enabled) {
      this.hoveredWordId = -1;
      for (const st of this.wordStates.values()) {
        st.tx = 0; st.ty = 0; st.tGlow = 0;
      }
      this.requestRender();
    }
  }

  zoomToFullFace(instant = false) {
    if (!this.portrait) return;
    this.targetCamX = this.portrait.worldW * 0.5;
    this.targetCamY = this.portrait.worldH * 0.5;
    this.targetScale = this.fitScale;
    this.cameraAnimLerp = 0.095;
    if (instant) {
      this.camX = this.targetCamX;
      this.camY = this.targetCamY;
      this.scale = this.targetScale;
    }
    this.requestRender();
  }

  zoomToCloseUp(instant = false) {
    if (!this.portrait) return;
    this.targetCamX = this.portrait.worldW * 0.5;
    this.targetCamY = this.portrait.worldH * 0.42;
    this.targetScale = this.closeUpScale;
    this.cameraAnimLerp = 0.105;
    if (instant) {
      this.camX = this.targetCamX;
      this.camY = this.targetCamY;
      this.scale = this.targetScale;
    }
    this.requestRender();
  }

  resetView() {
    this.zoomToFullFace(false);
  }

  toggleZoomPreset() {
    if (this.targetScale / Math.max(0.001, this.fitScale) > 1.7) this.zoomToFullFace(false);
    else this.zoomToCloseUp(false);
  }

  zoomBy(factor, anchorScreenX, anchorScreenY) {
    if (!this.portrait) return;
    const sx = anchorScreenX !== undefined ? anchorScreenX : this.viewW * 0.5;
    const sy = anchorScreenY !== undefined ? anchorScreenY : this.viewH * 0.5;
    const worldX = this.targetCamX + (sx - this.viewW * 0.5) / this.targetScale;
    const worldY = this.targetCamY + (sy - this.viewH * 0.5) / this.targetScale;
    const nextScale = clamp(this.targetScale * factor, this.minScale, this.maxScale);
    this.targetScale = nextScale;
    this.targetCamX = worldX - (sx - this.viewW * 0.5) / nextScale;
    this.targetCamY = worldY - (sy - this.viewH * 0.5) / nextScale;
    this.cameraAnimLerp = 0.18;
    this._clampTargets();
    this.requestRender();
  }

  getZoomRatio() {
    return this.fitScale > 0 ? this.scale / this.fitScale : 1;
  }

  _clampTargets() {
    if (!this.portrait) return;
    const marginX = this.portrait.worldW * 0.42;
    const marginY = this.portrait.worldH * 0.42;
    this.targetCamX = clamp(this.targetCamX, -marginX + this.portrait.worldW * 0.38, this.portrait.worldW + marginX - this.portrait.worldW * 0.38);
    this.targetCamY = clamp(this.targetCamY, -marginY + this.portrait.worldH * 0.38, this.portrait.worldH + marginY - this.portrait.worldH * 0.38);
  }

  _screenToWorld(sx, sy) {
    return {
      x: this.camX + (sx - this.viewW * 0.5) / this.scale,
      y: this.camY + (sy - this.viewH * 0.5) / this.scale
    };
  }

  _handleWheel(e) {
    if (!this.portrait) return;
    e.preventDefault();
    const rect = this.canvas.getBoundingClientRect();
    let dy = e.deltaY;
    if (e.deltaMode === 1) dy *= 32;
    else if (e.deltaMode === 2) dy *= 400;
    this.zoomBy(Math.exp(-clamp(dy, -260, 260) * 0.0022), e.clientX - rect.left, e.clientY - rect.top);
  }

  _handlePointerDown(e) {
    if (!this.portrait) return;
    this.canvas.setPointerCapture(e.pointerId);
    const rect = this.canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    this.activePointers.set(e.pointerId, { x: sx, y: sy });

    if (this.activePointers.size === 1) {
      this.isDragging = true;
      this.dragMoved = false;
      this.lastPointerX = sx;
      this.lastPointerY = sy;
      this.panVelX = 0;
      this.panVelY = 0;
      this.lastDragTime = performance.now();
      this.canvas.classList.add('is-dragging');
    } else if (this.activePointers.size === 2) {
      this.isDragging = false;
      this.lastPinchDist = this._computePinchDist();
    }
  }

  _handlePointerMove(e) {
    if (!this.portrait) return;
    const rect = this.canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    this.pointerActive = true;
    this.pointerScreenX = sx;
    this.pointerScreenY = sy;

    if (this.activePointers.has(e.pointerId)) {
      this.activePointers.set(e.pointerId, { x: sx, y: sy });
    }

    if (this.activePointers.size === 2) {
      const dist = this._computePinchDist();
      if (this.lastPinchDist > 8 && dist > 8) {
        const pts = Array.from(this.activePointers.values());
        this.zoomBy(dist / this.lastPinchDist, (pts[0].x + pts[1].x) * 0.5, (pts[0].y + pts[1].y) * 0.5);
      }
      this.lastPinchDist = dist;
      return;
    }

    if (this.isDragging) {
      const dx = sx - this.lastPointerX;
      const dy = sy - this.lastPointerY;
      if (Math.abs(dx) + Math.abs(dy) > 2) this.dragMoved = true;

      this.targetCamX -= dx / this.scale;
      this.targetCamY -= dy / this.scale;
      this.camX = this.targetCamX;
      this.camY = this.targetCamY;
      this._clampTargets();

      const now = performance.now();
      const dt = Math.max(8, now - this.lastDragTime);
      this.panVelX = (-dx / this.scale) / dt;
      this.panVelY = (-dy / this.scale) / dt;
      this.lastDragTime = now;
      this.lastPointerX = sx;
      this.lastPointerY = sy;
      this._emitCameraChange();
    }
    this.requestRender();
  }

  _handlePointerUp(e) {
    this.activePointers.delete(e.pointerId);
    if (this.activePointers.size < 2) this.lastPinchDist = 0;
    if (this.isDragging && this.activePointers.size === 0) {
      this.isDragging = false;
      this.canvas.classList.remove('is-dragging');
      if (this.dragMoved && performance.now() - this.lastDragTime < 80) {
        this.targetCamX += clamp(this.panVelX * 140, -500, 500);
        this.targetCamY += clamp(this.panVelY * 140, -500, 500);
        this.cameraAnimLerp = 0.14;
        this._clampTargets();
      }
      this.requestRender();
    }
  }

  _handlePointerLeave() {
    this.pointerActive = false;
    this.hoveredWordId = -1;
    for (const st of this.wordStates.values()) {
      st.tx = 0; st.ty = 0; st.tGlow = 0;
    }
    if (this.callbacks.onHoverWord) this.callbacks.onHoverWord(null);
    this.requestRender();
  }

  _handleDoubleClick(e) {
    if (!this.portrait) return;
    const rect = this.canvas.getBoundingClientRect();
    if (this.targetScale / Math.max(0.001, this.fitScale) > 1.75) {
      this.zoomToFullFace(false);
    } else {
      const wp = this._screenToWorld(e.clientX - rect.left, e.clientY - rect.top);
      this.targetCamX = wp.x;
      this.targetCamY = wp.y;
      this.targetScale = this.closeUpScale;
      this.cameraAnimLerp = 0.11;
      this._clampTargets();
      this.requestRender();
    }
  }

  _computePinchDist() {
    const pts = Array.from(this.activePointers.values());
    return pts.length < 2 ? 0 : Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
  }

  _computeReadabilityLift() {
    const ratio = this.getZoomRatio();
    if (ratio <= 1.65) return 0;
    const t = clamp((ratio - 1.65) / 3.8, 0, 1);
    return t * t * (3 - 2 * t) * 0.88;
  }

  _updateHoverTargets() {
    for (const st of this.wordStates.values()) {
      st.tx = 0; st.ty = 0; st.tGlow = 0;
    }

    if (!this.hoverEnabled || !this.pointerActive || this.isDragging || !this.portrait) {
      if (this.hoveredWordId !== -1) {
        this.hoveredWordId = -1;
        if (this.callbacks.onHoverWord) this.callbacks.onHoverWord(null);
      }
      return;
    }

    const wp = this._screenToWorld(this.pointerScreenX, this.pointerScreenY);
    const { tileCols, tileRows, tiles, words, worldW, worldH } = this.portrait;
    if (wp.x < -120 || wp.x > worldW + 120 || wp.y < -120 || wp.y > worldH + 120) {
      if (this.hoveredWordId !== -1) {
        this.hoveredWordId = -1;
        if (this.callbacks.onHoverWord) this.callbacks.onHoverWord(null);
      }
      return;
    }

    const radiusWorld = clamp(92 / this.scale, 46, 210);
    const radiusSq = radiusWorld * radiusWorld;
    const maxPush = clamp(12 / this.scale, 4, 24);

    const minC = clamp(Math.floor((wp.x - radiusWorld) / TILE_SIZE), 0, tileCols - 1);
    const maxC = clamp(Math.floor((wp.x + radiusWorld) / TILE_SIZE), 0, tileCols - 1);
    const minR = clamp(Math.floor((wp.y - radiusWorld) / TILE_SIZE), 0, tileRows - 1);
    const maxR = clamp(Math.floor((wp.y + radiusWorld) / TILE_SIZE), 0, tileRows - 1);

    let bestWordId = -1;
    let bestDist = Infinity;
    const visited = this._seenWords;
    visited.clear();

    for (let r = minR; r <= maxR; r++) {
      for (let c = minC; c <= maxC; c++) {
        const list = tiles[r * tileCols + c];
        for (let i = 0; i < list.length; i++) {
          const wid = list[i];
          if (visited.has(wid)) continue;
          visited.add(wid);

          const wd = words[wid];
          const dx = wd.cx - wp.x;
          const dy = wd.cy - wp.y;
          const distSq = dx * dx + dy * dy;

          const hitPad = Math.max(4, wd.fs * 0.45);
          if (wp.x >= wd.x - hitPad && wp.x <= wd.x + wd.w + hitPad && wp.y >= wd.y - wd.fs - hitPad && wp.y <= wd.y + hitPad) {
            const d = Math.sqrt(distSq);
            if (d < bestDist) { bestDist = d; bestWordId = wid; }
          }

          if (distSq < radiusSq) {
            const dist = Math.sqrt(distSq) || 0.001;
            const smooth = (1 - dist / radiusWorld) ** 2;
            let st = this.wordStates.get(wid);
            if (!st) {
              st = { ox: 0, oy: 0, tx: 0, ty: 0, glow: 0, tGlow: 0 };
              this.wordStates.set(wid, st);
            }
            const push = smooth * maxPush;
            st.tx = (dx / dist) * push;
            st.ty = (dy / dist) * push;
            st.tGlow = Math.max(st.tGlow, smooth * 0.78);
          }
        }
      }
    }

    if (bestWordId !== -1) {
      let st = this.wordStates.get(bestWordId);
      if (!st) {
        st = { ox: 0, oy: 0, tx: 0, ty: 0, glow: 0, tGlow: 0 };
        this.wordStates.set(bestWordId, st);
      }
      st.tx *= 0.14;
      st.ty *= 0.14;
      st.tGlow = 1.0;
    }

    if (bestWordId !== this.hoveredWordId) {
      this.hoveredWordId = bestWordId;
      if (this.callbacks.onHoverWord) {
        this.callbacks.onHoverWord(bestWordId !== -1 ? words[bestWordId] : null);
      }
    }
  }

  _stepWordSprings(dtFactor) {
    const k = 1 - Math.pow(1 - 0.22, dtFactor);
    const gK = 1 - Math.pow(1 - 0.26, dtFactor);
    let animating = false;
    for (const [wid, st] of this.wordStates) {
      st.ox += (st.tx - st.ox) * k;
      st.oy += (st.ty - st.oy) * k;
      st.glow += (st.tGlow - st.glow) * gK;
      if (Math.abs(st.ox) < 0.05 && Math.abs(st.oy) < 0.05 && Math.abs(st.tx) < 0.05 && Math.abs(st.ty) < 0.05 && st.glow < 0.015 && st.tGlow < 0.015) {
        this.wordStates.delete(wid);
      } else {
        animating = true;
      }
    }
    return animating;
  }

  _getTileCanvas(col, row, liftBucket) {
    const { tileCols, tiles, words, worldW, worldH } = this.portrait;
    const idx = row * tileCols + col;
    let tc = this.tileCanvases[idx];
    if (tc) return tc;

    const x0 = col * TILE_SIZE;
    const y0 = row * TILE_SIZE;
    const tw = Math.min(TILE_SIZE, worldW - x0);
    const th = Math.min(TILE_SIZE, worldH - y0);

    tc = document.createElement('canvas');
    tc.width = tw;
    tc.height = th;
    const tctx = tc.getContext('2d', { alpha: false });
    tctx.fillStyle = '#030303';
    tctx.fillRect(0, 0, tw, th);
    tctx.textBaseline = 'alphabetic';
    tctx.textAlign = 'left';

    const list = tiles[idx];
    for (let i = 0; i < list.length; i++) drawWord(tctx, words[list[i]], -x0, -y0, liftBucket, 0, 1);

    this.tileCanvases[idx] = tc;
    return tc;
  }

  requestRender() {
    if (this.destroyed || this.rafId) return;
    this.lastFrameTime = performance.now();
    this.rafId = requestAnimationFrame((now) => this._frame(now));
  }

  _frame(now) {
    this.rafId = 0;
    if (this.destroyed) return;
    const dtFactor = clamp(now - this.lastFrameTime, 4, 48) / 16.667;
    this.lastFrameTime = now;

    let keepRunning = false;
    const camLerp = 1 - Math.pow(1 - this.cameraAnimLerp, dtFactor);
    const dScale = this.targetScale - this.scale;
    const dCamX = this.targetCamX - this.camX;
    const dCamY = this.targetCamY - this.camY;

    if (Math.abs(dScale) > 0.0003 || Math.abs(dCamX) > 0.15 || Math.abs(dCamY) > 0.15) {
      this.scale += dScale * camLerp;
      this.camX += dCamX * camLerp;
      this.camY += dCamY * camLerp;
      this._emitCameraChange();
      keepRunning = true;
    } else {
      this.scale = this.targetScale;
      this.camX = this.targetCamX;
      this.camY = this.targetCamY;
    }

    this._updateHoverTargets();
    if (this._stepWordSprings(dtFactor)) keepRunning = true;
    this._render();
    if (keepRunning) this.rafId = requestAnimationFrame((t) => this._frame(t));
  }

  _emitCameraChange() {
    if (this.callbacks.onCameraChange) {
      this.callbacks.onCameraChange({ scale: this.scale, fitScale: this.fitScale, zoomRatio: this.getZoomRatio() });
    }
  }

  _render() {
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.fillStyle = '#030303';
    ctx.fillRect(0, 0, this.viewW, this.viewH);
    if (!this.portrait) return;

    const { worldW, worldH, tileCols, tileRows, tiles, words } = this.portrait;
    const s = this.scale;
    const lift = this._computeReadabilityLift();

    const visLeft = Math.max(0, this.camX - (this.viewW * 0.5) / s);
    const visTop = Math.max(0, this.camY - (this.viewH * 0.5) / s);
    const visRight = Math.min(worldW, this.camX + (this.viewW * 0.5) / s);
    const visBottom = Math.min(worldH, this.camY + (this.viewH * 0.5) / s);
    if (visRight <= visLeft || visBottom <= visTop) return;

    const minC = clamp(Math.floor(visLeft / TILE_SIZE), 0, tileCols - 1);
    const maxC = clamp(Math.floor(visRight / TILE_SIZE), 0, tileCols - 1);
    const minR = clamp(Math.floor(visTop / TILE_SIZE), 0, tileRows - 1);
    const maxR = clamp(Math.floor(visBottom / TILE_SIZE), 0, tileRows - 1);

    ctx.save();
    ctx.translate(this.viewW * 0.5 - this.camX * s, this.viewH * 0.5 - this.camY * s);
    const glowList = this._glowList;
    glowList.length = 0;

    if (s * this.dpr > 1.18) {
      const visited = this._seenWords;
      visited.clear();
      ctx.textBaseline = 'alphabetic';
      ctx.textAlign = 'left';
      ctx.scale(s, s);
      for (let r = minR; r <= maxR; r++) {
        for (let c = minC; c <= maxC; c++) {
          const list = tiles[r * tileCols + c];
          for (let i = 0; i < list.length; i++) {
            const wid = list[i];
            if (visited.has(wid)) continue;
            visited.add(wid);
            const wd = words[wid];
            if (wd.x + wd.w < visLeft - 40 || wd.x > visRight + 40 || wd.y < visTop - 40 || wd.y - wd.fs > visBottom + 40) continue;
            const st = this.wordStates.get(wid);
            if (st && st.glow > 0.08) glowList.push({ wd, st });
            else drawWord(ctx, wd, st ? st.ox : 0, st ? st.oy : 0, lift, 0, 1);
          }
        }
      }
      for (let i = 0; i < glowList.length; i++) {
        const item = glowList[i];
        drawWord(ctx, item.wd, item.st.ox, item.st.oy, lift, item.st.glow, 1);
      }
    } else {
      const liftBucket = Math.round(lift * 10) / 10;
      if (Math.abs(liftBucket - this.tileBakedLift) > 0.001) {
        this.tileCanvases.fill(null);
        this.tileBakedLift = liftBucket;
      }

      const dirty = this._dirtyTiles;
      dirty.clear();
      if (this.wordStates.size > 0) {
        for (const wid of this.wordStates.keys()) {
          const wd = words[wid];
          const pad = Math.max(44, Math.round(wd.fs * 2.2) + 26);
          const c0 = clamp(Math.floor((wd.x - pad) / TILE_SIZE), 0, tileCols - 1);
          const c1 = clamp(Math.floor((wd.x + wd.w + pad) / TILE_SIZE), 0, tileCols - 1);
          const r0 = clamp(Math.floor((wd.y - wd.fs - pad) / TILE_SIZE), 0, tileRows - 1);
          const r1 = clamp(Math.floor((wd.y + pad) / TILE_SIZE), 0, tileRows - 1);
          for (let rr = r0; rr <= r1; rr++) for (let cc = c0; cc <= c1; cc++) dirty.add(rr * tileCols + cc);
        }
      }

      for (let r = minR; r <= maxR; r++) {
        for (let c = minC; c <= maxC; c++) {
          const idx = r * tileCols + c;
          if (!dirty.has(idx)) {
            const tile = this._getTileCanvas(c, r, liftBucket);
            ctx.drawImage(tile, c * TILE_SIZE * s, r * TILE_SIZE * s, Math.min(TILE_SIZE, worldW - c * TILE_SIZE) * s, Math.min(TILE_SIZE, worldH - r * TILE_SIZE) * s);
          }
        }
      }

      if (dirty.size > 0) {
        ctx.save();
        ctx.scale(s, s);
        ctx.textBaseline = 'alphabetic';
        ctx.textAlign = 'left';
        for (const idx of dirty) {
          const r = Math.floor(idx / tileCols);
          const c = idx % tileCols;
          if (r < minR || r > maxR || c < minC || c > maxC) continue;
          const x0 = c * TILE_SIZE;
          const y0 = r * TILE_SIZE;
          ctx.save();
          ctx.beginPath();
          ctx.rect(x0, y0, Math.min(TILE_SIZE, worldW - x0), Math.min(TILE_SIZE, worldH - y0));
          ctx.clip();
          ctx.fillStyle = '#030303';
          ctx.fillRect(x0, y0, Math.min(TILE_SIZE, worldW - x0), Math.min(TILE_SIZE, worldH - y0));
          const list = tiles[idx];
          for (let i = 0; i < list.length; i++) {
            const wid = list[i];
            const wd = words[wid];
            const st = this.wordStates.get(wid);
            if (st && st.glow > 0.08) glowList.push({ wd, st });
            else drawWord(ctx, wd, st ? st.ox : 0, st ? st.oy : 0, liftBucket, 0, 1);
          }
          ctx.restore();
        }
        const seenGlow = this._seenWords;
        seenGlow.clear();
        for (let i = 0; i < glowList.length; i++) {
          const item = glowList[i];
          if (seenGlow.has(item.wd.id)) continue;
          seenGlow.add(item.wd.id);
          drawWord(ctx, item.wd, item.st.ox, item.st.oy, liftBucket, item.st.glow, 1);
        }
        ctx.restore();
      }
    }

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
    ctx.lineWidth = 1;
    ctx.strokeRect(0, 0, worldW * s, worldH * s);
    ctx.restore();
  }

  destroy() {
    this.destroyed = true;
    if (this.rafId) cancelAnimationFrame(this.rafId);
    if (this._resizeObserver) this._resizeObserver.disconnect();
    else window.removeEventListener('resize', this._onResize);
    this.canvas.removeEventListener('wheel', this._onWheel);
    this.canvas.removeEventListener('pointerdown', this._onDown);
    this.canvas.removeEventListener('pointermove', this._onMove);
    this.canvas.removeEventListener('pointerup', this._onUp);
    this.canvas.removeEventListener('pointercancel', this._onUp);
    this.canvas.removeEventListener('pointerleave', this._onLeave);
    this.canvas.removeEventListener('dblclick', this._onDbl);
  }
}
