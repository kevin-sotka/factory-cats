# CLAUDE.md — FACTORY CATS

Context for Claude Code working in this repo. Read `PRD.md` for the full spec.

## What this is

FACTORY CATS — a first-person, Doom-style browser game. You bop cats with a pool noodle in an overrun candy factory; they get dizzy and poof, you score. Survive timed waves across 2 levels.

## Stack

- HTML + **vanilla JavaScript** (ES modules)
- **Three.js** for rendering (only runtime dependency)
- Fully **static** — no build step, no backend, no framework
- Hosted on **GitHub Pages**

## Run / preview locally

ES modules require serving over http (not `file://`, which fails CORS):

```bash
python3 -m http.server 8000   # then open http://localhost:8000
# or: npx serve
```

## Deploy (GitHub Pages)

- Push to `main`. In **Settings → Pages**, set source to `main` / root.
- The site serves `index.html` from the repo root. Everything stays static — nothing to build.
- Three.js from CDN = no install. If vendored instead, commit it under `src/` or `assets/`.

## File map

(mirrors PRD §8)

| File | Responsibility |
|---|---|
| `index.html` | Entry point; loads Three.js + `main.js` |
| `src/main.js` | Game loop, state machine (menu/playing/win/lose), wave orchestration |
| `src/player.js` | FPS controller, health, noodle switching |
| `src/noodles.js` | Red swing + blue throw/return, bendy deformation |
| `src/cats.js` | Spawn/pool, homing AI, dizzy→poof, Chonk variant |
| `src/levels.js` | Level + wave definitions, hazard placement |
| `src/world.js` | Factory geometry/materials, chocolate rivers |
| `src/hud.js` | Score, health, wave counter |

## Conventions

- Keep it dependency-light — Three.js is the *only* runtime dep. No bundler.
- Must run as plain static files served over http.
- Prefer cheap **distance-based collision** over a physics engine.
- **Pool/reuse** cat objects rather than create/destroy each spawn.
- Keep materials simple (`MeshLambertMaterial` / `MeshBasicMaterial`) for perf on Pages.
- Keep shipped public assets **original** (candy-factory aesthetic, original cat art) — not branded IP.

## Current status

v0.1 **shipped** (2026-06-09) — all 8 milestones complete. Live at https://kevin-sotka.github.io/factory-cats/ (GitHub Pages, `main` / root). Browser-tested end-to-end: both levels, both noodles, Chonks, chocolate rivers, win/lose/restart, zero console errors. Remaining: a human feel-check of real pointer lock (automated browsers can't engage it), plus PRD §10 open questions (sound, mobile, high scores).

## Gotchas

- ES modules will fail under `file://` — always serve over http.
- Pointer lock only engages after a user click.
- The blue noodle is a *found* pickup, not given at start; the red noodle is the default.
