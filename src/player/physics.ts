import { Vector3 } from 'three/webgpu';
import type { Level } from '../world/testLevel';
import type { Input } from './input';
import { config as c } from './config';
import { Terrain } from './terrain';

export class Player {
  position = new Vector3();
  velocity = new Vector3();
  height = c.stand;
  grounded = false;
  sprinting = false;
  impact = 0;
  jumped = false;
  resetId = 0;
  private grace = 0;
  private queued = 0;
  private terrain: Terrain;
  private old = new Vector3();
  private wish = new Vector3();
  constructor(
    private level: Level,
    private input: Input,
  ) {
    this.terrain = new Terrain(level.collider);
    this.reset();
  }
  reset(at = this.level.spawn, yaw = this.level.spawnYaw) {
    this.position.copy(at);
    this.velocity.setScalar(0);
    this.input.yaw = yaw;
    this.input.pitch = 0;
    this.input.clear();
    this.height = c.stand;
    this.grounded = this.sprinting = false;
    this.grace = this.queued = 0;
    this.resetId++;
  }
  update(dt: number) {
    const { input: i, velocity: v, position: p, terrain: t } = this;
    const k = i.keys;
    this.jumped = false;
    this.impact = 0;
    t.select(p);
    if (k.has('KeyC')) this.height = Math.max(c.crouch, this.height - c.resize * dt);
    else if (this.height < c.stand && !t.obstruction(p, c.stand))
      this.height = Math.min(c.stand, this.height + c.resize * dt);
    this.sprinting = this.height === c.stand && (k.has('ShiftLeft') || k.has('ShiftRight'));
    const speed = this.height < c.stand ? c.sneak : this.sprinting ? c.sprint : c.walk;
    const x = Number(k.has('KeyD') || k.has('ArrowRight')) - Number(k.has('KeyA') || k.has('ArrowLeft'));
    const z = Number(k.has('KeyS') || k.has('ArrowDown')) - Number(k.has('KeyW') || k.has('ArrowUp'));
    const a = Math.cos(i.yaw),
      b = Math.sin(i.yaw);
    const w = this.wish
      .set(a * x + b * z, 0, a * z - b * x)
      .normalize()
      .multiplyScalar(speed);
    if (this.grounded) {
      // Normalize in the tangent plane without changing the horizontal heading.
      t.floor(p, p.y + 0.001);
      const n = t.normal;
      w.y = -(w.x * n.x + w.z * n.z) / n.y;
      w.setLength(speed);
      w.y = 0;
    }
    const accel = this.grounded ? (x || z ? c.acceleration : c.brake) : x || z ? c.air : 0;
    w.x -= v.x;
    w.z -= v.z;
    v.add(w.clampLength(0, accel * dt));
    this.grace = this.grounded ? c.coyote : this.grace - dt;
    this.queued = i.jump ? c.buffer : this.queued - dt;
    i.jump = false;
    if (this.queued > 0 && this.grace > 0) {
      this.jumped = true;
      this.grounded = false;
      this.grace = this.queued = 0;
      v.y = Math.sqrt(2 * c.gravity * c.jumpHeight) + (c.gravity * dt) / 2;
    }
    v.y -= c.gravity * dt;
    const count = Math.ceil((v.length() * dt) / (c.radius * 0.4)) || 1;
    for (let j = 0; j < count; j++) this.move(dt / count);
    if (p.y < this.level.killY) this.reset();
  }
  hasClearance(extra: number) {
    this.terrain.select(this.position);
    return !this.terrain.obstruction(this.position, this.height + extra);
  }
  private move(dt: number) {
    const { position: p, velocity: v, terrain: t } = this;
    const old = this.old.copy(p);
    t.select(p);
    p.addScaledVector(v, dt);
    const freeY = p.y;
    const reach = this.grounded ? c.step + 0.00001 : 0;
    for (let pass = 0; pass < 16; pass++) {
      const floor = t.floor(p, old.y + reach + 0.00001);
      const land = v.y <= 0 && floor >= freeY - reach;
      p.y = land ? floor : freeY;
      const depth = t.obstruction(p, this.height);
      if (!depth) {
        if (land) {
          if (!this.grounded) this.impact = -v.y;
          v.y = 0;
        }
        this.grounded = land;
        return;
      }
      const n = t.normal;
      if (n.y < -0.7) {
        if (v.y > 0 || this.grounded) v.y = 0;
        p.copy(old);
        return;
      }
      const horizontal = n.x * n.x + n.z * n.z;
      if (horizontal < 1e-6) break;
      // Resolve steep faces sideways only, so pressing forward cannot lift us.
      p.x += (n.x * depth) / horizontal;
      p.z += (n.z * depth) / horizontal;
      const into = Math.min(0, v.x * n.x + v.z * n.z) / horizontal;
      v.x -= into * n.x;
      v.z -= into * n.z;
    }
    if (this.grounded) v.y = 0;
    p.copy(old);
  }
}
