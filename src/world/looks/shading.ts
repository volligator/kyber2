import {
  Color,
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  RepeatWrapping,
  RGBAFormat,
  UnsignedByteType,
  Vector3,
} from 'three/webgpu';
import {
  atan,
  float,
  floor,
  fract,
  fwidth,
  hash,
  length,
  mix,
  mod,
  smoothstep,
  step,
  texture,
  textureLevel,
  uniform,
  vec2,
  vec3,
} from 'three/tsl';
import type { Float, Vec2, Vec3 } from './look';

/** Seconds since the game was opened. The wind and the clouds follow it. */
export const time = uniform(0);
/** World position of the player's feet. */
export const playerPosition = uniform(new Vector3());

export const rgb = (hex: number): Vec3 => {
  const { r, g, b } = new Color(hex);
  return vec3(r, g, b);
};

const NOISE_SIZE = 256;
const noiseTexture = createNoiseTexture();

/** Soft, repeating noise from 0 to 1. One pattern is `1 / scale` meters wide. */
export const noise = (position: Vec2, scale: number): Float => texture(noiseTexture, position.mul(scale)).r;
/** A second pattern, independent of `noise`. */
export const noise2 = (position: Vec2, scale: number): Float => texture(noiseTexture, position.mul(scale)).g;
/** `noise` without a choice of detail, for the vertex shader and for positions that jump. */
export const rawNoise = (position: Vec2, scale: number): Float =>
  textureLevel(noiseTexture, position.mul(scale), float(0)).r;

/** 1 on the level's ground, 0 on everything that stands on it. */
export const onGround = (position: Vec3): Float => position.y.abs().lessThan(0.02).select(1, 0);

/** One of the colors, picked by a random number. */
export const choose = (random: Float, colors: number[]): Vec3 => {
  const pick = fract(random.mul(431)).mul(colors.length);
  return colors.slice(1).reduce((chosen, hex, i) => mix(chosen, rgb(hex), step(i + 1, pick)), rgb(colors[0]));
};

/** A random number from 0 to 1 for each whole-numbered cell. */
export const cellHash = (cell: Vec2): Float => hash(cell.x.add(4096).add(cell.y.add(4096).mul(8192)).toUint());

/** 0 below the edge and 1 above it, without jagged pixels. */
export const hardStep = (edge: number | Float, value: Float): Float => {
  const width = fwidth(value).max(1e-5);
  return smoothstep(width.negate(), width, value.sub(edge));
};

/** Lines of a square grid with the given spacing and width in meters. They fade before they flicker. */
export const gridLines = (position: Vec2, spacing: number, width: number): Float => {
  const cell = position.div(spacing);
  const pixel = fwidth(cell).max(1e-5);
  const target = width / spacing / 2;
  const half = pixel.max(target);
  const distance = fract(cell.sub(0.5)).sub(0.5).abs();
  const line = smoothstep(half.add(pixel), half.sub(pixel).max(0), distance).mul(vec2(target).div(half).min(1));
  return line.x.max(line.y);
};

/** Color bands from the horizon up. Each stop is a height from 0 to 1 and a color. */
export const skyGradient = (direction: Vec3, stops: [number, number][]): Vec3 => {
  const height = direction.y.max(0);
  return stops
    .slice(1)
    .reduce((sky, [at, hex], i) => mix(sky, rgb(hex), smoothstep(stops[i][0], at, height)), rgb(stops[0][1]));
};

/** Where a flat layer of clouds is hit, in cloud widths. */
export const cloudPosition = (direction: Vec3, stretch = 1): Vec2 =>
  vec2(direction.x.div(stretch), direction.z)
    .div(direction.y.max(0).add(0.12))
    .mul(0.09)
    .add(vec2(time.mul(0.0016), time.mul(0.0007)));

/** Hides clouds near the horizon, where they would get too thin to draw. */
export const cloudFade = (direction: Vec3): Float => smoothstep(0.03, 0.2, direction.y);

/** Angle in radians between two directions. Exact enough for a sun or moon. */
export const angleTo = (direction: Vec3, target: Vector3): Float =>
  length(direction.sub(vec3(target.x, target.y, target.z)));

