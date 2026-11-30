// ============================================================================
// world_render_atlases.js - 1714 - Blood and Doubloons (Grafik-Engine Teil 1/3)
//   - 2.5D-Kameratransformation & Welt-Projektion
//   - GPU/Canvas Chroma-Key-Freisteller & Sub-Zonen-Extractor (100% file:///)
//   - Atlanten für Schiffe, Krähennester, Flaggen, Segel, Crew, Architektur
//   - NEU: WATER_FX_ATLAS (tex_water_fx.jpg) für Bugwellen, Kielwasser & Gischt
// ============================================================================

window.ISO_TILT_Y = 0.62;

(function ensureGpuChromaSvgFilters() {
  const old = document.getElementById('gpuChromaSvgDefs');
  if (old && old.parentNode) old.parentNode.removeChild(old);

  const wrap = document.createElement('div');
  wrap.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden;pointer-events:none;';
  wrap.innerHTML = `
    <svg id="gpuChromaSvgDefs" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <!-- Scharfer Schwarz-Freisteller für file:/// OHNE Ausstanzen von dunklen Stiefeln, Hüten, Hosen & Konturen!
             Nur echtes Hintergrundschwarz (R+G+B <= ~14 von 765) wird transparent, ab ~20 ist Alpha sofort 100%! -->
        <filter id="chromaRemoveBlack" color-interpolation-filters="sRGB">
          <feColorMatrix type="matrix" values="
            1 0 0 0 0
            0 1 0 0 0
            0 0 1 0 0
            28 28 28 0 -1.18" />
        </filter>
        <filter id="chromaRemoveBlackSoftWater" color-interpolation-filters="sRGB">
          <feColorMatrix type="matrix" values="
            1 0 0 0 0
            0 1 0 0 0
            0 0 1 0 0
            3.2 4.2 4.6 0 -0.65" />
        </filter>
        <!-- Weicher Pulverdampf-Freisteller fuer file:/// (verhindert dunkle Kastenraender an Rauch-Zellen!) -->
        <filter id="chromaRemoveSmokeSoft" color-interpolation-filters="sRGB">
          <feColorMatrix type="matrix" values="
            1 0 0 0 0
            0 1 0 0 0
            0 0 1 0 0
            1.15 1.25 1.15 0 -0.26" />
        </filter>
        <filter id="chromaRemoveWhite" color-interpolation-filters="sRGB">
          <feColorMatrix type="matrix" values="
            1 0 0 0 0
            0 1 0 0 0
            0 0 1 0 0
            -1.6 -2.6 -8.4 0 10.65" />
        </filter>
        <!-- Optionaler Magenta-Chroma-Key (#FF00FF): löscht grelles Magenta komplett und bewahrt Schwarz, Weiß & Braun zu 100%! -->
        <filter id="chromaRemoveMagenta" color-interpolation-filters="sRGB">
          <feColorMatrix type="matrix" values="
            1 0 0 0 0
            0 1 0 0 0
            0 0 1 0 0
            -14 28 -14 0 18.2" />
          <feColorMatrix type="matrix" values="
            1 0 0 0 0
            0 1 0 0 0
            0 0 1 0 0
            0 0 0 1 0" />
        </filter>
      </defs>
    </svg>
  `;
  if (document.body) document.body.appendChild(wrap);
  else window.addEventListener('DOMContentLoaded', () => document.body.appendChild(wrap));
})();

window.getCurrentCameraTransform = function() {
  const rawPitch = (window.camera && Number.isFinite(camera.pitch)) ? camera.pitch : 0.62;
  const tilt = Math.max(0.52, Math.min(0.88, rawPitch));
  const orbitOff = (window.camera && Number.isFinite(camera.orbitOffset)) ? camera.orbitOffset : 0;
  const rot = -orbitOff;
  const heading = (window.player && Number.isFinite(player.angle)) ? player.angle : 0;
  return { isShoulder: false, pitch: tilt, tilt, tiltInv: 1 / tilt, rot, heading, zoomMult: 1.0 };
};

window.getWorldUpOffset25D = function(wz = 0) {
  if (!wz) return [0, 0];
  const ct = getCurrentCameraTransform();
  const heightProj = Math.max(0.32, 1.0 - Math.max(0, (ct.tilt - 0.62) * 1.50));
  const len = wz * heightProj * ct.tiltInv;
  return [-Math.sin(ct.rot) * len, -Math.cos(ct.rot) * len];
};

window.applyUprightBillboardTransform = function(ctx, wx, wy, flipX = false, wz = 0) {
  const ct = getCurrentCameraTransform();
  const [upX, upY] = getWorldUpOffset25D(wz);
  ctx.translate(wx + upX, wy + upY);
  if (ct.rot !== 0) ctx.rotate(-ct.rot);
  ctx.scale(flipX ? -1 : 1, ct.tiltInv);
  return { visible: true, scale: 1 };
};

window.projectShip3DPoint = function(ship, lx, ly, h = 0) {
  const cosA = Math.cos(ship.angle), sinA = Math.sin(ship.angle);
  const wx = ship.x + lx * cosA - ly * sinA;
  const wy = ship.y + lx * sinA + ly * cosA;
  if (h === 0) return [wx, wy];
  const [upX, upY] = getWorldUpOffset25D(h);
  return [wx + upX, wy + upY];
};

// ============================================================================
// HINTERGRUND-FREISTELLER & SUB-ZONEN-EXTRACTOR
// ============================================================================
window.chromaCleanBlackOrWhiteToCanvas = function(rawImg, knownWhiteBg = false, softWaterAlpha = false, knownMagentaBg = false) {
  const W = rawImg.naturalWidth || rawImg.width;
  const H = rawImg.naturalHeight || rawImg.height;
  const tmp = document.createElement('canvas');
  tmp.width = W;
  tmp.height = H;
  const tctx = tmp.getContext('2d', { willReadFrequently: true });

  try {
    tctx.drawImage(rawImg, 0, 0);
    const imgData = tctx.getImageData(0, 0, W, H);
    const d = imgData.data;

    let whiteCorners = 0, magentaCorners = 0;
    const corners = [0, (W - 1) * 4, ((H - 1) * W) * 4, ((H - 1) * W + (W - 1)) * 4];
    for (const ci of corners) {
      if (d[ci] > 215 && d[ci + 1] > 215 && d[ci + 2] > 215) whiteCorners++;
      if (d[ci] > 190 && d[ci + 1] < 65 && d[ci + 2] > 190) magentaCorners++;
    }
    const isMagenta = magentaCorners >= 2 || knownMagentaBg;
    const isWhite   = !isMagenta && (whiteCorners >= 2 || knownWhiteBg);

    if (isMagenta) {
      // Magenta-Chroma-Key (#FF00FF) inkl. Despill gegen violette Randsäume!
      for (let i = 0; i < d.length; i += 4) {
        const r = d[i], g = d[i + 1], b = d[i + 2];
        const magExcess = Math.min(r, b) - g;
        if (magExcess > 105 && r > 135 && b > 135) {
          d[i + 3] = 0;
        } else if (magExcess > 55 && r > 95 && b > 95) {
          const keep = 1 - ((magExcess - 55) / 50);
          d[i + 3] = Math.round(Math.max(0, Math.min(1, keep)) * 255);
          // Violettstich an der Kante neutralisieren (Despill)
          d[i]     = Math.min(r, g + 35);
          d[i + 2] = Math.min(b, g + 35);
        }
      }
    } else if (isWhite) {
      for (let i = 0; i < d.length; i += 4) {
        const r = d[i], g = d[i + 1], b = d[i + 2];
        const minC = Math.min(r, g, b), maxC = Math.max(r, g, b);
        const sat = maxC - minC;
        if (minC > 235 || (minC > 195 && sat < 16)) d[i + 3] = 0;
        else if (minC > 175 && sat < 22) d[i + 3] = Math.round(((210 - minC) / 35) * 200);
      }
    } else if (softWaterAlpha) {
      for (let i = 0; i < d.length; i += 4) {
        const maxC = Math.max(d[i], d[i + 1], d[i + 2]);
        if (maxC < 18) d[i + 3] = 0;
        else if (maxC < 105) d[i + 3] = Math.round(((maxC - 18) / 87) * 255);
      }
    } else {
      // Scharfer #000000-Freisteller: entfernt ausschließlich reines Hintergrundschwarz (maxC <= 13),
      // sodass dunkle Dreispitze, Stiefel, Hosen, Schatten & schwarze Konturen zu 100% blickdicht bleiben!
      for (let i = 0; i < d.length; i += 4) {
        const r = d[i], g = d[i + 1], b = d[i + 2];
        const maxC = Math.max(r, g, b);
        if (maxC <= 11) d[i + 3] = 0;
        else if (maxC < 20) d[i + 3] = Math.round(((maxC - 11) / 9) * 255);
      }
    }
    tctx.putImageData(imgData, 0, 0);
    return { canvas: tmp, ctx: tctx, tainted: false };
  } catch (secErr) {
    // file:/// Sicherheits-Fallback (CORS tainted canvas -> nutzt GPU-SVG-Filter!)
    const gpuCnv = document.createElement('canvas');
    gpuCnv.width = W;
    gpuCnv.height = H;
    const gctx = gpuCnv.getContext('2d');
    const srcLower = String(rawImg.src || '').toLowerCase();
    const useMag = knownMagentaBg || srcLower.includes('_mag');
    gctx.save();
    gctx.filter = useMag
      ? 'url(#chromaRemoveMagenta)'
      : (knownWhiteBg
          ? 'url(#chromaRemoveWhite)'
          : (softWaterAlpha ? 'url(#chromaRemoveBlackSoftWater)' : 'url(#chromaRemoveBlack)'));
    gctx.drawImage(rawImg, 0, 0);
    gctx.restore();
    return { canvas: gpuCnv, ctx: gctx, tainted: true };
  }
};

window.extractTightSprite = function(srcCanvas, srcCtx, rx, ry, rw, rh, targetW, targetH, padRatio = 0.03, isTainted = false) {
  const sx = Math.max(0, Math.floor(rx));
  const sy = Math.max(0, Math.floor(ry));
  const sw = Math.min(srcCanvas.width - sx, Math.floor(rw));
  const sh = Math.min(srcCanvas.height - sy, Math.floor(rh));
  if (sw <= 4 || sh <= 4) return null;

  const out = document.createElement('canvas');
  out.width = targetW;
  out.height = targetH;
  const octx = out.getContext('2d');

  if (!isTainted) {
    try {
      const sub = srcCtx.getImageData(sx, sy, sw, sh).data;
      let minX = sw, maxX = -1, minY = sh, maxY = -1;
      for (let y = 3; y < sh - 3; y++) {
        for (let x = 3; x < sw - 3; x++) {
          if (sub[(y * sw + x) * 4 + 3] > 32) {
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
          }
        }
      }
      if (maxX > minX + 4 && maxY > minY + 4) {
        const bw = maxX - minX + 1, bh = maxY - minY + 1;
        const padX = targetW * padRatio, padY = targetH * padRatio;
        octx.drawImage(srcCanvas, sx + minX, sy + minY, bw, bh, padX, padY, targetW - padX * 2, targetH - padY * 2);
        return out;
      }
    } catch (e) {}
  }

  const cropX = sw * 0.04, cropY = sh * 0.04;
  octx.drawImage(srcCanvas, sx + cropX, sy + cropY, sw - cropX * 2, sh - cropY * 2, 0, 0, targetW, targetH);
  return out;
};

window.extractEdgeToEdgeSubZone = function(srcImgOrCanvas, cellX, cellY, cellW, cellH, u0, v0, u1, v1, targetW, targetH, rotate90 = false) {
  const sx = cellX + cellW * u0;
  const sy = cellY + cellH * v0;
  const sw = Math.max(4, cellW * (u1 - u0));
  const sh = Math.max(4, cellH * (v1 - v0));

  const out = document.createElement('canvas');
  out.width = targetW;
  out.height = targetH;
  const octx = out.getContext('2d');

  if (rotate90) {
    octx.save();
    octx.translate(targetW * 0.5, targetH * 0.5);
    octx.rotate(Math.PI * 0.5);
    octx.drawImage(srcImgOrCanvas, sx, sy, sw, sh, -targetH * 0.5, -targetW * 0.5, targetH, targetW);
    octx.restore();
  } else {
    octx.drawImage(srcImgOrCanvas, sx, sy, sw, sh, 0, 0, targetW, targetH);
  }
  return out;
};

// ============================================================================
// 1. SCHIFFS-, KRÄHENNEST-, FLAGGEN-, SEGEL- & CREW-ATLANTEN
// ============================================================================
window.SHIP_COMPONENTS_ATLAS = { classes: {}, tintedCache: {} };

const SHIP_SHEET_LAYOUTS = {
  standard2: { d1: [0.01, 0.20], d2: [0.20, 0.40], sRows: [[0.42, 0.59], [0.59, 0.77]], st: [0.77, 0.99] },
  standard3: { d1: [0.01, 0.20], d2: [0.20, 0.39], sRows: [[0.40, 0.52], [0.52, 0.64], [0.64, 0.76]], st: [0.76, 0.99] },
  standard4: { d1: [0.01, 0.18], d2: [0.18, 0.36], sRows: [[0.36, 0.46], [0.46, 0.56], [0.56, 0.66], [0.66, 0.76]], st: [0.76, 0.99] }
};

const HULL_FACTION_TINTS = {
  player:      { trim: 'rgba(212, 175, 55, 0.16)' },
  spain:       { trim: 'rgba(185, 28, 28, 0.24)' },
  england:     { trim: 'rgba(234, 179, 8, 0.18)' },
  france:      { trim: 'rgba(29, 78, 216, 0.25)' },
  netherlands: { trim: 'rgba(21, 128, 61, 0.22)' },
  denmark:     { trim: 'rgba(220, 38, 38, 0.22)' },
  pirates:     { trim: 'rgba(17, 24, 39, 0.30)' },
  escort:      { trim: 'rgba(56, 189, 248, 0.20)' },
  ghost:       { trim: 'rgba(16, 185, 129, 0.10)' }
};

(function initShipComponentSheets() {
  const shipConfigs = {
    sloop:          { file: 'tex_ship_sloop',          whiteBg: false, layout: 'standard2' },
    brigantine:     { file: 'tex_ship_brigantine',     whiteBg: false, layout: 'standard2' },
    flute:          { file: 'tex_ship_flute',          whiteBg: false, layout: 'standard4' },
    corvette:       { file: 'tex_ship_corvette',       whiteBg: false, layout: 'standard3' },
    frigate:        { file: 'tex_ship_frigate',        whiteBg: false, layout: 'standard3' },
    galleon:        { file: 'tex_ship_galleon',        whiteBg: false, layout: 'standard2' },
    manowar:        { file: 'tex_ship_manowar',        whiteBg: false, layout: 'standard3' },
    phantom_sloop:  { file: 'tex_ship_phantom_sloop',  whiteBg: false, layout: 'standard2' },
    dread_dutchman: { file: 'tex_ship_dread_dutchman', whiteBg: false, layout: 'standard2' },
    ghostship:      { file: 'tex_ship_dread_dutchman', whiteBg: false, layout: 'standard2' }
  };

  function parseComponentSheet(rawImg, cfg) {
    const cleaned = chromaCleanBlackOrWhiteToCanvas(rawImg, cfg.whiteBg);
    const cnv = cleaned.canvas, cctx = cleaned.ctx, tainted = cleaned.tainted;
    const W = cnv.width, H = cnv.height;
    const lay = SHIP_SHEET_LAYOUTS[cfg.layout] || SHIP_SHEET_LAYOUTS.standard2;

    const deckRects = [
      [0,       H * lay.d1[0], W * 0.5, H * (lay.d1[1] - lay.d1[0])],
      [W * 0.5, H * lay.d1[0], W * 0.5, H * (lay.d1[1] - lay.d1[0])],
      [0,       H * lay.d2[0], W * 0.5, H * (lay.d2[1] - lay.d2[0])],
      [W * 0.5, H * lay.d2[0], W * 0.5, H * (lay.d2[1] - lay.d2[0])]
    ];

    let sideRects;
    if (lay.sRows.length === 2) {
      const r0 = lay.sRows[0], r1 = lay.sRows[1];
      sideRects = [
        [0,       H * r0[0], W * 0.5, H * (r0[1] - r0[0])],
        [W * 0.5, H * r0[0], W * 0.5, H * (r0[1] - r0[0])],
        [0,       H * r1[0], W * 0.5, H * (r1[1] - r1[0])],
        [W * 0.5, H * r1[0], W * 0.5, H * (r1[1] - r1[0])]
      ];
    } else {
      const rFirst = lay.sRows[0];
      const rMid   = lay.sRows[Math.min(1, lay.sRows.length - 1)];
      const rLast  = lay.sRows[lay.sRows.length - 1];
      sideRects = [
        [0,       H * rFirst[0], W * 0.5, H * (rFirst[1] - rFirst[0])],
        [W * 0.5, H * rFirst[0], W * 0.5, H * (rFirst[1] - rFirst[0])],
        [W * 0.5, H * rMid[0],   W * 0.5, H * (rMid[1] - rMid[0])],
        [W * 0.5, H * rLast[0],  W * 0.5, H * (rLast[1] - rLast[0])]
      ];
    }

    const stH = H * (lay.st[1] - lay.st[0]), stY = H * lay.st[0];
    const sternRects = [
      [0,        stY, W * 0.25, stH],
      [W * 0.25, stY, W * 0.25, stH],
      [W * 0.50, stY, W * 0.25, stH],
      [W * 0.75, stY, W * 0.25, stH]
    ];

    const extractCleanShipPart = (rx, ry, rw, rh, targetW, targetH, padRatio, trimDeckBowsprit) => {
      const sx = Math.max(0, Math.floor(rx)), sy = Math.max(0, Math.floor(ry));
      const sw = Math.min(W - sx, Math.floor(rw)), sh = Math.min(H - sy, Math.floor(rh));
      if (sw <= 4 || sh <= 4) return null;

      if (!tainted) {
        try {
          const tmp = document.createElement('canvas');
          tmp.width = sw; tmp.height = sh;
          const tctx = tmp.getContext('2d', { willReadFrequently: true });
          tctx.drawImage(rawImg, sx, sy, sw, sh, 0, 0, sw, sh);
          const imgD = tctx.getImageData(0, 0, sw, sh);
          const d = imgD.data;
          const visited = new Uint8Array(sw * sh);
          const queue = new Int32Array(sw * sh);
          let qHead = 0, qTail = 0;

          let whiteCorners = 0;
          for (const [cx, cy] of [[1, 1], [sw - 2, 1], [1, sh - 2], [sw - 2, sh - 2]]) {
            const ci = (cy * sw + cx) * 4;
            if (d[ci] > 210 && d[ci + 1] > 210 && d[ci + 2] > 210) whiteCorners++;
          }
          const isWhite = cfg.whiteBg || whiteCorners >= 2;

          const isBgPixel = (pIdx) => {
            const i = pIdx * 4;
            const r = d[i], g = d[i + 1], b = d[i + 2];
            const minC = Math.min(r, g, b), maxC = Math.max(r, g, b);
            if (isWhite) return minC > 224 || (minC > 176 && (maxC - minC) < 24);
            // Streng auf echtes #000000-Hintergrundschwarz begrenzen, damit schwarze Berghölzer/Stückpforten & dunkle Unterwasserrümpfe zu 100% opak bleiben!
            return maxC < 12 || (maxC < 19 && (maxC - minC) < 7);
          };

          const enqueueIfBg = (px, py) => {
            if (px < 0 || px >= sw || py < 0 || py >= sh) return;
            const pIdx = py * sw + px;
            if (visited[pIdx]) return;
            if (isBgPixel(pIdx)) { visited[pIdx] = 1; queue[qTail++] = pIdx; }
          };

          for (let x = 0; x < sw; x++) { enqueueIfBg(x, 0); enqueueIfBg(x, sh - 1); }
          for (let y = 0; y < sh; y++) { enqueueIfBg(0, y); enqueueIfBg(sw - 1, y); }

          while (qHead < qTail) {
            const cur = queue[qHead++];
            d[cur * 4 + 3] = 0;
            const cx = cur % sw, cy = (cur / sw) | 0;
            if (cx > 0) enqueueIfBg(cx - 1, cy);
            if (cx + 1 < sw) enqueueIfBg(cx + 1, cy);
            if (cy > 0) enqueueIfBg(cx, cy - 1);
            if (cy + 1 < sh) enqueueIfBg(cx, cy + 1);
          }

          for (let y = 1; y < sh - 1; y++) {
            for (let x = 1; x < sw - 1; x++) {
              const pIdx = y * sw + x;
              if (visited[pIdx]) continue;
              if (visited[pIdx - 1] || visited[pIdx + 1] || visited[pIdx - sw] || visited[pIdx + sw]) {
                const i = pIdx * 4;
                const minC = Math.min(d[i], d[i + 1], d[i + 2]), maxC = Math.max(d[i], d[i + 1], d[i + 2]);
                if (isWhite && minC > 155 && (maxC - minC) < 30) d[i + 3] = 150;
                else if (!isWhite && maxC < 22 && (maxC - minC) < 8) d[i + 3] = 175;
              }
            }
          }
          tctx.putImageData(imgD, 0, 0);

          let minX = sw, maxX = -1, minY = sh, maxY = -1;
          const colHeights = new Int16Array(sw);
          let maxColH = 0;
          for (let x = 2; x < sw - 2; x++) {
            let cH = 0;
            for (let y = 2; y < sh - 2; y++) {
              if (d[(y * sw + x) * 4 + 3] > 40) {
                cH++;
                if (x < minX) minX = x;
                if (x > maxX) maxX = x;
                if (y < minY) minY = y;
                if (y > maxY) maxY = y;
              }
            }
            colHeights[x] = cH;
            if (cH > maxColH) maxColH = cH;
          }

          if (trimDeckBowsprit && maxColH > 12 && maxX > minX + 20) {
            const thresh = (trimDeckBowsprit === 'side') ? (maxColH * 0.14) : (maxColH * 0.18);
            let hullBowX = maxX;
            while (hullBowX > minX + 30 && colHeights[hullBowX] < thresh) hullBowX--;
            maxX = Math.min(maxX, hullBowX + 2);
          }

          if (maxX > minX + 6 && maxY > minY + 6) {
            const out = document.createElement('canvas');
            out.width = targetW; out.height = targetH;
            const octx = out.getContext('2d');
            const padX = targetW * padRatio, padY = targetH * padRatio;
            octx.drawImage(tmp, minX, minY, maxX - minX + 1, maxY - minY + 1, padX, padY, targetW - padX * 2, targetH - padY * 2);
            return out;
          }
        } catch (e) {}
      }

      const effW = trimDeckBowsprit ? rw * 0.91 : rw;
      return extractTightSprite(cnv, cctx, rx, ry, effW, rh, targetW, targetH, padRatio, tainted);
    };

    return {
      loaded: true,
      decks:  deckRects.map(([rx, ry, rw, rh])  => extractCleanShipPart(rx, ry, rw, rh, 256, 96, 0.012, true)),
      sides:  sideRects.map(([rx, ry, rw, rh])  => extractCleanShipPart(rx, ry, rw, rh, 256, 88, 0.012, 'side')),
      sterns: sternRects.map(([rx, ry, rw, rh]) => extractCleanShipPart(rx, ry, rw, rh, 112, 112, 0.025, false))
    };
  }

  for (const [clsKey, cfg] of Object.entries(shipConfigs)) {
    const exts = [`${cfg.file}.jpg`, `${cfg.file}.jpeg`, `${cfg.file}.png`, `${cfg.file}.webp`];
    let tryIdx = 0;
    const img = new Image();
    img.onload = () => {
      const runParse = () => { window.SHIP_COMPONENTS_ATLAS.classes[clsKey] = parseComponentSheet(img, cfg); };
      if (document.getElementById('gpuChromaSvgDefs')) runParse(); else setTimeout(runParse, 30);
    };
    img.onerror = () => { tryIdx++; if (tryIdx < exts.length) img.src = exts[tryIdx]; };
    img.src = exts[0];
  }
})();

window.getShipComponentSprite = function(clsKey, partName, dmgStage, variantKey, isGhost) {
  const atlas = window.SHIP_COMPONENTS_ATLAS;
  let targetCls = clsKey || 'sloop';
  if (isGhost && targetCls !== 'phantom_sloop' && targetCls !== 'dread_dutchman' && targetCls !== 'ghostship') {
    targetCls = (targetCls === 'sloop' || targetCls === 'brigantine') ? 'phantom_sloop' : 'dread_dutchman';
  }
  const entry = atlas.classes[targetCls] || atlas.classes.sloop;
  if (!entry || !entry.loaded) return null;

  const dIdx = Math.max(0, Math.min(3, dmgStage | 0));
  const baseSpr = entry[partName] && entry[partName][dIdx];
  if (!baseSpr) return null;
  if (isGhost || partName === 'decks') return baseSpr;

  const vKey = HULL_FACTION_TINTS[variantKey] ? variantKey : 'pirates';
  const cKey = `${targetCls}_${partName}_${dIdx}_${vKey}`;
  if (atlas.tintedCache[cKey]) return atlas.tintedCache[cKey];

  const out = document.createElement('canvas');
  out.width = baseSpr.width; out.height = baseSpr.height;
  const octx = out.getContext('2d');
  octx.drawImage(baseSpr, 0, 0);
  const tint = HULL_FACTION_TINTS[vKey];
  if (tint) {
    octx.globalCompositeOperation = 'source-atop';
    octx.fillStyle = tint.trim;
    octx.fillRect(0, 0, out.width, out.height * 0.55);
  }
  atlas.tintedCache[cKey] = out;
  return out;
};

window.CROWSNEST_ATLAS = { loaded: false, cells: {}, fallbacks: {} };
(function initCrowsnestSheet() {
  const types = ['small', 'warship', 'ghost'];
  // Edler 2.5D-Mastkorb-Fallback (mit Saling-Balken, Korbreling & Stützstreben – niemals unten abgeschnitten!)
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 4; c++) {
      const tName = types[r];
      const isGh = tName === 'ghost';
      const isWar = tName === 'warship';
      const fc = document.createElement('canvas');
      fc.width = 68; fc.height = 64;
      const fx = fc.getContext('2d');
      const cx = 34, cy = 32;

      // Untere Saling-Stützstreben (Trestletrees / Knaggen) zum Mast
      fx.strokeStyle = isGh ? '#0f766e' : '#261408';
      fx.lineWidth = 2.6;
      fx.beginPath();
      fx.moveTo(cx - 14, cy + 8); fx.lineTo(cx - 4, cy + 22);
      fx.moveTo(cx + 14, cy + 8); fx.lineTo(cx + 4, cy + 22);
      fx.moveTo(cx, cy + 9);       fx.lineTo(cx, cy + 23);
      fx.stroke();

      // Korb-Korpus (nach unten konisch zulaufender 2.5D-Holzkorb)
      const topW = isWar ? 22 : 18, botW = isWar ? 15 : 12.5, basketH = 14;
      const grad = fx.createLinearGradient(cx - topW, 0, cx + topW, 0);
      if (isGh) {
        grad.addColorStop(0, '#042f2e'); grad.addColorStop(0.5, '#115e59'); grad.addColorStop(1, '#022c22');
      } else if (isWar) {
        grad.addColorStop(0, '#3b1d0a'); grad.addColorStop(0.5, '#7c4722'); grad.addColorStop(1, '#291306');
      } else {
        grad.addColorStop(0, '#42230e'); grad.addColorStop(0.5, '#8b5a2b'); grad.addColorStop(1, '#2e1708');
      }
      fx.fillStyle = grad;
      fx.strokeStyle = isGh ? '#34d399' : (isWar ? '#d4af37' : '#1c0f06');
      fx.lineWidth = 1.8;
      fx.beginPath();
      fx.moveTo(cx - topW, cy - 5);
      fx.quadraticCurveTo(cx, cy + 1, cx + topW, cy - 5);
      fx.lineTo(cx + botW, cy + basketH - 4);
      fx.quadraticCurveTo(cx, cy + basketH + 2, cx - botW, cy + basketH - 4);
      fx.closePath();
      fx.fill(); fx.stroke();

      // Obere Korbreling-Öffnung (dunkler Innenboden + umlaufender Kranz)
      fx.fillStyle = isGh ? '#021f1a' : '#1a0d05';
      fx.beginPath();
      fx.ellipse(cx, cy - 5, topW, 5.2, 0, 0, Math.PI * 2);
      fx.fill();
      fx.strokeStyle = isGh ? '#6ee7b7' : (isWar ? '#eab308' : '#a16207');
      fx.lineWidth = 2.0;
      fx.stroke();

      window.CROWSNEST_ATLAS.fallbacks[`${tName}_${c}`] = fc;
    }
  }

  const exts = ['tex_crowsnests.jpg', 'tex_crowsnests.jpeg', 'tex_crowsnests.png', 'tex_crowsnests.webp'];
  let idx = 0;
  const img = new Image();
  img.onload = () => {
    const build = () => {
      const cleaned = chromaCleanBlackOrWhiteToCanvas(img, true);
      const cw = cleaned.canvas.width / 4, ch = cleaned.canvas.height / 3;
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 4; c++) {
          // Volle Zellenhöhe (ch * 0.95 statt 0.70!) + großzügiger Randabstand, damit Unterboden & Streben komplett erhalten bleiben!
          window.CROWSNEST_ATLAS.cells[`${types[r]}_${c}`] =
            extractTightSprite(cleaned.canvas, cleaned.ctx, c * cw + cw * 0.02, r * ch + ch * 0.02, cw * 0.96, ch * 0.95, 68, 64, 0.06, cleaned.tainted);
        }
      }
      window.CROWSNEST_ATLAS.loaded = true;
    };
    if (document.getElementById('gpuChromaSvgDefs')) build(); else setTimeout(build, 30);
  };
  img.onerror = () => { idx++; if (idx < exts.length) img.src = exts[idx]; };
  img.src = exts[0];
})();

