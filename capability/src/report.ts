import { toCanvas } from 'qrcode';
import { GRASS_STEPS, HEIGHT, LIVE_BLADES, TEST_NAMES, WIDTH, type Backend, type BackendResult } from './benchmark';
import type { FeatureInfo, GpuInfo, SystemInfo } from './system';

export interface Results {
  date: Date;
  system: SystemInfo;
  gpu: GpuInfo;
  features: FeatureInfo;
  benchmarks: Record<Backend, BackendResult>;
  /** The tab was hidden during the test, so the speeds are wrong. */
  interrupted: boolean;
}

const BACKENDS: Backend[] = ['WebGPU', 'WebGL 2'];
/** One frame at 60 FPS takes 16.7 ms. */
const FRAME_60 = 1000 / 60;
/** Leaves room for the rest of the game. */
const GRASS_FRAME = 12;

type Grade = 'good' | 'fair' | 'bad' | 'none';
const gradeTime = (ms: number | null): Grade =>
  ms === null ? 'none' : ms <= GRASS_FRAME ? 'good' : ms <= FRAME_60 ? 'fair' : 'bad';
const gradeAnswer = (answer: string): Grade => (answer.startsWith('yes') ? 'good' : 'bad');

/** Largest number of visible blades that fits in GRASS_FRAME, between the measured steps. */
export function grassBudget(result: BackendResult): string {
  const times = GRASS_STEPS.map((_, i) => result.times[i + 1]);
  if (times.some((time) => time === null)) return 'none';
  const points = [{ blades: 0, ms: 0 }, ...GRASS_STEPS.map((blades, i) => ({ blades, ms: times[i]! }))];
  const over = points.findIndex((point) => point.ms > GRASS_FRAME);
  if (over === -1) return `${GRASS_STEPS.at(-1)! / 1000}k+`;
  const [a, b] = [points[over - 1], points[over]];
  const blades = a.blades + ((GRASS_FRAME - a.ms) / (b.ms - a.ms)) * (b.blades - a.blades);
  return `${Math.round(blades / 1000)}k`;
}

const formatTime = (ms: number | null) => (ms === null ? 'failed' : ms < 10 ? ms.toFixed(2) : ms.toFixed(1));

/** The same results in a short form for the QR code. */
export function toCompactText({ date, system, gpu, features, benchmarks, interrupted }: Results): string {
  const speeds = (backend: Backend) => {
    const { times, live, error } = benchmarks[backend];
    return {
      ms: times.map((time) => time && Number(time.toFixed(2))),
      fps: live && [live.fps, live.lowFps],
      ...(error && { error }),
    };
  };
  return JSON.stringify({
    kyber2: 1,
    date: date.toISOString().slice(0, 16),
    os: system.os,
    browser: system.browser,
    threads: system.threads,
    memory: system.memory,
    screen: system.screen,
    hz: system.refreshHz,
    gpu: gpu.webglName,
    webgpuName: gpu.webgpuName,
    webgpu: gpu.webgpu,
    compat: gpu.compatibilityMode,
    compute: gpu.compute,
    maxTex: gpu.maxTexture,
    texFormats: gpu.compressedTextures,
    mouse: features.mouseCapture,
    full: features.fullscreen,
    sound: features.sound,
    save: features.saving,
    WebGPU: speeds('WebGPU'),
    WebGL2: speeds('WebGL 2'),
    ...(interrupted && { interrupted }),
  });
}

