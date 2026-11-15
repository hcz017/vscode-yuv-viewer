import { describe, expect, it } from 'vitest';
import { writeYuvToRgba, yuvToRgb } from '../media/webview/decoder/color';
import { decodeToRgba } from '../media/webview/decoder/decode';
import { maxChannelValue, sampleYuv } from '../media/webview/decoder/sample';
import type { ColorMatrix, FrameParams, YuvFormat } from '../src/shared/types';

describe('writeYuvToRgba', () => {
  it('matches yuvToRgb for 8-bit and 10-bit samples', () => {
    const samples: Array<[number, number, number, ColorMatrix, number]> = [
      [0, 128, 128, 'bt601', 255],
      [255, 128, 128, 'bt601', 255],
      [16, 100, 200, 'bt601', 255],
      [180, 90, 160, 'bt709', 255],
      [512, 512, 512, 'bt601', 1023],
      [64, 400, 300, 'bt709', 1023],
    ];
    for (const [y, u, v, matrix, maxV] of samples) {
      const expected = yuvToRgb(y, u, v, matrix, maxV);
      const rgba = new Uint8ClampedArray(4);
      writeYuvToRgba(rgba, 0, y, u, v, matrix, maxV);
      expect(rgba[0]).toBe(expected.r);
      expect(rgba[1]).toBe(expected.g);
      expect(rgba[2]).toBe(expected.b);
      expect(rgba[3]).toBe(255);
    }
  });
});

describe('yuvToRgb full range', () => {
  it('maps black and white for bt601', () => {
    const black = yuvToRgb(0, 128, 128, 'bt601', 255);
    expect(black.r).toBe(0);
    expect(black.g).toBe(0);
    expect(black.b).toBe(0);

    const white = yuvToRgb(255, 128, 128, 'bt601', 255);
    expect(white.r).toBe(255);
    expect(white.g).toBe(255);
    expect(white.b).toBe(255);
  });

  it('maps mid gray for bt709', () => {
    const g = yuvToRgb(128, 128, 128, 'bt709', 255);
    expect(g.r).toBe(128);
    expect(g.g).toBe(128);
    expect(g.b).toBe(128);
  });
});

describe('sample and decode NV12', () => {
  it('decodes solid gray 2x2 NV12', () => {
    const bytes = new Uint8Array([128, 128, 128, 128, 128, 128]);
    const params: FrameParams = {
      width: 2,
      height: 2,
      strideY: 2,
      strideH: 2,
      format: 'nv12',
      matrix: 'bt601',
    };
    const yuv = sampleYuv(bytes.buffer, params, 0, 0);
    expect(yuv).toEqual({ y: 128, u: 128, v: 128 });
    const { rgba } = decodeToRgba(bytes.buffer, params);
    expect(rgba[0]).toBe(128);
    expect(rgba[1]).toBe(128);
    expect(rgba[2]).toBe(128);
    expect(rgba[3]).toBe(255);
  });

  it('uses strideH for UV plane offset', () => {
    // visible 2x2, strideY=4, strideH=4 → Y plane 16 bytes, then UV
    const buf = new Uint8Array(4 * 4 + 4 * 2);
    buf.fill(10, 0, 16);
    buf[0] = 20; // y(0,0)
    // UV at offset 16
    buf[16] = 100;
    buf[17] = 200;
    const params: FrameParams = {
      width: 2,
      height: 2,
      strideY: 4,
      strideH: 4,
      format: 'nv12',
      matrix: 'bt601',
    };
    expect(sampleYuv(buf.buffer, params, 0, 0)).toEqual({ y: 20, u: 100, v: 200 });
  });
});

