"use strict";
/* ================= UI: screens, input, game loop, settings ================= */
var BUILD = "2.2"; // must match <meta name="tpbq-build"> in index.html
function bind(id, fn) { var el = $(id); if (el) el.onclick = fn; } // a missing button (old index.html) must never stop the game loading
function loadMeta() {
  var d = newMeta(), m = loadJSON("tpbq_meta");
  if (m && typeof m === "object") Object.keys(d).forEach(function (k) { if (typeof m[k] === typeof d[k] && m[k] !== null) d[k] = m[k]; });
  if (d.hq.well2) { delete d.hq.well2; d.stock += 10; saveJSON("tpbq_meta", d); } // v1.3 removed the 2-wells unlock: refund it
  if (!Array.isArray(d.pendingTwists)) d.pendingTwists = []; if (!Array.isArray(d.pendingBases)) d.pendingBases = []; if (!d.cos || typeof d.cos !== "object") d.cos = {};
  migrateSetKeys(d); // v2.1: SUITS became ROYAL
  return d;
}
var META = loadMeta();
function saveMeta() { saveJSON("tpbq_meta", META); }
function validRun(r) {
  return !!r && typeof r === "object" && typeof r.level === "number" && r.level >= 0 && r.level < LEVELS && typeof r.wallet === "number" && typeof r.points === "number" &&
    r.v === 3 && r.owned && r.owned.bots && r.owned.mixes && r.items && Array.isArray(r.bossMods) && r.bossMods.length === GALAXIES &&
    Array.isArray(r.comps) && Array.isArray(r.galaxies) && !r.over;
}
var RUN = (function () { var r = loadJSON("tpbq_run"); return validRun(r) ? normalizeRun(r, CONFIG) : null; })();
function saveRun() { if (RUN && !RUN.over) saveJSON("tpbq_run", RUN); else { try { localStorage.removeItem("tpbq_run"); } catch (e) { } } }
/* ----- run seed replays (v1.8). A run loaded from a seed uses the seed's tweak settings and HQ unlocks in memory only:
   SAVE_LOCK stops them (and any stock / high score earned) from being written over the player's own, and leaving to the menu restores both. ----- */
var replayActive = false;
function applyReplay(run) {
  seedApplyCfg(CONFIG, run.cfgOv || {}); sanitizeConfig();
  META.hq = seedHq(run.hqOv); replayActive = true; SAVE_LOCK = true;
}
function exitReplay() {
  SAVE_LOCK = false; replayActive = false;
  loadSavedConfig(CONFIG); sanitizeConfig(); META = loadMeta();
}
function levelSeed() { if (!RUN.levelSeed) { RUN.levelSeed = newSeed(); saveRun(); } return RUN.levelSeed; } // the next level (and galaxy intro) is drawn from this, so a seed code replays it identically
function seedCode(where) {
  levelSeed();
  return seedPack(RUN, where === "store" ? { offers: offers.slice(), rerolled: rerolled, rerollN: rerollN } : null, CONFIG, META.hq, where, BUILD);
}
function t2Unlocked() { return !!CONFIG.arcadeTier2Unlocked || !!META.arcadeTier2Unlocked; }
function newSeed() { return (Date.now() ^ (Math.random() * 1e9)) >>> 0; }
/* ----- haptics. iOS Safari has no vibration API, but toggling an <input type=checkbox switch> (Safari 17.4+ / iOS 18)
   plays the system haptic tick, including when its label is clicked from script. Android uses navigator.vibrate.
   Respects the phone's own System Haptics setting. Best effort: unsupported devices simply do nothing. ----- */
var Haptic = (function () {
  var last = 0, canVibrate = typeof navigator !== "undefined" && typeof navigator.vibrate === "function";
  function iosTick() {
    try {
      var lab = document.createElement("label"), inp = document.createElement("input");
      inp.type = "checkbox"; inp.setAttribute("switch", ""); lab.appendChild(inp);
      lab.style.cssText = "position:fixed;left:-99px;top:-99px;opacity:0;pointer-events:none";
      document.body.appendChild(lab); lab.click(); document.body.removeChild(lab);
    } catch (e) { }
  }
  function tick(ms) {
    if (!CONFIG.haptics) return;
    var now = performance.now(); if (now - last < 18) return; last = now;
    if (canVibrate) { try { navigator.vibrate(ms || 12); } catch (e) { } } else iosTick();
  }
  function pattern(n, gap) { tick(); for (var i = 1; i < n; i++) setTimeout(function () { last = 0; tick(); }, i * gap); }
  return {
    tap: function () { tick(12); },
    paint: function () { if (performance.now() - last >= CONFIG.hapticPaintMs) tick(8); },
    confirm: function () { pattern(2, 90); },
    error: function () { pattern(3, 70); }
  };
})();
// every button, swatch, well and bot ticks on press
document.addEventListener("pointerdown", function (e) {
  var t = e.target && e.target.closest && e.target.closest("button, .tile, .bot");
  if (t && !t.disabled && !t.classList.contains("locked")) Haptic.tap();
}, true);

var mode = "arcade", spec = null, round = null, phase = "idle", lastT = 0, lastSecShown = -1, cdToken = 0, undoStack = [], bucketArmed = false, pausedFrom = null;
var planetEl = $("planet"), pctx = planetEl.getContext("2d"), ghostEl = $("ghost"), gctx = ghostEl.getContext("2d"), wrapEl = $("planetWrap");
var brush = 1, wells = [0], brushWell = null, lastWell = 0, drag = null, paint = null, builtKey = "", lastHiss = 0;
var peekUsed = false, peekUntil = -1, hiddenShown = false, spinAng = 0, fogPts = [];
var sys = null, solarT = 0, solarSel = -1, stockEarned = 0;
var moonViews = [], slip = null, orbitAng = 0, shiftX = 0, shiftY = 0, gameSong = "game", rainbowWas = false;
var hintIdle = 0, hint = null, hintSig = ""; // v2.1.3 empty-spot hint
function paletteIds() { return basesOf(round ? round.owned : null).concat([0]); } // the unlocked base terrains, then ERASE

/* ----- planet = squares, drawn as three stacked layers: base (empty squares) / paint (one tile per square,
   straight from the scoring grid) / over (grid lines + outline). A square's pixels change only when its terrain changes.
   The square size is constant, so a smaller planet simply has fewer squares. ----- */
var baseC = document.createElement("canvas"), overC = document.createElement("canvas"), shadeC = null, LY = null;
function outlineCol() { var i = META.hq.outline ? META.cos.outline | 0 : 0; return OUTLINES[i] || OUTLINES[0]; }
function planetScale() { // v2.0: shrink the planet a little when its moons need room beside it
  if (!round || !round.moons || !round.moons.length) return 1;
  var mx = 0; round.moons.forEach(function (m) { mx = Math.max(mx, m.order.size); });
  var full = L.D * (round.queue[0].size || 1), n = round.moons.length;
  return Math.min(1, (L.aw - 24) / (full * (1 + (n === 1 ? mx : mx * 0.6)) + 18));
}
function drawBaseOver(b, o, g, S) { // empty squares, grid lines and the outline for a planet or a moon
  var G = g.G, i, x, y, xg, yg, lw = Math.max(2, Math.round(S * 0.16)), oc = outlineCol(), dotted = oc === "dotted";
  lw = Math.max(lw, Math.round(2.5 * L.dpr));
  b.fillStyle = "#0f272c"; o.fillStyle = "rgba(244,230,200,.10)";
  for (i = 0; i < G * G; i++) if (g.inside[i]) {
    x = (i % G) * S; y = ((i / G) | 0) * S; b.fillRect(x, y, S, S);
    if (S >= 4) { o.fillRect(x, y, S, 1); o.fillRect(x, y, 1, S); }
  }
  o.fillStyle = dotted ? "#f4e6c8" : oc;
  for (i = 0; i < G * G; i++) if (g.inside[i]) {
    xg = i % G; yg = (i / G) | 0; x = xg * S; y = yg * S;
    if (dotted && (xg + yg) % 3 === 0) continue;
    if (yg === 0 || !g.inside[i - G]) o.fillRect(x, y, S, lw);
    if (yg === G - 1 || !g.inside[i + G]) o.fillRect(x, y + S - lw, S, lw);
    if (xg === 0 || !g.inside[i - 1]) o.fillRect(x, y, lw, S);
    if (xg === G - 1 || !g.inside[i + 1]) o.fillRect(x + S - lw, y, lw, S);
  }
}
function buildLayers() {
  var g = round.grid, G = g.G, S = Math.max(1, Math.round(L.Dp * planetScale() / CONFIG.GRID)), N = G * S;
  baseC.width = baseC.height = overC.width = overC.height = paintC.width = paintC.height = planetEl.width = planetEl.height = N;
  LY = { G: G, S: S, N: N, css: N / L.dpr };
  wrapEl.style.width = wrapEl.style.height = LY.css + "px";
  drawBaseOver(baseC.getContext("2d"), overC.getContext("2d"), g, S);
  var f = $("fog"); f.width = f.height = N; f.style.display = round.mod.fog ? "block" : "none";
  var sm = $("seam"); if (sm) { sm.width = sm.height = N; }
  shadeC = Shade.layer(g, S, CONFIG.planetShade); planetEl.style.filter = Shade.dropShadow(CONFIG.planetShade); // v2.1: make the planet read as round
  paintCells(null, g.cells);
  buildMoons();
}
/* ----- v2.0 moons: each one is its own little canvas beside the planet, with a cream order card under it ----- */
function mkc(N) { var c = document.createElement("canvas"); c.width = c.height = N; return c; }
function buildMoons() {
  moonViews.forEach(function (v) { v.el.remove(); v.card.remove(); }); moonViews = [];
  shiftX = 0; shiftY = 0;
  if (!round || !LY || !round.moons) return;
  var S = LY.S;
  round.moons.forEach(function (m, k) {
    var G = m.grid.G, N = G * S, el = document.createElement("div"), cv = mkc(N); el.className = "moon";
    cv.style.width = cv.style.height = (N / L.dpr) + "px"; el.appendChild(cv);
    var v = { m: m, k: k, el: el, cv: cv, css: N / L.dpr, S: S, N: N, base: mkc(N), over: mkc(N), paint: mkc(N), shade: Shade.layer(m.grid, S, CONFIG.planetShade), card: document.createElement("div") };
    cv.style.filter = Shade.dropShadow(CONFIG.planetShade);
    drawBaseOver(v.base.getContext("2d"), v.over.getContext("2d"), m.grid, S);
    v.card.className = "mcard"; $("mid").appendChild(el); $("mid").appendChild(v.card); moonViews.push(v);
    moonCard(v); paintMoon(v, null); composeMoon(v);
  });
  var n = moonViews.length;
  if (n === 1 && !round.mod.orbit) shiftX = -(moonViews[0].css / 2 + 6);
  if (n === 2 && !round.mod.orbit) shiftY = Math.max(moonViews[0].css, moonViews[1].css) * 0.35;
  $("mid").classList.toggle("lowbots", n === 2 || (n > 0 && !!round.mod.orbit));
  setWrapTransform(); positionMoons();
}
function moonCard(v) {
  v.card.innerHTML = "<b>" + (v.m.order.name ? v.m.order.name.toUpperCase() : "MOON " + (v.k + 1)) + "</b>" + v.m.order.slots.map(function (s) { return '<div class="ml">' + chip(s.terrain) + '<span class="mn">' + TERRAINS[s.terrain].name + '</span><span class="mp">' + (hiddenShown ? "??" : s.pct) + "%</span></div>"; }).join("");
}
function paintMoon(v, list, cells) {
  var G = v.m.grid.G, S = v.S, x = v.paint.getContext("2d"), cs = cells || v.m.grid.cells, n = list ? list.length : cs.length, k, i, id, px, py;
  if (!list) x.clearRect(0, 0, v.N, v.N);
  for (k = 0; k < n; k++) { i = list ? list[k] : k; id = cs[i]; px = (i % G) * S; py = ((i / G) | 0) * S; if (list) x.clearRect(px, py, S, S); if (id) texDraw(x, id, px, py, S, S, px, py, S, S); }
}
function composeMoon(v) { var c = v.cv.getContext("2d"); c.clearRect(0, 0, v.N, v.N); c.drawImage(v.base, 0, 0); c.drawImage(v.paint, 0, 0); c.drawImage(v.shade, 0, 0); c.drawImage(v.over, 0, 0); }
function snapMoon(v) { var c = document.createElement("canvas"), px = Math.round(56 * L.dpr); c.width = c.height = px; var x = c.getContext("2d"); x.drawImage(v.base, 0, 0, px, px); x.drawImage(v.paint, 0, 0, px, px); x.drawImage(Shade.layer(v.m.grid, v.S, CONFIG.planetShade, undefined, undefined, "review"), 0, 0, px, px); x.drawImage(v.over, 0, 0, px, px); return c; }
function setWrapTransform() { wrapEl.style.transform = "translate(" + (shiftX + (slip ? slip.x : 0)) + "px," + (shiftY + (slip ? slip.y : 0)) + "px)" + (spinAng ? " rotate(" + spinAng + "deg)" : ""); }
function clampv(v, a, b) { return Math.max(a, Math.min(b, v)); }
function positionMoons() {
  if (!moonViews.length || !LY) return;
  var mid = $("mid"), mw = mid.clientWidth, mh = mid.clientHeight, pcx = wrapEl.offsetLeft + LY.css / 2 + shiftX + (slip ? slip.x : 0), pcy = wrapEl.offsetTop + LY.css / 2 + shiftY + (slip ? slip.y : 0), pd = LY.css, n = moonViews.length;
  moonViews.forEach(function (v, k) {
    var md = v.css, x, y;
    if (round.mod.orbit) { var a = orbitAng + k * Math.PI, R = pd / 2 + md / 2 + 8; x = pcx + R * Math.cos(a); y = pcy + R * Math.sin(a) * 0.8; }
    else if (n === 1) { x = pcx + pd / 2 + md / 2 + 8; y = pcy - pd * 0.12; }
    else { x = pcx + (k ? 1 : -1) * (pd / 2 + md * 0.15); y = pcy - pd / 2 - md * 0.1; }
    x = clampv(x, md / 2 + 2, mw - md / 2 - 2); y = clampv(y, md / 2 + 22, mh - md / 2 - 2);
    v.el.style.left = (x - md / 2) + "px"; v.el.style.top = (y - md / 2) + "px";
    var cw = v.card.offsetWidth || 90, ch = v.card.offsetHeight || 44, cx = clampv(x - cw / 2, 2, mw - cw - 2), cy = y + md / 2 + 4;
    if (cy + ch > mh - 2) cy = y - md / 2 - ch - 4;
    v.card.style.left = cx + "px"; v.card.style.top = cy + "px";
  });
}
function toGridMoon(v, X, Y) { var r = v.cv.getBoundingClientRect(), cell = r.width / v.m.grid.G; return { x: (X - r.left) / cell, y: (Y - r.top) / cell }; }
function moonAt(X, Y) { for (var k = moonViews.length - 1; k >= 0; k--) { var r = moonViews[k].cv.getBoundingClientRect(); if (X >= r.left - 8 && X <= r.right + 8 && Y >= r.top - 8 && Y <= r.bottom + 8) return k; } return -1; }
/* ----- v2.0 picky customers: red dashed seams wherever the no-touching rule is broken ----- */
function drawSeams() {
  var sm = $("seam"); if (!sm || !LY) return;
  var x = sm.getContext("2d"), o = round.queue[0], S = LY.S, G = LY.G; x.clearRect(0, 0, sm.width, sm.height);
  if (!o.picky) return;
  var pairs = pickyContacts(round.grid.cells, round.grid, o.picky);
  if (!pairs.length) { round.pickyBlocked = false; return; }
  x.strokeStyle = "#ff3b3b"; x.lineWidth = Math.max(3, S * 0.45); x.lineCap = "butt"; x.setLineDash([Math.max(2, S * 0.55), Math.max(2, S * 0.45)]); x.beginPath();
  pairs.forEach(function (p) {
    var a = p[0], b = p[1], ax = a % G, ay = (a / G) | 0;
    if (b === a + 1) { x.moveTo((ax + 1) * S, ay * S); x.lineTo((ax + 1) * S, (ay + 1) * S); }
    else if (b === a - 1) { x.moveTo(ax * S, ay * S); x.lineTo(ax * S, (ay + 1) * S); }
    else if (b === a + G) { x.moveTo(ax * S, (ay + 1) * S); x.lineTo((ax + 1) * S, (ay + 1) * S); }
    else { x.moveTo(ax * S, ay * S); x.lineTo((ax + 1) * S, ay * S); }
  });
  x.stroke();
}
function paintCells(list, cells) { // list = changed square indices, or null to redraw every square
  var G = LY.G, S = LY.S, x = paintC.getContext("2d"), n = list ? list.length : cells.length, k, i, id, px, py;
  if (!list) x.clearRect(0, 0, LY.N, LY.N);
  for (k = 0; k < n; k++) {
    i = list ? list[k] : k; id = cells[i]; px = (i % G) * S; py = ((i / G) | 0) * S;
    if (!id) { if (list) x.clearRect(px, py, S, S); continue; }
    if (list) x.clearRect(px, py, S, S);
    texDraw(x, id, px, py, S, S, px, py, S, S);
  }
}
function composeTo(ctx, px, shade) {
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, px, px); shade = shade || shadeC;
  ctx.drawImage(baseC, 0, 0, px, px); ctx.drawImage(paintC, 0, 0, px, px); if (shade && !flatPass) ctx.drawImage(shade, 0, 0, px, px); ctx.drawImage(overC, 0, 0, px, px);
}
var flatPass = false;
function snapshotFlat() { flatPass = true; var c = snapshot(); flatPass = false; return c; } // unshaded, for the solar system to light from the sun
function showPct() {
  var cn = countGrid(round.grid), tot = round.grid.total - cn[0];
  $("debug").textContent = round.queue[0].slots.map(function (s) { return TERRAINS[s.terrain].name.slice(0, 4) + " " + pctOf(cn[s.terrain], tot) + "%"; }).join("  ");
}
function renderPlanet() {
  composeTo(pctx, LY.N); drawSeams();
  if (CONFIG.debugLivePct) showPct(); else if (peekUntil < 0) $("debug").textContent = "";
}
function snapshot(grid) { // the finished planet for the review screen, shaded at full "review" strength. grid = that planet's own grid
  var c = document.createElement("canvas"), px = Math.round(110 * L.dpr); c.width = c.height = px;
  composeTo(c.getContext("2d"), px, flatPass ? null : Shade.layer(grid || round.grid, LY.S, CONFIG.planetShade, undefined, undefined, "review")); return c;
}
function drawFog(now) { // boss "fog": the planet is hidden except near where the finger has just been
  var f = $("fog"), x = f.getContext("2d"), N = LY.N, S = LY.S, fade = CONFIG.fogFadeSec, R = brushRad(round) * CONFIG.fogRadiusMul * S, k;
  x.globalCompositeOperation = "source-over"; x.fillStyle = "#24525b"; x.fillRect(0, 0, N, N);
  x.globalCompositeOperation = "destination-out";
  fogPts = fogPts.filter(function (p) { return now - p.t < fade * 1000; });
  for (k = 0; k < fogPts.length; k++) {
    var p = fogPts[k], a = Math.min(1, (fade * 1000 - (now - p.t)) / 400), g = x.createRadialGradient(p.x * S, p.y * S, R * 0.6, p.x * S, p.y * S, R);
    g.addColorStop(0, "rgba(0,0,0," + a + ")"); g.addColorStop(1, "rgba(0,0,0,0)"); x.fillStyle = g; x.beginPath(); x.arc(p.x * S, p.y * S, R, 0, 7); x.fill();
  }
  x.globalCompositeOperation = "destination-in"; x.drawImage(baseC, 0, 0);
  x.globalCompositeOperation = "source-over";
}

function layout() {
  if (paint) { pendingLayout = true; return; }
  pendingLayout = false;
  var dpr = Math.min(3, window.devicePixelRatio || 1), vw = window.innerWidth, vh = window.innerHeight, aw = document.body.clientWidth || vw, inGame = $("game").classList.contains("on");
  ghostEl.width = Math.round(vw * dpr); ghostEl.height = Math.round(vh * dpr); ghostEl.style.width = vw + "px"; ghostEl.style.height = vh + "px";
  // v2.1: on a wide screen (desktop) the game sits in a phone-width column, so the planet and palette are sized to the column (aw), not the window.
  // The space backdrop and the brush ghost still cover the whole window.
  var D = Math.round(aw * CONFIG.canvasDiameterPct / 100), shrunk = false;
  if (inGame) { var avail = $("mid").clientHeight - 30; if (avail > 60 && D > avail) { D = avail; shrunk = true; } }
  if (inGame && spec && (spec.dialSize || spec.dialShape)) { var side = 8 + (spec.dialSize ? 36 : 0) + (spec.dialShape ? 36 : 0); if (D > aw - 2 * side) { D = aw - 2 * side; shrunk = true; } }
  var pal = CONFIG.paletteLayout, tw = Math.max(48, Math.min(96, Math.floor((aw - 16 - 54 - 12 - 3 * 8 - (pal === "b" ? 10 : 0)) / 4))), th = pal === "a" ? 34 : 46;
  var changed = !L || L.vw !== vw || L.aw !== aw || L.vh !== vh || L.dpr !== dpr || !L.bgOk;
  L = { dpr: dpr, vw: vw, aw: aw, vh: vh, D: D, Dp: Math.round(D * dpr), cw: 0, ch: 0, cwPx: D * 0.36, chPx: D * 0.54, hw: tw, hh: th, shrunk: shrunk, bgOk: true };
  if (changed) drawSpace();
  buildTextures();
  if (round && inGame) {
    buildLayers();
    var k = tw + ":" + th + ":" + dpr + ":" + texKey + ":" + nWells() + ":" + pal;
    if (k !== builtKey) { buildPalette(); builtKey = k; }
    renderPlanet(); fitOrder();
    if (round.mod.fog) drawFog(performance.now());
  }
  drawHero();
}
function drawHero() { // little demo planet on the start screen, drawn the same square-by-square way
  var c = $("hero"), S = Math.min(120, Math.round(L.vh * 0.16)), G = 20, cs = Math.max(2, Math.round(S * L.dpr / G)), px = G * cs, x = c.getContext("2d"), i, u, v, id;
  c.style.width = c.style.height = S + "px"; c.width = c.height = px;
  var g = makeGrid(G, "circle"), k = Math.round(L.D * L.dpr) / px;
  for (i = 0; i < G * G; i++) if (g.inside[i]) {
    u = ((i % G) + 0.5 - G / 2) / (G / 2); v = (((i / G) | 0) + 0.5 - G / 2) / (G / 2);
    id = disc(u, v, -0.35, -0.3, 0.5) ? 1 : disc(u, v, 0.45, 0.05, 0.42) ? 2 : disc(u, v, -0.15, 0.6, 0.42) ? 5 : disc(u, v, 0.5, -0.6, 0.32) ? 6 : disc(u, v, -0.75, 0.25, 0.25) ? 4 : 3;
    var X = (i % G) * cs, Y = ((i / G) | 0) * cs;
    texDraw(x, id, X * k, Y * k, cs * k, cs * k, X, Y, cs, cs);
    x.fillStyle = "rgba(255,255,255,.12)"; x.fillRect(X, Y, cs, 1); x.fillRect(X, Y, 1, cs);
  }
}

