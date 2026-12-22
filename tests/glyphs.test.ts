import test from 'node:test';
import assert from 'node:assert/strict';
import { ACROSS, CHARACTERS, DOWN, measureShapes, PLACES } from '../src/engine/glyphs';

/** Characters of 4 × 8 pixels, where `ink` says which pixels are covered. */
function glyphs(...inks: ((x: number, y: number) => boolean)[]) {
  const [width, height] = [ACROSS * 2, DOWN * 2];
  const coverage = new Uint8Array(width * height * inks.length);
  inks.forEach((ink, i) => {
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) if (ink(x, y)) coverage[y * width * inks.length + i * width + x] = 255;
    }
  });
  return { width, height, coverage };
}

test('measures each place of each character from left to right and down', () => {
  const [empty, full, left, bottom] = measureShapes(
    glyphs(
      () => false,
      () => true,
      (x) => x < 2,
      (_, y) => y >= 6,
    ),
  );
  assert.deepEqual(empty, new Array(PLACES).fill(0));
  assert.deepEqual(full, new Array(PLACES).fill(1));
  assert.deepEqual(left, [1, 0, 1, 0, 1, 0, 1, 0]);
  assert.deepEqual(bottom, [0, 0, 0, 0, 0, 0, 1, 1]);
});
test('counts the fullest character in a place as 1', () => {
  const [thin, thick] = measureShapes(
    glyphs(
      (x) => x === 0,
      (x, y) => x === 0 || (x === 1 && y % 2 === 0),
    ),
  );
  assert.equal(thick[0], 1);
  assert.ok(Math.abs(thin[0] - 2 / 3) < 1e-9);
  assert.equal(thick[1], 0);
});
test('uses each character once, and few enough to fit in 8 bits', () => {
  assert.equal(new Set(CHARACTERS).size, CHARACTERS.length);
  assert.ok(CHARACTERS.length <= 256);
  assert.ok(CHARACTERS.every((character) => character >= ' ' && character <= '~'));
});
