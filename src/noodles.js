// noodles.js — the red melee noodle and the blue boomerang noodle.
// Both share the signature "bendy" look: a sine-wave deformation along the
// noodle's length, recomputed every frame on a segmented cylinder.

import * as THREE from 'three';
import { ARENA } from './levels.js';

const RED = 0xff3b52;
const BLUE = 0x2e9cf2;

const SWING_TIME = 0.3;       // seconds for a full red swing
const SWING_HIT_AT = 0.45;    // fraction of the swing where the hit lands
const RED_RANGE = 3.4;
const RED_CONE_COS = 0.55;    // ~56 degree half-angle

const THROW_SPEED = 17;
const RETURN_SPEED = 21;
const THROW_MAX_DIST = 17;
const BLUE_SWEEP_RADIUS = 1.6;

// ---------- bendy noodle mesh helper ----------

// Segmented cylinder, base at local origin, extending +Y. We keep a copy of
// the rest-pose vertices and push them sideways with a travelling sine wave.
export function makeNoodleMesh(color, length = 1.25, radius = 0.07) {
  const geo = new THREE.CylinderGeometry(radius, radius * 0.9, length, 8, 16);
  geo.translate(0, length / 2, 0);
  const mat = new THREE.MeshLambertMaterial({ color });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.userData.basePos = Float32Array.from(geo.attributes.position.array);
  mesh.userData.noodleLength = length;
  return mesh;
}

// amp: max sideways offset at the tip. freq: waves along the length.
export function bendNoodle(mesh, time, amp, freq = 5, speed = 11) {
  const attr = mesh.geometry.attributes.position;
  const base = mesh.userData.basePos;
  const len = mesh.userData.noodleLength;
  for (let i = 0; i < attr.count; i++) {
    const y = base[i * 3 + 1];
    const t = y / len; // 0 at handle → 1 at tip (handle stays put)
    const off = Math.sin(time * speed + t * freq) * amp * t;
    attr.array[i * 3] = base[i * 3] + off;
  }
  attr.needsUpdate = true;
  mesh.geometry.computeVertexNormals();
}

// Static pickup prop: a bent blue noodle on a little glowing ring.
export function makeBluePickup() {
  const group = new THREE.Group();
  const noodle = makeNoodleMesh(BLUE, 1.4, 0.09);
  bendNoodle(noodle, 1.7, 0.3, 4, 1); // freeze a lazy S-curve into it
  noodle.rotation.z = 0.5;
  noodle.position.y = 0.4;
  group.add(noodle);
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.9, 0.08, 8, 20),
    new THREE.MeshBasicMaterial({ color: 0x9fd8ff })
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.15;
  group.add(ring);
  return group;
}

// ---------- the weapon manager ----------

export class Noodles {
  constructor(scene, camera) {
    this.scene = scene;
    this.camera = camera;

    this.onRedHit = null;     // (originVec3, dirXZ, range, cosLimit) => bool hit
    this.onBlueSweep = null;  // (posVec3, radius, sweepId) => hits
    this.onBlueReturn = null; // () => void (HUD ping)

    this.hasBlue = false;
    this.current = 'red';     // 'red' | 'blue'

    // --- viewmodel (attached to the camera) ---
    this.viewmodel = new THREE.Group();
    this.viewmodel.position.set(0.42, -0.42, -0.62);
    this.viewmodel.rotation.set(-1.05, -0.15, -0.3); // resting pose, tip up-forward (foreshortened so it doesn't fill the screen)
    camera.add(this.viewmodel);

    this.redMesh = makeNoodleMesh(RED, 1.25, 0.07);
    this.blueMesh = makeNoodleMesh(BLUE, 1.25, 0.07);
    this.blueMesh.visible = false;
    this.viewmodel.add(this.redMesh);
    this.viewmodel.add(this.blueMesh);

    this.baseVMPos = this.viewmodel.position.clone();
    this.baseVMRot = this.viewmodel.rotation.clone();

    // --- red swing state ---
    this.swinging = false;
    this.swingT = 0;
    this.swingHitDone = false;

    // --- blue flight state ---
    this.blueInFlight = false;
    this.bluePhase = 'out';   // 'out' | 'return'
    this.blueDist = 0;
    this.blueOrigin = new THREE.Vector3();
    this.blueDir = new THREE.Vector3();
    this.blueSide = new THREE.Vector3();
    this.throwId = 0;

    // Thrown blue noodle: lies horizontally along the group's local X axis;
    // the group then spins around world Y like a thrown lightsaber.
    this.thrownMesh = makeNoodleMesh(BLUE, 1.5, 0.09);
    this.thrownMesh.rotation.z = Math.PI / 2;  // +Y length → -X
    this.thrownMesh.position.x = 0.75;         // center it on the group origin
    this.thrownGroup = new THREE.Group();
    this.thrownGroup.add(this.thrownMesh);
    this.thrownGroup.visible = false;
    scene.add(this.thrownGroup);

    this._tmp = new THREE.Vector3();
    this._camPos = new THREE.Vector3();
    this._camDir = new THREE.Vector3();
  }

  reset() {
    this.hasBlue = false;
    this.current = 'red';
    this.swinging = false;
    this.swingT = 0;
    this.blueInFlight = false;
    this.thrownGroup.visible = false;
    this.viewmodel.position.copy(this.baseVMPos);
    this.viewmodel.rotation.copy(this.baseVMRot);
    this._refreshViewmodel();
  }

