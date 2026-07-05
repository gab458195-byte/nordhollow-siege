const RECONNECT_MS = 30000;
const RECONNECT_INTERVAL = 2000;

export class PvpNetwork {
  constructor() {
    this.ws = null;
    this.playerId = null;
    this.rejoinSecret = null;
    this.roomCode = null;
    this.slot = null;
    this.connected = false;
    this.handlers = {};
    this._stateTimer = null;
    this._reconnectTimer = null;
    this._reconnectUntil = 0;
    this._intentionalLeave = false;
    this._lastCreateOpts = null;
  }

  on(event, fn) {
    this.handlers[event] = fn;
  }

  _emit(event, data) {
    this.handlers[event]?.(data);
  }

  connect(resumeId = null) {
    const proto = location.protocol === 'https:' ? 'wss' : 'ws';
    const url = `${proto}://${location.host}`;
    return new Promise((resolve, reject) => {
      try {
        this.ws = new WebSocket(url);
      } catch (err) {
        reject(err);
        return;
      }

      const timeout = setTimeout(() => {
        if (!this.connected) reject(new Error('Délai de connexion dépassé'));
      }, 5000);

      this.ws.onopen = () => {
        clearTimeout(timeout);
        this.connected = true;
        this._stopReconnect();
        this._emit('connected');
        if (this.roomCode != null && this.slot != null && this.rejoinSecret) {
          this._send({
            type: 'rejoin_room',
            code: this.roomCode,
            slot: this.slot,
            rejoinSecret: this.rejoinSecret,
          });
        }
        resolve();
      };

      this.ws.onclose = () => {
        this.connected = false;
        this._stopStateSync();
        this._emit('disconnected');
        if (!this._intentionalLeave && this.roomCode != null) {
          this._scheduleReconnect();
        }
      };

      this.ws.onerror = () => {
        clearTimeout(timeout);
        if (!this.connected) this._emit('error', new Error('Connexion WebSocket impossible'));
      };

      this.ws.onmessage = (ev) => {
        try {
          this._handleMessage(JSON.parse(ev.data));
        } catch { /* ignore */ }
      };
    });
  }

  _scheduleReconnect() {
    if (this._reconnectTimer) return;
    this._reconnectUntil = Date.now() + RECONNECT_MS;
    this._emit('reconnecting', { until: this._reconnectUntil });
    this._reconnectTimer = setInterval(async () => {
      if (Date.now() > this._reconnectUntil) {
        this._stopReconnect();
        this._emit('error', new Error('Reconnexion échouée — délai expiré.'));
        return;
      }
      try {
        await this.connect(this.playerId);
      } catch { /* retry */ }
    }, RECONNECT_INTERVAL);
  }

  _stopReconnect() {
    if (this._reconnectTimer) {
      clearInterval(this._reconnectTimer);
      this._reconnectTimer = null;
    }
  }

  _send(msg) {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
    }
  }

  _handleMessage(msg) {
    switch (msg.type) {
      case 'welcome':
        this.playerId = msg.playerId;
        this.rejoinSecret = msg.rejoinSecret ?? null;
        break;
      case 'room_created':
        this.roomCode = msg.code;
        this.slot = msg.slot;
        this._emit('room', { code: msg.code, slot: msg.slot, pvpRules: msg.pvpRules });
        break;
      case 'room_joined':
        this.roomCode = msg.code;
        this.slot = msg.slot;
        this._emit('room', { code: msg.code, slot: msg.slot, pvpRules: msg.pvpRules });
        break;
      case 'rejoined':
        this.roomCode = msg.code;
        this.slot = msg.slot;
        this._emit('rejoined', msg);
        break;
      case 'room_update':
        this._emit('roomUpdate', msg);
        break;
      case 'match_start':
        this._emit('matchStart', msg);
        break;
      case 'peer_state':
        this._emit('peerState', msg);
        break;
      case 'peer_attack':
        this._emit('peerAttack', msg);
        break;
      case 'damage':
        this._emit('damage', msg);
        break;
      case 'pvp_debuff':
        this._emit('pvpDebuff', msg);
        break;
      case 'pvp_power':
        this._emit('pvpPower', msg);
        break;
      case 'match_end':
        this._stopStateSync();
        this._intentionalLeave = true;
        this._emit('matchEnd', msg);
        break;
      case 'error':
        this._emit('error', new Error(msg.message ?? 'Erreur PVP'));
        break;
      default:
        break;
    }
  }

  createRoom(arenaId, combatMode, pvpRules, extras = {}) {
    this._intentionalLeave = false;
    this._lastCreateOpts = { arenaId, combatMode, pvpRules, ...extras };
    this._send({
      type: 'create_room',
      arenaId,
      combatMode,
      pvpRules,
      skinId: extras.skinId,
      armorId: extras.armorId,
      weaponId: extras.weaponId,
    });
  }

  joinRoom(code, arenaId, combatMode, extras = {}) {
    this._send({
      type: 'join_room',
      code: String(code).trim(),
      arenaId,
      combatMode,
      skinId: extras.skinId,
      armorId: extras.armorId,
      weaponId: extras.weaponId,
    });
  }

  setReady(ready, combatMode, pvpRules, extras = {}) {
    this._send({
      type: 'ready',
      ready: !!ready,
      combatMode,
      pvpRules,
      maxHearts: extras.maxHearts,
      damageMult: extras.damageMult,
    });
  }

  startStateSync(getState) {
    this._stopStateSync();
    this._getState = getState;
    this._stateTimer = setInterval(() => {
      const st = getState?.();
      if (!st) return;
      this._send({ type: 'state', ...st });
    }, 50);
  }

  _stopStateSync() {
    if (this._stateTimer) {
      clearInterval(this._stateTimer);
      this._stateTimer = null;
    }
  }

  sendAttack(data) {
    this._send({ type: 'attack', ...data });
  }

  sendDebuff(effect, duration) {
    this._send({ type: 'pvp_debuff', effect, duration });
  }

  sendPower(powerId) {
    this._send({ type: 'pvp_power', powerId });
  }

  leaveRoom() {
    this._intentionalLeave = true;
    this._stopReconnect();
    this._stopStateSync();
    this._send({ type: 'leave' });
    this.roomCode = null;
    this.slot = null;
  }

  disconnect() {
    this.leaveRoom();
    this.ws?.close();
    this.ws = null;
    this.connected = false;
  }
}

export { RECONNECT_MS };
