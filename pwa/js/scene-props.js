/* ХРУСТИМ! Module 4: Adaptive Viewport, Hardware Tier, GPU Sprites, Sky Events & Map Props */
'use strict';

  /* ================================================================
     6. 60FPS REALISTIC PHYSICS STAGE ENGINE
        - Per-chip exact alpha silhouette sampling + live carved damage grid
        - Real-life snap-off broken chunks (carved out of chip + flying textured pieces!)
        - Per-chip 3D curvature heightfield fluid physics (Lay's grooves, Pringles saddle,
          Cheetos curved arch, Russkaya Kartoshka shallow dish) clipped strictly to live chip
        - Interactive Toxicity physics (acid bubbles, glowing veins, blast-pushed vapor)
     ================================================================ */
  const canvas = document.getElementById('fx-canvas');
  // IMPORTANT WEBKIT GPU FAST-PATH:
  // Always use native 8-bit sRGB 2D canvas so every drawImage() of our embedded PNG/JPG sprites &
  // offscreen canvases hits Apple Metal's direct zero-conversion blit fast-path (avoids WebKit's
  // 25-30 FPS ColorSync sRGB->P3 software/shader stall on iOS & macOS!).
  // True Display-P3 HDR stays permanently active via native hardware-accelerated CSS color(display-p3 ...)!
  const ctx = canvas.getContext('2d', { alpha: true });
  const hwHdrDisplay = !!(window.matchMedia && window.matchMedia('(dynamic-range: high)').matches);
  const hwP3Display = !!(window.matchMedia && window.matchMedia('(color-gamut: p3)').matches);
  const displayP3CanvasSupported = hwP3Display || (typeof CSS !== 'undefined' && CSS.supports && CSS.supports('color', 'color(display-p3 1 0.8 0.2)'));
  const stageWrap = document.getElementById('stage-wrap');
  const gameShell = document.getElementById('game-shell');
  const elSplashScreen = document.getElementById('splash-screen');
  const elViewportProbe = document.getElementById('viewport-probe');
  const elBottomNavWrap = document.querySelector('.bottom-nav-wrap');
  const elStatusRow = document.querySelector('.status-row');

  // ==================== DEVICE-ADAPTIVE VIEWPORT & WEBKIT/iOS GPU PROFILE ====================
  const isIOSDevice = /iP(hone|ad|od)/.test(navigator.userAgent || '')
    || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isTouchMobile = isIOSDevice
    || (/Android|Mobile|Silk/i.test(navigator.userAgent || '') && (navigator.maxTouchPoints > 0 || 'ontouchstart' in window));
  const isSafariWebKit = isIOSDevice || (/Safari/i.test(navigator.userAgent || '') && !/Chrome|Chromium|Edg|OPR|Firefox/i.test(navigator.userAgent || ''));
  const isStandalonePWA = (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches)
    || window.navigator.standalone === true;

  if (isTouchMobile) {
    document.body.classList.add('ios-mobile');
    gameShell.classList.add('ios-mobile');
  }
  if (isTouchMobile || isSafariWebKit) {
    gameShell.classList.add('webkit-gpu-fast');
  }

  const deviceMetrics = {
    cssW: window.innerWidth || 440,
    cssH: window.innerHeight || 956,
    screenW: (window.screen && window.screen.width) || window.innerWidth || 440,
    screenH: (window.screen && window.screen.height) || window.innerHeight || 956,
    physW: Math.round(((window.screen && window.screen.width) || window.innerWidth || 440) * (window.devicePixelRatio || 1)),
    physH: Math.round(((window.screen && window.screen.height) || window.innerHeight || 956) * (window.devicePixelRatio || 1)),
    dpr: window.devicePixelRatio || 1,
    canvasW: 0,
    canvasH: 0,
    canvasDpr: 1,
    safeTop: 0,
    safeBottom: 0,
    isIOS: isIOSDevice,
    isTouchMobile,
    isStandalone: isStandalonePWA
  };

  function syncDeviceViewport(skipCanvasResize = false) {
    const dpr = Math.max(1, Math.min(4, window.devicePixelRatio || 1));
    const scrW = (window.screen && window.screen.width) || window.innerWidth || 440;
    const scrH = (window.screen && window.screen.height) || window.innerHeight || 956;

    let dvhH = 0;
    let rawSafeTop = 0;
    let rawSafeBottom = 0;
    if (elViewportProbe) {
      const pr = elViewportProbe.getBoundingClientRect();
      if (pr && pr.height > 200) dvhH = pr.height;
      const cs = window.getComputedStyle(elViewportProbe);
      rawSafeTop = parseFloat(cs.paddingTop) || 0;
      rawSafeBottom = parseFloat(cs.paddingBottom) || 0;
    }

    const vvW = (window.visualViewport && window.visualViewport.width) || 0;
    const vvH = (window.visualViewport && window.visualViewport.height) || 0;
    const innerW = window.innerWidth || 0;
    const innerH = window.innerHeight || 0;
    const clientH = (document.documentElement && document.documentElement.clientHeight) || 0;

    // Choose the true unclipped visible viewport height from all real browser/device sensors!
    // On iOS Standalone PWA (e.g. iPhone 17 Pro Max 440x956), 100vh/100% can exceed the actual
    // painted WebView frame by ~62px, whereas Math.min(visualViewport, innerHeight, clientHeight, 100dvh)
    // yields the exact unclipped height so .bottom-nav is NEVER sliced off!
    const hCandidates = [vvH, innerH, clientH, dvhH].filter(v => Number.isFinite(v) && v > 220);
    const visibleH = Math.round(hCandidates.length ? Math.min(...hCandidates) : (innerH || 844));
    const visibleW = Math.round(vvW > 180 ? Math.min(vvW, innerW || vvW) : (innerW || 390));

    // Adaptive top/bottom safe insets derived from real device geometry:
    // If iOS WebClip already shrank visibleH below screenH by >= 32px (top/bottom bar offset),
    // avoid adding another full 34px bottom safe inset on top; otherwise keep full home-bar clearance!
    let effSafeTop = rawSafeTop;
    let effSafeBottom = rawSafeBottom;
    if (isIOSDevice && isStandalonePWA) {
      if (scrH - visibleH >= 32) {
        effSafeBottom = Math.min(rawSafeBottom, 8);
      } else if (scrH >= 812) {
        effSafeBottom = Math.max(rawSafeBottom, 24);
      }
    }

    const rootStyle = document.documentElement.style;
    rootStyle.setProperty('--app-height', visibleH + 'px');
    rootStyle.setProperty('--js-safe-top', Math.round(effSafeTop) + 'px');
    rootStyle.setProperty('--js-safe-bottom', Math.round(effSafeBottom) + 'px');

    // Self-healing bottom-edge clearance check: guarantee .bottom-nav never clips below visibleH
    if (elBottomNavWrap) {
      const shellRect = gameShell.getBoundingClientRect();
      const navRect = elBottomNavWrap.getBoundingClientRect();
      const bottomLimit = Math.min(visibleH, shellRect.bottom || visibleH);
      if (navRect.height > 10 && navRect.bottom > bottomLimit - 1) {
        const excess = Math.ceil(navRect.bottom - bottomLimit + 4);
        const adjustedSafeBottom = Math.max(0, Math.round(effSafeBottom) + excess);
        if (adjustedSafeBottom <= 44) {
          rootStyle.setProperty('--js-safe-bottom', adjustedSafeBottom + 'px');
        }
      }
    }

    // Place Performance HUD cleanly right underneath .status-row (zero overlap on any device/theme)
    if (elStatusRow) {
      const shellRect = gameShell.getBoundingClientRect();
      const srRect = elStatusRow.getBoundingClientRect();
      if (srRect.height > 10 && srRect.bottom > shellRect.top) {
        const hudTop = Math.round(srRect.bottom - shellRect.top + 6);
        rootStyle.setProperty('--perf-hud-top', Math.max(150, Math.min(270, hudTop)) + 'px');
      }
    }

    deviceMetrics.cssW = visibleW;
    deviceMetrics.cssH = visibleH;
    deviceMetrics.screenW = Math.round(scrW);
    deviceMetrics.screenH = Math.round(scrH);
    deviceMetrics.physW = Math.round(visibleW * dpr);
    deviceMetrics.physH = Math.round(visibleH * dpr);
    deviceMetrics.dpr = Number(dpr.toFixed(2));
    deviceMetrics.safeTop = Math.round(effSafeTop);
    deviceMetrics.safeBottom = Math.round(effSafeBottom);

    if (!skipCanvasResize && typeof resizeCanvas === 'function') {
      resizeCanvas();
    }
  }

  const BUF_S = 360;
  const SIM_N = 96; // 96x96 Real 3D Chip Heightfield + Thin-Film Viscous Fluid PDE + Spatial Soak Map!
  const SIM_LEN = SIM_N * SIM_N;
  const SHADE_N = 180; // 180x180 High-Res Bilinear Volumetric Meniscus & Cast-Shadow Liquid Shader!
  const GRID_N = 64;

  // Offscreen buffers: live carved chip, sauce optical film, unified droop composite, and 3D heightfield sampler
  const chipBuf = document.createElement('canvas');
  chipBuf.width = BUF_S;
  chipBuf.height = BUF_S;
  const chipBufCtx = chipBuf.getContext('2d');

  const sauceBuf = document.createElement('canvas');
  sauceBuf.width = BUF_S;
  sauceBuf.height = BUF_S;
  const sauceBufCtx = sauceBuf.getContext('2d');

  const compositeChipBuf = document.createElement('canvas');
  compositeChipBuf.width = BUF_S;
  compositeChipBuf.height = BUF_S;
  const compositeChipCtx = compositeChipBuf.getContext('2d');

  // Dedicated stripe-free droop warp buffer (warps chip+sauce cleanly BEFORE casting a single unified shadow!)
  const DROOP_PAD = 42;
  const droopedChipBuf = document.createElement('canvas');
  droopedChipBuf.width = BUF_S;
  droopedChipBuf.height = BUF_S + DROOP_PAD * 2;
  const droopedChipCtx = droopedChipBuf.getContext('2d');

  const simChipCanvas = document.createElement('canvas');
  simChipCanvas.width = SIM_N;
  simChipCanvas.height = SIM_N;
  const simChipCtx = simChipCanvas.getContext('2d', { willReadFrequently: true });

  const sauceOutBuf = document.createElement('canvas');
  sauceOutBuf.width = SHADE_N;
  sauceOutBuf.height = SHADE_N;
  const sauceOutCtx = sauceOutBuf.getContext('2d');
  const sauceOutImg = sauceOutCtx.createImageData(SHADE_N, SHADE_N);

  const soakOutBuf = document.createElement('canvas');
  soakOutBuf.width = SIM_N;
  soakOutBuf.height = SIM_N;
  const soakOutCtx = soakOutBuf.getContext('2d');
  const soakOutImg = soakOutCtx.createImageData(SIM_N, SIM_N);

  // Baked per-chip 3D relief & normal maps (extracted from real photo luminance + 3D macro shape + rounded bevel!)
  const simMask = new Uint8Array(SIM_LEN);
  const simRimPx = new Float32Array(SIM_LEN);
  const simHeight = new Float32Array(SIM_LEN);
  const simNoise = new Float32Array(SIM_LEN); // Organic surface micro-channels for natural downward tongues!
  const simNX = new Float32Array(SIM_LEN);
  const simNY = new Float32Array(SIM_LEN);
  const simNZ = new Float32Array(SIM_LEN);
  for (let y = 0; y < SIM_N; y++) {
    for (let x = 0; x < SIM_N; x++) {
      const nx = x / SIM_N, ny = y / SIM_N;
      // Smooth multi-frequency organic micro-undulation so downward gravity forms natural plump flowing tongues!
      simNoise[y * SIM_N + x] =
        0.52 * Math.sin(nx * 24.5 + Math.sin(ny * 8.2) * 1.4) +
        0.32 * Math.cos(nx * 39.0 - ny * 11.5) +
        0.16 * Math.sin(nx * 14.0 + ny * 18.0);
    }
  }

  // Live thin-film fluid thickness, potential, velocity & spatial moisture soak fields
  const sauceH = new Float32Array(SIM_LEN);
  const sauceNext = new Float32Array(SIM_LEN);
  const saucePhi = new Float32Array(SIM_LEN);
  const sauceVx = new Float32Array(SIM_LEN);
  const sauceVy = new Float32Array(SIM_LEN);
  const soakMap = new Float32Array(SIM_LEN);
  const soakNext = new Float32Array(SIM_LEN);

  let simSolidCount = 1;
  let sauceMassTotal = 0;
  let soakDiffTick = 0;

  function hexToRgb(hex) {
    const h = hex.replace('#', '');
    return [
      parseInt(h.slice(0, 2), 16) || 200,
      parseInt(h.slice(2, 4), 16) || 30,
      parseInt(h.slice(4, 6), 16) || 15
    ];
  }

  const maskSampleCanvas = document.createElement('canvas');
  maskSampleCanvas.width = GRID_N;
  maskSampleCanvas.height = GRID_N;
  const maskSampleCtx = maskSampleCanvas.getContext('2d', { willReadFrequently: true });

  const testMaskCanvas = document.createElement('canvas');
  testMaskCanvas.width = GRID_N;
  testMaskCanvas.height = GRID_N;
  const testMaskCtx = testMaskCanvas.getContext('2d', { willReadFrequently: true });

  const crackBuf = document.createElement('canvas');
  crackBuf.width = BUF_S;
  crackBuf.height = BUF_S;
  const crackBufCtx = crackBuf.getContext('2d');

  const bfsVisited = new Uint8Array(GRID_N * GRID_N);
  const bfsQueue = new Int32Array(GRID_N * GRID_N);

  let chipBufDirty = true;
  let liveGrid = new Uint8Array(GRID_N * GRID_N);
  let liveGridReady = false;
  let liveRimPoints = [];
  let liveBasePixels = 1;
  let livePixels = 1;
  let liveCenterX = 0;
  let liveCenterY = 0;
  let liveMaxRimRadius = 0.4;
  let pourTargetLX = 0;
  let pourTargetLY = 0;

  // Preload photorealistic chip images
  const chipImages = {};
  Object.keys(window.GAME_ASSETS).forEach(k => {
    const img = new Image();
    img.onload = () => {
      const activeKey = (CHIPS[state.currentChip] || CHIPS[0]).assetKey;
      if (k === activeKey) {
        refreshLiveChipGrid();
        chipBufDirty = true;
        if (getActiveFlavorObj() && sauceMassTotal < 0.8) seedSurfaceFluids(false);
      }
    };
    img.src = window.GAME_ASSETS[k];
    chipImages[k] = img;
  });

  let stageW = 390;
  let stageH = 380;
  let chipCX = 195;
  let chipCY = 215;
  let chipSize = 250;

  // Spring physics for tactile 3D bounce, tilt & soft soggy wing flutter
  const phys = {
    scale: 1,
    scaleVel: 0,
    rot: 0,
    rotVel: 0,
    offX: 0,
    offY: 0,
    offXVel: 0,
    offYVel: 0,
    flash: 0,
    soggyWave: 0
  };

  // Chip structural integrity, snap-off missing chunks, cracks, rare variants, acid dissolution & respawn state
  const chipState = {
    hp: 12,
    maxHp: 12,
    cracks: [],        // Photorealistic tapered micro-fracture polylines
    crackPores: [],    // Microscopic dark stress flakes at crack roots/junctions
    carvedPolys: [],   // Permanently snapped-off rim bite polygons
    orphanCells: [],   // Tiny stranded rim specks automatically cleaned so ZERO floating pixels exist
    tapCount: 0,
    shattering: false,
    dissolving: false, // Active acid corrosion melting animation!
    dissolveStartAt: 0,
    dissolveDuration: 900,
    acidHoles: [],
    acidCountdown: 0,
    acidMaxCountdown: 10,
    variant: 'normal', // 'normal' | 'folded' | 'burnt' | 'golden'
    foldedTaps: 0,
    foldedTarget: 10,
    foldedEndsAt: 0,
    foldedActive: false,
    flicking: false,   // Burnt chip physically flying away after swipe!
    flickX: 0,
    flickY: 0,
    flickVX: 0,
    flickVY: 0,
    flickRot: 0,
    flickVRot: 0,
    flickLife: 0,
    respawnAt: 0,
    respawnProg: 1,
    lastHitLX: 0,
    lastHitLY: 0,
    sogginess: 0,      // 0 = crispy dry, 1 = thoroughly soaked & softly drooping (silent physical feel!)
    soggyNotified: false,
    lastBakedSog: 0
  };

  // Burnt chip swipe-to-flick gesture state
  const burntSwipe = {
    active: false,
    pointerId: null,
    startX: 0,
    startY: 0,
    dragX: 0,
    dragY: 0
  };

  // Roll rare special chip: Folded 1.8%, Burnt boosted slightly to 4.6% (~1 in 22), Golden 1.8%!
  function rollChipVariant() {
    if ((state.chipsBroken || 0) < 2) return 'normal';
    const r = Math.random();
    if (r < 0.018) return 'folded';
    if (r < 0.064) return 'burnt';
    if (r < 0.082) return 'golden';
    return 'normal';
  }

  // Fast 4-connected BFS topology analyzer on a 64x64 binary mask
  function analyzeGridComponents(grid) {
    bfsVisited.fill(0);
    let totalSolid = 0;
    let compCount = 0;
    let largestSize = 0;
    let largestId = 0;
    const compIds = new Uint16Array(GRID_N * GRID_N);

    for (let i = 0; i < GRID_N * GRID_N; i++) {
      if (!grid[i]) continue;
      totalSolid++;
      if (bfsVisited[i]) continue;

      compCount++;
      let head = 0, tail = 0;
      bfsQueue[tail++] = i;
      bfsVisited[i] = 1;
      compIds[i] = compCount;

      while (head < tail) {
        const cur = bfsQueue[head++];
        const cx = cur % GRID_N;
        const cy = (cur / GRID_N) | 0;
        if (cx > 0) {
          const n = cur - 1;
          if (grid[n] && !bfsVisited[n]) { bfsVisited[n] = 1; compIds[n] = compCount; bfsQueue[tail++] = n; }
        }
        if (cx + 1 < GRID_N) {
          const n = cur + 1;
          if (grid[n] && !bfsVisited[n]) { bfsVisited[n] = 1; compIds[n] = compCount; bfsQueue[tail++] = n; }
        }
        if (cy > 0) {
          const n = cur - GRID_N;
          if (grid[n] && !bfsVisited[n]) { bfsVisited[n] = 1; compIds[n] = compCount; bfsQueue[tail++] = n; }
        }
        if (cy + 1 < GRID_N) {
          const n = cur + GRID_N;
          if (grid[n] && !bfsVisited[n]) { bfsVisited[n] = 1; compIds[n] = compCount; bfsQueue[tail++] = n; }
        }
      }

      if (tail > largestSize) {
        largestSize = tail;
        largestId = compCount;
      }
    }

    return { totalSolid, compCount, largestSize, largestId, compIds };
  }

  // Sample exact live alpha silhouette (after carving edge bites + cleaning orphans) into 64x64 grid
  // Pre-cached pristine chip geometry & 3D surface maps (ZERO getImageData / 211k blur on respawn or edge break!)
  const chipBaseMapsCache = new Map();
  // Reusable offscreen canvas pools for flying chunks & pre-baked shatter shards (compact on mobile to minimize iOS IOSurfaces!)
  const CHUNK_CANVAS_SZ = 96;
  const chunkPool = Array.from({ length: isTouchMobile ? 5 : 10 }, () => {
    const c = document.createElement('canvas');
    c.width = CHUNK_CANVAS_SZ; c.height = CHUNK_CANVAS_SZ;
    return { c, ctx: c.getContext('2d') };
  });
  let chunkPoolIdx = 0;

  const SHARD_CANVAS_SZ = 124;
  const shardPool = Array.from({ length: isTouchMobile ? 8 : 10 }, () => {
    const c = document.createElement('canvas');
    c.width = SHARD_CANVAS_SZ; c.height = SHARD_CANVAS_SZ;
    return { c, ctx: c.getContext('2d') };
  });

  // Canvas-native 120Hz physics screen-shake (replaces DOM .shake reflow & 14x backdrop-filter cache invalidation!)
  let stageShakeMag = 0;
  function triggerStageShake(mag = 4.2) {
    stageShakeMag = Math.max(stageShakeMag, mag);
  }

  function refreshLiveChipGrid(precomputedGrid = null) {
    const chipId = state.currentChip;
    const chipObj = CHIPS[chipId] || CHIPS[0];
    const img = chipImages[chipObj.assetKey];
    if (!img || !img.complete || img.naturalWidth === 0) {
      liveGridReady = false;
      return;
    }

    const isFolded = chipState.variant === 'folded';
    const baseKey = chipId + (isFolded ? '_f' : '_n');
    const isPristine = chipState.carvedPolys.length === 0 && chipState.orphanCells.length === 0;

    // 1. FAST O(1) PRISTINE RESTORE ON EVERY CHIP RESPAWN (0.02ms! ZERO getImageData, ZERO 211k-loop normal baker!)
    if (isPristine && chipBaseMapsCache.has(baseKey)) {
      const bm = chipBaseMapsCache.get(baseKey);
      liveGrid.set(bm.liveGrid);
      liveBasePixels = bm.liveBasePixels;
      livePixels = bm.liveBasePixels;
      liveCenterX = bm.liveCenterX;
      liveCenterY = bm.liveCenterY;
      liveMaxRimRadius = bm.liveMaxRimRadius;
      liveRimPoints = bm.liveRimPoints.slice();
      simMask.set(bm.simMask);
      simRimPx.set(bm.simRimPx);
      simHeight.set(bm.simHeight);
      simNX.set(bm.simNX);
      simNY.set(bm.simNY);
      simNZ.set(bm.simNZ);
      simSolidCount = bm.simSolidCount;
      pourTargetLX = bm.pourTargetLX;
      pourTargetLY = bm.pourTargetLY;
      liveGridReady = livePixels > 0;
      // Keep maskSampleCanvas synced for fast snapOffRealChunk testMask draw
      maskSampleCtx.clearRect(0, 0, GRID_N, GRID_N);
      maskSampleCtx.globalCompositeOperation = 'source-over';
      maskSampleCtx.drawImage(bm.maskCanvas, 0, 0);
      return;
    }

    // 2. FAST INCREMENTAL EDGE-CARVE UPDATE (after snapOffRealChunk -> ZERO getImageData & ZERO 211k-loop normal rebake!)
    if (precomputedGrid && chipBaseMapsCache.has(baseKey)) {
      const bm = chipBaseMapsCache.get(baseKey);
      liveGrid.set(precomputedGrid);
      // Sync maskSampleCanvas directly from testMaskCanvas (zero extra polygon fill!)
      maskSampleCtx.clearRect(0, 0, GRID_N, GRID_N);
      maskSampleCtx.globalCompositeOperation = 'source-over';
      maskSampleCtx.drawImage(testMaskCanvas, 0, 0);

      liveRimPoints = [];
      let cnt = 0, sumX = 0, sumY = 0;
      for (let y = 0; y < GRID_N; y++) {
        const row = y * GRID_N;
        for (let x = 0; x < GRID_N; x++) {
          if (liveGrid[row + x]) {
            cnt++;
            sumX += (x + 0.5) / GRID_N - 0.5;
            sumY += (y + 0.5) / GRID_N - 0.5;
          }
        }
      }
      livePixels = cnt;
      liveCenterX = cnt > 0 ? sumX / cnt : 0;
      liveCenterY = cnt > 0 ? sumY / cnt : 0;

      let maxR = 0.1;
      for (let y = 1; y < GRID_N - 1; y++) {
        const row = y * GRID_N;
        for (let x = 1; x < GRID_N - 1; x++) {
          const idx = row + x;
          if (!liveGrid[idx]) continue;
          if (!liveGrid[idx - 1] || !liveGrid[idx + 1] || !liveGrid[idx - GRID_N] || !liveGrid[idx + GRID_N]) {
            const rx = (x + 0.5) / GRID_N - 0.5;
            const ry = (y + 0.5) / GRID_N - 0.5;
            liveRimPoints.push({ x: rx, y: ry });
            const rr = Math.hypot(rx - liveCenterX, ry - liveCenterY);
            if (rr > maxR) maxR = rr;
          }
        }
      }
      liveMaxRimRadius = maxR;

      // Update simMask incrementally from liveGrid while preserving pre-baked 3D normals (simNX, simNY, simNZ)!
      let solidCnt = 0;
      const gScale = GRID_N / SIM_N;
      for (let y = 0; y < SIM_N; y++) {
        const gy = Math.min(GRID_N - 1, (y * gScale) | 0);
        const gRow = gy * GRID_N;
        const sRow = y * SIM_N;
        for (let x = 0; x < SIM_N; x++) {
          const idx = sRow + x;
          if (bm.simMask[idx] && liveGrid[gRow + Math.min(GRID_N - 1, (x * gScale) | 0)]) {
            simMask[idx] = 1;
            solidCnt++;
          } else {
            simMask[idx] = 0;
            simRimPx[idx] = 0;
          }
        }
      }
      simSolidCount = Math.max(1, solidCnt);
      liveGridReady = cnt > 0;
      return;
    }

    // 3. FIRST-TIME FULL BAKE (runs ONCE per chipId & caches pristine maps forever!)
    maskSampleCtx.clearRect(0, 0, GRID_N, GRID_N);
    maskSampleCtx.globalCompositeOperation = 'source-over';
    drawBaseChipSprite(maskSampleCtx, img, GRID_N);

    if (chipState.carvedPolys.length === 0) {
      const baseData = maskSampleCtx.getImageData(0, 0, GRID_N, GRID_N).data;
      let baseCnt = 0;
      for (let i = 3; i < baseData.length; i += 4) if (baseData[i] > 50) baseCnt++;
      liveBasePixels = Math.max(1, baseCnt);
    }

    if (chipState.carvedPolys.length > 0 || chipState.orphanCells.length > 0) {
      maskSampleCtx.globalCompositeOperation = 'destination-out';
      maskSampleCtx.fillStyle = '#000';
      for (const poly of chipState.carvedPolys) {
        maskSampleCtx.beginPath();
        poly.forEach((p, idx) => {
          const px = (p.x + 0.5) * GRID_N;
          const py = (p.y + 0.5) * GRID_N;
          if (idx === 0) maskSampleCtx.moveTo(px, py);
          else maskSampleCtx.lineTo(px, py);
        });
        maskSampleCtx.closePath();
        maskSampleCtx.fill();
      }
      for (const cell of chipState.orphanCells) {
        maskSampleCtx.fillRect(cell.x - 0.5, cell.y - 0.5, 2.0, 2.0);
      }
      maskSampleCtx.globalCompositeOperation = 'source-over';
    }

    const imgData = maskSampleCtx.getImageData(0, 0, GRID_N, GRID_N).data;
    liveRimPoints = [];
    let cnt = 0;
    let sumX = 0;
    let sumY = 0;

    for (let y = 0; y < GRID_N; y++) {
      for (let x = 0; x < GRID_N; x++) {
        const solid = imgData[(y * GRID_N + x) * 4 + 3] > 55 ? 1 : 0;
        liveGrid[y * GRID_N + x] = solid;
        if (solid) {
          cnt++;
          sumX += (x + 0.5) / GRID_N - 0.5;
          sumY += (y + 0.5) / GRID_N - 0.5;
        }
      }
    }

    livePixels = cnt;
    if (cnt > 0) {
      liveCenterX = sumX / cnt;
      liveCenterY = sumY / cnt;
    } else {
      liveCenterX = 0;
      liveCenterY = 0;
    }

    let maxR = 0.1;
    for (let y = 1; y < GRID_N - 1; y++) {
      for (let x = 1; x < GRID_N - 1; x++) {
        const idx = y * GRID_N + x;
        if (!liveGrid[idx]) continue;
        if (!liveGrid[idx - 1] || !liveGrid[idx + 1] || !liveGrid[idx - GRID_N] || !liveGrid[idx + GRID_N]) {
          const rx = (x + 0.5) / GRID_N - 0.5;
          const ry = (y + 0.5) / GRID_N - 0.5;
          liveRimPoints.push({ x: rx, y: ry });
          const rr = Math.hypot(rx - liveCenterX, ry - liveCenterY);
          if (rr > maxR) maxR = rr;
        }
      }
    }
    liveMaxRimRadius = maxR;

    bakeChipSurfaceMaps(img);

    const prefX = chipId === 1 ? 0.03 : (chipId === 2 ? 0.07 : (chipId === 3 ? -0.05 : 0.0));
    const prefY = chipId === 0 ? -0.17 : (chipId === 1 ? -0.15 : (chipId === 2 ? -0.14 : -0.14));
    let bestScore = 1e9;
    let bestX = liveCenterX;
    let bestY = liveCenterY;
    for (let y = 4; y < SIM_N - 4; y++) {
      for (let x = 4; x < SIM_N - 4; x++) {
        const idx = y * SIM_N + x;
        if (!simMask[idx] || simRimPx[idx] < 3.5) continue;
        const nx = (x + 0.5) / SIM_N - 0.5;
        const ny = (y + 0.5) / SIM_N - 0.5;
        const sc = (nx - prefX) * (nx - prefX) * 2.0 + (ny - prefY) * (ny - prefY) * 1.4;
        if (sc < bestScore) {
          bestScore = sc;
          bestX = nx;
          bestY = ny;
        }
      }
    }
    pourTargetLX = bestX;
    pourTargetLY = bestY;
    liveGridReady = cnt > 0;

    // Cache pristine maps once so every future respawn & edge-break is instantaneous!
    if (isPristine && cnt > 0) {
      const mc = document.createElement('canvas');
      mc.width = GRID_N; mc.height = GRID_N;
      mc.getContext('2d').drawImage(maskSampleCanvas, 0, 0);
      chipBaseMapsCache.set(baseKey, {
        liveGrid: new Uint8Array(liveGrid),
        liveBasePixels,
        liveCenterX,
        liveCenterY,
        liveMaxRimRadius,
        liveRimPoints: liveRimPoints.slice(),
        simMask: new Uint8Array(simMask),
        simRimPx: new Float32Array(simRimPx),
        simHeight: new Float32Array(simHeight),
        simNX: new Float32Array(simNX),
        simNY: new Float32Array(simNY),
        simNZ: new Float32Array(simNZ),
        simSolidCount,
        pourTargetLX,
        pourTargetLY,
        maskCanvas: mc
      });
    }
  }

  // TRUE 3D CHIP HEIGHTFIELD + NORMAL MAP BAKER (96x96)
  // Extracts real pixel-aligned micro-relief (Lay's ridges, Cheetos cheese bumps, potato blisters)
  // directly from the photographed chip sprite + analytical 3D macro curvature + rounded silhouette bevel!
  function bakeChipSurfaceMaps(img) {
    const chipId = state.currentChip;
    simChipCtx.clearRect(0, 0, SIM_N, SIM_N);
    simChipCtx.globalCompositeOperation = 'source-over';
    drawBaseChipSprite(simChipCtx, img, SIM_N);

    // Carve any snapped-off outer flakes & cleaned micro-orphans
    if (chipState.carvedPolys.length > 0 || chipState.orphanCells.length > 0) {
      simChipCtx.globalCompositeOperation = 'destination-out';
      simChipCtx.fillStyle = '#000';
      for (const poly of chipState.carvedPolys) {
        simChipCtx.beginPath();
        poly.forEach((p, idx) => {
          const px = (p.x + 0.5) * SIM_N;
          const py = (p.y + 0.5) * SIM_N;
          if (idx === 0) simChipCtx.moveTo(px, py);
          else simChipCtx.lineTo(px, py);
        });
        simChipCtx.closePath();
        simChipCtx.fill();
      }
      const sc = SIM_N / GRID_N;
      for (const cell of chipState.orphanCells) {
        simChipCtx.fillRect((cell.x - 0.5) * sc, (cell.y - 0.5) * sc, sc * 2.0, sc * 2.0);
      }
      simChipCtx.globalCompositeOperation = 'source-over';
    }

    const pix = simChipCtx.getImageData(0, 0, SIM_N, SIM_N).data;
    const lum = new Float32Array(SIM_LEN);
    let solidCnt = 0;

    for (let i = 0; i < SIM_LEN; i++) {
      const a = pix[i * 4 + 3];
      if (a > 55) {
        simMask[i] = 1;
        simRimPx[i] = 999;
        lum[i] = (0.299 * pix[i * 4] + 0.587 * pix[i * 4 + 1] + 0.114 * pix[i * 4 + 2]) / 255;
        solidCnt++;
      } else {
        simMask[i] = 0;
        simRimPx[i] = 0;
        lum[i] = 0;
      }
    }
    simSolidCount = Math.max(1, solidCnt);

    // 1. Exact 2-pass Chamfer Distance-to-Rim transform (gives exact rounded 3D cylinder & rim bevel!)
    for (let y = 1; y < SIM_N - 1; y++) {
      const row = y * SIM_N;
      for (let x = 1; x < SIM_N - 1; x++) {
        const i = row + x;
        if (!simMask[i]) continue;
        let d = simRimPx[i];
        const dL = simRimPx[i - 1] + 1;
        const dU = simRimPx[i - SIM_N] + 1;
        const dUL = simRimPx[i - SIM_N - 1] + 1.414;
        const dUR = simRimPx[i - SIM_N + 1] + 1.414;
        if (dL < d) d = dL;
        if (dU < d) d = dU;
        if (dUL < d) d = dUL;
        if (dUR < d) d = dUR;
        simRimPx[i] = d;
      }
    }
    let maxDist = 1;
    for (let y = SIM_N - 2; y >= 1; y--) {
      const row = y * SIM_N;
      for (let x = SIM_N - 2; x >= 1; x--) {
        const i = row + x;
        if (!simMask[i]) continue;
        let d = simRimPx[i];
        const dR = simRimPx[i + 1] + 1;
        const dD = simRimPx[i + SIM_N] + 1;
        const dDR = simRimPx[i + SIM_N + 1] + 1.414;
        const dDL = simRimPx[i + SIM_N - 1] + 1.414;
        if (dR < d) d = dR;
        if (dD < d) d = dD;
        if (dDR < d) d = dDR;
        if (dDL < d) d = dDL;
        simRimPx[i] = d;
        if (d > maxDist) maxDist = d;
      }
    }

    // 2. Local High-Pass Sprite Luminance -> extracts EXACT photographed ridges, dimples & cheese puffs!
    const lumBlur = new Float32Array(SIM_LEN);
    const rad = chipId === 1 ? 3 : 4;
    for (let y = 0; y < SIM_N; y++) {
      for (let x = 0; x < SIM_N; x++) {
        const i = y * SIM_N + x;
        if (!simMask[i]) continue;
        let sum = 0, w = 0;
        const y0 = Math.max(0, y - rad), y1 = Math.min(SIM_N - 1, y + rad);
        const x0 = Math.max(0, x - rad), x1 = Math.min(SIM_N - 1, x + rad);
        for (let yy = y0; yy <= y1; yy += 2) {
          const rOff = yy * SIM_N;
          for (let xx = x0; xx <= x1; xx += 2) {
            const ni = rOff + xx;
            if (simMask[ni]) { sum += lum[ni]; w++; }
          }
        }
        lumBlur[i] = w > 0 ? sum / w : lum[i];
      }
    }

    const reliefRaw = new Float32Array(SIM_LEN);
    for (let i = 0; i < SIM_LEN; i++) {
      if (!simMask[i]) continue;
      // Bright golden crests = higher elevation, warm shadowed grooves = lower valleys!
      const hp = (lum[i] - lumBlur[i]) * (chipId === 1 ? 3.4 : 2.3);
      reliefRaw[i] = Math.max(-0.36, Math.min(0.36, hp));
    }

    // Light 3x3 smoothing on relief so surface normals are silky & natural
    for (let y = 1; y < SIM_N - 1; y++) {
      const row = y * SIM_N;
      for (let x = 1; x < SIM_N - 1; x++) {
        const i = row + x;
        if (!simMask[i]) { simHeight[i] = 0; continue; }
        const rel = (
          reliefRaw[i] * 4 +
          reliefRaw[i - 1] + reliefRaw[i + 1] +
          reliefRaw[i - SIM_N] + reliefRaw[i + SIM_N]
        ) / 8;

        const nx = (x + 0.5) / SIM_N - 0.5;
        const ny = (y + 0.5) / SIM_N - 0.5;
        const dNorm = Math.min(1, simRimPx[i] / maxDist);
        const rimBevel = Math.sqrt(Math.min(1, simRimPx[i] / (chipId === 3 ? maxDist : 8.5)));

        let macroH = 0;
        if (chipId === 0) {
          // Русская картошка: thin organic wavy saucer with curled delicate potato rim & fried blisters
          const r = Math.hypot(nx, ny);
          const saucer = 0.24 * Math.cos(r * 4.6) + 0.14 * rimBevel;
          const wave = 0.08 * Math.sin(nx * 9.5 + ny * 6.5);
          macroH = 0.34 + saucer + wave + rel * 0.48;
        } else if (chipId === 1) {
          // Lay's: gently domed corrugated oval + strong real photographed ridge valleys!
          const r2 = nx * nx * 2.2 + ny * ny * 2.6;
          const dome = 0.26 * Math.max(0, 1 - r2) + 0.24 * rimBevel;
          // Reinforce diagonal grooves gently alongside real photo-extracted ridge crests
          const u = nx * 0.743 + ny * 0.669;
          const grooveHint = Math.cos(u * 46.0) * 0.065;
          macroH = 0.26 + dome + rel * 0.88 + grooveHint;
        } else if (chipId === 2) {
          // Pringles: iconic 3D hyperbolic paraboloid saddle (left wing curls UP, belly dips down-right)
          const leftLift = nx < -0.02 ? Math.pow(-nx - 0.02, 1.35) * 1.45 : 0;
          const topRightLip = (nx > 0.10 && ny < -0.02) ? (nx - 0.10) * (-ny) * 1.6 : 0;
          const saddleSlope = -ny * 0.42;
          macroH = 0.32 + 0.24 * rimBevel + leftLift + topRightLip + saddleSlope + rel * 0.36;
        } else {
          // Cheetos: exact 3D curved cylindrical puff! sqrt(1 - (1 - dNorm)^2) IS a true round tube!
          const cylH = Math.sqrt(Math.max(0, 1 - Math.pow(1 - dNorm, 2)));
          const archSlope = -ny * 0.22;
          macroH = 0.14 + cylH * 0.68 + archSlope + rel * 0.42;
        }

        simHeight[i] = Math.max(0.02, macroH);
      }
    }

    // 3. Precompute unit 3D surface normals (simNX, simNY, simNZ) including curved wrap-around rims!
    const normGain = chipId === 3 ? 6.2 : (chipId === 1 ? 5.6 : 4.4);
    for (let y = 1; y < SIM_N - 1; y++) {
      const row = y * SIM_N;
      for (let x = 1; x < SIM_N - 1; x++) {
        const i = row + x;
        if (!simMask[i]) {
          simNX[i] = 0; simNY[i] = 0; simNZ[i] = 1;
          continue;
        }
        const hL = simMask[i - 1] ? simHeight[i - 1] : simHeight[i] * 0.25;
        const hR = simMask[i + 1] ? simHeight[i + 1] : simHeight[i] * 0.25;
        const hU = simMask[i - SIM_N] ? simHeight[i - SIM_N] : simHeight[i] * 0.25;
        const hD = simMask[i + SIM_N] ? simHeight[i + SIM_N] : simHeight[i] * 0.25;
        const gx = (hR - hL) * normGain;
        const gy = (hD - hU) * normGain;
        const inv = 1 / (Math.sqrt(gx * gx + gy * gy + 1) || 1);
        simNX[i] = -gx * inv;
        simNY[i] = -gy * inv;
        simNZ[i] = inv;
      }
    }
  }

  function isOnLiveChip(lx, ly) {
    if (!liveGridReady) return Math.hypot(lx / 0.42, ly / 0.38) < 1;
    const gx = Math.floor((lx + 0.5) * GRID_N);
    const gy = Math.floor((ly + 0.5) * GRID_N);
    if (gx < 0 || gx >= GRID_N || gy < 0 || gy >= GRID_N) return false;
    return liveGrid[gy * GRID_N + gx] === 1;
  }

  function resetChipIntegrity(playAnim = false, forcedVariant = null) {
    const c = CHIPS[state.currentChip] || CHIPS[0];
    const variant = forcedVariant || (playAnim ? rollChipVariant() : 'normal');
    chipState.variant = variant;
    chipState.maxHp = variant === 'golden' ? 1 : (variant === 'folded' ? 12 : (c.maxHp || 16));
    chipState.hp = chipState.maxHp;
    chipState.cracks = [];
    chipState.crackPores = [];
    chipState.carvedPolys = [];
    chipState.orphanCells = [];
    chipState.tapCount = 0;
    chipState.shattering = false;
    chipState.dissolving = false;
    chipState.dissolveStartAt = 0;
    chipState.demoFreezeDissolve = null;
    chipState.acidHoles = [];
    chipState.acidMaxCountdown = getAcidTimerDuration();
    chipState.acidCountdown = isAcidModeActive() ? chipState.acidMaxCountdown : 0;
    chipState.foldedTaps = 0;
    chipState.foldedTarget = 10;
    chipState.foldedEndsAt = 0;
    chipState.foldedActive = false;
    chipState.flicking = false;
    chipState.flickLife = 0;
    burntSwipe.active = false;
    burntSwipe.dragX = 0;
    burntSwipe.dragY = 0;
    chipState.respawnAt = 0;
    chipState.respawnProg = playAnim ? 0.001 : 1;
    chipState.respawnTilt = playAnim ? ((Math.random() < 0.5 ? -1 : 1) * (0.14 + Math.random() * 0.14)) : 0;
    chipState.respawnLanded = !playAnim;
    chipState.sogginess = 0;
    chipState.soggyNotified = false;
    chipState.lastBakedSog = 0;
    phys.soggyWave = 0;
    sauceH.fill(0);
    sauceNext.fill(0);
    sauceVx.fill(0);
    sauceVy.fill(0);
    soakMap.fill(0);
    soakNext.fill(0);
    sauceMassTotal = 0;
    pendantDrops.length = 0;
    sauceFlecks.length = 0;
    spiceBubbles.length = 0;
    spiceBubbleTimer = 2.8 + Math.random() * 2.0;
    refreshLiveChipGrid();
    chipBufDirty = true;
    if (playAnim) {
      surfaceToxBlobs.length = 0;
      seedSurfaceFluids(true);
      if (variant === 'folded') showToast('🥟 Редкий чипс! Сложенный вдвое — тапай быстро!', 'green');
      else if (variant === 'burnt') showToast('🖤 Подгорелый чипс! Смахни его, чтобы не сбить комбо!', 'red');
      else if (variant === 'golden') showToast('✨ Золотой чипс в специях! 1 тап = МЕГА-КРИТ!', 'green');
    }
    syncIntegrityHud();
    syncVariantAndAcidPills();
    Haptics.syncOverlay();
  }

  // PHOTOREALISTIC BRITTLE MICRO-FRACTURE GENERATOR
  // Creates organic high-frequency crystalline stress fractures that taper from sharp root to hair-fine tips!
  function addProceduralCrack(sx, sy, severity = 1, isCenterHit = false) {
    const chipId = state.currentChip;
    const ox = Math.max(-0.38, Math.min(0.38, sx));
    const oy = Math.max(-0.38, Math.min(0.38, sy));
    const segments = [];

    // Impact stress starburst when tapping the middle vs crisp fissure when chipping an edge
    const mainBranches = isCenterHit ? (severity >= 2 ? 4 : 3) : (severity >= 2 ? 2 : 1);
    const baseAngle = isCenterHit
      ? Math.random() * Math.PI * 2
      : Math.atan2(liveCenterY - oy, liveCenterX - ox) + (Math.random() - 0.5) * 0.7;

    // Tiny micro-flake stress pit right at center impact origin
    if (isCenterHit) {
      chipState.crackPores.push({ x: ox, y: oy, r: 1.0 + Math.random() * 1.1, rot: Math.random() * Math.PI });
      if (chipState.crackPores.length > 36) chipState.crackPores.shift();
    }

    for (let b = 0; b < mainBranches; b++) {
      let cx = ox;
      let cy = oy;
      let ang = baseAngle + (b / mainBranches) * (isCenterHit ? Math.PI * 2 : 1.15) + (Math.random() - 0.5) * 0.65;
      // On Lay's, gently bias fractures along or across the -42° corrugated grooves!
      if (chipId === 1 && Math.random() < 0.55) {
        const grooveAng = -0.733 + (Math.random() < 0.5 ? 0 : Math.PI * 0.5) + (Math.random() < 0.5 ? 0 : Math.PI);
        ang = ang * 0.4 + grooveAng * 0.6;
      }

      const maxSteps = (chipId === 3 ? 7 : 10) + Math.floor(Math.random() * 5) + severity * 2;
      const pts = [{ x: cx, y: cy }];

      for (let s = 0; s < maxSteps; s++) {
        // High-frequency crisp brittle micro-segments (3-7px real length!)
        const stepLen = (chipId === 3 ? 0.011 : 0.013) + Math.random() * 0.014;
        // Sharp crystalline micro-zigzags with organic drift
        const kink = (Math.random() - 0.5) * (chipId === 3 ? 0.92 : 0.68);
        ang += kink;
        cx += Math.cos(ang) * stepLen;
        cy += Math.sin(ang) * stepLen;
        pts.push({ x: cx, y: cy });

        // Fine spiderweb secondary hairlines forking off at brittle angles (35°–68°)
        if (s >= 2 && s < maxSteps - 2 && Math.random() < 0.28) {
          const forkPts = [{ x: cx, y: cy }];
          let fx = cx, fy = cy;
          const side = Math.random() < 0.5 ? 1 : -1;
          let fAng = ang + side * (0.58 + Math.random() * 0.55);
          const fSteps = 4 + Math.floor(Math.random() * 4);
          for (let fs = 0; fs < fSteps; fs++) {
            const fl = 0.009 + Math.random() * 0.012;
            fAng += (Math.random() - 0.5) * 0.62;
            fx += Math.cos(fAng) * fl;
            fy += Math.sin(fAng) * fl;
            forkPts.push({ x: fx, y: fy });
            if (!isOnLiveChip(fx, fy)) break;
          }
          segments.push({ pts: forkPts, rootW: 0.62 + Math.random() * 0.25, tier: 1 });
          if (Math.random() < 0.45) {
            chipState.crackPores.push({ x: cx, y: cy, r: 0.75 + Math.random() * 0.75, rot: Math.random() * Math.PI });
          }
        }

        // Stop naturally once crack runs out to the rim
        if (!isOnLiveChip(cx, cy)) break;
      }

      if (pts.length >= 3) {
        segments.push({
          pts,
          rootW: (isCenterHit ? 1.15 : 0.95) + severity * 0.22 + Math.random() * 0.25,
          tier: 0
        });
      }
    }

    chipState.cracks.push(...segments);
    if (chipState.cracks.length > 72) chipState.cracks.splice(0, chipState.cracks.length - 72);
    chipBufDirty = true;
  }

  // EDGE-ONLY, TOPOLOGICALLY SAFE SNAP-OFF FRACTURE!
  // 1) ONLY allows snapping when tapping near an outer rim (center taps strictly make cracks only!)
  // 2) Runs 64x64 BFS connected-component check BEFORE carving so NO chip can EVER split in the middle or leave floating fragments!
  function snapOffRealChunk(tapLX, tapLY, isCrit, chipDrawX, chipDrawY, curScale) {
    if (!liveGridReady || liveRimPoints.length < 10) return false;
    if (livePixels / liveBasePixels < 0.38) return false;

    // Soggy chips bend & flex instead of snapping crisp brittle chunks off their edges!
    if (chipState.sogginess > 0.62 && Math.random() < (chipState.sogginess - 0.45) * 1.45) {
      return false;
    }

    // 1. Measure distance from tap to closest live outer rim point
    let bestRim = null;
    let bestDist = 1e9;
    for (let i = 0; i < liveRimPoints.length; i++) {
      const rp = liveRimPoints[i];
      const d = Math.hypot(rp.x - tapLX, rp.y - tapLY);
      if (d < bestDist) {
        bestDist = d;
        bestRim = rp;
      }
    }
    if (!bestRim) return false;

    // STRICT EDGE-ONLY CHECK: if player tapped inside the body/middle of the chip -> cracks ONLY!
    const edgeThreshold = state.currentChip === 3 ? 0.068 : 0.095;
    if (bestDist > edgeThreshold) return false;

    // Extra waist protection on narrow/curved chips (Cheetos & Pringles): prefer outer ends/rims, never sever middle waist!
    const rimRadius = Math.hypot(bestRim.x - liveCenterX, bestRim.y - liveCenterY);
    const minRimFactor = (state.currentChip === 3 || state.currentChip === 2) ? 0.52 : 0.36;
    if (rimRadius < liveMaxRimRadius * minRimFactor) return false;

    // Outward normal away from chip center & tangent along rim
    let outX = bestRim.x - liveCenterX;
    let outY = bestRim.y - liveCenterY;
    const oLen = Math.hypot(outX, outY) || 1;
    outX /= oLen;
    outY /= oLen;
    const tanX = -outY;
    const tanY = outX;

    // Realistic small crispy edge bite dimensions (never huge middle-splitting canyons!)
    const sizeScale = state.currentChip === 3 ? 0.78 : 1.0;
    const depth = ((isCrit ? 0.092 : 0.064) + Math.random() * 0.024) * sizeScale;
    const halfSpan = ((isCrit ? 0.096 : 0.068) + Math.random() * 0.024) * sizeScale;
    const outPad = 0.11;

    // Organic jagged 9-vertex edge flake polygon
    const pOuterL = { x: bestRim.x - tanX * (halfSpan * 1.25) + outX * outPad, y: bestRim.y - tanY * (halfSpan * 1.25) + outY * outPad };
    const pOuterM = { x: bestRim.x + outX * (outPad * 1.25), y: bestRim.y + outY * (outPad * 1.25) };
    const pOuterR = { x: bestRim.x + tanX * (halfSpan * 1.25) + outX * outPad, y: bestRim.y + tanY * (halfSpan * 1.25) + outY * outPad };

    const jag = () => (Math.random() - 0.5) * 0.018;
    const pEdgeR = { x: bestRim.x + tanX * halfSpan + outX * 0.014, y: bestRim.y + tanY * halfSpan + outY * 0.014 };
    const pCut3  = { x: bestRim.x + tanX * (halfSpan * 0.52) - outX * (depth * 0.72 + jag()), y: bestRim.y + tanY * (halfSpan * 0.52) - outY * (depth * 0.72 + jag()) };
    const pCut2  = { x: bestRim.x + tanX * jag() - outX * (depth + jag()), y: bestRim.y + tanY * jag() - outY * (depth + jag()) };
    const pCut1  = { x: bestRim.x - tanX * (halfSpan * 0.52) - outX * (depth * 0.68 + jag()), y: bestRim.y - tanY * (halfSpan * 0.52) - outY * (depth * 0.68 + jag()) };
    const pEdgeL = { x: bestRim.x - tanX * halfSpan + outX * 0.014, y: bestRim.y - tanY * halfSpan + outY * 0.014 };

    const poly = [pOuterL, pOuterM, pOuterR, pEdgeR, pCut3, pCut2, pCut1, pEdgeL];

    // 2. IRONCLAD BFS CONNECTED-COMPONENT PRE-VALIDATION (Mathematically prevents ANY floating pieces!)
    testMaskCtx.clearRect(0, 0, GRID_N, GRID_N);
    testMaskCtx.globalCompositeOperation = 'source-over';
    testMaskCtx.drawImage(maskSampleCanvas, 0, 0);
    testMaskCtx.globalCompositeOperation = 'destination-out';
    testMaskCtx.fillStyle = '#000';
    testMaskCtx.beginPath();
    poly.forEach((p, idx) => {
      const px = (p.x + 0.5) * GRID_N;
      const py = (p.y + 0.5) * GRID_N;
      if (idx === 0) testMaskCtx.moveTo(px, py);
      else testMaskCtx.lineTo(px, py);
    });
    testMaskCtx.closePath();
    testMaskCtx.fill();
    testMaskCtx.globalCompositeOperation = 'source-over';

    const testData = testMaskCtx.getImageData(0, 0, GRID_N, GRID_N).data;
    const testGrid = new Uint8Array(GRID_N * GRID_N);
    for (let i = 0; i < GRID_N * GRID_N; i++) {
      testGrid[i] = testData[i * 4 + 3] > 55 ? 1 : 0;
    }

    const topo = analyzeGridComponents(testGrid);
    const removed = livePixels - topo.totalSolid;
    // Must remove a meaningful flake AND leave at least 34% solid intact
    if (removed < 7 || topo.largestSize < liveBasePixels * 0.34) return false;

    const orphanCount = topo.totalSolid - topo.largestSize;
    // If carving this polygon would split the chip into 2+ substantial pieces (> 8% secondary island) -> REJECT!
    if (topo.compCount > 1 && orphanCount > topo.totalSolid * 0.08) {
      return false;
    }

    // Collect any tiny micro-orphan corner specks (< 8%) so they get cleanly removed with the chunk (ZERO floating pixels!)
    const newOrphans = [];
    if (topo.compCount > 1 && orphanCount > 0) {
      for (let i = 0; i < GRID_N * GRID_N; i++) {
        if (testGrid[i] && topo.compIds[i] !== topo.largestId) {
          newOrphans.push({ x: i % GRID_N, y: (i / GRID_N) | 0 });
        }
      }
    }

    // 3. Slice the REAL textured snapped-off chunk into a pooled 96x96 canvas (ZERO canvas alloc & ZERO double buffer rebuild!)
    if (chipBufDirty) rebuildChipBuffer(performance.now() * 0.001);
    const flavor = getActiveFlavorObj();

    const chunkSize = CHUNK_CANVAS_SZ;
    const slot = chunkPool[chunkPoolIdx];
    chunkPoolIdx = (chunkPoolIdx + 1) % chunkPool.length;
    const chunkCanvas = slot.c;
    const cCtx = slot.ctx;
    cCtx.clearRect(0, 0, chunkSize, chunkSize);

    const midLX = bestRim.x - outX * (depth * 0.35);
    const midLY = bestRim.y - outY * (depth * 0.35);

    cCtx.save();
    cCtx.translate(chunkSize * 0.5 - midLX * BUF_S, chunkSize * 0.5 - midLY * BUF_S);
    cCtx.beginPath();
    poly.forEach((p, idx) => {
      const px = (p.x + 0.5) * BUF_S;
      const py = (p.y + 0.5) * BUF_S;
      if (idx === 0) cCtx.moveTo(px, py);
      else cCtx.lineTo(px, py);
    });
    cCtx.closePath();
    cCtx.clip();
    cCtx.drawImage(chipBuf, 0, 0);
    if (flavor && sauceMassTotal > 0.08) cCtx.drawImage(sauceBuf, 0, 0);
    cCtx.globalCompositeOperation = 'source-atop';
    cCtx.beginPath();
    [pEdgeR, pCut3, pCut2, pCut1, pEdgeL].forEach((p, idx) => {
      const px = (p.x + 0.5) * BUF_S;
      const py = (p.y + 0.5) * BUF_S;
      if (idx === 0) cCtx.moveTo(px, py);
      else cCtx.lineTo(px, py);
    });
    cCtx.strokeStyle = 'rgba(255, 248, 214, 0.58)';
    cCtx.lineWidth = 1.8;
    cCtx.stroke();
    cCtx.restore();

    // 4. Permanently carve this validated edge flake + micro-orphans OUT using the already-computed testGrid (ZERO extra getImageData!)
    chipState.carvedPolys.push(poly);
    if (newOrphans.length > 0) chipState.orphanCells.push(...newOrphans);
    refreshLiveChipGrid(testGrid);
    addProceduralCrack(pCut2.x, pCut2.y, 1, false);
    chipBufDirty = true;
    sauceBufDirty = true;

    // 5. Launch the REAL snapped-off edge piece with crisp spin & tabletop bounce!
    const wx = chipDrawX + midLX * chipSize * curScale;
    const wy = chipDrawY + midLY * chipSize * curScale;
    const spd = (isCrit ? 180 : 120) + Math.random() * 75;
    brokenChunks.push({
      img: chunkCanvas,
      drawSize: (chunkSize / BUF_S) * chipSize * curScale,
      x: wx,
      y: wy,
      vx: outX * spd + (Math.random() - 0.5) * 40,
      vy: outY * spd - 90 - Math.random() * 50,
      rot: phys.rot,
      vrot: (outX >= 0 ? 1 : -1) * (4.5 + Math.random() * 5.5),
      floorY: stageH - 13 - Math.random() * 16,
      bounced: false,
      life: 1.0
    });

    // Scatter crisp omnidirectional 360° crumbs right from the freshly fractured chip rim!
    const rimChipObj = CHIPS[state.currentChip] || CHIPS[0];
    const rimCrumbs = isTouchMobile ? 5 : 8;
    for (let i = 0; i < rimCrumbs; i++) {
      const ang = (i / rimCrumbs) * Math.PI * 2 + (Math.random() - 0.5) * 0.55;
      const cSpd = 95 + Math.random() * 175;
      crumbs.push({
        x: wx + (Math.random() - 0.5) * 14,
        y: wy + (Math.random() - 0.5) * 14,
        vx: Math.cos(ang) * cSpd + outX * 42,
        vy: Math.sin(ang) * cSpd - 38,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 16,
        sz: 2.6 + Math.random() * 3.8,
        shape: i % 3,
        isPiece: i < 2,
        color: rimChipObj.crumbColors[i % rimChipObj.crumbColors.length],
        bounced: false,
        life: 0.95 + Math.random() * 0.3,
        floorY: stageH - 12 - Math.random() * 20
      });
    }

    // Detach any sauce film, hanging drops & flecks that sat on the broken-off corner
    if (flavor) {
      let burst = 0;
      for (let y = 0; y < SIM_N; y++) {
        const row = y * SIM_N;
        for (let x = 0; x < SIM_N; x++) {
          const idx = row + x;
          if (!simMask[idx] && sauceH[idx] > 0.04) {
            if (burst < 10 && Math.random() < 0.25) {
              const nlx = (x + 0.5) / SIM_N - 0.5;
              const nly = (y + 0.5) / SIM_N - 0.5;
              splashes.push({
                x: chipDrawX + nlx * chipSize * curScale,
                y: chipDrawY + nly * chipSize * curScale,
                vx: outX * (85 + Math.random() * 95) * flavor.splashScale,
                vy: outY * 70 - 55,
                r: 2.8 + Math.random() * 2.8,
                color: flavor.colorMain,
                spec: flavor.colorSpec,
                isToxic: false,
                life: 0.92
              });
              burst++;
            }
            sauceH[idx] = 0;
            soakMap[idx] = 0;
          }
        }
      }
      for (let i = pendantDrops.length - 1; i >= 0; i--) {
        if (!isOnLiveChip(pendantDrops[i].lx, pendantDrops[i].ly)) {
          pendantDrops.splice(i, 1);
        }
      }
      for (let i = sauceFlecks.length - 1; i >= 0; i--) {
        if (!isOnLiveChip(sauceFlecks[i].lx, sauceFlecks[i].ly)) {
          sauceFlecks.splice(i, 1);
        }
      }
    }

    const chipObj = CHIPS[state.currentChip] || CHIPS[0];
    for (let i = 0; i < 6; i++) {
      crumbs.push({
        x: wx + (Math.random() - 0.5) * 18,
        y: wy + (Math.random() - 0.5) * 18,
        vx: outX * (65 + Math.random() * 115) + (Math.random() - 0.5) * 65,
        vy: outY * 55 - 55 - Math.random() * 55,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 14,
        sz: 2.5 + Math.random() * 3.6,
        color: chipObj.crumbColors[i % chipObj.crumbColors.length],
        bounced: false,
        life: 0.95,
        floorY: stageH - 12 - Math.random() * 20
      });
    }
    return true;
  }

  // Draw realistic tapered brittle micro-fractures via multiply blend + delicate catch-light!
  function drawRealisticCracksOntoChip(nowSec, flavor, toxLevel, overdrive) {
    if (chipState.cracks.length === 0 && chipState.crackPores.length === 0) return;

    const chipId = state.currentChip;
    const dmgRatio = 1 - chipState.hp / chipState.maxHp;
    const dmgBoost = 1.0 + dmgRatio * 0.28; // Subtle deepening as integrity drops (never thick cartoon lines!)

    // Per-chip natural fissure color (blends via multiply so potato/cheese grain stays visible!)
    const coreRGB = chipId === 3 ? '96, 26, 0' : '56, 24, 4';
    const occRGB  = chipId === 3 ? '145, 52, 0' : '108, 56, 12';

    // PASS 1: Render dark tapered fissures & micro-shadow occlusion onto offscreen crackBuf
    crackBufCtx.clearRect(0, 0, BUF_S, BUF_S);
    crackBufCtx.lineCap = 'round';
    crackBufCtx.lineJoin = 'round';

    for (const seg of chipState.cracks) {
      const pts = seg.pts;
      const nSegs = pts.length - 1;
      if (nSegs < 1) continue;
      const rW = seg.rootW * dmgBoost;

      for (let i = 0; i < nSegs; i++) {
        const t = i / nSegs;
        // Smooth quadratic taper from crisp root down to whisper-thin 0.26px tip!
        const taper = Math.pow(1 - t, 1.25);
        const w = Math.max(0.26, rW * taper);
        const x0 = (pts[i].x + 0.5) * BUF_S;
        const y0 = (pts[i].y + 0.5) * BUF_S;
        const x1 = (pts[i + 1].x + 0.5) * BUF_S;
        const y1 = (pts[i + 1].y + 0.5) * BUF_S;

        // Soft ambient crease occlusion shadow (subtle depth along fracture valley)
        if (seg.tier === 0 && t < 0.72) {
          crackBufCtx.strokeStyle = `rgba(${occRGB}, ${(0.18 * taper).toFixed(3)})`;
          crackBufCtx.lineWidth = w * 2.3 + 0.8;
          crackBufCtx.beginPath();
          crackBufCtx.moveTo(x0, y0);
          crackBufCtx.lineTo(x1, y1);
          crackBufCtx.stroke();
        }

        // Razor-sharp crisp brittle fissure core
        const alpha = (seg.tier === 0 ? 0.82 : 0.62) * (0.28 + 0.72 * taper);
        crackBufCtx.strokeStyle = `rgba(${coreRGB}, ${alpha.toFixed(3)})`;
        crackBufCtx.lineWidth = w;
        crackBufCtx.beginPath();
        crackBufCtx.moveTo(x0, y0);
        crackBufCtx.lineTo(x1, y1);
        crackBufCtx.stroke();
      }
    }

    // Tiny brittle stress micro-pores/flakes right at impact/junction points
    for (const pore of chipState.crackPores) {
      const px = (pore.x + 0.5) * BUF_S;
      const py = (pore.y + 0.5) * BUF_S;
      crackBufCtx.save();
      crackBufCtx.translate(px, py);
      crackBufCtx.rotate(pore.rot);
      crackBufCtx.fillStyle = `rgba(${coreRGB}, 0.68)`;
      crackBufCtx.beginPath();
      crackBufCtx.moveTo(-pore.r, -pore.r * 0.4);
      crackBufCtx.lineTo(pore.r * 0.4, -pore.r * 0.85);
      crackBufCtx.lineTo(pore.r, pore.r * 0.3);
      crackBufCtx.lineTo(-pore.r * 0.3, pore.r * 0.75);
      crackBufCtx.closePath();
      crackBufCtx.fill();
      crackBufCtx.restore();
    }

    // Clip crackBuf strictly to the live intact chip alpha (0px outside silhouette!)
    crackBufCtx.save();
    crackBufCtx.globalCompositeOperation = 'destination-in';
    crackBufCtx.drawImage(chipBuf, 0, 0);
    crackBufCtx.restore();

    // Composite crackBuf onto chipBuf via MULTIPLY so photorealistic potato/cheese grain blends naturally!
    chipBufCtx.save();
    chipBufCtx.globalCompositeOperation = 'multiply';
    chipBufCtx.drawImage(crackBuf, 0, 0);
    chipBufCtx.restore();

    // PASS 2: Hair-fine catch-light bevel along ONE sunlit edge of wider fracture roots + subtle sauce/toxin seepage!
    chipBufCtx.save();
    chipBufCtx.globalCompositeOperation = 'source-atop';
    chipBufCtx.lineCap = 'round';
    chipBufCtx.lineJoin = 'round';

    for (const seg of chipState.cracks) {
      if (seg.tier !== 0) continue;
      const pts = seg.pts;
      const nSegs = pts.length - 1;
      const rW = seg.rootW * dmgBoost;

      for (let i = 0; i < nSegs; i++) {
        const t = i / nSegs;
        if (t > 0.62) break;
        const taper = Math.pow(1 - t, 1.3);
        const x0 = (pts[i].x + 0.5) * BUF_S;
        const y0 = (pts[i].y + 0.5) * BUF_S;
        const x1 = (pts[i + 1].x + 0.5) * BUF_S;
        const y1 = (pts[i + 1].y + 0.5) * BUF_S;

        // Delicate sunlit crisp edge highlight offset 0.65px toward studio top-left key light
        chipBufCtx.strokeStyle = `rgba(255, 252, 228, ${(0.34 * taper).toFixed(3)})`;
        chipBufCtx.lineWidth = Math.max(0.35, rW * 0.42 * taper);
        chipBufCtx.beginPath();
        chipBufCtx.moveTo(x0 - 0.65, y0 - 0.65);
        chipBufCtx.lineTo(x1 - 0.65, y1 - 0.65);
        chipBufCtx.stroke();

        // Delicate sauce seeping into deep fracture roots
        if (flavor) {
          chipBufCtx.strokeStyle = flavor.colorMain;
          chipBufCtx.globalAlpha = 0.42 * taper;
          chipBufCtx.lineWidth = Math.max(0.35, rW * 0.48 * taper);
          chipBufCtx.beginPath();
          chipBufCtx.moveTo(x0, y0);
          chipBufCtx.lineTo(x1, y1);
          chipBufCtx.stroke();
          chipBufCtx.globalAlpha = 1;
        }

        // Fast dual-stroke neon-green toxic veins inside fracture roots (ZERO shadowBlur GPU stall!)
        if (toxLevel > 0.22) {
          const pulse = 0.55 + 0.45 * Math.sin(nowSec * (overdrive ? 12 : 5));
          const a = toxLevel * pulse * taper;
          chipBufCtx.strokeStyle = `rgba(92, 255, 108, ${(a * 0.28).toFixed(3)})`;
          chipBufCtx.lineWidth = Math.max(1.2, rW * (overdrive ? 1.7 : 1.25) * taper);
          chipBufCtx.beginPath();
          chipBufCtx.moveTo(x0, y0);
          chipBufCtx.lineTo(x1, y1);
          chipBufCtx.stroke();

          chipBufCtx.strokeStyle = `rgba(148, 255, 152, ${(a * 0.72).toFixed(3)})`;
          chipBufCtx.lineWidth = Math.max(0.4, rW * 0.46 * taper);
          chipBufCtx.beginPath();
          chipBufCtx.moveTo(x0, y0);
          chipBufCtx.lineTo(x1, y1);
          chipBufCtx.stroke();
        }
      }
    }
    chipBufCtx.restore();
  }

  // Helper: draw base photorealistic chip sprite (supports realistic double-folded variant!)
  function drawBaseChipSprite(targetCtx, img, size) {
    if (chipState.variant !== 'folded') {
      targetCtx.drawImage(img, 0, 0, size, size);
      return;
    }
    // Realistic DOUBLE-FOLDED CHIP: two natural overlapping folded potato layers with genuine cast fold shadow!
    const half = size * 0.5;
    targetCtx.save();

    // 1. Back tucked chip layer (slightly deeper toasted amber in inner-fold shadow, peeking out upper-right)
    targetCtx.save();
    targetCtx.translate(half + size * 0.068, half - size * 0.022);
    targetCtx.rotate(0.24);
    targetCtx.scale(0.88, 0.86);
    targetCtx.filter = 'brightness(0.76) contrast(1.08) saturate(1.12)';
    targetCtx.drawImage(img, -half, -half, size, size);
    targetCtx.restore();

    // 2. Soft dark contact-occlusion shadow cast inside the tucked crease onto the back layer
    targetCtx.save();
    targetCtx.globalCompositeOperation = 'source-atop';
    const creaseShadow = targetCtx.createLinearGradient(size * 0.32, size * 0.62, size * 0.64, size * 0.30);
    creaseShadow.addColorStop(0, 'rgba(34, 12, 0, 0.62)');
    creaseShadow.addColorStop(0.55, 'rgba(48, 18, 2, 0.28)');
    creaseShadow.addColorStop(1, 'rgba(48, 18, 2, 0)');
    targetCtx.fillStyle = creaseShadow;
    targetCtx.fillRect(0, 0, size, size);
    targetCtx.restore();

    // 3. Front folded-over half: genuine curved ruffled chip layer overlapping from lower-left with soft real drop-shadow!
    targetCtx.save();
    targetCtx.shadowColor = 'rgba(28, 9, 0, 0.58)';
    targetCtx.shadowBlur = size * 0.052;
    targetCtx.shadowOffsetX = size * 0.022;
    targetCtx.shadowOffsetY = -size * 0.012;
    targetCtx.translate(half - size * 0.064, half + size * 0.048);
    targetCtx.rotate(-0.22);
    targetCtx.scale(0.84, 0.78);
    targetCtx.filter = 'brightness(1.04) saturate(1.05)';
    targetCtx.drawImage(img, -half, -half, size, size);
    targetCtx.restore();

    // 4. Delicate warm golden catch-light along the curved upper fold lip (zero flat cartoon lines!)
    targetCtx.save();
    targetCtx.globalCompositeOperation = 'source-atop';
    const foldGlow = targetCtx.createRadialGradient(size * 0.42, size * 0.44, size * 0.02, size * 0.42, size * 0.44, size * 0.28);
    foldGlow.addColorStop(0, 'rgba(255, 248, 206, 0.22)');
    foldGlow.addColorStop(1, 'rgba(255, 248, 206, 0)');
    targetCtx.fillStyle = foldGlow;
    targetCtx.fillRect(0, 0, size, size);
    targetCtx.restore();

    targetCtx.restore();
  }

  // Rebuild offscreen alpha-masked chip sprite with rare variants, edge bites, acid dissolution holes & micro-cracks!
  function rebuildChipBuffer(nowSec) {
    const chipObj = CHIPS[state.currentChip] || CHIPS[0];
    const img = chipImages[chipObj.assetKey];
    if (!img || !img.complete || img.naturalWidth === 0) return;

    chipBufCtx.clearRect(0, 0, BUF_S, BUF_S);
    chipBufCtx.globalCompositeOperation = 'source-over';
    drawBaseChipSprite(chipBufCtx, img, BUF_S);

    // 1. Carve validated edge bites & tiny orphan specks cleanly out of the chip silhouette
    if (chipState.carvedPolys.length > 0 || chipState.orphanCells.length > 0) {
      chipBufCtx.save();
      chipBufCtx.globalCompositeOperation = 'destination-out';
      chipBufCtx.fillStyle = '#000';
      for (const poly of chipState.carvedPolys) {
        chipBufCtx.beginPath();
        poly.forEach((p, idx) => {
          const px = (p.x + 0.5) * BUF_S;
          const py = (p.y + 0.5) * BUF_S;
          if (idx === 0) chipBufCtx.moveTo(px, py);
          else chipBufCtx.lineTo(px, py);
        });
        chipBufCtx.closePath();
        chipBufCtx.fill();
      }
      const cellPx = BUF_S / GRID_N;
      for (const cell of chipState.orphanCells) {
        chipBufCtx.fillRect((cell.x - 0.5) * cellPx, (cell.y - 0.5) * cellPx, cellPx * 2.0, cellPx * 2.0);
      }
      chipBufCtx.restore();
    }

    const flavor = getActiveFlavorObj();
    const overdrive = isOverdriveActive();
    const toxLevel = overdrive ? 1 : Math.max(getActiveToxinObj() ? 0.5 : 0, state.toxicity / 100);

    // 1B. Rare Chip Photorealistic Surface Treatments (Burnt charred blisters / Golden 24K spice glaze!)
    if (chipState.variant === 'burnt') {
      chipBufCtx.save();
      chipBufCtx.globalCompositeOperation = 'source-atop';
      // Photorealistic oven-charred gradient: smoky toasted dark mahogany center -> crispy blackened scorched rim!
      const bGrad = chipBufCtx.createRadialGradient(BUF_S * 0.46, BUF_S * 0.48, BUF_S * 0.05, BUF_S * 0.5, BUF_S * 0.5, BUF_S * 0.42);
      bGrad.addColorStop(0, 'rgba(92, 46, 16, 0.62)');
      bGrad.addColorStop(0.48, 'rgba(38, 16, 6, 0.82)');
      bGrad.addColorStop(0.78, 'rgba(14, 7, 4, 0.93)');
      bGrad.addColorStop(1, 'rgba(6, 3, 2, 0.97)');
      chipBufCtx.fillStyle = bGrad;
      chipBufCtx.fillRect(0, 0, BUF_S, BUF_S);

      // Irregular asymmetric charred fry patches (natural scorched edges, never polka dots!)
      const patches = [
        [0.26, 0.52, 0.24, 0.14, -0.5],
        [0.68, 0.34, 0.22, 0.13, 0.45],
        [0.58, 0.70, 0.25, 0.12, -0.3],
        [0.38, 0.28, 0.19, 0.10, 0.25]
      ];
      for (const [px, py, rx, ry, rot] of patches) {
        chipBufCtx.save();
        chipBufCtx.translate(px * BUF_S, py * BUF_S);
        chipBufCtx.rotate(rot);
        chipBufCtx.scale(1, ry / rx);
        const sg = chipBufCtx.createRadialGradient(0, 0, 2, 0, 0, rx * BUF_S);
        sg.addColorStop(0, 'rgba(8, 4, 2, 0.86)');
        sg.addColorStop(0.65, 'rgba(20, 9, 4, 0.42)');
        sg.addColorStop(1, 'rgba(20, 9, 4, 0)');
        chipBufCtx.fillStyle = sg;
        chipBufCtx.beginPath();
        chipBufCtx.arc(0, 0, rx * BUF_S, 0, Math.PI * 2);
        chipBufCtx.fill();
        chipBufCtx.restore();
      }
      chipBufCtx.restore();
    } else if (chipState.variant === 'golden') {
      chipBufCtx.save();
      chipBufCtx.globalCompositeOperation = 'source-atop';
      // Rich 24K liquid-gold metallic glaze with diagonal specular reflection band!
      const gGrad = chipBufCtx.createLinearGradient(BUF_S * 0.1, BUF_S * 0.1, BUF_S * 0.9, BUF_S * 0.9);
      gGrad.addColorStop(0, 'rgba(255, 246, 152, 0.48)');
      gGrad.addColorStop(0.28, 'rgba(255, 206, 26, 0.56)');
      gGrad.addColorStop(0.46, 'rgba(255, 255, 214, 0.68)');
      gGrad.addColorStop(0.62, 'rgba(242, 162, 6, 0.54)');
      gGrad.addColorStop(0.84, 'rgba(208, 118, 0, 0.46)');
      gGrad.addColorStop(1, 'rgba(255, 228, 96, 0.52)');
      chipBufCtx.fillStyle = gGrad;
      chipBufCtx.fillRect(0, 0, BUF_S, BUF_S);

      // Gourmet spiced gold dusting: smoked paprika, cayenne flakes, golden sugar crystals & herb specks!
      const spiceColors = ['#d92408', '#ff4d12', '#fff8c2', '#ffb814', '#2c9e34', '#b81606'];
      for (let k = 0; k < 68; k++) {
        const a = k * 2.39996;
        const rad = 0.04 + Math.sqrt((k + 0.5) / 68) * 0.37;
        const px = (0.5 + Math.cos(a) * rad) * BUF_S;
        const py = (0.5 + Math.sin(a) * rad) * BUF_S;
        const col = spiceColors[k % spiceColors.length];
        chipBufCtx.fillStyle = col;
        chipBufCtx.save();
        chipBufCtx.translate(px, py);
        chipBufCtx.rotate(a);
        const rw = (k % 3 === 0) ? 3.1 : 2.0;
        const rh = (k % 3 === 0) ? 1.6 : 1.3;
        chipBufCtx.beginPath();
        chipBufCtx.ellipse(0, 0, rw, rh, 0, 0, Math.PI * 2);
        chipBufCtx.fill();
        chipBufCtx.restore();
      }
      chipBufCtx.restore();
    }

    // 2. Delicate photorealistic broken potato/snack edge bevel + subtle chemical tint
    chipBufCtx.save();
    chipBufCtx.globalCompositeOperation = 'source-atop';

    if (chipState.carvedPolys.length > 0) {
      chipBufCtx.lineJoin = 'round';
      chipBufCtx.lineCap = 'round';
      for (const poly of chipState.carvedPolys) {
        chipBufCtx.beginPath();
        for (let k = 3; k < poly.length; k++) {
          const px = (poly[k].x + 0.5) * BUF_S;
          const py = (poly[k].y + 0.5) * BUF_S;
          if (k === 3) chipBufCtx.moveTo(px, py);
          else chipBufCtx.lineTo(px, py);
        }
        chipBufCtx.strokeStyle = state.currentChip === 3 ? 'rgba(255, 224, 152, 0.52)' : 'rgba(255, 248, 214, 0.56)';
        chipBufCtx.lineWidth = 2.2;
        chipBufCtx.stroke();
        chipBufCtx.strokeStyle = 'rgba(84, 38, 8, 0.34)';
        chipBufCtx.lineWidth = 0.85;
        chipBufCtx.stroke();
      }
    }

    if (toxLevel > 0.25) {
      const grad = chipBufCtx.createRadialGradient(BUF_S * 0.5, BUF_S * 0.5, BUF_S * 0.16, BUF_S * 0.5, BUF_S * 0.5, BUF_S * 0.48);
      grad.addColorStop(0, 'rgba(60, 255, 80, 0)');
      grad.addColorStop(0.75, `rgba(60, 255, 80, ${(toxLevel * 0.10).toFixed(3)})`);
      grad.addColorStop(1, `rgba(42, 255, 78, ${(toxLevel * 0.28).toFixed(3)})`);
      chipBufCtx.fillStyle = grad;
      chipBufCtx.fillRect(0, 0, BUF_S, BUF_S);
    }
    chipBufCtx.restore();

    // 2B. Spatial Moisture / Sogginess Darkening & Damp Stain (real chip turns darker, oil/sauce-soaked & translucent-damp!)
    if (chipState.sogginess > 0.04) {
      const sDst = soakOutImg.data;
      const [stR, stG, stB] = flavor ? hexToRgb(flavor.colorDark) : [128, 72, 18];
      for (let i = 0; i < SIM_LEN; i++) {
        const o = i * 4;
        const sv = simMask[i] ? soakMap[i] : 0;
        if (sv <= 0.02) {
          sDst[o] = 255; sDst[o + 1] = 255; sDst[o + 2] = 255; sDst[o + 3] = 0;
          continue;
        }
        // Rich warm-amber oil/sauce darkening via multiply (makes dry crisp potato look unmistakably wet & soggy!)
        const k = Math.min(1, sv * 1.25);
        const targetR = 122 * 0.70 + stR * 0.30;
        const targetG = 72 * 0.70 + stG * 0.30;
        const targetB = 22 * 0.70 + stB * 0.30;
        sDst[o]     = Math.round(255 - (255 - targetR) * k * 0.74);
        sDst[o + 1] = Math.round(255 - (255 - targetG) * k * 0.78);
        sDst[o + 2] = Math.round(255 - (255 - targetB) * k * 0.82);
        sDst[o + 3] = Math.round(Math.min(255, k * 245));
      }
      soakOutCtx.putImageData(soakOutImg, 0, 0);

      chipBufCtx.save();
      chipBufCtx.globalCompositeOperation = 'multiply';
      chipBufCtx.imageSmoothingEnabled = true;
      chipBufCtx.imageSmoothingQuality = 'high';
      chipBufCtx.drawImage(soakOutBuf, 0, 0, BUF_S, BUF_S);
      chipBufCtx.restore();

      // Re-clip strictly to live chip alpha after multiply
      chipBufCtx.save();
      chipBufCtx.globalCompositeOperation = 'destination-in';
      drawBaseChipSprite(chipBufCtx, img, BUF_S);
      chipBufCtx.restore();
      if (chipState.carvedPolys.length > 0 || chipState.orphanCells.length > 0) {
        chipBufCtx.save();
        chipBufCtx.globalCompositeOperation = 'destination-out';
        chipBufCtx.fillStyle = '#000';
        for (const poly of chipState.carvedPolys) {
          chipBufCtx.beginPath();
          poly.forEach((p, idx) => {
            const px = (p.x + 0.5) * BUF_S;
            const py = (p.y + 0.5) * BUF_S;
            if (idx === 0) chipBufCtx.moveTo(px, py);
            else chipBufCtx.lineTo(px, py);
          });
          chipBufCtx.closePath();
          chipBufCtx.fill();
        }
        const cellPx = BUF_S / GRID_N;
        for (const cell of chipState.orphanCells) {
          chipBufCtx.fillRect((cell.x - 0.5) * cellPx, (cell.y - 0.5) * cellPx, cellPx * 2.0, cellPx * 2.0);
        }
        chipBufCtx.restore();
      }
    }

    // 3. Photorealistic tapered micro-fractures blended via multiply + subtle sunlit catch-light!
    drawRealisticCracksOntoChip(nowSec, flavor, toxLevel, overdrive);

    // 4. Active Acid Corrosion Dissolution Holes (melts chip away with glowing sizzling neon-green acid rims!)
    if (chipState.dissolving && chipState.acidHoles.length > 0) {
      const prog = chipState.demoFreezeDissolve != null
        ? chipState.demoFreezeDissolve
        : Math.min(1, Math.max(0, (Date.now() - chipState.dissolveStartAt) / chipState.dissolveDuration));

      // First draw glowing sizzling acid corona around every expanding corrosion hole inside chip
      chipBufCtx.save();
      chipBufCtx.globalCompositeOperation = 'source-atop';
      for (const h of chipState.acidHoles) {
        const localP = Math.max(0, Math.min(1, (prog - h.delay) / Math.max(0.18, 1 - h.delay)));
        if (localP <= 0) continue;
        const rad = h.maxR * Math.pow(localP, 0.78) * BUF_S;
        const hx = (h.lx + 0.5) * BUF_S;
        const hy = (h.ly + 0.5) * BUF_S;
        const rimG = chipBufCtx.createRadialGradient(hx, hy, Math.max(1, rad * 0.72), hx, hy, rad + 15);
        rimG.addColorStop(0, 'rgba(210, 255, 132, 0.96)');
        rimG.addColorStop(0.45, 'rgba(64, 255, 86, 0.85)');
        rimG.addColorStop(1, 'rgba(22, 175, 42, 0)');
        chipBufCtx.fillStyle = rimG;
        chipBufCtx.beginPath();
        chipBufCtx.arc(hx, hy, rad + 15, 0, Math.PI * 2);
        chipBufCtx.fill();
      }
      chipBufCtx.restore();

      // Carve the dissolved holes cleanly OUT of the chip with organic jagged edges!
      chipBufCtx.save();
      chipBufCtx.globalCompositeOperation = 'destination-out';
      chipBufCtx.fillStyle = '#000';
      for (const h of chipState.acidHoles) {
        const localP = Math.max(0, Math.min(1, (prog - h.delay) / Math.max(0.18, 1 - h.delay)));
        if (localP <= 0.02) continue;
        const rad = h.maxR * Math.pow(localP, 0.78) * BUF_S;
        const hx = (h.lx + 0.5) * BUF_S;
        const hy = (h.ly + 0.5) * BUF_S;
        chipBufCtx.beginPath();
        const verts = 16;
        for (let v = 0; v < verts; v++) {
          const ang = (v / verts) * Math.PI * 2 + h.rot;
          const wr = rad * (0.89 + 0.11 * Math.sin(v * 2.0 + h.seed) + 0.06 * Math.cos(v * 3.0 - h.seed));
          const vx = hx + Math.cos(ang) * wr;
          const vy = hy + Math.sin(ang) * wr;
          if (v === 0) chipBufCtx.moveTo(vx, vy);
          else chipBufCtx.lineTo(vx, vy);
        }
        chipBufCtx.closePath();
        chipBufCtx.fill();
      }
      chipBufCtx.restore();
    }

    // 5. Directional Scene Lighting, Rim-Light & Micro-Specular Baked into Chip Buffer (0 extra FPS cost!)
    if (!chipState.dissolving) {
      const lp = getSceneLightProfile();
      chipBufCtx.save();
      chipBufCtx.globalCompositeOperation = 'source-atop';

      // Directional ambient shading gradient (key-lit crest -> soft depth underside!)
      const keyGrad = chipBufCtx.createLinearGradient(
        BUF_S * (0.5 + lp.keyX * 0.45), BUF_S * (0.5 + lp.keyY * 0.45),
        BUF_S * (0.5 - lp.keyX * 0.48), BUF_S * (0.5 - lp.keyY * 0.48)
      );
      keyGrad.addColorStop(0, lp.chipKeyColor);
      keyGrad.addColorStop(0.52, 'rgba(0, 0, 0, 0)');
      keyGrad.addColorStop(1, lp.chipShadeColor);
      chipBufCtx.fillStyle = keyGrad;
      chipBufCtx.fillRect(0, 0, BUF_S, BUF_S);

      // Opposite/side environmental rim reflection (e.g., green bioreactor rim in Factory, moon/lantern rim at night!)
      if (lp.rimColor) {
        const rimGrad = chipBufCtx.createRadialGradient(
          BUF_S * lp.rimX, BUF_S * lp.rimY, BUF_S * 0.04,
          BUF_S * lp.rimX, BUF_S * lp.rimY, BUF_S * 0.56
        );
        rimGrad.addColorStop(0, lp.rimColor);
        rimGrad.addColorStop(0.6, 'rgba(0, 0, 0, 0)');
        chipBufCtx.fillStyle = rimGrad;
        chipBufCtx.fillRect(0, 0, BUF_S, BUF_S);
      }

      // Secondary warm lantern bounce on Winter Night lower-left edge!
      if (lp.bounceColor) {
        const bGrad = chipBufCtx.createRadialGradient(
          BUF_S * lp.bounceX, BUF_S * lp.bounceY, BUF_S * 0.02,
          BUF_S * lp.bounceX, BUF_S * lp.bounceY, BUF_S * 0.44
        );
        bGrad.addColorStop(0, lp.bounceColor);
        bGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        chipBufCtx.fillStyle = bGrad;
        chipBufCtx.fillRect(0, 0, BUF_S, BUF_S);
      }
      chipBufCtx.restore();
    }

    chipState.lastBakedSog = chipState.sogginess;
    chipBufDirty = false;
    HdrFxLayer.markChipTextureDirty();
    // Snapshot baked chipBuf into an immutable GPU HTMLImageElement on mobile so renderFrame()
    // executes ZERO mutable canvas->canvas GPUProcess sync barriers per frame!
    if (isTouchMobile && typeof refreshChipSnapImage === 'function') {
      refreshChipSnapImage();
    }
  }

  const chipSnapImg = new Image();
  let chipSnapReady = false;
  let chipSnapGen = 0;
  function refreshChipSnapImage() {
    const gen = ++chipSnapGen;
    chipSnapReady = false;
    try {
      const url = chipBuf.toDataURL('image/png');
      chipSnapImg.onload = () => { if (gen === chipSnapGen) chipSnapReady = true; };
      chipSnapImg.src = url;
    } catch (_) {
      chipSnapReady = false;
    }
  }

  // ==================== HARDWARE TIER, IMMUTABLE GPU SPRITE TEXTURES & VOLUMETRIC LAYER ====================
  // Note: iOS Safari intentionally caps navigator.hardwareConcurrency to 4 on ALL iPhones (even iPhone 17 Pro Max!)
  // as an anti-fingerprinting measure — exclude iOS from the <=4-core heuristic so modern iPhones never falsely
  // enter perf-lite on boot (the real <33 FPS runtime watchdog still kicks in automatically on truly slow hardware!).
  const perfState = {
    lowEndHW: (typeof navigator !== 'undefined' && (
        (!isIOSDevice && navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4)
        || (navigator.deviceMemory && navigator.deviceMemory <= 4)
        || (navigator.connection && navigator.connection.saveData === true)
      ))
      || (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches),
    lite: false,
    avgDt: 0.0167,
    slowFrames: 0,
    fastFrames: 0,
    rafPaused: false
  };
  if (perfState.lowEndHW) {
    perfState.lite = true;
    gameShell.classList.add('perf-lite');
  }

  // Single reusable scratch canvas to bake ALL static sprites into immutable HTMLImageElement GPU textures!
  // Eliminates 21+ mutable offscreen <canvas> IOSurfaces & per-frame iOS WebKit GPUProcess sync barriers!
  const _sprBakeCanvas = document.createElement('canvas');
  const _sprBakeCtx = _sprBakeCanvas.getContext('2d');

  function makeRadialSprite(size, stops) {
    _sprBakeCanvas.width = size;
    _sprBakeCanvas.height = size;
    _sprBakeCtx.clearRect(0, 0, size, size);
    const r = size * 0.5;
    const grad = _sprBakeCtx.createRadialGradient(r, r, 0, r, r, r);
    for (let i = 0; i < stops.length; i++) grad.addColorStop(stops[i][0], stops[i][1]);
    _sprBakeCtx.fillStyle = grad;
    _sprBakeCtx.fillRect(0, 0, size, size);
    const img = new Image();
    img.src = _sprBakeCanvas.toDataURL('image/png');
    return img;
  }

  function makeSnowflakeSprite() {
    const size = 32;
    _sprBakeCanvas.width = size;
    _sprBakeCanvas.height = size;
    _sprBakeCtx.clearRect(0, 0, size, size);
    const c = size * 0.5;
    const grad = _sprBakeCtx.createRadialGradient(c, c, 0, c, c, c);
    grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
    grad.addColorStop(0.28, 'rgba(232, 248, 255, 0.92)');
    grad.addColorStop(0.62, 'rgba(148, 214, 255, 0.28)');
    grad.addColorStop(1, 'rgba(120, 196, 255, 0)');
    _sprBakeCtx.fillStyle = grad;
    _sprBakeCtx.fillRect(0, 0, size, size);
    const img = new Image();
    img.src = _sprBakeCanvas.toDataURL('image/png');
    return img;
  }

  function drawSprSafe(targetCtx, spr, x, y, w, h) {
    if (!spr) return;
    if (spr.tagName === 'IMG' && (!spr.complete || !spr.naturalWidth)) return;
    targetCtx.drawImage(spr, x, y, w, h);
  }

  // Pre-baked immutable HTMLImageElement glow/smoke/shadow sprites (ZERO offscreen canvas sync stalls!)
  const fxSprites = {
    shadowWarm:  makeRadialSprite(96, [[0, 'rgba(18, 7, 1, 0.72)'], [0.36, 'rgba(22, 9, 2, 0.42)'], [0.72, 'rgba(22, 9, 2, 0.12)'], [1, 'rgba(22, 9, 2, 0)']]),
    shadowIce:   makeRadialSprite(96, [[0, 'rgba(10, 26, 54, 0.62)'], [0.38, 'rgba(16, 38, 74, 0.34)'], [0.74, 'rgba(20, 44, 84, 0.10)'], [1, 'rgba(20, 44, 84, 0)']]),
    shadowNight: makeRadialSprite(96, [[0, 'rgba(4, 10, 26, 0.76)'], [0.38, 'rgba(6, 14, 34, 0.44)'], [0.74, 'rgba(8, 18, 42, 0.12)'], [1, 'rgba(8, 18, 42, 0)']]),
    shadowSlate: makeRadialSprite(96, [[0, 'rgba(3, 10, 9, 0.76)'], [0.38, 'rgba(5, 14, 13, 0.42)'], [0.74, 'rgba(6, 16, 15, 0.12)'], [1, 'rgba(6, 16, 15, 0)']]),
    glowGold:    makeRadialSprite(64, [[0, 'rgba(255, 246, 178, 0.92)'], [0.32, 'rgba(255, 198, 64, 0.44)'], [0.70, 'rgba(255, 148, 20, 0.12)'], [1, 'rgba(255, 140, 0, 0)']]),
    glowWarm:    makeRadialSprite(64, [[0, 'rgba(255, 224, 142, 0.85)'], [0.38, 'rgba(255, 166, 62, 0.34)'], [0.75, 'rgba(240, 120, 24, 0.08)'], [1, 'rgba(240, 120, 24, 0)']]),
    glowGreen:   makeRadialSprite(64, [[0, 'rgba(154, 255, 164, 0.92)'], [0.34, 'rgba(68, 245, 104, 0.42)'], [0.72, 'rgba(24, 190, 62, 0.10)'], [1, 'rgba(24, 190, 62, 0)']]),
    glowCyan:    makeRadialSprite(64, [[0, 'rgba(230, 248, 255, 0.88)'], [0.36, 'rgba(136, 212, 255, 0.36)'], [0.72, 'rgba(72, 164, 240, 0.08)'], [1, 'rgba(72, 164, 240, 0)']]),
    glowRed:     makeRadialSprite(64, [[0, 'rgba(255, 164, 120, 0.88)'], [0.36, 'rgba(255, 68, 34, 0.38)'], [0.74, 'rgba(200, 24, 12, 0.08)'], [1, 'rgba(200, 24, 12, 0)']]),
    glowWhite:   makeRadialSprite(64, [[0, 'rgba(255, 255, 255, 0.90)'], [0.38, 'rgba(232, 244, 255, 0.32)'], [0.75, 'rgba(200, 224, 255, 0.06)'], [1, 'rgba(200, 224, 255, 0)']]),
    smokeAsh:    makeRadialSprite(64, [[0, 'rgba(182, 170, 160, 0.62)'], [0.55, 'rgba(112, 98, 90, 0.28)'], [1, 'rgba(64, 52, 46, 0)']]),
    steamPuff:   makeRadialSprite(64, [[0, 'rgba(255, 252, 246, 0.66)'], [0.46, 'rgba(236, 244, 255, 0.30)'], [0.80, 'rgba(220, 234, 248, 0.09)'], [1, 'rgba(215, 232, 250, 0)']]),
    labBubble:   (() => {
      const c = document.createElement('canvas');
      c.width = c.height = 32;
      const g = c.getContext('2d');
      // Submerged refractive emerald liquid sphere (soft translucent rim + caustic glow + pinhole specular)
      const body = g.createRadialGradient(16, 16, 2, 16, 16, 14.5);
      body.addColorStop(0.00, 'rgba(130, 255, 162, 0.06)');
      body.addColorStop(0.62, 'rgba(92, 248, 134, 0.16)');
      body.addColorStop(0.84, 'rgba(182, 255, 202, 0.52)');
      body.addColorStop(0.95, 'rgba(224, 255, 234, 0.36)');
      body.addColorStop(1.00, 'rgba(140, 255, 170, 0)');
      g.fillStyle = body;
      g.beginPath(); g.arc(16, 16, 14.5, 0, Math.PI * 2); g.fill();
      // Subtle lower-right transmitted caustic crescent
      const caust = g.createRadialGradient(20.5, 21.0, 0.5, 20.5, 21.0, 6.2);
      caust.addColorStop(0, 'rgba(185, 255, 204, 0.44)');
      caust.addColorStop(1, 'rgba(120, 255, 155, 0)');
      g.fillStyle = caust;
      g.beginPath(); g.arc(20.5, 21.0, 6.2, 0, Math.PI * 2); g.fill();
      // Tiny crisp upper-left glass specular pinpoint
      const spec = g.createRadialGradient(11.2, 10.8, 0.2, 11.2, 10.8, 3.6);
      spec.addColorStop(0, 'rgba(248, 255, 250, 0.92)');
      spec.addColorStop(0.45, 'rgba(216, 255, 228, 0.42)');
      spec.addColorStop(1, 'rgba(200, 255, 215, 0)');
      g.fillStyle = spec;
      g.beginPath(); g.arc(11.2, 10.8, 3.6, 0, Math.PI * 2); g.fill();
      const img = new Image();
      img.src = c.toDataURL('image/png');
      return img;
    })(),
    dustOrange:  makeRadialSprite(64, [[0, 'rgba(255, 134, 24, 0.56)'], [0.55, 'rgba(255, 106, 12, 0.22)'], [1, 'rgba(255, 90, 0, 0)']]),
    dustGold:    makeRadialSprite(64, [[0, 'rgba(255, 214, 96, 0.48)'], [0.55, 'rgba(255, 184, 58, 0.18)'], [1, 'rgba(255, 160, 40, 0)']]),
    dustCream:   makeRadialSprite(64, [[0, 'rgba(255, 240, 186, 0.42)'], [0.55, 'rgba(246, 218, 136, 0.14)'], [1, 'rgba(246, 210, 120, 0)']]),
    toxBubble:   makeRadialSprite(48, [[0, 'rgba(230, 255, 234, 0.78)'], [0.52, 'rgba(84, 255, 102, 0.44)'], [0.92, 'rgba(154, 255, 166, 0.56)'], [1, 'rgba(24, 185, 48, 0)']]),
    snowDot:     makeSnowflakeSprite(),
    // Procedural 4-octave curl-warped fBm 3D self-shadowed volumetric gas sprites (baked ONCE -> zero circles, locked 120 FPS!)
    gasCloud:    (() => {
      const S = 160;
      const c = document.createElement('canvas');
      c.width = c.height = S;
      const g = c.getContext('2d');
      const imgData = g.createImageData(S, S);
      const d = imgData.data;
      const hash = (ix, iy) => {
        const n = Math.sin(ix * 127.1 + iy * 311.7) * 43758.5453123;
        return n - Math.floor(n);
      };
      const vnoise = (x, y) => {
        const ix = Math.floor(x), iy = Math.floor(y);
        const fx = x - ix, fy = y - iy;
        const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
        const a = hash(ix, iy), b = hash(ix + 1, iy), c0 = hash(ix, iy + 1), d0 = hash(ix + 1, iy + 1);
        return a + (b - a) * ux + (c0 - a) * uy + (a - b - c0 + d0) * ux * uy;
      };
      const fbm = (x, y) => {
        let v = 0, amp = 0.52, freq = 1.0;
        for (let o = 0; o < 4; o++) {
          v += amp * vnoise(x * freq, y * freq);
          freq *= 2.08;
          amp *= 0.50;
        }
        return v;
      };
      const densityAt = (nx, ny) => {
        const r = Math.hypot(nx, ny);
        if (r >= 0.98) return 0;
        // Domain-warped curling smoke turbulence
        const wx = fbm(nx * 3.1 + 4.2, ny * 3.1 + 1.7) - 0.5;
        const wy = fbm(nx * 3.1 + 9.6, ny * 3.1 + 6.3) - 0.5;
        const n = fbm((nx + wx * 0.55) * 3.8 + 12.1, (ny + wy * 0.55) * 3.8 + 3.4);
        const env = Math.pow(Math.max(0, 1 - r * r), 1.35);
        return Math.max(0, Math.min(1, env * (0.34 + n * 1.12) - 0.12));
      };
      for (let y = 0; y < S; y++) {
        const ny = (y / S) * 2 - 1;
        for (let x = 0; x < S; x++) {
          const nx = (x / S) * 2 - 1;
          const den = densityAt(nx, ny);
          const idx = (y * S + x) * 4;
          if (den <= 0.005) { d[idx + 3] = 0; continue; }
          // Directional 3D cloud self-shadowing from top-right overhead Factory spotlight!
          const denLight = densityAt(nx + 0.06, ny - 0.09);
          const slope = Math.max(-0.5, Math.min(0.6, (den - denLight) * 2.4));
          const lit = Math.max(0, Math.min(1, 0.56 - ny * 0.28 + nx * 0.10 + slope * 0.65));
          // Deep slate-teal shadow trough -> crisp illuminated laboratory steam crown
          d[idx + 0] = Math.round(78 + lit * 172);
          d[idx + 1] = Math.round(98 + lit * 156);
          d[idx + 2] = Math.round(98 + lit * 154);
          d[idx + 3] = Math.round(Math.min(1, den * 1.18) * 242);
        }
      }
      g.putImageData(imgData, 0, 0);
      const img = new Image();
      img.src = c.toDataURL('image/png');
      return img;
    })(),
    gasCloudGreen: (() => {
      const S = 144;
      const c = document.createElement('canvas');
      c.width = c.height = S;
      const g = c.getContext('2d');
      const imgData = g.createImageData(S, S);
      const d = imgData.data;
      const hash = (ix, iy) => {
        const n = Math.sin(ix * 91.3 + iy * 247.9) * 43758.5453;
        return n - Math.floor(n);
      };
      const vnoise = (x, y) => {
        const ix = Math.floor(x), iy = Math.floor(y);
        const fx = x - ix, fy = y - iy;
        const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
        const a = hash(ix, iy), b = hash(ix + 1, iy), c0 = hash(ix, iy + 1), d0 = hash(ix + 1, iy + 1);
        return a + (b - a) * ux + (c0 - a) * uy + (a - b - c0 + d0) * ux * uy;
      };
      const fbm = (x, y) => 0.55 * vnoise(x, y) + 0.30 * vnoise(x * 2.1, y * 2.1) + 0.15 * vnoise(x * 4.3, y * 4.3);
      for (let y = 0; y < S; y++) {
        const ny = (y / S) * 2 - 1;
        for (let x = 0; x < S; x++) {
          const nx = (x / S) * 2 - 1;
          const r = Math.hypot(nx, ny);
          const idx = (y * S + x) * 4;
          if (r >= 0.98) { d[idx + 3] = 0; continue; }
          const n = fbm(nx * 3.4 + 5.2, ny * 3.4 + 8.1);
          const env = Math.pow(Math.max(0, 1 - r * r), 1.4);
          const den = Math.max(0, env * (0.28 + n * 1.05) - 0.10);
          const rightRim = Math.max(0.25, Math.min(1, 0.55 + nx * 0.48 - ny * 0.16));
          d[idx + 0] = Math.round(92 + rightRim * 76);
          d[idx + 1] = Math.round(210 + rightRim * 45);
          d[idx + 2] = Math.round(132 + rightRim * 58);
          d[idx + 3] = Math.round(Math.min(1, den * rightRim * 1.15) * 225);
        }
      }
      g.putImageData(imgData, 0, 0);
      const img = new Image();
      img.src = c.toDataURL('image/png');
      return img;
    })(),
    gasJetCore:  (() => {
      const W = 160, H = 80;
      const c = document.createElement('canvas');
      c.width = W; c.height = H;
      const g = c.getContext('2d');
      const imgData = g.createImageData(W, H);
      const d = imgData.data;
      const hash = (ix, iy) => {
        const n = Math.sin(ix * 113.5 + iy * 271.1) * 43758.5453;
        return n - Math.floor(n);
      };
      const vnoise = (x, y) => {
        const ix = Math.floor(x), iy = Math.floor(y);
        const fx = x - ix, fy = y - iy;
        const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
        const a = hash(ix, iy), b = hash(ix + 1, iy), c0 = hash(ix, iy + 1), d0 = hash(ix + 1, iy + 1);
        return a + (b - a) * ux + (c0 - a) * uy + (a - b - c0 + d0) * ux * uy;
      };
      for (let y = 0; y < H; y++) {
        const ny = (y / H) * 2 - 1;
        for (let x = 0; x < W; x++) {
          const u = x / W;
          // Expanding feathered pressurized jet width from narrow nozzle throat (0.14) to broad plume (0.94)
          const halfW = 0.13 + Math.pow(u, 0.78) * 0.82;
          const v = Math.abs(ny) / halfW;
          const idx = (y * W + x) * 4;
          if (v >= 1) { d[idx + 3] = 0; continue; }
          const streak = 0.60 * vnoise(u * 6.5, ny * 11.0 + 3.2) + 0.40 * vnoise(u * 14.0, ny * 22.0 + 7.4);
          const radialFade = Math.pow(1 - v * v, 1.65);
          const axialFade = Math.min(1, u / 0.06) * Math.pow(1 - u, 1.15);
          const den = radialFade * axialFade * (0.48 + streak * 0.72);
          const hi = Math.max(0, Math.min(1, 0.72 - ny * 0.22 + streak * 0.24));
          d[idx + 0] = Math.round(186 + hi * 68);
          d[idx + 1] = Math.round(204 + hi * 50);
          d[idx + 2] = Math.round(202 + hi * 50);
          d[idx + 3] = Math.round(Math.min(1, den * 1.45) * 245);
        }
      }
      g.putImageData(imgData, 0, 0);
      const img = new Image();
      img.src = c.toDataURL('image/png');
      return img;
    })()
  };

  // Pre-cached per-flavor RGB & landing cushion sprites (ZERO per-frame hexToRgb / createRadialGradient!)
  const flavorRenderCache = new Map();
  function getFlavorRenderCache(flavor) {
    let c = flavorRenderCache.get(flavor.id);
    if (c) return c;
    const [mR, mG, mB] = hexToRgb(flavor.colorMain);
    const [dR, dG, dB] = hexToRgb(flavor.colorDark);
    const eR = Math.round(mR * 0.55 + dR * 0.45);
    const eG = Math.round(mG * 0.55 + dG * 0.45);
    const eB = Math.round(mB * 0.55 + dB * 0.45);
    c = {
      edgeCol: `rgb(${eR},${eG},${eB})`,
      specStroke: `rgba(255, 252, 245, ${(0.24 + flavor.specInt * 0.30).toFixed(2)})`,
      cushionSpr: makeRadialSprite(64, [
        [0, `rgba(${mR},${mG},${mB},0.92)`],
        [0.45, `rgba(${mR},${mG},${mB},0.62)`],
        [1, `rgba(${mR},${mG},${mB},0)`]
      ])
    };
    flavorRenderCache.set(flavor.id, c);
    return c;
  }

  // Per-chip physically grounded shadow silhouette profiles (rx ratio, ry ratio, tilt, x-bias)
  const CHIP_SHADOW_PROFILES = [
    { rx: 0.37, ry: 0.068, rot: 0.00, xBias: 0.00 },  // Русская картошка (round thin wafer)
    { rx: 0.42, ry: 0.072, rot: -0.04, xBias: 0.00 }, // Lay's (broad wavy oval)
    { rx: 0.44, ry: 0.056, rot: 0.06, xBias: 0.02 },  // Pringles (sleek curved saddle)
    { rx: 0.39, ry: 0.076, rot: 0.18, xBias: 0.04 }   // Cheetos (angled curved puff)
  ];

  // Static zero-allocation scene lighting profiles (eliminates per-frame object GC at 120Hz!)
  const SCENE_LIGHT_PROFILES = {
    winter_dark: {
      keyX: 0.42, keyY: -0.82, shadowShiftX: -12, shadowSprite: fxSprites.shadowNight, shadowAlpha: 0.58,
      chipKeyColor: 'rgba(196, 232, 255, 0.18)', chipShadeColor: 'rgba(6, 18, 44, 0.28)',
      rimX: 0.78, rimY: 0.20, rimColor: 'rgba(176, 230, 255, 0.26)',
      bounceX: 0.50, bounceY: 0.92, bounceColor: 'rgba(154, 212, 255, 0.14)',
      reflectAlpha: 0.06, glowSprite: fxSprites.glowCyan
    },
    winter_light: {
      keyX: -0.58, keyY: -0.72, shadowShiftX: 14, shadowSprite: fxSprites.shadowIce, shadowAlpha: 0.46,
      chipKeyColor: 'rgba(244, 252, 255, 0.16)', chipShadeColor: 'rgba(28, 58, 98, 0.16)',
      rimX: 0.18, rimY: 0.20, rimColor: 'rgba(255, 252, 232, 0.18)',
      bounceX: 0.50, bounceY: 0.92, bounceColor: 'rgba(194, 230, 255, 0.14)',
      reflectAlpha: 0.05, glowSprite: fxSprites.glowCyan
    },
    summer_dark: {
      keyX: 0.14, keyY: -0.90, shadowShiftX: -5, shadowSprite: fxSprites.shadowNight, shadowAlpha: 0.60,
      chipKeyColor: 'rgba(255, 224, 144, 0.22)', chipShadeColor: 'rgba(8, 14, 30, 0.26)',
      rimX: 0.80, rimY: 0.20, rimColor: 'rgba(184, 222, 255, 0.22)',
      bounceX: 0.50, bounceY: 0.90, bounceColor: 'rgba(255, 198, 108, 0.14)',
      reflectAlpha: 0.05, glowSprite: fxSprites.glowWarm
    },
    summer_light: {
      keyX: 0.48, keyY: -0.80, shadowShiftX: -14, shadowSprite: fxSprites.shadowWarm, shadowAlpha: 0.48,
      chipKeyColor: 'rgba(255, 246, 204, 0.18)', chipShadeColor: 'rgba(54, 34, 10, 0.16)',
      rimX: 0.80, rimY: 0.18, rimColor: 'rgba(255, 236, 162, 0.20)',
      bounceX: 0.50, bounceY: 0.92, bounceColor: 'rgba(242, 198, 128, 0.12)',
      reflectAlpha: 0.04, glowSprite: fxSprites.glowWarm
    },
    factory_dark: {
      keyX: 0.12, keyY: -0.90, shadowShiftX: -12, shadowSprite: fxSprites.shadowSlate, shadowAlpha: 0.72,
      chipKeyColor: 'rgba(224, 252, 242, 0.18)', chipShadeColor: 'rgba(4, 10, 10, 0.32)',
      rimX: 0.90, rimY: 0.42, rimColor: 'rgba(88, 255, 136, 0.36)',
      bounceX: 0.56, bounceY: 0.94, bounceColor: 'rgba(104, 238, 152, 0.15)',
      reflectAlpha: 0.22, glowSprite: fxSprites.glowGreen
    },
    factory_light: {
      keyX: 0.08, keyY: -0.90, shadowShiftX: -8, shadowSprite: fxSprites.shadowSlate, shadowAlpha: 0.58,
      chipKeyColor: 'rgba(226, 248, 240, 0.16)', chipShadeColor: 'rgba(8, 18, 16, 0.22)',
      rimX: 0.90, rimY: 0.42, rimColor: 'rgba(78, 252, 128, 0.28)',
      bounceX: 0.56, bounceY: 0.94, bounceColor: 'rgba(124, 214, 166, 0.12)',
      reflectAlpha: 0.17, glowSprite: fxSprites.glowGreen
    },
    classic_dark: {
      keyX: -0.10, keyY: -0.92, shadowShiftX: 4, shadowSprite: fxSprites.shadowWarm, shadowAlpha: 0.68,
      chipKeyColor: 'rgba(255, 230, 154, 0.22)', chipShadeColor: 'rgba(14, 5, 1, 0.30)',
      rimX: 0.32, rimY: 0.14, rimColor: 'rgba(255, 206, 102, 0.24)',
      bounceX: 0.50, bounceY: 0.94, bounceColor: 'rgba(232, 146, 62, 0.16)',
      reflectAlpha: 0.06, glowSprite: fxSprites.glowWarm
    },
    classic_light: {
      keyX: -0.22, keyY: -0.88, shadowShiftX: 6, shadowSprite: fxSprites.shadowWarm, shadowAlpha: 0.56,
      chipKeyColor: 'rgba(255, 242, 198, 0.16)', chipShadeColor: 'rgba(32, 12, 2, 0.18)',
      rimX: 0.34, rimY: 0.14, rimColor: 'rgba(255, 228, 148, 0.18)',
      bounceX: 0.50, bounceY: 0.92, bounceColor: 'rgba(218, 146, 64, 0.12)',
      reflectAlpha: 0.04, glowSprite: fxSprites.glowWarm
    },
    canyon_dark: {
      keyX: 0.18, keyY: -0.86, shadowShiftX: -6, shadowSprite: fxSprites.shadowWarm, shadowAlpha: 0.64,
      chipKeyColor: 'rgba(255, 206, 124, 0.22)', chipShadeColor: 'rgba(18, 6, 4, 0.28)',
      rimX: 0.82, rimY: 0.28, rimColor: 'rgba(255, 162, 68, 0.28)',
      bounceX: 0.72, bounceY: 0.90, bounceColor: 'rgba(255, 134, 48, 0.18)',
      reflectAlpha: 0.08, glowSprite: fxSprites.glowWarm
    },
    canyon_light: {
      keyX: 0.06, keyY: -0.88, shadowShiftX: -4, shadowSprite: fxSprites.shadowWarm, shadowAlpha: 0.54,
      chipKeyColor: 'rgba(255, 224, 152, 0.20)', chipShadeColor: 'rgba(34, 12, 6, 0.20)',
      rimX: 0.52, rimY: 0.20, rimColor: 'rgba(255, 178, 86, 0.24)',
      bounceX: 0.68, bounceY: 0.90, bounceColor: 'rgba(255, 148, 62, 0.16)',
      reflectAlpha: 0.06, glowSprite: fxSprites.glowWarm
    }
  };

  function getSceneLightProfile() {
    const loc = state.currentLocation || 'classic';
    const mode = effectiveColorMode === 'dark' ? 'dark' : 'light';
    return SCENE_LIGHT_PROFILES[loc + '_' + mode] || SCENE_LIGHT_PROFILES.classic_light;
  }

  // Static GPU-composited volumetric light-beam overlay (<img id="vol-light-img"> baked ONLY on resize/theme switch!)
  const elVolLightImg = document.getElementById('vol-light-img');
  const volLightBuf = document.createElement('canvas');
  const volLightCtx = volLightBuf.getContext('2d');
  let volLightReady = false;

  function rebuildVolumetricCache() {
    if (!stageW || !stageH) return;
    const vw = Math.max(120, Math.round(stageW * 0.5));
    const vh = Math.max(120, Math.round(stageH * 0.5));
    if (volLightBuf.width !== vw || volLightBuf.height !== vh) {
      volLightBuf.width = vw;
      volLightBuf.height = vh;
    }
    volLightCtx.clearRect(0, 0, vw, vh);
    const loc = state.currentLocation || 'classic';
    const isNight = effectiveColorMode === 'dark';

    // Analytical multi-layer Gaussian-feathered light shaft -> silky soft in Safari, iOS WebKit & Chrome
    // without relying on ctx.filter = 'blur(...)' (which Safari ignores, causing razor-sharp trapezoids!).
    const drawBeam = (xTop, topW, xBot, botW, col0, col1) => {
      const layers = [
        [1.55, 0.11],
        [1.30, 0.16],
        [1.10, 0.21],
        [0.92, 0.23],
        [0.72, 0.19],
        [0.50, 0.14]
      ];
      for (let i = 0; i < layers.length; i++) {
        const wMul = layers[i][0];
        const aMul = layers[i][1];
        volLightCtx.save();
        volLightCtx.globalAlpha = aMul;
        const g = volLightCtx.createLinearGradient(xTop, vh * 0.04, xBot, vh * 0.90);
        g.addColorStop(0, 'rgba(0,0,0,0)');
        g.addColorStop(0.22, col0);
        g.addColorStop(0.58, col1);
        g.addColorStop(0.92, 'rgba(0,0,0,0)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        volLightCtx.fillStyle = g;
        volLightCtx.beginPath();
        volLightCtx.moveTo(xTop - topW * 0.5 * wMul, 0);
        volLightCtx.lineTo(xTop + topW * 0.5 * wMul, 0);
        volLightCtx.lineTo(xBot + botW * 0.5 * wMul, vh * 0.92);
        volLightCtx.lineTo(xBot - botW * 0.5 * wMul, vh * 0.92);
        volLightCtx.closePath();
        volLightCtx.fill();
        volLightCtx.restore();
      }
    };

    const drawPool = (cx, cy, r, c0, c1) => {
      const g = volLightCtx.createRadialGradient(cx, cy, 1, cx, cy, r);
      g.addColorStop(0, c0);
      g.addColorStop(0.50, c1);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      volLightCtx.fillStyle = g;
      volLightCtx.beginPath();
      volLightCtx.arc(cx, cy, r, 0, Math.PI * 2);
      volLightCtx.fill();
    };

    volLightCtx.save();
    volLightCtx.globalCompositeOperation = 'lighter';

    if (loc === 'winter') {
      if (isNight) {
        drawBeam(vw * 0.62, vw * 0.28, vw * 0.44, vw * 0.86, 'rgba(182, 228, 255, 0.28)', 'rgba(122, 190, 252, 0.11)');
        drawBeam(vw * 0.34, vw * 0.20, vw * 0.56, vw * 0.56, 'rgba(202, 240, 255, 0.16)', 'rgba(134, 204, 255, 0.05)');
        drawPool(vw * 0.50, vh * 0.26, vw * 0.46, 'rgba(72, 238, 198, 0.14)', 'rgba(64, 184, 234, 0.05)');
      } else {
        drawBeam(vw * 0.22, vw * 0.28, vw * 0.58, vw * 0.84, 'rgba(255, 250, 226, 0.24)', 'rgba(218, 240, 255, 0.09)');
        drawBeam(vw * 0.36, vw * 0.18, vw * 0.72, vw * 0.50, 'rgba(232, 246, 255, 0.16)', 'rgba(200, 232, 255, 0.05)');
      }
    } else if (loc === 'summer') {
      if (isNight) {
        drawBeam(vw * 0.50, vw * 0.62, vw * 0.50, vw * 0.96, 'rgba(255, 214, 122, 0.26)', 'rgba(255, 180, 78, 0.09)');
        drawBeam(vw * 0.78, vw * 0.24, vw * 0.46, vw * 0.66, 'rgba(186, 226, 255, 0.20)', 'rgba(128, 182, 244, 0.06)');
        drawPool(vw * 0.50, vh * 0.24, vw * 0.48, 'rgba(255, 222, 132, 0.22)', 'rgba(255, 178, 76, 0.07)');
      } else {
        drawBeam(vw * 0.70, vw * 0.30, vw * 0.44, vw * 0.80, 'rgba(255, 244, 182, 0.24)', 'rgba(255, 216, 118, 0.09)');
        drawBeam(vw * 0.44, vw * 0.20, vw * 0.24, vw * 0.52, 'rgba(255, 238, 168, 0.16)', 'rgba(255, 206, 108, 0.05)');
      }
    } else if (loc === 'factory') {
      // Soft volumetric overhead ceiling spotlight cone (silky on Safari & Chrome!)
      drawBeam(vw * 0.48, vw * 0.26, vw * 0.48, vw * 0.86,
        isNight ? 'rgba(224, 252, 244, 0.28)' : 'rgba(228, 250, 244, 0.22)',
        isNight ? 'rgba(148, 216, 200, 0.10)' : 'rgba(154, 210, 198, 0.07)');
      // Diagonal emerald bioreactor volumetric wash from right tank
      drawBeam(vw * 0.96, vw * 0.32, vw * 0.54, vw * 0.78,
        isNight ? 'rgba(68, 255, 128, 0.30)' : 'rgba(68, 250, 124, 0.20)',
        isNight ? 'rgba(32, 218, 96, 0.11)' : 'rgba(34, 200, 92, 0.07)');
      drawPool(vw * 0.94, vh * 0.32, vw * 0.62,
        isNight ? 'rgba(72, 255, 132, 0.38)' : 'rgba(70, 248, 126, 0.25)',
        isNight ? 'rgba(30, 214, 92, 0.14)' : 'rgba(32, 200, 92, 0.09)');
    } else if (loc === 'canyon') {
      // Warm Chili Canyon sunset sunbeams pouring through the wooden veranda opening!
      drawBeam(vw * 0.50, vw * 0.36, vw * 0.50, vw * 0.92,
        isNight ? 'rgba(255, 186, 98, 0.22)' : 'rgba(255, 198, 112, 0.28)',
        isNight ? 'rgba(235, 114, 42, 0.08)' : 'rgba(245, 132, 52, 0.10)');
      drawPool(vw * 0.86, vh * 0.68, vw * 0.42,
        'rgba(255, 146, 48, 0.22)', 'rgba(232, 82, 22, 0.06)');
    } else {
      // Classic Wood Kitchen: Soft warm overhead spotlight + gentle diagonal sunbeams (zero hard trapezoid lines!)
      drawBeam(vw * 0.50, vw * 0.32, vw * 0.50, vw * 0.92,
        isNight ? 'rgba(255, 204, 110, 0.36)' : 'rgba(255, 226, 148, 0.23)',
        isNight ? 'rgba(255, 162, 56, 0.14)' : 'rgba(255, 186, 82, 0.08)');
      drawBeam(vw * 0.08, vw * 0.20, vw * 0.38, vw * 0.48,
        isNight ? 'rgba(255, 224, 154, 0.22)' : 'rgba(255, 232, 164, 0.14)',
        'rgba(255, 182, 88, 0.05)');
      drawBeam(vw * 0.20, vw * 0.14, vw * 0.48, vw * 0.36,
        isNight ? 'rgba(255, 216, 142, 0.14)' : 'rgba(255, 230, 160, 0.09)',
        'rgba(255, 174, 80, 0.03)');
    }
    volLightCtx.restore();

    // Smooth TOP + BOTTOM vertical feather mask -> GUARANTEES ZERO horizontal edge seam across status cards or bottom!
    volLightCtx.save();
    volLightCtx.globalCompositeOperation = 'destination-in';
    const maskG = volLightCtx.createLinearGradient(0, 0, 0, vh);
    maskG.addColorStop(0.00, 'rgba(255,255,255,0)');
    maskG.addColorStop(0.24, 'rgba(255,255,255,1)');
    maskG.addColorStop(0.78, 'rgba(255,255,255,1)');
    maskG.addColorStop(1.00, 'rgba(255,255,255,0)');
    volLightCtx.fillStyle = maskG;
    volLightCtx.fillRect(0, 0, vw, vh);
    volLightCtx.restore();

    volLightReady = true;
    if (elVolLightImg) {
      try { elVolLightImg.src = volLightBuf.toDataURL('image/png'); } catch (_) {}
    }
  }

  // ==================== TIMED RECURRING SCENE EVENTS (EVERY 5 MIN FOR 2 MIN!) ====================
  const skyCanvas = document.getElementById('sky-event-canvas');
  const skyCtx = skyCanvas ? skyCanvas.getContext('2d', { alpha: true }) : null;
  let skyW = 0, skyH = 0;

  const EVENT_INTERVAL_SEC = 300; // Every 5 minutes (300s)
  const EVENT_DURATION_SEC = 120; // Lasts 2 minutes (120s)
  const sceneEvent = {
    clockSec: 120,
    forcedType: null,
    forcedRemSec: 0,
    activeType: null,
    activeElapsed: 0,
    activeRem: 0,
    rockets: [],
    sparks: [],
    skyFlashes: [],
    rocketTimer: 0.4,
    leaves: [],
    leafTimer: 0.1,
    raccoon: {
      progress: 0,
      nx: -0.14,
      yOff: 18,
      targetNx: 0.165,
      targetYOff: 18,
      spotIdx: 0,
      facing: 1,
      moving: false,
      idleTimer: 5.2,
      walkPhase: 0,
      bellyTimer: 0,
      bellyBlend: 0,
      joyBounce: 0,
      petCount: 0,
      drawX: -100,
      drawY: -100,
      drawSc: 1,
      hearts: [],
      blinkTimer: 2.2,
      blinkAmt: 0,
      sniffPhase: 0,
      // Active chip-striking helper state (strikes every 2.0s for +4,000 $ = 2,000 $/с!)
      strikeTimer: 1.4,
      strikeInterval: 2.0,
      strikeAnim: 0,
      strikeDidHit: false,
      strikeHitX: 0,
      strikeHitY: 0,
      pawArcLife: 0,
      pawArcX: 0,
      pawArcY: 0,
      pawArcFlip: 1
    },
    // Factory Interactive Gas-Valve Event (every 5 min for 2 min; each manual shutoff increases repeat interval by +20%!)
    factoryGas: {
      active: false,
      leaking: false,
      remSec: 0,
      elapsedSec: 0,
      cooldownSec: 180,
      lastIntervalSec: EVENT_INTERVAL_SEC,
      valveOpenAmt: 0,
      valveAngle: 0,
      valveWobble: 0,
      density: 0,
      disperseMode: false,
      puffs: [],
      jetStreaks: [],
      spawnAcc: 0,
      streakAcc: 0
    }
  };

  function getFactoryGasIntervalSec() {
    const shutoffs = Math.max(0, Math.floor(state.factoryValveShutoffs || 0));
    return Math.round(EVENT_INTERVAL_SEC * Math.pow(1.2, shutoffs));
  }

  function resizeSkyCanvas() {
    if (!skyCanvas) return;
    const rect = gameShell.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    skyW = rect.width;
    skyH = rect.height;
    // Keep non-zero backing metadata for compatibility while element stays display:none (all FX render in single 120Hz #fx-canvas!)
    if (skyCanvas.width !== 2 || skyCanvas.height !== 2) {
      skyCanvas.width = 2;
      skyCanvas.height = 2;
    }
  }

  const FW_PALETTES = [
    { core: '#fffbe2', mid: '#ffd248', tail: '#ff8a18', spr: fxSprites.glowGold },
    { core: '#ffe6e0', mid: '#ff5244', tail: '#d81b4a', spr: fxSprites.glowRed },
    { core: '#ecfcff', mid: '#64e4ff', tail: '#2c84ff', spr: fxSprites.glowCyan },
    { core: '#e6ffe8', mid: '#5eff88', tail: '#ffd648', spr: fxSprites.glowGreen }
  ];

  function spawnFireworkBurst(bx, by, palIdx, scaleMul = 1.0) {
    const pal = FW_PALETTES[palIdx != null ? (palIdx % FW_PALETTES.length) : Math.floor(Math.random() * FW_PALETTES.length)];
    const outerCount = (perfState.lite || isTouchMobile) ? 20 : 38;
    const innerCount = (perfState.lite || isTouchMobile) ? 9 : 16;
    const ringBoost = (0.88 + Math.random() * 0.26) * scaleMul;
    for (let i = 0; i < outerCount; i++) {
      const ang = (i / outerCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.09;
      const spd = (76 + Math.random() * 60) * ringBoost;
      sceneEvent.sparks.push({
        x: bx, y: by,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 8,
        life: 1.0,
        decay: 0.52 + Math.random() * 0.26,
        core: pal.core, mid: pal.mid, tail: pal.tail,
        twinkle: Math.random() * Math.PI * 2,
        sz: 1.0 + Math.random() * 0.65,
        trail: 0.20 + Math.random() * 0.12
      });
    }
    for (let i = 0; i < innerCount; i++) {
      const ang = (i / innerCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.16;
      const spd = (32 + Math.random() * 40) * ringBoost;
      sceneEvent.sparks.push({
        x: bx, y: by,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 5,
        life: 0.92,
        decay: 0.62 + Math.random() * 0.28,
        core: '#ffffff', mid: pal.core, tail: pal.mid,
        twinkle: Math.random() * Math.PI * 2,
        sz: 0.85 + Math.random() * 0.5,
        trail: 0.16 + Math.random() * 0.09
      });
    }
    sceneEvent.skyFlashes.push({ x: bx, y: by, r: (86 + Math.random() * 42) * scaleMul, life: 1.0, spr: pal.spr });
    const maxSparks = (perfState.lite || isTouchMobile) ? 160 : 260;
    if (sceneEvent.sparks.length > maxSparks) sceneEvent.sparks.splice(0, sceneEvent.sparks.length - maxSparks);
    if (sceneEvent.skyFlashes.length > 8) sceneEvent.skyFlashes.shift();
    // Real WebGPU EDR HDR Firework starbursts & streaks (> 1.0 linear luminance!)
    const FW_HDR_RGB = [
      [1.0, 0.80, 0.28], // Warm gold
      [1.0, 0.34, 0.24], // Festive crimson
      [0.34, 0.88, 1.0], // Ice cyan
      [0.94, 0.42, 1.0], // Vivid violet
      [0.36, 1.0, 0.56]  // Festive emerald
    ];
    const hdrCol = FW_HDR_RGB[(palIdx != null ? palIdx : 0) % FW_HDR_RGB.length];
    HdrFxLayer.spawnFireworkBurst(bx, by, hdrCol[0], hdrCol[1], hdrCol[2], scaleMul);
    Sound.playFireworkPop();
  }

  function triggerTimedSceneEvent(type, durationSec = EVENT_DURATION_SEC, seedImmediately = false) {
    sceneEvent.forcedType = type;
    sceneEvent.forcedRemSec = durationSec;
    sceneEvent.activeType = type;
    sceneEvent.activeElapsed = seedImmediately ? 18 : 0;
    sceneEvent.activeRem = durationSec;
    const sw = stageW || 410;
    const sh = stageH || 540;
    if (type === 'winter') {
      sceneEvent.rocketTimer = 0.22;
      if (seedImmediately && sw > 0) {
        sceneEvent.sparks.length = 0;
        sceneEvent.skyFlashes.length = 0;
        // Festive starbursts positioned cleanly in upper stage sky behind chip at locked 120 FPS!
        spawnFireworkBurst(sw * 0.28, sh * 0.22, 0, 1.02);
        spawnFireworkBurst(sw * 0.72, sh * 0.19, 1, 1.08);
        spawnFireworkBurst(sw * 0.52, sh * 0.14, 2, 0.92);
        spawnFireworkBurst(sw * 0.24, sh * 0.34, 3, 0.72);
        for (const sp of sceneEvent.sparks) {
          const dtSim = 0.42;
          sp.x += sp.vx * dtSim;
          sp.y += sp.vy * dtSim + 10;
          sp.vx *= 0.86;
          sp.vy = sp.vy * 0.86 + 22;
          sp.life = 0.78 + Math.random() * 0.20;
        }
      }
    } else if (type === 'summer') {
      sceneEvent.leafTimer = 0.05;
      const rc = sceneEvent.raccoon;
      rc.spotIdx = 0;
      rc.targetNx = 0.165;
      rc.targetYOff = 18;
      rc.facing = 1;
      rc.moving = false;
      rc.idleTimer = 5.4;
      rc.bellyTimer = 0;
      rc.bellyBlend = 0;
      rc.strikeTimer = 1.4;
      rc.strikeAnim = 0;
      rc.strikeDidHit = false;
      rc.pawArcLife = 0;
      rc.hearts.length = 0;
      if (seedImmediately) {
        rc.progress = 1.0;
        rc.nx = 0.165;
        rc.yOff = 18;
        sceneEvent.leaves.length = 0;
        const nLeaves = (perfState.lite || isTouchMobile) ? 13 : 20;
        for (let i = 0; i < nLeaves; i++) {
          sceneEvent.leaves.push(createSummerLeaf(Math.random() * sw, 36 + Math.random() * (sh * 0.76)));
        }
      } else {
        rc.nx = -0.14;
        rc.yOff = 18;
      }
    } else if (type === 'factory') {
      const fg = sceneEvent.factoryGas;
      fg.active = true;
      fg.leaking = true;
      fg.disperseMode = false;
      fg.remSec = durationSec;
      fg.elapsedSec = seedImmediately ? 18 : 0;
      fg.lastIntervalSec = getFactoryGasIntervalSec();
      fg.cooldownSec = fg.lastIntervalSec;
      fg.spawnAcc = 0;
      fg.streakAcc = 0;
      updateBgMapCache();
      const vg = getFactoryValveGeom();
      if (seedImmediately) {
        fg.valveOpenAmt = 1.0;
        fg.valveAngle = -Math.PI * 4.8;
        fg.density = 0.96;
        fg.puffs.length = 0;
        fg.jetStreaks.length = 0;
        const seedPuffs = (perfState.lite || isTouchMobile) ? 34 : 58;
        for (let i = 0; i < seedPuffs; i++) {
          spawnFactoryGasPuff(vg, 0.01 + (i / seedPuffs) * 0.88);
        }
        for (let i = 0; i < 12; i++) {
          spawnFactoryJetStreak(vg, 0.05 + (i / 12) * 0.86);
        }
      } else {
        Sound.playValveTurn(true);
      }
    }
  }

  const LEAF_PALETTES = [
    ['#48b63a', '#26781f', '#8ee668'],
    ['#68c842', '#358420', '#b2f27a'],
    ['#8ac234', '#4e7c16', '#d4f078'],
    ['#369c3c', '#1c5e24', '#74d470']
  ];

  function createSummerLeaf(x, y) {
    const pal = LEAF_PALETTES[Math.floor(Math.random() * LEAF_PALETTES.length)];
    return {
      x: x != null ? x : (-16 + Math.random() * ((stageW || 410) + 32)),
      y: y != null ? y : (16 + Math.random() * 34),
      vx: 14 + Math.random() * 24,
      vy: 28 + Math.random() * 32,
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 2.4,
      swayPhase: Math.random() * Math.PI * 2,
      flipPhase: Math.random() * Math.PI * 2,
      flipSpd: 2.2 + Math.random() * 2.4,
      sz: 7.5 + Math.random() * 6.0,
      fill: pal[0], edge: pal[1], vein: pal[2],
      life: 1.0
    };
  }

  function triggerRaccoonChipStrike(rc) {
    const side = rc.nx < 0.5 ? -1 : 1;
    const hitX = chipCX + side * chipSize * 0.25;
    const hitY = chipCY + chipSize * 0.16;
    rc.strikeDidHit = true;
    rc.pawArcLife = 1.0;
    rc.pawArcX = hitX;
    rc.pawArcY = hitY;
    rc.pawArcFlip = side < 0 ? 1 : -1;

    // Standard helper hit payout: 50,000 coins (+25% = 62,500 coins with "Костюм дачника", or +2 💎 per hit with "Костюм пасечника"!)
    const activeSkin = getActiveRaccoonSkin();
    const dmgMult = getRaccoonDamageMultiplier();
    const raccoonGain = getRaccoonHitReward();
    const diaGain = getRaccoonDiamondPerHit();
    state.coins += raccoonGain;
    state.totalCoinsEarned += raccoonGain;
    displayedCoins = state.coins;
    if (diaGain > 0) {
      state.diamonds += diaGain;
      if (state.achStats) state.achStats.totalDiamondsEarned = (state.achStats.totalDiamondsEarned || 0) + diaGain;
      if (typeof elDiamondsDisp !== 'undefined' && elDiamondsDisp) elDiamondsDisp.textContent = formatNumber(state.diamonds);
    }
    if (typeof elCoinsDisp !== 'undefined' && elCoinsDisp) {
      const nextCoinsStr = formatNumber(Math.round(displayedCoins));
      if (lastCoinsDomStr !== nextCoinsStr) {
        lastCoinsDomStr = nextCoinsStr;
        elCoinsDisp.textContent = nextCoinsStr;
      }
    }

    // Proportional paw chip damage (boosted +25% by Костюм дачника; keeps chip at >= 1 HP so rare chips never auto-shatter unexpectedly)
    if (!chipState.shattering && !chipState.dissolving && !chipState.flicking && chipState.variant !== 'burnt' && chipState.hp > 1) {
      const pawDmg = Math.max(1, Math.round(chipState.maxHp * 0.04 * dmgMult));
      chipState.hp = Math.max(1, chipState.hp - pawDmg);
      syncIntegrityHud();
    }

    // Physical tactile bump on chip!
    phys.scale = Math.max(0.86, phys.scale - (0.08 * dmgMult));
    phys.scaleVel += 0.65;
    phys.rotVel += side * 1.45 * dmgMult;
    phys.offXVel += -side * 34;
    phys.offYVel -= 38;
    phys.flash = Math.max(phys.flash, 0.55);

    // Translucent expanding shockwave ring + omnidirectional golden crumbs + cute paw coin text!
    const chipObj = CHIPS[state.currentChip || 0] || CHIPS[0];
    ripples.push({
      x: hitX, y: hitY, r: 6, maxR: 48 * dmgMult, life: 1.0,
      isCrit: activeSkin.damageBonus > 0, isToxic: false, isRingOnly: true, rays: 0, rot: 0
    });
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2 + Math.random() * 0.5;
      const spd = 85 + Math.random() * 115;
      crumbs.push({
        x: hitX, y: hitY,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 45,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 14,
        sz: 2.8 + Math.random() * 3.0,
        shape: i % 3,
        color: chipObj.crumbColors[i % chipObj.crumbColors.length],
        bounced: false,
        life: 0.9,
        floorY: stageH - 12 - Math.random() * 18
      });
    }
    const hasBonus = activeSkin.damageBonus > 0 || diaGain > 0;
    const strikeIcon = hasBonus ? activeSkin.icon : '🐾';
    floatTexts.push({
      x: hitX, y: hitY - 22, vy: -68,
      text: `${strikeIcon} +${formatNumber(raccoonGain)}`,
      isCrit: activeSkin.damageBonus > 0, isDiamond: false, life: 1.08
    });
    if (diaGain > 0) {
      floatTexts.push({
        x: hitX + 10, y: hitY - 48, vy: -76,
        text: `🐝 +${diaGain} 💎`,
        isCrit: false, isDiamond: true, life: 1.24
      });
    }
    if (typeof HdrFxLayer !== 'undefined' && HdrFxLayer.spawnTap) {
      HdrFxLayer.spawnTap(hitX, hitY, hasBonus, false);
    }
    Sound.playCrunch(hasBonus, false, 0.2, 0, state.currentChip);
    if (diaGain > 0) setTimeout(() => Sound.playCoin(), 60);
  }

  function stepAndDrawSkyEvents(dt, nowSec) {
    const loc = state.currentLocation || 'classic';
    sceneEvent.clockSec += dt;

    let wantType = null;
    let remSec = 0;
    let elapsedSec = 0;

    if (sceneEvent.forcedType && sceneEvent.forcedRemSec > 0) {
      sceneEvent.forcedRemSec = Math.max(0, sceneEvent.forcedRemSec - dt);
      if (sceneEvent.forcedType === loc) {
        wantType = loc;
        remSec = sceneEvent.forcedRemSec;
        elapsedSec = Math.max(sceneEvent.activeElapsed + dt, EVENT_DURATION_SEC - remSec);
      } else {
        sceneEvent.forcedType = null;
        sceneEvent.forcedRemSec = 0;
      }
    } else if (loc === 'winter' || loc === 'summer') {
      const phase = sceneEvent.clockSec % EVENT_INTERVAL_SEC;
      if (phase >= (EVENT_INTERVAL_SEC - EVENT_DURATION_SEC)) {
        wantType = loc;
        elapsedSec = phase - (EVENT_INTERVAL_SEC - EVENT_DURATION_SEC);
        remSec = EVENT_DURATION_SEC - elapsedSec;
      }
    }

    const prevActive = sceneEvent.activeType;
    sceneEvent.activeType = wantType;
    sceneEvent.activeElapsed = elapsedSec;
    sceneEvent.activeRem = remSec;

    if (wantType && prevActive !== wantType) {
      if (wantType === 'winter') showToast('🎆 Праздничный салют в зимнем небе (2 мин)!', 'green');
      else if (wantType === 'summer') showToast('🦝 На террасу заглянул енот и полетела летняя листва!', 'green');
    }

    // Tabletop-locked Summer waypoints: STRICTLY on the solid wooden table surface (yOff 13..19 -> NEVER floating in mid-air!)
    const RACCOON_SPOTS = [
      { nx: 0.165, yOff: 14, face: 1 },  // Left wooden table (exact render spot!)
      { nx: 0.235, yOff: 18, face: 1 },  // Mid-left wooden planks (left of ПРОЧНОСТЬ)
      { nx: 0.775, yOff: 18, face: -1 }, // Mid-right wooden planks (right of ПРОЧНОСТЬ)
      { nx: 0.845, yOff: 14, face: -1 }  // Right wooden table edge
    ];

    const rc = sceneEvent.raccoon;
    if (loc === 'summer' && wantType === 'summer') {
      const exiting = remSec < 4.5;
      if (exiting) {
        rc.bellyTimer = Math.max(0, rc.bellyTimer - dt * 3);
        const exitNx = rc.nx < 0.5 ? -0.16 : 1.16;
        rc.facing = exitNx > rc.nx ? 1 : -1;
        const stepX = (exitNx - rc.nx);
        const move = Math.sign(stepX) * Math.min(Math.abs(stepX), dt * 0.28);
        rc.nx += move;
        rc.moving = Math.abs(stepX) > 0.01;
        rc.walkPhase += dt * 15;
        rc.progress = Math.max(0, rc.progress - dt * 0.28);
      } else {
        // Enter smoothly onto the wooden table first
        if (rc.progress < 0.99) {
          rc.progress = Math.min(1, rc.progress + dt * 0.75);
          const dx = rc.targetNx - rc.nx;
          rc.nx += dx * Math.min(1, dt * 2.8);
          rc.yOff += (rc.targetYOff - rc.yOff) * Math.min(1, dt * 3.0);
          rc.facing = dx >= -0.002 ? 1 : -1;
          rc.moving = Math.abs(dx) > 0.012;
          if (rc.moving) rc.walkPhase += dt * 15;
        } else if (rc.bellyTimer > 0) {
          // Lying joyfully on his back wiggling paws! Pause roaming & strikes until belly rubs finish
          rc.bellyTimer = Math.max(0, rc.bellyTimer - dt);
          rc.moving = false;
          rc.strikeAnim = 0;
        } else if (rc.strikeAnim > 0) {
          // Active leap-and-paw-swipe animation hitting the chip for +2K/s!
          rc.moving = false;
          if (!rc.strikeFreeze) {
            rc.strikeAnim += dt / 0.58;
            if (rc.strikeAnim >= 0.45 && !rc.strikeDidHit) {
              triggerRaccoonChipStrike(rc);
            }
            if (rc.strikeAnim >= 1.0) {
              rc.strikeAnim = 0;
              rc.strikeDidHit = false;
              rc.joyBounce = 0.65;
            }
          }
        } else if (rc.bellyBlend < 0.08) {
          // Active helper timer: leaps up to strike the chip every 2.0s (+4,000 $ = 2,000 $/с)!
          rc.strikeTimer -= dt;
          if (rc.strikeTimer <= 0 && !chipState.shattering && !chipState.dissolving && !chipState.flicking && chipState.variant !== 'burnt') {
            rc.strikeTimer = rc.strikeInterval;
            rc.strikeAnim = 0.001;
            rc.strikeDidHit = false;
            rc.moving = false;
            rc.facing = rc.nx < 0.5 ? 1 : -1;
          } else if (!rc.moving) {
            // Periodic roaming across the Summer terrace wooden tabletop!
            rc.idleTimer -= dt;
            if (rc.idleTimer <= 0) {
              let nextIdx = Math.floor(Math.random() * RACCOON_SPOTS.length);
              if (nextIdx === rc.spotIdx) nextIdx = (nextIdx + 1) % RACCOON_SPOTS.length;
              rc.spotIdx = nextIdx;
              const sp = RACCOON_SPOTS[nextIdx];
              rc.targetNx = sp.nx;
              rc.targetYOff = sp.yOff;
              rc.moving = true;
              rc.facing = sp.nx >= rc.nx ? 1 : -1;
            }
          } else {
            const dx = rc.targetNx - rc.nx;
            const dy = rc.targetYOff - rc.yOff;
            const dist = Math.hypot(dx * Math.max(300, stageW), dy);
            const speedPx = 92;
            if (dist <= 3.5) {
              rc.nx = rc.targetNx;
              rc.yOff = rc.targetYOff;
              rc.moving = false;
              rc.facing = RACCOON_SPOTS[rc.spotIdx].face;
              rc.idleTimer = 4.8 + Math.random() * 3.4;
            } else {
              const frac = Math.min(1, (speedPx * dt) / dist);
              rc.nx += dx * frac;
              rc.yOff += dy * frac;
              rc.facing = dx >= 0 ? 1 : -1;
              rc.walkPhase += dt * 15.5;
            }
          }
        }
        if (rc.pawArcLife > 0) rc.pawArcLife = Math.max(0, rc.pawArcLife - dt * 3.8);
        // Hard surface clamp: keeps paws & back strictly grounded on the wooden tabletop on EVERY screen aspect!
        rc.yOff = Math.max(12, Math.min(20, rc.yOff));
        if (rc.progress >= 0.99) {
          rc.nx = Math.max(0.145, Math.min(0.855, rc.nx));
        }
      }

      // Smooth spring roll-over onto back (0 = sitting/walking, 1 = happily lying on back!)
      const bellyTarget = rc.bellyTimer > 0 ? 1 : 0;
      rc.bellyBlend += (bellyTarget - rc.bellyBlend) * Math.min(1, dt * (bellyTarget ? 9.5 : 6.2));
      if (Math.abs(rc.bellyBlend - bellyTarget) < 0.004) rc.bellyBlend = bellyTarget;
      if (rc.joyBounce > 0) rc.joyBounce = Math.max(0, rc.joyBounce - dt * 3.8);

      // Blink & sniff micro-life
      rc.sniffPhase += dt * 4.0;
      rc.blinkTimer -= dt;
      if (rc.blinkTimer <= 0) {
        rc.blinkAmt = 1.0;
        rc.blinkTimer = 2.6 + Math.random() * 3.5;
      }
      if (rc.blinkAmt > 0) rc.blinkAmt = Math.max(0, rc.blinkAmt - dt * 6.8);

      // Update floating cute hearts while lying on his back
      for (let i = rc.hearts.length - 1; i >= 0; i--) {
        const h = rc.hearts[i];
        h.x += (h.vx + Math.sin(nowSec * 5 + h.phase) * 10) * dt;
        h.y += h.vy * dt;
        h.life -= dt * 0.72;
        if (h.life <= 0) rc.hearts.splice(i, 1);
      }
      if (rc.bellyTimer > 0.25 && Math.random() < dt * 2.2 && rc.hearts.length < 7) {
        rc.hearts.push({
          x: rc.drawX + (Math.random() - 0.5) * 44,
          y: rc.drawY - 30 - Math.random() * 14,
          vx: (Math.random() - 0.5) * 12,
          vy: -24 - Math.random() * 18,
          sz: 5.5 + Math.random() * 3.5,
          phase: Math.random() * Math.PI * 2,
          life: 1.0,
          col: Math.random() < 0.65 ? '#ff7aa8' : '#ffd86b'
        });
      }
    } else {
      rc.progress = Math.max(0, rc.progress - dt * 2.2);
      rc.bellyTimer = 0;
      rc.bellyBlend = Math.max(0, rc.bellyBlend - dt * 5);
      rc.strikeAnim = 0;
      rc.pawArcLife = 0;
      rc.hearts.length = 0;
    }

    // ==================== UNIFIED 120 FPS FIREWORKS & SUMMER LEAVES IN #fx-canvas ====================
    // Renders directly in the single stage canvas (eliminates #sky-event-canvas 15-layer DOM re-compositing stall on iPhone!)
    if (!stageW || !stageH) return;

    if (wantType === 'winter') {
      sceneEvent.rocketTimer -= dt;
      if (sceneEvent.rocketTimer <= 0) {
        const tx = stageW * (0.14 + Math.random() * 0.72);
        const ty = stageH * (0.12 + Math.random() * 0.26);
        sceneEvent.rockets.push({
          x: tx + (Math.random() - 0.5) * 38,
          y: stageH * 0.64,
          tx, ty,
          vx: 0, vy: -320 - Math.random() * 120,
          pal: Math.floor(Math.random() * FW_PALETTES.length)
        });
        HdrFxLayer.spawnFireworkRocket(tx, stageH * 0.64);
        sceneEvent.rocketTimer = (perfState.lite || isTouchMobile) ? (0.95 + Math.random() * 0.75) : (0.65 + Math.random() * 0.70);
      }
    }

    for (let i = sceneEvent.rockets.length - 1; i >= 0; i--) {
      const rk = sceneEvent.rockets[i];
      rk.x += (rk.tx - rk.x) * Math.min(1, dt * 3.2);
      rk.y += rk.vy * dt;
      rk.vy *= Math.pow(0.985, dt * 60);
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 232, 156, 0.88)';
      ctx.lineWidth = 2.0;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(rk.x, rk.y);
      ctx.lineTo(rk.x, rk.y + 16);
      ctx.stroke();
      ctx.restore();
      if (rk.y <= rk.ty || rk.vy > -65) {
        spawnFireworkBurst(rk.x, rk.y, rk.pal);
        sceneEvent.rockets.splice(i, 1);
      }
    }

    for (let i = sceneEvent.skyFlashes.length - 1; i >= 0; i--) {
      const fl = sceneEvent.skyFlashes[i];
      fl.life -= dt * 1.5;
      if (fl.life <= 0) { sceneEvent.skyFlashes.splice(i, 1); continue; }
      ctx.save();
      if (!isTouchMobile) ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = fl.life * (effectiveColorMode === 'dark' ? 0.46 : 0.30);
      drawSprSafe(ctx, fl.spr, fl.x - fl.r, fl.y - fl.r, fl.r * 2, fl.r * 2);
      ctx.restore();
    }

    if (sceneEvent.sparks.length > 0) {
      ctx.save();
      if (!isTouchMobile) ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      const spDrag = Math.pow(0.962, dt * 60);
      for (let i = sceneEvent.sparks.length - 1; i >= 0; i--) {
        const sp = sceneEvent.sparks[i];
        sp.vx *= spDrag;
        sp.vy = sp.vy * spDrag + 52 * dt;
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
        sp.life -= dt * sp.decay;
        if (sp.life <= 0) { sceneEvent.sparks.splice(i, 1); continue; }

        const tw = sp.life < 0.42 ? (0.45 + 0.55 * Math.sin(nowSec * 24 + sp.twinkle)) : 1.0;
        const a = Math.min(1, sp.life * 1.4) * tw;
        const tr = sp.trail || 0.20;
        const trailX = sp.x - sp.vx * tr;
        const trailY = sp.y - sp.vy * tr;

        ctx.globalAlpha = a * 0.85;
        ctx.strokeStyle = sp.life > 0.45 ? sp.mid : sp.tail;
        ctx.lineWidth = sp.sz * 1.25;
        ctx.beginPath();
        ctx.moveTo(sp.x, sp.y);
        ctx.lineTo(trailX, trailY);
        ctx.stroke();

        ctx.globalAlpha = a;
        ctx.fillStyle = sp.core;
        ctx.fillRect(sp.x - sp.sz * 0.9, sp.y - sp.sz * 0.9, sp.sz * 1.8, sp.sz * 1.8);
      }
      ctx.restore();
    }

    if (wantType === 'summer') {
      const maxLeaves = (perfState.lite || isTouchMobile) ? 14 : 22;
      sceneEvent.leafTimer -= dt;
      if (sceneEvent.leafTimer <= 0 && sceneEvent.leaves.length < maxLeaves) {
        sceneEvent.leaves.push(createSummerLeaf(null, null));
        sceneEvent.leafTimer = (perfState.lite || isTouchMobile) ? 0.42 : 0.26;
      }
    }

    if (sceneEvent.leaves.length > 0) {
      const nightDim = effectiveColorMode === 'dark' ? 0.80 : 0.96;
      for (let i = sceneEvent.leaves.length - 1; i >= 0; i--) {
        const lf = sceneEvent.leaves[i];
        const breeze = Math.sin(nowSec * 1.9 + lf.swayPhase) * 24;
        lf.x += (lf.vx + breeze) * dt;
        lf.y += lf.vy * dt;
        lf.rot += (lf.vrot + Math.cos(nowSec * 2.2 + lf.swayPhase) * 0.8) * dt;
        lf.flipPhase += lf.flipSpd * dt;
        if (lf.y > stageH - 12 || lf.x > stageW + 26) {
          sceneEvent.leaves.splice(i, 1);
          continue;
        }
        const fadeOut = lf.y > stageH - 64 ? Math.max(0, (stageH - 12 - lf.y) / 52) : 1;
        const flipScaleY = 0.34 + 0.66 * Math.abs(Math.cos(lf.flipPhase));
        ctx.save();
        ctx.globalAlpha = nightDim * fadeOut;
        ctx.translate(lf.x, lf.y);
        ctx.rotate(lf.rot);
        ctx.scale(1, flipScaleY);
        const s = lf.sz;
        ctx.fillStyle = lf.fill;
        ctx.strokeStyle = lf.edge;
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.moveTo(-s, 0);
        ctx.quadraticCurveTo(-s * 0.2, -s * 0.66, s, 0);
        ctx.quadraticCurveTo(-s * 0.2, s * 0.66, -s, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }

    // 3. FACTORY INTERACTIVE GAS-VALVE EVENT (5-min / 2-min + +20% repeat scaling on manual shutoff!)
    stepAndDrawFactoryGasBack(dt, nowSec);
  }

  function stepFactoryGasPuffPhysics(p, dt, nowSec, fgGeom, flaskG, isDispersing) {
    const drag = Math.pow(isDispersing ? 0.976 : 0.986, dt * 60);
    // Real buoyant jet aerodynamics: pressurized horizontal momentum dominates near the nozzle mouth (0..0.55s)
    // so the dense jet slams across the room into the opposite bioreactor flask, then buoyancy smoothly ramps up
    // lifting the rebounding & billowing gas clouds upward to disperse toward the ceiling!
    const buoyRamp = isDispersing ? 0.92 : Math.min(1, Math.pow(p.age / 0.65, 1.35));
    const buoy = p.buoyancy * buoyRamp;
    p.vx *= drag;
    p.vy = p.vy * drag - buoy * dt;

    // Gentle turbulent eddies & buoyant thermal swirl
    const swirlX = Math.sin(nowSec * 1.9 + p.swirlPhase + p.age * 1.1) * (isDispersing ? 16 : 12);
    const swirlY = Math.cos(nowSec * 1.5 + p.swirlPhase) * 8;
    p.x += (p.vx + p.driftX + swirlX) * dt;
    p.y += (p.vy + p.driftY + swirlY) * dt;
    p.rot += p.vrot * (isDispersing ? 0.55 : 1.0) * dt;
    if (p.greenFlash > 0) p.greenFlash = Math.max(0, p.greenFlash - dt * 0.45);

    const ageFrac = Math.min(1, p.age / Math.max(0.1, p.maxAge));
    const curR = p.r0 + p.grow * Math.pow(ageFrac, 0.78);
    const hitR = Math.min(34, curR * 0.42);

    // 1. REAL COLLISION WITH OPPOSITE GLOWING GREEN BIOREACTOR FLASK & SHELF!
    if (flaskG) {
      const flaskL = Math.min(flaskG.jarL, stageW - 34);
      const flaskTop = flaskG.jarT - 26;
      const flaskBot = flaskG.jarB + 18;
      // Front glass wall of the bioreactor flask -> deflects rightward gas jet backward & UPWARD with green bounce light!
      if (p.x + hitR > flaskL && p.y > flaskTop && p.y < flaskBot && p.vx > -10) {
        p.x = flaskL - hitR;
        const imp = Math.max(48, Math.abs(p.vx));
        p.vx = -imp * (0.36 + (p.swirlPhase % 0.22)) - 26;
        // Occasional lower glancing curl vs main buoyant upward splash off curved glass cylinder
        if (p.isEddy && p.y > (flaskTop + flaskBot) * 0.52) {
          p.vy += imp * 0.14;
        } else {
          p.vy = Math.min(p.vy, -14) - imp * (0.38 + (p.swirlPhase % 0.18)) - 24;
        }
        p.vrot += (p.swirlPhase > Math.PI ? 1 : -1) * 1.6;
        p.greenFlash = 1.0;
        p.collidedFlask = true;
      }
      // Underside of the bioreactor metal shelf -> eddies deflect left and curl up around the shelf edge
      const shelfY = flaskG.jarB + 12;
      if (p.x + hitR > flaskL - 6 && p.y - hitR < shelfY + 10 && p.y > shelfY - 4 && p.vy < 0) {
        p.y = shelfY + hitR + 2;
        p.vy = Math.abs(p.vy) * 0.25 + 6;
        p.vx -= 44;
        p.greenFlash = Math.max(p.greenFlash, 0.65);
      }
      // Lower glass condenser & green beaker on right wall
      const beakL = Math.min(flaskG.beakerL - 14, stageW - 36);
      if (p.x + hitR > beakL && p.y > flaskBot && p.y < flaskG.beakerB + 14 && p.vx > 0) {
        p.x = beakL - hitR;
        p.vx = -Math.abs(p.vx) * 0.42 - 18;
        p.vy -= 36;
        p.greenFlash = Math.max(p.greenFlash, 0.85);
        p.collidedFlask = true;
      }
    }

    // 2. REAL WALL COLLISIONS (Right wall, Left wall, Workbench floor & Soft upper ceiling deflection)
    if (p.x + hitR > stageW - 4) {
      p.x = stageW - 4 - hitR;
      const imp = Math.max(30, Math.abs(p.vx));
      p.vx = -imp * 0.44 - 20;
      p.vy -= imp * 0.26 + 22;
      p.vrot = -p.vrot * 0.85 - 0.9;
      p.collidedWall = true;
    } else if (p.x - hitR < 4 && p.age > 0.24) {
      p.x = 4 + hitR;
      p.vx = Math.abs(p.vx) * 0.46 + 18;
      p.vy -= 24;
      p.vrot = -p.vrot * 0.85 + 0.8;
      p.collidedWall = true;
    }

    // Lower workbench reflection
    if (p.y + hitR > stageH - 22) {
      p.y = stageH - 22 - hitR;
      p.vy = -Math.abs(p.vy) * 0.35 - 28;
      p.collidedWall = true;
    }

    // Soft aerodynamic flow around suspended chip so lower wisps curl organically over the chip silhouette
    if (chipSize > 40 && !chipState.shattering) {
      const cdx = p.x - chipCX;
      const cdy = p.y - chipCY;
      const minD = chipSize * 0.40 + hitR * 0.45;
      const dSq = cdx * cdx + cdy * cdy;
      if (dSq > 1 && dSq < minD * minD) {
        const d = Math.sqrt(dSq);
        const nx = cdx / d, ny = cdy / d;
        p.x += nx * (minD - d) * 0.45;
        p.y += ny * (minD - d) * 0.45;
        p.vx += nx * 28 * dt;
        p.vy += (ny * 28 - 22) * dt;
      }
    }
  }

  function spawnFactoryGasPuff(g, initProgress = 0) {
    const fg = sceneEvent.factoryGas;
    const maxPuffs = (perfState.lite || isTouchMobile) ? 50 : 84;
    if (fg.puffs.length >= maxPuffs) return;
    // Pressurized stream fires straight out of the new flanged iron exhaust pipe mouth (hits opposite flask & rises by buoyancy!)
    const isEddy = Math.random() < 0.16;
    const ang = isEddy
      ? (0.16 + (Math.random() - 0.5) * 0.36)
      : (-0.03 + (Math.random() - 0.5) * 0.18);
    const spd = isEddy ? (75 + Math.random() * 65) : (265 + Math.random() * 125);
    const p = {
      x: g.nozzleX + (isEddy ? (4 + Math.random() * 14) : (-1 + Math.random() * 8)),
      y: g.nozzleY + (Math.random() - 0.5) * 7,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd,
      buoyancy: isEddy ? (18 + Math.random() * 14) : (22 + Math.random() * 18),
      r0: isEddy ? (18 + Math.random() * 8) : (18 + Math.random() * 10),
      grow: isEddy ? (38 + Math.random() * 24) : (72 + Math.random() * 48),
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 1.15,
      swirlPhase: Math.random() * Math.PI * 2,
      alphaMax: isEddy ? (0.58 + Math.random() * 0.22) : (0.76 + Math.random() * 0.22),
      age: 0,
      maxAge: isEddy ? (2.4 + Math.random() * 1.0) : (3.6 + Math.random() * 1.5),
      dispersing: false,
      disperseAge: 0,
      disperseDur: 4.0,
      driftX: 0,
      driftY: 0,
      greenFlash: 0,
      collidedFlask: false,
      collidedWall: false,
      isEddy
    };
    if (initProgress > 0) {
      const flaskG = getFactoryFlaskGeom();
      const simT = p.maxAge * initProgress;
      const steps = Math.max(6, Math.round(simT / 0.065));
      const sdt = simT / steps;
      for (let s = 0; s < steps; s++) {
        p.age += sdt;
        stepFactoryGasPuffPhysics(p, sdt, p.age, g, flaskG, false);
      }
    }
    fg.puffs.push(p);
  }

  function spawnFactoryJetStreak(g, initProgress = 0) {
    const fg = sceneEvent.factoryGas;
    if (fg.jetStreaks.length >= 14) return;
    const ang = -0.04 + (Math.random() - 0.5) * 0.12;
    const spd = 250 + Math.random() * 95;
    const st = {
      x: g.nozzleX,
      y: g.nozzleY + (Math.random() - 0.5) * 4,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd,
      len: 16 + Math.random() * 18,
      w: 2.0 + Math.random() * 2.2,
      ang,
      age: 0,
      maxAge: 0.18 + Math.random() * 0.11
    };
    if (initProgress > 0) {
      const simT = st.maxAge * initProgress;
      st.age = simT;
      st.x += st.vx * simT * 0.72;
      st.y += st.vy * simT * 0.72;
    }
    fg.jetStreaks.push(st);
  }

  function closeFactoryGasValve() {
    const fg = sceneEvent.factoryGas;
    if (!fg.leaking) return false;
    fg.active = false;
    fg.leaking = false;
    fg.disperseMode = true;
    fg.remSec = 0;
    if (sceneEvent.forcedType === 'factory') {
      sceneEvent.forcedType = null;
      sceneEvent.forcedRemSec = 0;
    }
    if (sceneEvent.activeType === 'factory') sceneEvent.activeType = null;

    // Increment persistent shutoff count -> +20% repeat interval every time the player closes the valve!
    state.factoryValveShutoffs = Math.max(0, Math.floor(state.factoryValveShutoffs || 0)) + 1;
    const nextInt = getFactoryGasIntervalSec();
    fg.lastIntervalSec = nextInt;
    fg.cooldownSec = nextInt;

    // Smoothly transition all active gas puffs into buoyant upward dispersal (keeps wall/flask collisions active while rising!)
    for (let i = 0; i < fg.puffs.length; i++) {
      const p = fg.puffs[i];
      p.dispersing = true;
      p.disperseAge = 0;
      p.disperseDur = 3.5 + Math.random() * 1.4;
      p.vx *= 0.42;
      p.vy *= 0.48;
      p.driftX = (Math.random() - 0.50) * 24;
      p.driftY = -(14 + Math.random() * 18);
      p.grow *= 1.32;
    }

    Sound.playValveTurn(false);
    Haptics.trigger('crit');
    if (state.achStats) state.achStats.propInteractions = (state.achStats.propInteractions || 0) + 1;
    saveState(false);
    showToast(`🔧 Вентиль закручен! След. утечка через ${formatTime(nextInt * 1000)} (+20%)`, 'green');
    return true;
  }

  // Pre-baked Factory scene color-graded 3D red industrial handwheel (day & night exposure + cool slate & emerald rim bounce!)
  const factoryValveSpriteCache = { day: null, night: null };
  function getFactoryValveSprite(isNight) {
    const raw = chipImages.factoryValve;
    if (!raw || !raw.complete || !raw.naturalWidth) return null;
    const key = isNight ? 'night' : 'day';
    if (factoryValveSpriteCache[key]) return factoryValveSpriteCache[key];

    const c = document.createElement('canvas');
    c.width = raw.naturalWidth;
    c.height = raw.naturalHeight;
    const g = c.getContext('2d');
    g.drawImage(raw, 0, 0);

    // 1. Factory moody teal-slate ambient color grade so the weathered crimson cast-iron blends 100% into bg_factory.jpg!
    g.globalCompositeOperation = 'multiply';
    g.fillStyle = isNight ? 'rgba(116, 134, 130, 0.94)' : 'rgba(140, 156, 152, 0.94)';
    g.fillRect(0, 0, c.width, c.height);

    // 2. Subtle dark laboratory ambient shadow + cool overhead sheen & subtle right-side emerald reactor bounce!
    g.globalCompositeOperation = 'source-atop';
    g.fillStyle = isNight ? 'rgba(12, 26, 25, 0.34)' : 'rgba(18, 34, 32, 0.22)';
    g.fillRect(0, 0, c.width, c.height);

    const rimG = g.createLinearGradient(0, 0, c.width, c.height * 0.65);
    rimG.addColorStop(0.00, isNight ? 'rgba(176, 212, 206, 0.14)' : 'rgba(210, 236, 230, 0.18)');
    rimG.addColorStop(0.48, 'rgba(0, 0, 0, 0)');
    rimG.addColorStop(1.00, isNight ? 'rgba(64, 224, 126, 0.22)' : 'rgba(62, 210, 118, 0.14)');
    g.fillStyle = rimG;
    g.fillRect(0, 0, c.width, c.height);

    // 3. Strictly restore crisp alpha mask (zero bounding box!)
    g.globalCompositeOperation = 'destination-in';
    g.drawImage(raw, 0, 0);

    factoryValveSpriteCache[key] = c;
    return c;
  }

  function drawFactoryRedValve(fg, g, nowSec, isNight) {
    const vx = g.vx;
    const vy = g.vy;
    const r = g.r;
    const rot = fg.valveAngle + fg.valveWobble;
    const spr = getFactoryValveSprite(isNight);

    ctx.save();
    ctx.translate(vx, vy);

    // Subtle pulsing interactive ring ONLY while leaking so the player knows to tap it!
    if (fg.leaking) {
      const pulse = 0.5 + 0.5 * Math.sin(nowSec * 5.2);
      ctx.save();
      ctx.globalAlpha = 0.34 + pulse * 0.36;
      ctx.strokeStyle = isNight ? '#76ffb0' : '#ffcf5c';
      ctx.lineWidth = 2.0 + pulse * 1.1;
      ctx.beginPath();
      ctx.arc(0, 0, r + 4.0 + pulse * 4.2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Grounded 3D cast drop shadow onto the bare rusted iron pipe stem & tiled wall behind the wheel
    ctx.save();
    ctx.globalAlpha = isNight ? 0.62 : 0.50;
    drawSprSafe(ctx, fxSprites.shadowSlate, -r * 1.12 + 2.5, -r * 1.08 + 3.5, r * 2.24, r * 2.24);
    ctx.restore();

    // Rotate the photorealistic scene-color-graded 3D cast-iron red handwheel smoothly around its exact hub nut!
    ctx.save();
    ctx.rotate(rot);
    if (spr) {
      ctx.drawImage(spr, -r, -r, r * 2, r * 2);
    } else {
      // Lightweight vector fallback while image decodes
      ctx.strokeStyle = '#6e1c18';
      ctx.lineWidth = Math.max(3.6, r * 0.20);
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.86, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();

    // Non-rotating environmental lighting vignette (overhead top-left specular & lower cast shadow stay anchored to room lights as wheel spins!)
    ctx.save();
    ctx.globalCompositeOperation = 'source-over';
    ctx.strokeStyle = isNight ? 'rgba(182, 224, 218, 0.20)' : 'rgba(220, 242, 236, 0.24)';
    ctx.lineWidth = Math.max(1.2, r * 0.06);
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.87, -Math.PI * 0.80, -Math.PI * 0.22);
    ctx.stroke();
    ctx.restore();

    ctx.restore();
  }

  function drawFactoryGasLightRays(density, nowSec, isNight, isFrontPass) {
    if (density <= 0.02 || !stageW || !stageH) return;
    const sw = stageW;
    const sh = stageH;
    const sway = Math.sin(nowSec * 0.72) * 12;
    const shimmerA = 0.88 + 0.12 * Math.sin(nowSec * 1.9);
    const baseMul = isFrontPass ? (isNight ? 0.22 : 0.17) : (isNight ? 0.62 : 0.48);
    const layers = perfState.lite ? [[1.20, 0.36], [0.74, 0.44]] : [[1.48, 0.18], [1.10, 0.28], [0.72, 0.36], [0.44, 0.30]];

    const drawShaft = (xTop, topW, xBot, botW, yStart, yEnd, c0, c1, strength) => {
      for (let i = 0; i < layers.length; i++) {
        const wMul = layers[i][0];
        const aMul = layers[i][1] * density * baseMul * strength * shimmerA;
        if (aMul <= 0.004) continue;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = Math.min(0.88, aMul);
        const gr = ctx.createLinearGradient(xTop, yStart, xBot, yEnd);
        gr.addColorStop(0.00, 'rgba(0,0,0,0)');
        gr.addColorStop(0.14, c0);
        gr.addColorStop(0.54, c1);
        gr.addColorStop(0.92, 'rgba(0,0,0,0)');
        gr.addColorStop(1.00, 'rgba(0,0,0,0)');
        ctx.fillStyle = gr;
        ctx.beginPath();
        ctx.moveTo(xTop - topW * 0.5 * wMul, yStart);
        ctx.lineTo(xTop + topW * 0.5 * wMul, yStart);
        ctx.lineTo(xBot + botW * 0.5 * wMul, yEnd);
        ctx.lineTo(xBot - botW * 0.5 * wMul, yEnd);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    };

    // Factory-styled overhead industrial ceiling spotlight Tyndall rays slicing visibly THROUGH the turbulent gas!
    drawShaft(sw * 0.42 + sway * 0.25, sw * 0.14, sw * 0.18 + sway * 0.55, sw * 0.34, 8, sh * 0.62,
      'rgba(226, 252, 246, 0.78)', 'rgba(156, 224, 212, 0.28)', 1.0);
    drawShaft(sw * 0.54 - sway * 0.15, sw * 0.11, sw * 0.44 - sway * 0.35, sw * 0.28, 8, sh * 0.58,
      'rgba(236, 255, 250, 0.74)', 'rgba(148, 226, 214, 0.24)', 0.94);
    drawShaft(sw * 0.66 + sway * 0.15, sw * 0.08, sw * 0.60 + sway * 0.25, sw * 0.20, 10, sh * 0.52,
      'rgba(210, 252, 236, 0.62)', 'rgba(116, 232, 182, 0.20)', 0.78);
    // Emerald laboratory bioreactor diagonal Tyndall rays piercing leftward through the swirling steam!
    drawShaft(sw * 0.98, sw * 0.18, sw * 0.36 + sway * 0.35, sw * 0.40, sh * 0.06, sh * 0.54,
      'rgba(88, 255, 146, 0.84)', 'rgba(42, 224, 106, 0.26)', 1.02);
    if (!isFrontPass && !perfState.lite) {
      drawShaft(sw * 0.96, sw * 0.11, sw * 0.50 - sway * 0.25, sw * 0.26, sh * 0.18, sh * 0.52,
        'rgba(132, 255, 174, 0.70)', 'rgba(52, 218, 112, 0.20)', 0.82);
    }
  }

  function stepAndDrawFactoryGasBack(dt, nowSec) {
    const loc = state.currentLocation || 'classic';
    const fg = sceneEvent.factoryGas;
    if (loc !== 'factory') {
      if (fg.puffs.length || fg.jetStreaks.length || fg.active) {
        fg.active = false;
        fg.leaking = false;
        fg.disperseMode = false;
        fg.density = 0;
        fg.puffs.length = 0;
        fg.jetStreaks.length = 0;
      }
      setCanvasDataset('factoryGas', null);
      return;
    }

    const isNight = effectiveColorMode === 'dark';
    const g = getFactoryValveGeom();

    // 1. Automatic 5-min / 2-min schedule on Factory (multiplied by +20% per player shutoff!)
    if (fg.active) {
      fg.elapsedSec += dt;
      fg.remSec -= dt;
      if (fg.remSec <= 0) {
        fg.active = false;
        fg.leaking = false;
        fg.disperseMode = true;
        fg.remSec = 0;
        if (sceneEvent.forcedType === 'factory') {
          sceneEvent.forcedType = null;
          sceneEvent.forcedRemSec = 0;
        }
        fg.lastIntervalSec = getFactoryGasIntervalSec();
        fg.cooldownSec = fg.lastIntervalSec;
        for (let i = 0; i < fg.puffs.length; i++) {
          const p = fg.puffs[i];
          p.dispersing = true;
          p.disperseAge = 0;
          p.disperseDur = 3.2 + Math.random() * 1.4;
          p.vx *= 0.35;
          p.vy *= 0.40;
          p.driftX = (Math.random() - 0.40) * 32;
          p.driftY = -(12 + Math.random() * 18);
          p.grow *= 1.28;
        }
      }
    } else {
      fg.cooldownSec -= dt;
      if (fg.cooldownSec <= 0) {
        triggerTimedSceneEvent('factory', EVENT_DURATION_SEC, false);
        showToast('💨 Утечка газа на заводе! Тапни по вентилю слева, чтобы перекрыть.', 'red');
      }
    }

    // 2. Smooth 3D handwheel unscrewing / closing animation
    const targetOpen = fg.leaking ? 1.0 : 0.0;
    const prevOpen = fg.valveOpenAmt;
    const openSpd = fg.leaking ? 0.92 : 1.35;
    if (fg.valveOpenAmt < targetOpen) fg.valveOpenAmt = Math.min(targetOpen, fg.valveOpenAmt + dt * openSpd);
    else if (fg.valveOpenAmt > targetOpen) fg.valveOpenAmt = Math.max(targetOpen, fg.valveOpenAmt - dt * openSpd);
    const dOpen = fg.valveOpenAmt - prevOpen;
    if (Math.abs(dOpen) > 1e-5) {
      fg.valveAngle -= dOpen * Math.PI * 4.8; // 2.4 full turns counter-clockwise when opening, clockwise when closing!
    }
    if (Math.abs(fg.valveWobble) > 0.002) {
      fg.valveWobble *= Math.pow(0.82, dt * 60);
      if (Math.abs(fg.valveWobble) < 0.003) fg.valveWobble = 0;
    }

    // 3. Emit pressurized gas puffs & nozzle jet streaks while valve is unscrewing/open
    if (fg.leaking && fg.valveOpenAmt > 0.14) {
      const rateMul = fg.valveOpenAmt;
      const puffRate = (perfState.lite || isTouchMobile) ? 12.5 : 19.5;
      fg.spawnAcc += dt * puffRate * rateMul;
      while (fg.spawnAcc >= 1) {
        fg.spawnAcc -= 1;
        spawnFactoryGasPuff(g, 0);
      }
      fg.streakAcc += dt * 22 * rateMul;
      while (fg.streakAcc >= 1) {
        fg.streakAcc -= 1;
        spawnFactoryJetStreak(g, 0);
      }
    }

    // 4. Step high-speed nozzle jet streaks
    for (let i = fg.jetStreaks.length - 1; i >= 0; i--) {
      const st = fg.jetStreaks[i];
      st.age += dt * (fg.leaking ? 1.0 : 2.6);
      if (st.age >= st.maxAge) { fg.jetStreaks.splice(i, 1); continue; }
      const drag = Math.pow(0.93, dt * 60);
      st.vx *= drag;
      st.vy *= drag;
      st.x += st.vx * dt;
      st.y += st.vy * dt;
    }

    // 5. Step real buoyant gas physics (lighter than air -> rises & disperses, bounces off opposite bioreactor flask & walls!)
    const flaskG = getFactoryFlaskGeom();
    let totalVisMass = 0;
    for (let i = fg.puffs.length - 1; i >= 0; i--) {
      const p = fg.puffs[i];
      if (p.dispersing) {
        p.disperseAge += dt;
        if (p.disperseAge >= p.disperseDur || p.y < -120) { fg.puffs.splice(i, 1); continue; }
        p.age += dt * 0.45;
        stepFactoryGasPuffPhysics(p, dt, nowSec, g, flaskG, true);
        const dp = p.disperseAge / p.disperseDur;
        totalVisMass += (1 - dp);
      } else {
        p.age += dt;
        if (p.age >= p.maxAge || p.y < -120) { fg.puffs.splice(i, 1); continue; }
        stepFactoryGasPuffPhysics(p, dt, nowSec, g, flaskG, false);
        totalVisMass += 1;
      }
    }
    if (fg.disperseMode && fg.puffs.length === 0) fg.disperseMode = false;

    const targetDensity = Math.min(1, totalVisMass / ((perfState.lite || isTouchMobile) ? 14 : 22));
    fg.density += (targetDensity - fg.density) * Math.min(1, dt * 3.8);
    if (fg.density < 0.004 && targetDensity === 0) fg.density = 0;

    setCanvasDataset('factoryGas', fg.leaking ? 'leaking' : (fg.puffs.length > 0 ? 'dispersing' : 'idle'));

    // 6. Always render the scene color-graded 3D interactive red valve mounted directly onto the bare pipe stem!
    drawFactoryRedValve(fg, g, nowSec, isNight);

    // 7. Render pressurized fibrous steam throat cone erupting directly from INSIDE the flanged iron pipe nozzle mouth!
    if ((fg.leaking && fg.valveOpenAmt > 0.14) || fg.jetStreaks.length > 0) {
      ctx.save();
      if (fg.leaking && fg.valveOpenAmt > 0.14) {
        const coneLen = (152 + Math.sin(nowSec * 28) * 14) * fg.valveOpenAmt;
        const coneH = 62 * fg.valveOpenAmt;
        ctx.save();
        ctx.translate(g.nozzleX - 2, g.nozzleY);
        ctx.rotate(-0.04);
        ctx.globalAlpha = (isNight ? 0.72 : 0.80) * fg.valveOpenAmt;
        drawSprSafe(ctx, fxSprites.gasJetCore, -2, -coneH * 0.5, coneLen, coneH);
        ctx.restore();
      }
      ctx.lineCap = 'round';
      for (let i = 0; i < fg.jetStreaks.length; i++) {
        const st = fg.jetStreaks[i];
        const sp = st.age / st.maxAge;
        const al = Math.sin(sp * Math.PI) * (isNight ? 0.24 : 0.30);
        if (al <= 0.02) continue;
        ctx.globalAlpha = al;
        ctx.strokeStyle = 'rgba(232, 246, 244, 0.85)';
        ctx.lineWidth = st.w * (1 - sp * 0.5);
        ctx.beginPath();
        ctx.moveTo(st.x, st.y);
        ctx.lineTo(st.x - Math.cos(st.ang) * st.len * (0.6 + sp * 0.6), st.y - Math.sin(st.ang) * st.len * (0.6 + sp * 0.6));
        ctx.stroke();
      }
      ctx.restore();
    }

    // 8. Render sculpted multi-lobe volumetric gas clouds (with right-side emerald reactor bounce tint!)
    if (fg.puffs.length > 0) {
      ctx.save();
      const nightDim = isNight ? 0.86 : 0.96;
      for (let i = 0; i < fg.puffs.length; i++) {
        const p = fg.puffs[i];
        const ageFrac = Math.min(1, p.age / p.maxAge);
        let alpha;
        let rad;
        if (p.dispersing) {
          const dp = p.disperseAge / p.disperseDur;
          const easeOut = Math.pow(1 - dp, 1.55);
          alpha = p.alphaMax * easeOut * nightDim * 0.92;
          rad = p.r0 + p.grow * (0.35 + ageFrac * 0.65 + dp * 0.72);
        } else {
          const fadeIn = Math.min(1, ageFrac / 0.045);
          const fadeOut = ageFrac > 0.58 ? Math.pow(1 - (ageFrac - 0.58) / 0.42, 1.4) : 1;
          alpha = p.alphaMax * fadeIn * fadeOut * nightDim;
          rad = p.r0 + p.grow * Math.pow(ageFrac, 0.72);
        }
        if (alpha <= 0.012) continue;

        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.globalAlpha = alpha;
        drawSprSafe(ctx, fxSprites.gasCloud, -rad, -rad, rad * 2, rad * 2);

        // Right-side gas puffs & puffs rebounding off the glowing green bioreactor catch vivid emerald light!
        const posGreen = Math.max(0, Math.min(1, (p.x - stageW * 0.48) / (stageW * 0.42)));
        const greenMix = Math.max(posGreen, p.greenFlash || 0);
        if (greenMix > 0.05) {
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = alpha * greenMix * (isNight ? 0.44 : 0.34);
          drawSprSafe(ctx, fxSprites.gasCloudGreen, -rad * 1.04, -rad * 1.04, rad * 2.08, rad * 2.08);
        }
        ctx.restore();
      }
      ctx.restore();
    }

    // 9. Factory-styled volumetric light rays slicing RIGHT THROUGH the active gas clouds!
    if (fg.density > 0.02) {
      drawFactoryGasLightRays(fg.density, nowSec, isNight, false);
    }
  }

  function drawCuteHeart(x, y, sz, col, alpha) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y);
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(0, sz * 0.35);
    ctx.bezierCurveTo(-sz * 0.95, -sz * 0.30, -sz * 0.55, -sz * 1.10, 0, -sz * 0.42);
    ctx.bezierCurveTo(sz * 0.55, -sz * 1.10, sz * 0.95, -sz * 0.30, 0, sz * 0.35);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // Dirty-checked dataset writer -> eliminates up to 480 redundant DOM attribute mutations/sec at 120 FPS!
  const canvasDatasetCache = Object.create(null);
  function setCanvasDataset(key, val) {
    if (!canvas) return;
    if (val === undefined || val === null) {
      if (canvasDatasetCache[key] !== undefined) {
        delete canvasDatasetCache[key];
        delete canvas.dataset[key];
      }
      return;
    }
    const s = String(val);
    if (canvasDatasetCache[key] !== s) {
      canvasDatasetCache[key] = s;
      canvas.dataset[key] = s;
    }
  }

  function triggerRaccoonBellyRoll(tapX, tapY) {
    const rc = sceneEvent.raccoon;
    rc.bellyTimer = 4.2;
    rc.moving = false;
    rc.joyBounce = 1.0;
    rc.petCount += 1;
    if (state.achStats) state.achStats.propInteractions = (state.achStats.propInteractions || 0) + 1;
    setCanvasDataset('raccoonState', 'belly');
    Sound.playRaccoonChirp();
    Haptics.trigger('ui');
    // Burst of cute floating hearts & sparkles!
    const hx = tapX != null ? tapX : rc.drawX;
    const hy = tapY != null ? tapY : (rc.drawY - 28 * rc.drawSc);
    for (let i = 0; i < 5; i++) {
      rc.hearts.push({
        x: hx + (Math.random() - 0.5) * 38,
        y: hy - 8 - Math.random() * 14,
        vx: (Math.random() - 0.5) * 26,
        vy: -30 - Math.random() * 24,
        sz: 6.0 + Math.random() * 4.0,
        phase: Math.random() * Math.PI * 2,
        life: 1.0,
        col: i % 2 === 0 ? '#ff72a6' : '#ffd86b'
      });
    }
  }

  function tryTapSummerRaccoon(x, y) {
    const rc = sceneEvent.raccoon;
    if ((state.currentLocation || 'classic') !== 'summer' || rc.progress <= 0.25) return false;
    const cx = rc.drawX;
    const cy = rc.drawY - 26 * rc.drawSc;
    const rx = 58 * rc.drawSc;
    const ry = 46 * rc.drawSc;
    const dx = (x - cx) / rx;
    const dy = (y - cy) / ry;
    if (dx * dx + dy * dy <= 1.0) {
      triggerRaccoonBellyRoll(x, y);
      return true;
    }
    return false;
  }

  function drawSummerRaccoon(nowSec) {
    const rc = sceneEvent.raccoon;
    if ((state.currentLocation || 'classic') !== 'summer' || rc.progress <= 0.02) {
      setCanvasDataset('raccoonState', null);
      setCanvasDataset('raccoonX', null);
      setCanvasDataset('raccoonY', null);
      setCanvasDataset('raccoonSkin', null);
      return;
    }

    const activeSkin = getActiveRaccoonSkin();
    const isDachnik = activeSkin.id === 'dachnik'
      && chipImages.raccoonDachnikSit && chipImages.raccoonDachnikSit.complete && chipImages.raccoonDachnikSit.naturalWidth > 0;
    const isBeekeeper = activeSkin.id === 'beekeeper'
      && chipImages.raccoonBeekeeperSit && chipImages.raccoonBeekeeperSit.complete && chipImages.raccoonBeekeeperSit.naturalWidth > 0;
    const isCustomSkin = isDachnik || isBeekeeper;
    const imgSit = isBeekeeper ? chipImages.raccoonBeekeeperSit : (isDachnik ? chipImages.raccoonDachnikSit : chipImages.raccoonSit);
    const imgBellyCustom = isBeekeeper ? chipImages.raccoonBeekeeperBelly : (isDachnik ? chipImages.raccoonDachnikBelly : null);
    const imgBellyBody = chipImages.raccoonBellyBody;
    const imgBellyParts = chipImages.raccoonBellyParts;
    if (!imgSit || !imgSit.complete || !imgSit.naturalWidth) return;

    const isNight = effectiveColorMode === 'dark';
    const sc = Math.min(1.06, Math.max(0.84, stageW / 394));
    // Strictly grounded walk hop, roll hop & active chip-striking parabolic leap!
    const walkHop = rc.moving ? Math.abs(Math.sin(rc.walkPhase)) * 3.0 : 0;
    const rollHop = Math.sin(rc.bellyBlend * Math.PI) * 5.2;
    const tallShift = Math.max(0, stageH - 505) * 0.075;
    const clampedYOff = Math.max(5, Math.min(20, rc.yOff - tallShift));
    const homeX = rc.nx * stageW;
    const homeY = stageH - clampedYOff;

    let strikeOffX = 0, strikeOffY = 0, strikeRot = 0, strikeSqX = 1, strikeSqY = 1;
    if (rc.strikeAnim > 0 && rc.bellyBlend < 0.2) {
      const p = rc.strikeAnim;
      const side = rc.nx < 0.5 ? -1 : 1;
      const targetDx = (chipCX + side * chipSize * 0.26) - homeX;
      const targetDy = (chipCY + chipSize * 0.24) - homeY;
      if (p < 0.18) {
        const c = Math.sin((p / 0.18) * Math.PI * 0.5);
        strikeSqX = 1 + c * 0.13;
        strikeSqY = 1 - c * 0.16;
        strikeOffY = c * 3;
      } else if (p < 0.86) {
        const t = (p - 0.18) / 0.68;
        const arc = Math.sin(t * Math.PI);
        const apexBoost = Math.pow(arc, 0.85);
        strikeOffX = targetDx * apexBoost * 0.72;
        strikeOffY = targetDy * apexBoost * 0.78 - arc * 26;
        strikeRot = (t < 0.45 ? -0.22 : 0.26) * arc;
        strikeSqX = 1 - arc * 0.06;
        strikeSqY = 1 + arc * 0.08;
      } else {
        const lt = (p - 0.86) / 0.14;
        const sq = Math.sin(lt * Math.PI);
        strikeSqX = 1 + sq * 0.12;
        strikeSqY = 1 - sq * 0.12;
      }
    }

    const baseX = homeX + strikeOffX;
    const baseY = homeY - walkHop - rollHop + strikeOffY;

    rc.drawX = baseX;
    rc.drawY = homeY;
    rc.drawSc = sc;

    // Dirty-checked dataset exposure for E2E testing -> ZERO redundant DOM writes per frame!
    setCanvasDataset('raccoonState', rc.bellyTimer > 0 ? 'belly' : (rc.strikeAnim > 0 ? 'strike' : (rc.moving ? 'move' : 'sit')));
    setCanvasDataset('raccoonX', Math.round(baseX));
    setCanvasDataset('raccoonY', Math.round(homeY - 24 * sc));
    setCanvasDataset('raccoonSkin', isBeekeeper ? 'beekeeper' : (isDachnik ? 'dachnik' : 'default'));

    const joyPop = 1 + Math.sin(rc.joyBounce * Math.PI) * 0.10;
    const breathe = 1 + Math.sin(nowSec * 2.5) * 0.020;

    // 1. Soft grounded contact shadow anchored strictly ON the wooden planks (shrinks & softens mid-leap!)
    const airLift = Math.max(0, -strikeOffY);
    const shScale = Math.max(0.48, 1 - airLift / 220);
    ctx.save();
    ctx.translate(baseX, homeY);
    ctx.scale(sc * shScale, sc * shScale);
    ctx.globalAlpha = (isNight ? 0.64 : 0.46) * Math.max(0.32, 1 - (walkHop + rollHop + airLift * 0.55) / 110);
    drawSprSafe(ctx, isNight ? fxSprites.shadowNight : fxSprites.shadowWarm, -54, -6, 108, 20);
    ctx.restore();

    ctx.save();
    ctx.translate(baseX, baseY);
    ctx.scale(sc, sc);

    // Flip horizontally to face movement / chip strike target
    ctx.save();
    ctx.scale(rc.facing * joyPop * strikeSqX, joyPop * strikeSqY);

    const bellyReady = isCustomSkin
      ? !!(imgBellyCustom && imgBellyCustom.complete && imgBellyCustom.naturalWidth)
      : !!(imgBellyBody && imgBellyBody.complete && imgBellyBody.naturalWidth);

    if (rc.bellyBlend < 0.5 || !bellyReady) {
      // ---- PHOTOREALISTIC ADORABLE SITTING / ROAMING / LEAP-STRIKING BABY RACCOON ----
      const flipTilt = rc.bellyBlend * 0.85;
      const trotPitch = rc.moving ? Math.sin(rc.walkPhase) * 0.075 : Math.sin(nowSec * 1.4) * 0.016;
      const trotSquashX = rc.moving ? (1 + Math.cos(rc.walkPhase * 2) * 0.04) : 1;
      const trotSquashY = rc.moving ? (1 - Math.cos(rc.walkPhase * 2) * 0.04) : breathe;

      ctx.save();
      ctx.rotate(trotPitch - flipTilt + strikeRot);
      ctx.scale(trotSquashX, trotSquashY);

      if (isCustomSkin) {
        // Dressed Raccoon («Костюм дачника» 360x262 & «Костюм пасечника» 360x261): paws ground identically at y = +5!
        ctx.drawImage(imgSit, -58, -77, 114, 83);
        if (rc.blinkAmt > 0.16) {
          ctx.save();
          ctx.globalAlpha = Math.min(0.92, rc.blinkAmt * 1.15);
          ctx.fillStyle = '#141114';
          if (isBeekeeper) {
            ctx.beginPath(); ctx.ellipse(13.5, -45.5, 3.8, 2.7 * rc.blinkAmt, -0.06, 0, Math.PI * 2); ctx.fill();
            ctx.beginPath(); ctx.ellipse(27.5, -45.8, 3.8, 2.7 * rc.blinkAmt, 0.06, 0, Math.PI * 2); ctx.fill();
          } else {
            ctx.beginPath(); ctx.ellipse(14.5, -45.5, 4.0, 2.9 * rc.blinkAmt, -0.08, 0, Math.PI * 2); ctx.fill();
            ctx.beginPath(); ctx.ellipse(29.0, -46.2, 4.0, 2.9 * rc.blinkAmt, 0.08, 0, Math.PI * 2); ctx.fill();
          }
          ctx.restore();
        }
      } else {
        ctx.drawImage(imgSit, -52, -62, 104, 69);
        if (rc.blinkAmt > 0.16) {
          ctx.save();
          ctx.globalAlpha = Math.min(0.92, rc.blinkAmt * 1.15);
          ctx.fillStyle = '#141114';
          ctx.beginPath(); ctx.ellipse(20.6, -34.2, 4.2, 3.0 * rc.blinkAmt, -0.1, 0, Math.PI * 2); ctx.fill();
          ctx.beginPath(); ctx.ellipse(32.5, -36.0, 4.0, 2.8 * rc.blinkAmt, 0.1, 0, Math.PI * 2); ctx.fill();
          ctx.restore();
        }
      }

      if (isNight) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.17;
        ctx.drawImage(fxSprites.glowWarm, -30, isCustomSkin ? -78 : -68, 78, 38);
        ctx.restore();
      }
      ctx.restore();
    } else if (isCustomSkin) {
      // ---- DRESSED RACCOON («КОСТЮМ ДАЧНИКА» / «КОСТЮМ ПАСЕЧНИКА») SMILING BELLY-UP REACTION! ----
      const settle = (rc.bellyBlend - 0.5) * 2;
      const rock = Math.sin(nowSec * 6.0) * 0.056;
      const rollSettleRot = (1 - settle) * -0.45;
      const wiggleSqX = 1 + Math.sin(nowSec * 14.4) * 0.030;
      const wiggleSqY = breathe * (1 - Math.sin(nowSec * 14.4) * 0.036);

      ctx.save();
      ctx.rotate(rock + rollSettleRot);
      ctx.scale(wiggleSqX, wiggleSqY);
      if (isBeekeeper) {
        ctx.drawImage(imgBellyCustom, -67, -59, 134, 64);
      } else {
        ctx.drawImage(imgBellyCustom, -67, -64, 134, 70);
      }

      if (!isBeekeeper && rc.blinkAmt > 0.20) {
        ctx.save();
        ctx.globalAlpha = Math.min(0.88, rc.blinkAmt * 1.1);
        ctx.fillStyle = '#141114';
        ctx.beginPath(); ctx.ellipse(29.8, -32.2, 3.3, 2.3 * rc.blinkAmt, 0.35, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.ellipse(39.2, -23.5, 3.1, 2.2 * rc.blinkAmt, 0.35, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
      if (isNight) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.16;
        ctx.drawImage(fxSprites.glowWarm, -34, -68, 92, 42);
        ctx.restore();
      }
      ctx.restore();
    } else {
      // ---- DEFAULT PHOTOREALISTIC SMILING BELLY-UP RACCOON (ALL 4 REAL PAWS WIGGLING!) ----
      const settle = (rc.bellyBlend - 0.5) * 2;
      const rock = Math.sin(nowSec * 5.6) * 0.048;
      const rollSettleRot = (1 - settle) * -0.45;
      const S = 0.60;

      const wUL = Math.sin(nowSec * 14.2);
      const wUR = Math.sin(nowSec * 15.6 + 1.85);
      const wDL = Math.sin(nowSec * 14.8 + 3.05);
      const wDR = Math.sin(nowSec * 16.2 + 4.10);
      const wTail = Math.sin(nowSec * 9.2);

      ctx.save();
      ctx.rotate(rock + rollSettleRot);
      ctx.scale(S, S * breathe);

      if (imgBellyParts && imgBellyParts.complete && imgBellyParts.naturalWidth) {
        ctx.save();
        ctx.translate(-62, -10);
        ctx.rotate(wTail * 0.20);
        ctx.drawImage(imgBellyParts, 264, 68, 116, 80, -52, -22, 58, 40);
        ctx.restore();

        ctx.save();
        ctx.translate(-58, -53 - wUL * 2.2);
        ctx.rotate(wUL * 0.26);
        ctx.drawImage(imgBellyParts, 0, 0, 56, 90, -16, -36, 28, 45);
        ctx.restore();

        ctx.save();
        ctx.translate(-2, -56 - wUR * 2.4);
        ctx.rotate(wUR * 0.28);
        ctx.drawImage(imgBellyParts, 64, 0, 88, 102, -12, -41, 44, 51);
        ctx.restore();
      }

      ctx.drawImage(imgBellyBody, -72, -88, 166, 102);

      if (rc.blinkAmt > 0.20) {
        ctx.save();
        ctx.globalAlpha = Math.min(0.88, rc.blinkAmt * 1.1);
        ctx.fillStyle = '#141114';
        ctx.beginPath(); ctx.ellipse(46.2, -55.0, 5.2, 3.6 * rc.blinkAmt, 0.35, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.ellipse(59.2, -40.2, 5.0, 3.4 * rc.blinkAmt, 0.35, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }

      if (imgBellyParts && imgBellyParts.complete && imgBellyParts.naturalWidth) {
        ctx.save();
        ctx.translate(-51, -5 - wDL * 1.8);
        ctx.rotate(wDL * 0.24);
        ctx.drawImage(imgBellyParts, 160, 0, 56, 68, -21, -17, 28, 34);
        ctx.restore();

        ctx.save();
        ctx.translate(44, -10 - wDR * 1.8);
        ctx.rotate(wDR * 0.26);
        ctx.drawImage(imgBellyParts, 224, 0, 68, 60, -4, -16, 34, 30);
        ctx.restore();
      }

      if (isNight) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.16;
        ctx.drawImage(fxSprites.glowWarm, -40, -102, 130, 58);
        ctx.restore();
      }
      ctx.restore();
    }

    ctx.restore(); // end facing scale
    // Cute pair of little honeybees playfully buzzing around Beekeeper Raccoon's hat!
    if (isBeekeeper) {
      for (let bi = 0; bi < 2; bi++) {
        const ang = nowSec * (2.6 + bi * 0.9) + bi * 3.14;
        const bx = rc.facing * (bi === 0 ? -24 : 30) + Math.cos(ang) * (12 + bi * 5);
        const by = (rc.bellyBlend >= 0.5 ? -56 : -70) + Math.sin(ang * 1.7) * 7;
        const bFace = Math.sin(ang) < 0 ? 1 : -1;
        const flap = Math.sin(nowSec * 46 + bi * 2.1);
        ctx.save();
        ctx.translate(bx, by);
        ctx.scale(bFace, 1);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
        ctx.beginPath();
        ctx.ellipse(-0.8, -2.5 + flap * 1.1, 2.6, 1.4, -0.45 + flap * 0.3, 0, Math.PI * 2);
        ctx.ellipse(1.0, -2.3 - flap * 0.9, 2.1, 1.2, 0.35 - flap * 0.25, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#f8c828';
        ctx.beginPath();
        ctx.ellipse(0, 0, 3.4, 2.2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#1b1306';
        ctx.fillRect(-1.4, -2.0, 1.0, 4.0);
        ctx.fillRect(0.6, -2.0, 1.0, 4.0);
        ctx.restore();
      }
    }
    ctx.restore(); // end baseX/baseY transform

    // Floating cute pink & gold hearts rising above his tummy!
    for (const h of rc.hearts) {
      drawCuteHeart(h.x, h.y, h.sz * (0.65 + 0.35 * Math.sin(h.life * Math.PI)), h.col, Math.min(1, h.life * 1.4));
    }

    // Playful golden paw-swipe crescent arc at chip impact point!
    if (rc.pawArcLife > 0.02) {
      ctx.save();
      ctx.translate(rc.pawArcX, rc.pawArcY);
      ctx.scale(rc.pawArcFlip, 1);
      ctx.globalAlpha = rc.pawArcLife * 0.92;
      ctx.strokeStyle = '#fff3a8';
      ctx.lineWidth = 4.2 * rc.pawArcLife;
      ctx.lineCap = 'round';
      for (let k = -1; k <= 1; k++) {
        ctx.beginPath();
        ctx.arc(k * 7, k * 5, 22 + (1 - rc.pawArcLife) * 14, -Math.PI * 0.65, Math.PI * 0.15);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  // ==================== INTERACTIVE COSMETIC MAP PROPS (ALL 4 LOCATIONS!) ====================
  const bgMapCache = { w: 0, h: 0, srW: 0, srH: 0, drawW: 440, drawH: 782, offX: 0, offY: 0, stageDx: 0, stageDy: 0 };
  const cachedPropGeoms = { key: '', thermos: null, pitcher: null, flask: null, factoryValve: null };
  function invalidatePropGeomCache() {
    bgMapCache.w = 0;
    cachedPropGeoms.key = '';
    cachedPropGeoms.thermos = null;
    cachedPropGeoms.pitcher = null;
    cachedPropGeoms.flask = null;
    cachedPropGeoms.factoryValve = null;
  }
  function updateBgMapCache() {
    if (!gameShell || !stageWrap) return;
    const sr = gameShell.getBoundingClientRect();
    const tr = stageWrap.getBoundingClientRect();
    if (sr.width < 10 || sr.height < 10) return;
    const scale = Math.max(sr.width / 720, sr.height / 1280);
    bgMapCache.w = stageW;
    bgMapCache.h = stageH;
    bgMapCache.srW = sr.width;
    bgMapCache.srH = sr.height;
    bgMapCache.drawW = 720 * scale;
    bgMapCache.drawH = 1280 * scale;
    bgMapCache.offX = (sr.width - bgMapCache.drawW) * 0.5;
    // Matches CSS `background-position: center bottom` on .game-shell across EVERY viewport aspect ratio (iPhone PWA, Safari with URL bar, iPad, Desktop)!
    bgMapCache.offY = sr.height - bgMapCache.drawH;
    bgMapCache.stageDx = tr.left - sr.left;
    bgMapCache.stageDy = tr.top - sr.top;
    cachedPropGeoms.key = `${stageW}|${stageH}|${bgMapCache.offX.toFixed(1)}|${bgMapCache.offY.toFixed(1)}|${bgMapCache.stageDy.toFixed(1)}`;
    cachedPropGeoms.thermos = null;
    cachedPropGeoms.pitcher = null;
    cachedPropGeoms.flask = null;
    cachedPropGeoms.factoryValve = null;
  }

  function bgNormToStage(nx, ny) {
    if (bgMapCache.w !== stageW || bgMapCache.h !== stageH) updateBgMapCache();
    return {
      x: bgMapCache.offX + nx * bgMapCache.drawW - bgMapCache.stageDx,
      y: bgMapCache.offY + ny * bgMapCache.drawH - bgMapCache.stageDy
    };
  }

  function stageXToBgNorm(x) {
    if (bgMapCache.w !== stageW || bgMapCache.h !== stageH) updateBgMapCache();
    return (x + bgMapCache.stageDx - bgMapCache.offX) / Math.max(1, bgMapCache.drawW);
  }

  // Exact vertical plank seams measured from bg_wood.jpg (720x1280) so scratches NEVER cross dark plank gaps!
  const WOOD_PLANK_SEAMS = [0.000, 0.145, 0.287, 0.432, 0.576, 0.720, 0.865, 1.000];

  // Exact inner-glass silhouette measured from bg_summer.jpg (720x1280), strictly excluding glass wall & handle!
  const SUMMER_PITCHER_INNER_POLY = [
    [0.909, 0.597], [0.908, 0.614], [0.901, 0.634], [0.901, 0.654], [0.910, 0.670],
    [0.960, 0.670], [0.968, 0.654], [0.967, 0.634], [0.961, 0.614], [0.960, 0.597]
  ];

  // Pre-seeded fine deterministic micro-foam bubbles so lemonade froth looks organic without flickering!
  const PITCHER_MICRO_FOAM = (() => {
    const arr = [];
    for (let i = 0; i < 44; i++) {
      const t = (i + 0.5) / 44;
      const s1 = Math.sin(i * 12.9898) * 43758.5453;
      const r1 = s1 - Math.floor(s1);
      const s2 = Math.sin(i * 78.233 + 1.7) * 24634.6345;
      const r2 = s2 - Math.floor(s2);
      const s3 = Math.sin(i * 39.425 + 4.2) * 19384.2345;
      const r3 = s3 - Math.floor(s3);
      arr.push({
        u: 0.04 + t * 0.92 + (r1 - 0.5) * 0.04,
        v: r2,
        rad: 0.65 + r3 * r3 * 1.45,
        phase: r1 * Math.PI * 2,
        bright: r2 > 0.58
      });
    }
    return arr;
  })();

  const sceneProps = {
    thermos: { open: false, openAnim: 0, twistPhase: 0, steamAcc: 0, steams: [] },
    woodScratches: [],
    woodSplinters: [],
    summerPitcher: {
      foamLevel: 0,
      foamBubbles: [],
      bees: [
        { x: 0, y: 0, vx: 0, vy: 0, phase: 0.2, orbitR: 13, orbitY: -8, fleeTimer: 0, init: false },
        { x: 0, y: 0, vx: 0, vy: 0, phase: 2.4, orbitR: 19, orbitY: -17, fleeTimer: 0, init: false },
        { x: 0, y: 0, vx: 0, vy: 0, phase: 4.5, orbitR: 11, orbitY: 3, fleeTimer: 0, init: false }
      ]
    },
    factoryFlask: { fizz: 0, spawnAcc: 0, bubbles: [], ripples: [] }
  };

  function resetSceneProps() {
    invalidatePropGeomCache();
    sceneProps.thermos.steams.length = 0;
    sceneProps.woodScratches.length = 0;
    sceneProps.woodSplinters.length = 0;
    sceneProps.summerPitcher.foamLevel = 0;
    sceneProps.summerPitcher.foamBubbles.length = 0;
    for (const b of sceneProps.summerPitcher.bees) { b.init = false; b.fleeTimer = 0; }
    sceneProps.factoryFlask.fizz = 0;
    sceneProps.factoryFlask.bubbles.length = 0;
    sceneProps.factoryFlask.ripples.length = 0;
    const fg = sceneEvent.factoryGas;
    fg.active = false;
    fg.leaking = false;
    fg.disperseMode = false;
    fg.remSec = 0;
    fg.density = 0;
    fg.valveOpenAmt = 0;
    fg.valveAngle = 0;
    fg.valveWobble = 0;
    fg.puffs.length = 0;
    fg.jetStreaks.length = 0;
    fg.lastIntervalSec = getFactoryGasIntervalSec();
    fg.cooldownSec = Math.min(180, fg.lastIntervalSec);
    if (typeof Canyon3D !== 'undefined' && Canyon3D.reset) Canyon3D.reset();
    setCanvasDataset('factoryGas', null);
    setCanvasDataset('thermosOpen', sceneProps.thermos.open);
    setCanvasDataset('woodScratches', '0');
    setCanvasDataset('pitcherFoam', '0.00');
    setCanvasDataset('beesScared', 'false');
    setCanvasDataset('flaskBubbles', '0');
  }

  const thermosNightCache = { body: null, cap: null, bodyDay: null };
  function getThermosSprite(kind, isNight) {
    const raw = kind === 'cap' ? chipImages.thermosCap : chipImages.thermosBody;
    if (!raw || !raw.complete || !raw.naturalWidth) return null;
    if (!isNight && kind === 'cap') return raw;
    const cacheKey = isNight ? kind : 'bodyDay';
    if (thermosNightCache[cacheKey]) return thermosNightCache[cacheKey];

    const c = document.createElement('canvas');
    c.width = raw.naturalWidth;
    c.height = raw.naturalHeight;
    const g = c.getContext('2d');
    g.drawImage(raw, 0, 0);

    if (isNight) {
      // Cool moonlit midnight-blue metallic color grade matching bg_winter_night.jpg seamlessly!
      g.globalCompositeOperation = 'source-atop';
      g.fillStyle = 'rgba(54, 82, 132, 0.50)';
      g.fillRect(0, 0, c.width, c.height);
      g.globalCompositeOperation = 'multiply';
      g.fillStyle = 'rgba(136, 168, 214, 0.86)';
      g.fillRect(0, 0, c.width, c.height);
      // Crisp lunar rim highlight on left steel edge
      g.globalCompositeOperation = 'source-atop';
      const rim = g.createLinearGradient(0, 0, c.width, 0);
      rim.addColorStop(0.00, 'rgba(165, 212, 255, 0.26)');
      rim.addColorStop(0.28, 'rgba(180, 220, 255, 0.08)');
      rim.addColorStop(0.72, 'rgba(14, 24, 48, 0.14)');
      rim.addColorStop(1.00, 'rgba(10, 18, 38, 0.34)');
      g.fillStyle = rim;
      g.fillRect(0, 0, c.width, c.height);
      // Restore EXACT original transparent cutout mask so multiply NEVER leaves a blue bounding box!
      g.globalCompositeOperation = 'destination-in';
      g.drawImage(raw, 0, 0);
    }

    if (kind === 'body') {
      // Smoothly melt the lower brushed-steel cylinder into the photographed thermos body WELL above stageH -> ZERO horizontal seam!
      g.globalCompositeOperation = 'destination-in';
      const fadeG = g.createLinearGradient(0, c.height * 0.27, 0, c.height * 0.46);
      fadeG.addColorStop(0, 'rgba(255,255,255,1)');
      fadeG.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = fadeG;
      g.fillRect(0, 0, c.width, c.height);
    }

    thermosNightCache[cacheKey] = c;
    return c;
  }

  const thermosGapPatchCache = {};
  function getThermosGapPatch(isNight) {
    const key = isNight ? 'night' : 'day';
    if (thermosGapPatchCache[key]) return thermosGapPatchCache[key];
    const bgImg = isNight ? chipImages.bgWinterNight : chipImages.bgWinter;
    if (!bgImg || !bgImg.complete || !bgImg.naturalWidth) return null;
    const nw = bgImg.naturalWidth, nh = bgImg.naturalHeight;
    const pw = 128, ph = 72;
    const c = document.createElement('canvas');
    c.width = pw;
    c.height = ph;
    const g = c.getContext('2d');
    const sy = 0.606 * nh, sh = 0.066 * nh;

    // Left half: horizontally MIRRORED adjacent snowy pine [0.744..0.807] so x=0 matches nx=0.807 100% continuously!
    g.save();
    g.translate(pw * 0.54, 0);
    g.scale(-1, 1);
    g.drawImage(bgImg, 0.744 * nw, sy, 0.063 * nw, sh, 0, 0, pw * 0.54, ph);
    g.restore();

    // Right half: horizontally MIRRORED adjacent snowy pine [0.928..0.991] so x=pw matches nx=0.928 100% continuously!
    g.save();
    g.translate(pw, 0);
    g.scale(-1, 1);
    g.drawImage(bgImg, 0.928 * nw, sy, 0.063 * nw, sh, 0, 0, pw * 0.54, ph);
    g.restore();

    // Soft feathered outer boundary (horizontal & vertical) -> ZERO crisp rectangular seams!
    g.globalCompositeOperation = 'destination-in';
    const hFade = g.createLinearGradient(0, 0, pw, 0);
    hFade.addColorStop(0.00, 'rgba(255,255,255,0)');
    hFade.addColorStop(0.14, 'rgba(255,255,255,1)');
    hFade.addColorStop(0.86, 'rgba(255,255,255,1)');
    hFade.addColorStop(1.00, 'rgba(255,255,255,0)');
    g.fillStyle = hFade;
    g.fillRect(0, 0, pw, ph);

    const vFade = g.createLinearGradient(0, 0, 0, ph);
    vFade.addColorStop(0.00, 'rgba(255,255,255,0)');
    vFade.addColorStop(0.16, 'rgba(255,255,255,1)');
    vFade.addColorStop(0.84, 'rgba(255,255,255,1)');
    vFade.addColorStop(1.00, 'rgba(255,255,255,0)');
    g.fillStyle = vFade;
    g.fillRect(0, 0, pw, ph);

    thermosGapPatchCache[key] = c;
    return c;
  }

  function getWinterThermosGeom() {
    if (bgMapCache.w !== stageW || bgMapCache.h !== stageH) updateBgMapCache();
    if (cachedPropGeoms.thermos) return cachedPropGeoms.thermos;
    const pTL = bgNormToStage(0.808, 0.608);
    const pEdgeR = bgNormToStage(0.927, 0.660);
    const pMidSeam = bgNormToStage(0.8675, 0.666);
    const pBot = bgNormToStage(0.927, 0.824);
    const baseW = Math.max(30, pEdgeR.x - pTL.x) * 1.04;
    const capX = (pTL.x + pEdgeR.x) * 0.5;
    const baseY = pBot.y + 3;
    const bodyBelowH = Math.max(42, baseY - pMidSeam.y);
    const bodyH = bodyBelowH / 0.772;
    const bodyTopY = pMidSeam.y - bodyH * 0.228;
    const capW = baseW * 1.02;
    const capH = Math.max(capW * (122 / 150), pMidSeam.y - pTL.y + 3);
    const patchL = bgNormToStage(0.802, 0.606).x;
    const patchR = bgNormToStage(0.933, 0.668).x;
    const patchRefY0 = bgNormToStage(0.802, 0.606).y;
    const patchRefY1 = bgNormToStage(0.802, 0.672).y;
    cachedPropGeoms.thermos = {
      capL: capX - capW * 0.5,
      capR: capX + capW * 0.5,
      capX,
      capTopY: pMidSeam.y - capH * 0.96,
      seamEdgeY: pEdgeR.y,
      seamY: pMidSeam.y,
      seamSag: Math.max(2, pMidSeam.y - pEdgeR.y),
      bodyX: capX - baseW * 0.5,
      bodyTopY,
      bodyW: baseW,
      bodyH,
      baseY,
      capW,
      capH,
      patchL,
      patchR,
      patchRefY0,
      patchRefY1,
      hitL: Math.min(capX - baseW * 0.5 - 16, stageW - 72),
      hitR: Math.max(capX + baseW * 0.5 + 18, stageW),
      hitT: pMidSeam.y - capH - 24,
      hitB: Math.min(stageH, baseY + 12)
    };
    return cachedPropGeoms.thermos;
  }

  function getSummerPitcherGeom() {
    if (bgMapCache.w !== stageW || bgMapCache.h !== stageH) updateBgMapCache();
    if (cachedPropGeoms.pitcher) return cachedPropGeoms.pitcher;
    const pL = bgNormToStage(0.908, 0.597);
    const pR = bgNormToStage(0.961, 0.670);
    const pMen = bgNormToStage(0.935, 0.617);
    const glX1 = bgNormToStage(0.916, 0.610).x;
    const glX2 = bgNormToStage(0.953, 0.610).x;
    cachedPropGeoms.pitcher = {
      leftX: pL.x,
      rightX: pR.x,
      midX: (pL.x + pR.x) * 0.5,
      rimY: pL.y,
      meniscusY: pMen.y,
      botY: pR.y,
      glX1,
      glX2,
      w: Math.max(18, pR.x - pL.x),
      hitL: Math.min(pL.x - 18, stageW - 68),
      hitR: Math.max(pR.x + 22, stageW),
      hitT: pL.y - 26,
      hitB: pR.y + 24
    };
    return cachedPropGeoms.pitcher;
  }

  function getFactoryFlaskGeom() {
    if (bgMapCache.w !== stageW || bgMapCache.h !== stageH) updateBgMapCache();
    if (cachedPropGeoms.flask) return cachedPropGeoms.flask;
    const jTL = bgNormToStage(0.859, 0.278);
    const jBR = bgNormToStage(0.998, 0.361);
    const bTL = bgNormToStage(0.880, 0.584);
    const bBR = bgNormToStage(0.934, 0.607);
    cachedPropGeoms.flask = {
      jarL: jTL.x, jarR: jBR.x, jarT: jTL.y, jarB: jBR.y,
      beakerL: bTL.x, beakerR: bBR.x, beakerT: bTL.y, beakerB: bBR.y,
      hitL: Math.min(jTL.x - 18, stageW - 76),
      hitR: stageW,
      hitT: jTL.y - 34,
      hitB: bBR.y + 28
    };
    return cachedPropGeoms.flask;
  }

  function getFactoryValveGeom() {
    if (bgMapCache.w !== stageW || bgMapCache.h !== stageH) updateBgMapCache();
    if (cachedPropGeoms.factoryValve) return cachedPropGeoms.factoryValve;
    // Exact pixel-measured coordinates from updated clean bg_factory.jpg (720x1280):
    // Bare T-junction valve spindle center at (0.122, 0.596) r=0.048; new flanged iron exhaust nozzle mouth at (0.246, 0.374)!
    const pV = bgNormToStage(0.122, 0.596);
    const pNoz = bgNormToStage(0.246, 0.374);
    const r = Math.max(19, 0.048 * bgMapCache.drawW);
    cachedPropGeoms.factoryValve = {
      vx: pV.x,
      vy: pV.y,
      r,
      nozzleX: Math.max(10, pNoz.x),
      nozzleY: pNoz.y,
      hitL: Math.max(0, pV.x - r - 20),
      hitR: Math.max(pV.x + r + 26, 76),
      hitT: pV.y - r - 24,
      hitB: pV.y + r + 26
    };
    return cachedPropGeoms.factoryValve;
  }

  // Hoisted static volumetric steam descriptors -> ZERO per-frame array/object allocations on Winter thermos!
  const THERMOS_STEAM_RIBBONS = [
    { side: -1, ph: 0.0, reach: 0.68, riseMul: 1.56, w: 7.4 },
    { side: -1, ph: 1.8, reach: 0.52, riseMul: 1.92, w: 4.8 },
    { side:  1, ph: 0.9, reach: 0.66, riseMul: 1.52, w: 7.0 },
    { side:  1, ph: 2.7, reach: 0.50, riseMul: 1.86, w: 4.6 }
  ];
  const THERMOS_STEAM_STREAMS = [
    { side: -1, ph: 0.0, spread: 0.44, riseMul: 1.85 },
    { side:  1, ph: 2.2, spread: 0.42, riseMul: 1.78 },
    { side:  0, ph: 1.1, spread: 0.22, riseMul: 1.45 }
  ];

  function spawnThermosSteamPuff(g, burst = false) {
    const th = sceneProps.thermos;
    if (th.steams.length >= 24) return;
    // Emit rich volumetric steam right from the slightly unscrewed 1-turn gap under the cap!
    const side = (Math.random() < 0.5 ? -1 : 1) * (0.16 + Math.random() * 0.34);
    const emitX = Math.min(g.capX + side * g.capW, stageW - 8);
    const emitY = g.seamY - g.bodyH * (0.015 + th.openAnim * 0.032);
    th.steams.push({
      x: emitX,
      y: emitY,
      vx: side * (burst ? 26 : 16) + (Math.random() - 0.5) * 9,
      vy: -(22 + Math.random() * (burst ? 28 : 20)),
      r: (burst ? 11 : 9.0) + Math.random() * 7.5,
      grow: 18 + Math.random() * 16,
      phase: Math.random() * Math.PI * 2,
      age: 0,
      maxAge: 1.70 + Math.random() * 1.05
    });
  }

  function spawnFactoryBubble(vessel, g) {
    const fl = sceneProps.factoryFlask;
    if (fl.bubbles.length >= 46) return;
    const isJar = vessel === 'jar';
    const xL = isJar ? (g.jarL + 4) : (g.beakerL + 2.5);
    const xR = isJar ? Math.min(g.jarR - 4, stageW - 3) : Math.min(g.beakerR - 2.5, stageW - 2);
    if (xR <= xL + 2) return;
    const yBot = isJar ? (g.jarB - 2) : (g.beakerB - 1.5);
    const yTop = isJar ? (g.jarT + 1.5) : (g.beakerT + 1);
    const depth = 0.42 + Math.random() * 0.58;
    // Mostly fine natural micro-bubbles matching the photo bioreactor, with occasional medium bubbles
    const szRoll = Math.random();
    const r = isJar
      ? (szRoll < 0.72 ? (1.1 + Math.random() * 1.5) : (2.4 + Math.random() * 1.6)) * (0.72 + 0.28 * depth)
      : (0.85 + Math.random() * 1.15) * (0.75 + 0.25 * depth);
    fl.bubbles.push({
      vessel,
      x: xL + Math.random() * (xR - xL),
      xMin: xL,
      xMax: xR,
      y: yBot - Math.random() * (isJar ? 6 : 3),
      yTop,
      vy: -(isJar ? (24 + Math.random() * 34) : (14 + Math.random() * 18)) * (0.7 + 0.35 * depth),
      r,
      depth,
      phase: Math.random() * Math.PI * 2,
      wobble: isJar ? (5.5 + Math.random() * 8.0) : (2.2 + Math.random() * 3.5)
    });
  }

  function tryTapSceneProp(x, y) {
    const loc = state.currentLocation || 'classic';

    if (loc === 'canyon' && typeof Canyon3D !== 'undefined' && Canyon3D.tryTapStagePoint) {
      return Canyon3D.tryTapStagePoint(x, y);
    }

    if (loc === 'winter') {
      const g = getWinterThermosGeom();
      if (x >= g.hitL && x <= g.hitR && y >= g.hitT && y <= g.hitB) {
        const th = sceneProps.thermos;
        th.open = !th.open;
        setCanvasDataset('thermosOpen', th.open);
        Sound.playThermosTwist(th.open);
        Haptics.trigger('ui');
        if (th.open) {
          for (let i = 0; i < 8; i++) spawnThermosSteamPuff(g, true);
        }
        if (state.achStats) state.achStats.propInteractions = (state.achStats.propInteractions || 0) + 1;
        return true;
      }
      return false;
    }

    if (loc === 'summer') {
      const g = getSummerPitcherGeom();
      if (x >= g.hitL && x <= g.hitR && y >= g.hitT && y <= g.hitB) {
        const sp = sceneProps.summerPitcher;
        sp.foamLevel = Math.min(1.0, sp.foamLevel + 0.30);
        const visL = g.leftX + 3;
        const visR = Math.min(g.rightX - 3, stageW - 2);
        const span = Math.max(4, visR - visL);
        for (let i = 0; i < 12; i++) {
          if (sp.foamBubbles.length < 36) {
            sp.foamBubbles.push({
              x: visL + Math.random() * span,
              y: g.botY - 5 - Math.random() * Math.max(6, g.botY - g.meniscusY - 6),
              yTop: g.meniscusY - sp.foamLevel * 5,
              vy: -(18 + Math.random() * 22),
              r: 0.65 + Math.random() * 0.85,
              phase: Math.random() * Math.PI * 2
            });
          }
        }
        for (let i = 0; i < sp.bees.length; i++) {
          const b = sp.bees[i];
          b.fleeTimer = 3.8 + i * 0.55;
          b.vx = -(155 + Math.random() * 95);
          b.vy = -(75 + Math.random() * 115) + (i === 2 ? 40 : 0);
        }
        canvas.dataset.pitcherFoam = sp.foamLevel.toFixed(2);
        canvas.dataset.beesScared = 'true';
        Sound.playPitcherFizz();
        Haptics.trigger('ui');
        if (state.achStats) state.achStats.propInteractions = (state.achStats.propInteractions || 0) + 1;
        return true;
      }
      return false;
    }

    if (loc === 'factory') {
      // Check left-pipe red industrial gas valve FIRST (allows player to twist it shut & stop gas leak!)
      const vg = getFactoryValveGeom();
      if (x >= vg.hitL && x <= vg.hitR && y >= vg.hitT && y <= vg.hitB) {
        const fg = sceneEvent.factoryGas;
        if (fg.leaking) {
          closeFactoryGasValve();
        } else {
          fg.valveWobble = 0.34;
          Sound.playValveTurn(false, true);
          Haptics.trigger('ui');
        }
        return true;
      }
      const g = getFactoryFlaskGeom();
      if (x >= g.hitL && x <= g.hitR && y >= g.hitT && y <= g.hitB) {
        const fl = sceneProps.factoryFlask;
        fl.fizz = Math.min(1.6, fl.fizz + 0.65);
        for (let i = 0; i < 14; i++) spawnFactoryBubble('jar', g);
        for (let i = 0; i < 6; i++) spawnFactoryBubble('beaker', g);
        HdrFxLayer.spawnLabPulse(Math.min((g.jarL + g.jarR) * 0.5, stageW - 14), (g.jarT + g.jarB) * 0.5);
        canvas.dataset.flaskBubbles = String(fl.bubbles.length);
        Sound.playLabBubbles();
        Haptics.trigger('ui');
        if (state.achStats) state.achStats.propInteractions = (state.achStats.propInteractions || 0) + 1;
        return true;
      }
      return false;
    }

    if (loc === 'classic') {
      // Wooden plank wall (strictly above tabletop & well outside chip hit zone)
      if (y > 46 && y < stageH - 36 && Math.hypot(x - chipCX, y - chipCY) > chipSize * 0.50) {
        // Clip strictly to the single wooden plank tapped so scratches NEVER cross dark plank seam gaps!
        const nx = stageXToBgNorm(x);
        let pL = 0.005, pR = 0.995;
        for (let s = 0; s < WOOD_PLANK_SEAMS.length - 1; s++) {
          if (nx >= WOOD_PLANK_SEAMS[s] && nx <= WOOD_PLANK_SEAMS[s + 1]) {
            pL = WOOD_PLANK_SEAMS[s] + 0.006;
            pR = WOOD_PLANK_SEAMS[s + 1] - 0.006;
            break;
          }
        }
        const clipL = bgNormToStage(pL, 0.5).x;
        const clipR = bgNormToStage(pR, 0.5).x;
        // Clamp gouge center gently inside plank interior so deep chiseled gouges never smear across dark plank seams!
        const safeX = Math.max(clipL + 6, Math.min(clipR - 6, x));
        const quad = (sceneProps.woodScratches.length + Math.floor(Math.random() * 3)) % 4;
        const baseAng = (Math.random() - 0.5) * 0.36;
        const size = 56 + Math.random() * 26;
        const flipX = Math.random() < 0.5 ? -1 : 1;
        sceneProps.woodScratches.push({
          x: safeX, y, ang: baseAng, quad, size, flipX, clipL, clipR,
          age: 0, holdDur: 2.4, healDur: 1.6
        });
        if (sceneProps.woodScratches.length > 10) sceneProps.woodScratches.shift();
        for (let i = 0; i < 8; i++) {
          const a = -Math.PI * 0.5 + (Math.random() - 0.5) * 2.8;
          const spd = 42 + Math.random() * 92;
          sceneProps.woodSplinters.push({
            x: safeX + (Math.random() - 0.5) * 18,
            y: y + (Math.random() - 0.5) * 18,
            vx: Math.cos(a) * spd,
            vy: Math.sin(a) * spd - 36,
            len: 3.2 + Math.random() * 5.2,
            thick: 1.0 + Math.random() * 1.1,
            col: i % 3 === 0 ? '#e2b372' : (i % 3 === 1 ? '#b87d3e' : '#3e210d'),
            rot: Math.random() * Math.PI,
            vrot: (Math.random() - 0.5) * 18,
            life: 1.0
          });
        }
        setCanvasDataset('woodScratches', sceneProps.woodScratches.length);
        Sound.playWoodScratch();
        Haptics.trigger('ui');
        if (state.achStats) state.achStats.propInteractions = (state.achStats.propInteractions || 0) + 1;
        return true;
      }
      return false;
    }

    return false;
  }

  function traceSummerPitcherClip() {
    ctx.beginPath();
    for (let i = 0; i < SUMMER_PITCHER_INNER_POLY.length; i++) {
      const pt = bgNormToStage(SUMMER_PITCHER_INNER_POLY[i][0], SUMMER_PITCHER_INNER_POLY[i][1]);
      if (i === 0) ctx.moveTo(pt.x, pt.y);
      else ctx.lineTo(pt.x, pt.y);
    }
    ctx.closePath();
    ctx.clip();
  }

  function stepAndDrawScenePropsBack(dt, nowSec) {
    const loc = state.currentLocation || 'classic';
    const isNight = effectiveColorMode === 'dark';

    // 1. CLASSIC DEEP 3D CARVED WOOD GOUGES (photorealistic splintered decals clipped strictly to each wooden plank!)
    if (loc === 'classic' && sceneProps.woodScratches.length > 0) {
      const gougeAtlas = chipImages.woodGouges;
      const atlasReady = !!(gougeAtlas && gougeAtlas.complete && gougeAtlas.naturalWidth);
      const qSz = atlasReady ? gougeAtlas.naturalWidth * 0.5 : 192;

      for (let i = sceneProps.woodScratches.length - 1; i >= 0; i--) {
        const sc = sceneProps.woodScratches[i];
        sc.age += dt;
        const total = sc.holdDur + sc.healDur;
        if (sc.age >= total) {
          sceneProps.woodScratches.splice(i, 1);
          continue;
        }
        const carve = Math.min(1, sc.age / 0.085);
        const carveEase = 1 - Math.pow(1 - carve, 3);
        const heal = sc.age > sc.holdDur ? Math.max(0, 1 - (sc.age - sc.holdDur) / sc.healDur) : 1;
        const vis = heal * heal;
        const drawScale = (0.74 + 0.26 * carveEase) * (0.88 + 0.12 * heal);

        ctx.save();
        // Strictly confine each carved gouge to its tapped wooden plank & strictly above tabletop!
        ctx.beginPath();
        ctx.rect(sc.clipL, 0, Math.max(4, sc.clipR - sc.clipL), stageH - 36);
        ctx.clip();

        ctx.translate(sc.x, sc.y);
        ctx.rotate(sc.ang);
        ctx.scale(sc.flipX * drawScale, drawScale);

        if (atlasReady) {
          const sx = (sc.quad % 2) * qSz;
          const sy = Math.floor(sc.quad / 2) * qSz;
          const half = sc.size * 0.5;
          // Pass 1: Deep recessed V-trench multiply shadow so wood grain darkens organically into the wall
          ctx.save();
          ctx.globalCompositeOperation = 'multiply';
          ctx.globalAlpha = vis * (isNight ? 0.56 : 0.44);
          ctx.drawImage(gougeAtlas, sx, sy, qSz, qSz, -half, -half, sc.size, sc.size);
          ctx.restore();

          // Pass 2: Crisp photorealistic 3D carved wood gouge + pale splintered raw-wood bevels
          ctx.globalAlpha = vis * (isNight ? 0.88 : 0.96);
          ctx.drawImage(gougeAtlas, sx, sy, qSz, qSz, -half, -half, sc.size, sc.size);
        }
        ctx.restore();
      }
      setCanvasDataset('woodScratches', sceneProps.woodScratches.length);
    }

    // 2. WINTER PHOTOREALISTIC 3D STAINLESS-STEEL THERMOS (1 clean 360° twist -> small crack-open lift + rich volumetric steam!)
    if (loc === 'winter') {
      const th = sceneProps.thermos;
      const g = getWinterThermosGeom();
      const target = th.open ? 1 : 0;
      if (Math.abs(th.openAnim - target) > 0.002) {
        const dir = target > th.openAnim ? 1 : -1;
        // ~0.46s smooth single-turn twist duration
        th.openAnim = Math.max(0, Math.min(1, th.openAnim + dir * dt * 2.18));
      } else {
        th.openAnim = target;
      }

      if (th.open && th.openAnim > 0.22) {
        th.steamAcc += dt;
        if (th.steamAcc >= 0.095) {
          th.steamAcc = 0;
          spawnThermosSteamPuff(g, false);
        }
      }

      const a = th.openAnim;
      const easeA = a * a * (3 - 2 * a);
      // Exactly ONE clean 360° twist turn (0 -> 2π) unscrewing the cap by a subtle realistic gap (~5.6% bodyH)!
      th.twistPhase = easeA * Math.PI * 2;
      const liftY = easeA * g.bodyH * 0.056;
      const twistActive = Math.sin(easeA * Math.PI);
      const twistShiftX = Math.sin(th.twistPhase) * 0.85 * twistActive;

      const bodySpr = getThermosSprite('body', isNight);
      const capSpr = getThermosSprite('cap', isNight);

      if (bodySpr && capSpr) {
        const capDrawY = g.capTopY - liftY;
        const capDrawL = g.capL + twistShiftX;
        const capDrawR = g.capR + twistShiftX;
        ctx.save();
        // 2A-0. ONLY when unscrewed (easeA > 0.02), seamlessly conceal the photographed closed-cap zone behind the small exposed gap!
        if (easeA > 0.02) {
          const gapPatch = getThermosGapPatch(isNight);
          if (gapPatch) {
            const gapTopY = Math.max(g.patchRefY0, capDrawY + g.capH - 7);
            const gapBotY = g.seamY + 4;
            const pw = Math.max(24, g.patchR - g.patchL);
            const gh = Math.max(6, gapBotY - gapTopY);
            const refSpan = Math.max(1, g.patchRefY1 - g.patchRefY0);
            const srcTopFrac = Math.max(0, Math.min(0.85, (gapTopY - g.patchRefY0) / refSpan));
            const srcBotFrac = Math.max(srcTopFrac + 0.12, Math.min(1, (gapBotY - g.patchRefY0) / refSpan));
            ctx.save();
            ctx.globalAlpha = Math.min(1, easeA * 3.8);
            ctx.drawImage(
              gapPatch,
              0, srcTopFrac * gapPatch.height, gapPatch.width, (srcBotFrac - srcTopFrac) * gapPatch.height,
              g.patchL, gapTopY, pw, gh
            );
            ctx.restore();
          }
        }

        // 2A. 3D Brushed Stainless-Steel Thermos Body (seamless lower cylinder feather + black O-ring gasket + gleaming top thread)
        ctx.drawImage(bodySpr, g.bodyX, g.bodyTopY, g.bodyW, g.bodyH);

        // Soft cast shadow from the slightly lifted cap onto the exposed gasket/thread right beneath it
        if (easeA > 0.04) {
          const capBotY = capDrawY + g.capH;
          const shH = Math.max(5, liftY * 0.72);
          const shG = ctx.createLinearGradient(0, capBotY - 1, 0, capBotY + shH);
          shG.addColorStop(0, 'rgba(4, 10, 22, 0.72)');
          shG.addColorStop(1, 'rgba(4, 10, 22, 0)');
          ctx.fillStyle = shG;
          ctx.fillRect(g.bodyX + g.bodyW * 0.14, capBotY - 1, g.bodyW * 0.72, shH);
        }

        // 2B. Rich volumetric hot steam pouring out from under the slightly unscrewed cap!
        if (easeA > 0.14) {
          const steamVis = Math.min(1, (easeA - 0.14) / 0.44) * (th.open ? 1 : 0.65);
          const gapY = g.seamY - liftY * 0.45;
          ctx.save();
          // Volumetric seam cushion: dense billowing hot vapor emerging directly out of the narrow dark gap!
          for (let k = 0; k < 5; k++) {
            const u = (k / 4) - 0.5;
            const pulse = 0.84 + 0.16 * Math.sin(nowSec * 3.4 + k * 1.4);
            const cx = g.capX + u * g.capW * 0.92 + Math.sin(nowSec * 2.2 + k) * 3.5;
            const cy = gapY - 2 - (1 - Math.abs(u)) * 3;
            const r = (13 + (1 - Math.abs(u)) * 6) * pulse;
            ctx.globalAlpha = steamVis * (isNight ? 0.34 : 0.42);
            drawSprSafe(ctx, fxSprites.steamPuff, cx - r, cy - r, r * 2, r * 2);
          }

          // Graceful volumetric billowing plumes rising smoothly from left, right & behind the cap (halved in perf-lite!)
          const plumeSteps = perfState.lite ? 5 : 9;
          const streamCount = perfState.lite ? 2 : THERMOS_STEAM_STREAMS.length;
          for (let s = 0; s < streamCount; s++) {
            const sm = THERMOS_STEAM_STREAMS[s];
            const rise = g.capH * sm.riseMul;
            for (let k = 0; k < plumeSteps; k++) {
              const t = (k + ((nowSec * 0.52 + sm.ph) % 1)) / plumeSteps;
              const curl = Math.sin(t * Math.PI * 2.1 + nowSec * 1.7 + sm.ph) * (5 + t * 10);
              const px = g.capX + sm.side * g.capW * (0.36 + Math.sin(t * Math.PI * 0.85) * sm.spread) + curl;
              const py = gapY - t * rise;
              const rad = (10 + t * 23) * (0.76 + 0.24 * Math.sin(k * 1.7));
              const al = Math.sin(t * Math.PI) * steamVis * (sm.side === 0 ? 0.24 : (isNight ? 0.42 : 0.50));
              ctx.globalAlpha = al;
              drawSprSafe(ctx, fxSprites.steamPuff, px - rad, py - rad, rad * 2, rad * 2);
            }
          }

          // Soft curling translucent vapor ribbons hugging the cap sides (skipped in perf-lite -> saves 4 gradients + 8 Bezier strokes/frame!)
          if (!perfState.lite) {
            ctx.lineCap = 'round';
            const cRGB = isNight ? '216, 236, 255' : '255, 255, 255';
            for (let r = 0; r < THERMOS_STEAM_RIBBONS.length; r++) {
              const rb = THERMOS_STEAM_RIBBONS[r];
              const rise = g.capH * rb.riseMul;
              const x0 = g.capX + rb.side * g.capW * 0.32;
              const y0 = gapY + 1;
              const sway1 = Math.sin(nowSec * 1.7 + rb.ph) * 6;
              const sway2 = Math.cos(nowSec * 1.3 + rb.ph * 1.4) * 9;
              const x1 = g.capX + rb.side * g.capW * (0.50 + rb.reach * 0.46) + sway1;
              const y1 = gapY - rise * 0.34;
              const x2 = g.capX + rb.side * g.capW * (0.38 + rb.reach * 0.24) - sway1 * 0.6;
              const y2 = gapY - rise * 0.70;
              const x3 = g.capX + rb.side * g.capW * (0.52 + rb.reach * 0.16) + sway2;
              const y3 = gapY - rise;
              const grad = ctx.createLinearGradient(x0, y0, x3, y3);
              grad.addColorStop(0.00, `rgba(${cRGB}, 0)`);
              grad.addColorStop(0.16, `rgba(${cRGB}, ${(steamVis * (isNight ? 0.30 : 0.36)).toFixed(3)})`);
              grad.addColorStop(0.55, `rgba(${cRGB}, ${(steamVis * (isNight ? 0.20 : 0.24)).toFixed(3)})`);
              grad.addColorStop(1.00, `rgba(${cRGB}, 0)`);
              ctx.strokeStyle = grad;
              ctx.lineWidth = rb.w * 2.2;
              ctx.beginPath();
              ctx.moveTo(x0, y0);
              ctx.bezierCurveTo(x1, y1, x2, y2, x3, y3);
              ctx.stroke();
              ctx.lineWidth = rb.w * 0.9;
              ctx.stroke();
            }
          }
          ctx.restore();
        }

        // 2C. 3D Domed Brushed Stainless-Steel Screw Cap (single crisp twist turn + subtle lift!)
        ctx.drawImage(capSpr, capDrawL, capDrawY, g.capW, g.capH);

        // Single-turn rotating brushed-steel specular sheen sweep across the cap dome ONLY while twisting!
        if (twistActive > 0.03) {
          ctx.save();
          const domeR = g.capW * 0.30;
          ctx.beginPath();
          ctx.moveTo(capDrawL + 2, capDrawY + g.capH - 2);
          ctx.lineTo(capDrawL + 2, capDrawY + domeR);
          ctx.quadraticCurveTo(capDrawL + 2, capDrawY + 2, capDrawL + domeR, capDrawY + 2);
          ctx.lineTo(capDrawR - domeR, capDrawY + 2);
          ctx.quadraticCurveTo(capDrawR - 2, capDrawY + 2, capDrawR - 2, capDrawY + domeR);
          ctx.lineTo(capDrawR - 2, capDrawY + g.capH - 2);
          ctx.closePath();
          ctx.clip();
          // Sweeps once smoothly across the dome from left -> right during the single 360° twist!
          const sweepPos = 0.5 + Math.sin(th.twistPhase - Math.PI * 0.5) * 0.40;
          const hlX = capDrawL + g.capW * sweepPos;
          const hlG = ctx.createLinearGradient(hlX - g.capW * 0.20, 0, hlX + g.capW * 0.20, 0);
          hlG.addColorStop(0, 'rgba(255,255,255,0)');
          hlG.addColorStop(0.5, isNight ? 'rgba(205,234,255,0.34)' : 'rgba(255,255,255,0.40)');
          hlG.addColorStop(1, 'rgba(255,255,255,0)');
          ctx.globalAlpha = twistActive;
          ctx.fillStyle = hlG;
          ctx.fillRect(capDrawL, capDrawY, g.capW, g.capH);
          ctx.restore();
        }
        ctx.restore();
      }

      // 2D. Buoyant volumetric steam puffs rising & expanding in cold winter air (hoisted damping -> 0 per-puff Math.pow!)
      if (th.steams.length > 0) {
        const steamDamp = Math.pow(0.95, dt * 60);
        const puffMul = isNight ? 0.38 : 0.44;
        ctx.save();
        for (let i = th.steams.length - 1; i >= 0; i--) {
          const st = th.steams[i];
          st.age += dt;
          if (st.age >= st.maxAge) { th.steams.splice(i, 1); continue; }
          const p = st.age / st.maxAge;
          st.vx *= steamDamp;
          st.x += (st.vx + Math.sin(nowSec * 2.1 + st.phase + p * 3.4) * 10) * dt;
          st.y += st.vy * dt;
          const rad = st.r + st.grow * p;
          ctx.globalAlpha = Math.sin(p * Math.PI) * puffMul;
          drawSprSafe(ctx, fxSprites.steamPuff, st.x - rad, st.y - rad, rad * 2, rad * 2);
        }
        ctx.restore();
      }
    }

    // 3. SUMMER LEMONADE PITCHER FOAM (strictly clipped inside inner glass walls + micro-foam texture + glass sheen!)
    if (loc === 'summer') {
      const sp = sceneProps.summerPitcher;
      const g = getSummerPitcherGeom();
      if (sp.foamLevel > 0) {
        sp.foamLevel = Math.max(0, sp.foamLevel - dt * 0.085);
        setCanvasDataset('pitcherFoam', sp.foamLevel.toFixed(2));
      }
      if (sp.foamLevel > 0.015 || sp.foamBubbles.length > 0) {
        ctx.save();
        traceSummerPitcherClip();

        // 3A. Delicate rising carbonation micro-bubbles inside the lemonade
        for (let i = sp.foamBubbles.length - 1; i >= 0; i--) {
          const fb = sp.foamBubbles[i];
          fb.y += fb.vy * dt;
          fb.x += Math.sin(nowSec * 7.5 + fb.phase) * 4.5 * dt;
          if (fb.y <= fb.yTop) { sp.foamBubbles.splice(i, 1); continue; }
          const nearTop = Math.min(1, (fb.y - fb.yTop) / 5);
          ctx.globalAlpha = (isNight ? 0.44 : 0.68) * nearTop;
          ctx.fillStyle = isNight ? '#d6dabc' : '#fffce6';
          ctx.beginPath();
          ctx.arc(fb.x, fb.y, fb.r, 0, Math.PI * 2);
          ctx.fill();
        }

        // 3B. Fine realistic pale-lemon micro-foam meniscus strictly inside the pitcher neck!
        if (sp.foamLevel > 0.015) {
          const fL = g.leftX;
          const fR = g.rightX;
          const fW = fR - fL;
          const foamThick = 2.5 + sp.foamLevel * 7.2;
          const topY = g.meniscusY - foamThick * 0.72;
          const botY = g.meniscusY + foamThick * 0.40;
          const al = Math.min(0.92, 0.26 + sp.foamLevel * 0.70);

          // Soft liquid contact shadow right beneath foam line
          ctx.globalAlpha = al * (isNight ? 0.24 : 0.20);
          ctx.fillStyle = isNight ? '#3a3a22' : '#9c8a34';
          ctx.beginPath();
          ctx.ellipse(g.midX, botY + 1.2, fW * 0.50, 2.4, 0, 0, Math.PI * 2);
          ctx.fill();

          // Soft curved frothy meniscus base gradient (exposure-matched to Day vs Night!)
          const fGrad = ctx.createLinearGradient(0, topY - 1.5, 0, botY + 1.5);
          if (isNight) {
            fGrad.addColorStop(0.0, 'rgba(186, 192, 168, 0.76)');
            fGrad.addColorStop(0.55, 'rgba(154, 160, 134, 0.64)');
            fGrad.addColorStop(1.0, 'rgba(128, 134, 96, 0.14)');
          } else {
            fGrad.addColorStop(0.0, 'rgba(255, 254, 244, 0.88)');
            fGrad.addColorStop(0.55, 'rgba(254, 249, 218, 0.76)');
            fGrad.addColorStop(1.0, 'rgba(246, 232, 156, 0.16)');
          }
          ctx.globalAlpha = al;
          ctx.fillStyle = fGrad;
          ctx.beginPath();
          ctx.ellipse(g.midX, (topY + botY) * 0.5, fW * 0.52, Math.max(2.2, (botY - topY) * 0.62), 0, 0, Math.PI * 2);
          ctx.fill();

          // 44 tiny organic micro-foam bubbles clustered naturally along the curved meniscus & glass walls
          const activeBubbles = Math.max(12, Math.round(PITCHER_MICRO_FOAM.length * Math.min(1, 0.35 + sp.foamLevel * 0.75)));
          for (let k = 0; k < activeBubbles; k++) {
            const mb = PITCHER_MICRO_FOAM[k];
            const bx = fL + mb.u * fW;
            const curveSag = Math.sin(mb.u * Math.PI) * 1.8;
            const by = topY + mb.v * (botY - topY) + curveSag + Math.sin(nowSec * 3.0 + mb.phase) * 0.45;
            const br = mb.rad * (0.68 + 0.42 * sp.foamLevel);
            ctx.globalAlpha = al * (mb.bright ? (isNight ? 0.55 : 0.78) : (isNight ? 0.34 : 0.48));
            ctx.fillStyle = mb.bright ? (isNight ? '#c8ceba' : '#ffffff') : (isNight ? '#9ca286' : '#f8f0c8');
            ctx.beginPath();
            ctx.arc(bx, by, br, 0, Math.PI * 2);
            ctx.fill();
          }

          // Front curved glass specular reflection over the foam -> reads unmistakably INSIDE the glass!
          const glX1 = g.glX1;
          const glX2 = g.glX2;
          ctx.globalAlpha = isNight ? 0.10 : 0.22;
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(glX1, topY - 2); ctx.lineTo(glX1 - 0.8, botY + 3);
          ctx.moveTo(glX2, topY - 1); ctx.lineTo(glX2 + 0.6, botY + 3);
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    // 4. FACTORY GREEN LIQUID BIOREACTOR & LOWER BEAKER BUBBLES (strict per-vessel inner liquid clipping!)
    if (loc === 'factory') {
      const fl = sceneProps.factoryFlask;
      const g = getFactoryFlaskGeom();
      if (fl.fizz > 0.02) {
        fl.fizz = Math.max(0, fl.fizz - dt * 0.32);
        fl.spawnAcc += dt * (8 + fl.fizz * 18);
        while (fl.spawnAcc >= 1) {
          fl.spawnAcc -= 1;
          spawnFactoryBubble(Math.random() < 0.72 ? 'jar' : 'beaker', g);
        }
      }

      if (fl.bubbles.length > 0 || fl.ripples.length > 0) {
        // Step all bubbles & keep them strictly inside their own vessel horizontal bounds
        for (let i = fl.bubbles.length - 1; i >= 0; i--) {
          const b = fl.bubbles[i];
          b.y += b.vy * dt;
          b.x += Math.sin(nowSec * 6.0 + b.phase) * b.wobble * dt;
          if (b.x < b.xMin) b.x = b.xMin;
          if (b.x > b.xMax) b.x = b.xMax;
          if (b.y <= b.yTop) {
            if (fl.ripples.length < 14) {
              fl.ripples.push({ vessel: b.vessel, x: b.x, y: b.yTop, r: b.r * 0.9, life: 1.0 });
            }
            fl.bubbles.splice(i, 1);
          }
        }
        for (let i = fl.ripples.length - 1; i >= 0; i--) {
          const rp = fl.ripples[i];
          rp.life -= dt * 3.0;
          rp.r += dt * (rp.vessel === 'jar' ? 12 : 7);
          if (rp.life <= 0) fl.ripples.splice(i, 1);
        }

        // Draw each vessel inside its OWN strict glass-liquid clip rect -> ZERO bubbles ever exit the glass!
        const drawVessel = (vessel, vxL, vxR, vyT, vyB) => {
          const vw = Math.max(1, vxR - vxL);
          const vh = Math.max(1, vyB - vyT);
          ctx.save();
          ctx.beginPath();
          ctx.rect(vxL, vyT - 2, vw, vh + 2);
          ctx.clip();

          for (let i = 0; i < fl.bubbles.length; i++) {
            const b = fl.bubbles[i];
            if (b.vessel !== vessel) continue;
            // Smooth fade as bubble emerges at bottom and merges into surface meniscus at top
            const fadeTop = Math.min(1, Math.max(0, (b.y - vyT) / 5.0));
            const fadeBot = Math.min(1, Math.max(0, (vyB - b.y) / 4.0));
            const alpha = (0.34 + 0.54 * b.depth) * fadeTop * fadeBot;
            if (alpha <= 0.02) continue;
            const d = b.r * 2.25;
            ctx.globalAlpha = alpha;
            drawSprSafe(ctx, fxSprites.labBubble, b.x - d * 0.5, b.y - d * 0.5, d, d);
          }

          // Delicate glowing emerald meniscus surface pop ripples strictly along liquid top
          for (let i = 0; i < fl.ripples.length; i++) {
            const rp = fl.ripples[i];
            if (rp.vessel !== vessel) continue;
            ctx.globalAlpha = rp.life * 0.48;
            ctx.strokeStyle = 'rgba(196, 255, 212, 0.90)';
            ctx.lineWidth = 0.85;
            ctx.beginPath();
            ctx.ellipse(rp.x, rp.y, rp.r, rp.r * 0.30, 0, 0, Math.PI * 2);
            ctx.stroke();
          }
          ctx.restore();
        };

        drawVessel('jar', g.jarL, Math.min(g.jarR, stageW), g.jarT, g.jarB);
        drawVessel('beaker', g.beakerL, Math.min(g.beakerR, stageW), g.beakerT, g.beakerB);
        setCanvasDataset('flaskBubbles', fl.bubbles.length);
      } else {
        setCanvasDataset('flaskBubbles', '0');
      }
    }
  }

  function drawScenePropsFront(dt, nowSec) {
    const loc = state.currentLocation || 'classic';

    // Hair-thin flying wood splinters on Classic wall scratches
    if (loc === 'classic' && sceneProps.woodSplinters.length > 0) {
      ctx.save();
      for (let i = sceneProps.woodSplinters.length - 1; i >= 0; i--) {
        const sp = sceneProps.woodSplinters[i];
        sp.life -= dt * 2.1;
        if (sp.life <= 0) { sceneProps.woodSplinters.splice(i, 1); continue; }
        sp.vy += 300 * dt;
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
        sp.rot += sp.vrot * dt;
        ctx.save();
        ctx.globalAlpha = Math.min(0.85, sp.life * 1.2);
        ctx.translate(sp.x, sp.y);
        ctx.rotate(sp.rot);
        ctx.fillStyle = sp.col || '#c88e4e';
        const thk = sp.thick || 1.2;
        ctx.fillRect(-sp.len * 0.5, -thk * 0.5, sp.len, thk);
        ctx.restore();
      }
      ctx.restore();
    }

    // Little buzzing bees hovering near the Summer lemonade pitcher (dart away when pitcher is tapped!)
    if (loc === 'summer') {
      const sp = sceneProps.summerPitcher;
      const g = getSummerPitcherGeom();
      const homeX = Math.min(g.midX - 4, stageW - 22);
      const homeY = g.rimY - 7;
      let anyScared = false;

      const beeFleeDamp = Math.pow(0.975, dt * 60);
      const beeOrbitDamp = Math.pow(0.84, dt * 60);
      for (let i = 0; i < sp.bees.length; i++) {
        const b = sp.bees[i];
        if (!b.init) {
          b.x = homeX + Math.cos(b.phase) * b.orbitR;
          b.y = homeY + b.orbitY + Math.sin(b.phase) * 6;
          b.init = true;
        }
        if (b.fleeTimer > 0) {
          anyScared = true;
          b.fleeTimer = Math.max(0, b.fleeTimer - dt);
          b.x += b.vx * dt;
          b.y += (b.vy + Math.sin(nowSec * 22 + b.phase) * 42) * dt;
          b.vx *= beeFleeDamp;
          b.vy *= beeFleeDamp;
        } else {
          const tx = homeX + Math.cos(nowSec * (1.7 + i * 0.25) + b.phase) * b.orbitR;
          const ty = homeY + b.orbitY + Math.sin(nowSec * (3.1 + i * 0.3) + b.phase) * 6.5;
          b.vx += (tx - b.x) * Math.min(1, dt * 4.2);
          b.vy += (ty - b.y) * Math.min(1, dt * 4.2);
          b.vx *= beeOrbitDamp;
          b.vy *= beeOrbitDamp;
          b.x += b.vx * dt * 3.0;
          b.y += b.vy * dt * 3.0;
        }
        if (b.x < -28 || b.x > stageW + 28 || b.y < -28 || b.y > stageH + 28) continue;

        const facing = b.vx < -4 ? -1 : 1;
        const wingFlap = Math.sin(nowSec * (b.fleeTimer > 0 ? 64 : 42) + b.phase);
        ctx.save();
        ctx.translate(b.x, b.y);
        ctx.scale(facing, 1);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
        ctx.beginPath();
        ctx.ellipse(-1.0, -2.8 + wingFlap * 1.2, 2.7, 1.5, -0.45 + wingFlap * 0.35, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(1.0, -2.6 - wingFlap * 1.0, 2.2, 1.3, 0.35 - wingFlap * 0.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#f2be22';
        ctx.beginPath();
        ctx.ellipse(0, 0, 3.6, 2.3, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#1b1408';
        ctx.fillRect(-1.5, -2.1, 1.1, 4.2);
        ctx.fillRect(0.5, -2.1, 1.1, 4.2);
        ctx.beginPath();
        ctx.arc(2.9, -0.2, 1.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      setCanvasDataset('beesScared', anyScared);
    }

    // Subtle foreground Tyndall light rays & drifting upper mist when Factory gas fills the laboratory (3D depth!)
    if (loc === 'factory' && sceneEvent.factoryGas.density > 0.03) {
      const fg = sceneEvent.factoryGas;
      const isNight = effectiveColorMode === 'dark';
      drawFactoryGasLightRays(fg.density, nowSec, isNight, true);
      if (fg.puffs.length > 0 && !perfState.lite) {
        ctx.save();
        for (let i = 0; i < fg.puffs.length; i += 4) {
          const p = fg.puffs[i];
          if (p.y > chipCY - chipSize * 0.12) continue;
          const ageFrac = Math.min(1, p.age / p.maxAge);
          const fade = p.dispersing
            ? Math.pow(1 - (p.disperseAge / p.disperseDur), 1.6)
            : Math.sin(ageFrac * Math.PI);
          const rad = (p.r0 + p.grow * (0.45 + ageFrac * 0.55)) * 0.85;
          ctx.globalAlpha = fade * (isNight ? 0.14 : 0.16);
          drawSprSafe(ctx, fxSprites.gasCloud, p.x - rad, p.y - rad, rad * 2, rad * 2);
        }
        ctx.restore();
      }
    }
  }

  window.__HRUSTIM_PROPS__ = {
    getState: () => ({
      thermosOpen: sceneProps.thermos.open,
      thermosAnim: sceneProps.thermos.openAnim,
      steamCount: sceneProps.thermos.steams.length,
      woodScratches: sceneProps.woodScratches.length,
      pitcherFoam: sceneProps.summerPitcher.foamLevel,
      beesScared: sceneProps.summerPitcher.bees.some(b => b.fleeTimer > 0),
      flaskBubbles: sceneProps.factoryFlask.bubbles.length,
      factoryGasActive: sceneEvent.factoryGas.active,
      factoryGasLeaking: sceneEvent.factoryGas.leaking,
      factoryGasDispersing: sceneEvent.factoryGas.disperseMode,
      factoryGasPuffs: sceneEvent.factoryGas.puffs.length,
      factoryGasShutoffs: state.factoryValveShutoffs || 0
    }),
    getCoords: () => ({
      thermos: getWinterThermosGeom(),
      pitcher: getSummerPitcherGeom(),
      flask: getFactoryFlaskGeom(),
      valve: getFactoryValveGeom()
    }),
    getFactoryGasInfo: () => ({
      active: sceneEvent.factoryGas.active,
      leaking: sceneEvent.factoryGas.leaking,
      disperseMode: sceneEvent.factoryGas.disperseMode,
      density: Number(sceneEvent.factoryGas.density.toFixed(3)),
      puffCount: sceneEvent.factoryGas.puffs.length,
      flaskCollisions: sceneEvent.factoryGas.puffs.filter(p => p.collidedFlask).length,
      wallCollisions: sceneEvent.factoryGas.puffs.filter(p => p.collidedWall).length,
      shutoffs: state.factoryValveShutoffs || 0,
      nextIntervalSec: getFactoryGasIntervalSec(),
      cooldownSec: Math.round(sceneEvent.factoryGas.cooldownSec),
      valveOpenAmt: Number(sceneEvent.factoryGas.valveOpenAmt.toFixed(3))
    }),
    triggerFactoryGas: (seed = true) => triggerTimedSceneEvent('factory', EVENT_DURATION_SEC, seed),
    getCanyonInfo: () => (typeof Canyon3D !== 'undefined' ? Canyon3D.getDebugInfo() : null),
    canyon: () => (typeof Canyon3D !== 'undefined' ? Canyon3D : null),
    getRaccoonInfo: () => ({
      equippedSkin: state.equippedRaccoonSkin || 'default',
      unlockedSkins: (state.unlockedRaccoonSkins || ['default']).slice(),
      hitReward: getRaccoonHitReward(),
      damageMultiplier: getRaccoonDamageMultiplier(),
      diamondPerHit: getRaccoonDiamondPerHit()
    }),
    tryTapAt: (x, y) => tryTapSceneProp(x, y)
  };

