import { Game } from './game.js';
import { Shop, renderWeapons, renderSkins, renderArmors, renderUpgrades, renderAlchemy } from './shop.js';
import { DailySystem, renderDailyUI } from './daily.js';
import { CharacterPreview } from './character-preview.js';
import { WeaponPreview } from './weapon-preview.js';
import { audio } from './audio.js';
import { MAX_HEARTS, BOOSTER_TYPES, GAME_MODES, ARENAS, FINAL_DRAGON_WAVE, getWeaponDisplayName, getIngredientById, PVP_REWARD_COINS, PVP_MAX_HEARTS, CAMPAIGN_VICTORY_REWARD, PVP_RULES_OPTIONS } from './config.js';
import { OptionsStore, UpgradeStore, RecordsStore, RunSaveStore, isPrologueDone, markPrologueDone, getCombatMode, setCombatMode, CROSSHAIR_STYLES } from './meta.js';
import { playPrologueCinematic, stopPrologueCinematic } from './prologue-cinematic.js';

const shop = new Shop();
const optionsStore = new OptionsStore();
const upgradeStore = new UpgradeStore();
const recordsStore = new RecordsStore();
const runSaveStore = new RunSaveStore();

let game = null;
let shopTab = 'weapons';
let selectedMode = 'survival';
let selectedArena = ARENAS[0].id;
let headshotCount = 0;
let pendingCombatMode = 'ranged';
let pvpNetwork = null;
let pvpCombatMode = 'ranged';
let pvpArena = ARENAS[0].id;
let pvpRules = 'normalized';
let pvpInLobby = false;

const $ = (id) => document.getElementById(id);

const ui = {
  hud: $('hud'),
  mainMenu: $('main-menu'),
  shopMenu: $('shop-menu'),
  dailyMenu: $('daily-menu'),
  waveClear: $('wave-clear'),
  gameOver: $('game-over'),
  pauseMenu: $('pause-menu'),
  optionsMenu: $('options-menu'),
  tutorialMenu: $('tutorial-menu'),
  titleIntro: $('title-intro'),
  scrollMenu: $('scroll-menu'),
  pvpLobby: $('pvp-lobby'),
  pvpResult: $('pvp-result'),
  campaignVictory: $('campaign-victory'),
  pvpStatus: $('pvp-status'),
  pvpPlayersList: $('pvp-players-list'),
  pvpArenaButtons: $('pvp-arena-buttons'),
  prologueHint: null,
  recordsPanel: $('records-panel'),
  modeButtons: $('mode-buttons'),
  arenaButtons: $('arena-buttons'),
  btnResumeRun: $('btn-resume-run'),
  hitMarker: $('hit-marker'),
  reloadIndicator: $('reload-indicator'),
  waveModifier: $('wave-modifier'),
  stormTimer: $('storm-timer'),
  shopWeaponPreview: $('shop-weapon-preview'),
  tabUpgrades: $('tab-upgrades'),
  tabAlchemy: $('tab-alchemy'),
  recordsBeat: $('records-beat'),
  finalRecords: $('final-records'),
  hearts: $('hearts'),
  waveNum: $('wave-num'),
  enemiesLeft: $('enemies-left'),
  coins: $('coins'),
  weaponName: $('weapon-name'),
  skinName: $('skin-name'),
  armorName: $('armor-name'),
  ammoFill: $('ammo-fill'),
  powerPanel: $('power-panel'),
  powerName: $('power-name'),
  powerDesc: $('power-desc'),
  powerFill: $('power-fill'),
  crosshair: $('crosshair'),
  boostersActive: $('boosters-active'),
  bossBar: $('boss-bar'),
  bossName: $('boss-name'),
  bossHpFill: $('boss-hp-fill'),
  damageFlash: $('damage-flash'),
  powerScreenFx: $('power-screen-fx'),
  shopCoins: $('shop-coins'),
  shopItems: $('shop-items'),
  tabWeapons: $('tab-weapons'),
  tabSkins: $('tab-skins'),
  tabArmors: $('tab-armors'),
  giftStatus: $('gift-status'),
  claimBtn: $('btn-claim-gift'),
  challengesEl: $('daily-challenges'),
  waveReward: $('wave-reward'),
  finalWave: $('final-wave'),
  finalScore: $('final-score'),
  shopSheet: $('shop-sheet'),
  shopBackdrop: $('shop-backdrop'),
  shopDragHandle: $('shop-drag-handle'),
  shopCharacterPreview: $('shop-character-preview'),
};

let characterPreview = null;
let weaponPreview = null;
let lastHearts = MAX_HEARTS;

audio.setMusicVolume(optionsStore.get('musicVolume'));
audio.setSfxVolume(optionsStore.get('sfxVolume'));

function renderRecordsPanel(el = ui.recordsPanel) {
  if (!el) return;
  const r = recordsStore.data;
  const m = r.modes ?? {};
  el.innerHTML = `
    <div>🏆 Meilleure vague : <strong>${r.bestWave}</strong></div>
    <div>💀 Max kills : <strong>${r.bestKills}</strong></div>
    <div>🪙 Max pièces (run) : <strong>${r.bestCoins}</strong></div>
    <div>⭐ Meilleur score : <strong>${r.bestScore}</strong></div>
    <div class="records-modes">
      <div>🛡 Survie : vague <strong>${m.survival?.bestWave ?? 0}</strong> · score <strong>${m.survival?.bestScore ?? 0}</strong></div>
      <div>👹 Boss Rush : <strong>${m.boss_rush?.bossKills ?? 0}</strong> boss · vague <strong>${m.boss_rush?.bestWave ?? 0}</strong></div>
      <div>⏱ Tempête : score <strong>${m.storm?.bestScore ?? 0}</strong></div>
      <div>⚔ PVP : <strong>${m.pvp?.wins ?? 0}</strong> victoire(s)</div>
    </div>
  `;
}

function updateWalletHint() {
  const el = $('wallet-hint');
  if (!el) return;
  const coins = shop.walletCoins;
  if (coins > 0 && isPrologueDone()) {
    el.textContent = `🪙 ${coins} pièces du portefeuille seront emportées dans la run`;
    el.classList.remove('hidden');
  } else {
    el.classList.add('hidden');
  }
}

function updateMainCombatSelector() {
  const box = $('main-combat-select');
  if (!box) return;
  if (isPrologueDone()) {
    box.classList.remove('hidden');
    pendingCombatMode = getCombatMode();
    $('btn-main-ranged')?.classList.toggle('selected', pendingCombatMode === 'ranged');
    $('btn-main-melee')?.classList.toggle('selected', pendingCombatMode === 'melee');
  } else {
    box.classList.add('hidden');
  }
}

function selectMainCombatMode(mode) {
  pendingCombatMode = mode === 'melee' ? 'melee' : 'ranged';
  setCombatMode(pendingCombatMode);
  $('btn-main-ranged')?.classList.toggle('selected', pendingCombatMode === 'ranged');
  $('btn-main-melee')?.classList.toggle('selected', pendingCombatMode === 'melee');
  applyCombatModeUI(pendingCombatMode);
}

