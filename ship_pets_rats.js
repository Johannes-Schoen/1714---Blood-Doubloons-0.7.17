// ============================================================================
// ship_pets_rats.js - 1714 - Blood and Doubloons (v0.2.0 Modul 1)
//   - 4 Schiffstiere (Katze, Hund, Papagei, Rabe) inkl. aktivem Raben-Radar
//   - Dynamische 1869-Rattenpopulation (Flaggschiff & Begleitschiffe) mit
//     exponentiellem Wachstum, Proviantfraß, Warenschäden & Katzen/Rattenfänger-Jagd
//   - Teil-Entlassung der Mannschaft (Heuer schonen im Hafen & auf See)
//   - Über-Bord-Werfen mit Schwimmphysik & 5-Sekunden-Aufnahmesperre!
// ============================================================================

window.SHIP_PET_DEFS = [
  {
    id: 'pet_cat',
    icon: '🐈',
    price: 95,
    name_de: 'Getigerte Schiffskatze',
    name_en: 'Tabby Ship’s Cat',
    short_de: 'Schiffskatze',
    short_en: 'Ship’s Cat',
    desc_de: 'Unermüdliche Jägerin im Zwischendeck: Dezimiert täglich die Rattenplage (-2.6 Ratten/Tag), bremst deren Vermehrung um 45% und schützt Vorräte.',
    desc_en: 'Tireless mouser: Reduces rat population daily (-2.6/day) and slows rat breeding by 45%.',
    mods: { ratKillPower: 2.6, ratGrowthDamp: 0.45, moraleRegen: 0.08 }
  },
  {
    id: 'pet_dog',
    icon: '🐕',
    price: 135,
    name_de: 'Treuer Bordhund (Mastiff)',
    name_en: 'Loyal Sea Mastiff',
    short_de: 'Bordhund',
    short_en: 'Sea Dog',
    desc_de: 'Liebling der Wache & furchtlos beim Entern: +0.28 Moral-Erholung, +10% Enter-Nahkampf und +1.0 Rattenjagd/Tag.',
    desc_en: 'Crew favorite & fearless in boarding: +0.28 morale regen, +10% boarding melee & +1.0 rat hunting.',
    mods: { moraleRegen: 0.28, boardingMeleeBonus: 0.10, ratKillPower: 1.0 }
  },
  {
    id: 'pet_parrot',
    icon: '🦜',
    price: 165,
    name_de: 'Bunter Kontor-Papagei (Ara)',
    name_en: 'Colorful Merchant Macaw',
    short_de: 'Papagei',
    short_en: 'Macaw',
    desc_de: 'Schmeichelt Gouverneuren & Kaufleuten: +8% bessere Ein- & Verkaufspreise im Kontor und +0.12 Moral-Erholung.',
    desc_en: 'Charms governors & merchants: +8% better trade prices in counting houses and +0.12 morale regen.',
    mods: { tradeBonus: 0.08, moraleRegen: 0.12 }
  },
  {
    id: 'pet_raven',
    icon: '🦅',
    price: 185,
    name_de: 'Wachsamer Ausguck-Rabe',
    name_en: 'Watchful Crow’s-Nest Raven',
    short_de: 'Ausguck-Rabe',
    short_en: 'Lookout Raven',
    desc_de: 'Kreist hoch über dem Hauptmast: +22% Sichtweite & krächzt sofort mit Richtungsangabe, wenn Naturwunder, Schatzbuchten oder Treibgut nahe sind!',
    desc_en: 'Circles high above the mainmast: +22% sight range & alerts you with compass direction to nearby wonders, treasures & flotsam!',
    mods: { sightMult: 0.22, spyglassSpeed: 0.18, ravenScout: 1 }
  }
];

window.ensureShipPetsAndRatsState = function() {
  if (!window.player || !window.game) return;
  if (player.rats === undefined || !Number.isFinite(player.rats)) player.rats = 0.85;
  player.ownedPets = player.ownedPets || [];
  if (player.activePet === undefined) player.activePet = null;
  if (player.jettisonPickupCooldown === undefined) player.jettisonPickupCooldown = 0;
  player._pendingJettisonDrops = player._pendingJettisonDrops || [];

  (player.fleet || []).forEach(esc => {
    if (esc.rats === undefined || !Number.isFinite(esc.rats)) esc.rats = 0.45;
    if (esc.activePet === undefined) esc.activePet = null;
  });
};

