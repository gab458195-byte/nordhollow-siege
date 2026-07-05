export const MAX_HEARTS = 10;
export const ZOMBIE_DAMAGE = 2;
export const PLAYER_SPEED = 13;
export const SPRINT_MULT = 1.6;
export const ARENA_SIZE = 40;

export const WEAPONS = [
  {
    id: 'iron_pistol',
    name: 'Pistolet de fer',
    price: 0,
    damage: 25,
    fireRate: 350,
    magSize: 12,
    reloadTime: 1800,
    color: 0x888888,
    barrelColor: 0x444444,
    accentColor: 0x666666,
    style: 'compact',
    desc: 'Arme de départ — fiable mais modeste.',
    effect: 'none',
    pierce: 1,
  },
  {
    id: 'rust_pistol',
    name: 'Pistolet rouillé',
    price: 50,
    damage: 28,
    fireRate: 380,
    magSize: 10,
    reloadTime: 1900,
    color: 0x7a5a40,
    barrelColor: 0x4a3828,
    accentColor: 0x8b6914,
    style: 'compact',
    desc: 'Rouillé mais dangereux — bon marché.',
    effect: 'none',
    pierce: 1,
  },
  {
    id: 'steel_revolver',
    name: 'Revolver d\'acier',
    price: 180,
    damage: 42,
    fireRate: 520,
    magSize: 6,
    reloadTime: 2100,
    color: 0x9aa8b8,
    barrelColor: 0x5a6a7a,
    accentColor: 0xc0c8d0,
    style: 'revolver',
    desc: 'Six coups précis — impact garanti.',
    effect: 'none',
    pierce: 1,
  },
  {
    id: 'nord_crossbow',
    name: 'Arbalète du Nord',
    price: 150,
    damage: 55,
    fireRate: 900,
    magSize: 6,
    reloadTime: 2200,
    color: 0x6b4423,
    barrelColor: 0x3a2a18,
    accentColor: 0x88ccff,
    style: 'crossbow',
    desc: 'Tir puissant, style Skyrim.',
    effect: 'none',
    pierce: 2,
  },
  {
    id: 'frost_enchant',
    name: 'Pistolet de givre',
    price: 350,
    damage: 35,
    fireRate: 280,
    magSize: 15,
    reloadTime: 1600,
    color: 0x88ccff,
    barrelColor: 0x5588aa,
    accentColor: 0xccffff,
    style: 'compact',
    desc: 'Enchanté — dégâts de glace.',
    effect: 'frost',
    pierce: 1,
  },
  {
    id: 'shadow_striker',
    name: 'Frappe de l\'ombre',
    price: 320,
    damage: 38,
    fireRate: 240,
    magSize: 14,
    reloadTime: 1500,
    color: 0x3a2848,
    barrelColor: 0x1a1028,
    accentColor: 0xaa44ff,
    style: 'longslide',
    desc: 'Tir rapide et silencieux.',
    effect: 'shadow',
    pierce: 1,
  },
  {
    id: 'jarl_pistol',
    name: 'Pistolet du Jarl',
    price: 480,
    damage: 40,
    fireRate: 300,
    magSize: 16,
    reloadTime: 1550,
    color: 0xd4af37,
    barrelColor: 0x8b6914,
    accentColor: 0xffdd66,
    style: 'ornate',
    desc: 'Or gravé — arme de noblesse.',
    effect: 'none',
    pierce: 1,
  },
  {
    id: 'dragon_bane',
    name: 'Fléau du Dragon',
    price: 600,
    damage: 45,
    fireRate: 200,
    magSize: 20,
    reloadTime: 1400,
    color: 0xc9a227,
    barrelColor: 0x6a5010,
    accentColor: 0xff8844,
    style: 'longslide',
    desc: 'Tir rapide et dévastateur.',
    effect: 'none',
    pierce: 1,
  },
  {
    id: 'storm_rune',
    name: 'Pistolet runique',
    price: 750,
    damage: 52,
    fireRate: 320,
    magSize: 12,
    reloadTime: 1700,
    color: 0x4488cc,
    barrelColor: 0x224466,
    accentColor: 0x00e5ff,
    style: 'arcane',
    desc: 'Runes électriques — puissance magique.',
    effect: 'runic',
    pierce: 1,
  },
  {
    id: 'daedric_blaster',
    name: 'Blaster Daedrique',
    price: 1000,
    damage: 80,
    fireRate: 450,
    magSize: 8,
    reloadTime: 2000,
    color: 0x8b1a1a,
    barrelColor: 0x2a0808,
    accentColor: 0xff4422,
    style: 'arcane',
    desc: 'L\'arme ultime des héros nordiques.',
    effect: 'daedric',
    pierce: 1,
  },
];

