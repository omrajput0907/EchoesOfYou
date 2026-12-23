/**
 * Image validation, cropping, clean photographic luminance conversion,
 * balanced unsharp mask, Sobel edge extraction, gentle vignette mapping,
 * pixel-accurate mask canvas builder, and privacy-safe luminance-grid reconstruction.
 */

const ALLOWED_EXTENSIONS = new Set(['jpg', 'jpeg', 'png', 'webp']);
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_FILE_BYTES = 25 * 1024 * 1024;

function clamp(v, min, max) {
  return v < min ? min : (v > max ? max : v);
}

function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

export function sampleBilinear(arr, w, h, nx, ny) {
  const x = clamp(nx, 0, 1) * (w - 1);
  const y = clamp(ny, 0, 1) * (h - 1);
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const x1 = Math.min(w - 1, x0 + 1);
  const y1 = Math.min(h - 1, y0 + 1);
  const fx = x - x0;
  const fy = y - y0;
  const row0 = y0 * w;
  const row1 = y1 * w;
  return (arr[row0 + x0] * (1 - fx) + arr[row0 + x1] * fx) * (1 - fy) +
         (arr[row1 + x0] * (1 - fx) + arr[row1 + x1] * fx) * fy;
}

export function validateImageFile(file) {
  if (!file) return { valid: false, message: 'No file selected.' };
  const ext = (file.name.split('.').pop() || '').toLowerCase();
  const mimeOk = file.type ? ALLOWED_MIME_TYPES.has(file.type.toLowerCase()) : false;
  const extOk = ALLOWED_EXTENSIONS.has(ext);
  if (!mimeOk && !extOk) {
    return { valid: false, message: 'Unsupported format. Please upload a JPG, JPEG, PNG, or WEBP photograph.' };
  }
  if (file.size === 0) return { valid: false, message: 'The selected file appears to be empty.' };
  if (file.size > MAX_FILE_BYTES) {
    return { valid: false, message: 'Image exceeds the 25 MB limit. Please choose a smaller file.' };
  }
  return { valid: true };
}

export function loadImageFromFile(file) {
  return new Promise((resolve, reject) => {
    const validation = validateImageFile(file);
    if (!validation.valid) {
      reject(new Error(validation.message));
      return;
    }
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      if (!img.naturalWidth || !img.naturalHeight) {
        URL.revokeObjectURL(objectUrl);
        reject(new Error('Could not read image dimensions. The file may be corrupted.'));
        return;
      }
      resolve({ image: img, objectUrl, name: file.name });
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Unable to decode this image. Please try another JPG, PNG, or WEBP file.'));
    };
    img.src = objectUrl;
  });
}

function boxBlur(src, width, height, radius) {
  const r = Math.max(1, Math.round(radius));
  const tmp = new Float32Array(width * height);
  const dst = new Float32Array(width * height);
  const inv = 1 / (r * 2 + 1);

  for (let y = 0; y < height; y++) {
    const row = y * width;
    let sum = src[row] * r;
    for (let i = 0; i <= r; i++) sum += src[row + Math.min(i, width - 1)];
    for (let x = 0; x < width; x++) {
      tmp[row + x] = sum * inv;
      const left = Math.max(0, x - r);
      const right = Math.min(width - 1, x + r + 1);
      sum += src[row + right] - src[row + left];
    }
  }

  for (let x = 0; x < width; x++) {
    let sum = tmp[x] * r;
    for (let i = 0; i <= r; i++) sum += tmp[Math.min(i, height - 1) * width + x];
    for (let y = 0; y < height; y++) {
      dst[y * width + x] = sum * inv;
      const top = Math.max(0, y - r);
      const bot = Math.min(height - 1, y + r + 1);
      sum += tmp[bot * width + x] - tmp[top * width + x];
    }
  }
  return dst;
}

