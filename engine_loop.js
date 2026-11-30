/* ============================================================================
   engine_loop.js - Teil 3 der Engine (v4.2):
     - Volumetrische v4-2.5D-Weltobjekte (Floßkisten, Pulverfässer, Krake, Wracks)
     - Maßstabsgetreu kleine Kanonenkugeln (0.95–2.0 px) mit 2.5D-Flugparabel
     - 360°-2.5D-Hauptschleife inkl. Kielwasser, Wasserfontänen & Seenebel
     - Fernglas-Zeitlupe (0.28×), Seekarte [M] & schnelles Cached-HUD
   ============================================================================ */

if (typeof window.isNightTime !== 'function') {
  window.isNightTime = function() {
    if (!window.game) return false;
    const tod = ((game.timeOfDay || 0.35) % 1 + 1) % 1;
    return tod >= 0.80 || tod <= 0.22;
  };
}

if (typeof window.formatClockFromTimeOfDay !== 'function') {
  window.formatClockFromTimeOfDay = function(todVal) {
    const totalMin = Math.floor((((todVal || 0) % 1 + 1) % 1) * 1440);
    const hh = String(Math.floor(totalMin / 60)).padStart(2, '0');
    const mm = String(totalMin % 60).padStart(2, '0');
    return `${hh}:${mm}`;
  };
}

if (typeof window.canDrawMap !== 'function') {
  window.canDrawMap = function() {
    if (!window.game || !window.player) return false;
    if (window.getOfficerModifiers && (getOfficerModifiers().canMap || 0) > 0) return true;
    const hasCartoTrait = !!(game.captain && (game.captain.trait === 'cartographer' || game.captain.activeTitle === 'title_master_cartographer'));
    const hasCartoPerk  = !!(window.hasCaptainPerk && hasCaptainPerk('perk_storm_navigator'));
    const hasNavOfficer = !!(window.hasOfficerRole && hasOfficerRole('navigator'));
    return hasCartoTrait || hasCartoPerk || hasNavOfficer;
  };
}

if (typeof window.hasNavigatorForWaypoints !== 'function') {
  window.hasNavigatorForWaypoints = function() {
    return !!(window.hasOfficerRole && hasOfficerRole('navigator'));
  };
}

window.getCameraDepthSortKey = function(wx, wy) {
  const ct = getCurrentCameraTransform();
  return wx * Math.sin(ct.rot) + wy * Math.cos(ct.rot);
};

function getRotatedViewBounds(cam, ct, canvasEl) {
  const z = cam.zoom || 1.0;
  const hw = (canvasEl.width * 0.5) / z;
  const hh = (canvasEl.height * 0.5) / (z * ct.tilt);
  const cosR = Math.cos(-ct.rot), sinR = Math.sin(-ct.rot);
  const corners = [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]];
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const [ux, uy] of corners) {
    const wx = cam.x + ux * cosR - uy * sinR;
    const wy = cam.y + ux * sinR + uy * cosR;
    if (wx < minX) minX = wx; if (wx > maxX) maxX = wx;
    if (wy < minY) minY = wy; if (wy > maxY) maxY = wy;
  }
  return { minX, maxX, minY, maxY, width: maxX - minX, height: maxY - minY };
}

// ============================================================================
// 1. V4-2.5D-UMWELTOBJEKTE (WRACKS, FELSBÖGEN, TREIBGUT, FÄSSER & KRAKE)
// ============================================================================
window.draw25DShipwreck = function(c, wx, wy, angle = 0.4, baseZ = 0) {
  const ct = getCurrentCameraTransform();
  const screenAng = angle + ct.rot;
  const deckSpr = getShipComponentSprite('galleon', 'decks', 3, 'pirates', false);
  const sideSpr = getShipComponentSprite('galleon', 'sides', 3, 'pirates', false);

  c.save();
  applyUprightBillboardTransform(c, wx, wy, false, baseZ);
  c.rotate(0.16);
  c.fillStyle = 'rgba(2, 10, 18, 0.45)';
  c.beginPath(); c.ellipse(0, 4, 42, 18 * ct.tilt, screenAng, 0, Math.PI * 2); c.fill();

  if (sideSpr) c.drawImage(sideSpr, -38, -14, 76, 24);
  if (deckSpr) {
    c.save();
    c.translate(0, -10); c.scale(1, ct.tilt); c.rotate(screenAng);
    c.drawImage(deckSpr, -40, -15, 80, 30);
    c.restore();
  }
  c.strokeStyle = '#3a2210'; c.lineWidth = 2.6;
  c.beginPath();
  c.moveTo(-12, -10); c.lineTo(-18, -34);
  c.moveTo(14, -9);   c.lineTo(22, -28);
  c.stroke();
  c.restore();
};

window.draw25DRockArch = function(c, wx, wy, angle = 0.25, isEmerald = false, baseZ = 0) {
  const rockWall = getSeamlessWallCell('piers_stone', 1, 1) || getEnvAtlasCell('env_terrain', 2, isEmerald ? 2 : 0);
  const rockTop  = getSeamlessRoofCell('piers_stone', 0, 1) || getEnvAtlasCell('env_terrain', 0, 1);
  const dx = Math.cos(angle) * 24, dy = Math.sin(angle) * 24;

  drawTextured25DBox(c, wx - dx, wy - dy, { len: 24, wid: 24, h: 28, baseZ, angle, frontTex: rockWall, sideTex: rockWall, roofTex: rockTop, roofStyle: 'flat' });
  drawTextured25DBox(c, wx + dx, wy + dy, { len: 24, wid: 24, h: 28, baseZ, angle, frontTex: rockWall, sideTex: rockWall, roofTex: rockTop, roofStyle: 'flat' });
  drawTextured25DBox(c, wx, wy, {
    len: 74, wid: 22, h: 12, baseZ: baseZ + 24, angle: angle + Math.PI * 0.5,
    frontTex: rockWall, sideTex: rockWall, roofTex: rockTop,
    roofStyle: 'flat', noShadow: true, litAtNight: isEmerald, glowColor: 'rgba(52, 211, 153, 0.55)'
  });
};

window.draw25DFlotsamCrate = function(c, wx, wy, bob = 0, seed = 0) {
  const raftTop  = getEnvAtlasCell('piers_wood', 0, 1);
  const crateTex = getSeamlessWallCell('civic_1', 2, 3) || raftTop;
  const ang = seed * 0.7 + Math.sin(((game && game.time) || 0) * 0.03 + seed) * 0.08;

  drawTextured25DBox(c, wx, wy, {
    len: 22, wid: 18, h: 3.2, baseZ: Math.max(0, bob), angle: ang,
    roofTex: raftTop, frontTex: raftTop, sideTex: raftTop,
    roofStyle: 'flat', openStructure: true, noShadow: true, wallColor: '#5c3a21', roofColor: '#7c4d2b'
  });
  drawTextured25DBox(c, wx, wy, {
    len: 11, wid: 8.5, h: 7.5, baseZ: Math.max(0, bob) + 3.2, angle: ang + 0.2,
    roofTex: crateTex, frontTex: crateTex, sideTex: crateTex,
    roofStyle: 'flat', noShadow: true, wallColor: '#78350f', roofColor: '#b45309'
  });
};

window.draw25DPowderBarrel = function(c, wx, wy) {
  const ct = getCurrentCameraTransform();
  const bob = Math.sin(((game && game.time) || 0) * 0.1 + wx) * 1.5;

  c.save();
  applyUprightBillboardTransform(c, wx, wy, false, Math.max(0, bob));
  c.fillStyle = 'rgba(0,0,0,0.35)';
  c.beginPath(); c.ellipse(0, 2, 9.5, 9.5 * ct.tilt, 0, 0, Math.PI * 2); c.fill();

  for (let s = 0; s < 4; s++) {
    const y = -s * 2.3;
    c.fillStyle = (s === 1 || s === 2) ? '#334155' : '#7c2d12';
    c.strokeStyle = '#1e1b18'; c.lineWidth = 0.9;
    c.beginPath(); c.ellipse(0, y, 7.8, 7.8 * ct.tilt, 0, 0, Math.PI * 2); c.fill(); c.stroke();
  }
  const spark = 2.2 + Math.sin(((game && game.time) || 0) * 0.5) * 1.1;
  c.fillStyle = '#fef08a'; c.shadowColor = '#ef4444'; c.shadowBlur = 8;
  c.beginPath(); c.arc(2, -10.5, spark, 0, Math.PI * 2); c.fill();
  c.shadowBlur = 0;
  c.restore();
};

window.draw25DKraken = function(c, m) {
  const ct = getCurrentCameraTransform();
  const bob = Math.sin(m.tentaclePhase * 0.8) * 2.5;

  c.save();
  c.translate(m.x, m.y);
  c.fillStyle = 'rgba(4, 47, 46, 0.48)';
  c.beginPath(); c.arc(0, 0, 48, 0, Math.PI * 2); c.fill();
  c.strokeStyle = 'rgba(224, 242, 254, 0.35)'; c.lineWidth = 2;
  c.beginPath(); c.arc(0, 0, 38 + Math.sin(m.tentaclePhase) * 4, 0, Math.PI * 2); c.stroke();
  c.restore();

  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2 + m.tentaclePhase * 0.22;
    const dist = 26 + Math.sin(m.tentaclePhase + i) * 7;
    const tx = m.x + Math.cos(ang) * dist, ty = m.y + Math.sin(ang) * dist;
    const tipH = 14 + Math.sin(m.tentaclePhase * 1.4 + i * 1.3) * 6;

    c.save();
    applyUprightBillboardTransform(c, tx, ty, false, 0);
    c.strokeStyle = '#115e59'; c.lineWidth = 5.0; c.lineCap = 'round';
    c.beginPath();
    c.moveTo(0, 0);
    c.quadraticCurveTo(Math.sin(m.tentaclePhase + i) * 6, -tipH * 0.6, Math.cos(m.tentaclePhase + i) * 5, -tipH);
    c.stroke();
    c.restore();
  }

  c.save();
  applyUprightBillboardTransform(c, m.x, m.y, false, Math.max(0, bob));
  for (const L of [{ y: 0, r: 19, col: '#134e4a' }, { y: -5, r: 16, col: '#0f766e' }, { y: -10, r: 12.5, col: '#115e59' }, { y: -14, r: 8.5, col: '#14b8a6' }]) {
    c.fillStyle = L.col;
    c.beginPath(); c.ellipse(0, L.y, L.r, L.r * ct.tilt, 0, 0, Math.PI * 2); c.fill();
  }
  c.fillStyle = '#ef4444'; c.shadowColor = '#ef4444'; c.shadowBlur = 7;
  c.beginPath(); c.arc(-5.5, -5, 2.2, 0, Math.PI * 2); c.arc(5.5, -5, 2.2, 0, Math.PI * 2); c.fill();
  c.shadowBlur = 0;
  c.restore();
};

window.drawAwayPartyWorld25D = function(c, ap, wb) {
  if (!ap || !ap.active) return;
  const ct = getCurrentCameraTransform();
  let terrZ = 0;
  for (const lm of wb.lands) {
    if (!lm.isGhostIsle && pointInPolygon(ap.x, ap.y, lm.pts)) {
      terrZ = getLandElevationAt(lm, ap.x, ap.y);
      break;
    }
  }

  if (ap.moveTarget) {
    c.save();
    c.strokeStyle = 'rgba(74, 222, 128, 0.72)'; c.lineWidth = 1.8; c.setLineDash([4, 4]);
    c.beginPath(); c.moveTo(ap.x, ap.y); c.lineTo(ap.moveTarget.x, ap.moveTarget.y); c.stroke();
    c.beginPath(); c.arc(ap.moveTarget.x, ap.moveTarget.y, 8, 0, Math.PI * 2); c.stroke();
    c.setLineDash([]);
    c.restore();
  }

  const atlas = window.LAND_TROOPS_8DIR_ATLAS;
  const sheetCnv = (atlas && (atlas.canvas || atlas.fallbackCanvas)) || null;
  const screenAng = (ap.angle || 0) + ct.rot;
  const dirCol = window.get8DirIndexFromScreenAngle ? get8DirIndexFromScreenAngle(screenAng) : 0;
  const isMoving = Math.hypot(ap.vx || 0, ap.vy || 0) > 0.15;
  const bobPhase = ((game && game.time) || 0) * 0.22;

  const visCount = Math.min(6, Math.max(2, Math.ceil((ap.size || 8) / 5)));
  const offsets = [
    [0, 0, 0], [-14, -9, 1], [14, -9, 2], [-18, 9, 3], [18, 9, 4], [0, -18, 5]
  ];

  c.save();
  applyUprightBillboardTransform(c, ap.x, ap.y, false, terrZ);

  c.strokeStyle = 'rgba(74, 222, 128, 0.65)';
  c.lineWidth = 1.6;
  c.beginPath(); c.ellipse(0, 2, 22, 22 * ct.tilt, 0, 0, Math.PI * 2); c.stroke();

  const members = [];
  for (let i = 0; i < visCount; i++) {
    const [ox, oy, roleIdx] = offsets[i];
    const rx = ox * Math.cos(screenAng - Math.PI * 0.5) - oy * Math.sin(screenAng - Math.PI * 0.5);
    const ry = (ox * Math.sin(screenAng - Math.PI * 0.5) + oy * Math.cos(screenAng - Math.PI * 0.5)) * ct.tilt;
    const hop = isMoving ? Math.abs(Math.sin(bobPhase + i * 1.3)) * 2.4 : 0;
    members.push({ x: rx, y: ry, hop, row: i === 0 ? 0 : (roleIdx % 6), isCap: i === 0 });
  }
  members.sort((a, b) => a.y - b.y);

  for (const m of members) {
    const h = m.isCap ? 21 : 18;
    const w = h;
    c.fillStyle = 'rgba(0,0,0,0.38)';
    c.beginPath(); c.ellipse(m.x, m.y, 5.5, 2.5, 0, 0, Math.PI * 2); c.fill();
    if (sheetCnv) {
      c.drawImage(
        sheetCnv,
        dirCol * atlas.cellW, m.row * atlas.cellH, atlas.cellW, atlas.cellH,
        m.x - w * 0.5, m.y - h * 0.92 - m.hop, w, h
      );
    } else {
      c.fillStyle = m.isCap ? '#dc2626' : '#2563eb';
      c.beginPath(); c.arc(m.x, m.y - 8 - m.hop, 5, 0, Math.PI * 2); c.fill();
    }
  }

  c.shadowColor = '#000'; c.shadowBlur = 5;
  c.fillStyle = '#fef08a'; c.font = "700 12.5px 'Crimson Pro', Georgia, serif"; c.textAlign = 'center';
  drawCanvasIconLabel(c, `Landtrupp (${ap.size})`, 0, -28, 13);
  c.shadowBlur = 0;
  c.restore();
};

