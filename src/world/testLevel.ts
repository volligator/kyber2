import {
  CanvasTexture,
  Color,
  DirectionalLight,
  DoubleSide,
  Fog,
  Group,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  PlaneGeometry,
  RepeatWrapping,
  SRGBColorSpace,
  Vector3,
  type BufferGeometry,
  type Scene,
} from 'three/webgpu';
import { LevelBuilder, rampLength } from './builder';

export interface Level {
  /** World-space triangles of everything solid. Non-indexed, never moves. */
  collider: BufferGeometry;
  /** Position of the player's feet at the start. */
  spawn: Vector3;
  /** Direction the player faces at the start, in radians. 0 looks along -Z. */
  spawnYaw: number;
  /** Below this height the player has left the level. */
  killY: number;
}

const COLORS = {
  ground: 0x8b949c,
  wall: 0x59636e,
  platform: 0xb9c0c7,
  slope: [0x6fbf73, 0x9ccc65, 0xd4c94a, 0xf0a63c, 0xe5734a, 0xc94f4f],
  terrain: 0x7aa874,
  stairs: 0x6d9fd1,
  crouch: 0xa07cc5,
  jump: 0xe0a458,
};

const HALF_SIZE = 50;

/**
 * A movement test course. Units are meters and the player starts in the middle, looking along -Z.
 *
 * - Ahead: ramps from 15 to 65 degrees that share one top platform.
 * - Ahead right: ridges with sharp tops and valleys, a side slope and a smooth hill.
 * - Ahead left: stairs with 0.15, 0.2, 0.3 and 0.4 m steps.
 * - Behind: a 40 m sprint strip.
 * - Behind right: low tunnels, a ramp under a ceiling, a narrow corridor and an acute corner.
 * - Behind left: boxes to jump on and gaps from 2 to 6 m.
 */
