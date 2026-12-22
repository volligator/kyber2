import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPreset, savePreset } from '../src/engine/graphics';

function useStorage(get: () => Storage) {
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, get });
}
function fakeStorage(): Storage {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value),
  } as Storage;
}

test('starts with the preset for slow computers and remembers another choice', () => {
  const storage = fakeStorage();
  useStorage(() => storage);
  assert.equal(loadPreset(), 'school');
  savePreset('ultra');
  assert.equal(loadPreset(), 'ultra');
});
test('ignores a saved preset that does not exist', () => {
  useStorage(() => ({ getItem: () => 'toString' }) as unknown as Storage);
  assert.equal(loadPreset(), 'school');
});
test('works when the browser blocks storage', () => {
  useStorage(() => {
    throw new DOMException('blocked', 'SecurityError');
  });
  savePreset('ultra');
  assert.equal(loadPreset(), 'school');
});
