import type { WebGPURenderer } from 'three/webgpu';
import type { Backend } from './renderer';

/** Small overlay with the backend, frame rate, resolution and draw calls, refreshed twice a second. */
export function createStats(element: HTMLElement, renderer: WebGPURenderer, backend: Backend) {
  let frames = 0;
  let elapsed = 0;
  let worst = 0;

  return {
    /** Call after rendering, because the renderer resets its counters before each frame. */
    frame(frameTime: number, scale: number): void {
      frames += 1;
      elapsed += frameTime;
      worst = Math.max(worst, frameTime);
      if (elapsed < 0.5) return;

      const fps = Math.round(frames / elapsed);
      const worstMs = (worst * 1000).toFixed(1);
      const resolution = Math.round(scale * 100);
      element.textContent = `${backend}  ${fps} FPS  worst ${worstMs} ms  ${resolution}% resolution  ${renderer.info.render.drawCalls} draws`;
      frames = 0;
      elapsed = 0;
      worst = 0;
    },
  };
}
