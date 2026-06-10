// main.js — bootstrap, game loop, state machine, wave orchestration.
//
// State machine:
//   MENU → (start) → PLAYING ↔ PAUSED
//   PLAYING waves: announce → spawning → clearing → next wave
//   level 1 cleared → LEVEL_TRANSITION → PLAYING (level 2)
//   level 2 cleared → WIN ; health 0 → LOSE ; both → restart → PLAYING

import * as THREE from 'three';
import { Player } from './player.js';
import { Noodles, makeBluePickup } from './noodles.js';
import { CatManager } from './cats.js';
import { LEVELS, pointInRect } from './levels.js';
import { buildWorld } from './world.js';
import { HUD } from './hud.js';

const STATE = {
  MENU: 'menu',
  PLAYING: 'playing',
  PAUSED: 'paused',
  LEVEL_TRANSITION: 'level-transition',
  WIN: 'win',
  LOSE: 'lose',
};

const RIVER_SLOW = 0.45;
const RIVER_DPS = 6;

// ---------- renderer / scene / core objects ----------

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
document.body.appendChild(renderer.domElement);
const canvas = renderer.domElement;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(
  75, window.innerWidth / window.innerHeight, 0.1, 250
);

const hud = new HUD();
const player = new Player(camera);
scene.add(player.rig);
const cats = new CatManager(scene);
const noodles = new Noodles(scene, camera);

const clock = new THREE.Clock();
let time = 0;

// ---------- game state ----------

let state = STATE.MENU;
let stateBeforePause = STATE.PLAYING;
let score = 0;
let levelIndex = 0;
let world = null;
let pickupMesh = null;
let transitionTimer = 0;
let riverWarned = false;

// wave flow
let waveIndex = -1;
let waveState = 'announce'; // announce | spawning | clearing
let waveTimer = 0;
let spawnTimer = 0;
let spawnQueue = [];

// ---------- callbacks between modules ----------

cats.onCatPoofed = () => {
  score += 1;
  hud.setScore(score);
};

cats.onPlayerHit = (dmg, fromPos) => {
  if (state !== STATE.PLAYING) return;
  if (player.damage(dmg)) {
    hud.flashDamage();
    player.knockbackFrom(fromPos);
  }
};

noodles.onRedHit = (origin, dir, range, cosLimit) =>
  cats.bopCone(origin, dir, range, cosLimit);

noodles.onBlueSweep = (pos, radius, sweepId) =>
  cats.dizzySweep(pos, radius, sweepId);

noodles.onBlueReturn = () => hud.message('Blue noodle returned!', 1.2);

// ---------- level / wave orchestration ----------

function startGame() {
  score = 0;
  hud.setScore(0);
  startLevel(0);
  requestLock();
}

function startLevel(i) {
  levelIndex = i;
  const def = LEVELS[i];

  if (world) world.dispose();
  world = buildWorld(scene, def);

  cats.reset();
  noodles.reset();
  player.reset();
  riverWarned = false;

  if (pickupMesh) {
    scene.remove(pickupMesh);
    pickupMesh = null;
  }
  pickupMesh = makeBluePickup();
  pickupMesh.position.set(def.bluePickup.x, 0, def.bluePickup.z);
  scene.add(pickupMesh);

  hud.hideScreens();
  hud.show();
  hud.setWeapon('red');
  hud.setHealth(player.health, player.maxHealth);

  state = STATE.PLAYING;
  player.enabled = document.pointerLockElement === canvas;
  waveIndex = -1;
  nextWave();
}

