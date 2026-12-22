import { DirectionalLight, Mesh, Texture, type Scene, type WebGPURenderer } from 'three/webgpu';

export type GraphicsPreset = 'school' | 'ultra';

interface GraphicsOptions {
  /** Most pixels rendered per CSS pixel, along one axis. */
  maxPixelRatio: number;
  /** Lower the resolution when the game can't hold 60 FPS. */
  adaptiveResolution: boolean;
  shadows: boolean;
  /** Sharpness of textures seen at a flat angle, from 1 to 16. */
  anisotropy: number;
}

export const GRAPHICS: Record<GraphicsPreset, GraphicsOptions> = {
  school: { maxPixelRatio: 1, adaptiveResolution: true, shadows: false, anisotropy: 4 },
  ultra: { maxPixelRatio: 2, adaptiveResolution: false, shadows: true, anisotropy: 16 },
};

/** Sets up the lights and textures already in the scene. Call it again after adding more. */
export function applyGraphics(preset: GraphicsPreset, renderer: WebGPURenderer, scene: Scene): void {
  const { shadows, anisotropy } = GRAPHICS[preset];
  renderer.shadowMap.enabled = shadows;
  scene.traverse((object) => {
    if (object instanceof DirectionalLight) object.castShadow = shadows;
    if (!(object instanceof Mesh)) return;
    for (const { map } of [object.material].flat()) {
      if (!(map instanceof Texture) || map.anisotropy === anisotropy) continue;
      map.anisotropy = anisotropy;
      map.needsUpdate = true;
    }
  });
}

const STORAGE_KEY = 'kyber2.graphics';

/** The preset chosen last time. A computer that hasn't chosen one gets the one for slow computers. */
export function loadPreset(): GraphicsPreset {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved !== null && Object.hasOwn(GRAPHICS, saved)) return saved as GraphicsPreset;
  } catch {
    // Storage is blocked, for example in a sandboxed iframe.
  }
  return 'school';
}

export function savePreset(preset: GraphicsPreset): void {
  try {
    localStorage.setItem(STORAGE_KEY, preset);
  } catch {
    // The choice then lasts until the page is closed.
  }
}
