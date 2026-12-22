import { Input } from './player/input';
import { Player } from './player/physics';
import { View } from './player/camera';
import { config } from './player/config';
import { PerspectiveCamera, Scene } from 'three/webgpu';
import { Ascii } from './engine/ascii';
import { applyShadows, GRAPHICS } from './engine/graphics';
import { FIXED_DT, startLoop } from './engine/loop';
import { createRenderer, scaleForRows, setResolution } from './engine/renderer';
import { ResolutionScaler } from './engine/resolution';
import { createStats } from './engine/stats';
import { Menu } from './menu';
import { loadSettings, saveSettings } from './settings';
import { LOOKS } from './world/looks';
import type { Look } from './world/looks/look';
import { Scenery } from './world/scenery';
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
const scenery = new Scenery(scene, level);
const ascii = new Ascii(renderer);

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  updateResolution();
});

const stats = createStats(document.querySelector<HTMLElement>('#stats')!, renderer, backend);

let settings = loadSettings();
let resolution = new ResolutionScaler();
let look: Look;
/** Part of the full resolution that is drawn. */
let scale = 1;
function updateResolution() {
  // Text has to be sharp, and the scene behind it is small at any resolution.
  const { maxPixelRatio } = GRAPHICS[settings.ascii ? 'ultra' : settings.graphics];
  const pixelRows = settings.ascii ? undefined : look.pixelRows;
  if (settings.ascii) scale = 1;
  else scale = pixelRows ? scaleForRows(pixelRows, maxPixelRatio) : resolution.scale;
  setResolution(renderer, scale, maxPixelRatio);
  canvas.classList.toggle('pixelated', pixelRows !== undefined);
  // A computer that needs a lower resolution also gets less grass, down to 40%.
  if (scenery.grass) scenery.grass.quality = 1 - (1 - resolution.scale) * 1.5;
}
function useSettings() {
  look = LOOKS[settings.look];
  resolution = new ResolutionScaler();
  scenery.show(look, GRAPHICS[settings.graphics].grass);
  applyShadows(settings.graphics, renderer, scene);
  updateResolution();
}
useSettings();
function draw() {
  if (settings.ascii) ascii.render(scene, camera);
  else renderer.render(scene, camera);
}

const input = new Input();
const menu = new Menu({
  settings,
  onPlay: () => input.capture(),
  onChange(chosen) {
    settings = chosen;
    saveSettings(settings);
    useSettings();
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
/** Also runs while the game is paused, so the wind keeps blowing behind the menu. */
let seconds = 0;
startLoop(renderer, {
  fixedUpdate() {
    if (!isPaused()) tick();
  },
  frameUpdate(dt, alpha) {
    view.draw(isPaused() ? 1 : alpha);
    seconds += dt;
    scenery.update(seconds, dt, camera.position, player.position);
  },
  render(frameTime) {
    if (GRAPHICS[settings.graphics].adaptiveResolution && resolution.sample(frameTime)) updateResolution();
    draw();
    stats.frame(frameTime, scale);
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
      scenery,
      ascii,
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
        scenery.update(seconds, FIXED_DT, camera.position, player.position);
        draw();
      },
    },
  });
}
