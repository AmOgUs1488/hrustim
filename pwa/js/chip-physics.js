/* ХРУСТИМ! Module 5: Sauce Fluid PDE, Fracture Physics, Input, Perf HUD & Main Render Loop */
'use strict';

  // ==================== PHYSICS PARTICLE POOLS ====================
  const brokenChunks = [];      // Real snapped-off bite pieces flying off on taps!
  const shatterShards = [];     // Final core explosion shards on 0% HP
  const crumbs = [];            // Crunchy potato crumbs (heavier damp clumps when soggy!)
  const spices = [];            // Flying spice grains, paprika crystals, herbs & cheese-powder flakes scaled by chip tier!
  const dustPuffs = [];         // Billowing seasoned flavor/cheese dust clouds on higher-tier chip taps!
  const splashes = [];          // Airborne glossy sauce & acid droplets
  const sauceDrips = [];        // Gravity teardrops detaching after pendant neck pinch-off
  const pendantDrops = [];      // Hanging viscous drops stretching smoothly from lower curved chip rim!
  const sauceFlecks = [];       // Floating sesame seeds, dill herbs & spices advected along real thin-film velocity!
  const spiceBubbles = [];      // Poppable spice bubbles swelling on sauce -> guaranteed CRIT + combo multiplier boost!
  const burntSmokes = [];       // Wispy charcoal smoke rising off rare burnt chips!
  const goldenGlints = [];      // Shimmering 24K sparkles orbiting rare golden spiced chips!
  const tablePuddles = [];      // Wet glossy puddles left on wooden tabletop!
  const surfaceToxBlobs = [];   // Corrosive neon-green acid bubbles sliding on chip 3D slope!
  const toxClouds = [];         // Buoyant toxic vapor clouds pushed by tap shockwaves!
  const toxArcs = [];           // Radioactive plasma arcs during high toxicity / Overdrive
  const ripples = [];           // Translucent expanding shockwave rings from tap & blast points
  const explosionFlashes = [];  // Compact core explosion glow pulse on full chip shatter
  const floatTexts = [];        // Floating coin/shatter numbers
  const ambientMotes = [];      // Warm bokeh dust / rising embers

  let sauceFeedTimer = 0;
  let toxSpawnTimer = 0;
  let spiceBubbleTimer = 3.2;

  // Soft gravitational wing droop offset in local normalized chipSize units when chip becomes soggy!
  function getDroopOffsetY(lx, nowSec) {
    if (chipState.sogginess <= 0.22) return 0;
    const droopAmt = (chipState.sogginess - 0.22) / 0.78;
    const u = Math.max(-1, Math.min(1, lx * 2.0));
    const sag = droopAmt * droopAmt * (u * u) * 0.088;
    const wave = droopAmt * phys.soggyWave * Math.sin(u * 2.5 + nowSec * 13) * 0.022;
    return sag + wave;
  }

  // Deposit smooth viscous sauce onto upper chip crown (Gaussian kernel)
  function depositSauceAt(lx, ly, amount, radiusCells, maxCap) {
    const cx = (lx + 0.5) * SIM_N;
    const cy = (ly + 0.5) * SIM_N;
    const r = Math.max(2, Math.ceil(radiusCells));
    const x0 = Math.max(1, Math.floor(cx - r));
    const x1 = Math.min(SIM_N - 2, Math.ceil(cx + r));
    const y0 = Math.max(1, Math.floor(cy - r));
    const y1 = Math.min(SIM_N - 2, Math.ceil(cy + r));
    const inv2s2 = 1 / (2 * (radiusCells * 0.54) * (radiusCells * 0.54));

    for (let y = y0; y <= y1; y++) {
      const dy = y - cy;
      const row = y * SIM_N;
      for (let x = x0; x <= x1; x++) {
        const idx = row + x;
        if (!simMask[idx]) continue;
        const dx = x - cx;
        const w = Math.exp(-(dx * dx + dy * dy) * inv2s2);
        if (w < 0.03) continue;
        const cur = sauceH[idx];
        const room = Math.max(0, 1 - cur / maxCap);
        sauceH[idx] = cur + amount * w * room;
      }
    }
  }

  // Seed smooth initial sauce coat at upper landing crown + floating flecks!
  function seedSurfaceFluids(fresh = false) {
    const flavor = getActiveFlavorObj();
    if (flavor && liveGridReady) {
      const cap = flavor.maxThickness * 1.38;
      const rad = (fresh ? 4.2 : 6.4) * (0.75 + flavor.streamW * 0.28);
      depositSauceAt(pourTargetLX, pourTargetLY, fresh ? 0.36 : 0.72, rad, cap);
      // Pre-step a gentle organic wrap down the chip when loading an already-active sauce (never flat!)
      const preSteps = fresh ? 4 : 18;
      for (let s = 0; s < preSteps; s++) {
        stepThinFilmSauce(0.032, s * 0.032, flavor, chipCX, chipCY, 1, true);
      }
      // Seed a few spices/herbs near landing zone
      const targetFlecks = fresh ? 6 : 14;
      while (sauceFlecks.length < targetFlecks) {
        const ang = Math.random() * Math.PI * 2;
        const d = Math.random() * 0.14;
        const fx = pourTargetLX + Math.cos(ang) * d;
        const fy = pourTargetLY + Math.sin(ang) * d;
        if (!isOnLiveChip(fx, fy)) break;
        sauceFlecks.push({ lx: fx, ly: fy, rot: Math.random() * Math.PI, age: 0 });
      }
    }
    const toxLvl = isOverdriveActive() ? 1 : Math.max(getActiveToxinObj() ? 0.45 : 0, state.toxicity / 100);
    if (toxLvl > 0.15) {
      const target = Math.floor(4 + toxLvl * 8);
      let attempts = 0;
      while (surfaceToxBlobs.length < target && attempts < 80) {
        attempts++;
        const ang = Math.random() * Math.PI * 2;
        const dist = 0.04 + Math.random() * 0.26;
        const lx = liveCenterX + Math.cos(ang) * dist;
        const ly = liveCenterY + Math.sin(ang) * dist;
        if (!isOnLiveChip(lx, ly)) continue;
        surfaceToxBlobs.push({
          lx, ly, vx: 0, vy: 0,
          r: 0.018 + Math.random() * 0.025,
          bubblePhase: Math.random() * Math.PI * 2,
          life: 0.7 + Math.random() * 0.8
        });
      }
    }
  }

  const stageRectCache = { left: 0, top: 0, width: 0, height: 0, valid: false };
  function getStageClientRect() {
    if (!stageRectCache.valid) {
      const r = canvas.getBoundingClientRect();
      stageRectCache.left = r.left;
      stageRectCache.top = r.top;
      stageRectCache.width = r.width;
      stageRectCache.height = r.height;
      stageRectCache.valid = r.width > 0 && r.height > 0;
    }
    return stageRectCache;
  }

  function resizeCanvas() {
    const rect = stageWrap.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    // Graphics Mode DPR: strict 1.0x in Performance mode (up to 4x less GPU fill-rate!), unrestricted up to 2.0x in Quality mode!
    const maxDpr = perfState.lite ? 1.0 : (state.graphicsMode === 'quality' ? 2.0 : (isTouchMobile ? 1.25 : 2.0));
    const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
    stageW = rect.width;
    stageH = rect.height;
    stageRectCache.left = rect.left;
    stageRectCache.top = rect.top;
    stageRectCache.width = rect.width;
    stageRectCache.height = rect.height;
    stageRectCache.valid = true;
    canvas.width = Math.round(stageW * dpr);
    canvas.height = Math.round(stageH * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    deviceMetrics.canvasW = canvas.width;
    deviceMetrics.canvasH = canvas.height;
    deviceMetrics.canvasDpr = Number(dpr.toFixed(2));

    chipCX = stageW * 0.5;
    chipCY = 62 + (stageH - 62) * 0.49;
    chipSize = Math.min(stageW * 0.67, (stageH - 62) * 0.80, 266);
    if (typeof HdrFxLayer !== 'undefined' && HdrFxLayer.syncSize) HdrFxLayer.syncSize(stageW, stageH);
    if (typeof Canyon3D !== 'undefined' && Canyon3D.resize) Canyon3D.resize();
    rebuildVolumetricCache();
    resizeSkyCanvas();
    if (typeof invalidatePropGeomCache === 'function') invalidatePropGeomCache();
  }

  window.addEventListener('resize', () => syncDeviceViewport(false));

  // Final shatter of the remaining cracked chip core when HP reaches 0!
  function triggerChipShatter(impactX, impactY) {
    if (chipBufDirty) rebuildChipBuffer(performance.now() * 0.001);

    const chipObj = CHIPS[state.currentChip] || CHIPS[0];
    const flavor = getActiveFlavorObj();
    const overdrive = isOverdriveActive();
    const toxLvl = overdrive ? 1 : Math.max(getActiveToxinObj() ? 0.5 : 0, state.toxicity / 100);
    const floorY = stageH - 14;

    chipState.shattering = true;
    chipState.respawnAt = Date.now() + 340;
    const rGen = (chipState.respawnGen = (chipState.respawnGen || 0) + 1);
    setTimeout(() => {
      if (chipState.shattering && chipState.respawnGen === rGen) {
        resetChipIntegrity(true);
        Sound.playRespawn();
      }
    }, 350);
    state.chipsBroken = (state.chipsBroken || 0) + 1;

    const shatterBonus = getClickValue(true) * 5;
    let bonusDia = false;
    if (Math.random() < (0.062 + getLvl('d_luck') * 0.025)) {
      state.diamonds += 1;
      bonusDia = true;
    }
    state.coins += shatterBonus;
    state.totalCoinsEarned += shatterBonus;
    displayedCoins = state.coins;
    syncHudAndStatuses();

    // Mini-explosion: carve compact, jagged physical chip pieces from randomized regions of the remaining chip!
    const shardCount = shardPool.length;
    const srcShatterBuf = (flavor && sauceMassTotal > 0.08) ? compositeChipBuf : chipBuf;
    const blastX = (typeof impactX === 'number' && !Number.isNaN(impactX)) ? impactX : (chipCX + phys.offX);
    const blastY = (typeof impactY === 'number' && !Number.isNaN(impactY)) ? impactY : (chipCY + phys.offY);
    shatterShards.length = 0;

    for (let i = 0; i < shardCount; i++) {
      const aDir = (i / shardCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.34;
      const distNorm = (i < 2) ? (0.04 + Math.random() * 0.08) : (0.14 + Math.random() * 0.16);
      const pieceCX = Math.max(-0.24, Math.min(0.24, liveCenterX + Math.cos(aDir) * distNorm));
      const pieceCY = Math.max(-0.24, Math.min(0.24, liveCenterY + Math.sin(aDir) * distNorm));
      const pieceR = 0.095 + Math.random() * 0.055;
      const verts = 5 + (i % 3);

      const slot = shardPool[i];
      const sc = slot.ctx;
      const halfSz = SHARD_CANVAS_SZ * 0.5;
      sc.clearRect(0, 0, SHARD_CANVAS_SZ, SHARD_CANVAS_SZ);
      sc.save();
      sc.beginPath();
      for (let v = 0; v < verts; v++) {
        const va = (v / verts) * Math.PI * 2 + (Math.random() - 0.5) * 0.42;
        const vr = pieceR * (0.62 + Math.random() * 0.54) * BUF_S;
        const vx = halfSz + Math.cos(va) * vr;
        const vy = halfSz + Math.sin(va) * vr;
        if (v === 0) sc.moveTo(vx, vy);
        else sc.lineTo(vx, vy);
      }
      sc.closePath();
      sc.clip();
      // Sample the real textured chip surface centered on (pieceCX, pieceCY)
      sc.drawImage(
        srcShatterBuf,
        halfSz - (pieceCX + 0.5) * BUF_S,
        halfSz - (pieceCY + 0.5) * BUF_S,
        BUF_S,
        BUF_S
      );
      // Crisp bright snapped-crust rim masked STRICTLY onto opaque chip pixels (ZERO floating wireframe in empty air!)
      sc.globalCompositeOperation = 'source-atop';
      sc.strokeStyle = 'rgba(255, 246, 206, 0.78)';
      sc.lineWidth = 2.4;
      sc.stroke();
      sc.restore();

      const wx = chipCX + phys.offX + pieceCX * chipSize;
      const wy = chipCY + phys.offY + pieceCY * chipSize;
      const outAng = Math.atan2(wy - blastY, wx - blastX) + (Math.random() - 0.5) * 0.42;
      const spd = 210 + Math.random() * 255;
      shatterShards.push({
        img: slot.c,
        x: wx,
        y: wy,
        vx: Math.cos(outAng) * spd,
        vy: Math.sin(outAng) * spd - (115 + Math.random() * 105),
        rot: phys.rot + (Math.random() - 0.5) * 0.8,
        vrot: (Math.random() < 0.5 ? -1 : 1) * (6.5 + Math.random() * 9.5),
        size: chipSize * (SHARD_CANVAS_SZ / BUF_S) * (0.76 + Math.random() * 0.24),
        floorY: floorY - Math.random() * 20,
        bounced: false,
        life: 1.05 + Math.random() * 0.22
      });
    }

    // Mini-explosion core flash + smaller physical flying crispy chunks + 360° omnidirectional crumbs!
    explosionFlashes.push({
      x: blastX,
      y: blastY,
      r: chipSize * 0.16,
      maxR: chipSize * 0.78,
      life: 1.0,
      isToxic: overdrive
    });

    const miniPieces = isTouchMobile ? 10 : 14;
    for (let i = 0; i < miniPieces; i++) {
      const ang = (i / miniPieces) * Math.PI * 2 + (Math.random() - 0.5) * 0.38;
      const spd = 175 + Math.random() * 270;
      crumbs.push({
        x: blastX + Math.cos(ang) * (8 + Math.random() * chipSize * 0.18),
        y: blastY + Math.sin(ang) * (8 + Math.random() * chipSize * 0.18),
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - (95 + Math.random() * 90),
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 20,
        sz: 6.0 + Math.random() * 4.8,
        shape: i % 3,
        isPiece: true,
        color: chipObj.crumbColors[i % chipObj.crumbColors.length],
        bounced: false,
        life: 1.15 + Math.random() * 0.2,
        floorY: floorY - Math.random() * 24
      });
    }

    const blastCrumbs = isTouchMobile ? 18 : 26;
    for (let i = 0; i < blastCrumbs; i++) {
      const ang = (i / blastCrumbs) * Math.PI * 2 + (Math.random() - 0.5) * 0.45;
      const spd = 140 + Math.random() * 310;
      crumbs.push({
        x: blastX + (Math.random() - 0.5) * chipSize * 0.24,
        y: blastY + (Math.random() - 0.5) * chipSize * 0.24,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - (70 + Math.random() * 95),
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 18,
        sz: 2.8 + Math.random() * 4.4,
        shape: (i + 1) % 3,
        isPiece: false,
        color: chipObj.crumbColors[i % chipObj.crumbColors.length],
        bounced: false,
        life: 1.05 + Math.random() * 0.25,
        floorY: floorY - Math.random() * 24
      });
    }

    // Mini-explosion billowing flavor dust cloud
    for (let i = 0; i < (isTouchMobile ? 3 : 5); i++) {
      const ang = (i / 5) * Math.PI * 2 + Math.random() * 0.4;
      const spd = 45 + Math.random() * 75;
      dustPuffs.push({
        x: blastX + Math.cos(ang) * 14,
        y: blastY + Math.sin(ang) * 14,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 20,
        r: 22 + Math.random() * 14,
        grow: 48 + Math.random() * 20,
        color: chipObj.dustColor || 'rgba(255, 210, 108, 0.34)',
        life: 0.78 + Math.random() * 0.22
      });
    }

    if (flavor) {
      const burstCount = Math.round(16 + 10 * flavor.splashScale);
      for (let i = 0; i < burstCount; i++) {
        const ang = (i / burstCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.45;
        const dist = Math.random() * chipSize * 0.30;
        const bx = chipCX + Math.cos(ang) * dist;
        const by = chipCY + Math.sin(ang) * dist * 0.8;
        const spd = (95 + Math.random() * 195) * (0.55 + flavor.splashScale * 0.55);
        splashes.push({
          x: bx, y: by,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 85,
          r: (3.2 + Math.random() * 4.4) * (0.85 + flavor.viscosity * 0.45),
          color: flavor.colorMain,
          spec: flavor.colorSpec,
          isToxic: false,
          life: 1.15
        });
      }
      sauceH.fill(0);
      soakMap.fill(0);
      sauceMassTotal = 0;
      pendantDrops.length = 0;
      sauceFlecks.length = 0;
    }

    if (toxLvl > 0.1) {
      for (let i = 0; i < 14; i++) {
        const ang = (i / 14) * Math.PI * 2 + Math.random() * 0.3;
        const spd = 90 + Math.random() * 170;
        splashes.push({
          x: chipCX, y: chipCY,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 70,
          r: 3.5 + Math.random() * 4.5,
          color: '#4eff64',
          spec: '#dcffde',
          isToxic: true,
          life: 1.1
        });
        toxClouds.push({
          x: chipCX + Math.cos(ang) * 24,
          y: chipCY + Math.sin(ang) * 24,
          vx: Math.cos(ang) * (65 + Math.random() * 65),
          vy: Math.sin(ang) * (50 + Math.random() * 40) - 35,
          r: 18 + Math.random() * 20,
          life: 1.0,
          isOverdrive: overdrive
        });
      }
      surfaceToxBlobs.length = 0;
    }

    ripples.push({
      x: blastX, y: blastY, r: 14, maxR: chipSize * 0.86, life: 1.0, decay: 2.15,
      isCrit: true, isToxic: overdrive, isWave: true, rays: 8, rot: Math.random() * Math.PI
    });
    ripples.push({
      x: blastX, y: blastY, r: 8, maxR: chipSize * 0.56, life: 1.0, decay: 2.9,
      isCrit: true, isToxic: overdrive, isWave: true, rays: 0, rot: 0
    });

    floatTexts.push({
      x: chipCX, y: chipCY - 34, vy: -76,
      text: '💥 РАЗБИТ! +' + formatNumber(shatterBonus),
      isCrit: true, isDiamond: false, life: 1.35
    });

    if (bonusDia) {
      floatTexts.push({
        x: chipCX + 20, y: chipCY - 68, vy: -88,
        text: '+1 💎', isCrit: false, isDiamond: true, life: 1.4
      });
    }

    triggerStageShake(6.8);
    Haptics.trigger('shatter');
    HdrFxLayer.spawnShatter(blastX, blastY, overdrive);
    Sound.playShatter(chipState.sogginess);
    syncIntegrityHud();
    saveState();
  }

  function spawnTapFX(x, y, amount, isCrit, gotDiamond) {
    const tier = state.currentChip || 0;
    const chip = CHIPS[tier] || CHIPS[0];
    const flavor = getActiveFlavorObj();
    const overdrive = isOverdriveActive();
    const toxLvl = overdrive ? 1 : Math.max(getActiveToxinObj() ? 0.45 : 0, state.toxicity / 100);
    const sog = chipState.sogginess;

    // True WebGPU EDR HDR tap flash & directional spark burst (linear peaks 2.0–3.5 tap / 3.0–5.0 CRIT!)
    HdrFxLayer.spawnTap(x, y, isCrit, overdrive);

    // Translucent expanding shockwave rings radiating directly from tap point (x, y)!
    const baseMaxR = (isCrit ? 88 : 66) + tier * 11;
    const maxRipples = perfState.lite ? 6 : (isTouchMobile ? 12 : 20);
    if (ripples.length < maxRipples) {
      ripples.push({
        x, y, r: 6, maxR: baseMaxR, life: 1.0, decay: 2.35,
        isCrit, isToxic: overdrive, isWave: true, rays: (isCrit && !perfState.lite ? 6 : 0), rot: Math.random() * Math.PI
      });
      if (!perfState.lite) {
        ripples.push({
          x, y, r: 3, maxR: baseMaxR * 0.64, life: 0.96, decay: 3.15,
          isCrit: isCrit || tier >= 2, isToxic: overdrive, isWave: true, rays: 0, rot: 0
        });
      }
    }

    // 360° omnidirectional flying crunchy potato crumbs on EVERY tap & deformation (adaptive weak-HW ceiling!)
    const maxCrumbPool = perfState.lite ? 24 : (isTouchMobile ? 42 : 76);
    const baseCrumbs = perfState.lite ? ((isCrit ? 6 : 4) + tier) : ((isCrit ? 12 : 7) + tier * (isTouchMobile ? 2 : 3));
    const crumbCount = Math.max(3, Math.round(baseCrumbs * (1 - sog * 0.48)));
    if (crumbs.length < maxCrumbPool) {
      const toAdd = Math.min(crumbCount, maxCrumbPool - crumbs.length);
      for (let i = 0; i < toAdd; i++) {
        const ang = (i / toAdd) * Math.PI * 2 + (Math.random() - 0.5) * 0.62;
        const spd = ((isCrit ? 155 : 105) + tier * 18 + Math.random() * 160) * (1 - sog * 0.52);
        crumbs.push({
          x: x + Math.cos(ang) * (4 + Math.random() * 12),
          y: y + Math.sin(ang) * (4 + Math.random() * 10),
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 36 * (1 - sog * 0.55),
          rot: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 15 * (1 - sog * 0.45),
          sz: (2.8 + tier * 0.35 + Math.random() * 4.2) * (1 - sog * 0.14),
          shape: i % 3,
          isPiece: isCrit && i < 2,
          color: chip.crumbColors[i % chip.crumbColors.length],
          bounced: false,
          life: 0.95 + Math.random() * 0.2,
          floorY: stageH - 12 - Math.random() * 22
        });
      }
    }

    // TIER-SCALED FLYING SPICES & SEASONING CLOUDS (pool-capped for weak HW & 120Hz mobile!)
    const maxSpicePool = perfState.lite ? 24 : (isTouchMobile ? 46 : 95);
    const spiceColors = chip.spiceColors || ['#fff4c4', '#ff6a18'];
    const rawSpices = perfState.lite
      ? ((isCrit ? 5 : 3) + tier * 2)
      : ((isCrit ? 10 : 6) + tier * (isTouchMobile ? (isCrit ? 6 : 4) : (isCrit ? 11 : 7)));
    const spiceCount = Math.round(rawSpices * (1 - sog * 0.35));
    if (spices.length < maxSpicePool) {
      const spToAdd = Math.min(spiceCount, maxSpicePool - spices.length);
      for (let i = 0; i < spToAdd; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 90 + tier * 34 + Math.random() * (155 + tier * 40);
        const isSparkle = tier >= 2 && (i % 4 === 0);
        spices.push({
          x: x + (Math.random() - 0.5) * (20 + tier * 7),
          y: y + (Math.random() - 0.5) * (18 + tier * 6),
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - (38 + tier * 16),
          rot: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 16,
          rw: (isSparkle ? 4.6 : 2.3) + Math.random() * (2.2 + tier * 0.45),
          rh: (isSparkle ? 4.6 : 1.35) + Math.random() * 1.4,
          color: spiceColors[i % spiceColors.length],
          isSparkle,
          life: 0.88 + Math.random() * 0.42
        });
      }
    }

    // Billowing seasoned flavor/cheese dust puffs (strictly pool-capped -> zero overdraw spike on weak GPUs!)
    const maxDustPool = perfState.lite ? 12 : (isTouchMobile ? 20 : 32);
    if (tier >= 1 && sog < 0.7 && dustPuffs.length < maxDustPool) {
      const wantPuffs = perfState.lite ? (tier >= 3 ? 3 : 1) : (tier === 1 ? 2 : (tier === 2 ? 4 : 7));
      const puffCount = Math.min(wantPuffs, maxDustPool - dustPuffs.length);
      for (let i = 0; i < puffCount; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 24 + Math.random() * (42 + tier * 16);
        dustPuffs.push({
          x: x + (Math.random() - 0.5) * 26,
          y: y + (Math.random() - 0.5) * 22,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 22,
          r: 12 + tier * 5 + Math.random() * 12,
          grow: 24 + tier * 10,
          color: chip.dustColor || 'rgba(255, 200, 92, 0.28)',
          life: 0.72 + Math.random() * 0.30
        });
      }
    }

    // Physically displace thin-film sauce radially outward from tap impact (viscosity-dependent crater & splash!)
    const tapLX = (x - chipCX) / chipSize;
    const tapLY = (y - chipCY) / chipSize;
    if (flavor) {
      const gxC = Math.round((tapLX + 0.5) * SIM_N);
      const gyC = Math.round((tapLY + 0.5) * SIM_N);
      const impR = isCrit ? 11 : 8;
      const pushStr = (isCrit ? 0.42 : 0.26) * (1.28 - flavor.viscosity * 0.72);
      for (let dy = -impR; dy <= impR; dy++) {
        const yy = gyC + dy;
        if (yy < 1 || yy >= SIM_N - 1) continue;
        for (let dx = -impR; dx <= impR; dx++) {
          const xx = gxC + dx;
          if (xx < 1 || xx >= SIM_N - 1) continue;
          const d = Math.hypot(dx, dy);
          if (d < 0.5 || d > impR) continue;
          const idx = yy * SIM_N + xx;
          if (!simMask[idx] || sauceH[idx] < 0.04) continue;
          const nx = Math.round(xx + (dx / d) * 2.0);
          const ny = Math.round(yy + (dy / d) * 2.0);
          if (nx > 0 && nx < SIM_N - 1 && ny > 0 && ny < SIM_N - 1) {
            const nIdx = ny * SIM_N + nx;
            if (simMask[nIdx]) {
              const moved = sauceH[idx] * pushStr * (1 - d / impR);
              sauceH[idx] -= moved;
              sauceH[nIdx] += moved;
            }
          }
        }
      }
      // Shake loose ripe hanging pendant drops on tap!
      for (let i = pendantDrops.length - 1; i >= 0; i--) {
        const pd = pendantDrops[i];
        pd.swayVel += (Math.random() - 0.5) * (isCrit ? 12 : 6);
        if (pd.neckLen > pd.maxNeck * 0.58 && Math.random() < (isCrit ? 0.85 : 0.42) * flavor.splashScale) {
          releasePendantDrop(pd, chipCX + phys.offX, chipCY + phys.offY, phys.scale, performance.now() * 0.001);
          pendantDrops.splice(i, 1);
        }
      }
      // Viscosity-scaled airborne sauce droplets (runny Chili splashes lively; thick Wasabi/Cheese barely flicks!)
      const dropCount = Math.max(2, Math.round((isCrit ? 10 : 6) * flavor.splashScale * (1 + sog * 0.35)));
      for (let i = 0; i < dropCount; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = (65 + Math.random() * 145) * (0.45 + flavor.splashScale * 0.65);
        splashes.push({
          x, y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - (45 + 30 * flavor.splashScale),
          r: (2.4 + Math.random() * 3.6) * (0.78 + flavor.viscosity * 0.55),
          color: flavor.colorMain,
          spec: flavor.colorSpec,
          isToxic: false,
          life: 1
        });
      }
    }

    if (toxLvl > 0.1) {
      for (const cl of toxClouds) {
        const ddx = cl.x - x;
        const ddy = cl.y - y;
        const dist = Math.hypot(ddx, ddy) + 18;
        if (dist < 180) {
          const blast = (isCrit ? 220 : 140) * (1 - dist / 180);
          cl.vx += (ddx / dist) * blast;
          cl.vy += (ddy / dist) * blast - 25;
        }
      }
      for (const tb of surfaceToxBlobs) {
        const ddx = tb.lx - tapLX;
        const ddy = tb.ly - tapLY;
        const dist = Math.hypot(ddx, ddy) + 0.05;
        tb.vx += (ddx / dist) * 0.30;
        tb.vy += (ddy / dist) * 0.30;
      }
      const toxDrops = isCrit ? 8 : 4;
      for (let i = 0; i < toxDrops; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 75 + Math.random() * 135;
        splashes.push({
          x, y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 60,
          r: 2.4 + Math.random() * 3.4,
          color: '#5aff6e',
          spec: '#e4ffe6',
          isToxic: true,
          life: 0.95
        });
      }
      if (overdrive || toxLvl >= 0.55) {
        toxArcs.push({
          sx: tapLX, sy: tapLY,
          ex: liveCenterX + (Math.random() - 0.5) * 0.5,
          ey: liveCenterY + (Math.random() - 0.5) * 0.5,
          life: 1
        });
      }
    }

    floatTexts.push({
      x: x + (Math.random() - 0.5) * 28,
      y: y - 16,
      vy: isCrit ? -94 : -68,
      text: (isCrit ? 'КРИТ! +' : '+') + formatNumber(amount),
      isCrit, isDiamond: false, life: 1
    });

    if (gotDiamond) {
      floatTexts.push({
        x: x + (Math.random() - 0.5) * 40,
        y: y - 46,
        vy: -82,
        text: '+1 💎', isCrit: false, isDiamond: true, life: 1.2
      });
    }

    if (crumbs.length > 110) crumbs.splice(0, crumbs.length - 110);
    if (spices.length > 160) spices.splice(0, spices.length - 160);
    if (dustPuffs.length > 36) dustPuffs.splice(0, dustPuffs.length - 36);
    if (splashes.length > 90) splashes.splice(0, splashes.length - 90);
    if (brokenChunks.length > 18) brokenChunks.splice(0, brokenChunks.length - 18);
    if (floatTexts.length > 28) floatTexts.splice(0, floatTexts.length - 28);
    if (ripples.length > 18) ripples.splice(0, ripples.length - 18);
  }

  /* ---- Spice Bubble Spawner (Appears periodically on sauced chips!) ---- */
  function spawnSpiceBubble(forceCenter = false) {
    const flavor = getActiveFlavorObj();
    if (!flavor || chipState.shattering || chipState.dissolving || chipState.flicking || !liveGridReady) return false;
    if (spiceBubbles.length >= 2) return false;

    let bestLX = liveCenterX;
    let bestLY = liveCenterY + 0.06;
    let found = false;
    for (let attempt = 0; attempt < 90; attempt++) {
      const gx = 10 + Math.floor(Math.random() * (SIM_N - 20));
      const gy = 14 + Math.floor(Math.random() * (SIM_N - 28));
      const idx = gy * SIM_N + gx;
      if (!simMask[idx] || simRimPx[idx] < 5) continue;
      if (!forceCenter && sauceH[idx] < 0.14) continue;
      const lx = (gx + 0.5) / SIM_N - 0.5;
      const ly = (gy + 0.5) / SIM_N - 0.5;
      // Avoid sitting directly on top of the vertical pour stream impact point
      if (Math.hypot(lx - pourTargetLX, ly - pourTargetLY) < 0.10) continue;
      if (spiceBubbles.some(b => Math.hypot(b.lx - lx, b.ly - ly) < 0.16)) continue;
      bestLX = lx;
      bestLY = ly;
      found = true;
      break;
    }
    if (!found && !forceCenter) return false;

    spiceBubbles.push({
      lx: bestLX,
      ly: bestLY,
      r: 13 + Math.random() * 3.5,
      grow: forceCenter ? 1 : 0.05,
      age: 0,
      maxAge: 6.2,
      phase: Math.random() * Math.PI * 2,
      color: flavor.colorMain,
      dark: flavor.colorDark,
      spec: flavor.colorSpec,
      fleck: flavor.fleckColor
    });
    return true;
  }

  function getSpiceBubbleScreenPos(b, chipDrawX, chipDrawY, curScale, nowSec) {
    const droopY = getDroopOffsetY(b.lx, nowSec);
    const cosR = Math.cos(phys.rot), sinR = Math.sin(phys.rot);
    const rx = b.lx * chipSize * curScale;
    const ry = (b.ly + droopY) * chipSize * curScale;
    return {
      x: chipDrawX + rx * cosR - ry * sinR,
      y: chipDrawY + rx * sinR + ry * cosR
    };
  }

  /* ---- Acid Corrosion Dissolution Sequence (Triggers when Acid Timer hits 0!) ---- */
  function triggerAcidDissolve() {
    if (chipState.shattering || chipState.dissolving || chipState.flicking) return;
    chipState.dissolving = true;
    chipState.dissolveStartAt = Date.now();
    chipState.dissolveDuration = 900;
    chipState.respawnAt = Date.now() + 940;
    chipState.acidCountdown = 0;
    spiceBubbles.length = 0;
    pendantDrops.length = 0;

    // Seed 20 organic expanding corrosion holes (outer rim first, then eating inward across the chip!)
    chipState.acidHoles = [];
    for (let i = 0; i < 20; i++) {
      let lx = liveCenterX + (Math.random() - 0.5) * 0.62;
      let ly = liveCenterY + (Math.random() - 0.5) * 0.62;
      if (i < 10 && liveRimPoints.length > 0) {
        const rp = liveRimPoints[Math.floor(Math.random() * liveRimPoints.length)];
        lx = rp.x;
        ly = rp.y;
      }
      chipState.acidHoles.push({
        lx, ly,
        maxR: 0.14 + Math.random() * 0.14,
        delay: (i < 10 ? 0.0 : 0.14) + Math.random() * 0.22,
        rot: Math.random() * Math.PI * 2,
        seed: Math.random() * 10
      });
    }

    const acidBonus = getClickValue(true) * 3;
    state.coins += acidBonus;
    state.totalCoinsEarned += acidBonus;
    state.chipsBroken = (state.chipsBroken || 0) + 1;
    displayedCoins = state.coins;
    HdrFxLayer.spawnShatter(chipCX, chipCY, true);

    // Erupt dense neon-green corrosive vapor + sizzling acid drips!
    for (let i = 0; i < 16; i++) {
      const ang = Math.random() * Math.PI * 2;
      const dist = Math.random() * chipSize * 0.34;
      toxClouds.push({
        x: chipCX + Math.cos(ang) * dist,
        y: chipCY + Math.sin(ang) * dist * 0.78,
        vx: (Math.random() - 0.5) * 46,
        vy: -(36 + Math.random() * 54),
        r: 16 + Math.random() * 18,
        life: 1.0,
        isOverdrive: true
      });
      if (i < 10) {
        sauceDrips.push({
          x: chipCX + (Math.random() - 0.5) * chipSize * 0.6,
          y: chipCY + (Math.random() - 0.2) * chipSize * 0.35,
          vy: 12 + Math.random() * 35,
          r: 3.4 + Math.random() * 2.4,
          color: '#52ff68',
          spec: '#e6ffe8',
          isToxic: true
        });
      }
    }

    floatTexts.push({
      x: chipCX, y: chipCY - 30, vy: -74,
      text: '🧪 РАЗЪЕДЕНО! +' + formatNumber(acidBonus),
      isCrit: true, isDiamond: false, life: 1.35
    });

    Sound.playAcidDissolve();
    chipBufDirty = true;
    syncIntegrityHud();
    syncVariantAndAcidPills();
    saveState();

    setTimeout(() => {
      if (chipState.dissolving && Date.now() >= chipState.respawnAt - 15) {
        resetChipIntegrity(true);
        Sound.playRespawn();
      }
    }, 960);
  }

  /* ---- Rare Variant Special Resolvers (Burnt Flick/Fail, Folded Jackpot, Golden 1-Tap Mega-Crit!) ---- */
  function triggerBurntFlick(dx, dy) {
    if (chipState.flicking || chipState.shattering || chipState.dissolving) return;
    const len = Math.hypot(dx, dy) || 1;
    const nx = dx / len, ny = dy / len;

    chipState.flicking = true;
    chipState.flickX = chipCX + burntSwipe.dragX;
    chipState.flickY = chipCY + burntSwipe.dragY;
    chipState.flickVX = nx * 960;
    chipState.flickVY = ny * 720 - 160;
    chipState.flickRot = phys.rot;
    chipState.flickVRot = (nx >= 0 ? 1 : -1) * 15;
    chipState.flickLife = 1.0;
    chipState.respawnAt = Date.now() + 280;
    const fGen = (chipState.respawnGen = (chipState.respawnGen || 0) + 1);
    setTimeout(() => {
      if (chipState.flicking && chipState.respawnGen === fGen) {
        resetChipIntegrity(true);
        Sound.playRespawn();
      }
    }, 300);
    burntSwipe.active = false;
    burntSwipe.dragX = 0;
    burntSwipe.dragY = 0;
    spiceBubbles.length = 0;
    pendantDrops.length = 0;

    // Save & extend active combo + clean flick bonus!
    if (comboCount > 0) comboTimer = Math.max(comboTimer, 2.4);
    const saveBonus = getClickValue(true) * 3;
    state.coins += saveBonus;
    state.totalCoinsEarned += saveBonus;
    if (state.achStats) state.achStats.rareHandled = (state.achStats.rareHandled || 0) + 1;
    displayedCoins = state.coins;

    floatTexts.push({
      x: chipCX, y: chipCY - 28, vy: -78,
      text: '✨ СМАХНУТО! +' + formatNumber(saveBonus),
      isCrit: true, isDiamond: false, life: 1.25
    });
    Sound.playWhoosh();
    // Clear any lingering red burnt-chip warning toast immediately using cached toastWrap
    if (toastWrap) toastWrap.querySelectorAll('.toast.red').forEach(el => el.remove());
    syncHudAndStatuses();
    saveState();
  }

  function triggerBurntPenalty(x, y) {
    // Player tapped a burnt chip instead of swiping -> combo resets to 0!
    comboCount = 0;
    comboTimer = 0;
    spiceComboBonus = 0;
    burntSwipe.active = false;
    burntSwipe.dragX = 0;
    burntSwipe.dragY = 0;

    for (let i = 0; i < 16; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 70 + Math.random() * 140;
      burntSmokes.push({
        x: chipCX + (Math.random() - 0.5) * 40,
        y: chipCY + (Math.random() - 0.5) * 30,
        vx: Math.cos(ang) * spd * 0.5,
        vy: Math.sin(ang) * spd * 0.4 - 45,
        r: 14 + Math.random() * 16,
        life: 1.0
      });
    }

    floatTexts.push({
      x: chipCX, y: chipCY - 26, vy: -64,
      text: '🖤 ПОДГОРЕЛАЯ! КОМБО x0',
      isCrit: false, isDiamond: false, life: 1.35
    });

    triggerStageShake(5.5);
    Sound.playBurntFail();
    chipState.shattering = true;
    chipState.respawnAt = Date.now() + 340;
    syncHudAndStatuses();
    setTimeout(() => {
      if (chipState.shattering && Date.now() >= chipState.respawnAt - 10) {
        resetChipIntegrity(true);
        Sound.playRespawn();
      }
    }, 360);
  }

  function triggerFoldedJackpot(x, y) {
    const jackpot = getClickValue(true) * 25;
    state.coins += jackpot;
    state.totalCoinsEarned += jackpot;
    state.diamonds += 1;
    if (state.achStats) {
      state.achStats.rareHandled = (state.achStats.rareHandled || 0) + 1;
      state.achStats.totalDiamondsEarned = (state.achStats.totalDiamondsEarned || 0) + 1;
    }
    displayedCoins = state.coins;

    floatTexts.push({
      x: chipCX, y: chipCY - 52, vy: -96,
      text: '🥟 ДЖЕКПОТ! +' + formatNumber(jackpot),
      isCrit: true, isDiamond: false, life: 1.5
    });
    floatTexts.push({
      x: chipCX + 26, y: chipCY - 86, vy: -92,
      text: '+1 💎', isCrit: false, isDiamond: true, life: 1.45
    });
    Sound.playGoldenCrit();
    syncHudAndStatuses();
    triggerChipShatter(x, y);
  }

  function triggerGoldenMegaCrit(x, y) {
    comboCount = Math.min(99, comboCount + 4);
    comboTimer = Math.max(comboTimer, 2.2);
    if (state.achStats) {
      state.achStats.rareHandled = (state.achStats.rareHandled || 0) + 1;
      state.achStats.maxCombo = Math.max(state.achStats.maxCombo || 0, comboCount);
    }
    const megaGain = getClickValue(true) * 15;
    let diaWon = 0;
    if (Math.random() < 0.65) {
      diaWon = Math.random() < 0.25 ? 2 : 1;
      state.diamonds += diaWon;
      if (state.achStats) state.achStats.totalDiamondsEarned = (state.achStats.totalDiamondsEarned || 0) + diaWon;
    }
    state.coins += megaGain;
    state.totalCoinsEarned += megaGain;
    state.totalClicks += 1;
    displayedCoins = state.coins;

    for (let i = 0; i < 20; i++) {
      const ang = (i / 20) * Math.PI * 2;
      const spd = 110 + Math.random() * 190;
      splashes.push({
        x, y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 70,
        r: 2.8 + Math.random() * 3.8,
        color: i % 3 === 0 ? '#ff461e' : '#ffd838',
        spec: '#fffce0',
        isToxic: false,
        life: 1.15
      });
    }

    floatTexts.push({
      x: chipCX, y: chipCY - 54, vy: -98,
      text: '✨ МЕГА-КРИТ! +' + formatNumber(megaGain),
      isCrit: true, isDiamond: false, life: 1.5
    });
    if (diaWon > 0) {
      floatTexts.push({
        x: chipCX + 24, y: chipCY - 88, vy: -92,
        text: `+${diaWon} 💎`, isCrit: false, isDiamond: true, life: 1.45
      });
    }
    Sound.playGoldenCrit();
    chipState.hp = 0;
    syncHudAndStatuses();
    triggerChipShatter(x, y);
  }

  function handleChipTap(clientX, clientY, preTapX, preTapY) {
    if (chipState.shattering || chipState.dissolving || chipState.flicking) return false;

    let x, y;
    if (preTapX !== undefined && preTapY !== undefined) {
      x = preTapX;
      y = preTapY;
    } else {
      const rect = getStageClientRect();
      x = clientX - rect.left;
      y = clientY - rect.top;
    }

    // 1. Check Spice Bubble hit FIRST (generous thumb hit radius!) -> GUARANTEED CRIT + Combo Multiplier Boost!
    const nowSec = performance.now() * 0.001;
    const chipDrawX = chipCX + phys.offX;
    const chipDrawY = chipCY + Math.sin(nowSec * 2.3) * 4.0 + phys.offY;
    let poppedBubble = null;
    for (let i = spiceBubbles.length - 1; i >= 0; i--) {
      const b = spiceBubbles[i];
      const pos = getSpiceBubbleScreenPos(b, chipDrawX, chipDrawY, phys.scale, nowSec);
      const hitDist = Math.max(28, b.r * 1.9);
      if (Math.hypot(x - pos.x, y - pos.y) <= hitDist) {
        poppedBubble = { b, pos };
        spiceBubbles.splice(i, 1);
        break;
      }
    }

    const dx = x - chipCX;
    const dy = y - chipCY;
    const hitR = chipSize * 0.56;
    if (!poppedBubble && dx * dx + dy * dy > hitR * hitR) return false;

    // 2. Rare GOLDEN Spiced Chip -> 1 SINGLE TAP triggers instant MEGA-CRIT shatter!
    if (chipState.variant === 'golden') {
      triggerGoldenMegaCrit(x, y);
      return true;
    }

    // 3. Apply combo & Spice Bubble multiplier boost!
    if (poppedBubble) {
      comboCount = Math.min(99, comboCount + 5);
      comboTimer = Math.max(comboTimer, 2.5);
      spiceComboBonus = Math.min(1.5, Number((spiceComboBonus + 0.25).toFixed(2)));
      if (state.achStats) state.achStats.spiceBubblesPopped = (state.achStats.spiceBubblesPopped || 0) + 1;
    } else {
      comboCount = Math.min(99, comboCount + 1);
      comboTimer = Math.max(comboTimer, 1.35);
    }
    if (state.achStats && comboCount > (state.achStats.maxCombo || 0)) {
      state.achStats.maxCombo = comboCount;
    }
    chipState.tapCount += 1;

    const baseGain = getClickValue(true);
    const isCrit = !!poppedBubble || (Math.random() < getCritChance());
    const gain = isCrit ? baseGain * 5 : baseGain;

    let gotDiamond = false;
    const diamondChance = (poppedBubble ? 0.045 : 0.015) + getLvl('d_luck') * 0.02;
    if (isCrit && Math.random() < diamondChance) {
      state.diamonds += 1;
      if (state.achStats) state.achStats.totalDiamondsEarned = (state.achStats.totalDiamondsEarned || 0) + 1;
      gotDiamond = true;
    }

    state.coins += gain;
    state.totalCoinsEarned += gain;
    state.totalClicks += 1;
    if (Math.abs(state.coins - displayedCoins) < gain * 4) displayedCoins = state.coins;

    // Popped Spice Bubble juicy visual burst!
    if (poppedBubble) {
      const bp = poppedBubble.pos;
      const bb = poppedBubble.b;
      ripples.push({
        x: bp.x, y: bp.y, r: 10, maxR: 74, life: 1,
        isCrit: true, isToxic: false, rays: 8, rot: Math.random() * Math.PI
      });
      for (let i = 0; i < 14; i++) {
        const ang = (i / 14) * Math.PI * 2 + Math.random() * 0.3;
        const spd = 95 + Math.random() * 175;
        splashes.push({
          x: bp.x, y: bp.y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 65,
          r: 2.5 + Math.random() * 3.5,
          color: i % 2 === 0 ? bb.color : '#ffc836',
          spec: '#fffbe0',
          isToxic: false,
          life: 1.05
        });
      }
      floatTexts.push({
        x: bp.x, y: bp.y - 38, vy: -88,
        text: `🫧 +25% КОМБО! (x${getComboMult().toFixed(2)})`,
        isCrit: true, isDiamond: false, life: 1.25
      });
      Sound.playSpicePop();
      syncHudAndStatuses();
    }

    const lx = dx / chipSize;
    const ly = dy / chipSize;
    chipState.lastHitLX = lx;
    chipState.lastHitLY = ly;

    const sog = chipState.sogginess;
    phys.scale = Math.max(0.82, phys.scale - (0.12 - sog * 0.03));
    phys.scaleVel = 0.75 * (1 - sog * 0.42);
    phys.rotVel += (dx / chipSize) * (1.9 - sog * 0.65);
    phys.offXVel += (dx / chipSize) * 38;
    phys.offYVel += (dy / chipSize) * 36 + 26;
    phys.flash = isCrit ? 1 : 0.45;
    if (sog > 0.2) phys.soggyWave = Math.min(1.6, phys.soggyWave + (isCrit ? 1.1 : 0.65));

    // 4. Rare FOLDED Double Chip -> Rapid-Tap Frenzy for huge jackpot bonus!
    if (chipState.variant === 'folded') {
      const now = Date.now();
      if (!chipState.foldedActive) {
        chipState.foldedActive = true;
        chipState.foldedEndsAt = now + 4200;
      }
      if (now <= chipState.foldedEndsAt) {
        chipState.foldedTaps += 1;
        syncVariantAndAcidPills();
        if (chipState.foldedTaps >= chipState.foldedTarget) {
          spawnTapFX(x, y, gain, true, gotDiamond);
          triggerFoldedJackpot(x, y);
          return;
        }
      }
    }

    const acidBoost = (state.toxicity >= 50 || isOverdriveActive()) ? 0.5 : 0;
    const dmg = chipState.variant === 'folded' ? 1 : ((isCrit ? 3 : 1) + (Math.random() < acidBoost ? 1 : 0));
    chipState.hp = Math.max(0, chipState.hp - dmg);
    const dmgRatio = 1 - chipState.hp / chipState.maxHp;

    if (chipState.hp > 0) {
      const snapped = snapOffRealChunk(lx, ly, isCrit, chipCX + phys.offX, chipCY + phys.offY, phys.scale);
      if (!snapped) {
        addProceduralCrack(lx, ly, isCrit ? 2 : 1, true);
      }
      if (isCrit) {
        triggerStageShake(3.6);
      }
      Haptics.trigger(isCrit ? 'crit' : 'tap', true);
      if (!poppedBubble) Sound.playCrunch(isCrit, !!getActiveFlavorObj(), dmgRatio, sog, state.currentChip);
      spawnTapFX(x, y, gain, isCrit, gotDiamond);
      syncIntegrityHud();
      document.getElementById('coins-display').textContent = formatNumber(Math.round(displayedCoins));
    } else {
      addProceduralCrack(lx, ly, 2, true);
      spawnTapFX(x, y, gain, isCrit, gotDiamond);
      if (chipState.variant === 'folded' && chipState.foldedActive && Date.now() <= chipState.foldedEndsAt) {
        triggerFoldedJackpot(x, y);
      } else {
        triggerChipShatter(x, y);
      }
    }
    return true;
  }

  // Stage-level pointer listeners handle BOTH #fx-canvas AND native iOS #stage-haptic-overlay (<label for="ios-haptic-switch">)!
  // Crucially: do NOT call e.preventDefault() when tapping #stage-haptic-overlay on iOS, or Safari suppresses Taptic Engine!
  stageWrap.addEventListener('pointerdown', (e) => {
    if (activeTab !== 'game') return;
    if (e.target && e.target.closest && (e.target.closest('button') || e.target.closest('#daily-reward-banner'))) return;
    const isIosHapticLabel = e.target && e.target.id === 'stage-haptic-overlay';
    if (!isIosHapticLabel) e.preventDefault();
    Sound.ensureCtx();

    // Interactive Summer Baby Raccoon tap -> cached stage rect prevents forced layout reflow on rapid tapping!
    const rectTap = getStageClientRect();
    const tapX = e.clientX - rectTap.left;
    const tapY = e.clientY - rectTap.top;
    if (tryTapSummerRaccoon(tapX, tapY)) {
      return;
    }

    // Burnt rare chip uses real swipe-to-flick gesture (tapping resets combo!)
    if (chipState.variant === 'burnt' && !chipState.shattering && !chipState.dissolving && !chipState.flicking) {
      if (Math.hypot(tapX - chipCX, tapY - chipCY) <= chipSize * 0.62) {
        burntSwipe.active = true;
        burntSwipe.pointerId = e.pointerId;
        burntSwipe.startX = e.clientX;
        burntSwipe.startY = e.clientY;
        burntSwipe.dragX = 0;
        burntSwipe.dragY = 0;
        if (stageWrap.setPointerCapture) {
          try { stageWrap.setPointerCapture(e.pointerId); } catch (_) {}
        }
        return;
      }
      tryTapSceneProp(tapX, tapY);
      return;
    }

    // In 11-layer 3D Chili Canyon, let outer veranda props & fallen floor items (Coyote, Chili Bottle, Kettle, Lasso, Barrel)
    // claim taps & drag interactions outside the chip's core so the player can roll the bottle and push the lasso across the planks!
    if (state.currentLocation === 'canyon' && Math.hypot(tapX - chipCX, tapY - chipCY) > chipSize * 0.44) {
      if (tryTapSceneProp(tapX, tapY)) {
        if (typeof Canyon3D !== 'undefined' && Canyon3D.isDraggingProp && Canyon3D.isDraggingProp() && stageWrap.setPointerCapture) {
          try { stageWrap.setPointerCapture(e.pointerId); } catch (_) {}
        }
        return;
      }
    }

    if (!handleChipTap(e.clientX, e.clientY, tapX, tapY)) {
      if (tryTapSceneProp(tapX, tapY) && typeof Canyon3D !== 'undefined' && Canyon3D.isDraggingProp && Canyon3D.isDraggingProp() && stageWrap.setPointerCapture) {
        try { stageWrap.setPointerCapture(e.pointerId); } catch (_) {}
      }
    }
  });

  stageWrap.addEventListener('pointermove', (e) => {
    if (state.currentLocation === 'canyon' && typeof Canyon3D !== 'undefined' && Canyon3D.isDraggingProp && Canyon3D.isDraggingProp()) {
      const rectM = getStageClientRect();
      Canyon3D.onStagePointerMove(e.clientX - rectM.left, e.clientY - rectM.top);
      return;
    }
    if (!burntSwipe.active || e.pointerId !== burntSwipe.pointerId) return;
    if (chipState.variant !== 'burnt' || chipState.flicking) {
      burntSwipe.active = false;
      return;
    }
    const dx = e.clientX - burntSwipe.startX;
    const dy = e.clientY - burntSwipe.startY;
    burntSwipe.dragX = dx * 0.65;
    burntSwipe.dragY = dy * 0.45;
    phys.rot = Math.max(-0.45, Math.min(0.45, dx * 0.0055));

    if (Math.hypot(dx, dy) >= 46) {
      triggerBurntFlick(dx, dy);
    }
  });

  function finishBurntPointer(e) {
    if (typeof Canyon3D !== 'undefined' && Canyon3D.onStagePointerUp) {
      Canyon3D.onStagePointerUp();
    }
    if (!burntSwipe.active || e.pointerId !== burntSwipe.pointerId) return;
    const dx = e.clientX - burntSwipe.startX;
    const dy = e.clientY - burntSwipe.startY;
    burntSwipe.active = false;
    burntSwipe.dragX = 0;
    burntSwipe.dragY = 0;
    if (chipState.variant === 'burnt' && !chipState.flicking && !chipState.shattering) {
      if (Math.hypot(dx, dy) >= 34) {
        triggerBurntFlick(dx, dy);
      } else {
        const rect = getStageClientRect();
        triggerBurntPenalty(e.clientX - rect.left, e.clientY - rect.top);
      }
    }
  }
  stageWrap.addEventListener('pointerup', finishBurntPointer);
  stageWrap.addEventListener('pointercancel', () => {
    if (typeof Canyon3D !== 'undefined' && Canyon3D.onStagePointerUp) Canyon3D.onStagePointerUp();
    burntSwipe.active = false;
    burntSwipe.dragX = 0;
    burntSwipe.dragY = 0;
  });

  /* ---- Hanging Pendant Drop Helpers (Stretching Viscous Meniscus Necks on Lower Rim!) ---- */
  function feedPendantDrop(lx, ly, amount, flavor) {
    if (amount <= 0) return;
    for (let i = 0; i < pendantDrops.length; i++) {
      const pd = pendantDrops[i];
      if (Math.hypot(pd.lx - lx, pd.ly - ly) < 0.135) {
        pd.mass = Math.min(2.2, pd.mass + amount * 1.35);
        return;
      }
    }
    if (pendantDrops.length < 5) {
      pendantDrops.push({
        lx, ly,
        mass: 0.16 + amount * 1.4,
        neckLen: 1.5,
        maxNeck: flavor.dripNeckMax * (0.85 + Math.random() * 0.35),
        radius: 2.3 + flavor.viscosity * 1.5,
        sway: 0,
        swayVel: 0,
        color: flavor.colorMain,
        dark: flavor.colorDark,
        spec: flavor.colorSpec
      });
    }
  }

  function releasePendantDrop(pd, chipDrawX, chipDrawY, curScale, nowSec) {
    const droopY = getDroopOffsetY(pd.lx, nowSec);
    const cosR = Math.cos(phys.rot), sinR = Math.sin(phys.rot);
    const rx = pd.lx * chipSize * curScale;
    const ry = (pd.ly + droopY) * chipSize * curScale;
    const wx = chipDrawX + rx * cosR - ry * sinR + pd.sway;
    const wy = chipDrawY + rx * sinR + ry * cosR + pd.neckLen * curScale;
    if (sauceDrips.length < 8) {
      sauceDrips.push({
        x: wx, y: wy,
        vy: 24,
        r: Math.max(3.2, pd.radius * 1.08),
        color: pd.color,
        spec: pd.spec,
        isToxic: false
      });
    }
  }

  /* ---- TRUE 96x96 CONTINUOUS THIN-FILM LUBRICATION PDE + SPATIAL SOAK SOLVER ----
     Sauce pours softly onto the chip's upper crown, obeys real per-sauce viscosity & Bingham
     yield stress, flows into real sprite-derived 3D ridges/valleys & around curved contours,
     grows stretching pendant drops off lower edges, and progressively soaks the chip! */
  function stepThinFilmSauce(dt, nowSec, flavor, chipDrawX, chipDrawY, curScale, silent = false) {
    const floorY = stageH - 14;
    if (!flavor) {
      // Gently dry/thin remaining glaze & very slowly partially air-dry soak map
      let mass = 0;
      for (let i = 0; i < SIM_LEN; i++) {
        if (sauceH[i] > 0.002) {
          sauceH[i] *= Math.max(0, 1 - dt * 0.72);
          mass += sauceH[i];
        } else {
          sauceH[i] = 0;
        }
        if (soakMap[i] > 0.01) {
          soakMap[i] = Math.max(soakMap[i] * 0.55, soakMap[i] - 0.014 * dt);
        }
      }
      sauceMassTotal = mass;
      pendantDrops.length = 0;
      return;
    }

    if (chipState.shattering || !liveGridReady) {
      if (!silent) {
        sauceFeedTimer -= dt;
        if (sauceFeedTimer <= 0) {
          sauceFeedTimer = 0.075;
          splashes.push({
            x: chipCX + (Math.random() - 0.5) * 14,
            y: floorY - 4,
            vx: (Math.random() - 0.5) * 140 * flavor.splashScale,
            vy: -(60 + Math.random() * 105) * (0.6 + flavor.splashScale * 0.4),
            r: (3 + Math.random() * 3.5) * (0.85 + flavor.viscosity * 0.35),
            color: flavor.colorMain,
            spec: flavor.colorSpec,
            isToxic: false,
            life: 0.78
          });
          addTablePuddle(chipCX + (Math.random() - 0.5) * 26, floorY - Math.random() * 8, flavor.colorMain, flavor.colorSpec, 10 + Math.random() * 8);
        }
      }
      return;
    }

    // 1. Pour sauce smoothly onto the chip's upper landing crown (builds a raised plump dome that cascades downward!)
    const swayLX = Math.sin(nowSec * (2.6 - flavor.viscosity * 1.1)) * (0.015 + flavor.viscosity * 0.014);
    const swayLY = Math.cos(nowSec * 1.9) * 0.010;
    const capH = flavor.maxThickness * 1.55;
    const pourRad = 5.8 * (0.74 + flavor.streamW * 0.34);
    depositSauceAt(pourTargetLX + swayLX, pourTargetLY + swayLY, flavor.pourMassRate * dt, pourRad, capH);

    // 2. Conservative flux substeps (1 substep in perf-lite -> 2x faster PDE solve on weak CPUs!)
    const subSteps = perfState.lite ? 1 : 2;
    const subDt = dt / subSteps;
    const gx = Math.sin(phys.rot) * 1.65 - phys.offXVel * 0.0042;
    const gy = 1.0 + Math.max(-0.35, Math.min(0.95, phys.offYVel * 0.0030));

    const chipId = state.currentChip;
    // Gravity drives clear downward rolling tongues; 3D relief channels them along Lay's grooves, Pringles' saddle & Cheetos' curve!
    const reliefGain = chipId === 1 ? 0.62 : (chipId === 3 ? 0.56 : (chipId === 2 ? 0.48 : 0.32));
    const noiseGain = chipId === 1 ? 0.14 : 0.24; // Subtle organic lobe branching so downward streams look natural & bulbous!
    const spreadGain = 0.44 * flavor.spreadForce;
    const gravGain = 0.22; // Strong downward gravity so every sauce visibly rolls & cascades off the chip!
    const yieldC = flavor.yieldStress * 0.13;
    const wetBarrier = 0.12 + flavor.viscosity * 0.13; // Prevents thin foggy "soaking" front -> advancing nose stays plump & thick!
    const mobility = flavor.flowRate * 26.0;
    const dripDrain = (0.42 + flavor.flowRate * 0.55) * subDt;

    sauceVx.fill(0);
    sauceVy.fill(0);

    for (let s = 0; s < subSteps; s++) {
      // Compute total 3D free-surface potential Phi = chipHeight + organicChannel + liquidPressure - gravity
      for (let y = 1; y < SIM_N - 1; y++) {
        const row = y * SIM_N;
        for (let x = 1; x < SIM_N - 1; x++) {
          const i = row + x;
          if (!simMask[i]) { sauceNext[i] = 0; continue; }
          sauceNext[i] = sauceH[i];
          saucePhi[i] =
            simHeight[i] * reliefGain +
            simNoise[i] * noiseGain +
            sauceH[i] * spreadGain -
            (gx * x + gy * y) * gravGain;
        }
      }

      // Pairwise conservative flux across 4 forward directions (E, S, SE, SW) => isotropic 8-neighbor rolling flow!
      for (let y = 1; y < SIM_N - 1; y++) {
        const row = y * SIM_N;
        for (let x = 1; x < SIM_N - 1; x++) {
          const i = row + x;
          if (!simMask[i]) continue;
          const hi = sauceH[i];
          const phiI = saucePhi[i];

          // --- EAST neighbor (x+1, y) ---
          const iE = i + 1;
          if (simMask[iE]) {
            const hE = sauceH[iE];
            const dPhi = phiI - saucePhi[iE];
            const absD = dPhi < 0 ? -dPhi : dPhi;
            if (absD > yieldC) {
              const donorH = dPhi > 0 ? hi : hE;
              const recvH = dPhi > 0 ? hE : hi;
              if (donorH > 0.01 && (recvH >= 0.06 || donorH >= wetBarrier)) {
                const eff = dPhi > 0 ? (absD - yieldC) : -(absD - yieldC);
                const mob = Math.min(2.0, donorH * Math.sqrt(donorH)) * mobility * subDt;
                let fl = eff * mob;
                const lim = donorH * 0.105;
                if (fl > lim) fl = lim;
                else if (fl < -lim) fl = -lim;
                sauceNext[i] -= fl;
                sauceNext[iE] += fl;
                sauceVx[i] += fl;
                sauceVx[iE] += fl;
              }
            }
          } else if (hi > flavor.dripThreshold && gx > 0.15) {
            const ov = (hi - flavor.dripThreshold) * dripDrain * 0.55;
            sauceNext[i] -= ov;
            if (!silent && Math.random() < 0.22) feedPendantDrop((x + 0.5) / SIM_N - 0.5, (y + 0.5) / SIM_N - 0.5, ov * 9, flavor);
          }

          // --- SOUTH neighbor (x, y+1) ---
          const iS = i + SIM_N;
          if (simMask[iS]) {
            const hS = sauceH[iS];
            const dPhi = phiI - saucePhi[iS];
            const absD = dPhi < 0 ? -dPhi : dPhi;
            if (absD > yieldC) {
              const donorH = dPhi > 0 ? hi : hS;
              const recvH = dPhi > 0 ? hS : hi;
              if (donorH > 0.01 && (recvH >= 0.06 || donorH >= wetBarrier * 0.82)) {
                const eff = dPhi > 0 ? (absD - yieldC) : -(absD - yieldC);
                const mob = Math.min(2.0, donorH * Math.sqrt(donorH)) * mobility * subDt;
                let fl = eff * mob;
                const lim = donorH * 0.115;
                if (fl > lim) fl = lim;
                else if (fl < -lim) fl = -lim;
                sauceNext[i] -= fl;
                sauceNext[iS] += fl;
                sauceVy[i] += fl;
                sauceVy[iS] += fl;
              }
            }
          } else if (hi > flavor.dripThreshold) {
            // Lower curved chip rim! Thick rolling sauce wraps over edge & feeds hanging stretching pendant drops!
            const ov = (hi - flavor.dripThreshold) * dripDrain * 1.45;
            sauceNext[i] -= ov;
            if (!silent) {
              feedPendantDrop((x + 0.5) / SIM_N - 0.5, (y + 0.5) / SIM_N - 0.5, ov * 10.5, flavor);
            }
          }

          // --- SOUTH-EAST diagonal (x+1, y+1) ---
          const iSE = i + SIM_N + 1;
          if (simMask[iSE]) {
            const hSE = sauceH[iSE];
            const dPhi = (phiI - saucePhi[iSE]) * 0.707;
            const absD = dPhi < 0 ? -dPhi : dPhi;
            if (absD > yieldC) {
              const donorH = dPhi > 0 ? hi : hSE;
              const recvH = dPhi > 0 ? hSE : hi;
              if (donorH > 0.01 && (recvH >= 0.06 || donorH >= wetBarrier * 0.9)) {
                const eff = dPhi > 0 ? (absD - yieldC) : -(absD - yieldC);
                const mob = Math.min(2.0, donorH * Math.sqrt(donorH)) * mobility * 0.52 * subDt;
                let fl = eff * mob;
                const lim = donorH * 0.055;
                if (fl > lim) fl = lim;
                else if (fl < -lim) fl = -lim;
                sauceNext[i] -= fl;
                sauceNext[iSE] += fl;
                sauceVx[i] += fl * 0.7;
                sauceVy[i] += fl * 0.7;
              }
            }
          }

          // --- SOUTH-WEST diagonal (x-1, y+1) ---
          const iSW = i + SIM_N - 1;
          if (simMask[iSW]) {
            const hSW = sauceH[iSW];
            const dPhi = (phiI - saucePhi[iSW]) * 0.707;
            const absD = dPhi < 0 ? -dPhi : dPhi;
            if (absD > yieldC) {
              const donorH = dPhi > 0 ? hi : hSW;
              const recvH = dPhi > 0 ? hSW : hi;
              if (donorH > 0.01 && (recvH >= 0.06 || donorH >= wetBarrier * 0.9)) {
                const eff = dPhi > 0 ? (absD - yieldC) : -(absD - yieldC);
                const mob = Math.min(2.0, donorH * Math.sqrt(donorH)) * mobility * 0.52 * subDt;
                let fl = eff * mob;
                const lim = donorH * 0.055;
                if (fl > lim) fl = lim;
                else if (fl < -lim) fl = -lim;
                sauceNext[i] -= fl;
                sauceNext[iSW] += fl;
                sauceVx[i] -= fl * 0.7;
                sauceVy[i] += fl * 0.7;
              }
            }
          }
        }
      }

      // Copy back clamped non-negative film thickness
      for (let i = 0; i < SIM_LEN; i++) {
        sauceH[i] = sauceNext[i] > 0 ? sauceNext[i] : 0;
      }
    }

    // 2B. Interior-ONLY capillary surface-tension relaxation (NEVER blurs across wet/dry boundary -> keeps razor-sharp liquid lip!)
    const smoothMin = 0.14;
    for (let y = 1; y < SIM_N - 1; y++) {
      const row = y * SIM_N;
      for (let x = 1; x < SIM_N - 1; x++) {
        const i = row + x;
        const hi = sauceH[i];
        if (!simMask[i] || hi < smoothMin) { sauceNext[i] = hi; continue; }
        let acc = hi * 7.0;
        let w = 7.0;
        if (simMask[i - 1] && sauceH[i - 1] >= smoothMin) { acc += sauceH[i - 1]; w += 1; }
        if (simMask[i + 1] && sauceH[i + 1] >= smoothMin) { acc += sauceH[i + 1]; w += 1; }
        if (simMask[i - SIM_N] && sauceH[i - SIM_N] >= smoothMin) { acc += sauceH[i - SIM_N]; w += 1; }
        if (simMask[i + SIM_N] && sauceH[i + SIM_N] >= smoothMin) { acc += sauceH[i + SIM_N]; w += 1; }
        sauceNext[i] = acc / w;
      }
    }
    for (let i = 0; i < SIM_LEN; i++) if (simMask[i]) sauceH[i] = sauceNext[i];

    // 3. Spatial Soaking (Moisture Penetration -> Chip gradually becomes soggy where sauce sits!)
    let massSum = 0;
    let soakSum = 0;
    let soakedCells = 0;
    const soakDt = flavor.soakRate * dt;
    for (let i = 0; i < SIM_LEN; i++) {
      if (!simMask[i]) { soakMap[i] = 0; continue; }
      const h = sauceH[i];
      massSum += h;
      if (h > 0.04) {
        const wetFactor = Math.min(1.25, 0.45 + h * 1.15);
        soakMap[i] = Math.min(1, soakMap[i] + soakDt * wetFactor);
      }
      const sv = soakMap[i];
      soakSum += sv;
      if (sv > 0.25) soakedCells++;
    }
    sauceMassTotal = massSum;

    // Gentle capillary wicking every 4th frame so dampness softly bleeds 1-2px into neighboring dry potato!
    soakDiffTick = (soakDiffTick + 1) & 3;
    if (soakDiffTick === 0 && soakSum > 0.5) {
      for (let y = 1; y < SIM_N - 1; y++) {
        const row = y * SIM_N;
        for (let x = 1; x < SIM_N - 1; x++) {
          const i = row + x;
          if (!simMask[i]) { soakNext[i] = 0; continue; }
          let acc = soakMap[i] * 8;
          let w = 8;
          if (simMask[i - 1]) { acc += soakMap[i - 1]; w++; }
          if (simMask[i + 1]) { acc += soakMap[i + 1]; w++; }
          if (simMask[i - SIM_N]) { acc += soakMap[i - SIM_N]; w++; }
          if (simMask[i + SIM_N]) { acc += soakMap[i + SIM_N]; w++; }
          soakNext[i] = acc / w;
        }
      }
      for (let i = 0; i < SIM_LEN; i++) if (simMask[i]) soakMap[i] = soakNext[i];
    }

    // Update overall sogginess metric (0 = crispy, 1 = thoroughly soaked!)
    const avgAll = soakSum / simSolidCount;
    const soakedFrac = soakedCells / simSolidCount;
    const targetSog = Math.min(1, avgAll * 1.65 + soakedFrac * 0.45);
    chipState.sogginess += (targetSog - chipState.sogginess) * Math.min(1, dt * 4.5);

    if (Math.abs(chipState.sogginess - chipState.lastBakedSog) > 0.045) {
      chipBufDirty = true;
    }

    // 4. Advect floating sesame seeds / green herbs / pepper specks along exact thin-film velocity!
    if (sauceFlecks.length < 22 && Math.random() < dt * 4.5) {
      sauceFlecks.push({
        lx: pourTargetLX + (Math.random() - 0.5) * 0.055,
        ly: pourTargetLY + (Math.random() - 0.5) * 0.045,
        rot: Math.random() * Math.PI,
        age: 0
      });
    }
    for (let i = sauceFlecks.length - 1; i >= 0; i--) {
      const f = sauceFlecks[i];
      f.age += dt;
      const gxF = Math.floor((f.lx + 0.5) * SIM_N);
      const gyF = Math.floor((f.ly + 0.5) * SIM_N);
      if (gxF < 1 || gxF >= SIM_N - 1 || gyF < 1 || gyF >= SIM_N - 1 || !simMask[gyF * SIM_N + gxF]) {
        sauceFlecks.splice(i, 1);
        continue;
      }
      const idx = gyF * SIM_N + gxF;
      f.lx += sauceVx[idx] * 0.42;
      f.ly += sauceVy[idx] * 0.42;
      f.rot += (sauceVx[idx] - sauceVy[idx]) * 1.4;
      if (f.age > 16 || sauceH[idx] < 0.03) sauceFlecks.splice(i, 1);
    }

    // 5. Grow & stretch hanging viscous pendant drops on lower curved rim before pinch-off!
    if (!silent) {
      for (let i = pendantDrops.length - 1; i >= 0; i--) {
        const pd = pendantDrops[i];
        pd.swayVel += (-pd.sway * 38 - pd.swayVel * 5 - phys.offXVel * 0.06) * dt;
        pd.sway += pd.swayVel * dt;
        const grow = flavor.dripGrowSpeed * (0.45 + pd.mass * 0.85) * dt;
        pd.neckLen += grow * 10.5;
        pd.radius = Math.min(5.6, (2.3 + flavor.viscosity * 1.6) + pd.mass * 1.35);

        if (pd.neckLen >= pd.maxNeck) {
          releasePendantDrop(pd, chipDrawX, chipDrawY, curScale, nowSec);
          pendantDrops.splice(i, 1);
        }
      }
    }
  }

  /* ---- Master Fluid & Particle Simulation Step ---- */
  let fluidStepAccum = 0;
  let sauceBufDirty = true;
  let lastToxCrackBake = 0;

  function stepFluids(dt, nowSec, flavor, chipDrawX, chipDrawY, curScale) {
    const floorY = stageH - 12;
    const overdrive = isOverdriveActive();
    const toxLvl = overdrive ? 1 : Math.max(getActiveToxinObj() ? 0.45 : 0, state.toxicity / 100);

    // O(1) Weak-Hardware Fast Exit: skip 92x92 fluid grid completely when chip is clean & dry!
    if (!flavor && sauceMassTotal < 0.001 && toxLvl <= 0.12 &&
        surfaceToxBlobs.length === 0 && pendantDrops.length === 0 &&
        sauceDrips.length === 0 && splashes.length === 0 &&
        toxClouds.length === 0 && toxArcs.length === 0 && tablePuddles.length === 0) {
      return;
    }

    // 1. Real 3D-interacting viscous thin-film sauce (throttled to ~18Hz in perf-lite -> ~6x less CPU on weak devices!)
    if (flavor || sauceMassTotal >= 0.001 || pendantDrops.length > 0 || sauceFlecks.length > 0) {
      fluidStepAccum += dt;
      const stepPeriod = perfState.lite ? 0.056 : 0.026;
      if (fluidStepAccum >= stepPeriod) {
        const effDt = Math.min(perfState.lite ? 0.068 : 0.055, fluidStepAccum);
        fluidStepAccum = 0;
        stepThinFilmSauce(effDt, nowSec, flavor, chipDrawX, chipDrawY, curScale, false);
        sauceBufDirty = true;
      }
    }

    // 2. Toxicity fluid & buoyant gas physics following real baked 3D surface normals!
    if (toxLvl > 0.12 && !chipState.shattering) {
      toxSpawnTimer -= dt;
      if (toxSpawnTimer <= 0) {
        toxSpawnTimer = overdrive ? 0.055 : (0.24 - toxLvl * 0.14);
        if (toxClouds.length < 24) {
          const ang = Math.random() * Math.PI * 2;
          const dist = Math.random() * chipSize * 0.30;
          toxClouds.push({
            x: chipDrawX + liveCenterX * chipSize + Math.cos(ang) * dist,
            y: chipDrawY + liveCenterY * chipSize + Math.sin(ang) * dist * 0.72,
            vx: (Math.random() - 0.5) * 18,
            vy: -(24 + Math.random() * 34),
            r: 12 + Math.random() * 16,
            life: 1.0,
            isOverdrive: overdrive
          });
        }
        if (surfaceToxBlobs.length < Math.floor(4 + toxLvl * 9)) {
          const lx = liveCenterX + (Math.random() - 0.5) * 0.45;
          const ly = liveCenterY + (Math.random() - 0.5) * 0.42;
          if (isOnLiveChip(lx, ly)) {
            surfaceToxBlobs.push({
              lx, ly, vx: (Math.random() - 0.5) * 0.04, vy: 0.02,
              r: 0.016 + Math.random() * 0.024,
              bubblePhase: Math.random() * Math.PI * 2,
              life: 1.0
            });
          }
        }
        if (overdrive && Math.random() < 0.55) {
          toxArcs.push({
            sx: liveCenterX + (Math.random() - 0.5) * 0.45,
            sy: liveCenterY + (Math.random() - 0.5) * 0.45,
            ex: liveCenterX + (Math.random() - 0.5) * 0.55,
            ey: liveCenterY + (Math.random() - 0.5) * 0.55,
            life: 1
          });
        }
      }

      const tiltX = Math.sin(phys.rot) * 0.48;
      for (let i = surfaceToxBlobs.length - 1; i >= 0; i--) {
        const tb = surfaceToxBlobs[i];
        const sx = Math.max(0, Math.min(SIM_N - 1, Math.floor((tb.lx + 0.5) * SIM_N)));
        const sy = Math.max(0, Math.min(SIM_N - 1, Math.floor((tb.ly + 0.5) * SIM_N)));
        const sIdx = sy * SIM_N + sx;
        tb.vx += (simNX[sIdx] * 0.28 + tiltX) * dt;
        tb.vy += (simNY[sIdx] * 0.28 + 0.07) * dt;
        tb.vx *= Math.pow(0.28, dt);
        tb.vy *= Math.pow(0.28, dt);
        tb.lx += tb.vx * dt;
        tb.ly += tb.vy * dt;
        tb.bubblePhase += dt * 7;
        tb.life -= dt * 0.28;

        if (!isOnLiveChip(tb.lx, tb.ly)) {
          sauceDrips.push({
            x: chipDrawX + tb.lx * chipSize * curScale,
            y: chipDrawY + (tb.ly + getDroopOffsetY(tb.lx, nowSec)) * chipSize * curScale,
            vy: 15,
            r: 3.2 + Math.random() * 1.6,
            color: '#4eff62',
            spec: '#e6ffe8',
            isToxic: true
          });
          surfaceToxBlobs.splice(i, 1);
          continue;
        }
        if (tb.life <= 0) surfaceToxBlobs.splice(i, 1);
      }
    } else if (surfaceToxBlobs.length > 0) {
      surfaceToxBlobs.length = 0;
    }

    for (let i = toxClouds.length - 1; i >= 0; i--) {
      const cl = toxClouds[i];
      cl.vx *= Math.pow(0.35, dt);
      cl.vx += Math.sin(nowSec * 2.5 + i) * 10 * dt;
      cl.x += cl.vx * dt;
      cl.y += cl.vy * dt;
      cl.r += dt * 10;
      cl.life -= dt * 0.55;
      if (cl.life <= 0) toxClouds.splice(i, 1);
    }

    for (let i = toxArcs.length - 1; i >= 0; i--) {
      toxArcs[i].life -= dt * 7.5;
      if (toxArcs[i].life <= 0) toxArcs.splice(i, 1);
    }

    for (let i = sauceDrips.length - 1; i >= 0; i--) {
      const d = sauceDrips[i];
      d.vy += 420 * dt;
      d.y += d.vy * dt;
      if (d.y >= floorY - 2) {
        addTablePuddle(d.x, floorY - 2 - Math.random() * 6, d.color, d.spec, d.r * 2.2, d.isToxic);
        sauceDrips.splice(i, 1);
      }
    }

    for (let i = splashes.length - 1; i >= 0; i--) {
      const s = splashes[i];
      s.vy += 450 * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.life -= dt * 1.45;
      if (s.y >= floorY - 2) {
        addTablePuddle(s.x, floorY - 2 - Math.random() * 8, s.color, s.spec, s.r * 1.8, s.isToxic);
        splashes.splice(i, 1);
        continue;
      }
      if (s.life <= 0) splashes.splice(i, 1);
    }

    for (let i = tablePuddles.length - 1; i >= 0; i--) {
      tablePuddles[i].life -= dt * 0.16;
      if (tablePuddles[i].life <= 0) tablePuddles.splice(i, 1);
    }
  }

  function addTablePuddle(x, y, color, spec, rx, isToxic = false) {
    tablePuddles.push({
      x: Math.max(16, Math.min(stageW - 16, x)),
      y,
      rx: Math.min(24, rx),
      ry: Math.min(8, rx * 0.34),
      color, spec, isToxic, life: 1.0
    });
    if (tablePuddles.length > 22) tablePuddles.shift();
  }

  // Fast bilinear sampler of any 96x96 Float32 field onto 180x180 high-res shading grid -> razor-sharp silky 3D liquid!
  function sampleFieldBilinear(arr, fx, fy) {
    if (fx < 0 || fy < 0 || fx >= SIM_N - 1 || fy >= SIM_N - 1) return 0;
    const x0 = fx | 0;
    const y0 = fy | 0;
    const tx = fx - x0;
    const ty = fy - y0;
    const idx = y0 * SIM_N + x0;
    const v00 = arr[idx];
    const v10 = arr[idx + 1];
    const v01 = arr[idx + SIM_N];
    const v11 = arr[idx + SIM_N + 1];
    const top = v00 + (v10 - v00) * tx;
    const bot = v01 + (v11 - v01) * tx;
    return top + (bot - top) * ty;
  }

  // HIGH-RES 180x180 VOLUMETRIC 3D MENISCUS + CAST-SHADOW LIQUID SHADER!
  // Sauce visibly sits PHYSICALLY ON TOP of the chip with a crisp rounded surface-tension lip,
  // realistic drop-shadow cast onto the chip underneath, studio specular rim beads & rich thickness!
  function renderSauceBuffer(flavor) {
    sauceBufCtx.clearRect(0, 0, BUF_S, BUF_S);
    if (sauceMassTotal < 0.08) return;

    const dst = sauceOutImg.data;
    const [mR, mG, mB] = hexToRgb(flavor.colorMain);
    const [dR, dG, dB] = hexToRgb(flavor.colorDark);
    const [sR, sG, sB] = hexToRgb(flavor.colorSpec);

    // Top-left-front studio key light + Blinn-Phong half-vector
    const lxDir = -0.50, lyDir = -0.64, lzDir = 0.58;
    const hx = lxDir, hy = lyDir, hz = lzDir + 1.0;
    const hInv = 1 / Math.sqrt(hx * hx + hy * hy + hz * hz);
    const hnx = hx * hInv, hny = hy * hInv, hnz = hz * hInv;

    const visc = flavor.viscosity;
    const opac = flavor.opacity;
    const isCreamy = opac >= 0.86;
    const specPow = flavor.specPow;
    const specInt = flavor.specInt * (state.hdrEnabled ? 1.32 : 1.0);

    // Crisp surface-tension contact-line threshold (ZERO hazy watercolor halo!)
    const hThresh = 0.085 + visc * 0.055;
    const hAntiAlias = 0.024;
    const meniscusGain = 2.6 + visc * 2.2;
    const toSim = (SIM_N - 1) / (SHADE_N - 1);
    const shDx = 1.45 + visc * 0.75; // Cast shadow offset opposite top-left key light!
    const shDy = 1.75 + visc * 0.85;

    for (let y = 0; y < SHADE_N; y++) {
      const fy = y * toSim;
      const iy = Math.min(SIM_N - 1, Math.max(0, Math.round(fy)));
      const simRow = iy * SIM_N;
      const rowOff = y * SHADE_N * 4;

      for (let x = 0; x < SHADE_N; x++) {
        const o = rowOff + x * 4;
        const fx = x * toSim;
        const ix = Math.min(SIM_N - 1, Math.max(0, Math.round(fx)));
        const si = simRow + ix;

        if (!simMask[si]) {
          dst[o + 3] = 0;
          continue;
        }

        const h = sampleFieldBilinear(sauceH, fx, fy);

        // PASS A: Real 3D cast drop-shadow & contact ambient occlusion on the chip RIGHT UNDERNEATH thick sauce!
        if (h < hThresh) {
          const hFar = sampleFieldBilinear(sauceH, fx - shDx, fy - shDy);
          const hNear = sampleFieldBilinear(sauceH, fx - shDx * 0.52, fy - shDy * 0.52);
          if (hFar > hThresh || hNear > hThresh) {
            const covFar = Math.min(1, Math.max(0, (hFar - hThresh) / 0.14));
            const covNear = Math.min(1, Math.max(0, (hNear - hThresh) / 0.10));
            const shStrength = (0.30 + visc * 0.34) * (covFar * 0.55 + covNear * 0.65);
            dst[o]     = 26;
            dst[o + 1] = 10;
            dst[o + 2] = 2;
            dst[o + 3] = Math.min(165, (shStrength * 255) | 0);
          } else {
            dst[o + 3] = 0;
          }
          continue;
        }

        // PASS B: Crisp anti-aliased liquid edge + plump rounded 3D meniscus dome!
        const overH = h - hThresh;
        const edgeCov = overH < hAntiAlias ? overH / hAntiAlias : 1.0;

        // Square-root dome height creates an authentic rounded convex liquid meniscus lip at the contact line!
        const step = 0.65;
        const hL = sampleFieldBilinear(sauceH, fx - step, fy);
        const hR = sampleFieldBilinear(sauceH, fx + step, fy);
        const hU = sampleFieldBilinear(sauceH, fx, fy - step);
        const hD = sampleFieldBilinear(sauceH, fx, fy + step);
        const domL = hL > hThresh ? Math.sqrt(hL - hThresh) : 0;
        const domR = hR > hThresh ? Math.sqrt(hR - hThresh) : 0;
        const domU = hU > hThresh ? Math.sqrt(hU - hThresh) : 0;
        const domD = hD > hThresh ? Math.sqrt(hD - hThresh) : 0;

        const dhx = (domR - domL) * meniscusGain;
        const dhy = (domD - domU) * meniscusGain;

        // Bilinearly interpolated underlying 3D chip normals -> 100% smooth silky ridges with ZERO pixel blocks!
        const cNX = sampleFieldBilinear(simNX, fx, fy);
        const cNY = sampleFieldBilinear(simNY, fx, fy);
        const cNZ = sampleFieldBilinear(simNZ, fx, fy);

        const chipW = isCreamy ? (0.18 + 0.20 / (1 + overH * 2.5)) : (0.30 + 0.44 / (1 + overH * 1.8));
        let nx = cNX * chipW - dhx;
        let ny = cNY * chipW - dhy;
        let nz = Math.max(0.26, cNZ * 0.68 + 0.32);
        const nInv = 1 / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1);
        nx *= nInv;
        ny *= nInv;
        nz *= nInv;

        // Curved outer chip silhouette wrap-around darkening
        const rimPx = sampleFieldBilinear(simRimPx, fx, fy);
        const wrapRim = Math.min(1, rimPx / 6.5);
        const rimWrapDark = 0.74 + 0.26 * Math.sqrt(wrapRim);

        // Volumetric 3D diffuse shading: bright sunlit top-left crests -> sculpted rich underside shadow!
        const ndotl = Math.max(0, nx * lxDir + ny * lyDir + nz * lzDir);
        const rimFill = Math.max(0, -nx * 0.35 + ny * 0.55 + nz * 0.35) * 0.16;
        const depthRich = Math.min(1, overH / (flavor.maxThickness * 1.05));
        const bodyLit = Math.min(1, Math.max(0, (0.32 + ndotl * 0.74 + rimFill) * rimWrapDark * (1 - depthRich * (isCreamy ? 0.06 : 0.24))));

        let r = dR + (mR - dR) * bodyLit;
        let g = dG + (mG - dG) * bodyLit;
        let b = dB + (mB - dB) * bodyLit;

        // Crisp liquid-surface studio specular (tight wet highlight + soft curved dome sheen + rim bead glint!)
        const ndoth = Math.max(0, nx * hnx + ny * hny + nz * hnz);
        const tightSpec = Math.pow(ndoth, specPow) * specInt * 1.25;
        const broadWet = Math.pow(ndoth, 8) * 0.24 * specInt;
        const rimFactor = Math.min(1, overH / 0.26);
        const meniscusGlint = (rimFactor < 0.95 && ndotl > 0.56) ? Math.pow((ndotl - 0.56) / 0.44, 1.9) * (1 - rimFactor * 0.65) * 0.72 * specInt : 0;
        const fresnel = Math.pow(Math.max(0, 1 - nz), 2.6) * 0.22 * specInt;
        const totalSpec = Math.min(1.0, tightSpec + broadWet + meniscusGlint + fresnel);

        if (totalSpec > 0.015) {
          r += (255 - r) * totalSpec * 0.72 + (sR - r) * totalSpec * 0.28;
          g += (255 - g) * totalSpec * 0.72 + (sG - g) * totalSpec * 0.28;
          b += (255 - b) * totalSpec * 0.72 + (sB - b) * totalSpec * 0.28;
        }

        // Solid physical liquid opacity (creamy sauces sit OPAQUELY on top; glossy Chili/BBQ stay richly jewel-translucent!)
        let baseAlpha;
        if (isCreamy) {
          baseAlpha = 0.94 + 0.05 * Math.min(1, overH * 2.5);
        } else {
          const tau = (0.38 + overH * 2.4) * (0.68 + opac * 1.35);
          baseAlpha = Math.min(0.96, (1 - Math.exp(-tau * 1.45)) * 0.94 + totalSpec * 0.28);
        }

        const finalAlpha = Math.min(0.99, baseAlpha) * edgeCov;
        dst[o]     = Math.min(255, Math.max(0, r | 0));
        dst[o + 1] = Math.min(255, Math.max(0, g | 0));
        dst[o + 2] = Math.min(255, Math.max(0, b | 0));
        dst[o + 3] = Math.min(255, Math.max(0, (finalAlpha * 255) | 0));
      }
    }

    sauceOutCtx.putImageData(sauceOutImg, 0, 0);

    // Smoothly upscale shaded 3D liquid film onto 360x360 sauceBuf + draw advected floating spices/herbs!
    sauceBufCtx.save();
    sauceBufCtx.imageSmoothingEnabled = true;
    sauceBufCtx.imageSmoothingQuality = 'high';
    sauceBufCtx.drawImage(sauceOutBuf, 0, 0, BUF_S, BUF_S);

    for (let i = 0; i < sauceFlecks.length; i++) {
      const f = sauceFlecks[i];
      const sx = (f.lx + 0.5) * BUF_S;
      const sy = (f.ly + 0.5) * BUF_S;
      sauceBufCtx.save();
      sauceBufCtx.translate(sx, sy);
      sauceBufCtx.rotate(f.rot);
      sauceBufCtx.fillStyle = 'rgba(32, 6, 0, 0.30)';
      sauceBufCtx.beginPath();
      sauceBufCtx.ellipse(0.8, 0.9, 2.8, 1.4, 0, 0, Math.PI * 2);
      sauceBufCtx.fill();
      sauceBufCtx.fillStyle = flavor.fleckColor;
      sauceBufCtx.beginPath();
      sauceBufCtx.ellipse(0, 0, 2.8, 1.4, 0, 0, Math.PI * 2);
      sauceBufCtx.fill();
      sauceBufCtx.restore();
    }
    sauceBufCtx.restore();

    // Clip strictly to live intact chip alpha (including freshly snapped-off outer bites!)
    sauceBufCtx.save();
    sauceBufCtx.globalCompositeOperation = 'destination-in';
    sauceBufCtx.drawImage(chipBuf, 0, 0);
    sauceBufCtx.restore();
  }

  // Draw unified Chip + Cracks + Conformal 3D Sauce with seamless gravitational wing droop when soggy!
  function drawHeroChipComposite(nowSec, flavor, overdrive, chipDrawX, chipDrawY, curScale) {
    const hasSauce = !!(flavor && sauceMassTotal > 0.08);
    // On iOS/mobile, draw from immutable GPU HTMLImageElement snapshot whenever intact/baked so
    // renderFrame() executes ZERO mutable canvas->canvas GPUProcess sync barriers!
    let srcChipBuf = (isTouchMobile && chipSnapReady && chipSnapImg.complete && chipSnapImg.naturalWidth) ? chipSnapImg : chipBuf;
    if (hasSauce) {
      if (sauceBufDirty) {
        renderSauceBuffer(flavor);
        sauceBufDirty = false;
      }
      compositeChipCtx.clearRect(0, 0, BUF_S, BUF_S);
      compositeChipCtx.globalCompositeOperation = 'source-over';
      compositeChipCtx.drawImage(chipBuf, 0, 0);
      compositeChipCtx.drawImage(sauceBuf, 0, 0);
      srcChipBuf = compositeChipBuf;
      HdrFxLayer.markChipTextureDirty();
    }

    ctx.save();
    ctx.translate(chipDrawX, chipDrawY);
    ctx.rotate(phys.rot);
    ctx.scale(curScale, curScale);

    // Fast selective outer rim glow via pre-baked sprite (ZERO expensive per-frame ctx.shadowBlur!)
    if (overdrive || comboCount >= 25 || chipState.variant === 'golden') {
      const auraSpr = overdrive ? fxSprites.glowGreen : fxSprites.glowGold;
      const auraR = chipSize * (overdrive ? 0.68 : 0.62);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = overdrive ? 0.46 : (chipState.variant === 'golden' ? 0.42 : 0.28);
      ctx.drawImage(auraSpr, -auraR, -auraR, auraR * 2, auraR * 2);
      ctx.restore();
    }

    const droopAmt = Math.max(0, (chipState.sogginess - 0.22) / 0.78);
    if (droopAmt < 0.02) {
      ctx.drawImage(srcChipBuf, -chipSize * 0.5, -chipSize * 0.5, chipSize, chipSize);
    } else {
      // STRIPE-FREE smooth flexible gravitational wing droop!
      droopedChipCtx.clearRect(0, 0, BUF_S, BUF_S + DROOP_PAD * 2);
      const slices = perfState.lite ? 28 : 48;
      const srcW = BUF_S / slices;
      const squashY = 1 - droopAmt * 0.05;
      const topPad = DROOP_PAD + BUF_S * (1 - squashY) * 0.5;
      for (let i = 0; i < slices; i++) {
        const lx = (i + 0.5) / slices - 0.5;
        const dy = getDroopOffsetY(lx, nowSec) * BUF_S;
        const sx = i * srcW;
        const padS = i < slices - 1 ? 1.2 : 0;
        droopedChipCtx.drawImage(
          srcChipBuf,
          sx, 0, srcW + padS, BUF_S,
          sx, topPad + dy, srcW + padS, BUF_S * squashY
        );
      }
      const dstH = chipSize * ((BUF_S + DROOP_PAD * 2) / BUF_S);
      const dstPad = chipSize * (DROOP_PAD / BUF_S);
      ctx.drawImage(droopedChipBuf, -chipSize * 0.5, -chipSize * 0.5 - dstPad, chipSize, dstH);
    }

    if (phys.flash > 0.02) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = phys.flash * 0.22;
      ctx.drawImage(droopAmt >= 0.02 ? droopedChipBuf : chipBuf, -chipSize * 0.5, -chipSize * 0.5 - (droopAmt >= 0.02 ? chipSize * (DROOP_PAD / BUF_S) : 0), chipSize, droopAmt >= 0.02 ? chipSize * ((BUF_S + DROOP_PAD * 2) / BUF_S) : chipSize);
    }
    ctx.restore();
  }

  // Draw stretching viscous pendant drops glued smoothly to the lower curved (and drooping!) chip rim!
  function drawPendantDrops(nowSec, chipDrawX, chipDrawY, curScale) {
    if (pendantDrops.length === 0 || chipState.shattering) return;
    const cosR = Math.cos(phys.rot), sinR = Math.sin(phys.rot);

    ctx.save();
    for (let i = 0; i < pendantDrops.length; i++) {
      const pd = pendantDrops[i];
      const droopY = getDroopOffsetY(pd.lx, nowSec);
      const rx = pd.lx * chipSize * curScale;
      const ry = (pd.ly + droopY) * chipSize * curScale;
      const ax = chipDrawX + rx * cosR - ry * sinR;
      const ay = chipDrawY + rx * sinR + ry * cosR;

      const neck = Math.max(4.5, pd.neckLen * curScale);
      const r = pd.radius * curScale;
      const bx = ax + pd.sway;
      const by = ay + neck;
      const anchorW = r * 1.35;
      const pinchW = Math.max(1.1, r * (0.56 - (pd.neckLen / pd.maxNeck) * 0.34));

      const grad = ctx.createLinearGradient(ax - r, ay, bx + r, by + r);
      grad.addColorStop(0, pd.dark);
      grad.addColorStop(0.45, pd.color);
      grad.addColorStop(1, pd.dark);

      ctx.fillStyle = grad;
      ctx.beginPath();
      // Smooth curved meniscus tucked cleanly under the rim edge -> concave stretching neck -> plump glossy bulb!
      ctx.moveTo(ax - anchorW, ay - 4.0);
      ctx.bezierCurveTo(ax - anchorW * 0.65, ay + neck * 0.25, bx - pinchW, ay + neck * 0.58, bx - r, by);
      ctx.arc(bx, by, r, Math.PI, 0, true);
      ctx.bezierCurveTo(bx + pinchW, ay + neck * 0.58, ax + anchorW * 0.65, ay + neck * 0.25, ax + anchorW, ay - 4.0);
      ctx.closePath();
      ctx.fill();

      // Studio specular catch-light on bulb
      ctx.fillStyle = pd.spec;
      ctx.globalAlpha = 0.66;
      ctx.beginPath();
      ctx.ellipse(bx - r * 0.28, by - r * 0.10, r * 0.26, r * 0.44, -0.25, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  // Viscosity-adapted gentle overhead pouring stream that melts seamlessly into the chip's upper glaze!
  function drawDynamicSaucePhysics(nowSec, flavor, chipDrawX, chipDrawY, curScale) {
    // 1. Draw stretching pendant drops hanging off the curved lower rim!
    drawPendantDrops(nowSec, chipDrawX, chipDrawY, curScale);

    const streamTopY = -2;
    const floorY = stageH - 12;
    const hitChip = !chipState.shattering && liveGridReady;
    const droopAtPour = hitChip ? getDroopOffsetY(pourTargetLX, nowSec) : 0;
    const cosR = Math.cos(phys.rot), sinR = Math.sin(phys.rot);
    const rx = pourTargetLX * chipSize * curScale;
    const ry = (pourTargetLY + droopAtPour) * chipSize * curScale;
    const swayX = Math.sin(nowSec * (2.6 - flavor.viscosity * 1.1)) * (2.0 + flavor.viscosity * 2.5);

    const impactX = hitChip ? (chipDrawX + rx * cosR - ry * sinR + swayX) : chipCX;
    const impactY = hitChip ? (chipDrawY + rx * sinR + ry * cosR) : floorY;

    const visc = flavor.viscosity;
    const sw = flavor.streamW;
    const flowSpd = 1.45 - visc * 0.85;
    const wobble = Math.sin(nowSec * (4.4 - visc * 2.0)) * (1.4 + visc * 2.2);
    const wobble2 = Math.cos(nowSec * (3.0 - visc * 1.1)) * (1.1 + visc * 2.6);

    // Narrow sleek stream for runny Chili; lush velvety flaring ribbon for thick Cheese / Sour Cream / Wasabi!
    const topHalfW = 10.5 * sw;
    const midHalfW = (3.4 + Math.sin(nowSec * 5.0 * flowSpd) * 0.42) * sw;
    const botHalfW = (hitChip ? 9.8 : 5.4) * sw;
    const midY = (streamTopY + impactY) * 0.56;
    const topX = chipCX + (pourTargetLX * chipSize * 0.35);

    ctx.save();

    const fCache = getFlavorRenderCache(flavor);

    // Main silky viscosity-shaped pouring stream flaring smoothly onto the upper chip crown
    const sGrad = ctx.createLinearGradient(impactX - topHalfW, streamTopY, impactX + topHalfW, streamTopY);
    sGrad.addColorStop(0, fCache.edgeCol);
    sGrad.addColorStop(0.24, flavor.colorMain);
    sGrad.addColorStop(0.50, flavor.colorSpec);
    sGrad.addColorStop(0.78, flavor.colorMain);
    sGrad.addColorStop(1, fCache.edgeCol);

    ctx.globalAlpha = 0.80 + flavor.opacity * 0.18;
    ctx.beginPath();
    ctx.moveTo(topX - topHalfW, streamTopY);
    ctx.bezierCurveTo(
      topX - midHalfW * 1.18 + wobble, midY * 0.48,
      impactX - midHalfW * 0.90 + wobble2, impactY - 32,
      impactX - botHalfW * 0.88, impactY + 2
    );
    ctx.quadraticCurveTo(impactX, impactY + 6 + visc * 2, impactX + botHalfW * 0.88, impactY + 2);
    ctx.bezierCurveTo(
      impactX + midHalfW * 0.90 + wobble2, impactY - 32,
      topX + midHalfW * 1.18 + wobble, midY * 0.48,
      topX + topHalfW, streamTopY
    );
    ctx.closePath();
    ctx.fillStyle = sGrad;
    ctx.fill();
    ctx.globalAlpha = 1;

    // Seamless pre-baked landing cushion (ZERO per-frame createRadialGradient!)
    if (hitChip) {
      const mRad = (13 + visc * 7) * sw * curScale;
      ctx.save();
      ctx.translate(impactX, impactY + 3);
      ctx.rotate(phys.rot);
      ctx.drawImage(fCache.cushionSpr, -mRad, -mRad * 0.56, mRad * 2, mRad * 1.12);
      ctx.restore();
    }

    // Soft glossy specular thread along stream (subtler on creamy/paste sauces, crisp on Chili/BBQ)
    ctx.beginPath();
    ctx.moveTo(topX - 1.9 * sw + wobble * 0.2, streamTopY + 5);
    ctx.bezierCurveTo(
      topX - 1.3 * sw + wobble * 0.4, midY * 0.55,
      impactX - 1.1 * sw + wobble2 * 0.4, impactY - 32,
      impactX - 1.6 * sw, impactY - 4
    );
    ctx.strokeStyle = fCache.specStroke;
    ctx.lineWidth = 1.1 + sw * 0.55;
    ctx.lineCap = 'round';
    ctx.stroke();

    // Falling spice/herb flecks moving at viscosity-accurate speed inside stream!
    ctx.fillStyle = flavor.fleckColor;
    for (let i = 0; i < 3; i++) {
      const prog = ((nowSec * (0.34 + flowSpd * 0.50) + i * 0.33) % 1);
      const sy = streamTopY + 10 + prog * (impactY - streamTopY - 14);
      const sx = topX + (impactX - topX) * prog + Math.sin(prog * 5 + i) * (1.1 * sw);
      ctx.beginPath();
      ctx.ellipse(sx, sy, 1.2, 2.1, 0.12, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  function drawToxicitySurfaceFX(nowSec, chipDrawX, chipDrawY, curScale) {
    if (chipState.shattering) return;

    if (surfaceToxBlobs.length > 0) {
      ctx.save();
      ctx.translate(chipDrawX, chipDrawY);
      ctx.rotate(phys.rot);
      ctx.scale(curScale, curScale);
      for (const tb of surfaceToxBlobs) {
        if (!isOnLiveChip(tb.lx, tb.ly)) continue;
        const bx = tb.lx * chipSize;
        const by = (tb.ly + getDroopOffsetY(tb.lx, nowSec)) * chipSize;
        const br = tb.r * chipSize * 0.65 * (0.85 + 0.22 * Math.sin(tb.bubblePhase));
        ctx.drawImage(fxSprites.toxBubble, bx - br, by - br, br * 2, br * 2);
      }
      ctx.restore();
    }

    if (toxArcs.length > 0) {
      ctx.save();
      ctx.translate(chipDrawX, chipDrawY);
      ctx.scale(curScale, curScale);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (const a of toxArcs) {
        const x0 = a.sx * chipSize, y0 = a.sy * chipSize;
        const x1 = a.ex * chipSize, y1 = a.ey * chipSize;
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        for (let s = 1; s < 4; s++) {
          const t = s / 4;
          ctx.lineTo(
            x0 + (x1 - x0) * t + (Math.random() - 0.5) * 18,
            y0 + (y1 - y0) * t + (Math.random() - 0.5) * 18
          );
        }
        ctx.lineTo(x1, y1);
        // Fast dual-stroke luminous plasma glow (ZERO shadowBlur & ZERO iOS Metal render-pass flush!)
        if (!isTouchMobile) ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = a.life * 0.42;
        ctx.strokeStyle = '#38ff5a';
        ctx.lineWidth = 7.0;
        ctx.stroke();
        if (!isTouchMobile) ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = a.life;
        ctx.strokeStyle = '#d4ffd0';
        ctx.lineWidth = 2.0;
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  /* ---- Draw Glossy Interactive Spice Bubbles on Sauced Chips! ---- */
  function drawSpiceBubbles(nowSec, chipDrawX, chipDrawY, curScale) {
    if (spiceBubbles.length === 0 || chipState.shattering || chipState.dissolving || chipState.flicking) return;

    ctx.save();
    for (let i = 0; i < spiceBubbles.length; i++) {
      const b = spiceBubbles[i];
      const pos = getSpiceBubbleScreenPos(b, chipDrawX, chipDrawY, curScale, nowSec);
      const pulse = 1 + Math.sin(nowSec * 5.2 + b.phase) * 0.08;
      const fadeOut = b.age > b.maxAge - 0.8 ? Math.max(0, (b.maxAge - b.age) / 0.8) : 1;
      const rad = b.r * b.grow * pulse * curScale;
      if (rad < 2) continue;

      ctx.save();
      ctx.globalAlpha = fadeOut;

      // Subtle inviting golden-amber outer pulse ring
      const ringP = (nowSec * 1.4 + b.phase) % 1;
      ctx.strokeStyle = `rgba(255, 224, 114, ${((1 - ringP) * 0.65).toFixed(2)})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, rad * (1.05 + ringP * 0.55), 0, Math.PI * 2);
      ctx.stroke();

      // Soft warm drop shadow right under the elevated spice bubble
      ctx.fillStyle = 'rgba(32, 8, 0, 0.34)';
      ctx.beginPath();
      ctx.ellipse(pos.x + 2, pos.y + 3, rad * 0.96, rad * 0.82, 0, 0, Math.PI * 2);
      ctx.fill();

      // Glossy translucent inflated spice-oil dome
      const bg = ctx.createRadialGradient(pos.x - rad * 0.32, pos.y - rad * 0.32, rad * 0.08, pos.x, pos.y, rad);
      bg.addColorStop(0, 'rgba(255, 250, 226, 0.92)');
      bg.addColorStop(0.32, b.spec);
      bg.addColorStop(0.68, b.color);
      bg.addColorStop(1, b.dark);
      ctx.globalAlpha = fadeOut * 0.88;
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, rad, 0, Math.PI * 2);
      ctx.fill();

      // Swirling suspended spice grains inside the translucent bubble (zero per-frame array allocation!)
      ctx.globalAlpha = fadeOut * 0.92;
      for (let k = 0; k < 5; k++) {
        const a = nowSec * 1.6 + b.phase + k * 1.25;
        const d = rad * (0.22 + (k % 2) * 0.28);
        ctx.fillStyle = k === 0 ? '#ff3b14' : (k === 1 ? '#ffe169' : (k === 2 ? '#2ec43c' : (k === 3 ? b.fleck : '#ff9c1a')));
        ctx.beginPath();
        ctx.ellipse(pos.x + Math.cos(a) * d, pos.y + Math.sin(a) * d * 0.85, 1.9, 1.2, a, 0, Math.PI * 2);
        ctx.fill();
      }

      // Natural wet liquid-glass bubble rim (subtle dark base meniscus + crisp curved top-left Fresnel sheen!)
      ctx.strokeStyle = 'rgba(255, 248, 214, 0.42)';
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, rad, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(255, 255, 240, 0.88)';
      ctx.lineWidth = 1.8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, rad * 0.84, Math.PI * 1.08, Math.PI * 1.48);
      ctx.stroke();

      ctx.fillStyle = 'rgba(255, 255, 248, 0.90)';
      ctx.beginPath();
      ctx.ellipse(pos.x - rad * 0.34, pos.y - rad * 0.34, rad * 0.26, rad * 0.13, -0.75, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }
    ctx.restore();
  }

  let lastCoinsDomStr = '';
  const elCoinsDisp = document.getElementById('coins-display');

  // ==================== REAL-TIME PERFORMANCE TELEMETRY HUD & 60/120 FPS PACER ====================
  const elPerfHud = document.getElementById('perf-hud');
  const elPerfFpsVal = document.getElementById('perf-fps-val');
  const elPerfHzTag = document.getElementById('perf-hz-tag');
  const elPerfLoadTxt = document.getElementById('perf-load-txt');
  const elPerfLoadFill = document.getElementById('perf-load-fill');
  const elPerfResLine = document.getElementById('perf-res-line');
  const perfGraphCanvas = document.getElementById('perf-hud-graph');
  const perfGraphCtx = perfGraphCanvas ? perfGraphCanvas.getContext('2d') : null;
  const perfGraphGrads = (() => {
    if (!perfGraphCtx || !perfGraphCanvas) return {};
    const gh = perfGraphCanvas.height;
    const mk = (c) => {
      const g = perfGraphCtx.createLinearGradient(0, 0, 0, gh);
      g.addColorStop(0, c);
      g.addColorStop(1, 'rgba(0, 0, 0, 0)');
      return g;
    };
    return {
      good: mk('rgba(92, 255, 134, 0.34)'),
      warn: mk('rgba(255, 212, 74, 0.32)'),
      bad: mk('rgba(255, 102, 82, 0.34)')
    };
  })();

  const perfTelemetry = {
    lastRenderMs: 0,
    frameTimes: [],
    fpsHistory: [],
    maxSamples: 42,
    emaWorkMs: 2.2,
    measuredFps: 60,
    loadPct: 12,
    lastUiUpdateMs: 0,
    lastSampleMs: 0
  };

  function drawPerfHudGraph() {
    if (!perfGraphCtx || !perfGraphCanvas) return;
    const gw = perfGraphCanvas.width;
    const gh = perfGraphCanvas.height;
    perfGraphCtx.clearRect(0, 0, gw, gh);

    const maxScale = state.targetFps === 60 ? 75 : 132;
    const y60 = gh - (60 / maxScale) * (gh - 8) - 4;
    const y120 = gh - (120 / maxScale) * (gh - 8) - 4;

    // Crisp horizontal reference guides (60 FPS & 120 FPS)
    perfGraphCtx.save();
    perfGraphCtx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    perfGraphCtx.lineWidth = 1;
    perfGraphCtx.setLineDash([4, 4]);
    perfGraphCtx.beginPath();
    perfGraphCtx.moveTo(0, y60);
    perfGraphCtx.lineTo(gw, y60);
    if (state.targetFps === 120) {
      perfGraphCtx.moveTo(0, y120);
      perfGraphCtx.lineTo(gw, y120);
    }
    perfGraphCtx.stroke();
    perfGraphCtx.setLineDash([]);

    perfGraphCtx.font = '700 13px -apple-system, BlinkMacSystemFont, sans-serif';
    perfGraphCtx.fillStyle = 'rgba(255, 255, 255, 0.42)';
    perfGraphCtx.fillText('60', 4, Math.max(12, y60 - 2));
    if (state.targetFps === 120) {
      perfGraphCtx.fillText('120', 4, Math.max(12, y120 + 11));
    }

    const hist = perfTelemetry.fpsHistory;
    if (hist.length > 0) {
      const stepX = gw / Math.max(1, perfTelemetry.maxSamples - 1);
      const startIdx = Math.max(0, perfTelemetry.maxSamples - hist.length);
      const latestFps = hist[hist.length - 1];
      const goodThresh = state.targetFps === 120 ? 92 : 52;
      const warnThresh = state.targetFps === 120 ? 54 : 36;
      const lineCol = latestFps >= goodThresh ? '#6aff8e' : (latestFps >= warnThresh ? '#ffd54f' : '#ff6b57');
      const fillGrad = latestFps >= goodThresh ? perfGraphGrads.good : (latestFps >= warnThresh ? perfGraphGrads.warn : perfGraphGrads.bad);

      perfGraphCtx.beginPath();
      for (let i = 0; i < hist.length; i++) {
        const x = (startIdx + i) * stepX;
        const clamped = Math.max(0, Math.min(maxScale, hist[i]));
        const y = gh - (clamped / maxScale) * (gh - 8) - 4;
        if (i === 0) perfGraphCtx.moveTo(x, y);
        else perfGraphCtx.lineTo(x, y);
      }

      // Soft translucent area under curve (cached gradient -> 0 per-frame allocations!)
      const lastX = (startIdx + hist.length - 1) * stepX;
      const firstX = startIdx * stepX;
      perfGraphCtx.save();
      perfGraphCtx.lineTo(lastX, gh);
      perfGraphCtx.lineTo(firstX, gh);
      perfGraphCtx.closePath();
      perfGraphCtx.fillStyle = fillGrad || 'rgba(92, 255, 134, 0.25)';
      perfGraphCtx.fill();
      perfGraphCtx.restore();

      // Glowing crisp live FPS polyline
      perfGraphCtx.strokeStyle = lineCol;
      perfGraphCtx.lineWidth = 2.4;
      perfGraphCtx.lineJoin = 'round';
      perfGraphCtx.lineCap = 'round';
      perfGraphCtx.stroke();

      // Bright live right-edge dot
      const lastY = gh - (Math.max(0, Math.min(maxScale, latestFps)) / maxScale) * (gh - 8) - 4;
      perfGraphCtx.fillStyle = '#ffffff';
      perfGraphCtx.beginPath();
      perfGraphCtx.arc(lastX, lastY, 3.4, 0, Math.PI * 2);
      perfGraphCtx.fill();
    }
    perfGraphCtx.restore();
  }

  function renderPerfHudUI(forceDraw = false) {
    if (!elPerfHud || (!state.perfHudEnabled && !forceDraw)) return;
    const fps = perfTelemetry.measuredFps;
    const tgt = state.targetFps === 60 ? 60 : 120;
    const loadPct = perfTelemetry.loadPct;
    const workMs = perfTelemetry.emaWorkMs;

    if (elPerfFpsVal) {
      elPerfFpsVal.textContent = `${fps} FPS`;
      const goodT = tgt === 120 ? 92 : 52;
      const warnT = tgt === 120 ? 54 : 36;
      elPerfFpsVal.className = 'perf-fps-num' + (fps >= goodT ? '' : (fps >= warnT ? ' warn' : ' bad'));
    }
    if (elPerfHzTag) {
      elPerfHzTag.textContent = `${tgt} Hz`;
    }
    if (elPerfLoadTxt) {
      elPerfLoadTxt.textContent = `Рес: ${loadPct}% (${workMs.toFixed(1)}мс)`;
    }
    if (elPerfLoadFill) {
      elPerfLoadFill.style.width = `${Math.max(5, Math.min(100, loadPct))}%`;
      elPerfLoadFill.style.background = loadPct < 55
        ? 'linear-gradient(90deg, #5cff82, #a8ff6e)'
        : (loadPct < 82 ? 'linear-gradient(90deg, #ffd44d, #ff9624)' : 'linear-gradient(90deg, #ff6c4d, #ff2a40)');
    }
    if (elPerfResLine) {
      const memStr = (performance && performance.memory && performance.memory.usedJSHeapSize > 0)
        ? ` • ${Math.round(performance.memory.usedJSHeapSize / 1048576)}МБ`
        : '';
      const p3Str = (displayP3CanvasSupported || hwP3Display) ? 'P3 HDR' : 'HDR';
      elPerfResLine.textContent = `${deviceMetrics.cssW}×${deviceMetrics.cssH} (${deviceMetrics.physW}×${deviceMetrics.physH} @${deviceMetrics.dpr}x)${memStr} • ${p3Str}`;
    }
    drawPerfHudGraph();
  }

  function syncPerfHudVisibility() {
    const on = !!state.perfHudEnabled;
    if (elPerfHud) elPerfHud.classList.toggle('open', on);
    gameShell.classList.toggle('perf-hud-on', on);
    if (on) {
      syncDeviceViewport(true);
      if (perfTelemetry.fpsHistory.length === 0) {
        const initFps = perfTelemetry.measuredFps || (state.targetFps === 60 ? 60 : 120);
        perfTelemetry.fpsHistory.push(initFps);
      }
      renderPerfHudUI(true);
    }
  }

  function updatePerfTelemetry(nowMs, workMs) {
    perfTelemetry.emaWorkMs = perfTelemetry.emaWorkMs * 0.86 + workMs * 0.14;
    const ft = perfTelemetry.frameTimes;
    ft.push(nowMs);
    while (ft.length > 2 && (nowMs - ft[0]) > 520) ft.shift();
    if (ft.length >= 2) {
      const spanMs = nowMs - ft[0];
      if (spanMs > 40) {
        const rawFps = Math.round(((ft.length - 1) * 1000) / spanMs);
        perfTelemetry.measuredFps = Math.max(1, Math.min(240, rawFps));
      }
    }
    const effHz = Math.max(30, Math.min(state.targetFps === 60 ? 60 : 120, perfTelemetry.measuredFps || state.targetFps));
    const budgetMs = 1000 / effHz;
    const cpuLoadPct = Math.round((perfTelemetry.emaWorkMs / budgetMs) * 100);
    // If GPU/compositor drops real FPS below 55, reflect actual GPU-pressure load alongside main-thread ms!
    const gpuPressurePct = (perfTelemetry.measuredFps > 0 && perfTelemetry.measuredFps < 55)
      ? Math.round((1 - perfTelemetry.measuredFps / 60) * 100)
      : 0;
    perfTelemetry.loadPct = Math.max(1, Math.min(100, Math.max(cpuLoadPct, gpuPressurePct)));

    if (nowMs - perfTelemetry.lastSampleMs >= 65) {
      perfTelemetry.lastSampleMs = nowMs;
      perfTelemetry.fpsHistory.push(perfTelemetry.measuredFps);
      if (perfTelemetry.fpsHistory.length > perfTelemetry.maxSamples) {
        perfTelemetry.fpsHistory.shift();
      }
    }
    if (state.perfHudEnabled && (nowMs - perfTelemetry.lastUiUpdateMs >= 140)) {
      perfTelemetry.lastUiUpdateMs = nowMs;
      renderPerfHudUI(false);
    }
  }

  function renderFrame(nowMs) {
    if (document.hidden) {
      perfState.rafPaused = true;
      return;
    }

    // Genuine working 60 / 120 FPS refresh-rate pacer!
    // In 60 FPS mode: skips alternate vblanks on 120Hz ProMotion displays (15.6ms gate -> rock-solid 60 FPS!).
    // In 120 FPS mode: runs uncapped at full native ProMotion / 120Hz refresh rate!
    if (state.targetFps === 60 && perfTelemetry.lastRenderMs > 0 && (nowMs - perfTelemetry.lastRenderMs) < 15.6) {
      requestAnimationFrame(renderFrame);
      return;
    }
    perfTelemetry.lastRenderMs = nowMs;
    const frameWorkStart = performance.now();

    const rawDt = (nowMs - lastTick) / 1000;
    const dt = Math.min(0.05, Math.max(0.001, rawDt));
    lastTick = nowMs;
    const nowSec = nowMs * 0.001;

    // Live weak-hardware FPS watchdog (only active outside explicit Quality mode so Quality never auto-downgrades!)
    if (state.graphicsMode !== 'quality' && rawDt > 0 && rawDt < 0.25 && nowMs > 2000) {
      perfState.avgDt = perfState.avgDt * 0.90 + rawDt * 0.10;
      if (!perfState.lite && perfState.avgDt > 0.030) {
        perfState.slowFrames++;
        if (perfState.slowFrames > 45) {
          perfState.lite = true;
          gameShell.classList.add('perf-lite');
          resizeCanvas();
        }
      } else {
        perfState.slowFrames = Math.max(0, perfState.slowFrames - 1);
      }
    }

    stepSimulation(dt);

    // Skip heavy background canvas draws when opaque Splash OR a frosted full-screen Sheet covers gameplay!
    // Keeps Liquid Glass sheet backdrop-filter blurring a STATIC background at silky 120 FPS on iOS & macOS!
    const splashCoversGame = elSplashScreen && !elSplashScreen.classList.contains('hidden') && elSplashScreen.style.display !== 'none';
    const sheetCoversGame = activeTab !== 'game';
    if (splashCoversGame || sheetCoversGame) {
      if (nowMs - lastHudSync > 220) {
        lastHudSync = nowMs;
        if (splashCoversGame) syncSplashAppearance();
        else syncHudAndStatuses();
      }
      updatePerfTelemetry(nowMs, Math.max(0.05, performance.now() - frameWorkStart));
      requestAnimationFrame(renderFrame);
      return;
    }

    if (chipState.shattering || chipState.dissolving || chipState.flicking) {
      if (chipState.flicking) {
        chipState.flickX += chipState.flickVX * dt;
        chipState.flickY += chipState.flickVY * dt;
        chipState.flickVY += 420 * dt;
        chipState.flickRot += chipState.flickVRot * dt;
        chipState.flickLife = Math.max(0, chipState.flickLife - dt * 3.2);
      }
      if (chipState.dissolving) {
        chipBufDirty = true;
        if (Math.random() < dt * 14) {
          toxClouds.push({
            x: chipCX + (Math.random() - 0.5) * chipSize * 0.55,
            y: chipCY + (Math.random() - 0.5) * chipSize * 0.4,
            vx: (Math.random() - 0.5) * 26,
            vy: -(32 + Math.random() * 42),
            r: 12 + Math.random() * 14,
            life: 0.9,
            isOverdrive: true
          });
        }
      }
      if (Date.now() >= chipState.respawnAt) {
        resetChipIntegrity(true);
        Sound.playRespawn();
      }
    } else if (chipState.respawnProg < 1) {
      chipState.respawnProg = Math.min(1, chipState.respawnProg + dt * 3.0);
      if (chipState.respawnProg >= 0.66 && !chipState.respawnLanded) {
        chipState.respawnLanded = true;
        phys.scale = 0.87;
        phys.scaleVel = 2.6;
        phys.offYVel = 86;
        phys.rotVel += (chipState.respawnTilt || 0) * -4.2;
        ripples.push({
          x: chipCX,
          y: chipCY + chipSize * 0.06,
          r: 12,
          maxR: chipSize * 0.52,
          life: 0.9,
          decay: 2.8,
          isCrit: false,
          isToxic: isOverdriveActive(),
          isWave: true,
          rays: 0,
          rot: 0
        });
      }
    }

    // Soggy chip becomes softer, heavier & sluggishly rubbery instead of crisp rigid bounce!
    const sog = chipState.sogginess;
    const kScale = 195 - sog * 112;
    const dScale = 14 - sog * 5.2;
    const kRot = 155 - sog * 88;
    const dRot = 11 - sog * 3.5;

    phys.scaleVel += ((1 - phys.scale) * kScale - phys.scaleVel * dScale) * dt;
    phys.scale += phys.scaleVel * dt;
    if (!burntSwipe.active) {
      phys.rotVel += ((0 - phys.rot) * kRot - phys.rotVel * dRot) * dt;
      phys.rot += phys.rotVel * dt;
    }
    phys.offXVel += ((0 - phys.offX) * 150 - phys.offXVel * 12) * dt;
    phys.offX += phys.offXVel * dt;
    phys.offYVel += ((0 - phys.offY) * 150 - phys.offYVel * 12) * dt;
    phys.offY += phys.offYVel * dt;
    if (phys.flash > 0) phys.flash = Math.max(0, phys.flash - dt * 5);
    if (phys.soggyWave > 0) phys.soggyWave = Math.max(0, phys.soggyWave - dt * 2.4);

    // Overhead gravity drop-in when a fresh chip replaces a shattered/dissolved one!
    const rp = chipState.respawnProg;
    let elasticScale = 1;
    let dropOffset = 0;
    if (rp < 0.66) {
      const fallT = rp / 0.66;
      dropOffset = -(1 - fallT * fallT) * (chipCY + chipSize * 0.48);
      elasticScale = 0.88 + 0.12 * fallT;
      phys.rot = (chipState.respawnTilt || 0) * (1 - fallT);
    } else if (rp < 1) {
      const setT = (rp - 0.66) / 0.34;
      elasticScale = 1 + Math.sin(setT * Math.PI) * 0.04;
      dropOffset = 0;
    }

    const dmgRatio = 1 - chipState.hp / chipState.maxHp;
    const acidUrgent = isAcidModeActive() && chipState.acidCountdown > 0 && chipState.acidCountdown <= 2.8;
    const tremorMag = (!chipState.shattering && !chipState.flicking && (dmgRatio > 0.68 || acidUrgent)) ? 2.4 : 0;
    const tremorX = tremorMag ? (Math.random() - 0.5) * tremorMag : 0;
    const tremorY = tremorMag ? (Math.random() - 0.5) * tremorMag : 0;

    const flavor = getActiveFlavorObj();
    const overdrive = isOverdriveActive();
    const toxLvl = overdrive ? 1 : Math.max(getActiveToxinObj() ? 0.45 : 0, state.toxicity / 100);
    const bob = Math.sin(nowSec * 2.3) * 4.0;
    const chipDrawX = chipCX + phys.offX + burntSwipe.dragX + tremorX;
    const chipDrawY = chipCY + bob + phys.offY + burntSwipe.dragY + dropOffset + tremorY;
    const curScale = Math.max(0.05, phys.scale * elasticScale);

    stepFluids(dt, nowSec, flavor, chipDrawX, chipDrawY, curScale);

    // Step Spice Bubbles (spawn periodically on sauced chips!)
    if (flavor && !chipState.shattering && !chipState.dissolving && !chipState.flicking && chipState.variant !== 'burnt' && sauceMassTotal > 2.0) {
      spiceBubbleTimer -= dt;
      if (spiceBubbleTimer <= 0) {
        spawnSpiceBubble(false);
        spiceBubbleTimer = 3.8 + Math.random() * 2.4;
      }
    }
    for (let i = spiceBubbles.length - 1; i >= 0; i--) {
      const b = spiceBubbles[i];
      b.age += dt;
      b.grow = Math.min(1, b.grow + dt * 3.8);
      if (!flavor || b.age >= b.maxAge || !isOnLiveChip(b.lx, b.ly)) {
        spiceBubbles.splice(i, 1);
      }
    }

    // Step Acid Mode Corrosion Countdown!
    if (!chipState.shattering && !chipState.dissolving && !chipState.flicking) {
      if (isAcidModeActive()) {
        if (chipState.acidCountdown <= 0) {
          chipState.acidMaxCountdown = getAcidTimerDuration();
          chipState.acidCountdown = chipState.acidMaxCountdown;
        }
        chipState.acidCountdown -= dt;
        if (chipState.acidCountdown <= 0) {
          triggerAcidDissolve();
        }
      } else {
        chipState.acidCountdown = 0;
      }
    }

    // Step Burnt Chip Smoke & Golden Chip Orbiting Sparkles!
    if (chipState.variant === 'burnt' && !chipState.shattering && !chipState.flicking && !chipState.dissolving) {
      if (burntSmokes.length < 14 && Math.random() < dt * 9) {
        burntSmokes.push({
          x: chipDrawX + (Math.random() - 0.5) * chipSize * 0.42,
          y: chipDrawY + (Math.random() - 0.5) * chipSize * 0.28,
          vx: (Math.random() - 0.5) * 16,
          vy: -(24 + Math.random() * 28),
          r: 10 + Math.random() * 14,
          life: 1.0
        });
      }
    }
    for (let i = burntSmokes.length - 1; i >= 0; i--) {
      const sm = burntSmokes[i];
      sm.x += sm.vx * dt;
      sm.y += sm.vy * dt;
      sm.r += dt * 10;
      sm.life -= dt * 0.72;
      if (sm.life <= 0) burntSmokes.splice(i, 1);
    }

    if (chipState.variant === 'golden' && !chipState.shattering && !chipState.dissolving) {
      if (goldenGlints.length < 16 && Math.random() < dt * 14) {
        const ang = Math.random() * Math.PI * 2;
        const dist = chipSize * (0.14 + Math.random() * 0.34);
        goldenGlints.push({
          x: chipDrawX + Math.cos(ang) * dist,
          y: chipDrawY + Math.sin(ang) * dist * 0.85,
          sz: 4 + Math.random() * 6,
          life: 1.0,
          rot: Math.random() * Math.PI
        });
      }
    }
    for (let i = goldenGlints.length - 1; i >= 0; i--) {
      goldenGlints[i].life -= dt * 1.45;
      goldenGlints[i].y -= dt * 12;
      if (goldenGlints[i].life <= 0) goldenGlints.splice(i, 1);
    }

    // Avoid rebaking 360x360 chipBuf + IOSurface upload 6x/s on mobile during Overdrive (cracks already bake neon veins on hit!)
    const toxPulseDue = !isTouchMobile && !perfState.lite && chipState.cracks.length > 0 && toxLvl > 0.2 && (nowSec - lastToxCrackBake >= 0.45);
    if (chipBufDirty || toxPulseDue) {
      rebuildChipBuffer(nowSec);
      lastToxCrackBake = nowSec;
      sauceBufDirty = true;
    }

    ctx.clearRect(0, 0, stageW, stageH);

    // 120Hz physics-damped canvas micro screen-shake (ZERO DOM reflow & ZERO backdrop-filter re-blur!)
    let didShake = false;
    if (stageShakeMag > 0.15) {
      didShake = true;
      ctx.save();
      ctx.translate((Math.random() - 0.5) * 2 * stageShakeMag, (Math.random() - 0.5) * 1.4 * stageShakeMag);
      stageShakeMag *= Math.pow(0.80, dt * 60);
    } else {
      stageShakeMag = 0;
    }

    const loc = state.currentLocation || 'classic';
    const isNight = effectiveColorMode === 'dark';
    const lp = getSceneLightProfile();
    const comboBoost = Math.min(1, comboCount / 30);

    // 1. TIMED SCENE EVENTS (5-min/2-min Fireworks, Summer Leaves, Factory Gas & 10-Layer 3D Chili Canyon!)
    // Note: Volumetric light shafts now live on static GPU-composited <img id="vol-light-img"> -> ZERO full-screen canvas overdraw!
    if (loc === 'canyon' && typeof Canyon3D !== 'undefined' && Canyon3D.stepAndRender) {
      Canyon3D.stepAndRender(dt, nowSec);
    }
    stepAndDrawSkyEvents(dt, nowSec);

    // 1B. Selective Dynamic Spotlight & Scene Ambient Glow Halo (clamped inside stage top -> ZERO y=0 cut line!)
    {
      const rawGlowR = chipSize * (chipState.variant === 'golden' ? 0.94 : (0.80 + comboBoost * 0.14));
      const glowR = Math.max(80, Math.min(rawGlowR, Math.max(80, chipDrawY - 6)));
      let glowSpr = lp.glowSprite;
      let glowAlpha = (isNight ? 0.34 : 0.24) + comboBoost * 0.16;
      if (chipState.variant === 'golden' && !chipState.shattering) {
        glowSpr = fxSprites.glowGold;
        glowAlpha = 0.62;
      } else if (overdrive || chipState.dissolving) {
        glowSpr = fxSprites.glowGreen;
        glowAlpha = 0.56;
      } else if (flavor) {
        glowSpr = flavor.id === 'chili' ? fxSprites.glowRed : (flavor.id === 'wasabi' ? fxSprites.glowGreen : fxSprites.glowGold);
        glowAlpha = 0.38 + comboBoost * 0.16;
      }
      ctx.save();
      if (!isTouchMobile) ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = Math.min(0.86, glowAlpha * (isTouchMobile ? 0.72 : 1.06));
      drawSprSafe(ctx, glowSpr, chipDrawX - glowR, chipDrawY - glowR, glowR * 2, glowR * 2);

      // Living scene light pulses strictly contained within [y >= 16] so Safari/Chrome NEVER slice them flat at y=0!
      if (!isTouchMobile) {
        if (isNight && loc === 'summer') {
          const bPulse = 0.20 + 0.05 * Math.sin(nowSec * 2.2);
          ctx.globalAlpha = bPulse;
          drawSprSafe(ctx, fxSprites.glowWarm, stageW * 0.5 - 125, 22, 250, 148);
        } else if (loc === 'factory') {
          const rPulse = (isNight ? 0.30 : 0.20) + 0.07 * Math.sin(nowSec * 2.4);
          const fCy = Math.max(122, stageH * 0.30);
          const fRad = Math.min(108, fCy - 14);
          ctx.globalAlpha = rPulse;
          drawSprSafe(ctx, fxSprites.glowGreen, stageW - fRad * 0.95, fCy - fRad, fRad * 2, fRad * 2);
        } else if (loc === 'classic' && isNight) {
          const cPulse = 0.16 + 0.05 * Math.sin(nowSec * 2.6);
          ctx.globalAlpha = cPulse;
          drawSprSafe(ctx, fxSprites.glowWarm, chipCX - 125, 26, 250, 186);
        } else if (loc === 'winter' && sceneEvent.skyFlashes.length > 0) {
          const latestFl = sceneEvent.skyFlashes[sceneEvent.skyFlashes.length - 1];
          const fR = Math.min(chipSize * 0.80, Math.max(70, chipDrawY - 8));
          ctx.globalAlpha = latestFl.life * 0.22;
          drawSprSafe(ctx, latestFl.spr, chipDrawX - fR, chipDrawY - fR, fR * 2, fR * 2);
        }
      }
      ctx.restore();
    }

    // 2. PHYSICALLY GROUNDED SCENE SHADOW & SURFACE REFLECTION (Anchored directly ON tabletop/snow/steel!)
    // Placed right on the visible foreground tabletop plane above the integrity pill (zero mid-air floating!)
    const tableY = stageH - 28;
    if (!chipState.shattering && !chipState.flicking) {
      const disProg = chipState.demoFreezeDissolve != null
        ? chipState.demoFreezeDissolve
        : ((Date.now() - chipState.dissolveStartAt) / chipState.dissolveDuration);
      const disFade = chipState.dissolving ? Math.max(0, 1 - disProg) : 1;
      const remRatio = Math.sqrt(Math.max(0.28, livePixels / Math.max(1, liveBasePixels))) * disFade;

      // Height above tabletop drives realistic penumbra softness & umbra tightness!
      const heightFactor = Math.max(0.55, Math.min(1.25, 1.0 - (bob + phys.offY + dropOffset) / 68));
      const prof = CHIP_SHADOW_PROFILES[state.currentChip] || CHIP_SHADOW_PROFILES[0];
      const sx = chipCX + burntSwipe.dragX * 0.58 + phys.offX * 0.45 + lp.shadowShiftX + prof.xBias * chipSize;

      // 2A. Soft Wide Scene-Tinted Ambient Penumbra (feathered seamlessly into snow / wood / steel!)
      const penRX = chipSize * prof.rx * 1.46 * elasticScale * remRatio * (1.06 + (1 - heightFactor) * 0.18);
      const penRY = chipSize * prof.ry * 1.60 * elasticScale * remRatio;
      ctx.save();
      ctx.translate(sx, tableY);
      ctx.rotate(prof.rot * 0.30 + phys.rot * 0.16);
      ctx.globalAlpha = lp.shadowAlpha * 0.58 * heightFactor * disFade;
      ctx.drawImage(lp.shadowSprite, -penRX, -penRY, penRX * 2, penRY * 2);

      // 2B. Tighter Grounded Core Umbra right beneath chip center of mass (darkens on tap squash!)
      const coreRX = chipSize * prof.rx * 0.86 * elasticScale * remRatio * heightFactor;
      const coreRY = chipSize * prof.ry * 0.88 * elasticScale * remRatio * heightFactor;
      ctx.globalAlpha = lp.shadowAlpha * 0.72 * heightFactor * disFade;
      ctx.drawImage(lp.shadowSprite, -coreRX, -coreRY, coreRX * 2, coreRY * 2);
      ctx.restore();

      // 2C. Subtle Color-Bounce Reflection on Tabletop beneath Golden / Cheetos / Overdrive / Sauced chip!
      if (overdrive || chipState.variant === 'golden' || state.currentChip === 3 || flavor) {
        const bSpr = overdrive ? fxSprites.glowGreen : (flavor && flavor.id === 'chili' ? fxSprites.glowRed : fxSprites.glowWarm);
        const bAlpha = (overdrive ? 0.24 : (chipState.variant === 'golden' ? 0.22 : (state.currentChip === 3 ? 0.16 : 0.12))) * disFade;
        const bRX = penRX * 0.94;
        const bRY = penRY * 0.88;
        ctx.save();
        if (!isTouchMobile) ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = bAlpha * 0.85;
        drawSprSafe(ctx, bSpr, sx - bRX, tableY - bRY, bRX * 2, bRY * 2);
        ctx.restore();
      }

      // 2D. Subtle Brushed-Steel Specular Reflection on Factory Stainless-Steel Workbench (soft, grounded — no sharp pale oval!)
      if (!perfState.lite && lp.reflectAlpha >= 0.10) {
        const refChipBuf = (flavor && sauceMassTotal > 0.08) ? compositeChipBuf : chipBuf;
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, tableY - 6, stageW, stageH - (tableY - 6));
        ctx.clip();
        ctx.translate(sx, tableY + 5);
        ctx.scale(curScale * 0.82, -curScale * 0.14);
        ctx.rotate(-phys.rot * 0.3);
        ctx.globalAlpha = lp.reflectAlpha * 0.36 * disFade * heightFactor;
        ctx.drawImage(refChipBuf, -chipSize * 0.5, -chipSize * 0.5, chipSize, chipSize);
        ctx.restore();

        // Soft emerald & overhead-spotlight steel sheen across workbench surface
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = isNight ? 0.18 : 0.12;
        ctx.drawImage(fxSprites.glowGreen, stageW * 0.50, tableY - 12, stageW * 0.56, 26);
        ctx.globalAlpha = isNight ? 0.13 : 0.09;
        ctx.drawImage(fxSprites.glowCyan, chipCX - chipSize * 0.55, tableY - 8, chipSize * 1.1, 20);
        ctx.restore();
      }
    }

    // 2E. Cute Animated Raccoon Visitor on the Summer Wooden Terrace Table (drawn in front of chip while actively leaping to strike!)
    const raccoonLeapingInFront = (loc === 'summer' && sceneEvent.raccoon.progress > 0.02 && sceneEvent.raccoon.strikeAnim > 0.05 && sceneEvent.raccoon.bellyBlend < 0.2);
    if (!raccoonLeapingInFront) drawSummerRaccoon(nowSec);

    // 2F. Interactive Cosmetic Scene Props (Winter thermos cap/steam, Classic wood scratches, Summer pitcher foam, Factory flask bubbles!)
    stepAndDrawScenePropsBack(dt, nowSec);

    // 3. Wet glossy sauce & toxic puddles on tabletop (with soft specular reflection + cached toxic glow!)
    for (const p of tablePuddles) {
      ctx.save();
      const pAlpha = Math.min(0.88, p.life * 1.1);
      if (p.isToxic) {
        if (!isTouchMobile) ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = pAlpha * 0.45;
        drawSprSafe(ctx, fxSprites.glowGreen, p.x - p.rx * 1.9, p.y - p.ry * 2.4, p.rx * 3.8, p.ry * 4.8);
        if (!isTouchMobile) ctx.globalCompositeOperation = 'source-over';
      }
      ctx.globalAlpha = pAlpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, p.rx, p.ry, 0, 0, Math.PI * 2);
      ctx.fill();
      // Glossy Fresnel tabletop light reflection highlight
      ctx.fillStyle = p.spec;
      ctx.globalAlpha = pAlpha * 0.62;
      ctx.beginPath();
      ctx.ellipse(p.x - p.rx * 0.24, p.y - p.ry * 0.22, p.rx * 0.38, p.ry * 0.30, -0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 4. Location & Time-of-Day Aware Ambient Atmosphere (Snow / Fireflies / Pollen / Sparks / Embers)
    const maxMotes = (perfState.lite || isTouchMobile)
      ? (loc === 'winter' ? 16 : 10)
      : (loc === 'winter' ? 32 : (16 + Math.floor(comboCount / 5)));
    if (ambientMotes.length < maxMotes && Math.random() < (loc === 'winter' ? 0.40 : 0.24)) {
      if (loc === 'winter') {
        ambientMotes.push({
          kind: 'snow',
          x: Math.random() * stageW,
          y: -8,
          vx: (Math.random() - 0.45) * 20,
          vy: 28 + Math.random() * 44,
          r: 1.5 + Math.random() * 3.2,
          phase: Math.random() * Math.PI * 2,
          color: Math.random() < 0.35 ? '#d8f3ff' : '#ffffff',
          life: 1
        });
      } else if (loc === 'summer') {
        ambientMotes.push({
          kind: isNight ? 'firefly' : 'pollen',
          x: Math.random() * stageW,
          y: 26 + Math.random() * (stageH * 0.72),
          vx: (isNight ? (Math.random() - 0.5) * 24 : (10 + Math.random() * 18)),
          vy: -(6 + Math.random() * 16),
          r: isNight ? (1.8 + Math.random() * 2.2) : (1.4 + Math.random() * 2.4),
          phase: Math.random() * Math.PI * 2,
          color: isNight ? '#ffe684' : (Math.random() < 0.5 ? '#fff6b8' : '#ffe078'),
          life: 1
        });
      } else if (loc === 'factory') {
        ambientMotes.push({
          kind: 'spark',
          x: chipCX + (Math.random() - 0.5) * stageW * 0.9,
          y: stageH - 10,
          vx: (Math.random() - 0.5) * 22,
          vy: -(26 + Math.random() * 50),
          r: 1.3 + Math.random() * 2.2,
          phase: 0,
          color: Math.random() < 0.65 ? '#66ff9e' : '#a8e6dc',
          life: 1
        });
      } else {
        const isHot = comboCount >= 12;
        ambientMotes.push({
          kind: 'ember',
          x: chipCX + (Math.random() - 0.5) * stageW * 0.88,
          y: stageH - 8,
          vx: (Math.random() - 0.5) * 18,
          vy: -(24 + Math.random() * (isHot ? 68 : 40)),
          r: isHot ? (1.8 + Math.random() * 2.8) : (1.3 + Math.random() * 2.2),
          phase: 0,
          color: overdrive ? '#6eff7c' : (isHot ? '#ffaa28' : '#ffdb82'),
          life: 1
        });
      }
    }
    for (let i = ambientMotes.length - 1; i >= 0; i--) {
      const m = ambientMotes[i];
      if (m.kind === 'snow') {
        m.x += (m.vx + Math.sin(nowSec * 1.8 + m.phase) * 14) * dt;
        m.y += m.vy * dt;
        m.life -= dt * 0.14;
        if (m.life <= 0 || m.y > stageH + 10) { ambientMotes.splice(i, 1); continue; }
        const a = Math.min(0.90, Math.sin(m.life * Math.PI) * 1.15);
        ctx.globalAlpha = a;
        // Single pre-baked immutable snowflake sprite blit -> ZERO per-snowflake arc() / stroke() vector tessellation!
        const sz = m.r * 4.4;
        drawSprSafe(ctx, fxSprites.snowDot, m.x - sz * 0.5, m.y - sz * 0.5, sz, sz);
      } else if (m.kind === 'firefly') {
        m.x += (m.vx + Math.sin(nowSec * 2.4 + m.phase) * 16) * dt;
        m.y += (m.vy + Math.cos(nowSec * 1.9 + m.phase) * 8) * dt;
        m.life -= dt * 0.24;
        if (m.life <= 0 || m.y < 14 || m.x < -12 || m.x > stageW + 12) { ambientMotes.splice(i, 1); continue; }
        const blink = 0.45 + 0.55 * Math.sin(nowSec * 5.2 + m.phase);
        const a = Math.sin(m.life * Math.PI) * blink;
        ctx.save();
        if (!isTouchMobile) ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = a * 0.65;
        drawSprSafe(ctx, fxSprites.glowGold, m.x - m.r * 4.5, m.y - m.r * 4.5, m.r * 9.0, m.r * 9.0);
        ctx.globalAlpha = a;
        ctx.fillStyle = '#fffbe0';
        ctx.beginPath();
        ctx.arc(m.x, m.y, m.r * 0.72, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else {
        m.x += m.vx * dt;
        m.y += m.vy * dt;
        m.life -= dt * (m.kind === 'pollen' ? 0.28 : 0.38);
        if (m.life <= 0 || m.y < 14 || m.x > stageW + 16) { ambientMotes.splice(i, 1); continue; }
        const a = Math.sin(m.life * Math.PI) * (state.hdrEnabled ? 0.84 : 0.64);
        if (!perfState.lite && (m.kind === 'spark' || (m.kind === 'ember' && isNight))) {
          ctx.globalAlpha = a * 0.40;
          ctx.drawImage(m.kind === 'spark' ? fxSprites.glowGreen : fxSprites.glowWarm, m.x - m.r * 3.2, m.y - m.r * 3.2, m.r * 6.4, m.r * 6.4);
        }
        ctx.globalAlpha = a;
        ctx.fillStyle = m.color;
        ctx.beginPath();
        ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;

    // 5. Buoyant Toxic Vapor Clouds (Pre-baked immutable glow sprite -> 0 per-frame gradients & 0 Metal pass flushes!)
    if (toxClouds.length > 0) {
      ctx.save();
      if (!isTouchMobile) ctx.globalCompositeOperation = 'lighter';
      for (const cl of toxClouds) {
        ctx.globalAlpha = Math.sin(cl.life * Math.PI) * (cl.isOverdrive ? 0.34 : 0.24);
        drawSprSafe(ctx, fxSprites.glowGreen, cl.x - cl.r, cl.y - cl.r, cl.r * 2, cl.r * 2);
      }
      ctx.restore();
    }

    // 6. Hero Chip + Conformal 3D Sauce Composite (with kinetic motion-blur trails when swiping Burnt chip!)
    if (chipState.flicking && chipState.flickLife > 0) {
      if (!perfState.lite) {
        // Directional kinetic motion-blur smear after-images behind fast-swiped burnt chip!
        for (let g = 2; g >= 1; g--) {
          ctx.save();
          ctx.globalAlpha = Math.min(1, chipState.flickLife) * (g === 2 ? 0.14 : 0.28);
          ctx.translate(chipState.flickX - chipState.flickVX * (g * 0.022), chipState.flickY - chipState.flickVY * (g * 0.022));
          ctx.rotate(chipState.flickRot - chipState.flickVRot * (g * 0.022));
          ctx.drawImage(chipBuf, -chipSize * 0.5, -chipSize * 0.5, chipSize, chipSize);
          ctx.restore();
        }
      }
      ctx.save();
      ctx.globalAlpha = Math.min(1, chipState.flickLife * 1.4);
      ctx.translate(chipState.flickX, chipState.flickY);
      ctx.rotate(chipState.flickRot);
      ctx.drawImage(chipBuf, -chipSize * 0.5, -chipSize * 0.5, chipSize, chipSize);
      ctx.restore();
    } else if (!chipState.shattering) {
      drawHeroChipComposite(nowSec, chipState.dissolving ? null : flavor, overdrive || chipState.dissolving, chipDrawX, chipDrawY, curScale);
      liveChipPose.x = chipDrawX;
      liveChipPose.y = chipDrawY;
      liveChipPose.drawSize = chipSize * curScale;
      liveChipPose.rot = phys.rot;
      liveChipPose.ready = true;
      HdrFxLayer.syncIdleChipPose(chipDrawX, chipDrawY, chipSize * curScale, phys.rot);

      // 6A. True Additive HDR Specular Bloom Pass (single-pass 'source-over' on iOS/mobile to avoid Metal pipeline flushes!)
      if (state.hdrEnabled && !chipState.dissolving) {
        ctx.save();
        if (!isTouchMobile) ctx.globalCompositeOperation = 'lighter';
        const bloomR = chipSize * 0.44 * curScale;
        const bx = chipDrawX + lp.keyX * chipSize * 0.12 * curScale;
        const by = chipDrawY + lp.keyY * chipSize * 0.14 * curScale;
        const hdrSpr = overdrive ? fxSprites.glowGreen : (loc === 'winter' ? fxSprites.glowCyan : fxSprites.glowGold);
        ctx.globalAlpha = isTouchMobile ? 0.18 : (isNight ? 0.24 : 0.22);
        drawSprSafe(ctx, hdrSpr, bx - bloomR, by - bloomR, bloomR * 2, bloomR * 2);
        if (loc === 'factory') {
          const rimR = chipSize * 0.34 * curScale;
          ctx.globalAlpha = isNight ? 0.20 : 0.14;
          drawSprSafe(ctx, fxSprites.glowGreen, chipDrawX + chipSize * 0.36 * curScale - rimR, chipDrawY - chipSize * 0.08 * curScale - rimR, rimR * 2, rimR * 2);
        }
        ctx.restore();
      }
    }

    // 6B. Foreground Cosmetic Prop Details (Summer bees & Classic wood splinters), Active Leaping Raccoon Strike, Burnt Smoke & Golden Sparkles
    if (raccoonLeapingInFront) drawSummerRaccoon(nowSec);
    drawScenePropsFront(dt, nowSec);
    for (const sm of burntSmokes) {
      ctx.globalAlpha = Math.sin(sm.life * Math.PI) * 0.50;
      ctx.drawImage(fxSprites.smokeAsh, sm.x - sm.r, sm.y - sm.r, sm.r * 2, sm.r * 2);
    }
    ctx.globalAlpha = 1;
    for (const gl of goldenGlints) {
      const a = Math.sin(gl.life * Math.PI);
      const s = gl.sz * (0.48 + a * 0.56);
      ctx.save();
      if (!isTouchMobile) ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = a * 0.55;
      drawSprSafe(ctx, fxSprites.glowGold, gl.x - s * 2.2, gl.y - s * 2.2, s * 4.4, s * 4.4);
      if (!isTouchMobile) ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = a * 0.96;
      ctx.translate(gl.x, gl.y);
      ctx.rotate(gl.rot);
      ctx.fillStyle = '#fffce6';
      ctx.beginPath();
      ctx.moveTo(0, -s); ctx.lineTo(s * 0.18, -s * 0.18);
      ctx.lineTo(s, 0); ctx.lineTo(s * 0.18, s * 0.18);
      ctx.lineTo(0, s); ctx.lineTo(-s * 0.18, s * 0.18);
      ctx.lineTo(-s, 0); ctx.lineTo(-s * 0.18, -s * 0.18);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // 7. Hanging Stretching Pendant Drops & Viscosity-Adapted Overhead Pouring Stream
    if (flavor && !chipState.flicking) {
      drawDynamicSaucePhysics(nowSec, flavor, chipDrawX, chipDrawY, curScale);
    }

    // 7B. Interactive Poppable Spice Bubbles on Sauced Chips!
    drawSpiceBubbles(nowSec, chipDrawX, chipDrawY, curScale);

    // 8. Interactive Toxicity Corrosive Surface Acid & Electric Arcs
    drawToxicitySurfaceFX(nowSec, chipDrawX, chipDrawY, curScale);

    // 9A. REAL SNAPPED-OFF BROKEN CHIP CHUNKS (with velocity motion-smear & zero shadowBlur!)
    for (let i = brokenChunks.length - 1; i >= 0; i--) {
      const ch = brokenChunks[i];
      ch.vy += 640 * dt;
      ch.x += ch.vx * dt;
      ch.y += ch.vy * dt;
      ch.rot += ch.vrot * dt;

      if (ch.y >= ch.floorY) {
        ch.y = ch.floorY;
        if (!ch.bounced) {
          ch.bounced = true;
          ch.vy = -Math.abs(ch.vy) * 0.34;
          ch.vx *= 0.48;
          ch.vrot *= 0.35;
        } else {
          ch.vy = 0;
          ch.vx *= 0.80;
          ch.vrot *= 0.7;
        }
      }
      ch.life -= dt * (ch.bounced ? 1.45 : 0.65);
      if (ch.life <= 0) { brokenChunks.splice(i, 1); continue; }

      const alpha = Math.min(1, ch.life * 1.7);
      // Fast kinetic motion-blur ghost when piece flies quickly!
      if (!perfState.lite && !ch.bounced && (ch.vx * ch.vx + ch.vy * ch.vy) > 36000) {
        ctx.save();
        ctx.globalAlpha = alpha * 0.24;
        ctx.translate(ch.x - ch.vx * 0.022, ch.y - ch.vy * 0.022);
        ctx.rotate(ch.rot - ch.vrot * 0.022);
        ctx.drawImage(ch.img, -ch.drawSize * 0.5, -ch.drawSize * 0.5, ch.drawSize, ch.drawSize);
        ctx.restore();
      }
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(ch.x, ch.y);
      ctx.rotate(ch.rot);
      ctx.drawImage(ch.img, -ch.drawSize * 0.5, -ch.drawSize * 0.5, ch.drawSize, ch.drawSize);
      ctx.restore();
    }

    // 9A-2. Compact Mini-Explosion Burst Flash (Pre-baked immutable sprite -> 120 FPS safe!)
    for (let i = explosionFlashes.length - 1; i >= 0; i--) {
      const ef = explosionFlashes[i];
      ef.life -= dt * 3.6;
      if (ef.life <= 0) { explosionFlashes.splice(i, 1); continue; }
      const prog = 1 - ef.life;
      const curR = ef.r + (ef.maxR - ef.r) * (1 - Math.pow(1 - prog, 3));
      ctx.save();
      if (!isTouchMobile) ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = ef.life * 0.85;
      drawSprSafe(ctx, ef.isToxic ? fxSprites.glowGreen : fxSprites.glowGold, ef.x - curR, ef.y - curR, curR * 2, curR * 2);
      ctx.globalAlpha = ef.life * 0.55;
      drawSprSafe(ctx, ef.isToxic ? fxSprites.glowGreen : fxSprites.glowWarm, ef.x - curR * 0.55, ef.y - curR * 0.55, curR * 1.1, curR * 1.1);
      ctx.restore();
    }

    // 9B. FINAL SHATTER SHARDS (Pre-baked pooled canvases -> ZERO per-frame ctx.clip() stencil overhead at 120Hz!)
    const shFriction = Math.pow(0.80, dt * 60);
    const shRotFric = Math.pow(0.75, dt * 60);
    for (let i = shatterShards.length - 1; i >= 0; i--) {
      const sh = shatterShards[i];
      sh.vy += 680 * dt;
      sh.x += sh.vx * dt;
      sh.y += sh.vy * dt;
      sh.rot += sh.vrot * dt;

      if (sh.y >= sh.floorY) {
        sh.y = sh.floorY;
        if (!sh.bounced) {
          sh.bounced = true;
          sh.vy = -Math.abs(sh.vy) * 0.34;
          sh.vx *= 0.52;
          sh.vrot *= 0.4;
        } else {
          sh.vy = 0;
          sh.vx *= shFriction;
          sh.vrot *= shRotFric;
        }
      }

      sh.life -= dt * (sh.bounced ? 1.55 : 0.78);
      if (sh.life <= 0) { shatterShards.splice(i, 1); continue; }

      ctx.save();
      ctx.globalAlpha = Math.min(1, sh.life * 1.7);
      ctx.translate(sh.x, sh.y);
      ctx.rotate(sh.rot);
      ctx.drawImage(sh.img, -sh.size * 0.5, -sh.size * 0.5, sh.size, sh.size);
      ctx.restore();
    }

    // 10. Falling Gravity Sauce & Toxic Drips (with velocity vertical motion smear + cached toxic glow!)
    for (const d of sauceDrips) {
      ctx.save();
      const stretch = Math.min(3.8, 2.2 + Math.abs(d.vy || 0) * 0.0045);
      if (d.isToxic) {
        if (!isTouchMobile) ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.46;
        drawSprSafe(ctx, fxSprites.glowGreen, d.x - d.r * 3.0, d.y - d.r * 3.0, d.r * 6.0, d.r * 6.0);
        if (!isTouchMobile) ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = 1;
      }
      ctx.fillStyle = d.color;
      ctx.beginPath();
      ctx.moveTo(d.x, d.y - d.r * stretch);
      ctx.quadraticCurveTo(d.x + d.r, d.y, d.x, d.y + d.r);
      ctx.quadraticCurveTo(d.x - d.r, d.y, d.x, d.y - d.r * stretch);
      ctx.fill();
      ctx.fillStyle = d.spec;
      ctx.globalAlpha = 0.66;
      ctx.beginPath();
      ctx.arc(d.x - d.r * 0.25, d.y, d.r * 0.30, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 11. Airborne Sauce & Acid Splashes (cached toxic glow!)
    for (const s of splashes) {
      const sAlpha = Math.max(0, s.life);
      ctx.save();
      if (s.isToxic) {
        if (!isTouchMobile) ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = sAlpha * 0.42;
        drawSprSafe(ctx, fxSprites.glowGreen, s.x - s.r * 2.8, s.y - s.r * 2.8, s.r * 5.6, s.r * 5.6);
        if (!isTouchMobile) ctx.globalCompositeOperation = 'source-over';
      }
      ctx.globalAlpha = sAlpha;
      ctx.fillStyle = s.color;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r * Math.min(1, s.life + 0.2), 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = s.spec;
      ctx.globalAlpha = sAlpha * 0.58;
      ctx.beginPath();
      ctx.arc(s.x - s.r * 0.25, s.y - s.r * 0.25, s.r * 0.32, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 12A. Seasoned Spice & Cheese-Dust Clouds (Pre-baked sprite -> 0 per-frame gradient allocations!)
    const curDustSpr = state.currentChip === 3 ? fxSprites.dustOrange : (state.currentChip >= 1 ? fxSprites.dustGold : fxSprites.dustCream);
    for (let i = dustPuffs.length - 1; i >= 0; i--) {
      const dp = dustPuffs[i];
      dp.x += dp.vx * dt;
      dp.y += dp.vy * dt;
      dp.vx *= 0.94;
      dp.vy *= 0.94;
      dp.r += dp.grow * dt;
      dp.life -= dt * 1.55;
      if (dp.life <= 0) { dustPuffs.splice(i, 1); continue; }
      ctx.globalAlpha = Math.sin(Math.min(1, dp.life) * Math.PI) * (state.hdrEnabled ? 0.95 : 0.74);
      ctx.drawImage(curDustSpr, dp.x - dp.r, dp.y - dp.r, dp.r * 2, dp.r * 2);
    }
    ctx.globalAlpha = 1;

    // 12B. Flying Rotating Spice Grains, Paprika Crystals & Herbs (with kinetic motion smear & selective glow!)
    for (let i = spices.length - 1; i >= 0; i--) {
      const sp = spices[i];
      sp.vy += 290 * dt;
      sp.vx *= 0.985;
      sp.x += sp.vx * dt;
      sp.y += sp.vy * dt;
      sp.rot += sp.vrot * dt;
      sp.life -= dt * 1.12;
      if (sp.life <= 0 || sp.y > stageH + 12) { spices.splice(i, 1); continue; }
      const spA = Math.min(1, sp.life * 1.5);
      // Velocity-aligned motion-blur streak on fast-flying spice bursts!
      if (!perfState.lite) {
        const spd2 = sp.vx * sp.vx + sp.vy * sp.vy;
        if (spd2 > 22500) {
          ctx.save();
          ctx.globalAlpha = spA * 0.34;
          ctx.strokeStyle = sp.color;
          ctx.lineWidth = Math.max(1.2, sp.rh * 1.1);
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(sp.x, sp.y);
          ctx.lineTo(sp.x - sp.vx * 0.032, sp.y - sp.vy * 0.032);
          ctx.stroke();
          ctx.restore();
        }
      }
      ctx.save();
      if (sp.isSparkle && !isTouchMobile && (state.hdrEnabled || isNight)) {
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = spA * 0.50;
        drawSprSafe(ctx, fxSprites.glowGold, sp.x - sp.rw * 2.4, sp.y - sp.rw * 2.4, sp.rw * 4.8, sp.rw * 4.8);
        ctx.globalCompositeOperation = 'source-over';
      }
      ctx.globalAlpha = spA;
      ctx.translate(sp.x, sp.y);
      ctx.rotate(sp.rot);
      ctx.fillStyle = sp.color;
      if (sp.isSparkle) {
        const s = sp.rw;
        ctx.beginPath();
        ctx.moveTo(0, -s); ctx.lineTo(s * 0.28, -s * 0.28);
        ctx.lineTo(s, 0); ctx.lineTo(s * 0.28, s * 0.28);
        ctx.lineTo(0, s); ctx.lineTo(-s * 0.28, s * 0.28);
        ctx.lineTo(-s, 0); ctx.lineTo(-s * 0.28, -s * 0.28);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.ellipse(0, 0, sp.rw, sp.rh, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.lineWidth = 0.6;
        ctx.strokeStyle = 'rgba(42, 16, 2, 0.36)';
        ctx.stroke();
      }
      ctx.restore();
    }

    // 12C. Crunchy Potato Crumbs with Tabletop Bounce & Velocity Motion Smear
    for (let i = crumbs.length - 1; i >= 0; i--) {
      const c = crumbs[i];
      c.vy += 540 * dt;
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.rot += c.vrot * dt;

      if (c.y >= c.floorY) {
        c.y = c.floorY;
        if (!c.bounced) {
          c.bounced = true;
          c.vy = -Math.abs(c.vy) * 0.28;
          c.vx *= 0.45;
          c.vrot *= 0.3;
        } else {
          c.vy = 0;
          c.vx *= Math.pow(0.82, dt * 60);
          c.vrot = 0;
        }
      }
      c.life -= dt * (c.bounced ? 1.15 : 0.72);
      if (c.life <= 0) { crumbs.splice(i, 1); continue; }
      const cA = Math.min(1, c.life * 1.6);
      if (!perfState.lite && !c.bounced && (c.vx * c.vx + c.vy * c.vy) > 28000) {
        ctx.save();
        ctx.globalAlpha = cA * 0.28;
        ctx.strokeStyle = c.color;
        ctx.lineWidth = c.sz * 0.85;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(c.x, c.y);
        ctx.lineTo(c.x - c.vx * 0.028, c.y - c.vy * 0.028);
        ctx.stroke();
        ctx.restore();
      }
      ctx.save();
      ctx.globalAlpha = cA;
      ctx.translate(c.x, c.y);
      ctx.rotate(c.rot);
      ctx.fillStyle = c.color;
      ctx.strokeStyle = c.isPiece ? 'rgba(112, 52, 8, 0.72)' : 'rgba(92, 42, 6, 0.55)';
      ctx.lineWidth = c.isPiece ? 1.1 : 0.8;
      ctx.beginPath();
      const shType = c.shape || 0;
      if (shType === 1) {
        ctx.moveTo(-c.sz * 1.05, -c.sz * 0.25);
        ctx.lineTo(c.sz * 0.12, -c.sz * 0.92);
        ctx.lineTo(c.sz * 0.96, -c.sz * 0.12);
        ctx.lineTo(c.sz * 0.22, c.sz * 0.88);
        ctx.lineTo(-c.sz * 0.82, c.sz * 0.42);
      } else if (shType === 2) {
        ctx.moveTo(-c.sz * 0.9, -c.sz * 0.62);
        ctx.lineTo(c.sz * 0.75, -c.sz * 0.45);
        ctx.lineTo(c.sz * 1.05, c.sz * 0.35);
        ctx.lineTo(-c.sz * 0.35, c.sz * 0.82);
      } else {
        ctx.moveTo(-c.sz, -c.sz * 0.4);
        ctx.lineTo(c.sz * 0.2, -c.sz * 0.85);
        ctx.lineTo(c.sz, c.sz * 0.15);
        ctx.lineTo(c.sz * 0.35, c.sz * 0.8);
        ctx.lineTo(-c.sz * 0.75, c.sz * 0.55);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      if (c.isPiece) {
        ctx.fillStyle = 'rgba(255, 250, 214, 0.42)';
        ctx.beginPath();
        ctx.ellipse(-c.sz * 0.18, -c.sz * 0.18, c.sz * 0.42, c.sz * 0.24, -0.3, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 13. Translucent Expanding Shockwave Rings from Tap & Explosion Points!
    for (let i = ripples.length - 1; i >= 0; i--) {
      const rp = ripples[i];
      rp.life -= dt * (rp.decay || 2.65);
      if (rp.life <= 0) { ripples.splice(i, 1); continue; }
      const p = 1 - rp.life;
      const easeOut = 1 - Math.pow(1 - p, 3);
      const curR = rp.r + (rp.maxR - rp.r) * easeOut;
      const fade = Math.pow(rp.life, 1.15);

      ctx.save();
      // Soft translucent outer shockwave halo ring
      ctx.globalAlpha = fade * 0.26;
      ctx.beginPath();
      ctx.arc(rp.x, rp.y, curR, 0, Math.PI * 2);
      ctx.strokeStyle = rp.isToxic ? '#7cff88' : (rp.isCrit ? '#ffd95e' : '#ffffff');
      ctx.lineWidth = (rp.isCrit ? 10 : 7) * (0.45 + rp.life * 0.55);
      ctx.stroke();

      // Subtle translucent glass shockwave interior wash
      ctx.globalAlpha = fade * 0.12;
      ctx.beginPath();
      ctx.arc(rp.x, rp.y, curR * 0.94, 0, Math.PI * 2);
      ctx.fillStyle = rp.isToxic ? '#60ff72' : (rp.isCrit ? '#ffe682' : '#fff8ec');
      ctx.fill();

      // Crisp specular refracting inner wave ring
      ctx.globalAlpha = fade * 0.78;
      ctx.beginPath();
      ctx.arc(rp.x, rp.y, curR, 0, Math.PI * 2);
      ctx.strokeStyle = rp.isToxic ? '#d6ffd8' : (rp.isCrit ? '#fff4b4' : 'rgba(255, 252, 244, 0.94)');
      ctx.lineWidth = (rp.isCrit ? 2.8 : 2.0) * (0.55 + rp.life * 0.45);
      ctx.stroke();

      // Delicate comic energy rays on crits & full chip shatter
      if (rp.rays > 0) {
        ctx.globalAlpha = fade * 0.72;
        ctx.fillStyle = rp.isToxic ? '#c4ffc8' : (rp.isCrit ? '#fff29c' : '#fff8e2');
        for (let r = 0; r < rp.rays; r++) {
          const a = rp.rot + (r / rp.rays) * Math.PI * 2;
          const inner = curR + 3;
          const outer = curR + 11 + p * 8;
          ctx.beginPath();
          ctx.moveTo(rp.x + Math.cos(a) * outer, rp.y + Math.sin(a) * outer);
          ctx.lineTo(rp.x + Math.cos(a - 0.12) * inner, rp.y + Math.sin(a - 0.12) * inner);
          ctx.lineTo(rp.x + Math.cos(a + 0.12) * inner, rp.y + Math.sin(a + 0.12) * inner);
          ctx.closePath();
          ctx.fill();
        }
      }
      ctx.restore();
    }

    // 14. Floating Numbers (+4,500 ✨ / РАЗБИТ!)
    const ftDrag = Math.pow(0.96, dt * 60);
    for (let i = floatTexts.length - 1; i >= 0; i--) {
      const ft = floatTexts[i];
      ft.y += ft.vy * dt;
      ft.vy *= ftDrag;
      ft.life -= dt * 1.1;
      if (ft.life <= 0) { floatTexts.splice(i, 1); continue; }
      const pop = ft.life > 0.85 ? (1 + (1 - ft.life) * 1.6) : 1;
      ctx.save();
      ctx.globalAlpha = Math.min(1, ft.life * 2.0);
      ctx.translate(ft.x, ft.y);
      ctx.scale(pop, pop);
      ctx.font = ft.isCrit
        ? '900 22px -apple-system, BlinkMacSystemFont, "Arial Black", sans-serif'
        : (ft.isDiamond ? '900 20px -apple-system, sans-serif' : '900 21px -apple-system, BlinkMacSystemFont, "Arial Black", sans-serif');
      ctx.textAlign = 'center';
      ctx.lineJoin = 'round';
      ctx.lineWidth = 4.5;
      ctx.strokeStyle = ft.isDiamond ? '#05395c' : '#4a1700';
      ctx.strokeText(ft.text, 0, 0);
      ctx.fillStyle = ft.isDiamond ? '#7ae4ff' : (ft.isCrit ? '#ffe44d' : '#fff4c2');
      ctx.fillText(ft.text, 0, 0);

      if (!ft.isDiamond && !ft.text.includes('РАЗБИТ')) {
        const tw = ctx.measureText(ft.text).width;
        const sx = tw * 0.5 + 11;
        const sy = -7;
        ctx.fillStyle = ft.isCrit ? '#fff696' : '#ffcf48';
        ctx.beginPath();
        for (let k = 0; k < 8; k++) {
          const rad = k % 2 === 0 ? 7.5 : 3;
          const ang = (k / 8) * Math.PI * 2;
          const px = sx + Math.cos(ang) * rad;
          const py = sy + Math.sin(ang) * rad;
          if (k === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    if (didShake) ctx.restore();

    // 15. Smooth rolling HUD counter (dirty-checked -> ZERO idle DOM thrashing!) + periodic UI refresh
    displayedCoins += (state.coins - displayedCoins) * Math.min(1, dt * 16);
    if (Math.abs(state.coins - displayedCoins) < 0.8) displayedCoins = state.coins;
    const coinsStrNow = formatNumber(Math.round(displayedCoins));
    if (coinsStrNow !== lastCoinsDomStr) {
      lastCoinsDomStr = coinsStrNow;
      if (elCoinsDisp) elCoinsDisp.textContent = coinsStrNow;
    }

    if (nowMs - lastHudSync > 140) {
      lastHudSync = nowMs;
      syncHudAndStatuses();
    }

    updatePerfTelemetry(nowMs, Math.max(0.05, performance.now() - frameWorkStart));
    requestAnimationFrame(renderFrame);
  }

