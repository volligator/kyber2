import {
  BufferAttribute,
  DoubleSide,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  MeshLambertNodeMaterial,
  MeshToonNodeMaterial,
  Sphere,
  Vector3,
  type DataTexture,
} from 'three/webgpu';
import {
  attribute,
  cameraPosition,
  cos,
  float,
  instanceIndex,
  length,
  mix,
  modelPosition,
  output,
  sin,
  smoothstep,
  step,
  textureLevel,
  transformNormalToView,
  uniform,
  vec2,
  vec3,
  vec4,
} from 'three/tsl';
import type { GrassField } from './field';
import type { Blade, GrassLook, Outline } from './looks/look';
import { playerPosition, time, rawNoise } from './looks/shading';

export interface GrassOptions {
  /** Blades per square meter close to the player. */
  density: number;
  /** Meters from the player to the last blades. */
  distance: number;
}

/**
 * Side length in meters of the squares that are drawn or skipped as a whole. Smaller squares waste
 * fewer blades outside the view, but each one is a separate object for the processor.
 */
const PATCH = 7;
/** Within this distance in meters no blades are left out. */
const FULL_DENSITY = 6;
const WIND_DIRECTION = vec2(0.86, 0.5);
/** Radius in meters around the player in which blades are pushed aside. */
const PUSH_RADIUS = 0.75;

/** Share of the blades drawn at a distance. The shader calculates the same. */
export function densityAt(distance: number, limit: number): number {
  const fade = Math.min(1, Math.max(0, (limit - distance) / (limit * 0.3)));
  return Math.min(1, FULL_DENSITY / Math.max(distance, 0.001)) ** 1.5 * fade;
}

/**
 * Grass on every open grassy surface. The ground is split into patches that share the same blades, so
 * the graphics chip skips patches out of view. Farther patches draw fewer but wider blades, and
 * blades shrink before they are left out, so nothing pops in.
 */
export class Grass {
  readonly group = new Group();
  /** From 0 to 1. Lowers the density when the computer is too slow. Changes slowly. */
  quality = 1;
  private readonly current = uniform(1);
  private readonly patches: Patch[] = [];
  private readonly blades: number;
  private readonly material: MeshLambertNodeMaterial | MeshToonNodeMaterial;
  private readonly attributes: InstancedBufferGeometry;

  constructor(
    look: GrassLook,
    toon: boolean,
    field: GrassField,
    fieldTexture: DataTexture,
    private readonly options: GrassOptions,
  ) {
    this.blades = Math.round(PATCH * PATCH * Math.min(options.density * look.density, look.limit ?? Infinity));
    this.attributes = createBlades(look, this.blades);
    this.material = this.createMaterial(look, toon, field, fieldTexture);

    const count = Math.ceil(field.size / PATCH);
    for (let row = 0; row < count; row += 1) {
      for (let column = 0; column < count; column += 1) {
        const bounds = growthBounds(field, column, row);
        if (!bounds) continue;
        const patch = new Patch(this.attributes, this.material, bounds);
        patch.position.set(column * PATCH - field.size / 2, 0, row * PATCH - field.size / 2);
        patch.updateMatrix();
        this.patches.push(patch);
        this.group.add(patch);
      }
    }
  }

  /** Decides which patches to draw. Call it before rendering, with the camera's position. */
  update({ x, z }: Vector3, frameTime: number): void {
    this.current.value += (this.quality - this.current.value) * Math.min(1, frameTime * 2);
    for (const patch of this.patches) {
      const dx = Math.max(patch.position.x - x, 0, x - patch.position.x - PATCH);
      const dz = Math.max(patch.position.z - z, 0, z - patch.position.z - PATCH);
      const share = densityAt(Math.hypot(dx, dz), this.options.distance) * this.current.value;
      patch.visible = share > 0.001;
      patch.geometry.instanceCount = Math.ceil(share * this.blades);
    }
  }

  dispose(): void {
    this.group.removeFromParent();
    for (const patch of this.patches) patch.geometry.dispose();
    this.attributes.dispose();
    this.material.dispose();
  }

