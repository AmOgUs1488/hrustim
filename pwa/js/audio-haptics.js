/* ХРУСТИМ! Module 2: Procedural Web Audio Synthesizer & Tactile Haptics */
'use strict';

  /* ================================================================
     3. PROCEDURAL WEB AUDIO ENGINE (CRUNCH + CRACK + SHATTER + POP)
     ================================================================ */
  const Sound = (() => {
    let ctx = null;
    let noiseBuf = null;

    let iosAudioUnlocked = false;
    function ensureCtx() {
      if (!state.soundEnabled) return null;
      if (!ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        ctx = new AC();
        const len = Math.floor(ctx.sampleRate * 0.35);
        noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
        const data = noiseBuf.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      }
      if (ctx.state !== 'running') ctx.resume().catch(() => {});
      if (!iosAudioUnlocked && ctx) {
        iosAudioUnlocked = true;
        try {
          const b = ctx.createBuffer(1, 1, 22050);
          const s = ctx.createBufferSource();
          s.buffer = b;
          s.connect(ctx.destination);
          s.start(0);
        } catch (_) {}
      }
      return ctx;
    }

    function playCrunch(isCrit = false, hasSauce = false, damageRatio = 0, sogginess = 0, chipTier = null) {
      const c = ensureCtx();
      if (!c || !noiseBuf) return;
      const t = c.currentTime;
      const sog = Math.max(0, Math.min(1, sogginess || 0));
      const tier = chipTier == null ? (state.currentChip || 0) : chipTier;

      // PROGRESSIVE CRUNCH DETAILING BY CHIP TIER:
      // Tier 0 (Русская картошка): simple, crisp, minimal 1-snap wafer crack
      // Tier 1 (Lay's): richer 2-stage corrugated snap + crisp upper sparkle
      // Tier 2 (Pringles): 3-stage acoustic curved-wafer shatter + resonant flake sparkle tail
      // Tier 3 (Cheetos): 4-stage juicy puffy ASMR mega-crunch + deep puff thump + cheesy sizzle fizz!
      const tierBursts = tier === 0 ? 1 : (tier === 1 ? 2 : (tier === 2 ? 3 : 4));
      const bursts = sog > 0.68 ? 1 : Math.min(5, tierBursts + (isCrit ? 1 : 0));

      for (let i = 0; i < bursts; i++) {
        const spacing = tier === 3 ? 0.015 : (tier === 2 ? 0.016 : 0.019);
        const offset = i * (spacing + Math.random() * 0.009);
        const src = c.createBufferSource();
        src.buffer = noiseBuf;

        const bp = c.createBiquadFilter();
        bp.type = sog > 0.55 ? 'lowpass' : 'bandpass';
        // Sweep higher and cleaner across staggered micro-fractures on higher-tier chips!
        const tierFreqBoost = tier === 0 ? 0 : (tier === 1 ? 350 : (tier === 2 ? 750 : 1050));
        const stageSweep = i * (360 + tier * 240);
        const dryFreq = (isCrit ? 2250 : 1650) + tierFreqBoost + stageSweep + damageRatio * 550 + Math.random() * 750;
        const wetFreq = 440 + Math.random() * 320;
        bp.frequency.value = Math.min(8200, dryFreq * (1 - sog * 0.72) + wetFreq * (sog * 0.72));
        bp.Q.value = (tier === 0 ? 1.15 : (1.55 + tier * 0.35 + Math.random() * 0.9)) * (1 - sog * 0.45);

        const gain = c.createGain();
        const tierVol = 0.145 + tier * 0.032;
        const decay = (0.044 + tier * 0.011 + sog * 0.028) + Math.random() * 0.016;
        const peak = (isCrit ? tierVol * 1.48 : tierVol) * (1 - sog * 0.34) * Math.pow(0.76, i);
        gain.gain.setValueAtTime(0.001, t + offset);
        gain.gain.exponentialRampToValueAtTime(peak, t + offset + 0.004 + sog * 0.008);
        gain.gain.exponentialRampToValueAtTime(0.001, t + offset + decay);

        src.connect(bp).connect(gain).connect(c.destination);
        src.start(t + offset, Math.random() * 0.14, decay + 0.04);
      }

      // High-tier crispy seasoning / cellular micro-crackle shimmer tail (Tier 2 Pringles & Tier 3 Cheetos!)
      if (tier >= 2 && sog < 0.52) {
        const sizz = c.createBufferSource();
        sizz.buffer = noiseBuf;
        const hp = c.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = tier === 3 ? 5200 : 4600;
        const sg = c.createGain();
        const sPeak = (tier === 3 ? 0.11 : 0.065) * (isCrit ? 1.35 : 1) * (1 - sog);
        sg.gain.setValueAtTime(0.001, t + 0.012);
        sg.gain.exponentialRampToValueAtTime(sPeak, t + 0.022);
        sg.gain.exponentialRampToValueAtTime(0.001, t + (tier === 3 ? 0.125 : 0.088));
        sizz.connect(hp).connect(sg).connect(c.destination);
        sizz.start(t + 0.012, Math.random() * 0.1, 0.14);
      }

      // Acoustic body thump (light on Tier 0 -> deep rich juicy resonance on Tier 3!)
      const osc = c.createOscillator();
      const og = c.createGain();
      osc.type = (sog > 0.5 || tier === 3) ? 'sine' : 'triangle';
      const baseF = (isCrit ? 220 : (135 + tier * 18 + Math.random() * 28)) * (1 - sog * 0.32);
      const endF = tier === 3 ? 34 : 44;
      osc.frequency.setValueAtTime(baseF, t);
      osc.frequency.exponentialRampToValueAtTime(endF, t + 0.055 + tier * 0.012 + sog * 0.03);
      const bodyVol = (tier === 0 ? 0.065 : (0.09 + tier * 0.032)) * (isCrit ? 1.55 : 1) * (1 + sog * 0.22);
      og.gain.setValueAtTime(bodyVol, t);
      og.gain.exponentialRampToValueAtTime(0.001, t + 0.062 + tier * 0.014 + sog * 0.03);
      osc.connect(og).connect(c.destination);
      osc.start(t);
      osc.stop(t + 0.13);

      // Wet sauce squelch / soft damp squish layer (louder when chip is soggy!)
      if (hasSauce || sog > 0.25) {
        const sqChance = 0.45 + sog * 0.55;
        if (Math.random() < sqChance) {
          const sOsc = c.createOscillator();
          const sg = c.createGain();
          sOsc.type = 'sine';
          const startF = 240 + (1 - sog) * 180 + Math.random() * 140;
          const endF = sog > 0.5 ? (150 + Math.random() * 120) : (680 + Math.random() * 180);
          sOsc.frequency.setValueAtTime(startF, t + 0.008);
          sOsc.frequency.exponentialRampToValueAtTime(endF, t + 0.075 + sog * 0.035);
          sg.gain.setValueAtTime(0.042 + sog * 0.055, t + 0.008);
          sg.gain.exponentialRampToValueAtTime(0.001, t + 0.085 + sog * 0.04);
          sOsc.connect(sg).connect(c.destination);
          sOsc.start(t + 0.008);
          sOsc.stop(t + 0.13);
        }
      }

      if (isCrit) {
        const ch = c.createOscillator();
        const cg = c.createGain();
        ch.type = 'sine';
        ch.frequency.setValueAtTime(880 + tier * 95, t);
        ch.frequency.exponentialRampToValueAtTime(1380 + tier * 140, t + 0.12);
        cg.gain.setValueAtTime(0.095 + tier * 0.015, t);
        cg.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
        ch.connect(cg).connect(c.destination);
        ch.start(t);
        ch.stop(t + 0.17);
      }
    }

    function playShatter(sogginess = 0) {
      const c = ensureCtx();
      if (!c || !noiseBuf) return;
      const t = c.currentTime;
      const sog = Math.max(0, Math.min(1, sogginess || 0));

      // Dry = multi-shard crisp explosion; Soggy = soft damp tear & splash!
      const count = sog > 0.65 ? 3 : 6;
      for (let i = 0; i < count; i++) {
        const off = i * 0.022 + Math.random() * 0.01;
        const src = c.createBufferSource();
        src.buffer = noiseBuf;
        const bp = c.createBiquadFilter();
        bp.type = sog > 0.6 ? 'lowpass' : 'bandpass';
        bp.frequency.value = (1400 + i * 420 + Math.random() * 500) * (1 - sog * 0.62);
        bp.Q.value = 1.4 * (1 - sog * 0.35);
        const g = c.createGain();
        g.gain.setValueAtTime(0.001, t + off);
        g.gain.exponentialRampToValueAtTime(0.24 * (1 - i * 0.11), t + off + 0.008);
        g.gain.exponentialRampToValueAtTime(0.001, t + off + 0.12);
        src.connect(bp).connect(g).connect(c.destination);
        src.start(t + off, Math.random() * 0.1, 0.15);
      }

      const sub = c.createOscillator();
      const sg = c.createGain();
      sub.type = 'triangle';
      sub.frequency.setValueAtTime(160 * (1 - sog * 0.25), t);
      sub.frequency.exponentialRampToValueAtTime(36, t + 0.15);
      sg.gain.setValueAtTime(0.24, t);
      sg.gain.exponentialRampToValueAtTime(0.001, t + 0.17);
      sub.connect(sg).connect(c.destination);
      sub.start(t);
      sub.stop(t + 0.18);

      [659.25, 880, 1174.66].forEach((f, idx) => {
        const o = c.createOscillator();
        const g = c.createGain();
        o.type = 'sine';
        o.frequency.setValueAtTime(f, t + 0.05 + idx * 0.045);
        g.gain.setValueAtTime(0.08, t + 0.05 + idx * 0.045);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.25 + idx * 0.045);
        o.connect(g).connect(c.destination);
        o.start(t + 0.05 + idx * 0.045);
        o.stop(t + 0.27 + idx * 0.045);
      });
    }

    function playRespawn() {
      const c = ensureCtx();
      if (!c) return;
      const t = c.currentTime;

      // 1. Airy falling whoosh as the fresh chip drops in from above!
      if (noiseBuf) {
        const src = c.createBufferSource();
        src.buffer = noiseBuf;
        const bp = c.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(1250, t);
        bp.frequency.exponentialRampToValueAtTime(340, t + 0.14);
        bp.Q.value = 1.6;
        const wg = c.createGain();
        wg.gain.setValueAtTime(0.001, t);
        wg.gain.exponentialRampToValueAtTime(0.085, t + 0.04);
        wg.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
        src.connect(bp).connect(wg).connect(c.destination);
        src.start(t, 0, 0.16);
      }

      // 2. Crisp juicy landing pop + woody-spring catch chime at +0.13s!
      const landT = t + 0.13;
      const thump = c.createOscillator();
      const tg = c.createGain();
      thump.type = 'triangle';
      thump.frequency.setValueAtTime(210, landT);
      thump.frequency.exponentialRampToValueAtTime(62, landT + 0.085);
      tg.gain.setValueAtTime(0.15, landT);
      tg.gain.exponentialRampToValueAtTime(0.001, landT + 0.095);
      thump.connect(tg).connect(c.destination);
      thump.start(landT);
      thump.stop(landT + 0.11);

      const pop = c.createOscillator();
      const pg = c.createGain();
      pop.type = 'sine';
      pop.frequency.setValueAtTime(340, landT);
      pop.frequency.exponentialRampToValueAtTime(760, landT + 0.09);
      pg.gain.setValueAtTime(0.09, landT);
      pg.gain.exponentialRampToValueAtTime(0.001, landT + 0.12);
      pop.connect(pg).connect(c.destination);
      pop.start(landT);
      pop.stop(landT + 0.13);
    }

    function playCoin() {
      const c = ensureCtx();
      if (!c) return;
      const t = c.currentTime;
      [660, 990].forEach((freq, idx) => {
        const o = c.createOscillator();
        const g = c.createGain();
        o.type = 'triangle';
        o.frequency.setValueAtTime(freq, t + idx * 0.055);
        g.gain.setValueAtTime(0.11, t + idx * 0.055);
        g.gain.exponentialRampToValueAtTime(0.001, t + idx * 0.055 + 0.14);
        o.connect(g).connect(c.destination);
        o.start(t + idx * 0.055);
        o.stop(t + idx * 0.055 + 0.15);
      });
    }

    function playPour(viscosity = 0.5) {
      const c = ensureCtx();
      if (!c || !noiseBuf) return;
      const t = c.currentTime;
      const v = Math.max(0.2, Math.min(1, viscosity));
      const src = c.createBufferSource();
      src.buffer = noiseBuf;
      src.loop = true;
      const flt = c.createBiquadFilter();
      flt.type = 'bandpass';
      // Thin runny sauces sound brighter & faster; thick creamy sauces sound deeper & slower!
      flt.frequency.setValueAtTime(720 - v * 360, t);
      flt.frequency.exponentialRampToValueAtTime(1450 - v * 720, t + 0.22 + v * 0.16);
      flt.Q.value = 2.4 + v * 1.8;
      const g = c.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.exponentialRampToValueAtTime(0.15, t + 0.06);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.30 + v * 0.18);
      src.connect(flt).connect(g).connect(c.destination);
      src.start(t);
      src.stop(t + 0.34 + v * 0.18);
    }

    function playToxic() {
      const c = ensureCtx();
      if (!c) return;
      const t = c.currentTime;
      [220, 310, 440, 290].forEach((f, i) => {
        const o = c.createOscillator();
        const g = c.createGain();
        o.type = 'sawtooth';
        const lp = c.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 900;
        o.frequency.setValueAtTime(f, t + i * 0.045);
        o.frequency.exponentialRampToValueAtTime(f * 1.45, t + i * 0.045 + 0.07);
        g.gain.setValueAtTime(0.07, t + i * 0.045);
        g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.045 + 0.09);
        o.connect(lp).connect(g).connect(c.destination);
        o.start(t + i * 0.045);
        o.stop(t + i * 0.045 + 0.1);
      });
    }

    function playUnlock() {
      const c = ensureCtx();
      if (!c) return;
      const t = c.currentTime;
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
        const o = c.createOscillator();
        const g = c.createGain();
        o.type = 'triangle';
        o.frequency.setValueAtTime(f, t + i * 0.065);
        g.gain.setValueAtTime(0.12, t + i * 0.065);
        g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.065 + 0.22);
        o.connect(g).connect(c.destination);
        o.start(t + i * 0.065);
        o.stop(t + i * 0.065 + 0.24);
      });
    }

    function playSpicePop() {
      const c = ensureCtx();
      if (!c) return;
      const t = c.currentTime;
      // Juicy wet bubble POP + bright rising spicy sparkle chord!
      const pop = c.createOscillator();
      const pg = c.createGain();
      pop.type = 'sine';
      pop.frequency.setValueAtTime(320, t);
      pop.frequency.exponentialRampToValueAtTime(1180, t + 0.055);
      pg.gain.setValueAtTime(0.18, t);
      pg.gain.exponentialRampToValueAtTime(0.001, t + 0.075);
      pop.connect(pg).connect(c.destination);
      pop.start(t);
      pop.stop(t + 0.08);

      [880, 1174.66, 1567.98].forEach((f, idx) => {
        const o = c.createOscillator();
        const g = c.createGain();
        o.type = 'triangle';
        o.frequency.setValueAtTime(f, t + 0.025 + idx * 0.035);
        g.gain.setValueAtTime(0.09, t + 0.025 + idx * 0.035);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.19 + idx * 0.035);
        o.connect(g).connect(c.destination);
        o.start(t + 0.025 + idx * 0.035);
        o.stop(t + 0.21 + idx * 0.035);
      });
    }

    function playAcidDissolve() {
      const c = ensureCtx();
      if (!c || !noiseBuf) return;
      const t = c.currentTime;
      // Realistic sizzling acid hiss + bubbling corrosive melts!
      const src = c.createBufferSource();
      src.buffer = noiseBuf;
      src.loop = true;
      const hp = c.createBiquadFilter();
      hp.type = 'bandpass';
      hp.frequency.setValueAtTime(3200, t);
      hp.frequency.exponentialRampToValueAtTime(1100, t + 0.72);
      hp.Q.value = 1.6;
      const g = c.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.exponentialRampToValueAtTime(0.20, t + 0.07);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.76);
      src.connect(hp).connect(g).connect(c.destination);
      src.start(t);
      src.stop(t + 0.80);

      for (let i = 0; i < 6; i++) {
        const off = 0.04 + i * 0.10 + Math.random() * 0.03;
        const bo = c.createOscillator();
        const bg = c.createGain();
        bo.type = 'sine';
        bo.frequency.setValueAtTime(240 + Math.random() * 240, t + off);
        bo.frequency.exponentialRampToValueAtTime(620 + Math.random() * 260, t + off + 0.075);
        bg.gain.setValueAtTime(0.065, t + off);
        bg.gain.exponentialRampToValueAtTime(0.001, t + off + 0.085);
        bo.connect(bg).connect(c.destination);
        bo.start(t + off);
        bo.stop(t + off + 0.09);
      }
    }

    function playWhoosh() {
      const c = ensureCtx();
      if (!c || !noiseBuf) return;
      const t = c.currentTime;
      const src = c.createBufferSource();
      src.buffer = noiseBuf;
      const bp = c.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(520, t);
      bp.frequency.exponentialRampToValueAtTime(2100, t + 0.14);
      bp.Q.value = 1.2;
      const g = c.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.exponentialRampToValueAtTime(0.18, t + 0.04);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      src.connect(bp).connect(g).connect(c.destination);
      src.start(t);
      src.stop(t + 0.24);

      const ch = c.createOscillator();
      const cg = c.createGain();
      ch.type = 'sine';
      ch.frequency.setValueAtTime(740, t + 0.04);
      ch.frequency.exponentialRampToValueAtTime(1120, t + 0.16);
      cg.gain.setValueAtTime(0.09, t + 0.04);
      cg.gain.exponentialRampToValueAtTime(0.001, t + 0.20);
      ch.connect(cg).connect(c.destination);
      ch.start(t + 0.04);
      ch.stop(t + 0.22);
    }

    function playBurntFail() {
      const c = ensureCtx();
      if (!c) return;
      const t = c.currentTime;
      [210, 145].forEach((f, idx) => {
        const o = c.createOscillator();
        const g = c.createGain();
        o.type = 'sawtooth';
        const lp = c.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 460;
        o.frequency.setValueAtTime(f, t + idx * 0.09);
        o.frequency.exponentialRampToValueAtTime(f * 0.65, t + idx * 0.09 + 0.14);
        g.gain.setValueAtTime(0.12, t + idx * 0.09);
        g.gain.exponentialRampToValueAtTime(0.001, t + idx * 0.09 + 0.16);
        o.connect(lp).connect(g).connect(c.destination);
        o.start(t + idx * 0.09);
        o.stop(t + idx * 0.09 + 0.18);
      });
    }

    function playGoldenCrit() {
      const c = ensureCtx();
      if (!c) return;
      const t = c.currentTime;
      [587.33, 880, 1174.66, 1760].forEach((f, i) => {
        const o = c.createOscillator();
        const g = c.createGain();
        o.type = 'triangle';
        o.frequency.setValueAtTime(f, t + i * 0.04);
        g.gain.setValueAtTime(0.14, t + i * 0.04);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.34 + i * 0.04);
        o.connect(g).connect(c.destination);
        o.start(t + i * 0.04);
        o.stop(t + 0.36 + i * 0.04);
      });
    }

    function playFireworkPop() {
      if (!state.soundEnabled || !ctx || ctx.state !== 'running' || !noiseBuf) return;
      const t = ctx.currentTime;
      const sub = ctx.createOscillator();
      const sg = ctx.createGain();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(118 + Math.random() * 28, t);
      sub.frequency.exponentialRampToValueAtTime(36, t + 0.14);
      sg.gain.setValueAtTime(0.055, t);
      sg.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      sub.connect(sg).connect(ctx.destination);
      sub.start(t);
      sub.stop(t + 0.17);

      const src = ctx.createBufferSource();
      src.buffer = noiseBuf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1800 + Math.random() * 1400;
      bp.Q.value = 1.4;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.001, t + 0.02);
      ng.gain.exponentialRampToValueAtTime(0.042, t + 0.05);
      ng.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
      src.connect(bp).connect(ng).connect(ctx.destination);
      src.start(t + 0.02, Math.random() * 0.1, 0.25);
    }

    function playRaccoonChirp() {
      if (!state.soundEnabled) return;
      const c = ensureCtx();
      if (!c) return;
      const t = c.currentTime;
      // Cute happy baby-raccoon trill/chirp (two tiny warm rising notes!)
      [[580, 860, 0, 0.10], [740, 1120, 0.085, 0.12]].forEach(([f0, f1, off, dur]) => {
        const o = c.createOscillator();
        const g = c.createGain();
        o.type = 'triangle';
        o.frequency.setValueAtTime(f0, t + off);
        o.frequency.exponentialRampToValueAtTime(f1, t + off + dur);
        g.gain.setValueAtTime(0.001, t + off);
        g.gain.linearRampToValueAtTime(0.095, t + off + 0.022);
        g.gain.exponentialRampToValueAtTime(0.001, t + off + dur + 0.02);
        o.connect(g).connect(c.destination);
        o.start(t + off);
        o.stop(t + off + dur + 0.04);
      });
    }

    function playThermosTwist(opening) {
      if (!state.soundEnabled) return;
      const c = ensureCtx();
      if (!c) return;
      const t = c.currentTime;
      // Metallic screw-cap thread squeak + soft warm steam whoosh when opening
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(opening ? 480 : 720, t);
      o.frequency.exponentialRampToValueAtTime(opening ? 760 : 410, t + 0.14);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.075, t + 0.025);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      o.connect(g).connect(c.destination);
      o.start(t);
      o.stop(t + 0.18);

      if (opening && noiseBuf) {
        const src = c.createBufferSource();
        src.buffer = noiseBuf;
        const hp = c.createBiquadFilter();
        hp.type = 'bandpass';
        hp.frequency.setValueAtTime(2400, t + 0.05);
        hp.frequency.exponentialRampToValueAtTime(1400, t + 0.34);
        hp.Q.value = 1.6;
        const ng = c.createGain();
        ng.gain.setValueAtTime(0.001, t + 0.05);
        ng.gain.linearRampToValueAtTime(0.065, t + 0.11);
        ng.gain.exponentialRampToValueAtTime(0.001, t + 0.36);
        src.connect(hp).connect(ng).connect(c.destination);
        src.start(t + 0.05, Math.random() * 0.1, 0.34);
      }
    }

    function playWoodScratch() {
      if (!state.soundEnabled) return;
      const c = ensureCtx();
      if (!c || !noiseBuf) return;
      const t = c.currentTime;
      const src = c.createBufferSource();
      src.buffer = noiseBuf;
      const bp = c.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1650 + Math.random() * 420, t);
      bp.frequency.exponentialRampToValueAtTime(720, t + 0.13);
      bp.Q.value = 3.2;
      const g = c.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.11, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
      src.connect(bp).connect(g).connect(c.destination);
      src.start(t, Math.random() * 0.12, 0.16);
    }

    function playPitcherFizz() {
      if (!state.soundEnabled) return;
      const c = ensureCtx();
      if (!c) return;
      const t = c.currentTime;
      // Crisp glass pitcher clink
      const clink = c.createOscillator();
      const cg = c.createGain();
      clink.type = 'sine';
      clink.frequency.setValueAtTime(1580 + Math.random() * 160, t);
      clink.frequency.exponentialRampToValueAtTime(1320, t + 0.12);
      cg.gain.setValueAtTime(0.07, t);
      cg.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
      clink.connect(cg).connect(c.destination);
      clink.start(t);
      clink.stop(t + 0.15);

      // Fizzy foam sparkle + tiny startled bee buzz-away
      if (noiseBuf) {
        const src = c.createBufferSource();
        src.buffer = noiseBuf;
        const hp = c.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = 3600;
        const ng = c.createGain();
        ng.gain.setValueAtTime(0.001, t + 0.02);
        ng.gain.linearRampToValueAtTime(0.045, t + 0.06);
        ng.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
        src.connect(hp).connect(ng).connect(c.destination);
        src.start(t + 0.02, Math.random() * 0.1, 0.28);
      }
      const buzz = c.createOscillator();
      const bg = c.createGain();
      buzz.type = 'sawtooth';
      buzz.frequency.setValueAtTime(255, t + 0.03);
      buzz.frequency.exponentialRampToValueAtTime(340, t + 0.22);
      const lp = c.createBiquadFilter();
      lp.type = 'bandpass';
      lp.frequency.value = 620;
      lp.Q.value = 2.0;
      bg.gain.setValueAtTime(0.001, t + 0.03);
      bg.gain.linearRampToValueAtTime(0.032, t + 0.07);
      bg.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
      buzz.connect(lp).connect(bg).connect(c.destination);
      buzz.start(t + 0.03);
      buzz.stop(t + 0.27);
    }

    function playLabBubbles() {
      if (!state.soundEnabled) return;
      const c = ensureCtx();
      if (!c) return;
      const t = c.currentTime;
      for (let i = 0; i < 4; i++) {
        const off = i * 0.055 + Math.random() * 0.02;
        const f0 = 320 + i * 85 + Math.random() * 70;
        const o = c.createOscillator();
        const g = c.createGain();
        o.type = 'sine';
        o.frequency.setValueAtTime(f0, t + off);
        o.frequency.exponentialRampToValueAtTime(f0 * 1.95, t + off + 0.075);
        g.gain.setValueAtTime(0.001, t + off);
        g.gain.linearRampToValueAtTime(0.075, t + off + 0.018);
        g.gain.exponentialRampToValueAtTime(0.001, t + off + 0.085);
        o.connect(g).connect(c.destination);
        o.start(t + off);
        o.stop(t + off + 0.095);
      }
    }

    function playValveTurn(opening, isTightClank = false) {
      if (!state.soundEnabled) return;
      const c = ensureCtx();
      if (!c) return;
      const t = c.currentTime;

      if (isTightClank) {
        // Short solid iron clank when tapping already-shut handwheel
        const o = c.createOscillator();
        const g = c.createGain();
        o.type = 'triangle';
        o.frequency.setValueAtTime(240, t);
        o.frequency.exponentialRampToValueAtTime(110, t + 0.08);
        g.gain.setValueAtTime(0.08, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.095);
        o.connect(g).connect(c.destination);
        o.start(t);
        o.stop(t + 0.11);
        return;
      }

      // Metallic cast-iron handwheel squeak (unscrewing rises, screwing shut drops + iron latch thud)
      const sq = c.createOscillator();
      const sqf = c.createBiquadFilter();
      const sqg = c.createGain();
      sq.type = 'sawtooth';
      sqf.type = 'bandpass';
      sqf.frequency.setValueAtTime(opening ? 640 : 520, t);
      sqf.Q.value = 4.2;
      sq.frequency.setValueAtTime(opening ? 320 : 520, t);
      sq.frequency.exponentialRampToValueAtTime(opening ? 580 : 210, t + 0.24);
      sqg.gain.setValueAtTime(0.001, t);
      sqg.gain.linearRampToValueAtTime(0.065, t + 0.04);
      sqg.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
      sq.connect(sqf).connect(sqg).connect(c.destination);
      sq.start(t);
      sq.stop(t + 0.30);

      if (!opening) {
        // Firm mechanical iron stop clunk as valve locks shut
        const th = c.createOscillator();
        const tg = c.createGain();
        th.type = 'sine';
        th.frequency.setValueAtTime(132, t + 0.14);
        th.frequency.exponentialRampToValueAtTime(46, t + 0.26);
        tg.gain.setValueAtTime(0.001, t + 0.14);
        tg.gain.linearRampToValueAtTime(0.14, t + 0.155);
        tg.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
        th.connect(tg).connect(c.destination);
        th.start(t + 0.14);
        th.stop(t + 0.30);
      }

      if (noiseBuf) {
        const src = c.createBufferSource();
        src.buffer = noiseBuf;
        const bp = c.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(opening ? 1950 : 1650, t + 0.04);
        bp.frequency.exponentialRampToValueAtTime(opening ? 1150 : 620, t + (opening ? 0.52 : 0.34));
        bp.Q.value = 1.25;
        const ng = c.createGain();
        ng.gain.setValueAtTime(0.001, t + 0.04);
        ng.gain.linearRampToValueAtTime(opening ? 0.12 : 0.075, t + 0.10);
        ng.gain.exponentialRampToValueAtTime(0.001, t + (opening ? 0.54 : 0.36));
        src.connect(bp).connect(ng).connect(c.destination);
        src.start(t + 0.04, Math.random() * 0.1, opening ? 0.52 : 0.35);
      }
    }

    function playDesertWind() {
      if (!state.soundEnabled) return;
      const c = ensureCtx();
      if (!c || !noiseBuf) return;
      const t = c.currentTime;
      const src = c.createBufferSource();
      src.buffer = noiseBuf;
      src.loop = true;
      const bp = c.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(340, t);
      bp.frequency.exponentialRampToValueAtTime(780, t + 0.55);
      bp.frequency.exponentialRampToValueAtTime(280, t + 1.15);
      bp.Q.value = 3.2;
      const g = c.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.085, t + 0.35);
      g.gain.exponentialRampToValueAtTime(0.001, t + 1.20);
      src.connect(bp).connect(g).connect(c.destination);
      src.start(t);
      src.stop(t + 1.24);
    }

    function playKettleWhistle() {
      if (!state.soundEnabled) return;
      const c = ensureCtx();
      if (!c) return;
      const t = c.currentTime;
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(1480, t);
      o.frequency.exponentialRampToValueAtTime(2040, t + 0.35);
      o.frequency.exponentialRampToValueAtTime(1820, t + 0.65);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.06, t + 0.14);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.68);
      o.connect(g).connect(c.destination);
      o.start(t);
      o.stop(t + 0.72);
    }

    function playKettleLid(opening) {
      if (!state.soundEnabled) return;
      const c = ensureCtx();
      if (!c) return;
      const t = c.currentTime;
      // Authentic metallic cast-iron lid scrape/clink (inharmonic iron partials + rim click!)
      const partials = opening
        ? [[640, 0.082, 0.17], [1245, 0.062, 0.14], [1920, 0.044, 0.11], [2860, 0.030, 0.085]]
        : [[540, 0.095, 0.16], [1085, 0.072, 0.13], [1740, 0.048, 0.10], [2590, 0.032, 0.08]];
      partials.forEach(([f, vol, dur], idx) => {
        const off = opening ? idx * 0.008 : 0.014 + idx * 0.004;
        const o = c.createOscillator();
        const g = c.createGain();
        o.type = idx === 0 ? 'triangle' : 'sine';
        o.frequency.setValueAtTime(f + Math.random() * 24, t + off);
        o.frequency.exponentialRampToValueAtTime(f * (opening ? 1.03 : 0.96), t + off + dur);
        g.gain.setValueAtTime(0.001, t + off);
        g.gain.linearRampToValueAtTime(vol, t + off + 0.005);
        g.gain.exponentialRampToValueAtTime(0.001, t + off + dur);
        o.connect(g).connect(c.destination);
        o.start(t + off);
        o.stop(t + off + dur + 0.02);
      });
      // Crisp metallic contact transient
      if (noiseBuf) {
        const click = c.createBufferSource();
        click.buffer = noiseBuf;
        const hp = c.createBiquadFilter();
        hp.type = 'bandpass';
        hp.frequency.value = opening ? 3200 : 2600;
        hp.Q.value = 3.6;
        const cg = c.createGain();
        cg.gain.setValueAtTime(0.001, t);
        cg.gain.linearRampToValueAtTime(opening ? 0.085 : 0.10, t + 0.004);
        cg.gain.exponentialRampToValueAtTime(0.001, t + 0.045);
        click.connect(hp).connect(cg).connect(c.destination);
        click.start(t, Math.random() * 0.1, 0.055);
      }
      // Solid cast-iron settle clank when closing lid
      if (!opening) {
        const cl = c.createOscillator();
        const clg = c.createGain();
        cl.type = 'triangle';
        cl.frequency.setValueAtTime(215, t + 0.012);
        cl.frequency.exponentialRampToValueAtTime(92, t + 0.095);
        clg.gain.setValueAtTime(0.095, t + 0.012);
        clg.gain.exponentialRampToValueAtTime(0.001, t + 0.105);
        cl.connect(clg).connect(c.destination);
        cl.start(t + 0.012);
        cl.stop(t + 0.12);
      }
      // Warm rising steam puff when opening lid
      if (opening && noiseBuf) {
        const src = c.createBufferSource();
        src.buffer = noiseBuf;
        const bp = c.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(2200, t + 0.045);
        bp.frequency.exponentialRampToValueAtTime(1250, t + 0.36);
        bp.Q.value = 1.4;
        const ng = c.createGain();
        ng.gain.setValueAtTime(0.001, t + 0.045);
        ng.gain.linearRampToValueAtTime(0.068, t + 0.105);
        ng.gain.exponentialRampToValueAtTime(0.001, t + 0.38);
        src.connect(bp).connect(ng).connect(c.destination);
        src.start(t + 0.045, Math.random() * 0.1, 0.36);
      }
    }

    function playBottleClink(fell = false) {
      if (!state.soundEnabled) return;
      const c = ensureCtx();
      if (!c) return;
      const t = c.currentTime;
      // Bright crystalline glass bottle ringing chime (on tap, roll, fall or coyote touch!)
      const strikes = fell
        ? [[0.00, 1.0, 1.0], [0.075, 0.91, 0.72], [0.155, 0.84, 0.48]]
        : [[0.00, 1.0, 0.88]];
      const ringPartials = [2380, 3620, 4890];
      strikes.forEach(([off, pitchMul, ampMul]) => {
        ringPartials.forEach((baseF, idx) => {
          const o = c.createOscillator();
          const g = c.createGain();
          o.type = 'sine';
          const f = (baseF + (Math.random() - 0.5) * 65) * pitchMul;
          const dur = (idx === 0 ? 0.28 : (idx === 1 ? 0.21 : 0.15)) * (fell ? 1.1 : 0.95);
          const vol = (idx === 0 ? 0.068 : (idx === 1 ? 0.044 : 0.026)) * ampMul;
          o.frequency.setValueAtTime(f, t + off);
          o.frequency.exponentialRampToValueAtTime(f * 0.992, t + off + dur);
          g.gain.setValueAtTime(0.001, t + off);
          g.gain.linearRampToValueAtTime(vol, t + off + 0.003);
          g.gain.exponentialRampToValueAtTime(0.001, t + off + dur);
          o.connect(g).connect(c.destination);
          o.start(t + off);
          o.stop(t + off + dur + 0.02);
        });
      });
      // Crisp tiny glass-on-glass/wood tap tick
      if (noiseBuf) {
        const src = c.createBufferSource();
        src.buffer = noiseBuf;
        const hp = c.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = 4200;
        const ng = c.createGain();
        ng.gain.setValueAtTime(fell ? 0.065 : 0.045, t);
        ng.gain.exponentialRampToValueAtTime(0.001, t + 0.022);
        src.connect(hp).connect(ng).connect(c.destination);
        src.start(t, Math.random() * 0.1, 0.03);
      }
    }

    function playLassoThud(power = 1.0) {
      if (!state.soundEnabled) return;
      const c = ensureCtx();
      if (!c) return;
      const t = c.currentTime;
      const p = Math.max(0.6, Math.min(1.4, power || 1.0));
      // Muffled low woody thud (similar to tapping the oak barrel) + soft low-passed hemp rope rustle!
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(118 + Math.random() * 14, t);
      o.frequency.exponentialRampToValueAtTime(44, t + 0.14);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.125 * p, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.155);
      o.connect(g).connect(c.destination);
      o.start(t);
      o.stop(t + 0.17);

      if (noiseBuf) {
        const src = c.createBufferSource();
        src.buffer = noiseBuf;
        const lp = c.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(360, t);
        lp.frequency.exponentialRampToValueAtTime(140, t + 0.10);
        const ng = c.createGain();
        ng.gain.setValueAtTime(0.001, t);
        ng.gain.linearRampToValueAtTime(0.068 * p, t + 0.01);
        ng.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
        src.connect(lp).connect(ng).connect(c.destination);
        src.start(t, Math.random() * 0.12, 0.13);
      }
    }

    function playBarrelThump() {
      if (!state.soundEnabled) return;
      const c = ensureCtx();
      if (!c) return;
      const t = c.currentTime;
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(145, t);
      o.frequency.exponentialRampToValueAtTime(52, t + 0.15);
      g.gain.setValueAtTime(0.14, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.17);
      o.connect(g).connect(c.destination);
      o.start(t);
      o.stop(t + 0.19);
    }

    function playCoyoteYip() {
      if (!state.soundEnabled) return;
      const c = ensureCtx();
      if (!c) return;
      const t = c.currentTime;
      [[640, 1180, 0, 0.09], [780, 1340, 0.11, 0.10]].forEach(([f0, f1, off, dur]) => {
        const o = c.createOscillator();
        const g = c.createGain();
        o.type = 'triangle';
        o.frequency.setValueAtTime(f0, t + off);
        o.frequency.exponentialRampToValueAtTime(f1, t + off + dur);
        g.gain.setValueAtTime(0.001, t + off);
        g.gain.linearRampToValueAtTime(0.10, t + off + 0.02);
        g.gain.exponentialRampToValueAtTime(0.001, t + off + dur + 0.03);
        o.connect(g).connect(c.destination);
        o.start(t + off);
        o.stop(t + off + dur + 0.04);
      });
    }

    function playFireIgnite() {
      if (!state.soundEnabled) return;
      const c = ensureCtx();
      if (!c || !noiseBuf) return;
      const t = c.currentTime;
      const src = c.createBufferSource();
      src.buffer = noiseBuf;
      const bp = c.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(520, t);
      bp.frequency.exponentialRampToValueAtTime(1680, t + 0.14);
      bp.frequency.exponentialRampToValueAtTime(340, t + 0.55);
      bp.Q.value = 1.6;
      const g = c.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.14, t + 0.07);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.58);
      src.connect(bp).connect(g).connect(c.destination);
      src.start(t, Math.random() * 0.1, 0.60);
    }

    function playBottlePop() {
      if (!state.soundEnabled) return;
      const c = ensureCtx();
      if (!c) return;
      const t = c.currentTime;
      // Pressurized glass pop + crystalline glass shatter burst!
      const pop = c.createOscillator();
      const pg = c.createGain();
      pop.type = 'sine';
      pop.frequency.setValueAtTime(240, t);
      pop.frequency.exponentialRampToValueAtTime(62, t + 0.10);
      pg.gain.setValueAtTime(0.22, t);
      pg.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
      pop.connect(pg).connect(c.destination);
      pop.start(t); pop.stop(t + 0.14);
      [2350, 1890, 1420, 2780].forEach((f, idx) => {
        const off = 0.015 + idx * 0.025;
        const o = c.createOscillator();
        const g = c.createGain();
        o.type = 'triangle';
        o.frequency.setValueAtTime(f + Math.random() * 140, t + off);
        o.frequency.exponentialRampToValueAtTime(f * 0.72, t + off + 0.09);
        g.gain.setValueAtTime(0.07, t + off);
        g.gain.exponentialRampToValueAtTime(0.001, t + off + 0.10);
        o.connect(g).connect(c.destination);
        o.start(t + off); o.stop(t + off + 0.12);
      });
      if (noiseBuf) {
        const src = c.createBufferSource();
        src.buffer = noiseBuf;
        const hp = c.createBiquadFilter();
        hp.type = 'highpass'; hp.frequency.value = 2200;
        const ng = c.createGain();
        ng.gain.setValueAtTime(0.11, t);
        ng.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
        src.connect(hp).connect(ng).connect(c.destination);
        src.start(t, Math.random() * 0.1, 0.24);
      }
    }

    return {
      ensureCtx, playCrunch, playShatter, playRespawn, playCoin, playPour, playToxic, playUnlock,
      playSpicePop, playAcidDissolve, playWhoosh, playBurntFail, playGoldenCrit, playFireworkPop, playRaccoonChirp,
      playThermosTwist, playWoodScratch, playPitcherFizz, playLabBubbles, playValveTurn,
      playDesertWind, playKettleWhistle, playKettleLid, playBottleClink, playLassoThud, playBarrelThump, playCoyoteYip,
      playFireIgnite, playBottlePop
    };
  })();

  /* ================================================================
     4. ECONOMY & MATH HELPERS
     ================================================================ */
  function getLvl(id) { return state.upgrades[id] || 0; }
  function getUpgradeCost(upg) { return Math.floor(upg.baseCost * Math.pow(upg.scale, getLvl(upg.id))); }

  // ==================== TACTILE HAPTIC FEEDBACK (iOS 18+/26 NATIVE SWITCH LABEL + ANDROID VIBRATE) ====================
  const Haptics = (() => {
    const iosLabel = document.getElementById('ios-haptic-label');
    const iosSwitch = document.getElementById('ios-haptic-switch');
    const stageOverlay = document.getElementById('stage-haptic-overlay');
    if (iosLabel) iosLabel.addEventListener('click', (e) => e.stopPropagation());
    if (iosSwitch) iosSwitch.addEventListener('click', (e) => e.stopPropagation());
    if (stageOverlay) stageOverlay.addEventListener('click', (e) => e.stopPropagation());
    const ua = navigator.userAgent || '';
    const isIOS = /iP(hone|ad|od)/.test(ua)
      || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const isMacDesktop = !isIOS && /Mac/.test(navigator.platform || ua);
    const hasNativeVibrate = typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
    let lastPulseMs = 0;

    // On iOS 18+/26 Safari, a real finger tap hitting <label for="ios-haptic-switch"> triggers hardware Taptic Engine!
    function syncOverlay() {
      if (!stageOverlay) return;
      const isBurnt = typeof chipState !== 'undefined' && chipState && chipState.variant === 'burnt';
      const wantActive = isIOS && state.hapticsEnabled !== false && activeTab === 'game' && !isBurnt;
      stageOverlay.classList.toggle('active', wantActive);
    }

    function fireIosTaptic() {
      if (!iosLabel) return;
      try { iosLabel.click(); } catch (_) {}
    }

    function trigger(kind = 'tap', fromStageTap = false) {
      if (state.hapticsEnabled === false) return;
      const now = performance.now();
      const minGap = kind === 'shatter' ? 0 : (kind === 'crit' ? 16 : 24);
      if (now - lastPulseMs < minGap) return;
      lastPulseMs = now;

      if (hasNativeVibrate) {
        try {
          if (kind === 'shatter') navigator.vibrate([20, 22, 34]);
          else if (kind === 'crit') navigator.vibrate([12, 16, 16]);
          else if (kind === 'ui') navigator.vibrate(8);
          else navigator.vibrate(9);
          return;
        } catch (_) {}
      }
      // On iOS stage taps, the native <label id="stage-haptic-overlay"> physically handles the trusted Taptic Engine pulse!
      // Only fire fallback programmatic label click for non-stage UI triggers.
      if (isIOS && !fromStageTap) {
        fireIosTaptic();
      }
    }

    function getPlatformInfo() {
      return { isIOS, isMacDesktop, hasNativeVibrate };
    }

    return { trigger, syncOverlay, getPlatformInfo };
  })();

