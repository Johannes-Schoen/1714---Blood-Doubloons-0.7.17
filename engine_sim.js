// ============================================================================
// engine_sim.js - Teil 2 der Engine (v4.2):
//   - Maßstabsgetreu kleine Kanonenkugeln (optischer Radius getrennt von Hitbox)
//   - Natürliche Kanonen-Dispersion, Kaliber-Reichweite & Zufallsschaden
//   - Mehrstufige Kanonenkugel-Wassergischt (spawnWaterSplash) bei Fehlschüssen
//   - Seltener Seenebel in 3 Intensitäten (vor allem nachts)
//   - 2.5D-Gebäude-/Pier-Kollision & Hindernis-Fühler für Begleitschiffe
// ============================================================================

window.isAnyModalOverlayOpen = function() {
  const modalIds = [
    'optionsOverlay', 'portOverlay', 'captainOverlay', 'mapOverlay',
    'boardingOverlay', 'exploreOverlay', 'hideoutOverlay', 'villageOverlay',
    'talkOverlay', 'zilchOverlay', 'logbookOverlay',
    'enclaveOverlay', 'mpLobbyOverlay', 'shipInvOverlay', 'gameOverOverlay', 'inGameConfirmOverlay1714'
  ];
  return modalIds.some(id => {
    const el = document.getElementById(id);
    return el && el.classList.contains('active');
  });
};

window.syncSingleplayerPauseState = function() {
  if (!window.game) return;
  game.paused = game.isMultiplayer ? false : (isAnyModalOverlayOpen() || !!game.isGameOver);
};

window.isSimulationHalted = function() {
  if (!window.game || game.isGameOver) return true;
  const mainEl = document.getElementById('mainMenuOverlay');
  if (mainEl && !mainEl.classList.contains('hidden')) return true;
  const introEl = document.getElementById('introOverlay');
  if (introEl && introEl.classList.contains('active')) return true;
  if (!game.isMultiplayer && isAnyModalOverlayOpen()) return true;
  return false;
};

window.isShipProtectedByBoarding = function(ship) {
  if (!ship) return false;
  return !!(ship.inBoardingLock || (ship.boardingInvulnTimer && ship.boardingInvulnTimer > 0));
};

window.sinkWorldShipAtIndex = function(idx, creditedToPlayer = false) {
  const s = ships[idx];
  if (!s) return;
  const mods = getOfficerModifiers();
  const lootMult = Math.max(0.5, 1.0 + (mods.lootMult || 0));
  const goodDef = GOODS.find(g => g.id === s.lootGood) || GOODS[0];
  SoundFX.play('splash');
  spawnSinkingWreck(s);
  if (creditedToPlayer) {
    triggerWorldScreenShake(6.5);
    spawnWorldCombatText(s.x, s.y - 18, `VERSENKT!`, '#ffd700', 16);
  }
  flotsam.push({
    x: s.x, y: s.y,
    gold: (game.isMultiplayer && game.mpMode === 'deathmatch') ? 250 : Math.round((s.gold || 50) * 0.45 * lootMult),
    goodId: goodDef.canFloat !== false ? s.lootGood : 'timber',
    goodAmt: goodDef.canFloat !== false ? Math.round((s.lootAmount || 3) * lootMult) : 3,
    foodBonus: 2, rumBonus: 1, survivors: s.isGhost ? 0 : 3, faction: s.faction, life: 1800
  });
  if (creditedToPlayer) {
    if (!s.isGhost && game.rep[s.faction] !== undefined) {
      game.rep[s.faction] = Math.max(-100, game.rep[s.faction] - 15);
      if (!s.isMissionTarget) changePlayerReputation(s.isMerchant ? -14 : -7);
    }
    if (game.activeMission && s.isMissionTarget) {
      const ms = game.activeMission;
      if (ms.type === 'capture_only') {
        logEvent(`Prisen-Auftrag gescheitert – Zielschiff "${s.name}" sollte lebend gekapert werden!`);
        game.activeMission = null;
      } else if (ms.type === 'hunt') {
        game.gold += ms.rewardGold;
        game.rankPts[ms.faction] = (game.rankPts[ms.faction] || 0) + ms.rewardRankPts;
        game.rep[ms.faction] = Math.min(100, game.rep[ms.faction] + ms.rewardRep);
        grantCaptainXP(ms.rewardXp, `+${ms.rewardGold} !`);
        game.activeMission = null;
      }
    } else grantCaptainXP(s.isGhost ? 95 : 28);
    game.stats = game.stats || {};
    game.stats.shipsSunk = (game.stats.shipsSunk || 0) + 1;
    if (s.isSilverFleet) game.stats.silverFleetDefeated = (game.stats.silverFleetDefeated || 0) + 1;
    if (window.checkAndUnlockTitles) checkAndUnlockTitles();
    updateHUD();
  }
  if (game.playerFocusTarget === s) game.playerFocusTarget = null;
  if (window.currentBoardTarget === s) window.currentBoardTarget = null;
  if (window.currentTalkTarget === s) window.currentTalkTarget = null;
  ships.splice(idx, 1);
};

window.toggleFireCadence = function() {
  if (!player) return;
  player.fireCadence = player.fireCadence === 'broadside' ? 'single' : 'broadside';
  const titleEl = document.getElementById('fireCadenceTitle');
  const subEl = document.getElementById('fireCadenceSub');
  if (player.fireCadence === 'broadside') {
    if (titleEl) titleEl.textContent = t('broadside');
    if (subEl) subEl.textContent = t('broadsideSub');
  } else {
    if (titleEl) titleEl.textContent = t('singleFire');
    if (subEl) subEl.textContent = t('singleSub');
  }
};

window.cycleFalseFlag = function() {
  if (!game || isSimulationHalted()) return;
  const order = [null, 'spain', 'england', 'france', 'netherlands', 'denmark'];
  const curIdx = order.indexOf(player.falseFlag);
  player.falseFlag = order[(curIdx + 1) % order.length];
  player.disguiseFaction = player.falseFlag;

  const titleEl = document.getElementById('flagTitle');
  const subEl = document.getElementById('flagSub');
  if (!player.falseFlag) {
    if (titleEl) titleEl.textContent = t('ownFlag');
    if (subEl) subEl.textContent = t('noDisguise');
  } else {
    const fac = FACTIONS[player.falseFlag];
    if (titleEl) titleEl.textContent = `[T] ${td(fac, 'short')}`;
    if (subEl) subEl.textContent = '>240px';
  }
};

window.getShipFireStage = function(ship) {
  if (!ship) return 0;
  const f = ship.onFire || 0;
  if (f <= 0) return 0;
  if (f < 380) return 1; // Stufe 1: Schwelbrand
  if (f < 760) return 2; // Stufe 2: Deckbrand
  return 3;              // Stufe 3: Großbrand / Inferno
};

window.igniteOrEscalateShipFire = function(target, addIntensity = 210) {
  if (!target || isShipProtectedByBoarding(target)) return;
  const prevStage = getShipFireStage(target);
  if ((target.onFire || 0) <= 0) {
    target.onFire = Math.max(170, Math.min(950, addIntensity));
  } else {
    target.onFire = Math.min(1200, target.onFire + Math.round(addIntensity * 0.80));
  }
  target.fireTimer = target.onFire;
  const nextStage = getShipFireStage(target);
  if (target === window.player && nextStage > prevStage) {
    if (nextStage === 1) logEvent('Schwelbrand an Deck ausgebrochen! Drücke [X] für die Löschkette!');
    else if (nextStage === 2) logEvent('Das Feuer greift auf Takelage & Geschützdeck über (Stufe 2)! Rasch [X] löschen!');
    else logEvent('GROSSBRAND AN BORD (Stufe 3)! Löschkette [X] einsetzen – sonst droht Pulverkammer-Explosion!');
  }
};

window.triggerPowderMagazineExplosion = function(ship, isPlayerShip) {
  if (!ship || ship._magazineExploded) return;
  ship._magazineExploded = true;
  SoundFX.play('broadside');
  triggerWorldScreenShake(isPlayerShip ? 16 : 11);
  if (window.spawnWaterSplash) spawnWaterSplash(ship.x, ship.y, 1.9, 'heavy');
  spawnWorldCombatText(ship.x, ship.y - 22, 'PULVERKAMMER-EXPLOSION!', '#ef4444', 18);

  for (let k = 0; k < 42; k++) {
    const a = (k / 42) * Math.PI * 2 + Math.random() * 0.2;
    const sp = 2.2 + Math.random() * 6.8;
    particles.push({
      x: ship.x + (Math.random() - 0.5) * 18,
      y: ship.y + (Math.random() - 0.5) * 18,
      vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
      life: 32 + Math.random() * 26, maxLife: 58,
      size: k % 3 === 0 ? 6.2 : 4.0, grow: 0.08,
      color: k % 3 === 0 ? '#fef08a' : (k % 2 === 0 ? '#f97316' : '#dc2626'),
      isGlow: true
    });
  }

  // Druckwelle beschädigt Schiffe in unmittelbarer Nähe
  const blastTargets = [player, ...(player.fleet || []), ...ships];
  for (const other of blastTargets) {
    if (!other || other === ship || isShipProtectedByBoarding(other)) continue;
    const d = Math.hypot(other.x - ship.x, other.y - ship.y);
    if (d < 175) {
      const splashDmg = Math.round((1 - d / 175) * 85);
      other.hull = Math.max(other === player ? 5 : 0, other.hull - splashDmg);
      igniteOrEscalateShipFire(other, 220);
      spawnWorldCombatText(other.x, other.y, `-${splashDmg}`, '#fb923c', 14);
    }
  }

  ship.hull = 0;
  if (isPlayerShip) {
    handlePlayerDefeatOrRansom('Der Großbrand hat die Pulverkammer erreicht – dein Schiff ist in einem Feuerball zerborsten!');
  }
};

window.extinguishShipFire = function() {
  if (!player) return;
  if ((player.bucketCooldown || 0) > 0) return;

  let acted = false;
  if (player.onFire > 0) {
    const stg = getShipFireStage(player);
    const crewPower = Math.min(1.35, 0.75 + (player.crew / Math.max(16, player.maxCrew)) * 0.65);
    const douseAmt = Math.round(390 * crewPower);
    player.onFire = Math.max(0, player.onFire - douseAmt);
    player.fireTimer = player.onFire;
    player.bucketCooldown = 55; // ~0.9s zwischen zwei Eimerketteneinsätzen
    acted = true;
    SoundFX.play('splash');
    if (player.onFire <= 0) {
      logEvent('Eimerkette erfolgreich – das Deckfeuer ist vollständig gelöscht!');
    } else {
      const remStg = getShipFireStage(player);
      logEvent(`Löschtrupp dämmt die Flammen ein (jetzt Brandstufe ${remStg}) – weiter [X] drücken!`);
    }
  }
  if (player.ghostFire > 0) {
    player.ghostFire = Math.floor(player.ghostFire * 0.45);
    player.ghostFireTimer = player.ghostFire;
    player.bucketCooldown = 55;
    acted = true;
    logEvent('Grünes Geisterfeuer trotzt dem Löschwasser – nur abgeschwächt!');
  }
  if (acted) updateHUD();
};

window.useSpecialEquipmentAction = function() {
  if (!game || isSimulationHalted() || !player.specialEquipment || isShipProtectedByBoarding(player)) return;
  if (player.specialEquipCooldown > 0) return;

  const eqId = player.specialEquipment;
  if (eqId === 'powder_barrels') {
    player.specialEquipCooldown = 780;
    const bx = player.x - Math.cos(player.angle) * (player.length * 0.65);
    const by = player.y - Math.sin(player.angle) * (player.length * 0.65);
    floatingBarrels.push({ x: bx, y: by, life: 600, radius: 14, dmg: 140 });
    SoundFX.play('hit');
  } else if (eqId === 'bow_chasers') {
    const mods = getOfficerModifiers();
    const reloadUpgradeLvl = (player.upgrades && player.upgrades.reload) || 0;
    player.specialEquipCooldown = Math.max(210, Math.round(560 * Math.pow(0.95, reloadUpgradeLvl) / Math.max(0.5, 1 + (mods.reloadMult || 0))));
    const cStats = getPlayerEquippedCannonStats();
    SoundFX.play(cStats.hasGhostCannons ? 'ghost_cannon' : 'cannon');
    triggerWorldScreenShake(3.8);

    const fx = player.x + Math.cos(player.angle) * (player.length * 0.58);
    const fy = player.y + Math.sin(player.angle) * (player.length * 0.58);
    const shotAng = player.angle + ((Math.random() + Math.random() - 1) * 0.045);
    const dmgRand = 0.84 + Math.random() * 0.32;
    const shotLife = Math.round(94 * player.rangeBonus * cStats.avgRangeMult * (0.93 + Math.random() * 0.14));

    bullets.push({
      x: fx, y: fy,
      vx: Math.cos(shotAng) * 9.3, vy: Math.sin(shotAng) * 9.3,
      owner: player, ownerFaction: 'player', isBroadsideShot: false,
      isGhostShot: cStats.hasGhostCannons, ghostFireChance: cStats.ghostFireChance || 0,
      ammoType: 'round',
      damage: cStats.avgDamage * 2.05 * dmgRand * (1 + (((player.upgrades && player.upgrades.damage) || 0) * 0.03) + (mods.damageMult || 0)),
      hullMult: 1.1, sailMult: 0.95, crewMult: 0.3,
      radius: 1.85, hitRadius: 4.5, isHeavyCaliber: true, spin: 0,
      life: shotLife, maxLife: shotLife
    });
  } else if (eqId === 'french_studsails') {
    player.specialEquipCooldown = 900;
    player.speedBoostTimer = 240;
    SoundFX.play('sail_flap');
  } else if (eqId === 'dutch_cargo_crane') {
    player.specialEquipCooldown = 540;
    let pulled = 0;
    flotsam.forEach(f => {
      if (Math.hypot(f.x - player.x, f.y - player.y) <= 560) {
        f.x = player.x + (Math.random() - 0.5) * 12;
        f.y = player.y + (Math.random() - 0.5) * 12;
        pulled++;
      }
    });
    SoundFX.play('sail_flap');
    logEvent(pulled > 0 ? `WIC-Ladekran hievt ${pulled} Treibgut-Ladung(en) an Bord!` : 'Kein Treibgut in Kran-Reichweite.');
  } else if (eqId === 'danish_oak_swivels') {
    player.specialEquipCooldown = 720;
    SoundFX.play('broadside');
    triggerWorldScreenShake(5.5);
    for (let k = 0; k < 16; k++) {
      const ang = (k / 16) * Math.PI * 2 + (Math.random() - 0.5) * 0.08;
      const sLife = 28 + Math.floor(Math.random() * 6);
      bullets.push({
        x: player.x + Math.cos(ang) * 24, y: player.y + Math.sin(ang) * 24,
        vx: Math.cos(ang) * 6.8, vy: Math.sin(ang) * 6.8,
        owner: player, ownerFaction: 'player', isBroadsideShot: false,
        ammoType: 'grape', damage: 16 * (0.84 + Math.random() * 0.32),
        hullMult: 0.35, sailMult: 0.45, crewMult: 1.6,
        radius: 0.95, hitRadius: 3.0, spin: 0, life: sLife, maxLife: sLife
      });
    }
  } else if (eqId === 'ghost_lantern') {
    player.specialEquipCooldown = 840;
    SoundFX.play('ghost_cannon');
    triggerWorldScreenShake(6.5);
    for (let k = 0; k < 28; k++) {
      const a = (k / 28) * Math.PI * 2;
      particles.push({ x: player.x, y: player.y, vx: Math.cos(a) * 6.5, vy: Math.sin(a) * 6.5, life: 36, maxLife: 36, size: 4.5, color: '#34d399', isGlow: true });
    }
    for (let i = ships.length - 1; i >= 0; i--) {
      const s = ships[i];
      if (!isShipProtectedByBoarding(s) && Math.hypot(s.x - player.x, s.y - player.y) < 310) {
        s.ghostFire = 480; s.ghostFireTimer = 480; s.hull = Math.max(0, s.hull - 45); s.provokedByPlayer = true;
        spawnWorldCombatText(s.x, s.y, '-45', '#34d399', 15);
        if (s.hull <= 0) sinkWorldShipAtIndex(i, true);
      }
    }
  } else if (eqId === 'eq_greek_fire') {
    player.specialEquipCooldown = 660;
    SoundFX.play('broadside');
    triggerWorldScreenShake(6.0);
    for (let k = 0; k < 32; k++) {
      const a = (k / 32) * Math.PI * 2;
      particles.push({ x: player.x, y: player.y, vx: Math.cos(a) * 6.8, vy: Math.sin(a) * 6.8, life: 34, maxLife: 34, size: 5.0, color: k % 2 === 0 ? '#f97316' : '#ef4444', isGlow: true });
    }
    for (let i = ships.length - 1; i >= 0; i--) {
      const s = ships[i];
      if (!isShipProtectedByBoarding(s) && Math.hypot(s.x - player.x, s.y - player.y) < 320) {
        igniteOrEscalateShipFire(s, 560); s.hull = Math.max(0, s.hull - 65); s.sail = Math.max(10, s.sail - 35); s.provokedByPlayer = true;
        spawnWorldCombatText(s.x, s.y, '-65', '#f97316', 15);
        if (s.hull <= 0) sinkWorldShipAtIndex(i, true);
      }
    }
  } else if (eqId === 'eq_smuggler_keel') {
    player.specialEquipCooldown = 720;
    player.speedBoostTimer = 280;
    SoundFX.play('sail_flap');
    for (let k = 0; k < 24; k++) {
      particles.push({
        x: player.x - Math.cos(player.angle) * 24 + (Math.random() - 0.5) * 28,
        y: player.y - Math.sin(player.angle) * 24 + (Math.random() - 0.5) * 28,
        vx: (Math.random() - 0.5) * 1.8, vy: (Math.random() - 0.5) * 1.8,
        life: 75, maxLife: 75, size: 7, grow: 0.18, color: 'rgba(148, 163, 184, 0.65)'
      });
    }
    logEvent('Nebel-Rauchwand gezündet – Fluchtsprint aktiv!');
  } else if (eqId === 'eq_corsair_ram') {
    player.specialEquipCooldown = 600;
    player.speedBoostTimer = 190;
    player.speed = Math.max(player.speed, player.baseMaxSpeed * 1.45);
    SoundFX.play('horn');
    triggerWorldScreenShake(4.0);
    logEvent('Ramm-Vorstoß! Volle Wucht voraus!');
  }
};

window.areShipsHostile = function(shipA, shipB) {
  if (isShipProtectedByBoarding(shipA) || isShipProtectedByBoarding(shipB)) return false;
  if (shipA.faction === shipB.faction && !shipA.isGhost && !shipB.isGhost) return false;

  if (shipA.isGhost || shipB.isGhost) {
    if (shipA.isGhost && shipB.isGhost) return false;
    const nonGhost = shipA.isGhost ? shipB : shipA;
    const ghost = shipA.isGhost ? shipA : shipB;
    if (nonGhost.faction === 'player') {
      const canBefriendGhosts = getPlayerReputationTier(game.reputation || 0).canEnterEnclave || !!(game.captain && game.captain.isGhostCaptain);
      return !canBefriendGhosts || !!ghost.provokedByPlayer;
    }
    return true;
  }

  if (shipA.faction === 'player' || shipB.faction === 'player') {
    const other = shipA.faction === 'player' ? shipB : shipA;
    if ((other.surrenderedToPlayer || other.surrenderAccepted) && !other.provokedByPlayer) return false;
    if (other.namedCaptainId && game.captainRelations && game.captainRelations[other.namedCaptainId] !== undefined) {
      if (game.captainRelations[other.namedCaptainId] >= 25 && !other.provokedByPlayer) return false;
      if (game.captainRelations[other.namedCaptainId] <= -40) return true;
    }
    const dist = Math.hypot(other.x - player.x, other.y - player.y);
    if ((game.fogIntensity || 0) > 0.48 && dist > 360 && !other.provokedByPlayer) return false;
    if (player.ghostAbility === 'mist_cloak' && isNightTime() && dist > 320 && !other.provokedByPlayer) return false;
    if (other.isMerchant && !other.isSilverFleet && !other.isMissionTarget && !other.provokedByPlayer) return false;
    if (player.falseFlag === other.faction && !other.provokedByPlayer && !other.isBountyHunter && dist > 230) return false;
    if ((game.reputation || 0) <= -75 && other.faction !== 'pirates' && !other.isMerchant) return true;
    return (game.rep[other.faction] || 0) < -30 || other.provokedByPlayer || other.isBountyHunter || other.isMissionTarget;
  }

  return ((FACTIONS[shipA.faction] && FACTIONS[shipA.faction].relations[shipB.faction]) || 0) < -30;
};

function updateWhirlpools() {
  if (game.time % WHIRLPOOL_CONFIG.spawnIntervalTicks === 0 && Math.random() < WHIRLPOOL_CONFIG.spawnChance) {
    spawnRandomWhirlpool();
  }
  const _stMods = getOfficerModifiers();
  const stormShield = Math.max(0.25, 1.0 - Math.min(0.75, _stMods.stormShield || 0));

  let maxPlayerProx = 0;
  for (let i = whirlpools.length - 1; i >= 0; i--) {
    const wp = whirlpools[i];
    wp.life--;
    wp.spinAngle = (wp.spinAngle || 0) + WHIRLPOOL_CONFIG.spinRate * wp.spinDir;
    if (wp.life <= 0) { whirlpools.splice(i, 1); continue; }

    if (!isShipProtectedByBoarding(player)) {
      const dp = Math.hypot(player.x - wp.x, player.y - wp.y);
      if (dp < wp.r * 2.2) maxPlayerProx = Math.max(maxPlayerProx, 1 - dp / (wp.r * 2.2));
      if (dp < wp.r && dp > 4) {
        const pullFactor = (1 - dp / wp.r) * WHIRLPOOL_CONFIG.pullStrength * stormShield;
        const toCenter = Math.atan2(wp.y - player.y, wp.x - player.x);
        const tangent = toCenter + wp.spinDir * (Math.PI * 0.42);
        player.x += Math.cos(tangent) * pullFactor * 1.4 + Math.cos(toCenter) * pullFactor * 0.7;
        player.y += Math.sin(tangent) * pullFactor * 1.4 + Math.sin(toCenter) * pullFactor * 0.7;
        player.angle += wp.spinDir * 0.015 * (1 - dp / wp.r);

        if (dp < wp.r * 0.42 && game.time % 26 === 0) {
          const mods = getOfficerModifiers();
          const pilotFactor = Math.max(0.30, (1 - (mods.reefDamageReduction || 0)) * stormShield);
          const dmg = Math.max(2, Math.round(WHIRLPOOL_CONFIG.coreDamage * pilotFactor));
          player.hull = Math.max(0, player.hull - dmg);
          SoundFX.play('whirlpool_roar');
          triggerWorldScreenShake(5.0);
          spawnWorldCombatText(player.x, player.y, `-${dmg}`, '#38bdf8', 15);
          logEvent(t('whirlpoolWarn'));
          if (player.hull <= 0) { handlePlayerDefeatOrRansom('Dein Schiff wurde in den Schlund eines Mahlstroms gerissen!'); return; }
          updateHUD();
        }
      }
    }

    for (let j = ships.length - 1; j >= 0; j--) {
      const s = ships[j];
      if (s.isGhost || isShipProtectedByBoarding(s)) continue;
      const ds = Math.hypot(s.x - wp.x, s.y - wp.y);
      if (ds < wp.r && ds > 4) {
        const pf = (1 - ds / wp.r) * WHIRLPOOL_CONFIG.pullStrength;
        const tc = Math.atan2(wp.y - s.y, wp.x - s.x);
        s.x += Math.cos(tc) * pf * 0.85; s.y += Math.sin(tc) * pf * 0.85;
        s.angle += wp.spinDir * 0.013;
      }
    }
  }
  window.playerWhirlpoolProximity = maxPlayerProx;
}

