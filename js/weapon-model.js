import * as THREE from 'three';

function mat(color, metal = 0.7, rough = 0.35) {
  return new THREE.MeshStandardMaterial({ color, metalness: metal, roughness: rough, flatShading: true });
}

function gripMat(color) {
  return new THREE.MeshStandardMaterial({ color, metalness: 0.05, roughness: 0.95, flatShading: true });
}

function addPart(group, parts, key, geo, material, x, y, z, rx = 0, ry = 0, rz = 0) {
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.set(x, y, z);
  mesh.rotation.set(rx, ry, rz);
  group.add(mesh);
  if (key) parts[key] = mesh;
  return mesh;
}

function buildCompact(group, parts, metal, dark, accent) {
  addPart(group, parts, 'body', new THREE.BoxGeometry(0.07, 0.1, 0.28), mat(metal), 0.2, -0.15, -0.34);
  addPart(group, parts, 'slide', new THREE.BoxGeometry(0.065, 0.07, 0.22), mat(metal, 0.85), 0.2, -0.12, -0.42);
  addPart(group, parts, 'barrel', new THREE.CylinderGeometry(0.018, 0.018, 0.2, 6), mat(dark, 0.9), 0.2, -0.11, -0.56, Math.PI / 2);
  addPart(group, parts, 'grip', new THREE.BoxGeometry(0.06, 0.12, 0.08), gripMat(dark), 0.2, -0.2, -0.28);
  addPart(group, parts, 'guard', new THREE.BoxGeometry(0.05, 0.04, 0.06), mat(metal, 0.8), 0.2, -0.17, -0.3);
  addPart(group, parts, 'sight', new THREE.BoxGeometry(0.03, 0.025, 0.04), mat(accent, 0.5), 0.2, -0.06, -0.38);
  addPart(group, parts, 'mag', new THREE.BoxGeometry(0.045, 0.08, 0.05), mat(dark, 0.6), 0.2, -0.22, -0.3);
}

function buildRevolver(group, parts, metal, dark, accent) {
  addPart(group, parts, 'body', new THREE.BoxGeometry(0.08, 0.1, 0.18), mat(metal), 0.2, -0.14, -0.32);
  addPart(group, parts, 'cylinder', new THREE.CylinderGeometry(0.045, 0.045, 0.06, 8), mat(metal, 0.85), 0.2, -0.13, -0.4, Math.PI / 2);
  addPart(group, parts, 'barrel', new THREE.CylinderGeometry(0.02, 0.02, 0.18, 6), mat(dark, 0.9), 0.2, -0.11, -0.52, Math.PI / 2);
  addPart(group, parts, 'grip', new THREE.BoxGeometry(0.065, 0.13, 0.07), gripMat(dark), 0.2, -0.21, -0.28);
  addPart(group, parts, 'hammer', new THREE.BoxGeometry(0.02, 0.05, 0.03), mat(accent, 0.6), 0.17, -0.08, -0.28);
  addPart(group, parts, 'sight', new THREE.BoxGeometry(0.025, 0.02, 0.03), mat(accent, 0.5), 0.2, -0.07, -0.36);
}

function buildLongslide(group, parts, metal, dark, accent) {
  addPart(group, parts, 'body', new THREE.BoxGeometry(0.07, 0.09, 0.32), mat(metal), 0.2, -0.14, -0.36);
  addPart(group, parts, 'slide', new THREE.BoxGeometry(0.06, 0.065, 0.3), mat(metal, 0.9), 0.2, -0.11, -0.44);
  addPart(group, parts, 'barrel', new THREE.CylinderGeometry(0.019, 0.019, 0.26, 6), mat(dark, 0.92), 0.2, -0.1, -0.6, Math.PI / 2);
  addPart(group, parts, 'grip', new THREE.BoxGeometry(0.055, 0.11, 0.075), gripMat(dark), 0.2, -0.2, -0.27);
  addPart(group, parts, 'rail', new THREE.BoxGeometry(0.04, 0.02, 0.2), mat(accent, 0.4), 0.2, -0.07, -0.42);
  addPart(group, parts, 'muzzle', new THREE.CylinderGeometry(0.024, 0.02, 0.04, 6), mat(accent, 0.7), 0.2, -0.1, -0.74, Math.PI / 2);
}

