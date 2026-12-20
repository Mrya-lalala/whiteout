# Phase 6 validation and demo

## For judges

Whiteout replays the same fictional incident with one decision changed. The amber vehicle runs the full tyre, heat, slope, visibility and traffic model. Every square on the map comes from a simulation. Try the last clear brake sample, then move just one simulation tick later. Finally change the entry speed from 104 to 105 km/h at a fixed 1.5 s delay. The sudden change in outcome exposes how the model decides when a driver can first perceive danger.

## Playable demonstration

1. Open Start-Whiteout.cmd with Node 24. Choose Yamuna Expressway, Queue cascade, Hatchback, Radiation fog, 96 km/h. Coast to the report and open Brake lab. The recorded trip ends at 6.300 s and 89.1 km/h relative impact. The default +0.5 s ghost stops at 8.125 s with 12.3 m gap. +1.5 s gives 40.6 km/h relative impact.
2. Use **Last clear brake** to seek. Compare **Brake at 3.675 s** with **Brake 8.33 ms later**. The cue was at 2.6667 s, station 69.98 m. The last sampled clear pedal time is 3.675 s, station 95.86 m. The 1.0083 s reaction window leaves only 0.0165 m in this numerical example. The next 1/120 s sample hits at 4.94 km/h. This tiny residual illustrates model sensitivity. It has no practical safety significance.
3. Select two cells or type 104 and 105 km/h at +1.5 s. At 104 the first cue occurs at 2.3083 s and the relative impact is 55.0 km/h. At 105 closing speed exceeds 3 m/s at launch, moving the pedal 2.3083 s earlier and leaving 34.7 m. Hold the earlier experiment's absolute pedal time of 3.8083 s at 105 and impact is 58.0 km/h. The apparent reversal depends on the discrete perception rule. The findings compute all three cases.
4. Try Zuluk's truck to see the hot-brake comparison. On Agumbe's wide turn, use the bus at 38 km/h and +0.30 s. It stops at 9.0167 s. Oncoming traffic reaches it at 9.0333 s with 22 km/h relative impact. A stop alone would misclassify this case.
5. Verify checks three outcomes on demand. On the ordinary launcher this is local Node. CSV always exports the original frames. See [backend handoff](../docs/PHASE6_AWS.md).

## Method and interpretation

- The existing drive, seven original comparisons, API summary shape and original CSV remain separate. Brake Lab uses the same 120 Hz run function. Summary mode skips frame allocation except the terminal state. Full selected traces sample at 30 Hz plus the exact terminal tick. The replay holds each endpoint independently and uses the longer duration. The amber vehicle's station follows its own trace. The scene shows recorded traffic, so altered traffic interactions should be read from the alternative's metrics and gap plot.
- Each combination of vehicle, speed, variant, alignment, weather, payload and engine state gets a coast run before scheduling reaction. Null cue, cue at launch, absolute pedal before cue, pedal never reached and no input are distinct. Absolute clock experiments do not need a cue. Traffic and surface rules are rerun for every changed experiment. A requested pedal after trace end reuses the identical coast outcome.
- The boundary stays anchored to the recorded settings. It uses the unbraked first detectable cue, which can differ from the recorded cue if the driver anticipated the hazard. All post-cue ticks through coast contact are tested for windows up to 720 tick intervals. After contact no later input can affect the result. For longer horizons the initial stride is ceil(tick count / 720). Every observed change is subdivided to adjacent ticks. An interval joins consecutive clear samples. The last clear sample is a lower estimate of the latest feasible time. Hidden islands or gaps inside a stride or a tick are possible. No monotonicity or smoothness is assumed. Sample spacing is neither a statistical confidence interval nor a bound on physical error.
- The returned margin is latest minus actual pedal time. Metres is the corresponding signed difference of pedal stations, evaluated on each run before emergency response. Missing pedal or boundary gives null. With multiple windows the sign alone cannot classify an individual attempt. Always read its own outcome. A coast pass or resolved coast stop needs no emergency input. A trace still moving at 550 m or 90 s is unresolved. Unknown samples suppress an asserted boundary. No clear sample in a coarse scan leaves avoidability undecided.
- Brake Lab holds the vehicle stationary following zero speed and continues approaching traffic until clear, contact or timeout. Forward traffic starts ahead but may have been overtaken. The watcher checks both oncoming vehicles and forward-moving participants behind the held station. It keeps the original longitudinal and lateral overlap tests, holds the player at the stop station and reports the absolute longitudinal speed of a later striker. The original recorded drive still ends at first stop. No steering, departure, crash momentum, tyre transients or medical severity model is added. Grip, geometry, visibility and reaction rules remain illustrative.
- The heatmap uses 50 integer entry speeds and 50 delays from zero through the base coast cue-to-end duration clamped to 2–8 s. Columns arrive progressively, with no interpolation of missing cells. Contact speed is relative km/h. The displayed boundary between cells describes adjacent grid results. Clicking reruns the selected pair at full trace fidelity. Changing weather, payload or engine cancels the stale map. Up to four completed grids are cached. The report and lab share a single prepared boundary per trace.

