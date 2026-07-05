import * as THREE from 'three';

function darkenHex(hex, factor = 0.85) {
  const r = Math.floor(((hex >> 16) & 0xff) * factor);
  const g = Math.floor(((hex >> 8) & 0xff) * factor);
  const b = Math.floor((hex & 0xff) * factor);
  return (r << 16) | (g << 8) | b;
}

function skinMat(color, roughness = 0.92) {
  return new THREE.MeshStandardMaterial({
    color,
    emissive: 0x000000,
    roughness,
    metalness: 0.02,
  });
}

function clothMat(color) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: 0.95,
    metalness: 0,
  });
}

function bloodMat() {
  return new THREE.MeshStandardMaterial({
    color: 0x5a0a0a,
    roughness: 0.7,
    metalness: 0.05,
    emissive: 0x2a0000,
    emissiveIntensity: 0.15,
  });
}

function pickSkinTone(isBoss) {
  const tones = isBoss
    ? [0x5c4a48, 0x4a3a38, 0x3d3530]
    : [0x8a9a7b, 0x7a8a6e, 0x6b7a62, 0x8b8070, 0x6e7568, 0x9a8a7a];
  return tones[Math.floor(Math.random() * tones.length)];
}

function addBloodStain(parent, x, y, z, sx, sy, rotY = 0) {
  const stain = new THREE.Mesh(
    new THREE.CircleGeometry(1, 8),
    bloodMat()
  );
  stain.scale.set(sx, sy, 1);
  stain.position.set(x, y, z);
  stain.rotation.y = rotY;
  parent.add(stain);
}

function buildArm(s, side, skinColor, forward = true) {
  const arm = new THREE.Group();
  const upper = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.09 * s, 0.32 * s, 4, 8),
    skinMat(skinColor)
  );
  upper.rotation.z = side * (forward ? 0.9 : 0.5);
  upper.rotation.x = forward ? -0.6 : 0.2;
  upper.position.set(side * 0.38 * s, 1.15 * s, forward ? 0.18 * s : -0.05 * s);
  upper.castShadow = true;
  arm.add(upper);

  const forearm = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.075 * s, 0.28 * s, 4, 8),
    skinMat(darkenHex(skinColor, 0.92))
  );
  forearm.rotation.z = side * (forward ? 0.4 : 1.1);
  forearm.rotation.x = forward ? -0.9 : 0.5;
  forearm.position.set(side * 0.55 * s, 0.88 * s, forward ? 0.42 * s : 0.05 * s);
  forearm.castShadow = true;
  arm.add(forearm);

  // Main décharnée
  const hand = new THREE.Mesh(
    new THREE.BoxGeometry(0.1 * s, 0.06 * s, 0.12 * s),
    skinMat(0x7a6a5a)
  );
  hand.position.set(side * 0.62 * s, 0.72 * s, forward ? 0.58 * s : 0.12 * s);
  hand.rotation.x = forward ? -0.4 : 0.2;
  hand.castShadow = true;
  arm.add(hand);

  // Doigts crochus
  for (let i = 0; i < 4; i++) {
    const finger = new THREE.Mesh(
      new THREE.BoxGeometry(0.02 * s, 0.02 * s, 0.07 * s),
      skinMat(0x6a5a4a)
    );
    finger.position.set(
      side * (0.58 + i * 0.025) * s,
      0.7 * s,
      forward ? (0.64 + i * 0.01) * s : (0.16 + i * 0.008) * s
    );
    finger.rotation.x = -0.6;
    arm.add(finger);
  }

  // Os exposé (aléatoire)
  if (Math.random() < 0.35) {
    const bone = new THREE.Mesh(
      new THREE.CylinderGeometry(0.025 * s, 0.03 * s, 0.12 * s, 6),
      new THREE.MeshStandardMaterial({ color: 0xd8d0c0, roughness: 0.6 })
    );
    bone.position.set(side * 0.52 * s, 0.95 * s, forward ? 0.35 * s : 0.08 * s);
    bone.rotation.z = side * 0.8;
    arm.add(bone);
  }

  return arm;
}

