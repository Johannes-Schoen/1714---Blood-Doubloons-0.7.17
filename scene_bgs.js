// ============================================================================
// scene_bgs.js - Atmosphärische 1714-Gebäude-, Palast- & Expeditions-Hintergründe
//                20 handgemalte Ölgemälde-Szenerien (5× 2x2-Atlanten) mit
//                Nationen-Varianten (lädt direkt die lokalen Bilddateien!)
// ============================================================================

window.SCENE_BG_ATLASES = {
  taverns:     { files: ['bg_taverns.jpg', 'bg_taverns.png', 'bg_taverns.jpeg', 'bg_taverns.jfif'], url: 'bg_taverns.jpg' },
  palaces:     { files: ['bg_palaces.jpg', 'bg_palaces.png', 'bg_palaces.jpeg', 'bg_palaces.jfif'], url: 'bg_palaces.jpg' },
  districts:   { files: ['bg_port_districts.jpg', 'bg_port_districts.png', 'bg_port_districts.jpeg', 'bg_port_districts.jfif'], url: 'bg_port_districts.jpg' },
  specials:    { files: ['bg_specials.jpg', 'bg_specials.png', 'bg_specials.jpeg', 'bg_specials.jfif'], url: 'bg_specials.jpg' },
  expeditions: { files: ['bg_expeditions.jpg', 'bg_expeditions.png', 'bg_expeditions.jpeg', 'bg_expeditions.jfif'], url: 'bg_expeditions.jpg' }
};

// Prüft die vorhandenen Dateiendungen im Spielordner und cached die gefundene Datei
(function preloadLocalSceneAtlases() {
  Object.values(window.SCENE_BG_ATLASES).forEach(entry => {
    let idx = 0;
    const probe = new Image();
    probe.onload = () => {
      entry.url = entry.files[idx];
    };
    probe.onerror = () => {
      idx++;
      if (idx < entry.files.length) {
        probe.src = entry.files[idx];
      } else {
        entry.url = null;
      }
    };
    probe.src = entry.files[0];
  });
})();

// Alle 20 Szenen-Definitionen (quad: 0=Oben-Links, 1=Oben-Rechts, 2=Unten-Links, 3=Unten-Rechts)
window.SCENE_DEFS = {
  // TAVERNEN & KAPITÄNSRAT
  tavern_pirates:  { atlas: 'taverns', quad: 0, tint: 'rgba(14, 10, 7, 0.58)',  label_de: 'Freibeuter-Spelunke & Heuerbank', label_en: 'Buccaneer Shanty Tavern' },
  tavern_spain:    { atlas: 'taverns', quad: 1, tint: 'rgba(16, 11, 7, 0.56)',  label_de: 'Koloniale Posada & Innenhof', label_en: 'Spanish Colonial Posada' },
  tavern_colonial: { atlas: 'taverns', quad: 2, tint: 'rgba(14, 10, 8, 0.58)',  label_de: 'Hafenschenke & Seemannskamin', label_en: 'Harbour Alehouse & Hearth' },
  gov_pirates:     { atlas: 'taverns', quad: 3, tint: 'rgba(10, 13, 18, 0.58)', label_de: 'Kapitänsrat der Brüder der Küste', label_en: 'Brethren of the Coast War-Room' },

  // GOUVERNEURSPALÄSTE DER KOLONIALMÄCHTE
  gov_spain:       { atlas: 'palaces', quad: 0, tint: 'rgba(14, 12, 10, 0.62)', label_de: 'Palast des spanischen Vizekönigs', label_en: 'Palace of the Spanish Viceroy' },
  gov_england:     { atlas: 'palaces', quad: 1, tint: 'rgba(14, 10, 10, 0.60)', label_de: 'Georgianische Admiralität der Krone', label_en: 'Royal Georgian Admiralty Hall' },
  gov_france:      { atlas: 'palaces', quad: 2, tint: 'rgba(12, 15, 22, 0.62)', label_de: 'Salon des königlichen Gouverneurs', label_en: 'French Governor’s Rococo Salon' },
  gov_merchant:    { atlas: 'palaces', quad: 3, tint: 'rgba(11, 15, 20, 0.60)', label_de: 'Rats- & Kompaniesaal der Handelsflotte', label_en: 'WIC & Nordic Council Chamber' },

  // WERFTEN, WARENKONTOR & RÜSTKAMMER
  shipyard_stone:  { atlas: 'districts', quad: 0, tint: 'rgba(9, 15, 23, 0.62)',  label_de: 'Koloniales Trockendock & Schiffswerft', label_en: 'Colonial Stone Drydock' },
  shipyard_beach:  { atlas: 'districts', quad: 1, tint: 'rgba(9, 16, 22, 0.60)',  label_de: 'Tropische Kielhol-Bucht & Strandwerft', label_en: 'Careenage Beach Cove' },
  market_kontor:   { atlas: 'districts', quad: 2, tint: 'rgba(12, 13, 16, 0.60)', label_de: 'Koloniales Warenkontor & Zollgewölbe', label_en: 'Merchant Counting House & Vault' },
  armory_foundry:  { atlas: 'districts', quad: 3, tint: 'rgba(14, 10, 9, 0.58)',  label_de: 'Geschützgießerei & Waffenkammer', label_en: 'Naval Cannon Foundry & Armory' },

  // DÖRFER, GEISTER-ENKLAVE & SCHATZEXPEDITIONEN
  village_fishing: { atlas: 'specials', quad: 0, tint: 'rgba(7, 16, 22, 0.58)',   label_de: 'Karibisches Küsten- & Fischerdorf', label_en: 'Caribbean Fishing Village' },
  village_voodoo:  { atlas: 'specials', quad: 1, tint: 'rgba(10, 6, 18, 0.56)',   label_de: 'Nebelmoor & Loa-Altar von Bois-Caïman', label_en: 'Misty Bayou of Bois-Caïman' },
  ghost_enclave:   { atlas: 'specials', quad: 2, tint: 'rgba(3, 16, 14, 0.56)',   label_de: 'Schiffswrack-Grotte der Verdammten', label_en: 'Shipwreck Cavern of the Damned' },
  exp_maya_temple: { atlas: 'specials', quad: 3, tint: 'rgba(9, 14, 10, 0.56)',   label_de: 'Überwucherter Stufentempel im Urwald', label_en: 'Overgrown Jungle Step-Temple' },

  colony_cove:     { atlas: 'expeditions', quad: 0, tint: 'rgba(12, 11, 16, 0.56)', label_de: 'Befestigte Freibeuter-Koloniebucht', label_en: 'Fortified Colony Cove' },
  exp_shipwreck:   { atlas: 'expeditions', quad: 1, tint: 'rgba(6, 16, 22, 0.56)',  label_de: 'Gezeitengrotte des Schatzgaleonen-Wracks', label_en: 'Tidal Grotto of the Sunken Galleon' },
  exp_catacombs:   { atlas: 'expeditions', quad: 2, tint: 'rgba(10, 9, 11, 0.54)',  label_de: 'Fackelerleuchtete Festungs-Katakomben', label_en: 'Torchlit Fortress Catacombs' },
  exp_goldmine:    { atlas: 'expeditions', quad: 3, tint: 'rgba(10, 14, 12, 0.58)', label_de: 'Nebelschlucht & Verlassene Goldmine', label_en: 'Misty Gorge & Abandoned Goldmine' }
};