export async function showReport(root: HTMLElement, results: Results, onRestart: () => void): Promise<void> {
  const { date, system, gpu, features, benchmarks, interrupted } = results;
  const best = BACKENDS.find((backend) => benchmarks[backend].live);
  const live = best && benchmarks[best].live;
  const steady = live && live.fps >= 58;

  root.replaceChildren(
    element('header', '', [
      element('h1', '', ['kyber2 computer test']),
      element('time', '', [formatDate(date)]),
    ]),
    element('section', 'verdict', [
      verdict('WebGPU', gpu.webgpu, gradeAnswer(gpu.webgpu)),
      verdict('WebGL 2', gpu.webgl2 ? 'yes' : 'no', gpu.webgl2 ? 'good' : 'bad'),
      verdict(
        `Grass scene, ${best ?? 'no 3D'}`,
        live ? `${live.fps} FPS` : 'failed',
        steady ? 'good' : live && live.fps >= 45 ? 'fair' : 'bad',
      ),
    ]),
    element('section', 'speed', [
      element('h2', '', ['Time per frame (60 FPS needs 16.7 ms or less)']),
      speedTable(benchmarks),
      ...BACKENDS.filter((backend) => benchmarks[backend].error).map((backend) =>
        element('p', 'bad', [`${backend}: ${benchmarks[backend].error}`]),
      ),
      ...(interrupted ? [element('p', 'bad', ['The tab was hidden during the test. Run it again.'])] : []),
    ]),
    element('section', 'facts', [
      element('h2', '', ['Computer']),
      list([
        ['Graphics', gpu.webglName],
        ['WebGPU name', gpu.webgpuName],
        ['System', system.os],
        ['Browser', system.browser],
        ['Processor threads', system.threads],
        ['Memory', system.memory],
        ['Screen', `${system.screen}, ${system.refreshHz} Hz`],
      ]),
      element('h2', '', ['Works in this browser']),
      list([
        ['Compute shaders', gpu.compute],
        ['WebGPU compatibility mode', gpu.compatibilityMode],
        ['Mouse capture', features.mouseCapture],
        ['Fullscreen', features.fullscreen],
        ['Sound', features.sound],
        ['Saving progress', features.saving],
        ['Largest texture', gpu.maxTexture ? `${gpu.maxTexture} px` : 'none'],
        ['Compressed textures', gpu.compressedTextures],
      ]),
    ]),
  );

  const code = document.createElement('canvas');
  await toCanvas(code, toCompactText(results), { errorCorrectionLevel: 'L', margin: 3, scale: 6 });
  code.removeAttribute('style');
  const again = element('button', '', ['Run again']) as HTMLButtonElement;
  again.type = 'button';
  again.onclick = onRestart;
  root.append(
    element('aside', '', [
      code,
      element('p', '', ['Take a photo of the whole screen, with this code sharp and in full view.']),
      again,
    ]),
  );
}

function speedTable(benchmarks: Results['benchmarks']): HTMLElement {
  const row = (name: string, cells: [string, Grade][]) =>
    element('tr', '', [element('th', '', [name]), ...cells.map(([text, grade]) => element('td', grade, [text]))]);
  const body = TEST_NAMES.map((name, i) =>
    row(name, BACKENDS.map((backend) => {
      const time = benchmarks[backend].times[i];
      return [time === null ? 'failed' : `${formatTime(time)} ms`, gradeTime(time)];
    })),
  );
  body.push(
    row('Grass that fits in 12 ms', BACKENDS.map((b) => [grassBudget(benchmarks[b]), 'none'])),
    row(`Real FPS, ${LIVE_BLADES / 1000}k blades`, BACKENDS.map((b) => {
      const { live } = benchmarks[b];
      return live ? [`${live.fps} (low ${live.lowFps})`, live.fps >= 58 ? 'good' : 'bad'] : ['failed', 'none'];
    })),
  );
  const head = element('tr', '', [element('th', '', [`${WIDTH}×${HEIGHT}`]), ...BACKENDS.map((b) => element('th', '', [b]))]);
  return element('table', '', [head, ...body]);
}

const verdict = (label: string, answer: string, grade: Grade) =>
  element('div', grade, [element('span', '', [label]), element('strong', '', [answer])]);

const list = (rows: [string, string][]) =>
  element('dl', '', rows.flatMap(([name, value]) => [
    element('dt', '', [name]),
    element('dd', /^(no\b|wrong)/.test(value) && name !== 'WebGPU compatibility mode' ? 'bad' : '', [value]),
  ]));

function formatDate(date: Date): string {
  const two = (value: number) => String(value).padStart(2, '0');
  const day = `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
  return `${day} ${two(date.getHours())}:${two(date.getMinutes())}`;
}

function element(tag: string, className: string, children: (Node | string)[]): HTMLElement {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.append(...children);
  return node;
}