function buildLeg(s, side, skinColor, pantsColor) {
  const leg = new THREE.Group();
  const thigh = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.11 * s, 0.34 * s, 4, 8),
    clothMat(pantsColor)
  );
  thigh.position.set(side * 0.16 * s, 0.52 * s, 0);
  thigh.castShadow = true;
  leg.add(thigh);

  const shin = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.09 * s, 0.32 * s, 4, 8),
    clothMat(darkenHex(pantsColor, 0.88))
  );
  shin.position.set(side * 0.16 * s, 0.18 * s, 0);
  shin.castShadow = true;
  leg.add(shin);

  const foot = new THREE.Mesh(
    new THREE.BoxGeometry(0.12 * s, 0.07 * s, 0.22 * s),
    skinMat(0x5a5048)
  );
  foot.position.set(side * 0.16 * s, 0.035 * s, 0.04 * s);
  foot.castShadow = true;
  leg.add(foot);

  // Jambe blessée
  if (Math.random() < 0.3) {
    addBloodStain(leg, side * 0.16 * s, 0.3 * s, 0.06 * s, 0.08 * s, 0.12 * s);
  }

  return leg;
}

function metalMat(color, metalness = 0.8) {
  return new THREE.MeshStandardMaterial({ color, metalness, roughness: 0.35 });
}

function glowMat(color, intensity = 1) {
  return new THREE.MeshStandardMaterial({
    color,
    emissive: color,
    emissiveIntensity: intensity,
    roughness: 0.3,
  });
}

function buildBaseHumanoid(s, skinColor, shirtColor, pantsColor, opts = {}) {
  const group = new THREE.Group();
  const torso = new THREE.Mesh(
    new THREE.BoxGeometry(0.52 * s, 0.65 * s, 0.28 * s),
    skinMat(skinColor)
  );
  torso.position.y = 1.05 * s;
  torso.castShadow = true;
  group.add(torso);

  const shirt = new THREE.Mesh(
    new THREE.BoxGeometry(0.56 * s, 0.55 * s, 0.3 * s),
    clothMat(shirtColor)
  );
  shirt.position.y = 1.1 * s;
  shirt.castShadow = true;
  group.add(shirt);

  const pelvis = new THREE.Mesh(
    new THREE.BoxGeometry(0.44 * s, 0.22 * s, 0.26 * s),
    clothMat(pantsColor)
  );
  pelvis.position.y = 0.68 * s;
  pelvis.castShadow = true;
  group.add(pelvis);

  const { head, skull } = buildHead(s, true, skinColor, opts);
  group.add(head);

  const armL = buildArm(s, -1, skinColor, true);
  const armR = buildArm(s, 1, skinColor, true);
  const legL = buildLeg(s, -1, skinColor, pantsColor);
  const legR = buildLeg(s, 1, skinColor, pantsColor);
  group.add(armL, armR, legL, legR);

  return { group, torso, skull, limbs: [armL, armR, legL, legR, head] };
}

function buildHead(s, isBoss, skinColor, opts = {}) {
  const head = new THREE.Group();
  const eyeColor = opts.eyeColor ?? (isBoss ? 0xff2200 : 0xccaa44);
  const eyeEmissive = opts.eyeEmissive ?? (isBoss ? 0xff1100 : 0x665522);
  const eyeIntensity = opts.eyeIntensity ?? (isBoss ? 1.2 : 0.5);
  const skullScale = opts.skullScale ?? [1, 1.08, 0.95];

  const skull = new THREE.Mesh(
    new THREE.SphereGeometry(0.22 * s, 12, 10),
    skinMat(skinColor)
  );
  skull.scale.set(...skullScale);
  skull.position.y = 1.62 * s;
  skull.castShadow = true;
  head.add(skull);

  if (!opts.skeletal) {
    const jaw = new THREE.Mesh(
      new THREE.BoxGeometry(0.18 * s, 0.1 * s, 0.14 * s),
      skinMat(darkenHex(skinColor, 0.8))
    );
    jaw.position.set(0, 1.5 * s, 0.06 * s);
    jaw.rotation.x = 0.25;
    head.add(jaw);

    const mouth = new THREE.Mesh(
      new THREE.BoxGeometry(0.1 * s, 0.05 * s, 0.06 * s),
      new THREE.MeshStandardMaterial({ color: 0x1a0808, roughness: 1 })
    );
    mouth.position.set(0, 1.52 * s, 0.1 * s);
    head.add(mouth);
  }

  for (const side of [-1, 1]) {
    const socket = new THREE.Mesh(
      new THREE.SphereGeometry(0.045 * s, 8, 8),
      new THREE.MeshStandardMaterial({ color: 0x1a1510, roughness: 1 })
    );
    socket.scale.set(1.1, 0.75, 0.6);
    socket.position.set(side * 0.08 * s, 1.66 * s, 0.17 * s);
    head.add(socket);

    const eye = new THREE.Mesh(
      new THREE.SphereGeometry(0.022 * s, 6, 6),
      glowMat(eyeColor, eyeIntensity)
    );
    eye.position.set(side * 0.08 * s, 1.66 * s, 0.2 * s);
    head.add(eye);
  }

  if (!opts.skeletal) {
    const scalp = new THREE.Mesh(
      new THREE.SphereGeometry(0.21 * s, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2),
      skinMat(0x3a3028, 0.98)
    );
    scalp.position.y = 1.7 * s;
    head.add(scalp);
    addBloodStain(head, 0.06 * s, 1.6 * s, 0.2 * s, 0.06 * s, 0.1 * s, 0.3);
  }

  if (opts.skeletal || Math.random() < 0.4 || isBoss) {
    const exposed = new THREE.Mesh(
      new THREE.CircleGeometry(0.06 * s, 6),
      new THREE.MeshStandardMaterial({ color: 0xc8bfb0, roughness: 0.55 })
    );
    exposed.position.set(0.1 * s, 1.72 * s, 0.12 * s);
    exposed.rotation.y = 0.5;
    head.add(exposed);
  }

  return { head, skull };
}

