<img src="assets/icon.svg" width="64" height="64" alt="">

# kyber2

A browser game made with [Three.js](https://threejs.org), meant to run on school computers. It will be hosted on a classmate's website. So far it has first-person movement and a course to test it on.

AI agents working on this project follow [AGENTS.md](AGENTS.md).

## Run it

Needs [Node.js](https://nodejs.org) 22.12 or newer.

```sh
npm install
npm run dev
```

Open the address it prints. `npm run build` type-checks the code and writes the finished game to `dist/`. `npm test` runs the automated tests.

## Controls

Click the game to capture the mouse, and press `Esc` to release it.

| Action | Key |
| --- | --- |
| Look | Mouse |
| Move | `W` `A` `S` `D` or arrow keys |
| Jump | `Space` |
| Sprint | `Shift` |
| Crouch | `C` |

Speeds, jump height, slope limit and camera effects are set in [src/player/config.ts](src/player/config.ts). Set `motion` to `0` there to turn the camera effects off.

## Goals

- **Opens in the browser.** It must work in Chrome on the school's computers, and should work in other current browsers.
- **60 FPS** on the school's computers.

## Put it on a website

1. Run `npm run build`.
2. Copy everything inside `dist/` to a folder on the website, such as `games/kyber2/`. It works from any folder and needs no server code.
3. Serve the site over **HTTPS**. Browsers turn WebGPU off on plain `http://` sites, and the game then uses WebGL 2.

Opening `index.html` by double-clicking it doesn't work. It has to come from a web server.

To show the game inside another page, use an `<iframe>`. If the iframe has a `sandbox` attribute, it needs `allow-scripts`, `allow-same-origin` and `allow-pointer-lock`, or the game won't start or can't capture the mouse.

## Target computer

This is the slowest computer the game should run on:

| Part | Spec |
| --- | --- |
| Model | HP EliteOne 800 all-in-one, probably the G1 |
| Processor | 4th-generation Intel Core (Haswell, around 2013), listed as "Intel64 Family 6 Model 60" |
| Graphics | Not listed. Probably the built-in Intel HD Graphics 4600; some units had an AMD Radeon HD 7650A |
| Memory | 16 GB |
| Storage | 512 GB HDD |
| Screen | Probably 1920 × 1080 |
| System | Windows 10 |

The specs come from a listing for computers the school was giving away. The school now uses HP all-in-ones with Windows 11 Pro. The exact model isn't known, but they are probably much newer. Update this table once the real model is known.

## Rendering: WebGPU, with WebGL 2 as fallback

The game uses Three.js's `WebGPURenderer`. If the browser has no WebGPU, it [switches to WebGL 2](https://threejs.org/docs/pages/WebGPURenderer.html) by itself. The overlay in the top left corner shows which one is active. Add `?webgl` to the address to force WebGL 2.

- **The school's current computers** should support WebGPU, but this hasn't been tested on one.
- **The computer in the table** will most likely use WebGL 2. Intel [removed DirectX 12](https://www.intel.com/content/www/us/en/support/articles/000057520/graphics.html) from its graphics drivers, and Chrome's WebGPU on Windows needs it.

The game doesn't use WebGPU directly, without Three.js, because it would then not open at all on computers without WebGPU.

Supporting both has two consequences for the code:

- **Test both.** Everything has to work with `?webgl` too, so don't rely on WebGPU-only features such as compute shaders without an alternative.
- **Keep the number of separate objects low.** `WebGPURenderer` can be [much slower](https://github.com/mrdoob/three.js/issues/30560) than the older `WebGLRenderer` with thousands of them, especially on WebGL 2.

Import from `three/webgpu`, and write custom shaders in TSL (Three.js's shading language). GLSL `ShaderMaterial` doesn't work with this renderer.

### Check a computer

1. Press `Win + R` and run `dxdiag`. The **Display** tab shows the graphics card and driver version.
2. In Chrome or Edge, open any `https://` page, press `F12` and run this in the console:

   ```js
   await navigator.gpu?.requestAdapter()
   ```

   `null` or `undefined` means WebGPU doesn't work there.

## Keeping it fast

If the game can't hold 60 FPS, it lowers its render resolution in steps, down to 60%, and raises it again when it can. The overlay shows the current resolution. This helps when the graphics chip is the limit, but not when the processor is, so the rules below still matter:

- **Draw few separate objects.** Merge static geometry, share materials, and use `InstancedMesh` for repeated objects.
- **Draw fewer pixels.** Avoid layers of see-through objects, and keep the pixel ratio at 1 or lower.
- **Keep lighting cheap.** Prefer baked lighting to real-time shadows, and avoid full-screen effects.
- **Keep downloads small.** Use low-poly `.glb` models and small or compressed textures. The hard drive may also be slow.
- **Measure on the real computer.** A game that runs well on a development PC can still be slow here.

---

Created in [T3 Code](https://t3.codes).
