// ============================================================================
// skilltrees.js - 1714 - Blood and Doubloons (v0.3.0 Modul 4)
//   - Tiefgehende, sich GEGENSEITIG AUSSCHLIESSENDE Kapitäns-Skilltrees:
//     4 Hauptbäume × 11 Knoten über 5 Tiefenstufen (= 44 Knoten!) mit
//     strikter Pfad-Entscheidung (exclusiveGroup) & 2 exklusiven End-Doktrinen!
//   - Erweiterte 7-Knoten-Offiziers-Skilltrees über 4 Tiefenstufen, ebenfalls
//     mit gegenseitigem Pfad-Ausschluss pro Offizier!
//   - Volle Integration der 26 Kapitäns-Perks (inkl. Exklusiv-Perks)
// ============================================================================

window.skillTreeUiState = {
  selectedSubject: 'captain',
  selectedBranch: 'artillery'
};

window.CAPTAIN_SKILL_BRANCHES = {
  artillery: {
    id: 'artillery',
    icon: '💥',
    color: '#ef4444',
    title_de: 'Artillerie & Feuerleitung',
    title_en: 'Artillery & Gunnery',
    subtitle_de: 'Entscheide dich ab Stufe 2 zwischen Pfad A „Belagerungs- & Brand-Artillerie“ (oben) oder Pfad B „Schnellfeuer- & Präzisions-Jagd“ (unten)!',
    baseSkillKey: 'gunnery',
    nodes: [
      { id: 'art_root', maxRank: 3, x: 8, y: 50, req: [], icon: '💣', name_de: 'Geschützdrill', desc_de: '+4% Nachladen & +3% Schaden pro Rang.', mods: { reloadMult: 0.04, damageMult: 0.03 } },
      { id: 'art_n1', maxRank: 2, x: 28, y: 24, req: ['art_root'], exclusiveGroup: 'art_path', icon: '🔥', name_de: 'Schwere Pulverladungen', desc_de: 'EXKLUSIV PFAD A: +7% Kanonenschaden & +3% Reichweite/Rang.', mods: { damageMult: 0.07, rangeMult: 0.03 } },
      { id: 'art_s1', maxRank: 2, x: 28, y: 76, req: ['art_root'], exclusiveGroup: 'art_path', icon: '⚡', name_de: 'Flinke Ladeschützen', desc_de: 'EXKLUSIV PFAD B: +7% Nachladetempo & -0.25s Rüstzeit/Rang.', mods: { reloadMult: 0.07, modeSwitchSec: -0.25 } },

      { id: 'art_n2a', maxRank: 2, x: 50, y: 13, req: ['art_n1'], exclusiveGroup: 'art_n_sub', icon: '🧨', name_de: 'Glühende Brandkugeln', desc_de: 'EXKLUSIV: +9% Kanonenschaden pro Rang.', mods: { damageMult: 0.09 } },
      { id: 'art_n2b', maxRank: 2, x: 50, y: 36, req: ['art_n1'], exclusiveGroup: 'art_n_sub', icon: '🏰', name_de: 'Bastions-Brecher', desc_de: 'EXKLUSIV: +6% Schaden, +5% Reichweite & +25 Rumpf-HP/Rang.', mods: { damageMult: 0.06, rangeMult: 0.05, hullBonus: 25 } },
      { id: 'art_s2a', maxRank: 2, x: 50, y: 64, req: ['art_s1'], exclusiveGroup: 'art_s_sub', icon: '⛓️', name_de: 'Takelage-Zerfetzer', desc_de: 'EXKLUSIV: +6% Reichweite & +4% Segeltempo/Rang.', mods: { rangeMult: 0.06, speedMult: 0.04 } },
      { id: 'art_s2b', maxRank: 2, x: 50, y: 87, req: ['art_s1'], exclusiveGroup: 'art_s_sub', icon: '🎯', name_de: 'Kartätschen-Hagel', desc_de: 'EXKLUSIV: +10% Enter-Fernkampf & +6% Nachladen/Rang.', mods: { boardingRangedBonus: 0.10, reloadMult: 0.06 } },

      { id: 'art_n3', maxRank: 2, x: 72, y: 24, req: ['art_n2a', 'art_n2b'], icon: '🛡️', name_de: 'Verstärkte Lafetten', desc_de: '+6% Schaden, +30 Rumpf-HP & -8% Crewverlust/Rang.', mods: { damageMult: 0.06, hullBonus: 30, crewLossReduction: 0.08 } },
      { id: 'art_s3', maxRank: 2, x: 72, y: 76, req: ['art_s2a', 'art_s2b'], icon: '🧭', name_de: 'Rollende Salvenfolge', desc_de: '+7% Nachladen & +8% Crew-Effizienz/Rang.', mods: { reloadMult: 0.07, crewEfficiency: 0.08 } },

      { id: 'art_n_master', maxRank: 1, x: 91, y: 24, req: ['art_n3'], exclusiveGroup: 'art_keystone', isKeystone: true, icon: '🌋', name_de: 'Höllenschlund-Doktrin', desc_de: 'MEISTER PFAD A: +18% Kanonenschaden & +10% Reichweite, aber -4% Ladetempo!', mods: { damageMult: 0.18, rangeMult: 0.10, reloadMult: -0.04 } },
      { id: 'art_s_master', maxRank: 1, x: 91, y: 76, req: ['art_s3'], exclusiveGroup: 'art_keystone', isKeystone: true, icon: '🌩️', name_de: 'Sturmfeuer-Doktrin', desc_de: 'MEISTER PFAD B: +16% Nachladetempo, -0.5s Rüstzeit & +10% Crew-Effizienz!', mods: { reloadMult: 0.16, modeSwitchSec: -0.5, crewEfficiency: 0.10 } }
    ]
  },

  seamanship: {
    id: 'seamanship',
    icon: '⛵',
    color: '#38bdf8',
    title_de: 'Navigation & Schiffbau',
    title_en: 'Navigation & Shipcraft',
    subtitle_de: 'Wähle zwischen Pfad A „Windjäger, Kundschafter & Korsarensegel“ (oben) oder Pfad B „Eichenpanzer, Sturm- & Riff-Bollwerk“ (unten)!',
    baseSkillKey: 'seamanship',
    nodes: [
      { id: 'sea_root', maxRank: 3, x: 8, y: 50, req: [], icon: '🧭', name_de: 'Steuermannskunst', desc_de: '+3% Segeltempo & +4% Wendigkeit pro Rang.', mods: { speedMult: 0.03, turnMult: 0.04 } },
      { id: 'sea_n1', maxRank: 2, x: 28, y: 24, req: ['sea_root'], exclusiveGroup: 'sea_path', icon: '💨', name_de: 'Renn-Takelage', desc_de: 'EXKLUSIV PFAD A: +6% Segeltempo & +5% Wendigkeit/Rang.', mods: { speedMult: 0.06, turnMult: 0.05 } },
      { id: 'sea_s1', maxRank: 2, x: 28, y: 76, req: ['sea_root'], exclusiveGroup: 'sea_path', icon: '🛡️', name_de: 'Doppelte Eichenspanten', desc_de: 'EXKLUSIV PFAD B: +45 Max. Rumpf-HP & +15% Sturmschutz/Rang.', mods: { hullBonus: 45, stormShield: 0.15 } },

      { id: 'sea_n2a', maxRank: 2, x: 50, y: 13, req: ['sea_n1'], exclusiveGroup: 'sea_n_sub', icon: '🌊', name_de: 'Golfstrom-Reiter', desc_de: 'EXKLUSIV: +18% Strömungsschub & +4% Tempo/Rang.', mods: { currentBoost: 0.18, speedMult: 0.04 } },
      { id: 'sea_n2b', maxRank: 2, x: 50, y: 36, req: ['sea_n1'], exclusiveGroup: 'sea_n_sub', icon: '🔭', name_de: 'Horizont-Aufklärer', desc_de: 'EXKLUSIV: +18% Sichtweite & +25% Fernglas-Tempo/Rang.', mods: { sightMult: 0.18, spyglassSpeed: 0.25 } },
      { id: 'sea_s2a', maxRank: 2, x: 50, y: 64, req: ['sea_s1'], exclusiveGroup: 'sea_s_sub', icon: '🪸', name_de: 'Eisenbeschlagener Kiel', desc_de: 'EXKLUSIV: +22% Riffschutz & +30 Rumpf-HP/Rang.', mods: { reefDamageReduction: 0.22, hullBonus: 30 } },
      { id: 'sea_s2b', maxRank: 2, x: 50, y: 87, req: ['sea_s1'], exclusiveGroup: 'sea_s_sub', icon: '🪵', name_de: 'See-Zimmermannstrupp', desc_de: 'EXKLUSIV: +0.9 Rumpf- & +0.9 Segel-Reparatur auf See/Rang.', mods: { hullRegen: 0.9, sailRegen: 0.9 } },

      { id: 'sea_n3', maxRank: 2, x: 72, y: 24, req: ['sea_n2a', 'sea_n2b'], icon: '🦅', name_de: 'Phantom-Wende', desc_de: '+7% Ruder-Wendigkeit & +12% Schatzbonus/Rang.', mods: { turnMult: 0.07, treasureBonus: 0.12 } },
      { id: 'sea_s3', maxRank: 2, x: 72, y: 76, req: ['sea_s2a', 'sea_s2b'], icon: '⚓', name_de: 'Sturm-Bollwerk', desc_de: '+16% Sturm-/Mahlstromschutz & +8% Werftrabatt/Rang.', mods: { stormShield: 0.16, shipyardDiscount: 0.08 } },

      { id: 'sea_n_master', maxRank: 1, x: 91, y: 24, req: ['sea_n3'], exclusiveGroup: 'sea_keystone', isKeystone: true, icon: '🔱', name_de: 'Fliegender Passat-Geist', desc_de: 'MEISTER PFAD A: +11% Segeltempo, +12% Wendigkeit & +25% Strömungsschub!', mods: { speedMult: 0.11, turnMult: 0.12, currentBoost: 0.25 } },
      { id: 'sea_s_master', maxRank: 1, x: 91, y: 76, req: ['sea_s3'], exclusiveGroup: 'sea_keystone', isKeystone: true, icon: '🏰', name_de: 'Schwimmende Seefestung', desc_de: 'MEISTER PFAD B: +130 Max. Rumpf-HP, +1.5 Rumpf-Rep. & +25% Riffschutz!', mods: { hullBonus: 130, hullRegen: 1.5, reefDamageReduction: 0.25 } }
    ]
  },

  commerce: {
    id: 'commerce',
    icon: '⚖️',
    color: '#fbbf24',
    title_de: 'Handel, Kolonie & Schmuggel',
    title_en: 'Commerce, Colony & Smuggling',
    subtitle_de: 'Wähle zwischen Pfad A „Ehrbarer Handelsmagnat & Kolonieherr“ (oben) oder Pfad B „Schatten-Schmuggler, Schatz- & Beutejäger“ (unten)!',
    baseSkillKey: 'commerce',
    nodes: [
      { id: 'com_root', maxRank: 3, x: 8, y: 50, req: [], icon: '📦', name_de: 'Laderaum-Logistik', desc_de: '+10 Frachtraum & +3% Handelspreise pro Rang.', mods: { cargoBonus: 10, tradeBonus: 0.03 } },
      { id: 'com_n1', maxRank: 2, x: 28, y: 24, req: ['com_root'], exclusiveGroup: 'com_path', icon: '🪙', name_de: 'Kontor-Privilegien', desc_de: 'EXKLUSIV PFAD A: +6% Kontor-Handelspreise & +8% Werftrabatt/Rang.', mods: { tradeBonus: 0.06, shipyardDiscount: 0.08 } },
      { id: 'com_s1', maxRank: 2, x: 28, y: 76, req: ['com_root'], exclusiveGroup: 'com_path', icon: '🕶️', name_de: 'Geheime Schmuggelbucht', desc_de: 'EXKLUSIV PFAD B: +11% Kaperbeute & +14% Schatzbonus/Rang.', mods: { lootMult: 0.11, treasureBonus: 0.14 } },

      { id: 'com_n2a', maxRank: 2, x: 50, y: 13, req: ['com_n1'], exclusiveGroup: 'com_n_sub', icon: '🏛️', name_de: 'Gouverneurs-Gunst', desc_de: 'EXKLUSIV: +12% Kolonie-Baurabatt & +14 Frachtraum/Rang.', mods: { baseBuildDiscount: 0.12, cargoBonus: 14 } },
      { id: 'com_n2b', maxRank: 2, x: 50, y: 36, req: ['com_n1'], exclusiveGroup: 'com_n_sub', icon: '🐀', name_de: 'Saubere Handelskammer', desc_de: 'EXKLUSIV: +2.0 Rattenjagd/Tag & -9% Proviantbedarf/Rang.', mods: { ratKillPower: 2.0, foodConsumptionMult: -0.09 } },
      { id: 'com_s2a', maxRank: 2, x: 50, y: 64, req: ['com_s1'], exclusiveGroup: 'com_s_sub', icon: '🏴‍☠️', name_de: 'Prisen-Ausschlachter', desc_de: 'EXKLUSIV: +12% Prisenbeute & +5% Segeltempo/Rang.', mods: { lootMult: 0.12, speedMult: 0.05 } },
      { id: 'com_s2b', maxRank: 2, x: 50, y: 87, req: ['com_s1'], exclusiveGroup: 'com_s_sub', icon: '🌴', name_de: 'Wildnis-Plünderer', desc_de: 'EXKLUSIV: +25% Landgang-Ertrag & +18% Schatzbonus/Rang.', mods: { forageBonus: 0.25, treasureBonus: 0.18 } },

      { id: 'com_n3', maxRank: 2, x: 72, y: 24, req: ['com_n2a', 'com_n2b'], icon: '📜', name_de: 'Kompanie-Flottenbrief', desc_de: '+5% Handelspreise & +16 Frachtraum/Rang.', mods: { tradeBonus: 0.05, cargoBonus: 16 } },
      { id: 'com_s3', maxRank: 2, x: 72, y: 76, req: ['com_s2a', 'com_s2b'], icon: '🗝️', name_de: 'Relikt-Spürsinn', desc_de: '+15% Schatzbonus, +10% Sichtweite & -8% Rumbedarf/Rang.', mods: { treasureBonus: 0.15, sightMult: 0.10, rumConsumptionMult: -0.08 } },

      { id: 'com_n_master', maxRank: 1, x: 91, y: 24, req: ['com_n3'], exclusiveGroup: 'com_keystone', isKeystone: true, icon: '👑', name_de: 'Vizekönig des Handels', desc_de: 'MEISTER PFAD A: +14% Kontorpreise, +36 Frachtraum & -15% Werftkosten!', mods: { tradeBonus: 0.14, cargoBonus: 36, shipyardDiscount: 0.15 } },
      { id: 'com_s_master', maxRank: 1, x: 91, y: 76, req: ['com_s3'], exclusiveGroup: 'com_keystone', isKeystone: true, icon: '💎', name_de: 'Legende von El Dorado', desc_de: 'MEISTER PFAD B: +25% Prisenbeute, +30% Schatzbonus & +6% Segeltempo!', mods: { lootMult: 0.25, treasureBonus: 0.30, speedMult: 0.06 } }
    ]
  },

  boarding: {
    id: 'boarding',
    icon: '⚔️',
    color: '#a855f7',
    title_de: 'Enterkampf, Duell & Führung',
    title_en: 'Boarding, Duel & Command',
    subtitle_de: 'Wähle zwischen Pfad A „Blutige Enterstürme & Fechtmeister“ (oben) oder Pfad B „Eiserner Flotten-Kommandant & Schiffs-Arztkunst“ (unten)!',
    baseSkillKey: 'leadership',
    nodes: [
      { id: 'brd_root', maxRank: 3, x: 8, y: 50, req: [], icon: '🏴‍☠️', name_de: 'Autorität an Deck', desc_de: '+5 Max. Crew & +0.12 Moral-Erholung pro Rang.', mods: { crewCapBonus: 5, moraleRegen: 0.12 } },
      { id: 'brd_n1', maxRank: 2, x: 28, y: 24, req: ['brd_root'], exclusiveGroup: 'brd_path', icon: '🗡️', name_de: 'Blutiger Entersturm', desc_de: 'EXKLUSIV PFAD A: +10% Enter-Nahkampf & +8% Prisenbeute/Rang.', mods: { boardingMeleeBonus: 0.10, lootMult: 0.08 } },
      { id: 'brd_s1', maxRank: 2, x: 28, y: 76, req: ['brd_root'], exclusiveGroup: 'brd_path', icon: '🎖️', name_de: 'Wach- & Gefechtsordnung', desc_de: 'EXKLUSIV PFAD B: +10% Crew-Effizienz & +10% Verlustschutz/Rang.', mods: { crewEfficiency: 0.10, crewLossReduction: 0.10 } },

      { id: 'brd_n2a', maxRank: 2, x: 50, y: 13, req: ['brd_n1'], exclusiveGroup: 'brd_n_sub', icon: '🤺', name_de: 'Meister der Klinge', desc_de: 'EXKLUSIV: +3 Duell-Meisterschaft (Hieb/Stich/Parade) & +8% Nahkampf/Rang.', mods: { duelMastery: 3, boardingMeleeBonus: 0.08 } },
      { id: 'brd_n2b', maxRank: 2, x: 50, y: 36, req: ['brd_n1'], exclusiveGroup: 'brd_n_sub', icon: '🔫', name_de: 'Pistolen-Gurtsturm', desc_de: 'EXKLUSIV: +12% Enter-Fernkampf & -0.25s Rüstzeit/Rang.', mods: { boardingRangedBonus: 0.12, modeSwitchSec: -0.25 } },
      { id: 'brd_s2a', maxRank: 2, x: 50, y: 64, req: ['brd_s1'], exclusiveGroup: 'brd_s_sub', icon: '🍻', name_de: 'Unerschütterliche Crew', desc_de: 'EXKLUSIV: +0.25 Moral-Erholung & -9% Rumverbrauch/Rang.', mods: { moraleRegen: 0.25, rumConsumptionMult: -0.09 } },
      { id: 'brd_s2b', maxRank: 2, x: 50, y: 87, req: ['brd_s1'], exclusiveGroup: 'brd_s_sub', icon: '🩸', name_de: 'Chirurgen-Disziplin', desc_de: 'EXKLUSIV: +20% Seuchenschutz & +0.9 Wundheilung/Rang.', mods: { diseaseResist: 0.20, woundedHealRate: 0.9 } },

      { id: 'brd_n3', maxRank: 2, x: 72, y: 24, req: ['brd_n2a', 'brd_n2b'], icon: '💀', name_de: 'Furchteinflößender Ruf', desc_de: '+9% Enter-Nah-/Fernkampf & +6 Max. Crew/Rang.', mods: { boardingMeleeBonus: 0.09, boardingRangedBonus: 0.09, crewCapBonus: 6 } },
      { id: 'brd_s3', maxRank: 2, x: 72, y: 76, req: ['brd_s2a', 'brd_s2b'], icon: '⚓', name_de: 'Geschwader-Stabsdienst', desc_de: '+10% Crew-Effizienz, +8 Max. Crew & -8% Proviantbedarf/Rang.', mods: { crewEfficiency: 0.10, crewCapBonus: 8, foodConsumptionMult: -0.08 } },

      { id: 'brd_n_master', maxRank: 1, x: 91, y: 24, req: ['brd_n3'], exclusiveGroup: 'brd_keystone', isKeystone: true, icon: '☠️', name_de: 'Fürst der Enterschlacht', desc_de: 'MEISTER PFAD A: +20% Enterkampf, +5 Duell-Meisterschaft & +18% Beute!', mods: { boardingMeleeBonus: 0.20, boardingRangedBonus: 0.15, duelMastery: 5, lootMult: 0.18 } },
      { id: 'brd_s_master', maxRank: 1, x: 91, y: 76, req: ['brd_s3'], exclusiveGroup: 'brd_keystone', isKeystone: true, icon: '👑', name_de: 'Eiserner Großadmiral', desc_de: 'MEISTER PFAD B: +22% Crew-Effizienz, +18 Max. Crew & -25% Crewverluste!', mods: { crewEfficiency: 0.22, crewCapBonus: 18, crewLossReduction: 0.25 } }
    ]
  }
};

