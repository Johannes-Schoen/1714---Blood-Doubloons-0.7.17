// ============================================================================
// boarding_land.js - 1. Echtes Stein-Schere-Papier-Kapitänsduell (Pirates!-Stil)
//                       inkl. Kapitäns-Inventar-Werten (Klinge/Pistole/Rüstung)
//                    2. Lösegeld aus dem Schatzgewölbe vs. echtes GAME OVER!
//                    3. Beiboot-Landgang überall an Küsten & Nacht-Einschleichen
//                       in feindliche Häfen [Taste G] mit realistischen Regeln
// ============================================================================

let boardingState = null;
let currentBoardTarget = null;
let currentExploreSite = null;
let currentSiegePort = null;
let nearHideout = false;
window.nearAnyCoastForRowboat = null;
window.nearHostilePortForSneak = null;
let escortUidCounter = 1;
let boardingAnimFrameId = null;

function createEmptyPrisonersMap() {
  return { england: 0, spain: 0, france: 0, netherlands: 0, denmark: 0, pirates: 0 };
}

window.setBoardingSanctuaryLock = function(enemyShip, active) {
  if (window.player) {
    player.inBoardingLock = !!active;
    if (!active) player.boardingInvulnTimer = 300;
  }
  if (enemyShip && (window.ships || []).includes(enemyShip)) {
    enemyShip.inBoardingLock = !!active;
    if (!active) enemyShip.boardingInvulnTimer = 300;
  }
  if (window.NetClient && NetClient.isConnected()) {
    NetClient.sendBoardingState(!!active, enemyShip && enemyShip.sessionId ? enemyShip.sessionId : null);
  }
  if (window.syncSingleplayerPauseState) syncSingleplayerPauseState();
};

window.getFreePrizeOfficers = function() {
  if (!player || !player.officers) return [];
  return player.officers.filter(o => o.roleId === 'prize_officer' && !o.assignedShipUid);
};

window.getEffectiveHealthyCrew = function() {
  const total = Math.max(1, Math.ceil(player.crew));
  const wounded = Math.min(total - 1, Math.floor(player.woundedCrew || 0));
  return Math.max(1, total - wounded);
};

// Berechnet die reale, logische Gefechtsstärke je nach Kampfsituation:
// - Auf Landgang (awayParty.active oder land_skirmish): STRIKT nur der ausgeschiffte Landtrupp (awayParty.size)!
// - Bei Stadtbelagerung (fort) & See-Enterschlacht (ship): Flaggschiff + alle nahen Begleitschiffe (player.fleet)!
window.gatherBattleAvailableForce = function(stOverride = null) {
  const st = stOverride || window.boardingState || null;
  const rawFlagshipHealthy = getEffectiveHealthyCrew();
  const apActive = !!(window.game && game.awayParty && game.awayParty.active);
  const mode = st ? st.mode : (apActive ? 'land_skirmish' : 'ship');

  // 1. Landgang-Gefecht (Dschungel, Dorf-Überfall zu Fuß oder Stadttor von Landseite): NUR Landtrupp!
  if (mode === 'land_skirmish' || (apActive && (mode === 'village' || mode === 'fort'))) {
    const partyCap = (st && st.partyCrewCap) ? st.partyCrewCap : ((game.awayParty && game.awayParty.size) || 8);
    const totalMen = Math.max(2, Math.min(rawFlagshipHealthy, Math.round(partyCap)));
    return {
      totalMen,
      flagshipMen: totalMen,
      escortMen: 0,
      participatingEscorts: [],
      isAwayForce: true
    };
  }

  // 2. Stadtbelagerung oder See-Enterschlacht: Nahe Begleitschiffe steuern ihre kampffähige Mannschaft bei!
  let escortMen = 0;
  const participatingEscorts = [];
  if ((mode === 'fort' || mode === 'ship') && window.player && Array.isArray(player.fleet) && player.fleet.length > 0) {
    const refX = (mode === 'fort' && st && st.port) ? st.port.x : ((st && st.enemy && Number.isFinite(st.enemy.x)) ? st.enemy.x : player.x);
    const refY = (mode === 'fort' && st && st.port) ? st.port.y : ((st && st.enemy && Number.isFinite(st.enemy.y)) ? st.enemy.y : player.y);
    const maxJoinDist = mode === 'fort' ? 900 : 620;

    player.fleet.forEach((esc, escIdx) => {
      if (!esc || esc.hull <= 0) return;
      const d = Math.hypot(esc.x - refX, esc.y - refY);
      if (d <= maxJoinDist) {
        // 3 Mann bleiben als Anker-/Ruderwache auf jedem Begleitschiff zurück
        const avail = Math.max(0, Math.floor((esc.crew || 0) - 3));
        if (avail > 0) {
          escortMen += avail;
          participatingEscorts.push({ escRef: esc, escIdx, contributed: avail });
        }
      }
    });
  }

  return {
    totalMen: Math.max(2, rawFlagshipHealthy + escortMen),
    flagshipMen: rawFlagshipHealthy,
    escortMen,
    participatingEscorts,
    isAwayForce: false
  };
};

window.getCrewCombatStats = function() {
  if (window.clampCrewEquipmentToCrewSize) clampCrewEquipmentToCrewSize();
  const force = gatherBattleAvailableForce(window.boardingState);
  const healthyCrew = Math.max(1, force.totalMen);
  const arm = player.armory || {};
  const mods = getOfficerModifiers();

  // Begleitschiffe bringen für ihre eigenen Seesoldaten Basis-Entermesser & einige Musketen/Lederwämser mit
  const escBonusCutlass = Math.round(force.escortMen * 0.65);
  const escBonusMusket  = Math.round(force.escortMen * 0.35);
  const escBonusLeather = Math.round(force.escortMen * 0.40);

  const cuirassUsed = Math.min(healthyCrew, arm.cuirass || 0);
  const leatherUsed = Math.min(healthyCrew - cuirassUsed, (arm.leather || 0) + escBonusLeather);
  const armorBonus = ((cuirassUsed * 0.45) + (leatherUsed * 0.20)) / healthyCrew;

  const rapierUsed = Math.min(healthyCrew, arm.rapier || 0);
  const cutlassUsed = Math.min(healthyCrew - rapierUsed, (arm.cutlass || 0) + escBonusCutlass);
  const meleeBonus = (((rapierUsed * 0.50) + (cutlassUsed * 0.25)) / healthyCrew) + (mods.boardingMeleeBonus || 0);

  const musketUsed = Math.min(healthyCrew, (arm.musket || 0) + escBonusMusket);
  const pistolUsed = Math.min(healthyCrew - musketUsed, arm.pistol || 0);
  const rangedBonus = (((musketUsed * 0.55) + (pistolUsed * 0.25)) / healthyCrew) + (mods.boardingRangedBonus || 0);

  const diseasePenalty = player.disease === 'flux' ? 0.75 : 1.0;
  return {
    healthyCrew,
    flagshipMen: force.flagshipMen,
    escortMen: force.escortMen,
    isAwayForce: force.isAwayForce,
    totalFirearmsAvail: (arm.musket || 0) + (arm.pistol || 0) + escBonusMusket,
    totalArmorAvail: (arm.cuirass || 0) + (arm.leather || 0) + escBonusLeather,
    armorBonus: armorBonus * diseasePenalty,
    meleeBonus: meleeBonus * diseasePenalty,
    rangedBonus: rangedBonus * diseasePenalty
  };
};

// ============================================================================
// LÖSEGELD AUS DEM SCHATZGEWÖLBE ODER ECHTES GAME OVER!
// ============================================================================
window.RANSOM_MIN_COST = 450;

window.handlePlayerDefeatOrRansom = function(reasonTitle = 'Dein Schiff wurde versenkt!') {
  if (game.isMultiplayer && (game.mpMode === 'deathmatch' || game.mpMode === 'league_pvp')) {
    const nassau = PORTS[0];
    const sAng = nassau.seaAngle !== undefined ? nassau.seaAngle : Math.PI / 2;
    player.x = nassau.x + Math.cos(sAng) * 380;
    player.y = nassau.y + Math.sin(sAng) * 380;
    player.angle = sAng;
    player.speed = 0;
    player.angularVel = 0;
    player.hull = player.maxHull;
    player.sail = player.maxSail;
    player.crew = player.maxCrew;
    player.woundedCrew = 0;
    player.onFire = 0;
    player.ghostFire = 0;
    player.disease = null;
    player.inBoardingLock = false;
    player.boardingInvulnTimer = 240;
    updateHUD();
    return;
  }

  ensureHideoutStructure();
  const ransomNeeded = Math.max(RANSOM_MIN_COST, (game.captain.level || 1) * 180);
  const ransomHarbor = (game.ownedPorts || []).find(op => (op.bankGold || 0) >= ransomNeeded) || null;
  const vaultGold = (game.ownedPorts || []).reduce((mx, op) => Math.max(mx, Math.floor(op.bankGold || 0)), Math.floor((game.hideout && game.hideout.bankGold) || 0));

  if (ransomHarbor) {
    ransomHarbor.bankGold -= ransomNeeded;
    spawnSinkingWreck(player);
    resetPlayerShipUpgradesOnDestruction();

    const homePlot = BASE_PLOTS.find(b => b.id === ransomHarbor.foundedPlotId) || PORTS[0];
    const sAng = homePlot.seaAngle !== undefined ? homePlot.seaAngle : Math.PI / 2;
    player.x = homePlot.x + Math.cos(sAng) * 260;
    player.y = homePlot.y + Math.sin(sAng) * 260;
    player.hull = Math.floor(player.maxHull * 0.75);
    player.sail = Math.floor(player.maxSail * 0.85);
    player.crew = Math.max(16, Math.floor(player.maxCrew * 0.55));
    player.woundedCrew = 0; player.onFire = 0; player.ghostFire = 0;
    player.inBoardingLock = false;
    player.cargo.food = Math.max(player.cargo.food || 0, 6);
    player.cargo.rum = Math.max(player.cargo.rum || 0, 4);
    game.activePassenger = null;

    logEvent(`AUSGELÖST! Deine Verwalter zahlten ${ransomNeeded} Lösegeld aus deinem Schatzgewölbe in „${ransomHarbor.customBaseName || 'deinem Hafen'}“ (Rest im Gewölbe: ${Math.floor(ransomHarbor.bankGold || 0)} )!`);
    updateHUD();
  } else {
    game.isGameOver = true;
    game.paused = true;
    const ov = document.getElementById('gameOverOverlay');
    const body = document.getElementById('gameOverBody');
    if (ov && body) {
      body.innerHTML = `
 <div style="text-align:center; padding:18px;">
 <div style="font-size:48px; margin-bottom:10px;"></div>
 <h2 style="color:#ef4444; font-size:24px; margin-bottom:8px;">${escapeHtml(reasonTitle)}</h2>
          <p style="color:#e2e8f0; font-size:14px; line-height:1.6; max-width:560px; margin:0 auto 16px;">
            Um dich aus der Gefangenschaft bzw. nach dem Untergang auszulösen, wären <strong style="color:#ffd700;">${ransomNeeded} </strong> im Schatzgewölbe deiner Kolonie nötig gewesen (Vorhanden: <strong>${vaultGold} </strong>).<br>
 Damit endet die Legende von <strong>${escapeHtml(game.captain.name)}</strong> in den Fluten der Karibik!
 </p>
 <div class="card-box" style="max-width:440px; margin:0 auto 18px; background:#091119;">
 <div> Erreichte Stufe: <strong>Lv.${game.captain.level}</strong> &nbsp;|&nbsp; Ruf: <strong>${game.reputation || 0}</strong></div>
 <div style="margin-top:4px;"> Entdeckte Naturwunder: <strong>${Object.keys((game.discoveries && game.discoveries.found) || {}).length}</strong></div>
 </div>
 <button class="primary-btn" onclick="document.getElementById('gameOverOverlay').classList.remove('active'); game.isGameOver=false; openMainMenu();">
 Zurück ins Hauptmenü
 </button>
 </div>
 `;
      ov.classList.add('active');
    } else {
      openMainMenu();
    }
  }
};

// ============================================================================
// ANIMATIONS-ENGINE FÜR ENTER- & DUELL-SZENE
// ============================================================================
function startBoardingAnimationLoop() {
  if (boardingAnimFrameId) cancelAnimationFrame(boardingAnimFrameId);
  function step() {
    const overlay = document.getElementById('boardingOverlay');
    if (!overlay || !overlay.classList.contains('active') || !boardingState) {
      boardingAnimFrameId = null;
      return;
    }
    drawBoardingAnimationFrame();
    boardingAnimFrameId = requestAnimationFrame(step);
  }
  boardingAnimFrameId = requestAnimationFrame(step);
}

function pushBoardingFloatingText(txt, x, y, color) {
  if (!boardingState) return;
  boardingState.floatingTexts = boardingState.floatingTexts || [];
  boardingState.floatingTexts.push({ txt, x, y, vy: -0.85, life: 52, maxLife: 52, color: color || '#fde047' });
}

function triggerBoardingVisualAction(actionType, pKills = 0, ownLoss = 0) {
  if (!boardingState) return;
  boardingState.animAction = actionType;
  boardingState.animTimer = 42;
  boardingState.sparks = boardingState.sparks || [];
  boardingState.slashes = boardingState.slashes || [];
  boardingState.screenShake = 5;

  const cx = boardingState.duelBalanceX || 460;
  const col = actionType === 'ranged' ? '#fde047' : (actionType === 'duel' ? '#38bdf8' : '#fb923c');
  for (let s = 0; s < 3; s++) {
    boardingState.slashes.push({ x: cx + (s - 1) * 14, y: 130 + (Math.random() - 0.5) * 12, r: 24 + s * 6, startAng: -1.1 + s * 0.35, endAng: 1.0 + s * 0.25, life: 16 + s * 4, maxLife: 20, color: col });
  }
  for (let i = 0; i < 20; i++) {
    boardingState.sparks.push({ x: cx + (Math.random() - 0.5) * 34, y: 126 + (Math.random() - 0.5) * 28, vx: (Math.random() - 0.5) * 7, vy: (Math.random() - 0.75) * 6, life: 22 + Math.random() * 14, color: col });
  }
  if (pKills > 0) pushBoardingFloatingText(`-${pKills}`, cx + 58, 86, '#fde047');
  if (ownLoss > 0) pushBoardingFloatingText(`-${ownLoss}`, cx - 58, 96, '#f87171');
}

function drawSwashbucklerFighter(bctx, x, y, facing, coatColor, hatColor, isCaptain, animTick, actionMode, isDefending, scale = 1.0, isGhost = false) {
  bctx.save();
  bctx.translate(x, y);
  bctx.scale(facing * scale, scale);
  const bob = Math.sin(animTick * 0.18) * 2.5;
  const lunge = (actionMode === 'melee' || actionMode === 'duel') ? Math.sin(animTick * 0.48) * 15 : 0;
  bctx.translate(lunge, bob);

  if (isGhost) { bctx.shadowColor = '#10b981'; bctx.shadowBlur = 12; }
  bctx.fillStyle = 'rgba(0,0,0,0.38)';
  bctx.beginPath(); bctx.ellipse(0, 29, 17, 5, 0, 0, Math.PI * 2); bctx.fill();

  const step = Math.sin(animTick * 0.26) * 6.5;
  bctx.strokeStyle = isGhost ? '#064e3b' : '#1e293b'; bctx.lineWidth = 5.5; bctx.lineCap = 'round';
  bctx.beginPath();
  bctx.moveTo(-5, 7); bctx.lineTo(-14 - step * 0.45, 27);
  bctx.moveTo(5, 7);  bctx.lineTo(15 + step * 0.65, 27);
  bctx.stroke();

  bctx.fillStyle = coatColor; bctx.strokeStyle = isGhost ? '#34d399' : '#d4af37'; bctx.lineWidth = isCaptain ? 1.8 : 1.0;
  bctx.beginPath(); bctx.moveTo(-9, -16); bctx.lineTo(9, -16); bctx.lineTo(13, 11); bctx.lineTo(-14, 12); bctx.closePath();
  bctx.fill(); bctx.stroke();

  bctx.fillStyle = isGhost ? '#6ee7b7' : '#eab676';
  bctx.beginPath(); bctx.arc(0, -24, 7.5, 0, Math.PI * 2); bctx.fill();

  bctx.fillStyle = hatColor; bctx.strokeStyle = isGhost ? '#34d399' : '#ffd700'; bctx.lineWidth = 1.3;
  bctx.beginPath(); bctx.moveTo(-15, -27); bctx.quadraticCurveTo(0, -40, 15, -27); bctx.closePath(); bctx.fill(); bctx.stroke();

  const swordWave = isDefending ? -0.95 : Math.sin(animTick * 0.55) * 0.72;
  bctx.save();
  bctx.translate(7, -10); bctx.rotate(swordWave);
  bctx.strokeStyle = coatColor; bctx.lineWidth = 4.6;
  bctx.beginPath(); bctx.moveTo(0, 0); bctx.lineTo(13, -2); bctx.stroke();
  bctx.strokeStyle = isGhost ? '#a7f3d0' : '#f8fafc'; bctx.lineWidth = 2.6;
  bctx.beginPath(); bctx.moveTo(16, -2); bctx.lineTo(48, -9); bctx.stroke();
  bctx.restore();

  bctx.shadowBlur = 0;
  bctx.restore();
}

// ============================================================================
// PAKET 6 (v0.6.0): PLASTISCHE 7-NATIONEN-SCHIFFSAUSSCHNITTE, FESTUNGSMAUERN,
//                   VOR-GEFECHTS-AUFSTELLUNG, ENGSTELLEN-BLOCKADE & SIEGESFEIER!
// ============================================================================
const TAC_COLS = 16;
const TAC_ROWS = 11;
const SHIP_GAP_ROW = 5;
const FORT_WALL_COL = 7;
let _tacCanvasEventsBound = false;
let _pendingPlayerAdvanceTimer = null;

function getTacticalBoardGeometry(c) {
  const w = c.width || 1040, h = c.height || 520;
  // Großzügiger Abstand oben (64px) & unten (56px), damit weder Achterkastell noch untere 3D-Stückpforten-Bordwand je abgeschnitten werden!
  const padX = 52, topY = 64, botY = h - 56;
  const boardW = w - padX * 2, boardH = botY - topY;
  return { w, h, padX, topY, botY, boardW, boardH, cellW: boardW / TAC_COLS, cellH: boardH / TAC_ROWS };
}

function getTileElevationPx(tac, col, row) {
  if (!tac || !tac.elevPxMap) return 0;
  const r = Math.round(row), c = Math.round(col);
  if (r < 0 || r >= TAC_ROWS || c < 0 || c >= TAC_COLS) return 0;
  return tac.elevPxMap[r][c] || 0;
}

function tacGridToScreen(col, row, c, elevPx = 0) {
  const g = getTacticalBoardGeometry(c);
  const v = (row + 0.5) / TAC_ROWS;
  const perspScale = 0.92 + v * 0.11;
  const rowW = g.boardW * perspScale;
  const rowLeft = (g.w - rowW) * 0.5;
  return {
    x: rowLeft + ((col + 0.5) / TAC_COLS) * rowW,
    y: g.topY + v * g.boardH - elevPx,
    baseY: g.topY + v * g.boardH,
    scale: perspScale,
    tileW: rowW / TAC_COLS,
    tileH: g.cellH
  };
}

function tacScreenToGrid(mx, my, c) {
  const g = getTacticalBoardGeometry(c);
  if (my < g.topY - 14 || my > g.botY + 14) return null;
  const row = Math.max(0, Math.min(TAC_ROWS - 1, Math.floor(((my - g.topY) / g.boardH) * TAC_ROWS)));
  const v = (row + 0.5) / TAC_ROWS;
  const perspScale = 0.92 + v * 0.11;
  const rowW = g.boardW * perspScale;
  const rowLeft = (g.w - rowW) * 0.5;
  if (mx < rowLeft - 8 || mx > rowLeft + rowW + 8) return null;
  const col = Math.max(0, Math.min(TAC_COLS - 1, Math.floor(((mx - rowLeft) / rowW) * TAC_COLS)));
  return { col, row };
}

function ensureTacticalCanvasSetup() {
  const c = document.getElementById('boardingAnimCanvas');
  if (!c) return null;
  if (c.width < 1020 || c.height < 500) {
    c.width = 1040;
    c.height = 520;
    c.style.height = '500px';
    c.style.cursor = 'pointer';
  }
  if (!_tacCanvasEventsBound) {
    _tacCanvasEventsBound = true;
    c.addEventListener('mousemove', ev => {
      if (!boardingState || !boardingState.tac) return;
      const rect = c.getBoundingClientRect();
      const sx = ((ev.clientX - rect.left) / Math.max(1, rect.width)) * c.width;
      const sy = ((ev.clientY - rect.top) / Math.max(1, rect.height)) * c.height;
      boardingState.tac.hoverCell = tacScreenToGrid(sx, sy, c);
    });
    c.addEventListener('mouseleave', () => {
      if (boardingState && boardingState.tac) boardingState.tac.hoverCell = null;
    });
    c.addEventListener('click', ev => {
      if (!boardingState || !boardingState.tac) return;
      const rect = c.getBoundingClientRect();
      const sx = ((ev.clientX - rect.left) / Math.max(1, rect.width)) * c.width;
      const sy = ((ev.clientY - rect.top) / Math.max(1, rect.height)) * c.height;
      const cell = tacScreenToGrid(sx, sy, c);
      if (!cell) return;
      if (boardingState.phase === 'deploy') {
        handleDeployGridClick(cell.col, cell.row);
      } else if (boardingState.phase === 'combat') {
        handleTacticalGridClick(cell.col, cell.row);
      }
    });
  }
  return c;
}

// Exakte proportionale Schiffsbreite & begehbare Deck-Reihen auf dem feinen 16×11-Grid (0% Stauchung kleiner Schiffe!):
// - Schaluppe (`sloop`/`phantom_sloop`): 10 Spalten breit (`3..12`) -> proportional flacherer Rumpf -> 3 begehbare Deckreihen!
// - Mittlere Schiffe (`brigantine`/`corvette`/`flute`): 12 Spalten (`2..13`) -> 4 begehbare Deckreihen!
// - Große Schiffe (`frigate`/`galleon`/`manowar`/`dread_dutchman`): 14 Spalten (`1..14`) -> 4 breite Deckreihen!
function getShipBoardingDeckSpec(clsKey, isUpperEnemy) {
  const k = clsKey || 'sloop';
  if (k === 'sloop' || k === 'phantom_sloop') {
    return {
      c0: 3, c1: 12,
      r0: isUpperEnemy ? 2 : 6,
      r1: isUpperEnemy ? 4 : 8,
      mastCol: 4,
      grateCols: [7],
      stairCol: 10,
      poopCols: [11, 12]
    };
  }
  if (k === 'brigantine' || k === 'corvette' || k === 'flute') {
    return {
      c0: 2, c1: 13,
      r0: isUpperEnemy ? 1 : 6,
      r1: isUpperEnemy ? 4 : 9,
      mastCol: 3,
      grateCols: [7, 8],
      stairCol: 11,
      poopCols: [12, 13]
    };
  }
  return {
    c0: 1, c1: 14,
    r0: isUpperEnemy ? 1 : 6,
    r1: isUpperEnemy ? 4 : 9,
    mastCol: 3,
    grateCols: [7, 8],
    stairCol: 11,
    poopCols: [12, 13, 14]
  };
}

function buildTacticalMapForBattle(st) {
  const mode = st.mode || 'ship';
  const grid = Array.from({ length: TAC_ROWS }, () => Array(TAC_COLS).fill('floor'));
  const propMap = Array.from({ length: TAC_ROWS }, () => Array(TAC_COLS).fill(null));
  const bridgeMap = Array.from({ length: TAC_ROWS }, () => Array(TAC_COLS).fill(null));
  const elevated = Array.from({ length: TAC_ROWS }, () => Array(TAC_COLS).fill(false));
  const elevPxMap = Array.from({ length: TAC_ROWS }, () => Array(TAC_COLS).fill(0));
  const fireTurns = Array.from({ length: TAC_ROWS }, () => Array(TAC_COLS).fill(0));

  const pCls = (window.player && player.clsKey) || 'sloop';
  const eCls = (st.enemy && st.enemy.clsKey) || (mode === 'ship' ? 'brigantine' : pCls);
  const pSpec = getShipBoardingDeckSpec(pCls, false);
  const eSpec = getShipBoardingDeckSpec(eCls, true);
  const pC0 = pSpec.c0, pC1 = pSpec.c1;
  const eC0 = eSpec.c0, eC1 = eSpec.c1;

  if (mode === 'ship') {
    // Komplettes Feld zunächst als Wasser (`water`) sperren, dann NUR die echt begehbaren Holzdeck-Planken öffnen!
    for (let r = 0; r < TAC_ROWS; r++) {
      for (let col = 0; col < TAC_COLS; col++) {
        grid[r][col] = (r === SHIP_GAP_ROW) ? 'gap' : 'water';
      }
    }

    const carveWalkableShipDeck = (spec, isUpper) => {
      for (let r = spec.r0; r <= spec.r1; r++) {
        for (let col = spec.c0; col <= spec.c1; col++) {
          // Bug-Rundung links (`col === spec.c0`) an der äußeren Wasserkante sperren, damit niemand über dem gebogenen Bug schwebt!
          const isOuterWaterEdgeRow = isUpper ? (r === spec.r0) : (r === spec.r1);
          if (col === spec.c0 && isOuterWaterEdgeRow) continue;
          grid[r][col] = 'floor';

          // Exaktes Höhenprofil für Treppe (`stairCol`) & erhöhtes Achterkastell (`poopCols`)!
          if (spec.poopCols.includes(col)) {
            elevated[r][col] = true;
            elevPxMap[r][col] = 13;
          } else if (col === spec.stairCol) {
            elevPxMap[r][col] = 6;
          }
        }
      }
      // Mastfuß & offene Hauptluke/Gräting in der Schiffsmitte als feste Deck-Struktur sperren!
      const midR = Math.round((spec.r0 + spec.r1) * 0.5);
      if (grid[midR] && grid[midR][spec.mastCol] === 'floor') grid[midR][spec.mastCol] = 'deck_fixture';
      for (const gc of spec.grateCols) {
        if (grid[midR] && grid[midR][gc] === 'floor') grid[midR][gc] = 'deck_fixture';
      }
    };

    carveWalkableShipDeck(eSpec, true);
    carveWalkableShipDeck(pSpec, false);

    // Enterbrücken über den Wassergraben (`SHIP_GAP_ROW = 5`) legen — und sicherstellen, dass beide Brückenköpfe (`r=4` & `r=6`) begehbar sind!
    const ov0 = Math.max(pC0 + 1, eC0 + 1);
    const ov1 = Math.min(pC1 - 1, eC1 - 1);
    const spanLen = Math.max(2, ov1 - ov0 + 1);
    const hasGrapnels = window.player && player.specialEquipment === 'boarding_grapnels';

    const bridgeCols = [];
    if (spanLen >= 8) {
      bridgeCols.push(ov0 + 1, ov1 - 2);
      if (hasGrapnels) bridgeCols.push(Math.floor((ov0 + ov1) * 0.5));
    } else {
      bridgeCols.push(ov0, Math.max(ov0 + 1, ov1 - 1));
      if (hasGrapnels && spanLen >= 5) bridgeCols.push(Math.floor((ov0 + ov1) * 0.5));
    }

    bridgeCols.forEach((bc, bIdx) => {
      if (bc >= ov0 && bc <= ov1) {
        grid[SHIP_GAP_ROW][bc] = 'plank';
        grid[SHIP_GAP_ROW - 1][bc] = 'floor';
        grid[SHIP_GAP_ROW + 1][bc] = 'floor';
        bridgeMap[SHIP_GAP_ROW][bc] = hasGrapnels
          ? (bIdx % 2 === 0 ? 'gangplank_v' : 'net_v')
          : (bIdx === 1 ? 'gangplank_v' : 'plank_v');
      }
    });

    // Taktische Deckungsobjekte & Pulverfässer auf freien Planken abseits der Enterbrücken
    const pCovC = Math.min(pC1 - 3, pC0 + 3);
    if (grid[SHIP_GAP_ROW][pCovC] !== 'plank' && grid[6][pCovC] === 'floor') {
      grid[6][pCovC] = 'obstacle'; propMap[6][pCovC] = 'fort:cov_barrels';
    }
    const eCovC = Math.max(eC0 + 2, eC1 - 3);
    if (grid[SHIP_GAP_ROW][eCovC] !== 'plank' && grid[4][eCovC] === 'floor') {
      grid[4][eCovC] = 'obstacle'; propMap[4][eCovC] = 'fort:cov_barrels';
    }
    const pBarC = Math.min(pC1 - 2, pC0 + 5);
    if (grid[SHIP_GAP_ROW][pBarC] !== 'plank' && grid[7] && grid[7][pBarC] === 'floor') {
      grid[7][pBarC] = 'barrel'; propMap[7][pBarC] = 'powder_kegs';
    }
    const eBarC = Math.max(eC0 + 2, eC1 - 5);
    if (grid[SHIP_GAP_ROW][eBarC] !== 'plank' && grid[3] && grid[3][eBarC] === 'floor') {
      grid[3][eBarC] = 'barrel'; propMap[3][eBarC] = 'powder_kegs';
    }

    if (window.player && ((player.onFire || 0) > 0 || (player.ghostFire || 0) > 0)) fireTurns[pSpec.r1][pC0 + 2] = 3;
    if (st.enemy && ((st.enemy.onFire || 0) > 0 || (st.enemy.ghostFire || 0) > 0)) fireTurns[eSpec.r0][eC1 - 2] = 3;

  } else if (mode === 'mutiny') {
    for (let r = 0; r < TAC_ROWS; r++) {
      for (let col = 0; col < TAC_COLS; col++) {
        if (r < 3 || r > 7 || col < 1 || col > 14) grid[r][col] = 'water';
        else if (col >= 12) { elevated[r][col] = true; elevPxMap[r][col] = 13; }
        else if (col === 11) { elevPxMap[r][col] = 6; }
      }
    }
    grid[5][3] = 'deck_fixture';
    grid[5][7] = 'deck_fixture';
    grid[4][6] = 'obstacle'; propMap[4][6] = 'fort:cov_barrels';
    grid[6][8] = 'barrel';   propMap[6][8] = 'powder_kegs';
  } else if (mode === 'fort') {
    for (let r = 0; r < TAC_ROWS; r++) {
      grid[r][FORT_WALL_COL] = 'block';
      propMap[r][FORT_WALL_COL] = (r === 0 || r === TAC_ROWS - 1) ? 'fort:wall_bastion' : ((r === 2 || r === 8) ? 'fort:wall_cannon' : 'fort:wall_intact');
      elevated[r][FORT_WALL_COL + 1] = true;
      elevPxMap[r][FORT_WALL_COL + 1] = 8;
    }
    grid[3][FORT_WALL_COL] = 'plank'; propMap[3][FORT_WALL_COL] = 'fort:wall_breach';
    grid[7][FORT_WALL_COL] = 'plank'; propMap[7][FORT_WALL_COL] = 'fort:wall_breach';
    fireTurns[2][FORT_WALL_COL] = 2;

    grid[2][4] = 'obstacle'; propMap[2][4] = 'fort:cov_gabions';
    grid[7][4] = 'obstacle'; propMap[7][4] = 'fort:cov_sandbags';
    grid[5][10] = 'obstacle'; propMap[5][10] = 'fort:cov_sandbags';
    grid[2][10] = 'barrel';   propMap[2][10] = 'powder_kegs';
    grid[8][11] = 'obstacle'; propMap[8][11] = 'fort:cov_barrels';
  } else if (mode === 'village') {
    grid[2][7] = 'block';    propMap[2][7] = 'fire_brazier';
    grid[8][7] = 'obstacle'; propMap[8][7] = 'cart_cover';
    grid[3][4] = 'obstacle'; propMap[3][4] = 'fort:cov_barrels';
    grid[7][4] = 'obstacle'; propMap[7][4] = 'fort:cov_sandbags';
    grid[3][10] = 'obstacle'; propMap[3][10] = 'cart_cover';
    grid[7][10] = 'barrel';   propMap[7][10] = 'powder_kegs';
  } else {
    grid[2][7] = 'block';    propMap[2][7] = 'boulder';
    grid[8][7] = 'block';    propMap[8][7] = 'maya_pillar';
    grid[3][4] = 'obstacle'; propMap[3][4] = 'fallen_log';
    grid[7][5] = 'obstacle'; propMap[7][5] = 'fern_bush';
    grid[3][10] = 'obstacle'; propMap[3][10] = 'fallen_log';
    grid[8][10] = 'obstacle'; propMap[8][10] = 'fern_bush';
    grid[5][11] = 'block';    propMap[5][11] = 'boulder';
  }

  return { grid, propMap, bridgeMap, elevated, elevPxMap, fireTurns, pCls, eCls, pSpec, eSpec, pC0, pC1, eC0, eC1 };
}

