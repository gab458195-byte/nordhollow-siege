/**
 * Cinématique prologue 3D — scène du jeu, guerriers animés manuellement.
 */
import * as THREE from 'three';
import { buildZombieMesh, animateZombieLocomotion } from './zombie-model.js';
import { buildThirdPersonBody, applySkinToBodyParts, resetLimbPose } from './player-model.js';
import { BOSS_TYPES, SKINS } from './config.js';
import { audio } from './audio.js';

const SCENES = [
  { id: 'burn', duration: 5, subtitle: 'Verminoth, le dragon du Nord, crache sa fureur sur le royaume…' },
  { id: 'flee', duration: 3.5, subtitle: 'Les villageois fuient dans la fumée et les cendres.' },
  { id: 'black', duration: 0.8, subtitle: '' },
  { id: 'warriors', duration: 9, subtitle: 'Les guerriers du Jarl chargent Verminoth… un à un, ils tombent sous ses flammes.' },
  { id: 'destiny', duration: 4, subtitle: 'Toi seul pourra le battre.' },
];

const FALLBACK_SKIN = SKINS[0];

const WARRIOR_SKINS = [
  SKINS.find((s) => s.id === 'nord_default'),
  SKINS.find((s) => s.id === 'frost_wolf'),
  SKINS.find((s) => s.id === 'daedric_flame'),
  SKINS.find((s) => s.id === 'draugr_hunter'),
].filter(Boolean);

const VILLAGER_SKINS = [
  SKINS.find((s) => s.id === 'shadow_assassin'),
  SKINS.find((s) => s.id === 'frost_wolf'),
  SKINS.find((s) => s.id === 'draugr_hunter'),
].filter(Boolean);

if (WARRIOR_SKINS.length === 0) WARRIOR_SKINS.push(FALLBACK_SKIN);
if (VILLAGER_SKINS.length === 0) VILLAGER_SKINS.push(FALLBACK_SKIN);

const MAX_FIRE_PARTICLES = 24;
const MAX_VILLAGERS = 3;
const MAX_DT = 0.05;

function clampDt(dt) {
  if (!Number.isFinite(dt) || dt <= 0) return 0;
  return Math.min(dt, MAX_DT);
}

function safeCall(fn, label = 'prologue') {
  try {
    fn();
  } catch (err) {
    console.warn(`[${label}]`, err);
  }
}

function disposeGroupMeshes(group, { skipMaterials = [] } = {}) {
  if (!group) return;
  group.traverse((o) => {
    if (!o.isMesh) return;
    if (o.geometry && o.geometry !== group.__sharedGeom) {
      safeCall(() => o.geometry.dispose(), 'prologue-dispose');
    }
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of mats) {
      if (!m || skipMaterials.includes(m)) continue;
      safeCall(() => m.dispose(), 'prologue-dispose');
    }
  });
}

function easeOut(t) {
  return 1 - (1 - t) ** 2;
}

function easeInOut(t) {
  return t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
}

function setGroupVisible(group, visible) {
  if (!group) return;
  group.visible = visible;
  group.traverse((o) => { o.visible = visible; });
}

function forceShow(group) {
  if (!group) return;
  group.visible = true;
  group.traverse((o) => { o.visible = true; });
}

/** Animation jambes/bras — ne dépend pas de animateMinecraftWalk. */
function tickWarriorLimbs(parts, phase, sprint = true) {
  if (!parts?.legL || !parts?.legR) return;
  const f = sprint ? 8.5 : 5.5;
  const amp = sprint ? 0.7 : 0.45;
  const s = Math.sin(phase * f);
  const c = Math.sin(phase * f + Math.PI);
  parts.legL.rotation.x = s * amp;
  parts.legR.rotation.x = c * amp;
  if (parts.calfL) parts.calfL.rotation.x = Math.max(0, s) * 0.48;
  if (parts.calfR) parts.calfR.rotation.x = Math.max(0, c) * 0.48;
  if (parts.armL) parts.armL.rotation.x = -0.4 - c * amp * 0.7;
  if (parts.armR) parts.armR.rotation.x = -0.4 - s * amp * 0.7;
  if (parts.body) {
    parts.body.rotation.x = sprint ? 0.06 : 0.03;
    parts.body.rotation.z = Math.sin(phase * f * 0.5) * 0.04;
  }
}

