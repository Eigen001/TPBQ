"use strict";
var VERSION = "v2.2 build 2026-12-19 (lore, Beezo, new review cards)";

/* ================= PURE LOGIC (no DOM) - tested by logic.test.mjs ================= */
// THE one tunable object. Everything here is live-editable in the settings panel.
var CONFIG_DEFAULTS = {
  roundSeconds: 60,
  canvasDiameterPct: 70,            // MAX planet diameter as % of screen width
  GRID: 75,                         // squares across a full-size planet
  minTargetPct: 6,
  maxTargetPct: 73,
  paletteLayout: "b",               // a = card grid | b = tray + tools column | c = label chips (all 2 rows x 4)
  musicStyle: "chip",               // chip | wave | funk
  brushRadiusPct: 22,               // brush radius as % of the MAX planet radius
  paintFinishPct: 99,               // planet auto-finishes at this % covered
  idleHintSec: 5,                   // v2.1.3: after this many seconds without painting, empty spots flash red (0 = off)
  idleHintMinPct: 50,               // v2.1.3: ... but only once the planet is more than this % painted
  brushOffsetY: 5,                  // px the spray lands above the finger
  gradeMaxSum: [4, 10, 18, 28, 40], // S, A, B, C, D (inclusive); above = F
  payPct: [125, 100, 75, 50, 25, 0],
  bonusMC: [10, 5, 3, 1, 0, -5],
  payRanges: [[3, 8], [7, 12], [9, 15], [12, 18]], // 3, 4, 5, 6 terrains
  skipEnabled: true,
  skipPenaltySec: 0,
  debugLivePct: false,
  countdown: true,
  musicVolume: 60,
  haptics: true,                    // iPhone (iOS 17.4+ Safari) / Android vibration
  hapticPaintMs: 70,                // min ms between haptic ticks while painting
  sfxVolume: 80,
  // ----- story -----
  pointsByGrade: [10, 7, 5, 3, 1, 0],
  stockPerPoints: 10,
  quotasG1: [7, 8, 9, 11],          // L1-L3, boss (set for 60 s rounds)
  quotasG2: [11, 12, 13, 16],
  quotasG3: [15, 16, 17, 20],
  quotasG4: [19, 20, 21, 25],
  galaxyTerrains: [3, 3, 4, 5], // v2.1: galaxy 2 stays at 3; its twist is the step up
  sizeVarRange: [65, 100],          // planet size % (every mode, every galaxy)
  // ----- tier 2 / 3 -----
  tier2SlotChance: 0.35,
  tier2MultPct: [100, 125, 150, 175, 200], // credit multiplier on base pay for 0-4+ tier-2 slots (a tier-3 slot counts 2)
  featuredWeight: 3,                // terrains new in this galaxy are this many times likelier in orders
  // ----- store -----
  storeSlots: 3,
  priceBrush: 20, priceTime: 20, pricePeek: 15, priceAuto: 20, priceSteady: 15,
  rerollBase: 3, rerollStep: 2, priceLoyalty: 25, priceIntern: 20, priceSous: 25, loyaltyEvery: 4, internPct: 8, priceSkips: 15, priceBoost: 20, priceShield: 25,
  maxBrushStacks: 3, maxTimeStacks: 3,
  brushStackMul: 1.15, timeStackSec: 10, peekSec: 5, autoFinishPct: 95,
  freeSkipCount: 2, freeSkipSec: 3, shieldMargin: 3,
  priceDialSize: 20, priceDialShape: 15, priceUndo: 15, priceFreeze: 20, priceBucket: 25, priceCushion: 20, priceTip: 15,
  // v2.1 stackable money items (each copy you own costs stackPriceStep more) and the Handshake Agreements
  priceStreak: 20, priceSavings: 25, priceOptions: 30, priceOvertime: 20, priceLucky: 20, pricePremium: 20, priceUnion: 15, stackPriceStep: 0.5,
  dialMinPct: 10, dialMaxPct: 30, dialStepPct: 2, undoCount: 3, freezeSec: 6, tipSec: 10, tipCredits: 2,
  // ----- HQ (Stock prices) -----
  hqSlots: 10, hqReroll: 6, hqHeadStart: 6, hqBigBrush: 5, hqSuns: 3, hqHats: 3,
  hqSlots5: 25, hqSigning: 15, hqCShield: 30, hqBulk: 12, hqBossBonus: 20, hqStaffIntern: 35,
  hqPlat: 8, hqMetal: 8, hqOutline: 6, hqBackdrop: 10, hqWardrobe: 6, hqEotm: 4, hqParking: 5, hqBigSign: 4,
  signingMC: 10, bulkRerollOff: 2, bossBonusStars: 2,
  // ----- v2.0: company levels (notoriety = every Run Star ever earned) -----
  levelBase: 150, levelStep: 50, maxLevel: 11,
  solarLightSteps: 32,              // v2.1.1: how many cached light directions each orbiting planet has (was 16)
  cfgVer: 21,                       // bumped when a saved setting has to be replaced by a new default (see loadSavedConfig)
  pickyChance: 0.5, moonChance: 0.5, twoMoonChance: 0.3, moonSizeRange: [15, 40], moonBrushPct: 33, moonBonusPct: 50,
  priceRainbow: 20, rainbowSec: 5,
  pulseAmpPct: 5, pulseSec: 1.5, slipperySpeed: 0.33, orbitDegPerSec: 40,
  // ----- arcade -----
  arcadeCount: 3,                   // 3 | 4 | 5 | 0 = random per order
  randomShapes: false,
  arcadeTier2: false,
  arcadeTier2Unlocked: true,        // later gate: reach Galaxy 2 in story
  arcadeDialSize: false, arcadeDialShape: false,
  arcadeLake: true, arcadePlains: true, arcadePicky: false, arcadeMoons: false,
  // ----- boss modifiers -----
  modHidden: true, hiddenShowSec: 5,
  modShrink: true, shrinkToPct: 50,
  modMeteors: true, meteorEverySec: 8, meteorWarnSec: 0.7, meteorSizeMul: 1.5,
  modSpin: true, spinDegPerSec: 6,
  modMirror: true,
  modRush: true, rushSeconds: 40,
  modVip: true,
  modFickle: true, fickleShiftMin: 5, fickleShiftMax: 10, fickleOrderSec: 15,
  modFog: true, fogRadiusMul: 2, fogFadeSec: 1.5,
  modLocked: true, lockedCount: 2, lockedEverySec: 10,
  modSix: true,
  modPulse: true, modSlippery: true, modOrbit: true,
  planetShade: "AB", // v2.1: AB = subtle cushion while painting, full sunlit sphere on review (also A, B, C, off)
  solarPlanetScale: 1.2, // v2.1: planets in the review-screen solar system are 20% bigger so the sun-facing shading reads
};
function T(id, name, color, tier) { return { id: id, name: name, color: color, tier: tier }; }
var TERRAINS = [
  T(0, "BLANK", [24, 27, 40], 0),
  T(1, "FOREST", [34, 120, 52], 1), T(2, "DESERT", [222, 184, 98], 1), T(3, "SEA", [24, 58, 150], 1),
  T(4, "LAKE", [120, 215, 235], 1), T(5, "PLAINS", [196, 232, 160], 1), T(6, "HILLS", [176, 64, 44], 1),
  T(7, "MOUNTAINS", [138, 84, 66], 2), T(8, "JUNGLE", [22, 96, 52], 2), T(9, "TUNDRA", [176, 204, 192], 2),
  T(10, "ICEBERG", [150, 200, 240], 2), T(11, "VALLEY", [132, 186, 84], 2), T(12, "CANYON", [200, 112, 44], 2),
  T(13, "DEEP SEA", [20, 44, 110], 2), T(14, "ARCTIC", [226, 238, 244], 2), T(15, "CAVE", [104, 78, 70], 2),
  T(16, "VOLCANOES", [120, 26, 18], 3), // v1.9.2: was MAGMA
  T(17, "SWAMP", [104, 136, 72], 2), T(18, "OASIS", [84, 190, 160], 2), T(19, "PRAIRIE", [212, 204, 116], 2),
  T(20, "SAVANNA", [198, 172, 84], 2), T(21, "BEACH", [244, 220, 160], 2), T(22, "ESTUARY", [60, 146, 196], 2),
  T(23, "MESA", [190, 92, 58], 3), T(24, "SHRUBLAND", [160, 150, 84], 3),
  T(25, "HOT SPRING", [168, 220, 208], 2), T(26, "PLATEAU", [184, 168, 136], 2), T(27, "SUMMIT", [122, 134, 150], 3),
  T(28, "DUNES", [184, 155, 216], 3), T(29, "ICE CAVE", [59, 53, 128], 3), // v1.9
  T(30, "RAINBOW", [236, 120, 200], 0) // v2.0: store paint, counts as whatever the order is shortest on
];
var RAINBOW = 30;
var BASES = [1, 2, 3, 4, 5, 6], STARTER_BASES = [1, 2, 3, 6]; // v2.0: Lake (4) and Plains (5) are company unlocks
var GRADES = ["S", "A", "B", "C", "D", "F"];
var ANY = -1; // retired; kept so old helpers stay harmless

/* ----- recipes: tier 2/3 terrains are MADE on the planet (bots transform, MIX combines) ----- */
var BOTS = ["hot", "chill", "low", "high"];
var BOT_NAMES = { hot: "HotBot", chill: "ChillBot", low: "LowBot", high: "HighBot" };
var REVIEW_SITE = "Rate-My-Planet"; // v1.9.3: the intergalactic review site whose stars are the run score (placeholder name, George to pick)
var BOT_RECIPES = { hot: { 1: 8, 4: 25, 7: 16 }, chill: { 5: 9, 3: 10, 2: 14, 15: 29 }, low: { 5: 11, 2: 12, 3: 13, 6: 15 }, high: { 6: 7, 5: 26, 7: 27 } };
var MIXES = [
  { id: "swamp", a: 1, b: 4, out: 17 }, { id: "oasis", a: 2, b: 4, out: 18 }, { id: "prairie", a: 5, b: 6, out: 19 },
  { id: "savanna", a: 5, b: 1, out: 20 }, { id: "beach", a: 2, b: 3, out: 21 }, { id: "estuary", a: 4, b: 3, out: 22 },
  { id: "mesa", a: 7, b: 2, out: 23 }, { id: "shrubland", a: 20, b: 2, out: 24 },
  { id: "dunes", a: 21, b: 6, out: 28 } // v1.9: Beach + Hills
];
function sousPick(owned, rng) { // sous-chef: a makeable tier-2 terrain (any makeable one if no tier-2 is available), 0 if none
  var l = makeableList(owned), t2 = l.filter(function (id) { return TERRAINS[id].tier === 2; }); if (t2.length) l = t2;
  return l.length ? l[randInt(rng, 0, l.length - 1)] : 0;
}
function emptyOwned(bases) { var o = { bots: {}, mixes: {} }; if (bases) o.bases = bases.slice(); return o; }
function allOwned(bases) { var o = emptyOwned(bases); BOTS.forEach(function (b) { o.bots[b] = true; }); MIXES.forEach(function (m) { o.mixes[m.id] = true; }); return o; }
function hasWell(owned) { return !!owned && (Object.keys(owned.bots).some(function (b) { return owned.bots[b]; }) || Object.keys(owned.mixes).some(function (m) { return owned.mixes[m]; })); }
function recipeFor(id) { // how a terrain is made: { bot, from } or { mix, a, b }; null for base terrains
  var b, k, i;
  for (b = 0; b < BOTS.length; b++) for (k in BOT_RECIPES[BOTS[b]]) if (BOT_RECIPES[BOTS[b]][k] === id) return { bot: BOTS[b], from: +k };
  for (i = 0; i < MIXES.length; i++) if (MIXES[i].out === id) return { mix: MIXES[i].id, a: MIXES[i].a, b: MIXES[i].b };
  return null;
}
function baseOk(id, owned) { return !owned || !owned.bases || owned.bases.indexOf(id) >= 0; }
function makeable(id, owned) {
  if (id >= 1 && id <= 6) return baseOk(id, owned);
  var rc = recipeFor(id); if (!rc || !owned) return false;
  if (rc.bot) return !!owned.bots[rc.bot] && makeable(rc.from, owned);
  return !!owned.mixes[rc.mix] && makeable(rc.a, owned) && makeable(rc.b, owned);
}
function botRecipesNow(b, owned) { // v2.1: only the recipes whose input you can actually get right now (so no ICE CAVE talk before LowBot)
  return Object.keys(BOT_RECIPES[b]).map(Number).filter(function (k) { return makeable(k, owned); });
}
function makeableList(owned) { var o = []; for (var id = 7; id < TERRAINS.length; id++) if (id !== RAINBOW && makeable(id, owned)) o.push(id); return o; }
function basesOf(owned) { return owned && owned.bases ? owned.bases.slice() : BASES.slice(); }
function botOut(bot, cur, owned) { return owned && owned.bots[bot] ? (BOT_RECIPES[bot][cur] || 0) : 0; }
function mixOut(cur, id, owned) {
  if (!owned) return 0;
  for (var i = 0; i < MIXES.length; i++) { var m = MIXES[i]; if (owned.mixes[m.id] && ((m.a === cur && m.b === id) || (m.b === cur && m.a === id))) return m.out; }
  return 0;
}
/* ----- mixing wells: terrains are combined in a well, then the well is painted like a swatch ----- */
function wellDrop(cur, id, owned) { // drop terrain id into a well holding cur -> new well content (0 = empty)
  if (!id) return 0;
  return (cur && mixOut(cur, id, owned)) || id; // a recipe combines; anything else overwrites
}
function wellBot(cur, bot, owned) { return cur ? botOut(bot, cur, owned) : 0; } // 0 = no recipe (well unchanged)
function tier2Count(slots) { var n = 0; slots.forEach(function (s) { var t = TERRAINS[s.terrain].tier; n += t === 3 ? 2 : t === 2 ? 1 : 0; }); return n; }
function tier2Mult(count, boost, cfg) { var k = count > 0 ? count + (boost ? 1 : 0) : 0, m = cfg.tier2MultPct; return m[Math.min(m.length - 1, k)]; }
function baseInputs(id, out) { // the base terrains (1-6) needed to make a terrain
  out = out || {};
  if (id >= 1 && id <= 6) { out[id] = true; return out; }
  var rc = recipeFor(id); if (!rc) return out;
  if (rc.bot) baseInputs(rc.from, out); else { baseInputs(rc.a, out); baseInputs(rc.b, out); }
  return out;
}
function recipeText(id) {
  var rc = recipeFor(id); if (!rc) return "";
  return rc.bot ? TERRAINS[rc.from].name + " + " + BOT_NAMES[rc.bot] : TERRAINS[rc.a].name + " + " + TERRAINS[rc.b].name + " (MIX)";
}

function roundHalfUp(x) { return Math.floor(x + 0.5); }
// exact integer version of roundHalfUp(count/total*100)
function pctOf(count, total) { return total > 0 ? Math.floor((200 * count + total) / (2 * total)) : 0; }

