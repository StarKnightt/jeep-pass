# Film redo: done

Only the film changed. The game, its look, GOAL.md and every `src/` file except `src/tour.js` are untouched. `src/tour.js` holds only the shot list and the fixed-step director behind `window.drive.take()`; the game never reads it.

## Files

| Path | What it is |
| --- | --- |
| `media/Jeep-Pass-master.mp4` | Master. h264_nvenc, constant quality 16, 1920x1080, 60 fps, 58.8 Mbps, 474 MB, AAC 192k |
| `media/Jeep-Pass-x.mp4` | X copy. h264_nvenc VBR, 44.0 Mbps, 355 MB (limit 512 MB), same picture and audio |
| `media/Jeep-Pass-v1.mp4` | The old film, byte-identical to the one in the first commit (renamed with `git mv`) |
| `media/check-tiles.jpg` | 2x2 tile of frames 0, 30, 60 and 120 of the master |
| `media/probe.json` | ffprobe facts for the master and the X copy |
| `tools/film.mjs` | Renderer and encoder (still the base, reworked below) |
| `tools/film-check.mjs` | The checks listed below. Run `node tools/film-check.mjs` |
| `tools/browser.mjs` | Takes a device scale factor, and now fails loudly unless Chrome is on the NVIDIA GPU |
| `src/tour.js` | New shot list and director |
| `README.md` | Film section and `npm run film` row now describe the new files |

64.5 s, 3,870 frames at 60 fps, 48 kHz engine audio from the same procedural motor as before.

## What changed

**1. No more loop.** The old first 8 s were one camera glued to the jeep at a fixed offset, so the jeep never moved in frame and only the background drifted. The next shot was the same idea from behind. There are now ten different camera ideas, many of them world-anchored, and the stations only climb. The jeep never goes back down the pass.

| # | Time | Shot | Stations | Camera |
| --- | --- | --- | --- | --- |
| 1 | 0.0-6.5 s | hero | 150-209 | Front three-quarter on the sunlit side, orbiting round to the rear. Frame 0 is already this shot: no black, no fade-in |
| 2 | 6.5-13.0 | chase | 250-311 | Low behind the camper, swinging up and across |
| 3 | 13.0-19.0 | hood | 340-391 | Hood cam through the first hairpin |
| 4 | 19.0-27.5 | wide | 545-618 | Drone drops from high over the valley: switchbacks and peaks, then onto the jeep |
| 5 | 27.5-34.5 | hairpin | 718-774 | High over the inside of the second hairpin, looking down on the camper's arc |
| 6 | 34.5-40.5 | spray | 880-979 | Wheel level beside the front axle at about 16 m/s, snow kicking back to the camper |
| 7 | 40.5-46.5 | drone | 1470-1520 | High front camera looking back down the pass |
| 8 | 46.5-52.0 | approach | 1585-1634 | 14-22 degree telephoto on the road, the pair rolling toward the lens in a snow canyon |
| 9 | 52.0-57.5 | bumper | 1705-1754 | Ground level: grille, headlights, sky |
| 10 | 57.5-64.5 | summit | 2098-2156 | Wide from above the crest: the jeep tops the pass with the peaks behind |

The summit shot ends about 15 m short of the end of the road (station 2171) on purpose. The road ends in a square cut that shows if the camera sits just past it.

**2. Quality.** Rendered at 3840x2160 (device scale factor 2), 60 fps, fixed 1/60 s steps, downscaled to 1920x1080 with lanczos in ffmpeg, then encoded twice by NVENC. The old film was 11 Mbps; the master is 58.8 Mbps and the X copy 44.0 Mbps.

One departure from the old method, because the old one could not meet the brief: headless Chrome here has no hardware H.264 (`isConfigSupported` is false at every level, even 1080p), and its software encoder measured about 36 dB against the raw frame. So each 4K frame leaves the page as a q=0.98 JPEG (about 50 dB against a PNG capture) and ffmpeg does everything after that. The JPEG step is CPU work inside Chrome; rendering is on the RTX 4060 (`[gpu] ANGLE (NVIDIA, NVIDIA GeForce RTX 4060 ...)` is printed on every run). The JPEGs are full-range BT.601, converted to limited-range BT.709 and tagged. A 2 s test frame came back about 1 level off in luma (and 0.25 in chroma) against a lanczos downscale of a PNG capture, which points to no colour-matrix error.

The system ffmpeg (8.1.2) is preferred over the 2018 build in `@ffmpeg-installer`, which has no modern NVENC presets. `film.mjs` falls back to the installer build if there is no system ffmpeg.

## Checks (all pass, `node tools/film-check.mjs`)

- ffprobe, both files: h264 1920x1080, 60/1 fps, 3,870 frames, 64.50 s, AAC 48 kHz, yuv420p, bt709.
- X copy: 44.0 Mbps (target 40-50), 355 MB (limit 512 MB).
- First 3 s: `blackdetect` finds no black, `silencedetect` finds no silence (the engine is audible from frame 0).
- Whole film: no black, no frozen stretch of 0.2 s or more.
- First 15 s similarity scan: 16x9 greyscale layout of one frame per second, compared for every pair. Most similar pair is 0.71 correlation (seconds 0 and 1). The old film's first 15 s scored 0.88 (seconds 1 and 2), and the check calls 0.8 or more "the same". The threshold is set from the old film, so it is a rough detector, not a proof.
- `media/check-tiles.jpg` written.

## One self-review round

I looked at every shot as a contact sheet before the first render, then at the finished film once. That found one fault: in the hairpin shot (about 29-33 s) the camera clipped under a rock outcrop, so a floating rock underside showed at the top of frame. I moved the camera (5 to 3 m inside the bend, 11 to 13 m up), re-rendered the whole film and re-ran the checks. The rock now only appears as a normal outcrop at the left edge.

## Known limits

- Spray: the game's tyre-spray particles are faint mist, and I did not touch them. The spray shot is composed to show them as well as it can (low, fast, against shade), but it reads as a light haze rather than a big kick.
- The master and X copy are 474 MB and 355 MB. Both are over GitHub's 100 MB file limit, so pushing needs Git LFS or hosting the videos elsewhere. Nothing was pushed.

## Reproduce

Start the dev server on port 5173, then `node tools/film.mjs` (about 10 minutes to render, 2 to encode). `--test` makes a 2 s smoke test, `--stills` writes low-res contact sheets per shot to `.study/stills`, `--encode-only` re-runs the final ffmpeg step.