function computeSobel(lum, width, height) {
  const edges = new Float32Array(width * height);
  for (let y = 1; y < height - 1; y++) {
    const row = y * width;
    for (let x = 1; x < width - 1; x++) {
      const tl = lum[row - width + x - 1];
      const tc = lum[row - width + x];
      const tr = lum[row - width + x + 1];
      const ml = lum[row + x - 1];
      const mr = lum[row + x + 1];
      const bl = lum[row + width + x - 1];
      const bc = lum[row + width + x];
      const br = lum[row + width + x + 1];
      const gx = -tl + tr - 2 * ml + 2 * mr - bl + br;
      const gy = -tl - 2 * tc - tr + bl + 2 * bc + br;
      edges[row + x] = clamp(Math.sqrt(gx * gx + gy * gy) * 2.5, 0, 1);
    }
  }
  return edges;
}

export function createDefaultCrop(imgWidth, imgHeight, preferredAspect = 0.8) {
  const aspect = preferredAspect === 'original' ? (imgWidth / imgHeight) : (Number(preferredAspect) || 0.8);
  return {
    aspect: preferredAspect,
    aspectRatio: clamp(aspect, 0.55, 1.85),
    zoom: 1.0,
    offsetX: 0,
    offsetY: 0,
    rotation: 0
  };
}

export function renderCroppedSource(sourceEl, crop, maxAnalysisSide) {
  const srcW = sourceEl.naturalWidth || sourceEl.width;
  const srcH = sourceEl.naturalHeight || sourceEl.height;
  const rot = (((crop.rotation || 0) % 360) + 360) % 360;
  const rotated = rot === 90 || rot === 270;
  const effW = rotated ? srcH : srcW;
  const effH = rotated ? srcW : srcH;

  const targetAspect = crop.aspect === 'original'
    ? clamp(effW / effH, 0.55, 1.85)
    : clamp(crop.aspectRatio || 0.8, 0.55, 1.85);

  const outW = targetAspect >= 1 ? maxAnalysisSide : Math.max(64, Math.round(maxAnalysisSide * targetAspect));
  const outH = targetAspect >= 1 ? Math.max(64, Math.round(maxAnalysisSide / targetAspect)) : maxAnalysisSide;

  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, outW, outH);

  const coverScale = Math.max(outW / effW, outH / effH);
  const scale = coverScale * clamp(crop.zoom || 1, 1, 4);
  const drawW = effW * scale;
  const drawH = effH * scale;
  const maxPanX = Math.max(0, (drawW - outW) * 0.5);
  const maxPanY = Math.max(0, (drawH - outH) * 0.5);
  const tx = clamp((crop.offsetX || 0) * drawW, -maxPanX, maxPanX);
  const ty = clamp((crop.offsetY || 0) * drawH, -maxPanY, maxPanY);

  ctx.save();
  ctx.translate(outW * 0.5 + tx, outH * 0.5 + ty);
  ctx.rotate((rot * Math.PI) / 180);
  ctx.drawImage(sourceEl, -srcW * scale * 0.5, -srcH * scale * 0.5, srcW * scale, srcH * scale);
  ctx.restore();
  return canvas;
}

/**
 * Render a compact cropped JPEG data URL for optional consented server backup
 * (only sent when the user explicitly opts in during hosted short-link creation).
 */
export function exportCroppedPhotoDataUrl(sourceEl, crop, maxSide = 960, quality = 0.78) {
  if (!sourceEl || !crop) return null;
  const canvas = renderCroppedSource(sourceEl, crop, maxSide);
  return canvas.toDataURL('image/jpeg', quality);
}