function makeRng(seed) { // mulberry32
  var a = seed >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) >>> 0;
    var t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function randInt(rng, lo, hi) { return lo + Math.floor(rng() * (hi - lo + 1)); }
function shuffle(arr, rng) {
  for (var i = arr.length - 1; i > 0; i--) {
    var j = Math.floor(rng() * (i + 1)); var t = arr[i]; arr[i] = arr[j]; arr[j] = t;
  }
  return arr;
}
function splitPcts(n, min, max, rng) { // n integers summing to 100, each within [min, max]
  min = Math.max(0, Math.min(min | 0, Math.floor(100 / n)));
  max = Math.min(100, Math.max(max === undefined ? 100 : max | 0, Math.ceil(100 / n)));
  var rem = 100 - n * min, i, tries, p, prev, ok, cuts;
  for (tries = 0; tries < 200; tries++) {
    cuts = []; for (i = 0; i < n - 1; i++) cuts.push(randInt(rng, 0, rem));
    cuts.sort(function (a, b) { return a - b; });
    p = []; prev = 0;
    for (i = 0; i < n - 1; i++) { p.push(min + cuts[i] - prev); prev = cuts[i]; }
    p.push(min + rem - prev);
    ok = true; for (i = 0; i < n; i++) if (p[i] > max) ok = false;
    if (ok) return p;
  }
  p = []; for (i = 0; i < n; i++) p.push(min);
  while (rem > 0) { i = randInt(rng, 0, n - 1); if (p[i] < max) { p[i]++; rem--; } }
  return p;
}
/* ----- random customer, planet, system and galaxy names. About 1 in 4 is "regular": real-sounding or deadpan-corporate ----- */
var ALIEN_TITLES = ["Mr.", "Mrs.", "Ms.", "Dr.", "Lady", "Lord", "Captain", "Madame", "Sir", "Chief", "Professor", "Baron", "Auntie", "Admiral", "Dame", "Uncle",
  "Count", "Duchess", "Grand Vizier", "Supreme Leader", "Little", "Big", "Old", "Young", "Señor", "Herr", "Mx.", "Comrade", "Reverend", "Sheriff", "Coach", "Nurse",
  "Agent", "Magistrate", "Overlord", "Grandma", "Grandpa", "Cousin", "Sergeant", "Lieutenant", "Ambassador", "Senator", "Wizard", "Saint", "Prince", "Princess", "Emperor", "The Honourable"];
var ALIEN_NAMES = ["Blorbo", "Zib", "Snorvek", "Glorp", "Vex", "Quazzle", "Mubb", "Xanthor", "Plim", "Snorkle", "Wubwub", "Skreel", "Thrax", "Oomla", "Fizzbin", "Krellick", "Bloop", "Yonk", "Drazzle", "Splern", "Gnarf", "Zizzix", "Hork", "Pleeb", "Morbo", "Squee", "Blixt", "Urgo",
  "Flumph", "Grizzik", "Vorbin", "Quill", "Snibbet", "Torgo", "Wazzle", "Yibbit", "Klonk", "Mirzak", "Ploob", "Rhazz", "Shmorp", "Tibbin", "Ulgar", "Vimble", "Wonko", "Xyloth", "Zoobie", "Bramble", "Crunk", "Dweezil",
  "Eebo", "Frobb", "Gilmo", "Hubbub", "Izzik", "Jorble", "Kazoo", "Lurk", "Mimsy", "Nubb", "Orrin", "Pazuzu", "Quonk", "Rumbo", "Sprock", "Twerk", "Umbo", "Vrill", "Wibble", "Xax", "Yarbo", "Zelph", "Glimmox",
  "Snazz", "Throbbin", "Bungo", "Fleeb", "Krang", "Mungus", "Plotz", "Squidge", "Tonk", "Blibbo", "Zargon"];
var HUMAN_FIRST = ["Linda", "Gary", "Steve", "Karen", "Dave", "Priya", "Marcus", "Jenny", "Raj", "Sofia", "Tom", "Megan", "Luis", "Yuki", "Brenda", "Kevin", "Ana", "Doug", "Nina", "Walter", "Omar", "Beth", "Carl", "Ingrid"];
var HUMAN_LAST = ["Park", "Smith", "Okafor", "Novak", "Patel", "Garcia", "Johnson", "Kim", "Rossi", "Müller", "Chen", "Brown", "Silva", "Nguyen", "Kowalski", "Murphy", "Haddad", "Lindqvist"];
var DEADPAN_ALIENS = ["Gary", "Steve from Accounting", "Kevin (Regional)", "The Customer", "Some Guy", "Brenda, Facilities", "A Blob", "Doug", "Mr. Client", "Ms. Invoice", "Unit 7", "Middle Manager Zorp", "Account #4471", "Janet (Interim)", "Bob", "Valued Customer"];
var PLANET_A = ["Glorb", "Squonk", "Blip", "Wobbl", "Zant", "Kreb", "Floob", "Mox", "Thwip", "Yibb", "Quorn", "Zeeb", "Plonk", "Vorp", "Snarf", "Dingl", "Bort", "Klaxx", "Noob", "Frell", "Gump", "Skrob", "Womp", "Zuul",
  "Brum", "Crax", "Drib", "Fizz", "Gloop", "Hux", "Jabb", "Kroo", "Lumm", "Mung", "Nix", "Oob", "Prang", "Quib", "Rizz", "Spoon", "Trog", "Umb", "Vasp", "Whee", "Xorb", "Yowl", "Zork", "Blorf",
  "Chum", "Dorb", "Eek", "Flarn", "Grunt", "Hoob", "Izz", "Jumb", "Kazz", "Lurp", "Mizz", "Narb", "Orp", "Pubb", "Qwop", "Rumb", "Sklar", "Tump", "Urk", "Vonk", "Wizz", "Yamm", "Zibb", "Floop"];
var PLANET_B = ["ax", "ulon", "aria", "ix", "os", "opolis", "onia", "ara", "ium", "oid", "", "", "us", "eth",
  "ania", "ovia", "eon", "ithia", "ulus", "andor", "ora", "ennium", "ox", "ulia", "ica", "ane", "esh", "amar",
  "on", "ion", "ulor", "atopia", "orax", "ingus", "elle", "ia", "", "", "o", "una", "ibus", "astra"];
var PLANET_C = [" Prime", " IV", " VII", " IX", "-7", "-12", " Minor", " Major", " B", " II", "", "", "", " XL", " Jr.",
  " III", " V", " XII", "-3", "-99", " Beta", " Gamma", " Alpha", " Sr.", " Deluxe", " Lite", " Classic", " Redux", " Plus", " Max",
  " Mk II", " 2.0", " Nova", " Outpost", " Station", " Colony", "", "", "", " Ultra", " Zero", " Too", " Again", " (Remastered)", " Express"];
