// ============================================================================
// world_render_ships.js - 1714 - Blood and Doubloons (v4.2 Schiffe, Wasser & HUD)
//   - Originales v4-360°-Schiffsmodelling (Deck, Bordwand & Heckspiegel bündig!)
//   - Korrekt gespiegelte V-Bugwelle + breit auffächerndes Kielwasser achtern
//   - Mehrstufige 2.5D-Kanonenkugel-Fontänen (tex_water_fx.jpg)
//   - 6-Streifen-Windwölbung der Segel, tiefensortierte Heckflagge & ruhige Crew
//   - Seenebel-Schichten & historischer 1714-Messingkompass ohne Minimap
// ============================================================================

window.waterSplashes = window.waterSplashes || [];

// ============================================================================
// 1. KIELWASSER (KORRIGIERTE BUGWELLE & BREITE HECKSPUR) + WASSERFONTÄNEN
// ============================================================================
window.cannonSmokePuffs = window.cannonSmokePuffs || [];

window.spawnCannonSmokePuff = function(wx, wy, angle, kind = 'shot', scale = 1.0) {
  if (!Number.isFinite(wx) || !Number.isFinite(wy)) return;
  const rowIdx = kind === 'ghost' ? 3 : (kind === 'impact' ? 2 : (Math.random() < 0.42 ? 1 : 0));
  const angJitter = angle + (Math.random() - 0.5) * 0.28;
  const spdBase = (kind === 'impact' ? 0.34 : 0.78) * (0.78 + Math.random() * 0.48);
  const wAng = (window.wind && Number.isFinite(wind.angle)) ? wind.angle : 0;
  const wSpd = (window.wind && Number.isFinite(wind.speed)) ? wind.speed : 0.8;

  window.cannonSmokePuffs.push({
    x: wx + (Math.random() - 0.5) * 3.5,
    y: wy + (Math.random() - 0.5) * 3.5,
    vx: Math.cos(angJitter) * spdBase + Math.cos(wAng) * (0.08 * wSpd),
    vy: Math.sin(angJitter) * spdBase + Math.sin(wAng) * (0.08 * wSpd),
    angle: angJitter,
    spinOffset: (Math.random() - 0.5) * 0.45,
    flipY: Math.random() < 0.5 ? -1 : 1,
    rowIdx,
    scale: Math.max(0.48, Math.min(1.45, scale * (0.84 + Math.random() * 0.30))),
    age: Math.random() * 2.5,
    maxAge: Math.round((kind === 'impact' ? 28 : (rowIdx === 1 ? 52 : 42)) * (0.86 + Math.random() * 0.28))
  });
  if (window.cannonSmokePuffs.length > 96) window.cannonSmokePuffs.shift();
};

window.updateAndDrawCannonSmoke25D = function(ctx, viewBounds, dtScale = 1.0) {
  const list = window.cannonSmokePuffs;
  if (!list || list.length === 0) return;
  const ct = getCurrentCameraTransform();

  for (let i = list.length - 1; i >= 0; i--) {
    const p = list[i];
    if (dtScale > 0) {
      p.age += dtScale;
      p.x += p.vx * dtScale;
      p.y += p.vy * dtScale;
      p.vx *= Math.pow(0.955, dtScale);
      p.vy *= Math.pow(0.955, dtScale);
    }
    if (p.age >= p.maxAge) {
      const last = list.length - 1;
      if (i !== last) list[i] = list[last];
      list.pop();
      continue;
    }
    if (viewBounds && (p.x < viewBounds.minX - 110 || p.x > viewBounds.maxX + 110 || p.y < viewBounds.minY - 110 || p.y > viewBounds.maxY + 110)) continue;

    const prog = p.age / p.maxAge;
    const fIdx = prog < 0.13 ? 0 : (prog < 0.38 ? 1 : (prog < 0.70 ? 2 : 3));
    const spr = window.getCannonSmokeFrame ? getCannonSmokeFrame(p.rowIdx, fIdx) : null;
    if (!spr) continue;

    const grow = 0.64 + prog * 0.78;
    const sz = 38 * p.scale * grow;
    // Luftig-weiche Deckkraft: mehrere überlappende Breitseiten-Wolken verdichten sich natürlich statt zu einem grauen Block!
    const alpha = prog < 0.13 ? 0.88 : Math.max(0, Math.pow(1 - prog, 1.25) * 0.58);

    ctx.save();
    applyUprightBillboardTransform(ctx, p.x, p.y, false, 6 + prog * 10);
    if (fIdx === 0 || p.rowIdx === 3) ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = alpha;
    ctx.rotate(p.angle + ct.rot + (p.spinOffset || 0) * prog);
    if (p.flipY < 0 && fIdx > 0) ctx.scale(1, -1);
    ctx.drawImage(spr, -sz * 0.22, -sz * 0.5, sz, sz);
    ctx.restore();
  }
};

function getShipStormIntensityAt(wx, wy) {
  if (typeof storms === 'undefined' || !Array.isArray(storms)) return 0;
  let maxS = 0;
  for (let i = 0; i < storms.length; i++) {
    const st = storms[i];
    const d = Math.hypot(wx - st.x, wy - st.y);
    if (d < st.r) {
      const f = Math.min(1, (1 - d / st.r) * 1.6) * (st.intensity || 0.8);
      if (f > maxS) maxS = f;
    }
  }
  return maxS;
}

window.updateShipWakeTrail = function(ship, dtScale = 1) {
  if (!ship) return;
  ship._wakeTrail = ship._wakeTrail || [];
  const spd = Math.abs(ship.speed || 0);
  const L = ship.length || (SHIP_CLASSES[ship.clsKey] || SHIP_CLASSES.sloop).length || 58;
  const W = ship.width  || (SHIP_CLASSES[ship.clsKey] || SHIP_CLASSES.sloop).width  || 21;

  // Deutlich längere Lebensdauer (0.0052 statt 0.015) für eine weit über das Meer gezogene Kielwasserspur!
  for (let i = ship._wakeTrail.length - 1; i >= 0; i--) {
    const n = ship._wakeTrail[i];
    n.age += 0.0052 * dtScale;
    if (n.age >= 1) ship._wakeTrail.splice(i, 1);
  }

  if (spd > 0.10) {
    const sternX = ship.x - Math.cos(ship.angle) * (L * 0.44);
    const sternY = ship.y - Math.sin(ship.angle) * (L * 0.44);
    const last = ship._wakeTrail[ship._wakeTrail.length - 1];
    const spacing = Math.max(7, W * 0.34);
    if (!last || Math.hypot(sternX - last.x, sternY - last.y) >= spacing) {
      ship._wakeTrail.push({
        x: sternX,
        y: sternY,
        angle: ship.angle,
        baseW: W * (0.68 + Math.min(0.28, spd * 0.12)),
        alpha: Math.min(0.76, 0.26 + spd * 0.20),
        age: 0
      });
      if (ship._wakeTrail.length > 78) ship._wakeTrail.shift();
    }
  }
};

window.drawShipWake25D = function(ctx, ship, viewBounds, windTime = 0) {
  if (!ship) return;
  if (viewBounds && (ship.x < viewBounds.minX - 420 || ship.x > viewBounds.maxX + 420 || ship.y < viewBounds.minY - 420 || ship.y > viewBounds.maxY + 420)) return;

  const L = ship.length || 58;
  const W = ship.width  || 21;
  const halfL = L * 0.5;
  const halfW = W * 0.5;
  const spd = Math.abs(ship.speed || 0);
  const stormInt = getShipStormIntensityAt(ship.x, ship.y);

  const ribbonSpr = window.getWakeRibbonSprite ? getWakeRibbonSprite('ribbon_tile') : null;
  const tailSpr   = window.getWakeRibbonSprite ? getWakeRibbonSprite('wake_tail')   : null;
  const bowVSpr   = window.getWakeRibbonSprite ? getWakeRibbonSprite(stormInt > 0.35 ? 'bow_storm' : 'bow_v') : null;
  const eddySpr   = window.getWakeRibbonSprite ? getWakeRibbonSprite('eddy_swirl')  : null;

  ctx.save();
  ctx.globalCompositeOperation = 'screen';

  // 1. Langgezogenes, zusammenhängendes Fahrwasser-Band über bis zu 78 Wegpunkte achtern!
  const trail = ship._wakeTrail || [];
  if (trail.length >= 2) {
    for (let i = 0; i < trail.length - 1; i++) {
      const n0 = trail[i];
      const n1 = trail[i + 1];
      const segDx = n1.x - n0.x, segDy = n1.y - n0.y;
      const segDist = Math.hypot(segDx, segDy);
      if (segDist < 1 || segDist > 95) continue;

      const midAge = (n0.age + n1.age) * 0.5;
      const fade = Math.pow(Math.max(0, 1 - midAge), 1.45);
      const a = Math.min(0.62, n0.alpha * fade * (0.72 + stormInt * 0.25));
      if (a <= 0.012) continue;

      const segAng = Math.atan2(segDy, segDx);
      const ribW = (n0.baseW * (0.76 + midAge * 0.92));
      const drawLen = segDist * 1.38;

      ctx.save();
      ctx.translate((n0.x + n1.x) * 0.5, (n0.y + n1.y) * 0.5);
      ctx.rotate(segAng);
      ctx.globalAlpha = a;
      if (ribbonSpr) {
        ctx.drawImage(ribbonSpr, -drawLen * 0.52, -ribW * 0.5, drawLen, ribW);
      } else {
        ctx.fillStyle = 'rgba(205, 242, 255, 0.45)';
        ctx.fillRect(-drawLen * 0.5, -ribW * 0.35, drawLen, ribW * 0.7);
      }
      ctx.restore();
    }
  }

  // 2. Dichtes Ruderwasser direkt am Heck + scharf geschnittene V-Bugwelle (bzw. Sturm-Gischtbrecher!)
  if (spd > 0.08) {
    const wakePower = Math.min(1.0, spd / 2.0);
    ctx.save();
    ctx.translate(ship.x, ship.y);
    ctx.rotate(ship.angle);

    if (tailSpr) {
      const tailLen = L * (1.05 + wakePower * 0.95);
      const tailW   = W * (0.92 + wakePower * 0.32);
      ctx.globalAlpha = Math.min(0.78, 0.30 + wakePower * 0.40);
      ctx.drawImage(tailSpr, -halfL - tailLen * 0.88, -tailW * 0.5, tailLen, tailW);
    } else if (eddySpr) {
      ctx.globalAlpha = 0.38 * wakePower;
      ctx.drawImage(eddySpr, -halfL - W * 0.8, -halfW * 0.7, W * 1.2, W * 1.4);
    }

    if (bowVSpr) {
      // In `tex_wake_ribbons.jpg` zeigt die V-Spitze von `bow_v` bereits nach RECHTS (+X = Bug!),
      // sodass die beiden Gischtarme exakt entlang der Bordwand nach achtern (-X) streichen!
      const pulse = 1 + Math.sin(windTime * 6.5 + ship.x * 0.02) * (0.04 + stormInt * 0.06);
      const bw = L * (0.64 + wakePower * 0.28 + stormInt * 0.16) * pulse;
      const bh = W * (1.28 + wakePower * 0.42 + stormInt * 0.34) * pulse;
      ctx.globalAlpha = Math.min(0.88, 0.30 + wakePower * 0.44 + stormInt * 0.20);
      if (stormInt > 0.35) {
        ctx.drawImage(bowVSpr, halfL * 0.15, -bh * 0.5, bw * 0.92, bh);
      } else {
        ctx.drawImage(bowVSpr, halfL * 0.98 - bw, -bh * 0.5, bw, bh);
      }
    }
    ctx.restore();
  }

  ctx.restore();
};

window.spawnWaterSplash = function(wx, wy, scale = 1.0, kind = 'cannon') {
  if (!Number.isFinite(wx) || !Number.isFinite(wy)) return;
  window.waterSplashes.push({
    x: wx, y: wy,
    scale: Math.max(0.42, Math.min(2.2, scale)),
    kind,
    age: 0,
    maxAge: kind === 'small' ? 24 : (kind === 'heavy' ? 48 : 38),
    flipX: Math.random() < 0.5
  });
  if (window.waterSplashes.length > 90) window.waterSplashes.shift();
};

window.updateWaterSplashes = function(dtScale = 1) {
  for (let i = window.waterSplashes.length - 1; i >= 0; i--) {
    const sp = window.waterSplashes[i];
    sp.age += dtScale;
    if (sp.age >= sp.maxAge) window.waterSplashes.splice(i, 1);
  }
};