window.getActiveShipPetDef = function(shipObj = null) {
  const target = shipObj || window.player;
  if (!target || !target.activePet) return null;
  return SHIP_PET_DEFS.find(p => p.id === target.activePet) || null;
};

window.buyOrEquipShipPet = function(petId, targetEscortUid = null) {
  ensureShipPetsAndRatsState();
  const def = SHIP_PET_DEFS.find(p => p.id === petId);
  if (!def) return;

  if (!player.ownedPets.includes(petId)) {
    if (game.gold < def.price) {
      logEvent(`⚠️ Nicht genug Gold für ${td(def, 'name')} (${def.price} 🪙 benötigt)!`);
      return;
    }
    game.gold -= def.price;
    player.ownedPets.push(petId);
    SoundFX.play('coin');
    logEvent(`${def.icon} ${td(def, 'name')} erworben und an Bord genommen!`);
  } else {
    SoundFX.play('card');
  }

  let targetShip = player;
  if (targetEscortUid) {
    const found = (player.fleet || []).find(e => e.uid === targetEscortUid);
    if (found) targetShip = found;
  }

  if (targetShip.activePet === petId) {
    targetShip.activePet = null;
  } else {
    if (player !== targetShip && player.activePet === petId) player.activePet = null;
    (player.fleet || []).forEach(e => { if (e !== targetShip && e.activePet === petId) e.activePet = null; });
    targetShip.activePet = petId;
  }

  recalcPlayerDerivedStats();
  updateHUD();
  if (document.getElementById('portOverlay').classList.contains('active') && window.renderPortModal) renderPortModal();
  if (document.getElementById('villageOverlay').classList.contains('active') && window.renderVillageModal) renderVillageModal();
  if (document.getElementById('shipInvOverlay').classList.contains('active') && window.renderShipInventoryModal) renderShipInventoryModal();
};

window.getRatStatusInfo = function(ratsVal) {
  const r = Math.max(0, Number(ratsVal) || 0);
  if (r < 2.0)  return { level: 0, color: '#4ade80', label_de: 'Kaum Ratten',      label_en: 'Minimal Rats' };
  if (r < 7.0)  return { level: 1, color: '#a3e635', label_de: 'Leichter Befall',  label_en: 'Light Activity' };
  if (r < 16.0) return { level: 2, color: '#facc15', label_de: 'Nager im Raum',    label_en: 'Hold Infested' };
  if (r < 30.0) return { level: 3, color: '#fb923c', label_de: 'Starke Plage!',    label_en: 'Heavy Plague!' };
  return               { level: 4, color: '#ef4444', label_de: 'Ratten-Invasion!', label_en: 'Rat Swarm!' };
};

window.getFleetTotalRats = function() {
  ensureShipPetsAndRatsState();
  let sum = player.rats || 0;
  (player.fleet || []).forEach(e => { sum += (e.rats || 0); });
  return Math.round(sum * 100) / 100;
};

window.getEffectiveFleetRatPressure = function() {
  if (!window.player) return 0;
  const flagRats = (player.isGhostShip || (window.game && game.captain && game.captain.isGhostCaptain))
    ? 0
    : Math.max(0, Number(player.rats) || 0);
  const escortRatsWeighted = (player.fleet || []).reduce((sum, esc) => {
    if (esc.isGhost) return sum;
    return sum + Math.max(0, Number(esc.rats) || 0) * 0.5;
  }, 0);
  return Math.round((flagRats + escortRatsWeighted) * 100) / 100;
};

