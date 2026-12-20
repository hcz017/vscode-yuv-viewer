import type { ColorMatrix, FrameParams, SizeSuggestionMsg, YuvFormat } from '../../src/shared/types';
import { defaultStrides } from '../../src/meta/frameSize';

export interface PaneControls {
  root: HTMLElement;
  fileLabel: HTMLElement;
  format: HTMLSelectElement;
  width: HTMLInputElement;
  height: HTMLInputElement;
  strideY: HTMLInputElement;
  strideH: HTMLInputElement;
  matrix: HTMLSelectElement;
  syncZoom: HTMLInputElement;
  syncZoomLabel: HTMLLabelElement;
  warn: HTMLElement;
  warnTimer?: number;
  suggestions: HTMLElement;
  fitBtn: HTMLButtonElement;
  pctBtn: HTMLButtonElement;
  compareBtn: HTMLButtonElement;
}

export function createToolbar(container: HTMLElement): {
  globalBar: HTMLElement;
  holdAbBtn: HTMLButtonElement;
} {
  const globalBar = el('div', 'toolbar');
  globalBar.style.display = 'none';

  const holdAbBtn = document.createElement('button');
  holdAbBtn.className = 'secondary';
  holdAbBtn.textContent = 'Hold A/B';
  holdAbBtn.title = 'Hold to show the right image on the left; release to restore';
  holdAbBtn.style.display = 'none';
  holdAbBtn.disabled = true;

  const grow = el('div', 'grow');
  globalBar.append(grow, holdAbBtn);
  container.appendChild(globalBar);
  return { globalBar, holdAbBtn };
}

export function createPane(side: 'left' | 'right'): {
  pane: HTMLElement;
  controls: PaneControls;
  canvasWrap: HTMLElement;
  canvas: HTMLCanvasElement;
  probe: HTMLElement;
} {
  const pane = el('div', side === 'right' ? 'pane hidden' : 'pane');
  pane.dataset.side = side;

  const controlsRoot = el('div', 'toolbar');
  const fileLabel = el('div', 'pane-title');
  fileLabel.textContent = side === 'left' ? 'Left' : 'Right';

  const format = select('format', [
    ['nv12', 'NV12'],
    ['nv21', 'NV21'],
    ['yv12', 'YV12'],
    ['i420', 'I420'],
    ['p010', 'P010'],
  ]);
  const width = num('width', 0);
  const height = num('height', 0);
  const strideY = num('strideY', 0);
  const strideH = num('strideH', 0);
  const matrix = select('matrix', [
    ['bt601', 'BT601'],
    ['bt709', 'BT709'],
  ]);
  const syncZoom = document.createElement('input');
  syncZoom.type = 'checkbox';
  syncZoom.checked = true;
  syncZoom.id = `sync-${side}`;
  const syncZoomLabel = labelWrap('Sync zoom', syncZoom);
  syncZoomLabel.style.display = 'none';

  const fitBtn = document.createElement('button');
  fitBtn.className = 'secondary';
  fitBtn.textContent = 'Fit';
  const pctBtn = document.createElement('button');
  pctBtn.className = 'secondary';
  pctBtn.textContent = '100%';

  const compareBtn = document.createElement('button');
  compareBtn.className = 'secondary';
  compareBtn.textContent = 'Compare';
  compareBtn.title = 'Compare with another YUV file';
  compareBtn.style.display = side === 'left' ? '' : 'none';
  compareBtn.disabled = true;

  controlsRoot.append(
    labelWrap('Fmt', format),
    labelWrap('W', width),
    labelWrap('H', height),
    labelWrap('stride', strideY),
    labelWrap('strideH', strideH),
    labelWrap('Matrix', matrix),
    syncZoomLabel,
    fitBtn,
    pctBtn,
    compareBtn
  );

  const warn = el('div', 'warn');
  warn.style.display = 'none';
  const suggestions = el('div', 'suggestions');
  suggestions.style.display = 'none';

  const canvasWrap = el('div', 'canvas-wrap');
  const canvas = document.createElement('canvas');
  canvas.className = 'view';
  canvasWrap.append(canvas, warn);

  const probe = el('div', 'probe');
  probe.textContent = 'Move cursor to inspect pixels';

  // fileLabel kept for API/state but not shown in the UI
  fileLabel.style.display = 'none';
  pane.append(controlsRoot, suggestions, canvasWrap, probe);

  const controls: PaneControls = {
    root: controlsRoot,
    fileLabel,
    format,
    width,
    height,
    strideY,
    strideH,
    matrix,
    syncZoom,
    syncZoomLabel,
    warn,
    suggestions,
    fitBtn,
    pctBtn,
    compareBtn,
  };

  return { pane, controls, canvasWrap, canvas, probe };
}

