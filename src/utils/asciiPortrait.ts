// Pure browser-side ASCII portrait processor.
// Uses only local bundled asset from src/assets/ and never displays the original photo.

export interface DecodedPortrait {
  width: number;
  height: number;
  aspectRatio: number;
  /** Normalized luminance [0..1] per pixel with contrast enhancement applied */
  luminance: Float32Array;
  /** Subtle local edge magnitude [0..1] to keep eyes, lips, hair, and contour sharp */
  edges: Float32Array;
}

export interface AsciiCell {
  char: string;
  /** Base brightness [0..1] */
  brightness: number;
  /** Normalized grid coordinates [0..1] */
  nx: number;
  ny: number;
  /** Target pixel x/y inside canvas logical coordinates */
  tx: number;
  ty: number;
  /** Deterministic scatter offset for the assembly animation */
  sx: number;
  sy: number;
  /** Delay factor [0..1] for organic progressive reveal */
  delay: number;
}

export interface AsciiGrid {
  cols: number;
  rows: number;
  fontSize: number;
  cellWidth: number;
  cellHeight: number;
  canvasWidth: number;
  canvasHeight: number;
  cells: AsciiCell[];
}

// Ordered from sparsest (darkest on black) to densest (brightest on black)
const ASCII_RAMP = ' .:-=+*%#@';

// Look for any fixed local portrait image placed in src/assets/
const LOCAL_ASSET_MODULES = import.meta.glob<string>(
  '/src/assets/*.{jpg,jpeg,png,webp,avif,JPG,JPEG,PNG,WEBP}',
  { eager: true, import: 'default' }
);

export function resolveLocalPortraitAssetUrl(): string | null {
  const entries = Object.entries(LOCAL_ASSET_MODULES);
  if (entries.length === 0) return null;

  const preferred = entries.find(([path]) =>
    /\/portrait\.(jpg|jpeg|png|webp|avif)$/i.test(path)
  );
  return preferred ? preferred[1] : entries[0][1];
}

