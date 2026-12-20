# Project Whiteout — Asset Provenance & Licences (`SOURCES.md`)

All external assets used in Project Whiteout Phase 3 are **CC0 1.0 Public Domain** (Poly Haven, ambientCG) or **MIT** (Three.js runtime library), permitting redistribution inside an offline/downloadable browser application.
Exact source URLs, authors, and verified MD5 hashes are recorded programmatically in `assets/sources/provenance.json` via `blender/fetch_assets.py`.

---

## 1. Shipped & Derived CC0 Visual Assets (Used in Phase 3 GLB Exports)

### PBR Surface Textures (Poly Haven — [CC0 1.0](https://polyhaven.com/license))
| Asset | Author(s) | Source URL | Use & Modifications |
|---|---|---|---|
| **Asphalt Snow** (`asphalt_snow`) | eye-candy.xyz | https://polyhaven.com/a/asphalt_snow | Composited into `road_albedo/roughness/normal.jpg` for slush & snow-dusted alpine road |
| **Asphalt 02** (`asphalt_02`) | Rob Tuytel | https://polyhaven.com/a/asphalt_02 | Wet dark tyre tracks, aggregate normal & cracks in `Road_Asphalt` |
| **Snow 02** (`snow_02`) | Rob Tuytel | https://polyhaven.com/a/snow_02 | Blended into `snow_albedo/roughness/normal.jpg` and road shoulder snow |
| **Snow 04** (`snow_04`) | Rob Tuytel | https://polyhaven.com/a/snow_04 | Blended with `snow_02` for wind-packed alpine snowbank variation |
| **Rock Face** (`rock_face`) | Greg Zaal, Dario Barresi | https://polyhaven.com/a/rock_face | Blended into `rock_albedo/roughness/normal.jpg` for alpine cut cliffs & ridges |
| **Dark Rock 02** (`dark_rock_02`) | Amal Kumar | https://polyhaven.com/a/dark_rock_02 | Blended with `rock_face` for cold dark granite outcrops |
| **Metal Plate** (`metal_plate`) | Rob Tuytel | https://polyhaven.com/a/metal_plate | Resized & graded into `metal_galv_*` for guardrails, truck frame, rims & hinges |
| **Corrugated Iron 02** (`corrugated_iron_02`) | Jenelle van Heerden, Sergej Majboroda | https://polyhaven.com/a/corrugated_iron_02 | Freight truck ribbed cargo box surface detail |
| **Rust Coarse 01** (`rust_coarse_01`) | Dimitrios Savva, Rico Cilliers | https://polyhaven.com/a/rust_coarse_01 | Weathering reference / lower-chassis patina |
| **Pine Bark** (`pine_bark`) | Dimitrios Savva | https://polyhaven.com/a/pine_bark | Conifer trunk bark reference |
| **Fabric Leather 02** (`fabric_leather_02`) | Rob Tuytel | https://polyhaven.com/a/fabric_leather_02 | Tinted & scaled into `leather_dash_*` for 3D truck dashboard & steering wheel rim |

### PBR Surface Textures (ambientCG — [CC0 1.0](https://ambientcg.com/about))
| Asset | Author | Source URL | Use & Modifications |
|---|---|---|---|
| **Rubber 004** (`Rubber004`) | Lennart Demes (ambientCG) | https://ambientcg.com/view?id=Rubber004 | Base rubber blended with procedural heavy commercial winter tread & snow grooves |
| **Snow 014** (`Snow014`) | Lennart Demes (ambientCG) | https://ambientcg.com/view?id=Snow014 | Icy/frozen snow reference cache |
| **Ice 003** (`Ice003`) | Lennart Demes (ambientCG) | https://ambientcg.com/view?id=Ice003 | Black-ice specular/roughness reference cache |
| **Diamond Plate 009** (`DiamondPlate009`) | Lennart Demes (ambientCG) | https://ambientcg.com/view?id=DiamondPlate009 | Truck cab step & rear bumper diamond-plate metal |