// ============================================================================
// 2. OZEAN, STRÖMUNGEN, STRUDEL, KORALLENRIFFE, WRACKS & NATURWUNDER
// ============================================================================
window.drawOceanWavesAndGlint = function(c, camLeft, camTop, viewW, viewH) {
  const tVal = ((game && game.time) || 0) * 0.022;
  const tod = (((game && game.timeOfDay) || 0.35) % 1 + 1) % 1;
  const isDawnDusk = (tod > 0.20 && tod < 0.32) || (tod > 0.70 && tod < 0.84);
  const isNight = tod >= 0.83 || tod <= 0.20;
  const inStorm = !!(typeof playerInStormNow !== 'undefined' && playerInStormNow);

  const crestSpr = window.getWakeRibbonSprite ? getWakeRibbonSprite(inStorm ? 'storm_crest' : 'ocean_crest') : null;
  const wAng = (window.wind && Number.isFinite(wind.angle)) ? wind.angle : 0;
  const swellAng = wAng + Math.PI * 0.5;

  // 1. Atmosphäre-Tiefenverlauf & Sonnen-/Mond-Glanzband im Kamerafenster
  c.save();
  const seaGlow = c.createRadialGradient(
    camera.x + Math.cos(tod * Math.PI * 2) * 320,
    camera.y - 260,
    60,
    camera.x,
    camera.y,
    Math.max(viewW, viewH) * 0.72
  );
  if (isNight) {
    seaGlow.addColorStop(0, 'rgba(30, 88, 128, 0.20)');
    seaGlow.addColorStop(0.55, 'rgba(8, 36, 62, 0.08)');
    seaGlow.addColorStop(1, 'rgba(2, 12, 24, 0.24)');
  } else if (isDawnDusk) {
    seaGlow.addColorStop(0, 'rgba(251, 191, 36, 0.16)');
    seaGlow.addColorStop(0.45, 'rgba(14, 116, 144, 0.16)');
    seaGlow.addColorStop(1, 'rgba(4, 32, 54, 0.22)');
  } else {
    seaGlow.addColorStop(0, 'rgba(20, 148, 178, 0.22)');
    seaGlow.addColorStop(0.55, 'rgba(8, 82, 118, 0.10)');
    seaGlow.addColorStop(1, 'rgba(4, 34, 58, 0.20)');
  }
  c.fillStyle = seaGlow;
  c.fillRect(camLeft - 80, camTop - 80, viewW + 160, viewH + 160);

  // 2. Wind-ausgerichtete Dünungsrücken (bei Sturm kräftige lange Wellentäler!)
  const cell = 240;
  const startX = Math.floor(camLeft / cell) * cell;
  const startY = Math.floor(camTop / cell) * cell;
  const windSpd = (window.wind && wind.speed) || 1.0;

  c.lineWidth = inStorm ? 2.6 : 1.5;
  for (let gx = startX; gx < camLeft + viewW + cell; gx += cell) {
    for (let gy = startY; gy < camTop + viewH + cell; gy += cell) {
      const hash = Math.sin(gx * 0.013 + gy * 0.017) * 43758.5453;
      const frac = hash - Math.floor(hash);
      const drift = (tVal * (15 + windSpd * 8 + (inStorm ? 18 : 0))) % cell;
      const wx = gx + frac * 150 + Math.cos(wAng) * drift;
      const wy = gy + ((frac * 7.3) % 1) * 150 + Math.sin(wAng) * drift;
      const pulse = 0.5 + 0.5 * Math.sin(tVal * 1.4 + frac * 12);

      if (crestSpr && (frac > 0.36 || inStorm)) {
        c.save();
        c.globalCompositeOperation = 'screen';
        c.translate(wx, wy);
        c.rotate(swellAng);
        c.globalAlpha = (inStorm ? 0.24 : (isNight ? 0.09 : 0.14)) * (0.65 + pulse * 0.55);
        const cw = inStorm ? 148 : 108;
        const ch = inStorm ? 96 : 68;
        c.drawImage(crestSpr, -cw * 0.5, -ch * 0.5, cw, ch);
        c.restore();
      } else {
        const waveAlpha = (0.05 + 0.04 * pulse) * (inStorm ? 2.1 : 1.2);
        c.strokeStyle = isNight ? `rgba(125, 211, 252, ${waveAlpha})` : `rgba(186, 245, 255, ${waveAlpha})`;
        c.beginPath();
        const dxS = Math.cos(swellAng) * (inStorm ? 36 : 24);
        const dyS = Math.sin(swellAng) * (inStorm ? 36 : 24);
        c.moveTo(wx - dxS, wy - dyS);
        c.quadraticCurveTo(wx + Math.cos(wAng) * 5, wy + Math.sin(wAng) * 5, wx + dxS, wy + dyS);
        c.stroke();
      }

      const glint = Math.sin(tVal * 2.1 + frac * 31.4);
      if (!inStorm && glint > 0.92) {
        c.fillStyle = isDawnDusk ? 'rgba(253, 224, 71, 0.50)' : (isNight ? 'rgba(224, 242, 254, 0.30)' : 'rgba(255, 255, 255, 0.40)');
        c.beginPath(); c.arc(wx + 6, wy - 3, 1.8 + (glint - 0.92) * 15, 0, Math.PI * 2); c.fill();
      }
    }
  }
  c.restore();
};

window.drawOceanCurrentsWorld = function(c, camLeft, camTop, viewW, viewH) {
  if ((game.isMultiplayer && game.mpMode === 'deathmatch') || typeof OCEAN_CURRENTS === 'undefined') return;
  const animOffset = ((game.time || 0) * 1.4) % 240;

  c.save();
  c.strokeStyle = 'rgba(56, 189, 248, 0.14)';
  c.lineWidth = 2.0;
  for (const cur of OCEAN_CURRENTS) {
    const minX = Math.min(cur.x1, cur.x2) - cur.width, maxX = Math.max(cur.x1, cur.x2) + cur.width;
    const minY = Math.min(cur.y1, cur.y2) - cur.width, maxY = Math.max(cur.y1, cur.y2) + cur.width;
    if (maxX < camLeft || minX > camLeft + viewW || maxY < camTop || minY > camTop + viewH) continue;

    const dx = cur.x2 - cur.x1, dy = cur.y2 - cur.y1;
    const len = Math.hypot(dx, dy) || 1;
    const ang = Math.atan2(dy, dx);
    const ux = dx / len, uy = dy / len;
    const nx = -uy, ny = ux;

    for (let lane = -1; lane <= 1; lane++) {
      const lOff = lane * (cur.width * 0.24);
      for (let d = animOffset; d < len - 60; d += 240) {
        const px = cur.x1 + ux * d + nx * lOff;
        const py = cur.y1 + uy * d + ny * lOff;
        if (px < camLeft - 80 || px > camLeft + viewW + 80 || py < camTop - 80 || py > camTop + viewH + 80) continue;
        if (getCollidingLand(px, py)) continue;

        c.save();
        c.translate(px, py); c.rotate(ang);
        c.beginPath();
        c.moveTo(-26, 0); c.lineTo(22, 0);
        c.moveTo(13, -6); c.lineTo(23, 0); c.lineTo(13, 6);
        c.stroke();
        c.restore();
      }
    }
  }
  c.restore();
};

window.drawWhirlpools = function(c, camLeft, camTop, viewW, viewH) {
  const list = window.whirlpools || [];
  if (list.length === 0) return;
  const pilotActive = hasShoalPilotRadar();
  const eddySpr = window.getWaterFxSprite ? getWaterFxSprite('eddy_ring') : null;

  for (const wp of list) {
    if (wp.x + wp.r * 1.4 < camLeft || wp.x - wp.r * 1.4 > camLeft + viewW ||
        wp.y + wp.r * 1.4 < camTop || wp.y - wp.r * 1.4 > camTop + viewH) continue;

    const fade = Math.min(1, wp.life / 180, (wp.maxLife - wp.life + 60) / 180);
    c.save();
    c.translate(wp.x, wp.y);
    c.globalAlpha = fade;

    const outerGrad = c.createRadialGradient(0, 0, wp.r * 0.06, 0, 0, wp.r);
    outerGrad.addColorStop(0, 'rgba(2, 6, 18, 0.95)');
    outerGrad.addColorStop(0.28, 'rgba(6, 42, 64, 0.82)');
    outerGrad.addColorStop(0.68, 'rgba(20, 184, 166, 0.32)');
    outerGrad.addColorStop(1, 'rgba(6, 34, 53, 0)');
    c.fillStyle = outerGrad;
    c.beginPath(); c.arc(0, 0, wp.r, 0, Math.PI * 2); c.fill();

    c.save();
    c.rotate(wp.spinAngle || 0);
    if (eddySpr) {
      c.globalCompositeOperation = 'screen';
      c.globalAlpha = fade * 0.85;
      c.drawImage(eddySpr, -wp.r * 0.95, -wp.r * 0.95, wp.r * 1.9, wp.r * 1.9);
    } else {
      for (let arm = 0; arm < 4; arm++) {
        c.save();
        c.rotate((arm / 4) * Math.PI * 2);
        c.strokeStyle = 'rgba(224, 242, 254, 0.48)'; c.lineWidth = 3.0;
        c.beginPath();
        for (let s = 0; s <= 22; s++) {
          const frac = s / 22, rad = wp.r * (0.10 + frac * 0.85), ang = frac * 3.4;
          if (s === 0) c.moveTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
          else c.lineTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
        }
        c.stroke();
        c.restore();
      }
    }
    c.restore();

    if (pilotActive) {
      c.strokeStyle = 'rgba(251, 191, 36, 0.85)'; c.lineWidth = 2.4; c.setLineDash([10, 8]);
      c.beginPath(); c.arc(0, 0, wp.r, 0, Math.PI * 2); c.stroke(); c.setLineDash([]);
    }
    c.restore();
  }
};

window.drawCoralReef = function(c, rf) {
  const pilotActive = hasShoalPilotRadar();
  const surf = Math.sin((game.time || 0) * 0.045 + rf.x * 0.01) * 4.5;
  const foamSpr = window.getWaterFxSprite ? getWaterFxSprite('foam_patch') : null;

  c.save();
  c.translate(rf.x, rf.y);
  c.rotate(rf.angle);

  const reefGrad = c.createRadialGradient(0, 0, rf.ry * 0.15, 0, 0, rf.rx * 1.15);
  reefGrad.addColorStop(0, 'rgba(45, 212, 191, 0.46)');
  reefGrad.addColorStop(0.60, 'rgba(20, 184, 166, 0.22)');
  reefGrad.addColorStop(1, 'rgba(13, 148, 136, 0)');
  c.fillStyle = reefGrad;
  c.beginPath(); c.ellipse(0, 0, rf.rx + 24 + surf, rf.ry + 20 + surf * 0.5, 0, 0, Math.PI * 2); c.fill();

  c.fillStyle = 'rgba(214, 195, 148, 0.34)';
  c.beginPath();
  for (let a = 0; a < Math.PI * 2; a += 0.35) {
    const lobe = 0.76 + 0.18 * Math.sin(a * 5 + rf.x);
    const px = Math.cos(a) * rf.rx * lobe, py = Math.sin(a) * rf.ry * lobe;
    if (a === 0) c.moveTo(px, py); else c.lineTo(px, py);
  }
  c.closePath(); c.fill();

  if (foamSpr) {
    c.save();
    c.globalCompositeOperation = 'screen';
    c.globalAlpha = 0.38 + 0.12 * Math.sin((game.time || 0) * 0.05 + rf.x);
    c.drawImage(foamSpr, -rf.rx * 0.78, -rf.ry * 0.72, rf.rx * 1.56, rf.ry * 1.44);
    c.restore();
  }

  if (pilotActive) {
    c.strokeStyle = 'rgba(251, 191, 36, 0.92)'; c.lineWidth = 2.8; c.setLineDash([12, 8]);
    c.beginPath(); c.ellipse(0, 0, rf.rx + 8, rf.ry + 8, 0, 0, Math.PI * 2); c.stroke();
    c.setLineDash([]);
  }
  c.restore();

  const palette = ['#fb7185', '#f97316', '#facc15', '#2dd4bf', '#e879f9'];
  const cosR = Math.cos(rf.angle), sinR = Math.sin(rf.angle);
  for (let i = -3; i <= 3; i++) {
    const seed = Math.abs(i * 19 + Math.round(rf.x));
    const lx = i * (rf.rx * 0.21), ly = Math.sin(i * 1.9 + rf.y * 0.01) * (rf.ry * 0.38);
    const wx = rf.x + lx * cosR - ly * sinR, wy = rf.y + lx * sinR + ly * cosR;
    if (i % 3 === 0) {
      drawStacked25DTerrain(c, wx, wy, 13 + (seed % 5), 'cliff', seed, 0);
    } else {
      c.save();
      applyUprightBillboardTransform(c, wx, wy, false, 1);
      c.strokeStyle = palette[seed % palette.length]; c.lineWidth = 2.6; c.lineCap = 'round';
      for (let b = 0; b < 4; b++) {
        const bAng = -Math.PI * 0.85 + (b / 3) * Math.PI * 0.7;
        const bLen = 6 + ((seed + b) % 5);
        c.beginPath(); c.moveTo(0, 0); c.lineTo(Math.cos(bAng) * bLen, Math.sin(bAng) * bLen - 3); c.stroke();
      }
      c.restore();
    }
  }
};