window.getCrowsnestSprite = function(ship, dmgStage, isGhost) {
  const type = isGhost ? 'ghost' : ((ship.cannonsPerSide >= 6 || ship.clsKey === 'galleon' || ship.clsKey === 'manowar') ? 'warship' : 'small');
  const key = `${type}_${Math.max(0, Math.min(3, dmgStage | 0))}`;
  return (window.CROWSNEST_ATLAS.loaded && window.CROWSNEST_ATLAS.cells[key])
    || window.CROWSNEST_ATLAS.fallbacks[key]
    || null;
};

window.FLAG_SPRITE_ATLAS = { loaded: false, cells: {} };
(function initFlagsSheet() {
  const exts = ['tex_flags.jpg', 'tex_flags.jpeg', 'tex_flags.png', 'tex_flags.webp'];
  let idx = 0;
  const img = new Image();
  img.onload = () => {
    const build = () => {
      const cleaned = chromaCleanBlackOrWhiteToCanvas(img, false);
      const cw = cleaned.canvas.width / 4, ch = cleaned.canvas.height / 7;
      const rows = ['england', 'spain', 'france', 'netherlands', 'denmark', 'pirates', 'ghost'];
      for (let r = 0; r < 7; r++) {
        for (let c = 0; c < 4; c++) {
          window.FLAG_SPRITE_ATLAS.cells[`${rows[r]}_${c}`] =
            extractTightSprite(cleaned.canvas, cleaned.ctx, c * cw, r * ch, cw, ch, 84, 54, 0.02, cleaned.tainted);
        }
      }
      window.FLAG_SPRITE_ATLAS.loaded = true;
    };
    if (document.getElementById('gpuChromaSvgDefs')) build(); else setTimeout(build, 30);
  };
  img.onerror = () => { idx++; if (idx < exts.length) img.src = exts[idx]; };
  img.src = exts[0];
})();

window.getAnimatedFlagSprite = function(factionKey, frameIdx, isGhost) {
  if (!window.FLAG_SPRITE_ATLAS.loaded) return null;
  const fk = isGhost ? 'ghost' : (['england', 'spain', 'france', 'netherlands', 'denmark', 'pirates'].includes(factionKey) ? factionKey : 'pirates');
  return window.FLAG_SPRITE_ATLAS.cells[`${fk}_${frameIdx % 4}`] || null;
};

window.SAIL_SPRITE_ATLAS = { loadedPainted: false, paintedCells: {}, cache: {} };
(function initPaintedSailsSheet() {
  const exts = ['tex_sails.jpg', 'tex_sails.jpeg', 'tex_sails.png', 'tex_sails.webp'];
  let idx = 0;
  const img = new Image();
  img.onload = () => {
    const build = () => {
      const cleaned = chromaCleanBlackOrWhiteToCanvas(img, false);
      const cnv = cleaned.canvas, cctx = cleaned.ctx, tainted = cleaned.tainted;
      const cw = cnv.width / 5, ch = cnv.height / 4;
      const rowNames = ['plain', 'spain', 'pirates_black', 'ghost'];

      for (let r = 0; r < 4; r++) {
        for (let c = 0; c < 5; c++) {
          if (c === 0) {
            const rawFurl = extractTightSprite(cnv, cctx, c * cw, r * ch + ch * 0.12, cw, ch * 0.86, 48, 140, 0.02, tainted);
            if (rawFurl) {
              const rotCnv = document.createElement('canvas');
              rotCnv.width = 160; rotCnv.height = 44;
              const rctx = rotCnv.getContext('2d');
              rctx.save(); rctx.translate(80, 22); rctx.rotate(-Math.PI / 2);
              rctx.drawImage(rawFurl, -20, -72, 40, 144); rctx.restore();
              window.SAIL_SPRITE_ATLAS.paintedCells[`${rowNames[r]}_0`] = rotCnv;
            }
          } else {
            const spr = extractTightSprite(cnv, cctx, c * cw, r * ch, cw, ch, 160, 120, 0.02, tainted);
            if (spr) window.SAIL_SPRITE_ATLAS.paintedCells[`${rowNames[r]}_${c}`] = spr;
          }
        }
      }
      window.SAIL_SPRITE_ATLAS.loadedPainted = true;
      window.SAIL_SPRITE_ATLAS.cache = {};
    };
    if (document.getElementById('gpuChromaSvgDefs')) build(); else setTimeout(build, 30);
  };
  img.onerror = () => { idx++; if (idx < exts.length) img.src = exts[idx]; };
  img.src = exts[0];
})();

window.getSailSpriteCanvas = function(styleKey, stage) {
  const key = `${styleKey}_${stage}`;
  if (window.SAIL_SPRITE_ATLAS.cache[key]) return window.SAIL_SPRITE_ATLAS.cache[key];

  if (window.SAIL_SPRITE_ATLAS.loadedPainted) {
    let baseRow = 'plain';
    if (styleKey === 'ghost') baseRow = 'ghost';
    else if (styleKey === 'spain') baseRow = 'spain';
    else if (styleKey === 'pirates' || styleKey === 'pirates_black') baseRow = 'pirates_black';

    const painted = window.SAIL_SPRITE_ATLAS.paintedCells[`${baseRow}_${stage}`];
    if (painted) {
      if (stage === 0 || baseRow !== 'plain' || styleKey === 'plain' || styleKey === 'player' || styleKey === 'escort') {
        window.SAIL_SPRITE_ATLAS.cache[key] = painted;
        return painted;
      }
      const out = document.createElement('canvas');
      out.width = painted.width; out.height = painted.height;
      const octx = out.getContext('2d');
      octx.drawImage(painted, 0, 0);
      octx.save();
      octx.globalCompositeOperation = 'source-atop';
      octx.globalAlpha = stage >= 4 ? 0.38 : 0.62;
      const cx = out.width * 0.5, cy = out.height * 0.52;
      if (styleKey === 'england') {
        octx.fillStyle = '#b91c1c';
        octx.fillRect(cx - 5, cy - 26, 10, 52); octx.fillRect(cx - 28, cy - 5, 56, 10);
      } else if (styleKey === 'france') {
        octx.fillStyle = '#1d4ed8'; octx.beginPath(); octx.arc(cx, cy, 18, 0, Math.PI * 2); octx.fill();
        octx.fillStyle = '#fde047'; octx.beginPath(); octx.moveTo(cx, cy - 12); octx.lineTo(cx + 8, cy + 5); octx.lineTo(cx, cy + 10); octx.lineTo(cx - 8, cy + 5); octx.closePath(); octx.fill();
      } else if (styleKey === 'netherlands') {
        octx.fillStyle = '#ea580c'; octx.fillRect(0, 14, out.width, 14);
        octx.fillStyle = '#1d4ed8'; octx.fillRect(0, out.height - 28, out.width, 14);
      } else if (styleKey === 'denmark') {
        octx.fillStyle = '#b91c1c'; octx.beginPath(); octx.arc(cx, cy, 19, 0, Math.PI * 2); octx.fill();
        octx.fillStyle = '#f8fafc'; octx.fillRect(cx - 3.5, cy - 19, 7, 38); octx.fillRect(cx - 19, cy - 3.5, 38, 7);
      }
      octx.restore();
      window.SAIL_SPRITE_ATLAS.cache[key] = out;
      return out;
    }
  }

  const w = 160, h = stage === 0 ? 44 : 120;
  const cnv = document.createElement('canvas');
  cnv.width = w; cnv.height = h;
  const sctx = cnv.getContext('2d');
  const isGhost = styleKey === 'ghost';

  if (stage === 0) {
    sctx.fillStyle = isGhost ? 'rgba(52, 211, 153, 0.65)' : '#e7dcc6';
    sctx.strokeStyle = isGhost ? '#6ee7b7' : '#3a2412'; sctx.lineWidth = 1.6;
    for (let b = 0; b < 5; b++) {
      sctx.beginPath(); sctx.ellipse(30 + b * 26, 22, 15, 7, 0, 0, Math.PI * 2); sctx.fill(); sctx.stroke();
    }
    window.SAIL_SPRITE_ATLAS.cache[key] = cnv;
    return cnv;
  }

  const grad = sctx.createLinearGradient(0, 10, w, h);
  grad.addColorStop(0, isGhost ? 'rgba(110, 231, 183, 0.72)' : '#fbf6ea');
  grad.addColorStop(0.55, isGhost ? 'rgba(52, 211, 153, 0.58)' : '#efe2c6');
  grad.addColorStop(1, isGhost ? 'rgba(6, 95, 70, 0.65)' : '#cbb489');
  sctx.fillStyle = grad;
  sctx.strokeStyle = isGhost ? '#6ee7b7' : '#4a3219'; sctx.lineWidth = 2;
  sctx.beginPath();
  sctx.moveTo(14, 10); sctx.lineTo(w - 14, 10);
  sctx.quadraticCurveTo(w + 2, h * 0.56, w - 16, h - 12);
  sctx.quadraticCurveTo(w * 0.5, h + 6, 16, h - 12);
  sctx.quadraticCurveTo(-2, h * 0.56, 14, 10);
  sctx.closePath(); sctx.fill(); sctx.stroke();
  window.SAIL_SPRITE_ATLAS.cache[key] = cnv;
  return cnv;
};

// ============================================================================
// WELTKARTEN-CREW-ATLANTEN (8 Spalten × 4 Zeilen im 2:1-Format, #000000 Alpha!)
//   - Zeile 0 (Kapitän & Steuermann): 0=Idle, 1..3=Gang A/B/C, 4=Fernrohr, 5=Steuerrad, 6=Säbel-Kommando, 7=Pistole
//   - Zeile 1 (Deckmatrose):          0=Idle, 1..4=Laufschritt A..D, 5..6=Tauziehen hoch/tief, 7=Kiste/Fass tragen
//   - Zeile 2 (Seesoldat & Ausguck):  0=Wache, 1..3=Patrouille A/B/C, 4=Krähennest-Ausguck, 5=Zielen, 6=Feuer, 7=Nachladen
//   - Zeile 3 (Kanonier & Zimmermann):0..1=Pulverkübel A/B, 2..3=Wischer vor/zurück, 4=Lunte zünden, 5..6=Hämmern, 7=Löscheimer!
//   (Rückwärtskompatibel: erkennt alte 1:1-4×4-Bögen automatisch und mapt sie verlustfrei auf das 8×4-Layout!)
// ============================================================================
window.FACTION_CREW_SHEETS = { cellW: 96, cellH: 96, cols: 8, rows: 4, sheets: {}, fallbackCanvas: null };
(function initFactionCrewSheets() {
  const cw = 96, ch = 96;
  const fb = document.createElement('canvas');
  fb.width = cw * 8; fb.height = ch * 4;
  const fctx = fb.getContext('2d');
  const fbColors = ['#dc2626', '#2563eb', '#16a34a', '#eab308'];
  const fbSashes = ['#facc15', '#ef4444', '#fde047', '#dc2626'];
  const fbHats   = ['#111827', '#dc2626', '#1e293b', '#78350f'];

  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 8; c++) {
      const ox = c * cw + cw * 0.5, oy = r * ch + ch * 0.86;
      const walkPhase = Math.sin((c / 4) * Math.PI * 2);
      const stride = (c >= 1 && c <= 4) ? Math.round(walkPhase * 7) : ((c % 2 === 0) ? -3 : 3);
      const lean = (r === 1 && c === 6) ? -5 : ((r === 3 && c >= 2) ? 4 : 0);

      fctx.save();
      fctx.translate(ox + lean, oy);
      fctx.fillStyle = 'rgba(0,0,0,0.45)';
      fctx.beginPath(); fctx.ellipse(0, 0, 15, 6.5, 0, 0, Math.PI * 2); fctx.fill();

      fctx.strokeStyle = '#1e3a8a'; fctx.lineWidth = 7.5; fctx.lineCap = 'round';
      fctx.beginPath();
      fctx.moveTo(-5, -22); fctx.lineTo(-5 + stride, -3);
      fctx.moveTo(5, -22);  fctx.lineTo(5 - stride, -3);
      fctx.stroke();

      fctx.fillStyle = fbColors[r]; fctx.strokeStyle = '#090d16'; fctx.lineWidth = 3.2;
      fctx.beginPath(); fctx.roundRect(-14, -53, 28, 29, 6); fctx.fill(); fctx.stroke();
      if (r === 1) {
        fctx.fillStyle = '#f8fafc';
        fctx.fillRect(-12, -48, 24, 5); fctx.fillRect(-12, -38, 24, 5);
      }
      fctx.fillStyle = fbSashes[r]; fctx.fillRect(-13, -30, 26, 5);

      fctx.fillStyle = '#f1b880';
      fctx.beginPath(); fctx.arc(0, -63, 9.5, 0, Math.PI * 2); fctx.fill(); fctx.stroke();
      fctx.fillStyle = fbHats[r];
      fctx.beginPath(); fctx.moveTo(-17, -66); fctx.lineTo(0, -78); fctx.lineTo(17, -66); fctx.closePath(); fctx.fill();

      // Kompakte Aktions-Requisiten im Fallback
      if (r === 0 && c === 4) {
        fctx.strokeStyle = '#fbbf24'; fctx.lineWidth = 3.5;
        fctx.beginPath(); fctx.moveTo(6, -61); fctx.lineTo(24, -63); fctx.stroke();
      } else if (r === 0 && c === 6) {
        fctx.strokeStyle = '#e2e8f0'; fctx.lineWidth = 3;
        fctx.beginPath(); fctx.moveTo(10, -44); fctx.lineTo(24, -68); fctx.stroke();
      } else if ((r === 1 && c === 7) || (r === 3 && c <= 1)) {
        fctx.fillStyle = r === 3 ? '#991b1b' : '#92400e';
        fctx.fillRect(4, -46, 16, 14);
      } else if (r === 2 && c >= 5) {
        fctx.strokeStyle = '#78350f'; fctx.lineWidth = 3.5;
        fctx.beginPath(); fctx.moveTo(2, -42); fctx.lineTo(28, -45); fctx.stroke();
        if (c === 6) {
          fctx.fillStyle = '#fde047';
          fctx.beginPath(); fctx.arc(31, -45, 5, 0, Math.PI * 2); fctx.fill();
        }
      } else if (r === 3 && c === 7) {
        fctx.fillStyle = '#38bdf8';
        fctx.beginPath(); fctx.arc(14, -34, 7, 0, Math.PI * 2); fctx.fill();
      }
      fctx.restore();
    }
  }
  window.FACTION_CREW_SHEETS.fallbackCanvas = fb;

  // Mapping für ältere 4×4-Bögen auf das neue 8-Spalten-Schema, falls einzelne Dateien noch 1:1 sind
  const legacy4To8ColMap = [
    [0, 0, 1, 0, 2, 0, 3, 2],
    [0, 0, 1, 0, 1, 2, 2, 3],
    [0, 0, 1, 0, 1, 2, 3, 2],
    [3, 1, 2, 3, 2, 0, 1, 3]
  ];

  const factions = ['england', 'spain', 'france', 'netherlands', 'denmark', 'pirates', 'ghost'];
  for (const fk of factions) {
    const exts = [`crew_${fk}.jpg`, `crew_${fk}.jpeg`, `crew_${fk}.png`, `crew_${fk}.webp`];
    let tryIdx = 0;
    const img = new Image();
    img.onload = () => {
      const build = () => {
        const cleaned = chromaCleanBlackOrWhiteToCanvas(img, false);
        const iw = cleaned.canvas.width, ih = cleaned.canvas.height;
        const is8x4 = (iw / Math.max(1, ih)) >= 1.45;
        const srcCols = is8x4 ? 8 : 4;
        const srcW = iw / srcCols, srcH = ih / 4;

        const out = document.createElement('canvas');
        out.width = cw * 8; out.height = ch * 4;
        const octx = out.getContext('2d');
        octx.save();
        octx.filter = fk === 'ghost'
          ? 'saturate(1.32) contrast(1.14) brightness(1.06)'
          : 'saturate(1.36) contrast(1.15) brightness(1.04)';

        if (is8x4) {
          // Feste Zellen-Geometrie für die neuen 8×4-Sheets -> 0% Fußlinien-Springen beim Laufen/Tauziehen!
          const padX = srcW * 0.025, padY = srcH * 0.025;
          for (let r = 0; r < 4; r++) {
            for (let c = 0; c < 8; c++) {
              // Doppel-Draw verstärkt feine halbtransparente Kantenpixel auf volle 100% Deckkraft!
              octx.drawImage(
                cleaned.canvas,
                c * srcW + padX, r * srcH + padY, srcW - padX * 2, srcH - padY * 2,
                c * cw + 2, r * ch + 2, cw - 4, ch - 4
              );
              octx.drawImage(
                cleaned.canvas,
                c * srcW + padX, r * srcH + padY, srcW - padX * 2, srcH - padY * 2,
                c * cw + 2, r * ch + 2, cw - 4, ch - 4
              );
            }
          }
        } else {
          const extracted4 = [[], [], [], []];
          for (let r = 0; r < 4; r++) {
            for (let c = 0; c < 4; c++) {
              extracted4[r][c] = extractTightSprite(cleaned.canvas, cleaned.ctx, c * srcW, r * srcH, srcW, srcH, cw, ch, 0.05, cleaned.tainted);
            }
            for (let c8 = 0; c8 < 8; c8++) {
              const spr = extracted4[r][legacy4To8ColMap[r][c8]];
              if (spr) octx.drawImage(spr, c8 * cw, r * ch);
            }
          }
        }
        octx.restore();
        window.FACTION_CREW_SHEETS.sheets[fk] = { canvas: out, cellW: cw, cellH: ch, cols: 8, rows: 4, isNative8x4: is8x4, loaded: true };
      };
      if (document.getElementById('gpuChromaSvgDefs')) build(); else setTimeout(build, 30);
    };
    img.onerror = () => { tryIdx++; if (tryIdx < exts.length) img.src = exts[tryIdx]; };
    img.src = exts[0];
  }
})();

window.getCrewSheetForShip = function(ship, isPlayer, isGhostLook) {
  const reg = window.FACTION_CREW_SHEETS;
  if (isGhostLook && reg.sheets.ghost && reg.sheets.ghost.loaded) return reg.sheets.ghost;
  const fk = isPlayer ? ((window.game && game.allegiance) || (ship && ship.shipFaction) || 'pirates') : ((ship && ship.faction) || 'pirates');
  if (reg.sheets[fk] && reg.sheets[fk].loaded) return reg.sheets[fk];
  if (reg.sheets.pirates && reg.sheets.pirates.loaded) return reg.sheets.pirates;
  return { canvas: reg.fallbackCanvas, cellW: reg.cellW, cellH: reg.cellH, cols: 8, rows: 4, loaded: true };
};

window.getCrewSheetByFactionKey = function(factionKey, isGhost = false) {
  const reg = window.FACTION_CREW_SHEETS;
  if (isGhost && reg.sheets.ghost && reg.sheets.ghost.loaded) return reg.sheets.ghost;
  if (reg.sheets[factionKey] && reg.sheets[factionKey].loaded) return reg.sheets[factionKey];
  if (reg.sheets.pirates && reg.sheets.pirates.loaded) return reg.sheets.pirates;
  return { canvas: reg.fallbackCanvas, cellW: reg.cellW, cellH: reg.cellH, cols: 8, rows: 4, loaded: true };
};

// ============================================================================
// 2. NEUER WASSER-EFFEKT-ATLAS (tex_water_fx.jpg: Kielwasser & Kanonen-Gischt!)
// ============================================================================
window.WATER_FX_ATLAS = { loaded: false, sprites: {} };

(function initWaterFxSheet() {
  const exts = ['tex_water_fx.jpg', 'tex_water_fx.jpeg', 'tex_water_fx.png', 'tex_water_fx.webp'];
  let idx = 0;
  const img = new Image();
  img.onload = () => {
    const build = () => {
      const cleaned = chromaCleanBlackOrWhiteToCanvas(img, false, true);
      const cnv = cleaned.canvas, cctx = cleaned.ctx, tainted = cleaned.tainted;
      const cw = cnv.width / 4, ch = cnv.height / 3;
      const names = [
        ['bow_wave',     'stern_wake',   'wake_foam',  'eddy_ring'],
        ['splash_0',     'splash_1',     'splash_2',   'splash_3'],
        ['splash_small', 'splash_heavy', 'shock_ring', 'foam_patch']
      ];
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 4; c++) {
          const isTopDown = (r === 0) || (r === 1 && c === 3) || (r === 2 && c >= 2);
          const tw = isTopDown ? 160 : 128;
          const th = isTopDown ? 128 : 168;
          window.WATER_FX_ATLAS.sprites[names[r][c]] =
            extractTightSprite(cnv, cctx, c * cw, r * ch, cw, ch, tw, th, 0.02, tainted);
        }
      }
      window.WATER_FX_ATLAS.loaded = true;
    };
    if (document.getElementById('gpuChromaSvgDefs')) build(); else setTimeout(build, 30);
  };
  img.onerror = () => { idx++; if (idx < exts.length) img.src = exts[idx]; };
  img.src = exts[0];
})();

window.getWaterFxSprite = function(key) {
  return (window.WATER_FX_ATLAS.loaded && window.WATER_FX_ATLAS.sprites[key]) || null;
};

// ============================================================================
// 2b. 8-RICHTUNGS-MATROSEN- & LANDUNGSTRUPP-ATLAS (tex_land_troops_8dir.jpg)
//     8 Zeilen (captain, sailor, musketeer, cuirassier, duelist, porter, native_bow, native_club)
//     × 8 Richtungen (0:S, 1:SO, 2:O, 3:NO, 4:N, 5:NW, 6:W, 7:SW)
// ============================================================================
window.LAND_TROOPS_8DIR_ATLAS = { loaded: false, cellW: 80, cellH: 80, canvas: null, fallbackCanvas: null };

(function initLandTroops8DirSheet() {
  const cw = 80, ch = 80;
  const fb = document.createElement('canvas');
  fb.width = cw * 8; fb.height = ch * 8;
  const fctx = fb.getContext('2d');
  const rowPalettes = [
    { coat: '#dc2626', hat: '#111827', trim: '#facc15', pants: '#1e293b' }, // 0: Captain
    { coat: '#2563eb', hat: '#ef4444', trim: '#f8fafc', pants: '#1e3a8a', stripes: true }, // 1: Sailor
    { coat: '#1d4ed8', hat: '#1e293b', trim: '#fde047', pants: '#f1f5f9' }, // 2: Musketeer
    { coat: '#94a3b8', hat: '#64748b', trim: '#dc2626', pants: '#334155' }, // 3: Cuirassier
    { coat: '#16a34a', hat: '#eab308', trim: '#fef08a', pants: '#14532d' }, // 4: Scout / Duelist
    { coat: '#0d9488', hat: '#f59e0b', trim: '#fde68a', pants: '#334155' }, // 5: Porter / Deckhand
    { coat: '#ea580c', hat: '#ef4444', trim: '#22c55e', pants: '#78350f' }, // 6: Indigenous Archer
    { coat: '#d97706', hat: '#06b6d4', trim: '#facc15', pants: '#713f12' }  // 7: Indigenous Champion
  ];
  for (let r = 0; r < 8; r++) {
    const pal = rowPalettes[r];
    for (let d = 0; d < 8; d++) {
      const ox = d * cw + cw * 0.5, oy = r * ch + ch * 0.86;
      const dirRad = (d / 8) * Math.PI * 2 + Math.PI * 0.5;
      const faceX = Math.cos(dirRad), faceY = Math.sin(dirRad);
      fctx.save();
      fctx.translate(ox, oy);
      fctx.fillStyle = 'rgba(0,0,0,0.45)'; fctx.beginPath(); fctx.ellipse(0, 0, 13, 5.5, 0, 0, Math.PI * 2); fctx.fill();
      fctx.strokeStyle = pal.pants; fctx.lineWidth = 6.5; fctx.lineCap = 'round';
      fctx.beginPath(); fctx.moveTo(-4, -19); fctx.lineTo(-5 + faceX * 3, -2); fctx.moveTo(4, -19); fctx.lineTo(5 - faceX * 3, -2); fctx.stroke();
      fctx.fillStyle = pal.coat; fctx.strokeStyle = '#090d16'; fctx.lineWidth = 2.8;
      fctx.beginPath(); fctx.roundRect(-12, -45, 24, 26, 5); fctx.fill(); fctx.stroke();
      if (pal.stripes) {
        fctx.fillStyle = pal.trim;
        fctx.fillRect(-10, -40, 20, 4); fctx.fillRect(-10, -31, 20, 4);
      } else {
        fctx.fillStyle = pal.trim; fctx.fillRect(-11, -26, 22, 4);
      }
      fctx.fillStyle = r >= 6 ? '#c27849' : '#f1b880';
      fctx.beginPath(); fctx.arc(faceX * 1.5, -54, 8.2, 0, Math.PI * 2); fctx.fill(); fctx.stroke();
      fctx.fillStyle = pal.hat;
      fctx.beginPath(); fctx.arc(0, -58, 9.5, Math.PI, 0); fctx.fill();
      if (faceY > -0.3) {
        fctx.strokeStyle = '#e2e8f0'; fctx.lineWidth = 2.4;
        fctx.beginPath(); fctx.moveTo(faceX * 8, -34); fctx.lineTo(faceX * 20, -44); fctx.stroke();
      }
      fctx.restore();
    }
  }
  window.LAND_TROOPS_8DIR_ATLAS.fallbackCanvas = fb;

  const exts = ['tex_land_troops_8dir.jpg', 'tex_land_troops_8dir.jpeg', 'tex_land_troops_8dir.png', 'tex_land_troops_8dir.webp'];
  let idx = 0;
  const img = new Image();
  img.onload = () => {
    const build = () => {
      const cleaned = chromaCleanBlackOrWhiteToCanvas(img, false);
      const srcW = cleaned.canvas.width / 8, srcH = cleaned.canvas.height / 8;
      const out = document.createElement('canvas');
      out.width = cw * 8; out.height = ch * 8;
      const octx = out.getContext('2d');
      octx.save();
      octx.filter = 'saturate(1.42) contrast(1.14) brightness(1.04)';
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          const cellSpr = extractTightSprite(cleaned.canvas, cleaned.ctx, c * srcW, r * srcH, srcW, srcH, cw, ch, 0.05, cleaned.tainted);
          if (cellSpr) octx.drawImage(cellSpr, c * cw, r * ch);
        }
      }
      octx.restore();
      window.LAND_TROOPS_8DIR_ATLAS.canvas = out;
      window.LAND_TROOPS_8DIR_ATLAS.loaded = true;
    };
    if (document.getElementById('gpuChromaSvgDefs')) build(); else setTimeout(build, 30);
  };
  img.onerror = () => { idx++; if (idx < exts.length) img.src = exts[idx]; };
  img.src = exts[0];
})();

