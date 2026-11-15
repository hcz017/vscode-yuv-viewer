import type { FrameParams } from '../../../src/shared/types';
import { decodeToRgba } from './decode';

interface DecodeRequest {
  type: 'decode';
  id: number;
  bytes: ArrayBuffer;
  params: FrameParams;
}

self.onmessage = (ev: MessageEvent<DecodeRequest>) => {
  const msg = ev.data;
  if (msg.type !== 'decode') {
    return;
  }
  try {
    const result = decodeToRgba(msg.bytes, msg.params);
    const buffer = result.rgba.buffer;
    (self as unknown as Worker).postMessage(
      {
        type: 'decodeResult',
        id: msg.id,
        width: result.width,
        height: result.height,
        rgba: buffer,
      },
      [buffer]
    );
  } catch (err) {
    (self as unknown as Worker).postMessage({
      type: 'decodeError',
      id: msg.id,
      message: err instanceof Error ? err.message : String(err),
    });
  }
};
