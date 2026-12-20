/**
 * Project Whiteout Phase 4 — Modular Real-Time Atmosphere, Weather, Lighting & Exposure FX.
 * Standalone ES module (`scene/atlas_fx.js`) designed to plug cleanly into `world.js` / `drive.js`
 * without altering physics, camera choreography, or route geometry.
 *
 * Provides:
 *  1. Biome-specific ACES Filmic lighting, 2K HDRI IBL config & fog grading (Zoji La, Agumbe, Yamuna, Zuluk, Atal).
 *  2. Subtle road macro-variation & worn wheel-track PBR shader enhancement (`enhanceRoadMaterial`).
 *  3. Smooth Atal Tunnel South Portal exposure adaptation (artificial tunnel -> bright snow glare -> daylight).
 *  4. Soft volumetric fog-scattered brake-light & headlight halo sprites (strictly gated on vehicle visibility).
 *  5. Agumbe monsoon wet-road reflections, tyre spray mist & 2D windshield raindrop + animated wiper overlay.
 */

export const BIOME_LIGHTING = {
  zojila: {
    skyHex: 0xbcd0e2,
    fogHex: 0xc2d3e0,
    sunHex: 0xffdbb0,
    sunIntensity: 2.35,
    sunOffset: [-70, 95, -55],
    hemiSky: 0xdbeeff,
    hemiGround: 0x5c6e84,
    hemiIntensity: 1.15,
    envIntensity: 0.85,
    hdri: 'assets/sources/hdris/lago_disola_2k.hdr',
    exposure: 1.05,
    roadRoughness: 0.62,
    roadTint: 0x9eb0c2,
    roadEnv: 0.85,
  },
  agumbe: {
    skyHex: 0x7f9a95,
    fogHex: 0x86a09b,
    sunHex: 0xdbeae4,
    sunIntensity: 1.45,
    sunOffset: [-55, 85, -45],
    hemiSky: 0xc4dcd6,
    hemiGround: 0x243a26,
    hemiIntensity: 1.35,
    envIntensity: 1.0,
    hdri: 'assets/sources/hdris/cloudy_cliffside_road_2k.hdr',
    exposure: 1.02,
    roadRoughness: 0.22,
    roadTint: 0x627380,
    roadEnv: 1.65,
  },
  yamuna: {
    skyHex: 0xc5cdd2,
    fogHex: 0xc7cfd4,
    sunHex: 0xebeef2,
    sunIntensity: 1.25,
    sunOffset: [-60, 80, -70],
    hemiSky: 0xdce2e6,
    hemiGround: 0x6f746c,
    hemiIntensity: 1.25,
    envIntensity: 0.78,
    hdri: 'assets/sources/hdris/belfast_open_field_2k.hdr',
    exposure: 1.01,
    roadRoughness: 0.74,
    roadTint: 0xd8dee4,
    roadEnv: 0.65,
  },
  zuluk: {
    skyHex: 0xb6cde0,
    fogHex: 0xc4d4e2,
    sunHex: 0xfff0d4,
    sunIntensity: 2.25,
    sunOffset: [-75, 92, -60],
    hemiSky: 0xe2f2ff,
    hemiGround: 0x6c6452,
    hemiIntensity: 1.2,
    envIntensity: 0.85,
    hdri: 'assets/sources/hdris/lago_disola_2k.hdr',
    exposure: 1.05,
    roadRoughness: 0.68,
    roadTint: 0x9aa8b4,
    roadEnv: 0.78,
  },
  atal: {
    skyHex: 0xcfe2f2,
    fogHex: 0xd6e6f4,
    sunHex: 0xfff4e0,
    sunIntensity: 2.55,
    sunOffset: [-68, 98, -58],
    hemiSky: 0xebf6ff,
    hemiGround: 0x8296ac,
    hemiIntensity: 1.25,
    envIntensity: 0.9,
    hdri: 'assets/sources/hdris/snowy_hillside_02_2k.hdr',
    exposure: 1.06,
    roadRoughness: 0.48,
    roadTint: 0xa2b2c2,
    roadEnv: 1.05,
  },
};

