import * as THREE from 'three';

export function darkenHex(hex, factor = 0.8) {
  const r = Math.floor(((hex >> 16) & 0xff) * factor);
  const g = Math.floor(((hex >> 8) & 0xff) * factor);
  const b = Math.floor((hex & 0xff) * factor);
  return (r << 16) | (g << 8) | b;
}

export function resolveSkinColors(skin) {
  if (!skin) {
    return {
      skinTone: 0xc89664, hair: 0x4a3020, shirt: 0x4a3828, pants: 0x3a2818,
      shoes: 0x3a3028, overlay: 0x888888, trim: 0xc9a227, accent: 0xc9a227,
      eyes: 0x2244aa, hood: 0x1a0a28, mask: 0x080410,
      glove: 0xc89664, sleeve: 0x4a3828, body: 0x4a3828, legs: 0x3a2818,
      boots: 0x3a3028, helmet: 0x888888,
    };
  }
  const preview = skin.preview ?? [];
  const accent = preview[2] ? parseInt(preview[2].replace('#', ''), 16) : skin.barrel;
  return {
    skinTone: skin.skinTone ?? 0xc89664,
    hair: skin.hair ?? darkenHex(skin.sleeve, 0.6),
    shirt: skin.shirt ?? skin.sleeve,
    pants: skin.pants ?? skin.legs ?? darkenHex(skin.sleeve, 0.72),
    shoes: skin.shoes ?? skin.boots ?? skin.glove,
    overlay: skin.overlay ?? skin.weapon,
    trim: skin.trim ?? skin.barrel,
    accent,
    eyes: skin.eyes ?? 0x2244aa,
    hood: skin.hood ?? darkenHex(skin.sleeve, 0.55),
    mask: skin.mask ?? 0x080410,
    glove: skin.glove,
    sleeve: skin.sleeve,
    body: skin.shirt ?? skin.sleeve,
    legs: skin.pants ?? darkenHex(skin.sleeve, 0.72),
    boots: skin.shoes ?? skin.glove,
    helmet: skin.overlay ?? skin.weapon,
  };
}

function voxelMat(color, emissive = 0x000000, emissiveIntensity = 0) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: 1,
    metalness: 0,
    flatShading: true,
    emissive,
    emissiveIntensity,
  });
}

function addBox(group, parts, key, w, h, d, x, y, z, color = 0xffffff, castShadow = true) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), voxelMat(color));
  mesh.position.set(x, y, z);
  mesh.castShadow = castShadow;
  group.add(mesh);
  if (key) parts[key] = mesh;
  return mesh;
}

function addFacePixels(headGroup, parts, skinTone, hair, eyes) {
  const y = 0;
  addBox(headGroup, parts, 'hairTop', 0.52, 0.08, 0.52, 0, y + 0.22, 0, hair);
  addBox(headGroup, parts, 'eyeL', 0.08, 0.08, 0.04, -0.12, y + 0.04, 0.24, 0xffffff);
  addBox(headGroup, parts, 'eyeR', 0.08, 0.08, 0.04, 0.12, y + 0.04, 0.24, 0xffffff);
  addBox(headGroup, parts, 'pupilL', 0.04, 0.04, 0.02, -0.12, y + 0.04, 0.26, eyes);
  addBox(headGroup, parts, 'pupilR', 0.04, 0.04, 0.02, 0.12, y + 0.04, 0.26, eyes);
  addBox(headGroup, parts, 'nose', 0.06, 0.08, 0.04, 0, y - 0.04, 0.24, darkenHex(skinTone, 0.88));
  addBox(headGroup, parts, 'mouth', 0.14, 0.04, 0.03, 0, y - 0.14, 0.24, darkenHex(skinTone, 0.75));
  addBox(headGroup, parts, 'cheekL', 0.06, 0.06, 0.02, -0.18, y - 0.02, 0.22, darkenHex(skinTone, 0.92));
  addBox(headGroup, parts, 'cheekR', 0.06, 0.06, 0.02, 0.18, y - 0.02, 0.22, darkenHex(skinTone, 0.92));
}

