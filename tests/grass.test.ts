import test from 'node:test';
import assert from 'node:assert/strict';
import { LevelBuilder } from '../src/world/builder';
import { createGrassField, type GrassField } from '../src/world/field';
import { densityAt } from '../src/world/grass';

const SIZE = 20;
const color = 0xffffff;

function level(): LevelBuilder {
  const builder = new LevelBuilder();
  builder.box({ x: 0, z: 0, y: -1, width: SIZE, height: 1, depth: SIZE, color, grassy: true });
  return builder;
}
function at({ size, samples, heights, growth }: GrassField, x: number, z: number) {
  const cell = (value: number) => Math.floor(((value + size / 2) / size) * samples);
  const i = cell(z) * samples + cell(x);
  return { height: heights[i], grows: growth[i] === 1 };
}

test('grass grows on open ground but not on, under or right next to an obstacle', () => {
  const builder = level();
  builder.box({ x: 0, z: 0, width: 2, height: 1, depth: 2, color });
  builder.box({ x: 6, z: 0, y: 2, width: 2, height: 0.3, depth: 2, color });
  const field = createGrassField(builder.build(), SIZE);
  assert.deepEqual(at(field, -5, -5), { height: 0, grows: true });
  assert.deepEqual(at(field, 0, 0), { height: 1, grows: false });
  assert.equal(at(field, 6, 0).grows, false);
  assert.equal(at(field, 1.1, 0).grows, false);
  assert.equal(at(field, 1.6, 0).grows, true);
});
test('grass follows a grassy slope', () => {
  const builder = level();
  builder.ramp({ x: 0, z: 4, width: 6, rise: 2, angle: 30, color, grassy: true });
  const field = createGrassField(builder.build(), SIZE);
  const { height, grows } = at(field, 0.1, 2.1);
  // Samples are 0.25 m apart, so the height is that of a point nearby.
  assert.ok(grows && Math.abs(height - (4 - 2.1) * Math.tan(Math.PI / 6)) < 0.1, `height ${height}`);
});
test('grass leaves out bare areas', () => {
  const field = createGrassField(level().build(), SIZE, [{ minX: -1, maxX: 1, minZ: -8, maxZ: 8 }]);
  assert.equal(at(field, 0, 3).grows, false);
  assert.equal(at(field, 3, 3).grows, true);
});
test('grass thins out with distance and ends at the limit', () => {
  assert.equal(densityAt(0, 28), 1);
  let last = 1;
  for (let distance = 0; distance <= 28; distance += 0.5) {
    const density = densityAt(distance, 28);
    assert.ok(density <= last);
    last = density;
  }
  assert.equal(last, 0);
});
