// ============================================================================
// psychotest.js - Mehrsprachige Seemanns-Prüfung (DE/EN/ES/FR),
//                 Nationen- & Geister-Schiffsequipment (alle 6 Fraktionen!),
//                 Dynamischer Markt, High-Stakes Blackjack & Zilch (Fluch & Segen)
// ============================================================================

const SPECIAL_SHIP_EQUIPMENT = [
  {
    id: 'powder_barrels',
    name: 'Schwimmende Sprengstofffässer', name_en: 'Floating Powder Barrels', name_es: 'Barriles Explosivos Flotantes', name_fr: 'Barils de Poudre Flottants',
    faction: 'pirates', availablePorts: ['nassau', 'tortuga', 'providencia', 'inagua'], cost: 380,
    desc: 'Piraten-Erfindung: Wirft mit Taste [R] ein brennendes Pulverfass ins Kielwasser ab (12s Abklingzeit), das Verfolger schwer beschädigt und verlangsamt!',
    desc_en: 'Pirate invention: Press [R] to drop a burning powder keg into your wake (12s cooldown) to heavily damage and slow pursuers!',
    desc_es: 'Invento pirata: ¡Pulsa [R] para soltar un barril ardiente en tu estela (12s recarga) que daña y frena a perseguidores!',
    desc_fr: 'Invention pirate: Appuyez sur [R] pour larguer un baril ardent dans votre sillage (12s recharge)!',
    mods: {}
  },
  {
    id: 'bow_chasers',
    name: 'Schwere Bug-Jagdkanone', name_en: 'Heavy Bow Chaser', name_es: 'Cañón de Caza de Proa', name_fr: 'Canon de Chasse de Proue',
    faction: 'england', availablePorts: ['portroyal', 'antigua', 'bridgetown', 'stkitts'], cost: 460,
    desc: 'Royal-Navy-Jagdgeschütz im Bug: Feuert mit Taste [R] direkt nach vorn (profitiert voll von deinen Geschütz-Upgrades und Kanonen!).',
    desc_en: 'Royal Navy bow gun: Press [R] to fire straight ahead (scales with your reload upgrades and equipped cannons!).',
    desc_es: 'Cañón de proa de la Royal Navy: ¡Pulsa [R] para disparar hacia adelante (mejora con tus cañones)!',
    desc_fr: 'Canon de proue Royal Navy: Appuyez sur [R] pour tirer droit devant!',
    mods: { damageMult: 0.06 }
  },
  {
    id: 'french_studsails',
    name: 'Französische Leesegel & Kupferbeschlag', name_en: 'French Studding Sails & Coppering', name_es: 'Alas Francesas y Forro de Cobre', name_fr: 'Bonnettes Françaises & Doublage Cuivre',
    faction: 'france', availablePorts: ['portauprince', 'martinique', 'guadeloupe', 'leogane'], cost: 420,
    desc: 'Französische Schiffbaukunst: +10% Segelgeschwindigkeit, +12% Ruder-Wendigkeit und Taste [R] gibt einen kurzen Wind-Sprintschub!',
    desc_en: 'French naval engineering: +10% speed, +12% rudder agility and [R] grants a rapid wind sprint boost!',
    desc_es: 'Ingeniería francesa: +10% velocidad, +12% giro y [R] otorga un impulso rápido de viento.',
    desc_fr: 'Ingénierie française: +10% vitesse, +12% barre et [R] donne une accélération rapide!',
    mods: { speedMult: 0.10, turnMult: 0.12 }
  },
  {
    id: 'spanish_bulkheads',
    name: 'Spanische Schatzkammer-Spanten', name_en: 'Spanish Treasure Bulkheads', name_es: 'Mamparos del Tesoro Español', name_fr: 'Cloisons aux Trésors Espagnoles',
    faction: 'spain', availablePorts: ['havanna', 'cartagena', 'sanjuan', 'portobelo', 'campeche'], cost: 450,
    desc: 'Massiver Galeonen-Ausbau: +110 Max. Rumpf-HP, +30 Frachtraum und -40% Sturmschaden.',
    desc_en: 'Reinforced galleon framing: +110 Max Hull HP, +30 cargo space and -40% storm damage.',
    desc_es: 'Refuerzo de galeón: +110 PV Casco Máx., +30 bodega y -40% daño de tormenta.',
    desc_fr: 'Renfort de galion: +110 PV Coque Max, +30 cale et -40% dégâts de tempête.',
    mods: { hullBonus: 110, cargoBonus: 30 }
  },
  {
    id: 'dutch_cargo_crane',
    name: 'Niederländischer WIC-Ladekran', name_en: 'Dutch WIC Salvage Crane', name_es: 'Grúa de Carga WIC Holandesa', name_fr: 'Palan de Charge WIC Néerlandais',
    faction: 'netherlands', availablePorts: ['willemstad', 'nieuw_middelburg', 'oranjestad_reef'], cost: 410,
    desc: 'Kaufmanns-Mechanik der WIC: +22 Frachtraum, +6% Handelspreise & Taste [R] zieht sämtliches Treibgut im Umkreis von 560px sofort an Bord!',
    desc_en: 'WIC merchant engineering: +22 cargo space, +6% trade prices & [R] hauls all flotsam within 560px straight aboard!',
    desc_es: 'Ingeniería mercante WIC: +22 bodega, +6% precios y [R] recoge todo resto flotante en 560px al instante.',
    desc_fr: 'Ingénierie WIC: +22 cale, +6% prix & [R] hisse immédiatement toutes les épaves à moins de 560px!',
    mods: { cargoBonus: 22, tradeBonus: 0.06 }
  },
  {
    id: 'danish_oak_swivels',
    name: 'Dänisch-Norwegische Drehbasse-Batterie', name_en: 'Danish-Norwegian Swivel Battery', name_es: 'Batería de Pedreros Danesa', name_fr: 'Batterie de Pierriers Danoise',
    faction: 'denmark', availablePorts: ['charlotte_amalie', 'christiansvaern'], cost: 440,
    desc: 'Nordische Reling-Geschütze & Eichenschild: +45 Max. Rumpf-HP, +10% Enter-Fernkampf & Taste [R] feuert eine 360°-Schrotsalve gegen nahe Feinde!',
    desc_en: 'Nordic rail guns & oak bulwarks: +45 Max Hull HP, +10% boarding ranged & [R] fires a 360° grape-shot blast!',
    desc_es: 'Pedreros nórdicos: +45 PV Casco, +10% fuego de abordaje y [R] dispara metralla en 360°.',
    desc_fr: 'Pierriers nordiques: +45 PV Coque, +10% tir d’abordage & [R] tire une salve à 360°!',
    mods: { hullBonus: 45, boardingRangedBonus: 0.10 }
  },
  {
    id: 'boarding_grapnels',
    name: 'Schwere Enterhaken & Sturmbrücken', name_en: 'Heavy Grappling Irons & Bridges', name_es: 'Garfios Pesados y Pasarelas', name_fr: 'Grappins Lourds & Passerelles',
    faction: 'pirates', availablePorts: ['tortuga', 'nassau', 'santodomingo', 'cayman'], cost: 390,
    desc: 'Erhöht die Enter-Reichweite [B] um 45%, +15% Nahkampfkraft im Entergefecht und -0.5s Rüstzeit.',
    desc_en: 'Increases boarding range [B] by 45%, +15% boarding melee power and -0.5s mode switch.',
    desc_es: 'Aumenta el alcance de abordaje [B] un 45%, +15% combate cuerpo a cuerpo y -0.5s cambio de modo.',
    desc_fr: 'Augmente la portée d’abordage [B] de 45%, +15% mêlée et -0.5s transition.',
    mods: { boardingMeleeBonus: 0.15, modeSwitchSec: -0.5 }
  },
  {
    id: 'ghost_lantern',
    name: 'Seelenfeuer-Geisterlaterne', name_en: 'Soulfire Ghost Lantern', name_es: 'Linterna Fantasma de Fuego de Almas', name_fr: 'Lanterne Spectrale Feu-d’Âme',
    faction: 'pirates', enclaveOnly: true, availablePorts: [], cost: 880,
    desc: 'Nur in der Geister-Enklave! +25% Sichtweite nachts & Taste [R] entfesselt einen Geisterfeuer-Schockring (setzt nahe Feinde in Grünes Feuer)!',
    desc_en: 'Ghost Enclave relic! +25% sight range & [R] unleashes a spectral shockwave igniting nearby foes with Green Ghost Fire!',
    desc_es: '¡Reliquia del Enclave! +25% visión y [R] desata un anillo espectral que prende Fuego Fantasma Verde.',
    desc_fr: 'Relique de l’Enclave! +25% vue & [R] libère une onde spectrale allumant un Feu Spectral Vert!',
    mods: { sightMult: 0.25, damageMult: 0.08 }
  },
  {
    id: 'eq_greek_fire',
    name: 'Byzantinischer Pech- & Feuerwerfer', name_en: 'Byzantine Greek-Fire Siphon',
    faction: 'pirates', treasureOnly: true, availablePorts: [], cost: 950,
    desc: 'Schatz-Relikt! +10% Kanonenschaden & Taste [R] schleudert flüssiges Griechisches Feuer auf nahe Verfolger (<320px: sofortiger schwerer Deckbrand & -65 Rumpf-HP)!',
    desc_en: 'Treasure Relic! +10% cannon damage & [R] hurls liquid Greek Fire onto nearby foes (<320px: instant heavy deck blaze & -65 Hull HP)!',
    mods: { damageMult: 0.10 }
  },
  {
    id: 'eq_smuggler_keel',
    name: 'Schmugglers Geheimboden & Bleikiel', name_en: 'Smuggler’s False Hold & Lead Keel',
    faction: 'pirates', treasureOnly: true, availablePorts: [], cost: 920,
    desc: 'Schatz-Relikt! +42 versteckter Frachtraum, +9% Segeltempo, +10% Wendigkeit & Taste [R] zündet eine dichte Rauchwand + Fluchtsprint!',
    desc_en: 'Treasure Relic! +42 hidden cargo hold, +9% speed, +10% turn & [R] deploys a dense smoke screen + escape sprint!',
    mods: { cargoBonus: 42, speedMult: 0.09, turnMult: 0.10 }
  },
  {
    id: 'eq_corsair_ram',
    name: 'Kaltgeschmiedeter Korsaren-Rammsporn', name_en: 'Cold-Forged Corsair Iron Ram',
    faction: 'pirates', treasureOnly: true, availablePorts: [], cost: 980,
    desc: 'Schatz-Relikt! +95 Max. Rumpf-HP, +70% vernichtender Rammschaden (-65% Eigenschaden beim Rammen) & Taste [R] startet einen wuchtigen Ramm-Vorstoß!',
    desc_en: 'Treasure Relic! +95 Max Hull HP, +70% devastating ram damage (-65% self-damage) & [R] triggers a ferocious ramming surge!',
    mods: { hullBonus: 95, boardingMeleeBonus: 0.12 }
  }
];
window.SPECIAL_SHIP_EQUIPMENT = SPECIAL_SHIP_EQUIPMENT;

window.getPortProductionBuildings = function(port) {
  if (!port || typeof PORT_PRODUCTION_BUILDINGS === 'undefined') return [];
  return (port.productionBuildings || []).map(bid => PORT_PRODUCTION_BUILDINGS[bid]).filter(Boolean);
};