function tickWarriorReady(parts, phase) {
  tickWarriorLimbs(parts, phase, false);
  if (parts?.armL) parts.armL.rotation.x = -1.05 + Math.sin(phase * 0.8) * 0.1;
  if (parts?.armR) parts.armR.rotation.x = -1.0 + Math.sin(phase * 0.8 + 0.5) * 0.1;
}

function tickWarriorDeath(parts, t) {
  if (!parts) return;
  const fall = Math.min(1, t * 2.5);
  if (parts.armL) parts.armL.rotation.x = -0.3 - fall * 1.5;
  if (parts.armR) parts.armR.rotation.x = -0.2 - fall * 1.2;
  if (parts.legL) parts.legL.rotation.x = fall * 0.4;
  if (parts.legR) parts.legR.rotation.x = -fall * 0.3;
  if (parts.head) parts.head.rotation.x = fall * 0.35;
}

class FireParticlePool {
  constructor(parent) {
    this.parent = parent;
    this.active = [];
    this.pool = [];
    this.geom = new THREE.SphereGeometry(0.14, 5, 4);
    this.matHot = new THREE.MeshBasicMaterial({ color: 0xff6622, transparent: true, opacity: 0.9, depthWrite: false });
    this.matCore = new THREE.MeshBasicMaterial({ color: 0xffff88, transparent: true, opacity: 0.9, depthWrite: false });
  }

  spawn(x, y, z, count, dirZ = -1) {
    if (!this.parent?.parent) return;
    const n = Math.min(count, MAX_FIRE_PARTICLES - this.active.length);
    for (let i = 0; i < n; i++) {
      let mesh = this.pool.pop();
      if (!mesh) mesh = new THREE.Mesh(this.geom, i % 3 === 0 ? this.matCore : this.matHot);
      else mesh.material = i % 3 === 0 ? this.matCore : this.matHot;
      mesh.visible = true;
      mesh.position.set(x, y, z);
      mesh.scale.setScalar(0.7 + Math.random() * 0.5);
      this.parent.add(mesh);
      this.active.push({
        mesh,
        vel: new THREE.Vector3((Math.random() - 0.5) * 2, (Math.random() - 0.05) * 1.6, dirZ * (2.2 + Math.random() * 3)),
        life: 0.4 + Math.random() * 0.25,
      });
    }
  }

  update(dt) {
    for (let i = this.active.length - 1; i >= 0; i--) {
      const p = this.active[i];
      p.life -= dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.vel.y += dt * 1.6;
      p.mesh.material.opacity = Math.max(0, p.life * 2.4);
      if (p.life <= 0) {
        this.parent.remove(p.mesh);
        this.pool.push(p.mesh);
        this.active.splice(i, 1);
      }
    }
  }

  clear() {
    for (const p of this.active) {
      if (p.mesh.parent) this.parent.remove(p.mesh);
      this.pool.push(p.mesh);
    }
    this.active = [];
  }

  dispose() {
    this.clear();
    safeCall(() => this.geom.dispose(), 'prologue-fire');
    safeCall(() => this.matHot.dispose(), 'prologue-fire');
    safeCall(() => this.matCore.dispose(), 'prologue-fire');
  }
}

function makeWarrior(skin, x, z, delay) {
  const built = buildThirdPersonBody();
  applySkinToBodyParts(built.parts, skin ?? FALLBACK_SKIN);
  built.group.position.set(x, 0, z);
  built.group.rotation.y = 0;
  forceShow(built.group);
  return {
    group: built.group,
    parts: built.parts,
    spawnX: x,
    spawnZ: z,
    chargeDelay: delay,
    walkPhase: 0,
    phase: 'ready',
    phaseT: 0,
  };
}