function updateSeaMonsters() {
  if (!game || game.worldMode !== 'mythology' || (game.isMultiplayer && game.mpMode === 'deathmatch')) return;
  if (seaMonsters.length < 5 && game.time % 900 === 0) spawnSeaMonster();

  for (let i = seaMonsters.length - 1; i >= 0; i--) {
    const m = seaMonsters[i];
    m.tentaclePhase += 0.08;
    if (m.attackCooldown > 0) m.attackCooldown--;

    const dp = Math.hypot(player.x - m.x, player.y - m.y);
    if (dp < 650 && !isShipProtectedByBoarding(player)) {
      m.angle += angleDiff(Math.atan2(player.y - m.y, player.x - m.x), m.angle) * 0.05;
      m.speed = 1.4;
      if (dp < 95 && m.attackCooldown <= 0) {
        m.attackCooldown = 105;
        SoundFX.play('splinter');
        triggerWorldScreenShake(7.5);
        player.hull = Math.max(0, player.hull - 36);
        player.sail = Math.max(10, player.sail - 20);
        player.crew = Math.max(2, player.crew - 2);
        if (game.activePassenger) game.activePassenger.tookDamage = true;
        if (window.spawnWaterSplash) spawnWaterSplash(player.x, player.y, 1.25, 'heavy');
        spawnWorldCombatText(player.x, player.y, '-36', '#ef4444', 16);
        if (player.hull <= 0) { handlePlayerDefeatOrRansom('Ein Riesenkrake hat dein Schiff in die Tiefe gezogen!'); return; }
        updateHUD();
      }
    } else {
      m.speed = 0.8;
      if (Math.random() < 0.02) m.angle += (Math.random() - 0.5) * 1.2;
    }

    const nx = m.x + Math.cos(m.angle) * m.speed, ny = m.y + Math.sin(m.angle) * m.speed;
    if (!getCollidingLand(nx, ny)) { m.x = Math.max(200, Math.min(WORLD_W - 200, nx)); m.y = Math.max(200, Math.min(WORLD_H - 200, ny)); }
    else m.angle += Math.PI * 0.6;
  }
}

// ============================================================================
// v0.7.16 ANGEKUENDIGTE KRON-STRAFEXPEDITIONEN GEGEN SPIELERHAEFEN (2 Tage Vorlauf!)
// ============================================================================
window.updateCrownPunitiveExpeditions = function() {
  if (!window.game || !window.player || (game.isMultiplayer && game.mpMode !== 'open_world')) return;
  if (!Array.isArray(game.ownedPorts) || game.ownedPorts.length === 0) {
    game.crownSiegeExpedition = null;
    return;
  }

  if (game.nextCrownExpeditionCooldown === undefined) {
    game.nextCrownExpeditionCooldown = TICKS_PER_GAME_DAY * 5; // Fruehestens ab Tag 6+
  }

  const exp = game.crownSiegeExpedition;
  if (!exp) {
    if (game.nextCrownExpeditionCooldown > 0) {
      game.nextCrownExpeditionCooldown--;
      return;
    }
    // Pruefe verfeindete Kolonialmaechte (keine Piraten)
    const angryCrowns = ['spain', 'england', 'france', 'netherlands', 'denmark'].filter(fk => {
      const r = (game.rep && game.rep[fk]) || 0;
      const tookPort = PORTS.some(p => p.defaultFaction === fk && p.faction !== fk);
      return r <= -45 || (r <= -25 && tookPort);
    });
    if (angryCrowns.length === 0) {
      game.nextCrownExpeditionCooldown = 4800;
      return;
    }

    // Waehle einen ausgebauten Spielerhafen (mind. 2 Gebaeudestufen gesamt)
    const developedHarbors = game.ownedPorts.filter(op => {
      const sumLvl = HIDEOUT_BUILDINGS.reduce((s, d) => s + (window.getHideoutBuildingLevel ? getHideoutBuildingLevel(d.id, op) : 0), 0);
      return sumLvl >= 2;
    });
    if (developedHarbors.length === 0) {
      game.nextCrownExpeditionCooldown = 6000;
      return;
    }

    const fk = angryCrowns[Math.floor(Math.random() * angryCrowns.length)];
    const targetOp = developedHarbors[Math.floor(Math.random() * developedHarbors.length)];
    const bp = BASE_PLOTS.find(b => b.id === targetOp.foundedPlotId);
    if (!bp) { game.nextCrownExpeditionCooldown = 4800; return; }

    const repVal = (game.rep && game.rep[fk]) || -50;
    const shipCount = (repVal <= -75 || (game.captain && game.captain.level >= 6)) ? 3 : 2;
    const hName = targetOp.customBaseName || td(bp, 'name');
    const facShort = td(FACTIONS[fk], 'short');

    game.crownSiegeExpedition = {
      phase: 'warning',
      faction: fk,
      targetPlotId: targetOp.foundedPlotId,
      harborName: hName,
      shipCount,
      ticksLeft: TICKS_PER_GAME_DAY * 2, // Volle 2 Spieltage Vorwarnzeit!
      warned1Day: false,
      uncontestedTicks: 0
    };

    const msg = t('expedition.warn2Days', { faction: facShort, ships: shipCount, harbor: hName });
    if (window.addLogbookEntry) addLogbookEntry(msg, 'combat');
    if (window.showInGameNotice) showInGameNotice(msg, true);
    else logEvent(msg);
    return;
  }

  const targetOp = game.ownedPorts.find(op => op.foundedPlotId === exp.targetPlotId);
  const bp = BASE_PLOTS.find(b => b.id === exp.targetPlotId);
  if (!targetOp || !bp) {
    game.crownSiegeExpedition = null;
    game.nextCrownExpeditionCooldown = TICKS_PER_GAME_DAY * 6;
    return;
  }
  exp.harborName = targetOp.customBaseName || td(bp, 'name');
  const facShort = td(FACTIONS[exp.faction] || FACTIONS.spain, 'short');

  if (exp.phase === 'warning') {
    exp.ticksLeft--;
    if (!exp.warned1Day && exp.ticksLeft <= TICKS_PER_GAME_DAY) {
      exp.warned1Day = true;
      const m1 = t('expedition.warn1Day', { faction: facShort, harbor: exp.harborName });
      if (window.addLogbookEntry) addLogbookEntry(m1, 'combat');
      logEvent(m1);
    }
    if (exp.ticksLeft <= 0) {
      // Geschwader marschiert auf See vor der Bucht auf!
      exp.phase = 'active';
      const seaAng = bp.seaAngle !== undefined ? bp.seaAngle : 0;
      for (let k = 0; k < exp.shipCount; k++) {
        const spread = (k - (exp.shipCount - 1) * 0.5) * 0.36;
        const distOut = 780 + k * 75;
        let sx = Math.max(260, Math.min(WORLD_W - 260, bp.x + Math.cos(seaAng + spread) * distOut));
        let sy = Math.max(260, Math.min(WORLD_H - 260, bp.y + Math.sin(seaAng + spread) * distOut));
        if (getCollidingLand(sx, sy)) {
          sx = bp.x + Math.cos(seaAng) * 420;
          sy = bp.y + Math.sin(seaAng) * 420;
        }
        const cls = (k === 0 && exp.shipCount >= 3) ? 'frigate' : (k === 0 ? 'frigate' : 'corvette');
        const sh = spawnWorldShip({
          faction: exp.faction,
          clsKey: cls,
          x: sx, y: sy,
          name: `${facShort} – Belagerungs-${k === 0 ? 'Flaggschiff' : 'Kreuzer'}`,
          skipEscorts: true
        });
        if (sh) {
          sh.isCrownSiegeShip = true;
          sh.siegeTargetPlotId = bp.id;
          sh.provokedByPlayer = true;
          sh.combatMode = true;
          sh.gold = (sh.gold || 110) + 120;
        }
      }
      const arrMsg = t('expedition.arrived', { faction: facShort, ships: exp.shipCount, harbor: exp.harborName });
      if (window.addLogbookEntry) addLogbookEntry(arrMsg, 'combat');
      if (window.showInGameNotice) showInGameNotice(arrMsg, true);
      else logEvent(arrMsg);
      if (window.SoundFX) SoundFX.play('horn');
    }
    return;
  }

  if (exp.phase === 'active') {
    const aliveSiegeShips = ships.filter(s => s && s.hull > 0 && s.isCrownSiegeShip && s.siegeTargetPlotId === bp.id);
    exp.shipsAlive = aliveSiegeShips.length;

    if (aliveSiegeShips.length === 0) {
      // Belagerung erfolgreich abgewehrt!
      const rewardGold = 380 + exp.shipCount * 160;
      game.gold += rewardGold;
      const winMsg = t('expedition.repelled', { harbor: exp.harborName, gold: rewardGold });
      if (window.addLogbookEntry) addLogbookEntry(winMsg, 'combat');
      if (window.SoundFX) SoundFX.play('horn');
      grantCaptainXP(45, winMsg);
      game.crownSiegeExpedition = null;
      game.nextCrownExpeditionCooldown = TICKS_PER_GAME_DAY * (8 + Math.floor(Math.random() * 5));
      updateHUD();
      return;
    }

    // Pruefe, ob die Kuestenbastion gefallen/nicht vorhanden ist und kein Verteidiger vor Ort ist
    const fortLvl = window.getHideoutBuildingLevel ? getHideoutBuildingLevel('coastal_fort', targetOp) : 0;
    const fortStanding = fortLvl > 0 && (targetOp.fortHp || 0) > 0;
    const playerDefending = Math.hypot(player.x - bp.x, player.y - bp.y) < 760;
    const nearRaider = aliveSiegeShips.some(s => Math.hypot(s.x - bp.x, s.y - bp.y) < 440);

    if (!fortStanding && !playerDefending && nearRaider) {
      exp.uncontestedTicks = (exp.uncontestedTicks || 0) + 1;
      if (exp.uncontestedTicks >= 720) {
        const stolen = Math.min(Math.floor(targetOp.bankGold || 0), Math.max(120, Math.round((targetOp.bankGold || 0) * 0.35)));
        targetOp.bankGold = Math.max(0, (targetOp.bankGold || 0) - stolen);
        aliveSiegeShips.forEach(s => {
          s.isCrownSiegeShip = false;
          s.provokedByPlayer = false;
          s.combatMode = false;
        });
        const sackMsg = t('expedition.sacked', { harbor: exp.harborName, faction: facShort, gold: stolen });
        if (window.addLogbookEntry) addLogbookEntry(sackMsg, 'combat');
        if (window.showInGameNotice) showInGameNotice(sackMsg, true);
        else logEvent(sackMsg);
        game.crownSiegeExpedition = null;
        game.nextCrownExpeditionCooldown = TICKS_PER_GAME_DAY * (9 + Math.floor(Math.random() * 5));
        updateHUD();
      }
    } else {
      exp.uncontestedTicks = Math.max(0, (exp.uncontestedTicks || 0) - 2);
    }
  }
};

function checkBountyHunters() {
  if (game.isMultiplayer && game.mpMode !== 'open_world') return;
  if (game.bountyCooldown > 0) { game.bountyCooldown--; return; }
  const badPersonalRep = (game.reputation || 0) <= -65;
  const hostileFactions = Object.keys(FACTIONS).filter(fk => (game.rep[fk] || 0) <= -55 || (badPersonalRep && fk !== 'pirates'));
  if (hostileFactions.length === 0 || ships.some(s => s.isBountyHunter && Math.hypot(s.x - player.x, s.y - player.y) < 2800)) {
    game.bountyCooldown = 2800; return;
  }

  const fk = hostileFactions[Math.floor(Math.random() * hostileFactions.length)];
  const spawnAngle = Math.random() * Math.PI * 2;
  const sx = Math.max(300, Math.min(WORLD_W - 300, player.x + Math.cos(spawnAngle) * 1350));
  const sy = Math.max(300, Math.min(WORLD_H - 300, player.y + Math.sin(spawnAngle) * 1350));

  if (!getCollidingLand(sx, sy) && !getShoalLand(sx, sy)) {
    spawnWorldShip({
      faction: fk, clsKey: ((game.rep[fk] || 0) < -80 || (game.reputation || 0) <= -85) ? 'frigate' : 'corvette',
      x: sx, y: sy, name: `${td(FACTIONS[fk], 'short')} – Kopfgeldjäger`, isBountyHunter: true, skipEscorts: true
    });
  }
  game.bountyCooldown = 7200;
}

window.getEffectiveModeSwitchSeconds = function() {
  const mods = getOfficerModifiers();
  const shantyBonus = hasCaptainPerk('perk_accord_shanty') ? -0.4 : 0;
  return Math.max(0.8, Math.min(5.5, 3.0 + (mods.modeSwitchSec || 0) + shantyBonus));
};

window.toggleCombatMode = function() {
  if (!game || isSimulationHalted() || player.modeTransitionTimer > 0) return;
  const frames = Math.round(getEffectiveModeSwitchSeconds() * 60);
  player.modeTransitionMax = frames;
  player.modeTransitionTimer = frames;
  player.targetCombatMode = !player.combatMode;
};

function updateModeTransition() {
  if (player.modeTransitionTimer <= 0) return;
  player.modeTransitionTimer--;

  const btn = document.getElementById('modeBtn');
  const title = document.getElementById('modeTitle');
  const sub = document.getElementById('modeSub');
  if (player.modeTransitionTimer > 0) {
    if (title) title.textContent = `${(player.modeTransitionTimer / 60).toFixed(1)}s`;
    if (sub) sub.textContent = '...';
    return;
  }
  player.combatMode = player.targetCombatMode;
  if (player.combatMode) {
    if (btn) btn.classList.add('combat');
    if (title) title.textContent = t('combatMode');
    if (sub) sub.textContent = t('combatSub');
    SoundFX.play('sword');
  } else {
    if (btn) btn.classList.remove('combat');
    if (title) title.textContent = t('travelMode');
    if (sub) sub.textContent = t('travelSub');
  }
  if (window.updateHornigoldTutorialProgress) updateHornigoldTutorialProgress();
}

window.selectAmmo = function(type) {
  if (!player) return;
  const changed = player.ammoType !== type;
  player.ammoType = type;
  document.getElementById('ammoBtn1').classList.toggle('active', type === 'round');
  document.getElementById('ammoBtn2').classList.toggle('active', type === 'chain');
  document.getElementById('ammoBtn3').classList.toggle('active', type === 'grape');

  if (changed) {
    const cStats = getPlayerEquippedCannonStats();
    const ammoObj = AMMO_TYPES[type] || AMMO_TYPES.round;
    const reloadTime = Math.round(player.reloadMax * cStats.avgReloadMult * (ammoObj.reloadScale || 1.0));
    for (let i = 0; i < player.portCannons.length; i++) player.portCannons[i] = reloadTime;
    for (let i = 0; i < player.stbdCannons.length; i++) player.stbdCannons[i] = reloadTime;
    player.portFireDelay = Math.max(player.portFireDelay || 0, 45);
    player.stbdFireDelay = Math.max(player.stbdFireDelay || 0, 45);
  }
};

window.cancelMakeshiftRepair = function(reasonKey = 'makeshift.cancelLog') {
  if (!window.player || !player.makeshiftRepairActive) return;
  player.makeshiftRepairActive = false;
  if (window.SoundFX) SoundFX.play('card');
  if (reasonKey && window.logEvent) logEvent(t(reasonKey));
  if (window.updateHUD) updateHUD();
};

window.canUseMakeshiftSeaRepair = function() {
  if (!window.player || player.inBoardingLock) return false;
  const capHull = player.maxHull * 0.25;
  const capSail = player.maxSail * 0.25;
  return (player.hull < capHull - 0.4) || (player.sail < capSail - 0.4) || ((player.brokenMasts || 0) > 0 && player.sail <= capSail + 0.5);
};

window.updateMakeshiftSeaRepair = function() {
  if (!window.player || !player.makeshiftRepairActive) return;
  if (player.inBoardingLock || (window.isAwayPartyActive && isAwayPartyActive()) || currentPort || currentVillage) {
    player.makeshiftRepairActive = false;
    updateHUD();
    return;
  }

  // Schiff liegt komplett beigedreht (bewegungsunfaehig waehrend der Not-Flickarbeit!)
  player.sailSetting = 0;
  player.sailStage = 0;
  player.rudder = 0;
  player.angularVel *= 0.75;
  player.speed *= 0.88;
  if (Math.abs(player.speed) < 0.02) player.speed = 0;

  const capHull = player.maxHull * 0.25;
  const capSail = player.maxSail * 0.25;
  const crewEff = Math.max(0.45, Math.min(1.25, (player.crew || 10) / Math.max(12, player.maxCrew * 0.55)));

  // Langsames, notduerftiges Kalfatern (~1.25% Max-HP pro Sekunde -> ca. 15 Sek. von kritisch auf 25%)
  const hullStep = (player.maxHull * 0.0125 / 60) * crewEff;
  const sailStep = (player.maxSail * 0.0145 / 60) * crewEff;

  let stillWorking = false;
  if (player.hull < capHull - 0.05) {
    player.hull = Math.min(capHull, player.hull + hullStep);
    stillWorking = true;
  }
  if (player.sail < capSail - 0.05) {
    player.sail = Math.min(capSail, player.sail + sailStep);
    stillWorking = true;
  }

  if (game.time % 45 === 0) {
    if (window.spawnWorldCombatText) {
      spawnWorldCombatText(player.x, player.y - 18, '+Notflicken', '#fde047', 11.5);
    }
    updateHUD();
  }

  if (!stillWorking) {
    if ((player.brokenMasts || 0) > 0) {
      player.brokenMasts = Math.max(0, player.brokenMasts - 1);
    }
    player.makeshiftRepairActive = false;
    if (window.SoundFX) SoundFX.play('coin');
    logEvent(t('makeshift.doneLog'));
    if (window.spawnWorldCombatText) {
      spawnWorldCombatText(player.x, player.y - 26, '25% REISEFÄHIG!', '#4ade80', 14);
    }
    updateHUD();
  }
};

window.useOfficerSkill = function(skill) {
  if (!game || isSimulationHalted()) return;
  if (skill === 'salvo' && hasOfficerRole('gunner') && player.skillCooldowns.salvo <= 0) {
    for (let i = 0; i < player.portCannons.length; i++) player.portCannons[i] = 0;
    for (let i = 0; i < player.stbdCannons.length; i++) player.stbdCannons[i] = 0;
    if (player.portCannonDamage) for (let i = 0; i < player.portCannonDamage.length; i++) player.portCannonDamage[i] = 0;
    if (player.stbdCannonDamage) for (let i = 0; i < player.stbdCannonDamage.length; i++) player.stbdCannonDamage[i] = 0;
    player.skillCooldowns.salvo = 1800;
    if (!player.combatMode && player.modeTransitionTimer <= 0) toggleCombatMode();
    SoundFX.play('sword');
  }

  if (skill === 'repair') {
    // 1) Laeuft gerade die langsame Behelfsreparatur? -> Sofort abbrechen!
    if (player.makeshiftRepairActive) {
      cancelMakeshiftRepair('makeshift.cancelLog');
      return;
    }

    // 2) Regulaere schnelle Offiziers-Not-Reparatur (wenn Zimmermann/Schiffbaumeister + Material + Cooldown bereit!)
    const hasRepairOff = hasOfficerRole('carpenter') || hasOfficerRole('shipwright');
    const canFixHull = player.hull < player.maxHull && (player.cargo.timber || 0) >= 1;
    const canFixSail = player.sail < player.maxSail && (player.cargo.canvas || 0) >= 1;

    if (hasRepairOff && player.skillCooldowns.repair <= 0 && (canFixHull || canFixSail)) {
      if (canFixHull) {
        const useT = Math.min(2, Math.floor(player.cargo.timber));
        player.cargo.timber = Math.round((player.cargo.timber - useT) * 10) / 10;
        player.hull = Math.min(player.maxHull, player.hull + player.maxHull * (0.22 * useT));
      }
      if (canFixSail) {
        player.cargo.canvas = Math.round((player.cargo.canvas - 1) * 10) / 10;
        player.sail = Math.min(player.maxSail, player.sail + player.maxSail * 0.45);
        if ((player.brokenMasts || 0) > 0) {
          player.brokenMasts = Math.max(0, player.brokenMasts - 1);
          spawnWorldCombatText(player.x, player.y - 26, t('tactics.mastRepaired'), '#4ade80', 13.5);
        }
      }
      player.onFire = 0; player.fireTimer = 0;
      player.ghostFire = Math.floor((player.ghostFire || 0) * 0.4);
      player.ghostFireTimer = player.ghostFire;
      player.skillCooldowns.repair = 1800;
      spawnWorldCombatText(player.x, player.y, '+HP', '#2ecc71', 15);
      updateHUD();
      return;
    }

    // 3) Notduerftige Behelfsreparatur (ohne Offizier & ohne Material, bis max. 25% Rumpf & Segel im Stillstand!)
    if (window.canUseMakeshiftSeaRepair && canUseMakeshiftSeaRepair()) {
      player.makeshiftRepairActive = true;
      player.sailSetting = 0;
      player.sailStage = 0;
      if (window.SoundFX) SoundFX.play('card');
      logEvent(t('makeshift.startLog'));
      updateHUD();
    }
  }
};

