import type { FrameParams, PixelYuv, YuvFormat } from '../../../src/shared/types';
import { uvStride } from '../../../src/meta/frameSize';

export function maxChannelValue(format: YuvFormat): number {
  return format === 'p010' ? 1023 : 255;
}

export function readP010(view: DataView, byteOffset: number): number {
  const u16 = view.getUint16(byteOffset, true);
  return (u16 >> 6) & 0x3ff;
}

export interface BufferViews {
  u8: Uint8Array;
  view: DataView;
}

export function bufferViews(bytes: ArrayBuffer): BufferViews {
  return { u8: new Uint8Array(bytes), view: new DataView(bytes) };
}

/** Sample one pixel. Pass shared views when calling in a hot loop. */
export function sampleYuv(
  bytes: ArrayBuffer,
  params: FrameParams,
  x: number,
  y: number,
  views?: BufferViews
): PixelYuv | undefined {
  const { width, height, format, strideY, strideH } = params;
  if (x < 0 || y < 0 || x >= width || y >= height) {
    return undefined;
  }

  const { u8, view } = views ?? bufferViews(bytes);
  const cx = x >> 1;
  const cy = y >> 1;
  const suv = uvStride(format, strideY);

  switch (format) {
    case 'nv12':
    case 'nv21': {
      const yVal = u8[y * strideY + x]!;
      const uvIndex = strideY * strideH + cy * suv + cx * 2;
      const c0 = u8[uvIndex]!;
      const c1 = u8[uvIndex + 1]!;
      return format === 'nv12' ? { y: yVal, u: c0, v: c1 } : { y: yVal, u: c1, v: c0 };
    }
    case 'i420': {
      const ySize = strideY * strideH;
      const uSize = suv * Math.floor(strideH / 2);
      return {
        y: u8[y * strideY + x]!,
        u: u8[ySize + cy * suv + cx]!,
        v: u8[ySize + uSize + cy * suv + cx]!,
      };
    }
    case 'yv12': {
      const ySize = strideY * strideH;
      const vSize = suv * Math.floor(strideH / 2);
      return {
        y: u8[y * strideY + x]!,
        u: u8[ySize + vSize + cy * suv + cx]!,
        v: u8[ySize + cy * suv + cx]!,
      };
    }
    case 'p010': {
      const uvIndex = strideY * strideH + cy * suv + cx * 4;
      return {
        y: readP010(view, y * strideY + x * 2),
        u: readP010(view, uvIndex),
        v: readP010(view, uvIndex + 2),
      };
    }
    default: {
      const _exhaustive: never = format;
      return _exhaustive;
    }
  }
}
