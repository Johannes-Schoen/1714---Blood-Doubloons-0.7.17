// ============================================================================
// hideout_logbook.js - 1714 - Blood and Doubloons
//                      Freier Kolonie-Basisbau, LIVE heruntertickender Bau-Timer,
//                      Kolonie-Investitionen, Lösegeld-Tresor, Logbuch &
//                      Interaktives Point-&-Click-Panorama der Geister-Enklave!
// ============================================================================

let currentLogbookTab = 'chronicle';
let currentEnclaveTab = 'overview';
window.nearGhostEnclave = false;

window.formatClockFromTimeOfDay = function(tod) {
  const norm = ((tod % 1) + 1) % 1;
  const totalMinutes = Math.floor(norm * 24 * 60);
  const hours = String(Math.floor(totalMinutes / 60)).padStart(2, '0');
  const mins = String(totalMinutes % 60).padStart(2, '0');
  return `${hours}:${mins}`;
};

window.isNightTime = function() {
  if (!window.game) return false;
  const hour = Math.floor(((game.timeOfDay % 1 + 1) % 1) * 24);
  return hour >= 20 || hour < 5;
};

window.addLogbookEntry = function(msg, category = 'general') {
  if (!window.game) return;
  game.logbook = game.logbook || [];
  const dayNum = Math.floor((game.time || 0) / TICKS_PER_GAME_DAY) + 1;
  const clock = formatClockFromTimeOfDay(game.timeOfDay || 0.35);
  game.logbook.unshift({ day: dayNum, clock, text: msg, category });
  if (game.logbook.length > 85) game.logbook.length = 85;
};

window.changePlayerReputation = function(delta, reasonText = '') {
  if (!window.game || delta === 0) return;
  const oldVal = game.reputation !== undefined ? game.reputation : 0;
  // Ruf-Ausschläge um ~45% abgeschwächt für sanftere Eskalation!
  const scaledDelta = delta > 0 ? Math.max(1, Math.round(delta * 0.55)) : Math.min(-1, Math.round(delta * 0.55));
  const newVal = Math.max(-100, Math.min(100, oldVal + scaledDelta));
  game.reputation = newVal;
  if (reasonText) {
    const sign = scaledDelta > 0 ? `+${scaledDelta}` : `${scaledDelta}`;
    logEvent(`${reasonText} [${t('reputationLabel')} ${sign} -> ${newVal}]`);
  }
  if (window.updateHUD) updateHUD();
};

window.getDailyTributeIncome = function() {
  if (!window.game || !game.conqueredPorts) return 0;
  let sum = 0;
  for (const [pid, info] of Object.entries(game.conqueredPorts)) {
    const p = PORTS.find(x => x.id === pid);
    if (p && info && info.dailyTribute > 0) sum += info.dailyTribute;
  }
  return sum;
};

window.getDailyWageBreakdown = function() {
  if (!window.player || !window.game) {
    return { crewWage: 0, officerSalary: 0, shipMaintenance: 0, hideoutUpkeep: 0, hideoutFoodUpkeep: 0, hideoutFoodProd: 0, tributeIncome: 0, total: 0 };
  }
  if (window.ensureHideoutStructure) ensureHideoutStructure();
  const mainCrew = Math.ceil(player.crew || 0);
  const escortCrew = (player.fleet || []).reduce((s, e) => s + Math.ceil(e.crew || 0), 0);
  const crewWage = Math.round((mainCrew + escortCrew) * CREW_DAILY_WAGE);

  const shipOfficers = player.officers || [];
  let stationedAll = [];
  (game.ownedPorts || []).forEach(op => {
    stationedAll = stationedAll.concat(op.stationedOfficers || []);
  });
  let convoyOfficers = [];
  (game.tradeConvoys || []).forEach(cv => {
    (cv.ships || []).forEach(sh => { if (sh.captainOfficer) convoyOfficers.push(sh.captainOfficer); });
    if (cv.merchantOfficer) convoyOfficers.push(cv.merchantOfficer);
  });
  const officerSalary = [...shipOfficers, ...stationedAll, ...convoyOfficers].reduce((s, o) => s + (o.salary || 6), 0);

  let hideoutUpkeep = 0;
  let hideoutFoodUpkeep = 0;
  let hideoutFoodProd = 0;
  (game.ownedPorts || []).forEach(op => {
    if (!op.foundedPlotId || !op.buildings) return;
    HIDEOUT_BUILDINGS.forEach(def => {
      const bState = op.buildings[def.id];
      if (bState && bState.level > 0) hideoutUpkeep += bState.level * def.upkeepGoldPerLvl;
    });
    if (window.getHarborDailyFoodBalance) {
      const fb = getHarborDailyFoodBalance(op);
      hideoutFoodUpkeep += fb.demand;
      hideoutFoodProd += fb.expectedFisheryProd;
    }
  });

  const mainShipTpl = SHIP_CLASSES[player.clsKey] || SHIP_CLASSES.sloop;
  let shipMaintenance = mainShipTpl.dailyShipUpkeep || 0;
  (player.fleet || []).forEach(esc => {
    const eTpl = SHIP_CLASSES[esc.clsKey] || SHIP_CLASSES.sloop;
    shipMaintenance += Math.round((eTpl.dailyShipUpkeep || 0) * 0.75);
  });

  const tributeIncome = getDailyTributeIncome();
  return {
    crewWage, officerSalary, shipMaintenance, hideoutUpkeep,
    hideoutFoodUpkeep, hideoutFoodProd, tributeIncome,
    total: crewWage + officerSalary + shipMaintenance + hideoutUpkeep
  };
};

window.payDailyCrewAndOfficerWages = function() {
  if (!window.game || !window.player) return;
  ensureHideoutStructure();

  const trib = getDailyTributeIncome();
  if (trib > 0) {
    if (game.ownedPorts && game.ownedPorts.length > 0) {
      game.ownedPorts[0].bankGold = (game.ownedPorts[0].bankGold || 0) + trib;
    } else {
      game.gold += trib;
    }
  }

  const wages = getDailyWageBreakdown();
  const due = wages.crewWage + wages.officerSalary;
  if (due <= 0) return;

  if (game.gold >= due) {
    game.gold -= due;
  } else {
    const richPort = (game.ownedPorts || []).find(op => (op.bankGold || 0) >= due);
    if (richPort) {
      richPort.bankGold -= due;
    } else {
      game.gold = 0;
      player.morale = Math.max(5, player.morale - 14);
      player.officers.forEach(o => { o.morale = Math.max(15, o.morale - 15); });
      logEvent(`ZAHLUNGSUNFÄHIG! Heuer (${due} ) konnte nicht beglichen werden – Moral sinkt!`);
    }
  }
};

window._renameShipTargetUid = null;
window._renameHarborPlotId = null;

function ensureRenameShipModalDOM() {
  let ov = document.getElementById('renameShipOverlay');
  if (ov) return ov;
  ov = document.createElement('div');
  ov.id = 'renameShipOverlay';
  ov.className = 'overlay';
  ov.style.cssText = 'z-index:96; background:rgba(3, 8, 15, 0.78); backdrop-filter:blur(3px);';
  ov.innerHTML = `
 <div class="modal-card" style="width:440px; max-width:92vw; padding:18px 20px; border:2px solid #d4af37; background:linear-gradient(180deg, #101b28 0%, #09111a 100%); box-shadow:0 18px 44px rgba(0,0,0,0.92);">
 <div class="modal-header" style="margin-bottom:10px; padding-bottom:8px; border-bottom:1px solid #334155;">
 <h2 id="renameShipModalTitle" style="color:#ffd700; font-size:18px; margin:0;"> Schiff umbenennen</h2>
 <button class="sm-btn" onclick="closeRenameShipModal()">Abbrechen</button>
 </div>
 <div style="font-size:12px; color:#cbd5e1; margin-bottom:8px;">
 Gib den neuen Namen für dein Schiff ein (max. 34 Zeichen):
 </div>
 <input id="renameShipInputField" type="text" maxlength="34"
 style="width:100%; box-sizing:border-box; background:#060d14; border:1.5px solid #d4af37; color:#ffd700; padding:9px 11px; border-radius:6px; font-size:14px; font-weight:bold; outline:none;" />
 <div style="display:flex; justify-content:flex-end; gap:8px; margin-top:14px;">
 <button class="action-btn" onclick="closeRenameShipModal()"><span>Abbrechen (Esc)</span></button>
 <button class="primary-btn" style="padding:7px 16px;" onclick="confirmRenameShipModal()"> Namen übernehmen</button>
 </div>
 </div>
 `;
  ov.addEventListener('mousedown', ev => {
    if (ev.target === ov) closeRenameShipModal();
  });
  document.body.appendChild(ov);

  const inp = ov.querySelector('#renameShipInputField');
  if (inp) {
    inp.addEventListener('keydown', ev => {
      ev.stopPropagation();
      if (ev.key === 'Enter') {
        ev.preventDefault();
        confirmRenameShipModal();
      } else if (ev.key === 'Escape') {
        ev.preventDefault();
        closeRenameShipModal();
      }
    });
  }
  return ov;
}

window.closeRenameShipModal = function() {
  const ov = document.getElementById('renameShipOverlay');
  if (ov) ov.classList.remove('active');
  window._renameShipTargetUid = null;
  window._renameHarborPlotId = null;
  if (window.syncSingleplayerPauseState) syncSingleplayerPauseState();
};