function nextWave() {
  waveIndex += 1;
  const def = LEVELS[levelIndex];

  if (waveIndex >= def.waves.length) {
    // level cleared
    if (levelIndex === LEVELS.length - 1) {
      doWin();
    } else {
      state = STATE.LEVEL_TRANSITION;
      transitionTimer = 3.0;
      hud.banner(`${def.name} CLEAR!\nDescending to ${LEVELS[levelIndex + 1].name}…`, 2.8);
    }
    return;
  }

  // build a shuffled spawn queue from the wave definition
  spawnQueue = [];
  const wave = def.waves[waveIndex];
  for (const [type, count] of Object.entries(wave.cats)) {
    for (let k = 0; k < count; k++) spawnQueue.push(type);
  }
  for (let k = spawnQueue.length - 1; k > 0; k--) {
    const j = Math.floor(Math.random() * (k + 1));
    [spawnQueue[k], spawnQueue[j]] = [spawnQueue[j], spawnQueue[k]];
  }

  waveState = 'announce';
  waveTimer = 1.6;
  hud.setWave(waveIndex + 1, def.waves.length, def.name);
  hud.banner(`WAVE ${waveIndex + 1} / ${def.waves.length}`, 1.5);
}

function doWin() {
  state = STATE.WIN;
  player.enabled = false;
  hud.hide();
  hud.showWin(score);
  exitLock();
}

function doLose() {
  state = STATE.LOSE;
  player.enabled = false;
  hud.hide();
  hud.showLose(score);
  exitLock();
}

function pauseGame() {
  if (state !== STATE.PLAYING && state !== STATE.LEVEL_TRANSITION) return;
  stateBeforePause = state;
  state = STATE.PAUSED;
  player.enabled = false;
  hud.showScreen('pause');
}

function resumeGame() {
  if (state !== STATE.PAUSED) return;
  state = stateBeforePause;
  player.enabled = true;
  hud.hideScreens();
}

// ---------- pointer lock plumbing ----------

function requestLock() {
  try {
    const p = canvas.requestPointerLock();
    if (p && typeof p.catch === 'function') p.catch(() => {});
  } catch (e) {
    /* pointer lock can fail right after Esc — pause screen covers this */
  }
}

function exitLock() {
  if (document.pointerLockElement) document.exitPointerLock();
}

document.addEventListener('pointerlockchange', () => {
  const locked = document.pointerLockElement === canvas;
  if (locked) {
    if (state === STATE.PAUSED) resumeGame();
    player.enabled = state === STATE.PLAYING || state === STATE.LEVEL_TRANSITION;
  } else {
    player.enabled = false;
    if (state === STATE.PLAYING || state === STATE.LEVEL_TRANSITION) pauseGame();
  }
});

document.addEventListener('pointerlockerror', () => {
  if (state === STATE.PLAYING || state === STATE.LEVEL_TRANSITION) pauseGame();
});

// ---------- input ----------

document.addEventListener('mousedown', (e) => {
  if (e.button !== 0) return;
  if (state === STATE.PLAYING && document.pointerLockElement === canvas) {
    noodles.attack();
  }
});

document.addEventListener('keydown', (e) => {
  if (state !== STATE.PLAYING) return;
  if (e.code === 'Digit1') {
    noodles.equip('red');
  } else if (e.code === 'Digit2' || e.code === 'KeyQ') {
    const want = e.code === 'KeyQ'
      ? (noodles.current === 'red' ? 'blue' : 'red')
      : 'blue';
    if (want === 'blue' && !noodles.hasBlue) {
      hud.message("You haven't found the blue noodle yet…", 1.6);
    } else {
      noodles.equip(want);
    }
  }
});

// UI buttons
document.getElementById('start-btn').addEventListener('click', startGame);
document.getElementById('lose-restart-btn').addEventListener('click', startGame);
document.getElementById('win-restart-btn').addEventListener('click', startGame);
document.getElementById('resume-btn').addEventListener('click', requestLock);

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// ---------- per-frame updates ----------