export function applyBiomeGrading(T, renderer, scene, sun, hemi, asphaltMat, biomeId) {
  const cfg = BIOME_LIGHTING[biomeId] || BIOME_LIGHTING.zojila;
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = cfg.exposure;
  const col = new T.Color(cfg.skyHex);
  scene.background = col;
  if (scene.fog) scene.fog.color.setHex(cfg.fogHex);
  if ('environmentIntensity' in scene) scene.environmentIntensity = cfg.envIntensity;
  if (sun) {
    sun.color.setHex(cfg.sunHex);
    sun.intensity = cfg.sunIntensity;
  }
  if (hemi) {
    hemi.color.setHex(cfg.hemiSky);
    hemi.groundColor.setHex(cfg.hemiGround);
    hemi.intensity = cfg.hemiIntensity;
  }
  if (asphaltMat) {
    asphaltMat.roughness = cfg.roadRoughness;
    asphaltMat.envMapIntensity = cfg.roadEnv;
    asphaltMat.needsUpdate = true;
  }
  return cfg;
}

/**
 * Adds low-frequency macro variation, realistic tyre-track wear & biome surface detail
 * to the Three.js road MeshStandardMaterial so 2K road maps show zero obvious tiling.
 */
export function enhanceRoadMaterial(T,material,id,clear,high){
 const rain=id==='agumbe',snow=id==='zojila'||id==='atal',portal=id==='atal'
 material.roadClock={value:0}
 material.customProgramCacheKey=()=>['atlas5',id,clear,high,!!material.roadMask].join('-')
 material.onBeforeCompile=shader=>{
  shader.uniforms.roadTime=material.roadClock
  shader.uniforms.maskTex={value:material.roadMask||null}
  shader.fragmentShader=`
  uniform float roadTime;
  uniform sampler2D maskTex;
  float roadHash(vec2 p){
   vec3 v=fract(p.xyx*.1031);v+=dot(v,v.yzx+33.33);return fract((v.x+v.y)*v.z);
  }
  float roadNoise(vec2 p){
   vec2 a=floor(p),b=fract(p);b=b*b*(3.-2.*b);
   return mix(mix(roadHash(a),roadHash(a+vec2(1.,0.)),b.x),
    mix(roadHash(a+vec2(0.,1.)),roadHash(a+1.),b.x),b.y);
  }
  `+shader.fragmentShader
  shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
   #include <map_fragment>
   #ifdef USE_MAP
    float widthM=${id==='yamuna'?'10.5':'7.'};
    vec2 m=vMapUv*widthM;
    vec3 mask=${material.roadMask?'texture2D(maskTex,vec2(vMapUv.x,m.y/600.)).rgb':'vec3(.5)'};
    float fine=roadNoise(m*6.3);
    float macro=roadNoise(m*vec2(1.23,.38))*.52+roadNoise(m*.31)*.34+fine*.14;
    float edge=smoothstep(.325,.495,abs(vMapUv.x-.5)+.07*(fine-.5));
    float strip=abs(mod(m.x+.125*sin(.19*m.y)+.1*(macro-.5),3.5)-1.75);
    float track=1.-smoothstep(.085,.39,abs(strip-.76+.058*sin(m.y*.27)));
    float pit=macro+.14*mask.r-.09*track;
    float wet=${rain&&!clear?'(.62+.38*sin(m.y/13.)*sin(m.y/13.))*smoothstep(.42,.68,pit)':portal?'(1.-smoothstep(86.,93.,m.y))*.32':'0.'};
    float snow=${snow?'smoothstep(.41,.91,macro+.27*edge+.09*mask.g-.205*track+.11*roadNoise(m*vec2(17.,.6))+.09*(roadNoise(m*31.)-.5))':'0.'};
    ${portal?'snow*=smoothstep(89.,92.,m.y);':''}
    ${clear?'snow*=.24;':''}
    vec3 second=texture2D(map,vMapUv.yx*vec2(.47,2.7)+.41).rgb;
    diffuseColor.rgb=mix(diffuseColor.rgb,second*diffuseColor.rgb*3.,.24);
    diffuseColor.rgb*=.72+.42*macro-.16*track;
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.135,.099,.07),edge*(.18+.36*mask.b));
    diffuseColor.rgb*=1.-.52*wet;
    diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.32,.32,.31),vec3(.68,.78,.87),fine),snow*.62);
   #endif`).replace('#include <roughnessmap_fragment>',`
   #include <roughnessmap_fragment>
   #ifdef USE_MAP
    roughnessFactor=mix(max(roughnessFactor,${rain?'.49':'.57'}+.2*fine),.086,wet);
    roughnessFactor=mix(roughnessFactor,mix(.19,.71,fine),snow);
   #endif`).replace('#include <normal_fragment_maps>',`
   #include <normal_fragment_maps>
   #if defined(USE_MAP) && defined(USE_NORMALMAP)
    vec3 micro=texture2D(normalMap,vNormalMapUv*5.7).xyz*2.-1.;
    normal=normalize(mix(normal,nonPerturbedNormal,wet*.94)+micro.xyx*.073*(1.-wet));
    ${rain&&!clear&&high?`
    vec2 cell=m*3.8;
    float phase=fract(roadTime*1.77+roadHash(floor(cell)));
    vec2 dr=fract(cell)-.5;
    float ring=length(dr)-phase*.46;
    normal=normalize(normal+vec3(dr,0.)*wet*.135*sin(ring*85.)*exp(-abs(ring)*22.)*(1.-phase));
    `:''}
   #endif`).replace('#include <emissivemap_fragment>',`
    #include <emissivemap_fragment>
    #ifdef USE_MAP
    ${portal?`float pool=exp(-.39*abs(mod(m.y+4.,8.)-4.))*(1.-smoothstep(83.,91.,m.y));
      totalEmissiveRadiance+=vec3(.15,.128,.089)*pool*(.36+edge);`:''}
    ${snow&&high?'totalEmissiveRadiance+=vec3(.23)*snow*step(.997,roadHash(floor(m*65.)))*(1.-smoothstep(3.,13.,length(vViewPosition)));':''}
    #endif`)
 }
}