class PrologueCinematic {
  constructor(game) {
    this.game = game;
    this.scene = game.scene;
    this.camera = game.camera;
    this.finished = true;
    this.onComplete = null;
    this._raf = 0;
    this._lastFrame = 0;
    this._restored = false;
    this._paused = false;
    this._onVisibilityChange = this._handleVisibilityChange.bind(this);

    this.sceneIndex = 0;
    this.sceneT = 0;
    this.runners = [];
    this.warriors = [];
    this._visibleScene = '';

    this.root = new THREE.Group();
    this.root.name = 'prologue_cinematic';
    this.scene.add(this.root);

    this._mouthPos = new THREE.Vector3();
    this._camPos = new THREE.Vector3();
    this._camLook = new THREE.Vector3();
    this._camGoalPos = new THREE.Vector3();
    this._camGoalLook = new THREE.Vector3();

    this._saved = {
      cameraParent: null,
      cameraLocalPos: new THREE.Vector3(),
      cameraLocalRot: new THREE.Euler(),
      playerPos: new THREE.Vector3(),
      playerRotY: 0,
      fpVisible: true,
      tpVisible: true,
      weaponVisible: true,
      pickupVisible: [],
      ambIntensity: game.ambient?.intensity ?? 0.82,
      hemiIntensity: game.hemi?.intensity ?? 0.58,
      sunIntensity: game.sun?.intensity ?? 1.15,
      fogDensity: game.scene.fog?.density ?? 0.025,
      bg: game.scene.background?.clone?.() ?? new THREE.Color(0x1a2030),
      pixelRatio: game.renderer.getPixelRatio(),
      shadows: game.renderer.shadowMap.enabled,
      sunCastShadow: game.sun?.castShadow ?? true,
    };

    this._buildDragon();
    this._buildRunners();

    this.fireLight = new THREE.PointLight(0xff6622, 0, 32);
    this.fireLight.position.set(0, 3, 0);
    this.root.add(this.fireLight);
    this.firePool = new FireParticlePool(this.root);

    this._roarCooldown = 0;
    this._fireStreamT = 0;
    this._torchBases = (game.torches ?? []).map((t) => t.base);

    setGroupVisible(this.root, false);
  }

