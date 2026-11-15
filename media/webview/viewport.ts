export interface ViewportState {
  scale: number;
  offsetX: number;
  offsetY: number;
}

export class ViewportController {
  state: ViewportState = { scale: 1, offsetX: 0, offsetY: 0 };
  syncZoom = true;
  /** When true, re-fit automatically if the wrap size changes. */
  fitMode = true;
  private dragging = false;
  private lastX = 0;
  private lastY = 0;
  private imgW = 0;
  private imgH = 0;
  private readonly resizeObserver: ResizeObserver;

  constructor(
    private readonly wrap: HTMLElement,
    private readonly canvas: HTMLCanvasElement,
    private readonly onChange: () => void,
    private readonly onProbe: (clientX: number, clientY: number) => void
  ) {
    wrap.addEventListener('wheel', this.onWheel, { passive: false });
    wrap.addEventListener('pointerdown', this.onPointerDown);
    wrap.addEventListener('pointermove', this.onPointerMove);
    wrap.addEventListener('pointerup', this.onPointerUp);
    wrap.addEventListener('pointerleave', this.onPointerUp);
    wrap.addEventListener('dblclick', () => this.fit());

    this.resizeObserver = new ResizeObserver(() => {
      if (this.fitMode) {
        this.fit();
      }
    });
    this.resizeObserver.observe(wrap);
  }

  setImageSize(imgW: number, imgH: number, options?: { preserveView?: boolean }): void {
    const sizeChanged = this.imgW !== imgW || this.imgH !== imgH || this.imgW === 0;
    this.imgW = imgW;
    this.imgH = imgH;
    // Only auto-fit when image dimensions change; keep zoom/pan for matrix/format re-decode.
    if (sizeChanged && !options?.preserveView) {
      this.fit();
    } else {
      this.applyTransform();
    }
  }

  applyTransform(): void {
    const { scale, offsetX, offsetY } = this.state;
    this.canvas.style.transform = `translate(${offsetX}px, ${offsetY}px) scale(${scale})`;
  }

  fit(): void {
    if (this.imgW <= 0 || this.imgH <= 0) {
      return;
    }
    const rect = this.wrap.getBoundingClientRect();
    if (rect.width < 1 || rect.height < 1) {
      return;
    }
    this.fitMode = true;
    const sx = rect.width / this.imgW;
    const sy = rect.height / this.imgH;
    this.state.scale = Math.max(0.01, Math.min(sx, sy));
    this.state.offsetX = (rect.width - this.imgW * this.state.scale) / 2;
    this.state.offsetY = (rect.height - this.imgH * this.state.scale) / 2;
    this.applyTransform();
    this.onChange();
  }

  reset100(): void {
    this.fitMode = false;
    this.state.scale = 1;
    this.state.offsetX = 0;
    this.state.offsetY = 0;
    this.applyTransform();
    this.onChange();
  }

  setState(state: ViewportState, applyZoom: boolean, options?: { fitMode?: boolean }): void {
    if (applyZoom) {
      this.state.scale = state.scale;
    }
    this.state.offsetX = state.offsetX;
    this.state.offsetY = state.offsetY;
    if (options?.fitMode !== undefined) {
      this.fitMode = options.fitMode;
    }
    this.applyTransform();
  }

  clientToImage(clientX: number, clientY: number): { x: number; y: number } | undefined {
    const rect = this.wrap.getBoundingClientRect();
    const lx = clientX - rect.left;
    const ly = clientY - rect.top;
    const ix = Math.floor((lx - this.state.offsetX) / this.state.scale);
    const iy = Math.floor((ly - this.state.offsetY) / this.state.scale);
    if (ix < 0 || iy < 0 || ix >= this.imgW || iy >= this.imgH) {
      return undefined;
    }
    return { x: ix, y: iy };
  }

  private onWheel = (e: WheelEvent): void => {
    e.preventDefault();
    this.fitMode = false;
    const rect = this.wrap.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    const factor = e.deltaY > 0 ? 0.9 : 1.1;
    const newScale = Math.min(64, Math.max(0.05, this.state.scale * factor));
    const imgX = (mx - this.state.offsetX) / this.state.scale;
    const imgY = (my - this.state.offsetY) / this.state.scale;
    this.state.scale = newScale;
    this.state.offsetX = mx - imgX * newScale;
    this.state.offsetY = my - imgY * newScale;
    this.applyTransform();
    this.onChange();
  };

  private onPointerDown = (e: PointerEvent): void => {
    if (e.button !== 0) {
      return;
    }
    this.dragging = true;
    this.lastX = e.clientX;
    this.lastY = e.clientY;
    this.wrap.setPointerCapture(e.pointerId);
  };

  private onPointerMove = (e: PointerEvent): void => {
    this.onProbe(e.clientX, e.clientY);
    if (!this.dragging) {
      return;
    }
    const dx = e.clientX - this.lastX;
    const dy = e.clientY - this.lastY;
    this.lastX = e.clientX;
    this.lastY = e.clientY;
    if (dx !== 0 || dy !== 0) {
      this.fitMode = false;
    }
    this.state.offsetX += dx;
    this.state.offsetY += dy;
    this.applyTransform();
    this.onChange();
  };

  private onPointerUp = (e: PointerEvent): void => {
    this.dragging = false;
    try {
      this.wrap.releasePointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
  };
}
