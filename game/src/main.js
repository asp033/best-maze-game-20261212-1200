// The Cartographer's Vault — game loop, input and rules.
//
// You are a chart-maker locked in a vault of three mazes. Each maze hides
// a brass key in a dead end; the vault door only opens with the key in
// hand. Brass wardens patrol and chase when they see your lamp. Chart
// gems and torches are worth score, the run is timed and every step is
// counted, and the chart on the right inks itself in as you explore.

import { LEVELS, SCORE, BOARD } from './config.js';
import { generateMaze, findPath, neighbours, keyOf } from './maze.js';
import { makeRng } from './random.js';
import { ensureAudio, toggleMute, isMuted, sfx } from './audio.js';
import {
  drawBackdrop, drawHeader, drawBoard, drawRail, drawOverlayPanel,
  boardOrigin, formatTime,
} from './render.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const shotMode = params.get('shot');

const state = {
  mode: 'title', // title | play | pause | help | clear | win | lose
  levelIndex: 0,
  level: LEVELS[0],
  maze: null,
  player: { px: 0.5, py: 0.5, cellX: 0, cellY: 0, heading: -Math.PI / 2, moving: false },
  sentries: [],
  explored: new Set(),
  path: [],
  hasKey: false,
  hearts: 3,
  score: 0,
  steps: 0,
  elapsed: 0,
  totalElapsed: 0,
  lampRadius: LEVELS[0].fog,
  message: '',
  messageUntil: 0,
  particles: [],
  invulnerableUntil: 0,
  lastStepCell: '',
  clearStats: null,
  loseReason: '',
};

const keys = new Set();
let lastTime = performance.now();
let sentryRng = makeRng(99);

function say(text, seconds = 3.2) {
  state.message = text;
  state.messageUntil = performance.now() + seconds * 1000;
}

function startLevel(index, keepScore) {
  state.levelIndex = index;
  state.level = LEVELS[index];
  state.maze = generateMaze(state.level);
  const { start } = state.maze;
  state.player = {
    px: start.x + 0.5, py: start.y + 0.5,
    cellX: start.x, cellY: start.y,
    heading: -Math.PI / 2, moving: false,
  };
  state.sentries = state.maze.sentrySpawns.map((spawn, i) => ({
    px: spawn.x + 0.5, py: spawn.y + 0.5,
    cellX: spawn.x, cellY: spawn.y,
    home: spawn, path: [], alert: 0,
    heading: Math.PI, phase: i * 2.1, repathAt: 0,
  }));
  state.explored = new Set();
  state.path = [];
  state.hasKey = false;
  state.hearts = 3;
  state.steps = 0;
  state.elapsed = 0;
  state.lampRadius = state.level.fog;
  state.particles = [];
  state.invulnerableUntil = 0;
  state.lastStepCell = keyOf(start.x, start.y);
  if (!keepScore) {
    state.score = 0;
    state.totalElapsed = 0;
  }
  sentryRng = makeRng(state.level.seed * 7 + 13);
  revealAroundPlayer();
  say(state.level.blurb, 4.5);
}

function revealAroundPlayer() {
  const r = Math.ceil(state.lampRadius);
  for (let y = state.player.cellY - r; y <= state.player.cellY + r; y++) {
    for (let x = state.player.cellX - r; x <= state.player.cellX + r; x++) {
      if (x < 0 || y < 0 || x >= state.maze.cols || y >= state.maze.rows) continue;
      const d = Math.hypot(x + 0.5 - state.player.px, y + 0.5 - state.player.py);
      if (d <= state.lampRadius + 0.4) state.explored.add(keyOf(x, y));
    }
  }
}

function burst(cellX, cellY, colour, count = 16) {
  const origin = boardOrigin(state.maze);
  const cx = origin.x + (cellX + 0.5) * origin.size;
  const cy = origin.y + (cellY + 0.5) * origin.size;
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + Math.random() * 0.4;
    const speed = 0.6 + Math.random() * 1.8;
    state.particles.push({
      x: cx, y: cy,
      vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 0.6,
      r: 2 + Math.random() * 2.5, life: 1, colour,
    });
  }
}

// Can the player centre move to (nx, ny)? Walls are cell edges, so a move
// is blocked when it crosses a walled edge of the current cell.
function canStand(nx, ny) {
  const maze = state.maze;
  const cx = Math.floor(nx);
  const cy = Math.floor(ny);
  if (cx < 0 || cy < 0 || cx >= maze.cols || cy >= maze.rows) return false;
  const cell = maze.at(state.player.cellX, state.player.cellY);
  const margin = 0.22;
  if (nx < state.player.cellX + margin && cell.walls.w) return false;
  if (nx > state.player.cellX + 1 - margin && cell.walls.e) return false;
  if (ny < state.player.cellY + margin && cell.walls.n) return false;
  if (ny > state.player.cellY + 1 - margin && cell.walls.s) return false;
  return true;
}

