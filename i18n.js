// ============================================================================
// i18n.js 2.0 (v0.7.10) -- JSON-Lokalisierungs-Engine (DE / EN Release-Linie)
//   - Laedt echte Sprachdateien aus `locales/<lang>.json` (Modding- & Uebersetzer-bereit!)
//   - Synchroner Sofort-Fallback ueber `window.PRELOADED_LOCALES_1714` fuer `file://`-Tests
//   - Unterstuetzt verschachtelte Keys (`knobeln.winMsg`), Legacy-Flachkeys & `{var}`-Platzhalter
//   - Bereinigt verwaiste `tabBtn_*`-DOM-Zugriffe und stellt nicht-blockierende In-Game-Dialoge bereit
// ============================================================================

window.GAME_FONT_HEADING = '"Pirata One", Georgia, serif';
window.GAME_FONT_UI = '"Crimson Pro", Georgia, serif';

window.LANGUAGES = [
  { code: 'de', name: 'Deutsch', flag: 'DE' },
  { code: 'en', name: 'English', flag: 'EN' }
];

window.LOCALE_DICTS = (window.PRELOADED_LOCALES_1714 && typeof window.PRELOADED_LOCALES_1714 === 'object')
  ? { de: window.PRELOADED_LOCALES_1714.de || {}, en: window.PRELOADED_LOCALES_1714.en || {} }
  : { de: {}, en: {} };

window.currentLang = 'de';
try {
  const savedL = localStorage.getItem('bd1714_lang');
  if (savedL === 'de' || savedL === 'en') window.currentLang = savedL;
} catch (e) {}

function lookupLocalePath(dict, keyPath) {
  if (!dict || !keyPath) return undefined;
  if (Object.prototype.hasOwnProperty.call(dict, keyPath)) return dict[keyPath];
  const parts = String(keyPath).split('.');
  let cur = dict;
  for (let i = 0; i < parts.length; i++) {
    if (cur && typeof cur === 'object' && Object.prototype.hasOwnProperty.call(cur, parts[i])) {
      cur = cur[parts[i]];
    } else {
      return undefined;
    }
  }
  return typeof cur === 'string' ? cur : undefined;
}

window.formatLocaleTemplate = function(str, vars) {
  if (typeof str !== 'string' || !vars || typeof vars !== 'object') return str;
  return str.replace(/\{([a-zA-Z0-9_]+)\}/g, (match, k) => {
    return Object.prototype.hasOwnProperty.call(vars, k) && vars[k] !== undefined && vars[k] !== null
      ? String(vars[k])
      : match;
  });
};

window.t = function(key, vars = null) {
  const lang = (window.currentLang === 'en') ? 'en' : 'de';
  let val = lookupLocalePath(window.LOCALE_DICTS[lang], key);
  if (val === undefined) val = lookupLocalePath(window.LOCALE_DICTS.de, key);
  if (val === undefined) return String(key || '');
  return vars ? window.formatLocaleTemplate(val, vars) : val;
};

window.tr = function(deStr, enStr) {
  if (window.currentLang === 'en' && enStr !== undefined && enStr !== null && enStr !== '') return enStr;
  return deStr !== undefined && deStr !== null ? deStr : (enStr || '');
};

window.td = function(obj, field = 'name') {
  if (!obj) return '';
  const lang = (window.currentLang === 'en') ? 'en' : 'de';
  const dict = window.LOCALE_DICTS[lang];
  if (dict && dict.data) {
    const candidateIds = [];
    if (obj._i18nKey) candidateIds.push(obj._i18nKey);
    if (obj.id) {
      candidateIds.push(`upg_${obj.id}`, obj.id);
    }
    if (obj.roleId && !obj.isGhostOfficer) candidateIds.push(`role_${obj.roleId}`);
    if (obj.idx !== undefined && obj.minPts !== undefined) candidateIds.push(`rank_${obj.idx}`);
    for (let i = 0; i < candidateIds.length; i++) {
      const hit = dict.data[candidateIds[i]] && dict.data[candidateIds[i]][field];
      if (hit !== undefined && hit !== '') return hit;
    }
  }
  if (lang === 'en') {
    const enField = `${field}_en`;
    if (obj[enField] !== undefined && obj[enField] !== '') return obj[enField];
  }
  const deField = `${field}_de`;
  if (obj[deField] !== undefined && obj[deField] !== '') return obj[deField];
  return obj[field] || '';
};