// ── Boss uniques ──────────────────────────────────────────────

function buildMortVivant(s) {
  const { group, torso, skull, limbs } = buildBaseHumanoid(
    s, 0x8a8078, 0x4a1838, 0x2a1028,
    { eyeColor: 0xff2200, eyeEmissive: 0xff1100, eyeIntensity: 1.4 }
  );

  // Manteau royal déchiré
  const cape = new THREE.Mesh(
    new THREE.PlaneGeometry(0.9 * s, 1.2 * s),
    clothMat(0x3a1028)
  );
  cape.position.set(0, 1.0 * s, -0.2 * s);
  cape.rotation.x = 0.15;
  group.add(cape);

  // Couronne dorée brisée
  const crown = new THREE.Mesh(
    new THREE.TorusGeometry(0.2 * s, 0.045 * s, 6, 12),
    metalMat(0xc9a227)
  );
  crown.position.y = 1.9 * s;
  crown.rotation.x = Math.PI / 2;
  group.add(crown);
  for (let i = 0; i < 5; i++) {
    const spike = new THREE.Mesh(
      new THREE.ConeGeometry(0.03 * s, 0.1 * s, 4),
      metalMat(0xc9a227)
    );
    const a = (i / 5) * Math.PI * 2;
    spike.position.set(Math.cos(a) * 0.18 * s, 1.95 * s, Math.sin(a) * 0.18 * s);
    group.add(spike);
  }

  // Armure de chevalier corrompue
  const chestplate = new THREE.Mesh(
    new THREE.BoxGeometry(0.5 * s, 0.45 * s, 0.32 * s),
    metalMat(0x5a5a62)
  );
  chestplate.position.set(0, 1.12 * s, 0.02 * s);
  group.add(chestplate);

  const glow = new THREE.PointLight(0xff2200, 2, 12 * s);
  glow.position.y = 1.7 * s;
  group.add(glow);
  addBloodStain(group, 0, 1.05 * s, 0.18 * s, 0.15 * s, 0.22 * s);

  return { group, bodyMesh: torso, limbs, hitRadius: 2.2 };
}

function buildDraugr(s) {
  const { group, torso, skull, limbs } = buildBaseHumanoid(
    s, 0x6a5a48, 0x5a5048, 0x4a4038,
    { eyeColor: 0x44aaff, eyeEmissive: 0x2288ff, eyeIntensity: 1.5 }
  );

  // Bandelettes de momie nordique
  for (let i = 0; i < 8; i++) {
    const wrap = new THREE.Mesh(
      new THREE.BoxGeometry(0.58 * s, 0.04 * s, 0.32 * s),
      clothMat(0x8a8070)
    );
    wrap.position.y = (0.75 + i * 0.12) * s;
    wrap.rotation.y = i * 0.4;
    group.add(wrap);
  }

  // Armure draugr rouillée
  const helm = new THREE.Mesh(
    new THREE.BoxGeometry(0.3 * s, 0.22 * s, 0.28 * s),
    metalMat(0x6a5a48, 0.5)
  );
  helm.position.y = 1.75 * s;
  group.add(helm);

  const ancientArmor = new THREE.Mesh(
    new THREE.BoxGeometry(0.48 * s, 0.5 * s, 0.3 * s),
    metalMat(0x5a4a38, 0.6)
  );
  ancientArmor.position.set(0, 1.08 * s, 0);
  group.add(ancientArmor);

  // Hache nordique rouillée
  const axe = new THREE.Mesh(
    new THREE.BoxGeometry(0.25 * s, 0.35 * s, 0.04 * s),
    metalMat(0x4a3a28, 0.4)
  );
  axe.position.set(0.65 * s, 1.0 * s, 0.3 * s);
  axe.rotation.z = -0.5;
  group.add(axe);

  const glow = new THREE.PointLight(0x4488cc, 1.5, 10 * s);
  glow.position.y = 1.65 * s;
  group.add(glow);

  return { group, bodyMesh: torso, limbs, hitRadius: 2.2 };
}