window.handleEscapeKeyCloseModals = function() {
  if (window.spyglassState && spyglassState.active) { toggleSpyglass(false); return true; }
  const igConf = document.getElementById('inGameConfirmOverlay1714');
  if (igConf && igConf.classList.contains('active')) {
    igConf.classList.remove('active');
    window._igConfirmPendingCb = null;
    if (window.syncSingleplayerPauseState) syncSingleplayerPauseState();
    return true;
  }
  const closeMap = [
    ['shipInvOverlay', 'toggleShipInventoryModal'],
    ['mpLobbyOverlay', 'closeMultiplayerLobby'],
    ['optionsOverlay', 'closeOptionsModal'],
    ['zilchOverlay', 'closeZilchModal'],
    ['logbookOverlay', 'toggleLogbookModal'],
    ['enclaveOverlay', 'closeEnclaveModal'],
    ['portOverlay', 'closePortModal'],
    ['villageOverlay', 'closeVillageModal'],
    ['talkOverlay', 'closeCaptainTalkModal'],
    ['exploreOverlay', 'closeLandExploration'],
    ['hideoutOverlay', 'closeHideoutModal'],
    ['captainOverlay', 'toggleCaptainModal'],
    ['mapOverlay', 'toggleWorldMap']
  ];
  for (const [id, fn] of closeMap) {
    const el = document.getElementById(id);
    if (el && el.classList.contains('active') && typeof window[fn] === 'function') {
      window[fn]();
      return true;
    }
  }
  if (document.getElementById('boardingOverlay').classList.contains('active') && window.boardingState && boardingState.mode !== 'mutiny') {
    executeBoardingTurn('retreat');
    return true;
  }
  return false;
};

window.addEventListener('keydown', e => {
  const tag = (e.target && e.target.tagName) ? e.target.tagName.toUpperCase() : '';
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
    if (e.key === 'Escape') e.target.blur();
    if (e.key === 'Enter' && e.target.id === 'proximityShoutInput') { e.preventDefault(); sendProximityShout(); }
    return;
  }

  const k = e.key.toLowerCase();
  keys[k] = true;

  if (e.key === 'Escape') {
    if (handleEscapeKeyCloseModals()) { e.preventDefault(); return; }
    if (game && !game.isGameOver && document.getElementById('mainMenuOverlay').classList.contains('hidden') && typeof window.openOptionsModal === 'function') {
      e.preventDefault();
      openOptionsModal();
      return;
    }
  }

  if (!game || game.isGameOver || !document.getElementById('mainMenuOverlay').classList.contains('hidden')) return;

  const zilchOv = document.getElementById('zilchOverlay');
  if (zilchOv && zilchOv.classList.contains('active') && window.handleKnobelnKeydown) {
    if (handleKnobelnKeydown(e)) { e.preventDefault(); return; }
  }

  if (k === 'i') { toggleShipInventoryModal(); return; }
  if (k === 'k') { toggleCaptainModal(); return; }
  if (k === 'm') { toggleWorldMap(); return; }
  if (k === 'l') { toggleLogbookModal(); return; }
  if (k === 'o' && !isAnyModalOverlayOpen()) { toggleCameraViewMode(); return; }

  if (isSimulationHalted()) return;

  if (e.key === 'Enter' && game.isMultiplayer && !isAnyModalOverlayOpen()) {
    const shoutIn = document.getElementById('proximityShoutInput');
    if (shoutIn) { e.preventDefault(); shoutIn.focus(); return; }
  }

  if (k === 'z' && !isAnyModalOverlayOpen()) { toggleSpyglass(); return; }
  if (k === '1') selectAmmo('round');
  if (k === '2') selectAmmo('chain');
  if (k === '3') selectAmmo('grape');
  if (k === '4') useOfficerSkill('salvo');
  if (k === '5') useOfficerSkill('repair');
  if (k === 'r') useSpecialEquipmentAction();
  if (k === 'c') toggleCombatMode();
  if (k === 'n') toggleFireCadence();
  if (k === 't') cycleFalseFlag();
  if (k === 'j' && !isAnyModalOverlayOpen() && window.triggerFleetSalute) { triggerFleetSalute(); return; }
  if (k === 'x') extinguishShipFire();
  if (k === '+') adjustZoom(0.16);
  if (k === '-') adjustZoom(-0.16);

  if (!isAnyModalOverlayOpen()) {
    if (window.isAwayPartyActive && isAwayPartyActive()) {
      if (k === 'f' || k === 'g') {
        if (currentVillage) openVillageModal();
        else if (currentBasePlot) openHideoutModal();
        else openLandExploration();
      }
      return;
    }

    if (k === 'f') {
      if (currentPort) openPortModal();
      else if (currentVillage) openVillageModal();
      else if (currentBasePlot) openHideoutModal();
      else if (window.nearWololoShrine && window.openWololoModal) openWololoModal();
      else if (window.nearGhostEnclave) openEnclaveModal();
    }
    if (k === 'h' && currentBasePlot) openHideoutModal();
    if (k === 'v' && currentSiegePort) startFortSiegeBoarding();
    if (k === 'b' && currentBoardTarget) startBoardingCombat();
    if (k === 'u' && currentTalkTarget) requestCaptainHail();
    if (k === 'g' && (currentExploreSite || window.nearHostilePortForSneak || window.nearAnyCoastForRowboat)) {
      openLandExploration();
    }

    if ((k === 'w' || k === 'arrowup') && !player.inBoardingLock) {
      if (player.makeshiftRepairActive) cancelMakeshiftRepair('makeshift.cancelLog');
      player.sailSetting = Math.min(3, player.sailSetting + 1);
      player.sailStage = player.sailSetting;
      if (window.updateHornigoldTutorialProgress) updateHornigoldTutorialProgress();
    }
    if ((k === 's' || k === 'arrowdown') && !player.inBoardingLock) {
      player.sailSetting = Math.max(0, player.sailSetting - 1);
      player.sailStage = player.sailSetting;
    }
  }
});

window.addEventListener('keyup', e => { keys[e.key.toLowerCase()] = false; });
canvas.addEventListener('mousemove', e => { mouse.x = e.clientX; mouse.y = e.clientY; });
canvas.addEventListener('mousedown', e => {
  if (e.button === 0) mouse.left = true;
  if (e.button === 2) {
    mouse.right = true;
    if (window.isAwayPartyActive && isAwayPartyActive() && !isAnyModalOverlayOpen() && window.screenToWorldSpyglass) {
      const wp = screenToWorldSpyglass(e.clientX, e.clientY, canvas);
      if (getCollidingLand(wp.x, wp.y, true)) {
        game.awayParty.moveTarget = { x: wp.x, y: wp.y };
      }
    }
  }
});
canvas.addEventListener('mouseup', e => {
  if (e.button === 0) mouse.left = false;
  if (e.button === 2) mouse.right = false;
});

window.angleDiff = function(target, current) {
  let d = target - current;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
};

function getWindMultiplier(shipAngle, hasNavigator = false, ghostSailLvl = 0, clsKey = null, isPlayerVessel = false) {
  const diff = Math.abs(angleDiff(shipAngle, wind.angle));
  const tpl = clsKey && typeof SHIP_CLASSES !== 'undefined' ? SHIP_CLASSES[clsKey] : null;
  const rigUpwind = (tpl && tpl.upwindBonus) ? tpl.upwindBonus : 0;
  const keystoneUpwind = (isPlayerVessel && (hasCaptainPerk('perk_storm_navigator') || (window.hasActiveKeystoneKeyword && hasActiveKeystoneKeyword('wind')))) ? 0.12 : 0;
  const beamBonus = Math.sin(diff) * 0.35;
  const minHeadwind = Math.max(0.22, Math.min(0.86, (hasNavigator ? 0.52 : 0.34) + ghostSailLvl * 0.10 + rigUpwind + keystoneUpwind));
  const headwindPenalty = ((1 + Math.cos(diff)) / 2) * (1.0 - minHeadwind);
  return (minHeadwind + headwindPenalty + beamBonus) * (0.75 + wind.speed * 0.25);
}

// ============================================================================
// KANONENFEUER MIT MAßSTABSGETREUEN KUGELN, DISPERSION & KALIBER-REICHWEITE
// ============================================================================
window.fireShipCannonOrBroadside = function(ship, side, isPlayerControlled, forceBroadside = false) {
  if (isShipProtectedByBoarding(ship)) return false;
  if (!ship.combatMode || ship.cannonExtendPct < 0.75) return false;
  if (ship === player && player.modeTransitionTimer > 0) return false;

  const isPlayerShip = ship === player;
  const cStats = isPlayerShip ? getPlayerEquippedCannonStats() : null;

  let sideCap = ship.cannonsPerSide;
  if (isPlayerShip) {
    const totalManned = cStats.mannedCount;
    sideCap = side === -1 ? Math.ceil(totalManned / 2) : Math.floor(totalManned / 2);
    sideCap = Math.min(ship.cannonsPerSide, sideCap);
  } else {
    sideCap = getShipMannedCannonsPerSide(ship, false);
  }
  if (sideCap <= 0) return false;

  while (ship.portCannons.length < ship.cannonsPerSide) ship.portCannons.push(0);
  while (ship.stbdCannons.length < ship.cannonsPerSide) ship.stbdCannons.push(0);

  const ammo = AMMO_TYPES[ship.ammoType || 'round'] || AMMO_TYPES.round;
  const isGrapeShot = ammo.id === 'grape';
  const arr = side === -1 ? ship.portCannons : ship.stbdCannons;
  const dmgArr = side === -1 ? (ship.portCannonDamage || []) : (ship.stbdCannonDamage || []);
  const isBroadside = forceBroadside || isGrapeShot || (isPlayerShip && player.fireCadence === 'broadside');

  const indicesToFire = [];
  if (isBroadside) {
    for (let i = 0; i < sideCap; i++) {
      if ((arr[i] || 0) <= 0 && (dmgArr[i] || 0) <= 0) indicesToFire.push(i);
    }
    const minReqVolley = isGrapeShot ? Math.max(1, Math.ceil(sideCap * 0.5)) : 1;
    if (indicesToFire.length < minReqVolley) return false;
  } else {
    const startIdx = (side === -1 ? (ship.nextPortIndex || 0) : (ship.nextStbdIndex || 0)) % sideCap;
    for (let offset = 0; offset < sideCap; offset++) {
      const idx = (startIdx + offset) % sideCap;
      if ((arr[idx] || 0) <= 0 && (dmgArr[idx] || 0) <= 0) {
        indicesToFire.push(idx);
        if (side === -1) ship.nextPortIndex = (idx + 1) % sideCap;
        else ship.nextStbdIndex = (idx + 1) % sideCap;
        break;
      }
    }
    if (indicesToFire.length === 0) return false;
  }

  const ammoReloadMult = ammo.reloadScale || 1.0;
  // Längere, wuchtige Einzel-Nachladezeit pro Geschützrohr (~6 bis 8.5 Sek.), während geladene Nachbarrohre im Stakkato feuern!
  const baseReloadTicks = Math.max(330, ship.reloadMax || 375);
  const effectiveReload = isPlayerShip
    ? Math.max(240, Math.round(baseReloadTicks * cStats.avgReloadMult * ammoReloadMult))
    : Math.max(250, Math.round(baseReloadTicks * ammoReloadMult));
  indicesToFire.forEach(idx => {
    const crewJitter = 0.88 + Math.random() * 0.24;
    arr[idx] = Math.max(180, Math.round(effectiveReload * crewJitter));
  });
  if (isGrapeShot) {
    for (let i = 0; i < sideCap; i++) arr[i] = Math.max(arr[i] || 0, Math.round(effectiveReload * (0.84 + Math.random() * 0.16)));
    if (side === -1) ship.portFireDelay = Math.max(ship.portFireDelay || 0, 180);
    else ship.stbdFireDelay = Math.max(ship.stbdFireDelay || 0, 180);
  }

  const isGhostVolley = !!(ship.isGhost || (isPlayerShip && cStats.hasGhostCannons));
  const ghostFireChance = ship.isGhost ? 0.35 : (isPlayerShip ? (cStats.ghostFireChance || 0) : 0);

  if (isPlayerShip) {
    SoundFX.play(isGhostVolley ? 'ghost_cannon' : (isBroadside && indicesToFire.length >= 2 ? 'broadside' : 'cannon'));
    triggerWorldScreenShake(isBroadside && indicesToFire.length >= 2 ? Math.min(8.5, 2.6 + indicesToFire.length * 0.85) : 2.0);
    if (player.falseFlag) {
      player.falseFlag = null; player.disguiseFaction = null;
      document.getElementById('flagTitle').textContent = t('ownFlag');
      document.getElementById('flagSub').textContent = '!';
    }
  } else if (isPlayerControlled && Math.hypot(ship.x - player.x, ship.y - player.y) < 1100) {
    SoundFX.play('cannon');
  }

  const usableLength = ship.length * 0.60;
  const normalAngle = ship.angle + side * (Math.PI / 2);
  const forwardX = Math.cos(ship.angle), forwardY = Math.sin(ship.angle);
  const sideX = Math.cos(normalAngle), sideY = Math.sin(normalAngle);

  const pellets = ammo.pellets;
  const mods = isPlayerShip ? getOfficerModifiers() : { damageMult: 0, rangeMult: 0 };
  const rawBaseDmg = isPlayerShip ? cStats.avgDamage : (ship.baseDamage || ship.dmg || 14);
  const upgradeDmgBonus = isPlayerShip ? (((player.upgrades && player.upgrades.damage) || 0) * 0.03) : 0;
  const perkRangeBonus = (isPlayerShip && hasCaptainPerk('perk_broadsides')) ? 0.06 : 0;
  const dmgMultiplier = Math.max(0.5, 1.0 + (mods.damageMult || 0) + upgradeDmgBonus);

  // Kaliberabhängige, reduzierte Reichweite & maßstabsgetreu kleiner Kugelradius!
  const caliberMult = window.getShipCaliberRangeMult ? getShipCaliberRangeMult(ship) : 0.90;
  const rangeMult = isGrapeShot
    ? (0.84 + caliberMult * 0.16)
    : (caliberMult * (isPlayerShip ? (player.rangeBonus || 1.0) * (1.0 + (mods.rangeMult || 0) + perkRangeBonus) : 0.94));

  const visualRadius = isGrapeShot ? 0.95 : (caliberMult >= 1.24 ? 1.80 : (caliberMult >= 1.05 ? 1.55 : 1.32));
  const hitRadius    = isGrapeShot ? 2.80 : (caliberMult >= 1.12 ? 4.30 : 3.70);

  const gunnerPrecision = (isPlayerShip && hasOfficerRole('gunner')) ? 0.78 : 1.0;
  const broadsideJitter = (isBroadside && indicesToFire.length >= 2) ? 1.16 : 1.0;
  const fogJitter = 1.0 + ((game.fogIntensity || 0) * 0.22);
  const baseDispersion = (ammo.spread || 0.055) * gunnerPrecision * broadsideJitter * fogJitter;

  if (isPlayerControlled && window.game) {
    game.stats = game.stats || {};
    game.stats.cannonballsFired = (game.stats.cannonballsFired || 0) + indicesToFire.length;
  }
  // Bei großen Breitseiten (z. B. 10–14 Rohre auf Galeone/Linienschiff) max. 5 versetzte Pulverwolken erzeugen -> kein klobiger Rauchblock!
  const smokeStride = indicesToFire.length > 5 ? Math.ceil(indicesToFire.length / 5) : 1;
  let volleySeq = 0;
  for (const chosenIndex of indicesToFire) {
    const tPos = ship.cannonsPerSide === 1 ? 0 : (chosenIndex / (ship.cannonsPerSide - 1)) - 0.5;
    const spawnX = ship.x + forwardX * (tPos * usableLength) + sideX * (ship.width * 0.56);
    const spawnY = ship.y + forwardY * (tPos * usableLength) + sideY * (ship.width * 0.56);
    const baseFan = tPos * 0.06;
    if (window.spawnCannonSmokePuff && (volleySeq % smokeStride === 0)) {
      spawnCannonSmokePuff(spawnX, spawnY, normalAngle + baseFan, isGhostVolley ? 'ghost' : 'shot', isBroadside ? 1.02 : 0.90);
    }
    volleySeq++;

    for (let p = 0; p < pellets; p++) {
      const bellRand = (Math.random() + Math.random() - 1.0);
      const pelletAngleOffset = pellets === 1
        ? bellRand * (baseDispersion * 1.15)
        : ((p / (pellets - 1)) - 0.5) * ammo.spread + bellRand * 0.055;
      const fireAngle = normalAngle + baseFan + pelletAngleOffset;

      const bSpeed = ammo.speed * (0.93 + Math.random() * 0.14);
      const finalLife = Math.max(18, Math.round(ammo.life * rangeMult * (0.91 + Math.random() * 0.18)));
      const shotDmgRoll = 0.82 + Math.random() * 0.36;

      bullets.push({
        x: spawnX, y: spawnY,
        vx: Math.cos(fireAngle) * bSpeed + forwardX * (ship.speed * 0.25),
        vy: Math.sin(fireAngle) * bSpeed + forwardY * (ship.speed * 0.25),
        owner: ship, ownerFaction: isPlayerControlled ? 'player' : ship.faction,
        isBroadsideShot: isBroadside && indicesToFire.length >= 2,
        isGhostShot: isGhostVolley, ghostFireChance,
        ammoType: ammo.id,
        damage: ((rawBaseDmg * dmgMultiplier * shotDmgRoll) / (pellets > 1 ? 2.4 : 1)),
        hullMult: ammo.hullMult, sailMult: ammo.sailMult, crewMult: ammo.crewMult,
        radius: visualRadius,
        hitRadius,
        isHeavyCaliber: caliberMult >= 1.20,
        spin: Math.random() * Math.PI * 2,
        life: finalLife,
        maxLife: finalLife
      });
    }

    // Alte kreisrunde Rauch-Blobs entfernt -> unser 4-Phasen-Sprite-Rauch (spawnCannonSmokePuff) übernimmt sauber!
  }
  return true;
};

function hitRotatedShip(bx, by, bHitRadius, ship, hitboxScale = 0.88) {
  const dx = bx - ship.x, dy = by - ship.y;
  const cos = Math.cos(-ship.angle), sin = Math.sin(-ship.angle);
  return Math.abs(dx * cos - dy * sin) <= (ship.length * 0.5) * hitboxScale + bHitRadius &&
         Math.abs(dx * sin + dy * cos) <= (ship.width * 0.5) * hitboxScale + bHitRadius;
}

