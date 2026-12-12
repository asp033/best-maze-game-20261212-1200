// All drawing for The Cartographer's Vault. The board is drawn as an
// ink-and-brass chart: stone walls with lit top edges, parchment floors
// that darken away from the player's lamp, and a right-hand desk rail
// whose minimap fills in cell by cell as the maze is explored.

import { VIEW_W, VIEW_H, BOARD, RAIL, PALETTE } from './config.js';
import { cellHash } from './random.js';

export function cellSize(maze) {
  return Math.min(BOARD.w / maze.cols, BOARD.h / maze.rows);
}

export function boardOrigin(maze) {
  const size = cellSize(maze);
  return {
    size,
    x: BOARD.x + (BOARD.w - size * maze.cols) / 2,
    y: BOARD.y + (BOARD.h - size * maze.rows) / 2,
  };
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function drawBackdrop(ctx, time) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  grad.addColorStop(0, '#111735');
  grad.addColorStop(0.55, '#0b0e1a');
  grad.addColorStop(1, '#070912');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Faint chart grid and drifting dust motes.
  ctx.strokeStyle = 'rgba(120,140,220,0.07)';
  ctx.lineWidth = 1;
  for (let x = 0; x <= VIEW_W; x += 64) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, VIEW_H); ctx.stroke();
  }
  for (let y = 0; y <= VIEW_H; y += 64) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(VIEW_W, y); ctx.stroke();
  }
  for (let i = 0; i < 46; i++) {
    const hx = cellHash(i, 7, 3);
    const hy = cellHash(i, 13, 5);
    const px = (hx * VIEW_W + Math.sin(time * 0.00022 + i) * 14) % VIEW_W;
    const py = (hy * VIEW_H + Math.cos(time * 0.00018 + i * 1.7) * 10) % VIEW_H;
    ctx.fillStyle = 'rgba(255,217,122,' + (0.05 + hx * 0.1).toFixed(3) + ')';
    ctx.beginPath(); ctx.arc(px, py, 1.4, 0, Math.PI * 2); ctx.fill();
  }
}

export function drawHeader(ctx, state) {
  ctx.textBaseline = 'middle';
  ctx.fillStyle = PALETTE.brassBright;
  ctx.font = '700 34px Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillText("THE CARTOGRAPHER'S VAULT", 36, 38);
  ctx.fillStyle = PALETTE.parchmentDim;
  ctx.font = 'italic 16px Georgia, serif';
  ctx.fillText(state.level.name + '  —  ' + state.level.blurb, 38, 68);

  // Run counters, top right: time, steps and score are always counted.
  const stats = [
    ['TIME', formatTime(state.elapsed)],
    ['LEFT', formatTime(Math.max(0, state.level.timeLimit - state.elapsed))],
    ['STEPS', String(state.steps)],
    ['SCORE', String(state.score)],
  ];
  let x = VIEW_W - 36;
  ctx.textAlign = 'right';
  for (let i = stats.length - 1; i >= 0; i--) {
    ctx.fillStyle = PALETTE.parchmentDim;
    ctx.font = '700 11px Georgia, serif';
    ctx.fillText(stats[i][0], x, 24);
    ctx.fillStyle = stats[i][0] === 'LEFT' && state.level.timeLimit - state.elapsed < 30
      ? PALETTE.danger : PALETTE.cream;
    ctx.font = '700 24px Georgia, serif';
    ctx.fillText(stats[i][1], x, 48);
    x -= 118;
  }
}

export function formatTime(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
}