function buildIceGiant(s) {
  const group = new THREE.Group();
  const skinColor = 0x7a9aaa;

  const torso = new THREE.Mesh(
    new THREE.BoxGeometry(0.75 * s, 0.85 * s, 0.42 * s),
    skinMat(skinColor, 0.85)
  );
  torso.position.y = 1.2 * s;
  torso.castShadow = true;
  group.add(torso);

  const head = new THREE.Group();
  const skull = new THREE.Mesh(
    new THREE.SphereGeometry(0.3 * s, 12, 10),
    skinMat(0x8ab0c0)
  );
  skull.scale.set(1.1, 1.05, 0.95);
  skull.position.y = 1.85 * s;
  skull.castShadow = true;
  head.add(skull);

  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(
      new THREE.SphereGeometry(0.035 * s, 6, 6),
      glowMat(0xaaddff, 1.8)
    );
    eye.position.set(side * 0.1 * s, 1.9 * s, 0.22 * s);
    head.add(eye);
  }

  // Cornes de glace
  for (const side of [-1, 1]) {
    const horn = new THREE.Mesh(
      new THREE.ConeGeometry(0.06 * s, 0.35 * s, 6),
      new THREE.MeshStandardMaterial({ color: 0xc8e8ff, roughness: 0.2, metalness: 0.1 })
    );
    horn.position.set(side * 0.18 * s, 2.15 * s, 0);
    horn.rotation.z = side * 0.4;
    head.add(horn);
  }
  group.add(head);

  // Kilt de fourrure blanche
  const kilt = new THREE.Mesh(
    new THREE.CylinderGeometry(0.38 * s, 0.42 * s, 0.35 * s, 8),
    clothMat(0xd8e0e8)
  );
  kilt.position.y = 0.72 * s;
  group.add(kilt);

  // Givre sur le corps
  for (let i = 0; i < 6; i++) {
    const frost = new THREE.Mesh(
      new THREE.ConeGeometry(0.05 * s, 0.15 * s, 4),
      new THREE.MeshStandardMaterial({ color: 0xe8f8ff, emissive: 0x88ccee, emissiveIntensity: 0.3 })
    );
    frost.position.set((Math.random() - 0.5) * 0.5 * s, (0.9 + Math.random() * 0.6) * s, 0.2 * s);
    group.add(frost);
  }

  const armL = buildArm(s * 1.15, -1, skinColor, true);
  const armR = buildArm(s * 1.15, 1, skinColor, true);
  const legL = buildLeg(s * 1.2, -1, skinColor, 0x5a7080);
  const legR = buildLeg(s * 1.2, 1, skinColor, 0x5a7080);
  group.add(armL, armR, legL, legR);

  const glow = new THREE.PointLight(0x88ccff, 2, 14 * s);
  glow.position.y = 1.8 * s;
  group.add(glow);

  return { group, bodyMesh: torso, limbs: [armL, armR, legL, legR, head], hitRadius: 3.0 };
}