function applyProjectileDamage(target, proj) {
  if (isShipProtectedByBoarding(target)) return;
  const isPlayerTarget = target === player;
  const mods = isPlayerTarget ? getOfficerModifiers() : { crewLossReduction: 0 };
  const surgeonFactor = Math.max(0.25, 1.0 - (mods.crewLossReduction || 0));

  let focusMult = 1.0;
  if (isPlayerTarget && proj.owner && proj.owner !== player) {
    player.recentAttackers = (player.recentAttackers || []).filter(a => (game.time - a.tick) <= 120);
    const existing = player.recentAttackers.find(a => a.ref === proj.owner);
    if (existing) existing.tick = game.time;
    else player.recentAttackers.push({ ref: proj.owner, tick: game.time });
    const numAtk = player.recentAttackers.length;
    if (numAtk === 2) focusMult = 0.75;
    else if (numAtk >= 3) focusMult = 0.55;
  }

  const impactVariance = 0.90 + Math.random() * 0.20;

  // v0.7.12 LAENGSBESTREICHUNG (RAKING FIRE): Schusslinie spitz entlang der Laengsachse (< 28 Grad durch Bug oder Heck)!
  const shotAng = Math.atan2(proj.vy || 0, proj.vx || 1);
  const sternAlign = Math.abs(angleDiff(shotAng, target.angle));
  const bowAlign   = Math.abs(angleDiff(shotAng, target.angle + Math.PI));
  const isSternRake = proj.ammoType !== 'grape' && sternAlign < 0.47;
  const isBowRake   = !isSternRake && proj.ammoType !== 'grape' && bowAlign < 0.45;
  const isRakingHit = isSternRake || isBowRake;

  const rakeHullMult = isSternRake ? 1.34 : (isBowRake ? 1.24 : 1.0);
  const rakeCrewMult = isRakingHit ? 1.65 : 1.0;

  const hullDmg = proj.damage * proj.hullMult * rakeHullMult * focusMult * impactVariance;
  const sailDmg = proj.damage * proj.sailMult * focusMult * impactVariance;
  const crewDmg = (proj.damage * proj.crewMult) * 0.25 * rakeCrewMult * surgeonFactor * focusMult * impactVariance;

  target.hull = Math.max(0, target.hull - hullDmg);
  target.sail = Math.max(8, target.sail - sailDmg);
  target.crew = Math.max(2, target.crew - crewDmg);

  // Heck-Laengsbestreichung beschaedigt Ruderpinne & Fingerlinge -> kurzer Ruderklemmer!
  if (isSternRake && hullDmg >= 6 && (target.rudderJamTimer || 0) <= 0 && Math.random() < 0.55) {
    target.rudderJamTimer = 195;
    if (proj.ownerFaction === 'player' || isPlayerTarget) {
      spawnWorldCombatText(target.x, target.y - 28, t('tactics.rudderJammed'), '#f97316', 13.5);
    }
  }

  // v0.7.12 ECHTER KETTENKUGEL-MASTBRUCH (gekoppelt an niedrige Segel-HP nach Kettenkugel-Beschuss!)
  if (proj.ammoType === 'chain' && sailDmg >= 4) {
    const sailPctNow = target.sail / Math.max(1, target.maxSail || 200);
    const maxMastsOnTarget = (target.cannonsPerSide || 3) >= 8 ? 3 : ((target.cannonsPerSide || 3) >= 4 ? 2 : 1);
    const curBroken = target.brokenMasts || 0;
    const shredderBoost = (proj.owner === player && (hasCaptainPerk('perk_chain_shredder') || (window.hasActiveKeystoneKeyword && hasActiveKeystoneKeyword('chain')))) ? 0.16 : 0;
    const dismastChance = sailPctNow < 0.32 ? (0.28 + shredderBoost + (0.32 - sailPctNow) * 0.85) : 0;
    if (curBroken < Math.max(1, maxMastsOnTarget - 1) && dismastChance > 0 && Math.random() < dismastChance) {
      target.brokenMasts = curBroken + 1;
      target.speed *= 0.55;
      target.morale = Math.max(8, (target.morale || 75) - 10);
      SoundFX.play('splinter');
      if (proj.ownerFaction === 'player' || isPlayerTarget) {
        triggerWorldScreenShake(6.5);
        spawnWorldCombatText(target.x, target.y - 32, t('tactics.mastSnapped'), '#38bdf8', 15.5);
      }
    }
  }
  if (window.spawnCannonSmokePuff && hullDmg >= 3) {
    const impAng = Math.atan2(proj.vy || 0, proj.vx || 1);
    spawnCannonSmokePuff(proj.x, proj.y, impAng, proj.isGhostShot ? 'ghost' : 'impact', Math.min(1.35, 0.72 + hullDmg * 0.02));
  }

  if (isPlayerTarget) {
    if (player.makeshiftRepairActive && hullDmg >= 3) {
      cancelMakeshiftRepair('makeshift.hitInterruptLog');
    }
    if (game.activePassenger && hullDmg >= 5) game.activePassenger.tookDamage = true;
    triggerWorldScreenShake(Math.min(9.5, 2.2 + hullDmg * 0.16));
    SoundFX.play(hullDmg > 16 ? 'splinter' : 'hit');
  }

  if (proj.ownerFaction === 'player' || isPlayerTarget) {
    if (isSternRake && hullDmg >= 3) spawnWorldCombatText(proj.x, proj.y - 8, t('tactics.sternRake', { dmg: Math.round(hullDmg) }), '#fb923c', 15);
    else if (isBowRake && hullDmg >= 3) spawnWorldCombatText(proj.x, proj.y - 8, t('tactics.bowRake', { dmg: Math.round(hullDmg) }), '#facc15', 14.5);
    else if (proj.ammoType === 'chain' && sailDmg >= 5) spawnWorldCombatText(proj.x, proj.y, `-${Math.round(sailDmg)}`, '#74b9ff', 13);
    else if (proj.ammoType === 'grape' && crewDmg >= 0.8) spawnWorldCombatText(proj.x, proj.y, `-${Math.max(1, Math.round(crewDmg))}`, '#f87171', 13);
    else if (hullDmg >= 2.5) spawnWorldCombatText(proj.x, proj.y, `-${Math.round(hullDmg)}`, isPlayerTarget ? '#ff7675' : (proj.isGhostShot ? '#6ee7b7' : '#fde047'), isPlayerTarget ? 15 : 13.5);
  }

  if (proj.owner === player && !isPlayerTarget && ships.includes(target)) game.playerFocusTarget = target;
  if (proj.owner && proj.owner.ghostAbility === 'soul_drain') {
    proj.owner.hull = Math.min(proj.owner.maxHull, proj.owner.hull + hullDmg * 0.18);
    target.morale = Math.max(10, (target.morale || 80) - 1.8);
  }

  if (proj.ammoType === 'round' && Math.random() < (isRakingHit ? 0.58 : 0.20) && target.cannonsPerSide > 0) {
    target.portCannonDamage = target.portCannonDamage || initCannonsArray(target.cannonsPerSide);
    target.stbdCannonDamage = target.stbdCannonDamage || initCannonsArray(target.cannonsPerSide);
    const localY = (proj.x - target.x) * Math.sin(-target.angle) + (proj.y - target.y) * Math.cos(-target.angle);
    const dmgArr = localY < 0 ? target.portCannonDamage : target.stbdCannonDamage;
    const cIdx = Math.floor(Math.random() * target.cannonsPerSide);
    if ((dmgArr[cIdx] || 0) <= 0) dmgArr[cIdx] = (7 + Math.floor(Math.random() * 9)) * 60;
  }

  if (proj.isBroadsideShot) target.morale = Math.max(10, (target.morale || 80) - (hasCaptainPerk('perk_broadsides') ? 3.5 : 2.4));

  if (proj.ghostFireChance && Math.random() < proj.ghostFireChance) {
    target.ghostFire = Math.min(900, Math.max(target.ghostFire || 0, 420) + 120);
    target.ghostFireTimer = target.ghostFire;
  } else {
    const keystoneFire = (proj.owner === player && proj.isBroadsideShot && (hasCaptainPerk('perk_grand_commodore') || (window.hasActiveKeystoneKeyword && hasActiveKeystoneKeyword('hellfire')))) ? 0.20 : 0;
    const rumAlchemyBonus = (proj.owner === player && hasCaptainPerk('perk_rum_alchemy')) ? 0.11 : 0;
    const broadsideBonus  = proj.isBroadsideShot ? 0.045 : 0;
    const heavyShotBonus  = (hullDmg >= 18 || proj.isHeavyCaliber) ? 0.05 : 0;
    const baseFireChance  = proj.ammoType === 'round' ? 0.115 : (proj.ammoType === 'chain' ? 0.035 : 0.02);
    const fireChance = Math.min(0.55, baseFireChance + rumAlchemyBonus + broadsideBonus + heavyShotBonus + keystoneFire);
    if (Math.random() < fireChance) {
      igniteOrEscalateShipFire(target, (target.onFire || 0) > 0 ? 155 : (210 + Math.round(hullDmg * 2.5)));
      if (proj.ownerFaction === 'player' || isPlayerTarget) {
        spawnWorldCombatText(target.x, target.y - 16, getShipFireStage(target) >= 2 ? 'DECKBRAND!' : 'FEUER!', '#fb923c', 13.5);
      }
    }
  }

  if (proj.ownerFaction === 'player' && !isPlayerTarget) {
    SoundFX.play(hullDmg > 16 ? 'splinter' : 'hit');
    if (target.surrenderAccepted && !(player.fleet || []).includes(target)) {
      // Spieler bricht den freien Abzug durch erneuten Beschuss!
      target.surrenderAccepted = false;
    }
    if (!target.provokedByPlayer && !(player.fleet || []).includes(target)) {
      const wasFriendly = !areShipsHostile(target, player);
      target.provokedByPlayer = true;
      if (!target.isGhost && game.rep[target.faction] !== undefined) {
        game.rep[target.faction] = Math.max(-100, game.rep[target.faction] - (wasFriendly ? 12 : 6));
        if (wasFriendly) changePlayerReputation(-6);
      }
      updateHUD();
    }
  }

  for (let k = 0; k < 5; k++) {
    particles.push({
      x: proj.x, y: proj.y, vx: (Math.random() - 0.5) * 4.5, vy: (Math.random() - 0.5) * 4.5,
      life: 16 + Math.random() * 10, maxLife: 26, size: k < 2 ? 2.8 : 2.0,
      color: proj.isGhostShot ? '#34d399' : (k < 2 ? '#f59e0b' : '#92400e'), isGlow: k < 2
    });
  }
  if (isPlayerTarget) updateHUD();
}

// ============================================================================
// SELTENER SEENEBEL IN 3 INTENSITÄTEN (VOR ALLEM NACHTS)
// ============================================================================
function updateRareSeaFog() {
  if (!game) return;
  if (game.isMultiplayer && game.mpMode === 'deathmatch') {
    game.fogIntensity = 0; game.targetFogIntensity = 0; return;
  }
  if (game.fogTimer === undefined) game.fogTimer = 1100;
  game.fogTimer--;

  const night = isNightTime();
  if (!night && (game.targetFogIntensity || 0) > 0.45 && game.fogTimer > 420) {
    game.fogTimer = 420;
  }

  if (game.fogTimer <= 0) {
    if ((game.targetFogIntensity || 0) > 0.05) {
      game.targetFogIntensity = 0;
      game.fogTier = 0;
      game.fogTimer = 2600 + Math.floor(Math.random() * 2600);
      if ((game.fogIntensity || 0) > 0.18) logEvent('Der Seenebel reißt auf – die Sicht wird wieder klar.');
    } else {
      const fogChance = night ? 0.18 : 0.035;
      if (Math.random() < fogChance) {
        const roll = Math.random();
        if (roll < 0.50) {
          game.fogTier = 1; game.targetFogIntensity = 0.26 + Math.random() * 0.08;
          logEvent('Leichter Küstendunst zieht über die Wellen.');
        } else if (roll < 0.85) {
          game.fogTier = 2; game.targetFogIntensity = 0.54 + Math.random() * 0.10;
          logEvent('Dichter Seenebel legt sich auf das Meer – Sichtweite reduziert!');
        } else {
          game.fogTier = 3; game.targetFogIntensity = 0.82 + Math.random() * 0.10;
          logEvent('Eine gespenstisch dichte Nebelwand verschluckt den Horizont!');
        }
        game.fogTimer = 1500 + Math.floor(Math.random() * 1500);
      } else {
        game.fogTimer = 1300 + Math.floor(Math.random() * 1400);
      }
    }
  }

  const curFog = game.fogIntensity || 0;
  const tgtFog = game.targetFogIntensity || 0;
  game.fogIntensity = curFog + (tgtFog - curFog) * 0.0035;
  if (game.fogIntensity < 0.004 && tgtFog === 0) game.fogIntensity = 0;
}

// ============================================================================
// SCHIFFSPHYSIK, GEBÄUDE-KOLLISION & BEGLEITSCHIFF-AUSWEICH-KI
// ============================================================================
function updateShipPhysics(ship, isPlayer) {
  const wb = getActiveWorldBounds();
  if (ship.boardingInvulnTimer && ship.boardingInvulnTimer > 0) ship.boardingInvulnTimer--;
  if (ship.saluteCheerTimer && ship.saluteCheerTimer > 0) ship.saluteCheerTimer--;
  if (ship.inBoardingLock) { ship.speed *= 0.65; ship.angularVel = 0; return; }

  ship.cannonExtendPct += ((ship.combatMode ? 1.0 : 0.0) - ship.cannonExtendPct) * 0.10;

  if (isPlayer && (ship.bucketCooldown || 0) > 0) ship.bucketCooldown--;

  const fireStage = getShipFireStage(ship);
  const minFireHull = isPlayer ? 1 : 0;
  if (ship.onFire > 0) {
    // Unbekämpftes Feuer breitet sich durch Wind & trockenes Teerwerk immer stärker aus!
    const windFeed = 0.52 + ((window.wind && wind.speed) || 1.0) * 0.34;
    if (isPlayer) {
      ship.onFire = Math.min(1200, ship.onFire + windFeed);
    } else {
      // KI-Besatzungen bilden aktiv eine Eimerkette und löschen Brände zuverlässig (solange genug Crew lebt)!
      const crewRatio = Math.max(0.22, Math.min(1.15, (ship.crew || 10) / Math.max(12, ship.maxCrew || 30)));
      const underHeavyAttack = ship.combatMode && ship.hull < ship.maxHull * 0.45;
      const continuousDouse = (fireStage >= 3 ? 1.45 : (underHeavyAttack ? 1.85 : 2.55)) * crewRatio;
      ship.onFire = Math.max(0, Math.min(1200, ship.onFire + windFeed * 0.72 - continuousDouse));
      ship.aiBucketCd = (ship.aiBucketCd || 95) - 1;
      if (ship.aiBucketCd <= 0 && ship.onFire > 0 && (ship.crew || 0) >= 6) {
        ship.aiBucketCd = 95 + Math.floor(Math.random() * 45);
        const splashDouse = Math.round((135 + Math.random() * 75) * crewRatio);
        ship.onFire = Math.max(0, ship.onFire - splashDouse);
        if (window.spawnWaterSplash && Math.hypot(ship.x - player.x, ship.y - player.y) < 1100) {
          spawnWaterSplash(ship.x, ship.y, 0.55, 'small');
        }
        if (ship.onFire <= 0 && Math.hypot(ship.x - player.x, ship.y - player.y) < 950 && window.spawnWorldCombatText) {
          spawnWorldCombatText(ship.x, ship.y - 18, 'Feuer gelöscht!', '#38bdf8', 11.5);
        }
      }
    }
    ship.fireTimer = Math.ceil(ship.onFire);

    if (game.time % 20 === 0 && ship.onFire > 0) {
      const stg = getShipFireStage(ship);
      const hullTick = stg === 1 ? 1.8 : (stg === 2 ? 4.2 : 8.4);
      const sailTick = stg === 1 ? 1.2 : (stg === 2 ? 4.6 : 8.8);
      const crewTick = stg === 1 ? 0.06 : (stg === 2 ? 0.22 : 0.52);

      ship.hull = Math.max(minFireHull, ship.hull - hullTick);
      ship.sail = Math.max(10, ship.sail - sailTick);
      ship.crew = Math.max(2, ship.crew - crewTick);

      // Aufsteigender Rauch & Funkenflug passend zur Brandstufe
      const numSmoke = stg;
      for (let sm = 0; sm < numSmoke; sm++) {
        particles.push({
          x: ship.x + (Math.random() - 0.5) * (ship.length * 0.45),
          y: ship.y + (Math.random() - 0.5) * (ship.width * 0.5),
          vx: Math.cos(wind.angle) * (0.45 + stg * 0.22) + (Math.random() - 0.5) * 0.8,
          vy: Math.sin(wind.angle) * (0.45 + stg * 0.22) - (0.9 + stg * 0.35),
          life: 28 + stg * 12, maxLife: 40 + stg * 12,
          size: 3.2 + stg * 1.6, grow: 0.14,
          color: stg >= 3 && sm === 0 ? 'rgba(24, 24, 27, 0.72)' : (sm % 2 === 0 ? 'rgba(51, 65, 85, 0.55)' : '#f97316'),
          isGlow: sm % 2 !== 0
        });
      }

      // Stufe 3 Großbrand + schwer beschädigter Rumpf (<24% HP) -> Gefahr einer Pulverkammer-Explosion!
      if (stg >= 3 && ship.hull > 0 && (ship.hull / Math.max(1, ship.maxHull)) < 0.24) {
        const magRisk = isPlayer ? 0.08 : 0.14;
        if (Math.random() < magRisk) {
          triggerPowderMagazineExplosion(ship, isPlayer);
          return;
        }
      }
      if (isPlayer) updateHUD();
    }
  } else {
    ship.fireTimer = 0;
  }

  if (ship.ghostFire > 0) {
    const gfDecay = (!isPlayer && (ship.crew || 0) >= 8) ? 2.4 : 1.0;
    ship.ghostFire = Math.max(0, ship.ghostFire - gfDecay);
    ship.ghostFireTimer = Math.ceil(ship.ghostFire);
    if (game.time % 18 === 0) {
      ship.hull = Math.max(minFireHull, ship.hull - 3.4); ship.sail = Math.max(10, ship.sail - 2.8); ship.crew = Math.max(2, ship.crew - 0.22);
      particles.push({ x: ship.x + (Math.random() - 0.5) * 20, y: ship.y + (Math.random() - 0.5) * 20, vx: (Math.random() - 0.5) * 1.5, vy: -1.5, life: 26, maxLife: 26, size: 4.8, color: '#10b981', isGlow: true });
      if (isPlayer) updateHUD();
    }
  } else ship.ghostFireTimer = 0;

  const sailHealthRatio = Math.max(0.15, ship.sail / ship.maxSail);
  const alloc = isPlayer && window.getLiveCrewAllocation
    ? getLiveCrewAllocation()
    : { sailCrewFactor: Math.max(0.25, ship.crew / ship.maxCrew), gunCrewFactor: Math.max(0.25, ship.crew / ship.maxCrew) };
  const mods = isPlayer ? getOfficerModifiers() : {};
  const hasNav = isPlayer && hasOfficerRole('navigator');
  const ghostSailLvl = isPlayer ? ((player.upgrades && player.upgrades.ghost_sails) || 0) : (ship.isGhost ? 2 : 0);

  ship.sailStage = isPlayer ? ship.sailSetting : (ship.speed > 0.14 ? (ship.isFleeing ? 3 : 2) : 0);

  if ((ship.rudderJamTimer || 0) > 0) ship.rudderJamTimer--;
  const brokenMastPenalty = (ship.brokenMasts || 0) > 0 ? Math.max(0.38, 1.0 - (ship.brokenMasts * 0.28)) : 1.0;
  const windMult = getWindMultiplier(ship.angle, hasNav, ghostSailLvl, ship.clsKey, isPlayer) * brokenMastPenalty;
  const sailStageMult = isPlayer ? (ship.sailSetting / 3) : 0.85;
  const officerSpeedMult = Math.max(0.6, 1.0 + (mods.speedMult || 0));
  const travelModeBonus = ship.combatMode ? 1.0 : 1.18;
  const sprintMult = (isPlayer && player.speedBoostTimer > 0) ? 1.40 : ((!isPlayer && ship.isFleeing) ? 1.14 : 1.0);
  const moraleSpeedFactor = 0.75 + 0.25 * ((ship.morale || 80) / 100);
  const cargoWeightFactor = isPlayer ? getCargoWeightFactor() : 0.92;
  const groundedPenalty = (ship.groundedTimer && ship.groundedTimer > 0) ? 0.25 : 1.0;

  const targetSpeed = ship.baseMaxSpeed * officerSpeedMult * travelModeBonus * sprintMult * moraleSpeedFactor * cargoWeightFactor * groundedPenalty * sailStageMult * sailHealthRatio * alloc.sailCrewFactor * windMult;
  ship.speed += (targetSpeed - ship.speed) * 0.015;

  const speedTurnFactor = Math.min(1.05, Math.max(0.18, ship.speed / (ship.baseMaxSpeed * 0.55)));
  const peglegPenalty = (isPlayer && hasCaptainPerk('perk_pegleg_stash')) ? -0.02 : 0;
  const officerTurnMult = Math.max(0.5, Math.min(1.30, 1.0 + (mods.turnMult || 0) + peglegPenalty));
  const rudderJamFactor = (ship.rudderJamTimer || 0) > 0 ? 0.22 : 1.0;
  const maxTurn = Math.min(0.0175, ship.baseTurnRate * officerTurnMult * speedTurnFactor * (0.55 + 0.45 * alloc.sailCrewFactor)) * rudderJamFactor;

  if (isPlayer) {
    let rudderInput = 0;
    if (!isAnyModalOverlayOpen() && !ship.makeshiftRepairActive) {
      if (keys['a'] || keys['arrowleft']) rudderInput -= 1;
      if (keys['d'] || keys['arrowright']) rudderInput += 1;
    }
    ship.rudder += (rudderInput - ship.rudder) * 0.065;
    ship.angularVel += (ship.rudder * maxTurn - ship.angularVel) * 0.075;
    ship.angle += ship.angularVel;
  }

  if (ship.groundedTimer && ship.groundedTimer > 0) ship.groundedTimer--;

  const curVec = getOceanCurrentVectorAt(ship.x, ship.y);
  const curBoost = isPlayer ? (1.0 + (mods.currentBoost || 0)) : 1.0;
  const fullHalt = isPlayer && ship.makeshiftRepairActive;
  const moveVx = fullHalt ? 0 : (Math.cos(ship.angle) * ship.speed + (ship.sailSetting === 0 && isPlayer ? 0 : curVec.vx * curBoost));
  const moveVy = fullHalt ? 0 : (Math.sin(ship.angle) * ship.speed + (ship.sailSetting === 0 && isPlayer ? 0 : curVec.vy * curBoost));

  const bowX = ship.x + Math.cos(ship.angle) * (ship.length * 0.65 + 22);
  const bowY = ship.y + Math.sin(ship.angle) * (ship.length * 0.65 + 22);
  const nextX = ship.x + moveVx;
  const nextY = ship.y + moveVy;

  const pilotReduction = isPlayer ? Math.min(0.85, (mods.reefDamageReduction || 0) + (hasCaptainPerk('perk_iron_keel') ? 0.45 : 0)) : 0;

  const reefHit = getCollidingCoralReef(nextX, nextY) || getCollidingCoralReef(bowX, bowY);
  if (reefHit && !ship.isGhost && ship.ghostAbility !== 'soul_drain') {
    ship.speed *= 0.55;
    if (game.time % 32 === 0 && ship.speed > 0.35) {
      const reefDmg = Math.max(3, Math.round(14 * (1 - pilotReduction)));
      ship.hull = Math.max(8, ship.hull - reefDmg);
      ship.groundedTimer = 55;
      if (isPlayer) {
        game.stats = game.stats || {};
        game.stats.reefHits = (game.stats.reefHits || 0) + 1;
        SoundFX.play('splinter'); triggerWorldScreenShake(5.0);
        spawnWorldCombatText(player.x, player.y, `-${reefDmg}`, '#ef4444', 14);
        updateHUD();
      }
    }
  }

  const shoalLand = getShoalLand(nextX, nextY) || getShoalLand(bowX, bowY);
  if (shoalLand && ship.speed > 0.65 && !ship.isGhost && (!isPlayer || !hasCaptainPerk('perk_klabautermann_tea'))) {
    ship.speed *= 0.72;
    if (game.time % 45 === 0) {
      const groundDmg = Math.max(2, Math.round(ship.speed * 5.5 * (1 - pilotReduction)));
      ship.hull = Math.max(10, ship.hull - groundDmg);
      ship.groundedTimer = 45;
      if (isPlayer) { SoundFX.play('hit'); triggerWorldScreenShake(3.2); updateHUD(); }
    }
  }

  const hitLand = getCollidingLand(nextX, nextY) || getCollidingLand(bowX, bowY);
  if (hitLand) {
    const pushAngle = Math.atan2(ship.y - hitLand.cy, ship.x - hitLand.cx);
    ship.x += Math.cos(pushAngle) * 3.5;
    ship.y += Math.sin(pushAngle) * 3.5;
    ship.speed *= 0.35;
    ship.groundedTimer = 75;
    if (!isPlayer) ship.angle = pushAngle + (Math.random() - 0.5) * 0.4;
  } else {
    const prevSx = ship.x, prevSy = ship.y;
    ship.x = Math.max(60, Math.min(wb.w - 60, nextX));
    ship.y = Math.max(60, Math.min(wb.h - 60, nextY));
    if (isPlayer && window.game) {
      const dStep = Math.hypot(ship.x - prevSx, ship.y - prevSy);
      if (dStep > 0.01 && dStep < 40) {
        game.stats = game.stats || {};
        game.stats.distanceSailedNm = Math.round(((game.stats.distanceSailedNm || 0) + dStep * 0.012) * 100) / 100;
      }
    }
  }

  // Echte Kollision gegen 2.5D-Piers, Kaimauern, Leuchttürme & Küstengebäude
  if (window.resolveWorldBuildingCollision) {
    const hitBld = resolveWorldBuildingCollision(ship, Math.max(11, ship.width * 0.45));
    if (hitBld && isPlayer && ship.speed > 0.55 && game.time % 28 === 0) {
      SoundFX.play('hit'); triggerWorldScreenShake(2.6);
    }
  }

  const gunnerRepairBoost = (isPlayer && hasOfficerRole('gunner')) ? 1.25 : 1.0;
  ship.portCannonDamage = ship.portCannonDamage || initCannonsArray(ship.cannonsPerSide);
  ship.stbdCannonDamage = ship.stbdCannonDamage || initCannonsArray(ship.cannonsPerSide);
  for (let i = 0; i < ship.cannonsPerSide; i++) {
    if (ship.portCannonDamage[i] > 0) ship.portCannonDamage[i] = Math.max(0, ship.portCannonDamage[i] - gunnerRepairBoost);
    if (ship.stbdCannonDamage[i] > 0) ship.stbdCannonDamage[i] = Math.max(0, ship.stbdCannonDamage[i] - gunnerRepairBoost);
  }

  const doubleRationBoost = (isPlayer && player.rationLevel === 'double') ? 0.08 : 0;
  const rumAlchemyReload = (isPlayer && hasCaptainPerk('perk_rum_alchemy')) ? 0.06 : 0;
  const fireReloadPenalty = fireStage >= 3 ? 0.55 : (fireStage === 2 ? 0.76 : 1.0);
  const reloadSpeed = (0.28 + 0.72 * alloc.gunCrewFactor) * fireReloadPenalty * Math.max(0.5, 1.0 + (mods.reloadMult || 0) + rumAlchemyReload + doubleRationBoost) * (0.6 + 0.4 * ((ship.morale || 80) / 100));

  for (let i = 0; i < ship.portCannons.length; i++) {
    if ((ship.portCannonDamage[i] || 0) <= 0 && ship.portCannons[i] > 0) ship.portCannons[i] = Math.max(0, ship.portCannons[i] - reloadSpeed);
  }
  for (let i = 0; i < ship.stbdCannons.length; i++) {
    if ((ship.stbdCannonDamage[i] || 0) <= 0 && ship.stbdCannons[i] > 0) ship.stbdCannons[i] = Math.max(0, ship.stbdCannons[i] - reloadSpeed);
  }

  if (ship.portFireDelay > 0) ship.portFireDelay--;
  if (ship.stbdFireDelay > 0) ship.stbdFireDelay--;

  if (window.updateShipWakeTrail) updateShipWakeTrail(ship, 1);
}