/* ----- palette: 6 base terrains + erase, then the mixing well(s). Bots sit at the planet corners and act on a well. ----- */
function rainbowOn() { return !!round && round.rainbowUntil > round.elapsed; }
function activeId() { return rainbowOn() ? RAINBOW : brushWell !== null ? wells[brushWell] : brush; } // terrain the brush paints (0 = erase / empty well)
function nWells() { return spec && spec.wells ? spec.wells : 0; } // v2.0: no well until a bot or recipe needs one
// 2 rows x 4: six terrains, ERASE and the WELL. Three looks (CONFIG.paletteLayout): a = cards with labels under,
// b = cards with labels inside and a separate tools column (WELL over ERASE), c = label chips (swatch + name).
var PAL_ORDER = { a: { 1: 1, 2: 2, 3: 3, 4: 4, 5: 5, 6: 6, 0: 7, w: 8 }, b: { 1: 1, 2: 2, 3: 3, w: 4, 4: 5, 5: 6, 6: 7, 0: 8 }, c: { 1: 1, 2: 2, 3: 3, 4: 4, 5: 5, 6: 6, 0: 7, w: 8 } };
function tileCanvas(s, wide) { // art canvas for a palette tile; size depends on the layout
  var pal = CONFIG.paletteLayout, d = L.dpr, c = document.createElement("canvas"), chip = pal === "c";
  var aw = chip ? L.hh - 22 : wide || L.hw, ah = chip ? L.hh - 22 : L.hh, m = chip ? 0 : 20;
  c.width = Math.round((aw + m) * d); c.height = Math.round((ah + m) * d); c.style.width = (aw + m) + "px"; c.style.height = (ah + m) + "px";
  c._aw = aw; c._ah = ah; s.appendChild(c); return c;
}
function buildPalette() {
  var h = $("hand"), d = L.dpr, pal = CONFIG.paletteLayout, ids = paletteIds(), big = !nWells(); h.innerHTML = ""; h.className = "grid pal" + pal.toUpperCase();
  $("bottom").className = "pal" + pal.toUpperCase();
  ids.forEach(function (id) {
    var wide = false; // v2.1: ERASE is always one tile wide, so it never moves or stretches between galaxies
    var s = document.createElement("div"); s.className = "tile" + (id === 0 ? " tool" + (wide ? " bigerase" : "") : ""); s.style.width = (wide ? L.hw * 2 + 8 : L.hw) + "px"; s.style.height = L.hh + "px"; s.setAttribute("data-id", id);
    var c = tileCanvas(s, wide ? L.hw * 2 + 8 : 0), x = c.getContext("2d"); x.setTransform(d, 0, 0, d, c.width / 2, c.height / 2);
    if (pal === "c" && id) { x.beginPath(); x.arc(0, 0, c._aw / 2, 0, 7); x.clip(); texDraw(x, id, 0, 0, 120, 120, -c._aw / 2, -c._aw / 2, c._aw, c._aw); }
    else drawCard(x, id, c._aw, c._ah, 1, pal !== "c");
    var lab = document.createElement("span"); lab.textContent = id === 0 ? "ERASE" : TERRAINS[id].name;
    s.appendChild(lab); h.appendChild(s); fitLabel(lab);
    s.addEventListener("pointerdown", function (e) {
      e.preventDefault();
      if (round && round.locked.indexOf(id) >= 0) { AudioSys.sfx("bonk"); Haptic.error(); return; }
      selectBrush(id, true);
      drag = { id: id, pid: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, on: false };
    });
  });
  for (var w = 0; w < nWells(); w++) (function (w) {
    var s = document.createElement("div"); s.className = "tile well tool"; s.id = "well" + w; s.style.width = L.hw + "px"; s.style.height = L.hh + "px";
    tileCanvas(s);
    var lab = document.createElement("span");
    s.appendChild(lab); h.appendChild(s);
    s.addEventListener("pointerdown", function (e) {
      e.preventDefault();
      if (!wells[w]) { AudioSys.sfx("bonk"); Haptic.error(); wellHint(); return; }
      selectWell(w);
    });
  })(w);
  refreshWells(); refreshBrushUI(); refreshLocked();
}
function fitLabel(sp) { // chips: shrink a long terrain name until it fits its tile
  if (CONFIG.paletteLayout !== "c") return;
  var f = 11; sp.style.fontSize = f + "px";
  while (f > 7 && (sp.scrollWidth > sp.clientWidth + 1 || sp.scrollHeight > sp.parentNode.clientHeight - 4)) { f -= 0.5; sp.style.fontSize = f + "px"; }
}
function refreshWells() {
  for (var w = 0; w < nWells(); w++) {
    var el = $("well" + w); if (!el) continue;
    var c = el.firstChild, d = L.dpr, x = c.getContext("2d");
    x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, c.width, c.height); x.setTransform(d, 0, 0, d, c.width / 2, c.height / 2);
    if (CONFIG.paletteLayout === "c") drawWell(x, wells[w], c._aw * 1.15, c._ah * 1.25); else drawWellTile(x, wells[w], c._aw, c._ah);
    el.lastChild.textContent = wells[w] ? TERRAINS[wells[w]].name : "WELL"; fitLabel(el.lastChild);
  }
}
function wellPulse(w) { var el = $("well" + w); if (!el) return; el.classList.remove("pulse"); void el.offsetWidth; el.classList.add("pulse"); }
function wellHint() { var el = $("flash"); el.innerHTML = "<small>DRAG A TERRAIN INTO THE WELL</small>"; el.classList.remove("go"); void el.offsetWidth; el.classList.add("go"); }
function dropInWell(w, id) {
  if (round && round.locked.indexOf(id) >= 0) { AudioSys.sfx("bonk"); return; }
  var before = wells[w], now = wellDrop(before, id, round.owned);
  wells[w] = now; lastWell = w; wellPulse(w);
  AudioSys.sfx(!now ? "erase" : before && now !== id ? "coin" : "drop");
  if (before && now && now !== id) Haptic.confirm(); else Haptic.tap();
  if (!now && brushWell === w) selectBrush(1, false);
  refreshWells(); refreshBrushUI();
}
function pressBot(b) {
  var w = brushWell !== null ? brushWell : lastWell, now = wellBot(wells[w], b, round.owned), el = $("bot_" + b);
  el.classList.remove("pulse"); void el.offsetWidth; el.classList.add("pulse");
  if (!now) { AudioSys.sfx("bonk"); Haptic.error(); if (!wells[w]) wellHint(); return; }
  wells[w] = now; lastWell = w; brushWell = w; wellPulse(w); AudioSys.sfx("coin"); Haptic.confirm(); refreshWells(); refreshBrushUI(); // v2.1: the brush jumps to the well, ready to paint the new terrain
}
function wellAt(x, y) {
  for (var w = 0; w < nWells(); w++) { var el = $("well" + w); if (!el) continue; var r = el.getBoundingClientRect(); if (x >= r.left - 12 && x <= r.right + 12 && y >= r.top - 20 && y <= r.bottom + 14) return w; }
  return -1;
}
document.addEventListener("pointermove", function (e) {
  if (!drag || e.pointerId !== drag.pid) return;
  drag.x = e.clientX; drag.y = e.clientY;
  if (!drag.on && Math.abs(drag.x - drag.x0) + Math.abs(drag.y - drag.y0) > 10) drag.on = true;
});
function dragEnd(e) {
  if (!drag || e.pointerId !== drag.pid) return;
  var d = drag; drag = null;
  if (!d.on || !round) return;
  var w = wellAt(e.clientX, e.clientY);
  if (w >= 0 && (phase === "play" || phase === "countdown")) dropInWell(w, d.id);
}
document.addEventListener("pointerup", dragEnd); document.addEventListener("pointercancel", dragEnd);
function refreshBrushUI() {
  var tiles = $("hand").children, i, id = activeId(), col = TCOL[id] || "#f4e6c8";
  for (i = 0; i < tiles.length; i++) {
    var t = tiles[i], isW = t.classList.contains("well");
    t.classList.toggle("sel", isW ? brushWell === +t.id.slice(4) : brushWell === null && +t.getAttribute("data-id") === brush);
  }
  var c = $("brushCan"), px = Math.round(60 * L.dpr), x = c.getContext("2d"); $("brush").classList.toggle("rainbow", id === RAINBOW);
  c.width = c.height = px;
  x.save(); x.beginPath(); x.arc(px / 2, px / 2, px / 2, 0, 7); x.clip(); texDraw(x, id, 0, 0, px, px, 0, 0, px, px); x.restore();
  c.style.borderColor = col; c.style.boxShadow = "0 0 18px " + col;
  $("brushName").textContent = (brushWell !== null ? "WELL: " : "") + (id === 0 ? "ERASE" : TERRAINS[id].name);
  $("brushName").style.color = col;
}
function selectBrush(id, sound) { brush = id; brushWell = null; refreshBrushUI(); if (sound) AudioSys.sfx("pickup"); }
function selectWell(w) { brushWell = w; lastWell = w; refreshBrushUI(); AudioSys.sfx("pickup"); }
function refreshLocked() {
  var tiles = $("hand").children;
  for (var i = 0; i < tiles.length; i++) tiles[i].classList.toggle("locked", !!round && !tiles[i].classList.contains("well") && round.locked.indexOf(+tiles[i].getAttribute("data-id")) >= 0);
}
function setupTools() { // show only what this round owns
  BOTS.forEach(function (b) { var el = $("bot_" + b); el.classList.toggle("own", !!round.owned.bots[b]); el.innerHTML = botSVG(b); el.style.color = BOT_COL[b]; el.style.borderColor = BOT_COL[b]; });
  $("peekBtn").classList.toggle("own", !!spec.peek && !peekUsed);
  $("mid").classList.toggle("hastools", !!(spec.peek || spec.undo || spec.freeze || spec.bucket || spec.rainbow));
  $("dials").classList.toggle("own", !!spec.dialSize); $("shapes").classList.toggle("own", !!spec.dialShape);
  $("shapes").classList.toggle("solo", !spec.dialSize);
  refreshTools();
}
function refreshTools() { // UNDO / FREEZE / BUCKET buttons and the dials
  var u = $("undoBtn"), f = $("freezeBtn"), b = $("bucketBtn");
  function lab(el, icon, t) { var h = storeIcon(icon) + "<span>" + t + "</span>"; if (el._h !== h) { el.innerHTML = h; el._h = h; } }
  lab($("peekBtn"), "peek", "PEEK"); lab(b, "bucket", bucketArmed && !round.bucketUsed ? "TAP PLANET" : "BUCKET");
  u.classList.toggle("own", !!spec.undo); lab(u, "undo", "UNDO " + round.undoLeft); u.disabled = round.undoLeft <= 0 || !undoStack.length;
  f.classList.toggle("own", !!spec.freeze && (round.freezeLeft > 0 || round.frozen > 0)); lab(f, "freeze", round.frozen > 0 ? "FROZEN " + Math.ceil(round.frozen) : "FREEZE"); f.classList.toggle("on", round.frozen > 0);
  b.classList.toggle("own", !!spec.bucket); b.disabled = round.bucketUsed; b.classList.toggle("on", bucketArmed && !round.bucketUsed);
  var rb = $("rainbowBtn"), ro = rainbowOn(); // v2.0 rainbow paint: one use per run
  if (rb) { rb.classList.toggle("own", !!spec.rainbow && ((RUN && RUN.items.rainbow === 1) || ro)); lab(rb, "rainbow", ro ? "RAINBOW " + Math.ceil(round.rainbowUntil - round.elapsed) : "RAINBOW"); rb.classList.toggle("on", ro); }
  $("dialPct").textContent = Math.round(round.basePct) + "%";
  ["circle", "square", "triangle"].forEach(function (k) { $("sh_" + k).classList.toggle("sel", round.shape === k); });
}
function setBrushPct(d) {
  var v = clampDial(round.basePct + d * CONFIG.dialStepPct, CONFIG);
  if (v === round.basePct) { AudioSys.sfx("bonk"); return; }
  round.basePct = v; if (spec.story && RUN) { RUN.brushPct = v; saveRun(); } AudioSys.sfx("pickup"); refreshTools();
}
function setBrushShape(k) { round.shape = k; if (spec.story && RUN) { RUN.brushShape = k; saveRun(); } AudioSys.sfx("pickup"); refreshTools(); }
/* ----- quit: pauses the round and asks what to do ----- */
function openQuit() {
  if (phase !== "play" && phase !== "countdown") return;
  pausedFrom = phase; phase = "paused"; paint = null; cdToken++; AudioSys.music(null); hideHint();
  $("cd").style.display = "none"; $("banner").style.display = "none";
  var h = '<div class="qbox"><b>PAUSED</b>';
  if (spec.story) h += '<button id="qKeep" class="pri">KEEP RUN, QUIT TO MENU</button><small>You can replay this solar system from the start later.</small><button id="qAband">ABANDON RUN</button>';
  else h += '<button id="qKeep" class="pri">QUIT TO MENU</button><small>' + (spec.practice ? "" : "This round won't be scored.") + "</small>";
  h += '<button id="qResume">RESUME</button></div>';
  var q = $("quitDlg"); q.innerHTML = h; q.style.display = "flex";
  $("qResume").onclick = function () { AudioSys.sfx("tap"); q.style.display = "none"; if (pausedFrom === "countdown") { beginCountdown(); } else { phase = "play"; lastT = performance.now(); AudioSys.music(gameSong); } };
  $("qKeep").onclick = function () { AudioSys.sfx("tap"); q.style.display = "none"; phase = "idle"; round = null; toStart(); };
  if ($("qAband")) { var armed = false; $("qAband").onclick = function () {
    if (!armed) { armed = true; $("qAband").textContent = "TAP AGAIN TO ABANDON"; return; }
    q.style.display = "none"; phase = "idle"; round = null; RUN.over = true; stockEarned = endRun(RUN, META, CONFIG); saveMeta(); saveRun(); afterRun();
  }; }
}
function updateHud() {
  if (spec.practice) { $("hudL").textContent = "PRACTICE - NO CLOCK"; $("hudR").textContent = ""; }
  else if (spec.story) { $("hudL").textContent = (spec.boss ? "ANOMALY" : ssShort(spec)) + " - TARGET " + spec.quota + "\u2605"; /* v2.1: the system's name */ $("hudR").textContent = round.points + "\u2605"; }
  else { $("hudL").textContent = "ARCADE"; $("hudR").textContent = round.results.length + " SHIPPED"; }
}

/* ----- flow ----- */
function flashMsg(t) { var el = $("flash"); el.innerHTML = "<small>" + t + "</small>"; el.classList.remove("go"); void el.offsetWidth; el.classList.add("go"); }
function shipped(f) { // no grade or stars mid-round: results wait for the quarterly planet review
  var el = $("flash");
  el.innerHTML = "<small>PLANET SHIPPED!</small>"; // v2.2: no name or stars mid-round, just a quick send-off
  el.classList.remove("go"); void el.offsetWidth; el.classList.add("go");
}
function beginLevel() {
  if (mode === "story" && RUN && pendingIntros(RUN).length) { showIntros(pageRunMap); return; } // never start a level before its galaxy has been explained
  AudioSys.init(); sanitizeConfig();
  spec = mode === "story" ? levelSpec(RUN, META, CONFIG) : mode === "practice" ? practiceSpec() : arcadeSpec(CONFIG, t2Unlocked(), META);
  var seed = newSeed(); if (mode === "story") { seed = levelSeed(); RUN.levelSeed = 0; saveRun(); }
  round = createPaintRound(CONFIG, spec, makeRng(seed)); round.rainbowUntil = -1; rainbowWas = false;
  slip = round.mod.slippery ? (function () { var a = Math.random() * 6.283; return { x: 0, y: 0, vx: Math.cos(a), vy: Math.sin(a) }; })() : null; orbitAng = 0;
  gameSong = spec.boss ? "boss" : (spec.story ? spec.l % 2 === 1 : Math.random() < 0.5) ? "game2" : "game"; // v2.0: two gameplay tunes alternate, bosses get their own
  hideHint(); paint = null; lastSecShown = -1; builtKey = ""; LY = null; undoStack = []; bucketArmed = false; wells = []; for (var w = 0; w < spec.wells; w++) wells.push(spec.sous ? sousPick(round.owned, makeRng((seed ^ 0x5bd1e995) >>> 0)) : 0); brushWell = null; lastWell = 0; drag = null; peekUsed = false; peekUntil = -1; hiddenShown = false; spinAng = 0; fogPts = [];
  if (brush === undefined || paletteIds().indexOf(brush) < 0) brush = paletteIds()[0];
  wrapEl.style.transform = "";
  show("game");
  $("skip").classList.toggle("off", !CONFIG.skipEnabled);
  $("fly").style.display = "none"; $("flash").classList.remove("go");
  layout(); setupTools(); updateOrderUI(false); updateTimer(); updateHud();
  $("quitDlg").style.display = "none";
  beginCountdown(true);
}
function beginCountdown(first) {
  var my = ++cdToken, ban = $("banner");
  function count() {
    ban.style.display = "none";
    if (my !== cdToken) return;
    if (!CONFIG.countdown) { $("cd").style.display = "none"; go(); return; }
    phase = "countdown"; AudioSys.music(null);
    var cd = $("cd"), n = 3; cd.style.display = "flex";
    (function stepCd() {
      if (my !== cdToken) return;
      if (n > 0) { cd.textContent = n; AudioSys.sfx("beep"); n--; setTimeout(stepCd, 600); }
      else { cd.style.display = "none"; go(); }
    })();
  }
  $("cd").style.display = "none";
  if (first && spec.mods.length) { // boss banner before the countdown
    phase = "countdown"; AudioSys.music(null); AudioSys.sfx("end");
    ban.innerHTML = "<small>ANOMALOUS QUADRANT</small>" + spec.mods.map(function (m) { return "<b>" + MOD_INFO[m][0] + "</b><span>" + MOD_INFO[m][1] + "</span>"; }).join("");
    ban.style.display = "block"; setTimeout(count, 2400);
  } else count();
}
function go() {
  phase = "play"; lastT = performance.now(); lastSecShown = -1;
  AudioSys.sfx("go"); AudioSys.sfx("chatter"); AudioSys.music(gameSong); updateTimer();
}
function endRound() {
  if (phase !== "play") return;
  hideHint();
  phase = "over"; paint = null; lastSecShown = -1; updateTimer();
  AudioSys.music(null); AudioSys.sfx("end");
  var my = ++cdToken;
  setTimeout(function () { if (my === cdToken) showResults(); }, 1000);
}
var FENCE_SVG = '<svg viewBox="0 0 20 14"><path d="M3 2v11M10 1v12M17 2v11M1 5h18M1 10h18" stroke="#d9471f" stroke-width="2.4" stroke-linecap="round"/></svg>';
function newPlanetUI(slide) { hideHint(); undoStack = []; bucketArmed = false; buildLayers(); renderPlanet(); refreshLocked(); updateOrderUI(slide); updateHud(); refreshTools(); fogPts = []; if (round.mod.fog) drawFog(performance.now()); }
function doSkip() {
  if (phase !== "play") return;
  paint = null;
  if (!roundSkip(round)) return;
  AudioSys.sfx("skip"); setTimeout(function () { AudioSys.sfx("chatter"); }, 380);
  newPlanetUI(true);
  if (round.over) endRound();
}
function handleEvents() {
  var ev = round.events.splice(0), i;
  for (i = 0; i < ev.length; i++) {
    if (ev[i] === "fickle") { updateOrderUI(false); var b = $("bubble"); b.classList.remove("flashy"); void b.offsetWidth; b.classList.add("flashy"); AudioSys.sfx("bonk"); }
    else if (ev[i] === "meteorWarn") AudioSys.sfx("tick");
    else if (ev[i] === "meteor") { paintCells(null, round.grid.cells); renderPlanet(); AudioSys.sfx("erase"); Haptic.error(); }
    else if (ev[i] === "locked") { refreshLocked(); AudioSys.sfx("tap"); }
    else if (ev[i] === "thaw") { refreshTools(); AudioSys.sfx("beep"); }
    else if (ev[i] === "pickyBlock") { flashMsg("FIX THE BORDERS"); var bb = $("bubble"); bb.classList.remove("flashy"); void bb.offsetWidth; bb.classList.add("flashy"); AudioSys.sfx("bonk"); Haptic.error(); }
    else if (ev[i] === "freeSkip") { var fl = $("flash"); setTimeout(function () { fl.innerHTML = "<small>FREE SKIP +" + CONFIG.freeSkipSec + " s</small>"; fl.classList.remove("go"); void fl.offsetWidth; fl.classList.add("go"); }, 50); }
  }
}

