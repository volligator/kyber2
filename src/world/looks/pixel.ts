import { Vector3 } from 'three/webgpu';
import { floor, fract, mix, screenCoordinate, vec2, vec3 } from 'three/tsl';
import type { Float, Look, Vec2, Vec3 } from './look';
import { cellHash, choose, cloudFade, cloudPosition, noise, onGround, rgb } from './shading';

const sun = new Vector3(0.66, 0.66, 0.3).normalize();
/** Pixels per meter on surfaces. */
const TEXELS = 8;
/** Shades per color channel. */
const SHADES = 9;

const above = (at: number, value: Float): Float => value.greaterThan(at).select(1, 0);

/** The checkered pattern old consoles used to fake more colors, from 0 to 1. */
const checker = (cell: Vec2): Float => {
  const whole = floor(cell);
  return fract(whole.x.div(2).add(whole.y.mul(whole.y).mul(0.75)));
};
const limitColors = (value: Vec3): Vec3 => {
  const cell = floor(screenCoordinate.xy);
  const pattern = checker(cell.mul(0.5)).mul(0.25).add(checker(cell));
  const shown = value.max(0).pow(vec3(1 / 2.2)).mul(SHADES);
  return floor(shown.add(pattern.mul(0.75).add(0.15))).div(SHADES).min(1).pow(vec3(2.2));
};

/** Three flat greens in blocks. */
const lawnColor = (position: Vec2) => {
  const cell = floor(position.mul(TEXELS));
  const shade = cellHash(cell).mul(0.55).add(noise(cell.div(TEXELS), 0.02).mul(0.45));
  return mix(mix(rgb(0x3b7d2c), rgb(0x4f9a35), above(0.4, shade)), rgb(0x6cb644), above(0.72, shade));
};

/** An old console game: large pixels, few colors and wind in steps. */
export const pixel: Look = {
  label: 'Pixel',
  swatch: { sky: '#7ec8f2', grass: '#6cb644', ground: '#8f6239' },
  fog: { color: 0xbfe6f7, near: 45, far: 170 },
  light: { sky: 0xffffff, ground: 0x8a7f78, ambient: 1.7, sun: 0xfff2d8, direct: 1.9 },
  sunDirection: sun.toArray(),
  pixelRows: 270,
  frameRate: 8,

  sky(direction) {
    const band = floor(direction.y.max(0).pow(0.7).mul(9)).div(9);
    const sky = mix(rgb(0xbfe6f7), rgb(0x3b86dc), band);
    const cell = floor(cloudPosition(direction).mul(38)).div(38);
    const cloudAt = (position: Vec2) => above(0.56, noise(position, 1));
    const cloud = mix(rgb(0xc3d6ea), rgb(0xffffff), cloudAt(cell.add(vec2(0, 1 / 38))));
    const clouds = mix(sky, cloud, cloudAt(cell).mul(above(0.35, cloudFade(direction))));
    const spot = direction.sub(vec3(sun.x, sun.y, sun.z)).abs();
    const square = spot.x.max(spot.y).max(spot.z).lessThan(0.075).select(1, 0);
    return limitColors(mix(clouds, rgb(0xfff3a0), square));
  },

  surface({ color, position, uv, lawn }) {
    const grain = cellHash(floor(uv.mul(TEXELS).add(0.001)));
    const shade = floor(grain.mul(4)).div(4).mul(0.26).add(0.82);
    // Rows of bricks, each shifted by half a brick.
    const brick = fract(vec2(uv.x.add(floor(uv.y.mul(2)).mul(0.5)), uv.y.mul(2)));
    const joint = brick.x.lessThan(1 / TEXELS).or(brick.y.lessThan(2 / TEXELS)).select(0.72, 1);
    const earth = mix(rgb(0x7d5330), rgb(0xa4743f), above(0.55, grain));
    const bare = mix(color.mul(shade).mul(joint), earth, onGround(position));
    const isLawn = above(0.5, lawn.add(grain.sub(0.5).mul(0.7)));
    return { color: mix(bare, lawnColor(position.xz), isLawn), finish: limitColors };
  },

  grass: {
    outline: [[0, 0.05], [0.62, 0.05], [0.63, 0.028], [1, 0.028]],
    height: [0.16, 0.5],
    density: 0.42,
    lean: 0.12,
    wind: 0.34,
    accents: { share: 0.025, outline: [[0, 0.02], [0.74, 0.02], [0.75, 0.055], [1, 0.055]], height: [0.34, 0.5] },
    paint({ height, random, accent }) {
      const step = floor(height.mul(4)).div(3).min(1);
      const tone = mix(rgb(0x2c6425), rgb(0x8fd052), step.mul(0.75).add(floor(random.mul(4)).div(4).mul(0.3)));
      const bloom = mix(rgb(0x2c6425), choose(random, [0xf4f4f4, 0xffd23f, 0xe8483f]), above(0.745, height));
      return { color: mix(tone, bloom, above(0.5, accent)), finish: limitColors };
    },
  },
};
