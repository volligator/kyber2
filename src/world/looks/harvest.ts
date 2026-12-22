import { Vector3 } from 'three/webgpu';
import { cameraPosition, dot, mix, smoothstep, vec2 } from 'three/tsl';
import type { Look, Vec2 } from './look';
import { angleTo, cloudFade, cloudPosition, hardStep, noise, noise2, onGround, rgb, skyGradient } from './shading';

const sun = new Vector3(-0.4, 0.2, -0.9).normalize();
const gold = (position: Vec2) => mix(rgb(0xb9762a), rgb(0xe0a23c), smoothstep(0.2, 0.8, noise(position, 0.015)));

/** Tall wheat against a low evening sun. */
export const harvest: Look = {
  label: 'Harvest',
  swatch: { sky: '#ff9d5c', grass: '#e9b44c', ground: '#8a5a2b' },
  fog: { color: 0xffc487, near: 25, far: 130 },
  light: { sky: 0xffd9b8, ground: 0x8a5f45, ambient: 1.7, sun: 0xffcf96, direct: 3.1 },
  sunDirection: sun.toArray(),

  sky(direction) {
    const sky = skyGradient(direction, [[0, 0xffc487], [0.14, 0xff9a5e], [0.38, 0xd9708a], [0.95, 0x4b4f92]]);
    const cover = smoothstep(0.42, 0.8, noise(cloudPosition(direction, 5), 1.4)).mul(cloudFade(direction));
    const angle = angleTo(direction, sun);
    const glow = smoothstep(0.9, 0, angle).pow(2.5);
    const cloud = mix(rgb(0x8d5a86), rgb(0xffd19a), glow.mul(1.2).add(0.15).min(1));
    const evening = mix(sky, cloud, cover.mul(0.75)).add(rgb(0xff9c45).mul(glow.mul(0.75)));
    return mix(evening, rgb(0xfff2cf), hardStep(-0.09, angle.negate()));
  },

  surface({ color, position, lawn, uv }) {
    const grain = noise2(vec2(uv.x.mul(0.15), uv.y), 0.9).mul(0.3).add(0.8);
    const wood = mix(color, rgb(0xc98a52), 0.4).mul(grain);
    const soil = mix(rgb(0x7a4c26), rgb(0xa06f3c), noise2(position.xz, 0.17));
    const bare = mix(wood, soil, onGround(position));
    return { color: mix(bare, gold(position.xz).mul(0.72), smoothstep(0.1, 0.7, lawn)) };
  },

  grass: {
    // A thin stem with an ear at the end.
    outline: [[0, 0.006], [0.7, 0.005], [0.8, 0.017], [1, 0]],
    height: [0.72, 1.02],
    density: 1.35,
    lean: 0.16,
    wind: 0.5,
    paint({ height, random, gust, root }) {
      const stem = mix(rgb(0x4f3214), gold(root).mul(0.9), smoothstep(0, 0.7, height));
      const ear = mix(rgb(0xe0a93e), rgb(0xffe79a), random.mul(0.4).add(gust.mul(0.6)));
      // Ears glow when the sun is behind them.
      const view = root.sub(cameraPosition.xz).normalize();
      const against = dot(view, vec2(sun.x, sun.z).normalize()).max(0).pow(6);
      const top = smoothstep(0.7, 0.8, height);
      const blade = mix(stem, ear, top).mul(gust.mul(height).mul(0.3).add(0.88));
      return { color: blade, glow: rgb(0xff9a3a).mul(against.mul(top.mul(0.32).add(0.03))) };
    },
  },
};
