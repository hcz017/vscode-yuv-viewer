import { DEFAULT_MATRIX } from '../shared/types';
import type { FrameParams, YuvFormat } from '../shared/types';
import { parseFilenameMeta } from './filenameParser';
import { resolveParams, type SizeSuggestion } from './sizeInfer';

export interface OpenResolveResult {
  params: FrameParams;
  warnings: string[];
  needsManualSize: boolean;
  suggestions: SizeSuggestion[];
  sizeMismatch: boolean;
}

export function resolveOpenParams(fileName: string, fileSize: number, formatOverride?: YuvFormat): OpenResolveResult {
  const parsed = parseFilenameMeta(fileName);
  return resolveParams(fileSize, {
    width: parsed.width,
    height: parsed.height,
    strideY: parsed.strideY,
    strideH: parsed.strideH,
    format: formatOverride ?? parsed.format ?? 'nv12',
    matrix: parsed.matrix ?? DEFAULT_MATRIX,
  });
}