function findNearestWalkableSpawnInBox(grid, prefCol, prefRow, minCol, maxCol, minRow, maxRow, usedSet) {
  if (
    prefRow >= minRow && prefRow <= maxRow && prefCol >= minCol && prefCol <= maxCol &&
    grid[prefRow] && grid[prefRow][prefCol] === 'floor' &&
    !usedSet.has(`${prefCol},${prefRow}`)
  ) {
    return { col: prefCol, row: prefRow };
  }
  let best = { col: prefCol, row: prefRow }, bestD = 999;
  for (let r = minRow; r <= maxRow; r++) {
    for (let c = minCol; c <= maxCol; c++) {
      if (grid[r] && grid[r][c] === 'floor' && !usedSet.has(`${c},${r}`)) {
        const d = Math.hypot(c - prefCol, r - prefRow);
        if (d < bestD) { bestD = d; best = { col: c, row: r }; }
      }
    }
  }
  return best;
}

function resolveUnitSheetAndRow(faction, role, isGhost, isNative, useDuelistLand) {
  if (isGhost) {
    const rMap = { captain: 0, sailors: 1, musketeers: 2, heavy: 3, duelists: 1 };
    return { sheetKey: 'ghost', sheetRow: rMap[role] !== undefined ? rMap[role] : 1 };
  }
  if (isNative) {
    if (role === 'native_bow' || role === 'musketeers') return { sheetKey: 'land', sheetRow: 2 };
    return { sheetKey: 'land', sheetRow: 3 };
  }
  if (useDuelistLand && role === 'duelists') {
    return { sheetKey: 'land', sheetRow: 1 };
  }
  const validFacs = ['england', 'france', 'spain', 'netherlands', 'denmark', 'pirates'];
  const sk = validFacs.includes(faction) ? faction : 'pirates';
  const rMap = { captain: 0, sailors: 1, musketeers: 2, heavy: 3, duelists: 1 };
  return { sheetKey: sk, sheetRow: rMap[role] !== undefined ? rMap[role] : 1 };
}

function getUnitWeaponIconKey(u) {
  if (u.isGhost && u.role === 'captain') return 'ghost_skull';
  if (u.isNative) return u.canShoot ? 'bow' : 'club_shield';
  if (u.role === 'captain') return 'captain_hat';
  if (u.role === 'musketeers') return 'musket';
  if (u.role === 'heavy') return 'halberd';
  if (u.role === 'duelists') return 'pistol';
  return 'cutlass';
}

function createDefaultDeployConfig(st) {
  const force = gatherBattleAvailableForce(st);
  const cStats = getCrewCombatStats();
  const crewPool = Math.max(1, force.totalMen - 1);
  const maxMuskets = Math.min(crewPool, cStats.totalFirearmsAvail || 0);
  const maxHeavy   = Math.min(crewPool, cStats.totalArmorAvail || 0);

  let musketeers = Math.min(maxMuskets, Math.round(crewPool * 0.32));
  let heavy      = Math.min(maxHeavy, Math.max(0, crewPool - musketeers), Math.round(crewPool * 0.25));
  let sailors    = Math.max(0, crewPool - musketeers - heavy);
  if (sailors === 0 && crewPool > 0 && musketeers === 0 && heavy === 0) sailors = crewPool;

  return {
    totalMen: force.totalMen,
    flagshipMen: force.flagshipMen,
    escortMen: force.escortMen,
    participatingEscorts: force.participatingEscorts,
    isAwayForce: force.isAwayForce,
    crewPool,
    maxMuskets,
    maxHeavy,
    sailors,
    musketeers,
    heavy,
    selectedDeployUnitId: null
  };
}

function buildPlayerUnitsFromDeployConfig(st, tac, cfg) {
  const isVerticalShipBattle = (st.mode === 'ship');
  const isMutiny = (st.mode === 'mutiny');
  const { grid, pC0, pC1, pSpec } = tac;
  const cStats = getCrewCombatStats();
  const isGhostPl = !!(player.isGhostShip || (game.captain && game.captain.isGhostCaptain));
  const playerFac = (game.allegiance || player.shipFaction || 'pirates');
  const pMidC = Math.floor((pC0 + pC1) * 0.5);
  const dStats = window.getCaptainDuelStats ? getCaptainDuelStats() : { slash: 10, parry: 10 };

  const enemyUnits = (tac.units || []).filter(u => u.team === 'enemy');
  const usedSpawns = new Set(enemyUnits.map(u => `${u.col},${u.row}`));
  const newPlayerUnits = [];
  let uidSeq = 100;

  const pMinR = isVerticalShipBattle ? pSpec.r0 : (isMutiny ? 3 : 1);
  const pMaxR = isVerticalShipBattle ? pSpec.r1 : (isMutiny ? 7 : TAC_ROWS - 2);
  const pMinC = isVerticalShipBattle ? pC0 : (isMutiny ? 1 : 0);
  const pMaxC = isVerticalShipBattle ? pC1 : (isMutiny ? 5 : 4);

  const capSp = isVerticalShipBattle
    ? findNearestWalkableSpawnInBox(grid, pC1 - 1, Math.round((pMinR + pMaxR) * 0.5), pMinC, pMaxC, pMinR, pMaxR, usedSpawns)
    : findNearestWalkableSpawnInBox(grid, 2, 5, pMinC, pMaxC, pMinR, pMaxR, usedSpawns);
  usedSpawns.add(`${capSp.col},${capSp.row}`);
  const capSr = resolveUnitSheetAndRow(playerFac, 'captain', isGhostPl, false, false);
  const capMaxHp = Math.round(85 + (dStats.slash + dStats.parry) * 2.2);
  const capObj = {
    id: 'u_cap', team: 'player', role: 'captain',
    label: (game.captain && game.captain.name) ? game.captain.name : 'Kapitän',
    isSingleHero: true,
    sheetKey: capSr.sheetKey, sheetRow: capSr.sheetRow,
    isGhost: isGhostPl, isNative: false, faction: playerFac,
    col: capSp.col, row: capSp.row, drawX: capSp.col, drawY: capSp.row, facingRight: true,
    animState: 'idle', animTimer: 0, animMaxTimer: 1, lungeOffX: 0, lungeOffY: 0,
    count: 1, startCount: 1, hpPerMan: capMaxHp, hp: capMaxHp, maxHp: capMaxHp,
    heroCombatMenEq: Math.max(5, Math.min(16, Math.round(4 + cfg.totalMen * 0.12))),
    moveRange: 4, atkRange: 4, atkMult: 1.38 + cStats.meleeBonus * 0.9, defBonus: Math.min(0.72, 0.30 + cStats.armorBonus * 0.75),
    canShoot: true, moved: false, acted: false, defending: false, inspiredTurns: 0
  };
  capObj.iconKey = getUnitWeaponIconKey(capObj);
  newPlayerUnits.push(capObj);

  const squadSpecs = [
    {
      role: 'sailors', count: cfg.sailors, label: 'Entermesser-Sturmtrupp',
      prefCol: isVerticalShipBattle ? Math.max(pC0 + 1, pMidC - 2) : 3,
      prefRow: isVerticalShipBattle ? pMinR : 3,
      move: 4, range: 1, atk: 1.18 + cStats.meleeBonus, def: 0.15 + cStats.armorBonus * 0.55, canShoot: false, hpMan: 13
    },
    {
      role: 'musketeers', count: cfg.musketeers, label: 'Marine-Musketiere',
      prefCol: isVerticalShipBattle ? Math.max(pC0 + 1, pC1 - 2) : 1,
      prefRow: isVerticalShipBattle ? pMaxR : 6,
      move: 3, range: 7, atk: 1.18 + cStats.rangedBonus, def: 0.12 + cStats.armorBonus * 0.45, canShoot: true, hpMan: 12
    },
    {
      role: 'heavy', count: cfg.heavy, label: 'Gepanzerte Stoßgarde',
      prefCol: isVerticalShipBattle ? Math.min(pC1 - 1, pMidC + 1) : 3,
      prefRow: isVerticalShipBattle ? pMinR : 7,
      move: 3, range: 1, atk: 1.22 + cStats.meleeBonus * 0.95, def: 0.36 + cStats.armorBonus * 0.80, canShoot: false, hpMan: 17
    }
  ];

  for (const spc of squadSpecs) {
    if (spc.count <= 0) continue;
    const chunks = spc.count > 44 ? [Math.ceil(spc.count * 0.5), Math.floor(spc.count * 0.5)] : [spc.count];
    chunks.forEach((cnt, cIdx) => {
      if (cnt <= 0) return;
      const sp = isVerticalShipBattle
        ? findNearestWalkableSpawnInBox(grid, spc.prefCol + cIdx * 2, spc.prefRow, pMinC, pMaxC, pMinR, pMaxR, usedSpawns)
        : findNearestWalkableSpawnInBox(grid, spc.prefCol, Math.min(pMaxR, spc.prefRow + cIdx * 2), pMinC, pMaxC, pMinR, pMaxR, usedSpawns);
      usedSpawns.add(`${sp.col},${sp.row}`);
      const sr = resolveUnitSheetAndRow(playerFac, spc.role, isGhostPl, false, true);
      const uObj = {
        id: 'u_p_' + (uidSeq++), team: 'player', role: spc.role,
        label: chunks.length > 1 ? `${spc.label} ${cIdx === 0 ? 'I' : 'II'}` : spc.label,
        isSingleHero: false,
        sheetKey: sr.sheetKey, sheetRow: sr.sheetRow,
        isGhost: isGhostPl, isNative: false, faction: playerFac,
        col: sp.col, row: sp.row, drawX: sp.col, drawY: sp.row, facingRight: true,
        animState: 'idle', animTimer: 0, animMaxTimer: 1, lungeOffX: 0, lungeOffY: 0,
        count: cnt, startCount: cnt, hpPerMan: spc.hpMan, hp: cnt * spc.hpMan, maxHp: cnt * spc.hpMan,
        moveRange: spc.move, atkRange: spc.range, atkMult: spc.atk, defBonus: Math.min(0.68, spc.def),
        canShoot: spc.canShoot, moved: false, acted: false, defending: false, inspiredTurns: 0
      };
      uObj.iconKey = getUnitWeaponIconKey(uObj);
      newPlayerUnits.push(uObj);
    });
  }

  tac.units = [...newPlayerUnits, ...enemyUnits];
  tac.initialPlayerTotal = cfg.totalMen;
  tac.selectedId = newPlayerUnits[0] ? newPlayerUnits[0].id : null;
}

function createTacticalBattleState(st) {
  const mode = st.mode || 'ship';
  const isVerticalShipBattle = (mode === 'ship');
  const isMutiny = (mode === 'mutiny');
  const mapData = buildTacticalMapForBattle(st);
  const { grid, eC0, eC1, eSpec } = mapData;

  const totalEnemyMen = Math.max(2, Math.ceil(st.enemy.crew || 12));
  const isGhostEn  = !!(st.enemy && st.enemy.isGhost);
  const isNativeEn = mode === 'land_skirmish' && String(st.enemy.captainPortraitId || '').startsWith('inselvolk');
  const enemyFac   = st.enemy.faction || 'spain';

  const enemyUnits = [];
  const usedSpawns = new Set();
  const eMidC = Math.floor((eC0 + eC1) * 0.5);
  let uidSeq = 1;

  const eMinR = isVerticalShipBattle ? eSpec.r0 : (isMutiny ? 3 : 1);
  const eMaxR = isVerticalShipBattle ? eSpec.r1 : (isMutiny ? 7 : TAC_ROWS - 2);
  const eMinC = isVerticalShipBattle ? eC0 : (isMutiny ? 9 : 9);
  const eMaxC = isVerticalShipBattle ? eC1 : (isMutiny ? 14 : TAC_COLS - 1);

  const eCapSp = isVerticalShipBattle
    ? findNearestWalkableSpawnInBox(grid, eC1 - 1, Math.round((eMinR + eMaxR) * 0.5), eMinC, eMaxC, eMinR, eMaxR, usedSpawns)
    : findNearestWalkableSpawnInBox(grid, 13, 5, eMinC, eMaxC, eMinR, eMaxR, usedSpawns);
  usedSpawns.add(`${eCapSp.col},${eCapSp.row}`);
  const eCapSr = resolveUnitSheetAndRow(enemyFac, 'captain', isGhostEn, isNativeEn, false);
  const eCapHp = Math.round(70 + totalEnemyMen * 0.85);
  const eCapUnit = {
    id: 'u_ecap', team: 'enemy', role: 'captain', isSingleHero: true,
    label: isNativeEn ? 'Kalinago-Kriegshäuptling' : (isGhostEn ? 'Verfluchter Geisterkapitän' : 'Feindlicher Kommandant'),
    sheetKey: eCapSr.sheetKey, sheetRow: eCapSr.sheetRow,
    isGhost: isGhostEn, isNative: isNativeEn, faction: enemyFac,
    col: eCapSp.col, row: eCapSp.row, drawX: eCapSp.col, drawY: eCapSp.row, facingRight: false,
    animState: 'idle', animTimer: 0, animMaxTimer: 1, lungeOffX: 0, lungeOffY: 0,
    count: 1, startCount: 1, hpPerMan: eCapHp, hp: eCapHp, maxHp: eCapHp,
    heroCombatMenEq: Math.max(4, Math.min(14, Math.round(3 + totalEnemyMen * 0.11))),
    moveRange: 4, atkRange: isNativeEn ? 1 : 4, atkMult: 1.18 + st.enemyMelee * 0.85, defBonus: Math.min(0.68, 0.24 + st.enemyArmor * 0.75),
    canShoot: !isNativeEn, moved: false, acted: false, defending: false, inspiredTurns: 0
  };
  eCapUnit.iconKey = getUnitWeaponIconKey(eCapUnit);
  enemyUnits.push(eCapUnit);

  let remE = Math.max(1, totalEnemyMen - 1);
  const eArchetypes = [];
  eArchetypes.push({
    role: isNativeEn ? 'native_club' : 'sailors',
    label: isNativeEn ? 'Jaguar-Keulenkrieger' : (mode === 'fort' ? 'Garnisons-Infanterie' : 'Feindliche Enterwache'),
    prefCol: isVerticalShipBattle ? Math.max(eC0 + 1, eMidC - 2) : 10,
    prefRow: isVerticalShipBattle ? eMaxR : 3,
    share: 0.44, move: 4, range: 1, baseAtk: 1.08 + st.enemyMelee, baseDef: 0.14 + st.enemyArmor * 0.65, canShoot: false, hpMan: 12
  });
  if (remE >= 6) {
    eArchetypes.push({
      role: isNativeEn ? 'native_bow' : 'musketeers',
      label: isNativeEn ? 'Kalinago-Bogenschützen' : 'Marine-Musketiere',
      prefCol: isVerticalShipBattle ? Math.max(eC0 + 1, eC1 - 2) : 12,
      prefRow: isVerticalShipBattle ? eMinR : 6,
      share: 0.30, move: 3, range: 7, baseAtk: 1.06 + st.enemyRanged, baseDef: 0.10 + st.enemyArmor * 0.5, canShoot: true, hpMan: 12
    });
  }
  if (remE >= 12) {
    eArchetypes.push({
      role: 'heavy',
      label: isNativeEn ? 'Obsidian-Stammesgarde' : (mode === 'fort' ? 'Gepanzerte Festungsgarde' : 'Schwere Marine-Garde'),
      prefCol: isVerticalShipBattle ? Math.min(eC1 - 1, eMidC + 1) : 10,
      prefRow: isVerticalShipBattle ? eMaxR : 7,
      share: 0.26, move: isNativeEn ? 4 : 3, range: 1, baseAtk: 1.12 + st.enemyMelee * 0.9, baseDef: 0.28 + st.enemyArmor * 0.75, canShoot: false, hpMan: 15
    });
  }

  const eShareSum = eArchetypes.reduce((s, a) => s + a.share, 0) || 1;
  let poolLeft = remE;
  eArchetypes.forEach((arch, idx) => {
    const cnt = (idx === eArchetypes.length - 1) ? Math.max(1, poolLeft) : Math.max(1, Math.min(poolLeft - (eArchetypes.length - 1 - idx), Math.round((arch.share / eShareSum) * remE)));
    poolLeft -= cnt;
    const sp = isVerticalShipBattle
      ? findNearestWalkableSpawnInBox(grid, arch.prefCol, arch.prefRow, eMinC, eMaxC, eMinR, eMaxR, usedSpawns)
      : findNearestWalkableSpawnInBox(grid, arch.prefCol, arch.prefRow, eMinC, eMaxC, eMinR, eMaxR, usedSpawns);
    usedSpawns.add(`${sp.col},${sp.row}`);

    const sr = resolveUnitSheetAndRow(enemyFac, arch.role, isGhostEn, isNativeEn, false);
    const unitObj = {
      id: 'u_e_' + (uidSeq++), team: 'enemy', role: arch.role, label: arch.label, isSingleHero: false,
      sheetKey: sr.sheetKey, sheetRow: sr.sheetRow,
      isGhost: isGhostEn, isNative: isNativeEn, faction: enemyFac,
      col: sp.col, row: sp.row, drawX: sp.col, drawY: sp.row, facingRight: false,
      animState: 'idle', animTimer: 0, animMaxTimer: 1, lungeOffX: 0, lungeOffY: 0,
      count: cnt, startCount: cnt, hpPerMan: arch.hpMan, hp: cnt * arch.hpMan, maxHp: cnt * arch.hpMan,
      moveRange: arch.move, atkRange: arch.range, atkMult: arch.baseAtk, defBonus: Math.min(0.68, arch.baseDef),
      canShoot: arch.canShoot, moved: false, acted: false, defending: false, inspiredTurns: 0
    };
    unitObj.iconKey = getUnitWeaponIconKey(unitObj);
    enemyUnits.push(unitObj);
  });

  const tac = {
    ...mapData,
    isVerticalShipBattle,
    units: enemyUnits,
    turnTeam: 'player',
    selectedId: null,
    reachable: {},
    attackableIds: [],
    shootableBarrels: [],
    hoverCell: null,
    projectiles: [],
    smokePuffs: [],
    explosions: [],
    victoryConfetti: [],
    victoryTick: 0,
    rallyCooldown: 0,
    aiBusy: false,
    playerStepLock: false,
    initialPlayerTotal: 0,
    playerCasualtiesTaken: 0
  };

  st.deployCfg = createDefaultDeployConfig(st);
  buildPlayerUnitsFromDeployConfig(st, tac, st.deployCfg);
  st.deployCfg.selectedDeployUnitId = tac.selectedId;
  return tac;
}

window.adjustTacticalDeployCount = function(role, delta) {
  if (!boardingState || boardingState.phase !== 'deploy' || !boardingState.deployCfg || !boardingState.tac) return;
  const cfg = boardingState.deployCfg;
  if (role === 'musketeers') {
    const nextM = Math.max(0, Math.min(cfg.maxMuskets, cfg.crewPool - cfg.heavy, cfg.musketeers + delta));
    cfg.musketeers = nextM;
    cfg.sailors = Math.max(0, cfg.crewPool - cfg.musketeers - cfg.heavy);
  } else if (role === 'heavy') {
    const nextH = Math.max(0, Math.min(cfg.maxHeavy, cfg.crewPool - cfg.musketeers, cfg.heavy + delta));
    cfg.heavy = nextH;
    cfg.sailors = Math.max(0, cfg.crewPool - cfg.musketeers - cfg.heavy);
  } else if (role === 'preset_balanced') {
    cfg.musketeers = Math.min(cfg.maxMuskets, Math.round(cfg.crewPool * 0.32));
    cfg.heavy = Math.min(cfg.maxHeavy, Math.max(0, cfg.crewPool - cfg.musketeers), Math.round(cfg.crewPool * 0.25));
    cfg.sailors = Math.max(0, cfg.crewPool - cfg.musketeers - cfg.heavy);
  } else if (role === 'preset_storm') {
    cfg.heavy = Math.min(cfg.maxHeavy, Math.round(cfg.crewPool * 0.40));
    cfg.musketeers = Math.min(cfg.maxMuskets, Math.max(0, cfg.crewPool - cfg.heavy), Math.round(cfg.crewPool * 0.15));
    cfg.sailors = Math.max(0, cfg.crewPool - cfg.musketeers - cfg.heavy);
  } else if (role === 'preset_volley') {
    cfg.musketeers = Math.min(cfg.maxMuskets, Math.round(cfg.crewPool * 0.60));
    cfg.heavy = Math.min(cfg.maxHeavy, Math.max(0, cfg.crewPool - cfg.musketeers), Math.round(cfg.crewPool * 0.20));
    cfg.sailors = Math.max(0, cfg.crewPool - cfg.musketeers - cfg.heavy);
  }
  SoundFX.play('card');
  buildPlayerUnitsFromDeployConfig(boardingState, boardingState.tac, cfg);
  cfg.selectedDeployUnitId = boardingState.tac.selectedId;
  renderBoardingModal();
};

window.getTacUnitAt = function(tac, col, row) {
  if (!tac || !Array.isArray(tac.units)) return null;
  for (let i = 0; i < tac.units.length; i++) {
    const u = tac.units[i];
    if (u && u.count > 0 && u.hp > 0 && u.col === col && u.row === row) return u;
  }
  return null;
};

window.isCellInPlayerDeployZone = function(tac, col, row) {
  if (!tac || !tac.grid[row] || tac.grid[row][col] !== 'floor') return false;
  if (tac.isVerticalShipBattle) {
    return row >= tac.pSpec.r0 && row <= tac.pSpec.r1 && col >= tac.pC0 && col <= tac.pC1;
  }
  if (boardingState && boardingState.mode === 'mutiny') {
    return col >= 1 && col <= 5 && row >= 3 && row <= 7;
  }
  return col >= 0 && col <= 4 && row >= 0 && row < TAC_ROWS;
};

window.handleDeployGridClick = function(col, row) {
  if (!boardingState || boardingState.phase !== 'deploy' || !boardingState.tac) return;
  const tac = boardingState.tac;
  const cfg = boardingState.deployCfg;
  const clicked = getTacUnitAt(tac, col, row);

  if (clicked && clicked.team === 'player') {
    tac.selectedId = clicked.id;
    if (cfg) cfg.selectedDeployUnitId = clicked.id;
    SoundFX.play('card');
    renderBoardingModal();
    return;
  }

  const sel = tac.units.find(u => u.id === tac.selectedId && u.team === 'player');
  if (sel && isCellInPlayerDeployZone(tac, col, row) && !clicked) {
    sel.col = col; sel.row = row;
    sel.drawX = col; sel.drawY = row;
    SoundFX.play('card');
    renderBoardingModal();
  }
};

window.confirmTacticalDeploymentAndStart = function() { return window.beginTacticalBattleAfterDeploy(); };
window.beginTacticalBattleAfterDeploy = function() {
  if (!boardingState || boardingState.phase !== 'deploy' || !boardingState.tac) return;
  boardingState.phase = 'combat';
  const firstU = boardingState.tac.units.find(u => u.team === 'player' && u.count > 0);
  boardingState.tac.selectedId = firstU ? firstU.id : null;
  if (firstU) computeTacReachableAndTargets(boardingState.tac, firstU);
  SoundFX.play('horn');
  boardingState.log.unshift('ENTERGEFECHT ERÖFFNET! Deine Verbände stürmen in gewählter Aufstellung vor!');
  renderBoardingModal();
};

// NUR echter Boden (`floor`) und Enterbrücken/Breschen (`plank`) sind begehbar!
// Deckungsobjekte (`obstacle`), Pulverfässer (`barrel`) und Mauern (`block`) sind physisch gesperrt!
function isTacTileWalkable(tac, col, row) {
  if (col < 0 || col >= TAC_COLS || row < 0 || row >= TAC_ROWS) return false;
  const t = tac.grid[row][col];
  return t === 'floor' || t === 'plank';
}

function hasTacLineOfSight(tac, c0, r0, c1, r1) {
  const steps = Math.max(Math.abs(c1 - c0), Math.abs(r1 - r0)) * 2;
  for (let s = 1; s < steps; s++) {
    const f = s / steps;
    const mc = Math.round(c0 + (c1 - c0) * f);
    const mr = Math.round(r0 + (r1 - r0) * f);
    if ((mc === c0 && mr === r0) || (mc === c1 && mr === r1)) continue;
    if (tac.grid[mr] && tac.grid[mr][mc] === 'block') return false;
  }
  return true;
}

// Prüft, ob eine Einheit HINTER einem 2.5D-Deckungsobjekt (`obstacle` oder `barrel`) relativ zum Schützen steht!
function hasDirectionalCoverAgainst(tac, attacker, defender) {
  const stepC = Math.sign(attacker.col - defender.col);
  const stepR = Math.sign(attacker.row - defender.row);
  const checkPairs = [];
  if (stepC !== 0 && stepR !== 0) {
    checkPairs.push([defender.col + stepC, defender.row + stepR], [defender.col + stepC, defender.row], [defender.col, defender.row + stepR]);
  } else {
    checkPairs.push([defender.col + stepC, defender.row + stepR]);
  }
  for (const [fc, fr] of checkPairs) {
    if (fc >= 0 && fc < TAC_COLS && fr >= 0 && fr < TAC_ROWS) {
      const ft = tac.grid[fr][fc];
      if (ft === 'obstacle' || ft === 'barrel' || ft === 'block') return true;
    }
  }
  return false;
}

// Hilfsabfrage für das Schild-Icon auf dem Trupp-Banner: steht die Einheit direkt neben einem Deckungsobjekt?
function isUnitAdjacentToCoverObstacle(tac, u) {
  for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const nc = u.col + dc, nr = u.row + dr;
    if (nc >= 0 && nc < TAC_COLS && nr >= 0 && nr < TAC_ROWS) {
      const t = tac.grid[nr][nc];
      if (t === 'obstacle' || t === 'barrel') return true;
    }
  }
  return false;
}

// HARTE ENGSTELLEN- & EINHEITEN-BLOCKADE:
// 1. Jede besetzte Kachel (`occ`, egal ob Freund oder Feind!) blockiert Bewegung UND Weiterlaufen zu 100%!
// 2. Diagonale Schritte auf oder von Enterbrücken/Mauerbreschen (`plank`) oder um Hindernisse/Einheiten herum sind verboten ->
//    Wer auf einer Enterbrücke oder in einer Mauerbresche steht, riegelt den Durchgang komplett ab!
function computeTacReachableAndTargets(tac, unit) {
  tac.reachable = {};
  tac.attackableIds = [];
  tac.shootableBarrels = [];
  if (!unit || unit.count <= 0) return;

  const isElevated = !!(tac.elevated[unit.row] && tac.elevated[unit.row][unit.col]);
  const effAtkRange = unit.atkRange + (unit.canShoot && isElevated ? 1 : 0);

  if (!unit.moved && !unit.acted) {
    const maxSteps = unit.moveRange + (unit.inspiredTurns > 0 ? 1 : 0);
    const distMap = {};
    const queue = [{ c: unit.col, r: unit.row, d: 0 }];
    distMap[`${unit.col},${unit.row}`] = 0;

    while (queue.length > 0) {
      const cur = queue.shift();
      if (cur.d >= maxSteps) continue;
      const curTile = tac.grid[cur.r][cur.c];
      const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, 1 * -1]];
      // Korrekte 8 Richtungen ohne Tippfehler:
      const eightDirs = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
      for (const [dc, dr] of eightDirs) {
        const nc = cur.c + dc, nr = cur.r + dr;
        if (!isTacTileWalkable(tac, nc, nr)) continue;

        const nextTile = tac.grid[nr][nc];
        const isDiag = (dc !== 0 && dr !== 0);

        // Engstellen (Enterbrücken & Mauerbreschen = 'plank') dürfen NUR geradeaus betreten/verlassen werden,
        // und diagonal darf man sich niemals an Hindernissen oder anderen Einheiten vorbeiquetschen!
        if (isDiag) {
          if (curTile === 'plank' || nextTile === 'plank') continue;
          if (!isTacTileWalkable(tac, cur.c + dc, cur.r) || !isTacTileWalkable(tac, cur.c, cur.r + dr)) continue;
          if (getTacUnitAt(tac, cur.c + dc, cur.r) || getTacUnitAt(tac, cur.c, cur.r + dr)) continue;
        }

        // Jede andere Einheit (auch eigene!) blockiert das Feld physisch!
        const occ = getTacUnitAt(tac, nc, nr);
        if (occ) continue;

        const stepCost = isDiag ? 1.35 : 1.0;
        const nd = cur.d + stepCost;
        if (nd > maxSteps + 0.05) continue;

        const key = `${nc},${nr}`;
        if (distMap[key] === undefined || nd < distMap[key]) {
          distMap[key] = nd;
          tac.reachable[key] = nd;
          queue.push({ c: nc, r: nr, d: nd });
        }
      }
    }
  }

  if (!unit.acted) {
    for (const other of tac.units) {
      if (other.count <= 0 || other.team === unit.team) continue;
      const dist = Math.hypot(other.col - unit.col, other.row - unit.row);
      if (dist <= 1.55) {
        // Über den offenen Meeresgraben (`gap`) hinweg kein Schwert-Nahkampf (nur über die Enterbrücke!)
        const crossesSeaGap = tac.isVerticalShipBattle && ((unit.row < SHIP_GAP_ROW && other.row > SHIP_GAP_ROW) || (unit.row > SHIP_GAP_ROW && other.row < SHIP_GAP_ROW));
        const crossesFortWall = (boardingState && boardingState.mode === 'fort') && ((unit.col < FORT_WALL_COL && other.col > FORT_WALL_COL) || (unit.col > FORT_WALL_COL && other.col < FORT_WALL_COL));
        if (!crossesSeaGap && !crossesFortWall) {
          tac.attackableIds.push(other.id);
        } else if (unit.canShoot && hasTacLineOfSight(tac, unit.col, unit.row, other.col, other.row)) {
          tac.attackableIds.push(other.id);
        }
      } else if (unit.canShoot && dist <= effAtkRange + 0.35 && hasTacLineOfSight(tac, unit.col, unit.row, other.col, other.row)) {
        tac.attackableIds.push(other.id);
      }
    }

    if (unit.canShoot) {
      for (let r = 0; r < TAC_ROWS; r++) {
        for (let col = 0; col < TAC_COLS; col++) {
          if (tac.grid[r][col] === 'barrel') {
            const d = Math.hypot(col - unit.col, r - unit.row);
            if (d <= effAtkRange + 0.35 && hasTacLineOfSight(tac, unit.col, unit.row, col, r)) {
              tac.shootableBarrels.push(`${col},${r}`);
            }
          }
        }
      }
    }
  }
}