/* ----- input: press and hold on the planet to spray; release to stop ----- */
function wrapCentre() { var r = wrapEl.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }
function toGrid(c, X, Y) { // screen -> grid squares, undoing the boss spin
  var dx = X - c.x, dy = Y - c.y, a = spinAng * Math.PI / 180, cell = LY.S / L.dpr;
  if (a) { var co = Math.cos(a), si = Math.sin(a), t = dx * co + dy * si; dy = -dx * si + dy * co; dx = t; }
  return { x: (dx + LY.css / 2) / cell, y: (dy + LY.css / 2) / cell };
}
function toScreen(c, gx, gy) {
  var cell = LY.S / L.dpr, dx = gx * cell - LY.css / 2, dy = gy * cell - LY.css / 2, a = spinAng * Math.PI / 180;
  if (a) { var co = Math.cos(a), si = Math.sin(a), t = dx * co - dy * si; dy = dx * si + dy * co; dx = t; }
  return { x: c.x + dx, y: c.y + dy };
}
(function () {
  var mid = $("mid");
  mid.addEventListener("pointerdown", function (e) {
    if (e.target && e.target.closest && e.target.closest("button")) return;
    e.preventDefault();
    if (phase !== "play" || paint) return;
    hideHint(); // v2.1.3: touching the planet clears the empty-spot hint
    if (spec.undo) { undoStack.push(snapGrid(round)); if (undoStack.length > 6) undoStack.shift(); }
    var off = brushOff(e), tgt = moonAt(e.clientX, e.clientY - off); // v2.0: a moon under the finger gets painted instead of the planet
    if (bucketArmed && !round.bucketUsed) { // fill bucket: one tap floods the connected same-terrain area
      var mv = tgt >= 0 ? moonViews[tgt] : null, body = mv ? mv.m : null;
      var gp = mv ? toGridMoon(mv, e.clientX, e.clientY - off) : toGrid(wrapCentre(), e.clientX, e.clientY - off), gx = Math.floor(gp.x), gy = Math.floor(gp.y), G = (body || round).grid.G;
      var ch = gx >= 0 && gy >= 0 && gx < G && gy < G ? bucketFill(round, gy * G + gx, activeId(), body) : [];
      if (!ch.length) { if (spec.undo) undoStack.pop(); AudioSys.sfx("bonk"); Haptic.error(); return; }
      bucketArmed = false; AudioSys.sfx("drop"); Haptic.confirm(); afterPaint(ch, mv); refreshTools(); return;
    }
    try { mid.setPointerCapture(e.pointerId); } catch (err) { }
    paint = { id: e.pointerId, x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, c: wrapCentre(), buzz: false, body: tgt, off: off };
    Haptic.paint();
  });
  mid.addEventListener("pointermove", function (e) { if (paint && e.pointerId === paint.id) { paint.x = e.clientX; paint.y = e.clientY; if (paint.buzz) { paint.buzz = false; Haptic.paint(); } } });
  function stop(e) {
    if (!paint || e.pointerId !== paint.id) return;
    try { mid.releasePointerCapture(e.pointerId); } catch (err) { }
    paint = null; if (pendingLayout) layout();
    if (spec && spec.undo && undoStack.length && round && undoStack[undoStack.length - 1].planet === round.planetNo && countSame(undoStack[undoStack.length - 1])) undoStack.pop(); // a stroke that changed nothing
    if (round) refreshTools();
  }
  function countSame(sn) { var c = round.grid.cells; for (var i = 0; i < c.length; i++) if (c[i] !== sn.cells[i]) return false; return true; }
  mid.addEventListener("pointerup", stop); mid.addEventListener("pointercancel", stop);
  BOTS.forEach(function (b) {
    $("bot_" + b).addEventListener("pointerdown", function (e) { e.preventDefault(); e.stopPropagation(); if (phase === "play" || phase === "countdown") pressBot(b); });
  });
  function tool(id, fn) { $(id).addEventListener("pointerdown", function (e) { e.preventDefault(); e.stopPropagation(); if (phase === "play" && round) fn(); }); }
  tool("undoBtn", function () {
    var sn = undoStack.pop();
    if (!roundUndo(round, sn)) { AudioSys.sfx("bonk"); refreshTools(); return; }
    paintCells(null, round.grid.cells); renderPlanet(); moonViews.forEach(function (v) { paintMoon(v, null); composeMoon(v); }); AudioSys.sfx("skip"); refreshTools();
  });
  tool("rainbowBtn", function () {
    if (!RUN || RUN.items.rainbow !== 1 || rainbowOn()) { AudioSys.sfx("bonk"); return; }
    RUN.items.rainbow = 2; saveRun(); round.rainbowUntil = round.elapsed + CONFIG.rainbowSec; rainbowWas = true;
    AudioSys.sfx("coin"); Haptic.confirm(); flashMsg("RAINBOW!"); refreshBrushUI(); refreshTools();
  });
  tool("freezeBtn", function () { if (roundFreeze(round)) { AudioSys.sfx("coin"); Haptic.confirm(); } refreshTools(); });
  tool("bucketBtn", function () { if (round.bucketUsed) return; bucketArmed = !bucketArmed; AudioSys.sfx("tap"); refreshTools(); });
  tool("dUp", function () { setBrushPct(1); }); tool("dDn", function () { setBrushPct(-1); });
  ["circle", "square", "triangle"].forEach(function (k) { tool("sh_" + k, function () { setBrushShape(k); }); });
  $("quitBtn").addEventListener("pointerdown", function (e) { e.preventDefault(); e.stopPropagation(); AudioSys.sfx("tap"); openQuit(); });
  $("peekBtn").addEventListener("pointerdown", function (e) {
    e.preventDefault(); e.stopPropagation();
    if (phase !== "play" || peekUsed) return;
    peekUsed = true; peekUntil = round.elapsed + CONFIG.peekSec; $("peekBtn").classList.remove("own"); AudioSys.sfx("coin");
  });
})();
function brushOff(e) { return e.pointerType === "touch" ? CONFIG.brushOffsetY : 0; } // v2.1: lift the brush above a finger, but paint right under a mouse or pen
function doSpray(now) {
  var off = paint.off, id = activeId(), empty = brushWell !== null && !id, changed = [], s, c, k, px, py, steps, dist, a, b, rad;
  if (paint.body >= 0) { // painting a moon: its own grid, a brush a third of the moon's radius
    var v = moonViews[paint.body]; if (!v) { paint.lx = paint.x; paint.ly = paint.y; return; }
    a = toGridMoon(v, paint.lx, paint.ly - off); b = toGridMoon(v, paint.x, paint.y - off); rad = moonBrushRad(round, v.m);
    dist = Math.sqrt((b.x - a.x) * (b.x - a.x) + (b.y - a.y) * (b.y - a.y)); steps = Math.max(1, Math.ceil(dist / Math.max(0.5, rad * 0.4)));
    for (s = 1; s <= steps && !empty; s++) { c = paintSpray(round, a.x + (b.x - a.x) * s / steps, a.y + (b.y - a.y) * s / steps, rad, id, { body: v.m }); for (k = 0; k < c.length; k++) changed.push(c[k]); }
    paint.lx = paint.x; paint.ly = paint.y;
    if (!changed.length) return;
    paint.buzz = true; if (now - lastHiss > 90) { lastHiss = now; AudioSys.sfx(id === 0 ? "rot" : "spray", 3); }
    afterPaint(changed, v); return;
  }
  paint.c = wrapCentre(); // the planet can move (slippery boss), so find it again every frame
  a = toGrid(paint.c, paint.lx, paint.ly - off); b = toGrid(paint.c, paint.x, paint.y - off); rad = brushRad(round); var G = round.grid.G;
  dist = Math.sqrt((b.x - a.x) * (b.x - a.x) + (b.y - a.y) * (b.y - a.y)); steps = Math.max(1, Math.ceil(dist / Math.max(0.5, rad * 0.4)));
  for (s = 1; s <= steps && !empty; s++) {
    px = a.x + (b.x - a.x) * s / steps; py = a.y + (b.y - a.y) * s / steps;
    c = paintSpray(round, px, py, rad, id); for (k = 0; k < c.length; k++) changed.push(c[k]);
    if (round.mod.mirror) { c = paintSpray(round, G - px, py, rad, id); for (k = 0; k < c.length; k++) changed.push(c[k]); }
  }
  paint.lx = paint.x; paint.ly = paint.y;
  if (round.mod.fog) { var lp = fogPts[fogPts.length - 1]; if (lp && Math.abs(lp.x - b.x) + Math.abs(lp.y - b.y) < rad * 0.5) lp.t = now; else fogPts.push({ x: b.x, y: b.y, t: now }); }
  if (!changed.length) return;
  paint.buzz = true;
  if (now - lastHiss > 90) { lastHiss = now; AudioSys.sfx(id === 0 ? "rot" : "spray", 3); }
  afterPaint(changed);
}
function afterPaint(changed, v) { // redraw changed squares; ship the planet (and its moons) if everything is done
  if (v) { paintMoon(v, changed); composeMoon(v); } else paintCells(changed, round.grid.cells);
  var fin = paintFinishIfDone(round);
  if (fin) { // finished: ship it (no grade until the review) and bring in the next customer's planet
    paintCells(null, fin.cells); renderPlanet(); fin.pic = snapshot(fin.grid); fin.flat = snapshotFlat(); flyOff(fin.pic);
    fin.moonPics = moonViews.map(function (mv, k) { if (fin.moons[k]) paintMoon(mv, null, fin.moons[k].cells); composeMoon(mv); return snapMoon(mv); });
    paint = null;
    Haptic.confirm();
    if (spec.practice) { shipped(fin); AudioSys.sfx("ship"); round.over = true; round.endReason = "practice"; endRound(); return; }
    newPlanetUI(true);
    shipped(fin); AudioSys.sfx("ship");
    setTimeout(function () { AudioSys.sfx("chatter"); }, 420);
    return;
  }
  renderPlanet();
}
/* ----- v2.1.3 empty-spot hint: when the player stops painting for idleHintSec on a planet that's more than idleHintMinPct painted,
   the empty squares flash red with a sonar ping on each spot, and a banner says how many are left and how much is painted.
   Touching the planet clears it; stopping again brings it back. If the planet is covered but a picky border is broken, the banner points at the seams. ----- */
function hideHint() { hintIdle = 0; hint = null; hintSig = ""; hintBanner(); }
function hintTick(dt) {
  if (paint) { hintIdle = 0; return; }
  hintIdle += dt;
  if (!(CONFIG.idleHintSec > 0) || hintIdle < CONFIG.idleHintSec) return;
  var sig = round.planetNo + ":" + round.blank + ":" + round.moons.map(function (m) { return m.blank; }).join(","); // a meteor or an undo changes the blanks, so the hint follows
  if (hint && sig === hintSig) return;
  if (!hint && sig === hintSig) return; // already checked this exact planet state and there was nothing to show
  hintSig = sig; hint = hintState(round, CONFIG); hintBanner();
}
function hintBanner() {
  var el = $("hintBan"); if (!el) return;
  if (!hint) { el.style.display = "none"; return; }
  var n = hint.spots.length, moons = round.moons.length > 1 ? "MOONS" : "MOON", head, sub = hint.pct + "% painted - ships at " + hint.shipAt + "%", extra = "";
  if (hint.picky) { head = "BORDERS STILL TOUCHING"; extra = "Fix the red seams and it ships"; }
  else {
    head = (n > 9 ? "LOTS OF LITTLE GAPS LEFT" : n + (n === 1 ? " EMPTY SPOT LEFT" : " EMPTY SPOTS LEFT")) + (hint.onMoons === n ? " ON THE " + moons : ""); // past 9, a count is just noise
    if (hint.onMoons && hint.onMoons < n) extra = "Check the " + moons.toLowerCase() + " too";
  }
  el.innerHTML = "<b>" + head + "</b><small>" + sub + "</small>" + (extra ? "<small>" + extra + "</small>" : "");
  var low = 0, high = 0, G = round.grid.G; // sit at the top when most of the planet's empty squares are in its bottom half, so the banner never covers them
  hint.spots.forEach(function (s) { if (s.body < 0) { if (s.cy > G / 2) low += s.n; else high += s.n; } });
  el.classList.toggle("top", low > high); el.style.display = "block";
}
function drawHint() {
  if (!LY || !L) return;
  var t = performance.now() / 1000, a = Math.sin(t * 7) > 0 ? 0.8 : 0.35, d = L.dpr;
  var pings = {}; // pings go on the biggest spots only: up to 6 on the planet, 2 per moon
  hint.spots.forEach(function (s, si) {
    var g, cell; pings[s.body] = (pings[s.body] || 0) + 1;
    gctx.save();
    if (s.body < 0) { g = round.grid; cell = LY.S / d; var c = wrapCentre(); gctx.translate(c.x, c.y); gctx.rotate(spinAng * Math.PI / 180); gctx.translate(-LY.css / 2, -LY.css / 2); }
    else { var mv = moonViews[s.body]; if (!mv) { gctx.restore(); return; } var r = mv.cv.getBoundingClientRect(); g = mv.m.grid; cell = r.width / g.G; gctx.translate(r.left, r.top); }
    gctx.fillStyle = "rgba(255,59,59," + a + ")";
    for (var k = 0; k < s.cells.length; k++) { var i = s.cells[k]; gctx.fillRect((i % g.G) * cell, ((i / g.G) | 0) * cell, cell + 0.5, cell + 0.5); }
    if (pings[s.body] <= (s.body < 0 ? 6 : 2)) { // a sonar ping on each of the biggest spots
      var p = ((t + si * 0.3) % 1.6) / 1.6, rad = Math.max(1.2, Math.sqrt(s.n) * 0.7) * cell + 6;
      gctx.strokeStyle = "rgba(255,59,59," + (1 - p).toFixed(3) + ")"; gctx.lineWidth = 3; gctx.beginPath(); gctx.arc(s.cx * cell, s.cy * cell, rad + p * 22, 0, 7); gctx.stroke();
    }
    gctx.restore();
  });
}
function drawCursor() {
  var d = L ? L.dpr : 1;
  gctx.setTransform(1, 0, 0, 1, 0, 0); gctx.clearRect(0, 0, ghostEl.width, ghostEl.height);
  if (!L || (phase !== "play" && phase !== "countdown") || !LY) return;
  gctx.setTransform(d, 0, 0, d, 0, 0);
  if (drag && drag.on) { // a terrain being carried to a well
    var q = 34, over = wellAt(drag.x, drag.y) >= 0;
    gctx.save(); gctx.translate(drag.x, drag.y - 30); gctx.globalAlpha = 0.92; gctx.scale(over ? 1.15 : 1, over ? 1.15 : 1);
    rr(gctx, -q / 2, -q / 2, q, q, 7); gctx.save(); gctx.clip(); texDraw(gctx, drag.id, 0, 0, 120, 120, -q / 2, -q / 2, q, q); gctx.restore();
    gctx.lineWidth = 3; gctx.strokeStyle = over ? "#f2b33d" : "#f4e6c8"; rr(gctx, -q / 2, -q / 2, q, q, 7); gctx.stroke(); gctx.restore();
  }
  if (phase !== "play") return;
  var cell = LY.S / L.dpr, rad = brushRad(round) * cell, c;
  if (round.meteor) { // incoming!
    c = wrapCentre(); var m = round.meteor, p = toScreen(c, m.cx, m.cy);
    gctx.strokeStyle = "#ff4a2a"; gctx.lineWidth = 4; gctx.setLineDash([7, 6]); gctx.beginPath(); gctx.arc(p.x, p.y, m.rad * cell, 0, 7); gctx.stroke(); gctx.setLineDash([]);
    gctx.fillStyle = "rgba(255,74,42,.25)"; gctx.fill();
  }
  if (hint) drawHint();
  if (!paint) return;
  var x = paint.x, y = paint.y - paint.off, col = TCOL[activeId()] || "#f4e6c8";
  if (paint.body >= 0 && moonViews[paint.body]) { var mv = moonViews[paint.body], mr = moonBrushRad(round, mv.m) * mv.cv.getBoundingClientRect().width / mv.m.grid.G; gctx.strokeStyle = "rgba(5,6,15,.8)"; gctx.lineWidth = 4; gctx.beginPath(); gctx.arc(x, y, mr, 0, 7); gctx.stroke(); gctx.strokeStyle = col; gctx.lineWidth = 2; gctx.stroke(); return; }
  var a = spinAng * Math.PI / 180;
  function outline(X, Y) {
    gctx.save(); gctx.translate(X, Y); gctx.rotate(a); gctx.beginPath();
    if (round.shape === "square") gctx.rect(-rad, -rad, rad * 2, rad * 2);
    else if (round.shape === "triangle") { gctx.moveTo(0, -rad); gctx.lineTo(rad, rad); gctx.lineTo(-rad, rad); gctx.closePath(); }
    else gctx.arc(0, 0, rad, 0, 7);
    gctx.restore();
  }
  function ring(X, Y) {
    gctx.strokeStyle = "rgba(5,6,15,.8)"; gctx.lineWidth = 4; outline(X, Y); gctx.stroke();
    gctx.strokeStyle = col; gctx.lineWidth = 2; outline(X, Y); gctx.stroke();
  }
  ring(x, y);
  if (round.mod.mirror) { var g = toGrid(paint.c, x, y), q = toScreen(paint.c, round.grid.G - g.x, g.y); ring(q.x, q.y); }
}
function frame(now) {
  var dt = Math.min(0.25, Math.max(0, (now - lastT) / 1000)); lastT = now;
  if (phase === "play") {
    roundTick(round, dt);
    if (round.events.length) handleEvents();
    if (round.mod.spin) spinAng = (spinAng + CONFIG.spinDegPerSec * dt) % 360;
    if (slip && LY) { // slippery planet: it drifts and bounces off the edges of the play area
      var mid = $("mid"), bw = Math.max(0, (mid.clientWidth - LY.css) / 2 - 8), bh = Math.max(0, (mid.clientHeight - LY.css) / 2 - 14), sp = CONFIG.slipperySpeed * mid.clientWidth;
      slip.x += slip.vx * sp * dt; slip.y += slip.vy * sp * dt;
      if (slip.x > bw) { slip.x = bw; slip.vx = -Math.abs(slip.vx); } if (slip.x < -bw) { slip.x = -bw; slip.vx = Math.abs(slip.vx); }
      if (slip.y > bh) { slip.y = bh; slip.vy = -Math.abs(slip.vy); } if (slip.y < -bh) { slip.y = -bh; slip.vy = Math.abs(slip.vy); }
    }
    if (round.mod.orbit && moonViews.length) orbitAng += CONFIG.orbitDegPerSec * dt * Math.PI / 180;
    if (round.mod.spin || slip) setWrapTransform();
    if (moonViews.length && (slip || round.mod.orbit)) positionMoons();
    if (rainbowWas !== rainbowOn()) { rainbowWas = rainbowOn(); refreshBrushUI(); refreshTools(); } else if (rainbowWas) refreshTools();
    if (paint && !round.over) doSpray(now);
    if (!round.over) hintTick(dt);
    var hide = !!round.mod.hidden && round.elapsed - round.planetStart > CONFIG.hiddenShowSec;
    if (hide !== hiddenShown) { hiddenShown = hide; updateOrderUI(false); }
    if (peekUntil >= 0) { if (round.elapsed < peekUntil) showPct(); else { peekUntil = -1; if (!CONFIG.debugLivePct) $("debug").textContent = ""; } }
    if (round.mod.fog) drawFog(now);
    updateTimer(); if (round.frozen > 0) refreshTools();
    if (round.over) endRound();
  } else if (phase === "recap" && sys && $("recap").classList.contains("on")) { solarT += dt; drawSolar($("solar"), sys, solarT, solarSel); }
  drawCursor();
  requestAnimationFrame(frame);
}

/* ----- results: solar system on top, then the level summary (overall grade spins like a slot machine) and the planet-by-planet review ----- */
function andList(a) { return a.length < 2 ? a.join("") : a.slice(0, -1).join(", ") + " and " + a[a.length - 1]; }
function rvBars(rows) { // one bar per terrain: the fill is what was painted, the dark tick is the target, scaled so the biggest share nearly fills the track
  var top = 1; rows.forEach(function (r) { top = Math.max(top, r.target, r.actual); });
  return '<div class="rvbars">' + rows.map(function (r) {
    return '<div class="rvrow"><span class="rvt">' + chip(r.terrain) + tname(r.terrain) + '</span><span class="rvb"><i style="width:' + (r.actual / top * 92).toFixed(1) + "%;background:" + (PCOL[r.terrain] || TCOL[r.terrain]) + '"></i><u style="left:' + (r.target / top * 92).toFixed(1) + '%"></u></span>' +
      '<span class="rvn">' + r.target + "&rarr;" + r.actual + '</span><span class="rvd">&Delta;' + r.err + "</span></div>";
  }).join("") + "</div>";
}
function rvNote(p) { // the card's small print, as a couple of plain sentences
  var mm = p.multEff || p.order.mult, why = p.order.mult > 100 && p.moons && p.moons.length ? "tier-2 terrain and moons" : p.moons && p.moons.length ? "its moons" : "tier-2 terrain";
  var t = "Off by &Delta;" + p.S + " in total, so it paid " + mc(p.paid) + (mm > 100 ? " (" + p.basePay + " base, x" + mm / 100 + " for " + why + ")" : "") + ". Built in " + p.seconds.toFixed(1) + " seconds.";
  if (p.steady) t += " Steady Payout added " + p.steady + " more."; if (p.tip) t += " The customer tipped " + p.tip + ".";
  if (p.vip) t += " VIP customers don't pay a thing for anything below a B.";
  if (p.order.picky) t += " This was a picky customer, and you kept their borders apart.";
  if (spec.story && p.moons && p.moons.length) t += " The stars cover the planet and its moons together.";
  return t;
}
function miniPlanet(pic) {
  var c = document.createElement("canvas"); c.width = pic.width; c.height = pic.height; c.style.width = c.style.height = "84px";
  c.getContext("2d").drawImage(pic, 0, 0); return c;
}
function arcadeKey() { return (CONFIG.arcadeCount || "R") + (CONFIG.randomShapes ? "S" : "C") + (CONFIG.arcadeTier2 && t2Unlocked() ? "T" : "") + (CONFIG.arcadeDialSize ? "z" : "") + (CONFIG.arcadeDialShape ? "h" : "") +
  (CONFIG.arcadeLake ? "" : "l") + (CONFIG.arcadePlains ? "" : "p") + (CONFIG.arcadePicky && CONFIG.arcadeCount !== 3 ? "K" : "") + (CONFIG.arcadeMoons ? "M" : ""); }
