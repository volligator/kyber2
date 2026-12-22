<img src="assets/icon.svg" width="64" height="64" alt="">

# kyber2

A browser game made with [Three.js](https://threejs.org), meant to run on a school computer. There is no game code yet.

AI agents working on this project follow [AGENTS.md](AGENTS.md).

## Target computer

The game has to run well on this machine:

| Part | Spec |
| --- | --- |
| Model | HP EliteOne 800 all-in-one, probably the G1 |
| Processor | 4th-generation Intel Core (Haswell, around 2013), listed as "Intel64 Family 6 Model 60" |
| Graphics | Not listed. Probably the built-in Intel HD Graphics 4600; some units had an AMD Radeon HD 7650A |
| Memory | 16 GB |
| Storage | 512 GB HDD |
| Screen | Probably 1920 × 1080 |
| System | Windows 10 |

The specs come from a listing for computers the school was giving away. The school now uses HP all-in-ones too, but the exact model isn't known yet. Treat this table as the slowest computer to support, and update it once the real model is known.

## Rendering: WebGL 2, not WebGPU

Use Three.js's `WebGLRenderer`. WebGPU isn't expected to work on this computer:

- Chrome's standard WebGPU on Windows needs DirectX 12. Intel [removed DirectX 12](https://www.intel.com/content/www/us/en/support/articles/000057520/graphics.html) from HD Graphics 4600 drivers, starting with version 15.40.44.5107, to fix a security problem. The AMD card doesn't support DirectX 12 either.
- Chrome has a [compatibility mode](https://developer.chrome.com/blog/new-in-webgpu-146) for older graphics, but it launched on Android. Google's [release posts](https://developer.chrome.com/docs/web-platform/webgpu/news) up to Chrome 160 don't announce it for Windows.
- Installing Windows 11 wouldn't help, because the graphics hardware and its drivers are the limit.

Don't use `WebGPURenderer` just for its [automatic WebGL 2 fallback](https://threejs.org/docs/pages/WebGPURenderer.html). In scenes with many separate objects, the fallback can be [much slower](https://github.com/mrdoob/three.js/issues/30560) than `WebGLRenderer`: one January 2026 test measured about 12 FPS against 60.

If the school's computers turn out to be newer, reconsider this before writing custom shaders. GLSL shaders written for `WebGLRenderer` don't work in `WebGPURenderer`.

### Check a computer

1. Press `Win + R` and run `dxdiag`. The **Display** tab shows the graphics card and driver version.
2. In Chrome or Edge, open any `https://` page, press `F12` and run this in the console:

   ```js
   await navigator.gpu?.requestAdapter()
   ```

   `null` or `undefined` means WebGPU doesn't work there.

## Keeping it fast

- **Draw few separate objects.** Merge static geometry, share materials, and use `InstancedMesh` for repeated objects.
- **Draw fewer pixels.** Keep the pixel ratio at 1 or lower, and be ready to render below 1080p and scale up.
- **Keep lighting cheap.** Prefer baked lighting to real-time shadows, and avoid full-screen effects.
- **Keep downloads small.** Use low-poly `.glb` models and small or compressed textures. The hard drive may also be slow.
- **Measure on the real computer.** A game that runs well on a development PC can still be slow here.

---

Created in [T3 Code](https://t3.codes).