export const COMBAT_MODES = {
  ranged: { id: 'ranged', label: 'Pistolets', icon: '🔫', desc: 'Tir à distance — munitions et rechargement.' },
  melee: { id: 'melee', label: 'Épées', icon: '⚔️', desc: 'Combat rapproché — pas de munitions, coups de lame.' },
};

/** Nom affiché selon le mode (Pistolet → Épée, etc.) */
export function getWeaponDisplayName(weapon, combatMode = 'ranged') {
  if (!weapon) return '';
  if (combatMode !== 'melee') return weapon.name;
  let name = weapon.name;
  name = name.replace(/Pistolet/g, 'Épée').replace(/pistolet/g, 'épée');
  name = name.replace(/Revolver/g, 'Épée').replace(/revolver/g, 'épée');
  name = name.replace(/Arbalète/g, 'Grande épée').replace(/arbalète/g, 'grande épée');
  name = name.replace(/Blaster/g, 'Épée').replace(/blaster/g, 'épée');
  return name;
}

export function getWeaponDesc(weapon, combatMode = 'ranged') {
  if (!weapon) return '';
  if (combatMode !== 'melee') return weapon.desc;
  const base = weapon.desc.replace(/Tir/g, 'Frappe').replace(/tir/g, 'frappe');
  return `${base} (lame nordique)`;
}

export const BOOSTER_TYPES = [
  { id: 'health', icon: '❤️', name: 'Soin', color: 0xff4466 },
  { id: 'damage', icon: '⚔️', name: 'Force', color: 0xffaa00 },
  { id: 'speed', icon: '💨', name: 'Vitesse', color: 0x00e5ff },
  { id: 'shield', icon: '🛡️', name: 'Bouclier', color: 0x88ff88 },
  { id: 'coins', icon: '🪙', name: 'Fortune', color: 0xc9a227 },
];

/** Ingrédients ramassables au sol pour l'alchimie */
export const INGREDIENT_TYPES = [
  { id: 'frost_moss', icon: '🌿', name: 'Mousse givrée', color: 0x88ccff },
  { id: 'ember_root', icon: '🫚', name: 'Racine ardente', color: 0xff6633 },
  { id: 'nord_berry', icon: '🫐', name: 'Baie du Nord', color: 0x8844aa },
  { id: 'bone_dust', icon: '💀', name: 'Poudre d\'os', color: 0xccccaa },
  { id: 'silver_dew', icon: '💧', name: 'Rosée d\'argent', color: 0xaaddff },
];

/** Recettes simples à 2 ingrédients */
export const ALCHEMY_RECIPES = [
  {
    id: 'potion_soin',
    name: 'Potion de soin',
    desc: 'Restaure 3 cœurs immédiatement.',
    ingredients: ['nord_berry', 'silver_dew'],
    boosterId: 'health',
  },
  {
    id: 'elixir_force',
    name: 'Élixir de force',
    desc: 'Dégâts ×2 pendant 10 secondes.',
    ingredients: ['ember_root', 'bone_dust'],
    boosterId: 'damage',
  },
  {
    id: 'potion_vitesse',
    name: 'Potion de vitesse',
    desc: 'Course accélérée pendant 10 secondes.',
    ingredients: ['frost_moss', 'nord_berry'],
    boosterId: 'speed',
  },
  {
    id: 'bouclier_liquide',
    name: 'Bouclier liquide',
    desc: 'Absorbe 2 coups sans perdre de cœurs.',
    ingredients: ['bone_dust', 'silver_dew'],
    boosterId: 'shield',
  },
  {
    id: 'elixir_fortune',
    name: 'Élixir de fortune',
    desc: 'Rapporte 30 pièces instantanément.',
    ingredients: ['ember_root', 'frost_moss'],
    boosterId: 'coins',
  },
];

export function getIngredientById(id) {
  return INGREDIENT_TYPES.find((i) => i.id === id);
}