window.getPortGoodProductionDef = function(port, goodId) {
  if (!port || !goodId) return null;
  const list = getPortProductionBuildings(port);
  return list.find(b => b.produces && b.produces.includes(goodId)) || null;
};

window.isPortProductionDisrupted = function(port) {
  if (!port) return false;
  if (port.fortHp !== undefined && port.fortHp <= 0) return true;
  if ((port.productionDisruptedDays || 0) > 0) return true;
  if (port.maxFortHp > 0 && port.fortHp < port.maxFortHp * 0.48) return true;
  return false;
};

window.getPortLocalShipyardProdDiscount = function(port) {
  if (!port || isPortProductionDisrupted(port)) return 0;
  let bonus = 0;
  for (const b of getPortProductionBuildings(port)) {
    if (b.shipyardRepairDisc) bonus += b.shipyardRepairDisc;
  }
  return Math.min(0.16, bonus);
};

window.initDynamicMarkets = function() {
  PORTS.forEach((port, idx) => {
    port.marketStock = {};
    port.marketPricePressure = {};
    port.productionDisruptedDays = 0;
    port.tavernCrewAvail = 7 + (idx % 6) * 2;
    port.maxTavernCrew = 14;
    port.tavernRoundBought = false;
    port.sharkLoanTaken = false;
    port.bigWinsToday = 0;
    port._gambleDay = 0;

    GOODS.forEach((g, gIdx) => {
      const prodDef = getPortGoodProductionDef(port, g.id);
      if (g.enclaveOnly) {
        port.marketStock[g.id] = -1;
      } else if (g.isCannon) {
        const foundryBoost = prodDef ? 6 : 0;
        if (port.faction === 'pirates') {
          port.marketStock[g.id] = g.cannonTier <= 1 ? (6 + (idx % 4) * 2 + foundryBoost) : (g.cannonTier === 2 ? 4 : -1);
        } else {
          if (g.cannonTier === 0) port.marketStock[g.id] = 14 + foundryBoost;
          else if (g.cannonTier === 1) port.marketStock[g.id] = 10 + foundryBoost;
          else if (g.cannonTier === 2) port.marketStock[g.id] = ((port.maxFortHp >= 4800 || port.exports.includes(g.id)) ? 8 : 4) + Math.floor(foundryBoost * 0.7);
          else port.marketStock[g.id] = (port.maxFortHp >= 6400 || port.exports.includes(g.id)) ? (6 + Math.floor(foundryBoost * 0.5)) : -1;
        }
      } else if (g.isOverseasLuxury) {
        if (port.exports.includes(g.id) || port.faction === 'netherlands' || port.maxFortHp >= 6400) {
          port.marketStock[g.id] = port.exports.includes(g.id) ? (22 + (idx % 4) * 3) : (10 + (idx % 3) * 3);
        } else if (port.imports.includes(g.id)) {
          port.marketStock[g.id] = 5 + (idx % 4) * 2;
        } else {
          port.marketStock[g.id] = (idx % 3 === 0) ? 6 : -1;
        }
      } else if (prodDef) {
        const maxS = prodDef.maxStock || 75;
        port.marketStock[g.id] = Math.round(maxS * (0.82 + ((idx * 7 + gIdx * 3) % 15) * 0.012));
      } else if (g.isSupply || port.exports.includes(g.id) || port.imports.includes(g.id)) {
        port.marketStock[g.id] = port.exports.includes(g.id) ? 38 : (g.isSupply ? 24 : 16);
      } else {
        const hash = (idx * 17 + gIdx * 31) % 10;
        port.marketStock[g.id] = hash < 4 ? -1 : (10 + hash * 2);
      }
      port.marketPricePressure[g.id] = 1.0;
    });
  });
};

window.updateDailyPortProductionAndMarkets = function() {
  if (typeof PORTS === 'undefined') return;
  PORTS.forEach((p, pIdx) => {
    p.tavernRoundBought = false;
    p.sharkLoanTaken = false;
    if (p.tavernCrewAvail !== undefined && p.tavernCrewAvail < (p.maxTavernCrew || 14) && Math.random() < 0.35) {
      p.tavernCrewAvail++;
    }
    if ((p.productionDisruptedDays || 0) > 0 && p.fortHp > 0) {
      p.productionDisruptedDays = Math.max(0, p.productionDisruptedDays - 1);
    }

    const disrupted = isPortProductionDisrupted(p);
    p.marketStock = p.marketStock || {};
    p.marketPricePressure = p.marketPricePressure || {};

    GOODS.forEach(g => {
      if (g.enclaveOnly) return;
      const prodDef = getPortGoodProductionDef(p, g.id);
      const targetPressure = (disrupted && (prodDef || g.isSupply)) ? 1.32 : 1.0;
      const curPr = p.marketPricePressure[g.id] || 1.0;
      const relaxSpeed = (prodDef && !disrupted) ? 0.16 : 0.08;
      p.marketPricePressure[g.id] = Math.round((curPr + (targetPressure - curPr) * relaxSpeed) * 1000) / 1000;

      if (p.marketStock[g.id] === -1 && !prodDef) return;

      if (prodDef) {
        if (!disrupted) {
          let cap = prodDef.maxStock || 75;
          let dailyAdd = prodDef.dailyOutput || 5;
          if (g.isCannon) {
            if (g.cannonTier >= 3 && p.maxFortHp < 6400 && !p.exports.includes(g.id)) return;
            if (g.cannonTier === 2 && p.faction === 'pirates') cap = 6;
            else cap = Math.max(8, Math.round((prodDef.maxStock || 18) - g.cannonTier * 3));
            dailyAdd = g.cannonTier <= 1 ? 2 : 1;
          }
          const curS = Math.max(0, p.marketStock[g.id] || 0);
          if (curS < cap) p.marketStock[g.id] = Math.min(cap, curS + dailyAdd);
        }
      } else if (g.isOverseasLuxury) {
        if (!disrupted && (p.exports.includes(g.id) || p.faction === 'netherlands') && (p.marketStock[g.id] || 0) < 26 && Math.random() < 0.45) {
          p.marketStock[g.id] = Math.min(30, (p.marketStock[g.id] || 0) + 2 + (pIdx % 2));
        }
      } else if (!disrupted && p.marketStock[g.id] >= 0 && p.marketStock[g.id] < 24) {
        if (Math.random() < (g.isSupply ? 0.75 : 0.45)) {
          p.marketStock[g.id] = Math.min(32, p.marketStock[g.id] + 1);
        }
      }
    });
  });
};