window.updateAndDrawWrecks = function(c, isPaused = false, dtScale = 1.0) {
  const step = isPaused ? 0 : Math.max(0, dtScale);
  const drag = step > 0 ? Math.pow(0.992, step) : 1.0;
  for (let i = window.sinkingWrecks.length - 1; i >= 0; i--) {
    const wr = window.sinkingWrecks[i];
    if (step > 0) {
      wr.life -= step;
      wr.debris.forEach(d => {
        d.dx += d.vx * step;
        d.dy += d.vy * step;
        d.vx *= drag;
        d.vy *= drag;
      });
    }
    if (wr.life <= 0) { window.sinkingWrecks.splice(i, 1); continue; }

    const prog = 1 - (wr.life / wr.maxLife);
    const alpha = prog < 0.75 ? 1.0 : Math.max(0, (1 - prog) / 0.25);
    const deckSpr = getShipComponentSprite(wr.clsKey, 'decks', 3, wr.faction, wr.isGhost);

    c.save();
    c.translate(wr.x, wr.y);
    c.globalAlpha = alpha * 0.65;
    c.strokeStyle = 'rgba(224, 242, 254, 0.55)'; c.lineWidth = 1.8;
    c.beginPath(); c.ellipse(0, 0, wr.length * (0.35 + prog * 0.35), wr.width * (0.45 + prog * 0.45), wr.angle, 0, Math.PI * 2); c.stroke();

    for (const d of wr.debris) {
      c.save(); c.translate(d.dx, d.dy); c.rotate(d.rot);
      c.fillStyle = '#5c3a21'; c.fillRect(-d.len * 0.5, -1.4, d.len, 2.8);
      c.restore();
    }

    if (prog < 0.85) {
      c.rotate(wr.angle + prog * 0.25 * wr.rollDir);
      c.scale(1 - prog * 0.35, 1 - prog * 0.45);
      c.globalAlpha = alpha * (1 - prog * 0.85);
      if (deckSpr) c.drawImage(deckSpr, -wr.length * 0.5, -wr.width * 0.5, wr.length, wr.width);
      else { c.fillStyle = wr.hullColor || '#3e2714'; c.beginPath(); c.ellipse(0, 0, wr.length * 0.46, wr.width * 0.42, 0, 0, Math.PI * 2); c.fill(); }
    }
    c.restore();
  }
};

window.resolveAnimatedWonder25DKind = function(dw) {
  const sk = String(dw.sprKey || '') + '_' + String(dw.id || '') + '_' + String(dw.name_de || '').toLowerCase();
  const ic = dw.icon || '';
  if (dw.biome === 'sea' || ic === '' || ic === '' || sk.includes('spout') || sk.includes('whirl') || sk.includes('strom') || sk.includes('hose')) {
    return 'waterspout';
  }
  if (ic === '' || ic === '' || sk.includes('volcan') || sk.includes('geyser') || sk.includes('vulkan') || sk.includes('schwefel') || sk.includes('krater')) {
    return 'volcano_geyser';
  }
  if (ic === '' || ic === '' || ic === '' || sk.includes('maya') || sk.includes('tempel') || sk.includes('ruin') || sk.includes('altar') || sk.includes('statue')) {
    return 'maya_temple';
  }
  if (ic === '' || ic === '' || sk.includes('fall') || sk.includes('kaskade') || sk.includes('quelle') || sk.includes('lagune') || dw.biome === 'inland' || dw.biome === 'coast') {
    return 'waterfall';
  }
  return null;
};

window.drawDiscoveryWondersWorld = function(c, camLeft, camTop, viewW, viewH) {
  if ((game.isMultiplayer && game.mpMode === 'deathmatch') || typeof DISCOVERY_WONDERS === 'undefined') return;
  ensureShipAndCaptainInventory();
  const wb = getActiveWorldBounds();
  const gTick = (game && game.time) || 0;
  const invZ = 1 / Math.max(1, ((window.camera && camera.zoom) || 1) * 0.92);
  const ruinPlate = window.getSettlementGroundPlate ? getSettlementGroundPlate('jungle_ruin') : null;

  for (let idx = 0; idx < DISCOVERY_WONDERS.length; idx++) {
    const dw = DISCOVERY_WONDERS[idx];
    if (dw.x < camLeft - 220 || dw.x > camLeft + viewW + 220 || dw.y < camTop - 220 || dw.y > camTop + viewH + 220) continue;
    const isFound = !!(game.discoveries && game.discoveries.found && game.discoveries.found[dw.id]);
    let z = 0;
    if (dw.biome !== 'sea') {
      const hitL = window.getCollidingLand ? getCollidingLand(dw.x, dw.y, true) : null;
      if (hitL && !hitL.isGhostIsle) z = getLandElevationAt(hitL, dw.x, dw.y);
    }

    const animKind = window.resolveAnimatedWonder25DKind ? resolveAnimatedWonder25DKind(dw) : null;
    const animFrameIdx = Math.floor((gTick * 0.11 + idx * 1.3) % 4);
    const animSpr = (animKind && window.getAnimatedWonder25DFrame) ? getAnimatedWonder25DFrame(animKind, animFrameIdx) : null;

    if (animKind === 'maya_temple' && ruinPlate && dw.biome !== 'sea') {
      c.save();
      c.translate(dw.x, dw.y);
      c.globalAlpha = 0.82;
      c.drawImage(ruinPlate, -72, -56, 144, 112);
      c.restore();
    }

    if (animSpr) {
      c.save();
      const bobZ = dw.biome === 'sea' ? Math.sin(gTick * 0.04 + idx) * 2.2 : 0;
      applyUprightBillboardTransform(c, dw.x, dw.y, (idx % 2 === 1), z + bobZ);
      if (animKind === 'waterspout') c.globalCompositeOperation = 'screen';

      // Weicher 2.5D-Bodenschatten für echte Verankerung im Inselrelief (wie bei den 55°-Wäldern!)
      if (dw.biome !== 'sea') {
        c.fillStyle = 'rgba(4, 18, 10, 0.42)';
        c.beginPath(); c.ellipse(3, 4, 46, 22, 0, 0, Math.PI * 2); c.fill();
      } else if (!isFound) {
        const pulse = 0.55 + 0.45 * Math.sin(gTick * 0.08 + idx);
        c.strokeStyle = `rgba(56, 189, 248, ${(0.42 * pulse).toFixed(2)})`;
        c.lineWidth = 2.0;
        c.beginPath(); c.ellipse(0, 6, 48, 22, 0, 0, Math.PI * 2); c.stroke();
      }

      const sz = animKind === 'waterspout' ? 132 : (dw.biome === 'inland' ? 118 : 110);
      c.drawImage(animSpr, -sz * 0.5, -sz * 0.82, sz, sz);
      c.restore();
    } else {
      const spr = window.getDiscoveryOrPhenomenonSprite ? getDiscoveryOrPhenomenonSprite(dw.sprKey) : null;
      if (spr) {
        c.save();
        const bobZ = dw.isPhenomenon ? Math.sin(gTick * 0.05 + idx) * 3.0 : 0;
        applyUprightBillboardTransform(c, dw.x, dw.y, false, z + bobZ);
        const sz = dw.isPhenomenon ? 104 : 94;
        c.drawImage(spr, -sz * 0.5, -sz * 0.80, sz, sz);
        c.restore();
      } else {
        draw25DRockArch(c, dw.x, dw.y, 0.35 + idx * 0.4, true, z);
      }
    }

    c.save();
    applyUprightBillboardTransform(c, dw.x, dw.y, false, z + 64);
    c.scale(invZ, invZ);
    c.textAlign = 'center'; c.font = "700 12px 'Crimson Pro', Georgia, serif";
    c.fillStyle = isFound ? '#86efac' : (dw.isPhenomenon ? '#7dd3fc' : '#fde047');
    const unknownTag = dw.isPhenomenon
      ? (dw.inlandOnly ? `${dw.icon} [Landgang]` : `${dw.icon} [Z] Naturereignis`)
      : (dw.inlandOnly ? '[Landgang] ???' : '[Z] ???');
    drawCanvasIconLabel(c, isFound ? `${tr(dw.name_de, dw.name_en)}` : unknownTag, 0, 0, 13);
    c.restore();
  }
};

window.updateAndDrawWorldCombatTexts = function(c, isPaused = false, dtScale = 1.0) {
  const step = isPaused ? 0 : Math.max(0, dtScale);
  for (let i = window.worldCombatTexts.length - 1; i >= 0; i--) {
    const tObj = window.worldCombatTexts[i];
    if (step > 0) {
      tObj.y += tObj.vy * step;
      tObj.life -= step;
    }
    if (tObj.life <= 0) { window.worldCombatTexts.splice(i, 1); continue; }
    c.save();
    applyUprightBillboardTransform(c, tObj.x, tObj.y, false, 26 + (1 - tObj.life / tObj.maxLife) * 18);
    c.globalAlpha = Math.min(1, tObj.life / 22);
    c.font = `700 ${(tObj.size || 14) + 1}px 'Crimson Pro', Georgia, serif`;
    c.textAlign = 'center';
    c.shadowColor = 'rgba(0, 0, 0, 0.92)';
    c.shadowBlur = 4;
    c.shadowOffsetX = 1;
    c.shadowOffsetY = 1;
    c.fillStyle = tObj.color || '#fde047';
    drawCanvasIconLabel(c, tObj.text, 0, 0, tObj.size || 14);
    c.shadowBlur = 0; c.shadowOffsetX = 0; c.shadowOffsetY = 0;
    c.restore();
  }
};

window.drawProximityShouts = function(c, dtScale = 1.0) {
  const shouts = window.proximityShouts || [];
  const step = isSimulationHalted() ? 0 : Math.max(0, dtScale);
  for (let i = shouts.length - 1; i >= 0; i--) {
    const sh = shouts[i];
    if (step > 0) sh.life -= step;
    if (sh.life <= 0) { shouts.splice(i, 1); continue; }
    const sx = sh.shipRef ? sh.shipRef.x : sh.x;
    const sy = sh.shipRef ? sh.shipRef.y : sh.y;

    c.save();
    applyUprightBillboardTransform(c, sx, sy, false, 46);
    c.globalAlpha = Math.min(1, sh.life / 35);
    c.font = "700 13px 'Crimson Pro', Georgia, serif";
    const txt = `${sh.sender}: „${sh.text}“`;
    const tw = Math.min(340, c.measureText(txt).width + 22);
    c.fillStyle = 'rgba(10, 18, 28, 0.92)'; c.strokeStyle = sh.color || '#ffd700'; c.lineWidth = 1.6;
    c.beginPath(); c.roundRect(-tw / 2, -30, tw, 22, 6); c.fill(); c.stroke();
    c.fillStyle = '#f8fafc'; c.textAlign = 'center';
    drawCanvasIconLabel(c, txt, 0, -15, 13, tw - 12);
    c.restore();
  }
};

