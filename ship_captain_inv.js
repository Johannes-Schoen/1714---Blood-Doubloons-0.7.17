// ============================================================================
// ship_captain_inv.js - 1. Schiffsinventar (Galionsfiguren, Rationsstufen,
//                          Live-Crew-Fokus-Regler auf See & Rumpf-Umbau)
//                       2. Offiziere an Bord & Gesamt-Übersicht Boni/Malusse!
//                       3. Kapitäns-Inventar (Waffen/Rüstung fürs 1v1-Duell)
//                       4. Passagier-Missionen, Entdecker-Gilde & Investitionen
// ============================================================================

const FIGUREHEAD_DEFS = [
  {
    id: 'fh_lion', icon: '', cost: 420, color: '#fbbf24',
    name_de: 'Vergoldeter Königslöwe', name_en: 'Gilded Royal Lion',
    desc_de: '+12% Startmoral im Entergefecht & +8% Kapitäns-Einschüchterung im Duell.',
    desc_en: '+12% boarding morale & +8% duel intimidation.',
    mods: { boardingMeleeBonus: 0.10, moraleRegen: 0.18 }
  },
  {
    id: 'fh_mermaid', icon: '', cost: 460, color: '#38bdf8',
    name_de: 'Geschnitzte Sturm-Sirene', name_en: 'Carved Storm Siren',
    desc_de: '-35% Sturm- und Strudelschaden sowie +6% Segelgeschwindigkeit.',
    desc_en: '-35% storm & whirlpool damage and +6% sailing speed.',
    mods: { speedMult: 0.06, stormShield: 0.35 }
  },
  {
    id: 'fh_neptune', icon: '', cost: 520, color: '#2dd4bf',
    name_de: 'Dreizack des Neptun', name_en: 'Neptune’s Trident',
    desc_de: '+30% Schub in Meeresströmungen, -40% Riffschaden & +8% Wendigkeit.',
    desc_en: '+30% ocean current boost, -40% reef damage & +8% rudder turn.',
    mods: { currentBoost: 0.30, reefDamageReduction: 0.40, turnMult: 0.08 }
  },
  {
    id: 'fh_eagle', icon: '', cost: 480, color: '#f59e0b',
    name_de: 'Bronzener Seeadler', name_en: 'Bronze Sea Eagle',
    desc_de: '+25% Sichtweite, +35% schnellere Fernglas-Analyse & +6% Kanonenreichweite.',
    desc_en: '+25% sight range, +35% faster spyglass scan & +6% gun range.',
    mods: { sightMult: 0.25, spyglassSpeed: 0.35, rangeMult: 0.06 }
  },
  {
    id: 'fh_reaper', icon: '', cost: 890, color: '#10b981', enclaveOnly: true,
    name_de: 'Smaragd-Sensenmann (Enklave)', name_en: 'Emerald Reaper (Enclave)',
    desc_de: 'Jagt Feinden blankes Entsetzen ein: Senkt feindliche Moral beim Entern um 18% & +10% Kanonenschaden!',
    desc_en: 'Strikes terror: -18% enemy boarding morale & +10% cannon damage!',
    mods: { damageMult: 0.10, boardingMeleeBonus: 0.14 }
  },
  {
    id: 'fh_sungod', icon: '', cost: 960, color: '#fde047', treasureOnly: true,
    name_de: 'Goldener Sonnengott Kinich Ahau', name_en: 'Golden Sun-God Kinich Ahau',
    desc_de: 'Schatz-Relikt! +12% Segeltempo, +30% Strömungsschub, +18% bessere Handelspreise & +0.35 Moral-Erholung!',
    desc_en: 'Treasure Relic! +12% sailing speed, +30% current boost, +18% trade prices & +0.35 morale regen!',
    mods: { speedMult: 0.12, currentBoost: 0.30, tradeBonus: 0.18, moraleRegen: 0.35 }
  },
  {
    id: 'fh_hydra', icon: '', cost: 980, color: '#a855f7', treasureOnly: true,
    name_de: 'Schwarze Tiefsee-Hydra', name_en: 'Abyssal Black Hydra',
    desc_de: 'Schatz-Relikt! +90 Max. Rumpf-HP, -38% Sturm-/Strudelschaden, -50% Riffschaden & +12% Kanonenschaden!',
    desc_en: 'Treasure Relic! +90 Max Hull HP, -38% storm/whirlpool damage, -50% reef damage & +12% cannon damage!',
    mods: { hullBonus: 90, stormShield: 0.38, reefDamageReduction: 0.50, damageMult: 0.12 }
  },
  {
    id: 'fh_crimson_queen', icon: '', cost: 940, color: '#fb7185', treasureOnly: true,
    name_de: 'Blutrote Korsaren-Königin', name_en: 'Crimson Corsair Queen',
    desc_de: 'Schatz-Relikt! +20% Enterkampf-Stärke, +10% Nachladetempo & +22% Kaperbeute aus Prisen!',
    desc_en: 'Treasure Relic! +20% boarding melee, +10% reload speed & +22% plunder from prizes!',
    mods: { boardingMeleeBonus: 0.20, reloadMult: 0.10, lootMult: 0.22 }
  },
  {
    id: 'fh_archangel', icon: '', cost: 1150, color: '#fef08a', treasureOnly: true,
    name_de: 'Erzengel der Silberflotte', name_en: 'Archangel of the Silver Fleet',
    desc_de: 'Legendäres Schatz-Relikt! +110 Max. Rumpf-HP, +14% Kanonenschaden, +25% Seuchenschutz & +0.40 Moral!',
    desc_en: 'Legendary Treasure Relic! +110 Max Hull HP, +14% cannon dmg, +25% disease resist & +0.40 morale!',
    mods: { hullBonus: 110, damageMult: 0.14, diseaseResist: 0.25, moraleRegen: 0.40 }
  },
  {
    id: 'fh_jade_serpent', icon: '', cost: 1180, color: '#34d399', treasureOnly: true,
    name_de: 'Jadeschlange von Xibalbá', name_en: 'Jade Serpent of Xibalbá',
    desc_de: 'Legendäres Schatz-Relikt! +14% Segeltempo, +14% Wendigkeit, +35% Sichtweite & -55% Riffschaden!',
    desc_en: 'Legendary Treasure Relic! +14% speed, +14% turn, +35% sight range & -55% reef damage!',
    mods: { speedMult: 0.14, turnMult: 0.14, sightMult: 0.35, reefDamageReduction: 0.55 }
  }
];

const RATION_LEVELS = {
  half: {
    id: 'half', icon: '',
    name_de: 'Halbe Ration (Schmalhans)', name_en: 'Half Rations (Sparse)',
    foodMult: 0.62, rumMult: 0.62, moraleShift: -7,
    desc_de: '-38% Proviant- & Rumverbrauch auf langen Fahrten, aber die Moral sinkt spürbar (-7/Zyklus).'
  },
  normal: {
    id: 'normal', icon: '',
    name_de: 'Normale Seemannskost', name_en: 'Standard Rations',
    foodMult: 1.0, rumMult: 1.0, moraleShift: 3,
    desc_de: 'Ausgewogener Verbrauch (100%) mit stabiler Moral-Erholung.'
  },
  double: {
    id: 'double', icon: '',
    name_de: 'Festmahl & Extra-Rum', name_en: 'Double Rations & Extra Rum',
    foodMult: 1.48, rumMult: 1.50, moraleShift: 12,
    desc_de: '+50% Verbrauch, treibt die Moral vor schweren Schlachten rasch auf 100% (+12/Zyklus & +8% Ladetempo)!'
  }
};

const CAPTAIN_ITEMS = [
  { id: 'blade_hanger', slot: 'blade', icon: '', cost: 180, slashBonus: 4, thrustBonus: 1, parryBonus: 1, name_de: 'Schwerer Marine-Enterdegen', name_en: 'Heavy Naval Cutlass', desc_de: '+4 Wucht bei „Hoher Hieb“, +1 Stich & +1 Parade im Kapitänsduell.' },
  { id: 'blade_toledo', slot: 'blade', icon: '', cost: 460, slashBonus: 3, thrustBonus: 6, parryBonus: 3, name_de: 'Meister-Rapier aus Toledo', name_en: 'Masterwork Toledo Rapier', desc_de: '+6 Präzision bei „Ausfallstich“, +3 Hieb & +3 Parade im Kapitänsduell.' },
  { id: 'blade_damascus', slot: 'blade', icon: '', cost: 780, slashBonus: 7, thrustBonus: 5, parryBonus: 4, name_de: 'Damaszener Korsarensäbel', name_en: 'Damascus Corsair Sabre', desc_de: 'Legendäre Klinge: +7 Hieb, +5 Stich & +4 Parade im Duell!' },

  { id: 'pistol_flint', slot: 'pistol', icon: '', cost: 210, slashBonus: 0, thrustBonus: 4, parryBonus: 1, openerDmg: 10, name_de: 'Messing-Steinschlosspistole', name_en: 'Brass Flintlock Pistol', desc_de: 'Eröffnet jedes Duell mit -10 Gegner-HP & +4 auf Ausfall-Aktionen.' },
  { id: 'pistol_double', slot: 'pistol', icon: '', cost: 590, slashBonus: 2, thrustBonus: 6, parryBonus: 2, openerDmg: 20, name_de: 'Doppelläufige Duellpistole', name_en: 'Double-Barreled Duel Pistol', desc_de: 'Feuert zu Duellbeginn -20 Gegner-HP & gibt +6 auf Ausfall-Manöver!' },

  { id: 'coat_leather', slot: 'coat', icon: '', cost: 220, slashBonus: 0, thrustBonus: 0, parryBonus: 4, bonusHp: 20, name_de: 'Seeoffiziers-Lederrock', name_en: 'Sea Officer Buff Coat', desc_de: '+20 Kapitäns-Ausdauer & +4 auf „Parade & Finte“ im Duell.' },
  { id: 'coat_cuirass', slot: 'coat', icon: '', cost: 540, slashBonus: 1, thrustBonus: 0, parryBonus: 7, bonusHp: 45, name_de: 'Ziselierter Offiziers-Halbkürass', name_en: 'Engraved Officer Half-Cuirass', desc_de: '+45 Kapitäns-Ausdauer & +7 auf „Parade & Finte“ im Duell!' },

  { id: 'relic_spyglass', slot: 'relic', icon: '', cost: 340, slashBonus: 0, thrustBonus: 1, parryBonus: 1, spyMult: 0.50, name_de: 'Zeiss-Messingfernrohr (1714)', name_en: 'Precision Brass Spyglass', desc_de: '+50% schnellere Fernglas-Identifikation & größere Entdecker-Reichweite!' },
  { id: 'relic_gauntlet', slot: 'relic', icon: '', cost: 390, slashBonus: 2, thrustBonus: 2, parryBonus: 5, name_de: 'Klingenbrecher-Fechthandschuh', name_en: 'Swordbreaker Gauntlet', desc_de: 'Fängt feindliche Klingen ab: +5 Parade, +2 Hieb & +2 Stich im Duell.' },
  { id: 'relic_seal', slot: 'relic', icon: '', cost: 480, slashBonus: 0, thrustBonus: 0, parryBonus: 2, sneakBonus: 0.30, name_de: 'Gefälschtes Kron-Siegel', name_en: 'Forged Royal Seal', desc_de: '+30% Erfolgschance beim heimlichen Einschleichen in feindliche Häfen!' },

  { id: 'blade_obsidian', slot: 'blade', treasureOnly: true, icon: '', cost: 1100, slashBonus: 9, thrustBonus: 8, parryBonus: 5, name_de: 'Opferklinge des Gefiederten Gottes', name_en: 'Sacrificial Feathered-Serpent Blade', desc_de: 'Schatz-Relikt! Rasiermesserscharfer Vulkanglas-Säbel: +9 Hieb, +8 Stich & +5 Parade im Kapitänsduell!' },
  { id: 'pistol_duckfoot', slot: 'pistol', treasureOnly: true, icon: '', cost: 1150, slashBonus: 3, thrustBonus: 8, parryBonus: 3, openerDmg: 32, name_de: 'Vierläufige Entenfuß-Salvenpistole', name_en: 'Four-Barreled Duckfoot Volley Pistol', desc_de: 'Schatz-Relikt! Feuert zu Duellbeginn eine verheerende 4-Lauf-Salve (-32 Gegner-HP!) & +8 auf Ausfall-Manöver!' },
  { id: 'coat_conquistador', slot: 'coat', treasureOnly: true, icon: '', cost: 1180, slashBonus: 3, thrustBonus: 2, parryBonus: 10, bonusHp: 65, name_de: 'Goldtauschierter Konquistadoren-Harnisch', name_en: 'Gold-Inlaid Conquistador Cuirass', desc_de: 'Schatz-Relikt! Meisterrüstung aus Sevilla: +65 Kapitäns-Ausdauer, +10 Parade & +3 Hieb im Duell!' },
  { id: 'relic_eldorado', slot: 'relic', treasureOnly: true, icon: '', cost: 1120, slashBonus: 3, thrustBonus: 3, parryBonus: 4, spyMult: 0.65, sneakBonus: 0.35, name_de: 'Smaragd-Astrolabium von El Dorado', name_en: 'Emerald Astrolabe of El Dorado', desc_de: 'Schatz-Relikt! +65% Fernglas-Tempo, +35% Schmuggel-Schleichchance & +3/+3/+4 auf alle Duell-Manöver!' },
  { id: 'blade_inquisitor', slot: 'blade', treasureOnly: true, icon: '', cost: 1350, slashBonus: 10, thrustBonus: 11, parryBonus: 7, name_de: 'Kardinalsklinge von Sevilla', name_en: 'Cardinal Rapier of Seville', desc_de: 'Legendäres Schatz-Relikt! Unübertroffene Meisterklinge: +10 Hieb, +11 Stich & +7 Parade im Duell!' },
  { id: 'relic_royal_cipher', slot: 'relic', treasureOnly: true, icon: '', cost: 1320, slashBonus: 4, thrustBonus: 4, parryBonus: 5, spyMult: 0.75, sneakBonus: 0.45, name_de: 'Geheimsiegel des Indienrats', name_en: 'Secret Cipher of the Council of the Indies', desc_de: 'Legendäres Schatz-Relikt! +75% Fernglas-Tempo, +45% Schleichchance & +4/+4/+5 im Duell!' }
];