const PSYCHO_QUESTIONS_POOL = [
  {
    q: 'Ein schwerer Orkan hat dein Schiff vor den Bahamas fast zerschmettert. Als der Morgen graut, treibt ein leckgeschlagenes spanisches Handelsschiff vorbei. Dein Befehl?',
    q_en: 'A fierce hurricane off the Bahamas nearly shattered your ship. At dawn, a leaking Spanish merchantman drifts past. Your order?',
    q_es: 'Un feroz huracán frente a las Bahamas casi destroza tu barco. Al amanecer, pasa un mercante español haciendo agua. ¿Tu orden?',
    q_fr: 'Un ouragan près des Bahamas a presque brisé votre navire. À l’aube, un navire marchand espagnol prenant l’eau dérive. Votre ordre?',
    answers: [
      { text: '„Stückpforten auf! Wir schießen ihnen das Ruder weg und nehmen ihre Ladung!“', text_en: '"Open gunports! Shoot away their rudder and seize their cargo!"', text_es: '«¡Abrid portas! ¡Destrozad su timón y tomad su carga!»', text_fr: '«Ouvrez les sabords! Brisez leur gouvernail et prenez la cargaison!»', skill: 'gunnery', traitHint: 'bloodthirsty' },
      { text: '„Enterhaken bereithalten! Längsseits gehen und mit blankem Säbel rübersetzen!“', text_en: '"Ready grappling hooks! Come alongside with drawn cutlasses!"', text_es: '«¡Garfios listos! ¡Abordemos con el sable en mano!»', text_fr: '«Grappins prêts! À l’abordage sabre au clair!»', skill: 'leadership', traitHint: 'bloodthirsty' },
      { text: '„Signalflagge setzen: Wir helfen beim Pumpen – gegen die Hälfte ihrer Silberkisten!“', text_en: '"Hoist signal flags: We help pump water in exchange for half their silver!"', text_es: '«¡Izad bandera: ayudamos a achicar a cambio de la mitad de su plata!»', text_fr: '«Hissez le signal: nous aidons aux pompes contre la moitié de leur argent!»', skill: 'commerce', traitHint: 'silver_tongue' },
      { text: '„Kompass und Lot prüfen! Wir nutzen den Wind, um vor ihnen Nassau zu erreichen.“', text_en: '"Check compass and lead line! Ride the wind to reach Nassau ahead of them."', text_es: '«¡Revisad brújula y sonda! Usemos el viento para llegar antes a Nasáu.»', text_fr: '«Vérifiez boussole et sonde! Profitons du vent pour rallier Nassau.»', skill: 'seamanship', traitHint: 'cartographer' }
    ]
  },
  {
    q: 'In der Taverne von Tortuga bricht ein Streit über die Prisenbeute aus. Ein vernarbter Kanonier zieht sein Messer.',
    q_en: 'In Tortuga’s tavern, a brawl erupts over prize money. A scarred gunner draws his knife.',
    q_es: 'En la taberna de Tortuga estalla una disputa por el botín. Un artillero saca su cuchillo.',
    q_fr: 'Dans la taverne de la Tortue, une querelle éclate pour le butin. Un canonnier tire son couteau.',
    answers: [
      { text: 'Ich entwaffne ihn mit dem Pistolenknauf und sorge für eiserne Disziplin.', text_en: 'Disarm him with my pistol butt and enforce iron discipline.', text_es: 'Lo desarmo con la culata de mi pistola e impongo disciplina.', text_fr: 'Je le désarme d’un coup de crosse et impose une discipline de fer.', skill: 'leadership', traitHint: 'iron_stomach' },
      { text: 'Ich rechne ihm vor, dass mein nächster Handelsplan jedem das Doppelte einbringt.', text_en: 'Prove to him that my next trade route will double everyone’s share.', text_es: 'Le demuestro que mi próximo plan comercial duplicará su parte.', text_fr: 'Je lui prouve que mon prochain plan commercial doublera sa part.', skill: 'commerce', traitHint: 'silver_tongue' },
      { text: 'Ich spendiere ein Fass Rum und schicke ihn zum Geschützdrill an Deck.', text_en: 'Buy a barrel of rum and send him on deck for cannon drill.', text_es: 'Pago un barril de ron y lo envío a practicar con los cañones.', text_fr: 'J’offre un baril de rhum et l’envoie à l’exercice de tir.', skill: 'gunnery', traitHint: 'master_gunner' },
      { text: 'Ich lasse den Quartiermeister Rationen und Heuer streng prüfen.', text_en: 'Have the quartermaster strictly audit rations and wages.', text_es: 'Ordeno al contramaestre revisar estrictamente raciones y paga.', text_fr: 'Je fais contrôler strictement les rations et la solde.', skill: 'survival', traitHint: 'iron_stomach' }
    ]
  },
  {
    q: 'Nach drei Wochen Flaute zeigen die ersten Matrosen Skorbut und das Trinkwasser riecht faulig.',
    q_en: 'After three weeks becalmed, sailors show signs of scurvy and the water barrels turn foul.',
    q_es: 'Tras tres semanas de calma chicha, aparece el escorbuto y el agua huele mal.',
    q_fr: 'Après trois semaines de calme plat, le scorbut apparaît et l’eau croupit.',
    answers: [
      { text: 'Kombüse schrubben, Limetten austeilen und Regenwasser in Segeln auffangen!', text_en: 'Scrub the galley, ration limes and catch rainwater in the sails!', text_es: '¡Limpiar la cocina, repartir limas y recoger agua de lluvia!', text_fr: 'Nettoyer la coquerie, distribuer des citrons et recueillir la pluie!', skill: 'survival', traitHint: 'iron_stomach' },
      { text: 'Anhand der Sterne den kürzesten Kurs zur nächsten unerforschten Bucht zeichnen.', text_en: 'Chart the shortest course by the stars to an unexplored cove.', text_es: 'Trazar por las estrellas el rumbo más corto a una cala virgen.', text_fr: 'Tracer aux étoiles la route la plus courte vers une crique.', skill: 'seamanship', traitHint: 'cartographer' },
      { text: 'Nachts unter Vollzeug jede Brise ausnutzen, um das offene Meer zu überqueren.', text_en: 'Catch every night breeze under full canvas to cross the open sea.', text_es: 'Aprovechar cada brisa nocturna a toda vela.', text_fr: 'Profiter de chaque brisa nocturne toutes voiles dehors.', skill: 'seamanship', traitHint: 'night_owl' },
      { text: 'Das nächste Versorgungsschiff überfallen – egal unter welcher Flagge!', text_en: 'Raid the very next supply vessel—no matter what flag she flies!', text_es: '¡Asaltar el próximo barco de suministros sin importar su bandera!', text_fr: 'Attaquer le premier navire de ravitaillement venu!', skill: 'gunnery', traitHint: 'bloodthirsty' }
    ]
  },
  {
    q: 'Ein alter Einbeiniger bietet dir in einer Hafengasse eine vergilbte Schatzkarte für 100 Dublonen an.',
    q_en: 'In a dark port alley, an old peg-legged sailor offers you a yellowed treasure map for 100 doubloons.',
    q_es: 'En un callejón del puerto, un viejo marino ofrece un mapa del tesoro por 100 doblones.',
    q_fr: 'Dans une ruelle du port, un vieux marin propose une carte au trésor pour 100 doublons.',
    answers: [
      { text: 'Ich prüfe Breitengrade und Küstenlinien selbst auf Echtheit.', text_en: 'Inspect the latitudes and coastlines myself for authenticity.', text_es: 'Verifico yo mismo las latitudes y líneas costeras.', text_fr: 'J’examine moi-même les latitudes et le tracé des côtes.', skill: 'seamanship', traitHint: 'cartographer' },
      { text: 'Ich handle ihn mit geschickten Worten auf 40 Dublonen herunter.', text_en: 'Talk him down to 40 doubloons with silver-tongued bargaining.', text_es: 'Regateo con astucia hasta bajarlo a 40 doblones.', text_fr: 'Je négocie habilement pour faire baisser le prix à 40 doublons.', skill: 'commerce', traitHint: 'silver_tongue' },
      { text: 'Ich nehme die Karte und stelle sofort einen abgehärteten Landungstrupp zusammen.', text_en: 'Buy the map and assemble a hardened shore expedition.', text_es: 'Compro el mapa y preparo una expedición bien equipada.', text_fr: 'J’achète la carte et prépare une expédition endurcie.', skill: 'survival', traitHint: 'iron_stomach' },
      { text: 'Ich schüchtere ihn ein, bis er mir das Versteck verrät.', text_en: 'Intimidate him until he reveals the location for free.', text_es: 'Lo intimido hasta que me revele el escondite.', text_fr: 'Je l’intimide jusqu’à ce qu’il révèle la cachette.', skill: 'leadership', traitHint: 'bloodthirsty' }
    ]
  },
  {
    q: 'Eine königliche Fregatte mit 36 Kanonen taucht aus dem Nebel auf und fordert deine Übergabe.',
    q_en: 'A 36-gun royal frigate emerges from the fog and demands your surrender.',
    q_es: 'Una fragata real de 36 cañones surge de la niebla y exige tu rendición.',
    q_fr: 'Une frégate royale de 36 canons surgit de la brume et exige votre reddition.',
    answers: [
      { text: '„Kettenkugeln laden! Wir schießen ihnen die Masten weg und verschwinden im Wind!“', text_en: '"Load chain shot! Cripple their masts and vanish into the wind!"', text_es: '«¡Balas encadenadas! ¡Derribad sus mástiles y escapemos!»', text_fr: '«Boulets ramés! Abattez leurs mâts et filons dans le vent!»', skill: 'seamanship', traitHint: 'night_owl' },
      { text: '„Geschützpforten in Rekordzeit aufreißen und volle Breitseite auf die Wasserlinie!“', text_en: '"Run out the guns in record time and fire a full broadside into her waterline!"', text_es: '«¡Abrid portas al instante y disparad una andanada a la línea de flotación!»', text_fr: '«Sortez les pièces et tirez une bordée complète à la flottaison!»', skill: 'gunnery', traitHint: 'master_gunner' },
      { text: '„Falsche Flagge hissen und gefälschte Kaperbriefe des Gouverneurs vorzeigen!“', text_en: '"Hoist a false flag and present forged letters of marque!"', text_es: '«¡Izad bandera falsa y mostrad patentes de corso falsificadas!»', text_fr: '«Hissez un faux pavillon et montrez des lettres de marque!»', skill: 'commerce', traitHint: 'silver_tongue' },
      { text: '„Alle Mann in Deckung, Rumpf abstützen und auf Enterdistanz heranziehen!“', text_en: '"All hands brace for impact and close in to boarding range!"', text_es: '«¡Todos a cubierto, reforzad el casco y acercaos al abordaje!»', text_fr: '«À couvert, étayez la coque et approchez à portée d’abordage!»', skill: 'survival', traitHint: 'iron_stomach' }
    ]
  },
  {
    q: 'Du erbeutest eine spanische Galeone voller Seide und Silber. Wie nutzt du die Beute?',
    q_en: 'You capture a Spanish galleon laden with silk and silver. How do you use the prize?',
    q_es: 'Capturas un galeón español lleno de seda y plata. ¿Cómo aprovechas el botín?',
    q_fr: 'Vous capturez un galion espagnol chargé de soie et d’argent. Que faites-vous du butin?',
    answers: [
      { text: 'Pünktliche Heuer und gerechte Anteile für jeden Matrosen an Bord!', text_en: 'Pay full wages and fair shares to every sailor aboard!', text_es: '¡Paga puntual y partes justas para cada marinero a bordo!', text_fr: 'Solde ponctuelle et parts équitables pour chaque marin!', skill: 'leadership', traitHint: 'iron_stomach' },
      { text: 'Die Ladung wird im besten Import-Hafen zum Höchstpreis versteigert!', text_en: 'Auction the cargo at the highest-paying import port!', text_es: '¡Vender la carga en el mejor puerto importador al precio máximo!', text_fr: 'Vendre la cargaison au prix fort dans le meilleur port!', skill: 'commerce', traitHint: 'silver_tongue' },
      { text: 'Das Silber fließt sofort in schwere 18- und 32-Pfünder-Bronzekanonen!', text_en: 'Invest the silver straight into heavy 18- and 32-pounder bronze cannons!', text_es: '¡Invertir la plata en cañones pesados de bronce de 18 y 32 libras!', text_fr: 'Investir l’argent dans de lourds canons de 18 et 32 livres!', skill: 'gunnery', traitHint: 'master_gunner' },
      { text: 'Wir sichern uns zuerst die geheimen Seekarten und Logbücher des Kapitäns.', text_en: 'Claim the Spanish captain’s secret sea charts and logbooks first.', text_es: 'Aseguramos primero las cartas náuticas y bitácoras secretas.', text_fr: 'Nous prenons d’abord las cartes marines secrètes et le journal.', skill: 'seamanship', traitHint: 'cartographer' }
    ]
  },
  {
    q: 'Ein dichter Gewittersturm zieht vor gefährlichen Korallenriffen direkt auf deinen Kurs zu.',
    q_en: 'A violent thunderstorm rolls onto your course right ahead of razor-sharp coral reefs.',
    q_es: 'Una violenta tormenta eléctrica avanza hacia tu rumbo frente a arrecifes de coral.',
    q_fr: 'Un violent orage approche droit devant des récifs coralliens tranchants.',
    answers: [
      { text: 'Segel streichen, Anker werfen und den Zimmermann bereitstellen!', text_en: 'Strike sails, drop anchor and keep the carpenter ready!', text_es: '¡Arriar velas, echar el ancla y alistar al carpintero!', text_fr: 'Ferler les voiles, jeter l’ancre et préparer le charpentier!', skill: 'survival', traitHint: 'iron_stomach' },
      { text: 'Am Rand der Sturmfront entlangreiten, um Verfolger abzuschütteln!', text_en: 'Skirt the storm wall at high speed to shake off pursuers!', text_es: '¡Bordear el frente de tormenta para despistar perseguidores!', text_fr: 'Longer le front de l’orage pour semer les poursuivants!', skill: 'seamanship', traitHint: 'night_owl' },
      { text: 'Nach dem Lichtkegel des nächsten Leuchtturms navigieren und Riffe kartieren.', text_en: 'Navigate by the nearest lighthouse beam and chart the reefs.', text_es: 'Navegar guiado por el haz del faro y cartografiar los arrecifes.', text_fr: 'Naviguer au faisceau du phare et cartographier les récifs.', skill: 'seamanship', traitHint: 'cartographer' },
      { text: 'Geschütze verzurren, damit keine Kanone bei Seegang losbricht!', text_en: 'Lash down all cannons tightly so none break loose in heavy seas!', text_es: '¡Asegurar los cañones para que ninguno se suelte con el oleaje!', text_fr: 'Amarrer solidement les canons contre la houle!', skill: 'gunnery', traitHint: 'master_gunner' }
    ]
  },
  {
    q: 'Welche Eigenschaft schätzt du an deinem Flaggschiff und deiner eigenen Kolonie-Basis am meisten?',
    q_en: 'What quality do you value most in your flagship and your own Colony Base?',
    q_es: '¿Qué cualidad valoras más en tu buque insignia y en tu propia Base?',
    q_fr: 'Quelle qualité appréciez-vous le plus pour votre navire amiral et votre Base?',
    answers: [
      { text: 'Ein gewaltiges Batteriedeck und eine eigene Pulvermühle in der Basis!', text_en: 'A devastating gundeck and our own powder mill at the base!', text_es: '¡Una cubierta de artillería letal y un molino de pólvora propio!', text_fr: 'Un pont-batterie dévastateur et notre propre poudrerie!', skill: 'gunnery', traitHint: 'master_gunner' },
      { text: 'Schnelle Segel für Nachtfahrten und ein geheimes Kielhol-Dock.', text_en: 'Swift sails for night raids and a secret careenage drydock.', text_es: 'Velas rápidas para incursiones nocturnas y un dique seco.', text_fr: 'Des voiles rapides de nuit et un carénage secret.', skill: 'seamanship', traitHint: 'night_owl' },
      { text: 'Florierende Plantagen, Brennereien und riesige Laderäume für maximalen Gewinn.', text_en: 'Thriving plantations, distilleries and vast cargo holds for profit.', text_es: 'Plantaciones prósperas, destilerías y grandes bodegas.', text_fr: 'Plantations prospères, distilleries et vastes cales.', skill: 'commerce', traitHint: 'silver_tongue' },
      { text: 'Hundert furchtlose Korsaren, vor deren schwarzer Flagge jeder zittert!', text_en: 'A hundred fearless corsairs whose black flag makes empires tremble!', text_es: '¡Cien corsarios sin miedo cuya bandera negra hace temblar imperios!', text_fr: 'Cent corsaires intrépides dont le pavillon noir fait trembler!', skill: 'leadership', traitHint: 'bloodthirsty' }
    ]
  },
  {
    q: 'Bei Nacht hörst du unheimliche Gesänge und siehst grünes Geisterfeuer am Horizont.',
    q_en: 'At night, you hear eerie chants and spot emerald Ghost Fire glowing on the horizon.',
    q_es: 'De noche oyes cánticos espectrales y ves brillar Fuego Fantasma verde en el horizonte.',
    q_fr: 'La nuit, vous entendez des chants sinistres et voyez un Feu Spectral vert à l’horizon.',
    answers: [
      { text: 'Reiner Aberglaube! Ich bestimme per Sextant unsere exakte Position.', text_en: 'Mere superstition! Take a starsight with the sextant at once.', text_es: '¡Pura superstición! Determino nuestra posición con el sextante.', text_fr: 'Pure superstition! Je relève notre position au sextant.', skill: 'seamanship', traitHint: 'cartographer' },
      { text: 'Ich halte eine eiserne Ansprache, damit niemand seinen Posten verlässt.', text_en: 'Deliver a stern speech so not a single man abandons his post.', text_es: 'Doy un discurso férreo para que nadie abandone su puesto.', text_fr: 'Je tiens un discours de fer pour que chacun reste à son poste.', skill: 'leadership', traitHint: 'iron_stomach' },
      { text: 'Wir löschen alle Laternen und gleiten lautlos durch die Finsternis.', text_en: 'Douse all lanterns and glide silently through the darkness.', text_es: 'Apagamos los faroles y nos deslizamos en silencio.', text_fr: 'Éteignons les fanaux et glissons sans bruit dans l’ombre.', skill: 'seamanship', traitHint: 'night_owl' },
      { text: 'Kanonen laden – selbst Geisterpiraten sollen unsere Breitseite fürchten!', text_en: 'Run out the guns—even Ghost Pirates shall fear our broadside!', text_es: '¡Cargad cañones: hasta los fantasmas temerán nuestra andanada!', text_fr: 'Chargez les canons: même les spectres craindront nos bordées!', skill: 'gunnery', traitHint: 'bloodthirsty' }
    ]
  },
  {
    q: 'Wie soll man sich in hundert Jahren an deinen Namen in der Karibik erinnern?',
    q_en: 'How should the Caribbean remember your name a hundred years from now?',
    q_es: '¿Cómo deberá recordar el Caribe tu nombre dentro de cien años?',
    q_fr: 'Comment les Caraïbes devront-elles se souvenir de votre nom dans cent ans?',
    answers: [
      { text: 'Als den gefürchtetsten Piratenfürsten, der selbst vor den Verdammten keine Furcht kannte!', text_en: 'As the most feared Pirate Lord who stared down even the Damned!', text_es: '¡Como el Señor Pirata más temido, sin miedo ni a los Condenados!', text_fr: 'Comme le Seigneur Pirate le plus redouté des mers!', skill: 'leadership', traitHint: 'bloodthirsty' },
      { text: 'Als den großen Entdecker, der jeden Winkel und jedes Riff der Antillen kartierte.', text_en: 'As the great explorer who charted every reef and cove of the Antilles.', text_es: 'Como el gran explorador que cartografió cada rincón de las Antillas.', text_fr: 'Comme le grand explorateur ayant cartographié toutes les Antilles.', skill: 'seamanship', traitHint: 'cartographer' },
      { text: 'Als den reichsten Handelsfürsten und Herrn einer blühenden Kolonie-Insel.', text_en: 'As the wealthiest merchant prince and master of a thriving colony haven.', text_es: 'Como el príncipe mercader más rico y señor de una isla próspera.', text_fr: 'Comme le plus riche prince marchand et maître d’une colonie prospère.', skill: 'commerce', traitHint: 'silver_tongue' },
      { text: 'Als das ungreifbare Phantom der Meere, das kein Kriegsschiff je einholte.', text_en: 'As the elusive Phantom of the Seas whom no warship could ever catch.', text_es: 'Como el Fantasma de los Mares al que ningún buque pudo alcanzar.', text_fr: 'Comme le Fantôme insaisissable des mers.', skill: 'seamanship', traitHint: 'night_owl' }
    ]
  }
];