function buildOrnate(group, parts, metal, dark, accent) {
  buildCompact(group, parts, metal, dark, accent);
  addPart(group, parts, 'gem', new THREE.BoxGeometry(0.025, 0.025, 0.025), mat(accent, 0.3), 0.2, -0.14, -0.32);
  addPart(group, parts, 'trimL', new THREE.BoxGeometry(0.01, 0.06, 0.12), mat(accent, 0.75), 0.165, -0.14, -0.36);
  addPart(group, parts, 'trimR', new THREE.BoxGeometry(0.01, 0.06, 0.12), mat(accent, 0.75), 0.235, -0.14, -0.36);
}

function buildArcane(group, parts, metal, dark, accent) {
  buildLongslide(group, parts, metal, dark, accent);
  if (parts.rail) parts.rail.material.emissive = new THREE.Color(accent);
  if (parts.rail) parts.rail.material.emissiveIntensity = 0.35;
  addPart(group, parts, 'rune1', new THREE.BoxGeometry(0.015, 0.015, 0.015), mat(accent, 0.2), 0.185, -0.12, -0.38);
  addPart(group, parts, 'rune2', new THREE.BoxGeometry(0.015, 0.015, 0.015), mat(accent, 0.2), 0.215, -0.12, -0.45);
}

function buildCrossbow(group, parts, metal, dark, accent) {
  addPart(group, parts, 'body', new THREE.BoxGeometry(0.06, 0.08, 0.22), mat(metal), 0.2, -0.14, -0.34);
  addPart(group, parts, 'limbL', new THREE.BoxGeometry(0.03, 0.03, 0.2), mat(dark, 0.5), 0.14, -0.12, -0.4);
  addPart(group, parts, 'limbR', new THREE.BoxGeometry(0.03, 0.03, 0.2), mat(dark, 0.5), 0.26, -0.12, -0.4);
  addPart(group, parts, 'barrel', new THREE.CylinderGeometry(0.015, 0.015, 0.24, 6), mat(dark, 0.85), 0.2, -0.11, -0.52, Math.PI / 2);
  addPart(group, parts, 'grip', new THREE.BoxGeometry(0.05, 0.11, 0.07), gripMat(dark), 0.2, -0.2, -0.28);
  addPart(group, parts, 'sight', new THREE.BoxGeometry(0.025, 0.03, 0.02), mat(accent, 0.6), 0.2, -0.07, -0.36);
}

const BUILDERS = {
  compact: buildCompact,
  revolver: buildRevolver,
  longslide: buildLongslide,
  ornate: buildOrnate,
  arcane: buildArcane,
  crossbow: buildCrossbow,
};

function buildSwordStandard(group, parts, metal, dark, accent, bladeLen = 1.05) {
  const tilt = -0.34;
  const gx = 0.2;
  const guardY = -0.11;
  const guardZ = -0.22;

  addPart(group, parts, 'grip', new THREE.BoxGeometry(0.04, 0.14, 0.052), gripMat(dark), gx, -0.18, -0.1, tilt);
  addPart(group, parts, 'pommel', new THREE.BoxGeometry(0.06, 0.06, 0.06), mat(accent, 0.65), gx, -0.24, -0.06, tilt);
  addPart(group, parts, 'guard', new THREE.BoxGeometry(0.22, 0.028, 0.045), mat(accent, 0.75), gx, guardY, guardZ, tilt);

  const bladeZ = guardZ - bladeLen * 0.5 - 0.05;
  const bladeW = 0.048;
  const bladeH = 0.068;
  addPart(group, parts, 'blade', new THREE.BoxGeometry(bladeW, bladeH, bladeLen), mat(metal, 0.92), gx, guardY + 0.02, bladeZ, tilt);
  addPart(group, parts, 'edge', new THREE.BoxGeometry(0.018, 0.036, bladeLen * 0.97), mat(accent, 0.55), gx + 0.026, guardY + 0.025, bladeZ, tilt);
  addPart(group, parts, 'fuller', new THREE.BoxGeometry(0.012, 0.02, bladeLen * 0.72), mat(dark, 0.55), gx, guardY + 0.022, bladeZ + 0.02, tilt);

  const tipZ = guardZ - bladeLen - 0.1;
  addPart(group, parts, 'tip', new THREE.BoxGeometry(bladeW * 0.5, bladeH * 0.42, 0.16), mat(metal, 0.95), gx, guardY + 0.015, tipZ, tilt);
}

function buildSwordGreat(group, parts, metal, dark, accent) {
  buildSwordStandard(group, parts, metal, dark, accent, 1.32);
  const tilt = -0.34;
  addPart(group, parts, 'ricasso', new THREE.BoxGeometry(0.075, 0.048, 0.1), mat(metal, 0.8), 0.2, -0.1, -0.3, tilt);
}