function buildModeArenaButtons() {
  ui.modeButtons.innerHTML = '';
  for (const m of GAME_MODES) {
    const btn = document.createElement('button');
    btn.className = 'mode-btn' + (selectedMode === m.id ? ' active' : '');
    btn.innerHTML = `${m.name}<small>${m.desc}</small>`;
    btn.onclick = () => {
      selectedMode = m.id;
      buildModeArenaButtons();
    };
    ui.modeButtons.appendChild(btn);
  }
  ui.arenaButtons.innerHTML = '';
  for (const a of ARENAS) {
    const btn = document.createElement('button');
    btn.className = 'mode-btn' + (selectedArena === a.id ? ' active' : '');
    btn.innerHTML = `${a.name}<small>${a.desc ?? ''}</small>`;
    btn.onclick = () => {
      selectedArena = a.id;
      buildModeArenaButtons();
    };
    ui.arenaButtons.appendChild(btn);
  }
}

function updateResumeButton() {
  if (runSaveStore.hasRun()) ui.btnResumeRun.classList.remove('hidden');
  else ui.btnResumeRun.classList.add('hidden');
}

function showHitMarker(headshot) {
  ui.hitMarker.classList.remove('hidden', 'headshot');
  if (headshot) ui.hitMarker.classList.add('headshot');
  setTimeout(() => ui.hitMarker.classList.add('hidden'), 250);
}

const daily = new DailySystem((reward) => {
  shop.applyDailyReward(reward);
  updateMenuCoinDisplay();
  showBoosterToast(`Récompense : ${reward.label}`);
});

function updateMenuCoinDisplay() {
  const total = shop.walletCoins;
  if (!game || game.state === 'menu' || game.state === 'gameover') {
    ui.shopCoins.textContent = total;
  }
}

function getShopCoins() {
  if (game && (game.state === 'playing' || game.state === 'wave_clear' || game.state === 'paused')) {
    return game.coins;
  }
  return shop.walletCoins;
}

function depositRunCoinsToWallet() {
  if (game && game.coins > 0) {
    shop.depositWalletCoins(game.coins);
    game.coins = 0;
  }
  updateMenuCoinDisplay();
}

function renderHearts(hearts, maxHearts = MAX_HEARTS) {
  ui.hearts.innerHTML = '';
  for (let i = 0; i < maxHearts; i++) {
    const span = document.createElement('span');
    const isBonus = i >= MAX_HEARTS;
    span.className = 'heart' + (i < hearts ? '' : ' empty') + (isBonus ? ' bonus' : '');
    span.textContent = isBonus ? '🛡️' : '❤️';
    ui.hearts.appendChild(span);
  }
}

function showOverlay(overlay) {
  [ui.mainMenu, ui.shopMenu, ui.dailyMenu, ui.waveClear, ui.gameOver, ui.pauseMenu, ui.optionsMenu, ui.tutorialMenu, ui.titleIntro, ui.scrollMenu, ui.pvpLobby, ui.pvpResult, ui.campaignVictory].forEach((el) => {
    el?.classList.add('hidden');
  });
  ui.hud.classList.add('hidden');
  document.body.classList.toggle('menu-open', !!overlay);
  document.body.classList.remove('playing-game');
  if (overlay) overlay.classList.remove('hidden');
  if (overlay === ui.mainMenu) {
    updateWalletHint();
    updateMainCombatSelector();
  }
}

function openPause() {
  if (!game || game.state !== 'playing') return;
  if (ui.scrollMenu && !ui.scrollMenu.classList.contains('hidden')) return;
  if (!game.pause()) return;
  ui.pauseMenu.classList.remove('hidden');
  audio.setMusicVolume(optionsStore.get('musicVolume') * 0.25);
}

function resumeGame() {
  if (!game || game.state !== 'paused') return;
  if (!game.resume()) return;
  ui.pauseMenu.classList.add('hidden');
  audio.setMusicVolume(optionsStore.get('musicVolume'));
  game.requestPointerLock();
}

function applyCrosshairOptions(skin) {
  const style = optionsStore.get('crosshairStyle') ?? 'plus';
  const size = optionsStore.get('crosshairSize') ?? 24;
  const opacity = optionsStore.get('crosshairOpacity') ?? 0.85;
  const customColor = optionsStore.get('crosshairColor');
  const color = customColor || skin?.crosshair || '#ffffff';
  const hud = skin?.hud ?? '#00e5ff';

  for (const el of [ui.crosshair, $('crosshair-preview')]) {
    if (!el) continue;
    el.classList.remove('style-plus', 'style-cross', 'style-dot', 'style-circle');
    el.classList.add(`style-${style}`);
    el.style.setProperty('--ch-size', `${size}px`);
    el.style.fontSize = `${size}px`;
    el.style.opacity = opacity;
    el.style.color = color;
    el.style.textShadow = `0 0 6px ${hud}, 0 0 2px #000`;
  }
}

function getGameplayOptions() {
  return {
    mouseSensitivity: optionsStore.get('mouseSensitivity'),
    invertY: optionsStore.get('invertY'),
  };
}

function applyScreenScale(scale = optionsStore.get('screenScale') ?? 0.75) {
  const s = Math.max(0.5, Math.min(1, scale));
  document.documentElement.style.setProperty('--user-screen-scale', String(s));
  game?._onResize?.();
}

function applySkinUI(skin) {
  if (!skin) return;
  ui.skinName.textContent = skin.name;
  applyCrosshairOptions(skin);
  document.documentElement.style.setProperty('--frag-cyan', skin.hud);
  updateSkinPowerUI(skin.power ?? null, 0, false);
}

function updateSkinPowerUI(power, cd = 0, buffActive = false) {
  if (!ui.powerPanel || !power) return;
  ui.powerName.textContent = `${power.icon} ${power.name}`;
  if (buffActive && power.id === 'war_cry') {
    ui.powerDesc.textContent = '⚔ +60 % dégâts actifs !';
  } else if (buffActive && power.id === 'shadow_step') {
    ui.powerDesc.textContent = '👤 Pas de l’ombre actif';
  } else {
    ui.powerDesc.textContent = power.desc ?? '';
  }
  const maxCd = power.cooldown ?? 20;
  const pct = cd > 0 ? Math.max(0, (1 - cd / maxCd) * 100) : 100;
  ui.powerFill.style.width = `${pct}%`;
  ui.powerPanel.classList.toggle('ready', cd <= 0);
  ui.powerPanel.classList.toggle('active-buff', buffActive);
}

function playPowerScreenFx(powerId) {
  const el = ui.powerScreenFx;
  if (!el) return;
  const map = {
    war_cry: 'fx-war-cry',
    frost_howl: 'fx-frost',
    draugr_touch: 'fx-frost',
    inferno_nova: 'fx-nova',
    runic_nova: 'fx-nova',
    shadow_step: 'fx-shadow',
    jarl_blessing: 'fx-heal',
  };
  const cls = map[powerId];
  if (!cls) return;
  el.classList.remove('hidden', 'fx-war-cry', 'fx-frost', 'fx-nova', 'fx-shadow', 'fx-heal');
  void el.offsetWidth;
  el.classList.add(cls);
  clearTimeout(playPowerScreenFx._timer);
  playPowerScreenFx._timer = setTimeout(() => {
    el.classList.remove(cls);
    el.classList.add('hidden');
  }, 900);
}

function applyArmorUI(armor) {
  if (!armor || !ui.armorName) return;
  ui.armorName.textContent = armor.name;
}

function syncEquippedSkinToGame() {
  const skin = shop.getSkin();
  applySkinUI(skin);
  if (game && ['playing', 'paused', 'wave_clear', 'prologue'].includes(game.state)) {
    game._applySkin(skin);
  }
}

function disposeCharacterPreview() {
  if (characterPreview) {
    characterPreview.dispose();
    characterPreview = null;
  }
}