window.getLocalizedQuestionText = function(qObj) {
  if (!qObj) return '';
  const lang = window.currentLang || 'de';
  if (lang !== 'de' && qObj['q_' + lang]) return qObj['q_' + lang];
  return qObj.q;
};

window.getLocalizedAnswerText = function(ansObj) {
  if (!ansObj) return '';
  const lang = window.currentLang || 'de';
  if (lang !== 'de' && ansObj['text_' + lang]) return ansObj['text_' + lang];
  return ansObj.text;
};

window.pickRandomPsychoQuestions = function(count = 5) {
  const copy = [...PSYCHO_QUESTIONS_POOL];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, count);
};

// ============================================================================
// TISCHLIMITS, HAUSVERBOT NACH GROSSGEWINNEN & FLUCH/SEGEN BEIM GLÜCKSSPIEL
// ============================================================================
const GAMBLE_MAX_BET_STANDARD = 500;
const GAMBLE_MAX_BET_BLOODGOLD = 1000;
const GAMBLE_MAX_BIG_WINS_PER_DAY = 3;
const GAMBLE_BIG_WIN_NET_THRESHOLD = 200;

window.getPortGamblingTracker = function(port = window.currentPort) {
  const curDay = window.game ? Math.floor((game.time || 0) / (typeof TICKS_PER_GAME_DAY !== 'undefined' ? TICKS_PER_GAME_DAY : 24000)) : 0;
  if (!port) {
    window._fallbackGambleTracker = window._fallbackGambleTracker || { _gambleDay: curDay, bigWinsToday: 0 };
    if (window._fallbackGambleTracker._gambleDay !== curDay) {
      window._fallbackGambleTracker._gambleDay = curDay;
      window._fallbackGambleTracker.bigWinsToday = 0;
    }
    return window._fallbackGambleTracker;
  }
  if (port._gambleDay !== curDay) {
    port._gambleDay = curDay;
    port.bigWinsToday = 0;
  }
  if (typeof port.bigWinsToday !== 'number') port.bigWinsToday = 0;
  return port;
};

window.isPlayerBannedFromPortTables = function(port = window.currentPort) {
  const trk = getPortGamblingTracker(port);
  return (trk.bigWinsToday || 0) >= GAMBLE_MAX_BIG_WINS_PER_DAY;
};

window.recordPortGamblingWin = function(netProfit, port = window.currentPort) {
  if (netProfit < GAMBLE_BIG_WIN_NET_THRESHOLD) return false;
  const trk = getPortGamblingTracker(port);
  trk.bigWinsToday = (trk.bigWinsToday || 0) + 1;
  return trk.bigWinsToday >= GAMBLE_MAX_BIG_WINS_PER_DAY;
};

function applyHighStakesOutcomeEffect(wager, isWin, wasAllIn = false) {
  if (!window.player || !window.game) return '';
  if (wager < 400 && !wasAllIn) return '';

  if (isWin) {
    const moraleGain = (wager >= 800 || wasAllIn) ? 10 : 5;
    player.morale = Math.min(100, (player.morale || 70) + moraleGain);
    return ` SEGEN DES GLÜCKS: Deine Mannschaft jubelt am Spieltisch (+${moraleGain}% Moral)!`;
  } else {
    const moraleDrop = (wager >= 800 || wasAllIn) ? 12 : 6;
    player.morale = Math.max(5, (player.morale || 70) - moraleDrop);
    if (game.gold <= 10) {
      return ` FLUCH DER SPIELSUCHT: Die Schiffskasse ist verprasst! Deine Crew murrt wütend (-${moraleDrop}% Moral)!`;
    }
    return ` FLUCH DES SPIELTISCHS: Hoher Verlust drückt die Stimmung an Bord (-${moraleDrop}% Moral)!`;
  }
}

window.takeTavernSharkLoan = function() {
  if (!window.game || !window.player) return;
  const portRef = window.currentPort;
  if (portRef && portRef.sharkLoanTaken) return;
  if (portRef) portRef.sharkLoanTaken = true;

  game.gold += 500;
  player.morale = Math.max(5, (player.morale || 70) - 12);
  if (window.changePlayerReputation) changePlayerReputation(-6, 'Blut-Schuldschein beim Hafen-Wucherer unterzeichnet (+500 G, -12% Moral, -6 Ruf)!');
  SoundFX.play('coin');
  updateHUD();

  zilchState.statusText = 'Der Hafen-Wucherer knallt 500 G auf die Eichenplanken (-12% Crew-Moral, -6 Ruf)!';
  renderZilchModal();
};

// ============================================================================
// SEEMANNS-KNOBELN (BECHER & KNOCHEN) — USK-12-sicheres 1714-Tavernen-Würfelduell
// Mit echtem Eichentisch-Canvas, 4-Phasen-Becherwurf, entzinkten Knochen- &
// Geisterwürfeln, flackernder Tischbeleuchtung und „ABGESOFFEN!“-Stempel!
// ============================================================================
window.zilchState = {
  phase: 'idle',
  venue: 'port', // 'port' | 'enclave' | 'hideout'
  bet: 100,
  highRollerMode: false,
  wasAllIn: false,
  targetScore: 2500,
  payoutMult: 2.0,
  playerBank: 0,
  aiBank: 0,
  turnAccum: 0,
  aiLastRollSummary: '',
  opponent: { name: 'Bootsmann', role: 'balanced', quote: 'Setz deine Dublonen, Käpt’n!', portraitId: 'freibeuter:2', isGhost: false },
  animRolling: false,
  animStartMs: 0,
  animDurationMs: 440,
  shakeUntilMs: 0,
  hotDiceFlashUntilMs: 0,
  bustStampUntilMs: 0,
  rafId: null,
  hitBoxes: [],
  dice: [
    { val: 1, locked: false, selected: false, angle: -0.12, tx: 0, ty: 0 },
    { val: 5, locked: false, selected: false, angle:  0.18, tx: 0, ty: 0 },
    { val: 2, locked: false, selected: false, angle: -0.08, tx: 0, ty: 0 },
    { val: 3, locked: false, selected: false, angle:  0.14, tx: 0, ty: 0 },
    { val: 4, locked: false, selected: false, angle: -0.16, tx: 0, ty: 0 },
    { val: 6, locked: false, selected: false, angle:  0.09, tx: 0, ty: 0 }
  ],
  statusText: ''
};

function isKnobelnGhostTheme() {
  if (zilchState.venue === 'enclave') return true;
  if (window.game && game.captain && game.captain.isGhostCaptain) return true;
  if (window.player && (player.isGhostShip || player.hasGhostVisual)) return true;
  return false;
}