const OFFICER_TREE_ARCHETYPES = {
  rat_catcher: [
    { id: 'off_root', maxRank: 2, x: 10, y: 50, req: [], icon: '🐀', name_de: 'Spürsinn in der Bilge', desc_de: '+1.8 Rattenjagd/Tag pro Rang.', mods: { ratKillPower: 1.8 } },
    { id: 'off_a1',   maxRank: 2, x: 36, y: 24, req: ['off_root'], exclusiveGroup: 'off_path', icon: '🔨', name_de: 'Eisen-Schlagfallen', desc_de: 'PFAD A (Jäger): +2.2 Rattenjagd/Tag pro Rang.', mods: { ratKillPower: 2.2 } },
    { id: 'off_b1',   maxRank: 2, x: 36, y: 76, req: ['off_root'], exclusiveGroup: 'off_path', icon: '🌿', name_de: 'Schwefel & Kräuter', desc_de: 'PFAD B (Hygiene): +18% Seuchenschutz & -6% Proviantbedarf/Rang.', mods: { diseaseResist: 0.18, foodConsumptionMult: -0.06 } },
    { id: 'off_a2',   maxRank: 2, x: 64, y: 24, req: ['off_a1'], icon: '🐕', name_de: 'Abgerichtete Terrier', desc_de: '+1.8 Rattenjagd & +0.12 Moral/Rang.', mods: { ratKillPower: 1.8, moraleRegen: 0.12 } },
    { id: 'off_b2',   maxRank: 2, x: 64, y: 76, req: ['off_b1'], icon: '🍖', name_de: 'Gepichte Provianttonnen', desc_de: '-8% Proviantbedarf & +10 Frachtraum/Rang.', mods: { foodConsumptionMult: -0.08, cargoBonus: 10 } },
    { id: 'off_a3',   maxRank: 1, x: 90, y: 24, req: ['off_a2'], isKeystone: true, icon: '👑', name_de: 'Kammerjäger-Meister', desc_de: 'MEISTER A: +4.0 Rattenjagd/Tag & +15% Landgang-Beute!', mods: { ratKillPower: 4.0, forageBonus: 0.15 } },
    { id: 'off_b3',   maxRank: 1, x: 90, y: 76, req: ['off_b2'], isKeystone: true, icon: '🍋', name_de: 'Hüter der Vorräte', desc_de: 'MEISTER B: +25% Seuchenschutz, +14 Frachtraum & -10% Proviant!', mods: { diseaseResist: 0.25, cargoBonus: 14, foodConsumptionMult: -0.10 } }
  ],
  combat: [
    { id: 'off_root', maxRank: 2, x: 10, y: 50, req: [], icon: '💥', name_de: 'Gefechts-Drill', desc_de: '+4% Schaden & +4% Nachladen/Rang.', mods: { damageMult: 0.04, reloadMult: 0.04 } },
    { id: 'off_a1',   maxRank: 2, x: 36, y: 24, req: ['off_root'], exclusiveGroup: 'off_path', icon: '🔥', name_de: 'Batterie-Offizier', desc_de: 'PFAD A (Artillerie): +6% Kanonenschaden & +4% Reichweite/Rang.', mods: { damageMult: 0.06, rangeMult: 0.04 } },
    { id: 'off_b1',   maxRank: 2, x: 36, y: 76, req: ['off_root'], exclusiveGroup: 'off_path', icon: '🗡️', name_de: 'Stoßtrupp-Führer', desc_de: 'PFAD B (Enterkampf): +8% Enter-Nah-/Fernkampf/Rang.', mods: { boardingMeleeBonus: 0.08, boardingRangedBonus: 0.08 } },
    { id: 'off_a2',   maxRank: 2, x: 64, y: 24, req: ['off_a1'], icon: '⚡', name_de: 'Schnellzünder', desc_de: '+6% Nachladetempo & -0.2s Rüstzeit/Rang.', mods: { reloadMult: 0.06, modeSwitchSec: -0.2 } },
    { id: 'off_b2',   maxRank: 2, x: 64, y: 76, req: ['off_b1'], icon: '🏴‍☠️', name_de: 'Prisen-Kommando', desc_de: '+9% Prisenbeute & +5 Max. Crew/Rang.', mods: { lootMult: 0.09, crewCapBonus: 5 } },
    { id: 'off_a3',   maxRank: 1, x: 90, y: 24, req: ['off_a2'], isKeystone: true, icon: '👑', name_de: 'Meister-Kanonier', desc_de: 'MEISTER A: +10% Kanonenschaden & +10% Nachladetempo!', mods: { damageMult: 0.10, reloadMult: 0.10 } },
    { id: 'off_b3',   maxRank: 1, x: 90, y: 76, req: ['off_b2'], isKeystone: true, icon: '☠️', name_de: 'Oberster Entermaat', desc_de: 'MEISTER B: +14% Enterkampf, +10% Crew-Effizienz & +8 Crew!', mods: { boardingMeleeBonus: 0.14, crewEfficiency: 0.10, crewCapBonus: 8 } }
  ],
  sailing: [
    { id: 'off_root', maxRank: 2, x: 10, y: 50, req: [], icon: '⛵', name_de: 'Seemanns-Auge', desc_de: '+3% Segeltempo & +4% Wendigkeit/Rang.', mods: { speedMult: 0.03, turnMult: 0.04 } },
    { id: 'off_a1',   maxRank: 2, x: 36, y: 24, req: ['off_root'], exclusiveGroup: 'off_path', icon: '💨', name_de: 'Renn-Steuermann', desc_de: 'PFAD A (Tempo): +5% Segeltempo & +12% Strömungsschub/Rang.', mods: { speedMult: 0.05, currentBoost: 0.12 } },
    { id: 'off_b1',   maxRank: 2, x: 36, y: 76, req: ['off_root'], exclusiveGroup: 'off_path', icon: '🔭', name_de: 'Küsten- & Riffspäher', desc_de: 'PFAD B (Aufklärung): +15% Sichtweite & +18% Riffschutz/Rang.', mods: { sightMult: 0.15, reefDamageReduction: 0.18 } },
    { id: 'off_a2',   maxRank: 2, x: 64, y: 24, req: ['off_a1'], icon: '🧭', name_de: 'Hart-am-Wind-Manöver', desc_de: '+6% Ruder-Wendigkeit & +10% Sturmschutz/Rang.', mods: { turnMult: 0.06, stormShield: 0.10 } },
    { id: 'off_b2',   maxRank: 2, x: 64, y: 76, req: ['off_b1'], icon: '🗺️', name_de: 'Schatzkarten-Deuter', desc_de: '+14% Schatzbonus & +20% Fernglas-Tempo/Rang.', mods: { treasureBonus: 0.14, spyglassSpeed: 0.20 } },
    { id: 'off_a3',   maxRank: 1, x: 90, y: 24, req: ['off_a2'], isKeystone: true, icon: '🔱', name_de: 'Meister des Ruders', desc_de: 'MEISTER A: +8% Segeltempo, +9% Wendigkeit & +18% Strömung!', mods: { speedMult: 0.08, turnMult: 0.09, currentBoost: 0.18 } },
    { id: 'off_b3',   maxRank: 1, x: 90, y: 76, req: ['off_b2'], isKeystone: true, icon: '🦅', name_de: 'Legendärer Pfadfinder', desc_de: 'MEISTER B: +25% Sichtweite, +20% Schatzbonus & +25% Riffschutz!', mods: { sightMult: 0.25, treasureBonus: 0.20, reefDamageReduction: 0.25 } }
  ],
  craft: [
    { id: 'off_root', maxRank: 2, x: 10, y: 50, req: [], icon: '🔨', name_de: 'Handwerkskunst', desc_de: '+28 Max. Rumpf-HP & +0.6 Rumpf-Rep./Rang.', mods: { hullBonus: 28, hullRegen: 0.6 } },
    { id: 'off_a1',   maxRank: 2, x: 36, y: 24, req: ['off_root'], exclusiveGroup: 'off_path', icon: '🪵', name_de: 'Panzer-Zimmermann', desc_de: 'PFAD A (Rumpfpanzer): +40 Rumpf-HP & +12% Riffschutz/Rang.', mods: { hullBonus: 40, reefDamageReduction: 0.12 } },
    { id: 'off_b1',   maxRank: 2, x: 36, y: 76, req: ['off_root'], exclusiveGroup: 'off_path', icon: '🏰', name_de: 'Werft- & Kolonieplaner', desc_de: 'PFAD B (Baumeister): +8% Werft- & +10% Baukosten-Rabatt/Rang.', mods: { shipyardDiscount: 0.08, baseBuildDiscount: 0.10 } },
    { id: 'off_a2',   maxRank: 2, x: 64, y: 24, req: ['off_a1'], icon: '⛵', name_de: 'Gefechts-Flicktrupp', desc_de: '+0.9 Rumpf- & +0.9 Segel-Reparatur auf See/Rang.', mods: { hullRegen: 0.9, sailRegen: 0.9 } },
    { id: 'off_b2',   maxRank: 2, x: 64, y: 76, req: ['off_b1'], icon: '📦', name_de: 'Raum-Optimierer', desc_de: '+12 Frachtraum & +8% Crew-Effizienz/Rang.', mods: { cargoBonus: 12, crewEfficiency: 0.08 } },
    { id: 'off_a3',   maxRank: 1, x: 90, y: 24, req: ['off_a2'], isKeystone: true, icon: '🛡️', name_de: 'Unsterbliches Holz', desc_de: 'MEISTER A: +85 Max. Rumpf-HP, +1.4 Rumpf-Rep. & +20% Sturmschutz!', mods: { hullBonus: 85, hullRegen: 1.4, stormShield: 0.20 } },
    { id: 'off_b3',   maxRank: 1, x: 90, y: 76, req: ['off_b2'], isKeystone: true, icon: '🏛️', name_de: 'Großbaumeister', desc_de: 'MEISTER B: +15% Bau-/Werftrabatt, +20 Frachtraum & Basisbau!', mods: { shipyardDiscount: 0.15, baseBuildDiscount: 0.15, cargoBonus: 20, canFoundBase: 1 } }
  ],
  support: [
    { id: 'off_root', maxRank: 2, x: 10, y: 50, req: [], icon: '⚖️', name_de: 'Quartier-Ordnung', desc_de: '+8% Crew-Effizienz & +0.12 Moral/Rang.', mods: { crewEfficiency: 0.08, moraleRegen: 0.12 } },
    { id: 'off_a1',   maxRank: 2, x: 36, y: 24, req: ['off_root'], exclusiveGroup: 'off_path', icon: '🪙', name_de: 'Faktor & Zahlmeister', desc_de: 'PFAD A (Wirtschaft): +5% Handelspreise & +10 Frachtraum/Rang.', mods: { tradeBonus: 0.05, cargoBonus: 10 } },
    { id: 'off_b1',   maxRank: 2, x: 36, y: 76, req: ['off_root'], exclusiveGroup: 'off_path', icon: '🩸', name_de: 'Schiffs-Medikus', desc_de: 'PFAD B (Fürsorge): +10% Verlustschutz & +0.8 Wundheilung/Rang.', mods: { crewLossReduction: 0.10, woundedHealRate: 0.8 } },
    { id: 'off_a2',   maxRank: 2, x: 64, y: 24, req: ['off_a1'], icon: '🏴‍☠️', name_de: 'Beute-Taxator', desc_de: '+10% Prisenbeute & -7% Rumbedarf/Rang.', mods: { lootMult: 0.10, rumConsumptionMult: -0.07 } },
    { id: 'off_b2',   maxRank: 2, x: 64, y: 76, req: ['off_b1'], icon: '🍋', name_de: 'Seuchen-Quarantäne', desc_de: '+18% Seuchenschutz & -7% Proviantbedarf/Rang.', mods: { diseaseResist: 0.18, foodConsumptionMult: -0.07 } },
    { id: 'off_a3',   maxRank: 1, x: 90, y: 24, req: ['off_a2'], isKeystone: true, icon: '👑', name_de: 'Schatzmeister der Flotte', desc_de: 'MEISTER A: +9% Handelspreise, +15% Beute & +20 Frachtraum!', mods: { tradeBonus: 0.09, lootMult: 0.15, cargoBonus: 20 } },
    { id: 'off_b3',   maxRank: 1, x: 90, y: 76, req: ['off_b2'], isKeystone: true, icon: '❤️', name_de: 'Leibarzt & Seelsorger', desc_de: 'MEISTER B: -20% Crewverluste, +0.30 Moral & +25% Seuchenschutz!', mods: { crewLossReduction: 0.20, moraleRegen: 0.30, diseaseResist: 0.25 } }
  ]
};

