"use strict";
/* ================= SHADE (v2.1 mockup): makes the flat pixel planets read as round, solid objects.
   Works on any planet shape because it is worked out from the shape's own grid squares, one square at a time,
   so the shading stays chunky and pixel-sharp like the rest of the art. Three looks:
   A  "SUNLIT SPHERE"  - a sphere's light and shadow laid over the shape, with a little shine spot
   B  "PUFFY CUSHION"  - edges bulge like a stitched cushion: lit edges toward the light, shaded edges away, plus a hard drop shadow
   C  "POSTER NIGHT"   - a hard poster-style night side with a dithered edge and a cream rim of light on the sunny side
   The light comes from the top left on the planet and cards; in the solar system it comes from the sun. ================= */
var Shade = (function () {
  var cache = typeof WeakMap !== "undefined" ? new WeakMap() : null;
  function field(g) { // per square: distance to the outside (chamfer), plus the shape's centre and radius
    if (cache && cache.has(g)) return cache.get(g);
    var G = g.G, n = G * G, d = new Float32Array(n), i, x, y, cx = 0, cy = 0, cnt = 0, R = 0, big = 1e9, D2 = Math.SQRT2;
    for (i = 0; i < n; i++) d[i] = g.inside[i] ? big : 0;
    function at(x, y) { return x < 0 || y < 0 || x >= G || y >= G ? 0 : d[y * G + x]; }
    for (y = 0; y < G; y++) for (x = 0; x < G; x++) { i = y * G + x; if (!d[i]) continue; d[i] = Math.min(d[i], at(x - 1, y) + 1, at(x, y - 1) + 1, at(x - 1, y - 1) + D2, at(x + 1, y - 1) + D2); }
    for (y = G - 1; y >= 0; y--) for (x = G - 1; x >= 0; x--) { i = y * G + x; if (!d[i]) continue; d[i] = Math.min(d[i], at(x + 1, y) + 1, at(x, y + 1) + 1, at(x + 1, y + 1) + D2, at(x - 1, y + 1) + D2); }
    for (i = 0; i < n; i++) if (g.inside[i]) { cx += i % G + 0.5; cy += ((i / G) | 0) + 0.5; cnt++; }
    cx /= Math.max(1, cnt); cy /= Math.max(1, cnt);
    var maxd = 0;
    for (i = 0; i < n; i++) if (g.inside[i]) { var dx = i % G + 0.5 - cx, dy = ((i / G) | 0) + 0.5 - cy; R = Math.max(R, Math.sqrt(dx * dx + dy * dy)); maxd = Math.max(maxd, d[i]); }
    var f = { d: d, cx: cx, cy: cy, R: R + 0.5, maxd: maxd, G: G };
    if (cache) cache.set(g, f);
    return f;
  }
  var SHADOW = [8, 24, 28], LIGHT = [244, 230, 200];
  // value per square: >0 = light (alpha), <0 = shadow (alpha); null = nothing
  function values(g, mode, lx, ly) {
    var f = field(g), G = g.G, n = G * G, out = new Float32Array(n), i, x, y, L = Math.sqrt(lx * lx + ly * ly) || 1;
    lx /= L; ly /= L;
    var Lz = 0.75, LL = Math.sqrt(lx * lx + ly * ly + Lz * Lz), l3 = [lx / LL, ly / LL, Lz / LL];
    var h = null;
    if (mode === "B") { // cushion height: rises over the first few squares in from the edge, then flat
      var Dd = Math.max(2, Math.min(f.maxd * 0.75, Math.max(3, f.G * 0.09)));
      h = new Float32Array(n);
      for (i = 0; i < n; i++) if (g.inside[i]) { var t = Math.min(1, f.d[i] / Dd); h[i] = Math.sqrt(1 - (1 - t) * (1 - t)); }
    }
    for (y = 0; y < G; y++) for (x = 0; x < G; x++) {
      i = y * G + x; if (!g.inside[i]) continue;
      var u = (x + 0.5 - f.cx) / f.R, v = (y + 0.5 - f.cy) / f.R, v2;
      if (mode === "A") {
        var r2 = Math.min(0.999, u * u + v * v), z = Math.sqrt(1 - r2), lam = u * l3[0] + v * l3[1] + z * l3[2];
        v2 = lam > 0.82 ? 0.30 : lam > 0.55 ? 0 : lam > 0.32 ? -0.20 : lam > 0.1 ? -0.36 : -0.52;
        var sx = f.cx + lx * f.R * 0.42, sy = f.cy + ly * f.R * 0.42, sr = Math.max(1, f.R * 0.12);
        if ((x + 0.5 - sx) * (x + 0.5 - sx) + (y + 0.5 - sy) * (y + 0.5 - sy) < sr * sr) v2 = 0.55; // shine spot
      } else if (mode === "B") {
        function hh(a, b) { return a < 0 || b < 0 || a >= G || b >= G || !g.inside[b * G + a] ? 0 : h[b * G + a]; }
        var k = 2.2, nx = -(hh(x + 1, y) - hh(x - 1, y)) * k, ny = -(hh(x, y + 1) - hh(x, y - 1)) * k, nl = Math.sqrt(nx * nx + ny * ny + 1);
        var lb = (nx * l3[0] + ny * l3[1] + l3[2]) / nl - l3[2]; // relative to a flat square
        v2 = lb > 0.25 ? 0.32 : lb > 0.08 ? 0.16 : lb < -0.4 ? -0.48 : lb < -0.18 ? -0.32 : lb < -0.06 ? -0.16 : 0;
        var u2 = u * lx + v * ly; if (u2 < -0.55 && v2 >= 0) v2 = Math.min(v2, -0.08); // a hint of overall roundness on the far side
      } else { // C: poster night side with a curved terminator, a dithered edge and a rim light
        var along = -(u * lx + v * ly), across = -u * ly + v * lx, term = 0.18 - 0.28 * (1 - across * across);
        var night = along - term;
        v2 = night > 0.07 ? -0.5 : night > -0.03 ? ((x + y) % 2 ? -0.5 : 0) : 0;
        if (f.d[i] <= 1.01 && v2 === 0) { // rim light on edge squares that face the light
          var nxo = 0, nyo = 0; [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (o) { var a = x + o[0], b = y + o[1]; if (a < 0 || b < 0 || a >= G || b >= G || !g.inside[b * G + a]) { nxo += o[0]; nyo += o[1]; } });
          if (nxo * lx + nyo * ly > 0.3) v2 = 0.6;
        }
      }
      out[i] = v2;
    }
    return out;
  }
  // a canvas the size of the planet (G x S) holding the shading, ready to lay over the paint
  // "AB" (George's pick, v2.1): while you paint it's mostly B's cushion edges with a faint hint of A's shadow side (no shine or glare);
  // on the review screen and in the orbit it's A's full sunlit sphere with half-strength cushion edges.
  function combo(g, stage, lx, ly) {
    var a = values(g, "A", lx, ly), b = values(g, "B", lx, ly), n = a.length, out = new Float32Array(n), wa = stage === "review" ? 1 : 0.35, wb = stage === "review" ? 0.5 : 1;
    // v2.1.1: while painting, only A's shadow side is used (the 3D roundness), not its lit band or shine spot, so there's no glare
    // on the planet. The glare only shows on the review screen and in the orbit, where it faces the sun.
    for (var i = 0; i < n; i++) { var av = stage === "review" ? a[i] : Math.min(0, a[i]); out[i] = Math.max(-0.62, Math.min(0.62, wa * av + wb * b[i])); }
    return out;
  }
  function layer(g, S, mode, lx, ly, stage) {
    var c = document.createElement("canvas"), G = g.G; c.width = c.height = G * S;
    if (!mode || mode === "off") return c;
    lx = lx === undefined ? -0.7 : lx; ly = ly === undefined ? -0.75 : ly;
    var x = c.getContext("2d"), vals = mode === "AB" ? combo(g, stage || "play", lx, ly) : values(g, mode, lx, ly), i;
    for (i = 0; i < G * G; i++) {
      var v = vals[i]; if (!v) continue;
      var col = v > 0 ? LIGHT : SHADOW, a = Math.abs(v);
      x.fillStyle = "rgba(" + col[0] + "," + col[1] + "," + col[2] + "," + a + ")"; x.fillRect((i % G) * S, ((i / G) | 0) * S, S, S);
    }
    return c;
  }
  function dropShadow(mode) { return mode === "AB" ? "drop-shadow(4px 4px 0 rgba(0,0,0,.35))" : mode === "B" ? "drop-shadow(" + 6 + "px " + 6 + "px 0 rgba(0,0,0,.45))" : mode === "A" ? "drop-shadow(0 0 10px rgba(244,230,200,.18))" : "none"; }
  // the finished-planet picture lit from a given direction (for the solar system, where the light comes from the sun)
  function lit(flat, g, mode, lx, ly) {
    var c = document.createElement("canvas"); c.width = flat.width; c.height = flat.height;
    var x = c.getContext("2d"); x.imageSmoothingEnabled = false;
    if (mode === "B") { // baked drop shadow: the silhouette, darkened, nudged away from the light
      x.save(); x.globalAlpha = 0.45; x.filter = "brightness(0)"; x.drawImage(flat, Math.round(-lx * c.width * 0.05), Math.round(-ly * c.width * 0.05)); x.restore();
    }
    x.drawImage(flat, 0, 0);
    if (mode && mode !== "off") x.drawImage(layer(g, 1, mode, lx, ly, "review"), 0, 0, c.width, c.height);
    return c;
  }
  return { layer: layer, lit: lit, dropShadow: dropShadow, field: field };
})();
