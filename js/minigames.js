/* =========================================================
   زیر زمین — مینیگیمها (نسخهٔ خفن)
   ترکیبی از تمرینهای واکنش + بازیهای آرکید اعتیادآور
   ========================================================= */
'use strict';
(function (Z) {
  const $ = id => document.getElementById(id);
  const esc = Z.U.escapeHTML;
  const fa = Z.U.fa;
  const ico = (name, cls) => (Z.UI && Z.UI.icon ? Z.UI.icon(name, cls) : '');

  let current = null;
  let state = null;
  let interval = null;
  let raf = null;
  let timeouts = [];
  let keyHandler = null;

  const GAMES = [
    { id: 'reaction',  name: 'رفلکس نینجا',      icon: 'bolt',      tone: 'gold',   tag: 'واکنش',   desc: 'صفحه سبز شد؟ بزن! ۵ دور، هرچی سریعتر امتیاز بیشتر. اشتباه = جریمه.', reward: 'تا ۱۲۰ سکه' },
    { id: 'memory',    name: 'حافظهٔ نئون',      icon: 'flashlight',tone: 'teal',   tag: 'حافظه',   desc: 'الگوی نئونی رو حفظ کن و تکرار کن. هر مرحله یک قدم سخت‌تر.', reward: 'تا ۱۴۰ سکه' },
    { id: 'snake',     name: 'مار نئونی',        icon: 'spark',     tone: 'green',  tag: 'آرکید',   desc: 'مار کلاسیک با حال‌وهوای نئونی. غذا بخور، بزرگ شو، رکورد بزن!', reward: 'تا ۱۸۰ سکه' },
    { id: 'g2048',     name: '۲۰۴۸',             icon: 'crown',     tone: 'gold',   tag: 'پازل',    desc: 'کاشی‌ها رو یکی کن تا به ۲۰۴۸ برسی. اعتیادآور و بی‌پایان.', reward: 'تا ۲۲۰ سکه' },
    { id: 'flappy',    name: 'پرش شبح',          icon: 'wave',      tone: 'purple', tag: 'آرکید',   desc: 'با کلیک یا اسپیس از موانع رد شو. ساده ولی دیوونه‌کننده!', reward: 'تا ۱۸۰ سکه' },
    { id: 'aim',       name: 'تیرانداز حرفه‌ای', icon: 'target',    tone: 'red',    tag: 'دقت',     desc: 'هدف‌ها رو سریع بزن، کمبو بگیر و امتیاز رو منفجر کن.', reward: 'تا ۱۶۰ سکه' },
    { id: 'lock',      name: 'قفل‌شکن استاد',    icon: 'key',       tone: 'teal',   tag: 'تمرکز',   desc: 'سنجاق‌ها رو در نقطهٔ طلایی قفل کن. هر دور سریع‌تر از قبل.', reward: 'تا ۱۳۰ سکه' },
    { id: 'whack',     name: 'چکش‌سایه',         icon: 'skull',     tone: 'red',    tag: 'سرعت',    desc: 'سایه‌ها از سوراخ‌ها درمیاد! قبل از فرار بزنشون.', reward: 'تا ۱۵۰ سکه' },
    { id: 'code',      name: 'کدشکن',            icon: 'lock',      tone: 'purple', tag: 'منطق',    desc: 'کد ۴رقمی مخفی رو حدس بزن. هر حدس سرنخ می‌ده — مثل Mastermind.', reward: 'تا ۱۸۰ سکه' }
  ];

  function bestOf(id) { return Number((Z.data.minigames || {})[id]) || 0; }
  function setBest(id, score) {
    if (!Z.data.minigames) Z.data.minigames = {};
    if (score > (Z.data.minigames[id] || 0)) { Z.data.minigames[id] = score; Z.persist(); }
  }
  function sfx(name) { try { if (Z.Audio && Z.Audio[name]) Z.Audio[name](); } catch (e) { } }
  function later(fn, ms) { const t = setTimeout(() => { timeouts = timeouts.filter(x => x !== t); fn(); }, ms); timeouts.push(t); return t; }
  function clearTimers() {
    if (interval) { clearInterval(interval); interval = null; }
    if (raf) { cancelAnimationFrame(raf); raf = null; }
    timeouts.forEach(t => clearTimeout(t)); timeouts = [];
    if (keyHandler) { document.removeEventListener('keydown', keyHandler, true); keyHandler = null; }
  }
  function stop() { if (state && state.holes) state.holes.forEach(h=>{ if(h.timer){clearTimeout(h.timer); h.timer=null;} }); clearTimers(); current = null; state = null; }
  function rand(min, max) { return Math.floor(Math.random() * (max - min + 1)) + min; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function shuffle(arr) { for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1));[arr[i], arr[j]] = [arr[j], arr[i]]; } return arr; }

  function open(id) {
    if (!GAMES.some(g => g.id === id)) return;
    if (Z.Online && Z.Online.isOwner && Z.Online.isOwner()) {
      if (Z.UI) Z.UI.toast({ msg: 'حساب مالک فقط برای مدیریت است؛ مینیگیمها را با حساب بازیکن انجام بده.', type: 'danger' });
      return;
    }
    if (Z.Engine && Z.Engine.isActive && Z.Engine.isActive()) {
      if (Z.UI) Z.UI.toast({ msg: 'اول بازی اصلی را ترک کن.', type: 'danger' });
      return;
    }
    stop(); current = id; state = { phase: 'intro' }; render();
  }

  function shell(title, body, foot) {
    const root = $('modalRoot'), card = $('modalCard');
    if (!root || !card) return;
    card.className = 'modal-card wide mini-card';
    card.innerHTML = `<div class="modal-head"><div><h2>${esc(title)}</h2><p>مینیگیم آرکید — سکه واقعی، رکورد واقعی</p></div>
      <button class="modal-close" data-mini="close" aria-label="بستن">${ico('close')}</button></div>
      <div class="mini-stage">${body}</div>${foot || ''}`;
    root.hidden = false;
  }

  function intro(title, iconName, tone, text, extra) {
    shell(title, `<div class="mini-intro">
      <div class="mini-big-icon ${tone || ''}">${ico(iconName)}</div>
      <p>${text}</p>
      ${extra ? `<p class="muted small">${extra}</p>` : ''}
      <p class="muted small">بهترین رکورد: <b class="gold-text">${fa(bestOf(current))}</b></p>
      <div class="btn-row"><button class="btn primary" data-mini="${current}-start">بزن بریم ${ico('play')}</button></div>
    </div>`);
  }
  function scoreRow(items) {
    return `<div class="mini-score-row">${items.map(x => `<span>${x[0]}: <b>${fa(x[1])}</b></span>`).join('')}</div>`;
  }
  function render() {
    if (!current) return;
    const map = { reaction: renderReaction, memory: renderMemory, snake: renderSnake, g2048: render2048, flappy: renderFlappy, aim: renderAim, lock: renderLock, whack: renderWhack, code: renderCode };
    if (map[current]) map[current]();
  }
  function finish(score, rate, title, sub) {
    clearTimers();
    score = Math.max(0, Math.round(score));
    setBest(current, score);
    const coins = score > 0 ? Math.max(1, Math.round(score * rate)) : 0;
    if (coins > 0) Z.addCoins(coins, { track: true });
    if (coins > 0) sfx('purchase'); else sfx('error');
    state = { phase: 'result', score, coins };
    shell('پایان بازی', `<div class="mini-result">
      <div class="mini-result-orb ${coins > 0 ? '' : 'dim'}">${ico(coins > 0 ? 'trophy' : 'skull')}</div>
      <h3>${esc(title || 'تموم شد!')}</h3>
      ${sub ? `<p class="muted">${esc(sub)}</p>` : ''}
      <div class="mini-result-stats">
        <div class="mini-result-stat"><span>امتیاز</span><b>${fa(score)}</b></div>
        <div class="mini-result-stat gold"><span>سکه</span><b>${fa(coins)}</b></div>
        <div class="mini-result-stat"><span>رکورد</span><b>${fa(bestOf(current))}</b></div>
      </div>
      <div class="btn-row"><button class="btn primary" data-mini="replay">${ico('refresh')} دوباره</button><button class="btn ghost" data-mini="menu">منوی مینیگیم</button></div>
    </div>`);
    if (Z.UI) Z.UI.toast({ msg: `${title || 'پایان!'} — ${fa(score)} امتیاز، ${fa(coins)} سکه`, type: coins > 0 ? 'gold' : 'danger' });
  }

  /* 1) REACTION */
  function reactionStart() { state = { phase: 'wait', round: 0, total: 0, times: [], at: 0 }; render(); reactionNext(); }
  function reactionNext() {
    if (!state || state.round >= 5) {
      const avg = state.times.length ? Math.round(state.times.reduce((a, b) => a + b, 0) / state.times.length) : 999;
      const bonus = Math.max(0, 500 - avg);
      return finish(state.total + bonus, 0.12, avg < 260 ? 'رفلکس ماشین! ⚡' : avg < 380 ? 'رفلکس خوب!' : 'بد نبود!', `میانگین واکنش: ${fa(avg)} میلی‌ثانیه`);
    }
    state.round++; state.phase = 'wait'; render();
    later(() => { if (!state || state.phase !== 'wait') return; state.phase = 'go'; state.at = performance.now(); render(); sfx('fuse'); }, rand(900, 2600));
  }
  function renderReaction() {
    const s = state;
    if (s.phase === 'intro') return intro('رفلکس نینجا', 'bolt', 'gold', 'وقتی صفحه <b style="color:#7dffb0">سبز</b> شد، سریع کلیک کن (یا Space). ۵ دور — هرچی سریعتر، امتیاز بیشتر.', 'اگه زود بزنی یه دور می‌سوزی!');
    const go = s.phase === 'go';
    const last = s.times.length ? s.times[s.times.length - 1] : null;
    shell('رفلکس نینجا', `<div class="reaction-pad ${s.phase === 'wait' ? 'wait' : ''} ${go ? 'go' : ''} ${s.phase === 'early' ? 'early' : ''}" data-mini="reaction-hit">
      <div class="reaction-inner">
        <span class="reaction-big">${go ? '⚡ بزن!' : s.phase === 'wait' ? '… صبر کن' : s.phase === 'early' ? 'خیلی زود!' : 'آماده شو'}</span>
        <span class="reaction-sub">${go ? 'همین الان!' : s.phase === 'wait' ? 'هنوز سبز نشده' : ''}</span>
        ${last != null ? `<span class="reaction-last">آخرین: ${fa(last)}ms</span>` : ''}
      </div>
    </div>
    ${scoreRow([['دور', s.round + ' / ۵'], ['امتیاز', s.total], ['میانگین', s.times.length ? Math.round(s.times.reduce((a, b) => a + b, 0) / s.times.length) + 'ms' : '—']])}`);
  }
  function reactionHit() {
    const s = state; if (!s) return;
    if (s.phase === 'wait') { clearTimers(); s.phase = 'early'; sfx('error'); render(); later(() => { if (state === s) reactionNext(); }, 700); return; }
    if (s.phase !== 'go') return;
    const ms = Math.round(performance.now() - s.at);
    s.times.push(ms);
    s.total += Math.max(10, Math.round(320 - ms * 0.6));
    s.phase = 'flash'; sfx('coin'); render();
    later(() => { if (state === s) reactionNext(); }, 450);
  }

  /* 2) MEMORY */
  function memoryStart() { state = { phase: 'show', level: 1, score: 0, seq: [], lit: -1, input: [] }; memoryNext(); }
  function memoryNext() {
    const s = state; const len = 2 + s.level;
    s.seq = Array.from({ length: len }, () => rand(0, 8));
    s.input = []; s.lit = -1; s.phase = 'show'; render();
    let k = 0;
    const step = () => {
      if (!state || state.phase !== 'show') return;
      if (k >= s.seq.length) { s.lit = -1; s.phase = 'input'; render(); return; }
      s.lit = s.seq[k++]; render(); sfx('fuse');
      later(() => { if (!state || state.phase !== 'show') return; s.lit = -1; render(); later(step, 180); }, 420);
    };
    later(step, 450);
  }
  function renderMemory() {
    const s = state;
    if (s.phase === 'intro') return intro('حافظهٔ نئون', 'flashlight', 'teal', 'الگو روشن میشه — دقیقاً همون ترتیب رو تکرار کن. ۶ مرحله، هر بار سخت‌تر.', 'غلط بزنی همون‌جا تمومه!');
    const show = s.phase === 'show';
    shell('حافظهٔ نئون', `<p class="muted small center">${show ? 'نگاه کن…' : `نوبت توئه! (${fa(s.input.length)} / ${fa(s.seq.length)})`}</p>
      <div class="memory-grid neo">${[0,1,2,3,4,5,6,7,8].map(i => `<button class="fuse-tile ${s.lit === i ? 'lit' : ''} ${s.input[s.input.length-1] === i && !show ? 'picked' : ''}" data-mini="memory-pick" data-i="${i}"><span class="fuse-dot"></span></button>`).join('')}</div>
      ${scoreRow([['مرحله', s.level + ' / ۶'], ['امتیاز', s.score], ['بهترین', bestOf('memory')]])}`);
  }
  function memoryPick(i) {
    const s = state; if (!s || s.phase !== 'input') return;
    s.input.push(i);
    const pos = s.input.length - 1;
    if (s.seq[pos] !== i) { sfx('error'); return finish(s.score, 0.45, 'اشتباه شد!', `تا مرحلهٔ ${fa(s.level)} اومدی.`); }
    sfx('coin'); render();
    if (s.input.length === s.seq.length) {
      s.score += s.level * 25;
      if (s.level >= 6) return finish(s.score, 0.45, 'حافظهٔ فولادی! 🧠');
      s.level++; later(memoryNext, 550);
    }
  }

  /* 3) SNAKE */
  function snakeStart() {
    const size = 18, cells = 20;
    state = { phase: 'play', size, cells, dir: { x: 1, y: 0 }, next: { x: 1, y: 0 }, snake: [{ x: 8, y: 10 }, { x: 7, y: 10 }, { x: 6, y: 10 }], food: { x: 14, y: 10 }, score: 0, over: false, tick: 130 };
    snakePlaceFood(); render(); snakeBindKeys();
    interval = setInterval(snakeStep, state.tick);
  }
  function snakePlaceFood() {
    const s = state; let p;
    do { p = { x: rand(0, s.cells - 1), y: rand(0, s.cells - 1) }; } while (s.snake.some(n => n.x === p.x && n.y === p.y));
    s.food = p;
  }
  function snakeBindKeys() {
    keyHandler = (e) => {
      if (!state || current !== 'snake') return;
      const k = e.key.toLowerCase();
      const map = { arrowup: {x:0,y:-1}, w: {x:0,y:-1}, arrowdown: {x:0,y:1}, s: {x:0,y:1}, arrowleft: {x:-1,y:0}, a: {x:-1,y:0}, arrowright: {x:1,y:0}, d: {x:1,y:0} };
      if (map[k]) { e.preventDefault(); e.stopImmediatePropagation(); const nd = map[k]; if (nd.x !== -state.dir.x || nd.y !== -state.dir.y) state.next = nd; }
    };
    document.addEventListener('keydown', keyHandler, true);
  }
  function snakeStep() {
    const s = state; if (!s || s.over) return;
    s.dir = s.next;
    const head = { x: s.snake[0].x + s.dir.x, y: s.snake[0].y + s.dir.y };
    if (head.x < 0 || head.y < 0 || head.x >= s.cells || head.y >= s.cells || s.snake.some(n => n.x === head.x && n.y === head.y)) {
      s.over = true; clearTimers(); sfx('error');
      return finish(s.score * 10, 0.6, s.score > 12 ? 'مار اسطوره‌ای! 🐍' : 'مار خورد به دیوار!', `طول مار: ${fa(s.snake.length)} | غذا: ${fa(s.score)}`);
    }
    s.snake.unshift(head);
    if (head.x === s.food.x && head.y === s.food.y) { s.score++; sfx('coin'); snakePlaceFood(); if (s.score % 4 === 0 && s.tick > 65) { clearInterval(interval); s.tick -= 8; interval = setInterval(snakeStep, s.tick); } }
    else s.snake.pop();
    drawSnake();
  }
  function renderSnake() {
    const s = state;
    if (s.phase === 'intro') return intro('مار نئونی', 'spark', 'green', 'با فلش‌ها یا WASD مار رو حرکت بده. غذا بخور، بزرگ شو، ولی به دیوار و خودت نخور!', 'روی موبایل از دکمه‌های زیر استفاده کن.');
    shell('مار نئونی', `<div class="snake-wrap">
      <canvas id="snakeCanvas" class="snake-canvas" width="400" height="400"></canvas>
      <div class="snake-touch">
        <span></span><button class="btn ghost sm" data-mini="snake-dir" data-dir="up">▲</button><span></span>
        <button class="btn ghost sm" data-mini="snake-dir" data-dir="left">◄</button>
        <button class="btn ghost sm" data-mini="snake-dir" data-dir="down">▼</button>
        <button class="btn ghost sm" data-mini="snake-dir" data-dir="right">►</button>
      </div>
    </div>${scoreRow([['امتیاز', s.score], ['طول', s.snake.length], ['بهترین', bestOf('snake')]])}`);
    later(drawSnake, 0);
  }
  function drawSnake() {
    const s = state; if (!s) return;
    const c = $('snakeCanvas'); if (!c) return;
    const ctx = c.getContext('2d'); const cell = c.width / s.cells;
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.fillStyle = '#07140f'; ctx.fillRect(0, 0, c.width, c.height);
    // grid
    ctx.strokeStyle = 'rgba(111,224,192,0.06)'; ctx.lineWidth = 1;
    for (let i = 0; i <= s.cells; i++) { ctx.beginPath(); ctx.moveTo(i * cell, 0); ctx.lineTo(i * cell, c.height); ctx.stroke(); ctx.beginPath(); ctx.moveTo(0, i * cell); ctx.lineTo(c.width, i * cell); ctx.stroke(); }
    // food
    const fx = s.food.x * cell + cell / 2, fy = s.food.y * cell + cell / 2;
    ctx.shadowColor = '#ffcc66'; ctx.shadowBlur = 18; ctx.fillStyle = '#ffd36a';
    ctx.beginPath(); ctx.arc(fx, fy, cell * 0.35, 0, Math.PI * 2); ctx.fill();
    // snake
    s.snake.forEach((n, i) => {
      const t = i / Math.max(1, s.snake.length - 1);
      ctx.shadowColor = '#6fe0c0'; ctx.shadowBlur = i === 0 ? 20 : 8;
      ctx.fillStyle = i === 0 ? '#b8ffe6' : `rgba(111,224,192,${0.95 - t * 0.55})`;
      const r = i === 0 ? 6 : 4;
      roundRect(ctx, n.x * cell + 2, n.y * cell + 2, cell - 4, cell - 4, r); ctx.fill();
    });
    ctx.shadowBlur = 0;
    // score overlay
    ctx.fillStyle = 'rgba(232,247,241,0.85)'; ctx.font = 'bold 14px Vazirmatn, sans-serif'; ctx.textAlign = 'left'; ctx.fillText('امتیاز: ' + fa(s.score), 10, 20);
  }
  function roundRect(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x+r,y); ctx.arcTo(x+w,y,x+w,y+h,r); ctx.arcTo(x+w,y+h,x,y+h,r); ctx.arcTo(x,y+h,x,y,r); ctx.arcTo(x,y,x+w,y,r); ctx.closePath(); }
  function snakeDir(dir) {
    if (!state || current !== 'snake') return;
    const map = { up:{x:0,y:-1}, down:{x:0,y:1}, left:{x:-1,y:0}, right:{x:1,y:0} };
    const nd = map[dir]; if (!nd) return;
    if (nd.x !== -state.dir.x || nd.y !== -state.dir.y) state.next = nd;
  }

  /* 4) 2048 */
  function g2048Start() {
    state = { phase: 'play', grid: Array.from({ length: 4 }, () => [0,0,0,0]), score: 0, won: false, over: false };
    addTile(); addTile(); render(); g2048BindKeys();
  }
  function addTile() {
    const s = state; const empty = [];
    for (let y=0;y<4;y++) for (let x=0;x<4;x++) if (!s.grid[y][x]) empty.push({x,y});
    if (!empty.length) return;
    const p = empty[rand(0, empty.length-1)];
    s.grid[p.y][p.x] = Math.random() < 0.9 ? 2 : 4;
  }
  function slideRow(row) {
    let arr = row.filter(v => v);
    let gained = 0;
    for (let i=0;i<arr.length-1;i++) {
      if (arr[i] === arr[i+1]) { arr[i] *= 2; gained += arr[i]; arr[i+1] = 0; }
    }
    arr = arr.filter(v => v);
    while (arr.length < 4) arr.push(0);
    return { row: arr, gained };
  }
  function rotateGrid(g) { // clockwise
    const n = g.map(r => r.slice());
    const res = Array.from({length:4},()=>[0,0,0,0]);
    for (let y=0;y<4;y++) for (let x=0;x<4;x++) res[x][3-y]=n[y][x];
    return res;
  }
  function move2048(dir) {
    const s = state; if (!s || s.over) return;
    let g = s.grid.map(r => r.slice());
    let rot = 0;
    if (dir === 'up') rot = 1; else if (dir === 'right') rot = 2; else if (dir === 'down') rot = 3;
    for (let i=0;i<rot;i++) g = rotateGrid(g);
    let moved = false, gained = 0;
    for (let y=0;y<4;y++) { const before = g[y].join(','); const out = slideRow(g[y]); g[y]=out.row; gained+=out.gained; if (g[y].join(',') !== before) moved = true; }
    for (let i=0;i<(4-rot)%4;i++) g = rotateGrid(g);
    if (!moved) return;
    s.grid = g; s.score += gained;
    if (!s.won && g.flat().some(v => v >= 2048)) { s.won = true; sfx('win'); if (Z.UI) Z.UI.toast({ msg: 'به ۲۰۴۸ رسیدی! می‌تونی ادامه بدی.', type: 'gold' }); }
    addTile(); sfx('coin');
    if (!canMove2048()) { s.over = true; render(); clearTimers(); later(() => finish(s.score, 0.4, s.won ? '۲۰۴۸ رو فتح کردی! 👑' : 'صفحه پر شد!', `امتیاز: ${fa(s.score)}`), 500); return; }
    render();
  }
  function canMove2048() {
    const g = state.grid;
    for (let y=0;y<4;y++) for (let x=0;x<4;x++) {
      if (g[y][x] === 0) return true;
      if (x < 3 && g[y][x] === g[y][x+1]) return true;
      if (y < 3 && g[y][x] === g[y+1][x]) return true;
    }
    return false;
  }
  function g2048BindKeys() {
    keyHandler = (e) => {
      if (!state || current !== 'g2048') return;
      const map = { arrowleft:'left', a:'left', arrowright:'right', d:'right', arrowup:'up', w:'up', arrowdown:'down', s:'down' };
      const dir = map[e.key.toLowerCase()]; if (!dir) return;
      e.preventDefault(); e.stopImmediatePropagation(); move2048(dir);
    };
    document.addEventListener('keydown', keyHandler, true);
  }
  function tileClass(v) { if (!v) return 't0'; if (v <= 4) return 't2'; if (v <= 16) return 't8'; if (v <= 64) return 't64'; if (v <= 256) return 't256'; return 't1024'; }
  function render2048() {
    const s = state;
    if (s.phase === 'intro') return intro('۲۰۴۸', 'crown', 'gold', 'با فلش‌ها (یا دکمه‌ها) کاشی‌ها رو حرکت بده. کاشی‌های مساوی یکی میشن. به ۲۰۴۸ برس!', 'هرچی جلوتر بری سکه بیشتر.');
    shell('۲۰۴۸', `<div class="g2048-wrap">
      <div class="g2048-grid">${s.grid.flat().map((v, i) => `<div class="g2048-tile ${tileClass(v)}">${v ? fa(v) : ''}</div>`).join('')}</div>
      <div class="snake-touch g2048-touch">
        <span></span><button class="btn ghost sm" data-mini="2048-dir" data-dir="up">▲</button><span></span>
        <button class="btn ghost sm" data-mini="2048-dir" data-dir="left">◄</button>
        <button class="btn ghost sm" data-mini="2048-dir" data-dir="down">▼</button>
        <button class="btn ghost sm" data-mini="2048-dir" data-dir="right">►</button>
      </div>
    </div>${scoreRow([['امتیاز', s.score], ['بزرگ‌ترین کاشی', Math.max(...s.grid.flat())], ['بهترین', bestOf('g2048')]])}`);
  }

  /* 5) FLAPPY */
  function flappyStart() {
    state = { phase: 'play', y: 200, vy: 0, pipes: [], score: 0, over: false, t: 0, started: false };
    render(); flappyBind();
    raf = requestAnimationFrame(flappyLoop);
  }
  function flappyBind() {
    keyHandler = (e) => { if (current !== 'flappy' || !state) return; if (e.code === 'Space' || e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') { e.preventDefault(); e.stopImmediatePropagation(); flappyJump(); } };
    document.addEventListener('keydown', keyHandler, true);
  }
  function flappyJump() {
    const s = state; if (!s || s.over) return;
    s.started = true; s.vy = -6.8; sfx('stone');
  }
  function flappyLoop() {
    const s = state; if (!s || s.over || current !== 'flappy') return;
    const c = $('flappyCanvas'); if (!c) { raf = requestAnimationFrame(flappyLoop); return; }
    const ctx = c.getContext('2d'); const W=c.width, H=c.height;
    if (s.started) {
      s.t++;
      s.vy += 0.42; s.y += s.vy;
      if (s.t % 90 === 0) {
        const gap = 130; const top = rand(50, H - gap - 90);
        s.pipes.push({ x: W + 40, top, gap, passed: false });
      }
      s.pipes.forEach(p => p.x -= 2.6);
      if (s.pipes.length && s.pipes[0].x < -80) s.pipes.shift();
      // collisions
      const px = 90, py = s.y, pr = 14;
      if (py < -10 || py > H + 10) return flappyDie();
      for (const p of s.pipes) {
        if (px + pr > p.x && px - pr < p.x + 60) {
          if (py - pr < p.top || py + pr > p.top + p.gap) return flappyDie();
        }
        if (!p.passed && p.x + 60 < px) { p.passed = true; s.score++; sfx('coin'); }
      }
    }
    // draw
    ctx.clearRect(0,0,W,H);
    const g = ctx.createLinearGradient(0,0,0,H); g.addColorStop(0,'#0a1a2a'); g.addColorStop(1,'#142820'); ctx.fillStyle=g; ctx.fillRect(0,0,W,H);
    // stars
    ctx.fillStyle='rgba(255,255,255,0.25)'; for(let i=0;i<30;i++){ ctx.fillRect((i*97)%W,(i*53)% (H-60),2,2); }
    // pipes
    s.pipes.forEach(p => {
      ctx.fillStyle = '#1f5a44'; ctx.strokeStyle = '#6fe0c0'; ctx.lineWidth = 2;
      ctx.fillRect(p.x, 0, 60, p.top); ctx.strokeRect(p.x, 0, 60, p.top);
      ctx.fillRect(p.x, p.top + p.gap, 60, H - (p.top + p.gap)); ctx.strokeRect(p.x, p.top + p.gap, 60, H - (p.top + p.gap));
      ctx.fillStyle = '#2a7a5a'; ctx.fillRect(p.x-4, p.top-14, 68, 14); ctx.fillRect(p.x-4, p.top + p.gap, 68, 14);
    });
    // ground line
    ctx.fillStyle = '#123b2d'; ctx.fillRect(0,H-18,W,18);
    // player (ghost)
    ctx.save(); ctx.translate(90, s.y); ctx.rotate(clamp(s.vy*0.05, -0.5, 0.6));
    ctx.shadowColor='#c08bff'; ctx.shadowBlur=18; ctx.fillStyle='#d6b0ff';
    ctx.beginPath(); ctx.arc(0,0,14,Math.PI,0); ctx.lineTo(14,14); ctx.lineTo(7,9); ctx.lineTo(0,14); ctx.lineTo(-7,9); ctx.lineTo(-14,14); ctx.closePath(); ctx.fill();
    ctx.shadowBlur=0; ctx.fillStyle='#1a1030'; ctx.beginPath(); ctx.arc(-4,-2,3,0,Math.PI*2); ctx.arc(5,-2,3,0,Math.PI*2); ctx.fill();
    ctx.restore();
    // score
    ctx.fillStyle='#f4e6a1'; ctx.font='bold 28px Vazirmatn, sans-serif'; ctx.textAlign='center'; ctx.fillText(fa(s.score), W/2, 44);
    if (!s.started) { ctx.fillStyle='rgba(232,247,241,0.85)'; ctx.font='16px Vazirmatn, sans-serif'; ctx.fillText('کلیک یا اسپیس برای شروع', W/2, H/2 + 40); }
    raf = requestAnimationFrame(flappyLoop);
  }
  function flappyDie() {
    const s = state; if (!s || s.over) return; s.over = true; clearTimers(); sfx('error');
    const msg = s.score >= 15 ? 'روح افسانه‌ای! 👻' : s.score >= 7 ? 'پرواز خوب!' : 'سقوط کردی!';
    finish(s.score * 12, 0.8, msg, `از ${fa(s.score)} مانع رد شدی.`);
  }
  function renderFlappy() {
    const s = state;
    if (s.phase === 'intro') return intro('پرش شبح', 'wave', 'purple', 'روی صفحه کلیک کن یا Space بزن تا شبح بپره. از بین لوله‌ها رد شو!', 'هر مانع = ۱۲ امتیاز. یه اشتباه = پایان.');
    shell('پرش شبح', `<div class="flappy-wrap" data-mini="flappy-jump">
      <canvas id="flappyCanvas" class="flappy-canvas" width="520" height="420"></canvas>
    </div>
    <p class="muted small center">کلیک / لمس / Space = پرش</p>
    ${scoreRow([['امتیاز', s.score], ['بهترین', bestOf('flappy')]])}`);
  }

  /* 6) AIM */
  function aimStart() {
    state = { phase: 'play', score: 0, hits: 0, misses: 0, combo: 0, bestCombo: 0, left: 30, targets: [] };
    for (let i=0;i<3;i++) spawnTarget();
    render();
    interval = setInterval(() => {
      const s = state; if (!s || s.phase !== 'play') return;
      s.left -= 0.1;
      // drift targets
      s.targets.forEach(t => { t.x += t.vx; t.y += t.vy; t.life -= 0.1; if (t.x < 8 || t.x > 92) t.vx *= -1; if (t.y < 10 || t.y > 88) t.vy *= -1; });
      // remove expired and respawn
      const before = s.targets.length;
      s.targets = s.targets.filter(t => t.life > 0);
      while (s.targets.length < (s.left > 10 ? 3 : 4)) spawnTarget();
      if (s.left <= 0) { clearTimers(); return finish(s.score, 0.5, s.score > 500 ? 'تیرانداز افسانه‌ای! 🎯' : 'زمان تموم!', `ضربه: ${fa(s.hits)} | خطا: ${fa(s.misses)} | بهترین کمبو: ${fa(s.bestCombo)}`); }
      // lightweight HUD update
      const hud = $('aimHud'); if (hud) hud.innerHTML = aimHud();
      // move target elements
      s.targets.forEach((t, i) => { const el = document.querySelector(`.aim-dot[data-i="${i}"]`); if (el) { el.style.left = t.x+'%'; el.style.top = t.y+'%'; el.style.transform = `translate(-50%,-50%) scale(${0.8 + t.life/8})`; } });
    }, 100);
  }
  function spawnTarget() {
    const s = state; const r = Math.random();
    s.targets.push({ x: rand(10,90), y: rand(15,82), vx: (Math.random()-0.5)* (s.score>200?1.4:0.7), vy: (Math.random()-0.5)*(s.score>200?1.2:0.6), life: 2.8 + Math.random()*1.6, kind: r>0.85?'gold':(r>0.7?'skull':'target') });
  }
  function aimHud() { const s=state; return scoreRow([['زمان', Math.ceil(s.left)+'s'], ['امتیاز', s.score], ['کمبو', 'x'+s.combo]]); }
  function renderAim() {
    const s = state;
    if (s.phase === 'intro') return intro('تیرانداز حرفه‌ای', 'target', 'red', '۳۰ ثانیه وقت داری. هدف‌ها رو بزن، کمبو بساز. هدف طلایی امتیاز ۳برابری داره!', 'خطا کمبو رو می‌شکنه.');
    shell('تیرانداز حرفه‌ای', `<div class="target-field aim-field" data-mini="aim-miss">
      ${s.targets.map((t,i)=>`<button class="target-dot aim-dot kind-${t.kind}" data-mini="aim-hit" data-i="${i}" style="left:${t.x}%;top:${t.y}%">${ico(t.kind === 'gold' ? 'coin' : t.kind === 'skull' ? 'skull' : 'target')}</button>`).join('')}
      <div class="aim-crosshair">${ico('crosshair')}</div>
    </div><div id="aimHud">${aimHud()}</div>`);
  }
  function aimHit(i) {
    const s = state; if (!s || s.phase !== 'play') return;
    const t = s.targets[i]; if (!t) return;
    s.hits++; s.combo++; s.bestCombo = Math.max(s.bestCombo, s.combo);
    const base = t.kind === 'gold' ? 60 : t.kind === 'skull' ? 35 : 20;
    s.score += base + Math.min(s.combo, 10) * 3;
    sfx(t.kind === 'gold' ? 'coin' : 'stone');
    s.targets.splice(i, 1); spawnTarget();
    // rebuild targets
    const field = document.querySelector('.aim-field');
    if (field) {
      field.querySelectorAll('.aim-dot').forEach(n=>n.remove());
      s.targets.forEach((tt, idx) => {
        const b = document.createElement('button');
        b.className = `target-dot aim-dot kind-${tt.kind}`; b.dataset.mini='aim-hit'; b.dataset.i = idx;
        b.style.left = tt.x+'%'; b.style.top = tt.y+'%'; b.innerHTML = ico(tt.kind==='gold'?'coin':tt.kind==='skull'?'skull':'target');
        field.appendChild(b);
      });
    }
    const hud = $('aimHud'); if (hud) hud.innerHTML = aimHud();
  }
  function aimMiss(e) {
    const s = state; if (!s || s.phase !== 'play') return;
    if (e.target.closest('[data-mini="aim-hit"]')) return;
    s.misses++; s.combo = 0;
    const hud = $('aimHud'); if (hud) hud.innerHTML = aimHud();
  }
  /* 7) LOCKPICK */
  function lockStart() { state = { phase: 'play', pin: 1, total: 4, score: 0, pos: 0, dir: 1, zone: 50, zoneSize: 16, speed: 2.2 }; render(); lockLoop(); }
  function lockLoop() {
    clearTimers();
    interval = setInterval(() => {
      const s = state; if (!s || s.phase !== 'play') return;
      s.pos += s.speed * s.dir;
      if (s.pos >= 100) { s.pos = 100; s.dir = -1; }
      if (s.pos <= 0) { s.pos = 0; s.dir = 1; }
      const m = document.querySelector('.lock-marker'); if (m) m.style.left = s.pos + '%';
    }, 22);
  }
  function renderLock() {
    const s = state;
    if (s.phase === 'intro') return intro('قفل‌شکن استاد', 'key', 'teal', 'نشانگر حرکت می‌کنه. وقتی دقیقاً روی ناحیهٔ طلایی بود کلیک کن (یا Space) تا سنجاق قفل بشه.', '۴ سنجاق — هر کدوم سریع‌تر از قبلی.');
    shell('قفل‌شکن استاد', `<div class="lock-visual">
      <div class="lock-shackle ${s.pin > s.total ? 'open' : ''}">${ico('lock')}</div>
      <div class="lock-pins">${[1,2,3,4].map(i => `<div class="lock-pin ${i < s.pin ? 'done' : ''} ${i === s.pin ? 'active' : ''}">
        <span>سنجاق ${fa(i)}</span>
        <div class="lock-track"><div class="lock-zone" style="left:${s.zone - s.zoneSize/2}%;width:${s.zoneSize}%"></div>${i===s.pin?`<div class="lock-marker" style="left:${s.pos}%"></div>`:''}</div>
        <span class="lock-pin-state">${i < s.pin ? '✓' : i === s.pin ? '●' : '○'}</span>
      </div>`).join('')}</div>
      <button class="btn primary wide lock-hit" data-mini="lock-hit">${ico('key')} قفل کن!</button>
    </div>${scoreRow([['سنجاق', Math.min(s.pin, s.total) + ' / ' + s.total], ['امتیاز', s.score], ['بهترین', bestOf('lock')]])}`);
  }
  function lockHit() {
    const s = state; if (!s || s.phase !== 'play') return;
    const half = s.zoneSize / 2;
    if (Math.abs(s.pos - s.zone) <= half) {
      sfx('pickup'); s.score += 30 + s.pin * 10;
      s.pin++;
      if (s.pin > s.total) { clearTimers(); return finish(s.score, 0.7, 'قفل باز شد! 🔓', 'هر ۴ سنجاق رو عالی زدی.'); }
      s.speed += 0.55; s.zoneSize = Math.max(9, s.zoneSize - 1.5); s.zone = rand(20, 80); s.pos = 0; s.dir = 1;
      render(); lockLoop();
    } else {
      sfx('error'); clearTimers(); finish(s.score, 0.7, 'سنجاق شکست! 🔒', `تا سنجاق ${fa(s.pin)} رسیدی.`);
    }
  }

  /* 8) WHACK */
  function whackStart() {
    state = { phase: 'play', score: 0, hits: 0, misses: 0, left: 30, holes: Array.from({length:9},()=>({up:false, kind:'skull', timer:null})), spawnMs: 900 };
    render();
    interval = setInterval(() => {
      const s = state; if (!s || s.phase !== 'play') return;
      s.left -= 0.1;
      const hud = $('whackHud'); if (hud) hud.innerHTML = whackHud();
      if (s.left <= 0) { clearTimers(); s.holes.forEach(h=>{ if(h.timer) clearTimeout(h.timer); h.up=false; }); return finish(s.score, 0.55, s.hits >= 18 ? 'چکش افسانه‌ای! 🔨' : 'وقت تموم!', `ضربه: ${fa(s.hits)} | از دست رفته: ${fa(s.misses)}`); }
    }, 100);
    whackSchedule();
  }
  function whackHud() { const s=state; return scoreRow([['زمان', Math.ceil(s.left)+'s'], ['امتیاز', s.score], ['ضربه', s.hits]]); }
  function whackSchedule() {
    const s = state; if (!s || s.phase !== 'play') return;
    const delay = Math.max(350, s.spawnMs - s.hits * 15);
    later(() => {
      if (!state || state.phase !== 'play') return;
      const empties = s.holes.map((h,i)=>!h.up?i:-1).filter(i=>i>=0);
      if (empties.length) {
        const i = empties[rand(0, empties.length-1)];
        const h = s.holes[i];
        h.up = true; h.kind = Math.random() > 0.82 ? 'coin' : 'skull';
        const el = document.querySelector(`.whack-hole[data-i="${i}"]`);
        if (el) { el.classList.add('up'); el.classList.toggle('gold', h.kind==='coin'); el.querySelector('.whack-face').innerHTML = ico(h.kind==='coin'?'coin':'skull'); }
        h.timer = setTimeout(() => { if (!h.up) return; h.up=false; s.misses++; const el2=document.querySelector(`.whack-hole[data-i="${i}"]`); if (el2) el2.classList.remove('up','gold'); }, rand(700, 1300));
      }
      whackSchedule();
    }, delay);
  }
  function renderWhack() {
    const s = state;
    if (s.phase === 'intro') return intro('چکش‌سایه', 'skull', 'red', 'سایه‌ها از سوراخ‌ها درمیاد — سریع بزنشون! سکهٔ طلایی = امتیاز ۳برابر.', '۳۰ ثانیه وقت داری. جا نمونی!');
    shell('چکش‌سایه', `<div class="whack-grid">${s.holes.map((h,i)=>`<button class="whack-hole ${h.up?'up':''} ${h.kind==='coin'?'gold':''}" data-mini="whack-hit" data-i="${i}">
      <span class="whack-face">${ico(h.kind==='coin'?'coin':'skull')}</span>
      <span class="whack-ground"></span>
    </button>`).join('')}</div>
    <div id="whackHud">${whackHud()}</div>`);
  }
  function whackHit(i) {
    const s = state; if (!s || s.phase !== 'play') return;
    const h = s.holes[i]; if (!h || !h.up) return;
    h.up = false; if (h.timer) clearTimeout(h.timer);
    const pts = h.kind === 'coin' ? 30 : 10;
    s.score += pts; s.hits++; sfx(h.kind==='coin'?'coin':'stone');
    const el = document.querySelector(`.whack-hole[data-i="${i}"]`);
    if (el) { el.classList.remove('up','gold'); el.classList.add('bonk'); setTimeout(()=>el.classList.remove('bonk'), 150); }
    const hud = $('whackHud'); if (hud) hud.innerHTML = whackHud();
  }

  /* 9) CODE BREAKER (Mastermind) */
  function codeStart() {
    const secret = Array.from({length:4}, ()=> rand(0,9));
    state = { phase:'play', secret, guesses:[], input:'', max:8, score:0, done:false };
    render();
  }
  function codeInput(d) {
    const s = state; if (!s || s.phase!=='play' || s.done) return;
    if (d === 'back') { s.input = s.input.slice(0,-1); render(); return; }
    if (d === 'clear') { s.input = ''; render(); return; }
    if (s.input.length >= 4) return;
    if (!/^[0-9]$/.test(d)) return;
    s.input += d; render();
  }
  function codeSubmit() {
    const s = state; if (!s || s.phase!=='play' || s.done) return;
    if (s.input.length !== 4) { if (Z.UI) Z.UI.toast({msg:'۴ رقم وارد کن.', type:'danger'}); return; }
    const guess = s.input.split('').map(Number);
    // bulls & cows
    let exact = 0, misplaced = 0;
    const sec = s.secret.slice(); const g2 = guess.slice();
    for (let i=0;i<4;i++) { if (g2[i] === sec[i]) { exact++; sec[i]=g2[i]=null; } }
    for (let i=0;i<4;i++) { if (g2[i]===null) continue; const j = sec.indexOf(g2[i]); if (j>=0) { misplaced++; sec[j]=null; } }
    s.guesses.push({ guess: s.input, exact, misplaced });
    s.input = '';
    if (exact === 4) {
      s.done = true; sfx('win');
      const tries = s.guesses.length;
      s.score = Math.max(20, (s.max - tries + 1) * 35 + 40);
      clearTimers(); render();
      later(() => finish(s.score, 0.9, tries <= 3 ? 'نابغه! 🧠' : tries <= 5 ? 'کدشکن ماهر!' : 'رمز شکسته شد!', `کد ${s.secret.join('')} رو در ${fa(tries)} تلاش پیدا کردی.`), 700);
      return;
    }
    if (s.guesses.length >= s.max) {
      s.done = true; sfx('error'); clearTimers(); render();
      later(() => finish(10, 0.5, 'رمز پیدا نشد!', `کد درست: ${s.secret.join('')}`), 700);
      return;
    }
    sfx('pickup'); render();
  }
  function renderCode() {
    const s = state;
    if (s.phase === 'intro') return intro('کدشکن', 'lock', 'purple', 'یک کد ۴ رقمی مخفی شده. حدس بزن؛ بعد هر حدس می‌فهمی چند رقم «جای درست» و چند رقم «جای غلط» دارن.', '۸ تلاش داری. مثل Mastermind ولی با عدد.');
    const rows = s.guesses.map((g, idx) => `<div class="code-row">
      <span class="code-idx">${fa(idx+1)}</span>
      <span class="code-guess">${g.guess.split('').map(ch=>`<b>${ch}</b>`).join('')}</span>
      <span class="code-hint"><i class="ok">${'●'.repeat(g.exact)}</i><i class="near">${'●'.repeat(g.misplaced)}</i><i class="no">${'○'.repeat(4-g.exact-g.misplaced)}</i></span>
      <span class="code-hint-text">${fa(g.exact)} درست / ${fa(g.misplaced)} جابجا</span>
    </div>`).join('');
    const pad = [1,2,3,4,5,6,7,8,9,'clear',0,'back'];
    shell('کدشکن', `<div class="code-wrap">
      <div class="code-secret">${s.done ? s.secret.map(n=>`<b class="revealed">${n}</b>`).join('') : '<b>؟</b><b>؟</b><b>؟</b><b>؟</b>'}</div>
      <div class="code-history">${rows || '<p class="muted small center">هنوز حدسی نزدی. یک کد ۴ رقمی امتحان کن!</p>'}</div>
      <div class="code-input-row"><span class="code-current">${(s.input + '____').slice(0,4).split('').map((ch,i)=>`<b class="${i < s.input.length?'filled':''}">${ch === '_' ? '·' : ch}</b>`).join('')}</span>
        <button class="btn primary sm" data-mini="code-submit">ثبت حدس</button></div>
      <div class="code-pad">${pad.map(k => k==='back' ? `<button class="code-key muted" data-mini="code-key" data-k="back">⌫</button>` : k==='clear' ? `<button class="code-key muted" data-mini="code-key" data-k="clear">C</button>` : `<button class="code-key" data-mini="code-key" data-k="${k}">${k}</button>`).join('')}</div>
    </div>${scoreRow([['تلاش', s.guesses.length + ' / ' + s.max], ['وضعیت', s.done ? 'پایان' : 'در حال بازی'], ['بهترین', bestOf('code')]])}`);
  }

  /* ---------- MENU ---------- */
  function renderMenu() {
    const root = $('miniContent'); if (!root) return;
    const played = Object.keys(Z.data.minigames || {}).length;
    const totalBest = Object.values(Z.data.minigames || {}).reduce((a,b)=>a+Number(b||0),0);
    root.innerHTML = `<div class="page-head"><div><h1>مینیگیم‌ها 🎮</h1>
      <p>بازی‌های کوتاه، خفن و اعتیادآور. بعضیاشون تمرین بقاست، بعضیاشون فقط برای حال دادن — ولی سکه‌هاشون واقعی‌ان!</p></div>
      <div class="page-actions"><span class="chip gold">${ico('star')}${fa(played)} بازی شده</span><span class="chip">${ico('trophy')}مجموع رکورد: ${fa(totalBest)}</span></div></div>
      <div class="mini-menu-grid">${GAMES.map(g => `<article class="card mini-menu-card accent-${g.tone}">
        <div class="mini-menu-top"><span class="mini-big-icon ${g.tone}">${ico(g.icon)}</span><span class="mini-tag">${esc(g.tag)}</span></div>
        <h3>${esc(g.name)}</h3><p>${esc(g.desc)}</p>
        <div class="mini-menu-meta"><span class="chip gold">${esc(g.reward)}</span><span class="chip">رکورد: ${fa(bestOf(g.id))}</span></div>
        <button class="btn primary sm" data-mini-open="${g.id}">شروع ${ico('play')}</button>
      </article>`).join('')}</div>`;
  }

  /* ---------- EVENTS ---------- */
  const ACTIONS = {
    'reaction-start': reactionStart, 'reaction-hit': reactionHit,
    'memory-start': memoryStart,
    'snake-start': snakeStart,
    'g2048-start': g2048Start,
    'flappy-start': flappyStart, 'flappy-jump': flappyJump,
    'aim-start': aimStart, 'aim-miss': aimMiss,
    'lock-start': lockStart, 'lock-hit': lockHit,
    'whack-start': whackStart,
    'code-start': codeStart, 'code-submit': codeSubmit,
  };

  function bind() {
    document.addEventListener('click', e => {
      const openEl = e.target.closest('[data-mini-open]');
      if (openEl) { e.preventDefault(); e.stopPropagation(); open(openEl.dataset.miniOpen); return; }
      const el = e.target.closest('[data-mini]');
      if (!el) return;
      const act = el.dataset.mini;
      // allow 2048/snake dir and code keys to be buttons without preventing default weirdly
      e.preventDefault(); e.stopPropagation();
      if (act === 'close') { stop(); if (Z.UI) Z.UI.closeModal(); return; }
      if (act === 'replay') { const id = current; stop(); open(id); return; }
      if (act === 'menu') { stop(); if (Z.UI) { Z.UI.closeModal(); Z.UI.navigate('mini'); } return; }
      if (ACTIONS[act]) { ACTIONS[act](e); return; }
      if (act === 'memory-pick') return memoryPick(Number(el.dataset.i));
      if (act === 'snake-dir') return snakeDir(el.dataset.dir);
      if (act === '2048-dir') return move2048(el.dataset.dir);
      if (act === 'aim-hit') return aimHit(Number(el.dataset.i));
      if (act === 'whack-hit') return whackHit(Number(el.dataset.i));
      if (act === 'code-key') return codeInput(String(el.dataset.k));
    }, true);

    document.addEventListener('keydown', e => {
      if (!current) return;
      if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); stop(); if (Z.UI) Z.UI.closeModal(); return; }
      // global space handler for simple games
      if (e.code === 'Space') {
        if (current === 'reaction') { e.preventDefault(); e.stopImmediatePropagation(); reactionHit(); }
        else if (current === 'lock') { e.preventDefault(); e.stopImmediatePropagation(); lockHit(); }
        // flappy/snake handled by their own keyHandler
      }
      // code breaker keyboard
      if (current === 'code' && state && state.phase === 'play' && !state.done) {
        if (/^[0-9]$/.test(e.key)) { e.preventDefault(); e.stopImmediatePropagation(); codeInput(e.key); }
        else if (e.key === 'Backspace') { e.preventDefault(); e.stopImmediatePropagation(); codeInput('back'); }
        else if (e.key === 'Enter') { e.preventDefault(); e.stopImmediatePropagation(); codeSubmit(); }
      }
    }, true);
  }

  function init() { bind(); renderMenu(); Z.MiniGames = { open, renderMenu, stop, GAMES }; }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})(window.ZZ);