window.getOfficerTreeNodesForRole = function(roleId) {
  if (roleId === 'rat_catcher') return OFFICER_TREE_ARCHETYPES.rat_catcher;
  if (['gunner', 'prize_officer', 'sharpshooter', 'boatswain'].includes(roleId)) return OFFICER_TREE_ARCHETYPES.combat;
  if (['navigator', 'pilot', 'helmsman', 'lookout'].includes(roleId)) return OFFICER_TREE_ARCHETYPES.sailing;
  if (['carpenter', 'sailmaker', 'shipwright', 'master_builder'].includes(roleId)) return OFFICER_TREE_ARCHETYPES.craft;
  return OFFICER_TREE_ARCHETYPES.support;
};

window.ensureSkillTreesState = function() {
  if (!window.game || !window.player) return;
  const cap = game.captain;
  cap.treeRanks = cap.treeRanks || {};

  const allOfficers = [
    ...(player.officers || []),
    ...((game.hideout && game.hideout.stationedOfficers) || [])
  ];
  allOfficers.forEach(off => {
    if (off.level === undefined) off.level = 1;
    if (off.xp === undefined) off.xp = 0;
    if (off.xpNext === undefined) off.xpNext = 65;
    if (off.skillPoints === undefined) off.skillPoints = 1;
    off.treeRanks = off.treeRanks || {};
  });
};