window.get8DirIndexFromScreenAngle = function(screenRad) {
  // 0:S (+Y, PI/2), 1:SO (PI/4), 2:O (0), 3:NO (-PI/4), 4:N (-PI/2), 5:NW (-3PI/4), 6:W (PI), 7:SW (3PI/4)
  const norm = ((Math.PI * 0.5 - screenRad) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
  return Math.round((norm / (Math.PI * 2)) * 8) % 8;
};

// ============================================================================
// 2c. 8×4-FEUER- & RAUCH-ANIMATIONS-ATLAS (tex_fire_fx.jpg + 8-Phasen-Crossfade!)
//     8 flüssige Animationsphasen pro Zeile (Spalten 0..7):
//       Zeile 0: smolder (Stufe 1), Zeile 1: medium (Stufe 2),
//       Zeile 2: inferno (Stufe 3), Zeile 3: ghost (Grünes Seelenfeuer)
//     (Rückwärtskompatibel: erkennt alte 4×4-Sheets automatisch!)
// ============================================================================
window.FIRE_FX_ATLAS = { loaded: false, cols: 8, rows: 4, sprites: {}, fallbackSprites: {} };

(function initFireFxSheet() {
  const rowKeys = ['smolder', 'medium', 'inferno', 'ghost'];

  // Mehrschichtiger 8-Phasen-Fallback (reine Flammen, Glut & Rauch — ohne Bodenplatten!)
  for (let r = 0; r < 4; r++) {
    const isGhost = r === 3;
    const tierScale = r === 0 ? 0.56 : (r === 1 ? 0.84 : 1.08);
    for (let c = 0; c < 8; c++) {
      const cnv = document.createElement('canvas');
      cnv.width = 128; cnv.height = 160;
      const fx = cnv.getContext('2d');
      const phase = (c / 8) * Math.PI * 2;
      const cx = 64, baseY = 144;

      if (!isGhost && r >= 1) {
        for (let s = 0; s < (r === 2 ? 4 : 2); s++) {
          const sy = baseY - (54 + s * 22) * tierScale;
          const sx = cx + Math.sin(phase + s * 1.3) * (7 + s * 3);
          const sr = (15 + s * 6) * tierScale;
          const sg = fx.createRadialGradient(sx, sy, 2, sx, sy, sr);
          sg.addColorStop(0, r === 2 ? 'rgba(22, 22, 28, 0.72)' : 'rgba(55, 65, 81, 0.45)');
          sg.addColorStop(1, 'rgba(15, 23, 42, 0)');
          fx.fillStyle = sg;
          fx.beginPath(); fx.arc(sx, sy, sr, 0, Math.PI * 2); fx.fill();
        }
      }

      const outerH = (44 + r * 22 + Math.sin(phase * 2) * 5) * tierScale;
      const outerW = (25 + r * 11 + Math.cos(phase) * 2.5) * tierScale;
      const sway   = Math.sin(phase) * (5 + r * 2.2);
      const sway2  = Math.cos(phase * 2) * (3 + r * 1.5);

      const og = fx.createRadialGradient(cx, baseY - outerH * 0.34, 3, cx, baseY - outerH * 0.45, outerH * 0.88);
      if (isGhost) {
        og.addColorStop(0, '#ecfdf5');
        og.addColorStop(0.35, 'rgba(52, 211, 153, 0.96)');
        og.addColorStop(0.75, 'rgba(5, 150, 105, 0.65)');
        og.addColorStop(1, 'rgba(4, 47, 46, 0)');
      } else {
        og.addColorStop(0, '#fef9c3');
        og.addColorStop(0.32, 'rgba(251, 191, 36, 0.96)');
        og.addColorStop(0.68, 'rgba(234, 88, 12, 0.84)');
        og.addColorStop(1, 'rgba(153, 27, 27, 0)');
      }
      fx.fillStyle = og;
      fx.beginPath();
      fx.moveTo(cx - outerW, baseY);
      fx.bezierCurveTo(cx - outerW * 0.95, baseY - outerH * 0.45, cx - outerW * 0.35 + sway2, baseY - outerH * 0.82, cx + sway, baseY - outerH);
      fx.bezierCurveTo(cx + outerW * 0.35 + sway2, baseY - outerH * 0.82, cx + outerW * 0.95, baseY - outerH * 0.45, cx + outerW, baseY);
      fx.closePath();
      fx.fill();

      fx.fillStyle = isGhost ? '#a7f3d0' : '#fef08a';
      fx.beginPath();
      fx.ellipse(cx + sway * 0.28, baseY - outerH * 0.23, outerW * 0.42, outerH * 0.31, 0, 0, Math.PI * 2);
      fx.fill();

      for (let sp = 0; sp < (r + 3); sp++) {
        const py = baseY - outerH * (0.42 + (((c / 8) + sp * 0.29) % 0.68));
        const px = cx + Math.sin(phase * 1.6 + sp * 2.1) * outerW * 0.78;
        fx.fillStyle = isGhost ? '#6ee7b7' : '#fde047';
        fx.beginPath(); fx.arc(px, py, 1.7 + (r * 0.4), 0, Math.PI * 2); fx.fill();
      }

      window.FIRE_FX_ATLAS.fallbackSprites[`${rowKeys[r]}_${c}`] = cnv;
    }
  }

  // Verankert jede Flammen-Zelle an einer gemeinsamen Zeilen-Unterkante & festem Maßstab,
  // damit unterschiedlich hohe Flammenzungen echt nach oben züngeln, statt auf die gleiche Höhe gestaucht zu werden!
  const extractRowConsistentFlames = (cnv, cctx, rowIdx, srcCols, ch, isTainted) => {
    const cw = cnv.width / srcCols;
    const ry = Math.floor(rowIdx * ch);
    const rh = Math.floor(ch);
    const outW = 128, outH = 160;
    const results = [];

    if (!isTainted && cw > 12 && rh > 12) {
      try {
        const boxes = [];
        let rowMaxSpanW = 16, rowMaxSpanH = 16;
        for (let c = 0; c < srcCols; c++) {
          const sx = Math.floor(c * cw), sw = Math.floor(cw);
          const d = cctx.getImageData(sx, ry, sw, rh).data;
          let minX = sw, maxX = -1, minY = rh, maxY = -1;
          for (let y = 3; y < rh - 3; y++) {
            for (let x = 3; x < sw - 3; x++) {
              const off = (y * sw + x) * 4;
              if (d[off + 3] > 28 && (d[off] + d[off + 1] + d[off + 2]) > 42) {
                if (x < minX) minX = x;
                if (x > maxX) maxX = x;
                if (y < minY) minY = y;
                if (y > maxY) maxY = y;
              }
            }
          }
          if (maxX > minX + 4 && maxY > minY + 4) {
            const bw = maxX - minX + 1, bh = maxY - minY + 1;
            if (bw > rowMaxSpanW) rowMaxSpanW = bw;
            if (bh > rowMaxSpanH) rowMaxSpanH = bh;
            boxes.push({ sx, minX, maxX, minY, maxY, bw, bh, cx: (minX + maxX) * 0.5 });
          } else {
            boxes.push(null);
          }
        }

        // Einheitlicher Maßstab über alle 8 Frames der Zeile -> natürliche Höhenpulsation bleibt 100% erhalten!
        const uniScale = Math.min((outW * 0.88) / rowMaxSpanW, (outH * 0.88) / rowMaxSpanH);
        const anchorBotY = outH - 8;

        for (let c = 0; c < srcCols; c++) {
          const b = boxes[c];
          if (!b) {
            results.push(extractTightSprite(cnv, cctx, c * cw, ry, cw, rh, outW, outH, 0.04, isTainted));
            continue;
          }
          const out = document.createElement('canvas');
          out.width = outW; out.height = outH;
          const octx = out.getContext('2d');
          const dw = b.bw * uniScale;
          const dh = b.bh * uniScale;
          const dx = (outW - dw) * 0.5;
          const dy = anchorBotY - dh;
          octx.drawImage(cnv, b.sx + b.minX, ry + b.minY, b.bw, b.bh, dx, dy, dw, dh);
          results.push(out);
        }
        return results;
      } catch (e) {}
    }

    // Fallback für tainted Canvas: fester Zellenausschnitt (bewahrt ebenfalls gemeinsame Baseline!)
    for (let c = 0; c < srcCols; c++) {
      const out = document.createElement('canvas');
      out.width = outW; out.height = outH;
      const octx = out.getContext('2d');
      const padX = cw * 0.04, padY = rh * 0.03;
      octx.drawImage(cnv, c * cw + padX, ry + padY, cw - padX * 2, rh - padY * 2, 4, 4, outW - 8, outH - 12);
      results.push(out);
    }
    return results;
  };

  const exts = ['tex_fire_fx.jpg', 'tex_fire_fx.jpeg', 'tex_fire_fx.png', 'tex_fire_fx.webp'];
  let idx = 0;
  const img = new Image();
  img.onload = () => {
    const build = () => {
      const cleaned = chromaCleanBlackOrWhiteToCanvas(img, false, true);
      const cnv = cleaned.canvas, cctx = cleaned.ctx, tainted = cleaned.tainted;
      const is8x4 = (cnv.width / Math.max(1, cnv.height)) >= 1.45;
      const srcCols = is8x4 ? 8 : 4;
      const ch = cnv.height / 4;

      for (let r = 0; r < 4; r++) {
        const rowSprites = extractRowConsistentFlames(cnv, cctx, r, srcCols, ch, tainted);
        for (let c8 = 0; c8 < 8; c8++) {
          const spr = is8x4 ? rowSprites[c8] : rowSprites[Math.floor(c8 / 2)];
          if (spr) window.FIRE_FX_ATLAS.sprites[`${rowKeys[r]}_${c8}`] = spr;
        }
      }
      window.FIRE_FX_ATLAS.cols = 8;
      window.FIRE_FX_ATLAS.isNative8x4 = is8x4;
      window.FIRE_FX_ATLAS.loaded = true;
    };
    if (document.getElementById('gpuChromaSvgDefs')) build(); else setTimeout(build, 30);
  };
  img.onerror = () => { idx++; if (idx < exts.length) img.src = exts[idx]; };
  img.src = exts[0];
})();

window.getFireFxSprite = function(tierKey = 'smolder', frameIdx = 0) {
  const f = ((frameIdx | 0) % 8 + 8) % 8;
  const k = `${tierKey}_${f}`;
  if (window.FIRE_FX_ATLAS.loaded && window.FIRE_FX_ATLAS.sprites[k]) {
    return window.FIRE_FX_ATLAS.sprites[k];
  }
  return window.FIRE_FX_ATLAS.fallbackSprites[k] || null;
};

// Butterweiches 8-Phasen-Feuer-Rendering mit Sub-Frame-Crossfade zwischen Frame f0 und f1!
window.drawBlendedFireFx = function(ctx, tierKey, floatFrame, cx, baseY, drawW, drawH, baseAlpha = 1.0) {
  const fPos = ((floatFrame % 8) + 8) % 8;
  const f0 = Math.floor(fPos);
  const f1 = (f0 + 1) % 8;
  const blend = fPos - f0;

  const spr0 = window.getFireFxSprite(tierKey, f0);
  const spr1 = window.getFireFxSprite(tierKey, f1);
  if (!spr0) return false;

  const dx = cx - drawW * 0.5;
  const dy = baseY - drawH * 0.92;

  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  // Sanfte Helligkeitskurve verhindert Abdunklung während der Überblendung zweier Flammenframes
  ctx.globalAlpha = baseAlpha * Math.min(1, (1 - blend) * 1.15);
  ctx.drawImage(spr0, dx, dy, drawW, drawH);
  if (spr1 && blend > 0.04) {
    ctx.globalAlpha = baseAlpha * Math.min(1, blend * 1.15);
    ctx.drawImage(spr1, dx, dy, drawW, drawH);
  }
  ctx.restore();
  return true;
};

// ============================================================================
// 2d. FRAKTIONS-ANIMATIONS-ATLANTEN FÜR DEN 2.5D-TAKTIKKAMPF (8 Frames × 4 Zeilen!)
//     Alle 8 Sheets (1774×887 -> quadratische 128×128 Zellen, Blick nach RECHTS):
//       Spalten 0..7: 0=Idle, 1=WalkA, 2=WalkB, 3=Windup/Aim, 4=Strike/Fire,
//                     5=FollowThrough/Recoil, 6=Block/Cover, 7=HitStagger
//       Zeilen  0..3: 0=Kapitän/Offizier, 1=Matrose/Nahkampf, 2=Musketier/Schütze, 3=Garde/Pikenier
// ============================================================================
window.FACTION_TACTICAL_TROOPS_ATLAS = {
  cellW: 128,
  cellH: 128,
  sheets: {},
  fallbackSheets: {}
};

(function initAllFactionTacticalTroopSheets() {
  const cw = 128, ch = 128;
  const sheetDefs = [
    { key: 'pirates',     base: 'tex_troops_anim_sea',    coat: '#b91c1c', sec: '#2563eb', trim: '#facc15', musk: '#dc2626' },
    { key: 'land',        base: 'tex_troops_anim_land',   coat: '#1d4ed8', sec: '#15803d', trim: '#f59e0b', musk: '#b45309', hasNatives: true },
    { key: 'england',     base: 'tex_troops_england',     coat: '#1e3a8a', sec: '#1d4ed8', trim: '#fde047', musk: '#dc2626' },
    { key: 'france',      base: 'tex_troops_france',      coat: '#1d4ed8', sec: '#2563eb', trim: '#fde047', musk: '#e2e8f0' },
    { key: 'spain',       base: 'tex_troops_spain',       coat: '#b91c1c', sec: '#a16207', trim: '#facc15', musk: '#eab308' },
    { key: 'netherlands', base: 'tex_troops_netherlands', coat: '#1e3a8a', sec: '#0f766e', trim: '#f97316', musk: '#2563eb' },
    { key: 'denmark',     base: 'tex_troops_denmark',     coat: '#be123c', sec: '#334155', trim: '#38bdf8', musk: '#dc2626' },
    { key: 'ghost',       base: 'tex_troops_ghost',       coat: '#065f46', sec: '#115e59', trim: '#34d399', musk: '#047857', isGhost: true }
  ];

  for (const def of sheetDefs) {
    const fb = document.createElement('canvas');
    fb.width = cw * 8; fb.height = ch * 4;
    const fx = fb.getContext('2d');
    const rowCols = [def.coat, def.sec, def.musk, '#64748b'];

    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 8; c++) {
        const ox = c * cw + cw * 0.5, oy = r * ch + ch * 0.86;
        const stride = c === 1 ? 9 : (c === 2 ? -8 : (c === 4 ? 11 : 2));
        const lean = c === 3 ? -4 : (c === 4 ? 10 : (c === 5 ? 5 : (c === 7 ? -9 : 0)));
        const crouch = c === 6 ? 10 : 0;

        fx.save();
        fx.translate(ox + lean, oy);
        fx.fillStyle = 'rgba(0,0,0,0.42)';
        fx.beginPath(); fx.ellipse(0, 0, 20, 7, 0, 0, Math.PI * 2); fx.fill();

        fx.strokeStyle = def.isGhost ? '#134e4a' : '#1e293b';
        fx.lineWidth = 8.5; fx.lineCap = 'round';
        fx.beginPath();
        fx.moveTo(-6, -28 + crouch); fx.lineTo(-6 - stride, -3);
        fx.moveTo(6, -28 + crouch);  fx.lineTo(6 + stride, -3);
        fx.stroke();

        fx.fillStyle = rowCols[r]; fx.strokeStyle = '#090d16'; fx.lineWidth = 3;
        fx.beginPath(); fx.roundRect(-16, -64 + crouch, 32, 36 - crouch * 0.5, 7); fx.fill(); fx.stroke();
        fx.fillStyle = def.trim; fx.fillRect(-15, -36 + crouch * 0.5, 30, 5);

        fx.fillStyle = def.isGhost ? '#6ee7b7' : (def.hasNatives && r >= 2 ? '#c27849' : '#f1b880');
        fx.beginPath(); fx.arc(1, -76 + crouch, 11, 0, Math.PI * 2); fx.fill(); fx.stroke();

        fx.fillStyle = r === 3 ? '#94a3b8' : '#111827';
        fx.beginPath(); fx.moveTo(-21, -80 + crouch); fx.lineTo(1, -94 + crouch); fx.lineTo(22, -80 + crouch); fx.closePath(); fx.fill();

        if (r === 2) {
          fx.strokeStyle = '#78350f'; fx.lineWidth = 4.5;
          fx.beginPath(); fx.moveTo(2, -50 + crouch); fx.lineTo(36, -53 + crouch); fx.stroke();
          if (c === 4) {
            fx.fillStyle = def.isGhost ? '#34d399' : '#fde047';
            fx.beginPath(); fx.arc(42, -53 + crouch, 8, 0, Math.PI * 2); fx.fill();
          }
        } else {
          const swAng = c === 3 ? -1.2 : (c === 4 ? 0.18 : (c === 6 ? -0.85 : -0.35));
          fx.save();
          fx.translate(10, -48 + crouch); fx.rotate(swAng);
          fx.strokeStyle = def.isGhost ? '#6ee7b7' : '#e2e8f0'; fx.lineWidth = r === 3 ? 4.5 : 3.6;
          fx.beginPath(); fx.moveTo(0, 0); fx.lineTo(r === 3 ? 40 : 32, -8); fx.stroke();
          fx.restore();
        }
        fx.restore();
      }
    }
    window.FACTION_TACTICAL_TROOPS_ATLAS.fallbackSheets[def.key] = fb;

    const exts = [`${def.base}.jpg`, `${def.base}.jpeg`, `${def.base}.png`, `${def.base}.webp`];
    let tryIdx = 0;
    const img = new Image();
    img.onload = () => {
      const build = () => {
        const cleaned = chromaCleanBlackOrWhiteToCanvas(img, false);
        const srcW = cleaned.canvas.width / 8, srcH = cleaned.canvas.height / 4;
        const out = document.createElement('canvas');
        out.width = cw * 8; out.height = ch * 4;
        const octx = out.getContext('2d');
        octx.save();
        octx.filter = def.isGhost
          ? 'saturate(1.25) contrast(1.10)'
          : 'saturate(1.22) contrast(1.10) brightness(1.03)';
        for (let r = 0; r < 4; r++) {
          for (let c = 0; c < 8; c++) {
            const pad = srcW * 0.015;
            octx.drawImage(
              cleaned.canvas,
              c * srcW + pad, r * srcH + pad, srcW - pad * 2, srcH - pad * 2,
              c * cw + 2, r * ch + 2, cw - 4, ch - 4
            );
            octx.drawImage(
              cleaned.canvas,
              c * srcW + pad, r * srcH + pad, srcW - pad * 2, srcH - pad * 2,
              c * cw + 2, r * ch + 2, cw - 4, ch - 4
            );
          }
        }
        octx.restore();
        window.FACTION_TACTICAL_TROOPS_ATLAS.sheets[def.key] = out;
      };
      if (document.getElementById('gpuChromaSvgDefs')) build(); else setTimeout(build, 30);
    };
    img.onerror = () => { tryIdx++; if (tryIdx < exts.length) img.src = exts[tryIdx]; };
    img.src = exts[0];
  }
})();

window.getFactionTacticalTroopSheet = function(sheetKey) {
  const k = sheetKey || 'pirates';
  return window.FACTION_TACTICAL_TROOPS_ATLAS.sheets[k]
    || window.FACTION_TACTICAL_TROOPS_ATLAS.fallbackSheets[k]
    || window.FACTION_TACTICAL_TROOPS_ATLAS.fallbackSheets.pirates;
};

// ============================================================================
// 2e. PLASTISCHE 2.5D-SCHIFFSRUMPF-AUSSCHNITTE FÜR ALLE 7 FRAKTIONEN!
//     - tex_boarding_cutaways.jpg         (pirates, spain, ghost)
//     - tex_boarding_cutaways_eng_fra.jpg (england, france)
//     - tex_boarding_cutaways_ned_den.jpg (netherlands, denmark)
//     (+ Rückwärts-Fallback auf tex_boarding_decks.jpg falls nötig)
// ============================================================================
window.BOARDING_CUTAWAYS_ATLAS = { loaded: false, strips: {} };
window.BOARDING_DECKS_ATLAS = window.BOARDING_CUTAWAYS_ATLAS;

(function initAllBoardingCutawaySheets() {
  const sliceCleanHullStrip = (cleanedCnv, y0, y1) => {
    const w = cleanedCnv.width;
    const sh = Math.max(32, y1 - y0);
    const out = document.createElement('canvas');
    out.width = w; out.height = sh;
    const octx = out.getContext('2d');
    octx.drawImage(cleanedCnv, 0, y0, w, sh, 0, 0, w, sh);
    return out;
  };

  const loadCutawaySheet = (baseName, bandDefs) => {
    const exts = [`${baseName}.jpg`, `${baseName}.jpeg`, `${baseName}.png`, `${baseName}.webp`];
    let idx = 0;
    const img = new Image();
    img.onload = () => {
      const build = () => {
        const cleaned = chromaCleanBlackOrWhiteToCanvas(img, false);
        const h = cleaned.canvas.height;
        for (const bd of bandDefs) {
          window.BOARDING_CUTAWAYS_ATLAS.strips[bd.key] = sliceCleanHullStrip(
            cleaned.canvas,
            Math.round(h * bd.v0),
            Math.round(h * bd.v1)
          );
        }
        window.BOARDING_CUTAWAYS_ATLAS.loaded = true;
      };
      if (document.getElementById('gpuChromaSvgDefs')) build(); else setTimeout(build, 30);
    };
    img.onerror = () => { idx++; if (idx < exts.length) img.src = exts[idx]; };
    img.src = exts[0];
  };

  // 1) Legacy-Fallback (falls tex_boarding_decks.jpg vorhanden ist, bevor cutaways geladen sind)
  loadCutawaySheet('tex_boarding_decks', [
    { key: 'legacy_pirates', v0: 0.019, v1: 0.333 },
    { key: 'legacy_galleon', v0: 0.352, v1: 0.652 },
    { key: 'legacy_ghost',   v0: 0.670, v1: 0.980 }
  ]);

  // 2) Neue plastische 2.5D-Rümpfe: Piraten, Spanien & Geisterschiff (3 Streifen)
  loadCutawaySheet('tex_boarding_cutaways', [
    { key: 'pirates', v0: 0.002, v1: 0.336 },
    { key: 'spain',   v0: 0.338, v1: 0.670 },
    { key: 'ghost',   v0: 0.672, v1: 0.998 }
  ]);

  // 3) Großbritannien & Frankreich (2 Streifen, Trennung exakt bei v = 0.488)
  loadCutawaySheet('tex_boarding_cutaways_eng_fra', [
    { key: 'england', v0: 0.002, v1: 0.488 },
    { key: 'france',  v0: 0.492, v1: 0.995 }
  ]);

  // 4) Niederlande & Dänemark-Norwegen (2 Streifen, Trennung exakt bei v = 0.494)
  loadCutawaySheet('tex_boarding_cutaways_ned_den', [
    { key: 'netherlands', v0: 0.002, v1: 0.493 },
    { key: 'denmark',     v0: 0.496, v1: 0.995 }
  ]);
})();

window.getBoardingDeckStrip = function(clsKey, faction, isGhost) {
  const st = window.BOARDING_CUTAWAYS_ATLAS.strips;
  if (isGhost || clsKey === 'ghostship' || clsKey === 'phantom_sloop' || clsKey === 'dread_dutchman') {
    return st.ghost || st.legacy_ghost || null;
  }
  const fk = faction || 'pirates';
  if (st[fk]) return st[fk];
  if (fk !== 'pirates' && (st.spain || st.legacy_galleon)) return st.spain || st.legacy_galleon;
  return st.pirates || st.legacy_pirates || null;
};

// ============================================================================
// 2e-II. DURCHGEHENDE FESTUNGSMAUERN, BRESCHEN & 2.5D-DECKUNG (tex_fort_breach_segments.jpg, 4×2)
//        Zeile 0: 0=wall_intact, 1=wall_cannon, 2=wall_bastion, 3=wall_breach
//        Zeile 1: 0=cov_gabions, 1=cov_sandbags, 2=cov_barrels, 3=cov_bulwark
// ============================================================================
window.FORT_BREACH_ATLAS = { loaded: false, sprites: {}, fallbackSprites: {} };

(function initFortBreachAtlas() {
  const keys = [
    ['wall_intact', 'wall_cannon',  'wall_bastion', 'wall_breach'],
    ['cov_gabions', 'cov_sandbags', 'cov_barrels',  'cov_bulwark']
  ];

  for (let r = 0; r < 2; r++) {
    for (let c = 0; c < 4; c++) {
      const k = keys[r][c];
      const cnv = document.createElement('canvas');
      cnv.width = 160; cnv.height = 192;
      const fx = cnv.getContext('2d');
      if (r === 0) {
        if (k === 'wall_breach') {
          fx.fillStyle = '#a89f91';
          fx.beginPath(); fx.ellipse(80, 128, 66, 28, 0, 0, Math.PI * 2); fx.fill();
          fx.fillStyle = '#78716c'; fx.fillRect(48, 22, 54, 46); fx.fillRect(52, 146, 56, 38);
        } else {
          fx.fillStyle = '#9ca3af'; fx.strokeStyle = '#374151'; fx.lineWidth = 3;
          fx.fillRect(42, 16, 76, 162); fx.strokeRect(42, 16, 76, 162);
        }
      } else {
        fx.fillStyle = '#78350f'; fx.strokeStyle = '#1c1917'; fx.lineWidth = 2.5;
        fx.fillRect(26, 86, 108, 66); fx.strokeRect(26, 86, 108, 66);
      }
      window.FORT_BREACH_ATLAS.fallbackSprites[k] = cnv;
    }
  }

  const exts = ['tex_fort_breach_segments.jpg', 'tex_fort_breach_segments.jpeg', 'tex_fort_breach_segments.png', 'tex_fort_breach_segments.webp'];
  let idx = 0;
  const img = new Image();
  img.onload = () => {
    const build = () => {
      const cleaned = chromaCleanBlackOrWhiteToCanvas(img, false);
      const cw = cleaned.canvas.width / 4, ch = cleaned.canvas.height / 2;
      for (let r = 0; r < 2; r++) {
        for (let c = 0; c < 4; c++) {
          const k = keys[r][c];
          const spr = extractTightSprite(cleaned.canvas, cleaned.ctx, c * cw, r * ch, cw, ch, 168, r === 0 ? 216 : 156, 0.02, cleaned.tainted);
          if (spr) window.FORT_BREACH_ATLAS.sprites[k] = spr;
        }
      }
      window.FORT_BREACH_ATLAS.loaded = true;
    };
    if (document.getElementById('gpuChromaSvgDefs')) build(); else setTimeout(build, 30);
  };
  img.onerror = () => { idx++; if (idx < exts.length) img.src = exts[idx]; };
  img.src = exts[0];
})();

window.getFortBreachSprite = function(key) {
  return (window.FORT_BREACH_ATLAS.loaded && window.FORT_BREACH_ATLAS.sprites[key])
    || window.FORT_BREACH_ATLAS.fallbackSprites[key]
    || null;
};

// ============================================================================
// 2e-III. SIEGES-BANNER, PRISENTRUHE & KAPITULATIONS-MAST (tex_victory_banners.jpg, 2×2)
//         (0,0)=vic_ribbon, (0,1)=vic_treasure, (1,0)=vic_flagpole, (1,1)=vic_sabres
// ============================================================================
window.VICTORY_BANNERS_ATLAS = { loaded: false, sprites: {}, fallbackSprites: {} };

(function initVictoryBannersAtlas() {
  const keys = [
    ['vic_ribbon',   'vic_treasure'],
    ['vic_flagpole', 'vic_sabres']
  ];

  // Edle prozedurale Fallbacks
  {
    const rb = document.createElement('canvas'); rb.width = 440; rb.height = 180;
    const rx = rb.getContext('2d');
    const g = rx.createLinearGradient(0, 40, 0, 140);
    g.addColorStop(0, '#991b1b'); g.addColorStop(0.5, '#7f1d1d'); g.addColorStop(1, '#450a0a');
    rx.fillStyle = g; rx.strokeStyle = '#fbbf24'; rx.lineWidth = 4;
    rx.beginPath(); rx.roundRect(28, 48, 384, 84, 18); rx.fill(); rx.stroke();
    window.VICTORY_BANNERS_ATLAS.fallbackSprites.vic_ribbon = rb;

    const trs = document.createElement('canvas'); trs.width = 220; trs.height = 160;
    const tx = trs.getContext('2d');
    tx.fillStyle = '#78350f'; tx.strokeStyle = '#fbbf24'; tx.lineWidth = 3;
    tx.fillRect(46, 60, 128, 76); tx.strokeRect(46, 60, 128, 76);
    tx.fillStyle = '#fde047'; tx.beginPath(); tx.ellipse(110, 66, 54, 18, 0, 0, Math.PI * 2); tx.fill();
    window.VICTORY_BANNERS_ATLAS.fallbackSprites.vic_treasure = trs;

    const fp = document.createElement('canvas'); fp.width = 160; fp.height = 220;
    const px = fp.getContext('2d');
    px.fillStyle = '#78350f'; px.fillRect(68, 22, 14, 182);
    px.fillStyle = '#eab308'; px.beginPath(); px.arc(75, 20, 9, 0, Math.PI * 2); px.fill();
    window.VICTORY_BANNERS_ATLAS.fallbackSprites.vic_flagpole = fp;

    const sb = document.createElement('canvas'); sb.width = 200; sb.height = 180;
    const sx = sb.getContext('2d');
    sx.strokeStyle = '#fde047'; sx.lineWidth = 6;
    sx.beginPath(); sx.moveTo(36, 146); sx.lineTo(164, 34); sx.moveTo(164, 146); sx.lineTo(36, 34); sx.stroke();
    window.VICTORY_BANNERS_ATLAS.fallbackSprites.vic_sabres = sb;
  }

  const exts = ['tex_victory_banners.jpg', 'tex_victory_banners.jpeg', 'tex_victory_banners.png', 'tex_victory_banners.webp'];
  let idx = 0;
  const img = new Image();
  img.onload = () => {
    const build = () => {
      const cleaned = chromaCleanBlackOrWhiteToCanvas(img, false);
      const cw = cleaned.canvas.width / 2, ch = cleaned.canvas.height / 2;
      window.VICTORY_BANNERS_ATLAS.sprites.vic_ribbon   = extractTightSprite(cleaned.canvas, cleaned.ctx, 0,  0,  cw, ch, 480, 220, 0.02, cleaned.tainted);
      window.VICTORY_BANNERS_ATLAS.sprites.vic_treasure = extractTightSprite(cleaned.canvas, cleaned.ctx, cw, 0,  cw, ch, 280, 190, 0.02, cleaned.tainted);
      window.VICTORY_BANNERS_ATLAS.sprites.vic_flagpole = extractTightSprite(cleaned.canvas, cleaned.ctx, 0,  ch, cw, ch, 190, 240, 0.02, cleaned.tainted);
      window.VICTORY_BANNERS_ATLAS.sprites.vic_sabres   = extractTightSprite(cleaned.canvas, cleaned.ctx, cw, ch, cw, ch, 240, 210, 0.02, cleaned.tainted);
      window.VICTORY_BANNERS_ATLAS.loaded = true;
    };
    if (document.getElementById('gpuChromaSvgDefs')) build(); else setTimeout(build, 30);
  };
  img.onerror = () => { idx++; if (idx < exts.length) img.src = exts[idx]; };
  img.src = exts[0];
})();