window.notify1714UiDomUpdated = function(rootEl = null, force9Slice = false) {
  const target = rootEl || document.body;
  if (!target) return;

  if (window.schedule1714UiSurfaceRefresh) {
    window.schedule1714UiSurfaceRefresh(force9Slice);
  }
};

window.escapeHtml = window.escapeHtml || function(raw) {
  return String(raw === undefined || raw === null ? '' : raw)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
};

window.loadLocaleJsonAsync = function(langCode) {
  const code = (langCode === 'en') ? 'en' : 'de';
  if (typeof fetch !== 'function') return Promise.resolve(window.LOCALE_DICTS[code]);
  if (typeof location !== 'undefined' && location.protocol === 'file:' && window.LOCALE_DICTS[code] && Object.keys(window.LOCALE_DICTS[code]).length > 0) {
    return Promise.resolve(window.LOCALE_DICTS[code]);
  }
  return fetch(`locales/${code}.json`, { cache: 'no-cache' })
    .then(r => (r.ok ? r.json() : null))
    .then(jsonObj => {
      if (jsonObj && typeof jsonObj === 'object') {
        window.LOCALE_DICTS[code] = Object.assign({}, window.LOCALE_DICTS[code] || {}, jsonObj);
      }
      return window.LOCALE_DICTS[code];
    })
    .catch(() => window.LOCALE_DICTS[code]);
};

window.applyLanguageToStaticDOM = function() {
  const setTxt = (id, keyPath) => {
    const el = document.getElementById(id);
    if (el) el.textContent = t(keyPath);
  };

  setTxt('hudLabelHull',     'hud.hull');
  setTxt('hudLabelSail',     'hud.sail');
  setTxt('hudLabelCrew',     'hud.crew');
  setTxt('hudLabelMorale',   'hud.morale');
  setTxt('hudLabelPortSide', 'hud.portSide');
  setTxt('hudLabelStbdSide', 'hud.stbdSide');
  setTxt('ammoTitle1',       'hud.ammoRound');
  setTxt('ammoSub1',         'hud.ammoRoundSub');
  setTxt('ammoTitle2',       'hud.ammoChain');
  setTxt('ammoSub2',         'hud.ammoChainSub');
  setTxt('ammoTitle3',       'hud.ammoGrape');
  setTxt('ammoSub3',         'hud.ammoGrapeSub');
  setTxt('skillTitle4',      'hud.salvo');
  setTxt('skillTitle5',      'hud.repair');
  setTxt('spyglassSub',      'hud.spyglass');
  setTxt('saluteHudTitle',   'hud.salute');
  setTxt('fleetOrderLabel',  'hud.fleetLabel');
  setTxt('toggleControlsBtn','hud.tipsBtn');
  setTxt('controlsHint',     'hud.controlsHintText');

  setTxt('optionsModalTitle','modals.optionsTitle');
  setTxt('optionsCloseBtn',  'modals.closeEsc');
  setTxt('logbookTitle',     'modals.logbookTitle');
  setTxt('enclaveTitle',     'modals.enclaveTitle');
  setTxt('zilchModalTitle',  'knobeln.title');
  setTxt('zilchLeaveBtn',    'modals.leaveTableEsc');
  setTxt('villageTitle',     'modals.villageTitle');
  setTxt('talkTitle',        'modals.talkTitle');
  setTxt('boardingTitle',    'modals.boardingTitle');
  setTxt('exploreTitle',     'modals.exploreTitle');
  setTxt('hideoutTitle',     'modals.hideoutTitle');
  setTxt('mapModalTitle',    'modals.mapTitle');

  document.querySelectorAll('[data-i18n]').forEach(node => {
    const k = node.getAttribute('data-i18n');
    if (k) node.textContent = t(k);
  });
};