function movePlayer(dt) {
  let dx = 0;
  let dy = 0;
  if (keys.has('arrowleft') || keys.has('a')) dx -= 1;
  if (keys.has('arrowright') || keys.has('d')) dx += 1;
  if (keys.has('arrowup') || keys.has('w')) dy -= 1;
  if (keys.has('arrowdown') || keys.has('s')) dy += 1;

  if (dx || dy) state.path = [];

  if (!dx && !dy && state.path.length) {
    const target = state.path[0];
    const tx = target.x + 0.5;
    const ty = target.y + 0.5;
    const vx = tx - state.player.px;
    const vy = ty - state.player.py;
    if (Math.hypot(vx, vy) < 0.08) {
      state.path.shift();
    } else {
      dx = vx;
      dy = vy;
    }
  }

  state.player.moving = Boolean(dx || dy);
  if (!state.player.moving) return;
  const len = Math.hypot(dx, dy);
  const speed = 3.4; // cells per second
  const stepX = (dx / len) * speed * dt;
  const stepY = (dy / len) * speed * dt;
  const beforeX = state.player.px;
  const beforeY = state.player.py;
  if (canStand(state.player.px + stepX, state.player.py)) state.player.px += stepX;
  if (canStand(state.player.px, state.player.py + stepY)) state.player.py += stepY;
  if (state.player.px === beforeX && state.player.py === beforeY && (keys.size)) {
    // Pressing into a wall: a soft thunk, throttled by the step counter.
    if (!state.bumpAt || performance.now() - state.bumpAt > 350) {
      sfx.bump();
      state.bumpAt = performance.now();
    }
  }
  state.player.heading = Math.atan2(dy, dx);
  state.player.cellX = Math.floor(state.player.px);
  state.player.cellY = Math.floor(state.player.py);

  const here = keyOf(state.player.cellX, state.player.cellY);
  if (here !== state.lastStepCell) {
    state.lastStepCell = here;
    state.steps++;
    sfx.step();
    revealAroundPlayer();
    collectHere();
  }
}

function collectHere() {
  const { cellX, cellY } = state.player;
  const maze = state.maze;
  for (const gem of maze.gems) {
    if (!gem.taken && gem.x === cellX && gem.y === cellY) {
      gem.taken = true;
      state.score += SCORE.gem;
      sfx.gem();
      burst(cellX, cellY, '#57e6c9');
      say('Chart gem inked in. +' + SCORE.gem);
    }
  }
  for (const torch of maze.torches) {
    if (!torch.taken && torch.x === cellX && torch.y === cellY) {
      torch.taken = true;
      state.score += SCORE.torch;
      state.lampRadius = Math.min(6.2, state.lampRadius + 0.55);
      sfx.torch();
      burst(cellX, cellY, '#ffb35c');
      revealAroundPlayer();
      say('Lamp oil topped up — your light reaches farther.');
    }
  }
  if (!maze.key.taken && maze.key.x === cellX && maze.key.y === cellY) {
    maze.key.taken = true;
    state.hasKey = true;
    state.score += SCORE.key;
    sfx.key();
    burst(cellX, cellY, '#ffd97a', 26);
    say('The brass key! Now make for the vault door.');
  }
  if (maze.door.x === cellX && maze.door.y === cellY) {
    if (state.hasKey) {
      clearLevel();
    } else if (!state.lockedAt || performance.now() - state.lockedAt > 1600) {
      state.lockedAt = performance.now();
      sfx.locked();
      say('Sealed. The door wants the brass key first.');
    }
  }
}

function clearLevel() {
  const timeLeft = Math.max(0, Math.floor(state.level.timeLimit - state.elapsed));
  const bonus = SCORE.levelClear + state.hearts * SCORE.heartBonus + timeLeft * SCORE.secondBonus;
  state.score += bonus;
  state.totalElapsed += state.elapsed;
  state.clearStats = {
    time: state.elapsed, steps: state.steps, bonus,
    gems: state.maze.gems.filter((g) => g.taken).length,
    gemsTotal: state.maze.gems.length,
    explored: state.explored.size, cells: state.maze.cells.length,
  };
  sfx.unlock();
  burst(state.maze.door.x, state.maze.door.y, '#ffd97a', 40);
  state.mode = state.levelIndex >= LEVELS.length - 1 ? 'win' : 'clear';
  if (state.mode === 'win') sfx.clear();
}

