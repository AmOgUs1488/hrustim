/* ХРУСТИМ! Module 7: 55 Achievements, Daily Rewards, Changelog, Bootstrap & PWA Banner */
'use strict';

  /* ================================================================
     8B. 55 ACHIEVEMENTS SYSTEM + DAILY LOGIN REWARDS (DEVICE DATE)
     ================================================================ */
  function getTotalUpgradesBought() {
    let sum = 0;
    const upg = state.upgrades || {};
    for (const k in upg) {
      if (Object.prototype.hasOwnProperty.call(upg, k)) sum += (Number(upg[k]) || 0);
    }
    return sum;
  }

  const ACHIEVEMENTS = [
    // Чипсы и коллекция (3)
    { id: 'chip_2',      icon: '🥔', name: 'Первый из крутых чипсов', desc: 'Купи 2-й уровень чипсов (Lay\'s).', target: 1, getVal: () => state.unlockedChips.includes(1) ? 1 : 0 },
    { id: 'chip_3',      icon: '🥫', name: 'Хруст-аристократ',        desc: 'Купи 3-й уровень чипсов (Pringles).', target: 1, getVal: () => state.unlockedChips.includes(2) ? 1 : 0 },
    { id: 'chip_all',    icon: '👑', name: 'Супер-чипс',              desc: 'Открой все 4 уровня чипсов в игре!', target: 4, getVal: () => state.unlockedChips.length },
    // Тапы по чипсе (7)
    { id: 'click_1',     icon: '👆', name: 'Первый хруст',            desc: 'Сделай первый тап по чипсе.', target: 1, getVal: () => state.totalClicks || 0 },
    { id: 'click_25',    icon: '👋', name: 'Разогрев пальцев',        desc: 'Сделай 25 тапов по чипсам.', target: 25, getVal: () => state.totalClicks || 0 },
    { id: 'click_100',   icon: '🥁', name: 'Ритм хруста',             desc: 'Сделай 100 тапов.', target: 100, getVal: () => state.totalClicks || 0 },
    { id: 'click_500',   icon: '⚡', name: 'Скоростной хруст',        desc: 'Сделай 500 тапов.', target: 500, getVal: () => state.totalClicks || 0 },
    { id: 'click_2000',  icon: '🔥', name: 'Турбо-палец',             desc: 'Сделай 2 000 тапов.', target: 2000, getVal: () => state.totalClicks || 0 },
    { id: 'click_10000', icon: '💥', name: 'Мастер тапов',            desc: 'Сделай 10 000 тапов.', target: 10000, getVal: () => state.totalClicks || 0 },
    { id: 'click_50000', icon: '🚀', name: 'Хруст-легенда',           desc: 'Сделай 50 000 тапов.', target: 50000, getVal: () => state.totalClicks || 0 },
    // Заработок монет (10)
    { id: 'coin_1k',     icon: '🪙', name: 'Первая тысяча',           desc: 'Заработай 1 000 монет.', target: 1e3, fmt: true, getVal: () => Math.max(state.totalCoinsEarned || 0, state.coins || 0) },
    { id: 'coin_25k',    icon: '💵', name: 'Карманные крошки',        desc: 'Заработай 25 000 монет.', target: 2.5e4, fmt: true, getVal: () => Math.max(state.totalCoinsEarned || 0, state.coins || 0) },
    { id: 'coin_250k',   icon: '💰', name: 'Четверть миллиона',       desc: 'Заработай 250 000 монет.', target: 2.5e5, fmt: true, getVal: () => Math.max(state.totalCoinsEarned || 0, state.coins || 0) },
    { id: 'coin_2m',     icon: '🏦', name: 'Чипсовый миллионер',      desc: 'Заработай 2.5M монет.', target: 2.5e6, fmt: true, getVal: () => Math.max(state.totalCoinsEarned || 0, state.coins || 0) },
    { id: 'coin_50m',    icon: '💼', name: 'Хрустящий бизнес',        desc: 'Заработай 50M монет.', target: 5e7, fmt: true, getVal: () => Math.max(state.totalCoinsEarned || 0, state.coins || 0) },
    { id: 'coin_1b',     icon: '🏛️', name: 'Первый миллиард',         desc: 'Заработай 1B монет.', target: 1e9, fmt: true, getVal: () => Math.max(state.totalCoinsEarned || 0, state.coins || 0) },
    { id: 'coin_10b',    icon: '💎', name: 'Снековый магнат',         desc: 'Заработай 10B монет.', target: 1e10, fmt: true, getVal: () => Math.max(state.totalCoinsEarned || 0, state.coins || 0) },
    { id: 'coin_100b',   icon: '🌍', name: 'Империя вкуса',           desc: 'Заработай 100B монет.', target: 1e11, fmt: true, getVal: () => Math.max(state.totalCoinsEarned || 0, state.coins || 0) },
    { id: 'coin_1t',     icon: '🪐', name: 'Триллионный хруст',       desc: 'Заработай 1T монет.', target: 1e12, fmt: true, getVal: () => Math.max(state.totalCoinsEarned || 0, state.coins || 0) },
    { id: 'coin_50t',    icon: '✨', name: 'Король галактики чипсов', desc: 'Заработай 50T монет.', target: 5e13, fmt: true, getVal: () => Math.max(state.totalCoinsEarned || 0, state.coins || 0) },
    // Разбитые чипсы (6)
    { id: 'break_1',     icon: '🍪', name: 'Вдребезги!',              desc: 'Разбей первую чипсину до 0%.', target: 1, getVal: () => state.chipsBroken || 0 },
    { id: 'break_10',    icon: '🔨', name: 'Крушитель снеков',        desc: 'Разбей 10 чипсов.', target: 10, getVal: () => state.chipsBroken || 0 },
    { id: 'break_50',    icon: '💣', name: 'Фабрика крошек',          desc: 'Разбей 50 чипсов.', target: 50, getVal: () => state.chipsBroken || 0 },
    { id: 'break_200',   icon: '🌪️', name: 'Буря из крошек',          desc: 'Разбей 200 чипсов.', target: 200, getVal: () => state.chipsBroken || 0 },
    { id: 'break_500',   icon: '☄️', name: 'Абсолютный разлом',       desc: 'Разбей 500 чипсов.', target: 500, getVal: () => state.chipsBroken || 0 },
    { id: 'break_1500',  icon: '🌋', name: 'Сотрясатель пачек',       desc: 'Разбей 1 500 чипсов.', target: 1500, getVal: () => state.chipsBroken || 0 },
    // Локации (5)
    { id: 'loc_2',       icon: '❄️', name: 'Смена обстановки',        desc: 'Открой 2 локации.', target: 2, getVal: () => state.unlockedLocations.length },
    { id: 'loc_3',       icon: '☀️', name: 'Отпуск на террасе',       desc: 'Открой 3 локации.', target: 3, getVal: () => state.unlockedLocations.length },
    { id: 'loc_canyon',  icon: '🏜️', name: 'Покоритель каньона',      desc: 'Открой локацию «Каньон Чили».', target: 1, getVal: () => state.unlockedLocations.includes('canyon') ? 1 : 0 },
    { id: 'loc_all',     icon: '🗺️', name: 'Повелитель миров',        desc: 'Купи и открой все 5 локаций!', target: 5, getVal: () => state.unlockedLocations.length },
    { id: 'loc_factory', icon: '🏭', name: 'Главный технолог',        desc: 'Открой локацию «Секретный завод».', target: 1, getVal: () => state.unlockedLocations.includes('factory') ? 1 : 0 },
    // Улучшения и сила клика (8)
    { id: 'upg_1',       icon: '🔧', name: 'Первая прокачка',         desc: 'Купи первое улучшение.', target: 1, getVal: () => getTotalUpgradesBought() },
    { id: 'upg_10',      icon: '⚙️', name: 'Уверенный старт',         desc: 'Достигни 10 уровней улучшений.', target: 10, getVal: () => getTotalUpgradesBought() },
    { id: 'upg_25',      icon: '📈', name: 'Оптимизатор хруста',      desc: 'Достигни 25 уровней улучшений.', target: 25, getVal: () => getTotalUpgradesBought() },
    { id: 'upg_50',      icon: '🏗️', name: 'Инженер вкуса',           desc: 'Достигни 50 уровней улучшений.', target: 50, getVal: () => getTotalUpgradesBought() },
    { id: 'upg_100',     icon: '🤖', name: 'Авто-империя',            desc: 'Достигни 100 уровней улучшений.', target: 100, getVal: () => getTotalUpgradesBought() },
    { id: 'auto_1',      icon: '⏱️', name: 'Пассивный доход',         desc: 'Запусти автоматический доход.', target: 1, getVal: () => getPassiveDps(true) >= 1 ? 1 : 0 },
    { id: 'tap_10k',     icon: '💪', name: 'Мощный тап',              desc: 'Разгони доход за 1 тап до 10K $.', target: 1e4, fmt: true, getVal: () => getClickValue(false) },
    { id: 'tap_500k',    icon: '⚡', name: 'Молниеносный удар',       desc: 'Разгони доход за 1 тап до 500K $.', target: 5e5, fmt: true, getVal: () => getClickValue(false) },
    // Алмазы (3)
    { id: 'dia_25',      icon: '💠', name: 'Охотник за кристаллами',  desc: 'Накопи 25 алмазов.', target: 25, getVal: () => Math.max(state.diamonds || 0, (state.achStats && state.achStats.totalDiamondsEarned) || 0) },
    { id: 'dia_250',     icon: '💎', name: 'Алмазный сейф',           desc: 'Накопи 250 алмазов.', target: 250, getVal: () => Math.max(state.diamonds || 0, (state.achStats && state.achStats.totalDiamondsEarned) || 0) },
    { id: 'dia_1000',    icon: '👑', name: 'Кристальный барон',       desc: 'Накопи 1 000 алмазов.', target: 1000, getVal: () => Math.max(state.diamonds || 0, (state.achStats && state.achStats.totalDiamondsEarned) || 0) },
    // Соусы, специи, токсичность, комбо (5)
    { id: 'sauce_1',     icon: '🌶️', name: 'Соусный гурман',          desc: 'Полей чипсу любым соусом.', target: 1, getVal: () => Math.max(state.activeSauce ? 1 : 0, (state.achStats && state.achStats.saucesUsed) || 0) },
    { id: 'spice_1',     icon: '🫧', name: 'Ловец специй',            desc: 'Лопни первый пузырь со специями.', target: 1, getVal: () => (state.achStats && state.achStats.spiceBubblesPopped) || 0 },
    { id: 'spice_20',    icon: '🌟', name: 'Мастер специй',           desc: 'Лопни 20 пузырей со специями.', target: 20, getVal: () => (state.achStats && state.achStats.spiceBubblesPopped) || 0 },
    { id: 'overdrive_1', icon: '☢️', name: 'Кислотный прорыв',        desc: 'Активируй Овердрайв x25.', target: 1, getVal: () => Math.max(isOverdriveActive() ? 1 : 0, (state.achStats && state.achStats.overdrivesUsed) || 0) },
    { id: 'combo_25',    icon: '🔥', name: 'Хруст-огонь!',            desc: 'Набери комбо-серию x25.', target: 25, getVal: () => Math.max(comboCount || 0, (state.achStats && state.achStats.maxCombo) || 0) },
    // Редкие чипсы, енот, Каньон Чили, интерактив и ежедневные награды (8)
    { id: 'rare_1',            icon: '✨', name: 'Редкая находка',          desc: 'Поймай золотую/сложенную или смахни подгорелую чипсу.', target: 1, getVal: () => (state.achStats && state.achStats.rareHandled) || 0 },
    { id: 'raccoon_skin',      icon: '👒', name: 'Стильный дачник',         desc: 'Купи «Костюм дачника» для енота.', target: 1, getVal: () => (state.unlockedRaccoonSkins || []).includes('dachnik') ? 1 : 0 },
    { id: 'raccoon_beekeeper', icon: '🐝', name: 'Медовый пасечник',        desc: 'Купи «Костюм пасечника» для енота.', target: 1, getVal: () => (state.unlockedRaccoonSkins || []).includes('beekeeper') ? 1 : 0 },
    { id: 'canyon_coyote',     icon: '🦊', name: 'Друг койота',             desc: 'Разбуди и поиграй с койотом на веранде каньона 3 раза.', target: 3, getVal: () => (state.achStats && state.achStats.coyoteTaps) || 0 },
    { id: 'canyon_kettle',     icon: '🫖', name: 'Чаепитие на закате',      desc: 'Открой или закрой крышку чайника в каньоне 3 раза.', target: 3, getVal: () => (state.achStats && state.achStats.canyonKettleTaps) || 0 },
    { id: 'canyon_fire_prank', icon: '🔥', name: 'Игры с огнём',            desc: 'Сожги лассо или лопни бутылку чили у камина в каньоне.', target: 1, getVal: () => (state.achStats && state.achStats.canyonFireDestroys) || 0 },
    { id: 'prop_1',            icon: '☕', name: 'Любопытный исследователь',desc: 'Взаимодействуй с предметом локации или погладь енота.', target: 1, getVal: () => (state.achStats && state.achStats.propInteractions) || 0 },
    { id: 'daily_1',           icon: '🎁', name: 'Ежедневный ритуал',       desc: 'Забери свою первую ежедневную награду.', target: 1, getVal: () => (state.dailyReward && state.dailyReward.totalClaims) || 0 }
  ];

  let achFilter = 'all';
  let hasUnseenAchievements = false;
  let lastAchCheckMs = 0;
  const elAchBtn = document.getElementById('achievements-btn');
  const elAchBtnDot = document.getElementById('ach-btn-dot');
  const elAchBody = document.getElementById('achievements-body');
  const elAchCountPill = document.getElementById('ach-count-pill');

  function syncAchBtnDot() {
    if (elAchBtnDot) elAchBtnDot.classList.toggle('visible', hasUnseenAchievements);
  }

  function checkAchievements(silent = false) {
    if (!Array.isArray(state.unlockedAchievements)) state.unlockedAchievements = [];
    const owned = new Set(state.unlockedAchievements);
    let newlyUnlocked = [];
    for (let i = 0; i < ACHIEVEMENTS.length; i++) {
      const a = ACHIEVEMENTS[i];
      if (owned.has(a.id)) continue;
      if (a.getVal() >= a.target) {
        owned.add(a.id);
        state.unlockedAchievements.push(a.id);
        newlyUnlocked.push(a);
      }
    }
    if (newlyUnlocked.length > 0) {
      if (!silent) {
        hasUnseenAchievements = true;
        syncAchBtnDot();
        const first = newlyUnlocked[0];
        const extra = newlyUnlocked.length > 1 ? ` (+${newlyUnlocked.length - 1})` : '';
        showToast(`🏆 Достижение: «${first.name}»${extra}!`, 'green');
        Sound.playUnlock();
      }
      if (activeTab === 'achievements') renderAchievements();
      scheduleSave();
    }
    return newlyUnlocked.length;
  }

  function checkAchievementsThrottled() {
    const now = performance.now();
    if (now - lastAchCheckMs < 1100) return;
    lastAchCheckMs = now;
    checkAchievements(false);
  }

  function renderAchievements() {
    if (!elAchBody) return;
    const owned = new Set(state.unlockedAchievements || []);
    const doneCount = owned.size;
    const total = ACHIEVEMENTS.length;
    const pct = Math.round((doneCount / Math.max(1, total)) * 100);
    if (elAchCountPill) elAchCountPill.textContent = `${doneCount} / ${total}`;
    const allTabBtn = document.querySelector('#ach-subtabs [data-ach-filter="all"]');
    if (allTabBtn) allTabBtn.textContent = `Все (${total})`;

    elAchBody.innerHTML = '';
    const sumCard = document.createElement('div');
    sumCard.className = 'ach-summary-card';
    sumCard.innerHTML = `
      <div class="ach-summary-top">
        <span>🏆 Прогресс коллекции</span>
        <span style="color:#ffe27a">${doneCount} / ${total} (${pct}%)</span>
      </div>
      <div class="ach-bar-track"><div class="ach-bar-fill" style="width:${pct}%"></div></div>
    `;
    elAchBody.appendChild(sumCard);

    let shown = 0;
    for (let i = 0; i < ACHIEVEMENTS.length; i++) {
      const a = ACHIEVEMENTS[i];
      const isDone = owned.has(a.id);
      if (achFilter === 'done' && !isDone) continue;
      if (achFilter === 'todo' && isDone) continue;
      shown++;
      const cur = isDone ? a.target : Math.min(a.target, Math.max(0, a.getVal()));
      const p = Math.min(100, Math.round((cur / Math.max(1, a.target)) * 100));
      const curLabel = a.fmt ? formatCompact(cur) : formatNumber(cur);
      const tgtLabel = a.fmt ? formatCompact(a.target) : formatNumber(a.target);
      const card = document.createElement('div');
      card.className = 'ach-card' + (isDone ? ' done' : '');
      card.dataset.achId = a.id;
      card.innerHTML = `
        <div class="ach-ico">${a.icon}</div>
        <div class="ach-info">
          <div class="ach-head-row">
            <span class="ach-name">${a.name}</span>
            <span class="ach-badge">${isDone ? '✓ ПОЛУЧЕНО' : `${curLabel} / ${tgtLabel}`}</span>
          </div>
          <div class="ach-desc">${a.desc}</div>
          <div class="ach-mini-track"><div class="ach-mini-fill" style="width:${p}%"></div></div>
        </div>
      `;
      elAchBody.appendChild(card);
    }
    if (shown === 0) {
      const emp = document.createElement('div');
      emp.className = 'empty-sheet-card';
      emp.innerHTML = `
        <div class="empty-sheet-icon">${achFilter === 'done' ? '🎯' : '👑'}</div>
        <div class="empty-sheet-title">${achFilter === 'done' ? 'Пока нет полученных' : `Все ${total} достижений получены!`}</div>
        <div class="empty-sheet-desc">${achFilter === 'done' ? 'Тапай по чипсе, открывай вкусы и локации — первые достижения придут уже через минуту.' : 'Невероятно! Ты абсолютный чемпион «ХРУСТИМ!»'}</div>
      `;
      elAchBody.appendChild(emp);
    }
  }

  if (elAchBtn) {
    elAchBtn.addEventListener('click', () => {
      Sound.ensureCtx();
      Sound.playCoin();
      switchTab(activeTab === 'achievements' ? 'game' : 'achievements');
    });
  }
  document.querySelectorAll('#ach-subtabs .sub-tab').forEach(btn => {
    btn.addEventListener('click', () => {
      achFilter = btn.dataset.achFilter || 'all';
      document.querySelectorAll('#ach-subtabs .sub-tab').forEach(b => b.classList.toggle('active', b === btn));
      renderAchievements();
    });
  });

  // ---- Daily Login Rewards (uses local device clock YYYY-MM-DD & scales dynamically with single-tap earnings!) ----
  const elDailyBanner = document.getElementById('daily-reward-banner');
  const elDailyBannerIcon = document.getElementById('daily-banner-icon');
  const elDailyBannerTitle = document.getElementById('daily-banner-title');
  const elDailyBannerVal = document.getElementById('daily-banner-val');
  const elDailyBannerClaim = document.getElementById('daily-banner-claim');
  const elDailyModal = document.getElementById('daily-reward-modal');
  const elDailyModalGrid = document.getElementById('daily-modal-grid');
  const elDailyModalMeta = document.getElementById('daily-modal-meta');
  const elDailyModalClaim = document.getElementById('daily-modal-claim');
  const elDailyModalClose = document.getElementById('daily-modal-close');

  function getLocalDeviceDateKey(d = new Date()) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }
  function getYesterdayDeviceDateKey() {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    return getLocalDeviceDateKey(d);
  }
  function formatDeviceDateDisplay(d = new Date()) {
    return `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.${d.getFullYear()}`;
  }

  function isDailyRewardAvailable() {
    const dr = state.dailyReward || {};
    return dr.lastClaimDate !== getLocalDeviceDateKey();
  }

  function getUpcomingDailyStreak() {
    const dr = state.dailyReward || {};
    const today = getLocalDeviceDateKey();
    if (dr.lastClaimDate === today) return Math.max(1, dr.streak || 1);
    if (dr.lastClaimDate === getYesterdayDeviceDateKey()) return (dr.streak || 0) + 1;
    return 1;
  }

  function computeDailyRewardForDay(dayNum, streakCount, tapPower) {
    const tp = Math.max(1, tapPower || getClickValue(false));
    const cycleIdx = Math.floor(Math.max(0, streakCount - 1) / 7);
    const streakCoinMult = 1 + Math.min(1.2, cycleIdx * 0.22 + (dayNum - 1) * 0.06);
    const tapTier = Math.max(0, Math.floor(Math.log10(tp)));
    const streakDiaMult = 1 + Math.min(0.6, cycleIdx * 0.15);

    if (dayNum === 1) return { day: 1, type: 'coins', icon: '🪙', coins: Math.max(500, Math.round(tp * 180 * streakCoinMult)), diamonds: 0 };
    if (dayNum === 2) return { day: 2, type: 'coins', icon: '💰', coins: Math.max(1200, Math.round(tp * 280 * streakCoinMult)), diamonds: 0 };
    if (dayNum === 3) return { day: 3, type: 'diamonds', icon: '💎', coins: 0, diamonds: Math.round((10 + tapTier * 6) * streakDiaMult) };
    if (dayNum === 4) return { day: 4, type: 'coins', icon: '🏆', coins: Math.max(3000, Math.round(tp * 420 * streakCoinMult)), diamonds: 0 };
    if (dayNum === 5) return { day: 5, type: 'diamonds', icon: '💠', coins: 0, diamonds: Math.round((18 + tapTier * 9) * streakDiaMult) };
    if (dayNum === 6) return { day: 6, type: 'coins', icon: '👑', coins: Math.max(6000, Math.round(tp * 600 * streakCoinMult)), diamonds: 0 };
    return {
      day: 7, type: 'both', icon: '🎁',
      coins: Math.max(12000, Math.round(tp * 900 * streakCoinMult)),
      diamonds: Math.round((35 + tapTier * 14) * streakDiaMult)
    };
  }

  function formatDailyRewardLabel(rew) {
    if (rew.type === 'both') return `+${formatCompact(rew.coins)} $ и +${rew.diamonds} 💎`;
    if (rew.type === 'diamonds') return `+${formatNumber(rew.diamonds)} 💎`;
    return `+${formatCompact(rew.coins)} $`;
  }

  let lastDailyBannerKey = '';
  function syncDailyRewardBanner() {
    if (!elDailyBanner) return;
    const avail = isDailyRewardAvailable() && activeTab === 'game';
    gameShell.classList.toggle('daily-ready', avail);
    elDailyBanner.classList.toggle('visible', avail);
    if (!avail) return;

    const tapPower = getClickValue(false);
    const nextStreak = getUpcomingDailyStreak();
    const dayNum = ((nextStreak - 1) % 7) + 1;
    const key = `${getLocalDeviceDateKey()}|${nextStreak}|${tapPower}`;
    if (key === lastDailyBannerKey) return;
    lastDailyBannerKey = key;

    const rew = computeDailyRewardForDay(dayNum, nextStreak, tapPower);
    if (elDailyBannerIcon) elDailyBannerIcon.textContent = rew.icon;
    if (elDailyBannerTitle) elDailyBannerTitle.textContent = `Награда дня • День ${dayNum}`;
    if (elDailyBannerVal) elDailyBannerVal.textContent = formatDailyRewardLabel(rew);
  }

  function renderDailyRewardModal() {
    if (!elDailyModalGrid) return;
    const tapPower = getClickValue(false);
    const avail = isDailyRewardAvailable();
    const nextStreak = getUpcomingDailyStreak();
    const activeDayNum = ((nextStreak - 1) % 7) + 1;
    elDailyModalGrid.innerHTML = '';

    for (let d = 1; d <= 7; d++) {
      const rew = computeDailyRewardForDay(d, nextStreak, tapPower);
      const isToday = d === activeDayNum;
      const isClaimed = d < activeDayNum || (!avail && d === activeDayNum);
      const cell = document.createElement('div');
      cell.className = 'daily-day-cell' + (d === 7 ? ' day7' : '') + (isToday && avail ? ' today' : '') + (isClaimed ? ' claimed' : '');
      if (d === 7) {
        cell.innerHTML = `
          <div>
            <div class="daily-day-num">День 7 • Супер-награда</div>
            <div class="daily-day-amt">${formatDailyRewardLabel(rew)}</div>
          </div>
          <div class="daily-day-ico">${isClaimed ? '✅' : rew.icon}</div>
        `;
      } else {
        cell.innerHTML = `
          <div class="daily-day-num">День ${d}</div>
          <div class="daily-day-ico">${isClaimed ? '✅' : rew.icon}</div>
          <div class="daily-day-amt">${formatDailyRewardLabel(rew)}</div>
        `;
      }
      elDailyModalGrid.appendChild(cell);
    }

    if (elDailyModalMeta) {
      elDailyModalMeta.innerHTML = `
        <span>📅 Дата: <b>${formatDeviceDateDisplay()}</b></span>
        <span>👆 Доход/тап: <b>+${formatCompact(tapPower)} $</b></span>
      `;
    }
    if (elDailyModalClaim) {
      elDailyModalClaim.disabled = !avail;
      elDailyModalClaim.textContent = avail ? `🎁 Забрать (${formatDailyRewardLabel(computeDailyRewardForDay(activeDayNum, nextStreak, tapPower))})` : '✓ Получено сегодня';
    }
  }

  function openDailyRewardModal() {
    renderDailyRewardModal();
    if (elDailyModal) elDailyModal.classList.add('open');
  }

  function claimDailyReward() {
    if (!isDailyRewardAvailable()) {
      showToast('Сегодня награда уже получена — заходи завтра!', 'green');
      return false;
    }
    Sound.ensureCtx();
    const tapPower = getClickValue(false);
    const nextStreak = getUpcomingDailyStreak();
    const dayNum = ((nextStreak - 1) % 7) + 1;
    const rew = computeDailyRewardForDay(dayNum, nextStreak, tapPower);

    if (rew.coins > 0) {
      state.coins += rew.coins;
      state.totalCoinsEarned += rew.coins;
      displayedCoins = state.coins;
    }
    if (rew.diamonds > 0) {
      state.diamonds += rew.diamonds;
      if (state.achStats) state.achStats.totalDiamondsEarned = (state.achStats.totalDiamondsEarned || 0) + rew.diamonds;
    }
    state.dailyReward = {
      lastClaimDate: getLocalDeviceDateKey(),
      streak: nextStreak,
      totalClaims: ((state.dailyReward && state.dailyReward.totalClaims) || 0) + 1
    };

    Sound.playUnlock();
    Haptics.trigger('crit');
    if (typeof HdrFxLayer !== 'undefined' && HdrFxLayer.spawnTap) {
      HdrFxLayer.spawnTap(chipCX, chipCY - 30, true, false);
    }
    showToast(`🎁 Ежедневная награда (День ${dayNum}): ${formatDailyRewardLabel(rew)}!`, 'green');
    if (elDailyModal) elDailyModal.classList.remove('open');
    lastDailyBannerKey = '';
    syncDailyRewardBanner();
    checkAchievements(false);
    syncHudAndStatuses();
    saveState(true);
    return true;
  }

  if (elDailyBannerClaim) {
    elDailyBannerClaim.addEventListener('click', (e) => {
      e.stopPropagation();
      claimDailyReward();
    });
  }
  if (elDailyBanner) {
    elDailyBanner.addEventListener('click', () => {
      Sound.ensureCtx();
      Sound.playCoin();
      openDailyRewardModal();
    });
  }
  if (elDailyModalClaim) elDailyModalClaim.addEventListener('click', () => claimDailyReward());
  if (elDailyModalClose) elDailyModalClose.addEventListener('click', () => elDailyModal.classList.remove('open'));
  if (elDailyModal) elDailyModal.addEventListener('click', (e) => { if (e.target === elDailyModal) elDailyModal.classList.remove('open'); });

  // Extend __HRUSTIM_PROPS__ with Achievements & Daily Rewards helpers for clean E2E testing
  Object.assign(window.__HRUSTIM_PROPS__, {
    getAchievementsInfo: () => ({
      total: ACHIEVEMENTS.length,
      unlocked: (state.unlockedAchievements || []).slice(),
      names: ACHIEVEMENTS.map(a => a.name)
    }),
    getDailyRewardInfo: () => {
      const tapPower = getClickValue(false);
      const nextStreak = getUpcomingDailyStreak();
      const dayNum = ((nextStreak - 1) % 7) + 1;
      return {
        available: isDailyRewardAvailable(),
        deviceDate: getLocalDeviceDateKey(),
        lastClaimDate: state.dailyReward ? state.dailyReward.lastClaimDate : null,
        streak: nextStreak,
        dayNum,
        tapPower,
        reward: computeDailyRewardForDay(dayNum, nextStreak, tapPower)
      };
    },
    claimDailyReward: () => claimDailyReward(),
    getGraphicsMode: () => ({
      mode: state.graphicsMode,
      lite: perfState.lite,
      hdrPerf: HdrFxLayer.getStatus().performanceMode,
      hdrDpr: HdrFxLayer.getStatus().dpr,
      canvasDpr: deviceMetrics.canvasDpr
    })
  });

  /* ================================================================
     9. SOUND TOGGLE, SPLASH DISMISS & BOOTSTRAP
     ================================================================ */
  const soundBtn = document.getElementById('sound-btn');
  const soundIconOn = document.getElementById('sound-icon-on');
  const soundIconOff = document.getElementById('sound-icon-off');

  function syncSoundIcon() {
    soundBtn.classList.toggle('muted', !state.soundEnabled);
    soundIconOn.style.display = state.soundEnabled ? 'block' : 'none';
    soundIconOff.style.display = state.soundEnabled ? 'none' : 'block';
    const spOn = document.getElementById('splash-sound-on');
    const spOff = document.getElementById('splash-sound-off');
    if (spOn && spOff) {
      spOn.style.display = state.soundEnabled ? 'block' : 'none';
      spOff.style.display = state.soundEnabled ? 'none' : 'block';
    }
  }

  soundBtn.addEventListener('click', () => {
    state.soundEnabled = !state.soundEnabled;
    syncSoundIcon();
    if (state.soundEnabled) Sound.playCoin();
    saveState();
  });

  // Populate splash burst, PWA icon & orbiting chips from single embedded asset registry (zero duplicate base64!)
  document.querySelectorAll('[data-asset-src]').forEach(img => {
    const k = img.dataset.assetSrc;
    if (window.GAME_ASSETS && window.GAME_ASSETS[k]) img.src = window.GAME_ASSETS[k];
  });
  document.querySelectorAll('[data-orbit-chip]').forEach(img => {
    const k = img.dataset.orbitChip;
    if (window.GAME_ASSETS && window.GAME_ASSETS[k]) img.src = window.GAME_ASSETS[k];
  });

  const splashEl = document.getElementById('splash-screen');
  const spInfoModal = document.getElementById('splash-info-modal');
  const spInfoIcon = document.getElementById('sp-info-icon');
  const spInfoTitle = document.getElementById('sp-info-title');
  const spInfoBody = document.getElementById('sp-info-body');
  document.getElementById('sp-info-close').addEventListener('click', () => spInfoModal.classList.remove('open'));
  spInfoModal.addEventListener('click', (e) => { if (e.target === spInfoModal) spInfoModal.classList.remove('open'); });

  function dismissSplash() {
    if (splashEl.classList.contains('hidden')) return;
    Sound.ensureCtx();
    Sound.playCrunch(false, false, 0, 0, state.currentChip);
    splashEl.classList.add('hidden');
    setTimeout(() => {
      splashEl.style.display = 'none';
      HdrFxLayer.syncAmbientState();
    }, 350);
  }

  document.getElementById('splash-btn').addEventListener('click', (e) => {
    e.stopPropagation();
    dismissSplash();
  });

  document.getElementById('splash-sound-btn').addEventListener('click', (e) => {
    e.stopPropagation();
    state.soundEnabled = !state.soundEnabled;
    syncSoundIcon();
    if (state.soundEnabled) Sound.playCoin();
    saveState();
  });

  document.getElementById('splash-settings-btn').addEventListener('click', (e) => {
    e.stopPropagation();
    dismissSplash();
    switchTab('settings');
  });

  function openSplashInfoModal(mode) {
    if (mode === 'changelog') {
      spInfoIcon.textContent = '📰';
      spInfoTitle.textContent = 'Журнал обновлений';
      spInfoBody.innerHTML = `
        <div class="changelog-entry">
          <div class="changelog-ver"><span>Версия ${APP_VERSION}</span><span>🏜️</span></div>
          <ul class="changelog-list">
            <li><b>🏜️ Релиз локации «Каньон Чили»:</b> новая проработанная веранда на краю каньона с койотом теперь доступна в Магазине между Новогодней зимой и Летней террасой!</li>
            <li><b>🔊 Новые звуки сцены:</b> звонкий стеклянный звон бутылки чили, приглушённый удар лассо и металлический звук крышки чугунного чайника.</li>
            <li><b>🏆 +5 новых достижений (всего 55):</b> за костюм пасечника и секреты «Каньона Чили».</li>
            <li><b>🚀 Режимы графики и оптимизация:</b> переключение «Производительность / Качество» в Настройках с умным ограничением HDR для слабых устройств.</li>
          </ul>
        </div>
        <div class="changelog-entry">
          <div class="changelog-ver"><span>Версия 0.7.3 beta</span><span>🔥</span></div>
          <ul class="changelog-list">
            <li><b>Каньон Чили и физика веранды:</b> отдельный деревянный пол, физика огня в камине, койота, чайника, лассо и бутылки чили, тёплая палитра и прокрутка в Магазине.</li>
          </ul>
        </div>
        <div class="changelog-entry">
          <div class="changelog-ver"><span>Версия 0.7.2 beta</span><span>🏭</span></div>
          <ul class="changelog-list">
            <li><b>Исправление интерактивной сцены на локации «Завод»:</b> добавлено ответвление трубы, интерактивный вентиль с цветокоррекцией сцены без наложения и физика лёгкого газа.</li>
          </ul>
        </div>
        <div class="changelog-entry">
          <div class="changelog-ver"><span>Версия 0.7.1 beta</span><span>🐝</span></div>
          <ul class="changelog-list">
            <li><b>Багфикс, костюм пасечника (+2 💎/удар) и газ на Заводе:</b> улучшено гауссово размытие интерфейса и добавлен интерактивный вентиль.</li>
          </ul>
        </div>
        <div class="changelog-entry">
          <div class="changelog-ver"><span>Версия 0.7.0 beta</span><span>⚙️</span></div>
          <ul class="changelog-list">
            <li><b>Технические улучшения:</b> модульная архитектура, оптимизация под слабые устройства, 50 достижений и ежедневные награды.</li>
          </ul>
        </div>
      `;
    } else {
      spInfoIcon.textContent = 'ℹ️';
      spInfoTitle.textContent = 'О игре «ХРУСТИМ!»';
      spInfoBody.innerHTML = `
        <div>Версия <b>${APP_VERSION}</b> — картофельный кликер с физикой соусов, трещин, мини-взрывами чипсов, ${ACHIEVEMENTS.length} достижениями, ежедневными наградами, активными питомцами и WebGPU EDR HDR освещением.</div>
        <div style="margin-top:6px;opacity:0.85">Автосохранение работает локально на вашем устройстве.</div>
      `;
    }
    spInfoModal.classList.add('open');
  }

  document.querySelectorAll('[data-splash-info]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      Sound.ensureCtx();
      Sound.playCoin();
      openSplashInfoModal(btn.dataset.splashInfo);
    });
  });

  splashEl.addEventListener('click', (e) => {
    if (e.target.closest('button')) return;
    dismissSplash();
  });

  const liveChipPose = { x: 0, y: 0, drawSize: 0, rot: 0, ready: false };
  const urlParams = new URLSearchParams(window.location.search);
  loadState();
  checkAchievements(true);
  applyThemeAndHdr(true);
  HdrFxLayer.setEnabled(state.hdrEffectsEnabled !== false);
  HdrFxLayer.init(
    document.getElementById('hdr-fx-layer'),
    stageWrap,
    () => {
      const splashOpen = elSplashScreen && !elSplashScreen.classList.contains('hidden') && elSplashScreen.style.display !== 'none';
      const visible = activeTab === 'game' && !splashOpen && !document.hidden;
      const od = isOverdriveActive();
      const hasTox = !!getActiveToxinObj();
      let toxIntensity = 0;
      if (od) toxIntensity = 1.0;
      else if (state.toxicity >= 35 || hasTox) {
        toxIntensity = Math.max(hasTox ? 0.35 : 0, Math.min(1, (state.toxicity - 25) / 75));
      }
      const bobNow = Math.sin(performance.now() * 0.0023) * 4.0;
      const curFl = getActiveFlavorObj();
      const activeChipSrc = (curFl && sauceMassTotal > 0.08) ? compositeChipBuf : chipBuf;
      return {
        visible,
        stageW,
        stageH,
        loc: state.currentLocation || 'classic',
        isNight: effectiveColorMode === 'dark',
        toxIntensity,
        overdrive: od,
        chipX: liveChipPose.ready ? liveChipPose.x : (chipCX + phys.offX + burntSwipe.dragX),
        chipY: liveChipPose.ready ? liveChipPose.y : (chipCY + bobNow + phys.offY + burntSwipe.dragY),
        chipSize,
        chipDrawSize: liveChipPose.ready ? liveChipPose.drawSize : (chipSize * Math.max(0.05, phys.scale)),
        chipRot: liveChipPose.ready ? liveChipPose.rot : phys.rot,
        chipIdx: state.currentChip || 0,
        hasSauce: !!(curFl && sauceMassTotal > 0.15),
        hpRatio: liveBasePixels > 0 ? Math.min(1, livePixels / liveBasePixels) : 1,
        chipCanvas: activeChipSrc,
        isGolden: chipState.variant === 'golden',
        shattering: chipState.shattering || chipState.flicking || chipState.dissolving,
        factoryGasDensity: (state.currentLocation === 'factory' && sceneEvent.factoryGas) ? sceneEvent.factoryGas.density : 0
      };
    }
  );
  Haptics.syncOverlay();
  resetChipIntegrity(false);
  seedSurfaceFluids(false);
  syncSoundIcon();
  renderLevels();
  resizeCanvas();
  syncHudAndStatuses();

  if (urlParams.get('demo') === '1') {
    splashEl.style.display = 'none';
    applyReferencePreset(true);
    const chipParam = urlParams.get('chip');
    if (chipParam !== null && CHIPS[Number(chipParam)]) {
      state.currentChip = Number(chipParam);
      resetChipIntegrity(false);
      seedSurfaceFluids(false);
      renderLevels();
      syncHudAndStatuses();
    }
    const sauceParam = urlParams.get('sauce');
    if (sauceParam === 'none') {
      state.activeSauce = null;
      state.toxicity = 0;
      state.activeToxin = null;
      surfaceToxBlobs.length = 0;
      sauceH.fill(0);
      soakMap.fill(0);
      sauceMassTotal = 0;
      pendantDrops.length = 0;
      sauceFlecks.length = 0;
      syncHudAndStatuses();
    } else if (sauceParam) {
      const customFl = FLAVORS.find(f => f.id === sauceParam);
      if (customFl) {
        const dur = customFl.duration * 1000;
        state.activeSauce = { id: customFl.id, endsAt: Date.now() + dur, totalDuration: dur };
        state.toxicity = 0;
        state.activeToxin = null;
        surfaceToxBlobs.length = 0;
        syncHudAndStatuses();
      }
    }
    if (urlParams.get('demoDryCracks') === '1') {
      state.activeSauce = null;
      state.toxicity = 0;
      state.activeToxin = null;
      surfaceToxBlobs.length = 0;
      sauceH.fill(0);
      soakMap.fill(0);
      sauceMassTotal = 0;
      pendantDrops.length = 0;
      sauceFlecks.length = 0;
      syncHudAndStatuses();
      setTimeout(() => {
        refreshLiveChipGrid();
        chipState.hp = Math.round(chipState.maxHp * 0.48);
        addProceduralCrack(liveCenterX, liveCenterY, 2, true);
        addProceduralCrack(liveCenterX - 0.06, liveCenterY + 0.04, 1, true);
        snapOffRealChunk(liveCenterX, liveCenterY, true, chipCX, chipCY, 1);
        snapOffRealChunk(-0.34, -0.14, false, chipCX, chipCY, 1);
        snapOffRealChunk(0.32, 0.20, false, chipCX, chipCY, 1);
        syncIntegrityHud();
      }, 120);
    } else if (urlParams.get('demoSauceFlow') === '1') {
      // Showcase real per-sauce viscosity, 3D ridge/contour enveloping, hanging pendant drops & optional soggy state!
      const wantSoggy = urlParams.get('soggy') === '1';
      const steps = Number(urlParams.get('steps') || (wantSoggy ? 340 : 120));
      setTimeout(() => {
        refreshLiveChipGrid();
        sauceH.fill(0);
        soakMap.fill(0);
        sauceMassTotal = 0;
        pendantDrops.length = 0;
        sauceFlecks.length = 0;
        chipState.sogginess = 0;
        chipState.soggyNotified = true;
        const fl = getActiveFlavorObj();
        if (fl) {
          for (let step = 0; step < steps; step++) {
            stepFluids(0.05, 1 + step * 0.05, fl, chipCX, chipCY, 1);
          }
          if (!wantSoggy) {
            soakMap.fill(0);
            chipState.sogginess = 0.06;
          }
          chipBufDirty = true;
          rebuildChipBuffer(10);
          syncIntegrityHud();
        }
      }, 120);
    } else if (urlParams.get('demoVariant')) {
      const v = urlParams.get('demoVariant');
      state.activeSauce = null;
      state.toxicity = 0;
      state.activeToxin = null;
      surfaceToxBlobs.length = 0;
      syncHudAndStatuses();
      setTimeout(() => {
        resetChipIntegrity(false, v);
        if (v === 'folded') {
          chipState.foldedActive = true;
          chipState.foldedTaps = 4;
          chipState.foldedEndsAt = Date.now() + 9000;
        } else if (v === 'burnt') {
          for (let i = 0; i < 6; i++) {
            burntSmokes.push({
              x: chipCX + (Math.random() - 0.5) * 90,
              y: chipCY - 15 - Math.random() * 55,
              vx: 0, vy: -10, r: 16 + Math.random() * 14, life: 0.55
            });
          }
        } else if (v === 'golden') {
          for (let i = 0; i < 10; i++) {
            const ang = (i / 10) * Math.PI * 2;
            goldenGlints.push({
              x: chipCX + Math.cos(ang) * (chipSize * 0.36),
              y: chipCY + Math.sin(ang) * (chipSize * 0.32),
              sz: 7 + (i % 3) * 2.5, life: 0.55, rot: ang
            });
          }
        }
        chipBufDirty = true;
        rebuildChipBuffer(10);
        syncVariantAndAcidPills();
      }, 140);
    } else if (urlParams.get('demoSpiceBubble') === '1') {
      state.toxicity = 0;
      state.activeToxin = null;
      surfaceToxBlobs.length = 0;
      setTimeout(() => {
        refreshLiveChipGrid();
        sauceH.fill(0);
        const fl = getActiveFlavorObj();
        for (let s = 0; s < 140; s++) stepFluids(0.05, 1 + s * 0.05, fl, chipCX, chipCY, 1);
        spiceBubbles.length = 0;
        spiceBubbles.push({
          lx: -0.04, ly: 0.10, r: 17, grow: 1, age: 1.0, maxAge: 24, phase: 0.4,
          color: fl.colorMain, dark: fl.colorDark, spec: fl.colorSpec, fleck: fl.fleckColor
        });
        comboCount = 15;
        comboTimer = 24;
        spiceComboBonus = 0.25;
        syncHudAndStatuses();
      }, 140);
    } else if (urlParams.get('demoAcidDissolve') === '1') {
      state.activeSauce = null;
      sauceH.fill(0);
      sauceMassTotal = 0;
      const acidTx = TOXINS.find(t => t.id === 'acid');
      state.activeToxin = { id: acidTx.id, name: acidTx.name, mult: acidTx.mult, critBonus: acidTx.critBonus, endsAt: Date.now() + 240000, totalDuration: 240000 };
      state.toxicity = 85;
      syncHudAndStatuses();
      setTimeout(() => {
        refreshLiveChipGrid();
        triggerAcidDissolve();
        // Deterministically freeze midway through dissolution (~50%) so sizzling neon-green acid holes show crisply!
        chipState.demoFreezeDissolve = 0.50;
        chipState.respawnAt = Date.now() + 30000;
        chipBufDirty = true;
        rebuildChipBuffer(10);
        syncVariantAndAcidPills();
      }, 140);
    } else if (urlParams.get('demoAcidTimer') === '1') {
      state.activeSauce = null;
      sauceH.fill(0);
      sauceMassTotal = 0;
      const acidTx = TOXINS.find(t => t.id === 'acid');
      state.activeToxin = { id: acidTx.id, name: acidTx.name, mult: acidTx.mult, critBonus: acidTx.critBonus, endsAt: Date.now() + 240000, totalDuration: 240000 };
      state.toxicity = 85;
      syncHudAndStatuses();
      setTimeout(() => {
        refreshLiveChipGrid();
        chipState.acidMaxCountdown = 10.0;
        chipState.acidCountdown = 3.8;
        seedSurfaceFluids(false);
        chipBufDirty = true;
        rebuildChipBuffer(10);
        syncVariantAndAcidPills();
      }, 140);
    } else if (urlParams.get('demoSnap') === '1') {
      setTimeout(() => {
        refreshLiveChipGrid();
        sauceH.fill(0);
        soakMap.fill(0);
        pendantDrops.length = 0;
        sauceFlecks.length = 0;
        const fl = getActiveFlavorObj();
        for (let step = 0; step < 95; step++) stepThinFilmSauce(0.04, 1 + step * 0.04, fl, chipCX, chipCY, 1, false);
        chipState.hp = Math.round(chipState.maxHp * 0.45);
        addProceduralCrack(liveCenterX, liveCenterY, 2, true);
        snapOffRealChunk(0.34, -0.18, false, chipCX, chipCY, 1);
        snapOffRealChunk(-0.34, 0.18, false, chipCX, chipCY, 1);
        syncIntegrityHud();
        comboCount = 12;
        comboTimer = 5;
        syncHudAndStatuses();
        spawnTapFX(chipCX + 52, chipCY + 34, 4500, false, false);
        floatTexts[floatTexts.length - 1].x = chipCX - 92;
        floatTexts[floatTexts.length - 1].y = chipCY - 52;
      }, 120);
    }
  } else if (urlParams.get('skipSplash') === '1') {
    splashEl.style.display = 'none';
  }

  const modeParam = urlParams.get('mode');
  if (modeParam && ['light', 'dark', 'auto'].includes(modeParam)) {
    state.colorScheme = modeParam;
    applyThemeAndHdr(false);
  }
  const locParam = urlParams.get('loc');
  if (locParam && LOCATIONS.some(l => l.id === locParam)) {
    if (!state.unlockedLocations.includes(locParam)) {
      state.unlockedLocations.push(locParam);
    }
    state.currentLocation = locParam;
    applyThemeAndHdr(true);
  }
  if (urlParams.get('demoEvent') === '1') {
    const evLoc = state.currentLocation;
    if (evLoc === 'canyon' && typeof Canyon3D !== 'undefined') {
      setTimeout(() => {
        Canyon3D.resize();
        Canyon3D.triggerWindEvent(EVENT_DURATION_SEC, true);
        if (urlParams.get('demoCanyonBoil') === '1') {
          Canyon3D.triggerKettleBoil(true, true);
          Canyon3D.toggleKettleLid();
        }
        if (urlParams.get('demoCanyonFire') === '1') {
          Canyon3D.placePropNearFire('lasso');
          Canyon3D.placePropNearFire('bottle');
          let t = performance.now() * 0.001;
          for (let f = 0; f < 34; f++) { t += 1 / 30; Canyon3D.stepAndRender(1 / 30, t); }
        }
        if (urlParams.get('demoCanyonRun') === '1') {
          Canyon3D.triggerBottleFall(1);
          Canyon3D.wakeCoyoteAndRun();
          // Advance ~0.65s of live physics for screenshot capture so lid opens, steam rises, coyote sprints & knocks lasso!
          let t = performance.now() * 0.001;
          for (let f = 0; f < 22; f++) { t += 1 / 30; Canyon3D.stepAndRender(1 / 30, t); }
        }
      }, 100);
    } else if (evLoc === 'winter' || evLoc === 'summer' || evLoc === 'factory') {
      setTimeout(() => {
        resizeSkyCanvas();
        triggerTimedSceneEvent(evLoc, EVENT_DURATION_SEC, true);
        if (evLoc === 'summer' && urlParams.get('demoRaccoonBelly') === '1') {
          const rightSide = urlParams.get('demoSide') === 'right';
          sceneEvent.raccoon.nx = rightSide ? 0.83 : 0.175;
          sceneEvent.raccoon.yOff = 14;
          sceneEvent.raccoon.facing = rightSide ? -1 : 1;
          sceneEvent.raccoon.bellyTimer = 8.0;
          sceneEvent.raccoon.bellyBlend = 1.0;
          triggerRaccoonBellyRoll(stageW * sceneEvent.raccoon.nx, stageH - 36);
        } else if (evLoc === 'summer' && urlParams.get('demoRaccoonStrike') === '1') {
          const rc = sceneEvent.raccoon;
          rc.progress = 1.0;
          rc.nx = 0.24;
          rc.yOff = 14;
          rc.facing = 1;
          rc.bellyTimer = 0;
          rc.bellyBlend = 0;
          rc.strikeAnim = 0.50;
          rc.strikeFreeze = true;
          rc.strikeDidHit = false;
          triggerRaccoonChipStrike(rc);
          rc.pawArcLife = 0.94;
        }
      }, 90);
    }
  }
  if (urlParams.get('fps') === '60' || urlParams.get('fps') === '120') {
    state.targetFps = Number(urlParams.get('fps'));
  }
  if (urlParams.get('perfHud') === '1') {
    state.perfHudEnabled = true;
    syncPerfHudVisibility();
  }
  if (urlParams.get('showSplash') === '1') {
    if (urlParams.get('demoCoins')) {
      state.coins = Number(urlParams.get('demoCoins')) || 1510000000;
      displayedCoins = state.coins;
    }
    splashEl.classList.remove('hidden');
    splashEl.style.display = 'flex';
    syncSplashAppearance();
  }
  const raccoonSkinParam = urlParams.get('raccoonSkin');
  if (raccoonSkinParam && RACCOON_SKINS.some(s => s.id === raccoonSkinParam)) {
    if (!state.unlockedRaccoonSkins.includes(raccoonSkinParam)) state.unlockedRaccoonSkins.push(raccoonSkinParam);
    state.equippedRaccoonSkin = raccoonSkinParam;
  }
  const initStoreTab = urlParams.get('storeTab');
  if (initStoreTab === 'diamonds' || initStoreTab === 'coins' || initStoreTab === 'locations' || initStoreTab === 'raccoon') {
    storeCategory = initStoreTab;
    document.querySelectorAll('#store-subtabs .sub-tab').forEach(b => b.classList.toggle('active', b.dataset.storeCat === initStoreTab));
  }
  if (urlParams.get('demoProp') === '1') {
    setTimeout(() => {
      updateBgMapCache();
      const loc = state.currentLocation || 'classic';
      if (loc === 'winter') {
        const g = getWinterThermosGeom();
        tryTapSceneProp(Math.min(g.capX, stageW - 14), g.seamY);
        sceneProps.thermos.openAnim = 1;
        for (let i = 0; i < 6; i++) {
          spawnThermosSteamPuff(g, true);
          const s = sceneProps.thermos.steams[sceneProps.thermos.steams.length - 1];
          if (s) { s.age = i * 0.22; s.y -= i * 16; }
        }
      } else if (loc === 'classic') {
        tryTapSceneProp(stageW * 0.83, stageH * 0.36);
        tryTapSceneProp(stageW * 0.87, stageH * 0.52);
        tryTapSceneProp(stageW * 0.82, stageH * 0.68);
        tryTapSceneProp(stageW * 0.16, stageH * 0.42);
      } else if (loc === 'summer') {
        const g = getSummerPitcherGeom();
        tryTapSceneProp(Math.min(g.midX, stageW - 18), g.meniscusY);
        tryTapSceneProp(Math.min(g.midX, stageW - 18), g.meniscusY);
        for (const b of sceneProps.summerPitcher.bees) {
          b.x = Math.min(g.midX, stageW - 22) - 42 - Math.random() * 68;
          b.y = g.rimY - 26 - Math.random() * 58;
        }
      } else if (loc === 'factory') {
        const g = getFactoryFlaskGeom();
        tryTapSceneProp(Math.min(g.jarL + 16, stageW - 14), (g.jarT + g.jarB) * 0.5);
        for (const b of sceneProps.factoryFlask.bubbles) {
          b.y -= Math.random() * Math.max(12, b.y - b.yTop - 6);
        }
      }
    }, 220);
  }
  if (urlParams.get('demoShatter') === '1') {
    setTimeout(() => {
      refreshLiveChipGrid();
      rebuildChipBuffer(1.0);
      triggerChipShatter(chipCX, chipCY);
      // Freeze shatter briefly & advance physical pieces so the mini-explosion, 360° crumbs & shockwave rings shine cleanly!
      chipState.respawnAt = Date.now() + 9000;
      chipState.respawnGen = (chipState.respawnGen || 0) + 1;
      for (const sh of shatterShards) { sh.x += sh.vx * 0.14; sh.y += sh.vy * 0.14 + 9; sh.rot += sh.vrot * 0.14; }
      for (const c of crumbs) { c.x += c.vx * 0.14; c.y += c.vy * 0.14 + 8; }
      for (const rp of ripples) { rp.life = 0.72; }
      for (const ef of explosionFlashes) { ef.life = 0.62; }
    }, 160);
  }
  if (urlParams.get('demoSpiceBurst') === '1') {
    setTimeout(() => {
      // Showcase Tier 4 Cheetos explosive spice shower, cheddar dust puffs & crisp CRIT text cleanly without overlapping labels
      spawnTapFX(chipCX + 8, chipCY - 4, getClickValue(true) * 5, true, false);
      const savedFloats = floatTexts.slice();
      spawnTapFX(chipCX - 34, chipCY - 16, 0, true, false);
      spawnTapFX(chipCX + 38, chipCY + 18, 0, false, false);
      floatTexts.length = 0;
      savedFloats.forEach(ft => { ft.x = chipCX - 66; ft.y = chipCY - 78; floatTexts.push(ft); });
      // Advance particles slightly so the spice halo & orange cheddar cloud clearly fan out around the chip
      for (const sp of spices) { sp.x += sp.vx * 0.24; sp.y += sp.vy * 0.24 + 10; }
      for (const dp of dustPuffs) { dp.x += dp.vx * 0.34; dp.y += dp.vy * 0.34; dp.r += dp.grow * 0.26; }
      for (const c of crumbs) { c.x += c.vx * 0.22; c.y += c.vy * 0.22 + 12; }
    }, 180);
  }

  const initTab = urlParams.get('tab');
  if (urlParams.get('openHdrTest') === '1') {
    hdrTestOpen = true;
  }
  if (initTab && ['game', 'shop', 'flavors', 'toxins', 'store', 'settings', 'achievements', 'admin'].includes(initTab)) {
    if (urlParams.get('unlockAdmin') === '1') adminUnlocked = true;
    switchTab(initTab);
  }
  if (urlParams.get('demoChangelog') === '1') {
    openSplashInfoModal('changelog');
  }
  if (urlParams.get('demoDailyModal') === '1') {
    openDailyRewardModal();
  }
  if (urlParams.get('openResetModal') === '1') {
    openResetModal();
  }

  setInterval(() => { if (!document.hidden) saveState(false); }, 3000);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      saveState(true);
      HdrFxLayer.stopLoop(true);
    } else {
      Sound.ensureCtx();
      if (perfState.rafPaused) {
        perfState.rafPaused = false;
        lastTick = performance.now();
        requestAnimationFrame(renderFrame);
      }
      HdrFxLayer.syncAmbientState();
      syncDailyRewardBanner();
      requestAnimationFrame(() => syncDeviceViewport(false));
    }
  });
  window.addEventListener('beforeunload', () => saveState(true));
  window.addEventListener('pagehide', () => saveState(true));
  window.addEventListener('orientationchange', () => setTimeout(() => syncDeviceViewport(false), 120));
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', () => requestAnimationFrame(() => syncDeviceViewport(false)));
  }
  syncDeviceViewport(false);
  setTimeout(() => syncDeviceViewport(false), 80);
  setTimeout(() => syncDeviceViewport(false), 320);

  // iOS Safari Standalone UX: unlock Web Audio on first touch, block pinch zoom & rubber-band bounce (outside .sheet-body!), request persistent save storage, & register Service Worker on HTTPS/localhost
  window.addEventListener('touchstart', () => Sound.ensureCtx(), { once: true, passive: true });
  document.addEventListener('gesturestart', (e) => e.preventDefault(), { passive: false });
  document.addEventListener('touchmove', (e) => {
    if (!e.target || !e.target.closest || !e.target.closest('.sheet-body')) {
      e.preventDefault();
    }
  }, { passive: false });
  if (navigator.storage && navigator.storage.persist) {
    navigator.storage.persist().catch(() => {});
  }
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js', { scope: './', updateViaCache: 'none' })
        .then((reg) => { try { reg.update(); } catch (_) {} })
        .catch(() => {});
    });
  }

  // ==================== THEMED LIQUID GLASS PWA INSTALL GUIDE BANNER ====================
  (() => {
    const banner = document.getElementById('pwa-install-banner');
    if (!banner) return;
    const btnClose = document.getElementById('pwa-banner-close');
    const btnLater = document.getElementById('pwa-banner-later');
    const btnCta = document.getElementById('pwa-install-cta');
    const iosSteps = document.getElementById('pwa-ios-steps');
    const subEl = document.getElementById('pwa-banner-sub');

    const DISMISS_KEY = 'hrustim_pwa_banner_dismiss_v1';
    const isStandalone = (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches)
      || window.navigator.standalone === true;
    const isHttpHosted = location.protocol === 'https:' || location.protocol === 'http:';
    const forceDemo = urlParams.get('demoPwaPrompt') === '1';

    let deferredPrompt = null;

    function hideBanner(saveDismiss = true) {
      banner.classList.remove('open');
      if (saveDismiss) {
        try { localStorage.setItem(DISMISS_KEY, String(Date.now())); } catch (_) {}
      }
    }

    function showBanner() {
      if (isStandalone && !forceDemo) return;
      banner.classList.add('open');
    }

    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      deferredPrompt = e;
      if (iosSteps) iosSteps.style.display = 'none';
      if (subEl) subEl.textContent = 'Нажми «Установить», чтобы играть на весь экран без интернета';
      if (btnCta) btnCta.textContent = '📲 Установить приложение';
      if (!isStandalone) showBanner();
    });

    window.addEventListener('appinstalled', () => {
      deferredPrompt = null;
      hideBanner(true);
      showToast('🎉 «ХРУСТИМ!» установлено на экран!', 'green');
    });

    if (btnClose) btnClose.addEventListener('click', () => hideBanner(true));
    if (btnLater) btnLater.addEventListener('click', () => hideBanner(true));
    if (btnCta) {
      btnCta.addEventListener('click', async () => {
        if (deferredPrompt) {
          try {
            deferredPrompt.prompt();
            await deferredPrompt.userChoice;
          } catch (_) {}
          deferredPrompt = null;
          hideBanner(true);
        } else {
          hideBanner(true);
        }
      });
    }

    // Automatically greet browser visitors on HTTPS/HTTP (unless already installed or dismissed within 24h)
    let recentlyDismissed = false;
    try {
      const ts = Number(localStorage.getItem(DISMISS_KEY) || 0);
      if (ts && (Date.now() - ts) < 24 * 60 * 60 * 1000) recentlyDismissed = true;
    } catch (_) {}

    if (forceDemo || (isHttpHosted && !isStandalone && !recentlyDismissed)) {
      setTimeout(showBanner, forceDemo ? 60 : 420);
    }
  })();

  requestAnimationFrame(renderFrame);
