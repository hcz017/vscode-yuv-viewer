export type YuvFormat = 'nv12' | 'nv21' | 'yv12' | 'i420' | 'p010';
export type ColorMatrix = 'bt601' | 'bt709';

export interface FrameParams {
  width: number;
  height: number;
  /** Y plane row stride in bytes */
  strideY: number;
  /** Stored / aligned height in rows (may be > height). UV planes follow after strideY * strideH. */
  strideH: number;
  format: YuvFormat;
  matrix: ColorMatrix;
}

export interface PartialFrameParams {
  width?: number;
  height?: number;
  strideY?: number;
  strideH?: number;
  /** Aligned width in pixels from filename (converted to strideY by format). */
  strideW?: number;
  format?: YuvFormat;
  matrix?: ColorMatrix;
}

export interface PixelYuv {
  y: number;
  u: number;
  v: number;
}

export interface PixelBgr {
  b: number;
  g: number;
  r: number;
}

export interface SizeSuggestionMsg {
  width: number;
  height: number;
  strideY: number;
  strideH: number;
  label: string;
}

/** Messages: Extension Host -> Webview */
export type HostToWebviewMessage =
  | {
      type: 'load';
      side: 'left' | 'right';
      uri: string;
      fileName: string;
      bytes: ArrayBuffer;
      params: FrameParams;
      warnings: string[];
      suggestions: SizeSuggestionMsg[];
    }
  | {
      type: 'loadError';
      side: 'left' | 'right';
      message: string;
    };

/** Messages: Webview -> Extension Host */
export type WebviewToHostMessage =
  | { type: 'ready' }
  | { type: 'requestCompare' };

export const DEFAULT_MATRIX: ColorMatrix = 'bt601';
export const DEFAULT_FORMAT: YuvFormat = 'nv12';
export const WORKER_PIXEL_THRESHOLD = 1_000_000;
