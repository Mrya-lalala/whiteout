# Whiteout — Indian Road Risk Atlas

An interactive, physics-backed 3D road-incident simulator, forensic **Brake Lab**, and plain-language **Incident Debrief** built across five high-risk Indian highway corridors.

Whiteout bridges deep vehicle-dynamics analysis and everyday driver understanding: complete any of 15 scenarios across 5 corridors and 4 vehicles, understand *what happened, why it happened, and what could have changed* within ten seconds, watch a synchronized **"Show me how"** counterfactual replay directly on the 3D road, or open **Brake Lab** to explore a live 2,500-run `Speed × Reaction Delay` collision severity heatmap.

![Yamuna Expressway — Plain-Language Debrief & 3D Reconstruction](docs/screenshots/yamuna-debrief.jpg)

---

## Live Demo (AWS · `ap-south-1`)

**Try Whiteout live in your browser (no install required):**  
https://naa162t4nk.execute-api.ap-south-1.amazonaws.com/

- Served over HTTPS in **AWS `ap-south-1` (Mumbai)** via **API Gateway HTTP API v2**, **ARM64 Node.js 24 AWS Lambda**, and **private Amazon S3**.
- Clicking **Verify** in Brake Lab or completing any drive exercises the live `POST /analyse` Lambda backend (`x-whiteout-runtime: aws-lambda`) and displays the **`AWS backend verified`** badge.

---

## Quick Start (Local · Zero Install Required)

