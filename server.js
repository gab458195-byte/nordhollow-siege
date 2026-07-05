const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = parseInt(process.env.PORT, 10) || 3458;
const HOST = process.env.HOST || '127.0.0.1';
const DIR = path.resolve(__dirname);
const PVP_REWARD = 300;
const PVP_RECONNECT_MS = 30000;
const PVP_MAX_HEARTS = 10;
const PVP_EQUIPPED_MAX_HEARTS = 25;
const HEADSHOT_MULT = 2.2;
const MAX_WS_BUFFER = 65536;
const MAX_WS_MESSAGE = 8192;
const MAX_MSG_PER_SEC = 40;
const MAX_JOIN_ATTEMPTS = 12;
const JOIN_WINDOW_MS = 60000;
const ARENA_BOUNDS = 55;
const MAX_MOVE_PER_TICK = 4;

const WEAPON_DAMAGE = {
  iron_pistol: 25, rust_pistol: 28, steel_revolver: 42, nord_crossbow: 55,
  frost_enchant: 35, shadow_striker: 38, jarl_pistol: 48, dragon_bane: 52,
  storm_rune: 58, daedric_blaster: 80,
};

const WEAPON_FIRE_RATE = {
  iron_pistol: 350, rust_pistol: 380, steel_revolver: 520, nord_crossbow: 900,
  frost_enchant: 280, shadow_striker: 240, jarl_pistol: 300, dragon_bane: 200,
  storm_rune: 320, daedric_blaster: 450,
};

const ALLOWED_WEAPONS = new Set(Object.keys(WEAPON_DAMAGE));
const ALLOWED_SKINS = new Set([
  'nord_default', 'draugr_hunter', 'frost_wolf', 'daedric_flame',
  'shadow_assassin', 'golden_hero', 'arcane_lich',
]);
const ALLOWED_ARMORS = new Set([
  'leather_tunic', 'iron_mail', 'steel_plate', 'dwarven_armor',
  'ebony_guard', 'dragonbone', 'daedric_aegis',
]);
const ALLOWED_ARENAS = new Set(['snow_plaza', 'crypt', 'bridge']);
const ALLOWED_PVP_RULES = new Set(['normalized', 'equipped']);
const ALLOWED_DEBUFFS = new Set(['slow']);
const ALLOWED_POWERS = new Set([
  'war_cry', 'draugr_touch', 'frost_howl', 'inferno_nova',
  'shadow_step', 'jarl_blessing', 'runic_nova',
]);
const ALLOWED_EXTENSIONS = new Set(['.html', '.js', '.css', '.json', '.png', '.ico', '.svg', '.webp', '.woff2']);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
};

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'SAMEORIGIN',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  'Content-Security-Policy': [
    "default-src 'self'",
    "script-src 'self' https://cdn.jsdelivr.net 'unsafe-inline'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "connect-src 'self' ws: wss:",
    "font-src 'self' data:",
    "object-src 'none'",
    "base-uri 'self'",
    "frame-ancestors 'self'",
  ].join('; '),
};

const rooms = new Map();

