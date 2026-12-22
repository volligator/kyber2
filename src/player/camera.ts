import { PerspectiveCamera, Vector3, MathUtils } from 'three/webgpu';
import type { Player } from './physics';
import type { Input } from './input';
import { config as c } from './config';
export class View {
  private previous = new Vector3();
  private current = new Vector3();
  private phase = 0;
  private base = 0;
  private offset = 0;
  private pulse = 0;
  private bob = 0;
  private roll = 0;
  private zoom = 0;
  private id = -1;
  constructor(
    private camera: PerspectiveCamera,
    private player: Player,
    private input: Input,
  ) {}
  tick(dt: number) {
    const p = this.player;
    if (this.id !== p.resetId) {
      this.id = p.resetId;
      this.current.copy(p.position);
      this.current.y += p.height - c.eye;
      this.base = this.current.y;
      this.phase = this.offset = this.pulse = this.bob = this.roll = this.zoom = 0;
    }
    this.previous.copy(this.current);
    const distance = Math.hypot(p.position.x - this.current.x, p.position.z - this.current.z);
    const speed = distance / dt;
    if (p.grounded) this.phase += (distance * 2 * Math.PI) / c.stride;
    const damp = MathUtils.damp;
    this.bob = damp(this.bob, p.grounded ? Math.min(1, speed / c.walk) : 0, c.response, dt);
    this.pulse = damp(
      this.pulse,
      p.jumped ? -c.takeoff : p.impact > c.impactMin ? -c.dip * Math.min(1, p.impact / c.impactMax) : 0,
      p.jumped || p.impact > c.impactMin ? c.impulseResponse : c.response,
      dt,
    );
    const side =
      (p.velocity.x * Math.cos(this.input.yaw) - p.velocity.z * Math.sin(this.input.yaw)) / c.sprint;
    this.roll = damp(this.roll, -side * c.lean, c.response, dt);
    this.zoom = damp(this.zoom, p.sprinting ? c.widen * Math.min(1, speed / c.sprint) : 0, c.response, dt);
    const target = p.position.y + p.height - c.eye;
    this.offset = p.grounded
      ? MathUtils.clamp(damp(this.base, target, c.stairResponse, dt) - target, -c.stairLag, c.stairLag)
      : 0;
    this.current.copy(p.position);
    if (this.offset > c.safeOffset && !p.hasClearance(this.offset)) this.offset = c.safeOffset;
    this.base = target + this.offset;
    this.current.y = target + c.motion * (this.offset + this.pulse + this.bob * c.bob * Math.sin(this.phase));
  }
  draw(alpha: number) {
    const cam = this.camera;
    cam.position.lerpVectors(this.previous, this.current, alpha);
    cam.rotation.set(this.input.pitch, this.input.yaw, this.roll * c.motion, 'YXZ');
    const fov = c.fov + this.zoom * c.motion;
    if (Math.abs(cam.fov - fov) > 0.001) {
      cam.fov = fov;
      cam.updateProjectionMatrix();
    }
  }
}