function triggerUnitAnim(u, stateName, durationTicks) {
  if (!u) return;
  u.animState = stateName;
  u.animTimer = durationTicks;
  u.animMaxTimer = Math.max(1, durationTicks);
}

function startBattlefieldVictoryCelebration(st) {
  if (!st || !st.tac) return;
  const tac = st.tac;
  tac.victoryTick = 1;
  tac.victoryConfetti = [];
  for (let i = 0; i < 42; i++) {
    tac.victoryConfetti.push({
      x: 120 + Math.random() * 740,
      y: 40 + Math.random() * 180,
      vx: (Math.random() - 0.5) * 2.2,
      vy: 0.7 + Math.random() * 1.6,
      sz: 2.5 + Math.random() * 3.2,
      col: i % 3 === 0 ? '#fde047' : (i % 3 === 1 ? '#f59e0b' : '#4ade80')
    });
  }
  for (const u of tac.units) {
    if (u.team === 'player' && u.count > 0) {
      triggerUnitAnim(u, 'attack', 9999);
    }
  }
}

function detonateTacticalPowderBarrel(tac, bCol, bRow, shooterLabel) {
  if (!boardingState || tac.grid[bRow][bCol] !== 'barrel') return;
  tac.grid[bRow][bCol] = 'floor';
  tac.propMap[bRow][bCol] = null;
  tac.fireTurns[bRow][bCol] = 2;

  SoundFX.play('broadside');
  boardingState.screenShake = 9;

  const c = document.getElementById('boardingAnimCanvas');
  if (c) {
    const pt = tacGridToScreen(bCol, bRow, c);
    tac.explosions.push({ x: pt.x, y: pt.y, prog: 0 });
    for (let i = 0; i < 28; i++) {
      boardingState.sparks.push({
        x: pt.x + (Math.random() - 0.5) * 26, y: pt.y - 12 + (Math.random() - 0.5) * 20,
        vx: (Math.random() - 0.5) * 8, vy: (Math.random() - 0.8) * 7,
        life: 24 + Math.random() * 14, color: i % 2 === 0 ? '#fde047' : '#f97316'
      });
    }
    pushBoardingFloatingText('PULVERFASS-EXPLOSION!', pt.x, pt.y - 42, '#fb923c');
  }

  const hitLogParts = [];
  for (const u of tac.units) {
    if (u.count <= 0) continue;
    const d = Math.hypot(u.col - bCol, u.row - bRow);
    if (d <= 1.65) {
      const blastDmg = Math.round((d < 0.5 ? 48 : 34) * (0.9 + Math.random() * 0.25));
      const prev = u.count;
      u.hp = Math.max(0, u.hp - blastDmg);
      u.count = u.hp <= 0 ? 0 : (u.isSingleHero ? 1 : Math.max(1, Math.ceil(u.hp / u.hpPerMan)));
      triggerUnitAnim(u, 'hit', 22);
      const lost = Math.max(0, prev - u.count);
      hitLogParts.push(`${u.label} (-${blastDmg} HP${lost && !u.isSingleHero ? `, -${lost} Mann` : ''})`);
      if (c) {
        const upt = tacGridToScreen(u.col, u.row, c);
        pushBoardingFloatingText(`-${blastDmg} HP`, upt.x, upt.y - 32, '#ef4444');
      }
    }
  }

  boardingState.log.unshift(`${shooterLabel} sprengt die Pulverfässer! ${hitLogParts.length ? hitLogParts.join(' • ') : 'Brennende Trümmer!'}`);
  syncTacticalStateToCrewAndCheckEnd();
}

function applyRoundFireHazards(tac) {
  const c = document.getElementById('boardingAnimCanvas');
  for (let r = 0; r < TAC_ROWS; r++) {
    for (let col = 0; col < TAC_COLS; col++) {
      if ((tac.fireTurns[r][col] || 0) > 0) {
        const victim = getTacUnitAt(tac, col, r);
        if (victim) {
          const fDmg = 12 + Math.floor(Math.random() * 8);
          victim.hp = Math.max(0, victim.hp - fDmg);
          victim.count = victim.hp <= 0 ? 0 : (victim.isSingleHero ? 1 : Math.max(1, Math.ceil(victim.hp / victim.hpPerMan)));
          triggerUnitAnim(victim, 'hit', 18);
          if (c) {
            const pt = tacGridToScreen(col, r, c);
            pushBoardingFloatingText(`Brandschaden -${fDmg}`, pt.x, pt.y - 30, '#fb923c');
          }
        }
        tac.fireTurns[r][col] = Math.max(0, tac.fireTurns[r][col] - 1);
      }
    }
  }
  syncTacticalStateToCrewAndCheckEnd();
}

function applyPlayerBattleCasualtiesProportionally(st, deltaLost) {
  if (deltaLost <= 0) return;
  const cfg = st.deployCfg || null;
  const hasDoc = hasOfficerRole('surgeon') || hasOfficerRole('barber');
  const deadShare = hasDoc ? 0.30 : 0.42;

  // Anteil der Begleitschiffe fair abziehen, falls Begleitschiffe mitgekämpft haben!
  let escortLoss = 0;
  if (cfg && cfg.escortMen > 0 && cfg.participatingEscorts && cfg.participatingEscorts.length > 0) {
    const escShare = cfg.escortMen / Math.max(1, cfg.totalMen);
    escortLoss = Math.min(deltaLost, Math.round(deltaLost * escShare));
    let remEscLoss = escortLoss;
    for (const pe of cfg.participatingEscorts) {
      if (remEscLoss <= 0) break;
      if (pe.escRef && pe.escRef.crew > 3) {
        const take = Math.min(remEscLoss, Math.max(0, Math.floor(pe.escRef.crew - 3)));
        pe.escRef.crew = Math.max(3, pe.escRef.crew - take * 0.6);
        remEscLoss -= take;
      }
    }
  }

  const flagLoss = Math.max(0, deltaLost - escortLoss);
  if (flagLoss > 0) {
    let killed = 0;
    for (let k = 0; k < flagLoss; k++) {
      if (Math.random() < deadShare && player.crew > 3) killed++;
    }
    const wounded = Math.max(0, flagLoss - killed);
    player.crew = Math.max(2, player.crew - killed);
    player.woundedCrew = Math.min(Math.max(0, player.crew - 2), (player.woundedCrew || 0) + wounded);
    if ((cfg && cfg.isAwayForce) && game.awayParty && game.awayParty.active) {
      game.awayParty.size = Math.max(2, game.awayParty.size - flagLoss);
    }
  }
  clampCrewEquipmentToCrewSize();
  updateHUD();
}

function syncTacticalStateToCrewAndCheckEnd() {
  if (!boardingState || !boardingState.tac) return false;
  const st = boardingState;
  const tac = st.tac;

  const enemyHeroAlive = tac.units.some(u => u.team === 'enemy' && u.isSingleHero && u.count > 0);
  const playerHeroAlive = tac.units.some(u => u.team === 'player' && u.isSingleHero && u.count > 0);

  // 1. SYMMETRISCHER KOMMANDANTEN-SCHOCK BEIM GEGNER: Fällt der feindliche Kapitän, bricht Panik aus!
  if (!enemyHeroAlive && !tac._enemyCapFallenHandled) {
    tac._enemyCapFallenHandled = true;
    const curEnemyCrew = tac.units.filter(u => u.team === 'enemy' && !u.isSingleHero && u.count > 0).reduce((s, u) => s + u.count, 0);
    const startEnemyTotal = Math.max(4, st.enemy.maxCrew || 16);

    if (curEnemyCrew <= 5 || (curEnemyCrew / startEnemyTotal) <= 0.34) {
      for (const eu of tac.units) {
        if (eu.team === 'enemy') { eu.count = 0; eu.hp = 0; }
      }
      st.enemy.crew = 0;
      st.phase = 'victory';
      tac.aiBusy = false;
      startBattlefieldVictoryCelebration(st);
      SoundFX.play('coin');
      st.log.unshift(`FEINDLICHER KOMMANDANT GEFALLEN! Die geschwächte Besatzung von „${st.enemy.name}“ wirft die Waffen weg und kapituliert sofort!`);
      renderBoardingModal();
      return true;
    } else {
      let fledEnemy = 0;
      for (const eu of tac.units) {
        if (eu.team === 'enemy' && !eu.isSingleHero && eu.count > 1) {
          const drop = Math.max(1, Math.round(eu.count * 0.25));
          eu.count = Math.max(1, eu.count - drop);
          eu.hp = Math.min(eu.hp, eu.count * eu.hpPerMan);
          fledEnemy += drop;
        }
      }
      tac.enemyCapShockPenalty = 0.80;
      st.log.unshift(`Der feindliche Anführer geht zu Boden! Panik in den Reihen des Gegners: ${fledEnemy} Mann fliehen unter Deck (-20% Kampfkraft)!`);
    }
  }

  // 2. MORAL-KOLLAPS, FLUCHT ODER KAPITULATION, WENN DEIN KAPITÄN SCHWER VERWUNDET FÄLLT!
  if (!playerHeroAlive && !tac._playerCapFallenHandled) {
    tac._playerCapFallenHandled = true;
    const hasCommandOfficer = hasOfficerRole('quartermaster') || hasOfficerRole('boatswain');
    const moraleDrop = hasCommandOfficer ? 18 : 35;
    player.morale = Math.max(5, Math.round((player.morale || 70) - moraleDrop));

    const aliveAllies = tac.units.filter(u => u.team === 'player' && !u.isSingleHero && u.count > 0);
    const allyMenCount = aliveAllies.reduce((s, u) => s + u.count, 0);

    if (player.morale < 20 || allyMenCount <= 4) {
      // Totale Demoralisierung -> Sofortige Kapitulation, um das Leben des blutenden Kapitäns zu retten!
      const preSurrenderLost = Math.max(0, (tac.initialPlayerTotal || allyMenCount) - allyMenCount - (tac.playerCasualtiesTaken || 0));
      if (preSurrenderLost > 0) {
        tac.playerCasualtiesTaken = (tac.playerCasualtiesTaken || 0) + preSurrenderLost;
        applyPlayerBattleCasualtiesProportionally(st, preSurrenderLost);
      }
      st.phase = 'defeat';
      tac.aiBusy = false;
      updateHUD();
      st.log.unshift(`KAPITÄN GEFALLEN & MORAL GEBROCHEN (${player.morale}%)! Deine Mannschaft streckt die Waffen, um dein Leben zu retten!`);
      renderBoardingModal();
      return true;
    } else if (player.morale < 48) {
      // Teilweise Massenflucht + Schock-Malus!
      let fledMen = 0;
      for (const pu of aliveAllies) {
        if (pu.count > 2) {
          const fleeCnt = Math.max(1, Math.round(pu.count * 0.26));
          pu.count = Math.max(1, pu.count - fleeCnt);
          pu.hp = Math.min(pu.hp, pu.count * pu.hpPerMan);
          fledMen += fleeCnt;
        }
      }
      // Geflohene zählen nicht als Tote, scheiden aber aus dem Gefecht aus (initialPlayerTotal anpassen!)
      tac.initialPlayerTotal = Math.max(2, (tac.initialPlayerTotal || 10) - fledMen);
      tac.playerCapShockPenalty = 0.80;
      st.log.unshift(`KAPITÄN VERWUNDET AM BODEN (-${moraleDrop}% Moral)! ${fledMen} Matrosen fliehen panisch zum Boot; der Rest kämpft unter Schock (-20% ATK) weiter!`);
    } else {
      tac.playerCapShockPenalty = 0.90;
      st.log.unshift(`Dein Kapitän wird verwundet hinter die Linie gezogen (-${moraleDrop}% Moral) — ${hasCommandOfficer ? 'dein Quartiermeister brüllt „Haltet die Stellung!“' : 'doch die eiserne Disziplin der Crew hält stand!'}`);
    }
    updateHUD();
  }

  const enemyRemaining  = tac.units.filter(u => u.team === 'enemy' && u.count > 0).reduce((s, u) => s + u.count, 0);
  const playerCrewRemaining = tac.units.filter(u => u.team === 'player' && !u.isSingleHero && u.count > 0).reduce((s, u) => s + u.count, 0);
  const playerRemaining = playerCrewRemaining + (playerHeroAlive ? 1 : 0);

  st.enemy.crew = enemyRemaining;

  const totalLostSoFar = Math.max(0, (tac.initialPlayerTotal || playerRemaining) - playerRemaining);
  const deltaLost = totalLostSoFar - (tac.playerCasualtiesTaken || 0);
  if (deltaLost > 0) {
    tac.playerCasualtiesTaken = totalLostSoFar;
    applyPlayerBattleCasualtiesProportionally(st, deltaLost);
  }

  if (enemyRemaining <= 0) {
    st.enemy.crew = 0;
    st.phase = 'victory';
    tac.aiBusy = false;
    startBattlefieldVictoryCelebration(st);
    SoundFX.play('coin');
    st.log.unshift(`SIEG! Alle feindlichen Verbände zerschlagen – "${st.enemy.name}" streicht die Flagge!`);
    renderBoardingModal();
    return true;
  }

  if (playerRemaining <= 0 || getEffectiveHealthyCrew() <= 1) {
    st.phase = 'defeat';
    tac.aiBusy = false;
    st.log.unshift('Niederlage! Deine Streitmacht wurde auf dem Schlachtfeld aufgerieben!');
    renderBoardingModal();
    return true;
  }
  return false;
}

function executeTacticalAttack(attacker, defender) {
  if (!boardingState || !boardingState.tac || !attacker || !defender) return;
  const st = boardingState;
  const tac = st.tac;
  const dist = Math.hypot(defender.col - attacker.col, defender.row - attacker.row);
  const crossesBarrier = (tac.isVerticalShipBattle && ((attacker.row < SHIP_GAP_ROW && defender.row > SHIP_GAP_ROW) || (attacker.row > SHIP_GAP_ROW && defender.row < SHIP_GAP_ROW)))
    || (st.mode === 'fort' && ((attacker.col < FORT_WALL_COL && defender.col > FORT_WALL_COL) || (attacker.col > FORT_WALL_COL && defender.col < FORT_WALL_COL)));
  const isMelee = dist <= 1.55 && !crossesBarrier;

  if (defender.col !== attacker.col) {
    attacker.facingRight = defender.col > attacker.col;
    defender.facingRight = attacker.col > defender.col;
  }
  triggerUnitAnim(attacker, 'attack', 52);
  triggerUnitAnim(defender, 'hit', 34);

  if (isMelee) {
    attacker.lungeOffX = (defender.col - attacker.col) * 0.40;
    attacker.lungeOffY = (defender.row - attacker.row) * 0.40;
    defender.lungeOffX = (defender.col - attacker.col) * 0.14;
    defender.lungeOffY = (defender.row - attacker.row) * 0.14;
  }

  const shockMult   = attacker.team === 'player' ? (tac.playerCapShockPenalty || 1.0) : (tac.enemyCapShockPenalty || 1.0);
  const moraleMult  = (attacker.team === 'player' ? (0.80 + 0.35 * ((player.morale || 80) / 100)) : 1.0) * shockMult;
  const inspireMult = attacker.inspiredTurns > 0 ? 1.25 : 1.0;
  const highGround  = (!isMelee && tac.elevated[attacker.row] && tac.elevated[attacker.row][attacker.col] && !(tac.elevated[defender.row] && tac.elevated[defender.row][defender.col])) ? 1.16 : 1.0;

  const hasCover = !isMelee && hasDirectionalCoverAgainst(tac, attacker, defender);
  const coverRed = hasCover ? 0.40 : 0;
  const stanceRed = defender.defending ? 0.32 : 0;
  // Einheiten auf einer Engstelle (`plank`) im Verteidigungsmodus erhalten +12% zusätzlichen Schildwall-Schutz!
  const chokeBonus = (defender.defending && tac.grid[defender.row][defender.col] === 'plank') ? 0.12 : 0;
  const totalMitigation = Math.min(0.82, defender.defBonus * 0.65 + coverRed + stanceRed + chokeBonus);

  const effMenPower = attacker.isSingleHero ? (attacker.heroCombatMenEq || 8) : attacker.count;
  const rangePenalty = (isMelee && attacker.role === 'musketeers') ? 0.68 : (!isMelee ? 0.90 : 1.14);
  const rawDmg = (8 + effMenPower * 3.1) * attacker.atkMult * moraleMult * inspireMult * highGround * rangePenalty * (0.88 + Math.random() * 0.24);
  const finalDmg = Math.max(4, Math.round(rawDmg * (1 - totalMitigation)));

  const prevCount = defender.count;
  defender.hp = Math.max(0, defender.hp - finalDmg);
  defender.count = defender.hp <= 0 ? 0 : (defender.isSingleHero ? 1 : Math.max(1, Math.ceil(defender.hp / defender.hpPerMan)));
  const menDown = defender.isSingleHero ? 0 : Math.max(0, prevCount - defender.count);

  const c = document.getElementById('boardingAnimCanvas');
  if (c) {
    const pFrom = tacGridToScreen(attacker.col, attacker.row, c, getTileElevationPx(tac, attacker.col, attacker.row));
    const pTo   = tacGridToScreen(defender.col, defender.row, c, getTileElevationPx(tac, defender.col, defender.row));
    if (!isMelee) {
      SoundFX.play(attacker.isNative ? 'sail_flap' : 'cannon');
      tac.projectiles.push({
        x0: pFrom.x + (attacker.facingRight ? 14 : -14), y0: pFrom.y - 22,
        x1: pTo.x, y1: pTo.y - 18,
        prog: 0, color: attacker.isGhost ? '#34d399' : (attacker.isNative ? '#a3e635' : '#fde047')
      });
      if (!attacker.isNative) {
        for (let sm = 0; sm < 7; sm++) {
          tac.smokePuffs.push({
            x: pFrom.x + (attacker.facingRight ? 18 : -18) + (Math.random() - 0.5) * 14,
            y: pFrom.y - 24 + (Math.random() - 0.5) * 10,
            r: 6 + Math.random() * 6, vx: (attacker.facingRight ? 0.45 : -0.45), vy: -0.45 - Math.random() * 0.3,
            life: 36, maxLife: 36
          });
        }
      }
    } else {
      SoundFX.play('sword');
      st.slashes.push({ x: pTo.x, y: pTo.y - 18, r: 25, startAng: -1.1, endAng: 1.1, life: 16, maxLife: 16, color: attacker.isGhost ? '#34d399' : '#fb923c' });
    }
    for (let sp = 0; sp < 14; sp++) {
      st.sparks.push({
        x: pTo.x + (Math.random() - 0.5) * 20, y: pTo.y - 16 + (Math.random() - 0.5) * 18,
        vx: (Math.random() - 0.5) * 5, vy: (Math.random() - 0.8) * 4.5, life: 18 + Math.random() * 10,
        color: isMelee ? '#fb923c' : '#fde047'
      });
    }
    const covTxt = hasCover ? ' (Deckung!)' : '';
    pushBoardingFloatingText(menDown > 0 ? `-${menDown} Mann (-${finalDmg})${covTxt}` : `-${finalDmg} HP${covTxt}`, pTo.x, pTo.y - 40, defender.team === 'enemy' ? '#fde047' : '#f87171');
  }

  st.screenShake = isMelee ? 4.8 : 3.2;
  st.log.unshift(`${attacker.label} greift ${defender.label} an: -${finalDmg} HP${hasCover ? ' [Deckung -40%]' : ''}${highGround > 1 ? ' [Achterdeck +16%]' : ''}${menDown > 0 ? ` (${menDown} ausgeschaltet)` : ''}`);

  if (isMelee && defender.count > 0 && defender.role !== 'musketeers' && defender.role !== 'native_bow') {
    const defPower = defender.isSingleHero ? (defender.heroCombatMenEq || 7) : defender.count;
    const riposteDmg = Math.max(2, Math.round((4 + defPower * 1.35) * defender.atkMult * (1 - Math.min(0.72, attacker.defBonus * 0.65))));
    const prevAtkCnt = attacker.count;
    attacker.hp = Math.max(0, attacker.hp - riposteDmg);
    attacker.count = attacker.hp <= 0 ? 0 : (attacker.isSingleHero ? 1 : Math.max(1, Math.ceil(attacker.hp / attacker.hpPerMan)));
    const atkLost = attacker.isSingleHero ? 0 : Math.max(0, prevAtkCnt - attacker.count);
    if (c && (atkLost > 0 || riposteDmg >= 5)) {
      const pFrom = tacGridToScreen(attacker.col, attacker.row, c);
      pushBoardingFloatingText(atkLost > 0 ? `Gegenschlag -${atkLost}` : `-${riposteDmg}`, pFrom.x, pFrom.y - 38, attacker.team === 'enemy' ? '#fde047' : '#fca5a5');
    }
  }

  attacker.acted = true;
  attacker.moved = true;
  syncTacticalStateToCrewAndCheckEnd();
}

function advanceTacticalSelectionOrEndPlayerTurn(delayMs = 520) {
  if (!boardingState || !boardingState.tac || boardingState.phase !== 'combat') return;
  const tac = boardingState.tac;
  if (tac.turnTeam !== 'player') return;

  if (_pendingPlayerAdvanceTimer) {
    clearTimeout(_pendingPlayerAdvanceTimer);
    _pendingPlayerAdvanceTimer = null;
  }
  tac.playerStepLock = true;
  renderBoardingModal();

  _pendingPlayerAdvanceTimer = setTimeout(() => {
    _pendingPlayerAdvanceTimer = null;
    if (!boardingState || !boardingState.tac || boardingState.phase !== 'combat') return;
    const tNow = boardingState.tac;
    tNow.playerStepLock = false;
    if (tNow.turnTeam !== 'player') return;
    const nextReady = tNow.units.find(u => u.team === 'player' && u.count > 0 && !u.acted);
    if (nextReady) {
      tNow.selectedId = nextReady.id;
      computeTacReachableAndTargets(tNow, nextReady);
      renderBoardingModal();
    } else {
      endPlayerTacticalTurn();
    }
  }, Math.max(120, delayMs));
}

window.handleTacticalGridClick = function(col, row) {
  if (!boardingState || !boardingState.tac || boardingState.phase !== 'combat') return;
  const tac = boardingState.tac;
  if (tac.turnTeam !== 'player' || tac.aiBusy || tac.playerStepLock) return;

  const clickedUnit = getTacUnitAt(tac, col, row);
  const sel = tac.units.find(u => u.id === tac.selectedId && u.count > 0);

  if (clickedUnit && clickedUnit.team === 'player') {
    if (!clickedUnit.acted) {
      tac.selectedId = clickedUnit.id;
      computeTacReachableAndTargets(tac, clickedUnit);
      SoundFX.play('card');
      renderBoardingModal();
    }
    return;
  }

  if (!sel || sel.acted) return;

  const cellKey = `${col},${row}`;
  if (tac.grid[row][col] === 'barrel' && tac.shootableBarrels.includes(cellKey)) {
    if (col !== sel.col) sel.facingRight = col > sel.col;
    triggerUnitAnim(sel, 'attack', 50);
    sel.acted = true;
    sel.moved = true;
    detonateTacticalPowderBarrel(tac, col, row, sel.label);
    if (boardingState && boardingState.phase === 'combat') {
      advanceTacticalSelectionOrEndPlayerTurn(660);
    }
    return;
  }

  if (clickedUnit && clickedUnit.team === 'enemy' && tac.attackableIds.includes(clickedUnit.id)) {
    executeTacticalAttack(sel, clickedUnit);
    if (boardingState && boardingState.phase === 'combat') {
      advanceTacticalSelectionOrEndPlayerTurn(640);
    }
    return;
  }

  if (!sel.moved && tac.reachable[cellKey] !== undefined) {
    if (col !== sel.col) sel.facingRight = col > sel.col;
    sel.col = col;
    sel.row = row;
    sel.moved = true;
    SoundFX.play('card');
    computeTacReachableAndTargets(tac, sel);
    if (tac.attackableIds.length === 0 && tac.shootableBarrels.length === 0) {
      sel.acted = true;
      advanceTacticalSelectionOrEndPlayerTurn(540);
    } else {
      renderBoardingModal();
    }
  }
};

window.tacticalUnitDefendAction = function() {
  if (!boardingState || !boardingState.tac || boardingState.phase !== 'combat') return;
  const tac = boardingState.tac;
  if (tac.turnTeam !== 'player' || tac.aiBusy || tac.playerStepLock) return;
  const sel = tac.units.find(u => u.id === tac.selectedId && u.count > 0);
  if (!sel || sel.acted) return;

  sel.defending = true;
  sel.acted = true;
  sel.moved = true;
  const onChoke = tac.grid[sel.row][sel.col] === 'plank';
  const hasDoc = hasOfficerRole('surgeon') || hasOfficerRole('barber');
  if (hasDoc && (player.woundedCrew || 0) > 0) {
    player.woundedCrew = Math.max(0, player.woundedCrew - 1);
  }
  SoundFX.play('card');
  boardingState.log.unshift(`${sel.label} riegelt seine Stellung ab (+${onChoke ? '44% Engstellen-Schildwall!' : '32% Abwehr'}${hasDoc ? ', Schiffsarzt versorgt 1 Verwundeten' : ''})!`);
  advanceTacticalSelectionOrEndPlayerTurn();
};

window.tacticalCaptainRallyAction = function() {
  if (!boardingState || !boardingState.tac || boardingState.phase !== 'combat') return;
  const tac = boardingState.tac;
  if (tac.turnTeam !== 'player' || tac.aiBusy || tac.playerStepLock || tac.rallyCooldown > 0) return;
  const capUnit = tac.units.find(u => u.team === 'player' && u.role === 'captain' && u.count > 0);
  if (!capUnit || capUnit.acted) return;

  tac.rallyCooldown = 3;
  triggerUnitAnim(capUnit, 'attack', 24);
  for (const ally of tac.units) {
    if (ally.team === 'player' && ally.count > 0) ally.inspiredTurns = 2;
  }
  capUnit.acted = true;
  SoundFX.play('horn');
  const c = document.getElementById('boardingAnimCanvas');
  if (c) {
    const pt = tacGridToScreen(capUnit.col, capUnit.row, c);
    pushBoardingFloatingText('STURMBEFEHL! (+25% ATK)', pt.x, pt.y - 38, '#4ade80');
  }
  boardingState.log.unshift('Kapitäns-Sprachrohr! Alle eigenen Verbände erhalten +25% Kampfkraft & +1 Bewegung!');
  advanceTacticalSelectionOrEndPlayerTurn();
};

function calcBridgeAwareDistance(tac, fromC, fromR, toC, toR) {
  if (tac.isVerticalShipBattle && ((fromR < SHIP_GAP_ROW && toR > SHIP_GAP_ROW) || (fromR > SHIP_GAP_ROW && toR < SHIP_GAP_ROW))) {
    let best = 99;
    for (let bc = 0; bc < TAC_COLS; bc++) {
      if (tac.grid[SHIP_GAP_ROW][bc] === 'plank') {
        best = Math.min(best, Math.hypot(bc - fromC, SHIP_GAP_ROW - fromR) + Math.hypot(toC - bc, toR - SHIP_GAP_ROW));
      }
    }
    return best;
  }
  if (!tac.isVerticalShipBattle && ((fromC > FORT_WALL_COL && toC < FORT_WALL_COL) || (fromC < FORT_WALL_COL && toC > FORT_WALL_COL)) && (tac.grid[fromR][FORT_WALL_COL] === 'block' || tac.grid[fromR][FORT_WALL_COL] === 'gap')) {
    let best = 99;
    for (let br = 0; br < TAC_ROWS; br++) {
      if (tac.grid[br][FORT_WALL_COL] === 'plank') {
        best = Math.min(best, Math.hypot(FORT_WALL_COL - fromC, br - fromR) + Math.hypot(toC - FORT_WALL_COL, toR - br));
      }
    }
    return best;
  }
  return Math.hypot(toC - fromC, toR - fromR);
}