// ============================================================================
// 3. MAßSTABSGETREU KLEINE KANONENKUGELN (0.95–2.0 px) MIT PARABEL & SCHATTEN
// ============================================================================
function drawDetailedFlotsam(f, seedIdx = 0) {
  const bob = Math.sin((game.time || 0) * 0.08 + f.x) * 1.8;
  if (f.isBottleMessage) {
    const tTick = (game && game.time) || 0;
    ctx.save();
    ctx.translate(f.x, f.y);
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.52)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(0, 0, 14 + Math.sin(tTick * 0.07) * 2.5, 0, Math.PI * 2);
    ctx.stroke();

    // Schwimmende grüne Glasflasche mit Pergamentrolle & rotem Wachskorken
    ctx.save();
    ctx.translate(0, bob * 0.8);
    ctx.rotate(-0.42 + Math.sin(tTick * 0.045 + seedIdx) * 0.16);
    ctx.fillStyle = 'rgba(16, 122, 87, 0.88)';
    ctx.strokeStyle = '#a7f3d0';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.roundRect(-7, -3.5, 11, 7, 3);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fef3c7'; // zusammengerolltes Pergament im Bauch
    ctx.fillRect(-4.5, -1.6, 6.5, 3.2);
    ctx.fillStyle = 'rgba(16, 122, 87, 0.92)';
    ctx.fillRect(4, -1.8, 4.2, 3.6); // Flaschenhals
    ctx.fillStyle = '#b91c1c'; // Siegelwachs/Korken
    ctx.fillRect(7.8, -1.6, 2.2, 3.2);
    ctx.restore();
    ctx.restore();

    ctx.save();
    applyUprightBillboardTransform(ctx, f.x, f.y, false, 18);
    const invZ = 1 / Math.max(1, ((window.camera && camera.zoom) || 1) * 0.95);
    ctx.scale(invZ, invZ);
    ctx.fillStyle = '#fde68a';
    ctx.font = "700 12px 'Crimson Pro', Georgia, serif";
    ctx.textAlign = 'center';
    drawCanvasIconLabel(ctx, 'Flaschenpost', 0, -5, 12.5);
    ctx.restore();
    return;
  }

  ctx.save();
  ctx.translate(f.x, f.y);
  ctx.strokeStyle = f.isTutorialCrate ? 'rgba(253, 224, 71, 0.78)' : 'rgba(224, 242, 254, 0.36)';
  ctx.lineWidth = f.isTutorialCrate ? 2.0 : 1.2;
  ctx.beginPath(); ctx.arc(0, 0, (f.isTutorialCrate ? 22 : 15) + Math.sin((game.time || 0) * 0.06) * 2.5, 0, Math.PI * 2); ctx.stroke();
  ctx.restore();

  draw25DFlotsamCrate(ctx, f.x, f.y, bob, seedIdx);

  if (f.isTutorialCrate || f.isMissionRescue || f.survivors > 0) {
    ctx.save();
    applyUprightBillboardTransform(ctx, f.x, f.y, false, 18);
    ctx.fillStyle = (f.isTutorialCrate || f.isMissionRescue) ? '#fde047' : '#38bdf8';
    ctx.font = "700 12.5px 'Crimson Pro', Georgia, serif"; ctx.textAlign = 'center';
    drawCanvasIconLabel(ctx, f.isTutorialCrate ? 'Hornigold!' : (f.isMissionRescue ? 'SOS!' : `${f.survivors}`), 0, -6, 13);
    ctx.restore();
  }
}

function drawProjectile(b) {
  // Garantiert feiner, maßstabsgetreuer Kugelradius (selbst falls extern größer übergeben)
  const r = Math.max(0.85, Math.min(2.05, b.radius || 1.4));
  const maxL = b.maxLife || 74;
  const prog = Math.max(0, Math.min(1, 1 - (b.life / maxL)));
  const arcHeight = Math.sin(prog * Math.PI) * (b.ammoType === 'grape' ? 6 : 16);

  // Dezenter Kugelschatten auf der Wasseroberfläche
  ctx.save();
  ctx.translate(b.x, b.y);
  ctx.fillStyle = 'rgba(0, 8, 16, 0.36)';
  ctx.beginPath(); ctx.arc(0, 1.5, r * 0.95, 0, Math.PI * 2); ctx.fill();
  ctx.restore();

  // Leuchtender Schweifstrich („Nerf-Linie“) entfernt -> authentische Gusseisen-Kugeln auf reiner Ballistik-Parabel!

  // Aufrechte Gusseisen-Kugel auf Parabelhöhe
  ctx.save();
  applyUprightBillboardTransform(ctx, b.x, b.y, false, arcHeight);
  if (b.isGhostShot) { ctx.shadowColor = '#10b981'; ctx.shadowBlur = 8; }

  const drawIronBall = (cx, cy, rad) => {
    const grad = ctx.createRadialGradient(cx - rad * 0.3, cy - rad * 0.3, rad * 0.1, cx, cy, rad);
    if (b.isGhostShot) {
      grad.addColorStop(0, '#ecfdf5'); grad.addColorStop(0.45, '#34d399'); grad.addColorStop(1, '#064e3b');
    } else {
      grad.addColorStop(0, '#cbd5e1'); grad.addColorStop(0.45, '#334155'); grad.addColorStop(1, '#090d16');
    }
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.arc(cx, cy, rad, 0, Math.PI * 2); ctx.fill();
  };

  if (b.ammoType === 'chain') {
    ctx.rotate(b.spin);
    ctx.strokeStyle = b.isGhostShot ? '#6ee7b7' : '#94a3b8';
    ctx.lineWidth = 0.95;
    ctx.beginPath(); ctx.moveTo(-2.4, 0); ctx.lineTo(2.4, 0); ctx.stroke();
    drawIronBall(-2.4, 0, 1.15);
    drawIronBall( 2.4, 0, 1.15);
  } else {
    drawIronBall(0, 0, r);
  }
  ctx.shadowBlur = 0;
  ctx.restore();
}

function drawStormsInWorld(camLeft, camTop, viewW, viewH) {
  for (const st of storms) {
    if (st.x + st.r < camLeft || st.x - st.r > camLeft + viewW ||
        st.y + st.r < camTop || st.y - st.r > camTop + viewH) continue;
    ctx.save();
    const alphaBase = Math.min(0.94, 0.46 + st.intensity * 0.30);
    const grad = ctx.createRadialGradient(st.x, st.y, st.r * 0.08, st.x, st.y, st.r);
    if (st.isBarrier) {
      grad.addColorStop(0, `rgba(4, 28, 24, ${alphaBase})`);
      grad.addColorStop(0.58, `rgba(12, 48, 42, ${alphaBase * 0.85})`);
      grad.addColorStop(1, 'rgba(6, 28, 24, 0)');
    } else {
      grad.addColorStop(0, `rgba(10, 18, 32, ${alphaBase})`);
      grad.addColorStop(0.55, `rgba(25, 38, 58, ${alphaBase * 0.75})`);
      grad.addColorStop(1, 'rgba(15, 23, 42, 0)');
    }
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.arc(st.x, st.y, st.r, 0, Math.PI * 2); ctx.fill();

    if (st.flashAlpha > 0.08 && st.boltPts && st.boltPts.length > 1) {
      ctx.strokeStyle = st.isBarrier ? `rgba(110, 231, 183, ${st.flashAlpha})` : `rgba(254, 240, 138, ${st.flashAlpha})`;
      ctx.lineWidth = 3.6;
      ctx.beginPath(); st.boltPts.forEach((pt, idx) => idx === 0 ? ctx.moveTo(pt[0], pt[1]) : ctx.lineTo(pt[0], pt[1])); ctx.stroke();
    }
    ctx.restore();
  }
}

