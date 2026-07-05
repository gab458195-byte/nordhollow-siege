import * as THREE from 'three';
import { buildWeaponVisual } from './weapon-model.js';

export class WeaponPreview {
  constructor(container) {
    this.container = container;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x1a2438);
    this.camera = new THREE.PerspectiveCamera(40, 1, 0.1, 20);
    this.camera.position.set(0, 0, 1.4);
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.container.appendChild(this.renderer.domElement);

    const amb = new THREE.AmbientLight(0x8899aa, 0.9);
    this.scene.add(amb);
    const key = new THREE.DirectionalLight(0xffeedd, 1.1);
    key.position.set(2, 3, 4);
    this.scene.add(key);
    const rim = new THREE.PointLight(0x00e5ff, 0.6, 8);
    rim.position.set(-1, 1, 2);
    this.scene.add(rim);

    this.group = new THREE.Group();
    this.scene.add(this.group);
    this.running = false;
    this.weapon = null;
  }

  setWeapon(weapon) {
    this.weapon = weapon;
    this.group.clear();
    if (!weapon) return;
    const built = buildWeaponVisual(weapon);
    built.group.rotation.y = Math.PI * 0.15;
    built.group.position.set(-0.2, -0.15, 0);
    this.group.add(built.group);
  }

  resize() {
    const w = this.container.clientWidth || 200;
    const h = this.container.clientHeight || 120;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.resize();
    const tick = () => {
      if (!this.running) return;
      this.group.rotation.y += 0.012;
      this.renderer.render(this.scene, this.camera);
      requestAnimationFrame(tick);
    };
    tick();
  }

  stop() {
    this.running = false;
  }

  dispose() {
    this.stop();
    this.renderer?.dispose();
    if (this.renderer?.domElement?.parentNode) {
      this.renderer.domElement.parentNode.removeChild(this.renderer.domElement);
    }
    this.renderer = null;
    this.group = null;
  }
}