function ensureCharacterPreview(forceRebuild = false) {
  if (!ui.shopCharacterPreview) return;
  const box = ui.shopCharacterPreview;
  const canvas = box.querySelector('canvas');
  const canvasBroken = canvas && (canvas.width < 2 || canvas.height < 2);

  if (forceRebuild || !characterPreview || !canvas || canvasBroken) {
    disposeCharacterPreview();
    box.innerHTML = '';
    characterPreview = new CharacterPreview(box);
  }

  const boot = () => {
    if (!characterPreview) return;
    characterPreview.resize();
    characterPreview.setSkin(shop.getSkin());
    if (shopTab === 'armors') characterPreview.setArmor(shop.getArmor());
    characterPreview.start();
  };

  requestAnimationFrame(() => requestAnimationFrame(boot));
}

function refreshCharacterPreview(forceRebuild = false) {
  if (ui.shopMenu.classList.contains('hidden')) {
    characterPreview?.stop();
    return;
  }
  ensureCharacterPreview(forceRebuild || shopTab === 'skins');
}

function setShopTab(tab) {
  shopTab = tab;
  ui.tabWeapons.classList.toggle('active', tab === 'weapons');
  ui.tabSkins.classList.toggle('active', tab === 'skins');
  ui.tabArmors.classList.toggle('active', tab === 'armors');
  ui.tabUpgrades?.classList.toggle('active', tab === 'upgrades');
  ui.tabAlchemy?.classList.toggle('active', tab === 'alchemy');
  ui.shopWeaponPreview?.classList.toggle('hidden', tab !== 'weapons');
  ui.shopCharacterPreview?.classList.toggle('hidden', tab === 'alchemy');
  refreshShop();
  refreshCharacterPreview(tab === 'skins');
}

function refreshShop() {
  const coins = getShopCoins();
  ui.shopCoins.textContent = coins;

  if (shopTab === 'weapons') {
    renderWeapons(shop, coins, ui.shopItems, handleWeaponBuy, (w) => weaponPreview?.setWeapon(w), getActiveCombatMode());
    if (!weaponPreview && ui.shopWeaponPreview) {
      weaponPreview = new WeaponPreview(ui.shopWeaponPreview);
    }
    weaponPreview?.setWeapon(shop.getWeapon());
    weaponPreview?.start();
    weaponPreview?.resize();
    ensureCharacterPreview();
  } else if (shopTab === 'skins') {
    renderSkins(shop, coins, ui.shopItems, handleSkinBuy, (skin) => {
      ensureCharacterPreview();
      characterPreview?.setSkin(skin);
      characterPreview?.start();
    });
    weaponPreview?.stop();
    ensureCharacterPreview(true);
  } else if (shopTab === 'upgrades') {
    renderUpgrades(upgradeStore, coins, ui.shopItems, handleUpgradeBuy);
    weaponPreview?.stop();
    ensureCharacterPreview();
  } else if (shopTab === 'alchemy') {
    renderAlchemy(game?.ingredientBag ?? {}, ui.shopItems, handleCraftPotion, isInRunShop());
    weaponPreview?.stop();
    characterPreview?.stop();
  } else {
    renderArmors(shop, coins, ui.shopItems, handleArmorBuy);
    weaponPreview?.stop();
    ensureCharacterPreview();
    characterPreview?.setSkin(shop.getSkin());
    characterPreview?.setArmor(shop.getArmor());
    characterPreview?.start();
  }
}

function isInRunShop() {
  return game && ['playing', 'wave_clear', 'paused'].includes(game.state);
}

function applyUpgradeHearts() {
  if (!game?.upgradeMult || !game.armor) return;
  const bonus = game.dailyBonusHearts ?? 0;
  const newMax = MAX_HEARTS + game.armor.extraHearts + bonus + game.upgradeMult.maxHeartsBonus;
  const gain = newMax - game.maxHearts;
  game.maxHearts = newMax;
  if (gain > 0) game.hearts = Math.min(newMax, game.hearts + gain);
  else game.hearts = Math.min(newMax, game.hearts);
  lastHearts = game.hearts;
  renderHearts(game.hearts, game.maxHearts);
}
function handleUpgradeBuy(upgradeId) {
  const coins = getShopCoins();
  const result = upgradeStore.buy(upgradeId, coins);
  if (!result.ok) return;

  let spent = false;
  if (isInRunShop()) {
    spent = game.spendCoins(result.cost);
  } else {
    spent = shop.spendWalletCoins(result.cost);
  }

  if (spent) {
    if (game?.upgradeMult) {
      Object.assign(game.upgradeMult, upgradeStore.getMultipliers());
      applyUpgradeHearts();
    }
    refreshShop();
    showBoosterToast('⬆ Amélioration achetée !');
  } else {
    upgradeStore.rollbackLevel(upgradeId);
  }
}

function handleCraftPotion(recipeId) {
  if (!isInRunShop() || !game?.craftPotion(recipeId)) return;
  refreshShop();
}

function handleWeaponBuy(weaponId) {
  if (isInRunShop()) {
    if (game.buyAndEquipWeapon(weaponId)) refreshShop();
    else if (shop.owned.has(weaponId)) {
      shop.equip(weaponId);
      game._equipWeapon(shop.getWeapon());
      refreshShop();
    }
  } else if (shop.owned.has(weaponId)) {
    shop.equip(weaponId);
    refreshShop();
  } else {
    const result = shop.buy(weaponId, shop.walletCoins);
    if (result.ok && shop.spendWalletCoins(result.cost)) {
      shop.acquireWeapon(weaponId);
      shop.equip(weaponId);
      refreshShop();
    }
  }
  weaponPreview?.setWeapon(shop.getWeapon());
}

function handleSkinBuy(skinId) {
  if (isInRunShop()) {
    if (game.buyAndEquipSkin(skinId)) {
      syncEquippedSkinToGame();
      refreshShop();
    }
  } else if (shop.ownedSkins.has(skinId)) {
    shop.equipSkin(skinId);
    syncEquippedSkinToGame();
    refreshShop();
  } else {
    const result = shop.buySkin(skinId, shop.walletCoins);
    if (result.ok && shop.spendWalletCoins(result.cost)) {
      shop.acquireSkin(skinId);
      shop.equipSkin(skinId);
      syncEquippedSkinToGame();
      refreshShop();
    }
  }
  characterPreview?.setSkin(shop.getSkin());
}

function handleArmorBuy(armorId) {
  if (isInRunShop()) {
    if (game.buyAndEquipArmor(armorId)) refreshShop();
  } else if (shop.ownedArmors.has(armorId)) {
    shop.equipArmor(armorId);
    applyArmorUI(shop.getArmor());
    refreshShop();
  } else {
    const result = shop.buyArmor(armorId, shop.walletCoins);
    if (result.ok && shop.spendWalletCoins(result.cost)) {
      shop.acquireArmor(armorId);
      shop.equipArmor(armorId);
      applyArmorUI(shop.getArmor());
      refreshShop();
    }
  }
}

function openShop() {
  refreshShop();
  ui.shopMenu.classList.remove('hidden');
  ui.shopSheet.style.transform = '';
  ui.shopSheet.classList.remove('dismissing');
  ensureCharacterPreview(shopTab === 'skins');
}

function showTitleIntro(onDone) {
  ui.titleIntro.classList.remove('hidden', 'fade-out');
  setTimeout(() => {
    ui.titleIntro.classList.add('fade-out');
    setTimeout(() => {
      ui.titleIntro.classList.add('hidden');
      ui.titleIntro.classList.remove('fade-out');
      onDone?.();
    }, 900);
  }, 2800);
}