export function analyzeImage(sourceEl, crop, options = {}) {
  const opts = Object.assign({
    contrast: 1.18,
    detail: 1.05,
    vignette: 0.22,
    mode: 'chiaroscuro',
    maxAnalysisSide: 480
  }, options);

  const canvas = renderCroppedSource(sourceEl, crop, opts.maxAnalysisSide);
  const width = canvas.width;
  const height = canvas.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });

  let imageData;
  try {
    imageData = ctx.getImageData(0, 0, width, height);
  } catch (_err) {
    throw new Error('Browser security blocked pixel reading from this image. Please upload the photograph directly.');
  }

  const rgba = imageData.data;
  const total = width * height;
  const rawLum = new Float32Array(total);
  const hist = new Uint32Array(256);

  for (let i = 0; i < total; i++) {
    const p = i * 4;
    const l = 0.2126 * (rgba[p] / 255) + 0.7152 * (rgba[p + 1] / 255) + 0.0722 * (rgba[p + 2] / 255);
    rawLum[i] = l;
    hist[Math.min(255, Math.max(0, (l * 255) | 0))]++;
  }

  // Clean percentile stretch (ignore extreme 1% black & 1% white outliers)
  let pLow = 0;
  let pHigh = 255;
  let acc = 0;
  for (let i = 0; i < 256; i++) {
    acc += hist[i];
    if (acc >= total * 0.01) { pLow = i; break; }
  }
  acc = 0;
  for (let i = 255; i >= 0; i--) {
    acc += hist[i];
    if (total - acc <= total * 0.99) { pHigh = i; break; }
  }

  const lowF = pLow / 255;
  const highF = Math.max(lowF + 0.14, pHigh / 255);
  const normLum = new Float32Array(total);
  let sumNorm = 0;
  for (let i = 0; i < total; i++) {
    const stretched = clamp((rawLum[i] - lowF) / (highF - lowF), 0, 1);
    const val = stretched * 0.80 + rawLum[i] * 0.20;
    normLum[i] = val;
    sumNorm += val;
  }

  // Balanced adaptive gamma: lifts dark portraits gently WITHOUT blowing out noise into static
  const meanNorm = clamp(sumNorm / Math.max(1, total), 0.14, 0.82);
  const adaptiveGamma = clamp(Math.log(0.46) / Math.log(meanNorm), 0.62, 0.92);

  // Subtle multi-scale clarity decomposition for sharp eyes, lips, brows, nose, and hair contours
  const fineRadius = Math.max(1, Math.round(Math.min(width, height) * 0.005));
  const midRadius = Math.max(4, Math.round(Math.min(width, height) * 0.018));
  const blurFine = boxBlur(normLum, width, height, fineRadius);
  const blurMid = boxBlur(normLum, width, height, midRadius);
  const edges = computeSobel(blurFine, width, height);

  const finalLum = new Float32Array(total);
  const colorRgb = new Uint8Array(total * 3);
  const detailGain = clamp(opts.detail, 0, 1.8);
  const contrast = clamp(opts.contrast, 0.7, 2.2);
  const vigAmount = clamp(opts.vignette, 0, 0.95);
  const isRelief = opts.mode === 'relief';
  const satBoost = 1.24;

  for (let y = 0; y < height; y++) {
    const ny = (y / (height - 1)) * 2 - 1;
    const row = y * width;
    for (let x = 0; x < width; x++) {
      const nx = (x / (width - 1)) * 2 - 1;
      const i = row + x;

      // Clean unsharp masking without exaggerating background grain
      let l = normLum[i]
        + (normLum[i] - blurFine[i]) * (detailGain * (isRelief ? 1.35 : 0.95))
        + (normLum[i] - blurMid[i]) * (detailGain * (isRelief ? 0.55 : 0.35));

      // Gentle gamma keeps smooth gradients & rich shadow contrast
      l = Math.pow(clamp(l, 0, 1), isRelief ? Math.min(0.84, adaptiveGamma + 0.06) : adaptiveGamma);

      // Clean S-curve contrast centered at 0.48 so true blacks stay dark & highlights shine
      l = clamp((l - 0.48) * contrast + 0.48, 0, 1);

      if (isRelief) {
        l = clamp(l * 0.78 + edges[i] * 0.42, 0, 1);
      } else {
        // Subtle contour accent along strong edges only (eyes, jaw, lips, brow)
        l = clamp(l + Math.max(0, edges[i] - 0.14) * (0.14 * clamp(detailGain, 0.3, 1.5)), 0, 1);
      }

      if (vigAmount > 0.001) {
        const ex = nx / 0.94;
        const ey = (ny + 0.02) / 1.04;
        const d = Math.sqrt(ex * ex + ey * ey);
        l *= (1 - smoothstep(0.68, 1.32, d) * vigAmount * 0.78);
      }
      const fl = clamp(l, 0, 1);
      finalLum[i] = fl;

      // Preserve true photograph hue with gentle vibrancy boost matched to final luminance
      const p = i * 4;
      const r0 = rgba[p] / 255;
      const g0 = rgba[p + 1] / 255;
      const b0 = rgba[p + 2] / 255;
      const rl = Math.max(0.004, rawLum[i]);
      const scale = Math.min(4.0, fl / rl);
      let rr = r0 * scale;
      let gg = g0 * scale;
      let bb = b0 * scale;
      const gray = 0.2126 * rr + 0.7152 * gg + 0.0722 * bb;
      rr = clamp(gray + (rr - gray) * satBoost, 0, 1);
      gg = clamp(gray + (gg - gray) * satBoost, 0, 1);
      bb = clamp(gray + (bb - gray) * satBoost, 0, 1);
      const cp = i * 3;
      colorRgb[cp] = (rr * 255 + 0.5) | 0;
      colorRgb[cp + 1] = (gg * 255 + 0.5) | 0;
      colorRgb[cp + 2] = (bb * 255 + 0.5) | 0;
    }
  }

  const densityMap = boxBlur(finalLum, width, height, Math.max(3, Math.round(Math.min(width, height) * 0.012)));

  const sampleColor = (nx, ny) => {
    const cx = clamp(nx, 0, 1) * (width - 1);
    const cy = clamp(ny, 0, 1) * (height - 1);
    const ix = Math.round(cx);
    const iy = Math.round(cy);
    const cp = (iy * width + ix) * 3;
    return [colorRgb[cp], colorRgb[cp + 1], colorRgb[cp + 2]];
  };

  return {
    width,
    height,
    aspect: width / height,
    luminance: finalLum,
    rgb: colorRgb,
    densityLum: densityMap,
    edges,
    sample: (nx, ny) => sampleBilinear(finalLum, width, height, nx, ny),
    sampleColor,
    sampleDensity: (nx, ny) => sampleBilinear(densityMap, width, height, nx, ny),
    sampleEdge: (nx, ny) => sampleBilinear(edges, width, height, nx, ny)
  };
}

