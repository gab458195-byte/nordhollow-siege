import { WEAPONS, SKINS, ARMORS, PERMANENT_UPGRADES, getWeaponDisplayName, getWeaponDesc, INGREDIENT_TYPES, ALCHEMY_RECIPES, BOOSTER_TYPES, getIngredientById } from './config.js';
import { loadSecureNumber, loadSecureJson, saveSecure, migrateAndSign } from './storage-integrity.js';

const WALLET_KEY = 'nordhollow_wallet';
const OWNED_KEY = 'nordhollow_owned';
const OWNED_SKINS_KEY = 'nordhollow_owned_skins';
const OWNED_ARMORS_KEY = 'nordhollow_owned_armors';

const VALID_WEAPON_IDS = new Set(WEAPONS.map((w) => w.id));
const VALID_SKIN_IDS = new Set(SKINS.map((s) => s.id));
const VALID_ARMOR_IDS = new Set(ARMORS.map((a) => a.id));

function loadWallet() {
  const legacy = localStorage.getItem(WALLET_KEY);
  if (legacy != null && !localStorage.getItem(`${WALLET_KEY}_sig`)) {
    const n = Math.max(0, Math.min(999999, parseInt(legacy, 10) || 0));
    migrateAndSign(WALLET_KEY, String(n));
    return n;
  }
  return loadSecureNumber(WALLET_KEY, 0, { min: 0, max: 999999 });
}

function saveWallet(amount) {
  const safe = Math.max(0, Math.min(999999, Math.floor(amount)));
  saveSecure(WALLET_KEY, String(safe));
}

export class Shop {
  constructor() {
    this.owned = new Set(['iron_pistol']);
    this.equipped = 'iron_pistol';
    this.ownedSkins = new Set(['nord_default']);
    this.equippedSkin = 'nord_default';
    this.ownedArmors = new Set(['leather_tunic']);
    this.equippedArmor = 'leather_tunic';
    this.walletCoins = loadWallet();
    this.bonusHearts = 0;
    this.damageBoost = false;
    this._loadOwned();
  }

  _loadOwned() {
    try {
      const weaponIds = loadSecureJson(OWNED_KEY, null) ?? JSON.parse(localStorage.getItem(OWNED_KEY) ?? '[]');
      this.owned = new Set((Array.isArray(weaponIds) ? weaponIds : []).filter((id) => VALID_WEAPON_IDS.has(id)));
      if (!this.owned.has('iron_pistol')) this.owned.add('iron_pistol');
      migrateAndSign(OWNED_KEY, [...this.owned]);

      const eq = localStorage.getItem('nordhollow_equipped');
      if (eq && this.owned.has(eq)) this.equipped = eq;

      const skinIds = loadSecureJson(OWNED_SKINS_KEY, null) ?? JSON.parse(localStorage.getItem(OWNED_SKINS_KEY) ?? '[]');
      this.ownedSkins = new Set((Array.isArray(skinIds) ? skinIds : []).filter((id) => VALID_SKIN_IDS.has(id)));
      if (!this.ownedSkins.has('nord_default')) this.ownedSkins.add('nord_default');
      migrateAndSign(OWNED_SKINS_KEY, [...this.ownedSkins]);

      const skinEq = localStorage.getItem('nordhollow_equipped_skin');
      if (skinEq && this.ownedSkins.has(skinEq)) this.equippedSkin = skinEq;

      const armorIds = loadSecureJson(OWNED_ARMORS_KEY, null) ?? JSON.parse(localStorage.getItem(OWNED_ARMORS_KEY) ?? '[]');
      this.ownedArmors = new Set((Array.isArray(armorIds) ? armorIds : []).filter((id) => VALID_ARMOR_IDS.has(id)));
      if (!this.ownedArmors.has('leather_tunic')) this.ownedArmors.add('leather_tunic');
      migrateAndSign(OWNED_ARMORS_KEY, [...this.ownedArmors]);

      const armorEq = localStorage.getItem('nordhollow_equipped_armor');
      if (armorEq && this.ownedArmors.has(armorEq)) this.equippedArmor = armorEq;
    } catch { /* garde les défauts */ }
  }

