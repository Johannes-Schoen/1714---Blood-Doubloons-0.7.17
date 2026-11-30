// ============================================================================
// ship_cutaway_ui.js - 1714 - Blood and Doubloons (v0.3.0)
//   - Lädt direkt die 9 dedizierten Querschnitt-Grafiken (cutaway_*.jpg/.jpeg/.png/.webp)
//     1:1 ungefiltert OHNE Chroma-Keying!
//   - Pixelgenau vermessene Laderaum-Koordinaten für jedes der 9 Schiffsmodelle
//   - Einzelplatz-Laderaumgitter im aufgeschnittenen Rumpf (gruppiert nach Ware)
//   - Direktklick im Rumpf zum Über-Bord-Werfen (1× Klick, 5× Shift/Rechtsklick)
//   - Anklickbare Slots am Schiff: Galionsfigur (Bug), Equipment (Deck), Tier (Heck)
//   - 1869-Ratten-Anzeige unten links & Umschalter für Begleitschiffe
// ============================================================================

window.cutawayUiState = {
  selectedVessel: 'flagship',
  activeSlotPopup: null,
  hoveredCell: null,
  slotHitboxes: [],
  cellHitboxes: [],
  customBgImages: {},
  rawSideFallbacks: {}
};

const DEDICATED_CUTAWAY_SPECS = {
  sloop:          { x0: 0.265, x1: 0.688, y0: 0.415, y1: 0.795, rows: 3, pet: [0.16, 0.34], eq: [0.47, 0.25], fh: [0.85, 0.28] },
  brigantine:     { x0: 0.258, x1: 0.692, y0: 0.445, y1: 0.805, rows: 4, pet: [0.14, 0.35], eq: [0.49, 0.28], fh: [0.85, 0.32] },
  flute:          { x0: 0.298, x1: 0.738, y0: 0.465, y1: 0.805, rows: 4, pet: [0.15, 0.34], eq: [0.51, 0.28], fh: [0.86, 0.34] },
  corvette:       { x0: 0.298, x1: 0.692, y0: 0.445, y1: 0.785, rows: 4, pet: [0.15, 0.35], eq: [0.49, 0.28], fh: [0.84, 0.33] },
  frigate:        { x0: 0.250, x1: 0.715, y0: 0.515, y1: 0.815, rows: 4, pet: [0.14, 0.38], eq: [0.49, 0.34], fh: [0.85, 0.36] },
  galleon:        { x0: 0.245, x1: 0.732, y0: 0.475, y1: 0.815, rows: 4, pet: [0.14, 0.32], eq: [0.50, 0.32], fh: [0.87, 0.35] },
  manowar:        { x0: 0.312, x1: 0.718, y0: 0.435, y1: 0.815, rows: 5, pet: [0.14, 0.32], eq: [0.52, 0.28], fh: [0.88, 0.36] },
  phantom_sloop:  { x0: 0.278, x1: 0.695, y0: 0.445, y1: 0.795, rows: 4, pet: [0.16, 0.34], eq: [0.49, 0.28], fh: [0.85, 0.34] },
  dread_dutchman: { x0: 0.328, x1: 0.665, y0: 0.485, y1: 0.815, rows: 4, pet: [0.15, 0.32], eq: [0.50, 0.30], fh: [0.87, 0.42] },
  ghostship:      { x0: 0.328, x1: 0.665, y0: 0.485, y1: 0.815, rows: 4, pet: [0.15, 0.32], eq: [0.50, 0.30], fh: [0.87, 0.42] }
};

(function preloadDedicatedCutawayImages() {
  const keys = [
    'sloop', 'brigantine', 'flute', 'corvette', 'frigate',
    'galleon', 'manowar', 'phantom_sloop', 'dread_dutchman'
  ];

  keys.forEach(k => {
    const candidates = [`cutaway_${k}.jpg`, `cutaway_${k}.jpeg`, `cutaway_${k}.png`, `cutaway_${k}.webp`];
    let idx = 0;
    const img = new Image();
    img.onload = () => {
      window.cutawayUiState.customBgImages[k] = img;
      if (k === 'dread_dutchman') window.cutawayUiState.customBgImages.ghostship = img;
      const ov = document.getElementById('shipInvOverlay');
      if (ov && ov.classList.contains('active') && window.drawShipCutawayCanvas) drawShipCutawayCanvas();
    };
    img.onerror = () => { idx++; if (idx < candidates.length) img.src = candidates[idx]; };
    img.src = candidates[0];
  });
})();

