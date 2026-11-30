// ============================================================================
// data.js - 1714 - Blood and Doubloons
//           Kaliberabhängige, reduzierte Kanonenreichweiten & Dispersion,
//           stark randomisierte Offiziers-Hauptwerte & Traits,
//           Meeresströmungen, Entdecker-Gilde-Ziele & kompakte Deathmatch-Map
// ============================================================================

const WORLD_W = 24000;
const WORLD_H = 24000;

const DM_WORLD_W = 4800;
const DM_WORLD_H = 4800;

const FOW_COLS = 160;
const FOW_ROWS = 160;
const FOW_CELL = 150;
let fowGrid = new Uint8Array(FOW_COLS * FOW_ROWS);

const CREW_DAILY_WAGE = 0.28;
const TICKS_PER_GAME_DAY = 24000;

const WHIRLPOOL_CONFIG = {
  maxCount: 3,
  spawnIntervalTicks: 2400,
  spawnChance: 0.30,
  minRadius: 190,
  maxRadius: 270,
  lifeMin: 4000,
  lifeMax: 6800,
  pullStrength: 0.88,
  spinRate: 0.036,
  coreDamage: 10
};

const OCEAN_CURRENTS = [
  { id: 'cur_antilles_south', name_de: 'Südlicher Antillenstrom', name_en: 'South Antilles Current', x1: 21500, y1: 18500, x2: 14500, y2: 16200, width: 1350, speed: 0.52 },
  { id: 'cur_caribbean_main', name_de: 'Karibischer Hauptstrom', name_en: 'Caribbean Main Current', x1: 14500, y1: 16200, x2: 6500, y2: 13200, width: 1500, speed: 0.56 },
  { id: 'cur_yucatan', name_de: 'Yukatan-Strömung', name_en: 'Yucatán Current', x1: 6500, y1: 13200, x2: 4900, y2: 6800, width: 1300, speed: 0.62 },
  { id: 'cur_florida_gulf', name_de: 'Golfstrom (Floridastraße)', name_en: 'Gulf Stream (Florida Strait)', x1: 5200, y1: 6200, x2: 10400, y2: 2600, width: 1250, speed: 0.72 },
  { id: 'cur_bahamas_drift', name_de: 'Bahamas-Passatstrom', name_en: 'Bahamas Trade Drift', x1: 18800, y1: 6800, x2: 12600, y2: 4400, width: 1200, speed: 0.46 }
];

// ============================================================================
// PROZEDURALER ENTDECKUNGS- & NATUREREIGNIS-KATALOG (72 EINZIGARTIGE WUNDER!)
//   - Jede neue Kampagne würfelt alle Standorte geografisch logisch neu aus!
//   - sprKey verweist auf tex_discoveries_25d.jpg (24 Zellen) bzw. tex_phenomena_25d.jpg (12 Zellen)
// ============================================================================
const DISCOVERY_CATALOG = [
  // --- A. 18 OZEAN- & RIFF-WUNDER (biome: 'sea') ---
  { id: 'disc_blue_hole_1',     biome: 'sea', sprKey: 'blue_hole',        icon: '', reward: 360, name_de: 'Saphirblaues Tiefsee-Sinkloch (Blue Hole)', name_en: 'Abyssal Sapphire Blue Hole' },
  { id: 'disc_blue_hole_2',     biome: 'sea', sprKey: 'blue_hole',        icon: '', reward: 380, name_de: 'Auge des Meeresgottes (Korallenschlund)', name_en: 'Eye of the Sea-God Sinkhole' },
  { id: 'disc_whale_pod_1',     biome: 'sea', sprKey: 'whale_breach',     icon: '', reward: 350, name_de: 'Springende Buckelwal-Schule', name_en: 'Breaching Humpback Whale Pod' },
  { id: 'disc_whale_pod_2',     biome: 'sea', sprKey: 'whale_breach',     icon: '', reward: 370, name_de: 'Gesangsgrund der großen Bartenwale', name_en: 'Singing Grounds of Great Whales' },
  { id: 'disc_biolum_sea_1',    biome: 'sea', sprKey: 'biolum_lagoon',    icon: '', reward: 390, name_de: 'Nachtleuchtendes Meeresleuchten-Becken', name_en: 'Bioluminescent Plankton Basin' },
  { id: 'disc_biolum_sea_2',    biome: 'sea', sprKey: 'biolum_lagoon',    icon: '', reward: 410, name_de: 'Smaragdleuchtende Geisterbucht', name_en: 'Glowing Spectral Plankton Bay' },
  { id: 'disc_coral_arch_1',    biome: 'sea', sprKey: 'coral_arch',       icon: '', reward: 340, name_de: 'Regenbogen-Korallenbogen', name_en: 'Rainbow Barrier Coral Arch' },
  { id: 'disc_coral_arch_2',    biome: 'sea', sprKey: 'coral_arch',       icon: '', reward: 355, name_de: 'Versunkene Hirnkorallen-Gärten', name_en: 'Sunken Brain-Coral Gardens' },
  { id: 'disc_coral_wall_3',    biome: 'sea', sprKey: 'coral_arch',       icon: '', reward: 375, name_de: 'Steilwand des Endlosen Riffs', name_en: 'Endless Barrier Drop-Off' },
  { id: 'disc_sea_turtles_1',   biome: 'sea', sprKey: 'sea_turtles',      icon: '', reward: 290, name_de: 'Riesenschildkröten-Sandbank', name_en: 'Giant Sea Turtle Sandbank' },
  { id: 'disc_sea_turtles_2',   biome: 'sea', sprKey: 'sea_turtles',      icon: '', reward: 310, name_de: 'Smaragd-Lederschildkröten-Passage', name_en: 'Leatherback Turtle Passage' },
  { id: 'disc_sulfur_vent_1',   biome: 'sea', sprKey: 'hydro_vent',       icon: '', reward: 420, name_de: 'Brodelnde Unterwasser-Schwefelquelle', name_en: 'Boiling Hydrothermal Sulfur Vent' },
  { id: 'disc_sulfur_vent_2',   biome: 'sea', sprKey: 'hydro_vent',       icon: '', reward: 440, name_de: 'Dampfende Schwarze Raucher-Untiefe', name_en: 'Steaming Volcanic Vent Shoal' },
  { id: 'disc_pearl_bank',      biome: 'sea', sprKey: 'coral_arch',       icon: '', reward: 430, name_de: 'Unberührte Riesenmuschel- & Perlenbank', name_en: 'Pristine Giant Clam & Pearl Bank' },
  { id: 'disc_manta_shoal',     biome: 'sea', sprKey: 'sea_turtles',      icon: '', reward: 345, name_de: 'Kreisende Teufelsrochen-Untiefe', name_en: 'Swirling Giant Manta Shoal' },
  { id: 'disc_sunken_armada',   biome: 'sea', sprKey: 'galleon_wreck',    icon: '', reward: 410, name_de: 'Riff-Friedhof der 1628er Silberflotte', name_en: '1628 Silver Fleet Reef Graveyard' },
  { id: 'disc_emerald_trench',  biome: 'sea', sprKey: 'blue_hole',        icon: '', reward: 430, name_de: 'Bodenloser Antillen-Tiefseegraben', name_en: 'Bottomless Antilles Abyssal Trench' },
  { id: 'disc_ambergris_shoal', biome: 'sea', sprKey: 'whale_breach',     icon: '', reward: 395, name_de: 'Duftende Ambra- & Pottwal-Trift', name_en: 'Floating Ambergris & Whale Drift' },

  // --- B. 18 KÜSTEN- & INSELSTRAND-WUNDER (biome: 'coast') ---
  { id: 'disc_flamingos_1',     biome: 'coast', sprKey: 'flamingos',      icon: '', reward: 295, name_de: 'Scharlachrote Flamingo-Lagune', name_en: 'Scarlet Flamingo Lagoon' },
  { id: 'disc_flamingos_2',     biome: 'coast', sprKey: 'flamingos',      icon: '', reward: 315, name_de: 'Brutkolonie der Rosafarbenen Löffler', name_en: 'Roseate Spoonbill & Flamingo Colony' },
  { id: 'disc_salt_pans_1',     biome: 'coast', sprKey: 'salt_pyramids',  icon: '', reward: 320, name_de: 'Glitzernde Meersalz-Pyramiden & Rosa Becken', name_en: 'Glistening Salt Pyramids & Pink Pans' },
  { id: 'disc_salt_pans_2',     biome: 'coast', sprKey: 'salt_pyramids',  icon: '', reward: 335, name_de: 'Kristallweiße Salinen-Küste', name_en: 'Crystal-White Coastal Salt Flats' },
  { id: 'disc_hulk_wreck_1',    biome: 'coast', sprKey: 'galleon_wreck',  icon: '', reward: 365, name_de: 'Ausgebleichtes Konquistadoren-Galeonengerippe', name_en: 'Sun-Bleached 16th-Century Galleon Ribs' },
  { id: 'disc_hulk_wreck_2',    biome: 'coast', sprKey: 'galleon_wreck',  icon: '', reward: 380, name_de: 'Gestrandetes Flaggschiff im Brandungsriff', name_en: 'Beached Flagship Hulk in the Surf' },
  { id: 'disc_pitons_1',        biome: 'coast', sprKey: 'piton_spires',   icon: '', reward: 430, name_de: 'Zwillings-Vulkannadeln (Grüne Pitons)', name_en: 'Twin Emerald Volcanic Sea Spires' },
  { id: 'disc_pitons_2',        biome: 'coast', sprKey: 'piton_spires',   icon: '', reward: 400, name_de: 'Granit-Felsentor & Brandungsbögen', name_en: 'Granite Sea-Arch & Labyrinth' },
  { id: 'disc_manatees_1',      biome: 'coast', sprKey: 'manatees',       icon: '', reward: 300, name_de: 'Friedliche Seekuh-Herde im Mangrovenarm', name_en: 'Gentle Manatee Pod in Mangroves' },
  { id: 'disc_manatees_2',      biome: 'coast', sprKey: 'manatees',       icon: '', reward: 315, name_de: 'Süßwasser-Lagune der Sirenenkühe', name_en: 'Siren-Manatee Freshwater Estuary' },
  { id: 'disc_macaws_1',        biome: 'coast', sprKey: 'macaw_cliffs',   icon: '', reward: 345, name_de: 'Kreischende Scharlach-Ara-Kalkklippen', name_en: 'Scarlet Macaw Limestone Cliffs' },
  { id: 'disc_macaws_2',        biome: 'coast', sprKey: 'macaw_cliffs',   icon: '', reward: 355, name_de: 'Tukan- & Smaragdsittich-Steilküste', name_en: 'Toucan & Emerald Parakeet Crags' },
  { id: 'disc_cliff_obs_1',     biome: 'coast', sprKey: 'cliff_tower',    icon: '', reward: 440, name_de: 'Alter Maya-Klippen-Sternenturm', name_en: 'Ancient Maya Cliffside Star-Tower' },
  { id: 'disc_cliff_obs_2',     biome: 'coast', sprKey: 'cliff_tower',    icon: '', reward: 425, name_de: 'Verwitterter Taino-Feuerturm am Kap', name_en: 'Weathered Taino Beacon Promontory' },
  { id: 'disc_buccaneer_anch_1',biome: 'coast', sprKey: 'giant_anchor',   icon: '', reward: 370, name_de: 'Rostiger Riesenanker der Küstenbrüder', name_en: 'Giant Rusted Anchor of the Brethren' },
  { id: 'disc_buccaneer_anch_2',biome: 'coast', sprKey: 'giant_anchor',   icon: '', reward: 385, name_de: 'Kielhol-Monument der ersten Bukaniere', name_en: 'First Buccaneers Stone Monument' },
  { id: 'disc_blowhole_coast',  biome: 'coast', sprKey: 'hydro_vent',     icon: '', reward: 360, name_de: 'Donnerndes Meeres-Blasloch im Basalt', name_en: 'Thundering Basalt Coastal Blowhole' },
  { id: 'disc_black_sand_bay',  biome: 'coast', sprKey: 'volcano_crater', icon: '', reward: 375, name_de: 'Dampfende Obsidian- & Schwarzsandbucht', name_en: 'Steaming Obsidian Black-Sand Cove' },

  // --- C. 24 TIEFE INLAND-ENTDECKUNGEN (biome: 'inland', inlandOnly: true — NUR per Landgang [G]!) ---
  { id: 'disc_inl_falls_1',     biome: 'inland', inlandOnly: true, sprKey: 'jungle_falls',   icon: '', reward: 635, name_de: 'Donnernde dreistufige Smaragdkaskaden', name_en: 'Thundering Three-Tier Emerald Falls' },
  { id: 'disc_inl_falls_2',     biome: 'inland', inlandOnly: true, sprKey: 'jungle_falls',   icon: '', reward: 662, name_de: 'Verborgener Regenbogen-Schleierfall', name_en: 'Hidden Rainbow Veil Waterfall' },
  { id: 'disc_inl_falls_3',     biome: 'inland', inlandOnly: true, sprKey: 'jungle_falls',   icon: '', reward: 690, name_de: ' Zwillingsfälle des Donnernden Flusses', name_en: 'Twin Cataracts of Thunder River' },
  { id: 'disc_inl_volc_1',      biome: 'inland', inlandOnly: true, sprKey: 'volcano_crater', icon: '', reward: 730, name_de: 'Glühender Lava-Schlund im Nebelgebirge', name_en: 'Glowing Magma Maw of the Cloud Peaks' },
  { id: 'disc_inl_volc_2',      biome: 'inland', inlandOnly: true, sprKey: 'volcano_crater', icon: '', reward: 710, name_de: 'Kochender Kratersee in der Caldera', name_en: 'Boiling Volcanic Caldera Lake' },
  { id: 'disc_inl_mud_1',       biome: 'inland', inlandOnly: true, sprKey: 'mud_volcano',    icon: '', reward: 648, name_de: 'Blubbernde Schlammvulkane & Geysire', name_en: 'Bubbling Mud Volcanoes & Geysers' },
  { id: 'disc_inl_mud_2',       biome: 'inland', inlandOnly: true, sprKey: 'mud_volcano',    icon: '', reward: 667, name_de: 'Schwefel-Terrassen des Teufelshügels', name_en: 'Sulfur Terraces of Devil’s Mound' },
  { id: 'disc_inl_tepui_1',     biome: 'inland', inlandOnly: true, sprKey: 'tepui_mesa',     icon: '', reward: 798, name_de: 'Nebel-Tafelberg der Verlorenen Welt (Tepui)', name_en: 'Misty Tabletop Mountain (Lost Tepui)' },
  { id: 'disc_inl_tepui_2',     biome: 'inland', inlandOnly: true, sprKey: 'tepui_mesa',     icon: '', reward: 750, name_de: 'Unbestiegener Sandstein-Himmelspfeiler', name_en: 'Unclimbed Sky-Pillar Mesa' },
  { id: 'disc_inl_cave_1',      biome: 'inland', inlandOnly: true, sprKey: 'crystal_cave',   icon: '', reward: 697, name_de: 'Amethyst- & Kristall-Tropfsteinhalle', name_en: 'Amethyst & Crystal Stalactite Cavern' },
  { id: 'disc_inl_cave_2',      biome: 'inland', inlandOnly: true, sprKey: 'crystal_cave',   icon: '', reward: 665, name_de: 'Unterirdischer Dom des Karst-Labyrinths', name_en: 'Subterranean Karst Cathedral' },
  { id: 'disc_inl_cave_3',      biome: 'inland', inlandOnly: true, sprKey: 'crystal_cave',   icon: '', reward: 727, name_de: 'Glitzernde Selenit-Schwertgrotte', name_en: 'Glistening Selenite Crystal Grotto' },
  { id: 'disc_inl_fount_1',     biome: 'inland', inlandOnly: true, sprKey: 'youth_spring',   icon: '', reward: 758, name_de: 'Goldschimmernde Quelle der Ewigen Jugend', name_en: 'Golden Spring of Eternal Youth' },
  { id: 'disc_inl_fount_2',     biome: 'inland', inlandOnly: true, sprKey: 'youth_spring',   icon: '', reward: 680, name_de: 'Heiliger Lichthain der Riesenzypressen', name_en: 'Sacred Sunlit Giant Cypress Grove' },
  { id: 'disc_inl_maya_1',      biome: 'inland', inlandOnly: true, sprKey: 'maya_pyramid',   icon: '', reward: 772, name_de: 'Überwucherte Stufenpyramide des Sonnengottes', name_en: 'Overgrown Stepped Sun-God Pyramid' },
  { id: 'disc_inl_maya_2',      biome: 'inland', inlandOnly: true, sprKey: 'maya_pyramid',   icon: '', reward: 795, name_de: 'Versunkene Königsstadt im Urwaldmeer', name_en: 'Lost Royal City of the Deep Jungle' },
  { id: 'disc_inl_maya_3',      biome: 'inland', inlandOnly: true, sprKey: 'maya_pyramid',   icon: '', reward: 722, name_de: 'Moosbedeckter Tempel der Gefiederten Schlange', name_en: 'Mossy Temple of the Feathered Serpent' },
  { id: 'disc_inl_head_1',      biome: 'inland', inlandOnly: true, sprKey: 'colossal_head',  icon: '', reward: 708, name_de: 'Kolossaler Basaltkopf der Vorzeit-Könige', name_en: 'Colossal Basalt Head of Ancient Kings' },
  { id: 'disc_inl_head_2',      biome: 'inland', inlandOnly: true, sprKey: 'colossal_head',  icon: '', reward: 740, name_de: 'Jademasken-Monolith im Farnnebel', name_en: 'Jade-Inlaid Monolith in the Cloud Fern' },
  { id: 'disc_inl_cenote_1',    biome: 'inland', inlandOnly: true, sprKey: 'cenote_altar',   icon: '', reward: 818, name_de: 'Heilige Türkis-Cenote mit Goldopfer-Altar', name_en: 'Sacred Turquoise Cenote & Gold Altar' },
  { id: 'disc_inl_cenote_2',    biome: 'inland', inlandOnly: true, sprKey: 'cenote_altar',   icon: '', reward: 845, name_de: 'Smaragd-Opfersee des Goldenen Kaziken', name_en: 'Emerald Offering Lake of El Dorado' },
  { id: 'disc_inl_petro_1',     biome: 'inland', inlandOnly: true, sprKey: 'petroglyphs',    icon: '', reward: 630, name_de: 'Leuchtende Ocker-Felsmalereien der Arawak', name_en: 'Ochre Arawak Cave Petroglyphs' },
  { id: 'disc_inl_petro_2',     biome: 'inland', inlandOnly: true, sprKey: 'petroglyphs',    icon: '', reward: 657, name_de: 'Sternenkarte der Ahnenhöhle', name_en: 'Ancestral Star-Map Rock Sanctuary' },
  { id: 'disc_inl_tar_lake',    biome: 'inland', inlandOnly: true, sprKey: 'mud_volcano',    icon: '', reward: 678, name_de: 'Dampfender Naturasphalt- & Pechsee', name_en: 'Steaming Natural Pitch & Tar Lake' },

  // --- D. 12 DYNAMISCHE NATUREREIGNISSE & SELTENE PHÄNOMENE (isPhenomenon: true, wandern bei Ablauf weiter!) ---
  { id: 'phen_waterspout',      biome: 'sea',    isPhenomenon: true, sprKey: 'phen_waterspout',   icon: '', reward: 490, name_de: 'Naturereignis: Tanzende Riesen-Wasserhose', name_en: 'Phenomenon: Towering Ocean Waterspout' },
  { id: 'phen_catatumbo',       biome: 'coast',  isPhenomenon: true, sprKey: 'phen_catatumbo',    icon: '', reward: 520, name_de: 'Naturereignis: Ewiges Purpur-Wetterleuchten', name_en: 'Phenomenon: Eternal Purple Lightning Storm' },
  { id: 'phen_st_elmo',         biome: 'sea',    isPhenomenon: true, sprKey: 'phen_st_elmo',      icon: '', reward: 480, name_de: 'Naturereignis: Elmsfeuer-Kugelblitze auf Treibgut', name_en: 'Phenomenon: Dancing St. Elmo’s Plasma Fire' },
  { id: 'phen_double_rainbow',  biome: 'sea',    isPhenomenon: true, sprKey: 'phen_rainbow',      icon: '', reward: 430, name_de: 'Naturereignis: Goldener Doppel-Regenbogenbruch', name_en: 'Phenomenon: Golden Double Rainbow Sunburst' },
  { id: 'phen_baitball',        biome: 'sea',    isPhenomenon: true, sprKey: 'phen_baitball',     icon: '', reward: 450, name_de: 'Naturereignis: Silberner Fischwirbel & Delfinjagd', name_en: 'Phenomenon: Silver Bait-Ball & Leaping Dolphins' },
  { id: 'phen_sargasso_mat',    biome: 'sea',    isPhenomenon: true, sprKey: 'phen_sargasso',     icon: '', reward: 440, name_de: 'Naturereignis: Goldene Sargasso-Leuchtquallen-Trift', name_en: 'Phenomenon: Golden Sargasso & Jellyfish Drift' },
  { id: 'phen_pumice_eruption', biome: 'sea',    isPhenomenon: true, sprKey: 'phen_undersea_volc',icon: '', reward: 560, name_de: 'Naturereignis: Kochende Untersee-Bimsstein-Eruption', name_en: 'Phenomenon: Boiling Undersea Pumice Eruption' },
  { id: 'phen_white_whale',     biome: 'sea',    isPhenomenon: true, sprKey: 'phen_white_whale',  icon: '', reward: 620, name_de: 'Naturereignis: Legendärer Weißer Albino-Pottwal', name_en: 'Phenomenon: Legendary White Albino Sperm Whale' },
  { id: 'phen_monarch_swarm',   biome: 'inland', isPhenomenon: true, inlandOnly: true, sprKey: 'phen_butterflies', icon: '', reward: 710, name_de: 'Naturereignis: Goldene Millionen-Falterwolke', name_en: 'Phenomenon: Millions of Migrating Monarchs' },
  { id: 'phen_meteor_crater',   biome: 'inland', isPhenomenon: true, inlandOnly: true, sprKey: 'phen_meteor',      icon: '', reward: 870, name_de: 'Naturereignis: Rauchender Sterneneisen-Meteorit', name_en: 'Phenomenon: Smoking Star-Iron Meteorite Crater' },
  { id: 'phen_red_tide',        biome: 'coast',  isPhenomenon: true, sprKey: 'phen_red_tide',     icon: '', reward: 460, name_de: 'Naturereignis: Karminrote Leuchtalgen-Blüte', name_en: 'Phenomenon: Crimson Luminescent Algal Tide' },
  { id: 'phen_fata_morgana',    biome: 'sea',    isPhenomenon: true, sprKey: 'phen_mirage',       icon: '', reward: 550, name_de: 'Naturereignis: Schimmernde Fata Morgana auf See', name_en: 'Phenomenon: Shimmering Sea-Mirage Cathedral' }
];
window.DISCOVERY_CATALOG = DISCOVERY_CATALOG;