  private createMaterial(look: GrassLook, toon: boolean, field: GrassField, fieldTexture: DataTexture) {
    const blade = attribute<'vec4'>('blade', 'vec4');
    const row = attribute<'vec4'>('row', 'vec4');
    const spike = attribute<'float'>('spike', 'float');
    const corner = blade.xy.mul(PATCH);
    const root = corner.add(modelPosition.xz);
    const ground = textureLevel(fieldTexture, root.div(field.size).add(0.5), float(0));
    const random = blade.w;

    // Blades are numbered. Those with a number above the density at this distance are left out.
    const distance = length(root.sub(cameraPosition.xz));
    const limit = this.options.distance;
    const fade = float(limit).sub(distance).div(limit * 0.3).clamp(0, 1);
    const share = float(FULL_DENSITY).div(distance.max(0.001)).min(1).pow(1.5).mul(fade).mul(this.current);
    const rank = float(instanceIndex).div(this.blades);
    const shown = share.sub(rank).div(share.max(0.0001).mul(0.3)).clamp(0, 1).mul(smoothstep(0.25, 0.95, ground.g));

    const accents = look.accents;
    const accent = accents ? step(random.mul(91.7).fract(), accents.share) : float(0);
    const range = (from: number, to: number) => mix(float(from), float(to), random.mul(37.3).fract());
    const height = accents
      ? mix(range(...look.height), range(...accents.height), accent)
      : range(...look.height);
    const tall = height.mul(shown);
    const t = accents ? mix(row.x, row.z, accent) : row.x;
    const wide = accents ? mix(row.y, row.w, accent) : row.y;

    // Gusts cross the field as large waves with smaller, faster ones inside. Each blade also trembles a little.
    const wave = (speed: number, scale: number) => rawNoise(root.sub(WIND_DIRECTION.mul(time.mul(speed))), scale);
    const gust = smoothstep(0.38, 0.68, wave(5, 0.022).mul(0.7).add(wave(7.5, 0.07).mul(0.3)));
    const tremble = sin(time.mul(3.1).add(random.mul(40)).add(root.x.mul(0.7))).mul(gust.mul(0.6).add(0.4));
    const wind = WIND_DIRECTION.mul(gust.add(tremble.mul(0.22)).mul(look.wind));

    const facing = blade.z.add(spike.mul((Math.PI * 2) / (look.tuft ?? 1)));
    const forward = vec2(sin(facing), cos(facing));
    const lean = forward.mul(random.mul(0.8).add(0.6).mul(look.lean));

    const away = root.sub(playerPosition.xz);
    const reach = length(away).max(0.01);
    const near = smoothstep(PUSH_RADIUS, 0.15, reach).mul(step(playerPosition.y.sub(ground.r).abs(), 0.6));
    const push = away.div(reach).mul(near.mul(1.1));

    // Blades bend more towards the tip, and the tip sinks as it moves sideways.
    const bend = lean.add(wind).add(push);
    const sideways = bend.mul(t.mul(t)).mul(tall);
    const sink = bend.dot(bend).mul(0.38).min(0.75).mul(t);
    // Fewer blades far away have to cover the same ground.
    const widen = share.max(0.08).pow(-0.5).mul(shown.sqrt());
    const across = vec2(cos(facing), sin(facing).negate()).mul(wide.mul(widen));

    const spot = corner.add(sideways).add(across);
    const Material = toon ? MeshToonNodeMaterial : MeshLambertNodeMaterial;
    const material = new Material({ side: DoubleSide });
    material.positionNode = vec3(spot.x, ground.r.add(tall.mul(t).mul(float(1).sub(sink))), spot.y);
    // Lit like the ground below, so the grass blends into it far away.
    material.normalNode = transformNormalToView(vec3(0, 1, 0));

    const inputs: Blade = {
      height: t.toVarying(),
      side: attribute<'float'>('side', 'float'),
      random: random.toVarying(),
      gust: gust.toVarying(),
      accent: accent.toVarying(),
      root: root.toVarying(),
      distance: distance.toVarying(),
    };
    const { color, glow, finish } = look.paint(inputs);
    material.colorNode = color;
    if (glow) material.emissiveNode = glow;
    if (finish) material.outputNode = vec4(finish(output.rgb), 1);
    return material;
  }
}

