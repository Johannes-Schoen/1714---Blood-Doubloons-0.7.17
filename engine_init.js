// ============================================================================
// engine_init.js - Teil 1 der Engine (v4.2):
//   - Großer Schiffs-Zoom (bis 3.25×), Fernglas-Fokus & 360°-MMB-Kamera [O]
//   - UI_ICON_SHEET & drawCanvasIconLabel (aus v4 übernommen)
//   - Exakte v4-Inselgeometrie (14 S-Kurven-Ringe, Wälder) & Küsten-Einrasten
//     aller Häfen, Fischerdörfer, Leuchttürme & Kolonie-Bauplätze!
//   - Crew-Effektivität, Kaliber-Reichweite, Seenebel-Init & Spielstart
// ============================================================================

const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

function resizeCanvas() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
}
window.addEventListener('resize', resizeCanvas);
resizeCanvas();
canvas.addEventListener('contextmenu', e => e.preventDefault());

const keys = {};
const mouse = {
  x: window.innerWidth / 2,
  y: window.innerHeight / 2,
  left: false,
  right: false,
  middle: false,
  lastMidX: 0,
  lastMidY: 0
};

window.game = null;
window.player = null;
window.camera = {
  x: 11600, y: 4720,
  zoom: 1.0, targetZoom: 1.0,
  pitch: 0.62, targetPitch: 0.62,
  orbitOffset: 0, targetOrbitOffset: 0,
  viewPreset: 0,
  shake: 0
};
window.wind = null;
window.ships = [];
window.remotePlayers = {};
window.seaMonsters = [];
window.bullets = [];
window.floatingBarrels = [];
window.flotsam = [];
window.particles = [];
window.wakes = [];
window.windStreaks = [];
window.storms = [];
window.whirlpools = [];
window.sinkingWrecks = [];
window.worldCombatTexts = [];
window.currentPort = null;
window.currentVillage = null;
window.currentTalkTarget = null;
window.currentBasePlot = null;
window.currentPortTab = 'overview';
window.officerHudCollapsed = true;
let chatterTimeout = null;
let playerInStormNow = false;
window.playerWhirlpoolProximity = 0;

// ============================================================================
// 1. 2.5D-KAMERA & GROSSER SCHIFFS-ZOOM (0.45× bis 3.25× + Fernglas 3.60×)
// ============================================================================
window.ensureFreeCameraState = function() {
  if (!window.camera) return;
  if (!Number.isFinite(camera.pitch)) camera.pitch = 0.62;
  if (!Number.isFinite(camera.targetPitch)) camera.targetPitch = camera.pitch;
  if (!Number.isFinite(camera.orbitOffset)) camera.orbitOffset = 0;
  if (!Number.isFinite(camera.targetOrbitOffset)) camera.targetOrbitOffset = camera.orbitOffset;
  if (camera.viewPreset === undefined) camera.viewPreset = 0;
};

window.syncCameraHudButton = function() {
  const btn = document.getElementById('camModeBtnHud');
  if (!btn || !window.camera) return;
  ensureFreeCameraState();
  const deg = Math.round(((camera.targetOrbitOffset || 0) * 180) / Math.PI);
  btn.textContent = deg === 0 ? 'Sicht (O)' : `${((deg % 360) + 360) % 360}° (O)`;
};

window.toggleCameraViewMode = function() {
  if (!window.camera) return;
  ensureFreeCameraState();
  if (Math.abs(camera.targetOrbitOffset) > 0.08) {
    camera.targetOrbitOffset = 0;
    camera.targetPitch = 0.62;
    camera.viewPreset = 0;
  } else {
    camera.viewPreset = ((camera.viewPreset || 0) + 1) % 3;
    if (camera.viewPreset === 0) camera.targetPitch = 0.62;
    else if (camera.viewPreset === 1) camera.targetPitch = 0.53;
    else camera.targetPitch = 0.78;
  }
  syncCameraHudButton();
};

window.adjustZoom = function(delta) {
  if (!window.camera) return;
  if (window.spyglassState && spyglassState.active) {
    spyglassState.magZoom = Math.max(1.80, Math.min(5.20, (spyglassState.magZoom || 2.85) + delta * 1.65));
    camera.targetZoom = spyglassState.magZoom;
    return;
  }
  const stepScale = (camera.targetZoom || 1.0) >= 1.6 ? 1.35 : 1.0;
  camera.targetZoom = Math.max(0.45, Math.min(3.25, (camera.targetZoom || 1.0) + delta * stepScale));
};

canvas.addEventListener('wheel', e => {
  e.preventDefault();
  adjustZoom(e.deltaY < 0 ? 0.12 : -0.12);
}, { passive: false });

canvas.addEventListener('mousedown', e => {
  if (e.button === 1) {
    e.preventDefault();
    mouse.middle = true;
    mouse.lastMidX = e.clientX;
    mouse.lastMidY = e.clientY;
  }
});

window.addEventListener('mouseup', e => {
  if (e.button === 1) mouse.middle = false;
});

window.addEventListener('mousemove', e => {
  if (mouse.middle && window.camera && (!window.isAnyModalOverlayOpen || !isAnyModalOverlayOpen())) {
    ensureFreeCameraState();
    const dx = e.clientX - mouse.lastMidX;
    const dy = e.clientY - mouse.lastMidY;
    mouse.lastMidX = e.clientX;
    mouse.lastMidY = e.clientY;
    camera.targetOrbitOffset += dx * 0.0065;
    camera.targetPitch = Math.max(0.52, Math.min(0.86, camera.targetPitch + dy * 0.0022));
    syncCameraHudButton();
  }
});

window.triggerWorldScreenShake = function(amount = 5) {
  if (!window.camera) return;
  let dmgMult = 1.0;
  if (window.player && player.maxHull > 0) {
    const damageRatio = Math.max(0, Math.min(1, 1 - (player.hull / player.maxHull)));
    dmgMult = 1.0 + damageRatio * 1.75;
  }
  camera.shake = Math.min(28, Math.max(camera.shake || 0, amount * dmgMult));
};

window.toggleOfficerHudCollapse = function() {
  window.officerHudCollapsed = !window.officerHudCollapsed;
};

// ============================================================================
// 2. REINE 1714-TYPOGRAFIE OHNE TEXT-ICONS / EMOJIS (v0.7.17)
// ============================================================================
window.UI_ICON_SHEET = { canvas: null, loaded: false, cols: 8, rows: 8, cellW: 64, cellH: 64, emojiMap: {} };
window.upgradeDomEmojisToGeneratedIcons = function() {};

window.drawCanvasIconLabel = function(c, rawText, x, y, _unusedPx = 15, maxWidth = null) {
  const str = String(rawText || '').trim();
  if (!str) return;
  if (maxWidth) c.fillText(str, x, y, maxWidth);
  else c.fillText(str, x, y);
};

// ============================================================================
// 3. EXAKTE V4-INSELGEOMETRIE (14 S-KURVEN-RINGE) & KÜSTEN-EINRASTEN ALLER HÄFEN!
// ============================================================================
window.getActiveWorldBounds = function() {
  const isDm = !!(window.game && game.isMultiplayer && game.mpMode === 'deathmatch');
  return isDm
    ? { w: DM_WORLD_W, h: DM_WORLD_H, lands: DM_ARENA_ISLANDS, reefs: DM_ARENA_REEFS }
    : { w: WORLD_W, h: WORLD_H, lands: LANDMASSES, reefs: CORAL_REEFS };
};

window.getActiveLandmasses = function() { return getActiveWorldBounds().lands; };
window.getActiveCoralReefs = function() { return getActiveWorldBounds().reefs; };
window.getActivePorts = function() {
  return (window.game && game.isMultiplayer && game.mpMode === 'deathmatch') ? [PORTS[0]] : PORTS;
};

window.getOceanCurrentVectorAt = function(x, y) {
  if (window.game && game.isMultiplayer && game.mpMode === 'deathmatch') return { vx: 0, vy: 0, active: false };
  if (typeof OCEAN_CURRENTS === 'undefined') return { vx: 0, vy: 0, active: false };
  for (const cur of OCEAN_CURRENTS) {
    const dx = cur.x2 - cur.x1, dy = cur.y2 - cur.y1;
    const lenSq = dx * dx + dy * dy || 1;
    const tProj = Math.max(0, Math.min(1, ((x - cur.x1) * dx + (y - cur.y1) * dy) / lenSq));
    const cx = cur.x1 + tProj * dx, cy = cur.y1 + tProj * dy;
    const d = Math.hypot(x - cx, y - cy);
    const halfW = (cur.width || 1200) * 0.5;
    if (d < halfW) {
      const strength = (1 - (d / halfW) * 0.65) * (cur.speed || 0.5);
      const len = Math.sqrt(lenSq) || 1;
      return { vx: (dx / len) * strength, vy: (dy / len) * strength, active: true, current: cur };
    }
  }
  return { vx: 0, vy: 0, active: false };
};

function computeSignedPolyArea(pts) {
  let area = 0;
  for (let i = 0; i < pts.length; i++) {
    const p0 = pts[i], p1 = pts[(i + 1) % pts.length];
    area += (p0[0] * p1[1] - p1[0] * p0[1]);
  }
  return area * 0.5;
}

const NUM_SMOOTH_CONTOURS = 14;