// Aktive Kampagnen-Liste (wird bei jedem neuen Spielstart in engine_init.js komplett neu ausgewürfelt!)
const DISCOVERY_WONDERS = DISCOVERY_CATALOG.map((d, idx) => ({
  ...d,
  x: 3500 + (idx % 12) * 1550,
  y: 3200 + Math.floor(idx / 12) * 3100,
  relocateTimer: d.isPhenomenon ? (7200 + (idx % 5) * 1800) : 0
}));
window.DISCOVERY_WONDERS = DISCOVERY_WONDERS;

// ============================================================================
// FREISCHALTBARE EHREN-, RUHMES- & SCHRECKENSTITEL DES KAPITÄNS
// ============================================================================
const ACHIEVEMENT_TITLES = [
  // Handel & Schmuggel
  { id: 'title_pepper_sack', cat: 'trade', icon: '', pos: 'suffix', title_de: 'Pfeffersack der Antillen', title_en: 'Merchant of the Antilles', req_de: 'Erziele 5.000 G Handelsumsatz in Kontoren', bonus_de: '+6% Kontor-Handelspreise & +10 Frachtraum', mods: { tradeBonus: 0.06, cargoBonus: 10 } },
  { id: 'title_merchant_prince', cat: 'trade', icon: '', pos: 'suffix', title_de: 'Handelsfürst von Westindien', title_en: 'Merchant Prince of the Indies', req_de: 'Erziele 25.000 G Handelsumsatz in Kontoren', bonus_de: '+12% Kontor-Handelspreise, +22 Frachtraum & -10% Werftkosten', mods: { tradeBonus: 0.12, cargoBonus: 22, shipyardDiscount: 0.10 } },
  { id: 'title_jungle_smuggler', cat: 'trade', icon: '', pos: 'suffix', title_de: 'Schattenpfad-Schmuggler', title_en: 'Jungle-Trail Smuggler', req_de: 'Schleiche dich 3× über die Landseite in Städte ein', bonus_de: '+18% Sichtweite & +6% Segeltempo', mods: { sightMult: 0.18, speedMult: 0.06 } },

  // Enterkampf & Seegefechte
  { id: 'title_deck_stormer', cat: 'boarding', icon: '', pos: 'suffix', title_de: 'Deckstürmer', title_en: 'Deck-Stormer', req_de: 'Gewinne 5 Schiffs-Enterschlachten', bonus_de: '+8% Enter-Nahkampf & +6 Max. Crew', mods: { boardingMeleeBonus: 0.08, crewCapBonus: 6 } },
  { id: 'title_boarding_scourge', cat: 'boarding', icon: '', pos: 'suffix', title_de: 'Schrecken der Enterplanken', title_en: 'Scourge of the Planks', req_de: 'Gewinne 15 Enterschlachten oder Festungsstürme', bonus_de: '+15% Enter-Nahkampf, +10% Fernkampf & +3 Duell-Meisterschaft', mods: { boardingMeleeBonus: 0.15, boardingRangedBonus: 0.10, duelMastery: 3 } },
  { id: 'title_silver_bane', cat: 'piracy', icon: '', pos: 'suffix', title_de: 'Bezwinger der Silberflotte', title_en: 'Bane of the Silver Fleet', req_de: 'Kapere oder versenke ein Schiff der Spanischen Silberflotte', bonus_de: '+15% Prisenbeute & +8% Kanonenschaden', mods: { lootMult: 0.15, damageMult: 0.08 } },

  // Piraterie & Berüchtigtkeit
  { id: 'title_brethren_lord', cat: 'piracy', icon: '', pos: 'prefix', title_de: 'Korsarenfürst', title_en: 'Corsair Lord', req_de: 'Erreiche Ruf ≤ -65 und versenke/kapere 12 Schiffe', bonus_de: '+10% Kanonenschaden, +12% Kaperbeute & +0.15 Moral', mods: { damageMult: 0.10, lootMult: 0.12, moraleRegen: 0.15 } },
  { id: 'title_city_conqueror', cat: 'piracy', icon: '', pos: 'suffix', title_de: 'Städtebezwinger der Karibik', title_en: 'Conqueror of Ports', req_de: 'Erstürme mindestens 2 Hafenfestungen', bonus_de: '+80 Max. Rumpf-HP & +8% Nachladetempo', mods: { hullBonus: 80, reloadMult: 0.08 } },

  // Nationengebundene Ehrentitel (Admiral / Kommodore der 5 Kronen)
  { id: 'title_crown_spain', cat: 'nation', icon: '', pos: 'prefix', title_de: 'Gran Almirante', title_en: 'Gran Almirante', req_de: 'Erreiche Rang „Kommodore“ (210 RP) bei Spanien', bonus_de: '+65 Max. Rumpf-HP & +8% Handelspreise', mods: { hullBonus: 65, tradeBonus: 0.08 } },
  { id: 'title_crown_england', cat: 'nation', icon: '', pos: 'prefix', title_de: 'Lord High Admiral', title_en: 'Lord High Admiral', req_de: 'Erreiche Rang „Kommodore“ (210 RP) bei Großbritannien', bonus_de: '+10% Nachladetempo & +8% Kanonenschaden', mods: { reloadMult: 0.10, damageMult: 0.08 } },
  { id: 'title_crown_france', cat: 'nation', icon: '', pos: 'prefix', title_de: 'Marquis de la Mer', title_en: 'Marquis de la Mer', req_de: 'Erreiche Rang „Kommodore“ (210 RP) bei Frankreich', bonus_de: '+8% Segeltempo & +10% Ruder-Wendigkeit', mods: { speedMult: 0.08, turnMult: 0.10 } },
  { id: 'title_crown_netherlands', cat: 'nation', icon: '', pos: 'prefix', title_de: 'Bewindhebber der WIC', title_en: 'Director of the WIC', req_de: 'Erreiche Rang „Kommodore“ (210 RP) bei den Niederlanden', bonus_de: '+10% Handelspreise & +20 Frachtraum', mods: { tradeBonus: 0.10, cargoBonus: 20 } },
  { id: 'title_crown_denmark', cat: 'nation', icon: '', pos: 'prefix', title_de: 'Søhelt des Nordens', title_en: 'Sea-Hero of the North', req_de: 'Erreiche Rang „Kommodore“ (210 RP) bei Dänemark', bonus_de: '+75 Max. Rumpf-HP & -25% Riffschaden', mods: { hullBonus: 75, reefDamageReduction: 0.25 } },

  // Entdecker, Landgänger & Schatzjäger
  { id: 'title_pathfinder', cat: 'explorer', icon: '', pos: 'suffix', title_de: 'Pfadfinder der Neuen Welt', title_en: 'Pathfinder of the New World', req_de: 'Entdecke 8 Landmarken/Naturwunder (See oder Landgang)', bonus_de: '+20% Sichtweite & +20% Landgang-Ertrag', mods: { sightMult: 0.20, forageBonus: 0.20 } },
  { id: 'title_master_cartographer', cat: 'explorer', icon: '', pos: 'suffix', title_de: 'Großkartograph von 1714', title_en: 'Grand Cartographer of 1714', req_de: 'Entdecke 20 Landmarken & kartiere 65% der Karibik', bonus_de: '+30% Sichtweite, +15% Strömungsschub & +6% Segeltempo', mods: { sightMult: 0.30, currentBoost: 0.15, speedMult: 0.06 } },
  { id: 'title_eldorado_seeker', cat: 'explorer', icon: '', pos: 'suffix', title_de: 'Schatzmeister von El Dorado', title_en: 'Treasure Master of El Dorado', req_de: 'Berge mindestens 5 vergrabene Schätze', bonus_de: '+20% Schatzsuche-Bonus & -15% Besatzungsverluste', mods: { treasureBonus: 0.20, crewLossReduction: 0.15 } },
  { id: 'title_jungle_walker', cat: 'explorer', icon: '', pos: 'suffix', title_de: 'Herr des Dschungels', title_en: 'Walker of the Deep Jungle', req_de: 'Erkunde 5 Inland-Landmarken zu Fuß mit deinem Landtrupp', bonus_de: '+25% Seuchenschutz, +12% Enter-Nahkampf & +25% Landgang-Ertrag', mods: { diseaseResist: 0.25, boardingMeleeBonus: 0.12, forageBonus: 0.25 } }
];
window.ACHIEVEMENT_TITLES = ACHIEVEMENT_TITLES;

const RANK_TITLES = [
  { idx: 0, name: 'Unbekannter', minPts: 0, discount: 0 },
  { idx: 1, name: 'Kaperfahrer', minPts: 30, discount: 0.05 },
  { idx: 2, name: 'Leutnant zur See', minPts: 75, discount: 0.10 },
  { idx: 3, name: 'Fregattenkapitän', minPts: 135, discount: 0.16 },
  { idx: 4, name: 'Kommodore', minPts: 210, discount: 0.22 },
  { idx: 5, name: 'Admiral der Krone', minPts: 310, discount: 0.28 }
];

const FACTIONS = {
  england: {
    id: 'england', name: 'Königreich Großbritannien', short: 'Großbritannien',
    color: '#e74c3c', sailColor: '#f5f6fa', hullColor: '#7b241c',
    territoryCenter: { x: 17200, y: 12400, r: 6000 },
    desc: 'Disziplinierte Royal Navy nach dem Act of Union (1707), stark um Jamaika, Antigua und Barbados.',
    perkDesc: 'Vorteil: +10% Kanonenschaden & -12% Werftkosten in britischen Häfen. Nachteil: -10% Frachtraum & feindlich gegenüber Spanien/Piraten.',
    mods: { damageMult: 0.10, cargoBonus: -10 },
    shipMods: { dmgMult: 1.12, reloadMult: 0.94, cargoMult: 0.86, speedMult: 0.96, crewMult: 1.0 },
    relations: { spain: -65, france: -50, netherlands: 20, denmark: 10, pirates: -90 }
  },
  spain: {
    id: 'spain', name: 'Spanisches Weltreich', short: 'Spanien',
    color: '#f1c40f', sailColor: '#f7dc6f', hullColor: '#7d6608',
    territoryCenter: { x: 7600, y: 13200, r: 8000 },
    desc: 'Beherrscht das Festland, Kuba und die Silberflotten von 1714 mit riesigen Laderäumen.',
    perkDesc: 'Vorteil: +20% Frachtraum & +8% Verkaufspreise für Silber/Handelswaren. Nachteil: -6% Segelgeschwindigkeit.',
    mods: { cargoBonus: 20, tradeBonus: 0.08, speedMult: -0.06 },
    shipMods: { cargoMult: 1.30, hullMult: 1.12, speedMult: 0.90, turnMult: 0.90, dmgMult: 0.96, crewMult: 1.0 },
    relations: { england: -65, france: 15, netherlands: -55, denmark: -15, pirates: -95 }
  },
  france: {
    id: 'france', name: 'Königreich Frankreich', short: 'Frankreich',
    color: '#3498db', sailColor: '#85c1e9', hullColor: '#1b4f72',
    territoryCenter: { x: 16800, y: 8400, r: 5200 },
    desc: 'Schnelle, wendige Korvetten und Fregatten um Saint-Domingue, Guadeloupe und Martinique.',
    perkDesc: 'Vorteil: +9% Segelgeschwindigkeit & +8% Ruder-Wendigkeit. Nachteil: -16 Max. Rumpf-HP.',
    mods: { speedMult: 0.09, turnMult: 0.08, hullBonus: -16 },
    shipMods: { speedMult: 1.12, turnMult: 1.10, hullMult: 0.92, cargoMult: 0.95, dmgMult: 1.0, crewMult: 0.95 },
    relations: { england: -50, spain: 15, netherlands: -45, denmark: 0, pirates: -75 }
  },
  netherlands: {
    id: 'netherlands', name: 'Republik der Niederlande (WIC)', short: 'Niederlande',
    color: '#f97316', sailColor: '#ffedd5', hullColor: '#9a3412',
    territoryCenter: { x: 13500, y: 15800, r: 4400 },
    desc: 'Reiche Kaufleute der Westindien-Kompanie auf Curaçao, Nieuw Middelburg und dem Oranjestad-Atoll mit bauchigen Fleuten.',
    perkDesc: 'Vorteil: +14% bessere Handelspreise, +15 Frachtraum & -15% Werft-Upgradekosten. Nachteil: -6% Enterkampf-Stärke.',
    mods: { tradeBonus: 0.14, cargoBonus: 15, shipyardDiscount: 0.15, boardingMeleeBonus: -0.06 },
    shipMods: { cargoMult: 1.26, speedMult: 1.03, turnMult: 1.02, hullMult: 0.98, dmgMult: 0.98, crewMult: 0.92 },
    relations: { england: 20, spain: -55, france: -45, denmark: 25, pirates: -65 }
  },
  denmark: {
    id: 'denmark', name: 'Dänemark-Norwegen', short: 'Dänemark',
    color: '#fb7185', sailColor: '#ffe4e6', hullColor: '#881337',
    territoryCenter: { x: 17100, y: 14600, r: 3900 },
    desc: 'Wehrhafte Freihäfen der Dänisch-Westindischen Kompanie um Charlotte Amalie und Christiansværn aus schwerer nordischer Eiche.',
    perkDesc: 'Vorteil: +55 Max. Rumpf-HP, +8% Nachladetempo & neutraler Handelszugang. Nachteil: -5% Höchstgeschwindigkeit.',
    mods: { hullBonus: 55, reloadMult: 0.08, speedMult: -0.05 },
    shipMods: { hullMult: 1.18, dmgMult: 1.06, reloadMult: 0.95, speedMult: 0.95, cargoMult: 1.05, crewMult: 1.0 },
    relations: { england: 10, spain: -15, france: 0, netherlands: 25, pirates: -60 }
  },
  pirates: {
    id: 'pirates', name: 'Republik der Piraten (Flying Gang)', short: 'Piraten',
    color: '#2ecc71', sailColor: '#2c3e50', hullColor: '#17202a',
    territoryCenter: { x: 12400, y: 4400, r: 4800 },
    desc: 'Freibeuter von 1714 unter Hornigold, Vane & Bonny in Nassau und Tortuga. Riesige Entermannschaften!',
    perkDesc: 'Vorteil: +14% Enterkampf-Stärke, +12 Max. Crew & +14% Kaperbeute. Nachteil: -10% Kolonial-Handelspreise.',
    mods: { boardingMeleeBonus: 0.14, crewCapBonus: 12, lootMult: 0.14, tradeBonus: -0.10 },
    shipMods: { crewMult: 1.24, speedMult: 1.04, hullMult: 0.93, cargoMult: 0.88, dmgMult: 0.95 },
    relations: { england: -90, spain: -95, france: -75, netherlands: -65, denmark: -60 }
  }
};

// Deutlich kaliberabhängige Kanonen-Reichweiten (rangeMult: 0.78 bis 1.36!)
const CANNON_TYPES = [
  { id: 'cannon_6pdr', name: '6-Pfünder Eisenkanone', shortName: '6-Pfünder', basePrice: 58, pirateMultiplier: 1.55, damage: 11, reloadMult: 0.92, rangeMult: 0.78, ghostFireChance: 0, isGhostCannon: false, reqRankIdx: 0, reqAllegiance: false, icon: '', desc: 'Leichtes Kurzstrecken-Eisengeschütz (78% Reichweite, flottes Nachladen). Frei in Gießereien erwerbbar.' },
  { id: 'cannon_12pdr', name: '12-Pfünder Feldschlange', shortName: '12-Pfünder', basePrice: 125, pirateMultiplier: 1.65, damage: 17, reloadMult: 1.02, rangeMult: 0.94, ghostFireChance: 0, isGhostCannon: false, reqRankIdx: 1, reqAllegiance: true, icon: '', desc: 'Ausgewogene Marine-Kanone mittlerer Reichweite (94%). Erfordert Beitritt & Rang „Kaperfahrer“.' },
  { id: 'cannon_18pdr', name: '18-Pfünder Bronzekanone', shortName: '18-Pfünder', basePrice: 225, pirateMultiplier: 1.75, damage: 25, reloadMult: 1.12, rangeMult: 1.12, ghostFireChance: 0, isGhostCannon: false, reqRankIdx: 2, reqAllegiance: true, icon: '', desc: 'Schweres Fregatten-Bronzegeschütz mit hoher Reichweite (112%). Erfordert Beitritt & „Leutnant zur See“.' },
  { id: 'cannon_32pdr', name: '32-Pfünder Königskartaune', shortName: '32-Pfünder', basePrice: 390, pirateMultiplier: 1.90, damage: 36, reloadMult: 1.25, rangeMult: 1.30, ghostFireChance: 0, isGhostCannon: false, reqRankIdx: 3, reqAllegiance: true, icon: '', desc: 'Schwerste Linienschiff-Artillerie mit enormer Reichweite (130%)! Erfordert Beitritt & „Fregattenkapitän“.' },
  { id: 'cannon_ghost_18', name: 'Geisterkanone: 18-Pfünder Seelenheuler', shortName: '18Pf-Geist', basePrice: 540, pirateMultiplier: 1.0, damage: 31, reloadMult: 1.0, rangeMult: 1.16, ghostFireChance: 0.26, isGhostCannon: true, enclaveOnly: true, reqRankIdx: 0, reqAllegiance: false, icon: '', desc: 'Geister-Enklave! Hohe Reichweite (116%) & 26% Chance auf Grünes Geisterfeuer!' },
  { id: 'cannon_ghost_36', name: 'Geisterkanone: 36-Pfünder Abyss-Schlund', shortName: '36Pf-Geist', basePrice: 920, pirateMultiplier: 1.0, damage: 46, reloadMult: 1.14, rangeMult: 1.36, ghostFireChance: 0.40, isGhostCannon: true, enclaveOnly: true, reqRankIdx: 0, reqAllegiance: false, icon: '', desc: 'Höllen-Artillerie mit gewaltiger Reichweite (136%) & 40% Chance auf Grünes Geisterfeuer!' }
];

const GOODS = [
  { id: 'food', name: 'Pökelfleisch & Schiffszwieback', name_en: 'Salt Beef & Ship Biscuit', basePrice: 12, icon: '', isSupply: true, canFloat: true, weight: 1.0 },
  { id: 'rum', name: 'Jamaika- & Karibik-Rum', name_en: 'Jamaican & Caribbean Rum', basePrice: 26, icon: '', isSupply: true, canFloat: true, weight: 1.0 },
  { id: 'medicine', name: 'Chinarinde & Limetten', name_en: 'Cinchona Bark & Limes', basePrice: 38, icon: '', isSupply: true, canFloat: true, weight: 0.8 },
  { id: 'timber', name: 'Mahagoni & Schiffsholz', name_en: 'Mahogany & Ship Timber', basePrice: 22, icon: '', isSupply: true, canFloat: true, weight: 1.2 },
  { id: 'canvas', name: 'Segeltuch & Hanftauwerk', name_en: 'Sailcloth & Hemp Rigging', basePrice: 28, icon: '', isSupply: true, canFloat: true, weight: 0.9 },
  { id: 'sugar', name: 'Melasse & Rohrzucker', name_en: 'Molasses & Cane Sugar', basePrice: 19, icon: '', canFloat: true, weight: 1.1 },
  { id: 'cotton', name: 'Sea-Island-Baumwolle', name_en: 'Sea-Island Cotton', basePrice: 32, icon: '', canFloat: true, weight: 0.8 },
  { id: 'coffee', name: 'Antillen-Hochlandkaffee', name_en: 'Antilles Highland Coffee', basePrice: 44, icon: '', canFloat: true, weight: 1.0 },
  { id: 'tobacco', name: 'Havanna-Blatttabak', name_en: 'Havana Leaf Tobacco', basePrice: 48, icon: '', canFloat: true, weight: 0.9 },
  { id: 'spices', name: 'Kakao & Piment', name_en: 'Cocoa & Allspice', basePrice: 56, icon: '', canFloat: true, weight: 0.9 },
  { id: 'indigo', name: 'Königs-Indigo & Campecheholz', name_en: 'Royal Indigo & Logwood Dye', basePrice: 68, icon: '', canFloat: false, weight: 1.3 },
  { id: 'silk', name: 'Ostindien-Seide & Brokat', name_en: 'East India Silk & Brocade', basePrice: 92, icon: '', isOverseasLuxury: true, canFloat: true, weight: 0.8 },
  { id: 'silver', name: 'Potosí-Silberbarren', name_en: 'Potosí Silver Bullion', basePrice: 175, icon: '', canFloat: false, weight: 1.8 },
  { id: 'cannon_6pdr', name: 'Geschütz: 6-Pfünder Eisenkanone', name_en: 'Cannon: 6-Pounder Iron Gun', basePrice: 58, icon: '', isCannon: true, cannonTier: 0, canFloat: false, weight: 1.6 },
  { id: 'cannon_12pdr', name: 'Geschütz: 12-Pfünder Feldschlange', name_en: 'Cannon: 12-Pounder Culverin', basePrice: 125, icon: '', isCannon: true, cannonTier: 1, canFloat: false, weight: 1.8 },
  { id: 'cannon_18pdr', name: 'Geschütz: 18-Pfünder Bronzekanone', name_en: 'Cannon: 18-Pounder Bronze Gun', basePrice: 225, icon: '', isCannon: true, cannonTier: 2, canFloat: false, weight: 2.1 },
  { id: 'cannon_32pdr', name: 'Geschütz: 32-Pfünder Königskartaune', name_en: 'Cannon: 32-Pounder Royal Cannon', basePrice: 390, icon: '', isCannon: true, cannonTier: 3, canFloat: false, weight: 2.5 },
  { id: 'cannon_ghost_18', name: 'Geisterkanone: 18-Pfünder Seelenheuler', name_en: 'Ghost Cannon: 18-Pounder Soulhowler', basePrice: 540, icon: '', isCannon: true, enclaveOnly: true, cannonTier: 4, canFloat: false, weight: 1.7 },
  { id: 'cannon_ghost_36', name: 'Geisterkanone: 36-Pfünder Abyss-Schlund', name_en: 'Ghost Cannon: 36-Pounder Abyssal Maw', basePrice: 920, icon: '', isCannon: true, enclaveOnly: true, cannonTier: 5, canFloat: false, weight: 2.2 }
];