window.getVictoryBannerSprite = function(key) {
  return (window.VICTORY_BANNERS_ATLAS.loaded && window.VICTORY_BANNERS_ATLAS.sprites[key])
    || window.VICTORY_BANNERS_ATLAS.fallbackSprites[key]
    || null;
};

// ============================================================================
// 2f. EIGENER ENTERBRÜCKEN- & BRESCHEN-ATLAS (tex_boarding_bridges.jpg, 4×2)
//     Zeile 0 (Vertikal ObenUnten): 0=plank_v, 1=gangplank_v, 2=net_v, 3=breach_v
//     Zeile 1 (Horizontal LinksRechts): 0=plank_h, 1=gangplank_h, 2=net_h, 3=breach_h
// ============================================================================
window.BOARDING_BRIDGES_ATLAS = { loaded: false, sprites: {}, fallbackSprites: {} };

(function initBoardingBridgesAtlas() {
  const keys = [
    ['plank_v', 'gangplank_v', 'net_v', 'breach_v'],
    ['plank_h', 'gangplank_h', 'net_h', 'breach_h']
  ];

  for (let r = 0; r < 2; r++) {
    for (let c = 0; c < 4; c++) {
      const k = keys[r][c];
      const cnv = document.createElement('canvas');
      cnv.width = r === 0 ? 120 : 180;
      cnv.height = r === 0 ? 180 : 120;
      const bx = cnv.getContext('2d');
      bx.fillStyle = c === 2 ? '#a16207' : '#78350f';
      bx.strokeStyle = '#1c1208'; bx.lineWidth = 3;
      if (r === 0) {
        const bw = c === 1 ? 68 : 44;
        bx.fillRect((120 - bw) * 0.5, 8, bw, 164);
        bx.strokeRect((120 - bw) * 0.5, 8, bw, 164);
      } else {
        const bh = c === 1 ? 68 : 44;
        bx.fillRect(8, (120 - bh) * 0.5, 164, bh);
        bx.strokeRect(8, (120 - bh) * 0.5, 164, bh);
      }
      window.BOARDING_BRIDGES_ATLAS.fallbackSprites[k] = cnv;
    }
  }

  const exts = ['tex_boarding_bridges.jpg', 'tex_boarding_bridges.jpeg', 'tex_boarding_bridges.png', 'tex_boarding_bridges.webp'];
  let idx = 0;
  const img = new Image();
  img.onload = () => {
    const build = () => {
      const cleaned = chromaCleanBlackOrWhiteToCanvas(img, false);
      const cw = cleaned.canvas.width / 4, ch = cleaned.canvas.height / 2;
      for (let r = 0; r < 2; r++) {
        for (let c = 0; c < 4; c++) {
          const k = keys[r][c];
          const tw = r === 0 ? 128 : 192;
          const th = r === 0 ? 192 : 128;
          const spr = extractTightSprite(cleaned.canvas, cleaned.ctx, c * cw, r * ch, cw, ch, tw, th, 0.02, cleaned.tainted);
          if (spr) window.BOARDING_BRIDGES_ATLAS.sprites[k] = spr;
        }
      }
      window.BOARDING_BRIDGES_ATLAS.loaded = true;
    };
    if (document.getElementById('gpuChromaSvgDefs')) build(); else setTimeout(build, 30);
  };
  img.onerror = () => { idx++; if (idx < exts.length) img.src = exts[idx]; };
  img.src = exts[0];
})();

window.getBoardingBridgeSprite = function(key) {
  return (window.BOARDING_BRIDGES_ATLAS.loaded && window.BOARDING_BRIDGES_ATLAS.sprites[key])
    || window.BOARDING_BRIDGES_ATLAS.fallbackSprites[key]
    || null;
};

// ============================================================================
// 2g. HISTORISCHE 1714-SCHLACHTFELD- & WAFFEN-ICONS (tex_battle_ui_icons.jpg, 4×4)
//     Ersetzt sämtliche System-Emojis auf Trupp-Bannern & Taktik-Buttons!
// ============================================================================
window.BATTLE_UI_ICONS_ATLAS = { loaded: false, sprites: {}, dataUrls: {}, fallbackSprites: {} };

(function initBattleUiIconsAtlas() {
  const iconKeys = [
    ['musket',      'cutlass',    'halberd',     'bow'],
    ['captain_hat', 'pistol',     'club_shield', 'ghost_skull'],
    ['defend',      'rally_horn', 'cover_crate', 'high_ground'],
    ['powder_keg',  'duel',       'march_boots', 'retreat']
  ];

  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      const k = iconKeys[r][c];
      const cnv = document.createElement('canvas');
      cnv.width = 64; cnv.height = 64;
      const ix = cnv.getContext('2d');
      ix.strokeStyle = '#fde047'; ix.fillStyle = '#d97706'; ix.lineWidth = 5; ix.lineCap = 'round';
      if (k === 'musket' || k === 'pistol') {
        ix.strokeStyle = '#92400e'; ix.beginPath(); ix.moveTo(12, 50); ix.lineTo(52, 14); ix.stroke();
        ix.strokeStyle = '#e2e8f0'; ix.lineWidth = 3; ix.beginPath(); ix.moveTo(24, 38); ix.lineTo(54, 12); ix.stroke();
      } else if (k === 'cutlass' || k === 'duel') {
        ix.strokeStyle = '#e2e8f0'; ix.beginPath(); ix.moveTo(14, 50); ix.quadraticCurveTo(36, 34, 52, 12); ix.stroke();
        if (k === 'duel') { ix.beginPath(); ix.moveTo(50, 50); ix.lineTo(14, 12); ix.stroke(); }
      } else if (k === 'defend' || k === 'cover_crate') {
        ix.fillStyle = '#78350f'; ix.strokeStyle = '#cbd5e1'; ix.lineWidth = 4;
        ix.beginPath(); ix.arc(32, 32, 20, 0, Math.PI * 2); ix.fill(); ix.stroke();
      } else {
        ix.fillStyle = k === 'ghost_skull' ? '#10b981' : (k === 'powder_keg' ? '#dc2626' : '#facc15');
        ix.beginPath(); ix.arc(32, 32, 18, 0, Math.PI * 2); ix.fill();
      }
      window.BATTLE_UI_ICONS_ATLAS.fallbackSprites[k] = cnv;
    }
  }

  const exts = ['tex_battle_ui_icons.jpg', 'tex_battle_ui_icons.jpeg', 'tex_battle_ui_icons.png', 'tex_battle_ui_icons.webp'];
  let idx = 0;
  const img = new Image();
  img.onload = () => {
    const build = () => {
      const cleaned = chromaCleanBlackOrWhiteToCanvas(img, false);
      const cw = cleaned.canvas.width / 4, ch = cleaned.canvas.height / 4;
      for (let r = 0; r < 4; r++) {
        for (let c = 0; c < 4; c++) {
          const k = iconKeys[r][c];
          const spr = extractTightSprite(cleaned.canvas, cleaned.ctx, c * cw, r * ch, cw, ch, 64, 64, 0.04, cleaned.tainted);
          if (spr) {
            window.BATTLE_UI_ICONS_ATLAS.sprites[k] = spr;
            try { window.BATTLE_UI_ICONS_ATLAS.dataUrls[k] = spr.toDataURL('image/png'); } catch (e) {}
          }
        }
      }
      window.BATTLE_UI_ICONS_ATLAS.loaded = true;
      if (window.boardingState && document.getElementById('boardingOverlay') && document.getElementById('boardingOverlay').classList.contains('active') && window.renderBoardingModal) {
        renderBoardingModal();
      }
    };
    if (document.getElementById('gpuChromaSvgDefs')) build(); else setTimeout(build, 30);
  };
  img.onerror = () => { idx++; if (idx < exts.length) img.src = exts[idx]; };
  img.src = exts[0];
})();

window.getBattleUiIconSprite = function(key) {
  return (window.BATTLE_UI_ICONS_ATLAS.loaded && window.BATTLE_UI_ICONS_ATLAS.sprites[key])
    || window.BATTLE_UI_ICONS_ATLAS.fallbackSprites[key]
    || null;
};

window.drawBattleUiIcon = function(ctx, key, cx, cy, size = 16) {
  const spr = getBattleUiIconSprite(key);
  if (spr) ctx.drawImage(spr, cx - size * 0.5, cy - size * 0.5, size, size);
};

window.renderBattleUiIconHTML = function(key, sizePx = 18) {
  const url = window.BATTLE_UI_ICONS_ATLAS && window.BATTLE_UI_ICONS_ATLAS.dataUrls && window.BATTLE_UI_ICONS_ATLAS.dataUrls[key];
  if (url) {
    return `<img src="${url}" alt="" style="width:${sizePx}px; height:${sizePx}px; vertical-align:-4px; margin-right:4px; filter:drop-shadow(0 1px 2px rgba(0,0,0,0.9)); pointer-events:none;">`;
  }
  return `<span style="display:inline-block; width:${sizePx}px; height:${sizePx}px; vertical-align:-3px; margin-right:4px; border-radius:3px; background:#d4af37;"></span>`;
};

// ============================================================================
// 2h. 2.5D-DECKUNGS- & SCHLACHTFELD-OBJEKTE (tex_tactical_props_25d.jpg + Fallback)
// ============================================================================
window.TACTICAL_PROPS_25D_ATLAS = { loaded: false, sprites: {}, fallbackSprites: {} };

(function initTacticalProps25DSheet() {
  const propKeys = [
    ['crates', 'powder_kegs', 'mast_stump', 'deck_cannon'],
    ['plank_hook', 'gangplank', 'gabions', 'wall_breach'],
    ['boulder', 'fallen_log', 'fern_bush', 'maya_pillar'],
    ['merlon_wall', 'cart_cover', 'fire_brazier', 'ammo_tent']
  ];

  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      const key = propKeys[r][c];
      const cnv = document.createElement('canvas');
      cnv.width = 128; cnv.height = 128;
      const px = cnv.getContext('2d');
      px.fillStyle = 'rgba(0,0,0,0.36)';
      px.beginPath(); px.ellipse(64, 98, 42, 16, 0, 0, Math.PI * 2); px.fill();
      px.fillStyle = key === 'powder_kegs' ? '#991b1b' : '#78350f';
      px.strokeStyle = '#1c1917'; px.lineWidth = 2.5;
      px.fillRect(28, 48, 72, 44); px.strokeRect(28, 48, 72, 44);
      window.TACTICAL_PROPS_25D_ATLAS.fallbackSprites[key] = cnv;
    }
  }

  const exts = ['tex_tactical_props_25d.jpg', 'tex_tactical_props_25d.jpeg', 'tex_tactical_props_25d.png', 'tex_tactical_props_25d.webp'];
  let idx = 0;
  const img = new Image();
  img.onload = () => {
    const build = () => {
      const cleaned = chromaCleanBlackOrWhiteToCanvas(img, false);
      const cw = cleaned.canvas.width / 4, ch = cleaned.canvas.height / 4;
      for (let r = 0; r < 4; r++) {
        for (let c = 0; c < 4; c++) {
          const key = propKeys[r][c];
          const spr = extractTightSprite(cleaned.canvas, cleaned.ctx, c * cw, r * ch, cw, ch, 128, 128, 0.03, cleaned.tainted);
          if (spr) window.TACTICAL_PROPS_25D_ATLAS.sprites[key] = spr;
        }
      }
      window.TACTICAL_PROPS_25D_ATLAS.loaded = true;
    };
    if (document.getElementById('gpuChromaSvgDefs')) build(); else setTimeout(build, 30);
  };
  img.onerror = () => { idx++; if (idx < exts.length) img.src = exts[idx]; };
  img.src = exts[0];
})();

window.getTacticalProp25DSprite = function(key) {
  if (window.TACTICAL_PROPS_25D_ATLAS.loaded && window.TACTICAL_PROPS_25D_ATLAS.sprites[key]) {
    return window.TACTICAL_PROPS_25D_ATLAS.sprites[key];
  }
  return window.TACTICAL_PROPS_25D_ATLAS.fallbackSprites[key] || null;
};


// ============================================================================
// 2i. MASTEN-, RAHEN-, BUGSPRIET- & WANTEN-ATLAS (tex_masts_rigging.jpg + Fallback)
//     4×4 Raster:
//       Zeile 0 (Vertikale Masten):  0=mast_oak, 1=mast_royal, 2=mast_broken, 3=mast_ghost
//       Zeile 1 (Horizontale Hölzer):0=yard_oak, 1=bowsprit,   2=flagstaff,   3=yard_ghost
//       Zeile 2 (Wanten/Strickleiter):0=shroud_std, 1=shroud_royal, 2=shroud_dmg, 3=shroud_ghost
//       Zeile 3 (Deck-Details):      0=ship_wheel, 1=capstan,  2=jolly_boat,  3=anchor
// ============================================================================
window.MAST_RIGGING_ATLAS = { loaded: false, sprites: {}, fallbackSprites: {} };

(function initMastRiggingAtlas() {
  const keys = [
    ['mast_oak',   'mast_royal',   'mast_broken', 'mast_ghost'],
    ['yard_oak',   'bowsprit',     'flagstaff',   'yard_ghost'],
    ['shroud_std', 'shroud_royal', 'shroud_dmg',  'shroud_ghost'],
    ['ship_wheel', 'capstan',      'jolly_boat',  'anchor']
  ];

  // Reicher prozeduraler 2.5D-Holz-/Tauwerk-Fallback (0 platte Linien!)
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      const k = keys[r][c];
      const isGhost = (c === 3 && r <= 2);
      const cnv = document.createElement('canvas');
      cnv.width = r === 0 ? 64 : (r === 1 ? 192 : 128);
      cnv.height = r === 0 ? 224 : (r === 1 ? 64 : 160);
      const mx = cnv.getContext('2d');
      const W = cnv.width, H = cnv.height;

      if (r === 0) {
        // Vertikaler Rundmast mit Holzmaserung, Verjüngung, Wuhlingen (Seilringen) & Eselshaupt
        const topY = k === 'mast_broken' ? H * 0.44 : H * 0.05;
        const botW = 15, topW = k === 'mast_broken' ? 12 : 8.5;
        const grad = mx.createLinearGradient(W * 0.5 - botW, 0, W * 0.5 + botW, 0);
        if (isGhost) {
          grad.addColorStop(0, '#042f2e'); grad.addColorStop(0.45, '#115e59'); grad.addColorStop(1, '#022c22');
        } else if (k === 'mast_royal') {
          grad.addColorStop(0, '#2a1208'); grad.addColorStop(0.42, '#7c3f1d'); grad.addColorStop(1, '#1f0d05');
        } else {
          grad.addColorStop(0, '#2e1a0c'); grad.addColorStop(0.42, '#8b5a2b'); grad.addColorStop(1, '#241307');
        }
        mx.fillStyle = grad;
        mx.strokeStyle = isGhost ? '#34d399' : '#140a04';
        mx.lineWidth = 2;
        mx.beginPath();
        mx.moveTo(W * 0.5 - botW * 0.5, H - 4);
        mx.lineTo(W * 0.5 - topW * 0.5, topY);
        if (k === 'mast_broken') {
          mx.lineTo(W * 0.5 - 2, topY - 12);
          mx.lineTo(W * 0.5 + 3, topY - 4);
          mx.lineTo(W * 0.5 + topW * 0.5, topY - 10);
        } else {
          mx.lineTo(W * 0.5 + topW * 0.5, topY);
        }
        mx.lineTo(W * 0.5 + botW * 0.5, H - 4);
        mx.closePath();
        mx.fill();
        mx.stroke();

        // Seil-Wuhlinge & Eisen-/Messingbänder entlang des Mastes
        const bandCount = k === 'mast_broken' ? 3 : 6;
        for (let b = 1; b <= bandCount; b++) {
          const yy = H - 14 - b * 28;
          if (yy < topY + 8) break;
          const curHalf = (botW * 0.5) * (yy / H) + 2.5;
          mx.fillStyle = k === 'mast_royal' ? '#d4af37' : (isGhost ? '#10b981' : '#cbb689');
          mx.fillRect(W * 0.5 - curHalf, yy, curHalf * 2, 4.5);
          mx.strokeStyle = '#1c1208'; mx.lineWidth = 1;
          mx.strokeRect(W * 0.5 - curHalf, yy, curHalf * 2, 4.5);
        }
        if (k !== 'mast_broken') {
          // Eselshaupt (Mast-Cap) & Toppknopf
          mx.fillStyle = k === 'mast_royal' ? '#b45309' : '#3e240c';
          mx.fillRect(W * 0.5 - 9, topY + 14, 18, 8);
          mx.fillStyle = k === 'mast_royal' ? '#ffd700' : (isGhost ? '#34d399' : '#a16207');
          mx.beginPath(); mx.arc(W * 0.5, topY, 4.5, 0, Math.PI * 2); mx.fill();
        }
      } else if (r === 1) {
        // Horizontale Rahen, Bugspriet & Flaggenstock mit goldenem Toppknopf
        const cy = H * 0.5;
        const grad = mx.createLinearGradient(0, cy - 8, 0, cy + 8);
        grad.addColorStop(0, isGhost ? '#115e59' : '#9a6533');
        grad.addColorStop(0.55, isGhost ? '#064e3b' : '#5c3a1a');
        grad.addColorStop(1, '#1e1006');
        mx.fillStyle = grad;
        mx.strokeStyle = isGhost ? '#34d399' : '#140a04';
        mx.lineWidth = 2;

        mx.beginPath();
        if (k === 'yard_oak' || k === 'yard_ghost') {
          // Zur beiden Nocken hin verjüngende Rah
          mx.moveTo(8, cy - 2.5);
          mx.quadraticCurveTo(W * 0.5, cy - 8.5, W - 8, cy - 2.5);
          mx.lineTo(W - 8, cy + 2.5);
          mx.quadraticCurveTo(W * 0.5, cy + 8.5, 8, cy + 2.5);
          mx.closePath();
          mx.fill(); mx.stroke();
          // Mittel-Rack & Fußpferde (Hängetaue unter der Rah)
          mx.fillStyle = '#cbb689';
          mx.fillRect(W * 0.5 - 7, cy - 7, 14, 14);
          mx.strokeStyle = isGhost ? 'rgba(52,211,153,0.65)' : 'rgba(214,199,161,0.65)';
          mx.lineWidth = 1.4;
          mx.beginPath();
          mx.moveTo(18, cy + 3); mx.quadraticCurveTo(W * 0.28, cy + 15, W * 0.48, cy + 5);
          mx.moveTo(W * 0.52, cy + 5); mx.quadraticCurveTo(W * 0.72, cy + 15, W - 18, cy + 3);
          mx.stroke();
        } else if (k === 'bowsprit') {
          // Kräftiger Bugspriet links (Basis) -> rechts (Spitze) mit Eisenringen & Wasserstag
          mx.moveTo(6, cy - 9);
          mx.lineTo(W - 10, cy - 3);
          mx.lineTo(W - 10, cy + 3);
          mx.lineTo(6, cy + 9);
          mx.closePath();
          mx.fill(); mx.stroke();
          for (const bx of [38, 86, 134]) {
            mx.fillStyle = '#334155';
            mx.fillRect(bx, cy - 7.5 + (bx / W) * 4, 5, 15 - (bx / W) * 8);
          }
        } else {
          // Geschnitzter Flaggenstock (links Basis -> rechts goldener Knauf!)
          mx.moveTo(10, cy - 5);
          mx.lineTo(W - 20, cy - 2.5);
          mx.lineTo(W - 20, cy + 2.5);
          mx.lineTo(10, cy + 5);
          mx.closePath();
          mx.fill(); mx.stroke();
          const orbG = mx.createRadialGradient(W - 14, cy - 2, 1, W - 13, cy, 8);
          orbG.addColorStop(0, '#fef9c3'); orbG.addColorStop(0.5, '#eab308'); orbG.addColorStop(1, '#713f12');
          mx.fillStyle = orbG;
          mx.beginPath(); mx.arc(W - 13, cy, 7.5, 0, Math.PI * 2); mx.fill(); mx.stroke();
        }
      } else if (r === 2) {
        // Dreieckige Wanten (Strickleiter mit Webeleinen & Rüstjungfern unten)
        const topX = W * 0.5, topY = 10, botY = H - 14;
        const ropeCol = isGhost ? 'rgba(52, 211, 153, 0.85)' : '#2b1d12';
        const rungCol = isGhost ? 'rgba(110, 231, 183, 0.65)' : 'rgba(189, 166, 126, 0.78)';
        const strands = 5;
        mx.strokeStyle = ropeCol; mx.lineWidth = 2.2;
        for (let s = 0; s < strands; s++) {
          const t = (s / (strands - 1)) - 0.5;
          const bx = W * 0.5 + t * (W * 0.72);
          mx.beginPath();
          mx.moveTo(topX + t * 8, topY);
          mx.lineTo(bx, botY);
          mx.stroke();
          // Hölzerne Rüstjungfer (Deadeye) am Fuß jedes Wanttaus
          mx.fillStyle = k === 'shroud_royal' ? '#b45309' : '#451a03';
          mx.beginPath(); mx.arc(bx, botY + 2, 4.2, 0, Math.PI * 2); mx.fill();
        }
        // Querlaufende Webeleinen (Sprossen)
        mx.strokeStyle = rungCol; mx.lineWidth = 1.3;
        const steps = k === 'shroud_dmg' ? 7 : 12;
        for (let st = 1; st < steps; st++) {
          if (k === 'shroud_dmg' && st % 3 === 0) continue;
          const frac = st / steps;
          const yy = topY + frac * (botY - topY);
          const halfSpan = 4 + frac * (W * 0.36 - 4);
          mx.beginPath(); mx.moveTo(W * 0.5 - halfSpan, yy); mx.lineTo(W * 0.5 + halfSpan, yy); mx.stroke();
        }
      } else {
        // Zeile 3: 2.5D-Schiffssteuerrad, Gangspill, Beiboot, Anker
        if (k === 'ship_wheel') {
          mx.fillStyle = '#4a2c11'; mx.strokeStyle = '#1c1007'; mx.lineWidth = 2.5;
          mx.fillRect(W * 0.5 - 12, H * 0.52, 24, 38); mx.strokeRect(W * 0.5 - 12, H * 0.52, 24, 38);
          mx.strokeStyle = '#8b5a2b'; mx.lineWidth = 5;
          mx.beginPath(); mx.arc(W * 0.5, H * 0.46, 26, 0, Math.PI * 2); mx.stroke();
          mx.strokeStyle = '#d4af37'; mx.lineWidth = 2.2;
          for (let a = 0; a < 8; a++) {
            const ang = (a / 8) * Math.PI * 2;
            mx.beginPath();
            mx.moveTo(W * 0.5, H * 0.46);
            mx.lineTo(W * 0.5 + Math.cos(ang) * 33, H * 0.46 + Math.sin(ang) * 33);
            mx.stroke();
          }
          mx.fillStyle = '#eab308';
          mx.beginPath(); mx.arc(W * 0.5, H * 0.46, 6, 0, Math.PI * 2); mx.fill();
        } else {
          mx.fillStyle = '#78350f';
          mx.beginPath(); mx.arc(W * 0.5, H * 0.55, 28, 0, Math.PI * 2); mx.fill();
        }
      }
      window.MAST_RIGGING_ATLAS.fallbackSprites[k] = cnv;
    }
  }

  const exts = ['tex_masts_rigging.jpg', 'tex_masts_rigging.jpeg', 'tex_masts_rigging.png', 'tex_masts_rigging.webp'];
  let idx = 0;
  const img = new Image();
  img.onload = () => {
    const build = () => {
      const cleaned = chromaCleanBlackOrWhiteToCanvas(img, false);
      const cw = cleaned.canvas.width / 4, ch = cleaned.canvas.height / 4;
      for (let r = 0; r < 4; r++) {
        for (let c = 0; c < 4; c++) {
          const k = keys[r][c];
          const tw = r === 0 ? 72 : (r === 1 ? 200 : 128);
          const th = r === 0 ? 240 : (r === 1 ? 72 : 168);
          const spr = extractTightSprite(cleaned.canvas, cleaned.ctx, c * cw, r * ch, cw, ch, tw, th, 0.02, cleaned.tainted);
          if (spr) window.MAST_RIGGING_ATLAS.sprites[k] = spr;
        }
      }
      window.MAST_RIGGING_ATLAS.loaded = true;
    };
    if (document.getElementById('gpuChromaSvgDefs')) build(); else setTimeout(build, 30);
  };
  img.onerror = () => { idx++; if (idx < exts.length) img.src = exts[idx]; };
  img.src = exts[0];
})();

window.getMastRiggingSprite = function(key) {
  return (window.MAST_RIGGING_ATLAS.loaded && window.MAST_RIGGING_ATLAS.sprites[key])
    || window.MAST_RIGGING_ATLAS.fallbackSprites[key]
    || null;
};

// ============================================================================
// 2j. HECKLATERNEN- & GALIONSFIGUREN-ATLAS (tex_ship_ornaments.jpg + Fallback)
//     4×3 Raster:
//       Zeile 0 (Hecklaternen):  0=lantern_day, 1=lantern_lit, 2=lantern_pirate, 3=lantern_ghost
//       Zeile 1 (Galionsfiguren):0=fh_lion,     1=fh_mermaid,  2=fh_reaper,      3=fh_neptune
//       Zeile 2 (Galionsfiguren):0=fh_eagle,    1=fh_sungod,   2=fh_scroll,      3=fh_ghost
// ============================================================================
window.SHIP_ORNAMENTS_ATLAS = { loaded: false, sprites: {}, fallbackSprites: {} };

(function initShipOrnamentsAtlas() {
  const keys = [
    ['lantern_day', 'lantern_lit', 'lantern_pirate', 'lantern_ghost'],
    ['fh_lion',     'fh_mermaid',  'fh_reaper',      'fh_neptune'],
    ['fh_eagle',    'fh_sungod',   'fh_scroll',      'fh_ghost']
  ];

  // Edler prozeduraler 2.5D-Fallback für Laternen & Galionsfiguren (keine gelben Kreise mehr!)
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 4; c++) {
      const k = keys[r][c];
      const cnv = document.createElement('canvas');
      cnv.width = 96; cnv.height = 96;
      const ox = cnv.getContext('2d');

      if (r === 0) {
        // Barocke 1714-Hecklaterne mit Messingkrone, Streben & Kerzenlicht
        const isLit = k !== 'lantern_day';
        const isGhost = k === 'lantern_ghost';
        const frameCol = k === 'lantern_pirate' ? '#334155' : (isGhost ? '#0f766e' : '#ca8a04');
        const paneCol = isGhost ? '#34d399' : (isLit ? '#fef08a' : '#93c5fd');

        if (isLit) {
          const gl = ox.createRadialGradient(48, 50, 4, 48, 50, 38);
          gl.addColorStop(0, isGhost ? 'rgba(52,211,153,0.65)' : 'rgba(251,191,36,0.65)');
          gl.addColorStop(1, 'rgba(0,0,0,0)');
          ox.fillStyle = gl;
          ox.beginPath(); ox.arc(48, 50, 38, 0, Math.PI * 2); ox.fill();
        }

        // Laternen-Korpus (sechseckig verjüngend)
        ox.fillStyle = paneCol;
        ox.strokeStyle = frameCol;
        ox.lineWidth = 4;
        ox.beginPath();
        ox.moveTo(30, 32); ox.lineTo(66, 32);
        ox.lineTo(60, 68); ox.lineTo(36, 68);
        ox.closePath();
        ox.fill(); ox.stroke();

        // Mittelstrebe, Kuppelkrone & unterer Zapfen
        ox.beginPath(); ox.moveTo(48, 22); ox.lineTo(48, 78); ox.stroke();
        ox.fillStyle = frameCol;
        ox.beginPath(); ox.moveTo(26, 32); ox.quadraticCurveTo(48, 12, 70, 32); ox.closePath(); ox.fill();
        ox.beginPath(); ox.moveTo(36, 68); ox.lineTo(48, 84); ox.lineTo(60, 68); ox.closePath(); ox.fill();
      } else {
        // Geschnitzte Galionsfigur nach rechts geneigt
        const pal = {
          fh_lion: '#eab308', fh_mermaid: '#38bdf8', fh_reaper: '#94a3b8', fh_neptune: '#2dd4bf',
          fh_eagle: '#d97706', fh_sungod: '#fde047', fh_scroll: '#ca8a04', fh_ghost: '#10b981'
        }[k] || '#eab308';
        ox.fillStyle = pal; ox.strokeStyle = '#1c1208'; ox.lineWidth = 3;
        ox.beginPath();
        ox.moveTo(18, 72);
        ox.quadraticCurveTo(42, 42, 76, 26);
        ox.quadraticCurveTo(68, 58, 34, 78);
        ox.closePath();
        ox.fill(); ox.stroke();
        ox.beginPath(); ox.arc(68, 30, 11, 0, Math.PI * 2); ox.fill(); ox.stroke();
      }
      window.SHIP_ORNAMENTS_ATLAS.fallbackSprites[k] = cnv;
    }
  }

  const exts = ['tex_ship_ornaments.jpg', 'tex_ship_ornaments.jpeg', 'tex_ship_ornaments.png', 'tex_ship_ornaments.webp'];
  let idx = 0;
  const img = new Image();
  img.onload = () => {
    const build = () => {
      const cleaned = chromaCleanBlackOrWhiteToCanvas(img, false);
      const cw = cleaned.canvas.width / 4, ch = cleaned.canvas.height / 3;
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 4; c++) {
          const k = keys[r][c];
          const spr = extractTightSprite(cleaned.canvas, cleaned.ctx, c * cw, r * ch, cw, ch, 96, 96, 0.03, cleaned.tainted);
          if (spr) window.SHIP_ORNAMENTS_ATLAS.sprites[k] = spr;
        }
      }
      window.SHIP_ORNAMENTS_ATLAS.loaded = true;
    };
    if (document.getElementById('gpuChromaSvgDefs')) build(); else setTimeout(build, 30);
  };
  img.onerror = () => { idx++; if (idx < exts.length) img.src = exts[idx]; };
  img.src = exts[0];
})();

