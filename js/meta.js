import { PERMANENT_UPGRADES } from './config.js';
import {
  loadSecureJson, saveSecure, migrateAndSign,
  clampRecordNumbers, validateRunSave, sanitizeHexColor,
} from './storage-integrity.js';

const UPGRADES_KEY = 'nordhollow_upgrades';
const RECORDS_KEY = 'nordhollow_records';
const OPTIONS_KEY = 'nordhollow_options';
const RUN_KEY = 'nordhollow_run';
const TUTORIAL_KEY = 'nordhollow_tutorial_done';
const PROLOGUE_KEY = 'nordhollow_prologue_done';
const COMBAT_MODE_KEY = 'nordhollow_combat_mode';

export const DEFAULT_COMBAT_MODE = 'ranged';

export const DEFAULT_OPTIONS = {
  musicVolume: 0.42,
  sfxVolume: 0.82,
  mouseSensitivity: 1,
  invertY: false,
  crosshairStyle: 'plus',
  crosshairSize: 24,
  crosshairOpacity: 0.85,
  crosshairColor: '',
  screenScale: 0.75,
};

export const SCREEN_SIZE_PRESETS = [
  { scale: 1, label: 'Plein écran (100 %)' },
  { scale: 0.85, label: 'Grand (85 %)' },
  { scale: 0.75, label: 'Moyen (75 %) — recommandé' },
  { scale: 0.65, label: 'Petit (65 %)' },
];

export const CROSSHAIR_STYLES = [
  { id: 'plus', label: 'Croix +' },
  { id: 'cross', label: 'Croix fine' },
  { id: 'dot', label: 'Point' },
  { id: 'circle', label: 'Cercle' },
];

export class OptionsStore {
  constructor() {
    this.data = { ...DEFAULT_OPTIONS };
    try {
      const parsed = loadSecureJson(OPTIONS_KEY, null) ?? JSON.parse(localStorage.getItem(OPTIONS_KEY) ?? 'null');
      if (parsed) {
        this.data = {
          ...DEFAULT_OPTIONS,
          ...parsed,
          crosshairColor: sanitizeHexColor(parsed.crosshairColor, ''),
          musicVolume: Math.max(0, Math.min(1, parsed.musicVolume ?? DEFAULT_OPTIONS.musicVolume)),
          sfxVolume: Math.max(0, Math.min(1, parsed.sfxVolume ?? DEFAULT_OPTIONS.sfxVolume)),
          mouseSensitivity: Math.max(0.2, Math.min(3, parsed.mouseSensitivity ?? DEFAULT_OPTIONS.mouseSensitivity)),
          crosshairSize: Math.max(8, Math.min(64, parsed.crosshairSize ?? DEFAULT_OPTIONS.crosshairSize)),
          crosshairOpacity: Math.max(0.1, Math.min(1, parsed.crosshairOpacity ?? DEFAULT_OPTIONS.crosshairOpacity)),
          screenScale: Math.max(0.5, Math.min(1, parsed.screenScale ?? DEFAULT_OPTIONS.screenScale)),
        };
      }
      this.save();
    } catch { /* ignore */ }
  }

  save() {
    saveSecure(OPTIONS_KEY, this.data);
  }

  get(key) {
    return this.data[key];
  }

  set(key, value) {
    this.data[key] = value;
    this.save();
  }
}

export class UpgradeStore {
  constructor() {
    this.levels = {};
    for (const u of PERMANENT_UPGRADES) this.levels[u.id] = 0;
    try {
      const parsed = loadSecureJson(UPGRADES_KEY, null) ?? JSON.parse(localStorage.getItem(UPGRADES_KEY) ?? 'null');
      if (parsed) {
        for (const u of PERMANENT_UPGRADES) {
          if (parsed[u.id] != null) {
            this.levels[u.id] = Math.max(0, Math.min(u.maxLevel, Math.floor(parsed[u.id])));
          }
        }
      }
      this._save();
    } catch { /* ignore */ }
  }

  _save() {
    saveSecure(UPGRADES_KEY, this.levels);
  }

  getLevel(id) {
    return this.levels[id] ?? 0;
  }

  getCost(upgrade) {
    const lvl = this.getLevel(upgrade.id);
    if (lvl >= upgrade.maxLevel) return null;
    return Math.floor(upgrade.baseCost * (1 + lvl * 0.65));
  }

  buy(id, walletCoins) {
    const upgrade = PERMANENT_UPGRADES.find((u) => u.id === id);
    if (!upgrade) return { ok: false };
    const lvl = this.getLevel(id);
    if (lvl >= upgrade.maxLevel) return { ok: false, reason: 'Niveau max' };
    const cost = this.getCost(upgrade);
    if (walletCoins < cost) return { ok: false, reason: 'Pas assez de pièces' };
    this.levels[id] = lvl + 1;
    this._save();
    return { ok: true, cost };
  }