// Physische Produktionsbetriebe der Karibikhäfen (nutzen exakt die 4 vorhandenen prod_*-Texturatlanten!)
const PORT_PRODUCTION_BUILDINGS = {
  victualling_yard: {
    id: 'victualling_yard', icon: '',
    name: 'Siederei & Proviant-Schlachterei', name_en: 'Salting House & Victualling Yard',
    short_de: 'Siederei', short_en: 'Salting Yard',
    produces: ['food'], maxStock: 88, dailyOutput: 7, buyPriceMult: 0.68,
    atlas: 'prod_food_rum', col: 0, rStyle: 'gable', len: 48, wid: 36, h: 31, smoke: true, lit: false,
    wallCol: '#b89f7d', roofCol: '#7c3f1d'
  },
  sugar_mill: {
    id: 'sugar_mill', icon: '',
    name: 'Zuckermühle & Rohrplantage', name_en: 'Cane Plantation & Sugar Mill',
    short_de: 'Zuckermühle', short_en: 'Sugar Mill',
    produces: ['sugar'], maxStock: 82, dailyOutput: 6, buyPriceMult: 0.68,
    atlas: 'prod_food_rum', col: 2, rStyle: 'hip', len: 52, wid: 38, h: 33, smoke: true, lit: false,
    wallCol: '#cbb692', roofCol: '#854d0e'
  },
  rum_distillery: {
    id: 'rum_distillery', icon: '',
    name: 'Koloniale Rum-Brennerei', name_en: 'Colonial Rum Distillery',
    short_de: 'Rum-Brennerei', short_en: 'Rum Distillery',
    produces: ['rum'], maxStock: 78, dailyOutput: 6, buyPriceMult: 0.69,
    atlas: 'prod_food_rum', col: 1, rStyle: 'gable', len: 50, wid: 38, h: 34, smoke: true, lit: true,
    wallCol: '#a6825b', roofCol: '#7c2d12'
  },
  apothecary_grove: {
    id: 'apothecary_grove', icon: '',
    name: 'Apothekergarten & Limettenhain', name_en: 'Apothecary & Lime Grove',
    short_de: 'Apothekergarten', short_en: 'Herb Grove',
    produces: ['medicine'], maxStock: 64, dailyOutput: 4, buyPriceMult: 0.70,
    atlas: 'prod_food_rum', col: 3, rStyle: 'hip', len: 46, wid: 36, h: 30, smoke: false, lit: true,
    wallCol: '#c7bda3', roofCol: '#3f6212'
  },
  sawmill: {
    id: 'sawmill', icon: '',
    name: 'Tropenholz-Sägewerk', name_en: 'Mahogany Sawmill',
    short_de: 'Sägewerk', short_en: 'Sawmill',
    produces: ['timber'], maxStock: 80, dailyOutput: 6, buyPriceMult: 0.69, shipyardRepairDisc: 0.08,
    atlas: 'prod_naval', col: 0, rStyle: 'gable', len: 52, wid: 38, h: 31, smoke: false, lit: false,
    wallCol: '#78553a', roofCol: '#5c3a21'
  },
  ropewalk: {
    id: 'ropewalk', icon: '',
    name: 'Reeperbahn & Segelmacherei', name_en: 'Ropewalk & Sail Loft',
    short_de: 'Reeperbahn', short_en: 'Ropewalk',
    produces: ['canvas'], maxStock: 76, dailyOutput: 5, buyPriceMult: 0.70, shipyardRepairDisc: 0.08,
    atlas: 'prod_naval', col: 1, rStyle: 'gable', len: 56, wid: 34, h: 30, smoke: false, lit: false,
    wallCol: '#8b6b4e', roofCol: '#6b4423'
  },
  tobacco_hacienda: {
    id: 'tobacco_hacienda', icon: '',
    name: 'Tabak-Hacienda & Trockenscheune', name_en: 'Tobacco Hacienda & Curing Barn',
    short_de: 'Tabak-Hacienda', short_en: 'Tobacco Estate',
    produces: ['tobacco'], maxStock: 70, dailyOutput: 5, buyPriceMult: 0.68,
    atlas: 'prod_luxury', col: 0, rStyle: 'gable', len: 52, wid: 38, h: 33, smoke: false, lit: true,
    wallCol: '#c2a87e', roofCol: '#78350f'
  },
  coffee_estate: {
    id: 'coffee_estate', icon: '',
    name: 'Kaffee-Rösterei & Pflanzung', name_en: 'Coffee Roastery & Estate',
    short_de: 'Kaffee-Gut', short_en: 'Coffee Estate',
    produces: ['coffee'], maxStock: 68, dailyOutput: 5, buyPriceMult: 0.68,
    atlas: 'prod_luxury', col: 1, rStyle: 'hip', len: 50, wid: 38, h: 33, smoke: true, lit: true,
    wallCol: '#cbb28c', roofCol: '#7c2d12'
  },
  cocoa_plantation: {
    id: 'cocoa_plantation', icon: '',
    name: 'Kakao- & Piment-Plantage', name_en: 'Cocoa & Allspice Plantation',
    short_de: 'Kakao-Plantage', short_en: 'Cocoa Estate',
    produces: ['spices'], maxStock: 66, dailyOutput: 4, buyPriceMult: 0.68,
    atlas: 'prod_luxury', col: 2, rStyle: 'hip', len: 50, wid: 38, h: 32, smoke: false, lit: false,
    wallCol: '#bfa07a', roofCol: '#6b3e26'
  },
  cotton_gin: {
    id: 'cotton_gin', icon: '',
    name: 'Baumwoll-Spinnerei & Pflanzung', name_en: 'Sea-Island Cotton Mill',
    short_de: 'Baumwollgut', short_en: 'Cotton Mill',
    produces: ['cotton'], maxStock: 74, dailyOutput: 5, buyPriceMult: 0.69,
    atlas: 'prod_naval', col: 2, rStyle: 'gable', len: 50, wid: 36, h: 31, smoke: false, lit: false,
    wallCol: '#d6c7ae', roofCol: '#57534e'
  },
  indigo_dyeworks: {
    id: 'indigo_dyeworks', icon: '',
    name: 'Königs-Indigo-Färberei', name_en: 'Royal Indigo Dyeworks',
    short_de: 'Indigo-Färberei', short_en: 'Indigo Works',
    produces: ['indigo'], maxStock: 62, dailyOutput: 4, buyPriceMult: 0.68,
    atlas: 'prod_luxury', col: 3, rStyle: 'flat', len: 48, wid: 38, h: 30, smoke: true, lit: false,
    wallCol: '#94a3b8', roofCol: '#1e3a8a'
  },
  cannon_foundry: {
    id: 'cannon_foundry', icon: '',
    name: 'Königliche Stückgießerei & Pulvermühle', name_en: 'Royal Gun Foundry & Powder Mill',
    short_de: 'Stückgießerei', short_en: 'Gun Foundry',
    produces: ['cannon_6pdr', 'cannon_12pdr', 'cannon_18pdr', 'cannon_32pdr'], maxStock: 18, dailyOutput: 2, buyPriceMult: 0.74,
    atlas: 'prod_heavy', col: 0, rStyle: 'gable', len: 54, wid: 40, h: 35, smoke: true, lit: true,
    wallCol: '#57534e', roofCol: '#451a03'
  },
  silver_smeltery: {
    id: 'silver_smeltery', icon: '',
    name: 'Königliche Silberhütte & Münze', name_en: 'Royal Silver Smeltery & Mint',
    short_de: 'Silberhütte', short_en: 'Silver Mint',
    produces: ['silver'], maxStock: 56, dailyOutput: 3, buyPriceMult: 0.72,
    atlas: 'prod_heavy', col: 2, rStyle: 'flat', len: 54, wid: 42, h: 36, smoke: true, lit: true,
    wallCol: '#cbd5e1', roofCol: '#334155'
  }
};
window.PORT_PRODUCTION_BUILDINGS = PORT_PRODUCTION_BUILDINGS;

const CREW_EQUIPMENT = {
  armor: [
    { id: 'leather', name: 'Salzgegerbte Lederwämser', defBonus: 0.20, costPerUnit: 16, desc: 'Schützt Matrosen vor Splittern und leichten Säbelhieben (+20% Verteidigung im Enterkampf & bei Schatzfallen).' },
    { id: 'cuirass', name: 'Spanische Brustpanzer & Morion', defBonus: 0.45, costPerUnit: 38, desc: 'Geschmiedete Stahlkürasse für deine Entermannschaft (+45% Verteidigung im Enterkampf & bei Schatzfallen).' }
  ],
  melee: [
    { id: 'cutlass', name: 'Korsaren-Entermesser & Enterbeile', atkBonus: 0.25, costPerUnit: 18, desc: 'Schwere Klingen für den Sturmangriff an Deck (+25% Nahkampfschaden).' },
    { id: 'rapier', name: 'Toledo-Klingen & Halbpiken', atkBonus: 0.50, costPerUnit: 42, desc: 'Erstklassige Fechtwaffen und Enterpiken (+50% Nahkampfschaden).' }
  ],
  ranged: [
    { id: 'pistol', name: 'Steinschlosspistolen-Gurt', rngBonus: 0.25, costPerUnit: 22, desc: 'Jeder Matrose trägt zwei geladene Pistolen für die erste Salve (+25% Fernkampfschaden).' },
    { id: 'musket', name: 'Marine-Musketen & Donnerbüchsen', rngBonus: 0.55, costPerUnit: 48, desc: 'Verheerende Musketensalven vor dem Entern (+55% Fernkampfschaden).' }
  ]
};

const DISEASES = {
  scurvy: { id: 'scurvy', name: 'Skorbut', desc: 'Vitaminmangel auf langer Fahrt! Wird durch Limetten/Heilkräuter () oder Landgang geheilt.', crewLossRate: 0.7, moraleLoss: 6 },
  yellowFever: { id: 'yellowFever', name: 'Gelbfieber', desc: 'Tropisches Sumpffieber! Ein Schiffschirurg oder Heilkräuter () dämmen das Fieber ein.', crewLossRate: 1.2, moraleLoss: 10 },
  flux: { id: 'flux', name: 'Roter Ruhr-Fluss', desc: 'Verdorbenes Brackwasser in den Fässern! Senkt die Kampfkraft im Entergefecht um 25%.', crewLossRate: 0.9, moraleLoss: 8 }
};

const MAX_FLAGSHIP_OFFICERS = 4; // Serienmäßige Offizierskajüten auf jedem Flaggschiff (auf größeren Rümpfen auf 5 bzw. 6 ausbaubar!)
const MAX_OFFICERS = 8;          // Bis zu 6 Flaggschiff-Offiziere (mit +2 Achterkajüten) + bis zu 2 Begleitschiff-Kommandanten!
const MAX_ESCORT_SHIPS = 2;
const EXTRA_CABIN_COSTS = [2200, 4500]; // 1. Zusatzkajüte (#5): 2.200  | 2. Zusatzkajüte (#6): 4.500 
const EXTRA_CABIN_DISMANTLE_COST = 350; // Rückbau einer leeren Zusatzkajüte im Trockendock
const EXTRA_CABIN_CREW_COST = 10;       // -10 Mannschaftskojen pro eingebauter Offizierskajüte
const EXTRA_CABIN_CARGO_COST = 12;      // -12 Frachtraum pro eingebauter Offizierskajüte // Flaggschiff + 2 Begleitschiffe = max. 3 Schiffe in der Kampfflotte!

const OFFICER_ROLES = [
  { roleId: 'prize_officer', title: 'Prisen-Offizier & Flottenkapitän', hatType: 'plume', hatColor: '#b91c1c', baseCost: 160, baseSalary: 8, forbiddenGroups: ['speed', 'turn'], roleDesc: 'ZWINGEND ERFORDERLICH als Kommandant für ein Begleitschiff! Verbessert Enterkampf & Segeltempo.', mods: { speedMult: 0.06, boardingMeleeBonus: 0.08, canCommandEscort: 1, treasureBonus: 0.12 } },
  { roleId: 'boatswain', title: 'Oberbootsmann (Deckmeister)', hatType: 'bandana', hatColor: '#b45309', baseCost: 145, baseSalary: 6, forbiddenGroups: ['reload', 'speed'], roleDesc: 'CREW-EFFEKTIVITÄT: Deine Mannschaft benötigt deutlich weniger Männer für Segelmanöver und Kanonen!', mods: { crewEfficiency: 0.35, moraleRegen: 0.20, modeSwitchSec: -0.4, boardingMeleeBonus: 0.06 } },
  { roleId: 'gunner', title: 'Oberkanonier', hatType: 'bandana', hatColor: '#991b1b', baseCost: 150, baseSalary: 7, forbiddenGroups: ['reload', 'damage'], roleDesc: 'Artillerie-Leiter: Erhöht Nachladetempo & Kanonenschaden, senkt Streuung & schaltet [4] Pulver-Salve frei.', mods: { reloadMult: 0.10, damageMult: 0.08, modeSwitchSec: -0.3, treasureBonus: 0.10 } },
  { roleId: 'carpenter', title: 'Schiffszimmermann', hatType: 'cap', hatColor: '#78350f', baseCost: 145, baseSalary: 6, forbiddenGroups: ['hull'], roleDesc: 'Repariert auf See den Rumpf mit Holz (), beschleunigt Baustellen & schaltet [5] Not-Reparatur frei.', mods: { hullRegen: 1.8, hullBonus: 50, shipyardDiscount: 0.12, treasureBonus: 0.08 } },
  { roleId: 'sailmaker', title: 'Segelflicker', hatType: 'bandana', hatColor: '#1e40af', baseCost: 130, baseSalary: 5, forbiddenGroups: ['speed'], roleDesc: 'Repariert auf See beschädigte Segel mit Segeltuch () & erhöht das Segeltempo.', mods: { sailRegen: 2.0, speedMult: 0.06, shipyardDiscount: 0.08, treasureBonus: 0.05 } },
  { roleId: 'shipwright', title: 'Schiffbaumeister', hatType: 'tricorne', hatColor: '#5c3a21', baseCost: 180, baseSalary: 9, forbiddenGroups: ['hull'], roleDesc: 'KANN EIGENE BASEN GRÜNDEN! Stärkt Max. Rumpf-HP, See-Reparatur () & senkt Werftkosten.', mods: { canFoundBase: 1, hullBonus: 75, shipyardDiscount: 0.25, hullRegen: 1.1, treasureBonus: 0.08 } },
  { roleId: 'master_builder', title: 'Festungs- & Koloniebaumeister', hatType: 'wig', hatColor: '#92400e', baseCost: 175, baseSalary: 8, forbiddenGroups: ['hull'], roleDesc: 'KANN EIGENE BASEN GRÜNDEN! Beschleunigt Basis-Baustellen stark, senkt Baukosten & stärkt Rumpf-HP.', mods: { canFoundBase: 1, baseBuildDiscount: 0.15, hullBonus: 45, shipyardDiscount: 0.10, treasureBonus: 0.10 } },
  { roleId: 'pilot', title: 'Küstenlotse', hatType: 'cap', hatColor: '#0f766e', baseCost: 145, baseSalary: 6, forbiddenGroups: ['turn', 'sight'], roleDesc: 'UNTIEFEN- & KOMPASS-LOTSE: Zeigt Sandbänke, Riffe, Küstengefahren am Kompass & Meeresströmungen, senkt Riffschaden!', mods: { shoalRadar: 1, reefDamageReduction: 0.55, turnMult: 0.10, sightMult: 0.22, speedMult: 0.04 } },
  { roleId: 'navigator', title: 'Navigator & Kartograph', hatType: 'tricorne', hatColor: '#1e3a8a', baseCost: 160, baseSalary: 7, forbiddenGroups: ['speed'], roleDesc: 'Zeichnet die Seekarte [M] (inkl. Meeresströmungen!), aktiviert Kompass-Wegpunkte & steigert das Tempo.', mods: { speedMult: 0.08, sightMult: 0.20, canMap: 1, treasureBonus: 0.20 } },
  { roleId: 'helmsman', title: 'Steuermann', hatType: 'tricorne', hatColor: '#1f2937', baseCost: 135, baseSalary: 6, forbiddenGroups: ['turn', 'speed'], roleDesc: 'Rudermeister: Verbessert Ruder-Wendigkeit und Geschwindigkeit in Gefechtsmanövern.', mods: { turnMult: 0.12, speedMult: 0.05, treasureBonus: 0.06 } },
  { roleId: 'lookout', title: 'Ausguck-Offizier', hatType: 'bandana', hatColor: '#d97706', baseCost: 120, baseSalary: 5, forbiddenGroups: ['damage'], roleDesc: 'Adlerauge im Krähennest: Hoher Sichtradius (auch bei Nebel!), schnellere Fernglas-Scans & Fallenwarnung.', mods: { sightMult: 0.45, spyglassSpeed: 0.45, rangeMult: 0.06, treasureBonus: 0.18 } },
  { roleId: 'sharpshooter', title: 'Ausguck & Scharfschütze', hatType: 'plume', hatColor: '#14532d', baseCost: 160, baseSalary: 7, forbiddenGroups: ['damage'], roleDesc: 'Musketen-Schütze im Mastkorb: Erhöht Sichtweite, feuert gezielt auf Feinde & steigert Landgang-Beute.', mods: { sightMult: 0.25, sniperActive: 1, boardingRangedBonus: 0.12, treasureBonus: 0.18, forageBonus: 0.25 } },
  { roleId: 'quartermaster', title: 'Quartiermeister', hatType: 'tricorne', hatColor: '#713f12', baseCost: 150, baseSalary: 7, forbiddenGroups: ['loot'], roleDesc: 'Erhöht Frachtraum, Crew-Effektivität, Kaperbeute sowie Enterkampf & verkürzt Rüstzeit.', mods: { cargoBonus: 24, crewEfficiency: 0.15, lootMult: 0.12, crewCapBonus: 8, boardingMeleeBonus: 0.12, modeSwitchSec: -0.4, treasureBonus: 0.15, forageBonus: 0.20 } },
  { roleId: 'merchant', title: 'Fernhändler & Faktor', hatType: 'plume', hatColor: '#581c87', baseCost: 145, baseSalary: 6, forbiddenGroups: ['loot'], roleDesc: 'Verbessert Handelspreise & Frachtraum und schaltet die Handels-Auskunft in allen Kontoren frei!', mods: { tradeBonus: 0.10, cargoBonus: 18, merchantIntel: 1, treasureBonus: 0.08 } },
  { roleId: 'surgeon', title: 'Schiffschirurg', hatType: 'wig', hatColor: '#e5e7eb', baseCost: 155, baseSalary: 7, forbiddenGroups: ['food'], roleDesc: 'Studierter Mediziner: Senkt Besatzungsverluste stark, heilt Verletzte & schützt vor Seuchen.', mods: { crewLossReduction: 0.35, diseaseResist: 0.45, woundedHealRate: 1.8, treasureBonus: 0.18, forageBonus: 0.30 } },
  { roleId: 'barber', title: 'Feldscher', hatType: 'cap', hatColor: '#7f1d1d', baseCost: 115, baseSalary: 5, forbiddenGroups: [], roleDesc: 'Rauer Wundarzt: Reduziert Besatzungsverluste im Gefecht und versorgt Verletzte.', mods: { crewLossReduction: 0.22, diseaseResist: 0.25, woundedHealRate: 1.1, treasureBonus: 0.12, forageBonus: 0.15 } },
  { roleId: 'cook', title: 'Schiffskoch (Smutje)', hatType: 'cap', hatColor: '#f8fafc', baseCost: 115, baseSalary: 5, forbiddenGroups: ['food'], roleDesc: 'Saubere Kombüse: Senkt Nahrungsverbrauch, erhöht Landgang-Vorräte & hebt die Moral.', mods: { foodConsumptionMult: -0.20, moraleRegen: 0.30, diseaseResist: 0.20, treasureBonus: 0.05, forageBonus: 0.45 } },
  { roleId: 'priest', title: 'Schiffspriester', hatType: 'priest', hatColor: '#111827', baseCost: 125, baseSalary: 5, forbiddenGroups: ['rum'], roleDesc: 'Segnet die Mannschaft (starke Moral-Erholung, geringerer Rumbedarf) & vermittelt bei Ureinwohnern.', mods: { moraleRegen: 0.40, rumConsumptionMult: -0.16, treasureBonus: 0.12 } },
  { roleId: 'rat_catcher', title: 'Rattenfänger & Bilgenjäger', title_en: 'Rat Catcher', hatType: 'cap', hatColor: '#4b5563', baseCost: 118, baseSalary: 5, forbiddenGroups: ['food'], roleDesc: 'Jagt Ratten in Bilge & Proviantkammer: Dezimiert täglich die Rattenpopulation, schützt Nahrung & Waren vor Fraß und senkt Seuchengefahr!', roleDesc_en: 'Hunts bilge rats daily, protects food & cargo from spoilage and reduces disease risk!', mods: { ratKillPower: 3.2, foodConsumptionMult: -0.08, diseaseResist: 0.25, forageBonus: 0.18 } }
];