window.setGameLanguage = function(langCode) {
  const next = (langCode === 'en') ? 'en' : 'de';
  window.currentLang = next;
  try { localStorage.setItem('bd1714_lang', next); } catch (e) {}

  window.loadLocaleJsonAsync(next).finally(() => {
    applyLanguageToStaticDOM();
    if (window.updateHUD && window.game && window.player) updateHUD();
    if (document.getElementById('optionsOverlay') && document.getElementById('optionsOverlay').classList.contains('active') && window.renderOptionsModal) renderOptionsModal();
    if (document.getElementById('mainMenuOverlay') && !document.getElementById('mainMenuOverlay').classList.contains('hidden') && window.renderMainMenu) renderMainMenu();
    if (document.getElementById('portOverlay') && document.getElementById('portOverlay').classList.contains('active') && window.renderPortModal) renderPortModal();
    if (document.getElementById('logbookOverlay') && document.getElementById('logbookOverlay').classList.contains('active') && window.renderLogbookModal) renderLogbookModal();
  });
};

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => {
    window.loadLocaleJsonAsync(window.currentLang).finally(() => applyLanguageToStaticDOM());
  });
} else {
  window.loadLocaleJsonAsync(window.currentLang).finally(() => applyLanguageToStaticDOM());
}

// ============================================================================
// NICHT-BLOCKIERENDE IN-GAME-HINWEIS- & BESTAETIGUNGSDIALOGE (Ersetzt alert / confirm!)
// ============================================================================
window.showInGameNotice = function(message, isError = true) {
  if (window.SoundFX) SoundFX.play(isError ? 'hit' : 'card');
  if (window.logEvent) logEvent(message);

  let toast = document.getElementById('inGameNoticeToast1714');
  if (!toast) {
    toast = document.createElement('div');
    toast.id = 'inGameNoticeToast1714';
    toast.style.cssText = [
      'position:fixed', 'top:64px', 'left:50%', 'transform:translateX(-50%)',
      'z-index:160', 'max-width:620px', 'padding:10px 18px', 'border-radius:8px',
      'background:rgba(12,18,28,0.96)', 'border:2px solid #f59e0b', 'color:#fef08a',
      'font-size:13px', 'font-weight:bold', 'box-shadow:0 10px 28px rgba(0,0,0,0.75)',
      'pointer-events:none', 'transition:opacity 0.25s ease', 'text-align:center'
    ].join(';');
    document.body.appendChild(toast);
  }
  toast.style.borderColor = isError ? '#ef4444' : '#d4af37';
  toast.style.color = isError ? '#fecaca' : '#fef08a';
  toast.textContent = message;
  toast.style.opacity = '1';
  clearTimeout(window._inGameToastTimer1714);
  window._inGameToastTimer1714 = setTimeout(() => {
    if (toast) toast.style.opacity = '0';
  }, 3800);
};

window.openInGameConfirmModal = function(titleText, bodyHtml, onConfirmCallback, confirmBtnLabel = null) {
  let ov = document.getElementById('inGameConfirmOverlay1714');
  if (!ov) {
    ov = document.createElement('div');
    ov.id = 'inGameConfirmOverlay1714';
    ov.className = 'overlay';
    ov.style.zIndex = '150';
    ov.innerHTML = `
      <div class="modal-card" style="width:540px; border-color:#ef4444; background:#0d131c;">
        <div class="modal-header">
          <h1 id="igConfirmTitle1714" style="color:#fde047; font-size:19px;"></h1>
        </div>
        <div id="igConfirmBody1714" style="font-size:13.5px; color:#e2e8f0; line-height:1.6; margin-bottom:16px;"></div>
        <div style="display:flex; justify-content:flex-end; gap:10px;">
          <button class="sm-btn" id="igConfirmCancelBtn1714" style="padding:7px 16px;">Abbrechen</button>
          <button class="action-btn danger" id="igConfirmOkBtn1714" style="padding:7px 18px;"></button>
        </div>
      </div>
    `;
    document.body.appendChild(ov);
  }
  window._igConfirmPendingCb = onConfirmCallback;
  ov.querySelector('#igConfirmTitle1714').textContent = titleText || t('modals.confirmTitle');
  ov.querySelector('#igConfirmBody1714').innerHTML = bodyHtml || '';
  const cancelBtn = ov.querySelector('#igConfirmCancelBtn1714');
  const okBtn = ov.querySelector('#igConfirmOkBtn1714');
  cancelBtn.textContent = t('modals.confirmCancel');
  okBtn.textContent = confirmBtnLabel || t('modals.confirmYes');

  cancelBtn.onclick = () => {
    ov.classList.remove('active');
    window._igConfirmPendingCb = null;
    if (window.syncSingleplayerPauseState) syncSingleplayerPauseState();
  };
  okBtn.onclick = () => {
    const cb = window._igConfirmPendingCb;
    ov.classList.remove('active');
    window._igConfirmPendingCb = null;
    if (window.syncSingleplayerPauseState) syncSingleplayerPauseState();
    if (typeof cb === 'function') cb();
  };
  ov.classList.add('active');
  if (window.syncSingleplayerPauseState) syncSingleplayerPauseState();
};

