import type { FrameParams, PixelBgr, PixelYuv } from '../../src/shared/types';
import { yuvToBgr } from './decoder/color';
import { maxChannelValue, sampleYuv } from './decoder/sample';
import type { ViewportController } from './viewport';

export interface ImageSide {
  bytes?: ArrayBuffer;
  params?: FrameParams;
  viewport: ViewportController;
  probeEl: HTMLElement;
  label: string;
}

export function formatProbeLine(
  side: string,
  xy: { x: number; y: number } | undefined,
  yuv: PixelYuv | undefined,
  bgr: PixelBgr | undefined
): string {
  if (!xy || !yuv || !bgr) {
    return `${side}: N/A`;
  }
  return `${side} (${xy.x},${xy.y}) YUV=(${yuv.y},${yuv.u},${yuv.v}) BGR=(${bgr.b},${bgr.g},${bgr.r})`;
}

export function probeAt(
  bytes: ArrayBuffer,
  params: FrameParams,
  x: number,
  y: number
): { yuv: PixelYuv; bgr: PixelBgr } | undefined {
  const yuv = sampleYuv(bytes, params, x, y);
  if (!yuv) {
    return undefined;
  }
  const bgr = yuvToBgr(yuv.y, yuv.u, yuv.v, params.matrix, maxChannelValue(params.format));
  return { yuv, bgr };
}

/** Probe both sides at the same image coordinate (left-origin). */
export function updateDualProbe(
  left: ImageSide,
  right: ImageSide | undefined,
  imageXY: { x: number; y: number } | undefined
): void {
  if (!left.bytes || !left.params) {
    left.probeEl.textContent = 'No image';
    return;
  }

  const leftHit = imageXY ? probeAt(left.bytes, left.params, imageXY.x, imageXY.y) : undefined;
  const leftLine = formatProbeLine('L', imageXY, leftHit?.yuv, leftHit?.bgr);

  if (!right?.bytes || !right.params) {
    left.probeEl.textContent = leftLine;
    return;
  }

  const rightHit = imageXY ? probeAt(right.bytes, right.params, imageXY.x, imageXY.y) : undefined;
  const rightLine = formatProbeLine('R', imageXY, rightHit?.yuv, rightHit?.bgr);
  let delta = '';
  if (leftHit && rightHit) {
    delta = `  ΔBGR=(${rightHit.bgr.b - leftHit.bgr.b},${rightHit.bgr.g - leftHit.bgr.g},${rightHit.bgr.r - leftHit.bgr.r})`;
  }

  const text = `${leftLine}\n${rightLine}${delta}`;
  left.probeEl.textContent = text;
  right.probeEl.textContent = text;
}

export function syncViewports(source: ViewportController, targets: ViewportController[]): void {
  const state = { ...source.state };
  for (const t of targets) {
    if (t === source) {
      continue;
    }
    const applyZoom = source.syncZoom && t.syncZoom;
    t.setState(state, applyZoom, { fitMode: source.fitMode });
  }
}