function updatePlayerEscortFleet() {
  const fleet = player.fleet || [];
  if (fleet.length === 0) return;
  const wb = getActiveWorldBounds();
  const admiralBonus = hasCaptainPerk('perk_admiral') ? 1.12 : 1.0;
  const order = game.fleetOrder || 'formation';
  const chosenAmmo = game.fleetAmmo || 'round';
  const fogSightMult = 1.0 - ((game.fogIntensity || 0) * 0.38);

  for (let idx = fleet.length - 1; idx >= 0; idx--) {
    const esc = fleet[idx];
    if (esc.onFire > 0) {
      // Begleitschiff-Mannschaft löscht Brände schrittweise, kämpft aber bei Großbrand länger
      const escCrewRatio = (esc.crew || 12) / Math.max(14, esc.maxCrew || 30);
      esc.onFire = Math.max(0, Math.min(1200, esc.onFire + 0.45 - 0.95 * escCrewRatio));
      esc.fireTimer = Math.ceil(esc.onFire);
      if (game.time % 20 === 0 && esc.onFire > 0) {
        const eStg = getShipFireStage(esc);
        esc.hull = Math.max(0, esc.hull - (1.5 * eStg));
        esc.sail = Math.max(10, esc.sail - (1.4 * eStg));
        particles.push({ x: esc.x + (Math.random() - 0.5) * 16, y: esc.y + (Math.random() - 0.5) * 16, vx: (Math.random() - 0.5) * 1.2, vy: -1.3, life: 26, maxLife: 26, size: 3.5 + eStg, color: '#f97316', isGlow: true });
      }
    } else esc.fireTimer = 0;
    if (esc.ghostFire > 0) {
      esc.ghostFire--; esc.ghostFireTimer = esc.ghostFire;
      if (game.time % 18 === 0) {
        esc.hull = Math.max(0, esc.hull - 3.0); esc.sail = Math.max(10, esc.sail - 2.2);
        particles.push({ x: esc.x + (Math.random() - 0.5) * 18, y: esc.y + (Math.random() - 0.5) * 18, vx: (Math.random() - 0.5) * 1.3, vy: -1.4, life: 24, maxLife: 24, size: 4.4, color: '#10b981', isGlow: true });
      }
    } else esc.ghostFireTimer = 0;
    if (esc.hull <= 0) { handleEscortShipSinking(idx); continue; }
    esc.isEscort = true;
    esc.ammoType = chosenAmmo;
    const ceaseFire = !!game.fleetCeaseFire;

    const sideOffset = idx === 0 ? -1 : 1;
    let goalX, goalY;
    if (order === 'anchor') {
      if (esc.anchorX === undefined || esc.anchorY === undefined) { esc.anchorX = esc.x; esc.anchorY = esc.y; }
      goalX = esc.anchorX;
      goalY = esc.anchorY;
    } else if (order === 'line') {
      const lineDist = 132 + idx * 128;
      goalX = player.x - Math.cos(player.angle) * lineDist;
      goalY = player.y - Math.sin(player.angle) * lineDist;
    } else if (order === 'abreast') {
      const wingAng = player.angle + sideOffset * (Math.PI * 0.5);
      const wingDist = 135 + Math.floor(idx / 2) * 85;
      goalX = player.x + Math.cos(wingAng) * wingDist;
      goalY = player.y + Math.sin(wingAng) * wingDist;
    } else {
      const formAngle = player.angle + Math.PI + sideOffset * 0.46;
      const formDist = order === 'cover' ? 195 : (125 + idx * 38);
      goalX = player.x + Math.cos(formAngle) * formDist;
      goalY = player.y + Math.sin(formAngle) * formDist;
    }

    let bestEnemy = null;
    let bestDist = (order === 'attack' ? 860 : 580) * fogSightMult;

    if (!ceaseFire) {
      if (order === 'attack' && game.playerFocusTarget && ships.includes(game.playerFocusTarget) && !isShipProtectedByBoarding(game.playerFocusTarget)) {
        const df = Math.hypot(game.playerFocusTarget.x - esc.x, game.playerFocusTarget.y - esc.y);
        if (df < 1020 * fogSightMult) { bestEnemy = game.playerFocusTarget; bestDist = df; }
      }
      for (const mon of (window.seaMonsters || [])) {
        if (mon.hull <= 0) continue;
        const dm = Math.hypot(mon.x - esc.x, mon.y - esc.y);
        const dp = Math.hypot(mon.x - player.x, mon.y - player.y);
        if (dm < bestDist || dp < 560) {
          if (dm < bestDist) { bestDist = dm; bestEnemy = mon; }
        }
      }
      if (!bestEnemy || order === 'attack') {
        for (const s of ships) {
          if (isShipProtectedByBoarding(s) || s.hull <= 0) continue;
          const dEsc = Math.hypot(s.x - esc.x, s.y - esc.y);
          const dPl  = Math.hypot(s.x - player.x, s.y - player.y);
          const recentlyHitPlayer = (player.recentAttackers || []).some(a => a.ref === s && (game.time - a.tick) <= 360);
          const isHostileAggressor = areShipsHostile(s, player) && (!s.isMerchant || s.provokedByPlayer || s.isSilverFleet || s.isMissionTarget);
          if ((isHostileAggressor || recentlyHitPlayer) && (dEsc < bestDist || (dPl < 520 && dEsc < 680))) {
            bestDist = dEsc;
            bestEnemy = s;
          }
        }
      }
      // STADTBELAGERUNG MIT FLOTTE: Begleitschiffe beschießen aktiv feindliche / vom Spieler angegriffene Hafenfestungen!
      if (!bestEnemy && !(game.isMultiplayer && game.mpMode === 'deathmatch')) {
        const siegePorts = (window.getActivePorts ? getActivePorts() : PORTS) || [];
        for (const p of siegePorts) {
          if ((p.fortHp || 0) <= 0 || (p.sackCooldown || 0) > 0) continue;
          const dEscPort = Math.hypot(p.x - esc.x, p.y - esc.y);
          const dPlPort  = Math.hypot(p.x - player.x, p.y - player.y);
          const activelyShelled = (game.time - (p._playerSiegeTick || -99999)) <= 780;
          const portHostile = ((game.rep[p.faction] || 0) < -30 || ((game.reputation || 0) <= -80 && p.faction !== 'pirates')) && player.falseFlag !== p.faction;
          if ((activelyShelled && dPlPort < 820 && dEscPort < 920) || (portHostile && (order === 'attack' || player.combatMode) && dPlPort < 620 && dEscPort < 780)) {
            if (dEscPort < bestDist + 240) {
              bestDist = dEscPort;
              bestEnemy = { x: p.x, y: p.y, isFortTarget: true, portRef: p };
            }
          }
        }
      }
    }

    if (bestEnemy && bestEnemy.isFortTarget) {
      // Gegen Steinbastionen feuern Begleitschiffe immer wirksame Vollkugeln statt Kartätschen/Ketten!
      esc.ammoType = 'round';
    }
    esc.combatMode = !ceaseFire && (!!bestEnemy || order === 'attack' || order === 'cover' || player.combatMode);
    esc.cannonExtendPct += ((esc.combatMode ? 1.0 : 0.0) - esc.cannonExtendPct) * 0.12;

    const escCaliber = window.getShipCaliberRangeMult ? getShipCaliberRangeMult(esc) : 0.88;
    const isEscGrape = esc.ammoType === 'grape';
    const maxFireDist = isEscGrape ? 190 : Math.round(410 * escCaliber);
    let desiredAngle = esc.angle;
    let targetSpd = 0;

    if (order === 'anchor') {
      const distAnchor = Math.hypot(goalX - esc.x, goalY - esc.y);
      if (distAnchor > 26) {
        desiredAngle = Math.atan2(goalY - esc.y, goalX - esc.x);
        targetSpd = Math.min(1.1, distAnchor * 0.02);
      } else {
        targetSpd = 0;
        if (bestEnemy && !ceaseFire && bestDist < maxFireDist * 1.15) {
          const toEnemy = Math.atan2(bestEnemy.y - esc.y, bestEnemy.x - esc.x);
          const portDiff = Math.abs(angleDiff(toEnemy, esc.angle - Math.PI / 2));
          const stbdDiff = Math.abs(angleDiff(toEnemy, esc.angle + Math.PI / 2));
          desiredAngle = portDiff <= stbdDiff ? (toEnemy + Math.PI / 2) : (toEnemy - Math.PI / 2);
        }
      }
    } else if (bestEnemy && !ceaseFire && (order === 'attack' || order === 'cover' || bestDist < maxFireDist * 1.18)) {
      if (order === 'cover' && chosenAmmo !== 'grape') esc.ammoType = 'chain';
      const orbitThreshold = isEscGrape ? 135 : Math.round(255 * escCaliber);
      const toEnemy = Math.atan2(bestEnemy.y - esc.y, bestEnemy.x - esc.x);

      if (bestEnemy.isFortTarget && bestEnemy.portRef) {
        // Seeseitige Breitseiten-Linie vor der Hafenbastion halten (nicht auf den Strand auflaufen!)
        const pRef = bestEnemy.portRef;
        const seaAng = pRef.seaAngle !== undefined ? pRef.seaAngle : Math.atan2(esc.y - pRef.y, esc.x - pRef.x);
        const siegePtX = pRef.x + Math.cos(seaAng + sideOffset * 0.32) * 265;
        const siegePtY = pRef.y + Math.sin(seaAng + sideOffset * 0.32) * 265;
        const dSiegePt = Math.hypot(siegePtX - esc.x, siegePtY - esc.y);
        if (dSiegePt > 75) {
          desiredAngle = Math.atan2(siegePtY - esc.y, siegePtX - esc.x);
          targetSpd = Math.min(2.1, 0.9 + dSiegePt * 0.006);
        } else {
          const portDiff = Math.abs(angleDiff(toEnemy, esc.angle - Math.PI / 2));
          const stbdDiff = Math.abs(angleDiff(toEnemy, esc.angle + Math.PI / 2));
          desiredAngle = portDiff <= stbdDiff ? (toEnemy + Math.PI / 2) : (toEnemy - Math.PI / 2);
          targetSpd = 0.45;
        }
      } else if ((order === 'line' || order === 'abreast' || order === 'formation') && Math.hypot(goalX - esc.x, goalY - esc.y) > 290) {
        desiredAngle = Math.atan2(goalY - esc.y, goalX - esc.x);
        targetSpd = Math.min(2.8, player.speed * 1.2 + 0.55);
      } else {
        desiredAngle = bestDist < orbitThreshold ? toEnemy + sideOffset * (Math.PI / 2) : toEnemy;
        targetSpd = bestDist > (isEscGrape ? 120 : 195) ? 2.15 : 1.48;
      }
    } else {
      const distGoal = Math.hypot(goalX - esc.x, goalY - esc.y);
      desiredAngle = distGoal > 28 ? Math.atan2(goalY - esc.y, goalX - esc.x) : player.angle;
      const escMaxSpd = Math.max(1.8, (esc.baseMaxSpeed || 2.0) * 1.35);
      targetSpd = distGoal > 42 ? Math.min(escMaxSpd, Math.max(0.85, player.speed * 1.18 + 0.45)) : player.speed * 0.96;
    }

    if (bestEnemy && !ceaseFire && esc.combatMode && bestDist < maxFireDist) {
      const toEnemy = Math.atan2(bestEnemy.y - esc.y, bestEnemy.x - esc.x);
      esc.baseDamage = (esc.dmg || 14) * admiralBonus;
      if (Math.abs(angleDiff(toEnemy, esc.angle - Math.PI / 2)) < 0.42 && esc.portFireDelay <= 0) {
        if (fireShipCannonOrBroadside(esc, -1, true, isEscGrape)) esc.portFireDelay = isEscGrape ? 180 : 7;
      }
      if (Math.abs(angleDiff(toEnemy, esc.angle + Math.PI / 2)) < 0.42 && esc.stbdFireDelay <= 0) {
        if (fireShipCannonOrBroadside(esc, 1, true, isEscGrape)) esc.stbdFireDelay = isEscGrape ? 180 : 7;
      }
    }

    const feelerAngles = [0, -0.50, 0.50, -0.95, 0.95];
    let avoidX = 0, avoidY = 0, foundHazard = false;
    for (const fa of feelerAngles) {
      const probeAng = esc.angle + fa;
      for (const dist of [110, 210]) {
        const px = esc.x + Math.cos(probeAng) * dist, py = esc.y + Math.sin(probeAng) * dist;
        const landHit = getCollidingLand(px, py) || getShoalLand(px, py);
        if (landHit) {
          const awayAng = Math.atan2(esc.y - landHit.cy, esc.x - landHit.cx);
          avoidX += Math.cos(awayAng) * (360 / dist); avoidY += Math.sin(awayAng) * (360 / dist);
          foundHazard = true;
        }
        const reefHit = getCollidingCoralReef(px, py, 24);
        if (reefHit) {
          const awayReef = Math.atan2(esc.y - reefHit.y, esc.x - reefHit.x);
          avoidX += Math.cos(awayReef) * (380 / dist); avoidY += Math.sin(awayReef) * (380 / dist);
          foundHazard = true;
        }
        for (const wp of whirlpools) {
          if (Math.hypot(px - wp.x, py - wp.y) < wp.r + 40) {
            const awayWp = Math.atan2(esc.y - wp.y, esc.x - wp.x);
            avoidX += Math.cos(awayWp) * (400 / dist); avoidY += Math.sin(awayWp) * (400 / dist);
            foundHazard = true;
          }
        }
      }
    }
    if (foundHazard && order !== 'anchor') desiredAngle = Math.atan2(avoidY, avoidX);

    const diff = angleDiff(desiredAngle, esc.angle);
    const turnCap = order === 'anchor' ? 0.008 : 0.017;
    esc.angle += Math.sign(diff) * Math.min(turnCap, Math.abs(diff));
    esc.speed += (targetSpd - esc.speed) * 0.08;
    esc.sailStage = esc.speed > 0.14 ? 2 : 0;

    const nx = esc.x + Math.cos(esc.angle) * esc.speed, ny = esc.y + Math.sin(esc.angle) * esc.speed;
    const hitLandNow = getCollidingLand(nx, ny);
    if (!hitLandNow) {
      esc.x = Math.max(60, Math.min(wb.w - 60, nx));
      esc.y = Math.max(60, Math.min(wb.h - 60, ny));
    } else {
      const pushA = Math.atan2(esc.y - hitLandNow.cy, esc.x - hitLandNow.cx);
      esc.x += Math.cos(pushA) * 3.2; esc.y += Math.sin(pushA) * 3.2;
      esc.speed *= 0.4;
    }

    if (window.resolveWorldBuildingCollision) resolveWorldBuildingCollision(esc, Math.max(11, (esc.width || 20) * 0.45));
    if (window.updateShipWakeTrail) updateShipWakeTrail(esc, 1);

    for (let i = 0; i < esc.portCannons.length; i++) if (esc.portCannons[i] > 0) esc.portCannons[i] = Math.max(0, esc.portCannons[i] - 0.85);
    for (let i = 0; i < esc.stbdCannons.length; i++) if (esc.stbdCannons[i] > 0) esc.stbdCannons[i] = Math.max(0, esc.stbdCannons[i] - 0.85);
    if (esc.portFireDelay > 0) esc.portFireDelay--;
    if (esc.stbdFireDelay > 0) esc.stbdFireDelay--;
  }
}

window.handleEscortShipSinking = function(escIndex) {
  const esc = player.fleet[escIndex];
  if (!esc) return;
  SoundFX.play('splash'); triggerWorldScreenShake(6);
  spawnSinkingWreck(esc);
  const cmdOff = player.officers.find(o => o.uid === esc.commanderUid || o.assignedShipUid === esc.uid);
  if (cmdOff) { cmdOff.assignedShipUid = null; cmdOff.morale = Math.max(25, cmdOff.morale - 25); }
  player.fleet.splice(escIndex, 1);
  renderOfficerHudBar(); syncFleetOrdersUI(); updateHUD();
};

function updateCrewSuppliesAndMorale() {
  FISHING_VILLAGES.forEach(fv => {
    if (fv.raidCooldown && fv.raidCooldown > 0) {
      fv.raidCooldown--;
      if (fv.raidCooldown === 0) { fv.foodStock = 12; fv.crewAvail = 4; }
    }
  });

  if (player.sailSetting === 0 && (currentPort || currentVillage || currentBasePlot || window.nearGhostEnclave)) return;

  player.supplyTimer++;
  if (player.supplyTimer < 2200) return;
  player.supplyTimer = 0;

  if (window.runHideoutDailyProduction) runHideoutDailyProduction();
  if (window.payDailyCrewAndOfficerWages) payDailyCrewAndOfficerWages();
  if (window.updateDailyShipRats) updateDailyShipRats();
  if (window.grantOfficersXP) grantOfficersXP(12);

  if (window.updateDailyPortProductionAndMarkets) {
    updateDailyPortProductionAndMarkets();
  }

  const mods = getOfficerModifiers();
  const rationDef = (window.RATION_LEVELS && RATION_LEVELS[player.rationLevel]) || { foodMult: 1.0, rumMult: 1.0, moraleShift: 3 };
  const crewFactor = Math.max(0.25, player.crew / 68);
  const rumAlchemyPenalty = hasCaptainPerk('perk_rum_alchemy') ? 0.10 : 0;

  const foodNeed = Math.max(0.10, crewFactor * 0.42 * rationDef.foodMult * Math.max(0.3, 1.0 + (mods.foodConsumptionMult || 0)));
  const rumNeed  = Math.max(0.08, crewFactor * 0.32 * rationDef.rumMult * Math.max(0.3, 1.0 + (mods.rumConsumptionMult || 0) + rumAlchemyPenalty));

  if (player.cargo.food >= foodNeed) {
    player.cargo.food = Math.round((player.cargo.food - foodNeed) * 10) / 10;
  } else {
    player.cargo.food = 0;
    const starved = Math.max(1, Math.round(player.crew * 0.06));
    player.crew = Math.max(3, player.crew - starved);
    player.morale = Math.max(0, player.morale - 10);
    clampCrewEquipmentToCrewSize();
    logEvent(`-${starved} (Hungersnot!)`);
  }

  const shantyRegen = hasCaptainPerk('perk_accord_shanty') ? 0.25 : 0;
  if (player.cargo.rum >= rumNeed) {
    player.cargo.rum = Math.round((player.cargo.rum - rumNeed) * 10) / 10;
    if (player.cargo.food > 0) {
      player.morale = Math.max(8, Math.min(100, player.morale + rationDef.moraleShift + ((mods.moraleRegen || 0) + shantyRegen) * 5));
    }
  } else {
    player.cargo.rum = 0;
    player.morale = Math.max(5, player.morale - 8);
  }

  if (player.morale < 18 && player.crew >= 8 && !player.inBoardingLock) {
    player.mutinyTimer = (player.mutinyTimer || 0) + 1;
    if (player.mutinyTimer >= 2) { player.mutinyTimer = 0; triggerMutinyCombat(); return; }
  } else player.mutinyTimer = 0;

  updateShipDiseases();

  player.officers.forEach(off => {
    let relShift = (player.morale - 60) * 0.06;
    player.officers.forEach(other => { if (other.uid !== off.uid) relShift += getOfficerRelation(off, other) * 0.04; });
    off.morale = Math.max(15, Math.min(100, Math.round(off.morale + relShift)));
  });

  renderOfficerHudBar();
  updateHUD();
}

function updateSharpshooterSniper() {
  const mods = getOfficerModifiers();
  if (!mods.sniperActive || !player.combatMode || isShipProtectedByBoarding(player)) return;
  if (player.sniperCooldown > 0) { player.sniperCooldown--; return; }

  let bestTarget = null, bestDist = 285 * (1 - (game.fogIntensity || 0) * 0.35);
  for (const s of ships) {
    if (areShipsHostile(s, player) && !isShipProtectedByBoarding(s) && s.crew > 3) {
      const d = Math.hypot(s.x - player.x, s.y - player.y);
      if (d < bestDist) { bestDist = d; bestTarget = s; }
    }
  }
  if (bestTarget) {
    player.sniperCooldown = 160;
    bestTarget.crew = Math.max(2, bestTarget.crew - 1.5);
    spawnWorldCombatText(bestTarget.x, bestTarget.y - 12, '-2 Crew', '#fde047', 12);
  }
}

