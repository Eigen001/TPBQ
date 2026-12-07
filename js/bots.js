"use strict";
/* ================= BOT SPRITES (v2.1): the four bots as little pixel robots, 28 x 28 px per frame, drawn in code.
   Used big on the bot intro cards and small, flying around the station, on the HQ screen.
   ChillBot icy blue with snow, HotBot orange with flames, LowBot tan with a spinning drill butt,
   HighBot white on a scissor lift with an extending neck. 16-frame loop. ================= */
var BotArt = (function () {
  var N = 28, INK = "#10262b";
  var GLOW = { chill: "#e6f6ff", hot: "#ffd36b", low: "#ffe0a0", high: "#ffffff" };
  function hexA(h) { h = h.replace("#", ""); return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]; }
  function shade(h, k) { return "rgb(" + hexA(h).map(function (v) { return Math.max(0, Math.min(255, Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k))); }).join(",") + ")"; }
  var cache = {};
  function frame(b, fr) { // one 28 x 28 frame, cached
    fr = ((fr % 16) + 16) % 16;
    var key = b + fr; if (cache[key]) return cache[key];
    var c = document.createElement("canvas"); c.width = c.height = N; var x = c.getContext("2d");
    var col = BOT_COL[b] || "#dfe6ee", M = shade(col, 0), D = shade(col, -0.35), Lt = shade(col, 0.45), G = GLOW[b] || "#ffffff";
    function r(a, y, w, h, f) { x.fillStyle = f; x.fillRect(a, y, w, h); }
    var s = Math.sin(fr / 8 * Math.PI), bob = Math.round(s), lift = b === "high" ? Math.round((1 + s) * 1.5) : 0, k, i, f = fr;
    x.save(); x.translate(0, b === "high" ? 1 : bob);
    var hy = 6 - lift; // top of the head (HighBot's neck stretches)
    r(13, hy - 5, 2, 2, G); r(12, hy - 5, 1, 2, INK); r(15, hy - 5, 1, 2, INK); r(13, hy - 6, 2, 1, INK); r(13, hy - 3, 2, 1, INK); r(13, hy - 2, 1, 2, D); // antenna
    r(7, hy, 14, 8, INK); r(8, hy + 1, 12, 6, M); r(8, hy + 1, 12, 1, Lt); r(8, hy + 6, 12, 1, D); // head
    r(9, hy + 2, 10, 4, INK); r(10, hy + 3, 3, 2, G); r(15, hy + 3, 3, 2, G); // visor and eyes
    if (b === "high") { for (k = hy + 8; k < 15; k++) r(12, k, 4, 1, k % 2 ? D : M); r(11, hy + 8, 1, 15 - hy - 8, INK); r(16, hy + 8, 1, 15 - hy - 8, INK); }
    else { r(12, 14, 4, 1, INK); r(13, 14, 2, 1, D); } // neck
    r(8, 15, 12, 7, INK); r(9, 16, 10, 5, M); r(9, 16, 10, 1, Lt); r(11, 17, 6, 3, D); // torso
    if (b === "high") { r(13, 17, 2, 1, "#f2b33d"); r(12, 18, 4, 1, "#f2b33d"); r(13, 19, 2, 1, "#f2b33d"); } else r(13, 18, 2, 1, G); // chest light
    r(5, 16, 3, 5, INK); r(6, 17, 1, 3, M); r(20, 16, 3, 5, INK); r(21, 17, 1, 3, M); // arms
    if (b === "low") { // drill butt: a striped cone that spins
      [10, 8, 6, 4, 2, 1].forEach(function (w, k2) { var yy = 22 + k2, x0 = 14 - Math.ceil(w / 2); r(x0 - 1, yy, w + 2, 1, INK); r(x0, yy, w, 1, "#9aa4b4");
        for (var q = 0; q < w; q++) if ((q + k2 + fr) % 3 === 0) r(x0 + q, yy, 1, 1, "#5a6272"); });
      r(9, 21, 10, 1, D);
    } else if (b === "high") { // scissor-lift base with a hazard stripe
      r(10, 22, 8, 1, INK); for (k = 0; k < 3; k++) { r(10 + k, 23 + k, 1, 1, "#9aa4b4"); r(17 - k, 23 + k, 1, 1, "#9aa4b4"); }
      r(9, 26, 10, 1, INK); for (k = 9; k < 19; k += 2) r(k, 26, 1, 1, "#f2b33d");
    } else { r(10, 22, 8, 2, INK); r(11, 22, 6, 1, D); } // hover skirt
    x.restore();
    if (b === "chill") for (i = 0; i < 5; i++) { var sx = [3, 23, 6, 21, 13][i], sy = (([5, 9, 18, 3, 24][i] + f) % 26) + 1; r(sx, sy, 1, 1, "#ffffff"); if (i % 2) { r(sx - 1, sy, 3, 1, "#cfefff"); r(sx, sy - 1, 1, 3, "#cfefff"); r(sx, sy, 1, 1, "#ffffff"); } }
    if (b === "hot") for (i = 0; i < 6; i++) { var fx = [6, 21, 12, 15, 4, 23][i], fy = 26 - ((f * 2 + i * 5) % 12); r(fx, fy, 1 + (i % 2), 1 + (i % 2), i % 3 ? "#ffb13d" : "#ff5a2b"); }
    if (b === "low") for (i = 0; i < 6; i++) { var dx = [8, 9, 19, 20, 7, 21][i], dy = 26 - ((f + i * 3) % 6) / 2; r(dx, (dy | 0) + bob, 1, 1, i % 2 ? "#8a6a44" : "#c79a5a"); }
    if (b === "high") for (i = 0; i < 3; i++) { var ax = [3, 23, 4][i], ay = 20 - ((f * 2 + i * 6) % 16); r(ax, ay, 1, 1, "#ffffff"); r(ax - 1, ay + 1, 3, 1, "#ffffff"); }
    if (b === "chill" || b === "hot") { var fl = b === "chill" ? (f % 2 ? "#cfefff" : "#8ec4ea") : (f % 2 ? "#ffd36b" : "#ff8a3d"); r(12, 24 + bob, 4, 1, fl); r(13, 25 + bob, 2, 1, fl); }
    cache[key] = c; return c;
  }
  // a bobbing sprite in a page element: px = css size of the 28 px frame
  var live = [];
  function sprite(el, b, px) {
    var cv = document.createElement("canvas"), d = window.devicePixelRatio || 1; px = px || 112; cv.width = cv.height = Math.round(px * d);
    cv.style.width = cv.style.height = px + "px"; cv.className = "botspr"; var x = cv.getContext("2d"); x.imageSmoothingEnabled = false;
    var o = { cv: cv, x: x, b: b }; live.push(o); draw(o, 0); el.appendChild(cv); tick(); return cv;
  }
  function draw(o, fr) { o.x.clearRect(0, 0, o.cv.width, o.cv.height); o.x.drawImage(frame(o.b, fr), 0, 0, o.cv.width, o.cv.height); }
  var timer = null, fr = 0;
  function tick() {
    if (timer) return;
    timer = setInterval(function () {
      fr++; live = live.filter(function (o) { return o.cv.isConnected; });
      if (!live.length) { clearInterval(timer); timer = null; return; }
      live.forEach(function (o) { draw(o, fr); });
    }, 110);
  }
  return { frame: frame, sprite: sprite, N: N };
})();
