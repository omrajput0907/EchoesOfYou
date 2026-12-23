/**
 * Banded Pixel-Masked Multilingual Typography Engine (ES Module)
 *
 * Combines three gallery-grade principles:
 *   1. Clean rhythmic horizontal bands (1 cohesive font style per row, structured diagonal
 *      language wave across all active languages — eliminates random TV-static noise!).
 *   2. Optical weight modulation (bold on bright planes, medium on midtones, regular in shadows).
 *   3. Fast pixel-accurate luminance masking (`multiply` compositing over solid ivory-white text),
 *      so every single pixel of every letter faithfully mirrors the real photograph underneath.
 */
import { buildFont } from './phrases.js';
import { buildLuminanceMaskCanvas } from './imageProcessor.js';

export const TILE_SIZE = 400;
const TONE_LEVELS = 96;
const WORLD_TARGET_AREA = 9_600_000;

let measureCtx = null;
const widthCache = new Map();
let lastMeasureFont = '';

function getMeasureCtx() {
  if (!measureCtx) {
    const c = document.createElement('canvas');
    measureCtx = c.getContext('2d');
  }
  return measureCtx;
}

function clearWidthCacheIfLarge() {
  if (widthCache.size > 80000) widthCache.clear();
}

function measureWidth(text, font) {
  const key = font + '\u0000' + text;
  let w = widthCache.get(key);
  if (w !== undefined) return w;
  const ctx = getMeasureCtx();
  if (lastMeasureFont !== font) {
    ctx.font = font;
    lastMeasureFont = font;
  }
  w = ctx.measureText(text).width;
  widthCache.set(key, w);
  return w;
}

function clamp(v, min, max) {
  return v < min ? min : (v > max ? max : v);
}