const GHOST_OFFICER_TEMPLATES = [
  {
    roleId: 'prize_officer', portraitId: 'geister:0', name: 'Davy Jones’ Erster Maat',
    title: 'Verfluchter Geister-Kommandant', title_en: 'Cursed Ghost Commander', title_es: 'Comandante Fantasma Maldito', title_fr: 'Commandant Fantôme Maudit',
    hatType: 'tricorne', hatColor: '#065f46', cost: 680, salary: 12,
    roleDesc: 'ENKLAVE-GEISTEROFFIZIER: Kommandiert Begleitschiffe, +25% Crew-Effektivität, +24% Schaden & +32% Enterkampf!',
    roleDesc_en: 'ENCLAVE GHOST OFFICER: Commands escorts, +25% crew efficiency, +24% cannon damage & +32% boarding!',
    roleDesc_es: 'OFICIAL FANTASMA: Comanda escoltas, +25% eficacia, +24% daño y +32% abordaje.',
    roleDesc_fr: 'OFFICIER FANTÔME: Commande les escortes, +25% efficacité, +24% dégâts & +32% abordage.',
    mods: { canCommandEscort: 1, crewEfficiency: 0.25, damageMult: 0.24, boardingMeleeBonus: 0.32, modeSwitchSec: -0.9, treasureBonus: 0.30 },
    greatPosTrait: { id: 'abyssal_wrath', group: 'damage', name: 'Zorn der Tiefe', name_en: 'Abyssal Wrath', desc: '+18% Kanonenschaden & +20% Kaperbeute', desc_en: '+18% Cannon Damage & +20% Plunder', mods: { damageMult: 0.18, lootMult: 0.20 } },
    heavyNegTrait: { id: 'dread_chill', group: 'morale', name: 'Totenkälte an Deck', name_en: 'Graveyard Chill', desc: '-0.55 Moral-Erholung & -18% Kolonial-Handelspreise', desc_en: '-0.55 Morale Regen & -18% Trade Prices', mods: { moraleRegen: -0.55, rumConsumptionMult: 0.28, tradeBonus: -0.18 } }
  },
  {
    roleId: 'navigator', portraitId: 'geister:13', name: 'Klabautermann von Nebelwrack',
    title: 'Geister-Lotse & Sturmwandler', title_en: 'Ghost Pilot & Stormwalker',
    hatType: 'plume', hatColor: '#115e59', cost: 640, salary: 11,
    roleDesc: 'ENKLAVE-GEISTEROFFIZIER: Seekarte, Lotsen-Untiefenradar, +55% Sichtweite, +18% Tempo & +2.6 Geister-Selbstreparatur!',
    roleDesc_en: 'ENCLAVE GHOST OFFICER: Map, Shoal Radar, +55% sight range, +18% speed & +2.6 spectral repair!',
    mods: { canMap: 1, shoalRadar: 1, reefDamageReduction: 0.65, sightMult: 0.55, speedMult: 0.18, hullRegen: 2.6, sailRegen: 2.6, treasureBonus: 0.35 },
    greatPosTrait: { id: 'phantom_gale', group: 'speed', name: 'Geisterwind im Tuch', name_en: 'Phantom Gale', desc: '+14% Segelgeschwindigkeit & +14% Wendigkeit', desc_en: '+14% Speed & +14% Turn', mods: { speedMult: 0.14, turnMult: 0.14 } },
    heavyNegTrait: { id: 'rotting_stores', group: 'food', name: 'Fäulnishauch im Laderaum', name_en: 'Blighted Hold', desc: '+35% Nahrungsverbrauch & -25% Seuchenresistenz', desc_en: '+35% Food Usage & -25% Disease Resist', mods: { foodConsumptionMult: 0.35, diseaseResist: -0.25 } }
  },
  {
    roleId: 'gunner', portraitId: 'geister:2', name: 'Skelett-Geschützmeister Mordecai',
    title: 'Seelenfeuer-Oberkanonier', title_en: 'Soulfire Master Gunner',
    hatType: 'bandana', hatColor: '#047857', cost: 720, salary: 13,
    roleDesc: 'ENKLAVE-GEISTEROFFIZIER: +22% Nachladetempo, +22% Schaden, Scharfschütze im Mastkorb & [4] Pulver-Salve!',
    roleDesc_en: 'ENCLAVE GHOST OFFICER: +22% reload speed, +22% cannon damage, mast sniper & [4] Salvo!',
    mods: { reloadMult: 0.22, damageMult: 0.22, sniperActive: 1, modeSwitchSec: -0.8, treasureBonus: 0.25 },
    greatPosTrait: { id: 'hellfire_barrage', group: 'reload', name: 'Rastlose Knochenhände', name_en: 'Relentless Bone-Hands', desc: '+16% Nachladetempo & +15% Reichweite', desc_en: '+16% Reload & +15% Range', mods: { reloadMult: 0.16, rangeMult: 0.15 } },
    heavyNegTrait: { id: 'soul_toll', group: 'hull', name: 'Blutzoll der Geschütze', name_en: 'Blood Toll', desc: '-65 Max. Rumpf-HP & +25% Besatzungsverluste', desc_en: '-65 Hull HP & +25% Crew Loss', mods: { hullBonus: -65, crewLossReduction: -0.25 } }
  },
  {
    roleId: 'carpenter', portraitId: 'geister:11', name: 'Meister Geisterspant',
    title: 'Verfluchter Wrack-Baumeister', title_en: 'Cursed Wreck-Builder',
    hatType: 'cap', hatColor: '#064e3b', cost: 650, salary: 11,
    roleDesc: 'ENKLAVE-GEISTEROFFIZIER: Kann Basen gründen, +130 Max. Rumpf-HP, +3.2 Rumpf-Regeneration, +40% Bautempo & [5] Not-Reparatur!',
    roleDesc_en: 'ENCLAVE GHOST OFFICER: Can found Bases, +130 Max Hull HP, +3.2 hull regen, +40% build speed & [5] Repair!',
    mods: { canFoundBase: 1, hullBonus: 130, hullRegen: 3.2, shipyardDiscount: 0.25, treasureBonus: 0.15 },
    greatPosTrait: { id: 'undying_timbers', group: 'hull', name: 'Unsterbliches Treibholz', name_en: 'Undying Driftwood', desc: '+90 Max. Rumpf-HP & +1.5 Segel-Regeneration', desc_en: '+90 Hull HP & +1.5 Sail Regen', mods: { hullBonus: 90, sailRegen: 1.5 } },
    heavyNegTrait: { id: 'barnacle_drag', group: 'speed', name: 'Schwere Riff-Verkrustung', name_en: 'Barnacle Crust', desc: '-12% Segelgeschwindigkeit & -12% Wendigkeit', desc_en: '-12% Speed & -12% Turn', mods: { speedMult: -0.12, turnMult: -0.12 } }
  }
];

const NAMED_CAPTAINS = [
  { id: 'cap_pir_1', name: 'Kapitän Benjamin Hornigold', gender: 'm', faction: 'pirates', clsKey: 'frigate', shipName: 'Ranger of Nassau', homePort: 'nassau', seed: 401, portraitId: 'freibeuter:4', personality: 'Gründervater der Flying Gang von 1714 & Dein Lehrmeister', baseRelation: 40 },
  { id: 'cap_pir_2', name: 'Charles Vane', gender: 'm', faction: 'pirates', clsKey: 'corvette', shipName: 'Lark', homePort: 'tortuga', seed: 402, portraitId: 'freibeuter:2', personality: 'Skrupelloser Freibeuter von Nassau', baseRelation: 15 },
  { id: 'cap_pir_3', name: 'Kapitänin Anne Bonny', gender: 'f', faction: 'pirates', clsKey: 'brigantine', shipName: 'Revenge', homePort: 'providencia', seed: 403, portraitId: 'piratinnen:6', personality: 'Furchtlose Korsarin der Karibik', baseRelation: 25 },
  { id: 'cap_eng_1', name: 'Kommodore Woodes Rogers', gender: 'm', faction: 'england', clsKey: 'frigate', shipName: 'HMS Delicia', homePort: 'portroyal', seed: 101, portraitId: 'kolonial:1', personality: 'Berühmter Freibeuter & Piratenjäger der Krone', baseRelation: 5 },
  { id: 'cap_eng_2', name: 'Kapitän Maynard', gender: 'm', faction: 'england', clsKey: 'corvette', shipName: 'HMS Pearl', homePort: 'antigua', seed: 102, portraitId: 'kolonial:9', personality: 'Pflichtbewusster Offizier der Royal Navy', baseRelation: 0 },
  { id: 'cap_spa_1', name: 'Almirante Don Juan Esteban de Ubilla', gender: 'm', faction: 'spain', clsKey: 'galleon', shipName: 'Nuestra Señora de la Regla', homePort: 'havanna', seed: 201, portraitId: 'kolonial:6', personality: 'Befehlshaber der Silberflotte von 1714', baseRelation: -10 },
  { id: 'cap_spa_2', name: 'Capitán Rodrigo de Córdoba', gender: 'm', faction: 'spain', clsKey: 'frigate', shipName: 'Guarda Costa Real', homePort: 'cartagena', seed: 202, portraitId: 'kolonial:2', personality: 'Unnachgiebiger Küstenwächter Spaniens', baseRelation: -15 },
  { id: 'cap_fra_1', name: 'Capitaine Jacques Cassard', gender: 'm', faction: 'france', clsKey: 'frigate', shipName: 'Le Neptune', homePort: 'portauprince', seed: 301, portraitId: 'kolonial:0', personality: 'Gefeierter französischer Korsar aus Nantes', baseRelation: 10 },
  { id: 'cap_ned_1', name: 'Commandeur Pieter van Hoorn', gender: 'm', faction: 'netherlands', clsKey: 'flute', shipName: 'Gouden Leeuw', homePort: 'willemstad', seed: 501, portraitId: 'kolonial:13', personality: 'Wohlhabender Konvoiführer der Niederländischen WIC', baseRelation: 15 },
  { id: 'cap_ned_2', name: 'Kapitein Laurens Prins', gender: 'm', faction: 'netherlands', clsKey: 'corvette', shipName: 'Zeelandia', homePort: 'nieuw_middelburg', seed: 502, portraitId: 'freibeuter:10', personality: 'Waghalsiger niederländischer Freibeuter', baseRelation: 10 },
  { id: 'cap_den_1', name: 'Kommandør Peter Tordenskjold', gender: 'm', faction: 'denmark', clsKey: 'frigate', shipName: 'Løvendals Gallej', homePort: 'charlotte_amalie', seed: 601, portraitId: 'kolonial:10', personality: 'Donnerschild der dänisch-norwegischen Flotte', baseRelation: 15 }
];

const FIRST_NAMES_MALE = [
  'Jack', 'Bartholomew', 'Henry', 'Edward', 'Charles', 'Jean-Luc', 'Diego', 'Alonso',
  'Francois', 'Piet', 'William', 'Hector', 'Rodrigo', 'Gaspard', 'Barnaby', 'Samuel', 'Thomas', 'Richard',
  'Christopher', 'Nathaniel', 'Benjamin', 'Sebastian', 'Mateo', 'Alejandro', 'Esteban', 'Hernan', 'Vasco', 'Lorenzo',
  'Pierre', 'Armand', 'Guillaume', 'Etienne', 'Henri', 'Jacques', 'Claude', 'Louis', 'Bastien', 'Remy',
  'Hendrik', 'Cornelis', 'Willem', 'Dirk', 'Jan', 'Michiel', 'Laurens', 'Joost', 'Pieter', 'Stede',
  'Søren', 'Mikkel', 'Niels', 'Christian', 'Jørgen', 'Holger', 'Torben', 'Rasmus', 'Ivar', 'Magnus'
];

const FIRST_NAMES_FEMALE = [
  'Anne', 'Mary', 'Grace', 'Charlotte', 'Jacquotte', 'Sadie', 'Christina',
  'Ines', 'Catalina', 'Valerie', 'Marguerite', 'Eleanor', 'Isabella', 'Sofia',
  'Beatriz', 'Claire', 'Helene', 'Hendrika', 'Astrid', 'Freja', 'Abigail', 'Rosita'
];

const FIRST_NAMES = [...FIRST_NAMES_MALE, ...FIRST_NAMES_FEMALE];

const LAST_NAMES = [
  'Rackham', 'Vane', 'Morgan', 'Teach', 'Bonny', 'Lafitte', 'Mendoza', 'de Soto', 'Bellamy', 'Roberts',
  'Levasseur', 'Blood', 'Kidd', 'Barbossa', 'Drake', 'Dampier', 'Valdez', 'Moreau', 'Hawkins', 'Frobisher',
  'Hornigold', 'Jennings', 'Hands', 'Knight', 'Swan', 'Sharp', 'Avery', 'Tew', 'England', 'Low',
  'van Hoorn', 'Prins', 'de Ruyter', 'Tromp', 'van der Decken', 'de Graaf', 'Pieterszoon', 'Barentsz',
  'Tordenskjold', 'Juel', 'Krabbe', 'Bjelke', 'Adeler', 'Gyldenløve', 'Rosenkrantz', 'Lindholm',
  'Toledo', 'Montoya', 'del Mar', 'Navarro', 'Spinola', 'Beauregard', 'Rochefort', 'du Casse', 'Cassard'
];

// Deutlich stärkere Randomisierungs-Spannbreiten bei positiven & negativen Offiziers-Traits!
window.POSITIVE_TRAITS_POOL = [
  { id: 'sharpshooter', group: 'damage', name: 'Scharfer Blick', modKey: 'damageMult', min: 0.03, max: 0.12, fmt: v => `+${Math.round(v*100)}% ${tr('Kanonenschaden','Cannon Dmg','Daño Cañón','Dégâts Canon')}` },
  { id: 'master_fuse', group: 'damage', name: 'Pulverkenner', modKey: 'damageMult', min: 0.04, max: 0.13, fmt: v => `+${Math.round(v*100)}% ${tr('Durchschlagskraft','Penetration','Penetración','Pénétration')}` },
  { id: 'windwhisperer', group: 'speed', name: 'Windkundig', modKey: 'speedMult', min: 0.03, max: 0.11, fmt: v => `+${Math.round(v*100)}% ${tr('Segeltempo','Sailing Speed','Velocidad','Vitesse')}` },
  { id: 'streamlined', group: 'speed', name: 'Strömungsleser', modKey: 'speedMult', min: 0.03, max: 0.09, fmt: v => `+${Math.round(v*100)}% ${tr('Fahrt','Speed','Marcha','Allure')}` },
  { id: 'drillmaster', group: 'reload', name: 'Geschützdrill', modKey: 'reloadMult', min: 0.04, max: 0.13, fmt: v => `+${Math.round(v*100)}% ${tr('Nachladen','Reload','Recarga','Recharge')}` },
  { id: 'fast_hands', group: 'reload', name: 'Flinke Ladeschützen', modKey: 'reloadMult', min: 0.03, max: 0.11, fmt: v => `+${Math.round(v*100)}% ${tr('Ladetempo','Reload','Recarga','Recharge')}` },
  { id: 'quick_rig', group: 'modeswitch', name: 'Gefechtsbereit', modKey: 'modeSwitchSec', min: -0.9, max: -0.3, fmt: v => `${v.toFixed(1)}s ${tr('Rüstzeit','Mode Switch','Cambio Modo','Transition')}` },
  { id: 'ironration', group: 'food', name: 'Sparsam', modKey: 'foodConsumptionMult', min: -0.18, max: -0.05, fmt: v => `${Math.round(v*100)}% ${tr('Nahrungsbedarf','Food Usage','Comida','Vivres')}` },
  { id: 'prizemaster', group: 'loot', name: 'Beutegespür', modKey: 'lootMult', min: 0.05, max: 0.18, fmt: v => `+${Math.round(v*100)}% ${tr('Prisenbeute','Plunder','Botín','Butin')}` },
  { id: 'haggler', group: 'trade', name: 'Feilscher', modKey: 'tradeBonus', min: 0.04, max: 0.13, fmt: v => `+${Math.round(v*100)}% ${tr('Handelspreise','Trade Prices','Precios','Prix')}` },
  { id: 'popular', group: 'rum', name: 'Kameradschaftlich', modKey: 'rumConsumptionMult', min: -0.16, max: -0.05, fmt: v => `${Math.round(v*100)}% ${tr('Rumbedarf','Rum Usage','Ron','Rhum')}` },
  { id: 'stoutoak', group: 'hull', name: 'Seefest', modKey: 'hullBonus', min: 20, max: 85, isInt: true, fmt: v => `+${v} ${tr('Max. Rumpf-HP','Max Hull HP','PV Casco','PV Coque')}` },
  { id: 'helmskill', group: 'turn', name: 'Flinke Hand am Rad', modKey: 'turnMult', min: 0.04, max: 0.12, fmt: v => `+${Math.round(v*100)}% ${tr('Wendigkeit','Agility','Giro','Maniabilité')}` },
  { id: 'boarding_fury', group: 'boarding', name: 'Enter-Veteran', modKey: 'boardingMeleeBonus', min: 0.05, max: 0.16, fmt: v => `+${Math.round(v*100)}% ${tr('Enter-Nahkampf','Boarding Melee','Abordaje','Abordage')}` },
  { id: 'eagle_eyes', group: 'sight', name: 'Falkenauge', modKey: 'sightMult', min: 0.06, max: 0.22, fmt: v => `+${Math.round(v*100)}% ${tr('Sichtweite','Sight Range','Visión','Vue')}` },
  { id: 'stowage_pro', group: 'cargo', name: 'Stau-Meister', modKey: 'cargoBonus', min: 8, max: 28, isInt: true, fmt: v => `+${v} ${tr('Frachtraum','Cargo Space','Bodega','Cale')}` }
];

window.NEGATIVE_TRAITS_POOL = [
  { id: 'drunkard', group: 'rum', name: 'Durstige Kehle', modKey: 'rumConsumptionMult', min: 0.05, max: 0.20, fmt: v => `+${Math.round(v*100)}% ${tr('Rumverbrauch','Rum Usage','Ron','Rhum')}` },
  { id: 'glutton', group: 'food', name: 'Großer Appetit', modKey: 'foodConsumptionMult', min: 0.05, max: 0.20, fmt: v => `+${Math.round(v*100)}% ${tr('Nahrungsverbrauch','Food Usage','Comida','Vivres')}` },
  { id: 'hothead', group: 'reload', name: 'Hitzkopf', modKey: 'reloadMult', min: -0.13, max: -0.03, fmt: v => `${Math.round(v*100)}% ${tr('Nachladetempo','Reload','Recarga','Recharge')}` },
  { id: 'rusty_drill', group: 'modeswitch', name: 'Träge Befehle', modKey: 'modeSwitchSec', min: 0.3, max: 1.1, fmt: v => `+${v.toFixed(1)}s ${tr('Rüstzeit','Mode Switch','Cambio Modo','Transition')}` },
  { id: 'leadfoot', group: 'turn', name: 'Schwerfällig', modKey: 'turnMult', min: -0.12, max: -0.03, fmt: v => `${Math.round(v*100)}% ${tr('Wendigkeit','Agility','Giro','Maniabilité')}` },
  { id: 'greedy', group: 'loot', name: 'Abzweiger', modKey: 'lootMult', min: -0.15, max: -0.04, fmt: v => `${Math.round(v*100)}% ${tr('Kaperbeute','Plunder','Botín','Butin')}` },
  { id: 'clumsy', group: 'damage', name: 'Feuchtes Pulver', modKey: 'damageMult', min: -0.12, max: -0.03, fmt: v => `${Math.round(v*100)}% ${tr('Kanonenschaden','Cannon Dmg','Daño','Dégâts')}` },
  { id: 'superstitious', group: 'speed', name: 'Abergläubisch', modKey: 'speedMult', min: -0.10, max: -0.03, fmt: v => `${Math.round(v*100)}% ${tr('Segeltempo','Speed','Velocidad','Vitesse')}` },
  { id: 'nearsighted', group: 'sight', name: 'Kurzsichtig', modKey: 'sightMult', min: -0.16, max: -0.04, fmt: v => `${Math.round(v*100)}% ${tr('Sichtweite','Sight','Visión','Vue')}` },
  { id: 'careless', group: 'hull', name: 'Sorglos mit Holz', modKey: 'hullBonus', min: -55, max: -14, isInt: true, fmt: v => `${v} ${tr('Max. Rumpf-HP','Max Hull HP','PV Casco','PV Coque')}` },
  { id: 'quarrelsome', group: 'morale', name: 'Streitsüchtig', modKey: 'moraleRegen', min: -0.30, max: -0.08, fmt: v => `${v.toFixed(2)} ${tr('Moral-Erholung','Morale Regen','Moral','Moral')}` }
];

const POSITIVE_TRAITS_POOL = window.POSITIVE_TRAITS_POOL;
const NEGATIVE_TRAITS_POOL = window.NEGATIVE_TRAITS_POOL;

function rollRandomTraitFromPool(pool) {
  const tpl = pool[Math.floor(Math.random() * pool.length)];
  let val = tpl.min + Math.random() * (tpl.max - tpl.min);
  val = tpl.isInt ? Math.round(val) : Math.round(val * 100) / 100;
  return { id: tpl.id, group: tpl.group.trim(), name: tpl.name, modKey: tpl.modKey, val, desc: tpl.fmt(val), mods: { [tpl.modKey]: val } };
}

const CAPTAIN_TRAITS = [
  { id: 'drifter', name: 'Pflichtbewusster Freibeuter (Standard)', desc: '+3% Segeltempo, +3% Nachladetempo & +6 Frachtraum.', mods: { speedMult: 0.03, reloadMult: 0.03, cargoBonus: 6 } },
  { id: 'bloodthirsty', name: 'Blutdurstiger Korsar', desc: '+12% Schaden im Enterkampf & +6% Kanonenschaden, aber -7% Handelspreise.', mods: { damageMult: 0.06, boardingMeleeBonus: 0.12, tradeBonus: -0.07 } },
  { id: 'cartographer', name: 'Geborener Kartograph', desc: 'Zeichnet die Seekarte [M] auch ohne Navigator und hat +12% Sichtweite.', mods: { canMap: 1, sightMult: 0.12 } },
  { id: 'silver_tongue', name: 'Silberzunge', desc: '+9% bessere Handelspreise & +15% Rufgewinn bei Aufträgen, aber -20 Rumpf-HP.', mods: { tradeBonus: 0.09, hullBonus: -20 } },
  { id: 'iron_stomach', name: 'Eiserne Disziplin', desc: '-12% Nahrungs-/Rumverbrauch, -0.3s Rüstzeit & +20% Seuchenresistenz.', mods: { foodConsumptionMult: -0.12, rumConsumptionMult: -0.12, diseaseResist: 0.20, modeSwitchSec: -0.3 } },
  { id: 'night_owl', name: 'Geistersegler', desc: '+7% Höchstgeschwindigkeit & +6% Wendigkeit, aber -10 Frachtraum.', mods: { speedMult: 0.07, turnMult: 0.06, cargoBonus: -10 } },
  { id: 'master_gunner', name: 'Artillerie-Genie', desc: '+8% Nachladetempo & -0.4s Rüstzeit, aber -7% Enterkampf.', mods: { reloadMult: 0.08, modeSwitchSec: -0.4, boardingMeleeBonus: -0.07 } }
];