export function getAlchemyRecipeById(id) {
  return ALCHEMY_RECIPES.find((r) => r.id === id);
}

export const ARMORS = [
  {
    id: 'leather_tunic',
    name: 'Tunique de cuir',
    price: 0,
    extraHearts: 0,
    damageReduction: 0,
    startShield: 0,
    regenOnWave: 0,
    desc: 'Protection légère — armure de départ.',
    preview: ['#6a5040', '#8a7050', '#4a3828'],
  },
  {
    id: 'iron_mail',
    name: 'Cotte de mailles',
    price: 100,
    extraHearts: 2,
    damageReduction: 0.1,
    startShield: 0,
    regenOnWave: 0,
    desc: 'Anneaux de fer — +2 cœurs, −10 % dégâts.',
    preview: ['#6a6a72', '#888890', '#4a4a52'],
  },
  {
    id: 'steel_plate',
    name: 'Armure d\'acier',
    price: 250,
    extraHearts: 4,
    damageReduction: 0.2,
    startShield: 0,
    regenOnWave: 0,
    desc: 'Plaques renforcées — +4 cœurs, −20 % dégâts.',
    preview: ['#7a8a9a', '#a0b0c0', '#5a6a7a'],
  },
  {
    id: 'dwarven_armor',
    name: 'Armure naine',
    price: 400,
    extraHearts: 5,
    damageReduction: 0.25,
    startShield: 1,
    regenOnWave: 0,
    desc: 'Forge des montagnes — +5 cœurs, bouclier au départ.',
    preview: ['#8b6914', '#c9a227', '#5a4010'],
  },
  {
    id: 'ebony_guard',
    name: 'Garde d\'ébonite',
    price: 600,
    extraHearts: 6,
    damageReduction: 0.3,
    startShield: 0,
    regenOnWave: 1,
    desc: 'Métal noir — +6 cœurs, soigne 1 cœur entre les vagues.',
    preview: ['#1a1a28', '#2a2a40', '#0a0a14'],
  },
  {
    id: 'dragonbone',
    name: 'Armure en os de dragon',
    price: 900,
    extraHearts: 8,
    damageReduction: 0.35,
    startShield: 1,
    regenOnWave: 2,
    desc: 'Os enchanté — +8 cœurs, régénération entre vagues.',
    preview: ['#e8e0d0', '#c9b8a0', '#8a7a60'],
  },
  {
    id: 'daedric_aegis',
    name: 'Égide daedrique',
    price: 1200,
    extraHearts: 10,
    damageReduction: 0.4,
    startShield: 2,
    regenOnWave: 2,
    desc: 'Protection infernale — +10 cœurs, 2 boucliers, −40 % dégâts.',
    preview: ['#4a1010', '#8b1a1a', '#2a0808'],
  },
];

