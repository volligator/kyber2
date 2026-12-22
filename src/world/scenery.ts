import {
  Color,
  DirectionalLight,
  EdgesGeometry,
  Fog,
  HemisphereLight,
  Line2NodeMaterial,
  Mesh,
  MeshLambertNodeMaterial,
  MeshToonNodeMaterial,
  type DataTexture,
  type Scene,
  type Vector3,
} from 'three/webgpu';
import { attribute, output, positionGeometry, positionWorld, texture, uv, vec4 } from 'three/tsl';
import { LineSegments2 } from 'three/addons/lines/webgpu/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { createFieldTexture } from './field';
import { Grass, type GrassOptions } from './grass';
import type { Look } from './looks/look';
import { playerPosition, time } from './looks/shading';
import type { Level } from './testLevel';

/** Draws the level in a look: its surfaces, grass, sky, fog and light. */
export class Scenery {
  grass: Grass | null = null;
  private readonly sun = new DirectionalLight();
  private readonly ambient = new HemisphereLight();
  private readonly surface: Mesh;
  private readonly edges: LineSegments2;
  private readonly field: DataTexture;
  private frameRate = 0;

  constructor(
    private readonly scene: Scene,
    private readonly level: Level,
  ) {
    this.field = createFieldTexture(level.grass);
    this.surface = new Mesh(level.collider);
    this.surface.castShadow = this.surface.receiveShadow = true;
    const lines = new LineSegmentsGeometry().fromEdgesGeometry(new EdgesGeometry(level.collider, 20));
    this.edges = new LineSegments2(lines, new Line2NodeMaterial());
    setUpShadow(this.sun);
    scene.add(this.surface, this.edges, this.sun, this.ambient);
  }

  show(look: Look, grass: GrassOptions): void {
    const { scene, level, sun, ambient, edges } = this;
    const { fog, light } = look;
    scene.fog = new Fog(fog.color, fog.near, fog.far);
    scene.background = new Color(fog.color);
    scene.backgroundNode = look.sky(positionGeometry.normalize());

    sun.color.set(light.sun);
    sun.intensity = light.direct;
    sun.position.fromArray(look.sunDirection).setLength(80);
    ambient.color.set(light.sky);
    ambient.groundColor.set(light.ground);
    ambient.intensity = light.ambient;

    this.paintSurface(look);
    level.markings.color.set(look.markings ?? 0xffffff);
    edges.visible = look.edges !== undefined;
    if (look.edges) {
      edges.material.color.set(look.edges.color);
      edges.material.linewidth = look.edges.width;
    }

    this.grass?.dispose();
    this.grass = look.grass ? new Grass(look.grass, look.toon ?? false, level.grass, this.field, grass) : null;
    if (this.grass) scene.add(this.grass.group);
    this.frameRate = look.frameRate ?? 0;
  }

  /** Call it before rendering. `seconds` drives the wind and clouds. */
  update(seconds: number, frameTime: number, camera: Vector3, player: Vector3): void {
    time.value = this.frameRate ? Math.floor(seconds * this.frameRate) / this.frameRate : seconds;
    playerPosition.value.copy(player);
    this.grass?.update(camera, frameTime);
  }

  private paintSurface(look: Look): void {
    const Material = look.toon ? MeshToonNodeMaterial : MeshLambertNodeMaterial;
    // The offset leaves room for the lines along the edges.
    const material = new Material({ polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
    const growth = texture(this.field, positionWorld.xz.div(this.level.grass.size).add(0.5)).g;
    const { color, glow, finish } = look.surface({
      color: attribute<'vec3'>('color', 'vec3'),
      position: positionWorld,
      uv: uv(),
      lawn: growth.mul(attribute<'float'>('grassy', 'float')),
    });
    material.colorNode = color;
    if (glow) material.emissiveNode = glow;
    if (finish) material.outputNode = vec4(finish(output.rgb), 1);
    for (const old of [this.surface.material].flat()) old.dispose();
    this.surface.material = material;
  }
}

/** Covers the whole level. The graphics preset decides if the shadow is used. */
function setUpShadow({ shadow }: DirectionalLight): void {
  const radius = 71;
  Object.assign(shadow.camera, { left: -radius, right: radius, top: radius, bottom: -radius, near: 5, far: 155 });
  shadow.mapSize.set(4096, 4096);
  shadow.normalBias = 0.04;
}