function updatePortFortressesAndLighthouses() {
  const night = isNightTime();
  const fogRangeMult = 1.0 - ((game.fogIntensity || 0) * 0.35);

  for (const p of PORTS) {
    if (p.hasLighthouse && p.lighthouseHp > 0 && (night || (game.fogIntensity || 0) > 0.18)) {
      p.beamAngle = ((p.beamAngle || 0) + 0.0042) % (Math.PI * 2);
    }
    if ((p.sackCooldown || 0) > 0) p.sackCooldown--;
    if (p.fortCooldown > 0) p.fortCooldown--;
    if (p.fortHp > 0 && p.fortHp < p.maxFortHp && game.time % 120 === 0) {
      p.fortHp = Math.min(p.maxFortHp, p.fortHp + Math.max(10, Math.round(p.maxFortHp * 0.0025)));
    }
    if (p.fortHp <= 0 || isShipProtectedByBoarding(player) || (game.isMultiplayer && game.mpMode === 'deathmatch')) continue;

    // Festungs-Klasse nach Ausbaustufe:
    //   Tier 3 (Kron-Zitadelle >= 6300 HP): 6 schwere Festungskartaunen, 670px Reichweite!
    //   Tier 2 (Kolonial-Fort >= 4000 HP):  4 Festungsgeschütze, 600px Reichweite!
    //   Tier 1 (Kleines Fort < 4000 HP):    2 Geschütze, 530px Reichweite!
    const isCitadel = (p.maxFortHp || 0) >= 6300;
    const isMedFort = !isCitadel && (p.maxFortHp || 0) >= 4000;
    const maxFortRange = (isCitadel ? 670 : (isMedFort ? 600 : 530)) * fogRangeMult;

    const distPl = Math.hypot(player.x - p.x, player.y - p.y);
    const activelyShelled = (game.time - (p._playerSiegeTick || -99999)) <= 840;
    const disguised = !activelyShelled && player.falseFlag === p.faction && distPl > 250;
    const isHostileToPlayer = activelyShelled || (((game.rep[p.faction] || 0) < -30 || ((game.reputation || 0) <= -80 && p.faction !== 'pirates')) && !disguised);

    if (isHostileToPlayer && p.fortCooldown <= 0) {
      // Wählt das nächste Ziel aus Flaggschiff + Spieler-Begleitflotte in Reichweite!
      let fortTgt = null, bestD = maxFortRange;
      if (distPl < bestD) { bestD = distPl; fortTgt = player; }
      for (const esc of (player.fleet || [])) {
        if (!esc || esc.hull <= 0) continue;
        const de = Math.hypot(esc.x - p.x, esc.y - p.y);
        if (de < bestD) { bestD = de; fortTgt = esc; }
      }

      if (fortTgt) {
        p.fortCooldown = isCitadel ? 84 : (isMedFort ? 96 : 114);
        const leadX = fortTgt.x + Math.cos(fortTgt.angle || 0) * (fortTgt.speed || 0) * 14;
        const leadY = fortTgt.y + Math.sin(fortTgt.angle || 0) * (fortTgt.speed || 0) * 14;
        const aimAngle = Math.atan2(leadY - p.y, leadX - p.x);
        const spreads = isCitadel
          ? [-0.125, -0.075, -0.025, 0.025, 0.075, 0.125]
          : (isMedFort ? [-0.09, -0.03, 0.03, 0.09] : [-0.05, 0.05]);
        const projSpd = isCitadel ? 9.1 : (isMedFort ? 8.6 : 8.2);
        const baseLife = Math.round((maxFortRange / projSpd) + 8);

        spreads.forEach((spread, sIdx) => {
          const fAng = aimAngle + spread + (Math.random() - 0.5) * 0.045;
          const fLife = baseLife + (sIdx % 3) * 4;
          const lateralOff = (sIdx - (spreads.length - 1) * 0.5) * 7.5;
          const perpAng = aimAngle + Math.PI * 0.5;
          bullets.push({
            x: p.x + Math.cos(aimAngle) * 38 + Math.cos(perpAng) * lateralOff,
            y: p.y + Math.sin(aimAngle) * 38 + Math.sin(perpAng) * lateralOff,
            vx: Math.cos(fAng) * projSpd, vy: Math.sin(fAng) * projSpd,
            owner: p, ownerFaction: p.faction, ammoType: 'round',
            damage: (p.fortDmg || 52) * (0.88 + Math.random() * 0.26),
            hullMult: 1.05, sailMult: 0.50, crewMult: 0.34,
            radius: isCitadel ? 2.05 : 1.90, hitRadius: isCitadel ? 5.2 : 4.8,
            isHeavyCaliber: true, spin: 0,
            life: fLife, maxLife: fLife
          });
        });
        SoundFX.play(isCitadel ? 'broadside' : 'cannon');
      }
    }
  }

  if (window.updatePlayerTradeConvoysSim && !(game.isMultiplayer && game.mpMode === 'deathmatch')) {
    updatePlayerTradeConvoysSim();
  }

  if (Array.isArray(game.ownedPorts) && !(game.isMultiplayer && game.mpMode === 'deathmatch')) {
    for (const op of game.ownedPorts) {
      const fortLvl = window.getHideoutBuildingLevel ? getHideoutBuildingLevel('coastal_fort', op) : 0;
      if (fortLvl > 0) {
        const plot = BASE_PLOTS.find(b => b.id === op.foundedPlotId);
        if (plot) {
          op.maxFortHp = fortLvl * 650;
          if (op.fortHp === undefined) op.fortHp = op.maxFortHp;
          if (op.fortHp < op.maxFortHp && game.time % 120 === 0) {
            op.fortHp = Math.min(op.maxFortHp, op.fortHp + 4 * fortLvl);
          }
          if ((op.fortCooldown || 0) > 0) op.fortCooldown--;

          if (op.fortHp > 0 && (op.fortCooldown || 0) <= 0) {
            const fortOff = window.findStationedOfficerForBuilding ? findStationedOfficerForBuilding('coastal_fort', op) : null;
            const offMult = fortOff ? getOfficerProdEfficiencyMult(HIDEOUT_BUILDINGS.find(b => b.id === 'coastal_fort'), fortOff, op) : 1.0;
            const range = (470 + fortLvl * 80) * (fortOff && fortOff.roleId === 'sharpshooter' ? 1.15 : 1.0);

            let bestTarget = null, bestDist = range;
            for (const s of ships) {
              if (!isShipProtectedByBoarding(s) && areShipsHostile(s, player)) {
                const d = Math.hypot(s.x - plot.x, s.y - plot.y);
                if (d < bestDist) { bestDist = d; bestTarget = s; }
              }
            }
            if (!bestTarget) {
              for (const m of seaMonsters) {
                const d = Math.hypot(m.x - plot.x, m.y - plot.y);
                if (d < bestDist) { bestDist = d; bestTarget = m; }
              }
            }

            if (bestTarget) {
              op.fortCooldown = Math.max(55, Math.round((118 - fortLvl * 14) / Math.max(0.8, offMult)));
              const aimAng = Math.atan2(bestTarget.y - plot.y, bestTarget.x - plot.x);
              const shots = fortLvl >= 3 ? [-0.08, 0, 0.08] : [-0.05, 0.05];
              const shotDmg = Math.round((24 + fortLvl * 11) * offMult);

              shots.forEach(sp => {
                const bx = plot.x + Math.cos(aimAng) * 42, by = plot.y + Math.sin(aimAng) * 42;
                const fAng = aimAng + sp + (Math.random() - 0.5) * 0.05;
                const sLife = Math.round(range / 8.5);
                bullets.push({
                  x: bx, y: by,
                  vx: Math.cos(fAng) * 8.6, vy: Math.sin(fAng) * 8.6,
                  owner: plot, ownerFaction: 'player', isBroadsideShot: fortLvl >= 2,
                  ammoType: 'round', damage: shotDmg * (0.85 + Math.random() * 0.30),
                  hullMult: 1.0, sailMult: 0.45, crewMult: 0.25,
                  radius: 1.80, hitRadius: 4.5, isHeavyCaliber: true, spin: 0,
                  life: sLife, maxLife: sLife
                });
                particles.push({ x: bx, y: by, vx: Math.cos(aimAng) * 1.8, vy: Math.sin(aimAng) * 1.8, life: 12, maxLife: 12, size: 5.5, color: '#fef08a', isGlow: true });
              });
              if (Math.hypot(player.x - plot.x, player.y - plot.y) < 1500) SoundFX.play('cannon');
            }
          }
        }
      }
    }
  }
}

function updateStorms() {
  const wb = getActiveWorldBounds();
  playerInStormNow = false;
  const wVx = Math.cos(wind.angle) * (0.50 * wind.speed), wVy = Math.sin(wind.angle) * (0.50 * wind.speed);
  const _stMods = getOfficerModifiers();
  const stormShield = Math.max(0.25, 1.0 - Math.min(0.75, _stMods.stormShield || 0));

  for (const st of storms) {
    if (!st.isBarrier) {
      st.x = (st.x + wVx * (0.8 + st.intensity * 0.25) + wb.w) % wb.w;
      st.y = (st.y + wVy * (0.8 + st.intensity * 0.25) + wb.h) % wb.h;
    }
    st.rotAngle += 0.008 * st.intensity;

    st.lightningTimer--;
    if (st.lightningTimer <= 0) {
      st.flashAlpha = 0.92;
      st.lightningTimer = Math.max(36, Math.floor((145 - st.intensity * 42) + Math.random() * 120));
      st.boltPts = [];
      let bx = st.x + (Math.random() - 0.5) * st.r * 0.6, by = st.y - st.r * 0.35;
      st.boltPts.push([bx, by]);
      for (let seg = 0; seg < 6; seg++) { bx += (Math.random() - 0.5) * 75; by += 35 + Math.random() * 35; st.boltPts.push([bx, by]); }
      if (Math.hypot(player.x - st.x, player.y - st.y) < st.r * 1.4) {
        SoundFX.play('thunder'); triggerWorldScreenShake(3.0 * st.intensity);
      }
    }
    if (st.flashAlpha > 0) st.flashAlpha = Math.max(0, st.flashAlpha - 0.06);

    if (Math.hypot(player.x - st.x, player.y - st.y) < st.r && !isShipProtectedByBoarding(player)) {
      playerInStormNow = true;
      if (player.onFire > 0) { player.onFire = 0; player.fireTimer = 0; }
      if (game.time % 22 === 0) {
        const isAnchored = player.sailSetting === 0;
        const sailFactor = st.isBarrier ? (isAnchored ? 0.60 : (0.78 + (player.sailSetting / 3) * 0.65)) : (isAnchored ? 0.16 : (0.35 + (player.sailSetting / 3) * 1.0));
        const bulkheadFactor = player.specialEquipment === 'spanish_bulkheads' ? 0.65 : 1.0;
        const ghostHullLvl = (player.upgrades && player.upgrades.ghost_hull) || 0;
        const ghostShipResist = player.ghostAbility === 'soul_drain' ? 0.35 : (player.ghostAbility === 'mist_cloak' ? 0.50 : 1.0);
        const dmgMult = st.intensity * sailFactor * bulkheadFactor * ghostShipResist * Math.pow(0.65, ghostHullLvl) * stormShield;

        player.sail = Math.max(14, player.sail - 1.2 * dmgMult * (st.isBarrier ? 2.2 : 1.0));
        player.hull = Math.max(0, player.hull - (st.isBarrier ? 4.4 : 1.0) * dmgMult);
        if (player.hull <= 0) { handlePlayerDefeatOrRansom('Dein Schiff ist im tobenden Orkan zerschellt!'); return; }
        updateHUD();
      }
    }
  }
}

function updateFloatingBarrels() {
  for (let i = floatingBarrels.length - 1; i >= 0; i--) {
    const fb = floatingBarrels[i];
    fb.life--;
    if (fb.life <= 0) { floatingBarrels.splice(i, 1); continue; }
    for (let j = ships.length - 1; j >= 0; j--) {
      const s = ships[j];
      if (!isShipProtectedByBoarding(s) && Math.hypot(s.x - fb.x, s.y - fb.y) < s.width + fb.radius + 10) {
        s.hull = Math.max(0, s.hull - fb.dmg); s.sail = Math.max(10, s.sail - fb.dmg * 0.6);
        s.speed *= 0.25; igniteOrEscalateShipFire(s, 420); s.provokedByPlayer = true;
        SoundFX.play('cannon'); triggerWorldScreenShake(6);
        if (window.spawnWaterSplash) spawnWaterSplash(fb.x, fb.y, 1.5, 'heavy');
        spawnWorldCombatText(s.x, s.y, `-${fb.dmg}`, '#ef4444', 16);
        if (s.hull <= 0) sinkWorldShipAtIndex(j, true);
        floatingBarrels.splice(i, 1); break;
      }
    }
  }
}


function updateDynamicNaturalPhenomena() {
  if (!window.game || (game.isMultiplayer && game.mpMode === 'deathmatch') || typeof DISCOVERY_WONDERS === 'undefined') return;
  if (game.time % 60 !== 0) return; // 1x pro Spielsekunde prüfen

  const refX = (window.isAwayPartyActive && isAwayPartyActive()) ? game.awayParty.x : player.x;
  const refY = (window.isAwayPartyActive && isAwayPartyActive()) ? game.awayParty.y : player.y;

  for (const dw of DISCOVERY_WONDERS) {
    if (!dw.isPhenomenon || (game.discoveries && game.discoveries.found && game.discoveries.found[dw.id])) continue;

    dw.relocateTimer = (dw.relocateTimer || 7200) - 60;
    const dist = Math.hypot(dw.x - refX, dw.y - refY);

    // Einmaliger Ausguck-Hinweis, wenn man in die Nähe eines aktiven Naturereignisses segelt/marschiert!
    if (dist < 1650 && !dw._sightedHintShown) {
      dw._sightedHintShown = true;
      logEvent(`${dw.icon} Ausguck meldet seltenes Naturereignis voraus: „${tr(dw.name_de, dw.name_en)}“! (${dw.inlandOnly ? 'Mit Landtrupp [G] untersuchen' : 'Mit Fernglas [Z] kartieren'})`);
    }

    // Falls der Timer abläuft und der Spieler nicht gerade direkt davor steht, zieht das Naturphänomen an einen neuen zufälligen Ort weiter!
    if (dw.relocateTimer <= 0 && dist > 2200 && window.placeSingleDiscoveryInBiome) {
      const nextPos = placeSingleDiscoveryInBiome(dw, DISCOVERY_WONDERS);
      dw.x = nextPos.x;
      dw.y = nextPos.y;
      dw.regionName = nextPos.regionName;
      dw._scanProg = 0;
      dw._sightedHintShown = false;
      dw.relocateTimer = 6400 + Math.floor(Math.random() * 6400);
    }
  }

  if (game.discoveries && game.time % 600 === 0) {
    game.discoveries.worldCoords = DISCOVERY_WONDERS.map(d => ({
      id: d.id, x: d.x, y: d.y, regionName: d.regionName || '', relocateTimer: d.relocateTimer || 0
    }));
  }
}

