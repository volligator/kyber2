import { Vector3 } from 'three/webgpu';
import { mix, smoothstep } from 'three/tsl';
import type { Look, Vec2 } from './look';
import { angleTo, choose, cloudFade, cloudPosition, noise, noise2, onGround, rgb, skyGradient } from './shading';

const sun = new Vector3(0.7, 0.62, 0.2).normalize();
/** Large patches of warmer and cooler green, the same on the grass and on the ground below it. */
const green = (position: Vec2) => mix(rgb(0x3f8f3c), rgb(0x86b23e), smoothstep(0.25, 0.75, noise(position, 0.017)));

/** A soft, sunny field, like a painted film background. */
export const meadow: Look = {
  label: 'Meadow',
  swatch: { sky: '#6db4ea', grass: '#7cb342', ground: '#4d8f3a' },
  fog: { color: 0xd3e8ee, near: 35, far: 150 },
  light: { sky: 0xe6f3ff, ground: 0x7d8a5a, ambient: 1.9, sun: 0xfff0d0, direct: 1.7 },
  sunDirection: sun.toArray(),

  sky(direction) {
    const sky = skyGradient(direction, [[0, 0xd3e8ee], [0.28, 0x86c3ee], [0.9, 0x2d7ccf]]);
    const position = cloudPosition(direction);
    const cover = smoothstep(0.5, 0.72, noise(position, 1).mul(0.7).add(noise2(position, 1.7).mul(0.3)));
    const shade = smoothstep(0.45, 0.8, noise(position.add(0.012), 1));
    const cloud = mix(rgb(0xffffff), rgb(0xb9cde2), shade);
    const glow = smoothstep(0.5, 0, angleTo(direction, sun)).pow(3);
    return mix(sky, cloud, cover.mul(cloudFade(direction)).mul(0.92)).add(rgb(0xffe2a8).mul(glow.mul(0.7)));
  },

  surface({ color, position, lawn, uv }) {
    const stone = mix(color, rgb(0xd8cfb8), 0.25).mul(noise2(uv, 0.21).mul(0.22).add(0.86));
    const soil = mix(rgb(0xb79f70), rgb(0xcfba8a), noise2(position.xz, 0.13));
    const bare = mix(stone, soil, onGround(position));
    return { color: mix(bare, green(position.xz).mul(0.82), smoothstep(0.1, 0.7, lawn)) };
  },

  grass: {
    outline: [[0, 0.022], [0.4, 0.021], [0.75, 0.013], [1, 0]],
    height: [0.26, 0.62],
    density: 1,
    lean: 0.32,
    wind: 0.6,
    accents: { share: 0.022, outline: [[0, 0.005], [0.84, 0.005], [0.93, 0.045], [1, 0.012]], height: [0.42, 0.68] },
    paint({ height, random, gust, accent, root }) {
      const base = green(root);
      const tip = mix(base, rgb(0xd6ec72), random.mul(0.35).add(0.4));
      const blade = mix(base.mul(0.5), tip, height.pow(1.3)).mul(gust.mul(height).mul(0.5).add(0.88));
      const petals = choose(random, [0xffffff, 0xffd84a, 0xf58ab4]);
      const bloom = mix(rgb(0x4d8f3a), petals, smoothstep(0.83, 0.87, height));
      return { color: mix(blade, bloom, accent) };
    },
  },
};