function getKnobelnLightRow() {
  if (isKnobelnGhostTheme()) return 3; // Grüne Seelenfeuer-Laterne
  if (zilchState.highRollerMode) return 2; // Totenkopf-Kerze bei Blutgold
  if (zilchState.venue === 'hideout') return 0; // Tropfende Talgkerze in eigener Bucht
  const p = window.currentPort;
  if (p && p.faction === 'pirates') return 2; // Totenkopf-Kerze in Piratenspelunke
  if (p && (p.maxFortHp || 0) >= 6200) return 1; // Schwere Messing-Schiffslaterne in Kolonial-Hauptstadt
  return 0;
}

function resolveKnobelnOpponent() {
  if (isKnobelnGhostTheme() && zilchState.venue === 'enclave') {
    return {
      name: 'Knochen-Steuermann Malakor',
      title: 'Untoter Würfler',
      risk: 'greedy',
      portraitId: 'geister:1',
      isGhost: true,
      quote: '„Deine Dublonen klingen hohl, Sterblicher… lass die Seepocken sprechen!“'
    };
  }
  const p = window.currentPort;
  if (zilchState.venue === 'hideout' || (p && p.faction === 'pirates')) {
    return {
      name: 'Einäugiger Bartolomeo',
      title: 'Tollkühner Korsar',
      risk: 'greedy',
      portraitId: 'freibeuter:6',
      isGhost: false,
      quote: '„Wer bei dreihundert schon anschreibt, trinkt auch Wasser zum Rum!“'
    };
  }
  if (p && (p.maxFortHp || 0) >= 6200) {
    return {
      name: 'Zahlmeister Don Horatio',
      title: 'Vorsichtiger Hafenbeamter',
      risk: 'cautious',
      portraitId: 'kolonial:4',
      isGhost: false,
      quote: '„Reine Wahrscheinlichkeit, Kapitän. Ein sicherer Spatz schlägt das nasse Grab.“'
    };
  }
  return {
    name: 'Bootsmann Piet „Holzbein“',
    title: 'Alter Seebär',
    risk: 'balanced',
    portraitId: 'freibeuter:1',
    isGhost: false,
    quote: '„Schüttel den Becher ordentlich – gezinkte Knochen fliegen über die Reling!“'
  };
}

function assignScatterPositionsForFreeDice() {
  // Verteilt die geworfenen Würfel organisch versetzt in der mittleren Tisch-Mulde (ohne Überlappung!)
  const slots = [
    [292, 148], [386, 136], [480, 152],
    [306, 238], [402, 246], [494, 232]
  ];
  // Leicht durchmischen pro Wurf
  for (let i = slots.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = slots[i]; slots[i] = slots[j]; slots[j] = tmp;
  }
  let sIdx = 0;
  zilchState.dice.forEach(d => {
    if (!d.locked) {
      const base = slots[sIdx % slots.length];
      sIdx++;
      d.tx = base[0] + (Math.random() * 16 - 8);
      d.ty = base[1] + (Math.random() * 14 - 7);
      d.angle = (Math.random() * 0.52 - 0.26);
    }
  });
}

window.toggleZilchHighRollerMode = function() {
  if (zilchState.phase !== 'idle' && zilchState.phase !== 'done') return;
  zilchState.highRollerMode = !zilchState.highRollerMode;
  zilchState.targetScore = zilchState.highRollerMode ? 3500 : 2500;
  zilchState.payoutMult = zilchState.highRollerMode ? 2.2 : 2.0;
  SoundFX.play('dice');
  renderZilchModal();
};

window.evaluateZilchSelection = function(vals) {
  if (!vals || vals.length === 0) return { score: 0, valid: false, desc: '' };
  const counts = [0, 0, 0, 0, 0, 0, 0];
  vals.forEach(v => counts[v]++);

  if (vals.length === 6) {
    if (counts.slice(1).every(c => c === 1)) return { score: 1500, valid: true, desc: 'Große Straße 1–6 (1500)' };
    if (counts.filter(c => c === 2).length === 3) return { score: 1000, valid: true, desc: 'Drei Paare (1000)' };
  }

  let score = 0;
  const parts = [];
  for (let face = 1; face <= 6; face++) {
    let c = counts[face];
    if (c >= 3) {
      const base3 = face === 1 ? 1000 : face * 100;
      const mult = c === 3 ? 1 : (c === 4 ? 2 : (c === 5 ? 4 : 8));
      score += base3 * mult;
      parts.push(`${c}×${face}er (${base3 * mult})`);
      c = 0;
    }
    if (c > 0) {
      if (face === 1) { score += c * 100; parts.push(`${c}×1 (${c * 100})`); }
      else if (face === 5) { score += c * 50; parts.push(`${c}×5 (${c * 50})`); }
      else return { score: 0, valid: false, desc: 'Ungültiger Knochen gewählt!' };
    }
  }
  return { score, valid: score > 0, desc: parts.join(' + ') };
};

function hasAnyZilchScoringRoll(freeVals) {
  if (!freeVals || freeVals.length === 0) return false;
  if (freeVals.includes(1) || freeVals.includes(5)) return true;
  const counts = [0, 0, 0, 0, 0, 0, 0];
  freeVals.forEach(v => counts[v]++);
  if (counts.some(c => c >= 3)) return true;
  if (freeVals.length === 6 && counts.filter(c => c === 2).length === 3) return true;
  return false;
}

function stopKnobelnAnimLoop() {
  if (zilchState.rafId) {
    cancelAnimationFrame(zilchState.rafId);
    zilchState.rafId = null;
  }
}

function startKnobelnAnimLoop() {
  if (zilchState.rafId) return;
  const tick = () => {
    const ov = document.getElementById('zilchOverlay');
    if (!ov || !ov.classList.contains('active')) {
      zilchState.rafId = null;
      return;
    }
    drawKnobelnBoardCanvas();
    zilchState.rafId = requestAnimationFrame(tick);
  };
  zilchState.rafId = requestAnimationFrame(tick);
}

window.openZilchModal = function(venue = 'port') {
  const ov = document.getElementById('zilchOverlay');
  if (!ov) return;
  zilchState.venue = venue || 'port';
  zilchState.opponent = resolveKnobelnOpponent();
  const titleEl = document.getElementById('zilchModalTitle');
  if (titleEl) {
    titleEl.textContent = isKnobelnGhostTheme() ? t('knobeln.ghostTitle') : t('knobeln.title');
  }
  assignScatterPositionsForFreeDice();

  if (venue === 'port' && isPlayerBannedFromPortTables()) {
    zilchState.phase = 'idle';
    zilchState.statusText = 'Der Wirt klemmt den Lederbecher unter den Arm: „Drei dicke Beutezüge reichen für heute, Käpt’n! Morgen wieder.“';
  } else if (!zilchState.statusText || zilchState.phase === 'idle') {
    zilchState.statusText = t('knobeln.rules');
  }
  ov.classList.add('active');
  if (window.syncSingleplayerPauseState) syncSingleplayerPauseState();
  renderZilchModal();
  startKnobelnAnimLoop();
};

window.closeZilchModal = function() {
  stopKnobelnAnimLoop();
  const ov = document.getElementById('zilchOverlay');
  if (ov) ov.classList.remove('active');
  if (window.syncSingleplayerPauseState) syncSingleplayerPauseState();
  if (window.renderPortModal && document.getElementById('portOverlay') && document.getElementById('portOverlay').classList.contains('active')) renderPortModal();
};

window.startZilchMatch = function(bet, isAllIn = false) {
  if (zilchState.venue === 'port' && isPlayerBannedFromPortTables()) {
    zilchState.statusText = 'Der Wirt sperrt den Würfeltisch für heute – du hast das Haus bereits dreimal geschröpft!';
    SoundFX.play('hit');
    renderZilchModal();
    return;
  }
  const tableCap = zilchState.highRollerMode ? GAMBLE_MAX_BET_BLOODGOLD : GAMBLE_MAX_BET_STANDARD;
  const actualBet = Math.min(tableCap, isAllIn ? Math.floor(game.gold) : bet);
  if (!window.game || actualBet < 25 || game.gold < actualBet) return;

  game.gold -= actualBet;
  updateHUD();
  zilchState.opponent = resolveKnobelnOpponent();
  zilchState.bet = actualBet;
  zilchState.wasAllIn = !!(isAllIn || game.gold === 0);
  zilchState.targetScore = zilchState.highRollerMode ? 3500 : 2500;
  zilchState.payoutMult = zilchState.highRollerMode ? 2.2 : 2.0;
  zilchState.playerBank = 0;
  zilchState.aiBank = 0;
  zilchState.turnAccum = 0;
  zilchState.aiLastRollSummary = '';
  zilchState.dice.forEach(d => { d.locked = false; d.selected = false; });

  rollZilchDice(true);
};

window.rollZilchDice = function(isFirstRollOfTurn = false) {
  if (zilchState.animRolling) return;
  if (!isFirstRollOfTurn) {
    const selVals = zilchState.dice.filter(d => !d.locked && d.selected).map(d => d.val);
    const evalRes = evaluateZilchSelection(selVals);
    if (!evalRes.valid) return;
    zilchState.turnAccum += evalRes.score;
    zilchState.dice.forEach(d => { if (d.selected) { d.locked = true; d.selected = false; } });
    if (zilchState.dice.every(d => d.locked)) {
      zilchState.dice.forEach(d => { d.locked = false; d.selected = false; });
      zilchState.hotDiceFlashUntilMs = performance.now() + 1400;
    }
  } else {
    zilchState.turnAccum = 0;
    zilchState.dice.forEach(d => { d.locked = false; d.selected = false; });
  }

  SoundFX.play('dice');
  const freeVals = [];
  zilchState.dice.forEach(d => {
    if (!d.locked) {
      d.val = 1 + Math.floor(Math.random() * 6);
      d.selected = false;
      freeVals.push(d.val);
    }
  });
  assignScatterPositionsForFreeDice();

  // Starte 4-Phasen-Becher- & Purzel-Animation auf dem Eichentisch!
  zilchState.animRolling = true;
  zilchState.animStartMs = performance.now();
  zilchState.phase = 'rolling_anim';
  zilchState.statusText = 'Der Lederbecher klackert über die Planken…';
  renderZilchModal();

  setTimeout(() => {
    zilchState.animRolling = false;
    if (!hasAnyZilchScoringRoll(freeVals)) {
      zilchState.turnAccum = 0;
      zilchState.phase = 'player_zilch_pause';
      zilchState.shakeUntilMs = performance.now() + 420;
      zilchState.bustStampUntilMs = performance.now() + 2200;
      SoundFX.play('hit');
      zilchState.statusText = t('knobeln.bustMsg', { rolls: freeVals.join(', ') });
      renderZilchModal();
      return;
    }
    zilchState.phase = 'rolled';
    const minBank = zilchState.highRollerMode ? 400 : 300;
    zilchState.statusText = zilchState.hotDiceFlashUntilMs > performance.now()
      ? `HEISSE KNOCHEN! Alle 6 zurück im Becher (${zilchState.turnAccum} Pkt im Topf) – wähle deine nächsten Treffer!`
      : `Klicke punktende Knochen auf dem Tisch an (oder Tasten [1]–[6]), um weiterzuknobeln [Leertaste] oder ab ${minBank} Pkt anzuschreiben [Enter].`;
    renderZilchModal();
  }, zilchState.animDurationMs);
};

window.toggleZilchDieSelect = function(idx) {
  if (zilchState.phase !== 'rolled' || zilchState.animRolling) return;
  const d = zilchState.dice[idx];
  if (!d || d.locked) return;
  d.selected = !d.selected;
  SoundFX.play('card');
  renderZilchModal();
};

