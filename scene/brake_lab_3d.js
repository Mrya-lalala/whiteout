/**
 * Project Whiteout — Phase 6 World-Space 3D Forensic & Analytical Overlays (`scene/brake_lab_3d.js`).
 * Renders physics-backed 3D visual storytelling directly onto the road spline inside Three.js:
 *  - Layer 0 (Outcome & PNR): Actual cyan/coral trajectory ribbon, Alternative amber trajectory ribbon,
 *    Point of No Return (PNR) luminous road gate & feasible window(s) / missed-window / safety-margin bands,
 *    contact impact ring & stop line.
 *  - Layer 1 (Braking & Sight): Reaction-distance hatched corridor (Cue -> Pedal -> Pressure Onset),
 *    dynamic live sightline visibility wedge, stopping-distance projection.
 *  - Layer 2 (Forces & Thermal): 3D Front/Rear braking force vectors, dynamic axle normal-load bars,
 *    temperature-driven glowing brake rotor halos (visible above thermal fade threshold).
 *  - Layer 3 (Clean Scene): All analytical overlays hidden.
 *
 * Strictly zero per-frame BufferGeometry allocations on static paths; updates ribbon geometries only
 * when trace/analysis revision changes.
 */

export function createBrakeLab3D(T, scene, pos, c, opt, vehiclesMap) {
  const root = new T.Group();
  root.name = 'Phase6_BrakeLab3D';
  root.visible = false;
  scene.add(root);

  const layerOutcome = new T.Group();
  const layerSight = new T.Group();
  const layerForces = new T.Group();
  root.add(layerOutcome, layerSight, layerForces);

  const model = vehiclesMap?.[opt.vehicle] || [0, 0, 0, 0, 0, 0, 0, 0, 0, 4.5, 1.85, 1.7];
  const [vehLen, vehW, vehH] = [model[9], model[10], model[11]];
  const laneX = c.lane;
  const laneHalf = Math.max(1.25, vehW * 0.72);
  const Y_RIBBON = 0.055;
  const Y_BAND = 0.042;

  // ---------- Helper: Build spline-conforming road strip geometry ----------
  function makeRibbonGeo(sStart, sEnd, xOffset, halfWidth, yHeight, step = 1.5) {
    const lo = Math.max(0, Math.min(598, Math.min(sStart, sEnd)));
    const hi = Math.max(0, Math.min(598, Math.max(sStart, sEnd)));
    const len = hi - lo;
    if (len < 0.25) return null;
    const segs = Math.max(2, Math.min(260, Math.ceil(len / step)));
    const positions = new Float32Array((segs + 1) * 2 * 3);
    const uvs = new Float32Array((segs + 1) * 2 * 2);
    const indices = new Uint16Array(segs * 6);
    for (let i = 0; i <= segs; i++) {
      const u = i / segs;
      const s = lo + len * u;
      const pL = pos(s, xOffset - halfWidth, yHeight);
      const pR = pos(s, xOffset + halfWidth, yHeight);
      const vIdx = i * 2;
      positions[vIdx * 3] = pL.x;
      positions[vIdx * 3 + 1] = pL.y;
      positions[vIdx * 3 + 2] = pL.z;
      positions[(vIdx + 1) * 3] = pR.x;
      positions[(vIdx + 1) * 3 + 1] = pR.y;
      positions[(vIdx + 1) * 3 + 2] = pR.z;
      uvs[vIdx * 2] = 0;
      uvs[vIdx * 2 + 1] = u * len;
      uvs[(vIdx + 1) * 2] = 1;
      uvs[(vIdx + 1) * 2 + 1] = u * len;
      if (i < segs) {
        const idx = i * 6;
        indices[idx] = vIdx;
        indices[idx + 1] = vIdx + 1;
        indices[idx + 2] = vIdx + 2;
        indices[idx + 3] = vIdx + 1;
        indices[idx + 4] = vIdx + 3;
        indices[idx + 5] = vIdx + 2;
      }
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.BufferAttribute(positions, 3));
    geo.setAttribute('uv', new T.BufferAttribute(uvs, 2));
    geo.setIndex(new T.BufferAttribute(indices, 1));
    geo.computeVertexNormals();
    return geo;
  }

  // ---------- Shader Material Factories ----------
  const clockUniform = { value: 0 };

  function makeRibbonMat(colorA, colorB, opacity = 0.68, dashed = false, scrollSpeed = 0) {
    return new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      uniforms: {
        uColorA: { value: new T.Color(colorA) },
        uColorB: { value: new T.Color(colorB) },
        uOpacity: { value: opacity },
        uTime: clockUniform,
        uDashed: { value: dashed ? 1.0 : 0.0 },
        uScroll: { value: scrollSpeed },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uColorA;
        uniform vec3 uColorB;
        uniform float uOpacity;
        uniform float uTime;
        uniform float uDashed;
        uniform float uScroll;
        varying vec2 vUv;
        void main() {
          float edge = abs(vUv.x - 0.5) * 2.0;
          float core = 1.0 - smoothstep(0.68, 1.0, edge);
          float rail = smoothstep(0.72, 0.92, edge) * (1.0 - smoothstep(0.92, 1.0, edge));
          float dash = 1.0;
          if (uDashed > 0.5) {
            float m = fract((vUv.y - uTime * uScroll) * 0.28);
            dash = smoothstep(0.05, 0.12, m) * (1.0 - smoothstep(0.62, 0.72, m));
          } else {
            float chev = sin((vUv.y - uTime * uScroll) * 2.2 - abs(vUv.x - 0.5) * 3.8);
            core *= (0.86 + 0.14 * chev);
          }
          vec3 col = mix(uColorA, uColorB, rail * 0.85);
          float alpha = uOpacity * (core * 0.65 + rail * 0.95) * dash;
          if (alpha < 0.01) discard;
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });
  }

  function makeHatchedBandMat(colorHex, stripeColorHex, opacity = 0.44, stripeFreq = 0.75) {
    return new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      uniforms: {
        uBase: { value: new T.Color(colorHex) },
        uStripe: { value: new T.Color(stripeColorHex) },
        uOpacity: { value: opacity },
        uFreq: { value: stripeFreq },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uBase;
        uniform vec3 uStripe;
        uniform float uOpacity;
        uniform float uFreq;
        varying vec2 vUv;
        void main() {
          float edge = abs(vUv.x - 0.5) * 2.0;
          float border = smoothstep(0.84, 0.96, edge);
          float diag = fract((vUv.y * uFreq) + vUv.x * 2.4);
          float stripe = smoothstep(0.45, 0.52, diag) * (1.0 - smoothstep(0.68, 0.76, diag));
          vec3 col = mix(uBase, uStripe, max(stripe * 0.78, border));
          float alpha = uOpacity * (0.42 + stripe * 0.45 + border * 0.55);
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });
  }

  // ---------- Reusable PNR Gate Assembly (Road bar + Twin light beacons + Floor glow) ----------
  const pnrGate = new T.Group();
  pnrGate.visible = false;
  layerOutcome.add(pnrGate);

  const pnrBarMat = new T.MeshBasicMaterial({
    color: 0xfff0cc,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
    side: T.DoubleSide,
  });
  const pnrGlowMat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    blending: T.AdditiveBlending,
    uniforms: {
      uColor: { value: new T.Color(0xffbe5c) },
      uTime: clockUniform,
    },
    vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `
      uniform vec3 uColor; uniform float uTime; varying vec2 vUv;
      void main() {
        float pulse = 0.78 + 0.22 * sin(uTime * 3.2);
        float vertical = pow(1.0 - vUv.y, 1.85);
        float edgeFade = 1.0 - pow(abs(vUv.x - 0.5) * 2.0, 4.0);
        float scan = 0.85 + 0.15 * sin(vUv.y * 26.0 - uTime * 4.0);
        float a = vertical * edgeFade * scan * pulse * 0.58;
        if (a < 0.01) discard;
        gl_FragColor = vec4(uColor, a);
      }
    `,
  });
  const gateWidth = laneHalf * 2.28;
  const pnrStrip = new T.Mesh(new T.PlaneGeometry(gateWidth, 0.44), pnrBarMat);
  pnrStrip.rotation.x = -Math.PI / 2;
  pnrStrip.position.y = 0.068;
  pnrGate.add(pnrStrip);

  const pnrCurtain = new T.Mesh(new T.PlaneGeometry(gateWidth, 1.55), pnrGlowMat);
  pnrCurtain.position.y = 0.82;
  pnrGate.add(pnrCurtain);

  const stanchionGeo = new T.CylinderGeometry(0.045, 0.065, 1.65, 8);
  const stanchionMat = new T.MeshBasicMaterial({ color: 0xffd27d, transparent: true, opacity: 0.88 });
  for (const side of [-1, 1]) {
    const post = new T.Mesh(stanchionGeo, stanchionMat);
    post.position.set(side * (gateWidth * 0.5), 0.85, 0);
    pnrGate.add(post);
  }

  // ---------- Impact / Stop Ground Ring ----------
  const ringGeo = new T.RingGeometry(0.95, 1.38, 36);
  const impactRingMat = new T.MeshBasicMaterial({
    color: 0xff624d,
    transparent: true,
    opacity: 0.85,
    side: T.DoubleSide,
    depthWrite: false,
  });
  const impactRing = new T.Mesh(ringGeo, impactRingMat);
  impactRing.rotation.x = -Math.PI / 2;
  impactRing.visible = false;
  layerOutcome.add(impactRing);

  const altStopBar = new T.Mesh(
    new T.PlaneGeometry(vehW * 1.45, 0.3),
    new T.MeshBasicMaterial({ color: 0x5ce6cf, transparent: true, opacity: 0.86, side: T.DoubleSide, depthWrite: false })
  );
  altStopBar.rotation.x = -Math.PI / 2;
  altStopBar.visible = false;
  layerOutcome.add(altStopBar);

  // ---------- Dynamic Rebuilt Meshes Container ----------
  const dynamicOutcome = new T.Group();
  const dynamicSight = new T.Group();
  layerOutcome.add(dynamicOutcome);
  layerSight.add(dynamicSight);

  function clearGroup(grp) {
    while (grp.children.length) {
      const m = grp.children.pop();
      m.geometry?.dispose?.();
      m.material?.dispose?.();
    }
  }

  // ---------- Live Sightline Cone (Layer 1) ----------
  const sightMat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    uniforms: {
      uColor: { value: new T.Color(0x7ad7ff) },
    },
    vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `
      uniform vec3 uColor; varying vec2 vUv;
      void main() {
        float fwd = vUv.y;
        float side = abs(vUv.x - 0.5) * 2.0;
        float rim = smoothstep(0.82, 0.98, side) + smoothstep(0.93, 1.0, fwd);
        float body = (1.0 - fwd * 0.72) * (1.0 - side * 0.35) * 0.24;
        float a = clamp(body + rim * 0.42, 0.0, 0.65);
        gl_FragColor = vec4(uColor, a);
      }
    `,
  });
  let sightMesh = null;
  let lastSightKey = '';

  function updateSightCone(s, sightDist, isGlare) {
    const s0 = Math.max(0, Math.round(s * 2) / 2);
    const len = Math.max(6, Math.min(180, Math.round(sightDist)));
    const key = s0 + ':' + len + ':' + (isGlare ? 1 : 0);
    if (key === lastSightKey) return;
    lastSightKey = key;
    if (sightMesh) {
      layerSight.remove(sightMesh);
      sightMesh.geometry.dispose();
      sightMesh = null;
    }
    const segs = Math.max(4, Math.min(48, Math.ceil(len / 3)));
    const positions = new Float32Array((segs + 1) * 2 * 3);
    const uvs = new Float32Array((segs + 1) * 2 * 2);
    const indices = new Uint16Array(segs * 6);
    for (let i = 0; i <= segs; i++) {
      const u = i / segs;
      const st = Math.min(598, s0 + len * u);
      const hw = vehW * 0.42 + u * (vehW * 1.45 + 1.8);
      const pL = pos(st, laneX - hw, 0.09 + u * 0.14);
      const pR = pos(st, laneX + hw, 0.09 + u * 0.14);
      const vi = i * 2;
      positions[vi * 3] = pL.x;
      positions[vi * 3 + 1] = pL.y;
      positions[vi * 3 + 2] = pL.z;
      positions[(vi + 1) * 3] = pR.x;
      positions[(vi + 1) * 3 + 1] = pR.y;
      positions[(vi + 1) * 3 + 2] = pR.z;
      uvs[vi * 2] = 0;
      uvs[vi * 2 + 1] = u;
      uvs[(vi + 1) * 2] = 1;
      uvs[(vi + 1) * 2 + 1] = u;
      if (i < segs) {
        const idx = i * 6;
        indices[idx] = vi;
        indices[idx + 1] = vi + 1;
        indices[idx + 2] = vi + 2;
        indices[idx + 3] = vi + 1;
        indices[idx + 4] = vi + 3;
        indices[idx + 5] = vi + 2;
      }
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.BufferAttribute(positions, 3));
    geo.setAttribute('uv', new T.BufferAttribute(uvs, 2));
    geo.setIndex(new T.BufferAttribute(indices, 1));
    sightMat.uniforms.uColor.value.setHex(isGlare ? 0xffe49e : 0x7ad7ff);
    sightMesh = new T.Mesh(geo, sightMat);
    layerSight.add(sightMesh);
  }

  // ---------- Layer 2: 3D Braking Force Vectors, Axle Load Bars & Thermal Rotor Glow ----------
  function makeArrow(colorHex) {
    const g = new T.Group();
    const shaft = new T.Mesh(
      new T.CylinderGeometry(0.065, 0.065, 1, 10),
      new T.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.92 })
    );
    shaft.rotation.x = Math.PI / 2;
    shaft.position.z = 0.5;
    const head = new T.Mesh(
      new T.ConeGeometry(0.18, 0.44, 10),
      new T.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.95 })
    );
    head.rotation.x = Math.PI / 2;
    head.position.z = 1.18;
    g.add(shaft, head);
    return g;
  }

  const forceRig = new T.Group();
  layerForces.add(forceRig);

  const arrowFront = makeArrow(0xffbe5c);
  const arrowRear = makeArrow(0x72d7ff);
  const arrowEngine = makeArrow(0x5ce6cf);
  forceRig.add(arrowFront, arrowRear, arrowEngine);

  const loadGeo = new T.BoxGeometry(0.16, 1, 0.16);
  const loadFront = new T.Mesh(loadGeo, new T.MeshBasicMaterial({ color: 0xffd080, transparent: true, opacity: 0.85 }));
  const loadRear = new T.Mesh(loadGeo, new T.MeshBasicMaterial({ color: 0x7fd8ff, transparent: true, opacity: 0.85 }));
  forceRig.add(loadFront, loadRear);

  // 4 thermal brake disc halos positioned at vehicle wheels
  const rotorGeo = new T.RingGeometry(0.16, 0.34, 24);
  const rotorMat = new T.MeshBasicMaterial({
    color: 0xff5a22,
    transparent: true,
    opacity: 0,
    side: T.DoubleSide,
    blending: T.AdditiveBlending,
    depthWrite: false,
  });
  const rotors = [];
  const wheelCoords = [
    [-vehW * 0.52, 0.38, vehLen * 0.19],
    [vehW * 0.52, 0.38, vehLen * 0.19],
    [-vehW * 0.52, 0.38, vehLen * 0.8],
    [vehW * 0.52, 0.38, vehLen * 0.8],
  ];
  for (const [wx, wy, wz] of wheelCoords) {
    const disc = new T.Mesh(rotorGeo, rotorMat);
    disc.rotation.y = Math.PI / 2;
    disc.position.set(wx, wy, wz);
    forceRig.add(disc);
    rotors.push(disc);
  }

  // ---------- Rebuild Static Trace & Analysis Geometry when Data Changes ----------
  let lastSig = '';

  function orientOnSpline(obj, s, x, y = 0) {
    const p = pos(s, x, y);
    const pAhead = pos(Math.min(599, s + 0.8), x, y);
    obj.position.copy(p);
    obj.lookAt(pAhead);
  }

  function rebuildPaths(trace, altTrace, analysis) {
    const sum = trace?.summary;
    const altSum = altTrace?.summary;
    const pnrMarker = analysis?.markers?.find((m) => /latest/i.test(m.label || ''));
    const sig = [
      sum?.distance?.toFixed(2),
      sum?.hit ? 1 : 0,
      sum?.pedal?.toFixed(2),
      sum?.pressure?.toFixed(2),
      sum?.reveal?.s?.toFixed(2),
      altSum?.distance?.toFixed(2),
      altSum?.hit ? 1 : 0,
      altSum?.pedal?.toFixed(2),
      analysis?.status,
      pnrMarker?.s?.toFixed(2),
      analysis?.intervals?.length || 0,
    ].join('|');
    if (sig === lastSig) return;
    lastSig = sig;

    clearGroup(dynamicOutcome);
    clearGroup(dynamicSight);
    pnrGate.visible = false;
    impactRing.visible = false;
    altStopBar.visible = false;

    if (!sum) return;
    const sStart = c.start || 0;
    const pnrS = pnrMarker?.s ?? null;

    // 1. Actual trajectory ribbon (splits cyan -> coral after PNR if hit!)
    if (sum.hit && pnrS != null && pnrS > sStart + 1 && pnrS < sum.distance - 1) {
      const gSafe = makeRibbonGeo(sStart, pnrS, laneX - 0.14, 0.24, Y_RIBBON, 1.5);
      if (gSafe) dynamicOutcome.add(new T.Mesh(gSafe, makeRibbonMat(0x46b8e8, 0x9ce6ff, 0.56, false, 1.2)));
      const gFatal = makeRibbonGeo(pnrS, sum.distance, laneX - 0.14, 0.28, Y_RIBBON + 0.005, 1.5);
      if (gFatal) dynamicOutcome.add(new T.Mesh(gFatal, makeRibbonMat(0xff5240, 0xffa696, 0.72, false, 2.2)));
    } else {
      const colA = sum.hit ? 0xe05d50 : 0x46b8e8;
      const colB = sum.hit ? 0xffa696 : 0x9ce6ff;
      const gAct = makeRibbonGeo(sStart, sum.distance, laneX - 0.14, 0.24, Y_RIBBON, 1.5);
      if (gAct) dynamicOutcome.add(new T.Mesh(gAct, makeRibbonMat(colA, colB, 0.62, false, 1.4)));
    }

    // 2. Alternative counterfactual trajectory ribbon (warm amber, laterally offset +0.24m matching ghost)
    if (altSum && altSum.distance > sStart + 0.5) {
      const altColA = altSum.hit ? 0xe87b35 : 0xffaa33;
      const altColB = altSum.hit ? 0xffbf7a : 0xffe096;
      const gAlt = makeRibbonGeo(sStart, altSum.distance, laneX + 0.26, 0.26, Y_RIBBON + 0.01, 1.5);
      if (gAlt) dynamicOutcome.add(new T.Mesh(gAlt, makeRibbonMat(altColA, altColB, 0.78, true, 2.6)));
    }

    // 3. Point of No Return (PNR) Gate & Feasible / Missed-Window Asphalt Zones
    if (analysis?.status === 'window' && pnrS != null) {
      orientOnSpline(pnrGate, pnrS, laneX, 0);
      pnrGate.visible = true;
      pnrBarMat.color.setHex(0xfff1cc);
      pnrGlowMat.uniforms.uColor.value.setHex(0x5ce6cf);

      // Render EVERY individual feasible interval {startS, endS} as its own crisp ribbon on the road
      const intervals = analysis.intervals || [];
      let drewInterval = false;
      for (const span of intervals) {
        if (span.startS != null && span.endS != null) {
          const lo = Math.min(span.startS, span.endS);
          const hi = Math.max(span.startS, span.endS);
          const gWin = makeRibbonGeo(lo, Math.max(lo + 0.6, hi), laneX, laneHalf * 0.92, Y_BAND, 1.5);
          if (gWin) {
            dynamicOutcome.add(new T.Mesh(gWin, makeHatchedBandMat(0x164a4d, 0x5ce6cf, 0.36, 0.55)));
            drewInterval = true;
          }
        }
      }
      if (!drewInterval && sum.reveal && pnrS > sum.reveal.s + 0.4) {
        const gWin = makeRibbonGeo(sum.reveal.s, pnrS, laneX, laneHalf * 0.92, Y_BAND, 1.5);
        if (gWin) dynamicOutcome.add(new T.Mesh(gWin, makeHatchedBandMat(0x164a4d, 0x5ce6cf, 0.34, 0.55)));
      }

      // Missed-window coral band if actual brake was AFTER PNR (or never applied)
      const actualRefS = sum.pedal != null ? sum.pedal : sum.distance;
      if (actualRefS > pnrS + 0.5 && sum.hit) {
        const gMiss = makeRibbonGeo(pnrS, actualRefS, laneX, laneHalf * 0.96, Y_BAND + 0.004, 1.5);
        if (gMiss) dynamicOutcome.add(new T.Mesh(gMiss, makeHatchedBandMat(0x521719, 0xff6e59, 0.42, 0.7)));
        pnrGlowMat.uniforms.uColor.value.setHex(0xffbe5c);
      } else if (sum.pedal != null && sum.pedal < pnrS - 0.5) {
        // Safety margin band (braked BEFORE PNR!)
        const gMargin = makeRibbonGeo(sum.pedal, pnrS, laneX, laneHalf * 0.92, Y_BAND + 0.004, 1.5);
        if (gMargin) dynamicOutcome.add(new T.Mesh(gMargin, makeHatchedBandMat(0x0f3b40, 0x5ce6cf, 0.44, 0.55)));
      }
    } else if (analysis?.status === 'none-found' && sum.reveal) {
      // Unavoidable within model constraints: NEVER show green/teal! Show hatched coral warning gate at cue.
      orientOnSpline(pnrGate, sum.reveal.s, laneX, 0);
      pnrGate.visible = true;
      pnrBarMat.color.setHex(0xff7d66);
      pnrGlowMat.uniforms.uColor.value.setHex(0xff5a45);
      const gUnav = makeRibbonGeo(sum.reveal.s, sum.distance, laneX, laneHalf * 0.96, Y_BAND, 1.5);
      if (gUnav) dynamicOutcome.add(new T.Mesh(gUnav, makeHatchedBandMat(0x4c171c, 0xff705c, 0.38, 0.65)));
    }

    // 4. Impact ring or Alternative Stop Bar
    if (sum.hit) {
      const pImp = pos(sum.distance, laneX, 0.08);
      impactRing.position.copy(pImp);
      impactRing.visible = true;
    }
    if (altSum && altSum.stopped && !altSum.hit) {
      orientOnSpline(altStopBar, altSum.distance, laneX + 0.24, 0.08);
      altStopBar.rotateX(-Math.PI / 2);
      altStopBar.visible = true;
    }

    // 5. Layer 1 (Braking & Sight) static corridors: Reaction Distance & Pressure Braking Zone
    if (sum.reveal) {
      const pedalS = sum.pedal ?? sum.distance;
      if (pedalS > sum.reveal.s + 0.3) {
        const gReact = makeRibbonGeo(sum.reveal.s, pedalS, laneX, laneHalf * 0.9, Y_BAND, 1.5);
        if (gReact) dynamicSight.add(new T.Mesh(gReact, makeHatchedBandMat(0x3a2a12, 0xffbe5c, 0.45, 0.85)));
      }
      if (sum.pressure != null && sum.distance > sum.pressure + 0.3) {
        const gBrake = makeRibbonGeo(sum.pressure, sum.distance, laneX, laneHalf * 0.85, Y_BAND + 0.004, 1.5);
        if (gBrake) dynamicSight.add(new T.Mesh(gBrake, makeRibbonMat(0x3596c7, 0x72d7ff, 0.58, false, 1.6)));
      }
    }
    if (altSum && altSum.pressure != null && altSum.distance > altSum.pressure + 0.3) {
      const gAltBrake = makeRibbonGeo(altSum.pressure, altSum.distance, laneX + 0.28, laneHalf * 0.45, Y_BAND + 0.012, 1.5);
      if (gAltBrake) dynamicSight.add(new T.Mesh(gAltBrake, makeRibbonMat(0xe89b32, 0xffe096, 0.68, true, 2.0)));
    }
  }

  // ---------- Per-frame update ----------
  function update(state) {
    const { mode, lift, f, alt, trace, altTrace, analysis, layer = 0 } = state || {};
    const visible = (mode === 'report' || (mode === 'lift' && lift > 0.45)) && layer !== 3;
    root.visible = visible;
    if (!visible || !f) return;

    clockUniform.value = performance.now() * 0.001;
    rebuildPaths(trace, altTrace, analysis);

    layerOutcome.visible = layer === 0;
    layerSight.visible = layer === 1;
    layerForces.visible = layer === 2;

    if (layer === 0 && impactRing.visible) {
      const pulse = 1 + 0.14 * Math.sin(clockUniform.value * 4.2);
      impactRing.scale.set(pulse, pulse, 1);
    }

    if (layer === 1) {
      const isGlare = !!(c.portal && f.s >= c.portal && f.s < c.portal + 38);
      updateSightCone(f.s, f.sight || 40, isGlare);
    }

    if (layer === 2) {
      // Position force rig aligned with player vehicle (front bumper at f.s, body extending backward)
      forceRig.position.copy(pos(f.s, laneX, 0.04));
      forceRig.lookAt(pos(Math.max(0, f.s - 1), laneX, 0.04));

      const maxCap = Math.max(10000, model[6] || 15000);
      const fLen = Math.min(5.2, ((f.F || 0) / maxCap) * 4.4);
      const rLen = Math.min(4.2, ((f.R || 0) / maxCap) * 4.4);
      const eLen = Math.min(3.0, ((f.E || 0) / Math.max(1000, model[8] || 4000)) * 2.2);

      arrowFront.visible = fLen > 0.08;
      arrowFront.position.set(0, 0.42, vehLen * 0.18);
      arrowFront.scale.set(1, 1, Math.max(0.1, fLen));

      arrowRear.visible = rLen > 0.08;
      arrowRear.position.set(-0.32, 0.42, vehLen * 0.8);
      arrowRear.scale.set(1, 1, Math.max(0.1, rLen));

      arrowEngine.visible = eLen > 0.08;
      arrowEngine.position.set(0.32, 0.42, vehLen * 0.8);
      arrowEngine.scale.set(1, 1, Math.max(0.1, eLen));

      const totalN = Math.max(1, (f.N || 0) + (f.rear || 0));
      const fShare = (f.N || 0) / totalN;
      const rShare = (f.rear || 0) / totalN;
      const fH = 0.4 + fShare * 2.4;
      const rH = 0.4 + rShare * 2.4;
      loadFront.scale.set(1, fH, 1);
      loadFront.position.set(-vehW * 0.68, fH * 0.5, vehLen * 0.19);
      loadRear.scale.set(1, rH, 1);
      loadRear.position.set(-vehW * 0.68, rH * 0.5, vehLen * 0.8);

      // Thermal brake rotor glow driven directly by f.temp (glows strongly > 180 °C, crimson > 260 °C fade onset)
      const heat = Math.max(0, Math.min(1, ((f.temp || 28) - 85) / 260));
      rotorMat.opacity = heat * 0.92;
      rotorMat.color.setHSL(0.08 - heat * 0.075, 1.0, 0.48 + heat * 0.14);
      const rScale = 0.9 + heat * 0.55;
      for (const disc of rotors) {
        disc.visible = heat > 0.03;
        disc.scale.set(rScale, rScale, 1);
      }
    }
  }

  function dispose() {
    clearGroup(dynamicOutcome);
    clearGroup(dynamicSight);
    if (sightMesh) {
      sightMesh.geometry.dispose();
    }
    scene.remove(root);
  }

  return { update, dispose };
}
