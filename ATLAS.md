# Whiteout • Indian Road Risk Atlas

Double-click **Start-Whiteout.cmd** with Node 24 installed. This serves a loopback-only site on a free port. Keep the terminal open during the demo. The simulation and all scene data run locally. Refresh via a launcher restart after new GLBs arrive. **Play.cmd** and **Whiteout.html** still run Kestrel Pass.

## Two-minute demonstration

1. Pick Yamuna Expressway. Keep **Blender scene** for the cinematic version or choose **Show mapped road** for a simplified drive along the local OpenStreetMap alignment. Start the queue cascade and let it run without pressing the pedal. Watch the queue brake in stages. The camera lifts at first player contact. Drag the timeline back to see the following distances change. Compare **Earlier pedal**. Amber represents the alternative at the same elapsed time. The API badge confirms that seven summaries agree with the local Lambda handler.
2. Return with Escape. Pick Atal Tunnel. Brake with Space or the screen button as the vehicle emerges. Inspect the surface change at 90 m and glare interval on the timeline. Look at travel from pressure onset and the remaining gap. Download CSV for the recorded run.
3. Select Zuluk with the loaded truck. Brakes start at an assumed 315 °C. Repeated automatic brake pulses are part of this accelerated descent. Compare engine braking, which engages from the start, then try an early full pedal. Zoji La and Agumbe demonstrate a truck and a bus entering the driver's lane. The weather menu changes visibility and adhesion together.
4. The performance button toggles diagnostics. Low cuts pixel resolution. Append #cpu and reload to force the schematic fallback. Escape returns to the map. Close the server with Ctrl+C.

## Reading the analysis

All events are fictional. The map is a schematic mainland locator with decorative relief, unsuitable for boundary or navigation use. Camera, road, weather and traffic are illustrations. No driving or safety certification is implied.

Entry speed is converted from km/h. Time starts at launch. The vehicle coasts under gravity, rolling resistance and drag. A single pedal input adds 180 ms actuation delay and a 320 ms linear pressure ramp. Emergency braking can begin before a visible hazard. The first cue is a visible obstruction, braking vehicle or closing speed above 3 m/s. Reaction distance runs from first cue to pedal. Pressure distance in the report runs from first emergency pressure to the end. Stop means zero speed. A contact ends the trace at the opposing face and reports relative speed. Minimum gap is along the road during lateral overlap through trace end. A stopped vehicle could still be struck later. TTC assumes constant closing speed and overlapping lanes. Passing ends when the oncoming vehicle clears the rear. Distances are horizontal centreline station approximations.

The fixed 120 Hz solver records every fourth tick and the terminal state. Contact timing is quantized to one tick. The renderer interpolates stations. The original two-axle static load and pitch balance in api/dynamics.js remain intact. Atlas reuses their equations with a fixed-point bisection, longitudinal friction allowance sqrt(max(0, μ² − (v²κ/g_normal)²)), grade, tyre load transfer, engine retardation on the rear axle, and individual demand caps. Lateral saturation consumes all remaining brake grip. The model keeps following the road even if gravity and grip would make this impossible. No steering, departure, rollover or post-crash deformation is solved. Traffic brakes on independent delays with simplified fixed deceleration bounds. Queue impacts clamp to the leader. This is a causal timing model without momentum exchange.

The thermal model adds friction work over effective heat capacity, with linear cooling toward 22 °C accelerated by road speed. Assumed fade begins at 260 °C and bottoms at 22% of nominal capacity. Payload changes gross mass with fixed CG. Brakes, CG, visibility, weather, torque, cooling and grade are illustrative. The vehicle table in api/atlas.js gives the SI assumptions. Counterfactuals hold the pedal clock fixed except **Earlier pedal**, which moves it 0.75 s earlier or adds a response 0.5 s after the cue on a no-input run. Lower speed can therefore also change where braking begins. Empty payload removes the modelled load. Each alternate reruns all participants. Overlapping ghost positions are suppressed. CSV uses SI, °C, dimensionless grade, pressure, fade and μ, and signed curvature in inverse metres. F/R are friction brake forces, E engine force, N/rear normal forces. Blank TTC means no closing target.

