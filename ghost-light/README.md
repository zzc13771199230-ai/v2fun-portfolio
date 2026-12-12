# Ghost Light: The Last Rehearsal · V2.6

The Lyric is coming down tomorrow. Its stage manager's hands haven't forgotten their marks. Open his diary, recover three things the room still remembers, and take the last light from the hand that remembers you.

## Play the four acts

1. **The desk.** Inspect the clock, record player, floor plan, glasses, and undeveloped prints. Open the rehearsal diary and choose **Go in**.
2. **The rehearsal hall.** Drag to look; use **WASD / arrow keys** on desktop or tap the floor to walk on touch. Visit the three memories in any order: align the folding mirror and raise its warm lights, hold the radio at its clear signal, and reassemble the photograph from six matching torn pieces.
3. **The first cue.** The mirror's blue-tape clue points to three reference positions. Drag the stand freely across the floor, or choose a blue mark, then call **GO**. The same transferred gesture is checked against the stand's actual final position.
4. **The stage.** Walk through the opened scenery, approach the old mark, and hold **Space** or **Kneel**. The higher standing hand misses; lowering the player's real 3D receiving point can meet the watchman's wrist. Return to the desk to see the four in-session photographs and the clock make midnight.

The top controls switch **English / 中文**, audio, and **Stage Check**. Stage Check shows the actual PBR performer, skeleton, and wrist/target evidence during the cues. Sound starts only in response to input. The four photographs come from the running WebGL canvas and stay local to the session.

## Serve or publish

From this folder, run:

```powershell
python -m http.server 8000 --bind 127.0.0.1
```

Open `http://127.0.0.1:8000/`. For GitHub Pages, publish the folder contents with relative paths intact. There is no build step, login, browser-side paid API, or separate CDN dependency. A WebGL 2 browser is required. The earlier two-cue rehearsal is kept in `rehearsal-v1.html` as a comparison build.

Three.js 0.168.0 and its add-ons are bundled from the official release, with decoder licenses under `vendor/three/`. Cormorant Garamond and IBM Plex Mono are bundled under their OFL terms; Chinese text uses local system fonts. Audio is synthesized on the device.

## What comes from V2Fun

- The stage manager was generated with **V2Fun Pro / PBR** and **V2Fun AI Auto-Rigging**. The eleven shipped prop models use V2Fun AI 3D (12 models total): the lantern, pedestal, prompt desk, radio, dressing mirror, velvet chair, trunk, turntable, brass clock, reading glasses, and ceramic mug. The surrounding set, interactions, and small set dressing were built in Three.js.
- The animation uses **five V2Fun Motion Library BVH captures** (`00024336_000.bvh`, `00038469_000.bvh`, `00009255_000.bvh`, `00071592_000.bvh`, and `00031812_000.bvh`) **retargeted onto the V2Fun auto-rigged character with V2Fun**, packed as named clips (`V2Fun_Two_Rehearsal_Reaches` for Cue 1 & Cue 2 plus dedicated station memory actions `V2Fun_Memory_Mirror`, `V2Fun_Memory_Radio`, and `V2Fun_Memory_Photo`). It is **not** a new phone recording.
- The gold silhouette samples rendered skin vertices from that rig. The property that matters for both cues is the actual **RightHand** world trajectory. The app calibrates the stop frames inside selected contact windows, samples the animated joint at a fixed rate, and compares the swept path with a 15 cm target. The last target is updated from the player's position and eye height while the animation runs; buttons do not decide outcomes.
- The practical demonstration is a **small-stage layout preview**: same gesture, different layouts, only one meets the hand. It is not a clearance certification, body measurement, or safety assessment.

The production profile is `v2fun_motion_library` in `assets/manifest.json`. The authored, skinned fallback is clearly labeled as such and never represents captured performance. Missing prop files have built-in substitutes. Use `v2fun_video_mocap` only for a genuinely transferred source video and `v2fun_workbench_animation` only for workbench animation. A real profile needs a self-contained animated GLB, a skin with the declared wrist, and two valid reach windows. The project includes decoders for the submitted Meshopt/WebP assets.

## Verify

```powershell
node tests/motion.mjs
node tests/library-motion.mjs
node tests/v2-motion.mjs
python tests/v2-browser.py --chrome "C:\Program Files\Google\Chrome\Application\chrome.exe"
```

The first three check pose/target behavior, the actual GLB and support-foot grounding, six seam-matched polygons and mirror thresholds, and navigation with three reference marks, a live stand position, and a live kneeling height. The last serves the build locally at a GitHub Pages-style subpath and follows the whole experience using the visible controls in desktop and mobile Chromium viewports. It checks bilingual UI, the three memories in different orders, real miss/hit results, the four canvas captures, and the epilogue/reset. Use `--screenshots <directory>` to save keyframes. The software-rendered check is not a performance benchmark or a physical-device certification.

Add `?qa` for the read-only `ghostLightQA()` snapshot. It exposes actual sources, station progress, collision/door state, feet and eye heights, wrist attempts, and capture state; it has no completion shortcut.
