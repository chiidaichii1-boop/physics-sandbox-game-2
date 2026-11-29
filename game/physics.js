// physics.js — Crash Yard's verlet physics core.
// A tiny 2D rigid-ish body engine: point masses joined by distance
// constraints. Crates, planks, wheels and ropes are all built from the
// same two primitives, which is what makes structures collapse so nicely.

'use strict';

const YARD = {
  width: 1280,
  height: 720,
  groundY: 660,
  gravity: 0.55,
  damping: 0.995,
  iterations: 6,
};

/** One point mass. px/py is where it was last step (verlet). */
function makeParticle(x, y, radius, opts) {
  const o = opts || {};
  return {
    x, y, px: x, py: y,
    r: radius,
    invMass: o.pinned ? 0 : 1 / (o.mass || 1),
    pinned: !!o.pinned,
    shape: o.shape || 'ball',
    color: o.color || '#f2c14e',
    id: o.id || 0,
  };
}

/** A distance constraint between two particles. */
function makeConstraint(a, b, stiffness) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  return { a, b, rest: Math.hypot(dx, dy), stiffness: stiffness == null ? 1 : stiffness };
}

/** A static line segment (ramp, platform, wall ledge). */
function makeSegment(x1, y1, x2, y2) {
  return { x1, y1, x2, y2 };
}

class World {
  constructor() {
    this.particles = [];
    this.constraints = [];
    this.segments = [];
    this.gravity = YARD.gravity;
    this.wind = 0;
    this.time = 0;
    this.nextId = 1;
    /** How many breakable joints have snapped so far. */
    this.broken = 0;
    /** Optional hook: called with (x, y) when a joint snaps. */
    this.onJointBreak = null;
  }

  addParticle(p) { p.id = this.nextId++; this.particles.push(p); return p; }
  addConstraint(c) { this.constraints.push(c); return c; }
  addSegment(s) { this.segments.push(s); return s; }

  removeParticle(p) {
    this.particles = this.particles.filter((q) => q !== p);
    this.constraints = this.constraints.filter((c) => c.a !== p && c.b !== p);
  }

  /** One fixed simulation step. */
  step() {
    this.time++;
    const g = this.gravity;
    const w = this.wind;
    for (const p of this.particles) {
      if (p.pinned) continue;
      const vx = (p.x - p.px) * YARD.damping;
      const vy = (p.y - p.py) * YARD.damping;
      p.px = p.x; p.py = p.y;
      p.x += vx + w;
      p.y += vy + g;
    }
    for (let i = 0; i < YARD.iterations; i++) {
      this.solveConstraints();
      this.solveCollisions();
      this.solveSegments();
      this.solveBounds();
    }
  }

  solveConstraints() {
    for (const c of this.constraints) {
      if (c.dead) continue;
      const a = c.a, b = c.b;
      let dx = b.x - a.x;
      let dy = b.y - a.y;
      let dist = Math.hypot(dx, dy);
      if (dist === 0) { dx = 0.01; dy = 0; dist = 0.01; }
      // A breakable joint (mortar) snaps when strained past its limit:
      // the tower holds together at rest and comes apart when bombed.
      if (c.breakAt !== undefined && Math.abs(dist - c.rest) > c.breakAt) {
        c.dead = true;
        this.broken++;
        if (this.onJointBreak) this.onJointBreak((a.x + b.x) / 2, (a.y + b.y) / 2);
        continue;
      }
      const diff = (dist - c.rest) / dist;
      const w1 = a.invMass, w2 = b.invMass;
      const sum = w1 + w2;
      if (sum === 0) continue;
      const k = c.stiffness;
      const ox = dx * diff * k;
      const oy = dy * diff * k;
      a.x += ox * (w1 / sum);
      a.y += oy * (w1 / sum);
      b.x -= ox * (w2 / sum);
      b.y -= oy * (w2 / sum);
    }
  }