window.endPlayerTacticalTurn = function() {
  if (!boardingState || !boardingState.tac || boardingState.phase !== 'combat') return;
  const tac = boardingState.tac;
  if (tac.aiBusy) return;

  tac.turnTeam = 'enemy';
  tac.aiBusy = true;
  tac.reachable = {};
  tac.attackableIds = [];
  tac.shootableBarrels = [];
  for (const eUnit of tac.units) {
    if (eUnit.team === 'enemy' && eUnit.count > 0) {
      eUnit.moved = false;
      eUnit.acted = false;
      eUnit.defending = false;
    }
  }
  renderBoardingModal();

  const enemyQueue = tac.units.filter(u => u.team === 'enemy' && u.count > 0);
  let idx = 0;

  function stepNextEnemyUnit() {
    if (!boardingState || !boardingState.tac || boardingState.phase !== 'combat') return;
    if (idx >= enemyQueue.length) {
      applyRoundFireHazards(tac);
      if (!boardingState || boardingState.phase !== 'combat') return;

      boardingState.round++;
      if (tac.rallyCooldown > 0) tac.rallyCooldown--;
      tac.turnTeam = 'player';
      tac.aiBusy = false;
      for (const pUnit of tac.units) {
        if (pUnit.team === 'player' && pUnit.count > 0) {
          pUnit.moved = false;
          pUnit.acted = false;
          pUnit.defending = false;
          if (pUnit.inspiredTurns > 0) pUnit.inspiredTurns--;
        }
      }
      const firstReady = tac.units.find(u => u.team === 'player' && u.count > 0);
      tac.selectedId = firstReady ? firstReady.id : null;
      if (firstReady) computeTacReachableAndTargets(tac, firstReady);
      renderBoardingModal();
      return;
    }

    const eu = enemyQueue[idx++];
    if (!eu || eu.count <= 0) {
      setTimeout(stepNextEnemyUnit, 60);
      return;
    }

    computeTacReachableAndTargets(tac, eu);
    const pTargets = tac.units.filter(u => u.team === 'player' && u.count > 0);
    if (pTargets.length === 0) {
      syncTacticalStateToCrewAndCheckEnd();
      return;
    }

    for (const bKey of tac.shootableBarrels) {
      const [bcS, brS] = bKey.split(',');
      const bc = parseInt(bcS, 10), br = parseInt(brS, 10);
      const hitsPlayer = pTargets.some(pt => Math.hypot(pt.col - bc, pt.row - br) <= 1.55);
      const hitsSelf   = tac.units.some(au => au.team === 'enemy' && au.count > 0 && Math.hypot(au.col - bc, au.row - br) <= 1.35);
      if (hitsPlayer && !hitsSelf) {
        if (bc !== eu.col) eu.facingRight = bc > eu.col;
        triggerUnitAnim(eu, 'attack', 50);
        eu.acted = true; eu.moved = true;
        detonateTacticalPowderBarrel(tac, bc, br, eu.label);
        if (boardingState && boardingState.phase === 'combat') setTimeout(stepNextEnemyUnit, 760);
        return;
      }
    }

    if (eu.canShoot && tac.attackableIds.length > 0) {
      const target = tac.units.filter(u => tac.attackableIds.includes(u.id)).sort((a, b) => a.hp - b.hp)[0];
      if (target) {
        executeTacticalAttack(eu, target);
        if (boardingState && boardingState.phase === 'combat') setTimeout(stepNextEnemyUnit, 740);
        return;
      }
    }

    let bestDest = null, bestScore = Infinity;
    const candidates = [{ c: eu.col, r: eu.row }, ...Object.keys(tac.reachable).map(k => {
      const [cStr, rStr] = k.split(',');
      return { c: parseInt(cStr, 10), r: parseInt(rStr, 10) };
    })];

    for (const cand of candidates) {
      let minDist = Infinity;
      for (const pt of pTargets) {
        const d = calcBridgeAwareDistance(tac, cand.c, cand.r, pt.col, pt.row);
        if (d < minDist) minDist = d;
      }
      const adjCover = isUnitAdjacentToCoverObstacle(tac, { col: cand.c, row: cand.r }) ? -0.40 : 0;
      const firePenalty = (tac.fireTurns[cand.r] && tac.fireTurns[cand.r][cand.c] > 0) ? 4.0 : 0;
      const score = (eu.canShoot && minDist >= 2.2 && minDist <= eu.atkRange) ? (adjCover + firePenalty - 2.0) : (minDist + adjCover + firePenalty);
      if (score < bestScore) { bestScore = score; bestDest = cand; }
    }

    const didMove = !!(bestDest && (bestDest.c !== eu.col || bestDest.r !== eu.row));
    if (didMove) {
      if (bestDest.c !== eu.col) eu.facingRight = bestDest.c > eu.col;
      eu.col = bestDest.c;
      eu.row = bestDest.r;
      eu.moved = true;
    }

    const finishEnemyActionAfterStep = () => {
      if (!boardingState || boardingState.phase !== 'combat') return;
      computeTacReachableAndTargets(tac, eu);
      if (tac.attackableIds.length > 0) {
        const target = tac.units.filter(u => tac.attackableIds.includes(u.id)).sort((a, b) => a.hp - b.hp)[0];
        if (target) executeTacticalAttack(eu, target);
      } else {
        eu.defending = true;
        eu.acted = true;
      }
      if (boardingState && boardingState.phase === 'combat') {
        setTimeout(stepNextEnemyUnit, 720);
      }
    };

    if (didMove) {
      setTimeout(finishEnemyActionAfterStep, 460);
    } else {
      finishEnemyActionAfterStep();
    }
  }

  setTimeout(stepNextEnemyUnit, 420);
};

window.autoResolveTacticalRound = function() {
  if (!boardingState || !boardingState.tac || boardingState.phase !== 'combat') return;
  const tac = boardingState.tac;
  if (tac.turnTeam !== 'player' || tac.aiBusy) return;

  for (const pu of tac.units) {
    if (pu.team !== 'player' || pu.count <= 0 || pu.acted) continue;
    computeTacReachableAndTargets(tac, pu);
    const eUnits = tac.units.filter(u => u.team === 'enemy' && u.count > 0);
    if (eUnits.length === 0) break;

    if (pu.canShoot && tac.attackableIds.length > 0) {
      const tgt = tac.units.find(u => u.id === tac.attackableIds[0]);
      if (tgt) { executeTacticalAttack(pu, tgt); if (boardingState.phase !== 'combat') return; continue; }
    }

    let bestCell = null, bestD = Infinity;
    for (const k of Object.keys(tac.reachable)) {
      const [cS, rS] = k.split(',');
      const cc = parseInt(cS, 10), rr = parseInt(rS, 10);
      for (const eu of eUnits) {
        const d = calcBridgeAwareDistance(tac, cc, rr, eu.col, eu.row);
        if (d < bestD) { bestD = d; bestCell = { c: cc, r: rr }; }
      }
    }
    if (bestCell) {
      if (bestCell.c !== pu.col) pu.facingRight = bestCell.c > pu.col;
      pu.col = bestCell.c; pu.row = bestCell.r; pu.moved = true;
    }
    computeTacReachableAndTargets(tac, pu);
    if (tac.attackableIds.length > 0) {
      const tgt = tac.units.find(u => u.id === tac.attackableIds[0]);
      if (tgt) { executeTacticalAttack(pu, tgt); if (boardingState.phase !== 'combat') return; }
    } else {
      pu.defending = true; pu.acted = true;
    }
  }

  if (boardingState && boardingState.phase === 'combat') {
    endPlayerTacticalTurn();
  }
};

// Zeichnet einen plastischen, freigestellten 2.5D-Schiffsrumpf-Ausschnitt (inkl. 3D-Bordwand & Stückpforten!)
function drawHorizontalBroadsideShip25D(c, bctx, colStart, colEnd, rowStart, rowEnd, clsKey, faction, isGhost, rollOffY, isUpperEnemyShip) {
  const hullSpr = window.getBoardingDeckStrip ? getBoardingDeckStrip(clsKey, faction, isGhost) : null;

  const pTL = tacGridToScreen(colStart, rowStart, c);
  const pTR = tacGridToScreen(colEnd,   rowStart, c);
  const pBL = tacGridToScreen(colStart, rowEnd,   c);
  const pBR = tacGridToScreen(colEnd,   rowEnd,   c);

  const deckLeftX  = Math.min(pTL.x - pTL.tileW * 0.52, pBL.x - pBL.tileW * 0.52);
  const deckRightX = Math.max(pTR.x + pTR.tileW * 0.52, pBR.x + pBR.tileW * 0.52);
  const deckTopY   = pTL.baseY - pTL.tileH * 0.48 + rollOffY;
  const deckBotY   = pBL.baseY + pBL.tileH * 0.48 + rollOffY;
  const deckMidY   = (deckTopY + deckBotY) * 0.5;
  const deckW      = deckRightX - deckLeftX;
  const deckH      = deckBotY - deckTopY;

  bctx.save();

  if (hullSpr) {
    const drawX = deckLeftX - 24;
    const drawW = deckW + 48;
    const natAspect = Math.max(4.4, Math.min(5.5, hullSpr.width / Math.max(1, hullSpr.height)));
    const propH = Math.max(deckH * 1.52, drawW / (natAspect * 0.90));
    const drawH = Math.min(216, propH);
    let drawTopY = deckMidY - drawH * 0.43;
    if (drawTopY < 6) drawTopY = 6;
    if (drawTopY + drawH > c.height - 6) drawTopY = (c.height - 6) - drawH;
    const drawBotY = drawTopY + drawH;

    bctx.fillStyle = 'rgba(1, 8, 18, 0.72)';
    bctx.beginPath();
    bctx.ellipse(drawX + drawW * 0.5, drawBotY - 3, drawW * 0.48, 16, 0, 0, Math.PI * 2);
    bctx.fill();

    bctx.strokeStyle = isGhost ? 'rgba(52, 211, 153, 0.36)' : 'rgba(224, 242, 254, 0.38)';
    bctx.lineWidth = 2.0;
    bctx.beginPath();
    bctx.ellipse(drawX + drawW * 0.5, drawBotY - 2, drawW * 0.46, 8, 0, 0.08, Math.PI - 0.08);
    bctx.stroke();

    bctx.drawImage(hullSpr, 0, 0, hullSpr.width, hullSpr.height, drawX, drawTopY, drawW, drawH);
  } else {
    bctx.fillStyle = isGhost ? '#0c3b2e' : '#4a2e16';
    bctx.strokeStyle = '#1f1208';
    bctx.lineWidth = 3;
    bctx.beginPath();
    bctx.roundRect(deckLeftX, deckTopY, deckW, deckH, 16);
    bctx.fill();
    bctx.stroke();
  }

  bctx.restore();
}

function drawLandOrFortTerrain25D(c, bctx, st) {
  const w = c.width, h = c.height;
  const mode = st.mode;
  const isFort = mode === 'fort';
  const isVillage = mode === 'village';

  const facKey = (st.port && st.port.faction) || (st.enemy && st.enemy.faction) || 'spain';
  const archMap = { spain: 'arch_spain', england: 'arch_england', france: 'arch_france', netherlands: 'arch_merchant', denmark: 'arch_denmark', pirates: 'arch_pirates' };
  const archSheet = archMap[facKey] || 'arch_spain';

  const cobbleTex = window.getSeamlessRoofCell ? (getSeamlessRoofCell(archSheet, 0, 3) || getEnvAtlasCell('piers_stone', 0, 0)) : null;
  const grassTex  = window.getEnvAtlasCell ? (getEnvAtlasCell('env_terrain', 0, 0) || getEnvAtlasCell('jungle_dense', 0, 0)) : null;
  const sandTex   = window.getEnvAtlasCell ? getEnvAtlasCell('env_terrain', 1, 0) : null;

  const baseGrad = bctx.createLinearGradient(0, 0, w, h);
  if (isFort) {
    baseGrad.addColorStop(0, '#4b4338');
    baseGrad.addColorStop(0.52, '#575046');
    baseGrad.addColorStop(1, '#44403c');
  } else if (isVillage) {
    baseGrad.addColorStop(0, '#2e4c2b');
    baseGrad.addColorStop(0.45, '#8c734b');
    baseGrad.addColorStop(1, '#a68a5c');
  } else {
    baseGrad.addColorStop(0, '#163620');
    baseGrad.addColorStop(0.5, '#244729');
    baseGrad.addColorStop(1, '#1b3b22');
  }
  bctx.fillStyle = baseGrad;
  bctx.fillRect(-20, -20, w + 40, h + 40);

  bctx.save();
  bctx.globalAlpha = isFort ? 0.34 : 0.28;
  const mainTex = isFort ? cobbleTex : (isVillage ? sandTex : grassTex);
  if (mainTex) {
    for (let x = 0; x < w; x += 128) {
      for (let y = 36; y < h; y += 128) {
        bctx.drawImage(mainTex, x, y, 128, 128);
      }
    }
  }
  if (isFort && sandTex) {
    bctx.globalAlpha = 0.28;
    for (let x = 0; x < w * 0.48; x += 128) {
      for (let y = 36; y < h; y += 128) {
        bctx.drawImage(sandTex, x, y, 128, 128);
      }
    }
  }
  bctx.restore();
}

function resolvePropOrFortSprite(pKey) {
  if (!pKey) return null;
  if (String(pKey).startsWith('fort:')) {
    const subKey = pKey.slice(5);
    return window.getFortBreachSprite ? getFortBreachSprite(subKey) : null;
  }
  return window.getTacticalProp25DSprite ? getTacticalProp25DSprite(pKey) : null;
}

function resolveUnitAnimFrameIndex(u, movingNow, animTick, isVictoryPhase) {
  if (isVictoryPhase && u.team === 'player') {
    // Jubelnde Sieges-Geste im Wechsel zwischen erhobener Klinge (3/4) und Stand (0)!
    const vStep = Math.floor((animTick * 0.12 + (u.col || 0)) % 4);
    return vStep === 0 ? 0 : (vStep === 1 ? 3 : (vStep === 2 ? 4 : 3));
  }
  if (u.animState === 'attack' && u.animTimer > 0) {
    const prog = 1 - (u.animTimer / Math.max(1, u.animMaxTimer));
    if (prog < 0.30) return 3;
    if (prog < 0.68) return 4;
    return 5;
  }
  if (u.animState === 'hit' && u.animTimer > 0) {
    return 7;
  }
  if (movingNow) {
    return (Math.floor(animTick * 0.13) % 2 === 0) ? 1 : 2;
  }
  if (u.defending) {
    return 6;
  }
  return 0;
}

// Zeichnet die feierliche Sieges-Inszenierung direkt über dem eroberten 2.5D-Schlachtfeld!
function drawTacticalVictoryCelebrationOverlay(c, bctx, st) {
  const tac = st.tac;
  const w = c.width, h = c.height;
  tac.victoryTick = (tac.victoryTick || 0) + 1;
  const vt = tac.victoryTick;
  const fadeIn = Math.min(1, vt / 22);

  bctx.save();

  // 1. Goldener Sonnen- & Pulverdampf-Glanz über dem eroberten Deck / Festungshof
  const sunG = bctx.createRadialGradient(w * 0.5, h * 0.42, 20, w * 0.5, h * 0.42, w * 0.52);
  sunG.addColorStop(0, `rgba(253, 224, 71, ${(0.22 * fadeIn).toFixed(3)})`);
  sunG.addColorStop(0.55, `rgba(217, 119, 6, ${(0.10 * fadeIn).toFixed(3)})`);
  sunG.addColorStop(1, 'rgba(0, 0, 0, 0)');
  bctx.fillStyle = sunG;
  bctx.fillRect(0, 34, w, h - 34);

  // 2. Eroberter Flaggenmast mit gestrichener weißer Kapitulationsflagge unten + aufsteigender Spielerflagge oben!
  const poleSpr   = window.getVictoryBannerSprite ? getVictoryBannerSprite('vic_flagpole') : null;
  const chestSpr  = window.getVictoryBannerSprite ? getVictoryBannerSprite('vic_treasure') : null;
  const ribbonSpr = window.getVictoryBannerSprite ? getVictoryBannerSprite('vic_ribbon') : null;

  const playerFac = (game.allegiance || player.shipFaction || 'pirates');
  const isPlGhost = !!(player.isGhostShip || (game.captain && game.captain.isGhostCaptain));
  const flagFrame = Math.floor((st.animTick * 0.16) % 4);
  const winFlag   = window.getAnimatedFlagSprite ? getAnimatedFlagSprite(playerFac, flagFrame, isPlGhost) : null;

  const hoistProgress = Math.min(1, vt / 52);
  if (poleSpr) {
    const px = w * 0.16, py = h * 0.86;
    bctx.save();
    bctx.globalAlpha = fadeIn;
    bctx.drawImage(poleSpr, px - 68, py - 190, 136, 196);
    if (winFlag) {
      const flagTopY = (py - 48) - hoistProgress * 118;
      bctx.drawImage(winFlag, px - 4, flagTopY, 54, 35);
    }
    bctx.restore();
  }

  // 3. Überquellende erbeutete Schatz-/Prisentruhe rechts im Vordergrund!
  if (chestSpr) {
    bctx.save();
    bctx.globalAlpha = fadeIn;
    bctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
    bctx.shadowBlur = 16;
    bctx.drawImage(chestSpr, w * 0.72, h * 0.52, 215, 146);
    bctx.restore();
  }

  // 4. Goldene Siegesfunken & Lorbeerblätter
  if (tac.victoryConfetti) {
    for (const cf of tac.victoryConfetti) {
      cf.x += cf.vx + Math.sin(vt * 0.06 + cf.y * 0.05) * 0.4;
      cf.y += cf.vy;
      if (cf.y > h - 18) { cf.y = 38; cf.x = 120 + Math.random() * (w - 240); }
      bctx.fillStyle = cf.col;
      bctx.beginPath(); bctx.arc(cf.x, cf.y, cf.sz, 0, Math.PI * 2); bctx.fill();
    }
  }

  // 5. Großes barockes Sieges-Spruchband (vic_ribbon) mit dynamischer Überschrift!
  const bannerScale = 0.88 + 0.12 * Math.sin(Math.min(Math.PI * 0.5, vt / 18 * Math.PI * 0.5));
  const bw = 490 * bannerScale, bh = 210 * bannerScale;
  const bx = w * 0.5, by = 136;

  bctx.save();
  bctx.translate(bx, by);
  bctx.globalAlpha = fadeIn;
  bctx.shadowColor = 'rgba(0, 0, 0, 0.92)';
  bctx.shadowBlur = 22;
  if (ribbonSpr) {
    bctx.drawImage(ribbonSpr, -bw * 0.5, -bh * 0.5, bw, bh);
  }
  bctx.shadowBlur = 6;

  const vicHeadline = st.mode === 'fort'
    ? 'FESTUNG ERSTÜRMT!'
    : (st.mode === 'ship' ? 'SIEG! PRISE EROBERT!' : (st.mode === 'mutiny' ? 'MEUTEREI NIEDERGESCHLAGEN!' : 'SIEG AUF DEM SCHLACHTFELD!'));
  const vicSub = st.mode === 'fort'
    ? `${st.port ? st.port.name : 'Die Kolonie'} liegt dir zu Füßen — wähle unten dein Urteil!`
    : `„${st.enemy.name}“ hat kapituliert — entscheide unten über Beute & Prise!`;

  bctx.fillStyle = '#fef08a';
  bctx.font = "400 22.5px 'Pirata One', Georgia, serif";
  bctx.textAlign = 'center';
  bctx.textBaseline = 'middle';
  bctx.fillText(vicHeadline, 0, -4);

  bctx.fillStyle = '#f8fafc';
  bctx.font = "700 12.5px 'Crimson Pro', Georgia, serif";
  bctx.fillText(vicSub, 0, 20);
  bctx.restore();

  bctx.restore();
}

function drawTacticalGridBattlefield(c, bctx, st) {
  const tac = st.tac;
  const w = c.width, h = c.height;
  const mode = st.mode || 'ship';
  const isShip = mode === 'ship';
  const isMutiny = mode === 'mutiny';
  const isDeploy = st.phase === 'deploy';
  const isVictory = st.phase === 'victory';
  const isGhostEnemy = !!(st.enemy && st.enemy.isGhost);
  const isPlayerGhost = !!(player.isGhostShip || (game.captain && game.captain.isGhostCaptain));
  const playerHullFac = (game.allegiance || player.shipFaction || 'pirates');

  // 1. Ozean & plastische 7-Fraktionen-2.5D-Schiffsausschnitte (bzw. Land-/Festungsterrain)
  if (isShip || isMutiny) {
    const seaGrad = bctx.createLinearGradient(0, 0, 0, h);
    seaGrad.addColorStop(0, isGhostEnemy ? '#021c17' : '#041b2c');
    seaGrad.addColorStop(0.5, isGhostEnemy ? '#06372e' : '#0a3a58');
    seaGrad.addColorStop(1, isGhostEnemy ? '#03201b' : '#052236');
    bctx.fillStyle = seaGrad;
    bctx.fillRect(-20, -20, w + 40, h + 40);

    bctx.save();
    for (let wy = 46; wy < h - 12; wy += 24) {
      const drift = ((st.animTick * 0.75 + wy * 1.9) % 120) - 60;
      bctx.strokeStyle = isGhostEnemy ? 'rgba(52, 211, 153, 0.18)' : 'rgba(186, 230, 253, 0.22)';
      bctx.lineWidth = 1.6;
      for (let wx = 30; wx < w - 30; wx += 135) {
        bctx.beginPath();
        bctx.moveTo(wx + drift, wy);
        bctx.quadraticCurveTo(wx + drift + 22, wy - 4, wx + drift + 44, wy);
        bctx.stroke();
      }
    }
    bctx.restore();

    const rollE = Math.sin(st.animTick * 0.032 + 1.1) * 1.8;
    const rollP = Math.sin(st.animTick * 0.032) * 1.8;

    if (isMutiny) {
      drawHorizontalBroadsideShip25D(c, bctx, 1, 14, 3, 7, tac.pCls, playerHullFac, isPlayerGhost, rollP, false);
    } else {
      drawHorizontalBroadsideShip25D(c, bctx, tac.eC0, tac.eC1, tac.eSpec.r0, tac.eSpec.r1, tac.eCls, st.enemy.faction || 'spain', isGhostEnemy, rollE, true);
      drawHorizontalBroadsideShip25D(c, bctx, tac.pC0, tac.pC1, tac.pSpec.r0, tac.pSpec.r1, tac.pCls, playerHullFac, isPlayerGhost, rollP, false);

      const ov0 = Math.max(tac.pC0 + 1, tac.eC0 + 1);
      const ov1 = Math.min(tac.pC1 - 1, tac.eC1 - 1);
      for (const rc of [ov0, ov1]) {
        const topPt = tacGridToScreen(rc, SHIP_GAP_ROW - 1, c);
        const botPt = tacGridToScreen(rc, SHIP_GAP_ROW + 1, c);
        bctx.strokeStyle = '#d6c7a1';
        bctx.lineWidth = 2.2;
        bctx.beginPath();
        bctx.moveTo(topPt.x, topPt.baseY + topPt.tileH * 0.44 + rollE);
        bctx.quadraticCurveTo(topPt.x + 8, (topPt.baseY + botPt.baseY) * 0.5, botPt.x, botPt.baseY - botPt.tileH * 0.44 + rollP);
        bctx.stroke();
      }
    }
  } else {
    drawLandOrFortTerrain25D(c, bctx, st);
  }

  // 2. Enterbrücken / Festungs-Breschen & Kachel-Markierungen
  const selUnit = tac.units.find(u => u.id === tac.selectedId && u.count > 0);
  for (let r = 0; r < TAC_ROWS; r++) {
    for (let col = 0; col < TAC_COLS; col++) {
      const tType = tac.grid[r][col];
      if (tType === 'water') continue;

      const isElev = !!(tac.elevated[r] && tac.elevated[r][col]);
      const pt = tacGridToScreen(col, r, c, getTileElevationPx(tac, col, r));
      const tw = pt.tileW - 3, th = pt.tileH - 3;
      const rx = pt.x - tw * 0.5, ry = pt.y - th * 0.5;

      if (tType === 'plank') {
        const pSpecial = tac.propMap[r] && tac.propMap[r][col];
        if (pSpecial && String(pSpecial).startsWith('fort:')) {
          // Begehbare Stein-Trümmerbresche in der Kolonialmauer!
          const brSpr = resolvePropOrFortSprite(pSpecial);
          if (brSpr) {
            const bw = tw * 1.32, bh = th * 2.05;
            bctx.drawImage(brSpr, pt.x - bw * 0.5, pt.baseY - bh * 0.66, bw, bh);
          }
        } else {
          const bKey = (tac.bridgeMap[r] && tac.bridgeMap[r][col]) || (tac.isVerticalShipBattle ? 'plank_v' : 'breach_h');
          const bSpr = window.getBoardingBridgeSprite ? getBoardingBridgeSprite(bKey) : null;
          if (bSpr) {
            if (tac.isVerticalShipBattle) {
              const bw = tw * 0.98;
              const bh = th * 2.15;
              bctx.drawImage(bSpr, pt.x - bw * 0.5, pt.baseY - bh * 0.50, bw, bh);
            } else {
              const bw = tw * 1.65;
              const bh = th * 1.18;
              bctx.drawImage(bSpr, pt.x - bw * 0.5, pt.baseY - bh * 0.5, bw, bh);
            }
          }
        }
      } else if (tType === 'floor') {
        if (isDeploy && isCellInPlayerDeployZone(tac, col, r)) {
          const isHovD = tac.hoverCell && tac.hoverCell.col === col && tac.hoverCell.row === r;
          bctx.fillStyle = isHovD ? 'rgba(74, 222, 128, 0.32)' : 'rgba(74, 222, 128, 0.13)';
          bctx.strokeStyle = isHovD ? '#86efac' : 'rgba(74, 222, 128, 0.45)';
          bctx.lineWidth = isHovD ? 2.0 : 1.1;
          bctx.beginPath(); bctx.roundRect(rx + 2, ry + 2, tw - 4, th - 4, 5); bctx.fill(); bctx.stroke();
        } else if (!isVictory) {
          bctx.strokeStyle = isElev ? 'rgba(253, 224, 71, 0.22)' : 'rgba(255, 255, 255, 0.06)';
          bctx.lineWidth = 1.0;
          bctx.beginPath(); bctx.roundRect(rx + 2, ry + 2, tw - 4, th - 4, 5); bctx.stroke();
        }
      }

      if (!isDeploy && !isVictory) {
        const cellKey = `${col},${r}`;
        const isReach = tac.turnTeam === 'player' && !tac.aiBusy && tac.reachable[cellKey] !== undefined;
        const isHov   = tac.hoverCell && tac.hoverCell.col === col && tac.hoverCell.row === r;
        const isShootBarrel = tac.turnTeam === 'player' && !tac.aiBusy && tType === 'barrel' && tac.shootableBarrels.includes(cellKey);

        if (isReach) {
          bctx.fillStyle = isHov ? 'rgba(56, 189, 248, 0.42)' : 'rgba(56, 189, 248, 0.20)';
          bctx.strokeStyle = isHov ? '#bae6fd' : '#38bdf8';
          bctx.lineWidth = isHov ? 2.3 : 1.4;
          bctx.beginPath(); bctx.roundRect(rx + 3, ry + 3, tw - 6, th - 6, 6); bctx.fill(); bctx.stroke();
        } else if (isShootBarrel) {
          const pulse = 0.6 + 0.4 * Math.sin(st.animTick * 0.25);
          bctx.fillStyle = `rgba(249, 115, 22, ${0.30 * pulse})`;
          bctx.strokeStyle = '#f97316'; bctx.lineWidth = 2.4;
          bctx.beginPath(); bctx.ellipse(pt.x, pt.y + 4, tw * 0.42, th * 0.36, 0, 0, Math.PI * 2); bctx.fill(); bctx.stroke();
        }
      }
    }
  }

  // 3. Tiefensortierte 2.5D-Festungsmauern, unbegehbare Deckungsobjekte & Einheiten!
  const renderItems = [];

  for (let r = 0; r < TAC_ROWS; r++) {
    for (let col = 0; col < TAC_COLS; col++) {
      const tType = tac.grid[r][col];
      const pKey = tac.propMap[r][col];
      const fTurns = (tac.fireTurns[r] && tac.fireTurns[r][col]) || 0;
      const isElev = !!(tac.elevated[r] && tac.elevated[r][col]);
      const pt = tacGridToScreen(col, r, c, getTileElevationPx(tac, col, r));

      if (pKey && tType !== 'plank') {
        const isTallFortWall = String(pKey).startsWith('fort:wall_');
        renderItems.push({
          sortY: pt.baseY + (isTallFortWall ? 2 : 0),
          draw: () => {
            const spr = resolvePropOrFortSprite(pKey);
            if (spr) {
              if (isTallFortWall) {
                const isBastion = pKey === 'fort:wall_bastion';
                const pw = pt.tileW * (isBastion ? 1.48 : 1.18);
                const ph = pt.tileH * (isBastion ? 2.35 : 2.15);
                bctx.drawImage(spr, pt.x - pw * 0.5, pt.y - ph * 0.72, pw, ph);
              } else {
                const pw = pt.tileW * 1.04;
                const ph = pw * (spr.height / Math.max(1, spr.width));
                bctx.drawImage(spr, pt.x - pw * 0.5, pt.y - ph * 0.68, pw, ph);
              }
            }
            if (!isDeploy && !isVictory && tType === 'barrel' && tac.turnTeam === 'player' && !tac.aiBusy && tac.shootableBarrels.includes(`${col},${r}`)) {
              if (window.drawBattleUiIcon) drawBattleUiIcon(bctx, 'powder_keg', pt.x, pt.y - pt.tileW * 0.66, 20);
            }
          }
        });
      }

      if (fTurns > 0) {
        renderItems.push({
          sortY: pt.baseY + 3,
          draw: () => {
            const floatF = st.animTick * 0.24 + col * 1.7 + r * 2.3;
            const fw = pt.tileW * 0.88, fh = fw * 1.25;
            if (window.drawBlendedFireFx) {
              drawBlendedFireFx(bctx, isGhostEnemy ? 'ghost' : 'medium', floatF, pt.x, pt.y + fh * 0.12, fw, fh, 1.0);
            }
          }
        });
      }
    }
  }

  const tCellW = (window.FACTION_TACTICAL_TROOPS_ATLAS && FACTION_TACTICAL_TROOPS_ATLAS.cellW) || 128;
  const tCellH = (window.FACTION_TACTICAL_TROOPS_ATLAS && FACTION_TACTICAL_TROOPS_ATLAS.cellH) || 128;
  const facColors = { england: '#ef4444', spain: '#facc15', france: '#3b82f6', netherlands: '#f97316', denmark: '#fb7185', pirates: '#22c55e' };

  for (const u of tac.units) {
    if (u.count <= 0) continue;
    u.drawX += (u.col - u.drawX) * 0.095;
    u.drawY += (u.row - u.drawY) * 0.095;
    u.lungeOffX *= 0.88;
    u.lungeOffY *= 0.88;
    if (u.animTimer > 0 && !isVictory) {
      u.animTimer--;
      if (u.animTimer <= 0) u.animState = 'idle';
    }

    const curElevPx = getTileElevationPx(tac, u.drawX, u.drawY);
    const pt = tacGridToScreen(u.drawX + u.lungeOffX, u.drawY + u.lungeOffY, c, curElevPx);

    renderItems.push({
      sortY: pt.baseY + 4,
      draw: () => {
        const isSelected = selUnit && selUnit.id === u.id && (tac.turnTeam === 'player' || isDeploy) && !isVictory;
        const isTargetable = !isDeploy && !isVictory && tac.turnTeam === 'player' && !tac.aiBusy && tac.attackableIds.includes(u.id);
        const movingNow = Math.hypot(u.col - u.drawX, u.row - u.drawY) > 0.05;
        const unitSheet = window.getFactionTacticalTroopSheet ? getFactionTacticalTroopSheet(u.sheetKey) : null;

        // Taktischer Bodenring (zeigt bei Engstellen-Blockade einen goldenen Schildring!)
        bctx.save();
        if (isTargetable) {
          const pulse = 0.65 + 0.35 * Math.sin(st.animTick * 0.22);
          bctx.fillStyle = `rgba(239, 68, 68, ${0.30 * pulse})`;
          bctx.strokeStyle = '#ef4444'; bctx.lineWidth = 2.4;
          bctx.beginPath(); bctx.ellipse(pt.x, pt.y + 4, 21, 9.5, 0, 0, Math.PI * 2); bctx.fill(); bctx.stroke();
        } else if (isSelected) {
          bctx.fillStyle = 'rgba(74, 222, 128, 0.30)';
          bctx.strokeStyle = '#4ade80'; bctx.lineWidth = 2.4;
          bctx.beginPath(); bctx.ellipse(pt.x, pt.y + 4, 20, 9, 0, 0, Math.PI * 2); bctx.fill(); bctx.stroke();
        } else if (tac.grid[u.row][u.col] === 'plank') {
          bctx.fillStyle = 'rgba(251, 191, 36, 0.22)';
          bctx.strokeStyle = '#fbbf24'; bctx.lineWidth = 2.0;
          bctx.beginPath(); bctx.ellipse(pt.x, pt.y + 4, 19, 8.5, 0, 0, Math.PI * 2); bctx.fill(); bctx.stroke();
        } else {
          bctx.strokeStyle = u.team === 'player' ? (u.acted ? 'rgba(148,163,184,0.42)' : 'rgba(56,189,248,0.75)') : 'rgba(248,113,113,0.68)';
          bctx.lineWidth = 1.5;
          bctx.beginPath(); bctx.ellipse(pt.x, pt.y + 4, 17.5, 8, 0, 0, Math.PI * 2); bctx.stroke();
        }
        bctx.restore();

        // WICHTIG: Kapitäns-Einheit (`u.isSingleHero` / `u.role === 'captain'`) zeigt IMMER exakt 1 einzelne Kapitänsfigur!
        const figCount = (u.isSingleHero || u.role === 'captain')
          ? 1
          : Math.min(4, Math.max(1, Math.ceil(u.count / 5)));

        const formations = {
          1: [[0, 0]],
          2: [[-8, -1.5], [8, 2]],
          3: [[-9.5, -2], [9.5, -1.5], [0, 3.5]],
          4: [[-10, -3], [10, -3], [-6, 3.5], [8, 3.5]]
        };
        const subOffsets = formations[figCount] || formations[3];
        const frameCol = resolveUnitAnimFrameIndex(u, movingNow, st.animTick, isVictory);

        for (let f = 0; f < subOffsets.length; f++) {
          const [ox, oy] = subOffsets[f];
          const isHeroFig = !!(u.isSingleHero || u.role === 'captain');
          const figRow = u.sheetRow;
          const breathe = (frameCol === 0) ? Math.sin(st.animTick * 0.065 + f * 1.4) * 0.85 : 0;
          const victoryJump = (isVictory && u.team === 'player') ? Math.abs(Math.sin(st.animTick * 0.13 + f)) * 3.8 : 0;
          const stepBob = movingNow ? Math.abs(Math.sin(st.animTick * 0.20 + f * 1.2)) * 2.2 : victoryJump;
          const figH = (isHeroFig ? 46 : 36) * pt.scale;
          const figW = figH;
          const subFrame = movingNow ? ((Math.floor(st.animTick * 0.13 + f) % 2 === 0) ? 1 : 2) : frameCol;

          bctx.save();
          if (!isVictory && u.acted && u.team === 'player' && u.animState === 'idle') bctx.globalAlpha = 0.84;

          bctx.fillStyle = u.isGhost ? 'rgba(16,185,129,0.42)' : (u.team === 'player' ? 'rgba(34,197,94,0.32)' : 'rgba(239,68,68,0.32)');
          bctx.beginPath(); bctx.ellipse(pt.x + ox, pt.y + oy + 2, isHeroFig ? 11 : 8.5, 3.8, 0, 0, Math.PI * 2); bctx.fill();

          if (unitSheet) {
            bctx.translate(pt.x + ox, pt.y + oy - stepBob - breathe);
            if (!u.facingRight) bctx.scale(-1, 1);
            bctx.drawImage(
              unitSheet,
              subFrame * tCellW, figRow * tCellH, tCellW, tCellH,
              -figW * 0.5, -figH * 0.88, figW, figH
            );
          }
          bctx.restore();
        }

        // Scharfes Trupp-/Kapitäns-Banner mit 1714-Waffen-/Deckungs-Icon
        const badgeY = pt.y - (u.isSingleHero ? 50 : 45) * pt.scale;
        bctx.save();
        bctx.fillStyle = 'rgba(7, 13, 22, 0.92)';
        bctx.strokeStyle = u.isSingleHero && u.team === 'player' ? '#fde047' : (u.team === 'player' ? '#2ecc71' : (facColors[u.faction] || '#ef4444'));
        bctx.lineWidth = u.isSingleHero ? 1.8 : 1.4;
        bctx.beginPath(); bctx.roundRect(pt.x - 26, badgeY - 12, 52, 17, 4); bctx.fill(); bctx.stroke();

        const hpFrac = Math.max(0, Math.min(1, u.hp / Math.max(1, u.maxHp)));
        bctx.fillStyle = u.team === 'player' ? '#22c55e' : '#ef4444';
        bctx.fillRect(pt.x - 24, badgeY + 1.5, 48 * hpFrac, 2.4);

        const behindCover = isUnitAdjacentToCoverObstacle(tac, u);
        const badgeIcon = u.defending ? 'defend' : (u.inspiredTurns > 0 ? 'rally_horn' : (behindCover ? 'cover_crate' : u.iconKey));
        if (window.drawBattleUiIcon) {
          drawBattleUiIcon(bctx, badgeIcon, pt.x - 14, badgeY - 4, 14);
        }

        bctx.fillStyle = u.isSingleHero ? '#fde047' : '#f8fafc';
        bctx.font = "700 11.5px 'Crimson Pro', Georgia, serif";
        bctx.textAlign = 'left';
        bctx.fillText(u.isSingleHero ? 'KAP' : String(u.count), pt.x - 4, badgeY);
        bctx.restore();
      }
    });
  }

  renderItems.sort((a, b) => a.sortY - b.sortY);
  for (const it of renderItems) it.draw();

  // 4. Pulverdampf, Projektile & Pulverfass-Explosionen
  for (let i = tac.smokePuffs.length - 1; i >= 0; i--) {
    const sm = tac.smokePuffs[i];
    sm.x += sm.vx; sm.y += sm.vy; sm.r += 0.22; sm.life--;
    if (sm.life <= 0) { tac.smokePuffs.splice(i, 1); continue; }
    bctx.save();
    bctx.globalAlpha = (sm.life / sm.maxLife) * 0.48;
    bctx.fillStyle = '#cbd5e1';
    bctx.beginPath(); bctx.arc(sm.x, sm.y, sm.r, 0, Math.PI * 2); bctx.fill();
    bctx.restore();
  }

  for (let i = tac.projectiles.length - 1; i >= 0; i--) {
    const pr = tac.projectiles[i];
    pr.prog += 0.15;
    if (pr.prog >= 1) { tac.projectiles.splice(i, 1); continue; }
    const cx = pr.x0 + (pr.x1 - pr.x0) * pr.prog;
    const cy = pr.y0 + (pr.y1 - pr.y0) * pr.prog - Math.sin(pr.prog * Math.PI) * 14;
    bctx.save();
    bctx.strokeStyle = 'rgba(254, 249, 195, 0.55)';
    bctx.lineWidth = 2.2;
    bctx.beginPath(); bctx.moveTo(cx, cy); bctx.lineTo(cx - (pr.x1 - pr.x0) * 0.14, cy - (pr.y1 - pr.y0) * 0.14); bctx.stroke();
    bctx.fillStyle = pr.color;
    bctx.beginPath(); bctx.arc(cx, cy, 3.4, 0, Math.PI * 2); bctx.fill();
    bctx.restore();
  }

  for (let i = tac.explosions.length - 1; i >= 0; i--) {
    const ex = tac.explosions[i];
    ex.prog += 0.055;
    if (ex.prog >= 1) { tac.explosions.splice(i, 1); continue; }
    const rad = 36 + ex.prog * 58;
    const alpha = Math.max(0, 1 - ex.prog * 0.75);
    if (window.drawBlendedFireFx) {
      drawBlendedFireFx(bctx, 'inferno', ex.prog * 7.8, ex.x, ex.y + rad * 0.72, rad * 2, rad * 2.2, alpha);
    }
  }

  // 5. Obere Schlachtfeld-Kopfzeile
  const pAlive = tac.units.filter(u => u.team === 'player' && u.count > 0).reduce((s, u) => s + u.count, 0);
  const eAlive = tac.units.filter(u => u.team === 'enemy' && u.count > 0).reduce((s, u) => s + u.count, 0);
  const pRatio = pAlive / Math.max(1, pAlive + eAlive);

  bctx.fillStyle = 'rgba(5, 11, 19, 0.90)';
  bctx.fillRect(0, 0, w, 34);
  if (window.drawBattleUiIcon) {
    drawBattleUiIcon(bctx, isVictory ? 'captain_hat' : (isDeploy ? 'defend' : (tac.turnTeam === 'player' ? 'march_boots' : 'duel')), 20, 17, 20);
  }
  bctx.fillStyle = isVictory ? '#fde047' : (isDeploy ? '#38bdf8' : (tac.turnTeam === 'player' ? '#4ade80' : '#fb923c'));
  bctx.font = "700 13px 'Crimson Pro', Georgia, serif";
  bctx.textAlign = 'left';
  bctx.fillText(
    isVictory
      ? 'GLORREICHER SIEG! Der Feind streicht die Flagge — wähle unten deine Belohnung!'
      : (isDeploy
          ? 'AUFSTELLUNG VOR GEFECHTSBEGINN: Teile unten Truppen & Waffen ein • Klicke grüne Felder zum Umpositionieren!'
          : (tac.turnTeam === 'player'
              ? 'DEINE PHASE: Engstellen (Brücke/Bresche) blockieren Durchmarsch • Hinter Hindernissen = -40% Deckung!'
              : 'GEGNERISCHE PHASE: Feindliche Verbände manövrieren und erwidern das Feuer...')),
    36, 21
  );

  const barW = 220, barX = w - barW - 14;
  bctx.fillStyle = '#1e293b'; bctx.fillRect(barX, 11, barW, 12);
  bctx.fillStyle = '#2ecc71'; bctx.fillRect(barX, 11, barW * pRatio, 12);
  bctx.fillStyle = '#ef4444'; bctx.fillRect(barX + barW * pRatio, 11, barW * (1 - pRatio), 12);
  bctx.strokeStyle = '#d4af37'; bctx.lineWidth = 1.2; bctx.strokeRect(barX, 11, barW, 12);

  // 6. FEIERLICHE SIEGES-ANIMATION DIREKT AUF DEM SCHLACHTFELD BEI GEWONNENEM KAMPF!
  if (isVictory) {
    drawTacticalVictoryCelebrationOverlay(c, bctx, st);
  }
}