describe('NV21 / I420 / YV12 / P010 sampling', () => {
  it('samples NV21 VU order', () => {
    const bytes = new Uint8Array([10, 10, 10, 10, 200, 100]);
    const params: FrameParams = {
      width: 2,
      height: 2,
      strideY: 2,
      strideH: 2,
      format: 'nv21',
      matrix: 'bt601',
    };
    expect(sampleYuv(bytes.buffer, params, 0, 0)).toEqual({ y: 10, u: 100, v: 200 });
  });

  it('samples I420 planes', () => {
    const bytes = new Uint8Array([1, 2, 3, 4, 50, 60]);
    const params: FrameParams = {
      width: 2,
      height: 2,
      strideY: 2,
      strideH: 2,
      format: 'i420',
      matrix: 'bt601',
    };
    expect(sampleYuv(bytes.buffer, params, 1, 1)).toEqual({ y: 4, u: 50, v: 60 });
  });

  it('samples YV12 planes', () => {
    const bytes = new Uint8Array([1, 2, 3, 4, 60, 50]);
    const params: FrameParams = {
      width: 2,
      height: 2,
      strideY: 2,
      strideH: 2,
      format: 'yv12',
      matrix: 'bt601',
    };
    expect(sampleYuv(bytes.buffer, params, 0, 0)).toEqual({ y: 1, u: 50, v: 60 });
  });

  it('samples P010 high-10 bits', () => {
    const b = new ArrayBuffer(12);
    const view = new DataView(b);
    const pack = (v: number) => (v & 0x3ff) << 6;
    view.setUint16(0, pack(512), true);
    view.setUint16(2, pack(512), true);
    view.setUint16(4, pack(512), true);
    view.setUint16(6, pack(512), true);
    view.setUint16(8, pack(400), true);
    view.setUint16(10, pack(300), true);
    const params: FrameParams = {
      width: 2,
      height: 2,
      strideY: 4,
      strideH: 2,
      format: 'p010',
      matrix: 'bt601',
    };
    expect(sampleYuv(b, params, 0, 0)).toEqual({ y: 512, u: 400, v: 300 });
  });
});

function referenceRgba(bytes: ArrayBuffer, params: FrameParams): Uint8ClampedArray {
  const { width, height } = params;
  const rgba = new Uint8ClampedArray(width * height * 4);
  const maxV = maxChannelValue(params.format);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const yuv = sampleYuv(bytes, params, x, y);
      if (!yuv) {
        continue;
      }
      const { r, g, b } = yuvToRgb(yuv.y, yuv.u, yuv.v, params.matrix, maxV);
      const i = (y * width + x) * 4;
      rgba[i] = r;
      rgba[i + 1] = g;
      rgba[i + 2] = b;
      rgba[i + 3] = 255;
    }
  }
  return rgba;
}

function expectDecodeMatchesReference(bytes: ArrayBuffer, params: FrameParams): void {
  const { rgba } = decodeToRgba(bytes, params);
  expect(rgba).toEqual(referenceRgba(bytes, params));
}

describe('decodeToRgba matches per-pixel sample + yuvToRgb', () => {
  it('decodes colored NV12 with stride and both matrices', () => {
    const strideY = 6;
    const strideH = 4;
    const buf = new Uint8Array(strideY * strideH + strideY * 2);
    buf[0] = 16;
    buf[1] = 80;
    buf[strideY] = 200;
    buf[strideY + 1] = 40;
    buf[strideY * strideH] = 90;
    buf[strideY * strideH + 1] = 180;
    const base: Omit<FrameParams, 'matrix'> = {
      width: 4,
      height: 2,
      strideY,
      strideH,
      format: 'nv12',
    };
    expectDecodeMatchesReference(buf.buffer, { ...base, matrix: 'bt601' });
    expectDecodeMatchesReference(buf.buffer, { ...base, matrix: 'bt709' });
  });

  it('decodes NV21 / I420 / YV12 / P010', () => {
    const cases: Array<{ format: YuvFormat; bytes: ArrayBuffer; strideY: number }> = [
      { format: 'nv21', bytes: new Uint8Array([16, 80, 200, 40, 180, 90]).buffer, strideY: 2 },
      { format: 'i420', bytes: new Uint8Array([16, 80, 200, 40, 90, 180]).buffer, strideY: 2 },
      { format: 'yv12', bytes: new Uint8Array([16, 80, 200, 40, 180, 90]).buffer, strideY: 2 },
    ];
    for (const c of cases) {
      expectDecodeMatchesReference(c.bytes, {
        width: 2,
        height: 2,
        strideY: c.strideY,
        strideH: 2,
        format: c.format,
        matrix: 'bt601',
      });
    }

    const p010 = new ArrayBuffer(12);
    const view = new DataView(p010);
    const pack = (v: number) => (v & 0x3ff) << 6;
    view.setUint16(0, pack(64), true);
    view.setUint16(2, pack(800), true);
    view.setUint16(4, pack(200), true);
    view.setUint16(6, pack(100), true);
    view.setUint16(8, pack(400), true);
    view.setUint16(10, pack(300), true);
    expectDecodeMatchesReference(p010, {
      width: 2,
      height: 2,
      strideY: 4,
      strideH: 2,
      format: 'p010',
      matrix: 'bt709',
    });
  });
});
