/* ХРУСТИМ! Module 8: 11-Layer 3D Chili Canyon Grounded Physics Engine
   Layers (strict back-to-front 3D depth order — Wooden Floor explicitly separated from Veranda Frame!):
   1. Sky (radiant warm golden-orange sunset + crescent moon + twinkling stars)
   2. Canyon (red-rock mesas + 5-min/2-min desert windstorm & canyon-floor rolling tumbleweeds)
   3. Veranda Frame (roof, rafters, posts, back & side railings ONLY — transparent below floor seam!)
   4. Wooden Plank Floor (SEPARATE floor plane + warm sunset/firelight wash + grounded contact shadows!)
   5. String Light Bulbs (single catenary + wind-driven pendulum swing synced 1:1 with HDR overlay!)
   6. Stone Fireplace + Real Buoyant-Turbulence Fire Physics (wind & coyote-wake coupled + kettle-grate embers + thermal hazard zone!)
   7. Cast-Iron Kettle + Separate Sliding Lid (boils ONLY with lid closed every 4 min; open lid vents calm steam only!)
   8. Oak Wooden Barrel (heavy base-chime rim-pivot rocking physics strictly planted on Floor)
   9. Coiled Rope Lasso (persistent flat-sliding hemp coil on Floor — pushable only, ignites & burns to ash near fireplace -> respawns!)
  10. Chili Hot-Sauce Glass Bottle (2% fall -> stays on Floor, round cylindrical rolling by player/coyote; darkens & pops near fireplace -> respawns!)
  11. Cute Desert Coyote Pup (always grounded on Floor: sleeps idle; on tap sprints across planks shoving lasso, rolling bottle & bumping barrel!)
*/
'use strict';