window.drawWaterSplashes25D = function(ctx, viewBounds) {
  if (!window.waterSplashes || window.waterSplashes.length === 0) return;
  const ringSpr = window.getWaterFxSprite ? (getWaterFxSprite('shock_ring') || getWaterFxSprite('splash_3')) : null;

  for (const sp of window.waterSplashes) {
    if (viewBounds && (sp.x < viewBounds.minX - 120 || sp.x > viewBounds.maxX + 120 || sp.y < viewBounds.minY - 120 || sp.y > viewBounds.maxY + 120)) continue;
    const t = sp.age / sp.maxAge;

    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const ringR = (14 + t * 38) * sp.scale;
    ctx.globalAlpha = Math.max(0, (1 - t) * 0.78);
    if (ringSpr) {
      ctx.drawImage(ringSpr, sp.x - ringR, sp.y - ringR * 0.72, ringR * 2, ringR * 1.44);
    } else {
      ctx.strokeStyle = '#e0f2fe'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(sp.x, sp.y, ringR, ringR * 0.65, 0, 0, Math.PI * 2); ctx.stroke();
    }

    if (t < 0.84) {
      let sprKey = 'splash_0';
      if (sp.kind === 'small') sprKey = t < 0.45 ? 'splash_small' : 'splash_2';
      else if (sp.kind === 'heavy' && t > 0.16 && t < 0.56) sprKey = 'splash_heavy';
      else if (t < 0.22) sprKey = 'splash_0';
      else if (t < 0.52) sprKey = 'splash_1';
      else sprKey = 'splash_2';

      const colSpr = window.getWaterFxSprite ? getWaterFxSprite(sprKey) : null;
      applyUprightBillboardTransform(ctx, sp.x, sp.y, sp.flipX, 0);
      const hGrow = t < 0.28 ? (0.55 + (t / 0.28) * 0.55) : (1.10 - ((t - 0.28) / 0.56) * 0.42);
      const wDraw = 44 * sp.scale * (0.85 + t * 0.35);
      const hDraw = 68 * sp.scale * Math.max(0.35, hGrow);
      ctx.globalAlpha = Math.min(0.96, (1 - t * 0.92) * 1.15);

      if (colSpr) {
        ctx.drawImage(colSpr, -wDraw * 0.5, -hDraw * 0.92, wDraw, hDraw);
      } else {
        ctx.fillStyle = 'rgba(240, 249, 255, 0.85)';
        ctx.beginPath();
        ctx.moveTo(-wDraw * 0.22, 0); ctx.lineTo(0, -hDraw); ctx.lineTo(wDraw * 0.22, 0);
        ctx.closePath(); ctx.fill();
      }
    }
    ctx.restore();
  }
};

// ============================================================================
// 2. ORIGINALES V4-2.5D-SCHIFFSMODELLING + GEBLÄHTE SEGEL + SORTIERTE FLAGGE
// ============================================================================
function drawCurvedSailStripQuad(ctx, img, sy0, shSlice, pTL, pTR, pBR, pBL, shadeDelta) {
  const sw = img.width;
  const tri = (u0, v0, u1, v1, u2, v2, q0, q1, q2) => {
    const denom = u0 * (v2 - v1) - u1 * v2 + u2 * v1 + (u1 - u2) * v0;
    if (Math.abs(denom) < 0.0001) return;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(q0[0], q0[1]); ctx.lineTo(q1[0], q1[1]); ctx.lineTo(q2[0], q2[1]);
    ctx.closePath();
    ctx.clip();
    const m11 = -(v0 * (q2[0] - q1[0]) - v1 * q2[0] + v2 * q1[0] + (v1 - v2) * q0[0]) / denom;
    const m12 =  (v1 * q2[1] + v0 * (q1[1] - q2[1]) - v2 * q1[1] + (v2 - v1) * q0[1]) / denom;
    const m21 =  (u0 * (q2[0] - q1[0]) - u1 * q2[0] + u2 * q1[0] + (u1 - u2) * q0[0]) / denom;
    const m22 = -(u1 * q2[1] + u0 * (q1[1] - q2[1]) - u2 * q1[1] + (u2 - u1) * q0[1]) / denom;
    const dx  =  (u0 * (v2 * q1[0] - v1 * q2[0]) + v0 * (u1 * q2[0] - u2 * q1[0]) + (u2 * v1 - u1 * v2) * q0[0]) / denom;
    const dy  =  (u0 * (v2 * q1[1] - v1 * q2[1]) + v0 * (u1 * q2[1] - u2 * q1[1]) + (u2 * v1 - u1 * v2) * q0[1]) / denom;
    ctx.transform(m11, m12, m21, m22, dx, dy);
    ctx.drawImage(img, 0, 0);
    ctx.restore();
  };

  // 0.35px Überlappung zwischen den Streifen verhindert jede Haarlinie
  const pBLn = [pBL[0], pBL[1] + 0.35], pBRn = [pBR[0], pBR[1] + 0.35];
  tri(0, sy0, sw, sy0, sw, sy0 + shSlice, pTL, pTR, pBRn);
  tri(0, sy0, sw, sy0 + shSlice, 0, sy0 + shSlice, pTL, pBRn, pBLn);

  if (Math.abs(shadeDelta) > 0.015) {
    ctx.fillStyle = shadeDelta > 0
      ? `rgba(255, 250, 235, ${Math.min(0.24, shadeDelta).toFixed(3)})`
      : `rgba(12, 18, 28, ${Math.min(0.28, -shadeDelta).toFixed(3)})`;
    ctx.beginPath();
    ctx.moveTo(pTL[0], pTL[1]); ctx.lineTo(pTR[0], pTR[1]);
    ctx.lineTo(pBR[0], pBR[1]); ctx.lineTo(pBL[0], pBL[1]);
    ctx.closePath();
    ctx.fill();
  }
}