window.getShipOrnamentSprite = function(key) {
  return (window.SHIP_ORNAMENTS_ATLAS.loaded && window.SHIP_ORNAMENTS_ATLAS.sprites[key])
    || window.SHIP_ORNAMENTS_ATLAS.fallbackSprites[key]
    || null;
};


// ============================================================================
// 2k. ENTDECKUNGEN- & NATUREREIGNIS-ATLANTEN (tex_discoveries_25d.jpg [6×4]
//     & tex_phenomena_25d.jpg [4×3] + lebendige 2.5D-Fallbacks!)
// ============================================================================
window.DISCOVERIES_25D_ATLAS = { loaded: false, sprites: {}, fallbackSprites: {} };
window.PHENOMENA_25D_ATLAS   = { loaded: false, sprites: {}, fallbackSprites: {} };

(function initDiscoveriesAndPhenomenaAtlases() {
  const discKeys = [
    ['blue_hole',      'whale_breach',   'biolum_lagoon', 'coral_arch',    'sea_turtles',    'hydro_vent'],
    ['flamingos',      'salt_pyramids',  'galleon_wreck', 'piton_spires',  'manatees',       'macaw_cliffs'],
    ['jungle_falls',   'volcano_crater', 'mud_volcano',   'tepui_mesa',    'crystal_cave',   'youth_spring'],
    ['maya_pyramid',   'colossal_head',  'cliff_tower',   'cenote_altar',  'giant_anchor',   'petroglyphs']
  ];

  const phenKeys = [
    ['phen_waterspout', 'phen_catatumbo',     'phen_st_elmo',  'phen_rainbow'],
    ['phen_baitball',   'phen_sargasso',      'phen_undersea_volc', 'phen_white_whale'],
    ['phen_butterflies','phen_meteor',        'phen_red_tide', 'phen_mirage']
  ];

  // Lebendige prozedurale 2.5D-Vignetten für alle 24 Entdeckungen + 12 Naturereignisse!
  const buildFallbackVignette = (k) => {
    const cnv = document.createElement('canvas');
    cnv.width = 128; cnv.height = 128;
    const dx = cnv.getContext('2d');

    dx.fillStyle = 'rgba(0,0,0,0.35)';
    dx.beginPath(); dx.ellipse(64, 96, 46, 18, 0, 0, Math.PI * 2); dx.fill();

    if (k === 'blue_hole' || k === 'cenote_altar') {
      const g = dx.createRadialGradient(64, 76, 8, 64, 76, 44);
      g.addColorStop(0, '#020617'); g.addColorStop(0.55, '#1d4ed8'); g.addColorStop(0.85, '#2dd4bf'); g.addColorStop(1, 'rgba(45,212,191,0)');
      dx.fillStyle = g; dx.beginPath(); dx.ellipse(64, 76, 46, 26, 0, 0, Math.PI * 2); dx.fill();
    } else if (k === 'volcano_crater' || k === 'phen_undersea_volc' || k === 'phen_meteor') {
      dx.fillStyle = '#44403c'; dx.strokeStyle = '#1c1917'; dx.lineWidth = 2.5;
      dx.beginPath(); dx.moveTo(20, 96); dx.lineTo(46, 42); dx.lineTo(82, 42); dx.lineTo(108, 96); dx.closePath(); dx.fill(); dx.stroke();
      dx.fillStyle = k === 'phen_meteor' ? '#4ade80' : '#f97316';
      dx.beginPath(); dx.ellipse(64, 43, 17, 7, 0, 0, Math.PI * 2); dx.fill();
    } else if (k === 'maya_pyramid' || k === 'cliff_tower' || k === 'colossal_head' || k === 'petroglyphs') {
      dx.fillStyle = '#78716c'; dx.strokeStyle = '#292524'; dx.lineWidth = 2.5;
      dx.fillRect(28, 72, 72, 22); dx.strokeRect(28, 72, 72, 22);
      dx.fillRect(38, 52, 52, 20); dx.strokeRect(38, 52, 52, 20);
      dx.fillRect(48, 34, 32, 18); dx.strokeRect(48, 34, 32, 18);
    } else if (k === 'flamingos') {
      dx.fillStyle = 'rgba(45,212,191,0.45)';
      dx.beginPath(); dx.ellipse(64, 84, 42, 16, 0, 0, Math.PI * 2); dx.fill();
      for (const fx of [42, 58, 74, 86]) {
        dx.fillStyle = '#fb7185';
        dx.beginPath(); dx.ellipse(fx, 68, 7, 4.5, 0, 0, Math.PI * 2); dx.fill();
        dx.strokeStyle = '#f43f5e'; dx.lineWidth = 2;
        dx.beginPath(); dx.moveTo(fx + 4, 68); dx.lineTo(fx + 6, 54); dx.moveTo(fx, 72); dx.lineTo(fx, 84); dx.stroke();
      }
    } else if (k === 'whale_breach' || k === 'phen_white_whale') {
      dx.fillStyle = k === 'phen_white_whale' ? '#f1f5f9' : '#1e3a8a';
      dx.strokeStyle = '#0f172a'; dx.lineWidth = 2.4;
      dx.beginPath(); dx.moveTo(34, 88); dx.quadraticCurveTo(56, 26, 88, 52); dx.quadraticCurveTo(72, 82, 34, 88); dx.fill(); dx.stroke();
    } else if (k === 'phen_waterspout') {
      const wg = dx.createLinearGradient(64, 16, 64, 98);
      wg.addColorStop(0, '#475569'); wg.addColorStop(0.5, '#94a3b8'); wg.addColorStop(1, '#e0f2fe');
      dx.fillStyle = wg;
      dx.beginPath(); dx.moveTo(38, 18); dx.lineTo(90, 18); dx.lineTo(70, 96); dx.lineTo(58, 96); dx.closePath(); dx.fill();
    } else if (k === 'phen_rainbow') {
      const cols = ['#ef4444', '#f59e0b', '#eab308', '#22c55e', '#38bdf8'];
      cols.forEach((cl, idx) => {
        dx.strokeStyle = cl; dx.lineWidth = 3.2;
        dx.beginPath(); dx.arc(64, 92, 44 - idx * 3.5, Math.PI, 0); dx.stroke();
      });
    } else {
      const glow = dx.createRadialGradient(64, 66, 6, 64, 66, 38);
      glow.addColorStop(0, '#fde047'); glow.addColorStop(0.55, '#10b981'); glow.addColorStop(1, 'rgba(16,185,129,0)');
      dx.fillStyle = glow;
      dx.beginPath(); dx.arc(64, 66, 38, 0, Math.PI * 2); dx.fill();
    }
    return cnv;
  };

  for (const row of discKeys) for (const k of row) window.DISCOVERIES_25D_ATLAS.fallbackSprites[k] = buildFallbackVignette(k);
  for (const row of phenKeys) for (const k of row) window.PHENOMENA_25D_ATLAS.fallbackSprites[k]   = buildFallbackVignette(k);

  // 1. Lade tex_discoveries_25d.jpg (6 Spalten × 4 Zeilen)
  {
    const exts = ['tex_discoveries_25d.jpg', 'tex_discoveries_25d.jpeg', 'tex_discoveries_25d.png', 'tex_discoveries_25d.webp'];
    let idx = 0;
    const img = new Image();
    img.onload = () => {
      const build = () => {
        const cleaned = chromaCleanBlackOrWhiteToCanvas(img, false);
        const cw = cleaned.canvas.width / 6, ch = cleaned.canvas.height / 4;
        for (let r = 0; r < 4; r++) {
          for (let c = 0; c < 6; c++) {
            const k = discKeys[r][c];
            const spr = extractTightSprite(cleaned.canvas, cleaned.ctx, c * cw, r * ch, cw, ch, 144, 144, 0.03, cleaned.tainted);
            if (spr) window.DISCOVERIES_25D_ATLAS.sprites[k] = spr;
          }
        }
        window.DISCOVERIES_25D_ATLAS.loaded = true;
      };
      if (document.getElementById('gpuChromaSvgDefs')) build(); else setTimeout(build, 30);
    };
    img.onerror = () => { idx++; if (idx < exts.length) img.src = exts[idx]; };
    img.src = exts[0];
  }

  // 2. Lade tex_phenomena_25d.jpg (4 Spalten × 3 Zeilen)
  {
    const exts = ['tex_phenomena_25d.jpg', 'tex_phenomena_25d.jpeg', 'tex_phenomena_25d.png', 'tex_phenomena_25d.webp'];
    let idx = 0;
    const img = new Image();
    img.onload = () => {
      const build = () => {
        const cleaned = chromaCleanBlackOrWhiteToCanvas(img, false);
        const cw = cleaned.canvas.width / 4, ch = cleaned.canvas.height / 3;
        for (let r = 0; r < 3; r++) {
          for (let c = 0; c < 4; c++) {
            const k = phenKeys[r][c];
            const spr = extractTightSprite(cleaned.canvas, cleaned.ctx, c * cw, r * ch, cw, ch, 152, 152, 0.03, cleaned.tainted);
            if (spr) window.PHENOMENA_25D_ATLAS.sprites[k] = spr;
          }
        }
        window.PHENOMENA_25D_ATLAS.loaded = true;
      };
      if (document.getElementById('gpuChromaSvgDefs')) build(); else setTimeout(build, 30);
    };
    img.onerror = () => { idx++; if (idx < exts.length) img.src = exts[idx]; };
    img.src = exts[0];
  }
})();

window.getDiscoveryOrPhenomenonSprite = function(sprKey) {
  if (!sprKey) return null;
  if (String(sprKey).startsWith('phen_')) {
    return (window.PHENOMENA_25D_ATLAS.loaded && window.PHENOMENA_25D_ATLAS.sprites[sprKey])
      || window.PHENOMENA_25D_ATLAS.fallbackSprites[sprKey]
      || null;
  }
  return (window.DISCOVERIES_25D_ATLAS.loaded && window.DISCOVERIES_25D_ATLAS.sprites[sprKey])
    || window.DISCOVERIES_25D_ATLAS.fallbackSprites[sprKey]
    || null;
};


// ============================================================================
// 2l. 1714-MARINEKOMPASS & KAPITÄNS-FERNROHR (tex_hud_compass.jpg & tex_hud_spyglass.jpg)
//     Alle Einzelteile einzeln drehbar gelagert + edle Sammlerstück-Fallbacks!
// ============================================================================
window.HUD_INSTRUMENTS_ATLAS = {
  compassLoaded: false,
  spyglassLoaded: false,
  sprites: {},
  fallbackSprites: {},
  spyglassIconDataUrl: null
};

(function initHudInstrumentsAtlases() {
  // --- A. Museum-Grade Prozeduraler 1714-Fallback für alle 9 Instrument-Bauteile ---
  // 1) compass_dial (256×256: 32-Strich-Pergament-Windrose, Nord = Oben)
  {
    const cnv = document.createElement('canvas');
    cnv.width = 256; cnv.height = 256;
    const cx = cnv.getContext('2d');
    cx.translate(128, 128);
    const pg = cx.createRadialGradient(-14, -14, 10, 0, 0, 116);
    pg.addColorStop(0, '#fcf6e3'); pg.addColorStop(0.72, '#e6d5ad'); pg.addColorStop(1, '#b59a64');
    cx.fillStyle = pg;
    cx.beginPath(); cx.arc(0, 0, 114, 0, Math.PI * 2); cx.fill();

    // Feine Rhumb-Lines & Gradteilungen
    cx.strokeStyle = 'rgba(71, 46, 14, 0.28)'; cx.lineWidth = 1;
    for (let i = 0; i < 32; i++) {
      const a = (i / 32) * Math.PI * 2;
      cx.beginPath(); cx.moveTo(0, 0); cx.lineTo(Math.cos(a) * 102, Math.sin(a) * 102); cx.stroke();
    }
    cx.strokeStyle = '#5c3d10'; cx.lineWidth = 2;
    cx.beginPath(); cx.arc(0, 0, 104, 0, Math.PI * 2); cx.stroke();
    cx.beginPath(); cx.arc(0, 0, 96, 0, Math.PI * 2); cx.stroke();

    // 8-zackiger Nebenkranz + 4-zackiger Hauptstern der Windrose
    for (let p = 0; p < 8; p++) {
      const a = (p / 8) * Math.PI * 2 - Math.PI * 0.5;
      const isMain = (p % 2 === 0);
      const rTip = isMain ? 88 : 64;
      const rSide = isMain ? 18 : 12;
      cx.save();
      cx.rotate(a);
      cx.fillStyle = p === 0 ? '#991b1b' : (isMain ? '#b45309' : '#334155');
      cx.beginPath(); cx.moveTo(0, 0); cx.lineTo(rTip, 0); cx.lineTo(rSide, -rSide * 0.55); cx.closePath(); cx.fill();
      cx.fillStyle = p === 0 ? '#fde047' : (isMain ? '#fef3c7' : '#cbd5e1');
      cx.beginPath(); cx.moveTo(0, 0); cx.lineTo(rTip, 0); cx.lineTo(rSide, rSide * 0.55); cx.closePath(); cx.fill();
      cx.strokeStyle = '#291a05'; cx.lineWidth = 1.2;
      cx.beginPath(); cx.moveTo(rTip, 0); cx.lineTo(rSide, -rSide * 0.55); cx.lineTo(0, 0); cx.lineTo(rSide, rSide * 0.55); cx.closePath(); cx.stroke();
      cx.restore();
    }

    // Französische Lilie (Fleur-de-Lis) an der Nordspitze & Kalligraphie N/O/S/W
    cx.fillStyle = '#991b1b'; cx.strokeStyle = '#d4af37'; cx.lineWidth = 1.5;
    cx.beginPath();
    cx.moveTo(0, -106); cx.quadraticCurveTo(9, -92, 3, -82); cx.lineTo(-3, -82); cx.quadraticCurveTo(-9, -92, 0, -106);
    cx.fill(); cx.stroke();

    cx.font = "400 20.5px 'Pirata One', Georgia, serif"; cx.textAlign = 'center'; cx.textBaseline = 'middle';
    cx.fillStyle = '#7f1d1d'; cx.fillText('N', 0, -68);
    cx.fillStyle = '#291a05';
    cx.fillText('E', 70, 0); cx.fillText('S', 0, 70); cx.fillText('W', -70, 0);
    window.HUD_INSTRUMENTS_ATLAS.fallbackSprites.compass_dial = cnv;
  }

  // 2) compass_bezel (256×256: Kardanischer Außenring mit hohler Mitte!)
  {
    const cnv = document.createElement('canvas');
    cnv.width = 256; cnv.height = 256;
    const cx = cnv.getContext('2d');
    cx.translate(128, 128);
    // Kardan-Bügel & seitliche Drehzapfen
    cx.strokeStyle = '#4a320a'; cx.lineWidth = 6;
    cx.beginPath(); cx.arc(0, 0, 120, -Math.PI * 0.14, Math.PI * 1.14); cx.stroke();
    cx.fillStyle = '#ca8a04'; cx.strokeStyle = '#291a05'; cx.lineWidth = 2;
    cx.fillRect(-125, -8, 12, 16); cx.strokeRect(-125, -8, 12, 16);
    cx.fillRect(113, -8, 12, 16);  cx.strokeRect(113, -8, 12, 16);

    const bg = cx.createLinearGradient(-110, -110, 110, 110);
    bg.addColorStop(0, '#fef08a'); bg.addColorStop(0.28, '#ca8a04'); bg.addColorStop(0.55, '#593d0b'); bg.addColorStop(0.82, '#eab308'); bg.addColorStop(1, '#713f12');
    cx.strokeStyle = bg; cx.lineWidth = 18;
    cx.beginPath(); cx.arc(0, 0, 105, 0, Math.PI * 2); cx.stroke();
    cx.strokeStyle = '#291a05'; cx.lineWidth = 2.2;
    cx.beginPath(); cx.arc(0, 0, 96, 0, Math.PI * 2); cx.stroke();
    cx.beginPath(); cx.arc(0, 0, 114, 0, Math.PI * 2); cx.stroke();

    for (let deg = 0; deg < 360; deg += 10) {
      const r = (deg * Math.PI) / 180;
      cx.strokeStyle = deg % 30 === 0 ? '#291a05' : 'rgba(41,26,5,0.55)';
      cx.lineWidth = deg % 30 === 0 ? 2 : 1;
      cx.beginPath();
      cx.moveTo(Math.cos(r) * 98, Math.sin(r) * 98);
      cx.lineTo(Math.cos(r) * (deg % 30 === 0 ? 108 : 104), Math.sin(r) * (deg % 30 === 0 ? 108 : 104));
      cx.stroke();
    }
    window.HUD_INSTRUMENTS_ATLAS.fallbackSprites.compass_bezel = cnv;
  }

  // 3) compass_needle (192×64: Kursnadel nach RECHTS zeigend)
  {
    const cnv = document.createElement('canvas');
    cnv.width = 192; cnv.height = 64;
    const cx = cnv.getContext('2d');
    cx.translate(96, 32);
    cx.fillStyle = '#b91c1c'; cx.strokeStyle = '#fde047'; cx.lineWidth = 1.6;
    cx.beginPath(); cx.moveTo(78, 0); cx.lineTo(8, -9); cx.lineTo(0, 0); cx.lineTo(8, 9); cx.closePath(); cx.fill(); cx.stroke();
    cx.fillStyle = '#334155';
    cx.beginPath(); cx.moveTo(-68, 0); cx.lineTo(-8, -7); cx.lineTo(0, 0); cx.lineTo(-8, 7); cx.closePath(); cx.fill(); cx.stroke();
    cx.fillStyle = '#eab308'; cx.strokeStyle = '#291a05'; cx.lineWidth = 2;
    cx.beginPath(); cx.arc(0, 0, 9.5, 0, Math.PI * 2); cx.fill(); cx.stroke();
    cx.fillStyle = '#dc2626';
    cx.beginPath(); cx.arc(0, 0, 4, 0, Math.PI * 2); cx.fill();
    window.HUD_INSTRUMENTS_ATLAS.fallbackSprites.compass_needle = cnv;
  }

  // 4) compass_wind_vane (192×64: Gebläuter Stahl-Windpfeil nach RECHTS) & compass_plaque (220×64)
  {
    const cnv = document.createElement('canvas');
    cnv.width = 192; cnv.height = 64;
    const cx = cnv.getContext('2d');
    cx.translate(96, 32);
    cx.strokeStyle = '#38bdf8'; cx.lineWidth = 4;
    cx.beginPath(); cx.moveTo(-64, 0); cx.lineTo(62, 0); cx.stroke();
    cx.fillStyle = '#0284c7'; cx.strokeStyle = '#e0f2fe'; cx.lineWidth = 1.5;
    cx.beginPath(); cx.moveTo(76, 0); cx.lineTo(50, -10); cx.lineTo(56, 0); cx.lineTo(50, 10); cx.closePath(); cx.fill(); cx.stroke();
    // Silberne Fiederung am Ende
    cx.fillStyle = '#bae6fd';
    cx.beginPath(); cx.moveTo(-48, 0); cx.lineTo(-70, -9); cx.lineTo(-62, 0); cx.lineTo(-70, 9); cx.closePath(); cx.fill();
    window.HUD_INSTRUMENTS_ATLAS.fallbackSprites.compass_wind_vane = cnv;

    const pl = document.createElement('canvas');
    pl.width = 220; pl.height = 64;
    const px = pl.getContext('2d');
    const mg = px.createLinearGradient(0, 8, 0, 56);
    mg.addColorStop(0, '#451a03'); mg.addColorStop(0.5, '#291205'); mg.addColorStop(1, '#140802');
    px.fillStyle = mg; px.strokeStyle = '#d4af37'; px.lineWidth = 3;
    px.beginPath(); px.roundRect(10, 12, 200, 40, 18); px.fill(); px.stroke();
    px.fillStyle = '#fef08a';
    px.beginPath(); px.arc(24, 32, 3.2, 0, Math.PI * 2); px.arc(196, 32, 3.2, 0, Math.PI * 2); px.fill();
    window.HUD_INSTRUMENTS_ATLAS.fallbackSprites.compass_plaque = pl;
  }

  // 5) spyglass_bezel, spyglass_reticle, spyglass_gear & spyglass_prop
  {
    const bz = document.createElement('canvas');
    bz.width = 384; bz.height = 384;
    const bx = bz.getContext('2d');
    bx.translate(192, 192);
    // Genähter Mahagoni-Lederring außen + gravierter Messing-Okkularring innen
    bx.strokeStyle = '#291409'; bx.lineWidth = 24;
    bx.beginPath(); bx.arc(0, 0, 174, 0, Math.PI * 2); bx.stroke();
    bx.strokeStyle = 'rgba(217,179,115,0.48)'; bx.lineWidth = 1.6; bx.setLineDash([6, 5]);
    bx.beginPath(); bx.arc(0, 0, 181, 0, Math.PI * 2); bx.stroke(); bx.setLineDash([]);

    const bg = bx.createLinearGradient(-160, -160, 160, 160);
    bg.addColorStop(0, '#fef08a'); bg.addColorStop(0.25, '#ca8a04'); bg.addColorStop(0.5, '#593d0b'); bg.addColorStop(0.78, '#eab308'); bg.addColorStop(1, '#713f12');
    bx.strokeStyle = bg; bx.lineWidth = 20;
    bx.beginPath(); bx.arc(0, 0, 154, 0, Math.PI * 2); bx.stroke();
    bx.strokeStyle = '#291a05'; bx.lineWidth = 2.5;
    bx.beginPath(); bx.arc(0, 0, 144, 0, Math.PI * 2); bx.stroke();
    bx.beginPath(); bx.arc(0, 0, 164, 0, Math.PI * 2); bx.stroke();
    for (let rv = 0; rv < 12; rv++) {
      const a = (rv / 12) * Math.PI * 2 + Math.PI / 12;
      bx.fillStyle = '#fef9c3';
      bx.beginPath(); bx.arc(Math.cos(a) * 154, Math.sin(a) * 154, 3.6, 0, Math.PI * 2); bx.fill();
    }
    window.HUD_INSTRUMENTS_ATLAS.fallbackSprites.spyglass_bezel = bz;

    const rt = document.createElement('canvas');
    rt.width = 320; rt.height = 320;
    const rx = rt.getContext('2d');
    rx.translate(160, 160);
    rx.strokeStyle = 'rgba(253, 224, 71, 0.55)'; rx.lineWidth = 1.4;
    rx.beginPath(); rx.arc(0, 0, 142, 0, Math.PI * 2); rx.stroke();
    rx.beginPath();
    rx.moveTo(-125, 0); rx.lineTo(-18, 0); rx.moveTo(18, 0); rx.lineTo(125, 0);
    rx.moveTo(0, -125); rx.lineTo(0, -18); rx.moveTo(0, 18); rx.lineTo(0, 125);
    rx.stroke();
    window.HUD_INSTRUMENTS_ATLAS.fallbackSprites.spyglass_reticle = rt;

    const gr = document.createElement('canvas');
    gr.width = 256; gr.height = 256;
    const gx = gr.getContext('2d');
    gx.translate(128, 128);
    gx.strokeStyle = '#eab308'; gx.lineWidth = 5;
    gx.beginPath(); gx.arc(0, 0, 96, 0, Math.PI * 2); gx.stroke();
    for (let t = 0; t < 36; t++) {
      const a = (t / 36) * Math.PI * 2;
      gx.strokeStyle = '#ca8a04'; gx.lineWidth = 3.5;
      gx.beginPath(); gx.moveTo(Math.cos(a) * 96, Math.sin(a) * 96); gx.lineTo(Math.cos(a) * 105, Math.sin(a) * 105); gx.stroke();
    }
    for (let gIdx = 0; gIdx < 4; gIdx++) {
      const a = (gIdx / 4) * Math.PI * 2;
      gx.fillStyle = gIdx % 2 === 0 ? '#10b981' : '#f59e0b';
      gx.beginPath(); gx.arc(Math.cos(a) * 96, Math.sin(a) * 96, 5.5, 0, Math.PI * 2); gx.fill();
    }
    window.HUD_INSTRUMENTS_ATLAS.fallbackSprites.spyglass_gear = gr;

    const pr = document.createElement('canvas');
    pr.width = 96; pr.height = 96;
    const px = pr.getContext('2d');
    px.save(); px.translate(48, 48); px.rotate(-0.62);
    px.fillStyle = '#451a03'; px.strokeStyle = '#eab308'; px.lineWidth = 2.5;
    px.fillRect(-34, -9, 36, 18); px.strokeRect(-34, -9, 36, 18);
    px.fillStyle = '#ca8a04';
    px.fillRect(2, -7, 20, 14); px.fillRect(22, -5.5, 16, 11);
    px.fillStyle = '#38bdf8'; px.fillRect(-37, -8, 4, 16);
    px.restore();
    window.HUD_INSTRUMENTS_ATLAS.fallbackSprites.spyglass_prop = pr;
  }

  // Präzisions-Auto-Zentrierer für kreisrunde Ringe, Strichplatten, Zahnräder & Windrosen:
  // Vermisst die tatsächliche sichtbare Kreis-Bounding-Box in der KI-Zelle und legt den wahren
  // geometrischen Kreismittelpunkt exakt auf (outW/2, outH/2) -> 0.0 px Versatz & kein Eiern beim Drehen!
  const extractAutoCenteredCircle = (cnv, cctx, sx, sy, sw, sh, outSz, padRatio = 0.02, isTainted = false) => {
    const out = document.createElement('canvas');
    out.width = outSz; out.height = outSz;
    const octx = out.getContext('2d');
    const ix = Math.max(0, Math.floor(sx)), iy = Math.max(0, Math.floor(sy));
    const iw = Math.min(cnv.width - ix, Math.floor(sw)), ih = Math.min(cnv.height - iy, Math.floor(sh));

    if (!isTainted && iw > 8 && ih > 8) {
      try {
        const d = cctx.getImageData(ix, iy, iw, ih).data;
        let minX = iw, maxX = -1, minY = ih, maxY = -1;
        const margin = 4;
        for (let y = margin; y < ih - margin; y++) {
          for (let x = margin; x < iw - margin; x++) {
            const off = (y * iw + x) * 4;
            if (d[off + 3] > 45 && (d[off] + d[off + 1] + d[off + 2]) > 48) {
              if (x < minX) minX = x;
              if (x > maxX) maxX = x;
              if (y < minY) minY = y;
              if (y > maxY) maxY = y;
            }
          }
        }
        if (maxX > minX + 16 && maxY > minY + 16) {
          const cxLocal = (minX + maxX) * 0.5;
          const cyLocal = (minY + maxY) * 0.5;
          const halfSpan = Math.max(maxX - minX, maxY - minY) * 0.5;

          // Bei hohlen Ringen zusätzlich den echten Innenradius (Glasöffnung) entlang der 4 Hauptachsen messen!
          let innerSum = 0, innerCnt = 0;
          const cxi = Math.round(cxLocal), cyi = Math.round(cyLocal);
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            for (let r = Math.round(halfSpan * 0.18); r < Math.round(halfSpan * 0.96); r++) {
              const px = cxi + dx * r, py = cyi + dy * r;
              if (px >= 0 && px < iw && py >= 0 && py < ih) {
                const off = (py * iw + px) * 4;
                if (d[off + 3] > 90 && (d[off] + d[off + 1] + d[off + 2]) > 65) {
                  innerSum += r; innerCnt++; break;
                }
              }
            }
          }
          const padPx = outSz * padRatio;
          const drawScale = (outSz * 0.5 - padPx) / halfSpan;
          // Symmetrisches Quadrat um (ix + cxLocal, iy + cyLocal) exakt zentriert auf outSz×outSz abbilden!
          const srcLeft = ix + cxLocal - halfSpan;
          const srcTop  = iy + cyLocal - halfSpan;
          const srcSide = halfSpan * 2;
          octx.drawImage(cnv, srcLeft, srcTop, srcSide, srcSide, padPx, padPx, outSz - padPx * 2, outSz - padPx * 2);

          out._outerRadiusFrac = (0.5 - padRatio);
          if (innerCnt >= 3) {
            out._innerRadiusFrac = ((innerSum / innerCnt) * drawScale) / outSz;
          }
          return out;
        }
      } catch (e) {}
    }

    const px = sw * padRatio, py = sh * padRatio;
    octx.drawImage(cnv, sx + px, sy + py, sw - px * 2, sh - py * 2, 0, 0, outSz, outSz);
    return out;
  };

  // Zentriert Kompassnadeln & Windpfeile exakt auf ihren verdickten Drehzapfen (maximale vertikale Dicke)!
  const extractPivotCenteredPointer = (cnv, cctx, sx, sy, sw, sh, outW, outH, isTainted = false) => {
    const ix = Math.max(0, Math.floor(sx)), iy = Math.max(0, Math.floor(sy));
    const iw = Math.min(cnv.width - ix, Math.floor(sw)), ih = Math.min(cnv.height - iy, Math.floor(sh));
    if (!isTainted && iw > 8 && ih > 8) {
      try {
        const d = cctx.getImageData(ix, iy, iw, ih).data;
        let minX = iw, maxX = -1, minY = ih, maxY = -1;
        const colSpan = new Int16Array(iw);
        for (let x = 4; x < iw - 4; x++) {
          let cMin = ih, cMax = -1;
          for (let y = 4; y < ih - 4; y++) {
            const off = (y * iw + x) * 4;
            if (d[off + 3] > 50 && (d[off] + d[off + 1] + d[off + 2]) > 50) {
              if (x < minX) minX = x;
              if (x > maxX) maxX = x;
              if (y < minY) minY = y;
              if (y > maxY) maxY = y;
              if (y < cMin) cMin = y;
              if (y > cMax) cMax = y;
            }
          }
          if (cMax >= cMin) colSpan[x] = cMax - cMin + 1;
        }
        if (maxX > minX + 12 && maxY > minY + 6) {
          // Suche den Drehzapfen im mittleren Drittel der Nadel (dort, wo die Nadelkappe am breitesten ist)
          let pivX = (minX + maxX) * 0.5;
          const searchL = Math.round(minX + (maxX - minX) * 0.30);
          const searchR = Math.round(minX + (maxX - minX) * 0.70);
          let bestH = 0, sumX = 0, cntX = 0;
          for (let x = searchL; x <= searchR; x++) {
            if (colSpan[x] > bestH) bestH = colSpan[x];
          }
          if (bestH > 0) {
            for (let x = searchL; x <= searchR; x++) {
              if (colSpan[x] >= bestH * 0.92) { sumX += x; cntX++; }
            }
            if (cntX > 0) pivX = sumX / cntX;
          }
          const pivY = (minY + maxY) * 0.5;
          const halfW = Math.max(pivX - minX, maxX - pivX) * 1.05;
          const halfH = Math.max(pivY - minY, maxY - pivY) * 1.08;
          const out = document.createElement('canvas');
          out.width = outW; out.height = outH;
          const octx = out.getContext('2d');
          octx.drawImage(cnv, ix + pivX - halfW, iy + pivY - halfH, halfW * 2, halfH * 2, 0, 0, outW, outH);
          return out;
        }
      } catch (e) {}
    }
    return extractTightSprite(cnv, cctx, sx, sy, sw, sh, outW, outH, 0.03, isTainted);
  };

  // --- B. Lade tex_hud_compass.jpg (2×2) ---
  {
    const exts = ['tex_hud_compass.jpg', 'tex_hud_compass.jpeg', 'tex_hud_compass.png', 'tex_hud_compass.webp'];
    let idx = 0;
    const img = new Image();
    img.onload = () => {
      const build = () => {
        const cleaned = chromaCleanBlackOrWhiteToCanvas(img, false);
        const cw = cleaned.canvas.width / 2, ch = cleaned.canvas.height / 2;
        window.HUD_INSTRUMENTS_ATLAS.sprites.compass_bezel  = extractAutoCenteredCircle(cleaned.canvas, cleaned.ctx, 0,  0,  cw, ch, 256, 0.02, cleaned.tainted);
        window.HUD_INSTRUMENTS_ATLAS.sprites.compass_dial   = extractAutoCenteredCircle(cleaned.canvas, cleaned.ctx, cw, 0,  cw, ch, 256, 0.02, cleaned.tainted);
        window.HUD_INSTRUMENTS_ATLAS.sprites.compass_needle = extractPivotCenteredPointer(cleaned.canvas, cleaned.ctx, 0, ch, cw, ch, 192, 72, cleaned.tainted);
        // Zelle Unten-Rechts: Obere Hälfte = Windpfeil, Untere Hälfte = Namens-Plakette!
        window.HUD_INSTRUMENTS_ATLAS.sprites.compass_wind_vane = extractPivotCenteredPointer(cleaned.canvas, cleaned.ctx, cw, ch, cw, ch * 0.52, 192, 68, cleaned.tainted);
        window.HUD_INSTRUMENTS_ATLAS.sprites.compass_plaque    = extractTightSprite(cleaned.canvas, cleaned.ctx, cw, ch * 1.48, cw, ch * 0.52, 232, 68, 0.03, cleaned.tainted);
        window.HUD_INSTRUMENTS_ATLAS.compassLoaded = true;
      };
      if (document.getElementById('gpuChromaSvgDefs')) build(); else setTimeout(build, 30);
    };
    img.onerror = () => { idx++; if (idx < exts.length) img.src = exts[idx]; };
    img.src = exts[0];
  }

  // --- C. Lade tex_hud_spyglass.jpg (2×2) ---
  {
    const exts = ['tex_hud_spyglass.jpg', 'tex_hud_spyglass.jpeg', 'tex_hud_spyglass.png', 'tex_hud_spyglass.webp'];
    let idx = 0;
    const img = new Image();
    img.onload = () => {
      const build = () => {
        const cleaned = chromaCleanBlackOrWhiteToCanvas(img, false);
        const cw = cleaned.canvas.width / 2, ch = cleaned.canvas.height / 2;
        window.HUD_INSTRUMENTS_ATLAS.sprites.spyglass_bezel   = extractAutoCenteredCircle(cleaned.canvas, cleaned.ctx, 0,  0,  cw, ch, 440, 0.015, cleaned.tainted);
        window.HUD_INSTRUMENTS_ATLAS.sprites.spyglass_reticle = extractAutoCenteredCircle(cleaned.canvas, cleaned.ctx, cw, 0,  cw, ch, 360, 0.02,  cleaned.tainted);
        window.HUD_INSTRUMENTS_ATLAS.sprites.spyglass_gear    = extractAutoCenteredCircle(cleaned.canvas, cleaned.ctx, 0,  ch, cw, ch, 280, 0.02,  cleaned.tainted);
        const propSpr = extractTightSprite(cleaned.canvas, cleaned.ctx, cw, ch, cw, ch, 96, 96, 0.03, cleaned.tainted);
        if (propSpr) {
          window.HUD_INSTRUMENTS_ATLAS.sprites.spyglass_prop = propSpr;
          try {
            const url = propSpr.toDataURL('image/png');
            window.HUD_INSTRUMENTS_ATLAS.spyglassIconDataUrl = url;
            const titleEl = document.getElementById('spyglassTitle');
            if (titleEl && url) {
              titleEl.innerHTML = `<img src="${url}" alt="" style="width:16px;height:16px;vertical-align:-3px;margin-right:3px;">[Z] Fernglas`;
            }
          } catch (e) {}
        }
        window.HUD_INSTRUMENTS_ATLAS.spyglassLoaded = true;
      };
      if (document.getElementById('gpuChromaSvgDefs')) build(); else setTimeout(build, 30);
    };
    img.onerror = () => { idx++; if (idx < exts.length) img.src = exts[idx]; };
    img.src = exts[0];
  }

  // --- D. GEISTERPIRATEN-KOMPASS & -FERNROHR (tex_hud_compass_ghost.jpg & tex_hud_spyglass_ghost.jpg) ---
  window.HUD_INSTRUMENTS_ATLAS.ghostSprites = {};
  window.HUD_INSTRUMENTS_ATLAS.ghostFallbackSprites = {};

  // Prozedurale Smaragd-/Treibholz-Fallbacks für Geister-Instrumente
  {
    const gd = document.createElement('canvas'); gd.width = 256; gd.height = 256;
    const gx = gd.getContext('2d'); gx.translate(128, 128);
    const rg = gx.createRadialGradient(0, 0, 8, 0, 0, 114);
    rg.addColorStop(0, '#064e3b'); rg.addColorStop(0.7, '#0f2925'); rg.addColorStop(1, '#041311');
    gx.fillStyle = rg; gx.beginPath(); gx.arc(0, 0, 114, 0, Math.PI * 2); gx.fill();
    gx.strokeStyle = '#34d399'; gx.lineWidth = 2; gx.beginPath(); gx.arc(0, 0, 102, 0, Math.PI * 2); gx.stroke();
    window.HUD_INSTRUMENTS_ATLAS.ghostFallbackSprites.compass_dial = gd;

    const gb = document.createElement('canvas'); gb.width = 256; gb.height = 256;
    const bx = gb.getContext('2d'); bx.translate(128, 128);
    bx.strokeStyle = '#2f7a67'; bx.lineWidth = 18; bx.beginPath(); bx.arc(0, 0, 104, 0, Math.PI * 2); bx.stroke();
    gb._innerRadiusFrac = 0.35;
    window.HUD_INSTRUMENTS_ATLAS.ghostFallbackSprites.compass_bezel = gb;

    const sgb = document.createElement('canvas'); sgb.width = 384; sgb.height = 384;
    const sbx = sgb.getContext('2d'); sbx.translate(192, 192);
    sbx.strokeStyle = '#11302a'; sbx.lineWidth = 26; sbx.beginPath(); sbx.arc(0, 0, 170, 0, Math.PI * 2); sbx.stroke();
    sbx.strokeStyle = '#2f7a67'; sbx.lineWidth = 18; sbx.beginPath(); sbx.arc(0, 0, 150, 0, Math.PI * 2); sbx.stroke();
    sgb._innerRadiusFrac = 0.335;
    sgb._outerRadiusFrac = 0.48;
    window.HUD_INSTRUMENTS_ATLAS.ghostFallbackSprites.spyglass_bezel = sgb;

    const sgr = document.createElement('canvas'); sgr.width = 320; sgr.height = 320;
    const srx = sgr.getContext('2d'); srx.translate(160, 160);
    srx.strokeStyle = 'rgba(52, 211, 153, 0.72)'; srx.lineWidth = 1.5;
    srx.beginPath(); srx.arc(0, 0, 142, 0, Math.PI * 2); srx.stroke();
    srx.beginPath();
    srx.moveTo(-128, 0); srx.lineTo(-20, 0); srx.moveTo(20, 0); srx.lineTo(128, 0);
    srx.moveTo(0, -128); srx.lineTo(0, -20); srx.moveTo(0, 20); srx.lineTo(0, 128);
    srx.stroke();
    window.HUD_INSTRUMENTS_ATLAS.ghostFallbackSprites.spyglass_reticle = sgr;
  }

  // Lade tex_hud_compass_ghost.jpg (vorzentriertes 1024×1024 2×2-Grid!)
  {
    const exts = ['tex_hud_compass_ghost.jpg', 'tex_hud_compass_ghost.jpeg', 'tex_hud_compass_ghost.png', 'tex_hud_compass_ghost.webp'];
    let idx = 0;
    const img = new Image();
    img.onload = () => {
      const build = () => {
        const cleaned = chromaCleanBlackOrWhiteToCanvas(img, false);
        const cw = cleaned.canvas.width / 2, ch = cleaned.canvas.height / 2;
        const bz = extractAutoCenteredCircle(cleaned.canvas, cleaned.ctx, 0, 0, cw, ch, 256, 0.02, cleaned.tainted);
        if (!bz._innerRadiusFrac) bz._innerRadiusFrac = 0.304;
        if (!bz._outerRadiusFrac) bz._outerRadiusFrac = 0.480;
        window.HUD_INSTRUMENTS_ATLAS.ghostSprites.compass_bezel     = bz;
        window.HUD_INSTRUMENTS_ATLAS.ghostSprites.compass_dial      = extractAutoCenteredCircle(cleaned.canvas, cleaned.ctx, cw, 0, cw, ch, 256, 0.02, cleaned.tainted);
        window.HUD_INSTRUMENTS_ATLAS.ghostSprites.compass_needle    = extractPivotCenteredPointer(cleaned.canvas, cleaned.ctx, 0, ch, cw, ch, 192, 72, cleaned.tainted);
        window.HUD_INSTRUMENTS_ATLAS.ghostSprites.compass_wind_vane = extractPivotCenteredPointer(cleaned.canvas, cleaned.ctx, cw, ch, cw, ch * 0.50, 192, 68, cleaned.tainted);
        window.HUD_INSTRUMENTS_ATLAS.ghostSprites.compass_plaque    = extractTightSprite(cleaned.canvas, cleaned.ctx, cw, ch * 1.50, cw, ch * 0.50, 232, 68, 0.03, cleaned.tainted);
        window.HUD_INSTRUMENTS_ATLAS.ghostCompassLoaded = true;
      };
      if (document.getElementById('gpuChromaSvgDefs')) build(); else setTimeout(build, 30);
    };
    img.onerror = () => { idx++; if (idx < exts.length) img.src = exts[idx]; };
    img.src = exts[0];
  }

  // Lade tex_hud_spyglass_ghost.jpg (vorzentriertes 1024×1024 2×2-Grid!)
  {
    const exts = ['tex_hud_spyglass_ghost.jpg', 'tex_hud_spyglass_ghost.jpeg', 'tex_hud_spyglass_ghost.png', 'tex_hud_spyglass_ghost.webp'];
    let idx = 0;
    const img = new Image();
    img.onload = () => {
      const build = () => {
        const cleaned = chromaCleanBlackOrWhiteToCanvas(img, false);
        const cw = cleaned.canvas.width / 2, ch = cleaned.canvas.height / 2;
        const bz = extractAutoCenteredCircle(cleaned.canvas, cleaned.ctx, 0, 0, cw, ch, 440, 0.015, cleaned.tainted);
        if (!bz._innerRadiusFrac) bz._innerRadiusFrac = 0.321;
        if (!bz._outerRadiusFrac) bz._outerRadiusFrac = 0.482;
        window.HUD_INSTRUMENTS_ATLAS.ghostSprites.spyglass_bezel   = bz;
        window.HUD_INSTRUMENTS_ATLAS.ghostSprites.spyglass_reticle = extractAutoCenteredCircle(cleaned.canvas, cleaned.ctx, cw, 0, cw, ch, 360, 0.02, cleaned.tainted);
        window.HUD_INSTRUMENTS_ATLAS.ghostSprites.spyglass_rose    = extractAutoCenteredCircle(cleaned.canvas, cleaned.ctx, 0, ch, cw, ch, 280, 0.02, cleaned.tainted);
        const propSpr = extractTightSprite(cleaned.canvas, cleaned.ctx, cw, ch, cw, ch, 96, 96, 0.03, cleaned.tainted);
        if (propSpr) {
          window.HUD_INSTRUMENTS_ATLAS.ghostSprites.spyglass_prop = propSpr;
          try { window.HUD_INSTRUMENTS_ATLAS.ghostSpyglassIconDataUrl = propSpr.toDataURL('image/png'); } catch (e) {}
        }
        window.HUD_INSTRUMENTS_ATLAS.ghostSpyglassLoaded = true;
      };
      if (document.getElementById('gpuChromaSvgDefs')) build(); else setTimeout(build, 30);
    };
    img.onerror = () => { idx++; if (idx < exts.length) img.src = exts[idx]; };
    img.src = exts[0];
  }
})();