function updatePlaying(dt) {
  player.update(dt);

  // chocolate rivers: slow + drain while standing in a channel
  let inRiver = false;
  if (world && world.rivers.length) {
    const p = player.position;
    for (const r of world.rivers) {
      if (pointInRect(p.x, p.z, r)) { inRiver = true; break; }
    }
  }
  player.slowFactor = inRiver ? RIVER_SLOW : 1;
  if (inRiver) {
    player.drain(RIVER_DPS * dt);
    if (!riverWarned) {
      riverWarned = true;
      hud.message('Chocolate! It slows you down and burns… get out!', 2.2);
    }
  }

  noodles.update(dt, time, player.moving);
  cats.update(dt, player.position, time);

  // blue noodle pickup
  if (pickupMesh) {
    pickupMesh.rotation.y = time * 1.2;
    pickupMesh.position.y = 0.25 + Math.sin(time * 2.4) * 0.15;
    if (!noodles.hasBlue) {
      const dx = player.position.x - pickupMesh.position.x;
      const dz = player.position.z - pickupMesh.position.z;
      if (dx * dx + dz * dz < 2.2 * 2.2) {
        noodles.pickUpBlue();
        scene.remove(pickupMesh);
        pickupMesh = null;
        hud.message('BLUE NOODLE FOUND! Left click to throw · 1/2/Q to switch', 3.5);
      }
    }
  }

  // wave flow
  if (waveState === 'announce') {
    waveTimer -= dt;
    if (waveTimer <= 0) {
      waveState = 'spawning';
      spawnTimer = 0.2;
    }
  } else if (waveState === 'spawning') {
    spawnTimer -= dt;
    if (spawnTimer <= 0 && spawnQueue.length > 0) {
      // only consume the queue entry if the pool had a free cat
      if (cats.spawn(spawnQueue[spawnQueue.length - 1], player.position)) {
        spawnQueue.pop();
      }
      spawnTimer = LEVELS[levelIndex].waves[waveIndex].interval;
    }
    if (spawnQueue.length === 0) waveState = 'clearing';
  } else if (waveState === 'clearing') {
    if (cats.activeCount() === 0) nextWave();
  }

  // HUD
  hud.setHealth(player.health, player.maxHealth);
  hud.setWeapon(
    noodles.current === 'blue'
      ? (noodles.blueInFlight ? 'blue-out' : 'blue')
      : 'red'
  );

  if (player.health <= 0) doLose();
}

function animate() {
  requestAnimationFrame(animate);
  tick(Math.min(clock.getDelta(), 0.05));
  renderer.render(scene, camera);
}

// One simulation step (no render) — animate() calls this every frame;
// the __FC debug hook can call it directly to step the game deterministically.
function tick(dt) {
  time += dt;

  if (state === STATE.PLAYING) {
    updatePlaying(dt);
  } else if (state === STATE.LEVEL_TRANSITION) {
    // keep the player moving + world alive during the level banner
    player.update(dt);
    noodles.update(dt, time, player.moving);
    cats.update(dt, player.position, time); // lets last puffs finish
    transitionTimer -= dt;
    if (transitionTimer <= 0) startLevel(levelIndex + 1);
  }

  if (world) world.update(time);
  if (pickupMesh && state !== STATE.PLAYING) {
    pickupMesh.rotation.y = time * 1.2;
    pickupMesh.position.y = 0.25 + Math.sin(time * 2.4) * 0.15;
  }
}

// menu backdrop: build level 1 world behind the title screen
world = buildWorld(scene, LEVELS[0]);
animate();

// debug/test hook — lets automated tests (and curious players) poke the game
// from the console. Not used by any game code.
window.__FC = {
  get state() { return state; },
  set state(s) { state = s; },
  get score() { return score; },
  get levelIndex() { return levelIndex; },
  get waveIndex() { return waveIndex; },
  get waveState() { return waveState; },
  get spawnQueue() { return spawnQueue; },
  get world() { return world; },
  player, cats, noodles, hud, camera, scene,
  startGame, startLevel, nextWave, doWin, doLose, pauseGame, resumeGame, tick,
};