function buildMinecraftLimbs(parts, group, firstPerson = false) {
  const legH = 0.75;
  const legW = 0.25;
  const bodyH = 0.75;
  const bodyW = 0.5;
  const bodyD = 0.25;
  const armW = 0.25;
  const armH = 0.75;
  const headS = 0.5;

  if (!firstPerson) {
    parts.head = new THREE.Group();
    parts.head.position.set(0, 1.55, 0);
    addBox(parts.head, parts, 'headCore', headS, headS, headS, 0, 0, 0, 0xc89664);
    addFacePixels(parts.head, parts, 0xc89664, 0x4a3020, 0x2244aa);
    group.add(parts.head);

    parts.body = addBox(group, parts, 'body', bodyW, bodyH, bodyD, 0, 1.125, 0, 0x4a3828);
    parts.bodyOverlay = new THREE.Group();
    parts.bodyOverlay.position.set(0, 1.125, 0);
    group.add(parts.bodyOverlay);

    parts.armL = new THREE.Group();
    parts.armL.position.set(-0.375, 1.35, 0);
    addBox(parts.armL, parts, 'armLMesh', armW, armH, armW, 0, -0.3, 0, 0xc89664);
    addBox(parts.armL, parts, 'sleeveLMesh', armW + 0.02, 0.3, armW + 0.02, 0, -0.05, 0, 0x4a3828);
    group.add(parts.armL);

    parts.armR = new THREE.Group();
    parts.armR.position.set(0.375, 1.35, 0);
    addBox(parts.armR, parts, 'armRMesh', armW, armH, armW, 0, -0.3, 0, 0xc89664);
    addBox(parts.armR, parts, 'sleeveRMesh', armW + 0.02, 0.3, armW + 0.02, 0, -0.05, 0, 0x4a3828);
    group.add(parts.armR);
  }

  if (!firstPerson) {
    parts.legL = new THREE.Group();
    parts.legL.position.set(-0.125, 0, 0);
    addBox(parts.legL, parts, 'legLMesh', legW, 0.38, legW, 0, 0.51, 0, 0x3a2818, true);
    addBox(parts.legL, parts, 'calfL', legW, 0.32, legW, 0, 0.2, 0, 0x3a2818, true);
    addBox(parts.legL, parts, 'shoeL', legW + 0.04, 0.12, legW + 0.08, 0, 0.06, 0.04, 0x3a3028, true);
    group.add(parts.legL);

    parts.legR = new THREE.Group();
    parts.legR.position.set(0.125, 0, 0);
    addBox(parts.legR, parts, 'legRMesh', legW, 0.38, legW, 0, 0.51, 0, 0x3a2818, true);
    addBox(parts.legR, parts, 'calfR', legW, 0.32, legW, 0, 0.2, 0, 0x3a2818, true);
    addBox(parts.legR, parts, 'shoeR', legW + 0.04, 0.12, legW + 0.08, 0, 0.06, 0.04, 0x3a3028, true);
    group.add(parts.legR);
  } else {
    parts.legL = new THREE.Group();
    parts.legL.position.set(-0.14, 0, -0.42);
    addBox(parts.legL, parts, 'legLMesh', 0.22, 0.38, 0.22, 0, -0.82, -0.12, 0x3a2818, false);
    addBox(parts.legL, parts, 'calfL', 0.22, 0.3, 0.22, 0, -1.12, -0.1, 0x3a2818, false);
    addBox(parts.legL, parts, 'shoeL', 0.24, 0.12, 0.28, 0, -1.36, -0.08, 0x3a3028, false);
    group.add(parts.legL);

    parts.legR = new THREE.Group();
    parts.legR.position.set(0.14, 0, -0.42);
    addBox(parts.legR, parts, 'legRMesh', 0.22, 0.38, 0.22, 0, -0.82, -0.12, 0x3a2818, false);
    addBox(parts.legR, parts, 'calfR', 0.22, 0.3, 0.22, 0, -1.12, -0.1, 0x3a2818, false);
    addBox(parts.legR, parts, 'shoeR', 0.24, 0.12, 0.28, 0, -1.36, -0.08, 0x3a3028, false);
    group.add(parts.legR);

    parts.body = addBox(group, parts, 'body', 0.44, 0.58, 0.26, 0, -0.88, -0.46, 0x4a3828, false);
    parts.bodyOverlay = new THREE.Group();
    parts.bodyOverlay.position.set(0, -0.88, -0.46);
    group.add(parts.bodyOverlay);

    parts.head = new THREE.Group();
    parts.head.position.set(0, -0.52, -0.5);
    addBox(parts.head, parts, 'headCore', 0.34, 0.34, 0.34, 0, 0, 0, 0xc89664, false);
    addFacePixels(parts.head, parts, 0xc89664, 0x4a3020, 0x2244aa);
    group.add(parts.head);
  }

  parts.accessories = new THREE.Group();
  if (!firstPerson) {
    parts.accessories.position.set(0, 1.55, 0);
    group.add(parts.accessories);
  } else if (parts.head) {
    parts.accessories.position.set(0, -0.52, -0.5);
    group.add(parts.accessories);
  }
}

