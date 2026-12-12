![An orange jeep and cream camper climbing through a snowy bend at sunrise](checks/round-6/hero.jpg)

# Jeep Pass

Drive an old off-roader and a single-axle camping trailer up a fictional Alpine pass. Five hairpins connect 2.17 km of packed snow and 177 m of elevation gain. [Watch the 64.5-second film](media/Jeep-Pass-x.mp4).

## Run locally

Use Node.js 22.19 or a compatible newer version, npm, and a WebGL 2 browser with hardware acceleration.

```sh
npm ci
npm run dev
```

Open [localhost:5173](http://localhost:5173/) or the address Vite prints. All scene assets are local. Allow a few seconds for terrain generation, texture uploads and shader compilation. `npm run build` writes a static site to `dist/`. Serve that directory from the site root.

| Key | Action |
| --- | --- |
| W or ↑ | Accelerate |
| S or ↓ | Brake, then reverse |
| A / D or ← / → | Steer |
| C | Switch between chase and hood views |
| R | Return to the start |
| M | Mute or unmute |

Press a driving key to start the audio. Ease off the throttle before a hairpin. The road edges slow the jeep and guide it back into the pass. A touch overlay appears on coarse-pointer screens. `?hud=0` hides it.

## Driving and scenery

Each wheel samples the same crowned road mesh used to place the snowbanks. The simulation advances at 120 Hz. Damped springs control body lift, pitch and roll. The trailer rolls along its axle heading and the drawbar stays attached as the jeep steers. This is a road-constrained driving model with simplified tyre grip and suspension.

The route is hand-shaped. The skyline uses elevation samples from the Mont Blanc region, rescaled and modified with ridges, erosion and baked lighting. A low directional light casts moving shadows. Nearby firs combine needle textures with snow geometry. The jeep and camper are assembled in Three.js with rotating wheels, a roof rack, glazing, latches and lights. Reflections use a probe captured on the pass at startup. Road ruts are part of the surface material. Tyre spray and exhaust respond to motion, and a synthesized motor follows throttle and road speed.

## Film and verification

[Jeep-Pass-x.mp4](media/Jeep-Pass-x.mp4) (45 Mbps, made for X) and [Jeep-Pass-master.mp4](media/Jeep-Pass-master.mp4) (constant quality 16) hold ten different camera moves, 3,870 H.264 frames at 1920 × 1080 and 60 fps, and 48 kHz AAC audio. Frames are rendered at 3840 × 2160 and lanczos-downscaled. The film opens on the golden-hour jeep and camper and climbs the pass without going back down, from the first straight to the crest. It uses fixed simulation steps and a scripted drive. [Stream details](media/probe.json) are from ffprobe. The first cut, media/Jeep-Pass-v1.mp4, is kept for comparison.

With the dev server on port 5173 and Chrome installed, run these commands from a second terminal.

| Command | Purpose |
| --- | --- |
| `npm test` | Check road clearance, hitch agreement, keyboard driving, reversing, camera switching, reset, errors and frame timing |
| `npm run check` | Generate a fresh world-taste contact sheet, metrics and 0.25× motion strip under `.world-check/` |
| `npm run film` | Recreate the film: 4K frames from Chrome on the discrete GPU, lanczos downscale and NVENC through FFmpeg. This replaces the master, the X copy and the probe report. |
| `node tools/film-check.mjs` | Check the finished film: ffprobe facts, black and silence in the first 3 s, a frame tile and a first-15-second similarity scan |

The [driving test](checks/driving.json) sampled six positions on an RTX 4060 in headless Chrome at native 1920 × 1080. Browser animation callbacks averaged 200 fps at each position, above the 60 fps target. A visible tab can be capped by the display. These samples cover selected stretches of the drive.

[Final contact sheet](checks/round-6/contact-sheet.jpg) · [Hero and reference](checks/round-6/comparison.jpg) · [Slow motion](checks/round-6/motion.jpg) · [Automated report](checks/round-6/report.json) · [Round log](PROGRESS.md)

The six fixed camera names are `hero`, `wide`, `chase`, `hood`, `front` and `trailer`. For example, [open the hero view](http://localhost:5173/?cam=hero&hud=0) and press W to drive from there. The raw screenshots are generated locally. The six review folders contain high-quality JPEG copies, comparison sheets and reports.

**Visual limits.** The independent photo review went from five major findings to one over six rounds. At the requested limit, snow clumps on the closest firs still looked angular. Minor differences include dark glass and chalky paint, a stylized driver, angular snow caps on some rocks, repeated streaks on distant cliffs and evenly spaced ruts. The final automated check had no errors or warnings.

## Sources and credits

- All 26 study photographs are listed individually with authors, source URLs and licenses in [reference credits](refs/CREDITS.md). [Study notes](refs/TARGETS.md) describe the visual targets. The photos are for comparison only and stay outside the app build.
- [Mapzen terrain tiles on AWS](https://registry.opendata.aws/terrain-tiles/) provided the Terrarium elevation samples for `public/alps.bin` and `public/relief.png`. Europe terrain data produced using Copernicus data and information funded by the European Union - EU-DEM layers. Global GMTED2010 and SRTM data courtesy of the U.S. Geological Survey. See [Tilezen source credits and terms](https://github.com/tilezen/joerd/blob/master/docs/attribution.md). The modified relief can be regenerated with `node tools/alps.mjs` using network access on the first run.
- [Poly Haven](https://polyhaven.com/license) supplied the CC0 textures listed below. Fir Tree 01 contributes only the twig color and alpha maps.
- Vehicle models, branch geometry, guardrails, route, particles and motor synthesis were made for this project. No recorded sound samples or imported vehicle models are used.
- [Three.js](https://github.com/mrdoob/three.js/blob/dev/LICENSE) provides rendering. Math helpers, the camera hook and browser checker are from Prasenjit Nayak’s world-taste kit, adapted under its [MIT license](src/LICENSE). Vite builds the app. Playwright, Sharp, FFmpeg and ffprobe support checks and recording.

| Surface | Source | Authors |
| --- | --- | --- |
| Snow and packed ruts | [Snow 02](https://polyhaven.com/a/snow_02), [Snow 04](https://polyhaven.com/a/snow_04) | Rob Tuytel |
| Grit and ice | [Asphalt Snow](https://polyhaven.com/a/asphalt_snow) | eye-candy.xyz |
| Rock faces | [Rock Face 03](https://polyhaven.com/a/rock_face_03) | Dario Barresi, Rico Cilliers |
| Cliff strata | [Cliff Side](https://polyhaven.com/a/cliff_side) | James Ray Cock, Jenelle van Heerden, Dario Barresi |
| Fir twigs | [Fir Tree 01](https://polyhaven.com/a/fir_tree_01) | Rob Tuytel, Rico Cilliers |