function buildLiche(s) {
  const group = new THREE.Group();
  const boneColor = 0xd8d0c0;

  const torso = new THREE.Mesh(
    new THREE.BoxGeometry(0.4 * s, 0.7 * s, 0.22 * s),
    new THREE.MeshStandardMaterial({ color: boneColor, roughness: 0.7 })
  );
  torso.position.y = 1.05 * s;
  torso.castShadow = true;
  group.add(torso);

  // Robe de liche
  const robe = new THREE.Mesh(
    new THREE.CylinderGeometry(0.35 * s, 0.55 * s, 1.1 * s, 10),
    clothMat(0x1a2820)
  );
  robe.position.y = 0.65 * s;
  group.add(robe);

  const head = new THREE.Group();
  const skull = new THREE.Mesh(
    new THREE.SphereGeometry(0.2 * s, 10, 10),
    new THREE.MeshStandardMaterial({ color: boneColor, roughness: 0.65 })
  );
  skull.position.y = 1.65 * s;
  head.add(skull);

  // Capuche
  const hood = new THREE.Mesh(
    new THREE.ConeGeometry(0.28 * s, 0.4 * s, 8, 1, true),
    clothMat(0x121a18)
  );
  hood.position.y = 1.78 * s;
  head.add(hood);

  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(
      new THREE.SphereGeometry(0.03 * s, 6, 6),
      glowMat(0x44ff66, 2)
    );
    eye.position.set(side * 0.07 * s, 1.68 * s, 0.16 * s);
    head.add(eye);
  }
  group.add(head);

  // Couronne d'os
  for (let i = 0; i < 6; i++) {
    const bone = new THREE.Mesh(
      new THREE.CylinderGeometry(0.015 * s, 0.02 * s, 0.12 * s, 4),
      new THREE.MeshStandardMaterial({ color: boneColor })
    );
    const a = (i / 6) * Math.PI * 2;
    bone.position.set(Math.cos(a) * 0.15 * s, 1.82 * s, Math.sin(a) * 0.15 * s);
    head.add(bone);
  }

  // Bâton runique
  const staff = new THREE.Mesh(
    new THREE.CylinderGeometry(0.03 * s, 0.04 * s, 1.4 * s, 6),
    clothMat(0x3a2820)
  );
  staff.position.set(0.5 * s, 0.9 * s, 0.15 * s);
  staff.rotation.z = 0.15;
  group.add(staff);

  const rune = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.1 * s),
    glowMat(0x44ff66, 1.5)
  );
  rune.position.set(0.52 * s, 1.5 * s, 0.2 * s);
  group.add(rune);

  const armL = buildArm(s * 0.85, -1, boneColor, true);
  const armR = buildArm(s * 0.85, 1, boneColor, true);
  const legL = buildLeg(s * 0.9, -1, boneColor, 0x1a2028);
  const legR = buildLeg(s * 0.9, 1, boneColor, 0x1a2028);
  group.add(armL, armR, legL, legR);

  const glow = new THREE.PointLight(0x33aa55, 1.8, 10 * s);
  glow.position.y = 1.6 * s;
  group.add(glow);

  return { group, bodyMesh: torso, limbs: [armL, armR, legL, legR, head], hitRadius: 2.0 };
}

function buildDragonZombie(s) {
  const group = new THREE.Group();
  const scaleColor = 0x4a6a3a;
  const scaleMat = new THREE.MeshStandardMaterial({
    color: scaleColor,
    roughness: 0.75,
    metalness: 0.1,
    emissive: 0x1a2a10,
    emissiveIntensity: 0.2,
  });

  const body = new THREE.Mesh(
    new THREE.BoxGeometry(0.9 * s, 0.55 * s, 1.6 * s),
    scaleMat
  );
  body.position.set(0, 1.1 * s, 0);
  body.castShadow = true;
  group.add(body);

  const neck = new THREE.Mesh(
    new THREE.CylinderGeometry(0.2 * s, 0.28 * s, 0.5 * s, 8),
    scaleMat
  );
  neck.position.set(0, 1.25 * s, 0.85 * s);
  neck.rotation.x = -0.5;
  group.add(neck);

  const head = new THREE.Group();
  const snout = new THREE.Mesh(
    new THREE.BoxGeometry(0.35 * s, 0.25 * s, 0.55 * s),
    scaleMat
  );
  snout.position.set(0, 1.35 * s, 1.2 * s);
  head.add(snout);

  const jaw = new THREE.Mesh(
    new THREE.BoxGeometry(0.3 * s, 0.1 * s, 0.45 * s),
    scaleMat
  );
  jaw.position.set(0, 1.22 * s, 1.25 * s);
  jaw.rotation.x = 0.3;
  head.add(jaw);

  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(
      new THREE.SphereGeometry(0.05 * s, 6, 6),
      glowMat(0xffcc00, 1.8)
    );
    eye.position.set(side * 0.12 * s, 1.42 * s, 1.38 * s);
    head.add(eye);
  }
  group.add(head);

  // Ailes déchirées
  for (const side of [-1, 1]) {
    const wing = new THREE.Mesh(
      new THREE.PlaneGeometry(0.9 * s, 0.6 * s),
      new THREE.MeshStandardMaterial({
        color: 0x3a4a2a,
        transparent: true,
        opacity: 0.7,
        side: THREE.DoubleSide,
        roughness: 0.9,
      })
    );
    wing.position.set(side * 0.7 * s, 1.3 * s, -0.1 * s);
    wing.rotation.z = side * 0.6;
    wing.rotation.x = 0.2;
    group.add(wing);
  }

  // Queue
  const tail = new THREE.Mesh(
    new THREE.ConeGeometry(0.15 * s, 1.0 * s, 6),
    scaleMat
  );
  tail.position.set(0, 0.9 * s, -1.0 * s);
  tail.rotation.x = Math.PI / 2 + 0.3;
  group.add(tail);

  // 4 pattes
  const legs = [];
  const legPositions = [[-0.35, 0.35], [0.35, 0.35], [-0.35, -0.35], [0.35, -0.35]];
  for (const [lx, lz] of legPositions) {
    const leg = new THREE.Group();
    const upper = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.1 * s, 0.25 * s, 4, 6),
      scaleMat
    );
    upper.position.set(lx * s, 0.55 * s, lz * s);
    leg.add(upper);
    const lower = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.08 * s, 0.22 * s, 4, 6),
      scaleMat
    );
    lower.position.set(lx * s, 0.22 * s, lz * s);
    leg.add(lower);
    group.add(leg);
    legs.push(leg);
  }

  addBloodStain(group, 0, 1.15 * s, 0.3 * s, 0.2 * s, 0.25 * s);

  const glow = new THREE.PointLight(0x88aa44, 1.5, 12 * s);
  glow.position.y = 1.4 * s;
  group.add(glow);

  return {
    group,
    bodyMesh: body,
    limbs: legs,
    hitRadius: 3.2,
    quadruped: true,
  };
}