function isNodeLockedByExclusivity(node, allNodes, ranksMap, memo = {}) {
  if (!node) return false;
  if (memo[node.id] !== undefined) return memo[node.id];

  if (node.exclusiveGroup && (ranksMap[node.id] || 0) === 0) {
    const rivalPicked = allNodes.some(other =>
      other.id !== node.id &&
      other.exclusiveGroup === node.exclusiveGroup &&
      (ranksMap[other.id] || 0) > 0
    );
    if (rivalPicked) {
      memo[node.id] = true;
      return true;
    }
  }

  if (node.req && node.req.length > 0 && (ranksMap[node.id] || 0) === 0) {
    const nodeById = {};
    allNodes.forEach(n => { nodeById[n.id] = n; });
    const allParentsLocked = node.req.every(rId => isNodeLockedByExclusivity(nodeById[rId], allNodes, ranksMap, memo));
    if (allParentsLocked) {
      memo[node.id] = true;
      return true;
    }
  }

  memo[node.id] = false;
  return false;
}

window.grantOfficersXP = function(amount = 15) {
  if (!window.player || !window.game || amount <= 0) return;
  ensureSkillTreesState();
  let anyLvl = false;
  (player.officers || []).forEach(off => {
    off.xp = (off.xp || 0) + amount;
    while (off.xp >= (off.xpNext || 65)) {
      off.xp -= (off.xpNext || 65);
      off.level = (off.level || 1) + 1;
      off.skillPoints = (off.skillPoints || 0) + 1;
      off.xpNext = Math.round((off.xpNext || 65) * 1.45);
      anyLvl = true;
      logEvent(`🎖️ Offizier ${off.name} erreicht Stufe ${off.level} (+1 Talentpunkt im Skilltree [I])!`);
    }
  });
  if (anyLvl && window.SoundFX) SoundFX.play('coin');
};

