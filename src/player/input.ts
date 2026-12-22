import { config as c } from './config';
export class Input {
  keys = new Set<string>();
  yaw = 0;
  pitch = 0;
  jump = false;
  clear = () => {
    this.keys.clear();
    this.jump = false;
  };
  attach(canvas: HTMLCanvasElement) {
    const hint = document.createElement('div');
    hint.textContent =
      'Click to play · WASD / arrows move · Space jump · Shift sprint · C crouch · Esc release';
    hint.style.cssText =
      'position:fixed;bottom:6%;left:50%;transform:translateX(-50%);background:#101820dc;color:white;padding:10px 16px;border-radius:6px;font:14px system-ui;pointer-events:none;width:max-content;max-width:85vw';
    document.body.append(hint);
    const locked = () => document.pointerLockElement === canvas;
    // Browsers refuse the mouse for about a second after Esc. The next click works again.
    canvas.onclick = () => void Promise.resolve(canvas.requestPointerLock()).catch(() => {});
    document.addEventListener('pointerlockchange', () => {
      hint.hidden = locked();
      this.clear();
    });
    window.addEventListener('blur', this.clear);
    window.addEventListener('keydown', (e) => {
      if (!locked() || e.repeat) return;
      this.keys.add(e.code);
      if (e.code === 'Space') this.jump = true;
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('mousemove', (e) => {
      if (locked()) {
        this.yaw -= e.movementX * c.sensitivity;
        this.pitch = Math.max(-c.pitch, Math.min(c.pitch, this.pitch - e.movementY * c.sensitivity));
      }
    });
  }
}
