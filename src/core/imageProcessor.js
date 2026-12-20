/**
 * Image validation, cropping, grayscale luminance conversion,
 * unsharp mask, Sobel edge extraction, vignette mapping, and
 * privacy-safe luminance-grid reconstruction for shared view-only links.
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
      edges[row + x] = clamp(Math.sqrt(gx * gx + gy * gy) * 2.4, 0, 1);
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

export function analyzeImage(sourceEl, crop, options = {}) {
  const opts = Object.assign({
    contrast: 1.18,
    detail: 0.95,
    vignette: 0.60,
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

  let pLow = 0;
  let pHigh = 255;
  let acc = 0;
  for (let i = 0; i < 256; i++) {
    acc += hist[i];
    if (acc >= total * 0.02) { pLow = i; break; }
  }
  acc = 0;
  for (let i = 255; i >= 0; i--) {
    acc += hist[i];
    if (total - acc <= total * 0.985) { pHigh = i; break; }
  }

  const lowF = pLow / 255;
  const highF = Math.max(lowF + 0.12, pHigh / 255);
  const normLum = new Float32Array(total);
  for (let i = 0; i < total; i++) {
    const stretched = clamp((rawLum[i] - lowF) / (highF - lowF), 0, 1);
    normLum[i] = stretched * 0.72 + rawLum[i] * 0.28;
  }

  const fineRadius = Math.max(2, Math.round(Math.min(width, height) * 0.008));
  const broadRadius = Math.max(6, Math.round(Math.min(width, height) * 0.036));
  const blurFine = boxBlur(boxBlur(normLum, width, height, fineRadius), width, height, fineRadius);
  const blurBroad = boxBlur(normLum, width, height, broadRadius);
  const edges = computeSobel(blurFine, width, height);

  const finalLum = new Float32Array(total);
  const detailGain = clamp(opts.detail, 0, 1.8);
  const contrast = clamp(opts.contrast, 0.7, 2.2);
  const vigAmount = clamp(opts.vignette, 0, 0.95);
  const isRelief = opts.mode === 'relief';

  for (let y = 0; y < height; y++) {
    const ny = (y / (height - 1)) * 2 - 1;
    const row = y * width;
    for (let x = 0; x < width; x++) {
      const nx = (x / (width - 1)) * 2 - 1;
      const i = row + x;
      let l = normLum[i]
        + (normLum[i] - blurFine[i]) * (detailGain * (isRelief ? 1.65 : 1.25))
        + (normLum[i] - blurBroad[i]) * (detailGain * (isRelief ? 0.65 : 0.38));

      l = Math.pow(clamp(l, 0, 1), isRelief ? 0.82 : 0.76);
      l = clamp((l - 0.46) * contrast + 0.46, 0, 1);

      if (isRelief) {
        l = Math.pow(clamp(l * 0.76 + edges[i] * 0.58, 0, 1), 1.02);
      }

      if (vigAmount > 0.001) {
        const ex = nx / 0.82;
        const ey = (ny + 0.04) / 0.92;
        const d = Math.sqrt(ex * ex + ey * ey);
        l *= (1 - smoothstep(0.56, 1.18, d) * vigAmount * 0.98);
      }
      finalLum[i] = clamp(l, 0, 1);
    }
  }

  const densityMap = boxBlur(finalLum, width, height, Math.max(3, Math.round(Math.min(width, height) * 0.012)));

  return {
    width,
    height,
    aspect: width / height,
    luminance: finalLum,
    densityLum: densityMap,
    edges,
    sample: (nx, ny) => sampleBilinear(finalLum, width, height, nx, ny),
    sampleDensity: (nx, ny) => sampleBilinear(densityMap, width, height, nx, ny),
    sampleEdge: (nx, ny) => sampleBilinear(edges, width, height, nx, ny)
  };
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
 * Reconstruct a full analysis object from a shared luminance grid so the recipient
 * generates the exact same interactive typographic portrait without ever receiving a photo.
 */
export function analysisFromLuminanceGrid(w, h, bytes) {
  const aspect = w / h;
  const targetMax = Math.max(w, h, 240);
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
