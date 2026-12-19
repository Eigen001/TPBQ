"use strict";
/* ================= STATION (v2.0): TPBQ Inc. HQ, drawn pixel by pixel like the alien sprites (1 px ink outline, 3-tone shading).
   A flat saucer deck with long hanging spires underneath, office-block buildings, and stone tiers that stack up as the company
   levels (Minas Tirith in space). Every unlock and every HQ purchase adds a building. 160 x 204 px, shown at 2x. ================= */
var Station = (function () {
  var W = 160, H = 204, CX = 80, Y0 = 160, RX0 = 74, RY0 = 12, TIER_H = 22;
  var INKC = [26, 18, 38, 255];
  function hx(h) { h = h.replace("#", ""); return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16), 255]; }
  function mixc(c, d, t) { return [c[0] + (d[0] - c[0]) * t | 0, c[1] + (d[1] - c[1]) * t | 0, c[2] + (d[2] - c[2]) * t | 0, 255]; }
  function lt(c, t) { return mixc(c, [255, 255, 255], t === undefined ? 0.35 : t); }
  function dk(c, t) { return mixc(c, [20, 14, 40], t === undefined ? 0.35 : t); }
  var TER = { forest: hx("3a9654"), desert: hx("f2b33d"), sea: hx("2e6ebe"), hills: hx("d65430"), lake: hx("46beba"), plains: hx("cede96") };
  var CREAM = hx("f4e6c8"), ORG = hx("e2622b"), AMB = hx("f2b33d"), TEAL = hx("3aa7a3"), RED = hx("d9471f"), WIN = [255, 199, 88, 255], GLOW = [245, 150, 60, 255], WHITE = [255, 255, 255, 255];

  function Layer() { this.d = new Uint8ClampedArray(W * H * 4); }
  Layer.prototype.px = function (x, y, c) { x |= 0; y |= 0; if (x < 0 || y < 0 || x >= W || y >= H) return; var i = (y * W + x) * 4, d = this.d; d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = c[3]; };
  Layer.prototype.a = function (x, y) { return x < 0 || y < 0 || x >= W || y >= H ? 0 : this.d[(y * W + x) * 4 + 3]; };
  Layer.prototype.rect = function (x, y, w, h, c) { for (var j = y; j < y + h; j++) for (var i = x; i < x + w; i++) this.px(i, j, c); };
  Layer.prototype.box = function (x, y, w, h, c) {
    this.rect(x, y, w, h, c);
    for (var j = y; j < y + h; j++) { this.px(x, j, lt(c)); this.px(x + w - 1, j, dk(c)); if (w > 4) this.px(x + w - 2, j, dk(c, 0.18)); }
    for (var i = x; i < x + w - 1; i++) this.px(i, y, lt(c, 0.45));
  };
  Layer.prototype.ell = function (cx, cy, rx, ry, c, shade, half) {
    for (var j = Math.floor(cy - ry) - 1; j < cy + ry + 2; j++) for (var i = Math.floor(cx - rx) - 1; i < cx + rx + 2; i++) {
      var dx = (i + 0.5 - cx) / rx, dy = (j + 0.5 - cy) / ry;
      if (dx * dx + dy * dy <= 1 && (!half || (half === "top" && j + 0.5 <= cy) || (half === "bot" && j + 0.5 >= cy))) {
        var col = c; if (shade !== false) { if (dx < -0.45 && dy < 0.2) col = lt(c); else if (dx > 0.45) col = dk(c); }
        this.px(i, j, col);
      }
    }
  };
  Layer.prototype.tri = function (x0, x1, yb, yt, c) {
    var h = yb - yt;
    for (var j = 0; j <= h; j++) { var k = j / Math.max(1, h), a = Math.floor(x0 + (x1 - x0) / 2 * (1 - k)), b = Math.floor(x1 - (x1 - x0) / 2 * (1 - k)); for (var i = a; i <= b; i++) this.px(i, yt + j, i === a ? lt(c) : i === b ? dk(c) : c); }
  };
  Layer.prototype.outline = function () { // 1 px ink around everything this layer drew
    var src = new Uint8ClampedArray(this.d);
    function op(x, y) { if (x < 0 || y < 0 || x >= W || y >= H) return false; var i = (y * W + x) * 4; return src[i + 3] > 0 && !(src[i] === 26 && src[i + 1] === 18 && src[i + 2] === 38); }
    for (var y = 0; y < H; y++) for (var x = 0; x < W; x++) if (!src[(y * W + x) * 4 + 3] && (op(x + 1, y) || op(x - 1, y) || op(x, y + 1) || op(x, y - 1))) this.px(x, y, INKC);
    return this;
  };
  function windows(L, x, y, w, h, step, lit, seed) {
    var k = seed;
    for (var j = y; j < y + h; j += step) for (var i = x; i < x + w; i += 2) { k = (k * 1103515245 + 12345) & 0x7fffffff; L.px(i, j, (k >> 8) % 100 < lit * 100 ? WIN : [40, 30, 60, 255]); }
  }
  function box3(L, x, yb, w, h, c, d) {
    d = d || 3; L.rect(x, yb - h, w, h, c);
    for (var j = yb - h; j < yb; j++) L.px(x, j, lt(c, 0.25));
    for (j = 0; j < d; j++) for (var i = x + j + 1; i < x + w + j + 1; i++) L.px(i, yb - h - 1 - j, lt(c, 0.45));
    for (i = 0; i < d; i++) for (j = yb - h - i; j < yb - i; j++) L.px(x + w + i, j, dk(c, 0.3));
  }
  function office(L, x, yb, w, h, M, seed, lit) { box3(L, x, yb, w, h, M.m); windows(L, x + 2, yb - h + 2, w - 3, h - 4, 3, lit || 0.65, seed); }
  function cyl(L, x, yb, w, h, c) {
    for (var i = 0; i < w; i++) { var t = i / Math.max(1, w - 1), col = t < 0.2 ? lt(c, 0.35) : t < 0.65 ? c : t < 0.85 ? dk(c, 0.25) : dk(c, 0.45); for (var j = yb - h; j < yb; j++) L.px(x + i, j, col); }
    L.ell(x + w / 2, yb - h, w / 2, 2.6, lt(c, 0.3), false); L.ell(x + w / 2, yb, w / 2, 2, dk(c, 0.2), false, "bot");
  }
  var FONT = { T: ["111", "010", "010", "010", "010"], P: ["110", "101", "110", "100", "100"], B: ["110", "101", "110", "101", "110"], Q: ["010", "101", "101", "011", "001"] };
  function logo2x2(L, x, y, s) { // TPBQ, always stacked T P over B Q on an orange plate
    s = s || 1; L.box(x, y, 11 * s, 14 * s, ORG);
    "TPBQ".split("").forEach(function (ch, n) {
      var ox = x + 2 * s + (n % 2) * 4 * s, oy = y + 2 * s + (n >> 1) * 6 * s;
      FONT[ch].forEach(function (row, r) { for (var c = 0; c < 3; c++) if (row[c] === "1") L.rect(ox + c * s, oy + r * s, s, s, CREAM); });
    });
  }

  /* ----- buildings, anchored at their centre x and base y ----- */
  var B = {
    silo: function (x, yb, M, ter) { var L = new Layer(), w = 8; x -= 4; cyl(L, x, yb, w, 17, M.m); var c = TER[ter];
      for (var j = yb - 12; j < yb - 7; j++) for (var i = 0; i < w; i++) { var t = i / (w - 1); L.px(x + i, j, t < 0.2 ? lt(c) : t < 0.7 ? c : dk(c)); }
      L.tri(x, x + w - 1, yb - 17, yb - 22, M.d); return L; },
    office: function (x, yb, M, w, h, seed) { var L = new Layer(); office(L, x - (w >> 1), yb, w, h, M, seed); return L; },
    hq: function (x, yb, M, h) { var L = new Layer(), w = 18, x0 = x - 9;
      office(L, x0, yb, w, h, M, 21, 0.75); box3(L, x0 + 4, yb - h, 10, 8, M.l); windows(L, x0 + 6, yb - h - 6, 6, 5, 3, 1, 4);
      if (h >= 30) { box3(L, x - 3, yb - h - 8, 6, 12, M.l, 2); L.tri(x - 4, x + 3, yb - h - 20, yb - h - 30, M.d); for (var j = yb - h - 40; j < yb - h - 30; j++) L.px(x, j, M.d); L.px(x, yb - h - 41, RED); }
      else { for (j = yb - h - 22; j < yb - h - 8; j++) L.px(x + 1, j, M.d); L.px(x + 1, yb - h - 23, RED); }
      return L; },
    sign: function (x, yb, M, big) { var L = new Layer(), s = big ? 2 : 1, w = 11 * s;
      L.rect(x - 1, yb - 8, 1, 8, M.d); L.rect(x - 3 + w - 1, yb - 8, 1, 8, M.d); logo2x2(L, x - 2, yb - 8 - 14 * s + 1, s); return L; },
    igloo: function (x, yb) { var L = new Layer(), c = hx("8ec4ea"); box3(L, x - 5, yb, 10, 18, c); // v2.1 Freezer Tower (ChillBot)
      L.rect(x - 5, yb - 20, 10, 2, WHITE); for (var j = yb - 15; j < yb - 8; j += 2) L.rect(x - 3, j, 6, 1, dk(c, 0.45));
      L.rect(x - 3, yb - 6, 6, 4, hx("e6f6ff")); L.rect(x - 1, yb - 5, 2, 2, hx("5a8fc0")); L.px(x + 4, yb - 22, WHITE); L.px(x - 2, yb - 22, WHITE); return L; },
    furnace: function (x, yb) { var L = new Layer(), c = hx("e2622b"); L.ell(x, yb, 8, 9, c, true, "top"); // v2.1 Kiln (HotBot)
      for (var j = yb - 8; j < yb; j += 3) for (var i = x - 7 + (j % 2); i < x + 7; i += 4) L.px(i, j, dk(c, 0.3));
      L.ell(x, yb, 3, 5, GLOW, false, "top"); L.rect(x - 1, yb - 3, 2, 3, AMB); box3(L, x + 3, yb - 7, 3, 9, dk(c, 0.2), 1);
      L.px(x + 4, yb - 18, AMB); L.px(x + 5, yb - 19, ORG); L.px(x + 4, yb - 20, AMB); return L; },
    drill: function (x, yb) { var L = new Layer(), c = hx("c79a5a"); L.box(x - 5, yb, 11, 4, c); // v2.1 Drill Spire (LowBot): a big striped bit under the deck
      var w = [9, 9, 8, 7, 6, 5, 4, 3, 2, 1], k; for (k = 0; k < 10; k++) { var x0 = x + 0.5 - w[k] / 2 | 0; for (var i = 0; i < w[k]; i++) L.px(x0 + i, yb + 4 + k * 2, ((i + k) % 3) ? hx("9aa4b4") : hx("5a6272")); for (i = 0; i < w[k]; i++) L.px(x0 + i, yb + 5 + k * 2, ((i + k + 1) % 3) ? hx("9aa4b4") : hx("5a6272")); } return L; },
    crane: function (x, yb) { var L = new Layer(), c = hx("dfe6ee"); // v2.1 Scissor Lift Bay (HighBot)
      L.rect(x - 8, yb - 2, 17, 2, AMB); for (var i = x - 8; i <= x + 8; i += 2) L.px(i, yb - 2, INKC);
      for (var k = 0; k < 4; k++) for (var t = 0; t <= 12; t++) { var yy = yb - 3 - k * 4 - Math.round(t * 4 / 12); L.px(x - 6 + t, yy, k % 2 ? hx("9aa4b4") : c); L.px(x + 6 - t, yy, k % 2 ? c : hx("9aa4b4")); }
      L.box(x - 8, yb - 21, 17, 3, c); L.box(x - 4, yb - 27, 8, 6, hx("c79a5a")); L.rect(x - 3, yb - 25, 6, 1, dk(hx("c79a5a"), 0.4)); return L; },
    press: function (x, yb, M, kind) { var L = new Layer(); box3(L, x - 7, yb, 14, 12, M.m); L.rect(x - 5, yb - 10, 9, 7, CREAM);
      var pts = kind === "basic" ? [[-2, -2], [-1, -2], [0, -2], [1, -2], [2, -2], [-2, -1], [2, -1], [-2, 0], [2, 0], [-2, 1], [2, 1], [-2, 2], [-1, 2], [0, 2], [1, 2], [2, 2], [-1, -1], [0, -1], [1, -1], [-1, 0], [0, 0], [1, 0], [-1, 1], [0, 1], [1, 1]] :
        kind === "royal" ? [[-2, 1], [-2, 0], [-2, -1], [-2, -2], [-1, 0], [-1, 1], [0, -2], [0, -1], [0, 0], [0, 1], [1, 0], [1, 1], [2, -2], [2, -1], [2, 0], [2, 1]] :
        kind === "geometric" ? [[0, -2], [-1, -1], [0, -1], [1, -1], [-1, 0], [0, 0], [1, 0], [-2, 1], [-1, 1], [0, 1], [1, 1], [2, 1], [-2, 2], [-1, 2], [0, 2], [1, 2], [2, 2]] :
        kind === "suits" ? [[-2, -1], [-1, -2], [1, -2], [2, -1], [-2, 0], [-1, 0], [0, 0], [1, 0], [2, 0], [-1, 1], [0, 1], [1, 1], [0, 2], [0, -1], [-1, -1], [1, -1]] :
        [[0, -3], [0, -2], [-1, -1], [0, -1], [1, -1], [-3, 0], [-2, 0], [-1, 0], [0, 0], [1, 0], [2, 0], [3, 0], [-1, 1], [0, 1], [1, 1], [-2, 2], [2, 2]];
      var col = kind === "basic" ? ORG : kind === "royal" || kind === "suits" ? RED : kind === "geometric" ? TEAL : hx("a06be0"); pts.forEach(function (d) { L.px(x - 1 + d[0], yb - 7 + d[1], col); }); return L; },
    picky: function (x, yb, M) { var L = new Layer(); box3(L, x - 4, yb, 7, 30, M.m, 2); windows(L, x - 2, yb - 27, 3, 24, 4, 0.5, 7);
      L.box(x - 6, yb - 40, 12, 9, RED); L.rect(x - 1, yb - 38, 2, 4, CREAM); L.rect(x - 1, yb - 33, 2, 1, CREAM); return L; },
    moonfac: function (x, yb, M) { var L = new Layer(); box3(L, x - 9, yb, 18, 10, M.m); L.ell(x, yb - 10, 7, 5, M.l, true, "top"); windows(L, x - 7, yb - 7, 13, 5, 3, 0.8, 3);
      for (var j = yb - 30; j < yb - 10; j++) L.px(x + 8, j, M.d);
      L.rect(x - 6, yb - 30, 15, 1, AMB); L.rect(x - 5, yb - 29, 1, 3, INKC); L.ell(x - 4.5, yb - 21, 5, 5, CREAM); L.px(x - 6, yb - 22, dk(CREAM, 0.3)); L.px(x - 3, yb - 20, dk(CREAM, 0.3)); return L; },
    stall: function (x, yb) { var L = new Layer(); box3(L, x - 5, yb, 10, 7, CREAM, 2); for (var i = 0; i < 12; i++) L.rect(x - 6 + i, yb - 10, 1, 3, (i >> 1) % 2 ? CREAM : ORG); return L; },
    dice: function (x, yb, M, s) { var L = new Layer(); s = s || 7; box3(L, x - (s >> 1), yb, s, s, CREAM, 2); L.px(x - (s >> 1) + 2, yb - s + 2, INKC); L.px(x + (s >> 1) - 2, yb - 3, INKC); return L; },
    clock: function (x, yb, M) { var L = new Layer(); box3(L, x - 4, yb, 8, 22, M.m, 2); L.ell(x, yb - 17, 3.5, 3.5, CREAM, false); L.px(x, yb - 17, INKC); L.px(x, yb - 18, INKC); L.px(x + 1, yb - 17, INKC); L.tri(x - 5, x + 5, yb - 22, yb - 29, RED); return L; },
    brush: function (x, yb, M) { var L = new Layer(); box3(L, x - 4, yb, 8, 3, M.d, 2); L.rect(x - 1, yb - 17, 2, 14, hx("8a5442")); L.box(x - 3, yb - 22, 6, 5, M.l); L.tri(x - 3, x + 2, yb - 21, yb - 27, ORG); return L; },
    vault: function (x, yb, M) { var L = new Layer(); box3(L, x - 5, yb, 10, 10, M.d); L.ell(x, yb - 5, 3, 3, AMB); L.px(x, yb - 5, INKC); return L; },
    shield: function (x, yb) { var L = new Layer(), c = [95, 201, 181, 255]; L.ell(x, yb, 7.5, 8, c, true, "top"); L.rect(x - 1, yb - 5, 3, 1, CREAM); L.rect(x, yb - 6, 1, 3, CREAM); return L; },
    trophy: function (x, yb, M) { var L = new Layer(); box3(L, x - 3, yb, 6, 3, M.d, 2); L.rect(x - 1, yb - 7, 2, 4, AMB); L.ell(x, yb - 10, 4, 3.5, AMB, true, "bot"); L.rect(x - 4, yb - 11, 9, 2, AMB); return L; },
    dorm: function (x, yb, M) { var L = new Layer(); box3(L, x - 5, yb, 10, 9, TEAL); L.tri(x - 6, x + 5, yb - 9, yb - 14, M.d); windows(L, x - 3, yb - 6, 7, 3, 3, 1, 1); return L; },
    laundry: function (x, yb, M) { var L = new Layer(); L.rect(x - 9, yb - 13, 1, 13, M.d); L.rect(x + 9, yb - 13, 1, 13, M.d);
      for (var i = x - 9; i < x + 10; i++) L.px(i, yb - 12 + (Math.abs(i - x) < 5 ? 1 : 0), INKC);
      [ORG, CREAM, TEAL, AMB].forEach(function (c, k) { L.rect(x - 6 + k * 4, yb - 10, 3, 4 - (k % 2), c); }); return L; },
    eotm: function (x, yb, M) { var L = new Layer(); L.box(x - 11, yb, 22, 3, M.d); L.rect(x - 6, yb - 8, 1, 8, M.d); L.rect(x + 5, yb - 8, 1, 8, M.d); L.box(x - 8, yb - 16, 16, 9, CREAM);
      L.ell(x - 3, yb - 12, 2.5, 2.5, TER.forest, false); L.px(x - 4, yb - 13, INKC); L.px(x - 2, yb - 13, INKC); L.rect(x + 2, yb - 13, 3, 3, AMB); return L; },
    parking: function (x, yb, M) { var L = new Layer(); L.box(x - 11, yb, 22, 3, M.d);
      [TEAL, RED, AMB].forEach(function (c, k) { L.ell(x - 7 + k * 6, yb - 2, 3, 1.6, c); L.ell(x - 7 + k * 6, yb - 3.5, 1.5, 1.2, hx("8ec4ea")); }); return L; }
  };

  function tierGeo(k) { return { top: Y0 - k * TIER_H, rx: RX0 - k * 12, ry: RY0 - k * 1.4 }; }
  function saucer(M) {
    var L = new Layer(), F = new Layer(), cy = Y0, rx = RX0, ry = RY0, x, y, j, i;
    for (x = CX - rx; x <= CX + rx; x++) {
      var dx = (x + 0.5 - CX) / rx, e = Math.abs(dx) < 1 ? Math.sqrt(1 - dx * dx) : 0, y0 = Math.floor(cy + ry * e);
      for (y = y0; y < y0 + 7; y++) L.px(x, y, x > CX + rx * 0.45 ? dk(M.m, 0.25) : M.m);
      if ((x - CX) % 7 === 0 && Math.abs(dx) < 0.93) L.px(x, y0 + 3, lt(M.m, 0.5));
      if (x > CX - rx + 7 && x < CX + rx - 7 && ((x % 4) + 4) % 4 < 2) F.px(x, y0 + 4, WIN);
    }
    for (j = 172; j < 186; j++) { var hw = Math.floor(54 * (1 - (j - 172) / 16)); for (i = CX - hw; i <= CX + hw; i++) L.px(i, j, i > CX + hw * 0.3 ? M.d : dk(M.m, 0.1)); }
    [[-40, 8], [-26, 13], [-12, 18], [0, 22], [12, 16], [26, 12], [40, 7]].forEach(function (s) {
      for (var j = 180; j < 180 + s[1]; j++) { L.px(CX + s[0], j, M.d); if (j < 180 + s[1] - 4) L.px(CX + s[0] + 1, j, dk(M.d, 0.3)); }
      F.px(CX + s[0], 180 + s[1], WIN); F.px(CX + s[0], 181 + s[1], GLOW);
    });
    L.ell(CX, cy, rx, ry, M.p, false); L.ell(CX, cy, rx - 6, ry - 3, lt(M.p, 0.12), false);
    return [L.outline(), F];
  }
  function tier(M, k) {
    var L = new Layer(), g = tierGeo(k), bot = g.top + TIER_H, wall = mixc(M.m, CREAM, 0.35);
    for (var x = Math.floor(CX - g.rx); x <= CX + g.rx; x++) {
      var dx = (x + 0.5 - CX) / g.rx, e = Math.abs(dx) < 1 ? Math.sqrt(1 - dx * dx) : 0, a = Math.floor(g.top + g.ry * e), b = Math.floor(bot - 2 + (g.ry + 1.5) * e);
      var col = dx < -0.55 ? lt(wall, 0.2) : dx > 0.5 ? dk(wall, 0.3) : wall;
      for (var y = a; y < b; y++) L.px(x, y, col);
      if (Math.abs(dx) < 0.9 && x % 4 < 2) { L.px(x, a + 5, WIN); if ((x >> 2) % 3) L.px(x, a + 11, WIN); }
      if (x % 6 === 0) L.px(x, a + 1, dk(wall, 0.4));
    }
    L.ell(CX, g.top, g.rx, g.ry, M.p, false); L.ell(CX, g.top, g.rx - 4, g.ry - 2, lt(M.p, 0.12), false);
    return L.outline();
  }
  function pos(k, ang, T) {
    var g = tierGeo(k), rr = k < T - 1 ? (g.rx + tierGeo(k + 1).rx) / 2 + 1 : g.rx * (T === 1 ? 0.78 : 0.55), a = ang * Math.PI / 180;
    return [Math.round(CX + rr * Math.cos(a)), Math.round(g.top + g.ry * (rr / g.rx) * Math.sin(a))];
  }

  /* ----- what is on the station, where it goes, and what it's called when you tap it ----- */
  var INFO = { // v2.2: every tooltip is a full, friendly sentence
    "silo:forest": ["FOREST SILO", "This is where the forest is kept. It's on the menu."], "silo:desert": ["DESERT SILO", "This is where the desert is kept. It's on the menu."], "silo:sea": ["SEA SILO", "This is where the sea is kept. It's on the menu."],
    "silo:hills": ["HILLS SILO", "This is where the hills are kept. They're on the menu."], "silo:lake": ["LAKE SILO", "This is where the lake is kept. Customers can order it now."], "silo:plains": ["PLAINS SILO", "This is where the plains are kept. Customers can order them now."],
    igloo: ["CHILLBOT FREEZER TOWER", "ChillBot lives here. It freezes whatever is in your well."], furnace: ["HOTBOT KILN", "HotBot lives here. It heats up whatever is in your well."],
    drill: ["LOWBOT DRILL SPIRE", "LowBot lives here. It sinks whatever is in your well."], crane: ["HIGHBOT SCISSOR LIFT BAY", "HighBot lives here. It raises whatever is in your well."],
    "press:basic": ["BASIC SHAPE PRESS", "It stamps out squares, half-moons, rectangles, ovals, donuts and capsules."], "press:geometric": ["GEOMETRY PRESS", "It stamps out triangles, teardrops, trapezoids and every kind of -gon."],
    "press:royal": ["ROYAL PRESS", "It stamps out hearts, clubs, spades, diamonds, crowns, clovers and chalices."],
    "press:sharp": ["SHARP SHAPE PRESS", "It stamps out kites, crescents, crosses, stars and starbursts."], picky: ["COMPLAINTS DEPARTMENT", "Picky customers with no-touching rules get handled here."],
    moonfac: ["MINI TERRAIN AND MOON FACTORY", "Thanks to this place, planets can come with moons."], hq: ["HEAD OFFICE", "This is where all the paperwork happens."], sign: ["THE SIGN", "It's a bit wonky. Nobody can find the ladder."],
    laundry: ["SOMEONE'S LAUNDRY", "Head office says it's only temporary."], office: ["OFFICE BLOCK", "More desks, for more paperwork."],
    "hq:slots4": ["MARKET STALL", "Beezo puts out four items at the Bazaar instead of three."], "hq:slots5": ["SECOND STALL", "Beezo puts out five items at the Bazaar."],
    "hq:reroll": ["BIG DICE", "Your first reroll at every Bazaar visit is free."], "hq:bulk": ["LITTLE DICE", "Paid rerolls at the Bazaar cost less."],
    "hq:headStart": ["CLOCK TOWER", "You get 10 extra seconds in every solar system."], "hq:bigBrush": ["BRUSH STATUE", "Your brush starts every run 15% bigger."],
    "hq:signing": ["THE VAULT", "Every run starts with some MC already in your wallet."], "hq:cshield": ["SHIELD DOME", "You get a free Star Shield at the start of every run."],
    "hq:bossBonus": ["TROPHY", "Every Anomalous Quadrant you clear pays extra stars."], "hq:staffIntern": ["INTERN DORM", "The Intern joins every run from the start."],
    "hq:eotm": ["EMPLOYEE OF THE MONTH", "It's just for looks, and it's always the same guy."], "hq:parking": ["SAUCER PARKING", "It's just for looks. Visitors park here."], "hq:bigSign": ["THE BIG SIGN", "It's just for looks. It's bigger, and still wonky."]
  };

  var SILO_T1 = { forest: 205, desert: 220, sea: 235, hills: 250, lake: 265, plains: 280 }, SILO_T = { forest: 168, desert: 153, sea: 138, hills: 123, lake: 40, plains: 20 };
  var RD_SLOT = { slots4: [0, 90], slots5: [0, 78], reroll: [0, 64], bulk: [0, 54], headStart: [1, 52], bigBrush: [1, 97], signing: [1, 76], cshield: [2, 120], bossBonus: [2, 92], staffIntern: [2, 150] };
  var RD_DRAW = { slots4: "stall", slots5: "stall", reroll: "dice", bulk: "dice2", headStart: "clock", bigBrush: "brush", signing: "vault", cshield: "shield", bossBonus: "trophy", staffIntern: "dorm" };
  var TNAME = { 1: "forest", 2: "desert", 3: "sea", 4: "lake", 5: "plains", 6: "hills" };
  // st = { level, bases[], bots{}, shapes{}, picky, moons, hq{}, metal, deck }
  function plan(st) {
    var T = stationTiers(st.level), top = function (k) { return Math.min(k, T - 1); }, it = [];
    st.bases.forEach(function (b) { var n = TNAME[b]; it.push(["silo:" + n, 0, T === 1 ? SILO_T1[n] : SILO_T[n]]); });
    if (st.bots.chill) it.push(["igloo", 0, 104]);
    if (st.bots.hot) it.push(["furnace", top(1), T === 1 ? 30 : 22]); // v2.1: clear of the clock tower
    if (st.bots.high) it.push(["crane", top(3), 330]);
    if (st.shapes.basic) it.push(["press:basic", top(1), T === 1 ? 150 : 160]);
    if (st.shapes.geometric) it.push(["press:geometric", top(2), 135]);
    if (st.shapes.royal) it.push(["press:royal", top(1), 142]);
    if (st.shapes.sharp) it.push(["press:sharp", top(1), 122]);
    if (st.picky) it.push(["picky", top(1), 200]);
    if (st.moons) it.push(["moonfac", top(2), 48]);
    if (st.level < 4) it.push(["laundry", 0, T === 1 ? 320 : 330]);
    Object.keys(RD_SLOT).forEach(function (id) { if (st.hq[id]) it.push(["hq:" + id, top(RD_SLOT[id][0]), RD_SLOT[id][1]]); });
    [[1, 340], [2, 200], [3, 150], [3, 40]].forEach(function (o, i) { if (o[0] <= T - 1) it.push(["office", o[0], o[1], i]); }); // more desks as the tiers go up
    it.push(["sign", T === 1 ? 0 : T - 1, T === 1 ? 58 : 165]); // on the top tier it hangs off the left side, clear of the head office; v2.1: on a one-tier HQ it sits on the head office roof
    return { T: T, items: it, hqH: 12 + st.level * 2 + (st.level >= 10 ? 2 : 0) };
  }
  function makeB(name, x, y, M, idx) {
    if (name.indexOf("silo:") === 0) return B.silo(x, y, M, name.slice(5));
    if (name.indexOf("press:") === 0) return B.press(x, y, M, name.slice(6));
    if (name.indexOf("hq:") === 0) { var d = RD_DRAW[name.slice(3)]; return d === "dice2" ? B.dice(x, y, M, 5) : B[d](x, y, M); }
    if (name === "office") return B.office(x, y, M, 9 + idx % 3, 12 + (idx * 7) % 10, idx + 3);
    return B[name](x, y, M);
  }
  // returns { canvas, hits: [{ key, bbox, mask }] } . hl = a building key to light up in yellow
  function render(st, hl) {
    var m = hx(st.metal || "#828aa6"), M = { m: m, l: lt(m), d: dk(m), p: hx(st.deck || "#9aa0b4") };
    var out = new Uint8ClampedArray(W * H * 4), hits = [], P = plan(st), T = P.T;
    function comp(L, key) {
      var d = L.d, mask = null, x0 = W, y0 = H, x1 = -1, y1 = -1;
      for (var i = 0, n = W * H; i < n; i++) if (d[i * 4 + 3]) {
        out[i * 4] = d[i * 4]; out[i * 4 + 1] = d[i * 4 + 1]; out[i * 4 + 2] = d[i * 4 + 2]; out[i * 4 + 3] = 255;
        if (key) { if (!mask) mask = new Uint8Array(W * H); mask[i] = 1; var x = i % W, y = (i / W) | 0; if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y; }
      }
      if (key && mask) hits.push({ key: key, bbox: [x0, y0, x1, y1], mask: mask });
    }
    function put(name, k, a, idx) { var p = pos(k, a, T); comp(makeB(name, p[0], p[1], M, idx || 0).outline(), name); }
    function front(a) { a = ((a % 360) + 360) % 360; return a > 0 && a < 180; }
    if (st.hq.parking) comp(B.parking(12, 172, M).outline(), "hq:parking");
    if (st.hq.eotm) comp(B.eotm(148, 170, M).outline(), "hq:eotm");
    if (st.bots.low) comp(B.drill(CX - 19, 174, M).outline(), "drill");
    var sc = saucer(M); comp(sc[0]); comp(sc[1]);
    for (var k = 0; k < T; k++) {
      if (k > 0) comp(tier(M, k));
      P.items.forEach(function (o) { if (o[1] === k && !front(o[2]) && o[0] !== "sign") put(o[0], k, o[2], o[3]); });
      if (k === T - 1) {
        var tp = tierGeo(k).top; comp(B.hq(CX, tp + 2, M, P.hqH).outline(), "hq");
        P.items.filter(function (o) { return o[1] === k && (front(o[2]) || o[0] === "sign"); }).forEach(function (o) {
          if (o[0] === "sign") { var p = pos(k, o[2], T), big = !!st.hq.bigSign, sx = T === 1 ? CX - (big ? 9 : 4) : p[0] - (big ? 20 : 9), sy = T === 1 ? tp + 2 - P.hqH : p[1]; comp(B.sign(sx, sy, M, big).outline(), big ? "hq:bigSign" : "sign"); } else put(o[0], k, o[2], o[3]);
        });
      }
    }
    for (k = T - 2; k >= 0; k--) P.items.filter(function (o) { return o[1] === k && front(o[2]); }).sort(function (a, b) { return pos(k, a[2], T)[1] - pos(k, b[2], T)[1]; }).forEach(function (o) { put(o[0], k, o[2], o[3]); });
    if (hl) hits.filter(function (h) { return h.key === hl; }).slice(-1).forEach(function (h) { // yellow highlight: tint plus a glowing edge
      for (var i = 0, n = W * H; i < n; i++) {
        if (h.mask[i]) { out[i * 4] = out[i * 4] * 0.55 + 242 * 0.45; out[i * 4 + 1] = out[i * 4 + 1] * 0.55 + 179 * 0.45; out[i * 4 + 2] = out[i * 4 + 2] * 0.55 + 61 * 0.45; }
        else { var x = i % W, y = (i / W) | 0; if ((x > 0 && h.mask[i - 1]) || (x < W - 1 && h.mask[i + 1]) || (y > 0 && h.mask[i - W]) || (y < H - 1 && h.mask[i + W])) { out[i * 4] = 242; out[i * 4 + 1] = 179; out[i * 4 + 2] = 61; out[i * 4 + 3] = 255; } }
      }
    });
    var c = document.createElement("canvas"); c.width = W; c.height = H; c.getContext("2d").putImageData(new ImageData(out, W, H), 0, 0);
    return { canvas: c, hits: hits };
  }
  function hitAt(res, x, y) { x |= 0; y |= 0; if (x < 0 || y < 0 || x >= W || y >= H) return null; for (var k = res.hits.length - 1; k >= 0; k--) if (res.hits[k].mask[y * W + x]) return res.hits[k]; return null; }
  function info(key) { return INFO[key] || [key.toUpperCase(), ""]; }
  // the key of the building a level's unlock adds, or an HQ purchase adds
  function keyForUnlock(u) { return { "base:4": "silo:lake", "base:5": "silo:plains", "bot:hot": "furnace", "bot:low": "drill", "bot:high": "crane", "shapes:geometric": "press:geometric", "shapes:royal": "press:royal", "shapes:sharp": "press:sharp", picky: "picky", moons: "moonfac" }[u]; }
  function cropTop(st) { var P = plan(st), top = tierGeo(P.T - 1).top; return Math.max(0, top + 2 - P.hqH - (P.hqH >= 30 ? 46 : 30) - 8); } // sky above the tallest thing
  return { W: W, H: H, render: render, cropTop: cropTop, hitAt: hitAt, info: info, keyForUnlock: keyForUnlock };
})();