window.FIGUREHEAD_DEFS = FIGUREHEAD_DEFS;
window.RATION_LEVELS = RATION_LEVELS;
window.CAPTAIN_ITEMS = CAPTAIN_ITEMS;

window.ensureShipAndCaptainInventory = function() {
  if (!window.player || !window.game) return;
  player.figurehead = player.figurehead || null;
  player.ownedFigureheads = player.ownedFigureheads || [];
  if (player.figurehead && !player.ownedFigureheads.includes(player.figurehead)) {
    player.ownedFigureheads.push(player.figurehead);
  }
  player.ownedSpecialEquipment = player.ownedSpecialEquipment || [];
  if (player.specialEquipment && !player.ownedSpecialEquipment.includes(player.specialEquipment)) {
    player.ownedSpecialEquipment.push(player.specialEquipment);
  }
  player.rationLevel = player.rationLevel || 'normal';
  if (player.crewFocus === undefined) player.crewFocus = 0;
  if (player.hullSpaceShift === undefined) player.hullSpaceShift = 0;
  if (player.extraOfficerCabins === undefined) player.extraOfficerCabins = 0;

  game.captain.inventory = game.captain.inventory || {
    owned: [],
    equipped: { blade: null, pistol: null, coat: null, relic: null }
  };
  game.discoveries = game.discoveries || { found: {}, turnedIn: {} };
  game.activePassenger = game.activePassenger || null;
  if (game.mapFragments === undefined) game.mapFragments = 0;
  game.treasureMilestones = game.treasureMilestones || {
    completedCount: 0, bonusCargo: 0, bonusHull: 0, bonusSight: 0, bonusTrade: 0, secretBlueprints: 0
  };
};

window.getCaptainDuelStats = function() {
  ensureShipAndCaptainInventory();
  const eq = game.captain.inventory.equipped;
  const skills = game.captain.skills || { leadership: 1, gunnery: 1, survival: 1, seamanship: 1 };
  let maxHp = 100 + skills.survival * 10 + (game.captain.level || 1) * 5;
  let slash = 14 + skills.leadership * 2;
  let thrust = 14 + skills.gunnery * 2;
  let parry = 14 + (skills.seamanship || 1) * 2;
  let openerDmg = 0;
  let spyBonus = 0;
  let sneakBonus = 0;

  if (hasCaptainPerk('perk_boarding_master')) { slash += 3; thrust += 3; parry += 2; }
  const mods = window.getOfficerModifiers ? getOfficerModifiers() : {};
  const duelMasteryBonus = Math.round(mods.duelMastery || 0);
  slash += duelMasteryBonus;
  thrust += duelMasteryBonus;
  parry += duelMasteryBonus;
  if (hasCaptainPerk('perk_pegleg_stash')) { slash += 2; parry += 2; }
  if (player && player.figurehead === 'fh_lion') { slash += 2; parry += 1; }
  if (game.captain.isGhostCaptain) { maxHp += 30; slash += 4; thrust += 4; }

  Object.values(eq).forEach(itemId => {
    if (!itemId) return;
    const it = CAPTAIN_ITEMS.find(x => x.id === itemId);
    if (!it) return;
    maxHp += it.bonusHp || 0;
    slash += it.slashBonus || 0;
    thrust += it.thrustBonus || 0;
    parry += it.parryBonus || 0;
    openerDmg += it.openerDmg || 0;
    spyBonus += it.spyMult || 0;
    sneakBonus += it.sneakBonus || 0;
  });

  return { maxHp, slash, thrust, parry, openerDmg, spyBonus, sneakBonus };
};

window.getLiveCrewAllocation = function() {
  if (!window.player) return { sailCrewFactor: 1, gunCrewFactor: 1, effMult: 1 };
  ensureShipAndCaptainInventory();
  const mods = getOfficerModifiers();
  const effMult = 1.0 + (mods.crewEfficiency || 0);
  const healthy = getEffectiveHealthyCrew();
  const effectiveHands = healthy * effMult;

  const focus = (player.crewFocus || 0) / 100;
  const sailWeight = 1.0 - focus * 0.55;
  const gunWeight  = 1.0 + focus * 0.55;

  const idealCrewForShip = Math.max(14, (SHIP_CLASSES[player.clsKey] || SHIP_CLASSES.sloop).crew);
  const sailCrewFactor = Math.min(1.12, Math.max(0.28, (effectiveHands * sailWeight) / (idealCrewForShip * 0.72)));
  const gunCrewFactor  = Math.min(1.18, Math.max(0.22, (effectiveHands * gunWeight) / (idealCrewForShip * 0.75)));

  return {
    sailCrewFactor,
    gunCrewFactor,
    effectiveHandsForGuns: Math.round(effectiveHands * gunWeight),
    effMult
  };
};

window.setPlayerRationLevel = function(lvlKey) {
  ensureShipAndCaptainInventory();
  if (!RATION_LEVELS[lvlKey]) return;
  player.rationLevel = lvlKey;
  SoundFX.play('card');
  updateHUD();
  if (document.getElementById('shipInvOverlay').classList.contains('active')) renderShipInventoryModal();
};

window.setLiveCrewFocus = function(val) {
  ensureShipAndCaptainInventory();
  player.crewFocus = Math.max(-100, Math.min(100, parseInt(val, 10) || 0));
  const lbl = document.getElementById('liveCrewFocusValLabel');
  if (lbl) {
    lbl.textContent = player.crewFocus < -15
      ? `Segel-Fokus (${Math.abs(player.crewFocus)}%)`
      : (player.crewFocus > 15 ? `Geschütz-Fokus (+${player.crewFocus}%)` : 'Ausgewogen (0%)');
  }
  updateHUD();
};

window.getExtraCabinBuildCost = function(stageIdx = 0) {
  const baseArr = typeof EXTRA_CABIN_COSTS !== 'undefined' ? EXTRA_CABIN_COSTS : [2200, 4500];
  const raw = baseArr[Math.max(0, Math.min(baseArr.length - 1, stageIdx))] || 2200;
  let disc = 0;
  if (window.currentPort && !game.isSneakingInPort && !game.isLandSidePortEntry && window.getPortCostDiscount) {
    const mods = window.getOfficerModifiers ? getOfficerModifiers() : {};
    disc = Math.min(0.30, (getPortCostDiscount(currentPort) + (mods.shipyardDiscount || 0)) * 0.5);
  } else if (window.currentBasePlot && window.getOfficerModifiers) {
    disc = Math.min(0.20, (getOfficerModifiers().shipyardDiscount || 0) * 0.5);
  }
  return Math.max(800, Math.round(raw * (1 - disc)));
};

window.isInAnyActiveDrydock = function() {
  const portDockOpen = !!(window.currentPort && !game.isSneakingInPort && !game.isLandSidePortEntry && document.getElementById('portOverlay') && document.getElementById('portOverlay').classList.contains('active'));
  const activeHarbor = window.syncActiveHideoutPointer ? syncActiveHideoutPointer() : (game && game.hideout);
  const hideoutDockOpen = !!(activeHarbor && window.isPlayerShipAnchoredAtHarbor && isPlayerShipAnchoredAtHarbor(activeHarbor) && getHideoutBuildingLevel('careenage', activeHarbor) > 0 && document.getElementById('hideoutOverlay') && document.getElementById('hideoutOverlay').classList.contains('active'));
  const enclaveDockOpen = !!(window.nearGhostEnclave && document.getElementById('enclaveOverlay') && document.getElementById('enclaveOverlay').classList.contains('active'));
  return { ok: portDockOpen || hideoutDockOpen || enclaveDockOpen, portDockOpen, hideoutDockOpen, enclaveDockOpen };
};

window.adjustExtraOfficerCabins = function(delta) {
  ensureShipAndCaptainInventory();
  const dock = window.isInAnyActiveDrydock();
  if (!dock.ok) {
    logEvent('Achterkastell-Umbau (Zusatz-Offizierskajüten) ist nur im Trockendock einer Schiffswerft (Hafen, eigene Werft oder Geisterwerft) möglich!');
    return;
  }

  const maxEx = window.getShipMaxExtraOfficerCabins ? getShipMaxExtraOfficerCabins(player.clsKey) : 0;
  const curEx = Math.max(0, Math.min(maxEx, player.extraOfficerCabins || 0));
  const crewCost = typeof EXTRA_CABIN_CREW_COST !== 'undefined' ? EXTRA_CABIN_CREW_COST : 10;
  const cargoCost = typeof EXTRA_CABIN_CARGO_COST !== 'undefined' ? EXTRA_CABIN_CARGO_COST : 12;

  if (delta > 0) {
    if (curEx >= maxEx) {
      SoundFX.play('hit');
      logEvent(maxEx <= 0
        ? 'Dieser kleine Rumpf besitzt kein Achterkastell für zusätzliche Offizierskajüten (erst ab Brigantine/Fleute/Korvette +1, ab Fregatte/Galeone/Linienschiff +2)!'
        : `Maximale Achterkajüten-Ausbaustufe (+${maxEx}) für diesen Schiffsrumpf bereits erreicht!`);
      return;
    }
    const cost = window.getExtraCabinBuildCost(curEx);
    if (game.gold < cost) {
      SoundFX.play('hit');
      logEvent(`Nicht genug Gold für den Kajüten-Ausbau (${cost} benötigt)!`);
      return;
    }
    if (Math.ceil(getCargoTotal()) > (getMaxCargo() - cargoCost)) {
      SoundFX.play('hit');
      logEvent(`Zu viel Fracht im Laderaum! Die neue Offizierskajüte benötigt ${cargoCost} Platz – verkaufe oder lagere zuerst Waren aus.`);
      return;
    }
    if ((player.maxCrew - crewCost) < 12) {
      SoundFX.play('hit');
      logEvent('Zu wenig Raum unter Deck für weitere Offizierskajüten (Mindest-Mannschaftsquartiere unterschritten)!');
      return;
    }

    game.gold -= cost;
    player.extraOfficerCabins = curEx + 1;
    recalcPlayerDerivedStats();
    SoundFX.play('coin');
    logEvent(`Achterkastell ausgebaut: Offizierskajüte #${4 + player.extraOfficerCabins} gezimmert (-${crewCost} Max-Crew, -${cargoCost} Laderaum)!`);
  } else if (delta < 0) {
    if (curEx <= 0) return;
    const newMaxCabins = (window.MAX_FLAGSHIP_OFFICERS || 4) + (curEx - 1);
    const cabinOffs = window.getFlagshipCabinOfficers ? getFlagshipCabinOfficers() : player.officers;
    if (cabinOffs.length > newMaxCabins) {
      SoundFX.play('hit');
      logEvent(`Kajüte #${newMaxCabins + 1} ist aktuell noch von einem Offizier bewohnt! Quartiere zuerst einen Offizier in deiner Hafenschenke ein oder entlasse ihn.`);
      return;
    }
    const dismCost = typeof EXTRA_CABIN_DISMANTLE_COST !== 'undefined' ? EXTRA_CABIN_DISMANTLE_COST : 350;
    if (game.gold < dismCost) {
      SoundFX.play('hit');
      logEvent(`Für den Rückbau der Kajütenwände verlangt der Werft-Zimmermann ${dismCost} !`);
      return;
    }
    game.gold -= dismCost;
    player.extraOfficerCabins = curEx - 1;
    recalcPlayerDerivedStats();
    SoundFX.play('coin');
    logEvent(`Zusatz-Offizierskajüte rückgebaut (+${crewCost} Max-Crew & +${cargoCost} Frachtraum zurückgewonnen)!`);
  }

  updateHUD();
  if (dock.portDockOpen && window.renderPortModal) renderPortModal();
  if (dock.hideoutDockOpen && window.renderHideoutModal) renderHideoutModal();
  if (dock.enclaveDockOpen && window.renderEnclaveModal) renderEnclaveModal();
  if (document.getElementById('shipInvOverlay') && document.getElementById('shipInvOverlay').classList.contains('active')) renderShipInventoryModal();
};

