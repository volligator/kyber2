import { Box3, Line3, Vector3, type BufferGeometry } from 'three/webgpu';
import { ExtendedTriangle } from 'three-mesh-bvh';
import { config as c } from './config';
const r = c.radius,
  threshold = Math.cos((c.slope * Math.PI) / 180) - 1e-5;
class Face extends ExtendedTriangle {
  normal = new Vector3();
  bounds = new Box3();
}
// Height of a sphere tangent to a finite edge, minus its radius.
// Maximize edgeY + sqrt(r² - horizontalDistance²) along the edge.
function edge(p: Vector3, a: Vector3, b: Vector3) {
  const x = b.x - a.x,
    z = b.z - a.z,
    y = b.y - a.y,
    l = x * x + z * z;
  if (!l) return -Infinity;
  const u = p.x - a.x,
    v = p.z - a.z,
    t = (u * x + v * z) / l;
  const h = r * r - (u * z - v * x) ** 2 / l;
  if (h < 0) return -Infinity;
  const s = Math.max(0, Math.min(1, t + y * Math.sqrt(h / (l * (l + y * y)))));
  const d = h - l * (s - t) ** 2;
  return d < 0 ? -Infinity : a.y + s * y + Math.sqrt(d) - r;
}
export class Terrain {
  private cells = new Map<number, Face[]>();
  private near: Face[] = [];
  private q = new Vector3();
  private axis = new Line3();
  private hit = new Vector3();
  private center = new Vector3();
  normal = new Vector3();
  constructor(g: BufferGeometry) {
    const pos = g.getAttribute('position');
    for (let i = 0; i < pos.count; i += 3) {
      const f = new Face();
      f.a.fromBufferAttribute(pos, i);
      f.b.fromBufferAttribute(pos, i + 1);
      f.c.fromBufferAttribute(pos, i + 2);
      f.getNormal(f.normal);
      const { min, max } = f.bounds.setFromPoints([f.a, f.b, f.c]);
      // Pad cells for the capsule and one substep of travel.
      for (let x = Math.floor(min.x - 0.6); x <= max.x + 0.6; x++)
        for (let z = Math.floor(min.z - 0.6); z <= max.z + 0.6; z++) {
          const key = x * 65536 + z;
          if (!this.cells.has(key)) this.cells.set(key, []);
          this.cells.get(key)!.push(f);
        }
    }
  }
  private empty: Face[] = [];
  select(p: Vector3) {
    this.near = this.cells.get(Math.floor(p.x) * 65536 + Math.floor(p.z)) ?? this.empty;
  }
  floor(p: Vector3, limit: number) {
    let best = -Infinity;
    this.normal.set(0, 1, 0);
    for (const f of this.near) {
      const n = f.normal;
      if (n.y < threshold || f.bounds.min.y > limit + 1e-6 || f.bounds.max.y < best) continue;
      const q = this.q.copy(p).addScaledVector(n, -r);
      q.y = f.a.y - ((q.x - f.a.x) * n.x + (q.z - f.a.z) * n.z) / n.y;
      let y = f.containsPoint(q)
        ? q.y + r * n.y - r
        : Math.max(edge(p, f.a, f.b), edge(p, f.b, f.c), edge(p, f.c, f.a));
      // Flat stair lips support the whole foot once the footprint overlaps.
      if (n.y > 0.999999 && y > -Infinity && f.a.y <= limit) y = f.a.y;
      if (y > best && y <= limit) {
        best = y;
        this.normal.copy(n);
      }
    }
    return best;
  }
  // Return deepest obstruction. Walkable surfaces are resolved vertically first.
  obstruction(p: Vector3, height: number) {
    this.axis.start.copy(p).y += r;
    this.axis.end.copy(p).y += height - r;
    let depth = 1e-6;
    for (const f of this.near) {
      if (f.bounds.max.y <= p.y + 1e-6 || f.bounds.min.y >= p.y + height) continue;
      const d = f.closestPointToSegment(this.axis, this.hit, this.center);
      if (r - d <= depth) continue;
      depth = r - d;
      this.normal.subVectors(this.center, this.hit).normalize();
      if (!d) this.normal.copy(f.normal);
    }
    return depth > 1e-6 ? depth : 0;
  }
}