(function initSafeFallbackSides() {
  const configs = {
    sloop:          { file: 'tex_ship_sloop',          y0: 0.42, y1: 0.59 },
    brigantine:     { file: 'tex_ship_brigantine',     y0: 0.42, y1: 0.59 },
    flute:          { file: 'tex_ship_flute',          y0: 0.36, y1: 0.46 },
    corvette:       { file: 'tex_ship_corvette',       y0: 0.40, y1: 0.52 },
    frigate:        { file: 'tex_ship_frigate',        y0: 0.40, y1: 0.52 },
    galleon:        { file: 'tex_ship_galleon',        y0: 0.42, y1: 0.59 },
    manowar:        { file: 'tex_ship_manowar',        y0: 0.40, y1: 0.52 },
    phantom_sloop:  { file: 'tex_ship_phantom_sloop',  y0: 0.42, y1: 0.59 },
    dread_dutchman: { file: 'tex_ship_dread_dutchman', y0: 0.42, y1: 0.59 },
    ghostship:      { file: 'tex_ship_dread_dutchman', y0: 0.42, y1: 0.59 }
  };
  Object.entries(configs).forEach(([clsKey, cfg]) => {
    const exts = [`${cfg.file}.jpg`, `${cfg.file}.png`, `${cfg.file}.jpeg`];
    let idx = 0;
    const img = new Image();
    img.onload = () => { window.cutawayUiState.rawSideFallbacks[clsKey] = { img, y0: cfg.y0, y1: cfg.y1 }; };
    img.onerror = () => { idx++; if (idx < exts.length) img.src = exts[idx]; };
    img.src = exts[0];
  });
})();

window.getSelectedCutawayShip = function() {
  if (!window.player) return null;
  if (cutawayUiState.selectedVessel !== 'flagship') {
    const esc = (player.fleet || []).find(e => e.uid === cutawayUiState.selectedVessel);
    if (esc) return { ship: esc, isFlagship: false };
    cutawayUiState.selectedVessel = 'flagship';
  }
  return { ship: player, isFlagship: true };
};

window.selectCutawayVessel = function(vesselId) {
  cutawayUiState.selectedVessel = vesselId || 'flagship';
  cutawayUiState.activeSlotPopup = null;
  cutawayUiState.hoveredCell = null;
  if (window.renderShipInventoryModal) renderShipInventoryModal();
};

window.toggleCutawaySlotPopup = function(slotKind) {
  cutawayUiState.activeSlotPopup = (cutawayUiState.activeSlotPopup === slotKind) ? null : slotKind;
  renderCutawaySlotPopupDOM();
};

window.buildHoldSlotCells = function(ship, isFlagship) {
  let cap = 40;
  const cells = [];

  if (!isFlagship) {
    cap = Math.max(12, Math.round(ship.cargoCap || 40));
    const flagOwnCap = Math.max(20, getMaxCargo() - (player.fleet || []).reduce((s, e) => s + (e.cargoCap || 40), 0));
    const allItems = expandPlayerCargoUnits();
    let startOffset = flagOwnCap;
    for (const other of (player.fleet || [])) {
      if (other.uid === ship.uid) break;
      startOffset += Math.max(12, Math.round(other.cargoCap || 40));
    }
    const slice = allItems.slice(startOffset, startOffset + cap);
    for (let i = 0; i < cap; i++) cells.push(slice[i] || null);
    return { cap, occupied: slice.length, cells };
  }

  const fleetExtra = (player.fleet || []).reduce((s, e) => s + (e.cargoCap || 40), 0);
  cap = Math.max(16, getMaxCargo() - fleetExtra);
  const allUnits = expandPlayerCargoUnits();
  const shownCap = Math.max(cap, Math.min(allUnits.length, cap));
  for (let i = 0; i < shownCap; i++) cells.push(allUnits[i] || null);
  return { cap: shownCap, occupied: Math.min(shownCap, allUnits.length), totalAll: allUnits.length, cells };
};

function expandPlayerCargoUnits() {
  if (!window.player || !player.cargo) return [];
  const units = [];
  let mountedAllowance = (player.cannonsPerSide || 3) * 2;

  const sortedGoods = [...GOODS].sort((a, b) => {
    const catA = a.isSupply ? 0 : (a.isCannon ? 2 : 1);
    const catB = b.isSupply ? 0 : (b.isCannon ? 2 : 1);
    return catA - catB;
  });

  const cannonTypesDesc = [...GOODS].filter(g => g.isCannon).sort((a, b) => (b.cannonTier || 0) - (a.cannonTier || 0));
  const spareCannonsById = {};
  for (const cg of cannonTypesDesc) {
    let q = Math.floor(player.cargo[cg.id] || 0);
    const mounted = Math.min(q, mountedAllowance);
    mountedAllowance -= mounted;
    spareCannonsById[cg.id] = Math.max(0, q - mounted);
  }

  for (const g of sortedGoods) {
    const rawQty = g.isCannon ? (spareCannonsById[g.id] || 0) : Math.ceil((player.cargo[g.id] || 0) - 0.04);
    if (rawQty <= 0) continue;
    for (let k = 0; k < rawQty; k++) {
      units.push({
        goodId: g.id, icon: g.icon, name: td(g, 'name'),
        totalQty: g.isCannon ? spareCannonsById[g.id] : Math.round((player.cargo[g.id] || 0) * 10) / 10,
        canFloat: g.canFloat !== false, isJettisonable: true
      });
    }
  }

  const pris = Math.floor(player.prisoners || 0);
  for (let p = 0; p < pris; p++) {
    units.push({ goodId: '_prisoner', icon: '⛓️', name: 'Gefangener in Ketten', totalQty: pris, canFloat: false, isJettisonable: false });
  }
  return units;
}