/**
 * Build an offscreen color or grayscale luminance mask canvas used with `multiply` compositing
 * so every single pixel of every letter faithfully mirrors the photograph underneath.
 */
export function buildLuminanceMaskCanvas(analysis, lift = 0, mode = 'chiaroscuro', colorMode = 'color') {
  const { width, height, luminance, rgb } = analysis;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  const imgData = ctx.createImageData(width, height);
  const data = imgData.data;

  const isInverted = mode === 'inverted';
  const useColor = colorMode !== 'mono' && rgb && rgb.length === luminance.length * 3;
  const floor = clamp(0.06 + lift * 0.56, 0.05, 0.78);
  const gamma = isInverted ? 0.92 : (lift > 0.2 ? 0.80 : 0.92);

  if (useColor) {
    for (let i = 0; i < luminance.length; i++) {
      const cp = i * 3;
      let r = rgb[cp] / 255;
      let g = rgb[cp + 1] / 255;
      let b = rgb[cp + 2] / 255;
      if (isInverted) {
        r = 1 - r;
        g = 1 - g;
        b = 1 - b;
      }
      r = clamp(floor + Math.pow(clamp(r, 0, 1), gamma) * (1 - floor), 0, 1);
      g = clamp(floor + Math.pow(clamp(g, 0, 1), gamma) * (1 - floor), 0, 1);
      b = clamp(floor + Math.pow(clamp(b, 0, 1), gamma) * (1 - floor), 0, 1);
      const p = i * 4;
      data[p] = (r * 255 + 0.5) | 0;
      data[p + 1] = (g * 255 + 0.5) | 0;
      data[p + 2] = (b * 255 + 0.5) | 0;
      data[p + 3] = 255;
    }
  } else {
    for (let i = 0; i < luminance.length; i++) {
      let v = isInverted ? (1 - luminance[i]) : luminance[i];
      v = Math.pow(clamp(v, 0, 1), gamma);
      const out = clamp(floor + v * (1 - floor), 0, 1);
      const byte = (out * 255 + 0.5) | 0;
      const p = i * 4;
      data[p] = byte;
      data[p + 1] = byte;
      data[p + 2] = byte;
      data[p + 3] = 255;
    }
  }

  ctx.putImageData(imgData, 0, 0);
  return canvas;
}

