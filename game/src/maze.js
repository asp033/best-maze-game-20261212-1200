// Maze generation and pathfinding.
//
// The vault is carved with a recursive backtracker over a cell grid, then
// a handful of extra walls are knocked through so the player can loop
// around a warden instead of being cornered in a dead end. Items are
// placed by graph distance from the entrance, which guarantees the key is
// a real detour and the door is the farthest meaningful cell.

import { makeRng, shuffle } from './random.js';

export const DIRS = [
  { dx: 0, dy: -1, wall: 'n', opposite: 's' },
  { dx: 1, dy: 0, wall: 'e', opposite: 'w' },
  { dx: 0, dy: 1, wall: 's', opposite: 'n' },
  { dx: -1, dy: 0, wall: 'w', opposite: 'e' },
];

export function keyOf(x, y) {
  return x + ',' + y;
}

export function generateMaze(level) {
  const rng = makeRng(level.seed);
  const { cols, rows } = level;
  const cells = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      cells.push({ x, y, walls: { n: true, e: true, s: true, w: true }, seen: false });
    }
  }
  const at = (x, y) => cells[y * cols + x];

  // Recursive backtracker, iterative to keep the stack shallow.
  const stack = [at(0, 0)];
  at(0, 0).seen = true;
  while (stack.length) {
    const cur = stack[stack.length - 1];
    const options = DIRS.filter((d) => {
      const nx = cur.x + d.dx;
      const ny = cur.y + d.dy;
      return nx >= 0 && ny >= 0 && nx < cols && ny < rows && !at(nx, ny).seen;
    });
    if (!options.length) {
      stack.pop();
      continue;
    }
    const dir = options[Math.floor(rng() * options.length)];
    const nxt = at(cur.x + dir.dx, cur.y + dir.dy);
    cur.walls[dir.wall] = false;
    nxt.walls[dir.opposite] = false;
    nxt.seen = true;
    stack.push(nxt);
  }

  // Knock through a few walls to create loops.
  let knocked = 0;
  let guard = 0;
  while (knocked < level.loops && guard++ < 400) {
    const cell = cells[Math.floor(rng() * cells.length)];
    const dir = DIRS[Math.floor(rng() * DIRS.length)];
    const nx = cell.x + dir.dx;
    const ny = cell.y + dir.dy;
    if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
    if (!cell.walls[dir.wall]) continue;
    cell.walls[dir.wall] = false;
    at(nx, ny).walls[dir.opposite] = false;
    knocked++;
  }

  const start = { x: 0, y: rows - 1 };
  const dist = distances(cells, cols, rows, start);

  // The vault door sits at the farthest cell from the entrance; the key
  // hides in a far dead end that is not on the door's doorstep.
  let door = start;
  for (const cell of cells) {
    if (dist[keyOf(cell.x, cell.y)] > dist[keyOf(door.x, door.y)]) door = { x: cell.x, y: cell.y };
  }
  const deadEnds = cells.filter((c) => {
    const open = DIRS.filter((d) => !c.walls[d.wall]).length;
    const far = dist[keyOf(c.x, c.y)] > (cols + rows) * 0.55;
    const notDoor = !(c.x === door.x && c.y === door.y);
    const notStart = !(c.x === start.x && c.y === start.y);
    return open === 1 && far && notDoor && notStart;
  });
  const keyCell = deadEnds.length
    ? deadEnds[Math.floor(rng() * deadEnds.length)]
    : cells[Math.floor(cells.length / 2)];

  const used = new Set([keyOf(start.x, start.y), keyOf(door.x, door.y), keyOf(keyCell.x, keyCell.y)]);
  const scatter = (count, minDist) => {
    const pool = shuffle(rng, cells.filter((c) =>
      !used.has(keyOf(c.x, c.y)) && dist[keyOf(c.x, c.y)] >= minDist));
    const chosen = pool.slice(0, count);
    for (const c of chosen) used.add(keyOf(c.x, c.y));
    return chosen.map((c) => ({ x: c.x, y: c.y, taken: false }));
  };

  const gems = scatter(level.gems, 4);
  const torches = scatter(level.torches, 3);
  const sentrySpawns = scatter(level.sentries, Math.floor((cols + rows) * 0.45));

  return {
    cols, rows, cells, start, door,
    key: { x: keyCell.x, y: keyCell.y, taken: false },
    gems, torches, sentrySpawns,
    at,
  };
}

export function neighbours(maze, x, y) {
  const cell = maze.at(x, y);
  const out = [];
  for (const dir of DIRS) {
    if (!cell.walls[dir.wall]) out.push({ x: x + dir.dx, y: y + dir.dy });
  }
  return out;
}

export function distances(cells, cols, rows, from) {
  const at = (x, y) => cells[y * cols + x];
  const dist = { [keyOf(from.x, from.y)]: 0 };
  const queue = [from];
  while (queue.length) {
    const cur = queue.shift();
    const cell = at(cur.x, cur.y);
    for (const dir of DIRS) {
      if (cell.walls[dir.wall]) continue;
      const nx = cur.x + dir.dx;
      const ny = cur.y + dir.dy;
      const k = keyOf(nx, ny);
      if (dist[k] === undefined) {
        dist[k] = dist[keyOf(cur.x, cur.y)] + 1;
        queue.push({ x: nx, y: ny });
      }
    }
  }
  return dist;
}

// Breadth-first route between two cells; used by wardens and by
// click-to-walk. Returns the list of cells after `from`, ending at `to`.
export function findPath(maze, from, to) {
  if (from.x === to.x && from.y === to.y) return [];
  const prev = new Map();
  const seen = new Set([keyOf(from.x, from.y)]);
  const queue = [{ x: from.x, y: from.y }];
  while (queue.length) {
    const cur = queue.shift();
    for (const nxt of neighbours(maze, cur.x, cur.y)) {
      const k = keyOf(nxt.x, nxt.y);
      if (seen.has(k)) continue;
      seen.add(k);
      prev.set(k, cur);
      if (nxt.x === to.x && nxt.y === to.y) {
        const path = [nxt];
        let step = cur;
        while (!(step.x === from.x && step.y === from.y)) {
          path.unshift(step);
          step = prev.get(keyOf(step.x, step.y));
        }
        return path;
      }
      queue.push(nxt);
    }
  }
  return [];
}
