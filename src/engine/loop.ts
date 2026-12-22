import type { WebGPURenderer } from 'three/webgpu';

/** Length of one simulation step in seconds. */
export const FIXED_DT = 1 / 60;

/** After a long stall, drop time instead of running a burst of catch-up steps. */
const MAX_FRAME_TIME = 0.1;

export interface LoopCallbacks {
  /** Simulation step. Always called with FIXED_DT, zero or more times per frame. */
  fixedUpdate(dt: number): void;
  /**
   * Called once per rendered frame, before rendering.
   * `alpha` (0 to 1) is how far this frame is between the last two simulation steps.
   */
  frameUpdate(dt: number, alpha: number): void;
  /** `frameTime` is the real time since the last frame in seconds, without the stall limit. */
  render(frameTime: number): void;
}

export function startLoop(renderer: WebGPURenderer, callbacks: LoopCallbacks): void {
  let last = performance.now();
  let accumulator = 0;

  void renderer.setAnimationLoop(() => {
    const now = performance.now();
    const frameTime = (now - last) / 1000;
    const dt = Math.min(frameTime, MAX_FRAME_TIME);
    last = now;

    accumulator += dt;
    while (accumulator >= FIXED_DT) {
      callbacks.fixedUpdate(FIXED_DT);
      accumulator -= FIXED_DT;
    }

    callbacks.frameUpdate(dt, accumulator / FIXED_DT);
    callbacks.render(frameTime);
  });
}