window.getAllSkillTreeModifiers = function() {
  const totals = {};
  if (!window.game || !window.player) return totals;
  ensureSkillTreesState();

  const capRanks = game.captain.treeRanks || {};
  for (const branch of Object.values(CAPTAIN_SKILL_BRANCHES)) {
    for (const node of branch.nodes) {
      const r = capRanks[node.id] || 0;
      if (r > 0 && node.mods) {
        for (const [k, v] of Object.entries(node.mods)) {
          totals[k] = (totals[k] || 0) + v * r;
        }
      }
    }
  }
  // Rückwärtskompatibilität für v0.2.0-Spielstände mit Knoten-ID 'brd_duelist' ("Fechtmeister-Schule")
  if ((capRanks.brd_duelist || 0) > 0 && !(capRanks.brd_n2a > 0)) {
    totals.duelMastery = (totals.duelMastery || 0) + 3 * capRanks.brd_duelist;
    totals.boardingMeleeBonus = (totals.boardingMeleeBonus || 0) + 0.10 * capRanks.brd_duelist;
  }

  (player.officers || []).forEach(off => {
    const oRanks = off.treeRanks || {};
    const nodes = getOfficerTreeNodesForRole(off.roleId);
    const moraleEff = 0.65 + 0.35 * ((off.morale || 80) / 100);
    for (const node of nodes) {
      const r = oRanks[node.id] || 0;
      if (r > 0 && node.mods) {
        for (const [k, v] of Object.entries(node.mods)) {
          const scaled = (Math.abs(v) < 4) ? (v * r * moraleEff) : Math.round(v * r);
          totals[k] = (totals[k] || 0) + scaled;
        }
      }
    }
  });

  return totals;
};

