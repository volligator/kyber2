import { backendSteps, runBenchmark, type Backend } from './benchmark';
import { showReport } from './report';
import { measureRefreshRate, readFeatures, readGpu, readSystem } from './system';

const find = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
const start = find('#start');
const progress = find('#progress');
const bar = find<HTMLProgressElement>('#bar');
const step = find('#step');
const stage = find('#stage');
const report = find('#report');

const TOTAL_STEPS = 2 + backendSteps * 2;
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function run(): Promise<void> {
  // First, while the click still counts as permission.
  const featuresReady = readFeatures();
  start.hidden = true;
  report.hidden = true;
  progress.hidden = false;

  let done = 0;
  const next = (text: string) => {
    step.textContent = text;
    bar.value = done / TOTAL_STEPS;
    done += 1;
  };
  let interrupted = document.hidden;
  const watch = () => (interrupted ||= document.hidden);
  document.addEventListener('visibilitychange', watch);

  next('Checking the browser');
  const features = await featuresReady;
  // Switching to fullscreen takes a moment and would disturb the first measurements.
  await pause(800);
  const refreshHz = await measureRefreshRate();
  const system = await readSystem(refreshHz);
  next('Checking the graphics');
  const gpu = await readGpu();

  const test = (backend: Backend) => runBenchmark(backend, stage, (name) => next(`${backend}: ${name}`));
  const benchmarks = { WebGPU: await test('WebGPU'), 'WebGL 2': await test('WebGL 2') };

  document.removeEventListener('visibilitychange', watch);
  stage.replaceChildren();
  progress.hidden = true;
  await showReport(report, { date: new Date(), system, gpu, features, benchmarks, interrupted }, startTest);
  report.hidden = false;
}

/** Shows a failure on the screen, so it ends up in the photo. */
function startTest(): void {
  run().catch((error: unknown) => {
    progress.hidden = false;
    step.textContent = `The test stopped at "${step.textContent}". Take a photo of this. ${String(error)}`;
  });
}

const button = find<HTMLButtonElement>('#run');
button.onclick = startTest;
button.disabled = false;