function buildHelmetAccessory(parts, color, visorColor) {
  const g = parts.accessories;
  if (!g) return;
  addBox(g, parts, 'helmTop', 0.54, 0.1, 0.54, 0, 0.22, 0, color);
  addBox(g, parts, 'helmSideL', 0.06, 0.36, 0.5, -0.28, 0, 0, color);
  addBox(g, parts, 'helmSideR', 0.06, 0.36, 0.5, 0.28, 0, 0, color);
  addBox(g, parts, 'helmVisor', 0.4, 0.1, 0.08, 0, -0.02, 0.28, visorColor);
  addBox(g, parts, 'helmRim', 0.56, 0.06, 0.56, 0, -0.24, 0, darkenHex(color, 0.7));
}

function buildHoodAccessory(parts, hoodColor, maskColor, glowColor) {
  const g = parts.accessories;
  addBox(g, parts, 'hoodTop', 0.56, 0.14, 0.56, 0, 0.24, 0, hoodColor);
  addBox(g, parts, 'hoodBack', 0.52, 0.5, 0.12, 0, -0.1, -0.24, hoodColor);
  addBox(g, parts, 'hoodFlapL', 0.12, 0.42, 0.1, -0.3, -0.06, 0.1, hoodColor);
  addBox(g, parts, 'hoodFlapR', 0.12, 0.42, 0.1, 0.3, -0.06, 0.1, hoodColor);
  addBox(g, parts, 'hoodMask', 0.3, 0.12, 0.06, 0, -0.02, 0.28, maskColor);
  addBox(g, parts, 'hoodGlow', 0.08, 0.06, 0.04, 0, 0.02, 0.3, glowColor, false).material.emissive.setHex(glowColor);
  if (parts.hoodGlow) parts.hoodGlow.material.emissiveIntensity = 0.7;
}

function buildHornedAccessory(parts, color, hornColor) {
  const g = parts.accessories;
  addBox(g, parts, 'hornBase', 0.56, 0.28, 0.56, 0, 0.08, 0, color);
  for (const side of [-1, 1]) {
    addBox(g, parts, side < 0 ? 'hornL' : 'hornR', 0.1, 0.28, 0.1, side * 0.22, 0.3, 0, hornColor);
    addBox(g, parts, null, 0.08, 0.12, 0.08, side * 0.22, 0.46, 0, darkenHex(hornColor, 0.8));
  }
  addBox(g, parts, 'lavaEyeL', 0.08, 0.06, 0.04, -0.12, 0.02, 0.28, 0xff4400, false).material.emissive.setHex(0xff2200);
  addBox(g, parts, 'lavaEyeR', 0.08, 0.06, 0.04, 0.12, 0.02, 0.28, 0xff4400, false).material.emissive.setHex(0xff2200);
  if (parts.lavaEyeL?.material) parts.lavaEyeL.material.emissiveIntensity = 1.2;
  if (parts.lavaEyeR?.material) parts.lavaEyeR.material.emissiveIntensity = 1.2;
}

function buildCrownAccessory(parts, gold, gem) {
  const g = parts.accessories;
  addBox(g, parts, 'crownBase', 0.54, 0.1, 0.54, 0, 0.26, 0, gold);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    addBox(g, parts, null, 0.08, 0.14, 0.08, Math.cos(a) * 0.22, 0.38, Math.sin(a) * 0.22, gem);
  }
  addBox(g, parts, 'crownJewel', 0.1, 0.1, 0.06, 0, 0.34, 0.26, 0xff4466, false).material.emissive.setHex(0xaa0022);
}