### 3D Photogrammetry Models & Botanical Textures (Poly Haven — [CC0 1.0](https://polyhaven.com/license))
| Asset | Author(s) | Source URL | Use & Modifications |
|---|---|---|---|
| **Boulder 01** (`boulder_01`) | Rico Cilliers | https://polyhaven.com/a/boulder_01 | Decimated from 66k to ~450 tris, snow-dusted rock material, placed along alpine cut slope |
| **Rock Face 01** (`rock_face_01`) | Dario Barresi | https://polyhaven.com/a/rock_face_01 | Decimated from 20k to ~950 tris, scaled & grouped into exposed alpine cliff buttresses |
| **Rock 07** (`rock_07`) | Jenelle van Heerden | https://polyhaven.com/a/rock_07 | Decimated from 14.8k to ~250 tris, scaled for alpine scree & roadside rocky outcrops |
| **Stone 01** (`stone_01`) | Dario Barresi, Rico Cilliers | https://polyhaven.com/a/stone_01 | Decimated from 53k to ~160 tris, scattered as roadside shoulder rock debris |
| **Concrete Road Barrier** (`concrete_road_barrier`) | Amal Kumar | https://polyhaven.com/a/concrete_road_barrier | Decimated from 61k to ~480 tris, placed as weathered alpine hairpin safety barriers |
| **Fir Tree 01** (`fir_tree_01`, textures only) | Rob Tuytel, Rico Cilliers | https://polyhaven.com/a/fir_tree_01 | Bark & evergreen twig CC0 textures used on browser-optimized snow-laden conifers (raw 478 MB mesh excluded for real-time budget) |
| **Pine Tree 01** (`pine_tree_01`, textures only) | Rob Tuytel, Rico Cilliers | https://polyhaven.com/a/pine_tree_01 | Bark & twig CC0 textures for secondary alpine conifer species variation (raw mesh excluded) |

### Environment HDRIs (Poly Haven — [CC0 1.0](https://polyhaven.com/license))
| Asset | Author | Source URL | Use |
|---|---|---|---|
| **Lago d'Isola** (`lago_disola`) | Andreas Mischok | https://polyhaven.com/a/lago_disola | Primary alpine winter dawn lighting & backdrop (fictional mountain pass, not geographic imagery) |
| **Stierberg Sunrise** (`stierberg_sunrise`) | Grzegorz Wronkowski | https://polyhaven.com/a/stierberg_sunrise | Warm low-angle sunrise snow lighting reference for Cycles OptiX look-dev |
| **Snowy Hillside 02** (`snowy_hillside_02`) | Andreas Mischok | https://polyhaven.com/a/snowy_hillside_02 | Cold ambient winter snow fill lighting reference |

---

## 2. Original Project-Authored 3D Geometry & Graphics
- **Alpine Pass Terrain, Hairpin Road, Sculpted Snowbanks, W-Beam Guardrails, Chevron Warning Signs & Snow Poles:** Authored procedurally in Blender 5.0 (`blender/build_environment.py`) to match `coordination/SCENE_CONTRACT.md` to exact mathematical precision, textured with the CC0 PBR library above.
- **Snow-Covered Alpine Conifers (4 botanical silhouettes):** Authored in Blender 5.0 (`blender/build_vegetation.py`) with multi-tiered drooping asymmetric bough clusters, snow-cap accumulation geometry, and CC0 Poly Haven `fir_tree_01`/`pine_tree_01` bark and needle maps.
- **Unbranded Rigid Freight Trucks (`truck_player.glb`, `truck_stopped.glb`) & 3D Truck Cockpit (`cockpit.glb`):** Authored in Blender 5.0 (`blender/build_trucks.py`, `blender/build_cockpit.py`) to match the hypothetical two-axle rigid truck dimensions and pivots in `coordination/SCENE_CONTRACT.md`, using CC0 PBR surface maps plus original procedural graphic textures (`chevron_sign_albedo.jpg`, `rear_chevron_plate.jpg`, `truck_rear_doors_albedo.jpg`, `cockpit_gauges_albedo/emissive.png`).

---

## 3. Vendored Browser Runtime Libraries
| Library | Version | Licence | Source | Location |
|---|---|---|---|---|
| **Three.js** (`three`, `GLTFLoader`, `RGBELoader`, `RoomEnvironment`, `OrbitControls`, `postprocessing`) | `0.174.0` | MIT (`vendor/three/LICENSE`) | https://registry.npmjs.org/three/-/three-0.174.0.tgz | `vendor/three/` |

---

