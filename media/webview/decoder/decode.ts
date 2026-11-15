import type { FrameParams } from '../../../src/shared/types';
import { uvStride } from '../../../src/meta/frameSize';
import { writeYuvToRgba } from './color';

export interface DecodeResult {
  width: number;
  height: number;
  rgba: Uint8ClampedArray;
}

export function decodeToRgba(bytes: ArrayBuffer, params: FrameParams): DecodeResult {
  const { width, height, format } = params;
  const rgba = new Uint8ClampedArray(width * height * 4);

  switch (format) {
    case 'nv12':
      decodeSemiplanar(bytes, rgba, params, false);
      break;
    case 'nv21':
      decodeSemiplanar(bytes, rgba, params, true);
      break;
    case 'i420':
      decodePlanar(bytes, rgba, params, false);
      break;
    case 'yv12':
      decodePlanar(bytes, rgba, params, true);
      break;
    case 'p010':
      decodeP010(bytes, rgba, params);
      break;
    default: {
      const _exhaustive: never = format;
      return _exhaustive;
    }
  }

  return { width, height, rgba };
}

function decodeSemiplanar(
  bytes: ArrayBuffer,
  rgba: Uint8ClampedArray,
  params: FrameParams,
  vuOrder: boolean
): void {
  const { width, height, strideY, strideH, matrix } = params;
  const u8 = new Uint8Array(bytes);
  const uvBase = strideY * strideH;
  const suv = uvStride(params.format, strideY);
  const bt709 = matrix === 'bt709';
  const kr = bt709 ? 1.5748 : 1.402;
  const kgb = bt709 ? 0.187324 : 0.344136;
  const kgr = bt709 ? 0.468124 : 0.714136;
  const kb = bt709 ? 1.8556 : 1.772;
  let o = 0;
  for (let y = 0; y < height; y++) {
    const yRow = y * strideY;
    const uvRow = uvBase + (y >> 1) * suv;
    for (let x = 0; x < width; x++) {
      const uv = uvRow + (x >> 1) * 2;
      const yv = u8[yRow + x]!;
      const cb = (vuOrder ? u8[uv + 1]! : u8[uv]!) - 128;
      const cr = (vuOrder ? u8[uv]! : u8[uv + 1]!) - 128;
      const r = yv + kr * cr;
      const g = yv - kgb * cb - kgr * cr;
      const b = yv + kb * cb;
      rgba[o] = r < 0 ? 0 : r > 255 ? 255 : Math.round(r);
      rgba[o + 1] = g < 0 ? 0 : g > 255 ? 255 : Math.round(g);
      rgba[o + 2] = b < 0 ? 0 : b > 255 ? 255 : Math.round(b);
      rgba[o + 3] = 255;
      o += 4;
    }
  }
}

function decodePlanar(
  bytes: ArrayBuffer,
  rgba: Uint8ClampedArray,
  params: FrameParams,
  vFirst: boolean
): void {
  const { width, height, strideY, strideH, matrix } = params;
  const u8 = new Uint8Array(bytes);
  const suv = uvStride(params.format, strideY);
  const ySize = strideY * strideH;
  const chromaSize = suv * Math.floor(strideH / 2);
  const uBase = vFirst ? ySize + chromaSize : ySize;
  const vBase = vFirst ? ySize : ySize + chromaSize;
  const bt709 = matrix === 'bt709';
  const kr = bt709 ? 1.5748 : 1.402;
  const kgb = bt709 ? 0.187324 : 0.344136;
  const kgr = bt709 ? 0.468124 : 0.714136;
  const kb = bt709 ? 1.8556 : 1.772;
  let o = 0;
  for (let y = 0; y < height; y++) {
    const yRow = y * strideY;
    const cRow = (y >> 1) * suv;
    for (let x = 0; x < width; x++) {
      const cx = x >> 1;
      const yv = u8[yRow + x]!;
      const cb = u8[uBase + cRow + cx]! - 128;
      const cr = u8[vBase + cRow + cx]! - 128;
      const r = yv + kr * cr;
      const g = yv - kgb * cb - kgr * cr;
      const b = yv + kb * cb;
      rgba[o] = r < 0 ? 0 : r > 255 ? 255 : Math.round(r);
      rgba[o + 1] = g < 0 ? 0 : g > 255 ? 255 : Math.round(g);
      rgba[o + 2] = b < 0 ? 0 : b > 255 ? 255 : Math.round(b);
      rgba[o + 3] = 255;
      o += 4;
    }
  }
}

function decodeP010(bytes: ArrayBuffer, rgba: Uint8ClampedArray, params: FrameParams): void {
  const { width, height, strideY, strideH, matrix } = params;
  const u16 = new Uint16Array(bytes);
  const yStride = strideY >> 1;
  const uvBase = yStride * strideH;
  const uvStrideU16 = strideY >> 1;
  let o = 0;
  for (let y = 0; y < height; y++) {
    const yRow = y * yStride;
    const uvRow = uvBase + (y >> 1) * uvStrideU16;
    for (let x = 0; x < width; x++) {
      const uv = uvRow + (x >> 1) * 2;
      writeYuvToRgba(
        rgba,
        o,
        (u16[yRow + x]! >> 6) & 0x3ff,
        (u16[uv]! >> 6) & 0x3ff,
        (u16[uv + 1]! >> 6) & 0x3ff,
        matrix,
        1023
      );
      o += 4;
    }
  }
}