function buildLichAccessory(parts, bone, robe, runeColor) {
  const g = parts.accessories;
  addBox(g, parts, 'lichSkull', 0.5, 0.5, 0.5, 0, 0, 0.02, bone);
  addBox(g, parts, 'lichEyeL', 0.08, 0.08, 0.04, -0.12, 0.04, 0.28, runeColor, false).material.emissive.setHex(runeColor);
  addBox(g, parts, 'lichEyeR', 0.08, 0.08, 0.04, 0.12, 0.04, 0.28, runeColor, false).material.emissive.setHex(runeColor);
  addBox(g, parts, 'lichRobeHood', 0.58, 0.2, 0.58, 0, 0.2, -0.02, robe);
  for (let i = 0; i < 3; i++) {
    const rune = addBox(g, parts, null, 0.06, 0.06, 0.02, -0.1 + i * 0.1, -0.1, 0.28, runeColor, false);
    rune.material.emissive.setHex(darkenHex(runeColor, 0.5));
    rune.material.emissiveIntensity = 0.8;
  }
}

function buildDraugrMummyAccessory(parts, wrapColor, eyeColor) {
  const g = parts.accessories;
  for (let i = 0; i < 5; i++) {
    addBox(g, parts, null, 0.54, 0.05, 0.54, 0, -0.16 + i * 0.1, 0, wrapColor);
  }
  addBox(g, parts, 'draugrHelm', 0.34, 0.1, 0.3, 0, 0.2, 0.1, darkenHex(wrapColor, 0.65));
  addBox(g, parts, 'draugrBrow', 0.42, 0.05, 0.08, 0, 0.06, 0.28, darkenHex(wrapColor, 0.8));
  const eyeL = addBox(g, parts, 'draugrEyeL', 0.08, 0.06, 0.04, -0.12, 0.02, 0.3, eyeColor, false);
  const eyeR = addBox(g, parts, 'draugrEyeR', 0.08, 0.06, 0.04, 0.12, 0.02, 0.3, eyeColor, false);
  eyeL.material.emissive.setHex(eyeColor);
  eyeR.material.emissive.setHex(eyeColor);
  eyeL.material.emissiveIntensity = 0.85;
  eyeR.material.emissiveIntensity = 0.85;
}

function buildMummyBodyWraps(overlayGroup, parts, wrapColor) {
  for (let i = 0; i < 6; i++) {
    addBox(overlayGroup, parts, null, 0.52, 0.05, 0.28, 0, -0.24 + i * 0.16, 0.14, wrapColor);
  }
  addBox(overlayGroup, parts, 'mummySash', 0.54, 0.08, 0.3, 0, -0.05, 0.14, darkenHex(wrapColor, 0.82));
}

function buildFurAccessory(overlayGroup, parts, color) {
  addBox(overlayGroup, parts, 'furCollar', 0.54, 0.1, 0.3, 0, 0.36, 0.02, color);
  addBox(overlayGroup, parts, 'furShoulderL', 0.14, 0.08, 0.22, -0.3, 0.3, 0, color);
  addBox(overlayGroup, parts, 'furShoulderR', 0.14, 0.08, 0.22, 0.3, 0.3, 0, color);
}

function buildCloakAccessory(parts, group, color) {
  parts.cloak = new THREE.Group();
  parts.cloak.position.set(0, 1.05, 0.14);
  addBox(parts.cloak, parts, 'cloakMain', 0.62, 0.9, 0.08, 0, 0, 0, color);
  addBox(parts.cloak, parts, 'cloakL', 0.1, 0.8, 0.06, -0.32, -0.05, 0, darkenHex(color, 0.9));
  addBox(parts.cloak, parts, 'cloakR', 0.1, 0.8, 0.06, 0.32, -0.05, 0, darkenHex(color, 0.9));
  group.add(parts.cloak);
}

function buildChestOverlay(overlayGroup, parts, color, trim) {
  addBox(overlayGroup, parts, 'chestPlate', 0.42, 0.5, 0.08, 0, 0.08, 0.16, color);
  addBox(overlayGroup, parts, 'belt', 0.52, 0.08, 0.3, 0, -0.28, 0.14, trim);
  addBox(overlayGroup, parts, 'beltBuckle', 0.1, 0.1, 0.04, 0, -0.28, 0.28, 0xc9a227);
}

function clearGroup(group) {
  while (group.children.length) group.remove(group.children[0]);
}

export function buildFirstPersonBody() {
  const group = new THREE.Group();
  const parts = {};
  buildMinecraftLimbs(parts, group, true);
  return { group, parts };
}

export function buildThirdPersonBody() {
  const group = new THREE.Group();
  const parts = {};
  buildMinecraftLimbs(parts, group, false);
  return { group, parts };
}