window.adjustHullSpaceShift = function(delta) {
  ensureShipAndCaptainInventory();
  const dock = window.isInAnyActiveDrydock();
  if (!dock.ok) {
    logEvent('Zwischendeck-Umbau (Kojen <-> Laderaum) ist ausschließlich im Trockendock einer Schiffswerft möglich!');
    return;
  }
  const portDockOpen = dock.portDockOpen;
  const hideoutDockOpen = dock.hideoutDockOpen;
  const next = Math.max(-3, Math.min(3, (player.hullSpaceShift || 0) + delta));
  if (next === player.hullSpaceShift) return;

  if (delta < 0 && Math.ceil(getCargoTotal()) > (getMaxCargo() + delta * 12)) {
    SoundFX.play('hit');
    logEvent('Zu viel Fracht im Laderaum! Verkaufe oder lagere zuerst Waren aus, bevor du Frachtraum in Kojen umbaust.');
    return;
  }
  if (game.gold < 75) {
    logEvent('Nicht genug Gold für den Werft-Zimmermann (75 G benötigt)!');
    return;
  }
  game.gold -= 75;
  player.hullSpaceShift = next;
  recalcPlayerDerivedStats();
  SoundFX.play('coin');
  updateHUD();
  if (portDockOpen && window.renderPortModal) renderPortModal();
  if (hideoutDockOpen && window.renderHideoutModal) renderHideoutModal();
  if (dock.enclaveDockOpen && window.renderEnclaveModal) renderEnclaveModal();
  if (document.getElementById('shipInvOverlay').classList.contains('active')) renderShipInventoryModal();
};

window.buyOrEquipFigurehead = function(fhId) {
  ensureShipAndCaptainInventory();
  const def = FIGUREHEAD_DEFS.find(f => f.id === fhId);
  if (!def) return;
  player.ownedFigureheads = player.ownedFigureheads || [];
  if (!player.ownedFigureheads.includes(fhId)) {
    if (def.treasureOnly) return;
    const inDock = !!((currentPort && !game.isSneakingInPort && !game.isLandSidePortEntry) || window.nearGhostEnclave || (currentBasePlot && game.hideout && game.hideout.foundedPlotId));
    if (!inDock || game.gold < def.cost) return;
    game.gold -= def.cost;
    player.ownedFigureheads.push(fhId);
    SoundFX.play('coin');
  }
  player.figurehead = (player.figurehead === fhId) ? null : fhId;
  recalcPlayerDerivedStats();
  updateHUD();
  renderShipInventoryModal();
};

window.buyOrEquipCaptainItem = function(itemId) {
  ensureShipAndCaptainInventory();
  const item = CAPTAIN_ITEMS.find(x => x.id === itemId);
  if (!item) return;
  const inv = game.captain.inventory;
  if (!inv.owned.includes(itemId)) {
    if (item.treasureOnly) return;
    if (!currentPort && !currentVillage) {
      logEvent(tr('Ausrüstung kann nur bei Händlern an Land erworben werden!', 'Gear can only be purchased ashore!', '¡Solo en tierra!', 'Uniquement à terre!'));
      return;
    }
    if (game.gold < item.cost) return;
    game.gold -= item.cost;
    inv.owned.push(itemId);
    SoundFX.play('coin');
  }
  inv.equipped[item.slot] = (inv.equipped[item.slot] === itemId) ? null : itemId;
  updateHUD();
  if (document.getElementById('shipInvOverlay').classList.contains('active')) renderShipInventoryModal();
  if (document.getElementById('portOverlay').classList.contains('active')) renderPortModal();
};

window.generatePortPassengerOffer = function(port) {
  const others = PORTS.filter(p => p.id !== port.id);
  const dest = others[Math.floor(Math.random() * others.length)];
  const isFemale = Math.random() < 0.42;
  const gender = isFemale ? 'f' : 'm';
  const fn = (isFemale ? FIRST_NAMES_FEMALE : FIRST_NAMES_MALE)[Math.floor(Math.random() * 14)];
  const ln = LAST_NAMES[Math.floor(Math.random() * LAST_NAMES.length)];
  const dist = Math.hypot(dest.x - port.x, dest.y - port.y);
  const fare = Math.round(165 + dist * 0.032);
  const portraitId = isFemale ? `piratinnen:${(PORTS.indexOf(port) + 2) % 16}` : `kolonial:${(PORTS.indexOf(port) + 3) % 16}`;

  port.passengerOffer = {
    name: `${isFemale ? 'Señora' : 'Don'} ${fn} ${ln}`,
    gender,
    portraitId,
    destPortId: dest.id,
    destPortName: dest.name,
    baseFare: fare,
    bonusIntact: Math.round(fare * 0.35),
    startHullRatio: 1.0
  };
};

window.acceptPassengerInTavern = function() {
  if (!currentPort || !currentPort.passengerOffer || game.activePassenger) return;
  const pOff = currentPort.passengerOffer;
  pOff.tookDamage = false;
  game.activePassenger = pOff;
  currentPort.passengerOffer = null;
  SoundFX.play('coin');
  logEvent(tr(
    `Passagier ${pOff.name} an Bord genommen! Reiseziel: ${pOff.destPortName} (+${pOff.baseFare} , Bonus ohne Gefechtsschaden: +${pOff.bonusIntact} ).`,
    `Passenger ${pOff.name} boarded for ${pOff.destPortName} (+${pOff.baseFare} , safe-voyage bonus: +${pOff.bonusIntact} )!`,
    `Pasajero ${pOff.name} a bordo rumbo a ${pOff.destPortName}.`,
    `Passager ${pOff.name} à bord vers ${pOff.destPortName}.`
  ));
  updateHUD();
  renderPortModal();
};

window.checkCompletePassengerArrival = function(port) {
  if (!game.activePassenger || game.activePassenger.destPortId !== port.id) return;
  const ps = game.activePassenger;
  const bonus = ps.tookDamage ? 0 : ps.bonusIntact;
  const total = ps.baseFare + bonus;
  game.gold += total;
  changePlayerReputation(5);
  SoundFX.play('coin');
  grantCaptainXP(45, `${ps.name} sicher in ${port.name} abgesetzt (+${total} )!`);
  game.activePassenger = null;
};

(function wrapFumigateShipInPortForLandsideAndEscorts() {
  const prevFumigate = typeof window.fumigateShipInPort === 'function' ? window.fumigateShipInPort : null;
  window.fumigateShipInPort = function(cost = 45) {
    if (!window.currentPort || game.isSneakingInPort || game.isLandSidePortEntry || game.gold < cost || (player.rats || 0) < 0.2) {
      if (game.isLandSidePortEntry && window.logEvent) logEvent('Kein Schiff am Kai – die Bilge kann nur ausgeräuchert werden, wenn dein Schiff im Hafen liegt!');
      return;
    }
    if (prevFumigate) {
      prevFumigate(cost);
      (player.fleet || []).forEach(esc => { if (esc) esc.rats = 0; });
      return;
    }
    game.gold -= cost;
    player.rats = 0;
    (player.fleet || []).forEach(esc => { if (esc) esc.rats = 0; });
    SoundFX.play('coin');
    logEvent('Der Kammerjäger hat die Bilgen deiner gesamten Flotte mit Schwefel ausgeräuchert – alle Ratten vertrieben!');
    updateHUD();
    if (document.getElementById('portOverlay') && document.getElementById('portOverlay').classList.contains('active')) renderPortModal();
  };
})();

// ============================================================================
// v0.7.6 TREIBENDE FLASCHENPOST AUF SEE (Gestrandeter Offizier ODER Würdenträger!)
// ============================================================================
window.pendingBottleEvent = null;