window.openSkillTreeFocus = function(subjectId = 'captain') {
  ensureSkillTreesState();
  skillTreeUiState.selectedSubject = subjectId || 'captain';
  if (window.switchShipInvTab) switchShipInvTab('skilltree');
};

window.selectSkillTreeBranch = function(branchId) {
  if (CAPTAIN_SKILL_BRANCHES[branchId]) {
    skillTreeUiState.selectedBranch = branchId;
    if (window.renderShipInventoryModal) renderShipInventoryModal();
  }
};

window.unlockCaptainTreeNode = function(branchId, nodeId) {
  ensureSkillTreesState();
  const branch = CAPTAIN_SKILL_BRANCHES[branchId];
  if (!branch) return;
  const node = branch.nodes.find(n => n.id === nodeId);
  if (!node) return;

  const cap = game.captain;
  const curRank = cap.treeRanks[node.id] || 0;
  if (curRank >= node.maxRank) return;

  if (isNodeLockedByExclusivity(node, branch.nodes, cap.treeRanks)) {
    SoundFX.play('hit');
    logEvent('🚫 Dieser Pfad ist dauerhaft gesperrt, da du dich bereits für die konkurrierende Spezialisierung entschieden hast!');
    return;
  }

  const reqMet = (node.req || []).length === 0 || node.req.some(reqId => {
    const pNode = branch.nodes.find(x => x.id === reqId);
    const reqMin = (pNode && pNode.req.length === 0) ? 2 : 1;
    return (cap.treeRanks[reqId] || 0) >= reqMin;
  });
  if (!reqMet) return;

  const usesPerkPt = node.costPerkPt === true;
  if (usesPerkPt) {
    if ((cap.perkPoints || 0) <= 0) return;
    cap.perkPoints--;
  } else {
    if ((cap.skillPoints || 0) <= 0) return;
    cap.skillPoints--;
  }

  cap.treeRanks[node.id] = curRank + 1;

  SoundFX.play('coin');
  recalcPlayerDerivedStats();
  updateHUD();
  if (window.renderShipInventoryModal) renderShipInventoryModal();
};

window.unlockOfficerTreeNode = function(officerUid, nodeId) {
  ensureSkillTreesState();
  const off = (player.officers || []).find(o => o.uid === officerUid);
  if (!off || (off.skillPoints || 0) <= 0) return;

  const nodes = getOfficerTreeNodesForRole(off.roleId);
  const node = nodes.find(n => n.id === nodeId);
  if (!node) return;

  const curRank = off.treeRanks[node.id] || 0;
  if (curRank >= node.maxRank) return;

  if (isNodeLockedByExclusivity(node, nodes, off.treeRanks)) {
    SoundFX.play('hit');
    logEvent('🚫 Dieser Offiziers-Pfad schließt sich mit der bereits gewählten Spezialisierung aus!');
    return;
  }

  const reqMet = (node.req || []).length === 0 || node.req.some(rId => (off.treeRanks[rId] || 0) >= 1);
  if (!reqMet) return;

  off.skillPoints--;
  off.treeRanks[node.id] = curRank + 1;

  SoundFX.play('coin');
  recalcPlayerDerivedStats();
  updateHUD();
  if (window.renderShipInventoryModal) renderShipInventoryModal();
};

