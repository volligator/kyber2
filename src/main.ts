import { Input } from './player/input';
import { Player } from './player/physics';
import { View } from './player/camera';
import { config } from './player/config';
import { PerspectiveCamera, Scene } from 'three/webgpu';
import { FIXED_DT, startLoop } from './engine/loop';
import { createRenderer, setResolution } from './engine/renderer';
import { ResolutionScaler } from './engine/resolution';
import { createStats } from './engine/stats';
import { createTestLevel } from './world/testLevel';

const canvas = document.querySelector<HTMLCanvasElement>('#game')!;
const { renderer, backend } = await createRenderer(canvas).catch((error: unknown) => {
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
});

const stats = createStats(document.querySelector<HTMLElement>('#stats')!, renderer, backend);

const resolution = new ResolutionScaler();

const input = new Input();
input.attach(canvas);
const player = new Player(level, input);
const view = new View(camera, player, input);
let paused = false;
function tick() {
  player.update(FIXED_DT);
  view.tick(FIXED_DT);
}
tick();
startLoop(renderer, {
  fixedUpdate() {
    if (!paused) tick();
  },
  frameUpdate(_, alpha) {
    view.draw(paused ? 1 : alpha);
  },
  render(frameTime) {
    if (resolution.sample(frameTime)) setResolution(renderer, resolution.scale);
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
