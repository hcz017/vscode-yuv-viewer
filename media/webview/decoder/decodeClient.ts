import type { FrameParams } from '../../../src/shared/types';
import { WORKER_PIXEL_THRESHOLD } from '../../../src/shared/types';
import { decodeToRgba, type DecodeResult } from './decode';

let worker: Worker | undefined;
let workerInit: Promise<Worker | undefined> | undefined;
let nextId = 1;
const pending = new Map<
  number,
  { resolve: (r: DecodeResult) => void; reject: (e: Error) => void }
>();

/**
 * VS Code webviews cannot `new Worker(asWebviewUri)` due to opaque origin mismatch.
 * Fetch the script and boot it from a blob: URL instead.
 */
async function ensureWorker(workerUrl: string): Promise<Worker | undefined> {
  if (worker) {
    return worker;
  }
  if (!workerUrl) {
    return undefined;
  }
  if (!workerInit) {
    workerInit = (async () => {
      try {
        const res = await fetch(workerUrl);
        if (!res.ok) {
          throw new Error(`Failed to fetch worker script: ${res.status}`);
        }
        const code = await res.text();
        const blobUrl = URL.createObjectURL(new Blob([code], { type: 'application/javascript' }));
        const w = new Worker(blobUrl);
        w.onmessage = (ev: MessageEvent) => {
          const msg = ev.data as {
            type: string;
            id: number;
            width?: number;
            height?: number;
            rgba?: ArrayBuffer;
            message?: string;
          };
          const p = pending.get(msg.id);
          if (!p) {
            return;
          }
          pending.delete(msg.id);
          if (msg.type === 'decodeResult' && msg.rgba && msg.width && msg.height) {
            p.resolve({
              width: msg.width,
              height: msg.height,
              rgba: new Uint8ClampedArray(msg.rgba),
            });
          } else {
            p.reject(new Error(msg.message ?? 'Decode failed'));
          }
        };
        w.onerror = () => {
          /* fall back to main-thread decode on subsequent calls */
          worker = undefined;
          workerInit = undefined;
        };
        worker = w;
        return w;
      } catch {
        workerInit = undefined;
        return undefined;
      }
    })();
  }
  return workerInit;
}

/** Start fetching/booting the decoder worker so the first large image does not wait. */
export function preloadDecoderWorker(workerUrl: string): void {
  void ensureWorker(workerUrl);
}

function decodeOnWorker(w: Worker, bytes: ArrayBuffer, params: FrameParams): Promise<DecodeResult> {
  const id = nextId++;
  return new Promise<DecodeResult>((resolve, reject) => {
    pending.set(id, { resolve, reject });
    const copy = bytes.slice(0);
    w.postMessage({ type: 'decode', id, bytes: copy, params }, [copy]);
  });
}

export async function decodeImage(
  bytes: ArrayBuffer,
  params: FrameParams,
  workerUrl: string
): Promise<DecodeResult> {
  if (params.width <= 0 || params.height <= 0) {
    throw new Error('Width and height must be set before decoding.');
  }
  const pixels = params.width * params.height;
  if (pixels < WORKER_PIXEL_THRESHOLD) {
    return decodeToRgba(bytes, params);
  }

  try {
    const w = await ensureWorker(workerUrl);
    if (w) {
      return await decodeOnWorker(w, bytes, params);
    }
  } catch {
    /* fall through to main thread */
  }
  return decodeToRgba(bytes, params);
}
