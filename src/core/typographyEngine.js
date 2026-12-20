/**
 * Dynamic Multilingual Image-to-Typography Engine (ES Module)
 */
import { buildFont } from './phrases.js';

export const TILE_SIZE = 400;
const TONE_LEVELS = 64;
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
  if (widthCache.size > 40000) widthCache.clear();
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
    return clamp(Math.pow(inv, 0.95) * 0.96 + edge * 0.08, 0.03, 1);
  }
  if (mode === 'relief') {
    return clamp(Math.pow(lum, 0.96) * 0.98 + edge * 0.14, 0.03, 1);
  }
  return clamp(lum * 0.96 + edge * 0.04 + 0.015, 0.02, 1);
}

function compensateForSubrow(tone, isDarkSubrow, mode) {
  if (mode === 'inverted') return tone;
  if (isDarkSubrow) return clamp(tone * 0.86, 0.02, 1);
  return clamp(Math.pow(tone, 0.88) * 1.12, 0.02, 1);
}

function measureAveragePhraseRatio(entries, originalShare) {
  const probeSize = 20;
  const measureEntry = (entry, gapMul) => {
    const font = buildFont(500, probeSize, entry.code, entry.fontStack);
    const spW = entry.hasSpaces ? Math.max(probeSize * 0.30, measureWidth(' ', font)) : 0;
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
  const origW = hasTrans ? clamp(originalShare, 0.05, 1) : 1;

  const origRatio = measureEntry(orig, 0.78);
  if (!hasTrans) return origRatio;

  let transSum = 0;
  for (const e of trans) transSum += measureEntry(e, 0.78);
  return origRatio * origW + (transSum / trans.length) * (1 - origW);
}

function estimatePhraseCount(analysis, worldW, worldH, baseFontSize, density, splitThreshold, avgPhraseRatio, margin) {
  const bandH = Math.max(4.8, baseFontSize * (1.26 / clamp(density, 0.65, 1.6)));
  const usableW = worldW - margin * 2;
  const estLargeW = Math.max(baseFontSize * 2.2, baseFontSize * 0.96 * avgPhraseRatio);
  const estSmallW = Math.max(baseFontSize * 1.3, baseFontSize * 0.56 * avgPhraseRatio);

  const sampleRows = 48;
  const sampleCols = 48;
  const bands = Math.floor((worldH - margin * 2) / bandH);
  if (bands <= 0) return 0;

  let totalSlots = 0;
  for (let ry = 0; ry < sampleRows; ry++) {
    const ny = (ry + 0.5) / sampleRows;
    let rowPhrases = 0;
    for (let cx = 0; cx < sampleCols; cx++) {
      const darkness = 1 - analysis.sampleDensity((cx + 0.5) / sampleCols, ny);
      const segW = usableW / sampleCols;
      rowPhrases += darkness >= splitThreshold ? (segW / estSmallW) * 2.0 : segW / estLargeW;
    }
    totalSlots += rowPhrases;
  }
  return Math.round((totalSlots / sampleRows) * bands);
}

function yieldFrame() {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

export async function generatePortrait(analysis, config = {}, onProgress) {
  clearWidthCacheIfLarge();
  const cfg = Object.assign({
    phraseEntries: [],
    originalShare: 0.25,
    targetPhrases: 6500,
    density: 1.0,
    fontSizeScale: 1.0,
    mode: 'chiaroscuro',
    seed: 1337
  }, config);

  const entries = (cfg.phraseEntries || []).filter((e) => e && e.words && e.words.length > 0);
  if (entries.length === 0) {
    throw new Error('Please enter a short phrase before generating the portrait.');
  }

  const originalEntry = entries.find((e) => e.isOriginal) || entries[0];
  const translatedEntries = entries.filter((e) => e !== originalEntry);
  const effectiveOrigShare = translatedEntries.length > 0 ? clamp(cfg.originalShare, 0.05, 1.0) : 1.0;

  const targetTotal = Math.max(5000, Math.round(cfg.targetPhrases));
  const { width: worldW, height: worldH } = computeWorldSize(analysis.aspect);
  const margin = Math.round(Math.min(worldW, worldH) * 0.018);

  const splitThreshold = cfg.mode === 'inverted' ? 0.52 : 0.68;
  const effectiveDensity = clamp(cfg.density, 0.68, 1.55);
  const avgRatio = Math.max(1.8, measureAveragePhraseRatio(entries, effectiveOrigShare));

  let lo = 2.8;
  let hi = 44.0;
  let calibratedBase = 11.0;
  const searchGoal = Math.round(targetTotal * 1.08);

  for (let i = 0; i < 18; i++) {
    const mid = (lo + hi) * 0.5;
    const est = estimatePhraseCount(analysis, worldW, worldH, mid, effectiveDensity, splitThreshold, avgRatio, margin);
    if (est >= searchGoal) {
      calibratedBase = mid;
      lo = mid;
    } else {
      hi = mid;
    }
  }

  let baseFontSize = calibratedBase * clamp(cfg.fontSizeScale, 0.72, 1.38);
  const estWithUserScale = estimatePhraseCount(analysis, worldW, worldH, baseFontSize, effectiveDensity, splitThreshold, avgRatio, margin);
  if (estWithUserScale < Math.round(targetTotal * 1.03)) {
    baseFontSize = calibratedBase;
  }

  let result = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    result = await layoutPortraitPass(
      analysis, worldW, worldH, margin, baseFontSize, effectiveDensity,
      splitThreshold, cfg.mode, originalEntry, translatedEntries,
      effectiveOrigShare, avgRatio, cfg.seed + attempt * 17, onProgress
    );
    if (result.totalPhraseCount >= targetTotal) break;
    const ratio = Math.sqrt(Math.max(100, result.totalPhraseCount) / (targetTotal * 1.06));
    baseFontSize = Math.max(2.6, baseFontSize * clamp(ratio, 0.70, 0.96));
  }

  if (onProgress) onProgress(100, 'Finalizing spatial tile index…');
  return result;
}

async function layoutPortraitPass(
  analysis, worldW, worldH, margin, baseFontSize, density, splitThreshold,
  mode, originalEntry, translatedEntries, originalShare, avgRatio, seed, onProgress
) {
  const rng = mulberry32(seed);
  const words = [];
  const bandH = Math.max(4.8, baseFontSize * (1.26 / density));
  const usableRight = worldW - margin;
  const totalBands = Math.floor((worldH - margin * 2) / bandH);

  const languageCounts = Object.create(null);
  const phraseTextsById = [];
  let totalPhraseCount = 0;
  let originalCount = 0;
  let translatedCount = 0;
  let darkZonePhrases = 0;
  let lightZonePhrases = 0;
  let transCursor = 0;

  const buildDeck = () => {
    const deck = translatedEntries.slice();
    for (let i = deck.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = deck[i];
      deck[i] = deck[j];
      deck[j] = tmp;
    }
    return deck;
  };
  let transDeck = buildDeck();

  const pickPhraseEntry = () => {
    if (translatedEntries.length === 0 || originalShare >= 0.999) return originalEntry;
    if (rng() < originalShare) return originalEntry;
    if (transCursor >= transDeck.length) {
      transDeck = buildDeck();
      transCursor = 0;
    }
    return transDeck[transCursor++];
  };

  const placePhrase = (entry, x, baselineY, fontSize, trackingPx, isDarkSubrow, maxRight) => {
    const ny = clamp(baselineY / worldH, 0, 1);
    const estHalfW = Math.min(worldW * 0.15, fontSize * avgRatio * 0.42);
    const midNxEst = clamp((x + estHalfW) / worldW, 0, 1);
    const centerTone = mapToneLuminance(analysis.sample(midNxEst, ny), analysis.sampleEdge(midNxEst, ny), mode);

    const weight = isDarkSubrow && mode !== 'inverted'
      ? (centerTone > 0.25 ? 500 : 400)
      : (centerTone > 0.72 ? 700 : (centerTone > 0.42 ? 600 : 500));

    const fs = Math.max(2.6, roundHalf(fontSize));
    const font = buildFont(weight, fs, entry.code, entry.fontStack);
    const spaceW = entry.hasSpaces ? Math.max(fs * 0.30, measureWidth(' ', font) + Math.max(0, trackingPx) * 0.65) : 0;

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
      if (remaining >= totalW * 0.72) squeeze = remaining / totalW;
      else return -1;
    }

    const ordered = entry.rtl ? tokenStrings.slice().reverse() : tokenStrings;
    const orderedWidths = entry.rtl ? Array.from(wordWidths).reverse() : wordWidths;

    const phraseGap = entry.hasSpaces
      ? Math.max(fs * 0.46, (isDarkSubrow ? fs * 0.56 : fs * 0.90) + rng() * fs * 0.28)
      : Math.max(fs * 0.42, fs * 0.64 + rng() * fs * 0.22);

    let cursorX = x;
    const effectiveSpaceW = spaceW * squeeze;
    const phraseId = totalPhraseCount;
    phraseTextsById.push({ lang: entry.code, text: entry.text, isOriginal: entry.isOriginal });

    for (let i = 0; i < ordered.length; i++) {
      const wText = ordered[i];
      const rawW = orderedWidths[i];
      const drawW = rawW * squeeze;
      const wMidX = cursorX + drawW * 0.5;
      const nx = clamp(wMidX / worldW, 0, 1);

      const avgTone = compensateForSubrow(
        mapToneLuminance(analysis.sample(nx, ny), analysis.sampleEdge(nx, ny), mode),
        isDarkSubrow,
        mode
      );

      let runs = null;
      if (entry.charLevel && wText.length > 1 && squeeze > 0.88) {
        const charTones = new Uint8Array(wText.length);
        let minT = 255;
        let maxT = 0;
        for (let c = 0; c < wText.length; c++) {
          const cnx = clamp((cursorX + drawW * ((c + 0.5) / wText.length)) / worldW, 0, 1);
          const ct = compensateForSubrow(
            mapToneLuminance(analysis.sample(cnx, ny), analysis.sampleEdge(cnx, ny), mode),
            isDarkSubrow,
            mode
          );
          const q = clamp(Math.round(ct * (TONE_LEVELS - 1)), 0, TONE_LEVELS - 1);
          charTones[c] = q;
          if (q < minT) minT = q;
          if (q > maxT) maxT = q;
        }

        if (maxT - minT >= 2) {
          runs = [];
          let rStart = 0;
          let rTone = charTones[0];
          for (let c = 1; c < wText.length; c++) {
            if (Math.abs(charTones[c] - rTone) >= 2) {
              runs.push({ s: rStart, e: c, ox: rStart === 0 ? 0 : measureWidth(wText.slice(0, rStart), font), t: rTone / (TONE_LEVELS - 1) });
              rStart = c;
              rTone = charTones[c];
            }
          }
          runs.push({ s: rStart, e: wText.length, ox: rStart === 0 ? 0 : measureWidth(wText.slice(0, rStart), font), t: rTone / (TONE_LEVELS - 1) });
        }
      }

      const qAvg = clamp(Math.round(avgTone * (TONE_LEVELS - 1)), 0, TONE_LEVELS - 1) / (TONE_LEVELS - 1);

      words.push({
        id: words.length, phraseId, text: wText, lang: entry.code,
        fontStack: entry.fontStack, rtl: entry.rtl, isOriginal: entry.isOriginal,
        x: cursorX, y: baselineY, cx: wMidX, cy: baselineY - fs * 0.34,
        w: drawW, rawW, fs, fw: weight, squeeze, font, tone: qAvg, runs
      });

      cursorX += drawW + (i < ordered.length - 1 ? effectiveSpaceW : 0);
    }

    totalPhraseCount++;
    languageCounts[entry.code] = (languageCounts[entry.code] || 0) + 1;
    if (entry.isOriginal) originalCount++;
    else translatedCount++;
    if (isDarkSubrow) darkZonePhrases++;
    else lightZonePhrases++;

    return cursorX + phraseGap;
  };

  const minRoomSingle = Math.max(baseFontSize * 1.4, baseFontSize * Math.min(avgRatio * 0.68, 6.0));
  const minRoomSmall = Math.max(baseFontSize * 1.0, baseFontSize * Math.min(avgRatio * 0.42, 3.8));
  const maxLoopGuard = Math.min(600, Math.max(180, Math.ceil(worldW / Math.max(8, baseFontSize * 1.2))));

  for (let b = 0; b < totalBands; b++) {
    const bandTop = margin + b * bandH;
    const ny = clamp((bandTop + bandH * 0.5) / worldH, 0, 1);

    const initialJitter = (rng() - 0.5) * baseFontSize * 2.2;
    let xTop = margin + Math.max(0, initialJitter);
    let xBot = margin + Math.max(0, -initialJitter * 0.6);

    const singleBaseline = bandTop + bandH * 0.72;
    const subTopBaseline = bandTop + bandH * 0.44;
    const subBotBaseline = bandTop + bandH * 0.90;

    let guard = 0;
    while ((xTop < usableRight - minRoomSmall || xBot < usableRight - minRoomSmall) && guard < maxLoopGuard) {
      guard++;
      const nextX = Math.min(xTop, xBot);
      if (nextX >= usableRight - minRoomSmall) break;

      const lookAheadNx = clamp((nextX + Math.min(worldW * 0.1, baseFontSize * avgRatio * 0.36)) / worldW, 0, 1);
      const localLum = analysis.sampleDensity(lookAheadNx, ny);
      const darkness = 1 - localLum;

      if (darkness < splitThreshold) {
        const startX = Math.max(xTop, xBot);
        if (startX >= usableRight - minRoomSingle) break;

        const brightFactor = clamp((localLum - (1 - splitThreshold)) / Math.max(0.15, splitThreshold), 0, 1);
        const fontSize = baseFontSize * (0.86 + brightFactor * 0.26);
        const endX = placePhrase(pickPhraseEntry(), startX, singleBaseline, fontSize, baseFontSize * 0.02 * brightFactor, false, usableRight);
        if (endX < 0) break;
        xTop = endX;
        xBot = endX;
      } else {
        const isTop = xTop <= xBot;
        const startX = isTop ? xTop : xBot;
        if (startX >= usableRight - minRoomSmall) {
          if (isTop) xTop = usableRight;
          else xBot = usableRight;
          continue;
        }
        const deepFactor = clamp((darkness - splitThreshold) / Math.max(0.15, 1 - splitThreshold), 0, 1);
        const fontSize = baseFontSize * (0.62 - deepFactor * 0.10);
        const endX = placePhrase(pickPhraseEntry(), startX, isTop ? subTopBaseline : subBotBaseline, fontSize, 0, true, usableRight);
        if (endX < 0) {
          if (isTop) xTop = usableRight;
          else xBot = usableRight;
        } else if (isTop) {
          xTop = endX;
        } else {
          xBot = endX;
        }
      }
    }

    if (b % 18 === 0) {
      if (onProgress) onProgress(Math.round(14 + (b / Math.max(1, totalBands)) * 78), `Weaving phrase ${totalPhraseCount.toLocaleString()}…`);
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

  return {
    worldW, worldH, tileSize: TILE_SIZE, tileCols, tileRows, tiles, words,
    phraseTextsById, mode, totalPhraseCount, originalCount, translatedCount,
    languageCounts, activeLanguageCount: Object.keys(languageCounts).length,
    wordCount: words.length, darkZonePhrases, lightZonePhrases, baseFontSize
  };
}

export function getInkColor(tone, readabilityLift, glowAmount) {
  const floor = 0.04 + readabilityLift * 0.26;
  const liftedTone = Math.pow(clamp(tone, 0, 1), 0.88);
  let alpha = floor + liftedTone * (1 - floor);
  if (glowAmount > 0) alpha = clamp(alpha + glowAmount * (1.0 - alpha) * 1.15, 0, 1);
  const shade = Math.round(clamp(238 + alpha * 17, 232, 255));
  return `rgba(${shade},${shade},${shade},${alpha.toFixed(3)})`;
}

export function drawWord(ctx, wd, offsetX, offsetY, readabilityLift, glowAmount, scaleMul) {
  const x = (wd.x + offsetX) * scaleMul;
  const y = (wd.y + offsetY) * scaleMul;
  const fs = wd.fs * scaleMul;
  const squeeze = wd.squeeze;
  const hasTransform = squeeze < 0.999;

  const fontStr = scaleMul === 1 ? wd.font : buildFont(wd.fw, roundHalf(fs), wd.lang, wd.fontStack);
  if (ctx.font !== fontStr) ctx.font = fontStr;
  if (wd.rtl) {
    if (ctx.direction !== 'rtl') ctx.direction = 'rtl';
  } else if (ctx.direction !== 'ltr') {
    ctx.direction = 'ltr';
  }

  if (glowAmount > 0.08) {
    ctx.save();
    ctx.shadowColor = `rgba(255, 255, 255, ${(glowAmount * 0.82).toFixed(3)})`;
    ctx.shadowBlur = Math.min(20, (6 + glowAmount * 14) * Math.max(0.6, scaleMul));
    ctx.fillStyle = getInkColor(Math.max(wd.tone, 0.72), Math.max(readabilityLift, 0.8), glowAmount);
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

  if (wd.runs && wd.runs.length > 1) {
    if (hasTransform) {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(squeeze, 1);
      for (let r = 0; r < wd.runs.length; r++) {
        const run = wd.runs[r];
        ctx.fillStyle = getInkColor(run.t, readabilityLift, 0);
        ctx.fillText(wd.text.slice(run.s, run.e), run.ox * scaleMul, 0);
      }
      ctx.restore();
    } else {
      for (let r = 0; r < wd.runs.length; r++) {
        const run = wd.runs[r];
        ctx.fillStyle = getInkColor(run.t, readabilityLift, 0);
        ctx.fillText(wd.text.slice(run.s, run.e), x + run.ox * scaleMul, y);
      }
    }
  } else {
    ctx.fillStyle = getInkColor(wd.tone, readabilityLift, 0);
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
}

export async function exportPortraitPNG(portrait, exportWidth, onProgress) {
  const scale = clamp(exportWidth / portrait.worldW, 0.5, 2.2);
  const outW = Math.round(portrait.worldW * scale);
  const outH = Math.round(portrait.worldH * scale);

  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#030303';
  ctx.fillRect(0, 0, outW, outH);
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';

  const total = portrait.words.length;
  const chunk = 1800;
  for (let i = 0; i < total; i += chunk) {
    const end = Math.min(total, i + chunk);
    for (let j = i; j < end; j++) drawWord(ctx, portrait.words[j], 0, 0, 0.04, 0, scale);
    if (onProgress) onProgress(Math.round((end / total) * 95), 'Rendering print-resolution typography…');
    await yieldFrame();
  }

  if (onProgress) onProgress(98, 'Encoding PNG…');
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve({ blob, width: outW, height: outH });
      else reject(new Error('Could not encode PNG export. Try a slightly smaller export width.'));
    }, 'image/png');
  });
}
