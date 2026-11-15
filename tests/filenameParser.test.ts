import { describe, expect, it } from 'vitest';
import { parseFilenameMeta, parseFormatFromExtension } from '../src/meta/filenameParser';
import { calcFrameSize } from '../src/meta/frameSize';
import { resolveOpenParams } from '../src/meta/resolveOpenParams';

describe('parseFormatFromExtension', () => {
  it('maps known extensions', () => {
    expect(parseFormatFromExtension('a.nv12')).toBe('nv12');
    expect(parseFormatFromExtension('a.NV21')).toBe('nv21');
    expect(parseFormatFromExtension('a.yv12')).toBe('yv12');
    expect(parseFormatFromExtension('a.i420')).toBe('i420');
    expect(parseFormatFromExtension('a.p010')).toBe('p010');
    expect(parseFormatFromExtension('a.yuv')).toBe('nv12');
  });
});

describe('parseFilenameMeta', () => {
  it('parses WxH patterns', () => {
    expect(parseFilenameMeta('frame_1920x1080.nv12')).toMatchObject({
      width: 1920,
      height: 1080,
      format: 'nv12',
    });
    expect(parseFilenameMeta('w1280_h720.yuv')).toMatchObject({
      width: 1280,
      height: 720,
      format: 'nv12',
    });
    expect(parseFilenameMeta('img_640_480.i420')).toMatchObject({
      width: 640,
      height: 480,
      format: 'i420',
    });
    expect(parseFilenameMeta('pic_800*600.yuv')).toMatchObject({
      width: 800,
      height: 600,
    });
  });

  it('parses dual size: second pair is stride WxH', () => {
    expect(parseFilenameMeta('sample_1440x1080_1536x1088_042128.NV12')).toMatchObject({
      width: 1440,
      height: 1080,
      strideW: 1536,
      strideH: 1088,
      strideY: 1536,
      format: 'nv12',
    });
    expect(parseFilenameMeta('sample_1440x1080_1536x1088_042145.NV21')).toMatchObject({
      width: 1440,
      height: 1080,
      strideY: 1536,
      strideH: 1088,
      format: 'nv21',
    });
  });

  it('parses underscore W_H_strideW_strideH', () => {
    expect(parseFilenameMeta('sample_1440_1080_1536_1088_042110.YV12')).toMatchObject({
      width: 1440,
      height: 1080,
      strideW: 1536,
      strideH: 1088,
      strideY: 1536,
      format: 'yv12',
    });
    expect(parseFilenameMeta('sample_1440_1080_1536_1088_041952.I420')).toMatchObject({
      width: 1440,
      height: 1080,
      strideY: 1536,
      strideH: 1088,
      format: 'i420',
    });
  });

  it('converts pixel stride to byte stride for P010', () => {
    expect(parseFilenameMeta('sample_1440_1080_1536_1088_042017.p010')).toMatchObject({
      width: 1440,
      height: 1080,
      strideW: 1536,
      strideH: 1088,
      strideY: 3072,
      format: 'p010',
    });
  });

  it('parses stride keyword', () => {
    const m = parseFilenameMeta('dump_1920x1080_stride2048_nv21.yuv');
    expect(m).toMatchObject({
      width: 1920,
      height: 1080,
      strideY: 2048,
      format: 'nv21',
    });
  });

  it('defaults matrix to bt601', () => {
    expect(parseFilenameMeta('a.yuv').matrix).toBe('bt601');
  });
});

describe('resolveOpenParams against format_test sizes', () => {
  it('matches NV12 sample byte size with no mismatch', () => {
    const name = 'sample_1440x1080_1536x1088_042128.NV12';
    const size = calcFrameSize('nv12', 1440, 1080, 1536, 1088);
    expect(size).toBe(2506752);
    const { params, warnings } = resolveOpenParams(name, size);
    expect(params).toMatchObject({
      width: 1440,
      height: 1080,
      strideY: 1536,
      strideH: 1088,
      format: 'nv12',
    });
    expect(warnings.some((w) => w.includes('Size mismatch'))).toBe(false);
  });

  it('matches P010 sample byte size', () => {
    const name = 'sample_1440_1080_1536_1088_042017.p010';
    const size = calcFrameSize('p010', 1440, 1080, 3072, 1088);
    expect(size).toBe(5013504);
    const { params, warnings } = resolveOpenParams(name, size);
    expect(params).toMatchObject({
      width: 1440,
      height: 1080,
      strideY: 3072,
      strideH: 1088,
      format: 'p010',
    });
    expect(warnings.some((w) => w.includes('Size mismatch'))).toBe(false);
  });
});