**Requirements:** [Node.js 24+](https://nodejs.org/) and a modern WebGL browser (Chrome / Edge).

```bash
node atlas.cjs
```

Or on Windows, double-click **`Start-Whiteout.cmd`**.

This starts a loopback-only local server on a free port and opens the full 3D Atlas in your browser—no npm install, external API keys, paid services, or cloud account required.

---

## Key Features

### 1. Five High-Risk Indian Corridors × 15 Incident Variants
- **Zoji La** (*Kashmir / Ladakh · NH1*) — Blowing snow, low adhesion (`μ = 0.29`), steep downhill bends, blind oncoming freight, rockfall.
- **Agumbe Ghat** (*Karnataka · NH169A*) — Monsoon rain, wet laterite bends, wide oncoming bus turns, slow freight, fallen tree.
- **Yamuna Expressway** (*Mathura · Uttar Pradesh*) — Dense radiation fog (`65 m` sight), multi-vehicle queue cascade, lane intrusion, unlit stopped car.
- **Atal Tunnel** (*Himachal Pradesh · South Portal*) — Sudden tunnel-exit snow glare (`90–128 m`) and sharp surface grip drop (`μ 0.72 → 0.32`).
- **Zuluk Silk Route** (*East Sikkim*) — Steep `-9.7%` switchback descent with pre-heated brakes (`315 °C`) and active thermal brake fade.
- **4 Sculpted Vehicles with 3D Cockpits:** Hatchback, SUV, Freight Truck, and Passenger Bus — plus an optional **Mapped road** toggle using real OpenStreetMap alignments (ODbL 1.0).

### 2. Plain-Language Incident Debrief ("Your Drive Explained")
Immediately after every drive, a deterministic explanation engine (`api/debrief.js`) generates a verified, jargon-free story grounded strictly in the simulated traces:
- **Outcome classification & human-scale distances** — Expresses stopping distances, reaction travel, and remaining gaps in both exact metres and familiar vehicle lengths.
- **Clickable contributing-factor chips** — Color-coded by *Driver*, *Environment*, *Vehicle*, and *Traffic* (e.g., `Hot brakes · 341 °C`, `Tunnel glare`, `Cornering grip`, `Reaction · 9 m`); clicking a chip focuses the 3D scene and analytical layer on that exact physical moment.
- **`Break it down` Stopping-Distance Strip** — Visual side-by-side comparison of approach, reaction travel, brake build-up, active braking, and unbraked travel.
- **`Show me how` Guided Replay** — Rewinds to the decisive moment, switches to the most illustrative 3D analytical layer (`Outcome`, `Sight lines`, or `Forces & heat`), animates both watched traces with live synchronized narration captions, and hands off directly into **Brake Lab**.

| Stopping-Distance Breakdown | Guided "Show Me How" Replay |
|---|---|
| ![Stopping-Distance Strip](docs/screenshots/stopping-strip.jpg) | ![Guided Replay](docs/screenshots/guided-replay.jpg) |

### 3. Interactive Brake Lab & 3D Forensic Overlays
Press **`B`** or click **`Brake lab`** after any drive:
- **Point of No Return (`Last chance to brake`)** — Exhaustive 120 Hz tick scan (`8.33 ms` spacing) with one-click knife-edge comparison (e.g., Yamuna `3.675 s` → `0.016 m` clear vs `3.683 s` → `4.94 km/h` impact).
- **Live 50×50 Collision Severity Heatmap** — 2,500 full simulations computed in a Web Worker (~0.8 s) mapping `Entry Speed × Reaction Delay`, including discrete critical boundaries, `late-contact` hatching (post-stop oncoming strikes), and live perception-clock shift findings (e.g., Yamuna 104 → 105 km/h).
- **Synchronized Multi-Channel Telemetry & Live Plain-Language Card** — Aligned `Speed & Brake`, `Gap & TTC`, and `Brake Heat` (`260 °C` fade line) traces alongside a collapsible `#p6StoryCard` translating every heatmap cell and control tweak into everyday English.
- **World-Space 3D Overlays** — Spline trajectory ribbons, luminous PNR road gate, live sightline visibility cone, dynamic two-axle load bars, braking vectors, and glowing brake rotor halos.

| Brake Lab & 2,500-Run Heatmap | Zuluk 341 °C Brake Fade (`Forces & heat`) |
|---|---|
| ![Brake Lab](docs/screenshots/brake-lab.jpg) | ![Zuluk Brake Fade](docs/screenshots/zuluk-brake-fade.jpg) |

---

## Architecture & Repository Layout

```text
whiteout/
├── atlas.cjs               # Local HTTP server, API bridge & static site stager (--site)
├── atlas.html              # Main application entry point
├── drive.js                # Simulation loop, input handling, HUD & replay orchestration
├── world.js                # Three.js r174 WebGL renderer, ACES lighting & 3D cockpits
├── api/
│   ├── atlas.js            # Fixed-step 120 Hz two-axle vehicle, friction-circle & thermal solver
│   ├── lab.js              # Counterfactual model, PNR tick scanner, 50×50 grid & post-stop watcher
│   ├── debrief.js          # Deterministic plain-language explanation & live Brake Lab translator
│   ├── batch.js            # Bounded batch verification handler for POST /analyse
│   ├── index.js            # AWS Lambda / local Node handler for POST /analyse
│   ├── scenarios/          # 5 corridor scenario definitions (15 incident variants)
│   ├── profiles/           # Frozen authored grade & curvature profiles
│   └── mapped/             # Optional OpenStreetMap ODbL 1.0 corridor alignments
├── scene/
│   ├── debrief.js          # Post-drive plain-language debrief & stopping-distance strip UI
│   ├── showcase.js         # Replay studio, guided comparison clock & Web Audio soundscape
│   ├── investigate.js      # Browser Web Worker bridge & window.whiteoutLab API
│   ├── lab-worker.js       # Background worker for PNR analysis, debrief & 2,500-run grids
│   ├── brake_lab_ui.js     # Brake Lab studio drawer, Canvas2D heatmap & multi-channel telemetry
│   ├── brake_lab_3d.js     # World-space 3D ribbons, PNR gate, sightline cone & thermal halos
│   ├── atlas_labels.js     # Anti-overlapping 3D-projected pins, clearance bars & HUD cards
│   └── ...                 # Weather shaders, optics, atmosphere, replay interpolation & cards
├── assets/                 # Shipped CC0 3D GLBs, HD road maps, RoadMask PNGs & 2K HDRIs
├── vendor/three/           # Vendored Three.js r174 (MIT License)
├── infra/ & atlas.yaml     # Optional AWS CloudFormation / SAM deployment templates
└── docs/                   # AWS handoff, corridor references & screenshots
```

---

## Testing & Staging

No dependencies are required for running the app or the Node numerical test suites:

```bash
# Run all deterministic physics, Brake Lab, and debrief numerical tests (668+ cases)
npm test

# Stage the self-contained static build into release/atlas/
npm run stage
```

For end-to-end Playwright browser tests (requires Chrome + Playwright):

```bash
npm install
npm run test:browser
```

---

## AWS Serverless Deployment (`ap-south-1`)

The live deployment is managed as pure CloudFormation in [`infra/whiteout-atlas-cfn.yaml`](infra/whiteout-atlas-cfn.yaml) with PowerShell automation scripts in [`infra/`](infra/) (no SAM CLI required):

- **Same-Origin HTTPS Gateway (`API Gateway HTTP API v2`):** Routes `POST /analyse` directly to `whiteout-replay` (`2 req/s`, burst `5` route throttle) and static routes to `whiteout-static`.
- **Dual ARM64 Node.js 24 Lambda Functions:**
  - `whiteout-replay` (`512 MB`, `10 s` timeout, `~252 KB` clean bundle) — deterministic physics replay and bounded Brake Lab batch verification (`api/index.js`).
  - `whiteout-static` (`256 MB`, zero external dependencies) — serves same-origin HTML/JS/CSS/JSON/Web Worker assets from private S3 and issues `302` SigV4-presigned HTTPS redirects (with S3 CORS) for large 3D `.glb` scenes and `.hdr` skyboxes.
- **Private S3 & Least-Privilege IAM:** All four S3 Block Public Access settings are enabled (anonymous direct S3 reads return HTTP `403`); Lambda IAM roles are scoped strictly to their own 7-day CloudWatch log groups and read-only access to the site bucket.
- **Optional CloudFront OAC & Cost Guardrails:** CloudFront OAC (`HTTP/2+3`, `PriceClass_200`, AWS managed cache/security policies) is built in behind `EnableCloudFront=true`, and an optional `$10/month` AWS Budget (`50%` and `100%` email alerts) can be attached via `-AlertEmail`.

```powershell
# Validate, stage release/atlas, package Lambda, deploy stack, sync S3, and verify live parity
.\infra\deploy.ps1 -Profile whiteout -Region ap-south-1 -AlertEmail "<your-email>"

# Re-run read-only live verification (HTTPS, MIME types, S3 403 block, Lambda parity)
.\infra\verify.ps1 -Profile whiteout -Region ap-south-1

# Tear down stack and retained buckets after judging
.\infra\teardown.ps1 -Profile whiteout -Region ap-south-1 -ConfirmDestroy -DeleteArtifactBucket
```

---

## Scientific Honesty & Model Limits

All scenarios, alignments, grades, friction values, thermal constants, and traffic timings are **hypothetical educational simulations**, not certified real-world safety thresholds, legal fault assessments, or injury models.
- The solver uses a fixed 120 Hz step, quasi-static two-axle load transfer, lateral-vs-longitudinal friction allowance `sqrt(max(0, μ² − (v²κ / g_normal)²))`, 180 ms brake actuation delay + 320 ms linear ramp, and linear thermal fade starting at `260 °C`.
- No steering, lane departure, crash momentum exchange, or post-impact deformation is modelled.
- Full technical methodology, benchmarks, and asset provenance are documented in [ATLAS.md](ATLAS.md), [coordination/PHASE6_REPORT.md](coordination/PHASE6_REPORT.md), [docs/PHASE6_AWS.md](docs/PHASE6_AWS.md), and [SOURCES.md](SOURCES.md).

## Licences & Attribution
- All shipped 3D photogrammetry models, PBR surface textures, and 2K HDRIs are **CC0 1.0 Public Domain** (Poly Haven / ambientCG); verified checksums and URLs are logged in [SOURCES.md](SOURCES.md) and `assets/sources/provenance.json`.
- **Three.js r174** is vendored under the **MIT License** (`vendor/three/LICENSE`).
- Optional mapped alignments in `api/mapped/` are derived from **© OpenStreetMap contributors** under **ODbL 1.0**.
- India locator map outline is derived from **DataMeet India Maps** (**MIT License**).
