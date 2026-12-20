import type { FrameParams, HostToWebviewMessage, WebviewToHostMessage } from '../../src/shared/types';
import { calcFrameSizeFromParams, validateStrides } from '../../src/meta/frameSize';
import { findSizeCandidates } from '../../src/meta/sizeInfer';
import { decodeImage, preloadDecoderWorker } from './decoder/decodeClient';
import { syncViewports, updateDualProbe, type ImageSide } from './compare';
import {
  applySuggestionToControls,
  bindStrideDefaults,
  createPane,
  createToolbar,
  readParamsFromControls,
  renderSizeSuggestions,
  setWarn,
  writeParamsToControls,
  type PaneControls,
} from './ui';
import { ViewportController } from './viewport';

declare function acquireVsCodeApi(): {
  postMessage(msg: WebviewToHostMessage): void;
};

const vscode = acquireVsCodeApi();
const boot = document.getElementById('boot');
const app = document.getElementById('app')!;
const workerUri = app.dataset.workerUri ?? '';
if (workerUri) {
  preloadDecoderWorker(workerUri);
}
app.style.display = 'flex';
if (boot) {
  boot.remove();
}

const { globalBar, holdAbBtn } = createToolbar(app);

const stages = document.createElement('div');
stages.className = 'stages';
app.appendChild(stages);

const leftUi = createPane('left');
const rightUi = createPane('right');
stages.append(leftUi.pane, rightUi.pane);

interface SideRuntime {
  ui: typeof leftUi;
  controls: PaneControls;
  bytes?: ArrayBuffer;
  params?: FrameParams;
  viewport: ViewportController;
  side: ImageSide;
  /** Last decoded frame for A/B hold-compare (independent copy). */
  frame?: ImageData;
}

function makeSide(ui: typeof leftUi, label: string): SideRuntime {
  const runtime: SideRuntime = {
    ui,
    controls: ui.controls,
    viewport: null as unknown as ViewportController,
    side: null as unknown as ImageSide,
  };

  const viewport = new ViewportController(
    ui.canvasWrap,
    ui.canvas,
    () => {
      const others = [left, right].filter((s) => s && s.viewport !== viewport) as SideRuntime[];
      syncViewports(
        viewport,
        others.map((s) => s.viewport)
      );
    },
    (cx, cy) => {
      const xy = left.viewport.clientToImage(cx, cy) ?? viewport.clientToImage(cx, cy);
      updateDualProbe(left.side, right.ui.pane.classList.contains('hidden') ? undefined : right.side, xy);
    }
  );

  runtime.viewport = viewport;
  runtime.side = {
    get bytes() {
      return runtime.bytes;
    },
    get params() {
      return runtime.params;
    },
    viewport,
    probeEl: ui.probe,
    label,
  };

  bindStrideDefaults(ui.controls);

  const apply = (): void => {
    void applySide(runtime);
  };

  ui.controls.format.addEventListener('change', apply);
  ui.controls.matrix.addEventListener('change', apply);

  for (const input of [ui.controls.width, ui.controls.height, ui.controls.strideY, ui.controls.strideH]) {
    // number input: change fires on Enter / blur when value committed
    input.addEventListener('change', apply);
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        input.blur();
        apply();
      }
    });
  }

  ui.controls.fitBtn.addEventListener('click', () => viewport.fit());
  ui.controls.pctBtn.addEventListener('click', () => viewport.reset100());
  ui.controls.syncZoom.addEventListener('change', () => {
    viewport.syncZoom = ui.controls.syncZoom.checked;
  });

  ui.controls.compareBtn.addEventListener('click', () => {
    vscode.postMessage({ type: 'requestCompare' });
  });

  return runtime;
}

const left = makeSide(leftUi, 'L');
const right = makeSide(rightUi, 'R');

function isCompareMode(): boolean {
  return !rightUi.pane.classList.contains('hidden');
}

function updateCompareChrome(): void {
  const comparing = isCompareMode();
  const syncDisplay = comparing ? '' : 'none';
  left.controls.syncZoomLabel.style.display = syncDisplay;
  right.controls.syncZoomLabel.style.display = syncDisplay;

  left.controls.compareBtn.style.display = comparing ? 'none' : '';
  left.controls.compareBtn.disabled = !left.frame;

  const ready = !!left.frame && !!right.frame && comparing;
  holdAbBtn.style.display = ready ? '' : 'none';
  holdAbBtn.disabled = !ready;
  globalBar.style.display = ready ? '' : 'none';
  if (!ready && holdAbActive) {
    endHoldAb();
  }
}

let holdAbActive = false;
let savedLeftView: { scale: number; offsetX: number; offsetY: number } | undefined;

function paintFrame(runtime: SideRuntime, frame: ImageData, preserveView: boolean): void {
  const canvas = runtime.ui.canvas;
  canvas.width = frame.width;
  canvas.height = frame.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return;
  }
  ctx.putImageData(frame, 0, 0);
  runtime.viewport.setImageSize(frame.width, frame.height, { preserveView });
}

function beginHoldAb(): void {
  if (holdAbActive || !left.frame || !right.frame) {
    return;
  }
  holdAbActive = true;
  holdAbBtn.classList.add('active');
  // Remember left view, then show right pixels with right pan/zoom on the left pane.
  savedLeftView = { ...left.viewport.state };
  paintFrame(left, right.frame, true);
  left.viewport.setState({ ...right.viewport.state }, true);
}