window.buildOrganicLandmass = function(land, idx, worldW = WORLD_W, worldH = WORLD_H) {
  if (land.renderPts) return;
  let seed = (idx + 1) * 9173;
  function seededRand() {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  }

  let pts = land.pts.map(p => [p[0], p[1]]);
  for (let pass = 0; pass < 2; pass++) {
    const next = [];
    const jitterAmp = pass === 0 ? 95 : 36;
    for (let i = 0; i < pts.length; i++) {
      const p0 = pts[i], p1 = pts[(i + 1) % pts.length];
      const dx = p1[0] - p0[0], dy = p1[1] - p0[1];
      const segLen = Math.hypot(dx, dy);
      const onBorder = (p0[0] <= 20 || p0[0] >= worldW - 20 || p0[1] <= 20 || p0[1] >= worldH - 20) &&
                       (p1[0] <= 20 || p1[0] >= worldW - 20 || p1[1] <= 20 || p1[1] >= worldH - 20);
      const nx = segLen > 0 ? -dy / segLen : 0, ny = segLen > 0 ? dx / segLen : 0;
      const j1 = onBorder ? 0 : (seededRand() - 0.5) * Math.min(jitterAmp, segLen * 0.18);
      const j2 = onBorder ? 0 : (seededRand() - 0.5) * Math.min(jitterAmp, segLen * 0.18);
      next.push([p0[0] * 0.75 + p1[0] * 0.25 + nx * j1, p0[1] * 0.75 + p1[1] * 0.25 + ny * j1]);
      next.push([p0[0] * 0.25 + p1[0] * 0.75 + nx * j2, p0[1] * 0.25 + p1[1] * 0.75 + ny * j2]);
    }
    pts = next;
  }

  land.renderPts = pts;
  land.pts = pts;
  land.windingSign = computeSignedPolyArea(pts) >= 0 ? 1 : -1;

  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  pts.forEach(p => {
    if (p[0] < minX) minX = p[0]; if (p[0] > maxX) maxX = p[0];
    if (p[1] < minY) minY = p[1]; if (p[1] > maxY) maxY = p[1];
  });
  land.bbox = { minX: minX - 280, maxX: maxX + 280, minY: minY - 280, maxY: maxY + 280 };
  land.cx = (minX + maxX) / 2;
  land.cy = (minY + maxY) / 2;

  land.collisionPts = pts.map(p => {
    const dx = p[0] - land.cx, dy = p[1] - land.cy;
    const len = Math.max(1, Math.hypot(dx, dy));
    const onBorder = (p[0] <= 20 || p[0] >= worldW - 20 || p[1] <= 20 || p[1] >= worldH - 20);
    const pad = onBorder ? 0 : 44;
    return [p[0] + (dx / len) * pad, p[1] + (dy / len) * pad];
  });

  land.shoalPts = pts.map(p => {
    const dx = p[0] - land.cx, dy = p[1] - land.cy;
    const len = Math.max(1, Math.hypot(dx, dy));
    const onBorder = (p[0] <= 20 || p[0] >= worldW - 20 || p[1] <= 20 || p[1] >= worldH - 20);
    const pad = onBorder ? 0 : 98;
    return [p[0] + (dx / len) * pad, p[1] + (dy / len) * pad];
  });

  land.contourRings = [];
  for (let k = 0; k < NUM_SMOOTH_CONTOURS; k++) {
    const frac = (k + 1) / NUM_SMOOTH_CONTOURS;
    const smoothS = frac * frac * (3 - 2 * frac);
    const zVal = smoothS * 50;
    const baseScale = 0.94 - frac * 0.56;

    const ringPts = pts.map((p, i) => {
      const onBorder = (p[0] <= 22 || p[0] >= worldW - 22 || p[1] <= 22 || p[1] >= worldH - 22);
      if (onBorder) return [p[0], p[1]];
      const ridgeWobble = 1.0 + 0.045 * Math.sin(i * 1.7 + idx) * Math.sin(frac * Math.PI) + 0.025 * Math.cos(i * 2.7 - idx);
      const sc = Math.max(0.22, Math.min(0.97, baseScale * ridgeWobble));
      return [land.cx + (p[0] - land.cx) * sc, land.cy + (p[1] - land.cy) * sc];
    });
    land.contourRings.push({ frac, z: zVal, pts: ringPts });
  }

  land.terrace1Pts = land.contourRings[2].pts;
  land.innerPts    = land.contourRings[7].pts;
  land.highlandPts = land.contourRings[12].pts;

  land.trees = []; land.hills = []; land.rocks = []; land.huts = []; land.forestZones = [];
  if (!land.isGhostIsle) {
    const spanW = Math.max(80, maxX - minX);
    const spanH = Math.max(80, maxY - minY);
    const areaApprox = spanW * spanH;

    // 1. Organische Regenwald-Massive & Savannen-Gürtel aus zusammenhängenden Waldkernen erzeugen
    //    (statt losem Konfetti: überlappende Kronendächer mit dunklem Waldboden & natürlichen Lichtungen dazwischen!)
    const massifCount = Math.min(46, Math.max(4, Math.floor(areaApprox / 155000)));
    const coreRainKeys = ['rain_mahogany', 'rain_ceiba', 'rain_hillside', 'rain_highland'];
    const edgeVegKeys  = ['rain_hillside', 'palm_oasis', 'bush_hibiscus', 'bamboo_royals', 'savanna_acacia'];

    for (let m = 0; m < massifCount * 3 && land.forestZones.length < massifCount; m++) {
      const cx = minX + 55 + seededRand() * Math.max(20, spanW - 110);
      const cy = minY + 55 + seededRand() * Math.max(20, spanH - 110);
      if (!pointInPolygon(cx, cy, land.contourRings[1].pts)) continue;

      const inHighland = pointInPolygon(cx, cy, land.highlandPts);
      const inDeep     = pointInPolygon(cx, cy, land.innerPts);
      const zoneRadius = (inDeep ? 135 : 95) + seededRand() * (inDeep ? 125 : 75);
      const isSavannaPatch = !inHighland && seededRand() < 0.18;

      land.forestZones.push({
        x: cx, y: cy,
        rx: zoneRadius * (0.85 + seededRand() * 0.45),
        ry: zoneRadius * (0.78 + seededRand() * 0.42),
        rot: seededRand() * Math.PI,
        isSavanna: isSavannaPatch
      });

      if (inHighland && seededRand() < 0.34) {
        land.hills.push({ x: cx, y: cy, r: 36 + seededRand() * 48, hasPeak: seededRand() < 0.45 });
      }

      // Mächtiges Zentrum des Waldmassivs (große überlappende Urwald-Kuppeln!)
      const clumpCount = isSavannaPatch
        ? (2 + Math.floor(seededRand() * 3))
        : (inDeep ? (6 + Math.floor(seededRand() * 6)) : (4 + Math.floor(seededRand() * 4)));

      for (let k = 0; k < clumpCount; k++) {
        const ringT = k === 0 ? 0 : Math.pow(seededRand(), 0.68);
        const ang = (k / Math.max(1, clumpCount)) * Math.PI * 2 + seededRand() * 0.85;
        const ox = Math.cos(ang) * zoneRadius * 0.68 * ringT;
        const oy = Math.sin(ang) * zoneRadius * 0.62 * ringT;
        const tx = cx + ox, ty = cy + oy;
        if (!pointInPolygon(tx, ty, land.contourRings[0].pts)) continue;

        let cKey;
        let szPx;
        if (isSavannaPatch) {
          cKey = seededRand() < 0.65 ? 'savanna_acacia' : (seededRand() < 0.5 ? 'bush_hibiscus' : 'karst_jungle');
          szPx = 88 + seededRand() * 34;
        } else if (ringT < 0.42) {
          // Dichtes Hochwald-Herz (große Kapok-/Mahagoni-Kronen überlappen sich schuppenartig!)
          cKey = inHighland && seededRand() < 0.45
            ? 'rain_highland'
            : coreRainKeys[Math.floor(seededRand() * coreRainKeys.length)];
          szPx = 122 + seededRand() * 46;
        } else if (ringT < 0.80) {
          cKey = seededRand() < 0.14 ? 'karst_jungle' : coreRainKeys[Math.floor(seededRand() * coreRainKeys.length)];
          szPx = 98 + seededRand() * 34;
        } else {
          // Sanfter Waldrand-Übergang (Büsche, Bambus, Palmenoasen) -> kein abruptes Abbrechen!
          cKey = edgeVegKeys[Math.floor(seededRand() * edgeVegKeys.length)];
          szPx = 76 + seededRand() * 28;
        }

        land.trees.push({
          x: tx, y: ty,
          r: szPx * 0.25,
          sz: szPx,
          isPalm: cKey.startsWith('palm_'),
          clusterKey: cKey
        });
      }
    }

    // 2. Einzelne markante Karstfelsen & Buschinseln an Hängen zur Auflockerung der Lichtungen
    const scatterCount = Math.min(95, Math.max(10, Math.floor(areaApprox / 195000)));
    for (let s = 0; s < scatterCount; s++) {
      const sx = minX + 44 + seededRand() * Math.max(20, spanW - 88);
      const sy = minY + 44 + seededRand() * Math.max(20, spanH - 88);
      if (!pointInPolygon(sx, sy, land.contourRings[1].pts)) continue;
      const roll = seededRand();
      if (roll < 0.28) {
        land.trees.push({ x: sx, y: sy, r: 22, sz: 86 + seededRand() * 30, isPalm: false, clusterKey: 'karst_jungle' });
      } else if (roll < 0.64) {
        land.trees.push({ x: sx, y: sy, r: 18, sz: 74 + seededRand() * 24, isPalm: false, clusterKey: 'bush_hibiscus' });
      } else {
        land.trees.push({ x: sx, y: sy, r: 22, sz: 88 + seededRand() * 28, isPalm: false, clusterKey: 'savanna_acacia' });
      }
    }

    // 3. Malerische Küsten-Palmenhaine & Mangrovenbuchten entlang der Sandstrände!
    const coastPalmKeys = ['palm_coconut', 'palm_oasis', 'palm_beach'];
    for (let i = 0; i < pts.length; i += 2) {
      const p = pts[i];
      if (p[0] <= 35 || p[0] >= worldW - 35 || p[1] <= 35 || p[1] >= worldH - 35) continue;
      if (seededRand() < 0.56) {
        const isMangroveCove = seededRand() < 0.18;
        const groveCount = 1 + (seededRand() < 0.52 ? 1 : 0);
        for (let g = 0; g < groveCount; g++) {
          const pull = 0.055 + seededRand() * 0.065;
          const jitterX = (seededRand() - 0.5) * 38;
          const jitterY = (seededRand() - 0.5) * 38;
          const px = p[0] + (land.cx - p[0]) * pull + jitterX;
          const py = p[1] + (land.cy - p[1]) * pull + jitterY;
          if (!pointInPolygon(px, py, pts)) continue;
          const pKey = isMangroveCove ? 'mangrove_dome' : coastPalmKeys[Math.floor(seededRand() * coastPalmKeys.length)];
          land.trees.push({
            x: px, y: py,
            r: 20,
            sz: (isMangroveCove ? 96 : 84) + seededRand() * 28,
            isPalm: true,
            clusterKey: pKey
          });
        }
      }
    }
  }
};

window.ensureLandTerracesCarvedForPorts = function(land) {
  if (land._terracesCarved || !window._portsAndVillagesAligned) return;
  land._terracesCarved = true;

  const clearZones = [];
  if (typeof PORTS !== 'undefined') PORTS.forEach(p => clearZones.push({ x: p.x, y: p.y, r: 285 }));
  if (typeof FISHING_VILLAGES !== 'undefined') FISHING_VILLAGES.forEach(fv => clearZones.push({ x: fv.x, y: fv.y, r: 165 }));
  if (typeof BASE_PLOTS !== 'undefined') BASE_PLOTS.forEach(bp => clearZones.push({ x: bp.x, y: bp.y, r: 205 }));
  if (typeof GHOST_ENCLAVE !== 'undefined') clearZones.push({ x: GHOST_ENCLAVE.x, y: GHOST_ENCLAVE.y, r: 215 });
  if (typeof WOLOLO_SHRINE !== 'undefined') clearZones.push({ x: WOLOLO_SHRINE.x, y: WOLOLO_SHRINE.y, r: 175 });

  if (land.contourRings) {
    land.contourRings.forEach(ring => {
      ring.pts = ring.pts.map(pt => {
        let px = pt[0], py = pt[1];
        for (const cz of clearZones) {
          const effR = cz.r * (0.82 + ring.frac * 0.55);
          const d = Math.hypot(px - cz.x, py - cz.y);
          if (d < effR) {
            const u = 1 - d / effR;
            const smoothPush = (u * u * (3 - 2 * u)) * 0.56;
            px = px + (land.cx - px) * smoothPush;
            py = py + (land.cy - py) * smoothPush;
          }
        }
        return [px, py];
      });
    });
    land.terrace1Pts = land.contourRings[2].pts;
    land.innerPts    = land.contourRings[7].pts;
    land.highlandPts = land.contourRings[12].pts;
  }
  delete land.env25dItems;
};

window.getLandElevationAt = function(land, x, y) {
  if (!land || !land.contourRings) return 0;
  for (let k = land.contourRings.length - 1; k >= 0; k -= 2) {
    if (pointInPolygon(x, y, land.contourRings[k].pts)) {
      if (k + 1 < land.contourRings.length && pointInPolygon(x, y, land.contourRings[k + 1].pts)) {
        return land.contourRings[k + 1].z;
      }
      return land.contourRings[k].z;
    }
  }
  return 0;
};

window.findClosestCoastPointAndSeaAngle = function(wx, wy) {
  let bestDist = Infinity, bestPt = [wx, wy], bestLand = null, bestSegDx = 1, bestSegDy = 0;
  for (const land of LANDMASSES) {
    if (land.isGhostIsle) continue;
    const pts = land.renderPts || land.pts;
    for (let i = 0; i < pts.length; i++) {
      const p0 = pts[i], p1 = pts[(i + 1) % pts.length];
      if ((p0[0] <= 15 || p0[0] >= WORLD_W - 15 || p0[1] <= 15 || p0[1] >= WORLD_H - 15) &&
          (p1[0] <= 15 || p1[0] >= WORLD_W - 15 || p1[1] <= 15 || p1[1] >= WORLD_H - 15)) continue;
      const vx = p1[0] - p0[0], vy = p1[1] - p0[1];
      const lenSq = vx * vx + vy * vy;
      let tProj = lenSq > 0 ? ((wx - p0[0]) * vx + (wy - p0[1]) * vy) / lenSq : 0;
      tProj = Math.max(0, Math.min(1, tProj));
      const cx = p0[0] + tProj * vx, cy = p0[1] + tProj * vy;
      const d = Math.hypot(wx - cx, wy - cy);
      if (d < bestDist) { bestDist = d; bestPt = [cx, cy]; bestLand = land; bestSegDx = vx; bestSegDy = vy; }
    }
  }
  if (!bestLand) return { x: wx, y: wy, seaAngle: Math.PI / 2 };

  const segLen = Math.max(1, Math.hypot(bestSegDx, bestSegDy));
  let nx = -bestSegDy / segLen, ny = bestSegDx / segLen;
  if (nx * (bestPt[0] - bestLand.cx) + ny * (bestPt[1] - bestLand.cy) < 0) { nx = -nx; ny = -ny; }
  if (pointInPolygon(bestPt[0] + nx * 85, bestPt[1] + ny * 85, bestLand.pts)) { nx = -nx; ny = -ny; }

  return { x: Math.round(bestPt[0] + nx * 18), y: Math.round(bestPt[1] + ny * 18), seaAngle: Math.atan2(ny, nx) };
};

// WICHTIG: Rastet alle Häfen (p.x, p.y), Dörfer, Basen & Leuchttürme direkt am Strand ein!
window.alignPortsAndVillagesToCoastline = function() {
  if (!window._portsAndVillagesAligned) {
    window._portsAndVillagesAligned = true;
    PORTS.forEach((p, idx) => {
      const aligned = findClosestCoastPointAndSeaAngle(p.x, p.y);
      p.x = aligned.x;
      p.y = aligned.y;
      p.coastRotation = aligned.seaAngle - Math.PI / 2;
      p.seaAngle = aligned.seaAngle;
      p.beamAngle = (idx * 1.1) % (Math.PI * 2);
      p.openWorldX = p.x;
      p.openWorldY = p.y;
      p.openWorldRot = p.coastRotation;
      p.openWorldSeaAng = p.seaAngle;
    });
    FISHING_VILLAGES.forEach(fv => {
      const aligned = findClosestCoastPointAndSeaAngle(fv.x, fv.y);
      fv.x = aligned.x;
      fv.y = aligned.y;
      fv.coastRotation = aligned.seaAngle - Math.PI / 2;
      fv.seaAngle = aligned.seaAngle;
    });
    if (typeof BASE_PLOTS !== 'undefined') {
      BASE_PLOTS.forEach(bp => {
        const aligned = findClosestCoastPointAndSeaAngle(bp.x, bp.y);
        bp.x = aligned.x;
        bp.y = aligned.y;
        bp.coastRotation = aligned.seaAngle - Math.PI / 2;
        bp.seaAngle = aligned.seaAngle;
      });
    }
  }

  if (window.ensureExpandedCaribbeanShoals) ensureExpandedCaribbeanShoals();
  PORTS.forEach((p, idx) => {
    p._layoutCacheKey = null;
    if (p.hasLighthouse) {
      const sideSign = (idx % 2 === 0) ? 1 : -1;
      const sideAng = (p.seaAngle || 0) + sideSign * 1.16;
      p.lighthouseX = Math.round(p.x + Math.cos(sideAng) * 184);
      p.lighthouseY = Math.round(p.y + Math.sin(sideAng) * 184);
      p.maxLighthouseHp = 680;
      p.lighthouseHp = 680;
    } else {
      p.lighthouseX = undefined;
      p.lighthouseY = undefined;
      p.lighthouseHp = 0;
      p.maxLighthouseHp = 0;
    }
  });
};


window.MAX_WORLD_AI_SHIPS = 88;
window._worldSpatialGrid = null;

window.ensureWorldSpatialGrid = function() {
  const wb = getActiveWorldBounds();
  const key = `${wb.w}x${wb.h}_${wb.lands.length}_${wb.reefs.length}`;
  if (window._worldSpatialGrid && window._worldSpatialGrid.key === key) return window._worldSpatialGrid;

  const CELL = 600;
  const cols = Math.ceil(wb.w / CELL) + 1;
  const rows = Math.ceil(wb.h / CELL) + 1;
  const landCells = new Array(cols * rows);
  const reefCells = new Array(cols * rows);

  for (const land of wb.lands) {
    if (!land.bbox) continue;
    const pad = 110;
    const c0 = Math.max(0, Math.floor((land.bbox.minX - pad) / CELL));
    const c1 = Math.min(cols - 1, Math.floor((land.bbox.maxX + pad) / CELL));
    const r0 = Math.max(0, Math.floor((land.bbox.minY - pad) / CELL));
    const r1 = Math.min(rows - 1, Math.floor((land.bbox.maxY + pad) / CELL));
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        const idx = r * cols + c;
        if (!landCells[idx]) landCells[idx] = [land];
        else landCells[idx].push(land);
      }
    }
  }

  for (const rf of wb.reefs) {
    const rad = Math.max(rf.rx || 200, rf.ry || 90) + 140;
    const c0 = Math.max(0, Math.floor((rf.x - rad) / CELL));
    const c1 = Math.min(cols - 1, Math.floor((rf.x + rad) / CELL));
    const r0 = Math.max(0, Math.floor((rf.y - rad) / CELL));
    const r1 = Math.min(rows - 1, Math.floor((rf.y + rad) / CELL));
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        const idx = r * cols + c;
        if (!reefCells[idx]) reefCells[idx] = [rf];
        else reefCells[idx].push(rf);
      }
    }
  }

  window._worldSpatialGrid = { key, cell: CELL, cols, rows, landCells, reefCells };
  return window._worldSpatialGrid;
};

