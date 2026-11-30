// ============================================================================
// mp_client.js - Colyseus Multiplayer-Client, 4-Ligen-PvP & Kompaktes Deathmatch
//                (Reparierte Komplettfassung inkl. Browser-Buffer-Shim)
// ============================================================================

if (typeof window.Buffer === 'undefined') {
  window.Buffer = { isBuffer: () => false, from: (a) => new Uint8Array(a || 0), alloc: (n) => new Uint8Array(n || 0) };
}

window.remotePlayers = {};
let activeMpLobbyMode = 'open_world';
let selectedLeagueTier = 'sloop_duel';
let mpServerUrl = localStorage.getItem('blood_doubloons_mp_url') || 'ws://localhost:2567';

const MP_LEAGUE_TIERS = [
  { id: 'sloop_duel', name: '1. Schaluppen-Liga', clsKey: 'sloop', desc: 'Schnelle, wendige 3-Kanonen-Schaluppen – pures Steuergeschick!' },
  { id: 'brig_skirmish', name: '2. Brigantinen-Gefecht', clsKey: 'brigantine', desc: 'Ausgewogene 5-Kanonen-Kreuzer auf mittlerer Distanz.' },
  { id: 'frigate_line', name: '3. Fregatten-Geschwader', clsKey: 'frigate', desc: 'Schwere 8-Kanonen-Kriegsschiffe mit voller Breitseiten-Wucht.' },
  { id: 'manowar_titan', name: '4. Linienschiff-Titanen', clsKey: 'manowar', desc: '12-Kanonen-Dreidecker – kolossale Feuerkraft auf offener See!' }
];