function buildShadowKing(s) {
  const group = new THREE.Group();

  const torso = new THREE.Mesh(
    new THREE.BoxGeometry(0.5 * s, 0.7 * s, 0.28 * s),
    new THREE.MeshStandardMaterial({
      color: 0x1a0a28,
      emissive: 0x220044,
      emissiveIntensity: 0.4,
      roughness: 0.5,
      metalness: 0.3,
    })
  );
  torso.position.y = 1.08 * s;
  torso.castShadow = true;
  group.add(torso);

  const head = new THREE.Group();
  const skull = new THREE.Mesh(
    new THREE.SphereGeometry(0.22 * s, 12, 10),
    new THREE.MeshStandardMaterial({
      color: 0x2a1a38,
      emissive: 0x330055,
      emissiveIntensity: 0.3,
      roughness: 0.6,
    })
  );
  skull.position.y = 1.65 * s;
  head.add(skull);

  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(
      new THREE.SphereGeometry(0.03 * s, 6, 6),
      glowMat(0xaa44ff, 2.2)
    );
    eye.position.set(side * 0.08 * s, 1.68 * s, 0.18 * s);
    head.add(eye);
  }

  // Couronne d'épines sombres
  for (let i = 0; i < 7; i++) {
    const spike = new THREE.Mesh(
      new THREE.ConeGeometry(0.025 * s, 0.18 * s, 4),
      new THREE.MeshStandardMaterial({ color: 0x1a0028, emissive: 0x440066, emissiveIntensity: 0.6 })
    );
    const a = (i / 7) * Math.PI * 2;
    spike.position.set(Math.cos(a) * 0.17 * s, 1.88 * s, Math.sin(a) * 0.17 * s);
    head.add(spike);
  }
  group.add(head);

  // Cape d'ombre translucide
  const cape = new THREE.Mesh(
    new THREE.PlaneGeometry(1.2 * s, 1.5 * s),
    new THREE.MeshStandardMaterial({
      color: 0x110022,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
      emissive: 0x220033,
      emissiveIntensity: 0.3,
    })
  );
  cape.position.set(0, 1.0 * s, -0.22 * s);
  group.add(cape);

  // Armure noire
  const armor = new THREE.Mesh(
    new THREE.BoxGeometry(0.52 * s, 0.5 * s, 0.3 * s),
    metalMat(0x2a2038, 0.7)
  );
  armor.position.set(0, 1.1 * s, 0);
  group.add(armor);

  const armL = buildArm(s, -1, 0x3a2a48, true);
  const armR = buildArm(s, 1, 0x3a2a48, true);
  const legL = buildLeg(s, -1, 0x2a1a38, 0x1a0a20);
  const legR = buildLeg(s, 1, 0x2a1a38, 0x1a0a20);
  group.add(armL, armR, legL, legR);

  // Aura violette
  const glow = new THREE.PointLight(0x6600aa, 2.2, 12 * s);
  glow.position.y = 1.6 * s;
  group.add(glow);

  const mist = new THREE.Mesh(
    new THREE.SphereGeometry(0.8 * s, 8, 8),
    new THREE.MeshStandardMaterial({
      color: 0x220033,
      transparent: true,
      opacity: 0.12,
      emissive: 0x440066,
      emissiveIntensity: 0.5,
    })
  );
  mist.position.y = 1.0 * s;
  group.add(mist);

  return { group, bodyMesh: torso, limbs: [armL, armR, legL, legR, head], hitRadius: 2.3 };
}