  rollbackLevel(id) {
    const lvl = this.getLevel(id);
    if (lvl > 0) {
      this.levels[id] = lvl - 1;
      this._save();
    }
  }

  getMultipliers() {
    const dmgLvl = this.getLevel('damage');
    const hpLvl = this.getLevel('vitality');
    const spdLvl = this.getLevel('agility');
    const reloadLvl = this.getLevel('reload');
    const coinLvl = this.getLevel('fortune');
    return {
      damage: 1 + dmgLvl * 0.05,
      maxHeartsBonus: hpLvl,
      speed: 1 + spdLvl * 0.04,
      reload: 1 - reloadLvl * 0.06,
      coins: 1 + coinLvl * 0.08,
    };
  }
}

export class RecordsStore {
  constructor() {
    this.data = {
      bestWave: 0,
      bestKills: 0,
      bestCoins: 0,
      bestScore: 0,
      modes: {
        survival: { bestWave: 0, bestScore: 0 },
        boss_rush: { bestWave: 0, bossKills: 0 },
        storm: { bestScore: 0 },
        pvp: { wins: 0 },
      },
    };
    try {
      const parsed = loadSecureJson(RECORDS_KEY, null) ?? JSON.parse(localStorage.getItem(RECORDS_KEY) ?? 'null');
      if (parsed) {
        const merged = {
          ...this.data,
          ...parsed,
          modes: { ...this.data.modes, ...(parsed.modes ?? {}) },
        };
        this.data = clampRecordNumbers(merged, {
          bestWave: 9999,
          bestKills: 999999,
          bestCoins: 999999,
          bestScore: 99999999,
        });
      }
      this._save();
    } catch { /* ignore */ }
  }

  _save() {
    saveSecure(RECORDS_KEY, this.data);
  }

  update(stats) {
    let changed = false;
    if (stats.wave > this.data.bestWave) { this.data.bestWave = stats.wave; changed = true; }
    if (stats.kills > this.data.bestKills) { this.data.bestKills = stats.kills; changed = true; }
    if (stats.coins > this.data.bestCoins) { this.data.bestCoins = stats.coins; changed = true; }
    if (stats.score > this.data.bestScore) { this.data.bestScore = stats.score; changed = true; }

    const mode = stats.gameMode ?? 'survival';
    if (mode === 'survival') {
      if (stats.wave > (this.data.modes.survival.bestWave ?? 0)) {
        this.data.modes.survival.bestWave = stats.wave;
        changed = true;
      }
      if (stats.score > (this.data.modes.survival.bestScore ?? 0)) {
        this.data.modes.survival.bestScore = stats.score;
        changed = true;
      }
    } else if (mode === 'boss_rush') {
      if (stats.wave > (this.data.modes.boss_rush.bestWave ?? 0)) {
        this.data.modes.boss_rush.bestWave = stats.wave;
        changed = true;
      }
      if ((stats.bossKills ?? 0) > (this.data.modes.boss_rush.bossKills ?? 0)) {
        this.data.modes.boss_rush.bossKills = stats.bossKills;
        changed = true;
      }
    } else if (mode === 'storm') {
      if (stats.score > (this.data.modes.storm.bestScore ?? 0)) {
        this.data.modes.storm.bestScore = stats.score;
        changed = true;
      }
    }

    if (changed) this._save();
    return changed;
  }

  recordPvpWin() {
    this.data.modes.pvp.wins = (this.data.modes.pvp.wins ?? 0) + 1;
    this._save();
    return true;
  }
}

export class RunSaveStore {
  hasRun() {
    return !!localStorage.getItem(RUN_KEY);
  }

  save(data) {
    const safe = validateRunSave(data);
    if (!safe) return;
    saveSecure(RUN_KEY, { ...safe, savedAt: Date.now() });
  }

  load() {
    try {
      const raw = loadSecureJson(RUN_KEY, null) ?? JSON.parse(localStorage.getItem(RUN_KEY) ?? 'null');
      return validateRunSave(raw);
    } catch {
      return null;
    }
  }

  clear() {
    localStorage.removeItem(RUN_KEY);
    localStorage.removeItem(`${RUN_KEY}_sig`);
  }
}

export function isTutorialDone() {
  return localStorage.getItem(TUTORIAL_KEY) === '1';
}

export function markTutorialDone() {
  localStorage.setItem(TUTORIAL_KEY, '1');
}

export function isPrologueDone() {
  return localStorage.getItem(PROLOGUE_KEY) === '1';
}

export function markPrologueDone() {
  localStorage.setItem(PROLOGUE_KEY, '1');
  markTutorialDone();
}

export function getCombatMode() {
  const v = localStorage.getItem(COMBAT_MODE_KEY);
  return v === 'melee' ? 'melee' : 'ranged';
}

export function setCombatMode(mode) {
  localStorage.setItem(COMBAT_MODE_KEY, mode === 'melee' ? 'melee' : 'ranged');
}
