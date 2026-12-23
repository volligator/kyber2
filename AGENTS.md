# Agent instructions

kyber2 is a Three.js game for a school computer. Read [README.md](README.md) for the target hardware before you make rendering, asset or performance decisions.

## Who does what

This section is for the main agent of a thread when it orchestrates. If another agent gave you your task, do that task yourself and don't delegate it further.

| Work | Agent | `delegate_task` target |
| --- | --- | --- |
| Analyze videos, motion and visuals | Astra 6.3 | `codex` / `gpt-6.3-astra` |
| Generate images and concept art | Gemini 4 Neon | `antigravity` / `gemini-4-neon` |
| Any research or web search | Gemini 4 Neon | `antigravity` / `gemini-4-neon` |
| Turn concept art into a 3D model | Opus 5.6, using Blender MCP | `claudeAgent` / `claude-opus-5-6` |

If one of these models is unavailable, tell the user. Don't switch to another model on your own.

A delegated agent sees only the task text, not the thread. Put the goal, the relevant constraints and absolute file paths in it.

## From concept art to 3D model

1. Gemini 4 Neon generates the concept art, saves it as an image file and reports the absolute path.
2. An Opus 5.6 agent gets that path, opens the image and builds the model in Blender through Blender MCP. The image is only a reference: the result must be real geometry, not the picture placed on a plane.
3. The Opus agent exports the model as `.glb`, which Three.js can load, and reports its path and triangle count.

When a model is animated, the Opus agent may make a quick local render to view the animation. Keep it short and low resolution. For a few still frames, `look` with `mode="frames"` is faster. Don't use the paid tools (`render_cloud`, `generate_video`) for this unless the user asks.

Blender MCP controls the one Blender window open on the user's computer, so run only one modeling agent at a time. If Blender MCP doesn't respond, ask the user to open Blender and start the MCP server in the addon.

## Recording the game

To check motion, animation or visual effects in the game, record a short clip with T3 Code's browser recorder:

1. Open the game in the T3 Code browser with `preview_open`. The game waits in its start menu. If **Start** says the browser didn't let the game use the mouse, run `kyber.menu.close()` in the page. `kyber` exists only with `npm run dev`.
2. Call `preview_recording_start`, play through the part you want to check, then call `preview_recording_stop`. It returns the path of the clip, which can be up to 50 MB.
3. Give Astra 6.3 the absolute path and say what to look for. FFmpeg is installed if the clip needs trimming or converting.

For something that doesn't move, take a screenshot with `preview_snapshot` instead. Clips show how the game looks on this PC, not how fast it runs on the school computer.

## Recording a computer test

The user may send a photo of the results screen from [capability.volli.page](https://capability.volli.page). To record it:

1. Read the QR code first, because it holds every result as JSON. Use the `zxing-wasm` package with `tryHarder: true` in a temporary folder, not in this project. `jsqr` fails on photos.
2. If the code can't be read, read the text on the screen. Mark any value you aren't sure about, and don't guess.
3. Add the results to `docs/school-computers.md`, and create the file if it doesn't exist. Use one section per computer with the date, graphics chip, system, browser, screen and all speeds.
4. If it is a school computer, update **Target computer** and **Rendering** in [README.md](README.md) to match.
5. Tell the user in plain words whether the game will hold 60 FPS there, which of WebGPU and WebGL 2 is faster, and how much grass fits.

In the JSON, `ms` is the time per frame at 1920 × 1080 for, in order: the game with the Meadow look and the School PC preset, 50k, 150k and 400k grass blades, 1000 separate objects, and the same game with the ASCII setting. The first two laptops in the file were tested without that last one. 60 FPS needs 16.7 ms or less, and 12 ms leaves room for the rest of the game. `fps` is the real frame rate in the game and the average of the slowest 1% of frames. It can't be higher than the screen's refresh rate, `hz`. If `interrupted` is there, the speeds are wrong and the test has to be run again.

Don't put the school's name or anything about people in the files.
