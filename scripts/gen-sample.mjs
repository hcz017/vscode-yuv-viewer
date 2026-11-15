import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = join(dirname(fileURLToPath(import.meta.url)), '..', 'samples');
mkdirSync(dir, { recursive: true });

const w = 64;
const h = 48;

function writeNv12(path, y, u, v) {
  const sy = w;
  const buf = Buffer.alloc(sy * h + sy * (h / 2));
  buf.fill(y, 0, sy * h);
  for (let i = sy * h; i < buf.length; i += 2) {
    buf[i] = u;
    buf[i + 1] = v;
  }
  writeFileSync(path, buf);
}

function writeI420(path, y, u, v) {
  const sy = w;
  const suv = w / 2;
  const ySize = sy * h;
  const uSize = suv * (h / 2);
  const buf = Buffer.alloc(ySize + uSize * 2);
  buf.fill(y, 0, ySize);
  buf.fill(u, ySize, ySize + uSize);
  buf.fill(v, ySize + uSize);
  writeFileSync(path, buf);
}

writeNv12(join(dir, 'gray_64x48.nv12'), 128, 128, 128);
writeNv12(join(dir, 'redish_64x48.nv12'), 76, 84, 255);
writeI420(join(dir, 'gray_64x48.i420'), 128, 128, 128);
console.log('Wrote samples to', dir);