function endHoldAb(): void {
  if (!holdAbActive) {
    return;
  }
  holdAbActive = false;
  holdAbBtn.classList.remove('active');
  if (left.frame) {
    paintFrame(left, left.frame, true);
  }
  if (savedLeftView) {
    left.viewport.setState(savedLeftView, true);
    savedLeftView = undefined;
  }
}

holdAbBtn.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  holdAbBtn.setPointerCapture(e.pointerId);
  beginHoldAb();
});
holdAbBtn.addEventListener('pointerup', () => endHoldAb());
holdAbBtn.addEventListener('pointercancel', () => endHoldAb());
holdAbBtn.addEventListener('lostpointercapture', () => endHoldAb());
// Prevent click-focus stealing focus without hold semantics on keyboard activate
holdAbBtn.addEventListener('keydown', (e) => {
  if ((e.key === ' ' || e.key === 'Enter') && !holdAbActive) {
    e.preventDefault();
    beginHoldAb();
  }
});
holdAbBtn.addEventListener('keyup', (e) => {
  if (e.key === ' ' || e.key === 'Enter') {
    e.preventDefault();
    endHoldAb();
  }
});

async function applySide(runtime: SideRuntime): Promise<void> {
  if (!runtime.bytes) {
    return;
  }
  if (holdAbActive) {
    endHoldAb();
  }
  const params = readParamsFromControls(runtime.controls);
  const err = validateStrides(params);
  if (err) {
    setWarn(runtime.controls, err);
    return;
  }
  runtime.params = params;
  showSizeSuggestions(runtime, params);
  try {
    await renderSide(runtime);
  } catch (e) {
    setWarn(runtime.controls, e instanceof Error ? e.message : String(e));
  }
}

function pickSuggestion(runtime: SideRuntime, s: { width: number; height: number; strideY: number; strideH: number; label: string }): void {
  applySuggestionToControls(runtime.controls, s);
  void applySide(runtime);
}

function showSizeSuggestions(runtime: SideRuntime, params: FrameParams): void {
  if (!runtime.bytes) {
    return;
  }
  const fileSize = runtime.bytes.byteLength;
  const expected = calcFrameSizeFromParams(params);
  if (expected === fileSize) {
    renderSizeSuggestions(runtime.controls, []);
    const warnText = runtime.controls.warn.textContent;
    if (
      warnText.includes('Size mismatch') ||
      warnText.includes('Inferred') ||
      warnText.includes('Suggested')
    ) {
      setWarn(runtime.controls);
    }
    return;
  }

  const list = findSizeCandidates(fileSize, params.format).map(({ width, height, strideY, strideH, label }) => ({
    width,
    height,
    strideY,
    strideH,
    label,
  }));
  setWarn(
    runtime.controls,
    list.length
      ? `Size mismatch: params expect ${expected} bytes, file has ${fileSize} bytes. Suggested layouts:`
      : `Size mismatch: params expect ${expected} bytes, file has ${fileSize} bytes. (none found — enter manually)`
  );
  renderSizeSuggestions(runtime.controls, list, (s) => pickSuggestion(runtime, s));
}

async function renderSide(runtime: SideRuntime): Promise<void> {
  if (!runtime.bytes || !runtime.params) {
    return;
  }
  const { width, height, rgba } = await decodeImage(runtime.bytes, runtime.params, workerUri);
  const frame = new ImageData(rgba as Uint8ClampedArray<ArrayBuffer>, width, height);
  runtime.frame = frame;
  paintFrame(runtime, frame, false);
  updateCompareChrome();
}

function toArrayBuffer(data: ArrayBuffer | Uint8Array): ArrayBuffer {
  if (data instanceof ArrayBuffer) {
    return data;
  }
  return data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer;
}

function sideRuntime(side: 'left' | 'right'): SideRuntime {
  return side === 'left' ? left : right;
}

async function handleLoad(msg: Extract<HostToWebviewMessage, { type: 'load' }>): Promise<void> {
  const runtime = sideRuntime(msg.side);
  if (msg.side === 'right') {
    rightUi.pane.classList.remove('hidden');
  }
  runtime.bytes = toArrayBuffer(msg.bytes as ArrayBuffer | Uint8Array);
  runtime.params = msg.params;

  writeParamsToControls(
    runtime.controls,
    msg.params,
    msg.fileName,
    msg.warnings,
    msg.suggestions ?? [],
    (s) => pickSuggestion(runtime, s)
  );
  runtime.viewport.syncZoom = runtime.controls.syncZoom.checked;

  if (msg.params.width > 0 && msg.params.height > 0) {
    try {
      await renderSide(runtime);
    } catch (e) {
      setWarn(runtime.controls, e instanceof Error ? e.message : String(e));
    }
  } else {
    setWarn(runtime.controls, runtime.controls.warn.textContent || 'Enter width/height and press Enter.');
  }
  updateCompareChrome();
}

window.addEventListener('message', (event: MessageEvent<HostToWebviewMessage>) => {
  const msg = event.data;
  if (!msg || typeof msg !== 'object' || !('type' in msg)) {
    return;
  }
  if (msg.type === 'load') {
    void handleLoad(msg).catch((e) => {
      setWarn(left.controls, e instanceof Error ? e.message : String(e));
    });
  } else if (msg.type === 'loadError') {
    const runtime = sideRuntime(msg.side);
    setWarn(runtime.controls, msg.message);
    if (msg.side === 'right') {
      rightUi.pane.classList.remove('hidden');
    }
    updateCompareChrome();
  }
});

// Signal readiness after UI and listeners are in place.
vscode.postMessage({ type: 'ready' });