window.getHudInstrumentSprite = function(key, forceGhost = null) {
  const useGhost = forceGhost !== null
    ? !!forceGhost
    : !!(window.isPlayerUsingGhostHudTheme && isPlayerUsingGhostHudTheme());
  if (useGhost) {
    const gs = window.HUD_INSTRUMENTS_ATLAS.ghostSprites && window.HUD_INSTRUMENTS_ATLAS.ghostSprites[key];
    if (gs) return gs;
    const gfb = window.HUD_INSTRUMENTS_ATLAS.ghostFallbackSprites && window.HUD_INSTRUMENTS_ATLAS.ghostFallbackSprites[key];
    if (gfb) return gfb;
  }
  return (window.HUD_INSTRUMENTS_ATLAS.sprites && window.HUD_INSTRUMENTS_ATLAS.sprites[key])
    || (window.HUD_INSTRUMENTS_ATLAS.fallbackSprites && window.HUD_INSTRUMENTS_ATLAS.fallbackSprites[key])
    || null;
};


// ============================================================================
// 2m. VOLUMETRISCHE 55°-DSCHUNGEL-, PALMEN- & KARST-CLUSTER (tex_jungle_clusters_25d.jpg, 4×3)
//     Zeile 0 (Dichter Regenwald): 0=rain_mahogany, 1=rain_ceiba,   2=rain_hillside, 3=rain_highland
//     Zeile 1 (Küste & Palmen):    0=palm_coconut,  1=palm_oasis,   2=palm_beach,    3=mangrove_dome
//     Zeile 2 (Lichtung & Karst):  0=bush_hibiscus, 1=savanna_acacia,2=karst_jungle, 3=bamboo_royals
// ============================================================================
window.JUNGLE_CLUSTERS_25D_ATLAS = { loaded: false, sprites: {}, fallbackSprites: {} };

(function initJungleClusters25DAtlas() {
  const keys = [
    ['rain_mahogany', 'rain_ceiba',     'rain_hillside', 'rain_highland'],
    ['palm_coconut',  'palm_oasis',     'palm_beach',    'mangrove_dome'],
    ['bush_hibiscus', 'savanna_acacia', 'karst_jungle',  'bamboo_royals']
  ];

  // Volumetrische 55°-Kugel-Kronen als Sofort-Fallback (kein plattes 90°-Aufstempeln mehr!)
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 4; c++) {
      const k = keys[r][c];
      const cnv = document.createElement('canvas');
      cnv.width = 192; cnv.height = 144;
      const jx = cnv.getContext('2d');
      jx.fillStyle = 'rgba(4, 18, 8, 0.48)';
      jx.beginPath(); jx.ellipse(96, 114, 72, 24, 0, 0, Math.PI * 2); jx.fill();

      const domes = r === 0
        ? [[-28, 86, 36], [28, 88, 34], [-10, 68, 42], [18, 72, 36], [0, 96, 38]]
        : (r === 1 ? [[-26, 84, 30], [24, 86, 30], [0, 68, 36]] : [[-22, 92, 28], [22, 94, 26], [0, 82, 32]]);

      for (const [dx, dy, rad] of domes) {
        const g = jx.createRadialGradient(96 + dx - rad * 0.32, dy - rad * 0.35, 3, 96 + dx, dy, rad);
        if (k === 'karst_jungle') {
          g.addColorStop(0, '#9ca3af'); g.addColorStop(0.55, '#4b5563'); g.addColorStop(1, '#1f2937');
        } else if (k === 'savanna_acacia') {
          g.addColorStop(0, '#a3e635'); g.addColorStop(0.55, '#4d7c0f'); g.addColorStop(1, '#1a2e05');
        } else {
          g.addColorStop(0, '#84cc16'); g.addColorStop(0.50, '#15803d'); g.addColorStop(1, '#052e16');
        }
        jx.fillStyle = g;
        jx.beginPath(); jx.arc(96 + dx, dy, rad, 0, Math.PI * 2); jx.fill();
      }
      window.JUNGLE_CLUSTERS_25D_ATLAS.fallbackSprites[k] = cnv;
    }
  }

  const exts = ['tex_jungle_clusters_25d.jpg', 'tex_jungle_clusters_25d.jpeg', 'tex_jungle_clusters_25d.png', 'tex_jungle_clusters_25d.webp'];
  let idx = 0;
  const img = new Image();
  img.onload = () => {
    const build = () => {
      const cleaned = chromaCleanBlackOrWhiteToCanvas(img, false);
      const cw = cleaned.canvas.width / 4, ch = cleaned.canvas.height / 3;
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 4; c++) {
          const k = keys[r][c];
          const spr = extractTightSprite(cleaned.canvas, cleaned.ctx, c * cw, r * ch, cw, ch, 224, 168, 0.02, cleaned.tainted);
          if (spr) window.JUNGLE_CLUSTERS_25D_ATLAS.sprites[k] = spr;
        }
      }
      window.JUNGLE_CLUSTERS_25D_ATLAS.loaded = true;
      // Kontur-Boden-Cache einmalig auffrischen, falls Waldboden-Schattierungen aktiv sind
      if (typeof LANDMASSES !== 'undefined') {
        LANDMASSES.forEach(l => { l._contourCacheDirty = true; });
      }
    };
    if (document.getElementById('gpuChromaSvgDefs')) build(); else setTimeout(build, 30);
  };
  img.onerror = () => { idx++; if (idx < exts.length) img.src = exts[idx]; };
  img.src = exts[0];
})();

window.getJungleCluster25DSprite = function(key) {
  return (window.JUNGLE_CLUSTERS_25D_ATLAS.loaded && window.JUNGLE_CLUSTERS_25D_ATLAS.sprites[key])
    || window.JUNGLE_CLUSTERS_25D_ATLAS.fallbackSprites[key]
    || null;
};


// ============================================================================
// 2n. GLOBALES 1714-MAHAGONI-&-MESSING- SOWIE GEISTERSCHIFF-HUD-KIT
//     Lädt tex_hud_ship_panel.jpg & tex_hud_ship_panel_ghost.jpg (identisches 1536×864-Layout),
//     stellt Außen-Schwarz per Rand-Flood-Fill frei (schützt das dunkle Edelholz im Inneren zu 100%!)
//     und schaltet das gesamte Spiel-UI & alle Menüs live zwischen Regulär & Geisterschiff um!
// ============================================================================
window.HUD_PANEL_THEME_ATLAS = {
  regular: { loaded: false, rawImg: null, cleanedCnv: null, urls: {}, sprites: {} },
  ghost:   { loaded: false, rawImg: null, cleanedCnv: null, urls: {}, sprites: {} },
  activeMode: null,
  _last9SliceSig: ''
};

(function initGlobal1714HudThemeKit() {
  const extractOpaqueSubRect = (img, sx, sy, sw, sh, outW, outH) => {
    const cnv = document.createElement('canvas');
    cnv.width = outW; cnv.height = outH;
    const ctx = cnv.getContext('2d');
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, outW, outH);
    let dataUrl = null;
    try { dataUrl = cnv.toDataURL('image/png'); } catch (e) {}
    return { canvas: cnv, dataUrl };
  };

  const loadThemeVariant = (modeKey, baseFile) => {
    const exts = [`${baseFile}.jpg`, `${baseFile}.jpeg`, `${baseFile}.png`, `${baseFile}.webp`];
    let idx = 0;
    const img = new Image();
    img.onload = () => {
      const build = () => {
        const W = img.naturalWidth || img.width || 1536;
        const H = img.naturalHeight || img.height || 864;
        const rx = v => Math.round((v / 1536) * W);
        const ry = v => Math.round((v / 864) * H);

        // GPU-SVG-Freisteller funktioniert zu 100% auch unter lokalem Chrome/Edge `file:///`!
        const cleaned = chromaCleanBlackOrWhiteToCanvas(img, false);
        const target = window.HUD_PANEL_THEME_ATLAS[modeKey];
        target.rawImg = img;
        target.cleanedCnv = cleaned.canvas;

        const woodObj = extractOpaqueSubRect(img, rx(430), ry(84), rx(900), ry(272), 512, 160);
        target.sprites.woodBoard = woodObj.canvas;
        if (woodObj.dataUrl) target.urls.woodBoard = woodObj.dataUrl;

        // Einzel-Sprites für Stückpforten-Pips (Innenfläche deckend + Rahmen freigestellt -> keine schwarzen Ecken & kein Ausstanzen dunkler Rohre!)
        const pipCoords = {
          closed:  [rx(112),  ry(608), rx(248), ry(248)],
          loading: [rx(456),  ry(608), rx(248), ry(248)],
          ready:   [rx(800),  ry(608), rx(248), ry(248)],
          damaged: [rx(1144), ry(608), rx(248), ry(248)]
        };
        for (const [pk, [px, py, pw, ph]] of Object.entries(pipCoords)) {
          const pCnv = document.createElement('canvas');
          pCnv.width = 48; pCnv.height = 48;
          const pCtx = pCnv.getContext('2d');
          // 1) Deckender Innenkern der Stückpforte (damit dunkle Kanonenmündungen tiefschwarz bleiben)
          pCtx.drawImage(img, px + pw * 0.14, py + ph * 0.14, pw * 0.72, ph * 0.72, 7, 7, 34, 34);
          // 2) Freigestellter äußerer Holz-/Messing-/Seepocken-Rahmen darüber
          pCtx.drawImage(cleaned.canvas, px, py, pw, ph, 0, 0, 48, 48);
          target.sprites['pip_' + pk] = pCnv;
          try { target.urls['pip_' + pk] = pCnv.toDataURL('image/png'); } catch (e) {}
        }

        target.loaded = true;
        window.HUD_PANEL_THEME_ATLAS.activeMode = null;
        window.HUD_PANEL_THEME_ATLAS._last9SliceSig = '';
        if (window.syncGlobal1714HudTheme) window.syncGlobal1714HudTheme();
        if (window.renderShipStatusPanel9Slice) window.renderShipStatusPanel9Slice(true);
        if (window.rebuildCannonPips) window.rebuildCannonPips();
      };
      if (document.getElementById('gpuChromaSvgDefs')) build(); else setTimeout(build, 30);
    };
    img.onerror = () => { idx++; if (idx < exts.length) img.src = exts[idx]; };
    img.src = exts[0];
  };

  loadThemeVariant('regular', 'tex_hud_ship_panel');
  loadThemeVariant('ghost',   'tex_hud_ship_panel_ghost');
})();

window.isPlayerUsingGhostHudTheme = function() {
  if (!window.player) return false;
  const ghostCls = player.clsKey === 'ghostship' || player.clsKey === 'phantom_sloop' || player.clsKey === 'dread_dutchman';
  return !!(ghostCls || player.isGhostShip || player.hasGhostVisual || (window.game && game.captain && game.captain.isGhostCaptain));
};

// UNVERZERRTES 1:1 9-SLICE-RENDERING FÜR DAS SCHIFFS-PANEL LINKS OBEN:
// Bewahrt das exakte Seitenverhältnis des Anker- bzw. Totenschädel-Medaillons und aller 4 Eckbeschläge,
// während der Rahmen dynamisch in Breite und Höhe mitwächst (auch bei 14..20 Stückpforten pro Breitseite!).
window.renderShipStatusPanel9Slice = function(force = false) {
  const panel = document.getElementById('shipStatusPanel');
  const bgCnv = document.getElementById('shipStatusPanelBgCanvas');
  if (!panel || !bgCnv) return;

  const wantGhost = window.isPlayerUsingGhostHudTheme();
  const modeKey = wantGhost ? 'ghost' : 'regular';
  const entry = window.HUD_PANEL_THEME_ATLAS[modeKey];
  if (!entry || !entry.loaded || !entry.rawImg || !entry.cleanedCnv) return;

  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const cssW = Math.max(260, Math.round(panel.offsetWidth || 372));
  const cssH = Math.max(165, Math.round(panel.offsetHeight || 220));
  const sig = `${modeKey}_${cssW}x${cssH}@${dpr}`;
  if (!force && window.HUD_PANEL_THEME_ATLAS._last9SliceSig === sig) return;
  window.HUD_PANEL_THEME_ATLAS._last9SliceSig = sig;

  bgCnv.width = Math.round(cssW * dpr);
  bgCnv.height = Math.round(cssH * dpr);
  const ctx = bgCnv.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cssW, cssH);

  const raw = entry.rawImg;
  const cln = entry.cleanedCnv;
  const W = cln.width || 1536;
  const H = cln.height || 864;
  const rx = v => Math.round((v / 1536) * W);
  const ry = v => Math.round((v / 864) * H);

  // Einheitlicher 1:1-Maßstab (~0.215) für Medaillon, Ecken & Messingleisten -> 0.0% Stauchung!
  const s = 0.215;

  // 1. Deckende Mahagoni- bzw. Geister-Treibholz-Innenfläche (in ruhigen Bahnen ohne Streckung)
  const inL = 13, inT = 13, inW = cssW - 26, inH = cssH - 26;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(inL, inT, inW, inH, 6);
  ctx.clip();
  const tileH = 112;
  for (let y = inT; y < inT + inH; y += tileH) {
    const drawH = Math.min(tileH, inT + inH - y);
    const srcRatio = drawH / tileH;
    ctx.drawImage(raw, rx(440), ry(86), rx(880), Math.max(8, Math.round(ry(268) * srcRatio)), inL, y, inW, drawH);
  }
  // Dezente Vignette am Innenrand für räumliche Tiefe unter den Messingleisten
  const vig = ctx.createLinearGradient(0, inT, 0, inT + inH);
  vig.addColorStop(0, 'rgba(0, 0, 0, 0.34)');
  vig.addColorStop(0.18, 'rgba(0, 0, 0, 0.06)');
  vig.addColorStop(0.82, 'rgba(0, 0, 0, 0.08)');
  vig.addColorStop(1, 'rgba(0, 0, 0, 0.42)');
  ctx.fillStyle = vig;
  ctx.fillRect(inL, inT, inW, inH);
  ctx.restore();

  // 2. Vier gerade Rahmenleisten (Oben, Unten, Links, Rechts) im Original-Querschnitt
  const tlW = Math.round(416 * s), tlH = Math.round(332 * s); // 89 × 71 px (exakt 1:1!)
  const trW = Math.round(192 * s), trH = Math.round(168 * s); // 41 × 36 px
  const blW = Math.round(192 * s), blH = Math.round(104 * s); // 41 × 22 px
  const brW = Math.round(192 * s), brH = Math.round(104 * s); // 41 × 22 px
  const edgeT = Math.round(76 * s);                           // 16 px Leistenstärke oben/unten
  const edgeS = Math.round(74 * s);                           // 16 px Leistenstärke links/rechts

  // Obere Messing-/Grünspan-Leiste (zwischen Anker-Medaillon links und Eckbeschlag rechts)
  if (cssW - tlW - trW > 2) {
    ctx.drawImage(cln, rx(428), ry(4), rx(904), ry(76), tlW - 2, 0, cssW - tlW - trW + 4, edgeT);
  }
  // Untere Messing-/Grünspan-Leiste
  if (cssW - blW - brW > 2) {
    ctx.drawImage(cln, rx(204), ry(360), rx(1128), ry(76), blW - 2, cssH - edgeT, cssW - blW - brW + 4, edgeT);
  }
  // Linke vertikale Leiste (unterhalb des Anker-/Schädel-Medaillons bis zur unteren Ecke)
  if (cssH - tlH - blH > 2) {
    ctx.drawImage(cln, rx(8), ry(256), rx(74), ry(78), 0, tlH - 2, edgeS, cssH - tlH - blH + 4);
  }
  // Rechte vertikale Leiste
  if (cssH - trH - brH > 2) {
    ctx.drawImage(cln, rx(1454), ry(172), rx(74), ry(164), cssW - edgeS, trH - 2, edgeS, cssH - trH - brH + 4);
  }

  // 3. Alle 4 Ecken inkl. dem großen 1714-Anker- bzw. Totenschädel-Wappen zu 100% unverzerrt (1:1)!
  ctx.drawImage(cln, rx(1336), ry(4),   rx(192), ry(168), cssW - trW, 0,          trW, trH);
  ctx.drawImage(cln, rx(8),    ry(332), rx(192), ry(104), 0,          cssH - blH, blW, blH);
  ctx.drawImage(cln, rx(1336), ry(332), rx(192), ry(104), cssW - brW, cssH - brH, brW, brH);
  ctx.drawImage(cln, rx(8),    ry(4),   rx(416), ry(332), 0,          0,          tlW, tlH);
};