// ============================================================================
// HAUPT-SIMULATIONSSCHRITT
// ============================================================================
window.stepFixedSimulation = function() {
  if (!game || isSimulationHalted()) return;
  const wb = getActiveWorldBounds();
  game.time++;
  game.worldTick = game.time;
  game.timeOfDay = (game.timeOfDay + (1 / TICKS_PER_GAME_DAY)) % 1.0;

  const tod = ((game.timeOfDay || 0.35) % 1 + 1) % 1;
  game.nightAlpha = Math.max(0, Math.cos(tod * Math.PI * 2));
  game.whirlpools = whirlpools;

  if (window.NetClient && NetClient.isConnected()) NetClient.tickSendInputs(keys, mouse);
  if (window.incomingHailRequest) {
    window.incomingHailRequest.timer--;
    if (window.incomingHailRequest.timer <= 0) { window.incomingHailRequest = null; renderIncomingHailBanner(); }
  }

  if (window.updateHideoutConstructionTimers) updateHideoutConstructionTimers(1 / 60);
  else if (window.updateHideoutConstruction) updateHideoutConstruction(1 / 60);
  if (game.time % 60 === 0) syncGhostShipsToDayNight();
  if (game.time % 30 === 0 && window.updateHornigoldTutorialProgress) updateHornigoldTutorialProgress();
  if (game.time % 60 === 0 && window.updateRavenLookoutHints) updateRavenLookoutHints();
  if ((player.jettisonPickupCooldown || 0) > 0) player.jettisonPickupCooldown--;

  if (game.customWaypoint && Math.hypot(player.x - game.customWaypoint.x, player.y - game.customWaypoint.y) < 260) {
    game.customWaypoint = null;
    logEvent('Zielmarkierung erreicht!');
  }
  game.mapWaypoint = game.customWaypoint;

  updateRareSeaFog();
  if (game.time % 20 === 0) updateFogOfWar(false);
  updateModeTransition();

  ensureFreeCameraState();
  camera.zoom += ((camera.targetZoom || 1.0) - (camera.zoom || 1.0)) * 0.14;
  camera.pitch += ((camera.targetPitch || 0.62) - (camera.pitch || 0.62)) * 0.14;
  camera.orbitOffset += ((camera.targetOrbitOffset || 0) - (camera.orbitOffset || 0)) * 0.14;
  if (camera.shake > 0) { camera.shake *= 0.87; if (camera.shake < 0.2) camera.shake = 0; }

  if (player.specialEquipCooldown > 0) player.specialEquipCooldown--;
  if (player.speedBoostTimer > 0) player.speedBoostTimer--;

  if (game.activeMission && game.activeMission.type === 'recon') {
    const tp = PORTS.find(p => p.id === game.activeMission.targetPortId);
    if (tp && Math.hypot(player.x - tp.x, player.y - tp.y) < 460) {
      const ms = game.activeMission;
      game.gold += ms.rewardGold;
      game.rankPts[ms.faction] = (game.rankPts[ms.faction] || 0) + ms.rewardRankPts;
      game.rep[ms.faction] = Math.min(100, game.rep[ms.faction] + ms.rewardRep);
      changePlayerReputation(5);
      SoundFX.play('coin');
      grantCaptainXP(ms.rewardXp, `+${ms.rewardGold} !`);
      game.activeMission = null;
      updateHUD();
    }
  }

  if (game.silverFleetTimer > 0 && (!game.isMultiplayer || game.mpMode === 'open_world')) {
    game.silverFleetTimer--;
    if (game.silverFleetTimer <= 0) {
      if (!ships.some(s => s.isSilverFleet)) spawnSilverFleetConvoy();
      game.silverFleetTimer = 6400 + Math.floor(Math.random() * 3600);
    }
  }

  wind.changeTimer--;
  if (wind.changeTimer <= 0) {
    wind.targetAngle += (Math.random() - 0.5) * 1.1;
    wind.targetSpeed = 0.7 + Math.random() * 0.6;
    wind.changeTimer = 800 + Math.random() * 800;
  }
  wind.angle += angleDiff(wind.targetAngle, wind.angle) * 0.0025;
  wind.speed += (wind.targetSpeed - wind.speed) * 0.0035;
  game.windAngle = wind.angle;
  game.windSpeed = wind.speed;

  updateStorms();
  updateWhirlpools();
  updateSeaMonsters();
  updateDynamicNaturalPhenomena();
  checkBountyHunters();
  if (window.updateCrownPunitiveExpeditions) updateCrownPunitiveExpeditions();
  updatePortFortressesAndLighthouses();
  updateSharpshooterSniper();
  updateFloatingBarrels();
  if (window.updateWaterSplashes) updateWaterSplashes(1);

  if (player.ramCooldown > 0) player.ramCooldown--;
  if (player.skillCooldowns.salvo > 0) player.skillCooldowns.salvo--;
  if (player.skillCooldowns.repair > 0) player.skillCooldowns.repair--;

  if (game.time % 60 === 0) {
    const mods = getOfficerModifiers();
    const klabBonus = hasCaptainPerk('perk_klabautermann_tea') ? 1.4 : 0;
    const ghostNightRegen = (isNightTime() && (player.isGhostShip || (player.upgrades && player.upgrades.ghost_hull > 0))) ? (2.2 + (((player.upgrades && player.upgrades.ghost_hull) || 0) * 1.2)) : 0;
    const voodooNightSail = (isNightTime() && window.hasVoodooPower && hasVoodooPower('voodoo_wind_loa')) ? 2.4 : 0;

    let didRegen = false;
    if (klabBonus + ghostNightRegen > 0 && player.hull < player.maxHull) { player.hull = Math.min(player.maxHull, player.hull + klabBonus + ghostNightRegen); didRegen = true; }
    if (klabBonus + voodooNightSail > 0 && player.sail < player.maxSail) { player.sail = Math.min(player.maxSail, player.sail + klabBonus + voodooNightSail); didRegen = true; }

    if ((mods.hullRegen || 0) > 0 && player.hull < player.maxHull && (player.cargo.timber || 0) >= 0.05) {
      const healed = Math.min(player.maxHull - player.hull, mods.hullRegen * 1.35);
      player.hull += healed;
      player.cargo.timber = Math.max(0, Math.round((player.cargo.timber - (healed / 55)) * 100) / 100);
      didRegen = true;
    }
    if ((mods.sailRegen || 0) > 0 && player.sail < player.maxSail && (player.cargo.canvas || 0) >= 0.05) {
      const healedS = Math.min(player.maxSail - player.sail, mods.sailRegen * 1.45);
      player.sail += healedS;
      player.cargo.canvas = Math.max(0, Math.round((player.cargo.canvas - (healedS / 60)) * 100) / 100);
      didRegen = true;
    }
    if (didRegen) updateHUD();
  }

  updateCrewSuppliesAndMorale();
  const awayActive = !!(window.isAwayPartyActive && isAwayPartyActive());
  if (awayActive) {
    player.sailSetting = 0;
    player.sailStage = 0;
    player.speed *= 0.6;
    updateAwayPartyOverland();
  } else {
    if (window.updateMakeshiftSeaRepair) updateMakeshiftSeaRepair();
    updateShipPhysics(player, true);
  }
  updatePlayerEscortFleet();

  const camFocusX = awayActive ? game.awayParty.x : player.x;
  const camFocusY = awayActive ? game.awayParty.y : player.y;
  const spyOffX = (window.spyglassState && spyglassState.lookOffsetX) || 0;
  const spyOffY = (window.spyglassState && spyglassState.lookOffsetY) || 0;
  camera.x += ((camFocusX + spyOffX) - camera.x) * 0.14;
  camera.y += ((camFocusY + spyOffY) - camera.y) * 0.14;

  if (!awayActive && !isAnyModalOverlayOpen() && !(window.spyglassState && spyglassState.active)) {
    const isGrape = player.ammoType === 'grape';
    // Rollendes 1714-Stakkato: Geladene Kanonen donnern im 6..8-Tick-Takt kurz nacheinander los, brauchen danach aber lange zum Nachladen!
    const singlePacing = Math.max(5, Math.min(9, Math.round(48 / Math.max(3, player.cannonsPerSide))));
    const fireInterval = isGrape ? 180 : (player.fireCadence === 'broadside' ? 18 : singlePacing);
    if ((keys['q'] || mouse.left || keys[' ']) && player.portFireDelay <= 0) {
      if (player.combatMode && player.modeTransitionTimer <= 0 && fireShipCannonOrBroadside(player, -1, true)) {
        player.portFireDelay = Math.max(player.portFireDelay || 0, fireInterval);
      }
    }
    if ((keys['e'] || mouse.right || keys[' ']) && player.stbdFireDelay <= 0) {
      if (player.combatMode && player.modeTransitionTimer <= 0 && fireShipCannonOrBroadside(player, 1, true)) {
        player.stbdFireDelay = Math.max(player.stbdFireDelay || 0, fireInterval);
      }
    }
  }

  currentPort = null;
  currentSiegePort = null;
  window._cooldownSiegePort = null;
  window.nearHostilePortForSneak = null;
  const activePorts = getActivePorts();

  for (const p of activePorts) {
    const d = Math.hypot(player.x - p.x, player.y - p.y);
    if (d < 380) {
      if ((p.sackCooldown || 0) > 0) {
        window._cooldownSiegePort = p;
        const isHostile = !(game.isMultiplayer && game.mpMode === 'deathmatch') &&
                          ((game.rep[p.faction] || 0) < -30 && player.falseFlag !== p.faction);
        if (isHostile) window.nearHostilePortForSneak = p;
        else currentPort = p;
      } else if (p.fortHp <= 0) {
        currentSiegePort = p;
      } else {
        const isHostile = !(game.isMultiplayer && game.mpMode === 'deathmatch') &&
                          ((game.rep[p.faction] || 0) < -30 && player.falseFlag !== p.faction);
        if (isHostile) window.nearHostilePortForSneak = p;
        else currentPort = p;
      }
      break;
    } else if (d < 520 && (game.rep[p.faction] || 0) < -20) {
      window.nearHostilePortForSneak = p;
    }
  }

  const dockEl = document.getElementById('dockPrompt');
  if (currentPort) {
    dockEl.textContent = (game.isMultiplayer && game.mpMode === 'deathmatch')
      ? `Safe-Zone Dock anlaufen [F]`
      : `${currentPort.name} (${td(FACTIONS[currentPort.faction], 'short')}) [F]`;
    dockEl.classList.add('visible');
  } else dockEl.classList.remove('visible');

  currentVillage = null;
  if (!currentPort && !(game.isMultiplayer && game.mpMode === 'deathmatch')) {
    for (const fv of FISHING_VILLAGES) {
      if (Math.hypot(player.x - fv.x, player.y - fv.y) < 215) { currentVillage = fv; break; }
    }
  }
  const vilEl = document.getElementById('villagePrompt');
  if (vilEl) {
    if (currentVillage) {
      vilEl.textContent = `${currentVillage.isVoodooVillage ? '' : ''} ${td(currentVillage, 'name')} [F]`;
      vilEl.className = `prompt-btn ${currentVillage.isVoodooVillage ? 'voodoo' : 'explore'} visible`;
    } else vilEl.classList.remove('visible');
  }

  const siegeEl = document.getElementById('siegePrompt');
  if (currentSiegePort) {
    siegeEl.textContent = `${currentSiegePort.name} erstürmen [V]`;
    siegeEl.style.opacity = '1';
    siegeEl.classList.add('visible');
  } else if (window._cooldownSiegePort && (window._cooldownSiegePort.sackCooldown || 0) > 0) {
    const cdSec = Math.ceil(window._cooldownSiegePort.sackCooldown / 60);
    siegeEl.textContent = `${window._cooldownSiegePort.name}: Geplündert / Kriegsrecht (${cdSec}s)`;
    siegeEl.style.opacity = '0.72';
    siegeEl.classList.add('visible');
  } else {
    siegeEl.style.opacity = '1';
    siegeEl.classList.remove('visible');
  }

  currentBasePlot = null;
  if (!(game.isMultiplayer && game.mpMode === 'deathmatch') && typeof BASE_PLOTS !== 'undefined') {
    for (const bp of BASE_PLOTS) {
      const isOwn = window.isPlotOwnedByPlayer && isPlotOwnedByPlayer(bp.id);
      if (!isOwn && !(window.isBasePlotVisibleToPlayer && isBasePlotVisibleToPlayer(bp, 255))) continue;
      if (Math.hypot(player.x - bp.x, player.y - bp.y) < 250) { currentBasePlot = bp; break; }
    }
  }
  nearHideout = !!currentBasePlot;
  const hideEl = document.getElementById('hideoutPrompt');
  if (hideEl) {
    if (currentBasePlot) {
      const ownObj = window.getOwnedPortByPlotId ? getOwnedPortByPlotId(currentBasePlot.id) : null;
      hideEl.textContent = `${ownObj ? '' : ''} ${ownObj ? (ownObj.customBaseName || td(currentBasePlot, 'name')) : `${td(currentBasePlot, 'name')} (Hafen gründen)`} [F / H]`;
      hideEl.classList.add('visible');
    } else hideEl.classList.remove('visible');
  }

  window.nearWololoShrine = !!(game.wololoEnabled && typeof WOLOLO_SHRINE !== 'undefined' && !(game.isMultiplayer) && Math.hypot(player.x - WOLOLO_SHRINE.x, player.y - WOLOLO_SHRINE.y) < 250);
  window.nearGhostEnclave = (game.worldMode === 'mythology') && !(game.isMultiplayer && game.mpMode === 'deathmatch') && Math.hypot(player.x - GHOST_ENCLAVE.x, player.y - GHOST_ENCLAVE.y) < 260;
  const encEl = document.getElementById('enclavePrompt');
  if (encEl) {
    if (window.nearWololoShrine) {
      encEl.textContent = `${td(WOLOLO_SHRINE, 'name')} [F]`;
      encEl.classList.add('visible');
    } else if (window.nearGhostEnclave) {
      const repOk = getPlayerReputationTier(game.reputation || 0).canEnterEnclave || !!(game.captain && game.captain.isGhostCaptain);
      encEl.textContent = repOk ? `${td(GHOST_ENCLAVE, 'name')} [F]` : `${td(GHOST_ENCLAVE, 'name')} ( ≤ -85) [F]`;
      encEl.classList.add('visible');
    } else encEl.classList.remove('visible');
  }

  currentBoardTarget = null;
  currentTalkTarget = null;
  let bestBoardDist = player.specialEquipment === 'boarding_grapnels' ? 155 : 112;
  let bestTalkDist = 260;

  for (let i = ships.length - 1; i >= 0; i--) {
    const s = ships[i];
    if (!s || isShipProtectedByBoarding(s) || isShipProtectedByBoarding(player)) continue;
    const d = Math.hypot(player.x - s.x, player.y - s.y);
    if (d < (player.width + s.width) * 0.9 && player.ramCooldown <= 0 && player.speed > 1.2) {
      player.ramCooldown = 90;
      const hasIronRam = player.specialEquipment === 'eq_corsair_ram';
      const ramDmg = Math.round(player.speed * 14 * (player.maxHull / 280) * (hasIronRam ? 1.70 : 1.0));
      s.hull = Math.max(0, s.hull - ramDmg);
      player.hull = Math.max(10, player.hull - Math.round(ramDmg * (hasIronRam ? 0.09 : 0.25)));
      player.speed *= 0.4; s.speed *= 0.4;
      s.provokedByPlayer = true; game.playerFocusTarget = s;
      SoundFX.play('splinter'); triggerWorldScreenShake(7.5);
      if (window.spawnWaterSplash) spawnWaterSplash((player.x + s.x) * 0.5, (player.y + s.y) * 0.5, 1.15, 'cannon');
      spawnWorldCombatText(s.x, s.y, `RAM -${ramDmg}`, '#fb923c', 15);
      if (s.hull <= 0) sinkWorldShipAtIndex(i, true);
      updateHUD();
    }
  }

  for (const s of [...ships, ...Object.values(window.remotePlayers || {})]) {
    if (!s || s.hull <= 0 || isShipProtectedByBoarding(s)) continue;
    const d = Math.hypot(player.x - s.x, player.y - s.y);
    if (d < bestBoardDist && !s.isRemotePlayer) { bestBoardDist = d; currentBoardTarget = s; }
    if (d < bestTalkDist && !s.isGhost) { bestTalkDist = d; currentTalkTarget = s; }
  }

  const boardEl = document.getElementById('boardPrompt');
  if (currentBoardTarget && !player.inBoardingLock) {
    const kn = isShipIdentifiedByPlayer(currentBoardTarget) ? `"${currentBoardTarget.name}"` : 'Schiff';
    boardEl.textContent = `Entern: ${kn} [B]`;
    boardEl.classList.add('visible');
  } else boardEl.classList.remove('visible');

  const hailEl = document.getElementById('hailPrompt');
  if (hailEl) {
    if (currentTalkTarget && !player.inBoardingLock) {
      const kn = (currentTalkTarget.surrenderedToPlayer || isShipIdentifiedByPlayer(currentTalkTarget))
        ? (currentTalkTarget.captainName || currentTalkTarget.name)
        : 'Fremdes Schiff';
      hailEl.textContent = currentTalkTarget.surrenderedToPlayer
        ? t('tactics.whiteFlagPrompt', { name: kn })
        : `Kontaktanfrage: ${kn} [U]`;
      hailEl.classList.add('visible');
    } else hailEl.classList.remove('visible');
  }

  currentExploreSite = null;
  window.nearAnyCoastForRowboat = null;
  if (!(game.isMultiplayer && game.mpMode === 'deathmatch')) {
    for (const site of EXPLORATION_SITES) {
      if (site.mapBought && (!site.looted || (site.forageLeft || 0) > 0) && Math.hypot(player.x - site.x, player.y - site.y) < 225) {
        currentExploreSite = site; site.discovered = true; break;
      }
    }
    if (!currentExploreSite && !currentPort && !currentVillage && !window.nearHostilePortForSneak) {
      for (let a = 0; a < Math.PI * 2; a += Math.PI / 4) {
        const landHit = getShoalLand(player.x + Math.cos(a) * 145, player.y + Math.sin(a) * 145) ||
                        getCollidingLand(player.x + Math.cos(a) * 145, player.y + Math.sin(a) * 145);
        if (landHit && !landHit.isGhostIsle) { window.nearAnyCoastForRowboat = landHit; break; }
      }
    }
  }

  const expEl = document.getElementById('explorePrompt');
  if (currentExploreSite) {
    expEl.textContent = `${td(currentExploreSite, 'name')} [G]`;
    expEl.classList.add('visible');
  } else if (window.nearHostilePortForSneak) {
    expEl.textContent = `Nach ${window.nearHostilePortForSneak.name} einschleichen [G]`;
    expEl.classList.add('visible');
  } else if (window.nearAnyCoastForRowboat) {
    expEl.textContent = t('rowboatCoastPrompt');
    expEl.classList.add('visible');
  } else expEl.classList.remove('visible');

  const maxAiCap = window.MAX_WORLD_AI_SHIPS || 88;
  if ((!game.isMultiplayer || game.mpMode === 'open_world') && game.time % 70 === 0) {
    if (ships.length < maxAiCap) {
      spawnWorldShip();
    } else if (game.time % 420 === 0) {
      // Generisches Schiff am anderen Kartenende (>10.500 px) gelegentlich frisch auf belebte Seewege rotieren
      const farIdx = ships.findIndex(sh =>
        sh && !sh.namedCaptainId && !sh.isSilverFleet && !sh.isMissionTarget && !sh.isBountyHunter && !sh.isGhost &&
        !sh.provokedByPlayer && !sh.leaderShip && Math.hypot(sh.x - player.x, sh.y - player.y) > 10500
      );
      if (farIdx !== -1) {
        ships.splice(farIdx, 1);
        spawnWorldShip();
      }
    }
  }

  const besiegedPort = PORTS.find(p => p.fortHp < p.maxFortHp && Math.hypot(player.x - p.x, player.y - p.y) < 680);
  const silverFleetProvoked = ships.some(sh => sh.isSilverFleet && sh.provokedByPlayer);
  const hostileCandidates = ships
    .filter(sh => !sh.inBoardingLock && !sh.surrenderAccepted && !sh.surrenderedToPlayer && !(sh.isMerchant && !sh.isSilverFleet && !sh.isMissionTarget) && areShipsHostile(sh, player))
    .sort((a, b) => {
      const prioA = (a.provokedByPlayer || a.isMissionTarget || a.isBountyHunter) ? -2000 : 0;
      const prioB = (b.provokedByPlayer || b.isMissionTarget || b.isBountyHunter) ? -2000 : 0;
      return (Math.hypot(a.x - player.x, a.y - player.y) + prioA) - (Math.hypot(b.x - player.x, b.y - player.y) + prioB);
    });
  const allowedAttackers = new Set();
  for (const cand of hostileCandidates) {
    const bypassCap = (cand.isSilverFleet && silverFleetProvoked) || (besiegedPort && cand.faction === besiegedPort.faction && Math.hypot(cand.x - besiegedPort.x, cand.y - besiegedPort.y) < 750);
    if (bypassCap || allowedAttackers.size < 3) allowedAttackers.add(cand);
  }

  const aiFogMult = 1.0 - ((game.fogIntensity || 0) * 0.42);

  // KI-Schiffe
  for (let i = ships.length - 1; i >= 0; i--) {
    const s = ships[i];
    if (s.hull <= 0 && !s.inBoardingLock) { sinkWorldShipAtIndex(i, !!s.provokedByPlayer); continue; }
    if (s.inBoardingLock) { updateShipPhysics(s, false); continue; }
    s.isFleeing = false;

    const dpToPlayer = Math.hypot(player.x - s.x, player.y - s.y);
    const pureMerchant = s.isMerchant && !s.isSilverFleet && !s.isMissionTarget && !s.isBountyHunter && !s.isGhost;

    // v0.7.12 WEISSE FLAGGE AUF SEE: Schwer zusammengeschossene, unterlegene Haendler / kleine Prisen streichen die Segel!
    if (!s.surrenderedToPlayer && !s.surrenderAccepted && !s.isGhost && !s.isSilverFleet && !s.isBountyHunter && !s.namedCaptainId && !s.mustCaptureOnly && s.provokedByPlayer && dpToPlayer < 520) {
      const hullPct = s.hull / Math.max(1, s.maxHull || 200);
      const outgunned = (player.cannonsPerSide || 3) >= (s.cannonsPerSide || 4);
      const canSurrender = (pureMerchant && (hullPct < 0.38 || ((s.brokenMasts || 0) > 0 && hullPct < 0.56)))
                        || (!pureMerchant && outgunned && hullPct < 0.20 && (s.crew || 10) < (player.crew || 20) * 0.55);
      if (canSurrender) {
        s.surrenderedToPlayer = true;
        s.combatMode = false;
        s.isFleeing = false;
        s.sailStage = 0;
        SoundFX.play('horn');
        spawnWorldCombatText(s.x, s.y - 30, t('tactics.whiteFlagFloat'), '#f8fafc', 15);
        logEvent(`„${s.name}“ streicht die Segel und hisst die weiße Flagge! Gehe längsseits und drücke [U], um Fracht & Lösegeld ohne Enterkampf zu übernehmen.`);
      }
    }
    if (s.surrenderedToPlayer) {
      s.combatMode = false;
      s.sailStage = 0;
      s.speed *= 0.90;
      updateShipPhysics(s, false);
      continue;
    }
    const paroledRetreat = !!(s.surrenderAccepted && !s.provokedByPlayer);
    const merchantScared = paroledRetreat || (pureMerchant && (s.provokedByPlayer || (((game.rep[s.faction] || 0) < -35 || (game.reputation || 0) <= -50) && dpToPlayer < 520 * aiFogMult && player.falseFlag !== s.faction)));

    let target = null;
    let bestDist = (s.isBountyHunter ? 1550 : (s.isGhost ? 1150 : 620)) * aiFogMult;
    if (!pureMerchant && !paroledRetreat && allowedAttackers.has(s) && areShipsHostile(s, player) && !isShipProtectedByBoarding(player)) {
      if (dpToPlayer < bestDist) { bestDist = dpToPlayer; target = player; }
      for (const esc of (player.fleet || [])) {
        const de = Math.hypot(esc.x - s.x, esc.y - s.y);
        if (de < bestDist) { bestDist = de; target = esc; }
      }
    }
    // KI-gegen-KI-Gefechtssuche nur im erweiterten Simulationsradius rund um den Spieler (< 2800 px) berechnen!
    if (!pureMerchant && !paroledRetreat && dpToPlayer < 2800) {
      for (let j = 0; j < ships.length; j++) {
        const sj = ships[j];
        if (i !== j && Math.abs(sj.x - s.x) < bestDist && Math.abs(sj.y - s.y) < bestDist && !isShipProtectedByBoarding(sj) && areShipsHostile(s, sj)) {
          const d = Math.hypot(sj.x - s.x, sj.y - s.y);
          if (d < bestDist) { bestDist = d; target = sj; }
        }
      }
    }

    const aiCaliber = window.getShipCaliberRangeMult ? getShipCaliberRangeMult(s) : 0.88;
    const aiMaxFireRange = Math.round(420 * aiCaliber * aiFogMult);
    const aiOrbitRange   = Math.round(290 * aiCaliber);

    let desiredAngle;
    if (merchantScared) {
      s.isFleeing = true;
      s.combatMode = !paroledRetreat && dpToPlayer < 215 && s.provokedByPlayer;
      let safePort = null, safeDist = Infinity;
      for (const hp of PORTS) {
        if (hp.faction === s.faction) {
          const dh = Math.hypot(hp.x - s.x, hp.y - s.y);
          if (dh > 260 && dh < safeDist) { safeDist = dh; safePort = hp; }
        }
      }
      if (safePort && dpToPlayer > 360) {
        const seaAng = safePort.seaAngle !== undefined ? safePort.seaAngle : 0;
        s.destX = safePort.x + Math.cos(seaAng) * 360;
        s.destY = safePort.y + Math.sin(seaAng) * 360;
        desiredAngle = Math.atan2(s.destY - s.y, s.destX - s.x);
      } else desiredAngle = Math.atan2(s.y - player.y, s.x - player.x);

      if (s.combatMode && dpToPlayer < 210 && !isShipProtectedByBoarding(player)) {
        const toPl = Math.atan2(player.y - s.y, player.x - s.x);
        if (Math.abs(angleDiff(toPl, s.angle - Math.PI / 2)) < 0.40 && s.portFireDelay <= 0) {
          if (fireShipCannonOrBroadside(s, -1, false, false)) s.portFireDelay = 30;
        }
        if (Math.abs(angleDiff(toPl, s.angle + Math.PI / 2)) < 0.40 && s.stbdFireDelay <= 0) {
          if (fireShipCannonOrBroadside(s, 1, false, false)) s.stbdFireDelay = 30;
        }
      }
    } else if (target) {
      s.combatMode = true;
      const toTarget = Math.atan2(target.y - s.y, target.x - s.x);
      desiredAngle = (bestDist < aiOrbitRange && bestDist > 130)
        ? toTarget + s.orbitDir * (Math.PI / 2)
        : (bestDist <= 130 ? toTarget + s.orbitDir * (Math.PI * 0.75) : toTarget);

      if (bestDist < aiMaxFireRange) {
        const useBroadside = s.cannonsPerSide >= 8 && Math.random() < 0.22;
        if (Math.abs(angleDiff(toTarget, s.angle - Math.PI / 2)) < 0.36 && s.portFireDelay <= 0) {
          if (fireShipCannonOrBroadside(s, -1, false, useBroadside)) s.portFireDelay = useBroadside ? 24 : 8;
        }
        if (Math.abs(angleDiff(toTarget, s.angle + Math.PI / 2)) < 0.36 && s.stbdFireDelay <= 0) {
          if (fireShipCannonOrBroadside(s, 1, false, useBroadside)) s.stbdFireDelay = useBroadside ? 24 : 8;
        }
      }
    } else if (s.isCrownSiegeShip && s.siegeTargetPlotId) {
      const bpSiege = BASE_PLOTS.find(b => b.id === s.siegeTargetPlotId);
      const opSiege = window.getOwnedPortByPlotId ? getOwnedPortByPlotId(s.siegeTargetPlotId) : null;
      if (bpSiege && opSiege) {
        const dPlot = Math.hypot(bpSiege.x - s.x, bpSiege.y - s.y);
        const sAng = bpSiege.seaAngle !== undefined ? bpSiege.seaAngle : 0;
        const holdX = bpSiege.x + Math.cos(sAng) * 285;
        const holdY = bpSiege.y + Math.sin(sAng) * 285;
        s.combatMode = true;
        if (dPlot > 345) {
          desiredAngle = Math.atan2(holdY - s.y, holdX - s.x);
        } else {
          const toFort = Math.atan2(bpSiege.y - s.y, bpSiege.x - s.x);
          desiredAngle = toFort + s.orbitDir * (Math.PI * 0.5);
          if ((opSiege.fortHp || 0) > 0 && dPlot < 430) {
            if (Math.abs(angleDiff(toFort, s.angle - Math.PI / 2)) < 0.42 && s.portFireDelay <= 0) {
              if (fireShipCannonOrBroadside(s, -1, false, false)) s.portFireDelay = 16;
            }
            if (Math.abs(angleDiff(toFort, s.angle + Math.PI / 2)) < 0.42 && s.stbdFireDelay <= 0) {
              if (fireShipCannonOrBroadside(s, 1, false, false)) s.stbdFireDelay = 16;
            }
          }
        }
      } else {
        desiredAngle = s.angle;
      }
    } else if (s.leaderShip && ships.includes(s.leaderShip)) {
      s.combatMode = s.leaderShip.combatMode;
      desiredAngle = Math.atan2(s.leaderShip.y + (s.formationOffset ? s.formationOffset.y : 80) - s.y, s.leaderShip.x + (s.formationOffset ? s.formationOffset.x : 80) - s.x);
    } else {
      s.combatMode = false;
      if (Math.hypot(s.destX - s.x, s.destY - s.y) < 360 && !s.isMissionTarget) {
        if (s.isMerchant && s._visitingPlayerPlotId && window.getOwnedPortByPlotId && window.processAiMerchantVisitAtPlayerHarbor) {
          const visitedOp = getOwnedPortByPlotId(s._visitingPlayerPlotId);
          if (visitedOp) processAiMerchantVisitAtPlayerHarbor(s, visitedOp);
          s._visitingPlayerPlotId = null;
        }
        const ownPortsList = (s.isMerchant && Array.isArray(game.ownedPorts)) ? game.ownedPorts : [];
        if (ownPortsList.length > 0 && Math.random() < Math.min(0.42, 0.22 + ownPortsList.length * 0.08)) {
          const pickOp = ownPortsList[Math.floor(Math.random() * ownPortsList.length)];
          const bp = BASE_PLOTS.find(b => b.id === pickOp.foundedPlotId);
          if (bp) {
            const seaAng = bp.seaAngle !== undefined ? bp.seaAngle : 0;
            s.destX = bp.x + Math.cos(seaAng) * 260;
            s.destY = bp.y + Math.sin(seaAng) * 260;
            s._visitingPlayerPlotId = pickOp.foundedPlotId;
          }
        } else {
          const nextPort = PORTS[Math.floor(Math.random() * PORTS.length)];
          const seaAng = nextPort.seaAngle !== undefined ? nextPort.seaAngle : 0;
          s.destX = nextPort.x + Math.cos(seaAng) * 420;
          s.destY = nextPort.y + Math.sin(seaAng) * 420;
          s._visitingPlayerPlotId = null;
        }
      }
      desiredAngle = Math.atan2(s.destY - s.y, s.destX - s.x);
    }

    // Performance-LOD für KI-Ausweichfühler:
    // - Schiffe > 3000 px weit weg prüfen nur 1 schnellen Bug-Punkt alle 4 Ticks
    // - Schiffe in Spielernähe staffeln den vollen 15-Strahlen-Scan auf jeden 3. Tick und cachen den Ausweichwinkel!
    if (dpToPlayer > 3000) {
      if (((i + game.time) & 3) === 0) {
        const px = s.x + Math.cos(s.angle) * 230, py = s.y + Math.sin(s.angle) * 230;
        const lh = getCollidingLand(px, py);
        s._cachedAvoidAng = lh ? Math.atan2(s.y - lh.cy, s.x - lh.cx) : null;
      }
      if (s._cachedAvoidAng !== null && s._cachedAvoidAng !== undefined) desiredAngle = s._cachedAvoidAng;
    } else {
      if ((i + game.time) % 3 === 0 || s._cachedAvoidAng === undefined) {
        const feelerAngles = [0, -0.48, 0.48, -0.95, 0.95];
        let avoidX = 0, avoidY = 0, foundHazard = false;
        for (const fa of feelerAngles) {
          const probeAng = s.angle + fa;
          for (const dist of [150, 260, 390]) {
            const px = s.x + Math.cos(probeAng) * dist, py = s.y + Math.sin(probeAng) * dist;
            const landHit = getCollidingLand(px, py) || (!s.isGhost && getShoalLand(px, py));
            if (landHit) {
              const awayAng = Math.atan2(s.y - landHit.cy, s.x - landHit.cx);
              avoidX += Math.cos(awayAng) * (440 / dist); avoidY += Math.sin(awayAng) * (440 / dist);
              foundHazard = true;
            }
            if (!s.isGhost) {
              const reefHit = getCollidingCoralReef(px, py, 35);
              if (reefHit) {
                const awayReef = Math.atan2(s.y - reefHit.y, s.x - reefHit.x);
                avoidX += Math.cos(awayReef) * (480 / dist); avoidY += Math.sin(awayReef) * (480 / dist);
                foundHazard = true;
              }
              for (const wp of whirlpools) {
                if (Math.hypot(px - wp.x, py - wp.y) < wp.r + 55) {
                  const awayWp = Math.atan2(s.y - wp.y, s.x - wp.x);
                  avoidX += Math.cos(awayWp) * (500 / dist); avoidY += Math.sin(awayWp) * (500 / dist);
                  foundHazard = true;
                }
              }
            }
          }
        }
        s._cachedAvoidAng = foundHazard ? Math.atan2(avoidY, avoidX) : null;
      }
      if (s._cachedAvoidAng !== null && s._cachedAvoidAng !== undefined) desiredAngle = s._cachedAvoidAng;
    }

    const diff = angleDiff(desiredAngle, s.angle);
    const maxTurn = Math.min(0.016, s.baseTurnRate * (0.6 + 0.4 * Math.max(0.2, s.crew / s.maxCrew)));
    s.angularVel += (Math.sign(diff) * Math.min(maxTurn, Math.abs(diff)) - s.angularVel) * 0.075;
    s.angle += s.angularVel;
    updateShipPhysics(s, false);
    if (s.hull <= 0 && !s.inBoardingLock) {
      sinkWorldShipAtIndex(i, !!s.provokedByPlayer);
    }
  }

  // Projektile & Kanonenkugel-Wassergischt!
  for (let i = bullets.length - 1; i >= 0; i--) {
    const b = bullets[i];
    b.x += b.vx; b.y += b.vy; b.spin += 0.22; b.life--;
    const hRad = b.hitRadius || b.radius || 3.5;

    let hitStructure = false;
    for (const p of activePorts) {
      if (!(game.isMultiplayer && game.mpMode === 'deathmatch') && b.ownerFaction === 'player' && p.fortHp > 0 && (p.sackCooldown || 0) <= 0 && Math.hypot(b.x - p.x, b.y - p.y) < 75) {
        p._playerSiegeTick = game.time;
        const fDmg = b.damage * b.hullMult * (b.isGhostShot ? 1.25 : 1.0);
        const wasFortAlive = p.fortHp > 0;
        p.fortHp = Math.max(0, p.fortHp - fDmg);
        if (wasFortAlive && p.fortHp <= 0) {
          p.productionDisruptedDays = Math.max(p.productionDisruptedDays || 0, 2);
          logEvent(`Die Festung von ${p.name} liegt in Trümmern – umliegende Plantagen & Manufakturen stellen die Produktion vorübergehend ein!`);
        }
        game.rep[p.faction] = Math.max(-100, (game.rep[p.faction] || 0) - 3);
        SoundFX.play('hit');
        spawnWorldCombatText(b.x, b.y, `-${Math.round(fDmg)}`, '#f59e0b', 14);
        bullets.splice(i, 1); hitStructure = true;
        break;
      }
      if (!(game.isMultiplayer && game.mpMode === 'deathmatch') && p.hasLighthouse && p.lighthouseX !== undefined && Math.hypot(b.x - p.lighthouseX, b.y - p.lighthouseY) < 32) {
        if (b.ownerFaction === 'player' && p.lighthouseHp > 0) {
          const lDmg = Math.max(4, Math.round(b.damage * b.hullMult));
          p.lighthouseHp = Math.max(0, p.lighthouseHp - lDmg);
          SoundFX.play('hit');
          spawnWorldCombatText(b.x, b.y, p.lighthouseHp <= 0 ? `ZERSTÖRT!` : `-${lDmg}`, '#fde047', 13.5);
          if (p.lighthouseHp <= 0) logEvent(`Der Leuchtturm von ${p.name} liegt in Trümmern – sein Nachtfeuer ist erloschen!`);
        }
        bullets.splice(i, 1); hitStructure = true;
        break;
      }
    }
    if (!hitStructure && b.ownerFaction !== 'player' && Array.isArray(game.ownedPorts)) {
      const hitOp = game.ownedPorts.find(op => {
        if ((op.fortHp || 0) <= 0) return false;
        const bp = BASE_PLOTS.find(x => x.id === op.foundedPlotId);
        return bp && Math.hypot(b.x - bp.x, b.y - bp.y) < 72;
      });
      const ownPlot = hitOp ? BASE_PLOTS.find(bp => bp.id === hitOp.foundedPlotId) : null;
      if (hitOp && ownPlot) {
        const bDmg = Math.max(4, Math.round(b.damage * b.hullMult));
        hitOp.fortHp = Math.max(0, hitOp.fortHp - bDmg);
        spawnWorldCombatText(b.x, b.y, `-${bDmg}`, '#ef4444', 13);
        bullets.splice(i, 1); hitStructure = true;
      }
    }
    if (hitStructure) continue;

    const hitLand = getCollidingLand(b.x, b.y, true);
    if (hitLand || b.life <= 0) {
      if (!hitLand && window.spawnWaterSplash) {
        const splashKind = b.ammoType === 'grape' ? 'small' : ((b.isHeavyCaliber || (b.damage || 14) >= 28) ? 'heavy' : 'cannon');
        const splashScale = b.ammoType === 'grape' ? 0.48 : Math.min(1.40, 0.72 + (b.damage || 14) * 0.015);
        spawnWaterSplash(b.x, b.y, splashScale, splashKind);
        if (Math.hypot(b.x - player.x, b.y - player.y) < 620 && Math.random() < (b.ammoType === 'grape' ? 0.18 : 0.45)) {
          SoundFX.play('splash');
        }
      } else {
        for (let sp = 0; sp < 3; sp++) {
          particles.push({ x: b.x, y: b.y, vx: (Math.random() - 0.5) * 2.0, vy: (Math.random() - 0.5) * 2.0, life: 14 + sp * 3, maxLife: 24, size: 3.0, color: '#d97706' });
        }
      }
      bullets.splice(i, 1);
      continue;
    }

    if (b.ownerFaction !== 'player' && !isShipProtectedByBoarding(player) && hitRotatedShip(b.x, b.y, hRad, player, 0.75)) {
      applyProjectileDamage(player, b);
      bullets.splice(i, 1);
      if (player.hull <= 0) handlePlayerDefeatOrRansom('Dein Flaggschiff wurde im Kanonenhagel versenkt!');
      continue;
    }

    let hitEscort = false;
    for (let eIdx = (player.fleet || []).length - 1; eIdx >= 0; eIdx--) {
      const esc = player.fleet[eIdx];
      if (b.ownerFaction !== 'player' && hitRotatedShip(b.x, b.y, hRad, esc, 0.82)) {
        applyProjectileDamage(esc, b);
        bullets.splice(i, 1); hitEscort = true;
        if (esc.hull <= 0) handleEscortShipSinking(eIdx);
        break;
      }
    }
    if (hitEscort) continue;

    let hitMonster = false;
    for (let m = seaMonsters.length - 1; m >= 0; m--) {
      const mon = seaMonsters[m];
      if (Math.hypot(b.x - mon.x, b.y - mon.y) < 38) {
        mon.hull -= b.damage;
        spawnWorldCombatText(mon.x, mon.y, `-${Math.round(b.damage)}`, '#6ee7b7', 14);
        bullets.splice(i, 1); hitMonster = true;
        if (mon.hull <= 0) {
          if (window.spawnWaterSplash) spawnWaterSplash(mon.x, mon.y, 1.6, 'heavy');
          flotsam.push({ x: mon.x, y: mon.y, gold: 450, goodId: 'spices', goodAmt: 10, foodBonus: 6, rumBonus: 3, survivors: 0, faction: 'pirates', life: 1800 });
          grantCaptainXP(90, '+450 G!');
          seaMonsters.splice(m, 1);
        }
        break;
      }
    }
    if (hitMonster) continue;

    let hitRemote = false;
    for (const rp of Object.values(window.remotePlayers || {})) {
      if (b.owner === rp || isShipProtectedByBoarding(rp)) continue;
      if (hitRotatedShip(b.x, b.y, hRad, rp, 0.85)) {
        if (b.ownerFaction === 'player') {
        game.stats = game.stats || {};
        game.stats.cannonHits = (game.stats.cannonHits || 0) + 1;
        SoundFX.play(b.damage > 16 ? 'splinter' : 'hit');
      }
        for (let k = 0; k < 5; k++) {
          particles.push({
            x: b.x, y: b.y, vx: (Math.random() - 0.5) * 4.5, vy: (Math.random() - 0.5) * 4.5,
            life: 16 + Math.random() * 10, maxLife: 26, size: 2.6,
            color: b.isGhostShot ? '#34d399' : '#f59e0b', isGlow: k < 2
          });
        }
        bullets.splice(i, 1); hitRemote = true;
        break;
      }
    }
    if (hitRemote) continue;

    for (let j = ships.length - 1; j >= 0; j--) {
      const s = ships[j];
      if (b.owner === s || isShipProtectedByBoarding(s)) continue;
      if (hitRotatedShip(b.x, b.y, hRad, s, 0.88)) {
        applyProjectileDamage(s, b);
        bullets.splice(i, 1);
        if (s.hull <= 0) {
          sinkWorldShipAtIndex(j, b.ownerFaction === 'player');
        }
        break;
      }
    }
  }

  for (let i = flotsam.length - 1; i >= 0; i--) {
    const f = flotsam[i];
    if ((f.pickupDelay || 0) > 0) f.pickupDelay--;
    const blockedByCooldown = ((f.pickupDelay || 0) > 0) || (f.isJettisonedCargo && (player.jettisonPickupCooldown || 0) > 0);
    const dist = Math.hypot(player.x - f.x, player.y - f.y);
    if (!blockedByCooldown && dist < 175) { f.x += ((player.x - f.x) / dist) * 5.5; f.y += ((player.y - f.y) / dist) * 5.5; }
    if (!blockedByCooldown && dist < player.width + 22) {
      const wasTutCrate = !!f.isTutorialCrate;
      if (f.isBottleMessage && window.openMessageInABottleModal) {
        const bottleObj = f;
        flotsam.splice(i, 1);
        openMessageInABottleModal(bottleObj);
        updateHUD();
        continue;
      }
      if (f.isMissionRescue && game.activeMission && game.activeMission.type === 'rescue') {
        const ms = game.activeMission;
        game.gold += ms.rewardGold;
        game.rankPts[ms.faction] = (game.rankPts[ms.faction] || 0) + ms.rewardRankPts;
        game.rep[ms.faction] = Math.min(100, game.rep[ms.faction] + ms.rewardRep);
        SoundFX.play('coin');
        grantCaptainXP(ms.rewardXp, `+${ms.rewardGold} !`);
        game.activeMission = null;
        flotsam.splice(i, 1); updateHUD(); continue;
      }
      game.gold += f.gold;
      let freeSpace = Math.max(0, Math.floor(getMaxCargo() - getCargoTotal()));
      const takenGood = Math.min(freeSpace, f.goodAmt);
      if (takenGood > 0) { player.cargo[f.goodId] = (player.cargo[f.goodId] || 0) + takenGood; freeSpace -= takenGood; }
      const takenFood = Math.min(freeSpace, f.foodBonus || 0);
      if (takenFood > 0) { player.cargo.food += takenFood; freeSpace -= takenFood; }
      const takenRum = Math.min(freeSpace, f.rumBonus || 0);
      if (takenRum > 0) { player.cargo.rum += takenRum; freeSpace -= takenRum; }

      SoundFX.play('coin');
      spawnWorldCombatText(player.x, player.y - 16, `+${f.gold} `, '#ffd700', 14);
      flotsam.splice(i, 1);
      if (wasTutCrate && window.updateHornigoldTutorialProgress) updateHornigoldTutorialProgress();
      updateHUD(); continue;
    }
    f.life--;
    if (f.life <= 0) flotsam.splice(i, 1);
  }

  // Seltene treibende Flaschenpost auf offener See (max. 1 gleichzeitig in Spielernähe)
  if (!game.isMultiplayer && (game.time || 0) > 600 && (game.time % 420 === 0)) {
    const hasBottleActive = flotsam.some(f => f.isBottleMessage);
    if (!hasBottleActive && Math.random() < 0.085) {
      const ang = player.angle + (Math.random() - 0.5) * 1.45;
      const distSp = 540 + Math.random() * 480;
      const bx = player.x + Math.cos(ang) * distSp;
      const by = player.y + Math.sin(ang) * distSp;
      const wb = getActiveWorldBounds();
      const onLand = window.getCollidingLand && getCollidingLand(bx, by);
      const nearP = PORTS.some(p => Math.hypot(bx - p.x, by - p.y) < 380);
      if (!onLand && !nearP && bx > 400 && bx < wb.w - 400 && by > 400 && by < wb.h - 400) {
        flotsam.push({
          x: bx, y: by,
          gold: 0, goodId: 'rum', goodAmt: 0,
          isBottleMessage: true,
          bottleSeed: Math.floor(Math.random() * 99999),
          life: 6400
        });
        logEvent(t('bottle.spottedLog'));
      }
    }
  }

  if (particles.length > 340) {
    particles.splice(0, particles.length - 340);
  }
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.x += p.vx; p.y += p.vy;
    if (p.grow) p.size += p.grow;
    p.life--;
    if (p.life <= 0) {
      const lastIdx = particles.length - 1;
      if (i !== lastIdx) particles[i] = particles[lastIdx];
      particles.pop();
    }
  }

  const wx = Math.cos(wind.angle) * (2.2 * wind.speed), wy = Math.sin(wind.angle) * (2.2 * wind.speed);
  for (const s of windStreaks) { s.x = (s.x + wx + wb.w) % wb.w; s.y = (s.y + wy + wb.h) % wb.h; }

  if (awayActive) {
    updateAwayPartyPrompts();
  }

  if (window.updateLiveHUD) updateLiveHUD();
};