window.getCollidingCoralReef = function(x, y, pad = 0) {
  const sg = ensureWorldSpatialGrid();
  const c = Math.floor(x / sg.cell), r = Math.floor(y / sg.cell);
  if (c < 0 || c >= sg.cols || r < 0 || r >= sg.rows) return null;
  const bucket = sg.reefCells[r * sg.cols + c];
  if (!bucket) return null;
  for (let i = 0; i < bucket.length; i++) {
    const rf = bucket[i];
    const rx = rf.rx + pad, ry = rf.ry + pad;
    const dx = x - rf.x, dy = y - rf.y;
    if (Math.abs(dx) > rx + 20 || Math.abs(dy) > ry + 20) continue;
    const cos = Math.cos(-rf.angle), sin = Math.sin(-rf.angle);
    const lx = dx * cos - dy * sin, ly = dx * sin + dy * cos;
    if ((lx * lx) / (rx * rx) + (ly * ly) / (ry * ry) <= 1.0) return rf;
  }
  return null;
};

window.hasShoalPilotRadar = function() {
  if (!window.game || !window.player) return false;
  const mods = getOfficerModifiers();
  return (mods.shoalRadar || 0) > 0 || hasCaptainPerk('perk_klabautermann_tea');
};

window.getActiveMissionTargetCoords = function() {
  if (!window.game) return null;
  if (game.activePassenger) {
    const tp = PORTS.find(p => p.id === game.activePassenger.destPortId);
    if (tp) return { x: tp.x, y: tp.y, label: tp.name };
  }
  if (!game.activeMission) return null;
  const ms = game.activeMission;
  if (ms.targetPortId) {
    const tp = PORTS.find(p => p.id === ms.targetPortId);
    if (tp) return { x: tp.x, y: tp.y, label: tp.name };
  }
  if (ms.type === 'hunt' || ms.type === 'capture_only') {
    const s = ships.find(sh => sh.isMissionTarget);
    if (s) return { x: s.x, y: s.y, label: s.name };
  }
  if (ms.type === 'rescue') {
    const fl = flotsam.find(f => f.isMissionRescue);
    if (fl) return { x: fl.x, y: fl.y, label: ms.targetPortName || 'SOS' };
  }
  return null;
};

window.spawnSinkingWreck = function(ship) {
  if (!ship) return;
  const debris = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.random() * 0.4;
    debris.push({
      dx: Math.cos(a) * (8 + Math.random() * 14),
      dy: Math.sin(a) * (6 + Math.random() * 10),
      vx: Math.cos(a) * (0.14 + Math.random() * 0.18),
      vy: Math.sin(a) * (0.14 + Math.random() * 0.18),
      rot: Math.random() * Math.PI,
      len: 6 + Math.random() * 7
    });
  }
  window.sinkingWrecks.push({
    x: ship.x, y: ship.y, angle: ship.angle,
    clsKey: ship.clsKey || 'sloop',
    faction: ship.faction || 'pirates',
    length: ship.length || 64, width: ship.width || 22,
    hullColor: ship.hullColor || '#4a2e1b',
    isGhost: !!(ship.isGhost || ship.hasGhostVisual),
    rollDir: Math.random() < 0.5 ? 1 : -1,
    pitchSign: Math.random() < 0.5 ? 1 : -1,
    debris,
    life: 520, maxLife: 520
  });
  if (window.sinkingWrecks.length > 25) window.sinkingWrecks.shift();
  if (window.spawnWaterSplash) spawnWaterSplash(ship.x, ship.y, 1.45, 'heavy');
};

window.spawnWorldCombatText = function(x, y, text, color = '#fde047', size = 14) {
  window.worldCombatTexts.push({
    x: x + (Math.random() - 0.5) * 18,
    y: y - 14 + (Math.random() - 0.5) * 10,
    z: 18,
    vy: -0.75,
    text, color, size,
    life: 58, maxLife: 58
  });
  if (window.worldCombatTexts.length > 60) window.worldCombatTexts.shift();
};

// ============================================================================
// 4. KANONEN-, FLOTTEN- & SPIELSTART-LOGIK
// ============================================================================
window.initCannonsArray = function(count) {
  const arr = [];
  for (let i = 0; i < count; i++) arr.push(0);
  return arr;
};

window.logEvent = function(msg) {
  const el = document.getElementById('eventLog');
  if (el) el.textContent = msg;
  if (window.addLogbookEntry) addLogbookEntry(msg);
};

window.showCrewChatter = function(speakerName, text, svgHtml) {
  const box = document.getElementById('chatterBox');
  if (!box) return;
  document.getElementById('chatterPortrait').innerHTML = svgHtml || renderPortraitSprite(SPECIAL_PORTRAITS.boatswain, false);
  document.getElementById('chatterSpeaker').textContent = speakerName;
  document.getElementById('chatterText').textContent = `"${text}"`;
  box.classList.add('visible');

  if (chatterTimeout) { clearTimeout(chatterTimeout); chatterTimeout = null; }
  chatterTimeout = setTimeout(() => { box.classList.remove('visible'); chatterTimeout = null; }, 6500);
};


// Generiert ein dichtes, nautisch sinnvolles Netz aus zusätzlichen Korallenriffen & Untiefen-Bänken
// entlang von Inselpassagen, Kaps und Buchten (mit garantiertem Sicherheitsabstand zu allen Häfen & Bauplätzen!),
// damit der Seelotse (Untiefen-Radar & Rumpf-Schadensreduktion) zum unverzichtbaren Offizier wird!
window.ensureExpandedCaribbeanShoals = function() {
  if (typeof CORAL_REEFS === 'undefined' || window._expandedShoalsGenerated) return;
  window._expandedShoalsGenerated = true;

  // Deterministischer Pseudo-Zufallsgenerator (identische Riffkarten für Savegames & Multiplayer!)
  let seed = 1714070;
  const rnd = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  const safeZones = [];
  if (typeof PORTS !== 'undefined') PORTS.forEach(p => safeZones.push({ x: p.x, y: p.y, r: 540 }));
  if (typeof BASE_PLOTS !== 'undefined') BASE_PLOTS.forEach(bp => safeZones.push({ x: bp.x, y: bp.y, r: 420 }));
  if (typeof FISHING_VILLAGES !== 'undefined') FISHING_VILLAGES.forEach(fv => safeZones.push({ x: fv.x, y: fv.y, r: 360 }));

  const isSafeWaterSpot = (x, y, minReefDist) => {
    if (x < 950 || x > WORLD_W - 950 || y < 950 || y > WORLD_H - 950) return false;
    if (window.getCollidingLand && getCollidingLand(x, y)) return false;
    // Auch 4 Randpunkte der Riff-Ellipse gegen festes Insel-Terrain prüfen
    for (const [ox, oy] of [[150, 0], [-150, 0], [0, 150], [0, -150]]) {
      if (window.getCollidingLand && getCollidingLand(x + ox, y + oy)) return false;
    }
    for (const sz of safeZones) {
      if (Math.hypot(x - sz.x, y - sz.y) < sz.r) return false;
    }
    for (const rf of CORAL_REEFS) {
      if (Math.hypot(x - rf.x, y - rf.y) < minReefDist) return false;
    }
    return true;
  };

  // 1) Küstennahe Barriere-Riffe rund um Inseln & Passagen
  let added = 0;
  for (let attempt = 0; attempt < 1800 && added < 44; attempt++) {
    let cx, cy;
    if (attempt < 1100 && typeof LANDMASSES !== 'undefined' && LANDMASSES.length > 0) {
      const lm = LANDMASSES[Math.floor(rnd() * LANDMASSES.length)];
      const ang = rnd() * Math.PI * 2;
      const rad = Math.max(380, (lm.rx || 650)) + 240 + rnd() * 680;
      cx = Math.round(lm.cx + Math.cos(ang) * rad);
      cy = Math.round(lm.cy + Math.sin(ang) * rad);
    } else {
      cx = Math.round(1600 + rnd() * (WORLD_W - 3200));
      cy = Math.round(1600 + rnd() * (WORLD_H - 3200));
    }
    if (!isSafeWaterSpot(cx, cy, 620)) continue;
    added++;
    CORAL_REEFS.push({
      id: `reef_shoal_${18 + added}`,
      x: cx,
      y: cy,
      rx: Math.round(145 + rnd() * 95),
      ry: Math.round(58 + rnd() * 38),
      angle: Math.round((rnd() * Math.PI - Math.PI * 0.5) * 100) / 100
    });
  }
};

// ZEREMONIELLES FLOTTENKOMMANDO: SALUTSCHUSS [Taste J]
window.triggerFleetSalute = function() {
  if (!window.game || !window.player || (window.isSimulationHalted && isSimulationHalted())) return;

  if (!player.combatMode || (player.modeTransitionTimer || 0) > 0) {
    if (window.SoundFX) SoundFX.play('hit');
    logEvent('Salutschuss nur in Gefechtsposition möglich! Drücke zuerst [C], um die Geschütze auszufahren.');
    return;
  }

  const cStats = window.getPlayerEquippedCannonStats ? getPlayerEquippedCannonStats() : { mannedPerSide: player.cannonsPerSide, equippedPerSide: player.cannonsPerSide, avgReloadMult: 1.0 };
  const activePerSide = Math.max(1, cStats.mannedPerSide || cStats.equippedPerSide || player.cannonsPerSide || (player.portCannons || []).length || 3);
  while ((player.portCannons || []).length < (player.cannonsPerSide || activePerSide)) player.portCannons.push(0);
  while ((player.stbdCannons || []).length < (player.cannonsPerSide || activePerSide)) player.stbdCannons.push(0);

  const portReady = (player.portCannons || []).some((cd, idx) => idx < activePerSide && cd <= 0 && !((player.portCannonDamage || [])[idx] > 0));
  const stbdReady = (player.stbdCannons || []).some((cd, idx) => idx < activePerSide && cd <= 0 && !((player.stbdCannonDamage || [])[idx] > 0));
  if (!portReady && !stbdReady) {
    logEvent('Geschütze laden noch nach – kein geladenes Rohr für einen Salutschuss bereit!');
    return;
  }

  const baseReload = Math.max(260, Math.round(Math.max(330, player.reloadMax || 375) * (cStats.avgReloadMult || 1.0)));

  for (let i = 0; i < (player.portCannons || []).length; i++) {
    if (i < activePerSide && player.portCannons[i] <= 0) {
      player.portCannons[i] = Math.round(baseReload * (0.88 + Math.random() * 0.24));
    }
  }
  for (let i = 0; i < (player.stbdCannons || []).length; i++) {
    if (i < activePerSide && player.stbdCannons[i] <= 0) {
      player.stbdCannons[i] = Math.round(baseReload * (0.88 + Math.random() * 0.24));
    }
  }
  (player.fleet || []).forEach(esc => {
    if (!esc || esc.hull <= 0) return;
    esc.combatMode = true;
    const eReload = Math.max(280, esc.reloadMax || 360);
    if (Array.isArray(esc.portCannons)) esc.portCannons = esc.portCannons.map(v => v <= 0 ? Math.round(eReload * (0.88 + Math.random() * 0.24)) : v);
    if (Array.isArray(esc.stbdCannons)) esc.stbdCannons = esc.stbdCannons.map(v => v <= 0 ? Math.round(eReload * (0.88 + Math.random() * 0.24)) : v);
  });

  const vessels = [player, ...(player.fleet || []).filter(e => e && e.hull > 0)];
  game.stats = game.stats || {};
  game.stats.salutesFired = (game.stats.salutesFired || 0) + vessels.length;

  // Jubel-Animation auf allen Decks auslösen (Kapitän & Crew recken Säbel/Hüte!)
  vessels.forEach((v, vIdx) => {
    v.saluteCheerTimer = 210;
    const delayMs = vIdx * 260;
    setTimeout(() => {
      if (!window.game || !window.player || !v || v.hull <= 0) return;
      const isGhostV = !!(v.isGhost || v.isGhostShip || v.hasGhostVisual);
      if (window.SoundFX) SoundFX.play(isGhostV ? 'ghost_cannon' : (v === player ? 'broadside' : 'cannon'));
      if (v === player && window.triggerWorldScreenShake) triggerWorldScreenShake(3.2);

      // Beidseitige prächtige weiße/smaragdgrüne Ehrensalven-Pulverwolken & Mündungsblitze (0 Schaden, 0 Kugelverbrauch!)
      const nPuffs = Math.min(4, Math.max(2, Math.ceil((v.cannonsPerSide || 3) * 0.45)));
      const usableL = (v.length || 48) * 0.58;
      const fx = Math.cos(v.angle), fy = Math.sin(v.angle);
      for (const side of [-1, 1]) {
        const na = v.angle + side * (Math.PI * 0.5);
        const sx = Math.cos(na), sy = Math.sin(na);
        for (let i = 0; i < nPuffs; i++) {
          const tPos = nPuffs === 1 ? 0 : (i / (nPuffs - 1)) - 0.5;
          const px = v.x + fx * (tPos * usableL) + sx * ((v.width || 18) * 0.62);
          const py = v.y + fy * (tPos * usableL) + sy * ((v.width || 18) * 0.62);
          if (window.spawnCannonSmokePuff) {
            spawnCannonSmokePuff(px, py, na, isGhostV ? 'ghost' : 'shot', 0.98);
          }
        }
      }
      if (v === player && window.spawnWorldCombatText) {
        spawnWorldCombatText(v.x, v.y - 26, vessels.length > 1 ? 'FLOTTEN-SALUT!' : 'EHRENSALUT!', isGhostV ? '#6ee7b7' : '#fef08a', 14);
      }
    }, delayMs);
  });

  // Kleiner zeremonieller Moral-Impuls (alle ~3 Minuten wirksam)
  const nowTick = game.time || 0;
  if (!game._nextSaluteMoraleTick || nowTick >= game._nextSaluteMoraleTick) {
    game._nextSaluteMoraleTick = nowTick + 10800;
    player.morale = Math.min(100, (player.morale || 75) + 2);
    logEvent(`Donnernder Ehrensalut von ${vessels.length > 1 ? `allen ${vessels.length} Flottenschiffen` : `"${player.shipName}"`}! Die Mannschaft jubelt (+2% Moral).`);
    updateHUD();
  } else {
    logEvent(`Zeremonieller Salutschuss von ${vessels.length > 1 ? `allen ${vessels.length} Schiffen deiner Flotte` : `"${player.shipName}"`}!`);
  }
};