window.NetClient = {
  client: null,
  room: null,
  sessionId: null,
  lastSentTick: 0,

  isConnected() {
    return !!(this.room && this.sessionId);
  },

  async connectAndJoin(mode, serverEndpoint, options = {}) {
    this.disconnect();
    if (typeof Colyseus === 'undefined') {
      throw new Error('Colyseus-Clientbibliothek konnte nicht geladen werden (Offline?).');
    }
    this.client = new Colyseus.Client(serverEndpoint);
    const roomName = mode === 'open_world' ? 'caribbean_open' : (mode === 'league_pvp' ? 'caribbean_league' : 'caribbean_dm');
    this.room = await this.client.joinOrCreate(roomName, options);
    this.sessionId = this.room.sessionId;
    window.remotePlayers = {};

    this.room.onMessage('state_snapshot', snap => {
      if (!snap || !snap.players) return;
      const seen = new Set();
      for (const [sid, pData] of Object.entries(snap.players)) {
        if (sid === this.sessionId) continue;
        seen.add(sid);
        if (!window.remotePlayers[sid]) {
          const tpl = SHIP_CLASSES[pData.clsKey || 'sloop'] || SHIP_CLASSES.sloop;
          const fac = FACTIONS[pData.faction || 'pirates'] || FACTIONS.pirates;
          window.remotePlayers[sid] = {
            sessionId: sid,
            isRemotePlayer: true,
            name: pData.shipName || pData.captainName || 'Fremder Kapitän',
            captainName: pData.captainName || 'Kapitän',
            faction: pData.faction || 'pirates',
            clsKey: pData.clsKey || 'sloop',
            x: pData.x || 2000, y: pData.y || 2000,
            targetX: pData.x || 2000, targetY: pData.y || 2000,
            angle: pData.angle || 0, targetAngle: pData.angle || 0,
            speed: pData.speed || 0,
            length: tpl.length, width: tpl.width,
            cannonsPerSide: tpl.cannonsPerSide,
            portCannons: initCannonsArray(tpl.cannonsPerSide),
            stbdCannons: initCannonsArray(tpl.cannonsPerSide),
            hull: pData.hull || tpl.hull, maxHull: pData.maxHull || tpl.hull,
            sail: pData.sail || tpl.sail, maxSail: pData.maxSail || tpl.sail,
            crew: pData.crew || tpl.crew, maxCrew: pData.maxCrew || tpl.crew,
            hullColor: fac.hullColor, sailColor: fac.sailColor, flagColor: fac.color,
            combatMode: !!pData.combatMode, cannonExtendPct: pData.combatMode ? 1 : 0,
            inBoardingLock: !!pData.inBoardingLock
          };
        } else {
          const rp = window.remotePlayers[sid];
          rp.targetX = pData.x; rp.targetY = pData.y;
          rp.targetAngle = pData.angle; rp.speed = pData.speed || 0;
          rp.hull = pData.hull ?? rp.hull; rp.maxHull = pData.maxHull ?? rp.maxHull;
          rp.sail = pData.sail ?? rp.sail; rp.crew = pData.crew ?? rp.crew;
          rp.combatMode = !!pData.combatMode;
          rp.inBoardingLock = !!pData.inBoardingLock;
          if (pData.clsKey && pData.clsKey !== rp.clsKey) {
            const tpl = SHIP_CLASSES[pData.clsKey] || SHIP_CLASSES.sloop;
            rp.clsKey = pData.clsKey; rp.length = tpl.length; rp.width = tpl.width;
            rp.cannonsPerSide = tpl.cannonsPerSide;
          }
        }
      }
      for (const oldSid of Object.keys(window.remotePlayers)) {
        if (!seen.has(oldSid)) delete window.remotePlayers[oldSid];
      }
      if (window.VoiceChatManager) VoiceChatManager.syncNearbyPeers(window.remotePlayers);
    });

    this.room.onMessage('proximity_shout', msg => {
      const rp = window.remotePlayers[msg.sessionId];
      if (rp && window.pushProximityShout) pushProximityShout(rp, msg.captainName, msg.text, '#38bdf8');
    });

    this.room.onMessage('hail_request', msg => {
      if (window.receiveNetworkHailRequest) receiveNetworkHailRequest(msg.fromSessionId, msg.captainName, msg.shipName);
    });

    this.room.onMessage('hail_response', msg => {
      if (msg.accepted && window.remotePlayers[msg.fromSessionId]) {
        window.currentTalkTarget = window.remotePlayers[msg.fromSessionId];
        openCaptainTalkModal();
      } else {
        logEvent('📯 Kontaktanfrage wurde abgelehnt.');
      }
    });

    this.room.onMessage('direct_msg', msg => {
      logEvent(`📨 [${msg.fromName}]: ${msg.text}`);
    });

    this.room.onMessage('voice_signal', msg => {
      if (window.VoiceChatManager) VoiceChatManager.handleSignal(msg.fromSessionId, msg.signal);
    });

    this.room.onLeave(() => {
      this.room = null;
      this.sessionId = null;
      window.remotePlayers = {};
    });
  },

  tickSendInputs() {
    for (const rp of Object.values(window.remotePlayers)) {
      if (rp.targetX !== undefined) {
        rp.x += (rp.targetX - rp.x) * 0.22;
        rp.y += (rp.targetY - rp.y) * 0.22;
      }
      if (rp.targetAngle !== undefined && window.angleDiff) {
        rp.angle += angleDiff(rp.targetAngle, rp.angle) * 0.22;
      }
      rp.cannonExtendPct += ((rp.combatMode ? 1 : 0) - (rp.cannonExtendPct || 0)) * 0.12;
    }

    if (!this.isConnected() || !window.player || !window.game) return;
    if ((game.time - this.lastSentTick) < 3) return;
    this.lastSentTick = game.time;

    try {
      this.room.send('player_state', {
        x: Math.round(player.x * 10) / 10,
        y: Math.round(player.y * 10) / 10,
        angle: Math.round(player.angle * 1000) / 1000,
        speed: Math.round(player.speed * 100) / 100,
        hull: Math.round(player.hull),
        maxHull: player.maxHull,
        sail: Math.round(player.sail),
        maxSail: player.maxSail,
        crew: Math.round(player.crew),
        maxCrew: player.maxCrew,
        clsKey: player.clsKey,
        faction: game.allegiance || 'pirates',
        combatMode: !!player.combatMode,
        inBoardingLock: !!player.inBoardingLock,
        shipName: player.shipName,
        captainName: game.captain.name
      });
    } catch (e) {}
  },

  sendProximityChat(text) {
    if (this.isConnected()) this.room.send('proximity_shout', { text, captainName: game.captain.name });
  },
  sendHailRequest(targetSid) {
    if (this.isConnected()) this.room.send('hail_request', { targetSid, captainName: game.captain.name, shipName: player.shipName });
  },
  sendHailResponse(targetSid, accepted) {
    if (this.isConnected()) this.room.send('hail_response', { targetSid, accepted });
  },
  sendDirectMessage(targetSid, text) {
    if (this.isConnected()) this.room.send('direct_msg', { targetSid, text, fromName: game.captain.name });
  },
  sendBoardingState(active, targetSid) {
    if (this.isConnected()) this.room.send('boarding_lock', { active, targetSid });
  },
  sendShipRefit(clsKey, faction) {
    if (this.isConnected()) this.room.send('ship_refit', { clsKey, faction });
  },
  sendBaseClaim(plotId, baseName) {
    if (this.isConnected()) this.room.send('base_claim', { plotId, baseName });
  },
  sendVoiceSignal(targetSid, signal) {
    if (this.isConnected()) this.room.send('voice_signal', { targetSid, signal });
  },

  disconnect() {
    if (window.VoiceChatManager) VoiceChatManager.stopAll();
    if (this.room) {
      try { this.room.leave(); } catch (e) {}
    }
    this.room = null;
    this.sessionId = null;
    window.remotePlayers = {};
  }
};