// ============================================================================
// 4. HAUPT-RENDERING (draw) & GROSSE SEEKARTE (renderBigMap)
// ============================================================================
function draw(visualSimDtScale = 1.0, rawDtScale = 1.0) {
  if (!game || !player) return;
  const halted = isSimulationHalted();
  const wb = getActiveWorldBounds();
  const tod = ((game.timeOfDay || 0.35) % 1 + 1) % 1;
  const nightDarkness = Math.max(0, Math.cos(tod * Math.PI * 2));
  const windTime = (game.time || 0) * 0.016;

  ctx.fillStyle = nightDarkness > 0.45 ? '#041626' : '#062b42';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const ct = getCurrentCameraTransform();
  const z = camera.zoom || 1.0;
  const vb = getRotatedViewBounds(camera, ct, canvas);
  const camLeft = vb.minX, camTop = vb.minY, viewW = vb.width, viewH = vb.height;
  const shakeX = camera.shake > 0 ? (Math.random() - 0.5) * camera.shake * 2.3 : 0;
  const shakeY = camera.shake > 0 ? (Math.random() - 0.5) * camera.shake * 2.3 : 0;

  ctx.save();
  ctx.translate(canvas.width * 0.5 + shakeX, canvas.height * 0.5 + shakeY);
  ctx.scale(z, z * ct.tilt);
  if (ct.rot !== 0) ctx.rotate(ct.rot);
  ctx.translate(-camera.x, -camera.y);

  if (game.isMultiplayer && game.mpMode === 'deathmatch') {
    ctx.strokeStyle = 'rgba(239, 68, 68, 0.55)'; ctx.lineWidth = 8; ctx.setLineDash([30, 20]);
    ctx.strokeRect(40, 40, wb.w - 80, wb.h - 80); ctx.setLineDash([]);
  }

  drawOceanWavesAndGlint(ctx, camLeft, camTop, viewW, viewH);
  drawOceanCurrentsWorld(ctx, camLeft, camTop, viewW, viewH);

  if (!(game.isMultiplayer && game.mpMode === 'deathmatch')) {
    Object.values(FACTIONS).forEach(fac => {
      ctx.save();
      ctx.strokeStyle = fac.color; ctx.globalAlpha = 0.14; ctx.lineWidth = 9; ctx.setLineDash([40, 28]);
      ctx.beginPath(); ctx.arc(fac.territoryCenter.x, fac.territoryCenter.y, fac.territoryCenter.r, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    });
  }

  ctx.strokeStyle = 'rgba(200, 240, 255, 0.09)'; ctx.lineWidth = 1.6;
  const wx = Math.cos(wind.angle), wy = Math.sin(wind.angle);
  for (const s of windStreaks) {
    if (s.x > camLeft - 120 && s.x < camLeft + viewW + 120 && s.y > camTop - 120 && s.y < camTop + viewH + 120) {
      ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(s.x + wx * s.len, s.y + wy * s.len); ctx.stroke();
    }
  }

  drawWhirlpools(ctx, camLeft, camTop, viewW, viewH);

  for (const rf of wb.reefs) {
    if (rf.x + 280 < camLeft || rf.x - 280 > camLeft + viewW || rf.y + 280 < camTop || rf.y - 280 > camTop + viewH) continue;
    drawCoralReef(ctx, rf);
  }

  for (const land of wb.lands) {
    if (land.bbox.maxX < camLeft - 260 || land.bbox.minX > camLeft + viewW + 260 ||
        land.bbox.maxY < camTop - 260 || land.bbox.minY > camTop + viewH + 260) continue;
    drawLandmassDetailed(ctx, land);
  }

  drawDiscoveryWondersWorld(ctx, camLeft, camTop, viewW, viewH);
  drawGhostEnclaveWorld(ctx);
  drawWololoShrineWorld(ctx);
  drawBasePlotsWorld(ctx, camLeft, camTop, viewW, viewH);

  if (!(game.isMultiplayer && game.mpMode === 'deathmatch')) {
    for (const site of EXPLORATION_SITES) {
      if (!site.mapBought || (site.looted && (site.forageLeft || 0) <= 0)) continue;
      if (site.x < camLeft - 200 || site.x > camLeft + viewW + 200 || site.y < camTop - 200 || site.y > camTop + viewH + 200) continue;

      ctx.save(); ctx.translate(site.x, site.y);
      ctx.strokeStyle = site.looted ? '#38bdf8' : '#2ecc71';
      ctx.fillStyle = 'rgba(46, 204, 113, 0.12)'; ctx.lineWidth = 2.4; ctx.setLineDash([8, 6]);
      ctx.beginPath(); ctx.arc(0, 0, 130, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.setLineDash([]);
      ctx.restore();

      if (site.landmark1 === 'obsidian_monolith') drawStacked25DTerrain(ctx, site.x, site.y, 48, 'maya_pyramid', 5, 0);
      else if (site.landmark2 === 'skull_arch') draw25DRockArch(ctx, site.x, site.y, 0.3, false, 0);
      else draw25DShipwreck(ctx, site.x, site.y, 0.4, 0);

      ctx.save();
      applyUprightBillboardTransform(ctx, site.x, site.y, false, 48);
      ctx.fillStyle = '#ffd700'; ctx.font = "700 14px 'Crimson Pro', Georgia, serif"; ctx.textAlign = 'center';
      drawCanvasIconLabel(ctx, `${td(site, 'name')}`, 0, 0, 15);
      ctx.restore();
    }

    for (const fv of FISHING_VILLAGES) {
      if (fv.x >= camLeft - 240 && fv.x <= camLeft + viewW + 240 && fv.y >= camTop - 240 && fv.y <= camTop + viewH + 240) {
        drawFishingVillage25D(ctx, fv);
      }
    }

    for (const p of PORTS) {
      if (p.x >= camLeft - 440 && p.x <= camLeft + viewW + 440 && p.y >= camTop - 440 && p.y <= camTop + viewH + 440) {
        drawDetailedPortTown(p);
        drawPortLighthouse(ctx, p);
      }
    }
  } else {
    drawDetailedPortTown(PORTS[0]);
  }

  if (game.customWaypoint && hasNavigatorForWaypoints()) {
    ctx.save(); ctx.translate(game.customWaypoint.x, game.customWaypoint.y);
    ctx.strokeStyle = '#c084fc'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(0, 0, 26 + Math.sin((game.time || 0) * 0.08) * 6, 0, Math.PI * 2); ctx.stroke();
    applyUprightBillboardTransform(ctx, 0, 0, false, 14);
    ctx.fillStyle = '#c084fc'; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(0, -8); ctx.lineTo(6, 0); ctx.lineTo(0, 8); ctx.lineTo(-6, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
  }

  updateAndDrawWrecks(ctx, halted, visualSimDtScale);

  const mods = getOfficerModifiers();
  const spyBonus = (window.spyglassState && spyglassState.active) ? 1050 : 0;
  const fogFactor = 1.0 - ((game.fogIntensity || 0) * 0.42);
  const rdMult = window.getRenderDistanceMultiplier ? getRenderDistanceMultiplier() : 1.0;
  const sightRadius = (1180 + spyBonus) * rdMult * (1 + (mods.sightMult || 0)) * (1 - nightDarkness * 0.25) * fogFactor;

  // Breite Kielwasser-Spur & nach hinten geöffnete V-Bugwelle auf der Wasseroberfläche
  drawShipWake25D(ctx, player, vb, windTime);
  for (const esc of (player.fleet || [])) drawShipWake25D(ctx, esc, vb, windTime);
  for (const s of ships) {
    if (s.x < vb.minX - 180 || s.x > vb.maxX + 180 || s.y < vb.minY - 180 || s.y > vb.maxY + 180) continue;
    if (Math.hypot(s.x - player.x, s.y - player.y) <= sightRadius + 160) drawShipWake25D(ctx, s, vb, windTime);
  }
  for (const rp of Object.values(window.remotePlayers || {})) {
    if (Math.hypot(rp.x - player.x, rp.y - player.y) <= sightRadius + 280) drawShipWake25D(ctx, rp, vb, windTime);
  }

  // v0.7.11 GC-FREIER OBJEKT-POOL FUER DIE 2.5D-TIEFENSORTIERUNG (0 Closures / 0 .map()-Kopien pro Frame!)
  const rqPool = window._rqPool1714 || (window._rqPool1714 = []);
  let rqCount = 0;
  const pushRq = (depth, kind, ref, a, b, c) => {
    let slot = rqPool[rqCount];
    if (!slot) {
      slot = { depth: 0, kind: 0, ref: null, a: 0, b: 0, c: null };
      rqPool[rqCount] = slot;
    }
    slot.depth = depth; slot.kind = kind; slot.ref = ref; slot.a = a; slot.b = b; slot.c = c;
    rqCount++;
  };

  for (let i = 0; i < flotsam.length; i++) {
    const f = flotsam[i];
    pushRq(getCameraDepthSortKey(f.x, f.y) - 2, 1, f, i, 0, null);
  }
  for (let i = 0; i < floatingBarrels.length; i++) {
    const fb = floatingBarrels[i];
    pushRq(getCameraDepthSortKey(fb.x, fb.y) - 2, 2, fb, 0, 0, null);
  }
  for (let i = 0; i < seaMonsters.length; i++) {
    const m = seaMonsters[i];
    if (Math.hypot(m.x - player.x, m.y - player.y) <= sightRadius + 180) {
      pushRq(getCameraDepthSortKey(m.x, m.y), 3, m, 0, 0, null);
    }
  }

  const nightNowLoop = isNightTime();
  for (let i = 0; i < ships.length; i++) {
    const s = ships[i];
    if (s.x < vb.minX - 200 || s.x > vb.maxX + 200 || s.y < vb.minY - 200 || s.y > vb.maxY + 200) continue;
    const distToPlayer = Math.hypot(s.x - player.x, s.y - player.y);
    let litByLighthouse = false;
    if (nightNowLoop && distToPlayer > sightRadius + 160) {
      for (let pi = 0; pi < PORTS.length; pi++) {
        const p = PORTS[pi];
        if (p.hasLighthouse && p.lighthouseHp > 0 && p.lighthouseX !== undefined && Math.hypot(s.x - p.lighthouseX, s.y - p.lighthouseY) < 1100) {
          litByLighthouse = true; break;
        }
      }
    }
    if (distToPlayer > sightRadius + 160 && !litByLighthouse) continue;
    pushRq(getCameraDepthSortKey(s.x, s.y), 4, s, 0, 0, null);
  }

  const rpMap = window.remotePlayers;
  if (rpMap) {
    for (const rk in rpMap) {
      const rp = rpMap[rk];
      if (rp && Math.hypot(rp.x - player.x, rp.y - player.y) <= sightRadius + 280) {
        pushRq(getCameraDepthSortKey(rp.x, rp.y), 5, rp, 0, 0, null);
      }
    }
  }

  const pFleet = player.fleet || [];
  for (let i = 0; i < pFleet.length; i++) {
    const esc = pFleet[i];
    pushRq(getCameraDepthSortKey(esc.x, esc.y), 6, esc, 0, 0, null);
  }

  if (Array.isArray(game.ownedPorts)) {
    const mooredPool = window._mooredDummyPool1714 || (window._mooredDummyPool1714 = []);
    let mPoolIdx = 0;
    for (let oi = 0; oi < game.ownedPorts.length; oi++) {
      const op = game.ownedPorts[oi];
      if (!op.mooredShips || op.mooredShips.length === 0) continue;
      const bp = BASE_PLOTS.find(b => b.id === op.foundedPlotId);
      if (!bp || Math.hypot(bp.x - player.x, bp.y - player.y) > sightRadius + 450) continue;
      const sAng = bp.seaAngle !== undefined ? bp.seaAngle : 0;
      const sideAng = sAng + Math.PI * 0.5;
      const lim = Math.min(4, op.mooredShips.length);
      for (let idx = 0; idx < lim; idx++) {
        const ms = op.mooredShips[idx];
        const mx = bp.x + Math.cos(sAng) * (135 + (idx % 2) * 42) + Math.cos(sideAng) * (95 + idx * 38);
        const my = bp.y + Math.sin(sAng) * (135 + (idx % 2) * 42) + Math.sin(sideAng) * (95 + idx * 38);
        const dummy = mooredPool[mPoolIdx] || (mooredPool[mPoolIdx] = {});
        mPoolIdx++;
        Object.assign(dummy, ms);
        dummy.x = mx; dummy.y = my; dummy.angle = sAng + Math.PI * 0.5;
        dummy.speed = 0; dummy.sailStage = 0; dummy.combatMode = false; dummy.cannonExtendPct = 0; dummy.faction = 'pirates';
        pushRq(getCameraDepthSortKey(mx, my), 7, dummy, mx, my, ms);
      }
    }
  }

  if (Array.isArray(game.tradeConvoys)) {
    const gTimeNow = (game && game.time) || 0;
    for (let ci = 0; ci < game.tradeConvoys.length; ci++) {
      const cv = game.tradeConvoys[ci];
      if (!cv.ships || cv.ships.length === 0) continue;
      if (Math.hypot(cv.x - player.x, cv.y - player.y) > sightRadius + 380) continue;
      const backAng = cv.angle + Math.PI;
      const perpAng = cv.angle + Math.PI * 0.5;
      for (let idx = 0; idx < cv.ships.length; idx++) {
        const sh = cv.ships[idx];
        const seedPhase = idx * 2.17 + ((cv.id ? cv.id.charCodeAt(cv.id.length - 1) : 3) * 0.37);
        const driftLag = Math.sin(gTimeNow * 0.011 + seedPhase) * 14;
        const driftLat = Math.cos(gTimeNow * 0.014 + seedPhase * 1.3) * (idx === 0 ? 7 : 12);
        const yawWobble = Math.sin(gTimeNow * 0.016 + seedPhase * 0.9) * 0.065;
        const baseLag = idx === 0 ? 0 : (78 * idx + (idx % 2 === 0 ? 18 : 0));
        const baseLat = idx === 0 ? 0 : (idx % 2 === 1 ? 46 : -42);
        const sx = cv.x + Math.cos(backAng) * (baseLag + driftLag) + Math.cos(perpAng) * (baseLat + driftLat);
        const sy = cv.y + Math.sin(backAng) * (baseLag + driftLag) + Math.sin(perpAng) * (baseLat + driftLat);

        sh.x = sx; sh.y = sy;
        sh.angle = cv.angle + yawWobble;
        sh.speed = (cv.speed || 1.4) * (0.96 + 0.06 * Math.sin(gTimeNow * 0.013 + seedPhase));
        sh.sailStage = 2; sh.combatMode = false; sh.cannonExtendPct = 0;
        sh.faction = 'pirates'; sh.isMerchant = true;
        if (!halted && window.updateShipWakeTrail) updateShipWakeTrail(sh, visualSimDtScale);
        drawShipWake25D(ctx, sh, vb, windTime);
        pushRq(getCameraDepthSortKey(sx, sy), 8, sh, idx, 0, cv);
      }
    }
  }

  pushRq(getCameraDepthSortKey(player.x, player.y), 9, player, 0, 0, null);

  if (window.isAwayPartyActive && isAwayPartyActive()) {
    const ap = game.awayParty;
    pushRq(getCameraDepthSortKey(ap.beachX, ap.beachY), 10, ap, 0, 0, null);
    pushRq(getCameraDepthSortKey(ap.x, ap.y) + 4, 11, ap, 0, 0, null);
  }

  for (let i = 1; i < rqCount; i++) {
    const cur = rqPool[i];
    let j = i - 1;
    while (j >= 0 && rqPool[j].depth > cur.depth) {
      rqPool[j + 1] = rqPool[j];
      j--;
    }
    rqPool[j + 1] = cur;
  }

  for (let i = 0; i < rqCount; i++) {
    const it = rqPool[i];
    switch (it.kind) {
      case 1: drawDetailedFlotsam(it.ref, it.a); break;
      case 2: draw25DPowderBarrel(ctx, it.ref.x, it.ref.y); break;
      case 3: draw25DKraken(ctx, it.ref); break;
      case 4: {
        const s = it.ref;
        if (game.playerFocusTarget === s) {
          ctx.strokeStyle = 'rgba(251, 191, 36, 0.75)'; ctx.lineWidth = 1.8;
          ctx.beginPath(); ctx.arc(s.x, s.y, s.width * 0.95, 0, Math.PI * 2); ctx.stroke();
        }
        drawDetailedShip(ctx, s, false, false);
        if (isShipProtectedByBoarding(s)) {
          ctx.save(); applyUprightBillboardTransform(ctx, s.x, s.y, false, s.width * 2.5);
          ctx.fillStyle = '#bae6fd'; ctx.font = "700 12px 'Crimson Pro', Georgia, serif"; ctx.textAlign = 'center';
          ctx.fillText(t('boardingProtected'), 0, 0); ctx.restore();
        }
        break;
      }
      case 5: drawDetailedShip(ctx, it.ref, false, false); break;
      case 6: drawDetailedShip(ctx, it.ref, false, true); break;
      case 7: {
        drawDetailedShip(ctx, it.ref, false, true);
        ctx.save(); applyUprightBillboardTransform(ctx, it.a, it.b, false, (it.c.width || 16) * 2.2);
        ctx.fillStyle = '#fde68a'; ctx.font = "700 10.5px 'Crimson Pro', Georgia, serif"; ctx.textAlign = 'center';
        ctx.fillText(`${it.c.name}`, 0, 0);
        ctx.restore();
        break;
      }
      case 8: {
        const sh = it.ref, cv = it.c;
        drawDetailedShip(ctx, sh, false, true);
        if (it.a === 0) {
          ctx.save(); applyUprightBillboardTransform(ctx, sh.x, sh.y, false, (sh.width || 18) * 2.7);
          ctx.fillStyle = '#fde047'; ctx.font = "700 11.5px 'Crimson Pro', Georgia, serif"; ctx.textAlign = 'center';
          ctx.shadowColor = '#000'; ctx.shadowBlur = 4;
          ctx.fillText(`${cv.name} (${cv.ships.length})`, 0, 0);
          ctx.restore();
        }
        break;
      }
      case 9: {
        drawDetailedShip(ctx, player, true, false);
        if (isShipProtectedByBoarding(player)) {
          ctx.save(); applyUprightBillboardTransform(ctx, player.x, player.y, false, player.width * 2.7);
          ctx.fillStyle = '#38bdf8'; ctx.font = "700 13px 'Crimson Pro', Georgia, serif"; ctx.textAlign = 'center';
          ctx.fillText(t('boardingProtected'), 0, 0); ctx.restore();
        }
        if (player.modeTransitionTimer > 0) {
          const pct = 1 - (player.modeTransitionTimer / Math.max(1, player.modeTransitionMax));
          const bw = 66;
          ctx.save(); applyUprightBillboardTransform(ctx, player.x, player.y, false, player.width * 2.9);
          ctx.fillStyle = 'rgba(0,0,0,0.85)'; ctx.fillRect(-bw / 2, 0, bw, 6);
          ctx.fillStyle = '#f59e0b'; ctx.fillRect(-bw / 2, 0, bw * pct, 6);
          ctx.restore();
        }
        if (player.makeshiftRepairActive) {
          const hFrac = Math.min(1, player.hull / Math.max(1, player.maxHull * 0.25));
          const sFrac = Math.min(1, player.sail / Math.max(1, player.maxSail * 0.25));
          const overallPct = Math.round(((hFrac + sFrac) * 0.5) * 100);
          const bw = 92;
          ctx.save(); applyUprightBillboardTransform(ctx, player.x, player.y, false, player.width * 3.05);
          ctx.fillStyle = 'rgba(6, 12, 20, 0.90)';
          ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = 1.2;
          ctx.beginPath(); ctx.roundRect(-bw * 0.5, -2, bw, 8, 4); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#22c55e';
          ctx.beginPath(); ctx.roundRect(-bw * 0.5 + 1, -1, Math.max(4, (bw - 2) * (overallPct / 100)), 6, 3); ctx.fill();
          ctx.font = "700 11.5px 'Crimson Pro', Georgia, serif"; ctx.textAlign = 'center';
          ctx.shadowColor = 'rgba(0,0,0,0.95)'; ctx.shadowBlur = 3;
          ctx.fillStyle = '#fef08a';
          drawCanvasIconLabel(ctx, t('makeshift.floatLabel', { pct: overallPct }), 0, -7, 12);
          ctx.shadowBlur = 0;
          ctx.restore();
        }
        break;
      }
      case 10: {
        const ap = it.ref;
        ctx.save();
        ctx.translate(ap.beachX, ap.beachY);
        ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 2; ctx.setLineDash([5, 5]);
        ctx.beginPath(); ctx.arc(0, 0, 26, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
        ctx.fillStyle = '#78350f'; ctx.strokeStyle = '#fde68a'; ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.ellipse(0, 0, 13, 6.5, ap.angle || 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        applyUprightBillboardTransform(ctx, 0, 0, false, 18);
        ctx.fillStyle = '#bae6fd'; ctx.font = "700 12px 'Crimson Pro', Georgia, serif"; ctx.textAlign = 'center';
        ctx.shadowColor = '#000'; ctx.shadowBlur = 4;
        drawCanvasIconLabel(ctx, 'Landungsboot [G]', 0, 0, 13);
        ctx.shadowBlur = 0;
        ctx.restore();
        break;
      }
      case 11: drawAwayPartyWorld25D(ctx, it.ref, wb); break;
    }
  }

  // 2.5D-Kanonenkugel-Wasserfontänen, gecullte Projektile & gebatchte Partikel (ohne teures ctx.save/restore pro Partikel!)
  drawWaterSplashes25D(ctx, vb);
  if (window.updateAndDrawCannonSmoke25D) updateAndDrawCannonSmoke25D(ctx, vb, halted ? 0 : visualSimDtScale);
  for (let i = 0; i < bullets.length; i++) {
    const b = bullets[i];
    if (b.x < camLeft - 80 || b.x > camLeft + viewW + 80 || b.y < camTop - 80 || b.y > camTop + viewH + 80) continue;
    drawProjectile(b);
  }

  if (particles.length > 0) {
    ctx.save();
    for (let pass = 0; pass < 2; pass++) {
      const wantGlow = pass === 1;
      ctx.globalCompositeOperation = wantGlow ? 'lighter' : 'source-over';
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        if (!!p.isGlow !== wantGlow) continue;
        if (p.x < camLeft - 50 || p.x > camLeft + viewW + 50 || p.y < camTop - 50 || p.y > camTop + viewH + 50) continue;
        ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  drawProximityShouts(ctx, halted ? 0 : rawDtScale);
  updateAndDrawWorldCombatTexts(ctx, halted, visualSimDtScale);
  drawStormsInWorld(camLeft, camTop, viewW, viewH);

  ctx.restore();

  const isDusk = tod > 0.70 && tod < 0.85, isDawn = tod > 0.18 && tod < 0.30;
  if (isDusk || isDawn) {
    const warmAlpha = isDusk ? Math.sin(((tod - 0.70) / 0.15) * Math.PI) * 0.16 : Math.sin(((tod - 0.18) / 0.12) * Math.PI) * 0.12;
    ctx.fillStyle = isDusk ? `rgba(249, 115, 22, ${warmAlpha})` : `rgba(251, 191, 36, ${warmAlpha})`;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  if (playerInStormNow) {
    ctx.save();
    ctx.strokeStyle = 'rgba(203, 213, 225, 0.26)'; ctx.lineWidth = 1.2;
    const tRain = ((game.time || 0) * 22) % canvas.height;
    for (let rx = -100; rx < canvas.width + 100; rx += 55) {
      const ry = (tRain + rx * 1.7) % canvas.height;
      ctx.beginPath(); ctx.moveTo(rx, ry); ctx.lineTo(rx - 18, ry + 42); ctx.stroke();
    }
    ctx.restore();
  }

  const screenSightR = Math.min(canvas.width, canvas.height) * (0.52 + (mods.sightMult || 0) * 0.25) * (1 - nightDarkness * 0.26);
  const fowGrad = ctx.createRadialGradient(canvas.width * 0.5, canvas.height * 0.5, screenSightR * 0.65, canvas.width * 0.5, canvas.height * 0.5, screenSightR * 1.42);
  fowGrad.addColorStop(0, `rgba(4, 12, 26, ${(nightDarkness * 0.36).toFixed(3)})`);
  fowGrad.addColorStop(1, `rgba(2, 6, 16, ${(0.64 + nightDarkness * 0.26).toFixed(3)})`);
  ctx.fillStyle = fowGrad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  if (window.drawSeaFogOverlay) drawSeaFogOverlay(ctx, canvas);
  if (window.drawSpyglassOverlay) drawSpyglassOverlay(ctx, canvas, mouse);
  drawCompassAndMinimap(ctx, canvas);
}

window.renderBigMap = function() {
  const mc = document.getElementById('bigMapCanvas');
  if (!mc || !window.game || !window.player) return;
  const mctx = mc.getContext('2d');
  const mw = mc.width, mh = mc.height;
  const wb = getActiveWorldBounds();
  const hasMap = canDrawMap();
  const hasNav = hasNavigatorForWaypoints();
  const hasPilot = hasShoalPilotRadar();

  mctx.fillStyle = '#071c2c';
  mctx.fillRect(0, 0, mw, mh);

  mctx.strokeStyle = 'rgba(212, 175, 55, 0.12)'; mctx.lineWidth = 1;
  for (let gx = 0; gx <= mw; gx += mw / 8) { mctx.beginPath(); mctx.moveTo(gx, 0); mctx.lineTo(gx, mh); mctx.stroke(); }
  for (let gy = 0; gy <= mh; gy += mh / 6) { mctx.beginPath(); mctx.moveTo(0, gy); mctx.lineTo(mw, gy); mctx.stroke(); }

  if ((hasNav || hasPilot) && !(game.isMultiplayer && game.mpMode === 'deathmatch') && typeof OCEAN_CURRENTS !== 'undefined') {
    mctx.strokeStyle = 'rgba(56, 189, 248, 0.38)'; mctx.lineWidth = 3; mctx.setLineDash([6, 5]);
    for (const cur of OCEAN_CURRENTS) {
      mctx.beginPath(); mctx.moveTo((cur.x1 / wb.w) * mw, (cur.y1 / wb.h) * mh); mctx.lineTo((cur.x2 / wb.w) * mw, (cur.y2 / wb.h) * mh); mctx.stroke();
    }
    mctx.setLineDash([]);
  }

  for (const land of wb.lands) {
    if (land.isGhostIsle && game.worldMode !== 'mythology') continue;
    mctx.fillStyle = land.isGhostIsle ? '#064e3b' : '#3d6b35';
    mctx.strokeStyle = land.isGhostIsle ? '#34d399' : '#e7c98a';
    mctx.lineWidth = 1.6;
    mctx.beginPath();
    land.pts.forEach((p, idx) => {
      const lx = (p[0] / wb.w) * mw, ly = (p[1] / wb.h) * mh;
      if (idx === 0) mctx.moveTo(lx, ly); else mctx.lineTo(lx, ly);
    });
    mctx.closePath(); mctx.fill(); mctx.stroke();
  }

  if (hasPilot) {
    mctx.fillStyle = 'rgba(251, 191, 36, 0.80)';
    for (const rf of wb.reefs) mctx.fillRect((rf.x / wb.w) * mw - 1.5, (rf.y / wb.h) * mh - 1.5, 3, 3);
  }

  if (!(game.isMultiplayer && game.mpMode === 'deathmatch')) {
    if (typeof BASE_PLOTS !== 'undefined') {
      for (const bp of BASE_PLOTS) {
        const ownObj = window.getOwnedPortByPlotId ? getOwnedPortByPlotId(bp.id) : null;
        if (!ownObj && !(window.isBasePlotVisibleToPlayer && isBasePlotVisibleToPlayer(bp, 1480))) continue;
        const bx = (bp.x / wb.w) * mw, by = (bp.y / wb.h) * mh;
        if (ownObj) {
          mctx.fillStyle = '#a855f7'; mctx.strokeStyle = '#fff'; mctx.lineWidth = 1.5;
          mctx.beginPath(); mctx.arc(bx, by, 4.5, 0, Math.PI * 2); mctx.fill(); mctx.stroke();
          mctx.fillStyle = '#f3e8ff'; mctx.font = "700 12px 'Crimson Pro', Georgia, serif"; mctx.textAlign = 'center';
          drawCanvasIconLabel(mctx, `${ownObj.customBaseName || td(bp, 'name')}`, bx, by - 7, 13);
          if (game.crownSiegeExpedition && game.crownSiegeExpedition.targetPlotId === bp.id) {
            const ce = game.crownSiegeExpedition;
            mctx.strokeStyle = '#ef4444'; mctx.lineWidth = 2;
            mctx.beginPath(); mctx.arc(bx, by, 10 + Math.sin((game.time || 0) * 0.12) * 2.5, 0, Math.PI * 2); mctx.stroke();
            mctx.fillStyle = '#fca5a5'; mctx.font = "700 10.5px 'Crimson Pro', Georgia, serif";
            const hrsLeft = Math.max(1, Math.ceil(((ce.ticksLeft || 0) / TICKS_PER_GAME_DAY) * 24));
            mctx.fillText(ce.phase === 'active' ? t('expedition.mapSiegeTag') : t('expedition.mapWarnTag', { hours: hrsLeft }), bx, by + 15);
          }
        } else {
          mctx.fillStyle = 'rgba(253, 224, 71, 0.92)';
          mctx.beginPath(); mctx.arc(bx, by, 3.4, 0, Math.PI * 2); mctx.fill();
          mctx.fillStyle = '#fde68a'; mctx.font = "700 10.5px 'Crimson Pro', Georgia, serif"; mctx.textAlign = 'center';
          mctx.fillText(`${td(bp, 'name')}`, bx, by - 6);
        }
      }
    }

    if (Array.isArray(game.tradeConvoys)) {
      for (const cv of game.tradeConvoys) {
        const cx = (cv.x / wb.w) * mw, cy = (cv.y / wb.h) * mh;
        mctx.fillStyle = '#fde047'; mctx.strokeStyle = '#111827'; mctx.lineWidth = 1.4;
        mctx.beginPath(); mctx.arc(cx, cy, 3.6, 0, Math.PI * 2); mctx.fill(); mctx.stroke();
        mctx.fillStyle = '#fef08a'; mctx.font = "700 10px 'Crimson Pro', Georgia, serif"; mctx.textAlign = 'center';
        mctx.fillText(`${cv.name}`, cx, cy - 6);
      }
    }

    for (const p of PORTS) {
      const px = (p.x / wb.w) * mw, py = (p.y / wb.h) * mh;
      mctx.fillStyle = FACTIONS[p.faction] ? FACTIONS[p.faction].color : '#fff';
      mctx.strokeStyle = '#fff'; mctx.lineWidth = 1.4;
      mctx.beginPath(); mctx.arc(px, py, 4.0, 0, Math.PI * 2); mctx.fill(); mctx.stroke();
      mctx.fillStyle = '#f8fafc'; mctx.font = "700 10.5px 'Crimson Pro', Georgia, serif"; mctx.textAlign = 'center';
      mctx.fillText(p.name, px, py - 6);
    }

    if (typeof DISCOVERY_WONDERS !== 'undefined' && game.discoveries && game.discoveries.found) {
      for (const dw of DISCOVERY_WONDERS) {
        if (!game.discoveries.found[dw.id]) continue;
        const dx = (dw.x / wb.w) * mw, dy = (dw.y / wb.h) * mh;
        mctx.fillStyle = dw.isPhenomenon ? '#38bdf8' : '#fde047';
        mctx.strokeStyle = '#0f172a'; mctx.lineWidth = 1.2;
        mctx.beginPath(); mctx.arc(dx, dy, 2.8, 0, Math.PI * 2); mctx.fill(); mctx.stroke();
      }
    }

    for (const site of EXPLORATION_SITES) {
      if (site.mapBought && !site.looted) {
        mctx.fillStyle = '#2ecc71'; mctx.font = "700 11.5px 'Crimson Pro', Georgia, serif"; mctx.textAlign = 'center';
        mctx.fillText(`${td(site, 'name')}`, (site.x / wb.w) * mw, (site.y / wb.h) * mh);
      }
    }

    if (!window._fowOffscreenCanvas || window._fowOffscreenCanvas.width !== FOW_COLS || window._fowOffscreenCanvas.height !== FOW_ROWS) {
      const oc = document.createElement('canvas');
      oc.width = FOW_COLS;
      oc.height = FOW_ROWS;
      window._fowOffscreenCanvas = oc;
      window._fowOffscreenCtx = oc.getContext('2d');
      window._fowOffscreenImgData = window._fowOffscreenCtx.createImageData(FOW_COLS, FOW_ROWS);
    }
    const fowAlpha = hasMap ? 184 : 224; // ~0.72 bzw. ~0.88 Alpha
    const pxData = window._fowOffscreenImgData.data;
    const totalCells = FOW_COLS * FOW_ROWS;
    for (let i = 0; i < totalCells; i++) {
      const pOff = i << 2;
      if (fowGrid[i] === 0) {
        pxData[pOff]     = 4;
        pxData[pOff + 1] = 11;
        pxData[pOff + 2] = 20;
        pxData[pOff + 3] = fowAlpha;
      } else {
        pxData[pOff + 3] = 0;
      }
    }
    window._fowOffscreenCtx.putImageData(window._fowOffscreenImgData, 0, 0);
    mctx.save();
    mctx.imageSmoothingEnabled = true;
    mctx.drawImage(window._fowOffscreenCanvas, 0, 0, mw, mh);
    mctx.restore();
  }

  if (game.wololoEnabled && !game.isMultiplayer && typeof WOLOLO_SHRINE !== 'undefined') {
    const wx = (WOLOLO_SHRINE.x / wb.w) * mw, wy = (WOLOLO_SHRINE.y / wb.h) * mh;
    mctx.fillStyle = '#fde047'; mctx.strokeStyle = '#38bdf8'; mctx.lineWidth = 2;
    mctx.beginPath(); mctx.arc(wx, wy, 5.5, 0, Math.PI * 2); mctx.fill(); mctx.stroke();
    mctx.fillStyle = '#fef08a'; mctx.font = "700 12px 'Crimson Pro', Georgia, serif"; mctx.textAlign = 'center';
    drawCanvasIconLabel(mctx, 'Wololo-Arsenal', wx, wy - 9, 13);
  }

  const plX = (player.x / wb.w) * mw, plY = (player.y / wb.h) * mh;
  if (game.customWaypoint && hasNav) {
    const wpX = (game.customWaypoint.x / wb.w) * mw, wpY = (game.customWaypoint.y / wb.h) * mh;
    mctx.strokeStyle = '#fde047'; mctx.setLineDash([4, 4]);
    mctx.beginPath(); mctx.moveTo(plX, plY); mctx.lineTo(wpX, wpY); mctx.stroke();
    mctx.setLineDash([]);
    mctx.fillStyle = '#fde047';
    mctx.beginPath(); mctx.arc(wpX, wpY, 4.5, 0, Math.PI * 2); mctx.fill();
  }

  if (hasMap || (game.isMultiplayer && game.mpMode === 'deathmatch')) {
    mctx.fillStyle = '#fff'; mctx.strokeStyle = '#ffd700'; mctx.lineWidth = 3;
    mctx.beginPath(); mctx.arc(plX, plY, 5.2, 0, Math.PI * 2); mctx.fill(); mctx.stroke();
    if (window.isAwayPartyActive && isAwayPartyActive()) {
      const ax = (game.awayParty.x / wb.w) * mw, ay = (game.awayParty.y / wb.h) * mh;
      mctx.fillStyle = '#4ade80'; mctx.strokeStyle = '#052e16'; mctx.lineWidth = 2;
      mctx.beginPath(); mctx.arc(ax, ay, 4.6, 0, Math.PI * 2); mctx.fill(); mctx.stroke();
      mctx.fillStyle = '#bbf7d0'; mctx.font = "700 10.5px 'Crimson Pro', Georgia, serif"; mctx.textAlign = 'center';
      mctx.fillText('Trupp', ax, ay - 7);
    }
  }

  const hintEl = document.getElementById('mapFooterHint');
  if (hintEl) {
    hintEl.innerHTML = hasNav
      ? `<strong style="color:#2ecc71;"></strong> ${t('waypointClickHint')}`
      : `<strong style="color:#ff7675;"> Kein Navigator an Bord – Zielmarkierungen inaktiv!</strong>`;
  }
};

(function bindBigMapWaypointClicks() {
  const mc = document.getElementById('bigMapCanvas');
  if (!mc || mc._wpBound) return;
  mc._wpBound = true;
  mc.addEventListener('click', e => {
    if (!window.game || !hasNavigatorForWaypoints()) return;
    const rect = mc.getBoundingClientRect();
    const wb = getActiveWorldBounds();
    const wx = ((e.clientX - rect.left) / rect.width) * wb.w;
    const wy = ((e.clientY - rect.top) / rect.height) * wb.h;
    game.customWaypoint = { x: Math.round(wx), y: Math.round(wy) };
    game.mapWaypoint = game.customWaypoint;
    SoundFX.play('card');
    renderBigMap();
  });
  mc.addEventListener('contextmenu', e => {
    e.preventDefault();
    if (!window.game) return;
    game.customWaypoint = null; game.mapWaypoint = null;
    renderBigMap();
  });
})();

// ============================================================================
// 5. SCHNELLES CACHED-HUD & SPIELSCHLEIFE MIT FERNGLAS-ZEITLUPE
// ============================================================================
const _hudTextCache = {};
function setTextCached(id, val) {
  const str = String(val);
  if (_hudTextCache[id] === str) return;
  const el = document.getElementById(id);
  if (!el) return;
  _hudTextCache[id] = str;
  el.textContent = str;
}

window.renderOfficerHudBar = function() {
  if (!game || !player) return;
  const bar = document.getElementById('officerHudBar');
  if (bar) bar.classList.toggle('collapsed', !!window.officerHudCollapsed);
  syncFleetOrdersUI();
  if (document.getElementById('shipInvOverlay') && document.getElementById('shipInvOverlay').classList.contains('active') && window.renderShipInventoryModal) {
    renderShipInventoryModal();
  }
};

window.refreshAllCannonPipCanvases = function() {
  if (!window.paintSingleCannonPipCanvas) return;
  ['portPips', 'stbdPips'].forEach(id => {
    const w = document.getElementById(id);
    if (!w) return;
    for (let i = 0; i < w.children.length; i++) {
      w.children[i]._paintedSig = '';
      paintSingleCannonPipCanvas(w.children[i], w.children[i].className || 'pip stowed');
    }
  });
};

window.rebuildCannonPips = function() {
  if (!player) return;
  const portWrap = document.getElementById('portPips'), stbdWrap = document.getElementById('stbdPips');
  if (!portWrap || !stbdWrap) return;
  portWrap.innerHTML = ''; stbdWrap.innerHTML = '';
  for (let i = 0; i < player.cannonsPerSide; i++) {
    const p1 = document.createElement('canvas'); p1.width = 36; p1.height = 36; p1.className = 'pip ready'; portWrap.appendChild(p1);
    const p2 = document.createElement('canvas'); p2.width = 36; p2.height = 36; p2.className = 'pip ready'; stbdWrap.appendChild(p2);
    if (window.paintSingleCannonPipCanvas) {
      paintSingleCannonPipCanvas(p1, 'pip ready');
      paintSingleCannonPipCanvas(p2, 'pip ready');
    }
  }
  if (window.renderShipStatusPanel9Slice) {
    requestAnimationFrame(() => renderShipStatusPanel9Slice(true));
  }
};

window.updateLiveHUD = function() {
  if (window.syncGlobal1714HudTheme) syncGlobal1714HudTheme();
  if (document.body) {
    const isMpActive = !!(window.game && game.isMultiplayer);
    if (document.body.classList.contains('mp-session-active') !== isMpActive) {
      document.body.classList.toggle('mp-session-active', isMpActive);
    }
  }
  const portWrap = document.getElementById('portPips'), stbdWrap = document.getElementById('stbdPips');
  const portChildren = portWrap ? portWrap.children : [];
  const stbdChildren = stbdWrap ? stbdWrap.children : [];
  const cStats = getPlayerEquippedCannonStats();
  const portManned = Math.min(player.cannonsPerSide, Math.ceil(cStats.mannedCount / 2));
  const stbdManned = Math.min(player.cannonsPerSide, Math.floor(cStats.mannedCount / 2));
  const portEquipped = Math.min(player.cannonsPerSide, Math.ceil(cStats.equippedCount / 2));
  const stbdEquipped = Math.min(player.cannonsPerSide, Math.floor(cStats.equippedCount / 2));
  const portDmgArr = player.portCannonDamage || [], stbdDmgArr = player.stbdCannonDamage || [];

  for (let i = 0; i < player.cannonsPerSide; i++) {
    if (portChildren[i]) {
      const nextCls = i >= portEquipped ? 'pip empty-port'
        : (i >= portManned ? 'pip unmanned'
        : ((portDmgArr[i] || 0) > 0 ? 'pip damaged'
        : (!player.combatMode || player.modeTransitionTimer > 0 ? 'pip stowed'
        : (player.portCannons[i] <= 0 ? 'pip ready' : 'pip loading'))));
      if (portChildren[i].className !== nextCls) {
        portChildren[i].className = nextCls;
        if (window.paintSingleCannonPipCanvas) paintSingleCannonPipCanvas(portChildren[i], nextCls);
      } else if (window.paintSingleCannonPipCanvas && !portChildren[i]._paintedSig) {
        paintSingleCannonPipCanvas(portChildren[i], nextCls);
      }
    }
    if (stbdChildren[i]) {
      const nextCls = i >= stbdEquipped ? 'pip empty-port'
        : (i >= stbdManned ? 'pip unmanned'
        : ((stbdDmgArr[i] || 0) > 0 ? 'pip damaged'
        : (!player.combatMode || player.modeTransitionTimer > 0 ? 'pip stowed'
        : (player.stbdCannons[i] <= 0 ? 'pip ready' : 'pip loading'))));
      if (stbdChildren[i].className !== nextCls) {
        stbdChildren[i].className = nextCls;
        if (window.paintSingleCannonPipCanvas) paintSingleCannonPipCanvas(stbdChildren[i], nextCls);
      } else if (window.paintSingleCannonPipCanvas && !stbdChildren[i]._paintedSig) {
        paintSingleCannonPipCanvas(stbdChildren[i], nextCls);
      }
    }
  }

  const stageNames = ['Geankert', 'Viertel', 'Halbe Fahrt', 'Vollzeug'];
  if (window.isAwayPartyActive && isAwayPartyActive()) {
    setTextCached('sailStageText', `Landtrupp (${game.awayParty.size})`);
    setTextCached('knotsText', `Wache: ${game.awayParty.anchorWatch}`);
  } else {
    setTextCached('sailStageText', stageNames[player.sailSetting]);
    setTextCached('knotsText', `${(player.speed * 4.8).toFixed(1)} kn`);
  }

  const hasClockIconEl = !!document.getElementById('clockIcon');
  if (hasClockIconEl) {
    setTextCached('clockIcon', isNightTime() ? tr('Nacht', 'Night') : tr('Tag', 'Day'));
    setTextCached('clockText', formatClockFromTimeOfDay(game.timeOfDay));
  } else {
    setTextCached('clockText', `${isNightTime() ? tr('Nacht', 'Night') : tr('Tag', 'Day')} ${formatClockFromTimeOfDay(game.timeOfDay)}`);
  }

  const curVec = getOceanCurrentVectorAt(player.x, player.y);
  let region = (game.fogIntensity || 0) >= 0.35 ? 'Seenebel' : (curVec.active ? 'Strömung' : 'Offene See');
  Object.values(FACTIONS).forEach(fac => {
    if (Math.hypot(player.x - fac.territoryCenter.x, player.y - fac.territoryCenter.y) < fac.territoryCenter.r) region = td(fac, 'short');
  });
  setTextCached('regionText', region);

  const firePill = document.getElementById('firePill');
  if (firePill) {
    if (player.ghostFire > 0) {
      if (firePill.style.display !== 'inline-block') firePill.style.display = 'inline-block';
      setTextCached('firePill', t('ghostFireWarn'));
      firePill.classList.add('warn');
    } else if (player.onFire > 0) {
      if (firePill.style.display !== 'inline-block') firePill.style.display = 'inline-block';
      const fStg = window.getShipFireStage ? getShipFireStage(player) : 1;
      const stgLbl = fStg >= 3 ? 'GROSSBRAND (3/3) [X]!' : (fStg === 2 ? 'DECKBRAND (2/3) [X]!' : 'Schwelbrand (1/3) [X]');
      setTextCached('firePill', stgLbl);
      firePill.classList.add('warn');
    } else if (firePill.style.display !== 'none') {
      firePill.style.display = 'none';
    }
  }

  const btn4 = document.getElementById('skillBtn4');
  if (btn4) {
    if (!hasOfficerRole('gunner')) { btn4.disabled = true; setTextCached('skillSub4', tr('Gesperrt', 'Locked')); setTextCached('skillTitle4', '[4] Salve'); }
    else if (player.skillCooldowns.salvo > 0) { const s4 = `${Math.ceil(player.skillCooldowns.salvo / 60)}s`; btn4.disabled = true; setTextCached('skillSub4', s4); setTextCached('skillTitle4', `[4] ${s4}`); }
    else { btn4.disabled = false; setTextCached('skillSub4', tr('Bereit', 'Ready')); setTextCached('skillTitle4', '[4] Salve'); }
  }

  const btn5 = document.getElementById('skillBtn5');
  if (btn5) {
    const hasRepOff = hasOfficerRole('carpenter') || hasOfficerRole('shipwright');
    const canOffRep = hasRepOff && ((player.hull < player.maxHull && (player.cargo.timber || 0) >= 1) || (player.sail < player.maxSail && (player.cargo.canvas || 0) >= 1));
    const canJury   = window.canUseMakeshiftSeaRepair ? canUseMakeshiftSeaRepair() : ((player.hull < player.maxHull * 0.25) || (player.sail < player.maxSail * 0.25));

    if (player.makeshiftRepairActive) {
      btn5.disabled = false;
      btn5.classList.add('active');
      setTextCached('skillTitle5', t('makeshift.btnCancel'));
      setTextCached('skillSub5', t('makeshift.btnSubActive'));
    } else {
      btn5.classList.remove('active');
      if (canOffRep && player.skillCooldowns.repair <= 0) {
        btn5.disabled = false;
        setTextCached('skillTitle5', t('hud.repair'));
        setTextCached('skillSub5', tr('Bereit', 'Ready'));
      } else if (canJury) {
        btn5.disabled = false;
        setTextCached('skillTitle5', t('makeshift.btnStart'));
        setTextCached('skillSub5', t('makeshift.btnSubReady'));
      } else if (hasRepOff && player.skillCooldowns.repair > 0) {
        const s5 = `${Math.ceil(player.skillCooldowns.repair / 60)}s`;
        btn5.disabled = true;
        setTextCached('skillTitle5', `[5] ${s5}`);
        setTextCached('skillSub5', s5);
      } else if (hasRepOff) {
        btn5.disabled = true;
        setTextCached('skillTitle5', t('hud.repair'));
        setTextCached('skillSub5', (player.hull >= player.maxHull && player.sail >= player.maxSail) ? '100%' : tr('Kein Mat.', 'No Mat.'));
      } else {
        btn5.disabled = true;
        setTextCached('skillTitle5', t('makeshift.btnStart'));
        setTextCached('skillSub5', t('makeshift.btnSubCapped'));
      }
    }
  }

  const eqBtn = document.getElementById('equipBtnR');
  if (eqBtn) {
    if (!player.specialEquipment) {
      eqBtn.disabled = true; setTextCached('equipTitleR', '[R] —'); setTextCached('equipSubR', '—');
    } else {
      const eqObj = SPECIAL_SHIP_EQUIPMENT.find(e => e.id === player.specialEquipment);
      const shortNm = eqObj ? td(eqObj, 'name').slice(0, 12) : 'Equip';
      if (player.specialEquipCooldown > 0) {
        const sr = `${Math.ceil(player.specialEquipCooldown / 60)}s`;
        eqBtn.disabled = true; setTextCached('equipTitleR', `[R] ${sr}`); setTextCached('equipSubR', sr);
      } else {
        eqBtn.disabled = false; setTextCached('equipTitleR', `[R] ${shortNm}`); setTextCached('equipSubR', tr('Bereit', 'Ready'));
      }
    }
  }
};

window.updateHUD = function() {
  if (!game || !player) return;
  if (window.syncGlobal1714HudTheme) syncGlobal1714HudTheme();
  recalcPlayerDerivedStats();

  const muteBtn = document.getElementById('muteBtnHud');
  if (muteBtn) setTextCached('muteBtnHud', SoundFX.muted ? tr('Ton Aus', 'Muted') : tr('Ton An', 'Audio'));

  document.getElementById('hullBar').style.width = Math.max(0, (player.hull / player.maxHull) * 100) + '%';
  setTextCached('hullText', `${Math.ceil(player.hull)}/${player.maxHull}`);
  const sailPct = Math.round((player.sail / player.maxSail) * 100);
  document.getElementById('sailBar').style.width = Math.max(0, sailPct) + '%';
  setTextCached('sailText', `${sailPct}%`);
  document.getElementById('crewBar').style.width = Math.max(0, (player.crew / player.maxCrew) * 100) + '%';
  setTextCached('crewText', `${Math.ceil(player.crew)}/${player.maxCrew}`);
  const moralePct = Math.round(player.morale);
  document.getElementById('moraleBar').style.width = Math.max(0, moralePct) + '%';
  setTextCached('moraleText', `${moralePct}%`);

  const foodVal = Math.floor(player.cargo.food || 0);
  const rumVal = Math.floor(player.cargo.rum || 0);
  const medVal = Math.floor(player.cargo.medicine || 0);
  const timberVal = Math.floor(player.cargo.timber || 0);
  const canvasVal = Math.floor(player.cargo.canvas || 0);
  const woundedVal = Math.floor(player.woundedCrew || 0);
  const cStats = getPlayerEquippedCannonStats();

  setTextCached('foodText', foodVal);
  setTextCached('rumText', rumVal);
  setTextCached('medText', medVal);
  setTextCached('timberText', timberVal);
  setTextCached('canvasText', canvasVal);

  document.getElementById('foodPill').classList.toggle('warn', foodVal <= 2);
  document.getElementById('rumPill').classList.toggle('warn', rumVal <= 2);

  const cPill = document.getElementById('cannonSupplyPill');
  if (cPill) {
    setTextCached('cannonSupplyText', `${cStats.mannedCount}/${cStats.totalSlots}`);
    cPill.classList.toggle('warn', cStats.mannedCount < cStats.equippedCount || cStats.equippedCount < cStats.totalSlots);
  }

  const wPill = document.getElementById('woundedPill');
  if (wPill) {
    if (woundedVal > 0) { wPill.style.display = 'inline-block'; wPill.classList.add('warn'); setTextCached('woundedText', woundedVal); }
    else wPill.style.display = 'none';
  }
  const disPill = document.getElementById('diseasePill');
  if (disPill) {
    if (player.disease) { disPill.style.display = 'inline-block'; disPill.classList.add('warn'); setTextCached('diseaseText', td(DISEASES[player.disease], 'name')); }
    else disPill.style.display = 'none';
  }

  const mods = getOfficerModifiers();
  const ratObj = (window.RATION_LEVELS && RATION_LEVELS[player.rationLevel]) || { foodMult: 1.0 };
  const foodNeed = Math.max(0.10, Math.max(0.25, player.crew / 68) * 0.42 * ratObj.foodMult * Math.max(0.3, 1.0 + (mods.foodConsumptionMult || 0)));
  setTextCached('supplyDaysText', `~${Math.floor((player.cargo.food || 0) / foodNeed)}T`);

  setTextCached('goldText', game.gold);
  setTextCached('cargoText', `${Math.ceil(getCargoTotal())}/${getMaxCargo()}`);
  setTextCached('fleetCountText', `${1 + (player.fleet || []).length}/3`);

  const invBtn = document.getElementById('shipInvBtnHud');
  const _cabCnt = window.getFlagshipCabinOfficers ? getFlagshipCabinOfficers().length : player.officers.length;
  const _cabMax = window.getEffectiveFlagshipMaxOfficers ? getEffectiveFlagshipMaxOfficers(player) : (window.MAX_FLAGSHIP_OFFICERS || 4);
  if (invBtn) setTextCached('shipInvBtnHud', `${tr('Schiff', 'Ship')} ${_cabCnt}/${_cabMax} (I)`);

  const repHudEl = document.getElementById('repPersonalHud');
  if (repHudEl) {
    const rTier = getPlayerReputationTier(game.reputation || 0);
    repHudEl.style.color = rTier.color;
    setTextCached('repPersonalHud', `${tr('Ruf', 'Rep')} ${game.reputation || 0}`);
    repHudEl.title = rTier.label;
  }

  const ptsAvail = (game.captain.skillPoints || 0) + (game.captain.perkPoints || 0);
  setTextCached('capBtnHud', `Lv.${game.captain.level} ${ptsAvail > 0 ? '(+' + ptsAvail + ')' : '(K)'}`);

  const repEl = document.getElementById('repList');
  if (repEl) {
    repEl.innerHTML = '';
    Object.values(FACTIONS).forEach(fac => {
      const val = game.rep[fac.id] || 0;
      const isSworn = game.allegiance === fac.id;
      const statusColor = val < -20 ? '#ff7675' : (val > 25 ? '#2ecc71' : '#cbd5e1');
      const div = document.createElement('div');
      div.className = 'rep-item';
      div.innerHTML = `<span style="color:${fac.color};">${isSworn ? '' : ''}${td(fac, 'short')}:</span> <span style="color:${statusColor};">${val > 0 ? '+' + val : val}</span>`;
      repEl.appendChild(div);
    });
  }

  const msEl = document.getElementById('activeMissionHud');
  if (msEl) {
    const wages = getDailyWageBreakdown();
    if (game.activePassenger) msEl.textContent = `${game.activePassenger.name} -> ${game.activePassenger.destPortName}`;
    else if (game.activeMission) msEl.textContent = `${game.activeMission.title} (${game.activeMission.rewardGold})`;
    else msEl.textContent = `${game.isMultiplayer ? 'MP' : (game.allegiance ? '' + td(FACTIONS[game.allegiance], 'short') : '1714')} | -${wages.total}/T`;
  }
  syncFleetOrdersUI();
};

window.toggleWorldMap = function() {
  const overlay = document.getElementById('mapOverlay');
  if (!overlay) return;
  if (overlay.classList.contains('active')) {
    overlay.classList.remove('active');
    if (window.syncSingleplayerPauseState) syncSingleplayerPauseState();
    return;
  }
  if (!window.canDrawMap || !canDrawMap()) {
    if (window.SoundFX) SoundFX.play('hit');
    logEvent('Keine Seekarte verfügbar! Du benötigst einen Navigator/Kartographen an Bord oder die Kapitäns-Fähigkeit „Geborener Kartograph“.');
    return;
  }
  overlay.classList.add('active');
  if (window.syncSingleplayerPauseState) syncSingleplayerPauseState();
  renderBigMap();
};

let lastLoopTimestamp = performance.now();
let timeAccumulator = 0;
const FIXED_STEP_MS = 1000 / 60;
const _perfStats = { fps: 60, frameCount: 0, lastSecNow: performance.now(), simMs: 0, renderMs: 0 };

window.addEventListener('keydown', ev => {
  if (ev.key === 'F3') {
    ev.preventDefault();
    if (window.togglePerfHudOverlay) togglePerfHudOverlay();
  }
});

function loop(now) {
  const elapsedMs = Math.min(100, Math.max(0, now - lastLoopTimestamp));
  lastLoopTimestamp = now;

  const rawDtScale = elapsedMs / FIXED_STEP_MS;
  let visualSimDtScale = 0;

  if (game && !isSimulationHalted()) {
    const timeScale = window.getSpyglassTimeScale ? getSpyglassTimeScale() : 1.0;
    visualSimDtScale = rawDtScale * timeScale;

    // Fernglas genau einmal pro Frame mit ungedrosseltem 60Hz-dtScale aktualisieren!
    if (window.updateSpyglassSimulation && player) {
      updateSpyglassSimulation(canvas, mouse, rawDtScale);
    }

    timeAccumulator += elapsedMs * timeScale;
    let maxSubSteps = 4;
    const tSim0 = performance.now();
    while (timeAccumulator >= FIXED_STEP_MS && maxSubSteps > 0) {
      stepFixedSimulation();
      timeAccumulator -= FIXED_STEP_MS;
      maxSubSteps--;
    }
    _perfStats.simMs = _perfStats.simMs * 0.85 + (performance.now() - tSim0) * 0.15;

    if (timeScale < 0.99 && window.spyglassState && spyglassState.active && player) {
      const camLerp = 1 - Math.pow(1 - 0.16, rawDtScale);
      camera.zoom += ((camera.targetZoom || 1.0) - (camera.zoom || 1.0)) * camLerp;
      camera.pitch += ((camera.targetPitch || 0.62) - (camera.pitch || 0.62)) * camLerp;
      camera.orbitOffset += ((camera.targetOrbitOffset || 0) - (camera.orbitOffset || 0)) * camLerp;
      const refX = (window.isAwayPartyActive && isAwayPartyActive()) ? game.awayParty.x : player.x;
      const refY = (window.isAwayPartyActive && isAwayPartyActive()) ? game.awayParty.y : player.y;
      camera.x += ((refX + (spyglassState.lookOffsetX || 0)) - camera.x) * camLerp;
      camera.y += ((refY + (spyglassState.lookOffsetY || 0)) - camera.y) * camLerp;
    }
  } else {
    timeAccumulator = 0;
    const tickHideoutFn = window.updateHideoutConstructionTimers || window.updateHideoutConstruction;
    if (game && !game.isGameOver && document.getElementById('hideoutOverlay').classList.contains('active') && tickHideoutFn) {
      tickHideoutFn(elapsedMs / 1000);
    }
  }

  if (window.AmbientSeaAudio && game && player) {
    AmbientSeaAudio.update(
      rawDtScale,
      !document.getElementById('mainMenuOverlay').classList.contains('hidden'),
      player.speed || 0,
      player.sailSetting || 0,
      wind ? wind.speed : 1,
      playerInStormNow,
      window.playerWhirlpoolProximity || 0
    );
  }

  const tRen0 = performance.now();
  draw(visualSimDtScale, rawDtScale);
  _perfStats.renderMs = _perfStats.renderMs * 0.85 + (performance.now() - tRen0) * 0.15;

  _perfStats.frameCount++;
  if (now - _perfStats.lastSecNow >= 500) {
    _perfStats.fps = Math.round((_perfStats.frameCount * 1000) / Math.max(1, now - _perfStats.lastSecNow));
    _perfStats.frameCount = 0;
    _perfStats.lastSecNow = now;
  }
  if (window.showPerfHudOverlay && canvas && ctx) {
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = 'rgba(10, 14, 20, 0.84)';
    ctx.strokeStyle = '#c59b38';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(12, canvas.height - 34, 290, 24, 5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = _perfStats.fps >= 52 ? '#4ade80' : (_perfStats.fps >= 35 ? '#fde047' : '#f87171');
    ctx.font = 'bold 11.5px monospace';
    ctx.textAlign = 'left';
    ctx.fillText(`FPS: ${_perfStats.fps} | Sim: ${_perfStats.simMs.toFixed(1)}ms | Render: ${_perfStats.renderMs.toFixed(1)}ms`, 20, canvas.height - 18);
    ctx.restore();
  }
  requestAnimationFrame(loop);
}

initNewGameFromCreation(creationState, false, null);
openMainMenu();
requestAnimationFrame(loop);