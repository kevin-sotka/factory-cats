// cats.js — cat object pool, original primitive-built cat models, homing AI,
// bop → stagger/dizzy → poof lifecycle, Chonk variant, dizzy stars, poof puffs.

import * as THREE from 'three';
import { ARENA } from './levels.js';

export const CAT_TYPES = {
  standard: {
    speed: 3.4,
    scale: 1,
    hp: 1,
    hitRadius: 0.8,    // for noodle bops
    touchRadius: 1.1,  // for scratching the player
    damage: 10,
    colors: [0x8d8d99, 0x4a4a52, 0xc9c2b8, 0x6b5a4a, 0xb0a8d8],
  },
  chonk: {
    speed: 1.7,
    scale: 1.75,
    hp: 2,
    hitRadius: 1.3,
    touchRadius: 1.7,
    damage: 16,
    colors: [0xe8853a],
  },
};

const POOL_SIZE = 30;
const PUFF_POOL_SIZE = 10;
const DIZZY_TIME = 1.2;
const STAGGER_TIME = 0.6;
const SPAWN_TIME = 0.3;

// ---------- shared geometry (built once, reused by every cat) ----------
const G = {
  body: new THREE.SphereGeometry(0.5, 10, 8),
  head: new THREE.SphereGeometry(0.32, 10, 8),
  ear: new THREE.ConeGeometry(0.11, 0.24, 6),
  eye: new THREE.SphereGeometry(0.05, 6, 5),
  nose: new THREE.SphereGeometry(0.04, 6, 5),
  leg: new THREE.CylinderGeometry(0.08, 0.07, 0.4, 6),
  tail: new THREE.CylinderGeometry(0.055, 0.02, 0.75, 6),
  star: new THREE.OctahedronGeometry(0.11),
  puff: new THREE.SphereGeometry(0.5, 8, 6),
};
const SHARED = {
  eye: new THREE.MeshBasicMaterial({ color: 0x141414 }),
  nose: new THREE.MeshBasicMaterial({ color: 0xff8fa5 }),
  star: new THREE.MeshBasicMaterial({ color: 0xffd34d }),
};

// Build one cat rig. Forward = +Z (Object3D.lookAt points +Z at the target).
// Each cat gets ONE cloned fur material so stagger-flash doesn't affect others.
function buildCat() {
  const fur = new THREE.MeshLambertMaterial({ color: 0x8d8d99 });
  const group = new THREE.Group();

  const body = new THREE.Mesh(G.body, fur);
  body.scale.set(1, 0.78, 1.3);
  body.position.y = 0.5;
  group.add(body);

  const head = new THREE.Mesh(G.head, fur);
  head.position.set(0, 0.92, 0.5);
  group.add(head);

  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(G.ear, fur);
    ear.position.set(side * 0.15, 1.2, 0.45);
    ear.rotation.z = -side * 0.25;
    group.add(ear);

    const eye = new THREE.Mesh(G.eye, SHARED.eye);
    eye.position.set(side * 0.12, 0.98, 0.77);
    group.add(eye);
  }
  const nose = new THREE.Mesh(G.nose, SHARED.nose);
  nose.position.set(0, 0.88, 0.81);
  group.add(nose);

  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const leg = new THREE.Mesh(G.leg, fur);
      leg.position.set(sx * 0.24, 0.2, sz * 0.32);
      group.add(leg);
    }
  }

  const tail = new THREE.Mesh(G.tail, fur);
  tail.position.set(0, 0.78, -0.68);
  tail.rotation.x = 0.9;
  group.add(tail);

  // dizzy stars: 3 little stars orbiting a pivot above the head
  const starsPivot = new THREE.Group();
  starsPivot.position.y = 1.55;
  for (let i = 0; i < 3; i++) {
    const star = new THREE.Mesh(G.star, SHARED.star);
    const a = (i / 3) * Math.PI * 2;
    star.position.set(Math.cos(a) * 0.45, 0, Math.sin(a) * 0.45);
    starsPivot.add(star);
  }
  starsPivot.visible = false;
  group.add(starsPivot);

  group.visible = false;
  return { group, fur, starsPivot };
}

