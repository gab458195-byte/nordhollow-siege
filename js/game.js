import * as THREE from 'three';
import { buildZombieMesh, animateZombieLocomotion } from './zombie-model.js';
import { buildFirstPersonBody, buildThirdPersonBody, applySkinToBodyParts, applyArmorToBodyParts, animateMinecraftWalk, animatePowerAction, resetLimbPose, getWalkBobOffset } from './player-model.js';
import { buildWeaponVisual, buildMeleeWeaponVisual, applyWeaponVisualColors } from './weapon-model.js';
import {
  MAX_HEARTS, ZOMBIE_DAMAGE, PLAYER_SPEED, SPRINT_MULT, ARENA_SIZE,
  WEAPONS, BOOSTER_TYPES, getBossType,
  getWaveZombieCount, getZombieHp, getZombieSpeed, getCoinDrop,
  HEADSHOT_MULT, HEADSHOT_HEIGHT, pickZombieType, getWaveModifier,
  ARENAS, STORM_DURATION, FINAL_DRAGON_WAVE, getSkinPower,
  INGREDIENT_TYPES, getAlchemyRecipeById,
  PVP_MAX_HEARTS, PVP_SPAWN_A, PVP_SPAWN_B, BRIDGE_DECK_HALF_WIDTH,
  SKINS, ARMORS,
} from './config.js';

function segmentSphereHitT(ax, ay, az, bx, by, bz, cx, cy, cz, radius) {
  const dx = bx - ax;
  const dy = by - ay;
  const dz = bz - az;
  const ox = ax - cx;
  const oy = ay - cy;
  const oz = az - cz;
  const r2 = radius * radius;
  const inside = ox * ox + oy * oy + oz * oz < r2;
  const a = dx * dx + dy * dy + dz * dz;
  if (a < 1e-8) return inside ? 0 : null;

  const b = 2 * (ox * dx + oy * dy + oz * dz);
  const c = ox * ox + oy * oy + oz * oz - r2;
  const disc = b * b - 4 * a * c;
  if (disc < 0) return inside ? 0 : null;

  const sd = Math.sqrt(disc);
  let t = (-b - sd) / (2 * a);
  if (t >= 0 && t <= 1) return t;
  t = (-b + sd) / (2 * a);
  if (t >= 0 && t <= 1) return t;
  return inside ? 0 : null;
}

function segmentWallHitT(ax, az, bx, bz, limit) {
  let tMin = 1;
  const dx = bx - ax;
  const dz = bz - az;
  const axes = [
    { p: ax, d: dx, min: -limit, max: limit },
    { p: az, d: dz, min: -limit, max: limit },
  ];
  for (const { p, d, min, max } of axes) {
    if (Math.abs(d) < 1e-8) {
      if (p < min || p > max) return 0;
      continue;
    }
    let t1 = (min - p) / d;
    let t2 = (max - p) / d;
    if (t1 > t2) [t1, t2] = [t2, t1];
    if (t1 > 0 && t1 < tMin) tMin = t1;
    if (t2 > 0 && t2 < tMin) tMin = t2;
  }
  return tMin < 1 ? tMin : null;
}

function segmentBoxHitT(ax, ay, az, bx, by, bz, box) {
  const { x, z, hx, hz, y0 = 0, y1 = 4 } = box;
  const dx = bx - ax;
  const dy = by - ay;
  const dz = bz - az;
  const xmin = x - hx;
  const xmax = x + hx;
  const zmin = z - hz;
  const zmax = z + hz;
  let tEnter = 0;
  let tExit = 1;
  const tests = [
    [ax, dx, xmin, xmax],
    [ay, dy, y0, y1],
    [az, dz, zmin, zmax],
  ];
  for (const [p, d, min, max] of tests) {
    if (Math.abs(d) < 1e-8) {
      if (p < min || p > max) return null;
      continue;
    }
    const t1 = (min - p) / d;
    const t2 = (max - p) / d;
    const tNear = Math.min(t1, t2);
    const tFar = Math.max(t1, t2);
    tEnter = Math.max(tEnter, tNear);
    tExit = Math.min(tExit, tFar);
    if (tEnter > tExit) return null;
  }
  return tEnter >= 0 && tEnter <= 1 ? tEnter : null;
}

export class Game {
  constructor(container, callbacks) {
    this.cb = callbacks;
    this.state = 'menu';
    this.wave = 1;
    this.coins = 0;
    this.score = 0;
    this.coinsCollected = 0;
    this.hearts = MAX_HEARTS;
    this.kills = 0;
    this.bossKills = 0;

    this.keys = {};
    this.mouseDown = false;
    this.canShoot = true;
    this.meleeCooldownUntil = 0;
    this.reloading = false;
    this.ammo = 12;
    this.maxAmmo = 12;

    this.activeBoosters = {};
    this.shieldHits = 0;

    this.zombies = [];
    this.pickups = [];
    this.ingredientBag = {};
    this.bullets = [];
    this.boss = null;
    this.zombiesRemaining = 0;
    this.waveActive = false;
    this.bossSpawned = false;

    this.gameMode = 'survival';
    this.arenaId = ARENAS[0].id;
    this.upgradeMult = { damage: 1, maxHeartsBonus: 0, speed: 1, reload: 1, coins: 1 };
    this.options = { mouseSensitivity: 1, invertY: false };
    this.container = null;
    this.waveModifier = null;
    this.stormTimeLeft = 0;
    this.arenaMeshes = [];
    this.obstacleBoxes = [];
    this.torches = [];
    this.sun = null;
    this.cameraShake = 0;
    this.shakeX = 0;
    this.shakeY = 0;
    this.cameraEyeHeight = 1.7;
    this.cameraBobY = 0;
    this.weaponViewScale = 0.74;
    this.weaponViewOffset = { x: 0.3, y: -0.22, z: -0.1 };
    this._weaponViewOffsetRanged = { x: 0.3, y: -0.22, z: -0.1 };
    this._weaponViewOffsetMelee = { x: 0.26, y: -0.26, z: -0.02 };
    this.weaponRecoilZ = 0;
    this.weaponSwingX = 0;
    this.combatMode = 'ranged';
    this.hitParticles = [];
    this.projectiles = [];
    this._saveTimer = 0;
    this._musicIntensityTimer = 0;
    this._zombieScratch = [];
    this._tmpV1 = new THREE.Vector3();
    this._tmpV2 = new THREE.Vector3();
    this._tmpV3 = new THREE.Vector3();
    this._moveDir = new THREE.Vector3();
    this._aimNdc = new THREE.Vector2(0, 0);
    this._raycaster = new THREE.Raycaster();
    this._wasMoving = false;
    this._powerFlashTimer = 0;
    this.powerFx = [];
    this._powerCastPitch = 0;
    this._powerCastTimer = 0;
    this._playerPowerPose = null;
    this._opponentPowerPose = null;

    this.pvpSlot = 0;
    this.pvpNetwork = null;
    this.pvpOpponent = null;
    this.pvpOpponentParts = null;
    this.pvpPeerState = null;
    this.pvpOpponentHearts = PVP_MAX_HEARTS;
    this.pvpEnded = false;
    this._pvpStateTimer = 0;
    this.pvpRules = 'normalized';
    this.pvpPeerSlowUntil = 0;
    this.campaignVictoryPending = false;
    this.endlessMode = false;

    this.clock = new THREE.Clock();
    this._initScene(container);
    this._initInput();
    this._buildArena(this.arenaId);
    this._createWeaponModel();
    this._createPlayerBody();
    this.currentSkin = null;
    this.skinBulletColor = 0xffcc44;
    this.skinTrailColor = 0xffee88;
    this.skinMuzzleColor = 0xffaa44;
    this.currentSkinPower = null;
    this.skinPowerCd = 0;
    this.skinPowerEffects = {};
  }

  _initScene(container) {
    this.container = container;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x1a2030);
    this.scene.fog = new THREE.FogExp2(0x2a3545, 0.025);

    this.camera = new THREE.PerspectiveCamera(75, 1, 0.1, 200);
    this.camera.position.set(0, this.cameraEyeHeight, 0);

    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.28;
    this.renderer.domElement.tabIndex = 0;
    this.renderer.domElement.setAttribute('aria-label', 'Zone de jeu Nordhollow Siege');
    container.appendChild(this.renderer.domElement);
    this._onResize();

    this.ambient = new THREE.AmbientLight(0xb8c8d8, 0.82);
    this.scene.add(this.ambient);

    this.hemi = new THREE.HemisphereLight(0xd8e8f8, 0x8a7a60, 0.58);
    this.scene.add(this.hemi);

    const sun = new THREE.DirectionalLight(0xfff4e0, 1.15);
    sun.position.set(15, 30, 10);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 80;
    sun.shadow.camera.left = -30;
    sun.shadow.camera.right = 30;
    sun.shadow.camera.top = 30;
    sun.shadow.camera.bottom = -30;
    this.scene.add(sun);
    this.sun = sun;

    const torch1 = new THREE.PointLight(0xffcc66, 1.0, 28);
    torch1.position.set(-12, 5, -12);
    this.scene.add(torch1);
    const torch2 = new THREE.PointLight(0xaaddff, 0.8, 28);
    torch2.position.set(12, 5, 12);
    this.scene.add(torch2);
    this.torches = [
      { light: torch1, base: 1.0, phase: 0 },
      { light: torch2, base: 0.8, phase: 1.7 },
    ];
    this.arenaLights = [];

    this._powerFlash = new THREE.PointLight(0xffffff, 0, 1);
    this._powerFlash.position.set(0, 2, 0);
    this.scene.add(this._powerFlash);

    this.player = new THREE.Object3D();
    this.player.add(this.camera);
    this.scene.add(this.player);

    this._buffAura = new THREE.PointLight(0xffaa44, 0, 14);
    this._buffAura.position.set(0, 1.2, 0);
    this.player.add(this._buffAura);