function buildSwordOrnate(group, parts, metal, dark, accent) {
  buildSwordStandard(group, parts, metal, dark, accent, 1.1);
  const tilt = -0.34;
  addPart(group, parts, 'gem', new THREE.BoxGeometry(0.03, 0.03, 0.03), mat(accent, 0.35), 0.2, -0.1, -0.26, tilt);
  addPart(group, parts, 'trimL', new THREE.BoxGeometry(0.012, 0.09, 0.38), mat(accent, 0.8), 0.168, -0.08, -0.62, tilt);
  addPart(group, parts, 'trimR', new THREE.BoxGeometry(0.012, 0.09, 0.38), mat(accent, 0.8), 0.232, -0.08, -0.62, tilt);
}

function buildSwordArcane(group, parts, metal, dark, accent) {
  buildSwordGreat(group, parts, metal, dark, accent);
  const tilt = -0.34;
  if (parts.blade?.material) {
    parts.blade.material.emissive = new THREE.Color(accent);
    parts.blade.material.emissiveIntensity = 0.25;
  }
  addPart(group, parts, 'rune1', new THREE.BoxGeometry(0.015, 0.015, 0.015), mat(accent, 0.2), 0.185, -0.07, -0.55, tilt);
  addPart(group, parts, 'rune2', new THREE.BoxGeometry(0.015, 0.015, 0.015), mat(accent, 0.2), 0.215, -0.05, -0.78, tilt);
  addPart(group, parts, 'rune3', new THREE.BoxGeometry(0.015, 0.015, 0.015), mat(accent, 0.2), 0.2, -0.04, -1.0, tilt);
}

const MELEE_BUILDERS = {
  compact: buildSwordStandard,
  revolver: (g, p, m, d, a) => buildSwordStandard(g, p, m, d, a, 0.88),
  longslide: buildSwordGreat,
  ornate: buildSwordOrnate,
  arcane: buildSwordArcane,
  crossbow: (g, p, m, d, a) => buildSwordStandard(g, p, m, d, a, 1.28),
};

export function buildMeleeWeaponVisual(weapon) {
  const group = new THREE.Group();
  const parts = {};
  const style = weapon.style ?? 'compact';
  const metal = weapon.color ?? 0x888888;
  const dark = weapon.barrelColor ?? 0x444444;
  const accent = weapon.accentColor ?? 0xc9a227;
  (MELEE_BUILDERS[style] ?? buildSwordStandard)(group, parts, metal, dark, accent);
  return { group, parts };
}

export function buildWeaponVisual(weapon) {
  const group = new THREE.Group();
  const parts = {};
  const style = weapon.style ?? 'compact';
  const metal = weapon.color ?? 0x888888;
  const dark = weapon.barrelColor ?? 0x444444;
  const accent = weapon.accentColor ?? 0xc9a227;
  (BUILDERS[style] ?? buildCompact)(group, parts, metal, dark, accent);
  return { group, parts };
}

export function applyWeaponVisualColors(parts, weapon, skin) {
  const metal = skin?.weapon ?? weapon.color ?? 0x888888;
  const dark = skin?.barrel ?? weapon.barrelColor ?? 0x444444;
  const accent = weapon.accentColor ?? 0xc9a227;

  const metalKeys = ['body', 'slide', 'cylinder', 'guard', 'hammer', 'muzzle', 'limbL', 'limbR', 'trimL', 'trimR', 'blade', 'pommel', 'ricasso', 'edge', 'tip'];
  const darkKeys = ['barrel', 'grip', 'mag', 'fuller'];
  const accentKeys = ['sight', 'gem', 'rail', 'rune1', 'rune2', 'rune3'];

  for (const k of metalKeys) {
    if (parts[k]?.material) {
      parts[k].material.color.setHex(metal);
      if (parts[k].material.emissive) parts[k].material.emissiveIntensity = k === 'rail' && weapon.style === 'arcane' ? 0.35 : 0;
    }
  }
  for (const k of darkKeys) {
    if (parts[k]?.material) parts[k].material.color.setHex(dark);
  }
  for (const k of accentKeys) {
    if (parts[k]?.material) {
      parts[k].material.color.setHex(accent);
      if (parts[k].material.emissive) {
        parts[k].material.emissive.setHex(accent);
        parts[k].material.emissiveIntensity = weapon.style === 'arcane' ? 0.5 : 0.15;
      }
    }
  }
}