export const SKINS = [
  {
    id: 'nord_default',
    name: 'Guerrier du Nord',
    price: 0,
    desc: 'Steve nordique — cuir et fer voxel.',
    skinTone: 0xc89664,
    hair: 0x5c4030,
    shirt: 0x4a3828,
    pants: 0x3a3020,
    shoes: 0x3a3028,
    eyes: 0x2266aa,
    overlay: 0x888888,
    glove: 0xc89664,
    sleeve: 0x4a3828,
    weapon: 0x888888,
    barrel: 0x444444,
    bullet: 0xffcc44,
    trail: 0xffee88,
    muzzle: 0xffaa44,
    crosshair: '#ffffff',
    hud: '#00e5ff',
    preview: ['#c89664', '#4a3828', '#888888'],
    character: { head: 'helmet', cloak: false, fur: false, chest: true },
    power: {
      id: 'war_cry',
      name: 'Cri de guerre',
      desc: 'Rugissement nordique — +60 % dégâts pendant 8 s.',
      cooldown: 24,
      duration: 8,
      icon: '⚔',
    },
  },
  {
    id: 'draugr_hunter',
    name: 'Chasseur Draugr',
    price: 120,
    desc: 'Momie voxel des cryptes — peau grise et bandages.',
    skinTone: 0x8a9a7b,
    hair: 0x4a5040,
    shirt: 0x5a4a38,
    pants: 0x3a3028,
    shoes: 0x2a2018,
    eyes: 0x88ccff,
    overlay: 0x5a4a38,
    glove: 0x8a9a7b,
    sleeve: 0x3a3028,
    weapon: 0x5a4a38,
    barrel: 0x3a2a18,
    bullet: 0x88ccff,
    trail: 0xaaddff,
    muzzle: 0x66aaff,
    crosshair: '#88ccff',
    hud: '#4488cc',
    preview: ['#8a9a7b', '#5a4a38', '#88ccff'],
    character: { head: 'draugr', cloak: false, fur: false, chest: false, mummy: true },
    power: {
      id: 'draugr_touch',
      name: 'Toucher du Draugr',
      desc: 'Momie des cryptes — ralentit et brûle les morts-vivants proches.',
      cooldown: 22,
      radius: 11,
      damage: 35,
      slow: 4,
      slowMult: 0.35,
      icon: '💀',
    },
  },
  {
    id: 'frost_wolf',
    name: 'Loup des Glaces',
    price: 200,
    desc: 'Héros givré — fourrure blanche style Minecraft.',
    skinTone: 0xe8d8c8,
    hair: 0xf0f8ff,
    shirt: 0xd8e8f0,
    pants: 0xa8c0d0,
    shoes: 0x88aabb,
    eyes: 0x66bbee,
    overlay: 0xb8d8e8,
    glove: 0xe8d8c8,
    sleeve: 0xa8c0d0,
    weapon: 0xb8d8e8,
    barrel: 0x88aabb,
    bullet: 0xccffff,
    trail: 0xe8ffff,
    muzzle: 0xaaddff,
    crosshair: '#ccffff',
    hud: '#88ddff',
    preview: ['#e8d8c8', '#d8e8f0', '#b8d8e8'],
    character: { head: 'helmet', cloak: false, fur: true, chest: true },
    power: {
      id: 'frost_howl',
      name: 'Hurlement du loup',
      desc: 'Givre primal — fige les ennemis dans un large rayon.',
      cooldown: 26,
      radius: 13,
      slow: 5,
      slowMult: 0.22,
      icon: '❄',
    },
  },
  {
    id: 'daedric_flame',
    name: 'Flamme Daedrique',
    price: 350,
    desc: 'Guerrier infernal — cornes et yeux de lave.',
    skinTone: 0x6a4040,
    hair: 0x1a0808,
    shirt: 0x2a1010,
    pants: 0x1a0808,
    shoes: 0x0a0404,
    eyes: 0xff4400,
    overlay: 0x4a1010,
    glove: 0x6a4040,
    sleeve: 0x1a0808,
    weapon: 0x4a1010,
    barrel: 0x8b1a1a,
    bullet: 0xff4422,
    trail: 0xff8844,
    muzzle: 0xff2200,
    crosshair: '#ff4422',
    hud: '#ff6644',
    preview: ['#6a4040', '#2a1010', '#ff4422'],
    character: { head: 'horned', cloak: false, fur: false, chest: true },
    power: {
      id: 'inferno_nova',
      name: 'Nova infernale',
      desc: 'Explosion daedrique — dégâts de feu en zone.',
      cooldown: 20,
      radius: 9,
      damage: 70,
      icon: '🔥',
    },
  },
  {
    id: 'shadow_assassin',
    name: 'Assassin des Ombres',
    price: 280,
    desc: 'Ninja voxel — capuche noire et yeux violets.',
    skinTone: 0x9a8878,
    hair: 0x1a0a28,
    shirt: 0x1a0a28,
    pants: 0x12061c,
    shoes: 0x0a0410,
    eyes: 0xaa44ff,
    overlay: 0x3a2848,
    hood: 0x1a0a28,
    mask: 0x080410,
    glove: 0x2a1a38,
    sleeve: 0x1a0a28,
    weapon: 0x3a2848,
    barrel: 0x1a1028,
    bullet: 0xaa44ff,
    trail: 0xcc88ff,
    muzzle: 0x8800cc,
    crosshair: '#aa44ff',
    hud: '#aa44ff',
    preview: ['#1a0a28', '#3a2848', '#aa44ff'],
    character: { head: 'hood', cloak: true, fur: false, chest: false },
    power: {
      id: 'shadow_step',
      name: 'Pas de l\'ombre',
      desc: 'Fondu ninja — bond furtif et tirs de l\'ombre renforcés.',
      cooldown: 23,
      dash: 9,
      duration: 6,
      icon: '🌑',
    },
  },
  {
    id: 'golden_hero',
    name: 'Héros Doré',
    price: 450,
    desc: 'Jarl doré — couronne voxel et armure royale.',
    skinTone: 0xd8b878,
    hair: 0x8b6914,
    shirt: 0x8b6914,
    pants: 0x6a5010,
    shoes: 0x5a4008,
    eyes: 0x224488,
    overlay: 0xd4af37,
    glove: 0xd8b878,
    sleeve: 0x8b6914,
    weapon: 0xd4af37,
    barrel: 0xa08020,
    bullet: 0xffdd66,
    trail: 0xffeeaa,
    muzzle: 0xffcc44,
    crosshair: '#ffdd66',
    hud: '#c9a227',
    preview: ['#d8b878', '#d4af37', '#ffdd66'],
    character: { head: 'crown', cloak: false, fur: false, chest: true },
    power: {
      id: 'jarl_blessing',
      name: 'Bénédiction du Jarl',
      desc: 'Lumière royale — soigne et attire la fortune.',
      cooldown: 28,
      heal: 3,
      coins: 40,
      icon: '👑',
    },
  },
  {
    id: 'arcane_lich',
    name: 'Liche Arcanique',
    price: 500,
    desc: 'Mage mort-vivant — crâne voxel et runes vertes.',
    skinTone: 0xd8d0c0,
    hair: 0x1a2820,
    shirt: 0x1a2820,
    pants: 0x101a14,
    shoes: 0x0a100c,
    eyes: 0x44ff88,
    overlay: 0x2a4030,
    glove: 0xd8d0c0,
    sleeve: 0x1a2820,
    weapon: 0x2a4030,
    barrel: 0x1a3020,
    bullet: 0x44ff88,
    trail: 0x88ffaa,
    muzzle: 0x22cc66,
    crosshair: '#44ff88',
    hud: '#44ff88',
    preview: ['#d8d0c0', '#1a2820', '#44ff88'],
    character: { head: 'lich', cloak: true, fur: false, chest: false },
    power: {
      id: 'runic_nova',
      name: 'Nova runique',
      desc: 'Magie nécromantique — onde verte qui frappe et entrave.',
      cooldown: 25,
      radius: 11,
      damage: 50,
      slow: 3.5,
      slowMult: 0.4,
      icon: '☠',
    },
  },
];

