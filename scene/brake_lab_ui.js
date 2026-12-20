/**
 * Project Whiteout — Phase 6 Interactive Brake Lab & Forensic Telemetry UI (`scene/brake_lab_ui.js`).
 * Connects directly to Codex's `scene/investigate.js` bridge (`whiteout:lab` events & `window.whiteoutLab`),
 * preserves all legacy showcase DOM IDs, and delivers:
 *  - Right-docked Forensic Studio Drawer (desktop) / Tabbed Bottom Sheet (mobile/tablet)
 *  - Interactive 2D Collision Severity Heatmap (Speed x Reaction Delay) with discrete critical boundary,
 *    perceptually uniform Inferno-inspired severity ramp, late-contact & no-cue/unknown hatching,
 *    draggable hypothetical reticle, pinned original marker, and hover inspection
 *  - Point of No Return hero card with honest status distinction (window / multiple intervals / none-found /
 *    unnecessary / indeterminate / no-cue) and explicit API/AWS verification
 *  - Interactive Entry Speed, Reaction Delay, and progressive-disclosure Physics Conditions controls
 *  - Synchronized Multi-Channel Telemetry Canvas (Speed + Brake, Gap & TTC, Thermal & Fade) with
 *    anti-overlapping event markers, click/drag scrubbing, and unequal-duration hold handling
 *  - Interactive clickable Evidence-Based Findings linked to 3D analytical layers & timeline moments
 */

// Signal readiness immediately so Codex's fallback controls yield cleanly.
window.whiteoutLabUI = { ready: true, version: 6 };

const HEATMAP_PALETTE = [
  [0.0, [78, 24, 42]],
  [0.22, [152, 36, 52]],
  [0.48, [224, 82, 44]],
  [0.74, [246, 154, 50]],
  [1.0, [253, 226, 138]],
];

function lerpColor(stops, t) {
  const u = Math.max(0, Math.min(1, t));
  for (let i = 0; i < stops.length - 1; i++) {
    const [t0, c0] = stops[i];
    const [t1, c1] = stops[i + 1];
    if (u <= t1) {
      const f = (u - t0) / Math.max(1e-6, t1 - t0);
      return [
        Math.round(c0[0] + (c1[0] - c0[0]) * f),
        Math.round(c0[1] + (c1[1] - c0[1]) * f),
        Math.round(c0[2] + (c1[2] - c0[2]) * f),
      ];
    }
  }
  return stops.at(-1)[1];
}

function clearColor(minGap) {
  const u = Math.max(0, Math.min(1, (minGap ?? 12) / 34));
  const r = Math.round(14 + u * 54);
  const g = Math.round(48 + u * 138);
  const b = Math.round(58 + u * 124);
  return [r, g, b];
}

function fmt(v, d = 1, unit = '') {
  return v == null || !Number.isFinite(v) ? '—' : v.toFixed(d) + unit;
}

function fmtGap(g) {
  if (g == null || !Number.isFinite(g)) return 'Passed clear';
  if (g < 0.1) return `Gap ${g.toFixed(3)} m (edge)`;
  if (g < 1) return `Clear · ${g.toFixed(2)} m`;
  return `Clear · ${g.toFixed(1)} m`;
}

function describeMetrics(m, sum) {
  if (m) {
    if (m.state === 'late-contact') return `Late hit · ${fmt(m.impact, 1, ' km/h')}`;
    if (m.state === 'contact') return `Impact · ${fmt(m.impact, 1, ' km/h')}`;
    if (m.state === 'clear') return fmtGap(m.minimum);
    if (m.state === 'no-cue') return 'No hazard cue';
    return 'Indeterminate';
  }
  if (!sum) return '—';
  if (sum.hit && sum.stopTime != null) return `Late hit · ${fmt(sum.impact, 1, ' km/h')}`;
  if (sum.hit) return `Impact · ${fmt(sum.impact, 1, ' km/h')}`;
  if (sum.passed) return 'Passed clear';
  if (sum.stopped) return fmtGap(sum.minimum);
  return 'Trace limit';
}

function classifyFinding(text) {
  const s = String(text || '');
  if (/stopped vehicle|approaching traffic/i.test(s)) return { tag: 'LATE CONTACT', layer: 0, target: 'end' };
  if (/°C|heat|fade|temperature/i.test(s)) return { tag: 'THERMAL FADE', layer: 2, target: 'peakTemp' };
  if (/km\/h →/i.test(s)) return { tag: 'SPEED SENSITIVITY', layer: 0, target: 'pnr' };
  if (/pedal at the cue/i.test(s)) return { tag: 'INSTANT RESPONSE', layer: 1, target: 'cue' };
  return { tag: 'MODEL EVIDENCE', layer: 0, target: 'pnr' };
}

