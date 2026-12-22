import { GRAPHICS, type GraphicsPreset } from './engine/graphics';
import { DEFAULT_LOOK, LOOKS, type LookName } from './world/looks';

export interface Settings {
  graphics: GraphicsPreset;
  look: LookName;
}

const GRAPHICS_KEY = 'kyber2.graphics';
const LOOK_KEY = 'kyber2.look';

/** The choices from last time. A computer that hasn't chosen gets the graphics for slow computers. */
export function loadSettings(): Settings {
  return {
    graphics: load(GRAPHICS_KEY, GRAPHICS, 'school'),
    look: load(LOOK_KEY, LOOKS, DEFAULT_LOOK),
  };
}

export function saveSettings({ graphics, look }: Settings): void {
  try {
    localStorage.setItem(GRAPHICS_KEY, graphics);
    localStorage.setItem(LOOK_KEY, look);
  } catch {
    // The choice then lasts until the page is closed.
  }
}

function load<T extends string>(key: string, options: Record<T, unknown>, fallback: T): T {
  try {
    const saved = localStorage.getItem(key);
    if (saved !== null && Object.hasOwn(options, saved)) return saved as T;
  } catch {
    // Storage is blocked, for example in a sandboxed iframe.
  }
  return fallback;
}