/**
 * Downsample a processed analysis map into a compact Uint8Array luminance grid
 * suitable for privacy-safe share links (contains NO raw color photograph).
 */
export function downsampleLuminanceGrid(analysis, maxSide = 96) {
  const aspect = analysis.aspect || 0.8;
  const w = aspect >= 1 ? maxSide : Math.max(24, Math.round(maxSide * aspect));
  const h = aspect >= 1 ? Math.max(24, Math.round(maxSide / aspect)) : maxSide;
  const bytes = new Uint8Array(w * h);

  for (let y = 0; y < h; y++) {
    const ny = y / Math.max(1, h - 1);
    const row = y * w;
    for (let x = 0; x < w; x++) {
      const nx = x / Math.max(1, w - 1);
      bytes[row + x] = clamp(Math.round(analysis.sample(nx, ny) * 255), 0, 255);
    }
  }
  return { w, h, bytes };
}

/**
 * Downsample a processed analysis map into a compact planar RGB Uint8Array (R plane, G plane, B plane)
 * for vibrant yet privacy-safe share links (low-res map only — NEVER the original full photograph).
 */
export function downsampleColorGrid(analysis, maxSide = 84) {
  const aspect = analysis.aspect || 0.8;
  const w = aspect >= 1 ? maxSide : Math.max(24, Math.round(maxSide * aspect));
  const h = aspect >= 1 ? Math.max(24, Math.round(maxSide / aspect)) : maxSide;
  const total = w * h;
  const bytes = new Uint8Array(total * 3);

  for (let y = 0; y < h; y++) {
    const ny = y / Math.max(1, h - 1);
    const row = y * w;
    for (let x = 0; x < w; x++) {
      const nx = x / Math.max(1, w - 1);
      const col = analysis.sampleColor(nx, ny);
      const idx = row + x;
      bytes[idx] = col[0];
      bytes[total + idx] = col[1];
      bytes[total * 2 + idx] = col[2];
    }
  }
  return { w, h, bytes };
}

/**
 * Reconstruct a full colorful analysis object from a shared planar RGB grid
 * so recipients see the exact vibrant colorful typographic portrait.
 */
