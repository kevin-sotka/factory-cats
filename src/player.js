// player.js — first-person controller: WASD + pointer-lock mouse look,
// health with i-frames, knockback, river slow. Weapon switching lives in
// main.js (it needs HUD + noodle state); this class owns body + camera rig.

import * as THREE from 'three';
import { ARENA } from './levels.js';

const EYE_HEIGHT = 1.7;
const MOVE_SPEED = 8.5;
const IFRAME_TIME = 0.8;
const PITCH_LIMIT = 1.45;

export class Player {
  constructor(camera) {
    this.camera = camera;

    // yaw rig → pitch rig → camera
    this.rig = new THREE.Object3D();
    this.pitch = new THREE.Object3D();
    this.rig.add(this.pitch);
    this.pitch.add(camera);
    this.rig.position.set(0, EYE_HEIGHT, 0);

    this.maxHealth = 100;
    this.health = 100;
    this.invuln = 0;
    this.slowFactor = 1;      // set by main.js when standing in chocolate
    this.knock = new THREE.Vector3();

    this.enabled = false;     // true while pointer-locked and playing
    this.moving = false;

    this.keys = new Set();
    window.addEventListener('keydown', (e) => this.keys.add(e.code));
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.keys.clear());
    document.addEventListener('mousemove', (e) => this._onMouseMove(e));
  }

  _onMouseMove(e) {
    if (!this.enabled) return;
    this.rig.rotation.y -= e.movementX * 0.0022;
    this.pitch.rotation.x -= e.movementY * 0.0022;
    this.pitch.rotation.x = Math.max(-PITCH_LIMIT, Math.min(PITCH_LIMIT, this.pitch.rotation.x));
  }

  reset() {
    this.health = this.maxHealth;
    this.invuln = 0;
    this.slowFactor = 1;
    this.knock.set(0, 0, 0);
    this.rig.position.set(0, EYE_HEIGHT, 0);
    this.rig.rotation.set(0, 0, 0);
    this.pitch.rotation.set(0, 0, 0);
    this.keys.clear();
  }

  get position() {
    return this.rig.position;
  }

  // Contact damage — gated by i-frames. Returns true if it landed.
  damage(amount) {
    if (this.invuln > 0 || this.health <= 0) return false;
    this.health = Math.max(0, this.health - amount);
    this.invuln = IFRAME_TIME;
    return true;
  }

  // Hazard drip damage — no i-frames, no flash spam.
  drain(amount) {
    if (this.health <= 0) return;
    this.health = Math.max(0, this.health - amount);
  }

  knockbackFrom(pos) {
    const dx = this.rig.position.x - pos.x;
    const dz = this.rig.position.z - pos.z;
    const d = Math.hypot(dx, dz) || 1;
    this.knock.x += (dx / d) * 7;
    this.knock.z += (dz / d) * 7;
  }

  _axis(negA, negB, posA, posB) {
    let v = 0;
    if (this.keys.has(negA) || this.keys.has(negB)) v -= 1;
    if (this.keys.has(posA) || this.keys.has(posB)) v += 1;
    return v;
  }

  update(dt) {
    this.invuln = Math.max(0, this.invuln - dt);

    let mx = 0, mz = 0;
    if (this.enabled) {
      mx = this._axis('KeyA', 'ArrowLeft', 'KeyD', 'ArrowRight');
      mz = this._axis('KeyW', 'ArrowUp', 'KeyS', 'ArrowDown');
    }
    this.moving = mx !== 0 || mz !== 0;

    if (this.moving) {
      // local move vector (forward = -Z) rotated by yaw into world space
      const len = Math.hypot(mx, mz);
      const lx = mx / len, lz = mz / len;
      const yaw = this.rig.rotation.y;
      const s = Math.sin(yaw), c = Math.cos(yaw);
      const dirX = lx * c + lz * s;
      const dirZ = -lx * s + lz * c;
      const speed = MOVE_SPEED * this.slowFactor;
      this.rig.position.x += dirX * speed * dt;
      this.rig.position.z += dirZ * speed * dt;
    }

    // knockback impulse with exponential decay
    this.rig.position.x += this.knock.x * dt;
    this.rig.position.z += this.knock.z * dt;
    const damp = Math.exp(-7 * dt);
    this.knock.multiplyScalar(damp);

    // arena bounds
    const lim = ARENA.half - 1.4;
    this.rig.position.x = Math.max(-lim, Math.min(lim, this.rig.position.x));
    this.rig.position.z = Math.max(-lim, Math.min(lim, this.rig.position.z));
    this.rig.position.y = EYE_HEIGHT;
  }
}
