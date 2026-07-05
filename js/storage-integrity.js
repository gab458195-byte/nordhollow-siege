/**
 * Dissuasion anti-triche localStorage — signature FNV + validation au chargement.
 * Sans backend, ce n'est pas une protection absolue, mais bloque la modification naïve.
 */

const INTEGRITY_SALT = 'nh-sec-v3';

function fnv1a(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

export function integrityTag(storageKey, payload) {
  const body = typeof payload === 'string' ? payload : JSON.stringify(payload);
  return fnv1a(`${INTEGRITY_SALT}|${storageKey}|${body}`);
}

export function saveSecure(key, data) {
  const json = typeof data === 'string' ? data : JSON.stringify(data);
  localStorage.setItem(key, json);
  localStorage.setItem(`${key}_sig`, integrityTag(key, json));
}

export function loadSecureRaw(key) {
  const raw = localStorage.getItem(key);
  if (raw == null) return null;
  const sig = localStorage.getItem(`${key}_sig`);
  if (!sig) return { raw, legacy: true };
  if (sig !== integrityTag(key, raw)) return null;
  return { raw, legacy: false };
}

export function loadSecureJson(key, fallback = null) {
  try {
    const loaded = loadSecureRaw(key);
    if (!loaded) return fallback;
    return JSON.parse(loaded.raw);
  } catch {
    return fallback;
  }
}

export function loadSecureNumber(key, fallback = 0, { min = 0, max = 999999 } = {}) {
  try {
    const loaded = loadSecureRaw(key);
    if (!loaded) return fallback;
    const n = parseInt(loaded.raw, 10);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(min, Math.min(max, n));
  } catch {
    return fallback;
  }
}

export function migrateAndSign(key, data) {
  saveSecure(key, data);
  return data;
}

export function sanitizeHexColor(value, fallback = '') {
  if (typeof value !== 'string') return fallback;
  const v = value.trim();
  return /^#[0-9a-fA-F]{3,8}$/.test(v) ? v : fallback;
}

export function clampRecordNumbers(data, caps = {}) {
  if (!data || typeof data !== 'object') return data;
  const out = { ...data };
  for (const [k, max] of Object.entries(caps)) {
    if (out[k] != null && Number.isFinite(out[k])) {
      out[k] = Math.max(0, Math.min(max, Math.floor(out[k])));
    }
  }
  if (out.modes && typeof out.modes === 'object') {
    out.modes = { ...out.modes };
    for (const mode of Object.keys(out.modes)) {
      if (typeof out.modes[mode] === 'object') {
        out.modes[mode] = clampRecordNumbers(out.modes[mode], {
          bestWave: 9999,
          bestScore: 99999999,
          bossKills: 9999,
          wins: 99999,
        });
      }
    }
  }
  return out;
}

export function validateRunSave(data) {
  if (!data || typeof data !== 'object') return null;
  const wave = Math.max(1, Math.min(20, Math.floor(data.wave ?? 1)));
  const coins = Math.max(0, Math.min(50000, Math.floor(data.coins ?? 0)));
  const hearts = Math.max(1, Math.min(30, Math.floor(data.hearts ?? 10)));
  return {
    ...data,
    wave,
    coins,
    hearts,
    savedAt: data.savedAt ?? Date.now(),
  };
}