const Canyon3D = (() => {
  const cCanvas = document.getElementById('canyon-3d-canvas');
  const cCtx = cCanvas ? cCanvas.getContext('2d', { alpha: false }) : null;

  let shellW = 440, shellH = 900, cDpr = 1;
  let visible = false;
  let sizeCheckAcc = 0;

  // Reusable gradient cache & GPU-fast dark tint scratch buffer (ZERO per-frame createLinearGradient or cCtx.filter readbacks!)
  const gradCache = { w: 0, h: 0, floorBackY: 0, nSky: null, dWarm: null, dustHazeDay: null, dustHazeNight: null, railAO: null };
  const tintBuf = document.createElement('canvas');
  tintBuf.width = 128;
  tintBuf.height = 128;
  const tintCtx = tintBuf.getContext('2d');

  // Pre-allocated HDR light return buffer (ZERO per-frame .map() GC churn!)
  const hdrBulbsOut = Array.from({ length: 6 }, () => ({ x: 0, y: 0 }));
  const hdrLightsOut = { bulbs: hdrBulbsOut, fireX: 0, fireY: 0, fireFlicker: 0.9, moonX: 0, moonY: 0 };

  function drawDarkTintedSpr(spr, x, y, w, h, darkAlpha) {
    if (!spr || !cCtx) return;
    if (spr.tagName === 'IMG' && (!spr.complete || !spr.naturalWidth)) return;
    if (darkAlpha <= 0.03 || !tintCtx) {
      cCtx.drawImage(spr, x, y, w, h);
      return;
    }
    const tw = Math.max(24, Math.min(128, Math.ceil(w * 1.5)));
    const th = Math.max(24, Math.min(128, Math.ceil(h * 1.5)));
    tintCtx.clearRect(0, 0, tw, th);
    tintCtx.globalCompositeOperation = 'source-over';
    tintCtx.drawImage(spr, 0, 0, tw, th);
    tintCtx.globalCompositeOperation = 'source-atop';
    tintCtx.fillStyle = `rgba(18, 6, 2, ${Math.min(0.84, darkAlpha).toFixed(2)})`;
    tintCtx.fillRect(0, 0, tw, th);
    tintCtx.globalCompositeOperation = 'source-over';
    cCtx.drawImage(tintBuf, 0, 0, tw, th, x, y, w, h);
  }

  function ensureGrads(W, H, floorBackY) {
    if (!cCtx) return;
    if (gradCache.w === W && gradCache.h === H && Math.abs(gradCache.floorBackY - floorBackY) < 1) return;
    gradCache.w = W;
    gradCache.h = H;
    gradCache.floorBackY = floorBackY;

    const nSky = cCtx.createLinearGradient(0, 0, 0, H * 0.62);
    nSky.addColorStop(0.0, 'rgba(10, 16, 40, 0.72)');
    nSky.addColorStop(0.50, 'rgba(26, 22, 48, 0.52)');
    nSky.addColorStop(0.84, 'rgba(116, 46, 20, 0.24)');
    nSky.addColorStop(1.0, 'rgba(180, 74, 24, 0.12)');
    gradCache.nSky = nSky;

    const dWarm = cCtx.createLinearGradient(0, H * 0.18, 0, H * 0.62);
    dWarm.addColorStop(0.0, 'rgba(255, 134, 42, 0.14)');
    dWarm.addColorStop(0.55, 'rgba(255, 162, 52, 0.34)');
    dWarm.addColorStop(1.0, 'rgba(255, 118, 32, 0.22)');
    gradCache.dWarm = dWarm;

    const dDay = cCtx.createLinearGradient(0, H * 0.28, 0, H * 0.58);
    dDay.addColorStop(0, 'rgba(248, 152, 68, 0)');
    dDay.addColorStop(0.55, 'rgba(248, 152, 68, 0.24)');
    dDay.addColorStop(1, 'rgba(218, 112, 42, 0)');
    gradCache.dustHazeDay = dDay;

    const dNight = cCtx.createLinearGradient(0, H * 0.28, 0, H * 0.58);
    dNight.addColorStop(0, 'rgba(248, 152, 68, 0)');
    dNight.addColorStop(0.55, 'rgba(248, 152, 68, 0.16)');
    dNight.addColorStop(1, 'rgba(218, 112, 42, 0)');
    gradCache.dustHazeNight = dNight;

    const railAO = cCtx.createLinearGradient(0, floorBackY - 2, 0, floorBackY + 26);
    railAO.addColorStop(0, 'rgba(10, 4, 2, 0.58)');
    railAO.addColorStop(0.45, 'rgba(16, 6, 3, 0.22)');
    railAO.addColorStop(1, 'rgba(16, 6, 3, 0)');
    gradCache.railAO = railAO;
  }

  // Subtle 3D camera parallax spring
  const cam = { x: 0, y: 0, tx: 0, ty: 0 };

  // Pre-baked immutable GPU sprites -> 0 shadowBlur per frame, silky 120 FPS!
  const baked = {
    tumbleweed: null,
    warmGlow: null,
    sunsetSun: null,
    fireCore: null,
    fireFlame: null,
    fireEmber: null,
    smokeWisp: null,
    steamPuff: null,
    dustPuff: null,
    contactAO: null,
    softShadow: null
  };

  function makeRadial(size, stops) {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d');
    const r = size * 0.5;
    const gr = g.createRadialGradient(r, r, 0, r, r, r);
    for (let i = 0; i < stops.length; i++) gr.addColorStop(stops[i][0], stops[i][1]);
    g.fillStyle = gr;
    g.fillRect(0, 0, size, size);
    const img = new Image();
    img.src = c.toDataURL('image/png');
    return img;
  }

  function bakeTumbleweedSprite() {
    const S = 96;
    const c = document.createElement('canvas');
    c.width = c.height = S;
    const g = c.getContext('2d');
    const cx = S * 0.5, cy = S * 0.5, R = S * 0.42;
    const coreG = g.createRadialGradient(cx, cy, 4, cx, cy, R);
    coreG.addColorStop(0, 'rgba(62, 38, 18, 0.72)');
    coreG.addColorStop(0.55, 'rgba(92, 58, 28, 0.36)');
    coreG.addColorStop(1, 'rgba(92, 58, 28, 0)');
    g.fillStyle = coreG;
    g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.fill();

    g.lineCap = 'round';
    for (let i = 0; i < 42; i++) {
      const s1 = Math.sin(i * 12.9898 + 1.1) * 43758.5453;
      const r1 = s1 - Math.floor(s1);
      const s2 = Math.sin(i * 78.233 + 3.7) * 24634.6345;
      const r2 = s2 - Math.floor(s2);
      const s3 = Math.sin(i * 39.425 + 6.3) * 19384.2345;
      const r3 = s3 - Math.floor(s3);
      const a0 = r1 * Math.PI * 2;
      const rad0 = R * (0.18 + r2 * 0.78);
      const a1 = a0 + (r3 - 0.5) * 2.2;
      const rad1 = R * (0.28 + ((r1 + r3) % 1) * 0.68);
      const x0 = cx + Math.cos(a0) * rad0, y0 = cy + Math.sin(a0) * rad0;
      const x1 = cx + Math.cos(a1) * rad1, y1 = cy + Math.sin(a1) * rad1;
      const mx = (x0 + x1) * 0.5 + (r2 - 0.5) * 22;
      const my = (y0 + y1) * 0.5 + (r3 - 0.5) * 22;
      g.strokeStyle = i % 3 === 0 ? '#d8a462' : (i % 3 === 1 ? '#9e6632' : '#643a18');
      g.lineWidth = 1.1 + r3 * 1.4;
      g.beginPath();
      g.moveTo(x0, y0);
      g.quadraticCurveTo(mx, my, x1, y1);
      g.stroke();
    }
    const img = new Image();
    img.src = c.toDataURL('image/png');
    return img;
  }

  function ensureBaked() {
    if (baked.tumbleweed) return;
    baked.tumbleweed = bakeTumbleweedSprite();
    baked.warmGlow   = makeRadial(64, [[0, 'rgba(255, 226, 138, 0.96)'], [0.32, 'rgba(255, 162, 52, 0.48)'], [0.70, 'rgba(242, 102, 22, 0.14)'], [1, 'rgba(220, 82, 16, 0)']]);
    baked.sunsetSun  = makeRadial(96, [[0, 'rgba(255, 252, 212, 0.95)'], [0.24, 'rgba(255, 212, 98, 0.68)'], [0.54, 'rgba(255, 134, 34, 0.32)'], [0.82, 'rgba(232, 76, 18, 0.10)'], [1, 'rgba(210, 56, 12, 0)']]);
    baked.fireCore   = makeRadial(64, [[0, 'rgba(255, 255, 224, 0.98)'], [0.35, 'rgba(255, 224, 110, 0.80)'], [0.72, 'rgba(255, 140, 26, 0.28)'], [1, 'rgba(255, 92, 10, 0)']]);
    baked.fireFlame  = makeRadial(64, [[0, 'rgba(255, 214, 92, 0.92)'], [0.36, 'rgba(255, 120, 20, 0.72)'], [0.70, 'rgba(216, 44, 10, 0.30)'], [1, 'rgba(140, 18, 4, 0)']]);
    baked.fireEmber  = makeRadial(64, [[0, 'rgba(255, 118, 22, 0.90)'], [0.42, 'rgba(205, 36, 8, 0.56)'], [0.78, 'rgba(110, 14, 4, 0.18)'], [1, 'rgba(60, 8, 2, 0)']]);
    baked.smokeWisp  = makeRadial(64, [[0, 'rgba(48, 38, 34, 0.46)'], [0.50, 'rgba(38, 30, 28, 0.20)'], [1, 'rgba(26, 20, 18, 0)']]);
    baked.steamPuff  = makeRadial(64, [[0, 'rgba(255, 248, 238, 0.68)'], [0.46, 'rgba(232, 224, 218, 0.30)'], [0.80, 'rgba(210, 202, 198, 0.08)'], [1, 'rgba(200, 194, 190, 0)']]);
    baked.dustPuff   = makeRadial(64, [[0, 'rgba(236, 162, 96, 0.54)'], [0.52, 'rgba(196, 112, 56, 0.24)'], [1, 'rgba(156, 82, 42, 0)']]);
    baked.contactAO  = makeRadial(64, [[0, 'rgba(10, 4, 2, 0.92)'], [0.46, 'rgba(12, 5, 2, 0.72)'], [0.76, 'rgba(14, 6, 3, 0.30)'], [1, 'rgba(14, 6, 3, 0)']]);
    baked.softShadow = makeRadial(64, [[0, 'rgba(14, 6, 3, 0.62)'], [0.50, 'rgba(16, 7, 3, 0.30)'], [1, 'rgba(16, 7, 3, 0)']]);
  }

  function drawSpr(spr, x, y, w, h) {
    if (!spr || !cCtx) return;
    if (spr.tagName === 'IMG' && (!spr.complete || !spr.naturalWidth)) return;
    cCtx.drawImage(spr, x, y, w, h);
  }

  // ==================== FULL 11-LAYER GROUNDED PHYSICS STATE ====================
  const KETTLE_BOIL_INTERVAL_SEC = 240; // Boils automatically every 4 minutes (ONLY when lid is CLOSED!)
  const KETTLE_BOIL_DURATION_SEC = 38;
  const WIND_INTERVAL_SEC = 300;        // Wind + tumbleweeds every 5 minutes!
  const WIND_DURATION_SEC = 120;        // Lasts 2 minutes!

  const canyon = {
    clockSec: 120,
    lastNowSec: 0,
    // Player direct finger drag/push/roll controller for fallen floor items!
    drag: {
      target: null, // null | 'lasso' | 'bottle'
      lastX: 0,
      lastY: 0,
      vx: 0,
      vy: 0,
      movedDist: 0,
      lastTimeMs: 0
    },
    // Layer 2: Desert Wind & Canyon-Floor Tumbleweeds
    wind: {
      active: false,
      forcedRemSec: 0,
      remSec: 0,
      strength: 0,
      dir: 1,
      tumbleweeds: [],
      streaks: [],
      twTimer: 0.4,
      streakTimer: 0.08
    },
    // Layer 5: String Lights (6 warm Edison bulbs on catenary wire swinging with wind!)
    bulbs: [
      { t: 0.08, ang: 0, vel: 0, phase: 0.2, screenX: 0, screenY: 0 },
      { t: 0.25, ang: 0, vel: 0, phase: 1.4, screenX: 0, screenY: 0 },
      { t: 0.42, ang: 0, vel: 0, phase: 2.6, screenX: 0, screenY: 0 },
      { t: 0.59, ang: 0, vel: 0, phase: 3.8, screenX: 0, screenY: 0 },
      { t: 0.76, ang: 0, vel: 0, phase: 4.9, screenX: 0, screenY: 0 },
      { t: 0.92, ang: 0, vel: 0, phase: 5.9, screenX: 0, screenY: 0 }
    ],
    // Layer 6: Real Buoyant-Turbulence Fireplace Fire Solver + Kettle Grate Embers
    fire: {
      parcels: [],
      grateLicks: [],
      sparks: [],
      parcelAcc: 0,
      grateAcc: 0,
      sparkAcc: 0,
      draftX: 0,
      draftTurb: 0,
      intensity: 0.92,
      seeded: false
    },
    // Layer 7: Cast-Iron Kettle + Sliding Lid (boils ONLY with lid closed; open lid vents calm steam only!)
    kettle: {
      lidOpen: false,
      lidOpenAmt: 0,
      boiling: false,
      boilRemSec: 0,
      nextBoilInSec: KETTLE_BOIL_INTERVAL_SEC,
      rattlePhase: 0,
      steamAcc: 0,
      steams: []
    },
    // Layer 8: Oak Wooden Barrel (Heavy Base-Chime Rim-Pivot Rocking Physics!)
    barrel: {
      rockAngle: 0,
      rockVel: 0,
      bumpCount: 0
    },
    // Layer 9: Coiled Hemp Rope Lasso (STAYS on floor flat — pushable/slidable ONLY; catches fire & burns to ash near fireplace -> respawns!)
    lasso: {
      state: 'leaning', // 'leaning' | 'falling' | 'flat' | 'burning'
      x: 0,
      deckY: 0,
      h: 0,
      vx: 0,
      vyDeck: 0,
      vh: 0,
      tipAngle: 0,      // 0 = upright leaning against barrel, PI/2 = flat on wooden planks!
      tipVel: 0,
      spinAngle: 0,
      spinVel: 0,
      heat: 0,          // 0..1 heat buildup when near fireplace -> ignites at 1!
      burnProgress: 0,  // 0..1 burning destruction progress -> respawns new lasso at 1!
      burnFlames: [],
      burnCount: 0,
      respawnPop: 1,
      knockCount: 0,
      initDone: false
    },
    // Layer 10: Chili Sauce Glass Bottle (STAYS on floor round — rolls smoothly by player/coyote; darkens & pops near fireplace -> respawns!)
    bottle: {
      state: 'standing', // 'standing' | 'falling' | 'fallen' | 'popped'
      moving: false,
      rockPhase: 0,
      rockAmp: 0,
      tapCount: 0,
      x: 0,
      deckY: 0,
      h: 0,
      vx: 0,
      vyDeck: 0,
      vh: 0,
      rot: 0,
      rotVel: 0,
      rollSpin: 0,      // cylindrical roll spin around bottle axis!
      scorch: 0,        // 0..1 darkening/overheating near fireplace -> pops at 1!
      popTimer: 0,      // brief shatter pause before fresh bottle respawns on barrel lid
      popCount: 0,
      respawnPop: 1,
      fallCount: 0,
      coyoteKickCount: 0,
      splashes: [],
      shards: []        // flying glass & soot shards on thermal pop!
    },
    // Layer 11: Always-Present Cute Desert Coyote Pup (Strictly Grounded on Wooden Floor Planks!)
    coyote: {
      mode: 'sleep',
      nx: 0.128,
      deckFrac: 0.78,
      facing: 1,
      runTimer: 0,
      sitTimer: 0,
      runPhase: 0,
      wayIdx: 0,
      vxPx: 0,
      vyPx: 0,
      lassoCd: 0,
      bottleCd: 0,
      hitBarrelThisRun: false,
      barrelPause: 0,
      zzzAcc: 0,
      zzzs: [],
      hearts: [],
      dusts: [],
      tapCount: 0
    }
  };

  // ==================== EXACT FLOOR-ANCHORED 3D GEOMETRY ====================
  function getLayout() {
    const W = shellW || 440;
    const H = shellH || 900;
    const VERANDA_SEAM_NORM = 0.676;
    const floorBackY = H * 0.660;
    const levelsTop = (typeof stageH === 'number' && stageH > 120 && bgMapCache.stageDy >= 0)
      ? Math.min(H * 0.768, bgMapCache.stageDy + stageH)
      : H * 0.752;
    const floorFrontY = Math.max(floorBackY + H * 0.072, Math.min(H * 0.754, levelsTop - 6));
    const floorSpan = Math.max(46, floorFrontY - floorBackY);
    const floorY = (frac) => floorBackY + floorSpan * frac;
    const verandaShiftY = floorBackY - H * VERANDA_SEAM_NORM;

    // Layer 6: Stone Fireplace — heavy stone masonry base planted firmly ON right wooden planks
    const fpW = W * 0.358;
    const fpH = fpW * (296 / 300);
    const fpX = W * 0.646;
    const fpFootY = floorY(0.96);
    const fpY = fpFootY - fpH;

    // Layer 7: Cast-Iron Kettle — seated squarely ON the stone stove top grate over live glowing coals
    const ktW = W * 0.168;
    const ktH = ktW * (196 / 190);
    const ktX = fpX + fpW * 0.22;
    const ktFootY = fpY + fpH * 0.445;
    const ktY = ktFootY - ktH;

    // Layer 8: Oak Barrel — heavy wooden barrel planted firmly ON left planks past railing posts
    const brW = W * 0.236;
    const brH = brW * (252 / 230);
    const brX = W * 0.084;
    const brFootY = floorY(0.56);
    const brY = brFootY - brH;

    // Layer 10: Chili Sauce Bottle — seated squarely ON flat oak barrel top lid
    const btW = W * 0.056;
    const btH = btW * (224 / 100);
    const btX = brX + brW * 0.50;
    const btFootY = brY + brH * 0.125;

    // Layer 9: Coiled Rope Lasso — resting firmly ON floor planks leaning against barrel
    const lsW = W * 0.134;
    const lsH = lsW * (198 / 170);
    const lsX = brX + brW * 0.90;
    const lsFootY = floorY(0.66);

    const deckLeftX = W * 0.085;
    const deckRightX = W * 0.915;

    return {
      W, H,
      floorBackY, floorFrontY, floorSpan, floorY, verandaShiftY,
      deckLeftX, deckRightX,
      obstacles: {
        barrel:    { cx: brX + brW * 0.50, cy: brFootY - 8, rx: brW * 0.48, ry: 22 },
        // Keep collision face slightly inset so fallen props can roll/slide right up to the glowing firebox heat zone!
        fireplace: { left: fpX + fpW * 0.14, right: fpX + fpW * 0.98, backY: fpFootY - 40, frontY: fpFootY + 10 }
      },
      fireplace: {
        x: fpX, y: fpY, w: fpW, h: fpH, footY: fpFootY,
        fireCx: fpX + fpW * 0.395,
        fireBaseY: fpY + fpH * 0.855,
        fireArchW: fpW * 0.34,
        fireArchH: fpH * 0.30,
        // Thermal danger zone right in front/beside the open glowing stone hearth!
        heatCx: fpX + fpW * 0.24,
        heatCy: fpFootY - 12,
        heatR: 72,
        grateCx: ktX + ktW * 0.54,
        grateY: ktFootY - 2,
        grateW: ktW * 0.62
      },
      kettle: {
        x: ktX, y: ktY, w: ktW, h: ktH, footY: ktFootY,
        cx: ktX + ktW * 0.52, cy: ktY + ktH * 0.54,
        mouthX: ktX + ktW * 0.56, mouthY: ktY + ktH * 0.40,
        spoutX: ktX + ktW * 0.06, spoutY: ktY + ktH * 0.48,
        hitL: ktX - 16, hitR: ktX + ktW + 18, hitT: ktY - 18, hitB: ktFootY + 12
      },
      barrel: {
        x: brX, y: brY, w: brW, h: brH, footY: brFootY,
        cx: brX + brW * 0.50, cy: brY + brH * 0.52,
        rimHalfW: brW * 0.38,
        hitL: brX - 10, hitR: brX + brW + 10, hitT: brY + 8, hitB: brFootY + 10
      },
      bottle: {
        cx: btX, botY: btFootY, w: btW, h: btH,
        hitL: btX - btW * 0.5 - 16, hitR: btX + btW * 0.5 + 16,
        hitT: btFootY - btH - 16, hitB: btFootY + 12
      },
      lasso: {
        cx: lsX, footY: lsFootY, cy: lsFootY - lsH * 0.5, w: lsW, h: lsH,
        hitL: lsX - lsW * 0.5 - 10, hitR: lsX + lsW * 0.5 + 10,
        hitT: lsFootY - lsH - 10, hitB: lsFootY + 10
      },
      bulbsAnchor: {
        x0: W * 0.555, y0: H * 0.258,
        x1: W * 0.995, y1: H * 0.330,
        sag: H * 0.044
      }
    };
  }

  function isInFireplaceHeatZone(x, deckY, L) {
    const fp = L.fireplace;
    return Math.hypot(x - fp.heatCx, deckY - fp.heatCy) <= fp.heatR
      || (x >= fp.x - 28 && deckY >= fp.footY - 52);
  }

  // Pure deterministic bulb-wire geometry shared 1:1 between Layer 5 Canvas AND HDR Overlay -> ZERO duplicate garland/bulbs!
  function computeBulbGeometry(L, nowSec, fOx, fOy) {
    const w = canyon.wind;
    const ba = L.bulbsAnchor;
    const x0 = ba.x0 + fOx, y0 = ba.y0 + fOy;
    const x1 = ba.x1 + fOx, y1 = ba.y1 + fOy;
    const windSwayX = w.dir * w.strength * 14 + Math.sin(nowSec * 1.5) * 2.5;
    const cxM = (x0 + x1) * 0.5 + windSwayX;
    const cyM = (y0 + y1) * 0.5 + ba.sag - Math.abs(w.strength) * 6;
    const cordLen = 10;
    for (let i = 0; i < canyon.bulbs.length; i++) {
      const b = canyon.bulbs[i];
      const u = b.t, mu = 1 - u;
      b.ax = mu * mu * x0 + 2 * mu * u * cxM + u * u * x1;
      b.ay = mu * mu * y0 + 2 * mu * u * cyM + u * u * y1;
      b.screenX = b.ax - Math.sin(b.ang) * cordLen;
      b.screenY = b.ay + Math.cos(b.ang) * cordLen;
    }
    return { x0, y0, x1, y1, cxM, cyM };
  }

  function resize() {
    if (!cCanvas || !gameShell) return;
    const rect = gameShell.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const prevW = shellW || rect.width;
    const prevH = shellH || rect.height;
    const sizeChanged = Math.abs(rect.width - prevW) > 1 || Math.abs(rect.height - prevH) > 1;
    shellW = rect.width;
    shellH = rect.height;
    const maxDpr = perfState.lite ? 1.0 : (isTouchMobile ? 1.5 : 2.0);
    cDpr = Math.min(window.devicePixelRatio || 1, maxDpr);
    gradCache.w = 0;
    const bw = Math.max(2, Math.round(shellW * cDpr));
    const bh = Math.max(2, Math.round(shellH * cDpr));
    if (cCanvas.width !== bw || cCanvas.height !== bh) {
      cCanvas.width = bw;
      cCanvas.height = bh;
    }
    if (cCtx) cCtx.setTransform(cDpr, 0, 0, cDpr, 0, 0);
    if (typeof updateBgMapCache === 'function') updateBgMapCache();
    const L = getLayout();
    if (sizeChanged) {
      const sy = shellH / Math.max(1, prevH);
      const sx = shellW / Math.max(1, prevW);
      canyon.fire.parcels.length = 0;
      canyon.fire.grateLicks.length = 0;
      canyon.fire.sparks.length = 0;
      canyon.fire.seeded = false;
      canyon.kettle.steams.length = 0;
      for (const tw of canyon.wind.tumbleweeds) { tw.x *= sx; tw.y *= sy; tw.groundY *= sy; }
      for (const st of canyon.wind.streaks) { st.x *= sx; st.y *= sy; }
    }
    if (canyon.lasso.state === 'leaning') {
      canyon.lasso.x = L.lasso.cx;
      canyon.lasso.deckY = L.lasso.footY;
      canyon.lasso.h = 0;
      canyon.lasso.initDone = true;
    } else if (sizeChanged) {
      canyon.lasso.deckY = Math.max(L.floorBackY + 12, Math.min(L.floorFrontY - 4, canyon.lasso.deckY));
    }
    if (canyon.bottle.state === 'standing') {
      canyon.bottle.x = L.bottle.cx;
      canyon.bottle.deckY = L.barrel.footY + 6;
      canyon.bottle.h = Math.max(0, canyon.bottle.deckY - L.bottle.botY);
    } else if (sizeChanged) {
      canyon.bottle.deckY = Math.max(L.floorBackY + 12, Math.min(L.floorFrontY - 4, canyon.bottle.deckY));
    }
    // Keep bulb screen positions synced immediately on resize
    computeBulbGeometry(L, canyon.lastNowSec || 0, 0, 0);
  }

  function setVisible(v) {
    visible = !!v;
    if (!cCanvas) return;
    cCanvas.style.display = visible ? 'block' : 'none';
    if (visible) {
      ensureBaked();
      resize();
    }
  }

  // ==================== LAYER 2 WIND, TUMBLEWEEDS & LAYER 6 FIRE SPAWNERS ====================
  function spawnTumbleweed(L, seedProgress = 0, forcedBand = null) {
    const w = canyon.wind;
    const maxTw = perfState.lite ? 2 : (isTouchMobile ? 4 : 6);
    if (w.tumbleweeds.length >= maxTw) return;
    const dir = w.dir || 1;
    const band = forcedBand !== null ? forcedBand : Math.random();
    const sz = 20 + band * 24;
    const groundY = L.H * (0.532 + band * 0.072);
    const tw = {
      x: dir > 0 ? (-sz - Math.random() * 26) : (L.W + sz + Math.random() * 26),
      y: groundY,
      groundY,
      vx: dir * (78 + band * 88 + Math.random() * 42),
      vy: -(16 + Math.random() * 24),
      sz,
      rot: Math.random() * Math.PI * 2,
      bounce: 0.42 + Math.random() * 0.14
    };
    if (seedProgress > 0) {
      tw.x = L.W * (0.12 + seedProgress * 0.74);
      tw.y = groundY - Math.abs(Math.sin(seedProgress * 9.5)) * 7;
      tw.rot = seedProgress * 14;
    }
    w.tumbleweeds.push(tw);
  }

  function spawnWindStreak(L, seedProgress = 0) {
    const w = canyon.wind;
    const maxSt = perfState.lite ? 8 : (isTouchMobile ? 14 : 24);
    if (w.streaks.length >= maxSt) return;
    const dir = w.dir || 1;
    const y = L.H * (0.37 + Math.random() * 0.23);
    const len = 52 + Math.random() * 94;
    w.streaks.push({
      x: seedProgress > 0 ? (L.W * seedProgress) : (dir > 0 ? -len : L.W + len),
      y,
      vx: dir * (280 + Math.random() * 210),
      len,
      thick: 1.2 + Math.random() * 1.8,
      alpha: 0.24 + Math.random() * 0.28,
      wave: Math.random() * Math.PI * 2
    });
  }

  function spawnFireParcel(L, isGrate = false) {
    const fp = L.fireplace;
    if (isGrate) {
      if (canyon.fire.grateLicks.length >= (perfState.lite ? 5 : 10)) return;
      canyon.fire.grateLicks.push({
        x: fp.grateCx + (Math.random() - 0.5) * fp.grateW * 0.76,
        y: fp.grateY + 2 + (Math.random() - 0.5) * 2,
        vx: (Math.random() - 0.5) * 10,
        vy: -(8 + Math.random() * 8),
        temp: 0.84 + Math.random() * 0.16,
        sz: 4.5 + Math.random() * 3.8,
        phase: Math.random() * Math.PI * 2,
        age: 0,
        maxAge: 0.20 + Math.random() * 0.14
      });
      return;
    }
    const maxP = perfState.lite ? 14 : (isTouchMobile ? 20 : 32);
    if (canyon.fire.parcels.length >= maxP) return;
    const u = (Math.random() - 0.5) * 2;
    const centerBias = 1 - Math.abs(u) * 0.42;
    canyon.fire.parcels.push({
      x: fp.fireCx + u * fp.fireArchW * 0.42,
      y: fp.fireBaseY + (Math.random() - 0.5) * 4,
      vx: (Math.random() - 0.5) * 18,
      vy: -(24 + Math.random() * 24) * centerBias,
      temp: (0.86 + Math.random() * 0.14) * centerBias,
      sz: (11 + Math.random() * 10) * (0.78 + 0.35 * centerBias),
      buoyancy: 88 + Math.random() * 58,
      phase: Math.random() * Math.PI * 2,
      age: 0,
      maxAge: (0.44 + Math.random() * 0.34) * (0.85 + 0.30 * centerBias)
    });
  }

  function ensureFireSeeded(L) {
    if (canyon.fire.seeded) return;
    canyon.fire.seeded = true;
    for (let i = 0; i < 20; i++) {
      spawnFireParcel(L, false);
      const p = canyon.fire.parcels[canyon.fire.parcels.length - 1];
      if (p) {
        const frac = Math.random() * 0.75;
        p.age = p.maxAge * frac;
        p.y -= frac * 26;
        p.temp = Math.max(0.18, p.temp * (1 - frac * 0.72));
      }
    }
    for (let i = 0; i < 8; i++) {
      spawnFireParcel(L, true);
      const g = canyon.fire.grateLicks[canyon.fire.grateLicks.length - 1];
      if (g) { g.age = g.maxAge * Math.random() * 0.7; g.y = Math.max(L.fireplace.grateY - 8, g.y - g.age * 12); }
    }
  }

  function spawnKettleSteam(L, burst = false, fromSpout = false) {
    const k = canyon.kettle;
    if (k.steams.length >= (perfState.lite ? 14 : 34)) return;
    const sx = fromSpout ? L.kettle.spoutX : (L.kettle.mouthX + (Math.random() - 0.5) * 14);
    const sy = fromSpout ? L.kettle.spoutY : (L.kettle.mouthY - 2);
    k.steams.push({
      x: sx,
      y: sy,
      vx: fromSpout ? -(26 + Math.random() * 22) : ((Math.random() - 0.5) * (burst ? 20 : 12) + canyon.wind.strength * canyon.wind.dir * 22),
      vy: -(fromSpout ? (36 + Math.random() * 28) : (28 + Math.random() * (burst ? 32 : 20))),
      r: (fromSpout ? 9 : (burst ? 14 : 11)) + Math.random() * 7,
      grow: (fromSpout ? 18 : 26) + Math.random() * 16,
      phase: Math.random() * Math.PI * 2,
      age: 0,
      maxAge: (fromSpout ? 1.35 : 2.0) + Math.random() * 0.85
    });
  }

  // ==================== INTERACTIVE ACTIONS & RIGID-BODY IMPULSES ====================
  function triggerWindEvent(durationSec = WIND_DURATION_SEC, seedImmediately = false) {
    const w = canyon.wind;
    w.active = true;
    w.forcedRemSec = durationSec;
    w.remSec = durationSec;
    w.dir = 1;
    const L = getLayout();
    if (seedImmediately) {
      w.strength = 0.96;
      w.tumbleweeds.length = 0;
      w.streaks.length = 0;
      spawnTumbleweed(L, 0.14, 0.20);
      spawnTumbleweed(L, 0.48, 0.58);
      spawnTumbleweed(L, 0.80, 0.88);
      for (let i = 0; i < 18; i++) spawnWindStreak(L, (i + 0.3) / 18);
      for (const b of canyon.bulbs) { b.ang = -0.34 - (b.phase % 0.10); b.vel = 0.4; }
    }
    // Sync bulb screen coordinates IMMEDIATELY and wake HDR overlay so 0 frozen ghost bulbs ever appear!
    computeBulbGeometry(L, canyon.lastNowSec || 0, 0, 0);
    if (typeof HdrFxLayer !== 'undefined' && HdrFxLayer.syncAmbientState) HdrFxLayer.syncAmbientState();
    if (typeof Sound !== 'undefined' && Sound.playDesertWind) Sound.playDesertWind();
  }

  // Kettle can ONLY boil when the lid is CLOSED! Open lid only vents calm steam!
  function triggerKettleBoil(seedImmediately = false, forceCloseLid = false) {
    const k = canyon.kettle;
    const L = getLayout();
    if (k.lidOpen) {
      if (forceCloseLid) {
        k.lidOpen = false;
        k.lidOpenAmt = 0;
      } else {
        // Lid is open -> cannot build boiling pressure; release gentle steam puff instead!
        k.boiling = false;
        k.boilRemSec = 0;
        spawnKettleSteam(L, false, false);
        return false;
      }
    }
    k.boiling = true;
    k.boilRemSec = KETTLE_BOIL_DURATION_SEC;
    k.nextBoilInSec = KETTLE_BOIL_INTERVAL_SEC;
    if (seedImmediately) {
      for (let i = 0; i < 8; i++) {
        spawnKettleSteam(L, true, true);
        const st = k.steams[k.steams.length - 1];
        if (st) { st.age = i * 0.16; st.y -= i * 12; st.x -= i * 5; }
      }
    }
    if (typeof Sound !== 'undefined' && Sound.playKettleWhistle) Sound.playKettleWhistle();
    showToast('🫖 Чайник на камине закипел! Тапни, чтобы приоткрыть крышку.', 'green');
    return true;
  }

  function toggleKettleLid() {
    const k = canyon.kettle;
    const L = getLayout();
    k.lidOpen = !k.lidOpen;
    if (k.lidOpen) {
      // Opening the lid immediately relieves pressure -> boiling STOPS and calm steam rises instead!
      const wasBoiling = k.boiling;
      k.boiling = false;
      k.boilRemSec = 0;
      const burstCount = wasBoiling ? 14 : 9;
      for (let i = 0; i < burstCount; i++) {
        spawnKettleSteam(L, true, false);
        const st = k.steams[k.steams.length - 1];
        if (st) { st.age = i * 0.13; st.y -= i * 9; st.x += Math.sin(i * 1.1) * 5; }
      }
    }
    if (typeof Sound !== 'undefined' && Sound.playKettleLid) Sound.playKettleLid(k.lidOpen);
    Haptics.trigger('ui');
    if (state.achStats) {
      state.achStats.propInteractions = (state.achStats.propInteractions || 0) + 1;
      state.achStats.canyonKettleTaps = (state.achStats.canyonKettleTaps || 0) + 1;
    }
    if (typeof checkAchievementsThrottled === 'function') checkAchievementsThrottled();
    return k.lidOpen;
  }

  function bumpBarrel(power = 1.0, dir = 0) {
    const b = canyon.barrel;
    const sign = dir !== 0 ? (dir > 0 ? 1 : -1) : (Math.random() < 0.5 ? -1 : 1);
    b.rockVel += sign * (1.55 * power);
    b.bumpCount += 1;
    if (canyon.bottle.state === 'standing') {
      canyon.bottle.rockAmp = Math.min(0.28, Math.max(canyon.bottle.rockAmp, 0.16 * power));
    }
    if (typeof Sound !== 'undefined' && Sound.playBarrelThump) Sound.playBarrelThump();
  }

  // Coiled Hemp Rope Lasso: topples flat onto wooden planks & STAYS there (only slidable/pushable on its flat side!)
  function knockLasso(dirX = 1, power = 1.0, impactVy = 14) {
    const L = getLayout();
    const ls = canyon.lasso;
    if (ls.state === 'burning') return;
    if (!ls.initDone || ls.state === 'leaning') {
      ls.x = L.lasso.cx;
      ls.deckY = L.lasso.footY;
      ls.h = 4;
      ls.tipAngle = 0.08;
      ls.initDone = true;
      ls.state = 'falling';
      ls.vh = (50 + Math.random() * 24) * power;
      ls.tipVel = (5.0 + Math.random() * 2.0) * power;
    } else {
      // Already lying flat on planks -> slides purely flat across wood grain (NO rolling/bouncing!)
      ls.state = 'flat';
      ls.vh = 0;
    }
    ls.vx = dirX * (118 + Math.random() * 48) * power;
    ls.vyDeck = (impactVy + (Math.random() - 0.4) * 28) * power;
    ls.spinVel = dirX * (2.6 + Math.random() * 2.2) * power;
    ls.knockCount += 1;
    for (let i = 0; i < 4; i++) {
      canyon.coyote.dusts.push({
        x: ls.x + (Math.random() - 0.5) * 18,
        y: ls.deckY - 2,
        vx: dirX * (20 + Math.random() * 26),
        vy: -(8 + Math.random() * 12),
        r: 6 + Math.random() * 5,
        life: 0.85
      });
    }
    if (typeof Sound !== 'undefined' && Sound.playLassoThud) Sound.playLassoThud(power);
  }

  // Push flat lasso across floor (by player drag/flick or coyote shove!)
  function pushFlatLasso(vx, vy) {
    const ls = canyon.lasso;
    if (ls.state !== 'flat') return false;
    ls.vx = Math.max(-280, Math.min(280, vx));
    ls.vyDeck = Math.max(-140, Math.min(140, vy));
    ls.spinVel = Math.max(-5, Math.min(5, vx * 0.015));
    ls.knockCount += 1;
    canyon.coyote.dusts.push({
      x: ls.x, y: ls.deckY - 1, vx: -vx * 0.15, vy: -10, r: 7, life: 0.7
    });
    if (typeof Sound !== 'undefined' && Sound.playLassoThud) Sound.playLassoThud(0.85);
    return true;
  }

  // Spawn brand-new lasso back at its original leaning spot after burning completely!
  function respawnLasso(L) {
    const ls = canyon.lasso;
    ls.state = 'leaning';
    ls.x = L.lasso.cx;
    ls.deckY = L.lasso.footY;
    ls.h = 0;
    ls.vx = 0; ls.vyDeck = 0; ls.vh = 0;
    ls.tipAngle = 0; ls.tipVel = 0;
    ls.spinAngle = 0; ls.spinVel = 0;
    ls.heat = 0;
    ls.burnProgress = 0;
    ls.burnFlames.length = 0;
    ls.respawnPop = 0.05;
    ls.initDone = true;
    if (canyon.drag.target === 'lasso') canyon.drag.target = null;
    if (typeof Sound !== 'undefined' && Sound.playRespawn) Sound.playRespawn();
  }

  // Chili Glass Bottle: falls off barrel onto wooden floor & STAYS there (round cylindrical rolling!)
  function triggerBottleFall(dir = 1) {
    const L = getLayout();
    const bt = canyon.bottle;
    if (bt.state !== 'standing') return false;
    bt.state = 'falling';
    bt.moving = true;
    bt.scorch = 0;
    bt.x = L.bottle.cx + dir * L.barrel.w * 0.24;
    bt.deckY = Math.min(L.floorFrontY - 10, L.barrel.footY + 14);
    bt.h = Math.max(24, bt.deckY - L.bottle.botY);
    bt.vx = dir * (92 + Math.random() * 36);
    bt.vyDeck = 16 + Math.random() * 20;
    bt.vh = 58 + Math.random() * 22;
    bt.rot = dir * 0.35;
    bt.rotVel = dir * (6.8 + Math.random() * 2.8);
    bt.rollSpin = 0;
    bt.fallCount += 1;
    if (typeof Sound !== 'undefined' && Sound.playBottleClink) Sound.playBottleClink(true);
    Haptics.trigger('crit');
    showToast('🌶️ Ой! Бутылка чили упала с бочки! Можно катать по полу.', 'red');
    return true;
  }

  // Round glass bottle roll impulse (by coyote or player!)
  function kickFallenBottle(dirX = 1, coyoteVy = 0, power = 1.0) {
    const bt = canyon.bottle;
    if (bt.state !== 'fallen') return false;
    bt.vx = dirX * (170 + Math.random() * 72) * power;
    bt.vyDeck = coyoteVy * 0.50 + (Math.random() - 0.5) * 40;
    bt.vh = (26 + Math.random() * 18) * power;
    bt.rotVel = dirX * (3.8 + Math.random() * 2.8);
    bt.coyoteKickCount += 1;
    if (typeof Sound !== 'undefined' && Sound.playBottleClink) Sound.playBottleClink(false);
    return true;
  }

  function rollFallenBottle(vx, vy) {
    const bt = canyon.bottle;
    if (bt.state !== 'fallen') return false;
    bt.vx = Math.max(-360, Math.min(360, vx));
    bt.vyDeck = Math.max(-160, Math.min(160, vy));
    bt.rotVel = Math.max(-4, Math.min(4, vx * 0.01));
    if (typeof Sound !== 'undefined' && Sound.playBottleClink) Sound.playBottleClink(false);
    return true;
  }

  // Pop & shatter darkened overheated Chili Bottle near the fireplace!
  function popOverheatedBottle(L) {
    const bt = canyon.bottle;
    if (bt.state !== 'fallen') return;
    bt.state = 'popped';
    bt.popTimer = 0.72;
    bt.popCount += 1;
    bt.vx = 0; bt.vyDeck = 0; bt.vh = 0;
    if (canyon.drag.target === 'bottle') canyon.drag.target = null;
    // Explosive burst of darkened glass shards + fiery chili splatter + hot pressure smoke!
    for (let i = 0; i < 16; i++) {
      const ang = (i / 16) * Math.PI * 2 + (Math.random() - 0.5) * 0.35;
      const spd = 70 + Math.random() * 140;
      bt.shards.push({
        x: bt.x, y: bt.deckY - 6,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd * 0.45 - (65 + Math.random() * 95),
        sz: 2.5 + Math.random() * 4.0,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 16,
        col: i % 3 === 0 ? '#5c140c' : (i % 3 === 1 ? '#b81d10' : '#2a1816'),
        life: 1.0
      });
    }
    for (let s = 0; s < 10; s++) {
      bt.splashes.push({
        x: bt.x, y: bt.deckY - 6,
        vx: (Math.random() - 0.5) * 160, vy: -(55 + Math.random() * 90),
        r: 2.2 + Math.random() * 3.0, life: 1.0
      });
    }
    for (let k = 0; k < 6; k++) {
      canyon.coyote.dusts.push({
        x: bt.x + (Math.random() - 0.5) * 14, y: bt.deckY - 8,
        vx: (Math.random() - 0.5) * 44, vy: -(28 + Math.random() * 32),
        r: 9 + Math.random() * 7, life: 1.0
      });
    }
    if (typeof Sound !== 'undefined' && Sound.playBottlePop) Sound.playBottlePop();
    Haptics.trigger('shatter');
    if (state.achStats) state.achStats.canyonFireDestroys = (state.achStats.canyonFireDestroys || 0) + 1;
    if (typeof checkAchievements === 'function') checkAchievements(false);
    showToast('💥 Бутылка чили потемнела у печи и лопнула! На бочке появилась новая.', 'red');
  }

  function respawnBottle(L) {
    const bt = canyon.bottle;
    bt.state = 'standing';
    bt.moving = false;
    bt.scorch = 0;
    bt.x = L.bottle.cx;
    bt.deckY = L.barrel.footY + 6;
    bt.h = Math.max(0, bt.deckY - L.bottle.botY);
    bt.vx = 0; bt.vyDeck = 0; bt.vh = 0;
    bt.rot = 0; bt.rotVel = 0; bt.rockAmp = 0.14;
    bt.respawnPop = 0.05;
    if (typeof Sound !== 'undefined' && Sound.playRespawn) Sound.playRespawn();
  }

  function tapBottle(forceFall = false) {
    const bt = canyon.bottle;
    bt.tapCount += 1;
    if (state.achStats) state.achStats.propInteractions = (state.achStats.propInteractions || 0) + 1;
    if (bt.state === 'standing') {
      bt.moving = true;
      bt.rockAmp = 0.24;
      if (forceFall || Math.random() < 0.02) {
        return triggerBottleFall(1);
      }
      if (typeof Sound !== 'undefined' && Sound.playBottleClink) Sound.playBottleClink(false);
      Haptics.trigger('ui');
      return true;
    }
    return false;
  }

  function wakeCoyoteAndRun() {
    const cy = canyon.coyote;
    cy.mode = 'run';
    cy.runTimer = 8.8;
    cy.sitTimer = 0;
    cy.wayIdx = 0;
    cy.lassoCd = 0;
    cy.bottleCd = 0;
    cy.hitBarrelThisRun = false;
    cy.barrelPause = 0;
    cy.tapCount += 1;
    cy.zzzs.length = 0;
    const L = getLayout();
    const cx = cy.nx * L.W, cyPx = L.floorY(cy.deckFrac);
    for (let i = 0; i < 5; i++) {
      cy.hearts.push({
        x: cx + (Math.random() - 0.5) * 32,
        y: cyPx - 36 - Math.random() * 14,
        vx: (Math.random() - 0.5) * 24,
        vy: -(28 + Math.random() * 24),
        sz: 5.5 + Math.random() * 3.5,
        life: 1.0,
        col: i % 2 === 0 ? '#ff7c52' : '#ffd86b'
      });
    }
    if (typeof Sound !== 'undefined' && Sound.playCoyoteYip) Sound.playCoyoteYip();
    Haptics.trigger('ui');
    if (state.achStats) {
      state.achStats.propInteractions = (state.achStats.propInteractions || 0) + 1;
      state.achStats.coyoteTaps = (state.achStats.coyoteTaps || 0) + 1;
    }
    if (typeof checkAchievementsThrottled === 'function') checkAchievementsThrottled();
  }

  function reset() {
    const L = getLayout();
    canyon.drag.target = null;
    canyon.wind.active = false;
    canyon.wind.forcedRemSec = 0;
    canyon.wind.strength = 0;
    canyon.wind.tumbleweeds.length = 0;
    canyon.wind.streaks.length = 0;
    canyon.fire.draftX = 0;
    canyon.fire.draftTurb = 0;
    canyon.kettle.lidOpen = false;
    canyon.kettle.lidOpenAmt = 0;
    canyon.kettle.boiling = false;
    canyon.kettle.steams.length = 0;
    canyon.kettle.nextBoilInSec = KETTLE_BOIL_INTERVAL_SEC;
    canyon.barrel.rockAngle = 0;
    canyon.barrel.rockVel = 0;
    canyon.lasso.state = 'leaning';
    canyon.lasso.x = L.lasso.cx;
    canyon.lasso.deckY = L.lasso.footY;
    canyon.lasso.h = 0;
    canyon.lasso.vx = 0; canyon.lasso.vyDeck = 0; canyon.lasso.vh = 0;
    canyon.lasso.tipAngle = 0; canyon.lasso.tipVel = 0;
    canyon.lasso.spinAngle = 0; canyon.lasso.spinVel = 0;
    canyon.lasso.heat = 0; canyon.lasso.burnProgress = 0; canyon.lasso.burnFlames.length = 0; canyon.lasso.respawnPop = 1;
    canyon.bottle.state = 'standing';
    canyon.bottle.moving = false;
    canyon.bottle.x = L.bottle.cx;
    canyon.bottle.deckY = L.barrel.footY + 6;
    canyon.bottle.h = 0;
    canyon.bottle.vx = 0; canyon.bottle.vyDeck = 0; canyon.bottle.vh = 0;
    canyon.bottle.rot = 0; canyon.bottle.rotVel = 0; canyon.bottle.rockAmp = 0;
    canyon.bottle.scorch = 0; canyon.bottle.popTimer = 0; canyon.bottle.respawnPop = 1;
    canyon.bottle.splashes.length = 0; canyon.bottle.shards.length = 0;
    canyon.coyote.mode = 'sleep';
    canyon.coyote.nx = 0.128;
    canyon.coyote.deckFrac = 0.78;
    canyon.coyote.facing = 1;
    canyon.coyote.zzzs.length = 0;
    canyon.coyote.hearts.length = 0;
    canyon.coyote.dusts.length = 0;
  }

  // ==================== 2.5D FLOOR OBSTACLE COLLISION RESOLVER ====================
  function resolveFloorCollisions(obj, L, radius, restitution, onImpact) {
    let hit = false;
    if (obj.x - radius < L.deckLeftX) {
      obj.x = L.deckLeftX + radius;
      if (obj.vx < -14) { obj.vx = -obj.vx * restitution; hit = true; } else obj.vx = Math.abs(obj.vx) * 0.4;
    } else if (obj.x + radius > L.deckRightX) {
      obj.x = L.deckRightX - radius;
      if (obj.vx > 14) { obj.vx = -obj.vx * restitution; hit = true; } else obj.vx = -Math.abs(obj.vx) * 0.4;
    }
    const minY = L.floorBackY + 12;
    const maxY = L.floorFrontY - 4;
    if (obj.deckY < minY) {
      obj.deckY = minY;
      if (obj.vyDeck < -10) { obj.vyDeck = -obj.vyDeck * restitution; hit = true; } else obj.vyDeck = 0;
    } else if (obj.deckY > maxY) {
      obj.deckY = maxY;
      if (obj.vyDeck > 10) { obj.vyDeck = -obj.vyDeck * restitution; hit = true; } else obj.vyDeck = 0;
    }
    const fp = L.obstacles.fireplace;
    if (obj.x + radius > fp.left && obj.x - radius < fp.right && obj.deckY > fp.backY && obj.deckY < fp.frontY) {
      const penLeft = (obj.x + radius) - fp.left;
      const penBack = obj.deckY - fp.backY;
      if (penLeft <= penBack) {
        obj.x = fp.left - radius;
        if (obj.vx > 10) { obj.vx = -obj.vx * restitution; hit = true; }
      } else {
        obj.deckY = fp.backY;
        if (obj.vyDeck > 8) { obj.vyDeck = -obj.vyDeck * restitution; hit = true; }
      }
    }
    const br = L.obstacles.barrel;
    const dx = obj.x - br.cx;
    const dy = (obj.deckY - br.cy) * (br.rx / Math.max(12, br.ry));
    const dist = Math.hypot(dx, dy);
    const minDist = br.rx + radius * 0.65;
    if (dist > 0.01 && dist < minDist && obj.h < 42) {
      const nx = dx / dist, ny = dy / dist;
      obj.x = br.cx + nx * minDist;
      obj.deckY = br.cy + ny * minDist * (br.ry / br.rx);
      const vn = obj.vx * nx + obj.vyDeck * ny;
      if (vn < -12) {
        obj.vx -= (1 + restitution) * vn * nx;
        obj.vyDeck -= (1 + restitution) * vn * ny;
        hit = true;
      }
    }
    if (hit && onImpact) onImpact();
  }

  // ==================== INTERACTIVE STAGE TAP & FLOOR DRAG/ROLL HANDLERS ====================
  function toShellCoords(stageX, stageY) {
    if (bgMapCache.w !== stageW || bgMapCache.h !== stageH) updateBgMapCache();
    return { sx: stageX + bgMapCache.stageDx, sy: stageY + bgMapCache.stageDy };
  }

  function tryTapStagePoint(stageX, stageY) {
    if (!visible) return false;
    const { sx, sy } = toShellCoords(stageX, stageY);
    const L = getLayout();

    cam.tx = Math.max(-6, Math.min(6, (sx / L.W - 0.5) * 9));
    cam.ty = Math.max(-3.5, Math.min(3.5, (sy / L.H - 0.5) * 5));

    // Layer 10 (Fallen Chili Bottle on floor — player can roll/drag it across the planks!)
    const bt = canyon.bottle;
    if (bt.state === 'fallen' && Math.hypot(sx - bt.x, sy - (bt.deckY - bt.h - 8)) <= 36) {
      canyon.drag = { target: 'bottle', lastX: sx, lastY: sy, vx: 0, vy: 0, movedDist: 0, lastTimeMs: performance.now() };
      Haptics.trigger('ui');
      return true;
    }

    // Layer 9 (Flat Lasso on floor — player can push/slide it flat across the planks!)
    const ls = canyon.lasso;
    if (ls.state === 'flat' && Math.hypot(sx - ls.x, sy - (ls.deckY - ls.h - 10)) <= 36) {
      canyon.drag = { target: 'lasso', lastX: sx, lastY: sy, vx: 0, vy: 0, movedDist: 0, lastTimeMs: performance.now() };
      Haptics.trigger('ui');
      return true;
    }

    // Layer 11: Coyote Pup
    const cy = canyon.coyote;
    const cyX = cy.nx * L.W, cyY = L.floorY(cy.deckFrac) - 26;
    if (Math.hypot(sx - cyX, sy - cyY) <= 46) {
      wakeCoyoteAndRun();
      return true;
    }

    // Layer 10: Standing Chili Sauce Bottle on barrel top lid
    if (bt.state === 'standing') {
      const btCurX = L.bottle.cx;
      const btCurY = L.bottle.botY - L.bottle.h * 0.5;
      if (Math.hypot(sx - btCurX, sy - btCurY) <= 34) {
        return tapBottle(false);
      }
    }

    // Layer 7: Cast-Iron Kettle on stone stove grate (toggle sliding lid open/closed!)
    if (sx >= L.kettle.hitL && sx <= L.kettle.hitR && sy >= L.kettle.hitT && sy <= L.kettle.hitB) {
      toggleKettleLid();
      return true;
    }

    // Layer 9: Leaning Coiled Rope Lasso -> tap knocks it flat onto the planks!
    if (ls.state === 'leaning' && Math.hypot(sx - L.lasso.cx, sy - L.lasso.cy) <= 34) {
      knockLasso(1, 0.95, 16);
      Haptics.trigger('ui');
      return true;
    }

    // Layer 8: Oak Wooden Barrel
    if (sx >= L.barrel.hitL && sx <= L.barrel.hitR && sy >= L.barrel.hitT && sy <= L.barrel.hitB) {
      bumpBarrel(1.0, sx < L.barrel.cx ? 1 : -1);
      Haptics.trigger('ui');
      return true;
    }

    // Layer 6: Tapping Fireplace stokes a lively burst of embers & flame flare!
    if (sx >= L.fireplace.x && sx <= L.fireplace.x + L.fireplace.w && sy >= L.fireplace.y + L.fireplace.h * 0.35 && sy <= L.fireplace.footY + 8) {
      canyon.fire.draftTurb = Math.min(2.2, canyon.fire.draftTurb + 1.4);
      for (let i = 0; i < 6; i++) spawnFireParcel(L, false);
      Haptics.trigger('ui');
      return true;
    }

    return false;
  }

  function onStagePointerMove(stageX, stageY) {
    const dr = canyon.drag;
    if (!dr.target || !visible) return false;
    const { sx, sy } = toShellCoords(stageX, stageY);
    const L = getLayout();
    const now = performance.now();
    const dt = Math.max(0.008, (now - dr.lastTimeMs) / 1000);
    const dx = sx - dr.lastX;
    const dy = sy - dr.lastY;
    dr.movedDist += Math.hypot(dx, dy);
    dr.vx = dr.vx * 0.45 + (dx / dt) * 0.55;
    dr.vy = dr.vy * 0.45 + (dy / dt) * 0.55;
    dr.lastX = sx;
    dr.lastY = sy;
    dr.lastTimeMs = now;

    if (dr.target === 'bottle' && canyon.bottle.state === 'fallen') {
      const bt = canyon.bottle;
      bt.x = Math.max(L.deckLeftX + 14, Math.min(L.fireplace.x + 12, bt.x + dx));
      bt.deckY = Math.max(L.floorBackY + 12, Math.min(L.floorFrontY - 4, bt.deckY + dy));
      bt.rollSpin += dx * 0.12;
      bt.vx = 0; bt.vyDeck = 0;
      return true;
    }
    if (dr.target === 'lasso' && canyon.lasso.state === 'flat') {
      const ls = canyon.lasso;
      ls.x = Math.max(L.deckLeftX + 18, Math.min(L.fireplace.x + 12, ls.x + dx));
      ls.deckY = Math.max(L.floorBackY + 12, Math.min(L.floorFrontY - 4, ls.deckY + dy));
      ls.spinAngle += dx * 0.012;
      ls.vx = 0; ls.vyDeck = 0;
      return true;
    }
    dr.target = null;
    return false;
  }

  function onStagePointerUp() {
    const dr = canyon.drag;
    if (!dr.target) return;
    const target = dr.target;
    const moved = dr.movedDist;
    const fvx = dr.vx, fvy = dr.vy;
    dr.target = null;

    if (target === 'bottle' && canyon.bottle.state === 'fallen') {
      if (moved > 8) {
        rollFallenBottle(fvx * 0.85, fvy * 0.65);
      } else {
        // Quick tap on fallen round bottle gives it a lively roll toward the right/fireplace or away!
        const L = getLayout();
        const dir = canyon.bottle.x < L.W * 0.56 ? 1 : -1;
        rollFallenBottle(dir * 165, (Math.random() - 0.5) * 32);
      }
    } else if (target === 'lasso' && canyon.lasso.state === 'flat') {
      if (moved > 8) {
        pushFlatLasso(fvx * 0.72, fvy * 0.55);
      } else {
        // Quick tap on flat lasso gives it a heavy hemp slide push across the planks!
        const L = getLayout();
        const dir = canyon.lasso.x < L.W * 0.56 ? 1 : -1;
        pushFlatLasso(dir * 125, (Math.random() - 0.5) * 24);
      }
    }
  }

  // ==================== 11-LAYER 3D PHYSICS STEP & RENDER ====================
  function stepAndRender(dt, nowSec) {
    if (!visible || !cCtx || !shellW || !shellH) return;
    sizeCheckAcc += dt;
    if (gameShell && sizeCheckAcc >= 0.6) {
      sizeCheckAcc = 0;
      const rNow = gameShell.getBoundingClientRect();
      if (rNow.height > 20 && (Math.abs(rNow.width - shellW) > 1.5 || Math.abs(rNow.height - shellH) > 1.5)) {
        resize();
      }
    }
    ensureBaked();
    const L = getLayout();
    const W = L.W, H = L.H;
    ensureGrads(W, H, L.floorBackY);
    const isNight = effectiveColorMode === 'dark';
    canyon.lastNowSec = nowSec;
    ensureFireSeeded(L);

    if (!canyon.lasso.initDone) {
      canyon.lasso.x = L.lasso.cx;
      canyon.lasso.deckY = L.lasso.footY;
      canyon.lasso.initDone = true;
    }

    // Smooth 3D parallax camera spring (disabled in Performance mode for crisp zero-blur stillness!)
    let parX = 0, parY = 0;
    if (!perfState.lite) {
      cam.x += (cam.tx - cam.x) * Math.min(1, dt * 2.5);
      cam.y += (cam.ty - cam.y) * Math.min(1, dt * 2.5);
      cam.tx *= Math.pow(0.96, dt * 60);
      cam.ty *= Math.pow(0.96, dt * 60);
      parX = cam.x + Math.sin(nowSec * 0.42) * 3.2;
      parY = cam.y + Math.cos(nowSec * 0.34) * 1.8;
    }

    canyon.clockSec += dt;

    // ---- STEP LAYER 2: 5-MIN / 2-MIN DESERT WIND & CANYON-FLOOR TUMBLEWEEDS ----
    const w = canyon.wind;
    let wantWind = false;
    if (w.forcedRemSec > 0) {
      w.forcedRemSec = Math.max(0, w.forcedRemSec - dt);
      wantWind = w.forcedRemSec > 0;
      w.remSec = w.forcedRemSec;
    } else {
      const phase = canyon.clockSec % WIND_INTERVAL_SEC;
      if (phase >= (WIND_INTERVAL_SEC - WIND_DURATION_SEC)) {
        wantWind = true;
        w.remSec = WIND_DURATION_SEC - (phase - (WIND_INTERVAL_SEC - WIND_DURATION_SEC));
      }
    }
    const prevWind = w.active;
    w.active = wantWind;
    if (wantWind && !prevWind) {
      if (typeof HdrFxLayer !== 'undefined' && HdrFxLayer.syncAmbientState) HdrFxLayer.syncAmbientState();
      if (typeof Sound !== 'undefined' && Sound.playDesertWind) Sound.playDesertWind();
      showToast('🌪️ В каньоне поднялся пустынный ветер и покатилось перекати-поле!', 'green');
    }
    const targetWind = wantWind ? (0.86 + 0.18 * Math.sin(nowSec * 1.4) + 0.10 * Math.sin(nowSec * 3.7)) : 0;
    w.strength += (targetWind - w.strength) * Math.min(1, dt * 1.9);
    if (w.strength < 0.005 && !wantWind) w.strength = 0;

    if (wantWind) {
      w.twTimer -= dt;
      if (w.twTimer <= 0) { spawnTumbleweed(L, 0); w.twTimer = 1.6 + Math.random() * 2.0; }
      w.streakTimer -= dt;
      if (w.streakTimer <= 0) { spawnWindStreak(L, 0); w.streakTimer = (perfState.lite || isTouchMobile) ? 0.16 : 0.09; }
    }
    for (let i = w.tumbleweeds.length - 1; i >= 0; i--) {
      const tw = w.tumbleweeds[i];
      const gust = 0.78 + 0.42 * Math.sin(nowSec * 2.6 + i * 1.7);
      tw.x += tw.vx * gust * dt;
      tw.vy += 320 * dt;
      tw.y += tw.vy * dt;
      if (tw.y >= tw.groundY) {
        tw.y = tw.groundY;
        tw.vy = -(16 + Math.random() * 26);
      }
      tw.rot += (tw.vx * gust * dt) / Math.max(10, tw.sz * 0.45);
      if ((w.dir > 0 && tw.x > W + tw.sz + 40) || (w.dir < 0 && tw.x < -tw.sz - 40)) w.tumbleweeds.splice(i, 1);
    }
    for (let i = w.streaks.length - 1; i >= 0; i--) {
      const st = w.streaks[i];
      st.x += st.vx * dt;
      st.y += Math.sin(nowSec * 4.5 + st.wave) * 16 * dt;
      if ((w.dir > 0 && st.x > W + st.len + 20) || (w.dir < 0 && st.x < -st.len - 20)) w.streaks.splice(i, 1);
    }

    // ---- STEP LAYER 5: WIND-DRIVEN STRING LIGHT BULBS ----
    for (let i = 0; i < canyon.bulbs.length; i++) {
      const b = canyon.bulbs[i];
      const breeze = Math.sin(nowSec * 1.7 + b.phase) * 0.045;
      const windPush = -w.dir * w.strength * (0.34 + 0.14 * Math.sin(nowSec * 3.8 + b.phase * 1.3));
      const targetAng = breeze + windPush;
      b.vel += (targetAng - b.ang) * 18 * dt;
      b.vel *= Math.pow(0.90, dt * 60);
      b.ang += b.vel * dt;
    }

    // ---- STEP LAYER 6: REAL BUOYANT-TURBULENCE FIREPLACE FIRE SOLVER ----
    const fire = canyon.fire;
    const fp = L.fireplace;
    const windDraft = w.dir * w.strength * 34;
    fire.draftX += (windDraft - fire.draftX) * Math.min(1, dt * 3.5);
    fire.draftTurb *= Math.pow(0.92, dt * 60);

    const spawnRate = perfState.lite ? 18 : (isTouchMobile ? 28 : 44);
    fire.parcelAcc += dt * (spawnRate + fire.draftTurb * 14);
    while (fire.parcelAcc >= 1) { fire.parcelAcc -= 1; spawnFireParcel(L, false); }

    fire.grateAcc += dt * (perfState.lite ? 8 : (isTouchMobile ? 14 : 22));
    while (fire.grateAcc >= 1) { fire.grateAcc -= 1; spawnFireParcel(L, true); }

    fire.sparkAcc += dt * (perfState.lite ? 4 : ((isTouchMobile ? 6 : 11) + w.strength * 8 + fire.draftTurb * 8));
    while (fire.sparkAcc >= 1 && fire.sparks.length < (perfState.lite ? 8 : 22)) {
      fire.sparkAcc -= 1;
      fire.sparks.push({
        x: fp.fireCx + (Math.random() - 0.5) * fp.fireArchW * 0.72,
        y: fp.fireBaseY - 4,
        vx: (Math.random() - 0.5) * 24 + fire.draftX * 0.75,
        vy: -(36 + Math.random() * 48),
        r: 1.0 + Math.random() * 1.6,
        life: 1.0,
        decay: 1.05 + Math.random() * 0.7
      });
    }

    let heatSum = 0;
    const pDamp = Math.pow(0.93, dt * 60);
    for (let i = fire.parcels.length - 1; i >= 0; i--) {
      const p = fire.parcels[i];
      p.age += dt;
      if (p.age >= p.maxAge) { fire.parcels.splice(i, 1); continue; }
      const lifeFrac = p.age / p.maxAge;
      p.temp = Math.max(0.04, (1 - lifeFrac) * (1 - lifeFrac * 0.35));
      const curlX = Math.sin(p.y * 0.095 + nowSec * 6.8 + p.phase) * (24 + fire.draftTurb * 18);
      const convPull = (fp.fireCx - p.x) * (1.8 * (1 - lifeFrac));
      p.vx = (p.vx + (curlX + convPull + fire.draftX * (0.45 + lifeFrac * 0.9)) * dt) * pDamp;
      p.vy += (-p.buoyancy * p.temp) * dt;
      p.vy *= Math.pow(0.96, dt * 60);
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      const minArchY = fp.fireBaseY - fp.fireArchH * 1.10;
      if (p.y < minArchY) { p.y = minArchY; p.vy *= 0.25; p.temp *= 0.72; }
      const relH = Math.max(0, (fp.fireBaseY - p.y) / fp.fireArchH);
      const archHalfW = fp.fireArchW * 0.50 * Math.sqrt(Math.max(0.12, 1 - Math.min(0.92, relH * relH)));
      if (p.x < fp.fireCx - archHalfW) { p.x = fp.fireCx - archHalfW; p.vx = Math.abs(p.vx) * 0.35; }
      if (p.x > fp.fireCx + archHalfW) { p.x = fp.fireCx + archHalfW; p.vx = -Math.abs(p.vx) * 0.35; }
      heatSum += p.temp;
    }

    for (let i = fire.grateLicks.length - 1; i >= 0; i--) {
      const g = fire.grateLicks[i];
      g.age += dt;
      if (g.age >= g.maxAge) { fire.grateLicks.splice(i, 1); continue; }
      const lf = g.age / g.maxAge;
      g.temp = 1 - lf;
      g.vx += (Math.sin(nowSec * 9.5 + g.phase) * 12 + fire.draftX * 0.22) * dt;
      g.vy -= 12 * g.temp * dt;
      g.x += g.vx * dt;
      g.y = Math.max(fp.grateY - 10, g.y + g.vy * dt);
    }

    for (let i = fire.sparks.length - 1; i >= 0; i--) {
      const sp = fire.sparks[i];
      sp.life -= dt * sp.decay;
      if (sp.life <= 0) { fire.sparks.splice(i, 1); continue; }
      sp.vx += (Math.sin(nowSec * 10 + i * 1.7) * 28 + fire.draftX * 0.65) * dt;
      sp.vy -= 14 * dt;
      sp.x += sp.vx * dt;
      sp.y += sp.vy * dt;
      if (sp.y < fp.fireBaseY - fp.fireArchH * 1.45) sp.life -= dt * 3.0;
    }
    const targetHeat = Math.min(1.24, Math.max(0.70, 0.58 + (heatSum / 14) * 0.52));
    fire.intensity += (targetHeat - fire.intensity) * Math.min(1, dt * 10);

    // ---- STEP LAYER 7: KETTLE (BOILS ONLY WHEN LID IS CLOSED; OPEN LID ONLY VENTS CALM STEAM!) ----
    const kt = canyon.kettle;
    if (kt.lidOpen) {
      // Strictly enforce: open lid CANNOT boil!
      kt.boiling = false;
      kt.boilRemSec = 0;
    } else if (kt.boiling) {
      kt.boilRemSec -= dt;
      kt.rattlePhase += dt * 34;
      if (kt.boilRemSec <= 0) {
        kt.boiling = false;
        kt.boilRemSec = 0;
        kt.nextBoilInSec = KETTLE_BOIL_INTERVAL_SEC;
      }
    } else {
      kt.nextBoilInSec -= dt;
      if (kt.nextBoilInSec <= 0) triggerKettleBoil(false, false);
    }
    const lidTarget = kt.lidOpen ? 1 : 0;
    kt.lidOpenAmt += (lidTarget - kt.lidOpenAmt) * Math.min(1, dt * 6.5);
    if (Math.abs(kt.lidOpenAmt - lidTarget) < 0.004) kt.lidOpenAmt = lidTarget;

    if (kt.lidOpenAmt > 0.15) {
      // Open lid: gentle warm steam rising calmly from the kettle mouth!
      kt.steamAcc += dt * 7.2;
      while (kt.steamAcc >= 1) { kt.steamAcc -= 1; spawnKettleSteam(L, false, false); }
    } else if (kt.boiling) {
      // Closed boiling lid: pressurized steam jet shooting from the spout!
      kt.steamAcc += dt * 9.5;
      while (kt.steamAcc >= 1) { kt.steamAcc -= 1; spawnKettleSteam(L, true, true); }
    }
    const stDamp = Math.pow(0.96, dt * 60);
    for (let i = kt.steams.length - 1; i >= 0; i--) {
      const st = kt.steams[i];
      st.age += dt;
      if (st.age >= st.maxAge) { kt.steams.splice(i, 1); continue; }
      st.vx = st.vx * stDamp + w.strength * w.dir * 38 * dt;
      st.x += (st.vx + Math.sin(nowSec * 2.4 + st.phase) * 9) * dt;
      st.y += st.vy * dt;
    }

    // ---- STEP LAYER 8: HEAVY OAK BARREL BASE-CHIME RIM-PIVOT ROCKING PHYSICS ----
    const br = canyon.barrel;
    if (Math.abs(br.rockAngle) > 0.0008 || Math.abs(br.rockVel) > 0.005) {
      const prevSign = Math.sign(br.rockAngle);
      const restore = -Math.sign(br.rockAngle) * 2.8 - br.rockAngle * 34;
      br.rockVel += restore * dt;
      br.rockVel *= Math.pow(0.88, dt * 60);
      br.rockAngle += br.rockVel * dt;
      if (prevSign !== 0 && Math.sign(br.rockAngle) !== prevSign) br.rockVel *= 0.62;
      br.rockAngle = Math.max(-0.22, Math.min(0.22, br.rockAngle));
    } else {
      br.rockAngle = 0;
      br.rockVel = 0;
    }

    // ---- STEP LAYER 9: COILED ROPE LASSO (PERSISTENT FLAT SLIDING + FIREPLACE IGNITION/BURNING -> RESPAWN!) ----
    const ls = canyon.lasso;
    if (ls.respawnPop < 1) ls.respawnPop = Math.min(1, ls.respawnPop + dt * 4.5);
    if (ls.state === 'falling' || ls.state === 'flat') {
      const beingDragged = canyon.drag.target === 'lasso';
      if (!beingDragged) {
        ls.vh -= 680 * dt;
        ls.h += ls.vh * dt;
        ls.x += ls.vx * dt;
        ls.deckY += ls.vyDeck * dt;
      }

      const halfPi = Math.PI * 0.5;
      if (ls.tipAngle < halfPi) {
        ls.tipVel += 14 * Math.sin(Math.max(0.2, ls.tipAngle)) * dt;
        ls.tipAngle += ls.tipVel * dt;
        if (ls.tipAngle >= halfPi) {
          ls.tipAngle = halfPi;
          ls.tipVel = -ls.tipVel * 0.16;
        }
      }
      ls.spinAngle += ls.spinVel * dt;

      if (ls.h <= 0) {
        ls.h = 0;
        if (ls.vh < -45) {
          ls.vh = -ls.vh * 0.16; // Heavy flat hemp coil thuds softly — NEVER rolls or bounces like a ball!
          ls.vx *= 0.70;
          ls.vyDeck *= 0.70;
          canyon.coyote.dusts.push({
            x: ls.x, y: ls.deckY, vx: (Math.random() - 0.5) * 26, vy: -(10 + Math.random() * 10), r: 8, life: 0.75
          });
        } else {
          ls.vh = 0;
          ls.state = 'flat';
          // High hemp-on-wood flat sliding friction (can only be pushed/slid!)
          const fric = Math.pow(0.85, dt * 60);
          ls.vx *= fric;
          ls.vyDeck *= fric;
          ls.spinVel *= Math.pow(0.80, dt * 60);
          if (Math.hypot(ls.vx, ls.vyDeck) < 4) { ls.vx = 0; ls.vyDeck = 0; ls.spinVel = 0; }
        }
      }

      resolveFloorCollisions(ls, L, L.lasso.w * 0.36, 0.28, () => {
        ls.spinVel += (Math.random() - 0.5) * 2.5;
      });

      // Check proximity to fireplace open hearth -> heats up & ignites into full burning destruction!
      if (ls.state === 'flat' && isInFireplaceHeatZone(ls.x, ls.deckY, L)) {
        ls.heat = Math.min(1, ls.heat + dt * 1.85);
        if (Math.random() < dt * 10 && ls.burnFlames.length < 10) {
          ls.burnFlames.push({
            x: ls.x + (Math.random() - 0.5) * 24, y: ls.deckY - 6,
            vx: (Math.random() - 0.5) * 14, vy: -(22 + Math.random() * 20),
            r: 5 + Math.random() * 5, life: 1.0, smoke: true
          });
        }
        if (ls.heat >= 1) {
          ls.state = 'burning';
          ls.burnProgress = 0;
          ls.vx *= 0.25; ls.vyDeck *= 0.25;
          if (canyon.drag.target === 'lasso') canyon.drag.target = null;
          if (typeof Sound !== 'undefined' && Sound.playFireIgnite) Sound.playFireIgnite();
          Haptics.trigger('crit');
          showToast('🔥 Лассо загорелось у камина!', 'red');
        }
      } else {
        ls.heat = Math.max(0, ls.heat - dt * 0.45);
      }
    } else if (ls.state === 'burning') {
      ls.vx *= Math.pow(0.82, dt * 60);
      ls.vyDeck *= Math.pow(0.82, dt * 60);
      ls.x += ls.vx * dt; ls.deckY += ls.vyDeck * dt;
      ls.burnProgress += dt / 2.35; // Burns vigorously to ashes over ~2.35s!
      if (ls.burnFlames.length < 22 && Math.random() < dt * 28) {
        const rad = L.lasso.w * 0.38 * (1 - ls.burnProgress * 0.55);
        const a = Math.random() * Math.PI * 2;
        ls.burnFlames.push({
          x: ls.x + Math.cos(a) * rad,
          y: ls.deckY - 6 + Math.sin(a) * rad * 0.4,
          vx: (Math.random() - 0.5) * 18 + fire.draftX * 0.35,
          vy: -(28 + Math.random() * 38),
          r: (7 + Math.random() * 9) * (1 - ls.burnProgress * 0.35),
          life: 1.0,
          smoke: Math.random() < 0.28 + ls.burnProgress * 0.4
        });
      }
      if (ls.burnProgress >= 1.0) {
        ls.burnCount += 1;
        if (state.achStats) state.achStats.canyonFireDestroys = (state.achStats.canyonFireDestroys || 0) + 1;
        respawnLasso(L);
        if (typeof checkAchievements === 'function') checkAchievements(false);
        showToast('🪢 Сгоревшее лассо заменено новым у бочки!', 'green');
      }
    }
    for (let i = ls.burnFlames.length - 1; i >= 0; i--) {
      const bf = ls.burnFlames[i];
      bf.life -= dt * (bf.smoke ? 1.15 : 1.9);
      if (bf.life <= 0) { ls.burnFlames.splice(i, 1); continue; }
      bf.x += bf.vx * dt; bf.y += bf.vy * dt; bf.vy -= 12 * dt;
    }

    // ---- STEP LAYER 10: CHILI BOTTLE (PERSISTENT ROUND ROLLING + FIREPLACE DARKENING & POP -> RESPAWN!) ----
    const bt = canyon.bottle;
    if (bt.respawnPop < 1) bt.respawnPop = Math.min(1, bt.respawnPop + dt * 4.5);
    if (bt.state === 'standing') {
      if (bt.moving) {
        bt.rockPhase += dt * 11.5;
        bt.rockAmp = Math.max(0.11, bt.rockAmp * Math.pow(0.985, dt * 60));
        bt.rot = Math.sin(bt.rockPhase) * bt.rockAmp + br.rockAngle * 0.75;
      } else if (bt.rockAmp > 0.002) {
        bt.rockPhase += dt * 10.5;
        bt.rockAmp *= Math.pow(0.90, dt * 60);
        bt.rot = Math.sin(bt.rockPhase) * bt.rockAmp + br.rockAngle * 0.75;
      } else {
        bt.rot = br.rockAngle * 0.75;
      }
    } else if (bt.state === 'falling' || bt.state === 'fallen') {
      const beingDragged = canyon.drag.target === 'bottle';
      if (!beingDragged) {
        bt.vh -= 860 * dt;
        bt.h += bt.vh * dt;
        bt.x += bt.vx * dt;
        bt.deckY += bt.vyDeck * dt;
        bt.rot += bt.rotVel * dt;
      }

      if (bt.h <= 0) {
        bt.h = 0;
        if (bt.state === 'falling') {
          bt.state = 'fallen';
          for (let s = 0; s < 6; s++) {
            bt.splashes.push({
              x: bt.x, y: bt.deckY - 4,
              vx: (Math.random() - 0.5) * 95, vy: -(45 + Math.random() * 55),
              r: 1.8 + Math.random() * 2.4, life: 1.0
            });
          }
          if (typeof Sound !== 'undefined' && Sound.playBottleClink) Sound.playBottleClink(false);
        }
        if (!beingDragged && bt.vh < -55) {
          bt.vh = -bt.vh * 0.36;
          bt.vx *= 0.74;
          bt.vyDeck *= 0.74;
          bt.rotVel *= 0.68;
        } else {
          bt.vh = 0;
          // Round cylindrical glass bottle rolls smoothly with low rolling resistance & subtle tapered-neck curvature!
          const speed = Math.hypot(bt.vx, bt.vyDeck);
          if (speed > 3.0) {
            const rollDir = bt.vx >= 0 ? 1 : -1;
            const curveRate = rollDir * 0.36 * dt;
            const cosC = Math.cos(curveRate), sinC = Math.sin(curveRate);
            const nvx = bt.vx * cosC - bt.vyDeck * sinC;
            const nvy = bt.vx * sinC + bt.vyDeck * cosC;
            bt.vx = nvx;
            bt.vyDeck = nvy;
            bt.rollSpin += (speed * rollDir * dt) / Math.max(5, L.bottle.w * 0.42);
            const rollFric = Math.pow(0.955, dt * 60); // Smooth cylindrical rolling on floorboards!
            bt.vx *= rollFric;
            bt.vyDeck *= rollFric;
            const tgtSide = (bt.rot >= 0 ? Math.PI * 0.5 : -Math.PI * 0.5) + Math.sin(bt.rollSpin * 0.45) * 0.14;
            bt.rot += (tgtSide - bt.rot) * Math.min(1, dt * 6.5);
            bt.rotVel *= Math.pow(0.82, dt * 60);
          } else {
            bt.vx = 0; bt.vyDeck = 0; bt.rotVel = 0;
            const tgtSide = bt.rot >= 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
            bt.rot += (tgtSide - bt.rot) * Math.min(1, dt * 5);
          }
        }
      }

      resolveFloorCollisions(bt, L, L.bottle.h * 0.32, 0.54, () => {
        bt.rotVel += (Math.random() - 0.5) * 6.0;
        if (typeof Sound !== 'undefined' && Sound.playBottleClink) Sound.playBottleClink(false);
      });

      // Fireplace heat check: round Chili Bottle darkens/scorches and then POPS -> new bottle spawns on barrel!
      if (bt.state === 'fallen' && isInFireplaceHeatZone(bt.x, bt.deckY, L)) {
        bt.scorch = Math.min(1, bt.scorch + dt / 1.85);
        // Sizzling pressure wisps while overheating near hearth
        if (bt.scorch > 0.25 && Math.random() < dt * (8 + bt.scorch * 14)) {
          canyon.coyote.dusts.push({
            x: bt.x + (Math.random() - 0.5) * 14, y: bt.deckY - 9,
            vx: (Math.random() - 0.5) * 16, vy: -(22 + Math.random() * 20),
            r: 5 + bt.scorch * 5, life: 0.72
          });
        }
        if (bt.scorch >= 1.0) {
          popOverheatedBottle(L);
        }
      } else {
        bt.scorch = Math.max(0, bt.scorch - dt * 0.28);
      }
    } else if (bt.state === 'popped') {
      bt.popTimer -= dt;
      if (bt.popTimer <= 0) {
        respawnBottle(L);
      }
    }

    for (let i = bt.splashes.length - 1; i >= 0; i--) {
      const sp = bt.splashes[i];
      sp.life -= dt * 1.8;
      if (sp.life <= 0) { bt.splashes.splice(i, 1); continue; }
      sp.vy += 280 * dt; sp.x += sp.vx * dt; sp.y += sp.vy * dt;
    }
    for (let i = bt.shards.length - 1; i >= 0; i--) {
      const sh = bt.shards[i];
      sh.life -= dt * 1.25;
      if (sh.life <= 0) { bt.shards.splice(i, 1); continue; }
      sh.vy += 380 * dt;
      sh.x += sh.vx * dt;
      sh.y += sh.vy * dt;
      sh.rot += sh.vrot * dt;
      if (sh.y > L.floorFrontY) { sh.y = L.floorFrontY; sh.vy = -Math.abs(sh.vy) * 0.32; sh.vx *= 0.7; }
    }

    // ---- STEP LAYER 11: STRICTLY FLOOR-GROUNDED CUTE COYOTE PUP ----
    const cy = canyon.coyote;
    if (cy.lassoCd > 0) cy.lassoCd = Math.max(0, cy.lassoCd - dt);
    if (cy.bottleCd > 0) cy.bottleCd = Math.max(0, cy.bottleCd - dt);

    const COYOTE_ROUTE = [
      { nx: 0.30, deckFrac: 0.68, tag: 'lasso' },
      { nx: 0.60, deckFrac: 0.80, tag: 'fire' },
      { nx: 0.44, deckFrac: 0.68, tag: 'mid' },
      { nx: 0.25, deckFrac: 0.60, tag: 'barrel' },
      { nx: 0.128, deckFrac: 0.78, tag: 'home' }
    ];

    if (cy.mode === 'sleep') {
      cy.vxPx = 0; cy.vyPx = 0;
      cy.zzzAcc += dt * 0.72;
      if (cy.zzzAcc >= 1 && cy.zzzs.length < 4) {
        cy.zzzAcc -= 1;
        cy.zzzs.push({
          x: cy.nx * W + 16, y: L.floorY(cy.deckFrac) - 34,
          vx: 9 + Math.random() * 8, vy: -(18 + Math.random() * 10),
          age: 0, maxAge: 2.2, sz: 9 + Math.random() * 5
        });
      }
    } else if (cy.mode === 'run') {
      cy.runTimer -= dt;
      if (cy.barrelPause > 0) {
        cy.barrelPause -= dt;
        cy.runPhase += dt * 12;
        cy.vxPx = 0; cy.vyPx = 0;
      } else {
        const wp = COYOTE_ROUTE[Math.min(cy.wayIdx, COYOTE_ROUTE.length - 1)];
        let tgtX = wp.nx * W;
        let tgtY = L.floorY(wp.deckFrac);
        // Playful live targeting: steer to roll a fallen chili bottle or push a flat lasso on the floor!
        if ((cy.wayIdx === 1 || cy.wayIdx === 2) && bt.state === 'fallen' && cy.bottleCd <= 0) {
          tgtX = Math.max(L.deckLeftX + 24, Math.min(L.obstacles.fireplace.left - 18, bt.x));
          tgtY = Math.max(L.floorY(0.28), Math.min(L.floorY(0.82), bt.deckY));
        } else if (cy.wayIdx === 0 && ls.state === 'flat' && cy.lassoCd <= 0) {
          tgtX = Math.max(L.deckLeftX + 24, Math.min(L.obstacles.fireplace.left - 18, ls.x));
          tgtY = Math.max(L.floorY(0.28), Math.min(L.floorY(0.82), ls.deckY));
        }

        const curX = cy.nx * W;
        const curY = L.floorY(cy.deckFrac);
        const dx = tgtX - curX;
        const dy = tgtY - curY;
        const dist = Math.hypot(dx, dy);
        const spd = 200;

        if (dist <= 7) {
          cy.nx = tgtX / W;
          cy.deckFrac = Math.max(0.24, Math.min(0.84, (tgtY - L.floorBackY) / L.floorSpan));
          if (wp.tag === 'barrel' && !cy.hitBarrelThisRun) {
            cy.hitBarrelThisRun = true;
            cy.barrelPause = 0.50;
            cy.facing = -1;
            bumpBarrel(1.20, -1);
            for (let k = 0; k < 3; k++) {
              cy.hearts.push({
                x: L.barrel.cx + (Math.random() - 0.5) * 24,
                y: L.barrel.cy - 28,
                vx: (Math.random() - 0.5) * 20, vy: -30 - Math.random() * 16,
                sz: 5.5 + Math.random() * 3, life: 1.0, col: '#ffd86b'
              });
            }
          }
          cy.wayIdx += 1;
          if (cy.wayIdx >= COYOTE_ROUTE.length || cy.runTimer <= 0) {
            cy.mode = 'sit';
            cy.sitTimer = 2.6;
            cy.facing = 1;
            cy.vxPx = 0; cy.vyPx = 0;
          }
        } else {
          const frac = Math.min(1, (spd * dt) / dist);
          const stepX = dx * frac, stepY = dy * frac;
          cy.vxPx = stepX / Math.max(0.001, dt);
          cy.vyPx = stepY / Math.max(0.001, dt);
          cy.nx = (curX + stepX) / W;
          cy.deckFrac = Math.max(0.24, Math.min(0.84, (curY + stepY - L.floorBackY) / L.floorSpan));
          cy.facing = dx >= 0 ? 1 : -1;
          cy.runPhase += dt * 19;
          if (Math.random() < dt * 14 && cy.dusts.length < 18) {
            cy.dusts.push({
              x: cy.nx * W - cy.facing * 14,
              y: L.floorY(cy.deckFrac) - 2,
              vx: -cy.facing * (24 + Math.random() * 24),
              vy: -(10 + Math.random() * 14),
              r: 6 + Math.random() * 6,
              life: 1.0
            });
          }
        }

        const cyPxX = cy.nx * W;
        const cyPxY = L.floorY(cy.deckFrac);

        // 1. Knock over leaning Lasso OR shove already-flat Lasso sliding across the wooden planks!
        if (cy.lassoCd <= 0 && (ls.state === 'leaning' || ls.state === 'flat') && Math.hypot(cyPxX - ls.x, cyPxY - ls.deckY) < 42) {
          cy.lassoCd = 0.72;
          knockLasso(cy.facing, 1.15, cy.vyPx * 0.25 + 12);
        }
        // 2. Roll/kick Fallen Chili Glass Bottle across the wooden planks!
        if (cy.bottleCd <= 0 && bt.state === 'fallen' && Math.hypot(cyPxX - bt.x, cyPxY - bt.deckY) < 42) {
          cy.bottleCd = 0.72;
          kickFallenBottle(cy.facing, cy.vyPx, 1.15);
        }
        // 3. Aerodynamic wake draft when sprinting near stone fireplace!
        if (Math.abs(cyPxX - fp.fireCx) < 115) {
          fire.draftX += cy.vxPx * 0.22 * dt * 10;
          fire.draftTurb = Math.min(2.0, fire.draftTurb + 2.8 * dt);
        }
      }
    } else if (cy.mode === 'sit') {
      cy.vxPx = 0; cy.vyPx = 0;
      cy.sitTimer -= dt;
      if (cy.sitTimer <= 0) {
        cy.mode = 'sleep';
        cy.nx = 0.128;
        cy.deckFrac = 0.78;
        cy.facing = 1;
      }
    }

    for (let i = cy.zzzs.length - 1; i >= 0; i--) {
      const z = cy.zzzs[i];
      z.age += dt;
      if (z.age >= z.maxAge) { cy.zzzs.splice(i, 1); continue; }
      z.x += (z.vx + Math.sin(nowSec * 2.8 + i) * 6) * dt;
      z.y += z.vy * dt;
    }
    for (let i = cy.hearts.length - 1; i >= 0; i--) {
      const h = cy.hearts[i];
      h.life -= dt * 0.85;
      if (h.life <= 0) { cy.hearts.splice(i, 1); continue; }
      h.x += h.vx * dt; h.y += h.vy * dt;
    }
    for (let i = cy.dusts.length - 1; i >= 0; i--) {
      const d = cy.dusts[i];
      d.life -= dt * 1.9;
      if (d.life <= 0) { cy.dusts.splice(i, 1); continue; }
      d.x += d.vx * dt; d.y += d.vy * dt; d.r += 14 * dt;
    }

    // ==================== DRAW ALL 11 3D LAYERS STRICTLY BACK-TO-FRONT ====================
    cCtx.clearRect(0, 0, W, H);

    // ---- LAYER 1: RADIANT WARM ORANGE SUNSET SKY (depth 0.14) ----
    {
      const ox = -parX * 0.14, oy = -parY * 0.14;
      const pad = 12;
      drawSpr(chipImages.canyonSky, ox - pad, oy - pad, W + pad * 2, H + pad * 2);
      if (isNight) {
        cCtx.fillStyle = gradCache.nSky;
        cCtx.fillRect(0, 0, W, H * 0.62);
      } else {
        // Joyful radiant golden-orange sunset lift matching user reference!
        cCtx.fillStyle = gradCache.dWarm;
        cCtx.fillRect(0, H * 0.18, W, H * 0.44);

        // Brilliant glowing setting sun dome peeking over the canyon horizon!
        if (!perfState.lite) {
          cCtx.save();
          cCtx.globalCompositeOperation = 'lighter';
          cCtx.globalAlpha = 0.88;
          drawSpr(baked.sunsetSun, W * 0.50 - W * 0.46 + ox, H * 0.435 - W * 0.36 + oy, W * 0.92, W * 0.72);
          cCtx.restore();
        }
      }
      cCtx.save();
      for (let i = 0; i < 20; i++) {
        const sx = ((i * 73 + 29) % 94 + 3) * 0.01 * W + ox;
        const sy = ((i * 41 + 13) % 24 + 3) * 0.01 * H + oy;
        const tw = 0.28 + 0.72 * Math.pow(0.5 + 0.5 * Math.sin(nowSec * (1.8 + (i % 4) * 0.5) + i * 2.1), 2);
        cCtx.globalAlpha = tw * (isNight ? 0.96 : 0.34);
        cCtx.fillStyle = '#fff5dc';
        cCtx.beginPath();
        cCtx.arc(sx, sy, (isNight ? 1.15 : 0.9) + (i % 2) * 0.55, 0, Math.PI * 2);
        cCtx.fill();
      }
      cCtx.restore();
    }

    // ---- LAYER 2: CANYON MESAS + DESERT WIND & CANYON-FLOOR TUMBLEWEEDS (depth 0.40) ----
    {
      const ox = -parX * 0.40, oy = -parY * 0.40;
      const pad = 18;
      drawSpr(chipImages.canyonMesa, ox - pad, oy + H * 0.012, W + pad * 2, H * 0.988 + pad);
      if (isNight) {
        cCtx.fillStyle = 'rgba(20, 12, 24, 0.26)';
        cCtx.fillRect(0, H * 0.25, W, H * 0.46);
      } else {
        // Warm golden-amber sunlight bath across the red-rock canyon mesas & desert floor!
        cCtx.save();
        cCtx.globalCompositeOperation = 'lighter';
        cCtx.globalAlpha = 0.24;
        drawSpr(baked.sunsetSun, W * 0.50 - W * 0.56 + ox, H * 0.48 - W * 0.34 + oy, W * 1.12, W * 0.68);
        cCtx.restore();
      }

      if (w.strength > 0.02 || w.tumbleweeds.length > 0 || w.streaks.length > 0) {
        cCtx.save();
        if (w.strength > 0.02) {
          cCtx.globalAlpha = Math.min(1, w.strength);
          cCtx.fillStyle = isNight ? gradCache.dustHazeNight : gradCache.dustHazeDay;
          cCtx.fillRect(0, H * 0.28, W, H * 0.30);
          cCtx.globalAlpha = 1;
        }
        cCtx.lineCap = 'round';
        cCtx.strokeStyle = 'rgba(255, 228, 180, 0.85)';
        const wFactor = Math.max(0.3, w.strength);
        for (let i = 0; i < w.streaks.length; i++) {
          const st = w.streaks[i];
          cCtx.globalAlpha = st.alpha * wFactor * 0.72;
          cCtx.lineWidth = st.thick;
          cCtx.beginPath();
          cCtx.moveTo(st.x + ox, st.y + oy);
          cCtx.quadraticCurveTo(st.x + st.len * 0.5 + ox, st.y + Math.sin(nowSec * 5 + st.wave) * 5 + oy, st.x + st.len + ox, st.y + oy);
          cCtx.stroke();
        }
        cCtx.globalAlpha = 1;
        for (let i = 0; i < w.tumbleweeds.length; i++) {
          const tw = w.tumbleweeds[i];
          const tx = tw.x + ox, ty = tw.y + oy;
          cCtx.save();
          cCtx.globalAlpha = 0.38 * Math.max(0.3, 1 - (tw.groundY - tw.y) / 48);
          drawSpr(baked.softShadow, tx - tw.sz * 0.46, tw.groundY + oy - tw.sz * 0.10, tw.sz * 0.92, tw.sz * 0.22);
          cCtx.restore();
          cCtx.save();
          cCtx.translate(tx, ty - tw.sz * 0.44);
          cCtx.rotate(tw.rot);
          cCtx.globalAlpha = isNight ? 0.86 : 0.98;
          drawSpr(baked.tumbleweed, -tw.sz * 0.5, -tw.sz * 0.5, tw.sz, tw.sz);
          cCtx.restore();
        }
        cCtx.restore();
      }
    }

    // ---- LAYER 3: VERANDA FRAME ONLY (depth 0.86) ----
    const fOx = -parX * 0.86, fOy = -parY * 0.86;
    {
      const pad = 16;
      drawSpr(chipImages.canyonVeranda, fOx - pad, fOy + L.verandaShiftY - pad, W + pad * 2, H + pad * 2);
      if (isNight) {
        cCtx.fillStyle = 'rgba(18, 10, 14, 0.22)';
        cCtx.fillRect(0, 0, W, L.floorBackY + 4);
      } else {
        // Warm golden sunset rim warmth across veranda timber & railings
        cCtx.save();
        cCtx.globalCompositeOperation = 'lighter';
        cCtx.globalAlpha = 0.14;
        cCtx.fillStyle = '#ff9234';
        cCtx.fillRect(0, 0, W, L.floorBackY + 4);
        cCtx.restore();
      }
    }

    // ---- LAYER 4: SEPARATE WOODEN PLANK FLOOR LAYER + SHADOW & FIRELIGHT PASS (depth 0.98) ----
    const pOx = -parX * 0.98, pOy = -parY * 0.98;
    {
      const pad = 16;
      drawSpr(chipImages.canyonFloor, pOx - pad, pOy + L.verandaShiftY - pad, W + pad * 2, H + pad * 2 + 28);
      if (isNight) {
        cCtx.fillStyle = 'rgba(16, 8, 12, 0.24)';
        cCtx.fillRect(0, L.floorBackY - 4, W, H - L.floorBackY + 8);
      } else {
        // Warm sunlit golden-orange wood plank reflection across the foreground veranda floor!
        cCtx.save();
        cCtx.globalCompositeOperation = 'lighter';
        cCtx.globalAlpha = 0.24;
        drawSpr(baked.warmGlow, W * 0.50 - 210 + pOx, L.floorBackY - 12 + pOy, 420, 175);
        cCtx.restore();
      }

      // Soft railing-baseboard ambient occlusion shadow strip right where the back railing meets the floor planks
      cCtx.save();
      cCtx.translate(0, pOy);
      cCtx.fillStyle = gradCache.railAO;
      cCtx.fillRect(0, L.floorBackY - 2, W, 28);
      cCtx.restore();

      // Live flickering warm firelight pool cast directly across the wooden floor planks!
      cCtx.save();
      cCtx.globalCompositeOperation = 'lighter';
      cCtx.globalAlpha = (isNight ? 0.58 : 0.36) * fire.intensity;
      drawSpr(baked.warmGlow, fp.fireCx - 165 + pOx, fp.footY - 62 + pOy, 290, 145);
      cCtx.globalAlpha = (isNight ? 0.44 : 0.26) * fire.intensity;
      drawSpr(baked.fireFlame, fp.fireCx - 74 + pOx, fp.footY - 26 + pOy, 130, 56);
      cCtx.restore();

      // ---- GROUNDED FLOOR CONTACT AMBIENT OCCLUSION SHADOWS (STRICTLY ON LAYER 4 PLANKS!) ----
      cCtx.save();
      cCtx.globalAlpha = 0.88;
      drawSpr(baked.contactAO, fp.x - 10 + pOx, fp.footY - fp.h * 0.20 + pOy, fp.w * 1.12, fp.h * 0.27);
      cCtx.globalAlpha = 0.44;
      drawSpr(baked.softShadow, fp.x - 28 + pOx, fp.footY - fp.h * 0.14 + pOy, fp.w * 1.24, fp.h * 0.24);

      const brG = L.barrel;
      const brShiftX = Math.sin(br.rockAngle) * 5;
      cCtx.globalAlpha = 0.86;
      drawSpr(baked.contactAO, brG.cx - brG.w * 0.54 + brShiftX + pOx, brG.footY - 12 + pOy, brG.w * 1.08, 22);
      cCtx.globalAlpha = 0.42;
      drawSpr(baked.softShadow, brG.cx - brG.w * 0.66 + brShiftX + pOx, brG.footY - 14 + pOy, brG.w * 1.32, 30);

      // Lasso floor contact shadow (fades out as it burns to ash!)
      const lsAlphaFade = ls.state === 'burning' ? Math.max(0, 1 - ls.burnProgress) : ls.respawnPop;
      if (lsAlphaFade > 0.02) {
        const lsHScale = Math.max(0.45, 1 - ls.h / 110);
        const lsWSh = ls.state === 'leaning' ? L.lasso.w * 0.96 : L.lasso.w * (0.98 + 0.18 * Math.sin(ls.tipAngle));
        cCtx.globalAlpha = (ls.state === 'leaning' ? 0.78 : 0.68) * lsHScale * lsAlphaFade;
        drawSpr(baked.contactAO, ls.x - lsWSh * 0.50 + pOx, ls.deckY - 9 + pOy, lsWSh, 18 * lsHScale);
      }

      // Fallen / Falling Chili Bottle floor contact shadow
      if (bt.state === 'falling' || bt.state === 'fallen') {
        const btHScale = Math.max(0.35, 1 - bt.h / 140);
        const btShW = L.bottle.h * 0.92 * btHScale;
        cCtx.globalAlpha = 0.72 * btHScale;
        drawSpr(baked.contactAO, bt.x - btShW * 0.5 + pOx, bt.deckY - 7 + pOy, btShW, 14 * btHScale);
      }

      // Coyote Pup grounded paw/belly contact shadow
      const cyPxX = cy.nx * W;
      const cyFootY = L.floorY(cy.deckFrac);
      const cyDepthScale = (0.92 + cy.deckFrac * 0.14) * Math.min(1.06, Math.max(0.84, W / 410));
      const runHop = cy.mode === 'run' ? Math.abs(Math.sin(cy.runPhase)) * 10.0 : 0;
      const hopAtten = Math.max(0.42, 1 - runHop / 26);
      const shW = (cy.mode === 'sleep' ? 98 : (cy.mode === 'run' ? 96 : 74)) * cyDepthScale;
      cCtx.globalAlpha = (isNight ? 0.88 : 0.78) * hopAtten;
      drawSpr(baked.contactAO, cyPxX - shW * 0.50 + pOx, cyFootY - 11 * cyDepthScale + pOy, shW, 20 * cyDepthScale);
      cCtx.globalAlpha = 0.36 * hopAtten;
      drawSpr(baked.softShadow, cyPxX - shW * 0.60 + pOx, cyFootY - 12 * cyDepthScale + pOy, shW * 1.20, 26 * cyDepthScale);
      cCtx.restore();
    }

    // ---- LAYER 5: SINGLE SWINGING STRING LIGHTS / EDISON BULBS (SYNCED 1:1 WITH HDR OVERLAY!) ----
    {
      const wire = computeBulbGeometry(L, nowSec, fOx, fOy);
      cCtx.save();
      cCtx.strokeStyle = 'rgba(26, 14, 8, 0.90)';
      cCtx.lineWidth = 2.0;
      cCtx.beginPath();
      cCtx.moveTo(wire.x0, wire.y0);
      cCtx.quadraticCurveTo(wire.cxM, wire.cyM, wire.x1, wire.y1);
      cCtx.stroke();

      for (let i = 0; i < canyon.bulbs.length; i++) {
        const b = canyon.bulbs[i];
        const bx = b.screenX, by = b.screenY;

        cCtx.strokeStyle = '#24140c';
        cCtx.lineWidth = 1.6;
        cCtx.beginPath(); cCtx.moveTo(b.ax, b.ay); cCtx.lineTo(bx, by - 3); cCtx.stroke();

        const pulse = 0.88 + 0.12 * Math.sin(nowSec * 3.1 + b.phase);
        cCtx.save();
        cCtx.globalCompositeOperation = 'lighter';
        cCtx.globalAlpha = (isNight ? 0.86 : 0.58) * pulse;
        drawSpr(baked.warmGlow, bx - 25, by - 25, 50, 50);
        cCtx.restore();

        cCtx.save();
        cCtx.translate(bx, by);
        cCtx.rotate(b.ang);
        cCtx.fillStyle = '#302016';
        cCtx.fillRect(-2.4, -4.5, 4.8, 3.6);
        cCtx.fillStyle = '#ffe59c';
        cCtx.beginPath(); cCtx.ellipse(0, 2.2, 4.2, 5.2, 0, 0, Math.PI * 2); cCtx.fill();
        cCtx.fillStyle = '#ffffff';
        cCtx.beginPath(); cCtx.arc(0, 1.5, 2.0, 0, Math.PI * 2); cCtx.fill();
        cCtx.restore();
      }
      cCtx.restore();
    }

    // ---- LAYER 6: STONE FIREPLACE + REAL BUOYANT-TURBULENCE FIRE PHYSICS ----
    {
      const fx = fp.x + pOx, fy = fp.y + pOy;
      drawSpr(chipImages.canyonFireplace, fx, fy, fp.w, fp.h);

      cCtx.save();
      cCtx.globalAlpha = 0.38;
      drawSpr(baked.contactAO, fx + fp.w * 0.04, fy + fp.h * 0.88, fp.w * 0.94, fp.h * 0.14);
      cCtx.restore();

      const fCx = fp.fireCx + pOx, fBy = fp.fireBaseY + pOy;
      cCtx.save();
      for (let i = 0; i < fire.parcels.length; i++) {
        const p = fire.parcels[i];
        if (p.temp > 0.24) continue;
        const rad = p.sz * 1.15;
        cCtx.globalAlpha = (0.24 - p.temp) * 1.4;
        drawSpr(baked.smokeWisp, p.x + pOx - rad, p.y + pOy - rad, rad * 2, rad * 2);
      }

      cCtx.globalCompositeOperation = 'lighter';
      cCtx.globalAlpha = 0.54 * fire.intensity;
      drawSpr(baked.fireEmber, fCx - fp.fireArchW * 0.62, fBy - fp.fireArchH * 0.72, fp.fireArchW * 1.24, fp.fireArchH * 0.92);

      for (let i = 0; i < fire.parcels.length; i++) {
        const p = fire.parcels[i];
        if (p.temp <= 0.10) continue;
        const stretchY = 1.25 + p.temp * 0.65;
        const rw = p.sz * (0.45 + p.temp * 0.65);
        const rh = rw * stretchY;
        const px = p.x + pOx, py = p.y + pOy;
        const velAng = Math.max(-0.55, Math.min(0.55, p.vx / Math.max(36, Math.abs(p.vy) + 28)));
        cCtx.save();
        cCtx.translate(px, py);
        cCtx.rotate(velAng);
        if (p.temp > 0.66) {
          cCtx.globalAlpha = Math.min(0.92, p.temp * 0.96);
          drawSpr(baked.fireCore, -rw * 0.72, -rh * 0.76, rw * 1.44, rh * 1.44);
        } else if (p.temp > 0.34) {
          cCtx.globalAlpha = Math.min(0.84, p.temp * 1.15);
          drawSpr(baked.fireFlame, -rw, -rh, rw * 2, rh * 2);
        } else {
          cCtx.globalAlpha = p.temp * 1.65;
          drawSpr(baked.fireEmber, -rw * 1.05, -rh * 1.05, rw * 2.1, rh * 2.1);
        }
        cCtx.restore();
      }

      for (let i = 0; i < fire.sparks.length; i++) {
        const sp = fire.sparks[i];
        cCtx.globalAlpha = sp.life * 0.94;
        cCtx.fillStyle = sp.life > 0.55 ? '#fff3a8' : '#ff6818';
        cCtx.beginPath();
        cCtx.arc(sp.x + pOx, sp.y + pOy, sp.r, 0, Math.PI * 2);
        cCtx.fill();
      }
      cCtx.restore();

      const gx = fp.grateCx + pOx, gy = fp.grateY + pOy;
      cCtx.save();
      cCtx.fillStyle = 'rgba(24, 18, 16, 0.88)';
      cCtx.beginPath();
      cCtx.ellipse(gx, gy + 2, fp.grateW * 0.56, 5.5, 0, 0, Math.PI * 2);
      cCtx.fill();
      cCtx.globalCompositeOperation = 'lighter';
      cCtx.globalAlpha = 0.66 * fire.intensity;
      drawSpr(baked.fireEmber, gx - fp.grateW * 0.68, gy - 12, fp.grateW * 1.36, 26);
      for (let i = 0; i < fire.grateLicks.length; i++) {
        const g = fire.grateLicks[i];
        const r = g.sz * (0.55 + g.temp * 0.55);
        cCtx.globalAlpha = g.temp * 0.78;
        drawSpr(g.temp > 0.55 ? baked.fireCore : baked.fireFlame, g.x + pOx - r, g.y + pOy - r * 1.1, r * 2, r * 1.8);
      }
      cCtx.restore();
    }

    // ---- LAYER 7: CAST-IRON KETTLE + SEPARATE SLIDING LID + VOLUMETRIC STEAM ----
    {
      const kg = L.kettle;
      // Kettle ONLY rattles when boiling (which ONLY occurs while lid is closed!)
      const rattleX = kt.boiling ? Math.sin(kt.rattlePhase) * 1.4 : 0;
      const rattleY = kt.boiling ? Math.abs(Math.cos(kt.rattlePhase * 1.3)) * -1.1 : 0;
      const kx = kg.x + pOx + rattleX, ky = kg.y + pOy + rattleY;

      cCtx.save();
      cCtx.globalAlpha = 0.68;
      drawSpr(baked.contactAO, kx + kg.w * 0.14, ky + kg.h * 0.86, kg.w * 0.78, kg.h * 0.18);
      cCtx.restore();

      drawSpr(chipImages.canyonKettle, kx, ky, kg.w, kg.h);

      cCtx.save();
      cCtx.globalCompositeOperation = 'lighter';
      cCtx.globalAlpha = 0.30 * fire.intensity;
      drawSpr(baked.fireFlame, kx + kg.w * 0.18, ky + kg.h * 0.66, kg.w * 0.68, kg.h * 0.34);
      cCtx.restore();

      if (kt.steams.length > 0) {
        cCtx.save();
        for (let i = 0; i < kt.steams.length; i++) {
          const st = kt.steams[i];
          const p = st.age / st.maxAge;
          const rad = st.r + st.grow * p;
          cCtx.globalAlpha = Math.sin(p * Math.PI) * (isNight ? 0.56 : 0.64);
          drawSpr(baked.steamPuff, st.x + pOx - rad, st.y + pOy - rad, rad * 2, rad * 2);
        }
        cCtx.restore();
      }

      const lidW = kg.w * 0.56;
      const lidH = lidW * (102 / 150);
      const boilJitterY = (kt.boiling && !kt.lidOpen) ? Math.abs(Math.sin(kt.rattlePhase * 0.85)) * -2.6 : 0;
      const slideX = -kt.lidOpenAmt * kg.w * 0.26;
      const slideY = -kt.lidOpenAmt * kg.h * 0.16 + boilJitterY;
      const lidRot = -kt.lidOpenAmt * 0.40 + ((kt.boiling && !kt.lidOpen) ? Math.sin(kt.rattlePhase) * 0.06 : 0);
      cCtx.save();
      cCtx.translate(kx + kg.w * 0.56 + slideX, ky + kg.h * 0.42 + slideY);
      cCtx.rotate(lidRot);
      drawSpr(chipImages.canyonKettleLid, -lidW * 0.5, -lidH * 0.5, lidW, lidH);
      cCtx.restore();
    }

    // ---- LAYER 8: HEAVY OAK WOODEN BARREL ----
    {
      const bg = L.barrel;
      const pivotSide = br.rockAngle >= 0 ? 1 : -1;
      const pivotOffX = pivotSide * bg.rimHalfW;
      cCtx.save();
      cCtx.translate(bg.cx + pivotOffX + pOx, bg.footY + pOy);
      cCtx.rotate(br.rockAngle);
      drawSpr(chipImages.canyonBarrel, -bg.w * 0.5 - pivotOffX, -bg.h, bg.w, bg.h);
      cCtx.restore();
    }

    // ---- DEPTH-SORTED FLOOR PROPS (LAYERS 9, 10 & 11) ----
    const drawLassoProp = () => {
      const lg = L.lasso;
      const lx = ls.x + pOx;
      const ly = ls.deckY - ls.h + pOy;
      const pop = ls.respawnPop < 1 ? (0.4 + 0.6 * Math.sin(ls.respawnPop * Math.PI * 0.5)) : 1;

      cCtx.save();
      if (ls.state === 'leaning') {
        cCtx.translate(lx, ly);
        cCtx.scale(pop, pop);
        drawSpr(chipImages.canyonLasso, -lg.w * 0.5, -lg.h, lg.w, lg.h);
      } else {
        const flatSquash = 0.40 + 0.60 * Math.cos(Math.min(Math.PI * 0.5, ls.tipAngle));
        const burnShrink = ls.state === 'burning' ? Math.max(0.18, 1 - ls.burnProgress * 0.82) : 1;
        const burnAlpha = ls.state === 'burning' ? Math.max(0, 1 - Math.pow(ls.burnProgress, 1.5)) : 1;
        cCtx.globalAlpha = burnAlpha;
        cCtx.translate(lx, ly - lg.h * 0.5 * flatSquash);
        cCtx.scale((1.0 + 0.14 * Math.sin(ls.tipAngle)) * burnShrink, flatSquash * burnShrink);
        cCtx.rotate(ls.spinAngle);
        // Darken charred hemp rope progressively using GPU-fast source-atop tint (ZERO slow cCtx.filter readbacks!)
        const charAmt = ls.state === 'burning' ? Math.min(0.95, 0.35 + ls.burnProgress * 0.65) : ls.heat * 0.35;
        drawDarkTintedSpr(chipImages.canyonLasso, -lg.w * 0.5, -lg.h * 0.5, lg.w, lg.h, charAmt * 0.80);
      }
      cCtx.restore();

      // Active burning flames, glowing embers & rising ash smoke on burning lasso!
      if (ls.burnFlames.length > 0) {
        cCtx.save();
        for (const bf of ls.burnFlames) {
          cCtx.globalCompositeOperation = bf.smoke ? 'source-over' : 'lighter';
          cCtx.globalAlpha = bf.life * (bf.smoke ? 0.55 : 0.90);
          const spr = bf.smoke ? baked.smokeWisp : (bf.life > 0.55 ? baked.fireCore : baked.fireFlame);
          drawSpr(spr, bf.x + pOx - bf.r, bf.y + pOy - bf.r * 1.25, bf.r * 2, bf.r * 2.4);
        }
        cCtx.restore();
      }
    };

    const drawBottleProp = () => {
      const btg = L.bottle;
      const pop = bt.respawnPop < 1 ? (0.4 + 0.6 * Math.sin(bt.respawnPop * Math.PI * 0.5)) : 1;
      if (bt.state === 'standing') {
        const pivotSide = br.rockAngle >= 0 ? 1 : -1;
        const pivX = L.barrel.cx + pivotSide * L.barrel.rimHalfW;
        const pivY = L.barrel.footY;
        const rx = btg.cx - pivX, ry = btg.botY - pivY;
        const cosB = Math.cos(br.rockAngle), sinB = Math.sin(br.rockAngle);
        const bx = pivX + rx * cosB - ry * sinB + pOx;
        const by = pivY + rx * sinB + ry * cosB + pOy;

        cCtx.save();
        cCtx.globalAlpha = 0.72 * pop;
        drawSpr(baked.contactAO, bx - btg.w * 0.66, by - 5, btg.w * 1.32, 11);
        cCtx.restore();

        cCtx.save();
        cCtx.translate(bx, by);
        cCtx.scale(pop, pop);
        cCtx.rotate(bt.rot);
        drawSpr(chipImages.canyonBottle, -btg.w * 0.5, -btg.h, btg.w, btg.h);
        cCtx.restore();
      } else if (bt.state === 'falling' || bt.state === 'fallen') {
        const depthT = Math.max(0, Math.min(1, (bt.deckY - L.floorBackY) / L.floorSpan));
        const pScale = 0.94 + depthT * 0.12;
        // Overheating pressure tremor right before popping near fireplace!
        const jitterX = bt.scorch > 0.30 ? Math.sin(nowSec * 52) * bt.scorch * 2.6 : 0;
        const jitterY = bt.scorch > 0.30 ? Math.cos(nowSec * 46) * bt.scorch * 1.8 : 0;
        const bx = bt.x + pOx + jitterX;
        const by = bt.deckY - bt.h - 4 + pOy + jitterY;
        cCtx.save();
        cCtx.translate(bx, by);
        cCtx.scale(pScale * (1 + bt.scorch * 0.08), pScale * (1 + bt.scorch * 0.06));
        cCtx.rotate(bt.rot);
        // Visibly darkens/scorches as glass heats up near the fireplace (GPU-fast source-atop tint!)
        drawDarkTintedSpr(chipImages.canyonBottle, -btg.w * 0.5, -btg.h * 0.5, btg.w, btg.h, bt.scorch * 0.66);
        // Subtle cylindrical rolling highlight bar gliding across the round glass bottle as it rolls!
        const sheenShift = Math.sin(bt.rollSpin) * btg.w * 0.28;
        cCtx.globalAlpha = 0.26 * (1 - bt.scorch * 0.7);
        cCtx.fillStyle = '#fff5e0';
        cCtx.fillRect(sheenShift - 1.5, -btg.h * 0.24, 3.0, btg.h * 0.54);
        cCtx.restore();
      }

      if (bt.splashes.length > 0) {
        cCtx.save();
        for (const sp of bt.splashes) {
          cCtx.globalAlpha = sp.life * 0.85;
          cCtx.fillStyle = '#d41d0f';
          cCtx.beginPath(); cCtx.arc(sp.x + pOx, sp.y + pOy, sp.r, 0, Math.PI * 2); cCtx.fill();
        }
        cCtx.restore();
      }
      if (bt.shards.length > 0) {
        cCtx.save();
        for (const sh of bt.shards) {
          cCtx.globalAlpha = sh.life;
          cCtx.save();
          cCtx.translate(sh.x + pOx, sh.y + pOy);
          cCtx.rotate(sh.rot);
          cCtx.fillStyle = sh.col;
          cCtx.beginPath();
          cCtx.moveTo(-sh.sz, -sh.sz * 0.5);
          cCtx.lineTo(sh.sz, -sh.sz * 0.2);
          cCtx.lineTo(0, sh.sz);
          cCtx.closePath();
          cCtx.fill();
          cCtx.restore();
        }
        cCtx.restore();
      }
    };

    const drawCoyoteProp = () => {
      const cx = cy.nx * W + pOx;
      const groundY = L.floorY(cy.deckFrac) + pOy;
      const sc = (0.92 + cy.deckFrac * 0.14) * Math.min(1.06, Math.max(0.84, W / 410));

      for (const d of cy.dusts) {
        cCtx.save();
        cCtx.globalAlpha = d.life * 0.45;
        drawSpr(baked.dustPuff, d.x + pOx - d.r, d.y + pOy - d.r, d.r * 2, d.r * 2);
        cCtx.restore();
      }

      const runHop = cy.mode === 'run' ? Math.abs(Math.sin(cy.runPhase)) * 10.0 : 0;
      const breathe = 1 + Math.sin(nowSec * (cy.mode === 'sleep' ? 1.8 : 3.2)) * (cy.mode === 'sleep' ? 0.028 : 0.018);

      cCtx.save();
      cCtx.translate(cx, groundY - runHop);
      cCtx.scale(cy.facing * sc, sc * breathe);

      if (cy.mode === 'sleep') {
        drawSpr(chipImages.canyonCoyoteSleep, -49, -64, 98, 64);
      } else if (cy.mode === 'run') {
        const pitch = Math.sin(cy.runPhase) * 0.085;
        cCtx.rotate(pitch);
        drawSpr(chipImages.canyonCoyoteRun, -53, -76, 106, 76);
      } else {
        drawSpr(chipImages.canyonCoyoteSit, -39, -80, 78, 80);
      }
      cCtx.restore();

      if (cy.zzzs.length > 0) {
        cCtx.save();
        cCtx.font = '900 13px -apple-system, sans-serif';
        cCtx.textAlign = 'center';
        for (const z of cy.zzzs) {
          const p = z.age / z.maxAge;
          cCtx.globalAlpha = Math.sin(p * Math.PI) * 0.85;
          cCtx.fillStyle = '#ffe9b8';
          cCtx.fillText(z.sz > 11.5 ? 'Z' : 'z', z.x + pOx, z.y + pOy);
        }
        cCtx.restore();
      }

      for (const h of cy.hearts) {
        cCtx.save();
        cCtx.globalAlpha = Math.min(1, h.life * 1.4);
        cCtx.translate(h.x + pOx, h.y + pOy);
        cCtx.fillStyle = h.col;
        const s = h.sz * (0.7 + 0.3 * Math.sin(h.life * Math.PI));
        cCtx.beginPath();
        cCtx.moveTo(0, s * 0.35);
        cCtx.bezierCurveTo(-s * 0.95, -s * 0.30, -s * 0.55, -s * 1.10, 0, -s * 0.42);
        cCtx.bezierCurveTo(s * 0.55, -s * 1.10, s * 0.95, -s * 0.30, 0, s * 0.35);
        cCtx.closePath();
        cCtx.fill();
        cCtx.restore();
      }
    };

    // Allocation-free 3-prop floor depth sort (ZERO per-frame array/object allocations!)
    const yL = ls.deckY;
    const yB = bt.state === 'standing' ? (L.barrel.footY + 2) : bt.deckY;
    const yC = L.floorY(cy.deckFrac);
    if (yL <= yB && yL <= yC) {
      drawLassoProp();
      if (yB <= yC) { drawBottleProp(); drawCoyoteProp(); } else { drawCoyoteProp(); drawBottleProp(); }
    } else if (yB <= yL && yB <= yC) {
      drawBottleProp();
      if (yL <= yC) { drawLassoProp(); drawCoyoteProp(); } else { drawCoyoteProp(); drawLassoProp(); }
    } else {
      drawCoyoteProp();
      if (yL <= yB) { drawLassoProp(); drawBottleProp(); } else { drawBottleProp(); drawLassoProp(); }
    }
  }

  function isWindActive() {
    return canyon.wind.active || canyon.wind.strength > 0.015 || Math.abs(canyon.bulbs[0].vel) > 0.015;
  }

  function isDraggingProp() {
    return !!canyon.drag.target;
  }

  function getHdrLights() {
    const L = getLayout();
    // Always guarantee up-to-date bulb coordinates even before the first stepAndRender frame!
    if (!canyon.bulbs[0].screenX) computeBulbGeometry(L, canyon.lastNowSec || 0, 0, 0);
    for (let i = 0; i < canyon.bulbs.length; i++) {
      hdrBulbsOut[i].x = canyon.bulbs[i].screenX;
      hdrBulbsOut[i].y = canyon.bulbs[i].screenY;
    }
    hdrLightsOut.fireX = L.fireplace.fireCx;
    hdrLightsOut.fireY = L.fireplace.fireBaseY - L.fireplace.fireArchH * 0.45;
    hdrLightsOut.fireFlicker = canyon.fire.intensity;
    hdrLightsOut.moonX = L.W * 0.825;
    hdrLightsOut.moonY = L.H * 0.068;
    return hdrLightsOut;
  }

  // Test/demo helper: move flat lasso or fallen bottle cleanly onto a specific floor position
  function placePropNearFire(kind) {
    const L = getLayout();
    if (kind === 'lasso') {
      canyon.lasso.state = 'flat';
      canyon.lasso.tipAngle = Math.PI * 0.5;
      canyon.lasso.h = 0;
      canyon.lasso.x = L.fireplace.x - 8;
      canyon.lasso.deckY = L.fireplace.footY - 12;
      canyon.lasso.initDone = true;
    } else if (kind === 'bottle') {
      canyon.bottle.state = 'fallen';
      canyon.bottle.h = 0;
      canyon.bottle.rot = Math.PI * 0.5;
      canyon.bottle.x = L.fireplace.x - 10;
      canyon.bottle.deckY = L.fireplace.footY - 8;
    }
  }

  function getDebugInfo() {
    const L = getLayout();
    return {
      visible,
      layerCount: 11,
      floorSeparated: !!chipImages.canyonFloor,
      floorBackY: Math.round(L.floorBackY),
      floorFrontY: Math.round(L.floorFrontY),
      windActive: canyon.wind.active,
      windStrength: Number(canyon.wind.strength.toFixed(2)),
      tumbleweedCount: canyon.wind.tumbleweeds.length,
      bulbAngleAvg: Number((canyon.bulbs.reduce((s, b) => s + b.ang, 0) / canyon.bulbs.length).toFixed(3)),
      fireParcelCount: canyon.fire.parcels.length,
      fireIntensity: Number(canyon.fire.intensity.toFixed(2)),
      kettleLidOpen: canyon.kettle.lidOpen,
      kettleLidAmt: Number(canyon.kettle.lidOpenAmt.toFixed(2)),
      kettleBoiling: canyon.kettle.boiling,
      kettleSteamCount: canyon.kettle.steams.length,
      kettleNextBoilSec: Math.round(canyon.kettle.nextBoilInSec),
      bottleState: canyon.bottle.state,
      bottleMoving: canyon.bottle.moving,
      bottleFallCount: canyon.bottle.fallCount,
      bottleCoyoteKicks: canyon.bottle.coyoteKickCount,
      bottleScorch: Number(canyon.bottle.scorch.toFixed(2)),
      bottlePopCount: canyon.bottle.popCount,
      bottleX: Math.round(canyon.bottle.x),
      bottleDeckY: Math.round(canyon.bottle.deckY),
      lassoState: canyon.lasso.state,
      lassoKnocked: canyon.lasso.state !== 'leaning',
      lassoTipDeg: Math.round((canyon.lasso.tipAngle * 180) / Math.PI),
      lassoBurnProgress: Number(canyon.lasso.burnProgress.toFixed(2)),
      lassoBurnCount: canyon.lasso.burnCount,
      lassoKnockCount: canyon.lasso.knockCount,
      lassoX: Math.round(canyon.lasso.x),
      barrelBumpCount: canyon.barrel.bumpCount,
      coyoteMode: canyon.coyote.mode,
      coyoteX: Math.round(canyon.coyote.nx * L.W),
      coyoteY: Math.round(L.floorY(canyon.coyote.deckFrac)),
      coords: L
    };
  }

  return {
    resize,
    setVisible,
    reset,
    stepAndRender,
    tryTapStagePoint,
    onStagePointerMove,
    onStagePointerUp,
    isDraggingProp,
    isWindActive,
    triggerWindEvent,
    triggerKettleBoil,
    toggleKettleLid,
    tapBottle,
    triggerBottleFall,
    rollFallenBottle,
    pushFlatLasso,
    placePropNearFire,
    wakeCoyoteAndRun,
    bumpBarrel,
    knockLasso,
    getHdrLights,
    getDebugInfo
  };
})();