export class CatManager {
  constructor(scene) {
    this.scene = scene;
    this.onCatPoofed = null;            // () => void   (+1 score)
    this.onPlayerHit = null;            // (damage, fromPosition) => void

    this.cats = [];
    for (let i = 0; i < POOL_SIZE; i++) {
      const rig = buildCat();
      scene.add(rig.group);
      this.cats.push({
        ...rig,
        state: 'idle',   // idle | spawn | walk | stagger | dizzy
        type: 'standard',
        def: CAT_TYPES.standard,
        hp: 1,
        timer: 0,
        bobPhase: Math.random() * Math.PI * 2,
        speedJitter: 1,
        sweepId: -1,     // last blue-noodle throw that hit this cat
      });
    }

    // poof puffs
    this.puffs = [];
    for (let i = 0; i < PUFF_POOL_SIZE; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xffffff, transparent: true, opacity: 0.8, depthWrite: false,
      });
      const mesh = new THREE.Mesh(G.puff, mat);
      mesh.visible = false;
      scene.add(mesh);
      this.puffs.push({ mesh, mat, t: 0, active: false });
    }
  }

  reset() {
    for (const c of this.cats) {
      c.state = 'idle';
      c.group.visible = false;
      c.starsPivot.visible = false;
    }
    for (const p of this.puffs) {
      p.active = false;
      p.mesh.visible = false;
    }
  }

  activeCount() {
    let n = 0;
    for (const c of this.cats) if (c.state !== 'idle') n++;
    return n;
  }

  spawn(type, playerPos) {
    const cat = this.cats.find((c) => c.state === 'idle');
    if (!cat) return false;
    const def = CAT_TYPES[type];

    // pick a spot far from the player, inside the arena
    let x = 0, z = 0;
    for (let tries = 0; tries < 10; tries++) {
      x = (Math.random() * 2 - 1) * (ARENA.half - 3);
      z = (Math.random() * 2 - 1) * (ARENA.half - 3);
      const dx = x - playerPos.x, dz = z - playerPos.z;
      if (dx * dx + dz * dz > 12 * 12) break;
    }

    cat.type = type;
    cat.def = def;
    cat.hp = def.hp;
    cat.timer = SPAWN_TIME;
    cat.state = 'spawn';
    cat.sweepId = -1;
    cat.speedJitter = 0.85 + Math.random() * 0.3;
    cat.fur.color.setHex(def.colors[Math.floor(Math.random() * def.colors.length)]);
    cat.fur.emissive.setHex(0x000000);
    cat.group.position.set(x, 0, z);
    cat.group.scale.setScalar(0.05);
    cat.group.rotation.set(0, 0, 0);
    cat.group.visible = true;
    cat.starsPivot.visible = false;
    return true;
  }

  update(dt, playerPos, time) {
    for (const cat of this.cats) {
      if (cat.state === 'idle') continue;
      const g = cat.group;
      const def = cat.def;

      if (cat.state === 'spawn') {
        cat.timer -= dt;
        const p = 1 - Math.max(0, cat.timer / SPAWN_TIME);
        g.scale.setScalar(0.05 + p * (def.scale - 0.05));
        if (cat.timer <= 0) {
          g.scale.setScalar(def.scale);
          cat.state = 'walk';
        }
        continue;
      }

      if (cat.state === 'walk' || cat.state === 'stagger') {
        // face the player (XZ only)
        g.lookAt(playerPos.x, g.position.y, playerPos.z);

        if (cat.state === 'stagger') {
          cat.timer -= dt;
          // wobble + fade the flash
          g.rotation.z = Math.sin(cat.timer * 28) * 0.18;
          const f = Math.max(0, cat.timer / STAGGER_TIME);
          cat.fur.emissive.setRGB(f * 0.5, f * 0.5, f * 0.5);
          if (cat.timer <= 0) {
            g.rotation.z = 0;
            cat.fur.emissive.setHex(0x000000);
            cat.state = 'walk';
          }
        } else {
          // home toward the player on the XZ plane
          const dx = playerPos.x - g.position.x;
          const dz = playerPos.z - g.position.z;
          const dist = Math.hypot(dx, dz);
          if (dist > 0.001) {
            const step = def.speed * cat.speedJitter * dt;
            g.position.x += (dx / dist) * step;
            g.position.z += (dz / dist) * step;
          }
          // trot bob
          g.position.y = Math.abs(Math.sin(time * 9 + cat.bobPhase)) * 0.09 * def.scale;

          // scratch the player on contact (player i-frames gate the damage)
          if (dist < def.touchRadius + 0.45 && this.onPlayerHit) {
            this.onPlayerHit(def.damage, g.position);
          }
        }
        continue;
      }

      if (cat.state === 'dizzy') {
        cat.timer -= dt;
        g.rotation.y += dt * 11;
        cat.starsPivot.rotation.y -= dt * 7;
        if (cat.timer <= 0) {
          this._poof(cat);
        }
      }
    }

    // puff animation
    for (const p of this.puffs) {
      if (!p.active) continue;
      p.t += dt;
      const k = p.t / 0.35;
      if (k >= 1) {
        p.active = false;
        p.mesh.visible = false;
      } else {
        p.mesh.scale.setScalar(0.4 + k * 2.4);
        p.mat.opacity = 0.8 * (1 - k);
      }
    }
  }

  _poof(cat) {
    cat.state = 'idle';
    cat.group.visible = false;
    cat.starsPivot.visible = false;
    this._spawnPuff(cat.group.position, cat.def.scale);
    if (this.onCatPoofed) this.onCatPoofed(cat.type);
  }

  _spawnPuff(pos, scale) {
    const p = this.puffs.find((q) => !q.active) || this.puffs[0];
    p.active = true;
    p.t = 0;
    p.mesh.position.set(pos.x, 0.8 * scale, pos.z);
    p.mesh.scale.setScalar(0.4);
    p.mat.opacity = 0.8;
    p.mesh.visible = true;
  }

  // One bop: standard cats go straight to dizzy; a fresh Chonk staggers first.
  _bop(cat, awayFrom) {
    if (cat.state !== 'walk' && cat.state !== 'stagger') return false;
    cat.hp -= 1;
    // small knock away from the hit source
    if (awayFrom) {
      const dx = cat.group.position.x - awayFrom.x;
      const dz = cat.group.position.z - awayFrom.z;
      const d = Math.hypot(dx, dz) || 1;
      cat.group.position.x += (dx / d) * 0.6;
      cat.group.position.z += (dz / d) * 0.6;
    }
    if (cat.hp > 0) {
      cat.state = 'stagger';
      cat.timer = STAGGER_TIME;
    } else {
      cat.state = 'dizzy';
      cat.timer = DIZZY_TIME;
      cat.group.rotation.z = 0;
      cat.fur.emissive.setHex(0x000000);
      cat.starsPivot.visible = true;
    }
    return true;
  }

  // Red noodle: bops the SINGLE nearest cat inside a forward cone.
  bopCone(origin, dirXZ, range, cosLimit) {
    let best = null;
    let bestDist = Infinity;
    for (const cat of this.cats) {
      if (cat.state !== 'walk' && cat.state !== 'stagger') continue;
      const dx = cat.group.position.x - origin.x;
      const dz = cat.group.position.z - origin.z;
      const dist = Math.hypot(dx, dz);
      if (dist > range + cat.def.hitRadius) continue;
      if (dist > 0.001) {
        const dot = (dx / dist) * dirXZ.x + (dz / dist) * dirXZ.z;
        if (dot < cosLimit) continue;
      }
      if (dist < bestDist) {
        bestDist = dist;
        best = cat;
      }
    }
    if (best) return this._bop(best, origin);
    return false;
  }

  // Blue noodle in flight: dizzies (one bop) every cat it passes through.
  // sweepId stops the same throw from multi-hitting one cat every frame.
  dizzySweep(pos, radius, sweepId) {
    let hits = 0;
    for (const cat of this.cats) {
      if (cat.state !== 'walk' && cat.state !== 'stagger') continue;
      if (cat.sweepId === sweepId) continue;
      const dx = cat.group.position.x - pos.x;
      const dz = cat.group.position.z - pos.z;
      if (Math.hypot(dx, dz) < radius + cat.def.hitRadius) {
        cat.sweepId = sweepId;
        if (this._bop(cat, pos)) hits++;
      }
    }
    return hits;
  }
}