const BOSS_BUILDERS = {
  mort_vivant: buildMortVivant,
  draugr: buildDraugr,
  ice_giant: buildIceGiant,
  liche: buildLiche,
  nord_dragon: buildDragonZombie,
  dragon: buildDragonZombie,
  shadow_king: buildShadowKing,
};

const TYPE_BUILDERS = {
  draugr: buildDraugr,
};

function buildRegularZombie(scale, isBoss) {
  const s = scale;
  const group = new THREE.Group();
  const skinColor = pickSkinTone(isBoss);
  const pantsColor = isBoss ? 0x2a2028 : [0x3a4048, 0x4a3828, 0x353830][Math.floor(Math.random() * 3)];
  const shirtColor = isBoss ? 0x3a2020 : [0x4a5058, 0x5a4a38, 0x3a4a3a][Math.floor(Math.random() * 3)];

  const torso = new THREE.Mesh(
    new THREE.BoxGeometry(0.52 * s, 0.65 * s, 0.28 * s),
    skinMat(skinColor)
  );
  torso.position.y = 1.05 * s;
  torso.castShadow = true;
  group.add(torso);

  const shirt = new THREE.Mesh(
    new THREE.BoxGeometry(0.56 * s, 0.55 * s, 0.3 * s),
    clothMat(shirtColor)
  );
  shirt.position.y = 1.1 * s;
  shirt.castShadow = true;
  group.add(shirt);

  for (let i = 0; i < 3; i++) {
    const rag = new THREE.Mesh(
      new THREE.BoxGeometry(0.08 * s, 0.2 * s, 0.02 * s),
      clothMat(darkenHex(shirtColor, 0.82))
    );
    rag.position.set((Math.random() - 0.5) * 0.3 * s, 0.85 * s, 0.16 * s);
    rag.rotation.z = (Math.random() - 0.5) * 0.6;
    group.add(rag);
  }

  addBloodStain(group, 0.05 * s, 1.12 * s, 0.16 * s, 0.12 * s, 0.18 * s);
  if (Math.random() < 0.6) {
    addBloodStain(group, -0.08 * s, 0.95 * s, 0.14 * s, 0.08 * s, 0.14 * s, 0.5);
  }

  const pelvis = new THREE.Mesh(
    new THREE.BoxGeometry(0.44 * s, 0.22 * s, 0.26 * s),
    clothMat(pantsColor)
  );
  pelvis.position.y = 0.68 * s;
  pelvis.castShadow = true;
  group.add(pelvis);

  const { head, skull } = buildHead(s, isBoss, skinColor);
  group.add(head);

  const armL = buildArm(s, -1, skinColor, true);
  const armR = buildArm(s, 1, skinColor, true);
  const legL = buildLeg(s, -1, skinColor, pantsColor);
  const legR = buildLeg(s, 1, skinColor, pantsColor);
  group.add(armL, armR, legL, legR);

  group.rotation.y = (Math.random() - 0.5) * 0.3;
  torso.scale.x *= 0.92 + Math.random() * 0.16;
  skull.scale.x *= 0.94 + Math.random() * 0.12;

  return {
    group,
    bodyMesh: torso,
    limbs: [armL, armR, legL, legR, head],
    hitRadius: 1.1,
  };
}

/**
 * Construit un zombie procédural ou un boss unique.
 * @returns {{ group: THREE.Group, bodyMesh: THREE.Mesh, limbs: THREE.Group[], hitRadius: number, quadruped?: boolean }}
 */
export function buildZombieMesh(scale = 1, isBoss = false, bossId = null, typeId = null) {
  if (isBoss && bossId && BOSS_BUILDERS[bossId]) {
    return BOSS_BUILDERS[bossId](scale);
  }
  if (!isBoss && typeId && TYPE_BUILDERS[typeId]) {
    const built = TYPE_BUILDERS[typeId](scale);
    return {
      ...built,
      hitRadius: built.hitRadius > 1.5 ? 1.15 : built.hitRadius,
      quadruped: false,
    };
  }
  return buildRegularZombie(scale, isBoss);
}

