import { CanvasTexture, RepeatWrapping, SRGBColorSpace, Vector3 } from 'three/webgpu';
import { texture } from 'three/tsl';
import type { Look } from './look';
import { rgb } from './shading';

const SKY = 0x9fb8c8;

/** The bare test course with a one-meter grid. The fastest look, and the best one for measuring jumps. */
export const plain: Look = {
  label: 'Plain',
  swatch: { sky: '#9fb8c8', grass: '#8b949c', ground: '#59636e' },
  fog: { color: SKY, near: 50, far: 130 },
  light: { sky: 0xe8f2ff, ground: 0x6b6458, ambient: 1.8, sun: 0xfff2dd, direct: 2.2 },
  sunDirection: new Vector3(45, 42, 12).normalize().toArray(),
  sky: () => rgb(SKY),
  surface: ({ color, uv }) => ({ color: color.mul(texture(gridTexture(), uv.mul(0.5)).rgb) }),
};

let grid: CanvasTexture | undefined;
/** One-meter squares with a thin half-meter cross. Made when first used. */
const gridTexture = () => (grid ??= createGridTexture());

function createGridTexture(): CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size * 2;
  canvas.height = size * 2;
  const context = canvas.getContext('2d')!;
  for (let row = 0; row < 2; row += 1) {
    for (let column = 0; column < 2; column += 1) {
      const x = column * size;
      const y = row * size;
      context.fillStyle = (row + column) % 2 ? '#e2e2e2' : '#fff';
      context.fillRect(x, y, size, size);
      context.strokeStyle = 'rgb(0 0 0 / 12%)';
      context.lineWidth = 2;
      context.strokeRect(x + size / 2, y, size / 2, size / 2);
      context.strokeRect(x, y + size / 2, size / 2, size / 2);
      context.strokeStyle = 'rgb(0 0 0 / 45%)';
      context.lineWidth = 5;
      context.strokeRect(x, y, size, size);
    }
  }

  const map = new CanvasTexture(canvas);
  map.wrapS = RepeatWrapping;
  map.wrapT = RepeatWrapping;
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}