  _buildDragon() {
    const bossType = BOSS_TYPES.find((b) => b.id === 'nord_dragon') ?? BOSS_TYPES[0];
    const built = buildZombieMesh(bossType.scale, true, 'nord_dragon');
    this.dragon = built;
    this.dragon.wings = [];
    this.dragon.jaw = null;
    this.dragon.tail = null;
    this.dragonAnim = { mesh: built.group, limbs: built.limbs, quadruped: true, animPhase: 0, speed: 4, dying: false };
    built.group.position.set(0, 0, 4);
    built.group.rotation.y = Math.PI;
    built.group.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = false;
      if (o.geometry?.type === 'PlaneGeometry') {
        o.userData.wingSide = o.position.x >= 0 ? 1 : -1;
        this.dragon.wings.push(o);
      }
      if (o.geometry?.type === 'ConeGeometry') this.dragon.tail = o;
    });
    for (const child of built.group.children) {
      if (child.type === 'Group' && child.children.length >= 2) {
        this.dragon.jaw = child.children[1];
        break;
      }
    }
    this.root.add(built.group);
  }

  _dragonMouthWorld() {
    if (!this.dragon?.group) return new THREE.Vector3(0, 2.5, 0);
    this._mouthPos.set(0, 2.8, -0.8);
    return this.dragon.group.localToWorld(this._mouthPos);
  }

  _handleVisibilityChange() {
    if (this.finished) return;
    if (document.hidden) {
      this._paused = true;
      this._lastFrame = 0;
    } else {
      this._paused = false;
      this._lastFrame = 0;
    }
  }

  _buildRunners() {
    for (let i = 0; i < MAX_VILLAGERS; i++) {
      const built = buildThirdPersonBody();
      applySkinToBodyParts(built.parts, VILLAGER_SKINS[i] ?? VILLAGER_SKINS[0]);
      built.group.position.set(-6 + i * 3, 0, -6 - i * 0.4);
      this.root.add(built.group);
      this.runners.push({ group: built.group, parts: built.parts, spawnX: built.group.position.x, spawnZ: built.group.position.z, speed: 4 + i * 0.3, walkPhase: 0 });
    }
  }

  _clearWarriors() {
    for (const w of this.warriors) {
      if (w.group?.parent) this.scene.remove(w.group);
      disposeGroupMeshes(w.group);
    }
    this.warriors = [];
  }

  _spawnWarriors() {
    this._clearWarriors();
    const slots = [
      { x: -3.5, z: -12, delay: 0 },
      { x: -1, z: -13, delay: 0.8 },
      { x: 1.2, z: -12.5, delay: 1.6 },
      { x: 3.5, z: -13.5, delay: 2.4 },
    ];
    for (let i = 0; i < slots.length; i++) {
      const s = slots[i];
      const skin = WARRIOR_SKINS[i] ?? WARRIOR_SKINS[0] ?? FALLBACK_SKIN;
      const w = makeWarrior(skin, s.x, s.z, s.delay);
      this.scene.add(w.group);
      this.warriors.push(w);
    }
  }

  _resetWarriorsForScene() {
    for (const w of this.warriors) {
      w.phase = 'ready';
      w.phaseT = 0;
      w.walkPhase = 0;
      resetLimbPose(w.parts);
      w.group.position.set(w.spawnX, 0, w.spawnZ);
      w.group.rotation.set(0, 0, 0);
      forceShow(w.group);
    }
  }

  _snapCamera(x, y, z, lx, ly, lz) {
    this._camPos.set(x, y, z);
    this._camLook.set(lx, ly, lz);
    this._camGoalPos.copy(this._camPos);
    this._camGoalLook.copy(this._camLook);
    this.camera.position.copy(this._camPos);
    this.camera.lookAt(this._camLook);
  }

  _moveCameraGoal(x, y, z, lx, ly, lz) {
    this._camGoalPos.set(x, y, z);
    this._camGoalLook.set(lx, ly, lz);
  }

  _updateCamera(dt) {
    const k = 1 - Math.exp(-dt * 5);
    this._camPos.lerp(this._camGoalPos, k);
    this._camLook.lerp(this._camGoalLook, k);
    this.camera.position.copy(this._camPos);
    this.camera.lookAt(this._camLook);
  }

  _updateDragonAnim(dt, t, { attacking = false, moving = true, breathPower = 0 } = {}) {
    const d = this.dragonAnim;
    if (!d || !this.dragon?.group) return;
    d.animPhase += dt * (moving ? 3.4 : 1.4);
    const baseRotY = Math.PI + Math.sin(t * 0.35) * 0.06;
    const bob = animateZombieLocomotion(d, { moving, attacking, dt });
    this.dragon.group.position.y = bob + Math.sin(t * 1.1) * 0.1;
    this.dragon.group.rotation.y = baseRotY;
    for (const wing of this.dragon.wings) {
      const side = wing.userData.wingSide ?? 1;
      wing.rotation.z = side * (0.55 + Math.sin(t * 4.2 + side) * 0.22);
    }
    if (this.dragon.tail) this.dragon.tail.rotation.x = Math.PI / 2 + 0.3 + Math.sin(t * 2.4) * 0.18;
    if (this.dragon.jaw) this.dragon.jaw.rotation.x = 0.25 + breathPower * 0.55;
  }

  _setSceneVisibility(sceneId) {
    if (this._visibleScene === sceneId) return;
    this._visibleScene = sceneId;
    const showDragon = sceneId === 'burn' || sceneId === 'warriors';
    const showRunners = sceneId === 'flee';
    const showWarriors = sceneId === 'warriors';
    setGroupVisible(this.root, showDragon || showRunners);
    setGroupVisible(this.dragon.group, showDragon);
    for (const r of this.runners) setGroupVisible(r.group, showRunners);
    for (const w of this.warriors) {
      if (showWarriors) forceShow(w.group);
      else setGroupVisible(w.group, false);
    }
    this.fireLight.visible = showDragon;
  }

  _onSceneStart(scene) {
    if (scene.id !== 'black' && scene.id !== 'burn') {
      if (this.game.ambient) this.game.ambient.intensity = this._saved.ambIntensity;
      if (this.game.sun) this.game.sun.intensity = this._saved.sunIntensity;
    }
    if (scene.id === 'burn') {
      this._snapCamera(14, 5.5, 16, 0, 2.5, 0);
      if (this._roarCooldown <= 0) { audio.playDragonRoar(); this._roarCooldown = 2.5; }
    } else if (scene.id === 'flee') {
      this._snapCamera(0, 3.8, 12, 0, 1.6, -8);
      for (const r of this.runners) {
        r.group.position.set(r.spawnX, 0, r.spawnZ);
        r.walkPhase = 0;
      }
    } else if (scene.id === 'warriors') {
      this._spawnWarriors();
      this._resetWarriorsForScene();
      this._snapCamera(6, 3.2, 2, 0, 1.5, -6);
    } else if (scene.id === 'destiny') {
      this._snapCamera(0, 3.2, 10, 0, 2, 2);
    } else if (scene.id === 'black') {
      this._snapCamera(0, 8, 0.01, 0, 0, 0);
    }
    this._visibleScene = '';
    this._setSceneVisibility(scene.id);
  }

  _updateBurn(dt, t, progress) {
    const firePower = easeOut(Math.min(1, progress * 1.3));
    this._updateDragonAnim(dt, t, { moving: true, attacking: firePower > 0.35, breathPower: firePower });
    this.fireLight.intensity = 5 * firePower;
    this._fireStreamT += dt;
    if (this._fireStreamT > 0.08 && firePower > 0.2) {
      this._fireStreamT = 0;
      const mouth = this._dragonMouthWorld();
      this.firePool.spawn(mouth.x, mouth.y, mouth.z, 3, -1);
    }
    for (const torch of this.game.torches ?? []) torch.base = 0.6 + firePower * 1.8;
    if (this.game.ambient) this.game.ambient.intensity = this._saved.ambIntensity + firePower * 0.35;
    if (this.game.sun) this.game.sun.intensity = this._saved.sunIntensity + firePower * 0.4;
    this._moveCameraGoal(14 + Math.sin(t * 0.22) * 0.8, 5.5, 16, 0, 2.5, 0);
  }

  _updateFlee(dt, t) {
    for (const r of this.runners) {
      r.walkPhase += dt * 10;
      r.group.position.z -= r.speed * dt;
      tickWarriorLimbs(r.parts, r.walkPhase, true);
      r.group.position.y = Math.abs(Math.sin(r.walkPhase * 2)) * 0.04;
    }
    this._moveCameraGoal(0, 3.8, 12, 0, 1.5, -6 - t * 1.2);
  }

  _updateWarriors(dt, t) {
    this.dragon.group.position.set(0, 0, 4);
    let breathing = false;

    for (const w of this.warriors) {
      if (!w?.group || !w?.parts) continue;
      forceShow(w.group);
      w.walkPhase += dt * (w.phase === 'charge' ? 10 : 6);

      if (w.phase === 'ready') {
        if (t < w.chargeDelay) {
          tickWarriorReady(w.parts, w.walkPhase);
          w.group.position.y = Math.abs(Math.sin(w.walkPhase * 2)) * 0.03;
          continue;
        }
        w.phase = 'charge';
        w.phaseT = 0;
      }

      if (w.phase === 'charge') {
        w.group.position.z += 6 * dt;
        w.group.rotation.set(0, 0, 0);
        tickWarriorLimbs(w.parts, w.walkPhase, true);
        w.group.position.y = Math.abs(Math.sin(w.walkPhase * 2)) * 0.05;

        if (w.group.position.z > 0.5) {
          w.phase = 'hit';
          w.phaseT = 0;
          breathing = true;
          const mouth = this._dragonMouthWorld();
          this.firePool.spawn(mouth.x, mouth.y, mouth.z, 6, -1);
          this.firePool.spawn(w.group.position.x, 1.4, w.group.position.z, 4, -1);
          if (this._roarCooldown <= 0) { audio.playDragonRoar(); this._roarCooldown = 1.8; }
        }
      } else if (w.phase === 'hit') {
        breathing = true;
        w.phaseT += dt;
        tickWarriorDeath(w.parts, w.phaseT);
        w.group.rotation.x = Math.min(Math.PI / 2, w.phaseT * 3);
        w.group.position.y = Math.max(0.1, 0.45 - w.phaseT);
        if (w.phaseT > 0.55) w.phase = 'dead';
      } else if (w.phase === 'dead') {
        tickWarriorDeath(w.parts, 1);
        w.group.rotation.x = Math.PI / 2;
        w.group.position.y = 0.1;
      }
    }

    const breath = breathing ? 0.8 : 0.15;
    this._updateDragonAnim(dt, t, { moving: !breathing, attacking: breathing, breathPower: breath });
    this.fireLight.intensity = 3 + breath * 5;
    if (breathing) {
      this._fireStreamT += dt;
      if (this._fireStreamT > 0.09) {
        this._fireStreamT = 0;
        const mouth = this._dragonMouthWorld();
        this.firePool.spawn(mouth.x, mouth.y, mouth.z, 2, -1);
      }
    }
    this._moveCameraGoal(6 + Math.sin(t * 0.25) * 0.4, 3.2, 2 + Math.sin(t * 0.15) * 0.3, 0, 1.4, -4);
  }

  _updateDestiny(dt, t) {
    const orbit = t * 0.35;
    this._moveCameraGoal(Math.sin(orbit) * 5, 3.4, 10 + Math.cos(orbit), 0, 2.2, 4);
    this._updateDragonAnim(dt, t, { moving: false, breathPower: 0.3 });
  }

  _updateBlack(dt, t, duration) {
    const fade = easeInOut(Math.min(1, t / Math.max(0.01, duration * 0.85)));
    const overlay = document.getElementById('prologue-cinematic');
    if (overlay) overlay.style.background = `rgba(0,0,0,${fade * 0.95})`;
    if (this.game.ambient) this.game.ambient.intensity = THREE.MathUtils.lerp(this._saved.ambIntensity, 0.03, fade);
    if (this.game.sun) this.game.sun.intensity = THREE.MathUtils.lerp(this._saved.sunIntensity, 0.02, fade);
  }

  _notifySubtitle(text) {
    const el = document.getElementById('prologue-cinematic-sub');
    if (el) el.textContent = text || '';
  }

  _tick = (now) => {
    if (this.finished) return;

    if (this._paused || document.hidden) {
      this._lastFrame = 0;
      this._raf = requestAnimationFrame(this._tick);
      return;
    }

    if (!this._lastFrame) this._lastFrame = now;
    const dt = clampDt((now - this._lastFrame) / 1000);
    this._lastFrame = now;
    if (dt <= 0) {
      this._raf = requestAnimationFrame(this._tick);
      return;
    }

    try {
      this._roarCooldown = Math.max(0, this._roarCooldown - dt);
      this.sceneT += dt;
      this.firePool.update(dt);

      const sceneIndex = Math.max(0, Math.min(this.sceneIndex, SCENES.length - 1));
      this.sceneIndex = sceneIndex;
      const scene = SCENES[sceneIndex];
      const duration = Math.max(0.01, scene.duration);
      const progress = this.sceneT / duration;
      this._setSceneVisibility(scene.id);

      if (scene.id === 'burn') this._updateBurn(dt, this.sceneT, progress);
      else if (scene.id === 'flee') this._updateFlee(dt, this.sceneT);
      else if (scene.id === 'warriors') this._updateWarriors(dt, this.sceneT);
      else if (scene.id === 'destiny') this._updateDestiny(dt, this.sceneT);
      else if (scene.id === 'black') this._updateBlack(dt, this.sceneT, duration);

      this._updateCamera(dt);

      if (scene.id === 'burn' && this.game.torches) {
        const time = now / 1000;
        for (const tr of this.game.torches) {
          tr.light.intensity = tr.base + Math.sin(time * 5 + tr.phase) * 0.15;
        }
      }

      if (progress >= 1) {
        if (sceneIndex >= SCENES.length - 1) {
          this.finish();
          return;
        }
        this.sceneIndex = sceneIndex + 1;
        this.sceneT = 0;
        this._fireStreamT = 0;
        const overlay = document.getElementById('prologue-cinematic');
        if (overlay && SCENES[this.sceneIndex]?.id !== 'black') overlay.style.background = 'transparent';
        const next = SCENES[this.sceneIndex];
        this._onSceneStart(next);
        this._notifySubtitle(next.subtitle);
      }
    } catch (err) {
      console.error('[prologue-cinematic]', err);
      this.finish();
      return;
    }

    this._raf = requestAnimationFrame(this._tick);
  };

  start(onComplete) {
    if (!this.finished) {
      this.onComplete = null;
      this.finish();
    }

    this.onComplete = onComplete;
    this.finished = false;
    this._restored = false;
    this._paused = false;
    this.sceneIndex = 0;
    this.sceneT = 0;
    this._lastFrame = 0;
    this._roarCooldown = 0;
    this._fireStreamT = 0;

    const g = this.game;
    if (!g?.scene || !g?.camera || !g?.player) {
      this.finish();
      return;
    }

    this._saved.cameraParent = this.camera.parent;
    this._saved.cameraLocalPos.copy(this.camera.position);
    this._saved.cameraLocalRot.copy(this.camera.rotation);
    this._saved.playerPos.copy(g.player.position);
    this._saved.playerRotY = g.player.rotation.y;
    this._saved.fpVisible = g.fpBody?.visible ?? true;
    this._saved.tpVisible = g.tpBody?.visible ?? true;
    this._saved.weaponVisible = g.weaponGroup?.visible ?? true;
    this._saved.pickupVisible = (g.pickups ?? []).map((p) => ({ mesh: p.mesh, visible: p.mesh.visible }));
    for (const p of g.pickups ?? []) p.mesh.visible = false;

    if (g.fpBody) g.fpBody.visible = false;
    if (g.weaponGroup) g.weaponGroup.visible = false;
    if (g.tpBody) g.tpBody.visible = false;
    document.exitPointerLock?.();

    if (this._saved.cameraParent && this.camera.parent === this._saved.cameraParent) {
      this._saved.cameraParent.remove(this.camera);
      this.scene.add(this.camera);
    }

    g.player.position.set(0, 0, 0);
    g.player.rotation.y = 0;
    g.renderer.setPixelRatio(Math.min(this._saved.pixelRatio, 1));
    g.renderer.shadowMap.enabled = false;
    if (g.sun) g.sun.castShadow = false;

    setGroupVisible(this.root, true);
    this._clearWarriors();
    this._onSceneStart(SCENES[0]);
    this._notifySubtitle(SCENES[0].subtitle);

    document.addEventListener('visibilitychange', this._onVisibilityChange);
    cancelAnimationFrame(this._raf);
    this._raf = requestAnimationFrame(this._tick);
  }

  skip() {
    this.finish();
  }

  _restoreGameState() {
    if (this._restored) return;
    this._restored = true;

    const g = this.game;
    if (!g) return;

    this.firePool.clear();
    this._clearWarriors();
    setGroupVisible(this.root, false);

    if (this.camera?.parent === this.scene) {
      this.scene.remove(this.camera);
    }
    if (this._saved.cameraParent && this.camera?.parent !== this._saved.cameraParent) {
      this._saved.cameraParent.add(this.camera);
      this.camera.position.copy(this._saved.cameraLocalPos);
      this.camera.rotation.copy(this._saved.cameraLocalRot);
    }

    if (g.player) {
      g.player.position.copy(this._saved.playerPos);
      g.player.rotation.y = this._saved.playerRotY;
    }
    if (g.fpBody) g.fpBody.visible = this._saved.fpVisible;
    if (g.tpBody) g.tpBody.visible = this._saved.tpVisible;
    if (g.weaponGroup) g.weaponGroup.visible = this._saved.weaponVisible;
    for (const entry of this._saved.pickupVisible) {
      if (entry.mesh) entry.mesh.visible = entry.visible;
    }

    if (g.ambient) g.ambient.intensity = this._saved.ambIntensity;
    if (g.hemi) g.hemi.intensity = this._saved.hemiIntensity;
    if (g.sun) g.sun.intensity = this._saved.sunIntensity;
    if (g.scene?.fog) g.scene.fog.density = this._saved.fogDensity;
    if (g.scene?.background) g.scene.background.copy(this._saved.bg);
    if (g.renderer) {
      g.renderer.setPixelRatio(this._saved.pixelRatio);
      g.renderer.shadowMap.enabled = this._saved.shadows;
    }
    if (g.sun) g.sun.castShadow = this._saved.sunCastShadow;
    for (let i = 0; i < (g.torches ?? []).length; i++) {
      g.torches[i].base = this._torchBases[i] ?? g.torches[i].base;
    }

    g._prologueCinematic = null;
  }

  finish() {
    if (this.finished) return;
    this.finished = true;

    cancelAnimationFrame(this._raf);
    this._raf = 0;
    document.removeEventListener('visibilitychange', this._onVisibilityChange);

    safeCall(() => this._restoreGameState(), 'prologue-restore');

    const cb = this.onComplete;
    this.onComplete = null;

    const overlay = document.getElementById('prologue-cinematic');
    if (overlay) {
      overlay.classList.add('hidden');
      overlay.classList.remove('visible');
      overlay.style.background = 'transparent';
    }
    safeCall(() => cb?.(), 'prologue-callback');
  }

  destroy() {
    this.onComplete = null;
    if (!this.finished) {
      this.finished = true;
      cancelAnimationFrame(this._raf);
      this._raf = 0;
      document.removeEventListener('visibilitychange', this._onVisibilityChange);
      this._restored = false;
      safeCall(() => this._restoreGameState(), 'prologue-restore');
    }
    if (this.root?.parent) this.scene.remove(this.root);
    this.firePool.dispose();
  }
}