function getLocationSubtitle1869() {
  if (window.currentPort) return `…LIEGT VOR ANKER IM HAFEN VON ${currentPort.name.toUpperCase()}.`;
  if (window.currentVillage) return `…ANKERT VOR DEM KÜSTENDORF ${td(currentVillage, 'name').toUpperCase()}.`;
  if (window.currentBasePlot && game.hideout && game.hideout.foundedPlotId === currentBasePlot.id) {
    return `…LIEGT IN DER BUCHT VON ${(game.hideout.customBaseName || td(currentBasePlot, 'name')).toUpperCase()}.`;
  }
  if (window.nearGhostEnclave) return `…TREIBT IN DER NEBELGROTTE DER GEISTER-ENKLAVE.`;
  return `…AUF OFFENER SEE DER KARIBIK (${((player.speed || 0) * 4.8).toFixed(1)} KN).`;
}

function drawUiIconOnCanvas(ctx, emojiChar, cx, cy, sizePx) {
  const sheet = window.UI_ICON_SHEET;
  const idx = sheet && sheet.loaded && sheet.emojiMap ? sheet.emojiMap[emojiChar] : undefined;
  if (idx !== undefined && sheet.canvas) {
    const cw = sheet.cellW || 64, ch = sheet.cellH || 64;
    const sx = (idx % 8) * cw, sy = Math.floor(idx / 8) * ch;
    ctx.drawImage(sheet.canvas, sx, sy, cw, ch, cx - sizePx * 0.5, cy - sizePx * 0.5, sizePx, sizePx);
  } else {
    ctx.save();
    ctx.font = `${Math.round(sizePx * 0.78)}px "Segoe UI Emoji", sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#fef08a';
    ctx.fillText(emojiChar || '📦', cx, cy + 1);
    ctx.restore();
  }
}

function draw1869RatVignette(ctx, x, y, ratsCount, isGhost, withPlate = false) {
  const rInfo = window.getRatStatusInfo ? getRatStatusInfo(ratsCount) : { color: '#5c3d18', label_de: 'Ratten' };
  ctx.save();
  ctx.translate(x, y);

  if (withPlate) {
    ctx.fillStyle = isGhost ? 'rgba(6, 26, 22, 0.88)' : 'rgba(223, 196, 150, 0.92)';
    ctx.strokeStyle = isGhost ? '#10b981' : '#6e471b';
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.roundRect(-48, -17, 94, 62, 7); ctx.fill(); ctx.stroke();
  }

  ctx.fillStyle = isGhost ? 'rgba(16,185,129,0.28)' : '#8c5327';
  ctx.beginPath(); ctx.moveTo(-28, 10); ctx.quadraticCurveTo(-14, -4, 4, 6); ctx.lineTo(10, 11); ctx.lineTo(-30, 11); ctx.closePath(); ctx.fill();

  ctx.fillStyle = isGhost ? '#6ee7b7' : '#2b2118';
  ctx.beginPath(); ctx.ellipse(-2, 0, 10, 6.5, -0.2, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(-11, -4, 5.5, 4, 0.2, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(-8, -8, 3, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = ratsCount >= 8 ? '#ef4444' : '#f59e0b';
  ctx.fillRect(-13, -5, 2, 2);
  ctx.strokeStyle = isGhost ? '#34d399' : '#6b442a';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(7, 3); ctx.quadraticCurveTo(18, 10, 28, 8); ctx.stroke();

  const formatted = (Number(ratsCount) || 0).toFixed(2).replace('.', ',');
  ctx.font = 'bold 14px Georgia, serif'; ctx.textAlign = 'center';
  ctx.fillStyle = isGhost ? rInfo.color : (ratsCount >= 8 ? '#991b1b' : '#2b1806');
  ctx.fillText(formatted, -2, 26);

  ctx.font = 'bold 10px sans-serif';
  ctx.fillStyle = isGhost ? '#a7f3d0' : '#4e3210';
  ctx.fillText(tr(rInfo.label_de, rInfo.label_en), -2, 39);
  ctx.restore();
}

window.drawShipCutawayCanvas = function() {
  const cnv = document.getElementById('shipCutawayCanvas');
  if (!cnv || !window.player || !window.game) return;
  const ctx = cnv.getContext('2d');
  const W = cnv.width, H = cnv.height;

  const sel = getSelectedCutawayShip();
  if (!sel) return;
  const { ship, isFlagship } = sel;
  const clsKey = ship.clsKey || 'sloop';
  const tpl = SHIP_CLASSES[clsKey] || SHIP_CLASSES.sloop;
  const isGhost = !!(ship.isGhost || ship.isGhostShip || ship.hasGhostVisual || tpl.isGhostAppearance);
  const lookupKey = (isGhost && clsKey !== 'phantom_sloop' && clsKey !== 'dread_dutchman') ? 'dread_dutchman' : clsKey;

  const spec = DEDICATED_CUTAWAY_SPECS[lookupKey] || DEDICATED_CUTAWAY_SPECS.frigate;
  const customBg = cutawayUiState.customBgImages[lookupKey] || cutawayUiState.customBgImages[clsKey] || null;

  ctx.clearRect(0, 0, W, H);

  if (customBg) {
    ctx.drawImage(customBg, 0, 0, W, H);
  } else {
    const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
    bgGrad.addColorStop(0, isGhost ? '#091a16' : '#1b140d');
    bgGrad.addColorStop(1, isGhost ? '#05100d' : '#100b07');
    ctx.fillStyle = bgGrad; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = isGhost ? '#10b981' : '#b59157'; ctx.lineWidth = 3; ctx.strokeRect(8, 8, W - 16, H - 16);

    const fb = cutawayUiState.rawSideFallbacks[lookupKey] || cutawayUiState.rawSideFallbacks[clsKey];
    if (fb && fb.img) {
      const sw = fb.img.width * 0.5, sy = fb.img.height * fb.y0, sh = fb.img.height * (fb.y1 - fb.y0);
      ctx.drawImage(fb.img, 0, sy, sw, sh, W * 0.14, H * 0.28, W * 0.72, H * 0.54);
    }
    ctx.fillStyle = 'rgba(14, 9, 5, 0.92)'; ctx.strokeStyle = '#8b6220'; ctx.lineWidth = 2.5;
    ctx.fillRect(W * spec.x0, H * spec.y0, W * (spec.x1 - spec.x0), H * (spec.y1 - spec.y0));
    ctx.strokeRect(W * spec.x0, H * spec.y0, W * (spec.x1 - spec.x0), H * (spec.y1 - spec.y0));
  }

  const shipTitle = (ship.shipName || ship.name || td(tpl, 'name')).toUpperCase();
  ctx.save();
  ctx.fillStyle = isGhost ? 'rgba(6, 78, 59, 0.94)' : 'rgba(181, 145, 87, 0.95)';
  ctx.strokeStyle = isGhost ? '#34d399' : '#4a2f10';
  ctx.lineWidth = 2;
  const banW = Math.max(240, Math.min(460, shipTitle.length * 13 + 70));
  const banX = (W - banW) * 0.5, banY = 12;
  ctx.beginPath(); ctx.roundRect(banX, banY, banW, 28, 6); ctx.fill(); ctx.stroke();

  ctx.font = 'bold 15.5px Georgia, "Times New Roman", serif'; ctx.textAlign = 'center';
  ctx.fillStyle = isGhost ? '#ecfdf5' : '#261706';
  ctx.fillText(shipTitle, W * 0.5, banY + 19);

  const subText = getLocationSubtitle1869();
  ctx.font = 'bold 11.5px "Courier New", monospace';
  const subW = ctx.measureText(subText).width + 20;
  ctx.fillStyle = isGhost ? 'rgba(4, 22, 18, 0.80)' : 'rgba(223, 196, 150, 0.86)';
  ctx.beginPath(); ctx.roundRect((W - subW) * 0.5, 43, subW, 17, 4); ctx.fill();
  ctx.fillStyle = isGhost ? '#6ee7b7' : '#3d250b';
  ctx.fillText(subText, W * 0.5, 55);
  ctx.restore();

  const cutX = Math.round(W * spec.x0), cutW = Math.round(W * (spec.x1 - spec.x0));
  const cutY = Math.round(H * spec.y0), cutH = Math.round(H * (spec.y1 - spec.y0));

  const holdData = buildHoldSlotCells(ship, isFlagship);
  const totalSlots = Math.max(1, holdData.cap);
  let rows = spec.rows || 4;
  if (totalSlots > 115) rows = Math.max(rows, 5);
  const cols = Math.max(6, Math.ceil(totalSlots / rows));

  const cellW = cutW / cols, cellH = cutH / rows;
  const iconSz = Math.max(11, Math.min(24, Math.min(cellW, cellH) - 3));

  cutawayUiState.cellHitboxes = [];
  for (let idx = 0; idx < totalSlots; idx++) {
    const r = Math.floor(idx / cols), c = idx % cols;
    const cx = cutX + c * cellW, cy = cutY + r * cellH;
    const item = holdData.cells[idx];
    const isHovered = cutawayUiState.hoveredCell && cutawayUiState.hoveredCell.index === idx;

    if (item) {
      ctx.fillStyle = isHovered ? 'rgba(255, 215, 0, 0.36)' : (isGhost ? 'rgba(6, 48, 38, 0.55)' : 'rgba(20, 12, 6, 0.58)');
      ctx.fillRect(cx + 1.5, cy + 1.5, cellW - 3, cellH - 3);
      ctx.strokeStyle = isHovered ? '#ffd700' : (isGhost ? 'rgba(52, 211, 153, 0.65)' : 'rgba(212, 175, 55, 0.62)');
      ctx.lineWidth = isHovered ? 1.8 : 1.0;
      ctx.strokeRect(cx + 1.5, cy + 1.5, cellW - 3, cellH - 3);
      drawUiIconOnCanvas(ctx, item.icon, cx + cellW * 0.5, cy + cellH * 0.5, iconSz);
    } else {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.14)';
      ctx.fillRect(cx + 1.5, cy + 1.5, cellW - 3, cellH - 3);
      ctx.strokeStyle = isGhost ? 'rgba(52, 211, 153, 0.24)' : 'rgba(218, 176, 112, 0.28)';
      ctx.lineWidth = 0.8;
      ctx.strokeRect(cx + 1.5, cy + 1.5, cellW - 3, cellH - 3);
    }
    cutawayUiState.cellHitboxes.push({ x: cx, y: cy, w: cellW, h: cellH, index: idx, item });
  }

  cutawayUiState.slotHitboxes = [];
  const petPt = { x: Math.round(W * spec.pet[0]), y: Math.round(H * spec.pet[1]) };
  const eqPt  = { x: Math.round(W * spec.eq[0]),  y: Math.round(H * spec.eq[1]) };
  const fhPt  = { x: Math.round(W * spec.fh[0]),  y: Math.round(H * spec.fh[1]) };

  if (isFlagship) {
    const fhObj = player.figurehead && window.FIGUREHEAD_DEFS ? FIGUREHEAD_DEFS.find(f => f.id === player.figurehead) : null;
    const eqObj = player.specialEquipment && typeof SPECIAL_SHIP_EQUIPMENT !== 'undefined' ? SPECIAL_SHIP_EQUIPMENT.find(e => e.id === player.specialEquipment) : null;
    const petObj = window.getActiveShipPetDef ? getActiveShipPetDef(player) : null;

    const slotDefs = [
      { kind: 'pet',        cx: petPt.x, cy: petPt.y, label: petObj ? td(petObj, 'short') : 'Schiffstier',                 icon: petObj ? petObj.icon : '🐾', active: !!petObj },
      { kind: 'equipment',  cx: eqPt.x,  cy: eqPt.y,  label: eqObj ? td(eqObj, 'name').split(' ')[0] : 'Equipment [R]',   icon: eqObj ? '⚙️' : '🔧',          active: !!eqObj },
      { kind: 'figurehead', cx: fhPt.x,  cy: fhPt.y,  label: fhObj ? tr(fhObj.name_de, fhObj.name_en).split(' ')[0] : 'Galionsfigur', icon: fhObj ? fhObj.icon : '🔱', active: !!fhObj }
    ];

    for (const sd of slotDefs) {
      const r = 21;
      const isOpen = cutawayUiState.activeSlotPopup === sd.kind;
      ctx.save();
      ctx.fillStyle = isOpen ? '#3b2a10' : (sd.active ? '#1c2c22' : 'rgba(24, 15, 8, 0.92)');
      ctx.strokeStyle = isOpen ? '#ffd700' : (sd.active ? '#2ecc71' : '#d4af37');
      ctx.lineWidth = isOpen ? 2.6 : 2.0;
      ctx.shadowColor = 'rgba(0,0,0,0.72)'; ctx.shadowBlur = 8;
      ctx.beginPath(); ctx.arc(sd.cx, sd.cy, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.shadowBlur = 0;
      drawUiIconOnCanvas(ctx, sd.icon, sd.cx, sd.cy, 24);

      ctx.font = 'bold 10px sans-serif';
      const tw = Math.max(58, ctx.measureText(sd.label).width + 12);
      ctx.fillStyle = 'rgba(18, 12, 6, 0.92)'; ctx.strokeStyle = '#8b6220'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.roundRect(sd.cx - tw * 0.5, sd.cy + r + 2, tw, 15, 4); ctx.fill(); ctx.stroke();
      ctx.fillStyle = sd.active ? '#fde047' : '#e2d5b8'; ctx.textAlign = 'center';
      ctx.fillText(sd.label, sd.cx, sd.cy + r + 13);
      ctx.restore();

      cutawayUiState.slotHitboxes.push({ kind: sd.kind, x: sd.cx - r - 6, y: sd.cy - r - 4, w: (r + 6) * 2, h: r * 2 + 22 });
    }
  } else {
    const petObj = window.getActiveShipPetDef ? getActiveShipPetDef(ship) : null;
    const cx = petPt.x, cy = petPt.y, r = 20;
    ctx.save();
    ctx.fillStyle = petObj ? '#1c2c22' : 'rgba(24,15,8,0.90)';
    ctx.strokeStyle = petObj ? '#2ecc71' : '#d4af37'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    drawUiIconOnCanvas(ctx, petObj ? petObj.icon : '🐾', cx, cy, 22);
    ctx.restore();
    cutawayUiState.slotHitboxes.push({ kind: 'pet', x: cx - r, y: cy - r, w: r * 2, h: r * 2 });
  }

  draw1869RatVignette(ctx, 74, H - 54, ship.rats || 0, isGhost, true);

  const freeSlots = Math.max(0, Math.floor(getMaxCargo() - getCargoTotal()));
  ctx.save();
  ctx.fillStyle = isGhost ? 'rgba(6, 26, 22, 0.88)' : 'rgba(223, 196, 150, 0.92)';
  ctx.strokeStyle = isGhost ? '#10b981' : '#6e471b';
  ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.roundRect(142, H - 58, W - 168, 44, 7); ctx.fill(); ctx.stroke();

  ctx.textAlign = 'left'; ctx.font = 'bold 13px "Courier New", monospace';
  ctx.fillStyle = isGhost ? '#ecfdf5' : '#261505';
  const infoX = 154, infoY = H - 40;
  ctx.fillText(`FREIER LADERAUM (FLOTTE): ${freeSlots} PLÄTZE  (BELEGT: ${Math.ceil(getCargoTotal())} / ${getMaxCargo()})`, infoX, infoY);

  ctx.font = 'bold 11.5px sans-serif';
  if (cutawayUiState.hoveredCell && cutawayUiState.hoveredCell.item) {
    const hi = cutawayUiState.hoveredCell.item;
    ctx.fillStyle = isGhost ? '#fde047' : '#7c2d12';
    const isHeavyOrCannon = !hi.canFloat || String(hi.goodId || '').startsWith('cannon_');
    const floatHint = hi.isJettisonable
      ? (isHeavyOrCannon
          ? '⚓ Schwer/Wertvoll (sinkt sofort!) — Schutz: Alt+Klick (1×) oder Shift+Klick (5×) zum Versenken'
          : '🌊 Treibt im Wasser (5s Sperre) — Klick: 1× über Bord | Shift/Rechtsklick: 5×')
      : '⛓️ Gefangene können in Gouverneurspalästen gegen Kopfgeld übergeben werden.';
    ctx.fillText(`FACH #${cutawayUiState.hoveredCell.index + 1}: ${hi.name} (${hi.totalQty}×) — ${floatHint}`, infoX, infoY + 18);
  } else {
    ctx.fillStyle = isGhost ? '#a7f3d0' : '#4e3210';
    ctx.fillText(
      holdData.occupied === 0
        ? 'LADUNG: KEINE WAREN IM SCHIFFSKÖRPER.'
        : 'TIPP: Klicke auf ein Waren-Symbol im Rumpf, um Fracht über Bord zu werfen, oder auf die 3 runden Schiffs-Slots!',
      infoX, infoY + 18
    );
  }
  ctx.restore();
};

