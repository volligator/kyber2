import { Vector3 } from 'three/webgpu';
import { length, mix, sin, smoothstep, vec2 } from 'three/tsl';
import type { Look, Vec2 } from './look';
import { angleTo, noise, noise2, onGround, playerPosition, rgb, skyGradient, stars, time } from './shading';

const moon = new Vector3(0.3, 0.42, -0.86).normalize();
const smallMoon = new Vector3(-0.42, 0.3, -0.86).normalize();
const MINT = 0x5cffc9;
const VIOLET = 0xc77dff;

/** Plants light up close to the player, as if they felt the steps. */
const touched = (position: Vec2) => smoothstep(5.5, 0.5, length(position.sub(playerPosition.xz)));

/** A night on another planet: curled grass, glowing buds and two moons. */
export const glow: Look = {
  label: 'Night glow',
  swatch: { sky: '#12304f', grass: '#5cffc9', ground: '#0b2230' },
  fog: { color: 0x15384d, near: 20, far: 130 },
  light: { sky: 0x8fc4e8, ground: 0x1c3a4c, ambient: 2, sun: 0xb8dcff, direct: 1.9 },
  sunDirection: moon.toArray(),
  edges: { color: 0x6fa3c2, width: 1.5 },
  markings: 0x9fe8d8,

  sky(direction) {
    const sky = skyGradient(direction, [[0, 0x15384d], [0.25, 0x112a4a], [0.7, 0x0a1230], [1, 0x070a1f]]);
    const night = sky.add(rgb(0xdfeeff).mul(stars(direction, 0.5)));
    // Curtains of light that drift slowly.
    const position = direction.xz.div(direction.y.max(0).add(0.35));
    const wave = noise(position.mul(vec2(1, 0.35)).add(vec2(time.mul(0.004), 0)), 0.32);
    const band = smoothstep(0.08, 0.4, direction.y).mul(smoothstep(0.95, 0.5, direction.y));
    const curtain = smoothstep(0.1, 0, wave.sub(0.5).abs()).mul(band);
    const aurora = night.add(mix(rgb(MINT), rgb(VIOLET), noise2(position, 0.2)).mul(curtain.mul(0.3)));

    const angle = angleTo(direction, moon);
    const face = mix(rgb(0xf0f7ff), rgb(0x9fb8d6), smoothstep(0.45, 0.75, noise2(direction.xy, 2.2)));
    const halo = aurora.add(rgb(0x8fc4e8).mul(smoothstep(0.55, 0.1, angle).pow(3).mul(0.5)));
    const large = mix(halo, face, smoothstep(0.122, 0.118, angle));
    return mix(large, rgb(0xd7a6ff), smoothstep(0.052, 0.049, angleTo(direction, smallMoon)));
  },

  surface({ color, position, uv, lawn }) {
    const rock = mix(color, rgb(0x5d8aa6), 0.45).mul(noise2(uv, 0.24).mul(0.3).add(0.85));
    const soil = mix(rgb(0x16303d), rgb(0x24495a), noise2(position.xz, 0.12));
    const bare = mix(rock, soil, onGround(position));
    const moss = mix(rgb(0x0b2e2e), rgb(0x16483f), noise(position.xz, 0.02));
    // Thin glowing veins in the ground.
    const vein = smoothstep(0.022, 0, noise2(position.xz, 0.05).sub(0.5).abs()).mul(onGround(position));
    const pulse = sin(time.mul(0.8).add(position.x.mul(0.3))).mul(0.3).add(0.7);
    const near = touched(position.xz).mul(0.25).add(0.12);
    return {
      color: mix(bare, moss, smoothstep(0.1, 0.7, lawn)),
      glow: rgb(MINT).mul(vein.mul(pulse).mul(near)),
    };
  },

  grass: {
    outline: [[0, 0.02], [0.4, 0.019], [0.75, 0.012], [1, 0]],
    height: [0.28, 0.7],
    density: 0.7,
    lean: 0.85,
    wind: 0.22,
    accents: { share: 0.06, outline: [[0, 0.005], [0.86, 0.005], [0.94, 0.034], [1, 0.006]], height: [0.5, 0.95] },
    paint({ height, random, gust, accent, root }) {
      const near = touched(root);
      const tint = mix(rgb(MINT), rgb(VIOLET), smoothstep(0.52, 0.62, noise(root, 0.024)));
      const blade = mix(rgb(0x0a2a2c), mix(rgb(0x185648), rgb(0x23686e), random), height);
      const edge = tint.mul(height.pow(3)).mul(near.mul(0.7).add(gust.mul(0.4)).add(0.12));
      const pulse = sin(time.mul(1.3).add(random.mul(60))).mul(0.25).add(0.75);
      const bud = tint.mul(smoothstep(0.84, 0.92, height)).mul(pulse.mul(near.mul(0.7).add(1.1)));
      return { color: mix(blade, rgb(0x1f6b5c), accent), glow: mix(edge, bud, accent) };
    },
  },
};
