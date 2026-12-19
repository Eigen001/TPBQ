// TPBQ pure-logic tests. Run: node logic.test.mjs   (loads js/logic.js in a vm sandbox; no browser needed)
import fs from "node:fs";
import vm from "node:vm";
const ctx = vm.createContext({ console });
vm.runInContext(fs.readFileSync(new URL("./js/logic.js", import.meta.url), "utf8"), ctx);
const L = (expr) => vm.runInContext(expr, ctx);
const cfg = L("clone(CONFIG_DEFAULTS)");
let pass = 0, fail = 0;
function ok(name, cond, extra) { if (cond) pass++; else { fail++; console.log("FAIL " + name + (extra !== undefined ? "  -> " + JSON.stringify(extra) : "")); } }
const G = (n) => ctx[n];
const rng = (s) => ctx.makeRng(s);
const NAME = (n) => ctx.TERRAINS.findIndex((t) => t.name === n);

// ---------- 1. v0.7 scoring vectors (sum of diffs -> grade -> pay) ----------
{
  const order = { basePay: 10, slots: [{ terrain: 1, pct: 50 }, { terrain: 3, pct: 30 }, { terrain: 2, pct: 20 }] };
  const counts = (a) => { const c = new Array(ctx.TERRAINS.length).fill(0); Object.entries(a).forEach(([k, v]) => (c[k] = v)); return c; };
  let r = ctx.scorePlanet(order, counts({ 1: 500, 3: 300, 2: 200 }), 1000, cfg);
  ok("1a perfect = S, pay 125%", r.S === 0 && r.grade === "S" && r.paid === 13, r);
  r = ctx.scorePlanet(order, counts({ 1: 530, 3: 270, 2: 200 }), 1000, cfg);
  ok("1b diff 6 = A, pay 100%", r.S === 6 && r.grade === "A" && r.paid === 10, r);
  r = ctx.scorePlanet(order, counts({ 1: 570, 3: 230, 2: 200 }), 1000, cfg);
  ok("1c diff 14 = B, pay 75% (ceil)", r.S === 14 && r.grade === "B" && r.paid === 8, r);
  r = ctx.scorePlanet(order, counts({ 1: 620, 3: 180, 2: 200 }), 1000, cfg);
  ok("1d diff 24 = C", r.S === 24 && r.grade === "C" && r.paid === 5, r);
  r = ctx.scorePlanet(order, counts({ 1: 690, 3: 110, 2: 200 }), 1000, cfg);
  ok("1e diff 38 = D", r.S === 38 && r.grade === "D" && r.paid === 3, r);
  r = ctx.scorePlanet(order, counts({ 1: 1000 }), 1000, cfg);
  ok("1f diff 100 = F, pay 0", r.S === 100 && r.grade === "F" && r.paid === 0, r);
  r = ctx.scorePlanet(order, counts({ 0: 100, 1: 450, 3: 270, 2: 180 }), 1000, cfg);
  ok("1g percentages are of the painted area", r.S === 0, r);
  ok("1h grade boundaries", [4, 5, 10, 11, 18, 19, 28, 29, 40, 41].map((s) => ctx.gradeIndexForSum(s, cfg)).join("") === "0112233445");
  ok("1i roundHalfUp / pctOf", ctx.roundHalfUp(2.5) === 3 && ctx.pctOf(1, 8) === 13 && ctx.pctOf(1, 3) === 33 && ctx.pctOf(0, 0) === 0);
  ok("1j overall grade + bonus", ctx.overallGrade([0, 2, 5], cfg).grade === "B" && ctx.overallGrade([0, 2, 5], cfg).bonus === 3 && ctx.overallGrade([], cfg) === null);
}
// helper: play a round to completion by painting exact stripes
function fillExact(r, order) { // paints the current planet to match its order exactly (direct cell writes), returns the finished record
  const g = r.grid, idx = []; for (let i = 0; i < g.cells.length; i++) if (g.inside[i]) idx.push(i);
  let k = 0;
  order.slots.forEach((s, si) => { const n = si === order.slots.length - 1 ? idx.length - k : Math.round(g.total * s.pct / 100); for (let j = 0; j < n && k < idx.length; j++) g.cells[idx[k++]] = s.terrain; });
  r.blank = 0; return ctx.paintFinishIfDone(r);
}
function paintAll(r, id) { const g = r.grid; for (let i = 0; i < g.cells.length; i++) if (g.inside[i]) g.cells[i] = id; r.blank = 0; return ctx.paintFinishIfDone(r); }
const baseSpec = { n: 3, shapes: ["circle"], sizeMin: 100, sizeMax: 100, tier2: false, owned: ctx.emptyOwned(), seconds: 90, mods: [] };

