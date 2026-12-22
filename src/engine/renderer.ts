import { WebGPURenderer } from 'three/webgpu';

export type Backend = 'WebGPU' | 'WebGL 2';

export interface Renderer {
  renderer: WebGPURenderer;
  backend: Backend;
}

/**
 * Creates the WebGPU renderer. Three.js falls back to WebGL 2 by itself when the
 * browser has no WebGPU adapter. Add ?webgl to the URL to force that fallback.
 */
export async function createRenderer(canvas: HTMLCanvasElement): Promise<Renderer> {
  const forceWebGL = new URLSearchParams(location.search).has('webgl');
  const renderer = new WebGPURenderer({ canvas, antialias: true, forceWebGL });

  setResolution(renderer, 1);
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  await renderer.init();

  const isWebGPU = 'isWebGPUBackend' in renderer.backend && renderer.backend.isWebGPUBackend === true;
  return { renderer, backend: isWebGPU ? 'WebGPU' : 'WebGL 2' };
}

/** School computers have weak integrated graphics, so by default a scale of 1 is never above 1:1. */
export function setResolution(renderer: WebGPURenderer, scale: number, maxPixelRatio = 1): void {
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, maxPixelRatio) * scale);
}

/** Scale at which one rendered pixel covers a whole number of screen pixels, for about this many rows. */
export function scaleForRows(rows: number, maxPixelRatio: number): number {
  const screenRows = window.innerHeight * window.devicePixelRatio;
  const pixelSize = Math.max(1, Math.round(screenRows / rows));
  return window.devicePixelRatio / pixelSize / Math.min(window.devicePixelRatio, maxPixelRatio);
}
