/**
 * ASCII characters that stay on the line. Left out are those with a tail, such as "g" and "@", and
 * those that join into stripes when they are repeated, such as "|" and "!".
 */
export const CHARACTERS = [
  ...` .'"^~-:=+*/\\<>?7`,
  ...'abcdefhkmnorstuvwxz',
  ...'ABCDEFGHJKLMNOPRSTUVWXYZ',
  ...'02345689&%$#',
];

/** Each character is compared with the picture in this many places. */
export const ACROSS = 2;
export const DOWN = 4;
export const PLACES = ACROSS * DOWN;

export interface Glyphs {
  /** Size of one character in pixels. */
  width: number;
  height: number;
  /** How much of each pixel the characters cover, from 0 to 255. They stand side by side in one row. */
  coverage: Uint8Array<ArrayBuffer>;
}

/** Draws all characters in the computer's own monospace font. */
export function drawGlyphs(height: number): Glyphs {
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d', { willReadFrequently: true })!;
  // Large enough for the capital letters to fill the height.
  const font = `bold ${Math.round(height * 1.2)}px Consolas, Menlo, 'DejaVu Sans Mono', monospace`;
  context.font = font;
  const width = Math.max(ACROSS, Math.round(context.measureText('M').width));

  // Changing the size also resets the font.
  canvas.width = width * CHARACTERS.length;
  canvas.height = height;
  context.font = font;
  context.fillStyle = '#fff';
  context.textAlign = 'center';
  context.textBaseline = 'alphabetic';
  CHARACTERS.forEach((character, i) => {
    context.save();
    context.beginPath();
    context.rect(i * width, 0, width, height);
    context.clip();
    context.fillText(character, (i + 0.5) * width, Math.round(height * 0.9));
    context.restore();
  });

  const { data } = context.getImageData(0, 0, canvas.width, height);
  return { width, height, coverage: Uint8Array.from({ length: data.length / 4 }, (_, i) => data[i * 4 + 3]) };
}

/**
 * How full each character is in every place, from 0 to 1. The places run from left to right
 * and then down. In each place, the fullest character counts as 1.
 */
export function measureShapes({ width, height, coverage }: Glyphs): number[][] {
  const count = coverage.length / (width * height);
  const shapes = Array.from({ length: count }, (_, glyph) => {
    const sums = new Array<number>(PLACES).fill(0);
    const pixels = new Array<number>(PLACES).fill(0);
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const place = Math.floor((y * DOWN) / height) * ACROSS + Math.floor((x * ACROSS) / width);
        sums[place] += coverage[y * width * count + glyph * width + x] / 255;
        pixels[place] += 1;
      }
    }
    return sums.map((sum, place) => sum / pixels[place]);
  });
  const fullest = shapes[0].map((_, place) => Math.max(...shapes.map((shape) => shape[place])));
  return shapes.map((shape) => shape.map((value, place) => (fullest[place] ? value / fullest[place] : 0)));
}
