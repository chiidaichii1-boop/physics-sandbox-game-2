// game.js — Crash Yard's main loop and yard state.
// Builds the opening scene, runs the simulation, keeps score, and wires
// the toolbar, sliders and keyboard shortcuts to the world.

'use strict';

const CONFETTI_COLORS = ['#e74c3c', '#f1c40f', '#2ecc71', '#3498db', '#9b59b6', '#ff8c42'];

class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.world = new World();
    this.groups = [];
    this.tools = new Tools(this);
    this.effects = [];
    this.score = 0;
    this.starDown = false;
    this.paused = false;
    this.shake = 0;
    this.bannerTimer = 0;
    this.audio = null;
    this.thudAt = 0;
    this.world.onJointBreak = (x, y) => this.spawnDust(x, y, 5);
    this.buildScene();
    this.bindInput();
    this.buildToolbar();
  }

  // ------------------------------------------------------------ the scene

  buildScene() {
    const w = this.world;
    w.particles = [];
    w.constraints = [];
    w.segments = [];
    w.gravity = YARD.gravity;
    w.wind = 0;
    this.groups = [];
    this.effects = [];
    this.score = 0;
    this.starDown = false;

    // static furniture: a ramp on the left, two platforms on the right
    w.addSegment(makeSegment(60, 560, 260, 660));
    w.addSegment(makeSegment(880, 420, 1080, 420));
    w.addSegment(makeSegment(1120, 300, 1240, 300));

    // the tower to knock down
    this.tower = buildTower(w, 560, YARD.groundY, 4);
    for (const g of this.tower) this.groups.push(g);

    // the crane's wrecking ball, swinging over the yard
    this.wrecker = spawnWrecker(w, 1120, 120, 220);
    this.groups.push(this.wrecker);

    // the golden star on the high platform: knock it down for +100
    this.star = spawnStar(w, 1180, 268);
    this.groups.push(this.star);

    // a cart on the ramp, ready to roll
    this.cart = spawnCart(w, 150, 500);
    this.groups.push(this.cart);

    // loose balls waiting to be played with
    for (const [x, y] of [[820, 600], [860, 620], [900, 600], [700, 630], [760, 610]]) {
      this.groups.push(spawnBall(w, x, y, 16));
    }
    // a plank bridge starter across the gap
    this.groups.push(spawnPlank(w, 1080, 420, 1120, 300));
  }

  reset() {
    this.buildScene();
    this.updateHud();
  }

  clear() {
    const w = this.world;
    w.particles = [];
    w.constraints = [];
    w.segments = [];
    this.groups = [];
    this.effects = [];
    this.score = 0;
    this.starDown = false;
    w.addSegment(makeSegment(60, 560, 260, 660));
    w.addSegment(makeSegment(880, 420, 1080, 420));
    w.addSegment(makeSegment(1120, 300, 1240, 300));
    this.updateHud();
  }

  addGroup(g) {
    this.groups.push(g);
    return g;
  }

  eraseParticle(p) {
    const group = this.groups.find((g) => g.parts.includes(p));
    const parts = group ? group.parts : [p];
    for (const q of parts) {
      this.world.removeParticle(q);
      this.spawnDust(q.x, q.y, 4);
    }
    if (group) this.groups = this.groups.filter((g) => g !== group);
    this.blip(300);
  }

  bomb(x, y) {
    this.world.explode(x, y, 170, 26);
    this.effects.push({ type: 'ring', x, y, age: 0, life: 22 });
    for (let i = 0; i < 26; i++) {
      const a = Math.random() * Math.PI * 2;
      const d = Math.random() * 60;
      this.effects.push({
        type: 'dust', x: x + Math.cos(a) * d, y: y + Math.sin(a) * d,
        age: 0, life: 30 + Math.random() * 20, size: 4 + Math.random() * 7,
      });
    }
    this.shake = 10;
    this.boom();
  }

  // ------------------------------------------------------------ scoring

  checkStar() {
    if (this.starDown || !this.star) return;
    const cx = this.star.parts.reduce((s, p) => s + p.x, 0) / this.star.parts.length;
    const cy = this.star.parts.reduce((s, p) => s + p.y, 0) / this.star.parts.length;
    const moved = Math.hypot(cx - this.star.homeX, cy - this.star.homeY);
    if (moved > 90 || cy > 420) {
      this.starDown = true;
      this.star.down = true;
      this.score += 100;
      this.showBanner('STAR DOWN! +100');
      for (let i = 0; i < 80; i++) {
        this.effects.push({
          type: 'confetti', x: cx, y: cy,
          vx: (Math.random() - 0.5) * 9, vy: -Math.random() * 8 - 2,
          rot: Math.random() * Math.PI, age: 0, life: 70 + Math.random() * 40,
          color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
        });
      }
      this.blip(880);
      this.updateHud();
    }
  }

  towerHeight() {
    let top = YARD.groundY;
    for (const p of this.world.particles) {
      // the star's perch, the ropes and the hanging wrecker are not
      // part of anything the player built, so they don't count
      if (p.shape === 'rope' || p.shape === 'star' || p.shape === 'wrecker') continue;
      if (p.y < top) top = p.y;
    }
    return Math.max(0, Math.round((YARD.groundY - top) / 40));
  }

  ballsInBucket() {
    let n = 0;
    for (const p of this.world.particles) {
      if (p.shape === 'ball' && p.x > 880 && p.x < 1080 && p.y > 380 && p.y < YARD.groundY - p.r - 2) n++;
    }
    return n;
  }

  showBanner(text) {
    const el = document.getElementById('banner');
    if (!el) return;
    el.textContent = text;
    el.classList.add('show');
    this.bannerTimer = 90;
  }

  updateHud() {
    const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
    set('score', this.score);
    set('tower-height', this.towerHeight() + ' m');
    set('part-count', this.world.particles.length);
    set('bucket-count', this.ballsInBucket());
    set('star-status', this.starDown ? 'Down! +100' : 'Up');
  }

  // ------------------------------------------------------------ audio

  ensureAudio() {
    if (!this.audio) {
      try { this.audio = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { this.audio = null; }
    }
    if (this.audio && this.audio.state === 'suspended') this.audio.resume();
  }

  blip(freq) {
    if (!this.audio) return;
    const t = this.audio.currentTime;
    const o = this.audio.createOscillator();
    const g = this.audio.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(freq, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(60, freq * 0.6), t + 0.12);
    g.gain.setValueAtTime(0.08, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    o.connect(g).connect(this.audio.destination);
    o.start(t);
    o.stop(t + 0.15);
  }

  boom() {
    if (!this.audio) return;
    const t = this.audio.currentTime;
    const o = this.audio.createOscillator();
    const g = this.audio.createGain();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(120, t);
    o.frequency.exponentialRampToValueAtTime(30, t + 0.35);
    g.gain.setValueAtTime(0.16, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.4);
    o.connect(g).connect(this.audio.destination);
    o.start(t);
    o.stop(t + 0.42);
  }

  thud(strength) {
    if (!this.audio) return;
    const now = performance.now();
    if (now - this.thudAt < 90) return;
    this.thudAt = now;
    const t = this.audio.currentTime;
    const o = this.audio.createOscillator();
    const g = this.audio.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(90 + strength * 20, t);
    g.gain.setValueAtTime(Math.min(0.12, 0.03 + strength * 0.02), t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
    o.connect(g).connect(this.audio.destination);
    o.start(t);
    o.stop(t + 0.11);
  }

  // ------------------------------------------------------------ input

  toGameCoords(e) {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) * (YARD.width / rect.width),
      y: (e.clientY - rect.top) * (YARD.height / rect.height),
    };
  }

  bindInput() {
    const c = this.canvas;
    c.addEventListener('mousedown', (e) => {
      this.ensureAudio();
      const p = this.toGameCoords(e);
      this.tools.onDown(p.x, p.y);
    });
    c.addEventListener('mousemove', (e) => {
      const p = this.toGameCoords(e);
      this.tools.onMove(p.x, p.y);
    });
    window.addEventListener('mouseup', (e) => {
      const p = this.toGameCoords(e);
      this.tools.onUp(p.x, p.y);
    });
    c.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('keydown', (e) => {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT')) return;
      const tool = TOOLS.find((t) => t.key === e.key);
      if (tool) this.tools.setTool(tool.id);
      if (e.key === ' ') { e.preventDefault(); this.togglePause(); }
      if (e.key === 'r' || e.key === 'R') this.reset();
    });
  }

  buildToolbar() {
    const bar = document.getElementById('toolbar');
    if (!bar) return;
    for (const t of TOOLS) {
      const b = document.createElement('button');
      b.className = 'tool-btn' + (t.id === 'grab' ? ' active' : '');
      b.dataset.tool = t.id;
      b.textContent = `${t.label} [${t.key}]`;
      b.addEventListener('click', () => { this.ensureAudio(); this.tools.setTool(t.id); });
      bar.appendChild(b);
    }
    const bind = (id, fn) => { const el = document.getElementById(id); if (el) el.addEventListener('click', fn); };
    bind('btn-pause', () => this.togglePause());
    bind('btn-clear', () => this.clear());
    bind('btn-reset', () => this.reset());
    bind('btn-rain', () => this.rainBalls());
    const grav = document.getElementById('gravity');
    if (grav) grav.addEventListener('input', () => {
      this.world.gravity = parseFloat(grav.value);
      const label = document.getElementById('gravity-label');
      if (label) label.textContent = this.world.gravity.toFixed(2);
    });
    const wind = document.getElementById('wind');
    if (wind) wind.addEventListener('input', () => {
      this.world.wind = parseFloat(wind.value);
      const label = document.getElementById('wind-label');
      if (label) label.textContent = this.world.wind.toFixed(2);
    });
  }

  togglePause() {
    this.paused = !this.paused;
    const el = document.getElementById('btn-pause');
    if (el) el.textContent = this.paused ? '▶ Play' : '⏸ Pause';
  }

  rainBalls() {
    for (let i = 0; i < 12; i++) {
      this.addGroup(spawnBall(this.world, 120 + Math.random() * 1040, 40 + Math.random() * 60, 13 + Math.random() * 8));
    }
    this.blip(740);
  }

  spawnDust(x, y, n) {
    for (let i = 0; i < n; i++) {
      this.effects.push({
        type: 'dust', x: x + (Math.random() - 0.5) * 20, y: y + (Math.random() - 0.5) * 20,
        age: 0, life: 24, size: 3 + Math.random() * 5,
      });
    }
  }

  // ------------------------------------------------------------ loop

  step() {
    if (!this.paused) {
      this.world.step();
      this.world.step();
    }
    // confetti physics + effect ageing
    for (const e of this.effects) {
      e.age++;
      if (e.type === 'confetti') {
        e.vy += 0.25;
        e.x += e.vx; e.y += e.vy; e.rot += 0.1;
      }
    }
    this.effects = this.effects.filter((e) => e.age < e.life);
    if (this.bannerTimer > 0) {
      this.bannerTimer--;
      if (this.bannerTimer === 0) {
        const el = document.getElementById('banner');
        if (el) el.classList.remove('show');
      }
    }
    if (this.shake > 0) this.shake *= 0.86;
    this.checkStar();
  }

  draw() {
    const ctx = this.ctx;
    ctx.save();
    if (this.shake > 0.5) {
      ctx.translate((Math.random() - 0.5) * this.shake, (Math.random() - 0.5) * this.shake);
    }
    drawBackground(ctx, this.world.time);
    drawGround(ctx);
    drawSegments(ctx, this.world);
    drawCrates(ctx, this.groups);
    drawPlanks(ctx, this.groups);
    drawWheels(ctx, this.groups);
    drawRopes(ctx, this.groups);
    drawParts(ctx, this.world);
    drawEffects(ctx, this.effects);
    drawGhost(ctx, this.tools.ghost());
    ctx.restore();
  }

  frame() {
    this.step();
    this.draw();
    if (this.world.time % 20 === 0) this.updateHud();
    requestAnimationFrame(() => this.frame());
  }

  start() {
    this.updateHud();
    this.frame();
  }
}

window.addEventListener('DOMContentLoaded', () => {
  const canvas = document.getElementById('yard');
  const game = new Game(canvas);
  game.start();
  // test hook for scripted play-tests and screenshots
  window.__yard = {
    game,
    world: game.world,
    bomb: (x, y) => game.bomb(x, y),
    reset: () => game.reset(),
    clear: () => game.clear(),
    spawnBall: (x, y, r) => game.addGroup(spawnBall(game.world, x, y, r)),
    spawnCrate: (x, y, s) => game.addGroup(spawnCrate(game.world, x, y, s)),
    spawnPlank: (x1, y1, x2, y2) => game.addGroup(spawnPlank(game.world, x1, y1, x2, y2)),
    spawnWheel: (x, y, r) => game.addGroup(spawnWheel(game.world, x, y, r)),
    spawnCart: (x, y) => game.addGroup(spawnCart(game.world, x, y)),
    pause: (v) => { game.paused = !!v; },
    state: () => ({
      score: game.score, starDown: game.starDown,
      particles: game.world.particles.length,
      towerHeight: game.towerHeight(),
    }),
  };
});