function drawBoardingAnimationFrame() {
  const c = ensureTacticalCanvasSetup();
  if (!c || !boardingState) return;
  const bctx = c.getContext('2d');
  const st = boardingState;

  st.animTick = (st.animTick || 0) + 1;
  if (st.animTimer > 0) st.animTimer--; else st.animAction = 'idle';
  if (st.screenShake > 0) st.screenShake *= 0.82;
  const shakeX = st.screenShake > 0.4 ? (Math.random() - 0.5) * st.screenShake * 2 : 0;
  const shakeY = st.screenShake > 0.4 ? (Math.random() - 0.5) * st.screenShake * 2 : 0;

  if (st.tac && st.phase !== 'captain_duel') {
    bctx.save();
    bctx.translate(shakeX, shakeY);
    drawTacticalGridBattlefield(c, bctx, st);
    if (st.slashes) {
      for (let i = st.slashes.length - 1; i >= 0; i--) {
        const sl = st.slashes[i]; sl.life--;
        if (sl.life <= 0) { st.slashes.splice(i, 1); continue; }
        bctx.save(); bctx.globalAlpha = sl.life / sl.maxLife; bctx.strokeStyle = sl.color; bctx.lineWidth = 4;
        bctx.beginPath(); bctx.arc(sl.x, sl.y, sl.r, sl.startAng, sl.endAng); bctx.stroke(); bctx.restore();
      }
    }
    if (st.sparks) {
      for (let i = st.sparks.length - 1; i >= 0; i--) {
        const sp = st.sparks[i]; sp.x += sp.vx; sp.y += sp.vy; sp.vy += 0.14; sp.life--;
        if (sp.life <= 0) { st.sparks.splice(i, 1); continue; }
        bctx.fillStyle = sp.color; bctx.beginPath(); bctx.arc(sp.x, sp.y, 2.5, 0, Math.PI * 2); bctx.fill();
      }
    }
    if (st.floatingTexts) {
      for (let i = st.floatingTexts.length - 1; i >= 0; i--) {
        const ft = st.floatingTexts[i]; ft.y += ft.vy; ft.life--;
        if (ft.life <= 0) { st.floatingTexts.splice(i, 1); continue; }
        bctx.save(); bctx.globalAlpha = Math.min(1, ft.life / 20); bctx.font = "700 15px 'Crimson Pro', Georgia, serif"; bctx.textAlign = 'center';
        bctx.fillStyle = '#000'; bctx.fillText(ft.txt, ft.x + 1, ft.y + 1);
        bctx.fillStyle = ft.color; bctx.fillText(ft.txt, ft.x, ft.y);
        bctx.restore();
      }
    }
    bctx.restore();
    return;
  }

  const isFort = st.mode === 'fort';
  const isVillage = st.mode === 'village';
  const isGhostEnemy = !!(st.enemy && st.enemy.isGhost);
  const isPlayerGhost = !!(player.isGhostShip || (game.captain && game.captain.isGhostCaptain));
  const cStats = getCrewCombatStats();

  const pRatio = st.phase === 'captain_duel' && st.duel
    ? (st.duel.playerHp / Math.max(1, st.duel.playerHp + st.duel.enemyHp))
    : (cStats.healthyCrew / Math.max(1, cStats.healthyCrew + st.enemy.crew));

  const targetDuelX = 230 + pRatio * 460;
  st.duelBalanceX = (st.duelBalanceX || 460) + (targetDuelX - (st.duelBalanceX || 460)) * 0.09;
  const enemyFacColor = isGhostEnemy ? '#065f46' : (st.enemy.faction && FACTIONS[st.enemy.faction] ? FACTIONS[st.enemy.faction].color : '#b45309');

  bctx.save();
  bctx.translate(shakeX, shakeY);

  const skyGrad = bctx.createLinearGradient(0, 0, 0, h);
  skyGrad.addColorStop(0, isFort ? '#1e1b4b' : (isGhostEnemy ? '#022c22' : '#082f49'));
  skyGrad.addColorStop(1, isFort ? '#292524' : (isGhostEnemy ? '#042f2e' : '#0c4a6e'));
  bctx.fillStyle = skyGrad;
  bctx.fillRect(-15, -15, w + 30, h + 30);

  if (!isFort && !isVillage) {
    bctx.translate(w / 2, h / 2);
    bctx.rotate(Math.sin(st.animTick * 0.032) * 0.015);
    bctx.translate(-w / 2, -h / 2);
  }

  bctx.fillStyle = isFort ? '#44403c' : '#5c3a18';
  bctx.fillRect(-10, 166, w + 20, h - 150);
  bctx.fillStyle = '#3e240c';
  bctx.fillRect(-10, 160, w + 20, 8);

  const barW = 380, barX = (w - barW) / 2;
  bctx.fillStyle = 'rgba(0,0,0,0.78)'; bctx.fillRect(barX, 12, barW, 11);
  bctx.fillStyle = '#2ecc71'; bctx.fillRect(barX, 12, barW * pRatio, 11);
  bctx.fillStyle = '#ef4444'; bctx.fillRect(barX + barW * pRatio, 12, barW * (1 - pRatio), 11);
  bctx.strokeStyle = '#d4af37'; bctx.lineWidth = 1.5; bctx.strokeRect(barX, 12, barW, 11);

  const duelCenter = st.duelBalanceX;
  const scaleF = st.phase === 'captain_duel' ? 1.24 : 1.06;
  drawSwashbucklerFighter(bctx, duelCenter - 38, 144, 1, isPlayerGhost ? '#065f46' : '#1e3a8a', '#7b241c', true, st.animTick, st.animAction, st.playerDefending, scaleF, isPlayerGhost);
  if (st.enemy.crew > 0 || st.phase === 'captain_duel') {
    drawSwashbucklerFighter(bctx, duelCenter + 38, 144, -1, enemyFacColor, '#1f2937', true, st.animTick + 11, st.animAction, false, scaleF, isGhostEnemy);
  }

  if (st.slashes) {
    for (let i = st.slashes.length - 1; i >= 0; i--) {
      const sl = st.slashes[i]; sl.life--;
      if (sl.life <= 0) { st.slashes.splice(i, 1); continue; }
      bctx.save(); bctx.globalAlpha = sl.life / sl.maxLife; bctx.strokeStyle = sl.color; bctx.lineWidth = 4;
      bctx.beginPath(); bctx.arc(sl.x, sl.y, sl.r, sl.startAng, sl.endAng); bctx.stroke(); bctx.restore();
    }
  }
  if (st.sparks) {
    for (let i = st.sparks.length - 1; i >= 0; i--) {
      const sp = st.sparks[i]; sp.x += sp.vx; sp.y += sp.vy; sp.vy += 0.14; sp.life--;
      if (sp.life <= 0) { st.sparks.splice(i, 1); continue; }
      bctx.fillStyle = sp.color; bctx.beginPath(); bctx.arc(sp.x, sp.y, 2.5, 0, Math.PI * 2); bctx.fill();
    }
  }
  if (st.floatingTexts) {
    for (let i = st.floatingTexts.length - 1; i >= 0; i--) {
      const ft = st.floatingTexts[i]; ft.y += ft.vy; ft.life--;
      if (ft.life <= 0) { st.floatingTexts.splice(i, 1); continue; }
      bctx.save(); bctx.globalAlpha = Math.min(1, ft.life / 20); bctx.font = "400 16.5px 'Pirata One', Georgia, serif"; bctx.textAlign = 'center';
      bctx.fillStyle = '#000'; bctx.fillText(ft.txt, ft.x + 1, ft.y + 1);
      bctx.fillStyle = ft.color; bctx.fillText(ft.txt, ft.x, ft.y);
      bctx.restore();
    }
  }
  bctx.restore();
}

// ============================================================================
// START ENTERSCHLACHTEN & STEIN-SCHERE-PAPIER KAPITÄNSDUELL!
// ============================================================================
window.startBoardingCombat = function() {
  if (!currentBoardTarget || isShipProtectedByBoarding(currentBoardTarget)) return;
  SoundFX.play('sword');
  const enemy = currentBoardTarget;
  setBoardingSanctuaryLock(enemy, true);

  const eTier = enemy.isGhost ? 0.45 : (enemy.cannonsPerSide >= 8 ? 0.35 : (enemy.cannonsPerSide >= 5 ? 0.20 : 0.10));
  let shockMult = hasCaptainPerk('perk_scholar_parrot') ? 0.88 : 1.0;
  if (player.figurehead === 'fh_reaper') shockMult *= 0.82;
  if (player.figurehead === 'fh_lion') player.morale = Math.min(100, player.morale + 10);

  boardingState = {
    mode: 'ship', enemy, round: 1, phase: 'deploy',
    enemyArmor: eTier * shockMult, enemyMelee: eTier * shockMult, enemyRanged: eTier,
    playerDefending: false, duel: null,
    animTick: 0, animAction: 'melee', animTimer: 28, duelBalanceX: 470, screenShake: 3,
    sparks: [], slashes: [], floatingTexts: [],
    log: []
  };
  boardingState.tac = createTacticalBattleState(boardingState);
  const dc = boardingState.deployCfg;
  boardingState.log.push(`ENTERSCHUTZ AKTIV! ${dc.totalMen} Kämpfer${dc.escortMen > 0 ? ` (inkl. +${dc.escortMen} von deinen Begleitschiffen!)` : ''} machen sich bereit zum Sturm auf die „${enemy.name}“ (${Math.ceil(enemy.crew)} Verteidiger)!`);

  ensureTacticalCanvasSetup();
  document.getElementById('boardingOverlay').classList.add('active');
  renderBoardingModal();
  startBoardingAnimationLoop();
};

window.estimatePortSackReward = function(port) {
  if (!port) return { minGold: 2000, maxGold: 3000, estGold: 2500, crateEst: 28 };
  const mods = window.getOfficerModifiers ? getOfficerModifiers() : {};
  const lootMult = Math.max(0.75, 1.0 + (mods.lootMult || 0));
  const wealthBonus = ((port.exports || []).includes('silver') ? 1450 : 0)
    + ((port.productionBuildings || []).includes('cannon_foundry') ? 750 : 0)
    + ((port.crewCost || 5) >= 6 ? 850 : 0);
  const baseGold = Math.round((950 + (port.maxFortHp || 3500) * 0.62 + wealthBonus) * lootMult);
  const minGold = Math.round(baseGold * 0.90);
  const maxGold = Math.round(baseGold * 1.16);
  const crateEst = Math.round(22 + (port.maxFortHp || 3500) * 0.0042);
  return { minGold, maxGold, estGold: Math.round((minGold + maxGold) * 0.5), crateEst };
};

window.startFortSiegeBoarding = function() {
  if (!currentSiegePort || (currentSiegePort.sackCooldown || 0) > 0) return;
  SoundFX.play('sword');
  setBoardingSanctuaryLock(null, true);
  const port = currentSiegePort;
  const apActive = !!(game.awayParty && game.awayParty.active);
  const garrisonCrew = Math.round(58 + port.maxFortHp * 0.022);

  boardingState = {
    mode: 'fort', port,
    partyCrewCap: apActive ? game.awayParty.size : null,
    enemy: { name: `${port.name} (${td(FACTIONS[port.faction], 'short')})`, faction: port.faction, crew: garrisonCrew, maxCrew: garrisonCrew, cannonsPerSide: 12, captainPortraitId: `kolonial:${(PORTS.indexOf(port) * 3 + 1) % 16}` },
    round: 1, phase: 'deploy', enemyArmor: 0.35, enemyMelee: 0.35, enemyRanged: 0.38, playerDefending: false, duel: null,
    animTick: 0, animAction: 'melee', animTimer: 28, duelBalanceX: 470, screenShake: 4,
    sparks: [], slashes: [], floatingTexts: [],
    log: []
  };
  boardingState.tac = createTacticalBattleState(boardingState);
  const dc = boardingState.deployCfg;
  boardingState.log.push(`Sturmangriff auf die Mauerbreschen von ${port.name}! Deine Streitmacht: ${dc.totalMen} Mann${dc.escortMen > 0 ? ` (${dc.flagshipMen} Flaggschiff + ${dc.escortMen} Flotte)` : (dc.isAwayForce ? ' (Landgang-Truppe)' : '')} gegen ${garrisonCrew} Garnisonssoldaten!`);

  ensureTacticalCanvasSetup();
  document.getElementById('boardingOverlay').classList.add('active');
  renderBoardingModal();
  startBoardingAnimationLoop();
};

window.startVillageRaidBoarding = function(village) {
  if (!village) return;
  SoundFX.play('sword');
  setBoardingSanctuaryLock(null, true);
  const apActive = !!(game.awayParty && game.awayParty.active);
  const militiaCount = 16 + Math.floor(Math.random() * 10);
  boardingState = {
    mode: 'village', village,
    partyCrewCap: apActive ? game.awayParty.size : null,
    enemy: { name: `${td(village, 'name')}`, faction: 'england', crew: militiaCount, maxCrew: militiaCount, cannonsPerSide: 0, captainPortraitId: 'inselvolk:10' },
    round: 1, phase: 'deploy', enemyArmor: 0.08, enemyMelee: 0.14, enemyRanged: 0.12, playerDefending: false, duel: null,
    animTick: 0, animAction: 'melee', animTimer: 28, duelBalanceX: 470, screenShake: 3,
    sparks: [], slashes: [], floatingTexts: [],
    log: [`Gefecht am Dorfrand von ${td(village, 'name')} (${militiaCount} Verteidiger)!`]
  };
  boardingState.tac = createTacticalBattleState(boardingState);

  ensureTacticalCanvasSetup();
  document.getElementById('boardingOverlay').classList.add('active');
  renderBoardingModal();
  startBoardingAnimationLoop();
};

window.triggerMutinyCombat = function() {
  SoundFX.play('sword');
  setBoardingSanctuaryLock(null, true);
  const totalCrew = Math.ceil(player.crew);
  const mutineers = Math.max(5, Math.floor(totalCrew * 0.42));
  player.crew = Math.max(5, totalCrew - mutineers);
  clampCrewEquipmentToCrewSize();

  boardingState = {
    mode: 'mutiny',
    enemy: { name: 'Meuterer-Rädelsführer', faction: 'pirates', crew: mutineers, maxCrew: mutineers, cannonsPerSide: player.cannonsPerSide, captainPortraitId: 'schmuggler:8' },
    round: 1, phase: 'deploy', enemyArmor: 0.18, enemyMelee: 0.25, enemyRanged: 0.20, playerDefending: false, duel: null,
    animTick: 0, animAction: 'duel', animTimer: 28, duelBalanceX: 470, screenShake: 4,
    sparks: [], slashes: [], floatingTexts: [],
    log: [`MEUTEREI AN DECK! Stelle deine treue Mannschaft gegen die ${mutineers} Meuterer auf!`]
  };
  boardingState.tac = createTacticalBattleState(boardingState);

  ensureTacticalCanvasSetup();
  document.getElementById('boardingOverlay').classList.add('active');
  renderBoardingModal();
  startBoardingAnimationLoop();
};

window.enterCaptainSwordDuel = function() {
  if (!boardingState || boardingState.phase !== 'combat') return;
  const st = boardingState;
  const dStats = getCaptainDuelStats();
  const ePower = st.enemy.isGhost ? 1.35 : (0.85 + (st.enemy.cannonsPerSide || 4) * 0.05);
  const enemyMaxHp = Math.round(95 * ePower);
  let enemyStartHp = enemyMaxHp;

  st.phase = 'captain_duel';
  if (dStats.openerDmg > 0) {
    SoundFX.play('cannon');
    enemyStartHp = Math.max(20, enemyStartHp - dStats.openerDmg);
    st.log.unshift(`Du feuerst deine geladene Duellpistole ab: -${dStats.openerDmg} HP beim feindlichen Kapitän!`);
  } else {
    SoundFX.play('sword');
    st.log.unshift(`Die Mannschaften bilden einen Kreis – Klinge gegen Klinge im 1-gegen-1-Duell!`);
  }

  st.duel = {
    playerHp: dStats.maxHp,
    playerMaxHp: dStats.maxHp,
    enemyHp: enemyStartHp,
    enemyMaxHp,
    enemyBaseDmg: Math.round(16 * ePower),
    enemyNextHint: rollEnemyDuelMoveAndHint()
  };
  renderBoardingModal();
};

function rollEnemyDuelMoveAndHint() {
  const moves = ['slash', 'thrust', 'parry'];
  const picked = moves[Math.floor(Math.random() * 3)];

  const enemy = (boardingState && boardingState.enemy) || {};
  const isGhost = !!enemy.isGhost;
  const cannons = enemy.cannonsPerSide || 3;
  const isVeteran = isGhost || cannons >= 6 || !!enemy.namedCaptainId;

  const skills = (window.game && game.captain && game.captain.skills) || { seamanship: 1, leadership: 1 };
  const dStats = window.getCaptainDuelStats ? getCaptainDuelStats() : { parry: 16 };
  const playerInsight = (skills.seamanship || 1) * 0.045 + (skills.leadership || 1) * 0.045 + Math.max(0, ((dStats.parry || 16) - 16) * 0.008);

  const tellTexts = {
    slash:  'Beobachtung: Er holt weit über die Schulter zum wuchtigen Hieb aus!',
    thrust: 'Beobachtung: Er senkt die Klingenspitze für einen blitzschnellen Ausfallstich!',
    parry:  'Beobachtung: Er zieht den Mantel eng vor die Brust und lauert auf eine Parade!'
  };

  // Starke Kapitäne (ab 6 Kanonen/Seite, Berühmte Kapitäne oder Geister) beherrschen täuschende Finten!
  let baseFeintChance = 0.06;
  if (isGhost) baseFeintChance = 0.42;
  else if (cannons >= 10) baseFeintChance = 0.36;
  else if (cannons >= 6 || enemy.namedCaptainId) baseFeintChance = 0.28;

  const effectiveFeintChance = Math.max(0.03, baseFeintChance - playerInsight * 0.65);
  const trueReadChance = Math.min(0.84, (isVeteran ? 0.44 : 0.56) + playerInsight * 0.85);

  const roll = Math.random();
  if (roll < effectiveFeintChance) {
    // Täuschende Finte! Der Gegner zeigt absichtlich die Bewegung, die deinen Konter schlagen würde:
    // Wenn er 'slash' plant (schlägt 'parry'), täuscht er 'thrust' an, um dich in 'parry' zu locken!
    const baitMove = picked === 'slash' ? 'thrust' : (picked === 'thrust' ? 'parry' : 'slash');
    const subtleWarn = isVeteran ? ' (doch sein Blick wirkt verdächtig berechnend…)' : '';
    return { move: picked, hint: tellTexts[baitMove] + subtleWarn, isFeint: true };
  }

  if (roll < effectiveFeintChance + trueReadChance) {
    // Falls ein Veteran eine Finte versucht hätte, du sie aber dank hoher Führung/Seemannschaft durchschaust:
    if (isVeteran && playerInsight >= 0.24 && Math.random() < 0.45) {
      const fakeName = picked === 'slash' ? 'Ausfallstich' : (picked === 'thrust' ? 'Parade' : 'Hohen Hieb');
      const realHint = picked === 'slash' ? 'einen wuchtigen Hohen Hieb' : (picked === 'thrust' ? 'einen schnellen Ausfallstich' : 'eine Parade & Finte');
      return {
        move: picked,
        hint: `Durchschaut! Er täuscht kurz ${fakeName} an, spannt das Handgelenk aber klar für ${realHint}!`,
        isFeint: false
      };
    }
    return { move: picked, hint: tellTexts[picked], isFeint: false };
  }

  const neutralHints = isGhost
    ? 'Der Geisterkapitän verschwimmt im grünen Nebel – seine Klinge ist kaum zu lesen...'
    : (isVeteran
        ? 'Der erfahrene Fechtmeister kreist ruhig mit der Klinge und verbirgt seine Absicht...'
        : 'Der feindliche Kapitän kreist lauernd mit der Klinge...');
  return { move: picked, hint: neutralHints, isFeint: false };
}

