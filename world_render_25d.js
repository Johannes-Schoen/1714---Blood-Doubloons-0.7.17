// ============================================================================
// world_render_25d.js - 1714 - Blood and Doubloons (v4.2 2.5D-Welt & Städte)
//   - Originales v4-drawTextured25DBox ('gable', 'hip', 'flat') + Kachel-Modus
//   - Proportionale 2.5D-Piers & Kaimauern ohne Textur-Verzerrung
//   - Nahtlos ineinandergreifender 2.5D-Leuchtturm (6 Nationen)
//   - v4-2.5D-Urwälder, Vulkane, 14-Schichten-S-Kurven-Inselrelief & Schrein
//   - Küstenausgerichtete, überlappungsfreie Städte + echte Gebäude-Kollision
// ============================================================================

// ============================================================================
// 1. NAHTLOSE V4-2.5D-GEBÄUDEBOX (INKL. QUADRATISCHER KACHELUNG FÜR PIERS/KAIS)
// ============================================================================
window.drawTextured25DBox = function(ctx, wx, wy, opts = {}) {
  const ct = getCurrentCameraTransform();
  const len = opts.len || 52;
  const wid = opts.wid || 40;
  const h   = opts.h   || 32;
  const ang = opts.angle || 0;

  const roofStyle = opts.roofStyle || (opts.flatBlock ? 'flat' : 'gable');
  const wallH = roofStyle === 'flat' ? h : h * 0.68;
  const roofPitchH = roofStyle === 'flat' ? 0 : (opts.roofPitchH || h * 0.38);

  const halfL = len * 0.5, halfW = wid * 0.5;
  const screenAng = ang + ct.rot;
  const cosA = Math.cos(screenAng), sinA = Math.sin(screenAng);
  const heightScale = Math.max(0.56, 1.0 - Math.max(0, (ct.tilt - 0.62) * 1.1));

  ctx.save();
  applyUprightBillboardTransform(ctx, wx, wy, false, opts.baseZ || 0);

  const bsp = (lx, ly, hz = 0) => [
    lx * cosA - ly * sinA,
    (lx * sinA + ly * cosA) * ct.tilt - hz * heightScale
  ];

  if (!opts.noShadow) {
    ctx.fillStyle = 'rgba(2, 8, 16, 0.36)';
    ctx.beginPath();
    ctx.ellipse(3, 4, Math.max(halfL, halfW) * 1.06, Math.max(halfL, halfW) * 1.02 * ct.tilt, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  const cBL = bsp(-halfL, -halfW, 0),     cBR = bsp(halfL, -halfW, 0);
  const cFR = bsp(halfL,  halfW, 0),      cFL = bsp(-halfL,  halfW, 0);
  const tBL = bsp(-halfL, -halfW, wallH), tBR = bsp(halfL, -halfW, wallH);
  const tFR = bsp(halfL,  halfW, wallH),  tFL = bsp(-halfL,  halfW, wallH);

  const wallHeightPx = wallH * heightScale;
  const frontTex = opts.frontTex || null;
  const sideTex  = opts.sideTex  || frontTex;
  const backTex  = opts.backTex  || sideTex || frontTex;
  const roofTex  = opts.roofTex  || null;
  const fallbackWall = opts.wallColor || '#7c6852';
  const fallbackRoof = opts.roofColor || '#6b3e26';
  const trimCol      = opts.trimColor || '#2b1d12';

  if (!opts.openStructure) {
    ctx.fillStyle = '#231912';
    ctx.beginPath();
    ctx.moveTo(cBL[0], cBL[1]); ctx.lineTo(cBR[0], cBR[1]);
    ctx.lineTo(cFR[0], cFR[1]); ctx.lineTo(cFL[0], cFL[1]);
    ctx.closePath();
    ctx.fill();
  }

  const faces = [
    { p0: tFL, p1: tFR, b0: cFL, b1: cFR, spanLen: len, vis:  cosA, shade: 0.00, tex: frontTex, isFront: true,  gablePeak: null },
    { p0: tBR, p1: tBL, b0: cBR, b1: cBL, spanLen: len, vis: -cosA, shade: 0.30, tex: backTex,  isFront: false, gablePeak: null },
    { p0: tFR, p1: tBR, b0: cFR, b1: cBR, spanLen: wid, vis:  sinA, shade: 0.16, tex: sideTex,  isFront: false, gablePeak: roofStyle === 'gable' ? bsp( halfL, 0, wallH + roofPitchH) : null },
    { p0: tBL, p1: tFL, b0: cBL, b1: cFL, spanLen: wid, vis: -sinA, shade: 0.22, tex: sideTex,  isFront: false, gablePeak: roofStyle === 'gable' ? bsp(-halfL, 0, wallH + roofPitchH) : null }
  ];

  faces.sort((a, b) => a.vis - b.vis);

  for (const f of faces) {
    if (f.vis < -0.02) continue;
    const vx = f.p1[0] - f.p0[0];
    const vy = f.p1[1] - f.p0[1];

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(f.p0[0], f.p0[1]); ctx.lineTo(f.p1[0], f.p1[1]);
    ctx.lineTo(f.b1[0], f.b1[1]); ctx.lineTo(f.b0[0], f.b0[1]);
    ctx.closePath();
    if (!opts.openStructure) {
      ctx.fillStyle = fallbackWall;
      ctx.fill();
    }
    if (f.tex) {
      ctx.clip();
      // Proportionale Kachelung für lange Piers und Kaimauern (kein Verziehen!)
      const tileRepeats = opts.tileFlat ? Math.max(1, Math.round(f.spanLen / Math.max(18, Math.min(len, wid)))) : 1;
      const stepVx = vx / tileRepeats;
      const stepVy = vy / tileRepeats;
      for (let ti = 0; ti < tileRepeats; ti++) {
        ctx.save();
        ctx.transform(
          stepVx / f.tex.width, stepVy / f.tex.width,
          0, wallHeightPx / f.tex.height,
          f.p0[0] + stepVx * ti, f.p0[1] + stepVy * ti
        );
        ctx.drawImage(f.tex, 0, 0);
        ctx.restore();
      }
    }
    ctx.restore();

    if (f.gablePeak) {
      const gp = f.gablePeak;
      const midX = (f.p0[0] + f.p1[0]) * 0.5, midY = (f.p0[1] + f.p1[1]) * 0.5;
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(f.p0[0], f.p0[1] + 0.8);
      ctx.lineTo(f.p1[0], f.p1[1] + 0.8);
      ctx.lineTo(gp[0], gp[1]);
      ctx.closePath();
      ctx.fillStyle = fallbackWall;
      ctx.fill();
      if (f.tex) {
        ctx.clip();
        ctx.transform(
          vx / f.tex.width, vy / f.tex.width,
          (midX - gp[0]) / f.tex.height, (midY - gp[1] + 1) / f.tex.height,
          gp[0] - vx * 0.5, gp[1]
        );
        ctx.drawImage(f.tex, 0, 0);
      }
      if (f.shade > 0.01) {
        ctx.fillStyle = `rgba(8, 12, 20, ${f.shade})`;
        ctx.fill();
      }
      ctx.restore();
    }

    if (f.shade > 0.01 && !opts.openStructure) {
      ctx.fillStyle = `rgba(8, 12, 20, ${f.shade})`;
      ctx.beginPath();
      ctx.moveTo(f.p0[0], f.p0[1]); ctx.lineTo(f.p1[0], f.p1[1]);
      ctx.lineTo(f.b1[0], f.b1[1]); ctx.lineTo(f.b0[0], f.b0[1]);
      ctx.closePath();
      ctx.fill();
    }
    if (!opts.openStructure) {
      ctx.strokeStyle = trimCol;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(f.p0[0], f.p0[1]); ctx.lineTo(f.b0[0], f.b0[1]);
      ctx.moveTo(f.p1[0], f.p1[1]); ctx.lineTo(f.b1[0], f.b1[1]);
      ctx.stroke();
    }

    if (opts.litAtNight && typeof isNightTime === 'function' && isNightTime() && f.vis > 0.15 && (f.isFront || opts.litAllSides)) {
      const mx = (f.p0[0] + f.b1[0]) * 0.5, my = (f.p0[1] + f.b1[1]) * 0.5;
      ctx.save();
      ctx.fillStyle = opts.glowColor || 'rgba(254, 240, 138, 0.36)';
      ctx.shadowColor = opts.glowColor || '#fde047';
      ctx.shadowBlur = 11;
      ctx.beginPath(); ctx.arc(mx, my, Math.min(9, wallHeightPx * 0.22), 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
  }

  // Dach-Konstruktion ('flat' | 'gable' | 'hip')
  if (!opts.noRoof) {
    const ovL = halfL * (opts.roofOverhang !== undefined ? opts.roofOverhang : 1.07);
    const ovW = halfW * (opts.roofOverhang !== undefined ? opts.roofOverhang : 1.09);

    if (roofStyle === 'flat') {
      ctx.save();
      ctx.translate(0, -wallHeightPx);
      ctx.scale(1, ct.tilt);
      ctx.rotate(screenAng);
      ctx.beginPath();
      ctx.rect(-ovL, -ovW, ovL * 2, ovW * 2);
      ctx.fillStyle = fallbackRoof;
      ctx.fill();

      if (roofTex) {
        ctx.save();
        ctx.clip();
        if (opts.tileFlat) {
          // Quadratische Kacheln entlang der Steg-/Kailänge -> 0% Verzerrung!
          const tileSize = Math.max(18, Math.min(ovL * 2, ovW * 2));
          const countL = Math.max(1, Math.ceil((ovL * 2) / tileSize));
          const stepL = (ovL * 2) / countL;
          for (let ti = 0; ti < countL; ti++) {
            ctx.drawImage(roofTex, -ovL + ti * stepL, -ovW, stepL + 0.6, ovW * 2);
          }
        } else {
          ctx.drawImage(roofTex, -ovL, -ovW, ovL * 2, ovW * 2);
        }
        ctx.restore();
      }
      ctx.strokeStyle = trimCol;
      ctx.lineWidth = 1.3;
      ctx.strokeRect(-ovL, -ovW, ovL * 2, ovW * 2);
      ctx.restore();
    } else if (roofStyle === 'gable') {
      const eBL = bsp(-ovL, -ovW, wallH - 0.8), eBR = bsp(ovL, -ovW, wallH - 0.8);
      const eFR = bsp(ovL,   ovW, wallH - 0.8), eFL = bsp(-ovL,  ovW, wallH - 0.8);
      const rL  = bsp(-ovL,  0,   wallH + roofPitchH);
      const rR  = bsp( ovL,  0,   wallH + roofPitchH);

      const slopes = [
        { r0: rR, r1: rL, e0: eBR, e1: eBL, order: -cosA, shade: 0.22 },
        { r0: rL, r1: rR, e0: eFL, e1: eFR, order:  cosA, shade: 0.00 }
      ];
      slopes.sort((a, b) => a.order - b.order);

      for (const sl of slopes) {
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(sl.r0[0], sl.r0[1]); ctx.lineTo(sl.r1[0], sl.r1[1]);
        ctx.lineTo(sl.e1[0], sl.e1[1]); ctx.lineTo(sl.e0[0], sl.e0[1]);
        ctx.closePath();
        ctx.fillStyle = fallbackRoof;
        ctx.fill();

        if (roofTex) {
          ctx.clip();
          const ux = sl.r1[0] - sl.r0[0], uy = sl.r1[1] - sl.r0[1];
          const vx = sl.e0[0] - sl.r0[0], vy = sl.e0[1] - sl.r0[1];
          ctx.transform(ux / roofTex.width, uy / roofTex.width, vx / roofTex.height, vy / roofTex.height, sl.r0[0], sl.r0[1]);
          ctx.drawImage(roofTex, 0, 0);
        }
        if (sl.shade > 0) {
          ctx.fillStyle = `rgba(10, 14, 22, ${sl.shade})`;
          ctx.fill();
        }
        ctx.strokeStyle = trimCol;
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.restore();
      }

      ctx.strokeStyle = trimCol;
      ctx.lineWidth = 2.0;
      ctx.beginPath(); ctx.moveTo(rL[0], rL[1]); ctx.lineTo(rR[0], rR[1]); ctx.stroke();
    } else {
      const eBL = bsp(-ovL, -ovW, wallH - 0.8), eBR = bsp(ovL, -ovW, wallH - 0.8);
      const eFR = bsp(ovL,   ovW, wallH - 0.8), eFL = bsp(-ovL,  ovW, wallH - 0.8);
      const ridgeSpan = Math.max(0, (ovL - ovW * 0.75));
      const rL = bsp(-ridgeSpan, 0, wallH + roofPitchH);
      const rR = bsp( ridgeSpan, 0, wallH + roofPitchH);

      const hipFaces = [
        { pts: [rR, rL, eBL, eBR], e0: eBR, e1: eBL, rMid: [(rL[0] + rR[0]) * 0.5, (rL[1] + rR[1]) * 0.5], order: -cosA, shade: 0.24 },
        { pts: [rL, rR, eFR, eFL], e0: eFL, e1: eFR, rMid: [(rL[0] + rR[0]) * 0.5, (rL[1] + rR[1]) * 0.5], order:  cosA, shade: 0.02 },
        { pts: [rR, rR, eBR, eFR], e0: eFR, e1: eBR, rMid: rR, order:  sinA, shade: 0.12 },
        { pts: [rL, rL, eFL, eBL], e0: eBL, e1: eFL, rMid: rL, order: -sinA, shade: 0.16 }
      ];
      hipFaces.sort((a, b) => a.order - b.order);

      for (const hf of hipFaces) {
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(hf.pts[0][0], hf.pts[0][1]);
        ctx.lineTo(hf.pts[1][0], hf.pts[1][1]);
        ctx.lineTo(hf.pts[2][0], hf.pts[2][1]);
        ctx.lineTo(hf.pts[3][0], hf.pts[3][1]);
        ctx.closePath();
        ctx.fillStyle = fallbackRoof;
        ctx.fill();

        if (roofTex) {
          ctx.clip();
          const ux = hf.e1[0] - hf.e0[0], uy = hf.e1[1] - hf.e0[1];
          const eMidX = (hf.e0[0] + hf.e1[0]) * 0.5, eMidY = (hf.e0[1] + hf.e1[1]) * 0.5;
          const vx = eMidX - hf.rMid[0], vy = eMidY - hf.rMid[1];
          ctx.transform(
            ux / roofTex.width, uy / roofTex.width,
            vx / roofTex.height, vy / roofTex.height,
            hf.rMid[0] - ux * 0.5, hf.rMid[1] - uy * 0.5
          );
          ctx.drawImage(roofTex, 0, 0);
        }
        if (hf.shade > 0) {
          ctx.fillStyle = `rgba(10, 14, 22, ${hf.shade})`;
          ctx.fill();
        }
        ctx.strokeStyle = trimCol;
        ctx.lineWidth = 1.1;
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  if (opts.smoke) {
    const topSmokeY = -(wallH + roofPitchH) * heightScale;
    const tSmk = ((game && game.time) || 0) * 0.04 + wx * 0.1;
    for (let s = 0; s < 3; s++) {
      const prog = ((tSmk + s * 0.33) % 1);
      const sx = (opts.smokeOffX || 0) + Math.cos(((window.wind && wind.angle) || 0) + ct.rot) * (prog * 16);
      const sy = topSmokeY - 3 - prog * 22;
      ctx.fillStyle = `rgba(226, 232, 240, ${(1 - prog) * 0.38})`;
      ctx.beginPath(); ctx.arc(sx, sy, 3.0 + prog * 5.2, 0, Math.PI * 2); ctx.fill();
    }
  }

  ctx.restore();
};

window.drawWorldStructureFire25D = function(ctx, wx, wy, baseZ = 18, scale = 1.0, tierKey = 'medium', seed = 0) {
  const tTick = (window.game && game.time) || 0;
  const floatFrame = tTick * 0.22 + seed * 2.1;
  const wAng = ((window.wind && wind.angle) || 0) + getCurrentCameraTransform().rot;

  ctx.save();
  applyUprightBillboardTransform(ctx, wx, wy, (seed % 2 === 1), baseZ);

  // Aufsteigende dunkle Rauchfahne über brennenden Gebäuden/Festungen
  if (tierKey !== 'ghost') {
    const smokeCount = tierKey === 'inferno' ? 4 : (tierKey === 'medium' ? 3 : 2);
    for (let s = 0; s < smokeCount; s++) {
      const prog = (((tTick * 0.026) + seed * 0.37 + s / smokeCount) % 1);
      const sx = Math.cos(wAng) * (prog * 22 * scale) + Math.sin(tTick * 0.05 + s) * 2.5;
      const sy = -(18 + prog * 44) * scale;
      const sr = (5.5 + prog * 11.5) * scale;
      ctx.fillStyle = `rgba(24, 28, 36, ${((1 - prog) * (tierKey === 'inferno' ? 0.56 : 0.40)).toFixed(3)})`;
      ctx.beginPath(); ctx.arc(sx, sy, sr, 0, Math.PI * 2); ctx.fill();
    }
  }

  // Warmer Feuerschein + 8-Phasen-Crossfade-Feuer aus FIRE_FX_ATLAS
  const fw = 36 * scale, fh = 45 * scale;
  if (!window.drawBlendedFireFx || !drawBlendedFireFx(ctx, tierKey, floatFrame, 0, 0, fw, fh, 1.0)) {
    const spr = window.getFireFxSprite ? getFireFxSprite(tierKey, Math.floor(floatFrame % 8)) : null;
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    if (spr) {
      ctx.drawImage(spr, -fw * 0.5, -fh * 0.90, fw, fh);
    } else {
      ctx.fillStyle = tierKey === 'ghost' ? 'rgba(52, 211, 153, 0.85)' : 'rgba(249, 115, 22, 0.88)';
      ctx.beginPath(); ctx.arc(0, -10 * scale, 10 * scale, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }
  ctx.restore();
};

// ============================================================================
// 2. PROPORTIONAL GEKACHELTER 2.5D-PIER MIT STÜTZPFÄHLEN & POLLERN
// ============================================================================
window.drawTextured25DPier = function(ctx, wx, wy, seaAngle, lengthOut, widthAcross, heightZ, topTex, sideTex, headTex = null, baseZ = 0) {
  const ct = getCurrentCameraTransform();
  const centerDist = lengthOut * 0.5;
  const cx = wx + Math.cos(seaAngle) * centerDist;
  const cy = wy + Math.sin(seaAngle) * centerDist;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(seaAngle);
  ctx.fillStyle = 'rgba(1, 8, 18, 0.44)';
  ctx.fillRect(-lengthOut * 0.5, -widthAcross * 0.54, lengthOut + 5, widthAcross * 1.08);
  ctx.restore();

  drawTextured25DBox(ctx, cx, cy, {
    len: lengthOut,
    wid: widthAcross,
    h: heightZ,
    baseZ,
    angle: seaAngle,
    frontTex: sideTex,
    sideTex: sideTex,
    backTex: sideTex,
    roofTex: topTex,
    roofStyle: 'flat',
    tileFlat: true,
    openStructure: true,
    roofOverhang: 1.0,
    noShadow: true,
    wallColor: '#4b3621',
    roofColor: '#6b4423'
  });

  if (headTex) {
    const hx = wx + Math.cos(seaAngle) * (lengthOut - widthAcross * 0.32);
    const hy = wy + Math.sin(seaAngle) * (lengthOut - widthAcross * 0.32);
    drawTextured25DBox(ctx, hx, hy, {
      len: widthAcross * 1.28,
      wid: widthAcross * 1.38,
      h: heightZ + 1.5,
      baseZ,
      angle: seaAngle,
      frontTex: sideTex,
      sideTex: sideTex,
      roofTex: headTex,
      roofStyle: 'flat',
      openStructure: true,
      roofOverhang: 1.0,
      noShadow: true,
      wallColor: '#4b3621',
      roofColor: '#6b4423'
    });
  }

  const sideAng = seaAngle + Math.PI * 0.5;
  for (const frac of [0.26, 0.58, 0.90]) {
    for (const sgn of [-1, 1]) {
      const bx = wx + Math.cos(seaAngle) * (lengthOut * frac) + Math.cos(sideAng) * (sgn * widthAcross * 0.43);
      const by = wy + Math.sin(seaAngle) * (lengthOut * frac) + Math.sin(sideAng) * (sgn * widthAcross * 0.43);
      ctx.save();
      applyUprightBillboardTransform(ctx, bx, by, false, baseZ + heightZ);
      ctx.fillStyle = '#291d12';
      ctx.fillRect(-1.7, -4.4, 3.4, 4.4);
      ctx.fillStyle = '#92400e';
      ctx.beginPath(); ctx.ellipse(0, -4.4, 2.1, 2.1 * ct.tilt, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
  }
};

// ============================================================================
// 3. NAHTLOS VERBUNDENER 2.5D-LEUCHTTURM (6 Nationen)
// ============================================================================
const LIGHTHOUSE_FACTION_ATLAS = {
  spain:       { sheet: 'lh_1', row: 0, wallCol: '#d6c5a3', trimCol: '#a89374', roofCol: '#92400e', domeCol: '#92400e' },
  england:     { sheet: 'lh_1', row: 1, wallCol: '#cbd5e1', trimCol: '#94a3b8', roofCol: '#1e293b', domeCol: '#1e3a5f' },
  france:      { sheet: 'lh_1', row: 2, wallCol: '#e7e5e4', trimCol: '#a8a29e', roofCol: '#1e3a8a', domeCol: '#1e3a8a' },
  netherlands: { sheet: 'lh_2', row: 0, wallCol: '#c2410c', trimCol: '#d6c7ae', roofCol: '#15803d', domeCol: '#292524' },
  denmark:     { sheet: 'lh_2', row: 1, wallCol: '#e7e5e4', trimCol: '#991b1b', roofCol: '#0f766e', domeCol: '#065f46' },
  pirates:     { sheet: 'lh_2', row: 2, wallCol: '#57534e', trimCol: '#44403c', roofCol: '#451a03', domeCol: '#27272a' }
};

function drawOctagonalPrismTier(ctx, ct, heightScale, z0, z1, r0, r1, fillCol, tex, topRingCol = null) {
  const y0 = -z0 * heightScale;
  const y1 = -z1 * heightScale;
  const tierH = Math.max(1, y0 - y1);
  const sides = 10;
  const facets = [];

  for (let i = 0; i < sides; i++) {
    const a0 = (i / sides) * Math.PI * 2 + ct.rot;
    const a1 = ((i + 1) / sides) * Math.PI * 2 + ct.rot;
    const midA = (a0 + a1) * 0.5;
    const vis = Math.sin(midA);
    if (vis < -0.18) continue;
    facets.push({
      a0, a1, vis,
      shade: Math.max(0, Math.min(0.40, 0.19 - Math.cos(midA + 0.7) * 0.22)),
      uFrac: (i % 2) * 0.5
    });
  }
  facets.sort((a, b) => a.vis - b.vis);

  for (const f of facets) {
    const bx0 = Math.cos(f.a0) * r0, by0 = Math.sin(f.a0) * r0 * ct.tilt + y0;
    const bx1 = Math.cos(f.a1) * r0, by1 = Math.sin(f.a1) * r0 * ct.tilt + y0;
    const tx1 = Math.cos(f.a1) * r1, ty1 = Math.sin(f.a1) * r1 * ct.tilt + y1;
    const tx0 = Math.cos(f.a0) * r1, ty0 = Math.sin(f.a0) * r1 * ct.tilt + y1;

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(tx0, ty0 - 0.5); ctx.lineTo(tx1, ty1 - 0.5);
    ctx.lineTo(bx1, by1 + 0.6); ctx.lineTo(bx0, by0 + 0.6);
    ctx.closePath();
    ctx.fillStyle = fillCol;
    ctx.fill();

    if (tex) {
      ctx.clip();
      const vx = bx1 - bx0, vy = by1 - by0;
      ctx.transform(
        (vx * 2.0) / tex.width, (vy * 2.0) / tex.width,
        0, (tierH * 1.14) / tex.height,
        tx0 - vx * f.uFrac * 2, ty0 - tierH * 0.06
      );
      ctx.drawImage(tex, 0, 0);
    }
    if (f.shade > 0.01) {
      ctx.fillStyle = `rgba(8, 12, 20, ${f.shade})`;
      ctx.fill();
    }
    ctx.restore();
  }

  if (topRingCol) {
    ctx.fillStyle = topRingCol;
    ctx.strokeStyle = 'rgba(28, 25, 23, 0.42)';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.ellipse(0, y1, r1, r1 * ct.tilt, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
}

window.drawVolumetric25DLighthouse = function(ctx, lx, ly, baseZ, alive, isNight, coastRot = 0, faction = 'england') {
  const ct = getCurrentCameraTransform();
  const heightScale = Math.max(0.56, 1.0 - Math.max(0, (ct.tilt - 0.62) * 1.1));
  const spec = LIGHTHOUSE_FACTION_ATLAS[faction] || LIGHTHOUSE_FACTION_ATLAS.england;

  const platTex  = getEnvAtlasCell(spec.sheet, spec.row, 0) || getSeamlessRoofCell('piers_stone', 0, 1);
  const towerTex = getEnvAtlasCell(spec.sheet, spec.row, alive ? 1 : 3);

  // Wärterhaus steht ebenerdig NEBEN dem Turmsockel (tiefensortiert nach ct.rot!)
  const landAng = coastRot - Math.PI * 0.5;
  const keepX = lx + Math.cos(landAng) * 26;
  const keepY = ly + Math.sin(landAng) * 26;
  const keepDepth = keepX * Math.sin(ct.rot) + keepY * Math.cos(ct.rot);
  const towerDepth = lx * Math.sin(ct.rot) + ly * Math.cos(ct.rot);

  const drawKeeperHouse = () => {
    drawTextured25DBox(ctx, keepX, keepY, {
      len: 26, wid: 22, h: 19, baseZ, angle: coastRot,
      frontTex: towerTex, sideTex: towerTex, roofTex: platTex,
      roofStyle: 'gable', litAtNight: alive, wallColor: spec.wallCol, roofColor: spec.roofCol
    });
  };

  const drawMainLighthouseTower = () => {
    // 1. Quadratisches Naturstein-Fundament
    drawTextured25DBox(ctx, lx, ly, {
      len: 38, wid: 38, h: 13, baseZ, angle: coastRot,
      frontTex: towerTex, sideTex: towerTex, roofTex: platTex,
      roofStyle: 'flat', wallColor: spec.wallCol, roofColor: spec.trimCol
    });

    ctx.save();
    applyUprightBillboardTransform(ctx, lx, ly, false, baseZ + 13);

    // 2. Achteckiger Sockelkragen (verbindet Quadersockel bündig mit dem Rundturm!)
    drawOctagonalPrismTier(ctx, ct, heightScale, 0, 5.5, 15.6, 13.6, spec.trimCol, towerTex, spec.wallCol);

    if (!alive) {
      drawOctagonalPrismTier(ctx, ct, heightScale, 5.0, 21, 13.4, 11.4, spec.wallCol, towerTex, '#292524');
      ctx.restore();
      drawWorldStructureFire25D(ctx, lx, ly, baseZ + 32, 0.92, 'medium', Math.round(lx));
      return;
    }

    // 3. Unterer Turmschaft + 3D-Steingesims (ohne flache graue Fremdscheibe!)
    drawOctagonalPrismTier(ctx, ct, heightScale, 5.0, 26.5, 13.3, 11.2, spec.wallCol, towerTex, null);
    drawOctagonalPrismTier(ctx, ct, heightScale, 26.0, 29.2, 12.1, 12.1, spec.trimCol, null, spec.wallCol);

    // 4. Oberer Turmschaft + auskragende 3D-Wachgalerie
    drawOctagonalPrismTier(ctx, ct, heightScale, 28.6, 48.0, 10.9, 9.1, spec.wallCol, towerTex, null);
    drawOctagonalPrismTier(ctx, ct, heightScale, 47.4, 50.8, 9.6, 11.6, spec.trimCol, null, spec.wallCol);

    // Schmiedeeisernes Galerie-Geländer
    const galY = -50.8 * heightScale;
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 1.05;
    for (let r = 0; r < 10; r++) {
      const ra = (r / 10) * Math.PI * 2 + ct.rot;
      const rx = Math.cos(ra) * 10.9;
      const ry = Math.sin(ra) * 10.9 * ct.tilt;
      ctx.beginPath(); ctx.moveTo(rx, galY + ry); ctx.lineTo(rx, galY + ry - 4.2 * heightScale); ctx.stroke();
    }
    ctx.beginPath();
    ctx.ellipse(0, galY - 4.2 * heightScale, 10.9, 10.9 * ct.tilt, 0, 0, Math.PI * 2);
    ctx.stroke();

    // 5. Verglastes 3D-Messing-Laternenhaus + Leuchtfeuerkern
    const lanCol = (isNight || faction === 'pirates') ? 'rgba(254, 240, 138, 0.92)' : 'rgba(186, 230, 253, 0.78)';
    drawOctagonalPrismTier(ctx, ct, heightScale, 50.3, 60.2, 7.6, 7.3, lanCol, null, spec.domeCol);

    const fireY = -55.2 * heightScale;
    if (isNight || faction === 'pirates' || (window.game && (game.fogIntensity || 0) > 0.15)) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const glowR = 14 + Math.sin(((game && game.time) || 0) * 0.12 + lx) * 2;
      const gGrad = ctx.createRadialGradient(0, fireY, 1.5, 0, fireY, glowR);
      gGrad.addColorStop(0, '#ffffff');
      gGrad.addColorStop(0.45, faction === 'pirates' ? 'rgba(251, 146, 60, 0.80)' : 'rgba(254, 240, 138, 0.80)');
      gGrad.addColorStop(1, 'rgba(245, 158, 11, 0)');
      ctx.fillStyle = gGrad;
      ctx.beginPath(); ctx.arc(0, fireY, glowR, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }

    // Vertikale Messingstreben am Laternenhaus
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 1.1;
    for (let m = 0; m < 6; m++) {
      const ma = (m / 6) * Math.PI * 2 + ct.rot;
      if (Math.sin(ma) < -0.2) continue;
      ctx.beginPath();
      ctx.moveTo(Math.cos(ma) * 7.5, -50.5 * heightScale + Math.sin(ma) * 7.5 * ct.tilt);
      ctx.lineTo(Math.cos(ma) * 7.2, -60.2 * heightScale + Math.sin(ma) * 7.2 * ct.tilt);
      ctx.stroke();
    }

    // 6. Kuppeldach + goldene Wetterspitze
    drawOctagonalPrismTier(ctx, ct, heightScale, 59.8, 64.5, 8.2, 4.4, spec.domeCol, null, spec.domeCol);
    drawOctagonalPrismTier(ctx, ct, heightScale, 64.2, 67.5, 4.4, 1.1, spec.domeCol, null, null);
    ctx.strokeStyle = '#eab308';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, -67.2 * heightScale);
    ctx.lineTo(0, -73.0 * heightScale);
    ctx.stroke();

    ctx.restore();
  };

  if (keepDepth < towerDepth) {
    drawKeeperHouse();
    drawMainLighthouseTower();
  } else {
    drawMainLighthouseTower();
    drawKeeperHouse();
  }
};

window.drawPortLighthouse = function(ctx, p) {
  if (!p.hasLighthouse || p.lighthouseX === undefined) return;
  const lx = p.lighthouseX, ly = p.lighthouseY;
  const alive = (p.lighthouseHp === undefined ? 680 : p.lighthouseHp) > 0;
  const night = typeof isNightTime === 'function' && isNightTime();
  const fogVis = (window.game && (game.fogIntensity || 0) > 0.18);
  const wb = getActiveWorldBounds();
  let lhZ = 0;
  for (const l of wb.lands) {
    if (!l.isGhostIsle && pointInPolygon(lx, ly, l.pts)) { lhZ = getLandElevationAt(l, lx, ly); break; }
  }

  if (alive && (night || fogVis)) {
    const beamRange = 1280;
    const spread = 0.21;
    const bAng = p.beamAngle || 0;
    const [upX, upY] = getWorldUpOffset25D(lhZ + 65);
    const beamAlpha = night ? 0.48 : Math.min(0.35, (game.fogIntensity || 0) * 0.45);
    ctx.save();
    ctx.translate(lx + upX, ly + upY);
    ctx.globalCompositeOperation = 'lighter';
    ctx.rotate(bAng);
    const grad = ctx.createRadialGradient(0, 0, 12, 0, 0, beamRange);
    grad.addColorStop(0, `rgba(254, 240, 138, ${beamAlpha.toFixed(2)})`);
    grad.addColorStop(0.38, `rgba(253, 224, 71, ${(beamAlpha * 0.5).toFixed(2)})`);
    grad.addColorStop(1, 'rgba(253, 224, 71, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, beamRange, -spread, spread); ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  drawVolumetric25DLighthouse(ctx, lx, ly, lhZ, alive, night, p.coastRotation || 0, p.faction || 'england');
};

// ============================================================================
// 4. V4-2.5D-URWALDDÄCHER, PALMENHAINE, VULKANE & 14-SCHICHTEN-INSELRELIEF
// ============================================================================
window.drawStacked25DTerrain = function(ctx, wx, wy, radius, kind = 'mountain', seed = 1, baseZ = 0) {
  const ct = getCurrentCameraTransform();
  const heightScale = Math.max(0.55, 1.0 - Math.max(0, (ct.tilt - 0.62) * 1.1));

  const footSpr    = getEnvAtlasCell('env_terrain', 0, 0);
  const ridgeSpr   = getEnvAtlasCell('env_terrain', 0, 1);
  const volcSlope  = getEnvAtlasCell('env_terrain', 0, 2);
  const volcLava   = getEnvAtlasCell('env_terrain', 0, 3);
  const mayaBase   = getEnvAtlasCell('env_terrain', 1, 2);
  const mayaTop    = getEnvAtlasCell('env_terrain', 1, 3);
  const boulderSpr = getEnvAtlasCell('jungle_dense', 2, 2);

  ctx.save();
  applyUprightBillboardTransform(ctx, wx, wy, false, baseZ);

  if (kind === 'cliff') {
    const spr = boulderSpr || ridgeSpr;
    ctx.save();
    ctx.scale(1, ct.tilt);
    ctx.rotate(seed * 1.3);
    if (spr) ctx.drawImage(spr, -radius, -radius, radius * 2, radius * 2);
    ctx.restore();
    ctx.restore();
    return;
  }

  const layers = kind === 'volcano'
    ? [
        { z: 0,  r: radius * 1.28, spr: footSpr,   col: '#2d5a27', rot: seed * 0.7 },
        { z: 12, r: radius * 1.04, spr: volcSlope, col: '#292524', rot: seed * 1.1 },
        { z: 26, r: radius * 0.80, spr: volcSlope, col: '#1c1917', rot: seed * 1.9 },
        { z: 40, r: radius * 0.60, spr: volcSlope, col: '#1c1917', rot: seed * 2.5 },
        { z: 52, r: radius * 0.44, spr: volcLava,  col: '#ea580c', rot: ((game && game.time) || 0) * 0.002 }
      ]
    : (kind === 'maya_pyramid'
      ? [
          { z: 0,  r: radius * 1.05, spr: mayaBase, col: '#78716c', rot: ct.rot },
          { z: 15, r: radius * 0.76, spr: mayaBase, col: '#a8a29e', rot: ct.rot },
          { z: 30, r: radius * 0.50, spr: mayaTop,  col: '#d6d3d1', rot: ct.rot }
        ]
      : [
          { z: 0,  r: radius * 1.16, spr: footSpr, col: '#2d5a27', rot: seed * 0.5 },
          { z: 10, r: radius * 0.90, spr: footSpr, col: '#365314', rot: seed * 1.4 },
          { z: 20, r: radius * 0.62, spr: boulderSpr || ridgeSpr, col: '#4d5d43', rot: seed * 2.2 }
        ]);

  for (let i = 0; i < layers.length; i++) {
    const L = layers[i];
    const yOff = -L.z * heightScale;
    ctx.save();
    ctx.translate(0, yOff);
    ctx.scale(1, ct.tilt);
    ctx.rotate(L.rot);
    if (L.spr) ctx.drawImage(L.spr, -L.r, -L.r, L.r * 2, L.r * 2);
    else { ctx.fillStyle = L.col; ctx.beginPath(); ctx.arc(0, 0, L.r * 0.85, 0, Math.PI * 2); ctx.fill(); }
    ctx.restore();
  }

  if (kind === 'volcano') {
    const topY = -52 * heightScale;
    const pulse = 0.55 + 0.35 * Math.sin(((game && game.time) || 0) * 0.08 + seed);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const lg = ctx.createRadialGradient(0, topY, 2, 0, topY, radius * 0.46);
    lg.addColorStop(0, `rgba(254, 240, 138, ${pulse})`);
    lg.addColorStop(0.5, `rgba(234, 88, 12, ${pulse * 0.65})`);
    lg.addColorStop(1, 'rgba(234, 88, 12, 0)');
    ctx.fillStyle = lg;
    ctx.beginPath(); ctx.ellipse(0, topY, radius * 0.44, radius * 0.44 * ct.tilt, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  ctx.restore();
};

window.drawStacked25DForest = function(ctx, wx, wy, size, isPalm = false, seed = 1, baseZ = 0, clusterKey = null) {
  const defaultRain = ['rain_mahogany', 'rain_ceiba', 'rain_hillside', 'rain_highland'];
  const defaultPalm = ['palm_coconut', 'palm_oasis', 'palm_beach', 'mangrove_dome'];
  const cKey = clusterKey || (isPalm ? defaultPalm[seed % 4] : defaultRain[seed % 4]);
  const spr = window.getJungleCluster25DSprite ? getJungleCluster25DSprite(cKey) : null;
  if (!spr) return false;

  const ct = getCurrentCameraTransform();
  // Sanfte Passatwind-Wiegebewegung in den Baumkronen (ohne 90°-Stauchung und ohne Verdrehen des Sonnenwinkels!)
  const gust = Math.sin(((window.game && game.time) || 0) * 0.036 + wx * 0.012 + wy * 0.014) * (isPalm ? 2.1 : 1.3);
  const drawW = size * 1.16;
  const drawH = drawW * (spr.height / Math.max(1, spr.width));

  ctx.save();
  applyUprightBillboardTransform(ctx, wx, wy, false, baseZ);

  // Weicher gerichteter Ambient-Occlusion-Kronenschatten nach rechts-unten (passend zum Licht von links-oben!)
  ctx.fillStyle = cKey === 'savanna_acacia' ? 'rgba(20, 36, 10, 0.28)' : 'rgba(4, 18, 9, 0.42)';
  ctx.beginPath();
  ctx.ellipse(drawW * 0.05, 2, drawW * 0.44, drawW * 0.27 * Math.min(1, ct.tilt * 1.25), 0, 0, Math.PI * 2);
  ctx.fill();

  // Aufrechtes 55°-2.5D-Waldcluster mit ovalem Fuß exakt auf der Inseloberfläche verankert!
  ctx.transform(1, 0, gust * 0.014, 1, gust * 0.35, 0);
  ctx.drawImage(spr, -drawW * 0.5, -drawH * 0.80, drawW, drawH);

  ctx.restore();
  return true;
};

function renderContourRingsDirectly(targetCtx, land, ct) {
  const rings = land.contourRings;
  if (!rings || rings.length === 0) return;

  const sunVecX = -0.65 * Math.cos(ct.rot) - 0.76 * Math.sin(ct.rot);
  const sunVecY =  0.65 * Math.sin(ct.rot) - 0.76 * Math.cos(ct.rot);
  const span = Math.max(180, Math.min(900, (land.bbox.maxX - land.bbox.minX) * 0.38));

  targetCtx.save();
  targetCtx.lineJoin = 'round';
  targetCtx.lineCap = 'round';

  for (let k = 0; k < rings.length; k++) {
    const ring = rings[k];
    const f = ring.frac;
    const [upX, upY] = getWorldUpOffset25D(ring.z);
    const rPts = ring.pts;

    let baseR, baseG, baseB;
    if (land.isGhostIsle) {
      baseR = Math.round(12 - f * 9);
      baseG = Math.round(52 - f * 28);
      baseB = Math.round(44 - f * 22);
    } else {
      baseR = Math.round(78 - f * 54);
      baseG = Math.round(130 - f * 67);
      baseB = Math.round(59 - f * 29);
    }

    const litCol  = `rgb(${Math.min(255, baseR + 16)}, ${Math.min(255, baseG + 18)}, ${Math.min(255, baseB + 10)})`;
    const midCol  = `rgb(${baseR}, ${baseG}, ${baseB})`;
    const darkCol = `rgb(${Math.max(4, baseR - 16)}, ${Math.max(10, baseG - 18)}, ${Math.max(6, baseB - 10)})`;

    const gx0 = land.cx + upX + sunVecX * span;
    const gy0 = land.cy + upY + sunVecY * span;
    const gx1 = land.cx + upX - sunVecX * span;
    const gy1 = land.cy + upY - sunVecY * span;
    const slopeGrad = targetCtx.createLinearGradient(gx0, gy0, gx1, gy1);
    slopeGrad.addColorStop(0.0, litCol);
    slopeGrad.addColorStop(0.52, midCol);
    slopeGrad.addColorStop(1.0, darkCol);

    targetCtx.beginPath();
    for (let i = 0; i < rPts.length; i++) {
      const px = rPts[i][0] + upX, py = rPts[i][1] + upY;
      if (i === 0) targetCtx.moveTo(px, py); else targetCtx.lineTo(px, py);
    }
    targetCtx.closePath();

    targetCtx.strokeStyle = `rgba(${baseR}, ${baseG}, ${baseB}, 0.52)`;
    targetCtx.lineWidth = 20;
    targetCtx.stroke();

    targetCtx.fillStyle = slopeGrad;
    targetCtx.fill();
  }

  // Organische Waldboden-Humus- & Savannen-Schattierung direkt im gecachten Insel-Relief (0 FPS-Kosten!):
  // Verhindert das Durchscheinen nackter hellgrüner „Golfplatz-Ringe“ zwischen überlappenden Urwald-Clustern!
  if (!land.isGhostIsle && Array.isArray(land.forestZones) && land.forestZones.length > 0) {
    targetCtx.save();
    // Auf die äußerste Grasnarbe clippen, damit kein Waldschatten auf den weißen Sandstrand läuft
    targetCtx.beginPath();
    const outerPts = rings[0].pts;
    const [u0x, u0y] = getWorldUpOffset25D(rings[0].z);
    for (let i = 0; i < outerPts.length; i++) {
      const px = outerPts[i][0] + u0x, py = outerPts[i][1] + u0y;
      if (i === 0) targetCtx.moveTo(px, py); else targetCtx.lineTo(px, py);
    }
    targetCtx.closePath();
    targetCtx.clip();

    for (const fz of land.forestZones) {
      const zElev = getLandElevationAt(land, fz.x, fz.y);
      const [ux, uy] = getWorldUpOffset25D(zElev);
      const cx = fz.x + ux, cy = fz.y + uy;
      const maxR = Math.max(fz.rx, fz.ry) * 1.15;
      const fg = targetCtx.createRadialGradient(cx, cy, maxR * 0.12, cx, cy, maxR);
      if (fz.isSavanna) {
        fg.addColorStop(0.0, 'rgba(138, 132, 62, 0.42)');
        fg.addColorStop(0.6, 'rgba(116, 124, 56, 0.22)');
        fg.addColorStop(1.0, 'rgba(116, 124, 56, 0)');
      } else {
        fg.addColorStop(0.0, 'rgba(12, 38, 18, 0.62)');
        fg.addColorStop(0.58, 'rgba(18, 52, 24, 0.38)');
        fg.addColorStop(1.0, 'rgba(18, 52, 24, 0)');
      }
      targetCtx.save();
      targetCtx.translate(cx, cy);
      targetCtx.rotate(fz.rot || 0);
      targetCtx.scale(1, fz.ry / Math.max(1, fz.rx));
      targetCtx.fillStyle = fg;
      targetCtx.beginPath();
      targetCtx.arc(0, 0, maxR, 0, Math.PI * 2);
      targetCtx.fill();
      targetCtx.restore();
    }
    targetCtx.restore();
  }

  targetCtx.restore();
}

function ensureLandEnv25dItemsBuilt(land) {
  if (land.env25dItems) return land.env25dItems;
  const list = [];
  const nearSettlement = (tx, ty) => {
    if (typeof PORTS !== 'undefined') {
      for (const p of PORTS) {
        const sAng = p.seaAngle !== undefined ? p.seaAngle : 0;
        const townCx = p.x - Math.cos(sAng) * 145;
        const townCy = p.y - Math.sin(sAng) * 145;
        if (Math.hypot(tx - p.x, ty - p.y) < 265 || Math.hypot(tx - townCx, ty - townCy) < 325) return true;
        if (p.hasLighthouse && p.lighthouseX !== undefined && Math.hypot(tx - p.lighthouseX, ty - p.lighthouseY) < 92) return true;
      }
    }
    if (typeof FISHING_VILLAGES !== 'undefined' && FISHING_VILLAGES.some(fv => Math.hypot(tx - fv.x, ty - fv.y) < 175)) return true;
    if (typeof BASE_PLOTS !== 'undefined' && BASE_PLOTS.some(bp => Math.hypot(tx - bp.x, ty - bp.y) < 235)) return true;
    if (typeof GHOST_ENCLAVE !== 'undefined' && Math.hypot(tx - GHOST_ENCLAVE.x, ty - GHOST_ENCLAVE.y) < 230) return true;
    if (typeof WOLOLO_SHRINE !== 'undefined' && Math.hypot(tx - WOLOLO_SHRINE.x, ty - WOLOLO_SHRINE.y) < 185) return true;
    return false;
  };

  (land.hills || []).slice(0, 6).forEach((h, idx) => {
    if (nearSettlement(h.x, h.y)) return;
    const z = getLandElevationAt(land, h.x, h.y);
    if (h.hasPeak && idx === 0 && h.r > 52) {
      list.push({ type: 'volcano', x: h.x, y: h.y, sz: Math.min(92, h.r * 1.42), seed: idx + 1, z, isAnimated: true });
    } else if (idx % 2 === 0) {
      list.push({ type: 'mountain', x: h.x, y: h.y, sz: Math.min(72, h.r * 1.20), seed: idx + 3, z, isAnimated: false });
    }
  });

  (land.rocks || []).slice(0, 12).forEach((rk, idx) => {
    if (!nearSettlement(rk.x, rk.y)) {
      list.push({ type: 'cliff', x: rk.x, y: rk.y, sz: 24 + (idx % 4) * 6, seed: idx + 5, z: getLandElevationAt(land, rk.x, rk.y), isAnimated: false });
    }
  });

  (land.trees || []).forEach((trObj, idx) => {
    if (!nearSettlement(trObj.x, trObj.y)) {
      const z = getLandElevationAt(land, trObj.x, trObj.y);
      list.push({
        type: 'forest',
        isPalm: !!trObj.isPalm,
        clusterKey: trObj.clusterKey || null,
        x: trObj.x, y: trObj.y,
        sz: trObj.sz || (trObj.isPalm ? (84 + (idx % 4) * 8) : (104 + (idx % 5) * 10)),
        seed: idx + 1,
        z,
        // Nur ausgewählte Küstenpalmen wiegen sich live im Wind; der massive dichte Urwald wird 100% ins Offscreen-Inselcanvas gebacken!
        isAnimated: !!(trObj.isPalm && idx % 3 === 0)
      });
    }
  });
  land.env25dItems = list;
  land.dynamicEnvItems = list.filter(it => it.isAnimated);
  land._lastSortRot = null;
  return list;
}

// Zeichnet ein Waldcluster statisch (ohne pro-Frame-Wind-Shear) direkt ins Offscreen-Insel-Canvas!
function bakeStatic25DForestIntoCache(cctx, wx, wy, size, isPalm, seed, baseZ, clusterKey, ct) {
  const defaultRain = ['rain_mahogany', 'rain_ceiba', 'rain_hillside', 'rain_highland'];
  const defaultPalm = ['palm_coconut', 'palm_oasis', 'palm_beach', 'mangrove_dome'];
  const cKey = clusterKey || (isPalm ? defaultPalm[seed % 4] : defaultRain[seed % 4]);
  const spr = window.getJungleCluster25DSprite ? getJungleCluster25DSprite(cKey) : null;
  if (!spr) return;

  const drawW = size * 1.16;
  const drawH = drawW * (spr.height / Math.max(1, spr.width));
  cctx.save();
  applyUprightBillboardTransform(cctx, wx, wy, false, baseZ);
  cctx.fillStyle = cKey === 'savanna_acacia' ? 'rgba(20, 36, 10, 0.28)' : 'rgba(4, 18, 9, 0.42)';
  cctx.beginPath();
  cctx.ellipse(drawW * 0.05, 2, drawW * 0.44, drawW * 0.27 * Math.min(1, ct.tilt * 1.25), 0, 0, Math.PI * 2);
  cctx.fill();
  cctx.drawImage(spr, -drawW * 0.5, -drawH * 0.80, drawW, drawH);
  cctx.restore();
}

// v0.7.3 OFFSCREEN-INSEL- & URWALD-BAKING:
// Backt Sandstrand, Küstengras, 14 Höhenstufen, Klippen, Berge UND den gesamten dichten 2.5D-Urwald
// pro Insel in ein einziges gecachtes Canvas -> 1 einzelner GPU-`drawImage`-Aufruf pro Frame!
// v0.7.11a SPEICHER-SCHONENDER LRU-CANVAS-POOL FUER INSELN (MAX 8) & STAEDTE (MAX 10)
const ISLAND_CACHE_LRU_MAX = 8;
const PORT_CACHE_LRU_MAX   = 10;
const _islandCacheLruList  = [];
const _portCacheLruList    = [];

window.touchIslandLruCanvas = function(land, reqW, reqH) {
  const existingIdx = _islandCacheLruList.indexOf(land);
  if (existingIdx !== -1) _islandCacheLruList.splice(existingIdx, 1);
  _islandCacheLruList.push(land);

  let sizeChanged = false;
  if (!land._contourCacheCanvas) {
    if (_islandCacheLruList.length > ISLAND_CACHE_LRU_MAX) {
      const evicted = _islandCacheLruList.shift();
      if (evicted && evicted !== land && evicted._contourCacheCanvas) {
        const recycled = evicted._contourCacheCanvas;
        evicted._contourCacheCanvas = null;
        evicted._contourCacheDirty = true;
        land._contourCacheCanvas = recycled;
      }
    }
    if (!land._contourCacheCanvas) {
      land._contourCacheCanvas = document.createElement('canvas');
    }
    sizeChanged = true;
  }
  if (land._contourCacheCanvas.width !== reqW || land._contourCacheCanvas.height !== reqH) {
    land._contourCacheCanvas.width = reqW;
    land._contourCacheCanvas.height = reqH;
    sizeChanged = true;
  }
  return sizeChanged;
};

window.touchPortLruCanvas = function(portObj, dimPx) {
  const existingIdx = _portCacheLruList.indexOf(portObj);
  if (existingIdx !== -1) _portCacheLruList.splice(existingIdx, 1);
  _portCacheLruList.push(portObj);

  let needsRedraw = false;
  if (!portObj._townStaticCanvas) {
    if (_portCacheLruList.length > PORT_CACHE_LRU_MAX) {
      const evicted = _portCacheLruList.shift();
      if (evicted && evicted !== portObj && evicted._townStaticCanvas) {
        const recycled = evicted._townStaticCanvas;
        evicted._townStaticCanvas = null;
        evicted._townStaticSig = '';
        portObj._townStaticCanvas = recycled;
      }
    }
    if (!portObj._townStaticCanvas) {
      portObj._townStaticCanvas = document.createElement('canvas');
    }
    needsRedraw = true;
  }
  if (portObj._townStaticCanvas.width !== dimPx || portObj._townStaticCanvas.height !== dimPx) {
    portObj._townStaticCanvas.width = dimPx;
    portObj._townStaticCanvas.height = dimPx;
    needsRedraw = true;
  }
  return needsRedraw;
};

function drawBaked25DIslandAndJungle(ctx, land) {
  const ct = getCurrentCameraTransform();
  const pts = land.renderPts || land.pts;
  const rings = land.contourRings;
  if (!land.isGhostIsle) ensureLandEnv25dItemsBuilt(land);

  const jungleLoaded = !!(window.JUNGLE_CLUSTERS_25D_ATLAS && JUNGLE_CLUSTERS_25D_ATLAS.loaded);
  const envTexLoaded = !!(window.ARCH_ENV_ATLAS && ARCH_ENV_ATLAS.sheets && ARCH_ENV_ATLAS.sheets.env_terrain && ARCH_ENV_ATLAS.sheets.env_terrain.loaded);
  const atlasStateMask = (jungleLoaded ? 1 : 0) | (envTexLoaded ? 2 : 0);

  const pad = 165; // Deckt 2.5D-Berghöhe + hohe Baumkronen an Nordküsten sauber ab
  const worldX = Math.floor(land.bbox.minX - pad);
  const worldY = Math.floor(land.bbox.minY - pad);
  const worldW = Math.ceil((land.bbox.maxX - land.bbox.minX) + pad * 2);
  const worldH = Math.ceil((land.bbox.maxY - land.bbox.minY) + pad * 2);

  const maxTexDim = 2048;
  const cacheScale = Math.min(1.0, maxTexDim / Math.max(1, worldW, worldH));
  const texW = Math.max(16, Math.round(worldW * cacheScale));
  const texH = Math.max(16, Math.round(worldH * cacheScale));


  const isMidDragging = !!(typeof mouse !== 'undefined' && mouse && mouse.middle);
  const rotThresh     = isMidDragging ? 0.52 : 0.045;
  const tiltThresh    = isMidDragging ? 0.16 : 0.028;
  const sizeChanged   = touchIslandLruCanvas(land, texW, texH);
  const rotChanged    = land._cachedContourRot === undefined || Math.abs(ct.rot - land._cachedContourRot) > rotThresh;
  const tiltChanged   = land._cachedContourTilt === undefined || Math.abs(ct.tilt - land._cachedContourTilt) > tiltThresh;
  const atlasChanged  = land._cachedAtlasMask !== atlasStateMask;

  if (rotChanged || tiltChanged || sizeChanged || atlasChanged || land._contourCacheDirty) {
    try {
      const cctx = land._contourCacheCanvas.getContext('2d');
      cctx.setTransform(1, 0, 0, 1, 0, 0);
      cctx.clearRect(0, 0, texW, texH);
      cctx.save();
      cctx.scale(cacheScale, cacheScale);
      cctx.translate(-worldX, -worldY);

      // 1) Sandstrand & Küstengras ins Insel-Canvas backen
      cctx.save();
      cctx.lineJoin = 'round';
      cctx.lineCap = 'round';
      cctx.fillStyle = land.isGhostIsle ? '#0f172a' : '#ebd096';
      cctx.strokeStyle = land.isGhostIsle ? '#065f46' : '#c7a05c';
      cctx.lineWidth = 12;
      cctx.beginPath();
      for (let i = 0; i < pts.length; i++) {
        if (i === 0) cctx.moveTo(pts[i][0], pts[i][1]);
        else cctx.lineTo(pts[i][0], pts[i][1]);
      }
      cctx.closePath();
      cctx.fill();
      cctx.stroke();

      if (!land.isGhostIsle && rings && rings[0]) {
        cctx.strokeStyle = 'rgba(132, 162, 84, 0.52)';
        cctx.lineWidth = 26;
        cctx.beginPath();
        const r0 = rings[0].pts;
        for (let i = 0; i < r0.length; i++) {
          if (i === 0) cctx.moveTo(r0[0][0], r0[0][1]);
          else cctx.lineTo(r0[i][0], r0[i][1]);
        }
        cctx.closePath();
        cctx.stroke();
      }
      cctx.restore();

      // 2) 14-Schichten-Hügelrelief & Waldbodenschatten backen
      if (rings && rings.length > 0) {
        renderContourRingsDirectly(cctx, land, ct);
      }

      // 3) Tiefensortierte statische Berge, Klippen & Urwald-Massive direkt mit einbacken!
      if (!land.isGhostIsle && Array.isArray(land.env25dItems)) {
        const sR = Math.sin(ct.rot), cR = Math.cos(ct.rot);
        land.env25dItems.sort((a, b) => (a.x * sR + a.y * cR) - (b.x * sR + b.y * cR));
        land._lastSortRot = ct.rot;
        for (let i = 0; i < land.env25dItems.length; i++) {
          const it = land.env25dItems[i];
          if (it.isAnimated) continue;
          if (it.type === 'mountain' || it.type === 'cliff') {
            drawStacked25DTerrain(cctx, it.x, it.y, it.sz, it.type, it.seed, it.z);
          } else {
            bakeStatic25DForestIntoCache(cctx, it.x, it.y, it.sz, it.isPalm, it.seed, it.z, it.clusterKey, ct);
          }
        }
      }

      cctx.restore();
      land._cachedContourRot = ct.rot;
      land._cachedContourTilt = ct.tilt;
      land._cachedAtlasMask = atlasStateMask;
      land._cachedContourBox = { x: worldX, y: worldY, w: worldW, h: worldH };
      land._contourCacheDirty = false;
    } catch (err) {
      if (rings && rings.length > 0) renderContourRingsDirectly(ctx, land, ct);
      return;
    }
  }

  const box = land._cachedContourBox;
  if (land._contourCacheCanvas && box) {
    ctx.drawImage(land._contourCacheCanvas, box.x, box.y, box.w, box.h);
  }
}

window.drawLandmassDetailed = function(ctx, land) {
  if (land.isGhostIsle && (!game || game.worldMode !== 'mythology')) return;
  if (window.ensureLandTerracesCarvedForPorts) ensureLandTerracesCarvedForPorts(land);

  const pts = land.renderPts || land.pts;
  const surfPulse = Math.sin(((game && game.time) || 0) * 0.045) * 7;
  const pilotActive = window.hasShoalPilotRadar && hasShoalPilotRadar();

  // 1. Lebendige animierte Türkis-Lagune & Brandung (3 schnelle Polygon-Strokes im Wasser)
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = land.isGhostIsle ? 'rgba(16, 185, 129, 0.24)' : 'rgba(20, 184, 166, 0.22)';
  ctx.lineWidth = 118 + surfPulse;
  ctx.beginPath();
  for (let i = 0; i < pts.length; i++) {
    if (i === 0) ctx.moveTo(pts[i][0], pts[i][1]);
    else ctx.lineTo(pts[i][0], pts[i][1]);
  }
  ctx.closePath();
  ctx.stroke();

  ctx.strokeStyle = land.isGhostIsle ? 'rgba(52, 211, 153, 0.35)' : 'rgba(45, 212, 191, 0.34)';
  ctx.lineWidth = 62 + surfPulse * 0.6;
  ctx.stroke();

  ctx.strokeStyle = 'rgba(240, 253, 250, 0.50)';
  ctx.lineWidth = 22 + surfPulse * 0.45;
  ctx.stroke();

  if (pilotActive && !land.isGhostIsle && land.shoalPts &&
      Math.hypot(player.x - land.cx, player.y - land.cy) < Math.max(land.bbox.maxX - land.bbox.minX, land.bbox.maxY - land.bbox.minY) + 950) {
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.58)'; ctx.lineWidth = 2.5; ctx.setLineDash([14, 10]);
    ctx.beginPath();
    for (let i = 0; i < land.shoalPts.length; i++) {
      if (i === 0) ctx.moveTo(land.shoalPts[i][0], land.shoalPts[i][1]);
      else ctx.lineTo(land.shoalPts[i][0], land.shoalPts[i][1]);
    }
    ctx.closePath();
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.restore();

  // 2. Komplettes Inselrelief + Strand + Urwald aus dem Offscreen-Cache in 1 `drawImage`-Aufruf!
  drawBaked25DIslandAndJungle(ctx, land);
  if (land.isGhostIsle) return;

  // 3. Nur Vulkankrater-Glühen & nahe wiegende Küstenpalmen live darüberlegen!
  const dynList = land.dynamicEnvItems || [];
  if (dynList.length > 0) {
    const ct = getCurrentCameraTransform();
    const zZoom = (window.camera && Number.isFinite(camera.zoom)) ? camera.zoom : 1.0;
    const halfSpan = Math.hypot(canvas.width / zZoom, canvas.height / (zZoom * ct.tilt)) * 0.50 + 80;
    const minVX = camera.x - halfSpan, maxVX = camera.x + halfSpan;
    const minVY = camera.y - halfSpan, maxVY = camera.y + halfSpan;
    for (let i = 0; i < dynList.length; i++) {
      const it = dynList[i];
      if (it.x < minVX || it.x > maxVX || it.y < minVY || it.y > maxVY) continue;
      if (it.type === 'volcano') {
        drawStacked25DTerrain(ctx, it.x, it.y, it.sz, it.type, it.seed, it.z);
      } else {
        drawStacked25DForest(ctx, it.x, it.y, it.sz, it.isPalm, it.seed, it.z, it.clusterKey);
      }
    }
  }
};

window.drawLandmass25D = function(ctx, land) {
  window.drawLandmassDetailed(ctx, land);
};

// ============================================================================
// 5. KOLLISIONSFREIE 2.5D-HAFENSTÄDTE, DÖRFER, BASEN, ENKLAVE & WOLOLO-SCHREIN
// ============================================================================
const PORT_FACTION_SHEETS = {
  spain:       { arch: 'arch_spain',    res: 'res_spain',    wallCol: '#d6c5a3', roofCol: '#92400e', stonePier: true },
  england:     { arch: 'arch_england',  res: 'res_england',  wallCol: '#cbd5e1', roofCol: '#334155', stonePier: true },
  france:      { arch: 'arch_france',   res: 'res_france',   wallCol: '#e2e8f0', roofCol: '#1e3a8a', stonePier: true },
  netherlands: { arch: 'arch_merchant', res: 'res_merchant', wallCol: '#c2410c', roofCol: '#7c2d12', stonePier: true },
  denmark:     { arch: 'arch_denmark',  res: 'res_denmark',  wallCol: '#e7e5e4', roofCol: '#991b1b', stonePier: true },
  pirates:     { arch: 'arch_pirates',  res: 'res_pirates',  wallCol: '#6b4c35', roofCol: '#451a03', stonePier: false }
};

window.ensurePortLayout25D = function(p) {
  const isDm = !!(window.game && game.isMultiplayer && game.mpMode === 'deathmatch');
  const prodKey = (p.productionBuildings || []).join(',');
  const cacheKey = `${Math.round(p.x)}_${Math.round(p.y)}_${p.faction}_${isDm ? 1 : 0}_${prodKey}`;
  if (p.layout25d && p._layoutCacheKey === cacheKey) return p.layout25d;

  const seaAng     = p.seaAngle !== undefined ? p.seaAngle : Math.PI * 0.5;
  const landAng    = seaAng + Math.PI;
  const sideAng    = seaAng + Math.PI * 0.5;
  const bldFaceAng = seaAng - Math.PI * 0.5;
  const isCapital  = (p.maxFortHp || 3000) >= 6400;
  const spec       = PORT_FACTION_SHEETS[p.faction] || PORT_FACTION_SHEETS.spain;

  const place = (alongLand, sideOff) => [
    p.x + Math.cos(landAng) * alongLand + Math.cos(sideAng) * sideOff,
    p.y + Math.sin(landAng) * alongLand + Math.sin(sideAng) * sideOff
  ];

  const buildings = [];
  const colliders = [];

  const tryAddBld = (dL, dS, len, wid, h, rStyle, roofRef, frontRef, sideRef, lit = false, smoke = false, isPalace = false) => {
    // Strikter Überlappungsschutz im Küsten-Koordinatensystem (inkl. 2.5D-Dachhöhe!)
    for (const b of buildings) {
      const minSide = (len + b.len) * 0.5 + 14;
      const minLand = (wid + b.wid) * 0.5 + 18;
      if (Math.abs(dS - b.dS) < minSide && Math.abs(dL - b.dL) < minLand) return false;
    }
    const [wx, wy] = place(dL, dS);
    if (p.hasLighthouse && p.lighthouseX !== undefined && Math.hypot(wx - p.lighthouseX, wy - p.lighthouseY) < 68) {
      return false;
    }
    buildings.push({ dL, dS, wx, wy, len, wid, h, rStyle, roofRef, frontRef, sideRef, lit, smoke, isPalace });
    colliders.push({ wx, wy, r: Math.max(len, wid) * 0.52 });
    return true;
  };

  // 1. Vordere Hafenpromenade (mit breiten Gassen, 0% Überschneidung!)
  tryAddBld(44, -104, 52, 42, 36, 'flat',  [spec.arch, 0, 2], [spec.arch, 1, 2], [spec.arch, 1, 2], false, false, false); // Küsten-Sternbastion
  tryAddBld(50,  -30, 48, 36, 33, 'gable', [spec.arch, 0, 1], [spec.arch, 1, 1], [spec.res,  2, 0], true,  false, false); // Kontor / Markt
  tryAddBld(50,   38, 48, 36, 34, 'hip',   [spec.arch, 0, 0], [spec.arch, 1, 0], [spec.res,  2, 1], true,  true,  false); // Hafentaverne
  tryAddBld(48,  108, 50, 38, 31, 'gable', ['prod_naval', 0, 0], ['prod_naval', 1, 0], ['prod_naval', 2, 0], false, false, false); // Marine-Werft

  // 2. Mittlere Stadtzeile: Gouverneurspalast im Zentrum + Bürgerhäuser
  tryAddBld(116,   4, isCapital ? 66 : 58, 44, isCapital ? 44 : 39, 'hip', [spec.arch, 0, 0], [spec.arch, 1, 0], [spec.arch, 2, 0], true, false, true);
  tryAddBld(116, -78, 44, 34, 31, 'gable', ['civic_1', 0, 0], ['civic_1', 1, 0], ['civic_1', 2, 0], true, false, false);
  tryAddBld(116,  86, 44, 34, 30, 'gable', [spec.res,  0, 1], [spec.res,  1, 1], [spec.res,  2, 1], true, true,  false);

  // 3. Obere Altstadtzeile bei größeren Häfen
  if (isCapital || p.maxFortHp >= 2900) {
    tryAddBld(178, -44, 42, 32, 29, 'gable', [spec.res, 0, 2], [spec.res, 1, 2], [spec.res, 2, 2], false, false, false);
    tryAddBld(178,  46, 44, 34, 30, 'hip',   ['civic_2', 0, 1], ['civic_2', 1, 1], ['civic_2', 2, 1], true, false, false);
  }

  // 3b. Physische 2.5D-Produktionsbetriebe am Stadtrand / im Hinterland (prod_naval, prod_food_rum, prod_luxury, prod_heavy)
  if (!isDm && typeof PORT_PRODUCTION_BUILDINGS !== 'undefined' && Array.isArray(p.productionBuildings)) {
    const prodCandidateSlots = [
      [114, -150], [114, 154], [180, -118], [180, 120],
      [234, -50],  [234, 52],  [178, 2],    [234, -124], [234, 124]
    ];
    const activeLands = window.getActiveLandmasses ? getActiveLandmasses() : (typeof LANDMASSES !== 'undefined' ? LANDMASSES : []);
    let slotCursor = 0;

    for (const pbId of p.productionBuildings) {
      const pb = PORT_PRODUCTION_BUILDINGS[pbId];
      if (!pb) continue;
      const colIdx = pb.col || 0;

      while (slotCursor < prodCandidateSlots.length) {
        const [candDL, candDS] = prodCandidateSlots[slotCursor++];
        const [candWX, candWY] = place(candDL, candDS);
        const onSolidLand = activeLands.length === 0 || activeLands.some(lm => !lm.isGhostIsle && pointInPolygon(candWX, candWY, lm.pts));
        if (!onSolidLand) continue;

        const added = tryAddBld(
          candDL, candDS, pb.len || 50, pb.wid || 38, pb.h || 32, pb.rStyle || 'gable',
          [pb.atlas, 0, colIdx], [pb.atlas, 1, colIdx], [pb.atlas, 2, colIdx],
          !!pb.lit, !!pb.smoke, false
        );
        if (added) {
          const lastB = buildings[buildings.length - 1];
          lastB.isProdBld = true;
          lastB.prodDef = pb;
          lastB.wallCol = pb.wallCol;
          lastB.roofCol = pb.roofCol;
          break;
        }
      }
    }
  }

  // 4. Kaimauer & proportionale Piers + Kollisionsboxen
  const quayLen = isCapital ? 236 : 198;
  for (let s = -quayLen * 0.42; s <= quayLen * 0.42; s += 28) {
    const [qx, qy] = place(2, s);
    colliders.push({ wx: qx, wy: qy, r: 15 });
  }

  const pierSideOffsets = isCapital ? [-66, 0, 66] : [-44, 44];
  const piers = pierSideOffsets.map(sOff => {
    const pLen = sOff === 0 ? 74 : 62;
    const [px, py] = place(-8, sOff);
    for (const f of [0.38, 0.72, 1.0]) {
      colliders.push({
        wx: px + Math.cos(seaAng) * (pLen * f),
        wy: py + Math.sin(seaAng) * (pLen * f),
        r: 12
      });
    }
    return { wx: px, wy: py, len: pLen, wid: 21 };
  });

  if (p.hasLighthouse && p.lighthouseX !== undefined) {
    colliders.push({ wx: p.lighthouseX, wy: p.lighthouseY, r: 26 });
  }

  p._layoutCacheKey = cacheKey;
  p.layout25d = { seaAng, landAng, sideAng, bldFaceAng, quayLen, piers, buildings, colliders, spec, isCapital, plaza: place(102, 0) };
  return p.layout25d;
};

// v0.7.16 SICHTBARER HAFENWOHLSTAND (2.5D-Warenkisten & Rumfaesser auf den Piers)
// & 2.5D-HOLZBAUGERUESTE FUER KOLONIE-BAUSTELLEN (constructingTo > level)!
window.getPortProsperityTier = function(portObj) {
  if (!portObj || !portObj.marketStock) return 0;
  if (window.isPortProductionDisrupted && isPortProductionDisrupted(portObj)) return 0;
  const expList = portObj.exports || [];
  let sum = 0;
  for (let i = 0; i < expList.length; i++) {
    const gid = expList[i];
    if (!gid.startsWith('cannon_')) sum += (portObj.marketStock[gid] || 0);
  }
  if (sum >= 135) return 3;
  if (sum >= 75) return 2;
  if (sum >= 32) return 1;
  return 0;
};

function drawPierProsperityCargo25D(c, wx, wy, seaAng, pierLen, pierWid, tier) {
  if (tier <= 0) return;
  const ct = getCurrentCameraTransform();
  const [upX, upY] = getWorldUpOffset25D(10.5);
  const fwdX = Math.cos(seaAng), fwdY = Math.sin(seaAng);
  const sideX = -fwdY, sideY = fwdX;
  const groups = tier >= 3 ? 3 : (tier === 2 ? 2 : 1);

  c.save();
  for (let g = 0; g < groups; g++) {
    const along = 12 + g * Math.min(20, (pierLen - 18) / Math.max(1, groups));
    const lat = (g % 2 === 0 ? -1 : 1) * Math.max(3.5, pierWid * 0.24);
    const gx = wx + fwdX * along + sideX * lat + upX;
    const gy = wy + fwdY * along + sideY * lat + upY;

    // Schattensockel auf den Pierplanken
    c.fillStyle = 'rgba(10, 6, 3, 0.38)';
    c.beginPath(); c.ellipse(gx + 1, gy + 1.8, 6.2, 4.0 * ct.tilt, 0, 0, Math.PI * 2); c.fill();

    // Untere Holzkisten (Mahagoni/Kiefer mit Eisenbeschlag)
    c.fillStyle = g % 2 === 0 ? '#92582a' : '#7c4720';
    c.strokeStyle = '#291507';
    c.lineWidth = 0.85;
    c.fillRect(gx - 5, gy - 4.5, 5.4, 4.8);
    c.strokeRect(gx - 5, gy - 4.5, 5.4, 4.8);
    c.fillStyle = '#b47b38';
    c.fillRect(gx + 0.6, gy - 4.0, 4.8, 4.4);
    c.strokeRect(gx + 0.6, gy - 4.0, 4.8, 4.4);

    // Gestapeltes Rum-/Zuckerfass oder weisse Segeltuch-Plane bei hohem Wohlstand
    if (tier >= 2) {
      c.fillStyle = g === 1 ? '#d6d3c9' : '#a16207';
      c.beginPath(); c.arc(gx - 1.2, gy - 6.2, 2.7, 0, Math.PI * 2); c.fill(); c.stroke();
    }
  }
  c.restore();
}

function draw25DBuildingScaffolding(c, wx, wy, len, wid, fullH, angle, progressPct = 0.5, targetLvl = 1) {
  const cosA = Math.cos(angle), sinA = Math.sin(angle);
  const hl = len * 0.54, hw = wid * 0.54;
  const curH = Math.max(8, fullH * (0.35 + 0.65 * progressPct));
  const cornersLocal = [[-hl, -hw], [hl, -hw], [hl, hw], [-hl, hw]];

  const proj = (lx, ly, hz) => {
    const px = wx + lx * cosA - ly * sinA;
    const py = wy + lx * sinA + ly * cosA;
    const [ux, uy] = getWorldUpOffset25D(hz);
    return [px + ux, py + uy];
  };

  const botPts = cornersLocal.map(([lx, ly]) => proj(lx, ly, 0));
  const midPts = cornersLocal.map(([lx, ly]) => proj(lx, ly, curH * 0.52));
  const topPts = cornersLocal.map(([lx, ly]) => proj(lx, ly, curH));

  c.save();
  // Baugruben-/Fundament-Bodenplatte falls Neubau (Stufe 0 -> 1)
  if (targetLvl <= 1) {
    c.fillStyle = 'rgba(120, 82, 44, 0.58)';
    c.strokeStyle = 'rgba(62, 39, 18, 0.85)';
    c.lineWidth = 1.2;
    c.beginPath();
    botPts.forEach((p, idx) => idx === 0 ? c.moveTo(p[0], p[1]) : c.lineTo(p[0], p[1]));
    c.closePath();
    c.fill(); c.stroke();
  }

  // Vertikale Gerueststangen, Umlaufbohlen & Diagonalstreben aus hellem Fichtenholz
  c.strokeStyle = '#d4a359';
  c.lineWidth = 1.35;
  c.beginPath();
  for (let i = 0; i < 4; i++) {
    const ni = (i + 1) % 4;
    // Eckpfosten
    c.moveTo(botPts[i][0], botPts[i][1]); c.lineTo(topPts[i][0], topPts[i][1]);
    // Mittlerer & oberer Bohlenkranz
    c.moveTo(midPts[i][0], midPts[i][1]); c.lineTo(midPts[ni][0], midPts[ni][1]);
    c.moveTo(topPts[i][0], topPts[i][1]); c.lineTo(topPts[ni][0], topPts[ni][1]);
    // Kreuzstrebe
    c.moveTo(botPts[i][0], botPts[i][1]); c.lineTo(midPts[ni][0], midPts[ni][1]);
  }
  c.stroke();

  // Kleiner Holz-Baukran-Ausleger oben an Ecke 1
  const craneBase = topPts[1];
  const craneTip  = proj(hl * 1.28, -hw * 0.35, curH + 10);
  const ropeEnd   = proj(hl * 1.28, -hw * 0.35, curH + 2);
  c.strokeStyle = '#92400e'; c.lineWidth = 1.8;
  c.beginPath(); c.moveTo(craneBase[0], craneBase[1]); c.lineTo(craneTip[0], craneTip[1]); c.stroke();
  c.strokeStyle = '#cbd5e1'; c.lineWidth = 0.85;
  c.beginPath(); c.moveTo(craneTip[0], craneTip[1]); c.lineTo(ropeEnd[0], ropeEnd[1]); c.stroke();

  // Dezentes Baufortschritts-Schild
  applyUprightBillboardTransform(c, wx, wy, false, curH + 14);
  c.font = "700 10.5px 'Crimson Pro', Georgia, serif";
  c.textAlign = 'center';
  c.shadowColor = 'rgba(0,0,0,0.92)'; c.shadowBlur = 3;
  c.fillStyle = '#fde047';
  c.fillText(`${Math.round(progressPct * 100)}%`, 0, 0);
  c.shadowBlur = 0;
  c.restore();
}

window.drawDetailedPortTown = function(p) {
  const lay = ensurePortLayout25D(p);
  const ct  = getCurrentCameraTransform();
  const fac = FACTIONS[p.faction] || FACTIONS.pirates;
  const isConquered = !!(game.conqueredPorts && game.conqueredPorts[p.id]);
  const isDmSafe = !!(game.isMultiplayer && game.mpMode === 'deathmatch');

  // 1. Hafen-Ankerring
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.strokeStyle = isDmSafe ? '#2ecc71' : fac.color;
  ctx.fillStyle = isDmSafe ? 'rgba(46, 204, 113, 0.08)' : 'rgba(255, 215, 0, 0.035)';
  ctx.lineWidth = 2.2;
  ctx.setLineDash([16, 10]);
  ctx.beginPath(); ctx.arc(0, 0, 360, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  // v0.7.3 OFFSCREEN-STADTGEBÄUDE-CACHE:
  // Backt Kopfsteinplatz, Straßen, Piers, Kaimauer und alle 3D-Stadthäuser pro Hafen für den aktuellen
  // Kamerawinkel & Tag-/Nachtstatus in ein 880×880-Offscreen-Canvas -> spart ~80 Polygon/Clip-Operationen pro sichtbarer Stadt!
  const prodHalted = !!(window.isPortProductionDisrupted && isPortProductionDisrupted(p));
  const nightNow = !!(window.isNightTime && isNightTime());
  const archReady = !!(window.ARCH_ENV_ATLAS && ARCH_ENV_ATLAS.sheets && ARCH_ENV_ATLAS.sheets[lay.spec.arch] && ARCH_ENV_ATLAS.sheets[lay.spec.arch].loaded);
  const groundsReady = !!(window.SETTLEMENT_GROUNDS_ATLAS && SETTLEMENT_GROUNDS_ATLAS.loaded);
  const isMidDragTown = !!(typeof mouse !== 'undefined' && mouse && mouse.middle);
  const snapRot  = isMidDragTown && p._lastBakedTownRot !== undefined && Math.abs(ct.rot - p._lastBakedTownRot) < 0.48 ? p._lastBakedTownRot : Math.round(ct.rot * 24) / 24;
  const snapTilt = isMidDragTown && p._lastBakedTownTilt !== undefined && Math.abs(ct.tilt - p._lastBakedTownTilt) < 0.14 ? p._lastBakedTownTilt : Math.round(ct.tilt * 30) / 30;
  const prospTier = window.getPortProsperityTier ? getPortProsperityTier(p) : 0;
  const townSig = `${p._layoutCacheKey}_${snapRot.toFixed(3)}_${snapTilt.toFixed(3)}_${nightNow ? 1 : 0}_${prodHalted ? 1 : 0}_${prospTier}_${archReady ? 1 : 0}_${groundsReady ? 1 : 0}`;

  let palaceRef = lay.buildings[0];
  for (const b of lay.buildings) { if (b.isPalace) palaceRef = b; }

  const townBoxHalf = 440;
  const townBoxX = Math.round(p.x - townBoxHalf);
  const townBoxY = Math.round(p.y - townBoxHalf);
  const lruReset = touchPortLruCanvas(p, townBoxHalf * 2);

  if (lruReset || p._townStaticSig !== townSig) {
    try {
      const tctx = p._townStaticCanvas.getContext('2d');
      tctx.setTransform(1, 0, 0, 1, 0, 0);
      tctx.clearRect(0, 0, townBoxHalf * 2, townBoxHalf * 2);
      tctx.save();
      tctx.translate(-townBoxX, -townBoxY);

      const plateKey = p.faction === 'pirates' ? 'pirate_cove' : (lay.isCapital ? 'capital' : 'merchant');
      const modPlate = window.getSettlementGroundPlate ? getSettlementGroundPlate(plateKey) : null;
      const quayPlate = (p.faction !== 'pirates' && window.getSettlementGroundPlate) ? getSettlementGroundPlate('stone_quay') : null;
      if (modPlate) {
        tctx.save();
        tctx.translate(lay.plaza[0], lay.plaza[1]);
        tctx.rotate(p.coastRotation || 0);
        tctx.globalAlpha = 0.94;
        const pw = lay.quayLen * 1.18, ph = 236;
        tctx.drawImage(modPlate, -pw * 0.5, -ph * 0.5, pw, ph);
        tctx.restore();
        if (quayPlate) {
          tctx.save();
          tctx.translate(p.x - Math.cos(lay.seaAng) * 18, p.y - Math.sin(lay.seaAng) * 18);
          tctx.rotate(lay.bldFaceAng);
          tctx.globalAlpha = 0.88;
          tctx.drawImage(quayPlate, -lay.quayLen * 0.52, -38, lay.quayLen * 1.04, 76);
          tctx.restore();
        }
      } else {
        const groundTex = getSeamlessRoofCell(lay.spec.arch, 0, 3);
        tctx.save();
        tctx.translate(lay.plaza[0], lay.plaza[1]);
        tctx.rotate(p.coastRotation || 0);
        tctx.beginPath();
        tctx.ellipse(0, 0, lay.quayLen * 0.56, 104, 0, 0, Math.PI * 2);
        tctx.clip();
        if (groundTex) {
          tctx.globalAlpha = 0.78;
          tctx.drawImage(groundTex, -lay.quayLen * 0.58, -108, lay.quayLen * 1.16, 216);
        } else {
          tctx.fillStyle = 'rgba(166, 138, 92, 0.52)';
          tctx.fill();
        }
        tctx.restore();
      }

      tctx.save();
      tctx.strokeStyle = 'rgba(154, 126, 86, 0.50)';
      tctx.lineWidth = 8;
      tctx.lineCap = 'round';
      for (const b of lay.buildings) {
        tctx.beginPath(); tctx.moveTo(lay.plaza[0], lay.plaza[1]); tctx.lineTo(b.wx, b.wy); tctx.stroke();
      }
      tctx.restore();

      const pierSheet = lay.spec.stonePier ? 'piers_stone' : 'piers_wood';
      const pierTop   = getEnvAtlasCell(pierSheet, 0, 1) || getEnvAtlasCell(pierSheet, 0, 0);
      const pierSide  = getEnvAtlasCell(pierSheet, 1, 1) || getEnvAtlasCell(pierSheet, 1, 0);
      const pierHead  = getEnvAtlasCell(pierSheet, 2, 1) || pierTop;
      const quaySheet = p.faction === 'pirates' ? 'piers_wood' : 'piers_stone';
      const quayTop   = getEnvAtlasCell(quaySheet, 0, 0);
      const quaySide  = getEnvAtlasCell(quaySheet, 1, 0);

      const sR = Math.sin(ct.rot), cR = Math.cos(ct.rot);
      const depthOf = (x, y) => x * sR + y * cR;
      const staticItems = [];

      for (const pr of lay.piers) {
        const midX = pr.wx + Math.cos(lay.seaAng) * (pr.len * 0.5);
        const midY = pr.wy + Math.sin(lay.seaAng) * (pr.len * 0.5);
        staticItems.push({
          d: depthOf(midX, midY) - 2,
          fn: () => {
            drawTextured25DPier(tctx, pr.wx, pr.wy, lay.seaAng, pr.len, pr.wid, 10, pierTop, pierSide, pierHead, 0);
            if (prospTier > 0) drawPierProsperityCargo25D(tctx, pr.wx, pr.wy, lay.seaAng, pr.len, pr.wid, prospTier);
          }
        });
      }

      staticItems.push({
        d: depthOf(p.x, p.y),
        fn: () => drawTextured25DBox(tctx, p.x, p.y, {
          len: lay.quayLen, wid: 28, h: 11, angle: lay.bldFaceAng,
          frontTex: quaySide, sideTex: quaySide, roofTex: quayTop,
          roofStyle: 'flat', tileFlat: true, openStructure: true, roofOverhang: 1.0,
          wallColor: p.faction === 'pirates' ? '#4b3621' : '#57534e',
          roofColor: p.faction === 'pirates' ? '#6b4423' : '#78716c'
        })
      });

      for (const b of lay.buildings) {
        staticItems.push({
          d: depthOf(b.wx, b.wy),
          fn: () => drawTextured25DBox(tctx, b.wx, b.wy, {
            len: b.len, wid: b.wid, h: b.h, angle: lay.bldFaceAng,
            roofStyle: b.rStyle,
            roofTex:  getSeamlessRoofCell(...b.roofRef),
            frontTex: getSeamlessWallCell(...b.frontRef),
            sideTex:  getSeamlessWallCell(...b.sideRef),
            wallColor: b.wallCol || lay.spec.wallCol,
            roofColor: b.roofCol || lay.spec.roofCol,
            litAtNight: b.isProdBld ? (b.lit && !prodHalted) : b.lit,
            smoke: false
          })
        });
      }

      staticItems.sort((a, b) => a.d - b.d);
      for (const it of staticItems) it.fn();
      tctx.restore();
      p._townStaticSig = townSig;
      p._lastBakedTownRot = snapRot;
      p._lastBakedTownTilt = snapTilt;
    } catch (e) {
      p._townStaticCanvas = null;
    }
  }

  if (p._townStaticCanvas) {
    ctx.drawImage(p._townStaticCanvas, townBoxX, townBoxY, townBoxHalf * 2, townBoxHalf * 2);
  }

  // Lebendige Hafenbewohner nur im Nahbereich (< 900 px zur Kamera) zeichnen!
  const distCamPort = window.camera ? Math.hypot(p.x - camera.x, p.y - camera.y) : 0;
  if (!prodHalted && distCamPort < 900 && window.getCrewSheetByFactionKey) {
    const portCrew = getCrewSheetByFactionKey(p.faction, false);
    if (portCrew && portCrew.loaded && portCrew.canvas) {
      const gTick = (window.game && game.time) || 0;
      const walkCycle4 = 1 + (Math.floor(gTick * 0.075 + p.x) % 4);
      const patrolCycle3 = 1 + (Math.floor(gTick * 0.060 + p.y) % 3);
      const tQuay = Math.sin(gTick * 0.008 + p.x * 0.01);
      const dirQuay = Math.cos(gTick * 0.008 + p.x * 0.01);
      const walkers = [
        {
          wx: p.x + Math.cos(lay.sideAng) * (tQuay * lay.quayLen * 0.34) - Math.cos(lay.seaAng) * 8,
          wy: p.y + Math.sin(lay.sideAng) * (tQuay * lay.quayLen * 0.34) - Math.sin(lay.seaAng) * 8,
          row: 1, col: 7, moveAng: lay.sideAng + (dirQuay >= 0 ? 0 : Math.PI)
        },
        {
          wx: lay.plaza[0] + Math.cos(gTick * 0.009 + 2.1) * 34,
          wy: lay.plaza[1] + Math.sin(gTick * 0.009 + 2.1) * 22,
          row: 2, col: patrolCycle3, moveAng: gTick * 0.009 + 2.1 + Math.PI * 0.5
        },
        {
          wx: p.x - Math.cos(lay.seaAng) * (42 + (Math.sin(gTick * 0.011 + 1.4) + 1) * 26) + Math.cos(lay.sideAng) * 24,
          wy: p.y - Math.sin(lay.seaAng) * (42 + (Math.sin(gTick * 0.011 + 1.4) + 1) * 26) + Math.sin(lay.sideAng) * 24,
          row: 1, col: walkCycle4, moveAng: lay.landAng + (Math.cos(gTick * 0.011 + 1.4) >= 0 ? 0 : Math.PI)
        }
      ];
      for (const wk of walkers) {
        ctx.save();
        const flipW = Math.cos(wk.moveAng + ct.rot) < -0.05;
        applyUprightBillboardTransform(ctx, wk.wx, wk.wy, flipW, 2);
        const hFig = 11.5;
        const wFig = hFig * (portCrew.cellW / portCrew.cellH);
        ctx.drawImage(
          portCrew.canvas,
          wk.col * portCrew.cellW, wk.row * portCrew.cellH, portCrew.cellW, portCrew.cellH,
          -wFig * 0.5, -hFig * 0.90, wFig, hFig
        );
        ctx.restore();
      }
    }
  }

  // 3c. Sichtbare Gebäudebrände & Rauchschwaden bei beschossenen/geplünderten Hafenfestungen & Betrieben!
  if (!isDmSafe && p.maxFortHp > 0 && p.fortHp < p.maxFortHp * 0.65) {
    const fortBld = lay.buildings[0];
    const fortDead = p.fortHp <= 0;
    const fTier = fortDead ? 'inferno' : (p.fortHp < p.maxFortHp * 0.32 ? 'medium' : 'smolder');
    if (fortBld) {
      drawWorldStructureFire25D(ctx, fortBld.wx, fortBld.wy, fortBld.h * 0.82, fortDead ? 1.25 : 0.92, fTier, 1);
    }
    if (fortDead && palaceRef) {
      drawWorldStructureFire25D(ctx, palaceRef.wx - 12, palaceRef.wy + 6, palaceRef.h * 0.72, 1.05, 'medium', 2);
    }
  }
  if (!isDmSafe && prodHalted) {
    let pFireIdx = 3;
    for (const b of lay.buildings) {
      if (b.isProdBld && pFireIdx <= 5) {
        drawWorldStructureFire25D(ctx, b.wx, b.wy, b.h * 0.76, 0.86, 'smolder', pFireIdx++);
      }
    }
  }

  // 4. Wehende Nationalflagge auf dem Gouverneurspalast & Stadt-Banner
  if (palaceRef) {
    ctx.save();
    applyUprightBillboardTransform(ctx, palaceRef.wx, palaceRef.wy, false, palaceRef.h + 6);
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.moveTo(0, 4); ctx.lineTo(0, -22); ctx.stroke();

    const flagFrame = Math.floor((((game && game.time) || 0) * 0.12 + p.x) % 4);
    const flagSpr = getAnimatedFlagSprite(p.faction, flagFrame, false);
    if (flagSpr) ctx.drawImage(flagSpr, 1, -22, 24, 15);
    else {
      ctx.fillStyle = isDmSafe ? '#2ecc71' : fac.color;
      ctx.fillRect(1, -22, 20, 12);
    }

    // Zerstörte Hafenfestung brennt jetzt direkt über drawWorldStructureFire25D mit echten Feuer-Sprites

    const uiTop = -46;
    if (!isDmSafe) {
      const fbw = 128;
      ctx.fillStyle = 'rgba(0,0,0,0.85)'; ctx.fillRect(-fbw / 2, uiTop, fbw, 8);
      ctx.fillStyle = p.fortHp > 0 ? '#f59e0b' : '#ef4444';
      ctx.fillRect(-fbw / 2, uiTop, fbw * Math.max(0, p.fortHp / p.maxFortHp), 8);
      ctx.strokeStyle = '#d4af37'; ctx.lineWidth = 1; ctx.strokeRect(-fbw / 2, uiTop, fbw, 8);
    }

    // Kein teures Software-shadowBlur pro Frame -> drawCanvasIconLabel zeichnet bereits scharfe Konturschatten!
    ctx.fillStyle = '#fff';
    ctx.font = "400 17.5px 'Pirata One', Georgia, serif";
    ctx.textAlign = 'center';
    const portLabel = isDmSafe ? `Safe-Zone Dock` : `${isConquered ? '' : ''}${p.name}`;
    if (window.drawCanvasIconLabel) drawCanvasIconLabel(ctx, portLabel, 0, uiTop - 9, 17);
    else ctx.fillText(portLabel, 0, uiTop - 9);

    ctx.fillStyle = isDmSafe ? '#2ecc71' : fac.color;
    ctx.font = "700 13px 'Crimson Pro', Georgia, serif";
    ctx.fillText(
      isDmSafe ? '[Waffenruhe & Schiffs-Umbau • Taste F]' : (p.fortHp > 0 ? `[${td(fac, 'name')} • ${Math.ceil(p.fortHp)} HP]` : '[STURMREIF • Taste V!]'),
      0, uiTop + 21
    );
    if (!isDmSafe && Array.isArray(p.productionBuildings) && p.productionBuildings.length > 0 && typeof PORT_PRODUCTION_BUILDINGS !== 'undefined') {
      const namesStr = p.productionBuildings.map(id => {
        const pb = PORT_PRODUCTION_BUILDINGS[id];
        return pb ? (td(pb, 'short') || tr(pb.short_de, pb.short_en)) : '';
      }).filter(Boolean).slice(0, 3).join(' • ');
      ctx.fillStyle = prodHalted ? '#fca5a5' : '#fde68a';
      ctx.font = '600 11.5px "Crimson Pro", Georgia, serif';
      const prodBanner = prodHalted ? `${tr('Betriebe gestört', 'Production halted')} (${namesStr})` : namesStr;
      ctx.fillText(prodBanner, 0, uiTop + 36);
    }
    ctx.shadowBlur = 0;
    ctx.restore();
  }
};

window.drawPort25D = function(ctx, port) {
  window.drawDetailedPortTown(port);
  window.drawPortLighthouse(ctx, port);
};

window.drawFishingVillage25D = function(ctx, fv) {
  const raided = (fv.raidCooldown || 0) > 0;
  const isVoodoo = !!fv.isVoodooVillage;
  const seaAng = fv.seaAngle !== undefined ? fv.seaAngle : Math.PI * 0.5;
  const landAng = seaAng + Math.PI;
  const sideAng = seaAng + Math.PI * 0.5;
  const bldFaceAng = seaAng - Math.PI * 0.5;

  ctx.save();
  ctx.translate(fv.x, fv.y);
  ctx.strokeStyle = raided ? '#ef4444' : (isVoodoo ? '#c084fc' : '#34d399');
  ctx.fillStyle = raided ? 'rgba(239, 68, 68, 0.08)' : (isVoodoo ? 'rgba(168, 85, 247, 0.12)' : 'rgba(16, 185, 129, 0.07)');
  ctx.lineWidth = 1.8; ctx.setLineDash([6, 6]);
  ctx.beginPath(); ctx.arc(0, 0, 155, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  const vilPlate = window.getSettlementGroundPlate ? getSettlementGroundPlate(isVoodoo ? 'jungle_ruin' : 'village') : null;
  if (vilPlate) {
    ctx.save();
    ctx.translate(fv.x + Math.cos(landAng) * 44, fv.y + Math.sin(landAng) * 44);
    ctx.rotate(bldFaceAng);
    ctx.globalAlpha = 0.92;
    ctx.drawImage(vilPlate, -92, -76, 184, 152);
    ctx.restore();
  }
  const pierTop  = getEnvAtlasCell('piers_wood', 0, 1);
  const pierSide = getEnvAtlasCell('piers_wood', 1, 1);
  drawTextured25DPier(ctx, fv.x, fv.y, seaAng, 48, 16, 8, pierTop, pierSide, null, 0);

  const shKey = isVoodoo ? 'arch_special' : 'res_pirates';
  const roofT = getSeamlessRoofCell(shKey, 0, 0);
  const wallT = getSeamlessWallCell(shKey, 1, 0);

  const h1x = fv.x + Math.cos(landAng) * 44 - Math.cos(sideAng) * 24;
  const h1y = fv.y + Math.sin(landAng) * 44 - Math.sin(sideAng) * 24;
  const h2x = fv.x + Math.cos(landAng) * 52 + Math.cos(sideAng) * 26;
  const h2y = fv.y + Math.sin(landAng) * 52 + Math.sin(sideAng) * 26;

  drawTextured25DBox(ctx, h1x, h1y, { len: 34, wid: 26, h: 24, angle: bldFaceAng + 0.1, roofStyle: 'gable', roofTex: roofT, frontTex: wallT, sideTex: wallT, litAtNight: !raided, wallColor: '#6b4c35', roofColor: '#451a03' });
  drawTextured25DBox(ctx, h2x, h2y, { len: 30, wid: 24, h: 22, angle: bldFaceAng - 0.12, roofStyle: 'hip', roofTex: roofT, frontTex: wallT, sideTex: wallT, smoke: !raided, wallColor: '#6b4c35', roofColor: '#451a03' });

  if (raided) {
    drawWorldStructureFire25D(ctx, h1x, h1y, 19, 0.95, 'inferno', 7);
    drawWorldStructureFire25D(ctx, h2x, h2y, 18, 0.82, 'medium', 8);
  }

  const lblX = fv.x + Math.cos(landAng) * 52, lblY = fv.y + Math.sin(landAng) * 52;
  ctx.save();
  applyUprightBillboardTransform(ctx, lblX, lblY, false, 36);
  // Schnelles Rendering ohne langsames Gauß-shadowBlur
  ctx.fillStyle = raided ? '#fca5a5' : (isVoodoo ? '#e9d5ff' : '#a7f3d0');
  ctx.font = "700 14px 'Crimson Pro', Georgia, serif"; ctx.textAlign = 'center';
  const vilLbl = `${raided ? '' : (isVoodoo ? '' : '')} ${td(fv, 'name')}`;
  if (window.drawCanvasIconLabel) drawCanvasIconLabel(ctx, vilLbl, 0, -10, 15);
  else ctx.fillText(vilLbl, 0, -10);
  ctx.shadowBlur = 0;
  ctx.restore();
};

window.drawBasePlotsWorld = function(ctx, camLeft, camTop, viewW, viewH) {
  if ((game.isMultiplayer && game.mpMode === 'deathmatch') || typeof BASE_PLOTS === 'undefined') return;
  const ct = getCurrentCameraTransform();

  for (const bp of BASE_PLOTS) {
    const portObj = window.getOwnedPortByPlotId ? getOwnedPortByPlotId(bp.id) : null;
    const isOwned = !!portObj;
    if (!isOwned && !(window.isBasePlotVisibleToPlayer && isBasePlotVisibleToPlayer(bp, 1480))) continue;
    if (bp.x + 360 < camLeft || bp.x - 360 > camLeft + viewW ||
        bp.y + 360 < camTop || bp.y - 360 > camTop + viewH) continue;
    const seaAng = bp.seaAngle !== undefined ? bp.seaAngle : Math.PI / 2;
    const landAng = seaAng + Math.PI;
    const sideAng = seaAng + Math.PI / 2;
    const bldFaceAng = seaAng - Math.PI / 2;

    const place = (alongLand, sideOff) => [
      bp.x + Math.cos(landAng) * alongLand + Math.cos(sideAng) * sideOff,
      bp.y + Math.sin(landAng) * alongLand + Math.sin(sideAng) * sideOff
    ];
    const [plazaX, plazaY] = place(86, 0);

    ctx.save();
    ctx.translate(bp.x, bp.y);
    ctx.strokeStyle = isOwned ? '#a855f7' : 'rgba(251, 191, 36, 0.65)';
    ctx.fillStyle = isOwned ? 'rgba(168, 85, 247, 0.12)' : 'rgba(251, 191, 36, 0.07)';
    ctx.lineWidth = isOwned ? 2.8 : 1.8;
    ctx.setLineDash([9, 6]);
    ctx.beginPath(); ctx.arc(0, 0, isOwned ? 225 : 125, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    if (!isOwned) {
      const [campX, campY] = place(32, 0);
      drawTextured25DBox(ctx, campX, campY, {
        len: 36, wid: 28, h: 20, angle: bldFaceAng,
        roofStyle: 'flat',
        roofTex: getSeamlessRoofCell('prod_colony', 0, 3) || getEnvAtlasCell('piers_wood', 0, 1),
        frontTex: getSeamlessWallCell('prod_colony', 2, 3) || getEnvAtlasCell('piers_wood', 1, 1),
        sideTex: getSeamlessWallCell('prod_colony', 2, 3) || getEnvAtlasCell('piers_wood', 1, 1)
      });
      ctx.save();
      applyUprightBillboardTransform(ctx, bp.x, bp.y);
      ctx.fillStyle = '#fde68a'; ctx.font = "700 13px 'Crimson Pro', Georgia, serif"; ctx.textAlign = 'center';
      if (window.drawCanvasIconLabel) drawCanvasIconLabel(ctx, `${td(bp, 'name')} (Baumeister-Fund)`, 0, -34, 15);
      else ctx.fillText(`${td(bp, 'name')}`, 0, -34);
      ctx.restore();
    } else {
      const covePlate = window.getSettlementGroundPlate ? getSettlementGroundPlate('pirate_cove') : null;
      if (covePlate) {
        ctx.save();
        ctx.translate(plazaX, plazaY);
        ctx.rotate(bp.coastRotation || 0);
        ctx.globalAlpha = 0.94;
        ctx.drawImage(covePlate, -172, -112, 344, 224);
        ctx.restore();
      } else {
        const groundTex = getSeamlessRoofCell('arch_pirates', 0, 3);
        ctx.save();
        ctx.translate(plazaX, plazaY);
        ctx.rotate(bp.coastRotation || 0);
        ctx.beginPath(); ctx.ellipse(0, 0, 156, 96, 0, 0, Math.PI * 2); ctx.clip();
        if (groundTex) { ctx.globalAlpha = 0.78; ctx.drawImage(groundTex, -160, -98, 320, 196); }
        else { ctx.fillStyle = 'rgba(166, 138, 92, 0.55)'; ctx.fill(); }
        ctx.restore();
      }

      const quayTop  = getEnvAtlasCell('piers_wood', 0, 1);
      const quaySide = getSeamlessWallCell('prod_colony', 2, 1) || getEnvAtlasCell('piers_wood', 1, 1);
      const pierHead = getEnvAtlasCell('piers_wood', 2, 1);

      const [pierStartX, pierStartY] = place(-8, 0);
      drawTextured25DPier(ctx, pierStartX, pierStartY, seaAng, 72, 22, 10, quayTop, quaySide, pierHead);
      drawTextured25DBox(ctx, bp.x, bp.y, {
        len: 184, wid: 30, h: 11, angle: bldFaceAng,
        frontTex: quaySide, sideTex: quaySide, roofTex: quayTop,
        roofStyle: 'flat', tileFlat: true, openStructure: true, roofOverhang: 1.0
      });

      // Zusätzlicher Pfahlbau-Steg für die Fischerhütte, sobald errichtet!
      const blds = (portObj && portObj.buildings) || {};
      const lvl = id => (typeof blds[id] === 'number' ? blds[id] : ((blds[id] && blds[id].level) || 0));
      if (lvl('fishery') > 0) {
        const [fpX, fpY] = place(-6, -56);
        const stiltSide = getSeamlessWallCell('prod_colony', 2, 0) || quaySide;
        drawTextured25DPier(ctx, fpX, fpY, seaAng, 44, 14, 8, quayTop, stiltSide, pierHead);
      }

      const items = [];
      const hideoutSpecs = [
        { id: 'warehouse',             dL: 78,  dS: 0,    len: 58, wid: 42, h: 36, rStyle: 'gable', roof: ['prod_colony', 0, 2],  front: ['prod_colony', 1, 2],  side: ['prod_colony', 1, 3], lit: true },
        { id: 'fishery',               dL: 10,  dS: -56,  len: 46, wid: 34, h: 28, rStyle: 'gable', roof: ['prod_colony', 0, 0],  front: ['prod_colony', 1, 0],  side: ['prod_colony', 1, 1], smoke: true },
        { id: 'tavern',                dL: 66,  dS: -92,  len: 52, wid: 40, h: 38, rStyle: 'hip',   roof: ['arch_pirates', 0, 1], front: ['prod_colony', 1, 3],  side: ['res_pirates', 2, 1], lit: true, smoke: true },
        { id: 'careenage',             dL: 16,  dS: 96,   len: 56, wid: 40, h: 32, rStyle: 'gable', roof: ['prod_colony', 0, 1],  front: ['prod_colony', 2, 2],  side: ['civic_1', 2, 1] },
        { id: 'lumber_camp',           dL: 122, dS: -136, len: 54, wid: 40, h: 32, rStyle: 'gable', roof: ['prod_naval', 0, 0],   front: ['prod_naval', 1, 0],   side: ['prod_naval', 2, 0] },
        { id: 'rum_distillery',        dL: 120, dS: 136,  len: 54, wid: 40, h: 34, rStyle: 'gable', roof: ['prod_food_rum', 0, 1],front: ['prod_food_rum', 1, 1],side: ['prod_food_rum', 2, 1], smoke: true },
        { id: 'herb_garden',           dL: 168, dS: -78,  len: 48, wid: 38, h: 30, rStyle: 'hip',   roof: ['prod_food_rum', 0, 3],front: ['prod_food_rum', 1, 3],side: ['prod_food_rum', 2, 3] },
        { id: 'tobacco_coffee_estate', dL: 168, dS: 78,   len: 56, wid: 40, h: 34, rStyle: 'gable', roof: ['prod_luxury', 0, 0],  front: ['prod_luxury', 1, 0],  side: ['prod_luxury', 2, 0] },
        { id: 'powder_mill',           dL: 66,  dS: 86,   len: 50, wid: 40, h: 34, rStyle: 'gable', roof: ['prod_heavy', 0, 0],   front: ['prod_heavy', 1, 0],   side: ['prod_heavy', 2, 0] }
      ];

      const getBldState = id => (blds && typeof blds[id] === 'object') ? blds[id] : null;
      for (const sp of hideoutSpecs) {
        const lVal = lvl(sp.id);
        const stObj = getBldState(sp.id);
        const isConstructing = !!(stObj && (stObj.constructingTo || 0) > lVal);
        if (lVal <= 0 && !isConstructing) continue;
        const [wx, wy] = place(sp.dL, sp.dS);
        const effL = Math.max(1, lVal || stObj.constructingTo || 1);
        const sc = 1 + (effL - 1) * 0.10;
        const prog = (isConstructing && (stObj.buildTotalSec || 0) > 0)
          ? Math.max(0.05, Math.min(0.99, 1 - (stObj.buildRemainingSec || 0) / stObj.buildTotalSec))
          : 0.5;
        items.push({
          wx, wy, hasBox: lVal > 0, isConstructing, prog, targetLvl: stObj ? stObj.constructingTo : 1,
          opts: {
            len: sp.len * sc, wid: sp.wid * sc, h: sp.h * sc, angle: bldFaceAng,
            roofStyle: sp.rStyle,
            roofTex:  getSeamlessRoofCell(...sp.roof),
            frontTex: getSeamlessWallCell(...sp.front),
            sideTex:  getSeamlessWallCell(...sp.side),
            litAtNight: !!sp.lit, smoke: !!sp.smoke
          }
        });
      }

      const fLvl = lvl('coastal_fort');
      const fSt  = getBldState('coastal_fort');
      const fBuilding = !!(fSt && (fSt.constructingTo || 0) > fLvl);
      if (fLvl > 0 || fBuilding) {
        const effFL = Math.max(1, fLvl || (fSt && fSt.constructingTo) || 1);
        const [fx1, fy1] = place(14, -98);
        const fProg = (fBuilding && (fSt.buildTotalSec || 0) > 0)
          ? Math.max(0.05, Math.min(0.99, 1 - (fSt.buildRemainingSec || 0) / fSt.buildTotalSec))
          : 0.5;
        items.push({
          wx: fx1, wy: fy1, hasBox: fLvl > 0, isConstructing: fBuilding, prog: fProg, targetLvl: fSt ? fSt.constructingTo : 1,
          opts: {
            len: 58 + effFL * 5, wid: 54 + effFL * 4, h: 38 + effFL * 5, angle: bldFaceAng,
            roofStyle: 'flat',
            roofTex:  getSeamlessRoofCell('arch_pirates', 0, 2),
            frontTex: getSeamlessWallCell('arch_pirates', 1, 2),
            sideTex:  getSeamlessWallCell('arch_pirates', 1, 2)
          }
        });
      }

      items.sort((a, b) => (a.wx * Math.sin(ct.rot) + a.wy * Math.cos(ct.rot)) - (b.wx * Math.sin(ct.rot) + b.wy * Math.cos(ct.rot)));
      for (const it of items) {
        if (it.hasBox) drawTextured25DBox(ctx, it.wx, it.wy, it.opts);
        if (it.isConstructing) {
          draw25DBuildingScaffolding(ctx, it.wx, it.wy, it.opts.len, it.opts.wid, it.opts.h, it.opts.angle, it.prog, it.targetLvl);
        }
      }

      if (lvl('coastal_fort') > 0 && portObj && (portObj.maxFortHp || 0) > 0 && (portObj.fortHp || 0) < portObj.maxFortHp * 0.55) {
        const [fx1, fy1] = place(14, -98);
        const colFortTier = (portObj.fortHp || 0) <= 0 ? 'inferno' : 'medium';
        drawWorldStructureFire25D(ctx, fx1, fy1, 34, 1.05, colFortTier, 11);
      }

      ctx.save();
      applyUprightBillboardTransform(ctx, plazaX, plazaY, false, 58);
      const displayName = (portObj && portObj.customBaseName) || td(bp, 'name');
      ctx.fillStyle = '#f3e8ff'; ctx.font = "400 16.5px 'Pirata One', Georgia, serif"; ctx.textAlign = 'center';
      if (window.drawCanvasIconLabel) drawCanvasIconLabel(ctx, `${displayName}`, 0, -52, 17);
      else ctx.fillText(`${displayName}`, 0, -52);
      ctx.shadowBlur = 0;
      ctx.restore();
    }
  }
};

window.drawGhostEnclaveWorld = function(ctx) {
  if (!game || game.worldMode !== 'mythology' || (game.isMultiplayer && game.mpMode === 'deathmatch')) return;
  const isGhostCap = !!(game.captain && game.captain.isGhostCaptain);
  const repCanEnter = getPlayerReputationTier(game.reputation || 0).canEnterEnclave || isGhostCap;
  const gx = GHOST_ENCLAVE.x, gy = GHOST_ENCLAVE.y;

  ctx.save();
  ctx.translate(gx, gy);
  const pulse = Math.sin(((game && game.time) || 0) * 0.05) * 12;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const grad = ctx.createRadialGradient(0, 0, 20, 0, 0, 250 + pulse);
  grad.addColorStop(0, 'rgba(16, 185, 129, 0.36)');
  grad.addColorStop(0.6, 'rgba(6, 78, 59, 0.20)');
  grad.addColorStop(1, 'rgba(2, 44, 34, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath(); ctx.arc(0, 0, 250 + pulse, 0, Math.PI * 2); ctx.fill();
  ctx.restore();

  ctx.strokeStyle = repCanEnter ? '#10b981' : '#ef4444';
  ctx.lineWidth = 2.8; ctx.setLineDash([12, 8]);
  ctx.beginPath(); ctx.arc(0, 0, 195, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
  ctx.restore();

  const ghostRoof = getSeamlessRoofCell('arch_special', 0, 2);
  const ghostWall = getSeamlessWallCell('arch_special', 1, 2);
  const ghostPierTop  = getEnvAtlasCell('piers_wood', 0, 3);
  const ghostPierSide = getEnvAtlasCell('piers_wood', 1, 3);

  drawTextured25DPier(ctx, gx, gy + 28, Math.PI * 0.5, 66, 24, 11, ghostPierTop, ghostPierSide);
  drawTextured25DBox(ctx, gx - 58, gy - 14, { len: 50, wid: 44, h: 44, angle: 0.2, roofStyle: 'gable', roofTex: ghostRoof, frontTex: ghostWall, sideTex: ghostWall, wallColor: '#064e3b', roofColor: '#022c22', litAtNight: true, glowColor: 'rgba(52, 211, 153, 0.5)' });
  drawTextured25DBox(ctx, gx + 58, gy - 10, { len: 48, wid: 42, h: 40, angle: -0.2, roofStyle: 'gable', roofTex: ghostRoof, frontTex: ghostWall, sideTex: ghostWall, wallColor: '#064e3b', roofColor: '#022c22', litAtNight: true, glowColor: 'rgba(52, 211, 153, 0.5)' });
  drawTextured25DBox(ctx, gx, gy - 36, { len: 78, wid: 58, h: 62, angle: 0, roofStyle: 'hip', roofTex: ghostRoof, frontTex: ghostWall, sideTex: ghostWall, wallColor: '#064e3b', roofColor: '#022c22', litAtNight: true, glowColor: 'rgba(52, 211, 153, 0.65)' });

  ctx.save();
  applyUprightBillboardTransform(ctx, gx, gy - 36, false, 74);
  const encInvZ = 1 / Math.max(1, ((window.camera && camera.zoom) || 1) * 0.95);
  ctx.scale(encInvZ, encInvZ);
  ctx.fillStyle = '#6ee7b7'; ctx.font = "700 14.5px 'Crimson Pro', Georgia, serif"; ctx.textAlign = 'center';
  if (window.drawCanvasIconLabel) drawCanvasIconLabel(ctx, `${td(GHOST_ENCLAVE, 'name')}`, 0, -20, 15);
  else ctx.fillText(`${td(GHOST_ENCLAVE, 'name')}`, 0, -20);
  ctx.restore();
};

window.drawWololoShrineWorld = function(ctx) {
  if (!game || !game.wololoEnabled || game.isMultiplayer || typeof WOLOLO_SHRINE === 'undefined') return;
  const ct = getCurrentCameraTransform();
  const heightScale = Math.max(0.56, 1.0 - Math.max(0, (ct.tilt - 0.62) * 1.1));
  const pulse = Math.sin(((game && game.time) || 0) * 0.06) * 10;
  const wx = WOLOLO_SHRINE.x, wy = WOLOLO_SHRINE.y;

  ctx.save();
  ctx.translate(wx, wy);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const grad = ctx.createRadialGradient(0, 0, 18, 0, 0, 220 + pulse);
  grad.addColorStop(0, 'rgba(250, 204, 21, 0.42)');
  grad.addColorStop(0.6, 'rgba(56, 189, 248, 0.18)');
  grad.addColorStop(1, 'rgba(15, 23, 42, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath(); ctx.arc(0, 0, 220 + pulse, 0, Math.PI * 2); ctx.fill();
  ctx.restore();

  ctx.strokeStyle = '#ffd700'; ctx.lineWidth = 2.8; ctx.setLineDash([10, 7]);
  ctx.beginPath(); ctx.arc(0, 0, 185, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
  ctx.restore();

  const shrinePlate = window.getSettlementGroundPlate ? getSettlementGroundPlate('jungle_ruin') : null;
  if (shrinePlate) {
    ctx.save();
    ctx.translate(wx, wy);
    ctx.globalAlpha = 0.90;
    ctx.drawImage(shrinePlate, -110, -88, 220, 176);
    ctx.restore();
  }
  drawStacked25DTerrain(ctx, wx, wy, 72, 'maya_pyramid', 9, 0);

  ctx.save();
  applyUprightBillboardTransform(ctx, wx, wy, false, 32);

  ctx.fillStyle = '#e7e5e4'; ctx.strokeStyle = '#ca8a04'; ctx.lineWidth = 2.2;
  ctx.beginPath(); ctx.ellipse(0, 0, 28, 28 * ct.tilt, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

  const cols = [];
  const colH = 22 * heightScale;
  for (let c = 0; c < 6; c++) {
    const a = (c / 6) * Math.PI * 2 + ct.rot;
    cols.push({ x: Math.cos(a) * 21, y: Math.sin(a) * 21 * ct.tilt });
  }
  cols.sort((a, b) => a.y - b.y);
  for (const cl of cols) {
    ctx.fillStyle = '#f5f5f4'; ctx.strokeStyle = '#78716c'; ctx.lineWidth = 1;
    ctx.fillRect(cl.x - 2.6, cl.y - colH, 5.2, colH);
    ctx.strokeRect(cl.x - 2.6, cl.y - colH, 5.2, colH);
    ctx.fillStyle = '#eab308';
    ctx.fillRect(cl.x - 3.4, cl.y - colH - 2, 6.8, 2.5);
  }

  for (let d = 0; d < 6; d++) {
    const t = d / 6;
    const rD = 24 * Math.cos(t * Math.PI * 0.46);
    const yD = -colH - (d * 3.2) * heightScale;
    ctx.fillStyle = d % 2 === 0 ? '#ca8a04' : '#eab308';
    ctx.strokeStyle = '#713f12'; ctx.lineWidth = 0.9;
    ctx.beginPath(); ctx.ellipse(0, yD, rD, rD * ct.tilt, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }

  const orbY = -colH - 23 * heightScale + Math.sin(((game && game.time) || 0) * 0.08) * 2.5;
  ctx.fillStyle = '#38bdf8'; ctx.shadowColor = '#38bdf8'; ctx.shadowBlur = 14;
  ctx.beginPath(); ctx.arc(0, orbY, 5.2, 0, Math.PI * 2); ctx.fill();
  ctx.shadowBlur = 0;
  ctx.restore();

  ctx.save();
  applyUprightBillboardTransform(ctx, wx, wy, false, 88);
  const shrInvZ = 1 / Math.max(1, ((window.camera && camera.zoom) || 1) * 0.95);
  ctx.scale(shrInvZ, shrInvZ);
  ctx.fillStyle = '#fde047'; ctx.font = "700 14.5px 'Crimson Pro', Georgia, serif"; ctx.textAlign = 'center';
  if (window.drawCanvasIconLabel) drawCanvasIconLabel(ctx, `${td(WOLOLO_SHRINE, 'name')}`, 0, -18, 15);
  else ctx.fillText(`${td(WOLOLO_SHRINE, 'name')}`, 0, -18);
  if (window.player && Math.hypot(player.x - wx, player.y - wy) < 340) {
    ctx.fillStyle = '#bae6fd'; ctx.font = "700 11.5px 'Crimson Pro', Georgia, serif";
    ctx.fillText('[Taste F • Schrein öffnen]', 0, -3);
  }
  ctx.restore();
};

window.drawGhostEnclaveAndShrine25D = function(ctx) {
  window.drawGhostEnclaveWorld(ctx);
  window.drawWololoShrineWorld(ctx);
};

// Echte Schiffs-Kollision gegen Piers, Kaimauern, Leuchttürme & Küstengebäude!
window.resolveWorldBuildingCollision = function(ent, shipRadius = 14) {
  if (!ent) return false;
  let hitAny = false;
  const portsList = (window.getActivePorts ? getActivePorts() : PORTS) || [];

  for (const p of portsList) {
    if (Math.hypot(ent.x - p.x, ent.y - p.y) > 420) continue;
    const lay = ensurePortLayout25D(p);
    for (const col of lay.colliders) {
      const dx = ent.x - col.wx, dy = ent.y - col.wy;
      const dist = Math.hypot(dx, dy);
      const minD = col.r + shipRadius;
      if (dist < minD && dist > 0.001) {
        const push = (minD - dist) + 0.8;
        ent.x += (dx / dist) * push;
        ent.y += (dy / dist) * push;
        if (ent.speed) ent.speed *= 0.45;
        hitAny = true;
      }
    }
  }

  if (window.game && !(game.isMultiplayer && game.mpMode === 'deathmatch')) {
    if (typeof FISHING_VILLAGES !== 'undefined') {
      for (const fv of FISHING_VILLAGES) {
        if (Math.hypot(ent.x - fv.x, ent.y - fv.y) > 120) continue;
        const sAng = fv.seaAngle !== undefined ? fv.seaAngle : Math.PI * 0.5;
        const px = fv.x + Math.cos(sAng) * 28, py = fv.y + Math.sin(sAng) * 28;
        const dx = ent.x - px, dy = ent.y - py;
        const dist = Math.hypot(dx, dy);
        if (dist < 10 + shipRadius && dist > 0.001) {
          ent.x += (dx / dist) * (10 + shipRadius - dist + 0.6);
          ent.y += (dy / dist) * (10 + shipRadius - dist + 0.6);
          if (ent.speed) ent.speed *= 0.5;
          hitAny = true;
        }
      }
    }

    if (Array.isArray(game.ownedPorts) && typeof BASE_PLOTS !== 'undefined') {
      for (const op of game.ownedPorts) {
        const bp = BASE_PLOTS.find(b => b.id === op.foundedPlotId);
        if (bp && Math.hypot(ent.x - bp.x, ent.y - bp.y) < 180) {
        const sAng = bp.seaAngle !== undefined ? bp.seaAngle : Math.PI * 0.5;
        for (const f of [0.35, 0.75]) {
          const px = bp.x + Math.cos(sAng) * (62 * f), py = bp.y + Math.sin(sAng) * (62 * f);
          const dx = ent.x - px, dy = ent.y - py;
          const dist = Math.hypot(dx, dy);
          if (dist < 12 + shipRadius && dist > 0.001) {
            ent.x += (dx / dist) * (12 + shipRadius - dist + 0.6);
            ent.y += (dy / dist) * (12 + shipRadius - dist + 0.6);
            if (ent.speed) ent.speed *= 0.5;
            hitAny = true;
          }
          }
        }
      }
    }
  }

  return hitAny;
};