/**
 * Smooth physiological eye adaptation exiting Atal Tunnel South Portal (s = 90 m).
 * Inside tunnel: slightly lifted exposure so tiled walls & LEDs read clearly.
 * At portal exit (s = 88..112 m): controlled temporary snow-glare bloom without harsh whiteout clipping.
 * Beyond s > 125 m: smoothly settles to crisp sunlit snow daylight exposure.
 */
export function createTunnelExposureController(biomeId) {
  const base = (BIOME_LIGHTING[biomeId] || BIOME_LIGHTING.atal).exposure;
  let current = biomeId === 'atal' ? 1.15 : base;
  return function update(renderer, s, portalS, clearWeather = false) {
    if (!portalS) {
      renderer.toneMappingExposure = base;
      return current;
    }
    let target = base;
    if (s < portalS - 6) {
      target = 1.15;
    } else if (s < portalS + 14) {
      const u = Math.max(0, Math.min(1, (s - (portalS - 6)) / 20));
      const peak = clearWeather ? 1.36 : 1.64;
      target = 1.15 + Math.sin(u * Math.PI * 0.5) * (peak - 1.15);
    } else if (s < portalS + 44) {
      const u = Math.max(0, Math.min(1, (s - (portalS + 14)) / 30));
      const peak = clearWeather ? 1.36 : 1.64;
      target = peak + (base - peak) * (u * u * (3 - 2 * u));
    }
    current += (target - current) * 0.14;
    renderer.toneMappingExposure = current;
    return current;
  };
}

/**
 * Soft radial additive fog-scattered brake-light & headlight halo sprites.
 * Strictly visible ONLY when the parent vehicle is visible & braking (never leaks hidden hazards!).
 */
