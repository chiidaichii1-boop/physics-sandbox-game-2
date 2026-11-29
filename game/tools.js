// tools.js — Crash Yard's toolbar and mouse play.
// One tool at a time: spawn balls, crates, planks and wheels, grab and
// throw anything, drop a bomb, or erase. Planks are aimed by dragging.

'use strict';

const TOOLS = [
  { id: 'grab', label: 'Grab', key: '1', hint: 'Drag parts around, fling them' },
  { id: 'ball', label: 'Ball', key: '2', hint: 'Click to drop a bouncy ball' },
  { id: 'crate', label: 'Crate', key: '3', hint: 'Click to drop a wooden crate' },
  { id: 'plank', label: 'Plank', key: '4', hint: 'Drag to lay a beam' },
  { id: 'wheel', label: 'Wheel', key: '5', hint: 'Click to drop a rolling wheel' },
  { id: 'rope', label: 'Rope', key: '6', hint: 'Drag down to hang a rope' },
  { id: 'bomb', label: 'Bomb', key: '7', hint: 'Click to blast everything nearby' },
  { id: 'erase', label: 'Erase', key: '8', hint: 'Click a part to remove it' },
];

class Tools {
  constructor(game) {
    this.game = game;
    this.current = 'grab';
    this.dragging = null; // { kind, x1, y1 }
    this.grabbed = null; // particle held by the mouse spring
    this.mouse = { x: 0, y: 0, down: false };
  }

  setTool(id) {
    this.current = id;
    this.grabbed = null;
    this.dragging = null;
    const el = document.getElementById('tool-hint');
    const tool = TOOLS.find((t) => t.id === id);
    if (el && tool) el.textContent = tool.hint;
    for (const btn of document.querySelectorAll('.tool-btn')) {
      btn.classList.toggle('active', btn.dataset.tool === id);
    }
  }

  onDown(x, y) {
    this.mouse.down = true;
    this.mouse.x = x; this.mouse.y = y;
    const g = this.game;
    if (this.current === 'grab') {
      const p = g.world.nearest(x, y, 46);
      if (p) this.grabbed = p;
      return;
    }
    if (this.current === 'bomb') {
      g.bomb(x, y);
      return;
    }
    if (this.current === 'erase') {
      const p = g.world.nearest(x, y, 40);
      if (p) g.eraseParticle(p);
      return;
    }
    if (this.current === 'plank' || this.current === 'rope') {
      this.dragging = { kind: this.current, x1: x, y1: y };
      return;
    }
    // click-to-spawn tools
    if (this.current === 'ball') g.addGroup(spawnBall(g.world, x, y, 16));
    if (this.current === 'crate') g.addGroup(spawnCrate(g.world, x, y, 46));
    if (this.current === 'wheel') g.addGroup(spawnWheel(g.world, x, y, 26));
    g.blip(660);
  }

  onMove(x, y) {
    this.mouse.x = x; this.mouse.y = y;
    if (this.grabbed) {
      // spring the held particle toward the cursor
      const p = this.grabbed;
      if (!p.pinned) {
        p.x += (x - p.x) * 0.45;
        p.y += (y - p.y) * 0.45;
      }
    }
  }

  onUp(x, y) {
    this.mouse.down = false;
    if (this.dragging) {
      const d = this.dragging;
      const g = this.game;
      const dist = Math.hypot(x - d.x1, y - d.y1);
      if (dist > 24) {
        if (d.kind === 'plank') {
          g.addGroup(spawnPlank(g.world, d.x1, d.y1, x, y));
        } else {
          g.addGroup(spawnRope(g.world, d.x1, d.y1, x, y, Math.max(4, Math.round(dist / 18))));
        }
        g.blip(520);
      }
      this.dragging = null;
    }
    this.grabbed = null;
  }

  /** Ghost preview for the current drag. */
  ghost() {
    if (this.dragging) {
      const d = this.dragging;
      if (d.kind === 'plank') {
        return { kind: 'plank', x1: d.x1, y1: d.y1, x2: this.mouse.x, y2: this.mouse.y };
      }
      return { kind: 'ball', x: this.mouse.x, y: this.mouse.y, r: 12 };
    }
    if (this.mouse.down) return null;
    if (this.current === 'ball') return { kind: 'ball', x: this.mouse.x, y: this.mouse.y, r: 16 };
    if (this.current === 'crate') return { kind: 'ball', x: this.mouse.x, y: this.mouse.y, r: 26 };
    if (this.current === 'wheel') return { kind: 'ball', x: this.mouse.x, y: this.mouse.y, r: 26 };
    return null;
  }
}