window.openMessageInABottleModal = function(bottleObj) {
  if (!window.game || !window.player) return;
  const isOfficerCase = Math.random() < 0.48;
  const destPorts = PORTS.filter(p => Math.hypot(p.x - player.x, p.y - player.y) > 1400);
  const dest = destPorts[Math.floor(Math.random() * Math.max(1, destPorts.length))] || PORTS[0];

  if (isOfficerCase) {
    const freeRoles = OFFICER_ROLES.filter(r => !(window.isOfficerRoleAlreadyOnFlagship && isOfficerRoleAlreadyOnFlagship(r.roleId)));
    const pickedRole = (freeRoles.length > 0 ? freeRoles[Math.floor(Math.random() * freeRoles.length)] : OFFICER_ROLES[Math.floor(Math.random() * OFFICER_ROLES.length)]).roleId;
    const castawayOff = generateRandomOfficer('pirates', pickedRole);
    window.pendingBottleEvent = { type: 'officer', officer: castawayOff };
  } else {
    const isFem = Math.random() < 0.38;
    const fn = (isFem ? FIRST_NAMES_FEMALE : FIRST_NAMES_MALE)[Math.floor(Math.random() * 14)];
    const ln = LAST_NAMES[Math.floor(Math.random() * LAST_NAMES.length)];
    const titles = isFem
      ? ['Doña', 'Lady', 'Comtesse', 'Gouverneurs-Nichte']
      : ['Königlicher Gesandter Don', 'Admiralitäts-Kurier', 'Kolonial-Richter', 'Handelsrat'];
    const tPref = titles[Math.floor(Math.random() * titles.length)];
    const dist = Math.hypot(dest.x - player.x, dest.y - player.y);
    const fare = Math.round(260 + dist * 0.042);
    const pid = isFem ? `piratinnen:${Math.floor(Math.random() * 16)}` : `kolonial:${Math.floor(Math.random() * 16)}`;
    window.pendingBottleEvent = {
      type: 'official',
      passenger: {
        name: `${tPref} ${fn} ${ln}`,
        gender: isFem ? 'f' : 'm',
        portraitId: pid,
        destPortId: dest.id,
        destPortName: dest.name,
        baseFare: fare,
        bonusIntact: Math.round(fare * 0.40),
        tookDamage: false,
        startHullRatio: 1.0
      }
    };
  }

  const ev = window.pendingBottleEvent;
  const ov = document.getElementById('exploreOverlay');
  if (!ov) return;
  if (window.applySceneBackgroundToModal) applySceneBackgroundToModal('exploreOverlay', 'exp_shipwreck');
  document.getElementById('exploreTitle').textContent = t('bottle.title');

  let bodyHtml = '';
  if (ev.type === 'officer') {
    const off = ev.officer;
    const rObj = OFFICER_ROLES.find(r => r.roleId === off.roleId) || off;
    const hireCheck = window.canHireOfficerForFlagship ? canHireOfficerForFlagship(off, false) : { ok: true, reason: '' };
    bodyHtml = `
      <div class="card-box" style="margin-bottom:12px; border-color:#38bdf8; background:#091521;">
        <div style="display:flex; gap:14px; align-items:center;">
          ${renderPortraitBox(off.svg, 78, '#38bdf8', false)}
 <div>
 <div class="card-title" style="font-size:16px; color:#fde68a;"> Hilferuf auf einer nahen Sandbank: ${escapeHtml(off.name)}</div>
            <div style="font-size:12px; color:#38bdf8; font-weight:bold; margin:2px 0;">${td(rObj, 'title')} • Heuer: ${off.salary || 6} /Tag (Anwerbung GRATIS aus Dankbarkeit!)</div>
 <div class="card-desc" style="color:#e2e8f0; margin-top:4px;">
 „Mein Handelsschiff zerschellte vor drei Nächten im Sturm! Holt mich von dieser verdammten Klippe an Bord, Kapitän, und ich diene Euch ohne Handgeld!“
 </div>
 <div class="trait-pos" style="margin-top:4px;">+ ${formatOfficerTrait(off.posTrait)}</div>
            <div class="trait-neg">- ${formatOfficerTrait(off.negTrait)}</div>
          </div>
        </div>
      </div>
      <div style="display:flex; gap:10px; flex-wrap:wrap;">
        ${hireCheck.ok ? `
 <button class="primary-btn" style="flex:2; padding:10px;" onclick="resolveBottleMessageChoice('accept_officer')">
 Beiboot schicken &amp; ${escapeHtml(off.name)} in den Schiffsstab aufnehmen (0 G, +3 Ruf)
          </button>
        ` : `
 <button class="primary-btn" style="flex:2; padding:10px;" onclick="resolveBottleMessageChoice('rescue_reward_only')">
 Von der Klippe retten &amp; am nächsten Riff absetzen (${hireCheck.reason} • Dankes-Schatulle +145 G, +3 Ruf)
          </button>
        `}
 <button class="action-btn danger" style="flex:1; justify-content:center;" onclick="resolveBottleMessageChoice('ignore')">
 <span> Ignorieren &amp; weitersegeln (-5 Ruf)</span>
 </button>
 </div>
 `;
  } else {
    const ps = ev.passenger;
    const alreadyHasPass = !!game.activePassenger;
    bodyHtml = `
      <div class="card-box" style="margin-bottom:12px; border-color:#ffd700; background:#141008;">
        <div style="display:flex; gap:14px; align-items:center;">
          ${renderPortraitBox(ps.portraitId, 78, '#ffd700', false)}
 <div>
 <div class="card-title" style="font-size:16px; color:#ffd700;"> Versiegelte Depesche: ${escapeHtml(ps.name)} in Seenot!</div>
            <div style="font-size:12px; color:#4ade80; font-weight:bold; margin:2px 0;">Zielhafen: ${escapeHtml(ps.destPortName)} • Belohnung: +${ps.baseFare} (+${ps.bonusIntact} Bonus ohne Gefechtsschaden)</div>
 <div class="card-desc" style="color:#e2e8f0; margin-top:4px;">
 Auf einem gekenterten Schaluppen-Rumpf winkt eine hochgestellte Persönlichkeit mit einem Seidentuch: „Bringt mich wohlbehalten nach <strong>${escapeHtml(ps.destPortName)}</strong>, und die Schatzkammer wird Euch fürstlich entlohnen!“
            </div>
          </div>
        </div>
      </div>
      <div style="display:flex; gap:10px; flex-wrap:wrap;">
        ${!alreadyHasPass ? `
 <button class="primary-btn" style="flex:2; padding:10px;" onclick="resolveBottleMessageChoice('accept_official')">
 An Bord holen &amp; Passage nach ${escapeHtml(ps.destPortName)} zusagen (+${ps.baseFare}–${ps.baseFare + ps.bonusIntact} bei Ankunft)
 </button>
 ` : `
 <button class="primary-btn" style="flex:2; padding:10px;" onclick="resolveBottleMessageChoice('supply_aid')">
 Kajüte bereits belegt – Notproviant &amp; Trinkwasser überlassen (+95 G Dankesring, +2 Ruf)
 </button>
 `}
 <button class="action-btn danger" style="flex:1; justify-content:center;" onclick="resolveBottleMessageChoice('ignore')">
 <span> Vor Ort zurücklassen (-5 Ruf)</span>
 </button>
 </div>
 `;
  }

  document.getElementById('exploreBody').innerHTML = bodyHtml;
  ov.classList.add('active');
  if (window.syncSingleplayerPauseState) syncSingleplayerPauseState();
};

window.resolveBottleMessageChoice = function(action) {
  const ev = window.pendingBottleEvent;
  window.pendingBottleEvent = null;
  const ov = document.getElementById('exploreOverlay');
  if (ov) ov.classList.remove('active');
  if (window.syncSingleplayerPauseState) syncSingleplayerPauseState();
  if (!ev || !window.game) return;

  if (action === 'accept_officer' && ev.officer) {
    if (!window.canHireOfficerForFlagship || canHireOfficerForFlagship(ev.officer, true).ok) {
      player.officers.push(ev.officer);
      changePlayerReputation(3, `Schiffbrüchigen Offizier ${ev.officer.name} gerettet und in die Crew aufgenommen (+3 Ruf)!`);
      recalcPlayerDerivedStats();
      renderOfficerHudBar();
      SoundFX.play('coin');
    }
  } else if (action === 'rescue_reward_only') {
    game.gold += 145;
    changePlayerReputation(3, 'Schiffbrüchigen Offizier von der Klippe geborgen (+145 G Dankes-Schatulle, +3 Ruf)!');
    SoundFX.play('coin');
  } else if (action === 'accept_official' && ev.passenger) {
    game.activePassenger = ev.passenger;
    changePlayerReputation(2, `${ev.passenger.name} aus Seenot an Bord genommen – Kurs auf ${ev.passenger.destPortName}!`);
    SoundFX.play('coin');
  } else if (action === 'supply_aid') {
    game.gold += 95;
    changePlayerReputation(2, 'Schiffbrüchigen Würdenträger mit Notproviant versorgt (+95 G Siegelring, +2 Ruf)!');
    SoundFX.play('coin');
  } else {
    changePlayerReputation(-5, t('bottle.ignoredLog'));
    player.morale = Math.max(10, (player.morale || 75) - 3);
    SoundFX.play('hit');
  }
  updateHUD();
};



window.currentGuildSubView = 'wonders';
window.switchGuildSubView = function(sub) {
  window.currentGuildSubView = (sub === 'treasures') ? 'treasures' : 'wonders';
  if (window.SoundFX) SoundFX.play('card');
  if (document.getElementById('shipInvOverlay') && document.getElementById('shipInvOverlay').classList.contains('active')) renderShipInventoryModal();
  if (document.getElementById('logbookOverlay') && document.getElementById('logbookOverlay').classList.contains('active')) renderLogbookModal();
};

window.turnInTreasureChronicleAtPort = function() {
  ensureShipAndCaptainInventory();
  if (!window.currentPort) {
    logEvent('Schatzjäger-Chronik: Prämien & Berichte können ausschließlich persönlich in einem Hafen eingelöst werden!');
    return;
  }
  game.discoveries.turnedInTreasures = game.discoveries.turnedInTreasures || {};
  let totalGold = 0, count = 0;
  EXPLORATION_SITES.forEach(s => {
    if (s.looted && !game.discoveries.turnedInTreasures[s.id]) {
      game.discoveries.turnedInTreasures[s.id] = true;
      totalGold += 140 + (s.riskLevel || 1) * 65;
      count++;
    }
  });
  if (totalGold <= 0) return;
  game.gold += totalGold;
  SoundFX.play('coin');
  grantCaptainXP(count * 30, `Schatzjäger-Gilde im Hafen zahlt +${totalGold} Chronik-Prämie für ${count} dokumentierte Bergung(en)!`);
  updateHUD();
  if (document.getElementById('portOverlay').classList.contains('active')) renderPortModal();
  if (document.getElementById('shipInvOverlay').classList.contains('active')) renderShipInventoryModal();
};