window.updateDailyShipRats = function() {
  if (!window.player || !window.game) return;
  ensureShipPetsAndRatsState();
  const isGhostFlagship = !!(player.isGhostShip || (game.captain && game.captain.isGhostCaptain));
  if (isGhostFlagship) {
    player.rats = 0;
  }

  const mods = getOfficerModifiers();
  const hasCatcher = hasOfficerRole('rat_catcher');
  const edibleStores = (player.cargo.food || 0) + (player.cargo.sugar || 0) * 1.2 + (player.cargo.spices || 0) * 0.6 + (player.cargo.coffee || 0) * 0.5;
  const maxCarryingCap = Math.max(18, Math.min(95, 16 + edibleStores * 1.35 + (player.baseCargoCap || 60) * 0.35));

  const petDef = getActiveShipPetDef(player);
  const growthDamp = (petDef && petDef.mods && petDef.mods.ratGrowthDamp) ? (1 - petDef.mods.ratGrowthDamp) : 1.0;

  if (!isGhostFlagship) {
    const cur = Math.max(0, player.rats || 0);
    const foodAttraction = edibleStores > 4 ? 0.22 : 0.06;
    const baseExpRate = (0.18 + Math.min(0.10, edibleStores * 0.004)) * growthDamp;
    const logisticFactor = Math.max(0, 1 - (cur / maxCarryingCap));
    const grown = cur <= 0.08
      ? (Math.random() < (0.28 * growthDamp) ? 0.35 : 0)
      : (cur * baseExpRate * logisticFactor + foodAttraction * growthDamp);

    const totalKillPower = (mods.ratKillPower || 0);
    const hunted = totalKillPower > 0 ? totalKillPower * (0.45 + Math.min(1.15, cur / 8)) : 0;

    let nextRats = Math.max(0, Math.min(maxCarryingCap, cur + grown - hunted));
    if (nextRats < 0.05 && totalKillPower >= 2.0) nextRats = 0;
    player.rats = Math.round(nextRats * 100) / 100;
  }

  (player.fleet || []).forEach(esc => {
    if (esc.isGhost) { esc.rats = 0; return; }
    const ePet = getActiveShipPetDef(esc);
    const eDamp = (ePet && ePet.mods && ePet.mods.ratGrowthDamp) ? (1 - ePet.mods.ratGrowthDamp) : 1.0;
    const eKill = ((ePet && ePet.mods && ePet.mods.ratKillPower) || 0) + (hasCatcher ? 1.4 : 0);
    const eCur = Math.max(0, esc.rats || 0);
    const eNext = Math.max(0, Math.min(45, eCur + (eCur * 0.15 * eDamp + 0.08) - eKill * 0.7));
    esc.rats = Math.round((eNext < 0.05 && eKill > 1 ? 0 : eNext) * 100) / 100;
  });

  // Effektive Rattenbelastung der Flotte: Flaggschiff (100%) + Begleitschiffe (je 50% Gewichtung)
  const escortRatsWeighted = (player.fleet || []).reduce((sum, esc) => sum + (esc.isGhost ? 0 : Math.max(0, esc.rats || 0) * 0.5), 0);
  const effRats = Math.round(((player.rats || 0) + escortRatsWeighted) * 100) / 100;
  if (effRats >= 3.5) {
    const protection = hasCatcher ? 0.55 : 1.0;
    const eatenFood = Math.round(Math.min(player.cargo.food || 0, (effRats * 0.055) * protection) * 10) / 10;
    if (eatenFood >= 0.2) {
      player.cargo.food = Math.max(0, Math.round(((player.cargo.food || 0) - eatenFood) * 10) / 10);
      if (effRats >= 9.0) {
        logEvent(`🐀 Rattenplage (${effRats.toFixed(1)}): Die Nager haben ${eatenFood.toFixed(1)}× 🍖 Proviant vertilgt!`);
      }
    }

    if (effRats >= 8.0) {
      const spoilChance = Math.min(0.55, ((effRats - 6.0) * 0.022) * protection);
      if (Math.random() < spoilChance) {
        const vulnerableIds = ['sugar', 'cotton', 'canvas', 'silk', 'spices', 'coffee', 'tobacco'];
        const stocked = vulnerableIds.filter(gid => Math.floor(player.cargo[gid] || 0) >= 1);
        if (stocked.length > 0) {
          const hitId = stocked[Math.floor(Math.random() * stocked.length)];
          const gObj = GOODS.find(g => g.id === hitId);
          player.cargo[hitId] = Math.max(0, player.cargo[hitId] - 1);
          logEvent(`🐀 Rattenfraß im Laderaum! 1× ${gObj ? td(gObj, 'name') : hitId} wurde zernagt und unbrauchbar!`);
        }
      }
    }
  }
};

