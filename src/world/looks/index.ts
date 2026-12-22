import { cartoon } from './cartoon';
import { glow } from './glow';
import { harvest } from './harvest';
import { ink } from './ink';
import type { Look } from './look';
import { lowPoly } from './lowPoly';
import { meadow } from './meadow';
import { neon } from './neon';
import { pixel } from './pixel';
import { plain } from './plain';

/** Every look in the settings, in order. To add one, write its file and list it here. */
export const LOOKS = { meadow, cartoon, lowPoly, ink, harvest, neon, pixel, glow, plain } satisfies Record<string, Look>;
export type LookName = keyof typeof LOOKS;
export const DEFAULT_LOOK: LookName = 'meadow';
