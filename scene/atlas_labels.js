/**
 * Project Whiteout — Phase 6 3D-Projected Scene Callouts, PNR Beacon & Anti-Overlap Labels (`scene/atlas_labels.js`).
 * Synchronized with 4 analytical layers:
 *  0: Outcome & PNR
 *  1: Braking & Sight
 *  2: Forces & Thermal
 *  3: Clean Scene
 *
 * When Brake Lab studio drawer is open (`state.labOpen`), automatically yields the 4 large corner cards
 * so the 3D viewport stays wide open, rendering crisp anti-overlapping world-space beacons, vehicle tags,
 * Point-of-No-Return markers, and bumper-to-bumper clearance/impact dimension bars.
 */

export const LAYER_NAMES = ['Outcome & PNR', 'Braking & Sight', 'Forces & Thermal', 'Clean Scene'];
export const LAYER_HINTS = [
  'Drag to orbit · Scroll to zoom · Double-click to reset · L switches layer',
  'Sightline visibility corridor, reaction travel & stopping projection',
  'Dynamic two-axle load transfer, tyre braking vectors & thermal fade',
  'Unobstructed 3D reconstruction view',
];

function fmt(v, digits = 1, unit = '') {
  return v == null || !Number.isFinite(v) ? '—' : v.toFixed(digits) + unit;
}

function fmtClearance(v) {
  if (v == null || !Number.isFinite(v)) return '—';
  if (v < 0.1) return `${v.toFixed(3)} m (edge)`;
  if (v < 1) return `${v.toFixed(2)} m`;
  return `${v.toFixed(1)} m`;
}