window.renderCutawaySlotPopupDOM = function() {
  const pop = document.getElementById('cutawaySlotPopover');
  if (!pop || !window.player || !window.game) return;
  const kind = cutawayUiState.activeSlotPopup;
  if (!kind) { pop.style.display = 'none'; pop.innerHTML = ''; return; }

  const sel = getSelectedCutawayShip();
  const isFlagship = sel ? sel.isFlagship : true;
  const escUid = (!isFlagship && sel && sel.ship) ? sel.ship.uid : null;
  const inDock = !!(window.currentPort || (window.currentBasePlot && game.hideout && game.hideout.foundedPlotId === currentBasePlot.id));

  let title = '', itemsHtml = '';
  if (kind === 'figurehead') {
    title = '🔱 Galionsfigur am Bugspriet wählen';
    const owned = player.ownedFigureheads || [];
    const list = (window.FIGUREHEAD_DEFS || []).filter(f => owned.includes(f.id) || (!f.treasureOnly && inDock));
    itemsHtml = list.length === 0
      ? `<div style="font-size:12px; color:#cbd5e1;">Noch keine Galionsfigur im Besitz. Kaufe eine in einer Schiffswerft oder finde antike Relikte auf Schatzinseln!</div>`
      : `<div class="grid-2">${list.map(fh => {
          const isOwned = owned.includes(fh.id), isEq = player.figurehead === fh.id;
          return `<button class="action-btn" style="border-color:${isEq ? '#2ecc71' : '#d4af37'}; text-align:left;" ${!isOwned && (!inDock || game.gold < (fh.cost || fh.price || 450)) ? 'disabled' : ''} onclick="buyOrEquipFigurehead('${fh.id}'); cutawayUiState.activeSlotPopup=null; renderShipInventoryModal();"><span>${fh.icon} <strong>${tr(fh.name_de, fh.name_en)}</strong><br><small style="color:#94a3b8; font-weight:normal;">${tr(fh.desc_de, fh.desc_en)}</small></span><span>${isEq ? '✓ Ablegen' : (isOwned ? 'Montieren' : (fh.cost || fh.price) + '🪙')}</span></button>`;
        }).join('')}</div>`;
  } else if (kind === 'equipment') {
    title = '⚙️ Spezial-Ausrüstung [Taste R] wählen';
    const ownedEq = player.ownedSpecialEquipment || [];
    const list = (typeof SPECIAL_SHIP_EQUIPMENT !== 'undefined' ? SPECIAL_SHIP_EQUIPMENT : []).filter(e => ownedEq.includes(e.id));
    itemsHtml = list.length === 0
      ? `<div style="font-size:12px; color:#cbd5e1;">Noch keine Spezialausrüstung erworben (in Werften der Kolonialmächte oder bei Schatzsuchen erhältlich).</div>`
      : `<div class="grid-2">${list.map(eq => {
          const isEq = player.specialEquipment === eq.id;
          return `<button class="action-btn" style="border-color:${isEq ? '#2ecc71' : '#38bdf8'}; text-align:left;" ${!inDock ? 'disabled' : ''} onclick="equipOwnedSpecialEquipment('${eq.id}'); cutawayUiState.activeSlotPopup=null; renderShipInventoryModal();"><span>⚙️ <strong>${td(eq, 'name')}</strong><br><small style="color:#94a3b8; font-weight:normal;">${td(eq, 'desc')}</small></span><span>${isEq ? '✓ Ausbauen' : (inDock ? 'Einbauen' : '🔒 Dock')}</span></button>`;
        }).join('')}</div>`;
  } else if (kind === 'pet') {
    title = '🐾 Schiffstier an Bord wählen';
    const canBuyHere = !!(window.currentPort || window.currentVillage);
    itemsHtml = `<div class="grid-2">${(window.SHIP_PET_DEFS || []).map(pet => {
      const owned = (player.ownedPets || []).includes(pet.id);
      const targetShip = escUid ? sel.ship : player;
      const isEq = targetShip && targetShip.activePet === pet.id;
      return `<button class="action-btn" style="border-color:${isEq ? '#2ecc71' : '#f59e0b'}; text-align:left;" ${!owned && (!canBuyHere || game.gold < pet.price) ? 'disabled' : ''} onclick="buyOrEquipShipPet('${pet.id}', ${escUid ? `'${escUid}'` : 'null'}); cutawayUiState.activeSlotPopup=null; renderShipInventoryModal();"><span>${pet.icon} <strong>${td(pet, 'name')}</strong><br><small style="color:#94a3b8; font-weight:normal;">${td(pet, 'desc')}</small></span><span>${isEq ? '✓ An Land/Korb' : (owned ? 'Zuweisen' : (canBuyHere ? pet.price + '🪙' : '🔒 Hafen/Dorf'))}</span></button>`;
    }).join('')}</div>`;
  }

  pop.style.display = 'block';
  pop.innerHTML = `<div class="card-box" style="margin-top:8px; background:#0b131d; border:2px solid #ffd700; box-shadow:0 12px 32px rgba(0,0,0,0.85);"><div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;"><div class="card-title">${title}</div><button class="sm-btn" onclick="cutawayUiState.activeSlotPopup=null; renderCutawaySlotPopupDOM(); drawShipCutawayCanvas();">✖ Schließen</button></div>${itemsHtml}</div>`;
};