function updateAwayPartyOverland() {
  const ap = game.awayParty;
  if (!ap || !ap.active) return;

  const ct = window.getCurrentCameraTransform ? getCurrentCameraTransform() : { rot: 0 };
  let inX = 0, inY = 0;
  if (!isAnyModalOverlayOpen()) {
    if (keys['w'] || keys['arrowup'])    inY -= 1;
    if (keys['s'] || keys['arrowdown'])  inY += 1;
    if (keys['a'] || keys['arrowleft'])  inX -= 1;
    if (keys['d'] || keys['arrowright']) inX += 1;
  }

  let moveX = 0, moveY = 0;
  const walkSpeed = 2.55;

  if (inX !== 0 || inY !== 0) {
    ap.moveTarget = null;
    const len = Math.hypot(inX, inY) || 1;
    const sx = inX / len, sy = inY / len;
    const cosR = Math.cos(-ct.rot), sinR = Math.sin(-ct.rot);
    moveX = (sx * cosR - sy * sinR) * walkSpeed;
    moveY = (sx * sinR + sy * cosR) * walkSpeed;
  } else if (ap.moveTarget) {
    const dx = ap.moveTarget.x - ap.x, dy = ap.moveTarget.y - ap.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 8) {
      ap.moveTarget = null;
    } else {
      moveX = (dx / dist) * walkSpeed;
      moveY = (dy / dist) * walkSpeed;
    }
  }

  if (Math.abs(moveX) > 0.01 || Math.abs(moveY) > 0.01) {
    ap.angle = Math.atan2(moveY, moveX);
    const nx = ap.x + moveX;
    const ny = ap.y + moveY;

    if (getCollidingLand(nx, ny, true)) {
      ap.x = nx;
      ap.y = ny;
      ap.vx = moveX;
      ap.vy = moveY;
      ap.stepDist = (ap.stepDist || 0) + Math.hypot(moveX, moveY);
    } else if (getCollidingLand(nx, ap.y, true)) {
      ap.x = nx; ap.vx = moveX; ap.vy = 0;
    } else if (getCollidingLand(ap.x, ny, true)) {
      ap.y = ny; ap.vx = 0; ap.vy = moveY;
    } else {
      ap.vx = 0; ap.vy = 0; ap.moveTarget = null;
    }

    if (game.time % 12 === 0 && typeof fowGrid !== 'undefined') {
      const sightR = 850;
      const cellR = Math.ceil(sightR / FOW_CELL);
      const cCol = Math.floor(ap.x / FOW_CELL), cRow = Math.floor(ap.y / FOW_CELL);
      for (let r = Math.max(0, cRow - cellR); r <= Math.min(FOW_ROWS - 1, cRow + cellR); r++) {
        for (let c = Math.max(0, cCol - cellR); c <= Math.min(FOW_COLS - 1, cCol + cellR); c++) {
          if (Math.hypot(c * FOW_CELL + 75 - ap.x, r * FOW_CELL + 75 - ap.y) <= sightR) {
            fowGrid[r * FOW_COLS + c] = 1;
          }
        }
      }
    }

    if ((ap.encounterCooldown || 0) > 0) ap.encounterCooldown--;
    if ((ap.stepDist || 0) >= 720 && (ap.encounterCooldown || 0) <= 0) {
      ap.stepDist = 0;
      const nearAnyTown = PORTS.some(p => Math.hypot(ap.x - p.x, ap.y - p.y) < 380);
      const nearBeach = Math.hypot(ap.x - ap.beachX, ap.y - ap.beachY) < 220;
      if (!nearAnyTown && !nearBeach && Math.random() < 0.58 && window.triggerRandomOverlandEncounter) {
        triggerRandomOverlandEncounter();
      }
    }
  } else {
    ap.vx = 0;
    ap.vy = 0;
  }
}

function updateAwayPartyPrompts() {
  const ap = game.awayParty;
  if (!ap || !ap.active) return;

  ['dockPrompt', 'boardPrompt', 'hailPrompt', 'siegePrompt'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.classList.remove('visible');
  });

  window.nearOverlandPort = null;
  window.nearOverlandWonder = null;
  window.nearOverlandSite = null;
  currentPort = null;
  currentVillage = null;
  currentBasePlot = null;

  for (const p of PORTS) {
    const landCenterX = p.x - Math.cos(p.seaAngle || 0) * 110;
    const landCenterY = p.y - Math.sin(p.seaAngle || 0) * 110;
    if (Math.hypot(ap.x - landCenterX, ap.y - landCenterY) < 235 || Math.hypot(ap.x - p.x, ap.y - p.y) < 250) {
      window.nearOverlandPort = p;
      break;
    }
  }

  for (const fv of FISHING_VILLAGES) {
    if (Math.hypot(ap.x - fv.x, ap.y - fv.y) < 175) { currentVillage = fv; break; }
  }

  if (typeof DISCOVERY_WONDERS !== 'undefined') {
    for (const dw of DISCOVERY_WONDERS) {
      if (!game.discoveries.found[dw.id] && Math.hypot(ap.x - dw.x, ap.y - dw.y) < 155) {
        window.nearOverlandWonder = dw;
        break;
      }
    }
  }

  for (const site of EXPLORATION_SITES) {
    if (site.mapBought && (!site.looted || (site.forageLeft || 0) > 0) && Math.hypot(ap.x - site.x, ap.y - site.y) < 175) {
      window.nearOverlandSite = site;
      break;
    }
  }

  const vilEl = document.getElementById('villagePrompt');
  if (vilEl) {
    if (currentVillage) {
      vilEl.textContent = `${currentVillage.isVoodooVillage ? '' : ''} ${td(currentVillage, 'name')} betreten [F]`;
      vilEl.className = `prompt-btn ${currentVillage.isVoodooVillage ? 'voodoo' : 'explore'} visible`;
    } else vilEl.classList.remove('visible');
  }

  const nearReturnBeach = Math.hypot(ap.x - ap.beachX, ap.y - ap.beachY) < 135 || Math.hypot(ap.x - player.x, ap.y - player.y) < 195;
  const expEl = document.getElementById('explorePrompt');
  if (expEl) {
    if (nearReturnBeach) {
      expEl.textContent = `An Bord von "${player.shipName}" zurückkehren [G / F]`;
      expEl.classList.add('visible');
    } else if (window.nearOverlandWonder) {
      expEl.textContent = `Landmarke untersuchen: ${tr(window.nearOverlandWonder.name_de, window.nearOverlandWonder.name_en)} [G / F]`;
      expEl.classList.add('visible');
    } else if (window.nearOverlandSite) {
      expEl.textContent = `Schatzort erkunden: ${td(window.nearOverlandSite, 'name')} [G / F]`;
      expEl.classList.add('visible');
    } else if (window.nearOverlandPort) {
      const hostile = (game.rep[window.nearOverlandPort.faction] || 0) < -30;
      expEl.textContent = hostile
        ? `${window.nearOverlandPort.name} über Landseite einschleichen (${getSmuggleCarryCap()} ) [G / F]`
        : `${window.nearOverlandPort.name} durch das Landtor betreten [G / F]`;
      expEl.classList.add('visible');
    } else {
      expEl.textContent = `Landtrupp (${ap.size} Mann) • Strand-Rückkehr bei Beiboot`;
      expEl.classList.add('visible');
    }
  }
}