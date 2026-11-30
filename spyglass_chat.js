// ============================================================================
// spyglass_chat.js - 1. Historisches 1714-Messing-Fernglas [Taste Z] inkl.
//                       starkem Teleskop-Zoom (bis 3.6×), taktischer Zeitlupe,
//                       360°-Kamerakorrektur, Glaslinsen-Brechung & Kompassring!
//                    2. Sprachrohr-Textchat, Kontaktanfrage [U] & WebRTC-Voice
// ============================================================================

window.spyglassState = {
  active: false,
  magZoom: 2.45,
  lockedShip: null,
  lockedWonder: null,
  scanProgress: 0,
  identifiedUids: {},
  lookOffsetX: 0,
  lookOffsetY: 0
};

window.proximityShouts = [];
window.incomingHailRequest = null;

// Taktische Zeitlupe (28% Geschwindigkeit), solange man im Einzelspieler durchs Fernrohr blickt!
window.getSpyglassTimeScale = function() {
  if (window.spyglassState && spyglassState.active && window.game && !game.isMultiplayer) {
    return 0.28;
  }
  return 1.0;
};

function getShipUniqueKey(ship) {
  if (!ship) return '';
  if (!ship._spyUid) {
    ship._spyUid = ship.sessionId || ship.uid || ('npc_' + Math.round(ship.x) + '_' + Math.round(ship.y) + '_' + Math.floor(Math.random() * 99999));
  }
  return ship._spyUid;
}

// Exakte Projektion von Bildschirm- auf Weltkoordinaten inkl. 360°-MMB-Orbit und Neigung
window.screenToWorldSpyglass = function(sx, sy, canvasEl) {
  const ct = window.getCurrentCameraTransform ? getCurrentCameraTransform() : { tilt: 0.62, rot: 0 };
  const z = (window.camera && Number.isFinite(camera.zoom)) ? camera.zoom : 1.0;
  const ux = (sx - canvasEl.width * 0.5) / z;
  const uy = (sy - canvasEl.height * 0.5) / (z * ct.tilt);
  const cosR = Math.cos(-ct.rot);
  const sinR = Math.sin(-ct.rot);
  return {
    x: camera.x + (ux * cosR - uy * sinR),
    y: camera.y + (ux * sinR + uy * cosR)
  };
};

window.isShipIdentifiedByPlayer = function(ship) {
  if (!ship) return false;
  if (ship === window.player || ship.faction === 'player') return true;
  if (ship.isSilverFleet || ship.isMissionTarget || ship.isBountyHunter) return true;
  if (window.player && Math.hypot(ship.x - player.x, ship.y - player.y) < 330) return true;
  return !!window.spyglassState.identifiedUids[getShipUniqueKey(ship)];
};

// Ermittelt die Aufklaerungs-Stufe (0..3+) anhand des besten Ausguck-Offiziers / Scharfschuetzen an Bord!
window.getSpyglassIntelInfo = function() {
  if (!window.player || !window.game) return { tier: 0, bestLevel: 0, officerName: null };
  const cabOffs = window.getFlagshipCabinOfficers ? getFlagshipCabinOfficers() : (player.officers || []);
  let bestLevel = 0;
  let officerName = null;
  for (let i = 0; i < cabOffs.length; i++) {
    const o = cabOffs[i];
    if (o && (o.roleId === 'lookout' || o.roleId === 'sharpshooter')) {
      const lvl = Math.max(1, Number(o.level) || 1);
      if (lvl > bestLevel) {
        bestLevel = lvl;
        officerName = o.name;
      }
    }
  }
  // Legendäres Kapitäns-Fernrohr (Relikt) oder Geisterjäger-Perk gewährt +1 Analyse-Stufe!
  const hasRelicGlass = !!(game.captain && game.captain.inventory && game.captain.inventory.equipped && game.captain.inventory.equipped.relic === 'relic_spyglass');
  const hasGhostHunter = !!(window.hasCaptainPerk && hasCaptainPerk('perk_ghost_hunter'));
  const bonusTier = (hasRelicGlass ? 1 : 0) + (hasGhostHunter && bestLevel === 0 ? 1 : 0);
  const effectiveLvl = bestLevel + bonusTier;
  const tier = Math.min(3, effectiveLvl);
  return { tier, bestLevel: effectiveLvl, rawOfficerLevel: bestLevel, officerName };
};

window.toggleSpyglass = function(forceState) {
  if (!window.game || !window.player || isAnyModalOverlayOpen()) return;
  const next = forceState !== undefined ? forceState : !spyglassState.active;
  spyglassState.active = next;

  if (next) {
    camera.preSpyZoom = camera.targetZoom || camera.zoom || 1.0;
    spyglassState.magZoom = Math.max(2.75, camera.preSpyZoom * 2.05);
    spyglassState.magZoom = Math.min(5.20, spyglassState.magZoom);
    camera.targetZoom = spyglassState.magZoom;
    SoundFX.play('spyglass');
  } else {
    camera.targetZoom = Math.min(2.80, camera.preSpyZoom || 1.0);
    spyglassState.lookOffsetX = 0;
    spyglassState.lookOffsetY = 0;
    spyglassState.lockedShip = null;
    spyglassState.lockedWonder = null;
    spyglassState.scanProgress = 0;
  }
  const btn = document.getElementById('spyglassBtn');
  if (btn) btn.classList.toggle('active', next);
};