var spinToken = 0;
function spinGrade(final, gi, done) { // slot-machine reels: the overall grade and the round score spin together and land at the same moment, then the grade sting
  var el = $("ogReel"), sc = $("scoreReel"), my = ++spinToken, n = 0, steps = 22, letters = GRADES;
  if (!el) return;
  var scoreFinal = sc ? +sc.getAttribute("data-final") : 0, digits = String(Math.abs(scoreFinal)).length;
  function landScore() { if (sc) { sc.textContent = scoreFinal; sc.classList.remove("spinning", "roll"); sc.classList.add("stop"); } }
  if (final === "-") { el.textContent = "-"; el.classList.add("stop"); landScore(); AudioSys.music(null); AudioSys.sfx("sting", 5); if (done) done(); return; }
  el.classList.add("spinning"); if (sc) sc.classList.add("spinning");
  (function tick() {
    if (my !== spinToken) return;
    if (n < steps) {
      el.textContent = letters[(n * 5 + 3) % letters.length]; AudioSys.sfx("reel", n);
      el.classList.remove("roll"); void el.offsetWidth; el.classList.add("roll");
      if (sc) { var lo = Math.pow(10, digits - 1), v = digits > 1 ? lo + Math.floor(Math.random() * (lo * 9)) : Math.floor(Math.random() * 10); sc.textContent = v; sc.classList.remove("roll"); void sc.offsetWidth; sc.classList.add("roll"); }
      n++; setTimeout(tick, 45 + Math.pow(n / steps, 3) * 330);
      return;
    }
    el.textContent = final; el.classList.remove("spinning", "roll"); el.classList.add("stop", "g" + gi); landScore();
    AudioSys.music(null); AudioSys.sfx("sting", gi); if (gi <= 1) Haptic.confirm(); else if (gi >= 4) Haptic.error(); else Haptic.tap();
    setTimeout(function () { if (my === spinToken && phase === "recap") AudioSys.music("recap"); }, 3200);
    if (done) done();
  })();
}
function showResults() {
  var sum = summarizeRound(round), body = $("recapBody"), html = "", res = null, lvl = "", best = false, prac = !!spec.practice;
  sys = makeSystem(round.results, makeRng(newSeed()), !!META.hq.suns); solarT = 0; solarSel = -1; stockEarned = 0;
  if (spec.story && RUN) { var sn = systemNameFor(RUN, RUN.level); if (sn) sys.name = sn; } // v2.1: the review shows the same name the map did
  var extras = [], EXN = { streak: "from your Hot Streak", overtime: "in overtime pay", lucky: "from your Lucky Coin", premium: "from Premium Paint", union: "from your union agreements" }; // v2.2: one natural sentence
  if (sum.steady) extras.push(sum.steady + " from Steady Payout"); if (sum.tips) extras.push(sum.tips + " in tips"); if (sum.loyalty) extras.push(sum.loyalty + " from your Loyalty Card");
  Object.keys(sum.extras || {}).forEach(function (k) { if (sum.extras[k]) extras.push(sum.extras[k] + " " + EXN[k]); });
  var credits = "Your jobs paid " + mc(sum.payments) + (sum.t2 ? ", and " + sum.t2 + " of that came from multipliers" : "") + ". " +
    (sum.bonus >= 0 ? "The overall grade added a bonus of " + sum.bonus : "The overall grade cost you " + Math.abs(sum.bonus)) + (extras.length ? ", and you picked up " + andList(extras) : "") + ".";
  var reel = '<div class="og">OVERALL GRADE <b id="ogReel" class="reel">?</b></div>';
  if (spec.story) {
    lvl = ssName(spec);
    res = finishLevel(RUN, sum, CONFIG);
    if (RUN.level >= LPG && !META.arcadeTier2Unlocked) { META.arcadeTier2Unlocked = true; saveMeta(); }
    if (RUN.over) { best = RUN.points > META.best; stockEarned = endRun(RUN, META, CONFIG); saveMeta(); }
    saveRun();
    html = '<div id="totals"><div class="lbl">' + lvl + '</div><div class="big"><span id="scoreReel" class="reel sreel" data-final="' + sum.points + '">?</span> / ' + res.quota + STAR + '</div>' + (sum.cushion ? '<div class="sm">incl. +' + sum.cushion + " grade cushion</div>" : "") +
      '<div id="stamp" class="stamp hide ' + (res.passed ? "pass" : "fail") + '">' + (res.shielded ? "SHIELDED PASS" : res.passed ? "TARGET MET" : "TARGET MISSED") + "</div>" + reel +
      '<div id="newBest" class="newbest hide">NEW BEST RUN!</div>' +
      '<div class="sm">You made ' + mc(sum.total) + " in this solar system. " + credits + "<br>Your wallet now holds " + mc(RUN.wallet) + ", and you have " + RUN.points + STAR + " Run Stars so far.</div></div>";
    $("recapTitle").textContent = "QUARTERLY PLANET REVIEW"; // v2.2
  } else if (prac) {
    html = '<div id="totals"><div class="lbl">PRACTICE PLANET</div>' + reel + '<div class="sm">Practice doesn’t pay. In a real round you keep painting planets until the clock hits zero.</div></div>';
    $("recapTitle").textContent = "PRACTICE REVIEW";
  } else {
    var hist = loadJSON("tpbq_hist_arc"); if (!Array.isArray(hist)) hist = [];
    var dnow = new Date();
    hist.unshift({ t: (dnow.getMonth() + 1) + "/" + dnow.getDate() + " " + dnow.getHours() + ":" + ("0" + dnow.getMinutes()).slice(-2), k: arcadeKey(), total: sum.total, grade: sum.overall, planets: sum.planets, skipped: sum.skipped });
    hist = hist.slice(0, 40); saveJSON("tpbq_hist_arc", hist);
    best = sum.planets > 0 && arcadeBest(META, arcadeKey(), sum.total); saveMeta();
    html = '<div id="totals"><div class="lbl">ROUND SCORE</div><div class="big"><span id="scoreReel" class="reel sreel" data-final="' + sum.total + '">?</span>' + MC_SVG + '</div>' + reel +
      '<div id="newBest" class="newbest hide">NEW HIGH SCORE!</div><div class="sm">' + credits + "<br>Your best with these settings: " + mc(META.bestArc[arcadeKey()]) + "</div></div>";
    $("recapTitle").textContent = "QUARTERLY PLANET REVIEW";
  }
  body.innerHTML = html;
  if (!round.results.length) {
    var none = document.createElement("div"); none.className = "pcard"; none.style.fontSize = "17px";
    none.textContent = "Not a single planet shipped, and Legal has been notified. Half-painted planets don't pay.";
    body.appendChild(none);
  }
  if (round.results.length) { var lg = document.createElement("div"); lg.className = "rvlegend"; lg.textContent = "Each bar is what you painted. The dark tick is what the customer ordered."; body.appendChild(lg); }
  round.results.forEach(function (p, i) { // v2.2: the Rate-My-Planet review card
    var el = document.createElement("div"); el.className = "pcard rv"; el.id = "pc" + i;
    var top = document.createElement("div"); top.className = "rvtop"; var pc = miniPlanet(p.pic); pc.style.width = pc.style.height = "64px"; top.appendChild(pc);
    var nm = document.createElement("div"); nm.className = "rvname";
    nm.innerHTML = "<b>" + p.order.planet + "</b><small>built for " + p.order.name + "</small>" + (spec.story ? '<div class="rvstars">' + (p.points ? new Array(p.points + 1).join("\u2605") : "no stars this time") + "</div>" : "");
    top.appendChild(nm);
    var gr = document.createElement("div"); gr.className = "rvgrade g" + p.grade; gr.textContent = p.grade; top.appendChild(gr); el.appendChild(top);
    el.insertAdjacentHTML("beforeend", rvBars(p.rows) + '<div class="rvnote">' + rvNote(p) + "</div>");
    (p.moons || []).forEach(function (m, k) { // a little sub-card for each moon
      var sc = document.createElement("div"); sc.className = "msub";
      if (p.moonPics && p.moonPics[k]) { var mcv = miniPlanet(p.moonPics[k]); mcv.style.width = mcv.style.height = "40px"; sc.appendChild(mcv); }
      var tx = document.createElement("div"); tx.className = "mt";
      tx.innerHTML = "<b>" + (p.order.moons && p.order.moons[k] && p.order.moons[k].name ? p.order.moons[k].name.toUpperCase() : "MOON " + (k + 1)) + "</b> " + m.rows.map(function (r) { return '<span style="color:' + TCOL[r.terrain] + '">' + tname(r.terrain) + "</span> " + r.target + "% &rarr; " + r.actual + "% (&Delta;" + r.err + ")"; }).join(", ") + "<br>" + (m.good ? "It got a " + m.grade + ", so it adds +0.5x to the pay." : "It got a " + m.grade + ". That's below a C, so there's no bonus for it.");
      sc.appendChild(tx); var mg = document.createElement("div"); mg.className = "mg"; mg.textContent = m.grade; sc.appendChild(mg); el.appendChild(sc);
    });
    body.appendChild(el);
  });
  var rest = document.createElement("div"), btns;
  if (spec.story) btns = !RUN.over ? '<button id="rcNext" class="pri">CONTINUE TO THE BAZAAR</button>' : '<button id="rcNext" class="pri">' + (RUN.won ? "RUN COMPLETE - BACK TO HQ" : "RUN OVER - BACK TO HQ") + "</button>";
  else if (prac) btns = '<button id="rcPrac" class="pri">ANOTHER PRACTICE</button><button id="rcMenu">MENU</button>';
  else btns = '<button id="rcReplay" class="pri">REPLAY</button><button id="rcMenu">MENU</button>';
  var hl = "";
  if (!spec.story && !prac) {
    var mine = (loadJSON("tpbq_hist_arc") || []).filter(function (h) { return h.k === arcadeKey(); }).slice(0, 10);
    hl = '<div class="hist">YOUR LAST ' + mine.length + " ROUNDS WITH THESE SETTINGS<br>" + mine.map(function (h) { return h.t + " - " + mc(h.total) + " - " + h.grade + " - " + h.planets + " planets, " + h.skipped + " skipped"; }).join("<br>") + "</div>";
  }
  rest.innerHTML = (prac ? "" : '<div class="stats">' + sum.planets + (sum.planets === 1 ? " planet" : " planets") + " shipped, " + sum.skipped + " skipped." + (sum.planets ? " About " + sum.avgSeconds.toFixed(1) + " s a planet." : "") + "</div>") +
    '<div class="rbtns">' + btns + '</div><div class="rbtns"><button id="rcMute" class="small"></button></div>' + hl;
  body.appendChild(rest);
  if ($("rcNext")) $("rcNext").onclick = function () { spinToken++; AudioSys.sfx("tap"); if (RUN.over) afterRun(); else pageStore(true); };
  if ($("rcReplay")) $("rcReplay").onclick = function () { spinToken++; AudioSys.sfx("tap"); beginLevel(); };
  if ($("rcPrac")) $("rcPrac").onclick = function () { spinToken++; AudioSys.sfx("tap"); mode = "practice"; beginLevel(); };
  if ($("rcMenu")) $("rcMenu").onclick = function () { spinToken++; AudioSys.sfx("tap"); toStart(); };
  $("rcMute").onclick = function () { AudioSys.toggleMute(); muteLabels(); };
  muteLabels();
  phase = "recap"; show("recap"); body.scrollTop = 0;
  AudioSys.music("recap");
  setTimeout(function () {
    spinGrade(sum.planets ? sum.overall : "-", sum.planets ? sum.overallGi : 5, function () {
      if ($("stamp")) $("stamp").classList.remove("hide");
      if (best && $("newBest")) { $("newBest").classList.remove("hide"); setTimeout(function () { AudioSys.sfx("fanfare"); }, 900); }
    });
  }, 700);
}
$("solar").addEventListener("pointerdown", function (e) { // tap a planet -> its card
  if (!sys) return;
  var r = $("solar").getBoundingClientRect(), i = solarHit(sys, e.clientX - r.left, e.clientY - r.top);
  if (i < 0) return;
  solarSel = i; AudioSys.sfx("tap");
  var cards = document.querySelectorAll("#recapBody .pcard"), k;
  for (k = 0; k < cards.length; k++) cards[k].classList.remove("hl");
  var el = $("pc" + i); if (el) { el.classList.add("hl"); el.scrollIntoView({ block: "center", behavior: "smooth" }); }
});

/* ----- pages: slideshows (tutorial, galaxy intros, explainers), run map, store, HQ, arcade options, run end ----- */
function page(title, html, back, song) {
  $("pageTitle").textContent = title; $("pageBody").innerHTML = html;
  $("pageBack").style.display = back === false ? "none" : ""; $("pageBack").onclick = function () { AudioSys.sfx("tap"); toStart(); };
  phase = "idle"; show("page"); $("pageBody").scrollTop = 0; AudioSys.init(); AudioSys.music(song || "title");
}
// slides: [{ h, html, draw(el) }]. Always shown; a SKIP button appears once this sequence has been seen before.
function slideshow(title, slides, seenKey, done, finish) {
  var i = 0, seen = !!META.seen[seenKey];
  function end(how) { META.seen[seenKey] = true; saveMeta(); done(how); }
  function render() {
    var s = slides[i], last = i === slides.length - 1;
    var dots = slides.map(function (x, k) { return '<i class="' + (k === i ? "on" : "") + '"></i>'; }).join("");
    page(title, '<div class="dots">' + dots + '</div><div class="slcard"><h3>' + s.h + '</h3><div class="sart" id="sart"></div><div class="stext">' + s.html + "</div></div>" +
      '<div class="rbtns">' + (i > 0 ? '<button id="slBack">BACK</button>' : "") + (last && finish ? finish.map(function (f, k) { return '<button id="slF' + k + '"' + (k === 0 ? ' class="pri"' : "") + ">" + f + "</button>"; }).join("") : '<button id="slNext" class="pri">' + (last ? "START" : "NEXT") + "</button>") + "</div>" +
      (seen && !last ? '<div class="rbtns"><button id="slSkip" class="small">SKIP</button></div>' : ""), seenKey === "tutorial");
    if (s.draw) s.draw($("sart"));
    if ($("slBack")) $("slBack").onclick = function () { AudioSys.sfx("tap"); i--; render(); };
    if ($("slNext")) $("slNext").onclick = function () { AudioSys.sfx("tap"); if (last) end(0); else { i++; render(); } };
    if (finish) finish.forEach(function (f, k) { if ($("slF" + k)) $("slF" + k).onclick = function () { AudioSys.sfx("tap"); end(k); }; });
    if ($("slSkip")) $("slSkip").onclick = function () { AudioSys.sfx("tap"); end(finish ? finish.length - 1 : 0); };
  }
  render();
}
function chipRow(ids) { return '<span class="crow">' + ids.map(function (id) { return chip(id) + "<b>" + TERRAINS[id].name + "</b>"; }).join("") + "</span>"; }
function recipeLine(a, op, out) { return '<div class="rline">' + chip(a) + "<b>" + TERRAINS[a].name + "</b><em>" + op + "</em>&rarr;" + chip(out) + "<b>" + TERRAINS[out].name + "</b></div>"; }
function shapeThumbs(el, names) {
  names.forEach(function (n) {
    var g = makeGrid(26, n), c = document.createElement("canvas"), px = 26 * 2; c.width = c.height = px; c.style.width = c.style.height = "44px"; c.className = "sthumb";
    var x = c.getContext("2d"); x.fillStyle = "#f4e6c8";
    for (var i = 0; i < g.cells.length; i++) if (g.inside[i]) x.fillRect((i % 26) * 2, ((i / 26) | 0) * 2, 2, 2);
    el.appendChild(c);
  });
}
function wellArt(el, a, b, out) { // little "A + B -> well" picture
  var c = document.createElement("canvas"), d = L.dpr, w = 230, h = 92; c.width = w * d; c.height = h * d; c.style.width = w + "px"; c.style.height = h + "px";
  var x = c.getContext("2d"); x.scale(d, d);
  function card(id, cx) { x.save(); x.translate(cx, 46); drawCard(x, id, 34, 50, 1, true); x.restore(); }
  card(a, 28); if (b !== null) card(b, 84);
  x.fillStyle = "#17383f"; x.font = "900 24px sans-serif"; x.textAlign = "center"; x.fillText(b === null ? "" : "+", 56, 54); x.fillText("→", b === null ? 84 : 132, 54);
  x.save(); x.translate(190, 46); drawWell(x, out, 40, 60); x.restore();
  el.appendChild(c);
}
function recipeCard(el, b, a, out) { // v2.1: input card -> bot badge -> result card, names underneath
  var d = L.dpr, w = 132, h = 96, c = document.createElement("canvas"); c.width = w * d; c.height = h * d; c.style.width = w + "px"; c.style.height = h + "px";
  var x = c.getContext("2d"), ink = "#17383f"; x.scale(d, d);
  function card(id, cx) { x.save(); x.translate(cx, 34); drawCard(x, id, 34, 50, 1, true); x.restore(); x.fillStyle = ink; x.font = "900 10px -apple-system,'Arial Black',sans-serif"; x.textAlign = "center"; x.fillText(TERRAINS[id].name, cx, 80); }
  card(a, 24); card(out, 108);
  x.fillStyle = ink; x.fillRect(46, 33, 36, 3); x.beginPath(); x.moveTo(86, 34.5); x.lineTo(78, 28); x.lineTo(78, 41); x.fill();
  x.fillStyle = "#102a30"; x.beginPath(); x.arc(64, 18, 11, 0, 7); x.fill(); x.strokeStyle = BOT_COL[b]; x.lineWidth = 2; x.stroke();
  var im = new Image(); im.onload = function () { x.drawImage(im, 56, 10, 16, 16); };
  im.src = "data:image/svg+xml;utf8," + encodeURIComponent(botSVG(b).replace("<svg ", '<svg xmlns="http://www.w3.org/2000/svg" fill="' + BOT_COL[b] + '" color="' + BOT_COL[b] + '" '));
  el.appendChild(c);
}
function botCardArt(el, b, ks) { // the bobbing bot, its badge and one-line job, then a recipe card per recipe
  var top = document.createElement("div"); top.className = "botrow"; el.appendChild(top); BotArt.sprite(top, b, 112);
  var badge = document.createElement("div"); badge.className = "botname";
  badge.innerHTML = '<span class="bigbot" style="color:' + BOT_COL[b] + ";border-color:" + BOT_COL[b] + '">' + botSVG(b) + "</span><b>" + BOT_NAMES[b] + "</b><small>" + COMP_INFO["bot:" + b][1] + "</small>";
  top.appendChild(badge);
  var grid = document.createElement("div"); grid.className = "recgrid"; el.appendChild(grid); ks.forEach(function (k) { recipeCard(grid, b, k, BOT_RECIPES[b][k]); });
}
function botSlide(b) { // v2.1: a how-to-play card. Only recipes you can make right now are shown.
  var rec = BOT_RECIPES[b], ks = botRecipesNow(b, RUN ? RUN.owned : null);
  if (!ks.length) ks = Object.keys(rec).map(Number).slice(0, 1);
  var ex = ks[0];
  var steps = '<ol class="steps"><li>Drag <b>' + TERRAINS[ex].name + "</b> into your <b>WELL</b>.</li><li>Tap <b>" + BOT_NAMES[b] + "</b> in the planet's corner.</li><li>Your brush jumps to the well. Paint with <b>" + TERRAINS[rec[ex]].name + "</b>.</li></ol>";
  return { h: BOT_NAMES[b].toUpperCase() + " ONLINE", html: steps + '<p class="small">' + BOT_NAMES[b] + " only changes the terrains shown above. Anything else in the well stays as it is.</p>",
    draw: function (el) { botCardArt(el, b, ks); } };
}
function shapePreviews(el, names, owned) { // v2.1: little shaded planets, painted in your own terrains, with their names
  var ids = basesOf(owned); if (!ids.length) ids = STARTER_BASES.slice();
  var gr = document.createElement("div"); gr.className = "mgrid"; el.appendChild(gr);
  names.forEach(function (shape, k) {
    var G = 26, g = makeGrid(G, shape), S = 3, c = document.createElement("canvas"); c.width = c.height = G * S; c.style.width = c.style.height = "60px"; c.style.imageRendering = "pixelated";
    var x = c.getContext("2d");
    for (var i = 0; i < g.cells.length; i++) if (g.inside[i]) {
      var cx = i % G, cy = (i / G) | 0, band = Math.floor((cx + cy * 0.7 + 3 * Math.sin((cy + k * 3) / 4)) / 7), t = TERRAINS[ids[(band + k) % ids.length]].color;
      x.fillStyle = "rgb(" + t.join(",") + ")"; x.fillRect(cx * S, cy * S, S, S);
    }
    x.drawImage(Shade.layer(g, S, CONFIG.planetShade, undefined, undefined, "review"), 0, 0);
    var w = document.createElement("div"); w.className = "mplan"; w.appendChild(c); var t2 = document.createElement("small"); t2.textContent = shape; w.appendChild(t2); gr.appendChild(w);
  });
}
function mixSlide(id) {
  var m = MIXES.filter(function (x) { return x.id === id; })[0];
  return { h: "NEW RECIPE: " + TERRAINS[m.out].name, html: recipeLine(m.a, "+ " + TERRAINS[m.b].name, m.out) +
    "<p>Drag " + TERRAINS[m.a].name + " and " + TERRAINS[m.b].name + " into your <b>WELL</b>, in either order, and they turn into " + TERRAINS[m.out].name + ". Tap the well to paint with it. Drop in something that doesn't match and it just replaces what's there. Drag ERASE in to empty the well.</p>",
    draw: function (el) { wellArt(el, m.a, m.b, m.out); } };
}
function galaxySlides(info) {
  var g = info.g, sl = [], adds = [];
  if (info.moreTerrains) adds.push("<li>Orders get bigger out here. Every customer now wants <b>" + info.terrains + " TERRAINS</b>.</li>");
  if (info.comp) adds.push("<li><b>" + COMP_INFO[info.comp][0] + "</b> - " + COMP_INFO[info.comp][1] + ".</li>");
  var mixes = info.mixes || (info.mix ? [info.mix] : []);
  mixes.forEach(function (id) { var m = MIXES.filter(function (x) { return x.id === id; })[0]; adds.push("<li><b>NEW RECIPE: " + TERRAINS[m.out].name + "</b> - mix " + TERRAINS[m.a].name.toLowerCase() + " and " + TERRAINS[m.b].name.toLowerCase() + " in your well to make it.</li>"); });
  if (info.newTerrains.length) adds.push("<li>Customers out here have started asking for " + chipRow(info.newTerrains) + "</li>");
  var firstWell = info.comp && (info.comp.indexOf("bot:") === 0 || info.comp === "recipes") && !RUN.comps.slice(0, g - 1).some(function (c) { return c.indexOf("bot:") === 0 || c === "recipes"; });
  if (firstWell) adds.push("<li>Your <b>MIXING WELL</b> just turned up next to the paints. Drag terrains into it to mix them.</li>");
  if (g > 0) adds.push("<li>Everything from the earlier galaxies is still in play.</li>");
  if (g === 0) adds = ["<li>Every customer here wants <b>" + CONFIG.galaxyTerrains[0] + " TERRAINS</b>. The planets are all round, but they come in every size.</li>", "<li>You're starting with just the basics: " + basesOf(RUN.owned).length + " terrains and an eraser. Bots, recipes and your mixing well turn up in later galaxies.</li>",
    (RUN.boostBases && RUN.boostBases.length ? "<li><b>NEW ON THE MENU:</b> " + chipRow(RUN.boostBases) + " Expect plenty of orders for it this run.</li>" : ""), "<li>This galaxy has <b>" + LPG + " SOLAR SYSTEMS</b>. The first " + (LPG - 1) + " are ordinary jobs, and the last one is an Anomalous Quadrant.</li>"];
  sl.push({ h: '<small>GALAXY ' + (g + 1) + " OF " + GALAXIES + "</small>" + info.name.toUpperCase(), html: "<ul>" + adds.join("") + "</ul>",
    draw: function (el) { var c = document.createElement("canvas"); c.className = "galart"; el.appendChild(c); drawGalaxyArt(c, info); } });
  if (info.comp && info.comp.indexOf("bot:") === 0) sl.push(botSlide(info.comp.slice(4)));
  if (info.comp && info.comp.indexOf("shapes:") === 0) sl.push({ h: COMP_INFO[info.comp][0], html: "<p>" + COMP_INFO[info.comp][1] + ". Your brush and the scoring work exactly the same way, and the percentages only ever count the planet's own squares.</p>", draw: function (el) { shapePreviews(el, SHAPE_SETS[info.comp.slice(7)], RUN && RUN.owned); } });
  if (info.comp === "picky" || info.comp === "moons") { var ex = unlockExplainer(info.comp); sl.push({ h: COMP_INFO[info.comp][0], html: ex[0].replace(/<p>It can turn up as a galaxy twist.*?<\/p>/, ""), draw: ex[1] }); }
  if (info.comp === "size") sl.push({ h: COMP_INFO.size[0], html: "<p>" + COMP_INFO.size[1] + ".</p>", draw: function (el) { shapeThumbs(el, ["circle"]); var a = el.lastChild; a.style.width = a.style.height = "28px"; shapeThumbs(el, ["circle"]); } });
  mixes.forEach(function (id) { sl.push(mixSlide(id)); });
  return sl;
}
function showGalaxy(g, then) {
  var info = RUN.galaxies[g];
  slideshow("NEW GALAXY", galaxySlides(info), "gal:" + (info.comp || "home"), function () { info.shown = true; saveRun(); AudioSys.sfx("go"); then(); });
  AudioSys.sfx("fanfare");
}
function showIntros(then) { // every galaxy entered but not yet explained gets its intro, in order, before the player can reach a level
  var p = pendingIntros(RUN);
  if (!p.length) then(); else showGalaxy(p[0], function () { showIntros(then); });
}
var STAR = '<span class="star">\u2605</span>'; // v1.9.3: Run Stars (customer review stars on REVIEW_SITE)
function lvlOf(li) { return li.g * LPG + li.l; }
function ssShort(li) { var n = RUN ? systemNameFor(RUN, lvlOf(li)) : null; return (n || (li.boss ? "Anomalous Quadrant" : "Solar system " + (li.l + 1))).toUpperCase(); } // v2.1: the system's own name
function galName(g) { var gi = RUN && RUN.galaxies ? RUN.galaxies[g] : null; return gi ? gi.name : "galaxy " + (g + 1); }
function ssName(li) { return galName(li.g).toUpperCase() + " - " + ssShort(li); }
function whereText(li) { return galName(li.g) + ", " + (li.boss ? "the Anomalous Quadrant" : systemNameFor(RUN, lvlOf(li)) || "solar system " + (li.l + 1)); }
var INV_GEAR = [["brush", "BRUSH"], ["time", "EXTRA TIME"], ["peek", "PEEK"], ["auto", "AUTO-FINISH"], ["steady", "STEADY PAYOUT"], ["skips", "FREE SKIPS"], ["boost", "MULTIPLIER BOOST"], ["dialSize", "SIZE DIAL"], ["dialShape", "SHAPE DIAL"],
  ["undo", "UNDO"], ["freeze", "TIME FREEZE"], ["bucket", "FILL BUCKET"], ["cushion", "GRADE CUSHION"], ["tip", "SPEED TIP"], ["loyalty", "LOYALTY CARD"], ["intern", "INTERN"], ["sous", "SOUS-CHEF"], ["shield", "STAR SHIELD"], ["rainbow", "RAINBOW PAINT"],
  ["streak", "HOT STREAK"], ["savings", "SAVINGS ACCOUNT"], ["options", "STOCK OPTIONS"], ["overtime", "OVERTIME PAY"], ["lucky", "LUCKY COIN"], ["premium", "PREMIUM PAINT"]];