function hidePrologueHint() {
  if (ui.prologueHint) {
    ui.prologueHint.remove();
    ui.prologueHint = null;
  }
}

function showPrologueHint() {
  hidePrologueHint();
  const hint = document.createElement('div');
  hint.className = 'prologue-hint';
  hint.textContent = '📜 Avancez et récupérez le parchemin devant vous';
  document.body.appendChild(hint);
  ui.prologueHint = hint;
}

function closeShop() {
  ui.shopMenu.classList.add('hidden');
  ui.shopSheet.style.transform = '';
  ui.shopSheet.classList.remove('dismissing');
  characterPreview?.stop();
  weaponPreview?.stop();

  if (game?.state === 'paused') {
    ui.pauseMenu.classList.remove('hidden');
  } else if (game?.state === 'wave_clear') {
    ui.waveClear.classList.remove('hidden');
  } else if (game?.state !== 'playing') {
    ui.mainMenu.classList.remove('hidden');
  }
}

function getActiveCombatMode() {
  return game?.combatMode ?? pendingCombatMode ?? getCombatMode();
}

function applyCombatModeUI(mode) {
  const melee = mode === 'melee';
  $('ammo-bar')?.classList.toggle('hidden', melee);
  $('scroll-tip-reload')?.classList.toggle('hidden', melee);
  const tipAttack = $('scroll-tip-attack');
  if (tipAttack) {
    tipAttack.innerHTML = melee
      ? '<strong>Clic</strong> — Frapper (headshot ×2,2 !)'
      : '<strong>Clic</strong> — Tirer (headshot ×2,2 !)';
  }
}

function selectCombatMode(mode) {
  pendingCombatMode = mode === 'melee' ? 'melee' : 'ranged';
  $('btn-mode-ranged')?.classList.toggle('selected', pendingCombatMode === 'ranged');
  $('btn-mode-melee')?.classList.toggle('selected', pendingCombatMode === 'melee');
  applyCombatModeUI(pendingCombatMode);
  if (shopTab === 'weapons') refreshShop();
}