function roundHalf(v) {
  return Math.round(v * 2) * 0.5;
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function computeWorldSize(aspect) {
  const safeAspect = clamp(aspect || 0.8, 0.55, 1.85);
  const width = Math.round(Math.sqrt(WORLD_TARGET_AREA * safeAspect));
  const height = Math.round(width / safeAspect);
  return { width, height };
}

function mapToneLuminance(lum, edge, mode) {
  if (mode === 'inverted') {
    const inv = 1 - lum;
    return clamp(Math.pow(inv, 0.90) * 0.96 + edge * 0.08, 0.04, 1);
  }
  if (mode === 'relief') {
    return clamp(Math.pow(lum, 0.90) * 0.94 + edge * 0.16, 0.04, 1);
  }
  return clamp(Math.pow(lum, 0.94) * 0.96 + edge * 0.06, 0.04, 1);
}

/**
 * Pick a consistent font variant for an entire horizontal band (no chaotic per-word font jumping!).
 * Adjacent bands rotate gracefully through serif, display, sans, italic, and mono styles.
 */
function pickBandFontVariant(entry, bandIdx) {
  const variants = entry.fontVariants;
  if (!variants || variants.length <= 1) {
    return (variants && variants[0]) || { stack: entry.fontStack, style: 'normal', role: 'sans' };
  }
  // Keep script rhythm clean: group every 2 rows into the same style role before rotating
  const bandGroup = Math.floor(bandIdx / 2);
  return variants[bandGroup % variants.length];
}

function measureAveragePhraseRatio(entries, originalShare) {
  const probeSize = 20;
  const measureEntry = (entry, gapMul) => {
    const font = buildFont(500, probeSize, entry.code, entry.fontStack, 'normal');
    const spW = entry.hasSpaces ? Math.max(probeSize * 0.24, measureWidth(' ', font)) : 0;
    let total = 0;
    for (let i = 0; i < entry.words.length; i++) {
      total += measureWidth(entry.words[i], font);
      if (i < entry.words.length - 1) total += spW;
    }
    return (total + probeSize * gapMul) / probeSize;
  };

  const orig = entries.find((e) => e.isOriginal) || entries[0];
  const trans = entries.filter((e) => e !== orig);
  const hasTrans = trans.length > 0;
  const origW = hasTrans ? clamp(originalShare, 0.04, 1) : 1;

  const origRatio = measureEntry(orig, 0.24);
  if (!hasTrans) return origRatio;

  const step = Math.max(1, Math.floor(trans.length / 24));
  let transSum = 0;
  let count = 0;
  for (let i = 0; i < trans.length; i += step) {
    transSum += measureEntry(trans[i], 0.24);
    count++;
  }
  return origRatio * origW + (transSum / Math.max(1, count)) * (1 - origW);
}

function estimatePhraseCount(worldW, worldH, baseFontSize, density, avgPhraseRatio, margin) {
  const bandH = Math.max(4.0, baseFontSize * (1.00 / clamp(density, 0.65, 1.85)));
  const usableW = worldW - margin * 2;
  const estWordW = Math.max(baseFontSize * 1.4, baseFontSize * 0.96 * avgPhraseRatio);
  const bands = Math.floor((worldH - margin * 2) / bandH);
  if (bands <= 0) return 0;
  return Math.round((usableW / estWordW) * bands);
}

function yieldFrame() {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

export async function generatePortrait(analysis, config = {}, onProgress) {
  clearWidthCacheIfLarge();
  const cfg = Object.assign({
    phraseEntries: [],
    originalShare: 0.12,
    targetPhrases: 11000,
    density: 1.25,
    fontSizeScale: 1.0,
    mode: 'chiaroscuro',
    colorMode: 'color',
    seed: 1337
  }, config);

  const entries = (cfg.phraseEntries || []).filter((e) => e && e.words && e.words.length > 0);
  if (entries.length === 0) {
    throw new Error('Please enter a short phrase before generating the portrait.');
  }

  const originalEntry = entries.find((e) => e.isOriginal) || entries[0];
  const translatedEntries = entries.filter((e) => e !== originalEntry);
  const effectiveOrigShare = translatedEntries.length > 0 ? clamp(cfg.originalShare, 0.04, 1.0) : 1.0;

  const targetTotal = Math.max(5000, Math.round(cfg.targetPhrases));
  const { width: worldW, height: worldH } = computeWorldSize(analysis.aspect);
  const margin = Math.round(Math.min(worldW, worldH) * 0.012);

  const effectiveDensity = clamp(cfg.density, 0.68, 1.75);
  // Clamp avgRatio gently so switching between 1 language vs 127 languages keeps the same crisp portrait detail!
  const avgRatio = clamp(measureAveragePhraseRatio(entries, effectiveOrigShare), 2.8, 7.2);

  let lo = 2.6;
  let hi = 42.0;
  let calibratedBase = 10.0;
  const searchGoal = Math.round(targetTotal * 1.05);

  for (let i = 0; i < 18; i++) {
    const mid = (lo + hi) * 0.5;
    const est = estimatePhraseCount(worldW, worldH, mid, effectiveDensity, avgRatio, margin);
    if (est >= searchGoal) {
      calibratedBase = mid;
      lo = mid;
    } else {
      hi = mid;
    }
  }

  let baseFontSize = calibratedBase * clamp(cfg.fontSizeScale, 0.72, 1.38);
  const estWithUserScale = estimatePhraseCount(worldW, worldH, baseFontSize, effectiveDensity, avgRatio, margin);
  if (estWithUserScale < Math.round(targetTotal * 1.02)) {
    baseFontSize = calibratedBase;
  }

  let result = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    result = await layoutPortraitPass(
      analysis, worldW, worldH, margin, baseFontSize, effectiveDensity,
      cfg.mode, cfg.colorMode, originalEntry, translatedEntries,
      effectiveOrigShare, avgRatio, cfg.seed + attempt * 17, onProgress
    );
    if (result.totalPhraseCount >= targetTotal) break;
    const ratio = Math.sqrt(Math.max(100, result.totalPhraseCount) / (targetTotal * 1.04));
    baseFontSize = Math.max(2.6, baseFontSize * clamp(ratio, 0.72, 0.96));
  }

  if (onProgress) onProgress(100, 'Finalizing pixel-masked tile index…');
  return result;
}

async function layoutPortraitPass(
  analysis, worldW, worldH, margin, baseFontSize, density,
  mode, colorMode, originalEntry, translatedEntries, originalShare, avgRatio, seed, onProgress
) {
  const rng = mulberry32(seed);
  const words = [];
  // Tight, uniform, fabric-like baseline spacing so the photo reads cleanly like a halftone engraving
  const bandH = Math.max(4.0, baseFontSize * (1.00 / density));
  const usableRight = worldW - margin;
  const totalBands = Math.floor((worldH - margin * 2) / bandH);

  const languageCounts = Object.create(null);
  const fontStylesUsed = new Set();
  const phraseTextsById = [];
  let totalPhraseCount = 0;
  let originalCount = 0;
  let translatedCount = 0;

  // Deterministic ordered language deck for a deliberate diagonal wave pattern across all languages
  const orderedTrans = translatedEntries.slice();
  for (let i = orderedTrans.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = orderedTrans[i];
    orderedTrans[i] = orderedTrans[j];
    orderedTrans[j] = tmp;
  }

  // Group languages softly by script so rows flow in rhythmic multilingual bands instead of chaotic static
  const scriptOrder = new Map();
  let sIdx = 0;
  for (const e of orderedTrans) {
    if (!scriptOrder.has(e.script)) scriptOrder.set(e.script, sIdx++);
  }
  orderedTrans.sort((a, b) => scriptOrder.get(a.script) - scriptOrder.get(b.script));

  const shortEntries = orderedTrans
    .slice()
    .sort((a, b) => a.text.length - b.text.length)
    .slice(0, Math.min(20, orderedTrans.length));

  // How often to weave the original phrase into the rhythmic wave
  const origInterval = originalShare >= 0.999 || orderedTrans.length === 0
    ? 1
    : Math.max(2, Math.round(1 / clamp(originalShare, 0.04, 0.95)));

  const pickBandEntry = (bandIdx, stepIdx) => {
    if (orderedTrans.length === 0 || originalShare >= 0.999) return originalEntry;
    if ((bandIdx + stepIdx) % origInterval === 0) return originalEntry;
    // Deliberate diagonal wave: shifts gently by 3 languages per row for a visible, cohesive pattern
    const idx = (bandIdx * 3 + stepIdx) % orderedTrans.length;
    return orderedTrans[idx];
  };

  const placePhrase = (entry, bandIdx, x, baselineY, fontSize, maxRight) => {
    const ny = clamp(baselineY / worldH, 0, 1);
    const estHalfW = Math.min(worldW * 0.10, fontSize * avgRatio * 0.36);
    const midNxEst = clamp((x + estHalfW) / worldW, 0, 1);
    const centerEdge = analysis.sampleEdge(midNxEst, ny);
    const centerTone = mapToneLuminance(analysis.sample(midNxEst, ny), centerEdge, mode);

    const variant = pickBandFontVariant(entry, bandIdx);
    // Optical ink density: bold strokes on bright planes, medium on midtones, regular in shadows
    const weight = centerTone > 0.62 ? 700 : (centerTone > 0.30 ? 600 : 400);

    // Subtle visual baseline normalization so scripts look harmonious on clean rows
    const scaleAdj = variant.role === 'script' ? 1.12 : (variant.role === 'mono' ? 0.90 : 1.0);
    const fs = Math.max(2.6, roundHalf(fontSize * scaleAdj));
    const font = buildFont(weight, fs, entry.code, variant.stack, variant.style);
    const spaceW = entry.hasSpaces ? Math.max(fs * 0.22, measureWidth(' ', font)) : 0;

    const tokenStrings = entry.words;
    let totalW = 0;
    const wordWidths = new Float32Array(tokenStrings.length);
    for (let i = 0; i < tokenStrings.length; i++) {
      const ww = measureWidth(tokenStrings[i], font);
      wordWidths[i] = ww;
      totalW += ww;
      if (i < tokenStrings.length - 1) totalW += spaceW;
    }

    let squeeze = 1;
    const remaining = maxRight - x;
    if (totalW > remaining) {
      if (remaining >= totalW * 0.58) squeeze = remaining / totalW;
      else return -1;
    }

    const ordered = entry.rtl ? tokenStrings.slice().reverse() : tokenStrings;
    const orderedWidths = entry.rtl ? Array.from(wordWidths).reverse() : wordWidths;

    // Tight, rhythmic uniform phrase spacing for a crisp woven fabric look
    const phraseGap = entry.hasSpaces ? Math.max(fs * 0.20, fs * 0.26) : Math.max(fs * 0.18, fs * 0.24);

    let cursorX = x;
    const effectiveSpaceW = spaceW * squeeze;
    const phraseId = totalPhraseCount;
    phraseTextsById.push({ lang: entry.code, text: entry.text, isOriginal: entry.isOriginal });
    fontStylesUsed.add(variant.stack);

    for (let i = 0; i < ordered.length; i++) {
      const wText = ordered[i];
      const rawW = orderedWidths[i];
      const drawW = rawW * squeeze;
      const wMidX = cursorX + drawW * 0.5;
      const nx = clamp(wMidX / worldW, 0, 1);

      const avgTone = mapToneLuminance(analysis.sample(nx, ny), analysis.sampleEdge(nx, ny), mode);
      const qAvg = clamp(Math.round(avgTone * (TONE_LEVELS - 1)), 0, TONE_LEVELS - 1) / (TONE_LEVELS - 1);

      let wr = 245;
      let wg = 243;
      let wb = 239;
      if (colorMode !== 'mono' && analysis.sampleColor) {
        const col = analysis.sampleColor(nx, ny);
        wr = mode === 'inverted' ? 255 - col[0] : col[0];
        wg = mode === 'inverted' ? 255 - col[1] : col[1];
        wb = mode === 'inverted' ? 255 - col[2] : col[2];
      }

      words.push({
        id: words.length, phraseId, text: wText, lang: entry.code,
        fontStack: variant.stack, fontStyle: variant.style, rtl: entry.rtl, isOriginal: entry.isOriginal,
        x: cursorX, y: baselineY, cx: wMidX, cy: baselineY - fs * 0.34,
        w: drawW, rawW, fs, fw: weight, squeeze, font, tone: qAvg,
        r: wr, g: wg, b: wb
      });

      cursorX += drawW + (i < ordered.length - 1 ? effectiveSpaceW : 0);
    }

    totalPhraseCount++;
    languageCounts[entry.code] = (languageCounts[entry.code] || 0) + 1;
    if (entry.isOriginal) originalCount++;
    else translatedCount++;

    return cursorX + phraseGap;
  };

  const minRoom = Math.max(baseFontSize * 0.9, baseFontSize * Math.min(avgRatio * 0.38, 3.4));
  const maxLoopGuard = Math.min(900, Math.max(240, Math.ceil(worldW / Math.max(6, baseFontSize * 0.9))));

  for (let b = 0; b < totalBands; b++) {
    const bandTop = margin + b * bandH;
    const baselineY = bandTop + bandH * 0.80;
    // Slight diagonal brick offset creates natural interwoven flow without messy vertical rivers
    let x = margin + ((b % 3) * baseFontSize * 0.65);
    let stepIdx = 0;
    let guard = 0;

    while (x < usableRight - minRoom && guard < maxLoopGuard) {
      guard++;
      const entry = pickBandEntry(b, stepIdx++);
      let endX = placePhrase(entry, b, x, baselineY, baseFontSize, usableRight);
      if (endX < 0 && shortEntries.length > 0) {
        const fallback = shortEntries[(b + stepIdx) % shortEntries.length];
        endX = placePhrase(fallback, b, x, baselineY, baseFontSize * 0.92, usableRight);
      }
      if (endX < 0) break;
      x = endX;
    }

    if (b % 20 === 0) {
      if (onProgress) onProgress(Math.round(14 + (b / Math.max(1, totalBands)) * 78), `Weaving line ${b + 1} / ${totalBands}…`);
      await yieldFrame();
    }
  }

  const tileCols = Math.ceil(worldW / TILE_SIZE);
  const tileRows = Math.ceil(worldH / TILE_SIZE);
  const tiles = new Array(tileCols * tileRows);
  for (let i = 0; i < tiles.length; i++) tiles[i] = [];

  for (let i = 0; i < words.length; i++) {
    const wd = words[i];
    const pad = Math.max(4, wd.fs * 0.45);
    const minC = clamp(Math.floor((wd.x - pad) / TILE_SIZE), 0, tileCols - 1);
    const maxC = clamp(Math.floor((wd.x + wd.w + pad) / TILE_SIZE), 0, tileCols - 1);
    const minR = clamp(Math.floor((wd.y - wd.fs - pad) / TILE_SIZE), 0, tileRows - 1);
    const maxR = clamp(Math.floor((wd.y + pad) / TILE_SIZE), 0, tileRows - 1);
    for (let r = minR; r <= maxR; r++) {
      for (let c = minC; c <= maxC; c++) tiles[r * tileCols + c].push(i);
    }
  }

  for (let i = 0; i < tiles.length; i++) {
    // Sort words inside each tile by font string so canvas baking avoids thrashing ctx.font
    const list = tiles[i];
    if (list.length > 1) {
      list.sort((a, b) => (words[a].font < words[b].font ? -1 : (words[a].font > words[b].font ? 1 : 0)));
    }
  }

  return {
    worldW, worldH, tileSize: TILE_SIZE, tileCols, tileRows, tiles, words,
    analysis,
    phraseTextsById, mode, colorMode, totalPhraseCount, originalCount, translatedCount,
    languageCounts, activeLanguageCount: Object.keys(languageCounts).length,
    fontStyleCount: fontStylesUsed.size,
    wordCount: words.length,
    darkZonePhrases: 0,
    lightZonePhrases: totalPhraseCount,
    baseFontSize
  };
}

export function getInkColor(tone, readabilityLift, glowAmount, r, g, b) {
  const floor = 0.08 + readabilityLift * 0.56;
  const liftedTone = Math.pow(clamp(tone, 0, 1), 0.86);
  let alpha = floor + liftedTone * (1 - floor);
  if (glowAmount > 0) alpha = clamp(alpha + glowAmount * (1.0 - alpha) * 1.15, 0, 1);

  if (r !== undefined && g !== undefined && b !== undefined) {
    // Boost color luminance gently when zoomed in or glowing so colored words stay crisp & legible
    const boost = Math.max(alpha, 0.36 + readabilityLift * 0.55);
    const maxCh = Math.max(1, r, g, b);
    const brighten = maxCh < 150 ? Math.min(2.4, 210 / maxCh) : 1.08;
    const liftMix = glowAmount * 0.42;
    const cr = Math.round(clamp(r * brighten * (1 - liftMix) + 255 * liftMix, 0, 255));
    const cg = Math.round(clamp(g * brighten * (1 - liftMix) + 255 * liftMix, 0, 255));
    const cb = Math.round(clamp(b * brighten * (1 - liftMix) + 255 * liftMix, 0, 255));
    return `rgba(${cr},${cg},${cb},${clamp(boost + glowAmount * 0.4, 0, 1).toFixed(3)})`;
  }

  const rr = Math.round(clamp(238 + alpha * 17, 232, 255));
  const gg = Math.round(clamp(236 + alpha * 18, 230, 255));
  const bb = Math.round(clamp(233 + alpha * 20, 228, 254));
  return `rgba(${rr},${gg},${bb},${alpha.toFixed(3)})`;
}

/**
 * Ultra-fast zero-shadowBlur hover spotlight draw!
 * Renders a crisp lifted word + soft double-pass color halo without triggering Chromium's slow CPU shadowBlur.
 */
export function drawWordHover(ctx, wd, offsetX, offsetY, readabilityLift, glowAmount) {
  const x = wd.x + offsetX;
  const y = wd.y + offsetY;
  const squeeze = wd.squeeze;
  const hasTransform = squeeze < 0.999;

  if (ctx.font !== wd.font) ctx.font = wd.font;
  if (wd.rtl) {
    if (ctx.direction !== 'rtl') ctx.direction = 'rtl';
  } else if (ctx.direction !== 'ltr') {
    ctx.direction = 'ltr';
  }

  const useColor = wd.r !== undefined && wd.g !== undefined && wd.b !== undefined;
  const maxCh = useColor ? Math.max(1, wd.r, wd.g, wd.b) : 255;
  const norm = maxCh < 160 ? Math.min(2.6, 225 / maxCh) : 1.08;
  const hr = useColor ? Math.min(255, Math.round(wd.r * norm)) : 255;
  const hg = useColor ? Math.min(255, Math.round(wd.g * norm)) : 252;
  const hb = useColor ? Math.min(255, Math.round(wd.b * norm)) : 246;

  // Soft outer halo via lightweight stroke (orders of magnitude faster than ctx.shadowBlur!)
  if (glowAmount > 0.22) {
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(1.8, wd.fs * 0.28);
    ctx.strokeStyle = `rgba(${hr},${hg},${hb},${(glowAmount * 0.34).toFixed(3)})`;
    if (hasTransform) {
      ctx.translate(x, y);
      ctx.scale(squeeze, 1);
      ctx.strokeText(wd.text, 0, 0);
    } else {
      ctx.strokeText(wd.text, x, y);
    }
    ctx.restore();
  }

  ctx.fillStyle = getInkColor(Math.max(wd.tone, 0.72), Math.max(readabilityLift, 0.78), glowAmount, wd.r, wd.g, wd.b);
  if (hasTransform) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(squeeze, 1);
    ctx.fillText(wd.text, 0, 0);
    ctx.restore();
  } else {
    ctx.fillText(wd.text, x, y);
  }
}