window.drawDetailedShip = function(ctx, ship, isPlayer, isEscort = false) {
  if (!ship) return;
  const ct = getCurrentCameraTransform();
  const halfL = ship.length / 2;
  const halfW = ship.width / 2;
  const ext = ship.cannonExtendPct || 0;
  const hullRatio = Math.max(0, ship.hull / Math.max(1, ship.maxHull));
  const sailHealth = Math.max(0, ship.sail / Math.max(1, ship.maxSail));
  const spd = ship.speed || 0;
  const isGhostLook = !!(ship.isGhost || ship.hasGhostVisual || (isPlayer && (player.isGhostShip || player.hasGhostVisual || (game.captain && game.captain.isGhostCaptain))));
  const hasTallPoop = (ship.cannonsPerSide >= 6 || ship.clsKey === 'flute' || ship.clsKey === 'galleon' || ship.clsKey === 'manowar');

  const hullDmgStage = hullRatio > 0.78 ? 0 : (hullRatio > 0.50 ? 1 : (hullRatio > 0.25 ? 2 : 3));
  const sailsFurled = isPlayer ? (ship.sailSetting === 0) : (ship.sailStage === 0);
  const sailDmgStage = sailsFurled ? 0 : (sailHealth > 0.78 ? 1 : (sailHealth > 0.52 ? 2 : (sailHealth > 0.28 ? 3 : 4)));
  const variantKey = isGhostLook ? 'ghost' : (isPlayer ? (game.allegiance || 'player') : (isEscort ? 'escort' : (ship.faction || 'pirates')));
  const sailStyleKey = isGhostLook ? 'ghost' : (variantKey === 'pirates' && !isPlayer && (ship.isBountyHunter || ship.cannonsPerSide >= 6) ? 'pirates_black' : variantKey);

  // 1. Wasser-Ebene: Enter-Schutzring, Feuerwinkel-Fächer & Rumpfschatten
  ctx.save();
  ctx.translate(ship.x, ship.y);
  ctx.rotate(ship.angle);

  if (ship.inBoardingLock || (ship.boardingInvulnTimer && ship.boardingInvulnTimer > 0)) {
    ctx.strokeStyle = '#38bdf8'; ctx.fillStyle = 'rgba(56, 189, 248, 0.14)';
    ctx.lineWidth = 2.6; ctx.setLineDash([8, 6]);
    ctx.beginPath(); ctx.ellipse(0, 0, halfL * 1.35, halfW * 1.80, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.setLineDash([]);
  }

  if (isPlayer && ext > 0.25) {
    const cStats = window.getPlayerEquippedCannonStats ? getPlayerEquippedCannonStats() : { avgRangeMult: 0.9 };
    const range = Math.round(145 * (cStats.avgRangeMult || 0.9)) * ext;
    const anyPortReady = ship.portCannons.some((c, idx) => c <= 0 && (!ship.portCannonDamage || ship.portCannonDamage[idx] <= 0)) && ext > 0.75;
    const anyStbdReady = ship.stbdCannons.some((c, idx) => c <= 0 && (!ship.stbdCannonDamage || ship.stbdCannonDamage[idx] <= 0)) && ext > 0.75;
    ctx.fillStyle = anyPortReady ? 'rgba(46, 204, 113, 0.10)' : 'rgba(231, 76, 60, 0.04)';
    ctx.beginPath(); ctx.moveTo(-halfL * 0.55, -halfW); ctx.lineTo(-halfL * 0.85, -halfW - range); ctx.lineTo(halfL * 0.85, -halfW - range); ctx.lineTo(halfL * 0.55, -halfW); ctx.closePath(); ctx.fill();
    ctx.fillStyle = anyStbdReady ? 'rgba(46, 204, 113, 0.10)' : 'rgba(231, 76, 60, 0.04)';
    ctx.beginPath(); ctx.moveTo(-halfL * 0.55, halfW); ctx.lineTo(-halfL * 0.85, halfW + range); ctx.lineTo(halfL * 0.85, halfW + range); ctx.lineTo(halfL * 0.55, halfW); ctx.closePath(); ctx.fill();
  }

  const shGrad = ctx.createRadialGradient(0, 2, halfW * 0.2, 0, 2, halfL * 1.12);
  shGrad.addColorStop(0, 'rgba(1, 6, 15, 0.68)');
  shGrad.addColorStop(0.7, 'rgba(1, 8, 18, 0.34)');
  shGrad.addColorStop(1, 'rgba(1, 8, 18, 0)');
  ctx.fillStyle = shGrad;
  ctx.beginPath(); ctx.ellipse(-2, 3, halfL * 1.12, halfW * 1.22, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();

  // 2. Sauberes v0.7.4-2.5D-Rumpfmodelling (KEIN brauner Kastenstreifen mehr zwischen Deck & Bordwand + echter Sturm-Seegang!)
  const gTickNow = (game && game.time) || 0;
  const stormInt = getShipStormIntensityAt(ship.x, ship.y);
  const swellPhase = gTickNow * (0.045 + stormInt * 0.038) + ship.x * 0.014 + ship.y * 0.011;
  const stormHeaveZ = stormInt > 0.05 ? Math.sin(swellPhase) * (4.8 * stormInt) : 0;

  ctx.save();
  applyUprightBillboardTransform(ctx, ship.x, ship.y, false, stormHeaveZ);

  const screenAng = ship.angle + ct.rot;
  const cosA = Math.cos(screenAng);
  const sinA = Math.sin(screenAng);
  const heightScale = Math.max(0.55, 1.0 - Math.max(0, (ct.tilt - 0.62) * 1.1));
  const isosp = (lx, ly, h = 0) => [
    lx * cosA - ly * sinA,
    (lx * sinA + ly * cosA) * ct.tilt - h * heightScale
  ];

  // Sanftes Wiegen auf ruhiger See, kräftiges Rollen & Stampfen im Sturm!
  const waveRoll = Math.sin(swellPhase) * (0.018 + stormInt * 0.075);
  ctx.rotate(waveRoll);

  const hullH = Math.max(8.2, ship.width * 0.40) + (hasTallPoop ? 2.6 : 0);
  const poopH = hullH + (hasTallPoop ? 5.2 : 3.4);

  const deckSpr  = getShipComponentSprite(ship.clsKey, 'decks',  hullDmgStage, variantKey, isGhostLook);
  const sideSpr  = getShipComponentSprite(ship.clsKey, 'sides',  hullDmgStage, variantKey, isGhostLook);
  const sternSpr = getShipComponentSprite(ship.clsKey, 'sterns', hullDmgStage, variantKey, isGhostLook);

  // Geschmeidige Rumpf-Spantenkurve: `hWaist` liegt auf Höhe des tieferen Mittel-Schanzkleids (~0.76),
  // damit NIEMALS ein starrer brauner Kastenblock zwischen Seitenwand-Ausschnitt und Holzdeck hervorschaut!
  const HULL_STATIONS = [
    { x: -0.95, y: 0.72, hT: 1.04, hDeck: 0.84, hB: 0.06 },
    { x: -0.66, y: 0.90, hT: 0.96, hDeck: 0.78, hB: 0.02 },
    { x: -0.22, y: 0.96, hT: 0.92, hDeck: 0.74, hB: 0.00 },
    { x:  0.24, y: 0.94, hT: 0.92, hDeck: 0.74, hB: 0.00 },
    { x:  0.60, y: 0.78, hT: 0.95, hDeck: 0.77, hB: 0.03 },
    { x:  0.85, y: 0.44, hT: 1.00, hDeck: 0.81, hB: 0.08 },
    { x:  1.00, y: 0.00, hT: 1.04, hDeck: 0.84, hB: 0.14 }
  ];

  const buildDeckContourRing = (widthScale = 0.96, lenScale = 0.985, hBias = 0.0) => {
    const ring = [];
    for (let i = HULL_STATIONS.length - 1; i >= 0; i--) {
      const st = HULL_STATIONS[i];
      ring.push(isosp(halfL * st.x * lenScale, halfW * st.y * widthScale, hullH * (st.hDeck + hBias)));
    }
    for (let i = 0; i < HULL_STATIONS.length - 1; i++) {
      const st = HULL_STATIONS[i];
      ring.push(isosp(halfL * st.x * lenScale, -halfW * st.y * widthScale, hullH * (st.hDeck + hBias)));
    }
    return ring;
  };

  // Tiefer liegender dunkler Schiffsboden verhindert jedes Durchblitzen von blauem Meerwasser
  const innerCoreRing = buildDeckContourRing(0.92, 0.96, -0.10);
  ctx.fillStyle = isGhostLook ? '#03261e' : '#1e1209';
  ctx.beginPath();
  innerCoreRing.forEach((pt, idx) => idx === 0 ? ctx.moveTo(pt[0], pt[1]) : ctx.lineTo(pt[0], pt[1]));
  ctx.closePath();
  ctx.fill();

  const deckClipRing = buildDeckContourRing(0.97, 0.99, 0.02);

  const drawMappedTopDeck = () => {
    ctx.save();
    ctx.beginPath();
    deckClipRing.forEach((pt, idx) => idx === 0 ? ctx.moveTo(pt[0], pt[1]) : ctx.lineTo(pt[0], pt[1]));
    ctx.closePath();
    // Solide Grundfüllung in Plankenfarbe dichtet jede kleinste Randfuge zur Bordwand ab!
    ctx.fillStyle = isGhostLook ? '#06372c' : '#4a2f18';
    ctx.fill();
    ctx.clip();

    if (deckSpr) {
      ctx.translate(0, -hullH * 0.78 * heightScale);
      ctx.scale(1, ct.tilt);
      ctx.rotate(screenAng);
      const dLen = ship.length * 0.99;
      const dWid = ship.width * 0.98;
      ctx.drawImage(deckSpr, -dLen * 0.485, -dWid * 0.5, dLen, dWid);
    }
    ctx.restore();
  };

  const drawHullWallQuad = (img, sx0, sx1, pTL, pTR, pBR, pBL) => {
    const sh = img.height;
    const tri = (u0, v0, u1, v1, u2, v2, q0, q1, q2) => {
      const denom = u0 * (v2 - v1) - u1 * v2 + u2 * v1 + (u1 - u2) * v0;
      if (Math.abs(denom) < 0.0001) return;
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(q0[0], q0[1]); ctx.lineTo(q1[0], q1[1]); ctx.lineTo(q2[0], q2[1]);
      ctx.closePath();
      ctx.clip();
      const m11 = -(v0 * (q2[0] - q1[0]) - v1 * q2[0] + v2 * q1[0] + (v1 - v2) * q0[0]) / denom;
      const m12 =  (v1 * q2[1] + v0 * (q1[1] - q2[1]) - v2 * q1[1] + (v2 - v1) * q0[1]) / denom;
      const m21 =  (u0 * (q2[0] - q1[0]) - u1 * q2[0] + u2 * q1[0] + (u1 - u2) * q0[0]) / denom;
      const m22 = -(u1 * q2[1] + u0 * (q1[1] - q2[1]) - u2 * q1[1] + (u2 - u1) * q0[1]) / denom;
      const dx  =  (u0 * (v2 * q1[0] - v1 * q2[0]) + v0 * (u1 * q2[0] - u2 * q1[0]) + (u2 * v1 - u1 * v2) * q0[0]) / denom;
      const dy  =  (u0 * (v2 * q1[1] - v1 * q2[1]) + v0 * (u1 * q2[1] - u2 * q1[1]) + (u2 * v1 - u1 * v2) * q0[1]) / denom;
      ctx.transform(m11, m12, m21, m22, dx, dy);
      ctx.drawImage(img, 0, 0);
      ctx.restore();
    };
    tri(sx0, 0, sx1, 0, sx1, sh, pTL, pTR, pBR);
    tri(sx0, 0, sx1, sh, sx0, sh, pTL, pBR, pBL);
  };

  // v0.7.9 ECHTE SEGMENTWEISE 2.5D-TIEFENSORTIERUNG DES GESAMTEN RUMPFUMFANGS (13 Segmente):
  // Jedes einzelne Spant-Segment (Backbord 0..5, Steuerbord 0..5 + Heckspiegel) prüft über seine
  // echte Außen-Normale (nx * sinA + ny * cosA), ob die Kamera auf die AUSSENBORDWAND oder von innen
  // gegen das abgewandte SCHANZKLEID blickt. Dadurch verschwindet bei keinem Drehwinkel mehr ein Segment!
  const sw = sideSpr ? sideSpr.width : 256;
  const segCount = HULL_STATIONS.length - 1;
  const backInnerWalls = [];
  const frontOuterWalls = [];

  for (const sideSign of [-1, 1]) {
    for (let s = 0; s < segCount; s++) {
      const a = HULL_STATIONS[s], b = HULL_STATIONS[s + 1];
      const ax = halfL * a.x, ay = sideSign * halfW * a.y;
      const bx = halfL * b.x, by = sideSign * halfW * b.y;

      // Äußere 2D-Normale dieses Bordwand-Abschnitts in Schiffskoordinaten
      const txSeg = bx - ax, tySeg = by - ay;
      const nx = sideSign * txSeg === 0 ? 0 : (sideSign > 0 ? -tySeg : tySeg);
      const ny = sideSign > 0 ? txSeg : -txSeg;
      const facing = nx * sinA + ny * cosA;
      const midDepth = ((ax + bx) * 0.5) * sinA + ((ay + by) * 0.5) * cosA;

      if (facing >= -0.001) {
        frontOuterWalls.push({
          kind: 'side', sideSign, s, a, b, depth: midDepth
        });
      } else {
        backInnerWalls.push({
          kind: 'inner_side', sideSign, a, b, depth: midDepth
        });
      }
    }
  }

  // Heckspiegel: Außen-Normale zeigt nach (-1, 0) -> Kamera-Skalarprodukt ist (-sinA)
  const st0 = HULL_STATIONS[0];
  const sternDepth = (halfL * st0.x) * sinA;
  if (-sinA >= -0.001) {
    frontOuterWalls.push({ kind: 'stern', depth: sternDepth });
  } else {
    backInnerWalls.push({ kind: 'inner_stern', depth: sternDepth });
  }

  // 1) Abgewandte Innenseite des Schanzkleids (vor dem Deck, solide Holz-/Geisterwand ohne Textur-Umstülpung!)
  backInnerWalls.sort((u, v) => u.depth - v.depth);
  const innerBulwarkFill = isGhostLook ? '#052e25' : '#331e0e';
  const innerBulwarkStroke = isGhostLook ? 'rgba(52, 211, 153, 0.35)' : 'rgba(20, 11, 5, 0.75)';
  for (const bw of backInnerWalls) {
    ctx.save();
    ctx.fillStyle = innerBulwarkFill;
    ctx.strokeStyle = innerBulwarkStroke;
    ctx.lineWidth = 0.85;
    ctx.beginPath();
    if (bw.kind === 'inner_side') {
      const { sideSign, a, b } = bw;
      const pTL = isosp(halfL * a.x, sideSign * halfW * a.y,        hullH * (a.hT + 0.07));
      const pTR = isosp(halfL * b.x, sideSign * halfW * b.y,        hullH * (b.hT + 0.07));
      const pBR = isosp(halfL * b.x, sideSign * halfW * b.y * 0.94, hullH * (b.hDeck - 0.12));
      const pBL = isosp(halfL * a.x, sideSign * halfW * a.y * 0.94, hullH * (a.hDeck - 0.12));
      ctx.moveTo(pTL[0], pTL[1]); ctx.lineTo(pTR[0], pTR[1]);
      ctx.lineTo(pBR[0], pBR[1]); ctx.lineTo(pBL[0], pBL[1]);
    } else {
      const sLT = isosp(halfL * st0.x, -halfW * st0.y,        hullH * (st0.hT + 0.08));
      const sRT = isosp(halfL * st0.x,  halfW * st0.y,        hullH * (st0.hT + 0.08));
      const sRB = isosp(halfL * st0.x,  halfW * st0.y * 0.94, hullH * (st0.hDeck - 0.12));
      const sLB = isosp(halfL * st0.x, -halfW * st0.y * 0.94, hullH * (st0.hDeck - 0.12));
      ctx.moveTo(sLT[0], sLT[1]); ctx.lineTo(sRT[0], sRT[1]);
      ctx.lineTo(sRB[0], sRB[1]); ctx.lineTo(sLB[0], sLB[1]);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // 2) Geclipptes Oberdeck bündig im Rumpf
  drawMappedTopDeck();

  // 3) Alle zur Kamera zeigenden Außenbord-Segmente & ggf. Heckspiegel (100% opak, streng von hinten nach vorne sortiert!)
  frontOuterWalls.sort((u, v) => u.depth - v.depth);
  const hullBackingFill = isGhostLook ? '#042820' : '#24150a';

  for (const fw of frontOuterWalls) {
    if (fw.kind === 'side') {
      const { sideSign, a, b } = fw;
      const u0 = (a.x + 0.95) / 1.95;
      const u1 = (b.x + 0.95) / 1.95;

      const pTL = isosp(halfL * a.x, sideSign * halfW * a.y,        hullH * (a.hT + 0.07));
      const pTR = isosp(halfL * b.x, sideSign * halfW * b.y,        hullH * (b.hT + 0.07));
      const pBR = isosp(halfL * b.x, sideSign * halfW * b.y * 0.86, hullH * (b.hB - 0.03));
      const pBL = isosp(halfL * a.x, sideSign * halfW * a.y * 0.86, hullH * (a.hB - 0.03));

      const dirX = pTR[0] - pTL[0], dirY = pTR[1] - pTL[1];
      const dLen = Math.hypot(dirX, dirY) || 1;
      const ox = (dirX / dLen) * 0.95, oy = (dirY / dLen) * 0.95;
      const qTR = [pTR[0] + ox, pTR[1] + oy];
      const qBR = [pBR[0] + ox, pBR[1] + oy];

      // Solide Holz-Unterfütterung hinter dem Textur-Quad verhindert jedes Durchscheinen an schmalen Kanten
      ctx.save();
      ctx.fillStyle = hullBackingFill;
      ctx.beginPath();
      ctx.moveTo(pTL[0], pTL[1]); ctx.lineTo(qTR[0], qTR[1]);
      ctx.lineTo(qBR[0], qBR[1]); ctx.lineTo(pBL[0], pBL[1]);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      if (sideSpr) {
        drawHullWallQuad(sideSpr, u0 * sw, u1 * sw, pTL, qTR, qBR, pBL);
      }
    } else if (fw.kind === 'stern') {
      const sLeftTop  = isosp(halfL * st0.x, -halfW * st0.y,        hullH * (st0.hT + 0.08));
      const sRightTop = isosp(halfL * st0.x,  halfW * st0.y,        hullH * (st0.hT + 0.08));
      const sRightBot = isosp(halfL * st0.x,  halfW * st0.y * 0.86, hullH * (st0.hB - 0.03));
      const sLeftBot  = isosp(halfL * st0.x, -halfW * st0.y * 0.86, hullH * (st0.hB - 0.03));

      ctx.save();
      ctx.fillStyle = hullBackingFill;
      ctx.beginPath();
      ctx.moveTo(sLeftTop[0], sLeftTop[1]); ctx.lineTo(sRightTop[0], sRightTop[1]);
      ctx.lineTo(sRightBot[0], sRightBot[1]); ctx.lineTo(sLeftBot[0], sLeftBot[1]);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      if (sternSpr) {
        const tx = sRightTop[0] - sLeftTop[0];
        const ty = sRightTop[1] - sLeftTop[1];
        const bx = sLeftBot[0]  - sLeftTop[0];
        const by = sLeftBot[1]  - sLeftTop[1];
        if (Math.hypot(tx, ty) > 0.45) {
          ctx.save();
          ctx.globalAlpha = 1.0;
          ctx.transform(
            tx / sternSpr.width,  ty / sternSpr.width,
            bx / sternSpr.height, by / sternSpr.height,
            sLeftTop[0], sLeftTop[1]
          );
          ctx.drawImage(sternSpr, 0, 0);
          ctx.restore();
        }
      }
    }
  }

  // 4) Durchgehender 2.5D-Schandeckel (obere Relingleiste), der Deck, Bordwände & Heck verschweißt
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = isGhostLook ? 'rgba(52, 211, 153, 0.48)' : 'rgba(64, 40, 20, 0.86)';
  ctx.lineWidth = Math.max(1.25, ship.width * 0.055);
  for (const sideSign of [-1, 1]) {
    ctx.beginPath();
    for (let i = 0; i < HULL_STATIONS.length; i++) {
      const st = HULL_STATIONS[i];
      const pt = isosp(halfL * st.x, sideSign * halfW * st.y * 0.98, hullH * (st.hT + 0.06));
      if (i === 0) ctx.moveTo(pt[0], pt[1]); else ctx.lineTo(pt[0], pt[1]);
    }
    ctx.stroke();
  }
  const pSternL = isosp(halfL * st0.x, -halfW * st0.y * 0.98, hullH * (st0.hT + 0.07));
  const pSternR = isosp(halfL * st0.x,  halfW * st0.y * 0.98, hullH * (st0.hT + 0.07));
  ctx.beginPath(); ctx.moveTo(pSternL[0], pSternL[1]); ctx.lineTo(pSternR[0], pSternR[1]); ctx.stroke();
  ctx.restore();

  // Ausgerollte Geschützrohre
  const numCannons = ship.cannonsPerSide || 0;
  const activePerSide = window.getShipMannedCannonsPerSide ? getShipMannedCannonsPerSide(ship, isPlayer) : numCannons;
  const usableLength = ship.length * 0.52;
  const portDmgArr = ship.portCannonDamage || [], stbdDmgArr = ship.stbdCannonDamage || [];
  const gunH = hullH * 0.54;

  if (ext > 0.20) {
    for (let i = 0; i < Math.min(numCannons, activePerSide); i++) {
      const tPos = numCannons === 1 ? 0 : (i / (numCannons - 1)) - 0.5;
      const cx = tPos * usableLength;
      const pDamaged = (portDmgArr[i] || 0) > 0;
      const sDamaged = (stbdDmgArr[i] || 0) > 0;

      if (!pDamaged && ship.portCannons[i] <= 0 && cosA <= 0.35) {
        const pIn  = isosp(cx, -halfW * 0.86, gunH);
        const pTip = isosp(cx, -halfW * 0.86 - 1.15 * ext, gunH + 0.1);
        ctx.strokeStyle = isGhostLook ? '#10b981' : '#1e293b';
        ctx.lineWidth = 1.3; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(pIn[0], pIn[1]); ctx.lineTo(pTip[0], pTip[1]); ctx.stroke();
      }
      if (!sDamaged && ship.stbdCannons[i] <= 0 && cosA >= -0.35) {
        const sIn  = isosp(cx, halfW * 0.86, gunH);
        const sTip = isosp(cx, halfW * 0.86 + 1.15 * ext, gunH + 0.1);
        ctx.strokeStyle = isGhostLook ? '#10b981' : '#1e293b';
        ctx.lineWidth = 1.3; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(sIn[0], sIn[1]); ctx.lineTo(sTip[0], sTip[1]); ctx.stroke();
      }
    }
  }

  // 3. LEBENDIGE 8×4-WELTKARTEN-DECKBESATZUNG (Echte Arbeits-, Geschütz-, Reparatur- & Lösch-Animationen!)
  const spyActive = !!(window.spyglassState && spyglassState.active);
  const camZoom = (window.camera && camera.zoom) || 1.0;
  const distFromCam = (window.camera) ? Math.hypot(ship.x - camera.x, ship.y - camera.y) : 0;
  let outsideSpyglassLens = false;
  if (spyActive && typeof canvas !== 'undefined' && canvas && typeof mouse !== 'undefined' && mouse && window.camera) {
    const dxW = ship.x - camera.x, dyW = ship.y - camera.y;
    const cR = Math.cos(ct.rot), sR = Math.sin(ct.rot);
    const scrX = canvas.width * 0.5 + (dxW * cR - dyW * sR) * camZoom;
    const scrY = canvas.height * 0.5 + (dxW * sR + dyW * cR) * ct.tilt * camZoom;
    const mx = Number.isFinite(mouse.x) ? mouse.x : canvas.width * 0.5;
    const my = Number.isFinite(mouse.y) ? mouse.y : canvas.height * 0.5;
    const lensR = Math.min(canvas.width, canvas.height) * 0.35;
    outsideSpyglassLens = Math.hypot(scrX - mx, scrY - my) > (lensR * 1.35 + (ship.length || 60) * camZoom);
  }
  const isDistantLod = outsideSpyglassLens || (!isPlayer && !spyActive && (distFromCam > 760 || camZoom < 0.72));

  const crewSheet = isDistantLod ? null : getCrewSheetForShip(ship, isPlayer, isGhostLook);

  if (!isDistantLod && crewSheet && crewSheet.loaded && (ship.crew || 0) > 0) {
    const visibleSailors = Math.min(18, Math.max(4, Math.round((ship.crew || 14) / 6.2)));
    const focusVal = isPlayer ? ((player.crewFocus || 0) / 100) : (ship.combatMode ? 0.35 : -0.20);
    const gunCrewShare = Math.max(0.10, Math.min(0.75, (ship.combatMode ? 0.44 : 0.12) + focusVal * 0.34));
    const musketRatio = isPlayer && player.armory
      ? Math.min(1, ((player.armory.musket || 0) + (player.armory.pistol || 0) * 0.5) / Math.max(1, ship.crew))
      : (!ship.isMerchant && ship.cannonsPerSide >= 5 ? 0.45 : 0.15);

    const gTime = (game && game.time) || 0;
    const tAnim = gTime * 0.012;
    const seedBase = Math.round((ship.length || 50) * 13 + (ship.maxHull || 200));
    const deckSurfH = hullH * 0.90;
    const isBurningNow = ((ship.onFire || ship.fireTimer || 0) > 0) || ((ship.ghostFire || ship.ghostFireTimer || 0) > 0);
    const isSalutingNow = (ship.saluteCheerTimer || 0) > 0;
    const needsCarpentry = !isBurningNow && hullRatio < 0.76 && !ship.combatMode;
    const sailsActive = (ship.sailStage !== undefined ? ship.sailStage : 2) > 0 && spd > 0.12;

    const crewDrawList = [];
    for (let c = 0; c < visibleSailors; c++) {
      let lx, ly, hz = deckSurfH, roleRow = 1, frameCol = 0, lookDirX = cosA;
      const walk4 = 1 + (Math.floor(gTime * 0.085 + c * 1.7) % 4); // Spalten 1..4 (4-Phasen-Lauf)
      const walk3 = 1 + (Math.floor(gTime * 0.070 + c * 1.3) % 3); // Spalten 1..3 (3-Phasen-Schritt)
      const work2 = Math.floor(gTime * 0.055 + c * 2.1) % 2;       // 2-Phasen-Arbeitsrhythmus

      const helmLocalX = -halfL * 0.52;
      if (c === 0) {
        // Kapitän steht exakt mittig (ly = 0) auf der Deckshöhe (hullH * 0.78) direkt hinter dem Steuerrad!
        lx = helmLocalX - 2.0; ly = 0; hz = hullH * 0.78; roleRow = 0;
        if (isSalutingNow) {
          frameCol = 6;
        } else if (ship.combatMode) {
          frameCol = (Math.floor(gTime * 0.025) % 4 === 0) ? 7 : 6;
        } else if (isPlayer && window.spyglassState && spyglassState.active) {
          frameCol = 4;
        } else {
          frameCol = 5;
        }
        lookDirX = cosA;
      } else if (c === 1) {
        // Quartiermeister patrouilliert achtern mit Fernrohr & Kommandoblick
        const qmWalk = Math.sin(tAnim * 0.32) * (halfW * 0.24);
        lx = -halfL * 0.70; ly = qmWalk; hz = hullH * 0.79; roleRow = 0;
        frameCol = ship.combatMode ? 6 : ((Math.floor(gTime * 0.018) % 3 === 0) ? 4 : (Math.abs(Math.cos(tAnim * 0.32)) > 0.48 ? walk3 : 0));
        lookDirX = cosA;
      } else if (isBurningNow && (c === 2 || c === 3 || c % 4 === 2)) {
        // EIMERKETTE BEI SCHIFFSBRAND! Matrosen eilen mit Löscheimern (Zeile 3, Spalte 7) zum Brandherd!
        const rushPhase = gTime * 0.038 + c * 2.1;
        lx = Math.sin(rushPhase) * (halfL * 0.42);
        ly = Math.cos(rushPhase * 1.3) * (halfW * 0.38);
        roleRow = 3;
        frameCol = 7;
        const velLocalX = Math.cos(rushPhase);
        lookDirX = velLocalX * cosA;
      } else if (needsCarpentry && c === 2) {
        // Schiffszimmermann hämmert beschädigte Planken an der Luke (Zeile 3, Spalten 5..6)!
        lx = halfL * 0.08; ly = -halfW * 0.28; roleRow = 3;
        frameCol = 5 + work2;
        lookDirX = cosA;
      } else if ((c - 2) / Math.max(1, visibleSailors - 2) < gunCrewShare && numCannons > 0) {
        // Geschützbedienung an den Stückpforten: Wischer/Setzer beim Nachladen (2..3), Pulverkübel (0..1) oder brennende Lunte (4) feuerbereit!
        const side = (c % 2 === 0) ? 1 : -1;
        const gunSlot = ((c * 3 + seedBase) % numCannons);
        const tPos = numCannons === 1 ? 0 : (gunSlot / (numCannons - 1)) - 0.5;
        const cannonArr = side === -1 ? (ship.portCannons || []) : (ship.stbdCannons || []);
        const reloadLeft = cannonArr[gunSlot] || 0;

        lx = tPos * usableLength;
        ly = side * halfW * (reloadLeft > 90 && c % 4 === 0 ? 0.32 : 0.58);
        roleRow = 3;
        if (!ship.combatMode) {
          frameCol = (c % 3 === 0) ? work2 : 2;
        } else if (reloadLeft > 90 && c % 4 === 0) {
          frameCol = work2; // Pulveraffe schleppt Pulverkübel (0..1)
        } else if (reloadLeft > 12) {
          frameCol = 2 + work2; // Rohr auswischen & Kugel ansetzen (2..3)
        } else {
          frameCol = 4; // Feuerbereit mit glimmender Lunte (4)!
        }
        // Blick nach außen über die jeweilige Bordwand!
        lookDirX = -side * sinA;
      } else if (ship.combatMode && ((c * 17) % 100) / 100 <= musketRatio + 0.22) {
        // Seesoldaten / Musketiere an der Reling: Zielen (5), Salve mit Mündungsblitz (6) & Nachladen (7)
        const side = (c % 2 === 0) ? 1 : -1;
        lx = ((((c * 37 + seedBase) % 100) / 100) * 1.18 - 0.56) * halfL;
        ly = side * halfW * 0.68;
        roleRow = 2;
        const volleyCycle = Math.floor(gTime * 0.04 + c * 1.9) % 8;
        frameCol = volleyCycle < 4 ? 5 : (volleyCycle === 4 ? 6 : 7);
        lookDirX = -side * sinA;
      } else if (sailsActive && (c % 3 === 1)) {
        // Toppgasten an den Wanten ziehen rhythmisch an den Falltauen (Zeile 1, Spalten 5..6)!
        const side = (c % 2 === 0) ? 1 : -1;
        lx = (c % 2 === 0 ? 0.22 : -0.18) * halfL;
        ly = side * halfW * 0.62;
        roleRow = 1;
        frameCol = 5 + work2;
        lookDirX = -side * sinA;
      } else {
        // Deckmatrosen im flüssigen 4-Phasen-Lauf (1..4) oder beim Kistentragen (7)
        const patrolPhase = tAnim * (0.46 + (c % 4) * 0.08) + c * 1.9;
        const rawSin = Math.sin(patrolPhase);
        const rawCos = Math.cos(patrolPhase);
        const pausedSin = Math.max(-0.84, Math.min(0.84, rawSin)) / 0.84;
        const isPaused = Math.abs(rawSin) >= 0.84;
        lx = pausedSin * (halfL * 0.58);
        ly = Math.cos(patrolPhase * 1.12 + c) * (halfW * 0.42);
        roleRow = 1;
        const carriesCrate = !ship.combatMode && (ship.isMerchant || c % 6 === 0);
        // Flüssiger 6-stufiger Ping-Pong-Sprintzyklus über alle Posen (1->2->3->4->3->2) + Salut-Jubelpose!
        const run6 = [1, 2, 3, 4, 3, 2][Math.floor(gTime * 0.11 + c * 1.7) % 6];
        if (isSalutingNow && c % 2 === 0) {
          roleRow = (c % 4 === 0) ? 0 : 2;
          frameCol = (roleRow === 0) ? 6 : 4;
        } else {
          frameCol = isPaused ? (c % 3 === 0 ? 5 : 0) : (carriesCrate ? 7 : run6);
        }
        const moveVecScreenX = rawCos * cosA - (-Math.sin(patrolPhase * 1.12 + c) * 0.4) * sinA;
        lookDirX = isPaused ? cosA : moveVecScreenX;
      }

      const pos = isosp(lx, ly, hz);
      crewDrawList.push({
        x: pos[0], y: pos[1],
        roleRow, frameCol: Math.max(0, Math.min(7, frameCol)),
        flipX: lookDirX < -0.05,
        isCap: c === 0
      });
    }

    crewDrawList.sort((a, b) => a.y - b.y);
    const crewH = Math.max(7.2, Math.min(10.4, ship.width * 0.36));
    const wRatio = crewSheet.cellW / crewSheet.cellH;

    for (const cm of crewDrawList) {
      const hCur = cm.isCap ? crewH * 1.18 : crewH * 1.05;
      const wCur = hCur * wRatio;
      ctx.save();
      ctx.translate(cm.x, cm.y);
      ctx.fillStyle = 'rgba(8, 5, 2, 0.48)';
      ctx.beginPath();
      ctx.ellipse(0, 0, wCur * 0.24, hCur * 0.11, 0, 0, Math.PI * 2);
      ctx.fill();
      if (cm.flipX) ctx.scale(-1, 1);
      ctx.drawImage(
        crewSheet.canvas,
        cm.frameCol * crewSheet.cellW, cm.roleRow * crewSheet.cellH, crewSheet.cellW, crewSheet.cellH,
        -wCur * 0.5, -hCur * 0.90, wCur, hCur
      );
      ctx.restore();
    }
  }

  // 2.5D-Schiffssteuerrad exakt auf der Mittellinie (ly = 0, hz = hullH * 0.78) direkt vor dem Kapitän!
  const wheelSpr = window.getMastRiggingSprite ? getMastRiggingSprite('ship_wheel') : null;
  if (wheelSpr) {
    const whPt = isosp(-halfL * 0.495, 0, hullH * 0.78);
    const whSz = Math.max(6.5, Math.min(9.2, ship.width * 0.29));
    ctx.save();
    if (isGhostLook) ctx.globalAlpha = 0.82;
    ctx.drawImage(wheelSpr, whPt[0] - whSz * 0.5, whPt[1] - whSz * 0.84, whSz, whSz);
    ctx.restore();
  }

  const isRoyalHull = !isGhostLook && (ship.cannonsPerSide >= 8 || ship.clsKey === 'galleon' || ship.clsKey === 'manowar' || ship.isSilverFleet);

  // Verjüngter 2.5D-Bugspriet + echt nach vorne unter den Bugspriet gesetzte 2.5D-Galionsfigur + Wasserstag!
  const bowBase  = isosp(halfL * 0.82, 0, hullH * 0.92);
  const bowReach = hullRatio < 0.35 ? 11 : 21;
  const bowTip   = isosp(halfL + bowReach, 0, hullH + 5.6);
  const stemFoot = isosp(halfL * 0.96, 0, hullH * 0.34);
  const bowMid   = isosp(halfL + bowReach * 0.52, 0, hullH + 2.8);

  // Galionsfigur sitzt jetzt deutlich weiter vorn (halfL * 0.97 bis halfL + 10.5) direkt in der Kehle unterm Bugspriet!
  let fhKey = isGhostLook ? 'fh_ghost' : null;
  if (isPlayer && player.figurehead) {
    fhKey = player.figurehead;
  } else if (!isPlayer && !isGhostLook) {
    fhKey = ship.isSilverFleet ? 'fh_sungod' : (isRoyalHull ? 'fh_lion' : 'fh_scroll');
  }
  const fhSpr = (fhKey && window.getShipOrnamentSprite) ? getShipOrnamentSprite(fhKey) : null;
  if (fhSpr) {
    const fhLen = Math.max(6.4, Math.min(10.8, ship.width * 0.33));
    const fhHgt = Math.max(6.2, Math.min(10.4, ship.width * 0.32));
    const xBack  = halfL * 0.975;
    const xFront = xBack + fhLen;
    const zTop   = hullH * 1.00;
    const zBot   = Math.max(hullH * 0.34, zTop - fhHgt);
    const halfThick = Math.max(0.90, ship.width * 0.05);

    const sliceOrder = cosA >= 0 ? [-1.0, -0.5, 0.0, 0.5, 1.0] : [1.0, 0.5, 0.0, -0.5, -1.0];
    const sprW = fhSpr.width || 96, sprH = fhSpr.height || 96;

    for (let si = 0; si < sliceOrder.length; si++) {
      const lyOff = sliceOrder[si] * halfThick;
      const isFrontSlice = (si === sliceOrder.length - 1);
      const pTL = isosp(xBack,  lyOff, zTop);
      const pTR = isosp(xFront, lyOff, zTop);
      const pBL = isosp(xBack,  lyOff, zBot);

      let ux = pTR[0] - pTL[0], uy = pTR[1] - pTL[1];
      const vx = pBL[0] - pTL[0], vy = pBL[1] - pTL[1];
      if (Math.hypot(ux, uy) < 1.45) {
        ux = (cosA >= 0 ? 1 : -1) * 1.45;
      }

      ctx.save();
      ctx.globalAlpha = isFrontSlice ? 0.99 : 0.46;
      ctx.transform(ux / sprW, uy / sprW, vx / sprH, vy / sprH, pTL[0], pTL[1]);
      ctx.drawImage(fhSpr, 0, 0);
      ctx.restore();
    }
  }

  // Wasserstag (Bobstay) & Bugspriet-Geien mit natürlicher Spannung unterm Bugspriet
  ctx.save();
  ctx.strokeStyle = isGhostLook ? 'rgba(52, 211, 153, 0.48)' : 'rgba(34, 22, 11, 0.72)';
  ctx.lineWidth = 0.95;
  ctx.beginPath();
  ctx.moveTo(stemFoot[0], stemFoot[1]);
  ctx.quadraticCurveTo(
    (stemFoot[0] + bowTip[0]) * 0.5,
    (stemFoot[1] + bowTip[1]) * 0.5 + 1.4,
    bowTip[0], bowTip[1]
  );
  const bowCheekP = isosp(halfL * 0.86, -halfW * 0.42, hullH * 0.88);
  const bowCheekS = isosp(halfL * 0.86,  halfW * 0.42, hullH * 0.88);
  ctx.moveTo(bowCheekP[0], bowCheekP[1]); ctx.lineTo(bowMid[0], bowMid[1]);
  ctx.moveTo(bowCheekS[0], bowCheekS[1]); ctx.lineTo(bowMid[0], bowMid[1]);
  ctx.stroke();
  ctx.restore();

  const bowSpr = window.getMastRiggingSprite ? getMastRiggingSprite(isGhostLook ? 'yard_ghost' : 'bowsprit') : null;
  const bowLen = Math.hypot(bowTip[0] - bowBase[0], bowTip[1] - bowBase[1]);
  const bowAng = Math.atan2(bowTip[1] - bowBase[1], bowTip[0] - bowBase[0]);
  if (bowSpr && bowLen > 3) {
    const bowThick = Math.max(5.2, ship.width * 0.20);
    ctx.save();
    ctx.translate((bowBase[0] + bowTip[0]) * 0.5, (bowBase[1] + bowTip[1]) * 0.5);
    ctx.rotate(bowAng);
    ctx.drawImage(bowSpr, -bowLen * 0.54, -bowThick * 0.5, bowLen * 1.08, bowThick);
    ctx.restore();
  } else {
    ctx.strokeStyle = isGhostLook ? '#10b981' : '#4a2e16';
    ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(bowBase[0], bowBase[1]); ctx.lineTo(bowTip[0], bowTip[1]); ctx.stroke();
  }

  // Echte 1714-Hecklaternen (ersetzen die gelben Platzhalter-Kreise am Achterkastell!)
  const nightGlow = typeof isNightTime === 'function' && isNightTime();
  const isPirateHull = (isPlayer ? (!game.allegiance || game.allegiance === 'pirates') : ship.faction === 'pirates');
  const lanternKey = isGhostLook
    ? 'lantern_ghost'
    : (nightGlow ? (isPirateHull ? 'lantern_pirate' : 'lantern_lit') : 'lantern_day');
  const lanternSpr = window.getShipOrnamentSprite ? getShipOrnamentSprite(lanternKey) : null;
  const lanternPositions = ship.cannonsPerSide >= 8
    ? [-halfW * 0.48, 0, halfW * 0.48]
    : [-halfW * 0.45, halfW * 0.45];

  lanternPositions.forEach((ly, lIdx) => {
    const lp = isosp(-halfL * 0.97, ly, poopH * (lIdx === 1 && lanternPositions.length === 3 ? 1.08 : 0.98));
    const lSz = Math.max(6.8, Math.min(10.8, ship.width * 0.30));
    ctx.save();
    if (nightGlow || isGhostLook) {
      const gRad = lSz * 1.35;
      const lg = ctx.createRadialGradient(lp[0], lp[1] - lSz * 0.2, 1, lp[0], lp[1] - lSz * 0.2, gRad);
      lg.addColorStop(0, isGhostLook ? 'rgba(52, 211, 153, 0.50)' : 'rgba(253, 224, 71, 0.48)');
      lg.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = lg;
      ctx.beginPath(); ctx.arc(lp[0], lp[1] - lSz * 0.2, gRad, 0, Math.PI * 2); ctx.fill();
    }
    if (lanternSpr) {
      ctx.drawImage(lanternSpr, lp[0] - lSz * 0.5, lp[1] - lSz * 0.72, lSz, lSz);
    } else {
      ctx.fillStyle = isGhostLook ? '#34d399' : '#fde047';
      ctx.beginPath(); ctx.arc(lp[0], lp[1], 2.0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  });

  // 4. GEMEINSAME TIEFENSORTIERUNG VON HECKFLAGGE & MASTEN + PRALL GEBLÄHTE SEGEL!
  const mastCount = ship.cannonsPerSide >= 8 ? 3 : (ship.cannonsPerSide >= 4 ? 2 : 1);
  const gust = 1.0 + Math.sin(((game && game.time) || 0) * 0.055 + ship.x * 0.01) * 0.09;
  const billow = (sailsFurled ? 0 : (isPlayer ? (0.34 + (ship.sailSetting / 3) * 0.86) : 0.95)) * (8.6 + spd * 3.1) * gust;
  const nestSpr = getCrowsnestSprite(ship, hullDmgStage, isGhostLook);

  const masts = [];
  for (let m = 0; m < mastCount; m++) {
    const mt = mastCount === 1 ? 0.05 : ((m / (mastCount - 1)) - 0.5) * 0.54;
    const mx = mt * ship.length;
    const isMain = (mastCount === 3 && m === 1) || (mastCount === 2 && m === 1) || mastCount === 1;
    const deckBaseH = hullH * 0.90;
    const explicitBroken = ship.brokenMasts || 0;
    const mastBroken = explicitBroken > 0
      ? ((m === 0 && explicitBroken >= 1) || (m === mastCount - 1 && explicitBroken >= 2 && !isMain) || (explicitBroken >= mastCount))
      : (hullDmgStage >= 3 && (ship.sail / Math.max(1, ship.maxSail || 200)) < 0.25 && mastCount >= 3 && m === 0);
    const mHeight = ship.width * (mastBroken ? 0.88 : (isMain ? 2.28 : 1.92));
    const basePt = isosp(mx, 0, deckBaseH);
    masts.push({ mx, deckBaseH, mHeight, basePt, sortY: basePt[1], isMain, mastBroken });
  }

  // Stehendes Gut: Vorstagen & Zwischenstagen mit feinem natürlichem Seildurchhang (Kettenlinie)
  if (masts.length >= 1) {
    const sortedByX = [...masts].sort((a, b) => b.mx - a.mx);
    const frontMast = sortedByX[0];
    const fmNest = [frontMast.basePt[0], frontMast.basePt[1] - frontMast.mHeight * 0.61];
    const fmTop  = [frontMast.basePt[0], frontMast.basePt[1] - frontMast.mHeight * 0.94];

    ctx.save();
    ctx.strokeStyle = isGhostLook ? 'rgba(52, 211, 153, 0.52)' : 'rgba(28, 18, 9, 0.78)';
    ctx.lineWidth = 1.05;
    ctx.beginPath();
    if (!frontMast.mastBroken) {
      // Haupt-Fockstag (unters Krähennest zum Bugspriet-Mittelring) & Außenklüverstag (Topp zur Bugsprietspitze)
      ctx.moveTo(bowMid[0], bowMid[1]);
      ctx.quadraticCurveTo((bowMid[0] + fmNest[0]) * 0.5, (bowMid[1] + fmNest[1]) * 0.5 + 2.2, fmNest[0], fmNest[1]);
      ctx.moveTo(bowTip[0], bowTip[1]);
      ctx.quadraticCurveTo((bowTip[0] + fmTop[0]) * 0.5, (bowTip[1] + fmTop[1]) * 0.5 + 2.6, fmTop[0], fmTop[1]);
    }
    for (let sm = 0; sm < sortedByX.length - 1; sm++) {
      const mFore = sortedByX[sm], mAft = sortedByX[sm + 1];
      if (!mFore.mastBroken && !mAft.mastBroken) {
        const pFoot = [mFore.basePt[0], mFore.basePt[1] - mFore.mHeight * 0.16];
        const pNest = [mAft.basePt[0],  mAft.basePt[1]  - mAft.mHeight  * 0.61];
        const pHigh = [mFore.basePt[0], mFore.basePt[1] - mFore.mHeight * 0.60];
        const pTopA = [mAft.basePt[0],  mAft.basePt[1]  - mAft.mHeight  * 0.93];
        ctx.moveTo(pFoot[0], pFoot[1]);
        ctx.quadraticCurveTo((pFoot[0] + pNest[0]) * 0.5, (pFoot[1] + pNest[1]) * 0.5 + 1.8, pNest[0], pNest[1]);
        ctx.moveTo(pHigh[0], pHigh[1]);
        ctx.quadraticCurveTo((pHigh[0] + pTopA[0]) * 0.5, (pHigh[1] + pTopA[1]) * 0.5 + 1.6, pTopA[0], pTopA[1]);
      }
    }
    ctx.stroke();
    ctx.restore();
  }

  const isPlayerEscortShip = !!(ship.isPlayerEscort || (window.player && Array.isArray(player.fleet) && player.fleet.includes(ship)));
  const activeShipFlagFaction = (isPlayer || isPlayerEscortShip)
    ? ((window.player && (player.falseFlag || player.disguiseFaction)) || (window.game && game.allegiance) || 'pirates')
    : (ship.falseFlag || ship.faction || 'pirates');

  const drawAlignedMastFlag = (attachX, attachY, flagW, hoistVecX = 0, hoistVecY = 1) => {
    const wAngWorld = (window.wind && Number.isFinite(wind.angle)) ? wind.angle : ((game && game.windAngle) || (ship.angle + Math.PI));
    const wSpdWorld = (window.wind && Number.isFinite(wind.speed)) ? wind.speed : 1.0;

    // Scheinbarer Wind = Weltwind minus Fahrtwind des segelnden Schiffs (echte Seefahrts-Physik!)
    const appWx = Math.cos(wAngWorld) * (0.85 + wSpdWorld * 0.65) - Math.cos(ship.angle) * (spd * 0.38);
    const appWy = Math.sin(wAngWorld) * (0.85 + wSpdWorld * 0.65) - Math.sin(ship.angle) * (spd * 0.38);
    const appWorldAng = Math.atan2(appWy, appWx);
    const wScreenAng = appWorldAng + ct.rot;

    const flagFrame = Math.floor((((game && game.time) || 0) * (0.11 + wSpdWorld * 0.05) + ship.x * 0.03) % 4);
    const isSurrenderWhite = !!ship.surrenderedToPlayer;
    const flagSpr = isSurrenderWhite ? null : getAnimatedFlagSprite(activeShipFlagFaction, flagFrame, isGhostLook);
    const flagH = flagW * (50 / 84);

    // Wehender Flug-Vektor im 2.5D-Raum (mit sanfter Mindest-Breite bei Frontalwind, damit die Flagge nie verschwindet)
    let flyX = Math.cos(wScreenAng) * flagW;
    const flyY = Math.sin(wScreenAng) * ct.tilt * (flagW * 0.52);
    if (Math.abs(flyX) < flagW * 0.28) {
      flyX = (flyX >= 0 ? 1 : -1) * flagW * 0.28;
    }

    // Liek-Vektor bleibt EXAKT parallel zum Mast bzw. zum geneigten Heckflaggenstock (kein schiefes Wegkippen mehr!)
    const hNorm = Math.hypot(hoistVecX, hoistVecY) || 1;
    const hx = (hoistVecX / hNorm) * flagH;
    const hy = (hoistVecY / hNorm) * flagH;

    if (flagSpr) {
      const sw = flagSpr.width || 84, sh = flagSpr.height || 54;
      ctx.save();
      ctx.transform(flyX / sw, flyY / sw, hx / sh, hy / sh, attachX, attachY);
      ctx.drawImage(flagSpr, 0, 0);
      ctx.restore();
    } else {
      const flagCol = isSurrenderWhite ? '#f8fafc' : (isGhostLook ? '#10b981' : (FACTIONS[activeShipFlagFaction] ? FACTIONS[activeShipFlagFaction].color : '#111827'));
      ctx.fillStyle = flagCol; ctx.strokeStyle = isSurrenderWhite ? 'rgba(15,23,42,0.65)' : 'rgba(255,255,255,0.55)'; ctx.lineWidth = 0.85;
      ctx.beginPath();
      ctx.moveTo(attachX, attachY);
      ctx.lineTo(attachX + flyX, attachY + flyY);
      ctx.lineTo(attachX + flyX * 0.76 + hx * 0.5, attachY + flyY * 0.76 + hy * 0.5);
      ctx.lineTo(attachX + flyX + hx, attachY + flyY + hy);
      ctx.lineTo(attachX + hx, attachY + hy);
      ctx.closePath(); ctx.fill(); ctx.stroke();
    }
  };

  const drawSternFlagAssembly = () => {
    const staffH = Math.max(9.5, Math.min(13.5, ship.length * 0.18));
    const poleBase = isosp(-halfL * 0.94, 0, poopH * 0.95);
    const poleTop  = [poleBase[0] - cosA * 1.8, poleBase[1] - staffH];
    ctx.strokeStyle = isGhostLook ? '#115e59' : '#4a2c11';
    ctx.lineWidth = 1.35;
    ctx.beginPath();
    ctx.moveTo(poleBase[0], poleBase[1]);
    ctx.lineTo(poleTop[0], poleTop[1]);
    ctx.stroke();

    const sternFlagW = Math.max(7.2, Math.min(10.8, ship.length * 0.135));
    drawAlignedMastFlag(poleTop[0], poleTop[1] + 0.4, sternFlagW, poleBase[0] - poleTop[0], poleBase[1] - poleTop[1]);
  };

  const drawSingleMastAndSails = (mObj) => {
    const { mx, deckBaseH, mHeight, basePt, isMain, mastBroken } = mObj;
    const topPt  = [basePt[0], basePt[1] - mHeight];
    // Marskorb sitzt auf 61% Masthöhe sauber ZWISCHEN Unterrah (52%) und oberem Marssegel (64%..95%)!
    const nestPt = [basePt[0], basePt[1] - mHeight * 0.61];
    const portRail = isosp(mx - 1.5, -halfW * 0.92, deckBaseH);
    const stbdRail = isosp(mx - 1.5,  halfW * 0.92, deckBaseH);

    // Gestochen scharfe 2.5D-Vektor-Wanten mit Rüstjungfern (Deadeyes), Webeleinen (Sprossen) & Pardunen!
    const drawCrisp25DShroudAssembly = (sideSign) => {
      const numStrands = isMain ? 5 : 4;
      const spreadHalfL = Math.max(3.2, ship.length * (isMain ? 0.068 : 0.055));
      const chanY = sideSign * halfW * 0.97;
      const chanZ = hullH * 0.90;

      const botPts = [];
      const topPts = [];
      for (let s = 0; s < numStrands; s++) {
        const t = (s / (numStrands - 1)) - 0.5; // -0.5 .. +0.5 entlang der Schiffsachse
        const bx = mx - 1.2 + t * spreadHalfL * 2.0;
        botPts.push(isosp(bx, chanY, chanZ));
        // Oben laufen alle Wanttaue straff unter der Saling des Krähennests zusammen
        topPts.push([
          nestPt[0] + (t * spreadHalfL * 0.26) * cosA - (sideSign * 1.1) * sinA,
          nestPt[1] + 2.4 + (t * spreadHalfL * 0.22) * sinA * ct.tilt
        ]);
      }

      ctx.save();
      // 1) Feine waagerechte Webeleinen (Strickleiter-Sprossen) zuerst
      const rungSteps = hullDmgStage >= 2 ? 6 : (isMain ? 10 : 8);
      ctx.strokeStyle = isGhostLook ? 'rgba(110, 231, 183, 0.42)' : 'rgba(196, 174, 136, 0.52)';
      ctx.lineWidth = 0.68;
      ctx.beginPath();
      for (let r = 1; r < rungSteps; r++) {
        if (hullDmgStage >= 2 && (r === 3 || r === 5)) continue;
        const f = r / rungSteps;
        const p0 = [botPts[0][0] + (topPts[0][0] - botPts[0][0]) * f, botPts[0][1] + (topPts[0][1] - botPts[0][1]) * f];
        const pN = [botPts[numStrands - 1][0] + (topPts[numStrands - 1][0] - botPts[numStrands - 1][0]) * f,
                    botPts[numStrands - 1][1] + (topPts[numStrands - 1][1] - botPts[numStrands - 1][1]) * f];
        ctx.moveTo(p0[0], p0[1]);
        ctx.lineTo(pN[0], pN[1]);
      }
      ctx.stroke();

      // 2) Kräftige geteerte Haupt-Wanttaue + eine achterliche Stenge-Pardune vom Masttopp
      ctx.strokeStyle = isGhostLook ? 'rgba(52, 211, 153, 0.78)' : 'rgba(28, 17, 8, 0.88)';
      ctx.lineWidth = isMain ? 1.05 : 0.92;
      ctx.beginPath();
      for (let s = 0; s < numStrands; s++) {
        ctx.moveTo(botPts[s][0], botPts[s][1]);
        ctx.lineTo(topPts[s][0], topPts[s][1]);
      }
      // Stenge-Pardune (Backstay) vom oberen Mastdrittel nach achtern zur Rüstleiste
      const backstayFoot = isosp(mx - spreadHalfL * 1.65, chanY, chanZ);
      const backstayTop  = [basePt[0], basePt[1] - mHeight * 0.92];
      ctx.moveTo(backstayFoot[0], backstayFoot[1]);
      ctx.lineTo(backstayTop[0], backstayTop[1]);
      ctx.stroke();

      // 3) Rüstbrett-Kante & kleine Rüstjungfern (Deadeyes) außen an der Reling
      ctx.strokeStyle = isGhostLook ? '#0f766e' : '#1c0f06';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(botPts[0][0], botPts[0][1]);
      ctx.lineTo(botPts[numStrands - 1][0], botPts[numStrands - 1][1]);
      ctx.stroke();

      ctx.fillStyle = isGhostLook ? '#34d399' : (isRoyalHull ? '#b45309' : '#3b2110');
      for (let s = 0; s < numStrands; s++) {
        ctx.beginPath();
        ctx.arc(botPts[s][0], botPts[s][1], 1.35, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    };

    const portBehind = portRail[1] < basePt[1];
    const stbdBehind = stbdRail[1] < basePt[1];

    const drawBackShrouds = () => {
      if (mastBroken || isDistantLod) return;
      if (portBehind) drawCrisp25DShroudAssembly(-1);
      if (stbdBehind) drawCrisp25DShroudAssembly(1);
    };

    const drawFrontShrouds = () => {
      if (mastBroken || isDistantLod) return;
      if (!portBehind) drawCrisp25DShroudAssembly(-1);
      if (!stbdBehind) drawCrisp25DShroudAssembly(1);
    };

    const drawMastTimberOnly = () => {
      const mastKey = mastBroken
        ? 'mast_broken'
        : (isGhostLook ? 'mast_ghost' : (isRoyalHull ? 'mast_royal' : 'mast_oak'));
      const mastSpr = window.getMastRiggingSprite ? getMastRiggingSprite(mastKey) : null;
      if (mastSpr) {
        const mw = Math.max(5.5, Math.min(11.0, ship.width * (isMain ? 0.28 : 0.23)));
        const drawH = mHeight + 4;
        ctx.drawImage(mastSpr, basePt[0] - mw * 0.5, topPt[1] - 2, mw, drawH);
      } else {
        ctx.strokeStyle = isGhostLook ? '#065f46' : '#3a2210';
        ctx.lineWidth = 2.6;
        ctx.beginPath(); ctx.moveTo(basePt[0], basePt[1]); ctx.lineTo(topPt[0], topPt[1]); ctx.stroke();
      }
    };

    const drawCrowsnestAndTopFlag = () => {
      if (!mastBroken && nestSpr) {
        const nw = isMain ? Math.max(12.5, ship.width * 0.56) : Math.max(10.5, ship.width * 0.46);
        const nh = nw * (64 / 68);
        // Vollständiger Mastkorb (nicht abgeschnitten!) sitzt frei sichtbar auf der Saling
        ctx.drawImage(nestSpr, nestPt[0] - nw * 0.5, nestPt[1] - nh * 0.46, nw, nh);

        if (isMain && crewSheet && crewSheet.loaded && (ship.crew || 0) >= 8) {
          const lkH = Math.max(6.2, Math.min(8.4, ship.width * 0.28));
          const lkW = lkH * (crewSheet.cellW / crewSheet.cellH);
          const hasSniper = isPlayer && window.getOfficerModifiers && (getOfficerModifiers().sniperActive > 0);
          const lkCol = (hasSniper && ship.combatMode) ? 5 : 4;
          ctx.save();
          ctx.translate(nestPt[0], nestPt[1] - nh * 0.14);
          if (cosA < 0) ctx.scale(-1, 1);
          ctx.drawImage(
            crewSheet.canvas,
            lkCol * crewSheet.cellW, 2 * crewSheet.cellH, crewSheet.cellW, crewSheet.cellH,
            -lkW * 0.5, -lkH * 0.88, lkW, lkH
          );
          ctx.restore();
        }
      }

      if (isMain && !mastBroken) {
        const mastFlagW = Math.max(5.8, Math.min(8.8, ship.length * 0.108));
        drawAlignedMastFlag(topPt[0], topPt[1] + 0.8, mastFlagW, 0, 1);
      }
    };

    if (mastBroken) {
      drawMastTimberOnly();
      return;
    }

    const drawSailsOnMast = () => {
      // Untersegel endet bei 0.52 (unterhalb des Krähennests bei 0.61), Marssegel startet bei 0.65 (oberhalb des Krähennests!)
      const tiers = mHeight > 38
        ? [{ hTop: mHeight * 0.52, hBot: mHeight * 0.13, w: halfW * 1.20, emblem: isMain }, { hTop: mHeight * 0.95, hBot: mHeight * 0.65, w: halfW * 0.92, emblem: false }]
        : [{ hTop: mHeight * 0.55, hBot: mHeight * 0.14, w: halfW * 1.16, emblem: true }];

      for (const trSail of tiers) {
        const yardCenter = [basePt[0], basePt[1] - trSail.hTop];
        const yardDX = -sinA * trSail.w;
        const yardDY = (cosA * trSail.w) * ct.tilt * 0.55;
        const yPortTop = [yardCenter[0] + yardDX, yardCenter[1] + yardDY];
        const yStbdTop = [yardCenter[0] - yardDX, yardCenter[1] - yardDY];

        let yardVecX = yStbdTop[0] - yPortTop[0];
        let yardVecY = yStbdTop[1] - yPortTop[1];
        const rawYardLen = Math.hypot(yardVecX, yardVecY);
        const minSailThick = trSail.w * 0.54;
        if (rawYardLen < minSailThick) {
          const signX = cosA >= 0 ? 1 : -1;
          yardVecX = signX * minSailThick;
          yardVecY = yardDY * 0.5;
        }

        const yardSpr = window.getMastRiggingSprite ? getMastRiggingSprite(isGhostLook ? 'yard_ghost' : 'yard_oak') : null;
        const yDrawLen = Math.max(12, Math.hypot(yardVecX, yardVecY) * 1.08);
        const yDrawAng = Math.atan2(yardVecY, yardVecX);
        if (yardSpr) {
          const yThick = Math.max(4.2, ship.width * 0.16);
          ctx.save();
          ctx.translate(yardCenter[0], yardCenter[1]);
          ctx.rotate(yDrawAng);
          ctx.drawImage(yardSpr, -yDrawLen * 0.5, -yThick * 0.45, yDrawLen, yThick);
          ctx.restore();
        } else {
          ctx.strokeStyle = isGhostLook ? '#10b981' : '#2e1a0c';
          ctx.lineWidth = 1.9;
          ctx.beginPath(); ctx.moveTo(yPortTop[0], yPortTop[1]); ctx.lineTo(yStbdTop[0], yStbdTop[1]); ctx.stroke();
        }

        const sSpr = getSailSpriteCanvas(trSail.emblem ? sailStyleKey : (isGhostLook ? 'ghost' : 'plain'), sailDmgStage);
        if (!sSpr) continue;

        if (sailsFurled) {
          ctx.save();
          ctx.translate(yardCenter[0], yardCenter[1]);
          ctx.rotate(Math.atan2(yStbdTop[1] - yPortTop[1], yStbdTop[0] - yPortTop[0]));
          const furlW = Math.max(12, rawYardLen * 1.05);
          ctx.drawImage(sSpr, -furlW * 0.5, -4, furlW, 11);
          ctx.restore();
        } else {
          // 6-Streifen-3D-Segelbauch für kräftig im Wind geblähtes Tuch!
          const sailH = Math.max(9, trSail.hTop - trSail.hBot);
          const STRIPS = isDistantLod ? 3 : 6;
          const rings = [];
          for (let st = 0; st <= STRIPS; st++) {
            const v = st / STRIPS;
            const bellyCurve = Math.sin(v * Math.PI * 0.90) + v * 0.18;
            const widthFlare = 1.0 + Math.sin(v * Math.PI) * 0.15;

            const pushX = cosA * billow * 0.88 * bellyCurve;
            const pushY = sinA * ct.tilt * billow * 0.54 * bellyCurve + v * sailH;

            const cxPt = yardCenter[0] + pushX;
            const cyPt = yardCenter[1] + pushY;
            const hx = yardVecX * 0.5 * widthFlare;
            const hy = yardVecY * 0.5 * widthFlare;
            rings.push({ L: [cxPt - hx, cyPt - hy], R: [cxPt + hx, cyPt + hy] });
          }

          const srcY0 = sSpr.height * 0.07;
          const srcH  = sSpr.height * 0.86;
          for (let st = 0; st < STRIPS; st++) {
            const vMid = (st + 0.5) / STRIPS;
            const lightDelta = (0.40 - vMid) * 0.30;
            drawCurvedSailStripQuad(
              ctx, sSpr,
              srcY0 + (st / STRIPS) * srcH,
              srcH / STRIPS,
              rings[st].L, rings[st].R, rings[st + 1].R, rings[st + 1].L,
              lightDelta
            );
          }

          // Straffe Schoten von den unteren Segelhörnern zur Reling
          ctx.strokeStyle = isGhostLook ? 'rgba(52, 211, 153, 0.38)' : 'rgba(42, 27, 13, 0.55)';
          ctx.lineWidth = 0.8;
          ctx.beginPath();
          ctx.moveTo(rings[STRIPS].L[0], rings[STRIPS].L[1]); ctx.lineTo(portRail[0], portRail[1]);
          ctx.moveTo(rings[STRIPS].R[0], rings[STRIPS].R[1]); ctx.lineTo(stbdRail[0], stbdRail[1]);
          ctx.stroke();
        }

        // Feine Rahnocken-Brassen (Yardarm Braces) schräg nach achtern zur Reling für authentisches laufendes Gut!
        if (!isDistantLod) {
          const braceAnchorP = isosp(Math.max(-halfL * 0.90, mx - ship.length * 0.24), -halfW * 0.86, deckBaseH + 1.2);
          const braceAnchorS = isosp(Math.max(-halfL * 0.90, mx - ship.length * 0.24),  halfW * 0.86, deckBaseH + 1.2);
          const nockL = [yardCenter[0] - yardVecX * 0.5, yardCenter[1] - yardVecY * 0.5];
          const nockR = [yardCenter[0] + yardVecX * 0.5, yardCenter[1] + yardVecY * 0.5];
          ctx.save();
          ctx.strokeStyle = isGhostLook ? 'rgba(52, 211, 153, 0.34)' : 'rgba(48, 32, 16, 0.48)';
          ctx.lineWidth = 0.72;
          ctx.beginPath();
          ctx.moveTo(nockL[0], nockL[1]); ctx.lineTo(braceAnchorP[0], braceAnchorP[1]);
          ctx.moveTo(nockR[0], nockR[1]); ctx.lineTo(braceAnchorS[0], braceAnchorS[1]);
          ctx.stroke();
          ctx.restore();
        }
      }
    };

    // Saubere 2.5D-Tiefenschichtung an jedem Mast:
    // Hintere Wanten -> Segel/Mast (je nach Windrichtung) -> Krähennest frei sichtbar -> Vordere Wanten!
    drawBackShrouds();
    if (sinA >= -0.05) {
      drawMastTimberOnly();
      drawCrowsnestAndTopFlag();
      drawSailsOnMast();
    } else {
      drawSailsOnMast();
      drawMastTimberOnly();
      drawCrowsnestAndTopFlag();
    }
    drawFrontShrouds();
  };

  // Heckflaggenstock wird exakt nach Kameratiefe (sortY) mit allen Masten sortiert!
  const sternBaseSortY = isosp(-halfL * 0.96, 0, hullH * 0.90)[1];
  const riggingOrder = [
    ...masts.map(m => ({ sortY: m.sortY, draw: () => drawSingleMastAndSails(m) })),
    { sortY: sternBaseSortY, draw: drawSternFlagAssembly }
  ];
  riggingOrder.sort((a, b) => a.sortY - b.sortY);
  for (const rItem of riggingOrder) rItem.draw();

  // 5. ANIMIERTE 2.5D-DECKBRÄNDE (Stufe 1: Schwelbrand -> Stufe 2: Deckbrand -> Stufe 3: Großbrand + Seelenfeuer!)
  const hasGhostBlaze = (ship.ghostFire || ship.ghostFireTimer || 0) > 0;
  const regFireStage  = window.getShipFireStage ? getShipFireStage(ship) : ((ship.onFire || ship.fireTimer || 0) > 0 ? 1 : 0);

  if (hasGhostBlaze || regFireStage > 0) {
    const tTick = (game && game.time) || 0;
    const tierKey = hasGhostBlaze ? 'ghost' : (regFireStage === 1 ? 'smolder' : (regFireStage === 2 ? 'medium' : 'inferno'));
    const spots = hasGhostBlaze
      ? [[-halfL * 0.06, 0, hullH * 0.95, 1.05], [halfL * 0.28, halfW * 0.16, hullH * 0.95, 0.82]]
      : (regFireStage === 1
          ? [[halfL * 0.05, 0, hullH * 0.94, 0.78]]
          : (regFireStage === 2
              ? [[-halfL * 0.18, -halfW * 0.16, hullH * 0.95, 0.96], [halfL * 0.24, halfW * 0.15, hullH * 0.95, 0.86]]
              : [[-halfL * 0.34, -halfW * 0.18, poopH * 0.88, 1.12], [0.02 * halfL, 0, hullH * 0.98, 1.32], [halfL * 0.34, halfW * 0.16, hullH * 0.95, 1.04]]));

    // Flackernder Feuerschein auf den Planken
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const glowBase = isosp(0, 0, hullH * 0.95);
    const glowR = ship.width * (hasGhostBlaze ? 1.15 : (0.65 + regFireStage * 0.38));
    const gGrad = ctx.createRadialGradient(glowBase[0], glowBase[1], 2, glowBase[0], glowBase[1], glowR);
    gGrad.addColorStop(0, hasGhostBlaze ? 'rgba(52, 211, 153, 0.44)' : `rgba(251, 146, 60, ${(0.22 + regFireStage * 0.11).toFixed(2)})`);
    gGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = gGrad;
    ctx.beginPath(); ctx.arc(glowBase[0], glowBase[1], glowR, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    for (let sIdx = 0; sIdx < spots.length; sIdx++) {
      const [fxL, fyL, fzH, sc] = spots[sIdx];
      const fPt = isosp(fxL, fyL, fzH);
      const floatFrame = tTick * 0.24 + sIdx * 2.3 + ship.x * 0.02;
      const drawW = Math.max(15, ship.width * 0.96) * sc;
      const drawH = drawW * (160 / 128);

      if (window.drawBlendedFireFx) {
        drawBlendedFireFx(ctx, tierKey, floatFrame, fPt[0], fPt[1], drawW, drawH, 1.0);
      } else {
        const spr = window.getFireFxSprite ? getFireFxSprite(tierKey, Math.floor(floatFrame % 8)) : null;
        if (spr) {
          ctx.save();
          ctx.globalCompositeOperation = 'screen';
          ctx.drawImage(spr, fPt[0] - drawW * 0.5, fPt[1] - drawH * 0.90, drawW, drawH);
          ctx.restore();
        }
      }
    }
  }

  ctx.restore();

  // Dezentes Namens-/HP-Schild über identifizierten KI-Schiffen (im Fernglas für das anvisierte Zielschiff ausblenden, damit nichts am Messingring anschneidet!)
  const isLockedInSpyglass = !!(window.spyglassState && spyglassState.active && spyglassState.lockedShip === ship);
  if (!isPlayer && !isLockedInSpyglass && (!window.isShipIdentifiedByPlayer || isShipIdentifiedByPlayer(ship) || hullRatio < 0.98)) {
    ctx.save();
    applyUprightBillboardTransform(ctx, ship.x, ship.y, false, hullH + ship.width * 2.35 + 8);
    const identified = !window.isShipIdentifiedByPlayer || isShipIdentifiedByPlayer(ship);
    const facCol = isEscort ? '#38bdf8' : ((FACTIONS[ship.faction] && FACTIONS[ship.faction].color) || '#cbd5e1');
    ctx.textAlign = 'center';
    ctx.font = "700 11.5px 'Crimson Pro', Georgia, serif";
    ctx.fillStyle = identified ? facCol : '#cbd5e1';
    ctx.fillText(identified ? ship.name : 'Unbekanntes Segel ( [Z])', 0, -7);
    ctx.fillStyle = 'rgba(8, 14, 22, 0.82)';
    ctx.fillRect(-24, -3, 48, 4.5);
    ctx.fillStyle = hullRatio > 0.45 ? '#2ecc71' : '#ef4444';
    ctx.fillRect(-23, -2, 46 * hullRatio, 2.5);
    ctx.restore();
  }
};

// Alias für beide Aufrufvarianten in engine_loop.js
window.drawShip25D = function(ctx, ship, opts = {}) {
  const isPl = !!opts.isPlayer || ship === window.player;
  const vb = opts.viewBounds;
  if (vb && ship && (ship.x < vb.minX - 200 || ship.x > vb.maxX + 200 || ship.y < vb.minY - 200 || ship.y > vb.maxY + 200)) return;
  window.drawDetailedShip(ctx, ship, isPl, !!(ship && ship.isEscort));
};
window.drawShip = window.drawShip25D;

// ============================================================================
// 3. SEENEBEL-SCHICHTEN & 1714-MESSINGKOMPASS OHNE MINIMAP (MIT LOTSEN-RADAR)
// ============================================================================
let _fogPuffTileCanvas = null;
function getFogPuffTileCanvas() {
  if (_fogPuffTileCanvas) return _fogPuffTileCanvas;
  const sz = 384;
  const c = document.createElement('canvas');
  c.width = sz; c.height = sz;
  const x = c.getContext('2d');
  const puffs = [
    [95, 95, 115, 0.24], [275, 85, 105, 0.20], [190, 195, 135, 0.28],
    [80, 290, 110, 0.22], [295, 285, 120, 0.25], [192, 40, 90, 0.16], [40, 192, 95, 0.17]
  ];
  for (const [px, py, pr, pa] of puffs) {
    for (const ox of [-sz, 0, sz]) {
      for (const oy of [-sz, 0, sz]) {
        const g = x.createRadialGradient(px + ox, py + oy, pr * 0.1, px + ox, py + oy, pr);
        g.addColorStop(0, `rgba(214, 228, 238, ${pa})`);
        g.addColorStop(0.55, `rgba(186, 206, 222, ${(pa * 0.52).toFixed(3)})`);
        g.addColorStop(1, 'rgba(186, 206, 222, 0)');
        x.fillStyle = g;
        x.beginPath(); x.arc(px + ox, py + oy, pr, 0, Math.PI * 2); x.fill();
      }
    }
  }
  _fogPuffTileCanvas = c;
  return c;
}

window.getActiveFogLabel = function() {
  const f = (window.game && game.fogIntensity) || 0;
  if (f < 0.08) return '';
  if (f < 0.36) return 'Leichter Dunst';
  if (f < 0.68) return 'Dichter Seenebel';
  return 'Nebelwand';
};

window.drawSeaFogOverlay = function(ctx, canvas) {
  if (!window.game || !window.player) return;
  const fog = game.fogIntensity || 0;
  if (fog <= 0.015) return;

  const tile = getFogPuffTileCanvas();
  const t = ((game.worldTick || game.time) || 0) * 0.35;
  const wAng = (window.wind && wind.angle) || game.windAngle || 0;
  const camX = (window.camera && camera.x) || player.x;
  const camY = (window.camera && camera.y) || player.y;

  ctx.save();
  for (let layer = 0; layer < 2; layer++) {
    const scale = layer === 0 ? 1.35 : 2.05;
    const speed = layer === 0 ? 0.42 : 0.72;
    const step = 384 * scale;
    const driftX = Math.cos(wAng + layer * 0.25) * t * speed - camX * 0.35;
    const driftY = Math.sin(wAng + layer * 0.25) * t * speed - camY * 0.25;
    const startX = ((driftX % step) + step) % step - step;
    const startY = ((driftY % step) + step) % step - step;

    ctx.globalAlpha = Math.min(0.72, fog * (layer === 0 ? 0.55 : 0.45));
    for (let x = startX; x < canvas.width + step; x += step) {
      for (let y = startY; y < canvas.height + step; y += step) {
        ctx.drawImage(tile, x, y, step, step);
      }
    }
  }

  const mods = window.getOfficerModifiers ? getOfficerModifiers() : {};
  let sightBonus = 1.0 + (mods.sightMult || 0) * 0.65;
  const portsList = (window.getActivePorts ? getActivePorts() : PORTS) || [];
  for (const p of portsList) {
    if (p.hasLighthouse && Math.hypot(p.x - player.x, p.y - player.y) < 950) { sightBonus += 0.30; break; }
  }

  const cx = canvas.width * 0.5, cy = canvas.height * 0.5;
  const minDim = Math.min(canvas.width, canvas.height);
  const clearR = Math.max(95, minDim * (0.44 - fog * 0.26) * Math.min(1.6, sightBonus));
  const outerR = Math.max(canvas.width, canvas.height) * 0.78;
  const isNight = (typeof isNightTime === 'function' && isNightTime());
  const fogRgb = isNight ? '18, 30, 44' : '178, 196, 210';

  const vGrad = ctx.createRadialGradient(cx, cy, clearR * 0.55, cx, cy, outerR);
  vGrad.addColorStop(0, `rgba(${fogRgb}, ${(fog * 0.12).toFixed(3)})`);
  vGrad.addColorStop(0.48, `rgba(${fogRgb}, ${(fog * 0.52).toFixed(3)})`);
  vGrad.addColorStop(1, `rgba(${fogRgb}, ${Math.min(0.93, fog * 0.92).toFixed(3)})`);

  ctx.globalAlpha = 1;
  ctx.fillStyle = vGrad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.restore();
};

window.drawMinimap = function() {};

window.drawCompassAndMinimap = function(ctx, canvas) {
  if (!window.player || !window.game) return;
  const ct = getCurrentCameraTransform();
  const cx = 88, cy = canvas.height - 92, r = 58;
  const hasPilot = window.hasShoalPilotRadar && hasShoalPilotRadar();
  const hasNav   = window.hasNavigatorForWaypoints && hasNavigatorForWaypoints();

  const isGhostCmp = !!(window.isPlayerUsingGhostHudTheme && isPlayerUsingGhostHudTheme());
  const dialSpr   = window.getHudInstrumentSprite ? getHudInstrumentSprite('compass_dial', isGhostCmp) : null;
  const bezelSpr  = window.getHudInstrumentSprite ? getHudInstrumentSprite('compass_bezel', isGhostCmp) : null;
  const needleSpr = window.getHudInstrumentSprite ? getHudInstrumentSprite('compass_needle', isGhostCmp) : null;
  const vaneSpr   = window.getHudInstrumentSprite ? getHudInstrumentSprite('compass_wind_vane', isGhostCmp) : null;
  const plaqueSpr = window.getHudInstrumentSprite ? getHudInstrumentSprite('compass_plaque', isGhostCmp) : null;

  ctx.save();
  ctx.translate(cx, cy);

  // 1. Tiefer Gehäuseschatten & abgedunkelter Kompasskessel (Mahagoni bzw. Abyssal-Smaragd)
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.92)';
  ctx.shadowBlur = 16;
  ctx.shadowOffsetY = 4;
  ctx.fillStyle = isGhostCmp ? '#041411' : '#140c04';
  ctx.beginPath(); ctx.arc(0, 0, r - 2, 0, Math.PI * 2); ctx.fill();
  ctx.restore();

  // 2. Rotierende 32-Strich-Pergament-Windrose (dreht butterweich mit Kamera-Orbit ct.rot!)
  ctx.save();
  ctx.beginPath(); ctx.arc(0, 0, r - 3, 0, Math.PI * 2); ctx.clip();
  ctx.rotate(ct.rot);
  if (dialSpr) {
    const dSz = (r - 1) * 2;
    ctx.drawImage(dialSpr, -dSz * 0.5, -dSz * 0.5, dSz, dSz);
  }

  // Küstenlotsen-Gefahrenradar direkt auf dem inneren Skalenring!
  if (hasPilot) {
    const reefs = (window.getActiveCoralReefs ? getActiveCoralReefs() : CORAL_REEFS) || [];
    for (const rf of reefs) {
      const dist = Math.hypot(rf.x - player.x, rf.y - player.y);
      if (dist < 1150) {
        const ang = Math.atan2(rf.y - player.y, rf.x - player.x);
        ctx.fillStyle = dist < 480 ? '#dc2626' : '#f59e0b';
        ctx.strokeStyle = '#111827'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(Math.cos(ang) * (r - 10), Math.sin(ang) * (r - 10), dist < 480 ? 3.8 : 2.8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }
    }
    for (const wp of (window.whirlpools || [])) {
      const dist = Math.hypot(wp.x - player.x, wp.y - player.y);
      if (dist < 1300) {
        const ang = Math.atan2(wp.y - player.y, wp.x - player.x);
        ctx.fillStyle = '#a855f7';
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(Math.cos(ang) * (r - 10), Math.sin(ang) * (r - 10), 4.0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }
    }
  }

  // Navigator-Wegpunktpeilung
  if (hasNav && game.customWaypoint) {
    const wpAng = Math.atan2(game.customWaypoint.y - player.y, game.customWaypoint.x - player.x);
    ctx.strokeStyle = '#9333ea'; ctx.lineWidth = 2.4; ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(Math.cos(wpAng) * 14, Math.sin(wpAng) * 14);
    ctx.lineTo(Math.cos(wpAng) * (r - 11), Math.sin(wpAng) * (r - 11));
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // 3. Gebläuter Stahl-Windpfeil (zeigt live die exakte Windrichtung an!)
  const wAng = (window.wind && Number.isFinite(wind.angle)) ? wind.angle : (game.windAngle || 0);
  ctx.save();
  ctx.rotate(wAng);
  if (vaneSpr) {
    const vw = r * 1.48, vh = vw * (68 / 192);
    ctx.drawImage(vaneSpr, -vw * 0.5, -vh * 0.5, vw, vh);
  }
  ctx.restore();

  // 4. Emaillierte Kursnadel mit feinem Seegangs-Zittern
  const seaJitter = Math.sin(((game && game.time) || 0) * 0.09) * 0.018;
  ctx.save();
  ctx.rotate(player.angle + seaJitter);
  ctx.shadowColor = 'rgba(0, 0, 0, 0.55)'; ctx.shadowBlur = 4; ctx.shadowOffsetY = 2;
  if (needleSpr) {
    const nw = r * 1.56, nh = nw * (72 / 192);
    ctx.drawImage(needleSpr, -nw * 0.5, -nh * 0.5, nw, nh);
  }
  ctx.restore();
  ctx.restore(); // Ende Zifferblatt-Clip

  // 5. Gewölbter Kronglas-Glanz über Zifferblatt & Nadeln
  const glassGlare = ctx.createLinearGradient(-r * 0.8, -r * 0.8, r * 0.3, r * 0.3);
  glassGlare.addColorStop(0, 'rgba(255, 255, 255, 0.20)');
  glassGlare.addColorStop(0.45, 'rgba(255, 255, 255, 0.03)');
  glassGlare.addColorStop(1, 'rgba(0, 0, 0, 0.14)');
  ctx.fillStyle = glassGlare;
  ctx.beginPath(); ctx.arc(0, 0, r - 4, 0, Math.PI * 2); ctx.fill();

  // 6. Vorzentrierter kardanischer Messing- bzw. Geister-Ring exakt konzentrisch über dem Zifferblatt!
  if (bezelSpr) {
    const cInnerFrac = (bezelSpr._innerRadiusFrac && bezelSpr._innerRadiusFrac > 0.25 && bezelSpr._innerRadiusFrac < 0.46)
      ? bezelSpr._innerRadiusFrac
      : (isGhostCmp ? 0.304 : 0.36);
    const bSz = Math.round((r - 3) / cInnerFrac);
    ctx.drawImage(bezelSpr, -bSz * 0.5, -bSz * 0.5, bSz, bSz);
  }

  // Obere Info-Zeile (Seenebel / Wegpunkt-Distanz)
  const wSpd = (window.wind && Number.isFinite(wind.speed)) ? wind.speed : (game.windSpeed || 1);
  const fogLbl = getActiveFogLabel();
  if (fogLbl) {
    ctx.fillStyle = isGhostCmp ? '#6ee7b7' : '#fde68a'; ctx.font = 'bold 10.5px "Trebuchet MS", "Segoe UI", sans-serif'; ctx.textAlign = 'center';
    ctx.shadowColor = '#000'; ctx.shadowBlur = 4;
    ctx.fillText(fogLbl, 0, -r - 17);
    ctx.shadowBlur = 0;
  } else if (hasNav && game.customWaypoint) {
    const distM = Math.round(Math.hypot(game.customWaypoint.x - player.x, game.customWaypoint.y - player.y) / 10);
    ctx.fillStyle = '#e9d5ff'; ctx.font = 'bold 10.5px "Trebuchet MS", "Segoe UI", sans-serif'; ctx.textAlign = 'center';
    ctx.shadowColor = '#000'; ctx.shadowBlur = 4;
    ctx.fillText(`${distM} sm`, 0, -r - 17);
    ctx.shadowBlur = 0;
  }

  // 7. Geschwungene Messing-/Mahagoni- bzw. Geister-Treibholz-Plakette für Windstärke & Lotse
  const plW = 138, plH = 36;
  if (plaqueSpr) {
    ctx.drawImage(plaqueSpr, -plW * 0.5, r + 4, plW, plH);
  } else {
    ctx.fillStyle = isGhostCmp ? 'rgba(6, 20, 18, 0.94)' : 'rgba(12, 20, 30, 0.92)';
    ctx.strokeStyle = isGhostCmp ? '#2f7a67' : '#b8860b'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.roundRect(-58, r + 8, 116, 20, 9); ctx.fill(); ctx.stroke();
  }
  ctx.fillStyle = isGhostCmp ? '#a7f3d0' : '#fef08a';
  ctx.font = 'bold 10.5px "Trebuchet MS", "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.95)';
  ctx.shadowBlur = 3;
  ctx.fillText(`Wind ${(wSpd * 14).toFixed(0)} kn${hasPilot ? ' • Lotse' : ''}`, 0, r + 25);
  ctx.shadowBlur = 0;

  ctx.restore();
};

window.drawNavigationCompassHUD = window.drawCompassAndMinimap;