function buildGameCallbacks() {
  return {
      onStateChange: () => {},
      onWaveStart: (wave, enemies) => {
        ui.waveNum.textContent = wave;
        ui.enemiesLeft.textContent = `${enemies} ennemis`;
        daily.updateStat('waves', wave);
        if (wave === FINAL_DRAGON_WAVE) {
          showBoosterToast('🐉 Verminoth approche — le dragon du Nord !');
        }
      },
      onWaveModifier: (mod) => {
        if (!mod || mod.id === 'none') {
          ui.waveModifier.classList.add('hidden');
        } else {
          ui.waveModifier.classList.remove('hidden');
          ui.waveModifier.textContent = `⚡ ${mod.name} — ${mod.desc}`;
        }
      },
      onGameMode: (mode, stormLeft) => {
        if (mode === 'storm') {
          ui.stormTimer.classList.remove('hidden');
          const m = Math.floor(stormLeft / 60);
          const s = Math.floor(stormLeft % 60);
          ui.stormTimer.textContent = `⏱ ${m}:${String(s).padStart(2, '0')}`;
          daily.updateStat('storm_score', game?.score ?? 0);
        } else {
          ui.stormTimer.classList.add('hidden');
        }
      },
      onWeaponShot: (style) => audio.playWeaponShot(style),
      onMeleeSwing: (style) => audio.playMeleeSwing(style),
      onHit: (headshot) => {
        audio.playHit(headshot);
        showHitMarker(headshot);
        if (headshot) {
          headshotCount++;
          daily.updateStat('headshots', headshotCount);
        }
      },
      onPlayerHurt: () => audio.playPlayerGrunt(),
      onMusicIntensity: (i) => audio.setMusicIntensity(i),
      onSaveRun: (data) => {
        if (data) runSaveStore.save(data);
        else runSaveStore.clear();
        updateResumeButton();
      },
      onExplosion: () => audio.playHurt(),
      onBossShockwave: () => showBoosterToast('❄ Onde de choc !'),
      onBossSummon: () => showBoosterToast('💀 La liche invoque des sbires !'),
      onBossLightning: () => {
        if (game?.sun) game.sun.intensity = 1.2;
        setTimeout(() => { if (game?.sun) game.sun.intensity = 0.8; }, 200);
      },
      onEnemyCount: (n) => {
        ui.enemiesLeft.textContent = `${n} ennemis`;
      },
      onCoinsChange: (c) => {
        ui.coins.textContent = c;
      },
      onCoinPickup: (value) => {
        showBoosterToast(`+${value} 🪙`);
      },
      onWeaponChange: (w, mode) => {
        ui.weaponName.textContent = getWeaponDisplayName(w, mode ?? getActiveCombatMode());
      },
      onCombatModeChange: (mode) => {
        applyCombatModeUI(mode);
        pendingCombatMode = mode;
        if (shopTab === 'weapons') refreshShop();
        const w = shop.getWeapon();
        ui.weaponName.textContent = getWeaponDisplayName(w, mode);
      },
      onSkinChange: (skin) => {
        applySkinUI(skin);
      },
      onSkinPowerChange: (power) => {
        updateSkinPowerUI(power, 0, false);
      },
      onSkinPowerState: (power, cd, buffActive) => {
        updateSkinPowerUI(power, cd, buffActive);
      },
      onSkinPowerUse: (power, meta = {}) => {
        const novaIds = ['draugr_touch', 'frost_howl', 'inferno_nova', 'runic_nova'];
        audio.playPowerUse(novaIds.includes(power?.id) ? 'nova' : 'buff');
        ui.powerPanel?.classList.add('power-cast');
        setTimeout(() => ui.powerPanel?.classList.remove('power-cast'), 450);
        let msg = `${power.icon} ${power.name} !`;
        if (power.id === 'war_cry') {
          msg += ' — +60 % dégâts pendant 8 s';
        } else if (power.id === 'frost_howl' && !meta.pvp) {
          msg += meta.hitCount > 0 ? ` — ${meta.hitCount} gelé(s)` : ' — aucun ennemi à portée';
        } else if (!meta.pvp && meta.hitCount === 0 && novaIds.includes(power?.id)) {
          msg += ' (aucun ennemi à portée)';
        } else if (!meta.pvp && meta.hitCount > 0) {
          msg += ` — ${meta.hitCount} touché(s)`;
        }
        showBoosterToast(msg);
      },
      onPowerScreenFx: (powerId) => playPowerScreenFx(powerId),
      onSkinPowerFail: (reason, cd = 0) => {
        if (reason === 'cooldown') {
          showBoosterToast(`⏳ Pouvoir en recharge (${Math.ceil(cd)}s)`);
        } else if (reason === 'not_playing') {
          showBoosterToast('⚠ Pouvoir utilisable en combat seulement');
        } else if (reason === 'no_power') {
          showBoosterToast('⚠ Aucun pouvoir sur ce skin');
        } else if (reason === 'unknown') {
          showBoosterToast('⚠ Pouvoir inconnu');
        }
      },
      onArmorChange: (armor) => {
        applyArmorUI(armor);
      },
      onArmorRegen: (amount) => {
        showBoosterToast(`🛡️ Armure : +${amount} ❤️`);
      },
      onAmmoChange: (ammo, max) => {
        ui.ammoFill.style.width = `${(ammo / max) * 100}%`;
      },
      onDamage: (hearts, maxHearts) => {
        if (hearts < lastHearts) {
          audio.playHurt();
          ui.damageFlash.classList.add('hit');
          setTimeout(() => ui.damageFlash.classList.remove('hit'), 150);
        }
        lastHearts = hearts;
        renderHearts(hearts, maxHearts ?? MAX_HEARTS);
      },
      onZombieGroan: (isBoss, proximity) => {
        if (Math.random() < 0.52) audio.playZombieEuua(isBoss, proximity);
        else audio.playZombieGraa(isBoss, proximity);
      },
      onKill: (isBoss) => {
        daily.incrementStat('kills');
        if (isBoss) daily.incrementStat('bosses');
      },
      onDailyStat: (track, value) => {
        daily.updateStat(track, value);
      },
      onBossSpawn: (name, hp) => {
        ui.bossBar.classList.remove('hidden');
        ui.bossName.textContent = name;
        ui.bossHpFill.style.width = '100%';
        if (game?.wave === FINAL_DRAGON_WAVE) {
          showBoosterToast('☠ Quasi invincible — bonne chance !');
        }
      },
      onBossHp: (hp, maxHp) => {
        ui.bossHpFill.style.width = `${(hp / maxHp) * 100}%`;
      },
      onBossKill: () => {},
      onBossHide: () => {
        ui.bossBar.classList.add('hidden');
      },
      onWaveClear: (wave, bonus) => {
        document.exitPointerLock();
        ui.waveClear.classList.remove('hidden');
        ui.waveReward.textContent = `+${bonus} pièces de bonus !`;
        daily.updateStat('waves', wave);
      },
      onGameOver: (wave, score) => {
        audio.stopMusic();
        document.exitPointerLock();
        const stats = game.getStats();
        depositRunCoinsToWallet();
        const beat = recordsStore.update(stats);
        ui.recordsBeat.classList.toggle('hidden', !beat);
        renderRecordsPanel(ui.finalRecords);
        ui.finalWave.textContent = wave;
        ui.finalScore.textContent = score;
        ui.gameOver.classList.remove('hidden');
        ui.hud.classList.add('hidden');
        daily.updateStat('waves', wave);
        if (game.gameMode === 'boss_rush') daily.updateStat('boss_rush', game.bossKills);
        runSaveStore.clear();
        updateResumeButton();
        renderRecordsPanel();
      },
      onBoosterPickup: (type) => {
        const b = BOOSTER_TYPES.find((t) => t.id === type);
        if (b) showBoosterToast(b.icon + ' ' + b.name);
      },
      onIngredientPickup: (ingredientId) => {
        const ing = getIngredientById(ingredientId);
        if (ing) showBoosterToast(`${ing.icon} +1 ${ing.name}`);
      },
      onIngredientChange: () => {
        if (shopTab === 'alchemy') refreshShop();
      },
      onPotionCrafted: (recipe) => {
        showBoosterToast(`🧪 ${recipe.name} brassée !`);
      },
      onBoostersUpdate: (active) => {
        ui.boostersActive.innerHTML = '';
        for (const [key, time] of Object.entries(active)) {
          const b = BOOSTER_TYPES.find((t) => t.id === key);
          if (!b) continue;
          const badge = document.createElement('div');
          badge.className = 'booster-badge';
          badge.textContent = `${b.icon} ${Math.ceil(time)}s`;
          ui.boostersActive.appendChild(badge);
        }
        if (game?.shieldHits > 0) {
          const badge = document.createElement('div');
          badge.className = 'booster-badge';
          badge.textContent = `🛡️ x${game.shieldHits}`;
          ui.boostersActive.appendChild(badge);
        }
      },
      onBoosterEnd: () => {},
      onShieldBreak: () => showBoosterToast('🛡️ Bouclier brisé !'),
      onReload: () => {
        ui.ammoFill.style.width = '0%';
        ui.reloadIndicator.classList.remove('hidden');
        setTimeout(() => ui.reloadIndicator.classList.add('hidden'), 1200);
      },
      onShopRequest: () => openShop(),
      onPauseRequest: () => openPause(),
      onResumeRequest: () => resumeGame(),
      onPrologueStart: () => {
        ui.waveNum.textContent = '—';
        ui.enemiesLeft.textContent = 'Aucun ennemi';
        showPrologueHint();
      },
      onScrollFound: () => {
        hidePrologueHint();
        if (!game) return;
        game.state = 'cinematic';
        document.body.classList.add('cinematic-active');
        audio.resume().then(() => audio.stopMusic()).catch(() => {});

        const endCinematic = () => {
          document.body.classList.remove('cinematic-active');
          if (game) game.state = 'prologue';
          audio.startMusic();
          pendingCombatMode = getCombatMode();
          selectCombatMode(pendingCombatMode);
          ui.scrollMenu.classList.remove('hidden');
        };

        playPrologueCinematic(game, endCinematic).catch(() => {
          stopPrologueCinematic(game);
          endCinematic();
        });
      },
      onPvpStart: (oppHearts) => {
        $('wave-label').textContent = 'Duel PVP';
        ui.waveNum.textContent = '⚔';
        ui.enemiesLeft.textContent = `${oppHearts} ❤ adversaire`;
        ui.waveModifier.classList.add('hidden');
        ui.stormTimer.classList.add('hidden');
        ui.bossBar.classList.add('hidden');
        renderHearts(PVP_MAX_HEARTS, PVP_MAX_HEARTS);
        lastHearts = PVP_MAX_HEARTS;
      },
      onPvpOpponentDamage: (hearts, max) => {
        ui.enemiesLeft.textContent = `${hearts} ❤ adversaire`;
      },
      onPvpEnd: (won, matchMsg) => {
        audio.stopMusic();
        document.exitPointerLock();
        document.body.classList.remove('playing-game');
        ui.hud.classList.add('hidden');
        pvpNetwork?.leaveRoom();
        const reward = matchMsg?.serverVerified ? (matchMsg.reward ?? 0) : 0;
        if (won && reward > 0) {
          shop.addWalletCoins(reward);
          recordsStore.recordPvpWin();
          updateMenuCoinDisplay();
          renderRecordsPanel();
          $('pvp-result-title').textContent = 'Victoire !';
          $('pvp-result-msg').textContent = `+${reward} pièces ajoutées à votre portefeuille (non déduites de l'adversaire)`;
        } else if (won) {
          recordsStore.recordPvpWin();
          renderRecordsPanel();
          $('pvp-result-title').textContent = 'Victoire !';
          $('pvp-result-msg').textContent = 'Victoire confirmée par le serveur.';
        } else {
          $('pvp-result-title').textContent = 'Défaite';
          $('pvp-result-msg').textContent = 'Votre adversaire remporte 300 pièces. Retentez votre chance !';
        }
        ui.pvpResult.classList.remove('hidden');
      },
      onCampaignVictory: (wave, score) => {
        audio.stopMusic();
        document.body.classList.remove('playing-game');
        ui.hud.classList.add('hidden');
        shop.addWalletCoins(CAMPAIGN_VICTORY_REWARD);
        depositRunCoinsToWallet();
        recordsStore.update({ wave, score, kills: game?.kills ?? 0, bossKills: game?.bossKills ?? 0, coins: game?.coins ?? 0, gameMode: 'survival' });
        renderRecordsPanel();
        updateMenuCoinDisplay();
        $('campaign-victory-score').textContent = score;
        $('campaign-victory-reward').textContent = `+${CAMPAIGN_VICTORY_REWARD} pièces de gloire ajoutées à votre portefeuille`;
        ui.campaignVictory.classList.remove('hidden');
      },
      onBridgeFall: () => showBoosterToast('☠ Vous tombez dans le gouffre !'),
      onPvpDebuff: (effect) => {
        if (effect === 'slow') showBoosterToast('❄ Ralenti par le pouvoir adverse !');
      },
  };
}