function clampNum(v, min, max, fallback) {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function clampInt(v, min, max, fallback) {
  return Math.floor(clampNum(v, min, max, fallback));
}

function safePlayerId() {
  return `p_${crypto.randomBytes(12).toString('hex')}`;
}

function safeRejoinSecret() {
  return crypto.randomBytes(24).toString('hex');
}

function resolvePublicFile(urlPath) {
  const decoded = decodeURIComponent(urlPath.split('?')[0]);
  const normalized = path.normalize(decoded).replace(/^(\.\.[/\\])+/, '');
  const rel = normalized.replace(/^[/\\]+/, '');
  const filePath = path.resolve(DIR, rel === '' || rel === '.' ? 'index.html' : rel);
  const relative = path.relative(DIR, filePath);
  if (relative.startsWith('..') || path.isAbsolute(relative)) return null;
  const ext = path.extname(filePath).toLowerCase();
  if (ext && !ALLOWED_EXTENSIONS.has(ext)) return null;
  return filePath;
}

function decodeWsFrame(buffer) {
  if (buffer.length < 2) return null;
  const opcode = buffer[0] & 0x0f;
  const masked = (buffer[1] & 0x80) !== 0;
  let len = buffer[1] & 0x7f;
  let offset = 2;
  if (len === 126) {
    if (buffer.length < 4) return null;
    len = buffer.readUInt16BE(2);
    offset = 4;
  } else if (len === 127) {
    if (buffer.length < 10) return null;
    len = Number(buffer.readBigUInt64BE(2));
    offset = 10;
  }
  if (!masked) return null;
  if (len > MAX_WS_MESSAGE) return { oversize: true };
  if (buffer.length < offset + 4 + len) return null;
  const masks = buffer.slice(offset, offset + 4);
  offset += 4;
  const data = Buffer.alloc(len);
  for (let i = 0; i < len; i++) data[i] = buffer[offset + i] ^ masks[i % 4];
  return { opcode, data: data.toString('utf8') };
}

function encodeWsFrame(str) {
  const payload = Buffer.from(str);
  const len = payload.length;
  let header;
  if (len < 126) {
    header = Buffer.alloc(2);
    header[0] = 0x81;
    header[1] = len;
  } else if (len < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x81;
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x81;
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }
  return Buffer.concat([header, payload]);
}

function wsSend(socket, obj) {
  if (!socket || socket.destroyed) return;
  try {
    socket.write(encodeWsFrame(JSON.stringify(obj)));
  } catch { /* ignore */ }
}

function allowMessage(ws) {
  const now = Date.now();
  if (!ws._rate) ws._rate = { windowStart: now, count: 0 };
  if (now - ws._rate.windowStart > 1000) {
    ws._rate.windowStart = now;
    ws._rate.count = 0;
  }
  ws._rate.count += 1;
  return ws._rate.count <= MAX_MSG_PER_SEC;
}

function trackJoinAttempt(ws) {
  const now = Date.now();
  if (!ws._joinAttempts) ws._joinAttempts = [];
  ws._joinAttempts = ws._joinAttempts.filter((t) => now - t < JOIN_WINDOW_MS);
  ws._joinAttempts.push(now);
  return ws._joinAttempts.length <= MAX_JOIN_ATTEMPTS;
}

function generateCode() {
  let code;
  do {
    code = String(Math.floor(100000 + Math.random() * 900000));
  } while (rooms.has(code));
  return code;
}

function sanitizeWeaponId(id, fallback = 'iron_pistol') {
  return ALLOWED_WEAPONS.has(id) ? id : fallback;
}

function sanitizeSkinId(id) {
  return ALLOWED_SKINS.has(id) ? id : 'nord_default';
}

function sanitizeArmorId(id) {
  return id && ALLOWED_ARMORS.has(id) ? id : null;
}

function makePlayer(ws, slot, msg) {
  const x = slot === 0 ? -14 : 14;
  const weaponId = sanitizeWeaponId(msg.weaponId);
  const maxHearts = PVP_MAX_HEARTS;
  return {
    ws,
    playerId: ws.playerId,
    rejoinSecret: ws.rejoinSecret,
    name: `Guerrier ${slot + 1}`,
    ready: false,
    combatMode: msg.combatMode === 'melee' ? 'melee' : 'ranged',
    arenaId: ALLOWED_ARENAS.has(msg.arenaId) ? msg.arenaId : 'snow_plaza',
    x,
    z: 0,
    hearts: maxHearts,
    maxHearts,
    damageMult: 1,
    lastAttackAt: 0,
    lastPowerAt: 0,
    lastState: {
      x, z: 0, rotY: 0, camX: 0,
      hearts: maxHearts,
      skinId: sanitizeSkinId(msg.skinId),
      armorId: sanitizeArmorId(msg.armorId),
      weaponId,
    },
    disconnectTimer: null,
    skinId: sanitizeSkinId(msg.skinId),
    armorId: sanitizeArmorId(msg.armorId),
    weaponId,
  };
}

function getRoomPlayers(room) {
  return room.players.filter(Boolean).map((p, i) => ({
    slot: i,
    name: p.name,
    ready: p.ready,
    combatMode: p.combatMode,
    arenaId: p.arenaId,
    connected: !!(p.ws && !p.ws.destroyed),
    skinId: p.lastState?.skinId ?? p.skinId,
    armorId: p.lastState?.armorId ?? p.armorId,
  }));
}

function broadcastRoom(room, exceptWs = null) {
  const payload = {
    type: 'room_update',
    code: room.code,
    pvpRules: room.pvpRules ?? 'normalized',
    players: getRoomPlayers(room),
    canStart: room.players.filter(Boolean).length === 2
      && room.players.every((p) => p && p.ready && p.ws && !p.ws.destroyed),
  };
  for (const p of room.players) {
    if (p?.ws && p.ws !== exceptWs && !p.ws.destroyed) wsSend(p.ws, payload);
  }
}

function validateHit(attackerState, targetState, mode) {
  const ax = attackerState.x ?? 0;
  const az = attackerState.z ?? 0;
  const ay = 1.4;
  const tx = targetState.x ?? 0;
  const ty = 1.35;
  const tz = targetState.z ?? 0;
  const toX = tx - ax;
  const toY = ty - ay;
  const toZ = tz - az;
  const dist = Math.sqrt(toX * toX + toY * toY + toZ * toZ);
  const maxRange = mode === 'melee' ? 6.5 : 45;
  if (dist > maxRange || dist < 0.05) return { ok: false, headshot: false };

  const flatDist = Math.sqrt(toX * toX + toZ * toZ) || 1;
  const facingX = Math.sin(attackerState.rotY ?? 0);
  const facingZ = Math.cos(attackerState.rotY ?? 0);
  const flatDot = (toX * facingX + toZ * facingZ) / flatDist;
  const minDot = mode === 'melee' ? 0.55 : 0.82;
  if (flatDot < minDot) return { ok: false, headshot: false };

  const headshot = mode !== 'melee' && Math.abs(toY) < 0.55 && flatDot > 0.94;
  return { ok: true, headshot };
}

function calcServerDamage(weaponId, mode, room, damageMult) {
  const base = WEAPON_DAMAGE[weaponId] ?? 25;
  let dmg = base;
  if (mode === 'melee') dmg *= 1.45;
  if (room.pvpRules === 'equipped') {
    dmg *= clampNum(damageMult, 1, 1.55, 1);
  }
  return Math.max(1, Math.floor(dmg));
}

function applyPlayerState(ws, msg, room) {
  const me = room?.players[ws.roomSlot];
  if (!me) return null;

  const prev = me.lastState ?? { x: me.x, z: me.z };
  let x = clampNum(msg.x, -ARENA_BOUNDS, ARENA_BOUNDS, prev.x ?? 0);
  let z = clampNum(msg.z, -ARENA_BOUNDS, ARENA_BOUNDS, prev.z ?? 0);
  const dx = x - (prev.x ?? 0);
  const dz = z - (prev.z ?? 0);
  if (Math.sqrt(dx * dx + dz * dz) > MAX_MOVE_PER_TICK) {
    x = prev.x ?? x;
    z = prev.z ?? z;
  }

  const state = {
    x,
    z,
    rotY: clampNum(msg.rotY, -Math.PI * 4, Math.PI * 4, 0),
    camX: clampNum(msg.camX, -1.6, 1.6, 0),
    hearts: me.hearts,
    skinId: sanitizeSkinId(msg.skinId ?? me.skinId),
    armorId: sanitizeArmorId(msg.armorId ?? me.armorId),
    weaponId: sanitizeWeaponId(msg.weaponId ?? me.weaponId, me.weaponId),
  };

  me.x = x;
  me.z = z;
  me.lastState = { ...state };
  me.skinId = state.skinId;
  me.armorId = state.armorId;
  me.weaponId = state.weaponId;
  ws.lastState = { ...state };
  return state;
}

function startMatch(room) {
  room.started = true;
  for (const p of room.players) {
    if (!p) continue;
    p.hearts = p.maxHearts ?? PVP_MAX_HEARTS;
    p.lastState = { ...p.lastState, hearts: p.hearts };
    if (p.ws) p.ws.lastState = { ...p.lastState };
  }
  const payload = {
    type: 'match_start',
    code: room.code,
    arenaId: room.players[0]?.arenaId ?? room.players[1]?.arenaId,
    pvpRules: room.pvpRules ?? 'normalized',
    players: getRoomPlayers(room),
  };
  for (const p of room.players) {
    if (p?.ws && !p.ws.destroyed) wsSend(p.ws, payload);
  }
}

function endMatch(room, winnerSlot, reason = 'elimination') {
  if (room.ended) return;
  room.ended = true;
  for (let slot = 0; slot < room.players.length; slot++) {
    const p = room.players[slot];
    if (!p?.ws || p.ws.destroyed) continue;
    wsSend(p.ws, {
      type: 'match_end',
      winnerSlot,
      reason,
      reward: slot === winnerSlot ? PVP_REWARD : 0,
      serverVerified: true,
    });
  }
  for (const p of room.players) {
    if (p?.disconnectTimer) clearTimeout(p.disconnectTimer);
  }
  setTimeout(() => rooms.delete(room.code), 5000);
}

function clearPlayerSlot(room, idx, reason = 'disconnect') {
  const p = room.players[idx];
  if (!p) return;
  if (p.disconnectTimer) clearTimeout(p.disconnectTimer);
  room.players[idx] = null;
  if (room.started && !room.ended) {
    const otherSlot = idx === 0 ? 1 : 0;
    if (room.players[otherSlot]) endMatch(room, otherSlot, reason);
  } else {
    broadcastRoom(room);
    if (room.players.every((pl) => !pl)) rooms.delete(room.code);
  }
}

function removePlayerFromRoom(ws, immediate = false) {
  const roomCode = ws.roomCode;
  if (!roomCode) return;
  const room = rooms.get(roomCode);
  if (!room) return;
  const idx = room.players.findIndex((p) => p && p.ws === ws);
  if (idx < 0) {
    ws.roomCode = null;
    ws.roomSlot = null;
    return;
  }
  const p = room.players[idx];
  p.ws = null;
  ws.roomCode = null;
  ws.roomSlot = null;

  if (room.started && !room.ended && !immediate) {
    p.disconnectedAt = Date.now();
    p.disconnectTimer = setTimeout(() => {
      if (room.players[idx] === p && !p.ws) clearPlayerSlot(room, idx, 'disconnect');
    }, PVP_RECONNECT_MS);
    return;
  }

  clearPlayerSlot(room, idx, immediate ? 'leave' : 'disconnect');
}

function handleWsMessage(ws, msg) {
  if (!msg || typeof msg.type !== 'string') return;
  if (!allowMessage(ws)) return;

  switch (msg.type) {
    case 'create_room': {
      removePlayerFromRoom(ws, true);
      const code = generateCode();
      const room = {
        code,
        started: false,
        ended: false,
        pvpRules: ALLOWED_PVP_RULES.has(msg.pvpRules) ? msg.pvpRules : 'normalized',
        players: [null, null],
      };
      room.players[0] = makePlayer(ws, 0, msg);
      ws.roomCode = code;
      ws.roomSlot = 0;
      rooms.set(code, room);
      wsSend(ws, { type: 'room_created', code, slot: 0, pvpRules: room.pvpRules });
      broadcastRoom(room, ws);
      break;
    }
    case 'join_room': {
      if (!trackJoinAttempt(ws)) {
        wsSend(ws, { type: 'error', message: 'Trop de tentatives — réessayez plus tard.' });
        break;
      }
      const code = String(msg.code ?? '').trim();
      if (!/^\d{6}$/.test(code)) {
        wsSend(ws, { type: 'error', message: 'Code salon invalide.' });
        break;
      }
      const room = rooms.get(code);
      if (!room || room.ended) {
        wsSend(ws, { type: 'error', message: 'Salon introuvable ou terminé.' });
        break;
      }
      let slot = -1;
      if (!room.started) {
        slot = room.players[0] ? (room.players[1] ? -1 : 1) : 0;
      }
      if (slot < 0) {
        wsSend(ws, { type: 'error', message: 'Salon complet (2 joueurs max).' });
        break;
      }
      removePlayerFromRoom(ws, true);
      room.players[slot] = makePlayer(ws, slot, {
        ...msg,
        arenaId: msg.arenaId ?? room.players[slot === 0 ? 1 : 0]?.arenaId ?? 'snow_plaza',
      });
      ws.roomCode = code;
      ws.roomSlot = slot;
      wsSend(ws, { type: 'room_joined', code, slot, pvpRules: room.pvpRules });
      broadcastRoom(room);
      break;
    }
    case 'rejoin_room': {
      const code = String(msg.code ?? '').trim();
      const slot = clampInt(msg.slot, 0, 1, -1);
      const room = rooms.get(code);
      const p = room?.players[slot];
      const secret = String(msg.rejoinSecret ?? '');
      if (!room || !p || !secret || secret !== p.rejoinSecret) {
        wsSend(ws, { type: 'error', message: 'Réintégration impossible.' });
        break;
      }
      if (Date.now() - (p.disconnectedAt ?? 0) > PVP_RECONNECT_MS) {
        wsSend(ws, { type: 'error', message: 'Délai de reconnexion expiré.' });
        break;
      }
      if (p.disconnectTimer) clearTimeout(p.disconnectTimer);
      p.ws = ws;
      p.disconnectedAt = null;
      ws.roomCode = code;
      ws.roomSlot = slot;
      ws.rejoinSecret = p.rejoinSecret;
      ws.lastState = { ...p.lastState };
      wsSend(ws, {
        type: 'rejoined',
        code,
        slot,
        hearts: p.hearts,
        pvpRules: room.pvpRules,
      });
      if (room.started && !room.ended) {
        wsSend(ws, {
          type: 'match_start',
          code,
          arenaId: room.players[0]?.arenaId ?? room.players[1]?.arenaId,
          pvpRules: room.pvpRules,
          players: getRoomPlayers(room),
          rejoin: true,
        });
      } else {
        broadcastRoom(room);
      }
      break;
    }
    case 'ready': {
      const room = rooms.get(ws.roomCode);
      if (!room || room.started) break;
      const p = room.players[ws.roomSlot];
      if (!p) break;
      p.ready = !!msg.ready;
      if (msg.combatMode === 'melee' || msg.combatMode === 'ranged') p.combatMode = msg.combatMode;
      if (ALLOWED_PVP_RULES.has(msg.pvpRules)) room.pvpRules = msg.pvpRules;
      if (room.pvpRules === 'equipped') {
        p.maxHearts = clampInt(msg.maxHearts, PVP_MAX_HEARTS, PVP_EQUIPPED_MAX_HEARTS, PVP_MAX_HEARTS);
        p.hearts = p.maxHearts;
        p.damageMult = clampNum(msg.damageMult, 1, 1.55, 1);
      } else {
        p.maxHearts = PVP_MAX_HEARTS;
        p.hearts = PVP_MAX_HEARTS;
        p.damageMult = 1;
      }
      p.lastState = { ...p.lastState, hearts: p.hearts };
      broadcastRoom(room);
      if (room.players.filter(Boolean).length === 2
        && room.players.every((pl) => pl && pl.ready && pl.ws && !pl.ws.destroyed)) {
        startMatch(room);
      }
      break;
    }
    case 'state': {
      const room = rooms.get(ws.roomCode);
      if (!room) break;
      const state = applyPlayerState(ws, msg, room);
      if (!state) break;
      if (!room.started || room.ended) break;
      const other = room.players[ws.roomSlot === 0 ? 1 : 0];
      if (other?.ws && !other.ws.destroyed) {
        wsSend(other.ws, { type: 'peer_state', slot: ws.roomSlot, ...state });
      }
      break;
    }
    case 'attack': {
      const room = rooms.get(ws.roomCode);
      if (!room?.started || room.ended) break;
      const attacker = room.players[ws.roomSlot];
      const targetSlot = ws.roomSlot === 0 ? 1 : 0;
      const target = room.players[targetSlot];
      if (!attacker || !target) break;

      const mode = msg.mode === 'melee' ? 'melee' : 'ranged';
      const attackerState = attacker.lastState ?? { x: attacker.x, z: attacker.z, rotY: 0 };
      const targetState = target.lastState ?? { x: target.x, z: target.z };
      const weaponId = sanitizeWeaponId(attackerState.weaponId, attacker.weaponId);
      const fireRate = mode === 'melee' ? 400 : (WEAPON_FIRE_RATE[weaponId] ?? 350);
      const now = Date.now();
      if (now - (attacker.lastAttackAt ?? 0) < fireRate * 0.82) break;
      attacker.lastAttackAt = now;

      const hit = validateHit(attackerState, targetState, mode);
      if (!hit.ok) break;

      let damage = calcServerDamage(weaponId, mode, room, attacker.damageMult);
      if (hit.headshot) damage = Math.floor(damage * HEADSHOT_MULT);
      target.hearts = Math.max(0, target.hearts - damage);
      const authState = { ...targetState, hearts: target.hearts };
      target.lastState = authState;
      if (target.ws) target.ws.lastState = { ...target.ws.lastState, hearts: target.hearts };

      if (target.ws && !target.ws.destroyed) {
        wsSend(target.ws, {
          type: 'damage',
          amount: damage,
          hearts: target.hearts,
          headshot: hit.headshot,
          fromSlot: ws.roomSlot,
        });
      }
      if (!ws.destroyed) {
        wsSend(ws, { type: 'peer_attack', slot: ws.roomSlot, headshot: hit.headshot });
      }
      if (target.hearts <= 0) endMatch(room, ws.roomSlot);
      break;
    }
    case 'pvp_debuff': {
      const room = rooms.get(ws.roomCode);
      if (!room?.started || room.ended) break;
      if (!ALLOWED_DEBUFFS.has(msg.effect)) break;
      const duration = clampNum(msg.duration, 0.5, 8, 2);
      const other = room.players[ws.roomSlot === 0 ? 1 : 0];
      if (other?.ws && !other.ws.destroyed) {
        wsSend(other.ws, { type: 'pvp_debuff', effect: msg.effect, duration });
      }
      break;
    }
    case 'pvp_power': {
      const room = rooms.get(ws.roomCode);
      if (!room?.started || room.ended) break;
      const powerId = String(msg.powerId ?? '');
      if (!ALLOWED_POWERS.has(powerId)) break;
      const me = room.players[ws.roomSlot];
      const now = Date.now();
      if (now - (me?.lastPowerAt ?? 0) < 3000) break;
      if (me) me.lastPowerAt = now;
      const other = room.players[ws.roomSlot === 0 ? 1 : 0];
      if (other?.ws && !other.ws.destroyed) {
        wsSend(other.ws, { type: 'pvp_power', powerId });
      }
      break;
    }
    case 'leave':
      removePlayerFromRoom(ws, true);
      break;
    default:
      break;
  }
}

function attachWebSocket(socket, req) {
  const key = req.headers['sec-websocket-key'];
  if (!key) {
    socket.destroy();
    return;
  }
  const accept = crypto
    .createHash('sha1')
    .update(key + '258EAFA5-E914-47CA-9554-556070855430')
    .digest('base64');
  socket.write(
    'HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: '
    + accept + '\r\n\r\n',
  );

  socket.playerId = safePlayerId();
  socket.rejoinSecret = safeRejoinSecret();
  socket.roomCode = null;
  socket.roomSlot = null;
  socket.lastState = { x: 0, z: 0, rotY: 0, camX: 0, hearts: PVP_MAX_HEARTS };
  socket._buffer = Buffer.alloc(0);

  wsSend(socket, { type: 'welcome', playerId: socket.playerId, rejoinSecret: socket.rejoinSecret });

  socket.on('data', (chunk) => {
    if (socket._buffer.length + chunk.length > MAX_WS_BUFFER) {
      socket.destroy();
      return;
    }
    socket._buffer = Buffer.concat([socket._buffer, chunk]);
    while (socket._buffer.length > 0) {
      const frame = decodeWsFrame(socket._buffer);
      if (!frame) break;
      if (frame.oversize) {
        socket.destroy();
        return;
      }
      let headerLen = 2;
      const payloadLen = socket._buffer[1] & 0x7f;
      if (payloadLen === 126) headerLen = 4;
      else if (payloadLen === 127) headerLen = 10;
      const totalLen = headerLen + 4 + (payloadLen === 126
        ? socket._buffer.readUInt16BE(2)
        : payloadLen === 127
          ? Number(socket._buffer.readBigUInt64BE(2))
          : payloadLen);
      socket._buffer = socket._buffer.slice(totalLen);
      if (frame.opcode === 8) {
        socket.destroy();
        return;
      }
      if (frame.opcode !== 1) continue;
      try {
        handleWsMessage(socket, JSON.parse(frame.data));
      } catch { /* ignore malformed */ }
    }
  });

  socket.on('close', () => removePlayerFromRoom(socket));
  socket.on('error', () => removePlayerFromRoom(socket));
}

const server = http.createServer((req, res) => {
  const filePath = resolvePublicFile(req.url ?? '/');
  if (!filePath) {
    res.writeHead(403, SECURITY_HEADERS);
    res.end('Forbidden');
    return;
  }
  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404, SECURITY_HEADERS);
      res.end('Not found');
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, {
      ...SECURITY_HEADERS,
      'Content-Type': MIME[ext] || 'application/octet-stream',
    });
    res.end(data);
  });
});

server.on('upgrade', (req, socket, head) => {
  if (req.headers.upgrade?.toLowerCase() !== 'websocket') {
    socket.destroy();
    return;
  }
  if (head.length) socket.unshift(head);
  attachWebSocket(socket, req);
});

server.listen(PORT, HOST, () => {
  console.log(`Nordhollow Siege → http://${HOST}:${PORT}`);
  console.log('PVP WebSocket actif sur le même port.');
  console.log(`Bind: ${HOST} (HOST=0.0.0.0 pour LAN)`);
  console.log('Appuyez sur Ctrl+C pour arrêter.');
});