function ownedHTML(run) { // v1.9.3: Beezo's receipt (v2.2: Zorgle became Beezo). Tap a bot or gear line for a reminder of what it does.
  var descs = {}; storeItems(CONFIG, run).forEach(function (it) { descs[it.id] = it.desc; });
  function line(icon, name, n, tip) { return '<div class="rl"' + (tip ? ' data-tip="' + tip.replace(/"/g, "&quot;") + '"' : "") + ">" + icon + '<span class="rn">' + name + '</span><span class="dots"></span>' + n + "</div>"; }
  var B = BOTS.filter(function (b) { return run.owned.bots[b]; }).map(function (b) { return line('<span class="ri" style="color:' + BOT_COL[b] + '">' + botSVG(b) + "</span>", BOT_NAMES[b], 1, COMP_INFO["bot:" + b][1] + ". Tap it during a round to use it."); });
  var M = MIXES.filter(function (m) { return run.owned.mixes[m.id]; }).map(function (m) { return line(chip(m.a) + "+" + chip(m.b) + "=" + chip(m.out), TERRAINS[m.out].name, 1, "Mix " + TERRAINS[m.a].name.toLowerCase() + " and " + TERRAINS[m.b].name.toLowerCase() + " in your well to make " + TERRAINS[m.out].name.toLowerCase() + "."); });
  var G = INV_GEAR.filter(function (p) { return run.items[p[0]]; }).map(function (p) {
    var k = p[0], v = run.items[k], n = (k === "brush" || k === "time" || k in STACKS) ? v : 1, d = descs[k] || "";
    if (k === "shield" && v === 2) return line('<span class="ri">' + storeIcon(k) + "</span>", "STAR SHIELD (USED)", 1, "You've already used it this run.");
    if (k === "rainbow" && v === 2) return line('<span class="ri">' + storeIcon(k) + "</span>", "RAINBOW PAINT (USED)", 1, "You've already used it this run.");
    return line('<span class="ri">' + storeIcon(k) + "</span>", p[1], n, d);
  });
  Object.keys(run.items.unions || {}).forEach(function (t) { if (run.items.unions[t]) G.push(line('<span class="ri">' + storeIcon("union" + t) + "</span>", TERRAINS[t].name + " UNION", 1, descs["union" + t] || "")); }); // v2.1
  function sec(t, a) { return '<div class="rs">- ' + t + " -</div>" + (a.join("") || '<div class="rl muted">(none yet)</div>'); }
  return '<div class="receipt"><div class="rh">BEEZO\'S BALLISTIC BAZAAR<br><small>CUSTOMER COPY - NO REFUNDS</small></div>' + sec("BOTS", B) + sec("RECIPES", M) + sec("GEAR", G) +
    '<div class="rf">TAP A LINE FOR DETAILS<br>RATE YOUR VISIT ON ' + REVIEW_SITE.toUpperCase() + "<br>\u2605\u2605\u2605\u2605\u2605</div></div>";
}
document.addEventListener("click", function (e) { // receipt tooltips
  var old = document.querySelector(".rtip"), rl = e.target.closest && e.target.closest(".receipt .rl[data-tip]");
  if (old) { var same = old.previousSibling === rl; old.remove(); if (same) return; }
  if (!rl) return;
  var t = document.createElement("div"); t.className = "rtip"; t.textContent = rl.getAttribute("data-tip"); rl.parentNode.insertBefore(t, rl.nextSibling);
  if (window.AudioSys) AudioSys.sfx("tap");
});
function ownedText(run) {
  var b = BOTS.filter(function (x) { return run.owned.bots[x]; }).map(function (x) { return BOT_NAMES[x]; });
  var m = MIXES.filter(function (x) { return run.owned.mixes[x.id]; }).map(function (x) { return TERRAINS[x.out].name; });
  var it = []; if (run.items.brush) it.push("BRUSH +" + run.items.brush); if (run.items.time) it.push("+" + run.items.time * CONFIG.timeStackSec + " s");
  [["peek", "PEEK"], ["auto", "AUTO-FINISH"], ["steady", "STEADY PAYOUT"], ["skips", "FREE SKIPS"], ["boost", "MULTIPLIER BOOST"], ["dialSize", "SIZE DIAL"], ["dialShape", "SHAPE DIAL"], ["undo", "UNDO"], ["freeze", "TIME FREEZE"], ["bucket", "FILL BUCKET"], ["cushion", "GRADE CUSHION"], ["tip", "SPEED TIP"], ["loyalty", "LOYALTY CARD"], ["intern", "INTERN"], ["sous", "SOUS-CHEF"]].forEach(function (p) { if (run.items[p[0]]) it.push(p[1]); });
  if (run.items.shield === 1) it.push("QUOTA SHIELD"); if (run.items.shield === 2) it.push("SHIELD (used)");
  Object.keys(STACKS).forEach(function (k) { if (run.items[k]) it.push(k.toUpperCase() + " x" + run.items[k]); }); Object.keys(run.items.unions || {}).forEach(function (t) { it.push(TERRAINS[t].name + " UNION"); }); // v2.1
  return "bots: " + (b.join(", ") || "none") + "<br>recipes: " + (m.join(", ") || "none") + "<br>items: " + (it.join(", ") || "none");
}
function modText(mods) { return mods.map(function (m) { return MOD_INFO[m][0]; }).join(" + "); }
function pageRunMap() {
  mode = "story";
  var fresh = catchUpGalaxies(RUN, CONFIG, makeRng((levelSeed() ^ 0x9e3779b9) >>> 0)); if (fresh.length) saveRun();
  if (pendingIntros(RUN).length) { showIntros(pageRunMap); return; } // resumed after a reload, a dev jump or an old save: the intro still comes first
  var h = '<div class="wal"><div><b>' + mc(RUN.wallet) + '</b>CREDITS</div><div><b>' + RUN.points + STAR + '</b>RUN STARS</div><div><b>' + quotaFor(RUN.level, CONFIG) + STAR + '</b>NEXT TARGET</div></div>';
  if (RUN.items.rainbow === 1) h += '<div class="note" style="text-align:center">You have Rainbow Paint. Tap it during a round whenever you like, but remember it only works once.</div>';
  h += '<div class="rbtns"><button id="pgGo" class="pri">START ' + ssShort(levelInfo(RUN.level)) + "</button></div>";
  h += ownedHTML(RUN);
  for (var l = 0; l < LEVELS; l++) {
    var li = levelInfo(l), mods = levelMods(RUN, l), known = l <= RUN.level + 1, gi = RUN.galaxies[li.g];
    if (li.l === 0) h += '<div class="gal"><span class="gname">' + (gi ? gi.name.toUpperCase() : "???") + '</span><small class="cnt">GALAXY ' + (li.g + 1) + " OF " + GALAXIES + " - " + CONFIG.galaxyTerrains[li.g] + " TERRAINS" + (gi && gi.comp ? " - " + COMP_INFO[gi.comp][0] : "") + "</small></div>"; // v2.1: the name big, the count small
    h += '<div class="node' + (l === RUN.level ? " cur" : l < RUN.level ? " done" : "") + (li.boss ? " boss" : "") + '"><span>' + (li.boss || gi ? ssShort(li) : "???") + (li.boss ? "" : ' <small class="cnt">' + (li.l + 1) + " OF " + (LPG - 1) + "</small>") + " - target " + quotaFor(l, CONFIG) + STAR + "</span><i>" +
      (mods.length ? (known ? modText(mods) : "??? modifier") : "") + "</i></div>";
  }
  h += seedRow() + '<div class="rbtns"><button id="pgAb" class="small">ABANDON RUN</button></div>';
  page("RUN MAP", h); bindSeedBtn("map");
  $("pgGo").onclick = function () { AudioSys.sfx("tap"); beginLevel(); };
  var armed = false;
  $("pgAb").onclick = function () {
    if (!armed) { armed = true; $("pgAb").textContent = "TAP AGAIN TO ABANDON"; return; }
    RUN.over = true; stockEarned = endRun(RUN, META, CONFIG); saveMeta(); saveRun(); afterRun();
  };
}
function toRunMap() { // after the store: a new galaxy gets its intro first
  pageRunMap(); // enters the new galaxy if needed and shows its intro first
}
var offers = [], rerolled = false, rerollN = 0;
function seedRow() { return '<div class="rbtns"><button id="pgSeed" class="small">CURRENT RUN SEED</button></div>' + (RUN && RUN.replay ? '<div class="note"><b>REPLAY RUN</b> - loaded from a seed. Its settings apply to this run only, and nothing from it (stock, high scores) is saved.</div>' : ""); }
function bindSeedBtn(where) { bind("pgSeed", function () { AudioSys.sfx("tap"); pageSeed(where); }); }
function copyText(txt, ta, done) { // clipboard API where allowed, otherwise select the text so it can be copied by hand
  function fallback() { try { ta.focus(); ta.select(); ta.setSelectionRange(0, txt.length); done(document.execCommand && document.execCommand("copy")); } catch (e) { done(false); } }
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(function () { done(true); }, fallback); else fallback();
}
function pageSeed(where) { // show this run's seed code for copying into Notes
  var code = seedCode(where), li = levelInfo(RUN.level);
  var h = '<div class="note">' + (where === "store" ? "Store" : "Run map") + " before " + whereText(li) + ". Copy this whole code into Notes. On the main menu, CONTINUE RUN FROM SEED brings you back to this exact moment.</div>" +
    '<textarea id="seedBox" class="seedbox" readonly spellcheck="false"></textarea><div class="note" id="seedInfo">' + code.length + " characters</div>" +
    '<div class="rbtns"><button id="pgCopy" class="pri">COPY</button><button id="pgSeedBack">BACK</button></div>';
  page("CURRENT RUN SEED", h, false); $("seedBox").value = code;
  $("pgCopy").onclick = function () { AudioSys.sfx("tap"); copyText(code, $("seedBox"), function (ok) { $("seedInfo").innerHTML = ok ? "<b>Copied.</b> " + code.length + " characters" : "Select all and copy by hand. " + code.length + " characters"; }); };
  $("seedBox").onfocus = function () { this.select(); };
  $("pgSeedBack").onclick = function () { AudioSys.sfx("tap"); if (where === "store") pageStore(false); else pageRunMap(); };
}
function pageSeedLoad() { // main menu: paste a code and jump into that run
  var h = '<div class="note">Paste a run seed from CURRENT RUN SEED. It loads the story run at the store or run map it was made at, with the same shelf, the same next solar system, and the tweak settings and HQ unlocks it was made with. Stock and high scores from it are not saved.</div>' +
    '<textarea id="seedIn" class="seedbox" spellcheck="false" placeholder="Paste seed here"></textarea><div class="note" id="seedMsg"></div>' +
    '<div class="rbtns"><button id="pgLoad" class="pri">LOAD RUN</button><button id="pgSeedBack">BACK</button></div>';
  page("CONTINUE FROM SEED", h); var armed = false;
  $("pgSeedBack").onclick = function () { AudioSys.sfx("tap"); toStart(); };
  $("seedIn").oninput = function () { armed = false; $("pgLoad").textContent = "LOAD RUN"; };
  $("pgLoad").onclick = function () {
    var u = seedUnpack($("seedIn").value), msg = $("seedMsg");
    if (!u.ok) { AudioSys.sfx("bonk"); msg.innerHTML = '<b style="color:#e2622b">' + u.err + "</b>"; return; }
    var run = u.data.run; run.levelSeed = typeof run.levelSeed === "number" ? run.levelSeed : 0;
    if (!validRun(run)) { AudioSys.sfx("bonk"); msg.innerHTML = '<b style="color:#e2622b">That seed is from a different version of the game and can\'t be loaded.</b>'; return; }
    if (RUN && !armed) { armed = true; AudioSys.sfx("tap"); $("pgLoad").textContent = "REPLACES YOUR RUN - TAP AGAIN"; return; }
    if (replayActive) exitReplay();
    run.replay = true; run.cfgOv = u.data.cfg || {}; run.hqOv = u.data.hq || {};
    applyReplay(run); RUN = normalizeRun(run, CONFIG); mode = "story"; saveRun(); AudioSys.sfx("coin");
    var st = u.data.st;
    if (u.data.w === "store" && st && Array.isArray(st.offers)) { offers = st.offers.slice(0, 6); rerolled = !!st.rerolled; rerollN = st.rerollN | 0; pageStore(false); } else pageRunMap();
  };
}
var QUIPS = ["Everything must go. Mostly the customers.", "Prices include tax, gravity and a modest curse.", "No refunds. No questions. Some answers.", "Buy two, get the feeling you bought two.",
  "Fresh from the cargo bay, barely scorched.", "I accept credits, compliments and small moons.", "This one fell off a freighter. Legally.", "Corporate says I have to smile. :|",
  "Today's special: yesterday's special, slightly orbited.", "Customer satisfaction is my third-highest priority.", "All sales final. All finals on sale.",
  "Warranty valid until you leave the docking ring.", "Five stars on Rate-My-Planet gets you nothing. Do it anyway.",
  "My prices are ballistic. So is the delivery, so stand back.", "Everything here was launched at me at some point. Now it can be yours.", "Welcome to Beezo's. Mind the propulsion."];
var SHOPKEEP = { tint: 6, look: { head: 2, eyes: 3, antenna: 2 } };
function refreshKeeper() { var k = document.querySelector(".keeper .ksvg"); if (k) k.innerHTML = zorgleSVG(); }
function pageStore(fresh) {
  if (fresh) { offers = storeOffers(RUN, META, CONFIG, makeRng(newSeed())); rerolled = false; rerollN = 0; RUN.levelSeed = newSeed(); saveRun(); }
  var interest = fresh ? storeVisit(RUN) : 0; if (interest) saveRun(); // v2.1 Savings Account
  var items = storeItems(CONFIG, RUN), q = QUIPS[(Math.random() * QUIPS.length) | 0];
  if (interest) q = "Your savings earned " + interest + " MC in interest. Don't spend it all here. Actually, do.";
  var h = '<div class="keeper"><div class="ksvg">' + zorgleSVG() + '</div><div class="ksay">' + q + "</div></div>" +
    '<div class="wal"><div><b>' + mc(RUN.wallet) + '</b>CREDITS</div><div><b>' + RUN.points + STAR + '</b>RUN STARS</div></div><div class="tower">';
  if (!offers.length) h += '<div class="note">Nothing left to sell you. Remarkable.</div>';
  offers.forEach(function (id, i) {
    var it = items.filter(function (x) { return x.id === id; })[0], can = itemEligible(RUN, id, CONFIG, META), have = it.stack && RUN.items[id] ? ' <span class="have">YOU HAVE ' + RUN.items[id] + (STACKS[id] < 99 ? " OF " + STACKS[id] : "") + "</span>" : "";
    h += '<div class="stall s' + (i % 4) + (can ? "" : " sold") + '"><div class="awn"></div><div class="sbody"><div class="sicon">' + storeIcon(id) + '</div><div class="it"><b>' + it.name + have + "</b><small>" + it.desc + '</small></div><button data-buy="' + i + '"' + (!can || RUN.wallet < it.price ? " disabled" : "") + ">" + (can ? mc(it.price) : "SOLD") + "</button></div></div>";
  });
  h += '</div><div class="rbtns">' + (META.hq.reroll && !rerolled ? '<button id="pgRe" class="small">FREE REROLL</button>' : "") + '<button id="pgRr" class="small"' + (canReroll(RUN, offers, rerollN, CONFIG, META) ? "" : " disabled") + ">REROLL - " + mc(rerollCost(rerollN, CONFIG)) + '</button><button id="pgGo" class="pri">CONTINUE</button></div>' + seedRow() + ownedHTML(RUN);
  page("STORE", h, false, "bazaar"); bindSeedBtn("store");
  $("pageTitle").innerHTML = '<span class="ticon tbig">' + storeIcon("bazaar") + "</span>BEEZO'S BALLISTIC BAZAAR";
  Array.prototype.forEach.call(document.querySelectorAll("[data-buy]"), function (b) {
    b.onclick = function () { if (buyItem(RUN, offers[+b.getAttribute("data-buy")], CONFIG, META)) { AudioSys.sfx("coin"); saveRun(); pageStore(false); } else AudioSys.sfx("bonk"); };
  });
  if ($("pgRe")) $("pgRe").onclick = function () { rerolled = true; offers = storeOffers(RUN, META, CONFIG, makeRng(newSeed())); AudioSys.sfx("skip"); pageStore(false); };
  if ($("pgRr")) $("pgRr").onclick = function () {
    var no = buyReroll(RUN, offers, rerollN, CONFIG, META, makeRng(newSeed()));
    if (!no) { AudioSys.sfx("bonk"); return; }
    offers = no; rerollN++; AudioSys.sfx("skip"); saveRun(); pageStore(false);
  };
  $("pgGo").onclick = function () { AudioSys.sfx("tap"); saveRun(); toRunMap(); };
}
/* ----- v2.0: after every story run (won or lost) you go back to HQ. Level-up pop-ups come first, one per level. ----- */
var lastRunInfo = null;
function afterRun() {
  var ups = RUN && !RUN.replay ? (RUN.levelUps || []) : [], li = RUN ? levelInfo(Math.min(RUN.level, LEVELS - 1)) : { g: 0, l: 0, boss: false };
  lastRunInfo = RUN ? { won: RUN.won, points: RUN.points, stock: stockEarned, replay: !!RUN.replay, li: li, where: whereText(li) } : null;
  if (replayActive) exitReplay();
  RUN = null; saveRun();
  (function next(i) { if (i < ups.length) showLevelUp(ups[i], function () { next(i + 1); }); else pageHQ(lastRunInfo); })(0);
}
function pageRunEnd() { afterRun(); } // older call sites
function stState(level) { // what the station has on it right now
  var lv = level || levelFor(META.notoriety || 0, CONFIG), u = unlocksFor(lv);
  return { level: lv, bases: u.bases, bots: u.bots, shapes: u.shapes, picky: u.picky, moons: u.moons, hq: META.hq,
    metal: META.hq.metal ? META.cos.metal : null, deck: META.hq.plat ? META.cos.plat : null };
}
var PLAT_COLS = ["#9aa0b4", "#3aa7a3", "#e2622b", "#f4e6c8", "#6a5048"], METAL_COLS = ["#828aa6", "#c98a5a", "#46beba", "#b89bd8", "#2a2a3a"];
function skyCanvas(c) { var w = c.clientWidth || 360, h = c.clientHeight || 400, x = c.getContext("2d"), r = makeRng(7); c.width = w * L.dpr; c.height = h * L.dpr; x.scale(L.dpr, L.dpr); x.fillStyle = "#f4e6c8"; for (var k = 0; k < 44; k++) star4(x, r() * w, r() * h, 0.7 + r() * 1.6); }
function stationImg(res, w) { var c = res.canvas; c.className = "stimg"; c.style.width = (w || 320) + "px"; c.style.height = ((w || 320) * Station.H / Station.W) + "px"; return c; }
function cropCanvas(res, key, w, h, scale) { // a close-up of one building, for the pop-ups
  var hit = res.hits.filter(function (x) { return x.key === key; }).slice(-1)[0], b = hit ? hit.bbox : [50, 100, 110, 160];
  var cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2, x0 = Math.round(clampv(cx - w / 2, 0, Station.W - w)), y0 = Math.round(clampv(cy - h / 2, 0, Station.H - h));
  var c = document.createElement("canvas"); c.width = w; c.height = h; c.getContext("2d").drawImage(res.canvas, x0, y0, w, h, 0, 0, w, h);
  c.className = "stimg"; c.style.width = (w * scale) + "px"; c.style.height = (h * scale) + "px"; return c;
}
function hqHeader(t) { $("pageTitle").innerHTML = '<span class="ticon">' + LOGO_SVG + "</span>" + t; }
var tipTimer = 0;
function pageHQ(after) {
  var lp = levelProgress(META.notoriety || 0, CONFIG), lv = lp.level, max = lv >= CONFIG.maxLevel, items = hqItems(CONFIG);
  var h = '<div class="stwrap" style="background:' + backdropCol() + '"><canvas class="sky" id="stSky"></canvas><div id="stHold"></div></div>';
  if (after) h += '<div class="runend"><b>' + (after.won ? "WELCOME BACK - RUN COMPLETE" : "WELCOME BACK - RUN OVER") + "</b><span>" +
    (after.replay ? "This was a replay from a seed, so nothing from it was saved." : (after.won ? "All four galaxies served. " : "You made it to galaxy " + (after.li.g + 1) + " of 4, " + (after.where || "solar system " + (after.li.l + 1)) + ". ") +
    "You earned " + after.points + " Run Stars. That's " + after.stock + " Stock to spend, and " + after.points + " more stars toward TPBQ Inc.'s reputation.") + "</span></div>";
  h += '<div class="rbtns" style="margin:10px 0 4px">' + (RUN ? '<button id="hqGo" class="pri">RESUME RUN</button>' : '<button id="hqGo" class="pri">NEW RUN</button>') + "</div>";
  h += '<div class="lvl"><span class="lv">' + (max ? "TPBQ INC. LEVEL " + lv + " - MAX" : "TPBQ INC. LEVEL " + lv) + '</span><div class="bar"><i style="width:' + (max ? 100 : Math.round(lp.into / lp.need * 100)) + '%"></i></div><span class="lv">' + (max ? "" : lp.into + "/" + lp.need + STAR) + "</span></div>";
  h += '<div class="lvlnote">' + (max ? "TPBQ Inc. is about as famous as it gets for now. There's more on the way." : "Every Run Star you earn adds to TPBQ Inc.'s reputation.<br>Reach TPBQ Inc. Level " + (lv + 1) + " to unlock " + (lv === 1 ? "<b>LAKE</b>" : "something new") + ".") + "<br>Tap any building to see what it does.</div>";
  h += '<div class="wal"><div><b>' + META.stock + "</b>STOCK</div><div><b>" + META.best + STAR + "</b>BEST RUN</div><div><b>" + META.runs + "</b>RUNS</div></div>";
  h += '<div class="dept"><span class="tagr">R&amp;D</span><span>PERMANENT UPGRADES<small>These change how you play, and each one adds something new to the station.</small></span></div>';
  items.filter(function (it) { return it.kind === "rd"; }).forEach(function (it) {
    var own = !!META.hq[it.id], need = it.req && !META.hq[it.req];
    h += '<div class="rd' + (own ? " own" : "") + '"><div class="sicon">' + storeIcon(HQ_ICON[it.id] || "shop") + '</div><div class="it"><b>' + it.name + "</b><small>" + it.desc + '</small></div><button data-hq="' + it.id + '"' + (own || need || META.stock < it.price ? " disabled" : "") + ">" + (own ? "OWNED" : it.price + " STOCK") + "</button></div>";
  });
  h += '<div class="dept"><span class="tagc">GIFT SHOP</span><span>JUST FOR LOOKS<small>None of these change your score.</small></span></div>';
  items.filter(function (it) { return it.kind === "gift"; }).forEach(function (it) {
    var own = !!META.hq[it.id], sw = SWATCH[it.swatch], ic = sw ? sw.cols.slice(0, 4).map(function (c) { return '<span class="sw" style="background:' + (c === "dotted" ? "repeating-linear-gradient(45deg,#f4e6c8 0 3px,#17383f 3px 6px)" : c) + '"></span>'; }).join("") : storeIcon(HQ_ICON[it.id] || "shop");
    h += '<div class="gift' + (own ? " own" : "") + '"><div class="gi">' + ic + '</div><div class="it"><b>' + it.name + "</b><small>" + it.desc + "</small></div>" +
      (own && sw ? '<button class="tagp" data-sw="' + it.id + '">CHANGE</button>' : '<button class="tagp" data-hq="' + it.id + '"' + (own || META.stock < it.price ? " disabled" : "") + ">" + (own ? "OWNED" : it.price + " STOCK") + "</button>") + "</div>";
  });
  h += '<div class="dept"><span class="tagr">LEVELS</span><span>TPBQ INC. LEVEL UNLOCKS<small>These come free as TPBQ Inc. levels up. You can\'t buy them.</small></span></div>';
  for (var n = 2; n <= CONFIG.maxLevel; n++) {
    var k = UNLOCKS[n - 2], st = n <= lv ? "done" : n === lv + 1 ? "next" : "lock";
    h += '<div class="unl ' + st + '"><span class="ln">' + n + "</span><span>" + (st === "lock" ? "???" : UNLOCK_INFO[k][0]) + "</span><i>" + (st === "done" ? "unlocked" : st === "next" ? "next up, " + (lp.need - lp.into) + " stars to go" : "TPBQ Inc. Level " + n) + "</i></div>";
  }
  h += '<div class="rbtns" style="margin-top:16px"><button id="hqMenu" class="small">MENU</button></div>';
  page("HEADQUARTERS", h, true, "hq"); hqHeader("HEADQUARTERS");
  drawStation(null); skyCanvas($("stSky"));
  $("hqGo").onclick = function () { AudioSys.sfx("tap"); if (RUN) pageRunMap(); else startStory(true); };
  $("hqMenu").onclick = function () { AudioSys.sfx("tap"); toStart(); };
  Array.prototype.forEach.call(document.querySelectorAll("[data-hq]"), function (b) {
    b.onclick = function () {
      var id = b.getAttribute("data-hq"), it = items.filter(function (x) { return x.id === id; })[0];
      if (!buyHQ(META, id, CONFIG)) { AudioSys.sfx("bonk"); return; }
      saveMeta(); AudioSys.sfx("coin");
      if (it.swatch) swatchMenu(it.id, true); else showBuilt(it);
    };
  });
  Array.prototype.forEach.call(document.querySelectorAll("[data-sw]"), function (b) { b.onclick = function () { AudioSys.sfx("tap"); swatchMenu(b.getAttribute("data-sw"), false); }; });
}
var HQ_ICON = { slots4: "shop", slots5: "shop", reroll: "skips", bulk: "skips", headStart: "time", bigBrush: "brush", signing: "tip", cshield: "shield", bossBonus: "loyalty", staffIntern: "intern",
  suns: "time", hats: "intern", eotm: "loyalty", parking: "bazaar", bigSign: "shop" };
var stRes = null;
function drawStation(hl) {
  var hold = $("stHold"); if (!hold) return;
  var st = stState(); stRes = Station.render(st, hl); hold.innerHTML = "";
  var crop = Station.cropTop(st), dc = document.createElement("canvas"); dc.width = Station.W; dc.height = Station.H - crop; // trim empty sky above a short station
  dc.getContext("2d").drawImage(stRes.canvas, 0, crop, Station.W, Station.H - crop, 0, 0, Station.W, Station.H - crop);
  dc.className = "stimg"; dc.style.width = "320px"; dc.style.height = (320 * dc.height / Station.W) + "px";
  var box = document.createElement("div"); box.className = "stbox"; hold.appendChild(box); box.appendChild(dc); stRes.view = dc; stRes.crop = crop;
  hqBots(box, dc, crop, st.bots); // v2.1: unlocked bots fly around the station
  dc.onpointerdown = function (e) { // tap a building: yellow highlight for a moment and a tooltip with its name and power
    var r = dc.getBoundingClientRect(), hit = Station.hitAt(stRes, (e.clientX - r.left) * Station.W / r.width, (e.clientY - r.top) * Station.W / r.width + crop);
    var old = document.querySelector(".sttip"); if (old) old.remove(); clearTimeout(tipTimer);
    if (!hit) { drawStation(null); return; }
    AudioSys.sfx("tap"); var key = hit.key; drawStation(key);
    var inf = Station.info(key), t = document.createElement("div"), b = hit.bbox, wrap = $("stHold").parentNode, wr = wrap.getBoundingClientRect(), cr = stRes.view.getBoundingClientRect(), sx = cr.width / Station.W, cp = stRes.crop;
    t.className = "sttip"; t.innerHTML = "<b>" + inf[0] + "</b><small>" + inf[1] + "</small>"; wrap.appendChild(t);
    var bx = cr.left - wr.left + (b[0] + b[2]) / 2 * sx, by = cr.top - wr.top + (b[1] - cp) * sx, tw = t.offsetWidth, th = t.offsetHeight, left = clampv(bx - tw / 2, 6, wr.width - tw - 6), top = by - th - 12;
    if (top < 4) { top = cr.top - wr.top + (b[3] - cp) * sx + 12; t.classList.add("below"); }
    t.style.left = left + "px"; t.style.top = top + "px"; t.style.setProperty("--ax", (bx - left - 9) + "px");
    tipTimer = setTimeout(function () { t.remove(); drawStation(null); }, 2200);
  };
}
/* ----- v2.1: bots flying around HQ. Each has its own zone and loop so four of them never crowd each other:
   ChillBot laps the bottom deck (behind the station on the far side), HotBot rides a thermal up the right side,
   LowBot swings under the saucer, HighBot rides up and down the left side like a lift. They ignore taps. ----- */
var HQ_PATHS = {
  chill: { T: 14, at: function (u) { var a = u * 2 * Math.PI; return [80 + 78 * Math.cos(a), 152 + 16 * Math.sin(a), Math.sin(a) < 0]; } },
  hot: { T: 9, at: function (u) { return [136 + 9 * Math.sin(6 * Math.PI * u), 126 - 62 * Math.sin(Math.PI * u), false]; } },
  low: { T: 8, at: function (u) { var a = Math.PI * (0.15 + 0.7 * (0.5 - 0.5 * Math.cos(2 * Math.PI * u))); return [80 - 56 * Math.cos(a), 186 + 18 * Math.sin(a), false]; } },
  high: { T: 10, at: function (u) { var e = 0.5 - 0.5 * Math.cos(2 * Math.PI * u), k = Math.min(1, Math.max(0, (e - 0.08) / 0.84)); return [20, 106 - 86 * k, false]; } } // dwells a moment at the top and bottom
};
function hqBots(box, dc, crop, bots) {
  var list = BOTS.filter(function (b) { return bots && bots[b]; }); if (!list.length) return;
  var S = 2, pad = 16, w = (Station.W + 2 * pad) * S, h = (Station.H - crop + 2 * pad + 12) * S, d = L.dpr;
  function layer(z) { var c = document.createElement("canvas"); c.width = Math.round(w * d); c.height = Math.round(h * d); c.className = "hqbots"; c.style.width = w + "px"; c.style.height = h + "px"; c.style.left = -pad * S + "px"; c.style.top = -pad * S + "px"; c.style.zIndex = z; return c; }
  var back = layer(0), front = layer(2); box.insertBefore(back, dc); box.appendChild(front); dc.style.zIndex = 1;
  var bx = back.getContext("2d"), fx = front.getContext("2d"); bx.imageSmoothingEnabled = fx.imageSmoothingEnabled = false;
  (function loop() {
    if (!front.isConnected) return;
    var t = performance.now() / 1000, fr = Math.floor(t / 0.11), sz = BotArt.N * d;
    bx.clearRect(0, 0, back.width, back.height); fx.clearRect(0, 0, front.width, front.height);
    list.forEach(function (b, i) {
      var P = HQ_PATHS[b], p = P.at(((t + i * 1.7) / P.T) % 1), x = (p[0] + pad) * S * d, y = (p[1] - crop + pad) * S * d;
      (p[2] ? bx : fx).drawImage(BotArt.frame(b, fr + i * 3), Math.round(x - sz / 2), Math.round(y - sz / 2), sz, sz);
    });
    requestAnimationFrame(loop);
  })();
}
var SWATCH = {
  plat: { key: "plat", cols: PLAT_COLS, title: "PLATFORM PAINT JOB", note: "Tap a colour for the station's deck." },
  metal: { key: "metal", cols: METAL_COLS, title: "METAL PAINT JOB", note: "Tap a colour. Every building on the station changes." },
  outline: { key: "outline", cols: OUTLINES, title: "PLANET OUTLINES", note: "Pick the edge your planets are drawn with." },
  backdrop: { key: "bg", cols: BACKDROPS, title: "SPACE BACKDROPS", note: "Pick the shade of space behind everything." },
  wardrobe: { key: "wardrobe", cols: ["#3a9654", "#1e1e28", "#e2622b", "#c8ccd6", "#9a6ed2"], names: ["THE APRON", "TUXEDO", "HAWAIIAN SHIRT", "SPACESUIT", "PARTY LILAC"], title: "BEEZO'S WARDROBE", note: "Pick what Beezo wears behind the counter." }
};
function swatchMenu(id, fresh) { // a pop-up of colour swatches for a gift shop item, with a live preview
  var sw = SWATCH[id], key = sw.key, cur = id === "plat" ? PLAT_COLS.indexOf(META.cos.plat) : id === "metal" ? METAL_COLS.indexOf(META.cos.metal) : META.cos[key] | 0;
  if (cur < 0) cur = 0;
  function render() {
    var prev = id === "wardrobe" ? '<div class="ksvg" style="display:flex;justify-content:center">' + zorgleSVG() + "</div>" : '<div id="swPrev" class="swprev"></div>';
    var h = '<div class="pop2"><b>' + sw.title + "</b>" + (fresh ? '<div class="note">Bought. ' + sw.note + "</div>" : '<div class="note">' + sw.note + "</div>") + prev +
      '<div class="swrow big">' + sw.cols.map(function (c, k) { return '<button class="sw' + (k === cur ? " sel" : "") + '" data-k="' + k + '" style="background:' + (c === "dotted" ? "repeating-linear-gradient(45deg,#f4e6c8 0 4px,#17383f 4px 8px)" : c) + '" aria-label="colour ' + (k + 1) + '"></button>'; }).join("") + "</div>" +
      (sw.names ? '<div class="note" style="text-align:center">' + sw.names[cur] + "</div>" : "") + '<div class="rbtns"><button id="swDone" class="pri">DONE</button></div></div>';
    page(sw.title, h, false, "hq"); hqHeader(sw.title);
    if ($("swPrev")) {
      if (id === "plat" || id === "metal") { var res = Station.render(stState()); $("swPrev").appendChild(stationImg(res, 240)); }
      else if (id === "outline" || id === "backdrop") { var c = document.createElement("canvas"); $("swPrev").appendChild(c); c.style.background = backdropCol(); drawDemoPlanet(c, [1, 3, 2], 0.8); c.style.border = "0"; }
    }
    Array.prototype.forEach.call(document.querySelectorAll(".swrow .sw"), function (b) {
      b.onclick = function () {
        cur = +b.getAttribute("data-k"); AudioSys.sfx("tap");
        if (id === "plat") META.cos.plat = PLAT_COLS[cur]; else if (id === "metal") META.cos.metal = METAL_COLS[cur]; else META.cos[key] = cur;
        if (id === "backdrop") { L.bgOk = false; layout(); }
        saveMeta(); render();
      };
    });
    $("swDone").onclick = function () { AudioSys.sfx("tap"); pageHQ(null); };
  }
  render();
}
var BUILT_JOKES = { headStart: "The board says the tower keeps time. Mostly it keeps pigeons.", slots4: "Beezo has been asking for a second table for years.", slots5: "Beezo now has more shelf than stock.",
  reroll: "Rolled once, and it came up dice.", bulk: "Smaller dice, smaller prices.", bigBrush: "Modelled on the founder's own brush. He had big hands.", signing: "The vault came with the money already in it. Nobody asked questions.",
  cshield: "A dome, for the stars. Don't ask how that works.", bossBonus: "Polished weekly by the intern.", staffIntern: "Rent-free, which is the only reason they stay.",
  eotm: "It's always the same guy. He doesn't work here.", parking: "First come, first parked.", bigSign: "Bigger letters. The Q is still slipping.", suns: "Your review screen just got a lot sunnier.", hats: "Customers will now arrive in hats. Some of them chose this." };
function showBuilt(it) { // celebration screen for a purchase: a close-up of the new building
  var key = "hq:" + it.id, res = Station.render(stState(), key), has = res.hits.some(function (x) { return x.key === key; });
  var h = '<div class="ovl"><div class="kick">' + (has ? "NEW BUILDING" : "NEW IN THE GIFT SHOP") + '</div><div class="huge" style="font-size:' + (it.bld && it.bld.length > 12 ? 34 : 44) + 'px">' + (it.bld || it.name) + "</div>" +
    (has ? '<div class="burst"><canvas id="bc"></canvas><div id="bimg"></div></div>' : "") + '<div class="newtag">' + it.name + " IS LIVE</div>" +
    '<div class="slcard"><div class="stext"><p>' + it.desc + " " + (BUILT_JOKES[it.id] || "") + "</p></div></div>" + '<div class="rbtns"><button id="bNice" class="pri">NICE</button></div></div>';
  page(it.name, h, false, "hq"); hqHeader("HEADQUARTERS"); AudioSys.sfx("fanfare");
  if (has) { burstBg($("bc")); $("bimg").appendChild(cropCanvas(res, key, 80, 56, 3.6)); }
  $("bNice").onclick = function () { AudioSys.sfx("tap"); pageHQ(null); };
}
function burstBg(c) {
  var w = c.clientWidth || 330, hh = c.clientHeight || 230, x = c.getContext("2d"), k; c.width = w * 2; c.height = hh * 2; x.scale(2, 2);
  for (k = 0; k < 18; k++) { x.fillStyle = k % 2 ? "rgba(242,179,61,.16)" : "rgba(226,98,43,.12)"; x.beginPath(); x.moveTo(w / 2, hh / 2); x.arc(w / 2, hh / 2, w, k / 18 * 6.283, (k + 1) / 18 * 6.283); x.fill(); }
  var r = makeRng(3); x.fillStyle = "#f4e6c8"; for (k = 0; k < 30; k++) star4(x, r() * w, r() * hh, 0.7 + r() * 1.8);
}
/* ----- level-up pop-ups: the new building, the new unlock, and a one-page explainer with pictures ----- */
var UNLOCK_INFO = {
  "base:4": ["LAKE", "NEW TERRAIN UNLOCKED", "LAKE IS ON THE MENU"], "base:5": ["PLAINS", "NEW TERRAIN UNLOCKED", "PLAINS ARE ON THE MENU"],
  "bot:hot": ["HOTBOT", "NEW BOT UNLOCKED", "HOTBOT HAS CLOCKED IN"], "bot:low": ["LOWBOT", "NEW BOT UNLOCKED", "LOWBOT HAS CLOCKED IN"], "bot:high": ["HIGHBOT", "NEW BOT UNLOCKED", "HIGHBOT HAS CLOCKED IN"],
  "shapes:geometric": ["GEOMETRIC PLANETS", "NEW PLANET SHAPES", "CUSTOMERS WANT ANGLES"], "shapes:royal": ["ROYAL PLANETS", "NEW PLANET SHAPES", "CUSTOMERS WANT THE ROYAL TREATMENT"],
  "shapes:sharp": ["SHARP PLANETS", "NEW PLANET SHAPES", "CUSTOMERS WANT POINTY ONES"],
  picky: ["PICKY CUSTOMERS", "NEW KIND OF CUSTOMER", "SOME CUSTOMERS ARE PICKY"], moons: ["MOONS", "NEW KIND OF ORDER", "PLANETS CAN COME WITH MOONS"]
};
function rlineU(a, op, out) { return '<div class="rline">' + chip(a) + "<b>" + TERRAINS[a].name + "</b><em>" + op + "</em>&rarr;" + chip(out) + "<b>" + TERRAINS[out].name + "</b></div>"; }
function unlockExplainer(k) { // [html, draw(el)]
  var twist = k.indexOf("base:") !== 0, tail = twist ? "<p>It can turn up as a galaxy twist from now on, and your very next run is guaranteed to have it.</p>" : "<p>It shows up a bit more often in your next run, so you get a proper go with it.</p>";
  if (k === "base:4") return ["<p>Customers can now order <b>LAKE</b>, and it gets its own pot in your paint palette. A new silo just went up on the station to store it.</p><p>Lake also opens up some new mixes. Once a galaxy hands you the recipe, drop Lake into your well with one of these:</p>" + rlineU(4, "+ FOREST", 17) + rlineU(4, "+ DESERT", 18) + rlineU(4, "+ SEA", 22) + tail, function (el) { demoCard(el, 4); }];
  if (k === "base:5") return ["<p>Customers can now order <b>PLAINS</b>, and it gets its own pot in your paint palette. Another silo just went up on the station.</p><p>Plains mix with Hills into Prairie and with Forest into Savanna, once a galaxy hands you those recipes. ChillBot turns Plains into Tundra.</p>" + rlineU(5, "+ HILLS", 19) + rlineU(5, "+ FOREST", 20) + rlineU(5, "CHILLBOT", 9) + tail, function (el) { demoCard(el, 5); }];
  if (k.indexOf("bot:") === 0) { var b = k.slice(4), rec = BOT_RECIPES[b];
    var cu = unlocksFor(levelFor(META.notoriety || 0, CONFIG)), ks = botRecipesNow(b, { bases: cu.bases, bots: cu.bots, mixes: {} }); // v2.1: only what you can make with your unlocks
    return ["<p>" + BOT_NAMES[b] + " now works for TPBQ. When a galaxy brings it along, it sits in a corner of the planet. Drag a terrain into your <b>WELL</b>, tap the bot, and paint with whatever comes out. It also flies around the station now.</p>" + tail,
      function (el) { botCardArt(el, b, ks); }]; }
  if (k.indexOf("shapes:") === 0) { var set = k.slice(7);
    return ["<p>Customers can now ask for these shapes. The brush and the scoring work exactly the same - the percentages only count the planet's own squares.</p>" + tail, function (el) { shapePreviews(el, SHAPE_SETS[set], unlocksFor(levelFor(META.notoriety || 0, CONFIG))); }]; }
  if (k === "picky") return ["<p>Some customers have a rule: one terrain isn't allowed to touch two of the others. You'll see a little fence next to the fussy terrain and a <b>NO</b> badge next to the two it can't touch.</p><p>If they share an edge anywhere, a red dashed seam shows you where, and the planet won't ship until you fix it. Corners are fine. Picky customers only turn up on orders with four or more terrains.</p>" + tail,
    function (el) { el.innerHTML = '<div class="tbub" style="font-size:20px">' + [[3, 40], [1, 25], [2, 20], [6, 15]].map(function (r, i) { return '<div class="oline">' + chip(r[0]) + '<span class="nm">' + TERRAINS[r[0]].name + "</span>" + (i === 0 ? '<span class="pk fence">' + FENCE_SVG + "</span>" : i < 3 ? '<span class="pk no">NO' + chip(3) + "</span>" : "") + '<span class="pc">' + r[1] + "%</span></div>"; }).join("") + "</div>"; }];
  if (k === "moons") return ["<p>Some planets now come with one or two moons. Each moon has its own little order card with two terrains, and its own shape. Your brush shrinks to fit when you paint one.</p><p>The planet only ships once it and every moon are covered. Each moon graded C or better adds <b>+0.5x</b> to what the job pays, and the moons count towards the planet's stars.</p>" + tail,
    function (el) { var c = document.createElement("canvas"); el.appendChild(c); drawDemoPlanet(c, [1, 3, 2], 0.9); var m = document.createElement("canvas"); el.appendChild(m); drawDemoPlanet(m, [4, 6], 1); m.style.width = m.style.height = "34px"; }];
  return ["", null];
}
function demoCard(el, id) { var c = document.createElement("canvas"), d = L.dpr; c.width = 110 * d; c.height = 70 * d; c.style.width = "110px"; c.style.height = "70px"; var x = c.getContext("2d"); x.scale(d, d); x.translate(55, 35); drawCard(x, id, 46, 60, 1, true); el.appendChild(c); }
function showLevelUp(up, done) {
  var key = Station.keyForUnlock(up.unlock), res = Station.render(stState(up.level), key), ui = UNLOCK_INFO[up.unlock], ex = unlockExplainer(up.unlock);
  var h = '<div class="ovl"><div class="kick">TPBQ INC. JUST HIT</div><div class="huge">LEVEL ' + up.level + '</div><div class="burst"><canvas id="bc"></canvas><div id="bimg"></div></div>' +
    '<div class="newtag">' + ui[1] + '</div><div class="slcard"><h3><small>COMING TO YOUR NEXT RUN</small>' + ui[2] + '</h3><div class="sart" id="sart"></div><div class="stext">' + ex[0] + "</div></div>" +
    '<div class="rbtns"><button id="luNext" class="pri">' + "CONTINUE" + "</button></div></div>";
  page("LEVEL " + up.level, h, false, "hq"); hqHeader("LEVEL " + up.level); AudioSys.sfx("fanfare");
  burstBg($("bc")); $("bimg").appendChild(cropCanvas(res, key, 96, 64, 3));
  if (ex[1]) ex[1]($("sart"));
  $("luNext").onclick = function () { AudioSys.sfx("tap"); done(); };
}
function pageRecipes() { // reference list of every tier-2/3 recipe
  var h = "";
  BOTS.forEach(function (b) {
    var rec = BOT_RECIPES[b];
    h += '<div class="note"><b>' + BOT_NAMES[b] + "</b></div>" + Object.keys(rec).map(function (k) { return recipeLine(+k, BOT_NAMES[b], rec[k]); }).join("");
  });
  h += '<div class="note"><b>MIX - drop both into the well, in either order</b></div>' + MIXES.map(function (m) { return recipeLine(m.a, "+ " + TERRAINS[m.b].name, m.out); }).join("");
  h += '<div class="rbtns"><button id="pgRecBack" class="pri">BACK</button></div>';
  page("TERRAIN RECIPES", h);
  $("pageBack").onclick = $("pgRecBack").onclick = function () { AudioSys.sfx("tap"); pageArcade(); };
}
function pageArcade() {
  mode = "arcade";
  function row(label, key, opts, names, locked) {
    return '<div class="srow"><label>' + label + '</label><div class="choice">' + opts.map(function (o, i) {
      return '<button data-k="' + key + '" data-v="' + i + '"' + (CONFIG[key] === o ? ' class="sel"' : "") + (locked ? " disabled" : "") + ">" + names[i] + "</button>";
    }).join("") + "</div></div>";
  }
  var OPT = { arcadeCount: [3, 4, 5, 0], randomShapes: [false, true], arcadeTier2: [false, true], arcadeDialSize: [false, true], arcadeDialShape: [false, true],
    arcadeLake: [false, true], arcadePlains: [false, true], arcadePicky: [false, true], arcadeMoons: [false, true] }, un = t2Unlocked(), bst = META.bestArc[arcadeKey()];
  var h = row("Terrains per order", "arcadeCount", OPT.arcadeCount, ["3", "4", "5", "RANDOM"]) + row("Planet shapes", "randomShapes", OPT.randomShapes, ["CIRCLE", "RANDOM"]) +
    row("Tier-2 terrains" + (un ? "" : " (reach Galaxy 2)"), "arcadeTier2", OPT.arcadeTier2, ["OFF", "ON"], !un) +
    row("Lake", "arcadeLake", OPT.arcadeLake, ["OFF", "ON"]) + row("Plains", "arcadePlains", OPT.arcadePlains, ["OFF", "ON"]) +
    row("Picky customers" + (CONFIG.arcadeCount === 3 ? " (needs 4 or more terrains)" : ""), "arcadePicky", OPT.arcadePicky, ["OFF", "ON"], CONFIG.arcadeCount === 3) + row("Moons", "arcadeMoons", OPT.arcadeMoons, ["OFF", "ON"]) +
    row("Brush size dial", "arcadeDialSize", OPT.arcadeDialSize, ["OFF", "ON"]) + row("Brush shape dial", "arcadeDialShape", OPT.arcadeDialShape, ["OFF", "ON"]) +
    '<div class="wal"><div><b>' + (bst === undefined ? "-" : bst) + '</b>HIGH SCORE (THESE OPTIONS)</div></div>' +
    '<div class="note">' + (CONFIG.arcadeTier2 && un ? "Tier-2 is on, so every bot and every recipe works in your well this round." : "You get one " + CONFIG.roundSeconds + "-second round, and your score is however many credits you earn.") + "</div>" +
    '<div class="rbtns"><button id="pgGo" class="pri">PLAY</button><button id="pgRec">TERRAIN RECIPE LIST</button></div>';
  page("ARCADE", h);
  $("pgRec").onclick = function () { AudioSys.sfx("tap"); pageRecipes(); };
  Array.prototype.forEach.call(document.querySelectorAll("[data-k]"), function (b) {
    b.onclick = function () { var k = b.getAttribute("data-k"); CONFIG[k] = OPT[k][+b.getAttribute("data-v")]; saveJSON(CFG_KEY, CONFIG); AudioSys.sfx("tap"); pageArcade(); };
  });
  $("pgGo").onclick = function () { beginLevel(); };
}
function startStory(fresh) {
  mode = "story";
  if (RUN && RUN.replay && !replayActive) applyReplay(RUN);
  if (RUN && !fresh) {
    var li = levelInfo(RUN.level);
    page("STORY", '<div class="note">You have a run in progress in ' + whereText(li) + ", with " + RUN.points + STAR + " so far and " + mc(RUN.wallet) + ' in your wallet.</div><div class="rbtns"><button id="pgGo" class="pri">RESUME</button><button id="pgAb">ABANDON</button></div>');
    $("pgGo").onclick = function () { AudioSys.sfx("tap"); pageRunMap(); };
    var armed = false;
    $("pgAb").onclick = function () {
      if (!armed) { armed = true; $("pgAb").textContent = "TAP AGAIN"; return; }
      RUN.over = true; stockEarned = endRun(RUN, META, CONFIG); saveMeta(); saveRun(); afterRun();
    };
    return;
  }
  RUN = newRun(META, CONFIG, makeRng(newSeed())); enterGalaxy(RUN, 0, CONFIG, makeRng(newSeed())); saveRun();
  showGalaxy(0, pageRunMap);
}
/* ----- v2.2 How to Play: seven slides told as a TPBQ Inc. new-hire handbook, then an optional untimed practice planet ----- */
function tutorial() {
  var gm = CONFIG.gradeMaxSum, pb = CONFIG.pointsByGrade;
  var demo = { tint: 3, look: { head: 0, eyes: 2, antenna: 1 }, slots: [{ terrain: 1, pct: 50 }, { terrain: 3, pct: 30 }, { terrain: 2, pct: 20 }] };
  var slides = [
    { h: "1 - WELCOME ABOARD", html: "<p>Here's the thing about the universe: there aren't nearly enough nice planets to go around, and there are an awful lot of very rich aliens who'd love one of their own.</p>" +
      "<p>That's where TPBQ Inc. comes in. Tiny Planets, Built Quick. We build whole habitable worlds while the customer waits, and you're our newest builder.</p>" +
      "<p>Just remember the \"quick\" part. These customers have places to be, and if you keep them waiting too long, they'll take their Megacredits somewhere else.</p>",
      draw: function (el) { var c = document.createElement("canvas"); c.className = "galart"; el.appendChild(c); drawGalaxyArt(c, { g: 0, comp: "home" }); } },
    { h: "2 - THE ORDER", html: "<p>Every customer who steps up to your counter knows exactly what they want, right down to the percent. This one is after half forest, a good stretch of sea, and a bit of desert to lie around on.</p>" +
      "<p>The number floating over their head is what they'll pay in <b>Megacredits</b> " + MC_SVG + ", or MC for short. You'll spend those at Beezo's Ballistic Bazaar between jobs.</p>" +
      "<p>Keep an eye on whoever's next in line, too. Customers tend to dress like the planet they're about to order.</p>",
      draw: function (el) { el.innerHTML = '<div class="tdemo"><div class="ksvg">' + alienSVG(demo, "t") + '</div><div class="tbub"><div class="tpay">' + mc(8) + '</div>' + demo.slots.map(function (s) { return '<div class="oline">' + chip(s.terrain) + '<span class="nm">' + TERRAINS[s.terrain].name + '</span><span class="pc">' + s.pct + "%</span></div>"; }).join("") + "</div></div>"; } },
    { h: "3 - PAINT", html: "<p>Pick a terrain from the tray at the bottom, then hold your finger on the planet to spray it on. If you don't like how something looks, just paint right over it.</p>" +
      "<p>Once the planet is " + CONFIG.paintFinishPct + "% covered, it ships off to its new owner and the next customer steps up. If you stop for a moment and there are still gaps, the empty squares will flash red so you can find them.</p>" +
      "<p>And if an order looks like more trouble than it's worth, you can always hit <b>SKIP</b>.</p>",
      draw: function (el) { var c = document.createElement("canvas"); el.appendChild(c); drawDemoPlanet(c, [1, 3, 2], 0.7); } },
    { h: "4 - WELLS AND FANCY TERRAIN", html: "<p>The good stuff, like beaches and jungles, doesn't come out of a can. Out in the wider galaxy you'll pick up bots and recipes, and a mixing <b>WELL</b> will show up next to your paints.</p>" +
      "<p>Drag a terrain into the well, then drop in a second one. If the two go together they'll combine, so desert and sea make beach. If they don't, the new one simply replaces the old.</p>" +
      "<p>The bots in the planet's corners change whatever is sitting in the well. Tap the well to paint with it. Customers pay a lot more for a planet with a little flair, sometimes double.</p>",
      draw: function (el) { wellArt(el, 2, 3, 21); } },
    { h: "5 - REVIEWS", html: "<p>Every customer reviews their planet on <b>" + REVIEW_SITE + "</b>, the galaxy's favourite review site. They check each terrain against what they asked for and add up how far off you were. That total is your &Delta;.</p>" +
      "<p>A &Delta; of " + gm[0] + " or less earns an S. Up to " + gm[1] + " is an A, up to " + gm[2] + " a B, up to " + gm[3] + " a C and up to " + gm[4] + " a D. Anything worse than that is an F.</p>" +
      "<p>Better grades pay more MC and come with more stars: " + pb[0] + STAR + " for an S, " + pb[1] + " for an A, " + pb[2] + " for a B, " + pb[3] + " for a C and " + pb[4] + " for a D. You'll find out how you did when the round ends.</p>",
      draw: function (el) { el.innerHTML = '<table class="ttab"><tr><td></td><td>ordered</td><td>got</td><td>&Delta;</td></tr><tr><td>FOREST</td><td>50</td><td>53</td><td>3</td></tr><tr><td>SEA</td><td>30</td><td>28</td><td>2</td></tr><tr><td>DESERT</td><td>20</td><td>19</td><td>1</td></tr><tr><td><b>TOTAL</b></td><td></td><td></td><td><b>&Delta;6 = A</b></td></tr></table>'; } },
    { h: "6 - THE SHAREHOLDERS", html: "<p>Your stock price runs on those stars and absolutely nothing else. Every quarter you sit the shareholders down for the <b>Quarterly Planet Review</b> and walk them through your latest solar system.</p>" +
      "<p>Each solar system is a " + CONFIG.roundSeconds + "-second rush of customers, and each one comes with a star target. Hit it and the money keeps flowing. Miss it and the shareholders pull the contract, and your run is over.</p>" +
      "<p>A run crosses " + GALAXIES + " galaxies, each with " + LPG + " solar systems. Every new galaxy throws in a twist, and the last system in each one is an <b>Anomalous Quadrant</b>, where something always goes strange. Between systems, swing by <b>Beezo's Ballistic Bazaar</b>, where the prices (and the propulsion) are ballistic.</p>",
      draw: function (el) { el.innerHTML = '<span class="ticon tbig">' + storeIcon("bazaar") + "</span>"; } },
    { h: "7 - HEADQUARTERS", html: "<p>When a run ends, win or lose, you head back to <b>HQ</b>. Your Run Stars turn into <b>Stock</b>, which buys permanent upgrades for the station and new buildings to go with them.</p>" +
      "<p>Every star also adds to TPBQ Inc.'s reputation. As the company climbs through the TPBQ Inc. Levels, you'll unlock new terrains, bots, planet shapes and fussier customers, and your little saucer will grow into a proper intergalactic empire.</p>" +
      "<p>If you just want to paint, try <b>ARCADE</b>. It's a single round, and your score is whatever you earn. Your best scores from both modes are on the main menu.</p>",
      draw: function (el) { var st = stState(), res = Station.render(st), cp = Station.cropTop(st), c = document.createElement("canvas"); c.width = Station.W; c.height = Station.H - cp; // trim the empty sky, like HQ does
        c.getContext("2d").drawImage(res.canvas, 0, cp, Station.W, Station.H - cp, 0, 0, Station.W, Station.H - cp); c.className = "stimg"; c.style.width = "220px"; c.style.height = (220 * c.height / Station.W) + "px"; el.appendChild(c); } }
  ];
  slideshow("HOW TO PLAY", slides, "tutorial", function (k) { if (k === 0) { mode = "practice"; beginLevel(); } else toStart(); }, ["PRACTICE PLANET", "MENU"]);
}

/* ----- start screen / settings ----- */
var STYLE_NAMES = { chip: "CHIPTUNE", wave: "SYNTHWAVE", funk: "70s FUNK", a: "A CARDS", b: "B TRAY", c: "C CHIPS" };
var SETTINGS = [
  ["#", "LOOK AND SOUND"],
  ["paletteLayout", "Palette layout", ["a", "b", "c"]], ["musicStyle", "Music style", MUSIC_STYLES], ["musicVolume", "Music volume 0-100"], ["sfxVolume", "SFX volume 0-100"],
  ["haptics", "Haptics (iPhone needs iOS 18+ and System Haptics on)"], ["hapticPaintMs", "  ms between paint ticks (lower = buzzier)"],
  ["#", "ROUND"],
  ["roundSeconds", "Round seconds"], ["GRID", "Planet grid: squares across", [25, 50, 75, 100]], ["GRID", "Planet grid: custom (8-200)"],
  ["canvasDiameterPct", "Max planet size % of screen width"], ["brushRadiusPct", "Brush size % of max planet"],
  ["minTargetPct", "Min target %"], ["maxTargetPct", "Max target %"], ["paintFinishPct", "Planet auto-finishes at % filled"], ["idleHintSec", "Empty-spot hint after sec without painting (0 = off)"], ["idleHintMinPct", "  only once the planet is more than % painted"], ["brushOffsetY", "Brush lands px above finger"],
  ["skipEnabled", "Skip enabled"], ["skipPenaltySec", "Skip time penalty sec"], ["debugLivePct", "Debug live % readout"], ["countdown", "3-2-1 countdown"],
  ["#", "SCORING"],
  ["gradeMaxSum", "gradeMaxSum S,A,B,C,D"], ["payPct", "payPct S..F"], ["bonusMC", "bonusMC S..F"], ["payRanges", "Pay ranges for 3 / 4 / 5 terrains (lo-hi)"],
  ["pointsByGrade", "Planet stars S..F"], ["stockPerPoints", "Run Stars per 1 Stock"],
  ["#", "STORY"],
  ["quotasG1", "Galaxy 1 star targets SS1-SS3, anomaly"], ["quotasG2", "Galaxy 2 star targets"], ["quotasG3", "Galaxy 3 star targets"], ["galaxyTerrains", "Terrains per order, galaxy 1/2/3/4"],
  ["quotasG4", "Galaxy 4 quotas"], ["sizeVarRange", "Planet size % range (min, max)"],
  ["#", "TIER 2 / 3"],
  ["tier2SlotChance", "Chance a slot is tier 2/3 (0-1)"], ["tier2MultPct", "Pay % for 0,1,2,3,4+ tier-2 slots (tier 3 = 2)"], ["featuredWeight", "New-galaxy terrains: x likelier"],
  ["arcadeTier2Unlocked", "Arcade tier-2 unlocked"],
  ["#", "STORE"],
  ["storeSlots", "Store slots"], ["priceBrush", "Price: brush +15%"], ["priceTime", "Price: +10 seconds"],
  ["pricePeek", "Price: peek"], ["priceAuto", "Price: auto-finish"], ["priceSteady", "Price: steady payout"], ["rerollBase", "Store reroll: first cost"], ["rerollStep", "Store reroll: +cost each time"],
  ["priceSkips", "Price: free skips"], ["priceBoost", "Price: multiplier boost"], ["priceShield", "Price: quota shield"],
  ["priceDialSize", "Price: brush size dial"], ["priceDialShape", "Price: brush shape dial"], ["priceUndo", "Price: undo"], ["priceFreeze", "Price: time freeze"],
  ["priceBucket", "Price: fill bucket"], ["priceCushion", "Price: grade cushion"], ["priceTip", "Price: speed tip"], ["priceLoyalty", "Price: loyalty card"], ["priceIntern", "Price: intern"], ["priceSous", "Price: sous-chef"], ["loyaltyEvery", "Loyalty card: every Nth planet"], ["internPct", "Intern: % pre-painted"],
  ["dialMinPct", "Size dial min %"], ["dialMaxPct", "Size dial max %"], ["dialStepPct", "Size dial step %"], ["undoCount", "Undos per level"], ["freezeSec", "Freeze seconds"],
  ["tipSec", "Speed tip: under sec"], ["tipCredits", "Speed tip credits"],
  ["freeSkipCount", "Free skips per level"], ["freeSkipSec", "Seconds per free skip"], ["shieldMargin", "Quota shield covers a miss of up to"],
  ["maxBrushStacks", "Max brush stacks"], ["maxTimeStacks", "Max time stacks"],
  ["brushStackMul", "Brush multiplier per stack"], ["timeStackSec", "Seconds per time stack"], ["peekSec", "Peek seconds"], ["autoFinishPct", "Auto-finish threshold %"],
  ["#", "TPBQ INC. LEVELS"],
  ["levelBase", "Stars to reach level 2"], ["levelStep", "Extra stars for each level after that"], ["maxLevel", "Highest TPBQ Inc. Level"],
  ["#", "PICKY CUSTOMERS AND MOONS"],
  ["pickyChance", "Share of orders that are picky in a picky galaxy (0-1)"], ["moonChance", "Share of planets with moons in a moon galaxy (0-1)"], ["twoMoonChance", "Share of those with two moons (0-1)"],
  ["moonSizeRange", "Moon size % of the planet (min, max)"], ["moonBrushPct", "Brush on a moon, % of the moon's radius"], ["moonBonusPct", "Pay bonus per moon graded C or better (%)"],
  ["#", "HQ PRICES (STOCK)"],
  ["hqSlots", "4 store slots"], ["hqReroll", "Free store reroll"], ["hqHeadStart", "Head start time"], ["hqBigBrush", "Bigger starting brush"],
  ["hqSlots5", "5 store slots"], ["hqSigning", "Signing bonus"], ["hqCShield", "Company shield"], ["hqBulk", "Bulk rerolls"], ["hqBossBonus", "Boss bonus"], ["hqStaffIntern", "Staff intern"],
  ["signingMC", "Signing bonus MC"], ["bulkRerollOff", "Bulk rerolls: MC off"], ["bossBonusStars", "Boss bonus stars"],
  ["hqPlat", "Gift: platform paint"], ["hqMetal", "Gift: metal paint"], ["hqOutline", "Gift: planet outlines"], ["hqBackdrop", "Gift: space backdrops"], ["hqWardrobe", "Gift: Beezo's wardrobe"],
  ["hqSuns", "Gift: sun styles"], ["hqHats", "Gift: alien hats"], ["hqEotm", "Gift: employee of the month"], ["hqParking", "Gift: saucer parking"], ["hqBigSign", "Gift: bigger logo sign"],
  ["priceRainbow", "Price: rainbow paint"], ["rainbowSec", "Rainbow paint seconds"],
  ["#", "BOSS MODIFIERS"],
  ["modHidden", "Hidden order"], ["hiddenShowSec", "  % visible for sec"], ["modShrink", "Shrinking brush"], ["shrinkToPct", "  shrinks to %"],
  ["modMeteors", "Meteors"], ["meteorEverySec", "  every sec"], ["meteorWarnSec", "  warning sec"], ["meteorSizeMul", "  size x brush"],
  ["modSpin", "Spinning planet"], ["spinDegPerSec", "  degrees per sec"], ["modMirror", "Mirror brush"], ["modRush", "Rush"], ["rushSeconds", "  rush seconds"], ["modVip", "VIP"],
  ["modFickle", "Fickle client"], ["fickleShiftMin", "  shift min"], ["fickleShiftMax", "  shift max"], ["fickleOrderSec", "  assumed order length sec"],
  ["modFog", "Fog"], ["fogRadiusMul", "  visible radius x brush"], ["fogFadeSec", "  fade sec"], ["modLocked", "Locked palette"], ["lockedCount", "  terrains locked"], ["lockedEverySec", "  rotates every sec"], ["modSix", "Every terrain"],
  ["modPulse", "Pulsing brush"], ["pulseAmpPct", "  swing in brush % points"], ["pulseSec", "  seconds per pulse"], ["modSlippery", "Slippery planet"], ["slipperySpeed", "  speed (screen widths per sec)"],
  ["modOrbit", "Orbiting moons"], ["orbitDegPerSec", "  degrees per sec"]
];
var settingsFrom = "start";
function refreshStart() {
  var ab = META.bestArc[arcadeKey()];
  $("stockLine").innerHTML = "HIGH SCORES - STORY <b>" + META.best + STAR + "</b> - ARCADE <b>" + (ab === undefined ? "-" : mc(ab)) + "</b><br><small>TPBQ INC. LEVEL " + levelFor(META.notoriety || 0, CONFIG) + " - STOCK " + META.stock + "<br>The arcade score is your best with the arcade options you have set right now.</small>";
  $("storyBtn").textContent = RUN ? "RESUME STORY" : "STORY";
  $("storyBtn").style.fontSize = RUN ? "20px" : "";
  $("musicBtn").textContent = "MUSIC: " + STYLE_NAMES[CONFIG.musicStyle];
  muteLabels();
}
function cfgChanged(k) {
  sanitizeConfig(); saveJSON(CFG_KEY, CONFIG);
  if (k === "musicStyle") AudioSys.restyle(); AudioSys.applyVolumes();
}
function buildSettings() {
  var box = $("setRows"); box.innerHTML = "";
  SETTINGS.forEach(function (s) {
    var k = s[0];
    if (k === "#") { var hd = document.createElement("div"); hd.className = "sech"; hd.textContent = s[1]; box.appendChild(hd); return; }
    var row = document.createElement("div"); row.className = "srow";
    var lab = document.createElement("label"); lab.textContent = s[1];
    var wrap = document.createElement("div"), inp;
    if (s[2]) { // pick-one buttons
      wrap.className = "choice";
      s[2].forEach(function (opt) {
        var b = document.createElement("button"); b.textContent = STYLE_NAMES[opt] || opt; if (CONFIG[k] === opt) b.className = "sel";
        b.onclick = function () { CONFIG[k] = opt; cfgChanged(k); AudioSys.sfx("tap"); buildSettings(); };
        wrap.appendChild(b);
      });
    } else if (typeof CONFIG_DEFAULTS[k] === "boolean") {
      inp = document.createElement("input"); inp.type = "checkbox"; inp.checked = CONFIG[k];
      inp.onchange = function () { CONFIG[k] = inp.checked; cfgChanged(k); };
      wrap.appendChild(inp);
    } else {
      inp = document.createElement("input"); inp.type = "text"; inp.value = fmt(k); inp.autocomplete = "off";
      if (!Array.isArray(CONFIG_DEFAULTS[k])) inp.inputMode = "decimal";
      inp.onchange = function () {
        var v = parseSetting(k, inp.value);
        if (v !== undefined) { CONFIG[k] = v; cfgChanged(k); }
        if (k === "GRID") buildSettings(); else inp.value = fmt(k);
      };
      wrap.appendChild(inp);
    }
    row.appendChild(lab); row.appendChild(wrap); box.appendChild(row);
  });
  buildDev();
}
function buildDev() { // owner testing tools
  var d = $("devTools"), force = RUN && RUN.force;
  d.innerHTML = '<div class="sech">DEV TOOLS</div><div class="note" id="devMsg">' + (RUN ? "run: level " + (RUN.level + 1) + " of " + LEVELS + " - comps: " + RUN.comps.join(", ") + " - " + RUN.wallet + " credits" : "no story run in progress") + " - stock " + META.stock + "</div>" +
    '<div class="devrow"><button data-d="cred">+100 CREDITS</button><button data-d="stock">+50 STOCK</button><button data-d="own">OWN ALL BOTS + RECIPES</button><button data-d="seen">RESET SEEN EXPLAINERS</button></div>' +
    '<div class="devrow"><input id="devLvl" type="text" inputmode="decimal" value="' + (RUN ? RUN.level + 1 : 1) + '"><button data-d="jump">JUMP TO LEVEL (1-' + LEVELS + ')</button></div>' +
    '<div class="note">TPBQ Inc. Level ' + levelFor(META.notoriety || 0, CONFIG) + " - notoriety " + (META.notoriety || 0) + STAR + " (applies from the next run)</div>" +
    '<div class="devrow"><input id="devCo" type="text" inputmode="decimal" value="' + levelFor(META.notoriety || 0, CONFIG) + '"><button data-d="co">SET TPBQ INC. LEVEL (1-' + CONFIG.maxLevel + ')</button></div>' +
    '<div class="devrow"><input id="devNot" type="text" inputmode="decimal" value="' + (META.notoriety || 0) + '"><button data-d="not">SET NOTORIETY (STARS)</button></div>' +
    '<div class="note">force a boss modifier on the next level played:</div><div class="devrow">' + MODS.map(function (m) { return '<button data-f="' + m + '"' + (force === m ? ' class="pri"' : "") + ">" + MOD_INFO[m][0] + "</button>"; }).join("") + "</div>" +
    '<div class="devrow"><button data-d="rrun">RESET RUN</button><button data-d="rmeta">RESET META PROGRESS</button></div>';
  function need() { if (!RUN) { RUN = newRun(META, CONFIG, makeRng(newSeed())); enterGalaxy(RUN, 0, CONFIG, makeRng(newSeed())); } }
  var armed = false;
  Array.prototype.forEach.call(d.querySelectorAll("[data-d]"), function (b) {
    b.onclick = function () {
      var a = b.getAttribute("data-d");
      if (a === "cred") { need(); RUN.wallet += 100; }
      else if (a === "stock") { META.stock += 50; saveMeta(); }
      else if (a === "own") { need(); RUN.owned = allOwned(); }
      else if (a === "jump") { need(); RUN.level = Math.max(0, Math.min(LEVELS - 1, (parseInt($("devLvl").value, 10) || 1) - 1)); catchUpGalaxies(RUN, CONFIG, makeRng(newSeed())); }
      else if (a === "rrun") { RUN = null; }
      else if (a === "seen") { META.seen = {}; saveMeta(); }
      else if (a === "co") { var lv = Math.max(1, Math.min(CONFIG.maxLevel, parseInt($("devCo").value, 10) || 1)); META.notoriety = starsForLevel(lv, CONFIG); META.pendingTwists = []; META.pendingBases = []; saveMeta(); }
      else if (a === "not") { META.notoriety = Math.max(0, parseInt($("devNot").value, 10) || 0); saveMeta(); }
      else if (a === "rmeta") { if (!armed) { armed = true; b.textContent = "TAP AGAIN TO WIPE STOCK + UNLOCKS"; return; } META = newMeta(); saveMeta(); }
      saveRun(); AudioSys.sfx("coin"); buildDev();
    };
  });
  Array.prototype.forEach.call(d.querySelectorAll("[data-f]"), function (b) {
    b.onclick = function () { need(); var m = b.getAttribute("data-f"); RUN.force = RUN.force === m ? null : m; saveRun(); AudioSys.sfx("tap"); buildDev(); };
  });
}
function relayoutAll() { // after settings are reset: rebuild textures, palette and backdrop
  texKey = ""; builtKey = ""; LY = null; if (L) L.bgOk = false;
  layout();
}
function show(id) {
  ["start", "game", "recap", "page", "settings"].forEach(function (s) { $(s).classList.toggle("on", s === id); });
}
function fitOrder() {
  var el = $("orderText"), b = $("bubble"), W = b.clientWidth - 22, H = b.clientHeight - 14, n = round.queue[0].slots.length;
  var size = Math.min(68, Math.floor(H / n / 1.18));
  el.style.fontSize = size + "px";
  while (size > 12 && (el.scrollWidth > W || el.offsetHeight > H)) { size--; el.style.fontSize = size + "px"; }
}
function updateOrderUI(slide) {
  var a = round.queue[0], n = round.queue[1];
  $("svgActive").innerHTML = alienSVG(a, "a"); $("svgNext").innerHTML = alienSVG(n, "n");
  var sp = a.name.indexOf(" "), esc = function (t) { return t.replace(/&/g, "&amp;").replace(/</g, "&lt;"); }; // v1.9: first word, then the rest on a new line, so a name is never cut off
  $("custName").innerHTML = sp < 0 ? esc(a.name) : esc(a.name.slice(0, sp)) + "<br>" + esc(a.name.slice(sp + 1));
  function pay(o) { var m = o.mult + (o.moons ? CONFIG.moonBonusPct * o.moons.length : 0); return mc(o.basePay + o.bonus) + (m > 100 ? " x" + m / 100 : ""); }
  $("payActive").innerHTML = pay(a); $("payNext").innerHTML = pay(n);
  var pk = a.picky; // v2.0 picky: a fence on the fussy terrain, a NO badge on the two it can't touch
  $("orderText").innerHTML = a.slots.map(function (s) {
    var tag = !pk ? "" : s.terrain === pk.t ? '<span class="pk fence" aria-label="picky">' + FENCE_SVG + "</span>" : pk.no.indexOf(s.terrain) >= 0 ? '<span class="pk no">NO' + chip(pk.t) + "</span>" : "";
    return '<div class="oline">' + chip(s.terrain) + '<span class="pc">' + (hiddenShown ? "??" : s.pct) + '%</span><span class="nm" style="color:' + TCOL[s.terrain] + '">' + tname(s.terrain) + "</span>" + tag + "</div>";
  }).join("");
  moonViews.forEach(moonCard); positionMoons();
  fitOrder();
  if (slide) { var el = $("aliens"); el.classList.remove("slide"); void el.offsetWidth; el.classList.add("slide"); }
}
function updateTimer() {
  var s = Math.ceil(round.timeLeft - 1e-6);
  if (s === lastSecShown) return;
  lastSecShown = s;
  var m = Math.floor(s / 60), ss = s % 60;
  $("timer").textContent = spec && spec.practice ? "--:--" : (m < 10 ? "0" : "") + m + ":" + (ss < 10 ? "0" : "") + ss;
  $("timer").classList.toggle("low", s <= 5 && phase === "play");
  if (phase === "play" && !(spec && spec.practice)) {
    if (s <= 5 && s > 0) AudioSys.sfx("tick");
    AudioSys.setTempo(s <= 10 ? 1.18 : 1);
  }
}
function flyOff(pic) { // finished planet is shipped to the client
  var f = $("fly"), pr = wrapEl.getBoundingClientRect(), mr = $("mid").getBoundingClientRect(), ar = $("svgActive").getBoundingClientRect(), D = LY.css;
  f.width = f.height = pic.width; f.style.width = f.style.height = D + "px";
  f.getContext("2d").drawImage(pic, 0, 0);
  f.style.transition = "none"; f.style.transform = "translate(" + (pr.left + pr.width / 2 - D / 2 - mr.left) + "px," + (pr.top + pr.height / 2 - D / 2 - mr.top) + "px)"; f.style.opacity = 1; f.style.display = "block";
  void f.offsetWidth;
  f.style.transition = "transform .5s cubic-bezier(.5,-0.3,.8,.4), opacity .5s ease-in";
  f.style.transform = "translate(" + (ar.left + ar.width / 2 - mr.left - D / 2) + "px," + (ar.top - mr.top - D / 2) + "px) scale(.08)";
  f.style.opacity = 0.3;
  setTimeout(function () { f.style.display = "none"; }, 530);
}
function toStart() { if (replayActive) exitReplay(); phase = "idle"; refreshStart(); show("start"); AudioSys.music("title"); }
function muteLabels() {
  var t = AudioSys.isMuted() ? "SOUND OFF" : "SOUND ON";
  $("muteBtn").textContent = t; if ($("rcMute")) $("rcMute").textContent = t;
}
function fmt(k) {
  var v = CONFIG[k];
  if (k === "payRanges") return v.map(function (r) { return r[0] + "-" + r[1]; }).join(", ");
  return Array.isArray(v) ? v.join(", ") : String(v);
}
function parseSetting(k, str) {
  var def = CONFIG_DEFAULTS[k], out;
  if (k === "payRanges") {
    out = str.split(",").map(function (p) { var m = /^\s*(-?\d+)\s*-\s*(-?\d+)\s*$/.exec(p); return m ? [+m[1], +m[2]] : null; });
    return out.length === def.length && out.every(function (r) { return r && r[0] <= r[1]; }) ? out : undefined;
  }
  if (Array.isArray(def)) {
    out = str.split(",").map(function (p) { return parseFloat(p); });
    return out.length === def.length && out.every(isFinite) ? out : undefined;
  }
  out = parseFloat(str); return isFinite(out) ? out : undefined;
}
function openSettings(from) { settingsFrom = from; buildSettings(); show("settings"); }

bind("seedBtn", function () { AudioSys.init(); AudioSys.sfx("tap"); pageSeedLoad(); });
bind("storyBtn", function () { AudioSys.init(); AudioSys.sfx("tap"); startStory(false); });
bind("arcadeBtn", function () { AudioSys.init(); AudioSys.sfx("tap"); pageArcade(); });
bind("hqBtn", function () { AudioSys.init(); AudioSys.sfx("tap"); pageHQ(null); });
bind("tutBtn", function () { AudioSys.init(); AudioSys.sfx("tap"); tutorial(); });
bind("gearBtn", function () { AudioSys.init(); AudioSys.music("title"); AudioSys.sfx("tap"); openSettings("start"); });
bind("muteBtn", function () { AudioSys.init(); AudioSys.toggleMute(); AudioSys.music("title"); muteLabels(); });
if ($("skip")) $("skip").addEventListener("pointerdown", function (e) { e.preventDefault(); e.stopPropagation(); doSkip(); });
(function () { // files-out-of-sync guard: index.html and js/ must come from the same build
  var m = document.querySelector('meta[name="tpbq-build"]'), ok = m && m.getAttribute("content") === BUILD;
  $("version").textContent = ok ? VERSION : "FILES OUT OF SYNC: re-upload index.html AND the js/ folder, then reload (" + VERSION + ")";
  if (!ok) $("version").style.cssText = "color:#ff6a4a;opacity:1;max-width:300px;line-height:1.4";
})();
bind("musicBtn", function () {
  AudioSys.init(); var i = MUSIC_STYLES.indexOf(CONFIG.musicStyle); CONFIG.musicStyle = MUSIC_STYLES[(i + 1) % MUSIC_STYLES.length]; saveJSON(CFG_KEY, CONFIG);
  refreshStart(); AudioSys.music("title"); AudioSys.restyle();
});
bind("setClose", function () {
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  AudioSys.sfx("tap"); refreshStart(); show(settingsFrom); layout();
});
bind("hapTest", function () { Haptic.tap(); setTimeout(function () { Haptic.confirm(); }, 400); });
bind("setReset", function () { CONFIG = clone(CONFIG_DEFAULTS); saveJSON(CFG_KEY, CONFIG); AudioSys.applyVolumes(); AudioSys.restyle(); relayoutAll(); buildSettings(); AudioSys.sfx("bonk"); });

/* ----- global guards ----- */
document.addEventListener("contextmenu", function (e) { e.preventDefault(); });
document.addEventListener("gesturestart", function (e) { e.preventDefault(); });
$("game").addEventListener("touchmove", function (e) { e.preventDefault(); }, { passive: false });
$("start").addEventListener("touchmove", function (e) { e.preventDefault(); }, { passive: false });
document.addEventListener("dblclick", function (e) { e.preventDefault(); });
window.addEventListener("resize", layout);
window.addEventListener("orientationchange", function () { setTimeout(layout, 250); });

$("counter").style.setProperty("--plat", "url(" + SPRITES.platform + ")"); // v1.9 clock platform 
refreshStart(); layout();
requestAnimationFrame(function (t) { lastT = t; requestAnimationFrame(frame); });
