import type { FrameParams, YuvFormat } from '../shared/types';

/** UV row stride is always derived from strideY — not user-editable. */
export function uvStride(format: YuvFormat, strideY: number): number {
  if (format === 'nv12' || format === 'nv21' || format === 'p010') {
    return strideY;
  }
  // i420 / yv12 planar
  return Math.floor(strideY / 2);
}

export function pixelStrideToBytes(format: YuvFormat, strideW: number): number {
  return format === 'p010' ? strideW * 2 : strideW;
}

export function defaultStrides(
  format: YuvFormat,
  width: number,
  height: number,
  strideY?: number,
  strideH?: number
): { strideY: number; strideH: number } {
  const sy = strideY ?? pixelStrideToBytes(format, width);
  const sh = strideH ?? height;
  return { strideY: sy, strideH: sh };
}

export function calcFrameSize(
  format: YuvFormat,
  width: number,
  height: number,
  strideY?: number,
  strideH?: number
): number {
  const d = defaultStrides(format, width, height, strideY, strideH);
  const sy = d.strideY;
  const sh = d.strideH;
  const suv = uvStride(format, sy);

  switch (format) {
    case 'nv12':
    case 'nv21':
    case 'p010':
      return sy * sh + suv * Math.floor(sh / 2);
    case 'i420':
    case 'yv12':
      return sy * sh + suv * Math.floor(sh / 2) + suv * Math.floor(sh / 2);
    default: {
      const _exhaustive: never = format;
      return _exhaustive;
    }
  }
}

export function calcFrameSizeFromParams(
  params: Pick<FrameParams, 'format' | 'width' | 'height' | 'strideY' | 'strideH'>
): number {
  return calcFrameSize(params.format, params.width, params.height, params.strideY, params.strideH);
}

export function validateStrides(params: FrameParams): string | undefined {
  if (params.width <= 0 || params.height <= 0) {
    return 'Width and height must be positive.';
  }
  if (params.width % 2 !== 0 || params.height % 2 !== 0) {
    return 'Width and height must be even for 4:2:0 formats.';
  }
  if (params.strideH < params.height || params.strideH % 2 !== 0) {
    return `strideH (${params.strideH}) must be even and >= height (${params.height}).`;
  }
  const minY = pixelStrideToBytes(params.format, params.width);
  if (params.strideY < minY) {
    return `strideY (${params.strideY}) is less than minimum ${minY}.`;
  }
  return undefined;
}