function lose(reason) {
  state.loseReason = reason;
  state.mode = 'lose';
  sfx.lose();
}

function updateSentries(dt, now) {
  const maze = state.maze;
  for (const sentry of state.sentries) {
    const distToPlayer = Math.hypot(sentry.px - state.player.px, sentry.py - state.player.py);
    const seesPlayer = distToPlayer < 3.4;
    sentry.alert = Math.max(0, Math.min(1, sentry.alert + (seesPlayer ? dt * 1.6 : -dt * 0.5)));
    if (seesPlayer && sentry.alert > 0.55 && now > (sentry.alarmAt || 0)) {
      sentry.alarmAt = now + 2200;
      if (distToPlayer < state.lampRadius + 1) sfx.alarm();
    }

    if (!sentry.path.length || (seesPlayer && now > sentry.repathAt)) {
      sentry.repathAt = now + 650;
      let goal;
      if (seesPlayer || sentry.alert > 0.4) {
        goal = { x: state.player.cellX, y: state.player.cellY };
      } else {
        // Patrol: wander to a random reachable cell a few steps away.
        const options = neighbours(maze, sentry.cellX, sentry.cellY);
        goal = options.length
          ? options[Math.floor(sentryRng() * options.length)]
          : sentry.home;
        // Chain a short patrol route through two hops for menace.
        const hops = findPath(maze, { x: sentry.cellX, y: sentry.cellY }, goal);
        const beyond = neighbours(maze, goal.x, goal.y)
          .filter((c) => !(c.x === sentry.cellX && c.y === sentry.cellY));
        if (beyond.length) {
          const far = beyond[Math.floor(sentryRng() * beyond.length)];
          goal = far;
          sentry.path = hops.concat(findPath(maze, hops.length ? hops[hops.length - 1] : { x: sentry.cellX, y: sentry.cellY }, far));
        } else {
          sentry.path = hops;
        }
      }
      if (seesPlayer || sentry.alert > 0.4) {
        sentry.path = findPath(maze, { x: sentry.cellX, y: sentry.cellY }, goal);
      }
    }

    if (sentry.path.length) {
      const target = sentry.path[0];
      const tx = target.x + 0.5;
      const ty = target.y + 0.5;
      const vx = tx - sentry.px;
      const vy = ty - sentry.py;
      const len = Math.hypot(vx, vy);
      const speed = state.level.sentrySpeed * (seesPlayer ? 1.18 : 0.8);
      if (len < 0.07) {
        sentry.path.shift();
        sentry.cellX = target.x;
        sentry.cellY = target.y;
      } else {
        sentry.px += (vx / len) * speed * dt;
        sentry.py += (vy / len) * speed * dt;
        sentry.heading = Math.atan2(vy, vx);
        sentry.cellX = Math.floor(sentry.px);
        sentry.cellY = Math.floor(sentry.py);
      }
    }

    if (distToPlayer < 0.42 && now > state.invulnerableUntil && state.mode === 'play') {
      state.hearts--;
      sfx.caught();
      burst(state.player.cellX, state.player.cellY, '#ff6b57', 24);
      if (state.hearts <= 0) {
        lose('The wardens caught you in the dark.');
        return;
      }
      say('Caught! A heart lost — back to the entrance.');
      const { start } = maze;
      state.player.px = start.x + 0.5;
      state.player.py = start.y + 0.5;
      state.player.cellX = start.x;
      state.player.cellY = start.y;
      state.path = [];
      state.invulnerableUntil = now + 2500;
      revealAroundPlayer();
    }
  }
}

function update(dt, now) {
  if (state.message && now > state.messageUntil) state.message = '';
  for (const p of state.particles) {
    p.x += p.vx;
    p.y += p.vy;
    p.vy += 0.03;
    p.life -= dt * 1.4;
  }
  state.particles = state.particles.filter((p) => p.life > 0);
  if (state.mode !== 'play') return;
  state.elapsed += dt;
  if (state.elapsed >= state.level.timeLimit) {
    lose('The lamp burned out — time ran dry.');
    return;
  }
  movePlayer(dt);
  if (state.mode === 'play') updateSentries(dt, now);
}