function launchGame(arg = null) {
  const restore = arg && arg.wave != null && !arg.prologue ? arg : null;
  const prologue = !restore && (arg?.prologue === true || (!isPrologueDone() && arg?.prologue !== false));
  const combatMode = restore?.combatMode ?? (prologue ? 'ranged' : getCombatMode());
  pendingCombatMode = combatMode;
  audio.resume().then(() => audio.startMusic());
  const bonuses = restore ? { hearts: 0, damageBoost: false } : shop.consumeBonuses();
  showOverlay(null);
  document.body.classList.remove('menu-open');
  document.body.classList.add('playing-game');
  characterPreview?.stop();
  weaponPreview?.stop();
  applyScreenScale();
  ui.hud.classList.remove('hidden');
  headshotCount = 0;

  const gameCallbacks = buildGameCallbacks();

  if (!game) {
    game = new Game($('game-container'), gameCallbacks);
    game.update();
  } else {
    game.cb = { ...game.cb, ...gameCallbacks };
  }

  $('wave-label').textContent = 'Vague';

  const armor = shop.getArmor();
  const upgradeMult = upgradeStore.getMultipliers();
  const maxHearts = MAX_HEARTS + armor.extraHearts + bonuses.hearts + upgradeMult.maxHeartsBonus;
  lastHearts = maxHearts;
  renderHearts(maxHearts, maxHearts);
  applyArmorUI(armor);

  if (restore) {
    game.start(shop, bonuses.hearts, bonuses.damageBoost, {
      restore,
      upgradeMult,
      options: getGameplayOptions(),
    });
  } else {
    game.start(shop, bonuses.hearts, bonuses.damageBoost, {
      mode: selectedMode,
      arenaId: selectedArena,
      upgradeMult,
      prologue,
      combatMode,
      options: getGameplayOptions(),
    });
  }
  applyCombatModeUI(combatMode);
  game.requestPointerLock();
}

function buildPvpRulesButtons() {
  const container = $('pvp-rules-buttons');
  if (!container) return;
  container.innerHTML = '';
  for (const r of PVP_RULES_OPTIONS) {
    const btn = document.createElement('button');
    btn.className = 'mode-btn' + (pvpRules === r.id ? ' active' : '');
    btn.innerHTML = `${r.name}<small>${r.desc}</small>`;
    btn.onclick = () => {
      pvpRules = r.id;
      buildPvpRulesButtons();
    };
    container.appendChild(btn);
  }
}

function buildPvpArenaButtons() {
  if (!ui.pvpArenaButtons) return;
  ui.pvpArenaButtons.innerHTML = '';
  for (const a of ARENAS) {
    const btn = document.createElement('button');
    btn.className = 'mode-btn' + (pvpArena === a.id ? ' active' : '');
    btn.innerHTML = `${a.name}<small>${a.desc ?? ''}</small>`;
    btn.onclick = () => {
      pvpArena = a.id;
      buildPvpArenaButtons();
    };
    ui.pvpArenaButtons.appendChild(btn);
  }
}

function selectPvpCombatMode(mode) {
  pvpCombatMode = mode === 'melee' ? 'melee' : 'ranged';
  $('pvp-mode-ranged')?.classList.toggle('selected', pvpCombatMode === 'ranged');
  $('pvp-mode-melee')?.classList.toggle('selected', pvpCombatMode === 'melee');
}

function setPvpStatus(text, kind = '') {
  if (!ui.pvpStatus) return;
  ui.pvpStatus.textContent = text;
  ui.pvpStatus.classList.remove('error', 'ok');
  if (kind) ui.pvpStatus.classList.add(kind);
}

function renderPvpPlayers(players = []) {
  if (!ui.pvpPlayersList) return;
  ui.pvpPlayersList.replaceChildren();
  if (!players.length) {
    const p = document.createElement('p');
    p.className = 'sub';
    p.textContent = 'En attente d\'un adversaire…';
    ui.pvpPlayersList.appendChild(p);
  } else {
    for (const pl of players) {
      const row = document.createElement('div');
      row.className = 'pvp-player-row' + (pl.ready ? ' ready' : '');
      const left = document.createElement('span');
      left.textContent = `${pl.name} — ${pl.combatMode === 'melee' ? '⚔ Épées' : '🔫 Pistolets'}`;
      const right = document.createElement('span');
      right.textContent = pl.ready ? '✓ Prêt' : 'En attente…';
      row.append(left, right);
      ui.pvpPlayersList.appendChild(row);
    }
  }
  const full = players.length === 2;
  $('btn-pvp-ready')?.classList.toggle('hidden', !full);
}

function getPvpCosmetics() {
  return {
    skinId: shop.equippedSkin,
    armorId: shop.equippedArmor,
    weaponId: shop.getWeapon()?.id ?? 'iron_pistol',
  };
}

function wirePvpNetwork(net) {
  net.on('room', ({ code, pvpRules: rules }) => {
    if (rules) pvpRules = rules;
    $('pvp-room-display')?.classList.remove('hidden');
    $('pvp-room-code-show').textContent = code;
    setPvpStatus(`Salon ${code} — en attente d'un adversaire`, 'ok');
  });

  net.on('roomUpdate', (msg) => {
    if (msg.pvpRules) pvpRules = msg.pvpRules;
    renderPvpPlayers(msg.players ?? []);
    if (msg.canStart) setPvpStatus('Les deux joueurs sont prêts — le duel commence !', 'ok');
  });

  net.on('reconnecting', () => {
    setPvpStatus('Connexion perdue — reconnexion…', 'error');
  });

  net.on('rejoined', () => {
    setPvpStatus('Reconnecté au salon !', 'ok');
  });

  net.on('matchStart', (msg) => {
    pvpInLobby = false;
    const mySlot = net.slot;
    const me = msg.players?.find((p) => p.slot === mySlot);
    launchPvpGame({
      slot: mySlot,
      arenaId: msg.arenaId ?? pvpArena,
      pvpCombatMode: me?.combatMode ?? pvpCombatMode,
      pvpRules: msg.pvpRules ?? pvpRules,
      network: net,
    });
  });

  net.on('peerState', (state) => {
    game?.updatePvpPeerState(state);
  });

  net.on('damage', (msg) => {
    game?.applyPvpDamage(msg.amount, msg.hearts, msg.headshot);
  });

  net.on('peerAttack', (msg) => {
    showHitMarker(!!msg.headshot);
  });

  net.on('pvpDebuff', (msg) => {
    game?.applyPvpDebuff(msg.effect, msg.duration);
  });

  net.on('pvpPower', (msg) => {
    game?.showOpponentPower?.(msg.powerId);
  });

  net.on('matchEnd', (msg) => {
    const won = msg.winnerSlot === net.slot;
    game?.endPvp(won, msg);
  });

  net.on('disconnected', () => {
    if (pvpInLobby) setPvpStatus('Connexion perdue — relancez le serveur (node server.js)', 'error');
  });

  net.on('error', (err) => {
    setPvpStatus(err.message ?? 'Erreur PVP', 'error');
  });
}

