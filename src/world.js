// world.js — candy-factory geometry, materials, lighting, chocolate rivers.
// buildWorld() returns a handle with the river rects (for hazard checks),
// a per-frame update() for cheap ambient animation, and dispose().

import * as THREE from 'three';
import { ARENA, RIVER_RECTS } from './levels.js';

const PASTEL = {
  bg: 0xbfe7f7,
  fog: 0xbfe7f7,
  floor: 0xf7e3ef,
  stripe: 0xffc7dd,
  wall: 0xd9c2f0,
  trim: 0xff8fb0,
  pipeColors: [0xff6fa5, 0x5ec8f2, 0xffd34d, 0xb48ce8, 0x7fe0a8],
  hemiSky: 0xfff4fb,
  hemiGround: 0xd8b8e8,
  hemiIntensity: 0.95,
  dirIntensity: 0.85,
};

const DARK = {
  bg: 0x241318,
  fog: 0x241318,
  floor: 0x4a2c20,
  stripe: 0x5d3a28,
  wall: 0x3a2030,
  trim: 0x7a4a2a,
  pipeColors: [0x8a4b2d, 0x6b3a55, 0xa86a32, 0x5a4a7a, 0x7a2d3a],
  hemiSky: 0x9a7a8a,
  hemiGround: 0x3a2418,
  hemiIntensity: 0.55,
  dirIntensity: 0.5,
};

function lambert(color) {
  return new THREE.MeshLambertMaterial({ color });
}