function draw(now) {
  drawBackdrop(ctx, now);
  drawHeader(ctx, state);
  drawBoard(ctx, state, now);
  drawRail(ctx, state, now);

  if (state.mode === 'title') {
    drawOverlayPanel(ctx, "THE CARTOGRAPHER'S VAULT", [
      'Three mazes of ink and brass stand between you and the master chart.',
      'Find each brass key, open the vault door, and ink the chart as you go.',
      'Wardens patrol the dark — they chase the light of your lamp.',
      '',
      'Arrows / WASD to walk · click a corridor to chart a route',
      'Gems and torches raise your score. The run is timed and counted.',
    ], 'Press ENTER or click to begin');
  } else if (state.mode === 'pause') {
    drawOverlayPanel(ctx, 'PAUSED', [
      state.level.name,
      'Time ' + formatTime(state.elapsed) + ' · Steps ' + state.steps + ' · Score ' + state.score,
    ], 'Press P or ENTER to resume');
  } else if (state.mode === 'help') {
    drawOverlayPanel(ctx, 'HOW TO PLAY', [
      'Walk with the arrow keys or WASD, or click any explored corridor',
      'and the cartographer will chart a dotted route to it.',
      'The brass key hides in a far dead end; the vault door needs it.',
      'Torches widen your lamplight. Gems are worth ' + SCORE.gem + ' points.',
      'A warden that touches you costs a heart and sends you back.',
      'Clear all three mazes before the lamp burns out.',
    ], 'Press H or ENTER to return');
  } else if (state.mode === 'clear') {
    const s = state.clearStats;
    drawOverlayPanel(ctx, 'MAZE CHARTED!', [
      state.level.name + ' complete',
      'Time ' + formatTime(s.time) + ' · Steps ' + s.steps +
        ' · Gems ' + s.gems + '/' + s.gemsTotal,
      'Chart inked: ' + s.explored + ' / ' + s.cells + ' cells',
      'Clear bonus +' + s.bonus + ' · Score ' + state.score,
    ], 'Press ENTER for the next maze');
  } else if (state.mode === 'win') {
    const s = state.clearStats;
    drawOverlayPanel(ctx, 'THE MASTER CHART IS YOURS', [
      'All three mazes charted. The vault stands open.',
      'Final maze: time ' + formatTime(s.time) + ' · steps ' + s.steps,
      'Total time ' + formatTime(state.totalElapsed) + ' · Final score ' + state.score,
    ], 'Press ENTER or R to chart it again');
  } else if (state.mode === 'lose') {
    drawOverlayPanel(ctx, 'LOST IN THE VAULT', [
      state.loseReason,
      state.level.name + ' · Time ' + formatTime(state.elapsed) +
        ' · Steps ' + state.steps + ' · Score ' + state.score,
    ], 'Press ENTER or R to try again');
  }
}

function frame(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  update(dt, now);
  draw(now);
  requestAnimationFrame(frame);
}

function beginRun() {
  ensureAudio();
  startLevel(0, false);
  state.mode = 'play';
  sfx.click();
}

window.addEventListener('keydown', (event) => {
  const k = event.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) event.preventDefault();
  ensureAudio();
  if (k === 'm') {
    say(toggleMute() ? 'Sound muted.' : 'Sound on.');
    return;
  }
  if (state.mode === 'title' && (k === 'enter' || k === ' ')) { beginRun(); return; }
  if (state.mode === 'clear' && k === 'enter') {
    startLevel(state.levelIndex + 1, true);
    state.mode = 'play';
    return;
  }
  if ((state.mode === 'win' || state.mode === 'lose') && (k === 'enter' || k === 'r')) {
    beginRun();
    return;
  }
  if (k === 'p' || k === 'escape') {
    if (state.mode === 'play') state.mode = 'pause';
    else if (state.mode === 'pause') state.mode = 'play';
    return;
  }
  if (k === 'h') {
    if (state.mode === 'play') state.mode = 'help';
    else if (state.mode === 'help') state.mode = 'play';
    return;
  }
  if (k === 'r' && state.mode === 'play') {
    const levelScore = state.score;
    startLevel(state.levelIndex, true);
    state.score = levelScore;
    say('Maze reset. The chart is blank again.');
    return;
  }
  if (k === 'enter' && (state.mode === 'pause' || state.mode === 'help')) {
    state.mode = 'play';
    return;
  }
  keys.add(k);
});

window.addEventListener('keyup', (event) => {
  keys.delete(event.key.toLowerCase());
});