function drawFloorCell(ctx, maze, cell, origin, state) {
  const { size } = origin;
  const px = origin.x + cell.x * size;
  const py = origin.y + cell.y * size;
  const explored = state.explored.has(cell.x + ',' + cell.y);
  const dx = cell.x + 0.5 - state.player.px;
  const dy = cell.y + 0.5 - state.player.py;
  const dist = Math.hypot(dx, dy);
  const lit = Math.max(0, 1 - dist / state.lampRadius);
  if (!explored && lit <= 0.02) {
    ctx.fillStyle = '#0a0d1c';
    ctx.fillRect(px, py, size + 1, size + 1);
    return;
  }
  const base = (cell.x + cell.y) % 2 === 0 ? PALETTE.floorA : PALETTE.floorB;
  ctx.fillStyle = base;
  ctx.fillRect(px, py, size + 1, size + 1);
  // Parchment speckle, stable per cell.
  ctx.fillStyle = 'rgba(232,217,176,0.10)';
  for (let i = 0; i < 3; i++) {
    const sx = px + cellHash(cell.x, cell.y, i) * size;
    const sy = py + cellHash(cell.y, cell.x, i + 9) * size;
    ctx.fillRect(sx, sy, 2, 2);
  }
  if (lit > 0) {
    const glow = ctx.createRadialGradient(
      px + size / 2, py + size / 2, 2, px + size / 2, py + size / 2, size);
    glow.addColorStop(0, 'rgba(255,205,110,' + (0.20 * lit).toFixed(3) + ')');
    glow.addColorStop(1, 'rgba(255,205,110,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(px, py, size + 1, size + 1);
  } else if (explored) {
    ctx.fillStyle = 'rgba(4,6,16,0.18)';
    ctx.fillRect(px, py, size + 1, size + 1);
  }
}

function drawWalls(ctx, maze, origin, state) {
  const { size } = origin;
  const thick = Math.max(4, size * 0.16);
  for (const cell of maze.cells) {
    const explored = state.explored.has(cell.x + ',' + cell.y);
    const dx = cell.x + 0.5 - state.player.px;
    const dy = cell.y + 0.5 - state.player.py;
    const lit = Math.max(0, 1 - Math.hypot(dx, dy) / state.lampRadius);
    if (!explored && lit <= 0.02) continue;
    const px = origin.x + cell.x * size;
    const py = origin.y + cell.y * size;
    const alpha = explored ? 0.85 + 0.15 * lit : Math.max(0.35, lit);
    const segs = [];
    if (cell.walls.n) segs.push([px, py, px + size, py]);
    if (cell.walls.s) segs.push([px, py + size, px + size, py + size]);
    if (cell.walls.w) segs.push([px, py, px, py + size]);
    if (cell.walls.e) segs.push([px + size, py, px + size, py + size]);
    for (const [x1, y1, x2, y2] of segs) {
      ctx.strokeStyle = 'rgba(10,14,32,' + alpha.toFixed(3) + ')';
      ctx.lineWidth = thick + 3;
      ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      ctx.strokeStyle = hexWithAlpha(PALETTE.wallFace, alpha);
      ctx.lineWidth = thick;
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      ctx.strokeStyle = hexWithAlpha(PALETTE.wallTop, alpha * (0.45 + 0.55 * lit));
      ctx.lineWidth = Math.max(1.5, thick * 0.34);
      ctx.beginPath(); ctx.moveTo(x1, y1 - thick * 0.22); ctx.lineTo(x2, y2 - thick * 0.22); ctx.stroke();
    }
  }
}

function hexWithAlpha(hex, alpha) {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return 'rgba(' + r + ',' + g + ',' + b + ',' + Math.max(0, Math.min(1, alpha)).toFixed(3) + ')';
}

function drawDoor(ctx, maze, origin, state, time) {
  const { size } = origin;
  const px = origin.x + maze.door.x * size;
  const py = origin.y + maze.door.y * size;
  const pulse = 0.6 + 0.4 * Math.sin(time * 0.004);
  ctx.save();
  ctx.shadowColor = state.hasKey ? PALETTE.brassBright : PALETTE.teal;
  ctx.shadowBlur = 18 * pulse;
  ctx.fillStyle = state.hasKey ? '#6b4d14' : '#123b38';
  roundRect(ctx, px + size * 0.14, py + size * 0.06, size * 0.72, size * 0.88, size * 0.3);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = state.hasKey ? PALETTE.brassBright : PALETTE.teal;
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(246,236,210,0.5)';
  ctx.lineWidth = 1.4;
  for (let i = 1; i <= 3; i++) {
    const lx = px + size * (0.14 + i * 0.18);
    ctx.beginPath(); ctx.moveTo(lx, py + size * 0.12); ctx.lineTo(lx, py + size * 0.88); ctx.stroke();
  }
  // Keyhole.
  ctx.fillStyle = PALETTE.cream;
  ctx.beginPath(); ctx.arc(px + size / 2, py + size * 0.46, size * 0.09, 0, Math.PI * 2); ctx.fill();
  ctx.fillRect(px + size / 2 - size * 0.035, py + size * 0.46, size * 0.07, size * 0.16);
  ctx.restore();
}

function drawKey(ctx, x, y, size, time) {
  const bob = Math.sin(time * 0.005) * size * 0.05;
  ctx.save();
  ctx.translate(x, y + bob);
  ctx.rotate(-0.6);
  ctx.shadowColor = PALETTE.brassBright;
  ctx.shadowBlur = 14;
  ctx.strokeStyle = PALETTE.brassBright;
  ctx.lineWidth = size * 0.11;
  ctx.beginPath(); ctx.arc(-size * 0.22, 0, size * 0.2, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-size * 0.05, 0); ctx.lineTo(size * 0.42, 0); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(size * 0.3, 0); ctx.lineTo(size * 0.3, size * 0.18); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(size * 0.42, 0); ctx.lineTo(size * 0.42, size * 0.24); ctx.stroke();
  ctx.restore();
}

function drawGem(ctx, x, y, size, time, phase) {
  const bob = Math.sin(time * 0.004 + phase) * size * 0.06;
  ctx.save();
  ctx.translate(x, y + bob);
  ctx.shadowColor = PALETTE.gem;
  ctx.shadowBlur = 12;
  ctx.fillStyle = PALETTE.gem;
  ctx.beginPath();
  ctx.moveTo(0, -size * 0.3);
  ctx.lineTo(size * 0.2, 0);
  ctx.lineTo(0, size * 0.34);
  ctx.lineTo(-size * 0.2, 0);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath();
  ctx.moveTo(0, -size * 0.3);
  ctx.lineTo(size * 0.2, 0);
  ctx.lineTo(0, 0);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawTorch(ctx, x, y, size, time) {
  const flicker = 0.85 + 0.15 * Math.sin(time * 0.02 + x);
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = '#8a5a2b';
  ctx.lineWidth = size * 0.1;
  ctx.beginPath(); ctx.moveTo(0, size * 0.32); ctx.lineTo(0, -size * 0.05); ctx.stroke();
  const flame = ctx.createRadialGradient(0, -size * 0.18, 1, 0, -size * 0.18, size * 0.34 * flicker);
  flame.addColorStop(0, 'rgba(255,240,190,0.95)');
  flame.addColorStop(0.45, 'rgba(255,160,60,0.8)');
  flame.addColorStop(1, 'rgba(255,90,30,0)');
  ctx.fillStyle = flame;
  ctx.beginPath(); ctx.arc(0, -size * 0.18, size * 0.34 * flicker, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

export function drawPlayer(ctx, x, y, size, state, time) {
  const bob = state.player.moving ? Math.sin(time * 0.02) * size * 0.04 : 0;
  ctx.save();
  ctx.translate(x, y + bob);
  // Lamp halo.
  const halo = ctx.createRadialGradient(0, 0, 2, 0, 0, size * 1.5);
  halo.addColorStop(0, 'rgba(255,214,130,0.35)');
  halo.addColorStop(1, 'rgba(255,214,130,0)');
  ctx.fillStyle = halo;
  ctx.beginPath(); ctx.arc(0, 0, size * 1.5, 0, Math.PI * 2); ctx.fill();
  // Cloak.
  ctx.fillStyle = PALETTE.tealDark;
  ctx.beginPath();
  ctx.moveTo(0, -size * 0.42);
  ctx.quadraticCurveTo(size * 0.34, -size * 0.1, size * 0.3, size * 0.36);
  ctx.quadraticCurveTo(0, size * 0.48, -size * 0.3, size * 0.36);
  ctx.quadraticCurveTo(-size * 0.34, -size * 0.1, 0, -size * 0.42);
  ctx.fill();
  ctx.strokeStyle = PALETTE.teal;
  ctx.lineWidth = 2;
  ctx.stroke();
  // Hood and face.
  ctx.fillStyle = '#f0c8a0';
  ctx.beginPath(); ctx.arc(0, -size * 0.22, size * 0.17, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = PALETTE.brass;
  ctx.lineWidth = size * 0.07;
  ctx.beginPath(); ctx.arc(0, -size * 0.24, size * 0.21, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke();
  // Satchel with the chart.
  ctx.fillStyle = '#8a5a2b';
  roundRect(ctx, size * 0.12, size * 0.08, size * 0.24, size * 0.2, 3);
  ctx.fill();
  ctx.fillStyle = PALETTE.parchment;
  ctx.fillRect(size * 0.16, size * 0.02, size * 0.16, size * 0.1);
  // Held lamp, swinging with the walk.
  const swing = state.player.moving ? Math.sin(time * 0.02) * size * 0.06 : 0;
  ctx.strokeStyle = PALETTE.brass;
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-size * 0.24, size * 0.05); ctx.lineTo(-size * 0.36 + swing, size * 0.2); ctx.stroke();
  ctx.fillStyle = PALETTE.brassBright;
  ctx.shadowColor = PALETTE.brassBright;
  ctx.shadowBlur = 16;
  roundRect(ctx, -size * 0.44 + swing, size * 0.18, size * 0.16, size * 0.2, 3);
  ctx.fill();
  ctx.restore();
}

export function drawSentry(ctx, x, y, size, sentry, time) {
  const hover = Math.sin(time * 0.006 + sentry.phase) * size * 0.05;
  ctx.save();
  ctx.translate(x, y + hover);
  // Vision cone toward its heading.
  if (sentry.alert > 0.05) {
    ctx.fillStyle = 'rgba(255,107,87,' + (0.10 + sentry.alert * 0.16).toFixed(3) + ')';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, size * 2.6, sentry.heading - 0.55, sentry.heading + 0.55);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath(); ctx.ellipse(0, size * 0.42, size * 0.3, size * 0.1, 0, 0, Math.PI * 2); ctx.fill();
  // Brass warden body: a floating helm with a single eye.
  const body = ctx.createLinearGradient(0, -size * 0.45, 0, size * 0.4);
  body.addColorStop(0, '#e8b45a');
  body.addColorStop(0.6, '#a8742a');
  body.addColorStop(1, '#6e4a16');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(-size * 0.3, size * 0.34);
  ctx.quadraticCurveTo(-size * 0.36, -size * 0.3, 0, -size * 0.46);
  ctx.quadraticCurveTo(size * 0.36, -size * 0.3, size * 0.3, size * 0.34);
  ctx.quadraticCurveTo(0, size * 0.46, -size * 0.3, size * 0.34);
  ctx.fill();
  ctx.strokeStyle = '#4a3008';
  ctx.lineWidth = 2;
  ctx.stroke();
  // Plume.
  ctx.strokeStyle = PALETTE.rust;
  ctx.lineWidth = size * 0.09;
  ctx.beginPath();
  ctx.moveTo(0, -size * 0.44);
  ctx.quadraticCurveTo(size * 0.3, -size * 0.62, size * 0.42, -size * 0.34);
  ctx.stroke();
  // Eye slit, redder as alert rises.
  const eye = sentry.alert > 0.6 ? PALETTE.danger : '#ffe9a8';
  ctx.fillStyle = eye;
  ctx.shadowColor = eye;
  ctx.shadowBlur = 10;
  roundRect(ctx, -size * 0.2, -size * 0.14, size * 0.4, size * 0.11, size * 0.05);
  ctx.fill();
  ctx.restore();
}

export function drawBoard(ctx, state, time) {
  const maze = state.maze;
  const origin = boardOrigin(maze);
  const { size } = origin;
  // Board frame.
  ctx.fillStyle = 'rgba(8,11,26,0.92)';
  roundRect(ctx, BOARD.x - 10, BOARD.y - 10, BOARD.w + 20, BOARD.h + 20, 14);
  ctx.fill();
  ctx.strokeStyle = 'rgba(217,164,65,0.55)';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.save();
  roundRect(ctx, origin.x, origin.y, size * maze.cols, size * maze.rows, 6);
  ctx.clip();
  for (const cell of maze.cells) drawFloorCell(ctx, maze, cell, origin, state);

  const centre = (c) => ({
    x: origin.x + (c.x + 0.5) * size,
    y: origin.y + (c.y + 0.5) * size,
  });
  const visible = (c) => {
    const d = Math.hypot(c.x + 0.5 - state.player.px, c.y + 0.5 - state.player.py);
    return d < state.lampRadius + 0.6 || state.explored.has(c.x + ',' + c.y);
  };

  // Entrance marker.
  const startC = centre(maze.start);
  ctx.fillStyle = 'rgba(87,230,201,0.8)';
  ctx.font = '700 ' + Math.round(size * 0.42) + 'px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('✦', startC.x, startC.y);

  if (visible(maze.door)) drawDoor(ctx, maze, origin, state, time);
  for (const torch of maze.torches) {
    if (torch.taken || !visible(torch)) continue;
    const c = centre(torch);
    drawTorch(ctx, c.x, c.y, size, time);
  }
  for (const gem of maze.gems) {
    if (gem.taken || !visible(gem)) continue;
    const c = centre(gem);
    drawGem(ctx, c.x, c.y, size, time, gem.x * 1.3 + gem.y);
  }
  if (!maze.key.taken && visible(maze.key)) {
    const c = centre(maze.key);
    drawKey(ctx, c.x, c.y, size, time);
  }

  drawWalls(ctx, maze, origin, state);

  // Click-to-walk path, drawn as dotted ink.
  if (state.path.length) {
    ctx.fillStyle = 'rgba(255,217,122,0.75)';
    for (const step of state.path) {
      const c = centre(step);
      ctx.beginPath(); ctx.arc(c.x, c.y, 3, 0, Math.PI * 2); ctx.fill();
    }
  }

  for (const sentry of state.sentries) {
    const d = Math.hypot(sentry.px - state.player.px, sentry.py - state.player.py);
    if (d > state.lampRadius + 1.2) continue;
    drawSentry(ctx, origin.x + sentry.px * size, origin.y + sentry.py * size, size, sentry, time);
  }
  // Blink while briefly invulnerable after being caught.
  const blink = state.invulnerableUntil > time && Math.floor(time / 140) % 2 === 0;
  if (!blink) {
    drawPlayer(ctx, origin.x + state.player.px * size, origin.y + state.player.py * size, size, state, time);
  }
  // A brass compass needle at the player's feet points to the objective:
  // the key until it is carried, then the vault door.
  const goal = state.hasKey ? maze.door : (maze.key.taken ? maze.door : maze.key);
  const gx = goal.x + 0.5 - state.player.px;
  const gy = goal.y + 0.5 - state.player.py;
  if (Math.hypot(gx, gy) > 1.2) {
    const angle = Math.atan2(gy, gx);
    const cx = origin.x + state.player.px * size;
    const cy = origin.y + state.player.py * size;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);
    ctx.fillStyle = 'rgba(255,217,122,0.85)';
    ctx.beginPath();
    ctx.moveTo(size * 0.62, 0);
    ctx.lineTo(size * 0.44, -size * 0.11);
    ctx.lineTo(size * 0.44, size * 0.11);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // Particles.
  for (const p of state.particles) {
    ctx.fillStyle = p.colour;
    ctx.globalAlpha = Math.max(0, p.life);
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Vignette of darkness beyond the lamp.
  const px = origin.x + state.player.px * size;
  const py = origin.y + state.player.py * size;
  const fog = ctx.createRadialGradient(px, py, size * state.lampRadius * 0.45, px, py, size * state.lampRadius * 1.25);
  fog.addColorStop(0, 'rgba(5,7,18,0)');
  fog.addColorStop(1, 'rgba(5,7,18,0.42)');
  ctx.fillStyle = fog;
  ctx.fillRect(origin.x, origin.y, size * maze.cols, size * maze.rows);
  ctx.restore();
  return origin;
}

export function drawRail(ctx, state, time) {
  const maze = state.maze;
  ctx.fillStyle = 'rgba(16,20,44,0.94)';
  roundRect(ctx, RAIL.x, RAIL.y, RAIL.w, RAIL.h, 14);
  ctx.fill();
  ctx.strokeStyle = 'rgba(217,164,65,0.55)';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = PALETTE.brassBright;
  ctx.font = '700 17px Georgia, serif';
  ctx.fillText('CHART OF THE VAULT', RAIL.x + 20, RAIL.y + 28);
  ctx.fillStyle = PALETTE.parchmentDim;
  ctx.font = 'italic 13px Georgia, serif';
  ctx.fillText('inked as you explore — ' + state.explored.size + ' / ' + maze.cells.length + ' cells', RAIL.x + 20, RAIL.y + 50);

  // Minimap: only explored cells are inked; the door and key appear once seen.
  const mapX = RAIL.x + 20;
  const mapY = RAIL.y + 68;
  const mapW = RAIL.w - 40;
  const mapH = 208;
  const ms = Math.min(mapW / maze.cols, mapH / maze.rows);
  const mx = mapX + (mapW - ms * maze.cols) / 2;
  const my = mapY + (mapH - ms * maze.rows) / 2;
  ctx.fillStyle = '#0d1128';
  roundRect(ctx, mapX, mapY, mapW, mapH, 8);
  ctx.fill();
  ctx.strokeStyle = 'rgba(184,166,120,0.4)';
  ctx.lineWidth = 1;
  ctx.stroke();
  for (const cell of maze.cells) {
    if (!state.explored.has(cell.x + ',' + cell.y)) continue;
    ctx.fillStyle = (cell.x + cell.y) % 2 ? '#2a3560' : '#323e6e';
    ctx.fillRect(mx + cell.x * ms, my + cell.y * ms, ms + 0.5, ms + 0.5);
    ctx.strokeStyle = 'rgba(140,160,230,0.55)';
    ctx.lineWidth = Math.max(1, ms * 0.14);
    ctx.beginPath();
    const cx = mx + cell.x * ms;
    const cy = my + cell.y * ms;
    if (cell.walls.n) { ctx.moveTo(cx, cy); ctx.lineTo(cx + ms, cy); }
    if (cell.walls.s) { ctx.moveTo(cx, cy + ms); ctx.lineTo(cx + ms, cy + ms); }
    if (cell.walls.w) { ctx.moveTo(cx, cy); ctx.lineTo(cx, cy + ms); }
    if (cell.walls.e) { ctx.moveTo(cx + ms, cy); ctx.lineTo(cx + ms, cy + ms); }
    ctx.stroke();
  }
  const dot = (c, colour, r) => {
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.arc(mx + (c.x + 0.5) * ms, my + (c.y + 0.5) * ms, r, 0, Math.PI * 2);
    ctx.fill();
  };
  if (state.explored.has(maze.door.x + ',' + maze.door.y)) dot(maze.door, PALETTE.brassBright, 4.5);
  if (!maze.key.taken && state.explored.has(maze.key.x + ',' + maze.key.y)) dot(maze.key, '#ffd97a', 3.5);
  for (const gem of maze.gems) {
    if (!gem.taken && state.explored.has(gem.x + ',' + gem.y)) dot(gem, PALETTE.gem, 2.4);
  }
  // Player arrow on the chart.
  const ppx = mx + state.player.px * ms;
  const ppy = my + state.player.py * ms;
  ctx.save();
  ctx.translate(ppx, ppy);
  ctx.rotate(state.player.heading);
  ctx.fillStyle = '#ffffff';
  ctx.shadowColor = PALETTE.brassBright;
  ctx.shadowBlur = 8;
  ctx.beginPath();
  ctx.moveTo(6, 0); ctx.lineTo(-4, -4); ctx.lineTo(-2, 0); ctx.lineTo(-4, 4);
  ctx.closePath(); ctx.fill();
  ctx.restore();

  // Objective and inventory.
  let y = mapY + mapH + 34;
  ctx.fillStyle = PALETTE.brassBright;
  ctx.font = '700 15px Georgia, serif';
  ctx.fillText('OBJECTIVE', RAIL.x + 20, y);
  y += 24;
  ctx.fillStyle = PALETTE.cream;
  ctx.font = '15px Georgia, serif';
  const objective = state.hasKey
    ? 'Key in hand — reach the brass vault door!'
    : 'Find the brass key, then open the vault door.';
  wrapText(ctx, objective, RAIL.x + 20, y, RAIL.w - 40, 20);
  y += 52;

  const gemsLeft = maze.gems.filter((g) => !g.taken).length;
  const rows = [
    ['♥ Hearts', '♥'.repeat(state.hearts) + '♡'.repeat(Math.max(0, 3 - state.hearts))],
    ['Brass key', state.hasKey ? 'carried' : 'not yet found'],
    ['◆ Chart gems', (maze.gems.length - gemsLeft) + ' / ' + maze.gems.length],
    ['Lamp oil', Math.round(state.lampRadius * 10) / 10 + ' cells'],
    ['Level', (state.levelIndex + 1) + ' of 3'],
  ];
  ctx.font = '15px Georgia, serif';
  for (const [label, value] of rows) {
    ctx.fillStyle = PALETTE.parchmentDim;
    ctx.textAlign = 'left';
    ctx.fillText(label, RAIL.x + 20, y);
    ctx.fillStyle = PALETTE.cream;
    ctx.textAlign = 'right';
    ctx.fillText(value, RAIL.x + RAIL.w - 20, y);
    y += 26;
  }

  y += 6;
  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.parchmentDim;
  ctx.font = '13px Georgia, serif';
  const help = [
    'Arrows / WASD — walk · click — chart a route',
    'P pause · H help · M mute · R restart',
  ];
  for (const line of help) {
    ctx.fillText(line, RAIL.x + 20, y);
    y += 20;
  }
  if (state.message) {
    ctx.fillStyle = 'rgba(217,164,65,0.16)';
    roundRect(ctx, RAIL.x + 14, RAIL.y + RAIL.h - 52, RAIL.w - 28, 40, 8);
    ctx.fill();
    ctx.fillStyle = PALETTE.brassBright;
    ctx.font = 'italic 14px Georgia, serif';
    ctx.textAlign = 'center';
    wrapText(ctx, state.message, RAIL.x + RAIL.w / 2, RAIL.y + RAIL.h - 40, RAIL.w - 44, 17, true);
  }
}

export function wrapText(ctx, text, x, y, maxWidth, lineHeight, centred = false) {
  const words = text.split(' ');
  let line = '';
  let cy = y;
  const prevAlign = ctx.textAlign;
  if (centred) ctx.textAlign = 'center';
  for (const word of words) {
    const test = line ? line + ' ' + word : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, x, cy);
      line = word;
      cy += lineHeight;
    } else {
      line = test;
    }
  }
  if (line) ctx.fillText(line, x, cy);
  ctx.textAlign = prevAlign;
  return cy;
}

export function drawOverlayPanel(ctx, title, lines, footer) {
  ctx.fillStyle = 'rgba(5,7,18,0.72)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const w = 680;
  const h = 150 + lines.length * 30;
  const x = (VIEW_W - w) / 2;
  const y = (VIEW_H - h) / 2;
  ctx.fillStyle = 'rgba(18,23,50,0.97)';
  roundRect(ctx, x, y, w, h, 18);
  ctx.fill();
  ctx.strokeStyle = PALETTE.brass;
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(217,164,65,0.35)';
  ctx.lineWidth = 1;
  roundRect(ctx, x + 10, y + 10, w - 20, h - 20, 12);
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = PALETTE.brassBright;
  ctx.font = '700 40px Georgia, serif';
  ctx.fillText(title, VIEW_W / 2, y + 56);
  ctx.fillStyle = PALETTE.cream;
  ctx.font = '19px Georgia, serif';
  lines.forEach((line, i) => ctx.fillText(line, VIEW_W / 2, y + 112 + i * 30));
  if (footer) {
    ctx.fillStyle = PALETTE.parchmentDim;
    ctx.font = 'italic 16px Georgia, serif';
    ctx.fillText(footer, VIEW_W / 2, y + h - 34);
  }
}