  _saveOwned() {
    saveSecure(OWNED_KEY, [...this.owned]);
    localStorage.setItem('nordhollow_equipped', this.equipped);
    saveSecure(OWNED_SKINS_KEY, [...this.ownedSkins]);
    localStorage.setItem('nordhollow_equipped_skin', this.equippedSkin);
    saveSecure(OWNED_ARMORS_KEY, [...this.ownedArmors]);
    localStorage.setItem('nordhollow_equipped_armor', this.equippedArmor);
  }

  getWeapon() {
    return WEAPONS.find((w) => w.id === this.equipped);
  }

  getSkin() {
    return SKINS.find((s) => s.id === this.equippedSkin) ?? SKINS[0];
  }

  getArmor() {
    return ARMORS.find((a) => a.id === this.equippedArmor) ?? ARMORS[0];
  }

  buy(weaponId, coins) {
    const weapon = WEAPONS.find((w) => w.id === weaponId);
    if (!weapon || this.owned.has(weaponId)) return { ok: false };
    if (coins < weapon.price) return { ok: false, reason: 'Pas assez de pièces' };
    return { ok: true, cost: weapon.price };
  }

  acquireWeapon(weaponId) {
    if (this.owned.has(weaponId)) return;
    this.owned.add(weaponId);
    this._saveOwned();
  }

  buySkin(skinId, coins) {
    const skin = SKINS.find((s) => s.id === skinId);
    if (!skin || this.ownedSkins.has(skinId)) return { ok: false };
    if (coins < skin.price) return { ok: false, reason: 'Pas assez de pièces' };
    return { ok: true, cost: skin.price };
  }

  acquireSkin(skinId) {
    if (this.ownedSkins.has(skinId)) return;
    this.ownedSkins.add(skinId);
    this._saveOwned();
  }

  equip(weaponId) {
    if (this.owned.has(weaponId)) {
      this.equipped = weaponId;
      this._saveOwned();
      return true;
    }
    return false;
  }

  equipSkin(skinId) {
    if (this.ownedSkins.has(skinId)) {
      this.equippedSkin = skinId;
      this._saveOwned();
      return true;
    }
    return false;
  }

  buyArmor(armorId, coins) {
    const armor = ARMORS.find((a) => a.id === armorId);
    if (!armor || this.ownedArmors.has(armorId)) return { ok: false };
    if (coins < armor.price) return { ok: false, reason: 'Pas assez de pièces' };
    return { ok: true, cost: armor.price };
  }

  acquireArmor(armorId) {
    if (this.ownedArmors.has(armorId)) return;
    this.ownedArmors.add(armorId);
    this._saveOwned();
  }

  equipArmor(armorId) {
    if (this.ownedArmors.has(armorId)) {
      this.equippedArmor = armorId;
      this._saveOwned();
      return true;
    }
    return false;
  }

  applyDailyReward(reward) {
    if (reward.type === 'coins') this.addWalletCoins(reward.amount);
    if (reward.type === 'hearts') this.bonusHearts += reward.amount;
    if (reward.type === 'damage_boost') this.damageBoost = true;
    if (reward.type === 'skin' && reward.skinId) {
      this.ownedSkins.add(reward.skinId);
      this._saveOwned();
    }
  }

  addWalletCoins(amount) {
    this.walletCoins += amount;
    saveWallet(this.walletCoins);
  }

  spendWalletCoins(amount) {
    if (this.walletCoins < amount) return false;
    this.walletCoins -= amount;
    saveWallet(this.walletCoins);
    return true;
  }

  takeWalletCoins() {
    const c = this.walletCoins;
    this.walletCoins = 0;
    saveWallet(0);
    return c;
  }

  depositWalletCoins(amount) {
    if (amount > 0) this.addWalletCoins(amount);
  }

  consumeBonuses() {
    const hearts = this.bonusHearts;
    const dmg = this.damageBoost;
    this.bonusHearts = 0;
    this.damageBoost = false;
    return { hearts, damageBoost: dmg };
  }
}