## Offline data workflow

The detailed Blender environments match the frozen 600 m authored caches under data/routes. Their alignments, elevations, widths, structures and turns are estimates. The alternative **Mapped road** setting uses api/mapped instead. It replaces both the road path and physics curvature with 600 m traces from [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). The mapped data remain downloadable under ODbL 1.0 from the attribution strip. They include original way references and processing notes. Route direction is chosen for demonstration. The Atal clip starts 90 m inside the south portal. The four others are centred near the closest point to the brief anchor. All five retain authored grades and hypothetical traffic. Sharp bends can exceed modelled grip. The mapped view deliberately omits location-specific terrain, whose alignment differs.

Run `node route-audit.cjs` to rebuild api/mapped from the five local source extracts in docs/references/osm_leads. Positive IDs follow the digitised order, negative IDs reverse it. The script checks connectivity, samples at 1 m and smooths corners over up to 5 m each side. Both the smoothed local route and unsmoothed resampled WGS84 line are available in each file. The following workflow supports other offline inputs.

- Review the actual corridor, vehicle direction, imagery rights and road structures. An Overpass JSON response with highway ways and out geom provides ordered vertices. Respect public endpoint policies and cache the response. Choose connected signed way IDs manually. Reverse a way with a negative ID.
- Run `node extract.cjs ways.json 123,-456 heights.asc` with real IDs substituted. Heights are optional. Supply a small WGS84 corner-origin ASCII grid in metres with square angular cells, for example a clipped GDAL AAIGrid export of appropriately licensed terrain. Bilinear sampling rejects missing cells, grid edges and extreme cell relief. Review candidate.geojson and record the source, attribution, vertical datum, licence and any corrections. The script refuses to replace an existing candidate.
- Distinguish road deck and terrain. Inspect cliff occlusions, bridges, stacked roads and tunnel portals independently. Reject or replace suspect heights using documented controls. Set reviewedHeights only after review. Whole ways tagged bridge or tunnel bypass DEM elevations. Split structures for separate engineering review. Unreviewed or missing heights and intervals over 15% use the scenario grade. Projection uses a local equirectangular approximation near the anchor. Align the beginning with the intended incident and supply 600 m or more.
- In an isolated copy place the reviewed Feature at data/routes/ID/input.geojson. Run `node routes.cjs`. It emits one-metre local samples, smoothed heading, curvature and grade, profile tables and geographic exports. Three uses a Catmull-Rom spline. Recheck tight turns, update attribution in UI and SOURCES, adjust geometry tests for the new origin and rebuild matching Blender assets before adopting a new route. Current artwork assumes the frozen profiles.

## Validation and recovery

Use `npm.cmd test`, `node atlas-test.cjs`, `node browser-test.cjs` and `node atlas-browser.cjs` from the repository root. The browser scripts need Playwright and Chrome. Set HEADED=1 for headed tests. No install is needed to play. See coordination/PHASE4_REVIEW.md and verification/atlas-perf.json.

Phase3-recovery.tar contains the original playable standalone, runtime, art cache, verification, coordination and build sources. SHA-256 3DCF036B4382497F957DFA6C1D3A22F94F45DD2CC06306EB30F4CFD470ECA458. Extract into a separate empty directory. Editable Blender binary masters and generated release copies remain in the original workspace outside this archive.

## AWS and event

