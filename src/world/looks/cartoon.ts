import { Vector3 } from 'three/webgpu';
import { mix, smoothstep } from 'three/tsl';
import type { Look, Vec2 } from './look';
import { angleTo, choose, cloudFade, cloudPosition, hardStep, noise, noise2, onGround, rgb } from './shading';

const sun = new Vector3(0.62, 0.62, 0.42).normalize();
/** Two flat greens with a sharp border. */
const lawnColor = (position: Vec2) => mix(rgb(0x3ec46d), rgb(0x5cd65f), hardStep(0.5, noise(position, 0.02)));

/** Flat colors, dark outlines and chunky grass. */
export const cartoon: Look = {
  label: 'Cartoon',
  swatch: { sky: '#3fb4ff', grass: '#7be86a', ground: '#2f9e63' },
  fog: { color: 0xb8ecff, near: 50, far: 170 },
  light: { sky: 0xffffff, ground: 0x9fb4d8, ambient: 1.5, sun: 0xfff6de, direct: 1.75 },
  sunDirection: sun.toArray(),
  toon: true,
  edges: { color: 0x14233c, width: 2.5 },

  sky(direction) {
    const low = hardStep(0.12, direction.y);
    const high = hardStep(0.42, direction.y.add(direction.x.mul(0.05)));
    const sky = mix(mix(rgb(0xb8ecff), rgb(0x6fcdff), low), rgb(0x35a9fb), high);
    const position = cloudPosition(direction).mul(0.8);
    const shape = (offset: number) => noise(position.add(offset), 1).mul(0.75).add(noise2(position, 1).mul(0.25));
    const shadow = hardStep(0.55, shape(0)).mul(cloudFade(direction));
    const light = hardStep(0.56, shape(0.014)).mul(shadow);
    const clouds = mix(mix(sky, rgb(0xa9dcff), shadow), rgb(0xffffff), light);
    const angle = angleTo(direction, sun);
    const halo = mix(clouds, rgb(0xfff3b0), hardStep(-0.17, angle.negate()).mul(0.55));
    return mix(halo, rgb(0xffe14d), hardStep(-0.1, angle.negate()));
  },

  surface({ color, position, lawn }) {
    const bright = mix(color, color.mul(color).mul(1.6), 0.35);
    const sand = mix(rgb(0xf2d48b), rgb(0xe8c272), hardStep(0.55, noise2(position.xz, 0.06)));
    return { color: mix(mix(bright, sand, onGround(position)), lawnColor(position.xz).mul(0.86), hardStep(0.4, lawn)) };
  },

  grass: {
    outline: [[0, 0.045], [0.35, 0.05], [0.7, 0.036], [1, 0]],
    height: [0.24, 0.52],
    density: 0.5,
    limit: 90,
    lean: 0.42,
    wind: 0.55,
    accents: { share: 0.03, outline: [[0, 0.01], [0.8, 0.01], [0.9, 0.075], [1, 0.03]], height: [0.42, 0.6] },
    paint({ height, side, random, gust, accent, root, distance }) {
      const base = lawnColor(root);
      const middle = mix(base.mul(0.62), base, hardStep(0.3, height.add(side.mul(0.06))));
      const bright = mix(base, rgb(0xd2ff7a), mix(0.6, 0.25, smoothstep(5, 18, distance)));
      // The wind shows as bright bands that run over the tips.
      const blade = mix(middle, bright, hardStep(0.72, height.add(gust.mul(0.25)).add(random.mul(0.1))));
      const petals = mix(choose(random, [0xffffff, 0xff5f7e]), rgb(0xffd23f), hardStep(0.94, height));
      const bloom = mix(rgb(0x2f9e63), petals, hardStep(0.82, height));
      return { color: mix(blade, bloom, accent) };
    },
  },
};