window.updateSpyglassSimulation = function(canvas, mouse, dtScale) {
  // Verhindert den alten Doppelaufruf aus stepFixedSimulation() (ohne dtScale-Parameter):
  // Wird exakt einmal pro Frame aus loop(now) mit ungedrosseltem 60Hz-dtScale ausgeführt!
  if (dtScale === undefined) return;
  const dt = Math.max(0, Math.min(6, Number(dtScale) || 0));
  if (dt <= 0) return;

  // Nicht anvisierte Naturwunder verlieren ihren Scan-Fortschritt langsam wieder (auch bei abgesetztem Glas)
  const decayWonderScansExcept = (activeWonder) => {
    if (typeof DISCOVERY_WONDERS === 'undefined' || !window.game || !game.discoveries || !game.discoveries.found) return;
    for (const dw of DISCOVERY_WONDERS) {
      if (dw === activeWonder || game.discoveries.found[dw.id]) continue;
      if ((dw._scanProg || 0) > 0) {
        dw._scanProg = Math.max(0, dw._scanProg - 0.55 * dt);
      }
    }
  };

  if (!spyglassState.active || !window.player) {
    const damp = Math.pow(0.84, dt);
    spyglassState.lookOffsetX *= damp;
    spyglassState.lookOffsetY *= damp;
    decayWonderScansExcept(null);
    return;
  }

  const ct = window.getCurrentCameraTransform ? getCurrentCameraTransform() : { tilt: 0.62, rot: 0 };
  const dxNorm = ((mouse.x || canvas.width * 0.5) - canvas.width * 0.5) / (canvas.width * 0.5);
  const dyNorm = ((mouse.y || canvas.height * 0.5) - canvas.height * 0.5) / (canvas.height * 0.5);

  // Schwenk-Offset korrekt in die gedrehte 2.5D-Welt transformieren (Hz-unabhängiges Smoothing!)
  const panRange = 640;
  const localX = dxNorm * panRange;
  const localY = (dyNorm * panRange) / Math.max(0.52, ct.tilt);
  const cosR = Math.cos(-ct.rot);
  const sinR = Math.sin(-ct.rot);
  const targetOffX = localX * cosR - localY * sinR;
  const targetOffY = localX * sinR + localY * cosR;

  const panAlpha = 1 - Math.pow(1 - 0.11, dt);
  spyglassState.lookOffsetX += (targetOffX - spyglassState.lookOffsetX) * panAlpha;
  spyglassState.lookOffsetY += (targetOffY - spyglassState.lookOffsetY) * panAlpha;

  const wp = screenToWorldSpyglass(mouse.x || canvas.width * 0.5, mouse.y || canvas.height * 0.5, canvas);
  const worldMouseX = wp.x;
  const worldMouseY = wp.y;

  const mods = getOfficerModifiers();
  const dStats = window.getCaptainDuelStats ? getCaptainDuelStats() : { spyBonus: 0 };
  const scanStep = 1.75 * (1 + (mods.spyglassSpeed || 0) + (dStats.spyBonus || 0)) * dt;

  // 1. NATURWUNDER & RUINEN PER FERNGLAS ENTDECKEN
  if (typeof DISCOVERY_WONDERS !== 'undefined' && !(game.isMultiplayer && game.mpMode === 'deathmatch')) {
    ensureShipAndCaptainInventory();
    let matchedWonder = null;
    for (const dw of DISCOVERY_WONDERS) {
      if (game.discoveries.found[dw.id]) continue;
      const distPlayer = Math.hypot(dw.x - player.x, dw.y - player.y);
      const distReticle = Math.hypot(dw.x - worldMouseX, dw.y - worldMouseY);
      if (distPlayer < 1850 && distReticle < 145) {
        matchedWonder = dw;
        break;
      }
    }
    decayWonderScansExcept(matchedWonder);

    if (matchedWonder) {
      if (matchedWonder.inlandOnly) {
        spyglassState.lockedWonder = matchedWonder;
        spyglassState.lockedShip = null;
        spyglassState.scanProgress = 35;
        return;
      }
      matchedWonder._scanProg = (matchedWonder._scanProg || 0) + scanStep * 1.35;
      spyglassState.lockedWonder = matchedWonder;
      spyglassState.lockedShip = null;
      spyglassState.scanProgress = Math.min(100, matchedWonder._scanProg);
      if (matchedWonder._scanProg >= 100) {
        matchedWonder._scanProg = 100;
        game.discoveries.found[matchedWonder.id] = true;
        SoundFX.play('coin');
        grantCaptainXP(55, `ENTDECKUNG: ${matchedWonder.icon} ${tr(matchedWonder.name_de, matchedWonder.name_en)} kartiert! (Bei der Entdecker-Gilde im Hafen einlösbar für +${matchedWonder.reward} )`);
        if (window.checkAndUnlockTitles) checkAndUnlockTitles();
        spyglassState.lockedWonder = null;
      }
      return;
    }
  }
  spyglassState.lockedWonder = null;

  // 2. SCHIFFE AUF DISTANZ IDENTIFIZIEREN
  let best = null, bestDist = 115;
  const allTargets = [...(window.ships || []), ...Object.values(window.remotePlayers || {})];
  for (const s of allTargets) {
    const d = Math.hypot(s.x - worldMouseX, s.y - worldMouseY);
    if (d < bestDist) { bestDist = d; best = s; }
  }

  if (best) {
    if (spyglassState.lockedShip !== best) {
      spyglassState.lockedShip = best;
      spyglassState.scanProgress = isShipIdentifiedByPlayer(best) ? 100 : 0;
    } else if (spyglassState.scanProgress < 100) {
      spyglassState.scanProgress = Math.min(100, spyglassState.scanProgress + scanStep);
      if (spyglassState.scanProgress >= 100) {
        spyglassState.identifiedUids[getShipUniqueKey(best)] = true;
        SoundFX.play('card');
      }
    }
  } else {
    spyglassState.lockedShip = null;
    spyglassState.scanProgress = 0;
  }
};