const CAPTAIN_PERKS = [
  // --- STUFE 2: GRUNDLEGENDES PROFIL ---
  { id: 'perk_broadsides', name: 'Donnernde Breitseite', reqLevel: 2, reqPerk: null, desc: '+8% Kanonenschaden, +6% Projektil-Reichweite & stärkere Moral-Schockwirkung.' },
  { id: 'perk_boarding_master', name: 'Schrecken der Decks', reqLevel: 2, reqPerk: null, desc: '+14% Nah- und Fernkampfkraft deiner Crew in Enterschlachten & Duellen.' },
  { id: 'perk_pegleg_stash', name: 'Holzbein mit Geheimfach', reqLevel: 2, reqPerk: null, desc: '+15% Einschüchterung im Fechtduell & +10 Frachtraum, aber -2% Wendigkeit.', mods: { cargoBonus: 10 } },
  { id: 'perk_scholar_parrot', name: 'Beleidigender Gelehrten-Papagei', reqLevel: 2, reqPerk: null, desc: 'Feindliche Moral sinkt beim Entern um 12% & +6% Handelspreise.' },
  { id: 'perk_reef_skimmer', name: 'Untiefen-Fuchs', reqLevel: 2, reqPerk: null, desc: '+5% Segeltempo, +8% Ruder-Wendigkeit & -25% Riffschaden.', mods: { speedMult: 0.05, turnMult: 0.08, reefDamageReduction: 0.25 } },
  { id: 'perk_bilge_discipline', name: 'Eiserne Bilgenzucht', reqLevel: 2, reqPerk: null, desc: '+2.4 Rattenbekämpfung/Tag, -8% Proviantverbrauch & +15% Seuchenschutz.', mods: { ratKillPower: 2.4, foodConsumptionMult: -0.08, diseaseResist: 0.15 } },

  // --- STUFE 3: SPEZIALISIERUNG & HANDWERK ---
  { id: 'perk_quarantine', name: 'Schiffshygiene & Zitrusration', reqLevel: 3, reqPerk: null, desc: '-35% Seuchenrisiko und +50% schnellere Heilung Verletzter.' },
  { id: 'perk_treasure_hunter', name: 'Schatzjäger der Antillen', reqLevel: 3, reqPerk: 'perk_pegleg_stash', desc: '+22% mehr Dublonen bei Schatzkarten, -25% Fallenrisiko & +20% Landgang-Beute.', mods: { treasureBonus: 0.22, forageBonus: 0.20 } },
  { id: 'perk_rum_alchemy', name: 'Rum-Alchemie in den Rohren', reqLevel: 3, reqPerk: 'perk_broadsides', desc: '+12% Brandchance & +6% Nachladetempo, aber +10% Rumverbrauch.' },
  { id: 'perk_hypno_eyepatch', name: 'Hypnotische Doppel-Augenklappe', reqLevel: 3, reqPerk: 'perk_scholar_parrot', desc: '+10% bessere Preise im Kontor & +15% Beziehung bei See-Gesprächen.' },
  { id: 'perk_chain_shredder', name: 'Masten-Schnitter', reqLevel: 3, reqPerk: 'perk_broadsides', exclusiveWith: 'perk_siege_mortar', desc: 'EXKLUSIV (vs. Festungsbrecher): +10% Nachladetempo & +8% Reichweite für Verfolgungsjagden.', mods: { reloadMult: 0.10, rangeMult: 0.08 } },
  { id: 'perk_siege_mortar', name: 'Festungsbrecher-Kaliber', reqLevel: 3, reqPerk: 'perk_broadsides', exclusiveWith: 'perk_chain_shredder', desc: 'EXKLUSIV (vs. Masten-Schnitter): +14% Kanonenschaden & +60 Max. Rumpf-HP, aber -4% Segeltempo.', mods: { damageMult: 0.14, hullBonus: 60, speedMult: -0.04 } },
  { id: 'perk_night_smuggler', name: 'Nachtschatten-Schmuggler', reqLevel: 3, reqPerk: 'perk_reef_skimmer', desc: '+22% Sichtweite bei Nacht/Nebel, +18 Frachtraum & +6% Segeltempo.', mods: { sightMult: 0.22, cargoBonus: 18, speedMult: 0.06 } },
  { id: 'perk_colony_governor', name: 'Kolonialer Bauherr', reqLevel: 3, reqPerk: 'perk_scholar_parrot', desc: '-18% Kolonie-Baukosten, -12% Werftkosten & schaltet Basis-Gründung auch ohne Baumeister frei!', mods: { baseBuildDiscount: 0.18, shipyardDiscount: 0.12, canFoundBase: 1 } },

  // --- STUFE 4: VETERANEN-DOKTRINEN ---
  { id: 'perk_admiral', name: 'Geborener Flottenführer', reqLevel: 4, reqPerk: 'perk_boarding_master', desc: '+12 Max. Besatzung, +12% Kampfkraft für Begleitschiffe & volle Offiziersharmonie.' },
  { id: 'perk_iron_keel', name: 'Kupferbeschlagener Tiefgang', reqLevel: 4, reqPerk: 'perk_quarantine', desc: '-45% Rumpfschaden an Riffen/Sandbänken und +75 Max. Rumpf-HP.' },
  { id: 'perk_accord_shanty', name: 'Taktisches Gefechts-Akkordeon', reqLevel: 4, reqPerk: 'perk_boarding_master', desc: '+25% Moral-Regeneration & -0.4s Rüstzeit.' },
  { id: 'perk_swashbuckler_king', name: 'Klingenmeister von Toledo', reqLevel: 4, reqPerk: 'perk_boarding_master', exclusiveWith: 'perk_musket_volley', desc: 'EXKLUSIV (vs. Salven-Linie): +18% Enter-Nahkampf & +4 auf Hieb/Stich/Parade im Kapitänsduell!', mods: { boardingMeleeBonus: 0.18, duelMastery: 4 } },
  { id: 'perk_musket_volley', name: 'Salven-Füsiliere an Deck', reqLevel: 4, reqPerk: 'perk_boarding_master', exclusiveWith: 'perk_swashbuckler_king', desc: 'EXKLUSIV (vs. Klingenmeister): +22% Enter-Fernkampf, -15% eigene Verluste & Mastkorb-Schütze aktiv!', mods: { boardingRangedBonus: 0.22, crewLossReduction: 0.15, sniperActive: 1 } },
  { id: 'perk_trade_monopoly', name: 'Westindien-Handelsmonopol', reqLevel: 4, reqPerk: 'perk_hypno_eyepatch', exclusiveWith: 'perk_black_flag_terror', desc: 'EXKLUSIV (vs. Bluthund): +12% Handelspreise, +30 Frachtraum & Kontor-Auskunft überall!', mods: { tradeBonus: 0.12, cargoBonus: 30, merchantIntel: 1 } },
  { id: 'perk_black_flag_terror', name: 'Gnadenloser Freibeuterfürst', reqLevel: 4, reqPerk: 'perk_rum_alchemy', exclusiveWith: 'perk_trade_monopoly', desc: 'EXKLUSIV (vs. Handelsmonopol): +24% Prisenbeute & +10% Kanonenschaden, aber -10% Kontorpreise.', mods: { lootMult: 0.24, damageMult: 0.10, tradeBonus: -0.10 } },
  { id: 'perk_storm_navigator', name: 'Auge des Hurrikans', reqLevel: 4, reqPerk: 'perk_night_smuggler', desc: '+30% Sturm-/Mahlstromschutz, +25% Strömungsschub & Seekarten-Zeichnung [M]!', mods: { stormShield: 0.30, currentBoost: 0.25, canMap: 1 } },

  // --- STUFE 5 & 6: LEGENDÄRE MEISTER-PERKS ---
  { id: 'perk_klabautermann_tea', name: 'Teestunde mit dem Klabautermann', reqLevel: 5, reqPerk: 'perk_iron_keel', desc: 'Regeneriert auf See +1.4 Rumpf & Segel und aktiviert das Untiefen-Radar!' },
  { id: 'perk_leviathan_slayer', name: 'Schrecken der Seeungeheuer', reqLevel: 5, reqPerk: 'perk_siege_mortar', desc: '+12% Kanonenschaden, +90 Max. Rumpf-HP & +20% Sturmresistenz.', mods: { damageMult: 0.12, hullBonus: 90, stormShield: 0.20 } },
  { id: 'perk_ghost_hunter', name: 'Geisterjäger der Karibik', reqLevel: 5, reqPerk: 'perk_storm_navigator', desc: '+35% Fernglas-Tempo, +30% Sichtweite, +25% Seuchenschutz & +0.30 Moral.', mods: { spyglassSpeed: 0.35, sightMult: 0.30, diseaseResist: 0.25, moraleRegen: 0.30 } },
  { id: 'perk_grand_commodore', name: 'Großkommodore der Armada', reqLevel: 6, reqPerk: 'perk_admiral', desc: '+20% Crew-Effizienz, +18 Max. Besatzung, +10% Nachladetempo & -0.5s Rüstzeit!', mods: { crewEfficiency: 0.20, crewCapBonus: 18, reloadMult: 0.10, modeSwitchSec: -0.5 } }
];

const VOODOO_POWERS = [
  { id: 'voodoo_ghost_form', isGhostTransformation: true, cost: 1450, name: 'Ritual des Baron Samedi: Geist-Verwandlung!', name_en: 'Ritual of Baron Samedi: Become a Ghost Captain!', desc: 'Verwandelt Euren Kapitän in ein Geisterwesen! +20% Duell-Stärke, Seuchenimmunität, +30 Rumpf-HP & -35 Reputation.', desc_en: 'Spectral portrait, +20% duel power, plague immunity, +30 Hull HP & -35 Rep.', mods: { boardingMeleeBonus: 0.20, diseaseResist: 0.60, hullBonus: 30 } },
  { id: 'voodoo_wind_loa', cost: 680, name: 'Atem von Agwé (Geisterwind-Segnung)', name_en: 'Breath of Agwé', desc: '+12% Segelgeschwindigkeit, +10% Wendigkeit & Segel heilen nachts ohne Segeltuch!', desc_en: '+12% speed, +10% turn & night sail regen!', mods: { speedMult: 0.12, turnMult: 0.10 } },
  { id: 'voodoo_soul_cannons', cost: 820, name: 'Fluch der Loa-Kugeln (Seelenbrand)', name_en: 'Loa Shot Curse', desc: '+12% Kanonenschaden und 18% Chance auf Grünes Geisterfeuer!', desc_en: '+12% cannon damage & 18% Green Ghost Fire chance!', mods: { damageMult: 0.12 } },
  { id: 'voodoo_zombie_watch', cost: 740, name: 'Untote Deckwache (Blutzoll-Schutz)', name_en: 'Undead Deck Watch', desc: '+25% Crew-Effektivität, -30% Besatzungsverluste, +15 Max. Crew & -25% Nahrungsbedarf.', desc_en: '+25% crew efficiency, -30% losses, +15 Max Crew & -25% food usage.', mods: { crewEfficiency: 0.25, crewLossReduction: 0.30, crewCapBonus: 15, foodConsumptionMult: -0.25 } }
];

// ============================================================================
// SCHIFFSKLASSEN-BALANCING v0.3.0:
//   - Klare Rollenprofile: Leichte Jäger (stark hart am Wind, wendig, kein Schiffsunterhalt),
//     Frachtsegler (kaum Frachtgewichts-Malus, sparsame Crew, riesiger Raum),
//     Kreuzer (Allrounder) & Schlachtschiffe (massiver Rumpf/Feuerkraft, träge gegen Wind,
//     spürbare tägliche Instandhaltung & Werftkosten!)
// ============================================================================
const SHIP_CLASSES = {
  sloop:        { name: 'Korsaren-Schaluppe', reqRankIdx: 0, maxExtraCabins: 0, roleTag: 'Leichter Jäger', cannonsPerSide: 3, maxCannonsPerSide: 6, defaultCannon: 'cannon_6pdr', length: 52, width: 19, hull: 270, sail: 215, crew: 22, baseSpeed: 2.34, turnRate: 0.0165, upwindBonus: 0.18, weightPenaltyMult: 1.18, repairMult: 0.75, dailyShipUpkeep: 0, reload: 355, dmg: 11, cargoCap: 40, gold: 45, price: 340 },
  brigantine:   { name: 'Sturm-Brigantine', reqRankIdx: 1, maxExtraCabins: 1, roleTag: 'Schnell-Kaperer', cannonsPerSide: 5, maxCannonsPerSide: 9, defaultCannon: 'cannon_6pdr', length: 62, width: 21, hull: 460, sail: 295, crew: 36, baseSpeed: 2.22, turnRate: 0.0145, upwindBonus: 0.12, weightPenaltyMult: 1.05, repairMult: 0.90, dailyShipUpkeep: 2, reload: 375, dmg: 13, cargoCap: 60, gold: 75, price: 720 },
  flute:        { name: 'Niederländische Handels-Fleute', reqRankIdx: 1, maxExtraCabins: 1, roleTag: 'Großraum-Frachter', cannonsPerSide: 4, maxCannonsPerSide: 8, defaultCannon: 'cannon_6pdr', length: 66, width: 25, hull: 590, sail: 270, crew: 28, baseSpeed: 1.66, turnRate: 0.0096, upwindBonus: -0.06, weightPenaltyMult: 0.50, repairMult: 0.88, dailyShipUpkeep: 2, reload: 410, dmg: 11, cargoCap: 135, gold: 105, price: 760, isMerchant: true },
  corvette:     { name: 'Schnelle Korvette', reqRankIdx: 2, maxExtraCabins: 1, roleTag: 'Jagd-Kreuzer', cannonsPerSide: 6, maxCannonsPerSide: 11, defaultCannon: 'cannon_12pdr', length: 70, width: 22, hull: 660, sail: 350, crew: 48, baseSpeed: 2.15, turnRate: 0.0132, upwindBonus: 0.07, weightPenaltyMult: 0.95, repairMult: 1.00, dailyShipUpkeep: 5, reload: 390, dmg: 17, cargoCap: 74, gold: 100, price: 1220 },
  frigate:      { name: 'Kriegs-Fregatte', reqRankIdx: 3, maxExtraCabins: 2, roleTag: 'Linien-Fregatte', cannonsPerSide: 9, maxCannonsPerSide: 14, defaultCannon: 'cannon_18pdr', length: 80, width: 26, hull: 980, sail: 435, crew: 76, baseSpeed: 1.92, turnRate: 0.0108, upwindBonus: 0.02, weightPenaltyMult: 0.88, repairMult: 1.15, dailyShipUpkeep: 9, reload: 415, dmg: 25, cargoCap: 92, gold: 155, price: 2150 },
  galleon:      { name: 'Schwere Galeone', reqRankIdx: 3, maxExtraCabins: 2, roleTag: 'Gepanzerte Schatzgaleone', cannonsPerSide: 10, maxCannonsPerSide: 16, defaultCannon: 'cannon_18pdr', length: 92, width: 32, hull: 1480, sail: 500, crew: 108, baseSpeed: 1.46, turnRate: 0.0076, upwindBonus: -0.09, weightPenaltyMult: 0.55, repairMult: 1.28, dailyShipUpkeep: 12, reload: 450, dmg: 25, cargoCap: 185, gold: 240, price: 2950, isMerchant: true },
  manowar:      { name: 'Linienschiff 1. Ranges', reqRankIdx: 4, maxExtraCabins: 2, roleTag: 'Dreidecker-Schlachtschiff', cannonsPerSide: 14, maxCannonsPerSide: 20, defaultCannon: 'cannon_32pdr', length: 106, width: 36, hull: 2280, sail: 640, crew: 165, baseSpeed: 1.26, turnRate: 0.0062, upwindBonus: -0.12, weightPenaltyMult: 0.85, repairMult: 1.48, dailyShipUpkeep: 20, reload: 485, dmg: 36, cargoCap: 120, gold: 380, price: 4850 },
  ghostship:    { name: 'Verfluchtes Geisterschiff', reqRankIdx: 5, maxExtraCabins: 2, roleTag: 'Mythisches Flaggschiff', cannonsPerSide: 16, maxCannonsPerSide: 22, defaultCannon: 'cannon_ghost_36', length: 110, width: 36, hull: 3300, sail: 880, crew: 200, baseSpeed: 1.50, turnRate: 0.0092, upwindBonus: 0.05, weightPenaltyMult: 0.65, repairMult: 1.60, dailyShipUpkeep: 18, reload: 350, dmg: 44, cargoCap: 145, gold: 980, price: 8200, isMyth: true, isGhostAppearance: true, ghostAbility: 'soul_drain' },
  phantom_sloop:{
    name: 'Geister-Brigantine "Nebelgespenst"', reqRankIdx: 0, maxExtraCabins: 0, roleTag: 'Spektral-Jäger', enclaveOnly: true, isMyth: true, isGhostAppearance: true, ghostAbility: 'mist_cloak',
    abilityDesc_de: 'Spezialfähigkeit: Geisternebel-Tarnung nachts, -50% Sturmschaden & Selbstheilung im Mondlicht!',
    abilityDesc_en: 'Special Ability: Spectral mist stealth at night, -50% storm damage & moonlight hull regeneration!',
    cannonsPerSide: 7, maxCannonsPerSide: 12, defaultCannon: 'cannon_ghost_18',
    length: 72, width: 23, hull: 1150, sail: 460, crew: 64, baseSpeed: 1.88, turnRate: 0.0138, upwindBonus: 0.10, weightPenaltyMult: 0.75, repairMult: 1.25, dailyShipUpkeep: 8, reload: 355, dmg: 31, cargoCap: 95, gold: 420, price: 3950
  },
  dread_dutchman:{
    name: 'Geister-Galeone "Fliegender Seelenfänger"', reqRankIdx: 0, maxExtraCabins: 2, roleTag: 'Verfluchte Seefestung', enclaveOnly: true, isMyth: true, isGhostAppearance: true, ghostAbility: 'soul_drain',
    abilityDesc_de: 'Spezialfähigkeit: Seelenraub-Breitseiten heilen eigenen Rumpf, -65% Sturmschaden & immun gegen Korallenriffe!',
    abilityDesc_en: 'Special Ability: Soul-Drain broadsides heal your hull, -65% storm damage & immune to coral reefs!',
    cannonsPerSide: 14, maxCannonsPerSide: 20, defaultCannon: 'cannon_ghost_36',
    length: 108, width: 35, hull: 2750, sail: 780, crew: 160, baseSpeed: 1.48, turnRate: 0.0090, upwindBonus: 0.04, weightPenaltyMult: 0.65, repairMult: 1.55, dailyShipUpkeep: 16, reload: 365, dmg: 46, cargoCap: 155, gold: 850, price: 7400
  }
};

Object.keys(SHIP_CLASSES).forEach(k => { SHIP_CLASSES[k]._i18nKey = 'ship_' + k; });

window.getShipMaxExtraOfficerCabins = function(clsKey) {
  const tpl = (clsKey && SHIP_CLASSES[clsKey]) || SHIP_CLASSES.sloop;
  if (tpl.maxExtraCabins !== undefined) return tpl.maxExtraCabins;
  return 0;
};

window.getEffectiveFlagshipMaxOfficers = function(shipObj = window.player) {
  const base = MAX_FLAGSHIP_OFFICERS || 4;
  if (!shipObj) return base;
  const maxEx = window.getShipMaxExtraOfficerCabins(shipObj.clsKey);
  const curEx = Math.max(0, Math.min(maxEx, Number(shipObj.extraOfficerCabins) || 0));
  return base + curEx;
};

window.getFactionShipStats = function(clsKey, factionId) {
  const base = SHIP_CLASSES[clsKey] || SHIP_CLASSES.sloop;
  if (base.isGhostAppearance) {
    return {
      clsKey, factionId: 'pirates', reqRankIdx: 0, isGhostAppearance: true, ghostAbility: base.ghostAbility || null,
      name: td(base, 'name'), cannonsPerSide: base.cannonsPerSide, maxCannonsPerSide: base.maxCannonsPerSide,
      defaultCannon: base.defaultCannon, length: base.length, width: base.width, hull: base.hull, sail: base.sail,
      crew: base.crew, baseSpeed: base.baseSpeed, turnRate: base.turnRate, reload: base.reload, dmg: base.dmg,
      cargoCap: base.cargoCap, price: base.price
    };
  }
  const fm = (FACTIONS[factionId] && FACTIONS[factionId].shipMods) || {};
  const facShort = FACTIONS[factionId] ? td(FACTIONS[factionId], 'short') : 'Neutral';
  return {
    clsKey, factionId, reqRankIdx: base.reqRankIdx || 0, isGhostAppearance: false, ghostAbility: null,
    name: `${facShort} – ${td(base, 'name')}`,
    cannonsPerSide: base.cannonsPerSide,
    maxCannonsPerSide: base.maxCannonsPerSide || (base.cannonsPerSide + 6),
    defaultCannon: base.defaultCannon || 'cannon_6pdr',
    length: base.length, width: base.width,
    hull: Math.round(base.hull * (fm.hullMult || 1)),
    sail: base.sail,
    crew: Math.round(base.crew * (fm.crewMult || 1)),
    baseSpeed: Math.round(base.baseSpeed * (fm.speedMult || 1) * 100) / 100,
    turnRate: Math.round(base.turnRate * (fm.turnMult || 1) * 10000) / 10000,
    reload: Math.round(base.reload * (fm.reloadMult || 1)),
    dmg: Math.round(base.dmg * (fm.dmgMult || 1)),
    cargoCap: Math.round(base.cargoCap * (fm.cargoMult || 1)),
    price: Math.round((base.price || 600) * (factionId === 'spain' ? 1.05 : (factionId === 'netherlands' ? 0.96 : 1.0)))
  };
};

const UPGRADE_DEFS = [
  { id: 'cannons', name: 'Batteriedeck-Pforten erweitern (+2 Geschützplätze)', desc: '+1 Geschützpforte Backbord & Steuerbord', baseCost: 125, costMult: 1.75, max: 6 },
  { id: 'reload', name: 'Geschützdrill & Ladeschützen', desc: 'Verkürzt die Nachladezeit aller Bord- und Bugkanonen um 5%', baseCost: 95, costMult: 1.70, max: 6 },
  { id: 'damage', name: 'Pulverkammer & Richtkeile optimieren', desc: '+3% Zusatzschaden & +4% Reichweite', baseCost: 110, costMult: 1.75, max: 5 },
  { id: 'sails', name: 'Verstärkte Royal-Takelage', desc: '+30 Max. Segel-HP & +3.5% Höchstgeschwindigkeit', baseCost: 90, costMult: 1.65, max: 6 },
  { id: 'hull', name: 'Eichenspanten & Kupferbeplankung', desc: '+65 Max. Rumpf-HP & höhere Rammstoß-Wucht', baseCost: 105, costMult: 1.65, max: 8 },
  { id: 'cargo', name: 'Frachtraum & Quartiere erweitern', desc: '+14 Frachtraum & +6 Max. Besatzung', baseCost: 90, costMult: 1.60, max: 6 }
];

