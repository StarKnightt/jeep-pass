# Jeep Pass progress

The goal and stop rule are in GOAL.md. Run `npm run dev`, then `node tools/round.mjs N` once per new pass. Six fixed views in src/camera.js. The critic receives photos and screenshots only. Stop at zero MAJOR issues or six rounds. No push.

## Round 1 · 5 MAJOR

Built the 2,171 m road, distant DEM, sky, vegetation, jeep and camper with suspension, hitch, driving, audio and snow effects. Reference photos, credits and study notes are in refs/. Round images go to checks/round-1/ from .world-check/run-75pWHi/shots/. The first checker used the Playwright shell. Subsequent checks prefer installed Chrome for RTX acceleration.

The image-only critic found five problems. The paint, glass and lamps look flat, wheels and rig lack convincing contact shadows, peaks have sideways streaks, roadside rock shows triangles and the firs have rigid tiers. Minor findings were uniform tracks, rail kinks and the driver silhouette.

Next pass will address all five. Then retest performance, controls, build and the film. Recording, README and local commit remain open.

## Round 2 · 4 MAJOR

Captured the same views in checks/round-2/. Installed Chrome used the RTX 4060 at 1920 × 1080. The automated visual checker reported no flags. Driving, reverse, steering, hitch angle, camera switch and reset passed in the development browser.

Added a scene reflection probe, glass and lamp highlights, road salt, underbody shading, sharper relief, rounded boulders and irregular branch lengths. The critic still sees a light gap at the tyres, model-like finishes and blank driver, repeated mountain and cliff forms and flat branches. Minor findings include guardrail angles, evenly spaced ruts and hood frost bands. A road raycast measured 0.393–0.407 m from wheel hubs to snow with a 0.414 m tyre radius. Next pass will change how the contact and shadows are drawn, revise the materials and replace the surface and tree treatments.

## Round 3 · 4 MAJOR

Saved checks/round-3/. Removed the bright contact planes, seated tyres into snow, refined driver, windows and signal lenses, carved drainage lines, varied rock outcrops and changed branch angles. The reviewer sees excessive underbody black and insufficient long shadows, pointed mounds and repetitive strata, flat branch edges, and simple vehicle finishes. Distant snow detail, roof restraints and rut regularity were minor. The checker recorded one interrupted Vite module fetch during startup but completed all views. Verify a clean load in the next run.

Next pass will inspect shadow projection from above and replace the near tree crowns and cliff treatment. The earlier controls test passed. Run the production build, driving benchmark and film checks again before committing.

## Round 4 · 3 MAJOR

Captured checks/round-4/ with the same six cameras. Verified long shadows from overhead, moved the light across the road, rebaked relief, balanced the underbody shading, used a photographed fir needle atlas, varied strata, and added lens, glass, paint and strap details. The critic says tyres are grounded. Their remaining MAJOR findings are patterned rocky mounds, flat spikes in nearby evergreens, and vehicle surfaces including the repeated glass highlight and plain camper shell. Minor issues were distant snow detail, parallel tracks and a guardrail kink.

The production build succeeds. The first film storyboard is in .study/story, with the camera plan in src/tour.js. Next, simplify slopes into larger continuous snowfields, replace the near spruce construction, and revise finishes. Check the full story for clipping before encoding. Vite dependency discovery interrupted a module request on load again. Added explicit prebundling and ignored output folders.

## Round 5 · 2 MAJOR

Captured checks/round-5/. No automated flags or failed requests. Replaced the glass band with a cubemap, added reflective finishes, roof vent and hatch trim, cut back repetitive rock formations, and reduced edge-on foliage. Critic calls camper and ground contact convincing. Remaining major findings are flat foreground fir branches and a scale-model jeep, particularly door, lamps, wheels, fenders and glass. Minor findings are snow cap shapes, distant streaks and track spacing.

Next is the sixth and last visual pass. Make the snow on the nearest branches volumetric and improve the jeep details and reflections. A 2 s hardware encode produced 120 frames and AAC. Complete the 65 s recording and check frame zero, motion, audio and frame count. Finish docs, performance proof and local git commit.

## Round 6 · 1 MAJOR · visual stop rule reached

Saved all six final 1920 × 1080 views, reference comparison and quarter-speed strip in checks/round-6/. Raw world-taste proof in .world-check/run-dt3Vcj/. No automated warnings, console errors or failed requests. Added solid snow geometry along nearby fir branches and revised door seams, wheel dishes, lamps, fenders and glazing. Corrected the interactive chase camera at tight bends.

The independent screenshot-only critic found one MAJOR issue. Nearby fir snow still looks faceted in wide, hood and chase. Minor differences include chalky door paint, dark glass, a stylized driver, angular rock caps, distant streaks and regular tyre spacing. Ground contact, shadows and camper were judged convincing. Six rounds complete, so no more visual passes.

The 65-second recording is in media/Jeep-Pass.mp4 with 3,900 frames at 1080p60 and 48 kHz engine audio. Checked the opening frame and sampled every second. Build passes. Full-route simulation covered the 2,171 m route and 177 m climb. Finish browser validation, documentation and local commit.

## Delivery

Final `npm run build` and `npm test` passed. Vite reports a large JavaScript chunk (649 kB before compression). Installed Chrome on the RTX 4060 logged 200 animation callbacks per second across six moving 1080p samples, with a 5 ms 95th percentile interval and no browser errors. See checks/driving.json and checks/round-6/report.json. FFmpeg decoded the full film with no black frames or freezes of at least 0.2 s. README covers startup, controls, checks and credits. PROMPT.md and GOAL.md match byte for byte. Local delivery only.
