/* ХРУСТИМ! Module 1: Game Data, State Persistence, Economy Helpers & Toasts */
'use strict';
const APP_VERSION = '0.7.5 beta';

  /* ================================================================
     1. GAME DATA & CONFIGURATION
     ================================================================ */
  const SAVE_KEY = 'hrustim_clicker_save_v1';
  const COIN_HTML = '<span class="coin-badge">$</span>';

  const CHIPS = [
    {
      id: 0, levelLabel: 'Уровень 1', name: 'Русская картошка',
      sub: 'Первый уровень', mult: 1, unlockCost: 0, maxHp: 12,
      assetKey: 'chip1', crumbColors: ['#fae08c', '#e8b948', '#fff4c4', '#cf8e26'],
      spiceColors: ['#fff8dc', '#f5dc96', '#e6c264'], dustColor: 'rgba(255, 232, 162, 0.22)'
    },
    {
      id: 1, levelLabel: 'Уровень 2', name: "Lay's",
      sub: 'Второй уровень', mult: 5, unlockCost: 240000, maxHp: 16,
      assetKey: 'chip2', crumbColors: ['#ffe074', '#eeb132', '#d2861c', '#fff4ba'],
      spiceColors: ['#e83812', '#ff7c1a', '#fff6c2', '#2ea836', '#c82408'], dustColor: 'rgba(255, 196, 86, 0.28)'
    },
    {
      id: 2, levelLabel: 'Уровень 3', name: 'Pringles',
      sub: 'Третий уровень', mult: 25, unlockCost: 95000000, maxHp: 18,
      assetKey: 'chip3', crumbColors: ['#ffe382', '#e8b64c', '#cf8e28', '#fff5cc'],
      spiceColors: ['#2ec83e', '#fff8ce', '#ff5418', '#ffd83a', '#e22a14', '#b4ff9c'], dustColor: 'rgba(255, 224, 118, 0.34)'
    },
    {
      id: 3, levelLabel: 'Уровень 4', name: 'Cheetos',
      sub: 'Четвертый уровень', mult: 120, unlockCost: 24000000000, maxHp: 20,
      assetKey: 'chip4', crumbColors: ['#ff8814', '#ff5b00', '#ffbe3d', '#d94400'],
      spiceColors: ['#ff6a00', '#ffa418', '#ff2e08', '#ffe862', '#d93800', '#fff6b4'], dustColor: 'rgba(255, 126, 20, 0.42)'
    }
  ];

  const SHOP_UPGRADES = {
    click: [
      { id: 'c1', icon: '🦷', name: 'Двойной укус', desc: '+1 к базовому клику', baseCost: 25, scale: 1.88, power: 1 },
      { id: 'c2', icon: '🔥', name: 'Хрустящая прожарка', desc: '+6 к базовому клику', baseCost: 2200, scale: 1.92, power: 6 },
      { id: 'c3', icon: '🥔', name: 'Золотой картофель', desc: '+30 к базовому клику', baseCost: 180000, scale: 1.98, power: 30 },
      { id: 'c4', icon: '🗜️', name: 'Мега-пресс', desc: '+150 к базовому клику', baseCost: 18000000, scale: 2.04, power: 150 },
      { id: 'c5', icon: '🧂', name: 'Мастер специй', desc: '+750 к базовому клику', baseCost: 1800000000, scale: 2.10, power: 750 },
      { id: 'crit', icon: '⚡', name: 'Критический хруст', desc: '+3% шанс крита x5', baseCost: 1200, scale: 1.85, maxLvl: 12, isCrit: true }
    ],
    auto: [
      { id: 'a1', icon: '🍟', name: 'Конвейер фритюра', desc: '+3 монеты/сек', baseCost: 350, scale: 1.85, dps: 3 },
      { id: 'a2', icon: '🔪', name: 'Фабрика нарезки', desc: '+18 монет/сек', baseCost: 18000, scale: 1.90, dps: 18 },
      { id: 'a3', icon: '🤖', name: 'Робот-фасовщик', desc: '+110 монет/сек', baseCost: 1500000, scale: 1.96, dps: 110 },
      { id: 'a4', icon: '🏭', name: 'Секретный завод', desc: '+720 монет/сек', baseCost: 140000000, scale: 2.02, dps: 720 },
      { id: 'a5', icon: '👑', name: 'Картофельная империя', desc: '+5,000 монет/сек', baseCost: 12000000000, scale: 2.08, dps: 5000 }
    ],
    diamond: [
      { id: 'd_mult', icon: '✨', name: 'Вечный множитель', desc: '+25% ко всему доходу навсегда', baseCost: 12, scale: 1.75, currency: 'diamonds' },
      { id: 'd_luck', icon: '💎', name: 'Алмазный хруст', desc: '+2% шанс выбить 💎 с крита/слома', baseCost: 18, scale: 1.80, maxLvl: 10, currency: 'diamonds' },
      { id: 'd_sauce', icon: '🧴', name: 'Супер-соусник', desc: '+25% к длительности всех соусов', baseCost: 14, scale: 1.75, maxLvl: 8, currency: 'diamonds' }
    ]
  };

  const FLAVORS = [
    {
      id: 'sourcream', icon: '🌿', name: 'Сметана и лук', shortTitle: 'СМЕТАНА-ЛУК (x2)',
      mult: 2, duration: 180, coinCost: 8500, diamondCost: 0,
      desc: 'Нежный густой сливочный соус с зеленью',
      colorMain: '#faf6e8', colorDark: '#cbc3ab', colorSpec: '#ffffff',
      fleckColor: '#2ea836', border: 'rgba(190, 238, 170, 0.78)', glow: 'rgba(154, 224, 130, 0.36)',
      tint: 'rgba(130, 170, 108, 0.28)',
      bar: 'linear-gradient(90deg, #6dc956, #d8f5c8)',
      viscosity: 0.74, viscosityIcon: '🧈', viscosityLabel: 'Густой крем',
      flowRate: 0.78, yieldStress: 0.042, spreadForce: 0.88, pourMassRate: 3.85,
      maxThickness: 1.55, opacity: 0.96, specPow: 24, specInt: 0.82,
      streamW: 1.18, streamWobble: 1.35, dripThreshold: 0.36, dripNeckMax: 20,
      dripGrowSpeed: 0.62, soakRate: 0.056, splashScale: 0.55
    },
    {
      id: 'cheese', icon: '🧀', name: 'Сырный соус', shortTitle: 'СЫРНЫЙ (x4)',
      mult: 4, duration: 240, coinCost: 450000, diamondCost: 0,
      desc: 'Тягучий горячий чеддер — мягко тянется и обволакивает',
      colorMain: '#ffb612', colorDark: '#c66200', colorSpec: '#fff6c2',
      fleckColor: '#d95200', border: 'rgba(255, 206, 68, 0.85)', glow: 'rgba(255, 180, 24, 0.44)',
      tint: 'rgba(186, 118, 12, 0.32)',
      bar: 'linear-gradient(90deg, #f28705, #ffe266)',
      viscosity: 0.84, viscosityIcon: '🧀', viscosityLabel: 'Тягучий густой',
      flowRate: 0.62, yieldStress: 0.058, spreadForce: 0.78, pourMassRate: 3.75,
      maxThickness: 1.68, opacity: 0.97, specPow: 26, specInt: 0.88,
      streamW: 1.30, streamWobble: 1.65, dripThreshold: 0.42, dripNeckMax: 27,
      dripGrowSpeed: 0.52, soakRate: 0.044, splashScale: 0.42
    },
    {
      id: 'bbq', icon: '🍖', name: 'Барбекю', shortTitle: 'БАРБЕКЮ (x6)',
      mult: 6, duration: 300, coinCost: 25000000, diamondCost: 0,
      desc: 'Дымная карамельная глазурь с чёрным перцем',
      colorMain: '#862a10', colorDark: '#3c0c03', colorSpec: '#e68c64',
      fleckColor: '#220702', border: 'rgba(232, 130, 82, 0.80)', glow: 'rgba(186, 72, 28, 0.45)',
      tint: 'rgba(128, 44, 16, 0.36)',
      bar: 'linear-gradient(90deg, #8a2c0f, #e87a38)',
      viscosity: 0.54, viscosityIcon: '🍯', viscosityLabel: 'Вязкая глазурь',
      flowRate: 1.18, yieldStress: 0.024, spreadForce: 1.05, pourMassRate: 3.95,
      maxThickness: 1.32, opacity: 0.84, specPow: 38, specInt: 1.18,
      streamW: 1.00, streamWobble: 1.0, dripThreshold: 0.30, dripNeckMax: 16,
      dripGrowSpeed: 0.82, soakRate: 0.054, splashScale: 0.78
    },
    {
      id: 'crab', icon: '🦀', name: 'Краб Делюкс', shortTitle: 'КРАБ (x8)',
      mult: 8, duration: 360, coinCost: 1200000000, diamondCost: 6,
      desc: 'Шёлковый сливочно-коралловый соус',
      colorMain: '#ff746a', colorDark: '#c0302c', colorSpec: '#ffded9',
      fleckColor: '#fff2d8', border: 'rgba(255, 140, 132, 0.84)', glow: 'rgba(255, 96, 86, 0.42)',
      tint: 'rgba(182, 62, 58, 0.32)',
      bar: 'linear-gradient(90deg, #e04646, #ffa296)',
      viscosity: 0.64, viscosityIcon: '🫧', viscosityLabel: 'Шёлковый крем',
      flowRate: 0.96, yieldStress: 0.034, spreadForce: 0.96, pourMassRate: 3.90,
      maxThickness: 1.44, opacity: 0.94, specPow: 28, specInt: 0.92,
      streamW: 1.12, streamWobble: 1.2, dripThreshold: 0.34, dripNeckMax: 18,
      dripGrowSpeed: 0.70, soakRate: 0.055, splashScale: 0.65
    },
    {
      id: 'chili', icon: '🌶️', name: 'Чили соус', shortTitle: 'ЧИЛИ СОУС (x10)',
      mult: 10, duration: 510, coinCost: 35000000000, diamondCost: 12,
      desc: 'Жидкий глянцевый чили с кунжутом — быстро стекает по бороздкам',
      colorMain: '#df1c0b', colorDark: '#740400', colorSpec: '#ffaa88',
      fleckColor: '#fff4c8', border: 'rgba(255, 96, 68, 0.86)', glow: 'rgba(255, 58, 28, 0.48)',
      tint: 'rgba(165, 24, 14, 0.34)',
      bar: 'linear-gradient(90deg, #ff240e, #ff9924)',
      viscosity: 0.28, viscosityIcon: '💧', viscosityLabel: 'Жидкий глянец',
      flowRate: 1.78, yieldStress: 0.006, spreadForce: 1.32, pourMassRate: 4.10,
      maxThickness: 1.12, opacity: 0.74, specPow: 48, specInt: 1.35,
      streamW: 0.78, streamWobble: 0.62, dripThreshold: 0.22, dripNeckMax: 11,
      dripGrowSpeed: 1.24, soakRate: 0.078, splashScale: 1.22
    },
    {
      id: 'wasabi', icon: '🐉', name: 'Мега-Васаби', shortTitle: 'ВАСАБИ (x15)',
      mult: 15, duration: 300, coinCost: 0, diamondCost: 12,
      desc: 'Плотная острая паста васаби — держится густыми волнами',
      colorMain: '#7ad422', colorDark: '#326f06', colorSpec: '#dcff9c',
      fleckColor: '#1d4604', border: 'rgba(160, 245, 76, 0.85)', glow: 'rgba(128, 232, 36, 0.48)',
      tint: 'rgba(78, 152, 20, 0.32)',
      bar: 'linear-gradient(90deg, #48b814, #c2ff54)',
      viscosity: 0.91, viscosityIcon: '🌿', viscosityLabel: 'Плотная паста',
      flowRate: 0.48, yieldStress: 0.078, spreadForce: 0.66, pourMassRate: 3.55,
      maxThickness: 1.76, opacity: 0.98, specPow: 18, specInt: 0.68,
      streamW: 1.36, streamWobble: 1.85, dripThreshold: 0.52, dripNeckMax: 23,
      dripGrowSpeed: 0.38, soakRate: 0.048, splashScale: 0.32
    }
  ];

  const TOXINS = [
    {
      id: 'msg', icon: '🧪', name: 'Глутамат (E621)',
      mult: 2, duration: 180, toxGain: 20, rewardDiamonds: 2, coinCost: 6500, critBonus: 0,
      desc: 'Усилитель вкуса: x2 доход и +2 💎'
    },
    {
      id: 'palm', icon: '🛢️', name: 'Пальмовое масло',
      mult: 3.5, duration: 240, toxGain: 30, rewardDiamonds: 5, coinCost: 550000, critBonus: 0,
      desc: 'Тяжёлый хруст: x3.5 доход и +5 💎'
    },
    {
      id: 'acid', icon: '🍋', name: 'Кислотная приправа',
      mult: 6, duration: 270, toxGain: 40, rewardDiamonds: 10, coinCost: 35000000, critBonus: 0.15,
      desc: 'Разъедает чипс быстрее: x6 доход, +15% крит и +10 💎'
    },
    {
      id: 'rad', icon: '☢️', name: 'Радиоактивный хруст',
      mult: 12, duration: 180, toxGain: 55, rewardDiamonds: 20, coinCost: 1800000000, critBonus: 0.1,
      desc: 'Запредельный буст: x12 доход и +20 💎!'
    }
  ];

  const LOCATIONS = [
    {
      id: 'classic', icon: '🪵', name: 'Классическая таверна',
      desc: 'Тёплое дерево ореха и фирменный янтарный Liquid Glass интерфейс.',
      currency: 'free', cost: 0, assetKey: 'bgClassic', nightAssetKey: 'bgClassic', themeColor: '#241006', nightThemeColor: '#0e0603',
      tags: ['Базовая', 'Тёплое стекло']
    },
    {
      id: 'winter', icon: '🎄', name: 'Новогодняя зима',
      desc: 'Заснеженный лес, гирлянда, шапка Санты, зимние носки, снегопад и ледяной иней на интерфейсе.',
      currency: 'coins', cost: 200000, assetKey: 'bgWinter', nightAssetKey: 'bgWinterNight', themeColor: '#203b54', nightThemeColor: '#091426',
      tags: ['🎅 Новый год', '⏱ ~15 мин игры']
    },
    {
      id: 'canyon', icon: '🏜️', name: 'Каньон Чили',
      desc: 'Новая проработанная веранда на краю каньона с койотом, камином, чайником и пустынным ветром.',
      currency: 'diamonds', cost: 140, assetKey: 'bgCanyon', nightAssetKey: 'bgCanyon', themeColor: '#3a1808', nightThemeColor: '#120806',
      tags: ['🤠 Дикий Запад', '⏱ ~1 ч игры', '🦊 Питомец койот']
    },
    {
      id: 'summer', icon: '☀️', name: 'Летняя терраса',
      desc: 'Солнечная деревянная беседка с цветами, лимонадом, золотыми лучами и тёплым летним стеклом.',
      currency: 'diamonds', cost: 260, assetKey: 'bgSummer', nightAssetKey: 'bgSummerNight', themeColor: '#4a3a22', nightThemeColor: '#0d1524',
      tags: ['🌿 Уют лета', '⏱ ~2 ч игры']
    },
    {
      id: 'factory', icon: '🏭', name: 'Секретный завод',
      desc: 'Промышленная лаборатория чипсов с реакторами и клёпаным стальным интерфейсом для профи.',
      currency: 'diamonds', cost: 460, assetKey: 'bgFactory', nightAssetKey: 'bgFactory', themeColor: '#10201e', nightThemeColor: '#060c0c',
      tags: ['🔩 Поздний этап', '⏱ ~4 ч игры'], isLateGame: true
    }
  ];

  const DIAMOND_PACKS = [
    {
      id: 'pack_starter', icon: '💎', name: 'Горсть алмазов',
      diamonds: 60, bonus: 0, priceLabel: '99 ₽',
      desc: 'Быстрый старт: вечный множитель и первые бусты.'
    },
    {
      id: 'pack_pouch', icon: '💠', name: 'Мешок алмазов',
      diamonds: 160, bonus: 20, priceLabel: '249 ₽', badge: 'Популярный',
      desc: 'Хватит на алмазные апгрейды и элитные соусы.'
    },
    {
      id: 'pack_chest', icon: '🧰', name: 'Сундук хруста',
      diamonds: 350, bonus: 60, priceLabel: '549 ₽', badge: 'Выгода +17%', featured: true,
      desc: 'Мгновенно открывает «Летнюю террасу» и бусты!'
    },
    {
      id: 'pack_vault', icon: '👑', name: 'Сейф магната',
      diamonds: 850, bonus: 200, priceLabel: '1,190 ₽', badge: 'ХИТ • +24%', featured: true,
      desc: 'Откроет «Секретный завод», «Лето» и топовые апгрейды!'
    },
    {
      id: 'pack_jackpot', icon: '🚀', name: 'Хрустящий джекпот',
      diamonds: 2200, bonus: 800, priceLabel: '2,490 ₽', badge: 'МАКС ВЫГОДА',
      desc: 'Максимальный запас алмазов для абсолютного рекорда.'
    }
  ];

  // Buy Coins (Currency) for Diamonds (Crystals) in Store — scales dynamically with active economy!
  const COIN_EXCHANGE_PACKS = [
    {
      id: 'coin_handful', icon: '🪙', name: 'Горсть монет',
      diamondCost: 10, minCoins: 25000, equivSeconds: 90,
      desc: 'Мгновенное пополнение счёта на апгрейды и соусы.'
    },
    {
      id: 'coin_bag', icon: '💰', name: 'Мешок хруста',
      diamondCost: 35, minCoins: 120000, equivSeconds: 380, badge: '+20% ВЫГОДА',
      desc: 'Отличный ускоритель к следующему уровню чипсов.'
    },
    {
      id: 'coin_chest', icon: '🏆', name: 'Сундук золота',
      diamondCost: 100, minCoins: 500000, equivSeconds: 1320, badge: 'ХИТ • +40%', featured: true,
      desc: 'Крупный запас монет для быстрого рывка в рейтинге!'
    },
    {
      id: 'coin_vault', icon: '👑', name: 'Сейф магната',
      diamondCost: 250, minCoins: 2000000, equivSeconds: 3900, badge: 'МАКС • +65%', featured: true,
      desc: 'Гора валюты для мгновенной прокачки всех улучшений!'
    }
  ];

  // Active Summer Raccoon Helper base payout per paw strike & collectible Raccoon Skins in Store
  const BASE_RACCOON_HIT_COINS = 50000;
  const RACCOON_SKINS = [
    {
      id: 'default',
      icon: '🦝',
      name: 'Обычный енот',
      desc: 'Милый помощник на летней террасе — запрыгивает на чипсу и приносит 50 000 монет за каждый удар лапкой.',
      diamondCost: 0,
      damageBonus: 0,
      sitKey: 'raccoonSit',
      bellyKey: 'raccoonBellyBody',
      tags: ['🐾 50 000 $ / удар', 'Базовый облик']
    },
    {
      id: 'dachnik',
      icon: '👒',
      name: 'Костюм дачника',
      desc: 'Соломенная шляпка, красная бандана и холщовая сумка с лопаткой. Усиливает каждый удар енота на +25%!',
      diamondCost: 500,
      damageBonus: 0.25,
      diamondPerHit: 0,
      sitKey: 'raccoonDachnikSit',
      bellyKey: 'raccoonDachnikBelly',
      badge: '+25% УРОН ЕНОТА',
      featured: true,
      tags: ['🐾 62 500 $ / удар', '⚡ +25% к урону енота']
    },
    {
      id: 'beekeeper',
      icon: '🐝',
      name: 'Костюм пасечника',
      desc: 'Соломенная шляпа с защитной сеткой, жилет с цветочком и медовой ложкой. Приносит +2 💎 за каждый удар енота!',
      diamondCost: 1000,
      damageBonus: 0,
      diamondPerHit: 2,
      sitKey: 'raccoonBeekeeperSit',
      bellyKey: 'raccoonBeekeeperBelly',
      badge: '+2 💎 / УДАР',
      featured: true,
      tags: ['💎 +2 алмаза / удар', '🐾 50 000 $ / удар']
    }
  ];

  /* ================================================================
     2. STATE & PERSISTENCE
     ================================================================ */
  function createDefaultState() {
    return {
      coins: 0,
      totalCoinsEarned: 0,
      diamonds: 3,
      totalClicks: 0,
      chipsBroken: 0,
      currentChip: 0,
      unlockedChips: [0],
      currentLocation: 'classic',
      unlockedLocations: ['classic'],
      unlockedRaccoonSkins: ['default'],
      equippedRaccoonSkin: 'default',
      factoryValveShutoffs: 0,
      unlockedAchievements: [],
      achStats: {
        saucesUsed: 0,
        spiceBubblesPopped: 0,
        overdrivesUsed: 0,
        maxCombo: 0,
        rareHandled: 0,
        propInteractions: 0,
        coyoteTaps: 0,
        canyonKettleTaps: 0,
        canyonFireDestroys: 0,
        totalDiamondsEarned: 3
      },
      dailyReward: {
        lastClaimDate: null,
        streak: 0,
        totalClaims: 0
      },
      colorScheme: 'auto', // 'auto' | 'light' | 'dark'
      graphicsMode: 'quality', // 'performance' | 'quality'
      hdrEnabled: true,    // Wide-gamut Display-P3 UI profile
      hdrEffectsEnabled: true, // True WebGPU EDR HDR special-effects overlay (with SDR fallback)
      targetFps: 120,      // Working 60 / 120 FPS refresh rate selector
      perfHudEnabled: false,
      hapticsEnabled: true, // Tactile haptic feedback on iOS Taptic Engine & Android vibrate
      upgrades: {},
      activeSauce: null,
      toxicity: 0,
      activeToxin: null,
      overdriveEndsAt: 0,
      debuffType: null,
      debuffEndsAt: 0,
      debuffTotalDuration: 0,
      adminPassword: '1234',
      adminMult: 1,
      soundEnabled: true,
      lastSavedAt: Date.now()
    };
  }

  let state = createDefaultState();
  let effectiveColorMode = 'light';
  let adminUnlocked = false;
  let activeTab = 'game';
  let shopCategory = 'click';
  let storeCategory = 'locations';
  let displayedCoins = 0;
  let lastTick = performance.now();
  let lastHudSync = 0;

  // Tap combo + Spice Bubble bonus multiplier state
  let comboCount = 0;
  let comboTimer = 0;
  let spiceComboBonus = 0;

  function loadState() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        state = Object.assign(createDefaultState(), parsed);
        if (!Array.isArray(state.unlockedChips) || !state.unlockedChips.includes(0)) {
          state.unlockedChips = [0];
        }
        if (!Array.isArray(state.unlockedLocations) || !state.unlockedLocations.includes('classic')) {
          state.unlockedLocations = ['classic'];
        }
        if (!LOCATIONS.some(l => l.id === state.currentLocation) || !state.unlockedLocations.includes(state.currentLocation)) {
          state.currentLocation = 'classic';
        }
        if (!Array.isArray(state.unlockedRaccoonSkins) || !state.unlockedRaccoonSkins.includes('default')) {
          state.unlockedRaccoonSkins = ['default'];
        }
        if (!RACCOON_SKINS.some(s => s.id === state.equippedRaccoonSkin) || !state.unlockedRaccoonSkins.includes(state.equippedRaccoonSkin)) {
          state.equippedRaccoonSkin = 'default';
        }
        state.factoryValveShutoffs = (Number.isFinite(Number(state.factoryValveShutoffs)) && Number(state.factoryValveShutoffs) >= 0)
          ? Math.floor(Number(state.factoryValveShutoffs))
          : 0;
        if (!Array.isArray(state.unlockedAchievements)) state.unlockedAchievements = [];
        state.achStats = Object.assign({
          saucesUsed: 0, spiceBubblesPopped: 0, overdrivesUsed: 0,
          maxCombo: 0, rareHandled: 0, propInteractions: 0,
          coyoteTaps: 0, canyonKettleTaps: 0, canyonFireDestroys: 0, totalDiamondsEarned: 3
        }, (state.achStats && typeof state.achStats === 'object') ? state.achStats : {});
        state.achStats.totalDiamondsEarned = Math.max(state.achStats.totalDiamondsEarned || 0, state.diamonds || 0);
        state.dailyReward = Object.assign({
          lastClaimDate: null, streak: 0, totalClaims: 0
        }, (state.dailyReward && typeof state.dailyReward === 'object') ? state.dailyReward : {});
        state.graphicsMode = state.graphicsMode === 'performance' ? 'performance' : 'quality';
        state.hdrEnabled = true; // Wide-gamut Display-P3 profile
        state.hdrEffectsEnabled = state.hdrEffectsEnabled === undefined ? true : !!state.hdrEffectsEnabled;
        state.targetFps = (Number(state.targetFps) === 60) ? 60 : 120;
        state.perfHudEnabled = !!state.perfHudEnabled;
        state.hapticsEnabled = state.hapticsEnabled === undefined ? true : !!state.hapticsEnabled;
        if (!['auto', 'light', 'dark'].includes(state.colorScheme)) state.colorScheme = 'auto';
        if (!state.upgrades || typeof state.upgrades !== 'object') state.upgrades = {};
        if (!Number.isFinite(state.coins) || state.coins < 0) state.coins = 0;
        if (!Number.isFinite(state.diamonds) || state.diamonds < 0) state.diamonds = 0;
        if (!Number.isFinite(state.toxicity)) state.toxicity = 0;
        state.toxicity = Math.max(0, Math.min(100, state.toxicity));

        const now = Date.now();
        const awaySec = Math.min(4 * 3600, Math.max(0, (now - (state.lastSavedAt || now)) / 1000));
        if (awaySec > 45) {
          const dps = getPassiveDps(true);
          if (dps > 0) {
            const earned = Math.floor(dps * awaySec);
            if (earned > 0) {
              state.coins += earned;
              state.totalCoinsEarned += earned;
              setTimeout(() => {
                showToast(`Оффлайн-доход: +${formatCompact(earned)} $!`, 'green');
              }, 800);
            }
          }
        }
      }
    } catch (e) {
      console.warn('Save load failed:', e);
    }
    displayedCoins = state.coins;
  }

  let saveDebounceTimer = 0;
  let lastSavedStateSig = '';
  function getStateSaveSignature() {
    const dr = state.dailyReward || {};
    return `${Math.floor(state.coins)}|${state.diamonds}|${state.totalClicks}|${state.chipsBroken}|${state.currentChip}|${state.unlockedChips.join(',')}|${state.currentLocation}|${state.unlockedLocations.join(',')}|${(state.unlockedRaccoonSkins || []).join(',')}|${state.equippedRaccoonSkin || 'default'}|${state.factoryValveShutoffs || 0}|${(state.unlockedAchievements || []).length}|${dr.lastClaimDate || ''}|${dr.streak || 0}|${state.colorScheme}|${state.hdrEffectsEnabled}|${state.targetFps}|${state.perfHudEnabled}|${state.hapticsEnabled}|${state.soundEnabled}|${Math.round(state.toxicity)}|${state.activeSauce ? state.activeSauce.id : ''}|${state.activeToxin ? state.activeToxin.id : ''}|${state.overdriveEndsAt}|${state.debuffEndsAt}|${Object.keys(state.upgrades || {}).length}|${Object.values(state.upgrades || {}).join(',')}`;
  }
  function saveState(force = true) {
    if (saveDebounceTimer) { clearTimeout(saveDebounceTimer); saveDebounceTimer = 0; }
    try {
      const sig = getStateSaveSignature();
      if (!force && sig === lastSavedStateSig) return;
      lastSavedStateSig = sig;
      state.lastSavedAt = Date.now();
      localStorage.setItem(SAVE_KEY, JSON.stringify(state));
    } catch (_) {}
  }
  function scheduleSave() {
    if (saveDebounceTimer) return;
    saveDebounceTimer = setTimeout(() => {
      saveDebounceTimer = 0;
      saveState(false);
    }, 1200);
  }

  function getActiveRaccoonSkin() {
    return RACCOON_SKINS.find(s => s.id === state.equippedRaccoonSkin) || RACCOON_SKINS[0];
  }
  function getRaccoonDamageMultiplier() {
    const skin = getActiveRaccoonSkin();
    return 1 + (skin && skin.damageBonus ? skin.damageBonus : 0);
  }
  function getRaccoonHitReward() {
    return Math.round(BASE_RACCOON_HIT_COINS * getRaccoonDamageMultiplier());
  }
  function getRaccoonDiamondPerHit() {
    const skin = getActiveRaccoonSkin();
    return (skin && skin.diamondPerHit) ? skin.diamondPerHit : 0;
  }


  function getActiveFlavorObj() {
    if (!state.activeSauce) return null;
    if (Date.now() >= state.activeSauce.endsAt) {
      state.activeSauce = null;
      return null;
    }
    return FLAVORS.find(f => f.id === state.activeSauce.id) || null;
  }

  function isOverdriveActive() { return state.overdriveEndsAt > Date.now(); }
  function isDebuffActive() { return state.debuffType && state.debuffEndsAt > Date.now(); }

  function getActiveToxinObj() {
    if (!state.activeToxin) return null;
    if (Date.now() >= state.activeToxin.endsAt) {
      state.activeToxin = null;
      return null;
    }
    return state.activeToxin;
  }

  function getToxinIncomeMult() {
    if (isOverdriveActive()) return 25;
    if (isDebuffActive()) return state.debuffType === 'cooldown' ? 0.5 : 0.6;
    const tx = getActiveToxinObj();
    return tx ? tx.mult : 1;
  }

  function getComboMult() {
    let base = 1.0;
    if (comboCount >= 50) base = 1.5;
    else if (comboCount >= 25) base = 1.25;
    else if (comboCount >= 10) base = 1.1;
    return Number((base + spiceComboBonus).toFixed(2));
  }

  // Acid corrosion mode activates during Кислотная приправа, Радиоактивный хруст, Овердрайв, or high 80%+ toxicity!
  function isAcidModeActive() {
    if (isOverdriveActive()) return true;
    if (state.toxicity >= 80) return true;
    const tx = getActiveToxinObj();
    return !!(tx && (tx.id === 'acid' || tx.id === 'rad'));
  }

  function getAcidTimerDuration() {
    if (isOverdriveActive() || state.toxicity >= 90) return 8.0;
    return 10.0;
  }

  function getBaseClickPower() {
    let base = 1;
    for (const u of SHOP_UPGRADES.click) {
      if (u.power) base += getLvl(u.id) * u.power;
    }
    return base;
  }

  function getPermMult() { return 1 + getLvl('d_mult') * 0.25; }

  function getClickValue(includeCombo = false) {
    const base = getBaseClickPower();
    const chipMult = (CHIPS[state.currentChip] || CHIPS[0]).mult;
    const sauce = getActiveFlavorObj();
    const sauceMult = sauce ? sauce.mult : 1;
    const toxMult = getToxinIncomeMult();
    const perm = getPermMult();
    const adm = state.adminMult || 1;
    const comb = includeCombo ? getComboMult() : 1;
    return Math.max(1, Math.round(base * chipMult * sauceMult * toxMult * perm * adm * comb));
  }

  function getCritChance() {
    const base = 0.04 + getLvl('crit') * 0.03;
    const tx = getActiveToxinObj();
    return Math.min(0.65, base + (tx ? (tx.critBonus || 0) : 0));
  }

  function getPassiveDps(ignoreTempBuffs = false) {
    let base = 0;
    for (const u of SHOP_UPGRADES.auto) base += getLvl(u.id) * u.dps;
    if (base <= 0) return 0;
    let mult = getPermMult() * (state.adminMult || 1);
    if (!ignoreTempBuffs) {
      const sauce = getActiveFlavorObj();
      if (sauce) mult *= Math.max(1, sauce.mult * 0.5);
      if (isOverdriveActive()) mult *= 10;
      else if (isDebuffActive()) mult *= 0.5;
      else if (state.toxicity >= 80) mult *= 0.7;
    }
    return Math.round(base * mult);
  }

  function getCharcoalCost() { return Math.max(600, Math.round(getClickValue() * 8)); }
  function getAntidoteCoinCost() { return Math.max(15000, Math.round(getClickValue() * 45)); }

  function formatNumber(n) {
    const abs = Math.abs(n);
    if (abs >= 1e12) return (n / 1e12).toFixed(2).replace(/\.00$/, '') + 'T';
    if (abs >= 1e9) return (n / 1e9).toFixed(2).replace(/\.00$/, '') + 'B';
    return Math.floor(n).toLocaleString('en-US');
  }

  function formatCompact(n) {
    const abs = Math.abs(n);
    if (abs >= 1e12) return (n / 1e12).toFixed(2).replace(/\.?0+$/, '') + 'T';
    if (abs >= 1e9) return (n / 1e9).toFixed(2).replace(/\.?0+$/, '') + 'B';
    if (abs >= 1e6) return (n / 1e6).toFixed(2).replace(/\.?0+$/, '') + 'M';
    if (abs >= 1e4) return (n / 1e3).toFixed(1).replace(/\.0$/, '') + 'K';
    return Math.floor(n).toLocaleString('en-US');
  }

  function formatTime(ms) {
    const totalSec = Math.max(0, Math.ceil(ms / 1000));
    const m = Math.floor(totalSec / 60);
    const s = totalSec % 60;
    return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
  }

  /* ================================================================
     5. TOAST SYSTEM
     ================================================================ */
  const toastWrap = document.getElementById('toast-wrap');
  function showToast(msg, variant = '') {
    if (!toastWrap) return;
    while (toastWrap.childElementCount >= 4 && toastWrap.firstElementChild) {
      toastWrap.firstElementChild.remove();
    }
    const el = document.createElement('div');
    el.className = 'toast' + (variant ? ' ' + variant : '');
    el.textContent = msg;
    toastWrap.appendChild(el);
    setTimeout(() => el.remove(), 2550);
  }