window.buildUnifiedGuildAndTreasureHTML = function(allowPortRedeem = false) {
  ensureShipAndCaptainInventory();
  game.discoveries.turnedInTreasures = game.discoveries.turnedInTreasures || {};
  const canRedeemHere = !!(allowPortRedeem && window.currentPort);

  let revealed = 0;
  for (let i = 0; i < fowGrid.length; i++) if (fowGrid[i] > 0) revealed++;
  const mapPct = Math.round((revealed / fowGrid.length) * 100);
  const foundCount = Object.keys(game.discoveries.found || {}).length;
  const unredeemedWonders = DISCOVERY_WONDERS.filter(dw => game.discoveries.found[dw.id] && !game.discoveries.turnedIn[dw.id]);
  const hasMapMilestoneReady = Math.floor(mapPct / 25) > (game.discoveries.mapMilestoneClaimed || 0);

  const lootedSites = EXPLORATION_SITES.filter(s => s.looted);
  const unredeemedTreasures = lootedSites.filter(s => !game.discoveries.turnedInTreasures[s.id]);
  const knownUnlootedSites = EXPLORATION_SITES.filter(s => s.mapBought && !s.looted);
  const tm = game.treasureMilestones || {};

  const sub = window.currentGuildSubView || 'wonders';
  const guildIco = window.render1714IconTag ? render1714IconTag('guild_astrolabe', 20, '') : '';
  const tomeIco  = window.render1714IconTag ? render1714IconTag('treasure_tome', 20, '') : '';

  const subTabsHtml = `
    <div style="display:flex; gap:8px; margin-bottom:12px; flex-wrap:wrap;">
      <button class="tab-btn ${sub === 'wonders' ? 'active' : ''}" onclick="switchGuildSubView('wonders')">
        ${guildIco} Entdecker- &amp; Kartographen-Gilde (${foundCount}/${DISCOVERY_WONDERS.length})${unredeemedWonders.length > 0 ? ` <span class="badge" style="background:#15803d;color:#fff;">+${unredeemedWonders.length}</span>` : ''}
      </button>
      <button class="tab-btn ${sub === 'treasures' ? 'active' : ''}" onclick="switchGuildSubView('treasures')">
        ${tomeIco} Schatzjäger-Chronik (${lootedSites.length}/${EXPLORATION_SITES.length})${unredeemedTreasures.length > 0 ? ` <span class="badge" style="background:#b45309;color:#fff;">+${unredeemedTreasures.length}</span>` : ''}
      </button>
    </div>
  `;

  if (sub === 'treasures') {
    const sortedSites = [...EXPLORATION_SITES].sort((a, b) => {
      const sa = a.looted ? (game.discoveries.turnedInTreasures[a.id] ? 1 : 3) : (a.mapBought ? 2 : 0);
      const sb = b.looted ? (game.discoveries.turnedInTreasures[b.id] ? 1 : 3) : (b.mapBought ? 2 : 0);
      return sb - sa || (b.riskLevel || 1) - (a.riskLevel || 1);
    });

    return `
      ${subTabsHtml}
      <div class="card-box" style="margin-bottom:12px;">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
          <div style="display:flex; gap:12px; align-items:center;">
            ${renderPortraitBox(SPECIAL_PORTRAITS.scholar_guild, 68, '#ffd700', false)}
            <div>
              <div class="card-title">${tomeIco} Bruderschaft der Schatzjäger &amp; Relikt-Chronik</div>
              <div class="card-desc" style="margin:3px 0 0; color:#e2e8f0;">
                Geborgene Schätze: <strong style="color:#4ade80;">${lootedSites.length} / ${EXPLORATION_SITES.length}</strong> &nbsp;|&nbsp;
                Offene Schatzkarten: <strong style="color:#fde047;">${knownUnlootedSites.length}</strong> &nbsp;|&nbsp;
 Kartenteile: <strong style="color:#38bdf8;">${game.mapFragments || 0} / 3</strong>
                ${(tm.completedCount || 0) > 0 ? `<div style="font-size:11px; color:#a7f3d0; margin-top:3px;"> Aktive Meilenstein-Boni: +${tm.bonusHull || 0} Rumpf-HP • +${tm.bonusCargo || 0} Fracht • +${Math.round((tm.bonusSight || 0) * 100)}% Sicht • +${Math.round((tm.bonusTrade || 0) * 100)}% Handel${tm.secretBlueprints ? ` • +${tm.secretBlueprints * 2} Kolonie-Baupunkte` : ''}</div>` : ''}
              </div>
            </div>
          </div>
          <button class="primary-btn" ${!canRedeemHere || unredeemedTreasures.length === 0 ? 'disabled' : ''} onclick="turnInTreasureChronicleAtPort()">
            ${canRedeemHere
              ? (unredeemedTreasures.length > 0 ? `Chronik im Hafen einlösen (${unredeemedTreasures.length})` : 'Alle Funde abgerechnet')
              : `Nur in einem Hafen einlösbar${unredeemedTreasures.length > 0 ? ` (${unredeemedTreasures.length} offen)` : ''}`}
          </button>
        </div>
      </div>

      <div class="grid-2" style="max-height:52vh; overflow-y:auto; padding-right:4px;">
        ${sortedSites.map(s => {
          const isLooted = !!s.looted;
          const isKnown = !!s.mapBought || isLooted;
          const isPaid = !!game.discoveries.turnedInTreasures[s.id];
          const guildFee = 140 + (s.riskLevel || 1) * 65;
          const stars = `${s.riskLevel || 1}/5`;
          return `
            <div class="card-box" style="opacity:${isKnown ? '1' : '0.68'};">
              <div class="card-title" style="color:${isLooted ? '#4ade80' : (isKnown ? '#fde047' : '#cbd5e1')};">
                ${isLooted ? '' : (isKnown ? '' : '')} ${isKnown ? escapeHtml(td(s, 'name')) : (s.seaDropOnly ? 'Verschollene Kapitäns-Schatzkarte (3 Fragmente)' : 'Unbekannter Schatzort (Tavernen-Karte)')}
              </div>
              <div class="card-desc" style="margin:4px 0 0;">
                ${isLooted
                  ? `<span style="color:#cbd5e1;">Gefahr ${stars}</span> • ${isPaid ? 'Chronik-Prämie im Hafen eingelöst' : `<strong style="color:#fbbf24;"> Chronik-Prämie im Hafen: +${guildFee} </strong>`}`
                  : (isKnown
                    ? `<span style="color:#fde047;"> Auf Seekarte [M] verzeichnet!</span> • Gefahr ${stars} • Schatzwert ~${s.gold} + Relikt`
                    : `Gefahr ${stars} • ${s.seaDropOnly ? 'Nur über Beute-Kartenteile auf See zu finden' : 'Schatzkarte in Hafentavernen käuflich'} • Chronik-Prämie: +${guildFee} `)}
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;
  }

  return `
    ${subTabsHtml}
    <div class="card-box" style="margin-bottom:12px;">
      <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
        <div style="display:flex; gap:12px; align-items:center;">
          ${renderPortraitBox(SPECIAL_PORTRAITS.scholar_guild, 68, '#2ecc71', false)}
          <div>
            <div class="card-title">${guildIco} Königliche Entdecker- &amp; Kartographen-Gilde</div>
            <div class="card-desc" style="margin:3px 0 0; color:#cbd5e1;">
              Kartierte Karibik: <strong>${mapPct}%</strong> &nbsp;|&nbsp;
              Entdeckte Wunder &amp; Naturereignisse: <strong style="color:#4ade80;">${foundCount} / ${DISCOVERY_WONDERS.length}</strong>
 <div style="font-size:11px; color:#94a3b8; margin-top:2px;"> Gildenprämien &amp; Karten-Meilensteine können ausschließlich in einem angelaufenen Hafen (Taverne / Gildenmeister) ausgezahlt werden.</div>
 </div>
 </div>
 </div>
 <button class="primary-btn" ${!canRedeemHere || (unredeemedWonders.length === 0 && !hasMapMilestoneReady) ? 'disabled' : ''} onclick="turnInAllDiscoveriesAtGuild()">
          ${canRedeemHere
            ? (unredeemedWonders.length > 0 ? `Berichte im Hafen einreichen (${unredeemedWonders.length})` : (hasMapMilestoneReady ? 'Karten-Meilenstein einlösen' : 'Alle Berichte eingereicht'))
            : `Nur in einem Hafen einlösbar${unredeemedWonders.length > 0 ? ` (${unredeemedWonders.length} offen)` : ''}`}
        </button>
      </div>
    </div>

    <div class="grid-2" style="max-height:52vh; overflow-y:auto; padding-right:4px;">
      ${[...DISCOVERY_WONDERS].sort((a, b) => {
        const fa = game.discoveries.found[a.id] ? (game.discoveries.turnedIn[a.id] ? 1 : 2) : 0;
        const fb = game.discoveries.found[b.id] ? (game.discoveries.turnedIn[b.id] ? 1 : 2) : 0;
        return fb - fa;
      }).map(dw => {
        const isFound = !!game.discoveries.found[dw.id];
        const isPaid = !!game.discoveries.turnedIn[dw.id];
        const biomeHint = dw.isPhenomenon
          ? (dw.inlandOnly ? 'Wanderndes Inland-Naturereignis (Landgang [G])' : 'Wanderndes See-/Küsten-Naturereignis (Fernglas [Z])')
          : (dw.inlandOnly ? 'Tiefes Insel-Hinterland (Nur per Landtrupp [G]!)' : (dw.biome === 'sea' ? 'Offene See & Riffe (Fernglas [Z])' : 'Unbewohnte Küste (Fernglas [Z] / Landgang)'));
        return `
          <div class="card-box" style="opacity:${isFound ? '1' : '0.72'};">
            <div class="card-title" style="color:${isFound ? '#fde047' : '#cbd5e1'};">${isFound ? dw.icon : (dw.isPhenomenon ? '' : '')} ${isFound ? escapeHtml(tr(dw.name_de, dw.name_en)) : (dw.isPhenomenon ? 'Unentdecktes Naturereignis' : 'Unbekanntes Weltwunder')}</div>
            <div class="card-desc">
              ${isFound
                ? `${dw.regionName ? `<span style="color:#38bdf8;"> ${escapeHtml(dw.regionName)}</span> • ` : ''}${isPaid ? 'Im Hafen bei der Gilde eingelöst' : `<strong style="color:#4ade80;"> Abgabewert im Hafen: +${dw.reward} </strong>`}`
                : `${biomeHint} • Prämie: ~${dw.reward} `}
            </div>
          </div>
        `;
      }).join('')}
    </div>
  `;
};

window.turnInAllDiscoveriesAtGuild = function() {
  ensureShipAndCaptainInventory();
  if (!window.currentPort) {
    logEvent('Entdecker-Gilde: Berichte & Karten-Meilensteine können nur persönlich in einem Hafen eingelöst werden!');
    return;
  }
  let totalGold = 0;
  let count = 0;
  DISCOVERY_WONDERS.forEach(dw => {
    if (game.discoveries.found[dw.id] && !game.discoveries.turnedIn[dw.id]) {
      game.discoveries.turnedIn[dw.id] = true;
      totalGold += dw.reward;
      count++;
    }
  });

  let revealed = 0;
  for (let i = 0; i < fowGrid.length; i++) if (fowGrid[i] > 0) revealed++;
  const pct = Math.floor((revealed / fowGrid.length) * 100);
  const milestone = Math.floor(pct / 25);
  const prevMilestone = game.discoveries.mapMilestoneClaimed || 0;
  if (milestone > prevMilestone) {
    const mapReward = (milestone - prevMilestone) * 320;
    totalGold += mapReward;
    game.discoveries.mapMilestoneClaimed = milestone;
  }

  if (totalGold <= 0) return;
  game.gold += totalGold;
  changePlayerReputation(count * 3 + 2);
  SoundFX.play('coin');
  grantCaptainXP(count * 35 + 20, `Entdecker-Gilde zahlt +${totalGold} Prämie für deine Berichte & Seekarten!`);
  updateHUD();
  if (document.getElementById('portOverlay').classList.contains('active')) renderPortModal();
  if (document.getElementById('shipInvOverlay').classList.contains('active')) renderShipInventoryModal();
};

window.MAX_HARBOR_INVESTMENT_GOLD = 4200;

window.investInOwnColonyOrPort = function(amount) {
  ensureShipAndCaptainInventory();
  if (window.ensureHideoutStructure) ensureHideoutStructure();
  const h = window.syncActiveHideoutPointer ? syncActiveHideoutPointer() : game.hideout;
  if (!h || !h.foundedPlotId) return;
  const curInv = h.baseInvestmentGold || 0;
  if (curInv >= window.MAX_HARBOR_INVESTMENT_GOLD) {
    logEvent('Maximales Infrastruktur-Limit (Cap) in diesem Hafen bereits erreicht!');
    return;
  }
  const actualAmt = Math.min(amount, window.MAX_HARBOR_INVESTMENT_GOLD - curInv);
  if (actualAmt <= 0 || game.gold < actualAmt) return;
  game.gold -= actualAmt;
  h.baseInvestmentGold = curInv + actualAmt;
  SoundFX.play('coin');
  logEvent(`+${actualAmt} in Hafen-Infrastruktur investiert (${h.baseInvestmentGold}/${window.MAX_HARBOR_INVESTMENT_GOLD} )!`);
  updateHUD();
  if (document.getElementById('hideoutOverlay').classList.contains('active')) renderHideoutModal();
};

window.getColonyInvestmentBonusPoints = function(portObj = null) {
  const h = portObj || (window.syncActiveHideoutPointer ? syncActiveHideoutPointer() : (window.game && game.hideout));
  const inv = (h && h.baseInvestmentGold) || 0;
  const bpBonus = (window.game && game.treasureMilestones && game.treasureMilestones.secretBlueprints) ? (game.treasureMilestones.secretBlueprints * 2) : 0;
  return Math.min(14, Math.floor(inv / 600) * 2 + bpBonus);
};

window.getColonyInvestmentYieldBonus = function(portObj = null) {
  const h = portObj || (window.syncActiveHideoutPointer ? syncActiveHideoutPointer() : (window.game && game.hideout));
  const inv = (h && h.baseInvestmentGold) || 0;
  return Math.min(0.60, (inv / 1000) * 0.12);
};

let currentShipInvTab = 'ship';

window.equipOwnedSpecialEquipment = function(eqId) {
  ensureShipAndCaptainInventory();
  const inDock = !!((currentPort && !game.isSneakingInPort && !game.isLandSidePortEntry) || window.nearGhostEnclave || (currentBasePlot && game.hideout && game.hideout.foundedPlotId));
  if (!inDock) {
    logEvent('Schiffs-Spezialausrüstung [R] kann nur im Dock (Hafen, Kolonie-Basis oder Enklave) umgerüstet werden!');
    return;
  }
  if (!player.ownedSpecialEquipment.includes(eqId)) return;
  player.specialEquipment = (player.specialEquipment === eqId) ? null : eqId;
  player.specialEquipCooldown = 0;
  recalcPlayerDerivedStats();
  SoundFX.play('sword');
  updateHUD();
  renderShipInventoryModal();
};