window.setFleetOrder = function(order) {
  if (!window.game || !window.player) return;
  game.fleetOrder = order;
  if (order === 'anchor') {
    (player.fleet || []).forEach(esc => {
      esc.anchorX = esc.x;
      esc.anchorY = esc.y;
      esc.speed = 0;
      esc.sailStage = 0;
    });
    logEvent('Flottenbefehl: Begleitschiffe gehen auf aktueller Position vor Anker!');
  } else {
    (player.fleet || []).forEach(esc => {
      esc.anchorX = undefined;
      esc.anchorY = undefined;
    });
  }
  syncFleetOrdersUI();
};

window.toggleFleetCeaseFire = function() {
  if (!window.game) return;
  game.fleetCeaseFire = !game.fleetCeaseFire;
  logEvent(game.fleetCeaseFire
    ? 'Flottenbefehl: FEUER EINSTELLEN! Begleitschiffe halten alle Geschütze zurück.'
    : 'Flottenbefehl: FEUER FREI! Begleitschiffe bekämpfen Aggressoren & Seeungeheuer.');
  syncFleetOrdersUI();
};

window.setFleetAmmo = function(ammo) {
  if (!window.game || !window.player) return;
  game.fleetAmmo = ammo;
  (player.fleet || []).forEach(esc => { esc.ammoType = ammo; });
  syncFleetOrdersUI();
};

window.syncFleetOrdersUI = function() {
  if (!window.game || !window.player) return;
  const bar = document.getElementById('fleetOrdersBar');
  if (!bar) return;
  bar.classList.toggle('visible', (player.fleet || []).length > 0);
  const curOrd = game.fleetOrder || 'formation';
  const curAmmo = game.fleetAmmo || 'round';
  const cease = !!game.fleetCeaseFire;
  const toggleCls = (id, cond) => { const el = document.getElementById(id); if (el) el.classList.toggle('active', cond); };
  toggleCls('fCmd_form', curOrd === 'formation');
  toggleCls('fCmd_line', curOrd === 'line');
  toggleCls('fCmd_abreast', curOrd === 'abreast');
  toggleCls('fCmd_anchor', curOrd === 'anchor');
  toggleCls('fCmd_attack', curOrd === 'attack');
  toggleCls('fCmd_cover', curOrd === 'cover');

  const ceaseBtn = document.getElementById('fCmd_cease');
  if (ceaseBtn) {
    ceaseBtn.classList.toggle('active', cease);
    ceaseBtn.style.background = cease ? '#7f1d1d' : '#0f172a';
    ceaseBtn.style.borderColor = cease ? '#ef4444' : '#f59e0b';
    ceaseBtn.style.color = cease ? '#fecaca' : '#fde68a';
    ceaseBtn.textContent = cease ? 'Feuer gesperrt!' : 'Feuer einstellen!';
  }

  toggleCls('fAmmo_round', curAmmo === 'round');
  toggleCls('fAmmo_chain', curAmmo === 'chain');
  toggleCls('fAmmo_grape', curAmmo === 'grape');
};

window.getPlayerEquippedCannonStats = function() {
  if (!player || !player.cargo) {
    return { totalSlots: 6, equippedCount: 6, mannedCount: 6, mannedPerSide: 3, avgDamage: 11, avgReloadMult: 1.0, avgRangeMult: 0.78, ghostFireChance: 0, hasGhostCannons: false, summary: '6× 6-Pfünder' };
  }
  const totalSlots = player.cannonsPerSide * 2;
  let remaining = totalSlots;
  let totalDmg = 0, totalReload = 0, totalRange = 0, totalGhostChance = 0, equippedCount = 0;
  let hasGhostCannons = false;
  const parts = [];

  const sortedTypes = [...CANNON_TYPES].sort((a, b) => b.damage - a.damage);
  for (const ct of sortedTypes) {
    const owned = Math.floor(player.cargo[ct.id] || 0);
    if (owned > 0 && remaining > 0) {
      const use = Math.min(owned, remaining);
      equippedCount += use; remaining -= use;
      totalDmg += use * ct.damage;
      totalReload += use * ct.reloadMult;
      totalRange += use * ct.rangeMult;
      totalGhostChance += use * (ct.ghostFireChance || 0);
      if (ct.isGhostCannon) hasGhostCannons = true;
      parts.push(`${use}× ${td(ct, 'shortName')}`);
    }
  }

  const alloc = window.getLiveCrewAllocation ? getLiveCrewAllocation() : { effectiveHandsForGuns: Math.ceil(player.crew) };
  const maxMannableByCrew = Math.max(2, Math.floor(Math.max(0, alloc.effectiveHandsForGuns - 2) / 1.8));
  const mannedCount = Math.min(equippedCount, maxMannableByCrew);
  const mannedPerSide = Math.min(player.cannonsPerSide, Math.ceil(mannedCount / 2));

  const avgDamage = equippedCount > 0 ? (totalDmg / equippedCount) : 8;
  const avgReloadMult = equippedCount > 0 ? (totalReload / equippedCount) : 1.0;
  const avgRangeMult = equippedCount > 0 ? (totalRange / equippedCount) : 0.78;

  const voodooCannonCurse = window.hasVoodooPower && hasVoodooPower('voodoo_soul_cannons') ? 0.18 : 0;
  const ghostFireChance = Math.min(0.65, (equippedCount > 0 ? (totalGhostChance / equippedCount) : 0) + voodooCannonCurse);
  if (voodooCannonCurse > 0) hasGhostCannons = true;

  return {
    totalSlots, equippedCount, equippedPerSide: Math.floor(equippedCount / 2),
    mannedCount, mannedPerSide, avgDamage, avgReloadMult, avgRangeMult,
    ghostFireChance, hasGhostCannons,
    summary: parts.length > 0 ? parts.join(', ') : 'Keine Kanonen!'
  };
};

window.getShipMannedCannonsPerSide = function(ship, isPlayerShip) {
  if (isPlayerShip) return getPlayerEquippedCannonStats().mannedPerSide;
  const maxByCrew = Math.max(1, Math.floor(Math.max(0, ship.crew - 2) / 4));
  return Math.min(ship.cannonsPerSide, maxByCrew);
};

window.getShipCaliberRangeMult = function(ship) {
  if (!ship) return 0.90;
  if (ship === window.player) return getPlayerEquippedCannonStats().avgRangeMult;
  const tpl = SHIP_CLASSES[ship.clsKey] || SHIP_CLASSES.sloop;
  const cDef = CANNON_TYPES.find(c => c.id === tpl.defaultCannon);
  return cDef ? cDef.rangeMult : 0.85;
};

window.recalculateFactionTerritories = function() {
  Object.keys(FACTIONS).forEach(fk => {
    const facPorts = PORTS.filter(p => p.faction === fk);
    if (facPorts.length === 0) return;
    let sumX = 0, sumY = 0;
    facPorts.forEach(p => { sumX += p.x; sumY += p.y; });
    const cx = sumX / facPorts.length, cy = sumY / facPorts.length;
    let maxDist = 2000;
    facPorts.forEach(p => { const d = Math.hypot(p.x - cx, p.y - cy) + 1250; if (d > maxDist) maxDist = d; });
    FACTIONS[fk].territoryCenter = { x: Math.round(cx), y: Math.round(cy), r: Math.min(8200, Math.round(maxDist)) };
  });
};

window.generatePortMissions = function(port) {
  const fac = FACTIONS[port.faction];
  const otherPorts = PORTS.filter(p => p.id !== port.id);
  const sameFacPorts = otherPorts.filter(p => p.faction === port.faction);
  const destPort = otherPorts[Math.floor(Math.random() * otherPorts.length)];
  const friendlyDest = sameFacPorts.length > 0 ? sameFacPorts[Math.floor(Math.random() * sameFacPorts.length)] : destPort;

  const enemyFactions = Object.keys(FACTIONS).filter(fk => fk !== port.faction && (fac.relations[fk] || 0) < -30);
  const enemyFac = enemyFactions[Math.floor(Math.random() * enemyFactions.length)] || 'pirates';
  const enemyPorts = PORTS.filter(p => p.faction === enemyFac);
  const spyPort = enemyPorts.length > 0 ? enemyPorts[Math.floor(Math.random() * enemyPorts.length)] : destPort;

  const tradeGood = destPort.imports[Math.floor(Math.random() * destPort.imports.length)] || 'sugar';
  const goodObj = GOODS.find(g => g.id === tradeGood) || GOODS[0];
  const distGold = Math.floor(Math.hypot(destPort.x - port.x, destPort.y - port.y) * 0.03);
  const enemyShort = td(FACTIONS[enemyFac], 'short');

  const allTemplates = [
    {
      id: 'ms_courier_' + port.id + '_' + Math.floor(Math.random() * 9999),
      type: 'courier', faction: port.faction,
      title: `Eildepesche nach ${destPort.name}`,
      desc: `Überbringt versiegelte Gouverneurs-Papiere sicher auf dem Seeweg in den Hafen von ${destPort.name}.`,
      targetPortId: destPort.id, targetPortName: destPort.name,
      rewardGold: 240 + distGold, rewardRankPts: 18, rewardRep: 12, rewardXp: 45
    },
    {
      id: 'ms_vip_' + port.id + '_' + Math.floor(Math.random() * 9999),
      type: 'vip', faction: port.faction,
      title: `Kron-Gesandter nach ${friendlyDest.name}`,
      desc: `Eskortiert einen hochrangigen Diplomaten an Bord Eures Schiffes unversehrt nach ${friendlyDest.name}.`,
      targetPortId: friendlyDest.id, targetPortName: friendlyDest.name,
      rewardGold: 320 + Math.floor(Math.hypot(friendlyDest.x - port.x, friendlyDest.y - port.y) * 0.035),
      rewardRankPts: 24, rewardRep: 16, rewardXp: 60
    },
    {
      id: 'ms_hunt_' + port.id + '_' + Math.floor(Math.random() * 9999),
      type: 'hunt', faction: port.faction,
      title: `Feindjagd: ${enemyShort} (${destPort.name})`,
      desc: `Spürt das feindliche Kriegsschiff (${enemyShort}) vor ${destPort.name} auf und versenkt oder kapert es!`,
      enemyFaction: enemyFac,
      spawnX: destPort.x + Math.cos(destPort.seaAngle || 1.5) * 450,
      spawnY: destPort.y + Math.sin(destPort.seaAngle || 1.5) * 450,
      targetPortName: destPort.name,
      rewardGold: 490, rewardRankPts: 30, rewardRep: 20, rewardXp: 80
    },
    {
      id: 'ms_capture_' + port.id + '_' + Math.floor(Math.random() * 9999),
      type: 'capture_only', faction: port.faction,
      title: `Prisen-Befehl vor ${spyPort.name}`,
      desc: `Kapert die feindliche Korvette (${enemyShort}) vor ${spyPort.name} lebend per Enterkampf [B] – NICHT versenken!`,
      enemyFaction: enemyFac,
      spawnX: spyPort.x + Math.cos(spyPort.seaAngle || 1.5) * 450,
      spawnY: spyPort.y + Math.sin(spyPort.seaAngle || 1.5) * 450,
      targetPortName: spyPort.name,
      rewardGold: 640, rewardRankPts: 36, rewardRep: 24, rewardXp: 95
    },
    {
      id: 'ms_supply_' + port.id + '_' + Math.floor(Math.random() * 9999),
      type: 'supply', faction: port.faction,
      title: `8× ${td(goodObj, 'name')} -> ${destPort.name}`,
      desc: `Beschafft mindestens 8 Kisten ${td(goodObj, 'name')} und liefert sie nach ${destPort.name}.`,
      goodId: tradeGood, goodName: td(goodObj, 'name'), amount: 8,
      targetPortId: destPort.id, targetPortName: destPort.name,
      rewardGold: Math.round(goodObj.basePrice * 8 * 1.65) + 160,
      rewardRankPts: 22, rewardRep: 15, rewardXp: 55
    },
    {
      id: 'ms_smuggle_' + port.id + '_' + Math.floor(Math.random() * 9999),
      type: 'smuggle', faction: port.faction,
      title: `Schmuggel nach ${spyPort.name}`,
      desc: `Schmuggelt 6 Ballen Kolonial-Seide () — per falscher Flagge [T] oder Beiboot [G] — nach ${spyPort.name}.`,
      goodId: 'silk', goodName: 'Kolonial-Seide', amount: 6,
      targetPortId: spyPort.id, targetPortName: spyPort.name,
      rewardGold: 860, rewardRankPts: 32, rewardRep: 20, rewardXp: 85
    },
    {
      id: 'ms_recon_' + port.id + '_' + Math.floor(Math.random() * 9999),
      type: 'recon', faction: port.faction,
      title: `Küsten-Aufklärung vor ${spyPort.name}`,
      desc: `Segelt bis auf Sichtweite (<460px) an die feindliche Festung von ${spyPort.name} heran.`,
      targetPortId: spyPort.id, targetPortName: spyPort.name,
      rewardGold: 360 + Math.floor(Math.hypot(spyPort.x - port.x, spyPort.y - port.y) * 0.025),
      rewardRankPts: 22, rewardRep: 15, rewardXp: 60
    },
    {
      id: 'ms_rescue_' + port.id + '_' + Math.floor(Math.random() * 9999),
      type: 'rescue', faction: port.faction,
      title: `Seenot-Rettung vor ${destPort.name}`,
      desc: `Findet das SOS-Rettungsfloß vor ${destPort.name} und nehmt die Schiffbrüchigen an Bord.`,
      spawnX: destPort.x + Math.cos(destPort.seaAngle || 1.5) * 420,
      spawnY: destPort.y + Math.sin(destPort.seaAngle || 1.5) * 420,
      targetPortName: destPort.name,
      rewardGold: 420, rewardRankPts: 25, rewardRep: 18, rewardXp: 65
    }
  ];

  for (let i = allTemplates.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [allTemplates[i], allTemplates[j]] = [allTemplates[j], allTemplates[i]];
  }
  port.missions = allTemplates.slice(0, 4);
};