const HEAD_TYPES = ['helmet', 'hood', 'horned', 'crown', 'lich', 'draugr', 'none'];

function ensureCharacterPartsReady(parts) {
  if (!parts) return null;
  const root = parts.head?.parent ?? parts.body?.parent ?? parts.legL?.parent ?? null;
  if (!root) return null;
  if (parts.bodyOverlay && !parts.bodyOverlay.parent) {
    parts.bodyOverlay.position.set(0, 1.125, 0);
    root.add(parts.bodyOverlay);
  }
  if (parts.accessories && !parts.accessories.parent && parts.head) {
    parts.accessories.position.copy(parts.head.position);
    root.add(parts.accessories);
  }
  return root;
}

function rebuildAccessories(parts, group, skin, colors) {
  if (!parts.accessories || !group) return;
  clearGroup(parts.accessories);
  if (parts.bodyOverlay) clearGroup(parts.bodyOverlay);
  if (parts.cloak) {
    group.remove(parts.cloak);
    parts.cloak = null;
  }

  const char = skin?.character ?? { head: 'helmet', cloak: false, fur: false, chest: true };

  if (char.chest !== false && parts.bodyOverlay) {
    buildChestOverlay(parts.bodyOverlay, parts, colors.overlay, colors.trim);
  }

  if (char.fur && parts.bodyOverlay) {
    buildFurAccessory(parts.bodyOverlay, parts, colors.accent);
  }

  if (char.mummy && parts.bodyOverlay) {
    buildMummyBodyWraps(parts.bodyOverlay, parts, colors.overlay);
  }

  if (char.cloak) {
    buildCloakAccessory(parts, group, colors.hood);
  }

  const head = char.head ?? 'helmet';
  if (head === 'helmet') buildHelmetAccessory(parts, colors.overlay, darkenHex(colors.overlay, 0.45));
  else if (head === 'hood') buildHoodAccessory(parts, colors.hood, colors.mask, colors.accent);
  else if (head === 'horned') buildHornedAccessory(parts, colors.overlay, colors.accent);
  else if (head === 'crown') buildCrownAccessory(parts, colors.overlay, colors.accent);
  else if (head === 'lich') buildLichAccessory(parts, 0xd8d0c0, colors.shirt, colors.accent);
  else if (head === 'draugr') buildDraugrMummyAccessory(parts, colors.overlay, colors.accent);

  if (parts.headCore) parts.headCore.visible = head !== 'lich';
  if (parts.hairTop) parts.hairTop.visible = head === 'none' || head === 'helmet';
  const hideFace = head === 'lich' || head === 'hood' || head === 'draugr';
  if (parts.eyeL) parts.eyeL.visible = !hideFace;
  if (parts.eyeR) parts.eyeR.visible = !hideFace;
  if (parts.pupilL) {
    parts.pupilL.visible = !hideFace;
    if (parts.pupilL.material) {
      parts.pupilL.material.emissive.setHex(head === 'draugr' ? colors.accent : 0x000000);
      parts.pupilL.material.emissiveIntensity = head === 'draugr' ? 0.5 : 0;
    }
  }
  if (parts.pupilR) {
    parts.pupilR.visible = !hideFace;
    if (parts.pupilR.material) {
      parts.pupilR.material.emissive.setHex(head === 'draugr' ? colors.accent : 0x000000);
      parts.pupilR.material.emissiveIntensity = head === 'draugr' ? 0.5 : 0;
    }
  }
}

function colorMesh(mesh, hex) {
  if (mesh?.material) mesh.material.color.setHex(hex);
}