export function analysisFromColorGrid(w, h, planarRgbBytes) {
  const aspect = w / h;
  const targetMax = Math.max(w, h, 300);
  const outW = aspect >= 1 ? targetMax : Math.round(targetMax * aspect);
  const outH = aspect >= 1 ? Math.round(targetMax / aspect) : targetMax;
  const srcTotal = w * h;

  const srcR = new Float32Array(srcTotal);
  const srcG = new Float32Array(srcTotal);
  const srcB = new Float32Array(srcTotal);
  for (let i = 0; i < srcTotal; i++) {
    srcR[i] = planarRgbBytes[i] / 255;
    srcG[i] = planarRgbBytes[srcTotal + i] / 255;
    srcB[i] = planarRgbBytes[srcTotal * 2 + i] / 255;
  }

  const outTotal = outW * outH;
  const finalLum = new Float32Array(outTotal);
  const colorRgb = new Uint8Array(outTotal * 3);

  for (let y = 0; y < outH; y++) {
    const ny = y / Math.max(1, outH - 1);
    const row = y * outW;
    for (let x = 0; x < outW; x++) {
      const nx = x / Math.max(1, outW - 1);
      const r = sampleBilinear(srcR, w, h, nx, ny);
      const g = sampleBilinear(srcG, w, h, nx, ny);
      const b = sampleBilinear(srcB, w, h, nx, ny);
      const idx = row + x;
      const cp = idx * 3;
      colorRgb[cp] = (clamp(r, 0, 1) * 255 + 0.5) | 0;
      colorRgb[cp + 1] = (clamp(g, 0, 1) * 255 + 0.5) | 0;
      colorRgb[cp + 2] = (clamp(b, 0, 1) * 255 + 0.5) | 0;
      finalLum[idx] = clamp(0.2126 * r + 0.7152 * g + 0.0722 * b, 0, 1);
    }
  }

  const edges = computeSobel(finalLum, outW, outH);
  const densityMap = boxBlur(finalLum, outW, outH, Math.max(2, Math.round(Math.min(outW, outH) * 0.012)));

  const sampleColor = (nx, ny) => {
    const ix = Math.round(clamp(nx, 0, 1) * (outW - 1));
    const iy = Math.round(clamp(ny, 0, 1) * (outH - 1));
    const cp = (iy * outW + ix) * 3;
    return [colorRgb[cp], colorRgb[cp + 1], colorRgb[cp + 2]];
  };

  return {
    width: outW,
    height: outH,
    aspect,
    luminance: finalLum,
    rgb: colorRgb,
    densityLum: densityMap,
    edges,
    sample: (nx, ny) => sampleBilinear(finalLum, outW, outH, nx, ny),
    sampleColor,
    sampleDensity: (nx, ny) => sampleBilinear(densityMap, outW, outH, nx, ny),
    sampleEdge: (nx, ny) => sampleBilinear(edges, outW, outH, nx, ny)
  };
}

/**
 * Reconstruct a full analysis object from a shared luminance grid so the recipient
 * generates the exact same interactive typographic portrait without ever receiving a photo.
 */
export function analysisFromLuminanceGrid(w, h, bytes) {
  const aspect = w / h;
  const targetMax = Math.max(w, h, 260);
  const outW = aspect >= 1 ? targetMax : Math.round(targetMax * aspect);
  const outH = aspect >= 1 ? Math.round(targetMax / aspect) : targetMax;

  const srcFloat = new Float32Array(w * h);
  for (let i = 0; i < srcFloat.length; i++) srcFloat[i] = bytes[i] / 255;

  const finalLum = new Float32Array(outW * outH);
  for (let y = 0; y < outH; y++) {
    const ny = y / Math.max(1, outH - 1);
    const row = y * outW;
    for (let x = 0; x < outW; x++) {
      finalLum[row + x] = sampleBilinear(srcFloat, w, h, x / Math.max(1, outW - 1), ny);
    }
  }

  const edges = computeSobel(finalLum, outW, outH);
  const densityMap = boxBlur(finalLum, outW, outH, Math.max(2, Math.round(Math.min(outW, outH) * 0.012)));

  return {
    width: outW,
    height: outH,
    aspect,
    luminance: finalLum,
    densityLum: densityMap,
    edges,
    sample: (nx, ny) => sampleBilinear(finalLum, outW, outH, nx, ny),
    sampleDensity: (nx, ny) => sampleBilinear(densityMap, outW, outH, nx, ny),
    sampleEdge: (nx, ny) => sampleBilinear(edges, outW, outH, nx, ny)
  };
}