export function buildWorld(scene, levelDef) {
  const palette = levelDef.theme === 'dark' ? DARK : PASTEL;
  const group = new THREE.Group();
  const half = ARENA.half;
  const animated = [];   // { mesh, fn(t) } cheap idle animations
  const rivers = [];

  scene.background = new THREE.Color(palette.bg);
  scene.fog = new THREE.Fog(palette.fog, 30, levelDef.theme === 'dark' ? 70 : 110);

  // ---------- lighting ----------
  const hemi = new THREE.HemisphereLight(palette.hemiSky, palette.hemiGround, palette.hemiIntensity);
  group.add(hemi);
  const dir = new THREE.DirectionalLight(0xffffff, palette.dirIntensity);
  dir.position.set(18, 30, 12);
  group.add(dir);
  if (levelDef.theme === 'dark') {
    // a couple of warm point-ish accents so the dark floor still reads
    const glow = new THREE.PointLight(0xff9a4d, 0.8, 45);
    glow.position.set(0, 8, 0);
    group.add(glow);
  }

  // ---------- floor + accent stripes ----------
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(ARENA.size, ARENA.size),
    lambert(palette.floor)
  );
  floor.rotation.x = -Math.PI / 2;
  group.add(floor);

  const stripeMat = lambert(palette.stripe);
  for (let i = -2; i <= 2; i++) {
    const stripe = new THREE.Mesh(new THREE.PlaneGeometry(ARENA.size, 2.4), stripeMat);
    stripe.rotation.x = -Math.PI / 2;
    stripe.position.set(0, 0.02, i * 11.5);
    group.add(stripe);
  }

  // ---------- walls ----------
  const wallMat = lambert(palette.wall);
  const trimMat = lambert(palette.trim);
  const wallGeo = new THREE.BoxGeometry(ARENA.size, 9, 1);
  const trimGeo = new THREE.BoxGeometry(ARENA.size, 0.8, 1.2);
  const wallDefs = [
    { x: 0, z: -half, ry: 0 },
    { x: 0, z: half, ry: 0 },
    { x: -half, z: 0, ry: Math.PI / 2 },
    { x: half, z: 0, ry: Math.PI / 2 },
  ];
  for (const w of wallDefs) {
    const wall = new THREE.Mesh(wallGeo, wallMat);
    wall.position.set(w.x, 4.5, w.z);
    wall.rotation.y = w.ry;
    group.add(wall);
    const trim = new THREE.Mesh(trimGeo, trimMat);
    trim.position.set(w.x, 1.0, w.z);
    trim.rotation.y = w.ry;
    group.add(trim);
  }

  // ---------- big candy pipes along the walls ----------
  const pipeGeo = new THREE.CylinderGeometry(0.9, 0.9, ARENA.size - 4, 10);
  palette.pipeColors.forEach((c, i) => {
    const pipe = new THREE.Mesh(pipeGeo, lambert(c));
    pipe.rotation.z = Math.PI / 2;
    pipe.position.set(0, 5.5 + (i % 3) * 1.9, (i % 2 === 0 ? -1 : 1) * (half - 1.6));
    group.add(pipe);
    if (i < 2) {
      const side = new THREE.Mesh(pipeGeo, lambert(c));
      side.rotation.x = Math.PI / 2;
      side.position.set((i === 0 ? -1 : 1) * (half - 1.6), 6.4, 0);
      group.add(side);
    }
  });

  // ---------- set pieces: vats, lollipops / gear stacks, conveyor ----------
  const vatGeo = new THREE.CylinderGeometry(3, 3.4, 5, 14);
  const vatRimGeo = new THREE.TorusGeometry(3, 0.4, 8, 14);
  const vatSpots = [
    { x: 22, z: -22 }, { x: -23, z: -20 }, { x: 21, z: 22 }, { x: -21, z: 21 },
  ];
  vatSpots.forEach((s, i) => {
    const vat = new THREE.Mesh(vatGeo, lambert(palette.pipeColors[i % palette.pipeColors.length]));
    vat.position.set(s.x, 2.5, s.z);
    group.add(vat);
    const rim = new THREE.Mesh(vatRimGeo, trimMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.set(s.x, 5, s.z);
    group.add(rim);
  });

  // lollipop pillars (pastel) or piston columns (dark)
  const stickGeo = new THREE.CylinderGeometry(0.25, 0.25, 6, 8);
  const popGeo = new THREE.SphereGeometry(1.6, 12, 10);
  const popSpots = [{ x: 10, z: -16 }, { x: -12, z: 15 }, { x: 14, z: 14 }, { x: -14, z: -14 }];
  popSpots.forEach((s, i) => {
    const stick = new THREE.Mesh(stickGeo, lambert(0xfff6e8));
    stick.position.set(s.x, 3, s.z);
    group.add(stick);
    const pop = new THREE.Mesh(popGeo, lambert(palette.pipeColors[(i + 2) % palette.pipeColors.length]));
    pop.position.set(s.x, 6.6, s.z);
    group.add(pop);
    animated.push({ mesh: pop, fn: (t) => { pop.rotation.y = t * 0.6 + i; } });
  });

  // conveyor: a long low block with spinning rollers
  const beltMat = lambert(levelDef.theme === 'dark' ? 0x2a1a22 : 0x6a5a7a);
  const belt = new THREE.Mesh(new THREE.BoxGeometry(20, 1, 3.4), beltMat);
  belt.position.set(-16, 0.5, -24);
  group.add(belt);
  const rollerGeo = new THREE.CylinderGeometry(0.5, 0.5, 3.8, 8);
  for (let i = 0; i < 5; i++) {
    const roller = new THREE.Mesh(rollerGeo, trimMat);
    roller.rotation.z = Math.PI / 2;
    roller.rotation.y = Math.PI / 2;
    roller.position.set(-24 + i * 4, 1.2, -24);
    group.add(roller);
    animated.push({ mesh: roller, fn: (t) => { roller.rotation.x = t * 2.5; } });
  }
  // candy boxes riding the belt (static, just decoration)
  const crateGeo = new THREE.BoxGeometry(1.4, 1.4, 1.4);
  for (let i = 0; i < 3; i++) {
    const crate = new THREE.Mesh(crateGeo, lambert(palette.pipeColors[i]));
    crate.position.set(-22 + i * 6, 1.7, -24);
    crate.rotation.y = i * 0.7;
    group.add(crate);
  }

  // scattered gumdrops on the floor
  const dropGeo = new THREE.SphereGeometry(0.55, 8, 6);
  for (let i = 0; i < 14; i++) {
    const drop = new THREE.Mesh(dropGeo, lambert(palette.pipeColors[i % palette.pipeColors.length]));
    const a = (i / 14) * Math.PI * 2;
    drop.position.set(Math.cos(a) * (8 + (i % 4) * 4.5), 0.35, Math.sin(a) * (9 + (i % 3) * 5));
    drop.scale.y = 0.7;
    group.add(drop);
  }

  // ---------- chocolate rivers (level 2 hazard) ----------
  if (levelDef.rivers) {
    const chocoMat = new THREE.MeshLambertMaterial({ color: 0x5a3318, emissive: 0x2a1206 });
    const bankMat = lambert(0x3a2010);
    for (const r of RIVER_RECTS) {
      const w = r.maxX - r.minX;
      const d = r.maxZ - r.minZ;
      const cx = (r.minX + r.maxX) / 2;
      const cz = (r.minZ + r.maxZ) / 2;
      const channel = new THREE.Mesh(new THREE.BoxGeometry(w, 0.3, d), chocoMat);
      channel.position.set(cx, 0.12, cz);
      group.add(channel);
      // banks
      for (const side of [-1, 1]) {
        const bank = new THREE.Mesh(new THREE.BoxGeometry(w, 0.5, 0.5), bankMat);
        bank.position.set(cx, 0.25, cz + side * (d / 2 + 0.25));
        group.add(bank);
      }
      // floating chocolate lumps drifting along the channel
      const lumpGeo = new THREE.SphereGeometry(0.5, 7, 6);
      for (let i = 0; i < 6; i++) {
        const lump = new THREE.Mesh(lumpGeo, bankMat);
        lump.scale.set(1, 0.5, 1);
        const offset = (i / 6) * w;
        lump.position.set(r.minX + offset, 0.3, cz + Math.sin(i * 2.4) * (d / 2 - 0.8));
        group.add(lump);
        animated.push({
          mesh: lump,
          fn: (t) => {
            lump.position.x = r.minX + ((offset + t * 2.2) % w);
          },
        });
      }
      rivers.push(r);
      // emissive pulse so the chocolate looks "alive"
      animated.push({
        mesh: channel,
        fn: (t) => {
          const p = 0.5 + Math.sin(t * 1.8) * 0.5;
          chocoMat.emissive.setRGB(0.16 + p * 0.06, 0.07 + p * 0.03, 0.02);
        },
      });
    }
  }

  scene.add(group);

  return {
    rivers,
    update(t) {
      for (const a of animated) a.fn(t);
    },
    dispose() {
      scene.remove(group);
      group.traverse((obj) => {
        if (obj.isMesh) {
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else if (obj.material) obj.material.dispose();
        }
      });
    },
  };
}