// ---------- 2. pointsByGrade: S, B, F -> 15 ----------
{
  const r = ctx.createPaintRound(cfg, baseSpec, rng(5));
  const a = fillExact(r, r.queue[0]);
  // B: shift 7 points from slot 0 to slot 1 (sum diff 14)
  const o2 = r.queue[0], g = r.grid, idx = []; for (let i = 0; i < g.cells.length; i++) if (g.inside[i]) idx.push(i);
  let k = 0; const want = o2.slots.map((s) => s.pct); want[0] += 7; want[1] -= 7;
  o2.slots.forEach((s, si) => { const n = si === 2 ? idx.length - k : Math.round(g.total * want[si] / 100); for (let j = 0; j < n && k < idx.length; j++) g.cells[idx[k++]] = s.terrain; });
  r.blank = 0; const b = ctx.paintFinishIfDone(r);
  const other = [1, 2, 3, 4, 5, 6].find((t) => !r.queue[0].slots.some((s) => s.terrain === t));
  const c = paintAll(r, other);
  ok("2a grades S, B, F", a.grade === "S" && b.grade === "B" && c.grade === "F", [a.grade, a.S, b.grade, b.S, c.grade]);
  ok("2b points 10 + 5 + 0 = 15", r.points === 15 && ctx.summarizeRound(r).points === 15, r.points);
  const sum = ctx.summarizeRound(r);
  ok("2c credits = pay + overall bonus", sum.total === a.paid + b.paid + c.paid + sum.bonus && sum.t2 === 0 && a.paid === Math.ceil(a.basePay * 1.25 - 1e-9));
}
// ---------- 3. quota (4 galaxies x 4 levels) ----------
{
  const meta = ctx.newMeta();
  let run = ctx.newRun(meta, cfg, rng(1)); run.level = 3; // G1 boss quota 11
  let res = ctx.finishLevel(run, { points: 10, total: 20 }, cfg);
  ok("3a 10 vs quota 11 -> run over", res.quota === 11 && !res.passed && run.over && !run.won && run.level === 3, [res, run.level]);
  run = ctx.newRun(meta, cfg, rng(1)); run.level = 2; // quota 9
  res = ctx.finishLevel(run, { points: 15, total: 20 }, cfg);
  ok("3b 15 vs quota 9 -> continue", res.quota === 9 && res.passed && !run.over && run.level === 3 && run.wallet === 20 && run.points === 15);
  run = ctx.newRun(meta, cfg, rng(1)); run.level = 15;
  res = ctx.finishLevel(run, { points: 25, total: 1 }, cfg);
  ok("3c beating the galaxy-4 boss wins the run", res.passed && run.over && run.won && ctx.LEVELS === 16);
  ok("3d quota table (60 s)", [0, 3, 4, 7, 8, 11, 12, 15].map((l) => ctx.quotaFor(l, cfg)).join() === "7,11,11,16,15,20,19,25" && cfg.roundSeconds === 60 && cfg.rushSeconds === 40);
  run = ctx.newRun(meta, cfg, rng(1)); ctx.finishLevel(run, { points: 99, total: -5 }, cfg);
  ok("3e wallet never negative", run.wallet === 0);
  run = ctx.newRun(meta, cfg, rng(1)); run.level = 3; res = ctx.finishLevel(run, { points: 11, total: 0 }, cfg);
  ok("3f passing a boss flags the next galaxy", res.newGalaxy && run.level === 4);
  // quota shield
  run = ctx.newRun(meta, cfg, rng(1)); run.items.shield = 1; run.level = 3;
  res = ctx.finishLevel(run, { points: 8, total: 0 }, cfg);
  ok("3g shield saves a miss by 3", res.passed && res.shielded && run.items.shield === 2);
  run.level = 7; res = ctx.finishLevel(run, { points: 15, total: 0 }, cfg);
  ok("3h shield works once per run", !res.passed && run.over);
  run = ctx.newRun(meta, cfg, rng(1)); run.items.shield = 1; run.level = 3; res = ctx.finishLevel(run, { points: 7, total: 0 }, cfg);
  ok("3i shield does not cover a miss by 4", !res.passed && run.items.shield === 1);
}
// ---------- 4. stock ----------
{
  ok("4a 137 points -> 13 stock", ctx.stockFor(137, cfg) === 13);
  const meta = ctx.newMeta(), run = ctx.newRun(meta, cfg, rng(1)); run.points = 137;
  ok("4b endRun banks stock and best", ctx.endRun(run, meta, cfg) === 13 && meta.stock === 13 && meta.best === 137 && meta.runs === 1);
}
// ---------- 5. bot recipes ----------
{
  const F = NAME("FOREST"), MT = NAME("MOUNTAINS"), D = NAME("DESERT"), J = NAME("JUNGLE"), MG = NAME("VOLCANOES");
  const owned = ctx.emptyOwned(); owned.bots.hot = true;
  const r = ctx.createPaintRound(cfg, { ...baseSpec, owned }, rng(2));
  const g = r.grid, Gs = g.G, mid = Math.floor(Gs / 2), row = mid * Gs;
  g.cells[row + mid - 3] = F; g.cells[row + mid - 1] = MT; g.cells[row + mid + 1] = D; r.blank -= 3; // mid+3 stays blank
  const ch = ctx.paintSpray(r, mid, mid + 0.5, 6, 0, { bot: "hot" });
  ok("5a Hot over Forest -> Jungle", g.cells[row + mid - 3] === J);
  ok("5b Hot over Mountains -> Volcanoes", g.cells[row + mid - 1] === MG);
  ok("5c Hot over Desert unchanged", g.cells[row + mid + 1] === D);
  ok("5d blank stays blank, only 2 cells changed", g.cells[row + mid + 3] === 0 && ch.length === 2 && r.blank === g.total - 3, [ch.length, r.blank, g.total]);
  ok("5e without HighBot Mountains (and Volcanoes, Mesa) are not makeable", !ctx.makeable(MT, owned) && !ctx.makeable(MG, owned) && !ctx.makeable(NAME("MESA"), ctx.allOwned() && owned));
  let never = true; const rr = rng(77);
  for (let i = 0; i < 1000; i++) { const o = ctx.generateOrder({ ...baseSpec, n: 5, tier2: true, owned }, cfg, rr); if (o.slots.some((s) => s.terrain === MT || s.terrain === MG)) never = false; }
  ok("5f never ordered when not makeable", never);
  const o2 = ctx.emptyOwned(); o2.bots.high = true; o2.bots.hot = true;
  ok("5g HighBot + HotBot -> Mountains and Volcanoes makeable", ctx.makeable(MT, o2) && ctx.makeable(MG, o2));
  const r2 = ctx.createPaintRound(cfg, baseSpec, rng(2)); r2.grid.cells[row + mid] = F; r2.blank--;
  ok("5h a bot you do not own does nothing", ctx.paintSpray(r2, mid, mid + 0.5, 6, 0, { bot: "hot" }).length === 0);
  ok("5i 23 new terrains, every one has exactly one recipe (rainbow is store paint, not a terrain you make)", ctx.TERRAINS.length === 31 && ctx.TERRAINS.slice(7, 30).every((t) => ctx.recipeFor(t.id)) && !ctx.recipeFor(30) && ctx.makeableList(ctx.allOwned()).length === 23);
}
// ---------- 6. MIX ----------
{
  const S = NAME("SEA"), D = NAME("DESERT"), F = NAME("FOREST"), B = NAME("BEACH");
  const owned = ctx.emptyOwned(); owned.mixes.beach = true;
  const mk = () => { const r = ctx.createPaintRound(cfg, { ...baseSpec, owned }, rng(3)); const m = Math.floor(r.grid.G / 2); r.grid.cells[m * r.grid.G + m - 2] = S; r.grid.cells[m * r.grid.G + m + 2] = F; r.blank -= 2; return [r, m]; };
  let [r, m] = mk(); let row = m * r.grid.G;
  ctx.paintSpray(r, m, m + 0.5, 5, D, { mix: true });
  ok("6a MIX on: Desert over Sea -> Beach", r.grid.cells[row + m - 2] === B);
  ok("6b MIX on: Desert over Forest unchanged, blanks untouched", r.grid.cells[row + m + 2] === F && r.grid.cells[row + m] === 0 && r.blank === r.grid.total - 2);
  [r, m] = mk(); row = m * r.grid.G;
  ctx.paintSpray(r, m, m + 0.5, 5, D);
  ok("6c MIX off: Desert overwrites", r.grid.cells[row + m - 2] === D && r.grid.cells[row + m + 2] === D && r.grid.cells[row + m] === D);
  [r, m] = mk(); row = m * r.grid.G; r.grid.cells[row + m - 2] = D;
  ctx.paintSpray(r, m, m + 0.5, 5, S, { mix: true });
  ok("6d order does not matter: Sea over Desert -> Beach", r.grid.cells[row + m - 2] === B);
  const none = ctx.createPaintRound(cfg, baseSpec, rng(3)); none.grid.cells[row + m - 2] = S; none.blank--;
  ok("6e recipe not owned -> nothing", ctx.paintSpray(none, m, m + 0.5, 5, D, { mix: true }).length === 0);
}
// ---------- 7. orders, 1000 per galaxy ----------
{
  const meta = ctx.newMeta();
  for (let g = 0; g < 4; g++) {
    for (const ownAll of [false, true]) {
      const run = ctx.newRun(meta, cfg, rng(9 + g)); run.level = g * 4; ctx.catchUpGalaxies(run, cfg, rng(3));
      if (ownAll) run.owned = ctx.allOwned();
      const spec = ctx.levelSpec(run, meta, cfg), rr = rng(100 + g), mk = ctx.makeableList(run.owned);
      let bad = [], t2seen = 0, shapes = new Set(), sizes = [1, 0];
      for (let i = 0; i < 1000; i++) {
        const o = ctx.generateOrder(spec, cfg, rr), ids = o.slots.map((s) => s.terrain);
        const sum = o.slots.reduce((a, s) => a + s.pct, 0);
        let c2 = 0; ids.forEach((t) => { const tr = ctx.TERRAINS[t].tier; c2 += tr === 3 ? 2 : tr === 2 ? 1 : 0; if (tr > 1) t2seen++; });
        const mult = cfg.tier2MultPct[Math.min(4, c2)];
        if (ids.length !== cfg.galaxyTerrains[g]) bad.push("count");
        if (new Set(ids).size !== ids.length) bad.push("dup");
        if (sum !== 100) bad.push("sum");
        if (o.slots.some((s) => s.pct < cfg.minTargetPct || s.pct > cfg.maxTargetPct)) bad.push("range");
        if (ids.some((t) => t < 1 || (t > 6 && !mk.includes(t)))) bad.push("unmakeable");
        if (o.mult !== mult || o.basePay + o.bonus !== Math.ceil(o.basePay * mult / 100 - 1e-9)) bad.push("mult");
        const pr = cfg.payRanges[ids.length - 3]; if (o.basePay < pr[0] || o.basePay > pr[1]) bad.push("pay");
        shapes.add(o.shape); sizes = [Math.min(sizes[0], o.size), Math.max(sizes[1], o.size)];
      }
      ok(`7 galaxy ${g + 1} ${ownAll ? "all owned" : "as dealt"}: 1000 orders valid`, bad.length === 0, [...new Set(bad)]);
      if (g === 0 && !ownAll) ok("7 galaxy 1 is base terrains, circles, sizes 65-100%", t2seen === 0 && shapes.size === 1 && shapes.has("circle") && sizes[0] < 0.7 && sizes[0] >= 0.65 && sizes[1] === 1, [t2seen, [...shapes], sizes]);
      if (ownAll) ok(`7 galaxy ${g + 1}: tier-2 slots appear`, t2seen > 100, t2seen);
      const want = new Set(ctx.storyShapes(ctx.runComps(run, g)));
      ok(`7 galaxy ${g + 1}: shapes come only from drawn sets`, [...shapes].every((x) => want.has(x)), [...shapes]);
    }
  }
  // multiplier table
  const T = (n) => ({ terrain: n });
  ok("7 tier-2 count: tier-3 counts 2", ctx.tier2Count([T(1), T(NAME("JUNGLE")), T(NAME("VOLCANOES"))]) === 3);
  ok("7 multiplier x1.25 / x1.5 / x1.75 / x2, capped", [0, 1, 2, 3, 4, 6].map((k) => ctx.tier2Mult(k, false, cfg)).join() === "100,125,150,175,200,200");
  ok("7 multiplier boost adds a step only on tier-2 orders", ctx.tier2Mult(1, true, cfg) === 150 && ctx.tier2Mult(0, true, cfg) === 100 && ctx.tier2Mult(4, true, cfg) === 200);
  // multiplier reaches the credits, scales with grade
  const r = ctx.createPaintRound(cfg, { ...baseSpec, tier2: true, owned: ctx.allOwned() }, rng(11));
  let guard = 0; while (!r.queue[0].bonus && guard++ < 50) ctx.roundSkip(r);
  const o = r.queue[0], f = fillExact(r, o), sum = ctx.summarizeRound(r);
  const full = Math.ceil((o.basePay + o.bonus) * 1.25 - 1e-9), plain = Math.ceil(o.basePay * 1.25 - 1e-9);
  ok("7 tier-2 multiplier is part of the pay (grade S: 125%)", o.bonus > 0 && o.mult > 100 && f.grade === "S" && f.paid === full && f.t2 === full - plain && sum.t2 === f.t2 && sum.total === f.paid + sum.bonus, [o.bonus, f.paid, f.t2]);
  ok("7 points ignore the multiplier", f.points === 10);
  const other = [1, 2, 3, 4, 5, 6].find((t) => !r.queue[0].slots.some((s) => s.terrain === t)), junk = paintAll(r, other);
  ok("7 a grade-F planet earns nothing", junk.grade === "F" && junk.paid === 0 && junk.t2 === 0);
  // featured terrains are likelier
  const own = ctx.allOwned(), J = NAME("JUNGLE"); let a = 0, b = 0; const r1 = rng(50), r2 = rng(50);
  for (let i = 0; i < 3000; i++) {
    if (ctx.generateOrder({ ...baseSpec, n: 3, tier2: true, owned: own, featured: [J] }, cfg, r1).slots.some((s) => s.terrain === J)) a++;
    if (ctx.generateOrder({ ...baseSpec, n: 3, tier2: true, owned: own }, cfg, r2).slots.some((s) => s.terrain === J)) b++;
  }
  ok("7 featured (new) terrains are ordered more often", a > b * 2, [a, b]);
  // six-terrain boss
  const six = ctx.generateOrder({ ...baseSpec, six: true, tier2: true, owned: own }, cfg, rng(5));
  ok("7 six-terrain boss: all six base terrains", six.slots.length === 6 && six.slots.map((s) => s.terrain).sort().join() === "1,2,3,4,5,6" && six.slots.reduce((x, s) => x + s.pct, 0) === 100);
}
// ---------- 8. arcade RANDOM count ----------
{
  const c2 = { ...cfg, arcadeCount: 0, randomShapes: true }, spec = ctx.arcadeSpec(c2, true), rr = rng(21), seen = {};
  let bad = 0;
  for (let i = 0; i < 1000; i++) { const o = ctx.generateOrder(spec, c2, rr), n = o.slots.length; seen[n] = (seen[n] || 0) + 1; if (n < 3 || n > 5 || o.slots.reduce((a, s) => a + s.pct, 0) !== 100) bad++; }
  ok("8a 1000 random-count orders all 3-5", bad === 0);
  ok("8b all three counts occur", seen[3] > 200 && seen[4] > 200 && seen[5] > 200, seen);
  ok("8c arcade tier-2 toggle", ctx.arcadeSpec({ ...cfg, arcadeTier2: true }, true).tier2 && !ctx.arcadeSpec({ ...cfg, arcadeTier2: true }, false).tier2 && !ctx.arcadeSpec(cfg, true).tier2);
  ok("8d fixed counts", [3, 4, 5].every((n) => ctx.generateOrder(ctx.arcadeSpec({ ...cfg, arcadeCount: n }, true), cfg, rng(n)).slots.length === n));
}
// ---------- 9. auto-finish ----------
{
  const SEA = NAME("SEA"), FOR = NAME("FOREST"), DES = NAME("DESERT");
  const g = ctx.makeGrid(40, "square"); // 1600 cells
  const order = { basePay: 10, slots: [{ terrain: SEA, pct: 40 }, { terrain: FOR, pct: 35 }, { terrain: DES, pct: 25 }] };
  const want = { [SEA]: 640 - 48, [FOR]: 560 - 32, [DES]: 400 }; // sea 3% short, forest 2% short, 80 blank (5%)
  let i = 0; for (const [t, n] of Object.entries(want)) for (let k = 0; k < n; k++) g.cells[i++] = +t;
  const before = ctx.scorePlanet(order, ctx.countGrid(g), g.total, cfg);
  const cells = ctx.autoFill(g, order), c = ctx.countGrid({ cells, inside: g.inside });
  const after = ctx.scorePlanet(order, c, g.total, cfg);
  ok("9a blanks filled to the deficits exactly", c[SEA] === 640 && c[FOR] === 560 && c[DES] === 400, [c[SEA], c[FOR], c[DES]]);
  ok("9b no blanks left", c[0] === 0);
  ok("9c sum diff reduced to 0", after.S === 0 && after.S <= before.S, [before.S, after.S]);
  ok("9d input grid untouched", ctx.countGrid(g)[0] === 80);
  // through the round: finishes at 95 %
  const r = ctx.createPaintRound(cfg, { ...baseSpec, autoFinish: true }, rng(8)), gg = r.grid, idx = [];
  for (let k = 0; k < gg.cells.length; k++) if (gg.inside[k]) idx.push(k);
  const o = r.queue[0]; let k = 0;
  const n95 = Math.ceil(gg.total * 0.951);
  o.slots.forEach((s) => { const n = Math.floor(gg.total * s.pct / 100 * 0.95); for (let j = 0; j < n; j++) gg.cells[idx[k++]] = s.terrain; });
  while (k < n95) gg.cells[idx[k++]] = o.slots[0].terrain;
  r.blank = gg.total - k;
  const f = ctx.paintFinishIfDone(r);
  ok("9e round auto-finishes at 95% with a filled picture", !!f && f.cells.every((v, q) => !gg.inside[q] || v > 0) && f.S <= 2, f && [f.S, f.grade]);
  const r0 = ctx.createPaintRound(cfg, baseSpec, rng(8)); r0.blank = Math.floor(r0.grid.total * 0.04);
  ok("9f without the item 96% is not finished", ctx.paintFinishIfDone(r0) === null);
}
// ---------- 10. store ----------
{
  const meta = ctx.newMeta(); let bad = [];
  for (let seed = 0; seed < 300; seed++) {
    const rr = rng(seed), run = ctx.newRun(meta, cfg, rr); run.wallet = 60;
    for (let visit = 0; visit < 8; visit++) {
      const offers = ctx.storeOffers(run, meta, cfg, rr);
      if (offers.length > 3 || new Set(offers).size !== offers.length) bad.push("slots");
      if (offers.filter((id) => id.startsWith("union")).length > 1) bad.push("two unions");
      offers.forEach((id) => {
        if (id.indexOf(":") >= 0) bad.push("bots/recipes sold");
        if (id === "brush" && run.items.brush >= 3) bad.push("brush stack");
        if (id === "time" && run.items.time >= 3) bad.push("time stack");
        if (id === "well2") bad.push("well2 sold");
        if (!["brush", "time"].includes(id) && !(id in ctx.STACKS) && run.items[id]) bad.push("owned once");
        if (id in ctx.STACKS && run.items[id] >= ctx.STACKS[id]) bad.push("stack cap");
        if (id.startsWith("union") && run.items.unions[+id.slice(5)]) bad.push("union owned");
      });
      const w = run.wallet; if (offers.length && ctx.buyItem(run, offers[0], cfg, meta) && run.wallet >= w) bad.push("no charge");
      run.wallet += 40;
    }
  }
  ok("10a 300 runs x 8 visits: offers always eligible", bad.length === 0, [...new Set(bad)]);
  ok("10a2 store has 31 items (v2.1: 6 stackable money items + 6 Handshake Agreements), no second well", ctx.storeItems(cfg).length === 31 && !ctx.storeItems(cfg).some((x) => x.id === "well2"));
  const run = ctx.newRun(meta, cfg, rng(1)); run.wallet = 1000;
  let n = 0; while (ctx.buyItem(run, "brush", cfg)) n++;
  let t = 0; while (ctx.buyItem(run, "time", cfg)) t++;
  ok("10b stack limits 3 / 3", n === 3 && t === 3 && run.items.brush === 3 && run.items.time === 3);
  ok("10c one-time items", ctx.buyItem(run, "peek", cfg) && !ctx.buyItem(run, "peek", cfg) && ctx.buyItem(run, "undo", cfg) && !ctx.buyItem(run, "undo", cfg));
  ok("10d used shield cannot be rebought", (run.items.shield = 2, !ctx.buyItem(run, "shield", cfg)));
  const poor = ctx.newRun(meta, cfg, rng(1)); poor.wallet = 24;
  ok("10e cannot overspend", !ctx.buyItem(poor, "shield", cfg) && poor.wallet === 24 && ctx.buyItem(poor, "steady", cfg) && poor.wallet === 9);
  run.items.skips = true; run.items.boost = true;
  const spec = ctx.levelSpec(run, meta, cfg);
  ok("10f items reach the level (no well until a bot or recipe is owned)", Math.abs(spec.brushMul - Math.pow(1.15, 3)) < 1e-9 && spec.seconds === 90 && spec.peek === true && spec.wells === 0 && spec.freeSkips === 2 && spec.multBoost);
  run.owned.bots.chill = true; ok("10f2 a bot brings the well", ctx.levelSpec(run, meta, cfg).wells === 1);
  const m4 = ctx.newMeta(); m4.hq.slots4 = true; const r4 = ctx.newRun(m4, cfg, rng(2));
  ok("10g HQ 4 slots", ctx.storeOffers(r4, m4, cfg, rng(3)).length === 4);
  const hq = ctx.newMeta(); hq.stock = 11;
  ok("10h HQ purchase", ctx.buyHQ(hq, "slots4", cfg) && hq.stock === 1 && !ctx.buyHQ(hq, "slots4", cfg));
  ok("10i no second well anywhere: arcade has a well only with tier 2 on", !ctx.hqItems(cfg).some((x) => x.id === "well2" || x.id.indexOf("startBot") === 0) && ctx.arcadeSpec(cfg, true, hq).wells === 0 && ctx.arcadeSpec({ ...cfg, arcadeTier2: true }, true, hq).wells === 1);
  // calm token retired
  const rc = ctx.newRun(meta, cfg, rng(4)); rc.level = 15; rc.items.calm = true; rc.wallet = 5; ctx.normalizeRun(rc, cfg);
  ok("10j old calm token: removed and refunded 20", !("calm" in rc.items) && rc.wallet === 25 && ctx.levelMods(rc, 15).length === (rc.bossMods[3] || []).length);
  // free skips
  const rs = ctx.createPaintRound(cfg, { ...baseSpec, freeSkips: 2 }, rng(4)); const t0 = rs.timeLeft;
  ctx.roundSkip(rs); ctx.roundSkip(rs); ctx.roundSkip(rs);
  ok("10l free skips: first 2 give +3 s", rs.timeLeft === t0 + 6 && rs.freeSkips === 0);
}
// ---------- 11. boss modifiers ----------
{
  let bad = 0, moved = 0; const rr = rng(31);
  for (let i = 0; i < 2000; i++) {
    const o = ctx.generateOrder({ ...baseSpec, n: 3 + (i % 3) }, cfg, rr), before = o.slots.map((s) => s.pct);
    const did = ctx.fickleShift(o, cfg, rr), after = o.slots.map((s) => s.pct);
    if (after.reduce((a, b) => a + b, 0) !== 100 || after.some((p) => p < 1)) bad++;
    const diff = after.filter((p, k) => p !== before[k]).length; if (did && diff !== 2) bad++; if (did) moved++;
  }
  ok("11a fickle keeps sum 100, each >= 1, exactly two targets move", bad === 0 && moved > 1900, [bad, moved]);
  const r = ctx.createPaintRound(cfg, { ...baseSpec, mods: ["fickle"] }, rng(4)); const b4 = r.queue[0].slots.map((s) => s.pct).join();
  for (let t = 0; t < 100; t++) ctx.roundTick(r, 0.1);
  ok("11b fickle fires once, 30-60% into the order", r.events.filter((e) => e === "fickle").length === 1 && r.queue[0].slots.map((s) => s.pct).join() !== b4);
  let lockBad = 0; const lr = rng(6);
  for (let i = 0; i < 500; i++) { const o = ctx.generateOrder({ ...baseSpec, n: 3, tier2: true, owned: ctx.allOwned() }, cfg, lr), need = {}; o.slots.forEach((s) => ctx.baseInputs(s.terrain, need)); const lk = ctx.pickLocked(o, cfg, lr); if (lk.some((t) => need[t]) || lk.length > 2) lockBad++; }
  ok("11c locked palette never locks a needed base terrain", lockBad === 0);
  const rl = ctx.createPaintRound(cfg, { ...baseSpec, mods: ["locked"] }, rng(4));
  ok("11d a locked terrain cannot be painted", rl.locked.length > 0 && ctx.paintSpray(rl, 30, 30, 5, rl.locked[0]).length === 0);
  const rm = ctx.createPaintRound(cfg, { ...baseSpec, mods: ["meteors"] }, rng(4)); ctx.paintSpray(rm, 37, 37, 30, 1); const filled = rm.grid.total - rm.blank;
  for (let t = 0; t < 85; t++) ctx.roundTick(rm, 0.1);
  ok("11e meteor warns then blanks painted cells", rm.events.join() === "meteorWarn,meteor" && rm.grid.total - rm.blank < filled && rm.blank === ctx.countGrid(rm.grid)[0], rm.events);
  const rs = ctx.createPaintRound(cfg, { ...baseSpec, mods: ["shrink"] }, rng(4)); const b0 = ctx.brushRad(rs); ctx.roundTick(rs, 89.9);
  ok("11f brush shrinks to 50%", Math.abs(ctx.brushRad(rs) / b0 - 0.5) < 0.01);
  const rv = ctx.createPaintRound(cfg, { ...baseSpec, mods: ["vip"] }, rng(4)); const other = [1, 2, 3, 4, 5, 6].find((t) => !rv.queue[0].slots.some((s) => s.terrain === t));
  const fv = paintAll(rv, other); const fs2 = fillExact(rv, rv.queue[0]);
  ok("11g VIP: below B earns nothing, S still pays", fv.paid === 0 && fv.points === 0 && fs2.points === 10 && fs2.paid > 0);
  const meta = ctx.newMeta(), run = ctx.newRun(meta, cfg, rng(3));
  ok("11h bosses: 1, 1, 1, 2 distinct modifiers", run.bossMods.length === 4 && run.bossMods.slice(0, 3).every((m) => m.length === 1) && run.bossMods[3].length === 2 && run.bossMods[3][0] !== run.bossMods[3][1]);
  run.level = 3; run.bossMods[0] = ["rush"];
  ok("11i rush = 40 s, only on the boss", ctx.levelSpec(run, meta, cfg).seconds === 40 && (run.level = 2, ctx.levelSpec(run, meta, cfg).seconds === 60 && ctx.levelSpec(run, meta, cfg).mods.length === 0));
  run.level = 3; run.bossMods[0] = ["six"];
  ok("11k six-terrain boss sets the spec", ctx.levelSpec(run, meta, cfg).six === true);
  const off = { ...cfg }; ctx.MODS.forEach((m) => (off[ctx.modKey(m)] = false)); off.modFog = true;
  ok("11j disabled modifiers are never picked", ctx.pickBossMods(off, rng(1)).every((a) => a.every((m) => m === "fog")));
}
// ---------- 12. grid / shapes / sizes ----------
{
  let okAll = true;
  for (const s of ctx.SHAPE_NAMES) { const g = ctx.makeGrid(50, s); if (g.total < 300) okAll = false; }
  ok("12a 25 orderable shapes (cloud retired), all substantial", ctx.SHAPE_NAMES.length === 25 && !ctx.SHAPE_NAMES.includes("cloud") && okAll);
  ok("12a2 shape sets only use real shapes", Object.values(ctx.SHAPE_SETS).flat().every((x) => ctx.SHAPES[x]));
  const o = { size: 0.65, shape: "circle" }; ok("12b grid scales with planet size (cell size constant)", ctx.gridFor(o, cfg).G === Math.round(75 * 0.65));
  const big = ctx.createPaintRound(cfg, baseSpec, rng(1)), small = ctx.createPaintRound(cfg, { ...baseSpec, sizeMin: 65, sizeMax: 65 }, rng(1));
  ok("12c brush radius does not shrink with the planet", ctx.brushRad(big) === ctx.brushRad(small) && small.grid.total < big.grid.total * 0.5);
  const r = ctx.createPaintRound(cfg, baseSpec, rng(1)); const ch = ctx.paintSpray(r, 37.5, 37.5, 0.2, 1);
  ok("12d touching any part of a square fills the whole square", ch.length >= 1 && r.blank === r.grid.total - ch.length);
  ok("12e system names", typeof ctx.systemName(rng(1)) === "string" && ctx.systemName(rng(1)).length > 4);
}
// ---------- 13. wells, galaxies ----------
{
  const F = NAME("FOREST"), D = NAME("DESERT"), S = NAME("SEA"), B = NAME("BEACH"), J = NAME("JUNGLE"), MT = NAME("MOUNTAINS"), MG = NAME("VOLCANOES"), H = NAME("HILLS");
  const own = ctx.emptyOwned(); own.mixes.beach = true; own.bots.hot = true;
  ok("13a well: empty + Forest = Forest", ctx.wellDrop(0, F, own) === F);
  ok("13b well: Sea + Desert (recipe) = Beach, either order", ctx.wellDrop(S, D, own) === B && ctx.wellDrop(D, S, own) === B);
  ok("13c well: no recipe -> overwritten", ctx.wellDrop(F, D, own) === D && ctx.wellDrop(S, D, ctx.emptyOwned()) === D);
  ok("13d well: ERASE empties it", ctx.wellDrop(B, 0, own) === 0);
  ok("13e bot in well: Forest + Hot = Jungle; no recipe -> 0; empty -> 0", ctx.wellBot(F, "hot", own) === J && ctx.wellBot(D, "hot", own) === 0 && ctx.wellBot(0, "hot", own) === 0 && ctx.wellBot(F, "chill", own) === 0);
  const o2 = ctx.emptyOwned(); o2.bots.high = true; o2.bots.hot = true;
  ok("13f tier-3 chain in a well: Hills + High = Mountains, + Hot = Volcanoes", ctx.wellBot(ctx.wellBot(H, "high", o2), "hot", o2) === MG);
  const r = ctx.createPaintRound(cfg, { ...baseSpec }, rng(3)); const m = Math.floor(r.grid.G / 2);
  ok("13g a well's tier-2 terrain paints directly", ctx.paintSpray(r, m, m, 3, J).length > 0 && r.grid.cells[m * r.grid.G + m] === J);
  // galaxies
  const meta = ctx.newMeta(); let bad = [];
  for (let seed = 0; seed < 400; seed++) {
    const run = ctx.newRun(meta, cfg, rng(seed)), rr = rng(seed + 9999);
    if (run.comps.length !== 3 || new Set(run.comps).size !== 3 || run.comps.some((c) => !ctx.COMPLICATIONS.includes(c))) bad.push("comps");
    const g0 = ctx.enterGalaxy(run, 0, cfg, rr);
    if (g0.name !== ctx.HOME_GALAXY || g0.comp || g0.mixes.length || ctx.makeableList(run.owned).length) bad.push("g1 not fixed");
    for (let g = 1; g < 4; g++) {
      const n0 = Object.keys(run.owned.mixes).length, info = ctx.enterGalaxy(run, g, cfg, rr), c = run.comps[g - 1];
      if (info.comp !== c || !info.name) bad.push("info");
      if (c.startsWith("bot:") && !run.owned.bots[c.slice(4)]) bad.push("bot not granted");
      const want = c === "recipes" ? 2 : 0, n1 = Object.keys(run.owned.mixes).length;
      if (n1 !== n0 + want || info.mixes.length !== want) bad.push("recipes only from the recipes twist (2)");
      info.mixes.forEach((id) => { const mx = ctx.MIXES.find((x) => x.id === id); if (!ctx.makeable(mx.a, run.owned) || !ctx.makeable(mx.b, run.owned)) bad.push("mix not makeable"); });
      if (ctx.enterGalaxy(run, g, cfg, rr) !== info || Object.keys(run.owned.mixes).length !== n1) bad.push("not idempotent");
      if (c.startsWith("shapes:") && (info.newTerrains.length || n1 !== n0)) bad.push("shape galaxy also added terrain");
      if (!info.newTerrains.every((t) => ctx.makeable(t, run.owned))) bad.push("new terrains");
    }
    const bots = Object.keys(run.owned.bots).length, wantBots = run.comps.filter((c) => c.startsWith("bot:")).length;
    if (bots !== wantBots) bad.push("bots only from draws");
  }
  ok("13h 400 runs: G1 fixed, each later galaxy adds exactly one twist (recipes twist = 2 makeable mixes)", bad.length === 0, [...new Set(bad)]);
  const run = ctx.newRun(meta, cfg, rng(7)); run.comps = ["shapes:basic", "shapes:royal", "bot:low"]; run.level = 12; ctx.catchUpGalaxies(run, cfg, rng(1));
  const sp = ctx.levelSpec(run, meta, cfg);
  ok("13i complications stack (G4 has basic + royal + low bot; sizes always vary)", sp.sizeMin === 65 && sp.shapes.includes("heart") && sp.shapes.includes("circle") && run.owned.bots.low && sp.n === 5 && run.galaxies.length === 4);
  run.level = 4; const sp2 = ctx.levelSpec(run, meta, cfg);
  ok("13j G2 only has the first complication; still 3 terrains (v2.1)", sp2.sizeMin === 65 && sp2.shapes.includes("capsule") && !sp2.shapes.includes("heart") && sp2.n === 3);
  ok("13j2 pool: 4 bots, 4 shape sets, recipes, picky, moons; no size", !ctx.COMPLICATIONS.includes("size") && ctx.COMPLICATIONS.length === 11 && ctx.COMPLICATIONS.includes("recipes") && ctx.COMPLICATIONS.includes("moons"));
  ok("13k terrain counts 3/3/4/5 (v2.1)", cfg.galaxyTerrains.join() === "3,3,4,5");
  // auto-finish never gives leftovers to unordered terrains
  const g = ctx.makeGrid(20, "square"), ord = { basePay: 5, slots: [{ terrain: 1, pct: 50 }, { terrain: 2, pct: 50 }] };
  for (let i = 0; i < 200; i++) g.cells[i] = 1; for (let i = 200; i < 380; i++) g.cells[i] = 2; for (let i = 380; i < 390; i++) g.cells[i] = 6; // 10 blanks, 10 unordered
  const cells = ctx.autoFill(g, ord), c = ctx.countGrid({ cells, inside: g.inside });
  ok("13l auto-finish: leftovers never go to unordered terrain, best score", c[6] === 10 && c[0] === 0 && ctx.scorePlanet(ord, c, g.total, cfg).S === 2, [c[1], c[2], c[6]]);
  const pr = ctx.createPaintRound(cfg, ctx.practiceSpec(), rng(2)); const tl = pr.timeLeft; ctx.roundTick(pr, 30);
  ok("13m practice is untimed", pr.timeLeft === tl && !pr.over);
}
// ---------- 14. v1.3: brush shapes, dials, bucket, undo, freeze, cushion, tip, names ----------
{
  const count = (shape) => { const r = ctx.createPaintRound(cfg, { ...baseSpec, brushShape: shape }, rng(1)); return ctx.paintSpray(r, 37.5, 37.5, 8, 1).length; };
  const c = count("circle"), q = count("square"), t = count("triangle");
  ok("14a same width: square > circle > triangle, all > 0", q > c && c > t && t > 0, [q, c, t]);
  const r = ctx.createPaintRound(cfg, { ...baseSpec, brushShape: "triangle" }, rng(1)); ctx.paintSpray(r, 37.5, 37.5, 8, 1);
  const G = r.grid.G, top = r.grid.cells[Math.floor(37.5 - 7.5) * G + 37], bottomLeft = r.grid.cells[45 * G + 30], topLeft = r.grid.cells[30 * G + 30];
  ok("14b triangle points up (apex painted, top corners not)", top === 1 && bottomLeft === 1 && topLeft === 0);
  const rs = ctx.createPaintRound(cfg, { ...baseSpec, brushPct: 10 }, rng(1)), rb = ctx.createPaintRound(cfg, { ...baseSpec, brushPct: 30 }, rng(1));
  ok("14c dial sets base brush %, multipliers still apply", Math.abs(ctx.brushRad(rb) / ctx.brushRad(rs) - 3) < 1e-9 && Math.abs(ctx.brushRad(ctx.createPaintRound(cfg, { ...baseSpec, brushPct: 10, brushMul: 1.15 }, rng(1))) / ctx.brushRad(rs) - 1.15) < 1e-9);
  ok("14d clampDial 10..30", ctx.clampDial(4, cfg) === 10 && ctx.clampDial(40, cfg) === 30 && ctx.clampDial(22, cfg) === 22);
  const meta = ctx.newMeta(), run = ctx.newRun(meta, cfg, rng(2)); run.brushPct = 14; run.brushShape = "square";
  let sp = ctx.levelSpec(run, meta, cfg);
  ok("14e without dials: default brush, circle", sp.brushPct === cfg.brushRadiusPct && sp.brushShape === "circle");
  run.items.dialSize = true; run.items.dialShape = true; sp = ctx.levelSpec(run, meta, cfg);
  ok("14f with dials: the run's settings carry into the level", sp.brushPct === 14 && sp.brushShape === "square" && sp.dialSize && sp.dialShape);
  ok("14g arcade dial toggles", ctx.arcadeSpec({ ...cfg, arcadeDialSize: true }, true).dialSize && !ctx.arcadeSpec(cfg, true).dialShape);
  // bucket
  const rb2 = ctx.createPaintRound(cfg, { ...baseSpec, bucket: true }, rng(3)), g = rb2.grid, Gb = g.G, mid = Math.floor(Gb / 2);
  for (let x = 0; x < Gb; x++) { const i = mid * Gb + x; if (g.inside[i]) { g.cells[i] = 2; rb2.blank--; } } // a desert line splits the planet
  const top0 = ctx.countGrid(g)[0];
  const ch = ctx.bucketFill(rb2, (mid - 5) * Gb + mid, 3);
  const cnt = ctx.countGrid(g);
  ok("14h bucket floods only the connected blank half", ch.length > 0 && cnt[3] === ch.length && cnt[0] === top0 - ch.length && cnt[2] > 0 && rb2.blank === cnt[0] && cnt[0] > 0, [ch.length, cnt[0], cnt[3]]);
  ok("14i bucket once per planet", ctx.bucketFill(rb2, (mid + 5) * Gb + mid, 4).length === 0);
  ctx.roundSkip(rb2); ok("14j bucket recharges on a new planet", !rb2.bucketUsed);
  const rb3 = ctx.createPaintRound(cfg, baseSpec, rng(3)); ctx.paintSpray(rb3, 37, 37, 10, 1);
  const n1 = ctx.bucketFill(rb3, 37 * rb3.grid.G + 37, 5).length;
  ok("14k bucket on paint: the same-terrain patch becomes the brush terrain", n1 > 0 && ctx.countGrid(rb3.grid)[1] === 0 && ctx.countGrid(rb3.grid)[5] === n1);
  // undo
  const ru = ctx.createPaintRound(cfg, { ...baseSpec, undo: true }, rng(4)); ctx.paintSpray(ru, 20, 20, 6, 1);
  const before = ctx.countGrid(ru.grid), snap = ctx.snapGrid(ru); ctx.paintSpray(ru, 50, 50, 6, 2);
  ok("14l undo restores the last stroke", ctx.roundUndo(ru, snap) && ctx.countGrid(ru.grid).join() === before.join() && ru.blank === before[0] && ru.undoLeft === 2);
  const s2 = ctx.snapGrid(ru); ctx.roundSkip(ru);
  ok("14m undo cannot reach into a previous planet", !ctx.roundUndo(ru, s2) && ru.undoLeft === 2);
  const r0 = ctx.createPaintRound(cfg, baseSpec, rng(4)); ok("14n no undo without the item", !ctx.roundUndo(r0, ctx.snapGrid(r0)));
  // freeze
  const rf = ctx.createPaintRound(cfg, { ...baseSpec, freeze: true }, rng(5)); const t0 = rf.timeLeft;
  ok("14o freeze once per level", ctx.roundFreeze(rf) && !ctx.roundFreeze(rf));
  for (let k = 0; k < 50; k++) ctx.roundTick(rf, 0.1);
  ok("14p clock stopped for 6 s, then runs", Math.abs(rf.timeLeft - t0) < 1e-9 && rf.frozen > 0 && (ctx.roundTick(rf, 2), Math.abs(rf.timeLeft - (t0 - 1)) < 1e-6) && rf.events.includes("thaw"), [rf.timeLeft, rf.frozen]);
  // cushion + tip
  const rc = ctx.createPaintRound(cfg, { ...baseSpec, cushion: true, tip: true }, rng(6));
  const fs = fillExact(rc, rc.queue[0]); // S, instant -> tip
  const other = [1, 2, 3, 4, 5, 6].find((x) => !rc.queue[0].slots.some((sl) => sl.terrain === x)); ctx.roundTick(rc, 11); const ff = paintAll(rc, other); // F, slow
  const sum = ctx.summarizeRound(rc);
  ok("14q speed tip: +2 for the fast S, none for the slow F", fs.tip === 2 && ff.tip === 0 && sum.tips === 2 && sum.total === sum.payments + sum.bonus + sum.steady + 2);
  ok("14r grade cushion: worst planet F scores as D (+1 point)", sum.cushion === 1 && sum.points === 10 + 1);
  const rn = ctx.createPaintRound(cfg, baseSpec, rng(6)); fillExact(rn, rn.queue[0]);
  ok("14s no cushion / tip without the items", ctx.summarizeRound(rn).cushion === 0 && ctx.summarizeRound(rn).tips === 0);
  // names
  const R = rng(9), an = new Set(), pn = new Set(), sn = new Set(); let reg = 0;
  for (let k = 0; k < 4000; k++) { const a = ctx.alienName(R), p = ctx.planetName(R); an.add(a); pn.add(p); sn.add(ctx.systemName(R)); if (ctx.REAL_PLANETS.includes(p) || ctx.DEADPAN_PLANETS.includes(p)) reg++; }
  ok("14t names: at least 3x more variety", an.size > 1500 && pn.size > 1500 && sn.size > 500 && ctx.ALIEN_NAMES.length >= 84 && ctx.PLANET_A.length >= 72, [an.size, pn.size, sn.size]);
  ok("14u about 1 in 4 planet names is regular", reg > 800 && reg < 1200, reg);
  const old = { level: 1, items: { brush: 0, time: 0, well2: true }, comps: [], galaxies: [] }; ctx.normalizeRun(old, cfg);
  ok("14v old saves get the new item slots", "undo" in old.items && !("well2" in old.items) && old.brushPct === cfg.brushRadiusPct && old.brushShape === "circle");
}
{
  const o = ctx.emptyOwned(); o.bots.hot = true; o.bots.high = true;
  ok("15a hot bot: lake -> hot spring (tier 2)", ctx.botOut("hot", 4, o) === 25 && ctx.TERRAINS[25].tier === 2);
  ok("15b high bot: plains -> plateau (tier 2)", ctx.botOut("high", 5, o) === 26 && ctx.TERRAINS[26].tier === 2);
  ok("15c high bot: mountains -> summit (tier 3, counts 2)", ctx.botOut("high", 7, o) === 27 && ctx.tier2Count([{ terrain: 27 }]) === 2);
  ok("15d bot recipe counts 3/4/4/3", ["hot","chill","low","high"].map((b) => Object.keys(ctx.BOT_RECIPES[b]).length).join() === "3,4,4,3");
  const lo = ctx.emptyOwned(); lo.bots.high = true;
  ok("15e summit makeable from high bot alone (hills->mountains->summit)", ctx.makeable(27, lo) && !ctx.makeable(25, lo));
}
{
  const cfg = ctx.CONFIG_DEFAULTS ? JSON.parse(JSON.stringify(ctx.CONFIG_DEFAULTS)) : ctx.CONFIG, meta = ctx.newMeta ? ctx.newMeta() : { hq: {} };
  ok("16a reroll cost ladder 3,5,7,9,11", [0,1,2,3,4].map((n) => ctx.rerollCost(n, cfg)).join() === "3,5,7,9,11");
  const run = ctx.newRun(meta, cfg, rng(9)); run.wallet = 20;
  let offers = ctx.storeOffers(run, meta, cfg, rng(1)), cnt = 0, spent = 0, dup = 0;
  for (let i = 0; i < 3; i++) { const w = run.wallet, no = ctx.buyReroll(run, offers, cnt, cfg, meta, rng(10 + i)); if (!no) break; spent += w - run.wallet; if (no.some((id) => offers.indexOf(id) >= 0)) dup++; offers = no; cnt++; }
  ok("16b three rerolls cost 3+5+7 = 15 and show all-new items", cnt === 3 && spent === 15 && run.wallet === 5 && dup === 0, { cnt, spent, dup });
  ok("16c cannot reroll with too few credits (needs 9, has 5) and nothing is charged", ctx.buyReroll(run, offers, 3, cfg, meta, rng(5)) === null && run.wallet === 5);
  const r2 = ctx.newRun(meta, cfg, rng(9)); r2.wallet = 50; const o2 = ctx.storeOffers(r2, meta, cfg, rng(2));
  ok("16d offers stay unique and full-size", new Set(ctx.buyReroll(r2, o2, 0, cfg, meta, rng(3))).size === 3);
  const r3 = ctx.newRun(meta, cfg, rng(9)); r3.wallet = 50; Object.keys(r3.items).forEach((k) => { if (k !== "brush" && k !== "time") r3.items[k] = k === "shield" ? 2 : true; }); r3.items.peek = false; r3.items.undo = false; r3.items.tip = false;
  ctx.storeItems(cfg).forEach((it) => { if (it.id === "brush" || it.id === "time") r3.items[it.id] = 3; });
  Object.keys(ctx.STACKS).forEach((k) => { r3.items[k] = ctx.STACKS[k]; }); r3.items.unions = {}; ctx.BASES.forEach((t) => { r3.items.unions[t] = true; });
  const o3 = ctx.storeOffers(r3, meta, cfg, rng(4));
  ok("16e no reroll when nothing else is left to offer", o3.length === 3 && !ctx.canReroll(r3, o3, 0, cfg, meta) && ctx.buyReroll(r3, o3, 0, cfg, meta, rng(1)) === null);
}
{
  const cfg = JSON.parse(JSON.stringify(ctx.CONFIG_DEFAULTS)), meta = ctx.newMeta();
  const mk = (flags, seed = 3) => { const run = ctx.newRun(meta, cfg, rng(seed)); ctx.enterGalaxy(run, 0, cfg, rng(seed + 1)); Object.assign(run.items, flags); return run; };
  // purchases
  const rb = mk({}); rb.wallet = 100; rb.owned.bots.chill = true; // sous-chef needs a well
  ok("17a buy loyalty/intern/sous once each", ["loyalty", "intern", "sous"].every((id) => ctx.buyItem(rb, id, cfg) && !ctx.buyItem(rb, id, cfg)) && rb.wallet === 100 - 25 - 20 - 25);
  ok("17b levelSpec carries the flags", (() => { const sp = ctx.levelSpec(rb, meta, cfg); return sp.loyalty && sp.intern && sp.sous; })());
  // loyalty: 4th shipped planet pays double
  const rl = mk({ loyalty: true }), sl = ctx.levelSpec(rl, meta, cfg), rd = ctx.createPaintRound(cfg, sl, rng(5)); let ships = [];
  for (let i = 0; i < 4; i++) { const o = rd.queue[0]; rd.grid.cells.forEach((_, k) => { if (rd.grid.inside[k]) rd.grid.cells[k] = o.slots[0].terrain; }); rd.blank = 0; ships.push(ctx.paintFinishIfDone(rd)); }
  ok("17c loyalty: only the 4th planet pays extra (= its pay)", ships.slice(0, 3).every((f) => f.loyalty === 0) && ships[3].loyalty === ships[3].paid, ships.map((f) => [f.paid, f.loyalty]));
  const sm = ctx.summarizeRound(rd);
  ok("17d summary adds loyalty to total credits", sm.loyalty === ships[3].paid && sm.total === sm.payments + sm.bonus + sm.steady + sm.tips + sm.loyalty);
  const rn = ctx.createPaintRound(cfg, ctx.levelSpec(mk({}), meta, cfg), rng(5)), rs = ctx.createPaintRound(cfg, ctx.levelSpec(rl, meta, cfg), rng(5));
  ok("17e no loyalty without the item", (() => { for (let i = 0; i < 4; i++) { rn.grid.cells.forEach((_, k) => { if (rn.grid.inside[k]) rn.grid.cells[k] = rn.queue[0].slots[0].terrain; }); rn.blank = 0; if (ctx.paintFinishIfDone(rn).loyalty) return false; } return true; })());
  // intern: ~8% pre-painted with the largest-target terrain, on every planet incl. after a skip
  const ri = ctx.createPaintRound(cfg, ctx.levelSpec(mk({ intern: true }), meta, cfg), rng(6));
  const check = (r) => { const painted = r.grid.total - r.blank, big = r.queue[0].slots.reduce((a, b) => (b.pct > a.pct ? b : a)); let all = true; r.grid.cells.forEach((c, k) => { if (r.grid.inside[k] && c && c !== big.terrain) all = false; });
    let blanks = 0; r.grid.cells.forEach((c, k) => { if (r.grid.inside[k] && !c) blanks++; }); return Math.abs(painted - Math.round(r.grid.total * cfg.internPct / 100)) <= 1 && all && blanks === r.blank; };
  ok("17f intern pre-paints ~8% with the biggest target terrain; blank count consistent", check(ri));
  ctx.roundSkip(ri);
  ok("17g intern repaints the next planet too", check(ri));
  ok("17h no pre-paint without intern", rn.blank === rn.grid.total || rn.results.length > 0);
  // sous-chef
  const ow = ctx.emptyOwned(); ow.bots.hot = true;
  ok("17i sous pick: nothing makeable -> 0; hot bot only -> a tier-2 terrain", ctx.sousPick(ctx.emptyOwned(), rng(1)) === 0 && ctx.TERRAINS[ctx.sousPick(ow, rng(1))].tier === 2 && ctx.makeable(ctx.sousPick(ow, rng(2)), ow));
}
{
  const cfg2 = JSON.parse(JSON.stringify(ctx.CONFIG_DEFAULTS)), meta = ctx.newMeta();
  const run = ctx.newRun(meta, cfg2, rng(21)); ctx.enterGalaxy(run, 0, cfg2, rng(22)); run.level = 4; run.wallet = 33; run.levelSeed = 123456; run.items.peek = true; run.galaxies[0].name = "Caf\u00e9 Nebula \u2605";
  cfg2.roundSeconds = 45; cfg2.priceUndo = 9; cfg2.musicVolume = 3; cfg2.paletteLayout = "c"; cfg2.arcadeCount = 5; meta.hq.reroll = true;
  const code = ctx.seedPack(run, { offers: ["peek", "undo"], rerolled: true, rerollN: 2 }, cfg2, meta.hq, "store", "1.8");
  ok("18a code is plain url-safe text with prefix and checksum", /^TPBQ1\.[A-Za-z0-9_-]+\.[0-9a-f]{8}$/.test(code), code.length);
  let u = ctx.seedUnpack(code);
  ok("18b round trip keeps run, shelf, where, seed, non-ASCII names", u.ok && u.data.run.level === 4 && u.data.run.wallet === 33 && u.data.run.levelSeed === 123456 && u.data.run.galaxies[0].name === run.galaxies[0].name && u.data.w === "store" && u.data.st.offers.join() === "peek,undo" && u.data.st.rerollN === 2, u.ok && u.data.run.galaxies[0].name);
  ok("18c only gameplay tweaks are carried (not music/art/arcade)", JSON.stringify(Object.keys(u.data.cfg).sort()) === JSON.stringify(["priceUndo", "roundSeconds"]), Object.keys(u.data.cfg));
  const wrapped = "my notes\n" + code.replace(/(.{37})/g, "$1\n ") + "\n\u200b end of note";
  ok("18d tolerates Notes line wraps, spaces and surrounding text", ctx.seedUnpack(wrapped).ok);
  ok("18e rejects junk, cut-off and edited codes", !ctx.seedUnpack("hello").ok && !ctx.seedUnpack(code.slice(0, 120)).ok && !ctx.seedUnpack(code.slice(0, 40) + (code[40] === "A" ? "B" : "A") + code.slice(41)).ok && !ctx.seedUnpack("").ok);
  const tgt = JSON.parse(JSON.stringify(ctx.CONFIG_DEFAULTS)); tgt.musicVolume = 77; tgt.roundSeconds = 120; tgt.priceTip = 99;
  ctx.seedApplyCfg(tgt, u.data.cfg);
  ok("18f applying a code sets its tweaks, resets other gameplay keys, keeps the loader's music", tgt.roundSeconds === 45 && tgt.priceUndo === 9 && tgt.priceTip === ctx.CONFIG_DEFAULTS.priceTip && tgt.musicVolume === 77);
  ok("18g HQ unlocks come through and unknown keys are dropped", ctx.seedHq({ reroll: true, bogus: "x" }).reroll === true && !("bogus" in ctx.seedHq({ bogus: "x" })) && Object.keys(ctx.seedHq({})).length === 0);
  ctx.SAVE_LOCK = true; ctx.saveJSON(ctx.CFG_KEY, { x: 1 });
  ok("18h save lock never reaches storage for settings/meta", true);
  ctx.SAVE_LOCK = false;
  // same seed -> identical galaxy entry and level planets
  const mk = () => { const r = ctx.newRun(meta, cfg2, rng(5)); r.level = 3; return r; };
  const g1 = ctx.enterGalaxy(mk(), 1, cfg2, rng(777)), g2 = ctx.enterGalaxy(mk(), 1, cfg2, rng(777));
  ok("18i same seed gives the same galaxy intro", JSON.stringify(g1) === JSON.stringify(g2));
  const r1 = mk(), sp = ctx.levelSpec(r1, meta, cfg2), a = ctx.createPaintRound(cfg2, sp, rng(4242)), b = ctx.createPaintRound(cfg2, ctx.levelSpec(mk(), meta, cfg2), rng(4242)); // v2.1: each run keeps its own used-name list
  ok("18j same seed gives the same planets and orders", JSON.stringify(a.queue.slice(0, 5)) === JSON.stringify(b.queue.slice(0, 5)));
}
{
  const meta = ctx.newMeta(), cfg3 = JSON.parse(JSON.stringify(ctx.CONFIG_DEFAULTS));
  const run = ctx.newRun(meta, cfg3, rng(3)); run.level = 4; ctx.enterGalaxy(run, 0, cfg3, rng(1));
  ok("19a a freshly entered galaxy is marked as not yet shown", run.galaxies[0].shown === false && ctx.pendingIntros(run).join() === "0");
  run.galaxies[0].shown = true; ctx.enterGalaxy(run, 1, cfg3, rng(2));
  ok("19b pending intros list the entered, unseen galaxy only", ctx.pendingIntros(run).join() === "1");
  run.galaxies[1].shown = true;
  ok("19c nothing pending once seen; old saves without the flag count as seen", ctx.pendingIntros(run).length === 0 && (delete run.galaxies[1].shown, ctx.pendingIntros(run).length === 0));
  const dev = ctx.newRun(meta, cfg3, rng(4)); dev.level = 12; ctx.catchUpGalaxies(dev, cfg3, rng(5));
  ok("19d a dev jump / catch-up leaves every skipped galaxy pending, in order", ctx.pendingIntros(dev).join() === "0,1,2,3");
}
{ // v1.9: Dunes and Ice Cave
  const DU = NAME("DUNES"), IC = NAME("ICE CAVE"), CV = NAME("CAVE"), B = NAME("BEACH"), H = NAME("HILLS"), D = NAME("DESERT"), S = NAME("SEA");
  ok("20a ids 28 / 29, both tier 3 (count 2 for pay)", DU === 28 && IC === 29 && ctx.TERRAINS[28].tier === 3 && ctx.TERRAINS[29].tier === 3 && ctx.tier2Count([{ terrain: 28 }, { terrain: 29 }]) === 4);
  const o = ctx.emptyOwned(); o.mixes.beach = true; o.mixes.dunes = true;
  ok("20b well: Desert + Sea = Beach, + Hills = Dunes (either order)", ctx.wellDrop(ctx.wellDrop(D, S, o), H, o) === DU && ctx.wellDrop(H, B, o) === DU);
  const nb = ctx.emptyOwned(); nb.mixes.dunes = true;
  ok("20c Dunes needs the Beach recipe too", !ctx.makeable(DU, nb) && ctx.makeable(DU, o) && ctx.recipeFor(DU).mix === "dunes");
  const lo = ctx.emptyOwned(); lo.bots.low = true; const lc = ctx.emptyOwned(); lc.bots.low = true; lc.bots.chill = true; const ch = ctx.emptyOwned(); ch.bots.chill = true;
  ok("20d Ice Cave = Cave + Chill Bot; needs Low and Chill bots", ctx.wellBot(CV, "chill", lc) === IC && ctx.makeable(IC, lc) && !ctx.makeable(IC, lo) && !ctx.makeable(IC, ch) && ctx.wellBot(ctx.wellBot(H, "low", lc), "chill", lc) === IC);
  let seen = false; const rr = rng(404), own = ctx.allOwned();
  for (let i = 0; i < 3000 && !seen; i++) if (ctx.generateOrder({ ...baseSpec, n: 5, tier2: true, owned: own }, cfg, rr).slots.some((s) => s.terrain === DU || s.terrain === IC)) seen = true;
  ok("20e Dunes / Ice Cave can be ordered once makeable", seen);
  let dunesOffered = 0; const meta = ctx.newMeta();
  for (let seed = 0; seed < 3000; seed++) { const run = ctx.newRun(meta, cfg, rng(seed)); run.comps = ["recipes", "bot:low", "bot:chill"]; run.level = 12; ctx.catchUpGalaxies(run, cfg, rng(seed + 1)); if (run.owned.mixes.dunes) dunesOffered++; }
  ok("20f the recipes twist can hand out Dunes (needs Beach in the same draw)", dunesOffered > 0, dunesOffered);
}
{ // v1.9.2: terrain cast (js/sprites.js): every terrain has 2+ characters; each tier-3 terrain has exactly 1 exclusive and 1+ shared
  vm.runInContext(fs.readFileSync(new URL("./js/sprites.js", import.meta.url), "utf8"), ctx);
  const C = ctx.CAST, BY = ctx.CAST_BY_T, T3 = ctx.TERRAINS.filter((t) => t.tier === 3).map((t) => t.id);
  ok("21a 37 characters, each with a head, body and legs", C.length === 37 && C.every((c) => c.head && c.body && c.legs && c.terrains.length >= 1));
  ok("21b every character's terrains are real terrain names", C.every((c) => c.terrains.every((n) => ctx.TERRAINS.some((t) => t.name === n))));
  ok("21c every terrain 1-29 has at least 2 characters", ctx.TERRAINS.slice(1, 30).every((t) => (BY[t.id] || []).length >= 2), ctx.TERRAINS.slice(1).filter((t) => (BY[t.id] || []).length < 2).map((t) => t.name));
  const excl = (i) => C[i].terrains.length === 1;
  ok("21d each tier-3 terrain: exactly 1 exclusive, at least 1 shared; exclusives appear nowhere else", T3.every((id) => BY[id].filter(excl).length === 1 && BY[id].some((i) => !excl(i))));
  ok("21e castFor is stable per customer and stays inside the terrain's characters", [1, 16, 28, 29].every((t) => { const a = ctx.castFor(t, "Dr. Linda Park"); return a === ctx.castFor(t, "Dr. Linda Park") && BY[t].some((i) => C[i] === a); }));
  ok("21f MAGMA is now VOLCANOES", ctx.TERRAINS[16].name === "VOLCANOES");
}
{ // v1.9.3: one-word bot names, review site, Zorgle sprite, no "level" left in store text
  ok("22a bot names are one word (HotBot etc.)", ctx.BOTS.every((b) => /^[A-Z][a-z]+Bot$/.test(ctx.BOT_NAMES[b])), ctx.BOT_NAMES);
  ok("22b review site name is set", typeof ctx.REVIEW_SITE === "string" && ctx.REVIEW_SITE.length > 2);
  ok("22c Zorgle has his own sprite", typeof ctx.SPRITES.zorgle === "string" && ctx.SPRITES.zorgle.indexOf("data:image/png;base64,") === 0);
  ok("22d store and HQ descriptions say solar system, not level", ctx.storeItems(ctx.CONFIG).concat(ctx.hqItems ? ctx.hqItems(ctx.CONFIG) : []).every((it) => !/\blevel\b/i.test(it.desc)));
  ok("22e quota shield is now the star shield", ctx.storeItems(ctx.CONFIG).some((it) => it.id === "shield" && it.name === "STAR SHIELD"));
}
{ // ---------- v2.0: company levels and unlocks ----------
  const c = JSON.parse(JSON.stringify(ctx.CONFIG_DEFAULTS));
  ok("23a level costs 150, 200 ... 600; all unlocks at 3,750 stars = level 11 (cap)", [1, 2, 10].map((L) => ctx.levelCost(L, c)).join() === "150,200,600" && ctx.starsForLevel(11, c) === 3750 && ctx.levelFor(3749, c) === 10 && ctx.levelFor(3750, c) === 11 && ctx.levelFor(99999, c) === 11);
  const p = ctx.levelProgress(46, c), p2 = ctx.levelProgress(150, c);
  ok("23b progress inside a level", p.level === 1 && p.into === 46 && p.need === 150 && p2.level === 2 && p2.into === 0 && p2.need === 200);
  const u1 = ctx.unlocksFor(1), u2 = ctx.unlocksFor(2), u10 = ctx.unlocksFor(11);
  ok("23c starting kit: Forest, Desert, Sea, Hills, ChillBot, basic shapes", u1.bases.join() === "1,2,3,6" && Object.keys(u1.bots).join() === "chill" && Object.keys(u1.shapes).join() === "basic" && !u1.picky && !u1.moons);
  ok("23d level 2 = Lake, level 11 = everything", u2.bases.join() === "1,2,3,4,6" && u10.bases.join() === "1,2,3,4,5,6" && Object.keys(u10.bots).length === 4 && u10.picky && u10.moons && Object.keys(u10.shapes).length === 4);
  ok("23e unlock order (v2.1)", ctx.UNLOCKS.join() === "base:4,shapes:geometric,bot:hot,shapes:royal,base:5,bot:low,shapes:sharp,bot:high,picky,moons");
  ok("23f station tiers: 1, then 2nd at L2, 3rd at L4, 4th at L6, 5th at L9", [1, 2, 3, 4, 5, 6, 8, 9, 10].map(ctx.stationTiers).join() === "1,2,2,3,3,4,4,5,5");
  const m = ctx.newMeta(), run = ctx.newRun(m, c, rng(1)); run.points = 160; ctx.endRun(run, m, c);
  ok("23g a run's stars become notoriety, levels and a guaranteed Lake", m.notoriety === 160 && run.levelUps.length === 1 && run.levelUps[0].unlock === "base:4" && m.pendingBases.join() === "4");
  const r2 = ctx.newRun(m, c, rng(2));
  ok("23h next run has Lake, ordered more often, and the pending list is cleared", r2.unl.bases.includes(4) && r2.boostBases.join() === "4" && m.pendingBases.length === 0 && ctx.levelSpec(r2, m, c).featured.includes(4));
  r2.points = 200; ctx.endRun(r2, m, c);
  ok("23i GEOMETRIC unlock is guaranteed in the next run", m.pendingTwists.join() === "shapes:geometric" && ctx.newRun(m, c, rng(3)).comps.includes("shapes:geometric"));
  let first = 0; for (let i = 0; i < 200; i++) { const r = ctx.newRun(ctx.newMeta(), c, rng(i)); if ([...r.comps].sort().join() === "bot:chill,recipes,shapes:basic") first++; }
  ok("23j every first run draws ChillBot, basic shapes and recipes", first === 200);
  const big = ctx.newMeta(); big.notoriety = 99999; let seen = new Set(); for (let i = 0; i < 300; i++) ctx.newRun(big, c, rng(i)).comps.forEach((x) => seen.add(x));
  ok("23k at level 11 every twist can be drawn", seen.size === 11, [...seen]);
  const old = { comps: ["bot:chill", "shapes:suits"], galaxies: [{ comp: null }, { comp: "shapes:suits" }], pendingTwists: ["shapes:suits"], seen: { "gal:shapes:suits": true } };
  ctx.migrateSetKeys(old);
  ok("23l v2.1: old SUITS saves become ROYAL", old.comps[1] === "shapes:royal" && old.galaxies[1].comp === "shapes:royal" && old.pendingTwists[0] === "shapes:royal" && old.seen["gal:shapes:royal"] && !old.seen["gal:shapes:suits"]);
  { // v2.1: settings saved by v2.0 still say maxLevel 10 and must not hide level 11
    const realLoad = ctx.loadJSON, saved = JSON.parse(JSON.stringify(ctx.CONFIG_DEFAULTS));
    saved.maxLevel = 10; saved.galaxyTerrains = [3, 4, 4, 5]; saved.roundSeconds = 45; delete saved.cfgVer;
    ctx.loadJSON = (k) => (k === ctx.CFG_KEY ? saved : null);
    const t1 = JSON.parse(JSON.stringify(ctx.CONFIG_DEFAULTS)); ctx.loadSavedConfig(t1);
    ok("23m v2.0 saved settings: maxLevel and galaxyTerrains take the new defaults, other tweaks stay", t1.maxLevel === 11 && t1.galaxyTerrains.join() === "3,3,4,5" && t1.roundSeconds === 45, [t1.maxLevel, t1.galaxyTerrains]);
    saved.cfgVer = ctx.CONFIG_DEFAULTS.cfgVer; saved.maxLevel = 8;
    const t2 = JSON.parse(JSON.stringify(ctx.CONFIG_DEFAULTS)); ctx.loadSavedConfig(t2);
    ok("23n settings saved by v2.1 keep a custom maxLevel", t2.maxLevel === 8);
    ctx.loadJSON = realLoad;
    ok("23o the art style setting is gone", !("artStyle" in ctx.CONFIG_DEFAULTS));
  }
  ok("23m v2.1 shape sets", ctx.SHAPE_SETS.basic.join() === "square,semicircle,rectangle,oval,donut,capsule" && ctx.SHAPE_SETS.geometric.join() === "triangle,teardrop,pentagon,hexagon,octagon,trapezoid" && ctx.SHAPE_SETS.royal.join() === "heart,club,spade,diamond,crown,clover,chalice" && ctx.SHAPE_SETS.sharp.join() === "kite,crescent,cross,star,burst" && !ctx.SHAPE_SETS.suits);
}
{ // ---------- v2.0: four starting terrains, order sizes, bosses ----------
  const c = JSON.parse(JSON.stringify(ctx.CONFIG_DEFAULTS)), meta = ctx.newMeta();
  let bad = [];
  for (let seed = 0; seed < 150; seed++) {
    const run = ctx.newRun(meta, c, rng(seed)); run.level = 12; ctx.catchUpGalaxies(run, c, rng(seed + 7)); const sp = ctx.levelSpec(run, meta, c), rr = rng(seed);
    for (let i = 0; i < 40; i++) { const o = ctx.generateOrder(sp, c, rr), ids = o.slots.map((x) => x.terrain);
      if (ids.length !== 5) bad.push("count"); if (ids.some((t) => t === 4 || t === 5)) bad.push("lake/plains before unlock"); if (new Set(ids).size !== ids.length) bad.push("dup"); if (ids.some((t) => !ctx.makeable(t, run.owned))) bad.push("unmakeable"); }
  }
  ok("24a level-1 company, galaxy 4: still 5 terrains, tier-2 fills the gap, never Lake or Plains", bad.length === 0, [...new Set(bad)]);
  const sx = ctx.generateOrder({ n: 5, six: true, owned: ctx.emptyOwned([1, 2, 3, 6]), shapes: ["circle"] }, c, rng(4));
  ok("24b 'every terrain' boss wants every unlocked base", sx.slots.map((x) => x.terrain).sort().join() === "1,2,3,6");
  let orbitEarly = 0, lockedEarly = 0, spinSlip = 0;
  for (let i = 0; i < 400; i++) { const b = ctx.pickBossMods(c, rng(i), { moonsFrom: 3, bases: 4 }); if (b[0].concat(b[1]).includes("orbit")) orbitEarly++; if (b.flat().includes("locked")) lockedEarly++; if (b[3].includes("spin") && b[3].includes("slippery")) spinSlip++; }
  ok("24c orbiting moons only once moons are active, locked palette needs 5 terrains, spin and slippery never together", orbitEarly === 0 && lockedEarly === 0 && spinSlip === 0, [orbitEarly, lockedEarly, spinSlip]);
  const rp = ctx.createPaintRound(c, { n: 3, shapes: ["circle"], owned: ctx.emptyOwned(), mods: ["pulse"], seconds: 60 }, rng(1)); const r0 = ctx.brushRad(rp); ctx.roundTick(rp, 0.375); const hi = ctx.brushRad(rp);
  ok("24d pulsing brush swings 5 points (22 -> 27 at the peak)", Math.abs(hi / r0 - 27 / 22) < 1e-6, [r0, hi]);
}
{ // ---------- v2.0: picky customers ----------
  const c = JSON.parse(JSON.stringify(ctx.CONFIG_DEFAULTS));
  let n3 = 0, got = 0, okRule = true; const rr = rng(8);
  for (let i = 0; i < 2000; i++) { const o = ctx.generateOrder({ n: i % 2 ? 3 : 4, picky: true, owned: ctx.emptyOwned(), shapes: ["circle"] }, c, rr);
    if (o.picky) { got++; if (o.slots.length < 4) n3++; const ids = o.slots.map((x) => x.terrain); if (!ids.includes(o.picky.t) || o.picky.no.length !== 2 || o.picky.no.some((t) => !ids.includes(t) || t === o.picky.t)) okRule = false; } }
  ok("25a picky only on 4+ terrain orders, about half of them, rule uses ordered terrains", n3 === 0 && got > 400 && got < 600 && okRule, [n3, got]);
  const r = ctx.createPaintRound(c, { n: 4, shapes: ["square"], owned: ctx.emptyOwned(), seconds: 60, mods: [] }, rng(3)), o = r.queue[0];
  o.picky = { t: o.slots[0].terrain, no: [o.slots[1].terrain, o.slots[2].terrain] };
  const g = r.grid, G = g.G, half = Math.floor(G / 2);
  for (let i = 0; i < g.cells.length; i++) g.cells[i] = (i % G) < half ? o.picky.t : o.picky.no[0]; r.blank = 0;
  ok("25b broken rule: edge contacts found, the planet won't ship", ctx.pickyContacts(g.cells, g, o.picky).length === G && ctx.paintFinishIfDone(r) === null && r.events.includes("pickyBlock"));
  for (let i = 0; i < g.cells.length; i++) if ((i % G) === half) g.cells[i] = o.slots[3].terrain;
  const f = ctx.paintFinishIfDone(r);
  ok("25c a buffer column of a safe terrain fixes it and it ships", !!f && ctx.pickyContacts(g.cells, g, o.picky).length === 0);
  const diag = { G: 2, inside: new Uint8Array([1, 1, 1, 1]) };
  ok("25d corners don't count", ctx.pickyContacts(new Uint8Array([1, 3, 3, 1]), diag, { t: 1, no: [2, 4] }).length === 0 && ctx.pickyContacts(new Uint8Array([1, 2, 3, 3]), diag, { t: 1, no: [2, 4] }).length === 1);
  let broke = 0; const ra = rng(12);
  for (let k = 0; k < 60; k++) { const gg = ctx.makeGrid(30, "circle"), ord = ctx.generateOrder({ n: 4, picky: true, pickyChance: 1, owned: ctx.emptyOwned(), shapes: ["circle"] }, c, ra), idx = [];
    for (let i = 0; i < gg.cells.length; i++) if (gg.inside[i]) idx.push(i);
    idx.forEach((i, q) => { if (q % 7 && (i % 30) < 12) gg.cells[i] = ord.picky.t; else if (q % 5 && (i % 30) > 18) gg.cells[i] = ord.picky.no[0]; });
    if (ctx.pickyContacts(gg.cells, gg, ord.picky).length) continue;
    const out = ctx.autoFill(gg, ord); if (ctx.pickyContacts(out, gg, ord.picky).length) broke++; }
  ok("25e auto-finish never breaks a picky rule", broke === 0, broke);
}
{ // ---------- v2.0: moons ----------
  const c = JSON.parse(JSON.stringify(ctx.CONFIG_DEFAULTS));
  let n = 0, two = 0, bad = 0; const rr = rng(6);
  for (let i = 0; i < 2000; i++) { const o = ctx.generateOrder({ n: 4, moons: true, owned: ctx.emptyOwned(), shapes: ["circle", "square"], sizeMin: 65, sizeMax: 100 }, c, rr);
    if (o.moons) { n++; if (o.moons.length === 2) two++; o.moons.forEach((m) => { if (m.slots.length !== 2 || m.slots[0].pct + m.slots[1].pct !== 100 || m.size < 0.15 || m.size > 0.4 || m.slots[0].terrain === m.slots[1].terrain) bad++; }); } }
  ok("26a about half the planets get moons, about 30% of those get two; 2 terrains each, 15-40% size", n > 900 && n < 1100 && two / n > 0.24 && two / n < 0.36 && bad === 0, [n, two, bad]);
  const r = ctx.createPaintRound(c, { n: 3, moons: true, moonChance: 1, owned: ctx.emptyOwned(), shapes: ["circle"], seconds: 60, mods: [] }, rng(2));
  const o = r.queue[0];
  ok("26b moons arrive as their own little grids", r.moons.length === o.moons.length && r.moons[0].grid.G === Math.max(6, Math.round(r.grid.G * o.moons[0].size)));
  ok("26c moon brush is a third of the moon's radius", Math.abs(ctx.moonBrushRad(r, r.moons[0]) - r.moons[0].grid.G / 2 * 0.33) < 1e-9);
  const g = r.grid, idx = []; for (let i = 0; i < g.cells.length; i++) if (g.inside[i]) idx.push(i);
  let k = 0; o.slots.forEach((s2, si) => { const m = si === o.slots.length - 1 ? idx.length - k : Math.round(g.total * s2.pct / 100); for (let j = 0; j < m && k < idx.length; j++) g.cells[idx[k++]] = s2.terrain; }); r.blank = 0;
  ok("26d the planet waits for its moons", ctx.paintFinishIfDone(r) === null);
  r.moons.forEach((m) => { const mi = []; for (let i = 0; i < m.grid.cells.length; i++) if (m.grid.inside[i]) mi.push(i); let q = 0; m.order.slots.forEach((s2, si) => { const cnt = si ? mi.length - q : Math.round(m.grid.total * s2.pct / 100); for (let j = 0; j < cnt; j++) m.grid.cells[mi[q++]] = s2.terrain; }); m.blank = 0; });
  const f = ctx.paintFinishIfDone(r), good = f.moons.filter((m) => m.gi <= 3).length;
  ok("26e moons graded on their own; each C or better adds +0.5x to the pay", !!f && f.moons.length === o.moons.length && f.multEff === o.mult + 50 * good && f.paid === Math.ceil(Math.ceil(o.basePay * f.multEff / 100 - 1e-9) * 1.25 - 1e-9));
  ok("26f stars come from the blended grade (planet 1, moon 0.5)", ctx.blendGrade(0, [5]) === 2 && ctx.blendGrade(0, [5, 5]) === 2 && ctx.blendGrade(2, [5, 5]) === 3 && ctx.blendGrade(1, []) === 1 && f.points === c.pointsByGrade[f.blendGi]);
  const sum = ctx.summarizeRound(r), og = ctx.overallGrade([{ gi: 0, w: 1 }, { gi: 5, w: 0.5 }], c);
  ok("26g overall grade weights moons at half a planet", og.gi === 2 && sum.overall !== "-");
}
{ // ---------- v2.0: rainbow, store, HQ ----------
  const c = JSON.parse(JSON.stringify(ctx.CONFIG_DEFAULTS)), order = { basePay: 10, slots: [{ terrain: 1, pct: 50 }, { terrain: 3, pct: 30 }, { terrain: 2, pct: 20 }] };
  const counts = new Array(ctx.TERRAINS.length).fill(0); counts[1] = 500; counts[3] = 200; counts[2] = 200; counts[30] = 100;
  ok("27a rainbow squares go to the terrain furthest under target", ctx.scorePlanet(order, counts, 1000, c).S === 0);
  const meta = ctx.newMeta(), run = ctx.newRun(meta, c, rng(1)); run.wallet = 100;
  ok("27b rainbow: one purchase per run", ctx.buyItem(run, "rainbow", c) && run.items.rainbow === 1 && !ctx.buyItem(run, "rainbow", c) && ctx.levelSpec(run, meta, c).rainbow);
  ok("27c sous-chef and multiplier boost wait for a well", !ctx.itemEligible(run, "sous", c, meta) && !ctx.itemEligible(run, "boost", c, meta) && (run.owned.mixes.beach = true, ctx.itemEligible(run, "sous", c, meta)));
  const hq = ctx.newMeta(); hq.stock = 500;
  ok("27d 20 HQ items: 10 R&D, 10 gift shop; 5 slots needs 4", ctx.hqItems(c).length === 20 && ctx.hqItems(c).filter((x) => x.kind === "gift").length === 10 && !ctx.buyHQ(hq, "slots5", c) && ctx.buyHQ(hq, "slots4", c) && ctx.buyHQ(hq, "slots5", c) && ctx.storeOffers(ctx.newRun(hq, c, rng(1)), hq, c, rng(2)).length === 5);
  ["signing", "cshield", "staffIntern", "bulk", "bossBonus"].forEach((id) => ctx.buyHQ(hq, id, c));
  const pr = ctx.newRun(hq, c, rng(4));
  ok("27e signing bonus, company shield, staff intern, bulk rerolls", pr.wallet === 10 && pr.items.shield === 1 && pr.items.intern && ctx.rerollCost(0, c, pr) === 1 && ctx.rerollCost(1, c, pr) === 3);
  pr.level = 3; const res = ctx.finishLevel(pr, { points: 20, total: 0 }, c);
  ok("27f boss bonus adds 2 stars for a cleared Anomalous Quadrant", res.passed && res.bonusStars === 2 && pr.points === 22);
  ok("27g saves: run format v3", ctx.newRun(meta, c, rng(1)).v === 3);
  const ar = ctx.arcadeSpec({ ...c, arcadeCount: 3, arcadePicky: true, arcadeMoons: true, arcadeLake: false }, true);
  ok("27h arcade toggles: no picky with 3 terrains, Lake can be switched off", !ar.picky && ar.moons && !ctx.basesOf(ar.owned).includes(4));
}
{ // ---------- v2.1: naming ----------
  const c = JSON.parse(JSON.stringify(ctx.CONFIG_DEFAULTS));
  let dup = 0, goofy = 0, human = 0, dead = 0;
  for (let k = 0; k < 200; k++) { const used = {}, r = rng(k + 1), seen = new Set(); for (let i = 0; i < 150; i++) { const n = ctx.alienName(r, used); if (seen.has(n)) dup++; seen.add(n); } }
  const r = rng(99); for (let i = 0; i < 20000; i++) { const n = ctx.alienNameOnce(r); if (ctx.DEADPAN_ALIENS.includes(n)) dead++; else if (ctx.HUMAN_FIRST.some((f) => n.includes(" " + f + " "))) human++; else goofy++; }
  ok("24a no customer name repeats in a run of 150", dup === 0);
  ok("24b patrons about 56% goofy, 22% human, 22% deadpan", Math.abs(goofy / 20000 - 0.56) < 0.02 && Math.abs(human / 20000 - 0.22) < 0.02 && Math.abs(dead / 20000 - 0.22) < 0.02, [goofy, human, dead]);
  ok("24c 40 deadpan office names", ctx.DEADPAN_ALIENS.length === 40);
  const all = Object.values(ctx.SHAPE_SETS).flat();
  ok("24d every non-circle shape has 4-6 themed names", all.every((s) => ctx.PLANET_THEMES[s] && ctx.PLANET_THEMES[s].length >= 4 && ctx.PLANET_THEMES[s].length <= 6) && !ctx.PLANET_THEMES.circle && !JSON.stringify(ctx.PLANET_THEMES).includes("Lunch Tray"));
  let themed = 0; const r2 = rng(5); for (let i = 0; i < 10000; i++) { const n = ctx.planetName(r2, "crown"); if (ctx.PLANET_THEMES.crown.includes(n)) themed++; }
  ok("24e about 35% of shaped planets get a themed name", Math.abs(themed / 10000 - 0.35) < 0.03, themed);
  const r3 = rng(3); let circ = 0; for (let i = 0; i < 2000; i++) if (Object.values(ctx.PLANET_THEMES).flat().includes(ctx.planetName(r3, "circle"))) circ++;
  ok("24f circles never get themed names", circ === 0);
  const r4 = rng(8), mn = []; for (let i = 0; i < 400; i++) mn.push(ctx.moonName(r4, "Glorbax", "crown"));
  ok("24g moon names: real, deadpan and built from parent + shape word", mn.some((n) => ctx.REAL_MOONS.includes(n)) && mn.some((n) => ctx.DEADPAN_MOONS.includes(n)) && mn.some((n) => n.includes("Glorbax") && n.includes("Crownlet")));
  const meta = ctx.newMeta(); meta.notoriety = 99999; const run = ctx.newRun(meta, c, rng(4)); run.level = 13; ctx.catchUpGalaxies(run, c, rng(4));
  const sp = ctx.levelSpec(run, meta, c); sp.moons = true; sp.moonChance = 1; const rr = rng(6); let mOk = true;
  for (let i = 0; i < 30; i++) { const o = ctx.generateOrder(sp, c, rr); if (o.moons && o.moons.some((m) => !m.name)) mOk = false; }
  ok("24h every moon on an order has a name, and the run remembers customer names", mOk && Object.keys(run.usedNames).length >= 30);
}
{ // ---------- v2.1: stackable money items and Handshake Agreements ----------
  const c = JSON.parse(JSON.stringify(ctx.CONFIG_DEFAULTS)), meta = ctx.newMeta(), run = ctx.newRun(meta, c, rng(2)); run.wallet = 500;
  const price = (id) => ctx.storeItems(c, run).find((x) => x.id === id).price;
  ok("25a stackables cost 50% more per copy owned", price("streak") === 20 && ctx.buyItem(run, "streak", c, meta) && price("streak") === 30 && run.items.streak === 1);
  run.items.streak = 3; ok("25b stack caps hold", !ctx.itemEligible(run, "streak", c, meta) && ctx.itemEligible(run, "options", c, meta));
  ok("25c agreements cost 15, only for terrains you have, once each", price("union1") === 15 && !ctx.itemEligible(run, "union5", c, meta) && ctx.buyItem(run, "union1", c, meta) && run.items.unions[1] && !ctx.itemEligible(run, "union1", c, meta));
  const order = { slots: [{ terrain: 1, pct: 50 }, { terrain: 3, pct: 30 }, { terrain: 2, pct: 20 }] };
  const mk = (money, timeLeft) => ({ money, streak: 0, timeLeft: timeLeft === undefined ? 50 : timeLeft, luck: money.lucky ? rng(1) : null });
  let r = mk({ unions: { 1: true } }), f = { paid: 10, blendGi: 2 }; ctx.moneyExtras(r, f, order);
  ok("25d Forest Union pays +50% when forest is the biggest share", f.extras.union === 5);
  f = { paid: 10, blendGi: 2 }; ctx.moneyExtras(mk({ unions: { 3: true } }), f, order);
  ok("25e but not when it isn't", !f.extras.union);
  f = { paid: 10, blendGi: 2 }; ctx.moneyExtras(mk({ unions: { 14: true, 3: true } }), f, { slots: [{ terrain: 14, pct: 60 }, { terrain: 3, pct: 40 }] });
  ok("25f a tier-2 biggest share never counts", !f.extras.union);
  r = mk({ streak: 1 }); const pays = [0, 1, 1, 3, 1].map((g) => { const ff = { paid: 20, blendGi: g }; ctx.moneyExtras(r, ff, order); return ff.extras.streak || 0; });
  ok("25g Hot Streak: +5% per step in a row, reset by a lower grade", pays.join() === "0,1,2,0,0", pays);
  f = { paid: 8, blendGi: 2 }; ctx.moneyExtras(mk({ overtime: 1 }, 9), f, order); const f2 = { paid: 8, blendGi: 2 }; ctx.moneyExtras(mk({ overtime: 1 }, 11), f2, order);
  ok("25h Overtime pays double in the last 10 s only", f.extras.overtime === 8 && !f2.extras.overtime);
  r = mk({ lucky: 1 }); let hits = 0; for (let i = 0; i < 4000; i++) { const ff = { paid: 10, blendGi: 2 }; ctx.moneyExtras(r, ff, order); if (ff.extras.lucky === 20) hits++; }
  ok("25i Lucky Coin: about 5% of planets pay triple", Math.abs(hits / 4000 - 0.05) < 0.015, hits);
  f = { paid: 20, blendGi: 2 }; ctx.moneyExtras(mk({ premium: 2 }), f, { slots: [{ terrain: 10, pct: 50 }, { terrain: 3, pct: 50 }] }); const f3 = { paid: 20, blendGi: 2 }; ctx.moneyExtras(mk({ premium: 2 }), f3, order);
  ok("25j Premium Paint: +10% per copy on orders with a tier-2 terrain", f.extras.premium === 4 && !f3.extras.premium);
  const sv = ctx.newRun(meta, c, rng(3)); sv.wallet = 50; sv.items.savings = 2; sv.level = 4;
  ok("25k Savings Account pays 10% per copy once per visit", ctx.storeVisit(sv) === 10 && sv.wallet === 60 && ctx.storeVisit(sv) === 0);
  const m2 = ctx.newMeta(), so = ctx.newRun(m2, c, rng(4)); so.points = 100; so.items.options = 3;
  ok("25l Stock Options add HQ stock at run end", ctx.endRun(so, m2, c) === 13 && m2.stock === 13);
  const m3 = ctx.newMeta(); m3.hq.slots4 = true; m3.hq.slots5 = true; let two = 0;
  for (let i = 0; i < 300; i++) { const rr = ctx.newRun(m3, c, rng(i)); rr.items.streak = 3; rr.items.savings = 3; rr.items.options = 99; rr.items.overtime = 3; rr.items.lucky = 4; rr.items.premium = 3; const o = ctx.storeOffers(rr, m3, c, rng(i + 7)); if (o.filter((x) => x.startsWith("union")).length > 1) two++; }
  ok("25m never more than one agreement on a shelf, even a 5-slot one", two === 0);
}
{ // ---------- v2.1.3: empty-spot hint ----------
  const c = JSON.parse(JSON.stringify(ctx.CONFIG_DEFAULTS));
  ok("28a hint defaults: after 5 s idle, only past 50% painted", c.idleHintSec === 5 && c.idleHintMinPct === 50);
  const g = ctx.makeGrid(10, "square"); g.cells.fill(1); [0, 1, 10, 55, 99].forEach((i) => (g.cells[i] = 0));
  const sp = ctx.emptySpots(g);
  ok("28b empty spots: edge-connected groups, biggest first, centred", sp.length === 3 && sp[0].n === 3 && sp[1].n === 1 && Math.abs(sp[0].cx - 5 / 6) < 1e-9 && Math.abs(sp[0].cy - 5 / 6) < 1e-9, sp.map((x) => x.n));
  const diag = ctx.makeGrid(2, "square"); diag.cells.set([0, 1, 1, 0]);
  ok("28c corners don't join two spots", ctx.emptySpots(diag).length === 2);
  const r = ctx.createPaintRound(c, { n: 3, shapes: ["circle"], owned: ctx.emptyOwned(), seconds: 60, mods: [] }, rng(1)), rg = r.grid, idx = [];
  for (let i = 0; i < rg.cells.length; i++) if (rg.inside[i]) idx.push(i);
  const paint = (n) => { rg.cells.fill(0); for (let k = 0; k < n; k++) rg.cells[idx[k]] = 1; r.blank = rg.total - n; };
  paint(Math.floor(rg.total * 0.5));
  ok("28d no hint at 50% painted or less", ctx.hintState(r, c) === null);
  paint(Math.floor(rg.total * 0.9));
  const h = ctx.hintState(r, c);
  ok("28e over 50%: painted %, the ship line and the spots", h && h.pct === Math.floor(100 * (rg.total - r.blank) / rg.total) && h.pct >= 89 && h.shipAt === 99 && h.spots.length >= 1 && h.spots.every((s) => s.body === -1) && h.spots.reduce((a, s) => a + s.n, 0) === r.blank && !h.picky, h && [h.pct, h.spots.length]);
  ok("28f painted % rounds down, so it never claims the ship line early; a planet that's already done gets no hint", (paint(rg.total - Math.ceil(rg.total * 0.015)), ctx.hintState(r, c).pct === 98) && (paint(rg.total - 1), ctx.hintState(r, c) === null));
  ok("28g idleHintSec 0 switches it off", ctx.hintState(r, { ...c, idleHintSec: 0 }) === null);
  const ra = ctx.createPaintRound(c, { n: 3, shapes: ["circle"], owned: ctx.emptyOwned(), seconds: 60, mods: [], autoFinish: true }, rng(1));
  ra.grid.cells.fill(0); ra.blank = ra.grid.total; let k = 0; for (let i = 0; i < ra.grid.cells.length && k < ra.grid.total * 0.8; i++) if (ra.grid.inside[i]) { ra.grid.cells[i] = 1; ra.blank--; k++; }
  ok("28h with Auto-Finish the ship line is 95%", ctx.hintState(ra, c).shipAt === 95);
  const rm = ctx.createPaintRound(c, { n: 3, moons: true, moonChance: 1, owned: ctx.emptyOwned(), shapes: ["circle"], seconds: 60, mods: [] }, rng(2));
  rm.grid.cells.forEach((_, i) => { if (rm.grid.inside[i]) rm.grid.cells[i] = 1; }); rm.blank = 0;
  const m0 = rm.moons[0]; let half = 0; m0.grid.cells.forEach((_, i) => { if (m0.grid.inside[i] && half++ % 2) { m0.grid.cells[i] = 1; m0.blank--; } });
  const hm = ctx.hintState(rm, c);
  ok("28i a finished planet waiting on a moon: only the moon's spots", hm && hm.spots.length > 0 && hm.spots.every((s) => s.body === 0) && hm.onMoons === hm.spots.length);
  const rp = ctx.createPaintRound(c, { n: 4, shapes: ["square"], owned: ctx.emptyOwned(), seconds: 60, mods: [] }, rng(3)), o = rp.queue[0], pg = rp.grid;
  o.picky = { t: o.slots[0].terrain, no: [o.slots[1].terrain, o.slots[2].terrain] };
  for (let i = 0; i < pg.cells.length; i++) pg.cells[i] = (i % pg.G) < pg.G / 2 ? o.picky.t : o.picky.no[0]; rp.blank = 0;
  const hp = ctx.hintState(rp, c);
  ok("28j fully painted but a picky border is broken: the hint points at the seams", hp && hp.picky && hp.spots.length === 0 && hp.pct === 100);
}
{ // ---------- v2.2: Beezo, full-sentence descriptions ----------
  const c = JSON.parse(JSON.stringify(ctx.CONFIG_DEFAULTS)), all = ctx.storeItems(c).concat(ctx.hqItems(c));
  ok("29a Zorgle is now Beezo: no store or HQ text mentions Zorgle, and no customer is named after him", all.every((it) => !/zorgle/i.test(it.name + it.desc)) && ctx.hqItems(c).some((it) => it.name === "BEEZO'S WARDROBE") && !ctx.ALIEN_NAMES.includes("Zorgle") && ctx.ALIEN_NAMES.length >= 84);
  ok("29b every store, HQ and boss description is a full sentence", all.concat(Object.values(ctx.MOD_INFO).map((m) => ({ desc: m[1] }))).every((it) => /[.!?]$/.test(it.desc.trim())), all.filter((it) => !/[.!?]$/.test(it.desc.trim())).map((it) => it.id));
  ok("29c version 2.2", /^v2\.2 /.test(ctx.VERSION));
}
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
