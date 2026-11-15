import type { ColorMatrix, FrameParams, YuvFormat } from '../shared/types';
import { calcFrameSize, defaultStrides, pixelStrideToBytes, uvStride, calcFrameSizeFromParams } from './frameSize';

/** Common visible resolutions (width, height). */
export const COMMON_RESOLUTIONS: ReadonlyArray<readonly [number, number]> = [
  [176, 144],
  [320, 240],
  [352, 240],
  [352, 288],
  [480, 270],
  [480, 320],
  [640, 360],
  [640, 480],
  [720, 480],
  [720, 576],
  [800, 480],
  [800, 600],
  [960, 540],
  [1024, 576],
  [1024, 768],
  [1280, 720],
  [1280, 800],
  [1280, 960],
  [1366, 768],
  [1440, 900],
  [1440, 1080],
  [1600, 900],
  [1600, 1200],
  [1920, 1080],
  [1920, 1200],
  [2048, 1080],
  [2048, 1536],
  [2560, 1440],
  [3840, 2160],
  [4096, 2160],
  [7680, 4320],
];

const ALIGNMENTS = [128, 64, 32, 16, 8] as const;

const COMMON_SET = new Set(COMMON_RESOLUTIONS.map(([w, h]) => `${w}x${h}`));

export interface InferResult {
  width: number;
  height: number;
  strideY: number;
  strideH: number;
}

/** Ranked layout suggestion (also used in host↔webview messages). */
export interface SizeSuggestion extends InferResult {
  label: string;
  score?: number;
}

export function suggestionLabel(s: InferResult, format: YuvFormat): string {
  const strideW = format === 'p010' ? Math.floor(s.strideY / 2) : s.strideY;
  if (s.strideY === pixelStrideToBytes(format, s.width) && s.strideH === s.height) {
    return `${s.width}x${s.height}`;
  }
  return `${s.width}x${s.height} (stride ${strideW}x${s.strideH})`;
}

/**
 * Exact buffer layouts matching fileSize, ranked for the given format.
 */
export function findSizeCandidates(fileSize: number, format: YuvFormat, limit = 12): SizeSuggestion[] {
  if (fileSize <= 0) {
    return [];
  }

  const scored = new Map<string, SizeSuggestion>();

  const add = (r: InferResult, bonus = 0): void => {
    if (r.width < 2 || r.height < 2 || r.width > 16384 || r.height > 16384) {
      return;
    }
    if (r.width % 2 !== 0 || r.height % 2 !== 0 || r.strideH % 2 !== 0) {
      return;
    }
    if (r.strideH < r.height) {
      return;
    }
    const minY = pixelStrideToBytes(format, r.width);
    if (r.strideY < minY) {
      return;
    }
    if (calcFrameSize(format, r.width, r.height, r.strideY, r.strideH) !== fileSize) {
      return;
    }
    const key = `${r.width}x${r.height}:${r.strideY}x${r.strideH}`;
    const score = scoreCandidate(r, format) + bonus;
    const prev = scored.get(key);
    if (!prev || score > (prev.score ?? 0)) {
      scored.set(key, { ...r, score, label: suggestionLabel(r, format) });
    }
  };

  for (const [w, h] of COMMON_RESOLUTIONS) {
    add({ width: w, height: h, ...defaultStrides(format, w, h) }, 50);
  }

  for (const [w, h] of COMMON_RESOLUTIONS) {
    for (const align of ALIGNMENTS) {
      const strideW = alignUp(w, align);
      const sy = pixelStrideToBytes(format, strideW);
      add({ width: w, height: h, strideY: sy, strideH: h }, 40);
      for (const hAlign of [16, 8] as const) {
        const sh = alignUp(h, hAlign);
        if (sh !== h || strideW !== w) {
          add({ width: w, height: h, strideY: sy, strideH: sh }, 48);
        }
      }
    }
  }

  for (const pair of factorStridePairs(fileSize, format)) {
    const strideW = format === 'p010' ? Math.floor(pair.strideY / 2) : pair.strideY;
    add({ width: strideW, height: pair.strideH, strideY: pair.strideY, strideH: pair.strideH }, 10);
    for (const [w, h] of COMMON_RESOLUTIONS) {
      if (w <= strideW && h <= pair.strideH) {
        add({ width: w, height: h, strideY: pair.strideY, strideH: pair.strideH }, 30);
      }
    }
  }

  // Tight packs for 16-aligned widths only (fallback when factorization + commons miss).
  for (let w = 16; w <= 4096; w += 16) {
    const sy = pixelStrideToBytes(format, w);
    const h = heightFromSize(fileSize, format, sy);
    if (h !== undefined && h >= 16 && h <= 8192 && h % 2 === 0) {
      add({ width: w, height: h, strideY: sy, strideH: h }, 5);
    }
  }

  return [...scored.values()].sort((a, b) => (b.score ?? 0) - (a.score ?? 0)).slice(0, limit);
}

export function inferSizeFromFileSize(
  fileSize: number,
  format: YuvFormat,
  strideYHint?: number
): InferResult | undefined {
  const candidates = findSizeCandidates(fileSize, format, 20);
  if (strideYHint !== undefined) {
    const matched = candidates.find((c) => c.strideY === strideYHint);
    if (matched) {
      return matched;
    }
  }
  return candidates[0];
}

function alignUp(value: number, align: number): number {
  return Math.ceil(value / align) * align;
}

