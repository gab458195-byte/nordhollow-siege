/**
 * Musique stressante + grognements zombies ambiants (Web Audio API).
 */
export class NordicAudio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.musicGain = null;
    this.sfxGain = null;
    this.droneOsc = null;
    this.tensionOsc = null;
    this.windNode = null;
    this.musicPlaying = false;
    this._melodyTimer = null;
    this._drumTimer = null;
    this._bassTimer = null;
    this._tensionTimer = null;
    this._melodyStep = 0;
    this._lastGroanTime = 0;
    this._drumIntervalMs = 220;
  }

  async init() {
    if (this.ctx) return;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    this.ctx = new Ctx();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.6;
    this.master.connect(this.ctx.destination);

    this.musicGain = this.ctx.createGain();
    this.musicGain.gain.value = 0.42;
    this.musicGain.connect(this.master);

    this.sfxGain = this.ctx.createGain();
    this.sfxGain.gain.value = 0.82;
    this.sfxGain.connect(this.master);
  }

  async resume() {
    await this.init();
    if (this.ctx?.state === 'suspended') await this.ctx.resume();
  }

  startMusic() {
    if (!this.ctx || this.musicPlaying) return;
    this.musicPlaying = true;
    const now = this.ctx.currentTime;

    // Bourdon grave menaçant
    this.droneOsc = this.ctx.createOscillator();
    this.droneOsc.type = 'sawtooth';
    this.droneOsc.frequency.value = 55;
    const droneFilter = this.ctx.createBiquadFilter();
    droneFilter.type = 'lowpass';
    droneFilter.frequency.value = 320;
    const droneGain = this.ctx.createGain();
    droneGain.gain.value = 0.24;
    this.droneOsc.connect(droneFilter);
    droneFilter.connect(droneGain);
    droneGain.connect(this.musicGain);
    this.droneOsc.start(now);

    // Tension aiguë (triton)
    this.tensionOsc = this.ctx.createOscillator();
    this.tensionOsc.type = 'triangle';
    this.tensionOsc.frequency.value = 311.13;
    const tFilter = this.ctx.createBiquadFilter();
    tFilter.type = 'bandpass';
    tFilter.frequency.value = 800;
    tFilter.Q.value = 8;
    const tGain = this.ctx.createGain();
    tGain.gain.value = 0.06;
    this.tensionOsc.connect(tFilter);
    tFilter.connect(tGain);
    tGain.connect(this.musicGain);
    this.tensionOsc.start(now);

    const bufferSize = 2 * this.ctx.sampleRate;
    const noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) data[i] = (Math.random() * 2 - 1) * 0.5;
    this.windNode = this.ctx.createBufferSource();
    this.windNode.buffer = noiseBuffer;
    this.windNode.loop = true;
    const windFilter = this.ctx.createBiquadFilter();
    windFilter.type = 'highpass';
    windFilter.frequency.value = 800;
    const windGain = this.ctx.createGain();
    windGain.gain.value = 0.035;
    this.windNode.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(this.musicGain);
    this.windNode.start(now);

    this._scheduleMelody();
    this._scheduleDrums();
    this._scheduleBassPulse();
    this._scheduleTensionStabs();
  }

  stopMusic() {
    this.musicPlaying = false;
    clearInterval(this._melodyTimer);
    clearInterval(this._drumTimer);
    clearInterval(this._bassTimer);
    clearInterval(this._tensionTimer);
    this._melodyTimer = null;
    this._drumTimer = null;
    this._bassTimer = null;
    this._tensionTimer = null;
    const t = this.ctx?.currentTime ?? 0;
    try {
      this.droneOsc?.stop(t + 0.05);
      this.tensionOsc?.stop(t + 0.05);
      this.windNode?.stop(t + 0.05);
    } catch { /* déjà arrêté */ }
    this.droneOsc = null;
    this.tensionOsc = null;
    this.windNode = null;
  }

  /** Gamme mineure dissonante — stress */
  _stressNotes() {
    return [
      [130.81, 155.56], [146.83, 174.61], [155.56, 185], [164.81, 196],
      [174.61, 207.65], [185, 220], [196, 233.08], [207.65, 246.94],
      [196, 233.08], [185, 220], [174.61, 207.65], [164.81, 196],
    ];
  }

  _staccatoHit(freqRoot, freqFifth, time, duration = 0.22, vol = 0.13) {
    for (const freq of [freqRoot, freqFifth]) {
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, time);
      const f = this.ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.setValueAtTime(2200, time);
      f.frequency.exponentialRampToValueAtTime(300, time + duration);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0, time);
      g.gain.linearRampToValueAtTime(vol, time + 0.008);
      g.gain.exponentialRampToValueAtTime(0.001, time + duration);
      osc.connect(f);
      f.connect(g);
      g.connect(this.musicGain);
      osc.start(time);
      osc.stop(time + duration + 0.02);
    }
  }

  _scheduleMelody() {
    const notes = this._stressNotes();
    const play = () => {
      if (!this.musicPlaying || !this.ctx) return;
      const [root, fifth] = notes[this._melodyStep % notes.length];
      this._staccatoHit(root, fifth, this.ctx.currentTime, 0.2, 0.12);
      this._melodyStep++;
    };
    play();
    this._melodyTimer = setInterval(play, 310);
  }

  _kick(vol = 0.32) {
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(150, t);
    osc.frequency.exponentialRampToValueAtTime(32, t + 0.08);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
    osc.connect(g);
    g.connect(this.musicGain);
    osc.start(t);
    osc.stop(t + 0.17);
  }

  _snare(vol = 0.15) {
    const t = this.ctx.currentTime;
    const len = Math.floor(this.ctx.sampleRate * 0.1);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) ch[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const f = this.ctx.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = 1800;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
    src.connect(f);
    f.connect(g);
    g.connect(this.musicGain);
    src.start(t);
  }

  _hihat(vol = 0.07) {
    const t = this.ctx.currentTime;
    const len = Math.floor(this.ctx.sampleRate * 0.04);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) ch[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const f = this.ctx.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = 7000;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.04);
    src.connect(f);
    f.connect(g);
    g.connect(this.musicGain);
    src.start(t);
  }

  _scheduleDrums(intervalMs = 185) {
    let step = 0;
    if (this._drumTimer) clearInterval(this._drumTimer);
    this._drumTimer = setInterval(() => {
      if (!this.musicPlaying) return;
      this._kick(step % 4 === 0 ? 0.34 : 0.2);
      if (step % 2 === 1) this._snare(0.16);
      this._hihat(0.06 + (step % 2) * 0.03);
      if (step % 4 === 2) setTimeout(() => this._snare(0.09), 80);
      step++;
    }, intervalMs);
  }

  _scheduleBassPulse() {
    const roots = [55, 65.41, 73.42, 82.41, 87.31, 82.41, 73.42, 65.41];
    let i = 0;
    this._bassTimer = setInterval(() => {
      if (!this.musicPlaying || !this.ctx) return;
      const t = this.ctx.currentTime;
      const freq = roots[i % roots.length];
      i++;
      const osc = this.ctx.createOscillator();
      osc.type = 'square';
      osc.frequency.setValueAtTime(freq, t);
      const f = this.ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = 200;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.2, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      osc.connect(f);
      f.connect(g);
      g.connect(this.musicGain);
      osc.start(t);
      osc.stop(t + 0.2);
    }, 370);
  }

  _scheduleTensionStabs() {
    this._tensionTimer = setInterval(() => {
      if (!this.musicPlaying || !this.ctx) return;
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(440 + Math.random() * 80, t);
      const f = this.ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = 1200;
      f.Q.value = 12;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.07, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
      osc.connect(f);
      f.connect(g);
      g.connect(this.musicGain);
      osc.start(t);
      osc.stop(t + 0.4);
    }, 1400);
  }

  _proxVol(proximity, isBoss) {
    const base = isBoss ? 0.5 : 0.32;
    return base + proximity * 0.45;
  }

  _canGroan() {
    const now = performance.now();
    if (now - this._lastGroanTime < 350) return false;
    this._lastGroanTime = now;
    return true;
  }

  /** « Euua » — hurlement sinistre */
  playZombieEuua(isBoss = false, proximity = 0.5) {
    if (!this.ctx || !this._canGroan()) return;
    const t = this.ctx.currentTime;
    const dur = isBoss ? 1.1 : 0.85;
    const vol = this._proxVol(proximity, isBoss);

    const osc1 = this.ctx.createOscillator();
    osc1.type = 'sawtooth';
    osc1.frequency.setValueAtTime(isBoss ? 220 : 280, t);
    osc1.frequency.linearRampToValueAtTime(isBoss ? 480 : 580, t + dur * 0.3);
    osc1.frequency.linearRampToValueAtTime(isBoss ? 350 : 420, t + dur * 0.55);
    osc1.frequency.exponentialRampToValueAtTime(isBoss ? 90 : 120, t + dur);

    const osc2 = this.ctx.createOscillator();
    osc2.type = 'sawtooth';
    osc2.frequency.setValueAtTime(isBoss ? 225 : 285, t);
    osc2.frequency.linearRampToValueAtTime(isBoss ? 490 : 590, t + dur * 0.3);
    osc2.frequency.exponentialRampToValueAtTime(isBoss ? 95 : 125, t + dur);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(400, t);
    filter.frequency.linearRampToValueAtTime(1400, t + dur * 0.35);
    filter.frequency.exponentialRampToValueAtTime(250, t + dur);
    filter.Q.value = 5;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.08);
    g.gain.setValueAtTime(vol * 0.9, t + dur * 0.45);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(g);
    g.connect(this.sfxGain);
    osc1.start(t);
    osc2.start(t);
    osc1.stop(t + dur + 0.05);
    osc2.stop(t + dur + 0.05);

    this._zombieRasp(t + 0.04, dur * 0.9, vol * 0.6, 350, 1200);
    this._zombieSub(t, dur, vol * 0.35, isBoss ? 55 : 70);
  }

  /** « Graa » — grognement de mort-vivant */
  playZombieGraa(isBoss = false, proximity = 0.5) {
    if (!this.ctx || !this._canGroan()) return;
    const t = this.ctx.currentTime;
    const dur = isBoss ? 1.2 : 0.95;
    const vol = this._proxVol(proximity, isBoss);

    const osc = this.ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(isBoss ? 130 : 170, t);
    osc.frequency.exponentialRampToValueAtTime(isBoss ? 45 : 60, t + dur);

    const osc2 = this.ctx.createOscillator();
    osc2.type = 'sawtooth';
    osc2.frequency.setValueAtTime(isBoss ? 135 : 175, t);
    osc2.frequency.exponentialRampToValueAtTime(isBoss ? 50 : 65, t + dur);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1100, t);
    filter.frequency.exponentialRampToValueAtTime(120, t + dur);
    filter.Q.value = 3;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.05);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);

    osc.connect(filter);
    osc2.connect(filter);
    filter.connect(g);
    g.connect(this.sfxGain);
    osc.start(t);
    osc2.start(t);
    osc.stop(t + dur + 0.05);
    osc2.stop(t + dur + 0.05);

    this._zombieRasp(t, dur, vol * 0.7, 150, 600);
    this._zombieSub(t, dur * 0.8, vol * 0.4, isBoss ? 40 : 55);
  }

  _zombieSub(start, dur, vol, freq) {
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, start);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.6, start + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, start);
    g.gain.exponentialRampToValueAtTime(0.001, start + dur);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(start);
    osc.stop(start + dur + 0.05);
  }

  _zombieRasp(start, dur, vol, fLow, fHigh) {
    const len = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const env = 1 - (i / len) * 0.5;
      ch[i] = (Math.random() * 2 - 1) * env;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.setValueAtTime(fHigh, start);
    f.frequency.exponentialRampToValueAtTime(fLow, start + dur);
    f.Q.value = 2;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, start);
    g.gain.exponentialRampToValueAtTime(0.001, start + dur);
    src.connect(f);
    f.connect(g);
    g.connect(this.sfxGain);
    src.start(start);
  }

  playHurt() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;

    const thud = this.ctx.createOscillator();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(140, t);
    thud.frequency.exponentialRampToValueAtTime(55, t + 0.15);
    const thudG = this.ctx.createGain();
    thudG.gain.setValueAtTime(0.4, t);
    thudG.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
    thud.connect(thudG);
    thudG.connect(this.sfxGain);
    thud.start(t);
    thud.stop(t + 0.22);
  }

  setMusicVolume(v) {
    if (this.musicGain) this.musicGain.gain.value = v;
  }

  setSfxVolume(v) {
    if (this.sfxGain) this.sfxGain.gain.value = v;
  }

  setMusicIntensity(intensity) {
    if (!this.musicGain || !this.ctx) return;
    const target = 0.28 + intensity * 0.35;
    this.musicGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.4);

    const ms = Math.max(120, 220 - intensity * 80);
    if (this._drumIntervalMs !== ms) {
      this._drumIntervalMs = ms;
      this._scheduleDrums(ms);
    }
  }

  playWeaponShot(style = 'compact') {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const profiles = {
      compact: { f: 180, f2: 90, dur: 0.08, vol: 0.18 },
      revolver: { f: 120, f2: 60, dur: 0.14, vol: 0.28 },
      longslide: { f: 200, f2: 100, dur: 0.07, vol: 0.2 },
      ornate: { f: 160, f2: 80, dur: 0.1, vol: 0.22 },
      arcane: { f: 440, f2: 880, dur: 0.12, vol: 0.16 },
      crossbow: { f: 80, f2: 40, dur: 0.18, vol: 0.24 },
    };
    const p = profiles[style] ?? profiles.compact;
    for (const freq of [p.f, p.f2]) {
      const osc = this.ctx.createOscillator();
      osc.type = style === 'arcane' ? 'triangle' : 'square';
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.3, t + p.dur);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(p.vol, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + p.dur);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + p.dur + 0.02);
    }
  }

  playMeleeSwing(style = 'compact') {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const vol = style === 'arcane' ? 0.14 : 0.2;
    const noise = this.ctx.createBufferSource();
    const buffer = this.ctx.createBuffer(1, this.ctx.sampleRate * 0.12, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
    }
    noise.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(style === 'longslide' || style === 'crossbow' ? 280 : 420, t);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    noise.connect(filter);
    filter.connect(g);
    g.connect(this.sfxGain);
    noise.start(t);
    noise.stop(t + 0.14);
  }

  playHit(headshot = false) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(headshot ? 880 : 520, t);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(headshot ? 0.15 : 0.1, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.07);
  }

  playPlayerGrunt() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(180, t);
    osc.frequency.exponentialRampToValueAtTime(90, t + 0.12);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.12, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.17);
  }

  playPowerUse(style = 'buff') {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = style === 'nova' ? 'sawtooth' : 'triangle';
    osc.frequency.setValueAtTime(style === 'nova' ? 220 : 440, t);
    osc.frequency.exponentialRampToValueAtTime(style === 'nova' ? 110 : 880, t + 0.25);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.22, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.36);
  }

  playDragonRoar() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(110, t);
    osc.frequency.exponentialRampToValueAtTime(28, t + 1.4);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.35, t + 0.15);
    g.gain.exponentialRampToValueAtTime(0.001, t + 1.5);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    osc.connect(filter);
    filter.connect(g);
    g.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 1.55);
  }
}

export const audio = new NordicAudio();