export function getSkinPower(skin) {
  return skin?.power ?? SKINS[0].power;
}

export const BOSS_TYPES = [
  {
    id: 'mort_vivant',
    name: 'Seigneur Mort-Vivant',
    scale: 2.0,
    hitRadius: 2.2,
    eyeColor: 0xff2200,
    eyeEmissive: 0xff1100,
    lightColor: 0xff2200,
  },
  {
    id: 'draugr',
    name: 'Draugr Ancien',
    scale: 2.1,
    hitRadius: 2.2,
    eyeColor: 0x44aaff,
    eyeEmissive: 0x2288ff,
    lightColor: 0x4488cc,
  },
  {
    id: 'ice_giant',
    name: 'Géant des Glaces',
    scale: 2.8,
    hitRadius: 3.0,
    eyeColor: 0xaaddff,
    eyeEmissive: 0x66bbee,
    lightColor: 0x88ccff,
  },
  {
    id: 'liche',
    name: 'Liche du Nord',
    scale: 2.0,
    hitRadius: 2.0,
    eyeColor: 0x44ff66,
    eyeEmissive: 0x22cc44,
    lightColor: 0x33aa55,
  },
  {
    id: 'dragon',
    name: 'Dragon Zombie',
    scale: 2.5,
    hitRadius: 3.2,
    eyeColor: 0xffcc00,
    eyeEmissive: 0xff8800,
    lightColor: 0x88aa44,
    quadruped: true,
  },
  {
    id: 'nord_dragon',
    name: 'Verminoth — Fléau du Nord',
    scale: 3.4,
    hitRadius: 3.9,
    eyeColor: 0xff4400,
    eyeEmissive: 0xff2200,
    lightColor: 0xff6600,
    quadruped: true,
    finalBoss: true,
  },
  {
    id: 'shadow_king',
    name: 'Roi des Ombres',
    scale: 2.2,
    hitRadius: 2.3,
    eyeColor: 0xaa44ff,
    eyeEmissive: 0x6600cc,
    lightColor: 0x440088,
  },
];

