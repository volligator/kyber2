import { Input } from './player/input';
import { Player } from './player/physics';
import { View } from './player/camera';
import { config } from './player/config';
import { PerspectiveCamera, Scene } from 'three/webgpu';
import { applyGraphics, GRAPHICS, loadPreset, savePreset } from './engine/graphics';
import { FIXED_DT, startLoop } from './engine/loop';
import { createRenderer, setResolution } from './engine/renderer';
import { ResolutionScaler } from './engine/resolution';
import { createStats } from './engine/stats';
import { Menu } from './menu';
import { createTestLevel } from './world/testLevel';

const canvas = document.querySelector<HTMLCanvasElement>('#game')!;
const { renderer, backend } = await createRenderer(canvas).catch((error: unknown) => {
  document.querySelector<HTMLElement>('#menu')!.hidden = true;
  document.querySelector<HTMLElement>('#error')!.hidden = false;
  throw error;
});

const scene = new Scene();
const camera = new PerspectiveCamera(config.fov, window.innerWidth / window.innerHeight, 0.05, 200);
const level = createTestLevel(scene);

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  updateResolution();
});

const stats = createStats(document.querySelector<HTMLElement>('#stats')!, renderer, backend);

let preset = loadPreset();
let resolution = new ResolutionScaler();
function updateResolution() {
  setResolution(renderer, resolution.scale, GRAPHICS[preset].maxPixelRatio);
}
function usePreset() {
  resolution = new ResolutionScaler();
  updateResolution();
  applyGraphics(preset, renderer, scene);
}
usePreset();

const input = new Input();
const menu = new Menu({
  preset,
  onPlay: () => input.capture(),
  onPreset(chosen) {
    preset = chosen;
    savePreset(preset);
    usePreset();
  },
});
input.attach(canvas, (captured) => (captured ? menu.close() : menu.open()));

const player = new Player(level, input);
const view = new View(camera, player, input);
/** Set by agents and the console, separately from the menu. */
let paused = false;
const isPaused = () => paused || menu.isOpen;
function tick() {
  player.update(FIXED_DT);
  view.tick(FIXED_DT);
}
tick();
startLoop(renderer, {
  fixedUpdate() {
    if (!isPaused()) tick();
  },
  frameUpdate(_, alpha) {
    view.draw(isPaused() ? 1 : alpha);
  },
  render(frameTime) {
    if (GRAPHICS[preset].adaptiveResolution && resolution.sample(frameTime)) updateResolution();
    renderer.render(scene, camera);
    stats.frame(frameTime, resolution.scale);
  },
});

// Lets agents and the browser console inspect the running game. Not in the release build.
if (import.meta.env.DEV) {
  Object.assign(window, {
    kyber: {
      renderer,
      backend,
      scene,
      camera,
      level,
      player,
      input,
      config,
      menu,
      pause(value = true) {
        paused = value;
      },
      step(n = 1) {
        paused = true;
        while (n-- > 0) tick();
        view.draw(1);
        renderer.render(scene, camera);
      },
    },
  });
}
