import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  Matrix4,
  SphereGeometry,
  Vector3,
} from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const DEG = Math.PI / 180;

export interface BoxOptions {
  /** Center on the ground plane. */
  x: number;
  z: number;
  /** Height of the bottom face. */
  y?: number;
  width: number;
  height: number;
  depth: number;
  /** Rotation around the vertical axis in degrees. */
  yaw?: number;
  color: number;
  /** Grass may grow on it. */
  grassy?: boolean;
}

export interface RampOptions {
  /** Middle of the low edge. */
  x: number;
  z: number;
  y?: number;
  width: number;
  rise: number;
  /** Slope angle in degrees. */
  angle: number;
  /** Uphill direction in degrees: 0 is -Z, 90 is -X, 180 is +Z, 270 is +X. */
  yaw?: number;
  color: number;
  /** Grass may grow on it. */
  grassy?: boolean;
}

/**
 * Collects static shapes and merges them into one geometry, so the level is one draw call.
 * Its `grassy` attribute is 1 on surfaces where grass may grow and 0 elsewhere.
 */
export class LevelBuilder {
  private readonly parts: BufferGeometry[] = [];

  box({ x, z, y = 0, width, height, depth, yaw = 0, color, grassy = false }: BoxOptions): void {
    const geometry = new BoxGeometry(width, height, depth);
    geometry.translate(0, height / 2, 0);
    this.add(geometry, x, y, z, yaw, color, grassy);
  }

  /** A solid wedge with a vertical back. Returns its horizontal length. */
  ramp({ x, z, y = 0, width, rise, angle, yaw = 0, color, grassy = false }: RampOptions): number {
    const length = rampLength(rise, angle);
    const w = width / 2;
    // Low edge at z = 0, high edge at z = -length.
    const a = [-w, 0, 0];
    const b = [w, 0, 0];
    const c = [w, 0, -length];
    const d = [-w, 0, -length];
    const e = [w, rise, -length];
    const f = [-w, rise, -length];
    const triangles = [
      [a, b, e], [a, e, f], // slope
      [c, d, f], [c, f, e], // back
      [b, c, e], // right side
      [d, a, f], // left side
      [a, d, c], [a, c, b], // bottom
    ];
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(triangles.flat(2)), 3));
    this.add(geometry, x, y, z, yaw, color, grassy);
    return length;
  }

  /** The top of a sphere: a smooth hill whose slope changes everywhere. */
  hill(x: number, z: number, height: number, radius: number, color: number, grassy = false): void {
    const theta = Math.acos((radius - height) / radius);
    const geometry = new SphereGeometry(radius, 48, 12, 0, Math.PI * 2, 0, theta);
    geometry.translate(0, height - radius, 0);
    this.add(geometry, x, 0, z, 0, color, grassy);
  }

  build(): BufferGeometry {
    const merged = mergeGeometries(this.parts);
    this.parts.length = 0;
    merged.computeBoundingBox();
    merged.computeBoundingSphere();
    return merged;
  }

  private add(
    source: BufferGeometry,
    x: number,
    y: number,
    z: number,
    yaw: number,
    color: number,
    grassy: boolean,
  ): void {
    const geometry = source.index ? source.toNonIndexed() : source;
    geometry.applyMatrix4(new Matrix4().makeRotationY(yaw * DEG).setPosition(x, y, z));
    geometry.computeVertexNormals();
    projectUvs(geometry);

    const count = geometry.getAttribute('position').count;
    const { r, g, b } = new Color(color);
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) colors.set([r, g, b], i * 3);
    geometry.setAttribute('color', new BufferAttribute(colors, 3));
    geometry.setAttribute('grassy', new BufferAttribute(new Float32Array(count).fill(grassy ? 1 : 0), 1));
    this.parts.push(geometry);
  }
}

export function rampLength(rise: number, angle: number): number {
  return rise / Math.tan(angle * DEG);
}

/** World-space UVs, so one grid square is one meter on every surface. */
function projectUvs(geometry: BufferGeometry): void {
  const position = geometry.getAttribute('position');
  const uv = new Float32Array(position.count * 2);
  const p = [new Vector3(), new Vector3(), new Vector3()];
  const normal = new Vector3();
  const edge = new Vector3();

  for (let i = 0; i < position.count; i += 3) {
    p.forEach((point, j) => point.fromBufferAttribute(position, i + j));
    normal.subVectors(p[1], p[0]).cross(edge.subVectors(p[2], p[0]));
    const nx = Math.abs(normal.x);
    const ny = Math.abs(normal.y);
    const nz = Math.abs(normal.z);
    p.forEach((point, j) => {
      const u = ny < nx && nx >= nz ? point.z : point.x;
      const v = ny >= nx && ny >= nz ? point.z : point.y;
      uv.set([u, v], (i + j) * 2);
    });
  }
  geometry.setAttribute('uv', new BufferAttribute(uv, 2));
}