/**
 * Anime la locomotion d'un zombie (marche, idle, attaque).
 * @returns {number} décalage vertical (bob) à appliquer sur mesh.position.y
 */
export function animateZombieLocomotion(z, { moving, attacking, dt }) {
  if (!z?.limbs || z.dying) return 0;

  z._attackAnim = z._attackAnim ?? 0;
  if (attacking) z._attackAnim = 1;
  else if (z._attackAnim > 0) z._attackAnim = Math.max(0, z._attackAnim - dt * 4);

  const phase = z.animPhase;
  const typeId = z.zombieType?.id;
  const isRunner = typeId === 'runner';
  const isTank = typeId === 'tank';
  const speedNorm = Math.min(1.6, (z.speed ?? 3) / 3.5);

  z.mesh.rotation.x = 0;
  z.mesh.rotation.z = 0;

  if (z._attackAnim > 0.01) {
    const t = z._attackAnim;
    const lunge = Math.sin((1 - t) * Math.PI) * 0.18;
    z.mesh.rotation.x = lunge;
    if (z.quadruped) {
      z.limbs.forEach((limb, i) => {
        limb.rotation.x = Math.sin((1 - t) * Math.PI) * 0.5 + i * 0.1;
      });
    } else {
      const swipe = -0.55 - Math.sin((1 - t) * Math.PI) * 0.9;
      z.limbs[0].rotation.x = swipe;
      z.limbs[1].rotation.x = swipe;
      z.limbs[0].rotation.z = -0.2 - t * 0.15;
      z.limbs[1].rotation.z = 0.2 + t * 0.15;
      if (z.limbs[4]) z.limbs[4].rotation.x = Math.sin((1 - t) * Math.PI) * 0.2;
    }
    return Math.sin((1 - t) * Math.PI) * 0.05;
  }

  if (!moving) {
    const idle = Math.sin(phase * 0.8) * 0.02;
    if (!z.quadruped) {
      const breathe = Math.sin(phase * 0.6) * 0.06;
      z.limbs[0].rotation.x = -0.5 + breathe;
      z.limbs[1].rotation.x = -0.48 - breathe;
      z.limbs[2].rotation.x = 0.08;
      z.limbs[3].rotation.x = 0.06;
      if (z.limbs[4]) {
        z.limbs[4].rotation.x = Math.sin(phase * 0.5) * 0.07;
        z.limbs[4].position.y = Math.sin(phase * 0.4) * 0.02;
      }
    }
    z.mesh.rotation.z = Math.sin(phase * 0.35) * 0.03;
    return idle;
  }

  const legAmp = isRunner ? 0.42 : isTank ? 0.16 : 0.3;
  const armAmp = isRunner ? 0.28 : isTank ? 0.12 : 0.22;
  const bobAmp = (isRunner ? 0.07 : isTank ? 0.035 : 0.055) * speedNorm;
  const bob = Math.sin(phase * 2) * bobAmp;

  z.mesh.rotation.x = (isTank ? 0.18 : 0.1) + Math.sin(phase) * 0.05;
  z.mesh.rotation.z = Math.sin(phase * 0.5) * (isRunner ? 0.09 : 0.055);

  if (z.quadruped) {
    z.limbs.forEach((limb, i) => {
      limb.rotation.x = Math.sin(phase * 2 + i * Math.PI * 0.5) * 0.38;
    });
  } else {
    const armBase = -0.52;
    z.limbs[0].rotation.x = armBase + Math.sin(phase * 2 + Math.PI) * armAmp;
    z.limbs[1].rotation.x = armBase + Math.sin(phase * 2) * armAmp;
    z.limbs[0].rotation.z = -0.12 - Math.sin(phase) * 0.05;
    z.limbs[1].rotation.z = 0.12 + Math.sin(phase) * 0.05;
    z.limbs[2].rotation.x = Math.sin(phase * 2) * legAmp + 0.12;
    z.limbs[3].rotation.x = Math.sin(phase * 2 + Math.PI) * legAmp + 0.12;
    if (z.limbs[4]) {
      z.limbs[4].rotation.x = Math.sin(phase * 4) * 0.1;
      z.limbs[4].position.y = Math.sin(phase * 2) * 0.035;
      z.limbs[4].rotation.z = Math.sin(phase * 0.5) * 0.08;
    }
  }

  return bob;
}
