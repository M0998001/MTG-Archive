// Picture handling for the scanner. These work on plain pixel arrays so they can be tested without a camera.

export interface Gray { data: Uint8ClampedArray; width: number; height: number }

export function toGray(rgba: Uint8ClampedArray, width: number, height: number): Gray {
  const data = new Uint8ClampedArray(width * height);
  for (let i = 0, j = 0; j < data.length; i += 4, j++) data[j] = (rgba[i] * 77 + rgba[i + 1] * 150 + rgba[i + 2] * 29) >> 8;
  return { data, width, height };
}

/** Stretch contrast to the full range and make the writing dark on light, which the text reader expects. */
export function cleanText(g: Gray): Gray {
  const hist = new Uint32Array(256);
  for (const v of g.data) hist[v]++;
  const at = (share: number) => { let n = 0; for (let v = 0; v < 256; v++) { n += hist[v]; if (n >= g.data.length * share) return v; } return 255; };
  const lo = at(0.02), hi = Math.max(at(0.98), lo + 24), mid = at(0.5);
  // Writing covers less area than its background, so the middle value is the background.
  const invert = mid < (lo + hi) / 2;
  const out = new Uint8ClampedArray(g.data.length);
  for (let i = 0; i < out.length; i++) { const v = ((g.data[i] - lo) * 255) / (hi - lo); out[i] = invert ? 255 - v : v; }
  return { data: out, width: g.width, height: g.height };
}

/** How crisp the picture is. Blurry frames are skipped rather than read. */
export function sharpness(g: Gray): number {
  let sum = 0, n = 0;
  const { data, width: w, height: h } = g;
  for (let y = 1; y < h - 1; y += 2) for (let x = 1; x < w - 1; x += 2) {
    const i = y * w + x;
    const l = 4 * data[i] - data[i - 1] - data[i + 1] - data[i - w] - data[i + w];
    sum += l * l; n++;
  }
  return n ? Math.sqrt(sum / n) : 0;
}

export const PRINT_W = 24, PRINT_H = 33;
/** A tiny, brightness-independent picture of a whole card, for telling one printing from another. */
export function fingerprint(rgba: Uint8ClampedArray): Float32Array {
  const n = PRINT_W * PRINT_H;
  const out = new Float32Array(n * 3);
  for (let c = 0; c < 3; c++) {
    let mean = 0;
    for (let i = 0; i < n; i++) mean += rgba[i * 4 + c];
    mean /= n;
    let sd = 0;
    for (let i = 0; i < n; i++) { const d = rgba[i * 4 + c] - mean; out[c * n + i] = d; sd += d * d; }
    sd = Math.sqrt(sd) || 1;
    for (let i = 0; i < n; i++) out[c * n + i] /= sd;
  }
  return out;
}
/** 1 for identical pictures, around 0 for unrelated ones. Tries small shifts, since the card is never perfectly lined up. */
export function similarity(a: Float32Array, b: Float32Array): number {
  const n = PRINT_W * PRINT_H;
  let best = -1;
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    let s = 0, wa = 0, wb = 0;
    for (let y = 1; y < PRINT_H - 1; y++) for (let x = 1; x < PRINT_W - 1; x++) {
      const i = y * PRINT_W + x, j = (y + dy) * PRINT_W + x + dx;
      for (let c = 0; c < 3; c++) { const u = a[c * n + i], v = b[c * n + j]; s += u * v; wa += u * u; wb += v * v; }
    }
    best = Math.max(best, s / (Math.sqrt(wa * wb) || 1));
  }
  return best;
}

/**
 * Pull writing out of a patterned background by comparing each spot with its surroundings.
 * Old cards print the name in white on a textured color, which a plain contrast stretch can't separate.
 * @param light true to look for light writing, false for dark.
 */
export function liftText(rgba: Uint8ClampedArray, width: number, height: number, light: boolean, radius = Math.round(height * 0.28)): Gray {
  const n = width * height;
  const v = new Float32Array(n);
  // White is the only color where even the weakest channel is bright; black the only one where the strongest is dark.
  for (let i = 0, j = 0; j < n; i += 4, j++) v[j] = light ? Math.min(rgba[i], rgba[i + 1], rgba[i + 2]) : 255 - Math.max(rgba[i], rgba[i + 1], rgba[i + 2]);
  const W = width + 1;
  const sum = new Float64Array(W * (height + 1)), sq = new Float64Array(W * (height + 1));
  for (let y = 0; y < height; y++) {
    let a = 0, b = 0;
    for (let x = 0; x < width; x++) {
      const p = v[y * width + x];
      a += p; b += p * p;
      sum[(y + 1) * W + x + 1] = sum[y * W + x + 1] + a;
      sq[(y + 1) * W + x + 1] = sq[y * W + x + 1] + b;
    }
  }
  const out = new Uint8ClampedArray(n);
  for (let y = 0; y < height; y++) {
    const y0 = Math.max(0, y - radius), y1 = Math.min(height, y + radius + 1);
    for (let x = 0; x < width; x++) {
      const x0 = Math.max(0, x - radius), x1 = Math.min(width, x + radius + 1);
      const k = (y1 - y0) * (x1 - x0);
      const box = (t: Float64Array) => t[y1 * W + x1] - t[y0 * W + x1] - t[y1 * W + x0] + t[y0 * W + x0];
      const mean = box(sum) / k, sd = Math.sqrt(Math.max(0, box(sq) / k - mean * mean));
      const z = (v[y * width + x] - mean) / (sd + 12);
      out[y * width + x] = 255 - Math.max(0, Math.min(1, (z - 0.3) / 1.2)) * 255;
    }
  }
  return { data: out, width, height };
}