function makeShopCard({ title, desc, meta, price, owned, equipped, disabled, onClick }) {
  const card = document.createElement('div');
  card.className = 'shop-item' + (owned ? ' owned' : '') + (equipped ? ' equipped' : '');

  card.innerHTML = `
    <h4>${title}</h4>
    <p>${desc}</p>
    ${meta || ''}
    <p class="price">${owned ? 'Possédé' : price + ' 🪙'}</p>
  `;
  const btn = document.createElement('button');
  let btnText = 'Acheter';
  if (owned && !equipped) btnText = 'Équiper';
  if (equipped) btnText = 'Équipé';
  btn.textContent = btnText;
  btn.disabled = disabled;
  btn.onclick = onClick;
  card.appendChild(btn);
  return card;
}

export function renderWeapons(shop, coins, container, onBuy, onPreview, combatMode = 'ranged') {
  container.innerHTML = '';
  const melee = combatMode === 'melee';
  for (const w of WEAPONS) {
    const owned = shop.owned.has(w.id);
    const equipped = shop.equipped === w.id;
    const disabled = equipped || (!owned && coins < w.price);
    const rate = (1000 / w.fireRate).toFixed(1);
    const statLine = melee
      ? `⚔ ${Math.floor(w.damage * 1.45)} dmg · ${rate} coups/s${w.effect && w.effect !== 'none' ? ` · ✨ ${w.effect}` : ''}`
      : `⚔ ${w.damage} dmg · ${w.magSize} balles · ${rate}/s${w.effect && w.effect !== 'none' ? ` · ✨ ${w.effect}` : ''}${w.pierce > 1 ? ` · ➡ x${w.pierce}` : ''}`;
    const card = makeShopCard({
      title: getWeaponDisplayName(w, combatMode),
      desc: getWeaponDesc(w, combatMode),
      meta: `<p>${statLine}</p>`,
      price: w.price,
      owned,
      equipped,
      disabled,
      onClick: () => onBuy(w.id),
    });
    if (onPreview) {
      card.addEventListener('mouseenter', () => onPreview(w));
      card.addEventListener('mouseleave', () => onPreview(shop.getWeapon()));
    }
    container.appendChild(card);
  }
}

export function renderSkins(shop, coins, container, onBuy, onPreview) {
  container.innerHTML = '';
  for (const s of SKINS) {
    const owned = shop.ownedSkins.has(s.id);
    const equipped = shop.equippedSkin === s.id;
    const disabled = equipped || (!owned && coins < s.price);
    const card = makeShopCard({
      title: s.name,
      desc: s.desc,
      meta: `<p class="skin-power-hint">${s.power?.icon ?? '✨'} <strong>${s.power?.name ?? 'Pouvoir'}</strong> — ${s.power?.desc ?? ''}</p>
        <div class="skin-preview">${s.preview.map((c) => `<span style="background:${c}"></span>`).join('')}</div>`,
      price: s.price,
      owned,
      equipped,
      disabled,
      onClick: () => onBuy(s.id),
    });
    if (onPreview) {
      card.addEventListener('mouseenter', () => onPreview(s));
      card.addEventListener('mouseleave', () => onPreview(shop.getSkin()));
    }
    container.appendChild(card);
  }
}

function formatArmorStats(a) {
  const parts = [];
  if (a.extraHearts > 0) parts.push(`+${a.extraHearts} ❤️`);
  if (a.damageReduction > 0) parts.push(`−${Math.round(a.damageReduction * 100)} % dégâts`);
  if (a.startShield > 0) parts.push(`🛡️ x${a.startShield} au départ`);
  if (a.regenOnWave > 0) parts.push(`+${a.regenOnWave} ❤️ / vague`);
  return parts.length ? parts.join(' · ') : 'Aucun bonus';
}

export function renderArmors(shop, coins, container, onBuy) {
  container.innerHTML = '';
  for (const a of ARMORS) {
    const owned = shop.ownedArmors.has(a.id);
    const equipped = shop.equippedArmor === a.id;
    const disabled = equipped || (!owned && coins < a.price);
    const card = makeShopCard({
      title: a.name,
      desc: a.desc,
      meta: `<p class="armor-stats">${formatArmorStats(a)}</p>
        <div class="skin-preview armor-preview">${a.preview.map((c) => `<span style="background:${c}"></span>`).join('')}</div>`,
      price: a.price,
      owned,
      equipped,
      disabled,
      onClick: () => onBuy(a.id),
    });
    container.appendChild(card);
  }
}

