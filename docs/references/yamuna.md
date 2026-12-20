# Reference Board 03 — Yamuna Expressway (Mathura Sector, Uttar Pradesh)

- **Coordinates:** `27.66528° N, 77.73277° E` (Greater Noida–Agra Corridor, Mathura stretch)
- **Corridor:** 6-lane access-controlled rigid concrete expressway across the flat Gangetic plains
- **Frozen Alignment:** `data/routes/yamuna/centreline.json` (`s = 0..600 m`, flat straight `grade = 0`, active 3-lane carriageway width `10.5 m` -> half-width `5.25 m`, left-hand traffic, driver in left lane `x = -3.5 m`)

## Visual Identity & Mood
- **Theme:** Minimal winter visibility, hypnotic geometric repetition, psychological tension in dense North Indian radiation fog.
- **Colour Palette:** Milky winter fog (`#bfc7cc` -> `#cfd6da`), pale weathered Portland Cement Concrete (PQC) carriageway (`#8b8d8a`) with dark tyre-track staining, sharp IRC white/yellow thermoplastic markings, emerald green overhead highway gantry boards (`#0d6b3c`) with crisp white bilingual text, galvanized W-beam barriers with yellow-black chevron reflectors, warm glowing crimson brake lights (`#ff1e10`) & amber hazard flashers piercing the fog.
- **Lighting:** Cold flat winter overcast, near-zero directional sun penetration, dramatic **fog-scattered light halos** around distant brake lights, tail lights, cat's-eye studs, and approaching headlights.

## Key Geographical & Architectural Features
1. **Divided 6-Lane Expressway Geometry:**
   - Active carriageway (`x in [-5.25, +5.25]`) rendered by Atlas runtime; our scenery GLB seamlessly flanks both edges:
     - **Right side (`x > +5.25 m`):** Concrete kerb + galvanized W-beam / New Jersey median crash barrier + anti-glare green/black paddle screens + planted dusty oleander/median shrubs (`6.0 m` central median) + visual opposite-direction 3-lane concrete carriageway (`x in [+11.25, +21.75]`) with outer barrier so the scene unmistakably reads as a massive 6-lane Indian expressway!
     - **Left side (`x < -5.25 m`):** Paved/gravel emergency shoulder, continuous W-beam metal crash barrier with yellow/white retro-reflective delineators, concrete drainage kerb, and embanked grass verge dropping to flat plains.
2. **Expressway Rhythm & Furniture (Crucial When Visibility Is 40–65 m!):**
   - Reflective road studs (cat's-eyes: white lane, red left edge, amber median) and closely spaced reflector posts creating hypnotic forward motion cues inside dense fog.
   - Massive steel truss **Overhead Gantry Signs** (e.g., `"AGRA 72 KM / MATHURA 18 KM / MAX SPEED 75 (FOG)"`, `"USE FOG LIGHTS / KEEP LANE"`) looming suddenly out of the fog.
   - Regular km/chainage markers (`KM 104`, `KM 104.2`), emergency SOS call boxes, tall sodium/LED highway light masts along the median.
3. **Flat Northern Indian Winter Surroundings:**
   - Flat agricultural plots (winter wheat greens, dormant mustard/ploughed loam fields, low mud bunds) fading swiftly into thick fog.
   - Occasional distant silhouette trees (poplar/eucalyptus/neem rows), brick boundary walls, small rural concrete culvert/pump house structures.
4. **Fog & Multi-Vehicle Cascade Tension:**
   - Strict distance-dependent visibility (no hazard spoiling through reflections or fog gaps!).
   - Gradual silhouette emergence and sequential crimson brake-light cascade (`suv` at 40 m -> `hatch` at 76 m -> `bus` at 111 m -> stopped `truck` at 184 m).

## CC0 Asset Strategy
- Fetch CC0 Poly Haven concrete pavement, weathered metal/galvanized steel, dry winter grass/farmland soil textures, and dense overcast/fog HDRI.