/**
 * Ultra-fast solid ivory-white draw used for pixel-masked tiles and PNG exports
 * (luminance is applied per-pixel via a `multiply` mask canvas immediately afterward).
 */
export function drawWordSolid(ctx, wd, offsetX, offsetY, scaleMul) {
  const x = (wd.x + offsetX) * scaleMul;
  const y = (wd.y + offsetY) * scaleMul;
  const fs = wd.fs * scaleMul;
  const squeeze = wd.squeeze;

  const fontStr = scaleMul === 1 ? wd.font : buildFont(wd.fw, roundHalf(fs), wd.lang, wd.fontStack, wd.fontStyle || 'normal');
  if (ctx.font !== fontStr) ctx.font = fontStr;
  if (wd.rtl) {
    if (ctx.direction !== 'rtl') ctx.direction = 'rtl';
  } else if (ctx.direction !== 'ltr') {
    ctx.direction = 'ltr';
  }

  if (squeeze < 0.999) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(squeeze, 1);
    ctx.fillText(wd.text, 0, 0);
    ctx.restore();
  } else {
    ctx.fillText(wd.text, x, y);
  }
}

export function drawWord(ctx, wd, offsetX, offsetY, readabilityLift, glowAmount, scaleMul) {
  const x = (wd.x + offsetX) * scaleMul;
  const y = (wd.y + offsetY) * scaleMul;
  const fs = wd.fs * scaleMul;
  const squeeze = wd.squeeze;
  const hasTransform = squeeze < 0.999;

  const fontStr = scaleMul === 1 ? wd.font : buildFont(wd.fw, roundHalf(fs), wd.lang, wd.fontStack, wd.fontStyle || 'normal');
  if (ctx.font !== fontStr) ctx.font = fontStr;
  if (wd.rtl) {
    if (ctx.direction !== 'rtl') ctx.direction = 'rtl';
  } else if (ctx.direction !== 'ltr') {
    ctx.direction = 'ltr';
  }

  if (glowAmount > 0.08) {
    ctx.save();
    ctx.shadowColor = `rgba(255, 255, 255, ${(glowAmount * 0.85).toFixed(3)})`;
    ctx.shadowBlur = Math.min(20, (6 + glowAmount * 14) * Math.max(0.6, scaleMul));
    ctx.fillStyle = getInkColor(Math.max(wd.tone, 0.78), Math.max(readabilityLift, 0.84), glowAmount);
    if (hasTransform) {
      ctx.translate(x, y);
      ctx.scale(squeeze, 1);
      ctx.fillText(wd.text, 0, 0);
    } else {
      ctx.fillText(wd.text, x, y);
    }
    ctx.restore();
    return;
  }

  ctx.fillStyle = getInkColor(wd.tone, readabilityLift, 0, wd.r, wd.g, wd.b);
  if (hasTransform) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(squeeze, 1);
    ctx.fillText(wd.text, 0, 0);
    ctx.restore();
  } else {
    ctx.fillText(wd.text, x, y);
  }
}