const GHOST_ENCLAVE_UPGRADES = [
  { id: 'ghost_hull', name: 'Ektoplasma-Moderplanken', baseCost: 750, costMult: 1.8, max: 3, desc: '+140 Max. Rumpf-HP pro Stufe, regeneriert nachts Rumpf & -35% Sturmschaden!' },
  { id: 'ghost_sails', name: 'Nebelschleier-Fetzensegel', baseCost: 680, costMult: 1.8, max: 3, desc: '+10% Gegenwind-Tempo & Geisterschimmer!' }
];

const BASE_FOUNDING_REQ = {
  gold: 6500,
  timber: 55,
  canvas: 28,
  food: 25,
  requiredRoles: ['master_builder', 'shipwright', 'carpenter']
};

const BASE_PLOTS = [
  { id: 'bp_skull_cove', x: 12840, y: 3680, name: 'Schädelbucht (Nord-Bahamas)', name_en: 'Skull Cove (North Bahamas)' },
  { id: 'bp_bimini', x: 10820, y: 3180, name: 'Westbucht von Bimini', name_en: 'West Bimini Cove' },
  { id: 'bp_abaco_north', x: 13880, y: 1980, name: 'Sturmklippe von Abaco', name_en: 'Abaco Storm Bluff' },
  { id: 'bp_florida_bay', x: 5250, y: 2650, name: 'Mangroven-Ankerplatz Florida', name_en: 'Florida Mangrove Anchorage' },
  { id: 'bp_cape_sable', x: 6780, y: 3920, name: 'Kap-Sable-Lagune', name_en: 'Cape Sable Lagoon' },
  { id: 'bp_cuba_west', x: 6320, y: 6380, name: 'Schmugglerbucht Cabo San Antonio', name_en: 'San Antonio Smuggler Bay' },
  { id: 'bp_cuba_north', x: 10250, y: 6350, name: 'Korallen-Atoll Cayo Romano', name_en: 'Cayo Romano Atoll' },
  { id: 'bp_guantanamo', x: 12450, y: 7750, name: 'Verborgene Ostbucht Kubas', name_en: 'Hidden East Cuba Bay' },
  { id: 'bp_cayman_brac', x: 7520, y: 9520, name: 'Schildkröten-Strand (Cayman)', name_en: 'Turtle Strand (Cayman)' },
  { id: 'bp_blue_lagoon', x: 11280, y: 10680, name: 'Blaue Lagune (Ost-Jamaika)', name_en: 'Blue Lagoon (East Jamaica)' },
  { id: 'bp_gonave', x: 14650, y: 7740, name: 'Nordkap von Hispaniola', name_en: 'North Hispaniola Cape' },
  { id: 'bp_turks_caicos', x: 16120, y: 4720, name: 'Salzbank der Turks-Inseln', name_en: 'Turks Salt Cay' },
  { id: 'bp_mona_passage', x: 18240, y: 8920, name: 'Klippenbucht der Mona-Passage', name_en: 'Mona Passage Cove' },
  { id: 'bp_virgin_gorda', x: 18420, y: 12280, name: 'Felsenbäder von Virgin Gorda', name_en: 'Virgin Gorda Baths' },
  { id: 'bp_barbuda', x: 21520, y: 9740, name: 'Riffbucht von Barbuda', name_en: 'Barbuda Reef Bay' },
  { id: 'bp_st_vincent', x: 22120, y: 13850, name: 'Vulkanbucht der Grenadinen', name_en: 'Volcano Cove (Grenadines)' },
  { id: 'bp_barbados_east', x: 22740, y: 16950, name: 'Atlantik-Klippe Ost-Barbados', name_en: 'East Barbados Cliff' },
  { id: 'bp_paria_gulf', x: 20520, y: 19450, name: 'Drachenmaul-Bucht (Trinidad)', name_en: 'Dragon’s Mouth Cove' },
  { id: 'bp_tortuga_salada', x: 17680, y: 19250, name: 'Perlenbank vor Margarita', name_en: 'Margarita Pearl Shoal' },
  { id: 'bp_aruba', x: 13320, y: 18250, name: 'Dünenbucht von Aruba', name_en: 'Aruba Dune Cove' },
  { id: 'bp_honduras_cape', x: 3480, y: 14650, name: 'Korsaren-Flussmündung Honduras', name_en: 'Honduras Corsair Estuary' },
  { id: 'bp_yucatan_north', x: 2250, y: 8780, name: 'Flamingo-Lagune von Yucatán', name_en: 'Yucatán Flamingo Lagoon' }
];

const HIDEOUT_LOCATION = BASE_PLOTS[0];
const HIDEOUT_MAX_POINTS = 18;

const HIDEOUT_BUILDINGS = [
  {
    id: 'warehouse', icon: '', name: 'Hafen-Kontor & Zoll-Lagerhaus', name_en: 'Harbor Counting-House & Warehouse',
    max: 3, ptsPerLvl: 2, baseCost: 770, buildSecondsPerLvl: 34, upkeepGoldPerLvl: 5,
    outputs: { canvas: 1 },
    desc_de: '+45 Depot-/Frachtraum pro Stufe, sichert Lösegeld bei Schiffbruch, empfängt Tribute & liefert Proviant.',
    desc_en: '+45 storage/cargo per level, secures ransom gold, receives tributes & yields provisions.',
    buildAffinities: { master_builder: 1.65, carpenter: 1.50, shipwright: 1.35, quartermaster: 1.25 },
    prodAffinities: { quartermaster: 1.50, merchant: 1.45, cook: 1.15 }
  },
  {
    id: 'fishery', icon: '', name: 'Fischerhütte & Küsten-Räucherei', name_en: 'Fisherman’s Hut & Smokehouse',
    max: 3, ptsPerLvl: 2, baseCost: 680, buildSecondsPerLvl: 32, upkeepGoldPerLvl: 6,
    outputs: { food: 6 },
    desc_de: 'Deckt den täglichen Nahrungsbedarf deines Hafens (+6 Prov. Proviant/Stufe) und lagert Überschüsse für Schiffe & Handel ein.',
    desc_en: 'Covers your harbor’s daily food upkeep (+6 Prov. Provisions/lvl) and stores surplus for ships & trade.',
    buildAffinities: { master_builder: 1.60, carpenter: 1.55, cook: 1.35 },
    prodAffinities: { cook: 1.60, quartermaster: 1.35, navigator: 1.25 }
  },
  {
    id: 'tavern', icon: '', name: 'Freibeuter-Schenke & Heuerbüro', name_en: 'Buccaneer Tavern & Recruiting',
    max: 3, ptsPerLvl: 2, baseCost: 880, buildSecondsPerLvl: 38, upkeepGoldPerLvl: 6,
    outputs: { recruits: 3, goldIncome: 48 },
    desc_de: 'Lockt kostenlose Rekruten an, hebt Moral auf 100% und bringt Zech-Einnahmen.',
    desc_en: 'Attracts free recruits, restores 100% morale and generates tavern coin.',
    buildAffinities: { master_builder: 1.60, carpenter: 1.45, quartermaster: 1.20 },
    prodAffinities: { cook: 1.40, quartermaster: 1.35, prize_officer: 1.25 }
  },
  {
    id: 'careenage', icon: '', name: 'Kielhol-Dock & Trockenwerft', name_en: 'Careenage & Drydock',
    max: 3, ptsPerLvl: 3, baseCost: 1120, buildSecondsPerLvl: 48, upkeepGoldPerLvl: 10,
    outputs: { canvas: 2 },
    desc_de: 'Kostenlose Flottenreparatur in der Basis, +8% Max-Rumpf/Stufe & fertigt Segeltuch/Tauwerk ().',
    desc_en: 'Free fleet repair at Base, +8% Max Hull/lvl & produces Sailcloth ().',
    buildAffinities: { master_builder: 1.65, shipwright: 1.60, carpenter: 1.55, sailmaker: 1.25 },
    prodAffinities: { shipwright: 1.55, carpenter: 1.45, sailmaker: 1.45 }
  },
  {
    id: 'lumber_camp', icon: '', name: 'Mahagoni-Sägewerk', name_en: 'Mahogany Sawmill',
    max: 3, ptsPerLvl: 2, baseCost: 740, buildSecondsPerLvl: 32, upkeepGoldPerLvl: 7,
    outputs: { timber: 4 },
    desc_de: 'Schlägt Mahagoni- & Schiffsholz () für Rumpfreparaturen auf hoher See und den Export.',
    desc_en: 'Produces Mahogany & Ship Timber () for sea hull repairs and trade.',
    buildAffinities: { master_builder: 1.65, carpenter: 1.60, shipwright: 1.40 },
    prodAffinities: { carpenter: 1.55, master_builder: 1.40, shipwright: 1.35 }
  },
  {
    id: 'rum_distillery', icon: '', name: 'Zuckerrohr-Plantage & Rum-Brennerei', name_en: 'Cane Plantation & Rum Distillery',
    max: 3, ptsPerLvl: 3, baseCost: 1020, buildSecondsPerLvl: 42, upkeepGoldPerLvl: 11,
    outputs: { rum: 4, sugar: 3 },
    desc_de: 'Brennt feinsten Karibik-Rum für die Crew-Moral und erzeugt Rohrzucker für den Export.',
    desc_en: 'Distills Caribbean Rum and harvests Cane Sugar for export.',
    buildAffinities: { master_builder: 1.55, carpenter: 1.40, cook: 1.20 },
    prodAffinities: { cook: 1.55, merchant: 1.35, quartermaster: 1.20 }
  },
  {
    id: 'herb_garden', icon: '', name: 'Kräuter- & Limettenhain', name_en: 'Medicinal Herb & Lime Grove',
    max: 3, ptsPerLvl: 2, baseCost: 840, buildSecondsPerLvl: 32, upkeepGoldPerLvl: 8,
    outputs: { medicine: 3, spices: 2 },
    desc_de: 'Erwirtschaftet Limetten/Heilkräuter gegen Seuchen sowie wertvolle Gewürze.',
    desc_en: 'Produces Limes/Medicinal Herbs against scurvy plus valuable Spices.',
    buildAffinities: { master_builder: 1.50, carpenter: 1.35, surgeon: 1.25 },
    prodAffinities: { surgeon: 1.60, barber: 1.40, cook: 1.35, priest: 1.20 }
  },
  {
    id: 'powder_mill', icon: '', name: 'Geschützgießerei & Waffenwerkstatt', name_en: 'Cannon Foundry & Gunsmith',
    max: 3, ptsPerLvl: 3, baseCost: 1360, buildSecondsPerLvl: 50, upkeepGoldPerLvl: 15,
    outputs: { cannon_6pdr: 1 },
    desc_de: 'Gießt eigene Kanonen (6-Pfünder, ab Stufe 3 auch 12-Pfünder) für deine Flotte oder zum Verkauf!',
    desc_en: 'Casts naval cannons (6-pdr, plus 12-pdr at Lvl 3) for your fleet or export!',
    buildAffinities: { master_builder: 1.65, shipwright: 1.45, carpenter: 1.40, gunner: 1.35 },
    prodAffinities: { gunner: 1.65, sharpshooter: 1.40, master_builder: 1.30, shipwright: 1.25 }
  },
  {
    id: 'tobacco_coffee_estate', icon: '', name: 'Hochland-Kaffee & Tabakgut', name_en: 'Highland Coffee & Tobacco Estate',
    max: 3, ptsPerLvl: 3, baseCost: 1120, buildSecondsPerLvl: 44, upkeepGoldPerLvl: 12,
    outputs: { coffee: 2, tobacco: 2 },
    desc_de: 'Erwirtschaftet edlen Hochland-Kaffee und Havanna-Tabak für lukrative Handelsfahrten.',
    desc_en: 'Produces fine Caribbean Coffee and Tobacco for lucrative trade runs.',
    buildAffinities: { master_builder: 1.55, carpenter: 1.40, merchant: 1.25 },
    prodAffinities: { merchant: 1.60, quartermaster: 1.35, priest: 1.10 }
  },
  {
    id: 'coastal_fort', icon: '', name: 'Küstenbatterie & Sternbastion', name_en: 'Coastal Battery & Star Bastion',
    max: 3, ptsPerLvl: 3, baseCost: 1260, buildSecondsPerLvl: 46, upkeepGoldPerLvl: 9,
    outputs: {},
    desc_de: 'Feuert automatisch schwere Salven auf feindliche Schiffe, Kopfgeldjäger & Seemonster vor deiner Kolonie (+650 Bastions-HP & mehr Reichweite/Schaden pro Stufe)!',
    desc_en: 'Automatically fires heavy salvos at hostile ships, bounty hunters & sea monsters near your colony (+650 Bastion HP & range/damage per level)!',
    buildAffinities: { master_builder: 1.75, gunner: 1.40, carpenter: 1.45, shipwright: 1.30 },
    prodAffinities: { gunner: 1.65, sharpshooter: 1.45, prize_officer: 1.25 }
  }
];

const GHOST_ENCLAVE = {
  id: 'ghost_enclave', x: 22350, y: 1950,
  name: 'Geisterpiraten-Enklave "Nebelwrack"', name_en: 'Ghost Pirate Enclave "Mistwreck"',
  reqMaxReputation: -85
};

const WOLOLO_SHRINE = {
  id: 'wololo_shrine',
  x: 12080,
  y: 4720,
  name: 'Schrein von Wololo (Test-Arsenal)',
  name_en: 'Shrine of Wololo (Test Arsenal)'
};

const MYTH_STORM_BARRIER = [
  { x: 18400, y: 150,  r: 1020, intensity: 1.65, label_de: 'Nordrand-Mahlstrom', label_en: 'North-Edge Maelstrom' },
  { x: 18650, y: 1450, r: 1020, intensity: 1.65, label_de: 'Äußerer Mahlstrom-Wall', label_en: 'Outer Maelstrom Wall' },
  { x: 19250, y: 2700, r: 1020, intensity: 1.70, label_de: 'Heulende Seelenfront', label_en: 'Howling Soul-Front' },
  { x: 20250, y: 3800, r: 1020, intensity: 1.65, label_de: 'Südlicher Nebelorkan', label_en: 'Southern Mist Hurricane' },
  { x: 21550, y: 4550, r: 1020, intensity: 1.65, label_de: 'Klippensturm der Verdammten', label_en: 'Damned Shoal Tempest' },
  { x: 22950, y: 4950, r: 1040, intensity: 1.65, label_de: 'Ostwall des Abgrunds', label_en: 'Eastern Abyssal Squall' },
  { x: 23950, y: 5050, r: 1050, intensity: 1.70, label_de: 'Ostrand-Todesfront', label_en: 'East-Edge Death Squall' },
  { x: 19950, y: 200,  r: 960, intensity: 2.05, label_de: 'Nordklippen-Knochenbrecher', label_en: 'North-Cliff Bonecrusher' },
  { x: 20250, y: 1550, r: 960, intensity: 2.05, label_de: 'Innerer Knochenbrecher-Orkan', label_en: 'Inner Bonecrusher Typhoon' },
  { x: 20950, y: 2750, r: 960, intensity: 2.10, label_de: 'Auge des Grünen Blitzes', label_en: 'Eye of the Green Lightning' },
  { x: 22150, y: 3550, r: 960, intensity: 2.05, label_de: 'Schlund von Davy Jones', label_en: 'Maw of Davy Jones' },
  { x: 23650, y: 3750, r: 1020, intensity: 2.05, label_de: 'Ostschlund der Verdammnis', label_en: 'Eastern Maw of Doom' }
];

const LANDMASSES = [
  { name: 'Yucatán & Mittelamerika', pts: [[0, 8400], [1500, 8500], [2500, 8900], [3360, 9900], [3520, 10900], [2960, 12200], [2840, 13500], [3500, 15000], [3960, 16700], [4700, 18500], [5500, 20300], [5900, 21700], [0, 24000]] },
  { name: 'Neugranada & Südamerika', pts: [[0, 21600], [3900, 21200], [6300, 20600], [8200, 20440], [10500, 20300], [12900, 20760], [14500, 20300], [16700, 21100], [19300, 21440], [22200, 21960], [24000, 22600], [24000, 24000], [0, 24000]] },
  { name: 'Halbinsel Florida', pts: [[3600, 0], [7300, 0], [7560, 1500], [7640, 2700], [7040, 3840], [6240, 4040], [5560, 3500], [5100, 2360], [4300, 1200]] },
  { name: 'Kuba', pts: [[6100, 6440], [7100, 5960], [8500, 5920], [9900, 6240], [11300, 6720], [12560, 7360], [12240, 8160], [11040, 8240], [9760, 7700], [8400, 7520], [6960, 7360], [6240, 6960]] },
  { name: 'Jamaika', pts: [[9300, 10700], [9960, 10400], [10960, 10440], [11440, 10900], [11160, 11360], [10200, 11440], [9440, 11240]] },
  { name: 'Hispaniola', pts: [[13700, 8100], [14700, 7720], [15960, 7680], [16960, 8160], [17240, 8840], [16300, 9360], [15240, 9480], [14240, 9240], [13720, 8760]] },
  { name: 'Tortuga', pts: [[14320, 6560], [14900, 6340], [15520, 6440], [15640, 6880], [15040, 7060], [14400, 6960]] },
  { name: 'Bahamas (Nassau)', pts: [[10700, 3100], [11500, 2760], [12360, 2900], [12680, 3520], [12240, 4020], [11360, 4060], [10760, 3700]] },
  { name: 'Eleuthera & Abaco (Nord-Bahamas)', pts: [[13200, 2100], [13950, 1950], [14400, 2400], [14100, 2950], [13350, 2750]] },
  { name: 'Inagua & Turks-Inseln', pts: [[15200, 4600], [15850, 4450], [16250, 4850], [15950, 5300], [15300, 5150]] },
  { name: 'Cayman-Inseln', pts: [[7400, 9600], [7950, 9450], [8250, 9850], [7850, 10150], [7350, 9950]] },
  { name: 'Puerto Rico', pts: [[18200, 8680], [19040, 8460], [19760, 8560], [19960, 9040], [19560, 9440], [18640, 9420], [18160, 9120]] },
  { name: 'St. Kitts & Antigua', pts: [[20900, 9900], [21500, 9680], [21960, 10100], [21840, 10900], [21300, 11120], [20800, 10700]] },
  { name: 'Guadeloupe & Dominica', pts: [[21200, 11600], [21800, 11450], [22150, 11900], [21950, 12450], [21350, 12350]] },
  { name: 'Martinique & St. Lucia', pts: [[21100, 13040], [21760, 12880], [22240, 13360], [22120, 14240], [21560, 14520], [21000, 14080]] },
  { name: 'Barbados', pts: [[21600, 16480], [22300, 16260], [22840, 16640], [22700, 17360], [22040, 17520], [21520, 17120]] },
  { name: 'Trinidad & Tobago', pts: [[20400, 19200], [21300, 18950], [21850, 19450], [21600, 20250], [20650, 20150]] },
  { name: 'Margarita-Insel', pts: [[17600, 19100], [18350, 18900], [18750, 19350], [18400, 19750], [17700, 19600]] },
  { name: 'Curaçao & Bonaire', pts: [[13300, 18080], [14040, 17860], [14720, 18100], [14760, 18720], [14100, 18960], [13320, 18700]] },
  { name: 'Providencia & San Andrés', pts: [[5600, 15200], [6150, 15000], [6450, 15450], [6100, 15900], [5550, 15700]] },
  { name: 'Nieuw Zeelandia', pts: [[11200, 14200], [11950, 13950], [12480, 14320], [12320, 14920], [11550, 15020], [11080, 14650]] },
  { name: 'Oranje-Riff & Sint Eustatius Süd', pts: [[14850, 13150], [15450, 12980], [15850, 13350], [15650, 13820], [14980, 13780]] },
  { name: 'Sankt-Thomas-Bank', pts: [[17400, 11850], [18080, 11650], [18520, 12050], [18320, 12580], [17550, 12520]] },
  { name: 'Christiansø & Nordisches Riff', pts: [[16750, 15450], [17480, 15220], [17920, 15650], [17680, 16220], [16920, 16150]] },
  { name: 'Schatten-Mangroven von Damballah', pts: [[9150, 15450], [9750, 15280], [10080, 15680], [9820, 16120], [9220, 16020]] },
  { name: 'Nebelwrack-Felsen', isGhostIsle: true, pts: [[22150, 1350], [22750, 1300], [23000, 1750], [22650, 2050], [22050, 1850]] }
];

const DM_ARENA_ISLANDS = [
  { name: 'Zentral-Bastion (Safe-Zone)', pts: [[2180, 2050], [2550, 1980], [2680, 2240], [2480, 2440], [2160, 2360]] },
  { name: 'Nordwest-Atoll', pts: [[780, 820], [1180, 740], [1340, 1080], [980, 1260], [720, 1050]] },
  { name: 'Scharfschützen-Klippe', pts: [[3420, 780], [3880, 720], [4040, 1120], [3620, 1280], [3360, 1040]] },
  { name: 'Knochenriff-Insel', pts: [[1380, 1820], [1680, 1740], [1760, 2040], [1480, 2140]] },
  { name: 'Pulver-Eiland', pts: [[3080, 1780], [3420, 1720], [3520, 2060], [3160, 2160]] },
  { name: 'Südwest-Lagune', pts: [[820, 3420], [1280, 3300], [1460, 3720], [1020, 3920], [740, 3680]] },
  { name: 'Korsaren-Felsen', pts: [[2150, 3380], [2580, 3320], [2680, 3660], [2240, 3760]] },
  { name: 'Südost-Archipel', pts: [[3480, 3360], [3980, 3280], [4120, 3740], [3640, 3940], [3380, 3650]] },
  { name: 'Nord-Sandbank', pts: [[2180, 680], [2560, 640], [2640, 880], [2240, 920]] }
];

const DM_ARENA_REEFS = [
  { id: 'dm_r1', x: 1750, y: 1280, rx: 145, ry: 65, angle: 0.4 },
  { id: 'dm_r2', x: 2950, y: 1320, rx: 155, ry: 68, angle: -0.35 },
  { id: 'dm_r3', x: 1120, y: 2560, rx: 160, ry: 70, angle: 0.25 },
  { id: 'dm_r4', x: 3680, y: 2580, rx: 165, ry: 72, angle: -0.45 },
  { id: 'dm_r5', x: 1820, y: 3020, rx: 140, ry: 62, angle: -0.2 },
  { id: 'dm_r6', x: 2980, y: 2960, rx: 150, ry: 66, angle: 0.52 }
];