export function createBrakeHaloSprite(T, colorHex = 0xff220c, scale = 2.6) {
  const size = 64;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const r = Math.hypot((x - 31.5) / 32, (y - 31.5) / 32);
      const a = Math.max(0, 1 - r);
      const falloff = a * a * a;
      const idx = 4 * (y * size + x);
      data[idx] = 255;
      data[idx + 1] = 255;
      data[idx + 2] = 255;
      data[idx + 3] = Math.round(210 * falloff);
    }
  }
  const tex = new T.DataTexture(data, size, size);
  tex.magFilter = tex.minFilter = T.LinearFilter;
  tex.needsUpdate = true;
  const mat = new T.SpriteMaterial({
    map: tex,
    color: colorHex,
    transparent: true,
    opacity: 0.0,
    blending: T.AdditiveBlending,
    depthWrite: false,
    fog: true,
  });
  const sprite = new T.Sprite(mat);
  sprite.scale.set(scale, scale * 0.65, 1);
  return sprite;
}

/**
 * 2D Windshield Raindrops + Twin Animated Wiper Sweep overlay for Agumbe Ghat monsoon driving.
 * Call on an overlay 2D canvas only when in driver view (`lift < 0.14 && !preview && !clear`).
 */
export function createWindshieldRainOverlay(seed = 1349) {
  let st = seed >>> 0;
  const rnd = () => ((st = (Math.imul(st, 1664525) + 1013904223) >>> 0) / 4294967296);
  const drops = Array.from({ length: 260 }, () => ({
    x: rnd(),
    y: rnd(),
    r: .8 + rnd() * 3.6,
    vy: 0.05 + rnd() * 0.18,
    alpha: 0.18 + rnd() * 0.34,
  }));

  return function draw(ctx, w, h, tSec, speedKmh = 45, active = true, modeledWipers = false) {
    if (!active || !w || !h) return;
    ctx.save();
    // Synchronized Indian twin wiper sweep (left & right pivots at bottom of windscreen)
    const cycle = (tSec * 1.55) % 2.0;
    const sweep = cycle < 1.0 ? cycle : 2.0 - cycle; // 0..1..0
    const smooth = sweep * sweep * (3 - 2 * sweep);
    const angle = -Math.PI * 0.86 + smooth * Math.PI * 0.68;
    const pivots = [
      { x: w * 0.34, y: h * 0.96, len: Math.min(w * 0.36, h * 0.62) },
      { x: w * 0.72, y: h * 0.96, len: Math.min(w * 0.36, h * 0.62) },
    ];

    for (const d of drops) {
      const py = ((d.y + tSec * d.vy) % 1.0) * h;
      const px = d.x * w + Math.sin(12*d.x+py*.03)*d.r*.4;
      const trail = d.r*d.r*(.45+speedKmh*.004);
      let cleared = 0;
      for (const p of pivots) {
        const dist = Math.hypot(px - p.x, py - p.y);
        if (dist < p.len && dist > p.len * 0.14) {
          const ang = Math.atan2(py - p.y, px - p.x);
          if (ang > -Math.PI * 0.88 && ang < -Math.PI * 0.16) {
            const lag = Math.abs(ang - angle);
            cleared = Math.max(cleared, Math.max(0, 1 - lag * 1.15));
          }
        }
      }
      const a = d.alpha * (1 - cleared * 0.88);
      if (a < 0.03) continue;
      ctx.fillStyle = `rgba(218,236,242,${a.toFixed(3)})`;
      ctx.fillRect(px-.45,py-trail,.9,trail);
      ctx.beginPath();
      ctx.ellipse(px, py, d.r * 0.85, d.r * 1.35, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = `rgba(255,255,255,${(a * 0.7).toFixed(3)})`;
      ctx.fillRect(px - d.r * 0.25, py - d.r * 0.6, d.r * 0.35, d.r * 0.35);
    }

    if(modeledWipers){ctx.restore();return}
    ctx.strokeStyle = 'rgba(14,18,22,0.82)';
    ctx.lineCap = 'round';
    for (const p of pivots) {
      const tx = p.x + Math.cos(angle) * p.len;
      const ty = p.y + Math.sin(angle) * p.len;
      ctx.lineWidth = Math.max(3, w * 0.0038);
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(tx, ty);
      ctx.stroke();
      ctx.beginPath();ctx.lineWidth*=1.85;ctx.moveTo(tx,ty);ctx.lineTo(tx*.49+p.x*.51,ty*.49+p.y*.51);
      ctx.stroke();
    }
    ctx.restore();
  };
}