// ============================================================================
// KOMPATIBILITAETS-HELFER AUS DER ALTEN i18n.js (Ruf-Stufen, Offiziers-Traits & Gender)
// ============================================================================
window.getPlayerReputationTier = function(score = 0) {
  const r = Number(score) || 0;
  if (r <= -85) return {
    id: 'dread_lord', color: '#34d399', canEnterEnclave: true,
    label: tr('F\u00fcrst der Verdammten (Enklave offen!)', 'Dread Lord of the Damned (Enclave open!)')
  };
  if (r <= -65) return {
    id: 'scourge', color: '#ef4444', canEnterEnclave: false,
    label: tr('Gei\u00dfel der Sieben Meere', 'Scourge of the Seven Seas')
  };
  if (r <= -25) return {
    id: 'outlaw', color: '#f97316', canEnterEnclave: false,
    label: tr('Gef\u00fcrchteter Freibeuter', 'Feared Buccaneer')
  };
  if (r < 25) return {
    id: 'free_captain', color: '#fde047', canEnterEnclave: false,
    label: tr('Unabh\u00e4ngiger Kapit\u00e4n', 'Independent Captain')
  };
  if (r < 65) return {
    id: 'respected', color: '#38bdf8', canEnterEnclave: false,
    label: tr('Geachteter Seefahrer', 'Respected Mariner')
  };
  return {
    id: 'paragon', color: '#4ade80', canEnterEnclave: false,
    label: tr('Ehrenhafter Admiral der Krone', 'Honorable Crown Admiral')
  };
};

window.formatOfficerTrait = function(traitObj) {
  if (!traitObj) return '\u2014';
  const nm = td(traitObj, 'name') || traitObj.name || '';
  if (window.currentLang === 'en' && traitObj.desc_en) {
    return nm ? `${nm}: ${traitObj.desc_en}` : traitObj.desc_en;
  }
  const pool = [...(window.POSITIVE_TRAITS_POOL || []), ...(window.NEGATIVE_TRAITS_POOL || [])];
  const tpl = traitObj.id ? pool.find(p => p.id === traitObj.id) : null;
  const descStr = (tpl && typeof tpl.fmt === 'function' && traitObj.val !== undefined)
    ? tpl.fmt(traitObj.val)
    : (td(traitObj, 'desc') || traitObj.desc || '');
  return nm && descStr ? `${nm} (${descStr})` : (nm || descStr || '\u2014');
};

if (typeof window.detectCharacterGender !== 'function') {
  window.detectCharacterGender = function(fullName = '', explicitGender = null) {
    if (explicitGender === 'f' || explicitGender === 'm') return explicitGender;
    const first = String(fullName || '').replace(/^(Kapit\u00e4nin|Kapit\u00e4n|Se\u00f1ora|Do\u00f1a|Lady|Comtesse|Don)\s+/i, '').trim().split(/\s+/)[0];
    if (/^(Kapit\u00e4nin|Se\u00f1ora|Do\u00f1a|Lady|Comtesse)\b/i.test(String(fullName || ''))) return 'f';
    if (typeof FIRST_NAMES_FEMALE !== 'undefined' && FIRST_NAMES_FEMALE.includes(first)) return 'f';
    return 'm';
  };
}