export function applySkinToBodyParts(parts, skin) {
  if (!parts) return;
  const c = resolveSkinColors(skin);

  for (const key of ['pupilL', 'pupilR']) {
    const mat = parts[key]?.material;
    if (mat?.emissive) {
      mat.emissive.setHex(0x000000);
      mat.emissiveIntensity = 0;
    }
  }

  if (parts.headCore) colorMesh(parts.headCore, c.skinTone);
  if (parts.hairTop) colorMesh(parts.hairTop, c.hair);
  if (parts.pupilL) colorMesh(parts.pupilL, c.eyes);
  if (parts.pupilR) colorMesh(parts.pupilR, c.eyes);
  if (parts.body) colorMesh(parts.body, c.shirt);
  if (parts.armLMesh) colorMesh(parts.armLMesh, c.skinTone);
  if (parts.armRMesh) colorMesh(parts.armRMesh, c.skinTone);
  if (parts.sleeveLMesh) colorMesh(parts.sleeveLMesh, c.shirt);
  if (parts.sleeveRMesh) colorMesh(parts.sleeveRMesh, c.shirt);
  if (parts.legLMesh) colorMesh(parts.legLMesh, c.pants);
  if (parts.legRMesh) colorMesh(parts.legRMesh, c.pants);
  if (parts.calfL) colorMesh(parts.calfL, darkenHex(c.pants, 0.92));
  if (parts.calfR) colorMesh(parts.calfR, darkenHex(c.pants, 0.92));
  if (parts.shoeL) colorMesh(parts.shoeL, c.shoes);
  if (parts.shoeR) colorMesh(parts.shoeR, c.shoes);

  const root = ensureCharacterPartsReady(parts);
  if (parts.accessories && root && parts.head) {
    if (parts.head.parent === root && parts.head.position.y < 0) {
      parts.accessories.position.copy(parts.head.position);
    }
    rebuildAccessories(parts, root, skin, c);
  }

  if (parts.head) parts.head.visible = true;
  if (parts.accessories) parts.accessories.visible = true;
  if (parts.body) parts.body.visible = true;
  if (parts.bodyOverlay) parts.bodyOverlay.visible = true;
}

export function applyArmorToBodyParts(parts, armor) {
  if (!parts || !armor?.preview) return;
  const colors = armor.preview.map((h) => parseInt(h.replace('#', ''), 16));
  if (parts.chestPlate) colorMesh(parts.chestPlate, colors[0] ?? 0x888888);
  if (parts.belt) colorMesh(parts.belt, colors[1] ?? 0x666666);
  if (parts.beltBuckle) colorMesh(parts.beltBuckle, colors[2] ?? 0xc9a227);
  if (parts.furCollar && armor.id !== 'leather_tunic') colorMesh(parts.furCollar, colors[0] ?? 0x888888);
}

/** Remet les membres en pose neutre (fin d'animation de pouvoir). */
export function resetLimbPose(parts) {
  if (!parts) return;
  for (const key of ['armL', 'armR', 'legL', 'legR', 'head', 'body', 'cloak']) {
    const p = parts[key];
    if (p?.rotation) p.rotation.set(0, 0, 0);
    if (p?.position && key === 'body' && p.position.y > 1) p.position.y = 1.125;
  }
  if (parts.calfL) parts.calfL.rotation.x = 0;
  if (parts.calfR) parts.calfR.rotation.x = 0;
}

/** Pose voxel selon le pouvoir activé (0 → 1 = progression). */
export function animatePowerAction(parts, powerId, elapsed, duration = 1) {
  if (!parts?.armL && !parts?.legL) return;
  resetLimbPose(parts);
  const phase = Math.min(1, Math.max(0, elapsed / duration));
  const hold = phase < 0.3 ? phase / 0.3 : (phase < 0.78 ? 1 : 1 - (phase - 0.78) / 0.22);

  switch (powerId) {
    case 'war_cry':
      if (parts.armL) {
        parts.armL.rotation.x = -2.35 * hold;
        parts.armL.rotation.z = 0.38 * hold;
      }
      if (parts.armR) {
        parts.armR.rotation.x = -2.35 * hold;
        parts.armR.rotation.z = -0.38 * hold;
      }
      if (parts.head) parts.head.rotation.x = -0.42 * hold;
      if (parts.body) {
        parts.body.rotation.x = -0.18 * hold;
        if (parts.body.position.y > 0.5) parts.body.position.y = 1.125 + 0.06 * hold;
      }
      break;
    case 'frost_howl':
      if (parts.armL) {
        parts.armL.rotation.x = -0.55 * hold;
        parts.armL.rotation.z = 1.15 * hold;
      }
      if (parts.armR) {
        parts.armR.rotation.x = -0.55 * hold;
        parts.armR.rotation.z = -1.15 * hold;
      }
      if (parts.head) parts.head.rotation.x = 0.28 * hold;
      if (parts.body) parts.body.rotation.x = 0.12 * hold;
      break;
    case 'shadow_step':
      if (parts.armL) parts.armL.rotation.x = 0.85 * hold;
      if (parts.armR) parts.armR.rotation.x = 0.85 * hold;
      if (parts.body) parts.body.rotation.x = 0.45 * hold;
      if (parts.legL) parts.legL.rotation.x = -1.05 * hold;
      if (parts.legR) parts.legR.rotation.x = 0.55 * hold;
      break;
    case 'jarl_blessing':
      if (parts.armL) parts.armL.rotation.x = -2.65 * hold;
      if (parts.armR) parts.armR.rotation.x = -2.65 * hold;
      if (parts.head) parts.head.rotation.x = -0.55 * hold;
      break;
    case 'draugr_touch':
      if (parts.armR) {
        parts.armR.rotation.x = -1.35 * hold;
        parts.armR.rotation.z = -0.55 * hold;
      }
      if (parts.armL) parts.armL.rotation.x = -0.35 * hold;
      if (parts.body) parts.body.rotation.y = 0.35 * hold;
      break;
    case 'inferno_nova':
    case 'runic_nova':
      if (parts.armL) {
        parts.armL.rotation.x = -1.55 * hold;
        parts.armL.rotation.z = 0.95 * hold;
      }
      if (parts.armR) {
        parts.armR.rotation.x = -1.55 * hold;
        parts.armR.rotation.z = -0.95 * hold;
      }
      if (parts.body) parts.body.rotation.x = -0.12 * hold;
      break;
    default:
      if (parts.armL) parts.armL.rotation.x = -1.9 * hold;
      if (parts.armR) parts.armR.rotation.x = -1.9 * hold;
      break;
  }
}