export const BOSS_NAMES = BOSS_TYPES.map((b) => b.name);

const REGULAR_BOSSES = BOSS_TYPES.filter((b) => !b.finalBoss);

export function getBossType(wave) {
  if (wave === FINAL_DRAGON_WAVE) {
    return BOSS_TYPES.find((b) => b.id === 'nord_dragon') ?? BOSS_TYPES[0];
  }
  return REGULAR_BOSSES[(wave - 1) % REGULAR_BOSSES.length];
}

export function getBossHp(wave, bossId) {
  const base = 40 + wave * 15;
  if (bossId === 'nord_dragon') return Math.floor(base * 42);
  return Math.floor(base * 8);
}

export function getWaveZombieCount(wave) {
  return Math.floor(4 + wave * 2.5);
}

export function getZombieHp(wave, isBoss = false, bossId = null) {
  const base = 40 + wave * 15;
  if (isBoss && bossId === 'nord_dragon') return getBossHp(wave, bossId);
  return isBoss ? base * 8 : base;
}

export function getZombieSpeed(wave, isBoss = false) {
  const base = 2.5 + wave * 0.3;
  return isBoss ? base * 0.7 : base;
}

export function getCoinDrop(wave, isBoss = false) {
  if (isBoss) return 50 + wave * 25 + Math.floor(Math.random() * 30);
  return 5 + wave * 2 + Math.floor(Math.random() * 10);
}

export const HEADSHOT_MULT = 2.2;
export const HEADSHOT_HEIGHT = 1.35;

export const ZOMBIE_TYPES = {
  normal: { id: 'normal', name: 'Zombie', speedMult: 1, hpMult: 1, scaleMult: 1, weight: 50 },
  runner: { id: 'runner', name: 'Coureur', speedMult: 1.65, hpMult: 0.55, scaleMult: 0.88, weight: 18, color: 0x994444 },
  tank: { id: 'tank', name: 'Tank', speedMult: 0.52, hpMult: 2.4, scaleMult: 1.28, weight: 14, color: 0x5a5a68 },
  spitter: { id: 'spitter', name: 'Cracheur', speedMult: 0.78, hpMult: 0.75, scaleMult: 1, weight: 10, ranged: true, range: 15, color: 0x66aa44 },
  exploder: { id: 'exploder', name: 'Explosif', speedMult: 1.15, hpMult: 0.65, scaleMult: 0.95, weight: 8, explodeRadius: 3.8, explodeDamage: 3, color: 0xcc6622 },
  draugr: { id: 'draugr', name: 'Draugr', speedMult: 0.88, hpMult: 1.25, scaleMult: 1.05, weight: 14, color: 0x6a5a48, minWave: 1 },
};

export function pickZombieType(wave) {
  const pool = [];
  for (const t of Object.values(ZOMBIE_TYPES)) {
    if (t.minWave && wave < t.minWave) continue;
    const w = t.weight + (t.id !== 'normal' ? wave * 0.4 : 0);
    for (let i = 0; i < Math.round(w); i++) pool.push(t);
  }
  return pool[Math.floor(Math.random() * pool.length)] ?? ZOMBIE_TYPES.normal;
}

export const WAVE_MODIFIERS = [
  { id: 'none', name: 'Ordinaire', desc: 'Aucun effet spécial.', fog: 0.011, speedMult: 1, spawnMult: 1, elite: false },
  { id: 'fog', name: 'Brouillard', desc: 'Visibilité réduite.', fog: 0.028, speedMult: 1, spawnMult: 1, elite: false },
  { id: 'night', name: 'Nuit noire', desc: 'Lumière tamisée.', fog: 0.018, speedMult: 1.05, spawnMult: 1, elite: false, dark: true },
  { id: 'rush', name: 'Horde rapide', desc: 'Zombies plus rapides.', fog: 0.013, speedMult: 1.35, spawnMult: 1, elite: false },
  { id: 'double', name: 'Double vague', desc: 'Deux fois plus de zombies.', fog: 0.014, speedMult: 1, spawnMult: 2, elite: false },
  { id: 'elite', name: 'Vague d\'élite', desc: 'Zombies plus résistants.', fog: 0.015, speedMult: 1.1, spawnMult: 1, elite: true },
];