window.drawSpyglassOverlay = function(ctx, canvas, mouse) {
  if (!spyglassState.active) return;
  const rawMx = Number.isFinite(mouse.x) ? mouse.x : canvas.width * 0.5;
  const rawMy = Number.isFinite(mouse.y) ? mouse.y : canvas.height * 0.5;

  // Größeres, großzügiges Okular-Sichtfeld (35% statt 25% -> fast doppelte Glasfläche, kein leerer Tunnelblick!)
  const lensR = Math.round(Math.min(canvas.width, canvas.height) * 0.35);
  // Halte das Okular sanft im sichtbaren Hauptbereich, damit der Rahmen nie halb aus dem Monitor ragt
  const mx = Math.max(lensR * 0.72, Math.min(canvas.width - lensR * 0.72, rawMx));
  const my = Math.max(lensR * 0.72, Math.min(canvas.height - lensR * 0.72, rawMy));

  const ct = window.getCurrentCameraTransform ? getCurrentCameraTransform() : { rot: 0 };
  const viewRot = ct.rot || 0;
  const curMag = (window.camera && camera.zoom ? camera.zoom : spyglassState.magZoom).toFixed(1);
  const intel = window.getSpyglassIntelInfo ? getSpyglassIntelInfo() : { tier: 0, bestLevel: 0 };

  const isGhostSpy = !!(window.isPlayerUsingGhostHudTheme && isPlayerUsingGhostHudTheme());
  const bezelSpr   = window.getHudInstrumentSprite ? getHudInstrumentSprite('spyglass_bezel', isGhostSpy) : null;
  const reticleSpr = window.getHudInstrumentSprite ? getHudInstrumentSprite('spyglass_reticle', isGhostSpy) : null;
  const propSpr    = window.getHudInstrumentSprite ? getHudInstrumentSprite('spyglass_prop', isGhostSpy) : null;

  const innerFrac = (bezelSpr && bezelSpr._innerRadiusFrac && bezelSpr._innerRadiusFrac > 0.22 && bezelSpr._innerRadiusFrac < 0.45)
    ? bezelSpr._innerRadiusFrac
    : (isGhostSpy ? 0.321 : 0.335);
  const outerFrac = (bezelSpr && bezelSpr._outerRadiusFrac) ? bezelSpr._outerRadiusFrac : 0.484;
  const bzSz = Math.round(lensR / innerFrac);
  const outerBezelR = bzSz * outerFrac;
  const maskCutR = lensR + (outerBezelR - lensR) * 0.52;

  ctx.save();

  // 1. Atmosphärische, leicht durchscheinende Außen-Vignette statt 100% totem Schwarz -> Meer & Horizont bleiben schemenhaft spürbar!
  const outerDarkGrad = ctx.createRadialGradient(mx, my, maskCutR * 0.96, mx, my, Math.max(canvas.width, canvas.height) * 0.82);
  outerDarkGrad.addColorStop(0, isGhostSpy ? 'rgba(2, 14, 12, 0.72)' : 'rgba(3, 8, 16, 0.72)');
  outerDarkGrad.addColorStop(0.28, 'rgba(2, 6, 12, 0.82)');
  outerDarkGrad.addColorStop(1, 'rgba(1, 3, 8, 0.90)');
  ctx.fillStyle = outerDarkGrad;
  ctx.beginPath();
  ctx.rect(0, 0, canvas.width, canvas.height);
  ctx.arc(mx, my, maskCutR, 0, Math.PI * 2, true);
  ctx.fill();

  // 2. Optische Kronglas- bzw. Smaragd-Seelenglas-Tönung & feiner Lichtreflex
  ctx.save();
  ctx.beginPath();
  ctx.arc(mx, my, lensR + 2, 0, Math.PI * 2);
  ctx.clip();

  const glassGrad = ctx.createRadialGradient(mx, my, lensR * 0.52, mx, my, lensR + 2);
  if (isGhostSpy) {
    glassGrad.addColorStop(0, 'rgba(167, 243, 208, 0.015)');
    glassGrad.addColorStop(0.80, 'rgba(16, 185, 129, 0.08)');
    glassGrad.addColorStop(0.96, 'rgba(4, 34, 29, 0.34)');
    glassGrad.addColorStop(1, 'rgba(2, 14, 12, 0.65)');
  } else {
    glassGrad.addColorStop(0, 'rgba(254, 249, 230, 0.01)');
    glassGrad.addColorStop(0.80, 'rgba(180, 145, 75, 0.06)');
    glassGrad.addColorStop(0.96, 'rgba(10, 22, 32, 0.28)');
    glassGrad.addColorStop(1, 'rgba(4, 9, 15, 0.58)');
  }
  ctx.fillStyle = glassGrad;
  ctx.fillRect(mx - lensR - 4, my - lensR - 4, (lensR + 4) * 2, (lensR + 4) * 2);

  const glareGrad = ctx.createLinearGradient(mx - lensR * 0.75, my - lensR * 0.75, mx - lensR * 0.1, my - lensR * 0.1);
  glareGrad.addColorStop(0, isGhostSpy ? 'rgba(110, 231, 183, 0.15)' : 'rgba(255, 255, 255, 0.13)');
  glareGrad.addColorStop(0.5, 'rgba(255, 255, 255, 0.025)');
  glareGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.strokeStyle = glareGrad;
  ctx.lineWidth = lensR * 0.065;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(mx, my, lensR * 0.84, -Math.PI * 0.85, -Math.PI * 0.58);
  ctx.stroke();

  // 3. Fadenkreuz exakt auf dem echten Mauspunkt (rawMx, rawMy), falls am Rand geclippt sonst (mx, my)
  if (reticleSpr) {
    ctx.save();
    ctx.translate(mx, my);
    ctx.globalAlpha = isGhostSpy ? 0.84 : 0.76;
    const retSz = lensR * 2.02;
    ctx.drawImage(reticleSpr, -retSz * 0.5, -retSz * 0.5, retSz, retSz);
    ctx.restore();
  }

  ctx.save();
  ctx.translate(mx, my);
  ctx.rotate(viewRot);
  for (let deg = 0; deg < 360; deg += 90) {
    const rad = (deg - 90) * (Math.PI / 180);
    const lbl = deg === 0 ? 'N' : (deg === 90 ? 'E' : (deg === 180 ? 'S' : 'W'));
    ctx.save();
    ctx.translate(Math.cos(rad) * (lensR - 18), Math.sin(rad) * (lensR - 18));
    ctx.rotate(-viewRot);
    ctx.fillStyle = deg === 0 ? (isGhostSpy ? '#6ee7b7' : '#fde047') : (isGhostSpy ? '#a7f3d0' : '#e2d1a8');
    ctx.font = 'bold 11px "Palatino Linotype", "Book Antiqua", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = '#000'; ctx.shadowBlur = 4;
    ctx.fillText(lbl, 0, 0);
    ctx.restore();
  }
  ctx.restore();
  ctx.restore(); // Ende Linsen-Innenclip

  // 4. Messing- bzw. Geister-Okularrahmen
  if (bezelSpr) {
    ctx.save();
    ctx.shadowColor = isGhostSpy ? 'rgba(4, 24, 20, 0.96)' : 'rgba(0, 0, 0, 0.95)';
    ctx.shadowBlur = 22;
    ctx.drawImage(bezelSpr, mx - bzSz * 0.5, my - bzSz * 0.5, bzSz, bzSz);
    ctx.restore();
  }

  // 5. Kompakte Optik-Plakette (garantiert frei von HUD-Überlappung!)
  const safeTopMin = 68;
  const safeBotMax = canvas.height - 66;
  const plaqueY = (my - outerBezelR - 20 >= safeTopMin)
    ? (my - outerBezelR - 16)
    : Math.min(safeBotMax - 18, my + outerBezelR + 18);

  const tierShort = intel.tier >= 3 ? `Lv.${intel.bestLevel}` : (intel.tier >= 1 ? `Lv.${intel.bestLevel}` : 'Basis');
  ctx.save();
  ctx.translate(mx, plaqueY);
  ctx.fillStyle = isGhostSpy ? 'rgba(6, 20, 18, 0.94)' : 'rgba(22, 13, 5, 0.94)';
  ctx.strokeStyle = isGhostSpy ? '#34d399' : '#d4af37';
  ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.roundRect(-136, -12, 272, 24, 12); ctx.fill(); ctx.stroke();
  if (propSpr) ctx.drawImage(propSpr, -124, -11, 22, 22);
  ctx.fillStyle = isGhostSpy ? '#a7f3d0' : '#fef08a';
  ctx.font = 'bold 10.5px "Trebuchet MS", "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`${isGhostSpy ? 'SEELEN-OPTIK' : 'OPTIK'} ${curMag}× • ${tierShort} • ${game && !game.isMultiplayer ? 'ZEITLUPE' : '1714'}`, propSpr ? 8 : 0, 0.5);
  ctx.restore();

  // Hilfsfunktion: platziert das Info-Panel IMMER zu 100% im sichtbaren Bildschirmbereich (ohne #eventLog unten oder #topHud oben zu berühren!)
  // Wenn unterhalb des Okulars zu wenig Platz ist, dockt die Tafel elegant rechts oder links neben dem Messingring an!
  const computeVisibleCardRect = (boxW, boxH) => {
    const padScreen = 18;
    const belowY = my + outerBezelR + 12;
    const aboveY = my - outerBezelR - boxH - 12;
    const rightX = mx + outerBezelR + 14;
    const leftX  = mx - outerBezelR - boxW - 14;

    if (belowY + boxH <= safeBotMax) {
      return {
        x: Math.max(padScreen, Math.min(canvas.width - boxW - padScreen, mx - boxW * 0.5)),
        y: belowY
      };
    }
    if (rightX + boxW <= canvas.width - padScreen) {
      return {
        x: rightX,
        y: Math.max(safeTopMin, Math.min(safeBotMax - boxH, my - boxH * 0.5))
      };
    }
    if (leftX >= padScreen) {
      return {
        x: leftX,
        y: Math.max(safeTopMin, Math.min(safeBotMax - boxH, my - boxH * 0.5))
      };
    }
    if (aboveY >= safeTopMin) {
      return {
        x: Math.max(padScreen, Math.min(canvas.width - boxW - padScreen, mx - boxW * 0.5)),
        y: aboveY
      };
    }
    // Fallback bei sehr kleinem Fenster: unten rechts im freien Sichtfeld über der Log-Leiste andocken
    return {
      x: Math.max(padScreen, canvas.width - boxW - padScreen),
      y: Math.max(safeTopMin, safeBotMax - boxH)
    };
  };

  // 6. Scan-Ring & gestaffelte Aufklärungs-Tafel (Skaliert mit Ausguck- / Scharfschützen-Level!)
  const lw = spyglassState.lockedWonder;
  const ls = spyglassState.lockedShip;

  if (lw) {
    ctx.strokeStyle = '#2ecc71';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(rawMx, rawMy, 28, -Math.PI / 2, -Math.PI / 2 + (spyglassState.scanProgress / 100) * Math.PI * 2);
    ctx.stroke();

    const boxW = 376, boxH = 62;
    const pos = computeVisibleCardRect(boxW, boxH);
    ctx.fillStyle = 'rgba(12, 22, 32, 0.95)';
    ctx.strokeStyle = '#2ecc71';
    ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.roundRect(pos.x, pos.y, boxW, boxH, 8); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fde047'; ctx.font = "700 14px 'Crimson Pro', Georgia, serif"; ctx.textAlign = 'center';
    drawCanvasIconLabel(ctx, lw.inlandOnly ? 'Inland-Landmarke erspäht (Nur per Landgang [G]!)' : `Naturwunder im Visier (${Math.round(spyglassState.scanProgress)}%)`, pos.x + boxW * 0.5, pos.y + 24, 15, boxW - 20);
    ctx.fillStyle = lw.inlandOnly ? '#fde68a' : '#a7f3d0'; ctx.font = "600 13px 'Crimson Pro', Georgia, serif";
    drawCanvasIconLabel(ctx, `${lw.icon} ${td(lw, 'name') || tr(lw.name_de, lw.name_en)} (Gilde: +${lw.reward} )`, pos.x + boxW * 0.5, pos.y + 45, 14, boxW - 20);
  } else if (ls) {
    const pct = spyglassState.scanProgress;
    ctx.strokeStyle = pct >= 100 ? '#2ecc71' : '#fde047';
    ctx.lineWidth = 3.8;
    ctx.beginPath();
    ctx.arc(rawMx, rawMy, 28, -Math.PI / 2, -Math.PI / 2 + (pct / 100) * Math.PI * 2);
    ctx.stroke();

    const tier = intel.tier;
    const boxW = 416;
    const boxH = pct < 100 ? 74 : (tier >= 3 ? 142 : 126);
    const pos = computeVisibleCardRect(boxW, boxH);

    ctx.fillStyle = 'rgba(11, 18, 28, 0.96)';
    ctx.strokeStyle = '#d4af37';
    ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.roundRect(pos.x, pos.y, boxW, boxH, 8); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = 'rgba(212, 175, 55, 0.32)';
    ctx.lineWidth = 1;
    ctx.strokeRect(pos.x + 4, pos.y + 4, boxW - 8, boxH - 8);

    if (pct < 100) {
      ctx.fillStyle = '#fde047'; ctx.font = "700 14px 'Crimson Pro', Georgia, serif"; ctx.textAlign = 'center';
      drawCanvasIconLabel(ctx, `Fokussiere Takelage & Flagge... ${Math.round(pct)}%`, pos.x + boxW * 0.5, pos.y + 32, 15, boxW - 24);
      ctx.fillStyle = '#94a3b8'; ctx.font = "600 12.5px 'Crimson Pro', Georgia, serif";
      ctx.fillText('Halte das Schiff ruhig im Fadenkreuz des Okulars', pos.x + boxW * 0.5, pos.y + 53);
    } else {
      const distPl = window.player ? Math.hypot(ls.x - player.x, ls.y - player.y) : 999;
      // Schmuggler-Enttarnung: ohne Ausguck erst auf kurze Distanz (<520 px), ab Ausguck Lv.2 schon auf mittlere (<1050 px), ab Lv.3+ auf jede Sichtweite!
      const unmaskDist = tier >= 3 ? 9999 : (tier >= 2 ? 1150 : (tier >= 1 ? 780 : 480));
      if (ls.isSmugglerDisguised && !ls.smugglerUnmasked && distPl <= unmaskDist) {
        ls.smugglerUnmasked = true;
        ls.falseFlag = null;
        SoundFX.play('horn');
        spawnWorldCombatText(ls.x, ls.y - 28, 'SCHMUGGLER ENTTARNT!', '#ef4444', 15);
        logEvent(`${t('tactics.smugglerExposed')} „${ls.name}“ führt gefälschte Papiere und wertvolle Schmuggelware an Bord!`);
      }

      const shownFacKey = (ls.isSmugglerDisguised && !ls.smugglerUnmasked && ls.falseFlag) ? ls.falseFlag : ls.faction;
      const fac = FACTIONS[shownFacKey] || FACTIONS.pirates;
      const tpl = SHIP_CLASSES[ls.clsKey] || SHIP_CLASSES.sloop;
      const goodObj = GOODS.find(g => g.id === ls.lootGood);
      const loadRatio = ((ls.lootAmount || 0) + (ls.gold || 0) * 0.04) / Math.max(25, (ls.cargoCap || tpl.cargoCap || 50) * 0.55);
      const draftStr = loadRatio >= 0.85 ? t('tactics.draftHeavy') : (loadRatio >= 0.42 ? t('tactics.draftMedium') : t('tactics.draftLight'));
      const draftCol = loadRatio >= 0.85 ? '#4ade80' : (loadRatio >= 0.42 ? '#fde047' : '#94a3b8');

      // Aufklärungs-Präzision skaliert klar in 4 Stufen (Tier 0 -> 1 -> 2 -> 3+)!
      const totalGuns = (ls.cannonsPerSide || 3) * 2;
      const gunText = tier >= 1
        ? t('spyglass.gunsExact', { cnt: totalGuns })
        : t('spyglass.gunsApprox', { min: Math.max(4, totalGuns - 4), max: totalGuns + 4 });

      const curCrew = Math.ceil(ls.crew || 14);
      const crewEstLabel = curCrew < 35 ? t('spyglass.crewSmall') : (curCrew <= 80 ? t('spyglass.crewMed') : t('spyglass.crewLarge'));
      const crewText = tier >= 2 ? `${curCrew}/${ls.maxCrew}` : crewEstLabel;

      const hullPct = Math.round((ls.hull / Math.max(1, ls.maxHull)) * 100);
      const sailPct = Math.round((ls.sail / Math.max(1, ls.maxSail)) * 100);
      const hullCondLabel = hullPct >= 82 ? t('spyglass.condIntact') : (hullPct >= 42 ? t('spyglass.condDamaged') : t('spyglass.condCrippled'));
      const hullSailLine = tier >= 2
        ? `Rumpf: ${Math.ceil(ls.hull)}/${ls.maxHull} (${hullPct}%) • Segel: ${sailPct}%`
        : (tier >= 1
            ? `Rumpf: ~${Math.round(hullPct / 10) * 10}% • Segel: ~${Math.round(sailPct / 10) * 10}%`
            : `Zustand: ${hullCondLabel} • Segel: ${sailPct >= 75 ? 'Voll' : 'Zerschossen'}`);

      let cargoLine = '';
      if (tier <= 0) {
        cargoLine = `${t('spyglass.cargoUnknown')}`;
      } else if (tier === 1) {
        cargoLine = goodObj ? `Ladungshinweis: Vermutlich Kolonialwaren (Details ab Lv.2)` : 'Ladung: Unbekannt';
      } else if (tier === 2) {
        cargoLine = `${t('spyglass.cargoTypeOnly', { good: goodObj ? `${goodObj.icon} ${td(goodObj, 'name')}` : 'Unbekannt' })}${ls.smugglerUnmasked ? ' • !' : ''}`;
      } else {
        cargoLine = `${t('spyglass.cargoExact', { good: goodObj ? `${goodObj.icon} ${td(goodObj, 'name')}` : 'Ballast', qty: ls.lootAmount || 0, gold: Math.round(ls.gold || 0) })}`;
      }

      const headerTitle = tier >= 1
        ? `${ls.name} (${td(fac, 'short')})${ls.captainName ? ` • ${ls.captainName}` : ''}`
        : `${td(tpl, 'name')} unter Flagge: ${td(fac, 'short')}`;

      const tierBadge = tier >= 3
        ? t('spyglass.tier3Badge', { lvl: intel.bestLevel })
        : (tier === 2 ? t('spyglass.tier2Badge') : (tier === 1 ? t('spyglass.tier1Badge') : t('spyglass.tier0Badge')));

      ctx.textAlign = 'left';
      const maxTxtW = boxW - 26;

      // Kopfzeile: Aufklärungs-Stufe rechtsbündig klein + Schiffsname links
      ctx.fillStyle = tier >= 3 ? '#4ade80' : (tier >= 1 ? '#38bdf8' : '#94a3b8');
      ctx.font = "700 11px 'Crimson Pro', Georgia, serif";
      drawCanvasIconLabel(ctx, tierBadge, pos.x + 13, pos.y + 18, 11.5, maxTxtW);

      ctx.fillStyle = fac.color;
      ctx.font = "700 14px 'Crimson Pro', Georgia, serif";
      drawCanvasIconLabel(ctx, headerTitle, pos.x + 13, pos.y + 37, 14, maxTxtW);

      ctx.fillStyle = '#e2e8f0';
      ctx.font = "600 12.5px 'Crimson Pro', Georgia, serif";
      drawCanvasIconLabel(ctx, `${td(tpl, 'name')} • ${gunText} • ${crewText}`, pos.x + 13, pos.y + 56, 12.5, maxTxtW);
      drawCanvasIconLabel(ctx, hullSailLine, pos.x + 13, pos.y + 74, 12.5, maxTxtW);

      ctx.fillStyle = tier >= 2 ? '#fde047' : '#cbd5e1';
      drawCanvasIconLabel(ctx, cargoLine, pos.x + 13, pos.y + 92, 12.5, maxTxtW);

      ctx.fillStyle = draftCol;
      ctx.font = "700 12px 'Crimson Pro', Georgia, serif";
      drawCanvasIconLabel(ctx, `${draftStr}${ls.smugglerUnmasked ? ' • SCHMUGGLER!' : ''}`, pos.x + 13, pos.y + 110, 12, maxTxtW);

      if (tier >= 3) {
        const calDef = CANNON_TYPES.find(c => c.id === (tpl.defaultCannon || 'cannon_6pdr')) || CANNON_TYPES[0];
        ctx.fillStyle = '#a7f3d0';
        ctx.font = "600 12px 'Crimson Pro', Georgia, serif";
        drawCanvasIconLabel(ctx, `Kaliber: ${td(calDef, 'shortName') || calDef.shortName} • Feind-Moral: ${Math.round(ls.morale || 80)}%${(ls.brokenMasts || 0) > 0 ? ` • ${ls.brokenMasts} Mastbruch` : ''}`, pos.x + 13, pos.y + 128, 12, maxTxtW);
      }
    }
  } else {
    const idleW = 468, idleH = 28;
    const pos = computeVisibleCardRect(idleW, idleH);
    ctx.fillStyle = 'rgba(10, 16, 24, 0.90)';
    ctx.strokeStyle = 'rgba(212, 175, 55, 0.65)';
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.roundRect(pos.x, pos.y, idleW, idleH, 14); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fde68a'; ctx.font = "700 12px 'Crimson Pro', Georgia, serif"; ctx.textAlign = 'center';
    drawCanvasIconLabel(ctx, t('spyglass.controlsIdle'), pos.x + idleW * 0.5, pos.y + 18, 13, idleW - 20);
  }
  ctx.restore();
};

