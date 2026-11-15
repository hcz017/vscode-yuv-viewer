import { describe, expect, it } from 'vitest';
import { calcFrameSize, defaultStrides, uvStride, validateStrides } from '../src/meta/frameSize';

describe('calcFrameSize', () => {
  it('computes NV12 without padding', () => {
    expect(calcFrameSize('nv12', 4, 4)).toBe(24);
    expect(calcFrameSize('nv21', 1920, 1080)).toBe(1920 * 1080 * 1.5);
  });

  it('computes I420/YV12', () => {
    expect(calcFrameSize('i420', 4, 4)).toBe(24);
    expect(calcFrameSize('yv12', 1920, 1080)).toBe(1920 * 1080 * 1.5);
  });

  it('computes P010', () => {
    expect(calcFrameSize('p010', 4, 4)).toBe(48);
    expect(calcFrameSize('p010', 1920, 1080)).toBe(1920 * 1080 * 3);
  });

  it('respects strideY and strideH padding', () => {
    expect(calcFrameSize('nv12', 1440, 1080, 1536, 1088)).toBe(2506752);
    expect(calcFrameSize('p010', 1440, 1080, 3072, 1088)).toBe(5013504);
  });
});

describe('uvStride', () => {
  it('equals strideY for semi-planar', () => {
    expect(uvStride('nv12', 1536)).toBe(1536);
    expect(uvStride('p010', 3072)).toBe(3072);
  });

  it('is half for planar', () => {
    expect(uvStride('i420', 1536)).toBe(768);
    expect(defaultStrides('i420', 1920, 1080)).toEqual({ strideY: 1920, strideH: 1080 });
  });
});

describe('validateStrides', () => {
  it('rejects odd dimensions', () => {
    expect(
      validateStrides({
        width: 3,
        height: 2,
        strideY: 3,
        strideH: 2,
        format: 'nv12',
        matrix: 'bt601',
      })
    ).toBeTruthy();
  });
});
