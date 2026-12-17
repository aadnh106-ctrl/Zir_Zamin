/* =========================================================
   زیر زمین — تولید دنیا: هزارتوی خدماتی، اتاق‌ها و چیدمان اشیا
   ========================================================= */
'use strict';
(function (Z) {
  const TILE = 48;
  const TAU = Math.PI * 2;
  const { clamp, dist } = Z.U;

  const NOTE_POOLS = {
    1: [0, 1, 2, 8],
    2: [3, 4, 9, 1],
    3: [4, 5, 6, 2],
    4: [3, 6, 7, 9, 8],
    5: [0, 5, 6, 7, 8, 9, 10],
    6: [2, 5, 6, 7, 9, 10, 11, 12]
  };

  function gridBFS(grid, cols, rows, sx, sy) {
    const distArr = new Int32Array(cols * rows).fill(-1);
    const q = new Int32Array(cols * rows);
    let head = 0, tail = 0;
    const s = sy * cols + sx;
    distArr[s] = 0;
    q[tail++] = s;
    while (head < tail) {
      const cur = q[head++];
      const x = cur % cols;
      const y = (cur / cols) | 0;
      const nd = distArr[cur] + 1;
      if (x > 0) { const n = cur - 1; if (grid[n] === 1 && distArr[n] < 0) { distArr[n] = nd; q[tail++] = n; } }
      if (x < cols - 1) { const n = cur + 1; if (grid[n] === 1 && distArr[n] < 0) { distArr[n] = nd; q[tail++] = n; } }
      if (y > 0) { const n = cur - cols; if (grid[n] === 1 && distArr[n] < 0) { distArr[n] = nd; q[tail++] = n; } }
      if (y < rows - 1) { const n = cur + cols; if (grid[n] === 1 && distArr[n] < 0) { distArr[n] = nd; q[tail++] = n; } }
    }
    return distArr;
  }

  function hash2(x, y) {
    let h = (x * 374761393 + y * 668265263) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
  }

  function buildWorld(cfg, seed) {
    cfg = cfg || {};
    seed = (seed >>> 0) || 1;
    const rng = Z.U.mulberry32(seed);
    const rand = (a, b) => a + rng() * (b - a);
    const randi = (a, b) => Math.floor(a + rng() * (b - a + 1));
    const pick = arr => arr[(rng() * arr.length) | 0];
    const shuffle = arr => {
      for (let i = arr.length - 1; i > 0; i--) {
        const j = (rng() * (i + 1)) | 0;
        [arr[i], arr[j]] = [arr[j], arr[i]];
      }
      return arr;
    };

    const cols = cfg.cols || 43;
    const rows = cfg.rows || 33;
    const idx = (x, y) => y * cols + x;
    const grid = new Uint8Array(cols * rows);

    /* 1) هزارتوی اصلی با عقب‌گرد بازگشتی */
    const stack = [[1, 1]];
    grid[idx(1, 1)] = 1;
    const dirs = [[0, -2], [0, 2], [-2, 0], [2, 0]];
    while (stack.length) {
      const [cx, cy] = stack[stack.length - 1];
      const opts = [];
      for (const [dx, dy] of dirs) {
        const nx = cx + dx, ny = cy + dy;
        if (nx > 0 && nx < cols - 1 && ny > 0 && ny < rows - 1 && grid[idx(nx, ny)] === 0) {
          opts.push([nx, ny, dx, dy]);
        }
      }
      if (opts.length) {
        const [nx, ny, dx, dy] = pick(opts);
        grid[idx(cx + dx / 2, cy + dy / 2)] = 1;
        grid[idx(nx, ny)] = 1;
        stack.push([nx, ny]);
      } else stack.pop();
    }

    /* 2) حلقه‌های ارتباطی */
    const wallCands = [];
    for (let y = 1; y < rows - 1; y++) {
      for (let x = 1; x < cols - 1; x++) {
        if (grid[idx(x, y)] !== 0) continue;
        const l = grid[idx(x - 1, y)], r = grid[idx(x + 1, y)];
        const u = grid[idx(x, y - 1)], d = grid[idx(x, y + 1)];
        if ((l === 1 && r === 1) || (u === 1 && d === 1)) wallCands.push([x, y]);
      }
    }
    shuffle(wallCands).slice(0, Math.floor(wallCands.length * 0.18)).forEach(([x, y]) => { grid[idx(x, y)] = 1; });

    /* 2.5) ??????? ??????????? / ????????: ???? ???? + ??????? + ???????? ??? */
    const carveRect = (x, y, w, h) => {
      for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) {
        if (xx > 0 && yy > 0 && xx < cols - 1 && yy < rows - 1) grid[idx(xx, yy)] = 1;
      }
    };
    const carveCorridor = (ax, ay, bx, by, wide) => {
      let x = ax, y = ay;
      const paint = (px, py) => {
        if (px > 0 && py > 0 && px < cols - 1 && py < rows - 1) grid[idx(px, py)] = 1;
        if (wide) {
          if (px + 1 < cols - 1) grid[idx(px + 1, py)] = 1;
          if (py + 1 < rows - 1) grid[idx(px, py + 1)] = 1;
        }
      };
      while (x !== bx) { paint(x, y); x += Math.sign(bx - x); }
      while (y !== by) { paint(x, y); y += Math.sign(by - y); }
      paint(bx, by);
    };

    // ??? ???? ?????? ?? ???? (?????) ?? ???? ?? ???? ????? ???? ????? ????
    const waypoints = [];
    const startX = 1 + (randi(0, 2) * 2);
    const startY = rows - 2;
    let wx = startX, wy = startY;
    waypoints.push([wx, wy]);
    const bands = Math.max(4, Math.floor(rows / 6));
    for (let b = 1; b <= bands; b++) {
      const ty = clamp(rows - 2 - Math.floor((b / bands) * (rows - 4)), 2, rows - 3);
      const tx = clamp(wx + randi(-8, 8), 2, cols - 3);
      const mx = (rng() > 0.5 ? tx : wx);
      carveCorridor(wx, wy, mx, wy, rng() > 0.7);
      carveCorridor(mx, wy, mx, ty, rng() > 0.75);
      carveCorridor(mx, ty, tx, ty, false);
      wx = tx; wy = ty;
      waypoints.push([wx, wy]);
    }
    carveCorridor(wx, wy, cols - 3, 1, false);

    // ???????? ???? ???? ?? ???????? ? ??????? ???????
    for (let i = 0; i < 10; i++) {
      const a = pick(waypoints);
      const bx = clamp(a[0] + randi(-10, 10), 2, cols - 3);
      const by = clamp(a[1] + randi(-8, 8), 2, rows - 3);
      carveCorridor(a[0], a[1], bx, a[1], rng() > 0.82);
      carveCorridor(bx, a[1], bx, by, false);
      if (rng() > 0.45) carveRect(clamp(bx - randi(1, 2), 2, cols - 5), clamp(by - randi(1, 2), 2, rows - 5), randi(3, 5), randi(3, 4));
    }

    /* 3) ??????? ? ???????? ???????? (???? ???????????? + ?????? ?????????) */
    const rooms = [];
    const blueprints = [
      { x: 2, y: rows - 7, w: 6, h: 4, kind: 'class' },
      { x: cols - 9, y: rows - 8, w: 6, h: 5, kind: 'office' },
      { x: 2, y: 2, w: 6, h: 4, kind: 'storage' },
      { x: cols - 8, y: 2, w: 5, h: 4, kind: 'lab' },
      { x: Math.floor(cols / 2) - 3, y: Math.floor(rows / 2) - 2, w: 7, h: 5, kind: 'hall' }
    ];
    blueprints.forEach((bp, i) => {
      const jx = randi(-1, 1), jy = randi(-1, 1);
      const room = { x: clamp(bp.x + jx, 2, cols - bp.w - 3), y: clamp(bp.y + jy, 2, rows - bp.h - 3), w: bp.w, h: bp.h, kind: bp.kind };
      rooms.push(room);
      carveRect(room.x, room.y, room.w, room.h);
      const doors = [[room.x + Math.floor(room.w/2), room.y - 1],[room.x + Math.floor(room.w/2), room.y + room.h],[room.x - 1, room.y + Math.floor(room.h/2)],[room.x + room.w, room.y + Math.floor(room.h/2)]];
      const d = doors[i % doors.length];
      if (d[0] > 0 && d[1] > 0 && d[0] < cols-1 && d[1] < rows-1) grid[idx(d[0], d[1])] = 1;
    });
    for (let r = 0; r < 6; r++) {
      const rw = randi(3, 6), rh = randi(3, 5);
      const rx = randi(2, cols - rw - 3), ry = randi(2, rows - rh - 3);
      const room = { x: rx, y: ry, w: rw, h: rh, kind: 'room' };
      rooms.push(room);
      carveRect(room.x, room.y, room.w, room.h);
    }

    /* 3.5) اتاق مخفی پشت درِ قفل‌شده (برای پایان راستین)
       اتاق ۳×۳ را از دیوارها حفر میکنیم و تنها یک سلول درِ قفل‌شده آن را به هزارتو وصل میکند.
       تا زمانی که در باز نشود، سلول در دیوار (.grid = 0) باقی میماند. */
    let secretDoor = null, secretRoom = null;
    {
      const sides = [
        { dx: -1, dy: 1, ox: -2, oy: 1, ix: 0, iy: 1 },
        { dx: 3, dy: 1, ox: 4, oy: 1, ix: 2, iy: 1 },
        { dx: 1, dy: -1, ox: 1, oy: -2, ix: 1, iy: 0 },
        { dx: 1, dy: 3, ox: 1, oy: 4, ix: 1, iy: 2 }
      ];
      const cands = [];
      for (let y = 2; y < rows - 5; y++) {
        for (let x = 2; x < cols - 5; x++) {
          for (const s of sides) {
            const ox = x + s.ox, oy = y + s.oy, dx = x + s.dx, dy = y + s.dy;
            if (ox < 1 || oy < 1 || ox >= cols - 1 || oy >= rows - 1) continue;
            if (dx < 1 || dy < 1 || dx >= cols - 1 || dy >= rows - 1) continue;
            // بیرون در باید کف باشد تا بازیکن به در برسد
            if (grid[idx(ox, oy)] !== 1) continue;
            cands.push({ x, y, s });
          }
        }
      }
      if (cands.length) {
        const c = pick(cands);
        const { x, y, s } = c;
        for (let ry = 0; ry < 3; ry++) {
          for (let rx = 0; rx < 3; rx++) grid[idx(x + rx, y + ry)] = 1;
        }
        const ddx = x + s.dx, ddy = y + s.dy;
        grid[idx(ddx, ddy)] = 0; // در بستهٔ اولیه
        secretDoor = {
          x: ddx, y: ddy, cx: ddx, cy: ddy, open: false,
          rot: Math.atan2(x + s.ix - ddx, y + s.iy - ddy)
        };
        secretRoom = { x, y, w: 3, h: 3, entry: { x: x + s.ix, y: y + s.iy } };
      }
    }

    /* 4) نقطهٔ شروع — نزدیک گوشهٔ پایین-راست */
    let start = { x: 1, y: 1 };
    outer:
    for (let y = rows - 2; y > 0; y--) {
      for (let x = 1; x < cols - 1; x++) {
        if (grid[idx(x, y)] === 1) { start = { x, y }; break outer; }
      }
    }

    const startDist = gridBFS(grid, cols, rows, start.x, start.y);
    const floors = [];
    let maxD = 0;
    for (let y = 1; y < rows - 1; y++) {
      for (let x = 1; x < cols - 1; x++) {
        if (grid[idx(x, y)] !== 1) continue;
        const d = startDist[idx(x, y)];
        if (d < 0) continue;
        floors.push({ x, y, d });
        if (d > maxD) maxD = d;
      }
    }

    /* 5) دروازه و تابلو برق */
    let gateCell = floors[0];
    for (const f of floors) if (f.d > gateCell.d) gateCell = f;
    const gateDist = gridBFS(grid, cols, rows, gateCell.x, gateCell.y);

    let breakerCell = null, bestScore = -1;
    for (const f of floors) {
      if (f.x === gateCell.x && f.y === gateCell.y) continue;
      const dg = gateDist[idx(f.x, f.y)];
      if (dg >= 6 && dg <= 12 && f.d > bestScore) { bestScore = f.d; breakerCell = f; }
    }
    if (!breakerCell) {
      for (const f of floors) {
        const dg = gateDist[idx(f.x, f.y)];
        if (dg >= 4 && dg <= 16) { breakerCell = f; break; }
      }
    }
    if (!breakerCell) breakerCell = floors[floors.length >> 1];

    const taken = new Set();
    const mark = c => taken.add(c.y * cols + c.x);
    mark(start); mark(gateCell); mark(breakerCell);

    const usable = () => floors.filter(f => !taken.has(f.y * cols + f.x));
    const worldPos = c => ({ x: c.x * TILE + TILE / 2, y: c.y * TILE + TILE / 2 });

    const placeMany = (count, minSep, filter) => {
      const out = [];
      let guard = 0;
      while (out.length < count && guard++ < 400) {
        const pool = usable().filter(c =>
          (!filter || filter(c)) &&
          (!taken.has(c.y * cols + c.x)) &&
          out.every(o => dist(o.x, o.y, c.x, c.y) >= minSep)
        );
        if (!pool.length) {
          // شل کردن شرط فاصله
          const loose = usable().filter(c => !filter || filter(c));
          if (!loose.length) break;
          const c = pick(loose);
          out.push(c); mark(c);
          continue;
        }
        const c = pick(pool);
        out.push(c); mark(c);
      }
      return out;
    };

    const farEnough = Math.max(7, maxD * 0.24);
    const candidate = (c) => c.d > farEnough && dist(c.x, c.y, start.x, start.y) > 7;

    /* 6) اشیای اصلی */
    const fuseCells = placeMany(cfg.fuses || 3, 4, candidate);
    const batteryCells = placeMany(cfg.batteries || 3, 3, c => c.d > 5);
    const noteCells = placeMany(cfg.notes || 3, 3, candidate);
    const coinCells = placeMany(6, 2, c => c.d > 4);
    const relicCells = placeMany(cfg.relics != null ? cfg.relics : 2, 4, candidate);
    const stoneCells = placeMany(2, 3, c => c.d > 4);
    const checkpointCells = placeMany(1, 0, c => c.d > maxD * 0.3 && gateDist[idx(c.x, c.y)] > 5);

    const notePool = NOTE_POOLS[cfg.chapterId] || [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
    const shuffledNotes = shuffle(notePool.slice());
    const items = [];
    const addAt = (cell, type, extra) => {
      const p = worldPos(cell);
      items.push({
        type, cx: cell.x, cy: cell.y, x: p.x, y: p.y,
        taken: false, phase: rand(0, TAU), ...extra
      });
    };

    fuseCells.forEach(c => addAt(c, 'fuse'));
    batteryCells.forEach(c => addAt(c, 'battery'));
    noteCells.forEach((c, i) => addAt(c, 'note', { noteIndex: shuffledNotes[i % shuffledNotes.length] }));
    coinCells.forEach(c => addAt(c, 'coin', { amount: randi(8, 26) }));
    stoneCells.forEach(c => addAt(c, 'stone'));
    const relics = ['relic_badge', 'relic_doll', 'relic_letter', 'relic_tape', 'relic_gear', 'relic_key'];
    relicCells.forEach(c => addAt(c, 'relic', { itemId: pick(relics) }));
    /* کلید قفل اتاق مخفی: همیشه در هزارتوی اصلی پیدا می‌شود */
    const secretKeyCell = placeMany(1, 0, c => c.d > 8 && gateDist[idx(c.x, c.y)] > 5)[0];
    if (secretKeyCell) addAt(secretKeyCell, 'relic', { itemId: 'relic_key', secretKey: true });

    /* 7) صندوق‌ها */
    const chestCells = placeMany(cfg.chests || 2, 5, candidate);
    const chestWeights = cfg.final
      ? [['rare', 10], ['epic', 55], ['legendary', 35]]
      : [['common', 55], ['rare', 33], ['epic', 12]];
    const chests = chestCells.map(c => {
      const p = worldPos(c);
      let roll = rng() * 100, type = 'common';
      for (const [t, w] of chestWeights) { roll -= w; if (roll <= 0) { type = t; break; } }
      return { type, x: p.x, y: p.y, cx: c.x, cy: c.y, taken: false, phase: rand(0, TAU) };
    });

    /* 8) نقطه‌ای امن (چراغ مطالعه) */
    const checkpoint = checkpointCells.length ? (() => {
      const c = checkpointCells[0]; const p = worldPos(c);
      return { x: p.x, y: p.y, cx: c.x, cy: c.y, used: false, phase: rand(0, TAU) };
    })() : null;

    /* 9) موجودات */
    const entityCells = placeMany(cfg.enemies || 1, 10, c =>
      c.d > Math.max(10, maxD * 0.42) &&
      gateDist[idx(c.x, c.y)] > 5 &&
      dist(c.x, c.y, start.x, start.y) > 11
    );
    const entities = entityCells.map((c, i) => {
      const p = worldPos(c);
      return { x: p.x, y: p.y, face: rand(0, TAU), variant: i % 3 };
    });

    /* 9.5) مخفی‌گاه‌ها و تله‌ها */
    const wallSideOf = c => {
      if (grid[idx(c.x, c.y - 1)] === 0) return 0;              // دیوار شمال، در رو به جنوب
      if (grid[idx(c.x, c.y + 1)] === 0) return Math.PI;        // دیوار جنوب، در رو به شمال
      if (grid[idx(c.x - 1, c.y)] === 0) return Math.PI / 2;    // دیوار غرب، در رو به شرق
      if (grid[idx(c.x + 1, c.y)] === 0) return -Math.PI / 2;   // دیوار شرق، در رو به غرب
      return rand(0, TAU);
    };
    const hideCells = placeMany(cfg.hides != null ? cfg.hides : 3, 7, c => c.d > 3);
    const hides = hideCells.map(c => {
      const p = worldPos(c);
      return { x: p.x, y: p.y, cx: c.x, cy: c.y, rot: wallSideOf(c), phase: rand(0, TAU) };
    });
    const trapCells = placeMany(cfg.traps != null ? cfg.traps : 3, 6,
      c => c.d > 7 && gateDist[idx(c.x, c.y)] > 4);
    const traps = trapCells.map(c => {
      const p = worldPos(c);
      return { x: p.x, y: p.y, cx: c.x, cy: c.y, rot: wallSideOf(c), armed: true, phase: rand(0, TAU) };
    });

    const lockerCells = placeMany(cfg.lockers != null ? cfg.lockers : 2, 5, c => c.d > 4);
    const lockers = lockerCells.map(c => {
      const p = worldPos(c);
      return { x: p.x, y: p.y, cx: c.x, cy: c.y, rot: wallSideOf(c), looted: false, phase: rand(0, TAU) };
    });

    /* 10) تزئینات و جزئیات محیط */
    const details = new Uint8Array(cols * rows);
    const props = new Array(cols * rows).fill(null);
    for (const f of floors) {
      const h = hash2(f.x, f.y);
      const i = idx(f.x, f.y);
      details[i] = h < 0.05 ? 1 : h < 0.095 ? 2 : h < 0.135 ? 3 : 0;
      if (h > 0.972) props[i] = { type: 'papers', rot: h * TAU };
      else if (h > 0.955) props[i] = { type: 'pipe', rot: (h * 4 | 0) * Math.PI / 2 };
      else if (h > 0.94) props[i] = { type: 'puddle', rot: h * TAU, r: 0.5 + h * 0.3 };
      else if (h > 0.925) props[i] = { type: 'blood', rot: h * TAU };
      else if (h > 0.912) props[i] = { type: 'cable', rot: h * TAU };
    }
    // لکه‌های خون نزدیک دروازه — روایت محیطی
    for (const f of floors) {
      if (gateDist[idx(f.x, f.y)] <= 6 && hash2(f.x + 3, f.y + 9) > 0.72) {
        props[idx(f.x, f.y)] = { type: 'blood', rot: hash2(f.x, f.y + 4) * TAU };
      }
    }

    /* جایزهٔ اتاق مخفی — فقط بعد از باز کردن در قابل برداشتن است */
    let secret = null;
    if (secretRoom) {
      const rc = { x: secretRoom.x + 1, y: secretRoom.y + 1 };
      const p = worldPos(rc);
      secret = {
        door: secretDoor, room: secretRoom,
        x: p.x, y: p.y, cx: rc.x, cy: rc.y,
        itemId: 'relic_tape'
      };
      items.push({
        type: 'relic', cx: rc.x, cy: rc.y, x: p.x, y: p.y,
        itemId: 'relic_tape', secret: true, taken: false, phase: rand(0, TAU)
      });
    }

    /* Shop kiosk near start */
    let shop = null;
    {
      const used = new Set([start.x + ',' + start.y, gateCell.x + ',' + gateCell.y, breakerCell.x + ',' + breakerCell.y]);
      items.forEach(it => used.add(it.cx + ',' + it.cy));
      chests.forEach(c => used.add(c.cx + ',' + c.cy));
      if (checkpoint) used.add(checkpoint.cx + ',' + checkpoint.cy);
      const candidates = floors.filter(f => {
        const d = dist(start.x, start.y, f.x, f.y);
        return d >= 3 && d <= 9 && !used.has(f.x + ',' + f.y);
      });
      const pickCell = candidates.length ? candidates[Math.floor(rand(0, candidates.length))] : (floors.find(f => dist(start.x,start.y,f.x,f.y) >= 2) || start);
      const sp = worldPos(pickCell);
      shop = { x: sp.x, y: sp.y, cx: pickCell.x, cy: pickCell.y, phase: rand(0, TAU), name: 'باجه خرید' };
    }

    return {
      cols, rows, grid, floors, details, props, rooms, seed,
      start, gate: { x: gateCell.x, y: gateCell.y, d: gateCell.d },
      breaker: { x: breakerCell.x, y: breakerCell.y },
      items, chests, checkpoint, entities, hides, traps, lockers, secret, shop,
      maxD, pixelW: cols * TILE, pixelH: rows * TILE,
      cfg
    };
  }

  Z.buildWorld = buildWorld;
  Z.NOTE_POOLS = NOTE_POOLS;
  Z.TILE = TILE;
})(window.ZZ);
