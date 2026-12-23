import { WebGPURenderer } from 'three/webgpu';
import { asciiScene, courseScene, disposeScene, grassScene, objectsScene, type TestScene } from './scenes';

export type Backend = 'WebGPU' | 'WebGL 2';

/** Everything is measured at this size, so results from different screens can be compared. */
export const WIDTH = 1920;
export const HEIGHT = 1080;

export const GRASS_STEPS = [50_000, 150_000, 400_000];
export const OBJECTS = 1000;

/** The order is also the order in the QR code, so new tests go at the end. */
const TESTS: { name: string; create: (renderer: WebGPURenderer) => TestScene }[] = [
  { name: 'The game, Meadow look', create: courseScene },
  ...GRASS_STEPS.map((blades) => ({
    name: `Grass, ${blades / 1000}k blades`,
    create: () => grassScene(blades),
  })),
  { name: `${OBJECTS} separate objects`, create: () => objectsScene(OBJECTS) },
  { name: 'The game as ASCII', create: asciiScene },
];
export const TEST_NAMES = TESTS.map((test) => test.name);

export interface LiveResult {
  fps: number;
  /** Frame rate of the slowest 1% of frames. */
  lowFps: number;
}

export interface BackendResult {
  /** Average time per frame in milliseconds for each test, or null when it failed. */
  times: (number | null)[];
  live: LiveResult | null;
  error?: string;
}

/** Runs every test on one backend. `onStep` is called before each step. */
export async function runBenchmark(
  backend: Backend,
  stage: HTMLElement,
  onStep: (name: string) => void,
): Promise<BackendResult> {
  const times: (number | null)[] = TESTS.map(() => null);
  let live: LiveResult | null = null;
  const canvas = document.createElement('canvas');
  stage.replaceChildren(canvas);
  let renderer: WebGPURenderer | undefined;

  try {
    renderer = new WebGPURenderer({ canvas, antialias: true, forceWebGL: backend === 'WebGL 2' });
    renderer.setPixelRatio(1);
    renderer.setSize(WIDTH, HEIGHT, false);
    await renderer.init();
    if (getBackend(renderer) !== backend) throw new Error('not available');

    for (const [i, test] of TESTS.entries()) {
      onStep(test.name);
      const scene = test.create(renderer);
      times[i] = await measure(renderer, scene);
      disposeScene(scene);
    }
    onStep('Playing for 4 seconds');
    const scene = courseScene();
    live = await play(renderer, scene, 4000);
    disposeScene(scene);
    return { times, live };
  } catch (error) {
    return { times, live, error: error instanceof Error ? error.message.slice(0, 80) : String(error) };
  } finally {
    renderer?.dispose();
  }
}

export const backendSteps = TESTS.length + 1;

interface BackendInternals {
  isWebGPUBackend?: boolean;
  device?: GPUDevice;
  gl?: WebGL2RenderingContext;
}
const internals = (renderer: WebGPURenderer) => renderer.backend as unknown as BackendInternals;
const getBackend = (renderer: WebGPURenderer): Backend => (internals(renderer).isWebGPUBackend ? 'WebGPU' : 'WebGL 2');

/** Waits until the graphics chip has really drawn everything. */
async function finish(renderer: WebGPURenderer): Promise<void> {
  const { device, gl } = internals(renderer);
  if (device) await device.queue.onSubmittedWorkDone();
  else gl?.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
}

const nextFrame = () => new Promise<number>((resolve) => requestAnimationFrame(resolve));

/**
 * Draws frames back to back without waiting for the screen, so it also shows how much
 * time is left on computers that reach the screen's refresh rate.
 */
async function measure(renderer: WebGPURenderer, { scene, camera, animate, draw: drawScene }: TestScene): Promise<number> {
  const draw = (count: number) => {
    for (let i = 0; i < count; i += 1) {
      animate(performance.now() / 1000 + i / 60);
      if (drawScene) drawScene();
      else renderer.render(scene, camera);
    }
  };
  // The first frames also compile shaders and upload data.
  animate(0);
  await renderer.compileAsync(scene, camera);
  for (let i = 0; i < 3; i += 1) {
    draw(1);
    await finish(renderer);
    await nextFrame();
  }

  for (let count = 2; ; count *= 2) {
    const start = performance.now();
    draw(count);
    await finish(renderer);
    const elapsed = performance.now() - start;
    await nextFrame();
    if (elapsed >= 350 || count >= 2048) return elapsed / count;
    // Jump ahead when it is clearly fast, so quick computers don't take many rounds.
    if (elapsed < 40) count *= 2;
  }
}

/** Draws at the screen's own pace, like the real game. */
async function play(renderer: WebGPURenderer, scene: TestScene, duration: number): Promise<LiveResult> {
  await renderer.compileAsync(scene.scene, scene.camera);
  const gaps: number[] = [];
  let last = 0;
  let start = 0;
  let frame = 0;
  for (;;) {
    const now = await nextFrame();
    // Skip the first frames, which include setup work.
    if (frame === 10) start = now;
    if (frame > 10) gaps.push(now - last);
    if (frame > 10 && now - start >= duration) break;
    last = now;
    frame += 1;
    scene.animate(now / 1000);
    renderer.render(scene.scene, scene.camera);
  }
  const total = gaps.reduce((sum, gap) => sum + gap, 0);
  gaps.sort((a, b) => b - a);
  const slowest = gaps.slice(0, Math.max(1, Math.ceil(gaps.length / 100)));
  const slowAverage = slowest.reduce((sum, gap) => sum + gap, 0) / slowest.length;
  return { fps: Math.round((gaps.length * 1000) / total), lowFps: Math.round(1000 / slowAverage) };
}
