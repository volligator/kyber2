import { config as c } from './config';

/** Chrome refuses the mouse for about a second after Esc, so keep asking for two. */
const CAPTURE_TRIES = 8;
const CAPTURE_DELAY = 250;

export class Input {
  keys = new Set<string>();
  yaw = 0;
  pitch = 0;
  jump = false;
  private canvas?: HTMLCanvasElement;
  clear = () => {
    this.keys.clear();
    this.jump = false;
  };
  get captured(): boolean {
    return this.canvas !== undefined && document.pointerLockElement === this.canvas;
  }
  /** Captures the mouse. Call it from a click. Resolves to false if the browser keeps refusing. */
  async capture(): Promise<boolean> {
    for (let i = 0; i < CAPTURE_TRIES && !this.captured; i += 1) {
      try {
        await this.canvas?.requestPointerLock();
      } catch {
        // Refused. Try again after the delay.
      }
      if (!this.captured) await new Promise((resolve) => setTimeout(resolve, CAPTURE_DELAY));
    }
    return this.captured;
  }
  attach(canvas: HTMLCanvasElement, onCaptureChange: (captured: boolean) => void) {
    this.canvas = canvas;
    document.addEventListener('pointerlockchange', () => {
      this.clear();
      onCaptureChange(this.captured);
    });
    window.addEventListener('blur', this.clear);
    window.addEventListener('keydown', (e) => {
      if (!this.captured || e.repeat) return;
      this.keys.add(e.code);
      if (e.code === 'Space') this.jump = true;
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('mousemove', (e) => {
      if (this.captured) {
        this.yaw -= e.movementX * c.sensitivity;
        this.pitch = Math.max(-c.pitch, Math.min(c.pitch, this.pitch - e.movementY * c.sensitivity));
      }
    });
  }
}