window.dismissOfficerFromShipInv = function(uid) {
  const inDock = !!(currentPort || (currentBasePlot && game.hideout && game.hideout.foundedPlotId));
  if (!inDock) {
    logEvent('Offiziere können nur in einem Hafen oder deiner Kolonie-Basis entlassen werden!');
    return;
  }
  if (window.dismissOfficer) {
    dismissOfficer(uid);
  } else {
    const idx = player.officers.findIndex(o => o.uid === uid);
    if (idx !== -1) player.officers.splice(idx, 1);
    recalcPlayerDerivedStats();
    updateHUD();
  }
  renderShipInventoryModal();
};


// ============================================================================
// v0.2.0 ETAPPE 3: 1869-HAUPTDECK, CREW-ENTLASSUNG, BONI/MALUSSE & UNTERE
//                  KAPITÄNS- & OFFIZIERSLEISTE (MIT SKILLTREE-DIREKTZUGRIFF)
// ============================================================================

function buildActiveBonusesAndMalusesHTML() {
  if (window.ensureShipPetsAndRatsState) ensureShipPetsAndRatsState();
  const mods = getOfficerModifiers();
  const cStats = getPlayerEquippedCannonStats();
  const dStats = getCaptainDuelStats();
  const ratObj = RATION_LEVELS[player.rationLevel || 'normal'] || RATION_LEVELS.normal;
  const alloc = getLiveCrewAllocation();
  const petObj = window.getActiveShipPetDef ? getActiveShipPetDef(player) : null;
  const ratsNow = Number(player.rats) || 0;

  const effFoodDelta = ((1 + (mods.foodConsumptionMult || 0)) * ratObj.foodMult) - 1.0;
  const effRumDelta  = ((1 + (mods.rumConsumptionMult || 0) + (hasCaptainPerk('perk_rum_alchemy') ? 0.10 : 0)) * ratObj.rumMult) - 1.0;
  const effRangeDelta = ((cStats.avgRangeMult || 1.0) * (player.rangeBonus || 1.0) * (1 + (mods.rangeMult || 0))) - 1.0;
  const effReefProt = Math.min(0.85, (mods.reefDamageReduction || 0) + (hasCaptainPerk('perk_iron_keel') ? 0.45 : 0));

  const metricDefs = [
    { label: 'Kanonenschaden', val: mods.damageMult || 0, type: 'pct', invertGood: false },
    { label: 'Nachladetempo', val: (mods.reloadMult || 0) + (player.rationLevel === 'double' ? 0.08 : 0), type: 'pct', invertGood: false },
    { label: 'Effektive Geschütz-Reichweite (inkl. Kaliber)', val: effRangeDelta, type: 'pct', invertGood: false },
    { label: 'Segelgeschwindigkeit', val: mods.speedMult || 0, type: 'pct', invertGood: false },
    { label: 'Ruder-Wendigkeit', val: mods.turnMult || 0, type: 'pct', invertGood: false },
    { label: 'Frachtgewichts-Faktor auf Segeltempo', val: (getCargoWeightFactor() - 1.0), type: 'pct', invertGood: false },
    { label: 'Crew-Arbeitseffektivität', val: mods.crewEfficiency || 0, type: 'pct', invertGood: false },
    { label: 'Max. Rumpf-HP Bonus', val: (mods.hullBonus || 0) + (hasCaptainPerk('perk_iron_keel') ? 75 : 0), type: 'int', invertGood: false },
    { label: 'Zusätzliche Achterkastell-Offizierskajüten', val: (player.extraOfficerCabins || 0), type: 'int', invertGood: false },
    { label: 'Frachtraum-Modifikator', val: (mods.cargoBonus || 0) + (player.hullSpaceShift || 0) * 12 - (player.extraOfficerCabins || 0) * 12, type: 'int', invertGood: false },
    { label: 'Max. Besatzungs-Plätze', val: (mods.crewCapBonus || 0) - (player.hullSpaceShift || 0) * 8 - (player.extraOfficerCabins || 0) * 10, type: 'int', invertGood: false },
    { label: 'Enterkampf-Nahkampf', val: mods.boardingMeleeBonus || 0, type: 'pct', invertGood: false },
    { label: 'Enterkampf-Fernkampf', val: mods.boardingRangedBonus || 0, type: 'pct', invertGood: false },
    { label: 'Duell-Meisterschaft (Hieb / Stich / Parade)', val: mods.duelMastery || 0, type: 'int', invertGood: false },
    { label: 'Kontor-Handelspreise', val: mods.tradeBonus || 0, type: 'pct', invertGood: false },
    { label: 'Prisen- & Kaperbeute', val: mods.lootMult || 0, type: 'pct', invertGood: false },
    { label: 'Sichtweite (Nebel des Krieges & Nacht)', val: mods.sightMult || 0, type: 'pct', invertGood: false },
    { label: 'Fernglas-Analysegeschwindigkeit', val: (mods.spyglassSpeed || 0) + (dStats.spyBonus || 0), type: 'pct', invertGood: false },
    { label: 'Rumpf-Reparatur auf See', val: (mods.hullRegen || 0) + (hasCaptainPerk('perk_klabautermann_tea') ? 1.4 : 0), type: 'dec', unit: '/Tick', invertGood: false },
    { label: 'Segel-Reparatur auf See', val: (mods.sailRegen || 0) + (hasCaptainPerk('perk_klabautermann_tea') ? 1.4 : 0), type: 'dec', unit: '/Tick', invertGood: false },
    { label: 'Proviantverbrauch (inkl. Ration)', val: effFoodDelta, type: 'pct', invertGood: true },
    { label: 'Rumverbrauch (inkl. Ration)', val: effRumDelta, type: 'pct', invertGood: true },
    { label: 'Moral-Erholung', val: (mods.moraleRegen || 0) + (ratObj.moraleShift * 0.04), type: 'dec', unit: '/Zyklus', invertGood: false },
    { label: 'Aktive Rattenbekämpfung (Katze / Rattenfänger)', val: mods.ratKillPower || 0, type: 'dec', unit: '/Tag', invertGood: false },
    { label: 'Rüstzeit Reise <-> Gefecht', val: mods.modeSwitchSec || 0, type: 'sec', invertGood: true },
    { label: 'Schutz vor Crew-Verlusten', val: mods.crewLossReduction || 0, type: 'pct', invertGood: false },
    { label: 'Seuchen- & Skorbutresistenz', val: mods.diseaseResist || 0, type: 'pct', invertGood: false },
    { label: 'Riff- & Untiefen-Schadensschutz', val: effReefProt, type: 'pct', invertGood: false },
    { label: 'Sturm- & Mahlstrom-Schutz', val: mods.stormShield || 0, type: 'pct', invertGood: false },
    { label: 'Meeresströmungs-Schub', val: mods.currentBoost || 0, type: 'pct', invertGood: false },
    { label: 'Werft- & Upgrade-Rabatt', val: mods.shipyardDiscount || 0, type: 'pct', invertGood: false },
    { label: 'Schatzsuche- & Expeditionsbonus', val: mods.treasureBonus || 0, type: 'pct', invertGood: false }
  ];

  const bonuses = [];
  const maluses = [];

  for (const m of metricDefs) {
    if (Math.abs(m.val) < 0.008) continue;
    const isPositiveEffect = m.invertGood ? (m.val < 0) : (m.val > 0);
    let valStr = '';
    if (m.type === 'pct') {
      const pct = Math.round(m.val * 100);
      if (pct === 0) continue;
      valStr = `${pct > 0 ? '+' : ''}${pct}%`;
    } else if (m.type === 'int') {
      const iv = Math.round(m.val);
      if (iv === 0) continue;
      valStr = `${iv > 0 ? '+' : ''}${iv}`;
    } else if (m.type === 'sec') {
      valStr = `${m.val > 0 ? '+' : ''}${m.val.toFixed(1)}s`;
    } else {
      valStr = `${m.val > 0 ? '+' : ''}${m.val.toFixed(2)}${m.unit || ''}`;
    }
    const entry = { label: m.label, valStr };
    if (isPositiveEffect) bonuses.push(entry);
    else maluses.push(entry);
  }

  if (petObj && petObj.mods && petObj.mods.ratGrowthDamp) {
    bonuses.push({ label: `${petObj.icon} ${td(petObj, 'short')}: Ratten-Vermehrungsbremse`, valStr: `-${Math.round(petObj.mods.ratGrowthDamp * 100)}% Brut` });
  }

  if (Math.abs(player.crewFocus || 0) >= 10) {
    if (player.crewFocus > 0) {
      bonuses.push({ label: 'Crew-Fokus: Geschützdecks', valStr: `${Math.round(alloc.gunCrewFactor * 100)}% Ladeleistung` });
      if (alloc.sailCrewFactor < 0.98) maluses.push({ label: 'Crew-Fokus: Unterbesetzte Segel', valStr: `${Math.round((alloc.sailCrewFactor - 1) * 100)}% Segeltempo` });
    } else {
      bonuses.push({ label: 'Crew-Fokus: Takelage & Ruder', valStr: `${Math.round(alloc.sailCrewFactor * 100)}% Segelbesetzung` });
      if (alloc.gunCrewFactor < 0.98) maluses.push({ label: 'Crew-Fokus: Weniger Kanoniere', valStr: `${Math.round((alloc.gunCrewFactor - 1) * 100)}% Ladetempo` });
    }
  } else {
    if (alloc.sailCrewFactor < 0.92) maluses.push({ label: 'Unterbesetzte Wache (zu wenig gesunde Matrosen)', valStr: `${Math.round((alloc.sailCrewFactor - 1) * 100)}% Segeltempo` });
  }

  if (ratsNow >= 3.5) {
    const protection = hasOfficerRole('rat_catcher') ? 0.55 : 1.0;
    const estFoodLoss = (ratsNow * 0.055 * protection).toFixed(2);
    maluses.push({ label: `Rattenfraß in der Proviantkammer (${ratsNow.toFixed(2)} Ratten)`, valStr: `-${estFoodLoss} /Tag` });
  }
  if (ratsNow >= 8.0) {
    const protection = hasOfficerRole('rat_catcher') ? 0.55 : 1.0;
    const spoilPct = Math.round(Math.min(0.55, (ratsNow - 6.0) * 0.022 * protection) * 100);
    maluses.push({ label: 'Warenfraß & Seuchengefahr durch Rattenplage', valStr: `${spoilPct}% Fraßrisiko/Tag` });
  }
  if (player.disease && DISEASES[player.disease]) {
    maluses.push({ label: `Aktive Seuche (${DISEASES[player.disease].name})`, valStr: `-${DISEASES[player.disease].moraleLoss} Moral / Crewverlust` });
  }

  const unlocks = [];
  if (canDrawMap()) unlocks.push('Seekarte zeichnen [M]');
  if (hasNavigatorForWaypoints()) unlocks.push('Kompass-Wegpunkte');
  if (hasShoalPilotRadar()) unlocks.push('Untiefen- & Kompass-Gefahrenradar');
  if (mods.sniperActive > 0) unlocks.push('Mastkorb-Scharfschütze');
  if (mods.merchantIntel > 0) unlocks.push('Kontor-Handelsauskunft');
  if (mods.canFoundBase > 0) unlocks.push('Kolonie-Gründung');
  if (mods.ravenScout > 0) unlocks.push('Ausguck-Rabe (Entdecker-Warnrufe)');
  if (hasOfficerRole('rat_catcher')) unlocks.push('Bilgen-Rattenfänger aktiv');
  if (hasOfficerRole('gunner')) unlocks.push('[4] Pulver-Salve');
  if (hasOfficerRole('carpenter') || hasOfficerRole('shipwright')) unlocks.push('[5] Not-Reparatur');

  return `
 <div class="card-box" style="margin-bottom:10px; background:#08121c; border-color:#d4af37;">
 <div class="card-title" style="margin-bottom:6px;"> Freigeschaltete Spezial-Fähigkeiten &amp; Systeme</div>
 <div style="display:flex; gap:6px; flex-wrap:wrap;">
 ${unlocks.length > 0
          ? unlocks.map(u => `<span class="badge" style="background:#143328; border:1px solid #2ecc71; color:#a7f3d0; padding:3px 8px; font-size:11px;"> ${u}</span>`).join('')
          : `<span style="color:#94a3b8; font-size:11.5px;">Noch keine Spezial-Rollen aktiv – heuere Offiziere oder Schiffstiere in Tavernen an!</span>`}
 </div>
 </div>

 <div class="grid-2" style="margin-bottom:12px;">
 <div class="card-box" style="border-color:#2ecc71; background:#071712; max-height:220px; overflow-y:auto;">
 <div class="card-title" style="color:#2ecc71; margin-bottom:6px;"> Aktive Boni (${bonuses.length})</div>
        ${bonuses.length === 0 ? `<div class="card-desc">Keine aktiven Boni.</div>` : `
          <div style="display:flex; flex-direction:column; gap:4px; font-size:11.5px;">
            ${bonuses.map(b => `
              <div style="display:flex; justify-content:space-between; border-bottom:1px solid rgba(46,204,113,0.16); padding-bottom:2px;">
                <span style="color:#cbd5e1;">${b.label}</span>
                <strong style="color:#4ade80;">${b.valStr}</strong>
              </div>
            `).join('')}
          </div>
        `}
 </div>

 <div class="card-box" style="border-color:#ef4444; background:#190b0e; max-height:220px; overflow-y:auto;">
 <div class="card-title" style="color:#ff7675; margin-bottom:6px;"> Aktive Malusse &amp; Risiken (${maluses.length})</div>
        ${maluses.length === 0 ? `<div class="card-desc" style="color:#a7f3d0;"> Aktuell keinerlei negative Abzüge aktiv!</div>` : `
          <div style="display:flex; flex-direction:column; gap:4px; font-size:11.5px;">
            ${maluses.map(m => `
              <div style="display:flex; justify-content:space-between; border-bottom:1px solid rgba(239,68,68,0.18); padding-bottom:2px;">
                <span style="color:#cbd5e1;">${m.label}</span>
                <strong style="color:#fca5a5;">${m.valStr}</strong>
              </div>
            `).join('')}
          </div>
        `}
      </div>
    </div>
  `;
}