const PORTS = [
  { id: 'nassau', name: 'Nassau', faction: 'pirates', x: 11600, y: 4300, crewCost: 4, hasLighthouse: true, productionBuildings: ['rum_distillery', 'sawmill', 'ropewalk'], exports: ['rum', 'timber', 'canvas'], imports: ['silk', 'silver', 'coffee'], fortHp: 3200, maxFortHp: 3200, fortDmg: 50, fortCooldown: 0 },
  { id: 'tortuga', name: 'Tortuga', faction: 'pirates', x: 14900, y: 6100, crewCost: 4, hasLighthouse: false, productionBuildings: ['rum_distillery', 'victualling_yard', 'ropewalk'], exports: ['rum', 'food', 'canvas'], imports: ['spices', 'sugar', 'silk'], fortHp: 3400, maxFortHp: 3400, fortDmg: 52, fortCooldown: 0 },
  { id: 'providencia', name: 'Old Providence', faction: 'pirates', x: 6550, y: 15450, crewCost: 4, hasLighthouse: false, productionBuildings: ['rum_distillery', 'sawmill', 'apothecary_grove'], exports: ['rum', 'timber', 'medicine'], imports: ['silver', 'silk', 'tobacco'], fortHp: 2650, maxFortHp: 2650, fortDmg: 46, fortCooldown: 0 },
  { id: 'inagua', name: 'Great Inagua', faction: 'pirates', x: 15100, y: 4950, crewCost: 4, hasLighthouse: false, productionBuildings: ['victualling_yard', 'sawmill'], exports: ['food', 'canvas', 'timber'], imports: ['rum', 'silver', 'silk'], fortHp: 2500, maxFortHp: 2500, fortDmg: 45, fortCooldown: 0 },
  { id: 'havanna', name: 'Havanna', faction: 'spain', x: 7700, y: 5600, crewCost: 6, hasLighthouse: true, productionBuildings: ['tobacco_hacienda', 'sugar_mill', 'victualling_yard', 'cannon_foundry'], exports: ['tobacco', 'sugar', 'food', 'cannon_12pdr'], imports: ['spices', 'silk', 'canvas'], fortHp: 8200, maxFortHp: 8200, fortDmg: 76, fortCooldown: 0 },
  { id: 'santiago', name: 'Santiago de Cuba', faction: 'spain', x: 11500, y: 8600, crewCost: 5, hasLighthouse: false, productionBuildings: ['sugar_mill', 'tobacco_hacienda', 'apothecary_grove'], exports: ['sugar', 'tobacco', 'medicine'], imports: ['silver', 'silk', 'timber'], fortHp: 5100, maxFortHp: 5100, fortDmg: 60, fortCooldown: 0 },
  { id: 'trinidad_cuba', name: 'Trinidad (WIC-Kontor)', faction: 'netherlands', x: 9200, y: 7950, crewCost: 5, hasLighthouse: false, productionBuildings: ['sugar_mill', 'tobacco_hacienda', 'ropewalk'], exports: ['sugar', 'tobacco', 'canvas'], imports: ['rum', 'silk', 'indigo'], fortHp: 4200, maxFortHp: 4200, fortDmg: 55, fortCooldown: 0 },
  { id: 'staugustine', name: 'San Agustín (Florida)', faction: 'spain', x: 7750, y: 2600, crewCost: 5, hasLighthouse: false, productionBuildings: ['sawmill', 'victualling_yard', 'cotton_gin'], exports: ['timber', 'food', 'cotton'], imports: ['sugar', 'rum', 'silk'], fortHp: 4800, maxFortHp: 4800, fortDmg: 58, fortCooldown: 0 },
  { id: 'campeche', name: 'Campeche', faction: 'spain', x: 3900, y: 11000, crewCost: 5, hasLighthouse: false, productionBuildings: ['sawmill', 'indigo_dyeworks', 'apothecary_grove'], exports: ['timber', 'indigo', 'medicine'], imports: ['rum', 'silk', 'cotton'], fortHp: 5400, maxFortHp: 5400, fortDmg: 62, fortCooldown: 0 },
  { id: 'portobelo', name: 'Portobelo (Panama)', faction: 'spain', x: 5850, y: 19800, crewCost: 6, hasLighthouse: true, productionBuildings: ['silver_smeltery', 'cocoa_plantation', 'coffee_estate'], exports: ['silver', 'spices', 'coffee'], imports: ['rum', 'silk', 'timber'], fortHp: 7800, maxFortHp: 7800, fortDmg: 74, fortCooldown: 0 },
  { id: 'cartagena', name: 'Cartagena', faction: 'spain', x: 7600, y: 20100, crewCost: 6, hasLighthouse: true, productionBuildings: ['silver_smeltery', 'coffee_estate', 'cocoa_plantation', 'cannon_foundry'], exports: ['silver', 'coffee', 'spices', 'cannon_18pdr'], imports: ['silk', 'tobacco', 'canvas'], fortHp: 8800, maxFortHp: 8800, fortDmg: 80, fortCooldown: 0 },
  { id: 'maracaibo', name: 'Maracaibo', faction: 'france', x: 13900, y: 19400, crewCost: 5, hasLighthouse: false, productionBuildings: ['coffee_estate', 'cocoa_plantation', 'victualling_yard'], exports: ['coffee', 'spices', 'food'], imports: ['rum', 'silk', 'indigo'], fortHp: 4900, maxFortHp: 4900, fortDmg: 58, fortCooldown: 0 },
  { id: 'sanjuan', name: 'San Juan (Westindien)', faction: 'denmark', x: 19100, y: 8250, crewCost: 5, hasLighthouse: true, productionBuildings: ['sugar_mill', 'rum_distillery', 'sawmill'], exports: ['sugar', 'rum', 'timber'], imports: ['silver', 'canvas', 'silk'], fortHp: 6400, maxFortHp: 6400, fortDmg: 68, fortCooldown: 0 },
  { id: 'santodomingo', name: 'Santo Domingo', faction: 'spain', x: 16200, y: 9650, crewCost: 5, hasLighthouse: true, productionBuildings: ['sugar_mill', 'tobacco_hacienda', 'indigo_dyeworks'], exports: ['sugar', 'tobacco', 'indigo'], imports: ['silk', 'silver', 'canvas'], fortHp: 6600, maxFortHp: 6600, fortDmg: 68, fortCooldown: 0 },
  { id: 'portroyal', name: 'Port Royal (Kingston)', faction: 'england', x: 10300, y: 11700, crewCost: 6, hasLighthouse: true, productionBuildings: ['rum_distillery', 'ropewalk', 'sugar_mill', 'cannon_foundry'], exports: ['rum', 'canvas', 'cannon_18pdr'], imports: ['silk', 'silver', 'tobacco'], fortHp: 8000, maxFortHp: 8000, fortDmg: 75, fortCooldown: 0 },
  { id: 'cayman', name: 'Grand Cayman', faction: 'england', x: 8350, y: 9800, crewCost: 5, hasLighthouse: false, productionBuildings: ['victualling_yard', 'sawmill'], exports: ['food', 'timber', 'medicine'], imports: ['rum', 'silk', 'sugar'], fortHp: 3500, maxFortHp: 3500, fortDmg: 50, fortCooldown: 0 },
  { id: 'eleuthera', name: 'Governor’s Harbour', faction: 'england', x: 14550, y: 2500, crewCost: 5, hasLighthouse: false, productionBuildings: ['cotton_gin', 'sawmill', 'victualling_yard'], exports: ['cotton', 'timber', 'food'], imports: ['rum', 'silk', 'coffee'], fortHp: 3700, maxFortHp: 3700, fortDmg: 52, fortCooldown: 0 },
  { id: 'stkitts', name: 'St. Kitts', faction: 'england', x: 20500, y: 10400, crewCost: 5, hasLighthouse: false, productionBuildings: ['sugar_mill', 'cotton_gin', 'indigo_dyeworks'], exports: ['sugar', 'cotton', 'indigo'], imports: ['rum', 'silk', 'timber'], fortHp: 4600, maxFortHp: 4600, fortDmg: 58, fortCooldown: 0 },
  { id: 'antigua', name: 'English Harbour (Antigua)', faction: 'england', x: 22150, y: 10500, crewCost: 6, hasLighthouse: true, productionBuildings: ['ropewalk', 'rum_distillery', 'sawmill', 'cannon_foundry'], exports: ['canvas', 'rum', 'cannon_32pdr'], imports: ['silk', 'tobacco', 'silver'], fortHp: 7500, maxFortHp: 7500, fortDmg: 74, fortCooldown: 0 },
  { id: 'bridgetown', name: 'Bridgetown (Barbados)', faction: 'england', x: 21200, y: 16900, crewCost: 5, hasLighthouse: true, productionBuildings: ['sugar_mill', 'rum_distillery', 'apothecary_grove', 'victualling_yard'], exports: ['sugar', 'rum', 'medicine', 'food'], imports: ['silk', 'silver', 'tobacco'], fortHp: 6400, maxFortHp: 6400, fortDmg: 68, fortCooldown: 0 },
  { id: 'portauprince', name: 'Port-au-Prince', faction: 'france', x: 13500, y: 8600, crewCost: 5, hasLighthouse: true, productionBuildings: ['indigo_dyeworks', 'sugar_mill', 'victualling_yard', 'cannon_foundry'], exports: ['indigo', 'sugar', 'food', 'cannon_12pdr'], imports: ['silk', 'tobacco', 'silver'], fortHp: 6500, maxFortHp: 6500, fortDmg: 68, fortCooldown: 0 },
  { id: 'leogane', name: 'Léogâne', faction: 'france', x: 14500, y: 9600, crewCost: 5, hasLighthouse: false, productionBuildings: ['coffee_estate', 'sugar_mill'], exports: ['coffee', 'sugar'], imports: ['silk', 'timber', 'rum'], fortHp: 4300, maxFortHp: 4300, fortDmg: 55, fortCooldown: 0 },
  { id: 'guadeloupe', name: 'Basse-Terre (Guadeloupe)', faction: 'france', x: 20950, y: 12000, crewCost: 5, hasLighthouse: false, productionBuildings: ['sugar_mill', 'coffee_estate', 'indigo_dyeworks'], exports: ['sugar', 'coffee', 'indigo'], imports: ['silk', 'canvas', 'silver'], fortHp: 5200, maxFortHp: 5200, fortDmg: 60, fortCooldown: 0 },
  { id: 'martinique', name: 'Fort-de-France', faction: 'france', x: 20700, y: 13600, crewCost: 6, hasLighthouse: true, productionBuildings: ['coffee_estate', 'apothecary_grove', 'cocoa_plantation', 'cannon_foundry'], exports: ['coffee', 'medicine', 'spices', 'cannon_18pdr'], imports: ['silk', 'silver', 'timber'], fortHp: 7200, maxFortHp: 7200, fortDmg: 72, fortCooldown: 0 },
  { id: 'stlucia', name: 'Castries (St. Lucia)', faction: 'france', x: 20850, y: 14650, crewCost: 5, hasLighthouse: false, productionBuildings: ['sawmill', 'cocoa_plantation', 'victualling_yard'], exports: ['timber', 'spices', 'food'], imports: ['silk', 'canvas', 'silver'], fortHp: 4200, maxFortHp: 4200, fortDmg: 54, fortCooldown: 0 },
  { id: 'willemstad', name: 'Willemstad (Curaçao)', faction: 'netherlands', x: 14050, y: 17750, crewCost: 5, hasLighthouse: true, productionBuildings: ['cocoa_plantation', 'ropewalk', 'tobacco_hacienda', 'cannon_foundry'], exports: ['spices', 'canvas', 'silk', 'cannon_18pdr'], imports: ['sugar', 'silver', 'coffee'], fortHp: 7400, maxFortHp: 7400, fortDmg: 72, fortCooldown: 0 },
  { id: 'nieuw_middelburg', name: 'Nieuw Middelburg', faction: 'netherlands', x: 11850, y: 13850, crewCost: 5, hasLighthouse: true, productionBuildings: ['ropewalk', 'indigo_dyeworks', 'cannon_foundry'], exports: ['canvas', 'indigo', 'cannon_12pdr'], imports: ['silk', 'silver', 'rum'], fortHp: 5600, maxFortHp: 5600, fortDmg: 64, fortCooldown: 0 },
  { id: 'oranjestad_reef', name: 'Fort Oranje (Zentral-Atoll)', faction: 'netherlands', x: 15350, y: 12880, crewCost: 5, hasLighthouse: false, productionBuildings: ['cotton_gin', 'ropewalk', 'cocoa_plantation'], exports: ['cotton', 'canvas', 'spices'], imports: ['silk', 'timber', 'sugar'], fortHp: 4800, maxFortHp: 4800, fortDmg: 58, fortCooldown: 0 },
  { id: 'charlotte_amalie', name: 'Charlotte Amalie (St. Thomas)', faction: 'denmark', x: 17950, y: 11550, crewCost: 5, hasLighthouse: true, productionBuildings: ['rum_distillery', 'sawmill', 'sugar_mill', 'cannon_foundry'], exports: ['rum', 'timber', 'cannon_18pdr'], imports: ['silk', 'spices', 'silver'], fortHp: 6600, maxFortHp: 6600, fortDmg: 68, fortCooldown: 0 },
  { id: 'christiansvaern', name: 'Christiansværn (Nordisches Riff)', faction: 'denmark', x: 17350, y: 15120, crewCost: 5, hasLighthouse: true, productionBuildings: ['sawmill', 'victualling_yard', 'ropewalk', 'cannon_foundry'], exports: ['timber', 'food', 'canvas', 'cannon_32pdr'], imports: ['silk', 'coffee', 'indigo'], fortHp: 7300, maxFortHp: 7300, fortDmg: 72, fortCooldown: 0 }
];

PORTS.forEach(p => { p.defaultFaction = p.faction; });

const CORAL_REEFS = [
  { id: 'reef_1', x: 11200, y: 4950, rx: 175, ry: 76, angle: 0.35 },
  { id: 'reef_2', x: 13550, y: 5550, rx: 205, ry: 86, angle: -0.42 },
  { id: 'reef_3', x: 6550, y: 4650, rx: 215, ry: 88, angle: 0.22 },
  { id: 'reef_4', x: 8900, y: 5250, rx: 185, ry: 72, angle: -0.18 },
  { id: 'reef_5', x: 12950, y: 7650, rx: 190, ry: 76, angle: 0.65 },
  { id: 'reef_6', x: 9650, y: 9650, rx: 210, ry: 85, angle: -0.55 },
  { id: 'reef_7', x: 11850, y: 11250, rx: 180, ry: 78, angle: 0.40 },
  { id: 'reef_8', x: 15600, y: 6950, rx: 165, ry: 68, angle: 0.15 },
  { id: 'reef_9', x: 17650, y: 8650, rx: 195, ry: 80, angle: -0.35 },
  { id: 'reef_10', x: 20250, y: 9450, rx: 190, ry: 76, angle: 0.52 },
  { id: 'reef_11', x: 20450, y: 12750, rx: 180, ry: 78, angle: -0.60 },
  { id: 'reef_12', x: 21150, y: 15650, rx: 200, ry: 82, angle: 0.28 },
  { id: 'reef_13', x: 19250, y: 18450, rx: 215, ry: 88, angle: -0.25 },
  { id: 'reef_14', x: 15350, y: 18350, rx: 190, ry: 78, angle: 0.45 },
  { id: 'reef_15', x: 11500, y: 19250, rx: 220, ry: 86, angle: -0.15 },
  { id: 'reef_16', x: 6850, y: 18950, rx: 180, ry: 74, angle: 0.38 },
  { id: 'reef_17', x: 4650, y: 13850, rx: 210, ry: 84, angle: -0.48 },
  { id: 'reef_18', x: 21250, y: 2450, rx: 180, ry: 76, angle: 0.62 }
];

const FISHING_VILLAGES = [
  { id: 'fv_abaco', name: 'Fischerdorf Abaco-Bucht', x: 13100, y: 2450, crewAvail: 4, maxCrewAvail: 6, crewCost: 3, foodStock: 14, foodPrice: 7, raidCooldown: 0 },
  { id: 'fv_cat_island', name: 'Fischerdorf Cat Island', x: 10550, y: 3450, crewAvail: 4, maxCrewAvail: 6, crewCost: 3, foodStock: 12, foodPrice: 7, raidCooldown: 0 },
  { id: 'fv_fl_keys', name: 'Muschelfischer der Keys', x: 6050, y: 4180, crewAvail: 5, maxCrewAvail: 6, crewCost: 3, foodStock: 15, foodPrice: 8, raidCooldown: 0 },
  { id: 'fv_pines', name: 'Langustendorf Isla de Pinos', x: 6000, y: 6750, crewAvail: 5, maxCrewAvail: 6, crewCost: 3, foodStock: 16, foodPrice: 7, raidCooldown: 0 },
  { id: 'fv_negril', name: 'Fischerhütten von Negril', x: 9150, y: 11050, crewAvail: 4, maxCrewAvail: 6, crewCost: 3, foodStock: 14, foodPrice: 7, raidCooldown: 0 },
  { id: 'fv_samana', name: 'Perlenfischer von Samaná', x: 17150, y: 8050, crewAvail: 4, maxCrewAvail: 6, crewCost: 3, foodStock: 12, foodPrice: 8, raidCooldown: 0 },
  { id: 'fv_cozumel', name: 'Küstendorf Cozumel', x: 3550, y: 9700, crewAvail: 5, maxCrewAvail: 6, crewCost: 3, foodStock: 18, foodPrice: 7, raidCooldown: 0 },
  { id: 'fv_bonaire', name: 'Salzfischer von Bonaire', x: 14900, y: 18450, crewAvail: 4, maxCrewAvail: 6, crewCost: 3, foodStock: 13, foodPrice: 8, raidCooldown: 0 },
  { id: 'fv_tobago', name: 'Bucht von Tobago', x: 21950, y: 19200, crewAvail: 4, maxCrewAvail: 6, crewCost: 3, foodStock: 15, foodPrice: 7, raidCooldown: 0 },
  { id: 'fv_dominica', name: 'Krabbenfischer von Dominica', x: 22300, y: 12200, crewAvail: 4, maxCrewAvail: 6, crewCost: 3, foodStock: 14, foodPrice: 7, raidCooldown: 0 },
  { id: 'fv_voodoo_bayou', isVoodooVillage: true, name: 'Pfahlbaudorf Bois-Caïman (Nebelmoor)', name_en: 'Stilt Village of Bois-Caïman', x: 9550, y: 15180, crewAvail: 5, maxCrewAvail: 6, crewCost: 3, foodStock: 16, foodPrice: 7, raidCooldown: 0 }
];