export const stars = (direction: Vec3, amount: number): Float => {
  const position = direction.xz.div(direction.y.abs().add(0.35)).mul(42);
  const cell = floor(position);
  const random = cellHash(cell);
  const middle = vec2(fract(random.mul(57.3)), fract(random.mul(191.7))).mul(0.6).add(0.2);
  const size = fract(random.mul(713.1)).mul(0.07).add(0.05);
  const star = smoothstep(size, size.mul(0.3), length(fract(position).sub(middle)));
  return star.mul(random.lessThan(amount).select(1, 0)).mul(smoothstep(0.02, 0.25, direction.y));
};

/** Compass direction from 0 to 1. The seam is behind the player's starting view. */
export const aroundHorizon = (direction: Vec3): Float =>
  atan(direction.x, direction.z.negate()).div(Math.PI * 2).add(0.5);

export interface Ridge {
  /** 1 on the mountains, 0 above them. */
  cover: Float;
  /** How far below the ridge, as a fraction of its height. */
  depth: Float;
  /** 1 on slopes that rise to the right, 0 on the others. */
  rising: Float;
}

/** Pointed mountains around the horizon. Heights are tangents: 0.1 is about 6 degrees up. */
export const mountains = (direction: Vec3, peaks: number, low: number, high: number, seed: number): Ridge => {
  const around = aroundHorizon(direction).mul(peaks);
  const peak = floor(around);
  const heightOf = (index: Float) => hash(mod(index, float(peaks)).add(seed).toUint()).mul(high - low).add(low);
  const left = heightOf(peak);
  const right = heightOf(peak.add(1));
  const ridge = mix(left, right, fract(around));
  const height = direction.y.div(length(direction.xz));
  return {
    cover: hardStep(0, ridge.sub(height)),
    depth: ridge.sub(height).div(ridge).clamp(0, 1),
    rising: right.greaterThan(left).select(1, 0),
  };
};

/** Red and green hold two smooth patterns that repeat without a seam. */
function createNoiseTexture(): DataTexture {
  const channels = [createPattern(4, 1), createPattern(8, 2)];
  const data = new Uint8Array(NOISE_SIZE * NOISE_SIZE * 4).fill(255);
  channels.forEach((pattern, channel) => {
    for (let i = 0; i < pattern.length; i += 1) data[i * 4 + channel] = Math.round(pattern[i] * 255);
  });
  const map = new DataTexture(data, NOISE_SIZE, NOISE_SIZE, RGBAFormat, UnsignedByteType);
  map.wrapS = map.wrapT = RepeatWrapping;
  map.magFilter = LinearFilter;
  map.minFilter = LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.anisotropy = 4;
  map.needsUpdate = true;
  return map;
}

/** Adds up five layers of value noise, each twice as fine and half as strong, and stretches the sum to 0-1. */
function createPattern(cells: number, seed: number): Float32Array {
  const sum = new Float32Array(NOISE_SIZE * NOISE_SIZE);
  let state = seed;
  const random = () => (state = (state * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 10; i += 1) random();

  for (let octave = 0; octave < 5; octave += 1) {
    const count = cells * 2 ** octave;
    const values = Float32Array.from({ length: count * count }, random);
    const at = (x: number, y: number) => values[(y % count) * count + (x % count)];
    for (let row = 0; row < NOISE_SIZE; row += 1) {
      const y = (row / NOISE_SIZE) * count;
      const v = ease(y % 1);
      for (let column = 0; column < NOISE_SIZE; column += 1) {
        const x = (column / NOISE_SIZE) * count;
        const u = ease(x % 1);
        const [left, top] = [Math.floor(x), Math.floor(y)];
        const upper = at(left, top) * (1 - u) + at(left + 1, top) * u;
        const lower = at(left, top + 1) * (1 - u) + at(left + 1, top + 1) * u;
        sum[row * NOISE_SIZE + column] += (upper * (1 - v) + lower * v) / 2 ** octave;
      }
    }
  }

  let [min, max] = [Infinity, -Infinity];
  for (const value of sum) {
    min = Math.min(min, value);
    max = Math.max(max, value);
  }
  return sum.map((value) => (value - min) / (max - min));
}

function ease(t: number): number {
  return t * t * (3 - 2 * t);
}
