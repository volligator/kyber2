import test from 'node:test';
import assert from 'node:assert/strict';
import { loadSettings, saveSettings } from '../src/settings';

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
const DEFAULTS = { graphics: 'school', look: 'meadow', ascii: false };

test('starts with the graphics for slow computers and remembers other choices', () => {
  const storage = fakeStorage();
  useStorage(() => storage);
  assert.deepEqual(loadSettings(), DEFAULTS);
  saveSettings({ graphics: 'ultra', look: 'ink', ascii: true });
  assert.deepEqual(loadSettings(), { graphics: 'ultra', look: 'ink', ascii: true });
});
test('ignores saved choices that do not exist', () => {
  useStorage(() => ({ getItem: () => 'toString' }) as unknown as Storage);
  assert.deepEqual(loadSettings(), DEFAULTS);
});
test('works when the browser blocks storage', () => {
  useStorage(() => {
    throw new DOMException('blocked', 'SecurityError');
  });
  saveSettings({ graphics: 'ultra', look: 'ink', ascii: true });
  assert.deepEqual(loadSettings(), DEFAULTS);
});