window.fumigateShipInPort = function(cost = 45) {
  ensureShipPetsAndRatsState();
  if (game.gold < cost) return;
  game.gold -= cost;
  player.rats = 0;
  (player.fleet || []).forEach(e => { e.rats = 0; });
  SoundFX.play('coin');
  logEvent('🪣 Schwefel-Ausräucherung durchgeführt: Alle Ratten aus der Bilge vertrieben!');
  updateHUD();
  if (document.getElementById('portOverlay').classList.contains('active') && window.renderPortModal) renderPortModal();
  if (document.getElementById('shipInvOverlay').classList.contains('active') && window.renderShipInventoryModal) renderShipInventoryModal();
};

let _ravenLastAlertTick = -9999;

function compassDirLabelFromAngle(rad) {
  const deg = (((rad * 180 / Math.PI) % 360) + 360) % 360;
  const dirs = ['Ost', 'Südost', 'Süd', 'Südwest', 'West', 'Nordwest', 'Nord', 'Nordost'];
  return dirs[Math.round(deg / 45) % 8];
}

window.updateRavenLookoutHints = function() {
  if (!window.game || !window.player || isSimulationHalted()) return;
  if (game.isMultiplayer && game.mpMode === 'deathmatch') return;
  const pet = getActiveShipPetDef(player);
  if (!pet || pet.id !== 'pet_raven') return;
  if ((game.time - _ravenLastAlertTick) < 1350) return;

  if (typeof DISCOVERY_WONDERS !== 'undefined' && game.discoveries && game.discoveries.found) {
    for (const dw of DISCOVERY_WONDERS) {
      if (game.discoveries.found[dw.id]) continue;
      const d = Math.hypot(dw.x - player.x, dw.y - player.y);
      if (d < 2350) {
        _ravenLastAlertTick = game.time;
        const dir = compassDirLabelFromAngle(Math.atan2(dw.y - player.y, dw.x - player.x));
        logEvent(`🦅 Dein Ausguck-Rabe krächzt aufgeregt Richtung ${dir} – dort liegt ein unentdecktes Naturwunder! [Fernglas Z]`);
        return;
      }
    }
  }

  if (typeof EXPLORATION_SITES !== 'undefined') {
    for (const site of EXPLORATION_SITES) {
      if (site.looted) continue;
      const d = Math.hypot(site.x - player.x, site.y - player.y);
      if (d < 1850 && (site.mapBought || d < 1050)) {
        _ravenLastAlertTick = game.time;
        const dir = compassDirLabelFromAngle(Math.atan2(site.y - player.y, site.x - player.x));
        logEvent(`🦅 Der Rabe kreist über einer versteckten Bucht im ${dir} (${td(site, 'name')})!`);
        return;
      }
    }
  }

  for (const fl of (window.flotsam || [])) {
    if ((fl.pickupDelay || 0) > 0) continue;
    const d = Math.hypot(fl.x - player.x, fl.y - player.y);
    if (d > 420 && d < 1450 && ((fl.gold || 0) >= 60 || (fl.goodAmt || 0) >= 3 || fl.isMissionRescue)) {
      _ravenLastAlertTick = game.time;
      const dir = compassDirLabelFromAngle(Math.atan2(fl.y - player.y, fl.x - player.x));
      logEvent(`🦅 Krächzen aus dem Mastkorb: Treibgut auf den Wellen Richtung ${dir} erspäht!`);
      return;
    }
  }
};

window.MIN_SAFE_SAILING_CREW = 6;