window.bindShipCutawayCanvasEvents = function() {
  const cnv = document.getElementById('shipCutawayCanvas');
  if (!cnv || cnv._cutawayBound) return;
  cnv._cutawayBound = true;

  const getCanvasCoords = (ev) => {
    const rect = cnv.getBoundingClientRect();
    return {
      mx: (ev.clientX - rect.left) * (cnv.width / Math.max(1, rect.width)),
      my: (ev.clientY - rect.top) * (cnv.height / Math.max(1, rect.height))
    };
  };

  cnv.addEventListener('mousemove', ev => {
    const { mx, my } = getCanvasCoords(ev);
    const overSlot = cutawayUiState.slotHitboxes.some(s => mx >= s.x && mx <= s.x + s.w && my >= s.y && my <= s.y + s.h);
    let foundCell = null;
    for (const c of cutawayUiState.cellHitboxes) {
      if (mx >= c.x && mx <= c.x + c.w && my >= c.y && my <= c.y + c.h) { foundCell = c; break; }
    }
    cnv.style.cursor = (overSlot || (foundCell && foundCell.item && foundCell.item.isJettisonable)) ? 'pointer' : 'default';
    const prevIdx = cutawayUiState.hoveredCell ? cutawayUiState.hoveredCell.index : -1;
    const nextIdx = foundCell ? foundCell.index : -1;
    if (prevIdx !== nextIdx) { cutawayUiState.hoveredCell = foundCell; drawShipCutawayCanvas(); }
  });

  cnv.addEventListener('mouseleave', () => {
    if (cutawayUiState.hoveredCell) { cutawayUiState.hoveredCell = null; drawShipCutawayCanvas(); }
  });

  const handleInteract = (ev, forceFive = false) => {
    const { mx, my } = getCanvasCoords(ev);
    if (my >= 12 && my <= 44 && mx >= cnv.width * 0.28 && mx <= cnv.width * 0.72) {
      const sel = getSelectedCutawayShip();
      if (sel && window.promptRenameShip) promptRenameShip(sel.isFlagship ? null : sel.ship.uid);
      return;
    }
    for (const s of cutawayUiState.slotHitboxes) {
      if (mx >= s.x && mx <= s.x + s.w && my >= s.y && my <= s.y + s.h) {
        SoundFX.play('card'); toggleCutawaySlotPopup(s.kind); drawShipCutawayCanvas(); return;
      }
    }
    for (const c of cutawayUiState.cellHitboxes) {
      if (mx >= c.x && mx <= c.x + c.w && my >= c.y && my <= c.y + c.h) {
        if (c.item && c.item.isJettisonable && window.jettisonCargoFromHold) {
          const isProtectedHeavy = (c.item.canFloat === false) || String(c.item.goodId || '').startsWith('cannon_');
          if (isProtectedHeavy && !ev.altKey && !ev.shiftKey) {
            if (window.SoundFX) SoundFX.play('card');
            logEvent(`🔒 Fehlklick-Schutz: „${c.item.name}“ versinkt sofort! Halte [Alt+Klick] (1×) oder [Shift+Klick] (5×) gedrückt, um schwere/wertvolle Güter über Bord zu werfen.`);
            return;
          }
          const qty = ev.shiftKey ? 5 : (ev.altKey ? 1 : (forceFive ? 5 : 1));
          jettisonCargoFromHold(c.item.goodId, qty);
        }
        return;
      }
    }
  };

  cnv.addEventListener('click', ev => handleInteract(ev, false));
  cnv.addEventListener('contextmenu', ev => { ev.preventDefault(); handleInteract(ev, true); });
};