  solveCollisions() {
    const ps = this.particles;
    for (let i = 0; i < ps.length; i++) {
      const a = ps[i];
      for (let j = i + 1; j < ps.length; j++) {
        const b = ps[j];
        if (a.pinned && b.pinned) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const min = a.r + b.r;
        const d2 = dx * dx + dy * dy;
        if (d2 >= min * min || d2 === 0) continue;
        const d = Math.sqrt(d2);
        const overlap = (min - d) / d;
        const w1 = a.invMass, w2 = b.invMass;
        const sum = w1 + w2;
        if (sum === 0) continue;
        const push = overlap * 0.5;
        a.x -= dx * push * (w1 / sum);
        a.y -= dy * push * (w1 / sum);
        b.x += dx * push * (w2 / sum);
        b.y += dy * push * (w2 / sum);
        // Friction: without it, a crate's corners slide frictionlessly
        // off the corners below and no stack can stand. Damp the pair's
        // relative velocity along the contact tangent (verlet friction:
        // it is the previous positions that carry the velocity).
        const nx = dx / d, ny = dy / d;
        const tx = -ny, ty = nx;
        const rvx = (b.x - b.px) - (a.x - a.px);
        const rvy = (b.y - b.py) - (a.y - a.py);
        const rt = rvx * tx + rvy * ty;
        const mu = 0.25;
        a.px -= tx * rt * mu * (w1 / sum);
        a.py -= ty * rt * mu * (w1 / sum);
        b.px += tx * rt * mu * (w2 / sum);
        b.py += ty * rt * mu * (w2 / sum);
      }
    }
  }

  solveSegments() {
    for (const p of this.particles) {
      if (p.pinned) continue;
      for (const s of this.segments) {
        const dx = s.x2 - s.x1;
        const dy = s.y2 - s.y1;
        const len2 = dx * dx + dy * dy;
        let t = len2 === 0 ? 0 : ((p.x - s.x1) * dx + (p.y - s.y1) * dy) / len2;
        t = Math.max(0, Math.min(1, t));
        const cx = s.x1 + dx * t;
        const cy = s.y1 + dy * t;
        let nx = p.x - cx;
        let ny = p.y - cy;
        const d = Math.hypot(nx, ny);
        if (d >= p.r || d === 0) continue;
        nx /= d; ny /= d;
        p.x = cx + nx * p.r;
        p.y = cy + ny * p.r;
        // slight friction along the segment
        const vx = p.x - p.px, vy = p.y - p.py;
        const along = vx * dx + vy * dy;
        const nrm = vx * nx + vy * ny;
        if (nrm < 0) {
          p.px = p.x - (vx - nx * nrm * 1.4) * 0.98;
          p.py = p.y - (vy - ny * nrm * 1.4) * 0.98;
        }
        void along;
      }
    }
  }

  solveBounds() {
    for (const p of this.particles) {
      if (p.pinned) continue;
      if (p.y + p.r > YARD.groundY) {
        p.y = YARD.groundY - p.r;
        // ground friction: damp horizontal velocity
        const vx = (p.x - p.px) * 0.92;
        p.px = p.x - vx;
      }
      if (p.x - p.r < 0) { p.x = p.r; }
      if (p.x + p.r > YARD.width) { p.x = YARD.width - p.r; }
      if (p.y - p.r < 0) { p.y = p.r; }
    }
  }

  /** Radial blast: push every particle away from (x, y). */
  explode(x, y, radius, power) {
    for (const p of this.particles) {
      if (p.pinned) continue;
      const dx = p.x - x, dy = p.y - y;
      const d = Math.hypot(dx, dy);
      if (d > radius || d === 0) continue;
      const f = (1 - d / radius) * power;
      p.px -= (dx / d) * f;
      p.py -= (dy / d) * f - f * 0.35;
    }
  }

  /** Nearest particle within `maxDist` of (x, y), or null. */
  nearest(x, y, maxDist) {
    let best = null, bestD = maxDist;
    for (const p of this.particles) {
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < bestD) { best = p; bestD = d; }
    }
    return best;
  }
}