/** One square of grass. All of them use the same blades. */
class Patch extends Mesh<InstancedBufferGeometry> {
  constructor(shared: InstancedBufferGeometry, material: Mesh['material'], [low, high]: [number, number]) {
    const geometry = new InstancedBufferGeometry();
    for (const [name, data] of Object.entries(shared.attributes)) geometry.setAttribute(name, data);
    geometry.setIndex(shared.index);
    // Until the first update. Three.js would draw an unlimited number.
    geometry.instanceCount = 0;
    const middle = new Vector3(PATCH / 2, (low + high) / 2, PATCH / 2);
    geometry.boundingSphere = new Sphere(middle, Math.hypot(PATCH / 2 + 1, PATCH / 2 + 1, (high - low) / 2 + 1.5));
    super(geometry, material);
    this.receiveShadow = true;
    // Patches never move.
    this.matrixAutoUpdate = false;
  }
}

/** Lowest and highest ground with grass in a patch, or null when nothing grows there. */
function growthBounds(field: GrassField, column: number, row: number): [number, number] | null {
  const { samples, size, heights, growth } = field;
  const width = (PATCH / size) * samples;
  let [low, high] = [Infinity, -Infinity];
  for (let z = Math.floor(row * width); z < Math.min(samples, (row + 1) * width); z += 1) {
    for (let x = Math.floor(column * width); x < Math.min(samples, (column + 1) * width); x += 1) {
      const i = z * samples + x;
      if (!growth[i]) continue;
      low = Math.min(low, heights[i]);
      high = Math.max(high, heights[i]);
    }
  }
  return high === -Infinity ? null : [low, high];
}

/** The points of one blade or tuft, and the place, direction and random number of each one. */
function createBlades({ outline, accents, tuft = 1 }: GrassLook, count: number): InstancedBufferGeometry {
  const geometry = new InstancedBufferGeometry();
  const sides: number[] = [];
  const rows: number[] = [];
  const spikes: number[] = [];
  const index: number[] = [];
  const other: Outline = accents?.outline ?? outline;
  for (let spike = 0; spike < tuft; spike += 1) {
    outline.forEach(([height, width], i) => {
      const [accentHeight, accentWidth] = other[i];
      // A row without any width is the tip, which needs only one point.
      const ends = width === 0 && accentWidth === 0 ? [0] : [-1, 1];
      const first = sides.length;
      for (const side of ends) {
        sides.push(side);
        rows.push(height, width * side, accentHeight, accentWidth * side);
        spikes.push(spike);
      }
      if (i === 0) return;
      index.push(first - 2, first - 1, first);
      if (ends.length === 2) index.push(first, first - 1, first + 1);
    });
  }
  geometry.setAttribute('side', new BufferAttribute(new Float32Array(sides), 1));
  geometry.setAttribute('row', new BufferAttribute(new Float32Array(rows), 4));
  geometry.setAttribute('spike', new BufferAttribute(new Float32Array(spikes), 1));
  // Three.js takes the number of points from this attribute.
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(sides.length * 3), 3));
  geometry.setIndex(index);

  // An R2 sequence: any number of blades from the start covers the patch evenly.
  const data = new Float32Array(count * 4);
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < count; i += 1) {
    const x = (0.5 + (i + 1) * 0.7548776662466927 + random() * 0.004) % 1;
    const z = (0.5 + (i + 1) * 0.5698402909980532 + random() * 0.004) % 1;
    data.set([x, z, random() * Math.PI * 2, random()], i * 4);
  }
  geometry.setAttribute('blade', new InstancedBufferAttribute(data, 4));
  return geometry;
}