function renderVisualNodeGraphHTML(nodes, ranksMap, availPoints, clickFnPrefix, accentColor, isCaptainTree = false) {
  const nodeMap = {};
  nodes.forEach(n => { nodeMap[n.id] = n; });
  const lockMemo = {};
  nodes.forEach(n => isNodeLockedByExclusivity(n, nodes, ranksMap, lockMemo));

  const svgLines = [];
  for (const n of nodes) {
    const childLocked = !!lockMemo[n.id];
    for (const reqId of (n.req || [])) {
      const parent = nodeMap[reqId];
      if (!parent) continue;
      const parentUnlocked = (ranksMap[reqId] || 0) > 0;
      const fullyActive = parentUnlocked && (ranksMap[n.id] || 0) > 0;
      const lineStroke = childLocked
        ? 'rgba(127, 29, 29, 0.45)'
        : (fullyActive ? '#2ecc71' : (parentUnlocked ? accentColor : '#334155'));

      svgLines.push(`
        <line x1="${parent.x}%" y1="${parent.y}%" x2="${n.x}%" y2="${n.y}%"
          stroke="${lineStroke}"
          stroke-width="${fullyActive ? '3.6' : (childLocked ? '1.6' : '2.2')}"
          stroke-dasharray="${childLocked ? '3,6' : (parentUnlocked ? 'none' : '5,5')}" />
      `);
    }
  }

  const cardsHtml = nodes.map(n => {
    const cur = ranksMap[n.id] || 0;
    const isMax = cur >= n.maxRank;
    const lockedExcl = !!lockMemo[n.id];

    const reqMet = (n.req || []).length === 0 || n.req.some(rId => {
      const pNode = nodeMap[rId];
      const reqMin = (isCaptainTree && pNode && pNode.req.length === 0) ? 2 : 1;
      return (ranksMap[rId] || 0) >= reqMin;
    });

    const reqPts = (isCaptainTree && n.costPerkPt === true) ? ((window.game && game.captain && game.captain.perkPoints) || 0) : availPoints;
    const canBuy = !isMax && !lockedExcl && reqMet && reqPts > 0;
    const borderCol = lockedExcl
      ? '#7f1d1d'
      : (isMax ? '#2ecc71' : (cur > 0 ? '#ffd700' : (canBuy ? accentColor : '#475569')));

    return `
      <div style="position:absolute; left:${n.x}%; top:${n.y}%; transform:translate(-50%, -50%); width:154px; z-index:2;">
        <button onclick="${clickFnPrefix}('${n.id}')" ${!canBuy ? 'disabled' : ''}
          title="${escapeHtml(n.desc_de)}${isCaptainTree && n.req.includes(nodes[0].id) ? ' (Benötigt Wurzel auf Rang 2)' : ''}"
          style="width:100%; text-align:left; padding:6px 8px; border-radius:7px; cursor:${canBuy ? 'pointer' : 'default'};
                 background:${lockedExcl ? 'rgba(32, 10, 12, 0.88)' : (cur > 0 ? 'rgba(20, 44, 32, 0.96)' : 'rgba(11, 19, 30, 0.95)')};
                 border:2px solid ${borderCol}; color:#f8fafc;
                 opacity:${lockedExcl ? '0.46' : ((!reqMet && cur === 0) ? '0.62' : '1')};
                 box-shadow:${n.isKeystone && !lockedExcl ? `0 0 15px ${borderCol}66` : '0 4px 10px rgba(0,0,0,0.75)'};">
          <div style="display:flex; justify-content:space-between; align-items:center; gap:3px;">
            <span style="font-weight:800; font-size:11px; color:${lockedExcl ? '#f87171' : (cur > 0 ? '#fde047' : '#e2e8f0')}; ${lockedExcl ? 'text-decoration:line-through;' : ''}">
              ${lockedExcl ? '🚫' : n.icon} ${escapeHtml(n.name_de)}
            </span>
            <span class="badge" style="background:#0f172a; border:1px solid ${borderCol}; color:${lockedExcl ? '#f87171' : (isMax ? '#4ade80' : '#fde047')}; font-size:9.5px; padding:1px 4px;">
              ${lockedExcl ? 'GESPERRT' : `${cur}/${n.maxRank}`}
            </span>
          </div>
          <div style="font-size:9.5px; color:${lockedExcl ? '#fca5a5' : '#cbd5e1'}; margin-top:2px; line-height:1.25;">
            ${lockedExcl ? 'Durch anderen Spezialpfad ausgeschlossen.' : escapeHtml(n.desc_de)}
          </div>
        </button>
      </div>
    `;
  }).join('');

  return `
    <div style="position:relative; width:100%; height:410px; background:radial-gradient(ellipse at center, rgba(16,28,44,0.94) 0%, rgba(7,12,20,0.98) 100%); border:2px solid #5a4628; border-radius:10px; overflow:hidden;">
      <svg width="100%" height="100%" style="position:absolute; inset:0; z-index:1; pointer-events:none;">
        <line x1="20%" y1="50%" x2="96%" y2="50%" stroke="rgba(212,175,55,0.14)" stroke-width="1.2" stroke-dasharray="6,6" />
        ${svgLines.join('')}
      </svg>
      ${cardsHtml}
    </div>
  `;
}