let activeCinematic = null;
let skipHandler = null;
let keyHandler = null;

function detachPrologueHandlers() {
  const skipBtn = document.getElementById('prologue-cinematic-skip');
  if (skipHandler && skipBtn) skipBtn.removeEventListener('click', skipHandler);
  if (keyHandler) window.removeEventListener('keydown', keyHandler);
  skipHandler = null;
  keyHandler = null;
  activeCinematic = null;
}

export function stopPrologueCinematic(game) {
  if (game?._prologueCinematic) {
    game._prologueCinematic.onComplete = null;
    game._prologueCinematic.finish();
  }
  if (activeCinematic) {
    activeCinematic.onComplete = null;
    activeCinematic.finish();
  }
  detachPrologueHandlers();
  const overlay = document.getElementById('prologue-cinematic');
  if (overlay) {
    overlay.classList.add('hidden');
    overlay.classList.remove('visible');
    overlay.style.background = 'transparent';
  }
}

export function disposePrologueCinematic(game) {
  stopPrologueCinematic(game);
  if (game?._prologueCinematicCache) {
    game._prologueCinematicCache.destroy();
    game._prologueCinematicCache = null;
  }
}

export function playPrologueCinematic(game, onComplete) {
  const overlay = document.getElementById('prologue-cinematic');
  const subtitleEl = document.getElementById('prologue-cinematic-sub');
  const skipBtn = document.getElementById('prologue-cinematic-skip');

  if (!game?.scene || !game?.camera || !game?.renderer) {
    onComplete?.();
    return Promise.resolve();
  }

  return new Promise((resolve) => {
    const finishAll = () => {
      detachPrologueHandlers();
    };

    const done = () => {
      finishAll();
      onComplete?.();
      resolve();
    };

    if (activeCinematic) {
      activeCinematic.onComplete = null;
      activeCinematic.finish();
    }

    try {
      if (!game._prologueCinematicCache) {
        game._prologueCinematicCache = new PrologueCinematic(game);
      }
      const cinematic = game._prologueCinematicCache;
      activeCinematic = cinematic;
      game._prologueCinematic = cinematic;

      skipHandler = () => cinematic.skip();
      keyHandler = (e) => {
        if (e.code === 'Escape' || e.code === 'Space') {
          e.preventDefault();
          cinematic.skip();
        }
      };

      if (overlay) {
        overlay.classList.remove('hidden');
        overlay.classList.add('visible');
        overlay.style.background = 'transparent';
      }
      if (subtitleEl) subtitleEl.textContent = SCENES[0].subtitle;

      skipBtn?.addEventListener('click', skipHandler);
      window.addEventListener('keydown', keyHandler);

      cinematic.start(done);
    } catch (err) {
      console.error('[prologue-cinematic]', err);
      finishAll();
      safeCall(() => onComplete?.(), 'prologue-fallback');
      resolve();
    }
  });
}

export function setPrologueSpeechEnabled() {}
