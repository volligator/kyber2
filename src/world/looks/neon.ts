import { Vector3 } from 'three/webgpu';
import { fract, length, mix, smoothstep } from 'three/tsl';
import type { Look } from './look';
import { angleTo, gridLines, hardStep, mountains, noise, onGround, rgb, skyGradient, stars, time } from './shading';

const sun = new Vector3(0, 0.27, -1).normalize();
const SUN_SIZE = 0.26;
const CYAN = 0x22e6ff;
const PINK = 0xff2f9e;

/** A glowing grid, a striped sun and grass with light running through it. */
export const neon: Look = {
  label: 'Neon',
  swatch: { sky: '#ff2f9e', grass: '#22e6ff', ground: '#160a33' },
  fog: { color: 0x4a1464, near: 25, far: 120 },
  light: { sky: 0x9a8cff, ground: 0x4a1464, ambient: 2, sun: 0xff7ac8, direct: 1.4 },
  sunDirection: sun.toArray(),
  edges: { color: CYAN, width: 2 },
  markings: PINK,

  sky(direction) {
    const sky = skyGradient(direction, [[0, 0x8f1f86], [0.16, 0x5a1680], [0.45, 0x240c52], [1, 0x0a0626]]);
    const night = sky.add(rgb(0xcfe6ff).mul(stars(direction, 0.35)));
    const angle = angleTo(direction, sun);
    const halo = night.add(rgb(PINK).mul(smoothstep(0.75, 0.2, angle).pow(2).mul(0.4)));
    // From -1 at the bottom of the sun to 1 at the top. The gaps between the stripes get wider downwards.
    const height = direction.y.sub(sun.y).div(SUN_SIZE);
    const gap = height.mul(-0.5).add(0.18).max(0);
    const stripes = height.greaterThan(0.3).select(1, hardStep(gap, fract(height.mul(5))));
    const face = mix(rgb(PINK), rgb(0xffd84a), smoothstep(-0.8, 0.9, height));
    const lit = mix(halo, face, hardStep(-SUN_SIZE, angle.negate()).mul(stripes));
    const ridge = mountains(direction, 44, 0.02, 0.12, 5);
    const rim = smoothstep(0.1, 0, ridge.depth).mul(0.9);
    return mix(lit, mix(rgb(0x160a33), rgb(CYAN), rim), ridge.cover);
  },

  surface({ color, position, uv, lawn }) {
    const flat = onGround(position);
    const dark = mix(rgb(0x0d0622), rgb(0x1b0d3f), noise(position.xz, 0.03));
    const lines = mix(rgb(PINK), rgb(0x7a3cff), lawn).mul(gridLines(uv, 1, 0.035));
    // Obstacles keep a hint of their own color, so they can be told apart.
    const face = color.mul(color).mul(0.3).mul(flat.oneMinus());
    return { color: mix(rgb(0x1b0d3f), dark, flat), glow: lines.mul(mix(0.3, mix(0.75, 0.45, lawn), flat)).add(face) };
  },

  grass: {
    outline: [[0, 0.018], [0.4, 0.018], [0.75, 0.012], [1, 0]],
    height: [0.2, 0.6],
    density: 0.62,
    limit: 95,
    lean: 0.26,
    wind: 0.4,
    paint({ height, random, gust, root, distance }) {
      const tint = mix(rgb(CYAN), rgb(PINK), smoothstep(0.48, 0.54, noise(root, 0.02)));
      // Rings of light travel outwards from the middle of the level.
      const ring = fract(length(root).mul(0.055).sub(time.mul(0.22))).pow(10);
      const tip = smoothstep(0.35, 1, height).pow(1.6);
      const strength = gust.mul(0.45).add(0.4).add(random.mul(0.25)).add(ring.mul(2.2));
      const calm = mix(1, 0.6, smoothstep(6, 20, distance));
      return { color: mix(rgb(0x0d0622), rgb(0x2a1460), height), glow: tint.mul(tip.mul(strength).mul(calm)) };
    },
  },
};