function buildBottomCaptainAndOfficersDeckHTML(inDock) {
  if (window.ensureSkillTreesState) ensureSkillTreesState();
  const cap = game.captain;
  const wages = window.getDailyWageBreakdown ? getDailyWageBreakdown() : { total: 0, officerSalary: 0, crewWage: 0 };
  const stationed = (game.hideout && game.hideout.stationedOfficers) || [];
  const capSkillOnly = cap.skillPoints || 0;
  const capPerkOnly = cap.perkPoints || 0;
  const capPtsBadge = (capSkillOnly + capPerkOnly) > 0
    ? `(${capSkillOnly > 0 ? `+${capSkillOnly}S` : ''}${capSkillOnly > 0 && capPerkOnly > 0 ? '/' : ''}${capPerkOnly > 0 ? `+${capPerkOnly}` : ''})`
    : '';

  return `
 <div class="card-box" style="margin-top:10px; background:linear-gradient(180deg, #111c28, #091018); border:2px solid #d4af37;">
 <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:8px;">
 <div class="card-title" style="font-size:14px;"> Schiffsführung: Kapitän &amp; Flaggschiff-Stab (${(window.getFlagshipCabinOfficers ? getFlagshipCabinOfficers() : player.officers).length} / ${window.getEffectiveFlagshipMaxOfficers ? getEffectiveFlagshipMaxOfficers(player) : 4} Kajüten${(player.extraOfficerCabins || 0) > 0 ? ` <span style="color:#4ade80; font-size:11.5px;">[+${player.extraOfficerCabins} ausgebaut]</span>` : ''}${player.officers.length > (window.getFlagshipCabinOfficers ? getFlagshipCabinOfficers().length : player.officers.length) ? ` • +${player.officers.length - getFlagshipCabinOfficers().length} Flotten-Kapitän` : ''})</div>
 <div style="font-size:11.5px; color:#fde047;">
 Täglicher Unterhalt: <strong>${wages.total} /Tag</strong> (Crew: ${wages.crewWage} • Offiziere: ${wages.officerSalary} ${wages.shipMaintenance ? ` • Schiffe: ${wages.shipMaintenance} ` : ''})
        </div>
      </div>

      <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(156px, 1fr)); gap:8px;">
        <div class="card-box" style="padding:8px; background:#17130a; border:1.5px solid #ffd700;">
          <div>
            <div style="display:flex; gap:8px; align-items:center; margin-bottom:5px;">
              ${renderPortraitBox(cap.svg || cap.portraitId, 52, '#ffd700', cap.isGhostCaptain)}
              <div style="min-width:0;">
                <div class="card-title" style="font-size:12px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${escapeHtml(cap.name)}</div>
 <div style="font-size:10.5px; color:#fde047; font-weight:bold;"> Kapitän • Lv.${cap.level}</div>
                <div style="font-size:10px; color:#94a3b8;">XP: ${cap.xp}/${cap.xpNext}</div>
 </div>
 </div>
 </div>
 <div style="display:flex; gap:4px; margin-top:4px;">
 <button class="sm-btn" style="flex:1; border-color:#ffd700; color:#fde047;" onclick="openSkillTreeFocus('captain')">
 Skilltree ${capPtsBadge}
 </button>
 <button class="sm-btn" title="Duell-Waffen & Relikte" onclick="switchShipInvTab('captain')">Waffen</button>
 </div>
 </div>

 ${(() => {
          const effCabins = window.getEffectiveFlagshipMaxOfficers ? getEffectiveFlagshipMaxOfficers(player) : 4;
          const maxPossibleCabins = 4 + (window.getShipMaxExtraOfficerCabins ? getShipMaxExtraOfficerCabins(player.clsKey) : 0);
          const totalDisplaySlots = Math.max(effCabins, maxPossibleCabins);
          return Array.from({ length: totalDisplaySlots }, (_, idx) => idx);
        })().map(slot => {
          const effCabins = window.getEffectiveFlagshipMaxOfficers ? getEffectiveFlagshipMaxOfficers(player) : 4;
          if (slot >= effCabins) {
            const stageIdx = slot - 4;
            const bCost = window.getExtraCabinBuildCost ? getExtraCabinBuildCost(stageIdx) : 2200;
            const dockNow = window.isInAnyActiveDrydock && isInAnyActiveDrydock().ok;
            const canBuildRightHere = dockNow && slot === effCabins && game.gold >= bCost;
            return `
 <div class="card-box" style="padding:8px; border-style:dashed; border-color:#8b6914; background:rgba(28,18,8,0.55); opacity:0.86; justify-content:center; align-items:center; text-align:center; min-height:112px;">
 <div style="font-size:11.5px; color:#fde68a; font-weight:bold;"> Kajüte #${slot + 1} (Ausbau)</div>
 <div style="font-size:9.5px; color:#cbd5e1; margin:3px 0;">-10 Crew Kojen • -12 Fracht</div>
 ${dockNow && slot === effCabins
                  ? `<button class="sm-btn" style="border-color:#ffd700; color:#fef08a; margin-top:3px;" ${!canBuildRightHere ? 'disabled' : ''} onclick="adjustExtraOfficerCabins(1)"> Einbauen (${bCost} )</button>`
                  : `<div style="font-size:9.5px; color:#fbbf24;">Im Werft-Trockendock (${bCost} )</div>`}
              </div>
            `;
          }
          const cabinList = window.getFlagshipCabinOfficers ? getFlagshipCabinOfficers() : player.officers;
          const off = cabinList[slot];
          if (!off) {
            return `
              <div class="card-box" style="padding:8px; border-style:dashed; border-color:${slot >= 4 ? '#22c55e' : '#475569'}; opacity:0.75; justify-content:center; align-items:center; text-align:center; min-height:112px;">
                <div style="font-size:12px; color:${slot >= 4 ? '#86efac' : '#94a3b8'}; font-weight:bold;"> Offizier #${slot + 1}${slot >= 4 ? '' : ''}</div>
                <div style="font-size:10px; color:#94a3b8; margin-top:2px;">Freie Kajüte (Taverne)</div>
              </div>
            `;
          }
          const assignedShip = (player.fleet || []).find(e => e.uid === off.assignedShipUid || e.commanderUid === off.uid);
          const roleObj = OFFICER_ROLES.find(r => r.roleId === off.roleId) || off;
          const offLvl = off.level || 1;
          const offPts = off.skillPoints || 0;
          const posShort = off.posTrait ? tr(off.posTrait.name, off.posTrait.name_en || off.posTrait.name) : '—';
          const negShort = off.negTrait ? tr(off.negTrait.name, off.negTrait.name_en || off.negTrait.name) : '—';

          return `
            <div class="card-box" style="padding:8px; border-color:${off.isGhostOfficer ? '#10b981' : (assignedShip ? '#38bdf8' : '#8b6220')};">
              <div>
                <div style="display:flex; gap:7px; align-items:center; margin-bottom:4px;">
                  ${renderPortraitBox(off.svg || off.portraitId, 48, off.isGhostOfficer ? '#10b981' : '#d4af37', off.isGhostOfficer)}
                  <div style="min-width:0;">
                    <div class="card-title" style="font-size:11.5px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${escapeHtml(off.name)}</div>
                    <div style="font-size:10px; color:#38bdf8; font-weight:bold; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${off.isGhostOfficer ? td(off, 'title') : td(roleObj, 'title')}</div>
                    <div style="font-size:9.5px; color:#fde68a;">Lv.${offLvl} • ${off.salary || 6}• ${Math.round(off.morale)}%</div>
                  </div>
                </div>
                <div style="font-size:9.5px; color:#4ade80; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;" title="${escapeHtml(window.formatOfficerTrait ? formatOfficerTrait(off.posTrait) : posShort)}">+ ${escapeHtml(posShort)}</div>
                <div style="font-size:9.5px; color:#fca5a5; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;" title="${escapeHtml(window.formatOfficerTrait ? formatOfficerTrait(off.negTrait) : negShort)}">- ${escapeHtml(negShort)}</div>
              </div>
              <div style="display:flex; gap:4px; margin-top:5px;">
                <button class="sm-btn" style="flex:1; border-color:${offPts > 0 ? '#2ecc71' : '#38bdf8'}; color:${offPts > 0 ? '#a7f3d0' : '#bae6fd'};"
                  onclick="openSkillTreeFocus('${off.uid}')">
 Talente ${offPts > 0 ? `(+${offPts})` : ''}
                </button>
                <button class="sm-btn" style="border-color:#ef4444; color:#fca5a5;" title="${assignedShip ? 'Kommandiert Begleitschiff' : (inDock ? 'Offizier entlassen' : 'Entlassung nur im Hafen')}"
                  ${assignedShip || !inDock ? 'disabled' : ''} onclick="dismissOfficerFromShipInv('${off.uid}')">Entlassen</button>
 </div>
 </div>
 `;
        }).join('')}
      </div>
      ${stationed.length > 0 ? `<div style="margin-top:6px; font-size:11px; color:#c084fc;"> Stationierte Kolonie-Verwalter: <strong>${stationed.map(s => escapeHtml(s.name)).join(', ')}</strong></div>` : ''}
    </div>
  `;
}

window.toggleShipInventoryModal = function() {
  if (!window.game || !window.player) return;
  const ov = document.getElementById('shipInvOverlay');
  if (!ov) return;
  const willOpen = !ov.classList.contains('active');
  ov.classList.toggle('active', willOpen);
  if (willOpen) {
    if (window.ensureShipPetsAndRatsState) ensureShipPetsAndRatsState();
    if (window.ensureSkillTreesState) ensureSkillTreesState();
    syncSingleplayerPauseState();
    renderShipInventoryModal();
  } else {
    if (window.cutawayUiState) cutawayUiState.activeSlotPopup = null;
    if (window.flushPendingJettisonOnModalClose) flushPendingJettisonOnModalClose();
    syncSingleplayerPauseState();
  }
};

window.switchShipInvTab = function(tab) {
  currentShipInvTab = tab;
  renderShipInventoryModal();
};