// Zeichnet eine einzelne Stückpforte (ready / loading / stowed / damaged / empty-port / unmanned) gestochen scharf auf ihr Pip-Canvas!
window.paintSingleCannonPipCanvas = function(cnv, stateClass) {
  if (!cnv) return;
  const wantGhost = window.isPlayerUsingGhostHudTheme();
  const modeKey = wantGhost ? 'ghost' : 'regular';
  const entry = window.HUD_PANEL_THEME_ATLAS[modeKey];
  const sig = `${modeKey}_${stateClass}_${entry && entry.loaded ? 1 : 0}`;
  if (cnv._paintedSig === sig) return;
  cnv._paintedSig = sig;

  const ctx = cnv.getContext('2d');
  ctx.clearRect(0, 0, cnv.width, cnv.height);

  let sprKey = 'pip_closed';
  if (stateClass.includes('ready')) sprKey = 'pip_ready';
  else if (stateClass.includes('loading')) sprKey = 'pip_loading';
  else if (stateClass.includes('damaged')) sprKey = 'pip_damaged';

  const spr = entry && entry.sprites && entry.sprites[sprKey];
  if (spr) {
    ctx.save();
    if (stateClass.includes('empty-port')) ctx.globalAlpha = 0.35;
    else if (stateClass.includes('unmanned')) ctx.globalAlpha = 0.62;
    ctx.drawImage(spr, 0, 0, cnv.width, cnv.height);
    ctx.restore();
  } else {
    ctx.fillStyle = stateClass.includes('ready') ? (wantGhost ? '#10b981' : '#f59e0b')
      : (stateClass.includes('loading') ? '#64748b' : (stateClass.includes('damaged') ? '#dc2626' : '#1e293b'));
    ctx.fillRect(2, 2, cnv.width - 4, cnv.height - 4);
  }
};

window.syncGlobal1714HudTheme = function(forceGhost = null) {
  const wantGhost = forceGhost !== null ? !!forceGhost : window.isPlayerUsingGhostHudTheme();
  const modeKey = wantGhost ? 'ghost' : 'regular';
  const entry = window.HUD_PANEL_THEME_ATLAS[modeKey];
  const sig = `${modeKey}_${entry.loaded ? '1' : '0'}`;
  if (window.HUD_PANEL_THEME_ATLAS.activeMode !== sig) {
    window.HUD_PANEL_THEME_ATLAS.activeMode = sig;
    document.body.classList.toggle('ghost-ship-theme', wantGhost);

    const root = document.documentElement.style;
    const sheetFile = wantGhost ? 'tex_hud_ship_panel_ghost.jpg' : 'tex_hud_ship_panel.jpg';
    const u = entry.urls || {};
    root.setProperty('--hud-sheet-url', `url("${sheetFile}")`);
    root.setProperty('--hud-wood-board-img', u.woodBoard ? `url("${u.woodBoard}")` : `url("${sheetFile}")`);

    // Auch das kleine Fernglas-Icon im oberen Button [Z] passend zwischen Messing & Geister-Fernrohr wechseln!
    const titleEl = document.getElementById('spyglassTitle');
    const iconUrl = wantGhost
      ? (window.HUD_INSTRUMENTS_ATLAS && window.HUD_INSTRUMENTS_ATLAS.ghostSpyglassIconDataUrl)
      : (window.HUD_INSTRUMENTS_ATLAS && window.HUD_INSTRUMENTS_ATLAS.spyglassIconDataUrl);
    if (titleEl && iconUrl) {
      titleEl.innerHTML = `<img src="${iconUrl}" alt="" style="width:16px;height:16px;vertical-align:-3px;margin-right:3px;">[Z] Fernglas`;
    }

    window.renderShipStatusPanel9Slice(true);
    if (window.refreshAllCannonPipCanvases) window.refreshAllCannonPipCanvases();
    if (window.schedule1714UiSurfaceRefresh) window.schedule1714UiSurfaceRefresh(true);
  } else {
    window.renderShipStatusPanel9Slice(false);
  }
};

// ============================================================================
// 2o. SYMMETRISCHES 1714-MENÜ-, FENSTER-, KARTEN- & AUSWAHL-KIT (100% file:///-sicher!)
//     Nutzt tex_ui_modal_kit.jpg & tex_ui_modal_kit_ghost.jpg (identisches 1536×864-Layout):
//       - Modal-Rahmen:   x =  16..1520 (w=1504), y =  16..568 (h=552)
//       - Auswahl-Platte: x =  16.. 916 (w= 900), y = 632..840 (h=208)
//       - Inhalts-Karte:  x = 944..1520 (w= 576), y = 632..840 (h=208)
//     Zeichnet per 9-Slice-<canvas> (z-index: -1 in lokalem Stacking-Context) ->
//     0% Verzerrung, 0% Kachel-Artefakte unter lokalem file:/// und Live-Geisterschiff-Wechsel!
// ============================================================================
window.UI_MODAL_KIT_ATLAS = {
  regular: { loaded: false, rawImg: null, cleanedCnv: null },
  ghost:   { loaded: false, rawImg: null, cleanedCnv: null }
};

(function initGlobal1714ModalKit() {
  const loadModalVariant = (modeKey, baseFile) => {
    const exts = [`${baseFile}.jpg`, `${baseFile}.jpeg`, `${baseFile}.png`, `${baseFile}.webp`];
    let idx = 0;
    const img = new Image();
    img.onload = () => {
      const build = () => {
        const cleaned = chromaCleanBlackOrWhiteToCanvas(img, false);
        const target = window.UI_MODAL_KIT_ATLAS[modeKey];
        target.rawImg = img;
        target.cleanedCnv = cleaned.canvas;
        target.loaded = true;
        if (window.schedule1714UiSurfaceRefresh) window.schedule1714UiSurfaceRefresh(true);
      };
      if (document.getElementById('gpuChromaSvgDefs')) build(); else setTimeout(build, 30);
    };
    img.onerror = () => { idx++; if (idx < exts.length) img.src = exts[idx]; };
    img.src = exts[0];
  };

  loadModalVariant('regular', 'tex_ui_modal_kit');
  loadModalVariant('ghost',   'tex_ui_modal_kit_ghost');
})();

window.paint9SliceModalKitElement = function(el, kind, force = false) {
  if (!el || !el.isConnected) return;
  // Unsichtbare Elemente überspringen (werden sofort beim Öffnen per Observer nachgezeichnet)
  const wCss = Math.round(el.clientWidth || el.offsetWidth || 0);
  const hCss = Math.round(Math.max(el.clientHeight || 0, el.scrollHeight || 0, el.offsetHeight || 0));
  if (wCss < 24 || hCss < 18) return;

  // Geister-Enklave nutzt Geister-Design; ansonsten Farbwechsel ERST bei effektiver Geistverwandlung im Spiel!
  const inEnclave = !!el.closest('#enclaveOverlay');
  const wantGhost = inEnclave || (!el.closest('#mainMenuOverlay') && !!(window.isPlayerUsingGhostHudTheme && isPlayerUsingGhostHudTheme()));
  const modeKey = wantGhost ? 'ghost' : 'regular';
  const entry = window.UI_MODAL_KIT_ATLAS[modeKey];
  if (!entry || !entry.loaded || !entry.rawImg || !entry.cleanedCnv) return;

  let bgCnv = null;
  for (let i = 0; i < el.children.length; i++) {
    if (el.children[i].classList && el.children[i].classList.contains('ui-9slice-bg-canvas')) {
      bgCnv = el.children[i];
      break;
    }
  }
  if (!bgCnv) {
    bgCnv = document.createElement('canvas');
    bgCnv.className = 'ui-9slice-bg-canvas';
    bgCnv.setAttribute('aria-hidden', 'true');
    el.insertBefore(bgCnv, el.firstChild);
    if (window._ui9SliceResizeObs) {
      try { window._ui9SliceResizeObs.observe(el); } catch (e) {}
    }
  }

  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const maxTexPx = 3072;
  const effDpr = Math.min(dpr, maxTexPx / Math.max(1, wCss, hCss));
  const sig = `${modeKey}_${kind}_${wCss}x${hCss}@${effDpr.toFixed(2)}`;
  if (!force && bgCnv._painted9Sig === sig) return;
  bgCnv._painted9Sig = sig;

  bgCnv.style.height = hCss + 'px';
  bgCnv.width = Math.max(8, Math.round(wCss * effDpr));
  bgCnv.height = Math.max(8, Math.round(hCss * effDpr));

  const ctx = bgCnv.getContext('2d');
  ctx.setTransform(effDpr, 0, 0, effDpr, 0, 0);
  ctx.clearRect(0, 0, wCss, hCss);

  const raw = entry.rawImg;
  const cln = entry.cleanedCnv;
  const W = cln.width || 1536;
  const H = cln.height || 864;
  const rx = v => Math.round((v / 1536) * W);
  const ry = v => Math.round((v / 864) * H);

  if (kind === 'modal') {
    // 1. Symmetrisches 1714-Hauptfenster (x=16..1520, y=16..568): 4 Barock-/Knochen-Ecken + genietete Messingleisten + Mahagonibohlen!
    const s = Math.min(0.32, Math.min(wCss / 820, hCss / 380) * 0.34);
    const cW = Math.max(28, Math.round(248 * s));
    const cH = Math.max(28, Math.round(168 * s));
    const railT = Math.max(9, Math.round(48 * s));
    const inPad = Math.max(6, Math.round(railT * 0.65));

    // Sauberes horizontales Edelholz im Innenraum (aus dem rahmenfreien Mittelkern x=280..1256, y=82..500)
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(inPad, inPad, wCss - inPad * 2, hCss - inPad * 2, 6);
    ctx.clip();
    const plankBandH = 210;
    for (let y = inPad; y < hCss - inPad; y += plankBandH) {
      const dh = Math.min(plankBandH, (hCss - inPad) - y);
      const sRatio = dh / plankBandH;
      ctx.drawImage(raw, rx(280), ry(84), rx(976), Math.max(12, Math.round(ry(412) * sRatio)), inPad, y, wCss - inPad * 2, dh);
    }
    const vig = ctx.createRadialGradient(wCss * 0.5, hCss * 0.35, Math.min(wCss, hCss) * 0.15, wCss * 0.5, hCss * 0.5, Math.max(wCss, hCss) * 0.72);
    vig.addColorStop(0, wantGhost ? 'rgba(6, 22, 20, 0.14)' : 'rgba(18, 8, 4, 0.12)');
    vig.addColorStop(1, wantGhost ? 'rgba(2, 10, 9, 0.54)' : 'rgba(8, 4, 2, 0.50)');
    ctx.fillStyle = vig;
    ctx.fillRect(inPad, inPad, wCss - inPad * 2, hCss - inPad * 2);
    ctx.restore();

    // 4 genietete Messing-/Grünspan-Leisten
    if (wCss - cW * 2 > 2) {
      ctx.drawImage(cln, rx(276), ry(16),  rx(984), ry(52), cW - 2, 0,            wCss - cW * 2 + 4, railT);
      ctx.drawImage(cln, rx(276), ry(516), rx(984), ry(52), cW - 2, hCss - railT, wCss - cW * 2 + 4, railT);
    }
    if (hCss - cH * 2 > 2) {
      ctx.drawImage(cln, rx(16),   ry(192), rx(52), ry(200), 0,            cH - 2, railT, hCss - cH * 2 + 4);
      ctx.drawImage(cln, rx(1468), ry(192), rx(52), ry(200), wCss - railT, cH - 2, railT, hCss - cH * 2 + 4);
    }

    // 4 symmetrische Barock-/Skelett-Eckbeschläge exakt 1:1 unverzerrt!
    ctx.drawImage(cln, rx(16),   ry(16),  rx(248), ry(168), 0,         0,         cW, cH);
    ctx.drawImage(cln, rx(1272), ry(16),  rx(248), ry(168), wCss - cW, 0,         cW, cH);
    ctx.drawImage(cln, rx(16),   ry(400), rx(248), ry(168), 0,         hCss - cH, cW, cH);
    ctx.drawImage(cln, rx(1272), ry(400), rx(248), ry(168), wCss - cW, hCss - cH, cW, cH);

  } else if (kind === 'plaque') {
    // 2. Abgeschrägte 1714-Auswahl- & HUD-Platte (x=16..916, y=632..840, w=900, h=208)
    const s = Math.min(0.28, Math.min(hCss / 180, wCss / 340));
    const cW = Math.max(14, Math.round(74 * s / 0.28 * 0.24));
    const cH = Math.max(12, Math.round(64 * s / 0.28 * 0.24));
    const railT = Math.max(4, Math.round(24 * s / 0.28 * 0.24));
    const inPad = Math.max(3, railT - 1);

    ctx.save();
    ctx.beginPath();
    ctx.roundRect(inPad, inPad, wCss - inPad * 2, hCss - inPad * 2, 4);
    ctx.clip();
    ctx.drawImage(raw, rx(96), ry(660), rx(740), ry(152), inPad, inPad, wCss - inPad * 2, hCss - inPad * 2);
    ctx.fillStyle = wantGhost ? 'rgba(4, 15, 14, 0.24)' : 'rgba(14, 6, 3, 0.20)';
    ctx.fillRect(inPad, inPad, wCss - inPad * 2, hCss - inPad * 2);
    ctx.restore();

    if (wCss - cW * 2 > 2) {
      ctx.drawImage(cln, rx(100), ry(632), rx(732), ry(28), cW - 1, 0,            wCss - cW * 2 + 2, railT);
      ctx.drawImage(cln, rx(100), ry(812), rx(732), ry(28), cW - 1, hCss - railT, wCss - cW * 2 + 2, railT);
    }
    if (hCss - cH * 2 > 2) {
      ctx.drawImage(cln, rx(16),  ry(696), rx(28), ry(80), 0,            cH - 1, railT, hCss - cH * 2 + 2);
      ctx.drawImage(cln, rx(888), ry(696), rx(28), ry(80), wCss - railT, cH - 1, railT, hCss - cH * 2 + 2);
    }
    ctx.drawImage(cln, rx(16),  ry(632), rx(74), ry(64), 0,         0,         cW, cH);
    ctx.drawImage(cln, rx(842), ry(632), rx(74), ry(64), wCss - cW, 0,         cW, cH);
    ctx.drawImage(cln, rx(16),  ry(776), rx(74), ry(64), 0,         hCss - cH, cW, cH);
    ctx.drawImage(cln, rx(842), ry(776), rx(74), ry(64), wCss - cW, hCss - cH, cW, cH);

  } else {
    // 3. Eingefasste 1714-Inhaltskarte (`card`: x=944..1520, y=632..840, w=576, h=208)
    const cSz = Math.max(10, Math.min(18, Math.round(Math.min(wCss, hCss) * 0.14)));
    const railT = Math.max(3, Math.round(cSz * 0.34));
    const inPad = Math.max(2, railT - 1);

    ctx.save();
    ctx.beginPath();
    ctx.roundRect(inPad, inPad, wCss - inPad * 2, hCss - inPad * 2, 4);
    ctx.clip();
    const bandH = 140;
    for (let y = inPad; y < hCss - inPad; y += bandH) {
      const dh = Math.min(bandH, (hCss - inPad) - y);
      const sRatio = dh / bandH;
      ctx.drawImage(raw, rx(976), ry(654), rx(512), Math.max(10, Math.round(ry(164) * sRatio)), inPad, y, wCss - inPad * 2, dh);
    }
    ctx.fillStyle = wantGhost ? 'rgba(4, 16, 15, 0.30)' : 'rgba(14, 7, 4, 0.26)';
    ctx.fillRect(inPad, inPad, wCss - inPad * 2, hCss - inPad * 2);
    ctx.restore();

    if (wCss - cSz * 2 > 2) {
      ctx.drawImage(cln, rx(992), ry(632), rx(480), ry(20), cSz - 1, 0,            wCss - cSz * 2 + 2, railT);
      ctx.drawImage(cln, rx(992), ry(820), rx(480), ry(20), cSz - 1, hCss - railT, wCss - cSz * 2 + 2, railT);
    }
    if (hCss - cSz * 2 > 2) {
      ctx.drawImage(cln, rx(944),  ry(676), rx(20), ry(120), 0,            cSz - 1, railT, hCss - cSz * 2 + 2);
      ctx.drawImage(cln, rx(1500), ry(676), rx(20), ry(120), wCss - railT, cSz - 1, railT, hCss - cSz * 2 + 2);
    }
    ctx.drawImage(cln, rx(944),  ry(632), rx(44), ry(44), 0,          0,          cSz, cSz);
    ctx.drawImage(cln, rx(1476), ry(632), rx(44), ry(44), wCss - cSz, 0,          cSz, cSz);
    ctx.drawImage(cln, rx(944),  ry(796), rx(44), ry(44), 0,          hCss - cSz, cSz, cSz);
    ctx.drawImage(cln, rx(1476), ry(796), rx(44), ry(44), wCss - cSz, hCss - cSz, cSz, cSz);
  }
};

// ============================================================================
// 2p. POMPÖSES 1714-HAUPTMENÜ-WAPPEN & HERO-STARTBUTTON (tex_main_menu_crest.jpg)
//     100% file:///-sicher per GPU-Chroma-Canvas + unverzerrte Kompassstern-Endkappen!
// ============================================================================
window.MAIN_MENU_CREST_ATLAS = {
  loaded: false,
  rawImg: null,
  cleanedCnv: null
};

(function initMainMenuCrestAtlas() {
  const exts = ['tex_main_menu_crest.jpg', 'tex_main_menu_crest.jpeg', 'tex_main_menu_crest.png', 'tex_main_menu_crest.webp'];
  let idx = 0;
  const img = new Image();
  img.onload = () => {
    const build = () => {
      const cleaned = chromaCleanBlackOrWhiteToCanvas(img, false);
      window.MAIN_MENU_CREST_ATLAS.rawImg = img;
      window.MAIN_MENU_CREST_ATLAS.cleanedCnv = cleaned.canvas;
      window.MAIN_MENU_CREST_ATLAS.loaded = true;
      if (window.schedule1714UiSurfaceRefresh) window.schedule1714UiSurfaceRefresh(true);
    };
    if (document.getElementById('gpuChromaSvgDefs')) build(); else setTimeout(build, 30);
  };
  img.onerror = () => { idx++; if (idx < exts.length) img.src = exts[idx]; };
  img.src = exts[0];
})();

window.paintMainMenuCrestLogoCanvas = function(force = false) {
  const cnv = document.getElementById('mainMenuCrestCanvas');
  const fallbackH1 = document.getElementById('mainMenuFallbackTitle');
  if (!cnv) return;

  const atlas = window.MAIN_MENU_CREST_ATLAS;
  if (!atlas || !atlas.loaded || !atlas.cleanedCnv || !atlas.rawImg) {
    if (fallbackH1) fallbackH1.style.display = 'block';
    cnv.style.display = 'none';
    return;
  }

  if (fallbackH1) fallbackH1.style.display = 'none';
  cnv.style.display = 'block';

  // Exakter Bildausschnitt des oberen Wappens: x = 44..1492 (w=1448), y = 4..694 (h=690), Verhältnis ~ 2.098 : 1
  const rectW = Math.round(cnv.clientWidth || 540);
  const rectH = Math.max(120, Math.round(rectW / 2.098));
  if (Math.abs((cnv.clientHeight || 0) - rectH) > 2) {
    cnv.style.height = rectH + 'px';
  }
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const sig = `crest_${rectW}x${rectH}@${dpr}`;
  if (!force && cnv._paintedCrestSig === sig) return;
  cnv._paintedCrestSig = sig;

  cnv.width = Math.round(rectW * dpr);
  cnv.height = Math.round(rectH * dpr);
  const ctx = cnv.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, rectW, rectH);

  const cln = atlas.cleanedCnv;
  const raw = atlas.rawImg;
  const W = cln.width || 1536, H = cln.height || 1024;
  const sx = Math.round((44 / 1536) * W), sy = Math.round((4 / 1024) * H);
  const sw = Math.round((1448 / 1536) * W), sh = Math.round((690 / 1024) * H);

  // Sanfter dunkler Schildkern in der Mitte schützt tiefdunkle Pistolenläufe & Schatten vor Transparenz,
  // während alle äußeren Säbelgriffe, Schriftbögen, Dublonen & Wachssiegel randscharf freigestellt über dem Video schweben!
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(rectW * 0.5, rectH * 0.49, rectW * 0.36, rectH * 0.25, 0, 0, Math.PI * 2);
  ctx.clip();
  ctx.drawImage(raw, sx, sy, sw, sh, 0, 0, rectW, rectH);
  ctx.restore();

  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.92)';
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 6;
  ctx.drawImage(cln, sx, sy, sw, sh, 0, 0, rectW, rectH);
  ctx.restore();
};

window.paintHeroStartPlaqueElement = function(el, force = false) {
  if (!el || !el.isConnected) return;
  const atlas = window.MAIN_MENU_CREST_ATLAS;
  if (!atlas || !atlas.loaded || !atlas.cleanedCnv || !atlas.rawImg) {
    // Solange das Crest-Sheet lädt, edle 1714-Plaque als Übergang nutzen
    paint9SliceModalKitElement(el, 'plaque', force);
    return;
  }

  const wCss = Math.round(el.clientWidth || el.offsetWidth || 0);
  const hCss = Math.round(el.clientHeight || el.offsetHeight || 0);
  if (wCss < 60 || hCss < 24) return;

  let bgCnv = null;
  for (let i = 0; i < el.children.length; i++) {
    if (el.children[i].classList && el.children[i].classList.contains('ui-9slice-bg-canvas')) {
      bgCnv = el.children[i];
      break;
    }
  }
  if (!bgCnv) {
    bgCnv = document.createElement('canvas');
    bgCnv.className = 'ui-9slice-bg-canvas';
    bgCnv.setAttribute('aria-hidden', 'true');
    el.insertBefore(bgCnv, el.firstChild);
    if (window._ui9SliceResizeObs) {
      try { window._ui9SliceResizeObs.observe(el); } catch (e) {}
    }
  }

  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const sig = `heroStart_${wCss}x${hCss}@${dpr}`;
  if (!force && bgCnv._painted9Sig === sig) return;
  bgCnv._painted9Sig = sig;

  bgCnv.style.height = hCss + 'px';
  bgCnv.width = Math.round(wCss * dpr);
  bgCnv.height = Math.round(hCss * dpr);

  const ctx = bgCnv.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, wCss, hCss);

  const cln = atlas.cleanedCnv;
  const raw = atlas.rawImg;
  const W = cln.width || 1536, H = cln.height || 1024;
  const rx = v => Math.round((v / 1536) * W);
  const ry = v => Math.round((v / 1024) * H);

  // Untere Hero-Plakette im Sheet: x = 60..1476 (w=1416), y = 715..1020 (h=305)
  // Linke & rechte Kompassstern-Endkappe (je 250×305 px) im exakten 1:1-Seitenverhältnis zeichnen!
  const endCapW = Math.round(hCss * (250 / 305));
  const midW = Math.max(8, wCss - endCapW * 2);

  // Deckender purpur-mahagonifarbener Holzkern im Inneren
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(endCapW * 0.42, hCss * 0.18, wCss - endCapW * 0.84, hCss * 0.64, 8);
  ctx.clip();
  ctx.drawImage(raw, rx(310), ry(768), rx(916), ry(200), endCapW * 0.42, hCss * 0.18, wCss - endCapW * 0.84, hCss * 0.64);
  ctx.restore();

  // Mittelstück (inkl. der beiden edlen Rubin-Kartuschen oben & unten in der Mitte!)
  ctx.drawImage(cln, rx(310), ry(715), rx(916), ry(305), endCapW - 2, 0, midW + 4, hCss);
  // Linke & rechte Kompassstern-Endkappe 1:1 unverzerrt!
  ctx.drawImage(cln, rx(60),   ry(715), rx(250), ry(305), 0,             0, endCapW, hCss);
  ctx.drawImage(cln, rx(1226), ry(715), rx(250), ry(305), wCss - endCapW, 0, endCapW, hCss);
};

window.decorateAll1714UiSurfaces = function(force = false) {
  window.paintMainMenuCrestLogoCanvas(force);

  const heroBtns = document.querySelectorAll('.start-adventure-btn');
  for (let i = 0; i < heroBtns.length; i++) paintHeroStartPlaqueElement(heroBtns[i], force);

  const modalEls = document.querySelectorAll('.modal-card:not(.harbor-overview-mode):not(.scene-backed), .menu-box:not(.title-screen-layout)');
  for (let i = 0; i < modalEls.length; i++) paint9SliceModalKitElement(modalEls[i], 'modal', force);

  const plaqueEls = document.querySelectorAll('.clean-menu-btn, .quiz-option, .adventure-choice-btn, .panel:not(#shipStatusPanel), .harbor-top-bar, .district-nav-bar, .modal-card.scene-backed .modal-header, #chatterBox, #proximityChatBar, #eventLog');
  for (let i = 0; i < plaqueEls.length; i++) paint9SliceModalKitElement(plaqueEls[i], 'plaque', force);

  const cardEls = document.querySelectorAll('.card-box, .clean-slot-row');
  for (let i = 0; i < cardEls.length; i++) paint9SliceModalKitElement(cardEls[i], 'card', force);

  if (window.hydrate1714CustomIconsInDOM) window.hydrate1714CustomIconsInDOM();
};

window._uiSurfaceRafPending = false;
window.schedule1714UiSurfaceRefresh = function(force = false) {
  if (force) window._uiSurfaceForceNext = true;
  if (window._uiSurfaceRafPending) return;
  window._uiSurfaceRafPending = true;
  requestAnimationFrame(() => {
    window._uiSurfaceRafPending = false;
    const f = !!window._uiSurfaceForceNext;
    window._uiSurfaceForceNext = false;
    window.decorateAll1714UiSurfaces(f);
  });
};

(function bind1714UiSurfaceObservers() {
  const startObs = () => {
    if (!document.body || window._ui9SliceObsBound) return;
    window._ui9SliceObsBound = true;
    if (typeof ResizeObserver !== 'undefined') {
      window._ui9SliceResizeObs = new ResizeObserver(entries => {
        for (const en of entries) {
          const el = en.target;
          if (!el || !el.classList) continue;
          if (el.classList.contains('start-adventure-btn')) {
            paintHeroStartPlaqueElement(el, false);
            continue;
          }
          if (el.classList.contains('title-screen-layout')) {
            const oldBg = el.querySelector(':scope > .ui-9slice-bg-canvas');
            if (oldBg) oldBg.remove();
            continue;
          }
          const kind = (el.classList.contains('modal-card') && !el.classList.contains('scene-backed') && !el.classList.contains('harbor-overview-mode')) || (el.classList.contains('menu-box') && !el.classList.contains('title-screen-layout'))
            ? 'modal'
            : ((el.classList.contains('card-box') || el.classList.contains('clean-slot-row')) ? 'card' : 'plaque');
          paint9SliceModalKitElement(el, kind, false);
        }
      });
    }
    // v0.7.11: Kein globales style-Attribut-Monitoring mehr auf document.body (verhindert 60-Hz-Triggers durch HUD-Balken!)
    const mut = new MutationObserver((mutations) => {
      let relevant = false;
      for (let i = 0; i < mutations.length; i++) {
        const m = mutations[i];
        const tEl = m.target;
        if (!tEl || !tEl.classList) continue;
        if (m.type === 'attributes') {
          if (tEl.classList.contains('overlay') || tEl.id === 'mainMenuOverlay' || tEl.classList.contains('modal-card')) {
            relevant = true; break;
          }
        } else if (m.type === 'childList') {
          if (tEl.closest && tEl.closest('#topHud') && !tEl.closest('#repList')) continue;
          relevant = true; break;
        }
      }
      if (relevant) window.schedule1714UiSurfaceRefresh(false);
    });
    mut.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
    window.addEventListener('resize', () => window.schedule1714UiSurfaceRefresh(true));
    window.schedule1714UiSurfaceRefresh(true);
  };
  if (document.body) startObs();
  else window.addEventListener('DOMContentLoaded', startObs);
})();