window.confirmRenameShipModal = function() {
  if (!window.player) { closeRenameShipModal(); return; }
  const inp = document.getElementById('renameShipInputField');
  const raw = inp ? inp.value : '';
  const clean = raw.replace(/[<>"]/g, '').trim().slice(0, 34);
  if (!clean) {
    closeRenameShipModal();
    return;
  }

  if (window._renameHarborPlotId) {
    ensureHideoutStructure();
    const hp = window.getOwnedPortByPlotId ? getOwnedPortByPlotId(window._renameHarborPlotId) : null;
    if (hp) {
      hp.customBaseName = clean.slice(0, 32);
      if (window.NetClient && NetClient.isConnected()) NetClient.sendBaseClaim(hp.foundedPlotId, hp.customBaseName);
      closeRenameShipModal();
      if (window.SoundFX) SoundFX.play('coin');
      logEvent(`Eigener Hafen umbenannt in „${hp.customBaseName}“!`);
      if (document.getElementById('hideoutOverlay') && document.getElementById('hideoutOverlay').classList.contains('active')) renderHideoutModal();
      if (window.updateHUD) updateHUD();
      return;
    }
    closeRenameShipModal();
    return;
  }

  let targetObj = null;
  if (window._renameShipTargetUid) {
    targetObj = (player.fleet || []).find(e => e.uid === window._renameShipTargetUid);
    if (!targetObj) { closeRenameShipModal(); return; }
    targetObj.name = clean;
  } else {
    player.shipName = clean;
  }

  closeRenameShipModal();
  if (window.SoundFX) SoundFX.play('coin');
  logEvent(`Schiffsname geändert in „${clean}“!`);
  if (document.getElementById('captainOverlay') && document.getElementById('captainOverlay').classList.contains('active') && window.renderCaptainModal) renderCaptainModal();
  if (document.getElementById('portOverlay') && document.getElementById('portOverlay').classList.contains('active') && window.renderPortModal) renderPortModal();
  if (document.getElementById('enclaveOverlay') && document.getElementById('enclaveOverlay').classList.contains('active') && window.renderEnclaveModal) renderEnclaveModal();
  if (document.getElementById('shipInvOverlay') && document.getElementById('shipInvOverlay').classList.contains('active') && window.renderShipInventoryModal) renderShipInventoryModal();
  if (window.updateHUD) updateHUD();
};

window.promptRenameOwnedHarbor = function(plotId = null) {
  ensureHideoutStructure();
  const h = plotId ? getOwnedPortByPlotId(plotId) : syncActiveHideoutPointer();
  if (!h || !h.foundedPlotId) return;
  const bp = BASE_PLOTS.find(b => b.id === h.foundedPlotId);
  window._renameShipTargetUid = null;
  window._renameHarborPlotId = h.foundedPlotId;
  const ov = ensureRenameShipModalDOM();
  const titleEl = ov.querySelector('#renameShipModalTitle');
  const inp = ov.querySelector('#renameShipInputField');
  if (titleEl) titleEl.textContent = 'Eigenen Hafen umbenennen';
  if (inp) {
    inp.value = h.customBaseName || (bp ? td(bp, 'name') : 'Hafen');
    setTimeout(() => { inp.focus(); inp.select(); }, 30);
  }
  ov.classList.add('active');
};

window.promptRenameShip = function(escortUid = null) {
  if (!window.player) return;
  window._renameHarborPlotId = null;
  let currentName = player.shipName || 'Flaggschiff';
  let titleLabel = 'Flaggschiff umbenennen';
  if (escortUid) {
    const targetObj = (player.fleet || []).find(e => e.uid === escortUid);
    if (!targetObj) return;
    currentName = targetObj.name || 'Begleitschiff';
    titleLabel = 'Begleitschiff umbenennen';
  }

  window._renameShipTargetUid = escortUid || null;
  const ov = ensureRenameShipModalDOM();
  const titleEl = document.getElementById('renameShipModalTitle');
  if (titleEl) titleEl.textContent = titleLabel;
  const inp = document.getElementById('renameShipInputField');
  ov.classList.add('active');
  if (window.game && !game.isMultiplayer) game.paused = true;
  if (inp) {
    inp.value = currentName;
    setTimeout(() => { inp.focus(); inp.select(); }, 20);
  }
};

window.renderWaitTimeWidgetHTML = function(contextRefreshFnName) {
  if (window.game && game.isMultiplayer) {
    return `<span style="font-size:11.5px; color:#38bdf8; font-weight:bold;"> ${formatClockFromTimeOfDay(game.timeOfDay)} (Live)</span>`;
  }
  const curClock = formatClockFromTimeOfDay(game ? game.timeOfDay : 0.5);
  const curHour = Math.floor(((game ? game.timeOfDay : 0.5) * 24) % 24);
  const defaultTarget = (curHour + 6) % 24;
  const hoursOptions = [];
  for (let h = 0; h < 24; h++) {
    hoursOptions.push(`<option value="${h}" ${h === defaultTarget ? 'selected' : ''}>${String(h).padStart(2, '0')}:00 ${h >= 20 || h < 5 ? '' : ''}</option>`);
  }
  return `
 <div style="display:inline-flex; align-items:center; gap:6px; background:rgba(9,19,29,0.92); border:1px solid #5a4628; padding:5px 10px; border-radius:6px;">
 <span style="font-size:11.5px; color:#fde047;"> ${curClock}</span>
      <select id="waitTargetHourSelect_${contextRefreshFnName}" style="background:#14202c; color:#ffd700; border:1px solid #d4af37; padding:3px 6px; border-radius:4px; font-size:11.5px; font-weight:bold;">
        ${hoursOptions.join('')}
      </select>
      <button class="sm-btn" onclick="waitUntilSelectedHour('${contextRefreshFnName}')">${t('waitUntilBtn')}</button>
    </div>
  `;
};

window.waitUntilSelectedHour = function(contextRefreshFnName) {
  if (!window.game || !window.player || game.isMultiplayer) return;
  const sel = document.getElementById('waitTargetHourSelect_' + contextRefreshFnName);
  const targetHour = sel ? parseInt(sel.value, 10) : 0;
  if (isNaN(targetHour)) return;

  const targetTod = (targetHour % 24) / 24;
  const curTod = ((game.timeOfDay % 1) + 1) % 1;
  let deltaTod = targetTod - curTod;
  if (deltaTod <= 0.005) deltaTod += 1.0;

  const ticksAdvanced = Math.round(deltaTod * TICKS_PER_GAME_DAY);
  game.time += ticksAdvanced;
  game.timeOfDay = targetTod;

  FISHING_VILLAGES.forEach(fv => {
    if (fv.raidCooldown && fv.raidCooldown > 0) {
      fv.raidCooldown = Math.max(0, fv.raidCooldown - ticksAdvanced);
      if (fv.raidCooldown === 0) { fv.foodStock = Math.max(fv.foodStock || 0, 12); fv.crewAvail = Math.max(fv.crewAvail || 0, 4); }
    }
  });

  updateHideoutConstruction(ticksAdvanced / 60);
  const econCycles = Math.floor(ticksAdvanced / 2200);
  for (let i = 0; i < econCycles; i++) {
    runHideoutDailyProduction();
    payDailyCrewAndOfficerWages();
    if (window.updateDailyShipRats) updateDailyShipRats();
  }
  if (econCycles > 0) {
    PORTS.forEach(p => { p.tavernRoundBought = false; p.sharkLoanTaken = false; });
  }
  if (window.syncGhostShipsToDayNight) syncGhostShipsToDayNight();
  SoundFX.play('sail_flap');
  updateHUD();
  if (contextRefreshFnName && typeof window[contextRefreshFnName] === 'function') window[contextRefreshFnName]();
};

// ============================================================================
// v0.7.0 MULTI-HAFEN-KOLONIEN, BAUMEISTER-SICHTBARKEIT, NAHRUNGS-UPKEEP,
//        ZOLL-HANDELSKONTOR, WERFT-ANKERDEPOT & 3-SCHIFF-HANDELSROUTEN!
// ============================================================================
window.currentHideoutTab = 'buildings';
window.selectedOwnedPlotIdInModal = null;
window.hideoutDemolishUnlocked = false;
window.convoyDraftState = null;

window.createBlankOwnedPortObject = function(plotId, customName = '') {
  const blds = {};
  HIDEOUT_BUILDINGS.forEach(def => {
    blds[def.id] = { level: 0, constructingTo: 0, buildRemainingSec: 0, buildTotalSec: 0, officerUid: null };
  });
  const rules = {};
  GOODS.filter(g => !g.isCannon).forEach(g => {
    rules[g.id] = {
      sellEnabled: false,
      minKeepQty: g.id === 'food' ? 25 : 10,
      sellPrice: Math.max(2, Math.round(g.basePrice * 1.05)),
      buyEnabled: false,
      targetBuyQty: g.id === 'food' ? 30 : 15,
      buyPrice: Math.max(2, Math.round(g.basePrice * 0.95))
    };
  });
  return {
    foundedPlotId: plotId,
    customBaseName: customName || '',
    bankGold: 0,
    baseInvestmentGold: 0,
    storedCargo: { food: 18 },
    recruitsAvail: 0,
    stationedOfficers: [],
    mooredShips: [],
    marketRules: rules,
    buildings: blds,
    fortHp: 0,
    maxFortHp: 0,
    fortCooldown: 0
  };
};

window.normalizeSingleOwnedPortObj = function(h) {
  if (!h) return;
  h.customBaseName = h.customBaseName || '';
  h.bankGold = h.bankGold || 0;
  h.baseInvestmentGold = h.baseInvestmentGold || 0;
  h.storedCargo = h.storedCargo || {};
  h.recruitsAvail = h.recruitsAvail || 0;
  h.stationedOfficers = h.stationedOfficers || [];
  h.mooredShips = h.mooredShips || [];
  h.marketRules = h.marketRules || {};

  GOODS.filter(g => !g.isCannon).forEach(g => {
    if (!h.marketRules[g.id]) {
      h.marketRules[g.id] = {
        sellEnabled: false,
        minKeepQty: g.id === 'food' ? 25 : 10,
        sellPrice: Math.max(2, Math.round(g.basePrice * 1.05)),
        buyEnabled: false,
        targetBuyQty: g.id === 'food' ? 30 : 15,
        buyPrice: Math.max(2, Math.round(g.basePrice * 0.95))
      };
    }
  });

  if (!h.buildings) {
    h.buildings = {};
    HIDEOUT_BUILDINGS.forEach(def => {
      const legacyLvl = (h.upgrades && h.upgrades[def.id]) || 0;
      h.buildings[def.id] = { level: legacyLvl, constructingTo: 0, buildRemainingSec: 0, buildTotalSec: 0, officerUid: null };
    });
  } else {
    HIDEOUT_BUILDINGS.forEach(def => {
      if (!h.buildings[def.id]) h.buildings[def.id] = { level: 0, constructingTo: 0, buildRemainingSec: 0, buildTotalSec: 0, officerUid: null };
    });
  }

  h.stationedOfficers.forEach(o => {
    const g = detectCharacterGender(o.name, o.gender);
    if (!o.portraitId) o.portraitId = pickPortraitForRole(o.roleId, o.faction, o.portraitSeed || 50, !!o.isGhostOfficer, g);
    o.svg = renderPortraitSprite(o.portraitId, !!o.isGhostOfficer);
  });

  const fortLvl = (h.buildings && h.buildings.coastal_fort && h.buildings.coastal_fort.level) || 0;
  h.maxFortHp = fortLvl * 650;
  if (h.fortHp === undefined || h.fortHp > h.maxFortHp) h.fortHp = h.maxFortHp;
  h.fortCooldown = h.fortCooldown || 0;
};

window.ensureHideoutStructure = function() {
  if (!window.game) return;
  game.ownedPorts = Array.isArray(game.ownedPorts) ? game.ownedPorts : [];
  game.tradeConvoys = Array.isArray(game.tradeConvoys) ? game.tradeConvoys : [];

  // Nahtlose Migration älterer Savegames mit einzelnem `game.hideout`
  if (game.hideout && game.hideout.foundedPlotId && !game.ownedPorts.some(p => p.foundedPlotId === game.hideout.foundedPlotId)) {
    const migrated = game.hideout;
    if (!migrated.baseInvestmentGold && game.baseInvestmentGold) {
      migrated.baseInvestmentGold = game.baseInvestmentGold;
    }
    normalizeSingleOwnedPortObj(migrated);
    game.ownedPorts.push(migrated);
  }

  game.ownedPorts = game.ownedPorts.filter(p => p && p.foundedPlotId);
  game.ownedPorts.forEach(p => normalizeSingleOwnedPortObj(p));

  // Rehydriere Kapitäns-/Händler-Porträts auf aktiven Handelskonvois (wichtig nach Savegame-Load)
  game.tradeConvoys.forEach(cv => {
    (cv.ships || []).forEach(sh => {
      if (sh.captainOfficer) {
        const g = detectCharacterGender(sh.captainOfficer.name, sh.captainOfficer.gender);
        if (!sh.captainOfficer.portraitId) sh.captainOfficer.portraitId = pickPortraitForRole(sh.captainOfficer.roleId, sh.captainOfficer.faction, 42, !!sh.captainOfficer.isGhostOfficer, g);
        sh.captainOfficer.svg = renderPortraitSprite(sh.captainOfficer.portraitId, !!sh.captainOfficer.isGhostOfficer);
      }
    });
    if (cv.merchantOfficer) {
      const g = detectCharacterGender(cv.merchantOfficer.name, cv.merchantOfficer.gender);
      if (!cv.merchantOfficer.portraitId) cv.merchantOfficer.portraitId = pickPortraitForRole(cv.merchantOfficer.roleId, cv.merchantOfficer.faction, 44, !!cv.merchantOfficer.isGhostOfficer, g);
      cv.merchantOfficer.svg = renderPortraitSprite(cv.merchantOfficer.portraitId, !!cv.merchantOfficer.isGhostOfficer);
    }
  });

  syncActiveHideoutPointer();
};

window.getOwnedPortByPlotId = function(plotId) {
  if (!window.game || !Array.isArray(game.ownedPorts) || !plotId) return null;
  return game.ownedPorts.find(p => p.foundedPlotId === plotId) || null;
};

window.isPlotOwnedByPlayer = function(plotId) {
  return !!window.getOwnedPortByPlotId(plotId);
};

window.getAllOwnedPorts = function() {
  if (!window.game) return [];
  ensureHideoutStructure();
  return game.ownedPorts || [];
};

window.syncActiveHideoutPointer = function(preferredPlotId = null) {
  if (!window.game) return null;
  const list = game.ownedPorts || [];
  let active = null;
  if (preferredPlotId) active = list.find(p => p.foundedPlotId === preferredPlotId) || null;
  if (!active && window.selectedOwnedPlotIdInModal) active = list.find(p => p.foundedPlotId === window.selectedOwnedPlotIdInModal) || null;
  if (!active && window.currentBasePlot) active = list.find(p => p.foundedPlotId === currentBasePlot.id) || null;
  if (!active && list.length > 0) active = list[0];

  if (active) {
    game.hideout = active;
  } else {
    // Leeres Kompatibilitäts-Objekt, solange noch kein einziger eigener Hafen gegründet wurde
    if (!game.hideout || game.hideout.foundedPlotId) {
      game.hideout = createBlankOwnedPortObject(null, '');
    }
  }
  return game.hideout;
};

// BAUMEISTER-SICHTBARKEIT: Unentdeckte/unbebaute Bauplätze sind NUR sichtbar, wenn ein Baumeister an Bord & vor Ort ist!
window.hasBuilderOfficerOnBoard = function() {
  if (!window.player || !window.game) return false;
  const mods = window.getOfficerModifiers ? getOfficerModifiers() : {};
  return (mods.canFoundBase || 0) > 0
    || (window.hasOfficerRole && (hasOfficerRole('master_builder') || hasOfficerRole('shipwright') || hasOfficerRole('carpenter')));
};

window.isBasePlotVisibleToPlayer = function(bp, maxBuilderRange = 1480) {
  if (!bp || !window.game || !window.player) return false;
  if (window.isPlotOwnedByPlayer(bp.id)) return true; // Eigene gegründete Häfen sind immer sichtbar!
  if (!window.hasBuilderOfficerOnBoard()) return false;
  const refX = (window.isAwayPartyActive && isAwayPartyActive() && game.awayParty) ? game.awayParty.x : player.x;
  const refY = (window.isAwayPartyActive && isAwayPartyActive() && game.awayParty) ? game.awayParty.y : player.y;
  return Math.hypot(bp.x - refX, bp.y - refY) <= maxBuilderRange;
};

// Dynamisch steigende Gründungskosten für den 1., 2., 3. ... eigenen Hafen!
window.getNextHarborFoundingRequirements = function() {
  const ownedCnt = (window.game && Array.isArray(game.ownedPorts)) ? game.ownedPorts.length : 0;
  const mult = 1 + ownedCnt * 0.55;
  const base = BASE_FOUNDING_REQ;
  return {
    ownedCnt,
    gold:   Math.round((base.gold * mult) / 50) * 50,
    timber: Math.round(base.timber * (1 + ownedCnt * 0.35)),
    canvas: Math.round(base.canvas * (1 + ownedCnt * 0.35)),
    food:   Math.round(base.food   * (1 + ownedCnt * 0.30))
  };
};

window.canPlayerFoundBaseNow = function(plotId = null) {
  ensureHideoutStructure();
  if (plotId && isPlotOwnedByPlayer(plotId)) {
    return { allowed: false, alreadyOwned: true };
  }
  const hasBuilder = window.hasBuilderOfficerOnBoard();
  const req = getNextHarborFoundingRequirements();
  const hasGold   = game.gold >= req.gold;
  const hasTimber = (player.cargo.timber || 0) >= req.timber;
  const hasCanvas = (player.cargo.canvas || 0) >= req.canvas;
  const hasFood   = (player.cargo.food || 0) >= req.food;
  return { allowed: hasBuilder && hasGold && hasTimber && hasCanvas && hasFood, hasBuilder, hasGold, hasTimber, hasCanvas, hasFood, req };
};

window.foundPlayerColonyAtPlot = function(plotId) {
  ensureHideoutStructure();
  if (isPlotOwnedByPlayer(plotId)) return;
  const plot = BASE_PLOTS.find(b => b.id === plotId);
  const chk = canPlayerFoundBaseNow(plotId);
  if (!plot || !chk.allowed) return;

  const nameIn = document.getElementById('newColonyNameInput');
  const customName = nameIn ? nameIn.value.replace(/[<>"]/g, '').trim().slice(0, 32) : '';

  game.gold -= chk.req.gold;
  player.cargo.timber -= chk.req.timber;
  player.cargo.canvas -= chk.req.canvas;
  player.cargo.food   -= chk.req.food;

  const newPort = createBlankOwnedPortObject(plot.id, customName || td(plot, 'name'));
  // Kontor, Werft & Taverne müssen erst im Hafen errichtet werden, um ihre Spezialmenüs freizuschalten!
  newPort.buildings.warehouse.level = 0;
  newPort.storedCargo.food = 24; // Startproviant im Strandlager
  game.ownedPorts.push(newPort);
  window.selectedOwnedPlotIdInModal = plot.id;
  syncActiveHideoutPointer(plot.id);

  if (window.NetClient && NetClient.isConnected()) NetClient.sendBaseClaim(plot.id, newPort.customBaseName);
  SoundFX.play('coin');
  grantCaptainXP(85, `Eigener Hafen #${game.ownedPorts.length} gegründet: „${newPort.customBaseName}“!`);
  recalcPlayerDerivedStats();
  updateHUD();
  renderHideoutModal();
};

window.selectOwnedHarborInModal = function(plotId) {
  window.selectedOwnedPlotIdInModal = plotId;
  window.hideoutDemolishUnlocked = false;
  syncActiveHideoutPointer(plotId);
  if (window.SoundFX) SoundFX.play('card');
  renderHideoutModal();
};

window.MAX_HARBOR_MOORED_SHIPS = 5;
window.MAX_HARBOR_TAVERN_OFFICERS = 8;

window.switchHideoutTab = function(tab) {
  ensureHideoutStructure();
  const h = syncActiveHideoutPointer();
  if (h && h.foundedPlotId) {
    const wLvl = getHideoutBuildingLevel('warehouse', h);
    const cLvl = getHideoutBuildingLevel('careenage', h);
    const tLvl = getHideoutBuildingLevel('tavern', h);
    if (tab === 'market_rules' && wLvl <= 0) {
      if (window.SoundFX) SoundFX.play('hit');
      logEvent('Zoll- & Handelskontor gesperrt! Errichte zuerst das „Hafen-Kontor & Zoll-Lagerhaus (Stufe 1)“.');
      return;
    }
    if (tab === 'mooring' && cLvl <= 0 && tLvl <= 0) {
      if (window.SoundFX) SoundFX.play('hit');
      logEvent('Werft & Offiziersquartiere gesperrt! Errichte zuerst „Kielhol-Dock & Trockenwerft“ (max. 5 Schiffe) oder die „Freibeuter-Schenke“ (max. 8 Offiziere).');
      return;
    }
    if (tab === 'convoys' && (wLvl <= 0 || cLvl <= 0)) {
      if (window.SoundFX) SoundFX.play('hit');
      logEvent('Handelsrouten erfordern die Kombination aus „Hafen-Kontor“ UND „Kielhol-Dock / Werft“ in diesem Hafen!');
      return;
    }
  }
  window.currentHideoutTab = tab;
  if (window.SoundFX) SoundFX.play('card');
  renderHideoutModal();
};

window.toggleHideoutDemolishLock = function() {
  window.hideoutDemolishUnlocked = !window.hideoutDemolishUnlocked;
  if (window.SoundFX) SoundFX.play('card');
  renderHideoutModal();
};

window.confirmAndAbandonPlayerBase = function() {
  ensureHideoutStructure();
  const h = syncActiveHideoutPointer();
  if (!window.hideoutDemolishUnlocked || !h || !h.foundedPlotId) return;
  if ((h.mooredShips || []).length > 0) {
    showInGameNotice('Im Hafen ankern noch eigene Schiffe! Überführe oder verkaufe zuerst alle vor Anker liegenden Schiffe in der Werft.');
    return;
  }
  if ((game.tradeConvoys || []).some(cv => cv.homePlotId === h.foundedPlotId)) {
    showInGameNotice('Diesem Hafen ist noch eine aktive Handelsroute zugewiesen! Löse zuerst den Handelskonvoi auf.');
    return;
  }
  const baseNm = h.customBaseName || 'deinen Hafen';
  const bankG = h.bankGold || 0;
  const targetPlotId = h.foundedPlotId;
  openInGameConfirmModal(
    'Eigenen Hafen wirklich aufgeben & schleifen?',
    `Willst du <strong>„${escapeHtml(baseNm)}“</strong> wirklich unwiderruflich abreißen?<br><br>` +
    `• Alle dort errichteten Gebäude gehen vollständig verloren!<br>` +
    `• Schatzgewölbe (<strong style="color:#ffd700;">${bankG} </strong>) und stationierte Offiziere kehren auf dein Schiff zurück.`,
    () => {
      window.hideoutDemolishUnlocked = false;
      abandonEntirePlayerBase(targetPlotId);
    },
    'Hafen unwiderruflich schleifen'
  );
};

window.abandonEntirePlayerBase = function(targetPlotId = null) {
  ensureHideoutStructure();
  const pid = targetPlotId || (game.hideout && game.hideout.foundedPlotId);
  const idx = (game.ownedPorts || []).findIndex(p => p.foundedPlotId === pid);
  if (idx === -1) return;
  const h = game.ownedPorts[idx];

  while (h.stationedOfficers.length > 0 && player.officers.length < MAX_OFFICERS) {
    const off = h.stationedOfficers.shift();
    off.assignedHideoutBuildingId = null;
    player.officers.push(off);
  }
  game.gold += (h.bankGold || 0);
  game.ownedPorts.splice(idx, 1);
  window.selectedOwnedPlotIdInModal = game.ownedPorts[0] ? game.ownedPorts[0].foundedPlotId : null;
  syncActiveHideoutPointer();
  SoundFX.play('hit');
  recalcPlayerDerivedStats(); renderOfficerHudBar(); updateHUD(); renderHideoutModal();
};

window.getHideoutBuildingLevel = function(bId, portObj = null) {
  if (!window.game) return 0;
  if (portObj) {
    return (portObj.buildings && portObj.buildings[bId] && portObj.buildings[bId].level) || 0;
  }
  // Ohne spezifischen Hafen (z. B. für globalen Kielhol-Rumpfbonus): höchste Ausbaustufe über alle eigenen Häfen!
  let best = 0;
  for (const op of (game.ownedPorts || [])) {
    const lv = (op.buildings && op.buildings[bId] && op.buildings[bId].level) || 0;
    if (lv > best) best = lv;
  }
  return best;
};

window.getMaxHideoutBuildPoints = function(portObj = null) {
  const h = portObj || game.hideout;
  const inv = (h && h.baseInvestmentGold) || game.baseInvestmentGold || 0;
  const bpBonus = (window.game && game.treasureMilestones && game.treasureMilestones.secretBlueprints) ? (game.treasureMilestones.secretBlueprints * 2) : 0;
  const invPts = Math.min(14, Math.floor(inv / 600) * 2 + bpBonus);
  return HIDEOUT_MAX_POINTS + invPts;
};

window.getUsedHideoutBuildPoints = function(portObj = null) {
  const h = portObj || game.hideout;
  if (!h || !h.foundedPlotId || !h.buildings) return 0;
  let pts = 0;
  HIDEOUT_BUILDINGS.forEach(def => {
    const st = h.buildings[def.id];
    if (!st) return;
    const effLvl = Math.max(st.level || 0, st.constructingTo || 0);
    pts += effLvl * def.ptsPerLvl;
  });
  return pts;
};

window.findStationedOfficerForBuilding = function(bId, portObj = null) {
  const h = portObj || game.hideout;
  if (!h || !h.buildings || !h.buildings[bId]) return null;
  const st = h.buildings[bId];
  if (!st.officerUid) return null;
  return (h.stationedOfficers || []).find(o => o.uid === st.officerUid) || null;
};

window.getShipCrewConstructionBonusMult = function(portObj = null) {
  if (!window.player) return 1.0;
  const h = portObj || game.hideout;
  const isAnchoredHere = !!(h && window.currentBasePlot && currentBasePlot.id === h.foundedPlotId);
  if (!isAnchoredHere) return 1.0;
  const crewMult = 1 + Math.min(0.85, (player.crew || 10) / 85);
  const builderMult = window.hasBuilderOfficerOnBoard() ? 1.25 : 1.0;
  return crewMult * builderMult;
};

window.getOfficerBuildSpeedMult = function(def, officer, includeShipCrew = true, portObj = null) {
  let mult = includeShipCrew ? getShipCrewConstructionBonusMult(portObj) : 1.0;
  if (officer && def && def.buildAffinities && def.buildAffinities[officer.roleId]) {
    mult *= def.buildAffinities[officer.roleId];
  } else if (officer) {
    mult *= 1.12;
  }
  return mult;
};

window.getOfficerProdEfficiencyMult = function(def, officer, portObj = null) {
  const h = portObj || game.hideout;
  const inv = (h && h.baseInvestmentGold) || 0;
  let mult = 1.0 + Math.min(0.45, Math.floor(inv / 600) * 0.05);
  if (officer && def && def.prodAffinities && def.prodAffinities[officer.roleId]) {
    mult *= def.prodAffinities[officer.roleId];
  } else if (officer) {
    mult *= 1.10;
  }
  return mult;
};

// NAHRUNGS-UPKEEP & FISCHERHÜTTEN-BILANZ PRO EIGENEM HAFEN!
window.getHarborDailyFoodBalance = function(portObj) {
  if (!portObj || !portObj.foundedPlotId || !portObj.buildings) {
    return { demand: 0, expectedFisheryProd: 0, net: 0 };
  }
  let totalLvls = 0;
  HIDEOUT_BUILDINGS.forEach(def => {
    const st = portObj.buildings[def.id];
    if (st && st.level > 0) totalLvls += st.level;
  });
  const staffCnt = (portObj.stationedOfficers || []).length + (portObj.mooredShips || []).length;
  const demand = Math.max(2, Math.ceil(totalLvls * 1.15 + staffCnt * 0.8));

  const fishDef = HIDEOUT_BUILDINGS.find(b => b.id === 'fishery');
  const fishSt = portObj.buildings.fishery;
  let expectedFisheryProd = 0;
  if (fishDef && fishSt && fishSt.level > 0) {
    const off = findStationedOfficerForBuilding('fishery', portObj);
    const eff = getOfficerProdEfficiencyMult(fishDef, off, portObj);
    expectedFisheryProd = Math.round((fishDef.outputs.food || 6) * fishSt.level * eff * 10) / 10;
  }
  return {
    demand,
    expectedFisheryProd,
    net: Math.round((expectedFisheryProd - demand) * 10) / 10
  };
};

window.updateHideoutConstruction = function(dtSec) { return window.updateHideoutConstructionTimers(dtSec); };
window.updateHideoutConstructionTimers = function(dtSec) {
  if (!window.game || !Array.isArray(game.ownedPorts) || game.ownedPorts.length === 0 || dtSec <= 0) return;
  const hideoutModalOpen = document.getElementById('hideoutOverlay').classList.contains('active');
  let anyCompleted = false;

  for (const h of game.ownedPorts) {
    if (!h.foundedPlotId || !h.buildings) continue;
    const isSelectedInModal = hideoutModalOpen && game.hideout === h;

    HIDEOUT_BUILDINGS.forEach(def => {
      const st = h.buildings[def.id];
      if (st && st.constructingTo > st.level && st.buildRemainingSec > 0) {
        const off = findStationedOfficerForBuilding(def.id, h);
        const speedMult = getOfficerBuildSpeedMult(def, off, true, h);
        st.buildRemainingSec = Math.max(0, st.buildRemainingSec - dtSec * speedMult);

        if (st.buildRemainingSec <= 0) {
          st.level = st.constructingTo;
          st.constructingTo = 0;
          st.buildTotalSec = 0;
          if (def.id === 'coastal_fort') {
            h.maxFortHp = st.level * 650;
            h.fortHp = h.maxFortHp;
          }
          anyCompleted = true;
          SoundFX.play('coin');
          logEvent(`${h.customBaseName || 'Hafen'}: ${td(def, 'name')} (Lv.${st.level}) fertiggestellt!`);
        } else if (isSelectedInModal) {
          const timerSpan = document.getElementById('buildTimerSec_' + def.id);
          const barFill = document.getElementById('buildProgBar_' + def.id);
          if (timerSpan) {
            const estLeft = Math.ceil(st.buildRemainingSec / Math.max(0.4, speedMult));
            timerSpan.textContent = `${estLeft}s`;
          }
          if (barFill && st.buildTotalSec > 0) {
            const pct = Math.min(100, Math.max(0, (1 - st.buildRemainingSec / st.buildTotalSec) * 100));
            barFill.style.width = `${pct.toFixed(1)}%`;
          }
        }
      }
    });
  }

  if (anyCompleted) {
    recalcPlayerDerivedStats();
    updateHUD();
    if (hideoutModalOpen) renderHideoutModal();
  }
};

window.runHideoutDailyProduction = function() {
  ensureHideoutStructure();
  for (const h of (game.ownedPorts || [])) {
    if (!h.foundedPlotId || !h.buildings) continue;
    const wLvl = getHideoutBuildingLevel('warehouse', h);
    const maxVaultCargo = 80 + wLvl * 75;
    const haltedBuildings = [];
    let unpaidUpkeepSum = 0;

    // 1. Zuerst Fischerhütten ernten, damit frischer Fang direkt den Tagesbedarf des Hafens decken kann!
    const fishDef = HIDEOUT_BUILDINGS.find(b => b.id === 'fishery');
    const fishSt = h.buildings.fishery;
    if (fishDef && fishSt && fishSt.level > 0) {
      const fUpkeep = fishSt.level * fishDef.upkeepGoldPerLvl;
      if (h.bankGold >= fUpkeep || game.gold >= fUpkeep) {
        if (h.bankGold >= fUpkeep) h.bankGold -= fUpkeep; else game.gold -= fUpkeep;
        const fOff = findStationedOfficerForBuilding('fishery', h);
        const fMult = getOfficerProdEfficiencyMult(fishDef, fOff, h);
        const rawFish = (fishDef.outputs.food || 6) * fishSt.level * fMult;
        const fishQty = Math.floor(rawFish + (Math.random() < (rawFish % 1) ? 1 : 0));
        const curStored = Object.values(h.storedCargo).reduce((a, b) => a + b, 0);
        const addFish = Math.min(Math.max(0, maxVaultCargo - curStored), fishQty);
        if (addFish > 0) h.storedCargo.food = (h.storedCargo.food || 0) + addFish;
      } else {
        haltedBuildings.push(td(fishDef, 'name'));
        unpaidUpkeepSum += fUpkeep;
      }
    }

    // 2. Täglicher Nahrungs-Upkeep des Hafens!
    const fb = getHarborDailyFoodBalance(h);
    const availFood = Math.floor(h.storedCargo.food || 0);
    let foodStarvingMult = 1.0;
    if (availFood >= fb.demand) {
      h.storedCargo.food = availFood - fb.demand;
    } else {
      h.storedCargo.food = 0;
      foodStarvingMult = 0.50; // Bei Hunger im Hafen läuft die restliche Produktion nur auf halber Kraft!
      logEvent(`Nahrungsmangel in „${h.customBaseName || 'deinem Hafen'}“ (${availFood}/${fb.demand} Proviant)! Errichte Fischerhütten oder kaufe Proviant im Zollkontor an.`);
    }

    // 3. Alle übrigen Gebäude abrechnen & produzieren
    HIDEOUT_BUILDINGS.forEach(def => {
      if (def.id === 'fishery') return;
      const st = h.buildings[def.id];
      if (!st || st.level <= 0) return;
      const upkeep = st.level * def.upkeepGoldPerLvl;
      if (h.bankGold >= upkeep) {
        h.bankGold -= upkeep;
      } else if (game.gold >= upkeep) {
        game.gold -= upkeep;
      } else {
        haltedBuildings.push(td(def, 'name'));
        unpaidUpkeepSum += upkeep;
        return;
      }

      const off = findStationedOfficerForBuilding(def.id, h);
      const effMult = getOfficerProdEfficiencyMult(def, off, h) * foodStarvingMult;

      for (const [outKey, baseAmt] of Object.entries(def.outputs || {})) {
        const rawProduced = baseAmt * st.level * effMult;
        const qty = Math.max(0, Math.floor(rawProduced + (Math.random() < (rawProduced % 1) ? 1 : 0)));
        if (qty <= 0) continue;
        if (outKey === 'goldIncome') h.bankGold += qty;
        else if (outKey === 'recruits') h.recruitsAvail = Math.min(st.level * 10, (h.recruitsAvail || 0) + qty);
        else {
          const curTotalStored = Object.values(h.storedCargo).reduce((a, b) => a + b, 0);
          const addQty = Math.min(Math.max(0, maxVaultCargo - curTotalStored), qty);
          if (addQty > 0) h.storedCargo[outKey] = (h.storedCargo[outKey] || 0) + addQty;
        }
      }
      if (def.id === 'powder_mill' && st.level >= 3 && Math.random() < 0.30 * effMult) {
        h.storedCargo.cannon_12pdr = (h.storedCargo.cannon_12pdr || 0) + 1;
      }
    });

    if (haltedBuildings.length > 0) {
      logEvent(`${h.customBaseName || 'Hafen'}: Produktionsstopp in ${haltedBuildings.join(', ')} – ${unpaidUpkeepSum} Unterhalt fehlen!`);
    }
  }
};

window.startHideoutBuildingUpgrade = function(bId) {
  ensureHideoutStructure();
  const h = syncActiveHideoutPointer();
  if (!h || !h.foundedPlotId) return;
  const def = HIDEOUT_BUILDINGS.find(b => b.id === bId);
  const st = h.buildings[bId];
  if (!def || !st || st.constructingTo > st.level || st.level >= def.max) return;
  if (getUsedHideoutBuildPoints(h) + def.ptsPerLvl > getMaxHideoutBuildPoints(h)) return;

  const mods = getOfficerModifiers();
  const disc = Math.min(0.35, mods.baseBuildDiscount || 0);
  const nextLvl = st.level + 1;
  const cost = Math.round(def.baseCost * Math.pow(1.6, st.level) * (1 - disc));
  if (game.gold < cost) return;

  game.gold -= cost;
  const totalSec = Math.round(def.buildSecondsPerLvl * (1 + st.level * 0.45));
  st.constructingTo = nextLvl;
  st.buildTotalSec = totalSec;
  st.buildRemainingSec = totalSec;

  SoundFX.play('coin');
  updateHUD();
  renderHideoutModal();
};

window.downgradeOrDemolishHideoutBuilding = function(bId, demolishAll = false) {
  ensureHideoutStructure();
  const h = syncActiveHideoutPointer();
  if (!h || !h.foundedPlotId) return;
  const def = HIDEOUT_BUILDINGS.find(b => b.id === bId);
  const st = h.buildings[bId];
  if (!def || !st) return;

  if (bId === 'careenage' && st.level <= 1 && (h.mooredShips || []).length > 0 && st.constructingTo <= st.level) {
    showInGameNotice('Solange Schiffe in deiner Werft vor Anker liegen, kann das Kielhol-Dock nicht abgerissen werden!');
    return;
  }

  if (st.constructingTo > st.level) {
    const refund = Math.round(def.baseCost * Math.pow(1.6, st.level) * 0.5);
    game.gold += refund;
    st.constructingTo = 0; st.buildRemainingSec = 0; st.buildTotalSec = 0;
    SoundFX.play('coin');
    updateHUD(); renderHideoutModal();
    return;
  }

  if (st.level <= 0) return;
  st.level = demolishAll ? 0 : Math.max(0, st.level - 1);
  if (bId === 'coastal_fort') {
    h.maxFortHp = st.level * 650;
    h.fortHp = Math.min(h.fortHp || 0, h.maxFortHp);
  }
  if (st.level === 0 && st.officerUid) unassignOfficerFromHideoutBuilding(bId, true);
  recalcPlayerDerivedStats();
  updateHUD(); renderHideoutModal();
};

window.assignOfficerToHideoutBuilding = function(bId, officerUid) {
  ensureHideoutStructure();
  const h = syncActiveHideoutPointer();
  if (!h || !h.foundedPlotId) return;
  const st = h.buildings[bId];
  if (!st) return;
  if (!officerUid) { unassignOfficerFromHideoutBuilding(bId, false); return; }

  if (st.officerUid) {
    const prevOff = h.stationedOfficers.find(o => o.uid === st.officerUid);
    if (prevOff) prevOff.assignedHideoutBuildingId = null;
    st.officerUid = null;
  }

  // Kann entweder bereits im Hafen stationiert sein oder frisch vom Schiff kommen!
  let off = h.stationedOfficers.find(o => o.uid === officerUid);
  if (!off) {
    const sIdx = (player.officers || []).findIndex(o => o.uid === officerUid);
    if (sIdx === -1) return;
    off = player.officers.splice(sIdx, 1)[0];
    h.stationedOfficers.push(off);
  }
  // Falls der Offizier zuvor einem anderen Gebäude im selben Hafen zugewiesen war, dort lösen
  HIDEOUT_BUILDINGS.forEach(d => {
    if (h.buildings[d.id] && h.buildings[d.id].officerUid === off.uid) h.buildings[d.id].officerUid = null;
  });
  off.assignedHideoutBuildingId = bId;
  st.officerUid = off.uid;
  SoundFX.play('card');
  recalcPlayerDerivedStats(); renderOfficerHudBar(); updateHUD(); renderHideoutModal();
};

window.unassignOfficerFromHideoutBuilding = function(bId, silent = false) {
  ensureHideoutStructure();
  const h = syncActiveHideoutPointer();
  if (!h || !h.buildings || !h.buildings[bId]) return;
  const st = h.buildings[bId];
  if (!st.officerUid) return;
  const idx = h.stationedOfficers.findIndex(o => o.uid === st.officerUid);
  if (idx !== -1) {
    const off = h.stationedOfficers[idx];
    off.assignedHideoutBuildingId = null;
    if (player.officers.length < MAX_OFFICERS && currentBasePlot && currentBasePlot.id === h.foundedPlotId) {
      h.stationedOfficers.splice(idx, 1);
      player.officers.push(off);
    }
  }
  st.officerUid = null;
  recalcPlayerDerivedStats(); renderOfficerHudBar(); updateHUD();
  if (!silent && document.getElementById('hideoutOverlay').classList.contains('active')) renderHideoutModal();
};

// Offiziere frei zwischen Schiff und Hafen-Kommandantur versetzen (für Konvoi-Kapitäne & Händler!)
window.stationOfficerAtHarbor = function(officerUid) {
  ensureHideoutStructure();
  const h = syncActiveHideoutPointer();
  if (!h || !h.foundedPlotId || !currentBasePlot || currentBasePlot.id !== h.foundedPlotId) return;
  if (getHideoutBuildingLevel('tavern', h) <= 0) {
    logEvent('Offiziere können erst im Hafen einquartiert werden, sobald dort eine „Freibeuter-Schenke“ errichtet wurde!');
    return;
  }
  if ((h.stationedOfficers || []).length >= (window.MAX_HARBOR_TAVERN_OFFICERS || 8)) {
    logEvent('Alle 8 Offizierszimmer in der Hafenschenke sind bereits belegt!');
    return;
  }
  const idx = (player.officers || []).findIndex(o => o.uid === officerUid);
  if (idx === -1) return;
  if (player.officers[idx].assignedShipUid) {
    showInGameNotice('Dieser Offizier führt aktuell ein aktives Begleitschiff in deiner Flotte!');
    return;
  }
  const off = player.officers.splice(idx, 1)[0];
  off.assignedHideoutBuildingId = null;
  h.stationedOfficers.push(off);
  SoundFX.play('card');
  recalcPlayerDerivedStats(); renderOfficerHudBar(); updateHUD(); renderHideoutModal();
};

window.isPlayerShipAnchoredAtHarbor = function(h) {
  if (!h || !h.foundedPlotId || !window.player) return false;
  if (window.isAwayPartyActive && isAwayPartyActive()) return false;
  if (window.currentBasePlot && currentBasePlot.id === h.foundedPlotId) return true;
  const bp = (typeof BASE_PLOTS !== 'undefined') ? BASE_PLOTS.find(b => b.id === h.foundedPlotId) : null;
  return !!(bp && Math.hypot(player.x - bp.x, player.y - bp.y) < 340);
};

window.recallStationedOfficerToShip = function(officerUid) {
  ensureHideoutStructure();
  const h = syncActiveHideoutPointer();
  if (!h || !isPlayerShipAnchoredAtHarbor(h)) return;
  const idx = (h.stationedOfficers || []).findIndex(o => o.uid === officerUid);
  if (idx === -1) return;
  const candidate = h.stationedOfficers[idx];
  if (window.canHireOfficerForFlagship && !canHireOfficerForFlagship(candidate, true).ok) return;
  const off = h.stationedOfficers.splice(idx, 1)[0];
  HIDEOUT_BUILDINGS.forEach(d => {
    if (h.buildings[d.id] && h.buildings[d.id].officerUid === off.uid) h.buildings[d.id].officerUid = null;
  });
  off.assignedHideoutBuildingId = null;
  player.officers.push(off);
  SoundFX.play('card');
  recalcPlayerDerivedStats(); renderOfficerHudBar(); updateHUD(); renderHideoutModal();
};

window.transferHideoutGoodToShip = function(goodId, maxQty) {
  ensureHideoutStructure();
  const h = syncActiveHideoutPointer();
  if (!h || !isPlayerShipAnchoredAtHarbor(h)) {
    logEvent('Dein Flaggschiff muss direkt vor diesem eigenen Hafen ankern, um Waren umzuladen!');
    return;
  }
  const avail = Math.floor((h.storedCargo && h.storedCargo[goodId]) || 0);
  const free = Math.max(0, Math.floor(getMaxCargo() - getCargoTotal()));
  const take = Math.min(avail, free, maxQty);
  if (take <= 0) return;
  h.storedCargo[goodId] -= take;
  player.cargo[goodId] = (player.cargo[goodId] || 0) + take;
  SoundFX.play('coin');
  updateHUD(); renderHideoutModal();
};

window.depositShipGoodToHideout = function(goodId, maxQty) {
  ensureHideoutStructure();
  const h = syncActiveHideoutPointer();
  if (!h || !isPlayerShipAnchoredAtHarbor(h)) {
    logEvent('Dein Flaggschiff muss direkt vor diesem eigenen Hafen ankern, um Waren ins Kontor zu löschen!');
    return;
  }
  const maxVault = 80 + getHideoutBuildingLevel('warehouse', h) * 75;
  const curStored = Object.values(h.storedCargo).reduce((a, b) => a + b, 0);
  const space = Math.max(0, Math.floor(maxVault - curStored));
  const have = Math.floor(player.cargo[goodId] || 0);
  const move = Math.min(have, space, maxQty);
  if (move <= 0) return;
  player.cargo[goodId] -= move;
  h.storedCargo[goodId] = (h.storedCargo[goodId] || 0) + move;
  SoundFX.play('coin');
  updateHUD(); renderHideoutModal();
};

// ============================================================================
// ZOLL- & HANDELSKONTOR: AUTOMATISCHER AN- & VERKAUF MIT KI-HÄNDLERN!
// ============================================================================
window.updateHarborMarketRule = function(goodId, field, rawVal) {
  ensureHideoutStructure();
  const h = syncActiveHideoutPointer();
  if (!h || !h.marketRules || !h.marketRules[goodId]) return;
  const r = h.marketRules[goodId];
  if (field === 'sellEnabled' || field === 'buyEnabled') {
    r[field] = !!rawVal;
  } else {
    const num = Math.max(0, Math.min(9999, Math.round(Number(rawVal) || 0)));
    r[field] = (field === 'sellPrice' || field === 'buyPrice') ? Math.max(1, num) : num;
  }
  renderHideoutModal();
};

// Wird aus `engine_sim.js` aufgerufen, sobald ein KI-Handelsschiff einen eigenen Spielerhafen anläuft!
window.processAiMerchantVisitAtPlayerHarbor = function(aiShip, portObj) {
  if (!aiShip || !portObj || !portObj.foundedPlotId || !portObj.marketRules) return;
  const wLvl = getHideoutBuildingLevel('warehouse', portObj);
  const maxVault = 80 + wLvl * 75;
  let totalGoldEarned = 0, totalGoldSpent = 0, soldItems = 0, boughtItems = 0;

  for (const g of GOODS) {
    if (g.isCannon) continue;
    const rule = portObj.marketRules[g.id];
    if (!rule) continue;
    const stock = Math.floor(portObj.storedCargo[g.id] || 0);

    // 1. VERKAUF AN KI-HÄNDLER (Vorrat über `minKeepQty` zum eingestellten `sellPrice`)
    if (rule.sellEnabled && stock > rule.minKeepQty) {
      const ratio = rule.sellPrice / Math.max(1, g.basePrice);
      // KI kauft, solange der Preis fair bis moderat über Marktpreis liegt (<= 145% vom Basispreis)
      if (ratio <= 1.45) {
        const demandMax = ratio <= 0.95 ? 18 : (ratio <= 1.15 ? 12 : (ratio <= 1.30 ? 7 : 4));
        const sellQty = Math.min(stock - rule.minKeepQty, demandMax);
        if (sellQty > 0) {
          const rev = sellQty * rule.sellPrice;
          portObj.storedCargo[g.id] -= sellQty;
          portObj.bankGold = (portObj.bankGold || 0) + rev;
          totalGoldEarned += rev;
          soldItems += sellQty;
        }
      }
    }

    // 2. ANKAUF VON KI-HÄNDLERN (Bis zum gewünschten `targetBuyQty` zum gebotenen `buyPrice`)
    const curVaultSum = Object.values(portObj.storedCargo).reduce((a, b) => a + b, 0);
    const curStockAfterSell = Math.floor(portObj.storedCargo[g.id] || 0);
    if (rule.buyEnabled && curStockAfterSell < rule.targetBuyQty && curVaultSum < maxVault) {
      const offerRatio = rule.buyPrice / Math.max(1, g.basePrice);
      if (offerRatio >= 0.72 && (portObj.bankGold || 0) >= rule.buyPrice) {
        const supplyMax = offerRatio >= 1.15 ? 16 : (offerRatio >= 0.95 ? 10 : 5);
        const spaceLeft = Math.max(0, maxVault - curVaultSum);
        const affordQty = Math.floor((portObj.bankGold || 0) / rule.buyPrice);
        const buyQty = Math.min(rule.targetBuyQty - curStockAfterSell, supplyMax, spaceLeft, affordQty);
        if (buyQty > 0) {
          const cost = buyQty * rule.buyPrice;
          portObj.bankGold -= cost;
          portObj.storedCargo[g.id] = curStockAfterSell + buyQty;
          totalGoldSpent += cost;
          boughtItems += buyQty;
        }
      }
    }
  }

  if (soldItems > 0 || boughtItems > 0) {
    game.stats = game.stats || {};
    game.stats.tradeVolumeGold = (game.stats.tradeVolumeGold || 0) + totalGoldEarned + totalGoldSpent;
    const parts = [];
    if (soldItems > 0) parts.push(`+${totalGoldEarned} Export (${soldItems} )`);
    if (boughtItems > 0) parts.push(`-${totalGoldSpent} Ankauf (${boughtItems} )`);
    logEvent(`Handelsschiff „${aiShip.name}“ handelte in „${portObj.customBaseName || 'deinem Hafen'}“: ${parts.join(' • ')}`);
    if (document.getElementById('hideoutOverlay').classList.contains('active')) renderHideoutModal();
    updateHUD();
  }
};

// ============================================================================
// WERFT-ANKERDEPOT: SCHIFFE IM EIGENEN HAFEN ABLEGEN & FLOTTE (MAX. 3) FÜHREN!
// ============================================================================
window.findOwnedHarborWithShipyard = function(preferredPlotId = null) {
  ensureHideoutStructure();
  const maxMoor = window.MAX_HARBOR_MOORED_SHIPS || 5;
  const hasRoom = (p) => p && getHideoutBuildingLevel('careenage', p) > 0 && ((p.mooredShips || []).length < maxMoor);
  if (preferredPlotId) {
    const p = getOwnedPortByPlotId(preferredPlotId);
    if (hasRoom(p)) return p;
  }
  if (window.currentBasePlot) {
    const cur = getOwnedPortByPlotId(currentBasePlot.id);
    if (hasRoom(cur)) return cur;
  }
  return (game.ownedPorts || []).find(op => hasRoom(op)) || null;
};

window.moorEscortShipAtCurrentHarbor = function(escortUid) {
  ensureHideoutStructure();
  const h = syncActiveHideoutPointer();
  if (!h || !h.foundedPlotId || !currentBasePlot || currentBasePlot.id !== h.foundedPlotId) return;
  if (getHideoutBuildingLevel('careenage', h) <= 0) {
    logEvent('Zum Ankern von Reserveschiffen benötigt dieser Hafen ein Kielhol-Dock / Werft (Stufe 1+)!');
    return;
  }
  if ((h.mooredShips || []).length >= (window.MAX_HARBOR_MOORED_SHIPS || 5)) {
    logEvent('Werft-Limit erreicht: In einer eigenen Werft können maximal 5 Schiffe gleichzeitig geparkt werden!');
    return;
  }
  const idx = (player.fleet || []).findIndex(e => e.uid === escortUid);
  if (idx === -1) return;
  const esc = player.fleet.splice(idx, 1)[0];

  // Kommandanten-Offizier von der aktiven Eskorte lösen
  const cmdOff = (player.officers || []).find(o => o.uid === esc.commanderUid || o.assignedShipUid === esc.uid);
  if (cmdOff) cmdOff.assignedShipUid = null;
  esc.commanderUid = null;

  h.mooredShips = h.mooredShips || [];
  h.mooredShips.push({
    uid: esc.uid || ('moored_' + Date.now() + '_' + Math.floor(Math.random() * 999)),
    name: esc.name,
    clsKey: esc.clsKey,
    shipFaction: esc.shipFaction || 'pirates',
    isGhost: !!esc.isGhost,
    hasGhostVisual: !!esc.hasGhostVisual,
    ghostAbility: esc.ghostAbility || null,
    specialEquipment: esc.specialEquipment || null,
    hullSpaceShift: esc.hullSpaceShift || 0,
    extraOfficerCabins: esc.extraOfficerCabins || 0,
    upgrades: esc.upgrades ? { ...esc.upgrades } : { cannons: 0, reload: 0, damage: 0, sails: 0, hull: 0, cargo: 0 },
    length: esc.length, width: esc.width, cannonsPerSide: esc.cannonsPerSide,
    baseMaxSpeed: esc.baseMaxSpeed, baseTurnRate: esc.baseTurnRate, rangeBonus: esc.rangeBonus || 1.0,
    reloadMax: esc.reloadMax, dmg: esc.dmg,
    hull: Math.round(esc.hull), maxHull: esc.maxHull,
    sail: Math.round(esc.sail), maxSail: esc.maxSail,
    crew: Math.ceil(esc.crew || 14), maxCrew: esc.maxCrew,
    cargoCap: esc.cargoCap || 50
  });

  if (window.syncFleetOrdersUI) syncFleetOrdersUI();
  recalcPlayerDerivedStats();
  SoundFX.play('coin');
  logEvent(`„${esc.name}“ liegt jetzt sicher vor Anker in „${h.customBaseName}“!`);
  updateHUD(); renderHideoutModal();
};

window.activateMooredShipToFleet = function(shipUid, commanderUid) {
  ensureHideoutStructure();
  const h = syncActiveHideoutPointer();
  if (!h || !h.foundedPlotId || !currentBasePlot || currentBasePlot.id !== h.foundedPlotId) return;
  if ((player.fleet || []).length >= MAX_ESCORT_SHIPS) {
    logEvent('Kampfflotten-Limit erreicht: Maximal 3 Schiffe (Flaggschiff + 2 Begleitschiffe) dürfen gemeinsam in der Kampfflotte fahren!');
    return;
  }
  const mIdx = (h.mooredShips || []).findIndex(s => s.uid === shipUid);
  if (mIdx === -1) return;

  // Offizier auf Schiff oder in Hafenkommandantur suchen
  let cmdOff = (player.officers || []).find(o => o.uid === commanderUid && !o.assignedShipUid);
  if (!cmdOff) {
    const stIdx = (h.stationedOfficers || []).findIndex(o => o.uid === commanderUid);
    if (stIdx !== -1 && player.officers.length < MAX_OFFICERS) {
      cmdOff = h.stationedOfficers.splice(stIdx, 1)[0];
      HIDEOUT_BUILDINGS.forEach(d => {
        if (h.buildings[d.id] && h.buildings[d.id].officerUid === cmdOff.uid) h.buildings[d.id].officerUid = null;
      });
      cmdOff.assignedHideoutBuildingId = null;
      player.officers.push(cmdOff);
    }
  }
  if (!cmdOff) {
    showInGameNotice('Bitte wähle einen freien Offizier als Kommandanten für dieses Begleitschiff!');
    return;
  }

  const ms = h.mooredShips.splice(mIdx, 1)[0];
  const plot = BASE_PLOTS.find(b => b.id === h.foundedPlotId) || currentBasePlot;
  const sAng = plot.seaAngle !== undefined ? plot.seaAngle : 0;

  const newEsc = {
    uid: ms.uid,
    name: ms.name,
    clsKey: ms.clsKey,
    shipFaction: ms.shipFaction || 'pirates',
    faction: 'pirates',
    isPlayerEscort: true,
    commanderUid: cmdOff.uid,
    isGhost: !!ms.isGhost,
    hasGhostVisual: !!ms.hasGhostVisual,
    ghostAbility: ms.ghostAbility || null,
    specialEquipment: ms.specialEquipment || null,
    hullSpaceShift: ms.hullSpaceShift || 0,
    extraOfficerCabins: ms.extraOfficerCabins || 0,
    upgrades: ms.upgrades || {},
    x: plot.x + Math.cos(sAng) * 230 + (Math.random() - 0.5) * 45,
    y: plot.y + Math.sin(sAng) * 230 + (Math.random() - 0.5) * 45,
    angle: player.angle, speed: 0, angularVel: 0, rudder: 0, sailStage: 2,
    combatMode: false, cannonExtendPct: 0, ammoType: game.fleetAmmo || 'round',
    length: ms.length, width: ms.width, cannonsPerSide: ms.cannonsPerSide,
    portCannons: initCannonsArray(ms.cannonsPerSide), stbdCannons: initCannonsArray(ms.cannonsPerSide),
    portFireDelay: 0, stbdFireDelay: 0,
    baseMaxSpeed: ms.baseMaxSpeed, baseTurnRate: ms.baseTurnRate, rangeBonus: ms.rangeBonus || 1.0,
    reloadMax: ms.reloadMax, dmg: ms.dmg,
    hull: ms.hull, maxHull: ms.maxHull,
    sail: ms.sail, maxSail: ms.maxSail,
    crew: Math.max(10, ms.crew || 16), maxCrew: ms.maxCrew,
    cargoCap: ms.cargoCap || 50,
    onFire: 0, fireTimer: 0, ghostFire: 0
  };
  cmdOff.assignedShipUid = newEsc.uid;
  player.fleet.push(newEsc);
  if (window.syncFleetOrdersUI) syncFleetOrdersUI();
  recalcPlayerDerivedStats();
  SoundFX.play('coin');
  logEvent(`„${newEsc.name}“ unter Kommando von ${cmdOff.name} in deine Kampfflotte (${1 + player.fleet.length}/3) eingereiht!`);
  updateHUD(); renderHideoutModal();
};

window.swapFlagshipWithMooredShip = function(shipUid) {
  ensureHideoutStructure();
  const h = syncActiveHideoutPointer();
  if (!h || !h.foundedPlotId || !currentBasePlot || currentBasePlot.id !== h.foundedPlotId) return;
  const idx = (h.mooredShips || []).findIndex(s => s.uid === shipUid);
  if (idx === -1) return;
  const ms = h.mooredShips[idx];

  const oldShift = player.hullSpaceShift || 0;
  const msShift = ms.hullSpaceShift || 0;
  const oldExCab = player.extraOfficerCabins || 0;
  const msMaxEx = window.getShipMaxExtraOfficerCabins ? getShipMaxExtraOfficerCabins(ms.clsKey) : 0;
  const msExCab = Math.max(0, Math.min(msMaxEx, ms.extraOfficerCabins || 0));
  const targetCabins = 4 + msExCab;
  if (window.ensureFlagshipOfficersFitTargetCabins) {
    const fitRes = ensureFlagshipOfficersFitTargetCabins(targetCabins, h, true);
    if (!fitRes.ok) {
      SoundFX.play('hit');
      logEvent(`„${ms.name}“ hat nur ${targetCabins} Offizierskajüten! Quartiere zuerst ${fitRes.needed} Offizier(e) in deiner Hafenschenke ein.`);
      return;
    }
  }
  const parkedOldFlagship = {
    uid: 'moored_flag_' + Date.now(),
    name: player.shipName || 'Flaggschiff',
    clsKey: player.clsKey || 'sloop',
    shipFaction: player.shipFaction || 'pirates',
    isGhost: !!player.isGhostShip,
    hasGhostVisual: !!player.hasGhostVisual,
    ghostAbility: player.ghostAbility || null,
    specialEquipment: player.specialEquipment || null,
    hullSpaceShift: oldShift,
    extraOfficerCabins: oldExCab,
    upgrades: { ...(player.upgrades || {}) },
    length: player.length, width: player.width, cannonsPerSide: player.cannonsPerSide,
    baseMaxSpeed: player.baseMaxSpeed, baseTurnRate: player.baseTurnRate, rangeBonus: player.rangeBonus || 1.0,
    reloadMax: player.reloadMax, dmg: player.baseDamage,
    hull: Math.round(player.hull), maxHull: player.baseMaxHull,
    sail: Math.round(player.sail), maxSail: player.maxSail,
    crew: Math.ceil(player.crew), maxCrew: Math.max(12, player.baseMaxCrew - oldShift * 8 - oldExCab * 10),
    cargoCap: Math.max(20, player.baseCargoCap + oldShift * 12 - oldExCab * 12)
  };

  const tpl = SHIP_CLASSES[ms.clsKey] || SHIP_CLASSES.frigate;
  const isGhostCap = !!(game.captain && game.captain.isGhostCaptain);
  player.shipName = ms.name; player.clsKey = ms.clsKey;
  player.shipFaction = ms.shipFaction || 'pirates';
  player.isGhostShip = !!(ms.isGhost || tpl.isGhostAppearance);
  player.hasGhostVisual = !!(player.isGhostShip || ms.hasGhostVisual || isGhostCap);
  player.ghostAbility = ms.ghostAbility || tpl.ghostAbility || null;
  player.specialEquipment = ms.specialEquipment || null; player.specialEquipCooldown = 0;
  player.hullSpaceShift = msShift;
  player.extraOfficerCabins = msExCab;
  player.upgrades = ms.upgrades ? { ...ms.upgrades } : { cannons: 0, reload: 0, damage: 0, sails: 0, hull: 0, cargo: 0 };
  player.length = ms.length; player.width = ms.width; player.cannonsPerSide = ms.cannonsPerSide;
  player.portCannons = initCannonsArray(ms.cannonsPerSide); player.stbdCannons = initCannonsArray(ms.cannonsPerSide);
  player.portCannonDamage = initCannonsArray(ms.cannonsPerSide); player.stbdCannonDamage = initCannonsArray(ms.cannonsPerSide);
  player.baseMaxSpeed = ms.baseMaxSpeed || tpl.baseSpeed; player.baseTurnRate = ms.baseTurnRate || tpl.turnRate;
  player.rangeBonus = ms.rangeBonus || 1.0; player.reloadMax = ms.reloadMax || tpl.reload;
  player.baseDamage = ms.dmg || tpl.dmg;
  player.baseMaxHull = ms.maxHull; player.hull = Math.max(60, Math.round(ms.hull));
  player.maxSail = ms.maxSail; player.sail = Math.max(50, Math.round(ms.sail));
  player.baseMaxCrew = Math.max(14, ms.maxCrew + msShift * 8 + msExCab * 10);
  player.baseCargoCap = Math.max(20, (ms.cargoCap || tpl.cargoCap || 60) - msShift * 12 + msExCab * 12);
  player.crew = Math.min(player.baseMaxCrew, Math.max(12, ms.crew || 18));

  h.mooredShips[idx] = parkedOldFlagship;
  recalcPlayerDerivedStats();
  rebuildCannonPips();
  SoundFX.play('coin');
  logEvent(`Flaggschiff gewechselt: Du führst jetzt „${player.shipName}“ („${parkedOldFlagship.name}“ liegt in der Werft vor Anker)!`);
  updateHUD(); renderHideoutModal();
};

// Direkt-Überführung gekaperter oder gekaufter Schiffe ins eigene Werft-Ankerdepot!
window.sendShipDataToPlayerShipyardMooring = function(shipData, targetPortObj = null) {
  const dest = targetPortObj || findOwnedHarborWithShipyard();
  if (!dest || (dest.mooredShips || []).length >= (window.MAX_HARBOR_MOORED_SHIPS || 5)) {
    logEvent('Keine freie Werft-Ankerboje verfügbar (max. 5 geparkte Schiffe pro eigener Werft)!');
    return false;
  }
  dest.mooredShips = dest.mooredShips || [];
  dest.mooredShips.push({
    uid: shipData.uid || ('moored_' + Date.now() + '_' + Math.floor(Math.random() * 999)),
    name: shipData.name || 'Prisenschiff',
    clsKey: shipData.clsKey || 'sloop',
    shipFaction: shipData.shipFaction || shipData.faction || 'pirates',
    isGhost: !!(shipData.isGhost || shipData.isGhostShip),
    hasGhostVisual: !!shipData.hasGhostVisual,
    ghostAbility: shipData.ghostAbility || null,
    specialEquipment: shipData.specialEquipment || null,
    hullSpaceShift: shipData.hullSpaceShift || 0,
    extraOfficerCabins: shipData.extraOfficerCabins || 0,
    upgrades: shipData.upgrades ? { ...shipData.upgrades } : { cannons: 0, reload: 0, damage: 0, sails: 0, hull: 0, cargo: 0 },
    length: shipData.length || 46, width: shipData.width || 16, cannonsPerSide: shipData.cannonsPerSide || 4,
    baseMaxSpeed: shipData.baseMaxSpeed || 2.1, baseTurnRate: shipData.baseTurnRate || 0.012,
    rangeBonus: shipData.rangeBonus || 1.0, reloadMax: shipData.reloadMax || 350, dmg: shipData.dmg || 14,
    hull: Math.max(45, Math.round(shipData.hull || shipData.maxHull || 220)),
    maxHull: shipData.maxHull || 220,
    sail: Math.max(45, Math.round(shipData.sail || shipData.maxSail || 140)),
    maxSail: shipData.maxSail || 140,
    crew: Math.max(10, Math.ceil(shipData.crew || 16)),
    maxCrew: shipData.maxCrew || 36,
    cargoCap: shipData.cargoCap || (SHIP_CLASSES[shipData.clsKey] && SHIP_CLASSES[shipData.clsKey].cargoCap) || 60
  });
  logEvent(`„${shipData.name}“ wurde zur Reede deiner Werft in „${dest.customBaseName || 'deinem Hafen'}“ überführt!`);
  return true;
};

// ============================================================================
// EIGENE HANDELSROUTEN & 1-BIS-3-SCHIFF-KONVOIS (MIT KAPITÄNSPFLICHT & HÄNDLER-BONUS!)
// ============================================================================
window.resolveTradeEndpointCoords = function(endpointId) {
  if (!endpointId) return null;
  if (String(endpointId).startsWith('own:')) {
    const plotId = endpointId.slice(4);
    const op = getOwnedPortByPlotId(plotId);
    const bp = BASE_PLOTS.find(b => b.id === plotId);
    if (!op || !bp) return null;
    const sAng = bp.seaAngle !== undefined ? bp.seaAngle : 0;
    return { id: endpointId, isOwn: true, portObj: op, plot: bp, name: op.customBaseName || td(bp, 'name'), x: bp.x + Math.cos(sAng) * 230, y: bp.y + Math.sin(sAng) * 230 };
  }
  const p = PORTS.find(x => x.id === endpointId);
  if (!p) return null;
  const sAng = p.seaAngle !== undefined ? p.seaAngle : 0;
  return { id: p.id, isOwn: false, npcPort: p, name: p.name, x: p.x + Math.cos(sAng) * 340, y: p.y + Math.sin(sAng) * 340 };
};

window.convoyHasMerchantOfficer = function(cv) {
  if (!cv) return false;
  if (cv.merchantOfficer && cv.merchantOfficer.roleId === 'merchant') return true;
  return (cv.ships || []).some(s => s.captainOfficer && s.captainOfficer.roleId === 'merchant');
};

window.findBestSellingNpcPortForGood = function(goodId, fromX, fromY) {
  const gObj = GOODS.find(g => g.id === goodId);
  if (!gObj) return PORTS[0];
  let bestPort = null, bestScore = -Infinity;
  for (const p of PORTS) {
    // Feindliche Häfen mit tiefrotem Ruf meiden
    if ((game.rep[p.faction] || 0) < -45) continue;
    const unitSell = window.getPortGoodPrice ? getPortGoodPrice(p, goodId, false) : gObj.basePrice;
    const distPenalty = Math.hypot(p.x - fromX, p.y - fromY) * 0.00045;
    const score = unitSell - distPenalty;
    if (score > bestScore) { bestScore = score; bestPort = p; }
  }
  return bestPort || PORTS[0];
};

window.createPlayerTradeConvoyFromDOM = function() {
  ensureHideoutStructure();
  const h = syncActiveHideoutPointer();
  if (!h || !h.foundedPlotId) return;
  if (getHideoutBuildingLevel('warehouse', h) <= 0 || getHideoutBuildingLevel('careenage', h) <= 0) {
    showInGameNotice('Handelsrouten können erst eingerichtet werden, wenn sowohl Hafen-Kontor als auch Werft in diesem Hafen errichtet wurden!');
    return;
  }

  const selShips = [];
  for (let slot = 0; slot < 3; slot++) {
    const shEl = document.getElementById('cvShipSel_' + slot);
    const cpEl = document.getElementById('cvCapSel_' + slot);
    const sUid = shEl ? shEl.value : '';
    const cUid = cpEl ? cpEl.value : '';
    if (!sUid) continue;
    if (!cUid) {
      showInGameNotice(`Jedes eingeteilte Handelsschiff benötigt einen eigenen Kapitäns-Offizier (Schiff #${slot + 1})!`);
      return;
    }
    if (selShips.some(x => x.sUid === sUid)) {
      showInGameNotice('Ein Schiff kann nicht doppelt im selben Konvoi eingeteilt werden!');
      return;
    }
    if (selShips.some(x => x.cUid === cUid)) {
      showInGameNotice('Jeder Kapitäns-Offizier kann nur ein einzelnes Schiff im Konvoi führen!');
      return;
    }
    selShips.push({ sUid, cUid });
  }

  if (selShips.length === 0) {
    showInGameNotice('Wähle mindestens 1 vor Anker liegendes Schiff (bis zu 3 Schiffe möglich) für deine Handelsroute aus!');
    return;
  }

  const merchEl = document.getElementById('cvMerchSel');
  const merchUid = merchEl ? merchEl.value : '';
  if (merchUid && selShips.some(x => x.cUid === merchUid)) {
    showInGameNotice('Der zusätzliche Händler-Offizier darf nicht gleichzeitig bereits als Kapitän eines anderen Konvoi-Schiffs eingeteilt sein!');
    return;
  }

  const modeEl = document.getElementById('cvRouteMode');
  const mode = modeEl ? modeEl.value : 'manual';
  const srcId  = (document.getElementById('cvSrcPort') && document.getElementById('cvSrcPort').value) || ('own:' + h.foundedPlotId);
  const dstId  = (document.getElementById('cvDstPort') && document.getElementById('cvDstPort').value) || PORTS[0].id;
  const goodOut = (document.getElementById('cvGoodOut') && document.getElementById('cvGoodOut').value) || 'sugar';
  const goodBack = (document.getElementById('cvGoodBack') && document.getElementById('cvGoodBack').value) || '';
  const nameIn = document.getElementById('cvNameInput');
  const convoyName = (nameIn && nameIn.value.trim()) ? nameIn.value.replace(/[<>"]/g, '').trim().slice(0, 30) : `Konvoi ${h.customBaseName || 'Karibik'}`;

  // Prüfe, ob für Auto-Bestpreis ein Händler-Offizier dabei ist!
  const pullOfficer = (uid) => {
    let idx = (h.stationedOfficers || []).findIndex(o => o.uid === uid);
    if (idx !== -1) {
      const o = h.stationedOfficers.splice(idx, 1)[0];
      HIDEOUT_BUILDINGS.forEach(d => { if (h.buildings[d.id] && h.buildings[d.id].officerUid === o.uid) h.buildings[d.id].officerUid = null; });
      o.assignedHideoutBuildingId = null;
      return o;
    }
    idx = (player.officers || []).findIndex(o => o.uid === uid && !o.assignedShipUid);
    if (idx !== -1) return player.officers.splice(idx, 1)[0];
    return null;
  };

  // Vorab prüfen ohne destruktives Entfernen
  const allAvailOffs = [...(h.stationedOfficers || []), ...(player.officers || []).filter(o => !o.assignedShipUid)];
  const previewMerch = merchUid ? allAvailOffs.find(o => o.uid === merchUid) : null;
  const hasAnyMerch = (previewMerch && previewMerch.roleId === 'merchant') || selShips.some(x => {
    const co = allAvailOffs.find(o => o.uid === x.cUid);
    return co && co.roleId === 'merchant';
  });

  if (mode === 'auto_best' && !hasAnyMerch) {
    showInGameNotice('Für den automatischen Bestpreis-Modus muss dem Konvoi mindestens ein Händler-Offizier zugewiesen sein!');
    return;
  }

  const builtShips = [];
  for (const item of selShips) {
    const mIdx = (h.mooredShips || []).findIndex(s => s.uid === item.sUid);
    if (mIdx === -1) return;
    const capOff = pullOfficer(item.cUid);
    if (!capOff) return;
    const shObj = h.mooredShips.splice(mIdx, 1)[0];
    shObj.captainOfficer = capOff;
    builtShips.push(shObj);
  }
  const merchOff = merchUid ? pullOfficer(merchUid) : null;

  const plot = BASE_PLOTS.find(b => b.id === h.foundedPlotId) || BASE_PLOTS[0];
  const sAng = plot.seaAngle !== undefined ? plot.seaAngle : 0;
  const startX = plot.x + Math.cos(sAng) * 250;
  const startY = plot.y + Math.sin(sAng) * 250;

  const cv = {
    id: 'convoy_' + Date.now() + '_' + Math.floor(Math.random() * 999),
    name: convoyName,
    homePlotId: h.foundedPlotId,
    mode,
    sourcePortId: srcId,
    destPortId: dstId,
    loadGoodId: goodOut,
    returnGoodId: goodBack,
    ships: builtShips,
    merchantOfficer: merchOff,
    cargo: {},
    cargoCostBasis: {},
    leg: 'to_source',
    activeTargetId: srcId,
    x: startX,
    y: startY,
    angle: sAng,
    speed: 1.55,
    totalProfitGold: 0,
    tripsCompleted: 0,
    lastStatusText: 'Läuft zum Ladehafen aus'
  };

  game.tradeConvoys.push(cv);
  SoundFX.play('coin');
  recalcPlayerDerivedStats(); renderOfficerHudBar(); updateHUD();
  logEvent(`Handelskonvoi „${cv.name}“ (${cv.ships.length} Schiff${cv.ships.length > 1 ? 'e' : ''}${convoyHasMerchantOfficer(cv) ? ' • +18% Händler-Bonus' : ''}) sticht in See!`);
  renderHideoutModal();
};

window.recallAndDisbandTradeConvoy = function(convoyId) {
  ensureHideoutStructure();
  const idx = (game.tradeConvoys || []).findIndex(c => c.id === convoyId);
  if (idx === -1) return;
  const cv = game.tradeConvoys[idx];
  const home = getOwnedPortByPlotId(cv.homePlotId) || (game.ownedPorts && game.ownedPorts[0]);
  if (!home) return;

  // Geladene Waren ins Heimat-Depot legen
  const maxVault = 80 + getHideoutBuildingLevel('warehouse', home) * 75;
  for (const [gid, qty] of Object.entries(cv.cargo || {})) {
    if (qty > 0) {
      const curSum = Object.values(home.storedCargo).reduce((a, b) => a + b, 0);
      const fit = Math.min(qty, Math.max(0, maxVault - curSum));
      if (fit > 0) home.storedCargo[gid] = (home.storedCargo[gid] || 0) + fit;
    }
  }

  // Alle Schiffe & Offiziere wohlbehalten in den Heimathafen zurückgeben
  (cv.ships || []).forEach(sh => {
    if (sh.captainOfficer) {
      home.stationedOfficers.push(sh.captainOfficer);
      sh.captainOfficer = null;
    }
    home.mooredShips.push(sh);
  });
  if (cv.merchantOfficer) {
    home.stationedOfficers.push(cv.merchantOfficer);
    cv.merchantOfficer = null;
  }

  game.tradeConvoys.splice(idx, 1);
  SoundFX.play('card');
  logEvent(`Handelskonvoi „${cv.name}“ wurde aufgelöst – Schiffe und Offiziere sind nach „${home.customBaseName}“ zurückgekehrt.`);
  recalcPlayerDerivedStats(); renderOfficerHudBar(); updateHUD(); renderHideoutModal();
};

// Live-Simulation aller eigenen Handelskonvois auf der Karibik-Weltkarte!
window.updatePlayerTradeConvoysSim = function() {
  if (!window.game || !Array.isArray(game.tradeConvoys) || game.tradeConvoys.length === 0) return;

  for (const cv of game.tradeConvoys) {
    if (!cv.ships || cv.ships.length === 0) continue;
    const targetInfo = resolveTradeEndpointCoords(cv.activeTargetId) || resolveTradeEndpointCoords('own:' + cv.homePlotId) || resolveTradeEndpointCoords(PORTS[0].id);
    if (!targetInfo) continue;

    const dx = targetInfo.x - cv.x, dy = targetInfo.y - cv.y;
    const dist = Math.hypot(dx, dy);

    // Durchschnittliches Konvoi-Tempo (langsamstes Schiff bestimmt Verbandstempo)
    const minBaseSpd = cv.ships.reduce((m, s) => Math.min(m, s.baseMaxSpeed || 1.9), 2.4);
    const targetSpd = Math.max(1.15, minBaseSpd * 0.72);
    cv.speed = targetSpd;

    if (dist > 145) {
      cv._weavePhase = (cv._weavePhase || (Math.random() * 6.28)) + 0.012;
      const openSeaSway = dist > 360 ? Math.sin(cv._weavePhase) * 0.16 : 0;
      let desiredAng = Math.atan2(dy, dx) + openSeaSway;
      // Sanfte Insel- & Riff-Umfahrung wie bei KI-Händlern
      let avX = 0, avY = 0, hitHaz = false;
      for (const fa of [0, -0.55, 0.55, -1.05, 1.05]) {
        const pa = cv.angle + fa;
        const px = cv.x + Math.cos(pa) * 210, py = cv.y + Math.sin(pa) * 210;
        const lh = window.getCollidingLand && getCollidingLand(px, py);
        if (lh) {
          const aw = Math.atan2(cv.y - lh.cy, cv.x - lh.cx);
          avX += Math.cos(aw) * 2.2; avY += Math.sin(aw) * 2.2; hitHaz = true;
        }
        const rf = window.getCollidingCoralReef && getCollidingCoralReef(px, py, 28);
        if (rf) {
          const aw = Math.atan2(cv.y - rf.y, cv.x - rf.x);
          avX += Math.cos(aw) * 2.0; avY += Math.sin(aw) * 2.0; hitHaz = true;
        }
      }
      if (hitHaz) desiredAng = Math.atan2(avY, avX);

      let dAng = desiredAng - cv.angle;
      while (dAng > Math.PI) dAng -= Math.PI * 2;
      while (dAng < -Math.PI) dAng += Math.PI * 2;
      cv.angle += Math.max(-0.035, Math.min(0.035, dAng * 0.14));

      const nx = cv.x + Math.cos(cv.angle) * cv.speed;
      const ny = cv.y + Math.sin(cv.angle) * cv.speed;
      const directHit = window.getCollidingLand && getCollidingLand(nx, ny);
      if (directHit) {
        const pushA = Math.atan2(cv.y - directHit.cy, cv.x - directHit.cx);
        cv.x += Math.cos(pushA) * 2.5;
        cv.y += Math.sin(pushA) * 2.5;
        cv.angle = pushA + 0.5;
      } else {
        cv.x = nx;
        cv.y = ny;
      }

      // v0.7.5 PIRATEN-ÜBERFÄLLE AUF EIGENE HANDELSKONVOIS AUF OFFENER SEE!
      cv.raidCheckTimer = (cv.raidCheckTimer || 1500) - 1;
      if (cv.raidCheckTimer <= 0) {
        cv.raidCheckTimer = 1550 + Math.floor(Math.random() * 950);
        const nearAnyPort = PORTS.some(p => Math.hypot(cv.x - p.x, cv.y - p.y) < 420) ||
          (game.ownedPorts || []).some(op => {
            const bp = BASE_PLOTS.find(b => b.id === op.foundedPlotId);
            return bp && Math.hypot(cv.x - bp.x, cv.y - bp.y) < 420;
          });
        const carriedUnits = Object.values(cv.cargo || {}).reduce((a, b) => a + Math.max(0, b || 0), 0);
        if (!nearAnyPort && carriedUnits >= 6 && Math.random() < 0.24) {
          const totalGuns = (cv.ships || []).reduce((s, sh) => s + ((sh.cannonsPerSide || 2) * 2), 0);
          const hasGunnerOrCap = (cv.ships || []).some(sh => sh.captainOfficer && (sh.captainOfficer.roleId === 'gunner' || sh.captainOfficer.roleId === 'quartermaster'));
          const defenseScore = totalGuns + (cv.ships.length - 1) * 4 + (hasGunnerOrCap ? 5 : 0);
          const raiderStrength = 8 + Math.floor(Math.random() * 14);

          if (defenseScore >= raiderStrength) {
            const bounty = 85 + Math.floor(Math.random() * 135);
            const hPort = getOwnedPortByPlotId(cv.homePlotId) || (game.ownedPorts && game.ownedPorts[0]);
            if (hPort) hPort.bankGold = (hPort.bankGold || 0) + bounty;
            cv.raidsRepelled = (cv.raidsRepelled || 0) + 1;
            cv.totalProfitGold = (cv.totalProfitGold || 0) + bounty;
            cv.lastStatusText = `Piratenüberfall abgewehrt (+${bounty} Prise)!`;
            logEvent(`Dein Konvoi „${cv.name}“ (${totalGuns} Geschütze) hat Freibeuter auf offener See zusammengeschossen (+${bounty} ins Kontor)!`);
          } else {
            const lossFrac = Math.min(0.36, Math.max(0.16, (raiderStrength - defenseScore) * 0.03));
            let lostUnits = 0;
            for (const gid of Object.keys(cv.cargo || {})) {
              const q = cv.cargo[gid] || 0;
              if (q > 0) {
                const take = Math.max(1, Math.round(q * lossFrac));
                cv.cargo[gid] = Math.max(0, q - take);
                lostUnits += take;
              }
            }
            (cv.ships || []).forEach(sh => {
              sh.hull = Math.max(Math.round((sh.maxHull || 120) * 0.45), (sh.hull || sh.maxHull || 120) - (12 + Math.floor(Math.random() * 18)));
            });
            cv.raidsSuffered = (cv.raidsSuffered || 0) + 1;
            cv.lastStatusText = `Von Piraten geplündert (-${lostUnits} Fracht)! Mehr Geleitschutz nötig!`;
            logEvent(`ÜBERFALL! Konvoi „${cv.name}“ war zu schwach bewaffnet (${totalGuns}K) – Freibeuter raubten ${lostUnits} Kisten Fracht!`);
          }
        }
      }
      continue;
    }

    // ANKUNFT AM ZIELHAFEN: Ladung löschen & neue Handelsware aufnehmen!
    const hasMerch = convoyHasMerchantOfficer(cv);
    const sellPriceMult = hasMerch ? 1.18 : 1.0; // +18% Verkaufspreis-Bonus durch Händler-Offizier!
    const buyPriceMult  = hasMerch ? 0.88 : 1.0; // -12% Einkaufs-Rabatt durch Händler-Offizier!
    const totalCap = cv.ships.reduce((s, sh) => s + (sh.cargoCap || 55), 0);
    const homePort = getOwnedPortByPlotId(cv.homePlotId);

    // 1) Geladene Handelswaren im Zielhafen abverkaufen (oder im eigenen Zielhafen einlagern)
    let soldProfit = 0, soldRevenue = 0;
    for (const [gid, qty] of Object.entries(cv.cargo || {})) {
      if (qty <= 0) continue;
      const gObj = GOODS.find(g => g.id === gid);
      if (!gObj) continue;
      if (targetInfo.isOwn) {
        // Eigener Zielhafen -> Ware ins Lagerhaus einliefern!
        const tp = targetInfo.portObj;
        const maxV = 80 + getHideoutBuildingLevel('warehouse', tp) * 75;
        const curV = Object.values(tp.storedCargo).reduce((a, b) => a + b, 0);
        const fit = Math.min(qty, Math.max(0, maxV - curV));
        if (fit > 0) tp.storedCargo[gid] = (tp.storedCargo[gid] || 0) + fit;
        cv.cargo[gid] -= fit;
      } else {
        // Fremder Kolonial-/Piratenhafen -> Zum Marktpreis (+18% Händlerbonus!) abverkaufen!
        const rawUnit = window.getPortGoodPrice ? getPortGoodPrice(targetInfo.npcPort, gid, false) : gObj.basePrice;
        const finalUnit = Math.max(2, Math.round(rawUnit * sellPriceMult));
        const rev = qty * finalUnit;
        const costPaid = (cv.cargoCostBasis && cv.cargoCostBasis[gid]) || 0;
        soldRevenue += rev;
        soldProfit += (rev - costPaid);
        const creditPort = homePort || (game.ownedPorts && game.ownedPorts[0]) || null;
        if (creditPort) creditPort.bankGold = (creditPort.bankGold || 0) + rev;
        cv.cargo[gid] = 0;
        if (cv.cargoCostBasis) cv.cargoCostBasis[gid] = 0;
      }
    }

    if (soldRevenue > 0) {
      cv.totalProfitGold = (cv.totalProfitGold || 0) + soldProfit;
      cv.tripsCompleted = (cv.tripsCompleted || 0) + 1;
      game.stats = game.stats || {};
      game.stats.tradeVolumeGold = (game.stats.tradeVolumeGold || 0) + soldRevenue;
      logEvent(`Konvoi „${cv.name}“ verkaufte Ladung in ${targetInfo.name} für +${soldRevenue} (Reingewinn: ${soldProfit >= 0 ? '+' : ''}${soldProfit} )!`);
    }

    // 2) Nächsten Routen-Abschnitt & Beladung bestimmen!
    const curCargoSum = Object.values(cv.cargo || {}).reduce((a, b) => a + b, 0);
    const freeSpace = Math.max(0, totalCap - curCargoSum);

    if (cv.mode === 'auto_best' && hasMerch) {
      // AUTO-BESTPREIS-MODUS:
      if (targetInfo.isOwn) {
        // Im eigenen Heimathafen: Überschüssige Exportware über Mindestbestand wählen, die karibikweit den höchsten Gewinn bringt!
        const hp = targetInfo.portObj;
        let chosenGood = null, bestExpectedVal = 0;
        for (const g of GOODS) {
          if (g.isCannon || g.id === 'food') continue;
          const rule = (hp.marketRules && hp.marketRules[g.id]) || { minKeepQty: 10 };
          const surplus = Math.floor((hp.storedCargo[g.id] || 0) - (rule.minKeepQty || 0));
          if (surplus >= 3) {
            const bestP = findBestSellingNpcPortForGood(g.id, cv.x, cv.y);
            const uPrice = Math.round((window.getPortGoodPrice ? getPortGoodPrice(bestP, g.id, false) : g.basePrice) * sellPriceMult);
            if (uPrice * Math.min(surplus, freeSpace) > bestExpectedVal) {
              bestExpectedVal = uPrice * Math.min(surplus, freeSpace);
              chosenGood = { g, take: Math.min(surplus, freeSpace), destPort: bestP };
            }
          }
        }
        if (chosenGood && chosenGood.take > 0) {
          hp.storedCargo[chosenGood.g.id] -= chosenGood.take;
          cv.cargo[chosenGood.g.id] = (cv.cargo[chosenGood.g.id] || 0) + chosenGood.take;
          cv.cargoCostBasis[chosenGood.g.id] = 0;
          cv.activeTargetId = chosenGood.destPort.id;
          cv.lastStatusText = `Bringt ${chosenGood.take}× ${td(chosenGood.g, 'name')} zum Bestpreis nach ${chosenGood.destPort.name}`;
        } else {
          // Kein eigener Überschuss -> Günstigen Export-Hafen in der Nähe anlaufen & dort Schnäppchenware einkaufen!
          const friendlyPorts = PORTS.filter(p => (game.rep[p.faction] || 0) >= -35);
          const pickSrc = friendlyPorts[Math.floor(Math.random() * Math.max(1, friendlyPorts.length))] || PORTS[0];
          cv.activeTargetId = pickSrc.id;
          cv.leg = 'auto_buy_npc';
          cv.lastStatusText = `Sucht günstige Einkaufsware in ${pickSrc.name}`;
        }
      } else if (cv.leg === 'auto_buy_npc' && freeSpace > 5) {
        // Im NPC-Hafen günstigste Exportware einkaufen und sofort zum lukrativsten Abnehmerhafen segeln!
        const np = targetInfo.npcPort;
        const expId = (np.exports && np.exports[0]) || cv.loadGoodId || 'sugar';
        const gObj = GOODS.find(g => g.id === expId) || GOODS[0];
        const buyUnit = Math.max(2, Math.round((window.getPortGoodPrice ? getPortGoodPrice(np, gObj.id, true) : gObj.basePrice) * buyPriceMult));
        const payPort = homePort || (game.ownedPorts && game.ownedPorts[0]) || null;
        const budget = payPort ? (payPort.bankGold || 0) : 0;
        const canBuy = Math.min(freeSpace, 35, Math.floor(Math.max(0, budget - 200) / buyUnit));
        if (canBuy > 0 && payPort) {
          const totalCost = canBuy * buyUnit;
          payPort.bankGold -= totalCost;
          cv.cargo[gObj.id] = (cv.cargo[gObj.id] || 0) + canBuy;
          cv.cargoCostBasis[gObj.id] = totalCost;
          const bestDest = findBestSellingNpcPortForGood(gObj.id, cv.x, cv.y);
          cv.activeTargetId = bestDest.id;
          cv.leg = 'auto_sell_npc';
          cv.lastStatusText = `Verkauft ${canBuy}× ${td(gObj, 'name')} zum Höchstpreis in ${bestDest.name}`;
        } else {
          cv.activeTargetId = 'own:' + cv.homePlotId;
          cv.leg = 'to_source';
          cv.lastStatusText = `Kehrt zum Heimathafen zurück`;
        }
      } else {
        // Nach erfolgreichem Verkauf -> Zurück zum Heimathafen (oder falls dort Ankaufbedarf an Proviant besteht, diesen mitbringen!)
        if (homePort && (homePort.storedCargo.food || 0) < 25 && !targetInfo.isOwn && freeSpace >= 6) {
          const fUnit = Math.max(2, Math.round((window.getPortGoodPrice ? getPortGoodPrice(targetInfo.npcPort, 'food', true) : 8) * buyPriceMult));
          const buyF = Math.min(18, freeSpace, Math.floor((homePort.bankGold || 0) / fUnit));
          if (buyF > 0) {
            homePort.bankGold -= buyF * fUnit;
            cv.cargo.food = (cv.cargo.food || 0) + buyF;
          }
        }
        cv.activeTargetId = 'own:' + cv.homePlotId;
        cv.leg = 'to_source';
        cv.lastStatusText = `Segelt zurück nach ${homePort ? homePort.customBaseName : 'Heimathafen'}`;
      }
    } else {
      // MANUELLER FAHRPLAN (`sourcePortId` <-> `destPortId`):
      if (cv.activeTargetId === cv.sourcePortId) {
        const gOut = GOODS.find(g => g.id === cv.loadGoodId);
        if (gOut && freeSpace > 0) {
          if (targetInfo.isOwn) {
            const sp = targetInfo.portObj;
            const minKeep = (sp.marketRules && sp.marketRules[gOut.id]) ? (sp.marketRules[gOut.id].minKeepQty || 0) : 0;
            const avail = Math.max(0, Math.floor((sp.storedCargo[gOut.id] || 0) - minKeep));
            const take = Math.min(avail, freeSpace);
            if (take > 0) {
              sp.storedCargo[gOut.id] -= take;
              cv.cargo[gOut.id] = (cv.cargo[gOut.id] || 0) + take;
              cv.cargoCostBasis[gOut.id] = 0;
            }
          } else {
            const buyUnit = Math.max(2, Math.round((window.getPortGoodPrice ? getPortGoodPrice(targetInfo.npcPort, gOut.id, true) : gOut.basePrice) * buyPriceMult));
            const payPort = homePort || (game.ownedPorts && game.ownedPorts[0]) || null;
            const budget = payPort ? (payPort.bankGold || 0) : 0;
            const buyQty = Math.min(freeSpace, 40, Math.floor(Math.max(0, budget - 150) / buyUnit));
            if (buyQty > 0 && payPort) {
              const cost = buyQty * buyUnit;
              payPort.bankGold -= cost;
              cv.cargo[gOut.id] = (cv.cargo[gOut.id] || 0) + buyQty;
              cv.cargoCostBasis[gOut.id] = cost;
            }
          }
        }
        cv.activeTargetId = cv.destPortId;
        const dstInfo = resolveTradeEndpointCoords(cv.destPortId);
        cv.lastStatusText = `Unterwegs nach ${dstInfo ? dstInfo.name : 'Zielhafen'}`;
      } else {
        // Am Zielhafen optional Rück-Ware (`returnGoodId`) laden!
        if (cv.returnGoodId && freeSpace > 0) {
          const gBack = GOODS.find(g => g.id === cv.returnGoodId);
          if (gBack) {
            if (targetInfo.isOwn) {
              const sp = targetInfo.portObj;
              const minKeep = (sp.marketRules && sp.marketRules[gBack.id]) ? (sp.marketRules[gBack.id].minKeepQty || 0) : 0;
              const take = Math.min(Math.max(0, Math.floor((sp.storedCargo[gBack.id] || 0) - minKeep)), freeSpace);
              if (take > 0) {
                sp.storedCargo[gBack.id] -= take;
                cv.cargo[gBack.id] = (cv.cargo[gBack.id] || 0) + take;
                cv.cargoCostBasis[gBack.id] = 0;
              }
            } else {
              const buyUnit = Math.max(2, Math.round((window.getPortGoodPrice ? getPortGoodPrice(targetInfo.npcPort, gBack.id, true) : gBack.basePrice) * buyPriceMult));
              const payPort = homePort || (game.ownedPorts && game.ownedPorts[0]) || null;
              const budget = payPort ? (payPort.bankGold || 0) : 0;
              const buyQty = Math.min(freeSpace, 35, Math.floor(Math.max(0, budget - 150) / buyUnit));
              if (buyQty > 0 && payPort) {
                const cost = buyQty * buyUnit;
                payPort.bankGold -= cost;
                cv.cargo[gBack.id] = (cv.cargo[gBack.id] || 0) + buyQty;
                cv.cargoCostBasis[gBack.id] = cost;
              }
            }
          }
        }
        cv.activeTargetId = cv.sourcePortId;
        const srcInfo = resolveTradeEndpointCoords(cv.sourcePortId);
        cv.lastStatusText = `Rückfahrt nach ${srcInfo ? srcInfo.name : ' Starthafen'}`;
      }
    }
    updateHUD();
  }
};

// ============================================================================
// KOMPLETTES HAFEN- & KOLONIE-INTERFACE (`renderHideoutModal`)
// ============================================================================
window.renderHideoutModal = function() {
  ensureHideoutStructure();
  const plotClicked = window.currentBasePlot;
  const isPlotClickedUnowned = !!(plotClicked && !isPlotOwnedByPlayer(plotClicked.id));

  if (window.applySceneBackgroundToModal) {
    applySceneBackgroundToModal('hideoutOverlay', isPlotClickedUnowned ? 'shipyard_beach' : 'colony_cove');
  }
  const titleEl = document.getElementById('hideoutTitle');

  // FALL A: Spieler steht vor einem freien, unbebauten Küsten-Bauplatz -> Gründungs-Ansicht!
  if (isPlotClickedUnowned) {
    const plot = plotClicked;
    if (titleEl) titleEl.textContent = `${td(plot, 'name')}`;
    const chk = canPlayerFoundBaseNow(plot.id);
    const req = chk.req;
    const bIco = window.render1714IconTag ? render1714IconTag('builder_compass', 22, '') : '';

    document.getElementById('hideoutBody').innerHTML = `
      <div class="card-box" style="padding:18px;">
        <div class="card-title" style="font-size:17px; color:#fde047;">${bIco} Freier Küsten-Bauplatz für deinen ${req.ownedCnt + 1}. eigenen Hafen!</div>
 <div class="card-desc" style="font-size:13px; color:#e2e8f0; margin-top:8px;">
 Dein Baumeister hat diese geschützte Naturbucht vermessen. Die Gründung eines eigenen Hafens ist ein kostspieliges Großprojekt und errichtet sofort ein <strong>Hafen-Kontor &amp; Zoll-Lagerhaus (Stufe 1)</strong> samt Grundproviant:
 </div>
 <div class="grid-2" style="margin:14px 0;">
 <div class="card-box">
 <div class="card-title"> Baumeister vor Ort an Bord</div>
 <div class="card-desc" style="color:${chk.hasBuilder ? '#4ade80' : '#f87171'}; font-weight:bold;">
              ${chk.hasBuilder ? 'Baumeister bereit zur Grundsteinlegung!' : 'Fehlt! Nur mit einem Baumeister / Schiffbaumeister / Zimmermann an Bord möglich.'}
 </div>
 </div>
 <div class="card-box">
 <div class="card-title"> Gründungs-Baukosten (${req.ownedCnt + 1}. Hafen)</div>
 <div class="card-desc" style="font-size:12.5px; line-height:1.65;">
 Gold: <strong style="color:${chk.hasGold ? '#4ade80' : '#f87171'};">${game.gold} / ${req.gold}</strong> &nbsp;|&nbsp;
 Holz: <strong style="color:${chk.hasTimber ? '#4ade80' : '#f87171'};">${Math.floor(player.cargo.timber || 0)} / ${req.timber}</strong><br>
 Segeltuch: <strong style="color:${chk.hasCanvas ? '#4ade80' : '#f87171'};">${Math.floor(player.cargo.canvas || 0)} / ${req.canvas}</strong> &nbsp;|&nbsp;
 Proviant: <strong style="color:${chk.hasFood ? '#4ade80' : '#f87171'};">${Math.floor(player.cargo.food || 0)} / ${req.food}</strong>
 </div>
 </div>
 </div>
 <div style="margin-bottom:14px;">
 <label style="font-size:12px; color:#cbd5e1;"> Name deines neuen Hafens:</label>
 <input id="newColonyNameInput" type="text" value="${escapeHtml(td(plot, 'name'))}" style="width:100%; margin-top:4px; background:#081018; border:1px solid #d4af37; color:#ffd700; padding:8px 10px; border-radius:6px; font-weight:bold;">
        </div>
        <button class="primary-btn" style="width:100%; font-size:15px;" ${!chk.allowed ? 'disabled' : ''} onclick="foundPlayerColonyAtPlot('${plot.id}')">
 Grundstein legen &amp; eigenen Hafen (${req.gold} ) gründen!
 </button>
 </div>
 `;
    return;
  }

  // FALL B: Verwaltung deiner eigenen Häfen!
  if (plotClicked && isPlotOwnedByPlayer(plotClicked.id) && !window.selectedOwnedPlotIdInModal) {
    window.selectedOwnedPlotIdInModal = plotClicked.id;
  }
  const h = syncActiveHideoutPointer();
  if (!h || !h.foundedPlotId) return;
  const plot = BASE_PLOTS.find(b => b.id === h.foundedPlotId) || BASE_PLOTS[0];
  const isPhysicallyDockedHere = isPlayerShipAnchoredAtHarbor(h);

  if (titleEl) {
    titleEl.textContent = `${escapeHtml(h.customBaseName || td(plot, 'name'))}${isPhysicallyDockedHere ? ' (Vor Anker)' : ' (Fern-Inspektion)'}`;
  }

  const usedPts = getUsedHideoutBuildPoints(h);
  const maxPts = getMaxHideoutBuildPoints(h);
  const shipConstructMult = getShipCrewConstructionBonusMult(h);
  const shipBonusPct = Math.round((shipConstructMult - 1) * 100);
  const mods = getOfficerModifiers();
  const buildDisc = Math.min(0.35, mods.baseBuildDiscount || 0);
  const ransomNeeded = Math.max(window.RANSOM_MIN_COST || 450, (game.captain.level || 1) * 180);
  const ransomCovered = (h.bankGold || 0) >= ransomNeeded;

  const cLvl = getHideoutBuildingLevel('careenage', h);
  const tLvl = getHideoutBuildingLevel('tavern', h);
  const fLvl = getHideoutBuildingLevel('coastal_fort', h);
  const maxVault = 80 + getHideoutBuildingLevel('warehouse', h) * 75;
  const curStored = Object.values(h.storedCargo || {}).reduce((a, b) => a + b, 0);
  const foodBal = getHarborDailyFoodBalance(h);
  const portGoldUpkeep = HIDEOUT_BUILDINGS.reduce((s, d) => s + ((h.buildings[d.id] && h.buildings[d.id].level) || 0) * d.upkeepGoldPerLvl, 0);
  const needsRepair = isPhysicallyDockedHere && (player.hull < player.maxHull || player.sail < player.maxSail || (player.fleet || []).some(e => e.hull < e.maxHull) || (fLvl > 0 && (h.fortHp || 0) < (h.maxFortHp || 0)));

  const portSwitcherHtml = game.ownedPorts.length > 1 ? `
    <div style="display:flex; gap:6px; flex-wrap:wrap; margin-bottom:10px;">
      ${game.ownedPorts.map((op, idx) => {
        const bp = BASE_PLOTS.find(b => b.id === op.foundedPlotId);
        const sel = op.foundedPlotId === h.foundedPlotId;
        const here = currentBasePlot && currentBasePlot.id === op.foundedPlotId;
        return `<button class="sm-btn" style="padding:5px 11px; border-color:${sel ? '#ffd700' : '#6e4f19'}; background:${sel ? '#5c3814' : '#241208'};" onclick="selectOwnedHarborInModal('${op.foundedPlotId}')">
 #${idx + 1} ${escapeHtml(op.customBaseName || (bp ? td(bp, 'name') : 'Hafen'))}${here ? '' : ''}
        </button>`;
      }).join('')}
    </div>
  ` : '';

  const fishIco = window.render1714IconTag ? render1714IconTag('fishery_net', 16, '') : '';
  const foodIco = window.render1714IconTag ? render1714IconTag('food_upkeep', 16, '') : '';
  const moorIco = window.render1714IconTag ? render1714IconTag('moored_anchor', 16, '') : '';
  const routeIco = window.render1714IconTag ? render1714IconTag('trade_route_map', 16, '') : '';
  const scaleIco = window.render1714IconTag ? render1714IconTag('best_price_scales', 16, '') : '';

  const headerHtml = `
    ${portSwitcherHtml}
 <div class="card-box" style="margin-bottom:10px;">
 <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
 <div>
 <div class="card-title" style="font-size:14.5px;">
 Baupunkte: <span style="color:${usedPts >= maxPts ? '#f87171' : '#4ade80'};">${usedPts} / ${maxPts}</span>
 &nbsp;|&nbsp; Gold-Upkeep: <span style="color:#fde047;">-${portGoldUpkeep} /T</span>
 &nbsp;|&nbsp; ${foodIco} Nahrungs-Upkeep: <span style="color:${foodBal.net >= 0 ? '#4ade80' : '#f87171'};">-${foodBal.demand} /T (${fishIco}+${foodBal.expectedFisheryProd} )</span>
 </div>
 <div style="font-size:11.5px; color:#cbd5e1; margin-top:3px;">
 Vorrat im Hafen: <strong style="color:${(h.storedCargo.food || 0) >= foodBal.demand * 2 ? '#4ade80' : '#fbbf24'};">${Math.floor(h.storedCargo.food || 0)}</strong>
 &nbsp;|&nbsp; Bautempo: <strong style="color:#4ade80;">+${shipBonusPct}%</strong>
 &nbsp;|&nbsp; Investiert: <strong style="color:#fde047;">${h.baseInvestmentGold || 0} </strong>
 ${fLvl > 0 ? `&nbsp;|&nbsp; Bastion: <strong style="color:#7dd3fc;">${Math.ceil(h.fortHp || 0)}/${h.maxFortHp || 0}</strong>` : ''}
          </div>
        </div>
        <div style="display:flex; gap:5px; align-items:center; flex-wrap:wrap;">
          <button class="sm-btn" style="border-color:#ffd700; color:#fde047;" ${(h.baseInvestmentGold || 0) >= (window.MAX_HARBOR_INVESTMENT_GOLD || 4200) || game.gold < Math.min(600, (window.MAX_HARBOR_INVESTMENT_GOLD || 4200) - (h.baseInvestmentGold || 0)) ? 'disabled' : ''} onclick="investInOwnColonyOrPort(600)" title="600 Dublonen schenken +2 max. Baupunkte & +5% Produktionsertrag (Cap: 4200 G)!">${(h.baseInvestmentGold || 0) >= (window.MAX_HARBOR_INVESTMENT_GOLD || 4200) ? 'Max. Ausbau' : `+${Math.min(600, (window.MAX_HARBOR_INVESTMENT_GOLD || 4200) - (h.baseInvestmentGold || 0))} Ausbau`}</button>
          <button class="sm-btn" style="border-color:#d4af37; color:#fde68a;" onclick="promptRenameOwnedHarbor('${h.foundedPlotId}')" title="Namen dieses eigenen Hafens ändern"> Umbenennen</button>
 <button class="sm-btn" onclick="toggleShipInventoryModal()"> Inventar [I]</button>
 ${renderWaitTimeWidgetHTML('renderHideoutModal')}
          <button class="sm-btn" style="border-color:${window.hideoutDemolishUnlocked ? '#f59e0b' : '#64748b'}; color:${window.hideoutDemolishUnlocked ? '#fde047' : '#cbd5e1'};" onclick="toggleHideoutDemolishLock()">
            ${window.render1714IconTag ? render1714IconTag('safety_padlock', 14, '') : ''}${window.hideoutDemolishUnlocked ? 'Entriegelt' : 'Abrissschutz'}
          </button>
          ${window.hideoutDemolishUnlocked ? `<button class="sm-btn" style="background:#7f1d1d; border-color:#ef4444; color:#ffffff;" onclick="confirmAndAbandonPlayerBase()"> Hafen schleifen</button>` : ''}
 </div>
 </div>

 <div style="display:flex; justify-content:space-between; align-items:center; margin-top:9px; padding-top:8px; border-top:1px solid rgba(197,155,56,0.28); flex-wrap:wrap; gap:8px;">
 <div>
 Bordkasse: <strong style="color:#ffd700;">${game.gold}</strong> &nbsp;|&nbsp;
 Hafenkasse: <strong style="color:${ransomCovered ? '#4ade80' : '#fbbf24'};">${h.bankGold || 0} </strong>
 <span style="font-size:11px; color:#cbd5e1;">(Finanziert Upkeep, KI-Warenankauf &amp; Lösegeld)</span>
 </div>
 <div style="display:flex; gap:5px; flex-wrap:wrap;">
 <button class="sm-btn" ${!isPhysicallyDockedHere ? 'disabled' : ''} onclick="hideoutBankAction(true, 250)">+250 G</button>
          <button class="sm-btn" ${!isPhysicallyDockedHere ? 'disabled' : ''} onclick="hideoutBankAction(true, 1000)">+1000 G</button>
          <button class="sm-btn" ${!isPhysicallyDockedHere ? 'disabled' : ''} onclick="hideoutBankAction(false, 250)">-250 G</button>
          <button class="sm-btn" ${!isPhysicallyDockedHere ? 'disabled' : ''} onclick="hideoutBankAction(false, 999999)">Alles abheben</button>
          ${tLvl > 0 && isPhysicallyDockedHere ? `<button class="sm-btn" style="border-color:#2ecc71; color:#a7f3d0;" onclick="claimHideoutRecruitsAndFeast()"> +${h.recruitsAvail || 0} </button>` : ''}
          ${cLvl > 0 && isPhysicallyDockedHere ? `<button class="sm-btn" style="border-color:#38bdf8; color:#bae6fd;" ${!needsRepair ? 'disabled' : ''} onclick="useHideoutCareenageRepair()"> Gratis-Reparatur</button>` : ''}
        </div>
      </div>
    </div>

    <div class="tabs-bar" style="margin-bottom:12px;">
      <button class="tab-btn ${window.currentHideoutTab === 'buildings' ? 'active' : ''}" onclick="switchHideoutTab('buildings')"> Ausbau &amp; Lager (${Math.ceil(curStored)}/${maxVault})</button>
      <button class="tab-btn ${window.currentHideoutTab === 'market_rules' ? 'active' : ''}" ${getHideoutBuildingLevel('warehouse', h) <= 0 ? 'style="opacity:0.55;" title="Erfordert Hafen-Kontor (Stufe 1+)"' : ''} onclick="switchHideoutTab('market_rules')">${getHideoutBuildingLevel('warehouse', h) > 0 ? scaleIco : ''}Zoll- &amp; Handelskontor</button>
      <button class="tab-btn ${window.currentHideoutTab === 'mooring' ? 'active' : ''}" ${(cLvl <= 0 && tLvl <= 0) ? 'style="opacity:0.55;" title="Erfordert Werft (Schiffe) oder Schenke (Offiziere)"' : ''} onclick="switchHideoutTab('mooring')">${(cLvl > 0 || tLvl > 0) ? moorIco : ''}Werft (${(h.mooredShips || []).length}/5) &amp; Taverne (${(h.stationedOfficers || []).length}/8)</button>
      <button class="tab-btn ${window.currentHideoutTab === 'convoys' ? 'active' : ''}" ${(getHideoutBuildingLevel('warehouse', h) <= 0 || cLvl <= 0) ? 'style="opacity:0.55;" title="Erfordert Kontor UND Werft in diesem Hafen"' : ''} onclick="switchHideoutTab('convoys')">${(getHideoutBuildingLevel('warehouse', h) > 0 && cLvl > 0) ? routeIco : ''}Handelsrouten (${(game.tradeConvoys || []).length})</button>
    </div>
  `;

  const wLvlCheck = getHideoutBuildingLevel('warehouse', h);
  if (window.currentHideoutTab === 'market_rules' && wLvlCheck <= 0) window.currentHideoutTab = 'buildings';
  if (window.currentHideoutTab === 'mooring' && cLvl <= 0 && tLvl <= 0) window.currentHideoutTab = 'buildings';
  if (window.currentHideoutTab === 'convoys' && (wLvlCheck <= 0 || cLvl <= 0)) window.currentHideoutTab = 'buildings';

  let tabBody = '';
  const tab = window.currentHideoutTab || 'buildings';

  if (tab === 'buildings') {
    const assignableOffs = [
      ...(h.stationedOfficers || []).filter(o => !o.assignedHideoutBuildingId),
      ...(isPhysicallyDockedHere ? (player.officers || []).filter(o => !o.assignedShipUid) : [])
    ];
    tabBody = `
 <div class="card-box" style="margin-bottom:12px; border-color:#d4af37;">
 <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
 <div class="card-title"> Warentransfer: Hafen-Kontor (${Math.ceil(curStored)} / ${maxVault}) <-> Flaggschiff (${Math.ceil(getCargoTotal())} / ${getMaxCargo()})</div>
          <span style="font-size:11.5px; color:${isPhysicallyDockedHere ? '#4ade80' : '#fca5a5'};">${isPhysicallyDockedHere ? 'Schiff liegt im Hafen – Umladen bereit!' : 'Segle zu diesem Hafen, um Fracht umzuladen'}</span>
        </div>
        <div style="display:grid; grid-template-columns:repeat(auto-fill, minmax(265px, 1fr)); gap:6px; margin-top:8px;">
          ${GOODS.filter(g => !g.isCannon || Math.floor(h.storedCargo[g.id] || 0) > 0 || Math.floor(player.cargo[g.id] || 0) > 0).map(g => {
            const inVault = Math.floor(h.storedCargo[g.id] || 0);
            const onShip = Math.floor(player.cargo[g.id] || 0);
            const shipFree = Math.max(0, Math.floor(getMaxCargo() - getCargoTotal()));
            return `
              <div style="background:rgba(12,8,5,0.82); border:1px solid ${(inVault > 0 || onShip > 0) ? '#8b6914' : '#334155'}; border-radius:6px; padding:6px 8px; font-size:11.5px; display:flex; justify-content:space-between; align-items:center; gap:6px;">
                <div>
                  <div>${g.icon} <strong>${td(g, 'name').split(' ')[0]}</strong></div>
 <div style="font-size:10.5px; color:#cbd5e1;"> Kontor: <strong style="color:#4ade80;">${inVault}</strong> • Schiff: <strong style="color:#fde047;">${onShip}</strong></div>
                </div>
                <div style="display:flex; flex-direction:column; gap:3px;">
                  <div style="display:flex; gap:3px;">
                    <button class="sm-btn" style="padding:2px 5px; font-size:10px;" ${!isPhysicallyDockedHere || inVault <= 0 || shipFree <= 0 ? 'disabled' : ''} onclick="transferHideoutGoodToShip('${g.id}', 1)" title="1 aus Kontor aufs Schiff">+1 Tuch</button>
                    <button class="sm-btn" style="padding:2px 5px; font-size:10px;" ${!isPhysicallyDockedHere || inVault <= 0 || shipFree <= 0 ? 'disabled' : ''} onclick="transferHideoutGoodToShip('${g.id}', 10)" title="10 aus Kontor aufs Schiff">+10 Tuch</button>
                    <button class="sm-btn" style="padding:2px 5px; font-size:10px;" ${!isPhysicallyDockedHere || inVault <= 0 || shipFree <= 0 ? 'disabled' : ''} onclick="transferHideoutGoodToShip('${g.id}', 9999)" title="Alles aufs Schiff">Max</button>
 </div>
 <div style="display:flex; gap:3px;">
 <button class="sm-btn" style="padding:2px 5px; font-size:10px;" ${!isPhysicallyDockedHere || onShip <= 0 || curStored >= maxVault ? 'disabled' : ''} onclick="depositShipGoodToHideout('${g.id}', 1)" title="1 vom Schiff ins Kontor">+1</button>
 <button class="sm-btn" style="padding:2px 5px; font-size:10px;" ${!isPhysicallyDockedHere || onShip <= 0 || curStored >= maxVault ? 'disabled' : ''} onclick="depositShipGoodToHideout('${g.id}', 10)" title="10 vom Schiff ins Kontor">+10</button>
 <button class="sm-btn" style="padding:2px 5px; font-size:10px;" ${!isPhysicallyDockedHere || onShip <= 0 || curStored >= maxVault ? 'disabled' : ''} onclick="depositShipGoodToHideout('${g.id}', 9999)" title="Alles ins Kontor">Max</button>
 </div>
 </div>
 </div>
 `;
          }).join('')}
        </div>
      </div>

      <div class="grid-2">
        ${HIDEOUT_BUILDINGS.map(def => {
          const st = h.buildings[def.id];
          const isBuilding = st.constructingTo > st.level;
          const nextCost = Math.round(def.baseCost * Math.pow(1.6, st.level) * (1 - buildDisc));
          const stationOff = findStationedOfficerForBuilding(def.id, h);
          const canAffordPts = (usedPts + def.ptsPerLvl) <= maxPts;
          const canBuild = !isBuilding && st.level < def.max && canAffordPts && game.gold >= nextCost;
          const totalBuildSpeedMult = getOfficerBuildSpeedMult(def, stationOff, true, h);
          const baseSec = Math.round(def.buildSecondsPerLvl * (1 + st.level * 0.45));
          const effectivePreviewSec = Math.ceil(baseSec / Math.max(0.4, totalBuildSpeedMult));
          const estSecLeft = isBuilding ? Math.ceil(st.buildRemainingSec / Math.max(0.4, totalBuildSpeedMult)) : 0;
          const progPct = (isBuilding && st.buildTotalSec > 0) ? Math.min(100, Math.max(0, (1 - st.buildRemainingSec / st.buildTotalSec) * 100)) : 0;

          return `
            <div class="card-box">
              <div>
                <div style="display:flex; justify-content:space-between; align-items:center;">
                  <div class="card-title">${def.id === 'fishery' ? fishIco : def.icon} ${td(def, 'name')} (${st.level}/${def.max})</div>
                  <span class="badge badge-norm">${def.ptsPerLvl} BP</span>
                </div>
                <div class="card-desc">
                  ${tr(def.desc_de, def.desc_en)}<br>
 Upkeep: <strong>${st.level * def.upkeepGoldPerLvl} /T</strong> | Bauzeit: <strong>~${effectivePreviewSec}s</strong>
                </div>
                ${isBuilding ? `
 <div style="margin-bottom:8px; padding:6px 8px; background:rgba(44,26,8,0.85); border:1px solid #f59e0b; border-radius:5px; font-size:11.5px; color:#fde047;">
 <div style="display:flex; justify-content:space-between;">
 <span> Ausbau auf Stufe ${st.constructingTo}</span>
                      <strong id="buildTimerSec_${def.id}">${estSecLeft}s</strong>
                    </div>
                    <div style="width:100%; height:6px; background:#0f172a; border-radius:3px; margin-top:4px; overflow:hidden;">
                      <div id="buildProgBar_${def.id}" style="width:${progPct.toFixed(1)}%; height:100%; background:#f59e0b;"></div>
                    </div>
                  </div>
                ` : ''}
                <div style="background:rgba(10,6,4,0.72); border:1px solid #5a4628; border-radius:6px; padding:5px 8px; margin-bottom:8px; font-size:11px; display:flex; align-items:center; gap:6px;">
                  ${stationOff ? renderPortraitBox(stationOff.svg, 32, '#d4af37', stationOff.isGhostOfficer) : '<strong></strong>'}
                  <select style="background:#1c0f08; color:#ffd700; border:1px solid #c59b38; padding:3px 6px; border-radius:4px; font-size:11px; flex:1;" onchange="assignOfficerToHideoutBuilding('${def.id}', this.value)">
                    <option value="">— Kein Verwalter —</option>
                    ${stationOff ? `<option value="${stationOff.uid}" selected> ${escapeHtml(stationOff.name)}</option>` : ''}
                    ${assignableOffs.map(o => `<option value="${o.uid}">${escapeHtml(o.name)} (${td(OFFICER_ROLES.find(r=>r.roleId===o.roleId)||o, 'title')})</option>`).join('')}
                  </select>
                </div>
              </div>
              <div style="display:flex; gap:6px;">
                ${isBuilding ? `
                  <button class="sm-btn" style="border-color:#ef4444; color:#fecaca; flex:1;" onclick="downgradeOrDemolishHideoutBuilding('${def.id}', false)"> Bau abbrechen (50%)</button>
 ` : `
                  <button class="action-btn" style="flex:2;" ${!canBuild ? 'disabled' : ''} onclick="startHideoutBuildingUpgrade('${def.id}')">
                    <span>${st.level >= def.max ? 'MAX' : (st.level === 0 ? 'Errichten' : 'Ausbauen')}</span>
                    <span>${st.level >= def.max ? '' : `${nextCost} `}</span>
                  </button>
                  ${st.level > 0 ? `<button class="sm-btn" onclick="downgradeOrDemolishHideoutBuilding('${def.id}', false)">-1</button>` : ''}
                `}
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;
  } else if (tab === 'market_rules') {
    const expIco = window.render1714IconTag ? render1714IconTag('export_crate', 16, '') : '';
    const impIco = window.render1714IconTag ? render1714IconTag('import_chest', 16, '') : '';
    tabBody = `
      <div class="card-box" style="margin-bottom:10px;">
        <div class="card-title">${scaleIco} Automatisches Zoll- &amp; Handelskontor für KI-Handelsrouten</div>
        <div class="card-desc" style="margin:4px 0 0; color:#e2e8f0;">
          Karibische Handelsschiffe laufen deinen Hafen regelmäßig an! Lege fest, ab welchem <strong>Mindestbestand</strong> Überschüsse zum gewünschten <strong>Verkaufspreis</strong> abverkauft werden – und bis zu welchem <strong>Wunschbestand</strong> fehlende Waren (z. B. Proviant oder Rohstoffe) aus deiner Hafenkasse (<strong>${h.bankGold || 0} </strong>) angekauft werden.
 </div>
 </div>
 <div class="card-box" style="max-height:54vh; overflow-y:auto;">
 <table class="trade-table">
 <thead>
 <tr>
 <th>Ware ( Kontor / Schiff)</th>
 <th> <-> Umladen</th>
 <th>Richtpreis</th>
 <th>${expIco} Verkauf an KI</th>
              <th>Mindest-Vorrat</th>
              <th>Verkaufspreis</th>
              <th>${impIco} Ankauf von KI</th>
              <th>Wunsch-Bestand</th>
              <th>Ankaufspreis</th>
            </tr>
          </thead>
          <tbody>
            ${GOODS.filter(g => !g.isCannon).map(g => {
              const r = h.marketRules[g.id];
              const cur = Math.floor(h.storedCargo[g.id] || 0);
              const onShipG = Math.floor(player.cargo[g.id] || 0);
              const freeShipG = Math.max(0, Math.floor(getMaxCargo() - getCargoTotal()));
              return `
                <tr>
                  <td><strong>${g.icon} ${td(g, 'name')}</strong><br><span style="font-size:10.5px;"> <strong style="color:#4ade80;">${cur}</strong> | <strong style="color:#fde047;">${onShipG}</strong></span></td>
                  <td>
                    <div style="display:flex; gap:3px; flex-wrap:wrap;">
                      <button class="sm-btn" style="padding:2px 5px; font-size:10px;" ${!isPhysicallyDockedHere || cur <= 0 || freeShipG <= 0 ? 'disabled' : ''} onclick="transferHideoutGoodToShip('${g.id}', 10)" title="10 aus Kontor aufs Schiff laden">->10</button>
 <button class="sm-btn" style="padding:2px 5px; font-size:10px;" ${!isPhysicallyDockedHere || cur <= 0 || freeShipG <= 0 ? 'disabled' : ''} onclick="transferHideoutGoodToShip('${g.id}', 9999)" title="Alles aus Kontor aufs Schiff">->Max</button>
 <button class="sm-btn" style="padding:2px 5px; font-size:10px;" ${!isPhysicallyDockedHere || onShipG <= 0 || curStored >= maxVault ? 'disabled' : ''} onclick="depositShipGoodToHideout('${g.id}', 10)" title="10 vom Schiff ins Kontor legen">->10</button>
 <button class="sm-btn" style="padding:2px 5px; font-size:10px;" ${!isPhysicallyDockedHere || onShipG <= 0 || curStored >= maxVault ? 'disabled' : ''} onclick="depositShipGoodToHideout('${g.id}', 9999)" title="Alles vom Schiff ins Kontor">->Max</button>
 </div>
 </td>
 <td style="color:#fde047;">~${g.basePrice} </td>
 <td><input type="checkbox" ${r.sellEnabled ? 'checked' : ''} onchange="updateHarborMarketRule('${g.id}', 'sellEnabled', this.checked)"> Aktiv</td>
                  <td><input type="number" min="0" max="999" value="${r.minKeepQty}" style="width:62px; background:#140a05; color:#fff; border:1px solid #8b6914; padding:2px 5px; border-radius:4px;" onchange="updateHarborMarketRule('${g.id}', 'minKeepQty', this.value)"></td>
                  <td><input type="number" min="1" max="999" value="${r.sellPrice}" style="width:62px; background:#140a05; color:#fde047; border:1px solid #c59b38; padding:2px 5px; border-radius:4px;" onchange="updateHarborMarketRule('${g.id}', 'sellPrice', this.value)"> </td>
 <td><input type="checkbox" ${r.buyEnabled ? 'checked' : ''} onchange="updateHarborMarketRule('${g.id}', 'buyEnabled', this.checked)"> Aktiv</td>
                  <td><input type="number" min="0" max="999" value="${r.targetBuyQty}" style="width:62px; background:#140a05; color:#fff; border:1px solid #8b6914; padding:2px 5px; border-radius:4px;" onchange="updateHarborMarketRule('${g.id}', 'targetBuyQty', this.value)"></td>
                  <td><input type="number" min="1" max="999" value="${r.buyPrice}" style="width:62px; background:#140a05; color:#6ee7b7; border:1px solid #2f7a67; padding:2px 5px; border-radius:4px;" onchange="updateHarborMarketRule('${g.id}', 'buyPrice', this.value)"> </td>
 </tr>
 `;
            }).join('')}
          </tbody>
        </table>
      </div>
    `;
  } else if (tab === 'mooring') {
    const freeCmdOffs = [
      ...(player.officers || []).filter(o => !o.assignedShipUid),
      ...(h.stationedOfficers || [])
    ];
    tabBody = `
 <div class="grid-2" style="margin-bottom:12px;">
 <div class="card-box">
 <div class="card-title"> Aktive Kampfflotte (${1 + (player.fleet || []).length} / 3 Schiffe)</div>
 <div class="card-desc" style="margin:4px 0 8px;">In deiner Kampfflotte fahren maximal 3 Schiffe (Flaggschiff + 2 Begleitschiffe). Mit einer Werft (Stufe 1+) kannst du Schiffe hier vor Anker legen:</div>
 <div style="display:flex; flex-direction:column; gap:6px;">
 <div style="padding:7px 9px; background:rgba(20,10,5,0.75); border:1px solid #d4af37; border-radius:6px; font-size:12px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px;">
 <span> <strong>${escapeHtml(player.shipName)}</strong> (${player.cannonsPerSide * 2}K • ${getMaxCargo()} • ${window.getEffectiveFlagshipMaxOfficers ? getEffectiveFlagshipMaxOfficers(player) : 4}/${4 + (window.getShipMaxExtraOfficerCabins ? getShipMaxExtraOfficerCabins(player.clsKey) : 0)} Kajüten)</span>
              ${cLvl > 0 && isPhysicallyDockedHere ? `
                <span style="display:flex; gap:4px; flex-wrap:wrap;">
                  ${(player.extraOfficerCabins || 0) > 0 ? `<button class="sm-btn" style="border-color:#f59e0b;" onclick="adjustExtraOfficerCabins(-1)" title="Leere Zusatzkajüte rückbauen"> -1 Kajüte (${typeof EXTRA_CABIN_DISMANTLE_COST !== 'undefined' ? EXTRA_CABIN_DISMANTLE_COST : 350})</button>` : ''}
                  ${(window.getShipMaxExtraOfficerCabins ? getShipMaxExtraOfficerCabins(player.clsKey) : 0) > (player.extraOfficerCabins || 0) ? `
                    <button class="sm-btn" style="border-color:#ffd700; color:#fef08a;" ${game.gold < (window.getExtraCabinBuildCost ? getExtraCabinBuildCost(player.extraOfficerCabins || 0) : 2200) ? 'disabled' : ''} onclick="adjustExtraOfficerCabins(1)" title="Zusätzliche Offizierskajüte zimmern (-10 Crew / -12 Fracht)">
 +1 Kajüte (${window.getExtraCabinBuildCost ? getExtraCabinBuildCost(player.extraOfficerCabins || 0) : 2200})
 </button>
 ` : ''}
                </span>
              ` : ''}
            </div>
            ${(player.fleet || []).map(esc => `
 <div style="padding:7px 9px; background:rgba(14,8,5,0.75); border:1px solid #8b6914; border-radius:6px; font-size:12px; display:flex; justify-content:space-between; align-items:center; gap:6px;">
 <span> <strong>${escapeHtml(esc.name)}</strong> (${esc.cannonsPerSide * 2}K • ${Math.ceil(esc.hull)}/${esc.maxHull})</span>
                <button class="sm-btn" ${!isPhysicallyDockedHere || cLvl <= 0 || (h.mooredShips || []).length >= 5 ? 'disabled' : ''} onclick="moorEscortShipAtCurrentHarbor('${esc.uid}')"> In Werft parken (${(h.mooredShips || []).length}/5)</button>
              </div>
            `).join('') || `<div style="font-size:11.5px; color:#94a3b8;">Keine Begleitschiffe in der aktiven Flotte.</div>`}
            ${cLvl <= 0 ? `<div style="font-size:11.5px; color:#fca5a5; margin-top:4px;"> Errichte das <strong>Kielhol-Dock &amp; Trockenwerft (Stufe 1+)</strong>, um hier eigene Schiffe abzulegen!</div>` : ''}
 </div>
 </div>

 <div class="card-box">
 <div style="display:flex; justify-content:space-between; align-items:center; gap:6px;">
 <div class="card-title"> Hafen-Taverne: Offiziersquartiere (${(h.stationedOfficers || []).length} / 8)</div>
            ${tLvl > 0 && isPhysicallyDockedHere ? `<button class="sm-btn" style="border-color:#ffd700; color:#fef08a;" onclick="openZilchModal('hideout')"> Seemanns-Knobeln</button>` : ''}
          </div>
          <div class="card-desc" style="margin:4px 0 8px;">${tLvl > 0 ? 'In deiner Hafenschenke können bis zu 8 Offiziere (Kapitäne, Baumeister, Händler) einquartiert werden:' : '<span style="color:#fca5a5;"> Errichte zuerst die <strong>Freibeuter-Schenke (Stufe 1+)</strong>, um hier bis zu 8 Offiziere zu parken!</span>'}</div>
          <div style="display:flex; gap:5px; flex-wrap:wrap; margin-bottom:8px;">
            ${(player.officers || []).filter(o => !o.assignedShipUid).map(o => `
              <button class="sm-btn" ${!isPhysicallyDockedHere || tLvl <= 0 || (h.stationedOfficers || []).length >= 8 ? 'disabled' : ''} onclick="stationOfficerAtHarbor('${o.uid}')">-> ${escapeHtml(o.name)} (${td(OFFICER_ROLES.find(r=>r.roleId===o.roleId)||o, 'title')})</button>
            `).join('') || `<span style="font-size:11px; color:#94a3b8;">Keine freien Schiffsoffiziere zum Abstellen.</span>`}
          </div>
          <div style="display:flex; flex-direction:column; gap:5px; max-height:165px; overflow-y:auto;">
            ${(h.stationedOfficers || []).map(o => `
              <div style="padding:5px 8px; background:rgba(12,7,4,0.75); border:1px solid #6e4f19; border-radius:5px; font-size:11.5px; display:flex; justify-content:space-between; align-items:center;">
                <span>${escapeHtml(o.name)} — <strong style="color:#fde047;">${td(OFFICER_ROLES.find(r=>r.roleId===o.roleId)||o, 'title')}</strong></span>
                <button class="sm-btn" ${!isPhysicallyDockedHere || (window.canHireOfficerForFlagship && !canHireOfficerForFlagship(o, false).ok) ? 'disabled' : ''} onclick="recallStationedOfficerToShip('${o.uid}')">-> ${window.canHireOfficerForFlagship && !canHireOfficerForFlagship(o, false).ok ? canHireOfficerForFlagship(o, false).reason : 'An Bord holen'}</button>
              </div>
            `).join('') || `<div style="font-size:11.5px; color:#94a3b8;">Keine Offiziere im Hafen stationiert.</div>`}
          </div>
        </div>
      </div>

      <div class="card-box">
        <div class="card-title">${moorIco} Geparkte Schiffe in dieser Werft (${(h.mooredShips || []).length} / 5)</div>
        <div class="grid-2" style="margin-top:8px;">
          ${(h.mooredShips || []).map((ms, mIdx) => `
 <div class="card-box">
 <div>
 <div class="card-title"> ${escapeHtml(ms.name)} (${ms.cannonsPerSide * 2}K)</div>
 <div class="card-desc"> ${ms.hull}/${ms.maxHull} HP • ${ms.cargoCap} Frachtraum • ${ms.crew}/${ms.maxCrew} Crew</div>
                <select id="moorCmdSel_${mIdx}" style="width:100%; background:#1c0f08; color:#ffd700; border:1px solid #c59b38; padding:4px 6px; border-radius:4px; font-size:11px; margin-bottom:7px;">
                  <option value="">— Kommandant für Kampfflotte wählen —</option>
                  ${freeCmdOffs.map(o => `<option value="${o.uid}">${escapeHtml(o.name)} (${td(OFFICER_ROLES.find(r=>r.roleId===o.roleId)||o, 'title')})</option>`).join('')}
                </select>
              </div>
              <div style="display:flex; gap:6px;">
                <button class="action-btn" style="flex:1;" ${!isPhysicallyDockedHere || (player.fleet || []).length >= MAX_ESCORT_SHIPS ? 'disabled' : ''} onclick="activateMooredShipToFleet('${ms.uid}', document.getElementById('moorCmdSel_${mIdx}').value)">
                  <span>In Kampfflotte (${1 + (player.fleet || []).length}/3)</span>
                </button>
                <button class="sm-btn" ${!isPhysicallyDockedHere ? 'disabled' : ''} onclick="swapFlagshipWithMooredShip('${ms.uid}')" title="Zum neuen Flaggschiff machen"> Als Flaggschiff</button>
 </div>
 </div>
 `).join('') || `<div style="font-size:12px; color:#94a3b8; grid-column:1/-1;">Aktuell liegen hier keine Reserve-Schiffe vor Anker. Lege oben ein Begleitschiff ab oder überführe gekaperte/gekaufte Schiffe in deine Werft!</div>`}
        </div>
      </div>
    `;
  } else if (tab === 'convoys') {
    const allCaptainsPool = [
      ...(h.stationedOfficers || []),
      ...(isPhysicallyDockedHere ? (player.officers || []).filter(o => !o.assignedShipUid) : [])
    ];
    const merchPool = allCaptainsPool.filter(o => o.roleId === 'merchant');
    const allEndpoints = [
      ...game.ownedPorts.map(op => {
        const bp = BASE_PLOTS.find(b => b.id === op.foundedPlotId);
        return { id: 'own:' + op.foundedPlotId, label: `Eigener Hafen: ${op.customBaseName || (bp ? td(bp, 'name') : 'Hafen')}` };
      }),
      ...PORTS.map(p => ({ id: p.id, label: `${p.name} (${td(FACTIONS[p.faction], 'short')})` }))
    ];
    const tradeableGoods = GOODS.filter(g => !g.isCannon);
    const cvIco = window.render1714IconTag ? render1714IconTag('convoy_frame', 18, '') : '';

    tabBody = `
      <div class="card-box" style="margin-bottom:12px;">
        <div class="card-title">${cvIco} Neuen Handelskonvoi ausrüsten (1 bis 3 vor Anker liegende Schiffe)</div>
 <div class="card-desc" style="margin:3px 0 8px; color:#e2e8f0;">
 Jedes Schiff benötigt einen eigenen <strong>Kapitäns-Offizier</strong>. Weist du dem Verband einen <strong>Händler-Offizier</strong> zu, erhält der gesamte Konvoi <strong>+18% Verkaufspreis / -12% Einkaufspreis</strong> und schaltet die <strong> Auto-Bestpreis-Route</strong> frei!
 </div>

 <div class="grid-3" style="margin-bottom:10px;">
 ${[0, 1, 2].map(slot => `
 <div style="background:rgba(14,8,5,0.78); border:1px solid #6e4f19; border-radius:6px; padding:8px;">
 <div style="font-size:11.5px; font-weight:bold; color:#f5d687; margin-bottom:5px;"> Konvoi-Schiff #${slot + 1} ${slot === 0 ? '(Pflicht)' : '(Optional)'}</div>
              <select id="cvShipSel_${slot}" style="width:100%; background:#1c0f08; color:#fff; border:1px solid #8b6914; padding:4px; border-radius:4px; font-size:11px; margin-bottom:5px;">
                <option value="">— Kein Schiff —</option>
                ${(h.mooredShips || []).map(ms => `<option value="${ms.uid}">${escapeHtml(ms.name)} (${ms.cargoCap} • ${ms.cannonsPerSide * 2}K)</option>`).join('')}
              </select>
              <select id="cvCapSel_${slot}" style="width:100%; background:#1c0f08; color:#ffd700; border:1px solid #c59b38; padding:4px; border-radius:4px; font-size:11px;">
                <option value="">— Kapitän wählen —</option>
                ${allCaptainsPool.map(o => `<option value="${o.uid}">${escapeHtml(o.name)} (${td(OFFICER_ROLES.find(r=>r.roleId===o.roleId)||o, 'title')})</option>`).join('')}
              </select>
            </div>
          `).join('')}
 </div>

 <div class="grid-2" style="margin-bottom:10px;">
 <div>
 <label style="font-size:11px; color:#cbd5e1;"> Händler-Offizier für Preisbonus (+18%) &amp; Auto-Bestpreis:</label>
 <select id="cvMerchSel" style="width:100%; margin-top:3px; background:#1c0f08; color:#6ee7b7; border:1px solid #2f7a67; padding:5px; border-radius:4px; font-size:11.5px;">
 <option value="">— Kein zusätzlicher Händler (oder Händler führt bereits Schiff) —</option>
 ${merchPool.map(o => `<option value="${o.uid}"> ${escapeHtml(o.name)} (+18% Konvoi-Preisbonus!)</option>`).join('')}
 </select>
 </div>
 <div>
 <label style="font-size:11px; color:#cbd5e1;"> Routen-Modus &amp; Konvoi-Name:</label>
 <div style="display:flex; gap:6px; margin-top:3px;">
 <select id="cvRouteMode" style="flex:1; background:#1c0f08; color:#fde047; border:1px solid #c59b38; padding:5px; border-radius:4px; font-size:11.5px;">
 <option value="manual"> Fester Fahrplan (Hafen A -> Hafen B)</option>
 <option value="auto_best"> Auto-Bestpreis-Karibik (Benötigt Händler!)</option>
 </select>
 <input id="cvNameInput" type="text" placeholder="Name des Konvois" value="Handelsflotte #${(game.tradeConvoys || []).length + 1}" style="flex:1; background:#140a05; color:#fff; border:1px solid #8b6914; padding:5px 7px; border-radius:4px; font-size:11.5px;">
            </div>
          </div>
        </div>

        <div class="grid-2" style="margin-bottom:10px;">
          <div style="display:flex; gap:6px;">
            <div style="flex:1;">
              <label style="font-size:11px; color:#cbd5e1;">Ladehafen (Start):</label>
              <select id="cvSrcPort" style="width:100%; margin-top:2px; background:#1c0f08; color:#fff; border:1px solid #8b6914; padding:4px; border-radius:4px; font-size:11px;">
                ${allEndpoints.map(ep => `<option value="${ep.id}" ${ep.id === 'own:' + h.foundedPlotId ? 'selected' : ''}>${escapeHtml(ep.label)}</option>`).join('')}
              </select>
            </div>
            <div style="flex:1;">
              <label style="font-size:11px; color:#cbd5e1;">Hin-Ware laden:</label>
              <select id="cvGoodOut" style="width:100%; margin-top:2px; background:#1c0f08; color:#fde047; border:1px solid #8b6914; padding:4px; border-radius:4px; font-size:11px;">
                ${tradeableGoods.map(g => `<option value="${g.id}">${g.icon} ${td(g, 'name')}</option>`).join('')}
              </select>
            </div>
          </div>
          <div style="display:flex; gap:6px;">
            <div style="flex:1;">
              <label style="font-size:11px; color:#cbd5e1;">Ziel-/Verkaufshafen:</label>
              <select id="cvDstPort" style="width:100%; margin-top:2px; background:#1c0f08; color:#fff; border:1px solid #8b6914; padding:4px; border-radius:4px; font-size:11px;">
                ${allEndpoints.filter(ep => ep.id !== 'own:' + h.foundedPlotId).map(ep => `<option value="${ep.id}">${escapeHtml(ep.label)}</option>`).join('')}
              </select>
            </div>
            <div style="flex:1;">
              <label style="font-size:11px; color:#cbd5e1;">Rück-Ware (Optional):</label>
              <select id="cvGoodBack" style="width:100%; margin-top:2px; background:#1c0f08; color:#a7f3d0; border:1px solid #8b6914; padding:4px; border-radius:4px; font-size:11px;">
                <option value="">— Leer zurücksegeln —</option>
                ${tradeableGoods.map(g => `<option value="${g.id}">${g.icon} ${td(g, 'name')}</option>`).join('')}
              </select>
            </div>
          </div>
        </div>

        <button class="primary-btn" style="width:100%;" ${(h.mooredShips || []).length === 0 ? 'disabled' : ''} onclick="createPlayerTradeConvoyFromDOM()">
 Handelskonvoi in Dienst stellen &amp; auslaufen lassen!
 </button>
 </div>

 <div class="card-box">
 <div class="card-title">${routeIco} Aktive eigene Handelskonvois auf See (${(game.tradeConvoys || []).length})</div>
        <div style="display:flex; flex-direction:column; gap:8px; margin-top:8px;">
          ${(game.tradeConvoys || []).map(cv => {
            const hasM = convoyHasMerchantOfficer(cv);
            const cargoTxt = Object.entries(cv.cargo || {}).filter(([,q]) => q > 0).map(([gid, q]) => {
              const g = GOODS.find(x => x.id === gid);
              return `${g ? g.icon : ''} ${q}`;
            }).join(', ') || 'Leer';
            return `
 <div style="padding:9px 12px; background:rgba(14,8,5,0.82); border:1px solid #c59b38; border-radius:6px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
 <div>
 <div style="font-size:13px; font-weight:bold; color:#fde047;">
 ${escapeHtml(cv.name)} (${cv.ships.length} Schiff${cv.ships.length > 1 ? 'e' : ''})
                    ${hasM ? '<span class="badge" style="background:#065f46;color:#a7f3d0;margin-left:6px;"> +18% Händler</span>' : ''}
                    <span class="badge badge-norm" style="margin-left:4px;">${cv.mode === 'auto_best' ? 'Auto-Bestpreis' : 'Feste Route'}</span>
 </div>
 <div style="font-size:11.5px; color:#cbd5e1; margin-top:3px;">
 ${escapeHtml(cv.lastStatusText || 'Auf See')} &nbsp;|&nbsp; Fracht: <strong>${cargoTxt}</strong> &nbsp;|&nbsp; Gewinn: <strong style="color:#4ade80;">+${cv.totalProfitGold || 0} </strong> (${cv.tripsCompleted || 0} Fahrten)
                  </div>
                </div>
                <button class="sm-btn" style="border-color:#f59e0b; color:#fde047;" onclick="recallAndDisbandTradeConvoy('${cv.id}')"> Konvoi heimholen &amp; auflösen</button>
 </div>
 `;
          }).join('') || `<div style="font-size:12px; color:#94a3b8;">Noch keine Handelskonvois auf See. Lege in deiner Werft 1–3 Schiffe vor Anker und teile ihnen oben Kapitäne zu!</div>`}
        </div>
      </div>
    `;
  }

  document.getElementById('hideoutBody').innerHTML = headerHtml + tabBody;
};

window.ensureTitlesAndStatsState = function() {
  if (!window.game) return;
  game.unlockedTitles = game.unlockedTitles || {};
  game.stats = game.stats || {
    tradeVolumeGold: 0, shipsBoarded: 0, shipsSunk: 0,
    portsConquered: 0, silverFleetDefeated: 0,
    landPortEntries: 0, inlandWondersFound: 0
  };
  if (game.captain && game.captain.activeTitle === undefined) game.captain.activeTitle = null;
};

window.getCaptainDisplayNameWithTitle = function() {
  if (!window.game || !game.captain) return 'Kapitän';
  const baseName = game.captain.name || 'Kapitän';
  const tid = game.captain.activeTitle;
  if (!tid || typeof ACHIEVEMENT_TITLES === 'undefined') return baseName;
  const tDef = ACHIEVEMENT_TITLES.find(t => t.id === tid);
  if (!tDef) return baseName;
  const lbl = tr(tDef.title_de, tDef.title_en);
  if (tDef.pos === 'prefix') {
    const stripped = baseName.replace(/^(Kapitänin|Kapitän|Captain)\s+/i, '');
    return `${lbl} ${stripped}`;
  }
  return `${baseName}, ${lbl}`;
};

window.equipCaptainTitle = function(titleId) {
  ensureTitlesAndStatsState();
  if (titleId && !game.unlockedTitles[titleId]) return;
  game.captain.activeTitle = (game.captain.activeTitle === titleId) ? null : (titleId || null);
  recalcPlayerDerivedStats();
  SoundFX.play('coin');
  updateHUD();
  if (document.getElementById('logbookOverlay').classList.contains('active')) renderLogbookModal();
  if (document.getElementById('captainOverlay').classList.contains('active')) renderCaptainModal();
};

window.checkAndUnlockTitles = function() {
  if (!window.game || game.isSandboxMode || game.wololoEnabled || typeof ACHIEVEMENT_TITLES === 'undefined') return;
  ensureTitlesAndStatsState();
  const st = game.stats;
  const foundWonders = Object.keys((game.discoveries && game.discoveries.found) || {}).length;
  const lootedTreasures = (typeof EXPLORATION_SITES !== 'undefined') ? EXPLORATION_SITES.filter(s => s.looted).length : 0;

  let mapPct = 0;
  if (typeof fowGrid !== 'undefined' && fowGrid.length > 0) {
    let rev = 0;
    for (let i = 0; i < fowGrid.length; i++) if (fowGrid[i] > 0) rev++;
    mapPct = (rev / fowGrid.length) * 100;
  }

  const conditions = {
    title_pepper_sack:         (st.tradeVolumeGold || 0) >= 5000,
    title_merchant_prince:     (st.tradeVolumeGold || 0) >= 25000,
    title_jungle_smuggler:     (st.landPortEntries || 0) >= 3,
    title_deck_stormer:        (st.shipsBoarded || 0) >= 5,
    title_boarding_scourge:    (st.shipsBoarded || 0) + (st.portsConquered || 0) >= 15,
    title_silver_bane:         (st.silverFleetDefeated || 0) >= 1,
    title_brethren_lord:       (game.reputation || 0) <= -65 && ((st.shipsBoarded || 0) + (st.shipsSunk || 0)) >= 12,
    title_city_conqueror:      (st.portsConquered || 0) >= 2,
    title_crown_spain:         ((game.rankPts && game.rankPts.spain) || 0) >= 210,
    title_crown_england:       ((game.rankPts && game.rankPts.england) || 0) >= 210,
    title_crown_france:        ((game.rankPts && game.rankPts.france) || 0) >= 210,
    title_crown_netherlands:   ((game.rankPts && game.rankPts.netherlands) || 0) >= 210,
    title_crown_denmark:       ((game.rankPts && game.rankPts.denmark) || 0) >= 210,
    title_pathfinder:          foundWonders >= 8,
    title_master_cartographer: foundWonders >= 20 && mapPct >= 65,
    title_eldorado_seeker:     lootedTreasures >= 5,
    title_jungle_walker:       (st.inlandWondersFound || 0) >= 5
  };

  for (const tDef of ACHIEVEMENT_TITLES) {
    if (!game.unlockedTitles[tDef.id] && conditions[tDef.id]) {
      game.unlockedTitles[tDef.id] = true;
      if (!game.captain.activeTitle) {
        game.captain.activeTitle = tDef.id;
        recalcPlayerDerivedStats();
      }
      SoundFX.play('coin');
      logEvent(`NEUER EHRENTITEL FREIGESCHALTET: „${tr(tDef.title_de, tDef.title_en)}“ (${tDef.bonus_de})! Wählbar im Logbuch [L] oder Kapitänsmenü [K].`);
    }
  }
};

window.toggleLogbookModal = function() {
  if (!window.game) return;
  const ov = document.getElementById('logbookOverlay');
  if (!ov) return;
  ov.classList.toggle('active');
  if (window.syncSingleplayerPauseState) syncSingleplayerPauseState();
  if (ov.classList.contains('active')) renderLogbookModal();
};

window.switchLogbookTab = function(tab) { currentLogbookTab = tab; renderLogbookModal(); };

window.renderLogbookModal = function() {
  const body = document.getElementById('logbookBody');
  if (!body || !window.game) return;
  if (window.applySceneBackgroundToModal) applySceneBackgroundToModal('logbookOverlay', 'gov_pirates');
  const repScore = game.reputation || 0;
  const repTier = getPlayerReputationTier(repScore);
  const wages = getDailyWageBreakdown();
  const hasMerchant = hasOfficerRole('merchant');

  let contentHtml = '';
  if (currentLogbookTab === 'chronicle') {
    const entries = game.logbook || [];
    const ms = game.activeMission;
    contentHtml = `
      ${ms ? `
 <div class="card-box" style="margin-bottom:12px; background:#1c1608; border-color:#ffd700; flex-direction:row; align-items:center; gap:10px;">
 <div style="flex:1;"><div class="card-title"> ${escapeHtml(ms.title)}</div><div class="card-desc" style="color:#e2e8f0; margin:0;">${escapeHtml(ms.desc)} — +${ms.rewardGold} </div></div>
 <button class="action-btn danger" onclick="abandonActiveMission()">${t('abandonMissionBtn')}</button>
        </div>
      ` : ''}
      ${game.activePassenger ? `<div class="card-box" style="margin-bottom:12px; border-color:#38bdf8;"><div class="card-title"> Passagier an Bord: ${escapeHtml(game.activePassenger.name)} -> ${game.activePassenger.destPortName} (+${game.activePassenger.baseFare} )</div></div>` : ''}
      <div class="card-box" style="max-height:360px; overflow-y:auto; background:#081018;">
        ${entries.length === 0 ? `<div style="color:#94a3b8;">—</div>` : entries.map(e => `
          <div style="padding:6px 4px; border-bottom:1px solid #1e293b; font-size:12px;">
            <span style="color:#fde047; font-weight:bold;">[Tag ${e.day} • ${e.clock}]</span>
            <span style="color:#f1f5f9; margin-left:6px;">${escapeHtml(e.text)}</span>
          </div>`).join('')}
      </div>
    `;
  } else if (currentLogbookTab === 'titles') {
    if (window.checkAndUnlockTitles) checkAndUnlockTitles();
    const unlockedMap = game.unlockedTitles || {};
    const unlockedCount = Object.keys(unlockedMap).length;
    const activeId = game.captain && game.captain.activeTitle;
    const st = game.stats || {};
    contentHtml = `
 <div class="card-box" style="margin-bottom:12px; background:#141109; border-color:#ffd700;">
 <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
 <div>
 <div class="card-title" style="color:#ffd700; font-size:15px;"> Aktuell geführter Name: <span style="color:#fef08a;">${escapeHtml(getCaptainDisplayNameWithTitle())}</span></div>
            <div class="card-desc" style="margin:4px 0 0; color:#cbd5e1;">
              ${(game.isSandboxMode || game.wololoEnabled) ? '<span style="color:#fbbf24; font-weight:bold;"> Sandbox-Modus aktiv (Titel-Freischaltung pausiert)</span> &nbsp;|&nbsp; ' : ''}Freigeschaltete Titel: <strong style="color:#4ade80;">${unlockedCount} / ${ACHIEVEMENT_TITLES.length}</strong> &nbsp;|&nbsp;
              Handelsumsatz: <strong>${st.tradeVolumeGold || 0} </strong> • Entersiege: <strong>${st.shipsBoarded || 0}</strong> • Inland-Funde: <strong>${st.inlandWondersFound || 0}</strong>
            </div>
          </div>
          ${activeId ? `<button class="sm-btn" onclick="equipCaptainTitle(null)">Titel ablegen</button>` : ''}
        </div>
      </div>
      <div class="grid-2" style="max-height:390px; overflow-y:auto; padding-right:4px;">
        ${ACHIEVEMENT_TITLES.map(tdObj => {
          const isUnl = !!unlockedMap[tdObj.id];
          const isAct = activeId === tdObj.id;
          return `
            <div class="card-box" style="border-color:${isAct ? '#2ecc71' : (isUnl ? '#d4af37' : '#334155')}; opacity:${isUnl ? '1' : '0.64'};">
              <div>
                <div class="card-title" style="color:${isAct ? '#4ade80' : '#ffd700'};">${tdObj.icon} ${escapeHtml(tr(tdObj.title_de, tdObj.title_en))}</div>
                <div class="card-desc" style="margin:4px 0;">
                  <span style="color:#94a3b8;">Bedingung:</span> ${escapeHtml(tdObj.req_de)}<br>
                  <strong style="color:#a7f3d0;">Bonus: ${escapeHtml(tdObj.bonus_de)}</strong>
                </div>
              </div>
              <button class="action-btn" ${!isUnl ? 'disabled' : ''} onclick="equipCaptainTitle('${tdObj.id}')">
                <span>${isAct ? 'Geführter Titel (Ablegen)' : (isUnl ? 'Titel führen' : 'Noch gesperrt')}</span>
              </button>
            </div>
          `;
        }).join('')}
      </div>
    `;
  } else if (currentLogbookTab === 'stats') {
    const st = game.stats || {};
    const shots = st.cannonballsFired || 0;
    const hits = st.cannonHits || 0;
    const hitPct = shots > 0 ? Math.min(100, Math.round((hits / shots) * 100)) : 0;
    const wondersFound = Object.keys((game.discoveries && game.discoveries.found) || {}).length;
    const sitesLooted = (typeof EXPLORATION_SITES !== 'undefined') ? EXPLORATION_SITES.filter(s => s.looted).length : 0;
    const statIco = window.render1714IconTag ? render1714IconTag('battle_stats', 22, '') : '';
    const salIco  = window.render1714IconTag ? render1714IconTag('salute_cannon', 20, '') : '';
    const buoyIco = window.render1714IconTag ? render1714IconTag('shoal_buoy', 20, '') : '';

    contentHtml = `
      <div class="card-box" style="margin-bottom:12px;">
        <div class="card-title" style="font-size:15.5px;">${statIco} Kapitäns- &amp; Gefechts-Statistik (Anno 1714)</div>
 <div class="card-desc" style="margin:4px 0 0; color:#cbd5e1;">Vollständige Aufzeichnung deiner Kaperfahrten, Breitseiten, Entdeckungen und Handelsgeschäfte.</div>
 </div>
 <div class="grid-3" style="margin-bottom:12px;">
 <div class="card-box">
 <div class="card-title"> Artillerie &amp; Seegefecht</div>
 <div class="card-desc" style="color:#e2e8f0; line-height:1.75; margin-top:6px;">
 Kugeln abgefeuert: <strong style="color:#fde047;">${shots}</strong><br>
            Wirkungstreffer: <strong style="color:#4ade80;">${hits}</strong> (${hitPct}%)<br>
            Schiffe versenkt: <strong style="color:#f87171;">${st.shipsSunk || 0}</strong><br>
            Schiffe geentert: <strong style="color:#fbbf24;">${st.shipsBoarded || 0}</strong><br>
            Silberflotten bezwungen: <strong style="color:#38bdf8;">${st.silverFleetDefeated || 0}</strong>
 </div>
 </div>
 <div class="card-box">
 <div class="card-title"> Seefahrt &amp; Eroberung</div>
 <div class="card-desc" style="color:#e2e8f0; line-height:1.75; margin-top:6px;">
 Gesegelte Distanz: <strong style="color:#7dd3fc;">${(st.distanceSailedNm || 0).toFixed(1)} sm</strong><br>
            Städte / Forts erstürmt: <strong style="color:#f87171;">${st.portsConquered || 0}</strong><br>
            Heimliche Landgänge: <strong style="color:#a7f3d0;">${st.landPortEntries || 0}</strong><br>
            ${salIco} Salutschüsse: <strong style="color:#fde047;">${st.salutesFired || 0}</strong><br>
            ${buoyIco} Riff-Grundberührungen: <strong style="color:#fca5a5;">${st.reefHits || 0}</strong>
 </div>
 </div>
 <div class="card-box">
 <div class="card-title"> Reichtum &amp; Entdeckung</div>
 <div class="card-desc" style="color:#e2e8f0; line-height:1.75; margin-top:6px;">
 Handelsumsatz: <strong style="color:#ffd700;">${st.tradeVolumeGold || 0} </strong><br>
 Aktuelle Bordkasse: <strong style="color:#ffd700;">${game.gold || 0} </strong><br>
 Schatzgewölbe (Basis): <strong style="color:#fde047;">${(game.hideout && game.hideout.bankGold) || 0} </strong><br>
 Weltwunder entdeckt: <strong style="color:#4ade80;">${wondersFound} / ${DISCOVERY_WONDERS.length}</strong><br>
            Schätze geborgen: <strong style="color:#4ade80;">${sitesLooted} / ${EXPLORATION_SITES.length}</strong>
          </div>
        </div>
      </div>
    `;
  } else if (currentLogbookTab === 'empire') {
    ensureHideoutStructure();
    const ownedList = game.ownedPorts || [];
    const convoysList = game.tradeConvoys || [];
    const totalVaultGold = ownedList.reduce((s, op) => s + Math.floor(op.bankGold || 0), 0);
    const conqueredCount = Object.keys(game.conqueredPorts || {}).filter(k => game.conqueredPorts[k]).length;

    contentHtml = `
 <div class="card-box" style="margin-bottom:12px; background:#120d08; border-color:#ffd700;">
 <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
 <div>
 <div class="card-title" style="color:#ffd700; font-size:15.5px;"> Dein Karibik-Imperium &amp; Handelsnetzwerk</div>
 <div class="card-desc" style="color:#cbd5e1; margin:3px 0 0;">
 Eigene Kolonien: <strong style="color:#4ade80;">${ownedList.length}</strong> &nbsp;|&nbsp;
              Kontor-Schatzkammern: <strong style="color:#ffd700;">${totalVaultGold} </strong> &nbsp;|&nbsp;
 Aktive Konvois: <strong style="color:#38bdf8;">${convoysList.length}</strong> &nbsp;|&nbsp;
              Tribut-Städte: <strong style="color:#fbbf24;">${conqueredCount} (+${wages.tributeIncome} /Tag)</strong>
 </div>
 </div>
 <div style="font-size:12px; color:#fca5a5;"> Kolonie-Unterhalt: <strong>-${wages.hideoutUpkeep} /Tag</strong></div>
 </div>
 </div>

 <div class="card-box" style="margin-bottom:12px;">
 <div class="card-title"> Gegründete Häfen &amp; Stützpunkte (${ownedList.length})</div>
        ${ownedList.length === 0 ? `
          <div class="card-desc" style="margin-top:6px; color:#94a3b8;">Noch kein eigener Hafen gegründet. Heuere einen <strong>Baumeister-Offizier</strong> an und laufe einen goldenen Küsten-Bauplatz [F] an!</div>
        ` : `
          <div class="grid-2" style="margin-top:8px;">
            ${ownedList.map(op => {
              const bp = BASE_PLOTS.find(b => b.id === op.foundedPlotId);
              const hName = op.customBaseName || (bp ? td(bp, 'name') : 'Eigener Hafen');
              const maxV = 80 + getHideoutBuildingLevel('warehouse', op) * 75;
              const curV = Math.ceil(Object.values(op.storedCargo || {}).reduce((a, b) => a + (b || 0), 0));
              const fishStock = Math.floor((op.storedCargo && op.storedCargo.food) || 0);
              const fLvl = getHideoutBuildingLevel('coastal_fort', op);
              const bBadges = HIDEOUT_BUILDINGS.map(bd => {
                const lv = getHideoutBuildingLevel(bd.id, op);
                return lv > 0 ? `<span style="background:#1e293b; border:1px solid #475569; padding:1px 6px; border-radius:4px; font-size:11px;">${escapeHtml(td(bd, 'name').split(' ')[0])} Lv.${lv}</span>` : '';
              }).filter(Boolean).join(' ');
              return `
                <div class="card-box" style="background:#0a121b; border-color:${(game.crownSiegeExpedition && game.crownSiegeExpedition.targetPlotId === op.foundedPlotId) ? '#ef4444' : '#c59b38'};">
 <div style="display:flex; justify-content:space-between; align-items:center; gap:6px;">
 <div class="card-title" style="color:#fde68a;"> ${escapeHtml(hName)}</div>
                    <button class="sm-btn" onclick="promptRenameOwnedHarbor('${op.foundedPlotId}')"> Name</button>
 </div>
 ${(game.crownSiegeExpedition && game.crownSiegeExpedition.targetPlotId === op.foundedPlotId) ? (() => {
                    const ce = game.crownSiegeExpedition;
                    const facNm = td(FACTIONS[ce.faction] || FACTIONS.spain, 'short');
                    const hrs = Math.max(1, Math.ceil(((ce.ticksLeft || 0) / TICKS_PER_GAME_DAY) * 24));
                    return `<div style="margin:4px 0; padding:4px 8px; background:#450a0a; border:1px solid #ef4444; border-radius:5px; color:#fecaca; font-size:11.5px; font-weight:bold;">${ce.phase === 'active' ? t('expedition.empireActiveBadge', { left: ce.shipsAlive || ce.shipCount }) : t('expedition.empireWarnBadge', { faction: facNm, hours: hrs })}</div>`;
                  })() : ''}
 <div class="card-desc" style="margin:4px 0; color:#e2e8f0;">
 Kontor-Gold: <strong style="color:#ffd700;">${Math.floor(op.bankGold || 0)} </strong> • Lager: <strong>${curV}/${maxV}</strong> • Proviant: <strong>${fishStock}</strong><br>
 Küstenfort: <strong>${fLvl > 0 ? `${Math.ceil(op.fortHp || 0)}/${op.maxFortHp || 0} HP (Lv.${fLvl})` : 'Kein Fort'}</strong> • Reserve-Schiffe: <strong>${(op.mooredShips || []).length}/5</strong>
                  </div>
                  <div style="display:flex; gap:4px; flex-wrap:wrap;">${bBadges || '<span style="font-size:11px; color:#94a3b8;">Grundlager</span>'}</div>
                </div>
              `;
            }).join('')}
          </div>
        `}
 </div>

 <div class="card-box" style="max-height:250px; overflow-y:auto;">
 <div class="card-title"> Laufende eigene Handelskonvois &amp; Geleitschutz (${convoysList.length})</div>
        ${convoysList.length === 0 ? `
          <div class="card-desc" style="margin-top:6px; color:#94a3b8;">Keine aktiven Handelskonvois auf See. Rüste in einem eigenen Hafen (Reiter „Handelsrouten“) vor Anker liegende Schiffe aus!</div>
        ` : `
          <table class="trade-table" style="margin-top:8px;">
            <thead><tr><th>Konvoi</th><th>Schiffe &amp; Schutz</th><th>Aktueller Kurs / Status</th><th>Fracht</th><th>Bilanz</th></tr></thead>
            <tbody>
              ${convoysList.map(cv => {
                const guns = (cv.ships || []).reduce((s, sh) => s + ((sh.cannonsPerSide || 2) * 2), 0);
                const safeBadge = guns >= 16
                  ? `<span style="color:#4ade80; font-weight:bold;"> Stark (${guns}K)</span>`
                  : (guns >= 10 ? `<span style="color:#fde047;"> Solide (${guns}K)</span>` : `<span style="color:#f87171; font-weight:bold;"> Gefährdet (${guns}K)</span>`);
                const cSum = Math.ceil(Object.values(cv.cargo || {}).reduce((a, b) => a + Math.max(0, b || 0), 0));
                const cCap = (cv.ships || []).reduce((s, sh) => s + (sh.cargoCap || 55), 0);
                const prof = Math.round(cv.totalProfitGold || 0);
                return `
                  <tr>
                    <td><strong>${escapeHtml(cv.name)}</strong><br><span style="font-size:10.5px; color:#94a3b8;">${cv.mode === 'auto_best' ? 'Auto-Bestpreis' : 'Feste Route'}</span></td>
                    <td>${(cv.ships || []).length}× Schiff<br>${safeBadge}</td>
                    <td style="font-size:11.5px; color:#cbd5e1;">${escapeHtml(cv.lastStatusText || 'Auf See')}<br><span style="font-size:10px; color:#94a3b8;"> ${cv.raidsRepelled || 0} abgewehrt • ${cv.raidsSuffered || 0} geplündert</span></td>
 <td> ${cSum} / ${cCap}</td>
                    <td style="color:${prof >= 0 ? '#4ade80' : '#f87171'}; font-weight:bold;">${prof >= 0 ? '+' : ''}${prof} <br><span style="font-size:10px; color:#94a3b8;">${cv.tripsCompleted || 0} Fahrten</span></td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        `}
      </div>
    `;
  } else if (currentLogbookTab === 'guild_log') {
    contentHtml = window.buildUnifiedGuildAndTreasureHTML ? buildUnifiedGuildAndTreasureHTML(false) : '';
  } else if (currentLogbookTab === 'reputation') {
    contentHtml = `
      <div class="card-box" style="background:#091119; border-color:${repTier.color}; margin-bottom:12px;">
        <div class="card-title" style="font-size:16px; color:${repTier.color};"> ${repScore} / 100 — ${repTier.label}</div>
 </div>
 <div class="card-box" style="background:#091119;">
 <div class="card-title"> Tägliche Bilanz</div>
 <div class="card-desc" style="font-size:12.5px; margin-top:6px;">
 Heuer: -${wages.crewWage} | Sold: -${wages.officerSalary} | Kolonie: -${wages.hideoutUpkeep} | Tribut: <strong style="color:#2ecc71;">+${wages.tributeIncome} </strong>
 </div>
 </div>
 `;
  } else {
    const visited = (game.visitedPortsLog && Object.keys(game.visitedPortsLog)) || [];
    contentHtml = `
      <div class="card-box" style="max-height:420px; overflow-y:auto; background:#081018;">
        ${visited.length === 0 ? `<div style="color:#94a3b8;">—</div>` : `<table class="trade-table"><thead><tr><th>Hafen</th><th>Fraktion</th><th>Export / Import</th></tr></thead><tbody>
          ${visited.map(pid => {
            const p = PORTS.find(x => x.id === pid);
            const info = game.visitedPortsLog[pid];
            if (!p) return '';
            return `<tr><td><strong>${p.name}</strong></td><td style="color:${FACTIONS[p.faction].color};">${td(FACTIONS[p.faction], 'short')}</td><td style="font-size:11.5px;">${info.knownTrade || hasMerchant ? `<span style="color:#2ecc71;">${escapeHtml(info.exportsText)}</span> | <span style="color:#ffd700;">${escapeHtml(info.importsText)}</span>` : '—'}</td></tr>`;
          }).join('')}
        </tbody></table>`}
      </div>
    `;
  }

  body.innerHTML = `
    <div class="tabs-bar">
      <button class="tab-btn ${currentLogbookTab === 'chronicle' ? 'active' : ''}" onclick="switchLogbookTab('chronicle')">${t('logbook.tabChronicle')}</button>
      <button class="tab-btn ${currentLogbookTab === 'empire' ? 'active' : ''}" onclick="switchLogbookTab('empire')">${t('logbook.tabEmpire', { ports: (game.ownedPorts || []).length, convoys: (game.tradeConvoys || []).length })}</button>
      <button class="tab-btn ${currentLogbookTab === 'titles' ? 'active' : ''}" onclick="switchLogbookTab('titles')">${t('logbook.tabTitles', { unlocked: Object.keys(game.unlockedTitles || {}).length, total: ACHIEVEMENT_TITLES.length })}</button>
      <button class="tab-btn ${currentLogbookTab === 'guild_log' ? 'active' : ''}" onclick="switchLogbookTab('guild_log')">${t('logbook.tabGuild')}</button>
      <button class="tab-btn ${currentLogbookTab === 'stats' ? 'active' : ''}" onclick="switchLogbookTab('stats')">${t('logbook.tabStats')}</button>
      <button class="tab-btn ${currentLogbookTab === 'reputation' ? 'active' : ''}" onclick="switchLogbookTab('reputation')">${t('logbook.tabRep')}</button>
      <button class="tab-btn ${currentLogbookTab === 'trade' ? 'active' : ''}" onclick="switchLogbookTab('trade')">${t('logbook.tabTrade')}</button>
    </div>
    ${contentHtml}
  `;
};

// ============================================================================
// GEISTERPIRATEN-ENKLAVE (Mit Point-&-Click-Hafenpanorama Tag & Nacht!)
// ============================================================================
window.openEnclaveModal = function() {
  if (!window.game || game.worldMode !== 'mythology' || !window.nearGhostEnclave) return;
  const repTier = getPlayerReputationTier(game.reputation || 0);
  const isGhostCap = !!(game.captain && game.captain.isGhostCaptain);
  if (!repTier.canEnterEnclave && !isGhostCap) {
    SoundFX.play('ghost_cannon');
    logEvent('ABGEWIESEN! Benötigt Ruf ≤ -85 oder Geist-Kapitän!');
    return;
  }
  window.wololoModalOpen = false;
  currentEnclaveTab = 'overview';
  document.getElementById('enclaveOverlay').classList.add('active');
  if (window.syncSingleplayerPauseState) syncSingleplayerPauseState();
  renderEnclaveModal();
};

window.closeEnclaveModal = function() {
  window.wololoModalOpen = false;
  const titleEl = document.getElementById('enclaveTitle');
  if (titleEl) { titleEl.style.color = '#34d399'; titleEl.textContent = 'Geisterpiraten-Enklave'; }
  const card = document.querySelector('#enclaveOverlay .modal-card');
  if (card) card.classList.remove('harbor-overview-mode');
  document.getElementById('enclaveOverlay').classList.remove('active');
  if (window.syncSingleplayerPauseState) syncSingleplayerPauseState();
  renderOfficerHudBar();
  updateHUD();
};

window.switchEnclaveTab = function(tab) {
  currentEnclaveTab = tab;
  SoundFX.play('card');
  renderEnclaveModal();
};

window.buyEnclaveGhostShip = function(clsKey) {
  const fStats = getFactionShipStats(clsKey, 'pirates');
  const oldVal = window.calcCurrentFlagshipTradeInValue ? calcCurrentFlagshipTradeInValue() : Math.round((player.baseMaxHull * 0.25) + (player.cannonsPerSide * 38));
  const netCost = Math.max(0, fStats.price - oldVal);
  if (game.gold < netCost) return;
  const curCabinCnt = window.getFlagshipCabinOfficers ? getFlagshipCabinOfficers().length : player.officers.length;
  if (curCabinCnt > 4 && window.ensureFlagshipOfficersFitTargetCabins) {
    const fitRes = ensureFlagshipOfficersFitTargetCabins(4, null, true);
    if (!fitRes.ok) {
      SoundFX.play('hit');
      logEvent(`Dein aktuelles Schiff hat ${curCabinCnt} aktive Offiziere an Bord, das neue Geisterschiff startet aber mit 4 Kajüten! Quartiere zuerst ${curCabinCnt - 4} Offizier(e) im eigenen Hafen ein oder entlasse sie.`);
      return;
    }
  }

  game.gold -= netCost;
  const keptGhostHull = (player.upgrades && player.upgrades.ghost_hull) || 0;
  const keptGhostSails = (player.upgrades && player.upgrades.ghost_sails) || 0;

  player.shipName = fStats.name; player.clsKey = clsKey; player.shipFaction = 'pirates';
  player.isGhostShip = true; player.hasGhostVisual = true; player.ghostAbility = fStats.ghostAbility;
  player.hullSpaceShift = 0;
  player.extraOfficerCabins = 0;
  player.length = fStats.length; player.width = fStats.width; player.cannonsPerSide = fStats.cannonsPerSide;
  player.portCannons = initCannonsArray(fStats.cannonsPerSide); player.stbdCannons = initCannonsArray(fStats.cannonsPerSide);
  player.portCannonDamage = initCannonsArray(fStats.cannonsPerSide); player.stbdCannonDamage = initCannonsArray(fStats.cannonsPerSide);
  player.baseMaxSpeed = Math.round((fStats.baseSpeed + keptGhostSails * 0.08) * 100) / 100;
  player.baseTurnRate = fStats.turnRate; player.reloadMax = fStats.reload; player.baseDamage = fStats.dmg;
  player.baseMaxHull = fStats.hull + keptGhostHull * 140;
  player.maxSail = fStats.sail + keptGhostSails * 65; player.sail = player.maxSail;
  player.baseMaxCrew = fStats.crew; player.baseCargoCap = fStats.cargoCap;
  player.upgrades = { cannons: 0, reload: 0, damage: 0, sails: 0, hull: 0, cargo: 0, ghost_hull: keptGhostHull, ghost_sails: keptGhostSails };

  const missing = Math.max(0, (fStats.cannonsPerSide * 2) - getPlayerEquippedCannonStats().equippedCount);
  if (missing > 0) player.cargo.cannon_ghost_18 = (player.cargo.cannon_ghost_18 || 0) + missing;

  recalcPlayerDerivedStats(); player.hull = player.maxHull;
  rebuildCannonPips(); SoundFX.play('ghost_cannon');
  updateHUD(); renderEnclaveModal();
};

window.buyEnclaveGhostUpgrade = function(upId) {
  const def = GHOST_ENCLAVE_UPGRADES.find(u => u.id === upId);
  if (!def) return;
  player.upgrades = player.upgrades || {};
  const lvl = player.upgrades[upId] || 0;
  const cost = Math.round(def.baseCost * Math.pow(def.costMult, lvl));
  if (lvl >= def.max || game.gold < cost) return;
  game.gold -= cost;
  player.upgrades[upId] = lvl + 1;
  player.hasGhostVisual = true;
  if (upId === 'ghost_hull') { player.baseMaxHull += 140; recalcPlayerDerivedStats(); player.hull = player.maxHull; }
  else if (upId === 'ghost_sails') { player.maxSail += 65; player.sail = player.maxSail; player.baseMaxSpeed = Math.round((player.baseMaxSpeed + 0.08) * 100) / 100; }
  SoundFX.play('ghost_cannon');
  updateHUD(); renderEnclaveModal();
};

window.buyEnclaveGhostLantern = function(cost) {
  if (game.gold < cost) return;
  game.gold -= cost;
  player.specialEquipment = 'ghost_lantern';
  player.ownedSpecialEquipment = player.ownedSpecialEquipment || [];
  if (!player.ownedSpecialEquipment.includes('ghost_lantern')) player.ownedSpecialEquipment.push('ghost_lantern');
  player.specialEquipCooldown = 0;
  recalcPlayerDerivedStats();
  SoundFX.play('ghost_cannon');
  updateHUD(); renderEnclaveModal();
};

window.buyEnclaveCannon = function(cannonId, qty) {
  const ct = CANNON_TYPES.find(c => c.id === cannonId);
  if (!ct) return;
  const free = Math.max(0, Math.floor(getMaxCargo() - getCargoTotal()));
  const cStats = getPlayerEquippedCannonStats();
  const buyQty = Math.min(qty, Math.max(free, cStats.totalSlots - cStats.equippedCount), Math.floor(game.gold / ct.basePrice));
  if (buyQty <= 0) return;
  game.gold -= buyQty * ct.basePrice;
  player.cargo[cannonId] = (player.cargo[cannonId] || 0) + buyQty;
  SoundFX.play('coin');
  updateHUD(); renderEnclaveModal();
};

window.hireEnclaveGhostOfficer = function(uid) {
  const idx = (game.enclaveOfficers || []).findIndex(o => o.uid === uid);
  if (idx === -1) return;
  const off = game.enclaveOfficers[idx];
  if (window.canHireOfficerForFlagship && !canHireOfficerForFlagship(off, true).ok) return;
  if (game.gold < off.cost) return;
  game.gold -= off.cost;
  game.enclaveOfficers.splice(idx, 1);
  player.officers.push(off);
  recalcPlayerDerivedStats(); renderOfficerHudBar();
  SoundFX.play('ghost_cannon');
  updateHUD(); renderEnclaveModal();
};

window.enclaveSoulRepair = function(cost) {
  if (game.gold < cost) return;
  game.gold -= cost;
  player.hull = player.maxHull; player.sail = player.maxSail;
  player.onFire = 0; player.ghostFire = 0;
  (player.fleet || []).forEach(e => { e.hull = e.maxHull; e.sail = e.maxSail; });
  SoundFX.play('coin');
  updateHUD(); renderEnclaveModal();
};

window.renderEnclaveModal = function() {
  if (window.wololoModalOpen) { renderWololoModal(); return; }
  const body = document.getElementById('enclaveBody');
  const card = document.querySelector('#enclaveOverlay .modal-card');
  if (!body) return;

  const night = isNightTime();
  const bgImg = night ? 'harbor_enclave_night.jpg' : 'harbor_enclave_day.jpg';

  if (currentEnclaveTab === 'overview') {
    if (card) {
      card.classList.remove('scene-backed');
      card.classList.add('harbor-overview-mode');
      card.style.backgroundImage = 'none';
    }
    body.innerHTML = `
      <div class="harbor-panorama-stage" style="background-image:url('${bgImg}'); border-color:#10b981;">
 <div class="harbor-vignette-overlay" style="background:radial-gradient(ellipse at center, transparent 52%, rgba(2,18,14,0.78) 100%);"></div>

 <div class="harbor-top-bar" style="border-color:rgba(16,185,129,0.55);">
 <div>
 <span style="color:#6ee7b7; font-weight:bold;"> Nebelwrack-Grotte</span> &nbsp;|&nbsp;
 <strong style="color:#ffd700;">${game.gold}</strong> &nbsp;|&nbsp;
 <strong style="color:#a7f3d0;">${escapeHtml(player.shipName)}</strong>
          </div>
          ${renderWaitTimeWidgetHTML('renderEnclaveModal')}
 </div>

 <!-- Klickbare Gebäude auf dem Enklave-Gemälde -->
 <button class="harbor-hotspot ghost-spot" style="left:16%; top:50%; width:27%; height:44%;" onclick="switchEnclaveTab('ships')">
 <span class="hotspot-pin"> Geisterwerft &amp; Schiffe</span>
 <span class="hotspot-sub">Verfluchte Schiffe &amp; Moderplanken</span>
 </button>

 <button class="harbor-hotspot ghost-spot" style="left:82%; top:52%; width:24%; height:28%;" onclick="switchEnclaveTab('cannons')">
 <span class="hotspot-pin"> Seelenfeuer-Schmiede</span>
 <span class="hotspot-sub">Geisterkanonen &amp; Höllen-Artillerie</span>
 </button>

 <button class="harbor-hotspot ghost-spot" style="left:82%; top:82%; width:28%; height:28%;" onclick="switchEnclaveTab('officers')">
 <span class="hotspot-pin"> Schenke der Verdammten</span>
 <span class="hotspot-sub">Untote Offiziere anheuern</span>
 </button>

 <button class="harbor-hotspot ghost-spot sail-spot" style="left:45%; top:34%; width:22%; height:28%;" onclick="closeEnclaveModal()">
 <span class="hotspot-pin"> Aus der Grotte segeln</span>
 <span class="hotspot-sub">Anker lichten (Esc)</span>
 </button>
 </div>
 `;
    return;
  }

  if (card) card.classList.remove('harbor-overview-mode');
  if (window.applySceneBackgroundToModal) applySceneBackgroundToModal('enclaveOverlay', 'ghost_enclave');

  const oldVal = Math.round((player.baseMaxHull * 0.25) + (player.cannonsPerSide * 38));
  const repCost = (player.hull < player.maxHull || player.sail < player.maxSail) ? 180 : 0;
  const freeCargo = Math.max(0, Math.floor(getMaxCargo() - getCargoTotal()));
  const cStats = getPlayerEquippedCannonStats();
  const spaceForCannons = Math.max(freeCargo, cStats.totalSlots - cStats.equippedCount);
  const ghostEquip = SPECIAL_SHIP_EQUIPMENT.find(e => e.id === 'ghost_lantern');

  let tabHtml = '';
  if (currentEnclaveTab === 'ships') {
    tabHtml = `
 <div class="card-box" style="margin-bottom:12px; border-color:#10b981; background:#041f18; flex-direction:row; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
 <div class="card-title" style="color:#34d399;"> Geisterwerft-Überholung &amp; Achterkajüten (${window.getEffectiveFlagshipMaxOfficers ? getEffectiveFlagshipMaxOfficers(player) : 4}/${4 + (window.getShipMaxExtraOfficerCabins ? getShipMaxExtraOfficerCabins(player.clsKey) : 0)})</div>
        <div style="display:flex; gap:6px; flex-wrap:wrap;">
          ${(window.getShipMaxExtraOfficerCabins ? getShipMaxExtraOfficerCabins(player.clsKey) : 0) > (player.extraOfficerCabins || 0) ? `
            <button class="action-btn" style="background:#065f46; border-color:#34d399;" ${game.gold < (window.getExtraCabinBuildCost ? getExtraCabinBuildCost(player.extraOfficerCabins || 0) : 2200) ? 'disabled' : ''} onclick="adjustExtraOfficerCabins(1)">
 <span> Kajüte #${5 + (player.extraOfficerCabins || 0)} (-10 Crew/-12)</span><span>${window.getExtraCabinBuildCost ? getExtraCabinBuildCost(player.extraOfficerCabins || 0) : 2200} </span>
 </button>
 ` : ''}
          <button class="primary-btn" style="background:#059669; border-color:#34d399;" ${repCost === 0 || game.gold < repCost ? 'disabled' : ''} onclick="enclaveSoulRepair(${repCost})">${repCost === 0 ? '100%' : `${repCost} `}</button>
        </div>
      </div>
      <div class="grid-2" style="margin-bottom:14px;">
        ${['phantom_sloop', 'dread_dutchman'].map(k => {
          const tpl = SHIP_CLASSES[k];
          const net = Math.max(0, tpl.price - oldVal);
          const isCurrent = player.clsKey === k;
          return `<div class="card-box" style="border-color:#10b981; background:#051b16;"><div><div class="card-title" style="color:#6ee7b7;"> ${td(tpl, 'name')} (${tpl.cannonsPerSide}K)</div><div class="card-desc"> ${tpl.hull} | ${(tpl.baseSpeed * 4.8).toFixed(1)} kn | ${tpl.crew}<br><span style="color:#34d399;"> ${tr(tpl.abilityDesc_de, tpl.abilityDesc_en)}</span></div></div><button class="action-btn" style="background:#065f46; border-color:#34d399;" ${isCurrent || game.gold < net ? 'disabled' : ''} onclick="buyEnclaveGhostShip('${k}')"><span>${isCurrent ? t('activeBadge') : ''}</span><span>${isCurrent ? '' : net + ''}</span></button></div>`;
        }).join('')}
      </div>
      <div class="grid-3">
        ${GHOST_ENCLAVE_UPGRADES.map(def => {
          const lvl = (player.upgrades && player.upgrades[def.id]) || 0;
          const cost = Math.round(def.baseCost * Math.pow(def.costMult, lvl));
          const isMax = lvl >= def.max;
          return `<div class="card-box" style="border-color:#10b981;"><div><div class="card-title" style="color:#6ee7b7;">${td(def, 'name')} (${lvl}/${def.max})</div><div class="card-desc">${td(def, 'desc')}</div></div><button class="action-btn" style="background:#065f46; border-color:#34d399;" ${isMax || game.gold < cost ? 'disabled' : ''} onclick="buyEnclaveGhostUpgrade('${def.id}')"><span>${isMax ? 'MAX' : '+1'}</span><span>${isMax ? '' : cost + ''}</span></button></div>`;
        }).join('')}
        ${ghostEquip ? `<div class="card-box" style="border-color:#10b981;"><div><div class="card-title" style="color:#6ee7b7;">${td(ghostEquip, 'name')}</div><div class="card-desc">${td(ghostEquip, 'desc')}</div></div><button class="action-btn" style="background:#065f46; border-color:#34d399;" ${player.specialEquipment === 'ghost_lantern' || game.gold < ghostEquip.cost ? 'disabled' : ''} onclick="buyEnclaveGhostLantern(${ghostEquip.cost})"><span>[R]</span><span>${ghostEquip.cost} </span></button></div>` : ''}
      </div>
    `;
  } else if (currentEnclaveTab === 'cannons') {
    tabHtml = `<div class="grid-2">${CANNON_TYPES.filter(c => c.enclaveOnly).map(ct => `<div class="card-box" style="border-color:#10b981; background:#051b16;"><div><div class="card-title" style="color:#6ee7b7;">${ct.icon} ${td(ct, 'name')} ( ${ct.damage})</div><div class="card-desc">${td(ct, 'desc')}<br><strong>${Math.floor(player.cargo[ct.id] || 0)}</strong></div></div><div style="display:flex; gap:6px;"><button class="action-btn" style="flex:1; background:#065f46; border-color:#34d399;" ${spaceForCannons < 1 || game.gold < ct.basePrice ? 'disabled' : ''} onclick="buyEnclaveCannon('${ct.id}', 1)"><span>+1</span><span>${ct.basePrice} </span></button><button class="action-btn" style="flex:1; background:#065f46; border-color:#34d399;" ${spaceForCannons < 2 || game.gold < ct.basePrice * 2 ? 'disabled' : ''} onclick="buyEnclaveCannon('${ct.id}', 2)"><span>+2</span><span>${ct.basePrice * 2} </span></button></div></div>`).join('')}</div>`;
  } else {
    tabHtml = `
 <div class="card-box" style="margin-bottom:12px; border-color:#10b981; background:#041f18; flex-direction:row; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
 <div>
 <div class="card-title" style="color:#6ee7b7;"> Verfluchter Würfeltisch der Verdammten</div>
 <div class="card-desc" style="margin:2px 0 0; color:#a7f3d0;">Fordere den untoten Steuermann mit leuchtenden Seepocken-Würfeln im Schein der Seelenlaterne heraus!</div>
 </div>
 <button class="primary-btn" style="background:#065f46; border-color:#34d399;" onclick="openZilchModal('enclave')"> Seemanns-Knobeln am Geistertisch</button>
 </div>
 <div class="grid-2">${(game.enclaveOfficers || []).map(off => {
        const gCheck = window.canHireOfficerForFlagship ? canHireOfficerForFlagship(off, false) : { ok: player.officers.length < 4, reason: '4/4' };
        return `<div class="card-box" style="border-color:#10b981; background:#051b16;"><div><div style="display:flex; gap:10px; align-items:center; margin-bottom:6px;">${renderPortraitBox(off.svg, 64, '#34d399', true)}<div><div class="card-title" style="color:#6ee7b7;">${escapeHtml(off.name)}</div><div style="font-size:11px; color:#34d399; font-weight:bold;">${td(off, 'title')} • ${off.salary} /T</div></div></div><div class="card-desc">${td(off, 'roleDesc')}</div><div class="trait-pos">+ ${formatOfficerTrait(off.posTrait)}</div><div class="trait-neg"> ${formatOfficerTrait(off.negTrait)}</div></div><button class="action-btn" style="background:#065f46; border-color:#34d399;" ${!gCheck.ok || game.gold < off.cost ? 'disabled' : ''} onclick="hireEnclaveGhostOfficer('${off.uid}')"><span>${!gCheck.ok ? gCheck.reason : 'Anheuern'}</span><span>${off.cost} </span></button></div>`;
      }).join('')}</div>`;
  }

  body.innerHTML = `
 <div class="district-transition-wrap">
 <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px; flex-wrap:wrap; gap:8px;">
 <button class="action-btn" style="background:#064e3b; border-color:#34d399;" onclick="switchEnclaveTab('overview')">
 <span> Zurück zur Enklave-Hafenansicht</span>
 </button>
 <div> <strong style="color:#ffd700;">${game.gold}</strong> | <strong style="color:#6ee7b7;">${escapeHtml(player.shipName)}</strong></div>
        ${renderWaitTimeWidgetHTML('renderEnclaveModal')}
      </div>
      ${tabHtml}
    </div>
  `;
};

// ============================================================================
// WOLOLO GAME-TESTING-ARSENAL (Erscheint vor Nassau, wenn Kapitän "wololo" heißt)
// Funktioniert im Historischen 1714-Modus UND im Seemannsgarn-Modus komplett kostenlos!
// ============================================================================
let currentWololoTab = 'ships';
window.wololoModalOpen = false;

window.ensureWololoOfficerRoster = function() {
  if (!window.game) return;
  if (!game.wololoOfficers || game.wololoOfficers.length === 0) {
    game.wololoOfficers = OFFICER_ROLES.map(r => generateRandomOfficer('pirates', r.roleId));
    for (let gi = 0; gi < GHOST_OFFICER_TEMPLATES.length; gi++) {
      game.wololoOfficers.unshift(generateEnclaveGhostOfficer(gi));
    }
  } else {
    game.wololoOfficers.forEach(o => {
      if (!o.svg) o.svg = renderPortraitSprite(o.portraitId || 'freibeuter:0', !!o.isGhostOfficer);
    });
  }
};

window.openWololoModal = function() {
  if (!window.game || !game.wololoEnabled) return;
  window.wololoModalOpen = true;
  ensureWololoOfficerRoster();
  const card = document.querySelector('#enclaveOverlay .modal-card');
  if (card) card.classList.remove('harbor-overview-mode');
  const titleEl = document.getElementById('enclaveTitle');
  if (titleEl) {
    titleEl.style.color = '#ffd700';
    titleEl.textContent = 'Schrein von Wololo – Kostenloses Game-Testing-Arsenal (0 G)';
  }
  document.getElementById('enclaveOverlay').classList.add('active');
  if (window.syncSingleplayerPauseState) syncSingleplayerPauseState();
  renderWololoModal();
};

window.switchWololoTab = function(tab) {
  currentWololoTab = tab;
  renderWololoModal();
};

window.wololoClaimShip = function(clsKey, asEscort = false) {
  const tpl = SHIP_CLASSES[clsKey] || SHIP_CLASSES.sloop;
  const isGhost = !!tpl.isGhostAppearance;
  const fStats = getFactionShipStats(clsKey, isGhost ? 'pirates' : (player.shipFaction || 'pirates'));

  if (asEscort) {
    if ((player.fleet || []).length >= MAX_ESCORT_SHIPS) { logEvent('Flottenlimit erreicht (Max. 2 Begleitschiffe)!'); return; }
    let freeOff = player.officers.find(o => {
      const rMods = o.customMods || (OFFICER_ROLES.find(r => r.roleId === o.roleId) || {}).mods || {};
      return rMods.canCommandEscort && !o.assignedShipUid && !(player.fleet || []).some(e => e.commanderUid === o.uid);
    });
    if (!freeOff) {
      if (player.officers.length < MAX_OFFICERS) {
        freeOff = generateRandomOfficer('pirates', 'prize_officer');
        player.officers.push(freeOff);
      } else {
        logEvent('Kein freier Prisen-Offizier für Begleitschiff an Bord!');
        return;
      }
    }
    const escUid = 'esc_wololo_' + Date.now() + '_' + Math.floor(Math.random() * 999);
    freeOff.assignedShipUid = escUid;
    player.fleet.push({
      uid: escUid, name: fStats.name, clsKey,
      shipFaction: fStats.factionId || 'pirates', isGhost, hasGhostVisual: isGhost,
      ghostAbility: fStats.ghostAbility || null, specialEquipment: null,
      upgrades: { cannons: 0, reload: 0, damage: 0, sails: 0, hull: 0, cargo: 0 },
      commanderUid: freeOff.uid, commanderName: freeOff.name,
      x: player.x - 85, y: player.y + 65, angle: player.angle, speed: 0,
      length: fStats.length, width: fStats.width, cannonsPerSide: fStats.cannonsPerSide,
      portCannons: initCannonsArray(fStats.cannonsPerSide), stbdCannons: initCannonsArray(fStats.cannonsPerSide),
      nextPortIndex: 0, nextStbdIndex: 0, portFireDelay: 0, stbdFireDelay: 0, singleFireInterval: 10,
      baseMaxSpeed: fStats.baseSpeed, baseTurnRate: fStats.turnRate, rangeBonus: 1.0,
      reloadMax: fStats.reload, dmg: fStats.dmg,
      hull: fStats.hull, maxHull: fStats.hull, sail: fStats.sail, maxSail: fStats.sail,
      crew: fStats.crew, maxCrew: fStats.crew, cargoCap: fStats.cargoCap || 60,
      hullColor: isGhost ? '#064e3b' : '#1e3a5f',
      sailColor: isGhost ? 'rgba(52,211,153,0.65)' : '#f8fafc', flagColor: '#2ecc71',
      combatMode: player.combatMode, cannonExtendPct: player.cannonExtendPct
    });
    SoundFX.play(isGhost ? 'ghost_cannon' : 'coin');
    renderOfficerHudBar(); syncFleetOrdersUI(); updateHUD(); renderWololoModal();
    return;
  }

  player.shipName = fStats.name;
  player.clsKey = clsKey;
  player.shipFaction = fStats.factionId || 'pirates';
  player.isGhostShip = isGhost;
  player.hasGhostVisual = isGhost || !!(game.captain && game.captain.isGhostCaptain) || ((player.upgrades && (player.upgrades.ghost_hull || player.upgrades.ghost_sails)) > 0);
  player.ghostAbility = fStats.ghostAbility || null;
  player.hullSpaceShift = 0;
  player.extraOfficerCabins = 0;
  if (window.ensureFlagshipOfficersFitTargetCabins) ensureFlagshipOfficersFitTargetCabins(4, null, false);
  player.length = fStats.length; player.width = fStats.width;
  player.cannonsPerSide = fStats.cannonsPerSide;
  player.portCannons = initCannonsArray(fStats.cannonsPerSide);
  player.stbdCannons = initCannonsArray(fStats.cannonsPerSide);
  player.portCannonDamage = initCannonsArray(fStats.cannonsPerSide);
  player.stbdCannonDamage = initCannonsArray(fStats.cannonsPerSide);
  player.baseMaxSpeed = fStats.baseSpeed; player.baseTurnRate = fStats.turnRate;
  player.reloadMax = fStats.reload; player.baseDamage = fStats.dmg; player.rangeBonus = 1.0;
  player.baseMaxHull = fStats.hull; player.maxSail = fStats.sail; player.sail = fStats.sail;
  player.baseMaxCrew = fStats.crew; player.baseCargoCap = fStats.cargoCap;
  player.upgrades = { cannons: 0, reload: 0, damage: 0, sails: 0, hull: 0, cargo: 0, ghost_hull: 0, ghost_sails: 0 };

  const defCan = fStats.defaultCannon || 'cannon_12pdr';
  const needed = Math.max(0, fStats.cannonsPerSide * 2 - getPlayerEquippedCannonStats().equippedCount);
  if (needed > 0) player.cargo[defCan] = (player.cargo[defCan] || 0) + needed;

  recalcPlayerDerivedStats();
  player.hull = player.maxHull;
  player.crew = player.maxCrew;
  rebuildCannonPips();
  SoundFX.play(isGhost ? 'ghost_cannon' : 'coin');
  updateHUD();
  renderWololoModal();
};

window.wololoMaxAllUpgrades = function(includeGhost = false) {
  player.upgrades = player.upgrades || {};
  player.extraOfficerCabins = window.getShipMaxExtraOfficerCabins ? getShipMaxExtraOfficerCabins(player.clsKey) : 0;
  UPGRADE_DEFS.forEach(def => {
    const maxL = window.getEffectiveUpgradeMax ? getEffectiveUpgradeMax(def.id) : def.max;
    while ((player.upgrades[def.id] || 0) < maxL) {
      player.upgrades[def.id] = (player.upgrades[def.id] || 0) + 1;
      if (def.id === 'cannons') {
        player.cannonsPerSide++;
        player.portCannons = initCannonsArray(player.cannonsPerSide);
        player.stbdCannons = initCannonsArray(player.cannonsPerSide);
        player.portCannonDamage = initCannonsArray(player.cannonsPerSide);
        player.stbdCannonDamage = initCannonsArray(player.cannonsPerSide);
      } else if (def.id === 'reload') player.reloadMax = Math.max(85, Math.round(player.reloadMax * 0.95));
      else if (def.id === 'damage') player.rangeBonus = Math.round(((player.rangeBonus || 1) + 0.04) * 100) / 100;
      else if (def.id === 'sails') { player.maxSail += 30; player.sail = player.maxSail; player.baseMaxSpeed = Math.round((player.baseMaxSpeed * 1.035) * 100) / 100; }
      else if (def.id === 'hull') player.baseMaxHull += 65;
      else if (def.id === 'cargo') { player.baseCargoCap += 14; player.baseMaxCrew += 6; }
    }
  });
  if (includeGhost) {
    GHOST_ENCLAVE_UPGRADES.forEach(gDef => {
      while ((player.upgrades[gDef.id] || 0) < gDef.max) {
        player.upgrades[gDef.id] = (player.upgrades[gDef.id] || 0) + 1;
        player.hasGhostVisual = true;
        if (gDef.id === 'ghost_hull') player.baseMaxHull += 140;
        if (gDef.id === 'ghost_sails') { player.maxSail += 65; player.baseMaxSpeed = Math.round((player.baseMaxSpeed + 0.08) * 100) / 100; }
      }
    });
  }
  recalcPlayerDerivedStats();
  player.hull = player.maxHull; player.sail = player.maxSail;
  rebuildCannonPips();
  SoundFX.play(includeGhost ? 'ghost_cannon' : 'coin');
  updateHUD();
  renderWololoModal();
};

window.wololoFillCannonBattery = function(cannonId) {
  CANNON_TYPES.forEach(ct => { player.cargo[ct.id] = 0; });
  player.cargo[cannonId] = (player.cannonsPerSide || 3) * 2;
  SoundFX.play(cannonId.includes('ghost') ? 'ghost_cannon' : 'cannon');
  updateHUD();
  renderWololoModal();
};

window.wololoAddGood = function(goodId, amt) {
  player.cargo[goodId] = Math.max(0, (player.cargo[goodId] || 0) + amt);
  SoundFX.play('coin');
  updateHUD();
  renderWololoModal();
};

window.wololoEquipSpecial = function(eqId) {
  player.ownedSpecialEquipment = player.ownedSpecialEquipment || [];
  if (!player.ownedSpecialEquipment.includes(eqId)) player.ownedSpecialEquipment.push(eqId);
  player.specialEquipment = eqId;
  player.specialEquipCooldown = 0;
  recalcPlayerDerivedStats();
  SoundFX.play('coin');
  updateHUD();
  renderWololoModal();
};

window.wololoHireOfficer = function(uid) {
  const idx = (game.wololoOfficers || []).findIndex(o => o.uid === uid);
  if (idx === -1) return;
  const picked = game.wololoOfficers[idx];
  if (window.canHireOfficerForFlagship && !canHireOfficerForFlagship(picked, true).ok) return;
  player.officers.push(picked);
  if (picked.isGhostOfficer) {
    const gIdx = GHOST_OFFICER_TEMPLATES.findIndex(t => t.name === picked.name);
    game.wololoOfficers[idx] = generateEnclaveGhostOfficer(gIdx >= 0 ? gIdx : 0);
  } else {
    game.wololoOfficers[idx] = generateRandomOfficer('pirates', picked.roleId);
  }
  recalcPlayerDerivedStats(); renderOfficerHudBar();
  SoundFX.play(picked.isGhostOfficer ? 'ghost_cannon' : 'coin');
  updateHUD();
  renderWololoModal();
};

window.wololoDismissOfficer = function(uid) {
  const idx = player.officers.findIndex(o => o.uid === uid);
  if (idx === -1) return;
  if ((player.fleet || []).some(e => e.commanderUid === uid)) {
    logEvent('Offizier kommandiert noch ein Begleitschiff!');
    return;
  }
  player.officers.splice(idx, 1);
  recalcPlayerDerivedStats(); renderOfficerHudBar(); updateHUD(); renderWololoModal();
};

window.wololoMaxCrewAndGear = function() {
  recalcPlayerDerivedStats();
  player.crew = player.maxCrew;
  player.woundedCrew = 0;
  player.disease = null;
  player.morale = 100;
  player.hull = player.maxHull;
  player.sail = player.maxSail;
  player.onFire = 0; player.ghostFire = 0;
  const men = Math.ceil(player.crew);
  player.armory = { leather: 0, cuirass: men, cutlass: 0, rapier: men, pistol: 0, musket: men };
  player.ownedFigureheads = (window.FIGUREHEAD_DEFS || []).map(f => f.id);
  player.ownedPets = (window.SHIP_PET_DEFS || []).map(p => p.id);
  if (!player.activePet) player.activePet = 'pet_cat';
  player.rats = 0;
  player.ownedSpecialEquipment = (typeof SPECIAL_SHIP_EQUIPMENT !== 'undefined' ? SPECIAL_SHIP_EQUIPMENT : []).map(e => e.id);
  if (window.CAPTAIN_ITEMS && game.captain && game.captain.inventory) {
    CAPTAIN_ITEMS.forEach(it => {
      if (!game.captain.inventory.owned.includes(it.id)) game.captain.inventory.owned.push(it.id);
      game.captain.inventory.equipped[it.slot] = it.id;
    });
  }
  SoundFX.play('sword');
  updateHUD();
  renderWololoModal();
};

window.wololoToggleVoodoo = function(vpId) {
  game.captain.voodooPowers = game.captain.voodooPowers || [];
  if (vpId === 'voodoo_ghost_form') {
    game.captain.isGhostCaptain = !game.captain.isGhostCaptain;
    player.hasGhostVisual = game.captain.isGhostCaptain || player.isGhostShip;
    const pid = game.captain.isGhostCaptain ? 'geister:0' : 'freibeuter:4';
    game.captain.portraitId = pid;
    game.captain.svg = renderPortraitSprite(pid, game.captain.isGhostCaptain);
  }
  if (game.captain.voodooPowers.includes(vpId)) {
    game.captain.voodooPowers = game.captain.voodooPowers.filter(x => x !== vpId);
  } else {
    game.captain.voodooPowers.push(vpId);
  }
  recalcPlayerDerivedStats(); renderOfficerHudBar();
  SoundFX.play('ghost_cannon');
  updateHUD(); renderWololoModal();
};

window.renderWololoModal = function() {
  if (window.applySceneBackgroundToModal) applySceneBackgroundToModal('enclaveOverlay', 'ghost_enclave');
  const body = document.getElementById('enclaveBody');
  if (!body) return;
  ensureWololoOfficerRoster();
  const cStats = getPlayerEquippedCannonStats();

  let tabHtml = '';
  if (currentWololoTab === 'ships') {
    const allShipKeys = Object.keys(SHIP_CLASSES);
    tabHtml = `
 <div class="card-box" style="margin-bottom:12px; border-color:#ffd700; background:#1c1608; flex-direction:row; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
 <div style="font-size:12.5px; color:#fef08a;"> <strong>Schnell-Aktionen (0 G):</strong> Rüste dein aktuelles Flaggschiff sofort auf Maximum auf oder fülle Crew, Elite-Waffen &amp; Heilung!</div>
 <div style="display:flex; gap:6px; flex-wrap:wrap;">
 <button class="sm-btn" style="border-color:#2ecc71; color:#a7f3d0;" onclick="wololoMaxAllUpgrades(false)"> Alle Standard-Upgrades MAX</button>
 <button class="sm-btn" style="border-color:#34d399; color:#6ee7b7;" onclick="wololoMaxAllUpgrades(true)"> + Geister-Upgrades MAX</button>
 <button class="sm-btn" style="border-color:#ffd700; color:#fef08a;" onclick="wololoMaxCrewAndGear()"> Crew, Heilung &amp; Rüstkammer MAX</button>
 </div>
 </div>
 <div class="grid-2">
 ${allShipKeys.map(k => {
          const tpl = SHIP_CLASSES[k];
          const isGh = !!tpl.isGhostAppearance;
          const isCur = player.clsKey === k;
          return `
            <div class="card-box" style="border-color:${isGh ? '#10b981' : '#d4af37'}; background:${isGh ? '#051b16' : '#0b131e'};">
              <div>
                <div class="card-title" style="color:${isGh ? '#6ee7b7' : '#ffd700'};">${isGh ? '' : ''}${td(tpl, 'name')} (${tpl.cannonsPerSide}–${tpl.maxCannonsPerSide}K/Seite)</div>
 <div class="card-desc"> ${tpl.hull} HP | ${(tpl.baseSpeed * 4.8).toFixed(1)} kn | ${tpl.crew} Crew | ${tpl.cargoCap}</div>
              </div>
              <div style="display:flex; gap:6px;">
                <button class="action-btn" style="flex:1;" ${isCur ? 'disabled' : ''} onclick="wololoClaimShip('${k}', false)"><span>${isCur ? 'Flaggschiff' : 'Als Flaggschiff'}</span><span>0 G</span></button>
                <button class="sm-btn" style="border-color:#38bdf8; color:#bae6fd;" ${(player.fleet || []).length >= MAX_ESCORT_SHIPS ? 'disabled' : ''} onclick="wololoClaimShip('${k}', true)">+ Flotte</button>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;
  } else if (currentWololoTab === 'cannons') {
    tabHtml = `
 <h3 style="color:#ffd700; font-size:14px; margin-bottom:8px;"> Komplette Breitseiten-Bestückung (${cStats.equippedCount}/${cStats.totalSlots} aktiv: ${cStats.summary})</h3>
      <div class="grid-3" style="margin-bottom:14px;">
        ${CANNON_TYPES.map(ct => `
          <div class="card-box" style="border-color:${ct.enclaveOnly ? '#10b981' : '#5a4628'};">
            <div>
              <div class="card-title" style="color:${ct.enclaveOnly ? '#6ee7b7' : '#ffd700'};">${ct.icon} ${td(ct, 'name')}</div>
 <div class="card-desc"> Schaden: ${ct.damage} | Im Laderaum: <strong>${Math.floor(player.cargo[ct.id] || 0)}</strong></div>
            </div>
            <div style="display:flex; gap:5px;">
              <button class="action-btn" style="flex:1;" onclick="wololoFillCannonBattery('${ct.id}')"><span>Komplett bestücken</span><span>0 G</span></button>
              <button class="sm-btn" onclick="wololoAddGood('${ct.id}', 4)">+4</button>
            </div>
          </div>
        `).join('')}
 </div>

 <h3 style="color:#ffd700; font-size:14px; margin-bottom:8px;"> Spezialausrüstung [R] &amp; Galionsfiguren (inkl. Geisterlaterne)</h3>
 <div class="grid-3" style="margin-bottom:12px;">
 ${SPECIAL_SHIP_EQUIPMENT.map(eq => {
          const act = player.specialEquipment === eq.id;
          return `
            <div class="card-box" style="border-color:${act ? '#2ecc71' : '#334155'};">
              <div><div class="card-title">${td(eq, 'name')}</div><div class="card-desc">${td(eq, 'desc')}</div></div>
              <button class="action-btn" ${act ? 'disabled' : ''} onclick="wololoEquipSpecial('${eq.id}')"><span>${act ? 'Montiert' : 'Einbauen [R]'}</span><span>0 G</span></button>
            </div>
          `;
        }).join('')}
      </div>
      <div class="grid-3">
        ${(window.FIGUREHEAD_DEFS || []).map(fh => {
          const act = player.figurehead === fh.id;
          return `
            <div class="card-box" style="border-color:${act ? '#2ecc71' : '#334155'};">
              <div><div class="card-title">${fh.icon || ''} ${td(fh, 'name')}</div><div class="card-desc">${td(fh, 'desc')}</div></div>
              <button class="action-btn" ${act ? 'disabled' : ''} onclick="player.ownedFigureheads = player.ownedFigureheads || []; if(!player.ownedFigureheads.includes('${fh.id}')) player.ownedFigureheads.push('${fh.id}'); player.figurehead='${fh.id}'; recalcPlayerDerivedStats(); updateHUD(); renderWololoModal();"><span>${act ? 'Am Bug' : 'Montieren'}</span><span>0 G</span></button>
            </div>
          `;
        }).join('')}
      </div>
    `;
  } else if (currentWololoTab === 'goods') {
    tabHtml = `
 <div class="card-box" style="margin-bottom:12px; flex-direction:row; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
 <div> Laderaum: <strong>${Math.ceil(getCargoTotal())} / ${getMaxCargo()}</strong> | Gold: <strong style="color:#ffd700;">${game.gold}</strong></div>
 <div style="display:flex; gap:6px; flex-wrap:wrap;">
 <button class="sm-btn" style="border-color:#ffd700; color:#fef08a;" onclick="game.gold += 25000; SoundFX.play('coin'); updateHUD(); renderWololoModal();">+25.000 G Gold</button>
 <button class="sm-btn" style="border-color:#ef4444; color:#fecaca;" onclick="GOODS.forEach(g => { if(!g.isCannon) player.cargo[g.id]=0; }); updateHUD(); renderWololoModal();"> Handelswaren leeren</button>
 </div>
 </div>
 <div class="grid-3">
 ${GOODS.filter(g => !g.isCannon).map(g => `
          <div class="card-box">
            <div>
              <div class="card-title">${g.icon} ${td(g, 'name')}</div>
              <div class="card-desc">An Bord: <strong style="color:#ffd700;">${Math.floor(player.cargo[g.id] || 0)}</strong></div>
            </div>
            <div style="display:flex; gap:5px;">
              <button class="sm-btn" style="flex:1; border-color:#2ecc71; color:#a7f3d0;" onclick="wololoAddGood('${g.id}', 10)">+10 (0 G)</button>
              <button class="sm-btn" style="flex:1; border-color:#38bdf8; color:#bae6fd;" onclick="wololoAddGood('${g.id}', 50)">+50 (0 G)</button>
              <button class="sm-btn" onclick="player.cargo['${g.id}']=0; updateHUD(); renderWololoModal();">0</button>
            </div>
          </div>
        `).join('')}
      </div>
    `;
  } else if (currentWololoTab === 'officers') {
    tabHtml = `
 <div class="card-box" style="margin-bottom:12px; background:#09131d;">
 <div class="card-title"> Aktiver Flaggschiff-Stab (${(window.getFlagshipCabinOfficers ? getFlagshipCabinOfficers() : player.officers).length}/${window.getEffectiveFlagshipMaxOfficers ? getEffectiveFlagshipMaxOfficers(player) : 4} Kajüten • keine doppelten Rollen) – Zum Entlassen anklicken:</div>
        <div style="display:flex; gap:8px; flex-wrap:wrap; margin-top:6px;">
          ${player.officers.length === 0 ? '<span style="color:#94a3b8; font-size:12px;">Keine Offiziere an Bord.</span>' : player.officers.map(o => `
            <button class="sm-btn" style="border-color:#ef4444; color:#fecaca;" onclick="wololoDismissOfficer('${o.uid}')"> ${escapeHtml(o.name)} (${td(OFFICER_ROLES.find(r=>r.roleId===o.roleId)||o, 'title')})</button>
          `).join('')}
 <button class="sm-btn" style="border-color:#ffd700; color:#fef08a; margin-left:auto;" onclick="game.wololoOfficers=[]; ensureWololoOfficerRoster(); SoundFX.play('dice'); renderWololoModal();"> Neue Offiziers-Traits würfeln</button>
 </div>
 </div>
 <div class="grid-2">
 ${(game.wololoOfficers || []).map(off => `
          <div class="card-box" style="border-color:${off.isGhostOfficer ? '#10b981' : '#5a4628'}; background:${off.isGhostOfficer ? '#051b16' : '#0b131e'};">
            <div>
              <div style="display:flex; gap:10px; align-items:center; margin-bottom:6px;">
                ${renderPortraitBox(off.svg, 58, off.isGhostOfficer ? '#34d399' : '#ffd700', off.isGhostOfficer)}
                <div>
                  <div class="card-title" style="color:${off.isGhostOfficer ? '#6ee7b7' : '#ffd700'};">${escapeHtml(off.name)}</div>
                  <div style="font-size:11px; color:#cbd5e1;">${off.isGhostOfficer ? td(off, 'title') : td(OFFICER_ROLES.find(r=>r.roleId===off.roleId)||off, 'title')}</div>
                </div>
              </div>
              <div class="card-desc">${td(off, 'roleDesc')}</div>
              <div class="trait-pos">+ ${formatOfficerTrait(off.posTrait)}</div>
              <div class="trait-neg">- ${formatOfficerTrait(off.negTrait)}</div>
            </div>
            <button class="action-btn" ${(window.canHireOfficerForFlagship && !canHireOfficerForFlagship(off, false).ok) ? 'disabled' : ''} onclick="wololoHireOfficer('${off.uid}')"><span>${(window.canHireOfficerForFlagship && !canHireOfficerForFlagship(off, false).ok) ? canHireOfficerForFlagship(off, false).reason : 'Anheuern'}</span><span>0 G</span></button>
          </div>
        `).join('')}
      </div>
    `;
  } else {
    tabHtml = `
 <div class="grid-2" style="margin-bottom:14px;">
 <div class="card-box" style="border-color:#10b981;">
 <div class="card-title" style="color:#6ee7b7;"> Seemannsgarn- &amp; Voodoo-Kräfte (auch im Realismus-Modus testbar!)</div>
 <div style="display:flex; flex-direction:column; gap:6px; margin-top:8px;">
 ${VOODOO_POWERS.map(vp => {
              const owned = (game.captain.voodooPowers || []).includes(vp.id);
              return `<button class="action-btn" style="border-color:${owned ? '#34d399' : '#475569'};" onclick="wololoToggleVoodoo('${vp.id}')"><span>${owned ? 'Aktiv: ' : ''}${td(vp, 'name')}</span><span>Toggle</span></button>`;
            }).join('')}
 </div>
 </div>
 <div class="card-box" style="border-color:#ffd700;">
 <div class="card-title"> Kapitäns-Level, Ruf &amp; Karten-Cheats</div>
 <div style="display:flex; flex-direction:column; gap:6px; margin-top:8px;">
 <button class="action-btn" onclick="grantCaptainXP(game.captain.xpNext); if(window.grantOfficersXP) grantOfficersXP(80); renderWololoModal();"><span> Sofort +1 Level für Kapitän &amp; alle Offiziere (+Skilltree-Punkte)</span><span>0 G</span></button>
 <button class="action-btn" onclick="fowGrid.fill(1); EXPLORATION_SITES.forEach(s => s.mapBought=true); SoundFX.play('card'); logEvent(' Gesamte Seekarte & alle ' + EXPLORATION_SITES.length + ' Schatzorte aufgedeckt!'); renderWololoModal();"><span> Komplette Seekarte &amp; Schatzkarten aufdecken</span><span>0 G</span></button>
 <div style="display:flex; gap:6px;">
 <button class="sm-btn" style="flex:1; border-color:#38bdf8;" onclick="game.reputation = 80; updateHUD(); renderWololoModal();"> Eigenruf +80 (Ehrenhaft)</button>
 <button class="sm-btn" style="flex:1; border-color:#10b981;" onclick="game.reputation = -95; updateHUD(); renderWololoModal();"> Eigenruf -95 (Verdammt)</button>
 </div>
 <div style="display:flex; gap:6px;">
 <button class="sm-btn" style="flex:1; border-color:#2ecc71;" onclick="Object.keys(FACTIONS).forEach(fk => { game.rep[fk]=85; game.rankPts[fk]=350; }); updateHUD(); renderWololoModal();"> Alle Nationen +85 &amp; Admiral</button>
 <button class="sm-btn" style="flex:1; border-color:#ef4444;" onclick="Object.keys(FACTIONS).forEach(fk => { if(fk!=='pirates') game.rep[fk]=-80; }); updateHUD(); renderWololoModal();"> Alle Großmächte feindlich (-80)</button>
 </div>
 </div>
 </div>
 </div>
 `;
  }

  body.innerHTML = `
 <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px; flex-wrap:wrap; gap:8px;">
 <div> <strong style="color:#ffd700;">Wololo Test-Modus</strong> | <strong style="color:#6ee7b7;">${escapeHtml(player.shipName)}</strong> | <strong>${Math.ceil(player.crew)}/${player.maxCrew}</strong> | <strong style="color:#ffd700;">${game.gold}</strong></div>
 <button class="sm-btn" style="border-color:#2ecc71; color:#a7f3d0;" onclick="wololoMaxCrewAndGear()"> Alles heilen &amp; Crew voll</button>
 </div>
 <div class="tabs-bar">
 <button class="tab-btn ${currentWololoTab === 'ships' ? 'active' : ''}" onclick="switchWololoTab('ships')"> Alle 10 Schiffe &amp; Upgrades</button>
 <button class="tab-btn ${currentWololoTab === 'cannons' ? 'active' : ''}" onclick="switchWololoTab('cannons')"> Kanonen &amp; Ausrüstung</button>
 <button class="tab-btn ${currentWololoTab === 'goods' ? 'active' : ''}" onclick="switchWololoTab('goods')"> Waren &amp; Gold</button>
 <button class="tab-btn ${currentWololoTab === 'officers' ? 'active' : ''}" onclick="switchWololoTab('officers')"> Alle Offiziere (${player.officers.length}/4)</button>
      <button class="tab-btn ${currentWololoTab === 'cheats' ? 'active' : ''}" onclick="switchWololoTab('cheats')"> Geister-Voodoo &amp; Ruf</button>
 </div>
 ${tabHtml}
  `;
};