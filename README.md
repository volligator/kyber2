<img src="assets/icon.svg" width="64" height="64" alt="">

# kyber2

A browser game made with [Three.js](https://threejs.org), meant to run on school computers. Play it at [kyber2.volli.page](https://kyber2.volli.page). It will also be hosted on a classmate's website. So far it has a start menu, first-person movement, a course to test it on and nine looks to choose from.

AI agents working on this project follow [AGENTS.md](AGENTS.md).

## Run it

Needs [Node.js](https://nodejs.org) 22.12 or newer.

```sh
npm install
npm run dev
```

Open the address it prints. `npm run build` type-checks the code and writes the finished game to `dist/`. `npm test` runs the automated tests.

## Controls

Click **Start** to play. `Esc` pauses the game and releases the mouse.

| Action | Key |
| --- | --- |
| Look | Mouse |
| Move | `W` `A` `S` `D` or arrow keys |
| Jump | `Space` |
| Sprint | `Shift` |
| Crouch | `C` |

Speeds, jump height, slope limit and camera effects are set in [src/player/config.ts](src/player/config.ts). Set `motion` to `0` there to turn the camera effects off.

## Looks

**Settings** in the menu has nine looks. Each one changes the grass, ground, sky, light and obstacles. The game behind the menu shows the choice right away, and the browser remembers it.

| Look | Style |
| --- | --- |
| Meadow (default) | Soft, sunny field with flowers |
| Cartoon | Flat colors, dark outlines and chunky grass |
| Low poly | Folded shapes, pastel colors and pointed mountains |
| Ink | Pen and brush on white paper, with a red sun |
| Harvest | Tall wheat in the evening sun |
| Neon | Glowing grid, striped sun and grass with light running through it |
| Pixel | Large pixels, few colors and wind in steps |
| Night glow | Another planet at night, with plants that light up near the player |
| Plain | The bare test course with a one-meter grid and no grass. The fastest |

The looks are in [src/world/looks](src/world/looks). To add one, copy the file that comes closest, change it, and list it in [index.ts](src/world/looks/index.ts). It then appears in the settings by itself.

The grass is in [src/world/grass.ts](src/world/grass.ts). It grows on every part of the level that is marked `grassy`, as long as nothing covers it. The wind moves it in the shader, and it bends away from the player.

### ASCII

**ASCII** in **Settings** turns the whole picture into colored text, 90 lines high. It works with every look and is off by default. The menu and the overlay stay as they are.

The scene is first drawn small, with 2 × 4 pixels per character. A shader then compares those pixels with the shape of each character and picks the closest one, so edges and slopes stay visible. The last step draws the text at the screen's full resolution. When the game can't hold 60 FPS, the School PC preset only thins the grass here, so the text stays sharp. The code is in [src/engine/ascii.ts](src/engine/ascii.ts), and the list of characters is in [src/engine/glyphs.ts](src/engine/glyphs.ts).

## Graphics presets

**Settings** also has two presets. The browser remembers this choice too, and changing it doesn't need a reload.

| | School PC (default) | Ultra |
| --- | --- | --- |
| Resolution | Lowered when the game can't hold 60 FPS, and never above one rendered pixel per page pixel | Always the screen's full resolution |
| Shadows | No | Yes |
| Grass | Up to 28 m away. Thinner when the game can't hold 60 FPS | Up to 48 m away, and up to three times as dense |

The presets are defined in [src/engine/graphics.ts](src/engine/graphics.ts). New effects that cost speed belong in Ultra only.

## Goals

- **Opens in the browser.** It must work in Chrome on the school's computers, and should work in other current browsers.
- **60 FPS** on the school's computers with the School PC preset.

## Put it on a website

[kyber2.volli.page](https://kyber2.volli.page) and [capability.volli.page](https://capability.volli.page) run on Cloudflare. After signing in once with `npx wrangler login`, update them with `npm run deploy` and `npm run capability:deploy`.

To put the game on another website:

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

The game uses Three.js's `WebGPURenderer`. If the browser has no WebGPU, it [switches to WebGL 2](https://threejs.org/docs/pages/WebGPURenderer.html) by itself. The overlay in the top right corner shows which one is active. Add `?webgl` to the address to force WebGL 2.

- **The school's current computers** should support WebGPU, but this hasn't been tested on one.
- **The computer in the table** will most likely use WebGL 2. Intel [removed DirectX 12](https://www.intel.com/content/www/us/en/support/articles/000057520/graphics.html) from its graphics drivers, and Chrome's WebGPU on Windows needs it.

The game doesn't use WebGPU directly, without Three.js, because it would then not open at all on computers without WebGPU.

Supporting both has two consequences for the code:

- **Test both.** Everything has to work with `?webgl` too, so don't rely on WebGPU-only features such as compute shaders without an alternative.
- **Keep the number of separate objects low.** `WebGPURenderer` can be [much slower](https://github.com/mrdoob/three.js/issues/30560) than the older `WebGLRenderer` with thousands of them, especially on WebGL 2.

Import from `three/webgpu`, and write custom shaders in TSL (Three.js's shading language). GLSL `ShaderMaterial` doesn't work with this renderer.

## Test a computer

[capability.volli.page](https://capability.volli.page) shows whether a computer can run the game and how fast it is.

1. Open it in Chrome on that computer and press **Start the test**. It takes about 30 seconds.
2. When the results appear, take a photo of the whole screen, with the QR code sharp and in full view.
3. Send the photo to an agent in this project. [AGENTS.md](AGENTS.md) tells it how to record the results.

The test runs the game itself with the Meadow look and the School PC preset, both normally and as ASCII, and separate tests, on both WebGPU and WebGL 2. It doesn't send or save anything. Its code is in `capability/`.

## Keeping it fast

With the School PC preset, the game lowers its render resolution in steps, down to 60%, when it can't hold 60 FPS. It also thins the grass, down to 40%. It raises both again when it can. The overlay shows the current resolution. This helps when the graphics chip is the limit, but not when the processor is, so the rules below still matter:

- **Draw few separate objects.** Merge static geometry, share materials, and use `InstancedMesh` for repeated objects.
- **Draw fewer pixels.** Avoid layers of see-through objects, and keep the pixel ratio at 1 or lower.
- **Keep lighting cheap.** Prefer baked lighting, and keep real-time shadows and full-screen effects in the Ultra preset.
- **Keep downloads small.** Use low-poly `.glb` models and small or compressed textures. The hard drive may also be slow.
- **Measure on the real computer.** A game that runs well on a development PC can still be slow here.

---

Created in [T3 Code](https://t3.codes).