function populatePortTavernsAndMissions() {
  if (window.initDynamicMarkets) initDynamicMarkets();
  PORTS.forEach((port, idx) => {
    port.treasureMapBought = false;
    port.assignedSiteId = EXPLORATION_SITES[idx % EXPLORATION_SITES.length].id;
    if (window.rebuildPortShipyardOffersForFaction) rebuildPortShipyardOffersForFaction(port);
    if (window.generatePortPassengerOffer) generatePortPassengerOffer(port);

    port.tavernOfficers = [];
    for (let i = 0; i < 4; i++) port.tavernOfficers.push(generateRandomOfficer(port.faction));
    if (port.id === 'nassau' || port.id === 'tortuga') {
      if (!port.tavernOfficers.some(o => o.roleId === 'navigator')) {
        port.tavernOfficers[0] = generateRandomOfficer('pirates', 'navigator');
        port.tavernOfficers[0].cost = 110;
      }
      if (!port.tavernOfficers.some(o => o.roleId === 'pilot')) {
        port.tavernOfficers[1] = generateRandomOfficer('pirates', 'pilot');
      }
      if (!port.tavernOfficers.some(o => o.roleId === 'master_builder' || o.roleId === 'shipwright')) {
        port.tavernOfficers[2] = generateRandomOfficer('pirates', 'master_builder');
      }
    }
    generatePortMissions(port);
  });
}

function initStormsAndWhirlpools() {
  storms = [];
  whirlpools = [];
  if (game && game.isMultiplayer && game.mpMode === 'deathmatch') {
    storms.push({ x: 1100, y: 2100, r: 420, intensity: 0.55, label: 'Schauer', isBarrier: false, rotAngle: 0, lightningTimer: 90, flashAlpha: 0, boltPts: [] });
    return;
  }
  const stormConfigs = [
    { x: 11600, y: 5400, r: 650, intensity: 0.45, label_de: 'Tropischer Schauer' },
    { x: 8800, y: 9200, r: 950, intensity: 0.85, label_de: 'Schwerer Sturm' },
    { x: 16200, y: 6900, r: 1050, intensity: 1.15, label_de: 'Karibischer Hurrikan' },
    { x: 15200, y: 14800, r: 780, intensity: 0.55, label_de: 'Böenfront' },
    { x: 5400, y: 16200, r: 1050, intensity: 1.0, label_de: 'Gewittersturm' },
    { x: 19500, y: 17500, r: 700, intensity: 0.40, label_de: 'Steife Brise & Regen' },
    { x: 12500, y: 11500, r: 880, intensity: 0.75, label_de: 'Tropensturm' }
  ];
  stormConfigs.forEach(sc => {
    storms.push({ x: sc.x, y: sc.y, r: sc.r, intensity: sc.intensity, label: sc.label_de, labelObj: sc, isBarrier: false, rotAngle: Math.random() * Math.PI * 2, lightningTimer: Math.floor(Math.random() * 120), flashAlpha: 0, boltPts: [] });
  });
  if (game && game.worldMode === 'mythology') {
    MYTH_STORM_BARRIER.forEach(bs => {
      storms.push({ x: bs.x, y: bs.y, r: bs.r, intensity: bs.intensity, label: bs.label_de, labelObj: bs, isBarrier: true, rotAngle: Math.random() * Math.PI * 2, lightningTimer: Math.floor(Math.random() * 80), flashAlpha: 0, boltPts: [] });
    });
  }
}

window.spawnRandomWhirlpool = function() {
  const wb = getActiveWorldBounds();
  if ((window.whirlpools || []).length >= WHIRLPOOL_CONFIG.maxCount) return;
  for (let tries = 0; tries < 14; tries++) {
    const wx = 800 + Math.random() * (wb.w - 1600);
    const wy = 800 + Math.random() * (wb.h - 1600);
    if (getCollidingLand(wx, wy) || getShoalLand(wx, wy) || getCollidingCoralReef(wx, wy, 120)) continue;
    if (player && Math.hypot(player.x - wx, player.y - wy) < 650) continue;

    const life = WHIRLPOOL_CONFIG.lifeMin + Math.floor(Math.random() * (WHIRLPOOL_CONFIG.lifeMax - WHIRLPOOL_CONFIG.lifeMin));
    whirlpools.push({
      x: wx, y: wy,
      r: WHIRLPOOL_CONFIG.minRadius + Math.random() * (WHIRLPOOL_CONFIG.maxRadius - WHIRLPOOL_CONFIG.minRadius),
      spinAngle: Math.random() * Math.PI * 2,
      spinDir: Math.random() < 0.5 ? 1 : -1,
      life, maxLife: life
    });
    return;
  }
};

window.updateFogOfWar = function(forceInitialReveal = false) {
  if (game.isMultiplayer && game.mpMode === 'deathmatch') return;
  if (!forceInitialReveal && !canDrawMap()) return;
  const mods = getOfficerModifiers();
  const fogFactor = 1.0 - ((game.fogIntensity || 0) * 0.42);
  const sightRadius = forceInitialReveal ? 1100 : 1250 * (1 + (mods.sightMult || 0)) * fogFactor;
  const cellRadius = Math.ceil(sightRadius / FOW_CELL);
  const pCol = Math.floor(player.x / FOW_CELL), pRow = Math.floor(player.y / FOW_CELL);

  let newlyDiscovered = 0;
  for (let r = Math.max(0, pRow - cellRadius); r <= Math.min(FOW_ROWS - 1, pRow + cellRadius); r++) {
    for (let c = Math.max(0, pCol - cellRadius); c <= Math.min(FOW_COLS - 1, pCol + cellRadius); c++) {
      if (Math.hypot(c * FOW_CELL + 75 - player.x, r * FOW_CELL + 75 - player.y) <= sightRadius) {
        const idx = r * FOW_COLS + c;
        if (fowGrid[idx] === 0) { fowGrid[idx] = 1; newlyDiscovered++; }
      }
    }
  }
  if (!forceInitialReveal && newlyDiscovered >= 14 && game.time > 30) grantCaptainXP(3);
};

window.spawnNamedCaptains = function() {
  NAMED_CAPTAINS.forEach(nc => {
    if (ships.some(s => s.namedCaptainId === nc.id)) return;
    const home = PORTS.find(p => p.id === nc.homePort) || PORTS[0];
    const seaAng = home.seaAngle !== undefined ? home.seaAngle : Math.PI / 2;
    const ship = spawnWorldShip({
      faction: nc.faction, clsKey: nc.clsKey,
      x: home.x + Math.cos(seaAng) * 380 + (Math.random() - 0.5) * 160,
      y: home.y + Math.sin(seaAng) * 380 + (Math.random() - 0.5) * 160,
      name: `${nc.shipName}`, skipEscorts: false
    });
    ship.namedCaptainId = nc.id;
    ship.gender = nc.gender || 'm';
    ship.captainName = nc.name;
    ship.captainSeed = nc.seed;
    ship.captainPortraitId = nc.portraitId || pickPortraitForFactionCaptain(nc.faction, nc.seed, false, ship.gender);
    ship.captainPersonality = nc.personality;
  });
};

window.syncGhostShipsToDayNight = function() {
  if (!game || game.worldMode !== 'mythology' || (game.isMultiplayer && game.mpMode === 'deathmatch')) return;
  const night = isNightTime();
  if (!night) {
    for (let i = ships.length - 1; i >= 0; i--) if (ships[i].isGhost && !ships[i].inBoardingLock) ships.splice(i, 1);
  } else if (ships.filter(s => s.isGhost).length < 2 && Math.random() < 0.014) {
    const ang = Math.random() * Math.PI * 2, dist = 1400 + Math.random() * 2400;
    const gx = Math.max(600, Math.min(WORLD_W - 600, player.x + Math.cos(ang) * dist));
    const gy = Math.max(600, Math.min(WORLD_H - 600, player.y + Math.sin(ang) * dist));
    if (!getCollidingLand(gx, gy) && !getShoalLand(gx, gy)) {
      spawnWorldShip({ faction: 'pirates', clsKey: 'ghostship', isGhost: true, x: gx, y: gy, name: td(SHIP_CLASSES.ghostship, 'name'), skipEscorts: true });
    }
  }
};

window.spawnSilverFleetConvoy = function() {
  const existing = ships.find(s => s.isSilverFleet);
  if (existing) return existing;

  const startPorts = PORTS.filter(p => p.id === 'cartagena' || p.id === 'portobelo' || p.id === 'maracaibo');
  const origin = startPorts[Math.floor(Math.random() * startPorts.length)] || PORTS[0];
  const havanna = PORTS.find(p => p.id === 'havanna') || PORTS[2];
  const seaAng = origin.seaAngle !== undefined ? origin.seaAngle : -Math.PI / 2;
  const sx = origin.x + Math.cos(seaAng) * 420, sy = origin.y + Math.sin(seaAng) * 420;

  const flagship = spawnWorldShip({
    faction: 'spain', clsKey: 'galleon', x: sx, y: sy,
    name: 'Nuestra Señora de 1714', isSilverFleet: true, skipEscorts: true
  });
  flagship.hull = 1650; flagship.maxHull = 1650;
  flagship.gold = 1550; flagship.lootGood = 'silver'; flagship.lootAmount = 30;
  flagship.destX = havanna.x + Math.cos(havanna.seaAngle || 0) * 380;
  flagship.destY = havanna.y + Math.sin(havanna.seaAngle || 0) * 380;

  [
    { cls: 'frigate', name: 'San Felipe', ox: 120, oy: -90 },
    { cls: 'frigate', name: 'Santa Teresa', ox: -110, oy: 85 },
    { cls: 'corvette', name: 'Santiago', ox: 110, oy: 95 }
  ].forEach(ec => {
    const guard = spawnWorldShip({ faction: 'spain', clsKey: ec.cls, x: sx + ec.ox, y: sy + ec.oy, name: ec.name, isSilverFleet: true, skipEscorts: true });
    guard.leaderShip = flagship; guard.formationOffset = { x: ec.ox, y: ec.oy };
    guard.destX = flagship.destX; guard.destY = flagship.destY;
  });

  logEvent(`WELT-EVENT 1714: Spanische Schatzgaleone ist von ${origin.name} Richtung Havanna ausgelaufen!`);
  return flagship;
};