window.renderShipCutawaySectionHTML = function() {
  const sel = getSelectedCutawayShip();
  const activeId = sel && !sel.isFlagship ? sel.ship.uid : 'flagship';
  const fleet = player.fleet || [];

  return `
    <div style="margin-bottom:12px;">
      <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:6px;">
        <div style="display:flex; gap:6px; flex-wrap:wrap;">
          <button class="sm-btn" style="padding:5px 12px; font-size:12px; ${activeId === 'flagship' ? 'background:#d4af37; color:#000; border-color:#fef08a;' : ''}"
            onclick="selectCutawayVessel('flagship')">
            ⚓ Flaggschiff: ${escapeHtml(player.shipName || 'Flaggschiff')} (${Math.ceil(player.hull)}/${player.maxHull} HP)
          </button>
          ${fleet.map((esc, idx) => `
            <button class="sm-btn" style="padding:5px 12px; font-size:12px; ${activeId === esc.uid ? 'background:#38bdf8; color:#000; border-color:#e0f2fe;' : 'border-color:#38bdf8; color:#bae6fd;'}"
              onclick="selectCutawayVessel('${esc.uid}')">
              ⛵ Begleitschiff #${idx + 1}: ${escapeHtml(esc.name)} (${Math.ceil(esc.hull)}/${esc.maxHull} HP)
            </button>
          `).join('')}
        </div>
        <div style="font-size:11.5px; color:#fde047;">
          🖱️ <strong>Laderaum:</strong> Klick = 1× (Shift/Rechtsklick = 5×) • 🔒 Schwere Güter/Kanonen: <strong>Alt+Klick</strong> (1×) / <strong>Shift+Klick</strong> (5×) &nbsp;|&nbsp; ✒️ Namensschild = Umbenennen
        </div>
      </div>

      <canvas id="shipCutawayCanvas" width="1056" height="448"
        style="width:100%; height:auto; display:block; border-radius:8px; border:2.5px solid #8b6220; box-shadow:0 10px 28px rgba(0,0,0,0.8);"></canvas>

      <div id="cutawaySlotPopover" style="display:none;"></div>
    </div>
  `;
};
