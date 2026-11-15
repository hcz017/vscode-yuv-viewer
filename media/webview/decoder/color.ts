import type { ColorMatrix, PixelBgr } from '../../../src/shared/types';

/**
 * Full-range YUV -> RGB written into an RGBA buffer (no per-pixel alloc).
 * 8-bit neutral chroma is 128; 10-bit neutral chroma is 512.
 * Output channels are 0..255.
 */
export function writeYuvToRgba(
  rgba: Uint8ClampedArray,
  i: number,
  y: number,
  u: number,
  v: number,
  matrix: ColorMatrix,
  maxValue: number
): void {
  const bt709 = matrix === 'bt709';
  if (maxValue === 255) {
    writeYuvToRgba8(rgba, i, y, u, v, bt709);
    return;
  }
  const mid = maxValue >= 1023 ? 512 : 128;
  const y8 = (y * 255) / maxValue;
  const cb = ((u - mid) * 255) / maxValue;
  const cr = ((v - mid) * 255) / maxValue;
  writeMatrix(rgba, i, y8, cb, cr, bt709);
}

/** 8-bit hot path: skip maxValue scaling and matrix string compare. */
function writeYuvToRgba8(
  rgba: Uint8ClampedArray,
  i: number,
  y: number,
  u: number,
  v: number,
  bt709: boolean
): void {
  writeMatrix(rgba, i, y, u - 128, v - 128, bt709);
}

function writeMatrix(
  rgba: Uint8ClampedArray,
  i: number,
  y8: number,
  cb: number,
  cr: number,
  bt709: boolean
): void {
  let r: number;
  let g: number;
  let b: number;
  if (bt709) {
    r = y8 + 1.5748 * cr;
    g = y8 - 0.187324 * cb - 0.468124 * cr;
    b = y8 + 1.8556 * cb;
  } else {
    r = y8 + 1.402 * cr;
    g = y8 - 0.344136 * cb - 0.714136 * cr;
    b = y8 + 1.772 * cb;
  }
  rgba[i] = clamp8(Math.round(r));
  rgba[i + 1] = clamp8(Math.round(g));
  rgba[i + 2] = clamp8(Math.round(b));
  rgba[i + 3] = 255;
}

export function yuvToRgb(
  y: number,
  u: number,
  v: number,
  matrix: ColorMatrix,
  maxValue: number
): { r: number; g: number; b: number } {
  const mid = maxValue >= 1023 ? 512 : 128;
  const y8 = (y * 255) / maxValue;
  const cb = ((u - mid) * 255) / maxValue;
  const cr = ((v - mid) * 255) / maxValue;

  let r: number;
  let g: number;
  let b: number;

  if (matrix === 'bt709') {
    r = y8 + 1.5748 * cr;
    g = y8 - 0.187324 * cb - 0.468124 * cr;
    b = y8 + 1.8556 * cb;
  } else {
    r = y8 + 1.402 * cr;
    g = y8 - 0.344136 * cb - 0.714136 * cr;
    b = y8 + 1.772 * cb;
  }

  return {
    r: clamp8(Math.round(r)),
    g: clamp8(Math.round(g)),
    b: clamp8(Math.round(b)),
  };
}

export function yuvToBgr(
  y: number,
  u: number,
  v: number,
  matrix: ColorMatrix,
  maxValue: number
): PixelBgr {
  const { r, g, b } = yuvToRgb(y, u, v, matrix, maxValue);
  return { b, g, r };
}

function clamp8(v: number): number {
  return Math.max(0, Math.min(255, v));
}
