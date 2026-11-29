// shapes.js — Crash Yard's buildable parts.
// Every part is a small group of verlet particles joined by constraints,
// so a crate can tip, a plank can snap loose and a wheel can actually roll.

'use strict';

const WOOD = ['#c98f3d', '#b57a2e', '#d9a44f'];
const STEEL = ['#7d8aa0', '#6b7a90', '#93a3b8'];
const BALL_COLORS = ['#e74c3c', '#3498db', '#2ecc71', '#f1c40f', '#9b59b6', '#e67e22'];

let colorCursor = 0;
function nextColor(list) {
  const c = list[colorCursor % list.length];
  colorCursor++;
  return c;
}

/** A bouncy ball: one particle. */
function spawnBall(world, x, y, r) {
  const p = world.addParticle(makeParticle(x, y, r || 16, {
    mass: 1, color: nextColor(BALL_COLORS), shape: 'ball',
  }));
  return { kind: 'ball', parts: [p] };
}

/** A wooden crate: four corner particles, edges + diagonals. */
function spawnCrate(world, x, y, size) {
  const s = (size || 44) / 2;
  const color = nextColor(WOOD);
  const tl = world.addParticle(makeParticle(x - s, y - s, 7, { mass: 1.2, color, shape: 'crate' }));
  const tr = world.addParticle(makeParticle(x + s, y - s, 7, { mass: 1.2, color, shape: 'crate' }));
  const br = world.addParticle(makeParticle(x + s, y + s, 7, { mass: 1.2, color, shape: 'crate' }));
  const bl = world.addParticle(makeParticle(x - s, y + s, 7, { mass: 1.2, color, shape: 'crate' }));
  const pts = [tl, tr, br, bl];
  const edges = [[0, 1], [1, 2], [2, 3], [3, 0], [0, 2], [1, 3]];
  for (const [i, j] of edges) world.addConstraint(makeConstraint(pts[i], pts[j], 1));
  return { kind: 'crate', parts: pts, size: size || 44, color };
}

/** A plank / beam between two points (drag to aim). */
function spawnPlank(world, x1, y1, x2, y2) {
  const color = nextColor(WOOD);
  const a = world.addParticle(makeParticle(x1, y1, 6, { mass: 1, color, shape: 'plank' }));
  const b = world.addParticle(makeParticle(x2, y2, 6, { mass: 1, color, shape: 'plank' }));
  const c = world.addConstraint(makeConstraint(a, b, 1));
  return { kind: 'plank', parts: [a, b], constraint: c, color };
}

/** A wheel: hub + rim particles with spokes. Rolls downhill on its own. */
function spawnWheel(world, x, y, r) {
  const rad = r || 26;
  const color = nextColor(STEEL);
  const hub = world.addParticle(makeParticle(x, y, 6, { mass: 1.5, color, shape: 'wheel' }));
  const rim = [];
  const n = 8;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    rim.push(world.addParticle(makeParticle(x + Math.cos(a) * rad, y + Math.sin(a) * rad, 6, {
      mass: 0.8, color, shape: 'wheel',
    })));
  }
  for (const p of rim) world.addConstraint(makeConstraint(hub, p, 1));
  for (let i = 0; i < n; i++) {
    world.addConstraint(makeConstraint(rim[i], rim[(i + 1) % n], 1));
  }
  return { kind: 'wheel', parts: [hub, ...rim], hub, rim, radius: rad, color };
}

/** A rope hanging from a pinned anchor down toward (x2, y2). */
function spawnRope(world, x1, y1, x2, y2, links) {
  const n = links || 10;
  const pts = [];
  const anchor = world.addParticle(makeParticle(x1, y1, 4, { pinned: true, color: '#8a6d3b', shape: 'rope' }));
  pts.push(anchor);
  let prev = anchor;
  for (let i = 1; i <= n; i++) {
    const t = i / n;
    const p = world.addParticle(makeParticle(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t, 4, {
      mass: 0.4, color: '#a08050', shape: 'rope',
    }));
    world.addConstraint(makeConstraint(prev, p, 0.98));
    pts.push(p);
    prev = p;
  }
  return { kind: 'rope', parts: pts };
}