window.executeCaptainDuelMove = function(pMove) {
  if (!boardingState || boardingState.phase !== 'captain_duel' || !boardingState.duel) return;
  const st = boardingState;
  const dl = st.duel;
  const dStats = getCaptainDuelStats();
  const eMove = dl.enemyNextHint.move;

  SoundFX.play('sword');
  const moveNames = { slash: 'Hoher Hieb', thrust: 'Ausfallstich', parry: 'Parade & Finte' };
  const pWins = (pMove === 'slash' && eMove === 'parry') ||
                (pMove === 'thrust' && eMove === 'slash') ||
                (pMove === 'parry' && eMove === 'thrust');

  if (pMove === eMove) {
    const pDmg = Math.round((dStats[pMove] || 15) * 0.45);
    const eDmg = Math.round(dl.enemyBaseDmg * 0.45);
    dl.enemyHp = Math.max(0, dl.enemyHp - pDmg);
    dl.playerHp = Math.max(0, dl.playerHp - eDmg);
    triggerBoardingVisualAction('duel', pDmg, eDmg);
    st.log.unshift(`Klingenprall! Beide wählen ${moveNames[pMove]} (-${pDmg} Gegner / -${eDmg} Du).`);
  } else if (pWins) {
    const dmg = Math.round((dStats[pMove] || 16) * (1.25 + Math.random() * 0.25));
    dl.enemyHp = Math.max(0, dl.enemyHp - dmg);
    triggerBoardingVisualAction('duel', dmg, 0);
    st.log.unshift(`Treffer! Dein ${moveNames[pMove]} durchbricht ${moveNames[eMove]} (-${dmg} HP beim Feind)!`);
  } else {
    const dmg = Math.max(6, Math.round(dl.enemyBaseDmg * 1.25 - (dStats.parry * 0.22)));
    dl.playerHp = Math.max(0, dl.playerHp - dmg);
    triggerBoardingVisualAction('melee', 0, dmg);
    st.log.unshift(`Konter! Des Gegners ${moveNames[eMove]} schlägt deinen ${moveNames[pMove]} (-${dmg} Ausdauer)!`);
  }

  if (dl.enemyHp <= 0) {
    st.enemy.crew = 0;
    st.phase = 'victory';
    startBattlefieldVictoryCelebration(st);
    SoundFX.play('coin');
    st.log.unshift(`KAPITÄNSDUELL GEWONNEN! Der feindliche Anführer wirft seinen Degen auf die Planken – die Crew ergibt sich sofort!`);
    renderBoardingModal();
    return;
  }

  if (dl.playerHp <= 0) {
    player.morale = Math.max(12, player.morale - 15);
    if (getEffectiveHealthyCrew() <= 4) {
      st.phase = 'defeat';
      st.log.unshift(`Du gehst verwundet zu Boden und deine letzten Männer strecken die Waffen!`);
    } else {
      st.phase = 'combat';
      if (st.tac) {
        const capU = st.tac.units.find(u => u.team === 'player' && u.role === 'captain');
        if (capU) { capU.acted = true; capU.moved = true; }
        const nxt = st.tac.units.find(u => u.team === 'player' && u.count > 0 && !u.acted) || st.tac.units.find(u => u.team === 'player' && u.count > 0);
        if (nxt) { st.tac.selectedId = nxt.id; computeTacReachableAndTargets(st.tac, nxt); }
      }
      st.log.unshift(`Du wirst am Arm getroffen – deine Matrosen ziehen dich hinter ihre Reihen zurück (-15% Moral)!`);
    }
    updateHUD();
    renderBoardingModal();
    return;
  }

  dl.enemyNextHint = rollEnemyDuelMoveAndHint();
  renderBoardingModal();
};

window.executeBoardingTurn = function(action) {
  if (!boardingState) return;
  const st = boardingState;

  if (action === 'retreat') {
    if (st.mode === 'mutiny' && st.phase === 'combat') return;
    const wasDefeated = (st.phase === 'defeat');
    setBoardingSanctuaryLock(st.enemy, false);
    document.getElementById('boardingOverlay').classList.remove('active');
    boardingState = null;
    if (wasDefeated) {
      handlePlayerDefeatOrRansom('Deine Mannschaft wurde im Entergefecht überwältigt!');
    }
    updateHUD();
    return;
  }

  if (action === 'duel') {
    enterCaptainSwordDuel();
    return;
  }

  if (st.phase !== 'combat') return;
  const enemy = st.enemy;
  const cStats = getCrewCombatStats();
  const moraleFactor = 0.75 + 0.35 * (player.morale / 100);

  st.playerDefending = false;
  let pKills = 0;

  if (action === 'ranged') {
    SoundFX.play('cannon');
    const baseDmg = (cStats.healthyCrew * 0.16) * (1 + cStats.rangedBonus) * moraleFactor;
    pKills = Math.max(1, Math.round(baseDmg * (0.85 + Math.random() * 0.3) * (1 - st.enemyArmor * 0.45)));
    enemy.crew = Math.max(0, enemy.crew - pKills);
    st.log.unshift(`#${st.round}: Musketensalve schaltet ${pKills} Gegner aus!`);
  } else if (action === 'melee') {
    SoundFX.play('sword');
    const baseDmg = (cStats.healthyCrew * 0.24) * (1 + cStats.meleeBonus) * moraleFactor;
    pKills = Math.max(2, Math.round(baseDmg * (0.85 + Math.random() * 0.35) * (1 - st.enemyArmor * 0.35)));
    enemy.crew = Math.max(0, enemy.crew - pKills);
    st.log.unshift(`#${st.round}: Entersturm schaltet ${pKills} Verteidiger aus!`);
  } else if (action === 'defend') {
    st.playerDefending = true;
    const hasDoc = hasOfficerRole('surgeon') || hasOfficerRole('barber');
    const healWounded = Math.min(player.woundedCrew || 0, hasDoc ? 3 : 1);
    player.woundedCrew = Math.max(0, (player.woundedCrew || 0) - healWounded);
    pKills = Math.max(1, Math.round(cStats.healthyCrew * 0.08 * (1 + cStats.rangedBonus)));
    enemy.crew = Math.max(0, enemy.crew - pKills);
    st.log.unshift(`#${st.round}: +${healWounded} versorgt | -${pKills} Gegner`);
  }

  if (enemy.crew <= 2 || (enemy.crew < cStats.healthyCrew * 0.18 && st.round >= 2)) {
    enemy.crew = 0;
    st.phase = 'victory';
    triggerBoardingVisualAction(action, pKills, 0);
    SoundFX.play('coin');
    st.log.unshift(`"${enemy.name}" streckt die Waffen!`);
    renderBoardingModal();
    updateHUD();
    return;
  }

  const defMultiplier = st.playerDefending ? 0.45 : (action === 'melee' ? 1.15 : 0.85);
  const eRaw = (enemy.crew * 0.17) * (1 + st.enemyMelee) * defMultiplier;
  const totalCasualties = Math.max(1, Math.round(eRaw * (0.85 + Math.random() * 0.3) * Math.max(0.35, 1 - cStats.armorBonus)));
  const killed = Math.max(0, Math.floor(totalCasualties * 0.45));
  const wounded = Math.max(1, totalCasualties - killed);

  player.crew = Math.max(2, player.crew - killed);
  player.woundedCrew = Math.min(Math.max(0, player.crew - 2), (player.woundedCrew || 0) + wounded);
  clampCrewEquipmentToCrewSize();
  triggerBoardingVisualAction(action, pKills, killed + wounded);
  st.log.unshift(`Gegenstoß: -${killed} , +${wounded} `);

  if (getEffectiveHealthyCrew() <= 2) {
    st.phase = 'defeat';
    st.log.unshift(`Deine Mannschaft ist kampfunfähig geschlagen!`);
  }

  st.round++;
  updateHUD();
  renderBoardingModal();
};

function spawnPortRetakeSquadron(conqueredPort, oldFactionId) {
  if (!oldFactionId || oldFactionId === 'pirates') return;
  const friendlyOrigin = PORTS.find(p => p.faction === oldFactionId && p.id !== conqueredPort.id);
  if (!friendlyOrigin) return;
  const sAng = friendlyOrigin.seaAngle !== undefined ? friendlyOrigin.seaAngle : 0;
  const destAng = conqueredPort.seaAngle !== undefined ? conqueredPort.seaAngle : 0;
  const retakeShip = spawnWorldShip({
    faction: oldFactionId, clsKey: 'manowar',
    x: friendlyOrigin.x + Math.cos(sAng) * 420, y: friendlyOrigin.y + Math.sin(sAng) * 420,
    name: `${td(FACTIONS[oldFactionId], 'short')} (${conqueredPort.name})`, skipEscorts: true
  });
  retakeShip.retakePortId = conqueredPort.id;
  retakeShip.destX = conqueredPort.x + Math.cos(destAng) * 320;
  retakeShip.destY = conqueredPort.y + Math.sin(destAng) * 320;
}

window.finishBoardingVictory = function(choice, extraParam = null) {
  if (!boardingState) return;
  const st = boardingState;
  setBoardingSanctuaryLock(st.enemy, false);

  if (st.mode === 'mutiny') {
    player.morale = 60;
    grantCaptainXP(40, 'Meuterei niedergeschlagen!');
    document.getElementById('boardingOverlay').classList.remove('active');
    boardingState = null; updateHUD(); return;
  }

  if (st.mode === 'village' && st.village) {
    const fv = st.village;
    const raidGold = 185 + Math.floor(Math.random() * 140);
    game.gold += raidGold;
    let free = Math.max(0, Math.floor(getMaxCargo() - getCargoTotal()));
    const foodLoot = Math.min(free, Math.max(6, fv.foodStock || 10));
    if (foodLoot > 0) player.cargo.food = (player.cargo.food || 0) + foodLoot;
    fv.foodStock = 0; fv.crewAvail = 0; fv.raidCooldown = 7200;
    ['england', 'spain', 'france', 'netherlands', 'denmark'].forEach(fk => { game.rep[fk] = Math.max(-100, (game.rep[fk] || 0) - 12); });
    changePlayerReputation(-28, `${td(fv, 'name')} geplündert (+${raidGold} )!`);
    SoundFX.play('coin');
    document.getElementById('boardingOverlay').classList.remove('active');
    boardingState = null; updateHUD(); return;
  }

  if (st.mode === 'land_skirmish') {
    const rewardGold = st.skirmishGold || (140 + Math.floor(Math.random() * 140));
    game.gold += rewardGold;
    let free = Math.max(0, Math.floor(getMaxCargo() - getCargoTotal()));
    const carryCap = (game.awayParty && game.awayParty.active) ? Math.max(2, Math.floor(game.awayParty.size * 0.5)) : 8;
    const goodId = st.skirmishGoodId || 'silver';
    const goodAmt = Math.min(free, carryCap, st.skirmishGoodAmt || 4);
    if (goodAmt > 0) player.cargo[goodId] = (player.cargo[goodId] || 0) + goodAmt;
    if (game.awayParty && game.awayParty.active) {
      const maxRem = Math.max(2, getEffectiveHealthyCrew() - 2);
      game.awayParty.size = Math.min(game.awayParty.size, maxRem);
    }
    const gObj = GOODS.find(g => g.id === goodId);
    grantCaptainXP(55, `Landgefecht gewonnen: +${rewardGold} ${goodAmt > 0 && gObj ? ` & +${goodAmt}× ${td(gObj, 'name')}` : ''}!`);
    SoundFX.play('coin');
    document.getElementById('boardingOverlay').classList.remove('active');
    boardingState = null;
    if (window.checkAndUnlockTitles) checkAndUnlockTitles();
    updateHUD();
    return;
  }

  if (st.mode === 'fort' && st.port) {
    game.stats = game.stats || {};
    game.stats.portsConquered = (game.stats.portsConquered || 0) + 1;
    const port = st.port;
    const oldFac = port.faction;
    // 3 volle Spieltage Sperrfrist (10.800 Ticks) gegen sofortiges Wieder-Angreifen derselben Stadt!
    port.sackCooldown = 10800;
    port._playerSiegeTick = -99999;

    if (choice === 'sack_port') {
      const est = window.estimatePortSackReward ? estimatePortSackReward(port) : { minGold: 2800, maxGold: 4200, crateEst: 32 };
      const sackGold = est.minGold + Math.floor(Math.random() * Math.max(200, est.maxGold - est.minGold));
      game.gold += sackGold;
      port.fortHp = Math.round(port.maxFortHp * 0.65);
      port.productionDisruptedDays = Math.max(port.productionDisruptedDays || 0, 3);

      // Zusätzlich wertvolle Exportwaren aus den städtischen Kontoren plündern!
      let freeCargo = Math.max(0, Math.floor(getMaxCargo() - getCargoTotal()));
      const tradeExports = (port.exports || ['sugar', 'rum']).filter(gid => !String(gid).startsWith('cannon_'));
      const lootedSummary = [];
      if (freeCargo > 0 && tradeExports.length > 0) {
        let totalCrates = Math.min(freeCargo, est.crateEst);
        tradeExports.forEach((gid, gIdx) => {
          if (totalCrates <= 0) return;
          const share = (gIdx === tradeExports.length - 1) ? totalCrates : Math.max(1, Math.round(totalCrates / (tradeExports.length - gIdx)));
          const take = Math.min(totalCrates, share);
          if (take > 0) {
            player.cargo[gid] = (player.cargo[gid] || 0) + take;
            if (port.marketStock && port.marketStock[gid]) port.marketStock[gid] = Math.max(0, port.marketStock[gid] - take);
            totalCrates -= take;
            const gDef = GOODS.find(g => g.id === gid);
            lootedSummary.push(`+${take} ${gDef ? td(gDef, 'name') : gid}`);
          }
        });
      }

      game.rep[oldFac] = -100;
      changePlayerReputation(-26);
      const goodsNote = lootedSummary.length > 0 ? ` sowie ${lootedSummary.join(', ')}` : '';
      grantCaptainXP(165, `${port.name} geplündert: +${sackGold} aus der Schatzkammer${goodsNote}! (Stadt steht für 3 Tage unter Kriegsrecht)`);
    } else if (choice === 'annex_port' && extraParam) {
      port.faction = extraParam;
      port.fortHp = Math.round(port.maxFortHp * 0.78);
      if (port.hasLighthouse) port.lighthouseHp = port.maxLighthouseHp || 680;
      game.rep[oldFac] = -100; game.rep[extraParam] = Math.min(100, (game.rep[extraParam] || 0) + 45);
      game.rankPts[extraParam] = (game.rankPts[extraParam] || 0) + 75;
      const dailyTrib = Math.round(95 + (port.maxFortHp / 65));
      game.conqueredPorts = game.conqueredPorts || {};
      game.conqueredPorts[port.id] = { dailyTribute: dailyTrib, oldFaction: oldFac, newFaction: extraParam };
      if (window.rebuildPortShipyardOffersForFaction) rebuildPortShipyardOffersForFaction(port);
      generatePortMissions(port);
      spawnPortRetakeSquadron(port, oldFac);
      if (window.recalculateFactionTerritories) recalculateFactionTerritories();
      grantCaptainXP(160, `${port.name} an ${td(FACTIONS[extraParam], 'short')} übergeben (+${dailyTrib} /Tag Tribut)!`);
    }
    SoundFX.play('coin');
    document.getElementById('boardingOverlay').classList.remove('active');
    boardingState = null; currentSiegePort = null;
    if (window.checkAndUnlockTitles) checkAndUnlockTitles();
    updateHUD(); return;
  }

  game.stats = game.stats || {};
  game.stats.shipsBoarded = (game.stats.shipsBoarded || 0) + 1;
  const enemy = st.enemy;
  if (enemy && enemy.isSilverFleet) game.stats.silverFleetDefeated = (game.stats.silverFleetDefeated || 0) + 1;
  const mods = getOfficerModifiers();
  const lootMult = Math.max(0.6, 1.0 + (mods.lootMult || 0));
  const baseGold = Math.round(enemy.gold * 1.5 * lootMult);
  const baseGoodAmt = Math.round(enemy.lootAmount * 1.5 * lootMult);

  let freeSpace = Math.max(0, Math.floor(getMaxCargo() - getCargoTotal()));
  const capturedPrisoners = Math.min(freeSpace, enemy.isGhost ? 0 : (3 + Math.floor(Math.random() * 5)));
  if (capturedPrisoners > 0) {
    player.prisoners = (player.prisoners || 0) + capturedPrisoners;
    const eFac = enemy.faction || 'pirates';
    player.prisonersByFaction = player.prisonersByFaction || createEmptyPrisonersMap();
    player.prisonersByFaction[eFac] = (player.prisonersByFaction[eFac] || 0) + capturedPrisoners;
    freeSpace -= capturedPrisoners;
  }

  if (!enemy.isGhost && !enemy.isMissionTarget) changePlayerReputation(enemy.isMerchant ? -12 : -6);

  if (choice === 'plunder') {
    game.gold += baseGold;
    const taken = Math.min(freeSpace, baseGoodAmt);
    if (taken > 0) { player.cargo[enemy.lootGood] = (player.cargo[enemy.lootGood] || 0) + taken; freeSpace -= taken; }
    if (freeSpace >= 1 && !enemy.isGhost) {
      const cBonusId = enemy.cannonsPerSide >= 8 ? 'cannon_18pdr' : (enemy.cannonsPerSide >= 5 ? 'cannon_12pdr' : 'cannon_6pdr');
      player.cargo[cBonusId] = (player.cargo[cBonusId] || 0) + 1;
    }
    grantCaptainXP(enemy.isGhost ? 95 : 45, `+${baseGold} !`);
  } else if (choice === 'salvage') {
    const prizeGold = Math.round(baseGold * 1.35);
    game.gold += prizeGold;
    player.hull = Math.min(player.maxHull, player.hull + player.maxHull * 0.35);
    player.sail = Math.min(player.maxSail, player.sail + player.maxSail * 0.40);
    if (freeSpace >= 2) player.cargo.timber = (player.cargo.timber || 0) + 2;
    grantCaptainXP(55, `+${prizeGold} & +2 Holz!`);
  } else if (choice === 'moor_shipyard') {
    const tpl = SHIP_CLASSES[enemy.clsKey] || SHIP_CLASSES.sloop;
    if (window.sendShipDataToPlayerShipyardMooring) {
      sendShipDataToPlayerShipyardMooring({
        name: enemy.name || td(tpl, 'name'),
        clsKey: enemy.clsKey,
        shipFaction: enemy.faction || 'pirates',
        isGhost: !!enemy.isGhost,
        length: enemy.length, width: enemy.width, cannonsPerSide: enemy.cannonsPerSide,
        baseMaxSpeed: enemy.baseMaxSpeed || tpl.baseSpeed, baseTurnRate: enemy.baseTurnRate || tpl.turnRate,
        reloadMax: enemy.reloadMax || tpl.reload, dmg: enemy.baseDamage || tpl.dmg,
        hull: Math.max(50, Math.round(enemy.maxHull * 0.65)), maxHull: enemy.maxHull,
        sail: Math.max(50, Math.round(enemy.maxSail * 0.75)), maxSail: enemy.maxSail,
        crew: Math.max(12, Math.round(enemy.maxCrew * 0.5)), maxCrew: enemy.maxCrew,
        cargoCap: tpl.cargoCap || 60
      });
    }
    const idx = ships.indexOf(enemy);
    if (idx !== -1) ships.splice(idx, 1);
    grantCaptainXP(55, `Prise „${enemy.name}“ zur eigenen Hafen-Werft überführt!`);
  } else if (choice === 'add_escort') {
    const freePrizeOffs = getFreePrizeOfficers();
    if (freePrizeOffs.length === 0 || (player.fleet || []).length >= MAX_ESCORT_SHIPS) return;
    const cmdOfficer = freePrizeOffs.find(o => o.uid === extraParam) || freePrizeOffs[0];
    const tpl = SHIP_CLASSES[enemy.clsKey] || SHIP_CLASSES.sloop;
    const newEscortUid = 'esc_' + (escortUidCounter++);
    cmdOfficer.assignedShipUid = newEscortUid;

    player.fleet.push({
      uid: newEscortUid, name: enemy.name.replace(/^.*?–\s*/, ''), clsKey: enemy.clsKey || 'sloop',
      shipFaction: enemy.faction || 'pirates', isGhost: !!enemy.isGhost, hasGhostVisual: !!enemy.isGhost,
      ghostAbility: enemy.ghostAbility || null, specialEquipment: null, hullSpaceShift: 0, extraOfficerCabins: 0,
      upgrades: { cannons: 0, reload: 0, damage: 0, sails: 0, hull: 0, cargo: 0 },
      commanderUid: cmdOfficer.uid, commanderName: cmdOfficer.name,
      x: enemy.x, y: enemy.y, angle: enemy.angle, speed: 0,
      length: enemy.length, width: enemy.width, cannonsPerSide: enemy.cannonsPerSide,
      portCannons: initCannonsArray(enemy.cannonsPerSide), stbdCannons: initCannonsArray(enemy.cannonsPerSide),
      nextPortIndex: 0, nextStbdIndex: 0, portFireDelay: 0, stbdFireDelay: 0, singleFireInterval: 10,
      baseMaxSpeed: enemy.baseMaxSpeed || tpl.baseSpeed, baseTurnRate: enemy.baseTurnRate || tpl.turnRate,
      rangeBonus: 1.0, reloadMax: enemy.reloadMax || tpl.reload, dmg: enemy.dmg || tpl.dmg,
      hull: Math.max(85, Math.round(enemy.hull)), maxHull: enemy.maxHull,
      sail: Math.max(70, Math.round(enemy.sail)), maxSail: enemy.maxSail,
      crew: Math.min(enemy.maxCrew, Math.max(12, Math.floor(player.crew * 0.25))), maxCrew: enemy.maxCrew,
      cargoCap: tpl.cargoCap || 40, hullColor: enemy.isGhost ? '#064e3b' : '#1e3a5f',
      sailColor: enemy.isGhost ? 'rgba(52,211,153,0.65)' : '#f8fafc', flagColor: '#2ecc71',
      combatMode: player.combatMode, cannonExtendPct: player.cannonExtendPct
    });
    game.gold += Math.round(baseGold * 0.7);
    grantCaptainXP(65, `"${enemy.name}" (${cmdOfficer.name})!`);
  } else if (choice === 'swap_flagship_sink' || choice === 'swap_flagship_keep') {
    const tpl = SHIP_CLASSES[enemy.clsKey] || SHIP_CLASSES.frigate;
    const prevShift = player.hullSpaceShift || 0;
    const prevExCab = player.extraOfficerCabins || 0;
    if (choice === 'swap_flagship_keep') {
      const freePrizeOffs = getFreePrizeOfficers();
      if (freePrizeOffs.length > 0 && (player.fleet || []).length < MAX_ESCORT_SHIPS) {
        const cmdOfficer = freePrizeOffs[0];
        const oldEscortUid = 'esc_' + (escortUidCounter++);
        cmdOfficer.assignedShipUid = oldEscortUid;
        player.fleet.push({
          uid: oldEscortUid, name: player.shipName || 'Flaggschiff', clsKey: player.clsKey || 'sloop',
          shipFaction: player.shipFaction || 'pirates', isGhost: !!player.isGhostShip, hasGhostVisual: !!player.hasGhostVisual,
          ghostAbility: player.ghostAbility || null, specialEquipment: player.specialEquipment || null,
          hullSpaceShift: prevShift, extraOfficerCabins: prevExCab,
          upgrades: { ...(player.upgrades || { cannons: 0, reload: 0, damage: 0, sails: 0, hull: 0, cargo: 0 }) },
          commanderUid: cmdOfficer.uid, commanderName: cmdOfficer.name,
          x: player.x - 60, y: player.y - 60, angle: player.angle, speed: 0,
          length: player.length, width: player.width, cannonsPerSide: player.cannonsPerSide,
          portCannons: initCannonsArray(player.cannonsPerSide), stbdCannons: initCannonsArray(player.cannonsPerSide),
          nextPortIndex: 0, nextStbdIndex: 0, portFireDelay: 0, stbdFireDelay: 0, singleFireInterval: 10,
          baseMaxSpeed: player.baseMaxSpeed, baseTurnRate: player.baseTurnRate, rangeBonus: player.rangeBonus || 1.0,
          reloadMax: player.reloadMax, dmg: player.baseDamage,
          hull: Math.max(80, Math.round(player.hull)), maxHull: player.baseMaxHull,
          sail: Math.max(60, Math.round(player.sail)), maxSail: player.maxSail,
          crew: Math.max(10, Math.floor(player.crew * 0.3)), maxCrew: Math.max(12, player.baseMaxCrew - prevShift * 8 - prevExCab * 10),
          cargoCap: Math.max(20, player.baseCargoCap + prevShift * 12 - prevExCab * 12), hullColor: '#5c3a18', sailColor: '#f8f9fa', flagColor: '#111',
          combatMode: player.combatMode, cannonExtendPct: player.cannonExtendPct
        });
      }
    }

    const isGhostCap = !!(game.captain && game.captain.isGhostCaptain);
    player.shipName = enemy.name.replace(/^.*?–\s*/, '');
    player.clsKey = enemy.clsKey || 'frigate'; player.shipFaction = enemy.faction || 'pirates';
    player.isGhostShip = !!enemy.isGhost; player.hasGhostVisual = !!(enemy.isGhost || isGhostCap);
    player.ghostAbility = enemy.ghostAbility || null;
    player.specialEquipment = null; player.specialEquipCooldown = 0; player.hullSpaceShift = 0; player.extraOfficerCabins = 0;
    if (window.ensureFlagshipOfficersFitTargetCabins) ensureFlagshipOfficersFitTargetCabins(4, null, false);
    player.length = enemy.length; player.width = enemy.width; player.cannonsPerSide = enemy.cannonsPerSide;
    player.portCannons = initCannonsArray(enemy.cannonsPerSide); player.stbdCannons = initCannonsArray(enemy.cannonsPerSide);
    player.portCannonDamage = initCannonsArray(enemy.cannonsPerSide); player.stbdCannonDamage = initCannonsArray(enemy.cannonsPerSide);
    player.baseMaxSpeed = enemy.baseMaxSpeed || tpl.baseSpeed; player.baseTurnRate = enemy.baseTurnRate || tpl.turnRate;
    player.rangeBonus = 1.0; player.reloadMax = enemy.reloadMax || tpl.reload; player.baseDamage = enemy.dmg || tpl.dmg;
    player.baseMaxHull = enemy.maxHull; player.hull = Math.max(100, Math.round(enemy.hull));
    player.maxSail = enemy.maxSail; player.sail = Math.max(80, Math.round(enemy.sail));
    player.baseMaxCrew = enemy.maxCrew; player.baseCargoCap = Math.max(40, (tpl.cargoCap || 60) + 15);
    player.upgrades = { cannons: 0, reload: 0, damage: 0, sails: 0, hull: 0, cargo: 0 };

    const cDefId = tpl.defaultCannon || (enemy.isGhost ? 'cannon_ghost_18' : 'cannon_6pdr');
    const missingC = Math.max(0, (enemy.cannonsPerSide * 2) - getPlayerEquippedCannonStats().equippedCount);
    if (missingC > 0) player.cargo[cDefId] = (player.cargo[cDefId] || 0) + missingC;

    recalcPlayerDerivedStats();
    if (window.trimExcessCargoCannonsAfterShipSwap) trimExcessCargoCannonsAfterShipSwap(null);
    // Falls Handelswaren nach Aufgabe eines stark umgebauten Schiffes überlaufen: kostengünstigste Güter über Bord werfen
    let cargoOver = Math.ceil(getCargoTotal() - getMaxCargo());
    if (cargoOver > 0) {
      const cheapGoods = [...GOODS].filter(g => !g.isCannon).sort((a, b) => a.basePrice - b.basePrice);
      for (const cg of cheapGoods) {
        if (cargoOver <= 0) break;
        const have = Math.floor(player.cargo[cg.id] || 0);
        if (have > 0) {
          const drop = Math.min(have, cargoOver);
          player.cargo[cg.id] -= drop;
          cargoOver -= drop;
        }
      }
    }
    rebuildCannonPips();
    game.gold += Math.round(baseGold * 0.85);
    grantCaptainXP(75, `"${player.shipName}"!`);
  }

  if (game.activeMission && (game.activeMission.type === 'hunt' || game.activeMission.type === 'capture_only') && enemy.isMissionTarget) {
    const ms = game.activeMission;
    game.gold += ms.rewardGold;
    game.rankPts[ms.faction] = (game.rankPts[ms.faction] || 0) + ms.rewardRankPts;
    game.rep[ms.faction] = Math.min(100, game.rep[ms.faction] + ms.rewardRep);
    changePlayerReputation(8);
    grantCaptainXP(ms.rewardXp, `"${ms.title}" +${ms.rewardGold} !`);
    game.activeMission = null;
  }

  if (window.tryAwardEnemyTreasureMapDrop) tryAwardEnemyTreasureMapDrop(enemy, true);

  const idx = ships.indexOf(enemy);
  if (idx !== -1) ships.splice(idx, 1);
  if (game.playerFocusTarget === enemy) game.playerFocusTarget = null;

  if (window.checkAndUnlockTitles) checkAndUnlockTitles();
  SoundFX.play('coin');
  document.getElementById('boardingOverlay').classList.remove('active');
  boardingState = null; currentBoardTarget = null;
  renderOfficerHudBar(); updateHUD();
};

