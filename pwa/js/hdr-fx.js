/* ХРУСТИМ! Module 3: True WebGPU EDR (HDR > 1.0) Overlay & SDR Fallback */
'use strict';

  // ==================== TRUE WEBGPU EDR (HDR > 1.0) OVERLAY LAYER + HONEST SDR FALLBACK ====================
  const HdrFxLayer = (() => {
    const MAX_INSTANCES = 360;
    const FLOATS_PER_INST = 12; // 3 x vec4<f32> = 48 bytes
    const WGSL_SHADER = `
      struct Uniforms {
        viewport: vec2<f32>,
        _pad: vec2<f32>,
      };

      @group(0) @binding(0) var<uniform> u: Uniforms;

      struct VsIn {
        @builtin(vertex_index) vid: u32,
        @location(0) posSize: vec4<f32>,
        @location(1) colorAlpha: vec4<f32>,
        @location(2) params: vec4<f32>,
      };

      struct VsOut {
        @builtin(position) clipPos: vec4<f32>,
        @location(0) local: vec2<f32>,
        @location(1) color: vec3<f32>,
        @location(2) alpha: f32,
        @location(3) kind: f32,
        @location(4) extra: f32,
        @location(5) pxPos: vec2<f32>,
      };

      @vertex
      fn vs_main(in: VsIn) -> VsOut {
        var corners = array<vec2<f32>, 6>(
          vec2<f32>(-1.0, -1.0),
          vec2<f32>( 1.0, -1.0),
          vec2<f32>(-1.0,  1.0),
          vec2<f32>(-1.0,  1.0),
          vec2<f32>( 1.0, -1.0),
          vec2<f32>( 1.0,  1.0)
        );
        let c = corners[in.vid];
        let scaled = c * in.posSize.zw;
        let ca = cos(in.params.x);
        let sa = sin(in.params.x);
        let rot = vec2<f32>(
          scaled.x * ca - scaled.y * sa,
          scaled.x * sa + scaled.y * ca
        );
        let px = in.posSize.xy + rot;
        let ndc = vec2<f32>(
          (px.x / max(u.viewport.x, 1.0)) * 2.0 - 1.0,
          1.0 - (px.y / max(u.viewport.y, 1.0)) * 2.0
        );

        var out: VsOut;
        out.clipPos = vec4<f32>(ndc, 0.0, 1.0);
        out.local = c;
        out.color = in.colorAlpha.rgb;
        out.alpha = in.colorAlpha.a;
        out.kind = in.params.y;
        out.extra = in.params.z;
        out.pxPos = px;
        return out;
      }

      @fragment
      fn fs_main(in: VsOut) -> @location(0) vec4<f32> {
        let p = in.local;
        var shape: f32 = 0.0;
        var boost: f32 = 1.0;

        if (in.kind > 4.5) {
          // Kind 5: Optical 4-point starburst specular glint (sun, bulbs, snow crystals, metallic thermos & chip highlights!)
          let r2 = dot(p, p);
          if (r2 >= 1.0) { discard; }
          let core = exp(-r2 * 18.0);
          let rayX = exp(-abs(p.y) * 14.0) * exp(-abs(p.x) * 3.0);
          let rayY = exp(-abs(p.x) * 14.0) * exp(-abs(p.y) * 3.0);
          let halo = pow(max(0.0, 1.0 - r2), 2.8) * 0.28;
          shape = clamp(core + (rayX + rayY) * 0.56 + halo, 0.0, 1.0);
          boost = 0.72 + core * 0.78;
        } else if (in.kind > 3.5) {
          // Calibration bar: exact unclamped linear HDR luminance (1.0 / 2.0 / 3.0 / 4.0) with premultiplied alpha
          let a = clamp(in.alpha, 0.0, 1.0);
          let rgb = in.color * a;
          return vec4<f32>(rgb, a);
        } else if (in.kind > 2.5) {
          // Expanding HDR energy shockwave ring (d*d avoids WGSL pow(negative) NaN on Apple Metal!)
          let r = length(p);
          let thickness = max(0.06, in.extra);
          let d = (r - 0.78) / thickness;
          let band = exp(-(d * d));
          let edgeMask = 1.0 - smoothstep(0.92, 1.0, r);
          shape = band * edgeMask;
        } else if (in.kind > 1.5) {
          // Soft pulsing toxic green HDR aura / spore orb
          let r2 = dot(p, p);
          if (r2 >= 1.0) { discard; }
          shape = pow(max(0.0, 1.0 - r2), 2.1);
        } else if (in.kind > 0.5) {
          // Directional HDR spark streak with blazing core
          let r2 = dot(p, p);
          if (r2 >= 1.0) { discard; }
          let core = exp(-r2 * 6.4);
          let tail = pow(max(0.0, 1.0 - r2), 1.8) * 0.44;
          shape = clamp(core + tail, 0.0, 1.0);
          boost = 0.72 + core * 0.62;
        } else {
          // Radial HDR flash / explosion core impulse
          let r2 = dot(p, p);
          if (r2 >= 1.0) { discard; }
          let hotCore = exp(-r2 * 5.0);
          let halo = pow(max(0.0, 1.0 - r2), 2.4) * 0.52;
          shape = clamp(hotCore + halo, 0.0, 1.0);
          boost = 0.66 + hotCore * 0.68;
        }

        // Feather smoothly at the top (behind status cards) and bottom of #stage-wrap -> ZERO hard horizontal cut!
        let topEdgeFade = smoothstep(2.0, 74.0, in.pxPos.y);
        let botEdgeFade = smoothstep(2.0, 22.0, u.viewport.y - in.pxPos.y);
        let a = clamp(shape * in.alpha * topEdgeFade * botEdgeFade, 0.0, 1.0);
        if (a < 0.001) { discard; }
        // Strict premultiplied alpha (rgb *= a) WITHOUT clamping RGB to 1.0 -> passes >1.0 into EDR buffer!
        let rgb = (in.color * boost) * a;
        return vec4<f32>(rgb, a);
      }
    `;

    // Note: Chip HDR uses strictly interior procedural Gaussian hotspots in overlayPipeline (ZERO silhouette texture cutout
    // & ZERO copyExternalImageToTexture -> 100% eliminates WebKit/Safari translucent double-outline ghosting!).

    const status = {
      backend: 'SDR fallback', // 'WebGPU EDR' | 'SDR fallback'
      ready: false,
      colorSpace: 'srgb',
      format: '2d-sdr',
      toneMapping: 'standard',
      fallbackReason: 'Инициализация WebGPU...',
      dpr: 1
    };

    let overlayCanvas = null;
    let stageEl = null;
    let resizeObs = null;
    let cssW = 0;
    let cssH = 0;
    let curDpr = 1;

    // Shared WebGPU resources (reused cleanly by both #hdr-fx-layer and #hdr-test-canvas)
    let gpuDevice = null;
    let gpuOverlayCtx = null;
    let sharedBgLayout = null;
    let overlayPipeline = null;
    let calPipeline = null;
    let lastIdlePoseX = -999;
    let lastIdlePoseY = -999;
    let lastIdlePoseSz = -999;
    let lastIdlePoseRot = -999;
    let uniformBuf = null;
    let uniformBindGroup = null;
    let instanceBuf = null;
    const instanceData = new Float32Array(MAX_INSTANCES * FLOATS_PER_INST);
    const uniformData = new Float32Array(4);

    // Canvas 2D SDR fallback context
    let ctx2d = null;

    // On-demand rAF loop state (completely stops when idle to prevent battery drain / heat!)
    let rafId = null;
    let lastFrameMs = 0;
    let needsClear = false;
    let toxMoteAcc = 0;
    let enabled = true;
    let performanceMode = false;
    let stageOffsetDx = 0;
    let stageOffsetDy = 0;
    let getSceneCtxFn = null;
    const statusListeners = [];

    function refreshStageOffsets() {
      if (typeof gameShell !== 'undefined' && gameShell && stageEl) {
        const sr = gameShell.getBoundingClientRect();
        const tr = stageEl.getBoundingClientRect();
        stageOffsetDx = tr.left - sr.left;
        stageOffsetDy = tr.top - sr.top;
      } else if (typeof bgMapCache !== 'undefined') {
        stageOffsetDx = bgMapCache.stageDx || 0;
        stageOffsetDy = bgMapCache.stageDy || 0;
      }
    }

    // Transient HDR particle pools (tap flashes, CRIT/shatter sparks, shockwaves, toxic spores)
    const fxItems = [];
    const toxSpores = [];

    // Settings "Тест HDR" calibration canvas state
    let testCanvas = null;
    let testGpuCtx = null;
    let testCtx2d = null;
    let testUniformBuf = null;
    let testUniformBG = null;
    let testInstBuf = null;
    let testResizeObs = null;

    function notifyStatus() {
      for (const fn of statusListeners) {
        try { fn(getStatus()); } catch (_) {}
      }
    }

    function replaceCanvasFresh(oldCanvas) {
      if (!oldCanvas || !oldCanvas.parentNode) return oldCanvas;
      const fresh = document.createElement('canvas');
      if (oldCanvas.id) fresh.id = oldCanvas.id;
      if (oldCanvas.className) fresh.className = oldCanvas.className;
      if (oldCanvas.hasAttribute('aria-hidden')) fresh.setAttribute('aria-hidden', oldCanvas.getAttribute('aria-hidden'));
      oldCanvas.parentNode.replaceChild(fresh, oldCanvas);
      return fresh;
    }

    function configureWebGpuCanvas(targetCanvas, device, preferredSpace) {
      if (targetCanvas.width < 2) targetCanvas.width = 2;
      if (targetCanvas.height < 2) targetCanvas.height = 2;
      const ctx = targetCanvas.getContext('webgpu');
      if (!ctx) return { ok: false, reason: 'canvas.getContext("webgpu") вернул null' };

      const trySpaces = preferredSpace ? [preferredSpace] : ['display-p3', 'srgb'];
      let chosenSpace = null;
      let lastErr = '';

      for (const cs of trySpaces) {
        try {
          ctx.configure({
            device,
            format: 'rgba16float',
            alphaMode: 'premultiplied',
            toneMapping: { mode: 'extended' },
            colorSpace: cs
          });
          chosenSpace = cs;
          break;
        } catch (err) {
          lastErr = (err && err.message) ? String(err.message) : 'конфигурация отклонена';
        }
      }

      if (!chosenSpace) {
        return {
          ok: false,
          reason: 'rgba16float / extended toneMapping не поддерживается' + (lastErr ? ' (' + lastErr.slice(0, 72) + ')' : '')
        };
      }

      if (typeof ctx.getConfiguration === 'function') {
        try {
          const cfg = ctx.getConfiguration();
          if (!cfg || cfg.format !== 'rgba16float') {
            return { ok: false, reason: 'Swapchain не применил формат rgba16float' };
          }
          if (!cfg.toneMapping || cfg.toneMapping.mode !== 'extended') {
            return { ok: false, reason: 'Браузер не поддержал toneMapping: extended (EDR)' };
          }
          chosenSpace = cfg.colorSpace || chosenSpace;
        } catch (_) {}
      }

      return { ok: true, ctx, colorSpace: chosenSpace };
    }

    function applyCanvasSize(c, w, h) {
      const maxDpr = performanceMode ? 1 : 2;
      const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
      curDpr = dpr;
      status.dpr = Number(dpr.toFixed(2));
      const bw = Math.max(1, Math.round(w * dpr));
      const bh = Math.max(1, Math.round(h * dpr));
      if (c.width !== bw || c.height !== bh) {
        c.width = bw;
        c.height = bh;
      }
      if (ctx2d) {
        ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
    }

    function fallbackTo2D(reason) {
      gpuOverlayCtx = null;
      status.backend = 'SDR fallback';
      status.format = '2d-sdr';
      status.toneMapping = 'standard';
      status.colorSpace = 'srgb';
      status.fallbackReason = reason || 'WebGPU EDR недоступен';
      status.ready = true;

      if (overlayCanvas) {
        // Replace canvas node cleanly in case getContext('webgpu') already locked it!
        let c2 = null;
        try { c2 = overlayCanvas.getContext('2d'); } catch (_) {}
        if (!c2) {
          overlayCanvas = replaceCanvasFresh(overlayCanvas);
          try { c2 = overlayCanvas.getContext('2d'); } catch (_) {}
        }
        ctx2d = c2;
        if (cssW > 0 && cssH > 0) applyCanvasSize(overlayCanvas, cssW, cssH);
      }
      notifyStatus();
      if (testCanvas) renderTestCanvasNow();
    }

    function createPipelines(device) {
      const shaderMod = device.createShaderModule({ code: WGSL_SHADER });
      const bgLayout = device.createBindGroupLayout({
        entries: [{
          binding: 0,
          visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT,
          buffer: { type: 'uniform' }
        }]
      });
      sharedBgLayout = bgLayout;
      const pipeLayout = device.createPipelineLayout({ bindGroupLayouts: [bgLayout] });

      const vertexState = {
        module: shaderMod,
        entryPoint: 'vs_main',
        buffers: [{
          arrayStride: FLOATS_PER_INST * 4,
          stepMode: 'instance',
          attributes: [
            { shaderLocation: 0, offset: 0, format: 'float32x4' },
            { shaderLocation: 1, offset: 16, format: 'float32x4' },
            { shaderLocation: 2, offset: 32, format: 'float32x4' }
          ]
        }]
      };

      overlayPipeline = device.createRenderPipeline({
        layout: pipeLayout,
        vertex: vertexState,
        fragment: {
          module: shaderMod,
          entryPoint: 'fs_main',
          targets: [{
            format: 'rgba16float',
            blend: {
              color: { srcFactor: 'one', dstFactor: 'one', operation: 'add' },
              alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha', operation: 'add' }
            }
          }]
        },
        primitive: { topology: 'triangle-list' }
      });

      calPipeline = device.createRenderPipeline({
        layout: pipeLayout,
        vertex: vertexState,
        fragment: {
          module: shaderMod,
          entryPoint: 'fs_main',
          targets: [{ format: 'rgba16float' }]
        },
        primitive: { topology: 'triangle-list' }
      });

      uniformBuf = device.createBuffer({
        size: 16,
        usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST
      });
      uniformBindGroup = device.createBindGroup({
        layout: bgLayout,
        entries: [{ binding: 0, resource: { buffer: uniformBuf } }]
      });
      instanceBuf = device.createBuffer({
        size: MAX_INSTANCES * FLOATS_PER_INST * 4,
        usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST
      });
    }

    function markChipTextureDirty() {
      // No GPU chip silhouette texture is uploaded -> zero copyExternalImageToTexture stalls or edge ghosting!
    }

    async function init(canvasEl, containerEl, sceneCtxProvider) {
      overlayCanvas = canvasEl;
      stageEl = containerEl;
      getSceneCtxFn = sceneCtxProvider;
      if (!overlayCanvas || !stageEl) return;

      const updateSizeFromRect = (w, h) => {
        if (!w || !h || w < 2 || h < 2) return;
        cssW = w;
        cssH = h;
        refreshStageOffsets();
        if (overlayCanvas) applyCanvasSize(overlayCanvas, cssW, cssH);
        if (rafId === null) {
          if (enabled && !performanceMode) refreshSceneLighting();
          else if (needsClear) clearFrame();
        }
      };

      const initRect = stageEl.getBoundingClientRect();
      updateSizeFromRect(initRect.width, initRect.height);

      if (typeof ResizeObserver !== 'undefined') {
        resizeObs = new ResizeObserver((entries) => {
          for (const ent of entries) {
            const r = ent.contentRect;
            updateSizeFromRect(r.width, r.height);
          }
        });
        resizeObs.observe(stageEl);
      } else {
        window.addEventListener('resize', () => {
          const r = stageEl.getBoundingClientRect();
          updateSizeFromRect(r.width, r.height);
        });
      }

      if (typeof navigator === 'undefined' || !navigator.gpu) {
        fallbackTo2D('WebGPU (navigator.gpu) недоступен в этом браузере');
        return;
      }

      try {
        let adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
        if (!adapter) adapter = await navigator.gpu.requestAdapter();
        if (!adapter) {
          fallbackTo2D('WebGPU адаптер не найден на устройстве');
          return;
        }
        const device = await adapter.requestDevice();
        if (!device) {
          fallbackTo2D('Не удалось инициализировать WebGPU устройство');
          return;
        }

        const cfgRes = configureWebGpuCanvas(overlayCanvas, device, null);
        if (!cfgRes.ok) {
          fallbackTo2D(cfgRes.reason);
          return;
        }

        gpuDevice = device;
        gpuOverlayCtx = cfgRes.ctx;
        createPipelines(device);

        device.lost.then(() => {
          if (status.backend === 'WebGPU EDR') {
            gpuDevice = null;
            fallbackTo2D('WebGPU контекст был сброшен системой');
          }
        }).catch(() => {});
        try {
          device.addEventListener('uncapturederror', (ev) => {
            if (status.backend === 'WebGPU EDR') {
              const msg = ev && ev.error && ev.error.message ? ev.error.message.slice(0, 72) : 'WebGPU validation error';
              fallbackTo2D('WebGPU ошибка: ' + msg);
            }
          });
        } catch (_) {}

        status.backend = 'WebGPU EDR';
        status.format = 'rgba16float';
        status.toneMapping = 'extended';
        status.colorSpace = cfgRes.colorSpace;
        status.fallbackReason = '';
        status.ready = true;

        if (cssW > 0 && cssH > 0) applyCanvasSize(overlayCanvas, cssW, cssH);
        clearFrame();
        notifyStatus();
        if (testCanvas) mountTestCanvas(testCanvas);
        refreshSceneLighting();
        syncAmbientState();
      } catch (err) {
        fallbackTo2D('Ошибка запуска WebGPU: ' + (err && err.message ? err.message.slice(0, 80) : 'неизвестно'));
      }
    }

    function getSceneInfo() {
      if (typeof getSceneCtxFn === 'function') return getSceneCtxFn();
      return { visible: false, toxIntensity: 0, overdrive: false, chipX: cssW * 0.5, chipY: cssH * 0.5, chipSize: 220, shattering: false };
    }

    function clearFrame() {
      if (!overlayCanvas || cssW < 2 || cssH < 2 || overlayCanvas.width < 2 || overlayCanvas.height < 2) return;
      if (status.backend === 'WebGPU EDR' && gpuDevice && gpuOverlayCtx) {
        try {
          const tex = gpuOverlayCtx.getCurrentTexture();
          const enc = gpuDevice.createCommandEncoder();
          const pass = enc.beginRenderPass({
            colorAttachments: [{
              view: tex.createView(),
              clearValue: { r: 0, g: 0, b: 0, a: 0 },
              loadOp: 'clear',
              storeOp: 'store'
            }]
          });
          pass.end();
          gpuDevice.queue.submit([enc.finish()]);
          needsClear = false;
        } catch (_) {}
      } else if (ctx2d) {
        ctx2d.clearRect(0, 0, cssW, cssH);
        needsClear = false;
      }
    }

    function stopLoop(doClear = true) {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      if (doClear && needsClear) clearFrame();
    }

    function ensureRunning() {
      if (!enabled || document.hidden) return;
      const sc = getSceneInfo();
      if (!sc.visible) return;
      if (rafId === null) {
        lastFrameMs = performance.now();
        rafId = requestAnimationFrame(tick);
      }
    }

    function pushItem(item) {
      if (!enabled) return;
      if (fxItems.length >= MAX_INSTANCES - 48) {
        fxItems.shift();
      }
      fxItems.push(item);
      ensureRunning();
    }

    // 1. Tap flash & crisp sparks (linear HDR peaks ~2.0–3.5 for 150–300ms; capped in Performance mode!)
    // 2. CRIT impulse & golden sparks (linear HDR peaks ~3.0–5.0 with snappy decay; capped in Performance mode!)
    function spawnTap(x, y, isCrit = false, overdrive = false) {
      if (!enabled) return;
      const sc = getSceneInfo();
      if (!sc.visible) return;
      const pMul = performanceMode ? 0.78 : 1.0;

      if (isCrit) {
        // CRIT blazing core impulse + HDR ring + golden directional sparks
        pushItem({
          kind: 0, x, y, vx: 0, vy: 0, drag: 1,
          hw: 24, hh: 24, grow: 260, angle: 0, extra: 0,
          r: (overdrive ? 1.35 : 4.3) * pMul,
          g: (overdrive ? 4.4 : 3.4) * pMul,
          b: (overdrive ? 1.65 : 1.15) * pMul,
          alpha: 0.94, age: 0, maxAge: 0.24
        });
        if (!performanceMode) {
          pushItem({
            kind: 3, x, y, vx: 0, vy: 0, drag: 1,
            hw: 14, hh: 14, grow: 320, angle: 0, extra: 0.14,
            r: overdrive ? 1.2 : 3.6,
            g: overdrive ? 3.8 : 2.9,
            b: overdrive ? 1.5 : 1.0,
            alpha: 0.85, age: 0, maxAge: 0.28
          });
        }
        const count = performanceMode ? 5 : 15;
        for (let i = 0; i < count; i++) {
          const ang = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.34;
          const spd = 210 + Math.random() * 290;
          const lum = (3.2 + Math.random() * 1.6) * pMul; // 3.2 – 4.8 linear HDR (capped in perf mode)
          pushItem({
            kind: 1,
            x: x + Math.cos(ang) * 4,
            y: y + Math.sin(ang) * 4,
            vx: Math.cos(ang) * spd,
            vy: Math.sin(ang) * spd,
            drag: 0.90,
            hw: 11 + Math.random() * 9,
            hh: 2.3 + Math.random() * 1.4,
            grow: 0,
            angle: ang,
            extra: 0,
            r: overdrive ? lum * 0.32 : lum,
            g: overdrive ? lum : lum * (0.72 + Math.random() * 0.16),
            b: overdrive ? lum * 0.40 : lum * 0.24,
            alpha: 0.96,
            age: 0,
            maxAge: 0.24 + Math.random() * 0.14
          });
        }
      } else {
        // Regular tap short flash + directional sparks
        pushItem({
          kind: 0, x, y, vx: 0, vy: 0, drag: 1,
          hw: 16, hh: 16, grow: 190, angle: 0, extra: 0,
          r: (overdrive ? 0.95 : 2.65) * pMul,
          g: (overdrive ? 2.85 : 2.28) * pMul,
          b: (overdrive ? 1.15 : 1.48) * pMul,
          alpha: 0.88, age: 0, maxAge: 0.175
        });
        if (!performanceMode) {
          pushItem({
            kind: 3, x, y, vx: 0, vy: 0, drag: 1,
            hw: 10, hh: 10, grow: 230, angle: 0, extra: 0.12,
            r: overdrive ? 0.85 : 2.25,
            g: overdrive ? 2.45 : 2.05,
            b: overdrive ? 1.05 : 1.55,
            alpha: 0.62, age: 0, maxAge: 0.21
          });
        }
        const count = performanceMode ? 3 : 8;
        for (let i = 0; i < count; i++) {
          const ang = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.52;
          const spd = 155 + Math.random() * 215;
          const lum = (2.1 + Math.random() * 1.35) * pMul;
          pushItem({
            kind: 1,
            x: x + Math.cos(ang) * 3,
            y: y + Math.sin(ang) * 3,
            vx: Math.cos(ang) * spd,
            vy: Math.sin(ang) * spd,
            drag: 0.91,
            hw: 8 + Math.random() * 7,
            hh: 1.9 + Math.random() * 1.1,
            grow: 0,
            angle: ang,
            extra: 0,
            r: overdrive ? lum * 0.34 : lum,
            g: overdrive ? lum : lum * (0.78 + Math.random() * 0.14),
            b: overdrive ? lum * 0.42 : lum * 0.36,
            alpha: 0.92,
            age: 0,
            maxAge: 0.18 + Math.random() * 0.11
          });
        }
      }
    }

    // 3. Full Chip Destruction (0% HP): explosive 3.0–5.0 HDR impulse + golden spark shower!
    function spawnShatter(x, y, overdrive = false) {
      if (!enabled) return;
      const sc = getSceneInfo();
      if (!sc.visible) return;
      const pMul = performanceMode ? 0.78 : 1.0;

      pushItem({
        kind: 0, x, y, vx: 0, vy: 0, drag: 1,
        hw: 36, hh: 36, grow: 420, angle: 0, extra: 0,
        r: (overdrive ? 1.6 : 5.0) * pMul,
        g: (overdrive ? 4.9 : 4.0) * pMul,
        b: (overdrive ? 1.9 : 1.55) * pMul,
        alpha: 0.98, age: 0, maxAge: 0.30
      });
      pushItem({
        kind: 3, x, y, vx: 0, vy: 0, drag: 1,
        hw: 18, hh: 18, grow: 520, angle: 0, extra: 0.15,
        r: (overdrive ? 1.3 : 4.2) * pMul,
        g: (overdrive ? 4.2 : 3.3) * pMul,
        b: (overdrive ? 1.6 : 1.1) * pMul,
        alpha: 0.92, age: 0, maxAge: 0.34
      });
      if (!performanceMode) {
        pushItem({
          kind: 3, x, y, vx: 0, vy: 0, drag: 1,
          hw: 10, hh: 10, grow: 340, angle: 0, extra: 0.12,
          r: overdrive ? 1.1 : 3.4,
          g: overdrive ? 3.5 : 2.8,
          b: overdrive ? 1.35 : 1.2,
          alpha: 0.78, age: 0, maxAge: 0.28
        });
      }

      const count = performanceMode ? 8 : 24;
      for (let i = 0; i < count; i++) {
        const ang = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.28;
        const spd = 230 + Math.random() * 340;
        const lum = (3.2 + Math.random() * 1.8) * pMul;
        pushItem({
          kind: 1,
          x: x + Math.cos(ang) * (6 + Math.random() * 14),
          y: y + Math.sin(ang) * (6 + Math.random() * 14),
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 30,
          drag: 0.905,
          hw: 12 + Math.random() * 12,
          hh: 2.4 + Math.random() * 1.6,
          grow: 0,
          angle: ang,
          extra: 0,
          r: overdrive ? lum * 0.30 : lum,
          g: overdrive ? lum : lum * (0.70 + Math.random() * 0.18),
          b: overdrive ? lum * 0.38 : lum * 0.20,
          alpha: 0.98,
          age: 0,
          maxAge: 0.28 + Math.random() * 0.18
        });
      }
    }

    // 4. Winter Fireworks in TRUE WebGPU EDR (> 1.0 linear HDR starbursts & vivid twinkling streaks!)
    function spawnFireworkBurst(x, y, rCol, gCol, bCol, scaleMul = 1.0) {
      if (!enabled) return;
      const sc = getSceneInfo();
      if (!sc.visible) return;
      const pMul = performanceMode ? 0.78 : 1.0;

      // Blazing photorealistic firework core flash + radial shock bloom
      pushItem({
        kind: 0, x, y, vx: 0, vy: 0, drag: 1,
        hw: 20 * scaleMul, hh: 20 * scaleMul, grow: 145 * scaleMul, angle: 0, extra: 0,
        r: Math.max(2.2, rCol * 4.6) * pMul,
        g: Math.max(2.2, gCol * 4.6) * pMul,
        b: Math.max(2.2, bCol * 4.6) * pMul,
        alpha: 0.96, age: 0, maxAge: 0.34
      });
      if (!performanceMode) {
        pushItem({
          kind: 2, x, y, vx: 0, vy: 0, drag: 1,
          hw: 36 * scaleMul, hh: 36 * scaleMul, grow: 230 * scaleMul, angle: 0, extra: 0,
          r: rCol * 3.1, g: gCol * 3.1, b: bCol * 3.1,
          alpha: 0.52, age: 0, maxAge: 0.48
        });
      }

      const count = performanceMode ? 6 : 18;
      for (let i = 0; i < count; i++) {
        const ang = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.16;
        const spd = (88 + Math.random() * 92) * scaleMul;
        const lum = (2.6 + Math.random() * 1.8) * pMul;
        pushItem({
          kind: 1,
          x, y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 14,
          drag: 0.945,
          hw: (9 + Math.random() * 8) * scaleMul,
          hh: 2.0 + Math.random() * 1.1,
          grow: 0,
          angle: ang,
          extra: 0,
          r: rCol * lum,
          g: gCol * lum,
          b: bCol * lum,
          alpha: 0.95,
          age: 0,
          maxAge: 0.52 + Math.random() * 0.44
        });
      }
    }

    function spawnFireworkRocket(x, y) {
      if (!enabled) return;
      const sc = getSceneInfo();
      if (!sc.visible) return;
      pushItem({
        kind: 1, x, y, vx: 0, vy: -310, drag: 0.985,
        hw: 14, hh: 2.4, grow: 0, angle: -Math.PI * 0.5, extra: 0,
        r: 3.4, g: 2.8, b: 1.4,
        alpha: 0.92, age: 0, maxAge: 0.48
      });
    }

    function spawnLabPulse(x, y) {
      if (!enabled) return;
      const sc = getSceneInfo();
      if (!sc.visible) return;
      pushItem({
        kind: 2, x, y, vx: 0, vy: -18, drag: 0.96,
        hw: 28, hh: 36, grow: 44, angle: 0, extra: 0,
        r: 0.55, g: 3.45, b: 1.25,
        alpha: 0.56, age: 0, maxAge: 0.58
      });
      for (let i = 0; i < 6; i++) {
        pushItem({
          kind: 0,
          x: x + (Math.random() - 0.5) * 26,
          y: y + (Math.random() - 0.5) * 34,
          vx: (Math.random() - 0.5) * 18,
          vy: -(38 + Math.random() * 54),
          drag: 0.98,
          hw: 4.5 + Math.random() * 4.5,
          hh: 4.5 + Math.random() * 4.5,
          grow: 0, angle: 0, extra: 0,
          r: 0.65, g: 3.25, b: 1.35,
          alpha: 0.72, age: 0, maxAge: 0.42 + Math.random() * 0.30
        });
      }
    }

    // 5. Realistic Photorealistic Scene HDR Lights: Brightest Areas, Sun, Optical Glints, Lamps, Bulbs & Bioreactor across ALL 5 Locations!
    // In Performance mode, skip continuous ambient scene & chip HDR lights to save GPU bandwidth on weak devices.
    function packSceneHdrLights(sc, nowSec, startIdx) {
      let c = startIdx;
      if (cssW < 2 || cssH < 2 || !enabled || performanceMode) return c;
      const loc = sc.loc || 'classic';
      const isNight = !!sc.isNight;
      const shimmer = (phase, amp = 0.08) => 1.0 + Math.sin(nowSec * 2.4 + phase) * amp;

      if (loc === 'summer') {
        if (!isNight) {
          // Summer Day: Radiant sunlit garden sky arch, dappled leaf highlights, sunlit terrace wood & glass pitcher glint!
          const sunX = cssW * 0.54, sunY = cssH * 0.16;
          if (c < MAX_INSTANCES) writeInstance(c++, sunX, sunY, cssW * 0.42, cssW * 0.30, 2.65, 2.38, 1.55, 0.30 * shimmer(0, 0.04), 0, 2.0, 0);
          if (c < MAX_INSTANCES) writeInstance(c++, sunX, sunY, cssW * 0.15, cssW * 0.12, 3.45, 3.05, 2.10, 0.44 * shimmer(0.7, 0.05), 0, 0.0, 0);
          if (c < MAX_INSTANCES) writeInstance(c++, cssW * 0.28, cssH * 0.20, cssW * 0.20, cssW * 0.16, 2.35, 2.15, 1.42, 0.20, 0, 2.0, 0);
          if (c < MAX_INSTANCES) writeInstance(c++, cssW * 0.78, cssH * 0.22, cssW * 0.18, cssW * 0.15, 2.35, 2.10, 1.38, 0.18, 0, 2.0, 0);
          // Bright sunlit wooden terrace edge bounce beneath chip
          if (c < MAX_INSTANCES) writeInstance(c++, cssW * 0.50, cssH * 0.86, cssW * 0.44, 34, 2.05, 1.88, 1.35, 0.16, 0, 2.0, 0);
          // Glass lemonade pitcher crisp sunlight specular glint (lower-right table)
          if (c < MAX_INSTANCES) writeInstance(c++, cssW * 0.91, cssH * 0.66, 13, 13, 3.15, 2.95, 2.30, 0.60 * shimmer(2.1, 0.10), 0.22, 5.0, 0);
        } else {
          // Summer Night: 6 warm tungsten Edison string-light bulbs aligned directly onto the hanging wire + crescent moon + fireflies + terrace bounce!
          const bulbs = [
            [0.175, 0.205, 0.0], [0.308, 0.224, 1.1], [0.445, 0.238, 2.2],
            [0.585, 0.236, 3.1], [0.728, 0.220, 4.3], [0.875, 0.198, 5.4]
          ];
          for (let i = 0; i < bulbs.length; i++) {
            const bx = cssW * bulbs[i][0], by = cssH * bulbs[i][1], ph = bulbs[i][2];
            const sh = shimmer(ph, 0.06);
            if (c < MAX_INSTANCES) writeInstance(c++, bx, by, 38, 38, 2.65, 1.98, 0.92, 0.30 * sh, 0, 2.0, 0);
            if (c < MAX_INSTANCES) writeInstance(c++, bx, by, 13.5, 13.5, 3.55, 2.85, 1.52, 0.74 * sh, 0, 0.0, 0);
          }
          // Glowing crescent moon + warm string-light reflection on terrace wood & fireflies
          if (c < MAX_INSTANCES) writeInstance(c++, cssW * 0.80, cssH * 0.17, 32, 32, 2.35, 2.50, 2.85, 0.26, 0, 2.0, 0);
          if (c < MAX_INSTANCES) writeInstance(c++, cssW * 0.50, cssH * 0.86, cssW * 0.38, 28, 2.0, 1.65, 0.95, 0.14, 0, 2.0, 0);
          if (c < MAX_INSTANCES) writeInstance(c++, cssW * 0.24, cssH * 0.53, 8.5, 8.5, 2.9, 2.5, 1.05, 0.60 * shimmer(1.6, 0.22), 0, 0.0, 0);
          if (c < MAX_INSTANCES) writeInstance(c++, cssW * 0.74, cssH * 0.47, 8, 8, 2.8, 2.4, 1.0, 0.56 * shimmer(3.8, 0.22), 0, 0.0, 0);
        }
      } else if (loc === 'winter') {
        if (!isNight) {
          // Winter Day: Crisp sunlit winter sky opening, bright sunlit snowdrifts behind table, metallic thermos rim & sparkling ornaments!
          if (c < MAX_INSTANCES) writeInstance(c++, cssW * 0.50, cssH * 0.17, cssW * 0.38, cssW * 0.26, 2.45, 2.58, 2.80, 0.28 * shimmer(0.3, 0.04), 0, 2.0, 0);
          // Brightest sunlit snow patches along pine snowcaps & snowy clearing
          if (c < MAX_INSTANCES) writeInstance(c++, cssW * 0.38, cssH * 0.74, cssW * 0.34, 42, 2.05, 2.22, 2.45, 0.18, 0, 2.0, 0);
          if (c < MAX_INSTANCES) writeInstance(c++, cssW * 0.16, cssH * 0.34, 44, 30, 2.0, 2.2, 2.45, 0.16, 0, 2.0, 0);
          if (c < MAX_INSTANCES) writeInstance(c++, cssW * 0.84, cssH * 0.36, 44, 30, 2.0, 2.2, 2.45, 0.16, 0, 2.0, 0);
          // Metallic stainless-steel thermos lid shoulder sun specular highlight
          if (c < MAX_INSTANCES) writeInstance(c++, cssW * 0.912, cssH * 0.695, 14, 14, 3.25, 3.35, 3.50, 0.66 * shimmer(1.2, 0.08), 0.25, 5.0, 0);
          // Sparkling tree ornaments & foreground frost glint
          if (c < MAX_INSTANCES) writeInstance(c++, cssW * 0.14, cssH * 0.44, 10, 10, 2.85, 1.65, 1.45, 0.44 * shimmer(2.0, 0.12), 0, 0.0, 0);
          if (c < MAX_INSTANCES) writeInstance(c++, cssW * 0.80, cssH * 0.43, 10, 10, 2.80, 2.50, 1.65, 0.46 * shimmer(3.5, 0.12), 0, 0.0, 0);
          if (c < MAX_INSTANCES) writeInstance(c++, cssW * 0.26, cssH * 0.78, 8.5, 8.5, 2.6, 2.9, 3.2, 0.44 * shimmer(4.4, 0.14), 0.4, 5.0, 0);
        } else {
          // Winter Night: Luminous moonlit sky clearing, snowy clearing reflection, Christmas pine fairy bulbs & steel thermos glint!
          if (c < MAX_INSTANCES) writeInstance(c++, cssW * 0.50, cssH * 0.20, cssW * 0.36, cssW * 0.24, 1.95, 2.25, 2.65, 0.20 * shimmer(0.4, 0.05), 0, 2.0, 0);
          if (c < MAX_INSTANCES) writeInstance(c++, cssW * 0.42, cssH * 0.75, cssW * 0.34, 38, 1.65, 1.95, 2.35, 0.14, 0, 2.0, 0);
          const treeLights = [
            [0.12, 0.44, 3.0, 1.10, 0.80, 0.0],
            [0.16, 0.34, 3.0, 2.40, 1.15, 1.4],
            [0.84, 0.43, 3.0, 2.30, 1.10, 2.5],
            [0.89, 0.31, 1.15, 2.55, 3.25, 3.7],
            [0.13, 0.59, 1.25, 2.65, 3.20, 4.9],
            [0.87, 0.53, 3.0, 1.20, 0.90, 5.6]
          ];
          for (let i = 0; i < treeLights.length; i++) {
            const tl = treeLights[i];
            const sh = shimmer(tl[5], 0.10);
            if (c < MAX_INSTANCES) writeInstance(c++, cssW * tl[0], cssH * tl[1], 24, 24, tl[2], tl[3], tl[4], 0.25 * sh, 0, 2.0, 0);
            if (c < MAX_INSTANCES) writeInstance(c++, cssW * tl[0], cssH * tl[1], 8.5, 8.5, tl[2] * 1.2, tl[3] * 1.2, tl[4] * 1.2, 0.74 * sh, 0, 0.0, 0);
          }
          // Cool moonlit metallic specular right on the steel thermos shoulder
          if (c < MAX_INSTANCES) writeInstance(c++, cssW * 0.912, cssH * 0.705, 11.5, 11.5, 2.35, 2.85, 3.35, 0.58 * shimmer(1.8, 0.08), 0.25, 5.0, 0);
        }
      } else if (loc === 'factory') {
        // Factory Day & Night: Sleek overhead industrial LED bars, tile wall sheen, glowing emerald bioreactor & stainless-steel horizon glint!
        const gasD = sc.factoryGasDensity || 0;
        const ledLum = (isNight ? 3.0 : 2.5) + gasD * 0.45;
        if (c < MAX_INSTANCES) writeInstance(c++, cssW * 0.50, cssH * 0.17, cssW * 0.42, 34, ledLum * 0.84, ledLum * 0.98, ledLum, (isNight ? 0.24 : 0.19) + gasD * 0.10, 0, 2.0, 0);
        if (c < MAX_INSTANCES) writeInstance(c++, cssW * 0.50, cssH * 0.16, cssW * 0.22, 11, ledLum * 1.08, ledLum * 1.15, ledLum * 1.20, (0.34 + gasD * 0.14) * shimmer(0.4, 0.05), 0, 0.0, 0);
        // Brightest tiled backdrop sheen behind chip
        if (c < MAX_INSTANCES) writeInstance(c++, cssW * 0.50, cssH * 0.44, cssW * 0.30, cssW * 0.24, 1.65, 2.15, 2.05, isNight ? 0.13 : 0.17, 0, 2.0, 0);
        // Volumetric HDR light scattering right through active Factory gas clouds!
        if (gasD > 0.04) {
          const gSh = shimmer(1.6, 0.09);
          if (c < MAX_INSTANCES) writeInstance(c++, cssW * 0.46, cssH * 0.30, cssW * 0.32, 74, 2.15, 2.55, 2.48, 0.22 * gasD * gSh, -0.22, 2.0, 0);
          if (c < MAX_INSTANCES) writeInstance(c++, cssW * 0.74, cssH * 0.32, cssW * 0.26, 66, 0.68, 2.75, 1.48, 0.20 * gasD * shimmer(2.9, 0.09), 0.28, 2.0, 0);
        }
        // Emerald bioreactor glass tubes on right wall
        const bioLum = (isNight ? 3.3 : 2.6) + gasD * 0.38;
        if (c < MAX_INSTANCES) writeInstance(c++, cssW * 0.92, cssH * 0.31, 44, 56, 0.58, bioLum, 1.32, ((isNight ? 0.36 : 0.23) + gasD * 0.10) * shimmer(1.2, 0.08), 0, 2.0, 0);
        if (c < MAX_INSTANCES) writeInstance(c++, cssW * 0.92, cssH * 0.54, 34, 42, 0.52, bioLum * 0.94, 1.20, (isNight ? 0.30 : 0.19) * shimmer(3.0, 0.08), 0, 2.0, 0);
        // Stainless-steel workbench bright brushed-metal reflection right on the steel surface!
        if (c < MAX_INSTANCES) writeInstance(c++, cssW * 0.50, cssH * 0.89, cssW * 0.44, 16, 1.95, 2.45, 2.38, isNight ? 0.19 : 0.23, 0, 2.0, 0);
        if (c < MAX_INSTANCES) writeInstance(c++, cssW * 0.70, cssH * 0.885, 34, 5, 2.55, 2.95, 2.85, 0.44 * shimmer(4.1, 0.10), 0, 0.0, 0);
      } else if (loc === 'canyon') {
        // Chili Canyon 11-Layer 3D Sunset Veranda: Radiant golden-orange sunset sun dome, live wind-synced Edison bulbs & hearth!
        const sunLum = isNight ? 2.20 : 3.45;
        if (c < MAX_INSTANCES) writeInstance(c++, cssW * 0.50, cssH * 0.44, cssW * 0.48, cssW * 0.28, sunLum, sunLum * 0.64, sunLum * 0.22, isNight ? 0.16 : 0.30, 0, 2.0, 0);
        if (!isNight && c < MAX_INSTANCES) writeInstance(c++, cssW * 0.50, cssH * 0.43, cssW * 0.18, cssW * 0.14, 3.85, 2.85, 1.15, 0.26, 0, 0.0, 0);
        if (typeof Canyon3D !== 'undefined' && Canyon3D.getHdrLights) {
          const cl = Canyon3D.getHdrLights();
          const stDx = stageOffsetDx;
          const stDy = stageOffsetDy;
          for (let i = 0; i < cl.bulbs.length; i++) {
            const bx = cl.bulbs[i].x - stDx;
            const by = cl.bulbs[i].y - stDy;
            if (by < -10 || by > cssH + 10) continue;
            const sh = shimmer(i * 1.1, 0.08);
            if (c < MAX_INSTANCES) writeInstance(c++, bx, by, 24, 24, 2.80, 1.92, 0.72, (isNight ? 0.28 : 0.22) * sh, 0, 2.0, 0);
            if (c < MAX_INSTANCES) writeInstance(c++, bx, by, 7.5, 7.5, 3.65, 2.85, 1.30, 0.66 * sh, 0, 0.0, 0);
          }
          const fx = cl.fireX - stDx, fy = cl.fireY - stDy;
          if (fy > 0 && fy < cssH + 24) {
            const flk = cl.fireFlicker || 0.9;
            if (c < MAX_INSTANCES) writeInstance(c++, fx, fy - 10, 38, 30, 3.25 * flk, 1.56 * flk, 0.42, 0.28 * flk, 0, 2.0, 0);
          }
        }
      } else {
        // Classic Wood Kitchen (Day sunlit wood wall & countertop bounce vs Night warm tungsten pendant & table glow!)
        if (!isNight) {
          if (c < MAX_INSTANCES) writeInstance(c++, cssW * 0.50, cssH * 0.22, cssW * 0.34, cssW * 0.22, 2.45, 2.18, 1.50, 0.22 * shimmer(0.5, 0.04), 0, 2.0, 0);
          if (c < MAX_INSTANCES) writeInstance(c++, cssW * 0.50, cssH * 0.20, cssW * 0.12, cssW * 0.09, 2.95, 2.65, 1.90, 0.30 * shimmer(1.1, 0.06), 0, 0.0, 0);
          // Warm sunlit center wood panel & glossy tabletop edge highlight
          if (c < MAX_INSTANCES) writeInstance(c++, cssW * 0.50, cssH * 0.46, cssW * 0.30, cssW * 0.24, 2.05, 1.80, 1.25, 0.16, 0, 2.0, 0);
          if (c < MAX_INSTANCES) writeInstance(c++, cssW * 0.50, cssH * 0.86, cssW * 0.40, 26, 2.15, 1.85, 1.25, 0.17, 0, 2.0, 0);
        } else {
          if (c < MAX_INSTANCES) writeInstance(c++, cssW * 0.50, cssH * 0.22, cssW * 0.34, cssW * 0.24, 2.65, 2.02, 1.10, 0.26 * shimmer(0.8, 0.05), 0, 2.0, 0);
          if (c < MAX_INSTANCES) writeInstance(c++, cssW * 0.50, cssH * 0.25, cssW * 0.22, 54, 2.90, 2.24, 1.26, 0.18 * shimmer(1.8, 0.05), 0, 2.0, 0);
          // Cozy amber reflection on illuminated walnut panel & foreground table
          if (c < MAX_INSTANCES) writeInstance(c++, cssW * 0.50, cssH * 0.46, cssW * 0.28, cssW * 0.22, 2.05, 1.60, 0.92, 0.14, 0, 2.0, 0);
          if (c < MAX_INSTANCES) writeInstance(c++, cssW * 0.50, cssH * 0.86, cssW * 0.34, 24, 2.15, 1.68, 0.96, 0.15, 0, 2.0, 0);
        }
      }
      // 5B. Strictly Interior-Only Procedural Chip HDR Specular Hotspots (soft Gaussian falloff hitting 0.000 well inside
      // the chip contour -> rich >1.0 EDR ridge sparkle with ZERO translucent outline or ghosting on any device!)
      if (!sc.shattering && sc.chipDrawSize > 40) {
        const hpScale = Math.sqrt(Math.max(0.38, sc.hpRatio != null ? sc.hpRatio : 1.0));
        const sz = sc.chipDrawSize * hpScale;
        const cx = sc.chipX;
        const cy = sc.chipY;
        const rot = sc.chipRot || 0;
        const cosR = Math.cos(rot);
        const sinR = Math.sin(rot);
        const pt = (lx, ly) => [cx + (lx * cosR - ly * sinR) * sz, cy + (lx * sinR + ly * cosR) * sz];

        let cr = 1.95, cg = 1.74, cb = 1.24;
        if (sc.isGolden) { cr = 2.60; cg = 2.18; cb = 1.05; }
        else if (sc.overdrive) { cr = 1.15; cg = 2.28; cb = 1.26; }
        else if (loc === 'winter') { cr = 1.78; cg = 1.84; cb = 1.98; }
        else if (loc === 'factory') { cr = 1.56; cg = 1.96; cb = 1.76; }

        const aBase = sc.isGolden ? 0.28 : (isNight ? 0.14 : 0.17);
        const cIdx = sc.chipIdx || 0;
        if (cIdx === 1) {
          // Lay's diagonal wavy sunlit ridges (strictly inside central crest!)
          const [hx, hy] = pt(0.01, -0.04);
          if (c < MAX_INSTANCES) writeInstance(c++, hx, hy, sz * 0.20, sz * 0.11, cr, cg, cb, aBase * shimmer(0.4, 0.05), rot - 0.56, 2.0, 0);
        } else if (cIdx === 2) {
          // Pringles hyperbolic sunlit dome (strictly inside upper-right dome, well away from curled lip!)
          const [hx, hy] = pt(0.11, -0.03);
          if (c < MAX_INSTANCES) writeInstance(c++, hx, hy, sz * 0.17, sz * 0.12, cr, cg, cb, aBase * 1.05 * shimmer(0.9, 0.05), rot - 0.34, 2.0, 0);
        } else if (cIdx === 3) {
          // Cheetos curved puffy cheddar crest (two compact interior spots, zero outer halo!)
          const [h1x, h1y] = pt(-0.07, -0.06);
          const [h2x, h2y] = pt(0.08, 0.04);
          if (c < MAX_INSTANCES) writeInstance(c++, h1x, h1y, sz * 0.115, sz * 0.095, cr, cg * 0.92, cb * 0.80, aBase * shimmer(0.6, 0.05), rot + 0.45, 2.0, 0);
          if (c < MAX_INSTANCES) writeInstance(c++, h2x, h2y, sz * 0.105, sz * 0.088, cr, cg * 0.92, cb * 0.80, aBase * 0.85 * shimmer(2.1, 0.05), rot + 0.55, 2.0, 0);
        } else {
          // Русская картошка round golden center dome (radius 0.22*sz vs chip radius 0.44*sz -> 50% margin from edge!)
          const [hx, hy] = pt(-0.05, -0.06);
          if (c < MAX_INSTANCES) writeInstance(c++, hx, hy, sz * 0.22, sz * 0.20, cr, cg, cb, aBase * shimmer(0.5, 0.05), rot, 2.0, 0);
        }
        if (sc.hasSauce) {
          const [sx, sy] = pt(0.0, -0.02);
          if (c < MAX_INSTANCES) writeInstance(c++, sx, sy, sz * 0.10, sz * 0.08, 2.15, 2.10, 1.95, 0.14 * shimmer(1.7, 0.07), rot, 2.0, 0);
        }
        if (sc.isGolden) {
          const [g1x, g1y] = pt(-0.08, -0.07);
          const [g2x, g2y] = pt(0.07, 0.05);
          if (c < MAX_INSTANCES) writeInstance(c++, g1x, g1y, 11, 11, 3.2, 2.8, 1.4, 0.55 * shimmer(1.2, 0.18), 0.2, 5.0, 0);
          if (c < MAX_INSTANCES) writeInstance(c++, g2x, g2y, 9, 9, 3.1, 2.7, 1.3, 0.48 * shimmer(3.4, 0.18), 0.7, 5.0, 0);
        }
      }
      return c;
    }

    // Draws one crisp static frame of scene HDR highlights + conformal Chip HDR pass WITHOUT starting continuous rAF!
    function refreshSceneLighting() {
      if (!enabled || document.hidden || cssW < 2 || cssH < 2) return;
      if (performanceMode) {
        if (rafId === null && needsClear) clearFrame();
        return;
      }
      const sc = getSceneInfo();
      if (!sc.visible) {
        if (needsClear) clearFrame();
        return;
      }
      if (rafId !== null) return; // Live animation loop already draws scene + chip HDR every frame!
      const count = packSceneHdrLights(sc, performance.now() * 0.001, 0);
      if (count > 0 || (!sc.shattering && sc.chipCanvas)) {
        needsClear = true;
        if (status.backend === 'WebGPU EDR' && gpuDevice && gpuOverlayCtx) {
          drawInstancesWebGPU(count, sc);
        } else {
          drawInstances2D(count, sc);
        }
      } else if (needsClear) {
        clearFrame();
      }
    }

    // Synchronously align WebGPU overlay dimensions with #fx-canvas on resize/theme switches
    function syncSize(w, h) {
      if (!w || !h || w < 2 || h < 2) return;
      cssW = w;
      cssH = h;
      refreshStageOffsets();
      if (overlayCanvas) applyCanvasSize(overlayCanvas, cssW, cssH);
      if (rafId === null) {
        if (enabled && !performanceMode) refreshSceneLighting();
        else if (needsClear) clearFrame();
      }
    }

    // Syncs the interior procedural Chip HDR highlights smoothly with chip bobbing inside existing renderFrame()
    function syncIdleChipPose(cx, cy, drawSize, rot) {
      if (!enabled || performanceMode || rafId !== null || document.hidden || cssW < 2 || cssH < 2) return;
      if (Math.abs(cx - lastIdlePoseX) < 0.35 &&
          Math.abs(cy - lastIdlePoseY) < 0.35 &&
          Math.abs(drawSize - lastIdlePoseSz) < 0.50 &&
          Math.abs(rot - lastIdlePoseRot) < 0.005) return;
      lastIdlePoseX = cx;
      lastIdlePoseY = cy;
      lastIdlePoseSz = drawSize;
      lastIdlePoseRot = rot;
      refreshSceneLighting();
    }

    function syncAmbientState() {
      refreshStageOffsets();
      if (!enabled || document.hidden) {
        stopLoop(true);
        return;
      }
      const sc = getSceneInfo();
      if (!sc.visible) {
        stopLoop(true);
        return;
      }
      const canyonMovingLights = !performanceMode && sc.loc === 'canyon' && typeof Canyon3D !== 'undefined' && Canyon3D.isWindActive && Canyon3D.isWindActive();
      if (fxItems.length > 0 || toxSpores.length > 0 || (!performanceMode && sc.toxIntensity > 0.02) || canyonMovingLights) {
        ensureRunning();
      } else if (!performanceMode) {
        refreshSceneLighting();
      } else if (needsClear) {
        clearFrame();
      }
    }

    function setPerformanceMode(isPerf) {
      const next = !!isPerf;
      if (performanceMode === next) return;
      performanceMode = next;
      if (cssW > 0 && cssH > 0 && overlayCanvas) {
        applyCanvasSize(overlayCanvas, cssW, cssH);
      }
      if (performanceMode) {
        toxSpores.length = 0;
        if (fxItems.length === 0) {
          stopLoop(true);
          clearFrame();
        }
      } else if (enabled) {
        refreshSceneLighting();
        syncAmbientState();
      }
      notifyStatus();
    }

    function setEnabled(val) {
      enabled = !!val;
      if (!enabled) {
        fxItems.length = 0;
        toxSpores.length = 0;
        stopLoop(true);
        clearFrame();
      } else {
        refreshSceneLighting();
        syncAmbientState();
      }
      notifyStatus();
    }

    function writeInstance(idx, x, y, hw, hh, r, g, b, a, angle, kind, extra) {
      const o = idx * FLOATS_PER_INST;
      instanceData[o + 0] = x;
      instanceData[o + 1] = y;
      instanceData[o + 2] = hw;
      instanceData[o + 3] = hh;
      instanceData[o + 4] = r;
      instanceData[o + 5] = g;
      instanceData[o + 6] = b;
      instanceData[o + 7] = a;
      instanceData[o + 8] = angle;
      instanceData[o + 9] = kind;
      instanceData[o + 10] = extra;
      instanceData[o + 11] = 0;
    }

    function drawInstances2D(count, sc) {
      if (!ctx2d || cssW < 2 || cssH < 2) return;
      ctx2d.clearRect(0, 0, cssW, cssH);
      if (count <= 0) return;

      ctx2d.save();
      ctx2d.globalCompositeOperation = 'lighter';
      for (let i = 0; i < count; i++) {
        const o = i * FLOATS_PER_INST;
        const x = instanceData[o + 0];
        const y = instanceData[o + 1];
        const hw = instanceData[o + 2];
        const hh = instanceData[o + 3];
        // Clean tone-map into SDR [0..255] preserving warm gold / toxic green hue
        const rIn = instanceData[o + 4];
        const gIn = instanceData[o + 5];
        const bIn = instanceData[o + 6];
        const a = instanceData[o + 7];
        const angle = instanceData[o + 8];
        const kind = instanceData[o + 9];
        const maxC = Math.max(1.0, rIn, gIn, bIn);
        const cr = Math.min(255, Math.round((rIn / maxC) * 255));
        const cg = Math.min(255, Math.round((gIn / maxC) * 255));
        const cb = Math.min(255, Math.round((bIn / maxC) * 255));
        const col = `rgb(${cr},${cg},${cb})`;

        ctx2d.save();
        ctx2d.translate(x, y);
        if (angle) ctx2d.rotate(angle);

        if (kind > 4.5) {
          // 2D fallback for 4-point optical starburst glint
          ctx2d.globalAlpha = Math.min(0.85, a * 0.80);
          const s = Math.max(hw, hh);
          const grd = ctx2d.createRadialGradient(0, 0, 0, 0, 0, s);
          grd.addColorStop(0, '#ffffff');
          grd.addColorStop(0.32, col);
          grd.addColorStop(1, 'rgba(0,0,0,0)');
          ctx2d.fillStyle = grd;
          ctx2d.beginPath();
          ctx2d.arc(0, 0, s * 0.65, 0, Math.PI * 2);
          ctx2d.fill();
          ctx2d.fillStyle = '#ffffff';
          ctx2d.globalAlpha = Math.min(0.75, a * 0.65);
          ctx2d.beginPath();
          ctx2d.moveTo(0, -s); ctx2d.lineTo(s * 0.14, -s * 0.14);
          ctx2d.lineTo(s, 0); ctx2d.lineTo(s * 0.14, s * 0.14);
          ctx2d.lineTo(0, s); ctx2d.lineTo(-s * 0.14, s * 0.14);
          ctx2d.lineTo(-s, 0); ctx2d.lineTo(-s * 0.14, -s * 0.14);
          ctx2d.closePath();
          ctx2d.fill();
        } else if (kind > 2.5) {
          ctx2d.globalAlpha = Math.min(0.85, a * 0.72);
          ctx2d.strokeStyle = col;
          ctx2d.lineWidth = Math.max(1.5, hw * 0.08);
          ctx2d.beginPath();
          ctx2d.arc(0, 0, hw * 0.78, 0, Math.PI * 2);
          ctx2d.stroke();
        } else if (kind > 0.5 && kind < 1.5) {
          ctx2d.globalAlpha = Math.min(0.95, a);
          const grd = ctx2d.createRadialGradient(0, 0, 0, 0, 0, hw);
          grd.addColorStop(0, '#ffffff');
          grd.addColorStop(0.45, col);
          grd.addColorStop(1, 'rgba(0,0,0,0)');
          ctx2d.fillStyle = grd;
          ctx2d.scale(1, hh / Math.max(1, hw));
          ctx2d.beginPath();
          ctx2d.arc(0, 0, hw, 0, Math.PI * 2);
          ctx2d.fill();
        } else {
          ctx2d.globalAlpha = Math.min(0.85, a * (kind > 1.5 ? 0.55 : 0.75));
          const rad = Math.max(hw, hh);
          const grd = ctx2d.createRadialGradient(0, 0, 0, 0, 0, rad);
          grd.addColorStop(0, kind > 1.5 ? col : '#ffffff');
          grd.addColorStop(0.38, col);
          grd.addColorStop(1, 'rgba(0,0,0,0)');
          ctx2d.fillStyle = grd;
          if (Math.abs(hw - hh) > 0.5) {
            ctx2d.scale(hw / rad, hh / rad);
          }
          ctx2d.beginPath();
          ctx2d.arc(0, 0, rad, 0, Math.PI * 2);
          ctx2d.fill();
        }
        ctx2d.restore();
      }
      ctx2d.restore();
      // Smooth top & bottom edge feather on SDR fallback -> ZERO horizontal cut line behind status cards!
      ctx2d.save();
      ctx2d.globalCompositeOperation = 'destination-in';
      const eMask = ctx2d.createLinearGradient(0, 0, 0, cssH);
      const topStop = Math.min(0.24, 72 / Math.max(120, cssH));
      const botStop = Math.max(topStop + 0.1, 1 - 22 / Math.max(120, cssH));
      eMask.addColorStop(0, 'rgba(255,255,255,0)');
      eMask.addColorStop(topStop, 'rgba(255,255,255,1)');
      eMask.addColorStop(botStop, 'rgba(255,255,255,1)');
      eMask.addColorStop(1, 'rgba(255,255,255,0)');
      ctx2d.fillStyle = eMask;
      ctx2d.fillRect(0, 0, cssW, cssH);
      ctx2d.restore();
    }

    function drawInstancesWebGPU(count, sc) {
      if (!gpuDevice || !gpuOverlayCtx || !overlayPipeline) return;
      if (cssW < 2 || cssH < 2 || overlayCanvas.width < 2 || overlayCanvas.height < 2) return;
      try {
        const vpW = (sc && sc.stageW > 2) ? sc.stageW : cssW;
        const vpH = (sc && sc.stageH > 2) ? sc.stageH : cssH;
        uniformData[0] = vpW;
        uniformData[1] = vpH;
        gpuDevice.queue.writeBuffer(uniformBuf, 0, uniformData);
        if (count > 0) {
          gpuDevice.queue.writeBuffer(instanceBuf, 0, instanceData.subarray(0, count * FLOATS_PER_INST));
        }

        const tex = gpuOverlayCtx.getCurrentTexture();
        const enc = gpuDevice.createCommandEncoder();
        const pass = enc.beginRenderPass({
          colorAttachments: [{
            view: tex.createView(),
            clearValue: { r: 0, g: 0, b: 0, a: 0 },
            loadOp: 'clear',
            storeOp: 'store'
          }]
        });
        if (count > 0) {
          pass.setPipeline(overlayPipeline);
          pass.setBindGroup(0, uniformBindGroup);
          pass.setVertexBuffer(0, instanceBuf);
          pass.draw(6, count, 0, 0);
        }
        pass.end();
        gpuDevice.queue.submit([enc.finish()]);
      } catch (_) {}
    }

    function tick(nowMs) {
      rafId = null;
      if (!enabled || document.hidden) {
        stopLoop(true);
        return;
      }

      const sc = getSceneInfo();
      if (!sc.visible) {
        stopLoop(true);
        return;
      }

      const dt = Math.min(0.05, Math.max(0.001, (nowMs - lastFrameMs) / 1000));
      lastFrameMs = nowMs;
      const nowSec = nowMs * 0.001;

      // 0. Realistic Scene HDR Lights (sun, specular glints, lamps, Edison bulbs, fairy lights, bioreactor!)
      let count = packSceneHdrLights(sc, nowSec, 0);

      // 1. High-Toxicity Soft Pulsing Green HDR Aura & Rising EDR Spores (~1.5–2.2 linear luminance!)
      const toxInt = sc.toxIntensity || 0;
      if (toxInt > 0.02 && !sc.shattering) {
        const pulse = 0.5 + 0.5 * Math.sin(nowSec * (sc.overdrive ? 5.2 : 3.1));
        const auraLum = 1.5 + toxInt * 0.7; // 1.5 -> 2.2 linear HDR!
        const auraRad = sc.chipSize * (0.56 + 0.14 * toxInt + 0.05 * pulse);
        if (count < MAX_INSTANCES) {
          writeInstance(
            count++,
            sc.chipX, sc.chipY,
            auraRad, auraRad * 0.94,
            0.22 * auraLum, 1.0 * auraLum, 0.34 * auraLum,
            (0.11 + 0.14 * toxInt) * (0.78 + 0.22 * pulse),
            0, 2.0, 0
          );
        }
        if (!performanceMode) {
          // Subtle orbiting toxic HDR rim wisps that intensify toward 100% toxicity
          const wispCount = sc.overdrive ? 4 : (toxInt > 0.65 ? 3 : 2);
          for (let w = 0; w < wispCount && count < MAX_INSTANCES; w++) {
            const wa = nowSec * (1.2 + w * 0.35) + (w / wispCount) * Math.PI * 2;
            const wr = sc.chipSize * (0.34 + 0.05 * Math.sin(nowSec * 2.4 + w));
            const wLum = 1.55 + toxInt * 0.65;
            writeInstance(
              count++,
              sc.chipX + Math.cos(wa) * wr,
              sc.chipY + Math.sin(wa) * wr * 0.86,
              24 + 14 * toxInt, 24 + 14 * toxInt,
              0.28 * wLum, 1.0 * wLum, 0.38 * wLum,
              (0.14 + 0.12 * toxInt) * (0.72 + 0.28 * Math.sin(nowSec * 4.5 + w)),
              0, 2.0, 0
            );
          }
          // Spawn gentle buoyant green HDR spores around chip
          toxMoteAcc += dt * (4 + toxInt * 12);
          while (toxMoteAcc >= 1 && toxSpores.length < 22) {
            toxMoteAcc -= 1;
            const ang = Math.random() * Math.PI * 2;
            const dist = sc.chipSize * (0.18 + Math.random() * 0.30);
            toxSpores.push({
              x: sc.chipX + Math.cos(ang) * dist,
              y: sc.chipY + Math.sin(ang) * dist * 0.85,
              vx: (Math.random() - 0.5) * 26,
              vy: -(24 + Math.random() * 44),
              rad: 5.5 + Math.random() * 8.5,
              lum: 1.5 + toxInt * 0.72,
              age: 0,
              maxAge: 0.75 + Math.random() * 0.55
            });
          }
        }
      }

      // Step & pack toxic HDR spores
      for (let i = toxSpores.length - 1; i >= 0; i--) {
        const sp = toxSpores[i];
        sp.age += dt;
        if (sp.age >= sp.maxAge) { toxSpores.splice(i, 1); continue; }
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
        const p = sp.age / sp.maxAge;
        const fade = Math.sin(p * Math.PI);
        if (count < MAX_INSTANCES) {
          writeInstance(
            count++,
            sp.x, sp.y, sp.rad, sp.rad,
            0.25 * sp.lum, 1.0 * sp.lum, 0.36 * sp.lum,
            fade * 0.62,
            0, 2.0, 0
          );
        }
      }

      // 2. Step & pack transient tap flashes, directional sparks & shatter HDR shockwaves
      for (let i = fxItems.length - 1; i >= 0; i--) {
        const it = fxItems[i];
        it.age += dt;
        if (it.age >= it.maxAge) { fxItems.splice(i, 1); continue; }
        const p = it.age / it.maxAge;
        if (it.vx || it.vy) {
          const damp = Math.pow(it.drag || 0.92, dt * 60);
          it.vx *= damp;
          it.vy = it.vy * damp + (it.kind === 1 ? 260 * dt : 0);
          it.x += it.vx * dt;
          it.y += it.vy * dt;
          if (it.kind === 1) it.angle = Math.atan2(it.vy, it.vx);
        }
        const hw = it.hw + (it.grow || 0) * (1 - Math.pow(1 - p, 2.4)) * it.maxAge;
        const hh = it.kind === 1 ? it.hh * (1 - p * 0.45) : (it.hh + (it.grow || 0) * (1 - Math.pow(1 - p, 2.4)) * it.maxAge);
        const fade = Math.pow(1 - p, it.kind === 0 ? 1.75 : (it.kind === 3 ? 1.5 : 1.35));
        if (count < MAX_INSTANCES) {
          writeInstance(
            count++,
            it.x, it.y, hw, hh,
            it.r, it.g, it.b,
            it.alpha * fade,
            it.angle, it.kind, it.extra
          );
        }
      }

      if (count > 0) {
        needsClear = true;
        if (status.backend === 'WebGPU EDR' && gpuDevice && gpuOverlayCtx) {
          drawInstancesWebGPU(count, sc);
        } else {
          drawInstances2D(count, sc);
        }
      } else if (needsClear) {
        clearFrame();
      }

      // IDLE SHUTDOWN: Stop requestAnimationFrame when zero particles/aura remain (unless Canyon wind-driven bulbs are actively swinging!)
      const canyonMovingLights = !performanceMode && sc.loc === 'canyon' && typeof Canyon3D !== 'undefined' && Canyon3D.isWindActive && Canyon3D.isWindActive();
      const wantToxLoop = !performanceMode && (sc.toxIntensity || 0) > 0.02;
      if (fxItems.length > 0 || toxSpores.length > 0 || wantToxLoop || canyonMovingLights) {
        rafId = requestAnimationFrame(tick);
      } else {
        rafId = null;
      }
    }

    // ==================== SETTINGS "ТЕСТ HDR" (1.0 / 2.0 / 3.0 / 4.0 CALIBRATION BARS) ====================
    function renderTestCanvasNow() {
      if (!testCanvas) return;
      const rect = testCanvas.getBoundingClientRect();
      const w = Math.max(160, Math.round(rect.width || 240));
      const h = Math.max(40, Math.round(rect.height || 54));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const bw = Math.round(w * dpr);
      const bh = Math.round(h * dpr);
      if (testCanvas.width !== bw || testCanvas.height !== bh) {
        testCanvas.width = bw;
        testCanvas.height = bh;
      }

      const levels = [1.0, 2.0, 3.0, 4.0];
      if (status.backend === 'WebGPU EDR' && gpuDevice && testGpuCtx && calPipeline) {
        try {
          const uArr = new Float32Array([w, h, 0, 0]);
          gpuDevice.queue.writeBuffer(testUniformBuf, 0, uArr);
          const gap = 2;
          const barW = (w - gap * 3) / 4;
          const calData = new Float32Array(4 * FLOATS_PER_INST);
          for (let i = 0; i < 4; i++) {
            const L = levels[i];
            const cx = i * (barW + gap) + barW * 0.5;
            const o = i * FLOATS_PER_INST;
            calData[o + 0] = cx;
            calData[o + 1] = h * 0.5;
            calData[o + 2] = barW * 0.5;
            calData[o + 3] = h * 0.5;
            calData[o + 4] = L; // Exact linear HDR value (1.0, 2.0, 3.0, 4.0)
            calData[o + 5] = L;
            calData[o + 6] = L;
            calData[o + 7] = 1.0;
            calData[o + 8] = 0;
            calData[o + 9] = 4.0; // kind 4 = solid calibration bar
            calData[o + 10] = 0;
            calData[o + 11] = 0;
          }
          gpuDevice.queue.writeBuffer(testInstBuf, 0, calData);

          const tex = testGpuCtx.getCurrentTexture();
          const enc = gpuDevice.createCommandEncoder();
          const pass = enc.beginRenderPass({
            colorAttachments: [{
              view: tex.createView(),
              clearValue: { r: 0.04, g: 0.05, b: 0.07, a: 1 },
              loadOp: 'clear',
              storeOp: 'store'
            }]
          });
          pass.setPipeline(calPipeline);
          pass.setBindGroup(0, testUniformBG);
          pass.setVertexBuffer(0, testInstBuf);
          pass.draw(6, 4, 0, 0);
          pass.end();
          gpuDevice.queue.submit([enc.finish()]);
          return;
        } catch (_) {}
      }

      // Honest SDR Canvas 2D fallback rendering (clamped to #FFFFFF at 1.0 — never fakes brightness!)
      if (!testCtx2d) {
        try { testCtx2d = testCanvas.getContext('2d'); } catch (_) {}
        if (!testCtx2d) {
          testCanvas = replaceCanvasFresh(testCanvas);
          try { testCtx2d = testCanvas.getContext('2d'); } catch (_) {}
        }
      }
      if (!testCtx2d) return;
      testCtx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
      testCtx2d.fillStyle = '#0b0d12';
      testCtx2d.fillRect(0, 0, w, h);
      const gap = 2;
      const barW = (w - gap * 3) / 4;
      for (let i = 0; i < 4; i++) {
        const x = i * (barW + gap);
        testCtx2d.fillStyle = '#ffffff';
        testCtx2d.fillRect(x, 0, barW, h);
        testCtx2d.fillStyle = 'rgba(20, 24, 34, 0.72)';
        testCtx2d.font = '800 9px -apple-system, BlinkMacSystemFont, sans-serif';
        testCtx2d.textAlign = 'center';
        testCtx2d.fillText(i === 0 ? '1.0' : 'SDR clip', x + barW * 0.5, h - 6);
      }
    }

    function unmountTestCanvas() {
      if (testResizeObs) { testResizeObs.disconnect(); testResizeObs = null; }
      testCanvas = null;
      testGpuCtx = null;
      testCtx2d = null;
    }

    function mountTestCanvas(el) {
      unmountTestCanvas();
      if (!el) return;
      testCanvas = el;

      if (status.backend === 'WebGPU EDR' && gpuDevice && calPipeline) {
        const res = configureWebGpuCanvas(testCanvas, gpuDevice, status.colorSpace);
        if (res.ok) {
          testGpuCtx = res.ctx;
          if (!testUniformBuf) {
            testUniformBuf = gpuDevice.createBuffer({
              size: 16,
              usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST
            });
            testUniformBG = gpuDevice.createBindGroup({
              layout: sharedBgLayout || calPipeline.getBindGroupLayout(0),
              entries: [{ binding: 0, resource: { buffer: testUniformBuf } }]
            });
            testInstBuf = gpuDevice.createBuffer({
              size: 4 * FLOATS_PER_INST * 4,
              usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST
            });
          }
        }
      }

      if (typeof ResizeObserver !== 'undefined') {
        testResizeObs = new ResizeObserver(() => renderTestCanvasNow());
        testResizeObs.observe(testCanvas);
      }
      renderTestCanvasNow();
    }

    function getStatus() {
      return {
        backend: status.backend,
        ready: status.ready,
        enabled,
        performanceMode,
        colorSpace: status.colorSpace,
        format: status.format,
        toneMapping: status.toneMapping,
        fallbackReason: status.fallbackReason,
        dpr: status.dpr,
        running: rafId !== null,
        activeCount: fxItems.length + toxSpores.length
      };
    }

    function onStatusChange(fn) {
      if (typeof fn === 'function') statusListeners.push(fn);
    }

    return {
      init,
      spawnTap,
      spawnShatter,
      spawnFireworkBurst,
      spawnFireworkRocket,
      spawnLabPulse,
      markChipTextureDirty,
      syncSize,
      syncIdleChipPose,
      refreshSceneLighting,
      syncAmbientState,
      setEnabled,
      setPerformanceMode,
      stopLoop,
      mountTestCanvas,
      unmountTestCanvas,
      getStatus,
      onStatusChange
    };
  })();
  window.__HRUSTIM_HDR__ = HdrFxLayer;