async function openPvpLobby() {
  pvpInLobby = true;
  pvpCombatMode = getCombatMode();
  selectPvpCombatMode(pvpCombatMode);
  buildPvpRulesButtons();
  buildPvpArenaButtons();
  renderPvpPlayers([]);
  $('pvp-room-display')?.classList.add('hidden');
  $('btn-pvp-ready')?.classList.add('hidden');
  $('pvp-room-code').value = '';
  showOverlay(ui.pvpLobby);
  setPvpStatus('Connexion au serveur…');

  if (!pvpNetwork) {
    pvpNetwork = new PvpNetwork();
    wirePvpNetwork(pvpNetwork);
  }

  try {
    if (!pvpNetwork.connected) await pvpNetwork.connect();
    setPvpStatus('Connecté — créez ou rejoignez un salon', 'ok');
  } catch {
    setPvpStatus('Serveur PVP indisponible. Lancez : node server.js', 'error');
  }
}

function launchPvpGame({ slot, arenaId, pvpCombatMode: mode, network, pvpRules = 'normalized' }) {
  audio.resume().then(() => audio.startMusic());
  showOverlay(null);
  document.body.classList.remove('menu-open');
  document.body.classList.add('playing-game');
  characterPreview?.stop();
  weaponPreview?.stop();
  applyScreenScale();
  ui.hud.classList.remove('hidden');
  headshotCount = 0;

  const upgradeMult = upgradeStore.getMultipliers();
  const armor = shop.getArmor();

  if (!game) {
    game = new Game($('game-container'), buildGameCallbacks());
    game.update();
  } else {
    game.cb = { ...game.cb, ...buildGameCallbacks() };
  }

  const maxHearts = pvpRules === 'equipped'
    ? MAX_HEARTS + armor.extraHearts + upgradeMult.maxHeartsBonus
    : PVP_MAX_HEARTS;
  lastHearts = maxHearts;
  renderHearts(maxHearts, maxHearts);
  applyArmorUI(armor);
  applyCombatModeUI(mode);

  game.start(shop, 0, false, {
    mode: 'pvp',
    arenaId,
    pvpSlot: slot,
    pvpCombatMode: mode,
    pvpNetwork: network,
    pvpRules,
    upgradeMult,
    options: getGameplayOptions(),
  });

  network.startStateSync(() => game.getPvpStatePayload());
  game.requestPointerLock();
}

function initCrosshairOptionsUI() {
  const container = $('crosshair-style-btns');
  if (!container) return;
  container.innerHTML = '';
  for (const s of CROSSHAIR_STYLES) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'crosshair-style-btn' + (optionsStore.get('crosshairStyle') === s.id ? ' active' : '');
    btn.textContent = s.label;
    btn.onclick = () => {
      optionsStore.set('crosshairStyle', s.id);
      container.querySelectorAll('.crosshair-style-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      applyCrosshairOptions(shop.getSkin());
    };
    container.appendChild(btn);
  }
  $('opt-crosshair-size').value = optionsStore.get('crosshairSize');
  $('opt-crosshair-opacity').value = optionsStore.get('crosshairOpacity');
  const col = optionsStore.get('crosshairColor');
  if (col) $('opt-crosshair-color').value = col;
}

function startGame() {
  if (isPrologueDone() && shop.walletCoins > 0) {
    showBoosterToast(`🪙 ${shop.walletCoins} pièces emportées dans la run`);
  }
  showTitleIntro(() => {
    if (!isPrologueDone()) launchGame({ prologue: true });
    else launchGame();
  });
}

function showBoosterToast(msg) {
  const toast = document.createElement('div');
  toast.style.cssText = 'position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);background:rgba(0,229,255,0.2);border:2px solid #00e5ff;padding:12px 24px;border-radius:8px;font-size:20px;font-weight:700;z-index:200;pointer-events:none;';
  toast.textContent = msg;
  document.body.appendChild(toast);
  setTimeout(() => toast.remove(), 1200);
}

$('btn-play').onclick = () => startGame();
$('btn-resume-run').onclick = () => {
  const data = runSaveStore.load();
  if (data) launchGame(data);
};
$('btn-begin-assault').onclick = () => {
  setCombatMode(pendingCombatMode);
  game?.setCombatMode(pendingCombatMode);
  markPrologueDone();
  hidePrologueHint();
  ui.scrollMenu.classList.add('hidden');
  if (game?.beginAssault()) {
    game.requestPointerLock();
  }
};

$('btn-mode-ranged')?.addEventListener('click', () => selectCombatMode('ranged'));
$('btn-mode-melee')?.addEventListener('click', () => selectCombatMode('melee'));

$('btn-pause').onclick = () => openPause();
$('btn-resume').onclick = () => resumeGame();
$('btn-pause-shop').onclick = () => {
  ui.pauseMenu.classList.add('hidden');
  openShop();
};
$('btn-pause-menu').onclick = () => {
  audio.stopMusic();
  ui.pauseMenu.classList.add('hidden');
  depositRunCoinsToWallet();
  runSaveStore.clear();
  updateResumeButton();
  showOverlay(ui.mainMenu);
  if (game) game.state = 'menu';
};

$('btn-shop').onclick = () => {
  updateMenuCoinDisplay();
  openShop();
};

ui.tabWeapons.onclick = () => setShopTab('weapons');
ui.tabSkins.onclick = () => setShopTab('skins');
ui.tabArmors.onclick = () => setShopTab('armors');
ui.tabUpgrades?.addEventListener('click', () => setShopTab('upgrades'));
ui.tabAlchemy?.addEventListener('click', () => setShopTab('alchemy'));

$('btn-options').onclick = () => {
  $('opt-music').value = optionsStore.get('musicVolume');
  $('opt-sfx').value = optionsStore.get('sfxVolume');
  $('opt-sens').value = optionsStore.get('mouseSensitivity');
  $('opt-invert').checked = optionsStore.get('invertY');
  const renderScale = optionsStore.get('screenScale') ?? 0.75;
  if ($('opt-screen-scale')) $('opt-screen-scale').value = String(renderScale);
  applyScreenScale(renderScale);
  initCrosshairOptionsUI();
  applyCrosshairOptions(shop.getSkin());
  ui.optionsMenu.classList.remove('hidden');
};
$('btn-close-options').onclick = () => ui.optionsMenu.classList.add('hidden');
$('opt-crosshair-size')?.addEventListener('input', (e) => {
  optionsStore.set('crosshairSize', parseInt(e.target.value, 10));
  applyCrosshairOptions(shop.getSkin());
});
$('opt-crosshair-opacity')?.addEventListener('input', (e) => {
  optionsStore.set('crosshairOpacity', parseFloat(e.target.value));
  applyCrosshairOptions(shop.getSkin());
});
$('opt-crosshair-color')?.addEventListener('input', (e) => {
  optionsStore.set('crosshairColor', e.target.value);
  applyCrosshairOptions(shop.getSkin());
});
$('opt-music').oninput = (e) => {
  optionsStore.set('musicVolume', parseFloat(e.target.value));
  audio.setMusicVolume(optionsStore.get('musicVolume'));
};
$('opt-sfx').oninput = (e) => {
  optionsStore.set('sfxVolume', parseFloat(e.target.value));
  audio.setSfxVolume(optionsStore.get('sfxVolume'));
};
$('opt-sens').oninput = (e) => optionsStore.set('mouseSensitivity', parseFloat(e.target.value));
$('opt-invert').onchange = (e) => optionsStore.set('invertY', e.target.checked);
$('opt-screen-scale')?.addEventListener('change', (e) => {
  const scale = parseFloat(e.target.value);
  optionsStore.set('screenScale', scale);
  applyScreenScale(scale);
});

$('btn-close-shop').onclick = () => closeShop();