window.renderBoardingModal = function() {
  if (!boardingState) return;
  const st = boardingState;
  const enemy = st.enemy;
  const cStats = getCrewCombatStats();
  const dStats = getCaptainDuelStats();
  const enemyCapPortraitId = enemy.captainPortraitId || pickPortraitForFactionCaptain(enemy.faction, enemy.captainSeed || 88, !!enemy.isGhost);

  document.getElementById('boardingTitle').textContent = st.phase === 'captain_duel' ? `1-gegen-1 Kapitänsduell!` : `"${enemy.name}"`;
  document.getElementById('boardingRoundText').textContent = `${t('boardingProtected')} • #${st.round}`;

  let html = `
    <div class="grid-2" style="margin-bottom:10px;">
      <div class="card-box">
        <div style="display:flex; gap:10px; align-items:center;">
          ${renderPortraitBox(game.captain.svg, 60, '#2ecc71', game.captain.isGhostCaptain)}
          <div>
            <div class="card-title" style="color:#2ecc71;">
              ${st.phase === 'captain_duel'
                ? `Du: ${st.duel.playerHp} / ${st.duel.playerMaxHp} HP`
                : `${cStats.healthyCrew} Kämpfer ${cStats.escortMen > 0 ? `<span style="font-size:11px; color:#38bdf8;">(${cStats.flagshipMen} Flaggschiff + ${cStats.escortMen} Flotte)</span>` : (cStats.isAwayForce ? `<span style="font-size:11px; color:#fde047;">(Nur Landgang-Trupp)</span>` : `(${Math.floor(player.woundedCrew || 0)} Verwundete)`)}`}
            </div>
            <div class="card-desc" style="margin:2px 0 0;">
              ${st.phase === 'captain_duel' ? `Hieb ${dStats.slash} | Stich ${dStats.thrust} | Parade ${dStats.parry}` : `${window.renderBattleUiIconHTML ? renderBattleUiIconHTML('defend', 14) : ''}Rüstung +${Math.round(cStats.armorBonus * 100)}% &nbsp;|&nbsp; ${window.renderBattleUiIconHTML ? renderBattleUiIconHTML('cutlass', 14) : ''}Nahkampf +${Math.round(cStats.meleeBonus * 100)}% &nbsp;|&nbsp; ${window.renderBattleUiIconHTML ? renderBattleUiIconHTML('musket', 14) : ''}Musketen +${Math.round(cStats.rangedBonus * 100)}%`}
            </div>
          </div>
        </div>
      </div>

      <div class="card-box">
        <div style="display:flex; gap:10px; align-items:center;">
          ${renderPortraitBox(enemyCapPortraitId, 60, '#ef4444', !!enemy.isGhost)}
          <div>
            <div class="card-title" style="color:#ef4444;">
              ${st.phase === 'captain_duel' ? `Feind: ${st.duel.enemyHp} / ${st.duel.enemyMaxHp} HP` : `${Math.ceil(enemy.crew)} / ${enemy.maxCrew}`}
            </div>
            <div class="card-desc" style="margin:2px 0 0;"><strong>${escapeHtml(enemy.name)}</strong></div>
          </div>
        </div>
      </div>
    </div>

    <div class="card-box" style="margin-bottom:10px; background:#081018; max-height:95px; overflow-y:auto;">
      ${st.log.map(line => `<div style="font-size:12px; padding:3px 0; border-bottom:1px solid #1e293b;">${escapeHtml(line)}</div>`).join('')}
    </div>
  `;

  if (st.phase === 'captain_duel' && st.duel) {
    html += `
      <div style="padding:8px 12px; margin-bottom:10px; background:#142230; border-left:3px solid #fde047; color:#fef08a; font-size:12.5px;">
        ${escapeHtml(st.duel.enemyNextHint.hint)}
 </div>
 <div class="grid-3">
 <button class="action-btn" style="flex-direction:column; align-items:flex-start; padding:10px;" onclick="executeCaptainDuelMove('slash')">
 <strong style="color:#fb923c; font-size:13.5px;"> Hoher Hieb (${dStats.slash})</strong>
 <span style="font-size:11px; color:#cbd5e1;">Schlägt: <strong> Parade &amp; Finte</strong></span>
 </button>
 <button class="action-btn" style="flex-direction:column; align-items:flex-start; padding:10px;" onclick="executeCaptainDuelMove('thrust')">
 <strong style="color:#38bdf8; font-size:13.5px;"> Ausfallstich (${dStats.thrust})</strong>
 <span style="font-size:11px; color:#cbd5e1;">Schlägt: <strong> Hoher Hieb</strong></span>
 </button>
 <button class="action-btn" style="flex-direction:column; align-items:flex-start; padding:10px;" onclick="executeCaptainDuelMove('parry')">
 <strong style="color:#2ecc71; font-size:13.5px;"> Parade &amp; Finte (${dStats.parry})</strong>
 <span style="font-size:11px; color:#cbd5e1;">Schlägt: <strong> Ausfallstich</strong></span>
 </button>
 </div>
 `;
  } else if (st.phase === 'deploy' && st.tac && st.deployCfg) {
    const cfg = st.deployCfg;
    const bIc = (k, sz = 16) => window.renderBattleUiIconHTML ? renderBattleUiIconHTML(k, sz) : '';
    const stepSz = cfg.crewPool >= 50 ? 5 : (cfg.crewPool >= 20 ? 2 : 1);
    const selU = st.tac.units.find(u => u.id === st.tac.selectedId && u.team === 'player');

    html += `
      <div class="card-box" style="margin-bottom:8px; padding:10px 12px; background:#091522; border-color:#38bdf8;">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:8px;">
          <div style="font-size:12.5px; color:#e2e8f0;">
            <strong style="color:#fde047;">${bIc('captain_hat', 17)}1× Kapitän (Einzelfigur)</strong> + <strong>${cfg.crewPool} Mannschaft</strong> frei einteilen
            <span style="color:#94a3b8; font-size:11.5px;">(Waffenlager-Limit: max. ${cfg.maxMuskets} Feuerwaffen • max. ${cfg.maxHeavy} Rüstungen)</span>
          </div>
          <div style="display:flex; gap:5px;">
            <button class="sm-btn" onclick="adjustTacticalDeployCount('preset_balanced', 0)">Ausgewogen</button>
            <button class="sm-btn" onclick="adjustTacticalDeployCount('preset_storm', 0)">Enter-Sturm</button>
            <button class="sm-btn" onclick="adjustTacticalDeployCount('preset_volley', 0)">Feuerlinie</button>
          </div>
        </div>

        <div class="grid-3" style="gap:8px; margin-bottom:8px;">
          <div style="background:#0f1d2d; border:1px solid #334155; border-radius:6px; padding:7px 9px;">
            <div style="font-size:12px; color:#93c5fd; font-weight:bold;">${bIc('cutlass', 15)}Entermesser-Matrosen</div>
            <div style="font-size:15px; font-weight:bold; color:#f8fafc; margin:3px 0;">${cfg.sailors} Mann</div>
            <div style="font-size:10.5px; color:#94a3b8;">Schneller Sturmtrupp (Bew. 3) • Automatischer Restpool</div>
          </div>

          <div style="background:#0f1d2d; border:1px solid #38bdf8; border-radius:6px; padding:7px 9px;">
            <div style="display:flex; justify-content:space-between; align-items:center;">
              <span style="font-size:12px; color:#fde047; font-weight:bold;">${bIc('musket', 15)}Marine-Musketiere</span>
              <span style="font-size:10.5px; color:#94a3b8;">Max ${cfg.maxMuskets}</span>
            </div>
            <div style="display:flex; align-items:center; justify-content:space-between; margin:4px 0;">
              <button class="sm-btn" ${cfg.musketeers <= 0 ? 'disabled' : ''} onclick="adjustTacticalDeployCount('musketeers', -${stepSz})">−${stepSz}</button>
              <strong style="font-size:15px; color:#4ade80;">${cfg.musketeers} Mann</strong>
              <button class="sm-btn" ${cfg.musketeers >= cfg.maxMuskets || cfg.sailors <= 0 ? 'disabled' : ''} onclick="adjustTacticalDeployCount('musketeers', ${stepSz})">+${stepSz}</button>
            </div>
            <div style="font-size:10.5px; color:#94a3b8;">Fernkampf (Reichw. 5) • Stark auf Achterdeck</div>
          </div>

          <div style="background:#0f1d2d; border:1px solid #f59e0b; border-radius:6px; padding:7px 9px;">
            <div style="display:flex; justify-content:space-between; align-items:center;">
              <span style="font-size:12px; color:#fbbf24; font-weight:bold;">${bIc('halberd', 15)}Gepanzerte Garde</span>
              <span style="font-size:10.5px; color:#94a3b8;">Max ${cfg.maxHeavy}</span>
            </div>
            <div style="display:flex; align-items:center; justify-content:space-between; margin:4px 0;">
              <button class="sm-btn" ${cfg.heavy <= 0 ? 'disabled' : ''} onclick="adjustTacticalDeployCount('heavy', -${stepSz})">−${stepSz}</button>
              <strong style="font-size:15px; color:#fbbf24;">${cfg.heavy} Mann</strong>
              <button class="sm-btn" ${cfg.heavy >= cfg.maxHeavy || cfg.sailors <= 0 ? 'disabled' : ''} onclick="adjustTacticalDeployCount('heavy', ${stepSz})">+${stepSz}</button>
            </div>
            <div style="font-size:10.5px; color:#94a3b8;">Hohe Rüstung &amp; HP • Ideal zum Sperren von Brücken!</div>
          </div>
        </div>

        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
          <div style="font-size:11.5px; color:#bae6fd;">
            Positionierung: Wähle oben auf dem Schlachtfeld eine Einheit (${selU ? `<strong style="color:#4ade80;">${escapeHtml(selU.label)}</strong>` : 'Klick'}) und klicke auf ein <strong>grünes Startfeld</strong>!
          </div>
          <div style="display:flex; gap:8px;">
            ${st.mode !== 'mutiny' ? `<button class="action-btn danger" style="padding:6px 12px;" onclick="executeBoardingTurn('retreat')"><span>${bIc('retreat', 15)}Abbrechen</span></button>` : ''}
            <button class="primary-btn" style="padding:7px 18px; font-size:13px;" onclick="confirmTacticalDeploymentAndStart()">
              ${bIc('duel', 16)}Aufstellung bestätigen &amp; Gefecht starten!
            </button>
          </div>
        </div>
      </div>
    `;
  } else if (st.phase === 'combat' && st.tac) {
    const tac = st.tac;
    const sel = tac.units.find(u => u.id === tac.selectedId && u.count > 0);
    const capUnit = tac.units.find(u => u.team === 'player' && u.role === 'captain' && u.count > 0);
    const enemyCap = tac.units.find(u => u.team === 'enemy' && u.role === 'captain' && u.count > 0);
    const capNearLeader = !!(capUnit && enemyCap && Math.hypot(capUnit.col - enemyCap.col, capUnit.row - enemyCap.row) <= 2.6);
    const canDuelNow = !tac.aiBusy && tac.turnTeam === 'player' && !!capUnit && !!enemyCap && (capNearLeader || st.round >= 2);
    const canRallyNow = !tac.aiBusy && tac.turnTeam === 'player' && capUnit && !capUnit.acted && tac.rallyCooldown <= 0;
    const bIc = (k, sz = 16) => window.renderBattleUiIconHTML ? renderBattleUiIconHTML(k, sz) : '';

    html += `
      <div class="card-box" style="margin-bottom:8px; padding:8px 12px; background:#0b1622; border-color:#38bdf8;">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
          <div style="font-size:12.5px; color:#e2e8f0;">
            ${tac.aiBusy
              ? `<strong style="color:#fb923c;">Gegnerische Verbände manövrieren...</strong>`
              : (sel
                  ? `${bIc(sel.iconKey, 18)}Aktiv: <strong style="color:#4ade80;">${escapeHtml(sel.label)}</strong> (${sel.isSingleHero ? 'Kapitän-Einzelfigur' : `${sel.count} Mann`} • HP ${sel.hp}/${sel.maxHp} • ${sel.canShoot ? `Fernkampf ${sel.atkRange}` : 'Nahkampf'})`
                  : `<strong style="color:#94a3b8;">Alle eigenen Trupps haben gezogen.</strong>`)}
          </div>
          <div style="display:flex; gap:5px; flex-wrap:wrap;">
            ${tac.units.filter(u => u.team === 'player' && u.count > 0).map(u => `
              <button class="sm-btn" style="border-color:${u.id === tac.selectedId ? '#4ade80' : (u.acted ? '#475569' : '#38bdf8')}; opacity:${u.acted ? '0.55' : '1'}; padding:3px 8px;"
                ${tac.aiBusy || u.acted ? 'disabled' : ''} onclick="handleTacticalGridClick(${u.col}, ${u.row})">
                ${bIc(u.iconKey, 14)}${u.isSingleHero ? 'KAP' : u.count}
              </button>
            `).join('')}
          </div>
        </div>
      </div>

      <div style="display:grid; grid-template-columns:repeat(4, 1fr); gap:8px;">
        <button class="action-btn" ${tac.aiBusy || !sel || sel.acted ? 'disabled' : ''} onclick="tacticalUnitDefendAction()">
          <span>${bIc('defend', 17)}Parade &amp; Deckung</span><span>+32% DEF</span>
        </button>
        <button class="action-btn" style="border-color:#2ecc71;" ${!canRallyNow ? 'disabled' : ''} onclick="tacticalCaptainRallyAction()">
          <span>${bIc('rally_horn', 17)}Sturm-Befehl</span><span>${tac.rallyCooldown > 0 ? `${tac.rallyCooldown} R.` : '+25% ATK'}</span>
        </button>
        <button class="action-btn" style="border-color:#38bdf8; background:#0f2942;" ${!canDuelNow ? 'disabled' : ''} title="${canDuelNow ? 'Fordere den feindlichen Anführer zum 1v1-Klingenduell!' : 'Rücke näher an den feindlichen Anführer heran (oder ab Runde 2)!'}" onclick="executeBoardingTurn('duel')">
          <span>${bIc('duel', 17)}1v1 Kapitänsduell!</span><span>Duell</span>
        </button>
        <button class="action-btn" style="border-color:#f59e0b;" ${tac.aiBusy || tac.turnTeam !== 'player' ? 'disabled' : ''} onclick="autoResolveTacticalRound()">
          <span>${bIc('march_boots', 17)}Auto-Runde</span><span>KI-Zug</span>
        </button>
      </div>

      <div style="display:flex; justify-content:space-between; align-items:center; margin-top:8px; gap:8px;">
        <button class="primary-btn" style="padding:6px 14px; font-size:12px;" ${tac.aiBusy || tac.turnTeam !== 'player' ? 'disabled' : ''} onclick="endPlayerTacticalTurn()">
          Eigene Runde beenden
        </button>
        ${st.mode !== 'mutiny' ? `<button class="action-btn danger" style="display:inline-flex;" ${tac.aiBusy ? 'disabled' : ''} onclick="executeBoardingTurn('retreat')"><span>${bIc('retreat', 16)}Gefecht abbrechen &amp; Rückzug (Esc)</span></button>` : ''}
      </div>
    `;
  } else if (st.phase === 'combat') {
    html += `
 <div class="grid-2">
 <button class="action-btn" onclick="executeBoardingTurn('ranged')"><span> Musketen- &amp; Pistolensalve</span><span>+${Math.round(cStats.rangedBonus * 100)}%</span></button>
 <button class="action-btn" onclick="executeBoardingTurn('melee')"><span> Vorstoß mit Entermessern</span><span>+${Math.round(cStats.meleeBonus * 100)}%</span></button>
 <button class="action-btn" style="border-color:#38bdf8; background:#0f2942;" onclick="executeBoardingTurn('duel')"><span> 1v1 Kapitänsduell (Stein-Schere-Papier!)</span><span></span></button>
 <button class="action-btn" onclick="executeBoardingTurn('defend')"><span> Deckung &amp; Verletzte verbinden</span><span>+${Math.round(cStats.armorBonus * 100)}%</span></button>
      </div>
      ${st.mode !== 'mutiny' ? `<div style="margin-top:8px; text-align:right;"><button class="action-btn danger" style="display:inline-flex;" onclick="executeBoardingTurn('retreat')"> Rückzug (Esc)</button></div>` : ''}
    `;
  } else if (st.phase === 'victory') {
    if (st.mode === 'mutiny') {
      html += `<button class="primary-btn" style="width:100%;" onclick="finishBoardingVictory('mutiny_end')"> Kommando wiederherstellen</button>`;
    } else if (st.mode === 'village') {
      html += `<button class="action-btn danger" style="width:100%; justify-content:center;" onclick="finishBoardingVictory('village_plunder')"> Beute verladen (-28 Ruf)</button>`;
    } else if (st.mode === 'land_skirmish') {
      html += `<button class="primary-btn" style="width:100%;" onclick="finishBoardingVictory('land_loot')"> Schlachtfeld plündern &amp; Landmarsch fortsetzen!</button>`;
    } else if (st.mode === 'fort') {
      const estTrib = Math.round(95 + (st.port.maxFortHp / 65));
      const sackEst = window.estimatePortSackReward ? estimatePortSackReward(st.port) : { estGold: 3500, crateEst: 30 };
      html += `
 <div class="grid-2">
 <button class="action-btn danger" style="flex-direction:column; align-items:flex-start; gap:4px; padding:10px 12px;" onclick="finishBoardingVictory('sack_port')">
 <strong style="font-size:13.5px;"> Gouverneurs-Schatzkammer &amp; Kontore plündern</strong>
 <span style="font-size:11.5px; color:#fde68a;">Beute: ~${sackEst.estGold.toLocaleString('de-DE')} + bis zu ${sackEst.crateEst} Handelswaren (danach 3 Tage Kriegsrecht)</span>
 </button>
 <div class="card-box">
 <div class="card-title"> Kolonie an neue Krone übergeben (+${estTrib} /Tag Tribut):</div>
 <div style="display:flex; gap:6px; flex-wrap:wrap; margin-top:6px;">
 ${Object.values(FACTIONS).filter(f => f.id !== st.port.faction).map(f => `<button class="sm-btn" onclick="finishBoardingVictory('annex_port', '${f.id}')">${td(f, 'short')}</button>`).join('')}
            </div>
          </div>
        </div>
      `;
    } else {
      const freePrizeOffs = getFreePrizeOfficers();
      const fleetCount = (player.fleet || []).length;
      const canAddEscort = freePrizeOffs.length > 0 && fleetCount < MAX_ESCORT_SHIPS;
      const goodObj = GOODS.find(g => g.id === enemy.lootGood);
      html += `
        <div class="grid-2" style="margin-bottom:10px;">
          <div class="card-box">
            <div class="card-title">1. Als Begleitschiff (${fleetCount}/${MAX_ESCORT_SHIPS})</div>
            <div class="card-desc">${freePrizeOffs.length > 0 ? `<span style="color:#2ecc71;"> ${escapeHtml(freePrizeOffs[0].name)}</span>` : `<span style="color:#ff7675;"> Freier Prisen-Offizier nötig!</span>`}</div>
            <button class="action-btn" ${!canAddEscort ? 'disabled' : ''} onclick="finishBoardingVictory('add_escort', '${freePrizeOffs[0] ? freePrizeOffs[0].uid : ''}')"><span>${canAddEscort ? escapeHtml(freePrizeOffs[0].name) : ''}</span><span></span></button>
 ${(window.findOwnedHarborWithShipyard && findOwnedHarborWithShipyard()) ? `
 <button class="action-btn" style="margin-top:6px;" onclick="finishBoardingVictory('moor_shipyard')">
 <span> In eigener Werft vor Anker legen</span>
 </button>
 ` : ''}
          </div>
          <div class="card-box">
            <div class="card-title">2. Als neues Flaggschiff</div>
            <div style="display:flex; flex-direction:column; gap:6px; margin-top:6px;">
              <button class="action-btn" ${!canAddEscort ? 'disabled' : ''} onclick="finishBoardingVictory('swap_flagship_keep')"><span> Tauschen &amp; altes behalten</span><span></span></button>
 <button class="action-btn" onclick="finishBoardingVictory('swap_flagship_sink')"><span> Tauschen &amp; altes aufgeben</span><span></span></button>
 </div>
 </div>
 </div>
 <div class="grid-2">
 <button class="primary-btn" onclick="finishBoardingVictory('plunder')"> Ladung plündern (${goodObj ? td(goodObj, 'name') : ''})</button>
 <button class="action-btn" style="justify-content:center;" onclick="finishBoardingVictory('salvage')"> Ausschlachten (+Gold, +2 Holz &amp; Reparatur)</button>
 </div>
 `;
    }
  } else {
    html += `<div style="text-align:right;"><button class="action-btn danger" onclick="executeBoardingTurn('retreat')"> Niederlage hinnehmen</button></div>`;
  }

  document.getElementById('boardingBody').innerHTML = html;
};

// ============================================================================
// SCHATZBUCHT, BEIBOOT-KÜSTENLANDGANG & NACHT-EINSCHLEICHEN IN FEINDHÄFEN [G]
// ============================================================================
window.ensureAwayPartyState = function() {
  if (!window.game) return null;
  game.awayParty = game.awayParty || {
    active: false, x: 0, y: 0, vx: 0, vy: 0, angle: Math.PI * 0.5,
    size: 10, anchorWatch: 10, shipAnchorX: 0, shipAnchorY: 0,
    stepDist: 0, encounterCooldown: 0, moveTarget: null
  };
  return game.awayParty;
};

window.isAwayPartyActive = function() {
  return !!(window.game && game.awayParty && game.awayParty.active);
};

window.getSmuggleCarryCap = function() {
  if (window.game && game.isLandSidePortEntry && game.awayParty && game.awayParty.size) {
    return Math.min(22, Math.max(3, Math.floor(game.awayParty.size * 0.5)));
  }
  return typeof MAX_SNEAK_ROWBOAT_BUY_CAP !== 'undefined' ? MAX_SNEAK_ROWBOAT_BUY_CAP : 15;
};

window.findNearestLandingPointFromShip = function() {
  const lands = window.getActiveLandmasses ? getActiveLandmasses() : (typeof LANDMASSES !== 'undefined' ? LANDMASSES : []);
  let bestPt = null, bestDist = Infinity, bestLand = null;
  for (const lm of lands) {
    if (lm.isGhostIsle) continue;
    const pts = lm.renderPts || lm.pts;
    for (let i = 0; i < pts.length; i++) {
      const p0 = pts[i], p1 = pts[(i + 1) % pts.length];
      const vx = p1[0] - p0[0], vy = p1[1] - p0[1];
      const lsq = vx * vx + vy * vy || 1;
      const tProj = Math.max(0, Math.min(1, ((player.x - p0[0]) * vx + (player.y - p0[1]) * vy) / lsq));
      const cx = p0[0] + tProj * vx, cy = p0[1] + tProj * vy;
      const d = Math.hypot(player.x - cx, player.y - cy);
      if (d < bestDist) {
        bestDist = d;
        const inDx = lm.cx - cx, inDy = lm.cy - cy;
        const inLen = Math.max(1, Math.hypot(inDx, inDy));
        let tx = cx + (inDx / inLen) * 28;
        let ty = cy + (inDy / inLen) * 28;
        if (!pointInPolygon(tx, ty, pts)) {
          tx = cx + (inDx / inLen) * 60;
          ty = cy + (inDy / inLen) * 60;
        }
        bestPt = { x: tx, y: ty, beachX: cx, beachY: cy };
        bestLand = lm;
      }
    }
  }
  return bestDist <= 280 ? { ...bestPt, land: bestLand, dist: bestDist } : null;
};

let _prepAwaySize = 10;

window.setPrepAwaySize = function(val) {
  const healthy = getEffectiveHealthyCrew();
  const maxParty = Math.max(2, healthy - 2);
  _prepAwaySize = Math.max(2, Math.min(maxParty, parseInt(val, 10) || 8));
  if (document.getElementById('exploreOverlay').classList.contains('active') && window._prepModalLandRef) {
    openRowboatShoreForageModal(window._prepModalLandRef, true);
  }
};

window.deployControllableAwayParty = function() {
  const landing = findNearestLandingPointFromShip();
  if (!landing) {
    logEvent('Zu weit von der Küste entfernt – steuere dein Schiff näher an den Strand!');
    return;
  }
  const ap = ensureAwayPartyState();
  const healthy = getEffectiveHealthyCrew();
  const chosenSize = Math.max(2, Math.min(Math.max(2, healthy - 2), _prepAwaySize || Math.round(healthy * 0.55)));

  player.sailSetting = 0;
  player.sailStage = 0;
  player.speed = 0;

  ap.active = true;
  ap.x = landing.x;
  ap.y = landing.y;
  ap.vx = 0;
  ap.vy = 0;
  ap.angle = Math.atan2(landing.y - player.y, landing.x - player.x);
  ap.size = chosenSize;
  ap.anchorWatch = Math.max(2, Math.ceil(player.crew) - chosenSize);
  ap.shipAnchorX = player.x;
  ap.shipAnchorY = player.y;
  ap.beachX = landing.beachX;
  ap.beachY = landing.beachY;
  ap.landName = landing.land ? landing.land.name : 'Insel';
  ap.stepDist = 0;
  ap.encounterCooldown = 260;
  ap.moveTarget = null;

  document.getElementById('exploreOverlay').classList.remove('active');
  if (window.syncSingleplayerPauseState) syncSingleplayerPauseState();
  SoundFX.play('sail_flap');
  const smuggleCap = Math.min(22, Math.max(3, Math.floor(chosenSize * 0.5)));
  logEvent(`Landgang gestartet auf ${ap.landName}! (${chosenSize} Mann im Landtrupp, ${ap.anchorWatch} Mann Ankerwache • Schmuggel-Traglast: ${smuggleCap} • Rückkehr am Strand mit [G]).`);
  updateHUD();
};

window.returnAwayPartyToShip = function() {
  const ap = ensureAwayPartyState();
  if (!ap || !ap.active) return;
  ap.active = false;
  ap.moveTarget = null;
  game.isLandSidePortEntry = false;
  camera.x = player.x;
  camera.y = player.y;
  SoundFX.play('sail_flap');
  logEvent('Dein Landungstrupp ist wohlbehalten wieder an Bord des Flaggschiffs zurückgekehrt!');
  updateHUD();
};

window.startLandPartySkirmish = function(cfg) {
  const ap = ensureAwayPartyState();
  SoundFX.play('sword');
  setBoardingSanctuaryLock(null, true);
  const strictAwayCap = (ap && ap.active && ap.size > 0) ? ap.size : Math.min(12, getEffectiveHealthyCrew());
  boardingState = {
    mode: 'land_skirmish',
    partyCrewCap: strictAwayCap,
    skirmishGold: cfg.gold || 180,
    skirmishGoodId: cfg.goodId || 'silver',
    skirmishGoodAmt: cfg.goodAmt || 4,
    enemy: {
      name: cfg.enemyName || 'Kalinago-Kriegstrupp',
      faction: cfg.faction || 'pirates',
      crew: cfg.enemyCount || 14,
      maxCrew: cfg.enemyCount || 14,
      cannonsPerSide: 0,
      captainPortraitId: cfg.portraitId || 'inselvolk:2'
    },
    round: 1, phase: 'deploy',
    enemyArmor: cfg.armor || 0.14, enemyMelee: cfg.melee || 0.24, enemyRanged: cfg.ranged || 0.22,
    playerDefending: false, duel: null,
    animTick: 0, animAction: 'melee', animTimer: 28, duelBalanceX: 470, screenShake: 3,
    sparks: [], slashes: [], floatingTexts: [],
    log: [cfg.introLog || `Hinterhalt im Dschungel! Dein ausgeschiffter Landtrupp (${strictAwayCap} Mann — Schiffswache bleibt an Bord) formiert sich zum Gefecht!`]
  };
  boardingState.tac = createTacticalBattleState(boardingState);

  ensureTacticalCanvasSetup();
  document.getElementById('boardingOverlay').classList.add('active');
  renderBoardingModal();
  startBoardingAnimationLoop();
};

window.triggerRandomOverlandEncounter = function() {
  const ap = ensureAwayPartyState();
  if (!ap || !ap.active || isAnyModalOverlayOpen()) return;
  ap.encounterCooldown = 620 + Math.floor(Math.random() * 420);
  ap.moveTarget = null;

  const roll = Math.random();
  const hasPriest = hasOfficerRole('priest');
  const partySize = ap.size || 8;

  if (roll < 0.32) {
    const warriorCnt = Math.max(8, Math.round(partySize * (0.75 + Math.random() * 0.45)));
    if (window.applySceneBackgroundToModal) applySceneBackgroundToModal('exploreOverlay', 'exp_maya_temple');
    document.getElementById('exploreTitle').textContent = 'Begegnung im Urwald: Indigener Spähtrupp!';
    document.getElementById('exploreBody').innerHTML = `
      <div class="card-box" style="background:#091410; border-color:#2ecc71; margin-bottom:12px;">
        <div style="display:flex; gap:12px; align-items:center;">
          ${renderPortraitBox('inselvolk:3', 68, '#2ecc71', false)}
 <div>
 <div class="card-title"> ${warriorCnt} bemalte Kalinago-Krieger versperren den Dschungelpfad!</div>
            <div class="card-desc" style="color:#e2e8f0; margin-top:4px;">
              Mit gespannten Kriegsbögen und Obsidiankeulen mustern sie deinen Landtrupp (${partySize} Mann). ${hasPriest ? '<span style="color:#4ade80;"> Dein Schiffspriester kennt ihre Grußformel!</span>' : ''}
            </div>
          </div>
        </div>
      </div>
      <div style="display:flex; flex-direction:column; gap:8px;">
        <button class="action-btn" style="border-color:#2ecc71;" ${game.gold < 35 && (player.cargo.rum || 0) < 1 ? 'disabled' : ''} onclick="resolveOverlandEncounterChoice('native_trade', ${warriorCnt})">
 <span> Friedlicher Tauschhandel (1× Rum oder 35 G gegen Kakao, Heilkräuter &amp; Ortskenntnis)</span><span></span>
 </button>
 <button class="action-btn" onclick="resolveOverlandEncounterChoice('native_parley', ${warriorCnt})">
 <span> Respektvoll grüßen &amp; freien Durchmarsch erbitten (${hasPriest || partySize >= 14 ? 'Hohe Chance' : 'Riskant bei kleinem Trupp!'})</span><span></span>
 </button>
 <button class="action-btn danger" onclick="resolveOverlandEncounterChoice('native_attack', ${warriorCnt})">
 <span> Sofort zum Gefecht formieren &amp; ihren Goldschmuck erbeuten!</span><span></span>
 </button>
 </div>
 `;
    document.getElementById('exploreOverlay').classList.add('active');
    if (window.syncSingleplayerPauseState) syncSingleplayerPauseState();
  } else if (roll < 0.56) {
    const guardCnt = Math.max(9, Math.round(10 + Math.random() * 10));
    if (window.applySceneBackgroundToModal) applySceneBackgroundToModal('exploreOverlay', 'exp_goldmine');
    document.getElementById('exploreTitle').textContent = 'Koloniale Maultier-Karawane gesichtet!';
    document.getElementById('exploreBody').innerHTML = `
      <div class="card-box" style="background:#141109; border-color:#ffd700; margin-bottom:12px;">
        <div style="display:flex; gap:12px; align-items:center;">
          ${renderPortraitBox('kolonial:5', 68, '#ffd700', false)}
 <div>
 <div class="card-title"> Bewaffneter Silber- &amp; Warenzug (${guardCnt} Kolonialsoldaten)</div>
            <div class="card-desc" style="color:#e2e8f0; margin-top:4px;">
              Aus dem Unterholz beobachtet dein Trupp (${partySize} Mann) eine schwer beladene Maultierkolonne auf dem Weg zur nächsten Hafenstadt!
            </div>
          </div>
        </div>
      </div>
      <div style="display:flex; flex-direction:column; gap:8px;">
        <button class="action-btn danger" style="border-color:#ffd700;" onclick="resolveOverlandEncounterChoice('caravan_ambush', ${guardCnt})">
 <span> Hinterhalt legen &amp; die Maultier-Karawane überfallen! (Reiche Silberbeute!)</span><span></span>
 </button>
 <button class="action-btn" onclick="closeLandExploration()">
 <span> Im Schatten der Farne verborgen bleiben und weiterziehen</span><span></span>
 </button>
 </div>
 `;
    document.getElementById('exploreOverlay').classList.add('active');
    if (window.syncSingleplayerPauseState) syncSingleplayerPauseState();
  } else if (roll < 0.78) {
    if (window.applySceneBackgroundToModal) applySceneBackgroundToModal('exploreOverlay', 'shipyard_beach');
    document.getElementById('exploreTitle').textContent = 'Verborgenes Maroon-Lager im Hochland';
    document.getElementById('exploreBody').innerHTML = `
 <div class="card-box" style="background:#09131d; border-color:#38bdf8; margin-bottom:12px;">
 <div class="card-title"> Freie Maroons teilen ihr Lagerfeuer mit deinen Leuten</div>
 <div class="card-desc" style="color:#cbd5e1; margin-top:4px;">
 Sie kennen jeden Schleichpfad auf ${escapeHtml(ap.landName)} und bieten euch frischen Proviant oder Ortskundige an!
 </div>
 </div>
 <div style="display:flex; flex-direction:column; gap:8px;">
 <button class="action-btn" style="border-color:#2ecc71;" onclick="resolveOverlandEncounterChoice('maroon_aid', 0)">
 <span> Vorräte tauschen &amp; Insel-Karte aufdecken (+Proviant, +Medizin &amp; Sicht!)</span><span></span>
 </button>
 <button class="action-btn" ${player.crew >= player.maxCrew || game.gold < 24 ? 'disabled' : ''} onclick="resolveOverlandEncounterChoice('maroon_recruit', 0)">
 <span> 3 ortskundige Kundschafter für 24 G in deine Crew aufnehmen</span><span>24 G</span>
 </button>
 </div>
 `;
    document.getElementById('exploreOverlay').classList.add('active');
    if (window.syncSingleplayerPauseState) syncSingleplayerPauseState();
  } else {
    if (ap.anchorWatch < 6 && Math.random() < 0.65) {
      const stolen = Math.min(game.gold, 45 + Math.floor(Math.random() * 55));
      game.gold -= stolen;
      player.hull = Math.max(20, player.hull - 16);
      SoundFX.play('hit');
      logEvent(`Schwache Ankerwache (${ap.anchorWatch} Mann)! Küstendiebe plünderten ein Beiboot am verankerten Schiff (-${stolen} , -16 Rumpf)!`);
      updateHUD();
    } else {
      const cacheGold = 95 + Math.floor(Math.random() * 130);
      game.gold += cacheGold;
      SoundFX.play('coin');
      spawnWorldCombatText(ap.x, ap.y - 12, `+${cacheGold} !`, '#ffd700', 14);
      logEvent(`Dein Landtrupp entdeckt unter einer alten Würgefeige eine vergrabene Schmugglerkiste (+${cacheGold} )!`);
      updateHUD();
    }
  }
};