export function getWaveModifier(wave) {
  if (wave <= 1) return WAVE_MODIFIERS[0];
  const idx = (wave - 2) % (WAVE_MODIFIERS.length - 1) + 1;
  return WAVE_MODIFIERS[idx];
}

export const ARENAS = [
  {
    id: 'snow_plaza',
    name: 'Place Enneigée',
    desc: 'Place gelée — sapins, glace et neige.',
    theme: 'snow',
    floor: 0x9ab0c0,
    floorAccent: 0xb8d0e8,
    wall: 0xa8c0d8,
    pillar: 0x88a8c0,
    rock: 0xa0c8e8,
    ruin: 0x7a98b0,
    bg: 0xb8d4f0,
    fog: 0xc8e0f8,
    fogDensity: 0.007,
    fillLight: 0xd8eeff,
    sunTint: 0xfff4e8,
    ambientTint: 0xc0d8f0,
    hemiSky: 0xe0f0ff,
    hemiGround: 0x8098a8,
    snow: true,
    cornerStyle: 'ice',
    obstacles: [
      { type: 'rock', x: -8, z: -6, sx: 2.2, sy: 1.4, sz: 2, color: 0xb0d8f8 },
      { type: 'rock', x: 10, z: 5, sx: 1.8, sy: 1.2, sz: 1.6, color: 0xa8d0f0 },
      { type: 'pillar', x: 0, z: -12, r: 0.9, h: 3.5 },
      { type: 'ruin', x: -12, z: 10, sx: 3, sy: 2, sz: 2.5 },
    ],
    decorations: [
      { type: 'tree', x: -16, z: -14, scale: 1.1 },
      { type: 'tree', x: 16, z: -12, scale: 0.9 },
      { type: 'tree', x: -14, z: 14, scale: 1 },
      { type: 'tree', x: 15, z: 16, scale: 1.15 },
      { type: 'ice_patch', x: -5, z: 5, sx: 6, sz: 4 },
      { type: 'ice_patch', x: 8, z: -8, sx: 5, sz: 5 },
      { type: 'snow_drift', x: 9, z: 7, sx: 8, sz: 6 },
      { type: 'banner', x: 0, z: -18, color: 0x4488cc },
    ],
  },
  {
    id: 'crypt',
    name: 'Crypte Nordique',
    desc: 'Sarcophages, runes violettes — obscurité.',
    theme: 'crypt',
    floor: 0x2a2838,
    floorAccent: 0x3a3850,
    wall: 0x3a3848,
    pillar: 0x4a4860,
    rock: 0x5a5068,
    ruin: 0x3a3048,
    bg: 0x1a1828,
    fog: 0x2a2840,
    fogDensity: 0.014,
    fillLight: 0x8866cc,
    sunTint: 0x9988bb,
    ambientTint: 0x3a2850,
    hemiSky: 0x4a3868,
    hemiGround: 0x1a1028,
    snow: false,
    dark: true,
    cornerStyle: 'crypt',
    obstacles: [
      { type: 'pillar', x: -6, z: 0, r: 0.7, h: 4 },
      { type: 'pillar', x: 6, z: 0, r: 0.7, h: 4 },
      { type: 'pillar', x: 0, z: -6, r: 0.7, h: 4 },
      { type: 'pillar', x: 0, z: 6, r: 0.7, h: 4 },
      { type: 'ruin', x: 0, z: 8, sx: 4, sy: 2.5, sz: 2 },
      { type: 'rock', x: -10, z: -10, sx: 2.5, sy: 1.5, sz: 2 },
    ],
    decorations: [
      { type: 'gravestone', x: -10, z: 4 },
      { type: 'gravestone', x: -8, z: 6, rot: 0.3 },
      { type: 'gravestone', x: 10, z: -4 },
      { type: 'gravestone', x: 12, z: -6, rot: -0.2 },
      { type: 'sarcophagus', x: -14, z: -14 },
      { type: 'sarcophagus', x: 14, z: 14, rot: Math.PI },
      { type: 'rune_circle', x: 0, z: 0, r: 4 },
      { type: 'wall_torch', x: -19, z: 0 },
      { type: 'wall_torch', x: 19, z: 0 },
      { type: 'wall_torch', x: 0, z: -19 },
      { type: 'wall_torch', x: 0, z: 19 },
      { type: 'banner', x: 0, z: 0, color: 0x6644aa },
    ],
  },
  {
    id: 'bridge',
    name: 'Pont de Pierre',
    desc: 'Passerelle sur le vide — gouffre sombre.',
    theme: 'bridge',
    floor: 0x1a1820,
    floorAccent: 0x2a2830,
    wall: 0x8a8070,
    pillar: 0x7a7060,
    rock: 0x6a6058,
    ruin: 0x5a5048,
    bg: 0x6a8090,
    fog: 0x8a98a8,
    fogDensity: 0.011,
    fillLight: 0xffe8c0,
    sunTint: 0xffd8a0,
    ambientTint: 0x908878,
    hemiSky: 0xc0d0e0,
    hemiGround: 0x3a3028,
    snow: false,
    cornerStyle: 'none',
    bridge: { width: 10, height: 1.2 },
    obstacles: [
      { type: 'ruin', x: -4.5, z: -16, sx: 1.2, sy: 2.2, sz: 3 },
      { type: 'ruin', x: 4.5, z: -16, sx: 1.2, sy: 2.2, sz: 3 },
      { type: 'ruin', x: -4.5, z: 16, sx: 1.2, sy: 2.2, sz: 3 },
      { type: 'ruin', x: 4.5, z: 16, sx: 1.2, sy: 2.2, sz: 3 },
      { type: 'pillar', x: -5, z: -10, r: 0.5, h: 2.5 },
      { type: 'pillar', x: 5, z: -10, r: 0.5, h: 2.5 },
      { type: 'pillar', x: -5, z: 10, r: 0.5, h: 2.5 },
      { type: 'pillar', x: 5, z: 10, r: 0.5, h: 2.5 },
    ],
    decorations: [
      { type: 'bridge_deck', width: 10, height: 1.2 },
      { type: 'bridge_rail', side: -1 },
      { type: 'bridge_rail', side: 1 },
      { type: 'chasm_glow', x: -14, z: 0, sx: 12, sz: 30 },
      { type: 'chasm_glow', x: 14, z: 0, sx: 12, sz: 30 },
      { type: 'banner', x: 0, z: -17, color: 0xcc8844 },
    ],
  },
];