    window.addEventListener('resize', () => this._onResize());
  }

  _arenaMat(color, opts = {}) {
    return new THREE.MeshStandardMaterial({
      color,
      roughness: opts.roughness ?? 0.9,
      metalness: opts.metalness ?? 0.08,
      emissive: opts.emissive ?? 0x000000,
      emissiveIntensity: opts.emissiveIntensity ?? 0,
      transparent: opts.transparent ?? false,
      opacity: opts.opacity ?? 1,
      flatShading: opts.flatShading ?? false,
    });
  }

  _floorPatternTexture(floorHex, accentHex) {
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    const toCss = (h) => `#${(h >>> 0).toString(16).padStart(6, '0').slice(-6)}`;
    const step = size / 8;
    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 8; x++) {
        ctx.fillStyle = (x + y) % 2 === 0 ? toCss(floorHex) : toCss(accentHex);
        ctx.fillRect(x * step, y * step, step, step);
      }
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(14, 14);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  _addArenaMesh(mesh, collision = null, castShadow = false) {
    if (mesh.isGroup) {
      mesh.traverse((c) => {
        if (c.isMesh) {
          c.castShadow = castShadow;
          c.receiveShadow = true;
        }
      });
    } else {
      mesh.castShadow = castShadow;
      mesh.receiveShadow = true;
    }
    this.scene.add(mesh);
    this.arenaMeshes.push(mesh);
    if (collision) this.obstacleBoxes.push(collision);
  }

  _buildFloorAccent(arena, floorMat) {
    const accent = arena.floorAccent ?? arena.floor;
    floorMat.map = this._floorPatternTexture(arena.floor, accent);
    floorMat.needsUpdate = true;
  }

  _buildArenaCorners(arena, mats) {
    const style = arena.cornerStyle ?? 'stone';
    if (style === 'none') return;

    const corners = [
      [-1, -1], [-1, 1], [1, -1], [1, 1],
      [0, -1], [0, 1], [-1, 0], [1, 0],
    ];
    const count = style === 'ice' ? 4 : style === 'crypt' ? 4 : 8;
    const items = corners.slice(0, count);

    for (let i = 0; i < items.length; i++) {
      const angle = (i / items.length) * Math.PI * 2 + (style === 'crypt' ? Math.PI / 4 : 0);
      const r = style === 'crypt' ? ARENA_SIZE - 5 : ARENA_SIZE - 3;
      const x = Math.cos(angle) * r;
      const z = Math.sin(angle) * r;

      let mesh;
      if (style === 'ice') {
        mesh = new THREE.Mesh(new THREE.ConeGeometry(0.7, 2.8, 6), mats.ice);
        mesh.position.set(x, 1.4, z);
        this._addArenaMesh(mesh, { x, z, hx: 0.9, hz: 0.9, y0: 0, y1: 2.8 });
      } else if (style === 'crypt') {
        mesh = new THREE.Mesh(new THREE.BoxGeometry(1.4, 4.5, 1.4), mats.wall);
        mesh.position.set(x, 2.25, z);
        const arch = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.5, 1.8), mats.ruin);
        arch.position.set(x, 4.5, z);
        this._addArenaMesh(arch);
        this._addArenaMesh(mesh, { x, z, hx: 1.1, hz: 1.1, y0: 0, y1: 4.5 });
      } else {
        mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 1, 5, 8), mats.pillar);
        mesh.position.set(x, 2.5, z);
        this._addArenaMesh(mesh, { x, z, hx: 1.1, hz: 1.1, y0: 0, y1: 5 });
      }
    }
  }

  _buildArenaDecorations(arena, mats) {
    for (const d of arena.decorations ?? []) {
      if (d.type === 'tree') {
        const g = new THREE.Group();
        const sc = d.scale ?? 1;
        const trunk = new THREE.Mesh(new THREE.BoxGeometry(0.5 * sc, 1.6 * sc, 0.5 * sc), mats.trunk);
        trunk.position.set(d.x, 0.8 * sc, d.z);
        g.add(trunk);
        for (let i = 0; i < 3; i++) {
          const foliage = new THREE.Mesh(
            new THREE.ConeGeometry((1.4 - i * 0.25) * sc, (1.2 - i * 0.1) * sc, 6),
            mats.foliage
          );
          foliage.position.set(d.x, (2 + i * 0.9) * sc, d.z);
          g.add(foliage);
        }
        this._addArenaMesh(g, { x: d.x, z: d.z, hx: 1.2 * sc, hz: 1.2 * sc, y0: 0, y1: 4.5 * sc }, false);
      } else if (d.type === 'ice_patch') {
        const patch = new THREE.Mesh(
          new THREE.PlaneGeometry(d.sx, d.sz),
          this._arenaMat(0x88ccff, { transparent: true, opacity: 0.45, roughness: 0.2, metalness: 0.3 })
        );
        patch.rotation.x = -Math.PI / 2;
        patch.position.set(d.x, 0.03, d.z);
        this._addArenaMesh(patch);
      } else if (d.type === 'snow_drift') {
        const drift = new THREE.Mesh(
          new THREE.BoxGeometry(d.sx, 0.35, d.sz),
          this._arenaMat(0xf0f8ff, { roughness: 1 })
        );
        drift.position.set(d.x, 0.17, d.z);
        this._addArenaMesh(drift);
      } else if (d.type === 'gravestone') {
        const stone = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.4, 0.2), mats.ruin);
        stone.position.set(d.x, 0.7, d.z);
        stone.rotation.y = d.rot ?? 0;
        this._addArenaMesh(stone, { x: d.x, z: d.z, hx: 0.6, hz: 0.3, y0: 0, y1: 1.5 });
      } else if (d.type === 'sarcophagus') {
        const coffin = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.9, 1), mats.pillar);
        coffin.position.set(d.x, 0.45, d.z);
        coffin.rotation.y = d.rot ?? 0;
        const lid = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.25, 0.9), mats.ruin);
        lid.position.set(d.x, 0.95, d.z);
        lid.rotation.y = d.rot ?? 0;
        this._addArenaMesh(coffin, { x: d.x, z: d.z, hx: 1.3, hz: 0.7, y0: 0, y1: 1.2 });
        this._addArenaMesh(lid);
      } else if (d.type === 'rune_circle') {
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2;
          const rx = d.x + Math.cos(a) * d.r;
          const rz = d.z + Math.sin(a) * d.r;
          const rune = new THREE.Mesh(
            new THREE.BoxGeometry(0.35, 0.05, 0.35),
            this._arenaMat(0x8866ff, { emissive: 0x4422aa, emissiveIntensity: 0.9 })
          );
          rune.position.set(rx, 0.04, rz);
          this._addArenaMesh(rune);
        }
        const center = new THREE.Mesh(
          new THREE.CylinderGeometry(d.r, d.r, 0.04, 24),
          this._arenaMat(0x553388, { emissive: 0x331166, emissiveIntensity: 0.5, transparent: true, opacity: 0.35 })
        );
        center.position.set(d.x, 0.02, d.z);
        this._addArenaMesh(center);
      } else if (d.type === 'wall_torch') {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.6, 6), mats.pillar);
        post.position.set(d.x, 1.8, d.z);
        const flame = new THREE.Mesh(
          new THREE.BoxGeometry(0.2, 0.3, 0.2),
          this._arenaMat(0xff8844, { emissive: 0xff4400, emissiveIntensity: 1.2 })
        );
        flame.position.set(d.x, 2.2, d.z);
        this._addArenaMesh(post, null, false);
        this._addArenaMesh(flame, null, false);
      } else if (d.type === 'banner') {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 4, 6), mats.pillar);
        pole.position.set(d.x, 2, d.z);
        const flag = new THREE.Mesh(
          new THREE.BoxGeometry(1.6, 1, 0.08),
          this._arenaMat(d.color ?? 0xcc8844, { roughness: 0.8 })
        );
        flag.position.set(d.x + 0.8, 2.8, d.z);
        this._addArenaMesh(pole);
        this._addArenaMesh(flag);
      } else if (d.type === 'bridge_deck') {
        const w = d.width ?? 10;
        const h = d.height ?? 1.2;
        const deck = new THREE.Mesh(new THREE.BoxGeometry(w, h, ARENA_SIZE * 1.6), mats.pillar);
        deck.position.set(0, h / 2 - 0.1, 0);
        this._addArenaMesh(deck);
        for (const side of [-1, 1]) {
          const cliff = new THREE.Mesh(
            new THREE.BoxGeometry((ARENA_SIZE * 2 - w) / 2, 3, ARENA_SIZE * 1.6),
            this._arenaMat(arena.floor, { roughness: 1 })
          );
          cliff.position.set(side * (w / 2 + (ARENA_SIZE * 2 - w) / 4), -1.2, 0);
          this._addArenaMesh(cliff);
        }
      } else if (d.type === 'bridge_rail') {
        const side = d.side ?? 1;
        const x = side * 4.8;
        for (let z = -ARENA_SIZE + 4; z < ARENA_SIZE; z += 5) {
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.25, 1.4, 0.25), mats.ruin);
          post.position.set(x, 1.5, z);
          this._addArenaMesh(post, { x, z, hx: 0.35, hz: 0.35, y0: 0, y1: 2 });
        }
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.15, ARENA_SIZE * 1.5), mats.ruin);
        rail.position.set(x, 2.1, 0);
        this._addArenaMesh(rail);
      } else if (d.type === 'chasm_glow') {
        const glow = new THREE.Mesh(
          new THREE.PlaneGeometry(d.sx, d.sz),
          this._arenaMat(0x220822, { emissive: 0x440066, emissiveIntensity: 0.6, transparent: true, opacity: 0.7 })
        );
        glow.rotation.x = -Math.PI / 2;
        glow.position.set(d.x, -0.5, d.z);
        this._addArenaMesh(glow, null, false);
      }
    }
  }

  _buildArena(arenaId = 'snow_plaza') {
    for (const m of this.arenaMeshes) this.scene.remove(m);
    this.arenaMeshes = [];
    this.obstacleBoxes = [];

    const arena = ARENAS.find((a) => a.id === arenaId) ?? ARENAS[0];
    this.currentArena = arena;

    const mats = {
      floor: this._arenaMat(arena.floor),
      wall: this._arenaMat(arena.wall, { roughness: 0.85 }),
      pillar: this._arenaMat(arena.pillar ?? 0x5c5c64),
      rock: this._arenaMat(arena.rock ?? 0x6a6a72, { roughness: 0.95 }),
      ruin: this._arenaMat(arena.ruin ?? 0x5a5048, { roughness: 0.9 }),
      ice: this._arenaMat(0xc8e8ff, { roughness: 0.3, metalness: 0.2 }),
      trunk: this._arenaMat(0x5a4030),
      foliage: this._arenaMat(0x2a6040),
    };

    const floor = new THREE.Mesh(new THREE.PlaneGeometry(ARENA_SIZE * 2, ARENA_SIZE * 2), mats.floor);
    floor.rotation.x = -Math.PI / 2;
    this._buildFloorAccent(arena, mats.floor);
    this._addArenaMesh(floor, null, false);

    const wallH = arena.theme === 'crypt' ? 7 : 6;
    const wallPositions = [
      [0, wallH / 2, -ARENA_SIZE, ARENA_SIZE * 2, wallH, 1],
      [0, wallH / 2, ARENA_SIZE, ARENA_SIZE * 2, wallH, 1],
      [-ARENA_SIZE, wallH / 2, 0, 1, wallH, ARENA_SIZE * 2],
      [ARENA_SIZE, wallH / 2, 0, 1, wallH, ARENA_SIZE * 2],
    ];
    for (const [x, y, z, w, h, depth] of wallPositions) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(w, h, depth), mats.wall);
      wall.position.set(x, y, z);
      this._addArenaMesh(wall, null, true);
    }

    if (arena.theme === 'crypt') {
      for (const z of [-ARENA_SIZE + 1, ARENA_SIZE - 1]) {
        const trim = new THREE.Mesh(new THREE.BoxGeometry(ARENA_SIZE * 2, 0.6, 1.2), mats.ruin);
        trim.position.set(0, wallH - 0.3, z);
        this._addArenaMesh(trim);
      }
    }

    this._buildArenaCorners(arena, mats);

    for (const o of arena.obstacles ?? []) {
      let mesh;
      const rockMat = o.color ? this._arenaMat(o.color, { roughness: 0.95 }) : mats.rock;
      if (o.type === 'rock') {
        mesh = new THREE.Mesh(new THREE.BoxGeometry(o.sx, o.sy, o.sz), rockMat);
        mesh.position.set(o.x, o.sy / 2, o.z);
        this._addArenaMesh(mesh, { x: o.x, z: o.z, hx: o.sx / 2 + 0.3, hz: o.sz / 2 + 0.3, y0: 0, y1: o.sy + 0.5 });
      } else if (o.type === 'pillar') {
        mesh = new THREE.Mesh(new THREE.CylinderGeometry(o.r, o.r * 1.1, o.h, 8), mats.pillar);
        mesh.position.set(o.x, o.h / 2, o.z);
        this._addArenaMesh(mesh, { x: o.x, z: o.z, hx: o.r + 0.4, hz: o.r + 0.4, y0: 0, y1: o.h }, true);
      } else {
        mesh = new THREE.Mesh(new THREE.BoxGeometry(o.sx, o.sy, o.sz), mats.ruin);
        mesh.position.set(o.x, o.sy / 2, o.z);
        this._addArenaMesh(mesh, { x: o.x, z: o.z, hx: o.sx / 2 + 0.3, hz: o.sz / 2 + 0.3, y0: 0, y1: o.sy + 0.5 });
      }
    }

    this._buildArenaDecorations(arena, mats);

    if (arena.snow) {
      const snow = new THREE.Mesh(
        new THREE.PlaneGeometry(ARENA_SIZE * 2, ARENA_SIZE * 2),
        this._arenaMat(0xe8f4ff, { transparent: true, opacity: 0.28, roughness: 1 })
      );
      snow.rotation.x = -Math.PI / 2;
      snow.position.y = 0.02;
      this._addArenaMesh(snow);
    }

    this.scene.background = new THREE.Color(arena.bg ?? 0x4a5a6a);
    this.scene.fog = new THREE.FogExp2(arena.fog ?? 0x6a7a88, arena.fogDensity ?? 0.011);
    this._applyArenaLighting(arena);

    for (const l of this.arenaLights) this.scene.remove(l);
    this.arenaLights = [];
    const fillColor = arena.fillLight ?? 0xffeedd;
    const lightLayout = [[-16, 7, 0], [16, 7, 0]];
    const intensities = [1.1, 1.1];
    for (let i = 0; i < lightLayout.length; i++) {
      const [x, y, z] = lightLayout[i];
      const pl = new THREE.PointLight(fillColor, intensities[i] ?? 1.2, 50);
      pl.position.set(x, y, z);
      this.scene.add(pl);
      this.arenaLights.push(pl);
    }
  }

  _applyArenaLighting(arena, waveModifier = null) {
    const isNight = waveModifier?.dark;
    const isDarkArena = arena?.dark && !isNight;
    if (this.sun) {
      this.sun.color.setHex(arena.sunTint ?? 0xfff4e0);
      this.sun.intensity = isNight ? 0.88 : (isDarkArena ? 0.75 : 1.18);
    }
    if (this.ambient) {
      this.ambient.color.setHex(arena.ambientTint ?? 0xb8c8d8);
      this.ambient.intensity = isNight ? 0.72 : (isDarkArena ? 0.55 : 0.88);
    }
    if (this.hemi) {
      this.hemi.color.setHex(arena.hemiSky ?? 0xd8e8f8);
      this.hemi.groundColor.setHex(arena.hemiGround ?? 0x8a7a60);
      this.hemi.intensity = isNight ? 0.48 : (isDarkArena ? 0.38 : 0.62);
    }
    if (this.renderer) {
      this.renderer.toneMappingExposure = isNight ? 1.18 : (isDarkArena ? 1.08 : 1.32);
    }
  }

  _createWeaponModel() {
    this.weaponGroup = new THREE.Group();

    this.gloveL = new THREE.Mesh(
      new THREE.BoxGeometry(0.12, 0.12, 0.14),
      new THREE.MeshStandardMaterial({ color: 0xc89664, roughness: 1, metalness: 0, flatShading: true })
    );
    this.gloveL.position.set(0.08, -0.18, -0.28);
    this.weaponGroup.add(this.gloveL);

    this.sleeveL = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.22, 0.14),
      new THREE.MeshStandardMaterial({ color: 0x4a3828, roughness: 1, metalness: 0, flatShading: true })
    );
    this.sleeveL.position.set(0.08, -0.02, -0.34);
    this.weaponGroup.add(this.sleeveL);

    this.weaponVisualGroup = new THREE.Group();
    this.weaponGroup.add(this.weaponVisualGroup);
    this.weaponParts = {};

    this.gloveR = new THREE.Mesh(
      new THREE.BoxGeometry(0.12, 0.12, 0.12),
      new THREE.MeshStandardMaterial({ color: 0xc89664, roughness: 1, metalness: 0, flatShading: true })
    );
    this.gloveR.position.set(0.28, -0.16, -0.38);
    this.weaponGroup.add(this.gloveR);

    this.weaponGroup.scale.setScalar(this.weaponViewScale);
    this.weaponGroup.renderOrder = 10;
    this.camera.add(this.weaponGroup);
  }

  _createPlayerBody() {
    const fp = buildFirstPersonBody();
    this.fpBody = fp.group;
    this.fpBodyParts = fp.parts;
    this.fpBody.position.set(0, -0.05, 0);
    this.fpBody.renderOrder = 0;
    this.camera.add(this.fpBody);

    // Arme toujours rendue au-dessus du corps (évite l'occlusion des jambes)
    if (this.weaponGroup) {
      this.camera.remove(this.weaponGroup);
      this.camera.add(this.weaponGroup);
    }

    const tp = buildThirdPersonBody();
    this.tpBody = tp.group;
    this.tpBodyParts = tp.parts;
    this.tpBody.visible = false;
    this.player.add(this.tpBody);

    this.walkPhase = 0;
    this.isMoving = false;
  }

  _applySkin(skin) {
    this.currentSkin = skin;
    this.skinBulletColor = skin.bullet;
    this.skinTrailColor = skin.trail;
    this.skinMuzzleColor = skin.muzzle;

    this.gloveL.material.color.setHex(skin.glove ?? skin.skinTone ?? skin.glove);
    this.gloveR.material.color.setHex(skin.glove ?? skin.skinTone ?? skin.glove);
    this.sleeveL.material.color.setHex(skin.sleeve);
    if (this.currentWeapon && this.weaponParts) {
      applyWeaponVisualColors(this.weaponParts, this.currentWeapon, skin);
    }

    applySkinToBodyParts(this.fpBodyParts, skin);
    applySkinToBodyParts(this.tpBodyParts, skin);

    this.currentSkinPower = getSkinPower(skin);
    this.cb.onSkinPowerChange?.(this.currentSkinPower);
    this.cb.onSkinChange?.(skin);
  }

  _notifySkinPowerState() {
    this.cb.onSkinPowerState?.(this.currentSkinPower, this.skinPowerCd, this._isSkinPowerBuffActive());
  }

  _isSkinPowerBuffActive() {
    const t = this.clock.elapsedTime;
    const fx = this.skinPowerEffects;
    return (fx.damageUntil > t) || (fx.shadowUntil > t);
  }

  _disposePowerFx() {
    for (const fx of this.powerFx) {
      this.scene.remove(fx.mesh);
      fx.mesh.geometry.dispose();
      fx.mesh.material.dispose();
    }
    this.powerFx = [];
  }

  _spawnShockwaveRing(cx, cz, color, maxRadius, duration, delay = 0) {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.4, 0.75, 32),
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(cx, 0.12, cz);
    this.scene.add(ring);
    this.powerFx.push({
      mesh: ring,
      life: duration,
      duration,
      delay,
      maxRadius,
      type: 'ring',
    });
  }

  _spawnPowerBurst(x, y, z, color, count = 12) {
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(0.08, 0.08, 0.08),
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9 })
      );
      mesh.position.set(x, y, z);
      const angle = (i / count) * Math.PI * 2;
      const vel = new THREE.Vector3(Math.cos(angle) * 3.5, 1.5 + Math.random() * 2, Math.sin(angle) * 3.5);
      this.scene.add(mesh);
      this.powerFx.push({ mesh, vel, life: 0.45, duration: 0.45, type: 'burst' });
    }
  }

  _attachFrostRing(zombie, duration) {
    if (zombie._frostRing) {
      zombie._frostUntil = this.clock.elapsedTime + duration;
      return;
    }
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.4, 0.62, 14),
      new THREE.MeshBasicMaterial({
        color: 0xaaeeff,
        transparent: true,
        opacity: 0.8,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.08;
    zombie.mesh.add(ring);
    zombie._frostRing = ring;
    zombie._frostUntil = this.clock.elapsedTime + duration;
  }

  _removeFrostRing(zombie) {
    if (!zombie._frostRing) return;
    zombie.mesh.remove(zombie._frostRing);
    zombie._frostRing.geometry.dispose();
    zombie._frostRing.material.dispose();
    zombie._frostRing = null;
    zombie._frostUntil = 0;
  }

  _startPlayerPowerPose(powerId) {
    if (!this.tpBody || !this.tpBodyParts?.armL) return;
    this._endPlayerPowerPose(false);
    if (this.fpBody) this.fpBody.visible = false;
    if (this.weaponGroup) this.weaponGroup.visible = false;
    this.player.remove(this.tpBody);
    this.camera.add(this.tpBody);
    this.tpBody.visible = true;
    this.tpBody.position.set(0.38, -1.48, -1.55);
    this.tpBody.rotation.set(0, Math.PI, 0);
    this.tpBody.scale.setScalar(1);
    resetLimbPose(this.tpBodyParts);
    this._playerPowerPose = { id: powerId, elapsed: 0, duration: 1.05 };
  }

  _endPlayerPowerPose(restore = true) {
    if (!this.tpBody) return;
    if (this.tpBody.parent === this.camera) {
      this.camera.remove(this.tpBody);
      this.player.add(this.tpBody);
    }
    this.tpBody.position.set(0, 0, 0);
    this.tpBody.rotation.set(0, 0, 0);
    this.tpBody.visible = false;
    if (this.tpBodyParts) resetLimbPose(this.tpBodyParts);
    this._playerPowerPose = null;
    if (restore) {
      if (this.fpBody) this.fpBody.visible = true;
      if (this.weaponGroup) this.weaponGroup.visible = true;
    }
  }

  _startOpponentPowerPose(powerId, duration = 1.05) {
    if (!this.pvpOpponentParts?.armL) return;
    this._opponentPowerPose = { id: powerId, elapsed: 0, duration };
    resetLimbPose(this.pvpOpponentParts);
  }

  _updateCharacterPowerPoses(dt) {
    if (this._playerPowerPose) {
      this._playerPowerPose.elapsed += dt;
      animatePowerAction(
        this.tpBodyParts,
        this._playerPowerPose.id,
        this._playerPowerPose.elapsed,
        this._playerPowerPose.duration,
      );
      if (this._playerPowerPose.elapsed >= this._playerPowerPose.duration + 0.12) {
        this._endPlayerPowerPose(true);
      }
    }

    if (this._opponentPowerPose) {
      this._opponentPowerPose.elapsed += dt;
      animatePowerAction(
        this.pvpOpponentParts,
        this._opponentPowerPose.id,
        this._opponentPowerPose.elapsed,
        this._opponentPowerPose.duration,
      );
      if (this._opponentPowerPose.elapsed >= this._opponentPowerPose.duration + 0.12) {
        resetLimbPose(this.pvpOpponentParts);
        this._opponentPowerPose = null;
      }
    }
  }

  _playPowerFx(power, px, pz, hitCount = 0) {
    const id = power.id;
    const radius = power.radius ?? 10;
    this._startPlayerPowerPose(id);
    if (this.gameMode === 'pvp') this.pvpNetwork?.sendPower?.(id);
    this.cb.onPowerScreenFx?.(id);

    switch (id) {
      case 'war_cry': {
        this._spawnShockwaveRing(px, pz, 0xffaa44, 8, 0.55, 0);
        this._spawnShockwaveRing(px, pz, 0xffcc66, 10, 0.7, 0.12);
        this._spawnPowerBurst(px, 1.5, pz, 0xffaa44, 18);
        this._blinkPowerLight(px, pz, 0xffaa44, 9, 5, 0.45);
        this._buffAura.color.setHex(0xffaa44);
        this._buffAura.intensity = 2.4;
        this._powerCastTimer = 0.4;
        this.cameraShake = 0.2;
        break;
      }
      case 'frost_howl': {
        this._spawnShockwaveRing(px, pz, 0x88ddff, radius, 0.75, 0);
        this._spawnShockwaveRing(px, pz, 0xccffff, radius * 1.1, 0.9, 0.15);
        this._spawnPowerBurst(px, 1.1, pz, 0xccffff, 14);
        this._blinkPowerLight(px, pz, 0x88ddff, radius, 4.5, 0.35);
        for (const z of this._iterEnemies()) {
          if (z.dying || (z.slowTimer ?? 0) <= 0) continue;
          this._attachFrostRing(z, z.slowTimer);
        }
        break;
      }
      case 'draugr_touch':
        this._spawnShockwaveRing(px, pz, 0x88ccff, radius, 0.5, 0);
        this._spawnPowerBurst(px, 1.2, pz, 0x88ccff, 10 + Math.min(hitCount, 5) * 2);
        break;
      case 'inferno_nova':
        this._spawnShockwaveRing(px, pz, 0xff4422, radius, 0.45, 0);
        this._spawnShockwaveRing(px, pz, 0xff8844, radius * 1.15, 0.6, 0.08);
        this._spawnPowerBurst(px, 1.3, pz, 0xff6622, 20);
        break;
      case 'runic_nova':
        this._spawnShockwaveRing(px, pz, 0x44ff88, radius, 0.55, 0);
        this._spawnPowerBurst(px, 1.2, pz, 0x66ffaa, 16);
        break;
      case 'shadow_step':
        this._spawnShockwaveRing(px, pz, 0xaa44ff, 4, 0.35, 0);
        this._spawnPowerBurst(px, 0.9, pz, 0xaa44ff, 12);
        this._buffAura.color.setHex(0x8844cc);
        this._buffAura.intensity = 1.6;
        break;
      case 'jarl_blessing':
        this._spawnShockwaveRing(px, pz, 0xffdd66, 6, 0.65, 0);
        this._spawnPowerBurst(px, 1.6, pz, 0xffeeaa, 20);
        this._blinkPowerLight(px, pz, 0xffdd66, 7, 5, 0.5);
        break;
      default:
        break;
    }
  }

  _updatePowerFx(dt) {
    const t = this.clock.elapsedTime;
    for (let i = this.powerFx.length - 1; i >= 0; i--) {
      const fx = this.powerFx[i];
      if (fx.delay > 0) {
        fx.delay -= dt;
        continue;
      }
      fx.life -= dt;
      if (fx.type === 'ring') {
        const prog = 1 - fx.life / fx.duration;
        const scale = 0.5 + prog * fx.maxRadius;
        fx.mesh.scale.set(scale, scale, 1);
        fx.mesh.material.opacity = Math.max(0, (1 - prog) * 0.85);
      } else if (fx.type === 'burst') {
        fx.mesh.position.addScaledVector(fx.vel, dt);
        fx.vel.y -= 9 * dt;
        fx.mesh.material.opacity = Math.max(0, fx.life / fx.duration);
        fx.mesh.rotation.x += dt * 4;
        fx.mesh.rotation.y += dt * 3;
      }
      if (fx.life <= 0) {
        this.scene.remove(fx.mesh);
        fx.mesh.geometry.dispose();
        fx.mesh.material.dispose();
        this.powerFx.splice(i, 1);
      }
    }

    if (this._powerCastTimer > 0) {
      this._powerCastTimer -= dt;
      const p = Math.max(0, this._powerCastTimer / 0.4);
      this._powerCastPitch = -0.55 * Math.sin((1 - p) * Math.PI);
    } else {
      this._powerCastPitch = 0;
    }

    const fx = this.skinPowerEffects;
    if (fx.damageUntil > t) {
      const pulse = 1.9 + Math.sin(t * 9) * 0.55;
      this._buffAura.color.setHex(0xffaa44);
      this._buffAura.intensity = pulse;
    } else if (fx.shadowUntil > t) {
      this._buffAura.color.setHex(0x8844cc);
      this._buffAura.intensity = 1.2 + Math.sin(t * 7) * 0.3;
    } else if (this._buffAura.intensity > 0.01) {
      this._buffAura.intensity *= 0.85;
      if (this._buffAura.intensity < 0.05) this._buffAura.intensity = 0;
    }
  }

  _trySkinPower() {
    if (this.state !== 'playing') {
      this.cb.onSkinPowerFail?.('not_playing');
      return false;
    }
    if (this.skinPowerCd > 0) {
      this.cb.onSkinPowerFail?.('cooldown', this.skinPowerCd);
      return false;
    }
    const power = this.currentSkinPower ?? getSkinPower(this.currentSkin);
    if (!power?.id) {
      this.cb.onSkinPowerFail?.('no_power');
      return false;
    }

    const px = this.player.position.x;
    const pz = this.player.position.z;
    const t = this.clock.elapsedTime;
    let activated = false;
    let hitCount = 0;

    if (this.gameMode === 'pvp') {
      switch (power.id) {
        case 'war_cry':
          this.skinPowerEffects.damageMult = 1.6;
          this.skinPowerEffects.damageUntil = t + (power.duration ?? 8);
          activated = true;
          break;
        case 'shadow_step':
          this._shadowDash(power.dash ?? 9);
          this.skinPowerEffects.shadowUntil = t + (power.duration ?? 6);
          activated = true;
          break;
        case 'jarl_blessing':
          this.hearts = Math.min(this.maxHearts, this.hearts + (power.heal ?? 3));
          this.cb.onDamage?.(this.hearts, this.maxHearts);
          activated = true;
          break;
        case 'frost_howl':
          this.pvpNetwork?.sendDebuff?.('slow', power.slow ?? 2.5);
          activated = true;
          break;
        default:
          return false;
      }
      if (!activated) return false;
      this._playPowerFx(power, px, pz, hitCount);
      this.skinPowerCd = power.cooldown ?? 20;
      this.cb.onSkinPowerUse?.(power, { hitCount: 0, pvp: true });
      this._notifySkinPowerState();
      return true;
    }

    switch (power.id) {
      case 'war_cry':
        this.skinPowerEffects.damageMult = 1.6;
        this.skinPowerEffects.damageUntil = t + (power.duration ?? 8);
        activated = true;
        break;
      case 'draugr_touch':
        hitCount = this._damageEnemiesInRadius(px, pz, power.radius ?? 11, power.damage ?? 35, {
          slow: power.slow ?? 4,
          slowMult: power.slowMult ?? 0.35,
          color: 0x88ccff,
        });
        this.cameraShake = 0.1;
        activated = true;
        break;
      case 'frost_howl':
        hitCount = this._slowEnemiesInRadius(px, pz, power.radius ?? 13, power.slow ?? 5, power.slowMult ?? 0.22, 0xccffff);
        this.cameraShake = 0.1;
        activated = true;
        break;
      case 'inferno_nova':
        hitCount = this._damageEnemiesInRadius(px, pz, power.radius ?? 9, power.damage ?? 70, { color: 0xff4422 });
        this.cameraShake = 0.15;
        activated = true;
        break;
      case 'shadow_step':
        this._shadowDash(power.dash ?? 9);
        this.skinPowerEffects.shadowUntil = t + (power.duration ?? 6);
        activated = true;
        break;
      case 'jarl_blessing':
        this.hearts = Math.min(this.maxHearts, this.hearts + (power.heal ?? 3));
        this.coins += power.coins ?? 40;
        this.cb.onCoinsChange?.(this.coins);
        this.cb.onDamage?.(this.hearts, this.maxHearts);
        activated = true;
        break;
      case 'runic_nova':
        hitCount = this._damageEnemiesInRadius(px, pz, power.radius ?? 11, power.damage ?? 50, {
          slow: power.slow ?? 3.5,
          slowMult: power.slowMult ?? 0.4,
          color: 0x44ff88,
        });
        activated = true;
        break;
      default:
        this.cb.onSkinPowerFail?.('unknown');
        return false;
    }

    if (!activated) return false;
    this._playPowerFx(power, px, pz, hitCount);
    this.skinPowerCd = power.cooldown ?? 20;
    this.cb.onSkinPowerUse?.(power, { hitCount, pvp: false });
    this._notifySkinPowerState();
    return true;
  }

  _blinkPowerLight(x, z, color, radius, intensity = 3.5, duration = 0.18) {
    this._powerFlash.color.setHex(color);
    this._powerFlash.intensity = intensity;
    this._powerFlash.distance = radius * 2;
    this._powerFlash.position.set(x, 2, z);
    this._powerFlashTimer = Math.max(this._powerFlashTimer, duration);
  }

  _shadowDash(dist) {
    const dir = new THREE.Vector3();
    this.camera.getWorldDirection(dir);
    dir.y = 0;
    if (dir.lengthSq() < 0.001) dir.set(0, 0, -1);
    dir.normalize();
    const steps = 6;
    const step = dist / steps;
    for (let i = 0; i < steps; i++) {
      const nx = this.player.position.x + dir.x * step;
      const nz = this.player.position.z + dir.z * step;
      if (this._collidesObstacle(nx, nz, 0.45)) break;
      this.player.position.x = nx;
      this.player.position.z = nz;
    }
  }

  _damageEnemiesInRadius(cx, cz, radius, damage, opts = {}) {
    const r2 = radius * radius;
    let hits = 0;
    for (const z of this._iterEnemies()) {
      if (z.dying) continue;
      const dx = z.mesh.position.x - cx;
      const dz = z.mesh.position.z - cz;
      if (dx * dx + dz * dz > r2) continue;
      this._damageZombie(z, damage, false, z.mesh.position.y + 1.2);
      hits++;
      if (opts.slow) {
        z.slowTimer = opts.slow;
        z.slowMult = opts.slowMult ?? 0.4;
      }
    }
    this._spawnHitParticles(this._tmpV2.set(cx, 1.2, cz), opts.color ?? 0xffffff, 14);
    this._blinkPowerLight(cx, cz, opts.color ?? 0xffffff, radius, 4, 0.18);
    return hits;
  }

  _slowEnemiesInRadius(cx, cz, radius, duration, slowMult, color = 0xccffff) {
    const r2 = radius * radius;
    let hit = 0;
    for (const z of this._iterEnemies()) {
      if (z.dying) continue;
      const dx = z.mesh.position.x - cx;
      const dz = z.mesh.position.z - cz;
      if (dx * dx + dz * dz > r2) continue;
      z.slowTimer = duration;
      z.slowMult = slowMult;
      this._attachFrostRing(z, duration);
      if (z.bodyMesh?.material) {
        z.bodyMesh.material.emissive?.setHex?.(0x4488aa);
        z.bodyMesh.material.emissiveIntensity = 0.35;
      }
      hit++;
    }
    this._spawnHitParticles(this._tmpV2.set(cx, 1.2, cz), color, 12 + Math.min(hit, 6) * 2);
    this._blinkPowerLight(cx, cz, color, radius, 3.5, 0.2);
    return hit;
  }

  _updateSkinPower(dt) {
    const t = this.clock.elapsedTime;
    const fx = this.skinPowerEffects;
    if (fx.damageUntil && t >= fx.damageUntil) {
      fx.damageMult = 1;
      fx.damageUntil = 0;
    }
    if (fx.shadowUntil && t >= fx.shadowUntil) {
      fx.shadowUntil = 0;
    }
    if (this.skinPowerCd > 0) {
      this.skinPowerCd = Math.max(0, this.skinPowerCd - dt);
    }
    this._powerUiTimer = (this._powerUiTimer ?? 0) + dt;
    if (this._powerUiTimer > 0.08) {
      this._powerUiTimer = 0;
      this._notifySkinPowerState();
    }
    if (this._powerFlashTimer > 0) {
      this._powerFlashTimer -= dt;
      if (this._powerFlashTimer <= 0) this._powerFlash.intensity = 0;
    }
    this._updatePowerFx(dt);
    this._updateCharacterPowerPoses(dt);
  }

  _getPowerDamageMult() {
    const t = this.clock.elapsedTime;
    const fx = this.skinPowerEffects;
    if (fx.damageUntil && t < fx.damageUntil) return fx.damageMult ?? 1.6;
    return 1;
  }

  _rebuildWeaponVisual(weapon) {
    if (this.weaponVisualGroup) {
      this.weaponGroup.remove(this.weaponVisualGroup);
    }
    const built = this.combatMode === 'melee'
      ? buildMeleeWeaponVisual(weapon)
      : buildWeaponVisual(weapon);
    this.weaponVisualGroup = built.group;
    this.weaponParts = built.parts;
    this.weaponGroup.add(this.weaponVisualGroup);
    applyWeaponVisualColors(this.weaponParts, weapon, this.currentSkin);
    this.weaponViewOffset = this.isMelee()
      ? { ...this._weaponViewOffsetMelee }
      : { ...this._weaponViewOffsetRanged };
  }

  setCombatMode(mode) {
    this.combatMode = mode === 'melee' ? 'melee' : 'ranged';
    if (this.currentWeapon) this._equipWeapon(this.currentWeapon);
    this.cb.onCombatModeChange?.(this.combatMode);
  }

  isMelee() {
    return this.combatMode === 'melee';
  }

  _updateWeaponColor(color) {
    if (this.weaponParts && this.currentWeapon) {
      applyWeaponVisualColors(this.weaponParts, this.currentWeapon, { weapon: color, barrel: this.currentWeapon.barrelColor ?? 0x444444 });
    }
  }

  _initInput() {
    this._onKeyDown = (e) => {
      if (e.code === 'Space') {
        e.preventDefault();
        e.stopPropagation();
        this._trySkinPower();
        return;
      }
      if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ShiftLeft', 'ShiftRight'].includes(e.code)) {
        if (this.state === 'playing' || this.state === 'prologue') e.preventDefault();
      }
      this.keys[e.code] = true;
      if (e.code === 'KeyR' && this.state === 'playing' && !this.isMelee()) this._reload();
      if (e.code === 'KeyE' && this.state === 'wave_clear') this.cb.onShopRequest?.();
      if ((e.code === 'Escape' || e.code === 'KeyP') && this.state === 'playing') this.cb.onPauseRequest?.();
      if ((e.code === 'Escape' || e.code === 'KeyP') && this.state === 'paused') this.cb.onResumeRequest?.();
    };
    this._onKeyUp = (e) => { this.keys[e.code] = false; };
    window.addEventListener('keydown', this._onKeyDown, true);
    window.addEventListener('keyup', this._onKeyUp, true);
    document.addEventListener('pointerlockchange', () => {
      if (document.pointerLockElement === this.renderer.domElement) {
        this.renderer.domElement.focus({ preventScroll: true });
      }
    });
    const clearInput = () => {
      this.keys = {};
      this.mouseDown = false;
    };
    window.addEventListener('blur', clearInput);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) clearInput();
    });
    document.addEventListener('mousedown', (e) => {
      if (e.button === 0) this.mouseDown = true;
    });
    document.addEventListener('mouseup', () => { this.mouseDown = false; });
    this.renderer.domElement.addEventListener('click', () => {
      if ((this.state === 'playing' || this.state === 'prologue') && document.pointerLockElement !== this.renderer.domElement) {
        this.requestPointerLock();
      }
    });
    document.addEventListener('mousemove', (e) => {
      if (this.state !== 'playing' && this.state !== 'prologue') return;
      if (document.pointerLockElement !== this.renderer.domElement) return;
      const sens = 0.002 * (this.options.mouseSensitivity ?? 1);
      const inv = this.options.invertY ? -1 : 1;
      this.player.rotation.y -= e.movementX * sens;
      this.camera.rotation.x -= e.movementY * sens * inv;
      this.camera.rotation.x = Math.max(-1.4, Math.min(1.4, this.camera.rotation.x));
    });
  }

  _onResize() {
    const w = Math.max(1, this.container?.clientWidth ?? window.innerWidth);
    const h = Math.max(1, this.container?.clientHeight ?? window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.25));
    this.renderer.setSize(w, h);
  }

  start(shop, bonusHearts = 0, damageBoost = false, opts = {}) {
    this.shop = shop;
    this.gameMode = opts.mode ?? 'survival';
    this.arenaId = opts.arenaId ?? ARENAS[0].id;
    this.upgradeMult = opts.upgradeMult ?? this.upgradeMult;
    this.options = opts.options ?? this.options;
    this.combatMode = opts.combatMode ?? 'ranged';
    if (this.arenaId !== this.currentArena?.id) this._buildArena(this.arenaId);

    if (opts.restore) {
      this._restoreRun(opts.restore);
      return;
    }

    this.wave = 1;
    this.coins = Math.floor(shop.takeWalletCoins() * (this.upgradeMult.coins ?? 1));
    this.score = 0;
    this.coinsCollected = 0;
    this._sprintedThisWave = false;
    const armor = shop.getArmor();
    this.armor = armor;
    this.maxHearts = MAX_HEARTS + armor.extraHearts + bonusHearts + (this.upgradeMult.maxHeartsBonus ?? 0);
    this.hearts = this.maxHearts;
    this.dailyBonusHearts = bonusHearts;
    this.armorDamageReduction = armor.damageReduction ?? 0;
    this.kills = 0;
    this.bossKills = 0;
    this.damageBoostStart = damageBoost;
    this.activeBoosters = {};
    this.shieldHits = armor.startShield ?? 0;
    this.stormTimeLeft = this.gameMode === 'storm' ? STORM_DURATION : 0;
    this.waveModifier = getWaveModifier(1);
    if (this.gameMode === 'storm') this.waveActive = true;
    this._equipWeapon(shop.getWeapon());
    this._applySkin(shop.getSkin());
    this._applyArmorVisual(armor);
    this._placePlayerAtSpawn();
    this.player.rotation.set(0, 0, 0);
    this.camera.rotation.set(0, 0, 0);
    this.camera.position.set(0, this.cameraEyeHeight, 0);
    this.canShoot = true;
    this.reloading = false;
    this.meleeCooldownUntil = 0;
    this.shakeX = 0;
    this.shakeY = 0;
    this.cameraShake = 0;
    this.weaponRecoilZ = 0;
    this.weaponSwingX = 0;
    this.meleeCooldownUntil = 0;
    this.canShoot = true;
    this.reloading = false;
    this.skinPowerCd = 0;
    this.skinPowerEffects = {};
    this._wasMoving = false;
    this._powerFlashTimer = 0;
    if (this._powerFlash) this._powerFlash.intensity = 0;
    if (this._buffAura) this._buffAura.intensity = 0;
    this._endPlayerPowerPose(true);
    this._opponentPowerPose = null;
    this._disposePowerFx();
    this._clearEntities();
    this.ingredientBag = {};
    if (opts.prologue) {
      this.wave = 0;
      this.state = 'prologue';
      this.waveActive = false;
      this._spawnPrologueScroll();
      this.cb.onCoinsChange?.(this.coins);
      this.cb.onAmmoChange?.(this.ammo, this.maxAmmo);
      this.cb.onArmorChange?.(armor);
      this.cb.onDamage?.(this.hearts, this.maxHearts);
      this.cb.onPrologueStart?.();
      this.cb.onStateChange?.();
      return;
    }

    if (this.gameMode === 'pvp') {
      this.combatMode = opts.pvpCombatMode ?? 'ranged';
      this.pvpSlot = opts.pvpSlot ?? 0;
      this.pvpNetwork = opts.pvpNetwork ?? null;
      this.pvpRules = opts.pvpRules === 'equipped' ? 'equipped' : 'normalized';
      this.pvpEnded = false;
      this.pvpPeerSlowUntil = 0;
      this.pvpOpponentHearts = PVP_MAX_HEARTS;
      if (this.pvpRules === 'equipped') {
        this.maxHearts = MAX_HEARTS + armor.extraHearts + (this.upgradeMult.maxHeartsBonus ?? 0);
      } else {
        this.maxHearts = PVP_MAX_HEARTS;
      }
      this.hearts = this.maxHearts;
      this.shieldHits = this.pvpRules === 'equipped' ? (armor.startShield ?? 0) : 0;
      this.armorDamageReduction = this.pvpRules === 'equipped' ? (armor.damageReduction ?? 0) : 0;
      this.coins = 0;
      this.wave = 0;
      this.waveActive = false;
      this.waveModifier = null;
      this._clearEntities();
      this._equipWeapon(shop.getWeapon());
      this.setCombatMode(this.combatMode);
      this._applySkin(shop.getSkin());
      this._applyArmorVisual(armor);
      this._setupPvpOpponent();
      const spawn = this.pvpSlot === 0 ? PVP_SPAWN_A : PVP_SPAWN_B;
      this.player.position.set(spawn.x, 0, spawn.z);
      this.player.rotation.y = spawn.rotY;
      this.camera.rotation.set(0, 0, 0);
      this.state = 'playing';
      this.cb.onCoinsChange?.(0);
      this.cb.onAmmoChange?.(this.ammo, this.maxAmmo);
      this.cb.onCombatModeChange?.(this.combatMode);
      this.cb.onArmorChange?.(armor);
      this.cb.onDamage?.(this.hearts, this.maxHearts);
      this.cb.onPvpStart?.(this.pvpOpponentHearts);
      this.cb.onWaveStart?.(0, 0);
      this.cb.onStateChange?.();
      return;
    }

    this.state = 'playing';
    this._startWave();
    this.cb.onCoinsChange?.(this.coins);
    this.cb.onAmmoChange?.(this.ammo, this.maxAmmo);
    this.cb.onCombatModeChange?.(this.combatMode);
    this.cb.onArmorChange?.(armor);
    this.cb.onDamage?.(this.hearts, this.maxHearts);
    this.cb.onWaveModifier?.(this.waveModifier);
    this.cb.onGameMode?.(this.gameMode, this.stormTimeLeft);
    this.cb.onStateChange?.();
  }

  _restoreRun(data) {
    if (data.equipped) this.shop.equip(data.equipped);
    if (data.equippedSkin) this.shop.equipSkin(data.equippedSkin);
    if (data.equippedArmor) this.shop.equipArmor(data.equippedArmor);
    this.arenaId = data.arenaId ?? ARENAS[0].id;
    if (this.arenaId !== this.currentArena?.id) this._buildArena(this.arenaId);
    this.wave = data.wave ?? 1;
    this.coins = data.coins ?? 0;
    this.coinsCollected = data.coinsCollected ?? 0;
    this.score = data.score ?? 0;
    this.hearts = data.hearts ?? MAX_HEARTS;
    this.maxHearts = data.maxHearts ?? MAX_HEARTS;
    this.kills = data.kills ?? 0;
    this.bossKills = data.bossKills ?? 0;
    this.gameMode = data.gameMode ?? 'survival';
    this.stormTimeLeft = data.stormTimeLeft ?? 0;
    this.shieldHits = data.shieldHits ?? 0;
    this.activeBoosters = data.activeBoosters ?? {};
    this.dailyBonusHearts = data.dailyBonusHearts ?? 0;
    this.damageBoostStart = data.damageBoostStart ?? false;
    this.armor = this.shop.getArmor();
    this.armorDamageReduction = this.armor.damageReduction ?? 0;
    this.combatMode = data.combatMode ?? 'ranged';
    this.ingredientBag = data.ingredientBag ?? {};
    this.waveModifier = getWaveModifier(this.wave);
    this._equipWeapon(this.shop.getWeapon());
    if (data.ammo != null && !this.isMelee()) {
      this.ammo = data.ammo;
      this.maxAmmo = data.maxAmmo ?? this.maxAmmo;
    }
    this._applySkin(this.shop.getSkin());
    this._applyArmorVisual(this.armor);
    this._placePlayerAtSpawn();
    this.player.rotation.set(0, 0, 0);
    this.camera.rotation.set(0, 0, 0);
    this.camera.position.set(0, this.cameraEyeHeight, 0);
    this.canShoot = true;
    this.reloading = false;
    this.meleeCooldownUntil = 0;
    this._clearEntities();
    this.state = 'playing';
    if (this.gameMode === 'storm') this.waveActive = true;
    this._startWave();
    this.cb.onCoinsChange?.(this.coins);
    this.cb.onAmmoChange?.(this.ammo, this.maxAmmo);
    this.cb.onCombatModeChange?.(this.combatMode);
    this.cb.onDamage?.(this.hearts, this.maxHearts);
    this.cb.onWaveModifier?.(this.waveModifier);
    this.cb.onGameMode?.(this.gameMode, this.stormTimeLeft);
    this.cb.onStateChange?.();
  }

  _applyArmorVisual(armor) {
    applyArmorToBodyParts(this.fpBodyParts, armor);
    applyArmorToBodyParts(this.tpBodyParts, armor);
  }

  getSaveData() {
    return {
      wave: this.wave,
      coins: this.coins,
      coinsCollected: this.coinsCollected,
      score: this.score,
      hearts: this.hearts,
      maxHearts: this.maxHearts,
      kills: this.kills,
      bossKills: this.bossKills,
      gameMode: this.gameMode,
      arenaId: this.arenaId,
      stormTimeLeft: this.stormTimeLeft,
      shieldHits: this.shieldHits,
      activeBoosters: this.activeBoosters,
      dailyBonusHearts: this.dailyBonusHearts ?? 0,
      damageBoostStart: this.damageBoostStart ?? false,
      ammo: this.ammo,
      maxAmmo: this.maxAmmo,
      equipped: this.shop?.equipped,
      equippedSkin: this.shop?.equippedSkin,
      equippedArmor: this.shop?.equippedArmor,
      combatMode: this.combatMode,
      ingredientBag: this.ingredientBag,
    };
  }

  _countLivingZombies() {
    return this.zombies.filter((z) => !z.dying).length;
  }

  _livingEnemyCount() {
    let n = this._countLivingZombies();
    if (this.boss && !this.boss.dying) n++;
    return n;
  }

  _equipWeapon(weapon) {
    this.currentWeapon = weapon;
    if (this.isMelee()) {
      this.ammo = 1;
      this.maxAmmo = 1;
      this.reloading = false;
    } else {
      this.ammo = weapon.magSize;
      this.maxAmmo = weapon.magSize;
    }
    this._rebuildWeaponVisual(weapon);
    this.cb.onWeaponChange?.(weapon, this.combatMode);
    if (this.isMelee()) this.cb.onAmmoChange?.(1, 1);
  }

  pause() {
    if (this.state !== 'playing') return false;
    this.state = 'paused';
    this.mouseDown = false;
    if (document.pointerLockElement) document.exitPointerLock();
    this.cb.onStateChange?.();
    return true;
  }

  resume() {
    if (this.state !== 'paused') return false;
    this.state = 'playing';
    this.canShoot = true;
    this.cb.onStateChange?.();
    return true;
  }

  _clearEntities() {
    for (const z of this.zombies) this.scene.remove(z.mesh);
    for (const p of this.pickups) this.scene.remove(p.mesh);
    for (const b of this.bullets) this.scene.remove(b.mesh);
    for (const pr of this.projectiles) this.scene.remove(pr.mesh);
    for (const hp of this.hitParticles) this.scene.remove(hp.mesh);
    this._disposePowerFx();
    this.zombies = [];
    this.pickups = [];
    this.bullets = [];
    this.projectiles = [];
    this.hitParticles = [];
    this.boss = null;
    this.bossSpawned = false;
  }

  _startWave() {
    this.waveActive = true;
    this.bossSpawned = false;
    this.waveModifier = getWaveModifier(this.wave);
    if (this.scene.fog) this.scene.fog.density = (this.waveModifier.fog ?? 0.011) * (this.currentArena?.fogMult ?? 1);
    this._applyArenaLighting(this.currentArena, this.waveModifier);

    let count = getWaveZombieCount(this.wave);
    count = Math.floor(count * (this.waveModifier.spawnMult ?? 1));
    if (this.gameMode === 'boss_rush') count = 0;

    this.zombiesRemaining = count;
    this.cb.onWaveStart?.(this.wave, this.zombiesRemaining + 1);
    this.cb.onWaveModifier?.(this.waveModifier);
    this._spawnWaveIngredients();
    this._spawnTimer = 0;
    this._spawnInterval = Math.max(0.5, 2.5 - this.wave * 0.15);
    if (this.gameMode === 'storm') this._spawnInterval *= 0.85;
    this._spawned = 0;
    this._sprintedThisWave = false;
  }

  _spawnZombie(isBoss = false, forcedType = null) {
    const angle = Math.random() * Math.PI * 2;
    const dist = ARENA_SIZE - 2;
    const elite = this.waveModifier?.elite;
    let bossType = null;
    if (isBoss) {
      bossType = getBossType(this.wave);
    }
    let hp = getZombieHp(this.wave, isBoss, bossType?.id ?? null);
    if (elite && !isBoss) hp = Math.floor(hp * 1.5);
    let speed = getZombieSpeed(this.wave, isBoss) * (this.waveModifier?.speedMult ?? 1);

    let scale = 0.95 + Math.random() * 0.2;
    if (isBoss) {
      scale = bossType.scale;
    }

    const zType = isBoss ? null : (forcedType ?? pickZombieType(this.wave));
    if (zType) {
      hp = Math.floor(hp * zType.hpMult);
      speed *= zType.speedMult;
      scale *= zType.scaleMult;
    }

    const built = buildZombieMesh(scale, isBoss, bossType?.id ?? null, zType?.id ?? null);
    const { group, bodyMesh, limbs, hitRadius, quadruped } = built;

    if (zType?.color && bodyMesh?.material && zType.id !== 'draugr') {
      bodyMesh.material.color.setHex(zType.color);
    }

    group.position.set(Math.cos(angle) * dist, 0, Math.sin(angle) * dist);
    group.lookAt(this.player.position);
    group.traverse((c) => { if (c.isMesh) c.castShadow = isBoss; });
    this.scene.add(group);

    const zombie = {
      mesh: group,
      bodyMesh,
      limbs,
      animPhase: Math.random() * Math.PI * 2,
      hp,
      maxHp: hp,
      speed,
      isBoss,
      bossId: bossType?.id ?? null,
      zombieType: zType,
      hitRadius: hitRadius ?? (isBoss ? 2.2 : 1.1),
      quadruped: quadruped ?? false,
      attackCooldown: 0,
      groanCooldown: 1 + Math.random() * 3,
      hitFlash: 0,
      slowTimer: 0,
      slowMult: 1,
      abilityCooldown: 2 + Math.random() * 2,
      chargeDir: null,
      chargeTimer: 0,
      dying: false,
      deathSpin: 0,
    };

    if (isBoss) {
      this.boss = zombie;
      this.cb.onBossSpawn?.(bossType.name, hp);
      if (bossType.id === 'ice_giant' || bossType.id === 'dragon' || bossType.id === 'liche') {
        this.cb.onBossLightning?.();
      }
    } else {
      this.zombies.push(zombie);
    }
    return zombie;
  }

  _spawnIngredient(pos, ingredientId = null) {
    const ing = ingredientId
      ? INGREDIENT_TYPES.find((i) => i.id === ingredientId)
      : INGREDIENT_TYPES[Math.floor(Math.random() * INGREDIENT_TYPES.length)];
    if (!ing) return;

    const group = new THREE.Group();
    const stem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.04, 0.06, 0.12, 6),
      new THREE.MeshStandardMaterial({ color: 0x4a6030, roughness: 0.9 }),
    );
    stem.position.y = 0.06;
    group.add(stem);

    const bulb = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.14, 0),
      new THREE.MeshStandardMaterial({
        color: ing.color,
        emissive: ing.color,
        emissiveIntensity: 0.35,
        roughness: 0.5,
      }),
    );
    bulb.position.y = 0.18;
    group.add(bulb);

    group.position.copy(pos);
    group.position.y = 0;
    this.scene.add(group);
    this.pickups.push({
      mesh: group,
      type: 'ingredient',
      ingredientId: ing.id,
      bobPhase: Math.random() * Math.PI * 2,
    });
  }

  _spawnWaveIngredients() {
    const count = 2 + Math.min(3, Math.floor(this.wave / 2));
    const half = ARENA_SIZE - 5;
    let placed = 0;
    let attempts = 0;
    while (placed < count && attempts < 30) {
      attempts++;
      const x = (Math.random() - 0.5) * half * 2;
      const z = (Math.random() - 0.5) * half * 2;
      if (Math.abs(x) < 4 && Math.abs(z) < 4) continue;
      const ing = INGREDIENT_TYPES[Math.floor(Math.random() * INGREDIENT_TYPES.length)];
      this._spawnIngredient(new THREE.Vector3(x, 0, z), ing.id);
      placed++;
    }
  }

  _addIngredient(id, amount = 1) {
    this.ingredientBag[id] = (this.ingredientBag[id] ?? 0) + amount;
    this.cb.onIngredientChange?.(this.ingredientBag);
  }

  _spendIngredients(ids) {
    for (const id of ids) {
      if ((this.ingredientBag[id] ?? 0) < 1) return false;
    }
    for (const id of ids) {
      this.ingredientBag[id]--;
      if (this.ingredientBag[id] <= 0) delete this.ingredientBag[id];
    }
    this.cb.onIngredientChange?.(this.ingredientBag);
    return true;
  }

  craftPotion(recipeId) {
    const recipe = getAlchemyRecipeById(recipeId);
    if (!recipe || !this._spendIngredients(recipe.ingredients)) return false;
    this._applyBooster(recipe.boosterId, true);
    this.cb.onPotionCrafted?.(recipe);
    return true;
  }

  _spawnBooster(pos) {
    const type = BOOSTER_TYPES[Math.floor(Math.random() * BOOSTER_TYPES.length)];
    const geo = new THREE.OctahedronGeometry(0.3, 0);
    const mat = new THREE.MeshStandardMaterial({
      color: type.color,
      emissive: type.color,
      emissiveIntensity: 0.4,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(pos);
    mesh.position.y = 0.5;
    this.scene.add(mesh);
    this.pickups.push({ mesh, type: type.id, bobPhase: Math.random() * Math.PI * 2 });
  }

  _spawnCoinBurst(pos, amount) {
    const count = Math.min(6, Math.max(2, Math.ceil(amount / 8)));
    for (let i = 0; i < count; i++) {
      const geo = new THREE.CylinderGeometry(0.28, 0.28, 0.08, 10);
      const mat = new THREE.MeshStandardMaterial({
        color: 0xffd700,
        emissive: 0xc9a227,
        emissiveIntensity: 0.8,
        metalness: 0.9,
        roughness: 0.2,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.rotation.x = Math.PI / 2;
      mesh.position.copy(pos);
      mesh.position.x += (Math.random() - 0.5) * 2.5;
      mesh.position.z += (Math.random() - 0.5) * 2.5;
      mesh.position.y = 0.5;
      this.scene.add(mesh);

      const light = new THREE.PointLight(0xffd700, 0.6, 3);
      light.position.set(0, 0.2, 0);
      mesh.add(light);

      this.pickups.push({
        mesh,
        type: 'coin',
        value: Math.max(1, Math.ceil(amount / count)),
        bobPhase: Math.random() * Math.PI * 2,
      });
    }
  }

  beginAssault() {
    if (this.state !== 'prologue' && this.state !== 'scroll') return false;
    this.pickups = this.pickups.filter((p) => {
      if (p.type === 'scroll') {
        this.scene.remove(p.mesh);
        return false;
      }
      return true;
    });
    this.wave = 1;
    this.state = 'playing';
    this.waveModifier = getWaveModifier(1);
    this._startWave();
    this._notifySkinPowerState();
    this.cb.onStateChange?.();
    return true;
  }

  _spawnPrologueScroll() {
    const group = new THREE.Group();
    const roll = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.18, 0.55, 10),
      new THREE.MeshStandardMaterial({ color: 0xd8c8a0, roughness: 0.85 })
    );
    roll.rotation.z = Math.PI / 2;
    group.add(roll);
    const paper = new THREE.Mesh(
      new THREE.BoxGeometry(0.5, 0.02, 0.35),
      new THREE.MeshStandardMaterial({ color: 0xf4ecd8, roughness: 0.95 })
    );
    paper.position.y = 0.12;
    group.add(paper);
    const seal = new THREE.Mesh(
      new THREE.CylinderGeometry(0.1, 0.1, 0.04, 8),
      new THREE.MeshStandardMaterial({ color: 0xc9a227, metalness: 0.7, roughness: 0.35 })
    );
    seal.position.set(0.15, 0.16, 0);
    group.add(seal);
    const light = new THREE.PointLight(0xffd080, 0.6, 6);
    light.position.set(0, 0.8, 0);
    group.add(light);
    group.position.set(0, 0.45, -7);
    this.scene.add(group);
    this.pickups.push({ mesh: group, type: 'scroll', bobPhase: 0 });
  }

  _reload() {
    if (this.isMelee() || this.reloading || this.ammo === this.maxAmmo) return;
    this.reloading = true;
    this.cb.onReload?.();
    const reloadMs = Math.max(400, this.currentWeapon.reloadTime * (this.upgradeMult.reload ?? 1));
    setTimeout(() => {
      if (this.state !== 'playing') return;
      this.ammo = this.maxAmmo;
      this.reloading = false;
      this.cb.onAmmoChange?.(this.ammo, this.maxAmmo);
    }, reloadMs);
  }

  _spawnHitParticles(pos, color = 0xffaa44, count = 6) {
    while (this.hitParticles.length > 80) {
      const old = this.hitParticles.shift();
      this.scene.remove(old.mesh);
      old.mesh.geometry.dispose();
      old.mesh.material.dispose();
    }
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(0.06, 0.06, 0.06),
        new THREE.MeshBasicMaterial({ color })
      );
      mesh.position.copy(pos);
      const vel = new THREE.Vector3(
        (Math.random() - 0.5) * 4,
        Math.random() * 3,
        (Math.random() - 0.5) * 4,
      );
      this.scene.add(mesh);
      this.hitParticles.push({ mesh, vel, life: 0.35 });
    }
  }

  _isHeadshot(zombie, hitY) {
    const headY = zombie.mesh.position.y + (zombie.isBoss ? 2.2 : HEADSHOT_HEIGHT);
    const headR = zombie.isBoss ? 0.9 : 0.45;
    return Math.abs(hitY - headY) < headR;
  }

  _applyWeaponEffect(zombie, weapon, damage, hitY, fromBehind) {
    let dmg = damage;
    const effect = weapon.effect ?? 'none';
    if (effect === 'frost') {
      zombie.slowTimer = 2;
      zombie.slowMult = 0.45;
    } else if (effect === 'shadow' && fromBehind) {
      dmg *= 1.6;
    } else if (effect === 'runic') {
      const all = [...this.zombies, ...(this.boss ? [this.boss] : [])];
      for (const z of all) {
        if (z === zombie || z.dying) continue;
        const d = z.mesh.position.distanceTo(zombie.mesh.position);
        if (d < 4) this._damageZombie(z, Math.floor(damage * 0.35), false, hitY);
      }
      this._spawnHitParticles(zombie.mesh.position.clone().setY(hitY), weapon.accentColor ?? 0x00e5ff, 10);
    } else if (effect === 'daedric') {
      const all = [...this.zombies, ...(this.boss ? [this.boss] : [])];
      for (const z of all) {
        if (z.dying) continue;
        const d = z.mesh.position.distanceTo(zombie.mesh.position);
        if (d < 5) this._damageZombie(z, Math.floor(damage * 0.5), false, hitY);
      }
      this._spawnHitParticles(zombie.mesh.position.clone().setY(hitY), 0xff4422, 14);
    }
    return dmg;
  }

  _getEnemyHitCenter(z) {
    const p = z.mesh.position;
    const yOff = z.isBoss ? 1.5 : (z.quadruped ? 0.65 : 1.05);
    return { x: p.x, y: p.y + yOff, z: p.z };
  }

  _getAimRay(outOrigin, outDir) {
    this._raycaster.setFromCamera(this._aimNdc, this.camera);
    outOrigin.copy(this._raycaster.ray.origin);
    outDir.copy(this._raycaster.ray.direction);
    return outDir;
  }

  _findFirstZombieHit(ax, ay, az, bx, by, bz, skip = null) {
    let hitZombie = null;
    let hitT = Infinity;
    let headshot = false;
    for (const z of this._iterEnemies()) {
      if (z.dying) continue;
      if (skip && skip.has(z)) continue;
      const center = this._getEnemyHitCenter(z);
      const hitRadius = (z.hitRadius ?? (z.isBoss ? 2.2 : 1.1)) * 1.1;
      const t = segmentSphereHitT(ax, ay, az, bx, by, bz, center.x, center.y, center.z, hitRadius);
      if (t !== null && t < hitT) {
        hitT = t;
        hitZombie = z;
        const hy = ay + (by - ay) * t;
        headshot = this._isHeadshot(z, hy);
      }
    }
    return hitZombie ? { zombie: hitZombie, t: hitT, headshot } : null;
  }

  _findMeleeTarget(origin, dir) {
    const range = 4.8;
    const ex = origin.x + dir.x * range;
    const ey = origin.y + dir.y * range;
    const ez = origin.z + dir.z * range;
    const rayHit = this._findFirstZombieHit(origin.x, origin.y, origin.z, ex, ey, ez);
    if (rayHit) return rayHit;

    let best = null;
    let bestScore = Infinity;
    for (const z of this._iterEnemies()) {
      if (z.dying) continue;
      const center = this._getEnemyHitCenter(z);
      const hitRadius = (z.hitRadius ?? (z.isBoss ? 2.2 : 1.1)) * 1.15;
      const dx = center.x - origin.x;
      const dy = center.y - origin.y;
      const dz = center.z - origin.z;
      const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (dist > range + hitRadius) continue;
      const inv = dist > 0.001 ? 1 / dist : 0;
      const dot = (dx * inv) * dir.x + (dy * inv) * dir.y + (dz * inv) * dir.z;
      if (dot < 0.25) continue;
      const score = dist - dot * 1.5;
      if (score < bestScore) {
        bestScore = score;
        best = { zombie: z, t: dist / range, headshot: this._isHeadshot(z, center.y + 0.15) };
      }
    }
    return best;
  }

  _segmentBlocked(ax, ay, az, bx, by, bz) {
    const wallT = segmentWallHitT(ax, az, bx, bz, ARENA_SIZE - 0.5);
    let tMin = wallT ?? 1;
    for (const box of this.obstacleBoxes) {
      const t = segmentBoxHitT(ax, ay, az, bx, by, bz, box);
      if (t !== null && t < tMin) tMin = t;
    }
    return tMin < 1 ? tMin : null;
  }

  _primaryAttack() {
    if (this.isMelee()) this._meleeAttack();
    else this._shoot();
  }

  _meleeAttack() {
    if (this.state !== 'playing') return;
    if (document.pointerLockElement !== this.renderer.domElement) return;

    const now = this.clock.elapsedTime;
    if (now < this.meleeCooldownUntil) return;

    let damage = this.currentWeapon.damage * 1.45 * (this.upgradeMult.damage ?? 1);
    damage *= this._getPowerDamageMult();
    if (this.damageBoostStart || this.activeBoosters.damage) damage *= 2;

    const origin = this._tmpV1;
    const dir = this._tmpV2;
    this._getAimRay(origin, dir);

    this.cb.onMeleeSwing?.(this.currentWeapon.style ?? 'compact');
    this.weaponSwingX = -0.55;
    this.cameraShake = 0.05;

    const hit = this._findMeleeTarget(origin, dir);
    if (hit) {
      this._resolveHit(hit, damage, dir);
    } else if (this.gameMode === 'pvp') {
      if (this._findPvpHit(origin, dir, 'melee')) {
        this._sendPvpAttack(origin, dir, damage, 'melee');
      }
    }

    const rate = Math.max(0.18, this.currentWeapon.fireRate * 0.85 / 1000);
    this.meleeCooldownUntil = now + rate;
  }

  _shoot() {
    if (this.state === 'prologue') return;
    if (document.pointerLockElement !== this.renderer.domElement) return;
    if (!this.canShoot || this.reloading || this.ammo <= 0) {
      if (this.ammo <= 0 && !this.reloading) this._reload();
      return;
    }

    this.ammo--;
    this.cb.onAmmoChange?.(this.ammo, this.maxAmmo);
    this.canShoot = false;

    let damage = this.currentWeapon.damage * (this.upgradeMult.damage ?? 1);
    damage *= this._getPowerDamageMult();
    if (this.damageBoostStart || this.activeBoosters.damage) damage *= 2;

    const origin = this._tmpV1;
    const dir = this._tmpV2;
    this._getAimRay(origin, dir);

    this.cb.onWeaponShot?.(this.currentWeapon.style ?? 'compact');
    this.camera.rotation.x = Math.max(-1.4, Math.min(1.4, this.camera.rotation.x + 0.02));
    this.cameraShake = 0.06;
    this.weaponRecoilZ = 0.05;

    const flash = new THREE.PointLight(this.skinMuzzleColor, 3, 5);
    flash.position.copy(origin).add(dir.clone().multiplyScalar(0.5));
    this.scene.add(flash);
    setTimeout(() => this.scene.remove(flash), 60);

    const spawnDist = 0.6;
    const sx = origin.x + dir.x * spawnDist;
    const sy = origin.y + dir.y * spawnDist;
    const sz = origin.z + dir.z * spawnDist;
    const pointBlank = this.gameMode === 'pvp'
      ? null
      : this._findFirstZombieHit(origin.x, origin.y, origin.z, sx, sy, sz);
    if (pointBlank) {
      this._resolveHit(pointBlank, damage, dir);
      setTimeout(() => {
        if (this.state !== 'playing') return;
        this.canShoot = true;
      }, this.currentWeapon.fireRate);
      return;
    }

    if (this.gameMode === 'pvp') {
      if (this._findPvpHit(origin, dir, 'ranged')) {
        this._sendPvpAttack(origin, dir, damage, 'ranged');
      }
    }

    const core = new THREE.Mesh(
      new THREE.SphereGeometry(0.08, 8, 8),
      new THREE.MeshBasicMaterial({ color: this.skinBulletColor })
    );
    const trail = new THREE.Mesh(
      new THREE.CylinderGeometry(0.03, 0.05, 0.5, 6),
      new THREE.MeshBasicMaterial({ color: this.skinTrailColor, transparent: true, opacity: 0.85 })
    );
    trail.rotation.x = Math.PI / 2;
    trail.position.z = -0.3;

    const mesh = new THREE.Group();
    mesh.add(core);
    mesh.add(trail);
    mesh.position.set(sx, sy, sz);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, -1), dir);
    this.scene.add(mesh);

    this.bullets.push({
      mesh,
      dir: dir.clone(),
      speed: 90,
      damage,
      life: 2.5,
      hit: false,
      pierceLeft: this.currentWeapon.pierce ?? 1,
      hitSet: new Set(),
      weaponId: this.currentWeapon.id,
    });

    setTimeout(() => {
      if (this.state === 'gameover') return;
      this.canShoot = true;
    }, this.currentWeapon.fireRate);
  }

  _resolveHit(hit, damage, dir) {
    const z = hit.zombie;
    const hitY = z.mesh.position.y + (z.isBoss ? 1.8 : HEADSHOT_HEIGHT);
    const toZ = new THREE.Vector3().subVectors(z.mesh.position, this.player.position).normalize();
    const fromBehind = dir && dir.dot(toZ) < -0.25;
    let dmg = damage;
    if (hit.headshot) dmg *= HEADSHOT_MULT;
    const t = this.clock.elapsedTime;
    if (this.skinPowerEffects.shadowUntil && t < this.skinPowerEffects.shadowUntil) {
      dmg *= 1.55;
    }
    dmg = this._applyWeaponEffect(z, this.currentWeapon, dmg, hitY, fromBehind);
    this._damageZombie(z, dmg, hit.headshot, hitY);
    this._spawnHitParticles(z.mesh.position.clone().setY(hitY), hit.headshot ? 0xffff88 : this.skinBulletColor);
    this.cb.onHit?.(hit.headshot);
  }

  _updateBullets(dt) {
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      if (b.hit) continue;

      const pos = b.mesh.position;
      const ax = pos.x;
      const ay = pos.y;
      const az = pos.z;
      const step = b.speed * dt;
      const bx = ax + b.dir.x * step;
      const by = ay + b.dir.y * step;
      const bz = az + b.dir.z * step;

      const blockT = this._segmentBlocked(ax, ay, az, bx, by, bz);
      if (blockT !== null) {
        pos.set(ax + (bx - ax) * blockT, ay + (by - ay) * blockT, az + (bz - az) * blockT);
        this.scene.remove(b.mesh);
        this.bullets.splice(i, 1);
        continue;
      }

      const hit = this._findFirstZombieHit(ax, ay, az, bx, by, bz, b.hitSet);
      if (hit) {
        pos.set(ax + (bx - ax) * hit.t, ay + (by - ay) * hit.t, az + (bz - az) * hit.t);
        this._resolveHit(hit, b.damage, b.dir);
        b.hitSet.add(hit.zombie);
        b.pierceLeft--;
        if (b.pierceLeft <= 0) {
          this.scene.remove(b.mesh);
          this.bullets.splice(i, 1);
        }
        continue;
      }

      pos.set(bx, by, bz);
      b.life -= dt;

      if (b.life <= 0) {
        this.scene.remove(b.mesh);
        this.bullets.splice(i, 1);
      }
    }
  }

  _damageZombie(zombie, damage, headshot = false, hitY = null) {
    if (zombie.dying) return;
    zombie.hp -= damage;
    zombie.hitFlash = 0.15;
    const bodyMat = zombie.bodyMesh.material;
    bodyMat.emissive = new THREE.Color(headshot ? 0xffff44 : 0xff2200);
    bodyMat.emissiveIntensity = 0.9;

    if (zombie.isBoss) {
      this.cb.onBossHp?.(zombie.hp, zombie.maxHp);
    }

    if (zombie.hp <= 0) {
      if (zombie.zombieType?.id === 'exploder') {
        this._explodeZombie(zombie);
      }
      zombie.dying = true;
      const pos = zombie.mesh.position.clone();
      const coins = Math.floor(getCoinDrop(this.wave, zombie.isBoss) * (this.upgradeMult.coins ?? 1));
      this._spawnCoinBurst(pos, coins);
      if (Math.random() < 0.25) this._spawnBooster(pos);
      if (Math.random() < 0.18) this._spawnIngredient(pos);

      const fallDir = Math.random() > 0.5 ? 1 : -1;
      zombie.deathSpin = fallDir * 2.5;
      setTimeout(() => {
        this.scene.remove(zombie.mesh);
        if (zombie.isBoss) {
          this.boss = null;
          this.bossKills++;
          this.cb.onBossKill?.();
          this.cb.onBossHide?.();
        } else {
          this.zombies = this.zombies.filter((z) => z !== zombie);
        }
        this.cb.onEnemyCount?.(this._livingEnemyCount());
      }, 350);

      this.kills++;
      this.score += zombie.isBoss ? 500 : (headshot ? 150 : 100);
      this.cb.onKill?.(zombie.isBoss);

      if (zombie.isBoss && zombie.bossId === 'nord_dragon'
        && this.gameMode === 'survival'
        && this.wave === FINAL_DRAGON_WAVE
        && !this.endlessMode
        && !this.campaignVictoryPending) {
        this.campaignVictoryPending = true;
        setTimeout(() => this._triggerCampaignVictory(), 500);
      }
    }
  }

  _triggerCampaignVictory() {
    if (this.state !== 'playing') return;
    this.state = 'campaign_victory';
    document.exitPointerLock();
    this.cb.onSaveRun?.(null);
    this.cb.onCampaignVictory?.(this.wave, this.score);
  }

  continueEndless() {
    this.endlessMode = true;
    this.campaignVictoryPending = false;
    this.state = 'playing';
    this.waveActive = true;
    this.cb.onStateChange?.();
    this.requestPointerLock();
  }

  _explodeZombie(zombie) {
    const pos = zombie.mesh.position;
    const radius = zombie.zombieType?.explodeRadius ?? 3.5;
    if (this.player.position.distanceTo(pos) < radius) {
      this._damagePlayer(zombie.zombieType?.explodeDamage ?? 3);
    }
    this._spawnHitParticles(pos.clone().setY(1), 0xff6622, 16);
    this.cb.onExplosion?.();
  }

  _damagePlayer(amount = ZOMBIE_DAMAGE) {
    if (this.shieldHits > 0) {
      this.shieldHits--;
      this.cb.onShieldBreak?.();
      return;
    }
    let damage = amount;
    if (this.armorDamageReduction > 0) {
      damage = Math.max(1, Math.round(damage * (1 - this.armorDamageReduction)));
    }
    this.hearts -= damage;
    this.cb.onPlayerHurt?.();
    this.cb.onDamage?.(this.hearts, this.maxHearts);
    if (this.hearts <= 0) this._gameOver();
  }

  _gameOver() {
    this.state = 'gameover';
    this.cb.onSaveRun?.(null);
    this.cb.onGameOver?.(this.wave, this.score);
  }

  _checkWaveComplete() {
    if (!this.waveActive) return;
    if (this.gameMode === 'storm') return;
    const bossAlive = this.boss && !this.boss.dying;
    if (this._spawned >= this.zombiesRemaining && this._countLivingZombies() === 0 && !bossAlive) {
      this.waveActive = false;
      if (this.wave >= 3 && !this._sprintedThisWave) {
        this.cb.onDailyStat?.('waves_nosprint', this.wave);
      }
      const bonus = Math.floor((20 + this.wave * 15) * (this.upgradeMult.coins ?? 1));
      this.coins += bonus;
      this.state = 'wave_clear';
      this.cb.onCoinsChange?.(this.coins);
      this.cb.onWaveClear?.(this.wave, bonus);
    }
  }

  nextWave() {
    const armor = this.armor ?? this.shop?.getArmor();
    if (armor?.regenOnWave) {
      this.hearts = Math.min(this.maxHearts, this.hearts + armor.regenOnWave);
      this.cb.onDamage?.(this.hearts, this.maxHearts);
      this.cb.onArmorRegen?.(armor.regenOnWave);
    }
    this.wave++;
    this.state = 'playing';
    this._startWave();
    this.cb.onStateChange?.();
  }

  addCoins(amount) {
    this.coins += amount;
    this.cb.onCoinsChange?.(this.coins);
  }

  spendCoins(amount) {
    if (this.coins < amount) return false;
    this.coins -= amount;
    this.cb.onCoinsChange?.(this.coins);
    return true;
  }

  buyAndEquipWeapon(weaponId) {
    if (this.shop.owned.has(weaponId)) {
      this.shop.equip(weaponId);
      this._equipWeapon(this.shop.getWeapon());
      return true;
    }
    const result = this.shop.buy(weaponId, this.coins);
    if (!result.ok) return false;
    if (!this.spendCoins(result.cost)) return false;
    this.shop.acquireWeapon(weaponId);
    this.shop.equip(weaponId);
    this._equipWeapon(this.shop.getWeapon());
    return true;
  }

  buyAndEquipSkin(skinId) {
    if (this.shop.ownedSkins.has(skinId)) {
      this.shop.equipSkin(skinId);
      this._applySkin(this.shop.getSkin());
      return true;
    }
    const result = this.shop.buySkin(skinId, this.coins);
    if (!result.ok) return false;
    if (!this.spendCoins(result.cost)) return false;
    this.shop.acquireSkin(skinId);
    this.shop.equipSkin(skinId);
    this._applySkin(this.shop.getSkin());
    return true;
  }

  buyAndEquipArmor(armorId) {
    if (this.shop.ownedArmors.has(armorId)) {
      this.shop.equipArmor(armorId);
      this._applyArmor(this.shop.getArmor());
      return true;
    }
    const result = this.shop.buyArmor(armorId, this.coins);
    if (!result.ok) return false;
    if (!this.spendCoins(result.cost)) return false;
    this.shop.acquireArmor(armorId);
    this.shop.equipArmor(armorId);
    this._applyArmor(this.shop.getArmor());
    return true;
  }

  _applyArmor(armor) {
    const oldArmor = this.armor;
    this.armor = armor;
    const dailyBonus = this.dailyBonusHearts ?? 0;
    const newMax = MAX_HEARTS + armor.extraHearts + dailyBonus + (this.upgradeMult.maxHeartsBonus ?? 0);
    const heartGain = armor.extraHearts - (oldArmor?.extraHearts ?? 0);
    this.maxHearts = newMax;
    if (heartGain > 0) this.hearts = Math.min(newMax, this.hearts + heartGain);
    else this.hearts = Math.min(newMax, this.hearts);
    this.armorDamageReduction = armor.damageReduction ?? 0;
    this._applyArmorVisual(armor);
    this.cb.onArmorChange?.(armor);
    this.cb.onDamage?.(this.hearts, this.maxHearts);
  }

  _spawnSpitterProjectile(zombie) {
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.2, 6, 6),
      new THREE.MeshBasicMaterial({ color: 0x66ff44 })
    );
    mesh.position.copy(zombie.mesh.position).setY(1.2);
    this.scene.add(mesh);
    const dir = new THREE.Vector3()
      .subVectors(this.player.position, zombie.mesh.position)
      .normalize();
    this.projectiles.push({ mesh, dir, speed: 12, life: 3, damage: 2, fromSpitter: true });
  }

  _updateBossAbility(z, dt) {
    if (!z.isBoss) return;
    z.abilityCooldown -= dt;
    if (z.abilityCooldown > 0) return;
    const dist = z.mesh.position.distanceTo(this.player.position);

    if (z.bossId === 'ice_giant' && dist < 18) {
      z.abilityCooldown = 6;
      if (dist < 8) this._damagePlayer(3);
      this._spawnHitParticles(z.mesh.position.clone().setY(1), 0x88ccff, 20);
      this.cb.onBossShockwave?.();
    } else if (z.bossId === 'liche' && dist < 22 && this.gameMode !== 'boss_rush') {
      z.abilityCooldown = 8;
      for (let i = 0; i < 2; i++) this._spawnZombie(false, pickZombieType(this.wave));
      this.cb.onBossSummon?.();
    } else if (z.bossId === 'dragon' && dist < 20 && dist > 5) {
      z.abilityCooldown = 5;
      z.chargeDir = new THREE.Vector3()
        .subVectors(this.player.position, z.mesh.position)
        .normalize();
      z.chargeTimer = 1.2;
      z.speed *= 2.5;
    } else if (z.bossId === 'nord_dragon') {
      z.abilityCooldown = 3.2;
      if (dist < 16) {
        this._damagePlayer(5);
        this._spawnHitParticles(z.mesh.position.clone().setY(1.6), 0xff4400, 28);
        this.cb.onBossLightning?.();
      }
      if (dist < 32 && dist > 8) {
        z.chargeDir = new THREE.Vector3()
          .subVectors(this.player.position, z.mesh.position)
          .normalize();
        z.chargeTimer = 1.5;
        z.speed *= 3.2;
      }
      if (dist < 28 && this.gameMode !== 'boss_rush' && Math.random() < 0.12) {
        this._spawnZombie(false, pickZombieType(this.wave));
        this.cb.onBossSummon?.();
      }
    }
  }

  _iterEnemies() {
    this._zombieScratch.length = 0;
    for (const z of this.zombies) this._zombieScratch.push(z);
    if (this.boss) this._zombieScratch.push(this.boss);
    return this._zombieScratch;
  }

  requestPointerLock() {
    this.renderer.domElement.focus({ preventScroll: true });
    this.renderer.domElement.requestPointerLock();
  }

  update() {
    requestAnimationFrame(() => this.update());
    const dt = Math.min(this.clock.getDelta(), 0.033);

    if (this.state === 'playing' || this.state === 'prologue') {
      this._updatePlayer(dt);
      if (this.state === 'playing') {
        if (this.gameMode === 'pvp') {
          this._updatePvpOpponent(dt);
          this._updateBullets(dt);
          this._updateHitParticles(dt);
        } else {
          this._updateZombies(dt);
          this._updateBullets(dt);
          this._updateProjectiles(dt);
          this._updateHitParticles(dt);
          this._updateSpawning(dt);

          if (this.gameMode === 'storm') {
            this.stormTimeLeft -= dt;
            this.cb.onGameMode?.(this.gameMode, this.stormTimeLeft);
            if (this.stormTimeLeft <= 0) this._gameOver();
            this._stormWaveTimer = (this._stormWaveTimer ?? 0) + dt;
            if (this._stormWaveTimer > 45) {
              this._stormWaveTimer = 0;
              this.wave++;
              this.waveModifier = getWaveModifier(this.wave);
              this.cb.onWaveModifier?.(this.waveModifier);
              this.cb.onWaveStart?.(this.wave, this._livingEnemyCount());
            }
          }

          this._saveTimer += dt;
          if (this._saveTimer > 8) {
            this._saveTimer = 0;
            this.cb.onSaveRun?.(this.getSaveData());
          }

          this._musicIntensityTimer += dt;
          if (this._musicIntensityTimer > 0.5) {
            this._musicIntensityTimer = 0;
            const intensity = Math.min(1, 0.35 + this.wave * 0.05 + (this.maxHearts - this.hearts) * 0.08);
            this.cb.onMusicIntensity?.(intensity);
          }

          this._checkWaveComplete();
          this._updateBoosterTimers(dt);
        }
        this._updateSkinPower(dt);

        if (this.mouseDown && document.pointerLockElement === this.renderer.domElement) {
          this._primaryAttack();
        }
      }

      if (this.gameMode !== 'pvp') this._updatePickups(dt);
    }

    if (this.state === 'playing' || this.state === 'prologue') {
      const time = this.clock.elapsedTime;
      for (const t of this.torches) {
        t.light.intensity = t.base + Math.sin(time * 5 + t.phase) * 0.15;
      }
    }

    if (this.cameraShake > 0) {
      this.cameraShake *= 0.85;
      const intensity = this.cameraShake;
      this.shakeX = (Math.random() - 0.5) * intensity * 0.08;
      this.shakeY = (Math.random() - 0.5) * intensity * 0.06;
      if (this.cameraShake < 0.005) {
        this.cameraShake = 0;
        this.shakeX = 0;
        this.shakeY = 0;
      }
    }
    if (this.state === 'cinematic') {
      /* cinématique mise à jour par prologue-cinematic.js (RAF dédié) */
    } else {
      this.camera.position.set(this.shakeX, this.cameraEyeHeight + this.shakeY + this.cameraBobY, 0);
    }

    if (this.weaponRecoilZ > 0.001) {
      this.weaponRecoilZ *= 0.75;
    } else {
      this.weaponRecoilZ = 0;
    }

    if (this.weaponSwingX < -0.002) {
      this.weaponSwingX *= 0.78;
      this.weaponSwingX += 0.018;
    } else {
      this.weaponSwingX = 0;
    }

    if (this.state === 'playing' || this.state === 'prologue') {
      for (const p of this.pickups) {
        p.bobPhase += dt * 3;
        const baseY = p.type === 'coin' ? 0.55 : p.type === 'scroll' ? 0.45 : p.type === 'ingredient' ? 0.2 : 0.4;
        p.mesh.position.y = baseY + Math.sin(p.bobPhase) * 0.2;
        p.mesh.rotation.y += dt * 2.5;
      }
    }

    this.renderer.render(this.scene, this.camera);
  }

  _updateBoosterTimers(dt) {
    for (const key of Object.keys(this.activeBoosters)) {
      this.activeBoosters[key] -= dt;
      if (this.activeBoosters[key] <= 0) {
        delete this.activeBoosters[key];
        this.cb.onBoosterEnd?.(key);
      }
    }
    this.cb.onBoostersUpdate?.(this.activeBoosters);
  }

  _updatePlayer(dt) {
    const dir = this._moveDir;
    dir.set(0, 0, 0);
    if (this.keys['KeyW']) dir.z -= 1;
    if (this.keys['KeyS']) dir.z += 1;
    if (this.keys['KeyA']) dir.x -= 1;
    if (this.keys['KeyD']) dir.x += 1;

    let speed = PLAYER_SPEED * (this.upgradeMult.speed ?? 1);
    if (this.gameMode === 'pvp' && this.clock.elapsedTime < this.pvpPeerSlowUntil) {
      speed *= 0.55;
    }
    if (this.keys['ShiftLeft'] || this.keys['ShiftRight']) {
      speed *= SPRINT_MULT;
      this._sprintedThisWave = true;
    }
    if (this.activeBoosters.speed) speed *= 1.5;

    if (dir.lengthSq() > 0) {
      if (!this._wasMoving && this.fpBodyParts) this.fpBodyParts._walkBlend = 1;
      this._wasMoving = true;
      dir.normalize();
      dir.applyAxisAngle(this._tmpV2.set(0, 1, 0), this.player.rotation.y);
      const nx = this.player.position.x + dir.x * speed * dt;
      const nz = this.player.position.z + dir.z * speed * dt;
      const pad = 0.45;
      if (!this._collidesObstacle(nx, nz, pad)) {
        this.player.position.x = nx;
        this.player.position.z = nz;
      } else if (!this._collidesObstacle(nx, this.player.position.z, pad)) {
        this.player.position.x = nx;
      } else if (!this._collidesObstacle(this.player.position.x, nz, pad)) {
        this.player.position.z = nz;
      }
      this.isMoving = true;
    } else {
      this._wasMoving = false;
      this.isMoving = false;
    }

    this._animatePlayerBody(dt);

    const limit = ARENA_SIZE - 1.5;
    this.player.position.x = Math.max(-limit, Math.min(limit, this.player.position.x));
    this.player.position.z = Math.max(-limit, Math.min(limit, this.player.position.z));

    this._checkBridgeHazard();
  }

  _checkBridgeHazard() {
    if (this.arenaId !== 'bridge' || this.state !== 'playing') return;
    if (Math.abs(this.player.position.x) > BRIDGE_DECK_HALF_WIDTH + 0.15) {
      this.cb.onBridgeFall?.();
      this._damagePlayer(this.maxHearts);
    }
  }

  _animatePlayerBody(dt) {
    if (!this.fpBodyParts) return;
    if (this._playerPowerPose) return;

    const sprint = !!(this.keys['ShiftLeft'] || this.keys['ShiftRight']);
    const phaseSpeed = sprint ? 13 : 9.5;
    if (this.isMoving) this.walkPhase += dt * phaseSpeed;

    animateMinecraftWalk(this.fpBodyParts, this.walkPhase, this.isMoving, { dt, sprint });

    const blend = this.fpBodyParts._walkBlend ?? (this.isMoving ? 1 : 0);
    this.cameraBobY = getWalkBobOffset(this.walkPhase, this.isMoving, sprint, blend);

    if (this.fpBody) {
      this.fpBody.position.y = -0.05 - this.cameraBobY * 0.2;
      this.fpBody.rotation.z = Math.sin(this.walkPhase * (sprint ? 1.45 : 1)) * 0.025 * blend;
      this.fpBody.rotation.x = 0.03 * blend;
    }

    const weaponBob = this.isMoving
      ? Math.sin(this.walkPhase * (sprint ? 2.9 : 2)) * (sprint ? 0.022 : 0.016) * blend
      : 0;
    const weaponSway = this.isMoving
      ? Math.sin(this.walkPhase * (sprint ? 1.45 : 1)) * 0.009 * blend
      : 0;
    const off = this.weaponViewOffset;
    if (this.weaponGroup) {
      this.weaponGroup.position.set(
        off.x + weaponSway,
        off.y + weaponBob,
        off.z + this.weaponRecoilZ,
      );
      this.weaponGroup.rotation.z = -weaponSway * 0.6;
      this.weaponGroup.rotation.x = (this.isMoving ? Math.sin(this.walkPhase * 2) * 0.012 * blend : 0) + this._powerCastPitch;
      this.weaponGroup.rotation.y = this.weaponSwingX;
    }
  }

  _updateSpawning(dt) {
    if (!this.waveActive && this.gameMode !== 'storm') return;

    if (this.gameMode === 'storm') {
      this._spawnTimer += dt;
      const interval = Math.max(0.35, 1.8 - this.wave * 0.08);
      if (this._spawnTimer >= interval) {
        this._spawnTimer = 0;
        this._spawnZombie(false);
        if (Math.random() < 0.03 + this.wave * 0.005) {
          this._spawnZombie(true);
        }
        this.cb.onEnemyCount?.(this._livingEnemyCount());
      }
      return;
    }

    if (this.gameMode === 'boss_rush' && !this.bossSpawned) {
      this.bossSpawned = true;
      this._spawnZombie(true);
      this.cb.onEnemyCount?.(this._livingEnemyCount());
      return;
    }

    if (this._spawned < this.zombiesRemaining) {
      this._spawnTimer += dt;
      if (this._spawnTimer >= this._spawnInterval) {
        this._spawnTimer = 0;
        this._spawnZombie(false);
        this._spawned++;
        this.cb.onEnemyCount?.(this.zombiesRemaining - this._spawned + this._livingEnemyCount());
      }
    } else if (!this.bossSpawned && this._countLivingZombies() <= 2) {
      this.bossSpawned = true;
      this._spawnZombie(true);
      this.cb.onEnemyCount?.(this._livingEnemyCount());
    }
  }

  _collidesObstacle(x, z, pad = 0.5) {
    for (const box of this.obstacleBoxes) {
      if (x > box.x - box.hx - pad && x < box.x + box.hx + pad &&
          z > box.z - box.hz - pad && z < box.z + box.hz + pad) return true;
    }
    return false;
  }

  _findSafeSpawn(radius = 3) {
    if (!this._collidesObstacle(0, 0, 0.45)) return { x: 0, z: 0 };
    for (let ring = 1; ring <= 8; ring++) {
      for (let a = 0; a < 12; a++) {
        const angle = (a / 12) * Math.PI * 2;
        const x = Math.cos(angle) * ring * 1.8;
        const z = Math.sin(angle) * ring * 1.8;
        if (Math.abs(x) > ARENA_SIZE - 2 || Math.abs(z) > ARENA_SIZE - 2) continue;
        if (!this._collidesObstacle(x, z, 0.45)) return { x, z };
      }
    }
    return { x: 0, z: 0 };
  }

  _placePlayerAtSpawn() {
    const spawn = this._findSafeSpawn();
    this.player.position.set(spawn.x, 0, spawn.z);
  }

  _setupPvpOpponent() {
    if (this.pvpOpponent) {
      this.scene.remove(this.pvpOpponent);
      this.pvpOpponent = null;
    }
    const tp = buildThirdPersonBody();
    this.pvpOpponent = tp.group;
    this.pvpOpponentParts = tp.parts;
    this._applyPvpOpponentCosmetics(this.pvpPeerState ?? {});
    const oppSpawn = this.pvpSlot === 0 ? PVP_SPAWN_B : PVP_SPAWN_A;
    this.pvpOpponent.position.set(oppSpawn.x, 0, oppSpawn.z);
    this.pvpOpponent.rotation.y = oppSpawn.rotY;
    this.scene.add(this.pvpOpponent);
    this.pvpPeerState = { x: oppSpawn.x, z: oppSpawn.z, rotY: oppSpawn.rotY, camX: 0 };
  }

  _applyPvpOpponentCosmetics(state = {}) {
    if (!this.pvpOpponentParts) return;
    const skin = SKINS.find((s) => s.id === state.skinId) ?? SKINS[0];
    applySkinToBodyParts(this.pvpOpponentParts, skin);
    if (state.armorId) {
      const armor = ARMORS.find((a) => a.id === state.armorId);
      if (armor) applyArmorToBodyParts(this.pvpOpponentParts, armor);
    }
  }

  _findPvpHit(origin, dir, mode) {
    if (!this.pvpPeerState) return false;
    const tx = this.pvpPeerState.x;
    const tz = this.pvpPeerState.z;
    const ty = 1.35;
    const toX = tx - origin.x;
    const toY = ty - origin.y;
    const toZ = tz - origin.z;
    const dist = Math.sqrt(toX * toX + toY * toY + toZ * toZ);
    const maxRange = mode === 'melee' ? 6.5 : 45;
    if (dist > maxRange || dist < 0.3) return false;
    const dot = (toX * dir.x + toY * dir.y + toZ * dir.z) / dist;
    const minDot = mode === 'melee' ? 0.55 : 0.88;
    return dot >= minDot;
  }

  _updatePvpOpponent(dt) {
    if (!this.pvpOpponent || !this.pvpPeerState) return;
    const s = this.pvpPeerState;
    const lerp = Math.min(1, dt * 12);
    this.pvpOpponent.position.x += (s.x - this.pvpOpponent.position.x) * lerp;
    this.pvpOpponent.position.z += (s.z - this.pvpOpponent.position.z) * lerp;
    let dr = s.rotY - this.pvpOpponent.rotation.y;
    while (dr > Math.PI) dr -= Math.PI * 2;
    while (dr < -Math.PI) dr += Math.PI * 2;
    this.pvpOpponent.rotation.y += dr * lerp;
    if (!this._opponentPowerPose) {
      animateMinecraftWalk(this.pvpOpponentParts, this.clock.elapsedTime * 8, true, { dt, sprint: false });
    }
  }

  updatePvpPeerState(state) {
    if (!this.pvpPeerState) return;
    const prevSkin = this.pvpPeerState.skinId;
    const prevArmor = this.pvpPeerState.armorId;
    Object.assign(this.pvpPeerState, state);
    if (state.skinId !== prevSkin || state.armorId !== prevArmor) {
      this._applyPvpOpponentCosmetics(this.pvpPeerState);
    }
    if (state.hearts != null) {
      this.pvpOpponentHearts = state.hearts;
      this.cb.onPvpOpponentDamage?.(this.pvpOpponentHearts, this.pvpRules === 'equipped' ? this.maxHearts : PVP_MAX_HEARTS);
    }
  }

  applyPvpDebuff(effect, duration = 2) {
    if (effect === 'slow') {
      this.pvpPeerSlowUntil = this.clock.elapsedTime + duration;
      this.cb.onPvpDebuff?.('slow', duration);
    }
  }

  showOpponentPower(powerId) {
    this._startOpponentPowerPose(powerId || 'war_cry', 1.05);
  }

  _sendPvpAttack(origin, dir, damage, mode) {
    if (!this.pvpNetwork || this.pvpEnded || this.gameMode !== 'pvp') return;
    this.pvpNetwork.sendAttack({
      ox: origin.x,
      oy: origin.y,
      oz: origin.z,
      dx: dir.x,
      dy: dir.y,
      dz: dir.z,
      mode,
      weaponId: this.currentWeapon?.id,
      damageMult: this.pvpRules === 'equipped' ? (this.upgradeMult.damage ?? 1) : 1,
    });
  }

  applyPvpDamage(amount, hearts, headshot) {
    if (this.pvpEnded) return;
    this.hearts = hearts;
    this.cb.onPlayerHurt?.();
    this.cb.onDamage?.(this.hearts, this.maxHearts);
    if (headshot) this.cb.onHit?.(true);
    else this.cb.onHit?.(false);
  }

  endPvp(won, matchMsg = null) {
    if (this.pvpEnded) return;
    this.pvpEnded = true;
    this.state = 'gameover';
    document.exitPointerLock();
    this.pvpNetwork?.leaveRoom();
    if (this.pvpOpponent) {
      this.scene.remove(this.pvpOpponent);
      this.pvpOpponent = null;
    }
    this.cb.onPvpEnd?.(won, matchMsg);
  }

  getPvpStatePayload() {
    return {
      x: this.player.position.x,
      z: this.player.position.z,
      rotY: this.player.rotation.y,
      camX: this.camera.rotation.x,
      hearts: this.hearts,
      skinId: this.shop?.equippedSkin ?? 'nord_default',
      armorId: this.shop?.equippedArmor ?? null,
      weaponId: this.currentWeapon?.id ?? 'iron_pistol',
    };
  }

  _updateProjectiles(dt) {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.mesh.position.add(p.dir.clone().multiplyScalar(p.speed * dt));
      p.life -= dt;
      const dist = p.mesh.position.distanceTo(this.player.position.clone().setY(p.mesh.position.y));
      if (dist < 1.2) {
        this._damagePlayer(p.damage ?? 2);
        this.scene.remove(p.mesh);
        this.projectiles.splice(i, 1);
        continue;
      }
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        this.projectiles.splice(i, 1);
      }
    }
  }

  _updateHitParticles(dt) {
    for (let i = this.hitParticles.length - 1; i >= 0; i--) {
      const p = this.hitParticles[i];
      p.life -= dt;
      p.mesh.position.add(p.vel.clone().multiplyScalar(dt));
      p.vel.y -= 9 * dt;
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        this.hitParticles.splice(i, 1);
      }
    }
  }

  _updateZombies(dt) {
    const px = this.player.position.x;
    const pz = this.player.position.z;
    const now = this.clock.elapsedTime;
    const all = this._iterEnemies();

    for (const z of all) {
      if (z.dying) {
        z.mesh.rotation.x += z.deathSpin * dt;
        z.mesh.position.y = Math.max(-0.3, z.mesh.position.y - dt * 2);
        continue;
      }

      if (z.slowTimer > 0) {
        z.slowTimer -= dt;
        if (z.slowTimer <= 0) {
          z.slowMult = 1;
          this._removeFrostRing(z);
          if (z.bodyMesh?.material) z.bodyMesh.material.emissiveIntensity = 0;
        }
      } else if (z._frostUntil && now >= z._frostUntil) {
        this._removeFrostRing(z);
      }

      if (z.hitFlash > 0) {
        z.hitFlash -= dt;
        if (z.hitFlash <= 0 && z.bodyMesh) {
          z.bodyMesh.material.emissiveIntensity = 0;
        }
      }

      const moveSpeed = z.speed * (z.slowMult ?? 1);
      z.animPhase += dt * moveSpeed * (z.quadruped ? 0.75 : 0.95);
      if (z.isBoss) this._updateBossAbility(z, dt);

      const zx = z.mesh.position.x;
      const zz = z.mesh.position.z;
      const dx = px - zx;
      const dz = pz - zz;
      const dist = Math.sqrt(dx * dx + dz * dz);

      this._tmpV1.set(px, z.mesh.position.y, pz);
      z.mesh.lookAt(this._tmpV1);

      const isMoving = dist > (z.quadruped ? 2.0 : 1.4) && z.chargeTimer <= 0;
      let isAttacking = false;

      const hearRange = z.isBoss ? 30 : 24;
      if (dist < hearRange && this.state === 'playing') {
        z.groanCooldown -= dt;
        if (z.groanCooldown <= 0) {
          const proximity = Math.max(0, 1 - dist / hearRange);
          this.cb.onZombieGroan?.(z.isBoss, proximity);
          const base = z.isBoss ? 2.5 : 4;
          z.groanCooldown = base + Math.random() * 3 - proximity * 2.5;
        }
      }

      if (z.zombieType?.ranged && dist > 4 && dist < (z.zombieType.range ?? 15)) {
        z.attackCooldown -= dt;
        if (z.attackCooldown <= 0) {
          z.attackCooldown = 2.2;
          this._spawnSpitterProjectile(z);
        }
      }

      if (z.chargeTimer > 0) {
        z.chargeTimer -= dt;
        z.mesh.position.x += z.chargeDir.x * moveSpeed * 2.2 * dt;
        z.mesh.position.z += z.chargeDir.z * moveSpeed * 2.2 * dt;
        if (z.chargeTimer <= 0) z.speed /= 2.5;
        z.mesh.position.y = animateZombieLocomotion(z, { moving: true, attacking: false, dt });
      } else if (isMoving) {
        const inv = 1 / dist;
        const nx = zx + dx * inv * moveSpeed * dt;
        const nz = zz + dz * inv * moveSpeed * dt;
        if (!this._collidesObstacle(nx, nz, 0.8)) {
          z.mesh.position.x = nx;
          z.mesh.position.z = nz;
        }
        z.mesh.position.y = animateZombieLocomotion(z, { moving: true, attacking: false, dt });
      } else {
        z.attackCooldown -= dt;
        if (z.attackCooldown <= 0) {
          z.attackCooldown = z.isBoss ? 1.2 : 1.5;
          isAttacking = true;
          this._damagePlayer();
        }
        z.mesh.position.y = animateZombieLocomotion(z, { moving: false, attacking: isAttacking, dt });
      }
    }
  }

  _updatePickups(dt) {
    const px = this.player.position.x;
    const pz = this.player.position.z;
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const p = this.pickups[i];
      const dx = px - p.mesh.position.x;
      const dz = pz - p.mesh.position.z;
      const dist = Math.sqrt(dx * dx + dz * dz);
      const pickupRange = p.type === 'coin' ? 2.2 : p.type === 'scroll' ? 2.8 : p.type === 'ingredient' ? 2 : 1.8;
      if (dist < pickupRange) {
        this._collectPickup(p);
        this.scene.remove(p.mesh);
        this.pickups.splice(i, 1);
      }
    }
  }

  _collectPickup(p) {
    if (p.type === 'scroll') {
      if (document.pointerLockElement) document.exitPointerLock();
      this.cb.onScrollFound?.();
      return;
    }
    if (p.type === 'coin') {
      this.coins += p.value;
      this.coinsCollected += p.value;
      this.score += p.value;
      this.cb.onCoinsChange?.(this.coins);
      this.cb.onDailyStat?.('coins', this.coinsCollected);
      this.cb.onCoinPickup?.(p.value);
    } else if (p.type === 'ingredient') {
      this._addIngredient(p.ingredientId);
      this.cb.onIngredientPickup?.(p.ingredientId);
    } else {
      this._applyBooster(p.type);
    }
  }

  _applyBooster(type, silent = false) {
    switch (type) {
      case 'health':
        this.hearts = Math.min(this.maxHearts, this.hearts + 3);
        this.cb.onDamage?.(this.hearts, this.maxHearts);
        break;
      case 'damage':
        this.activeBoosters.damage = 10;
        break;
      case 'speed':
        this.activeBoosters.speed = 10;
        break;
      case 'shield':
        this.shieldHits = 2;
        break;
      case 'coins':
        this.coins += 30;
        this.cb.onCoinsChange?.(this.coins);
        break;
    }
    if (!silent) this.cb.onBoosterPickup?.(type);
  }

  getStats() {
    return {
      wave: this.wave,
      coins: Math.max(this.coins, this.coinsCollected),
      kills: this.kills,
      bossKills: this.bossKills,
      score: this.score,
      hearts: this.hearts,
      gameMode: this.gameMode,
    };
  }
}