// ============================================================================
// 2. OFFENER NÄHE-CHAT & KONTAKTANFRAGE [U] + WEBRTC VOICE
// ============================================================================
window.pushProximityShout = function(shipRef, senderName, text, color = '#fde047') {
  if (!text) return;
  const clean = String(text).replace(/[<>]/g, '').trim().slice(0, 90);
  if (!clean) return;
  window.proximityShouts.push({
    shipRef, x: shipRef ? shipRef.x : (player ? player.x : 0), y: shipRef ? shipRef.y : (player ? player.y : 0),
    sender: senderName || 'Kapitän', text: clean, color, life: 270, maxLife: 270
  });
  if (window.proximityShouts.length > 16) window.proximityShouts.shift();
};

window.sendProximityShout = function() {
  const inp = document.getElementById('proximityShoutInput');
  if (!inp || !window.player || !window.game) return;
  const msg = inp.value.trim();
  inp.value = ''; inp.blur();
  if (!msg) return;

  SoundFX.play('horn');
  pushProximityShout(player, game.captain.name, msg, '#ffd700');
  if (window.NetClient && NetClient.isConnected()) NetClient.sendProximityChat(msg);
  else {
    for (const s of (window.ships || [])) {
      if (!s.isGhost && Math.hypot(s.x - player.x, s.y - player.y) < 520 && Math.random() < 0.45) {
        const replies = areShipsHostile(s, player)
          ? ['Spart Euch den Atem, Pirat – gleich sprechen unsere Kanonen!', 'Streicht die Segel oder fahrt zur Hölle!']
          : ['Ahoi! Gute Winde und sichere Fahrt, Kapitän!', 'Möge Euch der Klabautermann verschonen!'];
        setTimeout(() => {
          if (window.ships && ships.includes(s)) {
            pushProximityShout(s, s.captainName || s.name, replies[Math.floor(Math.random() * replies.length)], FACTIONS[s.faction]?.color || '#38bdf8');
          }
        }, 850);
        break;
      }
    }
  }
};