window.spawnWorldShip = function(customConfig = null) {
  const wb = getActiveWorldBounds();
  let homePort, destPort, factionKey;
  if (customConfig && customConfig.faction) {
    factionKey = customConfig.faction;
    const facPorts = PORTS.filter(p => p.faction === factionKey);
    homePort = facPorts[Math.floor(Math.random() * facPorts.length)] || PORTS[0];
  } else {
    // Hybrides Welt- & Regional-Spawning: 55% der Schiffe entstehen in belebten Häfen & Seewegen im weiteren Umfeld
    // des Spielers (1450..5600 px – stets außerhalb der direkten Sichtkante!), 45% global über die ganze Karibik!
    let regionalPorts = [];
    if (window.player && Number.isFinite(player.x)) {
      regionalPorts = PORTS.filter(p => {
        const d = Math.hypot(p.x - player.x, p.y - player.y);
        return d >= 1350 && d <= 5800;
      });
    }
    if (regionalPorts.length > 0 && Math.random() < 0.55) {
      homePort = regionalPorts[Math.floor(Math.random() * regionalPorts.length)];
    } else {
      homePort = PORTS[Math.floor(Math.random() * PORTS.length)];
    }
    factionKey = homePort.faction;
  }

  const sameFacPorts = PORTS.filter(p => p.faction === factionKey && p.id !== homePort.id);
  const otherFacPorts = PORTS.filter(p => p.faction !== factionKey);
  if (!customConfig && Math.random() < 0.24 && otherFacPorts.length > 0) destPort = otherFacPorts[Math.floor(Math.random() * otherFacPorts.length)];
  else if (sameFacPorts.length > 0) destPort = sameFacPorts[Math.floor(Math.random() * sameFacPorts.length)];
  else destPort = PORTS[Math.floor(Math.random() * PORTS.length)];

  const fac = FACTIONS[factionKey] || FACTIONS.pirates;
  const homeSeaAng = homePort.seaAngle !== undefined ? homePort.seaAngle : Math.PI / 2;

  let x, y;
  if (customConfig && customConfig.x !== undefined) {
    x = customConfig.x;
    y = customConfig.y;
  } else if (Math.random() < 0.48) {
    // Direkt mitten auf der Handelsroute zwischen Start- und Zielhafen einsetzen (sofern nicht im Sichtfeld des Spielers!),
    // damit auch hohe See & Meerengen sofort belebt sind und sich Schiffe nicht nur an Hafenmolen ballen!
    const routeFrac = 0.18 + Math.random() * 0.64;
    const rx = homePort.x + (destPort.x - homePort.x) * routeFrac + (Math.random() - 0.5) * 420;
    const ry = homePort.y + (destPort.y - homePort.y) * routeFrac + (Math.random() - 0.5) * 420;
    const tooCloseToPlayer = window.player && Math.hypot(rx - player.x, ry - player.y) < 1420;
    if (!tooCloseToPlayer && !getCollidingLand(rx, ry) && !getShoalLand(rx, ry) && !getCollidingCoralReef(rx, ry, 45)) {
      x = rx; y = ry;
    } else {
      x = homePort.x + Math.cos(homeSeaAng) * 420 + (Math.random() - 0.5) * 220;
      y = homePort.y + Math.sin(homeSeaAng) * 420 + (Math.random() - 0.5) * 220;
    }
  } else {
    x = homePort.x + Math.cos(homeSeaAng) * 420 + (Math.random() - 0.5) * 220;
    y = homePort.y + Math.sin(homeSeaAng) * 420 + (Math.random() - 0.5) * 220;
  }
  x = Math.max(250, Math.min(wb.w - 250, x));
  y = Math.max(250, Math.min(wb.h - 250, y));

  const hitLand = getCollidingLand(x, y) || getShoalLand(x, y);
  if (hitLand) {
    const pushAng = Math.atan2(y - hitLand.cy, x - hitLand.cx);
    x = hitLand.cx + Math.cos(pushAng) * 380;
    y = hitLand.cy + Math.sin(pushAng) * 380;
  }

  const isGhost = !!(customConfig && customConfig.isGhost);
  const capitalIds = new Set(['havanna', 'cartagena', 'portroyal', 'antigua', 'martinique', 'willemstad']);
  const isNearCapital = capitalIds.has(homePort.id);
  let clsKey = customConfig && customConfig.clsKey ? customConfig.clsKey : 'sloop';
  if (!customConfig) {
    const r = Math.random();
    if (factionKey === 'spain') {
      clsKey = r < 0.30 ? 'sloop' : (r < 0.56 ? 'brigantine' : (r < 0.78 ? 'flute' : (r < 0.90 ? 'galleon' : (isNearCapital && r > 0.96 ? 'manowar' : 'frigate'))));
    } else if (factionKey === 'england') {
      clsKey = r < 0.28 ? 'sloop' : (r < 0.58 ? 'brigantine' : (r < 0.82 ? 'corvette' : (isNearCapital && r > 0.95 ? 'manowar' : 'frigate')));
    } else if (factionKey === 'france') {
      clsKey = r < 0.28 ? 'sloop' : (r < 0.58 ? 'brigantine' : (r < 0.84 ? 'corvette' : (isNearCapital && r > 0.96 ? 'manowar' : 'frigate')));
    } else if (factionKey === 'netherlands') {
      clsKey = r < 0.42 ? 'flute' : (r < 0.70 ? 'sloop' : (r < 0.90 ? 'brigantine' : 'corvette'));
    } else if (factionKey === 'denmark') {
      clsKey = r < 0.34 ? 'sloop' : (r < 0.66 ? 'brigantine' : (r < 0.90 ? 'corvette' : 'frigate'));
    } else {
      clsKey = r < 0.44 ? 'sloop' : (r < 0.78 ? 'brigantine' : (r < 0.95 ? 'corvette' : 'frigate'));
    }
  }

  const fStats = isGhost ? SHIP_CLASSES.ghostship : getFactionShipStats(clsKey, factionKey);
  const tpl = SHIP_CLASSES[clsKey] || SHIP_CLASSES.sloop;
  const carriedGood = isGhost ? 'silver' : homePort.exports.filter(id => !id.startsWith('cannon_'))[0] || 'sugar';

  const isFemaleCap = !isGhost && (factionKey === 'pirates' ? Math.random() < 0.28 : Math.random() < 0.12);
  const gender = isFemaleCap ? 'f' : 'm';
  const fnPool = isFemaleCap ? FIRST_NAMES_FEMALE : FIRST_NAMES_MALE;
  const fn = fnPool[Math.floor(Math.random() * fnPool.length)];
  const ln = LAST_NAMES[Math.floor(Math.random() * LAST_NAMES.length)];
  const cSeed = Math.floor(Math.random() * 8000) + 10;

  const destSeaAng = destPort.seaAngle !== undefined ? destPort.seaAngle : 0;
  const targetDestX = destPort.x + Math.cos(destSeaAng) * 380;
  const targetDestY = destPort.y + Math.sin(destSeaAng) * 380;

  const newShip = {
    x, y, faction: isGhost ? 'pirates' : factionKey, clsKey, isGhost, gender,
    ghostAbility: isGhost ? 'soul_drain' : null,
    isSilverFleet: !!(customConfig && customConfig.isSilverFleet),
    mustCaptureOnly: !!(customConfig && customConfig.mustCaptureOnly),
    name: customConfig && customConfig.name ? customConfig.name : (isGhost ? td(SHIP_CLASSES.ghostship, 'name') : fStats.name),
    captainName: `${isFemaleCap ? 'Kapitänin' : 'Kapitän'} ${fn} ${ln}`,
    captainSeed: cSeed,
    captainPortraitId: pickPortraitForFactionCaptain(factionKey, cSeed, isGhost, gender),
    isMerchant: customConfig ? false : !!(tpl.isMerchant || (clsKey === 'galleon' && Math.random() < 0.65)),
    isBountyHunter: !!(customConfig && customConfig.isBountyHunter),
    isMissionTarget: !!(customConfig && customConfig.isMissionTarget),
    missionId: customConfig ? customConfig.missionId : null,
    angle: Math.atan2(targetDestY - y, targetDestX - x),
    speed: fStats.baseSpeed * 0.65, angularVel: 0, sailStage: 2,
    combatMode: !!(isGhost || (customConfig && (customConfig.isBountyHunter || customConfig.isMissionTarget))),
    cannonExtendPct: 0, onFire: 0, ghostFire: 0, fireTimer: 0, ghostFireTimer: 0, morale: 85,
    inBoardingLock: false, boardingInvulnTimer: 0,
    baseMaxSpeed: fStats.baseSpeed, baseTurnRate: fStats.turnRate,
    length: fStats.length, width: fStats.width, cannonsPerSide: fStats.cannonsPerSide,
    portCannons: initCannonsArray(fStats.cannonsPerSide),
    stbdCannons: initCannonsArray(fStats.cannonsPerSide),
    portCannonDamage: initCannonsArray(fStats.cannonsPerSide),
    stbdCannonDamage: initCannonsArray(fStats.cannonsPerSide),
    nextPortIndex: 0, nextStbdIndex: 0, portFireDelay: 0, stbdFireDelay: 0, singleFireInterval: 6,
    reloadMax: fStats.reload, dmg: fStats.dmg, ammoType: 'round',
    hull: fStats.hull, maxHull: fStats.hull, sail: fStats.sail, maxSail: fStats.sail,
    crew: fStats.crew, maxCrew: fStats.crew, cargoCap: fStats.cargoCap,
    hullColor: isGhost ? '#052e24' : fac.hullColor,
    sailColor: isGhost ? 'rgba(52, 211, 153, 0.65)' : fac.sailColor,
    flagColor: isGhost ? '#10b981' : fac.color,
    gold: (tpl.gold || 60) + Math.floor(Math.random() * 55),
    lootGood: carriedGood, lootAmount: Math.floor(4 + Math.random() * ((fStats.cargoCap || 40) * 0.25)),
    brokenMasts: 0, rudderJamTimer: 0, surrenderedToPlayer: false, isSmugglerDisguised: false, falseFlag: null,
    destX: targetDestX, destY: targetDestY,
    orbitDir: Math.random() < 0.5 ? 1 : -1,
    leaderShip: null, formationOffset: null, talkActionsDone: {},
    provokedByPlayer: !!(customConfig && (customConfig.isBountyHunter || customConfig.isMissionTarget))
  };

  // v0.7.12: ~18% der freien Piratenschiffe segeln getarnt als Kolonial-Schmuggler unter falscher Flagge (im Fernglas [Z] enttarnbar!)
  if (factionKey === 'pirates' && !isGhost && !customConfig && Math.random() < 0.18) {
    const disguisePool = ['spain', 'england', 'france', 'netherlands', 'denmark'];
    newShip.falseFlag = disguisePool[Math.floor(Math.random() * disguisePool.length)];
    newShip.isSmugglerDisguised = true;
    newShip.smugglerUnmasked = false;
    const smugGoods = ['silk', 'silver', 'spices', 'indigo'];
    newShip.lootGood = smugGoods[Math.floor(Math.random() * smugGoods.length)];
    newShip.lootAmount = Math.max(newShip.lootAmount + 8, Math.round((fStats.cargoCap || 50) * 0.48));
    newShip.gold += 95;
  }

  ships.push(newShip);

  if (factionKey === 'pirates' && !isGhost && (!customConfig || !customConfig.skipEscorts) && ships.length < (window.MAX_WORLD_AI_SHIPS || 88) && Math.random() < 0.32) {
    const ox = -85, oy = -75;
    const corsair = spawnWorldShip({ faction: 'pirates', clsKey: 'sloop', x: x + ox, y: y + oy, name: td(SHIP_CLASSES.sloop, 'name'), skipEscorts: true });
    corsair.leaderShip = newShip; corsair.formationOffset = { x: ox, y: oy };
    corsair.destX = targetDestX; corsair.destY = targetDestY;
  }
  return newShip;
};

window.spawnSeaMonster = function() {
  let x = 2500 + Math.random() * (WORLD_W - 5000);
  let y = 2500 + Math.random() * (WORLD_H - 5000);
  if (getCollidingLand(x, y)) return;
  seaMonsters.push({ x, y, angle: Math.random() * Math.PI * 2, speed: 1.05, hull: 750, maxHull: 750, length: 70, width: 70, attackCooldown: 0, tentaclePhase: Math.random() * 10 });
};


// ============================================================================
// ZUFÄLLIGER BIOM-GENERATOR FÜR ALLE 72 ENTDECKUNGEN & NATUREREIGNISSE!
// ============================================================================
window.placeSingleDiscoveryInBiome = function(def, placedSoFar = []) {
  const realLands = (typeof LANDMASSES !== 'undefined' ? LANDMASSES : []).filter(l => !l.isGhostIsle && l.pts && l.pts.length >= 4);
  const minPortDist = 520;
  const minSelfDist = 580;

  const isFarEnough = (x, y) => {
    if (x < 650 || x > WORLD_W - 650 || y < 650 || y > WORLD_H - 650) return false;
    for (const p of PORTS) {
      if (Math.hypot(p.x - x, p.y - y) < minPortDist) return false;
    }
    for (const fv of FISHING_VILLAGES) {
      if (Math.hypot(fv.x - x, fv.y - y) < 340) return false;
    }
    for (const other of placedSoFar) {
      if (other.id !== def.id && Math.hypot(other.x - x, other.y - y) < minSelfDist) return false;
    }
    return true;
  };

  if (def.biome === 'inland') {
    // Bevorzuge mittelgroße bis große Inseln & Festland für echte Tiefendschungel-Expeditionen
    for (let tries = 0; tries < 260; tries++) {
      const lm = realLands[Math.floor(Math.random() * realLands.length)];
      if (!lm) break;
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      for (const pt of lm.pts) {
        if (pt[0] < minX) minX = pt[0];
        if (pt[0] > maxX) maxX = pt[0];
        if (pt[1] < minY) minY = pt[1];
        if (pt[1] > maxY) maxY = pt[1];
      }
      if ((maxX - minX) < 550 || (maxY - minY) < 550) continue;
      const rx = minX + 140 + Math.random() * Math.max(40, (maxX - minX - 280));
      const ry = minY + 140 + Math.random() * Math.max(40, (maxY - minY - 280));
      if (!isFarEnough(rx, ry)) continue;
      if (!pointInPolygon(rx, ry, lm.pts)) continue;

      // Mindestens 155px Abstand zur Küstenlinie, damit es wirklich im Inselinneren liegt!
      let minCoastD = Infinity;
      for (let i = 0; i < lm.pts.length; i++) {
        const d = Math.hypot(rx - lm.pts[i][0], ry - lm.pts[i][1]);
        if (d < minCoastD) minCoastD = d;
      }
      if (minCoastD >= (tries < 160 ? 185 : 115)) {
        return { x: Math.round(rx), y: Math.round(ry), regionName: lm.name };
      }
    }
    // Sicherer Fallback: Schwerpunkt einer zufälligen Insel
    const fbLand = realLands[Math.floor(Math.random() * realLands.length)] || { cx: 9295, cy: 7071, name: 'Kuba' };
    return { x: Math.round(fbLand.cx), y: Math.round(fbLand.cy), regionName: fbLand.name };
  }

  if (def.biome === 'coast') {
    for (let tries = 0; tries < 240; tries++) {
      const lm = realLands[Math.floor(Math.random() * realLands.length)];
      if (!lm || !lm.pts.length) break;
      const vIdx = Math.floor(Math.random() * lm.pts.length);
      const p0 = lm.pts[vIdx], p1 = lm.pts[(vIdx + 1) % lm.pts.length];
      const mx = (p0[0] + p1[0]) * 0.5;
      const my = (p0[1] + p1[1]) * 0.5;
      // Leicht Richtung Uferkante setzen, damit sowohl Schiff-Fernglas [Z] als auch Landgang es erreicht!
      const inDx = lm.cx - mx, inDy = lm.cy - my;
      const inL = Math.max(1, Math.hypot(inDx, inDy));
      const cx = mx + (inDx / inL) * 18;
      const cy = my + (inDy / inL) * 18;
      if (isFarEnough(cx, cy)) {
        return { x: Math.round(cx), y: Math.round(cy), regionName: lm.name };
      }
    }
  }

  // biome === 'sea': Offener Ozean & Riffzonen (garantiert außerhalb aller Landpolygone!)
  for (let tries = 0; tries < 260; tries++) {
    let sx, sy;
    if (tries < 90 && typeof CORAL_REEFS !== 'undefined' && CORAL_REEFS.length > 0 && Math.random() < 0.42) {
      const rf = CORAL_REEFS[Math.floor(Math.random() * CORAL_REEFS.length)];
      const ang = Math.random() * Math.PI * 2;
      const dist = 95 + Math.random() * 210;
      sx = rf.x + Math.cos(ang) * dist;
      sy = rf.y + Math.sin(ang) * dist;
    } else {
      sx = 900 + Math.random() * (WORLD_W - 1800);
      sy = 900 + Math.random() * (WORLD_H - 1800);
    }
    if (!isFarEnough(sx, sy)) continue;
    let hitsLand = false;
    for (const lm of LANDMASSES) {
      if (pointInPolygon(sx, sy, lm.pts)) { hitsLand = true; break; }
    }
    if (!hitsLand) {
      return { x: Math.round(sx), y: Math.round(sy), regionName: 'Karibische See' };
    }
  }

  return { x: Math.round(4000 + Math.random() * 15000), y: Math.round(4000 + Math.random() * 15000), regionName: 'Offene See' };
};

window.randomizeAllWorldDiscoveries = function() {
  if (typeof DISCOVERY_CATALOG === 'undefined' || typeof DISCOVERY_WONDERS === 'undefined') return;
  const generated = [];
  // Reihenfolge leicht mischen, damit kein festes Muster entsteht
  const shuffled = [...DISCOVERY_CATALOG].sort(() => Math.random() - 0.5);
  for (const tpl of shuffled) {
    const pos = placeSingleDiscoveryInBiome(tpl, generated);
    generated.push({
      ...tpl,
      x: pos.x,
      y: pos.y,
      regionName: pos.regionName,
      _scanProg: 0,
      relocateTimer: tpl.isPhenomenon ? (5400 + Math.floor(Math.random() * 5400)) : 0
    });
  }
  // Nach Katalog-Reihenfolge sortieren für übersichtliche Anzeige in der Entdecker-Gilde, aber mit den neuen Zufallskoordinaten!
  const orderMap = {};
  DISCOVERY_CATALOG.forEach((d, idx) => { orderMap[d.id] = idx; });
  generated.sort((a, b) => (orderMap[a.id] || 0) - (orderMap[b.id] || 0));

  DISCOVERY_WONDERS.splice(0, DISCOVERY_WONDERS.length, ...generated);
};

