import { Vector3 } from 'three/webgpu';
import { cameraPosition, float, fract, fwidth, length, luminance, mix, smoothstep, vec2, vec3 } from 'three/tsl';
import type { Float, Look, Vec2, Vec3 } from './look';
import { angleTo, aroundHorizon, hardStep, noise2, onGround, rawNoise, rgb } from './shading';

const PAPER = 0xf1f2ef;
const INK = 0x16181d;
const RED = 0xd8262c;
const sun = new Vector3(0.36, 0.33, -0.87).normalize();

/** Parallel pen strokes. Far away they turn into an even grey instead of flickering. */
const strokes = (position: Float, amount: number): Float => {
  const line = smoothstep(amount + 0.1, amount - 0.1, fract(position).sub(0.5).abs().mul(2));
  return mix(line, float(amount), smoothstep(0.35, 0.8, fwidth(position)));
};

/** Mountains in diluted ink: dark along the ridge, fading into mist below. */
const wash = (sky: Vec3, direction: Vec3, offset: number, low: number, high: number, strength: number): Vec3 => {
  const around = aroundHorizon(direction).add(offset);
  const row = vec2(around, float(offset));
  const ridge = rawNoise(row, 2).mul(0.75).add(rawNoise(row, 5).mul(0.25)).mul(high - low).add(low);
  const below = ridge.sub(direction.y.div(length(direction.xz)));
  const wet = rawNoise(vec2(around.mul(9), direction.y.mul(3)), 1).mul(0.5).add(0.6);
  const tone = smoothstep(0.16, 0, below).mul(smoothstep(0, 0.004, below)).mul(wet).mul(strength);
  return mix(sky, rgb(INK), tone);
};

const paper = (position: Vec2) => rgb(PAPER).mul(noise2(position, 0.5).mul(0.05).add(0.96));

/** A pen and brush drawing on white paper, with a red sun as the only color. */
export const ink: Look = {
  label: 'Ink',
  swatch: { sky: '#f1f2ef', grass: '#16181d', ground: '#b9bbbb' },
  fog: { color: PAPER, near: 18, far: 85 },
  light: { sky: 0xffffff, ground: 0xb0b0b0, ambient: 1.35, sun: 0xffffff, direct: 3.2 },
  sunDirection: sun.toArray(),
  edges: { color: INK, width: 2 },
  markings: INK,

  sky(direction) {
    const rough = noise2(direction.xy, 1.5).mul(0.006);
    const disc = hardStep(-0.15, angleTo(direction, sun).negate().add(rough));
    const far = wash(mix(rgb(PAPER), rgb(RED), disc), direction, 0.21, 0.02, 0.36, 0.3);
    return wash(far, direction, 0.67, -0.06, 0.22, 0.6);
  },

  surface({ color, position, uv, lawn }) {
    const tint = mix(rgb(PAPER), vec3(luminance(color)), 0.18);
    return {
      color: mix(tint, paper(position.xz), lawn),
      finish(lit) {
        const light = luminance(lit);
        const first = strokes(uv.x.add(uv.y).mul(7), 0.34).mul(smoothstep(0.85, 0.7, light));
        const second = strokes(uv.x.sub(uv.y).mul(7), 0.3).mul(smoothstep(0.55, 0.42, light));
        // Strokes disappear in the mist like everything else.
        const near = smoothstep(75, 20, length(position.sub(cameraPosition)));
        const drawn = first.max(second).mul(near).mul(onGround(position).max(lawn).oneMinus());
        return mix(mix(lit, rgb(PAPER), 0.72), rgb(INK), drawn.mul(0.85));
      },
    };
  },

  grass: {
    outline: [[0, 0.022], [0.4, 0.028], [0.75, 0.018], [1, 0]],
    height: [0.22, 0.66],
    density: 0.26,
    limit: 34,
    lean: 0.6,
    wind: 0.45,
    paint({ height, side, random, distance }) {
      // White blades with a drawn outline, and some made with one stroke of the brush.
      const pixel = fwidth(side);
      const sides = smoothstep(pixel.negate().add(0.4), pixel.add(0.55), side.abs());
      // An outline thinner than a pixel would sparkle, so it becomes an even grey first.
      const steady = mix(sides, float(0.45), smoothstep(0.35, 0.9, pixel));
      const outlined = steady.max(smoothstep(0.72, 0.9, height).mul(mix(1, 0.6, smoothstep(5, 14, distance))));
      const stroke = random.greaterThan(0.84).select(1, 0);
      const mist = smoothstep(2.5, 17, distance);
      const strength = mix(0.95, 0.26, mist).mul(smoothstep(-0.1, 0.25, height).mul(0.4).add(0.6));
      const inked = mix(rgb(PAPER), rgb(INK), outlined.max(stroke).mul(strength));
      return { color: inked, finish: (lit) => mix(lit, inked, 0.6) };
    },
  },
};