export function renderUpgrades(upgradeStore, coins, container, onBuy) {
  container.innerHTML = '';
  for (const u of PERMANENT_UPGRADES) {
    const lvl = upgradeStore.getLevel(u.id);
    const maxed = lvl >= u.maxLevel;
    const cost = upgradeStore.getCost(u);
    const card = makeShopCard({
      title: `${u.name} (niv. ${lvl}/${u.maxLevel})`,
      desc: u.desc,
      meta: `<p class="armor-stats">Niveau actuel : ${lvl}</p>`,
      price: maxed ? 0 : cost,
      owned: maxed,
      equipped: maxed,
      disabled: maxed || cost == null || coins < cost,
      onClick: () => onBuy(u.id),
    });
    if (maxed) {
      const btn = card.querySelector('button');
      if (btn) { btn.textContent = 'Max'; btn.disabled = true; }
    }
    container.appendChild(card);
  }
}

/** @deprecated utiliser renderWeapons */
export function renderShop(shop, coins, container, onBuy) {
  renderWeapons(shop, coins, container, onBuy);
}

export function renderAlchemy(ingredientBag, container, onCraft, inRun) {
  container.innerHTML = '';

  if (!inRun) {
    container.innerHTML = '<p class="alchemy-hint">Commencez une partie pour ramasser des ingrédients au sol, puis revenez ici entre les vagues pour brasser des potions.</p>';
    return;
  }

  const inv = document.createElement('div');
  inv.className = 'alchemy-inventory';
  inv.innerHTML = '<h3 class="alchemy-section-title">Sac d\'ingrédients</h3>';
  const invGrid = document.createElement('div');
  invGrid.className = 'alchemy-inv-grid';
  for (const ing of INGREDIENT_TYPES) {
    const count = ingredientBag[ing.id] ?? 0;
    const item = document.createElement('div');
    item.className = 'alchemy-inv-item' + (count > 0 ? '' : ' empty');
    item.innerHTML = `<span class="alchemy-inv-icon">${ing.icon}</span><span class="alchemy-inv-name">${ing.name}</span><strong>×${count}</strong>`;
    invGrid.appendChild(item);
  }
  inv.appendChild(invGrid);
  container.appendChild(inv);

  const recipesSec = document.createElement('div');
  recipesSec.className = 'alchemy-recipes';
  recipesSec.innerHTML = '<h3 class="alchemy-section-title">Recettes (2 ingrédients)</h3>';
  const grid = document.createElement('div');
  grid.className = 'shop-grid alchemy-grid';

  for (const recipe of ALCHEMY_RECIPES) {
    const ingA = getIngredientById(recipe.ingredients[0]);
    const ingB = getIngredientById(recipe.ingredients[1]);
    const booster = BOOSTER_TYPES.find((b) => b.id === recipe.boosterId);
    const canCraft = recipe.ingredients.every((id) => (ingredientBag[id] ?? 0) >= 1);

    const card = document.createElement('div');
    card.className = 'shop-item alchemy-recipe' + (canCraft ? '' : ' recipe-locked');
    card.innerHTML = `
      <h4>${booster?.icon ?? '🧪'} ${recipe.name}</h4>
      <p>${recipe.desc}</p>
      <div class="alchemy-slots">
        <span class="alchemy-slot">${ingA?.icon ?? '?'} ${ingA?.name ?? '?'}</span>
        <span class="alchemy-plus">+</span>
        <span class="alchemy-slot">${ingB?.icon ?? '?'} ${ingB?.name ?? '?'}</span>
      </div>
    `;
    const btn = document.createElement('button');
    btn.textContent = 'Brasser';
    btn.disabled = !canCraft;
    btn.onclick = () => onCraft(recipe.id);
    card.appendChild(btn);
    grid.appendChild(card);
  }

  recipesSec.appendChild(grid);
  container.appendChild(recipesSec);
}