window.initNewGameFromCreation = function(cState, isMultiplayerSession = false, mpMode = null) {
  fowGrid.fill(0);
  window.treasureAdvState = null;
  window.proximityShouts = [];
  window.waterSplashes = [];
  if (window.spyglassState) {
    spyglassState.active = false;
    spyglassState.lockedShip = null;
    spyglassState.lockedWonder = null;
    spyglassState.scanProgress = 0;
    spyglassState.lookOffsetX = 0;
    spyglassState.lookOffsetY = 0;
    spyglassState.identifiedUids = {};
  }
  if (typeof DISCOVERY_WONDERS !== 'undefined') {
    DISCOVERY_WONDERS.forEach(dw => { dw._scanProg = 0; });
  }

  EXPLORATION_SITES.forEach(s => {
    s.mapBought = false; s.discovered = false; s.looted = false; s.lastReport = '';
    s.forageLeft = 3;
  });

  PORTS.forEach(p => {
    p.faction = p.defaultFaction || p.faction;
    p.fortHp = p.maxFortHp;
    p.sackCooldown = 0;
    p._playerSiegeTick = -99999;
    p.treasureMapBought = false;
    p._layoutCacheKey = null;
    if (p.openWorldX !== undefined) {
      p.x = p.openWorldX; p.y = p.openWorldY;
      p.coastRotation = p.openWorldRot; p.seaAngle = p.openWorldSeaAng;
    }
  });

  FISHING_VILLAGES.forEach(fv => { fv.crewAvail = fv.maxCrewAvail; fv.foodStock = 14; fv.raidCooldown = 0; });
  window.sinkingWrecks = [];
  window.worldCombatTexts = [];

  LANDMASSES.forEach((land, idx) => buildOrganicLandmass(land, idx, WORLD_W, WORLD_H));
  DM_ARENA_ISLANDS.forEach((land, idx) => buildOrganicLandmass(land, idx + 100, DM_WORLD_W, DM_WORLD_H));
  alignPortsAndVillagesToCoastline();
  LANDMASSES.forEach(land => ensureLandTerracesCarvedForPorts(land));
  if (!isMultiplayerSession || mpMode === 'open_world') {
    randomizeAllWorldDiscoveries();
  }

  if (isMultiplayerSession && mpMode === 'deathmatch') {
    const dmPort = PORTS[0];
    dmPort.x = 2400; dmPort.y = 2440;
    dmPort.seaAngle = Math.PI / 2; dmPort.coastRotation = 0;
    dmPort._layoutCacheKey = null;
  }

  const capNameTrim = (cState.capName || 'Kapitän Edward Hawke').replace(/[<>"]/g, '').trim() || 'Kapitän Edward Hawke';
  const lowerCapName = capNameTrim.toLowerCase();
  const isCooperCheat = !isMultiplayerSession && lowerCapName.includes('cooper team');
  const isWololoCheat = !isMultiplayerSession && (!!cState.sandboxWololo || lowerCapName.includes('wololo'));
  window.wololoUnlocked = isWololoCheat;

  const chosenWorldMode = cState.worldMode || 'realistic';
  let chosenPortraitId = cState.portraitId || 'freibeuter:4';
  if (chosenWorldMode !== 'mythology' && String(chosenPortraitId).startsWith('geister:')) chosenPortraitId = 'freibeuter:4';
  const startsWithSpectralPortrait = chosenWorldMode === 'mythology' && String(chosenPortraitId).startsWith('geister:');

  const capRels = {};
  NAMED_CAPTAINS.forEach(nc => { capRels[nc.id] = nc.baseRelation || 0; });

  const nassau = PORTS[0];
  const nassauSeaAng = nassau.seaAngle !== undefined ? nassau.seaAngle : Math.PI / 2;

  game = {
    isMultiplayer: !!isMultiplayerSession,
    mpMode: mpMode || null,
    isGameOver: false,
    worldMode: chosenWorldMode,
    wololoEnabled: isWololoCheat,
    isSandboxMode: isWololoCheat,
    gold: isCooperCheat ? 100000 : 380,
    reputation: 0,
    conqueredPorts: {},
    fleetOrder: 'formation',
    fleetAmmo: 'round',
    fleetCeaseFire: false,
    playerFocusTarget: null,
    customWaypoint: null,
    mapWaypoint: null,
    logbook: [],
    visitedPortsLog: {},
    discoveries: {
      found: {},
      turnedIn: {},
      mapMilestoneClaimed: 0,
      worldCoords: DISCOVERY_WONDERS.map(dw => ({ id: dw.id, x: dw.x, y: dw.y, regionName: dw.regionName || '', relocateTimer: dw.relocateTimer || 0 }))
    },
    unlockedTitles: {},
    stats: {
      tradeVolumeGold: 0,
      shipsBoarded: 0,
      shipsSunk: 0,
      portsConquered: 0,
      silverFleetDefeated: 0,
      landPortEntries: 0,
      inlandWondersFound: 0,
      cannonballsFired: 0,
      cannonHits: 0,
      salutesFired: 0,
      distanceSailedNm: 0,
      reefHits: 0,
      plunderGoldEarned: 0
    },
    awayParty: { active: false, x: 0, y: 0, vx: 0, vy: 0, angle: Math.PI * 0.5, size: 10, anchorWatch: 10, shipAnchorX: 0, shipAnchorY: 0, stepDist: 0, encounterCooldown: 0 },
    activePassenger: null,
    allegianceCooldownUntil: 0,
    paused: false,
    time: 0,
    worldTick: 0,
    timeOfDay: 0.35,
    nightAlpha: 0,
    windAngle: -Math.PI * 0.45,
    windSpeed: 1.10,
    fogIntensity: 0,
    targetFogIntensity: 0,
    fogTier: 0,
    fogTimer: 1200,
    bountyCooldown: 2400,
    silverFleetTimer: 3200,
    activeMission: null,
    allegiance: null,
    captainRelations: capRels,
    enclaveOfficers: (chosenWorldMode === 'mythology' || isWololoCheat) ? [
      generateEnclaveGhostOfficer(0), generateEnclaveGhostOfficer(1),
      generateEnclaveGhostOfficer(2), generateEnclaveGhostOfficer(3)
    ] : [],
    ownedPorts: [],
    tradeConvoys: [],
    hideout: {
      foundedPlotId: null,
      customBaseName: '',
      bankGold: 0,
      storedCargo: {},
      recruitsAvail: 0,
      stationedOfficers: [],
      upgrades: { warehouse: 0, tavern: 0, careenage: 0 },
      buildings: null
    },
    rep: { england: 0, spain: -15, france: 0, netherlands: 5, denmark: 5, pirates: 25 },
    rankPts: { england: 0, spain: 0, france: 0, netherlands: 0, denmark: 0, pirates: 15 },
    captain: {
      name: capNameTrim,
      activeTitle: null,
      gender: cState.gender || detectCharacterGender(capNameTrim),
      isGhostCaptain: startsWithSpectralPortrait,
      voodooPowers: [],
      inventory: { owned: [], equipped: { blade: null, pistol: null, coat: null, relic: null } },
      level: 1, xp: 0, xpNext: 100,
      skillPoints: 1, perkPoints: 0,
      trait: cState.chosenTrait || 'drifter',
      perks: [],
      portraitSeed: cState.portraitSeed || 42,
      portraitId: chosenPortraitId,
      svg: renderPortraitSprite(chosenPortraitId, startsWithSpectralPortrait),
      skills: { ...(cState.skills || { gunnery: 1, seamanship: 1, commerce: 1, leadership: 1, survival: 1 }) }
    }
  };

  ensureHideoutStructure();
  wind = { angle: -Math.PI * 0.45, targetAngle: -Math.PI * 0.45, speed: 1.10, targetSpeed: 1.0, changeTimer: 1000 };

  player = {
    x: nassau.x + Math.cos(nassauSeaAng) * 320,
    y: nassau.y + Math.sin(nassauSeaAng) * 320,
    name: td(SHIP_CLASSES.sloop, 'name'),
    shipName: td(SHIP_CLASSES.sloop, 'name'),
    clsKey: 'sloop', shipFaction: 'pirates', faction: 'player',
    isGhostShip: false, hasGhostVisual: startsWithSpectralPortrait, ghostAbility: null,
    falseFlag: null, disguiseFaction: null, figurehead: null, ownedFigureheads: [],
    activePet: null, ownedPets: [], rats: 0.85, jettisonPickupCooldown: 0, _pendingJettisonDrops: [],
    rationLevel: 'normal', crewFocus: 0, hullSpaceShift: 0, extraOfficerCabins: 0, makeshiftRepairActive: false,
    shoreForageCooldowns: {},
    inBoardingLock: false, boardingInvulnTimer: 0,
    angle: nassauSeaAng, speed: 0.4, angularVel: 0, rudder: 0, sailSetting: 2, sailStage: 2,
    combatMode: false, fireCadence: 'single',
    modeTransitionTimer: 0, modeTransitionMax: 180, targetCombatMode: false, cannonExtendPct: 0,
    specialEquipment: null, ownedSpecialEquipment: [], specialEquipCooldown: 0, speedBoostTimer: 0, sniperCooldown: 0,
    ramCooldown: 0, groundedTimer: 0, onFire: 0, ghostFire: 0, fireTimer: 0, ghostFireTimer: 0, mutinyTimer: 0,
    disease: null, woundedCrew: 0, prisoners: 0,
    prisonersByFaction: { england: 0, spain: 0, france: 0, netherlands: 0, denmark: 0, pirates: 0 },
    baseMaxSpeed: SHIP_CLASSES.sloop.baseSpeed,
    baseTurnRate: SHIP_CLASSES.sloop.turnRate,
    length: 52, width: 19, cannonsPerSide: 3,
    portCannons: initCannonsArray(3), stbdCannons: initCannonsArray(3),
    portCannonDamage: initCannonsArray(3), stbdCannonDamage: initCannonsArray(3),
    nextPortIndex: 0, nextStbdIndex: 0, singleFireInterval: 6, portFireDelay: 0, stbdFireDelay: 0,
    reloadMax: SHIP_CLASSES.sloop.reload, ammoType: 'round', baseDamage: 11, rangeBonus: 1.0,
    hull: 260, baseMaxHull: 280, maxHull: 280, sail: 195, maxSail: 210,
    crew: 24, baseMaxCrew: 44, maxCrew: 44, morale: 80, supplyTimer: 0, baseCargoCap: 65,
    cargo: {
      food: 9, rum: 7, medicine: 2, timber: 5, canvas: 4,
      sugar: 0, cotton: 0, coffee: 0, tobacco: 0, spices: 0, indigo: 0, silk: 0, silver: 0,
      cannon_6pdr: 6, cannon_12pdr: 0, cannon_18pdr: 0, cannon_32pdr: 0, cannon_ghost_18: 0, cannon_ghost_36: 0
    },
    armory: { leather: 8, cuirass: 0, cutlass: 10, rapier: 0, pistol: 6, musket: 0 },
    officers: [], fleet: [],
    skillCooldowns: { salvo: 0, repair: 0 },
    upgrades: { cannons: 0, reload: 0, damage: 0, sails: 0, hull: 0, cargo: 0 }
  };

  camera = {
    x: player.x, y: player.y,
    zoom: 1.0, targetZoom: 1.0,
    pitch: 0.62, targetPitch: 0.62,
    orbitOffset: 0, targetOrbitOffset: 0,
    viewPreset: 0,
    shake: 0
  };
  syncCameraHudButton();

  populatePortTavernsAndMissions();
  recalculateFactionTerritories();
  initStormsAndWhirlpools();
  spawnRandomWhirlpool();
  game.whirlpools = whirlpools;

  ships = []; remotePlayers = {}; seaMonsters = []; bullets = []; floatingBarrels = []; flotsam = []; particles = []; wakes = []; windStreaks = [];

  const wb = getActiveWorldBounds();
  for (let i = 0; i < 95; i++) {
    windStreaks.push({ x: Math.random() * wb.w, y: Math.random() * wb.h, len: 45 + Math.random() * 65 });
  }

  if (!isMultiplayerSession || mpMode === 'open_world') {
    spawnNamedCaptains();
    window._worldSpatialGrid = null;
    ensureWorldSpatialGrid();
    for (let i = 0; i < 72; i++) spawnWorldShip();
    if (game.worldMode === 'mythology') for (let i = 0; i < 5; i++) spawnSeaMonster();
    if (!isMultiplayerSession && window.initHornigoldTutorial) initHornigoldTutorial();
  }

  updateFogOfWar(true);
  recalcPlayerDerivedStats();
  rebuildCannonPips();
  renderOfficerHudBar();
  syncFleetOrdersUI();
  applyLanguageToStaticDOM();
  updateHUD();
};

window.clampCrewEquipmentToCrewSize = function() {
  if (!player || !player.armory) return;
  const maxMen = Math.max(1, Math.ceil(player.crew));
  player.armory.cuirass = Math.min(maxMen, player.armory.cuirass || 0);
  player.armory.leather = Math.min(maxMen - player.armory.cuirass, player.armory.leather || 0);
  player.armory.rapier = Math.min(maxMen, player.armory.rapier || 0);
  player.armory.cutlass = Math.min(maxMen - player.armory.rapier, player.armory.cutlass || 0);
  player.armory.musket = Math.min(maxMen, player.armory.musket || 0);
  player.armory.pistol = Math.min(maxMen - player.armory.musket, player.armory.pistol || 0);
};

window.resetPlayerShipUpgradesOnDestruction = function() {
  const baseTpl = getFactionShipStats(player.clsKey || 'sloop', player.shipFaction || 'pirates');
  player.upgrades = { cannons: 0, reload: 0, damage: 0, sails: 0, hull: 0, cargo: 0 };
  player.hullSpaceShift = 0;
  player.extraOfficerCabins = 0;
  if (!(game.captain && game.captain.isGhostCaptain) && !player.isGhostShip) player.hasGhostVisual = false;
  player.cannonsPerSide = baseTpl.cannonsPerSide;
  player.portCannons = initCannonsArray(baseTpl.cannonsPerSide);
  player.stbdCannons = initCannonsArray(baseTpl.cannonsPerSide);
  player.portCannonDamage = initCannonsArray(baseTpl.cannonsPerSide);
  player.stbdCannonDamage = initCannonsArray(baseTpl.cannonsPerSide);
  player.length = baseTpl.length; player.width = baseTpl.width;
  player.reloadMax = baseTpl.reload; player.baseDamage = baseTpl.dmg; player.rangeBonus = 1.0;
  player.maxSail = baseTpl.sail; player.baseMaxSpeed = baseTpl.baseSpeed;
  player.baseMaxHull = baseTpl.hull; player.baseCargoCap = baseTpl.cargoCap; player.baseMaxCrew = baseTpl.crew;
  player.specialEquipment = null;
  player.figurehead = null;
  recalcPlayerDerivedStats();
  rebuildCannonPips();
};

window.recalcPlayerDerivedStats = function() {
  const mods = getOfficerModifiers();
  const careenageLvl = (game.hideout && game.hideout.foundedPlotId && getHideoutBuildingLevel) ? getHideoutBuildingLevel('careenage') : 0;
  const careenageMult = 1 + careenageLvl * 0.08;
  const keelBonus = hasCaptainPerk('perk_iron_keel') ? 75 : 0;
  const shift = player.hullSpaceShift || 0;
  const maxEx = window.getShipMaxExtraOfficerCabins ? getShipMaxExtraOfficerCabins(player.clsKey) : 0;
  const extraCab = Math.max(0, Math.min(maxEx, player.extraOfficerCabins || 0));
  player.extraOfficerCabins = extraCab;

  player.maxHull = Math.max(120, Math.round((player.baseMaxHull + (mods.hullBonus || 0) + keelBonus) * careenageMult));
  player.hull = Math.min(player.hull, player.maxHull);
  player.maxCrew = Math.max(12, player.baseMaxCrew + Math.round(mods.crewCapBonus || 0) - shift * 8 - extraCab * (typeof EXTRA_CABIN_CREW_COST !== 'undefined' ? EXTRA_CABIN_CREW_COST : 10));
  player.crew = Math.min(player.crew, player.maxCrew);
  player.woundedCrew = Math.min(Math.max(0, player.crew - 2), player.woundedCrew || 0);
  clampCrewEquipmentToCrewSize();
};

window.pointInPolygon = function(x, y, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const xi = pts[i][0], yi = pts[i][1];
    const xj = pts[j][0], yj = pts[j][1];
    const intersect = ((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / (yj - yi + 0.0001) + xi);
    if (intersect) inside = !inside;
  }
  return inside;
};

window.getCollidingLand = function(x, y, useStrictCoast = false) {
  const sg = ensureWorldSpatialGrid();
  const c = Math.floor(x / sg.cell), r = Math.floor(y / sg.cell);
  if (c < 0 || c >= sg.cols || r < 0 || r >= sg.rows) return null;
  const bucket = sg.landCells[r * sg.cols + c];
  if (!bucket) return null;
  for (let i = 0; i < bucket.length; i++) {
    const land = bucket[i];
    if (land.isGhostIsle && (!game || game.worldMode !== 'mythology')) continue;
    if (x >= land.bbox.minX && x <= land.bbox.maxX && y >= land.bbox.minY && y <= land.bbox.maxY) {
      const poly = (!useStrictCoast && land.collisionPts) ? land.collisionPts : land.pts;
      if (pointInPolygon(x, y, poly)) return land;
    }
  }
  return null;
};

window.getShoalLand = function(x, y) {
  const sg = ensureWorldSpatialGrid();
  const c = Math.floor(x / sg.cell), r = Math.floor(y / sg.cell);
  if (c < 0 || c >= sg.cols || r < 0 || r >= sg.rows) return null;
  const bucket = sg.landCells[r * sg.cols + c];
  if (!bucket) return null;
  for (let i = 0; i < bucket.length; i++) {
    const land = bucket[i];
    if (land.isGhostIsle && (!game || game.worldMode !== 'mythology')) continue;
    if (x >= land.bbox.minX - 65 && x <= land.bbox.maxX + 65 && y >= land.bbox.minY - 65 && y <= land.bbox.maxY + 65) {
      if (land.shoalPts && pointInPolygon(x, y, land.shoalPts)) return land;
    }
  }
  return null;
};

window.getCargoTotal = function() {
  if (!player || !player.cargo) return 0;
  let goodsSum = 0, totalCannonsOwned = 0;
  for (const [k, v] of Object.entries(player.cargo)) {
    if (k.startsWith('cannon_')) totalCannonsOwned += v;
    else goodsSum += v;
  }
  const mountedSlots = (player.cannonsPerSide || 3) * 2;
  return goodsSum + Math.max(0, totalCannonsOwned - mountedSlots) + Math.floor(player.prisoners || 0);
};

window.getCargoWeightFactor = function() {
  let weightedSum = (player.prisoners || 0) * 1.1;
  let spareCannonAllowance = (player.cannonsPerSide || 3) * 2;
  GOODS.forEach(g => {
    let qty = player.cargo[g.id] || 0;
    if (qty > 0) {
      if (g.isCannon) {
        const mountedHere = Math.min(qty, spareCannonAllowance);
        spareCannonAllowance -= mountedHere;
        qty -= mountedHere;
      }
      if (qty > 0) weightedSum += qty * (g.weight || 1.0);
    }
  });
  const tpl = (player && SHIP_CLASSES[player.clsKey]) || SHIP_CLASSES.sloop;
  const weightSens = tpl.weightPenaltyMult !== undefined ? tpl.weightPenaltyMult : 1.0;
  return Math.max(0.62, 1.0 - Math.min(1.25, weightedSum / Math.max(25, getMaxCargo())) * 0.30 * weightSens);
};

window.getMaxCargo = function() {
  const mods = getOfficerModifiers();
  const shift = (player && player.hullSpaceShift) || 0;
  const maxEx = (player && window.getShipMaxExtraOfficerCabins) ? getShipMaxExtraOfficerCabins(player.clsKey) : 0;
  const extraCab = Math.max(0, Math.min(maxEx, (player && player.extraOfficerCabins) || 0));
  const fleetCargo = (player.fleet || []).reduce((sum, esc) => sum + (esc.cargoCap || 40), 0);
  return Math.max(20, player.baseCargoCap + fleetCargo + Math.round(mods.cargoBonus || 0) + shift * 12 - extraCab * (typeof EXTRA_CABIN_CARGO_COST !== 'undefined' ? EXTRA_CABIN_CARGO_COST : 12));
};

// v0.7.10 Runtime-Bridges fuer externe Module (`audio.js` & `skilltrees.js`):
(function installV0710ExternalModuleBridges() {
  if (window.AudioContext || window.webkitAudioContext) {
    const ACProto = (window.AudioContext || window.webkitAudioContext).prototype;
    if (ACProto && !ACProto._bd1714NoisePatched) {
      const origCreateBuffer = ACProto.createBuffer;
      const noiseCache = new Map();
      ACProto.createBuffer = function(channels, length, sampleRate) {
        if (channels === 1 && length > 512 && length <= sampleRate * 2.2) {
          const key = `${sampleRate}_${length}`;
          let cached = noiseCache.get(key);
          if (!cached) {
            cached = origCreateBuffer.call(this, channels, length, sampleRate);
            const ch = cached.getChannelData(0);
            for (let i = 0; i < ch.length; i++) ch[i] = Math.random() * 2 - 1;
            if (noiseCache.size > 16) noiseCache.clear();
            noiseCache.set(key, cached);
          }
          return cached;
        }
        return origCreateBuffer.call(this, channels, length, sampleRate);
      };
      ACProto._bd1714NoisePatched = true;
    }
  }

  if (window.SoundFX && typeof SoundFX.play === 'function' && !SoundFX._bd1714AliasPatched) {
    const origPlay = SoundFX.play.bind(SoundFX);
    SoundFX.play = function(key, ...rest) {
      const mapped = key === 'victory' ? 'horn' : (key === 'defeat' ? 'hit' : key);
      return origPlay(mapped, ...rest);
    };
    SoundFX._bd1714AliasPatched = true;
  }

  if (typeof window.ensureSkillTreesState === 'function' && !window.ensureSkillTreesState._bd1714Patched) {
    const origEnsure = window.ensureSkillTreesState;
    const initOffFields = (o) => {
      if (!o || typeof o !== 'object') return;
      if (o.level === undefined) o.level = 1;
      if (o.xp === undefined) o.xp = 0;
      if (o.xpNext === undefined) o.xpNext = 120;
      if (o.skillPoints === undefined) o.skillPoints = 0;
      if (!Array.isArray(o.unlockedSkills)) o.unlockedSkills = [];
    };
    window.ensureSkillTreesState = function(...args) {
      const res = origEnsure.apply(this, args);
      if (window.game) {
        (game.ownedPorts || []).forEach(op => (op.stationedOfficers || []).forEach(initOffFields));
        (game.tradeConvoys || []).forEach(cv => {
          if (cv.merchantOfficer) initOffFields(cv.merchantOfficer);
          (cv.ships || []).forEach(sh => { if (sh.captainOfficer) initOffFields(sh.captainOfficer); });
        });
      }
      return res;
    };
    window.ensureSkillTreesState._bd1714Patched = true;
  }

  if (typeof window.getAllSkillTreeModifiers === 'function' && !window.getAllSkillTreeModifiers._bd1714Patched) {
    const origGetTreeMods = window.getAllSkillTreeModifiers;
    window.getAllSkillTreeModifiers = function(...args) {
      if (!window.player || !Array.isArray(player.officers)) return origGetTreeMods.apply(this, args);
      const savedOfficers = player.officers;
      const cabinOnly = window.getFlagshipCabinOfficers ? getFlagshipCabinOfficers() : savedOfficers;
      const seenRoles = new Set();
      const deduped = [];
      for (const off of cabinOnly) {
        if (off.roleId && seenRoles.has(off.roleId)) continue;
        if (off.roleId) seenRoles.add(off.roleId);
        deduped.push(off);
      }
      player.officers = deduped;
      try {
        return origGetTreeMods.apply(this, args);
      } finally {
        player.officers = savedOfficers;
      }
    };
    window.getAllSkillTreeModifiers._bd1714Patched = true;
  }

  // v0.7.12 Skilltree-Sicherheitsabfrage, Respec-Helfer & aktive Keystone-Signaturpruefung!
  window.hasActiveKeystoneKeyword = function(keyword) {
    if (!window.game || !game.captain) return false;
    const kw = String(keyword || '').toLowerCase();
    const checkArr = (arr) => Array.isArray(arr) && arr.some(id => String(id).toLowerCase().includes(kw));
    if (checkArr(game.captain.unlockedSkills)) return true;
    const cabOffs = window.getFlagshipCabinOfficers ? getFlagshipCabinOfficers() : ((window.player && player.officers) || []);
    return cabOffs.some(o => checkArr(o.unlockedSkills));
  };

  window.countTotalSpentDoctrineAndTreePoints = function() {
    if (!window.game || !game.captain) return 0;
    let total = Array.isArray(game.captain.perks) ? game.captain.perks.length : 0;
    if (Array.isArray(game.captain.unlockedSkills)) total += game.captain.unlockedSkills.length;
    if (window.player && Array.isArray(player.officers)) {
      player.officers.forEach(o => { if (Array.isArray(o.unlockedSkills)) total += o.unlockedSkills.length; });
    }
    return total;
  };

  window.respecCaptainAndOfficersAtPalace = function(costGold = 450) {
    if (!window.game || !window.player || game.gold < costGold) return;
    const spent = window.countTotalSpentDoctrineAndTreePoints();
    if (spent <= 0) return;

    game.gold -= costGold;
    const cap = game.captain;
    if (Array.isArray(cap.perks) && cap.perks.length > 0) {
      cap.perkPoints = (cap.perkPoints || 0) + cap.perks.length;
      cap.perks = [];
    }
    if (Array.isArray(cap.unlockedSkills) && cap.unlockedSkills.length > 0) {
      // Jedes freigeschaltete Skilltree-Talent erstattet seinen Punkt sauber zurueck
      cap.skillPoints = (cap.skillPoints || 0) + cap.unlockedSkills.length;
      cap.unlockedSkills = [];
    }
    const refundOff = (o) => {
      if (!o || !Array.isArray(o.unlockedSkills) || o.unlockedSkills.length === 0) return;
      o.skillPoints = (o.skillPoints || 0) + o.unlockedSkills.length;
      o.unlockedSkills = [];
    };
    (player.officers || []).forEach(refundOff);
    (game.ownedPorts || []).forEach(op => (op.stationedOfficers || []).forEach(refundOff));

    if (window.SoundFX) SoundFX.play('coin');
    recalcPlayerDerivedStats();
    renderOfficerHudBar();
    updateHUD();
    showInGameNotice(tr(
      'Doktrin & Skilltrees zurückgesetzt – alle Perk- und Talentpunkte wurden erstattet!',
      'Doctrines & Skilltrees reset – all Perk and Talent points refunded!'
    ), false);
    if (document.getElementById('portOverlay') && document.getElementById('portOverlay').classList.contains('active') && window.renderPortModal) renderPortModal();
    if (document.getElementById('captainOverlay') && document.getElementById('captainOverlay').classList.contains('active') && window.renderCaptainModal) renderCaptainModal();
  };

})();

// Laufzeit-Textbereiniger fuer externe Module (skilltrees.js, ship_pets_rats.js, mp_client.js):
// Garantiert 0,0 % Emojis / Piktogramme im gesamten Spiel-DOM!
(function installZeroEmojiDomSanitizer() {
  const EMOJI_STRIP_RE = /[\u2190-\u2BFF\uFE0F\u200D\u{1F000}-\u{1FAFF}]/gu;
  const cleanTextNode = (tNode) => {
    const v = tNode.nodeValue;
    if (!v || !EMOJI_STRIP_RE.test(v)) return;
    EMOJI_STRIP_RE.lastIndex = 0;
    tNode.nodeValue = v
      .replace(/(\d)\s*\u{1FA99}/gu, '$1 G')
      .replace(EMOJI_STRIP_RE, '')
      .replace(/ {2,}/g, ' ');
  };
  const sweepSubtree = (root) => {
    if (!root) return;
    if (root.nodeType === 3) { cleanTextNode(root); return; }
    if (root.nodeType !== 1) return;
    const tag = root.nodeName;
    if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'CANVAS') return;
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
    let n;
    while ((n = w.nextNode())) cleanTextNode(n);
  };
  window.addEventListener('DOMContentLoaded', () => {
    sweepSubtree(document.body);
    const hudSkip = new Set(['hullText','sailText','crewText','moraleText','knotsText','clockText','goldText','cargoText','supplyDaysText','portPips','stbdPips']);
    const mo = new MutationObserver((muts) => {
      for (let i = 0; i < muts.length; i++) {
        const m = muts[i];
        if (m.target && m.target.id && hudSkip.has(m.target.id)) continue;
        const added = m.addedNodes;
        for (let j = 0; j < added.length; j++) sweepSubtree(added[j]);
      }
    });
    mo.observe(document.body, { childList: true, subtree: true });
  });
})();