window.requestCaptainHail = function() {
  if (!currentTalkTarget || !window.player) return;
  const target = currentTalkTarget;
  SoundFX.play('horn');

  if (target.isRemotePlayer && window.NetClient && NetClient.isConnected()) {
    NetClient.sendHailRequest(target.sessionId);
    pushProximityShout(player, game.captain.name, `Signalisiert "${target.name}" zur Unterredung!`, '#38bdf8');
    return;
  }

  if (areShipsHostile(target, player) && !target.isMerchant && !target.surrenderedToPlayer) {
    pushProximityShout(target, target.captainName || target.name, 'Keine Verhandlungen mit Feinden der Krone – haltet Abstand!', '#ef4444');
    return;
  }
  openCaptainTalkModal();
};

window.receiveNetworkHailRequest = function(fromSessionId, fromCaptainName, fromShipName) {
  window.incomingHailRequest = { fromSessionId, fromCaptainName, fromShipName, timer: 600 };
  SoundFX.play('horn');
  renderIncomingHailBanner();
};

window.respondIncomingHail = function(accept) {
  const req = window.incomingHailRequest;
  window.incomingHailRequest = null;
  renderIncomingHailBanner();
  if (!req || !window.NetClient) return;
  NetClient.sendHailResponse(req.fromSessionId, accept);
  if (accept) {
    const rp = window.remotePlayers && window.remotePlayers[req.fromSessionId];
    if (rp) { window.currentTalkTarget = rp; openCaptainTalkModal(); }
  }
};

