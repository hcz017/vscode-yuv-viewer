import { describe, expect, it } from 'vitest';
import { calcFrameSize } from '../src/meta/frameSize';
import { findSizeCandidates, inferSizeFromFileSize, resolveParams } from '../src/meta/sizeInfer';

describe('inferSizeFromFileSize', () => {
  it('matches common 1080p NV12', () => {
    const size = calcFrameSize('nv12', 1920, 1080);
    const r = inferSizeFromFileSize(size, 'nv12');
    expect(r).toMatchObject({ width: 1920, height: 1080 });
  });

  it('matches P010 720p', () => {
    const size = calcFrameSize('p010', 1280, 720);
    const r = inferSizeFromFileSize(size, 'p010');
    expect(r).toMatchObject({ width: 1280, height: 720 });
  });

  it('infers padded 1440x1080 NV12 from format_test size', () => {
    const size = calcFrameSize('nv12', 1440, 1080, 1536, 1088);
    expect(size).toBe(2506752);
    const r = inferSizeFromFileSize(size, 'nv12');
    expect(r).toMatchObject({
      width: 1440,
      height: 1080,
      strideY: 1536,
      strideH: 1088,
    });
  });

  it('returns undefined for nonsense size', () => {
    expect(inferSizeFromFileSize(12345, 'nv12')).toBeUndefined();
  });
});

describe('findSizeCandidates', () => {
  it('lists padded layout for format_test NV12 size', () => {
    const size = 2506752;
    const list = findSizeCandidates(size, 'nv12');
    expect(list.some((c) => c.width === 1440 && c.height === 1080 && c.strideY === 1536 && c.strideH === 1088)).toBe(
      true
    );
  });

  it('lists padded P010 layout', () => {
    const size = 5013504;
    const list = findSizeCandidates(size, 'p010');
    expect(list.some((c) => c.width === 1440 && c.height === 1080 && c.strideY === 3072 && c.strideH === 1088)).toBe(
      true
    );
  });
});

describe('resolveParams', () => {
  it('warns on size mismatch and offers suggestions', () => {
    const fileSize = calcFrameSize('nv12', 1440, 1080, 1536, 1088);
    const { warnings, suggestions, sizeMismatch } = resolveParams(fileSize, {
      width: 1440,
      height: 1080,
      // wrong: missing stride padding
      format: 'nv12',
      matrix: 'bt601',
    });
    expect(sizeMismatch).toBe(true);
    expect(warnings.some((w) => w.includes('Size mismatch'))).toBe(true);
    expect(suggestions.some((s) => s.strideY === 1536 && s.strideH === 1088)).toBe(true);
  });

  it('infers when size missing', () => {
    const size = calcFrameSize('i420', 640, 480);
    const { params, needsManualSize } = resolveParams(size, {
      format: 'i420',
      matrix: 'bt601',
    });
    expect(needsManualSize).toBe(false);
    expect(params.width).toBe(640);
    expect(params.height).toBe(480);
  });

  it('keeps dual-size stride from filename', () => {
    const size = calcFrameSize('nv12', 1440, 1080, 1536, 1088);
    const { params, warnings, sizeMismatch } = resolveParams(size, {
      width: 1440,
      height: 1080,
      strideY: 1536,
      strideH: 1088,
      format: 'nv12',
      matrix: 'bt601',
    });
    expect(params.strideY).toBe(1536);
    expect(params.strideH).toBe(1088);
    expect(sizeMismatch).toBe(false);
    expect(warnings.some((w) => w.includes('Size mismatch'))).toBe(false);
  });
});
