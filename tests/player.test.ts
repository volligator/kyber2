import { Scene, Vector3 } from 'three/webgpu';
import { createTestLevel } from '../src/world/testLevel';
import { Input } from '../src/player/input';
import { Player } from '../src/player/physics';
import test from 'node:test';
import assert from 'node:assert/strict';
// Signs and the grid only need a no-op drawing context in Node.
globalThis.document = {
  createElement: () => ({ getContext: () => ({ fillText() {}, fillRect() {}, strokeRect() {} }) }),
} as any;
const level = createTestLevel(new Scene());
const i = new Input(),
  p = new Player(level, i),
  v = p.position;
function run(n: number, ...keys: string[]) {
  i.keys = new Set(keys);
  while (n-- > 0) p.update(1 / 60);
}
function start(x: number, z: number, y = 0) {
  p.reset(new Vector3(x, y, z));
  run(1);
}
const w = 'KeyW',
  s = 'KeyS',
  fast = 'ShiftLeft';
for (const x of [-26.5, -23.5, -20.5, -10, -6, -2, 2, 21]) {
  for (const pace of ['walk', fast])
    test('round trip at ' + x + ' ' + pace, () => {
      start(x, -5);
      const end = x < -12 ? -17 : -25;
      for (let n = 0; n < 400 && v.z > end; n++) {
        run(1, w, pace);
        assert(p.grounded);
      }
      assert(v.z <= end);
      if (x !== 21) assert(v.y > 2.39);
      for (let n = 0; n < 400 && v.z < -5; n++) {
        run(1, s, pace);
        assert(p.grounded, JSON.stringify(v));
      }
      assert(v.z >= -5 && v.y === 0);
    });
}
test('step limit', () => {
  start(-17.5, -12);
  run(100, w);
  assert.equal(v.y, 0);
});
test('steep slide and repeated jumps with strafe', () => {
  for (const x of [6, 10]) {
    start(x, -23.5, 3);
    run(90, w);
    assert.equal(v.y, 0);
    for (let j = 0; j < 240; j++) {
      i.jump = j % 45 === 0;
      run(1, w, fast, j % 20 < 10 ? 'KeyA' : 'KeyD');
      assert(v.y < 1.2);
    }
  }
});
test('side slope idle and traverse', () => {
  start(32, -9, 2);
  run(40);
  const at = v.clone();
  run(120);
  assert(v.equals(at));
  run(100, w);
  assert.equal(v.x, 32);
  assert(Math.abs(v.y - at.y) < 0.00001 && v.z < -15);
});
test('jump both ways and snap without a second jump', () => {
  for (const key of [w, s]) {
    start(-2, -22, 2);
    run(40);
    run(8, key);
    i.jump = true;
    run(1, key);
    assert(p.jumped && !p.grounded);
    for (let j = 0; j < 90; j++) {
      run(1, key);
      assert(!p.jumped);
    }
    assert(p.grounded);
  }
});
test('ceiling stops ascent without shaking, can retreat', () => {
  start(25, 6);
  run(120, s);
  const at = v.clone();
  run(100, s);
  assert(v.equals(at) && v.y + 0.001 < 0.8 && v.y > 0.7);
  run(90, w);
  assert(v.z < 8);
});
test('wall along ramp edge', () => {
  start(-0.35, -18);
  run(70, w, 'KeyD');
  assert(v.y > 0 && v.z < -20);
});
test('tunnel prevents standing until clear', () => {
  start(14, 6);
  run(100, s, 'KeyC', fast);
  run(100, s);
  assert(p.height < 1.3 && v.z > 12);
  run(130, s);
  assert.equal(p.height, 1.8);
});
test('diagonal limit', () => {
  start(0, 0);
  run(60, s);
  const straight = v.length();
  start(0, 0);
  run(60, s, 'KeyD');
  assert(Math.abs(v.length() - straight) < 1e-6);
});
test('high speed wall and floor', () => {
  start(0, 45, 10);
  p.velocity.set(0, -150, 0);
  run(6);
  assert.equal(v.y, 0);
  p.velocity.z = 500;
  run(1);
  assert(v.z < 49 && v.z > 48);
});
test('acute corner', () => {
  start(40, 6);
  run(150, s, fast);
  const at = v.clone();
  run(120, s, fast);
  assert(v.distanceTo(at) < 0.001 && v.z < 14 && v.z > 13);
});
test('constant speed on 35 degree incline', () => {
  start(-2, -18);
  run(36, w);
  const at = v.clone();
  run(15, w);
  assert(Math.abs(v.distanceTo(at) - 1.1) < 0.01);
});
test('jump buffer before landing', () => {
  start(0, 0, 0.15);
  i.jump = true;
  run(1);
  assert(!p.jumped);
  run(6);
  assert(p.velocity.y > 0);
});
test('coyote jump after walking off a box', () => {
  start(-20, 9, 1.2);
  run(1, s);
  for (let n = 0; n < 50 && p.grounded; n++) run(1, s);
  assert(!p.grounded);
  run(2, s);
  i.jump = true;
  run(1, s);
  assert(p.jumped);
});
test('respawn after falling out of bounds', () => {
  start(80, 80, -21);
  assert(v.equals(level.spawn));
});
