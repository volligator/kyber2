import {
  ClampToEdgeWrapping,
  DataTexture,
  DataUtils,
  HalfFloatType,
  LinearFilter,
  RGFormat,
  Vector3,
  type BufferGeometry,
} from 'three/webgpu';

/** Distance between two samples in meters. */
const CELL = 0.25;
/** Two samples next to each other with a larger height difference have a step or an edge between them. */
const MAX_STEP = 0.36;

export interface Rectangle {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

/** The highest surface at every point of a square area seen from above, and whether grass grows on it. */
export interface GrassField {
  /** Side length of the area in meters. Its middle is at the origin. */
  size: number;
  /** Samples along one side. */
  samples: number;
  /** Rows along X, starting at the lowest Z. */
  heights: Float32Array;
  /** 1 where grass grows, 0 elsewhere. */
  growth: Uint8Array;
}

/**
 * Looks at the level from above. Grass grows on surfaces with the `grassy` attribute that nothing
 * covers, but not next to steps and walls, so blades don't stick through them.
 */
export function createGrassField(level: BufferGeometry, size: number, bare: Rectangle[] = []): GrassField {
  const samples = Math.round(size / CELL);
  const heights = new Float32Array(samples * samples).fill(-Infinity);
  const grassy = new Uint8Array(samples * samples);
  addTriangles(level, size, samples, heights, grassy);

  const growth = new Uint8Array(grassy);
  for (let row = 0; row < samples; row += 1) {
    for (let column = 0; column < samples; column += 1) {
      const i = row * samples + column;
      if (heights[i] === -Infinity) heights[i] = 0;
      const x = (column + 0.5) * CELL - size / 2;
      const z = (row + 0.5) * CELL - size / 2;
      if (bare.some((r) => x > r.minX && x < r.maxX && z > r.minZ && z < r.maxZ)) growth[i] = 0;
      if (growth[i] && !isOpen(i, row, column, samples, heights, grassy)) growth[i] = 0;
    }
  }
  return { size, samples, heights, growth };
}

/** Draws every triangle that faces up, and keeps the highest one at each sample. */
function addTriangles(
  level: BufferGeometry,
  size: number,
  samples: number,
  heights: Float32Array,
  grassy: Uint8Array,
): void {
  const positions = level.getAttribute('position');
  const flags = level.getAttribute('grassy');
  const [a, b, c] = [new Vector3(), new Vector3(), new Vector3()];
  const toCell = (value: number) => (value + size / 2) / CELL - 0.5;
  const clamp = (value: number) => Math.min(samples - 1, Math.max(0, value));

  for (let i = 0; i < positions.count; i += 3) {
    a.fromBufferAttribute(positions, i);
    b.fromBufferAttribute(positions, i + 1);
    c.fromBufferAttribute(positions, i + 2);
    // Twice the area seen from above. Positive when the triangle faces up.
    const area = (b.z - a.z) * (c.x - a.x) - (b.x - a.x) * (c.z - a.z);
    if (area < 1e-6) continue;

    const isGrassy = flags.getX(i) > 0.5;
    const firstRow = clamp(Math.ceil(toCell(Math.min(a.z, b.z, c.z))));
    const lastRow = clamp(Math.floor(toCell(Math.max(a.z, b.z, c.z))));
    const firstColumn = clamp(Math.ceil(toCell(Math.min(a.x, b.x, c.x))));
    const lastColumn = clamp(Math.floor(toCell(Math.max(a.x, b.x, c.x))));
    for (let row = firstRow; row <= lastRow; row += 1) {
      const z = (row + 0.5) * CELL - size / 2;
      for (let column = firstColumn; column <= lastColumn; column += 1) {
        const x = (column + 0.5) * CELL - size / 2;
        const u = ((c.x - a.x) * (z - a.z) - (c.z - a.z) * (x - a.x)) / area;
        const v = ((b.z - a.z) * (x - a.x) - (b.x - a.x) * (z - a.z)) / area;
        if (u < -1e-6 || v < -1e-6 || u + v > 1 + 1e-6) continue;
        const y = a.y + u * (b.y - a.y) + v * (c.y - a.y);
        const cell = row * samples + column;
        const same = Math.abs(y - heights[cell]) < 1e-4;
        if (!same && y < heights[cell]) continue;
        // Where two surfaces are equally high, the bare one wins.
        grassy[cell] = isGrassy && (!same || grassy[cell]) ? 1 : 0;
        heights[cell] = y;
      }
    }
  }
}

function isOpen(
  i: number,
  row: number,
  column: number,
  samples: number,
  heights: Float32Array,
  grassy: Uint8Array,
): boolean {
  for (let dz = -1; dz <= 1; dz += 1) {
    for (let dx = -1; dx <= 1; dx += 1) {
      const [r, c] = [row + dz, column + dx];
      if (r < 0 || c < 0 || r >= samples || c >= samples) return false;
      const other = r * samples + c;
      if (!grassy[other] || Math.abs(heights[other] - heights[i]) > MAX_STEP) return false;
    }
  }
  return true;
}

/** Red is the height in meters and green is the growth. Smooth between samples on every graphics chip. */
export function createFieldTexture({ samples, heights, growth }: GrassField): DataTexture {
  const data = new Uint16Array(samples * samples * 2);
  for (let i = 0; i < samples * samples; i += 1) {
    data[i * 2] = DataUtils.toHalfFloat(heights[i]);
    data[i * 2 + 1] = DataUtils.toHalfFloat(growth[i]);
  }
  const texture = new DataTexture(data, samples, samples, RGFormat, HalfFloatType);
  texture.wrapS = texture.wrapT = ClampToEdgeWrapping;
  texture.magFilter = texture.minFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
}