export async function exportPortraitPNG(portrait, exportWidth, onProgress) {
  const scale = clamp(exportWidth / portrait.worldW, 0.5, 2.2);
  const outW = Math.round(portrait.worldW * scale);
  const outH = Math.round(portrait.worldH * scale);

  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, outW, outH);
  ctx.fillStyle = '#f5f3ef';
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';

  // Batch by font string for blazing-fast high-res PNG exports
  const sortedIndices = portrait.words.map((_, i) => i);
  sortedIndices.sort((a, b) => (portrait.words[a].font < portrait.words[b].font ? -1 : (portrait.words[a].font > portrait.words[b].font ? 1 : 0)));

  const total = sortedIndices.length;
  const chunk = 2200;
  for (let i = 0; i < total; i += chunk) {
    const end = Math.min(total, i + chunk);
    for (let j = i; j < end; j++) drawWordSolid(ctx, portrait.words[sortedIndices[j]], 0, 0, scale);
    if (onProgress) onProgress(Math.round((end / total) * 88), 'Rendering print-resolution typography…');
    await yieldFrame();
  }

  // Apply pixel-accurate photo luminance mask for razor-sharp photographic detail
  if (portrait.analysis) {
    if (onProgress) onProgress(92, 'Applying pixel-accurate luminance mask…');
    const maskCanvas = buildLuminanceMaskCanvas(portrait.analysis, 0.06, portrait.mode, portrait.colorMode || 'color');
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(maskCanvas, 0, 0, outW, outH);
    ctx.restore();
  }

  if (onProgress) onProgress(98, 'Encoding PNG…');
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve({ blob, width: outW, height: outH });
      else reject(new Error('Could not encode PNG export. Try a slightly smaller export width.'));
    }, 'image/png');
  });
}