var REAL_PLANETS = ["Kepler-442b", "Gliese 581 c", "HD 40307 g", "Nova Terra", "New Hope", "Proxima b", "TRAPPIST-1e", "Wolf 1061 c", "Ross 128 b", "Teegarden b", "New Eden", "Arcadia", "Elysium", "Meridian", "Haven", "Tau Ceti f"];
var DEADPAN_PLANETS = ["Planet 7 (Rev B)", "Untitled Planet", "Planet_final_v2", "Planet (Copy)", "Some Rock", "Placeholder", "Planet, Standard", "Order #2231", "Rock Number Four", "Another One", "Generic World", "Planet TBD", "Sample Planet", "New Planet (1)", "Big Ball", "Earth But Worse"];
var SYS_SUFFIX = [" System", " System", " Cluster", " Reach", " Belt", " Nebula", " Drift", " Sector", " Quadrant", " Spur", " Cloud", " Expanse", " Arm", " Corridor", " Cradle"];
var REAL_SYSTEMS = ["The Andromeda Arm", "Alpha Centauri", "The Orion Spur", "Sirius System", "Vega Reach", "The Perseus Arm", "Betelgeuse Belt", "The Pleiades", "Cygnus Sector", "Polaris Drift", "Rigel Cluster", "Lyra Expanse"];
var DEADPAN_SYSTEMS = ["Unnamed Galaxy #12", "Galaxy (Draft)", "The Usual Galaxy", "Galaxy Two-ish", "Sector Whatever", "The Office Park", "Business Park Nebula", "Overflow Parking", "Zone B", "The Cluster Nobody Asked For", "Loading Dock 3", "Galaxy_v3_FINAL"];
/* ----- v2.1 naming: themed planet names by shape, moon names, a longer deadpan list ----- */
var DEADPAN_ALIENS_V21 = ["Pat from Procurement","Linda (Billing)","Craig, Legal","The Other Gary","Valerie in Compliance","Intern #3","Ted (Temp)","Ms. Refund","Mr. Escalation","Customer Number 9","Hal from IT","Dennis (Out of Office)","Sandy, Regional","Unit 12","Account Holder","Bill from Shipping","Nancy, HR","Mr. Net 30","Contact Person","Reply All Randy","Marge (Acting)","Terry, Warehouse","The Previous Owner","Wendy, Front Desk"];
var PLANET_THEMES = {
  square: ["Squareville","Boxopolis","Square One","Cubicle Prime","Town Square","Squarea"],
  rectangle: ["Rectangulon","Brickworth","Slab Prime","Letterbox","Widescreen","Rectangleton"],
  semicircle: ["Half Moon Bay","Halfa","Semi Prime","Protractor Prime"],
  oval: ["Ovalia","Eggsworth","Racetrack Prime","Ellipsia","Egg Prime"],
  donut: ["Donutopolis","Doughnut Hole","Torus Prime","Bagel Prime"],
  capsule: ["Capsulon","Pill Prime","Time Capsule","Vitaminia","Pod Prime","Lozenge"],
  triangle: ["Trigonia","Delta Prime","Pyramidia","Triangleton","Three Corners"],
  teardrop: ["Dropletia","Tearful Prime","Raindrop IV","Dewdrop"],
  pentagon: ["Pentagonia","Pentopolis","Fiveways","Penta Prime","Five Sides"],
  hexagon: ["Hexagonia","Hexopolis","Honeycomb Prime","Beehive","Hexton"],
  octagon: ["Octagonia","Octopolis","Stop Sign Prime","Octavia","Octon"],
  trapezoid: ["Trapezia","Trapeze Prime","Slope Prime","Trapezium"],
  heart: ["Heartburn","Valentia","Sweetheart","Hearth Prime","Amorax"],
  club: ["Clubhouse","Nightclub Prime","Trefoil","Big Club"],
  spade: ["Spadeworth","Shovelia","Dig Site","Ace of Spades","Spade Work"],
  diamond: ["Diamondra","Rough Diamond","Rhombus Prime","Gemstone","Diamond Dust","Baseball Diamond"],
  crown: ["Regalia","Crownsville","Coronet","Kingsbury","Tiara Prime","Queensland"],
  clover: ["Lucky Break","Cloverdale","Four-Leaf Prime","Shamrockia"],
  chalice: ["Grailsworth","Goblet Prime","Chalicea","Holy Grailia","Stemware","Cupbearer"],
  kite: ["Kitesville","Windward","Kitty Hawk","Tailspin","Kiteopolis"],
  crescent: ["Crescent City","Waxing Prime","Moonlight Prime","Sickle Prime"],
  cross: ["Crossroads","Plusia","Intersection","Crosshairs","Crossbow Prime"],
  star: ["Starlight","Stardust Prime","Gold Star","Starry Prime","Five Star"],
  burst: ["Supernovia","Sunburst","Spikeopolis","Big Bang Prime","Flare Prime"]
};
var MOON_WORDS = {"circle":"Pebble","square":"Cubelet","rectangle":"Slablet","semicircle":"Halflet","oval":"Eggling","donut":"Holelet","capsule":"Podlet","triangle":"Trilet","teardrop":"Droplet","pentagon":"Pentlet","hexagon":"Hexlet","octagon":"Octlet","trapezoid":"Trapezlet","heart":"Heartlet","club":"Clublet","spade":"Spadelet","diamond":"Gemlet","crown":"Crownlet","clover":"Cloverlet","chalice":"Cuplet","kite":"Kitelet","crescent":"Crescentlet","cross":"Crosslet","star":"Starlet","burst":"Flarelet"};
DEADPAN_ALIENS = DEADPAN_ALIENS.concat(DEADPAN_ALIENS_V21);
var REAL_MOONS = ["Luna", "Titan", "Phobos", "Deimos", "Europa", "Io", "Triton", "Charon", "Oberon", "Ganymede", "Callisto", "Enceladus"];
var DEADPAN_MOONS = ["Moon (Copy)", "Smaller Rock", "Attached Rock", "Moon_final", "Moon, Standard", "Spare Moon", "Add-on", "Moon TBD", "Free With Planet", "Rock Minor", "Moon (Rev B)", "Included Moon"];
function pick(a, rng) { return a[randInt(rng, 0, a.length - 1)]; }
function alienNameOnce(rng) { // v2.1: 56% goofy alien, 22% human, 22% deadpan office (was 75 / 13 / 12)
  var q = rng();
  if (q < 0.22) return pick(["Dr.", "Ms.", "Mr.", "Mrs.", "Captain", "Professor"], rng) + " " + pick(HUMAN_FIRST, rng) + " " + pick(HUMAN_LAST, rng);
  if (q < 0.44) return pick(DEADPAN_ALIENS, rng);
  return pick(ALIEN_TITLES, rng) + " " + pick(ALIEN_NAMES, rng);
}
function alienName(rng, used) { // used: { name: true } for the run, so nobody shows up twice in one run
  var n, t = 0;
  do { n = alienNameOnce(rng); t++; } while (used && used[n] && t < 40);
  if (used) used[n] = true;
  return n;
}
function planetName(rng, shape) {
  var q = rng();
  if (q < 0.13) return pick(REAL_PLANETS, rng);
  if (q < 0.25) return pick(DEADPAN_PLANETS, rng);
  if (PLANET_THEMES[shape] && rng() < 0.47) return pick(PLANET_THEMES[shape], rng); // v2.1: about a third of shaped planets get a name that fits their shape
  var n = pick(PLANET_A, rng) + pick(PLANET_B, rng);
  return rng() < 0.15 ? pick(["New ", "Old ", "Little ", "Greater ", "Lesser ", "Planet "], rng) + n : n + pick(PLANET_C, rng);
}
function moonName(rng, parent, shape) { // v2.1: same 13 / 12 / 75 split as planets; built names use the parent and the moon's own shape
  var q = rng();
  if (q < 0.13) return pick(REAL_MOONS, rng);
  if (q < 0.25) return pick(DEADPAN_MOONS, rng);
  var w = MOON_WORDS[shape] || "Moonlet", f = randInt(rng, 0, 2);
  return f === 0 ? parent + " " + w : f === 1 ? w + " of " + parent : parent + "'s " + w;
}
/* ----- planet shapes: inside(u, v) with u right, v down, both in [-1, 1] ----- */
function inPoly(p, u, v) {
  var c = false;
  for (var i = 0, j = p.length - 1; i < p.length; j = i++)
    if ((p[i][1] > v) !== (p[j][1] > v) && u < (p[j][0] - p[i][0]) * (v - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c;
  return c;
}
function ngon(n, r, rot, cy, r2) { // regular polygon, or a star when r2 (inner radius) is given
  var p = [], k = r2 ? n * 2 : n;
  for (var i = 0; i < k; i++) { var a = rot + i * 2 * Math.PI / k, rr = r2 && i % 2 ? r2 : r; p.push([Math.cos(a) * rr, Math.sin(a) * rr + (cy || 0)]); }
  return p;
}
function disc(u, v, cx, cy, r) { return (u - cx) * (u - cx) + (v - cy) * (v - cy) <= r * r; }
function heartFn(x, y) { var a = x * x + y * y - 1; return a * a * a - x * x * y * y * y <= 0; }
var UP = -Math.PI / 2;
var POLY = {
  kite: [[0, -1], [0.72, -0.3], [0, 1], [-0.72, -0.3]],
  pentagon: ngon(5, 1, UP, 0.1), hexagon: ngon(6, 1, 0, 0), octagon: ngon(8, 1.04, Math.PI / 8, 0),
  star: ngon(5, 1.05, UP, 0.08, 0.44), triangle: [[0, -1], [0.82, 0.97], [-0.82, 0.97]],
  trapezoid: [[-0.55, -0.72], [0.55, -0.72], [1, 0.72], [-1, 0.72]],
  crown: [[-0.92, 0.72], [-0.98, -0.62], [-0.48, -0.08], [0, -0.92], [0.48, -0.08], [0.98, -0.62], [0.92, 0.72]],
  burst: ngon(8, 1.02, UP, 0, 0.64)
};
var SHAPES = {
  circle: function (u, v) { return u * u + v * v <= 1; },
  square: function (u, v) { return true; },
  rectangle: function (u, v) { return Math.abs(v) <= 0.6; },
  diamond: function (u, v) { return Math.abs(u) + Math.abs(v) <= 1; },
  oval: function (u, v) { return u * u + (v / 0.64) * (v / 0.64) <= 1; },
  kite: function (u, v) { return inPoly(POLY.kite, u, v); },
  pentagon: function (u, v) { return inPoly(POLY.pentagon, u, v); },
  hexagon: function (u, v) { return inPoly(POLY.hexagon, u, v); },
  octagon: function (u, v) { return inPoly(POLY.octagon, u, v); },
  heart: function (u, v) { return heartFn(u * 1.2, -v * 1.2 + 0.12); },
  club: function (u, v) {
    return disc(u, v, 0, -0.5, 0.44) || disc(u, v, -0.48, 0.12, 0.44) || disc(u, v, 0.48, 0.12, 0.44) || disc(u, v, 0, -0.08, 0.3) ||
      (v >= 0.1 && v <= 0.96 && Math.abs(u) <= 0.1 + 0.3 * Math.pow((v - 0.1) / 0.86, 2));
  },
  spade: function (u, v) {
    return heartFn(u * 1.2, (v + 1) * 1.5 - 1) || (v >= 0.3 && v <= 0.96 && Math.abs(u) <= 0.1 + 0.3 * Math.pow((v - 0.3) / 0.66, 2));
  },
  star: function (u, v) { return inPoly(POLY.star, u, v); },
  donut: function (u, v) { var q = u * u + v * v; return q <= 1 && q >= 0.16; },
  crescent: function (u, v) { return u * u + v * v <= 1 && !disc(u, v, 0.48, 0, 0.84); },
  cross: function (u, v) { return Math.abs(u) <= 0.36 || Math.abs(v) <= 0.36; },
  triangle: function (u, v) { return inPoly(POLY.triangle, u, v); },
  teardrop: function (u, v) { return disc(u, v, 0, 0.36, 0.64) || (v > -1 && v <= 0.36 && Math.abs(u) <= 0.64 * Math.pow((v + 1) / 1.36, 0.8)); },
  cloud: function (u, v) {
    return v <= 0.62 && (disc(u, v, -0.52, 0.2, 0.44) || disc(u, v, -0.08, -0.12, 0.56) || disc(u, v, 0.5, 0.14, 0.48) || (Math.abs(u) <= 0.62 && v >= 0.1));
  },
  semicircle: function (u, v) { return v <= 0.5 && u * u + (v - 0.5) * (v - 0.5) <= 1; },
  // v2.1 new shapes
  capsule: function (u, v) { return (Math.abs(u) <= 0.42 && Math.abs(v) <= 0.58) || disc(u, v, -0.42, 0, 0.58) || disc(u, v, 0.42, 0, 0.58); },
  trapezoid: function (u, v) { return inPoly(POLY.trapezoid, u, v); },
  crown: function (u, v) { return inPoly(POLY.crown, u, v); },
  clover: function (u, v) { return disc(u, v, -0.4, -0.4, 0.45) || disc(u, v, 0.4, -0.4, 0.45) || disc(u, v, -0.4, 0.4, 0.45) || disc(u, v, 0.4, 0.4, 0.45) || disc(u, v, 0, 0, 0.32); },
  chalice: function (u, v) { // a tall goblet: deep cup, thin stem with a knob, flared foot
    var bowl = v >= -0.95 && v <= 0.12 && Math.abs(u) <= 0.64 * Math.sqrt(Math.max(0, 1 - Math.pow((v + 0.95) / 1.07, 2)));
    return bowl || (v > 0 && v <= 0.8 && Math.abs(u) <= 0.1) || disc(u, v, 0, 0.36, 0.15) || (v >= 0.74 && v <= 0.97 && Math.abs(u) <= 0.16 + 0.42 * (v - 0.74) / 0.23);
  },
  burst: function (u, v) { return inPoly(POLY.burst, u, v); }
};
var RETIRED_SHAPES = ["cloud"]; // v2.1: still drawable for old saves, never ordered
var SHAPE_NAMES = Object.keys(SHAPES).filter(function (n) { return RETIRED_SHAPES.indexOf(n) < 0; });

function makeGrid(G, shape) {
  var fn = SHAPES[shape] || SHAPES.circle, inside = new Uint8Array(G * G), total = 0, c = G / 2;
  for (var y = 0; y < G; y++) for (var x = 0; x < G; x++)
    if (fn((x + 0.5 - c) / c, (y + 0.5 - c) / c)) { inside[y * G + x] = 1; total++; }
  return { G: G, shape: SHAPES[shape] ? shape : "circle", cells: new Uint8Array(G * G), inside: inside, total: total };
}
function countGrid(grid) {
  var c = []; for (var k = 0; k < TERRAINS.length; k++) c.push(0);
  for (var i = 0; i < grid.cells.length; i++) if (grid.inside[i]) c[grid.cells[i]]++;
  return c;
}
// leftover unpainted slivers on a finished planet take the colour of their neighbours (picture only; scoring ignores them)
function fillBlanks(cells, grid, pk, order) {
  var G = grid.G, changed = true, guard = 0, safe = pk && order ? safeTerrain(order, pk) : 0;
  while (changed && guard++ < 64) {
    changed = false; var prev = new Uint8Array(cells);
    for (var i = 0; i < cells.length; i++) {
      if (!grid.inside[i] || prev[i] !== 0) continue;
      var x = i % G, v = (x > 0 && prev[i - 1]) || (x < G - 1 && prev[i + 1]) || (i >= G && prev[i - G]) || (i + G < cells.length && prev[i + G]) || 0;
      if (v && pk && !pickySafeAt(cells, grid, i, v, pk)) v = safe || v;
      if (v) { cells[i] = v; changed = true; }
    }
  }
  return cells;
}
/* ----- v2.0 picky customers: one terrain (pk.t) may not share an edge with two others (pk.no). Corners are fine. ----- */
function nbrs(i, G, n) { var x = i % G, o = []; if (x > 0) o.push(i - 1); if (x < G - 1) o.push(i + 1); if (i >= G) o.push(i - G); if (i + G < n) o.push(i + G); return o; }
function clash(a, b, pk) { return (a === pk.t && pk.no.indexOf(b) >= 0) || (b === pk.t && pk.no.indexOf(a) >= 0); }
function pickySafeAt(cells, grid, i, v, pk) { var ns = nbrs(i, grid.G, cells.length); for (var k = 0; k < ns.length; k++) if (grid.inside[ns[k]] && cells[ns[k]] && clash(v, cells[ns[k]], pk)) return false; return true; }
function safeTerrain(order, pk) { for (var k = 0; k < order.slots.length; k++) { var t = order.slots[k].terrain; if (t !== pk.t && pk.no.indexOf(t) < 0) return t; } return 0; }
function pickyContacts(cells, grid, pk) { // [i, j] square pairs that break the rule (each pair once)
  var out = []; if (!pk) return out;
  var G = grid.G;
  for (var i = 0; i < cells.length; i++) {
    if (!grid.inside[i] || cells[i] !== pk.t) continue;
    var ns = nbrs(i, G, cells.length);
    for (var k = 0; k < ns.length; k++) if (grid.inside[ns[k]] && pk.no.indexOf(cells[ns[k]]) >= 0) out.push([i, ns[k]]);
  }
  return out;
}

function gradeIndexForSum(S, cfg) {
  for (var i = 0; i < 5; i++) if (S <= cfg.gradeMaxSum[i]) return i;
  return 5;
}
function payFor(base, gi, cfg) { return Math.ceil(base * cfg.payPct[gi] / 100 - 1e-9); }
function scorePlanet(order, counts, total, cfg) {
  var rows = [], S = 0;
  total = total - counts[0]; // percentages are of the painted area
  var cnt = order.slots.map(function (s) { return counts[s.terrain]; }), rb = counts[RAINBOW] || 0;
  while (rb-- > 0) { // rainbow squares go, one at a time, to whichever ordered terrain is furthest under its target
    var bi = 0, bd = -Infinity;
    for (var q = 0; q < cnt.length; q++) { var d = order.slots[q].pct / 100 * total - cnt[q]; if (d > bd) { bd = d; bi = q; } }
    cnt[bi]++;
  }
  order.slots.forEach(function (s, si) {
    var actual = pctOf(cnt[si], total), err = Math.abs(actual - s.pct);
    S += err; rows.push({ terrain: s.terrain, target: s.pct, actual: actual, err: err });
  });
  var gi = gradeIndexForSum(S, cfg);
  return { rows: rows, S: S, gi: gi, grade: GRADES[gi], basePay: order.basePay, paid: payFor(order.basePay, gi, cfg) };
}
function overallGrade(gis, cfg) { // gis: grade indexes, or { gi, w } for weighted entries (a moon counts half a planet)
  if (!gis.length) return null;
  var sum = 0, wt = 0; gis.forEach(function (g) { var w = typeof g === "object" ? g.w : 1, v = typeof g === "object" ? g.gi : g; sum += w * (5 - v); wt += w; });
  var gi = 5 - roundHalfUp(sum / wt);
  return { gi: gi, grade: GRADES[gi], bonus: cfg.bonusMC[gi] };
}

var SHAPES_SIMPLE = ["circle", "square", "rectangle", "oval", "diamond", "pentagon", "hexagon", "octagon", "triangle", "semicircle"];
var SHAPE_SETS = { // story complications (circle is always in the mix). v2.1: four sets
  basic: ["square", "semicircle", "rectangle", "oval", "donut", "capsule"], // the starting set
  geometric: ["triangle", "teardrop", "pentagon", "hexagon", "octagon", "trapezoid"],
  royal: ["heart", "club", "spade", "diamond", "crown", "clover", "chalice"],
  sharp: ["kite", "crescent", "cross", "star", "burst"]
};
var SHAPE_SET_KEYS = ["basic", "geometric", "royal", "sharp"];
function systemName(rng) {
  var q = rng();
  if (q < 0.13) return pick(REAL_SYSTEMS, rng);
  if (q < 0.25) return pick(DEADPAN_SYSTEMS, rng);
  var n = pick(PLANET_A, rng) + pick(PLANET_B, rng);
  return rng() < 0.2 ? "The " + n + pick([" Expanse", " Nebula", " Drift", " Belt", " Cluster"], rng) : n + pick(SYS_SUFFIX, rng);
}

/* ----- orders. spec = { n (0 = random 3-5), shapes[], sizeMin, sizeMax (%), tier2, owned, featured[], multBoost, six } ----- */
function pickWeighted(cand, featured, w, rng) {
  var tot = 0, i, ws = cand.map(function (t) { var x = featured && featured.indexOf(t) >= 0 ? w : 1; tot += x; return x; }), r = rng() * tot;
  for (i = 0; i < cand.length; i++) { r -= ws[i]; if (r < 0) return cand[i]; }
  return cand[cand.length - 1];
}
function pickBases(pool, n, featured, w, rng) { var c = pool.slice(), out = []; while (out.length < n && c.length) { var t = pickWeighted(c, featured, w, rng); out.push(t); c.splice(c.indexOf(t), 1); } return out; }
function generateOrder(spec, cfg, rng) {
  var bases = basesOf(spec.owned), six = !!spec.six, n = six ? bases.length : spec.n ? spec.n : randInt(rng, 3, 5), i;
  var feat = spec.featured || [], fw = Math.max(1, cfg.featuredWeight);
  var ids = pickBases(bases, Math.min(n, bases.length), feat, fw, rng);
  var mk = spec.tier2 && !six ? makeableList(spec.owned) : [];
  while (ids.length < n) { // not enough base terrains unlocked yet: tier-2 terrains fill the gap
    var c0 = mk.filter(function (t) { return ids.indexOf(t) < 0; });
    if (!c0.length) break;
    ids.push(pickWeighted(c0, feat, fw, rng));
  }
  n = ids.length;
  if (mk.length) for (i = 0; i < n; i++) if (rng() < cfg.tier2SlotChance) {
    var cand = mk.filter(function (t) { return ids.indexOf(t) < 0; });
    if (cand.length) ids[i] = pickWeighted(cand, feat, fw, rng);
  }
  var pcts = splitPcts(n, cfg.minTargetPct, cfg.maxTargetPct, rng), slots = [], big = ids[0], bigPct = -1;
  for (i = 0; i < n; i++) { slots.push({ terrain: ids[i], pct: pcts[i] }); if (pcts[i] > bigPct) { bigPct = pcts[i]; big = ids[i]; } }
  var pr = cfg.payRanges[Math.min(cfg.payRanges.length - 1, Math.max(0, n - 3))], shapes = spec.shapes && spec.shapes.length ? spec.shapes : ["circle"];
  var basePay = randInt(rng, pr[0], pr[1]), mult = tier2Mult(tier2Count(slots), spec.multBoost, cfg);
  var o = {
    n: n, slots: slots, basePay: basePay, mult: mult, bonus: Math.ceil(basePay * mult / 100 - 1e-9) - basePay, tint: big,
    look: { head: randInt(rng, 0, 2), eyes: randInt(rng, 1, 3), antenna: randInt(rng, 0, 2) },
    shape: shapes[randInt(rng, 0, shapes.length - 1)],
    size: randInt(rng, spec.sizeMin || 100, spec.sizeMax || 100) / 100
  };
  o.name = alienName(rng, spec.usedNames); o.planet = planetName(rng, o.shape);
  if (spec.picky && n >= 4 && rng() < (spec.pickyChance === undefined ? cfg.pickyChance : spec.pickyChance)) {
    var pi = shuffle(slots.map(function (s, k) { return k; }), rng);
    o.picky = { t: slots[pi[0]].terrain, no: [slots[pi[1]].terrain, slots[pi[2]].terrain] };
  }
  if (spec.moons && rng() < (spec.moonChance === undefined ? cfg.moonChance : spec.moonChance)) {
    var nm = rng() < cfg.twoMoonChance ? 2 : 1; o.moons = [];
    for (var k = 0; k < nm; k++) { var mo = moonOrder(bases, mk, shapes, cfg, rng); mo.name = moonName(rng, o.planet, mo.shape); o.moons.push(mo); }
  }
  return o;
}
function moonOrder(bases, mk, shapes, cfg, rng) { // a moon wants 2 terrains, has its own shape and is 15-40% of the planet
  var ids = shuffle(bases.slice(), rng).slice(0, 2);
  for (var i = 0; i < 2; i++) if (mk.length && rng() < cfg.tier2SlotChance) { var c = mk.filter(function (t) { return ids.indexOf(t) < 0; }); if (c.length) ids[i] = c[randInt(rng, 0, c.length - 1)]; }
  var p = splitPcts(2, cfg.minTargetPct, cfg.maxTargetPct, rng);
  return { slots: [{ terrain: ids[0], pct: p[0] }, { terrain: ids[1], pct: p[1] }], basePay: 0, shape: shapes[randInt(rng, 0, shapes.length - 1)], size: randInt(rng, cfg.moonSizeRange[0], cfg.moonSizeRange[1]) / 100 };
}

/* ----- auto-finish: fill the blanks with the terrains that best close the gaps to the order ----- */
function autoFill(grid, order) {
  var G = grid.G, cells = new Uint8Array(grid.cells), counts = countGrid(grid), total = grid.total, blanks = [], i, k, s;
  for (i = 0; i < cells.length; i++) if (grid.inside[i] && !cells[i]) blanks.push(i);
  // every blank gets painted, so the final percentages are of the whole planet. One cell at a time, give it to the ordered
  // terrain that leaves the lowest score error (ties: the most under-target terrain). Cells never go to unordered terrains.
  var cnt = order.slots.map(function (sl) { return counts[sl.terrain]; }), alloc = {}, left = blanks.length;
  function err() { var e = 0; for (var q = 0; q < cnt.length; q++) e += Math.abs(pctOf(cnt[q], total) - order.slots[q].pct); return e; }
  while (left > 0 && cnt.length) {
    var best = 0, be = Infinity, bd = -Infinity;
    for (s = 0; s < cnt.length; s++) {
      cnt[s]++; var e = err(), d = order.slots[s].pct / 100 * total - (cnt[s] - 1); cnt[s]--;
      if (e < be || (e === be && d > bd)) { be = e; bd = d; best = s; }
    }
    var t = order.slots[best].terrain; alloc[t] = (alloc[t] || 0) + 1; cnt[best]++; left--;
  }
  function nb(i) { var x = i % G, o = []; if (x > 0) o.push(i - 1); if (x < G - 1) o.push(i + 1); if (i >= G) o.push(i - G); if (i + G < cells.length) o.push(i + G); return o; }
  var changed = true;
  while (changed) { // a blank next to a terrain that still has allocation takes it
    changed = false;
    for (k = 0; k < blanks.length; k++) {
      i = blanks[k]; if (cells[i]) continue;
      var ns = nb(i), j;
      for (j = 0; j < ns.length; j++) { var v = cells[ns[j]]; if (v && alloc[v] > 0) { cells[i] = v; alloc[v]--; changed = true; break; } }
    }
  }
  for (k = 0; k < blanks.length; k++) { // otherwise any terrain with allocation left
    i = blanks[k]; if (cells[i]) continue;
    for (var key in alloc) if (alloc[key] > 0) { cells[i] = +key; alloc[key]--; break; }
  }
  if (order.picky) { // never let the auto-finish break a picky rule: a filled square that clashes takes the order's "safe" terrain instead
    var safe = safeTerrain(order, order.picky);
    for (k = 0; k < blanks.length; k++) { i = blanks[k]; if (cells[i] && !pickySafeAt(cells, grid, i, cells[i], order.picky)) cells[i] = safe; }
  }
  return fillBlanks(cells, grid, order.picky, order); // leftovers (every gap closed) take a neighbour's terrain
}

/* ----- boss modifiers ----- */
var MODS = ["hidden", "shrink", "meteors", "spin", "mirror", "rush", "vip", "fickle", "fog", "locked", "six", "pulse", "slippery", "orbit"];
var MOD_INFO = {
  hidden: ["HIDDEN ORDER", "The customer's percentages disappear after a few seconds, so take a good look before they go."],
  shrink: ["SHRINKING BRUSH", "Your brush gets a little smaller the whole way through."],
  meteors: ["METEORS", "Every so often a meteor knocks a hole in your planet, and you'll have to paint it again."],
  spin: ["SPINNING PLANET", "The planet slowly turns while you paint it."],
  mirror: ["MIRROR BRUSH", "Everything you paint is copied onto the other side of the planet."],
  rush: ["RUSH", "You get a lot less time on the clock."],
  vip: ["VIP CLIENTS", "These customers won't pay a thing for anything below a B."],
  fickle: ["FICKLE CLIENT", "Customers change their minds about the percentages halfway through."],
  fog: ["FOG", "You can only see the part of the planet right around your finger."],
  locked: ["LOCKED PALETTE", "Two of your paints are locked at any one time, and which two keeps changing."],
  six: ["EVERY TERRAIN", "Every customer wants every base terrain you have on their planet."],
  pulse: ["PULSING BRUSH", "Your brush keeps growing and shrinking as you paint."],
  slippery: ["SLIPPERY PLANET", "The planet slides around the screen while you're trying to paint it."],
  orbit: ["ORBITING MOONS", "The moons won't sit still. They circle the planet while you paint."]
};
function modKey(m) { return "mod" + m.charAt(0).toUpperCase() + m.slice(1); }
function enabledMods(cfg) { return MODS.filter(function (m) { return cfg[modKey(m)]; }); }
// one per galaxy boss; the last boss gets two different ones. opt.moonsFrom = first galaxy with moons (orbiting moons rerolls before that),
// opt.bases = unlocked base terrains (locked palette needs 5). Slippery and spinning never land on the same boss.
function pickBossMods(cfg, rng, opt) {
  opt = opt || {}; var moonsFrom = opt.moonsFrom === undefined ? Infinity : opt.moonsFrom, nb = opt.bases === undefined ? 6 : opt.bases;
  var all = enabledMods(cfg), out = [], g;
  for (g = 0; g < GALAXIES; g++) {
    var pool = all.filter(function (m) { return (m !== "orbit" || g >= moonsFrom) && (m !== "locked" || nb >= 5); }), p = shuffle(pool.slice(), rng), pickd = [];
    for (var k = 0; k < p.length && pickd.length < (g === GALAXIES - 1 ? 2 : 1); k++) {
      if (pickd.length && ((pickd[0] === "spin" && p[k] === "slippery") || (pickd[0] === "slippery" && p[k] === "spin"))) continue;
      pickd.push(p[k]);
    }
    out.push(pickd);
  }
  return out;
}
function fickleShift(order, cfg, rng) { // two targets trade 5-10 points; still sums to 100, nothing below 1
  var n = order.slots.length; if (n < 2) return false;
  var idx = shuffle(order.slots.map(function (s, i) { return i; }), rng), d = randInt(rng, cfg.fickleShiftMin, cfg.fickleShiftMax), a = idx[0], b = idx[1];
  if (order.slots[b].pct - d < 1 && order.slots[a].pct - d >= 1) { var t = a; a = b; b = t; }
  d = Math.min(d, order.slots[b].pct - 1);
  if (d <= 0) return false;
  order.slots[a].pct += d; order.slots[b].pct -= d;
  return true;
}
function pickLocked(order, cfg, rng, bases) { // never lock a base terrain the current order (or its moons) needs
  var need = {}; order.slots.forEach(function (s) { baseInputs(s.terrain, need); }); (order.moons || []).forEach(function (m) { m.slots.forEach(function (s) { baseInputs(s.terrain, need); }); });
  var cand = (bases || BASES).filter(function (t) { return !need[t]; });
  return shuffle(cand, rng).slice(0, Math.max(0, cfg.lockedCount | 0));
}

/* ----- a round (one 90 s level). spec adds: seconds, mods[], brushMul, autoFinish, steady ----- */
function gridFor(order, cfg) { return makeGrid(Math.max(4, Math.round((cfg.GRID | 0) * (order.size || 1))), order.shape); }
function internPaint(r) { // intern: pre-paint a blob (about internPct % of the planet) with the terrain the order wants most
  var g = r.grid, G = g.G, order = r.queue[0], big = order.slots[0], want = Math.round(g.total * r.cfg.internPct / 100), i, n = 0, cx, cy, cells = [];
  order.slots.forEach(function (sl) { if (sl.pct > big.pct) big = sl; });
  for (i = 0; i < g.cells.length; i++) if (g.inside[i]) cells.push(i);
  if (!cells.length || want < 1) return;
  i = cells[randInt(r.rng, 0, cells.length - 1)]; cx = i % G; cy = (i / G) | 0;
  cells.sort(function (a, b) { return ((a % G - cx) * (a % G - cx) + ((a / G | 0) - cy) * ((a / G | 0) - cy)) - ((b % G - cx) * (b % G - cx) + ((b / G | 0) - cy) * ((b / G | 0) - cy)); });
  for (i = 0; i < cells.length && n < want; i++) if (!g.cells[cells[i]]) { g.cells[cells[i]] = big.terrain; r.blank--; n++; }
}
function armOrder(r) {
  r.grid = gridFor(r.queue[0], r.cfg); r.blank = r.grid.total; r.planetStart = r.elapsed; r.bucketUsed = false; r.planetNo = (r.planetNo || 0) + 1;
  r.fickleAt = r.mod.fickle ? r.elapsed + (0.3 + 0.3 * r.rng()) * r.cfg.fickleOrderSec : Infinity;
  if (r.intern) internPaint(r);
  if (r.mod.locked) { r.locked = pickLocked(r.queue[0], r.cfg, r.rng, basesOf(r.owned)); r.lockNext = r.elapsed + r.cfg.lockedEverySec; }
  var o = r.queue[0]; // v2.0: moons are separate little grids painted alongside the planet
  r.moons = (o.moons || []).map(function (m) { var g = makeGrid(Math.max(6, Math.round(r.grid.G * m.size)), m.shape); return { order: m, grid: g, blank: g.total }; });
  r.pickyBlocked = false;
}
function createPaintRound(cfg, spec, rng) {
  var mod = {}; (spec.mods || []).forEach(function (m) { mod[m] = true; });
  var secs = spec.seconds || cfg.roundSeconds;
  var r = {
    cfg: cfg, spec: spec, rng: rng, owned: spec.owned || emptyOwned(), mod: mod,
    timeLeft: secs, seconds: secs, elapsed: 0, planetStart: 0, over: false, endReason: null,
    queue: [generateOrder(spec, cfg, rng), generateOrder(spec, cfg, rng)], results: [], skipped: 0, points: 0, moons: [],
    brushMul: spec.brushMul || 1, autoFinish: !!spec.autoFinish, steady: !!spec.steady,
    events: [], locked: [], meteor: null, meteorNext: cfg.meteorEverySec, freeSkips: spec.freeSkips || 0,
    basePct: spec.brushPct || cfg.brushRadiusPct, shape: spec.brushShape || "circle",
    undoLeft: spec.undo ? cfg.undoCount : 0, freezeLeft: spec.freeze ? 1 : 0, frozen: 0, cushion: !!spec.cushion, tip: !!spec.tip, loyalty: !!spec.loyalty, intern: !!spec.intern,
    money: spec.money || null, streak: 0 // v2.1 stackable money items and Handshake Agreements
  };
  if (r.money && r.money.lucky) r.luck = makeRng((rng() * 4294967296) >>> 0);
  armOrder(r);
  return r;
}
function pulsePct(r) { return r.mod.pulse ? r.cfg.pulseAmpPct * Math.sin(2 * Math.PI * r.elapsed / r.cfg.pulseSec) : 0; } // pulsing brush boss: +-5 points
function brushRad(r) { // in grid squares; relative to the MAX planet, so small planets need fewer dabs
  var k = r.mod.shrink ? 1 - (1 - r.cfg.shrinkToPct / 100) * Math.min(1, r.elapsed / r.seconds) : 1;
  return (r.cfg.GRID / 2) * Math.max(1, r.basePct + pulsePct(r)) / 100 * r.brushMul * k;
}
function moonBrushRad(r, m) { // on a moon the brush radius is a third of the moon's radius (and pulses along with the main brush)
  return (m.grid.G / 2) * r.cfg.moonBrushPct / 100 * (1 + pulsePct(r) / Math.max(1, r.basePct));
}
function advanceOrder(r) { r.queue.shift(); r.queue.push(generateOrder(r.spec, r.cfg, r.rng)); r.meteor = null; armOrder(r); }
function meteorStrike(r, m) {
  var g = r.grid, G = g.G, n = 0;
  for (var y = Math.max(0, Math.floor(m.cy - m.rad)); y <= Math.min(G - 1, Math.ceil(m.cy + m.rad)); y++)
    for (var x = Math.max(0, Math.floor(m.cx - m.rad)); x <= Math.min(G - 1, Math.ceil(m.cx + m.rad)); x++) {
      var i = y * G + x;
      if (g.inside[i] && g.cells[i] && (x + 0.5 - m.cx) * (x + 0.5 - m.cx) + (y + 0.5 - m.cy) * (y + 0.5 - m.cy) <= m.rad * m.rad) { g.cells[i] = 0; r.blank++; n++; }
    }
  return n;
}
function roundTick(r, dt) {
  if (r.over) return;
  var run = dt;
  if (r.frozen > 0) { run = Math.max(0, dt - r.frozen); r.frozen = Math.max(0, r.frozen - dt); if (!r.frozen) r.events.push("thaw"); }
  if (!r.spec.practice) r.timeLeft -= run;
  r.elapsed += dt;
  if (r.timeLeft <= 0) { r.elapsed += r.timeLeft; r.timeLeft = 0; r.over = true; r.endReason = "time"; return; }
  if (r.elapsed >= r.fickleAt) { r.fickleAt = Infinity; if (fickleShift(r.queue[0], r.cfg, r.rng)) r.events.push("fickle"); }
  if (r.mod.meteors) {
    if (!r.meteor && r.elapsed >= r.meteorNext - r.cfg.meteorWarnSec) {
      var g = r.grid, painted = [], i;
      for (i = 0; i < g.cells.length; i++) if (g.inside[i] && g.cells[i]) painted.push(i);
      if (painted.length) { i = painted[randInt(r.rng, 0, painted.length - 1)]; r.meteor = { cx: i % g.G + 0.5, cy: Math.floor(i / g.G) + 0.5, rad: brushRad(r) * r.cfg.meteorSizeMul, at: r.meteorNext }; r.events.push("meteorWarn"); }
      else r.meteorNext += 1;
    }
    if (r.meteor && r.elapsed >= r.meteor.at) { meteorStrike(r, r.meteor); r.meteor = null; r.meteorNext = r.elapsed + r.cfg.meteorEverySec; r.events.push("meteor"); }
  }
  if (r.mod.locked && r.elapsed >= r.lockNext) { r.locked = pickLocked(r.queue[0], r.cfg, r.rng, basesOf(r.owned)); r.lockNext = r.elapsed + r.cfg.lockedEverySec; r.events.push("locked"); }
}
function roundSkip(r) {
  if (r.over || !r.cfg.skipEnabled) return false;
  r.skipped++; advanceOrder(r);
  if (r.freeSkips > 0) { r.freeSkips--; r.timeLeft += r.cfg.freeSkipSec; r.events.push("freeSkip"); }
  else if (r.cfg.skipPenaltySec > 0) roundTick(r, r.cfg.skipPenaltySec);
  return true;
}
// One dab at (cx,cy), radius rad, in grid squares. Every square the brush touches at all changes whole.
// opt.bot = transform brush (only cells with an owned recipe change); opt.mix = MIX on (only cells that combine with id change).
function paintSpray(r, cx, cy, rad, id, opt) { // opt.body = a moon ({ grid, blank }); the planet otherwise
  var changed = [], bot = opt && opt.bot, mix = opt && opt.mix && id > 0, B = (opt && opt.body) || r;
  if (r.over || !(rad > 0)) return changed;
  if (!bot && r.locked.indexOf(id) >= 0) return changed;
  var g = B.grid, G = g.G, cells = g.cells, r2 = rad * rad;
  var x0 = Math.max(0, Math.floor(cx - rad)), x1 = Math.min(G - 1, Math.floor(cx + rad));
  var y0 = Math.max(0, Math.floor(cy - rad)), y1 = Math.min(G - 1, Math.floor(cy + rad));
  for (var y = y0; y <= y1; y++) for (var x = x0; x <= x1; x++) {
    var i = y * G + x; if (!g.inside[i]) continue;
    var cur = cells[i], nid = bot ? botOut(bot, cur, r.owned) : mix ? mixOut(cur, id, r.owned) : id;
    if ((bot || mix) && !nid) continue;
    if (nid === cur) continue;
    if (!brushHits(r.shape, cx, cy, rad, r2, x, y)) continue;
    if (cur === 0) B.blank--; else if (nid === 0) B.blank++;
    cells[i] = nid; changed.push(i);
  }
  return changed;
}
// does a brush of this shape touch grid square (x, y)? Square = the circle's bounding box; triangle (point up) fits inside it.
function brushHits(shape, cx, cy, rad, r2, x, y) {
  if (shape === "square") return x < cx + rad && x + 1 > cx - rad && y < cy + rad && y + 1 > cy - rad;
  if (shape === "triangle") { // any corner or the centre of the square inside the triangle, or the triangle's apex inside the square
    var ax = cx, ay = cy - rad, bx = cx - rad, by = cy + rad, ex = cx + rad, ey = cy + rad;
    if (ax >= x && ax <= x + 1 && ay >= y && ay <= y + 1) return true;
    var pts = [[x, y], [x + 1, y], [x, y + 1], [x + 1, y + 1], [x + 0.5, y + 0.5]];
    for (var k = 0; k < 5; k++) { var px = pts[k][0], py = pts[k][1];
      var d1 = (px - bx) * (ay - by) - (ax - bx) * (py - by), d2 = (px - ax) * (ey - ay) - (ex - ax) * (py - ay), d3 = (px - ex) * (by - ey) - (bx - ex) * (py - ey);
      if (!((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0))) return true; }
    return false;
  }
  var nx = cx < x ? x : cx > x + 1 ? x + 1 : cx, ny = cy < y ? y : cy > y + 1 ? y + 1 : cy;
  return (nx - cx) * (nx - cx) + (ny - cy) * (ny - cy) <= r2;
}
// fill bucket: the connected area of the same terrain (blank or painted) around square i becomes id. Once per planet.
function bucketFill(r, i, id, body) {
  var B = body || r, g = B.grid, G = g.G, cells = g.cells, changed = [];
  if (r.over || r.bucketUsed || i < 0 || i >= cells.length || !g.inside[i] || r.locked.indexOf(id) >= 0) return changed;
  var from = cells[i]; if (from === id) return changed;
  var stack = [i], seen = new Uint8Array(cells.length); seen[i] = 1;
  while (stack.length) {
    var k = stack.pop(), x = k % G, nb = [x > 0 ? k - 1 : -1, x < G - 1 ? k + 1 : -1, k - G, k + G];
    if (from === 0) B.blank--; else if (id === 0) B.blank++;
    cells[k] = id; changed.push(k);
    for (var q = 0; q < 4; q++) { var n = nb[q]; if (n >= 0 && n < cells.length && !seen[n] && g.inside[n] && cells[n] === from) { seen[n] = 1; stack.push(n); } }
  }
  r.bucketUsed = true;
  return changed;
}
// undo: put back a snapshot taken at the start of the last stroke (same planet only)
function snapGrid(r) { return { planet: r.planetNo, cells: new Uint8Array(r.grid.cells), blank: r.blank, bucket: r.bucketUsed, moons: (r.moons || []).map(function (m) { return { cells: new Uint8Array(m.grid.cells), blank: m.blank }; }) }; }
function roundUndo(r, snap) {
  if (r.over || r.undoLeft <= 0 || !snap || snap.planet !== r.planetNo) return false;
  r.grid.cells.set(snap.cells); r.blank = snap.blank; r.bucketUsed = snap.bucket; r.undoLeft--;
  (snap.moons || []).forEach(function (m, k) { if (r.moons[k]) { r.moons[k].grid.cells.set(m.cells); r.moons[k].blank = m.blank; } });
  return true;
}
function roundFreeze(r) { if (r.over || r.freezeLeft <= 0) return false; r.freezeLeft--; r.frozen = r.cfg.freezeSec; return true; }
function bodyDone(B, pct) { return B.blank <= Math.max(0, Math.floor(B.grid.total * (100 - pct) / 100)); }
function finishBody(r, B, order) { // score one body (planet or moon); auto-finish fills its last squares for the best score
  var f, cells;
  if (r.autoFinish) { cells = autoFill(B.grid, order); f = scorePlanet(order, countGrid({ cells: cells, inside: B.grid.inside }), B.grid.total, r.cfg); }
  else { f = scorePlanet(order, countGrid(B.grid), B.grid.total, r.cfg); cells = fillBlanks(new Uint8Array(B.grid.cells), B.grid, order.picky, order); }
  f.cells = cells; f.grid = B.grid; return f;
}
function blendGrade(gi, moonGis) { // the planet counts fully, each moon counts half
  if (!moonGis.length) return gi;
  var s = 5 - gi, w = 1; moonGis.forEach(function (m) { s += 0.5 * (5 - m); w += 0.5; });
  return 5 - roundHalfUp(s / w);
}
function paintFinishIfDone(r) {
  if (r.over) return null;
  var cfg = r.cfg, pct = r.autoFinish ? cfg.autoFinishPct : cfg.paintFinishPct, order = r.queue[0];
  if (!bodyDone(r, pct) || !r.moons.every(function (m) { return bodyDone(m, pct); })) return null; // the planet ships only when every moon is done too
  if (order.picky && pickyContacts(r.grid.cells, r.grid, order.picky).length) { // a broken picky rule holds the planet back until it's fixed
    if (!r.pickyBlocked) { r.pickyBlocked = true; r.events.push("pickyBlock"); }
    return null;
  }
  var f = finishBody(r, r, order);
  f.order = order; f.seconds = r.elapsed - r.planetStart;
  f.moons = r.moons.map(function (m) { var mf = finishBody(r, m, m.order); mf.order = m.order; mf.good = mf.gi <= 3; return mf; });
  var good = f.moons.filter(function (m) { return m.good; }).length; // each moon graded C or better adds +0.5x
  f.multEff = order.mult + cfg.moonBonusPct * good;
  // the tier-2 / moon bonus is part of the order's pay, so it scales with the grade like the base pay does
  var withBonus = payFor(Math.ceil(order.basePay * f.multEff / 100 - 1e-9), f.gi, cfg);
  f.blendGi = blendGrade(f.gi, f.moons.map(function (m) { return m.gi; }));
  f.points = cfg.pointsByGrade[f.blendGi]; f.t2 = withBonus - f.paid; f.paid = withBonus; f.steady = r.steady && f.gi <= 2 ? 1 : 0;
  if (r.mod.vip && f.blendGi > 2) { f.paid = 0; f.points = 0; f.t2 = 0; f.vip = true; }
  f.tip = r.tip && f.seconds < cfg.tipSec && f.gi <= 2 && !f.vip ? cfg.tipCredits : 0;
  f.loyalty = r.loyalty && (r.results.length + 1) % r.cfg.loyaltyEvery === 0 && !f.vip ? f.paid : 0;
  moneyExtras(r, f, order);
  r.points += f.points; r.results.push(f); advanceOrder(r);
  return f;
}
/* ----- v2.1: stackable money items and Handshake Agreements, worked out as each planet ships ----- */
function biggestSlot(order) { var b = null; order.slots.forEach(function (s) { if (!b || s.pct > b.pct) b = s; }); return b; }
function moneyExtras(r, f, order) {
  var m = r.money, p = f.paid; f.extras = {}; if (!m || f.vip || !p) { if (m && f.blendGi > 1) r.streak = 0; return; }
  if (m.streak) { if (f.blendGi <= 1) { r.streak++; if (r.streak > 1) f.extras.streak = Math.round(p * Math.min(0.5, 0.05 * m.streak * (r.streak - 1))); } else r.streak = 0; }
  if (m.overtime && r.timeLeft <= 10 * m.overtime) f.extras.overtime = p;
  if (m.lucky && r.luck && r.luck() < 0.05 * m.lucky) f.extras.lucky = 2 * p;
  if (m.premium && order.slots.some(function (s) { return TERRAINS[s.terrain] && TERRAINS[s.terrain].tier >= 2; })) f.extras.premium = Math.max(1, Math.round(p * 0.1 * m.premium));
  var big = biggestSlot(order); if (m.unions && big && big.terrain >= 1 && big.terrain <= 6 && m.unions[big.terrain]) f.extras.union = Math.max(1, Math.round(p * 0.5));
}
function extrasOf(f) { var t = 0; if (f.extras) for (var k in f.extras) t += f.extras[k]; return t; }
function summarizeRound(r) {
  var pay = 0, secs = 0, gis = [], t2 = 0, steady = 0, points = 0, tips = 0, loyal = 0, cushion = 0, worst = -1, ex = {}, exTotal = 0;
  function bg(p) { return p.blendGi === undefined ? p.gi : p.blendGi; }
  r.results.forEach(function (p, i) {
    pay += p.paid; secs += p.seconds; gis.push({ gi: p.gi, w: 1 }); (p.moons || []).forEach(function (m) { gis.push({ gi: m.gi, w: 0.5 }); });
    t2 += p.t2; steady += p.steady; points += p.points; tips += p.tip || 0; loyal += p.loyalty || 0; if (worst < 0 || bg(p) > bg(r.results[worst])) worst = i;
    if (p.extras) for (var k in p.extras) { ex[k] = (ex[k] || 0) + p.extras[k]; exTotal += p.extras[k]; }
  });
  if (r.cushion && worst >= 0) { // grade cushion: the worst planet's points count one grade higher
    var w = r.results[worst], up = Math.max(0, bg(w) - 1);
    cushion = (w.vip && up > 2) ? 0 : r.cfg.pointsByGrade[up] - w.points;
  }
  var og = overallGrade(gis, r.cfg), bonus = og ? og.bonus : 0;
  return {
    planets: r.results.length, payments: pay, overall: og ? og.grade : "-", overallGi: og ? og.gi : 5, bonus: bonus, t2: t2, steady: steady, tips: tips, loyalty: loyal, cushion: cushion,
    extras: ex, extrasTotal: exTotal,
    total: pay + bonus + steady + tips + loyal + exTotal, points: points + cushion, secondsLeft: r.timeLeft,
    avgSeconds: r.results.length ? secs / r.results.length : 0, skipped: r.skipped
  };
}

/* ----- v2.1.3 empty-spot hint: where the unpainted squares are, and how much of the job is painted ----- */
function emptySpots(grid) { // connected groups of blank squares, biggest first: { n, cx, cy (grid units), cells[] }
  var G = grid.G, seen = new Uint8Array(grid.cells.length), out = [];
  for (var i = 0; i < grid.cells.length; i++) {
    if (!grid.inside[i] || grid.cells[i] || seen[i]) continue;
    var st = [i], cells = [], sx = 0, sy = 0; seen[i] = 1;
    while (st.length) {
      var k = st.pop(), ns = nbrs(k, G, grid.cells.length); cells.push(k); sx += k % G + 0.5; sy += ((k / G) | 0) + 0.5;
      for (var q = 0; q < ns.length; q++) { var j = ns[q]; if (!seen[j] && grid.inside[j] && !grid.cells[j]) { seen[j] = 1; st.push(j); } }
    }
    out.push({ n: cells.length, cx: sx / cells.length, cy: sy / cells.length, cells: cells });
  }
  return out.sort(function (a, b) { return b.n - a.n; });
}
function hintState(r, cfg) { // null while the job is at or under idleHintMinPct painted; otherwise what the hint should show
  if (r.over || !(cfg.idleHintSec > 0)) return null;
  var bodies = [r].concat(r.moons || []), tot = 0, blank = 0;
  bodies.forEach(function (B) { tot += B.grid.total; blank += B.blank; });
  var pct = tot ? Math.floor(100 * (tot - blank) / tot) : 0, ship = r.autoFinish ? cfg.autoFinishPct : cfg.paintFinishPct;
  if (pct <= cfg.idleHintMinPct) return null;
  var spots = [];
  bodies.forEach(function (B, k) { if (!bodyDone(B, ship)) emptySpots(B.grid).forEach(function (s) { s.body = k - 1; spots.push(s); }); }); // body -1 = the planet, 0+ = a moon
  var picky = !spots.length && !!r.queue[0].picky && pickyContacts(r.grid.cells, r.grid, r.queue[0].picky).length > 0;
  if (!spots.length && !picky) return null;
  return { pct: pct, shipAt: ship, spots: spots, onMoons: spots.filter(function (s) { return s.body >= 0; }).length, picky: picky };
}

/* ----- story run: 4 galaxies x (3 levels + boss). Galaxy 1 is always the same; galaxies 2-4 each draw one complication ----- */
var GALAXIES = 4, LPG = 4, LEVELS = GALAXIES * LPG;
var COMPLICATIONS = ["bot:hot", "bot:chill", "bot:low", "bot:high", "shapes:basic", "shapes:geometric", "shapes:royal", "shapes:sharp", "recipes", "picky", "moons"]; // exactly ONE per galaxy, drawn from what the company has unlocked
var RECIPES_PER_DRAW = 2;
var COMP_INFO = {
  "bot:hot": ["HOTBOT ONLINE", "HotBot heats up whatever terrain is in your well"], "bot:chill": ["CHILLBOT ONLINE", "ChillBot freezes whatever terrain is in your well"],
  "bot:low": ["LOWBOT ONLINE", "LowBot sinks whatever terrain is in your well"], "bot:high": ["HIGHBOT ONLINE", "HighBot raises whatever terrain is in your well"],
  "shapes:basic": ["ODD-SHAPED PLANETS", "Squares, half-moons, rectangles, ovals, donuts and capsules start turning up alongside the circles"],
  "shapes:geometric": ["GEOMETRIC PLANETS", "Customers start asking for triangles, teardrops, trapezoids and every kind of -gon"],
  "shapes:royal": ["ROYAL PLANETS", "Customers start asking for hearts, clubs, spades and diamonds, plus crowns, clovers and chalices"],
  "shapes:sharp": ["SHARP PLANETS", "Customers start asking for kites, crescents, crosses, stars and starbursts"],
  "picky": ["PICKY CUSTOMERS", "Some customers won't let one terrain touch two of the others"],
  "moons": ["MOONS", "Some planets come with a moon or two that need painting as well"],
  "recipes": ["NEW RECIPES", "You learn two new terrains you can mix in your well"],
  "size": ["PLANETS COME IN SIZES", "Planets range from small to full size. Your brush stays the same, so the small ones fill up fast"]
};
var GALAXY_NAMES = {
  "bot:hot": ["The Scorch Nebula", "Cinder Reach", "The Kiln Cluster", "The Blistering Belt", "Furnace Drift", "The Sauna Sector", "Ember Spur", "The Toasty Expanse", "Simmer Quadrant"],
  "bot:chill": ["The Frostbite Belt", "Glacier Drift", "The Shiver Expanse", "The Icebox Cluster", "Brrr Reach", "The Permafrost Spur", "Snowglobe Sector", "The Cold Shoulder Nebula", "Sleet Corridor"],
  "bot:low": ["The Sunken Deep", "Basin Reach", "The Undertow Cluster", "The Basement Nebula", "Lowland Drift", "The Sinkhole Sector", "Trench Spur", "The Bottom Shelf", "Gully Quadrant"],
  "bot:high": ["The Summit Spiral", "Peak Reach", "The Altitude Belt", "The Lofty Expanse", "Ridge Cluster", "The Top Shelf Nebula", "Spire Sector", "The Nosebleed Drift", "Plateau Spur"],
  "shapes:basic": ["Square One Sector", "The Donut Hole Nebula", "Racetrack Reach", "The Brickyard Belt", "Half-Moon Bay Drift", "The Pill Box Cluster", "Basic Cable Quadrant", "The Plain Jane Spur", "Egg Carton Expanse"],
  "shapes:geometric": ["The Geometry Sector", "Polygon Reach", "The Angular Belt", "The Protractor Nebula", "Hexagon Drift", "The Right Angle Spur", "Vertex Cluster", "The Ruler's Expanse", "Isosceles Quadrant"],
  "shapes:royal": ["The Royal Flush", "The Kingdom Cluster", "Crown Jewel Nebula", "Throne Room Sector", "Holy Grail Drift", "High Stakes Expanse", "Lucky Clover Belt", "Court Jester Spur", "Regent Quadrant"],
  "shapes:sharp": ["The Pointy Nebula", "Supernova Reach", "The Paper Cut Nebula", "Razor's Edge Quadrant", "Crossroads Cluster", "Crescent Moon Spur", "Tailspin Expanse", "Thumbtack Spur", "The Splinter Belt"],
  "picky": ["The Complaints Nebula", "Fussy Reach", "The Nitpick Cluster", "The Particular Expanse", "Grievance Drift", "The Fine Print Sector", "Manager Spur"],
  "moons": ["The Satellite Spiral", "Moonlight Reach", "The Lunar Cluster", "Tidal Drift", "The Crater Belt", "Orbit Quadrant", "The Tag-Along Nebula"],
  "recipes": ["The Kitchen Nebula", "Blender Reach", "The Fusion Cluster", "Smoothie Drift", "The Mixing Bowl", "Alloy Spur", "The Cocktail Sector", "Hybrid Expanse", "The Recipe Belt"],
  "size": ["The Scale Drift", "Variable Reach", "The One-Size-Fits-Some Cluster"]
};
var HOME_GALAXY = "The Home Spiral";
function newMeta() { return { stock: 0, hq: {}, best: 0, runs: 0, arcadeTier2Unlocked: false, seen: {}, bestArc: {}, notoriety: 0, pendingTwists: [], pendingBases: [], cos: {} }; }
/* ----- v2.0 company levels. Every Run Star ever earned is notoriety. Level L -> L+1 costs levelBase + (L-1) x levelStep stars. ----- */
var UNLOCKS = ["base:4", "shapes:geometric", "bot:hot", "shapes:royal", "base:5", "bot:low", "shapes:sharp", "bot:high", "picky", "moons"]; // v2.1: unlocked at levels 2-11, easy to hard, no two shape sets back to back
function levelCost(L, cfg) { return cfg.levelBase + (L - 1) * cfg.levelStep; }
function levelProgress(n, cfg) { var L = 1, cum = 0; while (L < cfg.maxLevel && n >= cum + levelCost(L, cfg)) { cum += levelCost(L, cfg); L++; } return { level: L, into: n - cum, need: L < cfg.maxLevel ? levelCost(L, cfg) : 0, start: cum }; }
function levelFor(n, cfg) { return levelProgress(n, cfg).level; }
function starsForLevel(L, cfg) { var c = 0; for (var k = 1; k < L; k++) c += levelCost(k, cfg); return c; }
function unlocksFor(level) {
  var u = { bases: STARTER_BASES.slice(), bots: { chill: true }, shapes: { basic: true }, picky: false, moons: false };
  UNLOCKS.slice(0, Math.max(0, level - 1)).forEach(function (k) {
    if (k.indexOf("base:") === 0) u.bases.push(+k.slice(5)); else if (k.indexOf("bot:") === 0) u.bots[k.slice(4)] = true; else if (k.indexOf("shapes:") === 0) u.shapes[k.slice(7)] = true; else u[k] = true;
  });
  u.bases.sort(); return u;
}
function twistPool(u) {
  var p = []; BOTS.forEach(function (b) { if (u.bots[b]) p.push("bot:" + b); });
  SHAPE_SET_KEYS.forEach(function (k) { if (u.shapes[k]) p.push("shapes:" + k); });
  p.push("recipes"); if (u.picky) p.push("picky"); if (u.moons) p.push("moons"); return p;
}
function stationTiers(level) { return 1 + [2, 4, 6, 9].filter(function (n) { return level >= n; }).length; } // HQ tiers: 2nd at level 2, 3rd at 4, 4th at 6, 5th at 9
function addNotoriety(meta, stars, cfg) { // returns the levels reached, each with what it unlocked; queues the next run's guaranteed twist / featured terrain
  var before = levelFor(meta.notoriety, cfg); meta.notoriety += Math.max(0, stars);
  var after = levelFor(meta.notoriety, cfg), ups = [];
  for (var L = before + 1; L <= after; L++) {
    var k = UNLOCKS[L - 2]; ups.push({ level: L, unlock: k });
    if (k.indexOf("base:") === 0) meta.pendingBases.push(+k.slice(5)); else meta.pendingTwists.push(k);
  }
  return ups;
}
function systemNameFor(run, level) { // v2.1: a level's solar-system name ("Anomalous Quadrant" for bosses); null if its galaxy isn't entered yet
  var li = levelInfo(level), gi = run && run.galaxies ? run.galaxies[li.g] : null;
  if (li.boss) return "Anomalous Quadrant";
  if (!gi) return null;
  if (!gi.sys) { var r = makeRng(1 + li.g * 7919 + (gi.name || "").length * 31), n = []; for (var l = 0; l < LPG - 1; l++) n.push(systemName(r)); gi.sys = n; } // older saves
  return gi.sys[li.l];
}
function levelInfo(level) { return { g: Math.floor(level / LPG), l: level % LPG, boss: level % LPG === LPG - 1 }; }
function quotaFor(level, cfg) { var li = levelInfo(level); return cfg["quotasG" + (li.g + 1)][li.l]; }
function newRun(meta, cfg, rng) {
  var unl = unlocksFor(levelFor(meta.notoriety || 0, cfg)), pool = twistPool(unl), hq = meta.hq || {};
  var forced = (meta.pendingTwists || []).filter(function (t, i, a) { return pool.indexOf(t) >= 0 && a.indexOf(t) === i; }); // a fresh unlock is guaranteed in the next run
  var comps = shuffle(forced.slice(0, GALAXIES - 1).concat(shuffle(pool.filter(function (t) { return forced.indexOf(t) < 0; }), rng)).slice(0, GALAXIES - 1), rng);
  var boost = (meta.pendingBases || []).filter(function (b) { return unl.bases.indexOf(b) >= 0; });
  meta.pendingTwists = []; meta.pendingBases = [];
  var mi = comps.indexOf("moons"), items = newItems();
  if (hq.cshield) items.shield = 1; if (hq.staffIntern) items.intern = true;
  return { v: 3, level: 0, wallet: hq.signing ? cfg.signingMC : 0, points: 0, owned: emptyOwned(unl.bases), unl: unl, boostBases: boost,
    perks: { bossBonus: !!hq.bossBonus, bulk: !!hq.bulk },
    items: items, brushPct: cfg.brushRadiusPct, brushShape: "circle",
    comps: comps, bossMods: pickBossMods(cfg, rng, { moonsFrom: mi >= 0 ? mi + 1 : Infinity, bases: unl.bases.length }),
    galaxies: [], featured: [], force: null, over: false, won: false, credits: 0 };
}
function newItems() { return { brush: 0, time: 0, peek: false, auto: false, steady: false, skips: false, boost: false, shield: 0, rainbow: 0,
  dialSize: false, dialShape: false, undo: false, freeze: false, bucket: false, cushion: false, tip: false, loyalty: false, intern: false, sous: false,
  streak: 0, savings: 0, options: 0, overtime: 0, lucky: 0, premium: 0, unions: {} }; } // v2.1
function normalizeRun(run, cfg) { // older saves: add missing item slots and brush settings
  var d = newItems(); for (var k in d) if (!(k in run.items)) run.items[k] = d[k];
  delete run.items.well2;
  if (run.items.calm) run.wallet += 20; // calm token was retired in v1.6: refund what it cost
  delete run.items.calm;
  if (typeof run.brushPct !== "number") run.brushPct = cfg.brushRadiusPct;
  if (["circle", "square", "triangle"].indexOf(run.brushShape) < 0) run.brushShape = "circle";
  if (!run.usedNames || typeof run.usedNames !== "object") run.usedNames = {};
  migrateSetKeys(run);
  return run;
}
/* ----- v2.1: the SUITS shape set became ROYAL. Rename the key wherever an older save kept it ----- */
function renameSetKey(k) { return k === "shapes:suits" ? "shapes:royal" : k; }
function migrateSetKeys(o) {
  if (!o || typeof o !== "object") return o;
  if (Array.isArray(o.comps)) o.comps = o.comps.map(renameSetKey);
  if (Array.isArray(o.pendingTwists)) o.pendingTwists = o.pendingTwists.map(renameSetKey);
  if (o.galaxies) Object.keys(o.galaxies).forEach(function (g) { var gi = o.galaxies[g]; if (gi && gi.comp) gi.comp = renameSetKey(gi.comp); });
  if (o.seen && o.seen["gal:shapes:suits"]) { o.seen["gal:shapes:royal"] = o.seen["gal:shapes:suits"]; delete o.seen["gal:shapes:suits"]; }
  return o;
}
function clampDial(pct, cfg) { return Math.max(cfg.dialMinPct, Math.min(cfg.dialMaxPct, pct)); }
function runComps(run, g) { return run.comps.slice(0, Math.max(0, g)); } // complications active in galaxy g (they stack)
// enter galaxy g: unlock its bot and one random mix recipe; returns the intro record (stored on the run)
function enterGalaxy(run, g, cfg, rng) {
  if (run.galaxies[g]) return run.galaxies[g];
  var before = makeableList(run.owned), comp = g > 0 ? run.comps[g - 1] : null, mixes = [];
  if (comp && comp.indexOf("bot:") === 0) run.owned.bots[comp.slice(4)] = true;
  if (comp === "recipes") for (var k = 0; k < RECIPES_PER_DRAW; k++) { // only this twist hands out mix recipes
    var cand = MIXES.filter(function (m) { return !run.owned.mixes[m.id] && makeable(m.a, run.owned) && makeable(m.b, run.owned); });
    if (!cand.length) break;
    var id = cand[randInt(rng, 0, cand.length - 1)].id; run.owned.mixes[id] = true; mixes.push(id);
  }
  var after = makeableList(run.owned);
  run.featured = after.filter(function (t) { return before.indexOf(t) < 0; });
  if (g === 0) run.featured = (run.boostBases || []).slice(); // a newly unlocked terrain is ordered more often all run (kept in boostBases)
  var names = comp ? GALAXY_NAMES[comp] : null;
  var q = rng(), gname = !names ? HOME_GALAXY : q < 0.13 ? pick(REAL_SYSTEMS, rng) : q < 0.25 ? pick(DEADPAN_SYSTEMS, rng) : pick(names, rng);
  var info = { g: g, name: gname, comp: comp, mixes: mixes, newTerrains: run.featured.slice(),
    terrains: cfg.galaxyTerrains[g], moreTerrains: g > 0 && cfg.galaxyTerrains[g] > cfg.galaxyTerrains[g - 1], shown: false }; // shown: set once the player has clicked through the intro
  var srng = makeRng((rng() * 4294967296) >>> 0), taken = {}; // v2.1: name the galaxy's solar systems now, so the map, the button and the review agree
  run.galaxies.forEach(function (gi) { if (gi && gi.sys) gi.sys.forEach(function (n) { taken[n] = true; }); });
  info.sys = [];
  for (var l = 0; l < LPG - 1; l++) { var nm = systemName(srng), t = 0; while (taken[nm] && t++ < 30) nm = systemName(srng); taken[nm] = true; info.sys.push(nm); }
  run.galaxies[g] = info;
  return info;
}
function catchUpGalaxies(run, cfg, rng) { // make sure every galaxy up to the current one has been entered (dev jumps, old saves)
  var g = levelInfo(run.level).g, out = [];
  for (var k = 0; k <= g; k++) if (!run.galaxies[k]) out.push(enterGalaxy(run, k, cfg, rng));
  return out;
}
function pendingIntros(run) { // galaxies entered (so their bots, recipes and terrains are live) whose intro the player has not yet seen. Older saves have no flag and count as seen.
  var out = [], g = levelInfo(run.level).g, k;
  for (var k = 0; k <= g; k++) if (run.galaxies[k] && run.galaxies[k].shown === false) out.push(k);
  return out;
}
function levelMods(run, level) {
  var li = levelInfo(level), m = li.boss ? (run.bossMods[li.g] || []).slice() : [];
  if (run.force && level === run.level && m.indexOf(run.force) < 0) m.push(run.force);
  return m;
}
function runPicky(run, g) { return runComps(run, g).indexOf("picky") >= 0; }
function runMoons(run, g) { return runComps(run, g).indexOf("moons") >= 0; }
function storyShapes(comps) {
  var s = ["circle"];
  comps.forEach(function (c) { if (c.indexOf("shapes:") === 0) s = s.concat(SHAPE_SETS[c.slice(7)]); });
  return s;
}
function levelSpec(run, meta, cfg) {
  var li = levelInfo(run.level), mods = levelMods(run, run.level), g = li.g, comps = runComps(run, g), it = run.items;
  var secs = (mods.indexOf("rush") >= 0 ? cfg.rushSeconds : cfg.roundSeconds) + run.items.time * cfg.timeStackSec + (meta.hq.headStart ? 10 : 0);
  return {
    n: cfg.galaxyTerrains[g], six: mods.indexOf("six") >= 0, shapes: storyShapes(comps), sizeMin: cfg.sizeVarRange[0], sizeMax: cfg.sizeVarRange[1],
    tier2: true, owned: run.owned, featured: (run.featured || []).concat(run.boostBases || []), multBoost: !!run.items.boost, seconds: secs, mods: mods, quota: quotaFor(run.level, cfg),
    brushMul: Math.pow(cfg.brushStackMul, it.brush) * (meta.hq.bigBrush ? 1.15 : 1), wells: hasWell(run.owned) ? 1 : 0,
    picky: runPicky(run, g), moons: runMoons(run, g), rainbow: it.rainbow === 1,
    usedNames: run.usedNames || (run.usedNames = {}), // v2.1: no customer name repeats within a run
    money: { streak: it.streak || 0, overtime: it.overtime || 0, lucky: it.lucky || 0, premium: it.premium || 0, unions: it.unions || {} },
    freeSkips: it.skips ? cfg.freeSkipCount : 0,
    dialSize: !!it.dialSize, dialShape: !!it.dialShape, brushPct: it.dialSize ? clampDial(run.brushPct, cfg) : cfg.brushRadiusPct, brushShape: it.dialShape ? run.brushShape : "circle",
    undo: !!it.undo, freeze: !!it.freeze, bucket: !!it.bucket, cushion: !!it.cushion, tip: !!it.tip, loyalty: !!it.loyalty, intern: !!it.intern, sous: !!it.sous,
    autoFinish: run.items.auto, steady: run.items.steady, peek: run.items.peek, story: true, g: g, l: li.l, boss: li.boss
  };
}
function arcadeBases(cfg) { return STARTER_BASES.concat(cfg.arcadeLake ? [4] : [], cfg.arcadePlains ? [5] : []).sort(); }
function arcadeSpec(cfg, unlocked, meta) { // v2.0: everything is open in Arcade (testing), with toggles for Lake, Plains, picky customers and moons
  var t2 = !!cfg.arcadeTier2 && !!unlocked, bases = arcadeBases(cfg);
  return { n: cfg.arcadeCount | 0, shapes: cfg.randomShapes ? SHAPE_NAMES : ["circle"], sizeMin: cfg.sizeVarRange[0], sizeMax: cfg.sizeVarRange[1],
    tier2: t2, owned: t2 ? allOwned(bases) : emptyOwned(bases), seconds: cfg.roundSeconds, mods: [], brushMul: 1, wells: t2 ? 1 : 0, story: false,
    picky: !!cfg.arcadePicky && cfg.arcadeCount !== 3, moons: !!cfg.arcadeMoons,
    dialSize: !!cfg.arcadeDialSize, dialShape: !!cfg.arcadeDialShape, brushPct: cfg.brushRadiusPct, brushShape: "circle" };
}
function practiceSpec() { return { n: 3, shapes: ["circle"], sizeMin: 80, sizeMax: 80, tier2: false, owned: emptyOwned(STARTER_BASES), seconds: 599, mods: [], brushMul: 1, wells: 0, story: false, practice: true }; }
function finishLevel(run, sum, cfg) { // apply a finished level to the run
  var li = levelInfo(run.level), quota = quotaFor(run.level, cfg), passed = sum.points >= quota, shielded = false;
  if (!passed && run.items.shield === 1 && quota - sum.points <= cfg.shieldMargin) { passed = true; shielded = true; run.items.shield = 2; }
  run.points += sum.points; run.wallet = Math.max(0, run.wallet + sum.total); run.credits += sum.total; run.force = null;
  var bonusStars = passed && li.boss && run.perks && run.perks.bossBonus ? cfg.bossBonusStars : 0; // HQ Boss Bonus
  run.points += bonusStars;
  if (!passed) run.over = true;
  else { run.level++; if (run.level >= LEVELS) { run.over = true; run.won = true; } }
  return { passed: passed, quota: quota, shielded: shielded, bonusStars: bonusStars, newGalaxy: passed && !run.over && run.level % LPG === 0 };
}
function stockFor(points, cfg) { return Math.floor(points / cfg.stockPerPoints); }
function endRun(run, meta, cfg) { // banks Stock and notoriety; run.levelUps lists any company levels reached
  var s = stockFor(run.points, cfg) + (run.items && run.items.options || 0); meta.stock += s; meta.runs++; if (run.points > meta.best) meta.best = run.points; // v2.1: Stock Options pay out win or lose
  if (meta.notoriety === undefined) { meta.notoriety = 0; meta.pendingTwists = []; meta.pendingBases = []; }
  run.levelUps = addNotoriety(meta, run.points, cfg); return s;
}
function arcadeBest(meta, key, total) { var prev = meta.bestArc[key]; if (prev === undefined || total > prev) { meta.bestArc[key] = total; return true; } return false; }

/* ----- store (credits). Bots and recipes are no longer sold: galaxies hand them out ----- */
var STACKS = { streak: 3, savings: 3, options: 99, overtime: 3, lucky: 4, premium: 3 }; // v2.1: how many of each stackable money item a run can hold
function stackPrice(base, run, id, cfg) { var n = run && run.items ? run.items[id] || 0 : 0; return Math.round(base * (1 + (cfg.stackPriceStep || 0) * n)); }
function unionItems(cfg) { return BASES.map(function (t) { var n = TERRAINS[t].name;
  return { id: "union" + t, union: t, name: "HANDSHAKE AGREEMENT: " + n + " UNION", desc: "+50% pay on every planet where " + n.toLowerCase() + " is the biggest terrain on the order. Tier-2 terrains don't count. One per run.", price: cfg.priceUnion }; }); }
function storeItems(cfg, run) {
  return storeItemsBase(cfg).concat([
    { id: "streak", name: "HOT STREAK", desc: "Each planet graded A or better in a row pays 5% more than the last, until one scores lower. Each one you buy adds 5% per step.", price: stackPrice(cfg.priceStreak, run, "streak", cfg), stack: true },
    { id: "savings", name: "SAVINGS ACCOUNT", desc: "Your wallet earns 10% interest every time you visit the store. Stacks up to 30%.", price: stackPrice(cfg.priceSavings, run, "savings", cfg), stack: true },
    { id: "options", name: "STOCK OPTIONS", desc: "+1 HQ Stock when this run ends, win or lose. Buy as many as you like.", price: stackPrice(cfg.priceOptions, run, "options", cfg), stack: true },
    { id: "overtime", name: "OVERTIME PAY", desc: "Planets shipped in the last 10 s of a solar system pay double. Each one you buy adds 10 s more.", price: stackPrice(cfg.priceOvertime, run, "overtime", cfg), stack: true },
    { id: "lucky", name: "LUCKY COIN", desc: "Every planet has a 5% chance to pay triple. Each one you buy adds 5%.", price: stackPrice(cfg.priceLucky, run, "lucky", cfg), stack: true },
    { id: "premium", name: "PREMIUM PAINT", desc: "Orders with a tier-2 terrain pay 10% more. Stacks up to 30%.", price: stackPrice(cfg.pricePremium, run, "premium", cfg), stack: true }
  ]).concat(unionItems(cfg));
}
function storeItemsBase(cfg) {
  return [
    { id: "brush", name: "BRUSH +15%", desc: "Your brush gets 15% bigger. You can stack up to three of these.", price: cfg.priceBrush },
    { id: "time", name: "+" + cfg.timeStackSec + " SECONDS", desc: "Every solar system left in this run gets a longer clock. You can stack up to three of these.", price: cfg.priceTime },
    { id: "peek", name: "PEEK", desc: "Once per solar system, you can see your live percentages for a few seconds.", price: cfg.pricePeek },
    { id: "auto", name: "AUTO-FINISH", desc: "Once a planet is " + cfg.autoFinishPct + "% painted, it fills in its last squares for the best score it can get.", price: cfg.priceAuto },
    { id: "steady", name: "STEADY PAYOUT", desc: "You get an extra credit for every planet graded B or better.", price: cfg.priceSteady },
    { id: "skips", name: "FREE SKIPS", desc: "The first " + cfg.freeSkipCount + " skips in each solar system give you " + cfg.freeSkipSec + " extra seconds instead of costing you anything.", price: cfg.priceSkips },
    { id: "boost", name: "MULTIPLIER BOOST", desc: "Orders with tier-2 terrain pay one step more, so a single tier-2 terrain pays x1.5.", price: cfg.priceBoost },
    { id: "shield", name: "STAR SHIELD", desc: "Once per run, you can miss a star target by " + cfg.shieldMargin + "\u2605 or less and still pass.", price: cfg.priceShield },
    { id: "dialSize", name: "BRUSH SIZE DIAL", desc: "Arrows beside the planet let you size your brush anywhere from " + cfg.dialMinPct + " to " + cfg.dialMaxPct + "%, in " + cfg.dialStepPct + "% steps.", price: cfg.priceDialSize },
    { id: "dialShape", name: "BRUSH SHAPE DIAL", desc: "Switch your brush between a circle, a square and a triangle whenever you like.", price: cfg.priceDialShape },
    { id: "undo", name: "UNDO", desc: "Take back your last stroke, up to " + cfg.undoCount + " times in each solar system.", price: cfg.priceUndo },
    { id: "freeze", name: "TIME FREEZE", desc: "Once per solar system, you can stop the clock for " + cfg.freezeSec + " seconds.", price: cfg.priceFreeze },
    { id: "bucket", name: "FILL BUCKET", desc: "Once per planet, tap an area to flood it with whatever terrain your brush is holding.", price: cfg.priceBucket },
    { id: "cushion", name: "GRADE CUSHION", desc: "Your worst planet in each solar system gets reviewed one grade higher than it deserves.", price: cfg.priceCushion },
    { id: "loyalty", name: "LOYALTY CARD", desc: "Every " + cfg.loyaltyEvery + "th planet you ship in a solar system pays double.", price: cfg.priceLoyalty },
    { id: "intern", name: "INTERN", desc: "Every planet arrives with about " + cfg.internPct + "% already painted in a terrain the customer wants.", price: cfg.priceIntern },
    { id: "sous", name: "SOUS-CHEF", desc: "Your well starts every solar system already holding a tier-2 terrain you know how to make.", price: cfg.priceSous },
    { id: "tip", name: "SPEED TIP", desc: "Customers tip " + cfg.tipCredits + " credits when you ship a planet in under " + cfg.tipSec + " seconds and it gets a B or better.", price: cfg.priceTip },
    { id: "rainbow", name: "RAINBOW PAINT", desc: "You can use it once this run. For " + cfg.rainbowSec + " seconds your brush paints rainbow, which counts as whichever terrain the order is shortest on.", price: cfg.priceRainbow }
  ];
}
function itemEligible(run, id, cfg, meta) {
  if (id in STACKS) return (run.items[id] || 0) < STACKS[id];
  if (id.indexOf("union") === 0) { var t = +id.slice(5); return basesOf(run.owned).indexOf(t) >= 0 && !(run.items.unions || {})[t]; } // only for terrains you have, once each
  if (id === "brush") return run.items.brush < cfg.maxBrushStacks;
  if (id === "rainbow") return !run.items.rainbow; // one per run
  if ((id === "sous" || id === "boost") && !hasWell(run.owned)) return false; // well items wait until there is a well
  if (id === "time") return run.items.time < cfg.maxTimeStacks;
  return id in run.items && !run.items[id];
}
function storeVisit(run) { // v2.1: Savings Account interest, paid once per store visit (once per level)
  if (!run.items.savings || run.savingsPaid === run.level) return 0;
  var i = Math.floor(run.wallet * 0.1 * run.items.savings); run.wallet += i; run.savingsPaid = run.level; return i;
}
function storeSlotCount(meta, cfg) { return meta.hq.slots5 && meta.hq.slots4 ? 5 : meta.hq.slots4 ? 4 : Math.max(1, cfg.storeSlots | 0); }
function storeOffers(run, meta, cfg, rng, exclude) { // exclude: current offers; used only while other eligible items can fill the shelf
  var pool = storeItems(cfg, run).filter(function (it) { return itemEligible(run, it.id, cfg, meta); }).map(function (it) { return it.id; });
  var fresh = exclude ? pool.filter(function (id) { return exclude.indexOf(id) < 0; }) : pool, n = storeSlotCount(meta, cfg);
  function fill(out, from) { // v2.1: at most one Handshake Agreement on the shelf at a time
    from.forEach(function (id) { if (out.length >= n || out.indexOf(id) >= 0) return; if (id.indexOf("union") === 0 && out.some(function (o) { return o.indexOf("union") === 0; })) return; out.push(id); });
    return out;
  }
  var out = fill([], shuffle(fresh, rng));
  if (out.length < n) out = fill(out, shuffle(pool, rng));
  return out;
}
function rerollCost(count, cfg, run) { return Math.max(1, cfg.rerollBase + cfg.rerollStep * count - (run && run.perks && run.perks.bulk ? cfg.bulkRerollOff : 0)); } // count = paid rerolls already done this visit
function canReroll(run, offers, count, cfg, meta) { // needs credits and at least one eligible item not already on the shelf
  var pool = storeItems(cfg, run).filter(function (it) { return itemEligible(run, it.id, cfg, meta) && offers.indexOf(it.id) < 0; });
  return pool.length > 0 && run.wallet >= rerollCost(count, cfg, run);
}
function buyReroll(run, offers, count, cfg, meta, rng) { // returns the new offers, or null if not allowed
  if (!canReroll(run, offers, count, cfg, meta)) return null;
  run.wallet -= rerollCost(count, cfg, run);
  return storeOffers(run, meta, cfg, rng, offers);
}
function buyItem(run, id, cfg, meta) {
  var it = storeItems(cfg, run).filter(function (x) { return x.id === id; })[0];
  if (!it || !itemEligible(run, id, cfg, meta) || run.wallet < it.price) return false;
  run.wallet -= it.price;
  if (id in STACKS) run.items[id] = (run.items[id] || 0) + 1;
  else if (it.union) { if (!run.items.unions) run.items.unions = {}; run.items.unions[it.union] = true; }
  else if (id === "brush" || id === "time") run.items[id]++; else if (id === "shield" || id === "rainbow") run.items[id] = 1; else run.items[id] = true;
  return true;
}

/* ----- HQ (Stock, permanent). kind "rd" changes how you play; kind "gift" is looks only. Each one adds something to the station. ----- */
function hqItems(cfg) {
  return [
    { id: "slots4", kind: "rd", name: "4 STORE SLOTS", desc: "Beezo puts out four items instead of three.", price: cfg.hqSlots, bld: "MARKET STALL" },
    { id: "reroll", kind: "rd", name: "FREE STORE REROLL", desc: "Your first reroll at every Bazaar visit is on the house.", price: cfg.hqReroll, bld: "BIG DICE" },
    { id: "headStart", kind: "rd", name: "HEAD START", desc: "You get 10 extra seconds in every solar system.", price: cfg.hqHeadStart, bld: "CLOCK TOWER" },
    { id: "bigBrush", kind: "rd", name: "BIGGER STARTING BRUSH", desc: "Your brush starts 15% bigger.", price: cfg.hqBigBrush, bld: "BRUSH STATUE" },
    { id: "slots5", kind: "rd", name: "5 STORE SLOTS", desc: "Beezo puts out five items. You need the 4-slot upgrade first.", price: cfg.hqSlots5, req: "slots4", bld: "SECOND STALL" },
    { id: "signing", kind: "rd", name: "SIGNING BONUS", desc: "Every run starts with " + cfg.signingMC + " MC already in your wallet.", price: cfg.hqSigning, bld: "THE VAULT" },
    { id: "cshield", kind: "rd", name: "COMPANY SHIELD", desc: "You get a free Star Shield at the start of every run.", price: cfg.hqCShield, bld: "SHIELD DOME" },
    { id: "bulk", kind: "rd", name: "BULK REROLLS", desc: "Paid rerolls at the Bazaar cost " + cfg.bulkRerollOff + " MC less.", price: cfg.hqBulk, bld: "LITTLE DICE" },
    { id: "bossBonus", kind: "rd", name: "BOSS BONUS", desc: "Every Anomalous Quadrant you clear pays " + cfg.bossBonusStars + " extra stars.", price: cfg.hqBossBonus, bld: "TROPHY" },
    { id: "staffIntern", kind: "rd", name: "STAFF INTERN", desc: "The Intern joins every run from the start.", price: cfg.hqStaffIntern, bld: "INTERN DORM" },
    { id: "plat", kind: "gift", name: "PLATFORM PAINT JOB", desc: "Pick a new colour for the station's deck.", price: cfg.hqPlat, swatch: "plat" },
    { id: "metal", kind: "gift", name: "METAL PAINT JOB", desc: "Paint every building something other than grey.", price: cfg.hqMetal, swatch: "metal" },
    { id: "outline", kind: "gift", name: "PLANET OUTLINES", desc: "Change the edge of your planets - cream, gold, dotted or inked.", price: cfg.hqOutline, swatch: "outline" },
    { id: "backdrop", kind: "gift", name: "SPACE BACKDROPS", desc: "You get four new shades of deep space to paint in front of.", price: cfg.hqBackdrop, swatch: "backdrop" },
    { id: "wardrobe", kind: "gift", name: "BEEZO'S WARDROBE", desc: "Four new outfits for the guy behind the counter.", price: cfg.hqWardrobe, swatch: "wardrobe" },
    { id: "suns", kind: "gift", name: "SUN STYLES", desc: "Your review screen gets suns with rings, spots and a pulse.", price: cfg.hqSuns },
    { id: "hats", kind: "gift", name: "ALIEN HATS", desc: "Your customers start turning up in hats.", price: cfg.hqHats },
    { id: "eotm", kind: "gift", name: "EMPLOYEE OF THE MONTH", desc: "A billboard dock gets bolted to the side of the station.", price: cfg.hqEotm, bld: "EMPLOYEE OF THE MONTH" },
    { id: "parking", kind: "gift", name: "SAUCER PARKING", desc: "Visiting saucers finally get somewhere to park.", price: cfg.hqParking, bld: "SAUCER PARKING" },
    { id: "bigSign", kind: "gift", name: "BIGGER LOGO SIGN", desc: "You get a bigger sign. It's still a bit wonky.", price: cfg.hqBigSign, bld: "BIG SIGN" }
  ];
}
function buyHQ(meta, id, cfg) {
  var it = hqItems(cfg).filter(function (x) { return x.id === id; })[0];
  if (!it || meta.hq[id] || meta.stock < it.price || (it.req && !meta.hq[it.req])) return false;
  meta.stock -= it.price; meta.hq[id] = true; return true;
}

/* ================= CONFIG persistence (safe without a browser) ================= */
function clone(o) { return JSON.parse(JSON.stringify(o)); }
function sameShape(a, b) {
  if (Array.isArray(a)) return Array.isArray(b) && a.length === b.length && a.every(function (x, i) { return sameShape(x, b[i]); });
  return typeof a === typeof b && (typeof b !== "number" || isFinite(b));
}
function loadJSON(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }
var SAVE_LOCK = false; // while a seed replay is active, the player's own settings and HQ/high scores are never overwritten
function saveJSON(k, v) { if (SAVE_LOCK && (k === CFG_KEY || k === "tpbq_meta")) return; try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } }
var MUSIC_STYLES = ["chip", "wave", "funk"];
var CFG_KEY = "tpbq_cfg_main3";
var CONFIG = clone(CONFIG_DEFAULTS);
function loadSavedConfig(target) { // fill target (a CONFIG-shaped object) from defaults + the player's saved settings
  Object.keys(CONFIG_DEFAULTS).forEach(function (k) { target[k] = clone(CONFIG_DEFAULTS[k]); });
  var s = loadJSON(CFG_KEY), old = false;
  if (!s) { s = loadJSON("tpbq_cfg_main2"); old = true; } // v1.2 settings: keep them, except the numbers whose defaults changed in v1.3
  var changed = ["roundSeconds", "rushSeconds", "quotasG1", "quotasG2", "quotasG3", "quotasG4"];
  var changed21 = ["maxLevel", "galaxyTerrains"]; // v2.1 changed these defaults (11 company levels, 3/3/4/5 terrains); settings saved by v2.0 would otherwise keep the old ones
  var stale = !!s && s.cfgVer !== CONFIG_DEFAULTS.cfgVer;
  if (s && typeof s === "object") Object.keys(CONFIG_DEFAULTS).forEach(function (k) {
    if (old && changed.indexOf(k) >= 0) return;
    if (stale && changed21.indexOf(k) >= 0) return;
    if (k in s && sameShape(CONFIG_DEFAULTS[k], s[k])) target[k] = s[k];
  });
}
loadSavedConfig(CONFIG);
/* ----- run seed codes (v1.8). A code is a paste-able snapshot of a story run at the store or the run map: the whole run,
   the shelf, the seed of the next level, plus the gameplay tweak settings and HQ unlocks of the person who made it. ----- */
var SEED_PREFIX = "TPBQ1";
var SEED_CFG_SKIP = ["cfgVer", "solarLightSteps", "paletteLayout", "musicStyle", "musicVolume", "sfxVolume", "haptics", "hapticPaintMs", "canvasDiameterPct"]; // personal, not gameplay
function seedKeyOk(k) { return SEED_CFG_SKIP.indexOf(k) < 0 && k.indexOf("arcade") !== 0; }
function seedCfgDiff(cfg) { var d = {}; Object.keys(CONFIG_DEFAULTS).forEach(function (k) { if (seedKeyOk(k) && JSON.stringify(cfg[k]) !== JSON.stringify(CONFIG_DEFAULTS[k])) d[k] = cfg[k]; }); return d; }
function seedApplyCfg(cfg, diff) { // gameplay keys become defaults + diff; the loader's own art/music/haptic choices stay
  Object.keys(CONFIG_DEFAULTS).forEach(function (k) { if (!seedKeyOk(k)) return; cfg[k] = (diff && k in diff && sameShape(CONFIG_DEFAULTS[k], diff[k])) ? diff[k] : clone(CONFIG_DEFAULTS[k]); });
}
function seedHq(hq) { var d = newMeta().hq; if (hq && typeof hq === "object") Object.keys(hq).forEach(function (k) { if (typeof hq[k] === "boolean" || typeof hq[k] === "number") d[k] = hq[k]; }); return d; } // HQ starts empty and fills as unlocks are bought
var B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
function b64enc(str) { // str must be ASCII
  var o = "", i, a, b, c;
  for (i = 0; i < str.length; i += 3) {
    a = str.charCodeAt(i); b = i + 1 < str.length ? str.charCodeAt(i + 1) : 0; c = i + 2 < str.length ? str.charCodeAt(i + 2) : 0;
    o += B64[a >> 2] + B64[((a & 3) << 4) | (b >> 4)] + (i + 1 < str.length ? B64[((b & 15) << 2) | (c >> 6)] : "") + (i + 2 < str.length ? B64[c & 63] : "");
  }
  return o;
}
function b64dec(s) {
  var o = "", i, v = [], ch;
  for (i = 0; i < s.length; i++) { ch = B64.indexOf(s[i]); if (ch < 0) return null; v.push(ch); }
  for (i = 0; i < v.length; i += 4) {
    o += String.fromCharCode((v[i] << 2) | (v[i + 1] >> 4));
    if (i + 2 < v.length) o += String.fromCharCode(((v[i + 1] & 15) << 4) | (v[i + 2] >> 2));
    if (i + 3 < v.length) o += String.fromCharCode(((v[i + 2] & 3) << 6) | v[i + 3]);
  }
  return o;
}
function seedHash(s) { var h = 2166136261, i; for (i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return ("00000000" + h.toString(16)).slice(-8); }
function seedPack(run, store, cfg, hq, where, build) {
  var r = JSON.parse(JSON.stringify(run)); delete r.replay; delete r.cfgOv; delete r.hqOv;
  var json = JSON.stringify({ b: build, w: where, run: r, st: store || null, cfg: seedCfgDiff(cfg), hq: hq }).replace(/[\u0080-\uffff]/g, function (c) { return "\\u" + ("0000" + c.charCodeAt(0).toString(16)).slice(-4); });
  var body = b64enc(json);
  return SEED_PREFIX + "." + body + "." + seedHash(body);
}
function seedUnpack(text) { // -> { ok, data } or { ok:false, err }
  var t = String(text || "").replace(/[\s\u200b-\u200f\u2028\u2029\ufeff]/g, ""), at = t.indexOf(SEED_PREFIX + "."), m;
  if (at < 0) return { ok: false, err: "That doesn't look like a run seed. It should start with " + SEED_PREFIX + "." };
  m = /^TPBQ1\.([A-Za-z0-9_-]+)\.([0-9a-f]{8})/.exec(t.slice(at));
  if (!m) return { ok: false, err: "The seed looks cut off. Copy the whole thing, including the last few characters." };
  if (seedHash(m[1]) !== m[2]) return { ok: false, err: "The seed doesn't check out. Part of it is missing or changed." };
  var json = b64dec(m[1]), d;
  try { d = JSON.parse(json); } catch (e) { return { ok: false, err: "The seed couldn't be read." }; }
  if (!d || typeof d !== "object" || !d.run || typeof d.run !== "object") return { ok: false, err: "The seed has no run in it." };
  return { ok: true, data: d };
}
function sanitizeConfig() {
  CONFIG.GRID = Math.max(8, Math.min(200, CONFIG.GRID | 0));
  if (MUSIC_STYLES.indexOf(CONFIG.musicStyle) < 0) CONFIG.musicStyle = "chip";
  if (["a", "b", "c"].indexOf(CONFIG.paletteLayout) < 0) CONFIG.paletteLayout = "b";
  if ([0, 3, 4, 5].indexOf(CONFIG.arcadeCount) < 0) CONFIG.arcadeCount = 3;
  CONFIG.brushRadiusPct = Math.max(1, Math.min(200, CONFIG.brushRadiusPct));
  CONFIG.roundSeconds = Math.max(1, CONFIG.roundSeconds);
  CONFIG.rushSeconds = Math.max(1, CONFIG.rushSeconds);
  CONFIG.canvasDiameterPct = Math.max(20, Math.min(100, CONFIG.canvasDiameterPct));
  CONFIG.stockPerPoints = Math.max(1, CONFIG.stockPerPoints);
  CONFIG.autoFinishPct = Math.max(1, Math.min(100, CONFIG.autoFinishPct));
  CONFIG.hapticPaintMs = Math.max(20, CONFIG.hapticPaintMs);
  CONFIG.dialMinPct = Math.max(1, CONFIG.dialMinPct); CONFIG.dialMaxPct = Math.max(CONFIG.dialMinPct, CONFIG.dialMaxPct); CONFIG.dialStepPct = Math.max(0.5, CONFIG.dialStepPct);
  CONFIG.undoCount = Math.max(0, CONFIG.undoCount | 0);
  CONFIG.idleHintSec = Math.max(0, CONFIG.idleHintSec); CONFIG.idleHintMinPct = Math.max(0, Math.min(99, CONFIG.idleHintMinPct));
  CONFIG.levelBase = Math.max(1, CONFIG.levelBase); CONFIG.levelStep = Math.max(0, CONFIG.levelStep); CONFIG.maxLevel = Math.max(1, Math.min(UNLOCKS.length + 1, CONFIG.maxLevel | 0));
  CONFIG.moonBrushPct = Math.max(5, CONFIG.moonBrushPct); CONFIG.pulseSec = Math.max(0.2, CONFIG.pulseSec);
  CONFIG.moonSizeRange = [Math.max(5, Math.min(CONFIG.moonSizeRange[0], CONFIG.moonSizeRange[1])), Math.min(80, Math.max(CONFIG.moonSizeRange[0], CONFIG.moonSizeRange[1]))];
  ["sizeVarRange"].forEach(function (k) {
    var a = Math.max(20, Math.min(100, CONFIG[k][0])), b = Math.max(20, Math.min(100, CONFIG[k][1])); CONFIG[k] = [Math.min(a, b), Math.max(a, b)];
  });
}
sanitizeConfig();