ui.shopBackdrop?.addEventListener('click', () => closeShop());

document.addEventListener('keydown', (e) => {
  if (!ui.shopMenu.classList.contains('hidden') && e.code === 'Escape') {
    closeShop();
    return;
  }
  if (game?.state === 'playing' && (e.code === 'Escape' || e.code === 'KeyP')) {
    if (!ui.pauseMenu.classList.contains('hidden') || !ui.scrollMenu.classList.contains('hidden')) return;
    e.preventDefault();
    openPause();
    return;
  }
  if (game?.state === 'paused' && (e.code === 'Escape' || e.code === 'KeyP')) {
    e.preventDefault();
    resumeGame();
  }
});

function initShopDragDismiss() {
  const sheet = ui.shopSheet;
  const handle = ui.shopDragHandle;
  if (!sheet || !handle) return;

  let startY = 0;
  let dragging = false;

  const onStart = (clientY) => {
    startY = clientY;
    dragging = true;
    sheet.classList.add('dismissing');
  };

  const onMove = (clientY) => {
    if (!dragging) return;
    const dy = Math.max(0, clientY - startY);
    sheet.style.transform = `translateY(${dy}px)`;
  };

  const onEnd = (clientY) => {
    if (!dragging) return;
    dragging = false;
    const dy = clientY - startY;
    if (dy > 70) {
      closeShop();
    } else {
      sheet.style.transform = '';
      sheet.classList.remove('dismissing');
    }
  };

  handle.addEventListener('mousedown', (e) => {
    e.preventDefault();
    onStart(e.clientY);
    const onMouseMove = (ev) => onMove(ev.clientY);
    const onMouseUp = (ev) => {
      onEnd(ev.clientY);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
  });

  handle.addEventListener('touchstart', (e) => {
    onStart(e.touches[0].clientY);
  }, { passive: true });

  handle.addEventListener('touchmove', (e) => {
    if (!dragging) return;
    onMove(e.touches[0].clientY);
  }, { passive: true });

  handle.addEventListener('touchend', (e) => {
    const y = e.changedTouches[0]?.clientY ?? startY;
    onEnd(y);
  });
}

initShopDragDismiss();

$('btn-daily').onclick = () => {
  renderDailyUI(daily, {
    giftStatus: ui.giftStatus,
    claimBtn: ui.claimBtn,
    challengesEl: ui.challengesEl,
  });
  ui.dailyMenu.classList.remove('hidden');
};

$('btn-claim-gift').onclick = () => {
  const reward = daily.claimGift();
  if (reward) {
    ui.giftStatus.textContent = `Vous avez reçu : ${reward.label} !`;
    ui.claimBtn.disabled = true;
    ui.claimBtn.textContent = 'Déjà ouvert';
    updateMenuCoinDisplay();
  }
};

$('btn-close-daily').onclick = () => {
  ui.dailyMenu.classList.add('hidden');
};

$('btn-next-wave').onclick = () => {
  ui.waveClear.classList.add('hidden');
  game.nextWave();
  game.requestPointerLock();
};

$('btn-wave-shop').onclick = () => {
  ui.waveClear.classList.add('hidden');
  ui.shopCoins.textContent = game.coins;
  openShop();
};

$('btn-restart').onclick = () => {
  ui.gameOver.classList.add('hidden');
  startGame();
};

$('btn-menu').onclick = () => {
  audio.stopMusic();
  ui.gameOver.classList.add('hidden');
  depositRunCoinsToWallet();
  runSaveStore.clear();
  updateResumeButton();
  showOverlay(ui.mainMenu);
  if (game) game.state = 'menu';
};

function migrateGiftCoins() {
  try {
    if (localStorage.getItem('nordhollow_wallet_migrated')) return;
    const dailyRaw = localStorage.getItem('nordhollow_daily');
    if (!dailyRaw) return;
    const daily = JSON.parse(dailyRaw);
    if (daily.giftClaimed && shop.walletCoins === 0) {
      shop.addWalletCoins(100);
    }
    localStorage.setItem('nordhollow_wallet_migrated', '1');
  } catch { /* ignore */ }
}

renderHearts(MAX_HEARTS, MAX_HEARTS);
migrateGiftCoins();
updateMenuCoinDisplay();
applySkinUI(shop.getSkin());
applyCrosshairOptions(shop.getSkin());
applyArmorUI(shop.getArmor());
buildModeArenaButtons();
renderRecordsPanel();
updateResumeButton();
document.body.classList.add('menu-open');

$('btn-pvp')?.addEventListener('click', () => openPvpLobby());
$('btn-pvp-create')?.addEventListener('click', () => {
  if (!pvpNetwork?.connected) return;
  pvpNetwork.createRoom(pvpArena, pvpCombatMode, pvpRules, getPvpCosmetics());
});
$('btn-pvp-join')?.addEventListener('click', () => {
  if (!pvpNetwork?.connected) return;
  const code = $('pvp-room-code')?.value?.trim();
  if (!code || code.length < 6) {
    setPvpStatus('Entrez un code à 6 chiffres.', 'error');
    return;
  }
  pvpNetwork.joinRoom(code, pvpArena, pvpCombatMode, getPvpCosmetics());
});
$('btn-pvp-ready')?.addEventListener('click', () => {
  const upgradeMult = upgradeStore.getMultipliers();
  const armor = shop.getArmor();
  pvpNetwork?.setReady(true, pvpCombatMode, pvpRules, {
    maxHearts: pvpRules === 'equipped'
      ? MAX_HEARTS + armor.extraHearts + upgradeMult.maxHeartsBonus
      : PVP_MAX_HEARTS,
    damageMult: pvpRules === 'equipped' ? upgradeMult.damage : 1,
  });
  $('btn-pvp-ready').disabled = true;
  $('btn-pvp-ready').textContent = 'En attente du duel…';
});
$('btn-pvp-back')?.addEventListener('click', () => {
  pvpInLobby = false;
  pvpNetwork?.leaveRoom();
  showOverlay(ui.mainMenu);
});
$('pvp-mode-ranged')?.addEventListener('click', () => selectPvpCombatMode('ranged'));
$('pvp-mode-melee')?.addEventListener('click', () => selectPvpCombatMode('melee'));
$('btn-pvp-result-menu')?.addEventListener('click', () => {
  pvpNetwork?.leaveRoom();
  if (game) game.state = 'menu';
  showOverlay(ui.mainMenu);
  $('btn-pvp-ready').disabled = false;
  $('btn-pvp-ready').textContent = 'Prêt pour le duel';
});
$('btn-main-ranged')?.addEventListener('click', () => selectMainCombatMode('ranged'));
$('btn-main-melee')?.addEventListener('click', () => selectMainCombatMode('melee'));
$('btn-campaign-endless')?.addEventListener('click', () => {
  ui.campaignVictory.classList.add('hidden');
  ui.hud.classList.remove('hidden');
  document.body.classList.add('playing-game');
  game?.continueEndless();
  game?.requestPointerLock();
  audio.startMusic();
});
$('btn-campaign-menu')?.addEventListener('click', () => {
  runSaveStore.clear();
  updateResumeButton();
  showOverlay(ui.mainMenu);
  if (game) game.state = 'menu';
});
initCrosshairOptionsUI();
applyScreenScale();
updateWalletHint();
updateMainCombatSelector();

if (new URLSearchParams(location.search).get('new') === '1') {
  runSaveStore.clear();
  localStorage.removeItem('nordhollow_prologue_done');
  history.replaceState({}, '', location.pathname);
  startGame();
}