// ============================================================================
// MULTIPLAYER- & ARENA-LOBBY UI (Online & Lokales Arena-Gefecht gegen Bots!)
// ============================================================================
window.openMultiplayerLobby = function(mode = 'open_world') {
  activeMpLobbyMode = mode;
  document.getElementById('mpLobbyOverlay').classList.add('active');
  renderMultiplayerLobby();
};

window.closeMultiplayerLobby = function() {
  document.getElementById('mpLobbyOverlay').classList.remove('active');
};

window.selectMpLeagueTier = function(tierId) {
  selectedLeagueTier = tierId;
  renderMultiplayerLobby();
};

window.launchMultiplayerSession = async function(offlinePractice = false) {
  const urlInp = document.getElementById('mpServerUrlInput');
  if (urlInp && urlInp.value.trim()) {
    mpServerUrl = urlInp.value.trim();
    localStorage.setItem('blood_doubloons_mp_url', mpServerUrl);
  }
  const nameInp = document.getElementById('mpCapNameInput');
  if (nameInp && nameInp.value.trim()) {
    creationState.capName = nameInp.value.replace(/[<>"]/g, '').trim().slice(0, 32);
  }

  const statusEl = document.getElementById('mpConnectStatus');
  if (!offlinePractice) {
    if (statusEl) statusEl.innerHTML = '<span style="color:#fde047;">⏳ Verbinde mit Colyseus-Server...</span>';
    try {
      await NetClient.connectAndJoin(activeMpLobbyMode, mpServerUrl, {
        captainName: creationState.capName,
        leagueTier: selectedLeagueTier
      });
    } catch (err) {
      if (statusEl) {
        statusEl.innerHTML = `<span style="color:#fca5a5;">⚠️ Server unter ${escapeHtml(mpServerUrl)} nicht erreichbar (${escapeHtml(err.message)}). Du kannst unten direkt ein lokales Arena-Gefecht mit KI-Kapitänen starten!</span>`;
      }
      return;
    }
  } else {
    NetClient.disconnect();
  }

  document.getElementById('mpLobbyOverlay').classList.remove('active');
  document.getElementById('mainMenuOverlay').classList.add('hidden');

  initNewGameFromCreation(creationState, true, activeMpLobbyMode);

  if (activeMpLobbyMode === 'league_pvp') {
    const tier = MP_LEAGUE_TIERS.find(t => t.id === selectedLeagueTier) || MP_LEAGUE_TIERS[0];
    if (window.wololoClaimShip) wololoClaimShip(tier.clsKey, false);
    if (offlinePractice) {
      const enemyFacs = ['england', 'spain', 'france', 'netherlands', 'denmark'];
      for (let i = 0; i < 3; i++) {
        const ang = (i / 3) * Math.PI * 2 + 0.5;
        const bot = spawnWorldShip({
          faction: enemyFacs[i % enemyFacs.length],
          clsKey: tier.clsKey,
          x: player.x + Math.cos(ang) * 780,
          y: player.y + Math.sin(ang) * 780,
          name: `Liga-Rivale #${i + 1}`,
          isBountyHunter: true,
          skipEscorts: true
        });
        bot.provokedByPlayer = true;
      }
    }
  } else if (activeMpLobbyMode === 'deathmatch') {
    game.gold = 2800;
    if (offlinePractice) {
      const dmFacs = ['england', 'spain', 'france', 'denmark', 'netherlands'];
      const dmClasses = ['brigantine', 'corvette', 'frigate', 'corvette', 'brigantine'];
      for (let i = 0; i < 5; i++) {
        const ang = (i / 5) * Math.PI * 2;
        const sx = Math.max(260, Math.min(DM_WORLD_W - 260, (DM_WORLD_W / 2) + Math.cos(ang) * 980));
        const sy = Math.max(260, Math.min(DM_WORLD_H - 260, (DM_WORLD_H / 2) + Math.sin(ang) * 920));
        const bot = spawnWorldShip({
          faction: dmFacs[i],
          clsKey: dmClasses[i],
          x: sx, y: sy,
          name: `Arena-Korsar #${i + 1}`,
          isBountyHunter: true,
          skipEscorts: true
        });
        bot.provokedByPlayer = true;
      }
    }
  }

  updateHUD();
};

window.renderMultiplayerLobby = function() {
  const body = document.getElementById('mpLobbyBody');
  if (!body) return;

  const modeTitles = {
    open_world: '🌐 Offene Karibik-Welt (Kooperativ & Freies PvP)',
    league_pvp: '⚔️ Liga-PvP (4 faire Schiffsklassen-Ligen)',
    deathmatch: '💀 Kompaktes Deathmatch (Safe-Zone Dock in der Mitte!)'
  };

  body.innerHTML = `
    <div class="tabs-bar">
      <button class="tab-btn ${activeMpLobbyMode === 'open_world' ? 'active' : ''}" onclick="openMultiplayerLobby('open_world')">🌐 Offene Welt</button>
      <button class="tab-btn ${activeMpLobbyMode === 'league_pvp' ? 'active' : ''}" onclick="openMultiplayerLobby('league_pvp')">⚔️ Liga-PvP</button>
      <button class="tab-btn ${activeMpLobbyMode === 'deathmatch' ? 'active' : ''}" onclick="openMultiplayerLobby('deathmatch')">💀 Deathmatch</button>
    </div>

    <div class="card-box" style="margin-bottom:12px; border-color:#38bdf8;">
      <div class="card-title" style="font-size:15px;">${modeTitles[activeMpLobbyMode]}</div>
      <div class="grid-2" style="margin-top:10px;">
        <div>
          <label style="font-size:11.5px; color:#94a3b8;">Dein Kapitänsname:</label>
          <input id="mpCapNameInput" type="text" value="${escapeHtml(creationState.capName)}" style="width:100%; margin-top:4px; background:#081018; border:1px solid #d4af37; color:#ffd700; padding:7px 10px; border-radius:5px; font-weight:bold;">
        </div>
        <div>
          <label style="font-size:11.5px; color:#94a3b8;">Colyseus WebSocket-Server:</label>
          <input id="mpServerUrlInput" type="text" value="${escapeHtml(mpServerUrl)}" style="width:100%; margin-top:4px; background:#081018; border:1px solid #38bdf8; color:#e0f2fe; padding:7px 10px; border-radius:5px;">
        </div>
      </div>
      <div id="mpConnectStatus" style="margin-top:8px; font-size:12px; color:#94a3b8;"></div>
    </div>

    ${activeMpLobbyMode === 'league_pvp' ? `
      <div class="grid-2" style="margin-bottom:14px;">
        ${MP_LEAGUE_TIERS.map(lt => `
          <div class="card-box" style="cursor:pointer; border-color:${selectedLeagueTier === lt.id ? '#ffd700' : '#334155'};" onclick="selectMpLeagueTier('${lt.id}')">
            <div class="card-title">${selectedLeagueTier === lt.id ? '✓ ' : ''}${lt.name}</div>
            <div class="card-desc">${lt.desc}</div>
          </div>
        `).join('')}
      </div>
    ` : ''}

    <div style="display:flex; gap:10px; justify-content:flex-end; flex-wrap:wrap;">
      <button class="action-btn" style="padding:9px 16px; border-color:#f59e0b;" onclick="launchMultiplayerSession(true)">
        <span>🤖 Sofort lokal mit KI-Gegnern starten (Ohne Server)</span>
      </button>
      <button class="primary-btn" onclick="launchMultiplayerSession(false)">
        🌐 Mit Server verbinden &amp; Beitritt starten
      </button>
    </div>
  `;
};