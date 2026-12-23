import {
  BoxGeometry,
  BufferAttribute,
  Color,
  DoubleSide,
  Fog,
  Group,
  HemisphereLight,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshBasicNodeMaterial,
  MeshLambertMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  Vector3,
  type WebGPURenderer,
} from 'three/webgpu';
import { attribute, color, cos, mix, positionLocal, sin, uniform, vec3 } from 'three/tsl';
import { Ascii } from '../../src/engine/ascii';
import { GRAPHICS } from '../../src/engine/graphics';
import { DEFAULT_LOOK, LOOKS } from '../../src/world/looks';
import { Scenery } from '../../src/world/scenery';
import { createTestLevel } from '../../src/world/testLevel';

export interface TestScene {
  scene: Scene;
  camera: PerspectiveCamera;
  /** Moves everything to a time in seconds. */
  animate(time: number): void;
  /** Draws one frame, for scenes that aren't simply rendered. */
  draw?(): void;
}

const EYE = 1.6;
const SKY = 0x9fb8c8;

function createCamera(): PerspectiveCamera {
  const camera = new PerspectiveCamera(75, 16 / 9, 0.05, 200);
  camera.position.set(0, EYE, 0);
  return camera;
}

/** What a new player sees in the game itself: the test course with the default look and graphics. */
export function courseScene(): TestScene {
  const scene = new Scene();
  const scenery = new Scenery(scene, createTestLevel(scene));
  scenery.show(LOOKS[DEFAULT_LOOK], GRAPHICS.school.grass);
  const camera = createCamera();
  const feet = new Vector3();
  const animate = (time: number) => {
    camera.rotation.y = Math.sin(time * 0.5) * 0.4;
    scenery.update(time, 1 / 60, camera.position, feet);
  };
  animate(0);
  return { scene, camera, animate };
}

/** The same view with the game's ASCII setting turned on. */
export function asciiScene(renderer: WebGPURenderer): TestScene {
  const course = courseScene();
  const ascii = new Ascii(renderer);
  return { ...course, draw: () => ascii.render(course.scene, course.camera) };
}

/** Grass blades moved by the wind in a shader. All of them are in view. */
export function grassScene(blades: number): TestScene {
  const scene = new Scene();
  scene.background = new Color(SKY);
  scene.fog = new Fog(SKY, 20, 60);
  const ground = new Mesh(new PlaneGeometry(200, 200), new MeshBasicMaterial({ color: 0x47662f }));
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground);

  const time = uniform(0);
  scene.add(createGrass(blades, time));
  return { scene, camera: createCamera(), animate: (t) => void (time.value = t) };
}

function createGrass(blades: number, time: ReturnType<typeof uniform<'float', number>>): Mesh {
  // A blade is five triangles that narrow to a point. y runs from 0 at the root to 1 at the tip.
  const w = 0.03;
  const outline = [-w, 0, w, 0, -w * 0.85, 0.35, w * 0.85, 0.35, -w * 0.6, 0.7, w * 0.6, 0.7, 0, 1];
  const vertices = new Float32Array(21);
  for (let i = 0; i < 7; i += 1) vertices.set([outline[i * 2], outline[i * 2 + 1], 0], i * 3);
  const geometry = new InstancedBufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(vertices, 3));
  geometry.setIndex([0, 1, 2, 2, 1, 3, 2, 3, 4, 4, 3, 5, 4, 5, 6]);

  // x, z, rotation and height of each blade, spread evenly over the visible part of the ground.
  const data = new Float32Array(blades * 4);
  let seed = 1;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < blades; i += 1) {
    const distance = Math.sqrt(1.5 ** 2 + random() * (35 ** 2 - 1.5 ** 2));
    const angle = (random() - 0.5) * 1.8;
    data.set([Math.sin(angle) * distance, -Math.cos(angle) * distance, random() * Math.PI, 0.35 + random() * 0.4], i * 4);
  }
  geometry.setAttribute('blade', new InstancedBufferAttribute(data, 4));
  geometry.instanceCount = blades;

  const blade = attribute<'vec4'>('blade', 'vec4');
  const up = positionLocal.y;
  const wind = sin(time.mul(1.8).add(blade.x.mul(0.35)).add(blade.y.mul(0.25)));
  const bend = wind.mul(0.12).add(0.1).mul(up).mul(up);
  const material = new MeshBasicNodeMaterial({ side: DoubleSide });
  material.positionNode = vec3(
    positionLocal.x.mul(cos(blade.z)).add(blade.x).add(bend),
    up.mul(blade.w),
    positionLocal.x.mul(sin(blade.z)).add(blade.y),
  );
  material.colorNode = mix(color(0x35521f), color(0x9cc45a), up);

  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  return mesh;
}

/** Separate moving objects. This mostly tests the processor. */
export function objectsScene(count: number): TestScene {
  const scene = new Scene();
  scene.background = new Color(SKY);
  scene.add(new HemisphereLight(0xffffff, 0x666666, 3));
  const geometry = new BoxGeometry(0.4, 0.4, 0.4);
  const materials = [0xe5734a, 0xd4c94a, 0x6fbf73, 0x6d9fd1, 0xa07cc5].map((c) => new MeshLambertMaterial({ color: c }));
  const group = new Group();
  const columns = 40;
  for (let i = 0; i < count; i += 1) {
    const mesh = new Mesh(geometry, materials[i % materials.length]);
    mesh.position.set(((i % columns) - columns / 2 + 0.5) * 0.75, (Math.floor(i / columns) - count / columns / 2) * 0.75, -16);
    group.add(mesh);
  }
  scene.add(group);
  const animate = (time: number) => {
    group.children.forEach((mesh, i) => mesh.rotation.set(time + i, time * 0.7, 0));
  };
  return { scene, camera: createCamera(), animate };
}

export function disposeScene({ scene }: TestScene): void {
  scene.traverse((object) => {
    if (!(object instanceof Mesh)) return;
    object.geometry.dispose();
    for (const material of [object.material].flat()) material.dispose();
  });
}