window.resolveOverlandEncounterChoice = function(choice, enemyCount = 12) {
  const ap = ensureAwayPartyState();
  document.getElementById('exploreOverlay').classList.remove('active');
  if (window.syncSingleplayerPauseState) syncSingleplayerPauseState();

  if (choice === 'native_trade') {
    if ((player.cargo.rum || 0) >= 1) player.cargo.rum -= 1;
    else if (game.gold >= 35) game.gold -= 35;
    let free = Math.min(getSmuggleCarryCap(), Math.max(0, Math.floor(getMaxCargo() - getCargoTotal())));
    const sp = Math.min(free, 3);
    if (sp > 0) { player.cargo.spices = (player.cargo.spices || 0) + sp; free -= sp; }
    const md = Math.min(free, 2);
    if (md > 0) player.cargo.medicine = (player.cargo.medicine || 0) + md;
    changePlayerReputation(4);
    SoundFX.play('coin');
    logEvent(`Friedlicher Tausch mit den Kalinago: +${sp}× Kakao/Piment & +${md}× Heilkräuter erhalten!`);
  } else if (choice === 'native_parley') {
    const ok = hasOfficerRole('priest') || (ap && ap.size >= 14) || Math.random() < 0.55;
    if (ok) {
      SoundFX.play('card');
      logEvent('Die Krieger senken ihre Bögen und gewähren deinem Trupp freien Durchzug.');
    } else {
      startLandPartySkirmish({
        enemyName: 'Kalinago-Stammeskrieger', faction: 'pirates', enemyCount,
        portraitId: 'inselvolk:2', armor: 0.10, melee: 0.26, ranged: 0.28,
        gold: 165 + enemyCount * 8, goodId: 'spices', goodAmt: 5,
        introLog: `Verhandlung gescheitert! ${enemyCount} indigene Krieger greifen aus dem Unterholz an!`
      });
      return;
    }
  } else if (choice === 'native_attack') {
    changePlayerReputation(-12, 'Indigenen Spähtrupp überfallen!');
    startLandPartySkirmish({
      enemyName: 'Kalinago-Stammeskrieger', faction: 'pirates', enemyCount,
      portraitId: 'inselvolk:2', armor: 0.12, melee: 0.28, ranged: 0.28,
      gold: 220 + enemyCount * 10, goodId: 'spices', goodAmt: 6,
      introLog: `Gefecht auf der Dschungellichtung gegen ${enemyCount} Kalinago-Krieger!`
    });
    return;
  } else if (choice === 'caravan_ambush') {
    changePlayerReputation(-8);
    startLandPartySkirmish({
      enemyName: 'Spanische Karawanen-Garde', faction: 'spain', enemyCount,
      portraitId: 'kolonial:5', armor: 0.30, melee: 0.26, ranged: 0.30,
      gold: 340 + enemyCount * 14, goodId: 'silver', goodAmt: 7,
      introLog: `Überfall auf die Maultier-Silberkarawane (${enemyCount} Musketiere & Pikeniere)!`
    });
    return;
  } else if (choice === 'maroon_aid') {
    let free = Math.max(0, Math.floor(getMaxCargo() - getCargoTotal()));
    const fd = Math.min(free, 4);
    if (fd > 0) player.cargo.food = (player.cargo.food || 0) + fd;
    const md = Math.min(Math.max(0, free - fd), 2);
    if (md > 0) player.cargo.medicine = (player.cargo.medicine || 0) + md;
    if (ap) {
      const col = Math.floor(ap.x / FOW_CELL), row = Math.floor(ap.y / FOW_CELL);
      for (let r = Math.max(0, row - 5); r <= Math.min(FOW_ROWS - 1, row + 5); r++) {
        for (let c = Math.max(0, col - 5); c <= Math.min(FOW_COLS - 1, col + 5); c++) fowGrid[r * FOW_COLS + c] = 1;
      }
    }
    SoundFX.play('coin');
    logEvent(`Die Maroons versorgen deinen Trupp (+${fd} , +${md} ) und zeigen euch Pfade im Landesinneren!`);
  } else if (choice === 'maroon_recruit') {
    if (game.gold >= 24) {
      const add = Math.min(3, Math.max(0, player.maxCrew - Math.ceil(player.crew)));
      if (add > 0) {
        game.gold -= 24;
        player.crew += add;
        if (ap) ap.size += add;
        SoundFX.play('coin');
        logEvent(`+${add} ortskundige Maroon-Kundschafter schließen sich deinem Landtrupp an!`);
      }
    }
  }
  updateHUD();
};

window.investigateInlandWonderWithParty = function(wonder) {
  if (!wonder || !window.game) return;
  ensureShipAndCaptainInventory();
  if (game.discoveries.found[wonder.id]) return;

  game.discoveries.found[wonder.id] = true;
  if (wonder.inlandOnly) {
    game.stats = game.stats || {};
    game.stats.inlandWondersFound = (game.stats.inlandWondersFound || 0) + 1;
  }
  SoundFX.play('card');
  spawnWorldCombatText(wonder.x, wonder.y - 16, `KARTIERT! (Gilde: +${wonder.reward} )`, '#4ade80', 14.5);
  grantCaptainXP(55, `${wonder.icon} LANDMARKEN-BERICHT: „${tr(wonder.name_de, wonder.name_en)}“ vermessen! Reiche den Bericht bei Rückkehr in der Entdecker-Gilde im Hafen ein (+${wonder.reward} Prämie).`);
  if (window.checkAndUnlockTitles) checkAndUnlockTitles();
  updateHUD();
};

window.enterPortFromLandSide = function(port) {
  if (!port || !window.game) return;
  const ap = ensureAwayPartyState();
  const isHostile = (game.rep[port.faction] || 0) < -30;
  const smuggleCap = getSmuggleCarryCap();

  if (!isHostile) {
    window.currentPort = port;
    game.isSneakingInPort = false;
    game.isLandSidePortEntry = true;
    logEvent(`Dein Landtrupp (${ap ? ap.size : 10} Mann) betritt ${port.name} regulär durch das Landtor!`);
    openPortModal();
    return;
  }

  const night = isNightTime();
  const dStats = getCaptainDuelStats();
  const stealthPenalty = ap && ap.size > 18 ? 0.12 : 0;
  const chance = Math.min(0.96, (night ? 0.84 : 0.56) + game.captain.skills.seamanship * 0.04 + (dStats.sneakBonus || 0) - stealthPenalty);

  if (window.applySceneBackgroundToModal) applySceneBackgroundToModal('exploreOverlay', 'exp_catacombs');
  document.getElementById('exploreTitle').textContent = `Landtor & Schmuggelpfade von ${port.name}`;
  document.getElementById('exploreBody').innerHTML = `
 <div class="card-box" style="background:#09151d; border-color:#2ecc71; margin-bottom:12px;">
 <div class="card-title"> Stadtzugang von der Landseite (Seefestung komplett umgangen!)</div>
 <div class="card-desc" style="font-size:13px; color:#e2e8f0; margin-top:6px;">
 Dein Landtrupp (<strong>${ap ? ap.size : 10} Mann</strong>) steht vor den unbefestigten Plantagen- und Schmuggelpfaden hinter <strong>${port.name}</strong> (${td(FACTIONS[port.faction], 'short')}).<br><br>
 Landseiten-Schleichchance: <strong style="color:#4ade80;">${Math.round(chance * 100)}%</strong> ${night ? '( Nachtbonus aktiv!)' : '( Selbst am Tag deutlich sicherer als über See!)'}<br>
 Tragkraft deines Trupps für Schmuggelkäufe: <strong style="color:#fde047;">max. ${smuggleCap} leichte Einheiten</strong> (skaliert mit Truppgröße: ½ pro Mann).
      </div>
    </div>
    <button class="primary-btn" style="width:100%;" onclick="attemptLandSideSneakIntoPort('${port.id}', ${chance})">
 Über die Hintergassen nach ${port.name} einschleichen (${Math.round(chance * 100)}%)
    </button>
  `;
  document.getElementById('exploreOverlay').classList.add('active');
  if (window.syncSingleplayerPauseState) syncSingleplayerPauseState();
};

window.attemptLandSideSneakIntoPort = function(portId, chance) {
  const port = PORTS.find(p => p.id === portId);
  if (!port) return;
  document.getElementById('exploreOverlay').classList.remove('active');

  if (Math.random() < chance) {
    SoundFX.play('card');
    game.stats = game.stats || {};
    game.stats.landPortEntries = (game.stats.landPortEntries || 0) + 1;
    if (window.checkAndUnlockTitles) checkAndUnlockTitles();
    window.currentPort = port;
    game.isSneakingInPort = true;
    game.isLandSidePortEntry = true;
    logEvent(`Über die Landseite unbemerkt nach ${port.name} eingeschlichen (Tragkraft: ${getSmuggleCarryCap()} Einheiten)!`);
    openPortModal();
  } else {
    const guards = 10 + Math.floor(Math.random() * 8);
    startLandPartySkirmish({
      enemyName: `Torwache von ${port.name}`, faction: port.faction, enemyCount: guards,
      portraitId: 'kolonial:2', armor: 0.28, melee: 0.25, ranged: 0.28,
      gold: 110, goodId: 'food', goodAmt: 3,
      introLog: `Eine Patrouille am Landtor von ${port.name} entdeckt deinen Trupp – Gefecht vor den Palisaden!`
    });
  }
};

window.openLandExploration = function() {
  if (isAwayPartyActive()) {
    const ap = game.awayParty;
    if (Math.hypot(ap.x - ap.beachX, ap.y - ap.beachY) < 135 || Math.hypot(ap.x - player.x, ap.y - player.y) < 195) {
      returnAwayPartyToShip();
      return;
    }
    if (window.nearOverlandWonder) {
      investigateInlandWonderWithParty(window.nearOverlandWonder);
      return;
    }
    if (window.nearOverlandSite) {
      currentExploreSite = window.nearOverlandSite;
      currentExploreSite.discovered = true;
      if (currentExploreSite.forageLeft === undefined) currentExploreSite.forageLeft = 2;
      if (window.startTreasureTextAdventure && (!window.treasureAdvState || window.treasureAdvState.siteId !== currentExploreSite.id)) {
        startTreasureTextAdventure(currentExploreSite);
      }
      document.getElementById('exploreOverlay').classList.add('active');
      if (window.syncSingleplayerPauseState) syncSingleplayerPauseState();
      renderExplorationModal();
      return;
    }
    if (window.nearOverlandPort) {
      enterPortFromLandSide(window.nearOverlandPort);
      return;
    }
    return;
  }

  if (currentExploreSite && currentExploreSite.mapBought) {
    currentExploreSite.discovered = true;
    if (currentExploreSite.forageLeft === undefined) currentExploreSite.forageLeft = 2;
    if (window.startTreasureTextAdventure && (!window.treasureAdvState || window.treasureAdvState.siteId !== currentExploreSite.id)) {
      startTreasureTextAdventure(currentExploreSite);
    }
    document.getElementById('exploreOverlay').classList.add('active');
    if (window.syncSingleplayerPauseState) syncSingleplayerPauseState();
    renderExplorationModal();
    return;
  }

  if (window.nearHostilePortForSneak) {
    openSneakHostilePortModal(window.nearHostilePortForSneak);
    return;
  }

  if (window.nearAnyCoastForRowboat) {
    openRowboatShoreForageModal(window.nearAnyCoastForRowboat, false);
  }
};

window.openSneakHostilePortModal = function(port) {
  if (window.applySceneBackgroundToModal) applySceneBackgroundToModal('exploreOverlay', 'exp_catacombs');
  const night = isNightTime();
  const dStats = getCaptainDuelStats();
  const chance = Math.min(0.92, (night ? 0.65 : 0.28) + game.captain.skills.seamanship * 0.05 + (dStats.sneakBonus || 0));
  const landing = findNearestLandingPointFromShip();
  document.getElementById('exploreTitle').textContent = `Feindhafen ${port.name}: See-Beiboot oder Landmarsch`;
  document.getElementById('exploreBody').innerHTML = `
 <div class="card-box" style="background:#09131d; border-color:#38bdf8; margin-bottom:12px;">
 <div class="card-title"> Option A: Direkt per Ruderboot unter den Festungskanonen hindurch</div>
 <div class="card-desc" style="font-size:13px; color:#e2e8f0; margin-top:6px;">
 Die Garnison von <strong>${port.name}</strong> (${td(FACTIONS[port.faction], 'short')}) ist feindlich. Tipp: Wenn du etwas abseits der Festung an der Küste anlandest, kannst du dich mit einem <strong>Landtrupp über die Landseite</strong> mit deutlich höherer Erfolgschance einschleichen!<br><br>
 Tageszeit: <strong>${night ? 'Schutz der Dunkelheit (+37% Chance!)' : 'Hellerlichter Tag (Hohes Entdeckungsrisiko auf See!)'}</strong><br>
 See-Schleichchance: <strong style="color:${chance >= 0.6 ? '#2ecc71' : '#f59e0b'};">${Math.round(chance * 100)}%</strong>
      </div>
    </div>
    <div style="display:flex; gap:8px; flex-wrap:wrap;">
      <button class="primary-btn" style="flex:1;" onclick="game.isLandSidePortEntry=false; attemptSneakIntoPort('${port.id}', ${chance})">
 Per Beiboot über See (${Math.round(chance * 100)}%)
      </button>
      ${landing ? `<button class="action-btn" style="flex:1; justify-content:center; border-color:#2ecc71;" onclick="openRowboatShoreForageModal(window.findNearestLandingPointFromShip().land, false)"> Landtrupp absetzen &amp; über Land anrücken</button>` : ''}
    </div>
  `;
  document.getElementById('exploreOverlay').classList.add('active');
  if (window.syncSingleplayerPauseState) syncSingleplayerPauseState();
};

window.attemptSneakIntoPort = function(portId, chance) {
  const port = PORTS.find(p => p.id === portId);
  if (!port) return;
  document.getElementById('exploreOverlay').classList.remove('active');

  if (Math.random() < chance) {
    SoundFX.play('card');
    logEvent(`Unbemerkt in die Gassen von ${port.name} geschlichen! Wähle dein Ziel im Hafenbild.`);
    window.currentPort = port;
    game.isSneakingInPort = true;
    openPortModal();
  } else {
    SoundFX.play('cannon');
    player.woundedCrew = Math.min(player.crew - 2, (player.woundedCrew || 0) + 2);
    player.hull = Math.max(15, player.hull - 18);
    logEvent(`Stadtwachen schlagen Alarm! Unter Musketenfeuer rudert ihr zum Schiff zurück (-18 Rumpf, +2 Verletzte)!`);
    updateHUD();
    if (window.syncSingleplayerPauseState) syncSingleplayerPauseState();
  }
};

window.openRowboatShoreForageModal = function(land, keepPrepSize = false) {
  if (!land) return;
  window._prepModalLandRef = land;
  if (window.applySceneBackgroundToModal) applySceneBackgroundToModal('exploreOverlay', 'shipyard_beach');
  player.shoreForageCooldowns = player.shoreForageCooldowns || {};
  const cd = player.shoreForageCooldowns[land.name] || 0;
  const canForage = (game.time || 0) >= cd;
  const free = Math.max(0, Math.floor(getMaxCargo() - getCargoTotal()));

  const healthy = getEffectiveHealthyCrew();
  const maxParty = Math.max(2, healthy - 2);
  if (!keepPrepSize) _prepAwaySize = Math.max(2, Math.min(maxParty, Math.round(healthy * 0.55)));
  else _prepAwaySize = Math.max(2, Math.min(maxParty, _prepAwaySize));

  const anchorLeft = Math.max(2, Math.ceil(player.crew) - _prepAwaySize);
  const smuggleCap = Math.min(22, Math.max(3, Math.floor(_prepAwaySize * 0.5)));
  const inlandWondersHere = (typeof DISCOVERY_WONDERS !== 'undefined')
    ? DISCOVERY_WONDERS.filter(dw => !game.discoveries.found[dw.id] && pointInPolygon(dw.x, dw.y, land.pts)).length
    : 0;

  document.getElementById('exploreTitle').textContent = `Landgang & Expedition: ${land.name}`;
  document.getElementById('exploreBody').innerHTML = `
 <div class="card-box" style="background:#0a1622; border:2px solid #ffd700; margin-bottom:12px;">
 <div class="card-title" style="font-size:15px; color:#ffd700;"> Frei steuerbaren Landtrupp auf ${escapeHtml(land.name)} absetzen</div>
      <div class="card-desc" style="font-size:12.5px; color:#e2e8f0; margin-top:5px;">
        Marschiere mit <strong>WASD / Pfeiltasten oder Rechtsklick</strong> frei durch Dschungel &amp; Hochland, erkunde verborgene Landmarken (${inlandWondersHere > 0 ? `<strong style="color:#4ade80;">${inlandWondersHere} unentdeckte Landmarke(n) auf dieser Landmasse!</strong>` : 'alle örtlichen Landmarken bereits kartiert'}) und betritt Städte heimlich von der Landseite!
 </div>

 <div style="background:#081018; border:1px solid #334155; border-radius:8px; padding:10px 12px; margin:10px 0;">
 <div style="display:flex; justify-content:space-between; align-items:center; font-size:12.5px; margin-bottom:6px; flex-wrap:wrap; gap:6px;">
 <span> Landtrupp: <strong style="color:#4ade80;">${_prepAwaySize} Matrosen</strong></span>
 <span> Ankerwache auf Schiff: <strong style="color:${anchorLeft < 6 ? '#ef4444' : '#38bdf8'};">${anchorLeft} Mann</strong></span>
 <span> Schmuggel-Traglast: <strong style="color:#fde047;">${smuggleCap} Einheiten</strong></span>
        </div>
        <input type="range" min="2" max="${maxParty}" step="1" value="${_prepAwaySize}"
               oninput="setPrepAwaySize(this.value)" style="width:100%; accent-color:#ffd700; cursor:pointer;">
        <div style="font-size:11px; color:${anchorLeft < 6 ? '#fca5a5' : (_prepAwaySize < 7 ? '#fde68a' : '#94a3b8')}; margin-top:4px;">
          ${anchorLeft < 6 ? 'Warnung: Weniger als 6 Mann Ankerwache macht dein verankertes Schiff anfällig für Küstendiebe!' : (_prepAwaySize < 7 ? 'Kleiner Spähtrupp: Unauffällig an Landtoren, aber verwundbar bei kriegerischen Hinterhalten!' : 'Ausgewogene Aufteilung zwischen Landtrupp-Kampfkraft und sicherer Ankerwache.')}
        </div>
      </div>

      <button class="primary-btn" style="width:100%; font-size:14px;" ${healthy < 4 ? 'disabled' : ''} onclick="deployControllableAwayParty()">
 Mit ${_prepAwaySize} Mann an Land gehen &amp; frei über die Insel bewegen!
 </button>
 </div>

 <div class="card-box" style="background:#09131d; border-color:#2ecc71;">
 <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
 <div>
 <div class="card-title"> Schnelle Strand-Versorgung (ohne Inland-Marsch)</div>
 <div class="card-desc" style="margin:3px 0 0;">Sammelt direkt am Strand Frischwasser, Proviant () &amp; Limetten () • Freier Laderaum: <strong>${free}</strong></div>
        </div>
        <button class="action-btn" style="border-color:#2ecc71;" ${!canForage || free <= 0 ? 'disabled' : ''} onclick="executeRowboatShoreForage('${escapeHtml(land.name)}')">
          <span>${!canForage ? 'Abgesucht' : 'Strand absuchen'}</span>
        </button>
      </div>
    </div>
  `;
  document.getElementById('exploreOverlay').classList.add('active');
  if (window.syncSingleplayerPauseState) syncSingleplayerPauseState();
};

window.executeRowboatShoreForage = function(explicitName = null) {
  const land = window.nearAnyCoastForRowboat;
  const cdKey = explicitName || (land && (land.id || land.name));
  if (!cdKey) return;
  player.shoreForageCooldowns = player.shoreForageCooldowns || {};
  player.shoreForageCooldowns[cdKey] = (game.time || 0) + 4800;

  const mods = getOfficerModifiers();
  const mult = 1.0 + (mods.forageBonus || 0);
  let free = Math.max(0, Math.floor(getMaxCargo() - getCargoTotal()));
  const fGain = Math.min(free, Math.max(2, Math.round((2 + Math.random() * 3) * mult)));
  free -= fGain;
  const mGain = Math.min(free, Math.round((1 + Math.random() * 1.5) * mult));
  free -= mGain;
  const tGain = Math.min(free, Math.random() < 0.6 ? 1 : 0);

  if (fGain > 0) player.cargo.food = (player.cargo.food || 0) + fGain;
  if (mGain > 0) player.cargo.medicine = (player.cargo.medicine || 0) + mGain;
  if (tGain > 0) player.cargo.timber = (player.cargo.timber || 0) + tGain;
  if (player.disease === 'scurvy') player.disease = null;

  SoundFX.play('coin');
  logEvent(`Landgang erfolgreich: +${fGain}× Proviant, +${mGain}× Limetten${tGain ? ' & +1× Holz' : ''} an Bord geholt!`);
  closeLandExploration();
};

window.closeLandExploration = function() {
  document.getElementById('exploreOverlay').classList.remove('active');
  if (window.syncSingleplayerPauseState) syncSingleplayerPauseState();
  updateHUD();
};

window.performLandAction = function(act) {
  if (!currentExploreSite) return;
  const site = currentExploreSite;
  const mods = getOfficerModifiers();

  if (act === 'forage') {
    if ((site.forageLeft || 0) <= 0) return;
    const free = Math.max(0, Math.floor(getMaxCargo() - getCargoTotal()));
    if (free <= 0) return;
    site.forageLeft--;

    const mult = 1.0 + (mods.forageBonus || 0);
    const fAdd = Math.min(free, Math.max(1, Math.round((2 + Math.random() * 3) * mult)));
    if (fAdd > 0) player.cargo.food = (player.cargo.food || 0) + fAdd;
    const mAdd = Math.min(Math.max(0, free - fAdd), Math.round((1 + Math.random() * 2) * mult));
    if (mAdd > 0) player.cargo.medicine = (player.cargo.medicine || 0) + mAdd;

    if (player.disease === 'scurvy') player.disease = null;
    const msg = `Strandsuche: +${fAdd} & +${mAdd} gesammelt (${site.forageLeft}× übrig)`;
    if (window.treasureAdvState && window.treasureAdvState.siteId === site.id) {
      window.treasureAdvState.log.unshift(msg);
    }
    SoundFX.play('coin');
    logEvent(msg);
  }
  updateHUD();
  renderExplorationModal();
};

window.renderExplorationModal = function() {
  if (!currentExploreSite) return;
  document.getElementById('exploreTitle').textContent = `${td(currentExploreSite, 'name')}`;
  if (typeof window.renderTreasureAdventureHTML === 'function') {
    document.getElementById('exploreBody').innerHTML = renderTreasureAdventureHTML(currentExploreSite);
  }
};

window.openHideoutModal = function() {
  if (!currentBasePlot) return;
  if (window.isPlotOwnedByPlayer && isPlotOwnedByPlayer(currentBasePlot.id)) {
    window.selectedOwnedPlotIdInModal = currentBasePlot.id;
    if (window.syncActiveHideoutPointer) syncActiveHideoutPointer(currentBasePlot.id);
  }
  document.getElementById('hideoutOverlay').classList.add('active');
  if (window.syncSingleplayerPauseState) syncSingleplayerPauseState();
  renderHideoutModal();
  const ownHere = window.getOwnedPortByPlotId ? getOwnedPortByPlotId(currentBasePlot.id) : null;
  if (ownHere && window.triggerPortAutoSave) {
    triggerPortAutoSave(ownHere.customBaseName || td(currentBasePlot, 'name'));
  }
};

window.closeHideoutModal = function() {
  document.getElementById('hideoutOverlay').classList.remove('active');
  if (window.syncSingleplayerPauseState) syncSingleplayerPauseState();
  updateHUD();
};

window.hideoutBankAction = function(isDeposit, amount) {
  ensureHideoutStructure();
  if (!game.hideout.foundedPlotId) return;
  if (isDeposit) {
    const amt = Math.min(amount, game.gold);
    if (amt <= 0) return;
    game.gold -= amt; game.hideout.bankGold = (game.hideout.bankGold || 0) + amt;
  } else {
    const amt = Math.min(amount, game.hideout.bankGold || 0);
    if (amt <= 0) return;
    game.hideout.bankGold -= amt; game.gold += amt;
  }
  SoundFX.play('coin');
  updateHUD(); renderHideoutModal();
};

window.useHideoutCareenageRepair = function() {
  if (!game.hideout.foundedPlotId || getHideoutBuildingLevel('careenage') <= 0) return;
  player.hull = player.maxHull; player.sail = player.maxSail;
  player.onFire = 0; player.ghostFire = 0;
  (player.fleet || []).forEach(esc => { esc.hull = esc.maxHull; esc.sail = esc.maxSail; esc.crew = esc.maxCrew; });
  if (game.hideout.maxFortHp > 0) game.hideout.fortHp = game.hideout.maxFortHp;
  SoundFX.play('coin');
  updateHUD(); renderHideoutModal();
};

window.claimHideoutRecruitsAndFeast = function() {
  if (!game.hideout.foundedPlotId || getHideoutBuildingLevel('tavern') <= 0) return;
  const taken = Math.min(game.hideout.recruitsAvail || 0, Math.max(0, player.maxCrew - Math.ceil(player.crew)));
  if (taken > 0) { player.crew += taken; game.hideout.recruitsAvail -= taken; }
  player.morale = 100;
  player.officers.forEach(o => o.morale = 100);
  SoundFX.play('coin');
  updateHUD(); renderHideoutModal();
};

window.updateShipDiseases = function() {
  const mods = getOfficerModifiers();
  const resist = Math.max(-0.5, Math.min(0.85, mods.diseaseResist || 0));
  if ((player.woundedCrew || 0) > 0) {
    let healAmt = 0.35 + (mods.woundedHealRate || 0) * 0.5;
    if ((player.cargo.medicine || 0) >= 0.5) { player.cargo.medicine = Math.round((player.cargo.medicine - 0.2) * 10) / 10; healAmt += 0.8; }
    player.woundedCrew = Math.max(0, Math.round((player.woundedCrew - healAmt) * 10) / 10);
  }
  if (player.disease) {
    const dis = DISEASES[player.disease];
    if ((player.cargo.medicine || 0) >= 1) {
      player.cargo.medicine = Math.round((player.cargo.medicine - 0.5) * 10) / 10;
      if (Math.random() < 0.45 + Math.max(0, resist) * 0.5) { player.disease = null; return; }
    } else if (resist > 0.3 && Math.random() < resist * 0.4) { player.disease = null; return; }
    player.crew = Math.max(3, player.crew - Math.max(0.4, dis.crewLossRate * (1 - resist * 0.6)));
    player.morale = Math.max(10, player.morale - dis.moraleLoss * (1 - resist * 0.5));
    clampCrewEquipmentToCrewSize();
  } else if (!(game.captain && game.captain.isGhostCaptain)) {
    const ratPlagueBonus = Math.min(0.14, Math.max(0, ((player.rats || 0) - 5.0) * 0.0045));
    let risk = (0.038 + ratPlagueBonus) * (1 - resist);
    if ((player.cargo.medicine || 0) > 0) risk *= 0.25;
    if ((player.cargo.food || 0) <= 2) risk += 0.04;
    if (Math.random() < risk) {
      const keys = Object.keys(DISEASES);
      player.disease = keys[Math.floor(Math.random() * keys.length)];
    }
  }
};