function hash2d(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

/**
 * Loads the fixed local image offscreen, converts to grayscale, enhances contrast,
 * and returns normalized luminance + subtle edge detail without touching the DOM.
 */
export function loadDecodedPortrait(assetUrl: string): Promise<DecodedPortrait> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';

    img.onload = () => {
      try {
        const natW = img.naturalWidth;
        const natH = img.naturalHeight;
        if (!natW || !natH) {
          reject(new Error('Invalid portrait image dimensions.'));
          return;
        }

        // Downscale working buffer to at most 560px on the longest side for fast resizing
        const maxSide = 560;
        const scale = Math.min(1, maxSide / Math.max(natW, natH));
        const w = Math.max(32, Math.round(natW * scale));
        const h = Math.max(32, Math.round(natH * scale));

        const offscreen = document.createElement('canvas');
        offscreen.width = w;
        offscreen.height = h;
        const ctx = offscreen.getContext('2d', { willReadFrequently: true });
        if (!ctx) {
          reject(new Error('Canvas 2D context unavailable.'));
          return;
        }

        ctx.drawImage(img, 0, 0, w, h);
        const { data } = ctx.getImageData(0, 0, w, h);
        const total = w * h;
        const rawLum = new Float32Array(total);
        const hist = new Uint32Array(256);

        for (let i = 0; i < total; i++) {
          const idx = i * 4;
          const r = data[idx];
          const g = data[idx + 1];
          const b = data[idx + 2];
          const a = data[idx + 3] / 255;
          // Composite against black background if image has alpha
          const lum = (0.299 * r + 0.587 * g + 0.114 * b) * a;
          rawLum[i] = lum;
          const bin = Math.max(0, Math.min(255, Math.round(lum)));
          hist[bin]++;
        }

        // Find 2nd and 98.5th percentile for clean adaptive contrast stretch
        let lowBin = 0;
        let highBin = 255;
        let acc = 0;
        const lowTarget = total * 0.02;
        const highTarget = total * 0.985;

        for (let b = 0; b < 256; b++) {
          acc += hist[b];
          if (acc >= lowTarget) {
            lowBin = b;
            break;
          }
        }
        acc = 0;
        for (let b = 0; b < 256; b++) {
          acc += hist[b];
          if (acc >= highTarget) {
            highBin = b;
            break;
          }
        }

        const span = Math.max(24, highBin - lowBin);
        const stretched = new Float32Array(total);
        for (let i = 0; i < total; i++) {
          let norm = (rawLum[i] - lowBin) / span;
          norm = Math.max(0, Math.min(1, norm));
          // Gentle tone curve to preserve midtone facial modeling + bright highlights
          stretched[i] = Math.pow(norm, 0.9);
        }

        // Lightweight 5x5 box-blur unsharp mask so eyes, lips, hair, and hands stay crisp in ASCII
        const luminance = new Float32Array(total);
        for (let y = 0; y < h; y++) {
          const yMin = Math.max(0, y - 2);
          const yMax = Math.min(h - 1, y + 2);
          for (let x = 0; x < w; x++) {
            const xMin = Math.max(0, x - 2);
            const xMax = Math.min(w - 1, x + 2);
            let sum = 0;
            let cnt = 0;
            for (let ky = yMin; ky <= yMax; ky++) {
              const kRow = ky * w;
              for (let kx = xMin; kx <= xMax; kx++) {
                sum += stretched[kRow + kx];
                cnt++;
              }
            }
            const localMean = sum / cnt;
            const center = stretched[y * w + x];
            luminance[y * w + x] = Math.max(
              0,
              Math.min(1, center + (center - localMean) * 0.42)
            );
          }
        }

        // Subtle Sobel edge magnitude for crisp eyes, eyebrows, nose, lips, and hair strands
        const edges = new Float32Array(total);
        for (let y = 1; y < h - 1; y++) {
          const row = y * w;
          for (let x = 1; x < w - 1; x++) {
            const tl = luminance[(y - 1) * w + (x - 1)];
            const t = luminance[(y - 1) * w + x];
            const tr = luminance[(y - 1) * w + (x + 1)];
            const l = luminance[row + (x - 1)];
            const r = luminance[row + (x + 1)];
            const bl = luminance[(y + 1) * w + (x - 1)];
            const b = luminance[(y + 1) * w + x];
            const br = luminance[(y + 1) * w + (x + 1)];

            const gx = -tl - 2 * l - bl + tr + 2 * r + br;
            const gy = -tl - 2 * t - tr + bl + 2 * b + br;
            edges[row + x] = Math.min(1, Math.sqrt(gx * gx + gy * gy) * 0.65);
          }
        }

        resolve({
          width: w,
          height: h,
          aspectRatio: natW / natH,
          luminance,
          edges,
        });
      } catch (err) {
        reject(err);
      }
    };

    img.onerror = () => {
      reject(new Error('Failed to decode fixed source portrait asset.'));
    };

    img.src = assetUrl;
  });
}

/**
 * Computes a responsive ASCII character grid tailored to the current viewport size
 * while preserving the exact proportions of the original photograph.
 */