window.selectAllScoringKnobelnDice = function() {
  if (zilchState.phase !== 'rolled' || zilchState.animRolling) return;
  const freeDice = zilchState.dice.filter(d => !d.locked);
  const counts = [0, 0, 0, 0, 0, 0, 0];
  freeDice.forEach(d => counts[d.val]++);
  const allStraight = freeDice.length === 6 && counts.slice(1).every(c => c === 1);
  const threePairs  = freeDice.length === 6 && counts.filter(c => c === 2).length === 3;
  freeDice.forEach(d => {
    d.selected = !!(allStraight || threePairs || d.val === 1 || d.val === 5 || counts[d.val] >= 3);
  });
  SoundFX.play('card');
  renderZilchModal();
};

function rollBloodGoldSpecialTrophyBonus(betAmt) {
  if (!window.game || !zilchState.highRollerMode || betAmt < 250) return '';
  const roll = Math.random();
  // 34% Chance auf ein zerrissenes Schatzkarten-Fragment (3/3 schalten einen echten Schatzort frei!)
  if (roll < 0.34 && typeof EXPLORATION_SITES !== 'undefined') {
    game.mapFragments = (game.mapFragments || 0) + 1;
    if (game.mapFragments >= 3) {
      game.mapFragments -= 3;
      const prizeSite = EXPLORATION_SITES.find(s => s.seaDropOnly && !s.mapBought && !s.looted)
                     || EXPLORATION_SITES.filter(s => !s.mapBought && !s.looted).sort((a, b) => (b.riskLevel || 1) - (a.riskLevel || 1))[0];
      if (prizeSite && window.revealTreasureSiteOnMap) {
        revealTreasureSiteOnMap(prizeSite, `Am Blutgold-Knobeltisch 3/3 Kartenteile komplettiert: „${td(prizeSite, 'name')}“!`);
        return t('highStakes.mapFullBonus', { site: td(prizeSite, 'name') });
      }
    }
    return t('highStakes.mapFragBonus', { cur: game.mapFragments });
  }
  // 16% Chance auf eine geheime Silberflotten-Kursdepesche auf der Seekarte [M]!
  if (roll < 0.50 && typeof ships !== 'undefined') {
    let silverShip = ships.find(sh => sh.isSilverFleet);
    if (!silverShip && window.spawnSilverFleetConvoy) silverShip = spawnSilverFleetConvoy();
    if (silverShip && typeof fowGrid !== 'undefined') {
      const col = Math.floor(silverShip.x / FOW_CELL), row = Math.floor(silverShip.y / FOW_CELL);
      for (let r = Math.max(0, row - 5); r <= Math.min(FOW_ROWS - 1, row + 5); r++) {
        for (let c = Math.max(0, col - 5); c <= Math.min(FOW_COLS - 1, col + 5); c++) fowGrid[r * FOW_COLS + c] = 1;
      }
      if (window.hasNavigatorForWaypoints && hasNavigatorForWaypoints()) {
        game.customWaypoint = { x: Math.round(silverShip.x), y: Math.round(silverShip.y) };
      }
      return t('highStakes.silverRouteBonus');
    }
  }
  return '';
}

window.bankZilchPoints = function() {
  if (zilchState.phase !== 'rolled' || zilchState.animRolling) return;
  const selVals = zilchState.dice.filter(d => !d.locked && d.selected).map(d => d.val);
  const evalRes = evaluateZilchSelection(selVals);
  if (!evalRes.valid) return;

  const minBank = zilchState.highRollerMode ? 400 : 300;
  const totalTurnPts = zilchState.turnAccum + evalRes.score;
  if (totalTurnPts < minBank) return;

  zilchState.playerBank += totalTurnPts;
  zilchState.turnAccum = 0;

  if (zilchState.playerBank >= zilchState.targetScore) {
    const win = Math.round(zilchState.bet * (zilchState.payoutMult || 2.0));
    game.gold += win;
    const bannedNow = zilchState.venue === 'port' ? recordPortGamblingWin(win - zilchState.bet) : false;
    const blessMsg = applyHighStakesOutcomeEffect(zilchState.bet, true, zilchState.wasAllIn || zilchState.highRollerMode);
    const trophyMsg = rollBloodGoldSpecialTrophyBonus(zilchState.bet);
    const banNote = bannedNow ? ' (Der Wirt schließt den Würfeltisch für heute!)' : '';
    zilchState.phase = 'done';
    zilchState.statusText = t('knobeln.winMsg', { gold: win, playerScore: zilchState.playerBank, aiScore: zilchState.aiBank, extra: blessMsg + trophyMsg + banNote });
    SoundFX.play('horn');
    updateHUD();
    renderZilchModal();
    return;
  }

  executeZilchAiTurn(totalTurnPts);
};

window.executeZilchAiTurn = function(playerJustBanked = 0) {
  let aiRound = 0, freeCount = 6, safety = 0;
  const rollLog = [];
  let lastRolls = [2, 3, 4, 6, 2, 3];
  let aiBusted = false;
  const isHR = !!zilchState.highRollerMode;
  const risk = (zilchState.opponent && zilchState.opponent.risk) || 'balanced';
  const playerCloseToWin = zilchState.playerBank >= zilchState.targetScore - 750;
  const behindBy = Math.max(0, zilchState.playerBank - zilchState.aiBank);

  while (safety++ < 8) {
    const rolls = [];
    for (let i = 0; i < freeCount; i++) rolls.push(1 + Math.floor(Math.random() * 6));
    lastRolls = rolls.slice();

    if (!hasAnyZilchScoringRoll(rolls)) {
      aiRound = 0;
      aiBusted = true;
      rollLog.push(`[${rolls.join(',')}]->ABGESOFFEN!`);
      break;
    }

    const counts = [0, 0, 0, 0, 0, 0, 0];
    rolls.forEach(v => counts[v]++);
    let gained = 0, used = 0;

    if (freeCount === 6 && counts.slice(1).every(c => c === 1)) {
      gained = 1500; used = 6;
    } else if (freeCount === 6 && counts.filter(c => c === 2).length === 3) {
      gained = 1000; used = 6;
    } else {
      for (let f = 1; f <= 6; f++) {
        if (counts[f] >= 3) {
          const b3 = f === 1 ? 1000 : f * 100;
          const mult = counts[f] === 3 ? 1 : (counts[f] === 4 ? 2 : (counts[f] === 5 ? 4 : 8));
          gained += b3 * mult; used += counts[f]; counts[f] = 0;
        }
      }
      const greedySingleHold = (isHR || risk === 'greedy') && ((zilchState.aiBank + aiRound + gained + counts[1] * 100 + counts[5] * 50) < zilchState.targetScore) && (freeCount - used >= 4);
      if (counts[1] > 0) { gained += counts[1] * 100; used += counts[1]; counts[1] = 0; }
      if (counts[5] > 0) {
        if (greedySingleHold && gained >= 100 && counts[5] === 1 && (freeCount - used) >= 3) {
          // Lässt eine einzelne 5 liegen, um mehr Würfel für einen dicken Pasch im Becher zu halten!
        } else {
          gained += counts[5] * 50; used += counts[5]; counts[5] = 0;
        }
      }
      if (gained === 0 && counts[5] > 0) { gained += 50; used += 1; }
    }

    aiRound += gained;
    freeCount -= used;
    rollLog.push(`+${gained}`);
    if (freeCount === 0) freeCount = 6;

    if (zilchState.aiBank + aiRound >= zilchState.targetScore) break;
    const baseStop = risk === 'cautious' ? 300 : (risk === 'greedy' ? 520 : 380);
    const minBankThreshold = Math.max(baseStop, isHR ? (480 + Math.min(350, Math.floor(behindBy * 0.35))) : 350);
    const maxSafeStopDice = (playerCloseToWin || risk === 'greedy') ? 1 : 2;
    if (aiRound >= minBankThreshold && freeCount <= maxSafeStopDice) break;
    if (!isHR && risk !== 'greedy' && aiRound >= 460 && freeCount <= 3) break;
  }

  for (let i = 0; i < 6; i++) {
    zilchState.dice[i].val = lastRolls[i % lastRolls.length] || 1;
    zilchState.dice[i].locked = false;
    zilchState.dice[i].selected = !aiBusted && (zilchState.dice[i].val === 1 || zilchState.dice[i].val === 5);
  }
  assignScatterPositionsForFreeDice();
  if (aiBusted) zilchState.bustStampUntilMs = performance.now() + 1600;

  zilchState.aiBank += aiRound;
  zilchState.aiLastRollSummary = rollLog.join(' ');
  const oppName = (zilchState.opponent && zilchState.opponent.name) || 'Gegner';

  if (zilchState.aiBank >= zilchState.targetScore) {
    zilchState.phase = 'done';
    const curseMsg = applyHighStakesOutcomeEffect(zilchState.bet, false, zilchState.wasAllIn || zilchState.highRollerMode);
    zilchState.statusText = t('knobeln.loseMsg', { opponent: oppName, aiScore: zilchState.aiBank, summary: zilchState.aiLastRollSummary, bet: zilchState.bet, extra: curseMsg });
    SoundFX.play('hit');
    updateHUD();
    renderZilchModal();
    return;
  }

  SoundFX.play('dice');
  zilchState.phase = 'ai_summary';
  zilchState.statusText = `${playerJustBanked > 0 ? `Du schreibst +${playerJustBanked} Pkt an | ` : ''}${oppName}: ${zilchState.aiLastRollSummary} (${aiBusted ? '0 Pkt!' : `+${aiRound} Pkt`}). Du bist am Becher!`;
  renderZilchModal();
};

window.handleKnobelnKeydown = function(e) {
  const k = e.key.toLowerCase();
  if (zilchState.animRolling) return true;
  if (e.code === 'Space' || k === ' ') {
    if (zilchState.phase === 'rolled') {
      const selVals = zilchState.dice.filter(d => !d.locked && d.selected).map(d => d.val);
      if (evaluateZilchSelection(selVals).valid) rollZilchDice(false);
      else selectAllScoringKnobelnDice();
      return true;
    }
    if (zilchState.phase === 'ai_summary') { rollZilchDice(true); return true; }
    if (zilchState.phase === 'player_zilch_pause') { executeZilchAiTurn(0); return true; }
  }
  if (e.key === 'Enter' || k === 's') {
    if (zilchState.phase === 'rolled') { bankZilchPoints(); return true; }
    if (zilchState.phase === 'player_zilch_pause') { executeZilchAiTurn(0); return true; }
    if (zilchState.phase === 'ai_summary') { rollZilchDice(true); return true; }
  }
  if (k === 'a' && zilchState.phase === 'rolled') {
    selectAllScoringKnobelnDice();
    return true;
  }
  if (k >= '1' && k <= '6' && zilchState.phase === 'rolled') {
    toggleZilchDieSelect(parseInt(k, 10) - 1);
    return true;
  }
  return false;
};

window.handleKnobelnCanvasClick = function(ev) {
  const cnv = document.getElementById('knobelnTableCanvas');
  if (!cnv || zilchState.phase !== 'rolled' || zilchState.animRolling) return;
  const rect = cnv.getBoundingClientRect();
  const sx = (ev.clientX - rect.left) * (cnv.width / Math.max(1, rect.width));
  const sy = (ev.clientY - rect.top) * (cnv.height / Math.max(1, rect.height));
  for (const hb of (zilchState.hitBoxes || [])) {
    if (Math.hypot(sx - hb.x, sy - hb.y) <= hb.r) {
      toggleZilchDieSelect(hb.idx);
      return;
    }
  }
};

