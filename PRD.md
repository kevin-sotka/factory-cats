# FACTORY CATS — Product Requirements Document

> **Tagline:** "Cats have overrun Wonka's abandoned factory!"
> **Version:** 0.1 (MVP spec)
> **Owner:** Kevin / Meatbag Labs
> **Stack:** HTML + JavaScript + Three.js · fully static · GitHub Pages

---

## 1. Concept

A first-person, Doom-style arena game. You're armed with a pool noodle. Bop cats on the head — they spin dizzy and poof, and you score. The world is a candy-colored, whimsical-industrial factory that's been overrun. Two levels, wave-survival.

The whole pitch in one breath: *Doom, but the gun is a pool noodle and the demons are cats.*

## 2. Goals (MVP)

- Ship a **playable build to GitHub Pages with zero backend**.
- Prove the core loop: move, look, bop, score, survive.
- Two levels, two noodles, two cat types.
- Bias toward **simple and shippable** over feature-complete.

**Non-goals for v0.1:** multiplayer, save system, online leaderboards, heavy audio, mobile/touch controls, procedural levels.

## 3. Core Loop

1. Spawn into the factory floor, red pool noodle in hand.
2. Waves of cats spawn and home toward the player.
3. Bop a cat on the head → it spins dizzy → poof (removed) → **+1 point**.
4. Cats that reach you scratch you → lose health.
5. Survive all waves in the level → advance. Lose all health → game over.

## 4. Mechanics

### Weapons — the noodles (a little bendy)

- **Red noodle (default):** Melee single-bop. Short range, fast swing, reliable. One cat per swing. Always equipped from the start.
- **Blue noodle (found, not given):** A hidden pickup placed somewhere in each level — you have to find it. Ranged: **thrown like a lightsaber.** It launches forward in a bendy arc, dizzies *every* cat it passes through, then boomerangs back to your hand. While it's in flight you can't throw again until it returns (natural cooldown). Falls back to the red noodle if you prefer melee.
- **Bendy flavor (signature look):** both noodles visibly wobble/flex on swing, and the blue one undulates in flight — a sine-wave deformation along the noodle's length. This is the thing that makes the game *feel* like Factory Cats.

### Cats

- **Standard cat:** 1 bop = dizzy + poof. Trots toward the player on the floor plane.
- **Chonk cat (Level 2):** a fat orange lazy tabby (Garfield-style attitude). Takes **2 bops** — first bop staggers it, second dizzies + poofs. Slower mover, bigger body, bigger contact hitbox. The level-2 difficulty spike.
- **Dizzy state:** bopped cat spins in place with stars overhead, stops dealing damage, then despawns after ~1.2s.

### Hazards

- **Chocolate rivers (Level 2):** flowing chocolate channels cut across the floor. Stepping in slows your movement and slowly drains health (or knocks you back). They force you to route around them while waves close in — positioning becomes the level-2 skill.

### Player

- **Health** bar (e.g., 100). Cat contact deals chip damage with brief invulnerability frames so you don't get instantly chewed in a swarm.
- Health stays flat within a level for v0.1 (no pickups/regen yet — keep it simple).
- **First-person controller:** WASD + mouse-look (pointer lock). Viewmodel shows the noodle bobbing in hand.

## 5. Levels

| | Level 1 — Main Floor | Level 2 — The Lower Works |
|---|---|---|
| **Vibe** | Open candy-factory room, pastel/candy palette | Deeper, darker factory, chocolate everywhere |
| **Hazards** | None | Chocolate rivers |
| **Cats** | Standard only | Standard + Chonk |
| **Waves** | 3 | 4–5, escalating |
| **Blue noodle** | Hidden near a set piece | Hidden again (re-find each level) |

**Win:** survive all waves in the level. **Lose:** health hits 0.

## 6. Aesthetic / World

Whimsical candy factory — saturated candy palette, oversized pipes, glossy/gummy materials, conveyor motifs, rivers of chocolate. Low-poly geometry with bright, cheap materials (Lambert/Basic) to keep the GitHub Pages build light and fast. First-person noodle viewmodel bobs as you move.

> **Practical note for a public release:** lean on the *candy-factory aesthetic* and an *original* cat design rather than shipping named/branded IP (the "Wonka" name, an actual Garfield sprite, etc.). The vibe carries the joke without the trademark baggage — fine to keep the references in this internal spec, just keep the shipped assets original.

## 7. Controls

- **WASD / arrows** — move
- **Mouse** — look (pointer lock engages on click)
- **Left click** — swing red / throw blue
- **1 / 2** (or **Q**) — switch noodle, once blue is found
- **Esc** — release pointer / pause

## 8. Tech & Architecture

- **Pure static site:** `index.html` + ES-module JS + Three.js (CDN or vendored). No build step → drops straight onto GitHub Pages.
- Three.js scene, `PerspectiveCamera`, `PointerLockControls`.
- Simple state machine: `menu → playing → wave-transition → win / lose`.
- Cats use shared geometry and an object **pool** (reuse, don't create/destroy each spawn); homing steering toward the player on the XZ plane.
- Collision via cheap **distance checks**, not a physics engine.

### Suggested file structure

```
factory-cats/
├── index.html          # entry — loads Three.js + main.js
├── src/
│   ├── main.js         # bootstrap, game loop, state machine, wave orchestration
│   ├── player.js       # FPS controller, health, noodle switching
│   ├── noodles.js      # red swing + blue throw/return, bendy deformation
│   ├── cats.js         # spawn/pool, homing AI, dizzy→poof, Chonk variant
│   ├── levels.js       # level defs, wave schedules, hazard placement
│   ├── world.js        # factory geometry, materials, chocolate rivers
│   └── hud.js          # score, health, wave counter
├── assets/             # textures/models if any
├── CLAUDE.md
└── PRD.md
```

## 9. Build order (milestones)

1. Scene + FPS controller (move/look) inside the factory box.
2. Red noodle swing + one standard cat that homes toward you.
3. Bop → dizzy → poof → score + HUD.
4. Wave system + health + game-over → **Level 1 complete.**
5. Blue noodle pickup + thrown/return mechanic + bendy deform.
6. Level 2: Chonk cat (2 bops) + chocolate-river hazard + wave scaling.
7. Win/lose screens, level transition, polish pass.
8. Deploy to GitHub Pages.

## 10. Open questions / later

- Sound: bop SFX, meows, factory hum, dizzy stars chime?
- Mobile/touch controls?
- High score persistence via `localStorage`?
- Does the blue noodle carry between levels, or re-hide each level? (Spec assumes re-hide for simplicity.)
- Health pickups / between-wave regen?