const EXPLORATION_SITES = [
  // --- 30 EINZIGARTIGE TAVERNEN-SCHATZORTE (1-zu-1 für alle 30 Häfen, Risiko 1–4) ---
  { id: 'site_florida', name: 'Schiffbruch-Bucht von Florida', name_en: 'Florida Shipwreck Cove', x: 6337, y: 3946, mapBought: false, discovered: false, looted: false, riskLevel: 1, campaign: 'shipwreck', landmark1: 'twin_palms', landmark2: 'skull_arch', gold: 1250, goodId: 'silver', goodAmt: 10, desc: 'Ein auf messerscharfen Korallen aufgelaufenes Schatzschiff der Silberflotte von 1714.' },
  { id: 'site_yucatan', name: 'Versunkener Maya-Tempel von Tulum', name_en: 'Sunken Maya Temple of Tulum', x: 2911, y: 12466, mapBought: false, discovered: false, looted: false, riskLevel: 4, campaign: 'maya', landmark1: 'obsidian_monolith', landmark2: 'waterfall_cave', gold: 2950, goodId: 'silver', goodAmt: 18, desc: 'Überwucherte Stufenpyramiden voller Opferfallen im tiefen Dschungel.' },
  { id: 'site_cuba', name: 'Schmugglerhöhle der Isla de la Juventud', name_en: 'Isle of Youth Smuggler Cave', x: 6987, y: 7292, mapBought: false, discovered: false, looted: false, riskLevel: 2, campaign: 'corsair', landmark1: 'cannon_wreck', landmark2: 'bat_cenote', gold: 1680, goodId: 'tobacco', goodAmt: 15, desc: 'Versteckte Kalksteinhöhle mit alten Pulverfallen am Eingang.' },
  { id: 'site_hispaniola', name: 'Verlassene Geister-Plantage von Samaná', name_en: 'Abandoned Ghost Plantation of Samaná', x: 16943, y: 9008, mapBought: false, discovered: false, looted: false, riskLevel: 2, campaign: 'catacombs', landmark1: 'twin_palms', landmark2: 'bat_cenote', gold: 1590, goodId: 'medicine', goodAmt: 16, desc: 'Überwucherte Gewölbekeller voller Heilkräuter und eingemauerter Dublonen.' },
  { id: 'site_curacao', name: 'Totenkopf-Lagune vor Curaçao', name_en: 'Skull Lagoon off Curaçao', x: 13465, y: 18691, mapBought: false, discovered: false, looted: false, riskLevel: 3, campaign: 'corsair', landmark1: 'cannon_wreck', landmark2: 'skull_arch', gold: 2280, goodId: 'silver', goodAmt: 14, desc: 'Verborgenes Korsarenversteck hinter messerscharfen Riffen.' },
  { id: 'site_darien', name: 'Verlorene Konquistadoren-Mine von Darién', name_en: 'Lost Conquistador Mine of Darién', x: 5019, y: 19139, mapBought: false, discovered: false, looted: false, riskLevel: 4, campaign: 'goldmine', landmark1: 'obsidian_monolith', landmark2: 'skull_arch', gold: 3250, goodId: 'silver', goodAmt: 20, desc: 'Einsturzgefährdete spanische Goldmine tief im Dschungel Panamas.' },
  { id: 'site_mosquito', name: 'Totensümpfe der Moskitoküste', name_en: 'Dead Marshes of the Mosquito Coast', x: 3781, y: 16195, mapBought: false, discovered: false, looted: false, riskLevel: 3, campaign: 'maya', landmark1: 'twin_palms', landmark2: 'waterfall_cave', gold: 2150, goodId: 'spices', goodAmt: 16, desc: 'Fieberverseuchtes Mangroven-Labyrinth mit einem Altar der Alten.' },
  { id: 'site_trin', name: 'Goldschlucht des Orinoco-Deltas', name_en: 'Orinoco Delta Gold Gorge', x: 19685, y: 21564, mapBought: false, discovered: false, looted: false, riskLevel: 4, campaign: 'goldmine', landmark1: 'obsidian_monolith', landmark2: 'bat_cenote', gold: 3480, goodId: 'silk', goodAmt: 20, desc: 'Ein sagenhafter Konquistadorenschatz am südlichen Rand der Karibik.' },
  { id: 'site_puertorico', name: 'Inquisitions-Katakomben von Ponce', name_en: 'Inquisition Catacombs of Ponce', x: 18859, y: 9416, mapBought: false, discovered: false, looted: false, riskLevel: 3, campaign: 'catacombs', landmark1: 'cannon_wreck', landmark2: 'waterfall_cave', gold: 2180, goodId: 'indigo', goodAmt: 15, desc: 'Unterirdische Bastionskrypten mit vermauerten Schatzkammern.' },
  { id: 'site_jamaica', name: 'Blutbucht von Montego', name_en: 'Montego Blood Cove', x: 9542, y: 10587, mapBought: false, discovered: false, looted: false, riskLevel: 1, campaign: 'corsair', landmark1: 'cannon_wreck', landmark2: 'skull_arch', gold: 1320, goodId: 'rum', goodAmt: 18, desc: 'Altes Freibeuterlager an der zerklüfteten Nordküste Jamaikas.' },
  { id: 'site_antigua', name: 'Korallenwrack der Royal Sovereign', name_en: 'Coral Wreck of the Royal Sovereign', x: 21771, y: 10839, mapBought: false, discovered: false, looted: false, riskLevel: 3, campaign: 'shipwreck', landmark1: 'twin_palms', landmark2: 'waterfall_cave', gold: 2340, goodId: 'silver', goodAmt: 15, desc: 'Das halb gesunkene Flaggschiff eines abgesetzten Gouverneurs.' },
  { id: 'site_keywest', name: 'Teufelsriff der Marquesas Keys', name_en: 'Devil’s Reef of the Marquesas Keys', x: 5684, y: 3503, mapBought: false, discovered: false, looted: false, riskLevel: 2, campaign: 'shipwreck', landmark1: 'cannon_wreck', landmark2: 'bat_cenote', gold: 1740, goodId: 'indigo', goodAmt: 14, desc: 'Tückische Gezeitensandbänke voller aufgerissener Galeonenrümpfe.' },
  { id: 'site_trinidad_isle', name: 'Schwarzer Pechsee von La Brea (Trinidad)', name_en: 'Pitch Lake of La Brea (Trinidad)', x: 20730, y: 20026, mapBought: false, discovered: false, looted: false, riskLevel: 3, campaign: 'goldmine', landmark1: 'obsidian_monolith', landmark2: 'skull_arch', gold: 2420, goodId: 'silver', goodAmt: 16, desc: 'Versunkene Kron-Truhen am Rand des kochenden Naturasphaltsees.' },
  { id: 'site_margarita', name: 'Kron-Perlengewölbe der Isla Margarita', name_en: 'Royal Pearl Vault of Isla Margarita', x: 18433, y: 19654, mapBought: false, discovered: false, looted: false, riskLevel: 4, campaign: 'catacombs', landmark1: 'twin_palms', landmark2: 'bat_cenote', gold: 3120, goodId: 'silk', goodAmt: 18, desc: 'Ein schwer gesichertes Perlen- und Silberdepot der spanischen Krone.' },
  { id: 'site_andros_blue', name: 'Gezeitengrotte von Andros', name_en: 'Andros Tidal Grotto', x: 11095, y: 3850, mapBought: false, discovered: false, looted: false, riskLevel: 2, campaign: 'shipwreck', landmark1: 'twin_palms', landmark2: 'bat_cenote', gold: 1650, goodId: 'silver', goodAmt: 12, desc: 'Unterspülte Kalksteinhöhle mit dem Tresor einer gekenterten Brigg.' },
  { id: 'site_eleuthera_reef', name: 'Sturmklippen des Glass Window (Eleuthera)', name_en: 'Glass Window Storm Bluffs (Eleuthera)', x: 13428, y: 2093, mapBought: false, discovered: false, looted: false, riskLevel: 2, campaign: 'shipwreck', landmark1: 'cannon_wreck', landmark2: 'skull_arch', gold: 1720, goodId: 'cotton', goodAmt: 16, desc: 'Zerschellter Ostindienfahrer unter einer natürlichen Felsbrücke.' },
  { id: 'site_caicos_shoal', name: 'Silberbank von Caicos', name_en: 'Caicos Silver Shoal', x: 15646, y: 4540, mapBought: false, discovered: false, looted: false, riskLevel: 2, campaign: 'shipwreck', landmark1: 'twin_palms', landmark2: 'skull_arch', gold: 1790, goodId: 'silver', goodAmt: 13, desc: 'Flache Korallenbank, auf der ein Konvoi seine Kriegskasse verlor.' },
  { id: 'site_matanzas_cave', name: 'Tropfstein-Katakomben von Matanzas', name_en: 'Matanzas Dripstone Catacombs', x: 8549, y: 5982, mapBought: false, discovered: false, looted: false, riskLevel: 2, campaign: 'catacombs', landmark1: 'cannon_wreck', landmark2: 'bat_cenote', gold: 1820, goodId: 'tobacco', goodAmt: 16, desc: 'Tief verzweigtes Höhlensystem an Kubas Nordküste.' },
  { id: 'site_sierra_maestra', name: 'Königsstollen der Sierra Maestra', name_en: 'Royal Shaft of Sierra Maestra', x: 11750, y: 8169, mapBought: false, discovered: false, looted: false, riskLevel: 3, campaign: 'goldmine', landmark1: 'obsidian_monolith', landmark2: 'waterfall_cave', gold: 2380, goodId: 'silver', goodAmt: 15, desc: 'Aufgegebener Kupfer- und Silberstollen hoch über den Klippen Kubas.' },
  { id: 'site_tortuga_skull', name: 'Henkersgrotte der Flibustier (Tortuga)', name_en: 'Hangman’s Grotto of Tortuga', x: 15156, y: 6355, mapBought: false, discovered: false, looted: false, riskLevel: 2, campaign: 'corsair', landmark1: 'cannon_wreck', landmark2: 'skull_arch', gold: 1760, goodId: 'rum', goodAmt: 18, desc: 'Mit Selbstschüssen gesichertes Beutelager der ersten Bukaniere.' },
  { id: 'site_tiburon_crypt', name: 'Versunkene Krypta von Kap Tiburon', name_en: 'Sunken Crypt of Cape Tiburon', x: 13902, y: 8891, mapBought: false, discovered: false, looted: false, riskLevel: 3, campaign: 'catacombs', landmark1: 'obsidian_monolith', landmark2: 'bat_cenote', gold: 2240, goodId: 'indigo', goodAmt: 15, desc: 'Alte Ordensfestung, deren Kellergewölbe nie geplündert wurden.' },
  { id: 'site_blue_mountains', name: 'Nebelschlucht der Blue Mountains', name_en: 'Mist Gorge of the Blue Mountains', x: 10742, y: 11344, mapBought: false, discovered: false, looted: false, riskLevel: 3, campaign: 'goldmine', landmark1: 'twin_palms', landmark2: 'waterfall_cave', gold: 2290, goodId: 'coffee', goodAmt: 18, desc: 'Steile Dschungelschlucht Jamaikas mit verstecktem Spaniergold.' },
  { id: 'site_cayman_grotto', name: 'Schwarze Korallengrotte von Cayman', name_en: 'Black Coral Grotto of Cayman', x: 7732, y: 10045, mapBought: false, discovered: false, looted: false, riskLevel: 1, campaign: 'corsair', landmark1: 'twin_palms', landmark2: 'bat_cenote', gold: 1380, goodId: 'medicine', goodAmt: 15, desc: 'Nur bei Ebbe zugängliche Schmugglergrotte.' },
  { id: 'site_campeche_maya', name: 'Jaguartempel der Laguna de Términos', name_en: 'Jaguar Temple of Laguna de Términos', x: 1635, y: 8566, mapBought: false, discovered: false, looted: false, riskLevel: 4, campaign: 'maya', landmark1: 'obsidian_monolith', landmark2: 'skull_arch', gold: 3080, goodId: 'indigo', goodAmt: 18, desc: 'Uraltes Maya-Heiligtum hinter dichten Mangrovensümpfen.' },
  { id: 'site_roatan_cove', name: 'Felsenfestung der Roatán-Korsaren', name_en: 'Roatán Corsair Crag', x: 3030, y: 13891, mapBought: false, discovered: false, looted: false, riskLevel: 3, campaign: 'corsair', landmark1: 'cannon_wreck', landmark2: 'waterfall_cave', gold: 2320, goodId: 'spices', goodAmt: 16, desc: 'Verlassenes Bollwerk berüchtigter Golf-Freibeuter.' },
  { id: 'site_providencia_pk', name: 'Morgan’s Teufelsfelsen (San Andrés)', name_en: 'Morgan’s Devil Peak (San Andrés)', x: 5774, y: 15747, mapBought: false, discovered: false, looted: false, riskLevel: 3, campaign: 'corsair', landmark1: 'twin_palms', landmark2: 'skull_arch', gold: 2450, goodId: 'silver', goodAmt: 15, desc: 'Ein nach Panama-Beutezügen versiegeltes Felsendepot.' },
  { id: 'site_santa_marta', name: 'Smaragdschlucht der Sierra Nevada', name_en: 'Emerald Gorge of Sierra Nevada', x: 9450, y: 20367, mapBought: false, discovered: false, looted: false, riskLevel: 4, campaign: 'maya', landmark1: 'obsidian_monolith', landmark2: 'waterfall_cave', gold: 3320, goodId: 'silver', goodAmt: 19, desc: 'Heilige Terrassenstadt hoch über der Küste Neugranadas.' },
  { id: 'site_coro_dunes', name: 'Versandete Welser-Krypta von Coro', name_en: 'Sand-Buried Crypt of Coro', x: 12251, y: 20645, mapBought: false, discovered: false, looted: false, riskLevel: 3, campaign: 'catacombs', landmark1: 'cannon_wreck', landmark2: 'skull_arch', gold: 2390, goodId: 'coffee', goodAmt: 18, desc: 'Unter Wanderdünen begrabene Schatzkeller früherer Entdecker.' },
  { id: 'site_soufriere_pit', name: 'Schwefelkrater von La Soufrière', name_en: 'Sulfur Pit of La Soufrière', x: 21944, y: 11654, mapBought: false, discovered: false, looted: false, riskLevel: 3, campaign: 'goldmine', landmark1: 'obsidian_monolith', landmark2: 'waterfall_cave', gold: 2480, goodId: 'spices', goodAmt: 17, desc: 'Dampfende Vulkanspalte mit einer verborgenen Kriegskasse.' },
  { id: 'site_pitons_vault', name: 'Schmugglergruft der Zwillings-Pitons', name_en: 'Twin Pitons Smuggler Vault', x: 21361, y: 14340, mapBought: false, discovered: false, looted: false, riskLevel: 4, campaign: 'corsair', landmark1: 'twin_palms', landmark2: 'bat_cenote', gold: 2980, goodId: 'silk', goodAmt: 16, desc: 'Steil in den Basalt geschlagenes Schatzlager zwischen den Vulkankegeln.' },

  // --- 4 EXKLUSIVE BEUTE-SCHATZORTE (Risiko 5 — nur durch besiegte Kapitäne / Silberflotte / 3 Kartenteile!) ---
  { id: 'site_leg_ubilla', seaDropOnly: true, name: 'Legendäres Flaggschiff-Grab der Silberflotte', name_en: 'Legendary Silver Fleet Flagship Grave', x: 7583, y: 1871, mapBought: false, discovered: false, looted: false, riskLevel: 5, campaign: 'shipwreck', landmark1: 'cannon_wreck', landmark2: 'skull_arch', gold: 4350, goodId: 'silver', goodAmt: 26, desc: 'Das unberührte Hauptschatzschiff mit dem persönlichen Königsfünftel Philipps V.!' },
  { id: 'site_leg_tikal_coast', seaDropOnly: true, name: 'Verbotene Goldpyramide von Xibalbá', name_en: 'Forbidden Golden Pyramid of Xibalbá', x: 3361, y: 10141, mapBought: false, discovered: false, looted: false, riskLevel: 5, campaign: 'maya', landmark1: 'obsidian_monolith', landmark2: 'bat_cenote', gold: 4500, goodId: 'silver', goodAmt: 25, desc: 'Tödliches Unterwelt-Heiligtum voller Klingengänge und purem Tempelgold!' },
  { id: 'site_leg_inquisitor', seaDropOnly: true, name: 'Geheimes Großinquisitor-Gewölbe Neugranadas', name_en: 'Grand Inquisitor’s Secret Vault', x: 15957, y: 20829, mapBought: false, discovered: false, looted: false, riskLevel: 5, campaign: 'catacombs', landmark1: 'obsidian_monolith', landmark2: 'skull_arch', gold: 4400, goodId: 'silk', goodAmt: 24, desc: 'Jahrzehntelang gehortete Kronjuwelen hinter dreifachen Schwarzpulver-Siegeln!' },
  { id: 'site_leg_eldorado', seaDropOnly: true, name: 'Versiegelte Königskammer von El Dorado', name_en: 'Sealed Royal Chamber of El Dorado', x: 22658, y: 22121, mapBought: false, discovered: false, looted: false, riskLevel: 5, campaign: 'goldmine', landmark1: 'twin_palms', landmark2: 'waterfall_cave', gold: 4600, goodId: 'silver', goodAmt: 28, desc: 'Der sagenumwobene Goldschatz der Andenkönige am äußersten Rand der Neuen Welt!' }
];

// Reduzierte Basis-Reichweite & natürliche Grundstreuung (wird mit Kanonengröße skaliert!)
const AMMO_TYPES = {
  round: { id: 'round', name: 'Vollkugeln', hullMult: 1.0, sailMult: 0.2, crewMult: 0.15, speed: 7.8, life: 74, pellets: 1, spread: 0.055, reloadScale: 1.0 },
  chain: { id: 'chain', name: 'Kettenkugeln', hullMult: 0.25, sailMult: 1.5, crewMult: 0.1, speed: 6.9, life: 64, pellets: 1, spread: 0.068, reloadScale: 1.08 },
  grape: { id: 'grape', name: 'Kartätschen', hullMult: 0.15, sailMult: 0.25, crewMult: 1.45, speed: 6.2, life: 30, pellets: 5, spread: 0.28, reloadScale: 1.38 }
};

const STAT_LABELS_SHORT_DE = {
  crewEfficiency: ['Crew-Effektivität', true],
  reloadMult: ['Nachladen', true],
  damageMult: ['Kanonenschaden', true],
  speedMult: ['Segeltempo', true],
  turnMult: ['Wendigkeit', true],
  hullBonus: ['Max. Rumpf-HP', false],
  hullRegen: ['Rumpf-Rep./s', false],
  sailRegen: ['Segel-Rep./s', false],
  shipyardDiscount: ['Werftrabatt', true],
  baseBuildDiscount: ['Baukosten-Rabatt', true],
  reefDamageReduction: ['Riffschutz', true],
  sightMult: ['Sichtweite', true],
  spyglassSpeed: ['Fernglas-Tempo', true],
  rangeMult: ['Kanonenreichweite', true],
  cargoBonus: ['Frachtraum', false],
  crewCapBonus: ['Max. Crew', false],
  lootMult: ['Kaperbeute', true],
  tradeBonus: ['Handelspreise', true],
  boardingMeleeBonus: ['Enter-Nahkampf', true],
  boardingRangedBonus: ['Enter-Fernkampf', true],
  crewLossReduction: ['Verlustschutz', true],
  diseaseResist: ['Seuchenschutz', true],
  woundedHealRate: ['Wundheilung', false],
  foodConsumptionMult: ['Proviantbedarf', true],
  rumConsumptionMult: ['Rumbedarf', true],
  moraleRegen: ['Moral-Erholung', false],
  modeSwitchSec: ['Rüstzeit', 'sec'],
  forageBonus: ['Landgang-Ertrag', true],
  treasureBonus: ['Schatzbonus', true],
  ratKillPower: ['Rattenjagd/Tag', false]
};

window.formatOfficerRolledModsSummary = function(modsObj) {
  if (!modsObj) return '';
  const parts = [];
  for (const [k, v] of Object.entries(modsObj)) {
    const meta = STAT_LABELS_SHORT_DE[k];
    if (!meta || !v) continue;
    const [lbl, kind] = meta;
    if (kind === true) {
      const pct = Math.round(v * 100);
      if (pct !== 0) parts.push(`${pct > 0 ? '+' : ''}${pct}% ${lbl}`);
    } else if (kind === 'sec') {
      parts.push(`${v > 0 ? '+' : ''}${v.toFixed(1)}s ${lbl}`);
    } else {
      const num = Math.abs(v) >= 4 ? Math.round(v) : Math.round(v * 10) / 10;
      if (num !== 0) parts.push(`${num > 0 ? '+' : ''}${num} ${lbl}`);
    }
  }
  return parts.slice(0, 4).join(' • ');
};

let officerUidCounter = 1;
const BINARY_OFFICER_MOD_KEYS = new Set(['canCommandEscort', 'canMap', 'canFoundBase', 'shoalRadar', 'sniperActive', 'merchantIntel']);

// Würfelt Offiziere mit individuell randomisierten Haupt-Rollenwerten (0.65x..1.45x) + stärkeren Traits aus!
function generateRandomOfficer(preferredFaction = null, forceRoleId = null) {
  const role = forceRoleId
    ? (OFFICER_ROLES.find(r => r.roleId === forceRoleId) || OFFICER_ROLES[0])
    : OFFICER_ROLES[Math.floor(Math.random() * OFFICER_ROLES.length)];

  const isFemale = Math.random() < 0.24;
  const gender = isFemale ? 'f' : 'm';
  const namePool = isFemale ? FIRST_NAMES_FEMALE : FIRST_NAMES_MALE;
  const firstName = namePool[Math.floor(Math.random() * namePool.length)];
  const lastName = LAST_NAMES[Math.floor(Math.random() * LAST_NAMES.length)];

  // Individuelle Streuung der Haupt-Einflusswerte dieser Offiziersrolle!
  const customMods = {};
  let qualitySum = 0, qualityCount = 0;
  for (const [mKey, baseVal] of Object.entries(role.mods || {})) {
    if (BINARY_OFFICER_MOD_KEYS.has(mKey)) {
      customMods[mKey] = baseVal;
    } else {
      const rollFactor = 0.65 + Math.random() * 0.80; // 65% bis 145% des Basiswerts!
      qualitySum += rollFactor;
      qualityCount++;
      if (Math.abs(baseVal) >= 5) {
        customMods[mKey] = Math.round(baseVal * rollFactor);
      } else {
        customMods[mKey] = Math.round(baseVal * rollFactor * 100) / 100;
      }
    }
  }
  const avgQuality = qualityCount > 0 ? (qualitySum / qualityCount) : 1.0;

  const pos = rollRandomTraitFromPool(POSITIVE_TRAITS_POOL);
  const forbidden = new Set([...(role.forbiddenGroups || []), pos.group]);
  const compatPool = NEGATIVE_TRAITS_POOL.filter(nt => !forbidden.has(nt.group.trim()));
  const neg = rollRandomTraitFromPool(compatPool.length > 0 ? compatPool : NEGATIVE_TRAITS_POOL);

  const factionKeys = Object.keys(FACTIONS);
  const faction = preferredFaction && Math.random() < 0.6
    ? preferredFaction
    : factionKeys[Math.floor(Math.random() * factionKeys.length)];

  const seed = Math.floor(Math.random() * 9000) + 10;
  const portraitId = pickPortraitForRole(role.roleId, faction, seed, false, gender);
  const cost = Math.max(70, Math.round(role.baseCost * (0.75 + avgQuality * 0.35) + (Math.random() - 0.35) * 28));
  const salary = Math.max(4, Math.round((role.baseSalary || 6) * (0.80 + avgQuality * 0.30)));
  const rolledStatsStr = formatOfficerRolledModsSummary(customMods);

  return {
    uid: 'off_' + (officerUidCounter++),
    roleId: role.roleId,
    gender,
    name: `${firstName} ${lastName}`,
    title: role.title,
    hatType: role.hatType,
    hatColor: role.hatColor,
    faction,
    isGhostOfficer: false,
    customMods,
    rolledStatsStr,
    morale: 80 + Math.floor(Math.random() * 16),
    portraitSeed: seed,
    portraitId,
    svg: renderPortraitSprite(portraitId, false),
    roleDesc: `${role.roleDesc}${rolledStatsStr ? ` [Werte: ${rolledStatsStr}]` : ''}`,
    cost,
    salary,
    posTrait: pos,
    negTrait: neg,
    assignedShipUid: null,
    assignedHideoutBuildingId: null
  };
}

window.generateEnclaveGhostOfficer = function(tplIdx = null) {
  const tpl = tplIdx !== null
    ? GHOST_OFFICER_TEMPLATES[tplIdx % GHOST_OFFICER_TEMPLATES.length]
    : GHOST_OFFICER_TEMPLATES[Math.floor(Math.random() * GHOST_OFFICER_TEMPLATES.length)];
  const seed = Math.floor(Math.random() * 9000) + 200;
  const portraitId = tpl.portraitId || pickPortraitForRole(tpl.roleId, 'pirates', seed, true, 'm');

  return {
    uid: 'ghost_off_' + (officerUidCounter++),
    roleId: tpl.roleId,
    gender: 'm',
    name: tpl.name,
    title: tpl.title, title_en: tpl.title_en, title_es: tpl.title_es, title_fr: tpl.title_fr,
    hatType: tpl.hatType, hatColor: tpl.hatColor, faction: 'pirates',
    isGhostOfficer: true, customMods: { ...tpl.mods }, morale: 100,
    portraitSeed: seed, portraitId,
    svg: renderPortraitSprite(portraitId, true),
    roleDesc: tpl.roleDesc, roleDesc_en: tpl.roleDesc_en, roleDesc_es: tpl.roleDesc_es, roleDesc_fr: tpl.roleDesc_fr,
    cost: tpl.cost || 680, salary: tpl.salary || 11,
    posTrait: { ...tpl.greatPosTrait }, negTrait: { ...tpl.heavyNegTrait },
    assignedShipUid: null, assignedHideoutBuildingId: null
  };
};