window.renderShipInventoryModal = function() {
  ensureShipAndCaptainInventory();
  if (window.ensureShipPetsAndRatsState) ensureShipPetsAndRatsState();
  if (window.ensureSkillTreesState) ensureSkillTreesState();
  const body = document.getElementById('shipInvBody');
  if (!body) return;

  if (window.applySceneBackgroundToModal) {
    const scKey = currentShipInvTab === 'captain'
      ? 'armory_foundry'
      : (currentShipInvTab === 'guild' ? 'gov_merchant' : (currentShipInvTab === 'skilltree' ? 'gov_pirates' : 'shipyard_stone'));
    applySceneBackgroundToModal('shipInvOverlay', scKey);
  }

  const inDock = !!((currentPort && !game.isSneakingInPort && !game.isLandSidePortEntry) || (currentBasePlot && window.isPlotOwnedByPlayer && isPlotOwnedByPlayer(currentBasePlot.id)));
  const inSafeBerth = !!(inDock || currentVillage);
  const alloc = getLiveCrewAllocation();
  const duelStats = getCaptainDuelStats();
  const inv = game.captain.inventory;

  const selVessel = window.getSelectedCutawayShip ? getSelectedCutawayShip() : { ship: player, isFlagship: true };
  const activeShip = selVessel ? selVessel.ship : player;
  const isFlagshipSelected = selVessel ? selVessel.isFlagship : true;
  const minCrew = window.MIN_SAFE_SAILING_CREW || 6;
  const removableCrew = Math.max(0, Math.ceil(activeShip.crew || 0) - minCrew);

  const totalCapPts = (game.captain.skillPoints || 0) + (game.captain.perkPoints || 0);
  const totalOffPts = (player.officers || []).reduce((s, o) => s + (o.skillPoints || 0), 0);
  const badgePts = totalCapPts + totalOffPts;

  let tabHtml = '';

  if (currentShipInvTab === 'ship') {
    const shift = player.hullSpaceShift || 0;
    const focusLbl = player.crewFocus < -15
      ? `Segel-Fokus (${Math.abs(player.crewFocus)}%)`
      : (player.crewFocus > 15 ? `Geschütz-Fokus (+${player.crewFocus}%)` : 'Ausgewogen (50/50)');

    tabHtml = `
      ${window.renderShipCutawaySectionHTML ? renderShipCutawaySectionHTML() : ''}

 <div class="grid-3" style="margin-bottom:12px;">
 <div class="card-box" style="background:#0a141f; border-color:#d4af37;">
 <div>
 <div class="card-title"> Mannschafts-Rationen</div>
 <div class="card-desc" style="margin:3px 0 7px;">Steuert täglichen Proviant-/Rumverbrauch &amp; Moral:</div>
 <div style="display:flex; flex-direction:column; gap:5px;">
 ${Object.values(RATION_LEVELS).map(rl => {
                const act = player.rationLevel === rl.id;
                return `
                  <button class="action-btn" style="padding:5px 9px; background:${act ? '#2c2112' : '#0f172a'}; border-color:${act ? '#ffd700' : '#475569'};" onclick="setPlayerRationLevel('${rl.id}')">
                    <span>${rl.icon} ${tr(rl.name_de, rl.name_en)}</span>
                    <span style="color:#fde047;">${act ? 'Aktiv' : `${Math.round(rl.foodMult * 100)}%`}</span>
                  </button>
                `;
              }).join('')}
 </div>
 </div>
 </div>

 <div class="card-box" style="background:#0a141f; border-color:#38bdf8;">
 <div>
 <div style="display:flex; justify-content:space-between; align-items:center;">
 <div class="card-title"> Wachverteilung</div>
 <span id="liveCrewFocusValLabel" style="font-size:11px; color:#fde047; font-weight:bold;">${focusLbl}</span>
            </div>
            <div class="card-desc" style="margin:4px 0 8px;">
              Kampffähig: <strong>${getEffectiveHealthyCrew()} Mann</strong> (Effizienz ×${(alloc.effMult || 1).toFixed(2)})<br>
              Segel: <strong>${Math.round(alloc.sailCrewFactor * 100)}%</strong> &nbsp;|&nbsp; Geschütze: <strong>${Math.round(alloc.gunCrewFactor * 100)}%</strong>
 </div>
 <div style="display:flex; align-items:center; gap:8px; margin:8px 0;">
 <span style="font-size:11px; color:#38bdf8; font-weight:bold;"></span>
 <input type="range" min="-100" max="100" step="10" value="${player.crewFocus || 0}" oninput="setLiveCrewFocus(this.value)" onchange="renderShipInventoryModal()" style="flex:1; accent-color:#ffd700; cursor:pointer;">
 <span style="font-size:11px; color:#ef4444; font-weight:bold;"></span>
 </div>
 <button class="sm-btn" style="width:100%;" onclick="setLiveCrewFocus(0); renderShipInventoryModal();"> Auf 50/50 zurücksetzen</button>
 </div>
 </div>

 <div class="card-box" style="background:#0a141f; border-color:#a855f7;">
 <div>
 <div class="card-title"> Crew abmustern (Heuer sparen)</div>
 <div class="card-desc" style="margin:3px 0 8px;">
 Besatzung (${escapeHtml(activeShip.shipName || activeShip.name || 'Schiff')}): <strong>${Math.ceil(activeShip.crew)} / ${activeShip.maxCrew}</strong> (Min. ${minCrew})<br>
              <span style="color:${inSafeBerth ? '#4ade80' : '#fbbf24'};">${inSafeBerth ? 'Im Hafen/Dorf: Abmustern ohne Moralverlust' : 'Auf See: Abmustern kostet etwas Moral'}</span>
            </div>
            <div style="display:flex; gap:5px; margin-bottom:10px;">
              <button class="sm-btn" style="flex:1; border-color:#f59e0b; color:#fde68a;" ${removableCrew < 1 ? 'disabled' : ''}
                onclick="dismissCrewMembers(1, ${isFlagshipSelected ? 'null' : `'${activeShip.uid}'`})">-1 Crew</button>
              <button class="sm-btn" style="flex:1; border-color:#f59e0b; color:#fde68a;" ${removableCrew < 1 ? 'disabled' : ''}
                onclick="dismissCrewMembers(5, ${isFlagshipSelected ? 'null' : `'${activeShip.uid}'`})">-5 Crew</button>
              <button class="sm-btn" style="flex:1; border-color:#ef4444; color:#fecaca;" ${removableCrew < 1 ? 'disabled' : ''}
                onclick="dismissCrewMembers(10, ${isFlagshipSelected ? 'null' : `'${activeShip.uid}'`})">-10 Crew</button>
 </div>

 <div style="padding-top:7px; border-top:1px solid #263545; font-size:11px; color:#94a3b8;">
 Zwischendeck: <strong style="color:#e2e8f0;">${shift > 0 ? `+${shift * 12} / -${shift * 8} ` : (shift < 0 ? `${shift * 12} / +${Math.abs(shift) * 8} ` : 'Ausgewogen')}</strong> •
 Kajüten: <strong style="color:#4ade80;">${window.getEffectiveFlagshipMaxOfficers ? getEffectiveFlagshipMaxOfficers(player) : 4}/${4 + (window.getShipMaxExtraOfficerCabins ? getShipMaxExtraOfficerCabins(player.clsKey) : 0)}</strong><br>
 <span style="color:#fde047;"> Umbau von Zwischendeck &amp; Achterkajüten im Trockendock der Werft!</span>
 </div>
 </div>
 </div>
 </div>

 ${buildActiveBonusesAndMalusesHTML()}

      ${buildBottomCaptainAndOfficersDeckHTML(inDock)}
    `;
  } else if (currentShipInvTab === 'skilltree') {
    tabHtml = `
      ${window.renderSkillTreesTabHTML ? renderSkillTreesTabHTML() : ''}
      ${buildBottomCaptainAndOfficersDeckHTML(inDock)}
    `;
  } else if (currentShipInvTab === 'captain') {
    const canShop = !!(currentPort || currentVillage);
    tabHtml = `
      <div class="card-box" style="margin-bottom:12px; background:#09131d; border-color:#ffd700;">
        <div style="display:flex; gap:14px; align-items:center;">
          ${renderPortraitBox(game.captain.svg, 76, '#ffd700', game.captain.isGhostCaptain)}
 <div>
 <div class="card-title" style="font-size:15px;"> Deine Kampfwerte im 1-gegen-1-Kapitänsduell</div>
 <div class="card-desc" style="color:#e2e8f0; font-size:12.5px; margin:4px 0 0;">
 Ausdauer: <strong>${duelStats.maxHp} HP</strong> &nbsp;|&nbsp;
 Hoher Hieb: <strong style="color:#fb923c;">${duelStats.slash}</strong> &nbsp;|&nbsp;
 Ausfallstich: <strong style="color:#38bdf8;">${duelStats.thrust}</strong> &nbsp;|&nbsp;
 Parade &amp; Finte: <strong style="color:#2ecc71;">${duelStats.parry}</strong>
              ${duelStats.openerDmg > 0 ? ` &nbsp;|&nbsp; Eröffnungsschuss: <strong style="color:#fde047;">-${duelStats.openerDmg} HP</strong>` : ''}
            </div>
          </div>
        </div>
      </div>

      <div class="grid-2">
        ${CAPTAIN_ITEMS.map(it => {
          const owned = inv.owned.includes(it.id);
          const isEq = inv.equipped[it.slot] === it.id;
          return `
            <div class="card-box" style="border-color:${isEq ? '#2ecc71' : (owned ? '#d4af37' : '#475569')}; opacity:${(!owned && it.treasureOnly) ? '0.68' : '1'};">
              <div>
                <div style="display:flex; justify-content:space-between; align-items:center; gap:4px;">
                  <div class="card-title">${it.icon} ${tr(it.name_de, it.name_en)}</div>
                  <div>${it.treasureOnly ? '<span class="relic-badge">RELIKT</span> ' : ''}<span class="badge badge-norm">${it.slot.toUpperCase()}</span></div>
                </div>
                <div class="card-desc">${it.desc_de}</div>
              </div>
              <button class="action-btn" ${!owned && (it.treasureOnly || !canShop || game.gold < it.cost) ? 'disabled' : ''} onclick="buyOrEquipCaptainItem('${it.id}')">
                <span>${isEq ? 'Angelegt (Ablegen)' : (owned ? 'Anlegen' : (it.treasureOnly ? 'Nur bei Schatzsuchen zu finden!' : (canShop ? 'Erwerben & Anlegen' : 'Nur bei Händlern an Land')))}</span>
                <span>${owned || it.treasureOnly ? '' : it.cost + ''}</span>
              </button>
            </div>
          `;
        }).join('')}
      </div>

      ${buildBottomCaptainAndOfficersDeckHTML(inDock)}
    `;
  } else {
    tabHtml = window.buildUnifiedGuildAndTreasureHTML(!!window.currentPort);
  }

  body.innerHTML = `
    <div class="tabs-bar">
      <button class="tab-btn ${currentShipInvTab === 'ship' ? 'active' : ''}" onclick="switchShipInvTab('ship')"> 1869-Schiffsquerschnitt, Ladung &amp; Crew</button>
 <button class="tab-btn ${currentShipInvTab === 'skilltree' ? 'active' : ''}" onclick="switchShipInvTab('skilltree')"> Kapitäns- &amp; Offiziers-Skilltrees ${badgePts > 0 ? `<span class="badge" style="background:#15803d; color:#fff; margin-left:4px;">+${badgePts}</span>` : ''}</button>
      <button class="tab-btn ${currentShipInvTab === 'captain' ? 'active' : ''}" onclick="switchShipInvTab('captain')"> Duell-Waffenkammer</button>
 <button class="tab-btn ${currentShipInvTab === 'guild' ? 'active' : ''}" onclick="switchShipInvTab('guild')"> Entdecker-Gilde (${Object.keys(game.discoveries.found || {}).length}/${DISCOVERY_WONDERS.length})</button>
    </div>
    ${tabHtml}
  `;

  if (currentShipInvTab === 'ship' && window.drawShipCutawayCanvas) {
    drawShipCutawayCanvas();
    if (window.bindShipCutawayCanvasEvents) bindShipCutawayCanvasEvents();
    if (window.renderCutawaySlotPopupDOM) renderCutawaySlotPopupDOM();
  }
};