canvas.addEventListener('pointerdown', (event) => {
  ensureAudio();
  if (state.mode === 'title') { beginRun(); return; }
  if (state.mode === 'clear') {
    startLevel(state.levelIndex + 1, true);
    state.mode = 'play';
    return;
  }
  if (state.mode === 'win' || state.mode === 'lose') { beginRun(); return; }
  if (state.mode !== 'play') return;
  const rect = canvas.getBoundingClientRect();
  const mx = (event.clientX - rect.left) * (canvas.width / rect.width);
  const my = (event.clientY - rect.top) * (canvas.height / rect.height);
  const origin = boardOrigin(state.maze);
  const cellX = Math.floor((mx - origin.x) / origin.size);
  const cellY = Math.floor((my - origin.y) / origin.size);
  if (cellX < 0 || cellY < 0 || cellX >= state.maze.cols || cellY >= state.maze.rows) return;
  if (mx < BOARD.x - 10 || my < BOARD.y - 10) return;
  const route = findPath(state.maze,
    { x: state.player.cellX, y: state.player.cellY }, { x: cellX, y: cellY });
  if (route.length) {
    state.path = route;
    sfx.click();
    say('Route charted — ' + route.length + ' steps.');
  }
});

// Staged scenes for screenshots: ?shot=1..4 renders real game states.
function revealWide(radius) {
  for (const cell of state.maze.cells) {
    const d = Math.hypot(cell.x + 0.5 - state.player.px, cell.y + 0.5 - state.player.py);
    if (d <= radius) state.explored.add(keyOf(cell.x, cell.y));
  }
}

function stageShot(n) {
  startLevel(n === 4 ? 2 : n === 3 ? 1 : 0, false);
  state.mode = n === 1 ? 'title' : 'play';
  const maze = state.maze;
  if (n === 1) {
    // Title over a partly charted first maze.
    state.player.px = maze.start.x + 4.5;
    state.player.py = maze.start.y - 2.5;
    state.player.cellX = Math.floor(state.player.px);
    state.player.cellY = Math.floor(state.player.py);
    state.score = 450;
    state.steps = 37;
    state.elapsed = 64;
    revealAroundPlayer(); revealWide(8.5);
  } else if (n === 2) {
    // Mid-maze: key carried, gems collected, warden closing in.
    const mid = { x: Math.floor(maze.cols / 2), y: Math.floor(maze.rows / 2) };
    state.player.px = mid.x + 0.5;
    state.player.py = mid.y + 0.5;
    state.player.cellX = mid.x;
    state.player.cellY = mid.y;
    state.hasKey = true;
    maze.key.taken = true;
    maze.gems.slice(0, 3).forEach((g) => { g.taken = true; });
    state.score = 1250;
    state.steps = 84;
    state.elapsed = 96;
    if (state.sentries[0]) {
      state.sentries[0].px = mid.x + 2.5;
      state.sentries[0].py = mid.y + 0.5;
      state.sentries[0].alert = 0.85;
      state.sentries[0].heading = Math.PI;
    }
    state.path = findPath(maze, mid, maze.door).slice(0, 7);
    revealAroundPlayer(); revealWide(8.5);
    say('The brass key! Now make for the vault door.', 60);
  } else if (n === 3) {
    // Second maze, door in sight with the key still missing.
    const near = { x: Math.max(0, maze.door.x - 2), y: maze.door.y };
    state.player.px = near.x + 0.5;
    state.player.py = near.y + 0.5;
    state.player.cellX = near.x;
    state.player.cellY = near.y;
    state.score = 2875;
    state.steps = 141;
    state.elapsed = 173;
    maze.gems.slice(0, 5).forEach((g) => { g.taken = true; });
    revealAroundPlayer(); revealWide(8.5);
    say('Sealed. The door wants the brass key first.', 60);
  } else if (n === 4) {
    // Final maze cleared.
    state.hasKey = true;
    maze.key.taken = true;
    state.player.px = maze.door.x + 0.5;
    state.player.py = maze.door.y + 0.5;
    state.player.cellX = maze.door.x;
    state.player.cellY = maze.door.y;
    state.score = 6420;
    state.steps = 203;
    state.elapsed = 241;
    state.totalElapsed = 618;
    maze.gems.slice(0, 9).forEach((g) => { g.taken = true; });
    revealAroundPlayer(); revealWide(8.5);
    state.clearStats = {
      time: 241, steps: 203, bonus: 1595, gems: 9, gemsTotal: 12,
      explored: state.explored.size, cells: maze.cells.length,
    };
    state.mode = 'win';
  }
}

if (shotMode) {
  stageShot(Math.max(1, Math.min(4, parseInt(shotMode, 10) || 1)));
} else {
  startLevel(0, false);
  state.mode = 'title';
  // Show a hint of the first maze behind the title panel.
  revealAroundPlayer(); revealWide(8.5);
}
requestAnimationFrame(frame);