function drawFallbackDieOnTable(ctx, x, y, sz, val, isGhost) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = isGhost ? '#1e3a34' : '#d6be8a';
  ctx.strokeStyle = isGhost ? '#34d399' : '#5c3a18';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.roundRect(-sz * 0.42, -sz * 0.42, sz * 0.84, sz * 0.84, 9);
  ctx.fill(); ctx.stroke();
  ctx.fillStyle = isGhost ? '#6ee7b7' : '#2b1808';
  const o = sz * 0.20;
  const pts = {
    1: [[0,0]], 2: [[-o,-o],[o,o]], 3: [[-o,-o],[0,0],[o,o]],
    4: [[-o,-o],[o,-o],[-o,o],[o,o]], 5: [[-o,-o],[o,-o],[0,0],[-o,o],[o,o]],
    6: [[-o,-o],[o,-o],[-o,0],[o,0],[-o,o],[o,o]]
  }[val] || [[0,0]];
  for (const [px, py] of pts) { ctx.beginPath(); ctx.arc(px, py, 3.6, 0, Math.PI * 2); ctx.fill(); }
  ctx.restore();
}

window.drawKnobelnBoardCanvas = function() {
  const cnv = document.getElementById('knobelnTableCanvas');
  if (!cnv) return;
  const ctx = cnv.getContext('2d');
  const W = cnv.width, H = cnv.height;
  const now = performance.now();
  const isGhost = isKnobelnGhostTheme();
  const lightRow = getKnobelnLightRow();

  ctx.save();
  ctx.clearRect(0, 0, W, H);

  // Tisch-Erschütterung bei „ABGESOFFEN!“
  if (now < zilchState.shakeUntilMs) {
    const mag = ((zilchState.shakeUntilMs - now) / 420) * 6.5;
    ctx.translate((Math.random() - 0.5) * mag * 2, (Math.random() - 0.5) * mag * 2);
  }

  // 1. Eichentisch-Planken (oder moderiges Geisterdeck) mit Fugen, Messingnägeln & Rumglas-Rändern
  const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
  if (isGhost) {
    bgGrad.addColorStop(0, '#071b17');
    bgGrad.addColorStop(0.5, '#0b2621');
    bgGrad.addColorStop(1, '#04120f');
  } else {
    bgGrad.addColorStop(0, '#2a180c');
    bgGrad.addColorStop(0.5, '#382111');
    bgGrad.addColorStop(1, '#1e1108');
  }
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  // Horizontale Schiffsplanken-Fugen + Nieten
  ctx.strokeStyle = isGhost ? 'rgba(2, 12, 10, 0.72)' : 'rgba(15, 8, 3, 0.68)';
  ctx.lineWidth = 2;
  for (const py of [72, 146, 222, 296]) {
    ctx.beginPath(); ctx.moveTo(0, py); ctx.lineTo(W, py); ctx.stroke();
    ctx.fillStyle = isGhost ? 'rgba(52, 211, 153, 0.18)' : 'rgba(180, 134, 62, 0.28)';
    for (const nx of [22, W - 22]) {
      ctx.beginPath(); ctx.arc(nx, py - 12, 3.2, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(nx, py + 12, 3.2, 0, Math.PI * 2); ctx.fill();
    }
  }

  // Subtiler nasser Rumkrug-Abdruck auf dem Holz
  ctx.strokeStyle = isGhost ? 'rgba(52, 211, 153, 0.06)' : 'rgba(16, 8, 3, 0.28)';
  ctx.lineWidth = 3.5;
  ctx.beginPath(); ctx.arc(645, 258, 34, 0.2, Math.PI * 1.85); ctx.stroke();

  // 2. Linkes Segeltuch-Ablagefeld („Gesicherte Knochen & Pot“)
  ctx.save();
  ctx.fillStyle = isGhost ? 'rgba(6, 48, 38, 0.58)' : 'rgba(74, 52, 29, 0.56)';
  ctx.strokeStyle = isGhost ? '#10b981' : '#b48a3e';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.roundRect(16, 18, 196, H - 36, 10);
  ctx.fill(); ctx.stroke();

  ctx.fillStyle = isGhost ? '#a7f3d0' : '#fde68a';
  ctx.font = "700 13px 'Crimson Pro', Georgia, serif";
  ctx.textAlign = 'center';
  ctx.fillText(isGhost ? 'GESICHERTE SEELEN' : 'GESICHERTE KNOCHEN', 114, 38);

  // Münzstapel + Pot unten links auf dem Tuch
  const stackSpr = window.getTavernPropCanvas ? getTavernPropCanvas('coin_stack') : null;
  const coinSpr  = window.getTavernPropCanvas ? getTavernPropCanvas('doubloon')   : null;
  if (stackSpr) ctx.drawImage(stackSpr, 22, H - 96, 68, 68);
  if (coinSpr && zilchState.bet >= 150) ctx.drawImage(coinSpr, 74, H - 72, 42, 42);
  ctx.fillStyle = '#ffd700';
  ctx.font = "700 14px 'Crimson Pro', Georgia, serif";
  ctx.textAlign = 'left';
  const potGold = Math.round((zilchState.bet || 0) * (zilchState.payoutMult || 2.0));
  ctx.fillText(`Pot: ${potGold} G`, 118, H - 56);
  ctx.fillStyle = '#cbd5e1';
  ctx.font = "600 12px 'Crimson Pro', Georgia, serif";
  ctx.fillText(`Topf: +${zilchState.turnAccum} Pkt`, 118, H - 38);
  ctx.restore();

  // 3. Mittlere Würfel-Mulde (Kreidering auf den Planken)
  ctx.save();
  ctx.strokeStyle = isGhost ? 'rgba(52, 211, 153, 0.22)' : 'rgba(245, 214, 135, 0.18)';
  ctx.setLineDash([8, 6]);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(398, 190, 158, 132, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  // Goldener Blitz bei „HEISSE KNOCHEN“ (alle 6 getroffen!)
  if (now < zilchState.hotDiceFlashUntilMs) {
    const a = Math.min(0.45, (zilchState.hotDiceFlashUntilMs - now) / 1400);
    const hg = ctx.createRadialGradient(398, 190, 12, 398, 190, 175);
    hg.addColorStop(0, isGhost ? `rgba(52,211,153,${a})` : `rgba(253,224,71,${a})`);
    hg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = hg;
    ctx.beginPath(); ctx.arc(398, 190, 175, 0, Math.PI * 2); ctx.fill();
  }

  // 4. Würfelbecher oben rechts neben der Mulde (mit 4-Frame-Schüttel- & Auskipp-Animation!)
  let cupFrame = 0;
  let rollProg = 1.0;
  if (zilchState.animRolling) {
    rollProg = Math.min(1, (now - zilchState.animStartMs) / Math.max(1, zilchState.animDurationMs));
    cupFrame = rollProg < 0.22 ? 1 : (rollProg < 0.48 ? 2 : 3);
  } else if (zilchState.phase === 'rolled' || zilchState.phase === 'player_zilch_pause') {
    cupFrame = 3; // Liegt ausgekippt am Rand
  }
  const cupSpr = window.getTavernCupCanvas ? getTavernCupCanvas(cupFrame, isGhost) : null;
  const cupX = 566, cupY = 126;
  if (cupSpr) {
    ctx.save();
    const shakeOff = zilchState.animRolling && cupFrame <= 2 ? Math.sin(now * 0.06) * 5 : 0;
    ctx.drawImage(cupSpr, cupX - 58 + shakeOff, cupY - 58, 116, 116);
    ctx.restore();
  }

  // 5. Alle 6 Würfel zeichnen (Gesicherte links auf dem Tuch, Aktive/Geworfene in der Tischmitte!)
  zilchState.hitBoxes = [];
  let lockedIdx = 0;
  zilchState.dice.forEach((d, idx) => {
    const isRollingThis = zilchState.animRolling && !d.locked;
    let dx, dy, sz = 72, rot = d.angle || 0;

    if (d.locked) {
      const col = lockedIdx % 2;
      const row = Math.floor(lockedIdx / 2);
      lockedIdx++;
      dx = 74 + col * 80;
      dy = 82 + row * 66;
      sz = 62;
      rot = 0;
    } else if (isRollingThis) {
      // Würfel schießen aus der Becheröffnung (cupX-24, cupY+18) auf ihren Zielplatz (d.tx, d.ty)!
      const t = Math.min(1, Math.max(0, (rollProg - 0.16) / 0.84));
      const ease = 1 - Math.pow(1 - t, 3);
      dx = (cupX - 28) + (d.tx - (cupX - 28)) * ease;
      dy = (cupY + 14) + (d.ty - (cupY + 14)) * ease - Math.sin(t * Math.PI) * 22;
      rot = (1 - ease) * 3.5 + d.angle;
    } else {
      dx = d.tx || (295 + (idx % 3) * 92);
      dy = d.ty || (150 + Math.floor(idx / 3) * 88);
    }

    // Weicher Schlagschatten auf der Tischplatte
    ctx.save();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
    ctx.beginPath();
    ctx.ellipse(dx + 3, dy + sz * 0.34, sz * 0.36, sz * 0.20, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Auswahl-Ring für angeklickte Knochen (vor dem Weiterwürfeln / Anschreiben)
    if (d.selected && !d.locked) {
      ctx.save();
      ctx.strokeStyle = isGhost ? '#34d399' : '#fde047';
      ctx.fillStyle = isGhost ? 'rgba(16, 185, 129, 0.22)' : 'rgba(250, 204, 21, 0.22)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(dx, dy + 2, sz * 0.48, 0, Math.PI * 2);
      ctx.fill(); ctx.stroke();
      ctx.restore();
    }

    const rFrame = (isRollingThis && rollProg < 0.78) ? (Math.floor(now / 70 + idx) % 2) : -1;
    const dieSpr = window.getTavernDieCanvas ? getTavernDieCanvas(d.val, isGhost, rFrame) : null;
    if (dieSpr) {
      ctx.save();
      ctx.translate(dx, dy - (d.selected && !d.locked ? 5 : 0));
      ctx.rotate(rot * 0.28); // Dezente Drehung bewahrt die echte Top-Left-Lichtkante!
      ctx.drawImage(dieSpr, -sz * 0.5, -sz * 0.5, sz, sz);
      ctx.restore();
    } else {
      drawFallbackDieOnTable(ctx, dx, dy, sz * 0.85, d.val, isGhost);
    }

    // Kleines Tasten-Badge [1]..[6] im aktiven Auswahlmodus
    if (zilchState.phase === 'rolled' && !d.locked && !isRollingThis) {
      zilchState.hitBoxes.push({ idx, x: dx, y: dy, r: sz * 0.48 });
      ctx.save();
      ctx.fillStyle = d.selected ? '#fde047' : 'rgba(15, 23, 42, 0.82)';
      ctx.strokeStyle = '#b48a3e';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(dx + sz * 0.30, dy - sz * 0.30, 9.5, 0, Math.PI * 2);
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = d.selected ? '#0f172a' : '#e2e8f0';
      ctx.font = "700 11px 'Crimson Pro', Georgia, serif";
      ctx.textAlign = 'center';
      ctx.fillText(String(idx + 1), dx + sz * 0.30, dy - sz * 0.30 + 3.5);
      ctx.restore();
    }
  });

  // 6. Animierte Tavernen-Lichtquelle rechts oben + pulsierender Lichtkegel über das ganze Holzbrett!
  const lightFrameIdx = Math.floor(now / 155) % 4;
  const lightSpr = window.getTavernLightFrameCanvas ? getTavernLightFrameCanvas(lightRow, lightFrameIdx) : null;
  const lx = W - 78, ly = 84;

  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  const flicker = 0.88 + Math.sin(now * 0.011) * 0.08 + (lightFrameIdx === 1 ? 0.08 : 0);
  const auraR = 310 * flicker;
  const auraGrad = ctx.createRadialGradient(lx, ly - 8, 8, lx, ly, auraR);
  if (isGhost) {
    auraGrad.addColorStop(0, 'rgba(52, 211, 153, 0.28)');
    auraGrad.addColorStop(0.45, 'rgba(16, 185, 129, 0.10)');
    auraGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  } else {
    auraGrad.addColorStop(0, 'rgba(255, 204, 102, 0.30)');
    auraGrad.addColorStop(0.48, 'rgba(217, 119, 6, 0.11)');
    auraGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  }
  ctx.fillStyle = auraGrad;
  ctx.fillRect(0, 0, W, H);
  if (lightSpr) {
    ctx.drawImage(lightSpr, lx - 66, ly - 66, 132, 132);
  }
  ctx.restore();

  // 7. Dramatischer „ ABGESOFFEN!“-Totenkopf-Stempel bei Fehlwurf!
  if (zilchState.phase === 'player_zilch_pause' || now < zilchState.bustStampUntilMs) {
    const skullSpr = window.getTavernPropCanvas ? getTavernPropCanvas('skull_bust') : null;
    ctx.save();
    ctx.fillStyle = 'rgba(127, 29, 29, 0.42)';
    ctx.beginPath();
    ctx.roundRect(246, 124, 308, 122, 14);
    ctx.fill();
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    if (skullSpr) ctx.drawImage(skullSpr, 256, 132, 96, 96);
    ctx.fillStyle = '#fecaca';
    ctx.font = "400 26.5px 'Pirata One', Georgia, serif";
    ctx.textAlign = 'left';
    ctx.shadowColor = '#000'; ctx.shadowBlur = 8;
    ctx.fillText(t('knobeln.bustStamp'), 356, 182);
    ctx.font = "700 13px 'Crimson Pro', Georgia, serif";
    ctx.fillStyle = '#fde68a';
    ctx.fillText(t('knobeln.bustSub'), 358, 206);
    ctx.restore();
  }

  // Äußere dunkle Rahmen-Vignette
  ctx.strokeStyle = isGhost ? '#10b981' : '#8b6914';
  ctx.lineWidth = 3;
  ctx.strokeRect(1.5, 1.5, W - 3, H - 3);
  ctx.restore();
};

window.renderZilchModal = function() {
  const body = document.getElementById('zilchBody');
  if (!body) return;

  const isGhost = isKnobelnGhostTheme();
  const opp = zilchState.opponent || resolveKnobelnOpponent();
  const oppSvg = window.renderPortraitSprite ? renderPortraitSprite(opp.portraitId || 'freibeuter:2', !!opp.isGhost) : '';
  const selVals = zilchState.dice.filter(d => !d.locked && d.selected).map(d => d.val);
  const evalRes = evaluateZilchSelection(selVals);
  const potentialTotal = zilchState.turnAccum + (evalRes.valid ? evalRes.score : 0);
  const minBank = zilchState.highRollerMode ? 400 : 300;
  const curGold = (window.game && Math.floor(game.gold)) || 0;
  const isBanned = zilchState.venue === 'port' && isPlayerBannedFromPortTables();
  const tableCap = zilchState.highRollerMode ? GAMBLE_MAX_BET_BLOODGOLD : GAMBLE_MAX_BET_STANDARD;
  const maxTableBet = Math.min(curGold, tableCap);
  const canSwitchMode = (zilchState.phase === 'idle' || zilchState.phase === 'done');
  const canTakeLoan = zilchState.venue === 'port' && (zilchState.phase === 'idle' || zilchState.phase === 'done') && curGold < 50 && window.currentPort && !window.currentPort.sharkLoanTaken;

  body.innerHTML = `
    <div style="display:flex; flex-direction:column; gap:10px;">
      <!-- Gegner-Leiste & Punktestand am oberen Tischrand -->
      <div class="card-box" style="background:${isGhost ? '#051a16' : '#120c07'}; border:2px solid ${zilchState.highRollerMode ? '#ef4444' : (isGhost ? '#10b981' : '#c59b38')}; padding:9px 14px;">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
          <div style="display:flex; align-items:center; gap:10px;">
            ${window.renderPortraitBox ? renderPortraitBox(oppSvg, 52, isGhost ? '#34d399' : '#d4af37', !!opp.isGhost) : ''}
            <div>
              <div style="font-weight:bold; color:${isGhost ? '#6ee7b7' : '#fde68a'}; font-size:14px;">${escapeHtml(opp.name)} <span style="font-size:11px; color:#94a3b8;">(${escapeHtml(opp.title || '')})</span></div>
              <div style="font-size:11.5px; color:#cbd5e1; font-style:italic;">${escapeHtml(opp.quote || '')}</div>
            </div>
          </div>
          <div style="display:flex; align-items:center; gap:18px; text-align:right;">
            <div>
              <div style="font-size:10.5px; color:#94a3b8;">DEIN KERBHOLZ</div>
              <div style="color:#4ade80; font-size:18px; font-weight:bold;">${zilchState.playerBank} <span style="font-size:12px; color:#94a3b8;">/ ${zilchState.targetScore}</span></div>
            </div>
            <div>
              <div style="font-size:10.5px; color:#94a3b8;">GEGNER</div>
              <div style="color:#f87171; font-size:18px; font-weight:bold;">${zilchState.aiBank} <span style="font-size:12px; color:#94a3b8;">/ ${zilchState.targetScore}</span></div>
 </div>
 <div>
 <div style="font-size:10.5px; color:#94a3b8;">BORDKASSE</div>
 <div style="color:#ffd700; font-size:16px; font-weight:bold;"> ${curGold}</div>
            </div>
          </div>
        </div>
        ${canSwitchMode ? `
          <div style="margin-top:7px; padding-top:6px; border-top:1px solid rgba(197,155,56,0.22); display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px;">
            <span style="font-size:11px; color:${zilchState.highRollerMode ? '#fca5a5' : '#94a3b8'};">${zilchState.highRollerMode ? t('highStakes.stakeHint') : '1 = 100 • 5 = 50 • Drilling = Auge×100 (1er = 1000) • 3 Paare = 1000 • Straße = 1500'}</span>
            <button class="sm-btn" style="padding:4px 12px; font-size:11px; border-color:${zilchState.highRollerMode ? '#ef4444' : '#c59b38'}; background:${zilchState.highRollerMode ? '#7f1d1d' : '#1f140a'}; color:#fde047;" onclick="toggleZilchHighRollerMode()">
              ${zilchState.highRollerMode ? 'BLUTGOLD-TISCH AKTIV (Ziel 3.500 • Min. 400 • bis 1.000 G • 2.2× Pot)' : 'Auf Blutgold-Risikotisch wechseln (bis 1.000 G • 2.2× Pot)'}
            </button>
          </div>
        ` : ''}
      </div>

      <!-- Echtes interaktives Eichentisch-Spielbrett (Canvas) -->
      <div style="position:relative; display:flex; justify-content:center;">
        <canvas id="knobelnTableCanvas" width="780" height="336" onclick="handleKnobelnCanvasClick(event)" style="width:100%; max-width:780px; height:auto; border-radius:8px; cursor:${zilchState.phase === 'rolled' ? 'pointer' : 'default'}; box-shadow:0 10px 28px rgba(0,0,0,0.65);"></canvas>
      </div>

      <!-- Status-Spruchband -->
      <div class="card-box" style="text-align:center; font-size:13px; color:#fef08a; background:#0d131a; padding:8px 12px;">
        ${zilchState.statusText}
      </div>

      <!-- Aktionsleiste -->
      <div style="display:flex; justify-content:center; gap:9px; flex-wrap:wrap;">
        ${zilchState.phase === 'rolling_anim' ? `
 <button class="primary-btn" disabled> Knochen rollen…</button>
 ` : (zilchState.phase === 'rolled' ? `
 <button class="sm-btn" style="padding:8px 12px; border-color:#38bdf8; color:#bae6fd;" onclick="selectAllScoringKnobelnDice()" title="Alle wertenden Würfel greifen [Taste A]"> Alle Treffer [A]</button>
 <button class="primary-btn" ${!evalRes.valid ? 'disabled' : ''} onclick="rollZilchDice(false)"> Weiterknobeln [Leertaste] ${evalRes.valid ? `(+${evalRes.score})` : ''}</button>
          <button class="action-btn" style="padding:8px 18px; font-size:13.5px; border-color:#4ade80;" ${!evalRes.valid || potentialTotal < minBank ? 'disabled' : ''} onclick="bankZilchPoints()">
 <span> ${potentialTotal} Pkt anschreiben [Enter] (Min. ${minBank})</span>
          </button>
        ` : (zilchState.phase === 'player_zilch_pause' ? `
 <button class="primary-btn" style="background:#991b1b; border-color:#fca5a5;" onclick="executeZilchAiTurn(0)"> Becher an ${escapeHtml(opp.name)} übergeben [Leertaste] -></button>
        ` : (zilchState.phase === 'ai_summary' ? `
 <button class="primary-btn" onclick="rollZilchDice(true)"> Becher schütteln &amp; werfen! [Leertaste]</button>
 ` : (isBanned ? `
 <button class="primary-btn" disabled> Würfeltisch bis morgen gesperrt (Hauslimit erreicht)</button>
 ` : `
          <button class="primary-btn" ${curGold < 50 ? 'disabled' : ''} onclick="startZilchMatch(50)"> 50 G</button>
 <button class="primary-btn" ${curGold < 150 ? 'disabled' : ''} onclick="startZilchMatch(150)"> 150 G</button>
 <button class="primary-btn" style="background:#0f766e; border-color:#2dd4bf;" ${curGold < 300 ? 'disabled' : ''} onclick="startZilchMatch(300)"> 300 G</button>
 <button class="primary-btn" style="background:#7c2d12; border-color:#fb923c;" ${curGold < 500 ? 'disabled' : ''} onclick="startZilchMatch(500)"> 500 G</button>
 ${zilchState.highRollerMode ? `<button class="primary-btn" style="background:#581c87; border-color:#c084fc;" ${curGold < 1000 ? 'disabled' : ''} onclick="startZilchMatch(1000)"> 1.000 G</button>` : ''}
          <button class="action-btn danger" style="border-color:#ffd700; padding:8px 16px;" ${maxTableBet < 25 ? 'disabled' : ''} onclick="startZilchMatch(0, true)"> Max-Einsatz (${maxTableBet} )</button>
 `))))}
        ${canTakeLoan && !isBanned ? `<button class="action-btn danger" style="width:100%; margin-top:4px; justify-content:center;" onclick="takeTavernSharkLoan()"><span> Beim Hafen-Wucherer 500 G leihen (-12% Crew-Moral, -6 Ruf)</span></button>` : ''}
      </div>
    </div>
  `;

  drawKnobelnBoardCanvas();
  startKnobelnAnimLoop();
};