window.renderSkillTreesTabHTML = function() {
  ensureSkillTreesState();
  const cap = game.captain;
  const offs = player.officers || [];

  if (skillTreeUiState.selectedSubject !== 'captain' && !offs.some(o => o.uid === skillTreeUiState.selectedSubject)) {
    skillTreeUiState.selectedSubject = 'captain';
  }

  const isCap = skillTreeUiState.selectedSubject === 'captain';
  const capTotalPts = (cap.skillPoints || 0) + (cap.perkPoints || 0);

  const selectorBar = `
    <div style="display:flex; gap:8px; flex-wrap:wrap; margin-bottom:10px;">
      <button class="action-btn" style="border-color:${isCap ? '#ffd700' : '#475569'}; background:${isCap ? '#2c2112' : '#0d1722'};"
        onclick="openSkillTreeFocus('captain')">
        <span>👑 ${escapeHtml(cap.name)} (Lv.${cap.level})</span>
        <span style="color:#4ade80;">${capTotalPts > 0 ? `+${capTotalPts} Pkt` : '0 Pkt'}</span>
      </button>
      ${offs.map(o => {
        const sel = skillTreeUiState.selectedSubject === o.uid;
        const pts = o.skillPoints || 0;
        const rObj = OFFICER_ROLES.find(r => r.roleId === o.roleId) || o;
        return `
          <button class="action-btn" style="border-color:${sel ? '#38bdf8' : '#475569'}; background:${sel ? '#0c2d48' : '#0d1722'};"
            onclick="openSkillTreeFocus('${o.uid}')">
            <span>🎖️ ${escapeHtml(o.name)} (${td(rObj, 'title').split(' ')[0]} • Lv.${o.level || 1})</span>
            <span style="color:${pts > 0 ? '#4ade80' : '#94a3b8'};">${pts > 0 ? `+${pts} Pkt` : `XP ${o.xp || 0}/${o.xpNext || 65}`}</span>
          </button>
        `;
      }).join('')}
    </div>
  `;

  if (isCap) {
    const activeBranch = CAPTAIN_SKILL_BRANCHES[skillTreeUiState.selectedBranch] || CAPTAIN_SKILL_BRANCHES.artillery;
    const availForCap = cap.skillPoints || 0;

    return `
      ${selectorBar}
      <div class="card-box" style="margin-bottom:10px; background:#09131d; border-color:${activeBranch.color};">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
          <div style="display:flex; gap:6px; flex-wrap:wrap;">
            ${Object.values(CAPTAIN_SKILL_BRANCHES).map(br => {
              const act = br.id === activeBranch.id;
              return `
                <button class="sm-btn" style="padding:6px 12px; font-size:12px; border-color:${br.color}; ${act ? `background:${br.color}; color:#000;` : ''}"
                  onclick="selectSkillTreeBranch('${br.id}')">
                  ${br.icon} ${tr(br.title_de, br.title_en)}
                </button>
              `;
            }).join('')}
          </div>
          <div style="font-size:12.5px; color:#fde047; font-weight:bold;">
            🌟 Punkte: <span style="color:#4ade80;">${cap.skillPoints || 0} Skill</span>
            ${(cap.perkPoints || 0) > 0 ? ` + <span style="color:#ffd700;">${cap.perkPoints} Perk</span>` : ''}
          </div>
        </div>
        <div style="font-size:11.5px; color:#cbd5e1; margin-top:6px;">
          ⚖️ <strong>Exklusive Doktrinen:</strong> ${escapeHtml(activeBranch.subtitle_de)} (Wurzelknoten links benötigt mind. Rang 2/3 vor der Pfadwahl!)
        </div>
      </div>

      ${renderVisualNodeGraphHTML(
        activeBranch.nodes,
        cap.treeRanks || {},
        availForCap,
        `((id)=>unlockCaptainTreeNode('${activeBranch.id}', id))`,
        activeBranch.color,
        true
      )}

      <div class="card-box" style="margin-top:12px; background:#0a121b; border-color:#ffd700;">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px; flex-wrap:wrap;">
          <div class="card-title">⭐ Erweiterte Kapitäns-Perks (${(cap.perks || []).length} / ${CAPTAIN_PERKS.length} aktiv — Verfügbare Perk-Punkte: <span style="color:#2ecc71;">${cap.perkPoints || 0}</span>)</div>
          <div style="font-size:11px; color:#94a3b8;">Perk-Punkte erhältst du auf jedem geraden Kapitäns-Level (Lv.2, 4, 6, ...). Manche Perks schließen sich gegenseitig aus!</div>
        </div>
        <div class="grid-3">
          ${CAPTAIN_PERKS.map(pk => {
            const owned = hasCaptainPerk(pk.id);
            const hasReq = !pk.reqPerk || hasCaptainPerk(pk.reqPerk);
            const reqObj = pk.reqPerk ? CAPTAIN_PERKS.find(p => p.id === pk.reqPerk) : null;
            const blockedExcl = !!(pk.exclusiveWith && hasCaptainPerk(pk.exclusiveWith));
            const exclObj = pk.exclusiveWith ? CAPTAIN_PERKS.find(p => p.id === pk.exclusiveWith) : null;
            const canPick = !owned && !blockedExcl && (cap.perkPoints || 0) > 0 && cap.level >= pk.reqLevel && hasReq;

            return `
              <div class="card-box" style="padding:8px; border-color:${owned ? '#2ecc71' : (blockedExcl ? '#7f1d1d' : '#475569')}; opacity:${blockedExcl ? '0.48' : '1'};">
                <div>
                  <div class="card-title" style="font-size:12px; ${blockedExcl ? 'text-decoration:line-through; color:#f87171;' : ''}">${td(pk, 'name')} (Lv.${pk.reqLevel})</div>
                  <div class="card-desc" style="font-size:10.5px; margin:3px 0 6px;">
                    ${td(pk, 'desc')}
                    ${!hasReq && reqObj ? `<br><span style="color:#fbbf24;">🔒 Benötigt: ${td(reqObj, 'name')}</span>` : ''}
                    ${blockedExcl && exclObj ? `<br><span style="color:#ef4444; font-weight:bold;">🚫 Gesperrt durch: ${td(exclObj, 'name')}</span>` : ''}
                  </div>
                </div>
                <button class="sm-btn" style="width:100%;" ${!canPick ? 'disabled' : ''} onclick="unlockCaptainPerk('${pk.id}'); renderShipInventoryModal();">
                  ${owned ? '✓ Aktiviert' : (blockedExcl ? '🚫 Exklusiv gesperrt' : (canPick ? '★ Perk freischalten' : `🔒 Ab Lv.${pk.reqLevel}`))}
                </button>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    `;
  }

  const off = offs.find(o => o.uid === skillTreeUiState.selectedSubject);
  const roleObj = OFFICER_ROLES.find(r => r.roleId === off.roleId) || off;
  const nodes = getOfficerTreeNodesForRole(off.roleId);

  return `
    ${selectorBar}
    <div class="card-box" style="margin-bottom:10px; background:#09131d; border-color:#38bdf8;">
      <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
        <div style="display:flex; gap:10px; align-items:center;">
          ${renderPortraitBox(off.svg || off.portraitId, 56, '#38bdf8', off.isGhostOfficer)}
          <div>
            <div class="card-title">${escapeHtml(off.name)} — ${off.isGhostOfficer ? td(off, 'title') : td(roleObj, 'title')} (Stufe ${off.level || 1})</div>
            <div style="font-size:11.5px; color:#cbd5e1;">
              Erfahrung: <strong>${off.xp || 0} / ${off.xpNext || 65} XP</strong> — ⚖️ <strong>Exklusive Laufbahn:</strong> Oberer Pfad A und unterer Pfad B schließen sich gegenseitig aus!
            </div>
          </div>
        </div>
        <div style="font-size:13px; color:#4ade80; font-weight:bold;">
          🌳 Offiziers-Talentpunkte: ${off.skillPoints || 0}
        </div>
      </div>
    </div>

    ${renderVisualNodeGraphHTML(
      nodes,
      off.treeRanks || {},
      off.skillPoints || 0,
      `((id)=>unlockOfficerTreeNode('${off.uid}', id))`,
      '#38bdf8',
      false
    )}
  `;
};