import * as THREE from 'three';
import { buildThirdPersonBody, applySkinToBodyParts, applyArmorToBodyParts, animateMinecraftWalk } from './player-model.js';

export class CharacterPreview {
  constructor(container) {
    this.container = container;
    this.width = 280;
    this.height = 240;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xe8f0f8);
    this.scene.fog = new THREE.Fog(0xd8e8f4, 12, 28);

    this.camera = new THREE.PerspectiveCamera(36, this.width / this.height, 0.1, 50);
    this.camera.position.set(0.2, 1.15, 3.6);
    this.camera.lookAt(0, 0.95, 0);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'low-power' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    container.appendChild(this.renderer.domElement);

    const hemi = new THREE.HemisphereLight(0xffffff, 0xb8c8d8, 1.35);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff8ee, 1.5);
    sun.position.set(3, 6, 4);
    sun.castShadow = true;
    sun.shadow.mapSize.set(512, 512);
    this.scene.add(sun);

    const fill = new THREE.DirectionalLight(0xc8e8ff, 0.55);
    fill.position.set(-3, 2, -2);
    this.scene.add(fill);

    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(2.2, 32),
      new THREE.MeshStandardMaterial({ color: 0xf0f4fa, roughness: 0.85, metalness: 0.05 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.scene.add(floor);

    const built = buildThirdPersonBody();
    this.body = built.group;
    this.bodyParts = built.parts;
    this.body.traverse((child) => {
      if (child.isMesh) child.castShadow = true;
    });
    this.scene.add(this.body);

    this._running = false;
    this._angle = 0;
    this._walkPhase = 0;

    this.resize();
  }

  setSkin(skin) {
    if (!skin || !this.bodyParts) return;
    applySkinToBodyParts(this.bodyParts, skin);
    this.renderOnce();
  }

  setArmor(armor) {
    if (!armor || !this.bodyParts) return;
    applyArmorToBodyParts(this.bodyParts, armor);
    this.renderOnce();
  }

  start() {
    if (this._running) return;
    this._running = true;
    this._tick();
  }

  stop() {
    this._running = false;
  }

  renderOnce() {
    if (!this.body || !this.renderer) return;
    animateMinecraftWalk(this.bodyParts, this._walkPhase, true, { dt: 0.016, sprint: false });
    this.renderer.render(this.scene, this.camera);
  }

  _tick() {
    if (!this._running) return;
    requestAnimationFrame(() => this._tick());
    this._angle += 0.008;
    this._walkPhase += 0.08;
    this.body.rotation.y = this._angle;
    animateMinecraftWalk(this.bodyParts, this._walkPhase, true, { dt: 0.016, sprint: false });
    this.renderer.render(this.scene, this.camera);
  }

  resize() {
    if (!this.container || !this.renderer) return;
    const w = this.container.clientWidth || this.container.offsetWidth || 280;
    this.width = Math.max(160, w);
    this.height = Math.max(180, this.container.clientHeight || 240);
    this.camera.aspect = this.width / this.height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(this.width, this.height, false);
  }

  dispose() {
    this.stop();
    if (this.body) {
      this.body.traverse((child) => {
        if (child.isMesh) {
          child.geometry?.dispose();
          if (child.material) {
            if (Array.isArray(child.material)) child.material.forEach((m) => m.dispose());
            else child.material.dispose();
          }
        }
      });
    }
    this.renderer?.dispose();
    if (this.renderer?.domElement?.parentNode) {
      this.renderer.domElement.parentNode.removeChild(this.renderer.domElement);
    }
    this.body = null;
    this.bodyParts = null;
    this.renderer = null;
  }
}