export function createBrakeLabUI(hooks = {}) {
  const { $, onLayerChange, onSeek, onSoundTick, onCameraFocus } = hooks;

  const state = {
    open: false,
    road: null,
    path: null,
    options: null,
    trace: null,
    selection: null,
    analysis: null,
    grid: null,
    columns: [],
    receivedCols: 0,
    statusMessage: '',
    verifyState: null,
    teleMode: 'speed', // 'speed' | 'gap' | 'thermal'
    hoverT: null,
    hmHover: null,
    hmDragging: false,
    lastBoundarySide: null,
    activeFindingIdx: -1,
  };

  // ---------- 1. Build Right Forensic Studio Drawer DOM ----------
  const drawer = document.createElement('aside');
  drawer.id = 'p6Drawer';
  drawer.hidden = true;
  drawer.dataset.tab = 'heatmap';
  drawer.setAttribute('aria-label', 'Brake Lab Forensic Inspector');
  drawer.innerHTML = `
    <div class="p6-drawer-top">
      <div class="p6-drawer-title">
        <span>Brake Lab</span>
        <strong id="p6RoadLabel">Incident Investigation</strong>
      </div>
      <div class="p6-verify-wrap">
        <button id="p6VerifyBtn" class="p6-verify-btn" type="button" title="Verify current counterfactual against backend API">Verify</button>
        <button id="p6CloseBtn" class="p6-close-btn" type="button" aria-label="Close Brake Lab">×</button>
      </div>
    </div>
    <div class="p6-verify-note" id="p6VerifyNote" role="status" hidden></div>
    <div class="p6-mobile-tabs" role="group" aria-label="Inspector sections">
      <button type="button" data-tab="heatmap" aria-pressed="true">Heatmap</button>
      <button type="button" data-tab="controls" aria-pressed="false">Controls</button>
      <button type="button" data-tab="findings" aria-pressed="false">Findings</button>
      <button type="button" data-tab="telemetry" aria-pressed="false">Replay</button>
    </div>
    <div class="p6-drawer-scroll">
      <div id="p6MapReadout"><span></span><b></b></div>
      <div class="p6-mobile-pnr" id="p6MobilePnr" hidden></div>
      <section class="p6-pnr-card p6-tab-pnr" id="p6PnrCard" data-status="pending">
        <div class="p6-pnr-row">
          <span class="p6-pnr-kicker">Last chance to brake</span>
          <span class="p6-pnr-badge neutral" id="p6PnrBadge">Computing…</span>
        </div>
        <div class="p6-pnr-headline" id="p6PnrHeadline">Scanning braking window…</div>
        <div class="p6-pnr-sub" id="p6PnrSub">Model estimate at 120 Hz along recorded corridor.</div>
        <div class="p6-quick-row" id="p6PnrActions" hidden></div>
        <small id="p6Resolution" hidden></small>
        <div class="p6-compare-strip">
          <div class="p6-mini-box orig">
            <small>RECORDED</small>
            <strong id="p6OrigOut">—</strong>
            <em id="p6OrigSub">—</em>
          </div>
          <div class="p6-mini-box hyp">
            <small>EXPERIMENT</small>
            <strong id="p6HypOut">—</strong>
            <em id="p6HypSub">—</em>
          </div>
        </div>
        <details class="p6-story-card" id="p6StoryCard" open>
          <summary>Plain-language view <span id="p6StoryKind"></span></summary>
          <div id="p6StorySetup"></div>
          <div id="p6StoryVerdict"></div>
          <div id="p6StoryNote" hidden></div>
        </details>
      </section>

      <section class="p6-section p6-tab-heatmap">
        <div class="p6-sec-head">
          <span class="p6-sec-title">Speed × delay</span>
          <span class="p6-sec-status" id="p6GridStatus">Waiting…</span>
        </div>
        <div class="p6-heatmap-frame" id="p6HmFrame">
          <canvas id="p6Heatmap" aria-label="Interactive collision severity heatmap"></canvas>
          <div class="p6-hm-progress"><i id="p6HmBar"></i></div>
          <div id="p6HmTip" hidden></div>
        </div>
        <div class="p6-hm-legend">
          <div class="p6-hm-bar-row">
            <div class="p6-scale">
              <div class="p6-scale-bar clear"></div>
              <div class="p6-scale-labels"><span>Gap · 0 m</span><span>35+ m</span></div>
            </div>
            <div class="p6-scale">
              <div class="p6-scale-bar impact"></div>
              <div class="p6-scale-labels"><span>Impact</span><span>100+ km/h</span></div>
            </div>
          </div>
          <div class="p6-hm-keys">
            <span class="p6-hm-key"><i class="p6-swatch orig"></i>Original</span>
            <span class="p6-hm-key"><i class="p6-swatch hyp"></i>Experiment</span>
            <span class="p6-hm-key"><i class="p6-swatch late"></i>Hit after stop</span>
            <span class="p6-hm-key"><i class="p6-swatch unk"></i>No cue / unknown</span>
          </div>
          <div class="p6-disclaimer" id="p6HmDisclaimer">Drag to test a speed and delay after the first cue.</div>
        </div>
      </section>

      <section class="p6-section p6-tab-controls">
        <div class="p6-sec-head">
          <span class="p6-sec-title">Experiment controls</span>
          <span class="p6-sec-status" id="p6ParamHint">Live 120 Hz</span>
        </div>

        <div class="p6-ctrl-block">
          <div class="p6-ctrl-head">
            <label for="p6SpeedRange">Entry Speed</label>
            <div class="p6-ctrl-val">
              <input id="p6SpeedNum" class="p6-num-input" type="number" min="10" max="150" step="1" aria-label="Entry speed km/h">
              <span>km/h</span>
            </div>
          </div>
          <input id="p6SpeedRange" class="p6-range" type="range" min="10" max="140" step="1">
          <div class="p6-quick-row" id="p6SpeedChips"></div>
        </div>

        <div class="p6-ctrl-block">
          <div class="p6-ctrl-head">
            <label for="p6ReactRange">Reaction Delay (after cue)</label>
            <div class="p6-ctrl-val">
              <input id="p6ReactNum" class="p6-num-input" type="number" min="0" max="90" step="any" aria-label="Reaction delay seconds">
              <span>s</span>
            </div>
          </div>
          <input id="p6ReactRange" class="p6-range" type="range" min="0" max="5" step="any">
          <div class="p6-ctrl-hint" id="p6ReactHint">Measured from each entry speed's own first detectable cue.</div>
        </div>

        <details class="p6-adv" id="p6AdvBox">
          <summary>Conditions &amp; Vehicle Physics</summary>
          <div class="p6-toggles">
            <label class="p6-toggle"><input id="p6ClearToggle" type="checkbox"> Better visibility &amp; grip</label>
            <label class="p6-toggle"><input id="p6LightToggle" type="checkbox"> Empty payload</label>
            <label class="p6-toggle"><input id="p6GearToggle" type="checkbox"> Engine braking</label>
            <button id="p6CoastBtn" type="button" class="p6-reset-btn" style="grid-column:span 1">Coast (No brake)</button>
            <button id="p6ResetBtn" type="button" class="p6-reset-btn">Reset to Original Run</button>
          </div>
        </details>
      </section>

      <section class="p6-section p6-tab-findings">
        <div class="p6-sec-head">
          <span class="p6-sec-title">Findings</span>
          <span class="p6-sec-status">Click to inspect</span>
        </div>
        <div class="p6-findings-list" id="p6Findings"></div>
      </section>

      <section class="p6-tab-tele" hidden id="p6MobileTeleSlot"></section>
    </div>
  `;
  const reportEl = $('report');
  if (reportEl) reportEl.appendChild(drawer);
  // Prevent dragging sliders/heatmap or scrolling inside drawer from orbiting/zooming the 3D scene
  for (const evType of ['pointerdown', 'wheel', 'dblclick']) {
    drawer.addEventListener(evType, (e) => e.stopPropagation());
  }

  // ---------- 2. Enhance Report Top with Analytical Layer Pills ----------
  const reportTop = reportEl?.querySelector('.report-top');
  let layerPillsEl = null;
  if (reportTop) {
    layerPillsEl = document.createElement('div');
    layerPillsEl.className = 'p6-layer-pills';
    layerPillsEl.setAttribute('role', 'group');
    layerPillsEl.setAttribute('aria-label', '3D analytical layer');
    const layers = ['Outcome', 'Sight lines', 'Forces & heat', 'Clean view'];
    layers.forEach((label, idx) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = label;
      b.dataset.layer = String(idx);
      b.setAttribute('aria-pressed', String(idx === 0));
      b.onclick = () => onLayerChange?.(idx);
      layerPillsEl.appendChild(b);
    });
    reportTop.appendChild(layerPillsEl);
  }

  // ---------- 3. Enhance Transport Tools with "Jump to PNR" button ----------
  const toolsEl = reportEl?.querySelector('.tools');
  let pnrJumpBtn = null;
  if (toolsEl) {
    pnrJumpBtn = document.createElement('button');
    pnrJumpBtn.id = 'p6PnrJump';
    pnrJumpBtn.type = 'button';
    pnrJumpBtn.className = 'p6-pnr-jump';
    pnrJumpBtn.textContent = 'Last clear brake';
    pnrJumpBtn.disabled = true;
    pnrJumpBtn.onclick = () => {
      const m = state.analysis?.markers?.find((x) => /latest/i.test(x.label || ''));
      if (m && Number.isFinite(m.t)) seekTime(m.t);
    };
    const cueBtn = $('cue');
    if (cueBtn && cueBtn.nextSibling) toolsEl.insertBefore(pnrJumpBtn, cueBtn.nextSibling);
    else toolsEl.appendChild(pnrJumpBtn);
  }

  // ---------- 4. Enhance #lab Telemetry Plot with Multi-Channel Canvas2D ----------
  const plotWrap = reportEl?.querySelector('#lab .plot');
  let teleCanvas = null;
  let teleTip = null;
  let teleHead = null;
  if (plotWrap) {
    plotWrap.classList.add('p6-tele-wrap');
    teleHead = document.createElement('div');
    teleHead.className = 'p6-tele-head';
    teleHead.innerHTML = `
      <div class="p6-tele-tabs" role="group" aria-label="Telemetry channel">
        <button type="button" data-ch="speed" aria-pressed="true">Speed &amp; Brake</button>
        <button type="button" data-ch="gap" aria-pressed="false">Gap &amp; TTC</button>
        <button type="button" data-ch="thermal" aria-pressed="false">Brake Heat</button>
      </div>
      <div class="p6-tele-legend">
        <span><i style="background:#72d7ff"></i>Original</span>
        <span><i style="background:#ffbe5c"></i>Experiment</span>
        <span><i style="background:#fff1cc"></i>Last clear brake</span>
      </div>
    `;
    plotWrap.parentNode.insertBefore(teleHead, plotWrap);
    teleCanvas = document.createElement('canvas');
    teleCanvas.id = 'p6TeleCanvas';
    teleTip = document.createElement('div');
    teleTip.id = 'p6TeleTip';
    teleTip.hidden = true;
    plotWrap.append(teleCanvas, teleTip);

    teleHead.querySelectorAll('[data-ch]').forEach((btn) => {
      btn.onclick = () => {
        state.teleMode = btn.dataset.ch;
        teleHead.querySelectorAll('[data-ch]').forEach((x) => x.setAttribute('aria-pressed', String(x === btn)));
        drawTelemetryNow();
      };
    });

    // Smooth scrubbing + hover inspection on telemetry plot
    let teleDrag = false;
    const scrubFromEvent = (e, doSeek) => {
      const rect = plotWrap.getBoundingClientRect();
      const maxT = Number($('timeline')?.max || 1);
      const frac = Math.max(0, Math.min(1, (e.clientX - rect.left - 38) / Math.max(20, rect.width - 48)));
      const t = frac * maxT;
      state.hoverT = t;
      if (doSeek) seekTime(t);
      drawTelemetryNow();
    };
    plotWrap.addEventListener('pointerdown', (e) => {
      teleDrag = true;
      plotWrap.setPointerCapture?.(e.pointerId);
      scrubFromEvent(e, true);
    });
    plotWrap.addEventListener('pointermove', (e) => {
      scrubFromEvent(e, teleDrag);
    });
    plotWrap.addEventListener('pointerup', () => { teleDrag = false; });
    plotWrap.addEventListener('pointerleave', () => {
      teleDrag = false;
      state.hoverT = null;
      if (teleTip) teleTip.hidden = true;
      drawTelemetryNow();
    });
  }

  // ---------- Helper: Safe seek & select wrappers ----------
  function seekTime(t) {
    if (window.whiteoutLab?.seek) window.whiteoutLab.seek(t);
    else if ($('timeline')) {
      $('timeline').value = t;
      $('timeline').dispatchEvent(new Event('input'));
    }
    onSeek?.(t);
  }

  function requestSelect(payload) {
    if (window.whiteoutLab?.select) {
      window.whiteoutLab.select(payload);
    }
  }

  // ---------- 5. Wire Drawer Controls ----------
  const q = (id) => drawer.querySelector('#' + id);
  const hmCanvas = q('p6Heatmap');
  const hmFrame = q('p6HmFrame');
  const hmTip = q('p6HmTip');
  const hmBar = q('p6HmBar');

  q('p6CloseBtn').onclick = () => {
    if (!$('lab').hidden) $('labBtn').click();
  };

  q('p6VerifyBtn').onclick = async () => {
    const btn = q('p6VerifyBtn');
    const note = q('p6VerifyNote');
    if (!window.whiteoutLab?.verify) return;
    btn.disabled = true;
    btn.textContent = 'Checking…';
    const res = await window.whiteoutLab.verify();
    btn.disabled = false;
    if (res) applyVerifyUI(res);
  };

  function applyVerifyUI(res) {
    const btn = q('p6VerifyBtn');
    const note = q('p6VerifyNote');
    state.verifyState = res;
    btn.classList.toggle('verified', !!res.ok);
    btn.classList.toggle('err', !res.ok);
    let label;
    if (!res.ok) {
      label = res.runtime === 'browser' ? 'Unavailable' : 'Mismatch';
    } else if (res.runtime === 'aws-lambda') {
      label = 'AWS Verified';
    } else if (res.runtime === 'sam-local') {
      label = 'SAM Verified';
    } else if (res.runtime === 'local-node') {
        label = 'Local verified';
    } else {
      label = 'Verified';
    }
    btn.textContent = label;
    note.hidden = false;
    note.classList.toggle('ok', !!res.ok);
    note.textContent = res.ok && res.runtime === 'local-node' ? 'Local Node matched all three outcomes.' : res.message || label;
  }

  // Keep one live set of controls, including keyboard and scrub handlers.
  const dock = reportEl.querySelector('.report-dock');
  const slot = q('p6MobileTeleSlot');
  const mobile = matchMedia('(max-width: 1020px)');
  const scrollPanel = drawer.querySelector('.p6-drawer-scroll');
  function highlightTab() {
    let tab = drawer.dataset.tab;
    if (!mobile.matches) {
      const top = scrollPanel.getBoundingClientRect().top;
      const remaining = scrollPanel.scrollHeight - scrollPanel.clientHeight - scrollPanel.scrollTop;
      tab = scrollPanel.scrollTop < 12 ? 'heatmap' : remaining < 3 ||
        q('p6Findings').getBoundingClientRect().top < top + 70 ? 'findings' :
        drawer.querySelector('.p6-tab-controls').getBoundingClientRect().top < top + 70 ? 'controls' : 'heatmap';
    }
    drawer.querySelectorAll('.p6-mobile-tabs button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.tab === tab)));
  }
  scrollPanel.addEventListener('scroll', highlightTab, {passive:true});
  function syncReplayDock() {
    const embedded = mobile.matches && state.open && drawer.dataset.tab === 'telemetry';
    if (embedded && dock.parentElement !== slot) slot.append(dock);
    if (!embedded && dock.parentElement === slot) reportEl.insertBefore(dock, drawer);
    slot.hidden = !embedded;
    highlightTab();
    if (embedded) drawTelemetryNow();
  }
  mobile.addEventListener('change', syncReplayDock);
  drawer.querySelectorAll('.p6-mobile-tabs button').forEach((btn) => {
    btn.onclick = () => {
      const tab = btn.dataset.tab;
      const section = drawer.querySelector('.p6-tab-' + tab);
      if (!mobile.matches) {
        const scroll = drawer.querySelector('.p6-drawer-scroll');
        scroll.scrollTo({top: tab === 'heatmap' ? 0 : section.getBoundingClientRect().top - scroll.getBoundingClientRect().top + scroll.scrollTop - 10,
          behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'});
        return;
      }
      drawer.dataset.tab = tab;
      drawer.querySelectorAll('.p6-mobile-tabs button').forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
      drawer.querySelector('.p6-drawer-scroll').scrollTop = 0;
      syncReplayDock();
      if (tab === 'heatmap') scheduleHeatmapDraw();
    };
  });

  // Entry Speed slider & numeric input
  const speedRange = q('p6SpeedRange');
  const speedNum = q('p6SpeedNum');
  const reactRange = q('p6ReactRange');
  const reactNum = q('p6ReactNum');

  let inputRaf = 0;
  function commitSpeed(val) {
    const clamped = Math.max(10, Math.min(150, Math.round(Number(val) || 40)));
    speedRange.value = clamped;
    speedNum.value = clamped;
    cancelAnimationFrame(inputRaf);
    inputRaf = requestAnimationFrame(() => requestSelect({ speed: clamped }));
  }

  function commitReaction(val) {
    const maxR = Number(reactRange.max) || 6;
    const clamped = Math.max(0, Math.min(maxR, Number(val) || 0));
    reactRange.value = clamped.toFixed(3);
    reactNum.value = clamped.toFixed(2);
    cancelAnimationFrame(inputRaf);
    inputRaf = requestAnimationFrame(() => requestSelect({ reaction: clamped }));
  }

  speedRange.oninput = () => commitSpeed(speedRange.value);
  speedNum.onchange = () => commitSpeed(speedNum.value);
  reactRange.oninput = () => commitReaction(reactRange.value);
  reactNum.onchange = () => commitReaction(reactNum.value);

  q('p6ClearToggle').onchange = (e) => requestSelect({ clear: e.target.checked });
  q('p6LightToggle').onchange = (e) => requestSelect({ light: e.target.checked });
  q('p6GearToggle').onchange = (e) => requestSelect({ gear: e.target.checked });
  q('p6CoastBtn').onclick = () => requestSelect({ brake: null });
  q('p6ResetBtn').onclick = () => {
    if (!state.options || !state.trace) return;
    requestSelect({
      speed: state.trace.summary.speed,
      clear: !!state.options.clear,
      light: !!state.options.light,
      gear: !!state.options.gear,
      brake: state.options.brake ?? null,
    });
  };

  function buildSpeedChips(origSpeed) {
    const box = q('p6SpeedChips');
    box.replaceChildren();
    const presets = [
      { label: '−20', v: Math.max(10, origSpeed - 20) },
      { label: '−10', v: Math.max(10, origSpeed - 10) },
      { label: `Orig (${origSpeed})`, v: origSpeed },
      { label: '+10', v: Math.min(150, origSpeed + 10) },
    ];
    for (const p of presets) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = p.label;
      b.dataset.speed = String(p.v);
      b.onclick = () => commitSpeed(p.v);
      box.appendChild(b);
    }
  }

  // ---------- 6. Interactive 2D Collision Severity Heatmap Rendering ----------
  const HM_PAD = { left: 42, right: 12, top: 14, bottom: 28 };
  let hmRaf = 0;

  function scheduleHeatmapDraw() {
    if (hmRaf) return;
    hmRaf = requestAnimationFrame(() => {
      hmRaf = 0;
      drawHeatmap();
    });
  }

  // Cached offscreen hatching pattern canvases
  function makeHatchPattern(ctx, bg, fg, angle = 45) {
    const c = document.createElement('canvas');
    c.width = 8;
    c.height = 8;
    const g = c.getContext('2d');
    g.fillStyle = bg;
    g.fillRect(0, 0, 8, 8);
    g.strokeStyle = fg;
    g.lineWidth = 1.4;
    g.beginPath();
    if (angle > 0) {
      g.moveTo(-2, 8); g.lineTo(8, -2);
      g.moveTo(0, 10); g.lineTo(10, 0);
    } else {
      g.moveTo(-2, 0); g.lineTo(8, 10);
      g.moveTo(0, -2); g.lineTo(10, 8);
    }
    g.stroke();
    return ctx.createPattern(c, 'repeat');
  }

  function hmPlotBox(W, H) {
    return {
      x: HM_PAD.left,
      y: HM_PAD.top,
      w: Math.max(40, W - HM_PAD.left - HM_PAD.right),
      h: Math.max(40, H - HM_PAD.top - HM_PAD.bottom),
    };
  }

  function drawHeatmap() {
    if (!hmCanvas || !hmFrame || drawer.hidden) return;
    const rect = hmFrame.getBoundingClientRect();
    const W = Math.round(rect.width);
    const H = Math.round(rect.height);
    if (W < 20 || H < 20) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (hmCanvas.width !== Math.round(W * dpr) || hmCanvas.height !== Math.round(H * dpr)) {
      hmCanvas.width = Math.round(W * dpr);
      hmCanvas.height = Math.round(H * dpr);
    }
    const ctx = hmCanvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Background
    ctx.fillStyle = '#060e16';
    ctx.fillRect(0, 0, W, H);

    const box = hmPlotBox(W, H);
    ctx.fillStyle = '#0a1622';
    ctx.fillRect(box.x, box.y, box.w, box.h);

    const grid = state.grid;
    if (!grid || !grid.speeds?.length || !grid.reactions?.length) {
      ctx.fillStyle = '#7b99ad';
      ctx.font = '600 11px ui-monospace, Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('Preparing 50×50 outcome matrix…', box.x + box.w * 0.5, box.y + box.h * 0.5);
      return;
    }

    const speeds = grid.speeds;
    const reactions = grid.reactions;
    const nx = speeds.length;
    const ny = reactions.length;
    const sMin = speeds[0];
    const sMax = speeds[nx - 1];
    const rMin = reactions[0];
    const rMax = reactions[ny - 1];
    const cellW = box.w / nx;
    const cellH = box.h / ny;

    const sx = sp => box.x + cellW / 2 + (sp - sMin) / (sMax - sMin) * (box.w - cellW);
    const sy = re => box.y + box.h - cellH / 2 - (re - rMin) / (rMax - rMin) * (box.h - cellH);

    const latePat = makeHatchPattern(ctx, '#682124', '#ffbe5c', -45);
    const unkPat = makeHatchPattern(ctx, '#16222d', '#3a4e5e', 45);

    // 1. Paint computed cells (Y=0 at bottom, ascending reaction upward)
    for (let xi = 0; xi < nx; xi++) {
      const col = state.columns[xi];
      if (!col) continue;
      const x0 = box.x + xi * cellW;
      const cw = Math.ceil(cellW + 0.5);
      for (let yi = 0; yi < ny; yi++) {
        const cell = col[yi];
        if (!cell) continue;
        const y0 = box.y + (ny - 1 - yi) * cellH;
        const ch = Math.ceil(cellH + 0.5);

        if (cell.state === 'clear') {
          const [r, g, b] = clearColor(cell.minimum);
          ctx.fillStyle = `rgb(${r},${g},${b})`;
          ctx.fillRect(x0, y0, cw, ch);
        } else if (cell.state === 'contact') {
          const norm = Math.min(1, Math.max(0, (cell.impact || 0) / 100));
          const [r, g, b] = lerpColor(HEATMAP_PALETTE, norm);
          ctx.fillStyle = `rgb(${r},${g},${b})`;
          ctx.fillRect(x0, y0, cw, ch);
        } else if (cell.state === 'late-contact') {
          ctx.fillStyle = latePat;
          ctx.fillRect(x0, y0, cw, ch);
        } else {
          ctx.fillStyle = unkPat;
          ctx.fillRect(x0, y0, cw, ch);
        }
      }
    }

    // 2. Discrete iso-severity contours (25, 50, 75 km/h) & Critical Avoidance Boundary
    // Strictly drawn along exact discrete cell edges — NEVER fabricated interpolation!
    const isHit = (c) => c && (c.state === 'contact' || c.state === 'late-contact');
    const isClr = (c) => c && c.state === 'clear';
    const isoLevels = [25, 50, 75];

    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.lineWidth = 0.85;
    ctx.beginPath();
    for (let xi = 0; xi < nx; xi++) {
      const col = state.columns[xi];
      const nextCol = state.columns[xi + 1];
      if (!col) continue;
      const x0 = box.x + xi * cellW;
      const x1 = x0 + cellW;
      for (let yi = 0; yi < ny; yi++) {
        const c0 = col[yi];
        if (!c0 || c0.state !== 'contact' || c0.impact == null) continue;
        const yBot = box.y + (ny - yi) * cellH;
        const yTop = yBot - cellH;
        // Upper neighbor (yi + 1)
        const cUp = col[yi + 1];
        if (cUp && cUp.state === 'contact' && cUp.impact != null) {
          for (const lv of isoLevels) {
            if ((c0.impact < lv && cUp.impact >= lv) || (c0.impact >= lv && cUp.impact < lv)) {
              ctx.moveTo(x0, yTop);
              ctx.lineTo(x1, yTop);
            }
          }
        }
        // Right neighbor (xi + 1)
        const cRt = nextCol?.[yi];
        if (cRt && cRt.state === 'contact' && cRt.impact != null) {
          for (const lv of isoLevels) {
            if ((c0.impact < lv && cRt.impact >= lv) || (c0.impact >= lv && cRt.impact < lv)) {
              ctx.moveTo(x1, yTop);
              ctx.lineTo(x1, yBot);
            }
          }
        }
      }
    }
    ctx.stroke();

    // Bold luminous Critical Boundary between Clear and Contact cells
    ctx.strokeStyle = '#fff5dc';
    ctx.lineWidth = 2.0;
    ctx.shadowColor = 'rgba(255, 232, 175, 0.75)';
    ctx.shadowBlur = 5;
    ctx.beginPath();
    for (let xi = 0; xi < nx; xi++) {
      const col = state.columns[xi];
      const nextCol = state.columns[xi + 1];
      if (!col) continue;
      const x0 = box.x + xi * cellW;
      const x1 = x0 + cellW;
      for (let yi = 0; yi < ny; yi++) {
        const c0 = col[yi];
        if (!c0) continue;
        const yBot = box.y + (ny - yi) * cellH;
        const yTop = yBot - cellH;
        const cUp = col[yi + 1];
        if ((isClr(c0) && isHit(cUp)) || (isHit(c0) && isClr(cUp))) {
          ctx.moveTo(x0, yTop);
          ctx.lineTo(x1, yTop);
        }
        const cRt = nextCol?.[yi];
        if ((isClr(c0) && isHit(cRt)) || (isHit(c0) && isClr(cRt))) {
          ctx.moveTo(x1, yTop);
          ctx.lineTo(x1, yBot);
        }
      }
    }
    ctx.stroke();
    ctx.restore();

    // 3. Subtle coordinate grid & axis labels
    ctx.strokeStyle = 'rgba(180, 214, 235, 0.14)';
    ctx.lineWidth = 1;
    ctx.strokeRect(box.x, box.y, box.w, box.h);

    ctx.fillStyle = '#9bb8cc';
    ctx.font = '600 9.5px ui-monospace, Consolas, monospace';

    // X-axis speed ticks (4-5 clean ticks)
    const xTicks = 5;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    for (let i = 0; i < xTicks; i++) {
      const sp = sMin + ((sMax - sMin) * i) / (xTicks - 1);
      const px = sx(sp);
      ctx.beginPath();
      ctx.moveTo(px, box.y + box.h);
      ctx.lineTo(px, box.y + box.h + 4);
      ctx.stroke();
      ctx.fillText(Math.round(sp) + '', px, box.y + box.h + 5);
    }
    ctx.fillStyle = '#7391a6';
    ctx.fillText('ENTRY SPEED (km/h)', box.x + box.w * 0.5, H - 11);

    // Y-axis reaction ticks
    const yTicks = 4;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#9bb8cc';
    for (let i = 0; i < yTicks; i++) {
      const re = rMin + ((rMax - rMin) * i) / (yTicks - 1);
      const py = sy(re);
      ctx.beginPath();
      ctx.moveTo(box.x - 4, py);
      ctx.lineTo(box.x, py);
      ctx.stroke();
      ctx.fillText(re.toFixed(1) + 's', box.x - 6, py);
    }

    // 4. Pinned Original Run Marker (Ice Cyan)
    if (state.trace) {
      const origSp = state.trace.summary.speed;
      const origCue = state.trace.summary.reveal?.t ?? null;
      const origBrake = state.options?.brake ?? null;
      const ox = Math.max(box.x + 4, Math.min(box.x + box.w - 4, sx(origSp)));
      ctx.save();
      if (origBrake != null && origCue != null && origBrake >= origCue && origBrake - origCue <= rMax) {
        const origReact = Math.max(0, origBrake - origCue);
        const oy = Math.max(box.y + 4, Math.min(box.y + box.h - 4, sy(origReact)));
        ctx.strokeStyle = 'rgba(114, 215, 255, 0.55)';
        ctx.setLineDash([3, 3]);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(ox, box.y + box.h);
        ctx.lineTo(ox, oy);
        ctx.lineTo(box.x, oy);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = '#07131d';
        ctx.strokeStyle = '#72d7ff';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(ox, oy, 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else {
        // No pedal applied: draw cyan dashed vertical guide + top chevron marker
        ctx.strokeStyle = 'rgba(114, 215, 255, 0.45)';
        ctx.setLineDash([3, 3]);
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(ox, box.y);
        ctx.lineTo(ox, box.y + box.h);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = '#72d7ff';
        ctx.beginPath();
        ctx.moveTo(ox, box.y + 2);
        ctx.lineTo(ox - 5, box.y + 10);
        ctx.lineTo(ox + 5, box.y + 10);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    // 5. Interactive Hypothetical Crosshair (Luminous Amber)
    if (state.selection && state.selection.speed >= sMin && state.selection.speed <= sMax &&
        (state.selection.reaction == null || (state.selection.reaction >= rMin && state.selection.reaction <= rMax))) {
      const hSp = state.selection.speed;
      const hRe = state.selection.reaction;
      const hx = Math.max(box.x + 2, Math.min(box.x + box.w - 2, sx(hSp)));
      const hy = hRe != null
        ? Math.max(box.y + 2, Math.min(box.y + box.h - 2, sy(hRe)))
        : box.y + 8;

      ctx.save();
      ctx.strokeStyle = 'rgba(255, 190, 92, 0.65)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(hx, box.y);
      ctx.lineTo(hx, box.y + box.h);
      if (hRe != null) {
        ctx.moveTo(box.x, hy);
        ctx.lineTo(box.x + box.w, hy);
      }
      ctx.stroke();

      // Target reticle rings
      ctx.shadowColor = 'rgba(255, 190, 92, 0.85)';
      ctx.shadowBlur = 10;
      ctx.fillStyle = '#ffbe5c';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(hx, hy, 5.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // 6. Subtle hover crosshair
    if (state.hmHover && !state.hmDragging) {
      const { xi, yi } = state.hmHover;
      const cx = box.x + (xi + 0.5) * cellW;
      const cy = box.y + (ny - 1 - yi + 0.5) * cellH;
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.lineWidth = 1;
      ctx.strokeRect(box.x + xi * cellW, box.y + (ny - 1 - yi) * cellH, cellW, cellH);
      ctx.restore();
    }
  }

  // ---------- Heatmap Pointer & Touch Interactions ----------
  function hmPointFromEvent(e) {
    if (!state.grid) return null;
    const rect = hmCanvas.getBoundingClientRect();
    const box = hmPlotBox(rect.width, rect.height);
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    const fx = Math.max(0, Math.min(1, (px - box.x) / box.w));
    const fy = Math.max(0, Math.min(1, 1 - (py - box.y) / box.h));
    const speeds = state.grid.speeds;
    const reactions = state.grid.reactions;
    const xi = Math.min(speeds.length - 1, Math.max(0, Math.floor(fx * speeds.length)));
    const yi = Math.min(reactions.length - 1, Math.max(0, Math.floor(fy * reactions.length)));
    return {
      xi,
      yi,
      speed: speeds[xi],
      reaction: reactions[yi],
      px,
      py,
      rect,
    };
  }

  function updateHmTooltip(pt) {
    if (!pt || !hmTip) {
      if (hmTip) hmTip.hidden = true;
      return;
    }
    const cell = state.columns[pt.xi]?.[pt.yi];
    const stateLabel = cell ? describeMetrics(cell) : 'Computing…';
    const color = !cell ? '#a3bfcf'
      : cell.state === 'clear' ? '#5ce6cf'
      : cell.state === 'late-contact' ? '#ffbe5c'
      : cell.state === 'contact' ? '#ff8a78' : '#b7cad6';

    hmTip.hidden = false;
    hmTip.innerHTML = `
      <div class="tip-state" style="color:${color}">${stateLabel}</div>
      <div class="tip-row"><span>Speed</span><span>${pt.speed} km/h</span></div>
      <div class="tip-row"><span>Delay</span><span>+${pt.reaction.toFixed(2)} s</span></div>
      ${cell?.stopDistance != null ? `<div class="tip-row"><span>Stop</span><span>${cell.stopDistance.toFixed(1)} m</span></div>` : ''}
    `;
    const tipW = 158;
    const left = pt.px > pt.rect.width * 0.56 ? Math.max(6, pt.px - tipW - 12) : Math.min(pt.rect.width - tipW - 6, pt.px + 14);
    const top = Math.max(6, Math.min(pt.rect.height - 76, pt.py - 28));
    hmTip.style.left = left + 'px';
    hmTip.style.top = top + 'px';
  }

  let dragSelectRaf = 0;
  function selectFromHeatmap(pt) {
    if (!pt) return;
    cancelAnimationFrame(dragSelectRaf);
    dragSelectRaf = requestAnimationFrame(() => {
      requestSelect({ speed: pt.speed, reaction: pt.reaction });
    });
  }

  hmCanvas.addEventListener('pointerdown', (e) => {
    const pt = hmPointFromEvent(e);
    if (!pt) return;
    state.hmDragging = true;
    state.hmHover = pt;
    hmCanvas.setPointerCapture?.(e.pointerId);
    updateHmTooltip(pt);
    selectFromHeatmap(pt);
    scheduleHeatmapDraw();
  });

  hmCanvas.addEventListener('pointermove', (e) => {
    const pt = hmPointFromEvent(e);
    if (!pt) return;
    state.hmHover = pt;
    updateHmTooltip(pt);
    if (state.hmDragging) selectFromHeatmap(pt);
    scheduleHeatmapDraw();
  });

  for (const ev of ['pointerup', 'pointercancel']) {
    hmCanvas.addEventListener(ev, () => {
      state.hmDragging = false;
      scheduleHeatmapDraw();
    });
  }

  hmCanvas.addEventListener('pointerleave', () => {
    if (!state.hmDragging) {
      state.hmHover = null;
      if (hmTip) hmTip.hidden = true;
      scheduleHeatmapDraw();
    }
  });

  // ---------- 7. Synchronized Multi-Channel Telemetry Canvas ----------
  function frameLeadGap(fr, road, opt) {
    if (!fr || !road || !opt) return null;
    const specs = road.traffic[opt.variant] || [];
    const vw = vehicles[opt.vehicle][10];
    let best = null;
    for (let i = 0; i < fr.cars.length; i++) {
      const r = fr.cars[i];
      const sp = specs[i];
      if (!r || !sp) continue;
      const rw = vehicles[sp.type][10];
      const rl = vehicles[sp.type][9];
      if (Math.abs(r.x - road.lane) < (rw + vw) * 0.5 && r.s - fr.s >= -rl) {
        const d = Math.max(0, r.s - fr.s);
        if (best == null || d < best) best = d;
      }
    }
    return best;
  }

  let lastDraw;
  function drawTelemetryNow(currentClock) {
    if (!teleCanvas || !plotWrap || $('lab')?.hidden) return;
    const orig = state.trace;
    const alt = state.selection?.result;
    if (!orig) return;
    if (currentClock != null && lastDraw === currentClock) return;
    lastDraw = currentClock;

    const rect = plotWrap.getBoundingClientRect();
    const W = Math.round(rect.width);
    const H = Math.round(rect.height);
    if (W < 40 || H < 20) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (teleCanvas.width !== Math.round(W * dpr) || teleCanvas.height !== Math.round(H * dpr)) {
      teleCanvas.width = Math.round(W * dpr);
      teleCanvas.height = Math.round(H * dpr);
    }
    const ctx = teleCanvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    ctx.fillStyle = '#060f17';
    ctx.fillRect(0, 0, W, H);

    const endT = Math.max(orig.summary.end, alt?.summary?.end || 0, 0.25);
    const padL = 38;
    const padR = 10;
    const padT = 16;
    const padB = 8;
    const plotW = Math.max(20, W - padL - padR);
    const plotH = Math.max(20, H - padT - padB);
    const tx = (t) => padL + (Math.max(0, Math.min(endT, t)) / endT) * plotW;

    // Grid lines
    ctx.strokeStyle = 'rgba(130, 175, 200, 0.12)';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 3; i++) {
      const y = padT + (plotH * i) / 3;
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(W - padR, y);
      ctx.stroke();
    }

    const mode = state.teleMode;
    const allTraces = alt ? [orig, alt] : [orig];

    if (mode === 'speed') {
      const speedH = plotH * 0.66;
      const brakeTop = padT + speedH + 5;
      const brakeH = Math.max(12, plotH - speedH - 5);
      const maxKmh = Math.max(40, ...allTraces.flatMap((tr) => tr.frames.map((f) => f.v * 3.6)));

      // Y labels
      ctx.fillStyle = '#6f8ea3';
      ctx.font = '600 9px ui-monospace, Consolas, monospace';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(Math.round(maxKmh) + '', padL - 5, padT + 4);
      ctx.fillText('0', padL - 5, padT + speedH);
      ctx.fillText('BRK', padL - 5, brakeTop + brakeH * 0.5);

      // Separator between Speed & Brake band
      ctx.strokeStyle = 'rgba(142, 179, 204, 0.18)';
      ctx.beginPath();
      ctx.moveTo(padL, brakeTop - 2);
      ctx.lineTo(W - padR, brakeTop - 2);
      ctx.stroke();

      // Draw Brake Pressure filled area ("mountain" trace)
      const drawBrakeArea = (tr, fill, stroke) => {
        if (!tr?.frames?.length) return;
        ctx.beginPath();
        ctx.moveTo(tx(tr.frames[0].t), brakeTop + brakeH);
        for (const f of tr.frames) {
          ctx.lineTo(tx(f.t), brakeTop + brakeH * (1 - Math.min(1, f.p || 0)));
        }
        ctx.lineTo(tx(tr.frames.at(-1).t), brakeTop + brakeH);
        ctx.closePath();
        ctx.fillStyle = fill;
        ctx.fill();
        ctx.strokeStyle = stroke;
        ctx.lineWidth = 1.25;
        ctx.stroke();
      };
      drawBrakeArea(orig, 'rgba(114, 215, 255, 0.18)', 'rgba(114, 215, 255, 0.65)');
      if (alt) drawBrakeArea(alt, 'rgba(255, 190, 92, 0.24)', 'rgba(255, 190, 92, 0.85)');

      // Draw Speed traces + held tail if unequal duration
      const drawSpeedLine = (tr, color, isOrig) => {
        if (!tr?.frames?.length) return;
        ctx.save();
        ctx.strokeStyle = color;
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        tr.frames.forEach((f, i) => {
          const x = tx(f.t);
          const y = padT + speedH * (1 - (f.v * 3.6) / maxKmh);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        });
        ctx.stroke();

        // Dotted held tail when this trace ends earlier than endT (e.g. Yamuna 6.300s vs 8.125s)
        const last = tr.frames.at(-1);
        if (last.t < endT - 0.02) {
          const ly = padT + speedH * (1 - (last.v * 3.6) / maxKmh);
          ctx.setLineDash([3, 3]);
          ctx.strokeStyle = isOrig && tr.summary.hit ? 'rgba(255, 110, 89, 0.55)' : 'rgba(255, 255, 255, 0.28)';
          ctx.lineWidth = 1.25;
          ctx.beginPath();
          ctx.moveTo(tx(last.t), ly);
          ctx.lineTo(tx(endT), ly);
          ctx.stroke();
          ctx.setLineDash([]);
        }
        // Terminal endpoint dot
        const lx = tx(last.t);
        const ly = padT + speedH * (1 - (last.v * 3.6) / maxKmh);
        ctx.fillStyle = tr.summary.hit ? '#ff6e59' : tr.summary.unresolved || !(tr.summary.passed || tr.summary.stopped) ? '#a3bfcf' : '#5ce6cf';
        ctx.beginPath();
        ctx.arc(lx, ly, 3.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      };
      drawSpeedLine(orig, '#72d7ff', true);
      if (alt) drawSpeedLine(alt, '#ffbe5c', false);
    } else if (mode === 'gap') {
      const origGaps = orig.frames.map((f) => ({ t: f.t, g: frameLeadGap(f, state.road, state.options) }));
      const altGaps = alt ? alt.frames.map((f) => ({ t: f.t, g: frameLeadGap(f, state.road, state.options) })) : [];
      const vals = [...origGaps, ...altGaps].map((x) => x.g).filter((x) => x != null);
      const maxGap = Math.max(25, ...vals);

      ctx.fillStyle = '#6f8ea3';
      ctx.font = '600 9px ui-monospace, Consolas, monospace';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(Math.round(maxGap) + 'm', padL - 5, padT + 4);
      ctx.fillText('0m', padL - 5, padT + plotH);

      const drawGap = (pts, color) => {
        ctx.strokeStyle = color;
        ctx.lineWidth = 2;
        ctx.beginPath();
        let started = false;
        for (const p of pts) {
          if (p.g == null) { started = false; continue; }
          const x = tx(p.t);
          const y = padT + plotH * (1 - p.g / maxGap);
          if (!started) { ctx.moveTo(x, y); started = true; }
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      };
      drawGap(origGaps, '#72d7ff');
      if (altGaps.length) drawGap(altGaps, '#ffbe5c');
    } else {
      const maxTemp = Math.max(320, ...allTraces.flatMap((tr) => tr.frames.map((f) => f.temp || 28)));
      const fadeY = padT + plotH * (1 - 260 / maxTemp);
      ctx.strokeStyle = 'rgba(255, 110, 89, 0.52)';
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(padL, fadeY);
      ctx.lineTo(W - padR, fadeY);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = '#ff998a';
      ctx.font = '600 9px ui-monospace, Consolas, monospace';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'bottom';
      ctx.fillText('260°C FADE', padL + 4, fadeY - 2);

      ctx.fillStyle = '#6f8ea3';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(Math.round(maxTemp) + '°', padL - 5, padT + 4);
      ctx.fillText('0°', padL - 5, padT + plotH);

      const drawTemp = (tr, color) => {
        ctx.strokeStyle = color;
        ctx.lineWidth = 2;
        ctx.beginPath();
        tr.frames.forEach((f, i) => {
          const x = tx(f.t);
          const y = padT + plotH * (1 - (f.temp || 28) / maxTemp);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        });
        ctx.stroke();
      };
      drawTemp(orig, '#72d7ff');
      if (alt) drawTemp(alt, '#ffbe5c');
    }

    // Event markers along top axis with anti-overlap spacing
    const markers = [];
    if (orig.summary.reveal) markers.push({ t: orig.summary.reveal.t, label: 'CUE', color: '#9edbff' });
    if (alt?.summary.reveal && alt.summary.reveal.t !== orig.summary.reveal?.t)
      markers.push({ t: alt.summary.reveal.t, label: 'ALT CUE', color: '#ffbe5c' });
    if (alt?.summary.hit) markers.push({ t: alt.summary.end, label: 'ALT HIT', color: '#ff9c66' });
    if (orig.summary.stopped) markers.push({ t: orig.summary.end, label: 'STOP', color: '#9edbff' });
    if (state.options?.brake != null) markers.push({ t: state.options.brake, label: 'ORIG PEDAL', color: '#72d7ff' });
    if (state.selection?.brake != null) markers.push({ t: state.selection.brake, label: 'ALT PEDAL', color: '#ffbe5c' });
    if (alt?.summary?.pressureTime != null) markers.push({ t: alt.summary.pressureTime, label: 'PRESS', color: '#ffd996' });
    const pnrM = state.analysis?.markers?.find((m) => /latest/i.test(m.label || ''));
    if (pnrM && Number.isFinite(pnrM.t)) markers.push({ t: pnrM.t, label: 'LAST CLEAR', color: '#fff1cc' });
    if (orig.summary.hit) markers.push({ t: orig.summary.end, label: 'HIT', color: '#ff6e59' });
    if (alt?.summary?.stopTime != null) {
      markers.push({ t: alt.summary.stopTime, label: alt.summary.hit ? 'STOP→HIT' : 'STOP', color: alt.summary.hit ? '#ff9c66' : '#5ce6cf' });
    } else if (alt?.summary?.stopped && !alt.summary.hit) {
      markers.push({ t: alt.summary.end, label: 'STOP', color: '#5ce6cf' });
    }

    markers.sort((a, b) => a.t - b.t);
    let lastLabelRight = -100;
    ctx.font = '700 8.5px ui-monospace, Consolas, monospace';
    ctx.textBaseline = 'middle';
    for (const m of markers) {
      if (m.t > endT) continue;
      const mx = tx(m.t);
      ctx.save();
      ctx.strokeStyle = m.color;
      ctx.globalAlpha = 0.72;
      ctx.lineWidth = 1.1;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(mx, padT);
      ctx.lineTo(mx, H - padB);
      ctx.stroke();
      ctx.setLineDash([]);

      const tw = ctx.measureText(m.label).width + 6;
      const lx = Math.max(padL, Math.min(W - padR - tw, mx - tw * 0.5));
      if (lx >= lastLabelRight + 3) {
        ctx.globalAlpha = 0.94;
        ctx.fillStyle = 'rgba(7, 16, 24, 0.9)';
        ctx.fillRect(lx, 2, tw, 12);
        ctx.fillStyle = m.color;
        ctx.textAlign = 'center';
        ctx.fillText(m.label, lx + tw * 0.5, 8.5);
        lastLabelRight = lx + tw;
      }
      ctx.restore();
    }

    // Playhead vertical line
    const playT = currentClock ?? Number($('timeline')?.value || 0);
    const px = tx(playT);
    ctx.save();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.5;
    ctx.shadowColor = 'rgba(255,255,255,0.7)';
    ctx.shadowBlur = 5;
    ctx.beginPath();
    ctx.moveTo(px, padT);
    ctx.lineTo(px, H - padB);
    ctx.stroke();
    ctx.restore();

    // Hover crosshair & live comparison readout
    if (state.hoverT != null && teleTip) {
      const hx = tx(state.hoverT);
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(hx, padT);
      ctx.lineTo(hx, H - padB);
      ctx.stroke();
      ctx.restore();

      const fo = window.sample ? window.sample(orig, state.hoverT) : null;
      const fa = alt && window.sample ? window.sample(alt, state.hoverT) : null;
      if (fo) {
        teleTip.hidden = false;
        const reading = f => mode === 'gap'
          ? fmt(frameLeadGap(f, state.road, state.options), 1, ' m') + ' · TTC ' + fmt(f.ttc, 2, ' s')
          : mode === 'thermal' ? Math.round(f.temp) + '°C' : (f.v * 3.6).toFixed(1) + ' km/h';
        const oStr = reading(fo);
        const aStr = fa ? reading(fa) : '—';
        teleTip.textContent = `t=${state.hoverT.toFixed(2)}s · Orig ${oStr} · Alt ${aStr}`;
      }
    }
  }

  // ---------- 8. Update PNR Hero Card, Findings & Controls from Bridge Events ----------
  function renderPNRCard() {
    const a = state.analysis;
    const card = q('p6PnrCard');
    const badge = q('p6PnrBadge');
    const head = q('p6PnrHeadline');
    const sub = q('p6PnrSub');
    const actBox = q('p6PnrActions');
    actBox.replaceChildren();
    actBox.hidden = true;
    q('p6Resolution').hidden = true;
    sub.removeAttribute('title');
    q('p6MobilePnr').hidden = true;
    if (!a) {
      card.dataset.status = 'pending';
      badge.className = 'p6-pnr-badge neutral';
      badge.textContent = 'Scanning…';
      head.textContent = 'Computing critical braking boundary…';
      sub.textContent = 'Evaluating 120 Hz corridor solver in background worker.';
      if (pnrJumpBtn) pnrJumpBtn.disabled = true;
      return;
    }

    card.dataset.status = a.status;
    const pnrM = a.markers?.find((m) => /latest/i.test(m.label || ''));
    const multi = (a.intervals?.length || 0) > 1;
    const resMs = a.resolution ? (a.resolution * 1000).toFixed(2) : '8.33';
    const mobPnr = q('p6MobilePnr');

    if (a.status === 'unavailable') {
      badge.textContent = 'Unavailable';
      head.textContent = 'Boundary worker unavailable';
      sub.textContent = 'Try individual experiments below.';
      if (mobPnr) mobPnr.hidden = true;
      if (pnrJumpBtn) pnrJumpBtn.disabled = true;
    } else if (a.status === 'window') {
      const missed = a.margin != null ? a.margin < 0 : state.trace?.summary?.hit;
      badge.className = 'p6-pnr-badge ' + (missed ? 'hit' : 'clear');
      badge.textContent = multi ? `${a.intervals.length} Feasible Windows` : missed ? 'Window Missed' : 'Window Available';
      head.innerHTML = `<strong>${a.latest.toFixed(3)} s</strong><span>${a.window.toFixed(3)} s after the first cue</span>`;
      const parts = [];
      if (pnrM?.s != null) parts.push(`${pnrM.s.toFixed(1)} m from start`);
      if (a.margin != null) {
        const verb = a.margin >= 0 ? 'Margin +' : 'Missed by ';
        parts.push(`${verb}${Math.abs(a.margin).toFixed(2)} s` + (a.metres != null ? ` (${Math.abs(a.metres).toFixed(1)} m)` : ''));
      } else if (state.options?.brake == null) {
        parts.push('No recorded braking');
      }
      sub.textContent = parts.join(' · ');
      sub.title = `Model sampled every ${resMs} ms. Narrower windows may be missed.`;
      q('p6Resolution').hidden = false;
      q('p6Resolution').textContent = `Model steps of ${resMs} ms may miss shorter braking windows.`;
      if (mobPnr) {
        mobPnr.hidden = false;
        mobPnr.textContent = `Last clear brake · ${a.latest.toFixed(3)} s · +${a.window.toFixed(3)} s from cue`;
      }
      if (pnrJumpBtn) pnrJumpBtn.disabled = !pnrM;
      // One-click "Knife-Edge" buttons for latest feasible window(s): Latest clear tick vs +1 tick (8.33 ms later)
      if (state.trace && state.options) {
        actBox.hidden = false;
        const basePayload = {
          speed: state.trace.summary.speed,
          clear: !!state.options.clear,
          light: !!state.options.light,
          gear: !!state.options.gear,
        };
        const spans = a.intervals?.length ? a.intervals : [{ end: a.latest }];
        spans.forEach((span, idx) => {
          const tEnd = span.end;
          const btnEdge = document.createElement('button');
          btnEdge.type = 'button';
          btnEdge.innerHTML = `<b>Brake at ${tEnd.toFixed(3)} s</b><span>Last clear sample</span>`;
          btnEdge.onclick = () => {
            requestSelect({ ...basePayload, brake: tEnd });
            seekTime(tEnd);
          };
          const btnNext = document.createElement('button');
          btnNext.type = 'button';
          btnNext.innerHTML = `<b>Brake 8.33 ms later</b><span>${(tEnd + 1 / 120).toFixed(3)} s from start</span>`;
          for (const [button, time] of [[btnEdge, tEnd], [btnNext, tEnd + 1 / 120]]) {
            button.dataset.brake = time;
            button.title = 'Set the brake time and restore the recorded driving conditions';
          }
          btnNext.onclick = () => {
            const tNext = tEnd + 1 / 120;
            requestSelect({ ...basePayload, brake: tNext });
            seekTime(tNext);
          };
          actBox.append(btnEdge, btnNext);
        });
      }
    } else if (a.status === 'none-found') {
      badge.className = 'p6-pnr-badge hit';
      badge.textContent = 'No clear sample';
      head.textContent = 'Contact at every tested delay after the cue';
      sub.textContent = `At ${state.trace?.summary?.speed ?? '—'} km/h under these conditions (${resMs} ms spacing · model estimate). Drag left on the map to lower entry speed.`;
      if (mobPnr) { mobPnr.hidden = false; mobPnr.textContent = `No clear sample after cue @ ${state.trace?.summary?.speed ?? '—'} km/h`; }
      if (pnrJumpBtn) pnrJumpBtn.disabled = true;
    } else if (a.status === 'unnecessary') {
      badge.className = 'p6-pnr-badge clear';
      badge.textContent = 'Clears Without Braking';
      head.textContent = 'Coasting clears the corridor';
      sub.textContent = 'No emergency braking was required under original entry settings.';
      if (mobPnr) { mobPnr.hidden = false; mobPnr.textContent = 'Coasting clears corridor'; }
      if (pnrJumpBtn) pnrJumpBtn.disabled = true;
    } else if (a.status === 'no-cue') {
      badge.className = 'p6-pnr-badge neutral';
      badge.textContent = 'No Detectable Cue';
      head.textContent = 'No hazard cue triggered in coasting run';
      sub.textContent = 'Reaction delay from cue is undefined when no visible hazard cue occurs.';
      if (mobPnr) { mobPnr.hidden = false; mobPnr.textContent = 'No detectable hazard cue'; }
      if (pnrJumpBtn) pnrJumpBtn.disabled = true;
    } else {
      badge.className = 'p6-pnr-badge neutral';
      badge.textContent = 'Indeterminate';
      head.textContent = 'Outcome unresolved within trace limit';
      sub.textContent = 'Oncoming traffic or motion remained unresolved at the simulation boundary. Safety cannot be established.';
      if (mobPnr) { mobPnr.hidden = false; mobPnr.textContent = 'Outcome indeterminate'; }
      if (pnrJumpBtn) pnrJumpBtn.disabled = true;
    }
  }

  function renderCompareBoxes() {
    const experiment = state.selection;
    const original = state.options;
    const same = experiment && experiment.speed === state.trace.summary.speed &&
      ['gear','light','clear'].every(k => experiment[k] === !!original[k]);
    q('p6PnrActions').querySelectorAll('button').forEach(button => {
      button.setAttribute('aria-pressed', String(!!same && experiment.brake === Number(button.dataset.brake)));
    });
    const tSum = state.trace?.summary;
    const sel = state.selection;
    if (tSum) {
      q('p6OrigOut').textContent = describeMetrics(null, tSum);
      q('p6OrigOut').style.color = tSum.hit ? '#ff8a78' : '#72d7ff';
      const origDelay = state.options?.brake != null && tSum.reveal && state.options.brake >= tSum.reveal.t
        ? `+${Math.max(0, state.options.brake - tSum.reveal.t).toFixed(2)}s delay`
        : state.options?.brake != null ? `Pedal ${state.options.brake.toFixed(2)}s` : 'No pedal';
      q('p6OrigSub').textContent = `${tSum.speed} km/h · ${origDelay} · ${tSum.distance.toFixed(1)} m`;
    }
    if (sel) {
      q('p6HypOut').textContent = describeMetrics(sel.metrics, sel.result?.summary);
      q('p6HypOut').style.color = sel.metrics?.state === 'clear' ? '#5ce6cf'
        : sel.metrics?.state === 'contact' || sel.metrics?.state === 'late-contact' ? '#ff9d82' : '#ffbe5c';
      const delayTxt = sel.metrics?.state === 'no-cue' ? 'No cue'
        : sel.brake == null ? 'Coasting'
        : sel.reaction < 0 ? 'Early pedal' : sel.reaction != null ? `+${sel.reaction.toFixed(3)}s`
        : `${sel.brake.toFixed(2)}s`;
      const stopTxt = sel.result?.summary ? `${sel.result.summary.distance.toFixed(1)} m` : '';
      q('p6HypSub').textContent = `${Math.round(sel.speed)} km/h · ${delayTxt}${stopTxt ? ' · ' + stopTxt : ''}`;
      const readout = q('p6MapReadout');
      readout.firstElementChild.textContent = sel.speed + ' km/h · ' + delayTxt;
      readout.lastElementChild.textContent = q('p6HypOut').textContent;
      readout.lastElementChild.style.color = q('p6HypOut').style.color;
    }
  }

  function renderFindings() {
    const box = q('p6Findings');
    box.replaceChildren();
    const list = [];

    // Dynamic delta finding comparing current hypothetical vs recorded run
    if (state.trace && state.selection?.metrics) {
      const oSum = state.trace.summary;
      const m = state.selection.metrics;
      const hSum = state.selection.result?.summary;
      if (oSum.hit && m.state === 'clear') {
        const sel = state.selection;
        const conditions = [sel.speed + ' km/h', sel.brake == null ? 'no pedal' : 'pedal at ' + sel.brake.toFixed(3) + ' s'];
        if (sel.clear !== !!state.options.clear) conditions.push(sel.clear ? 'improved sight and grip' : 'original weather');
        if (sel.light) conditions.push('empty payload');
        if (sel.gear) conditions.push('engine braking');
        list.push({
          tag: 'OUTCOME FLIPPED',
          text: `Recorded impact ${oSum.impact.toFixed(1)} km/h. Experiment at ${conditions.join(', ')} → ${fmtGap(m.minimum)}.`,
          layer: 0,
          target: 'altEnd',
        });
      } else if (oSum.hit && m.state === 'contact' && hSum) {
        const dImp = hSum.impact - oSum.impact;
        if (Math.abs(dImp) >= 1) {
          list.push({
            tag: 'SEVERITY SHIFT',
            text: `Relative impact speed ${dImp > 0 ? 'rises' : 'falls'} from ${oSum.impact.toFixed(1)} to ${hSum.impact.toFixed(1)} km/h.`,
            layer: 0,
            target: 'end',
          });
        }
      }
    }

    if (state.analysis?.findings?.length) {
      for (const fText of state.analysis.findings) {
        const meta = classifyFinding(fText);
        list.push({ tag: meta.tag, text: fText, layer: meta.layer, target: meta.target });
      }
    }

    if (!list.length) {
      const p = document.createElement('div');
      p.className = 'p6-ctrl-hint';
      p.textContent = 'Evaluating scenario findings…';
      box.appendChild(p);
      return;
    }

    list.forEach((item, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'p6-finding' + (idx === state.activeFindingIdx ? ' active' : '');
      btn.innerHTML = `<span class="p6-finding-tag">${item.tag}</span><span class="p6-finding-body">${item.text}</span>`;
      btn.onclick = () => {
        state.activeFindingIdx = idx;
        box.querySelectorAll('.p6-finding').forEach((el, j) => el.classList.toggle('active', j === idx));
        onLayerChange?.(item.layer);
        if (item.target === 'cue' && state.trace?.summary?.reveal) {
          seekTime(state.trace.summary.reveal.t);
        } else if (item.target === 'pnr') {
          const pnrM = state.analysis?.markers?.find((x) => /latest/i.test(x.label || ''));
          seekTime(pnrM?.t ?? state.trace?.summary?.reveal?.t ?? 0);
        } else if (item.target === 'altEnd' && state.selection?.result?.summary) {
          seekTime(state.selection.result.summary.end);
        } else if (item.target === 'peakTemp' && state.trace?.frames?.length) {
          let bestF = state.trace.frames[0];
          for (const fr of state.trace.frames) if ((fr.temp || 0) > (bestF.temp || 0)) bestF = fr;
          state.teleMode = 'thermal';
          teleHead?.querySelectorAll('[data-ch]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.ch === 'thermal')));
          seekTime(bestF.t);
        } else if (state.trace?.summary) {
          seekTime(state.trace.summary.end);
        }
        onCameraFocus?.(item.target);
        drawTelemetryNow();
      };
      box.appendChild(btn);
    });
  }

  function syncControlsFromSelection(sel) {
    if (!sel) return;
    const sp = Number(sel.speed);
    if (sp < Number(speedRange.min)) speedRange.min = Math.max(10, Math.floor(sp));
    if (sp > Number(speedRange.max)) speedRange.max = Math.min(150, Math.ceil(sp));
    speedRange.value = Math.round(sp);
    speedNum.value = Math.round(sp);
    q('p6SpeedChips').querySelectorAll('button').forEach((b) => {
      b.setAttribute('aria-pressed', String(Math.abs(Number(b.dataset.speed) - sp) < 0.5));
    });

    const hasCue = sel.metrics?.state !== 'no-cue' && sel.metrics?.cue != null;
    reactRange.disabled = !hasCue;
    reactNum.disabled = !hasCue;
    if (hasCue && sel.reaction != null && sel.reaction >= 0) {
      if (sel.reaction > Number(reactRange.max)) reactRange.max = Math.ceil(sel.reaction * 2) / 2;
      reactRange.value = sel.reaction;
      reactNum.value = Number(sel.reaction.toFixed(4));
      if (sel.metrics?.reactionDistance != null) {
        q('p6ReactHint').textContent = `${sel.metrics.reactionDistance.toFixed(1)} m travelled after cue before pedal (brake @ ${sel.brake.toFixed(2)} s).`;
      } else {
        q('p6ReactHint').textContent = 'Trace ended before pedal was applied at this delay.';
      }
    } else if (!hasCue) {
      q('p6ReactHint').textContent = 'No detectable hazard cue at this entry speed — delay after cue is undefined.';
    } else {
      q('p6ReactHint').textContent = sel.brake == null ? 'Coasting (no emergency brake applied).' : `Early pedal @ ${sel.brake.toFixed(2)} s (${Math.abs(sel.reaction || 0).toFixed(2)} s before cue).`;
    }

    if (typeof sel.clear === 'boolean') q('p6ClearToggle').checked = sel.clear;
    if (typeof sel.light === 'boolean') q('p6LightToggle').checked = sel.light;
    if (typeof sel.gear === 'boolean') q('p6GearToggle').checked = sel.gear;

    // Subtle boundary crossing audio tick if sound is enabled
    const side = sel.metrics?.state === 'clear' ? 'clear' : sel.metrics?.state === 'contact' || sel.metrics?.state === 'late-contact' ? 'hit' : null;
    if (state.lastBoundarySide && side && side !== state.lastBoundarySide) {
      onSoundTick?.(side);
    }
    state.lastBoundarySide = side;

    // Live plain-language explanation synchronized with current Brake Lab experiment
    const card = q('p6StoryCard');
    if (card && window.DriveStory?.explainExperiment && state.road && state.trace?.summary) {
      const ex = window.DriveStory.explainExperiment(state.road, state.path, state.options, state.trace.summary, sel);
      if (ex) {
        card.dataset.tone = ex.tone || 'neutral';
        q('p6StoryKind').textContent = ex.kind;
        q('p6StorySetup').textContent = ex.setup;
        q('p6StoryVerdict').textContent = ex.verdict;
        const noteEl = q('p6StoryNote');
        noteEl.textContent = ex.note || '';
        noteEl.hidden = !ex.note;
      }
    }
  }

  // ---------- 9. Listen to Codex's `whiteout:lab` Bridge Events ----------
  window.addEventListener('whiteout:lab', (ev) => {
    const d = ev.detail || {};
    if (d.type === 'open') {
      state.open = true;
      state.road = d.road;
      state.path = d.path;
      state.options = d.options;
      state.trace = d.trace;
      state.selection = null;
      state.verifyState = null;
      state.activeFindingIdx = -1;
      state.lastBoundarySide = null;
      // Preserve pre-computed analysis if it matches this exact run
      document.body.classList.add('p6-lab-open');
      drawer.hidden = false;
      drawer.dataset.tab = 'heatmap';
      drawer.querySelector('.p6-drawer-scroll').scrollTop = 0;
      drawer.querySelectorAll('.p6-mobile-tabs button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.tab === 'heatmap')));
      q('p6RoadLabel').textContent = `${d.road.name} · ${$('vehicle').selectedOptions[0].text}`;
      q('p6VerifyBtn').className = 'p6-verify-btn';
      q('p6VerifyBtn').textContent = 'Verify';
      q('p6VerifyNote').hidden = true;

      const origSp = d.trace?.summary?.speed || 50;
      speedRange.min = Math.max(10, origSp - 30);
      speedRange.max = Math.min(150, origSp + 20);
      buildSpeedChips(origSp);
      renderPNRCard();
      renderCompareBoxes();
      renderFindings();
      scheduleHeatmapDraw();
      drawTelemetryNow();
    } else if (d.type === 'selection') {
      state.selection = d;
      // Invalidate verification status whenever counterfactual selection changes
      state.verifyState = null;
      q('p6VerifyBtn').className = 'p6-verify-btn';
      q('p6VerifyBtn').textContent = 'Verify';
      q('p6VerifyNote').hidden = true;
      syncControlsFromSelection(d);
      renderCompareBoxes();
      renderFindings();
      scheduleHeatmapDraw();
      drawTelemetryNow();
    } else if (d.type === 'boundary') {
      state.analysis = d.analysis;
      renderPNRCard();
      renderFindings();
      drawTelemetryNow();
    } else if (d.type === 'grid') {
      state.grid = { speeds: d.speeds, reactions: d.reactions };
      state.columns = new Array(d.speeds.length);
      state.receivedCols = 0;
      if (d.speeds.length) {
        speedRange.min = Math.round(d.speeds[0]);
        speedRange.max = Math.round(d.speeds.at(-1));
      }
      if (d.reactions.length) {
        reactRange.min = 0;
        reactRange.max = d.reactions.at(-1);
      }
      if (state.selection) syncControlsFromSelection(state.selection);
      if (hmBar) hmBar.style.width = '2%';
      q('p6GridStatus').textContent = 'Computing 50×50…';
      scheduleHeatmapDraw();
    } else if (d.type === 'column') {
      if (!state.grid) return;
      if (!state.columns[d.index]) state.receivedCols++;
      state.columns[d.index] = d.cells;
      const pct = Math.round((100 * state.receivedCols) / Math.max(1, state.grid.speeds.length));
      if (hmBar) hmBar.style.width = pct >= 100 ? '0%' : pct + '%';
      q('p6GridStatus').textContent = pct >= 100 ? '2,500 runs · ready' : `${pct}% (${state.receivedCols * state.grid.reactions.length} runs)`;
      scheduleHeatmapDraw();
    } else if (d.type === 'status') {
      state.statusMessage = d.message || '';
      if (d.message && (/unavailable|fail/i.test(d.message) || state.receivedCols >= (state.grid?.speeds?.length || 1))) {
        q('p6GridStatus').textContent = d.message.replace(/^Browser · /i, '');
      }
    } else if (d.type === 'verify') {
      applyVerifyUI(d);
    } else if (d.type === 'close') {
      cancelAnimationFrame(inputRaf);
      cancelAnimationFrame(dragSelectRaf);
      state.hmDragging = false;
      state.hmHover = null;
      state.open = false;
      state.selection = null;
      document.body.classList.remove('p6-lab-open');
      drawer.hidden = true;
      syncReplayDock();
    }
  });

  // Resize observer to keep canvases crisp
  window.addEventListener('resize', () => {
    if (state.open) {
      scheduleHeatmapDraw();
      drawTelemetryNow();
    }
  });

  // ---------- 10. Pre-compute PNR Boundary via Codex's shared prepare()/release() ----------
  function onFinish(road, path, options, trace) {
    state.road = road;
    state.path = path;
    state.options = options;
    state.trace = trace;
    state.analysis = null;
    if (pnrJumpBtn) pnrJumpBtn.disabled = true;
    if (window.whiteoutLab?.prepare) {
      window.whiteoutLab.prepare(road, path, options, trace);
    }
  }

  function onReset() {
    window.whiteoutLab?.release?.();
    state.open = false;
    state.analysis = null;
    state.selection = null;
    state.grid = null;
    state.columns = [];
    document.body.classList.remove('p6-lab-open');
    drawer.hidden = true;
  }

  function syncLayerPills(layerIdx) {
    if (!layerPillsEl) return;
    layerPillsEl.querySelectorAll('button').forEach((b) => {
      b.setAttribute('aria-pressed', String(Number(b.dataset.layer) === layerIdx));
    });
  }

  // Clean structured telemetry chips replacing scrolling single-line `#stats`
  function updateLiveStats(statsEl, pair, f, end) {
    if (!statsEl || !f || !pair) return;
    statsEl.classList.add('p6-has-chips');
    const chips = [
      `<em>T</em> ${pair.t.toFixed(3)}s${pair.t >= end - 1e-4 ? ' · held' : ''}`,
      `<em>V</em> ${(f.v * 3.6).toFixed(1)} km/h`,
      `<em>TTC</em> ${f.ttc == null ? '—' : f.ttc.toFixed(1) + 's'}`,
      `<em>SIGHT</em> ${f.sight.toFixed(0)}m`,
      `<em>μ</em> ${f.mu.toFixed(2)}`,
      `<em>GRADE</em> ${(f.grade * 100).toFixed(1)}%`,
      `<em>BRAKES</em> ${Math.round(f.temp)}°C`,
    ];
    let html = '<div class="p6-stat-chips">' + chips.map((c) => `<span class="p6-chip">${c}</span>`).join('');
    if (f.over) html += '<span class="p6-chip warn">Grip limit</span>';
    html += '</div>';
    statsEl.innerHTML = html;
  }

  return {
    getState: () => state,
    drawTelemetry: (t) => drawTelemetryNow(t),
    syncLayerPills,
    updateLiveStats,
    onFinish,
    onReset,
  };
}