window.applySceneBackgroundToModal = function(overlayId, sceneKey) {
  const ov = document.getElementById(overlayId);
  if (!ov) return null;
  const card = ov.querySelector('.modal-card');
  const def = window.SCENE_DEFS[sceneKey];
  if (!card || !def) return null;
  const atlasObj = window.SCENE_BG_ATLASES[def.atlas];
  if (!atlasObj || !atlasObj.url) {
    card.classList.remove('scene-backed');
    card.style.backgroundImage = '';
    return def;
  }

  const posX = (def.quad % 2) === 0 ? '0%' : '100%';
  const posY = def.quad < 2 ? '0%' : '100%';

  card.classList.add('scene-backed');
  card.style.backgroundImage = `linear-gradient(180deg, ${def.tint} 0%, rgba(7, 12, 20, 0.76) 55%, rgba(6, 10, 17, 0.88) 100%), url("${atlasObj.url}")`;
  card.style.backgroundSize = '100% 100%, 200% 200%';
  card.style.backgroundPosition = `0% 0%, ${posX} ${posY}`;
  return def;
};

// Ermittelt automatisch die passende Nationen- & Gebäude-Szene für jeden Hafen-Tab!
window.resolvePortSceneKey = function(port, tabKey) {
  const fac = (port && port.faction) || 'pirates';
  if (tabKey === 'shipyard') {
    return (fac === 'pirates' || (port && !port.hasLighthouse && port.maxFortHp < 2900)) ? 'shipyard_beach' : 'shipyard_stone';
  }
  if (tabKey === 'armory') return 'armory_foundry';
  if (tabKey === 'market') return 'market_kontor';
  if (tabKey === 'tavern') {
    if (fac === 'pirates') return 'tavern_pirates';
    if (fac === 'spain' || fac === 'france') return 'tavern_spain';
    return 'tavern_colonial';
  }
  if (tabKey === 'gov') {
    if (fac === 'spain') return 'gov_spain';
    if (fac === 'england') return 'gov_england';
    if (fac === 'france') return 'gov_france';
    if (fac === 'netherlands' || fac === 'denmark') return 'gov_merchant';
    return 'gov_pirates';
  }
  return 'shipyard_stone';
};
