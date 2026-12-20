# Reference Board 05 — Atal Tunnel, South Portal (Rohtang / Manali, Himachal Pradesh)

- **Coordinates:** `32.36353° N, 77.13308° E` (Elevation ~3,060 m, Solang / Dhundi South Portal, NH-3)
- **Corridor:** 9.02 km horseshoe highway tunnel exiting southward into snow-blanketed Pir Panjal mountains
- **Frozen Alignment:** `data/routes/atal/centreline.json` (`s = 0..600 m`, heading south `h = π`, gentle `-1.7%` grade, **tunnel interior `s = 0..90 m`**, **South Portal exit at `s = 90 m`**, exterior snow approach `s = 90..600 m`, half-width `3.5 m`, left-hand traffic)

## Visual Identity & Mood
- **Theme:** High-precision modern Indian civil engineering transitioning abruptly into a blindingly bright, vast snow-covered Himalayan amphitheatre.
- **Colour Palette:**
  - **Inside Tunnel (`s = 0..90 m`):** Clean pale grey-white fire-rated wall panels (`#c7ccd1`), darker charcoal splash dado along lower 1.2 m (`#3d4349`), warm-neutral 4500K linear LED ceiling lights (`#fff3db`) in crisp rhythmic rows, bright emerald green emergency exit signs (`#10b981`), red fire hydrant cabinets, glowing amber/white road studs, dark ceiling arch with cylindrical jet ventilation fans.
  - **Outside Portal (`s > 90 m`):** Brilliant sunlit Himalayan snow (`#e8f1fa`), cool cobalt alpine shadows (`#6e8fb5`), dark wet granite cliffs, snow-laden deodar/spruce treeline scattered along the lower Solang Valley slopes (unlike barren Zoji La, Atal South Portal at 3,060 m has real Pir Panjal snow-dusted conifers + towering snowy peaks!).
- **Lighting & Exposure Transition (Signature Visual Effect):**
  - Inside `s < 85 m`: Artificial rhythmic interior illumination, dark-adapted exposure making the distant portal arch glow intensely bright white-blue ahead!
  - Crossing `s = 85..105 m`: Smooth real-time exposure adaptation (coordinated with Codex) transitioning cleanly from interior brightness to exterior snow-glare illumination without ugly hard pop, blown-out clipped whites, or pitch-black interior.

## Key Geographical & Architectural Features
1. **Authentic Atal Tunnel Cross-Section (`s = 0..90 m`):**
   - Horseshoe concrete arch (`10.5 m` total interior width: `7.0 m` active roadway + raised `1.0–1.5 m` concrete service walkways/kerbs on both sides, `5.525 m` vertical clearance to ventilation false-ceiling / crown arch).
   - Segmented light-reflective wall lining panels with clean vertical expansion joints, dark lower splash zone, reflective chevron delineators along curbs.
   - Twin rows of repeating linear LED luminaires along the upper haunches (tighter spacing in the `s = 65..90 m` portal threshold zone — just like real tunnel transition lighting!).
   - Overhead suspended cylindrical **jet ventilation fans** in pairs, fire-damper grilles, CCTV cameras, illuminated green `"EMERGENCY EXIT -> 50 m"` wall signs, and orange/red SOS fire-hydrant niches.
2. **Recognizable South Portal Facade (`s = 90 m`):**
   - Massive reinforced concrete portal headwall & sloped wing retaining walls cutting into the snowy Pir Panjal mountainside, crowned with the iconic clean concrete parapet fascia (`"ATAL TUNNEL · SOUTH PORTAL · 3060 M"`, fictional/documentary clean highway lettering) and avalanche-deflector snow hood extending ~6 m out.
3. **Rohtang / Solang Valley Snowy Exterior (`s = 90..600 m`):**
   - Steep snow-blanketed Pir Panjal mountain slopes flanking the approach road, concrete snow-gallery / retaining wall transitions, galvanized W-beam crash barriers with snowbanks, red-white delineator posts, scattered snow-dusted Himalayan deodar conifers on the lower valley flanks, and towering white peaks under crisp bright winter sky.

## CC0 Asset Strategy
- Fetch CC0 Poly Haven clean precast concrete/painted plaster walls, tiled/concrete tunnel lining, galvanized steel/industrial metal, plus reuse Phase 3 snow/rock/deodar-bark CC0 textures and bright snowy mountain HDRI (`snowy_hillside_02_2k.hdr`).