function scoreCandidate(r: InferResult, format: YuvFormat): number {
  const strideW = format === 'p010' ? Math.floor(r.strideY / 2) : r.strideY;
  const padW = strideW - r.width;
  const padH = r.strideH - r.height;
  let score = 0;

  // Prefer known resolutions
  if (COMMON_SET.has(`${r.width}x${r.height}`)) {
    score += 100;
  }

  // Prefer small padding
  score += Math.max(0, 40 - padW - padH);

  // Prefer 16:9 / 4:3 / 3:2 aspects
  const aspect = r.width / r.height;
  const aspectScores = [16 / 9, 4 / 3, 3 / 2, 5 / 4, 1];
  const bestAspect = Math.min(...aspectScores.map((a) => Math.abs(aspect - a)));
  score += Math.max(0, 30 - bestAspect * 100);

  // Prefer power-of-two-ish stride alignment
  for (const a of [64, 32, 16]) {
    if (strideW % a === 0) {
      score += 8;
      break;
    }
  }
  if (r.strideH % 16 === 0) {
    score += 4;
  }

  // Slightly prefer landscape
  if (r.width >= r.height) {
    score += 2;
  }

  return score;
}

/**
 * Factor fileSize into (strideY, strideH) for 4:2:0 layouts where
 * size = strideY * strideH * 3/2.
 */
function factorStridePairs(
  fileSize: number,
  format: YuvFormat
): Array<{ strideY: number; strideH: number }> {
  if ((fileSize * 2) % 3 !== 0) {
    return [];
  }
  const product = (fileSize * 2) / 3;
  if (!Number.isInteger(product) || product <= 0) {
    return [];
  }

  const pairs: Array<{ strideY: number; strideH: number }> = [];
  const maxSy = format === 'p010' ? 8192 * 2 : 8192;
  const minSy = format === 'p010' ? 32 : 16;
  const root = Math.floor(Math.sqrt(product));

  for (let a = 1; a <= root; a++) {
    if (product % a !== 0) {
      continue;
    }
    const b = product / a;
    for (const [sy, sh] of [
      [a, b],
      [b, a],
    ] as const) {
      if (sh < 16 || sh > 8192 || sh % 2 !== 0) {
        continue;
      }
      if (sy < minSy || sy > maxSy || !Number.isInteger(sy)) {
        continue;
      }
      if (format === 'p010' && sy % 2 !== 0) {
        continue;
      }
      const visibleW = format === 'p010' ? sy / 2 : sy;
      if (calcFrameSize(format, visibleW, sh, sy, sh) === fileSize) {
        pairs.push({ strideY: sy, strideH: sh });
      }
    }
  }
  return pairs;
}

function heightFromSize(fileSize: number, format: YuvFormat, strideY: number): number | undefined {
  const strideUV = uvStride(format, strideY);
  let denom: number;
  switch (format) {
    case 'nv12':
    case 'nv21':
    case 'p010':
      denom = strideY + strideUV / 2;
      break;
    case 'i420':
    case 'yv12':
      denom = strideY + strideUV;
      break;
    default: {
      const _exhaustive: never = format;
      return _exhaustive;
    }
  }
  if (denom <= 0) {
    return undefined;
  }
  const h = fileSize / denom;
  if (!Number.isInteger(h)) {
    return undefined;
  }
  return h;
}

export function resolveParams(
  fileSize: number,
  partial: {
    width?: number;
    height?: number;
    strideY?: number;
    strideH?: number;
    format: YuvFormat;
    matrix: ColorMatrix;
  }
): {
  params: FrameParams;
  warnings: string[];
  needsManualSize: boolean;
  suggestions: SizeSuggestion[];
  sizeMismatch: boolean;
} {
  const warnings: string[] = [];
  let width = partial.width;
  let height = partial.height;
  let strideY = partial.strideY;
  let strideH = partial.strideH;
  let needsManualSize = false;
  let sizeMismatch = false;
  let suggestions: SizeSuggestion[] = [];

  const hasFilenameSize = width !== undefined && height !== undefined;

  if (!hasFilenameSize) {
    suggestions = findSizeCandidates(fileSize, partial.format);
    const inferred =
      strideY !== undefined
        ? suggestions.find((s) => s.strideY === strideY) ?? suggestions[0]
        : suggestions[0];
    if (inferred) {
      width = inferred.width;
      height = inferred.height;
      strideY = strideY ?? inferred.strideY;
      strideH = strideH ?? inferred.strideH;
      warnings.push(`Inferred ${suggestionLabel(inferred, partial.format)} from file size.`);
      if (suggestions.length > 1) {
        warnings.push(`Other matches available — pick one below if this looks wrong.`);
      }
    } else {
      needsManualSize = true;
      width = width ?? 0;
      height = height ?? 0;
      warnings.push('Could not infer width/height from file size. Please enter them manually.');
    }
  }

  const w = width ?? 0;
  const h = height ?? 0;
  const strides = defaultStrides(partial.format, Math.max(w, 2), Math.max(h, 2), strideY, strideH);
  const params: FrameParams = {
    width: w,
    height: h,
    strideY: strideY ?? strides.strideY,
    strideH: strideH ?? strides.strideH,
    format: partial.format,
    matrix: partial.matrix,
  };

  if (w > 0 && h > 0) {
    const expected = calcFrameSizeFromParams(params);
    if (expected !== fileSize) {
      sizeMismatch = true;
      if (suggestions.length === 0) {
        suggestions = findSizeCandidates(fileSize, partial.format);
      }
      warnings.push(
        `Size mismatch: current params expect ${expected} bytes, file has ${fileSize} bytes.`
      );
      if (suggestions.length > 0) {
        warnings.push(`Suggested layouts from file size — click to apply:`);
      } else {
        warnings.push('No exact layout matched file size; enter W/H/stride manually.');
        needsManualSize = true;
      }
    } else if (hasFilenameSize) {
      suggestions = [];
    }
  }

  return { params, warnings, needsManualSize, suggestions, sizeMismatch };
}