## Measurements

[Node profile](../verification/phase6/profile.json) on a Ryzen 9 9900X, Node 24.18.0. Default first incidents, default vehicle, authored geometry. One timed sweep per road, excluding network and rendering. P95 is the 48th sorted time of 50 speed changes with a fresh cue run and full +0.5 s trace. API time covers a direct local 16-point invocation.

| Road | Clear window after cue | Samples | Scan ms | Grid ms | P95 ms | API ms |
|---|---:|---:|---:|---:|---:|---:|
| Yamuna | 1.008 s | 437 | 222 | 889 | 2.01 | 18.16 |
| Atal | 0.183 s | 334 | 120 | 814 | 1.91 | 13.82 |
| Agumbe | None found | 290 | 76 | 709 | 1.07 | 12.14 |
| Zoji La | None found | 339 | 101 | 707 | 1.14 | 11.57 |
| Zuluk | None found | 493 | 440 | 1828 | 6.74 | 29.51 |

[Chrome timings](../verification/phase6-codex/browser.json) measure lab open to last column, time until the prepared boundary event, and synchronous selection costs for 30 speed changes. The boundary can be ready before opening. Browser costs include bridge and UI updates but exclude subsequent GPU painting. These local samples are not Lambda or physical mobile benchmarks.

[Drive](../verification/phase6-codex/drive.jpg) · [Map](../verification/phase6-codex/map.jpg) · [Road marker](../verification/phase6-codex/boundary.jpg) · [Gap plot](../verification/phase6-codex/gap.jpg) · [Ghost stop](../verification/phase6-codex/stop.jpg) · [390 × 844](../verification/phase6-codex/mobile.jpg)

## Reproduction

Two synthetic traffic fixtures exercise the real engine without adding playable incidents. A 72 km/h player approaches a merging hatchback and a stationary hatchback at 140 m. Starting the merging vehicle at 30 m with its lane change at 68 m gives clear samples from 0 to 2.025 s and again from 2.900 to 5.267 s. A 2.5 s delay hits between them. Moving the merge start and trigger to 11 and 28 m produces immediate contact on a zero-delay response, a strike after stopping at a 2.5 s delay, then clearance at 4 s. This is why the solver searches beyond the first outcome change.

Run npm.cmd test, node atlas-test.cjs, node phase5-test.cjs, node atlas-audit.cjs, node phase6-test.cjs, node phase6-profile.cjs and node phase6-browser.cjs. The Phase 6 numerical test covers 240 batch/trace comparisons, all 60 road/vehicle/incident combinations, mapped and authored profiles, strict input checks, simulated runtime contexts, reference outcomes, multiple windows with a synthetic classifier, absent and immediate cues, oncoming contact after stopping, reproducibility, CSV, horizon and grid agreement. The browser test drives Chrome through cell selection, tick comparisons, clock jumps, telemetry scrubbing, controls, export, worker cancellation and loss, API outage, retry and mobile emulation.

The pre-change archive Phase6-showcase.tar has SHA-256 117A523779CC0CC248E8B29273BA000F623131CB63F6EBBA39ECB0C85A9138E5. Extract to an empty folder. For the launcher, copy release/atlas/assets to assets in that folder. The staged static showcase is also preserved inside the archive. No Blender masters were changed. No deployment, real Lambda invocation, SAM emulation or external publication was performed.


## Final staged build

The final Phase 6 Chrome run completed a 50 × 50 map in 1.038 s. The synchronous selection median was 3.4 ms and p95 was 5.5 ms. The boundary arrived 1 ms after lab open because its work had already started at report entry. All 112 staged resources, including catalog.json, matched the local HTTP server byte for byte. See the [file hashes](../verification/phase6-codex/manifest.json). The release is release/atlas.

The original showcase browser checks also passed in headless Chrome with output redirected to preserve previous captures. The five-road browser suite checked original downloads, report controls, proxies and CPU fallback. All 15 variant launches passed. See [five-road diagnostics](../verification/phase6-codex/atlas-perf.json) and the [Antigravity review](AGY_PHASE6.md). The SAM template parsed as YAML locally. SAM CLI and a real cloud environment remain untested.

## Pre-deployment polish pass

The latest [laptop view](../verification/polish/laptop.jpg), [mobile heatmap](../verification/polish/phone.jpg) and [mobile replay](../verification/polish/replay.jpg) show the revised controls. Run node polish-check.cjs to exercise the adjacent braking samples, playback on a narrow viewport, switching between phone and desktop, and closing and reopening the panel. Mobile sizes were emulated in Chrome. The latest Phase 6 browser run measured 802 ms for the grid, 3.1 ms median and 4.5 ms p95 synchronous selection. All 112 staged files matched loopback HTTP again. Only six presentation files changed in the release. No deployment was performed.
