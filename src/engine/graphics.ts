import { DirectionalLight, type Scene, type WebGPURenderer } from 'three/webgpu';
import type { GrassOptions } from '../world/grass';

export type GraphicsPreset = 'school' | 'ultra';

interface GraphicsOptions {
  /** Most pixels rendered per CSS pixel, along one axis. */
  maxPixelRatio: number;
  /** Lower the resolution when the game can't hold 60 FPS. */
  adaptiveResolution: boolean;
  shadows: boolean;
  grass: GrassOptions;
}

export const GRAPHICS: Record<GraphicsPreset, GraphicsOptions> = {
  school: { maxPixelRatio: 1, adaptiveResolution: true, shadows: false, grass: { density: 90, distance: 28 } },
  ultra: { maxPixelRatio: 2, adaptiveResolution: false, shadows: true, grass: { density: 280, distance: 48 } },
};

/** Turns the shadows of the lights in the scene on or off. */
export function applyShadows(preset: GraphicsPreset, renderer: WebGPURenderer, scene: Scene): void {
  const { shadows } = GRAPHICS[preset];
  renderer.shadowMap.enabled = shadows;
  scene.traverse((object) => {
    if (object instanceof DirectionalLight) object.castShadow = shadows;
  });
}
