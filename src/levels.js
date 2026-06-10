// levels.js — level definitions, wave schedules, hazard + pickup placement.
// Pure data; main.js drives the wave flow, world.js builds the geometry.

// Arena is a square centered on the origin.
export const ARENA = {
  size: 60,
  half: 30,
};

export const LEVELS = [
  {
    name: 'MAIN FLOOR',
    theme: 'pastel',          // bright candy palette
    rivers: false,
    // Blue noodle hidden behind the big gumball vat in the corner.
    bluePickup: { x: 19, z: -16 },
    waves: [
      { interval: 1.2,  cats: { standard: 4 } },
      { interval: 1.0,  cats: { standard: 6 } },
      { interval: 0.8,  cats: { standard: 9 } },
    ],
  },
  {
    name: 'THE LOWER WORKS',
    theme: 'dark',            // deeper, darker, chocolate everywhere
    rivers: true,
    // Re-hidden each level — this time tucked behind the corner vat.
    bluePickup: { x: -17, z: 17 },
    waves: [
      { interval: 1.0,  cats: { standard: 6 } },
      { interval: 0.9,  cats: { standard: 6, chonk: 2 } },
      { interval: 0.8,  cats: { standard: 8, chonk: 3 } },
      { interval: 0.65, cats: { standard: 9, chonk: 5 } },
    ],
  },
];

// Chocolate river channels for level 2 (axis-aligned rectangles on the floor).
// world.js builds meshes from these; main.js uses the same rects for the
// slow + health-drain check. Kept clear of the blue-noodle pickup spot.
export const RIVER_RECTS = [
  { minX: -ARENA.half, maxX: ARENA.half, minZ: -11, maxZ: -7 },
  { minX: -ARENA.half, maxX: ARENA.half, minZ: 8,  maxZ: 12 },
];

export function pointInRect(x, z, r) {
  return x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ;
}