window.renderIncomingHailBanner = function() {
  const el = document.getElementById('hailRequestBanner');
  if (!el) return;
  const req = window.incomingHailRequest;
  if (!req) { el.classList.remove('visible'); return; }
  el.innerHTML = `
 <span> <strong>${escapeHtml(req.fromCaptainName)}</strong> („${escapeHtml(req.fromShipName)}“) bittet um Gespräch:</span>
 <button class="sm-btn" style="border-color:#2ecc71; color:#a7f3d0; margin-left:8px;" onclick="respondIncomingHail(true)"> Annehmen</button>
 <button class="sm-btn" style="border-color:#ef4444; color:#fecaca; margin-left:4px;" onclick="respondIncomingHail(false)"> Ablehnen</button>
 `;
  el.classList.add('visible');
};

window.VoiceChatManager = {
  micEnabled: false,
  localStream: null,
  peers: {},

  async toggleMic() {
    if (this.micEnabled) { this.stopAll(); return; }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      logEvent('Mikrofon wird in diesem Browser/Kontext nicht unterstützt.');
      return;
    }
    try {
      this.localStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      this.micEnabled = true;
      this.updateButtonUI();
      logEvent('Sprachrohr-Mikrofon aktiv! Spieler in Rufweite (< 750m) hören dich.');
    } catch (err) {
      logEvent('Mikrofonzugriff verweigert.');
    }
  },

  updateButtonUI() {
    const btn = document.getElementById('micToggleBtn');
    if (!btn) return;
    btn.classList.toggle('active', this.micEnabled);
    btn.textContent = this.micEnabled ? 'An' : 'Stumm';
  },

  syncNearbyPeers(remotePlayersMap) {
    if (!this.micEnabled || !this.localStream || !window.NetClient || !NetClient.isConnected() || !window.player) return;
    for (const [sid, rp] of Object.entries(remotePlayersMap || {})) {
      const dist = Math.hypot(rp.x - player.x, rp.y - player.y);
      if (dist < 750 && !this.peers[sid] && NetClient.sessionId < sid) this.createPeer(sid, true);
      if (this.peers[sid] && this.peers[sid].audioEl) {
        this.peers[sid].audioEl.volume = Math.max(0, Math.min(1, 1 - dist / 850));
      }
      if (dist > 950 && this.peers[sid]) this.closePeer(sid);
    }
  },

  async createPeer(targetSid, isInitiator) {
    if (this.peers[targetSid]) return this.peers[targetSid].pc;
    const pc = new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] });
    const audioEl = new Audio();
    audioEl.autoplay = true;
    this.peers[targetSid] = { pc, audioEl };

    if (this.localStream) this.localStream.getTracks().forEach(tr => pc.addTrack(tr, this.localStream));
    pc.ontrack = ev => { if (ev.streams && ev.streams[0]) audioEl.srcObject = ev.streams[0]; };
    pc.onicecandidate = ev => { if (ev.candidate && window.NetClient) NetClient.sendVoiceSignal(targetSid, { ice: ev.candidate }); };

    if (isInitiator) {
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      NetClient.sendVoiceSignal(targetSid, { sdp: pc.localDescription });
    }
    return pc;
  },

  async handleSignal(fromSid, signal) {
    if (!this.micEnabled) return;
    const pc = await this.createPeer(fromSid, false);
    if (signal.sdp) {
      await pc.setRemoteDescription(new RTCSessionDescription(signal.sdp));
      if (signal.sdp.type === 'offer') {
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        NetClient.sendVoiceSignal(fromSid, { sdp: pc.localDescription });
      }
    } else if (signal.ice) {
      try { await pc.addIceCandidate(new RTCIceCandidate(signal.ice)); } catch (e) {}
    }
  },

  closePeer(sid) {
    const p = this.peers[sid];
    if (!p) return;
    try { p.pc.close(); } catch (e) {}
    delete this.peers[sid];
  },

  stopAll() {
    Object.keys(this.peers).forEach(sid => this.closePeer(sid));
    if (this.localStream) { this.localStream.getTracks().forEach(t => t.stop()); this.localStream = null; }
    this.micEnabled = false;
    this.updateButtonUI();
  }
};