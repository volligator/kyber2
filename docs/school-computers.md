# Computer test results

Results from [capability.volli.page](https://capability.volli.page). Times are milliseconds per frame at 1920 × 1080, with the game using the Meadow look and the School PC preset. 60 FPS needs 16.7 ms or less, and 12 ms leaves room for the rest of the game.

No school computer has been tested yet.

## Laptop with Intel Iris Xe (not a school computer)

| Part | Result |
| --- | --- |
| Date | 22 December 2026 |
| Graphics | Intel Iris Xe Graphics (0x46A6), WebGPU name "intel gen-12lp" |
| System | Windows 11 (x86) |
| Processor threads | 20 |
| Memory | 16 GB or more |
| Screen | 2880 × 1800 at 200% zoom, 60 Hz |
| Largest texture | 16384 |
| Compressed textures | BC1-3, BC7 |
| WebGPU, compatibility mode, compute | Yes |
| Mouse capture, fullscreen, sound, saving | Yes |

| Test | Edge 159, WebGPU | Edge 159, WebGL 2 | Firefox 161, WebGPU | Firefox 161, WebGL 2 |
| --- | --- | --- | --- | --- |
| The game | 2.78 | 5.93 | 5.83 | 5.43 |
| 50k grass blades | 2.28 | 5.78 | 3.48 | 5.16 |
| 150k grass blades | 3.8 | 7.56 | 4.83 | 6.95 |
| 400k grass blades | 6.42 | 10.43 | 7.73 | 10.19 |
| 1000 separate objects | 5.09 | 6.39 | **89.25** | 6.83 |
| Real FPS in the game | 60 | 60 | 60 | 60 |
| FPS of the slowest 1% | 44 | 58 | 60 | 60 |

- The game holds 60 FPS in both browsers, and at least 400k grass blades fit.
- In Edge, WebGPU is about twice as fast as WebGL 2. In Firefox they are about equal in the game.
- Firefox with WebGPU is very slow with many separate objects. Draw repeated things as one instanced mesh.
- The slowest 1% is only two or three frames in this test, so a single hiccup explains the 44 in Edge.
- The game itself also ran at a steady 60 FPS with both graphics presets, and its tab used 237 MB of memory.

## ThinkPad L13 Gen 3 laptop (not a school computer)

| Part | Result |
| --- | --- |
| Date | 22 December 2026 |
| Processor | AMD Ryzen 7 PRO 5875U, 8 cores, 16 threads |
| Graphics | AMD Radeon Graphics, built into the processor |
| System | Windows 11 Pro |
| Memory | 32 GB |
| Screen | 2160 × 1350 at 150% zoom, 60 Hz |
| Largest texture | 16384 |
| Compressed textures | BC1-3, BC7 |
| WebGPU, compatibility mode, compute | Yes |
| Mouse capture, fullscreen, sound, saving | Yes |

The processor, graphics and memory come from Windows and the owner, because Brave hides them. The test showed "Brave" as the graphics chip, 8 threads and "8 GB or more".

| Test | Brave 159, WebGPU | Brave 159, WebGL 2 |
| --- | --- | --- |
| The game | 7.46 | 8.54 |
| 50k grass blades | 11.05 | 12.4 |
| 150k grass blades | 20.89 | 23.11 |
| 400k grass blades | 38.16 | 41.01 |
| 1000 separate objects | 6.46 | 7.12 |
| Real FPS in the game | 60 | 60 |
| FPS of the slowest 1% | 57 | 58 |

- The game holds 60 FPS with the School PC preset. About 60k grass blades fit in 12 ms with WebGPU, and 48k with WebGL 2.
- WebGPU needs 7 to 13% less time per frame than WebGL 2.
- The Ultra preset runs at about 50 FPS. It draws at the screen's full 2160 × 1350, with shadows and grass that is three times as dense and reaches further, and doesn't lower the resolution when it's too slow.
