// render.js — Crash Yard's canvas painter.
// Everything is drawn with plain canvas calls: gradients for the dusk sky,
// wood grain on crates, spokes on wheels, and dust when things break.

'use strict';

function drawBackground(ctx, time) {
  const sky = ctx.createLinearGradient(0, 0, 0, YARD.height);
  sky.addColorStop(0, '#1d2b53');
  sky.addColorStop(0.55, '#7e57c2');
  sky.addColorStop(0.8, '#ff8c42');
  sky.addColorStop(1, '#ffb347');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, YARD.width, YARD.height);

  // low sun
  ctx.fillStyle = '#ffd166';
  ctx.beginPath();
  ctx.arc(1050, 470, 54, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 209, 102, 0.25)';
  ctx.beginPath();
  ctx.arc(1050, 470, 90, 0, Math.PI * 2);
  ctx.fill();

  // drifting clouds
  ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
  for (let i = 0; i < 4; i++) {
    const cx = ((time * 0.12 + i * 340) % 1500) - 120;
    const cy = 70 + i * 46;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 70, 18, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 44, cy + 6, 52, 14, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // distant skyline
  ctx.fillStyle = 'rgba(20, 20, 45, 0.55)';
  const towers = [[40, 180, 60], [150, 240, 90], [300, 200, 70], [700, 260, 110], [900, 210, 80], [1180, 230, 90]];
  for (const [x, w, h] of towers) {
    ctx.fillRect(x, YARD.groundY - h, w, h);
  }
  // crane silhouette on the right
  ctx.strokeStyle = 'rgba(20, 20, 45, 0.65)';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(1120, YARD.groundY);
  ctx.lineTo(1120, 120);
  ctx.lineTo(1260, 150);
  ctx.moveTo(1120, 120);
  ctx.lineTo(1000, 150);
  ctx.stroke();
}

function drawGround(ctx) {
  ctx.fillStyle = '#2b2d42';
  ctx.fillRect(0, YARD.groundY, YARD.width, YARD.height - YARD.groundY);
  ctx.fillStyle = '#3a3d5c';
  ctx.fillRect(0, YARD.groundY, YARD.width, 6);
  // hazard stripes along the edge
  for (let x = 0; x < YARD.width; x += 48) {
    ctx.fillStyle = (x / 48) % 2 === 0 ? '#f2c14e' : '#22223b';
    ctx.beginPath();
    ctx.moveTo(x, YARD.groundY + 6);
    ctx.lineTo(x + 24, YARD.groundY + 6);
    ctx.lineTo(x + 12, YARD.groundY + 22);
    ctx.lineTo(x - 12, YARD.groundY + 22);
    ctx.closePath();
    ctx.fill();
  }
  // yard markings
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.lineWidth = 2;
  ctx.setLineDash([14, 12]);
  ctx.beginPath();
  ctx.moveTo(60, YARD.groundY + 40);
  ctx.lineTo(1220, YARD.groundY + 40);
  ctx.stroke();
  ctx.setLineDash([]);
}

function drawSegments(ctx, world) {
  for (const s of world.segments) {
    const dx = s.x2 - s.x1;
    const dy = s.y2 - s.y1;
    const len = Math.hypot(dx, dy);
    const ang = Math.atan2(dy, dx);
    ctx.save();
    ctx.translate(s.x1, s.y1);
    ctx.rotate(ang);
    ctx.fillStyle = '#4a4e69';
    ctx.fillRect(-4, -8, len + 8, 16);
    ctx.fillStyle = '#f2c14e';
    for (let x = 6; x < len; x += 28) {
      ctx.fillRect(x, -8, 12, 16);
    }
    ctx.restore();
  }
}

function shade(ctx, x, y, r, base) {
  const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
  g.addColorStop(0, 'rgba(255,255,255,0.55)');
  g.addColorStop(0.45, base);
  g.addColorStop(1, 'rgba(0,0,0,0.45)');
  return g;
}

function drawParts(ctx, world) {
  for (const p of world.particles) {
    if (p.shape === 'crate' || p.shape === 'plank' || p.shape === 'rope' || p.shape === 'wheel') continue;
    ctx.fillStyle = shade(ctx, p.x, p.y, p.r, p.color);
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.lineWidth = 2;
    ctx.stroke();
    if (p.shape === 'star') {
      ctx.fillStyle = '#fff3b0';
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r * 0.45, 0, Math.PI * 2);
      ctx.fill();
    }
    if (p.shape === 'wrecker') {
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r * 0.6, 0.6, 2.4);
      ctx.stroke();
    }
  }
}