  pickUpBlue() {
    this.hasBlue = true;
    this.equip('blue');
  }

  equip(which) {
    if (which === 'blue' && !this.hasBlue) return false;
    if (this.current === which) return false;
    this.current = which;
    this._refreshViewmodel();
    return true;
  }

  toggle() {
    return this.equip(this.current === 'red' ? 'blue' : 'red');
  }

  _refreshViewmodel() {
    this.redMesh.visible = this.current === 'red';
    this.blueMesh.visible = this.current === 'blue' && !this.blueInFlight;
  }

  // Left click while playing.
  attack() {
    if (this.current === 'red') {
      if (!this.swinging) {
        this.swinging = true;
        this.swingT = 0;
        this.swingHitDone = false;
      }
    } else if (this.current === 'blue' && !this.blueInFlight) {
      this._throwBlue();
    }
  }

  _throwBlue() {
    this.blueInFlight = true;
    this.bluePhase = 'out';
    this.blueDist = 0;
    this.throwId++;

    this.camera.getWorldPosition(this.blueOrigin);
    this.camera.getWorldDirection(this.blueDir);
    this.blueDir.y = 0;
    if (this.blueDir.lengthSq() < 0.0001) this.blueDir.set(0, 0, -1);
    this.blueDir.normalize();
    this.blueSide.set(-this.blueDir.z, 0, this.blueDir.x); // perpendicular on XZ
    this.blueOrigin.y = 1.1; // cat head height

    this.thrownGroup.position.copy(this.blueOrigin);
    this.thrownGroup.visible = true;
    this._refreshViewmodel();
  }

  // dt + context from the player: walking bob + camera info.
  update(dt, time, playerMoving) {
    // ---- viewmodel idle wobble + walk bob ----
    const vm = this.viewmodel;
    vm.position.copy(this.baseVMPos);
    vm.rotation.copy(this.baseVMRot);
    if (playerMoving) {
      vm.position.y += Math.sin(time * 9) * 0.03;
      vm.position.x += Math.cos(time * 4.5) * 0.015;
    }

    // bendy idle wobble; harder wobble mid-swing
    const heldAmp = this.swinging ? 0.22 : 0.05;
    const held = this.current === 'red' ? this.redMesh : this.blueMesh;
    if (held.visible) bendNoodle(held, time, heldAmp);

    // ---- red swing animation ----
    if (this.swinging) {
      this.swingT += dt;
      const p = Math.min(this.swingT / SWING_TIME, 1);
      const arc = Math.sin(p * Math.PI); // 0 → 1 → 0
      vm.rotation.x = this.baseVMRot.x - arc * 1.0;
      vm.rotation.z = this.baseVMRot.z + arc * 0.7;
      vm.position.z = this.baseVMPos.z - arc * 0.25;

      if (!this.swingHitDone && p >= SWING_HIT_AT) {
        this.swingHitDone = true;
        if (this.onRedHit) {
          this.camera.getWorldPosition(this._camPos);
          this.camera.getWorldDirection(this._camDir);
          this._camDir.y = 0;
          if (this._camDir.lengthSq() < 0.0001) this._camDir.set(0, 0, -1);
          this._camDir.normalize();
          this.onRedHit(this._camPos, this._camDir, RED_RANGE, RED_CONE_COS);
        }
      }
      if (p >= 1) this.swinging = false;
    }

    // ---- blue noodle flight ----
    if (this.blueInFlight) {
      const tg = this.thrownGroup;
      tg.rotation.y += dt * 14;                       // lightsaber spin
      bendNoodle(this.thrownMesh, time, 0.35, 6, 16); // undulate in flight

      if (this.bluePhase === 'out') {
        this.blueDist += THROW_SPEED * dt;
        // straight line + a sideways sine wiggle = bendy arc
        this._tmp.copy(this.blueOrigin)
          .addScaledVector(this.blueDir, this.blueDist)
          .addScaledVector(this.blueSide, Math.sin(this.blueDist * 0.45) * 1.1);
        tg.position.copy(this._tmp);

        const m = ARENA.half - 1.2;
        if (this.blueDist >= THROW_MAX_DIST ||
            Math.abs(tg.position.x) > m || Math.abs(tg.position.z) > m) {
          this.bluePhase = 'return';
        }
        if (this.onBlueSweep) {
          this.onBlueSweep(tg.position, BLUE_SWEEP_RADIUS, this.throwId * 2);
        }
      } else {
        // boomerang home back to the player's hand
        this.camera.getWorldPosition(this._camPos);
        this._tmp.copy(this._camPos).sub(tg.position);
        const d = this._tmp.length();
        if (d < 1.3) {
          this.blueInFlight = false;
          tg.visible = false;
          this._refreshViewmodel();
          if (this.onBlueReturn) this.onBlueReturn();
        } else {
          this._tmp.normalize();
          tg.position.addScaledVector(this._tmp, RETURN_SPEED * dt);
          if (this.onBlueSweep) {
            // separate sweep id on the return pass — a boomerang can land the
            // second bop on a Chonk it staggered on the way out
            this.onBlueSweep(tg.position, BLUE_SWEEP_RADIUS, this.throwId * 2 + 1);
          }
        }
      }
    }
  }
}