export function buildResponsiveAsciiGrid(
  portrait: DecodedPortrait,
  maxWidth: number,
  maxHeight: number,
  ctx: CanvasRenderingContext2D,
  fontFamily: string
): AsciiGrid {
  const safeW = Math.max(200, maxWidth);
  const safeH = Math.max(200, maxHeight);
  const isMobile = safeW < 540;
  const isTablet = safeW >= 540 && safeW < 960;

  // Measure real glyph width/height ratio at a reference size
  const refSize = 16;
  ctx.font = `400 ${refSize}px ${fontFamily}`;
  const glyphRatio = Math.max(0.48, Math.min(0.75, ctx.measureText('M').width / refSize));
  const lineHeightFactor = 1.1;

  // Target column density based on screen class
  const targetCols = isMobile ? 84 : isTablet ? 118 : 156;

  // Compute ideal fontSize so targetCols fits inside safeW
  let fontSize = safeW / (targetCols * glyphRatio);

  // Clamp fontSize for readability & detail
  const minFont = isMobile ? 3.8 : 5.0;
  const maxFont = isMobile ? 6.8 : isTablet ? 8.2 : 9.8;
  fontSize = Math.max(minFont, Math.min(maxFont, fontSize));

  let cellWidth = fontSize * glyphRatio;
  let cellHeight = fontSize * lineHeightFactor;

  let cols = Math.floor(safeW / cellWidth);
  let rows = Math.round((cols * cellWidth) / portrait.aspectRatio / cellHeight);

  // Ensure the entire portrait fits inside maxHeight without cropping
  if (rows * cellHeight > safeH) {
    const scaleDown = safeH / (rows * cellHeight);
    fontSize = Math.max(3.2, fontSize * scaleDown);
    cellWidth = fontSize * glyphRatio;
    cellHeight = fontSize * lineHeightFactor;
    rows = Math.floor(safeH / cellHeight);
    cols = Math.max(40, Math.round((rows * cellHeight * portrait.aspectRatio) / cellWidth));
  }

  // Final safety fit check on width
  if (cols * cellWidth > safeW) {
    const scaleDown = safeW / (cols * cellWidth);
    fontSize = Math.max(3.2, fontSize * scaleDown);
    cellWidth = fontSize * glyphRatio;
    cellHeight = fontSize * lineHeightFactor;
    cols = Math.floor(safeW / cellWidth);
    rows = Math.max(32, Math.round((cols * cellWidth) / portrait.aspectRatio / cellHeight));
  }

  const canvasWidth = Math.round(cols * cellWidth);
  const canvasHeight = Math.round(rows * cellHeight);

  const cells: AsciiCell[] = new Array(cols * rows);
  const { width: imgW, height: imgH, luminance, edges } = portrait;

  const blockW = imgW / cols;
  const blockH = imgH / rows;

  for (let r = 0; r < rows; r++) {
    const y0 = Math.floor(r * blockH);
    const y1 = Math.min(imgH, Math.max(y0 + 1, Math.floor((r + 1) * blockH)));
    const ny = rows > 1 ? r / (rows - 1) : 0.5;

    for (let c = 0; c < cols; c++) {
      const x0 = Math.floor(c * blockW);
      const x1 = Math.min(imgW, Math.max(x0 + 1, Math.floor((c + 1) * blockW)));
      const nx = cols > 1 ? c / (cols - 1) : 0.5;

      let lumSum = 0;
      let edgeSum = 0;
      let count = 0;

      for (let py = y0; py < y1; py++) {
        const rowOffset = py * imgW;
        for (let px = x0; px < x1; px++) {
          const pIdx = rowOffset + px;
          lumSum += luminance[pIdx];
          edgeSum += edges[pIdx];
          count++;
        }
      }

      const avgLum = count > 0 ? lumSum / count : 0;
      const avgEdge = count > 0 ? edgeSum / count : 0;

      // Combine luminance with gentle edge lift so facial contours stay defined
      const combined = Math.min(1, avgLum * 0.92 + avgEdge * 0.22);
      const charIndex = Math.min(
        ASCII_RAMP.length - 1,
        Math.max(0, Math.round(combined * (ASCII_RAMP.length - 1)))
      );
      const char = ASCII_RAMP[charIndex];

      // Distance from center controls inward-to-outward organic assembly timing
      const dxCenter = nx - 0.5;
      const dyCenter = ny - 0.45;
      const distCenter = Math.sqrt(dxCenter * dxCenter + dyCenter * dyCenter);
      const randA = hash2d(c, r);
      const randB = hash2d(r * 3 + 7, c * 5 + 11);

      const scatterDist = (26 + randA * 85) * (0.45 + distCenter);
      const angle = randB * Math.PI * 2;

      const tx = (c + 0.5) * cellWidth;
      const ty = (r + 0.5) * cellHeight;

      cells[r * cols + c] = {
        char,
        brightness: combined,
        nx,
        ny,
        tx,
        ty,
        sx: Math.cos(angle) * scatterDist,
        sy: Math.sin(angle) * scatterDist - 18,
        delay: Math.min(0.65, distCenter * 0.55 + randA * 0.25),
      };
    }
  }

  return {
    cols,
    rows,
    fontSize,
    cellWidth,
    cellHeight,
    canvasWidth,
    canvasHeight,
    cells,
  };
}