function drawCrates(ctx, groups) {
  for (const g of groups) {
    if (g.kind !== 'crate') continue;
    const [tl, tr, br, bl] = g.parts;
    ctx.beginPath();
    ctx.moveTo(tl.x, tl.y);
    ctx.lineTo(tr.x, tr.y);
    ctx.lineTo(br.x, br.y);
    ctx.lineTo(bl.x, bl.y);
    ctx.closePath();
    // The corner particles are circles of radius 7, so the crate's true
    // outline is 7 px outside its corner points: a thick stroke in the
    // crate's own colour makes the drawn box match the collision box,
    // so stacked crates look like they touch instead of floating.
    ctx.strokeStyle = g.color;
    ctx.lineWidth = 14;
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.fillStyle = g.color;
    ctx.fill();
    // wood grain: two diagonal lines + a knot
    ctx.strokeStyle = 'rgba(0,0,0,0.22)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo((tl.x + bl.x) / 2, (tl.y + bl.y) / 2);
    ctx.lineTo((tr.x + br.x) / 2, (tr.y + br.y) / 2);
    ctx.moveTo((tl.x + tr.x) / 2, (tl.y + tr.y) / 2);
    ctx.lineTo((bl.x + br.x) / 2, (bl.y + br.y) / 2);
    ctx.stroke();
    const cx = (tl.x + tr.x + br.x + bl.x) / 4;
    const cy = (tl.y + tr.y + br.y + bl.y) / 4;
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.arc(cx, cy, 4, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawOnePlank(ctx, g) {
  const [a, b] = g.parts;
  ctx.strokeStyle = g.color;
  ctx.lineWidth = 12;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.stroke();
}

function drawPlanks(ctx, groups) {
  for (const g of groups) {
    if (g.kind === 'plank') drawOnePlank(ctx, g);
    else if (g.kind === 'cart') drawOnePlank(ctx, g.chassis);
  }
}

function drawOneWheel(ctx, g) {
  const hub = g.hub;
  ctx.fillStyle = shade(ctx, hub.x, hub.y, g.radius + 4, g.color);
  ctx.beginPath();
  ctx.arc(hub.x, hub.y, g.radius + 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.4)';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 3;
  for (const p of g.rim) {
    ctx.beginPath();
    ctx.moveTo(hub.x, hub.y);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
  }
  ctx.fillStyle = '#22223b';
  ctx.beginPath();
  ctx.arc(hub.x, hub.y, 6, 0, Math.PI * 2);
  ctx.fill();
}

function drawWheels(ctx, groups) {
  for (const g of groups) {
    if (g.kind === 'wheel') drawOneWheel(ctx, g);
    else if (g.kind === 'cart') for (const w of g.wheels) drawOneWheel(ctx, w);
  }
}

function drawRopes(ctx, groups) {
  for (const g of groups) {
    if (g.kind !== 'rope' && g.kind !== 'wrecker') continue;
    ctx.strokeStyle = '#8a6d3b';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(g.parts[0].x, g.parts[0].y);
    for (let i = 1; i < g.parts.length; i++) ctx.lineTo(g.parts[i].x, g.parts[i].y);
    ctx.stroke();
  }
}

function drawEffects(ctx, effects) {
  for (const e of effects) {
    if (e.type === 'ring') {
      ctx.strokeStyle = `rgba(255, 180, 60, ${1 - e.age / e.life})`;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.age * 6, 0, Math.PI * 2);
      ctx.stroke();
    } else if (e.type === 'dust') {
      ctx.fillStyle = `rgba(210, 190, 160, ${0.7 * (1 - e.age / e.life)})`;
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.size * (1 + e.age * 0.08), 0, Math.PI * 2);
      ctx.fill();
    } else if (e.type === 'confetti') {
      ctx.fillStyle = e.color;
      ctx.save();
      ctx.translate(e.x, e.y);
      ctx.rotate(e.rot);
      ctx.fillRect(-4, -2, 8, 4);
      ctx.restore();
    } else if (e.type === 'spark') {
      ctx.fillStyle = `rgba(255, 220, 120, ${1 - e.age / e.life})`;
      ctx.beginPath();
      ctx.arc(e.x, e.y, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

/** Ghost preview while the player aims a plank or a spawn. */
function drawGhost(ctx, ghost) {
  if (!ghost) return;
  ctx.save();
  ctx.globalAlpha = 0.55;
  ctx.setLineDash([8, 6]);
  if (ghost.kind === 'plank') {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 12;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(ghost.x1, ghost.y1);
    ctx.lineTo(ghost.x2, ghost.y2);
    ctx.stroke();
  } else {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(ghost.x, ghost.y, ghost.r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.fill();
  }
  ctx.restore();
}
