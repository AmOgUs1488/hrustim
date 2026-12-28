/* ХРУСТИМ! Module 6: Simulation Tick, HUD Sync, Theme Skinning & Slide-Up Sheets */
'use strict';

  /* ================================================================
     7. SIMULATION LOOP (PASSIVE INCOME, COMBO DECAY, TIMERS)
     ================================================================ */
  let passiveFrac = 0;

  function stepSimulation(dt) {
    const now = Date.now();

    // Combo decay (also clears spice bubble combo bonus when combo drops!)
    if (comboTimer > 0) {
      comboTimer -= dt;
      if (comboTimer <= 0) {
        comboCount = 0;
        comboTimer = 0;
        spiceComboBonus = 0;
      }
    }

    if (state.overdriveEndsAt > 0 && now >= state.overdriveEndsAt) {
      state.overdriveEndsAt = 0;
      state.toxicity = 0;
      state.debuffType = 'cooldown';
      state.debuffTotalDuration = 60000;
      state.debuffEndsAt = now + 60000;
      showToast('Овердрайв окончен! Отходняк 60с (лечится Антидотом)', 'red');
      if (activeTab === 'toxins') renderToxins();
    }

    if (state.debuffType && now >= state.debuffEndsAt) {
      state.debuffType = null;
      state.debuffEndsAt = 0;
      showToast('Организм восстановился! Доход снова 100%', 'green');
      if (activeTab === 'toxins') renderToxins();
    }

    const activeTx = getActiveToxinObj();
    if (!activeTx && !isOverdriveActive() && state.toxicity > 0 && state.toxicity < 100) {
      state.toxicity = Math.max(0, state.toxicity - 0.6 * dt);
    }
    if (state.toxicity >= 35 || activeTx || isOverdriveActive()) {
      HdrFxLayer.syncAmbientState();
    }

    const dps = getPassiveDps();
    if (dps > 0) {
      passiveFrac += dps * dt;
      if (passiveFrac >= 1) {
        const whole = Math.floor(passiveFrac);
        passiveFrac -= whole;
        state.coins += whole;
        state.totalCoinsEarned += whole;
      }
    }
  }

  /* ================================================================
     8. UI RENDERING & SYNCHRONIZATION
     ================================================================ */
  const elClickDisp = document.getElementById('click-display');
  const elDiamondsDisp = document.getElementById('diamonds-display');
  const elDpsDisp = document.getElementById('dps-display');
  const elStoreHudBtn = document.getElementById('store-hud-btn');
  const elBrandLogoTrigger = document.getElementById('brand-logo-trigger');

  const elToxCard = document.getElementById('status-toxic-card');
  const elToxTitle = document.getElementById('toxic-card-title');
  const elToxTimer = document.getElementById('toxic-card-timer');
  const elToxBar = document.getElementById('toxic-card-bar');

  const elSauceCard = document.getElementById('status-sauce-card');
  const elSauceIcon = document.getElementById('sauce-card-icon');
  const elSauceTitle = document.getElementById('sauce-card-title');
  const elSauceTimer = document.getElementById('sauce-card-timer');
  const elSauceBar = document.getElementById('sauce-card-bar');
  const elCardDripPath = document.getElementById('card-drip-path');

  const elComboPill = document.getElementById('combo-pill');
  const elVariantPill = document.getElementById('variant-pill');
  const elVariantText = document.getElementById('variant-pill-text');
  const elVariantFrenzyFill = document.getElementById('variant-frenzy-fill');
  const elAcidTimerPill = document.getElementById('acid-timer-pill');
  const elAcidTimerVal = document.getElementById('acid-timer-val');
  const elAcidTimerFill = document.getElementById('acid-timer-fill');
  const elIntegrityHud = document.getElementById('integrity-hud');
  const elIntegrityLabel = document.getElementById('integrity-label');
  const elIntegrityPct = document.getElementById('integrity-pct');
  const elIntegrityFill = document.getElementById('integrity-fill');
  const elSheetCoinsVal = document.getElementById('sheet-coins-val');
  const elSheetDiaVal = document.getElementById('sheet-dia-val');

  const elOverdriveCta = document.getElementById('overdrive-cta');
  const elLevelsGrid = document.getElementById('levels-grid');
  const elDotShop = document.getElementById('dot-shop');
  const elDotFlavors = document.getElementById('dot-flavors');
  const elDotToxins = document.getElementById('dot-toxins');
  const elStoreDot = document.getElementById('store-hud-dot');

  // Dirty-check cache so syncHudAndStatuses() performs ZERO DOM mutations when idle!
  const hudDomCache = {
    variantCls: '',
    variantTxt: '',
    variantW: '',
    acidShow: false,
    acidVal: '',
    acidW: '',
    acidUrgent: false,
    intPctTxt: '',
    intLabel: '',
    intW: '',
    intCrit: false,
    dpsTxt: '',
    dpsVis: false,
    comboVis: false,
    comboTxt: '',
    toxCardCls: '',
    shellToxCls: '',
    toxTitle: '',
    toxTimer: '',
    toxBarW: '',
    overdriveVis: false,
    sauceId: '__init__',
    sauceTitle: '',
    sauceTimer: '',
    sauceBarW: '',
    dotShop: false,
    dotFlavors: false,
    dotToxins: false,
    dotStore: false
  };

  function syncVariantAndAcidPills() {
    // 1. Rare Chip Liquid Glass Callout Pill
    const showVar = activeTab === 'game' && !chipState.shattering && !chipState.dissolving && !chipState.flicking && chipState.variant !== 'normal';
    const nextVarCls = showVar ? ('variant-pill visible ' + chipState.variant) : 'variant-pill';
    if (hudDomCache.variantCls !== nextVarCls) {
      hudDomCache.variantCls = nextVarCls;
      elVariantPill.className = nextVarCls;
    }
    if (showVar) {
      let txt = '';
      if (chipState.variant === 'folded') {
        const remS = chipState.foldedActive ? Math.max(0, (chipState.foldedEndsAt - Date.now()) / 1000) : 4.2;
        txt = chipState.foldedActive
          ? `🥟 СЛОЖЕННЫЙ • ${chipState.foldedTaps}/${chipState.foldedTarget} (${remS.toFixed(1)}с)`
          : `🥟 СЛОЖЕННЫЙ! ТАПАЙ БЫСТРО (x25)`;
        const fw = Math.min(100, (chipState.foldedTaps / chipState.foldedTarget) * 100) + '%';
        if (hudDomCache.variantW !== fw) { hudDomCache.variantW = fw; elVariantFrenzyFill.style.width = fw; }
      } else if (chipState.variant === 'burnt') {
        txt = '🖤 ПОДГОРЕЛАЯ! СМАХНИ В СТОРОНУ 👉';
      } else if (chipState.variant === 'golden') {
        txt = '✨ ЗОЛОТАЯ В СПЕЦИЯХ • 1 ТАП = КРИТ!';
      }
      if (hudDomCache.variantTxt !== txt) { hudDomCache.variantTxt = txt; elVariantText.textContent = txt; }
    }

    // 2. Acid Corrosion Countdown Liquid Glass Pill
    const showAcid = activeTab === 'game' && !chipState.shattering && !chipState.flicking && (chipState.dissolving || (isAcidModeActive() && chipState.acidCountdown > 0));
    if (hudDomCache.acidShow !== showAcid) {
      hudDomCache.acidShow = showAcid;
      elAcidTimerPill.classList.toggle('visible', showAcid);
    }
    if (showAcid) {
      const rem = chipState.dissolving ? 0 : Math.max(0, chipState.acidCountdown);
      const pct = chipState.dissolving ? 0 : Math.max(0, Math.min(100, (rem / Math.max(1, chipState.acidMaxCountdown)) * 100));
      const aVal = chipState.dissolving ? 'ПЛАВИТСЯ!' : (rem.toFixed(1) + 'с');
      const aW = pct.toFixed(1) + '%';
      const aUrg = chipState.dissolving || rem <= 3.0;
      if (hudDomCache.acidVal !== aVal) { hudDomCache.acidVal = aVal; elAcidTimerVal.textContent = aVal; }
      if (hudDomCache.acidW !== aW) { hudDomCache.acidW = aW; elAcidTimerFill.style.width = aW; }
      if (hudDomCache.acidUrgent !== aUrg) { hudDomCache.acidUrgent = aUrg; elAcidTimerPill.classList.toggle('urgent', aUrg); }
    }
  }

  function syncIntegrityHud() {
    const pct = (chipState.shattering || chipState.dissolving) ? 0 : Math.round((chipState.hp / chipState.maxHp) * 100);
    const pctTxt = chipState.dissolving ? 'РАЗЪЕДЕН!' : (chipState.shattering ? 'РАЗБИТ!' : pct + '%');
    const lblTxt = pct <= 30 && !chipState.shattering && !chipState.dissolving ? 'ТРЕЩИТ!' : 'ПРОЧНОСТЬ';
    const wTxt = pct + '%';
    const isCrit = pct <= 32;
    if (hudDomCache.intPctTxt !== pctTxt) { hudDomCache.intPctTxt = pctTxt; elIntegrityPct.textContent = pctTxt; }
    if (hudDomCache.intLabel !== lblTxt) { hudDomCache.intLabel = lblTxt; elIntegrityLabel.textContent = lblTxt; }
    if (hudDomCache.intW !== wTxt) { hudDomCache.intW = wTxt; elIntegrityFill.style.width = wTxt; }
    if (hudDomCache.intCrit !== isCrit) { hudDomCache.intCrit = isCrit; elIntegrityHud.classList.toggle('critical', isCrit); }
  }

  function syncHudAndStatuses() {
    const now = Date.now();
    const clickVal = getClickValue(false);
    const dps = getPassiveDps();

    const coinsStr = formatNumber(Math.round(displayedCoins));
    const diaStr = formatNumber(state.diamonds);
    if (coinsStr !== lastCoinsDomStr) {
      lastCoinsDomStr = coinsStr;
      if (elCoinsDisp) elCoinsDisp.textContent = coinsStr;
    }
    if (elSheetCoinsVal && elSheetCoinsVal.textContent !== coinsStr) elSheetCoinsVal.textContent = coinsStr;
    if (elSheetDiaVal && elSheetDiaVal.textContent !== diaStr) elSheetDiaVal.textContent = diaStr;
    const clickTxt = 'Клик: +' + formatNumber(clickVal);
    if (elClickDisp.textContent !== clickTxt) elClickDisp.textContent = clickTxt;
    if (elDiamondsDisp.textContent !== diaStr) elDiamondsDisp.textContent = diaStr;

    const dpsVis = dps > 0;
    if (dpsVis) {
      const dpsTxt = '+' + formatCompact(dps) + '/с';
      if (hudDomCache.dpsTxt !== dpsTxt) { hudDomCache.dpsTxt = dpsTxt; elDpsDisp.textContent = dpsTxt; }
    }
    if (hudDomCache.dpsVis !== dpsVis) {
      hudDomCache.dpsVis = dpsVis;
      elDpsDisp.classList.toggle('visible', dpsVis);
    }

    // Combo Liquid Glass pill (includes Spice Bubble multiplier bonus!)
    const showCombo = (comboCount >= 5 || spiceComboBonus > 0) && activeTab === 'game';
    if (showCombo) {
      const cMult = getComboMult();
      const bonusStr = cMult > 1 ? ` • +${Math.round((cMult - 1) * 100)}%` : '';
      const icon = spiceComboBonus > 0 ? '🫧 ' : (comboCount >= 25 ? '⚡ ХРУСТ-ОГОНЬ ' : '🔥 ');
      const cTxt = (spiceComboBonus > 0 ? `${icon}СПЕЦ-КОМБО x` : `${icon}КОМБО x`) + Math.max(1, comboCount) + bonusStr;
      if (hudDomCache.comboTxt !== cTxt) { hudDomCache.comboTxt = cTxt; elComboPill.textContent = cTxt; }
    }
    if (hudDomCache.comboVis !== showCombo) {
      hudDomCache.comboVis = showCombo;
      elComboPill.classList.toggle('visible', showCombo);
    }

    // Toxicity Status Card & Screen Mood (dirty-checked -> ZERO idle style invalidation on #game-shell!)
    const overdrive = isOverdriveActive();
    const debuff = isDebuffActive();
    const tx = getActiveToxinObj();
    const readyOverdrive = !overdrive && !debuff && state.toxicity >= 100;

    let toxCls = 'status-card status-toxic idle';
    let shellTox = '';
    let toxTitle = 'ТОКСИЧНОСТЬ';
    let toxTimer = '0%';
    let toxBarW = '0%';

    if (overdrive) {
      const rem = state.overdriveEndsAt - now;
      toxCls = 'status-card status-toxic active overdrive-ready overdrive-active';
      shellTox = 'toxic-overdrive';
      toxTitle = 'ОВЕРДРАЙВ (x25)';
      toxTimer = formatTime(rem);
      toxBarW = Math.max(0, Math.min(100, (rem / 30000) * 100)).toFixed(1) + '%';
    } else if (debuff) {
      const rem = state.debuffEndsAt - now;
      toxCls = 'status-card status-toxic active debuff';
      shellTox = 'toxic-debuff';
      toxTitle = state.debuffType === 'cooldown' ? 'ОТХОДНЯК x0.5' : 'ОТРАВЛЕНИЕ x0.6';
      toxTimer = formatTime(rem);
      toxBarW = Math.max(0, Math.min(100, (rem / (state.debuffTotalDuration || 60000)) * 100)).toFixed(1) + '%';
    } else if (readyOverdrive) {
      toxCls = 'status-card status-toxic active overdrive-ready';
      shellTox = 'toxic-danger';
      toxTitle = 'ОВЕРДРАЙВ ГОТОВ!';
      toxTimer = '100%';
      toxBarW = '100%';
    } else if (tx) {
      const rem = tx.endsAt - now;
      toxCls = state.toxicity >= 80 ? 'status-card status-toxic active danger' : 'status-card status-toxic active';
      shellTox = state.toxicity >= 80 ? 'toxic-danger' : '';
      toxTitle = 'ТОКСИЧНОСТЬ';
      toxTimer = formatTime(rem);
      toxBarW = Math.max(8, Math.min(100, state.toxicity)).toFixed(1) + '%';
    } else if (state.toxicity > 0.5) {
      toxCls = state.toxicity >= 80 ? 'status-card status-toxic active danger' : 'status-card status-toxic active';
      shellTox = state.toxicity >= 80 ? 'toxic-danger' : '';
      toxTitle = 'ТОКСИЧНОСТЬ';
      toxTimer = Math.round(state.toxicity) + '%';
      toxBarW = Math.min(100, state.toxicity).toFixed(1) + '%';
    }

    if (hudDomCache.toxCardCls !== toxCls) { hudDomCache.toxCardCls = toxCls; elToxCard.className = toxCls; }
    if (hudDomCache.shellToxCls !== shellTox) {
      if (hudDomCache.shellToxCls) gameShell.classList.remove(hudDomCache.shellToxCls);
      if (shellTox) gameShell.classList.add(shellTox);
      hudDomCache.shellToxCls = shellTox;
    }
    if (hudDomCache.toxTitle !== toxTitle) { hudDomCache.toxTitle = toxTitle; elToxTitle.textContent = toxTitle; }
    if (hudDomCache.toxTimer !== toxTimer) { hudDomCache.toxTimer = toxTimer; elToxTimer.textContent = toxTimer; }
    if (hudDomCache.toxBarW !== toxBarW) { hudDomCache.toxBarW = toxBarW; elToxBar.style.width = toxBarW; }

    const showOvdCta = readyOverdrive && activeTab === 'game';
    if (hudDomCache.overdriveVis !== showOvdCta) {
      hudDomCache.overdriveVis = showOvdCta;
      elOverdriveCta.classList.toggle('visible', showOvdCta);
    }

    // Active Sauce Card (only mutates innerHTML & CSS vars when active flavor ID actually changes!)
    const flavor = getActiveFlavorObj();
    const curSauceKey = (flavor && state.activeSauce) ? flavor.id : 'none';
    if (hudDomCache.sauceId !== curSauceKey) {
      hudDomCache.sauceId = curSauceKey;
      if (flavor && state.activeSauce) {
        elSauceCard.classList.remove('idle');
        elSauceCard.classList.add('active');
        elSauceCard.style.setProperty('--sauce-border', flavor.border);
        elSauceCard.style.setProperty('--sauce-glow', flavor.glow);
        elSauceCard.style.setProperty('--sauce-tint', flavor.tint);
        elSauceCard.style.setProperty('--sauce-bar', flavor.bar);
        elCardDripPath.setAttribute('fill', flavor.colorMain);
        elSauceIcon.innerHTML = flavor.id === 'chili' ? CHILI_SVG : `<span style="font-size:26px;line-height:1">${flavor.icon}</span>`;
      } else {
        elSauceCard.classList.add('idle');
        elSauceCard.classList.remove('active');
        elSauceIcon.innerHTML = `<span style="font-size:24px;opacity:0.8">🌶️</span>`;
      }
    }
    if (flavor && state.activeSauce) {
      const rem = state.activeSauce.endsAt - now;
      const pct = Math.max(0, Math.min(100, (rem / state.activeSauce.totalDuration) * 100));
      const sTitle = flavor.shortTitle;
      const sTimer = formatTime(rem);
      const sW = pct.toFixed(1) + '%';
      if (hudDomCache.sauceTitle !== sTitle) { hudDomCache.sauceTitle = sTitle; elSauceTitle.textContent = sTitle; }
      if (hudDomCache.sauceTimer !== sTimer) { hudDomCache.sauceTimer = sTimer; elSauceTimer.textContent = sTimer; }
      if (hudDomCache.sauceBarW !== sW) { hudDomCache.sauceBarW = sW; elSauceBar.style.width = sW; }
    } else {
      if (hudDomCache.sauceTitle !== 'НЕТ СОУСА') { hudDomCache.sauceTitle = 'НЕТ СОУСА'; elSauceTitle.textContent = 'НЕТ СОУСА'; }
      if (hudDomCache.sauceTimer !== 'Выбрать ›') { hudDomCache.sauceTimer = 'Выбрать ›'; elSauceTimer.textContent = 'Выбрать ›'; }
      if (hudDomCache.sauceBarW !== '0%') { hudDomCache.sauceBarW = '0%'; elSauceBar.style.width = '0%'; }
    }

    updateLevelsAffordability();
    syncIntegrityHud();
    syncVariantAndAcidPills();

    const checkCanBuyUpg = u => !(u.maxLvl && getLvl(u.id) >= u.maxLvl) && state.coins >= getUpgradeCost(u);
    const canBuyShop = SHOP_UPGRADES.click.some(checkCanBuyUpg) || SHOP_UPGRADES.auto.some(checkCanBuyUpg);
    const dotFlav = !!flavor;
    const dotTox = readyOverdrive || debuff || state.toxicity >= 80;
    const canBuyLoc = LOCATIONS.some(l => {
      if (state.unlockedLocations.includes(l.id)) return false;
      return l.currency === 'coins' ? state.coins >= l.cost : state.diamonds >= l.cost;
    });
    const canBuyRaccoonSkin = RACCOON_SKINS.some(sk => {
      if ((state.unlockedRaccoonSkins || []).includes(sk.id)) return false;
      return state.diamonds >= sk.diamondCost;
    });
    const canBuyStore = canBuyLoc || canBuyRaccoonSkin;
    if (hudDomCache.dotShop !== canBuyShop) { hudDomCache.dotShop = canBuyShop; elDotShop.classList.toggle('visible', canBuyShop); }
    if (hudDomCache.dotFlavors !== dotFlav) { hudDomCache.dotFlavors = dotFlav; elDotFlavors.classList.toggle('visible', dotFlav); }
    if (hudDomCache.dotToxins !== dotTox) { hudDomCache.dotToxins = dotTox; elDotToxins.classList.toggle('visible', dotTox); }
    if (elStoreDot && hudDomCache.dotStore !== canBuyStore) { hudDomCache.dotStore = canBuyStore; elStoreDot.classList.toggle('visible', canBuyStore); }

    if (activeTab === 'shop') refreshShopButtons();
    else if (activeTab === 'flavors') refreshFlavorButtons();
    else if (activeTab === 'toxins') refreshToxinLiveMeters();
    else if (activeTab === 'store') refreshStoreButtons();
    if (typeof syncDailyRewardBanner === 'function') syncDailyRewardBanner();
    if (typeof checkAchievementsThrottled === 'function') checkAchievementsThrottled();
  }

  const CHILI_SVG = `
    <svg viewBox="0 0 40 40" width="32" height="32">
      <path d="M12 10 C8 14, 7 21, 10 26 C11 22, 13 20, 15 17 C16 14, 15 11, 12 10 Z" fill="#ff9e24" opacity="0.9"/>
      <path d="M9 17 C6 20, 6 25, 9 29 C11 26, 12 22, 9 17 Z" fill="#ffe055"/>
      <path d="M29 10 C32 7, 34 5, 36 6" stroke="#53c433" stroke-width="2.8" stroke-linecap="round" fill="none"/>
      <path d="M11 31 C20 33, 30 27, 32 14 C32 10, 28 9, 25 13 C22 20, 17 26, 11 31 Z" fill="#e61c0e" stroke="#660500" stroke-width="1.4"/>
      <path d="M20 24 C24 21, 27 17, 28 14" stroke="rgba(255,220,200,0.65)" stroke-width="2" stroke-linecap="round" fill="none"/>
    </svg>`;

  /* ---- Chip Levels Strip ---- */
  function renderLevels() {
    elLevelsGrid.innerHTML = '';
    CHIPS.forEach(chip => {
      const unlocked = state.unlockedChips.includes(chip.id);
      const selected = state.currentChip === chip.id;
      const canBuy = !unlocked && state.coins >= chip.unlockCost;

      const card = document.createElement('div');
      card.className = 'chip-card' +
        (selected ? ' selected' : '') +
        (!unlocked ? ' locked' : '') +
        (canBuy ? ' can-buy' : '');
      card.dataset.chipId = chip.id;

      card.innerHTML = `
        <div class="chip-card-lvl">${chip.levelLabel}</div>
        <div class="chip-card-img-wrap">
          <img class="chip-card-img" src="${window.GAME_ASSETS[chip.assetKey]}" alt="${chip.name}">
          <div class="chip-lock-badge">🔒</div>
        </div>
        <div class="chip-card-name">${chip.name}</div>
        ${unlocked ? '' : `<div class="chip-card-sub">${formatCompact(chip.unlockCost) + COIN_HTML}</div>`}
        <div class="chip-selected-pill">ВЫБРАНО</div>
      `;

      card.addEventListener('click', () => onChipCardClick(chip));
      elLevelsGrid.appendChild(card);
    });
  }

  function updateLevelsAffordability() {
    elLevelsGrid.querySelectorAll('.chip-card').forEach(card => {
      const id = Number(card.dataset.chipId);
      const chip = CHIPS[id];
      const unlocked = state.unlockedChips.includes(id);
      card.classList.toggle('can-buy', !unlocked && state.coins >= chip.unlockCost);
    });
  }

  function onChipCardClick(chip) {
    Sound.ensureCtx();
    const unlocked = state.unlockedChips.includes(chip.id);
    if (unlocked) {
      if (state.currentChip !== chip.id) {
        state.currentChip = chip.id;
        resetChipIntegrity(true);
        Sound.playCoin();
        renderLevels();
        syncHudAndStatuses();
        saveState();
        showToast(`Выбраны чипсы: ${chip.name} (x${chip.mult})!`);
      }
      return;
    }

    if (state.coins >= chip.unlockCost) {
      state.coins -= chip.unlockCost;
      displayedCoins = state.coins;
      state.unlockedChips.push(chip.id);
      state.currentChip = chip.id;
      resetChipIntegrity(true);
      Sound.playUnlock();
      renderLevels();
      syncHudAndStatuses();
      if (typeof checkAchievements === 'function') checkAchievements(false);
      saveState();
      showToast(`Открыт ${chip.levelLabel}: ${chip.name} (x${chip.mult})!`, 'green');
    } else {
      showToast(`Нужно ${formatNumber(chip.unlockCost)} $ для открытия ${chip.name}`, 'red');
    }
  }

  /* ---- Navigation & Sheets ---- */
  const navButtons = document.querySelectorAll('.nav-btn');
  const sheetLayer = document.getElementById('sheet-layer');
  const sheets = {
    shop: document.getElementById('sheet-shop'),
    flavors: document.getElementById('sheet-flavors'),
    toxins: document.getElementById('sheet-toxins'),
    store: document.getElementById('sheet-store'),
    settings: document.getElementById('sheet-settings'),
    achievements: document.getElementById('sheet-achievements'),
    admin: document.getElementById('sheet-admin')
  };

  function switchTab(tab) {
    Sound.ensureCtx();
    activeTab = tab;
    const isOpen = tab !== 'game';
    navButtons.forEach(btn => btn.classList.toggle('active', btn.dataset.tab === tab));
    Object.keys(sheets).forEach(k => { if (sheets[k]) sheets[k].classList.toggle('open', k === tab); });
    sheetLayer.classList.toggle('has-open', isOpen);
    gameShell.classList.toggle('sheet-open', isOpen);

    if (tab !== 'settings') HdrFxLayer.unmountTestCanvas();
    if (tab === 'shop') renderShop();
    else if (tab === 'flavors') renderFlavors();
    else if (tab === 'toxins') renderToxins();
    else if (tab === 'store') renderStore();
    else if (tab === 'settings') renderSettings();
    else if (tab === 'achievements') {
      hasUnseenAchievements = false;
      syncAchBtnDot();
      if (typeof checkAchievements === 'function') checkAchievements(true);
      if (typeof renderAchievements === 'function') renderAchievements();
    }
    else if (tab === 'admin') renderAdmin();

    syncHudAndStatuses();
    Haptics.syncOverlay();
    HdrFxLayer.syncAmbientState();
  }

  /* ---- Full-Game Location Theme, Light/Dark/Auto Mode & HDR Pipeline Applier ---- */
  const sysDarkMql = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;

  function resolveEffectiveColorMode() {
    if (state.colorScheme === 'dark') return 'dark';
    if (state.colorScheme === 'light') return 'light';
    return (sysDarkMql && sysDarkMql.matches) ? 'dark' : 'light';
  }

  function getActiveLocBgAsset(locObj) {
    if (!locObj) return window.GAME_ASSETS.bgClassic;
    const key = (effectiveColorMode === 'dark' && locObj.nightAssetKey) ? locObj.nightAssetKey : locObj.assetKey;
    return window.GAME_ASSETS[key] || window.GAME_ASSETS[locObj.assetKey];
  }

  if (sysDarkMql) {
    const onSysThemeChange = () => {
      if (state.colorScheme === 'auto') {
        applyThemeAndHdr(false);
        if (activeTab === 'settings') renderSettings();
        if (activeTab === 'store') renderStore();
      }
    };
    if (sysDarkMql.addEventListener) sysDarkMql.addEventListener('change', onSysThemeChange);
    else if (sysDarkMql.addListener) sysDarkMql.addListener(onSysThemeChange);
  }

  function syncSplashAppearance() {
    const spEl = document.getElementById('splash-screen');
    if (!spEl) return;
    const locObj = LOCATIONS.find(l => l.id === state.currentLocation) || LOCATIONS[0];
    if (locObj.id === 'classic') {
      spEl.style.backgroundImage = '';
    } else {
      spEl.style.backgroundImage = `url("${getActiveLocBgAsset(locObj)}")`;
    }
    const progValEl = document.getElementById('splash-prog-val');
    if (progValEl) progValEl.textContent = formatCompact(state.coins);
  }

  function applyGraphicsMode(skipResize = false) {
    const isPerf = state.graphicsMode === 'performance';
    perfState.lite = isPerf;
    perfState.slowFrames = 0;
    if (gameShell) {
      gameShell.classList.toggle('gfx-performance', isPerf);
      gameShell.classList.toggle('perf-lite', isPerf);
    }
    if (typeof HdrFxLayer !== 'undefined' && HdrFxLayer.setPerformanceMode) {
      HdrFxLayer.setPerformanceMode(isPerf);
    }
    if (!skipResize) {
      if (typeof resizeCanvas === 'function') resizeCanvas();
      else if (typeof Canyon3D !== 'undefined' && Canyon3D.resize) Canyon3D.resize();
    }
    if (state.perfHudEnabled && typeof renderPerfHudUI === 'function') renderPerfHudUI(true);
  }

  function applyThemeAndHdr(resetParticles = false) {
    const locObj = LOCATIONS.find(l => l.id === state.currentLocation) || LOCATIONS[0];
    state.hdrEnabled = true; // HDR + Display-P3 permanently active by default
    effectiveColorMode = resolveEffectiveColorMode();
    applyGraphicsMode(true);
    document.body.dataset.theme = locObj.id;
    document.body.dataset.mode = effectiveColorMode;
    gameShell.dataset.theme = locObj.id;
    gameShell.dataset.mode = effectiveColorMode;
    if (locObj.id === 'canyon') {
      gameShell.style.backgroundImage = 'none';
      if (typeof Canyon3D !== 'undefined') Canyon3D.setVisible(true);
    } else {
      gameShell.style.backgroundImage = `url("${getActiveLocBgAsset(locObj)}")`;
      if (typeof Canyon3D !== 'undefined') Canyon3D.setVisible(false);
    }
    gameShell.classList.add('hdr-on');
    syncSplashAppearance();
    syncPerfHudVisibility();

    const themeColorVal = effectiveColorMode === 'dark' ? (locObj.nightThemeColor || locObj.themeColor) : locObj.themeColor;
    document.documentElement.style.backgroundColor = themeColorVal;
    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) {
      themeMeta.setAttribute('content', themeColorVal);
    }

    // Re-sync adaptive viewport & canvas dimensions whenever theme header height shifts (e.g. Winter garland 20px -> Summer 4px)
    if (typeof syncDeviceViewport === 'function') syncDeviceViewport(false);
    else if (typeof resizeCanvas === 'function') resizeCanvas();
    else if (typeof rebuildVolumetricCache === 'function') rebuildVolumetricCache();

    if (resetParticles) {
      ambientMotes.length = 0;
      sceneEvent.rockets.length = 0;
      sceneEvent.sparks.length = 0;
      sceneEvent.skyFlashes.length = 0;
      sceneEvent.leaves.length = 0;
      sceneEvent.raccoon.progress = 0;
      if (typeof resetSceneProps === 'function') resetSceneProps();
      if (skyCtx && skyW && skyH) skyCtx.clearRect(0, 0, skyW, skyH);
      if (locObj.id === 'winter') {
        const seedCount = perfState.lite ? 14 : 24;
        for (let i = 0; i < seedCount; i++) {
          ambientMotes.push({
            kind: 'snow',
            x: Math.random() * (stageW || 410),
            y: Math.random() * (stageH || 400),
            vx: (Math.random() - 0.45) * 20,
            vy: 28 + Math.random() * 44,
            r: 1.6 + Math.random() * 3.4,
            phase: Math.random() * Math.PI * 2,
            color: i % 3 === 0 ? '#d8f3ff' : '#ffffff',
            life: 0.35 + Math.random() * 0.55
          });
        }
      }
    }
    chipBufDirty = true;
    HdrFxLayer.refreshSceneLighting();
  }

  /* ---- Top-Right Store: Locations Marketplace + Fast-Start Diamond Packs ---- */
  const storeBody = document.getElementById('store-body');
  const payModal = document.getElementById('payment-soon-modal');
  const payModalIcon = document.getElementById('pay-modal-icon');
  const payModalTitle = document.getElementById('pay-modal-title');
  const payModalDesc = document.getElementById('pay-modal-desc');
  document.getElementById('pay-close-btn').addEventListener('click', () => payModal.classList.remove('open'));
  payModal.addEventListener('click', (e) => { if (e.target === payModal) payModal.classList.remove('open'); });

  document.querySelectorAll('#store-subtabs .sub-tab').forEach(btn => {
    btn.addEventListener('click', () => {
      storeCategory = btn.dataset.storeCat;
      document.querySelectorAll('#store-subtabs .sub-tab').forEach(b => b.classList.toggle('active', b === btn));
      renderStore();
    });
  });

  function openPaymentSoonModal(pack) {
    const totalDia = pack.diamonds + (pack.bonus || 0);
    payModalIcon.textContent = pack.icon;
    payModalTitle.textContent = `${pack.name} (${formatNumber(totalDia)} 💎)`;
    payModalDesc.innerHTML = `Стоимость набора: <b>${pack.priceLabel}</b>.<br><br>💳 Переход на оплату будет подключён на следующем этапе — пока это превью витрины алмазов.`;
    payModal.classList.add('open');
  }

  function getCoinPackAmount(pack) {
    const estPerSec = Math.max(250, getClickValue(false) * 4.5 + getPassiveDps());
    const scaled = Math.round((estPerSec * (pack.equivSeconds || 90)) / 1000) * 1000;
    return Math.max(pack.minCoins || 25000, scaled);
  }

  function buyCoinPack(pack) {
    Sound.ensureCtx();
    if (state.diamonds < pack.diamondCost) {
      showToast(`Нужно ${pack.diamondCost} 💎 для «${pack.name}»`, 'red');
      Haptics.trigger('ui');
      return;
    }
    const payout = getCoinPackAmount(pack);
    state.diamonds -= pack.diamondCost;
    state.coins += payout;
    state.totalCoinsEarned += payout;
    displayedCoins = state.coins;
    Sound.playUnlock();
    Haptics.trigger('crit');
    showToast(`${pack.icon} Куплено +${formatCompact(payout)} $ за ${pack.diamondCost} 💎!`, 'green');
    saveState();
    renderStore();
    syncHudAndStatuses();
  }

  function buyOrSelectRaccoonSkin(skinId) {
    const skin = RACCOON_SKINS.find(s => s.id === skinId);
    if (!skin) return;
    Sound.ensureCtx();

    if (!Array.isArray(state.unlockedRaccoonSkins)) state.unlockedRaccoonSkins = ['default'];
    const unlocked = state.unlockedRaccoonSkins.includes(skin.id);
    if (!unlocked) {
      if (state.diamonds < skin.diamondCost) {
        showToast(`Нужно ${skin.diamondCost} 💎 для облика «${skin.name}»`, 'red');
        return;
      }
      state.diamonds -= skin.diamondCost;
      state.unlockedRaccoonSkins.push(skin.id);
      state.equippedRaccoonSkin = skin.id;
      Sound.playUnlock();
      Haptics.trigger('crit');
      const bonusDesc = skin.diamondPerHit > 0
        ? `+${skin.diamondPerHit} 💎 за каждый удар енота!`
        : (skin.damageBonus > 0
          ? `+${Math.round(skin.damageBonus * 100)}% к урону енота (${formatNumber(getRaccoonHitReward())} $/удар)!`
          : `${formatNumber(getRaccoonHitReward())} $/удар!`);
      showToast(`${skin.icon} Облик «${skin.name}» куплен! ${bonusDesc}`, 'green');
      if (typeof checkAchievements === 'function') checkAchievements(false);
    } else {
      state.equippedRaccoonSkin = skin.id;
      Sound.playCoin();
      Haptics.trigger('ui');
      showToast(`${skin.icon} Выбран облик енота: ${skin.name}`, 'green');
    }
    saveState(true);
    renderStore();
    syncHudAndStatuses();
  }

  function renderStore() {
    if (!storeBody) return;
    storeBody.innerHTML = '';

    if (storeCategory === 'raccoon') {
      const banner = document.createElement('div');
      banner.className = 'pack-banner';
      banner.innerHTML = `<span style="font-size:20px">🦝</span><span><b>Облики для енота:</b> базовый удар лапкой приносит <b>${formatNumber(BASE_RACCOON_HIT_COINS)} $</b>. Надень костюм для бонуса к урону или алмазам!</span>`;
      storeBody.appendChild(banner);

      const terraceBg = (effectiveColorMode === 'dark' ? window.GAME_ASSETS.bgSummerNight : window.GAME_ASSETS.bgSummer) || window.GAME_ASSETS.bgSummer;
      RACCOON_SKINS.forEach(skin => {
        const unlocked = (state.unlockedRaccoonSkins || ['default']).includes(skin.id);
        const equipped = (state.equippedRaccoonSkin || 'default') === skin.id;
        const canBuy = !unlocked && state.diamonds >= skin.diamondCost;

        const card = document.createElement('div');
        card.className = 'loc-card' + (equipped ? ' equipped' : '');
        card.dataset.raccoonSkinCard = skin.id;

        let badgeHtml = '';
        if (equipped) badgeHtml = '<span class="loc-badge active">✓ Надет</span>';
        else if (unlocked) badgeHtml = '<span class="loc-badge">Открыт</span>';
        else if (skin.badge) badgeHtml = `<span class="loc-badge bonus">${skin.badge}</span>`;

        let btnHtml = '';
        if (equipped) {
          btnHtml = `<button class="buy-btn" disabled type="button" data-raccoon-skin-id="${skin.id}">✓ Надет</button>`;
        } else if (unlocked) {
          btnHtml = `<button class="buy-btn" type="button" data-raccoon-skin-id="${skin.id}">Надеть</button>`;
        } else {
          btnHtml = `<button class="buy-btn diamond-btn" type="button" data-raccoon-skin-id="${skin.id}" ${canBuy ? '' : 'disabled'}>${skin.diamondCost} 💎</button>`;
        }

        const sitSrc = window.GAME_ASSETS[skin.sitKey] || '';
        const bellySrc = skin.id !== 'default' ? (window.GAME_ASSETS[skin.bellyKey] || '') : '';
        const spritesHtml = bellySrc
          ? `<img class="raccoon-skin-sprite" src="${sitSrc}" alt="${skin.name}"><img class="raccoon-skin-sprite belly" src="${bellySrc}" alt="${skin.name} на спине">`
          : `<img class="raccoon-skin-sprite" src="${sitSrc}" alt="${skin.name}">`;

        card.innerHTML = `
          <div class="raccoon-skin-preview" style="background-image:url('${terraceBg}')">
            ${badgeHtml}
            ${spritesHtml}
            <div class="loc-preview-title"><span>${skin.icon}</span><span>${skin.name}</span></div>
          </div>
          <div class="loc-body">
            <div class="loc-desc">
              ${skin.desc}
              <div class="loc-tags">${skin.tags.map(t => `<span class="tag${t.includes('💎') ? ' cyan' : (t.includes('+25%') ? ' gold' : '')}">${t}</span>`).join('')}</div>
            </div>
            <div class="buy-col">${btnHtml}</div>
          </div>
        `;

        card.querySelector('[data-raccoon-skin-id]').addEventListener('click', () => buyOrSelectRaccoonSkin(skin.id));
        storeBody.appendChild(card);
      });
      return;
    }

    if (storeCategory === 'coins') {
      const banner = document.createElement('div');
      banner.className = 'pack-banner';
      banner.innerHTML = `<span style="font-size:20px">🪙</span><span><b>Обмен кристаллов на валюту:</b> моментально обменяй 💎 на монеты $ — объём растёт вместе с твоим доходом!</span>`;
      storeBody.appendChild(banner);

      COIN_EXCHANGE_PACKS.forEach(pack => {
        const payout = getCoinPackAmount(pack);
        const canBuy = state.diamonds >= pack.diamondCost;
        const card = document.createElement('div');
        card.className = 'pack-card' + (pack.featured ? ' featured' : '');
        const approxMin = Math.max(1, Math.round((pack.equivSeconds || 90) / 60));

        card.innerHTML = `
          ${pack.badge ? `<div class="pack-badge">${pack.badge}</div>` : ''}
          <div class="item-icon-box" style="background:rgba(72,44,12,0.58);border-color:rgba(255,216,102,0.46)">${pack.icon}</div>
          <div class="item-info">
            <div class="item-title-row">
              <span class="item-name">${pack.name}</span>
            </div>
            <div class="item-desc">${pack.desc}</div>
            <div class="item-tags">
              <span class="tag gold">+${formatCompact(payout)}${COIN_HTML}</span>
              <span class="tag">~${approxMin} мин дохода</span>
            </div>
          </div>
          <button class="coin-buy-btn" type="button" data-coin-pack-id="${pack.id}" ${canBuy ? '' : 'disabled'}>${pack.diamondCost} 💎</button>
        `;

        card.querySelector('[data-coin-pack-id]').addEventListener('click', () => buyCoinPack(pack));
        storeBody.appendChild(card);
      });
      return;
    }

    if (storeCategory === 'diamonds') {
      const banner = document.createElement('div');
      banner.className = 'pack-banner';
      banner.innerHTML = `<span style="font-size:20px">⚡</span><span><b>Быстрый старт:</b> алмазы ускоряют открытие «Летней террасы», «Секретного завода», элитных соусов и вечных множителей.</span>`;
      storeBody.appendChild(banner);

      DIAMOND_PACKS.forEach(pack => {
        const card = document.createElement('div');
        card.className = 'pack-card' + (pack.featured ? ' featured' : '');
        const bonusTag = pack.bonus > 0
          ? `<span class="tag cyan">+${formatNumber(pack.bonus)} 💎 бонус</span>`
          : `<span class="tag">Стартовый</span>`;

        card.innerHTML = `
          ${pack.badge ? `<div class="pack-badge">${pack.badge}</div>` : ''}
          <div class="item-icon-box" style="background:rgba(16,44,72,0.58);border-color:rgba(128,224,255,0.42)">${pack.icon}</div>
          <div class="item-info">
            <div class="item-title-row">
              <span class="item-name">${pack.name}</span>
            </div>
            <div class="item-desc">${pack.desc}</div>
            <div class="item-tags">
              <span class="tag cyan">💎 ${formatNumber(pack.diamonds + pack.bonus)}</span>
              ${bonusTag}
            </div>
          </div>
          <button class="pack-price-btn" type="button" data-pack-id="${pack.id}">${pack.priceLabel}</button>
        `;

        card.querySelector('[data-pack-id]').addEventListener('click', () => {
          Sound.ensureCtx();
          Sound.playCoin();
          openPaymentSoonModal(pack);
        });
        storeBody.appendChild(card);
      });
      return;
    }

    LOCATIONS.forEach(loc => {
      const unlocked = state.unlockedLocations.includes(loc.id);
      const equipped = state.currentLocation === loc.id;
      const isDia = loc.currency === 'diamonds';
      const canBuy = !unlocked && (isDia ? state.diamonds >= loc.cost : state.coins >= loc.cost);

      const card = document.createElement('div');
      card.className = 'loc-card' + (equipped ? ' equipped' : '');

      let badgeHtml = '';
      if (equipped) badgeHtml = '<span class="loc-badge active">✓ Выбрана</span>';
      else if (unlocked) badgeHtml = '<span class="loc-badge">Открыта</span>';
      else if (loc.isLateGame) badgeHtml = '<span class="loc-badge late">Поздний этап</span>';

      let btnHtml = '';
      if (equipped) {
        btnHtml = `<button class="buy-btn" disabled type="button" data-loc-id="${loc.id}">✓ Активна</button>`;
      } else if (unlocked) {
        btnHtml = `<button class="buy-btn" type="button" data-loc-id="${loc.id}">Выбрать</button>`;
      } else if (isDia) {
        btnHtml = `<button class="buy-btn diamond-btn" type="button" data-loc-id="${loc.id}" ${canBuy ? '' : 'disabled'}>${loc.cost} 💎</button>`;
      } else {
        btnHtml = `<button class="buy-btn" type="button" data-loc-id="${loc.id}" ${canBuy ? '' : 'disabled'}>${formatCompact(loc.cost)}${COIN_HTML}</button>`;
      }

      card.innerHTML = `
        <div class="loc-preview" style="background-image:url('${getActiveLocBgAsset(loc)}')">
          ${badgeHtml}
          <div class="loc-preview-title"><span>${loc.icon}</span><span>${loc.name}</span></div>
        </div>
        <div class="loc-body">
          <div class="loc-desc">
            ${loc.desc}
            <div class="loc-tags">${loc.tags.map(t => `<span class="tag">${t}</span>`).join('')}</div>
          </div>
          <div class="buy-col">${btnHtml}</div>
        </div>
      `;

      const btn = card.querySelector('[data-loc-id]');
      btn.addEventListener('click', () => buyOrSelectLocation(loc.id));
      storeBody.appendChild(card);
    });
  }

  function refreshStoreButtons() {
    if (!storeBody) return;
    storeBody.querySelectorAll('[data-coin-pack-id]').forEach(btn => {
      const pack = COIN_EXCHANGE_PACKS.find(p => p.id === btn.dataset.coinPackId);
      if (!pack) return;
      btn.disabled = state.diamonds < pack.diamondCost;
    });
    storeBody.querySelectorAll('[data-raccoon-skin-id]').forEach(btn => {
      const skin = RACCOON_SKINS.find(s => s.id === btn.dataset.raccoonSkinId);
      if (!skin) return;
      const unlocked = (state.unlockedRaccoonSkins || ['default']).includes(skin.id);
      const equipped = (state.equippedRaccoonSkin || 'default') === skin.id;
      btn.disabled = equipped ? true : (unlocked ? false : state.diamonds < skin.diamondCost);
    });
    storeBody.querySelectorAll('[data-loc-id]').forEach(btn => {
      const id = btn.dataset.locId;
      const loc = LOCATIONS.find(l => l.id === id);
      if (!loc) return;
      const unlocked = state.unlockedLocations.includes(loc.id);
      const equipped = state.currentLocation === loc.id;
      if (equipped) {
        btn.disabled = true;
      } else if (unlocked) {
        btn.disabled = false;
      } else {
        btn.disabled = loc.currency === 'diamonds' ? state.diamonds < loc.cost : state.coins < loc.cost;
      }
    });
  }

  function buyOrSelectLocation(locId) {
    const loc = LOCATIONS.find(l => l.id === locId);
    if (!loc) return;
    Sound.ensureCtx();

    const unlocked = state.unlockedLocations.includes(loc.id);
    if (!unlocked) {
      if (loc.currency === 'diamonds') {
        if (state.diamonds < loc.cost) {
          showToast(`Нужно ${loc.cost} 💎 для локации «${loc.name}»`, 'red');
          return;
        }
        state.diamonds -= loc.cost;
      } else if (loc.currency === 'coins') {
        if (state.coins < loc.cost) {
          showToast(`Нужно ${formatNumber(loc.cost)} $ для локации «${loc.name}»`, 'red');
          return;
        }
        state.coins -= loc.cost;
        displayedCoins = state.coins;
      }
      state.unlockedLocations.push(loc.id);
      Sound.playUnlock();
      showToast(`${loc.icon} Локация «${loc.name}» открыта!`, 'green');
      if (typeof checkAchievements === 'function') checkAchievements(false);
    } else {
      Sound.playCoin();
      showToast(`${loc.icon} Выбрана локация: ${loc.name}`, 'green');
    }

    state.currentLocation = loc.id;
    applyThemeAndHdr(true);
    saveState();
    renderStore();
    syncHudAndStatuses();
  }

  /* ---- Settings Tab: HDR (WebGPU EDR), Theme, Refresh Rate, Audio & Confirmed Progress Reset ---- */
  const settingsBody = document.getElementById('settings-body');
  const confirmResetModal = document.getElementById('confirm-reset-modal');
  const resetCancelBtn = document.getElementById('reset-cancel-btn');
  const resetConfirmBtn = document.getElementById('reset-confirm-btn');
  let hdrTestOpen = false;
  HdrFxLayer.onStatusChange(() => {
    if (activeTab === 'settings') renderSettings();
  });

  function openResetModal() {
    confirmResetModal.classList.add('open');
  }

  function closeResetModal() {
    confirmResetModal.classList.remove('open');
  }

  function performFullProgressReset() {
    const keepPass = state.adminPassword;
    state = createDefaultState();
    state.adminPassword = keepPass;
    displayedCoins = 0;
    comboCount = 0;
    comboTimer = 0;
    spiceComboBonus = 0;
    surfaceToxBlobs.length = 0;
    pendantDrops.length = 0;
    sauceFlecks.length = 0;
    spiceBubbles.length = 0;
    try { localStorage.removeItem(SAVE_KEY); } catch (_) {}
    applyThemeAndHdr(true);
    HdrFxLayer.setEnabled(state.hdrEffectsEnabled !== false);
    resetChipIntegrity(false);
    syncSoundIcon();
    saveState(true);
    hasUnseenAchievements = false;
    lastDailyBannerKey = '';
    if (typeof syncAchBtnDot === 'function') syncAchBtnDot();
    if (typeof syncDailyRewardBanner === 'function') syncDailyRewardBanner();
    renderLevels();
    closeResetModal();
    syncHudAndStatuses();
    switchTab('game');
    showToast('🗑️ Прогресс игры полностью сброшен!', 'red');
  }

  resetCancelBtn.addEventListener('click', closeResetModal);
  resetConfirmBtn.addEventListener('click', () => {
    Sound.ensureCtx();
    Sound.playBurntFail();
    performFullProgressReset();
  });
  confirmResetModal.addEventListener('click', (e) => {
    if (e.target === confirmResetModal) closeResetModal();
  });

  function renderSettings() {
    if (!settingsBody) return;
    const scheme = state.colorScheme || 'auto';
    const effMode = resolveEffectiveColorMode();
    const gfxMode = state.graphicsMode === 'performance' ? 'performance' : 'quality';
    const isPerfGfx = gfxMode === 'performance';
    const targetFps = state.targetFps === 60 ? 60 : 120;
    const perfHudOn = !!state.perfHudEnabled;
    const sysLabel = (sysDarkMql && sysDarkMql.matches) ? 'Тёмная (система)' : 'Светлая (система)';
    const modeStatusLabel = scheme === 'auto'
      ? `Авто → ${effMode === 'dark' ? 'Ночная' : 'Дневная'}`
      : (scheme === 'dark' ? 'Тёмная (ночь)' : 'Светлая (день)');
    const p3HwLabel = (hwHdrDisplay || displayP3CanvasSupported)
      ? 'Display-P3 + HDR активен аппаратно'
      : (hwP3Display ? 'Широкий охват Display-P3 + HDR' : 'Профиль HDR + Display-P3 активен');
    const devResLabel = `${deviceMetrics.cssW}×${deviceMetrics.cssH} (${deviceMetrics.physW}×${deviceMetrics.physH} @${deviceMetrics.dpr}x)`;
    const hdrFxOn = state.hdrEffectsEnabled !== false;
    const hdrSt = HdrFxLayer.getStatus();
    const isEdr = hdrSt.backend === 'WebGPU EDR';
    const hdrMetaLine = isEdr
      ? `WebGPU • ${hdrSt.format} • ${hdrSt.toneMapping} • ${hdrSt.colorSpace} • DPR ${hdrSt.dpr}x`
      : `Canvas 2D SDR • DPR ${hdrSt.dpr}x`;
    const hdrTestHtml = hdrTestOpen ? `
        <div class="hdr-test-panel" id="hdr-test-panel">
          <div class="hdr-diag-line">
            <span>Активный бэкенд:</span>
            <span class="hdr-backend-badge ${isEdr ? 'edr' : ''}" id="hdr-test-backend-label">${hdrSt.backend}</span>
          </div>
          <div class="hdr-diag-line" style="font-size:10px;color:#9eb0c8">
            <span>Профиль: ${isEdr ? `${hdrSt.format} • extended • ${hdrSt.colorSpace}` : 'Canvas 2D (SDR 8-bit)'}</span>
            <span>DPR: ${hdrSt.dpr}x</span>
          </div>
          ${!isEdr && hdrSt.fallbackReason ? `<div class="hdr-diag-reason" id="hdr-diag-reason">Причина фолбэка: ${hdrSt.fallbackReason}</div>` : ''}
          <div class="hdr-cal-grid">
            <div class="hdr-sdr-swatch" id="hdr-sdr-swatch" title="Чистый SDR #FFFFFF"><span>#FFFFFF</span></div>
            <div class="hdr-webgpu-wrap"><canvas id="hdr-test-canvas" aria-label="Полосы яркости WebGPU 1.0, 2.0, 3.0, 4.0"></canvas></div>
          </div>
          <div class="hdr-cal-labels">
            <span>SDR</span><span>1.0</span><span>2.0</span><span>3.0</span><span>4.0</span>
          </div>
          <div class="hdr-cal-hint">
            ${isEdr
              ? 'На XDR / ProMotion экране полосы 2.0, 3.0 и 4.0 светятся заметно ярче чистого SDR-белого #FFFFFF слева.'
              : 'Сейчас активен SDR-фолбэк: браузер ограничивает белый на уровне 1.0 (#FFFFFF), поэтому все полосы одинаковой яркости.'}
          </div>
        </div>` : '';

    settingsBody.innerHTML = `
      <div class="section-label">Оформление и время суток</div>
      <div class="setting-card">
        <div class="setting-left">
          <div class="item-icon-box">${effMode === 'dark' ? '🌙' : '☀️'}</div>
          <div style="min-width:0">
            <div class="setting-title">
              <span>Тема интерфейса и сцены</span>
              <span class="hdr-pill-badge ${effMode === 'dark' ? 'on' : ''}" id="theme-mode-pill">${effMode === 'dark' ? 'НОЧЬ' : 'ДЕНЬ'}</span>
            </div>
            <div class="setting-desc">Затемняет интерфейс и переводит фон сцены в ночной режим со своим освещением.</div>
          </div>
        </div>
        <div class="theme-seg-group" id="theme-mode-seg" role="radiogroup" aria-label="Тема оформления">
          <button class="theme-seg-btn ${scheme === 'light' ? 'active' : ''}" data-color-scheme="light" type="button">☀️ Светлая</button>
          <button class="theme-seg-btn ${scheme === 'dark' ? 'active' : ''}" data-color-scheme="dark" type="button">🌙 Тёмная</button>
          <button class="theme-seg-btn ${scheme === 'auto' ? 'active' : ''}" data-color-scheme="auto" type="button">⚙️ Авто</button>
        </div>
        <div class="hdr-hw-meta">
          <span>📱 Устройство: ${sysLabel}</span>
          <span style="color:#ffd88a">${modeStatusLabel}</span>
        </div>
      </div>

      <div class="section-label">Графика и производительность</div>
      <div class="setting-card" id="graphics-mode-card">
        <div class="setting-left">
          <div class="item-icon-box">${isPerfGfx ? '🚀' : '💎'}</div>
          <div style="min-width:0">
            <div class="setting-title">
              <span>Настройки графики</span>
              <span class="hdr-pill-badge on" id="gfx-mode-pill">${isPerfGfx ? 'ПРОИЗВ.' : 'КАЧЕСТВО'}</span>
            </div>
            <div class="setting-desc">«Производительность» снижает нагрузку на слабых устройствах, отключает лишнее размытие и ограничивает HDR-эффекты. «Качество» — без графических ограничений для мощных устройств.</div>
          </div>
        </div>
        <div class="fps-seg-group" id="gfx-mode-seg" role="radiogroup" aria-label="Настройки графики">
          <button class="theme-seg-btn ${isPerfGfx ? 'active' : ''}" data-graphics-mode="performance" type="button">🚀 Производительность</button>
          <button class="theme-seg-btn ${!isPerfGfx ? 'active' : ''}" data-graphics-mode="quality" type="button">💎 Качество</button>
        </div>
        <div class="hdr-hw-meta">
          <span>${isPerfGfx ? '📱 Слабые устр. • DPR 1x • HDR огран.' : '✨ Мощные устр. • Без ограничений'}</span>
          <span style="color:${isPerfGfx ? '#8aff9e' : '#ffd88a'};white-space:nowrap;flex-shrink:0">${isPerfGfx ? 'Макс. FPS' : 'Полный HDR'}</span>
        </div>
      </div>

      <div class="setting-card">
        <div class="setting-left">
          <div class="item-icon-box">⚡</div>
          <div style="min-width:0">
            <div class="setting-title">
              <span>Частота обновления</span>
              <span class="hdr-pill-badge on" id="fps-mode-pill">${targetFps} FPS</span>
            </div>
            <div class="setting-desc">Переключает лимит рендера между плавными 60 FPS (меньше нагрев и расход заряда) и ультраплавными 120 FPS (ProMotion).</div>
          </div>
        </div>
        <div class="fps-seg-group" id="fps-mode-seg" role="radiogroup" aria-label="Частота обновления">
          <button class="theme-seg-btn ${targetFps === 60 ? 'active' : ''}" data-target-fps="60" type="button">🔋 60 FPS</button>
          <button class="theme-seg-btn ${targetFps === 120 ? 'active' : ''}" data-target-fps="120" type="button">⚡ 120 FPS</button>
        </div>
        <div class="hdr-hw-meta">
          <span>🎯 Режим: ${targetFps === 120 ? 'Без ограничения (до 120 Hz)' : 'Стабильный лимит 60 FPS'}</span>
          <span style="color:#8aff9e">${perfTelemetry.measuredFps || targetFps} FPS</span>
        </div>
      </div>

      <div class="setting-card">
        <div class="setting-row">
          <div class="setting-left">
            <div class="item-icon-box">📊</div>
            <div style="min-width:0">
              <div class="setting-title">
                <span>HUD производительности</span>
                <span class="hdr-pill-badge ${perfHudOn ? 'on' : ''}" id="perf-hud-pill">${perfHudOn ? 'ВКЛ' : 'ВЫКЛ'}</span>
              </div>
              <div class="setting-desc">Показывает поверх игры реальную нагрузку ресурсов устройства (%), активное разрешение и живой график FPS.</div>
            </div>
          </div>
          <button class="lg-switch ${perfHudOn ? 'on' : ''}" id="perf-hud-toggle-btn" type="button" role="switch" aria-checked="${perfHudOn}" aria-label="HUD производительности"></button>
        </div>
      </div>

      <div class="section-label">HDR-эффекты (WebGPU EDR)</div>
      <div class="setting-card" id="hdr-fx-setting-card">
        <div class="setting-row">
          <div class="setting-left">
            <div class="item-icon-box">✨</div>
            <div style="min-width:0">
              <div class="setting-title">
                <span>HDR-эффекты</span>
                <span class="hdr-pill-badge ${hdrFxOn ? 'on' : ''}" id="hdr-fx-mode-pill">${!hdrFxOn ? 'ВЫКЛ' : (isPerfGfx ? 'ОГРАНИЧ.' : 'ВКЛ')}</span>
              </div>
              <div class="setting-desc">Отдельный WebGPU-слой (rgba16float, extended EDR) для сверхъярких вспышек тапов, золотых искр крита/взрыва и зелёной ауры токсичности.${isPerfGfx ? ' В режиме «Производительность» фоновое HDR-свечение и число искр ограничены для экономии ресурсов.' : ''}</div>
            </div>
          </div>
          <button class="lg-switch ${hdrFxOn ? 'on' : ''}" id="settings-hdr-fx-toggle" type="button" role="switch" aria-checked="${hdrFxOn}" aria-label="HDR-эффекты"></button>
        </div>
        <div class="hdr-hw-meta">
          <span class="hdr-backend-badge ${isEdr ? 'edr' : ''}" id="hdr-backend-badge">${hdrSt.backend}</span>
          <span style="color:#c8d8ec">${hdrMetaLine}</span>
        </div>
        <button class="hdr-test-btn" id="hdr-test-toggle-btn" type="button" aria-expanded="${hdrTestOpen}">
          <span>🧪 Тест HDR (SDR #FFFFFF vs 1.0–4.0)</span>
          <span>${hdrTestOpen ? '▲ Скрыть' : '▼ Открыть'}</span>
        </button>
        ${hdrTestHtml}
      </div>

      <div class="section-label">Звук и тактильный отклик</div>
      <div class="setting-card">
        <div class="setting-row">
          <div class="setting-left">
            <div class="item-icon-box">${state.soundEnabled ? '🔊' : '🔇'}</div>
            <div style="min-width:0">
              <div class="setting-title">Звуковые эффекты</div>
              <div class="setting-desc">Хруст чипсов, перелив соусов, пузыри со специями и звуки событий.</div>
            </div>
          </div>
          <button class="lg-switch ${state.soundEnabled ? 'on' : ''}" id="settings-sound-toggle" type="button" role="switch" aria-checked="${state.soundEnabled}" aria-label="Звуковые эффекты"></button>
        </div>
      </div>

      <div class="setting-card">
        <div class="setting-row">
          <div class="setting-left">
            <div class="item-icon-box">📳</div>
            <div style="min-width:0">
              <div class="setting-title">
                <span>Тактильный отклик</span>
                <span class="hdr-pill-badge ${state.hapticsEnabled !== false ? 'on' : ''}" id="haptics-mode-pill">${state.hapticsEnabled !== false ? 'ВКЛ' : 'ВЫКЛ'}</span>
              </div>
              <div class="setting-desc">Нативный Taptic Engine на iPhone (Safari / PWA) и вибрация на Android при тапах, критах и взрывах чипсы.${Haptics.getPlatformInfo().isMacDesktop ? ' На macOS / MacBook браузер Safari не предоставляет веб-API для виброотклика трекпада.' : ''}</div>
            </div>
          </div>
          <button class="lg-switch ${state.hapticsEnabled !== false ? 'on' : ''}" id="settings-haptics-toggle" type="button" role="switch" aria-checked="${state.hapticsEnabled !== false}" aria-label="Тактильный отклик"></button>
        </div>
        <label class="hdr-test-btn" id="haptics-test-btn" for="ios-haptic-switch" role="button" tabindex="0">
          <span>📳 Проверить виброотклик</span>
          <span>Нажать</span>
        </label>
      </div>

      <div class="section-label">Данные и прогресс</div>
      <div class="setting-card danger">
        <div class="setting-left">
          <div class="item-icon-box">🗑️</div>
          <div style="min-width:0">
            <div class="setting-title" style="color:#ffded6">Сброс прогресса</div>
            <div class="setting-desc">Удаляет монеты, алмазы, уровни чипсов, улучшения и купленные локации (с подтверждением).</div>
          </div>
        </div>
        <button class="danger-reset-btn" id="settings-reset-btn" type="button">🗑️ Сбросить прогресс</button>
      </div>

      <div class="settings-footer-card" id="settings-footer-info">
        <div class="settings-footer-ver">ХРУСТИМ! • Версия ${APP_VERSION}</div>
        <div class="settings-footer-p3">✨ HDR (${hdrSt.backend}) • Display-P3</div>
        <div class="settings-footer-meta">
          ${p3HwLabel}<br>
          Экран: ${devResLabel}${isTouchMobile ? ' • Mobile GPU Boost' : ''}
        </div>
      </div>
    `;

    settingsBody.querySelectorAll('[data-color-scheme]').forEach(btn => {
      btn.addEventListener('click', () => {
        Sound.ensureCtx();
        const nextScheme = btn.dataset.colorScheme;
        if (!['light', 'dark', 'auto'].includes(nextScheme)) return;
        state.colorScheme = nextScheme;
        applyThemeAndHdr(false);
        Sound.playCoin();
        saveState();
        renderSettings();
        const toastMsg = nextScheme === 'dark'
          ? '🌙 Включена тёмная ночная тема!'
          : (nextScheme === 'light' ? '☀️ Включена светлая дневная тема!' : '⚙️ Автотема: следует системе устройства');
        showToast(toastMsg, 'green');
      });
    });

    settingsBody.querySelectorAll('[data-graphics-mode]').forEach(btn => {
      btn.addEventListener('click', () => {
        Sound.ensureCtx();
        const nextMode = btn.dataset.graphicsMode === 'performance' ? 'performance' : 'quality';
        state.graphicsMode = nextMode;
        applyGraphicsMode(false);
        Sound.playCoin();
        Haptics.trigger('ui');
        saveState();
        renderSettings();
        showToast(
          nextMode === 'performance'
            ? '🚀 Режим «Производительность»: DPR 1x, лёгкий рендер и ограниченный HDR'
            : '💎 Режим «Качество»: максимальная графика и полный HDR без ограничений!',
          'green'
        );
      });
    });

    settingsBody.querySelectorAll('[data-target-fps]').forEach(btn => {
      btn.addEventListener('click', () => {
        Sound.ensureCtx();
        const nextFps = Number(btn.dataset.targetFps) === 60 ? 60 : 120;
        state.targetFps = nextFps;
        perfTelemetry.frameTimes.length = 0;
        perfTelemetry.lastRenderMs = 0;
        Sound.playCoin();
        saveState();
        renderSettings();
        if (state.perfHudEnabled) renderPerfHudUI(true);
        showToast(nextFps === 120 ? '⚡ Включён режим 120 FPS (ProMotion)!' : '🔋 Включён стабильный режим 60 FPS!', 'green');
      });
    });

    document.getElementById('perf-hud-toggle-btn').addEventListener('click', () => {
      Sound.ensureCtx();
      state.perfHudEnabled = !state.perfHudEnabled;
      syncPerfHudVisibility();
      Sound.playCoin();
      saveState();
      renderSettings();
      showToast(state.perfHudEnabled ? '📊 HUD производительности включён!' : 'HUD производительности скрыт', state.perfHudEnabled ? 'green' : '');
    });

    document.getElementById('settings-hdr-fx-toggle').addEventListener('click', () => {
      Sound.ensureCtx();
      state.hdrEffectsEnabled = state.hdrEffectsEnabled === false ? true : false;
      HdrFxLayer.setEnabled(state.hdrEffectsEnabled);
      if (state.soundEnabled) Sound.playCoin();
      Haptics.trigger('ui');
      saveState();
      renderSettings();
      showToast(state.hdrEffectsEnabled ? '✨ HDR-эффекты включены!' : 'HDR-эффекты отключены', state.hdrEffectsEnabled ? 'green' : '');
    });

    document.getElementById('hdr-test-toggle-btn').addEventListener('click', () => {
      Sound.ensureCtx();
      hdrTestOpen = !hdrTestOpen;
      if (state.soundEnabled) Sound.playCoin();
      renderSettings();
    });

    if (hdrTestOpen) {
      const tc = document.getElementById('hdr-test-canvas');
      if (tc) HdrFxLayer.mountTestCanvas(tc);
    } else {
      HdrFxLayer.unmountTestCanvas();
    }

    document.getElementById('settings-sound-toggle').addEventListener('click', () => {
      state.soundEnabled = !state.soundEnabled;
      syncSoundIcon();
      if (state.soundEnabled) Sound.playCoin();
      saveState();
      renderSettings();
    });

    document.getElementById('settings-haptics-toggle').addEventListener('click', () => {
      state.hapticsEnabled = state.hapticsEnabled === false ? true : false;
      Haptics.syncOverlay();
      if (state.hapticsEnabled) Haptics.trigger('ui');
      Sound.ensureCtx();
      if (state.soundEnabled) Sound.playCoin();
      saveState();
      renderSettings();
      showToast(state.hapticsEnabled ? '📳 Тактильный отклик включён!' : 'Тактильный отклик выключен', state.hapticsEnabled ? 'green' : '');
    });

    const hapTestBtn = document.getElementById('haptics-test-btn');
    if (hapTestBtn) {
      hapTestBtn.addEventListener('click', () => {
        Sound.ensureCtx();
        const pi = Haptics.getPlatformInfo();
        if (pi.hasNativeVibrate) {
          try { navigator.vibrate([16, 22, 24]); } catch (_) {}
          showToast('📳 Импульс вибрации отправлен!', 'green');
        } else if (pi.isIOS) {
          showToast('📳 Taptic Engine сработал (проверь «Системные тактильные сигналы» в iOS)', 'green');
        } else {
          showToast('ℹ️ На macOS / MacBook браузер не даёт доступ к виброотклику трекпада', '');
        }
      });
    }

    document.getElementById('settings-reset-btn').addEventListener('click', () => {
      Sound.ensureCtx();
      openResetModal();
    });
  }

  sheetLayer.addEventListener('click', (e) => {
    if (e.target === sheetLayer && activeTab !== 'game') switchTab('game');
  });

  navButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.tab;
      if (target === activeTab && target !== 'game') switchTab('game');
      else switchTab(target);
    });
  });

  document.querySelectorAll('[data-close-sheet]').forEach(btn => {
    btn.addEventListener('click', () => switchTab('game'));
  });

  elStoreHudBtn.addEventListener('click', () => switchTab('store'));

  // Hidden Admin trigger: 5 consecutive taps on «ХРУСТИМ!» logo
  let logoTapCount = 0;
  let logoTapTimer = null;
  elBrandLogoTrigger.addEventListener('click', () => {
    logoTapCount += 1;
    clearTimeout(logoTapTimer);
    if (logoTapCount >= 5) {
      logoTapCount = 0;
      Sound.ensureCtx();
      Sound.playCoin();
      switchTab('admin');
      return;
    }
    logoTapTimer = setTimeout(() => { logoTapCount = 0; }, 2000);
  });

  elToxCard.addEventListener('click', () => switchTab('toxins'));
  elSauceCard.addEventListener('click', () => switchTab('flavors'));
  elOverdriveCta.addEventListener('click', () => activateOverdrive());

  /* ---- Shop Tab ---- */
  const shopList = document.getElementById('shop-list');
  document.querySelectorAll('#shop-subtabs .sub-tab').forEach(btn => {
    btn.addEventListener('click', () => {
      shopCategory = btn.dataset.shopCat;
      document.querySelectorAll('#shop-subtabs .sub-tab').forEach(b => b.classList.toggle('active', b === btn));
      renderShop();
    });
  });

  function renderShop() {
    const items = SHOP_UPGRADES[shopCategory] || [];
    shopList.innerHTML = '';
    items.forEach(upg => {
      const lvl = getLvl(upg.id);
      const isMax = upg.maxLvl && lvl >= upg.maxLvl;
      const cost = getUpgradeCost(upg);
      const isDia = upg.currency === 'diamonds';
      const canBuy = !isMax && (isDia ? state.diamonds >= cost : state.coins >= cost);

      const card = document.createElement('div');
      card.className = 'item-card';
      card.innerHTML = `
        <div class="item-icon-box">${upg.icon}</div>
        <div class="item-info">
          <div class="item-title-row">
            <span class="item-name">${upg.name}</span>
            <span class="item-lvl-pill">Ур. ${lvl}${upg.maxLvl ? '/' + upg.maxLvl : ''}</span>
          </div>
          <div class="item-desc">${upg.desc}</div>
        </div>
        <div class="buy-col">
          <button class="buy-btn ${isDia ? 'diamond-btn' : ''}" data-upg-id="${upg.id}" ${canBuy ? '' : 'disabled'}>
            ${isMax ? 'МАКС' : (formatCompact(cost) + (isDia ? ' 💎' : COIN_HTML))}
          </button>
        </div>
      `;
      card.querySelector('.buy-btn').addEventListener('click', () => buyUpgrade(upg));
      shopList.appendChild(card);
    });
  }

  function refreshShopButtons() {
    (SHOP_UPGRADES[shopCategory] || []).forEach(upg => {
      const btn = shopList.querySelector(`[data-upg-id="${upg.id}"]`);
      if (!btn) return;
      const lvl = getLvl(upg.id);
      const isMax = upg.maxLvl && lvl >= upg.maxLvl;
      const cost = getUpgradeCost(upg);
      const isDia = upg.currency === 'diamonds';
      btn.disabled = isMax || (isDia ? state.diamonds < cost : state.coins < cost);
    });
  }

  function buyUpgrade(upg) {
    const lvl = getLvl(upg.id);
    if (upg.maxLvl && lvl >= upg.maxLvl) return;
    const cost = getUpgradeCost(upg);
    const isDia = upg.currency === 'diamonds';
    if (isDia) {
      if (state.diamonds < cost) return;
      state.diamonds -= cost;
    } else {
      if (state.coins < cost) return;
      state.coins -= cost;
      displayedCoins = state.coins;
    }
    state.upgrades[upg.id] = lvl + 1;
    Sound.playCoin();
    renderShop();
    syncHudAndStatuses();
    saveState();
  }

  /* ---- Flavors Tab ---- */
  const flavorsList = document.getElementById('flavors-list');

  function getSauceDurationMs(flavor) {
    return Math.round(flavor.duration * (1 + getLvl('d_sauce') * 0.25) * 1000);
  }

  function renderFlavors() {
    const active = getActiveFlavorObj();
    flavorsList.innerHTML = '';

    FLAVORS.forEach(fl => {
      const isActive = active && active.id === fl.id;
      const durMs = getSauceDurationMs(fl);
      const canCoin = fl.coinCost > 0 && state.coins >= fl.coinCost;
      const canDia = fl.diamondCost > 0 && state.diamonds >= fl.diamondCost;

      const card = document.createElement('div');
      card.className = 'item-card' + (isActive ? ' active-item' : '');
      card.innerHTML = `
        <div class="item-icon-box" style="border-color:${fl.border}; box-shadow:inset 0 0 12px ${fl.glow}">${fl.icon}</div>
        <div class="item-info">
          <div class="item-title-row">
            <span class="item-name">${fl.name}</span>
            <span class="item-lvl-pill">x${fl.mult}</span>
          </div>
          <div class="item-desc">${fl.desc}</div>
          <div class="item-tags">
            <span class="tag">⏱ ${formatTime(durMs)}</span>
            <span class="tag cyan">${fl.viscosityIcon} ${fl.viscosityLabel}</span>
            ${isActive ? '<span class="tag green">АКТИВЕН</span>' : ''}
          </div>
        </div>
        <div class="buy-col">
          ${fl.coinCost > 0 ? `<button class="buy-btn" data-fl-coin="${fl.id}" ${canCoin ? '' : 'disabled'}>${formatCompact(fl.coinCost)}${COIN_HTML}</button>` : ''}
          ${fl.diamondCost > 0 ? `<button class="buy-btn diamond-btn" data-fl-dia="${fl.id}" ${canDia ? '' : 'disabled'}>${fl.diamondCost} 💎</button>` : ''}
        </div>
      `;

      const cBtn = card.querySelector(`[data-fl-coin="${fl.id}"]`);
      if (cBtn) cBtn.addEventListener('click', () => activateFlavor(fl, 'coins'));
      const dBtn = card.querySelector(`[data-fl-dia="${fl.id}"]`);
      if (dBtn) dBtn.addEventListener('click', () => activateFlavor(fl, 'diamonds'));
      flavorsList.appendChild(card);
    });
  }

  function refreshFlavorButtons() {
    FLAVORS.forEach(fl => {
      const cBtn = flavorsList.querySelector(`[data-fl-coin="${fl.id}"]`);
      if (cBtn) cBtn.disabled = state.coins < fl.coinCost;
      const dBtn = flavorsList.querySelector(`[data-fl-dia="${fl.id}"]`);
      if (dBtn) dBtn.disabled = state.diamonds < fl.diamondCost;
    });
  }

  function activateFlavor(fl, currency) {
    if (currency === 'coins') {
      if (state.coins < fl.coinCost) return;
      state.coins -= fl.coinCost;
      displayedCoins = state.coins;
    } else {
      if (state.diamonds < fl.diamondCost) return;
      state.diamonds -= fl.diamondCost;
    }
    const durMs = getSauceDurationMs(fl);
    state.activeSauce = { id: fl.id, endsAt: Date.now() + durMs, totalDuration: durMs };
    if (state.achStats) state.achStats.saucesUsed = (state.achStats.saucesUsed || 0) + 1;
    sauceH.fill(0);
    sauceMassTotal = 0;
    pendantDrops.length = 0;
    sauceFlecks.length = 0;
    seedSurfaceFluids(true);
    chipBufDirty = true;
    Sound.playPour(fl.viscosity);
    saveState();
    showToast(`${fl.icon} ${fl.name} (${fl.viscosityLabel}, x${fl.mult}) полит на чипс!`, 'green');
    switchTab('game');
  }

  /* ---- Toxins Tab ---- */
  const toxinsBody = document.getElementById('toxins-body');

  function getToxicityGain(baseGain) {
    return Math.max(5, Math.round(baseGain * (1 - getLvl('t_imm') * 0.1)));
  }

  function renderToxins() {
    const overdrive = isOverdriveActive();
    const debuff = isDebuffActive();
    const readyOD = !overdrive && !debuff && state.toxicity >= 100;
    const immLvl = getLvl('t_imm');
    const immMax = 5;
    const immCost = Math.floor(6 * Math.pow(1.75, immLvl));
    const charcoalCost = getCharcoalCost();
    const antidoteCoins = getAntidoteCoinCost();

    let badgeClass = 'tox-badge';
    let badgeText = 'Безопасно';
    if (overdrive) badgeText = '☢️ ОВЕРДРАЙВ x25';
    else if (debuff) { badgeClass += ' purple'; badgeText = state.debuffType === 'cooldown' ? 'Отходняк (x0.5)' : 'Отравление (x0.6)'; }
    else if (readyOD) { badgeClass += ' danger'; badgeText = '⚡ 100% — ГОТОВ ОВЕРДРАЙВ!'; }
    else if (state.toxicity >= 80) { badgeClass += ' warn'; badgeText = '⚠️ ОПАСНАЯ ЗОНА'; }

    toxinsBody.innerHTML = `
      <div class="tox-dashboard">
        <div class="tox-dash-top">
          <div class="tox-pct" id="tox-dash-pct">${Math.round(state.toxicity)}% ☣️</div>
          <div class="${badgeClass}" id="tox-dash-badge">${badgeText}</div>
        </div>
        <div class="tox-meter"><div class="tox-meter-fill" id="tox-dash-bar" style="width:${Math.min(100, state.toxicity)}%"></div></div>
        <div class="tox-rules">
          • <b>0–79%</b>: чистый буст + бонус 💎, кислота подсвечивает трещины.<br>
          • <b>80–99%</b>: авто-доход -30%, чипсы трескаются быстрее.<br>
          • <b>100%</b>: открой <b>Овердрайв x25</b> на 30с! Передоз сверху даёт штраф (лечится Антидотом).
        </div>
        <button class="overdrive-big-btn ${readyOD ? 'visible' : ''}" id="tox-overdrive-btn" type="button">
          ☢️ ЗАПУСТИТЬ ТОКСИЧНЫЙ ОВЕРДРАЙВ (x25 на 30с)
        </button>
      </div>

      <div class="section-label">Химические добавки (Буст + 💎 Алмазы)</div>
      <div id="toxins-add-list" style="display:flex;flex-direction:column;gap:8px"></div>

      <div class="section-label">Детокс и защита</div>
      <div class="item-card">
        <div class="item-icon-box">⚫</div>
        <div class="item-info">
          <div class="item-name">Активированный уголь</div>
          <div class="item-desc">Снимает -35% токсичности со шкалы</div>
        </div>
        <div class="buy-col">
          <button class="buy-btn" id="btn-charcoal" ${(state.coins >= charcoalCost && state.toxicity > 0) ? '' : 'disabled'}>${formatCompact(charcoalCost)}${COIN_HTML}</button>
        </div>
      </div>

      <div class="item-card">
        <div class="item-icon-box">💉</div>
        <div class="item-info">
          <div class="item-name">Антидот</div>
          <div class="item-desc">Сбрасывает токсичность в 0% и снимает любой штраф</div>
        </div>
        <div class="buy-col">
          <button class="buy-btn" id="btn-anti-coin" ${(state.coins >= antidoteCoins && (state.toxicity > 0 || debuff)) ? '' : 'disabled'}>${formatCompact(antidoteCoins)}${COIN_HTML}</button>
          <button class="buy-btn diamond-btn" id="btn-anti-dia" ${(state.diamonds >= 3 && (state.toxicity > 0 || debuff)) ? '' : 'disabled'}>3 💎</button>
        </div>
      </div>

      <div class="item-card">
        <div class="item-icon-box">🧬</div>
        <div class="item-info">
          <div class="item-title-row">
            <span class="item-name">Мутация иммунитета</span>
            <span class="item-lvl-pill">Ур. ${immLvl}/${immMax}</span>
          </div>
          <div class="item-desc">-10% к набору токсичности от всех добавок</div>
        </div>
        <div class="buy-col">
          <button class="buy-btn diamond-btn" id="btn-imm" ${(immLvl < immMax && state.diamonds >= immCost) ? '' : 'disabled'}>${immLvl >= immMax ? 'МАКС' : immCost + ' 💎'}</button>
        </div>
      </div>
    `;

    const addList = document.getElementById('toxins-add-list');
    TOXINS.forEach(tx => {
      const gain = getToxicityGain(tx.toxGain);
      const canBuy = state.coins >= tx.coinCost && !overdrive;
      const card = document.createElement('div');
      card.className = 'item-card';
      card.innerHTML = `
        <div class="item-icon-box" style="border-color:rgba(92,255,108,0.45)">${tx.icon}</div>
        <div class="item-info">
          <div class="item-title-row">
            <span class="item-name">${tx.name}</span>
            <span class="item-lvl-pill">x${tx.mult}</span>
          </div>
          <div class="item-desc">${tx.desc}</div>
          <div class="item-tags">
            <span class="tag">⏱ ${formatTime(tx.duration * 1000)}</span>
            <span class="tag red">+${gain}% ☣️</span>
            <span class="tag cyan">+${tx.rewardDiamonds} 💎</span>
          </div>
        </div>
        <div class="buy-col">
          <button class="buy-btn toxic-btn" data-tx-id="${tx.id}" ${canBuy ? '' : 'disabled'}>${formatCompact(tx.coinCost)}${COIN_HTML}</button>
        </div>
      `;
      card.querySelector('.buy-btn').addEventListener('click', () => activateToxin(tx));
      addList.appendChild(card);
    });

    document.getElementById('tox-overdrive-btn').addEventListener('click', () => activateOverdrive());
    document.getElementById('btn-charcoal').addEventListener('click', () => {
      const c = getCharcoalCost();
      if (state.coins < c || state.toxicity <= 0) return;
      state.coins -= c;
      displayedCoins = state.coins;
      state.toxicity = Math.max(0, state.toxicity - 35);
      chipBufDirty = true;
      Sound.playCoin();
      showToast('Уголь принят! Токсичность -35%', 'green');
      renderToxins();
      syncHudAndStatuses();
      saveState();
    });
    document.getElementById('btn-anti-coin').addEventListener('click', () => useAntidote('coins'));
    document.getElementById('btn-anti-dia').addEventListener('click', () => useAntidote('diamonds'));
    document.getElementById('btn-imm').addEventListener('click', () => {
      if (immLvl >= immMax || state.diamonds < immCost) return;
      state.diamonds -= immCost;
      state.upgrades.t_imm = immLvl + 1;
      Sound.playUnlock();
      showToast('Иммунитет усилен!', 'green');
      renderToxins();
      syncHudAndStatuses();
      saveState();
    });
  }

  function refreshToxinLiveMeters() {
    const pctEl = document.getElementById('tox-dash-pct');
    const barEl = document.getElementById('tox-dash-bar');
    if (pctEl) pctEl.textContent = Math.round(state.toxicity) + '% ☣️';
    if (barEl) barEl.style.width = Math.min(100, state.toxicity) + '%';
    TOXINS.forEach(tx => {
      const btn = toxinsBody.querySelector(`[data-tx-id="${tx.id}"]`);
      if (btn) btn.disabled = state.coins < tx.coinCost || isOverdriveActive();
    });
  }

  function activateToxin(tx) {
    if (state.coins < tx.coinCost || isOverdriveActive()) return;
    state.coins -= tx.coinCost;
    displayedCoins = state.coins;
    state.diamonds += tx.rewardDiamonds;

    const gain = getToxicityGain(tx.toxGain);
    const wasMax = state.toxicity >= 100;
    state.toxicity = Math.min(100, state.toxicity + gain);
    chipBufDirty = true;
    seedSurfaceFluids(false);
    Sound.playToxic();

    if (wasMax) {
      state.activeToxin = null;
      state.debuffType = 'poison';
      state.debuffTotalDuration = 120000;
      state.debuffEndsAt = Date.now() + 120000;
      showToast('🤢 ПЕРЕДОЗ! Отравление x0.6 на 2 мин (нужен Антидот)', 'red');
    } else {
      const durMs = tx.duration * 1000;
      state.activeToxin = {
        id: tx.id, name: tx.name, mult: tx.mult, critBonus: tx.critBonus || 0,
        endsAt: Date.now() + durMs, totalDuration: durMs
      };
      if (state.toxicity >= 100) showToast(`+${tx.rewardDiamonds} 💎! 100% — доступен ОВЕРДРАЙВ x25!`, 'green');
      else showToast(`${tx.icon} ${tx.name} (x${tx.mult}) + ${tx.rewardDiamonds} 💎!`, 'green');
    }
    renderToxins();
    syncHudAndStatuses();
    HdrFxLayer.syncAmbientState();
    saveState();
  }

  function activateOverdrive() {
    if (state.toxicity < 100 || isOverdriveActive() || isDebuffActive()) return;
    state.activeToxin = null;
    state.overdriveEndsAt = Date.now() + 30000;
    if (state.achStats) state.achStats.overdrivesUsed = (state.achStats.overdrivesUsed || 0) + 1;
    chipBufDirty = true;
    seedSurfaceFluids(false);
    Sound.playUnlock();
    showToast('☢️ ТОКСИЧНЫЙ ОВЕРДРАЙВ x25 на 30 секунд!', 'green');
    saveState();
    switchTab('game');
    HdrFxLayer.syncAmbientState();
  }

  function useAntidote(currency) {
    if (state.toxicity <= 0 && !isDebuffActive()) return;
    if (currency === 'coins') {
      const c = getAntidoteCoinCost();
      if (state.coins < c) return;
      state.coins -= c;
      displayedCoins = state.coins;
    } else {
      if (state.diamonds < 3) return;
      state.diamonds -= 3;
    }
    state.toxicity = 0;
    state.debuffType = null;
    state.debuffEndsAt = 0;
    surfaceToxBlobs.length = 0;
    chipBufDirty = true;
    Sound.playUnlock();
    showToast('💉 Антидот сработал! Токсичность 0%, штрафы сняты', 'green');
    renderToxins();
    syncHudAndStatuses();
    HdrFxLayer.syncAmbientState();
    saveState();
  }

  /* ---- Admin Tab ---- */
  const adminBody = document.getElementById('admin-body');

  function renderAdmin() {
    if (!adminUnlocked) {
      adminBody.innerHTML = `
        <div class="admin-lock-box" id="admin-lock-box">
          <div style="font-size:38px">🔒</div>
          <div style="font-size:16px;font-weight:900;color:#ffeab2">Запрос пароля</div>
          <div style="font-size:12px;color:#d8c2a6;line-height:1.35">Введите пароль администратора для доступа к управлению балансом, чипсами и эффектами.</div>
          <input class="admin-input" id="admin-pass-input" type="password" inputmode="text" placeholder="••••" autocomplete="off">
          <div class="admin-err" id="admin-err"></div>
          <button class="buy-btn" id="admin-login-btn" style="width:100%;max-width:240px;padding:10px" type="button">ВОЙТИ В АДМИНКУ</button>
        </div>
      `;

      const input = document.getElementById('admin-pass-input');
      const err = document.getElementById('admin-err');
      const lockBox = document.getElementById('admin-lock-box');

      function tryLogin() {
        if (input.value === state.adminPassword) {
          adminUnlocked = true;
          Sound.playUnlock();
          showToast('🔓 Админ-панель открыта!', 'green');
          renderAdmin();
          syncHudAndStatuses();
        } else {
          err.textContent = 'Неверный пароль!';
          lockBox.classList.remove('shake');
          void lockBox.offsetWidth;
          lockBox.classList.add('shake');
          input.value = '';
          input.focus();
        }
      }

      document.getElementById('admin-login-btn').addEventListener('click', tryLogin);
      input.addEventListener('keydown', (e) => { if (e.key === 'Enter') tryLogin(); });
      setTimeout(() => input.focus(), 60);
      return;
    }

    adminBody.innerHTML = `
      <button class="admin-action gold" id="adm-preset" type="button" style="padding:11px;font-size:12px">
        🌟 Пресет референса (2,450,180${COIN_HTML} • Lay's • Чили x10 • Токс)
      </button>

      <div class="section-label">Выдать монеты ${COIN_HTML}</div>
      <div class="admin-grid">
        <button class="admin-action" data-add-coins="10000" type="button">+10K</button>
        <button class="admin-action" data-add-coins="1000000" type="button">+1M</button>
        <button class="admin-action" data-add-coins="100000000" type="button">+100M</button>
      </div>
      <div class="admin-inline-row">
        <input class="admin-input" id="adm-coins-custom" type="number" placeholder="Задать точное кол-во монет">
        <button class="admin-action gold" id="adm-coins-set" type="button">Задать</button>
      </div>

      <div class="section-label">Выдать алмазы 💎</div>
      <div class="admin-grid">
        <button class="admin-action" data-add-dia="10" type="button">+10 💎</button>
        <button class="admin-action" data-add-dia="100" type="button">+100 💎</button>
        <button class="admin-action" data-add-dia="1000" type="button">+1000 💎</button>
      </div>

      <div class="section-label">Чипсы, локации и эффекты</div>
      <div class="admin-grid-2">
        <button class="admin-action green" id="adm-unlock-all" type="button">🔓 Открыть все чипсы</button>
        <button class="admin-action gold" id="adm-unlock-locs" type="button">🗺️ Открыть все локации</button>
        <button class="admin-action red" id="adm-chili" type="button">🌶️ Чили соус (x10)</button>
        <button class="admin-action green" id="adm-acid" type="button">🧪 Кислотный режим</button>
        <button class="admin-action green" id="adm-tox100" type="button">☣️ Токсичность 100%</button>
        <button class="admin-action" id="adm-tox0" type="button">💉 Сбросить токсины</button>
        <button class="admin-action gold" id="adm-spice-bub" type="button">🫧 Пузырь специй</button>
      </div>

      <div class="section-label">Призвать редкий чипс (тест)</div>
      <div class="admin-grid">
        <button class="admin-action gold" id="adm-var-folded" type="button">🥟 Сложенный</button>
        <button class="admin-action red" id="adm-var-burnt" type="button">🖤 Подгорелый</button>
        <button class="admin-action gold" id="adm-var-golden" type="button">✨ Золотой</button>
      </div>

      <div class="section-label">События сцен (раз в 5 мин / 2 мин)</div>
      <div class="admin-grid">
        <button class="admin-action gold" id="adm-event-fireworks" type="button">🎆 Салют (Зима)</button>
        <button class="admin-action green" id="adm-event-summer" type="button">🦝 Енот (Лето)</button>
        <button class="admin-action green" id="adm-event-factory" type="button">💨 Газ (Завод)</button>
      </div>

      <div class="section-label">Каньон Чили (события сцены)</div>
      <div class="admin-grid">
        <button class="admin-action gold" id="adm-open-canyon" type="button">🏜️ Каньон Чили</button>
        <button class="admin-action" id="adm-event-canyon-wind" type="button">🌪️ Ветер (Каньон)</button>
        <button class="admin-action" id="adm-event-canyon-boil" type="button">🫖 Чайник (Каньон)</button>
      </div>

      <div class="section-label">Глобальный множитель клика (сейчас: x${state.adminMult})</div>
      <div class="admin-grid">
        <button class="admin-action ${state.adminMult === 1 ? 'active-mult' : ''}" data-set-mult="1" type="button">x1 (Норма)</button>
        <button class="admin-action ${state.adminMult === 10 ? 'active-mult' : ''}" data-set-mult="10" type="button">x10</button>
        <button class="admin-action ${state.adminMult === 100 ? 'active-mult' : ''}" data-set-mult="100" type="button">x100</button>
      </div>

      <div class="section-label">Безопасность и сброс</div>
      <div class="admin-inline-row">
        <input class="admin-input" id="adm-new-pass" type="text" placeholder="Новый пароль админки">
        <button class="admin-action" id="adm-save-pass" type="button">Сменить</button>
      </div>
      <div class="admin-grid-2">
        <button class="admin-action" id="adm-lock-now" type="button">🔒 Заблокировать</button>
        <button class="admin-action red" id="adm-reset-save" type="button">🗑️ Сбросить игру</button>
      </div>
    `;

    document.getElementById('adm-preset').addEventListener('click', () => applyReferencePreset(false));
    adminBody.querySelectorAll('[data-add-coins]').forEach(b => {
      b.addEventListener('click', () => {
        const v = Number(b.dataset.addCoins);
        state.coins += v;
        displayedCoins = state.coins;
        Sound.playCoin();
        syncHudAndStatuses();
        saveState();
        showToast(`+${formatCompact(v)} $ выдано`, 'green');
      });
    });
    document.getElementById('adm-coins-set').addEventListener('click', () => {
      const val = Number(document.getElementById('adm-coins-custom').value);
      if (!Number.isFinite(val) || val < 0) return;
      state.coins = Math.floor(val);
      displayedCoins = state.coins;
      Sound.playCoin();
      syncHudAndStatuses();
      saveState();
      showToast(`Баланс: ${formatNumber(state.coins)} $`, 'green');
    });
    adminBody.querySelectorAll('[data-add-dia]').forEach(b => {
      b.addEventListener('click', () => {
        const v = Number(b.dataset.addDia);
        state.diamonds += v;
        Sound.playCoin();
        syncHudAndStatuses();
        saveState();
        showToast(`+${v} 💎 выдано`, 'green');
      });
    });
    document.getElementById('adm-unlock-all').addEventListener('click', () => {
      state.unlockedChips = [0, 1, 2, 3];
      Sound.playUnlock();
      renderLevels();
      saveState();
      showToast('Все 4 уровня чипсов открыты!', 'green');
    });
    document.getElementById('adm-unlock-locs').addEventListener('click', () => {
      state.unlockedLocations = LOCATIONS.map(l => l.id);
      Sound.playUnlock();
      if (typeof checkAchievements === 'function') checkAchievements(false);
      saveState();
      syncHudAndStatuses();
      showToast('🗺️ Все 5 локаций открыты в Магазине!', 'green');
    });
    document.getElementById('adm-chili').addEventListener('click', () => {
      const chili = FLAVORS.find(f => f.id === 'chili');
      const dur = 510 * 1000;
      state.activeSauce = { id: chili.id, endsAt: Date.now() + dur, totalDuration: dur };
      sauceH.fill(0);
      pendantDrops.length = 0;
      sauceFlecks.length = 0;
      seedSurfaceFluids(true);
      chipBufDirty = true;
      Sound.playPour(chili.viscosity);
      saveState();
      switchTab('game');
      showToast('🌶️ Чили соус (x10) активирован!', 'green');
    });
    document.getElementById('adm-acid').addEventListener('click', () => {
      const acidTx = TOXINS.find(t => t.id === 'acid');
      const dur = acidTx.duration * 1000;
      state.activeToxin = { id: acidTx.id, name: acidTx.name, mult: acidTx.mult, critBonus: acidTx.critBonus, endsAt: Date.now() + dur, totalDuration: dur };
      state.toxicity = Math.max(state.toxicity, 60);
      chipState.acidMaxCountdown = getAcidTimerDuration();
      chipState.acidCountdown = chipState.acidMaxCountdown;
      seedSurfaceFluids(false);
      chipBufDirty = true;
      Sound.playToxic();
      syncHudAndStatuses();
      saveState();
      switchTab('game');
      showToast('🧪 Кислотная приправа активирована!', 'green');
    });
    document.getElementById('adm-spice-bub').addEventListener('click', () => {
      if (!getActiveFlavorObj()) {
        const chili = FLAVORS.find(f => f.id === 'chili');
        state.activeSauce = { id: chili.id, endsAt: Date.now() + 300000, totalDuration: 300000 };
        seedSurfaceFluids(false);
      }
      spawnSpiceBubble(true);
      switchTab('game');
      showToast('🫧 Пузырь со специями появился на чипсе!', 'green');
    });
    document.getElementById('adm-var-folded').addEventListener('click', () => {
      resetChipIntegrity(true, 'folded');
      switchTab('game');
    });
    document.getElementById('adm-var-burnt').addEventListener('click', () => {
      resetChipIntegrity(true, 'burnt');
      switchTab('game');
    });
    document.getElementById('adm-var-golden').addEventListener('click', () => {
      resetChipIntegrity(true, 'golden');
      switchTab('game');
    });
    document.getElementById('adm-event-fireworks').addEventListener('click', () => {
      if (!state.unlockedLocations.includes('winter')) state.unlockedLocations.push('winter');
      state.currentLocation = 'winter';
      applyThemeAndHdr(true);
      resizeSkyCanvas();
      triggerTimedSceneEvent('winter', EVENT_DURATION_SEC, true);
      switchTab('game');
      showToast('🎆 Новогодний салют запущен на 2 минуты!', 'green');
    });
    document.getElementById('adm-event-summer').addEventListener('click', () => {
      if (!state.unlockedLocations.includes('summer')) state.unlockedLocations.push('summer');
      state.currentLocation = 'summer';
      applyThemeAndHdr(true);
      resizeSkyCanvas();
      triggerTimedSceneEvent('summer', EVENT_DURATION_SEC, true);
      switchTab('game');
      showToast('🦝 Енот и летняя листва запущены на 2 минуты!', 'green');
    });
    document.getElementById('adm-event-factory').addEventListener('click', () => {
      if (!state.unlockedLocations.includes('factory')) state.unlockedLocations.push('factory');
      state.currentLocation = 'factory';
      applyThemeAndHdr(true);
      resizeSkyCanvas();
      triggerTimedSceneEvent('factory', EVENT_DURATION_SEC, true);
      switchTab('game');
      showToast('💨 Утечка газа на заводе запущена! Тапни по вентилю слева, чтобы перекрыть.', 'green');
    });
    document.getElementById('adm-open-canyon').addEventListener('click', () => {
      if (!state.unlockedLocations.includes('canyon')) state.unlockedLocations.push('canyon');
      state.currentLocation = 'canyon';
      applyThemeAndHdr(true);
      if (typeof checkAchievements === 'function') checkAchievements(false);
      saveState();
      switchTab('game');
      showToast('🏜️ Открыта локация «Каньон Чили»!', 'green');
    });
    document.getElementById('adm-event-canyon-wind').addEventListener('click', () => {
      if (!state.unlockedLocations.includes('canyon')) state.unlockedLocations.push('canyon');
      state.currentLocation = 'canyon';
      applyThemeAndHdr(true);
      if (typeof Canyon3D !== 'undefined') Canyon3D.triggerWindEvent(EVENT_DURATION_SEC, true);
      switchTab('game');
      if (typeof HdrFxLayer !== 'undefined' && HdrFxLayer.syncAmbientState) HdrFxLayer.syncAmbientState();
      showToast('🌪️ Пустынный ветер и перекати-поле запущены на 2 минуты!', 'green');
    });
    document.getElementById('adm-event-canyon-boil').addEventListener('click', () => {
      if (!state.unlockedLocations.includes('canyon')) state.unlockedLocations.push('canyon');
      state.currentLocation = 'canyon';
      applyThemeAndHdr(true);
      if (typeof Canyon3D !== 'undefined') Canyon3D.triggerKettleBoil(true, true);
      switchTab('game');
    });
    document.getElementById('adm-tox100').addEventListener('click', () => {
      state.debuffType = null;
      state.overdriveEndsAt = 0;
      state.toxicity = 100;
      seedSurfaceFluids(false);
      chipBufDirty = true;
      Sound.playToxic();
      syncHudAndStatuses();
      saveState();
      switchTab('game');
      showToast('☢️ Токсичность 100% — жми Овердрайв!', 'green');
    });
    document.getElementById('adm-tox0').addEventListener('click', () => {
      state.toxicity = 0;
      state.activeToxin = null;
      state.debuffType = null;
      state.overdriveEndsAt = 0;
      surfaceToxBlobs.length = 0;
      chipBufDirty = true;
      Sound.playCoin();
      syncHudAndStatuses();
      saveState();
      showToast('Токсичность сброшена до 0%', 'green');
    });
    adminBody.querySelectorAll('[data-set-mult]').forEach(b => {
      b.addEventListener('click', () => {
        state.adminMult = Number(b.dataset.setMult);
        Sound.playCoin();
        renderAdmin();
        syncHudAndStatuses();
        saveState();
        showToast(`Множитель клика: x${state.adminMult}`, 'green');
      });
    });
    document.getElementById('adm-save-pass').addEventListener('click', () => {
      const np = document.getElementById('adm-new-pass').value.trim();
      if (np.length < 2) { showToast('Пароль минимум 2 символа', 'red'); return; }
      state.adminPassword = np;
      saveState();
      document.getElementById('adm-new-pass').value = '';
      showToast('Пароль админки обновлён!', 'green');
    });
    document.getElementById('adm-lock-now').addEventListener('click', () => {
      adminUnlocked = false;
      renderAdmin();
      syncHudAndStatuses();
      showToast('Админка заблокирована');
    });

    let resetConfirm = false;
    const resetBtn = document.getElementById('adm-reset-save');
    resetBtn.addEventListener('click', () => {
      if (!resetConfirm) {
        resetConfirm = true;
        resetBtn.textContent = '⚠️ Точно сбросить?';
        setTimeout(() => { resetConfirm = false; if (resetBtn) resetBtn.textContent = '🗑️ Сбросить игру'; }, 3000);
        return;
      }
      performFullProgressReset();
    });
  }

  function applyReferencePreset(silent = false) {
    const now = Date.now();
    state.coins = 2450180;
    displayedCoins = 2450180;
    state.diamonds = 32;
    state.unlockedChips = [0, 1, 2, 3];
    state.currentChip = 1;
    state.adminMult = 1;
    state.upgrades.c1 = 14;
    state.upgrades.c3 = 1;
    state.upgrades.d_mult = 0;
    state.activeSauce = { id: 'chili', endsAt: now + (8 * 60 + 15) * 1000, totalDuration: 10 * 60 * 1000 };
    state.toxicity = 68;
    state.overdriveEndsAt = 0;
    state.debuffType = null;
    state.activeToxin = {
      id: 'msg', name: 'Глутамат (E621)', mult: 2, critBonus: 0,
      endsAt: now + (4 * 60 + 32) * 1000, totalDuration: 6 * 60 * 1000
    };
    resetChipIntegrity(false);
    seedSurfaceFluids(false);
    chipBufDirty = true;
    if (!silent) Sound.playUnlock();
    renderLevels();
    syncHudAndStatuses();
    if (!silent) {
      saveState();
      switchTab('game');
      showToast('🌟 Пресет референса активирован!', 'green');
    }
  }