function rrect(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function findLeadHazard(f, c, specs, modelWidth, vehiclesMap) {
  let best = null;
  let bestScore = Infinity;
  for (let i = 0; i < f.cars.length; i++) {
    const r = f.cars[i];
    const spec = specs[i];
    if (!r || !spec) continue;
    const vw = vehiclesMap[spec.type]?.[10] || 2;
    const overlap = Math.abs(r.x - c.lane) < (vw + modelWidth) * 0.5 + 1.3;
    const d = r.s - f.s;
    const score = (overlap ? 0 : 250) + (d >= -2.5 ? Math.abs(d) : Math.abs(d) + 180);
    if (score < bestScore) {
      bestScore = score;
      best = { r, spec, d, overlap };
    }
  }
  return best;
}

function pickBrakeFrame(trace, f) {
  if (f && (f.F + f.R > 50 || f.E > 50)) return f;
  let peak = f;
  let best = (f?.F || 0) + (f?.R || 0) + (f?.E || 0);
  for (const fr of trace.frames) {
    const sum = (fr.F || 0) + (fr.R || 0) + (fr.E || 0);
    if (sum > best) {
      best = sum;
      peak = fr;
    }
  }
  return peak || f;
}

export function createLabelRenderer() {
  let layer = 0;
  let stamp = 0;

  function setLayer(next) {
    layer = ((next % LAYER_NAMES.length) + LAYER_NAMES.length) % LAYER_NAMES.length;
    stamp = performance.now();
    return layer;
  }

  function reveal() {
    stamp = performance.now();
  }

  function draw(canvas, state) {
    if (!canvas) return;
    const W = window.innerWidth;
    const H = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const pw = Math.round(W * dpr);
    const ph = Math.round(H * dpr);
    if (canvas.width !== pw || canvas.height !== ph) {
      canvas.width = pw;
      canvas.height = ph;
    }
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);

    const { mode, lift, world, f, alt, altSummary, compareLabel, trace, c, opt, vehiclesMap, labOpen, guided, analysis } = state;
    if (!world || !world.project || !f || !c || !trace) return;
    if (mode === 'menu') return;

    const specs = c.traffic[opt.variant] || [];
    const model = vehiclesMap[opt.vehicle] || [0, 0, 0, 0, 0, 0, 0, 0, 0, 4.5, 1.85, 1.7];
    const [L, VW, VH] = [model[9], model[10], model[11]];
    const lead = findLeadHazard(f, c, specs, VW, vehiclesMap);

    // 1. Minimal crisp live hazard cue during driving (strictly gated on r.visible!)
    if (mode === 'drive' && lift < 0.2) {
      const rev = trace.summary.reveal;
      if (rev && f.t >= rev.t && lead && lead.r.visible && lead.d > 0.5) {
        const anchor = world.project(lead.r.s, lead.r.x, (vehiclesMap[lead.spec.type]?.[11] || 1.8) + 0.55);
        if (anchor && anchor.ok && anchor.x > 40 && anchor.x < W - 40 && anchor.y > 60 && anchor.y < H - 90) {
          const urgent = f.ttc != null && f.ttc < 3.2;
          const tint = urgent ? '#ff7d66' : '#ffc06a';
          const tag = `HAZARD · ${lead.d.toFixed(0)} m` + (f.ttc != null && f.ttc < 9 ? ` · TTC ${f.ttc.toFixed(1)}s` : '');
          ctx.save();
          ctx.font = '700 11.5px ui-monospace, SFMono-Regular, Consolas, monospace';
          const tw = ctx.measureText(tag).width + 20;
          const bx = Math.max(12, Math.min(W - tw - 12, anchor.x - tw * 0.5));
          const by = Math.max(66, anchor.y - 44);
          ctx.strokeStyle = tint;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(anchor.x, anchor.y - 6);
          ctx.lineTo(anchor.x, by + 24);
          ctx.stroke();
          ctx.fillStyle = tint;
          ctx.beginPath();
          ctx.moveTo(anchor.x, anchor.y - 5);
          ctx.lineTo(anchor.x + 5, anchor.y);
          ctx.lineTo(anchor.x, anchor.y + 5);
          ctx.lineTo(anchor.x - 5, anchor.y);
          ctx.closePath();
          ctx.fill();
          rrect(ctx, bx, by, tw, 24, 5);
          ctx.fillStyle = 'rgba(8, 22, 34, 0.88)';
          ctx.fill();
          ctx.strokeStyle = tint;
          ctx.lineWidth = 1.25;
          ctx.stroke();
          ctx.fillStyle = tint;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(tag, bx + tw * 0.5, by + 12.5);
          ctx.restore();
        }
      }
      return;
    }

    // Layer 3 = Clean Scene (completely unobstructed)
    if (layer === 3) return;

    // 2. Reconstruction 3D callouts
    const liftAlpha = mode === 'report' ? 1 : Math.max(0, (lift - 0.55) / 0.45);
    if (liftAlpha <= 0.01) return;

    const summary = trace.summary;
    const narrow = W < 820;
    const sc = narrow ? 0.84 : Math.min(1.38, Math.max(0.92, Math.min(W / 1280, H / 720)));
    const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const age = mode === 'report' ? performance.now() - stamp : 1000;

    // Safe viewport bounds accounting for top bar, bottom dock, and right Brake Lab drawer!
    const drawerEl = labOpen ? document.getElementById('p6Drawer') : null;
    const drawerRect = drawerEl && !drawerEl.hidden ? drawerEl.getBoundingClientRect() : null;
    const dockEl = mode === 'report' ? document.querySelector('.report-dock') : null;
    const dockRect = dockEl && dockEl.offsetHeight > 0 ? dockEl.getBoundingClientRect() : null;
    const topBarEl = mode === 'report' ? document.querySelector('.report-top') : null;
    const topSafeY = (topBarEl ? topBarEl.getBoundingClientRect().bottom + 10 : 88);
    const rightSafeX = drawerRect && drawerRect.left > W * 0.4 ? drawerRect.left - 12 : W - 12;
    const botSafeY = Math.min(
      dockRect ? dockRect.top - 12 : H - 140,
      drawerRect && drawerRect.left <= W * 0.4 ? drawerRect.top - 10 : H - 16
    );
    const leftSafeX = 12;

    const inSafe = (p) => p && p.ok && p.x > leftSafeX && p.x < rightSafeX && p.y > topSafeY - 20 && p.y < botSafeY + 12;

    // ---------- Intelligent 2D Anti-Overlap Box Registry for World-Space Pins ----------
    const placedBoxes = [];
    function placeLabelBox(cx, cy, w, h, preferUp = true) {
      let x = Math.max(leftSafeX + 4, Math.min(rightSafeX - w - 4, cx - w * 0.5));
      let y = Math.max(topSafeY + 2, Math.min(botSafeY - h - 4, cy - h * 0.5));
      const pad = 5;
      for (let attempt = 0; attempt < 8; attempt++) {
        let hit = null;
        for (const b of placedBoxes) {
          if (x < b.x + b.w + pad && x + w + pad > b.x && y < b.y + b.h + pad && y + h + pad > b.y) {
            hit = b;
            break;
          }
        }
        if (!hit) break;
        const shift = (h + pad + 2) * (preferUp ? -1 : 1);
        const nextY = y + shift;
        if (nextY >= topSafeY + 2 && nextY <= botSafeY - h - 4) {
          y = nextY;
        } else {
          y = Math.max(topSafeY + 2, Math.min(botSafeY - h - 4, y - shift));
          break;
        }
      }
      const box = { x, y, w, h };
      placedBoxes.push(box);
      return box;
    }

    function drawWorldPin(sPos, xPos, yBase, labelText, tint, bold = false) {
      if (sPos == null || !Number.isFinite(sPos)) return;
      const base = world.project(sPos, xPos, yBase);
      const top = world.project(sPos, xPos, yBase + (bold ? 2.4 : 1.7));
      if (!inSafe(base)) return;

      const ph = Math.round((bold ? 23 : 19) * sc);
      ctx.font = `700 ${Math.round((bold ? 10.8 : 9.8) * sc)}px ui-monospace, SFMono-Regular, Consolas, monospace`;
      const tw = ctx.measureText(labelText).width + 16 * sc;
      const aimX = inSafe(top) ? top.x : base.x;
      const aimY = inSafe(top) ? Math.min(top.y, base.y - 24 * sc) : base.y - 28 * sc;
      const box = placeLabelBox(aimX, aimY - ph * 0.5, tw, ph, true);

      ctx.save();
      ctx.globalAlpha = liftAlpha * 0.96;
      ctx.strokeStyle = tint;
      ctx.lineWidth = (bold ? 1.8 : 1.35) * sc;
      ctx.setLineDash(bold ? [] : [4 * sc, 3 * sc]);
      ctx.beginPath();
      ctx.moveTo(base.x, base.y);
      ctx.lineTo(box.x + box.w * 0.5, box.y + box.h);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = tint;
      ctx.beginPath();
      ctx.arc(base.x, base.y, (bold ? 4.8 : 3.6) * sc, 0, Math.PI * 2);
      ctx.fill();

      rrect(ctx, box.x, box.y, box.w, box.h, 4.5 * sc);
      ctx.fillStyle = bold ? 'rgba(9, 20, 31, 0.96)' : 'rgba(7, 17, 26, 0.9)';
      ctx.fill();
      ctx.strokeStyle = tint;
      ctx.lineWidth = (bold ? 1.5 : 1.1) * sc;
      ctx.stroke();

      ctx.fillStyle = tint;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(labelText, box.x + box.w * 0.5, box.y + box.h * 0.52);
      ctx.restore();
    }

    function drawDimensionBar(ptA, ptB, badgeText, tint) {
      if (!inSafe(ptA) || !inSafe(ptB)) return;
      const dx = ptB.x - ptA.x;
      const dy = ptB.y - ptA.y;
      const distPx = Math.hypot(dx, dy);
      ctx.save();
      ctx.globalAlpha = liftAlpha;

      ctx.shadowColor = tint;
      ctx.shadowBlur = 10 * sc;
      ctx.strokeStyle = tint;
      ctx.lineWidth = 2.6 * sc;
      ctx.beginPath();
      ctx.moveTo(ptA.x, ptA.y);
      ctx.lineTo(ptB.x, ptB.y);
      ctx.stroke();

      const nx = distPx > 1 ? -dy / distPx : 0;
      const ny = distPx > 1 ? dx / distPx : 1;
      const tick = 8 * sc;
      ctx.lineWidth = 2.3 * sc;
      for (const p of [ptA, ptB]) {
        ctx.beginPath();
        ctx.moveTo(p.x - nx * tick, p.y - ny * tick);
        ctx.lineTo(p.x + nx * tick, p.y + ny * tick);
        ctx.stroke();
      }
      ctx.shadowBlur = 0;

      const bh = Math.round(23 * sc);
      ctx.font = `700 ${Math.round(11 * sc)}px ui-monospace, SFMono-Regular, Consolas, monospace`;
      const tw = ctx.measureText(badgeText).width + 18 * sc;
      const mx = (ptA.x + ptB.x) * 0.5;
      const my = (ptA.y + ptB.y) * 0.5 - (distPx > 32 ? 18 * sc : 26 * sc);
      const box = placeLabelBox(mx, my, tw, bh, true);

      rrect(ctx, box.x, box.y, box.w, box.h, bh * 0.5);
      ctx.fillStyle = 'rgba(7, 17, 26, 0.96)';
      ctx.fill();
      ctx.strokeStyle = tint;
      ctx.lineWidth = 1.45 * sc;
      ctx.stroke();
      ctx.fillStyle = tint;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(badgeText, box.x + box.w * 0.5, box.y + box.h * 0.52);
      ctx.restore();
    }

    // ---------- 4 Corner Cards (ONLY when Brake Lab drawer is closed & viewport not cramped) ----------
    const showCornerCards = !labOpen && !narrow;
    const cardW = Math.round(244 * sc);
    const cardH = Math.round(74 * sc);
    const marginX = Math.round(20 * sc);
    const topY = Math.max(topSafeY + cardH * 0.5 + 8, Math.round(H * 0.23));
    const botY = Math.min(botSafeY - cardH * 0.5 - 8, Math.round(H * 0.63));
    const canShowLower = botY >= topY + cardH + 14;

    const queuedCards = [];
    function drawCard(right, lower, pt, caption, value, sub, tint = '#ffc17d', delayMs = 0) {
      if (!showCornerCards || (lower && !canShowLower)) return;
      const a = reduced ? liftAlpha : liftAlpha * Math.min(1, Math.max(0, (age - delayMs * 0.25) / 110));
      if (a <= 0.01) return;
      const x0 = right ? W - marginX - cardW : marginX;
      const y0 = (lower ? botY : topY) - cardH * 0.5;
      const cy = y0 + cardH * 0.5;
      const edgeX = right ? x0 : x0 + cardW;
      const elbowX = right ? edgeX - Math.round(22 * sc) : edgeX + Math.round(22 * sc);
      queuedCards.push({ a, x0, y0, cy, edgeX, elbowX, pt, caption, value, sub, tint });
      placedBoxes.push({ x: x0, y: y0, w: cardW, h: cardH });
    }

    function flushCards() {
      for (const card of queuedCards) {
        if (!inSafe(card.pt)) continue;
        ctx.save();
        ctx.globalAlpha = card.a;
        ctx.strokeStyle = card.tint;
        ctx.lineWidth = 1.6 * sc;
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(card.pt.x, card.pt.y);
        ctx.lineTo(card.elbowX, card.cy);
        ctx.lineTo(card.edgeX, card.cy);
        ctx.stroke();

        ctx.fillStyle = card.tint;
        ctx.globalAlpha = card.a * 0.25;
        ctx.beginPath();
        ctx.arc(card.pt.x, card.pt.y, 7.5 * sc, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = card.a;
        ctx.beginPath();
        ctx.arc(card.pt.x, card.pt.y, 3.6 * sc, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      for (const card of queuedCards) {
        ctx.save();
        ctx.globalAlpha = card.a;
        ctx.shadowColor = 'rgba(0, 0, 0, 0.5)';
        ctx.shadowBlur = 16 * sc;
        ctx.shadowOffsetY = 5 * sc;
        rrect(ctx, card.x0, card.y0, cardW, cardH, 6 * sc);
        ctx.fillStyle = 'rgba(7, 17, 26, 0.93)';
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.shadowOffsetY = 0;
        ctx.strokeStyle = 'rgba(142, 179, 204, 0.28)';
        ctx.lineWidth = 1.05 * sc;
        ctx.stroke();
        ctx.fillStyle = card.tint;
        ctx.fillRect(card.x0 + 1, card.y0, cardW - 2, 2.6 * sc);

        const pad = Math.round(13 * sc);
        const maxTextW = cardW - pad * 2;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';

        ctx.fillStyle = card.tint;
        ctx.font = `700 ${Math.round(10.5 * sc)}px ui-monospace, SFMono-Regular, Consolas, monospace`;
        ctx.fillText(card.caption, card.x0 + pad, card.y0 + Math.round(21 * sc), maxTextW);

        ctx.fillStyle = '#ffffff';
        ctx.font = `700 ${Math.round(17.5 * sc)}px system-ui, -apple-system, Segoe UI, sans-serif`;
        ctx.fillText(card.value, card.x0 + pad, card.y0 + Math.round(45 * sc), maxTextW);

        if (card.sub) {
          ctx.fillStyle = '#a2c3d6';
          ctx.font = `500 ${Math.round(11.2 * sc)}px system-ui, -apple-system, Segoe UI, sans-serif`;
          ctx.fillText(card.sub, card.x0 + pad, card.y0 + Math.round(63 * sc), maxTextW);
        }
        ctx.restore();
      }
    }

    // ---- LAYER 0: OUTCOME & POINT OF NO RETURN ----
    if (layer === 0) {
      const bumperPlayer = world.project(f.s, c.lane, 0.55);
      const bumperLead = lead ? world.project(lead.r.s, lead.r.x, 0.55) : null;
      const isHitNow = summary.hit && Math.abs(f.t - summary.end) < 0.12;
      const barTint = isHitNow || (lead && lead.d <= 0.1) ? '#ff705c' : '#5ce6cf';

      // Corner cards registered first so world pins avoid them cleanly
      const roofPt = world.project(f.s - L * 0.44, c.lane, VH + 0.06);
      const reaction =
        summary.pedal == null || !summary.reveal
          ? 'No pedal'
          : summary.pedal < summary.reveal.s
            ? 'Early brake'
            : `${(summary.pedal - summary.reveal.s).toFixed(1)} m after cue`;
      drawCard(false, false, roofPt, summary.hit ? 'TRAVEL TO CONTACT' : summary.stopped ? 'STOP DISTANCE' : 'TRAVEL DISTANCE', `${summary.distance.toFixed(1)} m`, `Reaction: ${reaction}`, '#ffc17d', 40);

      const pnrMarker = analysis?.markers?.find((m) => /latest/i.test(m.label || ''));
      if (analysis?.status === 'window' && pnrMarker) {
        const pnrPt = world.project(pnrMarker.s, c.lane, 0.15);
        const marginTxt = analysis.margin != null
          ? (analysis.margin < 0 ? `Missed by ${Math.abs(analysis.margin).toFixed(2)}s` : `Margin +${analysis.margin.toFixed(2)}s`)
          : `Window +${analysis.window?.toFixed(2) ?? '—'}s after cue`;
        drawCard(false, true, pnrPt, 'POINT OF NO RETURN', `${analysis.latest.toFixed(3)} s @ ${pnrMarker.s.toFixed(1)} m`, marginTxt, '#fff1cc', 140);
      } else {
        const cueStation = summary.pressure ?? summary.reveal?.s ?? f.s;
        const cuePt = world.project(cueStation, c.lane, 0.12);
        const cueVal = summary.pressure != null ? `Brake @ ${summary.pressure.toFixed(1)} m` : summary.reveal ? `Cue @ ${summary.reveal.s.toFixed(1)} m` : 'No cue triggered';
        const cueSub = analysis?.status === 'none-found' ? 'No braking window prevented contact' : summary.pedal != null ? `Pedal @ ${summary.pedal.toFixed(1)} m` : 'No emergency brake applied';
        drawCard(false, true, cuePt, 'FIRST CUE · BRAKE ONSET', cueVal, cueSub, '#ffd28e', 140);
      }

      if (alt && altSummary) {
        const ghostPt = world.project(alt.s - L * 0.44, c.lane + 0.24, VH + 0.06);
        const altVal = alt.t + 1e-6 < altSummary.end ? (alt.v * 3.6).toFixed(1) + ' km/h now'
          : altSummary.hit ? `${altSummary.impact.toFixed(1)} km/h impact`
          : altSummary.passed ? 'Passed clear'
          : altSummary.stopped ? fmtClearance(altSummary.minimum)
          : `${altSummary.distance.toFixed(1)} m travel`;
        drawCard(true, false, ghostPt, `ALTERNATIVE · ${(compareLabel || 'COMPARE').toUpperCase()}`, altVal, `Ghost Δ ${Math.abs(f.s - alt.s).toFixed(1)} m @ t=${(state.clock ?? f.t).toFixed(2)}s`, '#5ce6cf', 90);
      }

      const leadAnchor = lead ? world.project(lead.r.s, lead.r.x, 0.75) : bumperPlayer;
      const outTitle = summary.hit ? 'IMPACT SPEED' : summary.passed ? 'PASSING OUTCOME' : 'MINIMUM CLEARANCE';
      const outVal = summary.hit ? `${summary.impact.toFixed(1)} km/h` : summary.passed ? 'Passed clear' : fmtClearance(summary.minimum);
      drawCard(true, true, leadAnchor, outTitle, outVal, `Live ${(f.v * 3.6).toFixed(1)} km/h` + (summary.contacts ? ` · ${summary.contacts} queue hits` : ''), summary.hit ? '#ff7d66' : '#5ce6cf', 200);

      // World-space Dimension Bar (Clearance or Impact)
      if (lead && bumperPlayer && bumperLead && Math.abs(lead.d) < 140) {
        const barLabel = isHitNow
          ? `IMPACT · ${summary.impact.toFixed(1)} km/h`
          : lead.d > 0.05
            ? `CLEARANCE · ${fmtClearance(lead.d)}`
            : `CONTACT · ${Math.abs(lead.d).toFixed(1)} m`;
        drawDimensionBar(bumperPlayer, bumperLead, barLabel, barTint);
      }

      // World-space Point of No Return Beacon (signature Phase 6 visual!)
      if (analysis?.status === 'window' && pnrMarker) {
        const multiTag = (analysis.intervals?.length || 0) > 1 ? ` (${analysis.intervals.length} WINDOWS)` : '';
        drawWorldPin(pnrMarker.s, c.lane, 0.1, `POINT OF NO RETURN · ${pnrMarker.s.toFixed(1)} m · ${analysis.latest.toFixed(3)}s${multiTag}`, '#fff1cc', true);
      } else if (analysis?.status === 'none-found' && summary.reveal) {
        drawWorldPin(summary.reveal.s, c.lane, 0.1, `NO CLEAR WINDOW AT ${summary.speed} km/h`, '#ff7d66', true);
      } else if (analysis?.status === 'indeterminate' && summary.reveal) {
        drawWorldPin(summary.reveal.s, c.lane, 0.1, `OUTCOME INDETERMINATE`, '#b5cad8', true);
      }

      // First Cue & Brake Onset road pins
      if (summary.reveal) {
        drawWorldPin(summary.reveal.s, c.lane + VW * 0.65, 0.08, `FIRST CUE · ${summary.reveal.s.toFixed(0)} m`, '#9edbff', false);
      }
      if (summary.pressure != null) {
        drawWorldPin(summary.pressure, c.lane - VW * 0.65, 0.08, `BRAKE ONSET · ${summary.pressure.toFixed(0)} m`, '#ffc17d', false);
      }

      // Clean vehicle identity pills when Brake Lab is open
      if (labOpen) {
        if (!isHitNow || !lead) drawWorldPin(f.s - L * 0.45, c.lane, VH + 0.12, `RECORDED · ${(f.v * 3.6).toFixed(0)} km/h`, '#72d7ff', false);
        if (alt && Math.abs(alt.s - f.s) > 1.2) {
          drawWorldPin(alt.s - L * 0.45, c.lane + 0.24, VH + 0.12, `EXPERIMENT · ${(alt.v * 3.6).toFixed(0)} km/h`, '#ffbe5c', false);
        }
      }
    }

    // ---- LAYER 1: BRAKING & SIGHTLINE CORRIDOR ----
    else if (layer === 1) {
      const roadAhead = world.project(Math.min(595, f.s + Math.min(34, f.sight * 0.55)), c.lane, 1.4);
      const roadTyre = world.project(f.s - L * 0.16, c.lane - VW * 0.55, 0.05);
      const radiusStr = Math.abs(f.k) < 1e-5 ? '∞' : `${Math.round(1 / Math.abs(f.k))} m`;

      drawCard(false, false, roadTyre, 'SURFACE GRIP (μ)', `μ ${f.mu.toFixed(2)}`, f.over ? 'Lateral bend exceeds grip!' : c.portal && f.s >= 90 ? 'Snow exit grip drop' : c.weather, f.over ? '#ff856b' : '#5ce6cf', 40);
      drawCard(false, true, world.project(Math.min(595, f.s + 11), 0, 0.05), 'GRADE & CURVATURE', `${(f.grade * 100).toFixed(1)}% · R ${radiusStr}`, c.corridor, '#ffc17d', 120);
      drawCard(true, false, roadAhead, 'LIVE SIGHT DISTANCE', `${f.sight.toFixed(0)} m`, (opt.clear ? 'Improved visibility' : c.weather) + (f.ttc != null ? ` · TTC ${f.ttc.toFixed(1)}s` : ''), '#72d7ff', 80);
      drawCard(true, true, world.project(f.s - L * 0.48, c.lane, VH + 0.06), 'MASS & PAYLOAD', `${(summary.mass / 1000).toFixed(2)} t`, `Payload ${summary.payload} kg`, '#ffd28e', 160);

      drawWorldPin(Math.min(595, f.s + f.sight), c.lane, 0.12, `SIGHT LIMIT · ${f.sight.toFixed(0)} m`, '#72d7ff', true);
      if (summary.reveal) {
        drawWorldPin(summary.reveal.s, c.lane + VW * 0.6, 0.08, `FIRST CUE · ${summary.reveal.s.toFixed(0)} m`, '#9edbff', false);
      }
      if (summary.pedal != null) {
        drawWorldPin(summary.pedal, c.lane - VW * 0.6, 0.08, `PEDAL · ${summary.pedal.toFixed(0)} m`, '#ffbe5c', false);
      }
    }

    // ---- LAYER 2: FORCES & THERMAL ----
    else if (layer === 2) {
      const bf = pickBrakeFrame(trace, f);
      const isLive = bf === f;
      const tag = isLive ? '' : ' · PEAK';
      const frontAxleL = world.project(f.s - L * 0.18, c.lane - VW * 0.48, 0.42);
      const rearAxleL = world.project(f.s - L * 0.78, c.lane - VW * 0.48, 0.42);
      const frontRotorR = world.project(f.s - L * 0.18, c.lane + VW * 0.48, 0.44);
      const driveTrain = world.project(f.s - L * 0.46, c.lane + VW * 0.35, 0.56);

      if (inSafe(frontAxleL) && inSafe(rearAxleL)) {
        const sharePct = Math.round((100 * bf.N) / Math.max(1, bf.N + bf.rear));
        drawDimensionBar(frontAxleL, rearAxleL, `FRONT LOAD · ${sharePct}% · F ${(bf.F / 1000).toFixed(1)} kN`, '#9edbff');
      }

      drawCard(false, false, frontAxleL, 'FRONT BRAKE / LOAD' + tag, `${(bf.F / 1000).toFixed(1)} / ${(bf.N / 1000).toFixed(1)} kN`, 'Dynamic normal load transfer', '#ffc17d', 40);
      drawCard(false, true, rearAxleL, 'REAR BRAKE / LOAD' + tag, `${(bf.R / 1000).toFixed(1)} / ${(bf.rear / 1000).toFixed(1)} kN`, 'Rear axle braking & load', '#9edbff', 120);
      const hot = f.temp > 260 || summary.peak > 260;
      drawCard(true, false, frontRotorR, 'BRAKE TEMP & FADE', `${Math.round(f.temp)} °C · ${Math.round(f.fade * 100)}%`, `Peak ${Math.round(summary.peak)} °C` + (hot ? ' · Fade active' : ' · Nominal'), hot ? '#ff7d66' : '#ffc17d', 80);
      drawCard(true, true, driveTrain, 'ENGINE BRAKING' + tag, `${(bf.E / 1000).toFixed(2)} kN`, opt.gear ? 'Low-gear retarder active' : 'Service brakes only', '#5ce6cf', 160);

      if (labOpen) {
        drawWorldPin(f.s - L * 0.18, c.lane + VW * 0.55, 0.5, `BRAKES ${Math.round(f.temp)}°C (${Math.round(f.fade * 100)}%)`, hot ? '#ff7d66' : '#ffbe5c', true);
      }
    }

    flushCards();
  }

  return {
    draw,
    reveal,
    setLayer,
    getLayer: () => layer,
    nextLayer: () => setLayer(layer + 1),
  };
}