export function createTestLevel(scene: Scene): Level {
  const builder = new LevelBuilder();
  const labels = new Group();
  const label = (text: string, x: number, y: number, z: number, yaw = 0) =>
    labels.add(createLabel(text, x, y, z, yaw));

  addGroundAndWalls(builder);
  addSlopes(builder, label);
  addTerrain(builder, label);
  addStairs(builder, label);
  addTightSpaces(builder, label);
  addJumps(builder, label);
  addSprintStrip(labels, label);

  const collider = builder.build();
  const material = new MeshLambertMaterial({ map: createGridTexture(), vertexColors: true });
  const mesh = new Mesh(collider, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  scene.add(mesh, labels);

  scene.background = new Color(0x9fb8c8);
  scene.fog = new Fog(0x9fb8c8, 50, 130);
  scene.add(new HemisphereLight(0xe8f2ff, 0x6b6458, 1.8));
  const sun = new DirectionalLight(0xfff2dd, 2.2);
  // From the side, so the shadows are in view from the start.
  sun.position.set(45, 42, 12);
  setUpShadow(sun);
  scene.add(sun);

  return { collider, spawn: new Vector3(0, 0, 0), spawnYaw: 0, killY: -20 };
}

/** Covers the whole level. The graphics preset decides if the shadow is used. */
function setUpShadow({ shadow }: DirectionalLight): void {
  const radius = HALF_SIZE * Math.SQRT2;
  Object.assign(shadow.camera, { left: -radius, right: radius, top: radius, bottom: -radius, near: 1, far: 130 });
  shadow.mapSize.set(4096, 4096);
  shadow.normalBias = 0.04;
}

type AddLabel = (text: string, x: number, y: number, z: number, yaw?: number) => void;

function addGroundAndWalls(builder: LevelBuilder): void {
  const size = HALF_SIZE * 2;
  builder.box({ x: 0, z: 0, y: -1, width: size, height: 1, depth: size, color: COLORS.ground });
  for (const side of [-1, 1]) {
    const edge = side * (HALF_SIZE - 0.5);
    builder.box({ x: 0, z: edge, width: size, height: 4, depth: 1, color: COLORS.wall });
    builder.box({ x: edge, z: 0, width: 1, height: 4, depth: size - 2, color: COLORS.wall });
  }
}

function addSlopes(builder: LevelBuilder, label: AddLabel): void {
  const angles = [15, 25, 35, 45, 55, 65];
  const width = 4;
  const rise = 3;
  const topZ = -24;
  angles.forEach((angle, i) => {
    const x = (i - (angles.length - 1) / 2) * width;
    const z = topZ + rampLength(rise, angle);
    builder.ramp({ x, z, width, rise, angle, color: COLORS.slope[i] });
    label(`${angle}°`, x, rise + 1, topZ - 5.9);
  });
  builder.box({
    x: 0,
    z: topZ - 3,
    width: angles.length * width,
    height: rise,
    depth: 6,
    color: COLORS.platform,
  });
}

function addTerrain(builder: LevelBuilder, label: AddLabel): void {
  // Two ridges back to back: 30° up, 30° down, then straight into 20° up, 40° down.
  const x = 21;
  const width = 5;
  const rise = 2;
  const color = COLORS.terrain;
  let z = -6;
  for (const [up, down] of [[30, 30], [20, 40]]) {
    label(`${up}° / ${down}°`, x + width / 2 + 0.8, 1, z);
    builder.ramp({ x, z, width, rise, angle: up, color });
    z -= rampLength(rise, up) + rampLength(rise, down);
    builder.ramp({ x, z, width, rise, angle: down, yaw: 180, color });
  }

  // A slope to walk along sideways.
  builder.ramp({ x: 30, z: -14, width: 16, rise: 2.5, angle: 30, yaw: 270, color });
  label('side slope 30°', 32, 1.8, -5.5);

  builder.hill(34, -34, 2.5, 10, color);
  label('hill 0-41°', 34, 3.4, -34);
}

function addStairs(builder: LevelBuilder, label: AddLabel): void {
  const height = 2.4;
  const tread = 0.35;
  const width = 3;
  const topZ = -16;
  const heights = [0.15, 0.2, 0.3, 0.4];
  heights.forEach((step, i) => {
    const x = -26.5 + i * width;
    const count = Math.round(height / step);
    // The last step is level with the platform.
    for (let n = 1; n < count; n += 1) {
      const depth = tread * (count - n);
      builder.box({ x, z: topZ + depth / 2, y: step * (n - 1), width, height: step, depth, color: COLORS.stairs });
    }
    label(`${step} m`, x, height + 1, topZ - 3.9);
  });
  builder.box({
    x: -26.5 + ((heights.length - 1) * width) / 2,
    z: topZ - 2,
    width: heights.length * width,
    height,
    depth: 4,
    color: COLORS.platform,
  });
}

function addTightSpaces(builder: LevelBuilder, label: AddLabel): void {
  const color = COLORS.crouch;
  const startZ = 8;
  const length = 8;
  const inner = 2;

  // Straight tunnels. A standing player fits in neither.
  for (const [x, clearance] of [[14, 1.3], [19, 1.6]]) {
    for (const side of [-1, 1]) {
      builder.box({
        x: x + side * (inner / 2 + 0.15),
        z: startZ + length / 2,
        width: 0.3,
        height: clearance,
        depth: length,
        color,
      });
    }
    builder.box({ x, z: startZ + length / 2, y: clearance, width: inner + 0.6, height: 0.3, depth: length, color });
    label(`${clearance} m`, x, clearance + 0.8, startZ, 180);
  }

  // A ramp under a flat ceiling: headroom shrinks from 2.6 m to 1.1 m.
  const rise = 1.5;
  const angle = 20;
  const run = rampLength(rise, angle);
  builder.ramp({ x: 25, z: startZ, width: 3, rise, angle, yaw: 180, color });
  builder.box({ x: 25, z: startZ + run + 1, width: 3, height: rise, depth: 2, color });
  builder.box({ x: 25, z: startZ + (run + 2) / 2, y: 2.6, width: 3, height: 0.3, depth: run + 2, color });
  label('2.6 to 1.1 m', 25, 3.5, startZ, 180);

  // A corridor 1 m wide.
  for (const side of [-1, 1]) {
    builder.box({ x: 32 + side, z: 12, width: 1, height: 3, depth: 8, color: COLORS.wall });
  }
  label('1 m wide', 32, 3.6, 8, 180);

  // Two walls that meet at 30 degrees. Walking into the corner must not shake or tunnel.
  for (const side of [-1, 1]) {
    builder.box({ x: 40 + side * 1.05, z: 12, width: 0.4, height: 3, depth: 8, yaw: side * -15, color: COLORS.wall });
  }
  label('30° corner', 40, 3.6, 8, 180);
}

function addJumps(builder: LevelBuilder, label: AddLabel): void {
  const color = COLORS.jump;
  [0.4, 0.8, 1.2, 1.6].forEach((height, i) => {
    const x = -10 - i * 5;
    builder.box({ x, z: 9, width: 2.5, height, depth: 2.5, color });
    label(`${height} m`, x, height + 0.8, 10.2, 180);
  });

  // Platforms 1 m up, reached by a ramp, with gaps that grow towards -X.
  const z = 20;
  const top = 1;
  const size = 3;
  const run = builder.ramp({ x: -5, z, width: size, rise: top, angle: 20, yaw: 90, color });
  let edge = -5 - run;
  const platform = () => {
    builder.box({ x: edge - size / 2, z, width: size, height: top, depth: size, color });
    edge -= size;
  };
  platform();
  for (const gap of [2, 3, 4, 5, 6]) {
    label(`${gap} m`, edge - gap / 2, top + 1.2, z + 1.5, 180);
    edge -= gap;
    platform();
  }
}

function addSprintStrip(group: Group, label: AddLabel): void {
  const line = new MeshBasicMaterial({ color: 0xffffff });
  for (let distance = 0; distance <= 40; distance += 10) {
    const mark = new Mesh(new PlaneGeometry(4, 0.12), line);
    mark.rotation.x = -Math.PI / 2;
    mark.position.set(0, 0.01, 4 + distance);
    group.add(mark);
    label(`${distance} m`, 2.8, 0.6, 4 + distance, 180);
  }
}

/** A sign that faces +Z, or -Z with a yaw of 180. Not solid. */
function createLabel(text: string, x: number, y: number, z: number, yaw: number): Mesh {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const context = canvas.getContext('2d')!;
  context.fillStyle = '#1c232b';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = '#fff';
  context.font = 'bold 34px system-ui, sans-serif';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText(text, canvas.width / 2, canvas.height / 2, canvas.width - 16);

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  const material = new MeshBasicMaterial({ map: texture, side: DoubleSide });
  const mesh = new Mesh(new PlaneGeometry(2, 0.5), material);
  mesh.position.set(x, y, z);
  mesh.rotation.y = (yaw * Math.PI) / 180;
  return mesh;
}

/** One-meter squares with a thin half-meter cross, multiplied with the vertex colors. */
function createGridTexture(): CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size * 2;
  canvas.height = size * 2;
  const context = canvas.getContext('2d')!;
  for (let row = 0; row < 2; row += 1) {
    for (let column = 0; column < 2; column += 1) {
      const x = column * size;
      const y = row * size;
      context.fillStyle = (row + column) % 2 ? '#e2e2e2' : '#fff';
      context.fillRect(x, y, size, size);
      context.strokeStyle = 'rgb(0 0 0 / 12%)';
      context.lineWidth = 2;
      context.strokeRect(x + size / 2, y, size / 2, size / 2);
      context.strokeRect(x, y + size / 2, size / 2, size / 2);
      context.strokeStyle = 'rgb(0 0 0 / 45%)';
      context.lineWidth = 5;
      context.strokeRect(x, y, size, size);
    }
  }

  const texture = new CanvasTexture(canvas);
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.repeat.set(0.5, 0.5);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}
