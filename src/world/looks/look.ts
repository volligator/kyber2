import type { Node } from 'three/webgpu';

export type Float = Node<'float'>;
export type Vec2 = Node<'vec2'>;
export type Vec3 = Node<'vec3'>;

/** What a shader knows about the blade of grass it is drawing. */
export interface Blade {
  /** 0 at the root, 1 at the tip. */
  height: Float;
  /** -1 on the left edge, 1 on the right edge. */
  side: Float;
  /** From 0 to 1, different for each blade. */
  random: Float;
  /** Strength of the wind here and now, from 0 to 1. */
  gust: Float;
  /** 1 for an accent such as a flower, 0 for a normal blade. */
  accent: Float;
  /** World X and Z of the root. */
  root: Vec2;
  /** Meters from the camera to the root. */
  distance: Float;
}

/** What a shader knows about the ground or obstacle it is drawing. */
export interface Surface {
  /** The level's own color, which tells the obstacles apart. */
  color: Vec3;
  position: Vec3;
  /** Position on the surface in meters. */
  uv: Vec2;
  /** 1 where grass grows, 0 elsewhere. Soft in between. */
  lawn: Float;
}

export interface Paint {
  /** Color before the lights and shadows. */
  color: Vec3;
  /** Light added on top, also in the dark. */
  glow?: Vec3;
  /** Changes the lit color, for example into hatching. */
  finish?(lit: Vec3): Vec3;
}

/** Height from 0 to 1 and half the width in meters, for each row of points from the root to the tip. */
export type Outline = [height: number, halfWidth: number][];

export interface GrassLook {
  outline: Outline;
  /** Blades that share one root. More than one makes a tuft. */
  tuft?: number;
  /** Shortest and tallest blade in meters. */
  height: [number, number];
  /** Compared with the density of the graphics preset. */
  density: number;
  /** Most blades per square meter, for looks that need space between them. */
  limit?: number;
  /** How far blades lean without wind, compared with their height. */
  lean: number;
  /** How far the wind bends them, compared with their height. */
  wind: number;
  /** A second shape that replaces some blades, such as flowers. Its outline needs as many rows as the blade's. */
  accents?: { share: number; outline: Outline; height: [number, number] };
  paint(blade: Blade): Paint;
}

/** A complete art style: sky, light, surfaces and grass. */
export interface Look {
  /** Name in the settings. */
  label: string;
  /** CSS colors for its button in the settings. */
  swatch: { sky: string; grass: string; ground: string };
  fog: { color: number; near: number; far: number };
  light: {
    /** Colors of the light from above and below. */
    sky: number;
    ground: number;
    ambient: number;
    sun: number;
    direct: number;
  };
  /** Points to the sun or moon. */
  sunDirection: [number, number, number];
  /** Color in a direction. The horizon should match the fog. */
  sky(direction: Vec3): Vec3;
  surface(surface: Surface): Paint;
  grass?: GrassLook;
  /** Lines along the edges of the level. The width is in CSS pixels. */
  edges?: { color: number; width: number };
  /** Color of the lines on the ground. White by default. */
  markings?: number;
  /** Light and shadow in steps instead of gradients. */
  toon?: boolean;
  /** Draws about this many rows of large, sharp pixels. */
  pixelRows?: number;
  /** Animation steps per second. Smooth by default. */
  frameRate?: number;
}