The [Winter Hacks organizer](https://www.wemakedevs.org/aws/winter) lists the December 17–20 event window, student verification, winter theme, teams of one to four, AWS services or an AWS open-source project, and a repo, write-up and recorded demo under three minutes by Sunday midnight IST. Disclose inherited Phase 3 work and establish its actual start date before claiming eligibility. The prototype exercises the Lambda handler locally. A local Node simulation alone does not establish compliance. Show actual AWS use in the demo.

The optional atlas.yaml SAM stack defines an HTTP API POST /analyse, Node Lambda, private S3 origin, signed CloudFront access and a separate uncached API behavior. The original template.yaml remains for Kestrel. Only validated scenario IDs and bounded input choices enter the solver. The service returns seven deterministic summaries and stores no driver data. The client works immediately with local traces even during timeouts. No AI model, database or personal identifier is required.

Run `node atlas.cjs --site` for release/atlas. Before any authorized deployment validate atlas.yaml with SAM CLI, review IAM and changes, restrict the public endpoint, verify object content types and upload only release/atlas to the stack bucket. Invalidate changed files, test HTTPS POST parity against the local results and confirm direct S3 reads are denied. Budget for Lambda duration and requests, API calls, CloudFront traffic, logs and S3 storage and requests. Throttling is not a spending cap. Set alarms and log retention before public use. Remove test resources after judging and explicitly clear the retained bucket when approved. No resources have been provisioned.

References include [SAM HTTP API events](https://docs.aws.amazon.com/serverless-application-model/latest/developerguide/sam-property-function-httpapi.html) and [CloudFront private S3 access](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/private-content-restricting-access-to-s3.html).

## Phase 5 demo

Run Start-Whiteout.cmd. Select **High** for the detailed Blender scenery, or **Balanced** for the adaptive default. **Film finish** controls the final grade, vignette and highlight glow. **Performance** reports the actual adapter, drawing buffer, draw calls, triangles, approximate material texture sizes, CPU submission and GPU time when available. Wait for Ready or review the fallback notice and retry. Return to the map to change presets without restarting.

On Yamuna choose Hatchback, Queue cascade and Radiation fog. Coast without braking, then choose Earlier pedal. The original ends at 6.300 s. Drag to 8.125 s to see the amber alternative stop. The earlier endpoint is held for comparison. CSV remains the original simulation only. Local API verified indicates agreement with the loopback handler. AWS backend verified requires matching responses from an HTTPS endpoint reporting Lambda and API Gateway execution. No AWS deployment was performed.

See [the integration and performance report](coordination/PHASE5_REPORT.md) and the [before](verification/atlas4.jpg) and [after](verification/integrated.jpg) captures.

## Showcase controls

Open Start-Whiteout.cmd. Pick a road from the live preview strip or View map. The paint swatches affect only the player vehicle. Sound is opt-in. The hatchback and SUV console follows the selected route. The original pedal and route controls still apply.

For a quick demonstration, choose Yamuna Expressway with its default hatchback and queue. Let the run reach contact. Open **Brake lab**, then compare **+0.5 s** with **+1.5 s**. Each button gives a simulated pedal delay measured from the first cue. Drag the slider for an absolute pedal time. Click the graph to seek. Blue shows your run and gold shows the new simulation. First cue, Replay and the rate button work together. Cycle the camera through Orbit, Overhead, Track and Director. Drag to resume manual control.

The local experiment is separate from the seven standard comparisons checked by the API. Close Brake lab to return to the comparison list. CSV always exports the recorded run. The outcomes apply to the model and are not driving advice. [Verification and limitations](coordination/SHOWCASE.md).

## Phase 6 · Interactive accident investigation

Start with Start-Whiteout.cmd or node atlas.cjs. After a drive, open **Brake lab** or press **B**. The **Last chance to brake** card uses the recorded settings. On Yamuna, compare **Brake at 3.675 s** with **Brake 8.33 ms later**. On phones, open Controls for this pair and the Replay tab for the timeline. The heatmap changes the hypothetical entry speed and delay measured from that speed's own cue. Click or drag a cell, then use Replay and the shared timeline. The recorded run remains blue. The amber experiment can outlast it. The original CSV is unchanged.

Try the speed comparison at 104 and 105 km/h with a 1.5 s reaction on Yamuna. The closing-speed rule changes when the cue appears. Inspect the findings before interpreting the color change. The map reports simulated relative speed or gap. It does not estimate injury, accident probability or a certified braking threshold.

The browser computes the boundary, map and individual alternatives. **Verify** checks a three-point batch on demand through the same POST /analyse endpoint used by the original report. No cloud account is needed to play. See the [judge demonstration, numerical method, tests and limitations](coordination/PHASE6_REPORT.md) and [Phase 6 backend contract and AWS commands](docs/PHASE6_AWS.md). These supersede the Phase 5 backend scope and lab instructions above.