export function animateMinecraftWalk(parts, phase, isMoving, opts = {}) {
  if (!parts) return;
  const dt = opts.dt ?? 0.016;
  const sprint = opts.sprint ?? false;
  const fpLegsOnly = !parts.armL;

  parts._walkBlend = parts._walkBlend ?? 0;
  const target = isMoving ? 1 : 0;
  parts._walkBlend += (target - parts._walkBlend) * Math.min(1, dt * (isMoving ? 56 : 22));
  const blend = parts._walkBlend;
  if (blend < 0.001 && !isMoving) {
    if (parts.legL) parts.legL.rotation.x = 0;
    if (parts.legR) parts.legR.rotation.x = 0;
    if (parts.calfL) parts.calfL.rotation.x = 0;
    if (parts.calfR) parts.calfR.rotation.x = 0;
    if (parts.armL) { parts.armL.rotation.x = 0; parts.armL.rotation.z = 0; }
    if (parts.armR) { parts.armR.rotation.x = 0; parts.armR.rotation.z = 0; }
    if (parts.body) { parts.body.rotation.x = 0; parts.body.rotation.z = 0; }
    return;
  }

  const freq = sprint ? 1.45 : 1;
  const legAmp = (fpLegsOnly ? (sprint ? 0.48 : 0.4) : (sprint ? 0.82 : 0.68)) * blend;
  const armAmp = (sprint ? 0.78 : 0.58) * blend;
  const sway = Math.sin(phase * freq) * legAmp;
  const armSwing = Math.sin(phase * freq) * armAmp;
  const kneeL = Math.max(0, Math.sin(phase * freq)) * 0.55 * blend;
  const kneeR = Math.max(0, Math.sin(phase * freq + Math.PI)) * 0.55 * blend;

  if (parts.legL) parts.legL.rotation.x = sway;
  if (parts.legR) parts.legR.rotation.x = -swing;
  if (parts.calfL) parts.calfL.rotation.x = kneeL;
  if (parts.calfR) parts.calfR.rotation.x = kneeR;

  if (parts.armL) {
    parts.armL.rotation.x = -armSwing - 0.25 * blend;
    parts.armL.rotation.z = Math.sin(phase * freq * 0.5) * 0.06 * blend;
  }
  if (parts.armR) {
    parts.armR.rotation.x = armSwing - 0.25 * blend;
    parts.armR.rotation.z = -Math.sin(phase * freq * 0.5) * 0.06 * blend;
  }

  if (parts.body) {
    parts.body.rotation.x = 0.06 * blend;
    parts.body.rotation.z = Math.sin(phase * freq * 0.5) * 0.04 * blend;
  }
}

/** Retourne le décalage vertical du corps (bob) pour la caméra / vue FPS. */
export function getWalkBobOffset(phase, isMoving, sprint = false, blend = 1) {
  if (!isMoving) return 0;
  const freq = sprint ? 1.45 : 1;
  return Math.abs(Math.sin(phase * freq * 2)) * (sprint ? 0.055 : 0.04) * blend;
}
