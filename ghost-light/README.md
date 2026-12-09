# Ghost Light: The Last Rehearsal

A room is coming down tomorrow. Its stage manager's hands haven't forgotten their marks. Move the stand, replay the reach, and watch what opens. Then find out who the last mark was for.

This is a short WebGL experience, and a demonstration of how a **previously recorded gesture** can be checked against alternate prop placements before a rehearsal. It is not a clearance, safety, or reachability assessment. It does not take uploads or generate anything while you play.

## Play or publish

Serve this folder over HTTP; don't open `index.html` as a `file:` URL.

```powershell
python -m http.server 8000 --bind 127.0.0.1
```

Open `http://127.0.0.1:8000/`. A GitHub Pages build is not needed: publish the folder contents with their relative paths intact. Three.js 0.168.0 and its add-ons are bundled from the pinned official npm release (`vendor/three/LICENSE`), so the first visit doesn't depend on a separate CDN. Cormorant Garamond and IBM Plex Mono are bundled with their OFL files. Sounds are synthesized on the device. The two illustration files dress the photo frame and scenic sky.

Controls: click a mark in the room or use the buttons, then **GO**. Stage Check overlays the actual wrist path, bones, socket, and hit ring. Sound starts only after input and can be muted. The sound switch and all placements work with the keyboard.

## The preview split

The current manifest runs a clearly labeled **authored test skeleton**, not V2Fun video motion capture; its lantern, wooden stand and prompt desk are genuine V2Fun AI 3D models. The fixture has a `SkinnedMesh`, a skeleton with a wrist joint, and one clip with both reaches. The same normalization, mixer, contact calibration, wrist sampling, and verdict code runs for the real character. Do not present the authored clip or an unsuccessful motion-transfer attempt as captured performance.

`assets/manifest.json` is the only configuration needed to activate a real asset set:

1. Put the **animated, skinned, self-contained** GLB at `models/stage_manager.glb` or change `assets.character`. The clip should contain two distinct reaches with brief pauses. An unrigged or unanimated export will not work. Meshopt and Draco decoders are bundled; GLB textures should be ordinary WebP/PNG/JPEG rather than KTX2.
2. Set `provenance` to `v2fun_video_mocap` only for a confirmed V2Fun transfer from the stated performer; set `performer` only with permission. For an actual V2Fun workbench animation instead, use `v2fun_workbench_animation`. Leave `procedural_test_rig` until you have the correct export.
3. Set `motion.clipName` when several clips are present, and `motion.handBoneName` if the named wrist is not selected automatically. Use exact names (case-sensitive). Adjust `cue1Playback`/`cue2Playback` to the short cuts; `cue1Window`/`cue2Window` must start after the corresponding cut starts and cover only the held reach, not a neutral/rest pose. The second handoff should be at least 5 cm lower. Times are seconds in the exported clip. The contact windows choose the slowest actual wrist frame inside them; the replay checks a 15 cm region against every swept sample, not the letter of the chosen mark.
4. `actorYaw` and `modelYaw` are radians; use `modelYaw` to orient a source model to face +Z, then set `actorYaw` to stage it. `lampLocalOffset` is a three-component offset in **metres** in the wrist's axes, not in the export's scale units. The podium height follows the real contact and lantern bottom. Recheck clearance on both cuts: approach above the tray and lift well clear of it before going lower for the handoff.
5. To enable any finished prop, add `"enabledProps": ["lantern", "pedestal", "desk"]` (only list present files). Update their `assets` paths if needed. Optional props and illustrations have local fallbacks. The UI will show `Preview · authored skeleton` if real character loading or calibration can't produce two usable reaches.

### Verify before claiming capture

- Run `node tests/motion.mjs` (Node 22.15+); the sample-grid verdicts are checked at five different frame increments, plus 240 Hz conservative lantern clearance, grounding, and hinge direction.
- With a local Chrome and Python Playwright, run `python tests/browser.py --chrome "C:\Program Files\Google\Chrome\Application\chrome.exe"`. It serves the actual static files at a subpath and exercises miss → correct pose → first reveal → final placement → full open → reset, on desktop and mobile. Add `--source v2fun_video_mocap` or `--source v2fun_workbench_animation` to require a true profile. Its pixel/interaction run is not a benchmark for physical mobile GPUs.
- Append `?qa` in a local test. `ghostLightQA()` provides read-only diagnostics, including asset source, exact wrist name and clip, measured anchors, and actual replay results. No alternate game logic is enabled.
- For a submission recording, show the same transferred clip on both failed and successful placements. Show the original phone recording **only** if it drove that clip.
