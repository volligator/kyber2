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

1. Open the game in the T3 Code browser with `preview_open`.
2. Call `preview_recording_start`, play through the part you want to check, then call `preview_recording_stop`. It returns the path of the clip, which can be up to 50 MB.
3. Give Astra 6.3 the absolute path and say what to look for. FFmpeg is installed if the clip needs trimming or converting.

For something that doesn't move, take a screenshot with `preview_snapshot` instead. Clips show how the game looks on this PC, not how fast it runs on the school computer.