// ============================================================================
// 2q. 1714-HANDELS-, FLOTTEN-, SALUT-, CHRONIK- & KOLONIE-ICONS (tex_trade_fleet_ui_icons.jpg, 4×4)
// ============================================================================
window.TRADE_FLEET_UI_ICONS_ATLAS = {
  loaded: false,
  sprites: {},
  urls: {}
};

(function initTradeFleetUiIconsAtlas() {
  const keys = [
    ['salute_cannon', 'trade_route_map', 'best_price_scales', 'moored_anchor'],
    ['fishery_net',   'food_upkeep',     'builder_compass',   'safety_padlock'],
    ['guild_astrolabe','treasure_tome',  'export_crate',      'import_chest'],
    ['convoy_frame',  'fleet_command',   'battle_stats',      'shoal_buoy']
  ];
  const exts = ['tex_trade_fleet_ui_icons.jpg', 'tex_trade_fleet_ui_icons.jpeg', 'tex_trade_fleet_ui_icons.png', 'tex_trade_fleet_ui_icons.webp'];
  let idx = 0;
  const img = new Image();
  img.onload = () => {
    const build = () => {
      const cleaned = chromaCleanBlackOrWhiteToCanvas(img, false);
      const cw = cleaned.canvas.width / 4, ch = cleaned.canvas.height / 4;
      for (let r = 0; r < 4; r++) {
        for (let c = 0; c < 4; c++) {
          const k = keys[r][c];
          const cnv = document.createElement('canvas');
          cnv.width = 64; cnv.height = 64;
          const ctx = cnv.getContext('2d');
          const padX = cw * 0.04, padY = ch * 0.04;
          ctx.drawImage(cleaned.canvas, c * cw + padX, r * ch + padY, cw - padX * 2, ch - padY * 2, 0, 0, 64, 64);
          window.TRADE_FLEET_UI_ICONS_ATLAS.sprites[k] = cnv;
          try { window.TRADE_FLEET_UI_ICONS_ATLAS.urls[k] = cnv.toDataURL('image/png'); } catch (e) {}
        }
      }
      window.TRADE_FLEET_UI_ICONS_ATLAS.loaded = true;
      if (window.hydrate1714CustomIconsInDOM) window.hydrate1714CustomIconsInDOM();
    };
    if (document.getElementById('gpuChromaSvgDefs')) build(); else setTimeout(build, 30);
  };
  img.onerror = () => { idx++; if (idx < exts.length) img.src = exts[idx]; };
  img.src = exts[0];
})();

window.render1714IconTag = function() {
  return '';
};

window.hydrate1714CustomIconsInDOM = function(root = document) {
  if (!window.TRADE_FLEET_UI_ICONS_ATLAS || !window.TRADE_FLEET_UI_ICONS_ATLAS.loaded) return;
  const cnvs = (root || document).querySelectorAll('canvas.custom-1714-icon-cnv[data-icon1714]');
  for (let i = 0; i < cnvs.length; i++) {
    const el = cnvs[i];
    const k = el.getAttribute('data-icon1714');
    if (el._drawnKey === k) continue;
    const spr = window.TRADE_FLEET_UI_ICONS_ATLAS.sprites[k];
    if (spr) {
      const ctx = el.getContext('2d');
      ctx.clearRect(0, 0, el.width, el.height);
      ctx.drawImage(spr, 0, 0, el.width, el.height);
      el._drawnKey = k;
    }
  }
};

// ============================================================================
// 3. ARCHITEKTUR-, LEUCHTTURM-, PIER- & DSCHUNGEL-ATLANTEN (Proportionale Tiles!)
// ============================================================================
window.ARCH_ENV_ATLAS = { sheets: {} };

(function initAllEnvironmentTextureSheets() {
  const defs = [
    { key: 'arch_spain',    file: 'tex_arch_spain',    cols: 4, rows: 3, whiteBg: false, hFrac: 1.0,  kind: 'arch' },
    { key: 'arch_england',  file: 'tex_arch_england',  cols: 4, rows: 3, whiteBg: false, hFrac: 1.0,  kind: 'arch' },
    { key: 'arch_france',   file: 'tex_arch_france',   cols: 4, rows: 3, whiteBg: false, hFrac: 1.0,  kind: 'arch' },
    { key: 'arch_merchant', file: 'tex_arch_merchant', cols: 4, rows: 3, whiteBg: false, hFrac: 1.0,  kind: 'arch' },
    { key: 'arch_denmark',  file: 'tex_arch_denmark',  cols: 4, rows: 3, whiteBg: true,  hFrac: 0.89, kind: 'arch' },
    { key: 'arch_pirates',  file: 'tex_arch_pirates',  cols: 4, rows: 3, whiteBg: false, hFrac: 1.0,  kind: 'arch' },
    { key: 'arch_special',  file: 'tex_arch_special',  cols: 4, rows: 3, whiteBg: true,  hFrac: 1.0,  kind: 'arch' },

    { key: 'res_spain',     file: 'tex_res_spain',     cols: 4, rows: 3, whiteBg: false, hFrac: 1.0,  kind: 'res'  },
    { key: 'res_england',   file: 'tex_res_england',   cols: 4, rows: 3, whiteBg: false, hFrac: 1.0,  kind: 'res'  },
    { key: 'res_france',    file: 'tex_res_france',    cols: 4, rows: 3, whiteBg: false, hFrac: 1.0,  kind: 'res'  },
    { key: 'res_merchant',  file: 'tex_res_merchant',  cols: 4, rows: 3, whiteBg: false, hFrac: 1.0,  kind: 'res'  },
    { key: 'res_denmark',   file: 'tex_res_denmark',   cols: 4, rows: 3, whiteBg: false, hFrac: 0.92, kind: 'res'  },
    { key: 'res_pirates',   file: 'tex_res_pirates',   cols: 4, rows: 4, whiteBg: true,  hFrac: 1.0,  kind: 'res'  },

    { key: 'civic_1',       file: 'tex_civic_1',       cols: 4, rows: 4, whiteBg: false, hFrac: 1.0,  kind: 'arch' },
    { key: 'civic_2',       file: 'tex_civic_2',       cols: 4, rows: 3, whiteBg: false, hFrac: 1.0,  kind: 'arch' },

    { key: 'prod_naval',    file: 'tex_prod_naval',    cols: 4, rows: 3, whiteBg: false, hFrac: 0.90, kind: 'arch' },
    { key: 'prod_food_rum', file: 'tex_prod_food_rum', cols: 4, rows: 3, whiteBg: true,  hFrac: 0.88, kind: 'arch' },
    { key: 'prod_luxury',   file: 'tex_prod_luxury',   cols: 4, rows: 3, whiteBg: false, hFrac: 1.0,  kind: 'arch' },
    { key: 'prod_heavy',    file: 'tex_prod_heavy',    cols: 4, rows: 4, whiteBg: false, hFrac: 1.0,  kind: 'arch' },
    { key: 'prod_colony',   file: 'tex_prod_colony',   cols: 4, rows: 3, whiteBg: false, hFrac: 1.0,  kind: 'colony_swatches' },

    { key: 'lh_1',          file: 'tex_lighthouses_1', cols: 4, rows: 3, whiteBg: false, hFrac: 1.0,  kind: 'lighthouse' },
    { key: 'lh_2',          file: 'tex_lighthouses_2', cols: 4, rows: 3, whiteBg: false, hFrac: 1.0,  kind: 'lighthouse' },

    { key: 'piers_stone',   file: 'tex_piers_stone',   cols: 4, rows: 3, whiteBg: false, hFrac: 1.0,  kind: 'pier_stone' },
    { key: 'piers_wood',    file: 'tex_piers_wood',    cols: 4, rows: 3, whiteBg: false, hFrac: 1.0,  kind: 'pier_wood'  },

    { key: 'env_foliage',   file: 'tex_env_foliage',      cols: 4, rows: 3, whiteBg: false, hFrac: 0.92, kind: 'env' },
    { key: 'jungle_dense',  file: 'tex_env_jungle_dense', cols: 4, rows: 3, whiteBg: false, hFrac: 1.0,  kind: 'env' },
    { key: 'env_terrain',   file: 'tex_env_terrain',      cols: 4, rows: 4, whiteBg: false, hFrac: 1.0,  kind: 'env' }
  ];

  for (const d of defs) {
    const exts = [`${d.file}.jpg`, `${d.file}.jpeg`, `${d.file}.png`, `${d.file}.webp`];
    let tryIdx = 0;
    const img = new Image();
    img.onload = () => {
      const build = () => {
        const cleaned = chromaCleanBlackOrWhiteToCanvas(img, d.whiteBg);
        const cw = cleaned.canvas.width / d.cols;
        const ch = (cleaned.canvas.height * (d.hFrac || 1.0)) / d.rows;
        const cells = [], wallCells = [], roofCells = [];

        for (let r = 0; r < d.rows; r++) {
          const rowArr = [], wArr = [], rArr = [];
          for (let c = 0; c < d.cols; c++) {
            const cx = c * cw, cy = r * ch;

            if (d.kind === 'pier_wood') {
              if (r === 0 || (r === 2 && (c === 0 || c === 3))) {
                // Quadratisch-proportionale Planken-Kachel (128×128), gedreht in Stegrichtung!
                rowArr.push(extractEdgeToEdgeSubZone(img, cx, cy, cw, ch, 0.28, 0.16, 0.72, 0.84, 128, 128, true));
              } else if (r === 1 || (r === 2 && c === 2)) {
                rowArr.push(extractEdgeToEdgeSubZone(cleaned.canvas, cx, cy, cw, ch, 0.16, 0.14, 0.84, 0.84, 128, 96, false));
              } else {
                rowArr.push(extractEdgeToEdgeSubZone(img, cx, cy, cw, ch, 0.18, 0.18, 0.82, 0.82, 128, 128, false));
              }
            } else if (d.kind === 'pier_stone') {
              if (r === 0 || (r === 2 && c === 3)) {
                rowArr.push(extractEdgeToEdgeSubZone(img, cx, cy, cw, ch, 0.20, 0.14, 0.80, 0.86, 128, 128, c !== 3));
              } else if (r === 1 || (r === 2 && c === 2)) {
                rowArr.push(extractEdgeToEdgeSubZone(img, cx, cy, cw, ch, 0.14, 0.18, 0.86, 0.72, 128, 96, false));
              } else {
                rowArr.push(extractTightSprite(cleaned.canvas, cleaned.ctx, cx, cy, cw, ch * 0.86, 128, 128, 0.01, cleaned.tainted));
              }
            } else if (d.kind === 'lighthouse') {
              if (c === 0) {
                rowArr.push(extractEdgeToEdgeSubZone(img, cx, cy, cw, ch, 0.18, 0.18, 0.82, 0.82, 128, 128, false));
              } else if (c === 1 || c === 3) {
                rowArr.push(extractEdgeToEdgeSubZone(img, cx, cy, cw, ch, 0.20, 0.16, 0.80, 0.86, 128, 160, false));
              } else {
                rowArr.push(extractTightSprite(cleaned.canvas, cleaned.ctx, cx, cy, cw, ch, 128, 144, 0.01, cleaned.tainted));
              }
            } else if (d.kind === 'colony_swatches') {
              // Flache orthografische 2.5D-Wand- & Dach-Texturkacheln (Zeile 0 = Dächer, Zeilen 1..2 = Fassaden)
              const swSpr = extractEdgeToEdgeSubZone(img, cx, cy, cw, ch, 0.06, 0.06, 0.94, 0.94, 144, 128, false);
              rowArr.push(swSpr);
              if (r === 0) rArr.push(swSpr);
              else wArr.push(swSpr);
            } else {
              rowArr.push(extractTightSprite(cleaned.canvas, cleaned.ctx, cx, cy, cw, ch * 0.95, 144, 144, 0.01, cleaned.tainted));
              if (d.kind === 'arch' || d.kind === 'res') {
                rArr.push(extractEdgeToEdgeSubZone(img, cx, cy, cw, ch, 0.18, 0.16, 0.82, 0.82, 128, 128, false));
                const isFortCell = (d.kind === 'arch' && r === 1 && c === 2 && d.key !== 'arch_pirates');
                const vTop = isFortCell ? 0.18 : 0.39;
                wArr.push(extractEdgeToEdgeSubZone(img, cx, cy, cw, ch, 0.18, vTop, 0.82, 0.88, 144, 108, false));
              }
            }
          }
          cells.push(rowArr);
          if (wArr.length) wallCells.push(wArr);
          if (rArr.length) roofCells.push(rArr);
        }
        window.ARCH_ENV_ATLAS.sheets[d.key] = { loaded: true, cols: d.cols, rows: d.rows, cells, wallCells, roofCells };
      };
      if (document.getElementById('gpuChromaSvgDefs')) build(); else setTimeout(build, 30);
    };
    img.onerror = () => { tryIdx++; if (tryIdx < exts.length) img.src = exts[tryIdx]; };
    setTimeout(() => { img.src = exts[0]; }, defs.indexOf(d) * 12);
  }
})();

window.getEnvAtlasCell = function(sheetKey, row, col) {
  const sh = window.ARCH_ENV_ATLAS.sheets[sheetKey];
  if (!sh || !sh.loaded || !sh.cells[row]) return null;
  return sh.cells[row][col] || null;
};

window.getSeamlessWallCell = function(sheetKey, row, col) {
  const sh = window.ARCH_ENV_ATLAS.sheets[sheetKey];
  if (!sh || !sh.loaded) return null;
  if (sh.wallCells && sh.wallCells[row] && sh.wallCells[row][col]) return sh.wallCells[row][col];
  return (sh.cells[row] && sh.cells[row][col]) || null;
};

window.getSeamlessRoofCell = function(sheetKey, row, col) {
  const sh = window.ARCH_ENV_ATLAS.sheets[sheetKey];
  if (!sh || !sh.loaded) return null;
  if (sh.roofCells && sh.roofCells[row] && sh.roofCells[row][col]) return sh.roofCells[row][col];
  return (sh.cells[row] && sh.cells[row][col]) || null;
};

// ============================================================================
// v0.7.4 NEUE GRAFIK-ATLANTEN: SIEDLUNGSPLATTEN, FAHRWASSER-BÄNDER,
//        KANONENRAUCH (4×4) & ANIMIERTE 2.5D-LANDMARKEN (4×4)!
// ============================================================================
// Gestaffelter Textur-Bootloader mit automatischem Dateiendungs-Fallback (.jpg/.jpeg/.png/.webp)
let _atlasStaggerDelayMs = 0;
function loadAtlasImageWithFallbackAndStagger(baseName, onReadyCallback) {
  const exts = [`${baseName}.jpg`, `${baseName}.jpeg`, `${baseName}.png`, `${baseName}.webp`];
  let tryIdx = 0;
  const delay = _atlasStaggerDelayMs;
  _atlasStaggerDelayMs = Math.min(420, _atlasStaggerDelayMs + 14);

  const startLoad = () => {
    const img = new Image();
    img.onload = () => {
      const runBuild = () => onReadyCallback(img);
      if (document.getElementById('gpuChromaSvgDefs')) runBuild();
      else setTimeout(runBuild, 30);
    };
    img.onerror = () => {
      tryIdx++;
      if (tryIdx < exts.length) img.src = exts[tryIdx];
    };
    img.src = exts[0];
  };

  if (delay <= 0) startLoad();
  else setTimeout(startLoad, delay);
}

window.SETTLEMENT_GROUNDS_ATLAS = { loaded: false, plates: {} };
loadAtlasImageWithFallbackAndStagger('tex_settlement_grounds', (img) => {
  const cleaned = chromaCleanBlackOrWhiteToCanvas(img, false, false);
  const cnv = cleaned.canvas;
  const cw = Math.floor(cnv.width / 3), ch = Math.floor(cnv.height / 2);
  const names = [
    ['capital', 'merchant',   'pirate_cove'],
    ['village', 'stone_quay', 'jungle_ruin']
  ];
  for (let r = 0; r < 2; r++) {
    for (let c = 0; c < 3; c++) {
      const cell = document.createElement('canvas');
      cell.width = 384; cell.height = 384;
      cell.getContext('2d').drawImage(cnv, c * cw + 4, r * ch + 4, cw - 8, ch - 8, 0, 0, 384, 384);
      window.SETTLEMENT_GROUNDS_ATLAS.plates[names[r][c]] = cell;
    }
  }
  window.SETTLEMENT_GROUNDS_ATLAS.loaded = true;
});
window.getSettlementGroundPlate = function(key) {
  return (window.SETTLEMENT_GROUNDS_ATLAS && window.SETTLEMENT_GROUNDS_ATLAS.loaded && window.SETTLEMENT_GROUNDS_ATLAS.plates[key]) || null;
};

window.WAKE_RIBBONS_ATLAS = { loaded: false, parts: {} };
loadAtlasImageWithFallbackAndStagger('tex_wake_ribbons', (img) => {
  const cleaned = chromaCleanBlackOrWhiteToCanvas(img, false, true);
  const cnv = cleaned.canvas;
  const W = cnv.width, H = cnv.height;
  const slicePart = (sx, sy, sw, sh, tw, th) => {
    const oc = document.createElement('canvas');
    oc.width = tw; oc.height = th;
    oc.getContext('2d').drawImage(cnv, sx, sy, sw, sh, 0, 0, tw, th);
    return oc;
  };
  window.WAKE_RIBBONS_ATLAS.parts.ribbon_tile = slicePart(0, H * 0.01, W, H * 0.23, 512, 128);
  window.WAKE_RIBBONS_ATLAS.parts.wake_tail   = slicePart(0, H * 0.25, W, H * 0.24, 512, 128);
  window.WAKE_RIBBONS_ATLAS.parts.bow_v       = slicePart(0, H * 0.50, W * 0.50, H * 0.24, 256, 128);
  window.WAKE_RIBBONS_ATLAS.parts.bow_storm   = slicePart(W * 0.50, H * 0.50, W * 0.50, H * 0.24, 256, 128);
  window.WAKE_RIBBONS_ATLAS.parts.ocean_crest = slicePart(0,        H * 0.75, W * 0.25, H * 0.24, 192, 192);
  window.WAKE_RIBBONS_ATLAS.parts.eddy_swirl  = slicePart(W * 0.25, H * 0.75, W * 0.25, H * 0.24, 192, 192);
  window.WAKE_RIBBONS_ATLAS.parts.reef_surf   = slicePart(W * 0.50, H * 0.75, W * 0.25, H * 0.24, 192, 192);
  window.WAKE_RIBBONS_ATLAS.parts.storm_crest = slicePart(W * 0.75, H * 0.75, W * 0.25, H * 0.24, 192, 192);
  window.WAKE_RIBBONS_ATLAS.loaded = true;
});
window.getWakeRibbonSprite = function(key) {
  return (window.WAKE_RIBBONS_ATLAS && window.WAKE_RIBBONS_ATLAS.loaded && window.WAKE_RIBBONS_ATLAS.parts[key]) || null;
};

window.CANNON_SMOKE_ATLAS = { loaded: false, rows: [[], [], [], []] };
loadAtlasImageWithFallbackAndStagger('tex_cannon_smoke', (img) => {
  const W = img.naturalWidth || img.width, H = img.naturalHeight || img.height;
  const srcCnv = document.createElement('canvas');
  srcCnv.width = W; srcCnv.height = H;
  const sctx = srcCnv.getContext('2d', { willReadFrequently: true });

  // Spezieller weicher Pulverdampf-Chroma-Key (sowohl fuer Pixel-Zugriff als auch fuer file://-GPU-Filter!)
  try {
    sctx.drawImage(img, 0, 0);
    const idat = sctx.getImageData(0, 0, W, H);
    const d = idat.data;
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i], g = d[i + 1], b = d[i + 2];
      const maxC = Math.max(r, g, b);
      if (maxC <= 22) {
        d[i + 3] = 0;
      } else {
        // Sanfter S-Kurven-Anstieg entfernt dunklen Russ-Schleier am Rand und laesst hellen Pulverdampf weich auslaufen
        const lin = Math.min(1, (maxC - 22) / 138);
        d[i + 3] = Math.round((lin * (0.68 + 0.32 * lin)) * 255);
        // Dunkle Randpixel leicht Richtung hellem Schwarzpulverdampf aufhellen (kein schwarzer Trauerrand beim Ueberlagern!)
        if (maxC < 95 && r >= b - 8) {
          const lift = Math.round((95 - maxC) * 0.42);
          d[i]     = Math.min(255, r + lift);
          d[i + 1] = Math.min(255, g + lift);
          d[i + 2] = Math.min(255, b + lift);
        }
      }
    }
    sctx.putImageData(idat, 0, 0);
  } catch (taintErr) {
    sctx.clearRect(0, 0, W, H);
    sctx.save();
    sctx.filter = 'url(#chromaRemoveSmokeSoft)';
    sctx.drawImage(img, 0, 0);
    sctx.restore();
  }

  // Weiche radiale Rand-Vignette: garantiert 0% harte Kachelkanten, egal wie breit die Rauchwolke in der Zelle ist!
  const maskCnv = document.createElement('canvas');
  maskCnv.width = 160; maskCnv.height = 160;
  const mctx = maskCnv.getContext('2d');
  const mg = mctx.createRadialGradient(78, 80, 34, 80, 80, 77);
  mg.addColorStop(0.0, 'rgba(255,255,255,1)');
  mg.addColorStop(0.66, 'rgba(255,255,255,0.94)');
  mg.addColorStop(0.88, 'rgba(255,255,255,0.38)');
  mg.addColorStop(1.0, 'rgba(255,255,255,0)');
  mctx.fillStyle = mg;
  mctx.fillRect(0, 0, 160, 160);

  const cw = Math.floor(W / 4), ch = Math.floor(H / 4);
  for (let r = 0; r < 4; r++) {
    window.CANNON_SMOKE_ATLAS.rows[r] = [];
    for (let c = 0; c < 4; c++) {
      const cell = document.createElement('canvas');
      cell.width = 160; cell.height = 160;
      const cctx = cell.getContext('2d');
      cctx.drawImage(srcCnv, c * cw + 5, r * ch + 5, cw - 10, ch - 10, 0, 0, 160, 160);
      cctx.globalCompositeOperation = 'destination-in';
      cctx.drawImage(maskCnv, 0, 0);
      cctx.globalCompositeOperation = 'source-over';
      window.CANNON_SMOKE_ATLAS.rows[r].push(cell);
    }
  }
  window.CANNON_SMOKE_ATLAS.loaded = true;
});
window.getCannonSmokeFrame = function(rowIdx, frameIdx) {
  if (!window.CANNON_SMOKE_ATLAS || !window.CANNON_SMOKE_ATLAS.loaded) return null;
  const r = window.CANNON_SMOKE_ATLAS.rows[rowIdx] || window.CANNON_SMOKE_ATLAS.rows[0];
  return r[Math.max(0, Math.min(3, frameIdx | 0))] || null;
};

window.ANIMATED_WONDERS_25D_ATLAS = { loaded: false, rows: {} };
loadAtlasImageWithFallbackAndStagger('tex_animated_wonders_25d', (img) => {
  const cleaned = chromaCleanBlackOrWhiteToCanvas(img, false, false);
  const cnv = cleaned.canvas;
  const cw = Math.floor(cnv.width / 4), ch = Math.floor(cnv.height / 4);
  const rowKeys = ['waterfall', 'volcano_geyser', 'maya_temple', 'waterspout'];
  for (let r = 0; r < 4; r++) {
    const frames = [];
    for (let c = 0; c < 4; c++) {
      const cell = document.createElement('canvas');
      cell.width = 224; cell.height = 224;
      cell.getContext('2d').drawImage(cnv, c * cw + 3, r * ch + 3, cw - 6, ch - 6, 0, 0, 224, 224);
      frames.push(cell);
    }
    window.ANIMATED_WONDERS_25D_ATLAS.rows[rowKeys[r]] = frames;
  }
  window.ANIMATED_WONDERS_25D_ATLAS.loaded = true;
});
window.getAnimatedWonder25DFrame = function(kindKey, frameIdx) {
  if (!window.ANIMATED_WONDERS_25D_ATLAS || !window.ANIMATED_WONDERS_25D_ATLAS.loaded) return null;
  const arr = window.ANIMATED_WONDERS_25D_ATLAS.rows[kindKey];
  if (!arr) return null;
  return arr[((frameIdx | 0) % 4 + 4) % 4] || null;
};

window.TAVERN_DICE_ATLAS = { loaded: false, cells: [] };
loadAtlasImageWithFallbackAndStagger('tex_tavern_dice', (img) => {
  const cleaned = chromaCleanBlackOrWhiteToCanvas(img, false, false);
  const cnv = cleaned.canvas;
  const cw = Math.floor(cnv.width / 4), ch = Math.floor(cnv.height / 4);
  for (let r = 0; r < 4; r++) {
    window.TAVERN_DICE_ATLAS.cells[r] = [];
    for (let c = 0; c < 4; c++) {
      const cell = document.createElement('canvas');
      cell.width = 160; cell.height = 160;
      cell.getContext('2d').drawImage(cnv, c * cw + 2, r * ch + 2, cw - 4, ch - 4, 0, 0, 160, 160);
      window.TAVERN_DICE_ATLAS.cells[r][c] = cell;
    }
  }
  window.TAVERN_DICE_ATLAS.loaded = true;
});

window.TAVERN_GHOST_CUPS_ATLAS = { loaded: false, cells: [] };
loadAtlasImageWithFallbackAndStagger('tex_tavern_ghost_cups', (img) => {
  const cleaned = chromaCleanBlackOrWhiteToCanvas(img, false, false);
  const cnv = cleaned.canvas;
  const cw = Math.floor(cnv.width / 4), ch = Math.floor(cnv.height / 4);
  for (let r = 0; r < 4; r++) {
    window.TAVERN_GHOST_CUPS_ATLAS.cells[r] = [];
    for (let c = 0; c < 4; c++) {
      const cell = document.createElement('canvas');
      cell.width = 160; cell.height = 160;
      cell.getContext('2d').drawImage(cnv, c * cw + 2, r * ch + 2, cw - 4, ch - 4, 0, 0, 160, 160);
      window.TAVERN_GHOST_CUPS_ATLAS.cells[r][c] = cell;
    }
  }
  window.TAVERN_GHOST_CUPS_ATLAS.loaded = true;
});

window.TAVERN_LIGHTING_ATLAS = { loaded: false, rows: [[], [], [], []] };
loadAtlasImageWithFallbackAndStagger('tex_tavern_lighting_anim', (img) => {
  const cleaned = chromaCleanBlackOrWhiteToCanvas(img, false, true);
  const cnv = cleaned.canvas;
  const cw = Math.floor(cnv.width / 4), ch = Math.floor(cnv.height / 4);
  for (let r = 0; r < 4; r++) {
    window.TAVERN_LIGHTING_ATLAS.rows[r] = [];
    for (let c = 0; c < 4; c++) {
      const cell = document.createElement('canvas');
      cell.width = 176; cell.height = 176;
      cell.getContext('2d').drawImage(cnv, c * cw + 2, r * ch + 2, cw - 4, ch - 4, 0, 0, 176, 176);
      window.TAVERN_LIGHTING_ATLAS.rows[r][c] = cell;
    }
  }
  window.TAVERN_LIGHTING_ATLAS.loaded = true;
});

window.getTavernDieCanvas = function(pipVal, isGhost = false, rollFrame = -1) {
  const src = isGhost ? window.TAVERN_GHOST_CUPS_ATLAS : window.TAVERN_DICE_ATLAS;
  if (!src || !src.loaded) return null;
  if (rollFrame >= 0) {
    return (src.cells[1] && src.cells[1][2 + (rollFrame % 2)]) || null;
  }
  const v = Math.max(1, Math.min(6, pipVal | 0));
  if (v <= 4) return (src.cells[0] && src.cells[0][v - 1]) || null;
  return (src.cells[1] && src.cells[1][v - 5]) || null;
};

window.getTavernCupCanvas = function(frameIdx = 0, isGhost = false) {
  const src = window.TAVERN_GHOST_CUPS_ATLAS;
  if (!src || !src.loaded) return null;
  const r = isGhost ? 3 : 2;
  const c = Math.max(0, Math.min(3, frameIdx | 0));
  return (src.cells[r] && src.cells[r][c]) || null;
};

window.getTavernPropCanvas = function(propKey) {
  const src = window.TAVERN_DICE_ATLAS;
  if (!src || !src.loaded || !src.cells[3]) return null;
  const map = { coin_stack: 0, doubloon: 1, candle_static: 2, skull_bust: 3 };
  const col = map[propKey];
  return col !== undefined ? (src.cells[3][col] || null) : null;
};

window.getTavernLightFrameCanvas = function(lightRow = 0, frameIdx = 0) {
  const src = window.TAVERN_LIGHTING_ATLAS;
  if (!src || !src.loaded) return null;
  const r = Math.max(0, Math.min(3, lightRow | 0));
  const c = ((frameIdx | 0) % 4 + 4) % 4;
  return (src.rows[r] && src.rows[r][c]) || null;
};