## 4. Research Leads Evaluated & Rejected (Not Shipped)
- **Poly Haven `fir_tree_01` / `pine_tree_01` raw `.bin` geometry:** Inspected; ~478 MB per tree (millions of individual needle triangles). Raw meshes rejected for real-time browser delivery; only their CC0 1K bark/twig texture maps were retained.
- **BlenderKit free 3D models (conifers, guardrails, trucks, steering wheels):** Queried via BlenderKit API; free results carried `royalty_free` (non-CC0) licences restricting raw 3D redistribution inside downloadable browser packages. Not downloaded or shipped.
- **Sketchfab CC0 / CC BY box trucks (`Low Poly Box Truck` by Squash, `Box Truck` by Jen S Abbott, `Low Poly Cargo Truck` by Pyber Studio):** Evaluated; stylized low-poly proportions incompatible with the cinematic automotive realism direction and Contract v1 two-axle pivot tolerances. Not shipped.
- **Quaternius / Poly Pizza stylized snow pines:** Evaluated; low-poly faceted cone silhouette incompatible with cinematic realism. Not shipped.

## Browser integration and final changes

The full site and portable page ship environment, vegetation, player, stopped and cockpit GLBs and Andreas Mischok’s [Lago d’Isola](https://polyhaven.com/a/lago_disola) 2K HDR for environment lighting. Other HDRIs are research references. Final exports include the revised ridge, denser terrain sampling, reduced and recentered cliff scans, slope-blended terrain bake, simplified spruce boughs, cool metal and distinct cargo finishes. The cockpit brow was shortened and wheel tilt and column adjusted to expose both dials.

The legacy and preview paths retain the original CC0-derived grayscale Asphalt Snow, Snow 02 and Rock Face tiles and the cropped dawn panorama. The preview GLBs are generated from original pass.js faces with two wheel axles and contact-plane limits. The portable and Lambda pages embed the MIT licence, Three core, WebGL module, BufferGeometryUtils, GLTFLoader and RGBELoader. build.cjs rewrites their import specifiers for offline use. The other vendored addons are development references. The runtime uses projected lamp halos and local lights, without a full-screen bloom pass.

Workflow references include [WebGLRenderer](https://threejs.org/docs/pages/WebGLRenderer.html), [GLTFLoader](https://threejs.org/docs/pages/GLTFLoader.html) and the [Khronos glTF specification](https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html).
## Phase 4 Atlas engineering and integration

Shipped runtime dependencies are the existing MIT Three.js modules and GLTFLoader, and the Kestrel truck and cab described above. The road uses a repeating [Asphalt 02](https://polyhaven.com/a/asphalt_02) diffuse tile and the existing road normal bake with new UVs and rain-dependent roughness. The original Phase 4 hatchback, SUV, bus and hazard builds are in blender/vehicles/build_indian_vehicles.py. Atlas fits the nominal vehicle length to the collision planes and drives lamps and wheels at runtime. Rockfall combines decimated and transformed [Boulder 01](https://polyhaven.com/a/boulder_01) geometry with [Rock Face](https://polyhaven.com/a/rock_face). The generated trunk uses [Bark Brown 01](https://polyhaven.com/a/bark_brown_01). These [Poly Haven assets are CC0](https://polyhaven.com/license). Geometry and material details are in the Blender scripts. The static staging command carries vendor/three/LICENSE. See verification/atlas-assets.json for the audited GLB inventory.

The mainland locator, decorative relief, fallback meshes and weather effects are original illustrations. The brief supplies all anchors. The five data/routes/*/sources.md files identify corridor evidence, not measured tracks. Grade, sight, structure placement, geometry, collision scenarios, speed, brake and weather parameters are hypothetical. Reference dimensions were checked against the [Swift](https://www.marutisuzuki.com/arena/swift) and [Tata Ultra T.18](https://trucks.tatamotors.com/ultra/tata-ultra-t18). [Commercial brake cooling research](https://trid.trb.org/View/1873912) informed the qualitative heat mechanism. None of those sources validates the simulation or supplies product artwork. SUV and bus sizes and all thermal constants are engineering estimates.

Research only, with no imported map, DEM tiles, physics library or network dependency in gameplay

- [OSM copyright and attribution](https://www.openstreetmap.org/copyright), [Overpass](https://wiki.openstreetmap.org/wiki/Overpass_API/Overpass_by_Example), [OSMnx](https://osmnx.readthedocs.io/en/stable/user-reference.html) and [GeoJSON](https://www.rfc-editor.org/rfc/rfc7946) informed the offline directed-way workflow. Review source terms and ODbL obligations before distributing any imported alignment.
- [OpenTopography](https://opentopography.org/developers/) lists NASA SRTM and Copernicus products. Access, attribution, datum and distribution terms must be reviewed per product. Terrain cannot reliably resolve a road deck on stacked bends. [GDAL](https://gdal.org/en/stable/drivers/raster/aaigrid.html), [Rasterio](https://rasterio.readthedocs.io/en/stable/topics/georeferencing.html) and [PyProj](https://pyproj4.github.io/pyproj/stable/api/transformer.html) are optional preparation tools. The current code consumes a local ASCII grid.
- [MapLibre](https://maplibre.org/projects/gl-js/), [Survey of India outline](https://surveyofindia.gov.in/documents/ibd-vectorformat.pdf) and [Rapier](https://www.rapier.rs/docs/user_guides/javascript/determinism/) were evaluated. The offline selector uses a schematic SVG. The axle solver remains authoritative for replay.
### Environment integration and separate road research

Antigravity's five scenery builds in blender/<id>/ use the CC0 collection indexed by assets/sources/provenance.json. The local audit matched all 216 listed MD5 values on 18 December. This is a source library, including unused candidates. Actual exports are listed in verification/atlas-assets.json. Generated signs, retaining walls, tunnel, switchbacks and foliage use the Blender scripts and helper modules. Atlas restores visibility of reverse-wound strips, hides floating rocks, reuses the Kestrel sky panorama, and cuts away obstructing geometry for review. The final browser build uses all five optimized masters. Optional atlas-lod.cjs experiments sampled the large boulder scan, built its convex hull, projected UVs and simplified before scattering. Those lower-detail files are local fallbacks only.

**Shipped mapped-road alternative**. The extracts in docs/references/osm_leads are the raw research cache. Selected road geometry in api/mapped and release/atlas/api/mapped is © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), made available under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Each map file is downloadable in the UI. Sources include [NH169A](https://www.openstreetmap.org/way/77345332), [NH 717B](https://www.openstreetmap.org/way/243754227), [NH1 west](https://www.openstreetmap.org/way/27265314), [NH1 east](https://www.openstreetmap.org/way/971194467), [Yamuna south](https://www.openstreetmap.org/way/1531385409), [Yamuna north](https://www.openstreetmap.org/way/1531385410), [Atal Tunnel](https://www.openstreetmap.org/way/406136392) and [NH3](https://www.openstreetmap.org/way/42274835). The file properties retain endpoints and signed IDs. route-audit.cjs joins connected ways, reverses the two Atal ways for the exit, clips 600 m, resamples at 1 m, smooths the local centreline, calculates heading and curvature and adds hypothetical grades. Elevations are estimates. The default Blender scenes use independently authored paths.

### Phase 4 CC0 Biome Texture, Model & HDRI Additions (Poly Haven — [CC0 1.0](https://polyhaven.com/license))
All downloaded files and MD5 hashes are logged in `assets/sources/provenance.json` (`53` verified entries total via `blender/fetch_assets.py` & `blender/fetch_phase4_assets.py`):
- **Shipped inside Phase 4 GLB exports (`assets/glb/{zojila,agumbe,yamuna,zuluk,atal,rock,tree,hatch,suv,bus}.glb`):**
  - *Agumbe Ghat:* `red_laterite_soil_stones`, `mossy_rock`, `mossy_stone_wall`, `forest_leaves_04`, `forest_ground_04`, `bark_brown_01`, `sparse_grass`, `fern_02` (decimated CC0 model), `boulder_01` (welded/decimated CC0 model) — upgraded to true 2K PBR maps.
  - *Zoji La:* `dark_rock_02`, `rock_face`, `rock_wall`, `gravel_floor_02`, `snow_02`, `rock_face_02` / `boulder_01` / `stone_01` (welded/decimated CC0 models) — upgraded to true 2K PBR maps.
  - *Yamuna Expressway:* `concrete_pavement`, `concrete_floor_01`, `brushed_concrete`, `sparse_grass`, `farm_soil` — upgraded to true 2K PBR maps (`road_concrete_diffuse/normal/roughness.jpg` 2K PQC slabs).
  - *Zuluk, Sikkim:* `stacked_stone_wall`, `aerial_grass_rock`, `rock_wall`, `snow_02`, `rock_face`, `shrub_01` / `boulder_01` (welded/decimated CC0 models) — upgraded to true 2K PBR maps.
  - *Atal Tunnel:* `concrete_tile_facade`, `concrete_tiles_02`, `brushed_concrete`, `snow_02`, `rock_face`, `pine_bark`, `rock_face_02` (welded/decimated CC0 model) — upgraded to true 2K PBR maps.
- **Runtime 2K HDRI IBL & HD Road Maps:**
  - PMREM 2K HDRI IBL shipped via `atlas.cjs` (`lago_disola_2k.hdr`, `cloudy_cliffside_road_2k.hdr`, `belfast_open_field_2k.hdr`, `snowy_hillside_02_2k.hdr` — all Poly Haven CC0 1.0).
  - 2K HD runtime road PBR (`road_hd_diffuse/normal/roughness.jpg` derived from `asphalt_02`, and `road_concrete_diffuse/normal/roughness.jpg` derived from `concrete_pavement`).
- **India Composite Map Outline (`atlas.html`):** Derived from [DataMeet India Maps (`Country/india-composite.geojson`)](https://github.com/datameet/maps/blob/master/Country/india-composite.geojson), **MIT License** (© 2020 DataMeet India community), projected with cos(22°) equirectangular scaling and simplified via Douglas-Peucker to 13 polygons / 717 vertices including Andaman & Nicobar Islands.
- **Original Phase 4 Graphics, 3D Labelling & Real-Time Shaders:**
  - 2× HD procedural Indian IRC road signage, BRO caution boards, Yamuna 2048×512 gantry, KM markers, Agumbe bend number boards, Atal South Portal & Emergency Exit signs, bus livery & Indian HSRP license plates (`blender/tools/indian_graphics.py`).
  - 3D-projected leader-line scene callouts, glowing clearance bar, road station pins & 3 interactive inspection layers (`scene/atlas_labels.js`), plus ACES Filmic biome lighting, smooth Atal Tunnel exposure adaptation, fog-scattered crimson brake halos, and Agumbe windshield rain + twin wipers (`scene/atlas_fx.js`).

## Phase 5 Atlas renderer

Runtime changes in world.js, scene/optics.js, scene/atlas_fx.js and scene/replay.js are project code. No new third-party runtime, shader source or decoder was copied. The existing [Three.js MIT licence](https://github.com/mrdoob/three.js/blob/dev/LICENSE) remains in vendor/three/LICENSE and is staged with the build. Existing HDR skies, concrete and asphalt inputs remain as credited above. New shader inputs include the five Antigravity RoadMask PNGs, sampled as linear wetness, snow and dirt along the authored 600 m ribbons. Their use on mapped roads is illustrative.

The full-detail Agumbe and Zoji La Blender exports are loaded separately from their lightweight versions. These include baked vegetation, rock geometry and embedded textures from Antigravity's pipeline. Consult assets/sources/provenance.json for the individual original URLs, authors and file checksums, and blender/tools/phase5_kit.py for decimation and material changes. Examples include [Calathea Orbifolia](https://polyhaven.com/a/calathea_orbifolia_01) and [Anthurium](https://polyhaven.com/a/anthurium_botany_01) by Rob Tuytel and Rico Cilliers and [Grass Medium 02](https://polyhaven.com/a/grass_medium_02) by Rico Cilliers. [Poly Haven assets are CC0](https://polyhaven.com/license). The source collection contains research candidates too. Its presence alone does not imply that a model ships.

Research only, no imported implementation. [Renderer](https://threejs.org/docs/pages/WebGLRenderer.html), [PMREM](https://threejs.org/docs/pages/PMREMGenerator.html), [phase functions](https://pbr-book.org/4ed/Volume_Scattering/Phase_Functions), [shadow techniques](https://threejs.org/manual/en/shadows.html), [CSM](https://threejs.org/docs/pages/CSM.html), [GTAO](https://threejs.org/docs/pages/GTAOPass.html), [SSR](https://threejs.org/docs/pages/SSRPass.html), [SMAA](https://threejs.org/docs/pages/SMAAPass.html), [KTX2](https://threejs.org/docs/pages/KTX2Loader.html) and [glTF loading and Meshopt](https://threejs.org/docs/pages/GLTFLoader.html). The runtime uses native MSAA, a single stabilized sun projection, local contact shading, depth reconstruction and PMREM reflections. The optional decoder and separate full-screen passes were left out to keep the current uncompressed exports interoperable and limit memory and render cost.


---

## Phase 5 Cinematic Realism & Asset Overhaul Additions (19 December 2026)

All newly imported Phase 5 external assets are **CC0 1.0 Public Domain** from [Poly Haven](https://polyhaven.com/license), permitting unrestricted offline and browser redistribution. Exact download URLs, authors, and verified MD5 hashes are recorded programmatically in `assets/sources/provenance.json` via `blender/fetch_phase5_assets.py`.

### Shipped Phase 5 CC0 Photogrammetry 3D Models (Poly Haven — CC0 1.0)
| Asset | Source URL | Use & Modifications |
|---|---|---|
| **Coastal Cliff 01** (`coastal_cliff_01`) | https://polyhaven.com/a/coastal_cliff_01 | UV-preserving decimation to 319 polys, unit-normalized, wet basalt cliff buttresses in Agumbe Ghat |
| **Mountainside** (`mountainside`) | https://polyhaven.com/a/mountainside | UV-preserving decimation to 479 polys, unit-normalized, towering upper Himalayan cliff massifs in Zoji La |
| **Rock Moss Set 01 & 02** (`rock_moss_set_01`, `rock_moss_set_02`) | https://polyhaven.com/a/rock_moss_set_01, https://polyhaven.com/a/rock_moss_set_02 | Single-boulder extraction, UV-preserving decimation to 200 polys, unit-normalized mossy boulders & waterfall chutes in Agumbe Ghat |
| **Root Cluster 01** (`root_cluster_01`) | https://polyhaven.com/a/root_cluster_01 | UV-preserving decimation to 302 polys, exposed wet tropical tree roots above Agumbe retaining walls |
| **Calathea Orbifolia 01** (`calathea_orbifolia_01`) | https://polyhaven.com/a/calathea_orbifolia_01 | UV-preserving decimation to 201 polys, near-field monsoon elephant-ear rainforest undergrowth in Agumbe |
| **Fern 02** (`fern_02`) | https://polyhaven.com/a/fern_02 | UV-preserving decimation to 140 polys, real texture preserved for Agumbe roadside ferns |
| **Grass Medium 02** (`grass_medium_02`) | https://polyhaven.com/a/grass_medium_02 | UV-preserving decimation to 120–302 polys, Agumbe verge grass & Zuluk golden alpine tussocks |
| **Modular Electricity Poles** (`modular_electricity_poles`) | https://polyhaven.com/a/modular_electricity_poles | Single-pole extraction, decimated to 260 polys, rural UP utility pole line along Yamuna Expressway |

### Shipped Phase 5 CC0 2K PBR Surface Textures (Poly Haven — CC0 1.0)
| Asset | Source URL | Use |
|---|---|---|
| **Rock Pitted Mossy** (`rock_pitted_mossy`) | https://polyhaven.com/a/rock_pitted_mossy | Agumbe wet monsoon basalt cliff walls (with vertex-color moss/basalt variation) |
| **Brown Mud Leaves 01** (`brown_mud_leaves_01`) | https://polyhaven.com/a/brown_mud_leaves_01 | Agumbe wet rainforest gorge floor & damp leaf litter |
| **Red Mud Stones** (`red_mud_stones`) | https://polyhaven.com/a/red_mud_stones | Agumbe eroded red laterite shoulders & stormwater drains |
| **Concrete Moss** (`concrete_moss`) | https://polyhaven.com/a/concrete_moss | Agumbe moss-weathered retaining wall coping & beveled Karnataka PWD parapet blocks |
| **Cliff Side** (`cliff_side`) | https://polyhaven.com/a/cliff_side | Zoji La stratified Himalayan cliff shale walls |
| **Snow Field Aerial** (`snow_field_aerial`) | https://polyhaven.com/a/snow_field_aerial | Zoji La plowed snowbanks, Zuluk alpine snowdrifts, Atal Pir Panjal snow slopes & snow-capped distant Himalayan massifs |
| **Rustic Stone Wall 02** (`rustic_stone_wall_02`) | https://polyhaven.com/a/rustic_stone_wall_02 | Zuluk dry-stone masonry switchback retaining walls & Atal portal masonry flanks |
| **Concrete Tiles** (`concrete_tiles`) | https://polyhaven.com/a/concrete_tiles | Atal Tunnel interior glazed-tile horseshoe lining |

### Research Leads Downloaded / Evaluated (Cached CC0, Not Shipped in Final GLBs)
- **Poly Haven CC0 Models (`anthurium_botany_01`, `moss_01`, `shrub_03`, `shrub_04`, `concrete_road_barrier_02`) & Textures (`rocky_gravel`, `road_damaged`, `worn_asphalt`, `dry_mud_field_001`, `leafy_grass`):** Verified CC0 downloads retained in `assets/sources/` as offline library references; excluded from final exported GLBs to keep every environment under the 32 MB interactive browser budget while prioritizing highest visual-impact assets.
- **Sketchfab / BlendSwap / Khronos / Scitizia Rally Fleet 64 vehicle models:** Evaluated during Phase 5 research; rejected because third-party vehicles were either non-CC0 (CC-BY with incompatible topologies), stylized/retro 64-bit, or mismatched to Indian vehicle proportions & `api/atlas.js` exact wheelbase/bumper envelopes.

### Original Phase 5 Authored Assets & Procedural Workflows
- **Alpha-Cutout Botanical Foliage Atlas Suite (`blender/tools/generate_foliage_atlas.py` -> `assets/baked_textures/foliage/`):** 7 original PBR RGBA alpha-mask + OpenGL normal + roughness botanical spray atlases (`tropical_broadleaf`, `tropical_palm`, `tropical_bamboo`, `tropical_vine`, `indian_highway_tree`, `himalayan_deodar`, `alpine_shrub`) with mipmap edge-bleeding and `COLOR_0` alpha wind-sway weights (0 root -> 1 tip).
- **Biome Linear Road Surface Masks (`blender/tools/generate_road_masks.py` -> `assets/baked_textures/RoadMask_{agumbe,zojila,yamuna,zuluk,atal}.png`):** Five 512×4096 linear RGB masks (R=wetness/puddles, G=snow/slush, B=dirt/grit; top row s=600, bottom row s=0).
- **Phase 5 Reusable Environment Kit (`blender/tools/phase5_kit.py`):** UV-preserving photogrammetry decimation/unit-normalization, alpha-cutout botanical tree/palm/bamboo/deodar/shrub builders, vertex-colored terrain/snow/rock shader helpers, and 9-ring×144-segment ridged-multifractal mountain skyline generator.
- **Sculpted Phase 5 Automotive Fleet (`blender/vehicles/build_indian_vehicles.py`):** Catmull-Clark Subsurf-sculpted `hatch.glb`, `suv.glb`, `bus.glb` with wheel-arch contours, multi-chamber headlamps/taillamps, vented brake discs & red calipers, rear wipers/exhausts/louvres, named `Head_L/R`, `Tail_L/R`, `Wiper_L/R`, `Wheel_FL/FR/RL/RR` anchors, plus photogrammetry `rock.glb` and alpha-foliage fallen rainforest `tree.glb`.
- **All-4-Vehicle Real 3D Cockpits (`blender/vehicles/build_cockpits.py`):** Upgraded `cockpit.glb` (truck) plus new `cockpit_hatch.glb`, `cockpit_suv.glb`, and `cockpit_bus.glb` featuring textured charcoal/saddle-leather dashes, brushed alloy trim, infotainment screens / commercial switch banks, chrome-ringed backlit gauges with `Needle_Speed` & `Needle_RPM` pivots, exterior/interior mirrors, named `Eye` nodes, and cowl-pivoted `Wiper_L`/`Wiper_R` nodes.

Integrated the revised Agumbe, Atal, Yamuna, Zoji La and Zuluk scenes, the hatchback, SUV, bus, fallen tree and rock exports, the updated truck cabin and three new 3D cockpits described in coordination/AGY_PHASE5.md. The runtime preserves embedded maps, consumes leaf flexibility, positions the interior camera at each Eye with a small clearance adjustment and extracts a rotating steering rim from the material batches using dimensions from blender/vehicles/build_cockpits.py. No Blender masters were edited by Codex. The release inventory is verification/phase5-manifest.json.

## Indian Road Risk Atlas showcase, 19 December 2026

The five JPEG cards in scene/cards are local Chrome captures of the project's own real-time previews. Recreate them with node showcase-cards.cjs from the project root. The original GLB, road texture, environment and map credits above continue to apply. The new vehicle paint shader, glass treatment, navigation texture, line icons, chart and synthesized driving sounds were created in this project. No third-party footage, audio files, fonts or vehicle models were added. The capture scripts use the existing Playwright development dependency.

Research only — [MDN's Web Audio introduction](https://developer.mozilla.org/en-US/docs/Web/API/Web_Audio_API/Using_Web_Audio_API) for the audio graph and user activation, [Three.js CatmullRomCurve3](https://threejs.org/docs/pages/CatmullRomCurve3.html) for the existing route spline and [MDN canvas capture](https://developer.mozilla.org/en-US/docs/Web/API/HTMLCanvasElement/toBlob) for image capture options. No example code or media from these pages ships in the build.

## Phase 6 Interactive Brake Lab & Forensic Visualization, 20 December 2026

All Phase 6 visual systems (`phase6.css`, `scene/brake_lab_ui.js`, `scene/brake_lab_3d.js`, and Phase 6 enhancements to `scene/atlas_labels.js`, `world.js`, `drive.js`, and `atlas.html`) are original project-authored browser code using the existing MIT-licensed Three.js runtime (`vendor/three/`). No third-party charting library, UI framework, external font, audio sample, or shader code was imported.

Research references consulted for visual design & perceptual data encoding (research only; zero code or media shipped):
- Perceptually uniform, colorblind-accessible sequential colormaps (Inferno/Magma luminance progression) for continuous collision-severity encoding paired with distinct hatched encodings for late-contact and unresolved/no-cue cells.
- Motorsport telemetry multi-channel trace synchronization (aligned speed & filled brake-pressure curves with shared playhead and discrete event markers).
- Forensic 3D accident reconstruction sightline, trajectory-ribbon, and threshold-gate conventions.

## Phase 6 computational work, 20 December 2026

The braking survey, compact Atlas recording mode, held-stop watch, speed and cue experiments, batch protocol and worker bridge are original additions to this repository. The solver still uses the existing vehicle, road and traffic data and fixed-step force balance. No new third-party code, art, fonts, samples or datasets were imported for these additions. Prior credits and redistribution obligations remain unchanged.

Research only. [SciPy bisection](https://docs.scipy.org/doc/scipy/reference/generated/scipy.optimize.bisect.html) documents the assumptions for a continuous scalar root. Whiteout instead enumerates model ticks and refines observed categorical transitions. [Eclipse SUMO surrogate safety measures](https://sumo.dlr.de/docs/Simulation/Output/SSM_Device.html) provided context for distinguishing instantaneous TTC and simulated contact. Neither package nor its examples ship here. [MDN Worker termination](https://developer.mozilla.org/en-US/docs/Web/API/Worker/terminate) informed cancellation. [AWS SAM HTTP API](https://docs.aws.amazon.com/serverless-application-model/latest/developerguide/sam-resource-httpapi.html), [Node runtimes](https://docs.aws.amazon.com/lambda/latest/dg/lambda-nodejs.html), [Lambda concurrency](https://docs.aws.amazon.com/lambda/latest/dg/configuration-concurrency.html) and [Gateway throttling](https://docs.aws.amazon.com/apigateway/latest/developerguide/http-api-throttling.html) informed the deployment configuration. These links are references only.

## Pre-deployment visual review

Refined the existing HTML, CSS and scene annotations. The mobile Replay tab now hosts the same playback and telemetry controls as desktop. The comparison labels show the actual pedal time and the 120 Hz step duration. No new assets, libraries or third-party code were imported. Existing data and artwork credits continue to apply.

Research only. The W3C guidance on [target size](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html) and [use of color](https://www.w3.org/WAI/WCAG22/Understanding/use-of-color.html) informed control sizing and text labels. This was a visual review, without a formal accessibility audit.

## Plain-language debrief
Research only. The [CDC Clear Communication Index](https://www.cdc.gov/ccindex/tool/faq.html) informed the short main message. [Explorable Explanations](https://explorabl.es/) inspired replayable claims. The [Highway Code, rules 103–158](https://www.gov.uk/guidance/the-highway-code/general-rules-techniques-and-advice-for-all-drivers-and-riders-103-to-158) provided an example of explaining the distance used while responding separately from braking. No stopping tables, advice, assets, external APIs, or third-party code were imported. All measurements, stopping-distance strips, vehicle-length comparisons, and live Brake Lab experiment translations are generated deterministically from Whiteout's local simulation traces (`api/debrief.js`, `scene/debrief.js`, `debrief.css`, and `scene/brake_lab_ui.js`).