window.dismissCrewMembers = function(count = 5, targetEscortUid = null) {
  if (!window.player || !window.game) return;
  let ship = player;
  if (targetEscortUid) {
    const esc = (player.fleet || []).find(e => e.uid === targetEscortUid);
    if (esc) ship = esc;
  }

  const curCrew = Math.ceil(ship.crew || 0);
  const maxRemovable = Math.max(0, curCrew - MIN_SAFE_SAILING_CREW);
  const actual = Math.min(count, maxRemovable);
  if (actual <= 0) {
    logEvent(`⚠️ Mindestbesatzung erreicht (${MIN_SAFE_SAILING_CREW} Mann müssen zur Schiffsführung an Bord bleiben)!`);
    return;
  }

  const inSafePortOrVillage = !!(window.currentPort || window.currentVillage || window.currentBasePlot);
  ship.crew = Math.max(MIN_SAFE_SAILING_CREW, curCrew - actual);

  if (ship === player) {
    player.woundedCrew = Math.min(Math.max(0, player.crew - 2), player.woundedCrew || 0);
    if (!inSafePortOrVillage) {
      const moraleDrop = Math.min(14, Math.max(2, Math.round(actual * 0.9)));
      player.morale = Math.max(12, player.morale - moraleDrop);
      logEvent(`👥 ${actual} Matrosen ausgemustert (Spart ${(actual * CREW_DAILY_WAGE).toFixed(1)} 🪙/Tag • -${moraleDrop}% Moral wegen Ausmusterung fernab eines Hafens).`);
    } else {
      logEvent(`👥 ${actual} Matrosen ehrenhaft an Land abgemustert – spart ${(actual * CREW_DAILY_WAGE).toFixed(1)} 🪙 Heuer pro Tag!`);
    }
    clampCrewEquipmentToCrewSize();
    rebuildCannonPips();
  } else {
    logEvent(`👥 ${actual} Mann von Begleitschiff „${ship.name}“ abgemustert.`);
  }

  SoundFX.play('sail_flap');
  updateHUD();
  if (document.getElementById('shipInvOverlay').classList.contains('active') && window.renderShipInventoryModal) renderShipInventoryModal();
};

window.jettisonCargoFromHold = function(goodId, qty = 1) {
  if (!window.player || !window.game) return;
  ensureShipPetsAndRatsState();
  const gDef = GOODS.find(g => g.id === goodId);
  if (!gDef) return;

  const have = Math.floor(player.cargo[goodId] || 0);
  const dropQty = Math.min(have, Math.max(1, qty));
  if (dropQty <= 0) return;

  player.cargo[goodId] -= dropQty;
  SoundFX.play('splash');

  if (gDef.canFloat !== false) {
    const existing = player._pendingJettisonDrops.find(d => d.goodId === goodId);
    if (existing) existing.qty += dropQty;
    else player._pendingJettisonDrops.push({ goodId, qty: dropQty });
    logEvent(`🌊 ${dropQty}× ${td(gDef, 'name')} über Bord geworfen – treibt auf den Wellen (5s Aufnahmesperre nach Schließen).`);
  } else {
    if (window.spawnWaterSplash) spawnWaterSplash(player.x + (Math.random() - 0.5) * 26, player.y + (Math.random() - 0.5) * 26, 0.85, 'small');
    logEvent(`⚓ ${dropQty}× ${td(gDef, 'name')} ist zu schwer und versinkt sofort auf dem Meeresgrund!`);
  }

  rebuildCannonPips();
  updateHUD();
  if (document.getElementById('shipInvOverlay').classList.contains('active') && window.renderShipInventoryModal) renderShipInventoryModal();
};

window.flushPendingJettisonOnModalClose = function() {
  if (!window.player || !window.game) return;
  ensureShipPetsAndRatsState();
  const drops = player._pendingJettisonDrops || [];
  if (drops.length === 0) return;

  player.jettisonPickupCooldown = 300; // 5 Sekunden bei 60 FPS!
  drops.forEach((d, idx) => {
    const angleOff = player.angle + Math.PI + (idx - (drops.length - 1) * 0.5) * 0.55 + (Math.random() - 0.5) * 0.25;
    const dist = Math.max(30, (player.width || 22) * 1.35 + idx * 14);
    const fx = player.x + Math.cos(angleOff) * dist;
    const fy = player.y + Math.sin(angleOff) * dist;
    if (window.spawnWaterSplash) spawnWaterSplash(fx, fy, 0.72, 'small');
    flotsam.push({
      x: fx,
      y: fy,
      gold: 0,
      goodId: d.goodId,
      goodAmt: d.qty,
      foodBonus: 0,
      rumBonus: 0,
      survivors: 0,
      faction: 'pirates',
      isJettisonedCargo: true,
      pickupDelay: 300,
      life: 3600
    });
  });
  player._pendingJettisonDrops = [];
};
