import test from 'node:test';
import assert from 'node:assert/strict';
import { ResolutionScaler } from '../src/engine/resolution';

/** Plays for a number of seconds on a computer whose frame time depends on the scale. */
function play(scaler: ResolutionScaler, seconds: number, frameTime: (scale: number) => number) {
  let changes = 0;
  for (let time = 0; time < seconds; ) {
    const frame = frameTime(scaler.scale);
    time += frame;
    if (scaler.sample(frame)) changes += 1;
  }
  return changes;
}
/** Limited by the number of pixels, on a 60 Hz screen. */
const pixelBound = (full: number) => (scale: number) => Math.max(1 / 60, full * scale * scale);

test('a fast computer stays at full resolution', () => {
  const scaler = new ResolutionScaler();
  assert.equal(play(scaler, 60, () => 1 / 60), 0);
  assert.equal(scaler.scale, 1);
});
test('a slow graphics chip gets a lower resolution that holds 60 FPS', () => {
  const scaler = new ResolutionScaler();
  play(scaler, 20, pixelBound(1 / 40));
  assert.equal(scaler.scale, 0.8);
});
test('retries become rare instead of switching back and forth', () => {
  const scaler = new ResolutionScaler();
  play(scaler, 60, pixelBound(1 / 40));
  assert(play(scaler, 300, pixelBound(1 / 40)) <= 8);
});
test('resolution recovers when the load goes away', () => {
  const scaler = new ResolutionScaler();
  play(scaler, 20, pixelBound(1 / 40));
  play(scaler, 60, () => 1 / 60);
  assert.equal(scaler.scale, 1);
});
test('goes back to full resolution when lowering it does not help', () => {
  const scaler = new ResolutionScaler();
  play(scaler, 60, () => 1 / 30);
  assert.equal(scaler.scale, 1);
  assert.equal(play(scaler, 60, () => 1 / 30), 0);
});
test('ignores hidden tabs and loading stalls', () => {
  const scaler = new ResolutionScaler();
  assert.equal(play(scaler, 60, () => 1), 0);
});
