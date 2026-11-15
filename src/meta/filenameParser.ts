import {
  DEFAULT_FORMAT,
  DEFAULT_MATRIX,
  type PartialFrameParams,
  type YuvFormat,
} from '../shared/types';
import { pixelStrideToBytes } from './frameSize';

const FORMAT_KEYWORDS: YuvFormat[] = ['nv12', 'nv21', 'yv12', 'i420', 'p010'];

const EXT_TO_FORMAT: Record<string, YuvFormat> = {
  '.nv12': 'nv12',
  '.nv21': 'nv21',
  '.yv12': 'yv12',
  '.i420': 'i420',
  '.p010': 'p010',
  '.yuv': DEFAULT_FORMAT,
};

function extname(fileName: string): string {
  const i = fileName.lastIndexOf('.');
  if (i < 0) {
    return '';
  }
  return fileName.slice(i).toLowerCase();
}

function basename(fileName: string): string {
  const parts = fileName.replace(/\\/g, '/').split('/');
  return parts[parts.length - 1] ?? fileName;
}

export function parseFormatFromExtension(fileName: string): YuvFormat {
  const ext = extname(basename(fileName));
  return EXT_TO_FORMAT[ext] ?? DEFAULT_FORMAT;
}

/**
 * Parse WxH / stride from filename.
 *
 * Conventions (from real dumps):
 * - `1440x1080_1536x1088` → visible 1440x1080, strideW=1536, strideH=1088
 * - `1440_1080_1536_1088` → same
 * - When two size tokens appear, the later one is stride (aligned W×H).
 * - `stride2048` / `s2048` → strideW in pixels (byte stride depends on format)
 */
export function parseFilenameMeta(fileName: string): PartialFrameParams {
  const name = basename(fileName);
  const stem = name.replace(/\.[^.]+$/, '');
  const lower = stem.toLowerCase();
  const result: PartialFrameParams = {
    format: parseFormatFromExtension(name),
    matrix: DEFAULT_MATRIX,
  };

  for (const fmt of FORMAT_KEYWORDS) {
    if (lower.includes(fmt)) {
      result.format = fmt;
      break;
    }
  }

  const format = result.format ?? DEFAULT_FORMAT;

  // Prefer explicit wNN_hNN
  const whNamed = stem.match(/(?:^|[^a-z0-9])w(\d{2,5})[_\-]?h(\d{2,5})(?:[^0-9]|$)/i);
  if (whNamed) {
    result.width = Number(whNamed[1]);
    result.height = Number(whNamed[2]);
  }

  // All A×B / A*B pairs (x/X/×/*)
  const pairs = [...stem.matchAll(/(\d{2,5})\s*[xX×*]\s*(\d{2,5})/g)].map((m) => ({
    w: Number(m[1]),
    h: Number(m[2]),
    index: m.index ?? 0,
  }));

  if (pairs.length >= 2) {
    const vis = pairs[0]!;
    const stride = pairs[1]!;
    result.width = vis.w;
    result.height = vis.h;
    result.strideW = stride.w;
    result.strideH = stride.h;
    result.strideY = pixelStrideToBytes(format, stride.w);
  } else if (pairs.length === 1 && result.width === undefined) {
    result.width = pairs[0]!.w;
    result.height = pairs[0]!.h;
  }

  // Four underscore-separated numbers: W_H_strideW_strideH
  if (result.strideW === undefined) {
    const four = stem.match(/(?:^|[^0-9])(\d{2,5})_(\d{2,5})_(\d{2,5})_(\d{2,5})(?:[^0-9]|$)/);
    if (four) {
      const w = Number(four[1]);
      const h = Number(four[2]);
      const sw = Number(four[3]);
      const sh = Number(four[4]);
      if (sw >= w && sh >= h) {
        result.width = w;
        result.height = h;
        result.strideW = sw;
        result.strideH = sh;
        result.strideY = pixelStrideToBytes(format, sw);
      }
    }
  }

  // Single W_H if still missing dims
  if (result.width === undefined || result.height === undefined) {
    const two = stem.match(/(?:^|[^0-9])(\d{2,5})_(\d{2,5})(?:[^0-9]|$)/);
    if (two) {
      result.width = Number(two[1]);
      result.height = Number(two[2]);
    }
  }

  // Explicit stride / s token (pixel stride unless already set)
  if (result.strideY === undefined) {
    const strideMatch = lower.match(/(?:^|[^a-z])(?:stride|s)(\d{2,5})(?:[^0-9]|$)/);
    if (strideMatch) {
      const sw = Number(strideMatch[1]);
      if (sw > 0) {
        result.strideW = sw;
        result.strideY = pixelStrideToBytes(format, sw);
      }
    }
  }

  return result;
}