export function readParamsFromControls(c: PaneControls): FrameParams {
  const format = c.format.value as YuvFormat;
  const width = Number(c.width.value) || 0;
  const height = Number(c.height.value) || 0;
  let strideY = Number(c.strideY.value) || 0;
  let strideH = Number(c.strideH.value) || 0;
  if (width > 0) {
    const d = defaultStrides(format, width, Math.max(height, 2), strideY || undefined, strideH || undefined);
    if (strideY <= 0) {
      strideY = d.strideY;
    }
    if (strideH <= 0) {
      strideH = d.strideH;
    }
  }
  return {
    format,
    width,
    height,
    strideY,
    strideH,
    matrix: c.matrix.value as ColorMatrix,
  };
}

export function writeParamsToControls(
  c: PaneControls,
  params: FrameParams,
  _fileName: string,
  warnings: string[],
  suggestionList: SizeSuggestionMsg[] = [],
  onPickSuggestion?: (s: SizeSuggestionMsg) => void
): void {
  c.format.value = params.format;
  c.width.value = String(params.width || '');
  c.height.value = String(params.height || '');
  c.strideY.value = String(params.strideY || '');
  c.strideH.value = String(params.strideH || '');
  c.matrix.value = params.matrix;
  setWarn(c, warnings.length ? warnings.join(' ') : undefined);
  renderSizeSuggestions(c, suggestionList, onPickSuggestion);
}

/** Notifications overlay the canvas and hide themselves so they never steady-state shift layout. */
const WARN_VISIBLE_MS = 5000;

export function setWarn(c: PaneControls, message?: string): void {
  if (c.warnTimer !== undefined) {
    window.clearTimeout(c.warnTimer);
    c.warnTimer = undefined;
  }
  if (message) {
    c.warn.style.display = 'block';
    c.warn.textContent = message;
    c.warnTimer = window.setTimeout(() => {
      c.warnTimer = undefined;
      c.warn.style.display = 'none';
    }, WARN_VISIBLE_MS);
  } else {
    c.warn.style.display = 'none';
    c.warn.textContent = '';
  }
}

export function renderSizeSuggestions(
  c: PaneControls,
  suggestionList: SizeSuggestionMsg[],
  onPickSuggestion?: (s: SizeSuggestionMsg) => void
): void {
  c.suggestions.replaceChildren();
  if (suggestionList.length === 0 || !onPickSuggestion) {
    c.suggestions.style.display = 'none';
    return;
  }
  c.suggestions.style.display = 'flex';
  for (const s of suggestionList) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = s.label;
    btn.title = `Apply ${s.label}`;
    btn.addEventListener('click', () => onPickSuggestion(s));
    c.suggestions.appendChild(btn);
  }
}

export function applySuggestionToControls(c: PaneControls, s: SizeSuggestionMsg): void {
  c.width.value = String(s.width);
  c.height.value = String(s.height);
  c.strideY.value = String(s.strideY);
  c.strideH.value = String(s.strideH);
}

function el(tag: string, className: string): HTMLElement {
  const n = document.createElement(tag);
  if (className) {
    n.className = className;
  }
  return n;
}

function num(name: string, value: number): HTMLInputElement {
  const i = document.createElement('input');
  i.type = 'number';
  i.name = name;
  i.value = value ? String(value) : '';
  i.min = '0';
  return i;
}

function select(name: string, options: [string, string][]): HTMLSelectElement {
  const s = document.createElement('select');
  s.name = name;
  for (const [v, label] of options) {
    const o = document.createElement('option');
    o.value = v;
    o.textContent = label;
    s.appendChild(o);
  }
  return s;
}

function labelWrap(text: string, control: HTMLElement): HTMLLabelElement {
  const l = document.createElement('label');
  l.append(text, control);
  return l;
}

/** When format/width/height change, fill missing stride defaults. */
export function bindStrideDefaults(c: PaneControls): void {
  const refresh = (): void => {
    const format = c.format.value as YuvFormat;
    const width = Number(c.width.value) || 0;
    const height = Number(c.height.value) || 0;
    if (width <= 0) {
      return;
    }
    const d = defaultStrides(
      format,
      width,
      Math.max(height, 2),
      Number(c.strideY.value) || undefined,
      Number(c.strideH.value) || undefined
    );
    if (!c.strideY.value) {
      c.strideY.value = String(d.strideY);
    }
    if (!c.strideH.value) {
      c.strideH.value = String(d.strideH);
    }
  };
  c.format.addEventListener('change', refresh);
  c.width.addEventListener('change', refresh);
  c.height.addEventListener('change', refresh);
}
