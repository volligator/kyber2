import { Vector3 } from 'three/webgpu';
import { floor, fract, mix, vec2 } from 'three/tsl';
import type { Float, Look, Vec2 } from './look';
import { angleTo, cellHash, hardStep, mountains, onGround, rgb, skyGradient } from './shading';

const sun = new Vector3(-0.42, 0.34, -0.84).normalize();

/** A random number for each triangle of a pattern that covers the plane. */
const facet = (position: Vec2, size: number): Float => {
  const skewed = vec2(position.x.sub(position.y.mul(0.57735)), position.y.mul(1.1547)).div(size);
  const upper = fract(skewed.x).add(fract(skewed.y)).greaterThan(1).select(0.37, 0);
  return fract(cellHash(floor(skewed)).add(upper));
};
const lawnColor = (position: Vec2) => mix(rgb(0x2f9f97), rgb(0x4fc3a1), facet(position, 2.6));

/** Folded paper: flat triangles, pastel colors and pointed mountains. */
export const lowPoly: Look = {
  label: 'Low poly',
  swatch: { sky: '#ffc3a0', grass: '#4cc3a0', ground: '#8d7bb8' },
  fog: { color: 0xffd9b8, near: 40, far: 190 },
  light: { sky: 0xe8e2ff, ground: 0x9a86c4, ambient: 1.9, sun: 0xffd9a8, direct: 2.6 },
  sunDirection: sun.toArray(),

  sky(direction) {
    const sky = skyGradient(direction, [[0, 0xffd9b8], [0.22, 0xffb59b], [0.5, 0xc79bd0], [1, 0x6d7fc9]]);
    const angle = angleTo(direction, sun);
    const halo = mix(sky, rgb(0xffe9c4), hardStep(-0.17, angle.negate()).mul(0.6));
    const disc = mix(halo, rgb(0xfffbea), hardStep(-0.105, angle.negate()));
    const far = mountains(direction, 26, 0.1, 0.27, 11);
    const near = mountains(direction, 38, 0.03, 0.13, 71);
    const farColor = mix(rgb(0xb79ad0), rgb(0xe7a9b9), far.rising);
    const nearColor = mix(rgb(0x6c6cb0), rgb(0x9a83c2), near.rising);
    const range = mix(disc, mix(farColor, rgb(0xffd9b8), far.depth.mul(0.55)), far.cover);
    return mix(range, mix(nearColor, rgb(0xffcdb0), near.depth.mul(0.5)), near.cover);
  },

  surface({ color, position, uv, lawn }) {
    const pastel = mix(color, rgb(0xf5e6f0), 0.3).mul(facet(uv, 1.3).mul(0.16).add(0.88));
    const earth = mix(rgb(0x8d7bb8), rgb(0xa892c9), facet(position.xz, 1.6));
    return { color: mix(mix(pastel, earth, onGround(position)), lawnColor(position.xz), hardStep(0.35, lawn)) };
  },

  grass: {
    outline: [[0, 0.11], [1, 0]],
    tuft: 3,
    height: [0.16, 0.42],
    density: 0.12,
    limit: 17,
    accents: { share: 0.35, outline: [[0, 0.055], [1, 0]], height: [0.45, 0.85] },
    lean: 0.62,
    wind: 0.22,
    paint({ height, side, random, accent, root }) {
      const short = mix(lawnColor(root), rgb(0x9dffd0), random.mul(0.4).add(0.1));
      const tone = mix(short, rgb(0xffd9c2), accent.mul(height).mul(0.55));
      // The middle of a blade is a fold: one half in the light, the other in shade.
      const folded = tone.mul(mix(0.74, 1.12, hardStep(0, side)));
      return { color: mix(folded.mul(0.66), folded, height.mul(1.5).min(1)) };
    },
  },
};