/** A wrecking ball: rope from the crane + a heavy steel ball at the end. */
function spawnWrecker(world, x, y, length) {
  const rope = spawnRope(world, x, y, x, y + length, 12);
  const end = rope.parts[rope.parts.length - 1];
  const ball = world.addParticle(makeParticle(x, y + length + 26, 26, {
    mass: 6, color: '#4a4a55', shape: 'wrecker',
  }));
  world.addConstraint(makeConstraint(end, ball, 1));
  return { kind: 'wrecker', parts: [...rope.parts, ball], ball };
}

/** The golden star perched on a platform: knock it down to score. */
function spawnStar(world, x, y) {
  const pts = [];
  const n = 5;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 - Math.PI / 2;
    pts.push(world.addParticle(makeParticle(x + Math.cos(a) * 16, y + Math.sin(a) * 16, 6, {
      mass: 0.6, color: '#ffd700', shape: 'star',
    })));
  }
  for (let i = 0; i < n; i++) {
    world.addConstraint(makeConstraint(pts[i], pts[(i + 1) % n], 1));
    world.addConstraint(makeConstraint(pts[i], pts[(i + 2) % n], 1));
  }
  const cx = pts.reduce((s, p) => s + p.x, 0) / n;
  const cy = pts.reduce((s, p) => s + p.y, 0) / n;
  return { kind: 'star', parts: pts, homeX: cx, homeY: cy, down: false };
}

/** A breakable mortar joint between two particles: it holds its two
 * crates together at rest (preloaded 2 px short, so it actively pulls
 * the joint square) and snaps when a bomb strains it past its limit. */
function mortarJoint(world, a, b) {
  const c = makeConstraint(a, b, 1);
  c.rest -= 2;
  c.breakAt = 8;
  world.addConstraint(c);
  return c;
}

/** A pyramid tower of crates on a fixed column grid, mortared together:
 * every layer uses the same column x-positions, so each upper crate
 * rests squarely on the crate below it (never in a valley it can fall
 * through), and breakable mortar joints between neighbouring crates
 * hold the whole tower square until a bomb snaps them. The bottom row
 * spawns already resting on the ground (corner radius 7), so there is
 * no opening jolt to start the tower rocking. */
function buildTower(world, baseX, groundY, layers) {
  const made = [];
  const size = 46;
  const pitch = 60; // size + 2 * corner radius: corners touch at spawn
  const baseCount = 2 * layers - 1;
  const grid = [];
  for (let layer = 0; layer < layers; layer++) {
    grid[layer] = [];
    const y = groundY - 7 - size / 2 - layer * pitch;
    for (let j = layer; j < baseCount - layer; j++) {
      const x = baseX + (j - (baseCount - 1) / 2) * pitch;
      grid[layer][j] = spawnCrate(world, x, y, size);
      made.push(grid[layer][j]);
    }
  }
  for (let layer = 0; layer < layers; layer++) {
    for (let j = layer; j < baseCount - layer; j++) {
      const g = grid[layer][j];
      const right = grid[layer][j + 1];
      if (right) {
        mortarJoint(world, g.parts[1], right.parts[0]);
        mortarJoint(world, g.parts[2], right.parts[3]);
      }
      const above = layer + 1 < layers ? grid[layer + 1][j] : null;
      if (above) {
        mortarJoint(world, g.parts[0], above.parts[3]);
        mortarJoint(world, g.parts[1], above.parts[2]);
      }
    }
  }
  return made;
}

/** A little cart: two wheels joined by a plank chassis. */
function spawnCart(world, x, y) {
  const w1 = spawnWheel(world, x - 34, y, 22);
  const w2 = spawnWheel(world, x + 34, y, 22);
  const plank = spawnPlank(world, x - 34, y - 6, x + 34, y - 6);
  world.addConstraint(makeConstraint(w1.hub, plank.parts[0], 1));
  world.addConstraint(makeConstraint(w2.hub, plank.parts[1], 1));
  world.addConstraint(makeConstraint(w1.hub, w2.hub, 1));
  // the wheels and chassis are kept as named parts so the renderer
  // can draw them: a cart is a group of groups, not one shape
  return { kind: 'cart', parts: [...w1.parts, ...w2.parts, ...plank.parts], wheels: [w1, w2], chassis: plank };
}