export const GAME_MODES = [
  { id: 'survival', name: 'Survie', desc: 'Vagues infinies — mode classique.' },
  { id: 'boss_rush', name: 'Boss Rush', desc: 'Un boss par vague, pas de sbires.' },
  { id: 'storm', name: 'Tempête', desc: '10 minutes — score maximum.' },
];

export const PVP_REWARD_COINS = 300;
export const PVP_MAX_HEARTS = 10;
export const PVP_SPAWN_A = { x: -14, z: 0, rotY: Math.PI / 2 };
export const PVP_SPAWN_B = { x: 14, z: 0, rotY: -Math.PI / 2 };
export const PVP_RECONNECT_MS = 30000;
export const BRIDGE_DECK_HALF_WIDTH = 5;
export const CAMPAIGN_VICTORY_REWARD = 500;

export const PVP_RULES_OPTIONS = [
  { id: 'normalized', name: 'Équilibré', desc: '10 cœurs, dégâts de base — fair-play.' },
  { id: 'equipped', name: 'Équipement perso', desc: 'Armure, cœurs bonus et améliorations actifs.' },
];

/** Dégâts de base pour validation serveur PVP */
export const PVP_WEAPON_DAMAGE = Object.fromEntries(
  WEAPONS.map((w) => [w.id, w.damage]),
);

export const PERMANENT_UPGRADES = [
  { id: 'damage', name: 'Force', desc: '+5 % dégâts par niveau', maxLevel: 10, baseCost: 120 },
  { id: 'vitality', name: 'Vitalité', desc: '+1 cœur max par niveau', maxLevel: 5, baseCost: 200 },
  { id: 'agility', name: 'Agilité', desc: '+4 % vitesse par niveau', maxLevel: 8, baseCost: 100 },
  { id: 'reload', name: 'Rechargement', desc: '−6 % temps de recharge', maxLevel: 6, baseCost: 150 },
  { id: 'fortune', name: 'Fortune', desc: '+8 % pièces collectées', maxLevel: 8, baseCost: 130 },
];

export const STORM_DURATION = 600;

export const FINAL_DRAGON_WAVE = 20;

