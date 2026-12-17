/* =========================================================
   زیر زمین — موتور بازی
   هزارتوی زنده، شنوندهٔ کور، نور، صدا و بقا
   ========================================================= */
'use strict';
(function (Z) {
  const TILE = Z.TILE;
  const TAU = Math.PI * 2;
  const PLAYER_R = 11;
  const ENTITY_R = 13;
  const ENTITY_ATTACK_R = PLAYER_R + ENTITY_R + 2;
  const ENTITY_SEP = ENTITY_R * 2 + 2;
  const INTERACT_R = 48;
  const CHANNEL_TIME = 2.6;
  const DARK_ALPHA = 0.965;
  const U = Z.U;
  const { clamp, lerp, rand, randi, pick, dist, fa, faClock } = U;
  const angleLerp = (a, b, t) => {
    const delta = Math.atan2(Math.sin(b - a), Math.cos(b - a));
    return a + delta * t;
  };

  /* ---------- وضعیت داخلی ---------- */
  let refs = null;
  let cvs, ctx, lightCvs, lctx, mctx;
  let VW = 0, VH = 0, DPR = 1, ZOOM = 1.18;
  let grainClock = 0, lastFrame = 0, globalT = 0;
  let mode = 'menu';                    // menu | playing | paused | note | chest | dead | win
  let running = false;
  let run = null;
  let world = null;
  let player = null;
  let entities = [];
  let items = [];
  let chests = [];
  let checkpoint = null;
  let gate = null;
  let breaker = null;
  let explored = null;
  let camX = 0, camY = 0, shakeX = 0, shakeY = 0, shakeAmp = 0;
  let sanity = 100, battery = 100, stamina = 100;
  let fusesHeld = 0, notesRead = 0, powerOn = false, rage = false;
  let stones = 0, coinsRun = 0, usedSprint = false, reportedTime = 0;
  let playTime = 0, channeling = false, channelT = 0;
  let hallu = null, dust = [], projectiles = [], flareT = 0;
  let flickerUntil = 0, saveTimer = 0, themeClock = 0, currentTheme = '';
  let pendingNoteItem = null, pendingChest = null;
  let hides = [], traps = [], lockers = [], secret = null, secretFound = false;
  let shop = null;
  let hiding = null, hideAngle = 0, grabCd = 0, hideFrom = null;
  let qte = null, qtePadPrev = false;
  let keys = Object.create(null);
  let padPrev = Object.create(null);
  let fixedAcc = 0;
  let touchMove = { x: 0, y: 0, active: false };
  let mouse = { x: 0, y: 0, active: false };
  let fuseDots = [];
  let promptHTML = '';
  let pitch = 0;
  let blindMode = false;
  let dragLook = null;
  const timers = {
    heart: 0, whisper: 0, ambient: 0, hallu: 0, powerNoise: 0,
    step: 0, drag: 0, intro: 0, spawn: 0, batterySpawn: 0, save: 0, music: 0
  };
  let introQueue = [];
  let introIdx = 0;

  const settings = () => (Z.data && Z.data.settings) || {};

  /* ---------- چهرهٔ بازمانده و موجود ---------- */
  const avatarCache = Object.create(null);
  function avatarImage(file) {
    if (!file) return null;
    let img = avatarCache[file];
    if (!img) {
      img = new Image();
      img.decoding = 'async';
      img.src = file;
      avatarCache[file] = img;
    }
    return img.complete && img.naturalWidth ? img : null;
  }

  function playerAvatar() {
    const c = Z.currentCharacter ? Z.currentCharacter() : null;
    return c ? { img: avatarImage(c.file), accent: c.accent } : { img: null, accent: '#6fe0c0' };
  }

  function creatureAvatar() {
    const c = Z.CREATURE || null;
    return c ? { img: avatarImage(c.file), accent: c.accent || '#ff7a70' } : { img: null, accent: '#ff7a70' };
  }

  /* ---------- ارجاع عناصر ---------- */
  function bindDOM() {
    const $ = Z.$;
    refs = {
      game: $('game'), grain: $('grain'), vignette: $('vignette'),
      danger: $('dangerFx'), flash: $('flash'), hud: $('hud'),
      runMode: $('runMode'), runTimer: $('runTimer'), runCoins: $('runCoins'),
      stonesHud: $('stonesHud'), objective: $('objective'), status: $('statusBadge'),
      fuseWrap: $('fuseWrap'), fuseCount: $('fuseCount'), fuseDots: $('fuseDots'),
      batteryFill: $('batteryFill'), batteryPct: $('batteryPct'),
      sanityFill: $('sanityFill'), sanityPct: $('sanityPct'),
      staminaFill: $('staminaFill'), staminaPct: $('staminaPct'),
      meterBattery: $('meterBattery'), meterSanity: $('meterSanity'), meterStamina: $('meterStamina'),
      minimapWrap: $('minimapWrap'), minimap: $('minimap'),
      channelWrap: $('channelWrap'), channelFill: $('channelFill'),
      prompt: $('prompt'), touch: $('touchControls'), joy: $('joy'), joyKnob: $('joyKnob'),
      qteWrap: $('qteWrap'), qteTitle: $('qteTitle'), qteHint: $('qteHint'),
      qteFill: $('qteFill'), qteTime: $('qteTime'), hideWrap: $('hideWrap'),
      fpsHint: $('fpsHint'), crosshair: $('crosshair3d')
    };
    if (Z.Render3D) Z.Render3D.init(refs.game);
    cvs = refs.game;
    ctx = cvs.getContext('2d');
    lightCvs = document.createElement('canvas');
    lctx = lightCvs.getContext('2d');
    mctx = refs.minimap.getContext('2d');
  }

  /* ---------- اندازه و بافت ---------- */
  function resize() {
    if (!refs) return;
    const low = settings().quality === 'low';
    DPR = Math.min(low ? 1 : 2, window.devicePixelRatio || 1);
    VW = window.innerWidth;
    VH = window.innerHeight;
    ZOOM = VW < 620 ? 0.92 : VW < 900 ? 1.02 : VW < 1280 ? 1.1 : 1.18;
    cvs.width = Math.max(1, Math.floor(VW * DPR));
    cvs.height = Math.max(1, Math.floor(VH * DPR));
    lightCvs.width = cvs.width;
    lightCvs.height = cvs.height;
    if (Z.Render3D) Z.Render3D.resize();
    makeGrain();
  }

  function makeGrain() {
    if (!refs || !refs.grain) return;
    if (refs.grain.dataset.ready) return;
    const c = document.createElement('canvas');
    c.width = 180; c.height = 180;
    const g = c.getContext('2d');
    const img = g.createImageData(180, 180);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = 120 + (Math.random() * 135 | 0);
      img.data[i] = v; img.data[i + 1] = v; img.data[i + 2] = v; img.data[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    refs.grain.style.backgroundImage = 'url(' + c.toDataURL('image/png') + ')';
    refs.grain.dataset.ready = '1';
  }

  /* ---------- کمکی ---------- */
  function emitToast(msg, type, dur, title) {
    Z.bus.emit('toast', { msg, type: type || 'info', dur: dur || 2800, title });
  }

  function mods() { return Z.modifiers(); }

  /* قابلیت ویژهٔ کریمی: پاستیل — یک بار نجات در هر بازی */
  function useKarimiRescue(reason) {
    if (!Z.characterPerk || !player || !world || !run) return false;
    if ((Z.data.profile.character || '') !== 'karimi') return false;
    if (run.perkUsed && run.perkUsed.karimi) return false;
    if (!run.perkUsed) run.perkUsed = {};
    run.perkUsed.karimi = true;

    sanity = Math.max(62, sanity);
    stamina = Math.max(52, stamina);
    battery = Math.max(28, battery);
    grabCd = Math.max(grabCd, 3.2);

    let best = null, bestD = -1;
    for (const f of world.floors) {
      const px = f.x * TILE + TILE / 2;
      const py = f.y * TILE + TILE / 2;
      if (circleHitsWall(px, py, PLAYER_R)) continue;
      let d = 1e9;
      for (const e of entities) {
        if (!e) continue;
        d = Math.min(d, dist(px, py, e.x, e.y));
      }
      if (!entities.length) d = 1000;
      if (d > bestD) { bestD = d; best = { x: px, y: py }; }
    }
    if (best) {
      player.x = best.x; player.y = best.y;
      player.vx = 0; player.vy = 0;
      camX = player.x; camY = player.y;
    }
    for (const e of entities) {
      if (!e || !best) continue;
      const ang = Math.atan2(e.y - best.y, e.x - best.x);
      const tx = e.x + Math.cos(ang) * 170;
      const ty = e.y + Math.sin(ang) * 170;
      if (!circleHitsWall(tx, ty, ENTITY_R)) { e.x = tx; e.y = ty; }
      else { const s = pushOutOfWalls(tx, ty, ENTITY_R); e.x = s.x; e.y = s.y; }
      e.vx = 0; e.vy = 0; e.stuck = 0; e.attackCd = 1.2;
      e.state = 'search';
      e.huntTimer = 0;
      e.searchTimer = rand(5, 7);
      e.searchTarget = null;
      e.path = null;
      e.repath = 0;
    }
    makeNoise(player.x, player.y, 0.35);
    try { Z.Audio.checkpoint(); } catch (err) { }
    emitToast('پاستیل! کریمی تو را نجات داد. یک بار دیگر این قابلیت کار نخواهد کرد.', 'gold', 3400);
    Z.bus.emit('engine-perk', { id: 'karimi', name: 'پاستیل', reason: reason || '' });
    updateHUD();
    return true;
  }

  function sourceStats() { return Z.data.stats; }

  function nearestEntity() {
    let best = null, bd = Infinity;
    for (const e of entities) {
      const d = dist(player.x, player.y, e.x, e.y);
      if (d < bd) { bd = d; best = e; }
    }
    return { entity: best, d: bd };
  }

  function exploredPct() {
    if (!world || !explored) return 0;
    let seen = 0;
    for (const f of world.floors) if (explored[f.y * world.cols + f.x]) seen++;
    return Math.round((seen / Math.max(1, world.floors.length)) * 100);
  }

  /* ---------- پیکربندی اجرا ---------- */
  function makeRunConfig(modeId, chapterId, seed) {
    const level = Z.data.profile.level || 1;
    const bonus = Math.min(0.12, Math.max(0, level - 1) * 0.008);
    let cfg, duration = 0, label = '', chapter = null;
    if (modeId === 'story') {
      chapter = Z.chapterById(chapterId || Z.data.story.current || 1) || Z.CHAPTERS[0];
      cfg = Object.assign({ chapterId: chapter.id }, chapter.config);
      cfg.enemySpeed = (cfg.enemySpeed || 1) + bonus;
      cfg.batteryDrain = (cfg.batteryDrain || 1) + bonus * 0.6;
      label = chapter.title;
      duration = 0;
    } else if (modeId === 'survival') {
      cfg = {
        chapterId: 1, fuses: 0, batteries: 4, notes: 4, enemies: 1,
        enemySpeed: 1.02 + bonus, hearing: 1.06, batteryDrain: 1.08 + bonus * 0.6,
        chests: 3, map: true, relics: 2
      };
      duration = 300;
      label = 'پنج دقیقه سکوت';
    } else if (modeId === 'challenge') {
      cfg = {
        chapterId: 2, fuses: 3, batteries: 2, notes: 2, enemies: 1,
        enemySpeed: 1.16 + bonus, hearing: 1.12, batteryDrain: 1.2 + bonus * 0.6,
        chests: 1, map: false, relics: 1
      };
      duration = 210;
      label = 'سه دقیقه و نیم';
    } else if (modeId === 'nightmare') {
      cfg = {
        chapterId: 6, fuses: 5, batteries: 1, notes: 4, enemies: 2,
        enemySpeed: 1.34 + bonus, hearing: 1.35, batteryDrain: 1.45 + bonus * 0.5,
        chests: 3, map: false, relics: 2
      };
      duration = 0;
      label = 'کابوس زنده';
    } else {
      cfg = {
        chapterId: 1, fuses: 0, batteries: 4, notes: 6, enemies: 0,
        enemySpeed: 1, hearing: 1, batteryDrain: 1, chests: 4, map: true, relics: 4
      };
      duration = 0;
      label = 'کاوش آزاد';
    }
    /* ضریب سختی انتخابی بازیکن روی سرعت، شنوایی و مصرف باتری */
    const diff = settings().difficulty || 'normal';
    const dm = diff === 'story' ? { speed: -.1, hear: .86, drain: .8 }
      : diff === 'nightmare' ? { speed: .16, hear: 1.18, drain: 1.24 }
      : { speed: 0, hear: 1, drain: 1 };
    cfg.enemySpeed = Math.max(.6, (cfg.enemySpeed || 1) + dm.speed);
    cfg.hearing = (cfg.hearing || 1) * dm.hear;
    cfg.batteryDrain = (cfg.batteryDrain || 1) * dm.drain;
    cfg.difficulty = diff;
    /* مخفی‌گاه و تله: در کابوس کمتر، در داستان کمی بیشتر */
    if (cfg.hides == null) cfg.hides = modeId === 'nightmare' ? 2 : modeId === 'free' ? 4 : 3;
    if (cfg.traps == null) cfg.traps = modeId === 'nightmare' ? 4 : modeId === 'free' ? 2 : 3;
    if (cfg.lockers == null) cfg.lockers = modeId === 'free' ? 3 : 2;
    return {
      mode: modeId || 'story', chapterId: chapter ? chapter.id : (chapterId || 1),
      chapter, cfg, duration, label,
      seed: (seed >>> 0) || ((Math.random() * 4294967296) >>> 0) || 1
    };
  }

  /* ---------- ساخت موجود ---------- */
  function makeEntity(x, y, variant, kind) {
    return {
      x, y, face: rand(0, TAU), variant: variant || 0, kind: kind || 'moalem',
      state: 'wander', path: null, pathIdx: 0, targetCell: null,
      lastKnown: null, huntTimer: 0, searchTimer: 0,
      repath: 0, wanderTarget: null, wanderTimer: 0,
      moveAcc: 0, dragAcc: 0, alerted: false, searchTarget: null,
      vx: 0, vy: 0, attackCd: 0, stuck: 0
    };
  }

  function placeEntities(count, kind) {
    const cells = world.floors.filter(f =>
      f.d > Math.max(10, world.maxD * 0.4) &&
      dist(f.x, f.y, world.start.x, world.start.y) > 10
    );
    for (let i = 0; i < count; i++) {
      const spot = findEntityCell(cells, TILE * 12);
      const k = kind || (entities.length % 2 === 1 ? 'modir' : 'moalem');
      entities.push(makeEntity(spot.x, spot.y, entities.length % 3, k));
    }
  }

  function ensureHelper() {
    if (!world || !entities.length) return;
    if (entities.some(e => e.kind === 'modir')) return;
    const cells = world.floors.filter(f => dist(f.x, f.y, player.x / TILE, player.y / TILE) > 11);
    const spot = findEntityCell(cells, TILE * 11);
    entities.push(makeEntity(spot.x, spot.y, 1, 'modir'));
  }

  /* ---------- شروع بازی ---------- */
  function start(modeId, opts) {
    if (Z.Online && typeof Z.Online.isOwner === 'function' && Z.Online.isOwner()) {
      if (Z.UI && Z.UI.toast) Z.UI.toast({ msg: 'حساب مالک فقط برای مدیریت است. با حساب بازیکن وارد شو.', type: 'danger' });
      return false;
    }
    opts = opts || {};
    if (modeId !== 'story' && modeId !== 'survival' && modeId !== 'challenge' && modeId !== 'free' && modeId !== 'nightmare') {
      modeId = 'story';
    }
    const cfgRun = makeRunConfig(modeId, opts.chapterId, opts.seed);
    run = cfgRun;
    run.perkUsed = {};
    world = Z.buildWorld(cfgRun.cfg, cfgRun.seed);
    running = true;

    const sx = world.start.x * TILE + TILE / 2;
    const sy = world.start.y * TILE + TILE / 2;
    player = { x: sx, y: sy, angle: -Math.PI / 2, aim: -Math.PI / 2, stepAcc: 0, flashOn: true, vx: 0, vy: 0, stepPhase: 0 };
    pitch = 0;
    blindMode = false;
    dragLook = null;
    document.body.classList.remove('blind-3d');
    gate = { x: world.gate.x * TILE + TILE / 2, y: world.gate.y * TILE + TILE / 2 };
    breaker = { x: world.breaker.x * TILE + TILE / 2, y: world.breaker.y * TILE + TILE / 2 };
    items = world.items.map(it => Object.assign({}, it));
    chests = world.chests.map(c => Object.assign({}, c));
    checkpoint = world.checkpoint ? Object.assign({}, world.checkpoint) : null;
    hides = (world.hides || []).map(h => Object.assign({}, h));
    traps = (world.traps || []).map(t => Object.assign({}, t));
    lockers = (world.lockers || []).map(l => Object.assign({}, l));
    secret = world.secret ? Object.assign({}, world.secret, {
      door: Object.assign({}, world.secret.door),
      px: world.secret.door.x * TILE + TILE / 2,
      py: world.secret.door.y * TILE + TILE / 2
    }) : null;
    secretFound = false;
    shop = world.shop ? Object.assign({}, world.shop) : null;
    hiding = null; hideAngle = 0; grabCd = 0; hideFrom = null;
    qte = null; qtePadPrev = false;
    document.body.classList.remove('hiding');
    if (refs.hideWrap) refs.hideWrap.hidden = true;
    hideQte();
    explored = new Uint8Array(world.cols * world.rows);
    entities = [];

    sanity = 100; battery = 100; stamina = 100;
    fusesHeld = 0; notesRead = 0; powerOn = false; rage = false;
    playTime = 0; reportedTime = 0; channeling = false; channelT = 0;
    stones = 0; coinsRun = 0; usedSprint = false;
    projectiles = []; flareT = 0; hallu = null; shakeAmp = 0;
    echoCd = 0; echoPulse = 0;
    pendingNoteItem = null; pendingChest = null;
    camX = player.x; camY = player.y;
    saveTimer = 0; themeClock = 0; currentTheme = '';
    mapOpen = false; particles = []; hudClock = 0; autoSaveClock = 0;
    lastPromptKind = ''; channeling = false; channelT = 0;
    hideOverlays();

    if (modeId !== 'free') {
      const baseCount = Math.max(0, cfgRun.cfg.enemies || 0);
      for (let i = 0; i < baseCount; i++) {
        const ent = world.entities[i];
        if (ent) {
          const spot = safeEntitySpot(ent.x, ent.y, TILE * 8) ? ent : findEntityCell(world.floors, TILE * 8);
          entities.push(makeEntity(spot.x, spot.y, ent.variant != null ? ent.variant : i % 3, i === 0 ? 'moalem' : 'modir'));
        }
      }
      ensureHelper();
      if (modeId === 'survival' && opts.snapshot) {
        const waves = Math.floor((opts.snapshot.playTime || 0) / 60);
        if (waves > 0) placeEntities(waves);
      }
    } else {
      powerOn = true;
    }

    if (opts.snapshot) applySnapshot(opts.snapshot);
    else Z.recordRunStart();

    dust = [];
    for (let i = 0; i < 70; i++) {
      dust.push({
        x: player.x + rand(-500, 500), y: player.y + rand(-380, 380),
        vx: rand(-3, 3), vy: rand(-2, 2), r: rand(0.5, 1.7), a: rand(0.04, 0.16)
      });
    }

    resetTimers();
    Z.Audio.init();
    Z.Audio.applyVolumes();
    Z.Audio.setDanger(0);
    Z.Audio.setDuck(1);
    Z.Music.play(modeId === 'free' ? 'explore' : 'story');
    currentTheme = modeId === 'free' ? 'explore' : 'story';

    document.body.classList.add('in-game');
    if (Z.Render3D) {
      Z.Render3D.setWorld(world);
      Z.Render3D.setBlind(false);
    }
    showFpsHint(true);
        const _s = (Z.data && Z.data.settings) || {};
    const _touch = !!_s.mobileControls || ('ontouchstart' in window) || (navigator.maxTouchPoints > 0);
    document.body.classList.toggle('touch-mode', _touch);
    refs.hud.hidden = false;
    refs.minimapWrap.hidden = true;
    refs.channelWrap.hidden = true;
    refs.flash.style.opacity = '0';
    refs.grain.style.opacity = '0.06';
    document.body.classList.toggle('reduce-fx', !!settings().reduceFx);

    buildFuseDots(cfgRun.cfg.fuses || 0);
    updateHUD();
    updateObjective();
    setStatus('سکوت', false);
    setPrompt('');
    introQueue = buildIntroQueue();
    introIdx = 0;

    mode = 'playing';
    lastFrame = performance.now();
    Z.bus.emit('run-start', {
      mode: modeId, chapterId: run.chapterId, label: run.label,
      resumed: !!opts.snapshot, duration: run.duration
    });
    if (opts.snapshot) emitToast('ادامهٔ بازی از آخرین نقطه', 'good', 2600);
    else if (modeId === 'free') emitToast('کاوش آزاد آغاز شد. عجله‌ای نیست.', 'info', 3000);
    else emitToast('چراغ‌قوه با F روشن و خاموش می‌شود. صدای قدم‌هایت را کنترل کن.', 'info', 3800);
  }

  function buildIntroQueue() {
    if (!run) return [];
    if (run.mode === 'survival') return [
      { at: 0.8, msg: 'پنج دقیقه زنده بمان. هر دقیقه یک موجود بیدار می‌شود.' },
      { at: 5.4, msg: 'باتری‌ها دوباره ظاهر می‌شوند؛ از صندوق‌ها غنیمت بگیر.' },
      { at: 10, msg: 'سنگ (Q) صدا ایجاد می‌کند؛ موجود را جای دیگری بفرست.', cls: 'good' }
    ];
    if (run.mode === 'challenge') return [
      { at: 0.8, msg: 'سه دقیقه و نیم وقت داری. سه فیوز پیدا کن و از دروازه فرار کن.' },
      { at: 5.4, msg: 'نقشه‌ای در کار نیست. به صدای پمپ‌ها گوش بده.' },
      { at: 10, msg: 'او سریع‌تر از داستان است. دویدن زیاد او را جذب می‌کند.', cls: 'danger' }
    ];
    if (run.mode === 'nightmare') return [
      { at: 0.8, msg: 'کابوس شروع شد. نقشه‌ای در کار نیست و هر صدا خطرناک است.', cls: 'danger' },
      { at: 5.5, msg: 'دو موجود گرسنه در تاریکی هستند. سنگ و سکوت بهترین دوستت‌اند.', cls: 'danger' },
      { at: 10.5, msg: 'با R می‌توانی پژواک صوتی بفرستی؛ اطراف را می‌بینی اما صدا هم می‌سازی.', cls: 'good' }
    ];
    if (run.mode === 'free') return [
      { at: 0.8, msg: 'کاوش کن، صندوق‌ها را باز کن و یادداشت‌ها را بخوان.' },
      { at: 5.4, msg: 'هیچ موجودی این‌جا نیست. برای پایان کاوش به دروازه برو.' }
    ];
    return [
      { at: 0.9, msg: 'فیوزها را پیدا کن و برق دروازه را برگردان.' },
      { at: 5.6, msg: 'چراغ‌قوه باتری مصرف می‌کند؛ در تاریکی آرامشت را از دست می‌دهی.' },
      { at: 10.4, msg: 'آن چیز کور است؛ صدای قدم‌هایت را می‌شنود. خزیدن (Ctrl) بی‌صداست.', cls: 'danger' },
      { at: 15, msg: 'سنگ (Q) صدای فریبنده ایجاد می‌کند. از آن استفاده کن.', cls: 'good' }
    ];
  }

  function resetTimers() {
    timers.heart = 0;
    timers.whisper = rand(8, 14);
    timers.ambient = rand(6, 12);
    timers.hallu = rand(9, 16);
    timers.powerNoise = 0;
    timers.step = 0;
    timers.drag = 0;
    timers.spawn = 60;
    timers.batterySpawn = 42;
    timers.save = 20;
    timers.music = 0;
  }

  /* ---------- اسنپ‌شات ---------- */
  function packBits(arr) {
    let out = '';
    for (let i = 0; i < arr.length; i++) out += arr[i] ? '1' : '0';
    return out;
  }

  function readBits(str, length) {
    const arr = new Uint8Array(length);
    if (typeof str !== 'string') return arr;
    for (let i = 0; i < length && i < str.length; i++) arr[i] = str.charCodeAt(i) === 49 ? 1 : 0;
    return arr;
  }

  function applySnapshot(snap) {
    if (!snap) return;
    try {
      if (snap.player) {
        player.x = clamp(snap.player.x, PLAYER_R, world.pixelW - PLAYER_R);
        player.y = clamp(snap.player.y, PLAYER_R, world.pixelH - PLAYER_R);
        player.angle = snap.player.angle || player.angle;
        player.aim = snap.player.aim || player.angle;
        player.vx = 0; player.vy = 0;
      }
      battery = clamp(snap.battery != null ? snap.battery : 100, 0, 100);
      sanity = clamp(snap.sanity != null ? snap.sanity : 100, 5, 100);
      stamina = clamp(snap.stamina != null ? snap.stamina : 100, 0, 100);
      fusesHeld = Math.min(snap.fusesHeld || 0, run.cfg.fuses || 0);
      notesRead = snap.notesRead || 0;
      powerOn = run.mode === 'free' ? true : !!snap.powerOn;
      playTime = snap.playTime || 0;
      reportedTime = snap.reportedTime || 0;
      stones = snap.stones || 0;
      coinsRun = snap.coinsRun || 0;
      usedSprint = !!snap.usedSprint;
      if (snap.explored) explored = readBits(snap.explored, world.cols * world.rows);
      if (Array.isArray(snap.itemsTaken)) {
        snap.itemsTaken.forEach((v, i) => { if (items[i]) items[i].taken = !!v; });
      }
      if (Array.isArray(snap.chestsTaken)) {
        snap.chestsTaken.forEach((v, i) => { if (chests[i]) chests[i].taken = !!v; });
      }
      if (Array.isArray(snap.trapsArmed)) {
        snap.trapsArmed.forEach((v, i) => { if (traps[i]) traps[i].armed = !!v; });
      }
      if (Array.isArray(snap.lockersLooted)) {
        snap.lockersLooted.forEach((v, i) => { if (lockers[i]) lockers[i].looted = !!v; });
      }
      secretFound = !!snap.secretFound;
      if (secret && snap.secretDoorOpen) {
        secret.door.open = true;
        if (world) world.grid[secret.door.cy * world.cols + secret.door.cx] = 1;
      }
      if (snap.checkpointUsed && checkpoint) checkpoint.used = true;
      if (Array.isArray(snap.entities) && snap.entities.length) {
        entities = snap.entities.map((e, i) => {
          const ent = makeEntity(e.x, e.y, e.variant, e.kind || (i === 0 ? 'moalem' : 'modir'));
          ent.face = e.face || ent.face;
          ent.state = e.state === 'hunt' ? 'search' : (e.state || 'wander');
          ent.huntTimer = 0;
          ent.searchTimer = rand(2, 4);
          return ent;
        });
      }
      camX = player.x; camY = player.y;
      if (powerOn && run.mode !== 'free') rage = true;
    } catch (e) {
      console.warn('checkpoint apply failed', e);
    }
  }

  function saveRun() {
    if (!run || !world || !player) return;
    if (hiding) return; /* داخل کمد ذخیره نمی‌کنیم تا در نقطهٔ امن بیرون بیایی */
    if (mode === 'dead' || mode === 'win' || mode === 'menu' || mode === 'qte') return;
    const snap = {
      v: 1,
      mode: run.mode,
      chapterId: run.chapterId,
      seed: run.seed,
      savedAt: Date.now(),
      player: { x: player.x, y: player.y, angle: player.angle, aim: player.aim },
      battery, sanity, stamina, fusesHeld, notesRead, powerOn,
      playTime, reportedTime, stones, coinsRun, usedSprint,
      explored: packBits(explored),
      itemsTaken: items.map(i => i.taken ? 1 : 0),
      chestsTaken: chests.map(c => c.taken ? 1 : 0),
      trapsArmed: traps.map(t => t.armed ? 1 : 0),
      lockersLooted: lockers.map(l => l.looted ? 1 : 0),
      secretDoorOpen: !!(secret && secret.door.open),
      secretFound,
      checkpointUsed: checkpoint ? !!checkpoint.used : false,
      entities: entities.slice(0, 8).map(e => ({ x: e.x, y: e.y, face: e.face, state: e.state, variant: e.variant, kind: e.kind }))
    };
    Z.saveCheckpoint(snap);
    saveTimer = 20;
  }

  function resume() {
    const snap = Z.data.lastRun;
    if (!snap || !snap.mode) {
      emitToast('نقطهٔ ذخیره‌ای پیدا نشد.', 'danger');
      return false;
    }
    start(snap.mode, { chapterId: snap.chapterId, seed: snap.seed, snapshot: snap });
    return true;
  }

  function restart() {
    if (!run) return;
    const m = run.mode, c = run.chapterId;
    Z.clearCheckpoint();
    Z.bus.emit('engine-overlay-close');
    start(m, { chapterId: c });
  }

  function nextChapterRun() {
    if (!run) return false;
    if (run.mode !== 'story') return false;
    const next = run.chapterId + 1;
    if (!Z.chapterById(next) || !Z.isChapterUnlocked(next)) return false;
    Z.clearCheckpoint();
    start('story', { chapterId: next });
    return true;
  }

  function quitToMenu(save) {
    if (save !== false && run && (mode === 'playing' || mode === 'paused' || mode === 'note' || mode === 'chest' || mode === 'qte')) {
      saveRun();
    }
    running = false;
    mode = 'menu';
    blindMode = false;
    dragLook = null;
    hideQte();
    hiding = null; hideFrom = null;
    if (document.exitPointerLock) { try { document.exitPointerLock(); } catch (err) { } }
    hideFpsHint();
    document.body.classList.remove('blind-3d', 'pointer-locked');
    run = null;
    world = null;
    player = null;
    entities = [];
    items = [];
    chests = [];
    channeling = false;
    Z.Audio.setDuck(1);
    Z.Audio.setDanger(0);
    Z.Music.play('menu');
    currentTheme = 'menu';
    document.body.classList.remove('in-game', 'hiding');
    if (refs) {
      refs.hud.hidden = true;
      refs.minimapWrap.hidden = true;
      refs.channelWrap.hidden = true;
      refs.danger.style.opacity = '0';
      refs.flash.style.opacity = '0';
      setPrompt('');
    }
    clearKeys();
    hideOverlays();
    Z.bus.emit('engine-quit');
  }

  /* ---------- HUD ---------- */
  function buildFuseDots(total) {
    if (!refs) return;
    refs.fuseWrap.hidden = !total;
    refs.fuseDots.innerHTML = '';
    fuseDots = [];
    for (let i = 0; i < total; i++) {
      const dot = document.createElement('i');
      dot.className = 'fuse-dot';
      refs.fuseDots.appendChild(dot);
      fuseDots.push(dot);
    }
    if (refs.fuseCount) refs.fuseCount.textContent = fa(fusesHeld) + ' / ' + fa(total);
  }

  function updateHUD() {
    if (!refs) return;
    const b = clamp(battery, 0, 100);
    refs.batteryFill.style.width = b + '%';
    refs.batteryPct.textContent = fa(Math.round(b)) + '٪';
    refs.meterBattery.classList.toggle('low', b < 20);

    const s = clamp(sanity, 0, 100);
    refs.sanityFill.style.width = s + '%';
    refs.sanityPct.textContent = fa(Math.round(s)) + '٪';
    refs.meterSanity.classList.toggle('low', s < 30);

    const st = clamp(stamina, 0, 100);
    refs.staminaFill.style.width = st + '%';
    refs.staminaPct.textContent = fa(Math.round(st)) + '٪';
    refs.meterStamina.classList.toggle('low', st < 18);

    if (refs.fuseCount) refs.fuseCount.textContent = fa(fusesHeld) + ' / ' + fa(run ? (run.cfg.fuses || 0) : 0);
    fuseDots.forEach((d, i) => d.classList.toggle('lit', i < fusesHeld));
    if (refs.runCoins) refs.runCoins.textContent = fa(coinsRun);
    if (refs.stonesHud) refs.stonesHud.textContent = fa(stones + Z.itemCount('stone'));
    if (refs.runMode && run) refs.runMode.textContent = (Z.MODES[run.mode] || {}).short || 'بازی';
    if (refs.runTimer && run) refs.runTimer.textContent = timerText();
    if (refs.runTimer) refs.runTimer.parentElement.classList.toggle('urgent', !!(run && run.duration && timeLeft() <= 30));
  }

  function timeLeft() {
    if (!run || !run.duration) return 0;
    return Math.max(0, run.duration - playTime);
  }

  function timerText() {
    if (!run) return '۰:۰۰';
    if (run.duration) return faClock(timeLeft());
    return faClock(playTime);
  }

  function updateObjective() {
    if (!refs || !run) return;
    let text = '';
    if (run.mode === 'survival') {
      const wave = Math.floor(playTime / 60) + 1;
      text = 'زنده بمان — موج ' + fa(wave) + ' تا ' + faClock(timeLeft());
    } else if (run.mode === 'free') {
      text = 'کاوش: ' + fa(exploredPct()) + '٪ — صندوق‌ها و یادگارها را پیدا کن؛ برای پایان به دروازه برو.';
    } else if (powerOn) {
      text = 'دروازه باز شد — فرار کن!';
    } else if (fusesHeld >= (run.cfg.fuses || 0)) {
      text = 'همهٔ فیوزها را داری. تابلو برق نزدیک دروازه است.';
    } else {
      text = 'فیوز پیدا کن (' + fa(fusesHeld) + ' از ' + fa(run.cfg.fuses || 0) + '). برق دروازه را وصل کن.';
    }
    if (refs.objective.textContent !== text) refs.objective.textContent = text;
  }

  function setStatus(text, danger) {
    if (!refs) return;
    if (refs.status.textContent === text && refs.status.classList.contains('danger') === !!danger) return;
    refs.status.textContent = text;
    refs.status.classList.toggle('danger', !!danger);
  }

  function setPrompt(html) {
    if (!refs) return;
    if (html === promptHTML) return;
    promptHTML = html;
    if (html) {
      refs.prompt.innerHTML = html;
      refs.prompt.classList.add('show');
    } else {
      refs.prompt.classList.remove('show');
    }
  }

  function clearKeys() {
    for (const k in keys) delete keys[k];
    touchMove.x = 0; touchMove.y = 0; touchMove.active = false;
    if (refs && refs.joyKnob) refs.joyKnob.style.transform = '';
  }

  /* ---------- پخش موسیقی صحنه ---------- */
  function updateMusic(dt) {
    if (!run || !Z.Music) return;
    timers.music -= dt;
    if (timers.music > 0) return;
    timers.music = 1.4;
    const near = nearestEntity();
    let target;
    if (rage || (near.entity && near.entity.state === 'hunt')) target = 'chase';
    else if (near.d < 380 || sanity < 36) target = 'tension';
    else target = run.mode === 'free' ? 'explore' : 'story';
    if (target !== currentTheme) {
      currentTheme = target;
      Z.Music.play(target);
    }
  }

  /* ---------- دروازه و تابلو ---------- */
  function startChannel() {
    if (channeling || powerOn) return;
    channeling = true;
    channelT = 0;
    refs.channelWrap.hidden = false;
    refs.channelFill.style.width = '0%';
    timers.powerNoise = 0;
    setPrompt('');
    Z.Audio.click();
    Z.Audio.tone(145, 0.4, 0.05, 'square', 0, 90);
  }

  function completePower() {
    channeling = false;
    refs.channelWrap.hidden = true;
    powerOn = true;
    rage = run.mode === 'free' ? false : true;
    for (const e of entities) {
      e.state = 'hunt';
      e.lastKnown = { x: player.x, y: player.y };
      e.huntTimer = 9999;
      e.repath = 0;
      e.path = null;
      e.alerted = true;
    }
    Z.Audio.power();
    Z.Audio.sting();
    shakeAmp = 1.2;
    sanity = Math.min(100, sanity + 8);
    updateObjective();
    emitToast('برق وصل شد. دروازه باز است — فرار کن!', 'danger', 4200);
    saveRun();
  }

  /* ---------- نقطهٔ امن ---------- */
  function restAtCheckpoint() {
    if (!checkpoint) return;
    checkpoint.used = true;
    battery = Math.min(100, battery + 28);
    sanity = Math.min(100, sanity + 30);
    stamina = 100;
    Z.Audio.checkpoint();
    updateHUD();
    saveRun();
    emitToast('نقطهٔ امن ثبت شد. باتری و آرامش بازیابی شد.', 'good', 3200, 'ذخیره شد');
  }

  /* =========================================================
     ادامهٔ موتور: ورودی، هوش موجود، بازی‌گردانی و تصویرسازی
     ========================================================= */

  let mapOpen = false;
  let particles = [];
  let echoCd = 0;
  let echoPulse = 0;
  let echoPulseX = 0;
  let echoPulseY = 0;
  let bound = false;
  let hudClock = 0;
  let autoSaveClock = 0;
  let touchPointer = null;
  let lastPromptKind = '';

  /* ---------- کمکی‌های هندسی ---------- */
  function angLerp(a, b, t) {
    let d = (b - a + Math.PI) % TAU - Math.PI;
    if (d < -Math.PI) d += TAU;
    return a + d * t;
  }

  function hash2(x, y) {
    let h = (x * 374761393 + y * 668265263) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
  }

  function cellOf(o) {
    return { x: Math.floor(o.x / TILE), y: Math.floor(o.y / TILE) };
  }

  function isWallCell(x, y) {
    if (!world || x < 0 || y < 0 || x >= world.cols || y >= world.rows) return true;
    return world.grid[y * world.cols + x] === 0;
  }

  function isFloorAt(x, y) {
    return !isWallCell(x, y);
  }

  function circleHitsWall(x, y, r) {
    const minX = Math.floor((x - r) / TILE), maxX = Math.floor((x + r) / TILE);
    const minY = Math.floor((y - r) / TILE), maxY = Math.floor((y + r) / TILE);
    for (let cy = minY; cy <= maxY; cy++) {
      for (let cx = minX; cx <= maxX; cx++) {
        if (!isWallCell(cx, cy)) continue;
        const nx = clamp(x, cx * TILE, cx * TILE + TILE);
        const ny = clamp(y, cy * TILE, cy * TILE + TILE);
        const dx = x - nx, dy = y - ny;
        if (dx * dx + dy * dy < r * r) return true;
      }
    }
    return false;
  }

  function pushOutOfWalls(x, y, r) {
    let ox = x, oy = y;
    for (let pass = 0; pass < 3; pass++) {
      let moved = false;
      const minX = Math.floor((ox - r) / TILE), maxX = Math.floor((ox + r) / TILE);
      const minY = Math.floor((oy - r) / TILE), maxY = Math.floor((oy + r) / TILE);
      for (let cy = minY; cy <= maxY; cy++) {
        for (let cx = minX; cx <= maxX; cx++) {
          if (!isWallCell(cx, cy)) continue;
          const nx = clamp(ox, cx * TILE, cx * TILE + TILE);
          const ny = clamp(oy, cy * TILE, cy * TILE + TILE);
          let dx = ox - nx, dy = oy - ny;
          const d2 = dx * dx + dy * dy;
          if (d2 >= r * r) continue;
          if (d2 < 0.0001) {
            const ccx = cx * TILE + TILE / 2, ccy = cy * TILE + TILE / 2;
            dx = ox - ccx; dy = oy - ccy;
            const d = Math.hypot(dx, dy) || 1;
            ox = nx + dx / d * (r + 0.5); oy = ny + dy / d * (r + 0.5);
          } else {
            const d = Math.sqrt(d2);
            const push = r - d + 0.5;
            ox += dx / d * push; oy += dy / d * push;
          }
          moved = true;
        }
      }
      if (!moved) break;
    }
    ox = clamp(ox, r, world.pixelW - r);
    oy = clamp(oy, r, world.pixelH - r);
    if (!circleHitsWall(ox, oy, r)) return { x: ox, y: oy };
    /* اگر گیرکرده در دیوار باقی ماند، نزدیکترین سلول آزاد پناهگاه است */
    const cx0 = Math.floor(ox / TILE), cy0 = Math.floor(oy / TILE);
    let best = null, bestD = Infinity;
    for (let cy = Math.max(0, cy0 - 3); cy <= Math.min(world.rows - 1, cy0 + 3); cy++) {
      for (let cx = Math.max(0, cx0 - 3); cx <= Math.min(world.cols - 1, cx0 + 3); cx++) {
        if (isWallCell(cx, cy)) continue;
        const px = cx * TILE + TILE / 2, py = cy * TILE + TILE / 2;
        if (circleHitsWall(px, py, r)) continue;
        const d = (px - ox) * (px - ox) + (py - oy) * (py - oy);
        if (d < bestD) { bestD = d; best = { x: px, y: py }; }
      }
    }
    if (best) return best;
    for (const f of world.floors) {
      const px = f.x * TILE + TILE / 2, py = f.y * TILE + TILE / 2;
      if (!circleHitsWall(px, py, r)) return { x: px, y: py };
    }
    return { x: ox, y: oy };
  }

  function hasLOS(x1, y1, x2, y2) {
    const d = Math.hypot(x2 - x1, y2 - y1);
    const steps = Math.max(1, Math.ceil(d / 9));
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      if (isWallCell(Math.floor((x1 + (x2 - x1) * t) / TILE), Math.floor((y1 + (y2 - y1) * t) / TILE))) return false;
    }
    return true;
  }

  function bfsPath(sx, sy, tx, ty) {
    if (!world) return null;
    const { cols, rows, grid } = world;
    if (tx < 0 || ty < 0 || tx >= cols || ty >= rows) return null;
    const si = sy * cols + sx, ti = ty * cols + tx;
    if (si < 0 || ti < 0 || si >= grid.length || ti >= grid.length) return null;
    if (grid[si] !== 1 || grid[ti] !== 1) return null;
    if (si === ti) return [];
    const prev = new Int32Array(cols * rows).fill(-1);
    const q = new Int32Array(cols * rows);
    let head = 0, tail = 0;
    prev[si] = si;
    q[tail++] = si;
    while (head < tail) {
      const cur = q[head++];
      if (cur === ti) break;
      const x = cur % cols, y = (cur / cols) | 0;
      if (x > 0) { const n = cur - 1; if (grid[n] === 1 && prev[n] < 0) { prev[n] = cur; q[tail++] = n; } }
      if (x < cols - 1) { const n = cur + 1; if (grid[n] === 1 && prev[n] < 0) { prev[n] = cur; q[tail++] = n; } }
      if (y > 0) { const n = cur - cols; if (grid[n] === 1 && prev[n] < 0) { prev[n] = cur; q[tail++] = n; } }
      if (y < rows - 1) { const n = cur + cols; if (grid[n] === 1 && prev[n] < 0) { prev[n] = cur; q[tail++] = n; } }
    }
    if (prev[ti] < 0) return null;
    const path = [];
    let cur = ti, guard = 0;
    while (cur !== si && guard++ < cols * rows) {
      path.push({ x: cur % cols, y: (cur / cols) | 0 });
      cur = prev[cur];
    }
    path.reverse();
    return path;
  }

  function pickNearCell(cx, cy, radius) {
    for (let i = 0; i < 36; i++) {
      const nx = cx + randi(-radius, radius);
      const ny = cy + randi(-radius, radius);
      if (nx > 0 && ny > 0 && nx < world.cols - 1 && ny < world.rows - 1 && world.grid[ny * world.cols + nx] === 1) {
        return { x: nx, y: ny };
      }
    }
    return { x: cx, y: cy };
  }

  /* محل امن اسپawn: نه داخل دیوار، نه روی بازیکن، نه روی موجودِ دیگری */
  function safeEntitySpot(x, y, minPlayerDist) {
    if (!world || circleHitsWall(x, y, ENTITY_R)) return false;
    if (player && minPlayerDist && dist(x, y, player.x, player.y) < minPlayerDist) return false;
    for (const o of entities) {
      if (Math.hypot(o.x - x, o.y - y) < TILE * 1.5) return false;
    }
    return true;
  }

  function findEntityCell(cells, minPlayerDist) {
    const pool = (cells && cells.length) ? cells : world.floors;
    const start = randi(0, pool.length - 1);
    for (let k = 0; k < pool.length; k++) {
      const c = pool[(start + k) % pool.length];
      const x = c.x * TILE + TILE / 2, y = c.y * TILE + TILE / 2;
      if (safeEntitySpot(x, y, minPlayerDist)) return { x, y };
    }
    for (const c of pool) {
      const x = c.x * TILE + TILE / 2, y = c.y * TILE + TILE / 2;
      if (!circleHitsWall(x, y, ENTITY_R)) return { x, y };
    }
    const f = pick(world.floors);
    return { x: f.x * TILE + TILE / 2, y: f.y * TILE + TILE / 2 };
  }

  function nearestUncollectedItem(maxD) {
    let best = null, bd = maxD;
    for (const it of items) {
      if (it.taken) continue;
      const d = dist(player.x, player.y, it.x, it.y);
      if (d < bd) { bd = d; best = it; }
    }
    return best;
  }

  function nearestChest(maxD) {
    let best = null, bd = maxD;
    for (const c of chests) {
      if (c.taken) continue;
      const d = dist(player.x, player.y, c.x, c.y);
      if (d < bd) { bd = d; best = c; }
    }
    return best;
  }

  function nearestHide(maxD) {
    let best = null, bd = maxD;
    for (const h of hides) {
      const d = dist(player.x, player.y, h.x, h.y);
      if (d < bd) { bd = d; best = h; }
    }
    return best;
  }

  function secretKeyHeld() {
    return !!(Z.itemCount && Z.itemCount('relic_key') > 0);
  }

  function openSecretDoor() {
    if (!secret || secret.door.open || mode !== 'playing') return;
    if (!secretKeyHeld()) {
      Z.Audio.error();
      emitToast('قفل کهنه است. کلیدش را جای دیگری پیدا کن.', 'danger', 2400);
      return;
    }
    Z.removeItem('relic_key', 1);
    secret.door.open = true;
    if (world) world.grid[secret.door.cy * world.cols + secret.door.cx] = 1;
    Z.Audio.chestOpen();
    makeNoise(secret.px, secret.py, 0.9);
    spawnBurst(secret.px, secret.py, '#c08bff', 18, 110);
    emitToast('در پنهان باز شد. پشت دیوار صدای نفس کشیدن است.', 'gold', 3200);
    updateHUD(); updateObjective(); saveRun();
  }

  function nearestLocker(maxD) {
    let best = null, bd = maxD;
    for (const l of lockers) {
      if (l.looted) continue;
      const d = dist(player.x, player.y, l.x, l.y);
      if (d < bd) { bd = d; best = l; }
    }
    return best;
  }

  /* ---------- ورودی ---------- */
  function isTypingTarget(el) {
    return el && el.tagName && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName);
  }

  function wakeAudio() {
    if (Z.Audio) {
      Z.Audio.init();
      Z.Audio.applyVolumes();
    }
  }

  function showFpsHint(show) {
    const el = Z.$('fpsHint');
    if (!el) return;
    if (!show) { el.hidden = true; return; }
    const touch = !!((Z.data && Z.data.settings && Z.data.settings.mobileControls) ||
      ('ontouchstart' in window) || (navigator.maxTouchPoints > 0));
    el.textContent = touch
      ? 'انگشتت را روی صفحه بکش تا صدا را ببینی — V چشم‌بسته'
      : 'کلیک کن تا دید قفل شود — WASD حرکت، ماوس نگاه، V چشم‌بسته';
    el.hidden = false;
  }

  function hideFpsHint() {
    const el = Z.$('fpsHint');
    if (el) el.hidden = true;
  }

  function applyLook(dx, dy) {
    if (!player) return;
    const s = 0.0024;
    player.angle += dx * s;
    player.aim = player.angle;
    pitch = clamp(pitch - dy * s, -1.25, 1.25);
  }

  function toggleBlind() {
    if (!player || mode !== 'playing') return;
    blindMode = !blindMode;
    document.body.classList.toggle('blind-3d', blindMode);
    if (blindMode) {
      player.flashOn = false;
      Z.Audio.sting();
      emitToast('چشمانت را بستی. حالا فقط صدا را می‌بینی. R پژواک صوتی.', 'danger', 3200);
    } else {
      player.flashOn = battery > 0;
      Z.Audio.checkpoint();
      emitToast('چشمانت باز شد. چراغ‌قوه با F روشن می‌شود.', 'info', 2400);
    }
    if (Z.Render3D) Z.Render3D.setBlind(blindMode);
    updateHUD();
  }

  function onKeyDown(e) {
    if (isTypingTarget(e.target)) return;
    const k = e.key.toLowerCase();
    const code = e.code || '';
    if (['tab', ' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) e.preventDefault();
    if (e.repeat) return;
    wakeAudio();

    if (mode === 'qte') {
      if (k === 'e' || k === ' ' || k === 'enter') { e.preventDefault(); pressQte(); }
      return;
    }

    if (k === 'escape') {
      if (mode === 'note') { closeNote(); return; }
      if (mode === 'shop') { closeShop(); return; }
      if (mode === 'paused') { togglePause(); return; }
      if (mode === 'playing') { togglePause(); return; }
      return;
    }
    if (k === 'b') {
      if (mode === 'playing') { requestBag(); return; }
      if (mode === 'paused') { Z.bus.emit('request-bag'); return; }
      return;
    }
    if (mode !== 'playing') return;

    if (k === 'tab') { toggleMap(); return; }
    if (k === 'f') { toggleFlash(); return; }
    if (k === 'e') { interact(); return; }
    if (k === 'q' || k === ' ') { throwStone(); return; }
    if (k === 'r') { doEchoPing(); return; }
    if (k === 'v') { toggleBlind(); return; }
    if (k === 'm') {
      const muted = Z.Audio.toggleMute();
      if (Z.data && Z.data.settings) Z.data.settings.muted = muted;
      Z.persist();
      Z.bus.emit('mute-changed', muted);
      emitToast(muted ? 'صدا خاموش شد.' : 'صدا روشن شد.', 'info', 1400);
      return;
    }
    if (k === 'shift' || k === 'control' || k === 'alt') { keys[k] = true; return; }
    if (code === 'ShiftLeft' || code === 'ShiftRight') { keys.shift = true; return; }
    if (code === 'ControlLeft' || code === 'ControlRight') { keys.control = true; return; }
    keys[k] = true;
  }

  function onKeyUp(e) {
    const k = e.key.toLowerCase();
    delete keys[k];
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') delete keys.shift;
    if (e.code === 'ControlLeft' || e.code === 'ControlRight') delete keys.control;
  }

  function onPointerMove(e) {
    if (mode !== 'playing') return;
    const c3 = Z.Render3D && Z.Render3D.getCanvas();
    if (e.pointerType !== 'touch') {
      if (c3 && document.pointerLockElement === c3) {
        applyLook(e.movementX || 0, e.movementY || 0);
        return;
      }
      if (dragLook && dragLook.id === e.pointerId) {
        const dx = e.clientX - dragLook.x, dy = e.clientY - dragLook.y;
        dragLook.x = e.clientX; dragLook.y = e.clientY;
        applyLook(dx, dy);
      }
      return;
    }
    if (dragLook && dragLook.id === e.pointerId) {
      const dx = e.clientX - dragLook.x, dy = e.clientY - dragLook.y;
      dragLook.x = e.clientX; dragLook.y = e.clientY;
      applyLook(dx * 1.35, dy * 1.35);
    }
  }

  function onPointerUp(e) {
    if (dragLook && dragLook.id === e.pointerId) dragLook = null;
  }

  function onPointerDown(e) {
    wakeAudio();
    if (mode !== 'playing') return;
    const c3 = Z.Render3D && Z.Render3D.getCanvas();
    const onView = e.target === cvs || (c3 && e.target === c3);
    if (!onView) return;
    mouse.active = false;
    dragLook = { id: e.pointerId, x: e.clientX, y: e.clientY };
    hideFpsHint();
    if (e.pointerType !== 'touch' && c3 && c3.requestPointerLock) {
      try { c3.requestPointerLock(); } catch (err) { }
    }
  }

  function onLockChange() {
    const c3 = Z.Render3D && Z.Render3D.getCanvas();
    const locked = !!(c3 && document.pointerLockElement === c3);
    document.body.classList.toggle('pointer-locked', locked);
    if (locked) hideFpsHint();
    else if (mode === 'playing') showFpsHint(true);
  }

  function bindTouch() {
    const joy = refs.joy;
    if (joy) {
      const moveJoy = e => {
        if (touchPointer == null || e.pointerId !== touchPointer) return;
        const r = joy.getBoundingClientRect();
        const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
        let dx = e.clientX - cx, dy = e.clientY - cy;
        const max = r.width * 0.34;
        const m = Math.hypot(dx, dy);
        if (m > max) { dx = dx / m * max; dy = dy / m * max; }
        touchMove.x = dx / max;
        touchMove.y = dy / max;
        touchMove.active = Math.hypot(touchMove.x, touchMove.y) > 0.12;
        if (refs.joyKnob) refs.joyKnob.style.transform = 'translate(' + dx.toFixed(1) + 'px,' + dy.toFixed(1) + 'px)';
      };
      const endJoy = e => {
        if (e.pointerId !== touchPointer) return;
        touchPointer = null;
        touchMove.x = 0; touchMove.y = 0; touchMove.active = false;
        if (refs.joyKnob) refs.joyKnob.style.transform = '';
      };
      joy.addEventListener('pointerdown', e => {
        if (mode !== 'playing') return;
        e.preventDefault();
        touchPointer = e.pointerId;
        try { joy.setPointerCapture(e.pointerId); } catch (err) { }
        moveJoy(e);
      });
      joy.addEventListener('pointermove', moveJoy);
      joy.addEventListener('pointerup', endJoy);
      joy.addEventListener('pointercancel', endJoy);
    }

    if (refs.touch) {
      refs.touch.addEventListener('click', e => {
        const btn = e.target.closest('[data-touch]');
        if (!btn) return;
        e.preventDefault();
        wakeAudio();
        const action = btn.dataset.touch;
        if (action === 'flash') toggleFlash();
        else if (action === 'interact') { if (mode === 'qte') pressQte(); else interact(); }
        else if (action === 'stone') throwStone();
        else if (action === 'map') toggleMap();
        else if (action === 'pause') togglePause();
      });
    }
  }

  function clearKeys() {
    for (const k in keys) delete keys[k];
    touchMove.x = 0; touchMove.y = 0; touchMove.active = false;
    if (refs && refs.joyKnob) refs.joyKnob.style.transform = '';
  }

  function toggleMap() {
    if (mode !== 'playing' && mode !== 'paused') return;
    mapOpen = !mapOpen;
    if (refs.minimapWrap) refs.minimapWrap.hidden = !mapOpen;
    Z.Audio.click();
  }

  function toggleFlash() {
    if (!player) return;
    if (blindMode) {
      emitToast('چشمانت بسته است؛ چراغ فایده‌ای ندارد. R پژواک صوتی.', 'info', 1800);
      return;
    }
    if (battery <= 0) {
      player.flashOn = false;
      emitToast('باتری تمام شده. باتری یدکی پیدا کن.', 'danger', 2400);
      return;
    }
    player.flashOn = !player.flashOn;
    Z.Audio.click();
    makeNoise(player.x, player.y, 0.12);
    if (!player.flashOn) emitToast('چراغ خاموش شد. تاریکی آرامشت را می‌خورد.', 'info', 2000);
  }

  /* ---------- صدا و فریب ---------- */
  function makeNoise(x, y, intensity) {
    if (!entities.length || mode !== 'playing') return;
    const hmod = 1 + mods().hearing;
    const hear = 640 * intensity * (run.cfg.hearing || 1) * hmod;
    const soft = 260 * (run.cfg.hearing || 1) * hmod;
    for (const e of entities) {
      const d = dist(e.x, e.y, x, y);
      const wasHunt = e.state === 'hunt';
      if (d < hear) {
        e.state = 'hunt';
        e.lastKnown = { x, y };
        e.huntTimer = 4 + (intensity >= 0.9 ? 3.2 : 0);
        e.repath = 0;
        if (!wasHunt) {
          e.alerted = true;
          Z.Audio.sting();
          setStatus('او صدای تو را شنید', true);
          shakeAmp = Math.max(shakeAmp, 0.5);
        }
      } else if (d < soft && !wasHunt && intensity > 0.18) {
        e.state = 'search';
        e.lastKnown = { x, y };
        e.searchTarget = { x: Math.floor(x / TILE), y: Math.floor(y / TILE) };
        e.searchTimer = rand(3, 5.5);
        e.repath = 0;
      }
    }
  }

  function throwStone() {
    if (mode !== 'playing' || channeling) return;
    let usedRunStone = false;
    if (stones > 0) { stones--; usedRunStone = true; }
    else if (Z.itemCount('stone') > 0) {
      Z.removeItem('stone', 1);
      usedRunStone = true;
    }
    if (!usedRunStone) {
      Z.Audio.error();
      emitToast('سنگی نداری. در طبقه سنگ پیدا کن یا از کوله بردار.', 'info', 2300);
      return;
    }
    const a = player.aim;
    projectiles.push({
      x: player.x + Math.cos(a) * 17,
      y: player.y + Math.sin(a) * 17,
      vx: Math.cos(a) * 620,
      vy: Math.sin(a) * 620,
      life: 1.25,
      trail: 0
    });
    Z.Audio.throwStone();
    Z.data.stats.stonesThrown = (Z.data.stats.stonesThrown || 0) + 1;
    Z.track('stone', 1);
    Z.persist();
    updateHUD();
    makeNoise(player.x, player.y, 0.1);
  }

  function doEchoPing() {
    if (mode !== 'playing' || !player) return;
    if (echoCd > 0) {
      emitToast('پژواک هنوز آماده نیست... (' + fa(Math.ceil(echoCd)) + 'ث)', 'info', 900);
      Z.Audio.error();
      return;
    }
    echoCd = 18;
    echoPulse = 1;
    echoPulseX = player.x;
    echoPulseY = player.y;
    // reveal nearby area
    const cr = 7;
    const pc = Math.floor(player.x / TILE), pr = Math.floor(player.y / TILE);
    for (let dy = -cr; dy <= cr; dy++) {
      for (let dx = -cr; dx <= cr; dx++) {
        if (dx*dx + dy*dy > cr*cr) continue;
        const tx = pc + dx, ty = pr + dy;
        if (tx < 0 || ty < 0 || tx >= world.cols || ty >= world.rows) continue;
        explored[ty * world.cols + tx] = 1;
      }
    }
    mapOpen = true;
    if (refs.minimapWrap) refs.minimapWrap.hidden = false;
    Z.Audio.sting();
    Z.Audio.noise(0.5, 'bandpass', 900, 1.4, 0.08, 0.8);
    makeNoise(player.x, player.y, 1.25);
    shakeAmp = Math.max(shakeAmp, 0.35);
    spawnBurst(player.x, player.y, '#8bdac1', 18, 140);
    emitToast('پژواک صوتی فرستادی! اطراف نمایان شد... اما او هم شنید.', 'danger', 2200);
    updateHUD();
  }

  function stoneImpact(p) {
    Z.Audio.impact();
    makeNoise(p.x, p.y, 1.65);
    spawnBurst(p.x, p.y, '#d9c9a4', 7, 90);
    shakeAmp = Math.max(shakeAmp, 0.18);
    Z.bus.emit('stone-impact', { x: p.x, y: p.y });
  }

  function updateProjectiles(dt) {
    for (let i = projectiles.length - 1; i >= 0; i--) {
      const p = projectiles[i];
      p.life -= dt;
      p.trail -= dt;
      const nx = p.x + p.vx * dt;
      const ny = p.y + p.vy * dt;
      let hit = false;
      if (isWallCell(Math.floor(nx / TILE), Math.floor(p.y / TILE)) || isWallCell(Math.floor(p.x / TILE), Math.floor(ny / TILE))) {
        hit = true;
      } else {
        p.x = nx; p.y = ny;
      }
      if (p.trail <= 0) {
        p.trail = 0.035;
        particles.push({ x: p.x, y: p.y, vx: rand(-8, 8), vy: rand(-8, 8), life: 0.25, max: 0.25, r: rand(1, 2.2), color: '#cbbd9b' });
      }
      if (hit || p.life <= 0) {
        if (hit) stoneImpact(p);
        projectiles.splice(i, 1);
      }
    }
  }

  function spawnBurst(x, y, color, count, speed) {
    const n = settings().reduceFx ? Math.ceil(count * 0.35) : count;
    for (let i = 0; i < n; i++) {
      const a = rand(0, TAU), v = rand(speed * 0.2, speed);
      particles.push({
        x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
        life: rand(0.3, 0.75), max: 0.75, r: rand(1.1, 2.7), color
      });
    }
  }

  function updateParticles(dt) {
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life -= dt;
      if (p.life <= 0) { particles.splice(i, 1); continue; }
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.vx *= Math.pow(0.12, dt); p.vy *= Math.pow(0.12, dt);
    }
  }

  function triggerFlare() {
    flareT = 8;
    sanity = Math.min(100, sanity + 12);
    Z.Audio.flare();
    refs.flash.style.opacity = '0.55';
    setTimeout(() => { if (refs) refs.flash.style.opacity = '0'; }, 130);
    spawnBurst(player.x, player.y, '#ffe1a0', 22, 170);
    for (const e of entities) {
      const d = dist(e.x, e.y, player.x, player.y);
      if (d < 280) {
        e.state = 'search';
        e.huntTimer = 0;
        e.searchTimer = rand(4, 7);
        e.lastKnown = { x: e.x + rand(-240, 240), y: e.y + rand(-240, 240) };
        e.repath = 0;
        e.path = null;
      }
    }
    makeNoise(player.x, player.y, 0.8);
    updateHUD();
    emitToast('منور روشن شد. برای چند ثانیه همه‌جا روشن است.', 'good', 2400);
  }

  /* ---------- بازیکن ---------- */
  function updateCamera(dt) {
    if (!player) return;
    const k = 1 - Math.pow(0.0009, dt);
    camX = lerp(camX, player.x, k);
    camY = lerp(camY, player.y, k);
    const halfW = VW / (2 * ZOOM), halfH = VH / (2 * ZOOM);
    const mw = world.cols * TILE, mh = world.rows * TILE;
    if (mw > halfW * 2) camX = clamp(camX, halfW, mw - halfW); else camX = mw / 2;
    if (mh > halfH * 2) camY = clamp(camY, halfH, mh - halfH); else camY = mh / 2;
  }

  function readPad(dt) {
    if (!player || !navigator.getGamepads) return null;
    const pads = navigator.getGamepads();
    let gp = null;
    for (const p of pads) { if (p && p.connected) { gp = p; break; } }
    if (!gp) { padPrev = Object.create(null); return null; }
    const dz = v => Math.abs(v) < .18 ? 0 : v;
    const ax = dz(gp.axes[0] || 0), ay = dz(gp.axes[1] || 0);
    const rx = dz(gp.axes[2] || 0), ry = dz(gp.axes[3] || 0);
    if (rx || ry) {
      player.angle += rx * 2.4 * dt;
      pitch = clamp(pitch - ry * 1.6 * dt, -1.25, 1.25);
    }
    const btn = i => !!(gp.buttons[i] && gp.buttons[i].pressed);
    const edge = (i, fn) => {
      if (btn(i) && !padPrev[i]) { try { fn(); } catch (e) { } }
      padPrev[i] = btn(i);
    };
    edge(0, interact);
    edge(1, togglePause);
    edge(2, toggleFlash);
    edge(3, requestBag);
    edge(9, toggleMap);
    return { fwd: -ay, strafe: ax, sprint: btn(5) || btn(7) || btn(10), crouch: btn(4) };
  }

  function updatePlayer(dt) {
    if (!player) return;
    if (grabCd > 0) grabCd = Math.max(0, grabCd - dt);
    if (hiding) {
      readPad(dt);
      if (hideFrom) { player.x = hideFrom.x; player.y = hideFrom.y; }
      player.vx = 0; player.vy = 0;
      let da = player.angle - hideAngle;
      da = Math.atan2(Math.sin(da), Math.cos(da));
      const lim = 0.9;
      if (Math.abs(da) > lim) player.angle = hideAngle + Math.sign(da) * lim;
      player.aim = player.angle;
      sanity = clamp(sanity + (1.6 + mods().sanityRegen * 3.2) * dt, 5, 100);
      if (flareT > 0) flareT = Math.max(0, flareT - dt);
      if (echoCd > 0) echoCd = Math.max(0, echoCd - dt);
      if (echoPulse > 0) echoPulse = Math.max(0, echoPulse - dt * 0.8);
      updateCamera(dt);
      return;
    }
    if (channeling) {
      channelT += dt;
      refs.channelFill.style.width = Math.min(100, (channelT / CHANNEL_TIME) * 100) + '%';
      timers.powerNoise -= dt;
      if (timers.powerNoise <= 0) {
        timers.powerNoise = 0.5;
        makeNoise(player.x, player.y, 1.35);
      }
      if (channelT >= CHANNEL_TIME) completePower();
      updateCamera(dt);
      return;
    }

    const pad = readPad(dt);
    let fwd = 0, strafe = 0;
    if (keys.w || keys.arrowup) fwd += 1;
    if (keys.s || keys.arrowdown) fwd -= 1;
    if (keys.a || keys.arrowleft) strafe -= 1;
    if (keys.d || keys.arrowright) strafe += 1;
    if (touchMove.active) { fwd += -touchMove.y; strafe += touchMove.x; }
    if (pad) { fwd += pad.fwd; strafe += pad.strafe; }
    const moving = Math.abs(fwd) > 0.02 || Math.abs(strafe) > 0.02;
    if (moving) {
      const m = Math.hypot(fwd, strafe) || 1;
      fwd /= m; strafe /= m;
    }

    const crouch = !!keys.control || !!(pad && pad.crouch);
    const sprint = (!!keys.shift || !!(pad && pad.sprint) || (touchMove.active && Math.hypot(touchMove.x, touchMove.y) > 0.92)) && moving && !crouch && stamina > 1;
    if (sprint) {
      stamina = Math.max(0, stamina - 23 * dt);
      usedSprint = true;
    } else {
      stamina = Math.min(100, stamina + (crouch ? 9 : 14) * dt);
    }

    const baseSpeed = crouch ? 82 : sprint ? 248 : 154;
    const speed = baseSpeed * (1 + mods().moveSpeed);
    const prevX = player.x, prevY = player.y;
    const look = player.angle;

    /* شتاب و اصطکاک: حرکت نرم، توقف نرم، سرخوردن روی دیوار */
    let tx = 0, ty = 0;
    if (moving) {
      const dx = Math.cos(look) * fwd - Math.sin(look) * strafe;
      const dy = Math.sin(look) * fwd + Math.cos(look) * strafe;
      tx = dx * speed; ty = dy * speed;
    }
    // ????? ???? ????????: ???? ???? ?????? ???? ? ???? ???? ???? ?????
    const pcellNow = cellOf(player);
    const propNow = (world.props && world.props[pcellNow.y * world.cols + pcellNow.x]) || null;
    const surface = propNow ? propNow.type : 'wood';
    const surfaceDrag = surface === 'puddle' ? 0.82 : surface === 'blood' ? 0.88 : surface === 'papers' ? 0.9 : 1;
    if (moving) { tx *= surfaceDrag; ty *= surfaceDrag; }
    const accel = moving ? (sprint ? 15 : 11) : 16;
    const k = 1 - Math.exp(-accel * dt);
    player.vx += (tx - player.vx) * k;
    player.vy += (ty - player.vy) * k;
    const speedNow = Math.hypot(player.vx, player.vy);
    if (!moving && speedNow < 4.5) { player.vx = 0; player.vy = 0; }
    // ????? ???? ???? ?????? ???? ???????
    const maxSpeed = speed * 1.02;
    if (speedNow > maxSpeed && speedNow > 0.001) {
      const sc = maxSpeed / speedNow; player.vx *= sc; player.vy *= sc;
    }

    const stepDist = Math.hypot(player.vx, player.vy) * dt;
    const sub = Math.max(1, Math.min(8, Math.ceil(stepDist / (PLAYER_R * 0.45))));
    const sdt = dt / sub;
    for (let i = 0; i < sub; i++) {
      const nx = player.x + player.vx * sdt;
      if (!circleHitsWall(nx, player.y, PLAYER_R)) player.x = nx;
      else { player.vx = 0; } // ?????? ?????: ???? ????? ??? ???? ????
      const ny = player.y + player.vy * sdt;
      if (!circleHitsWall(player.x, ny, PLAYER_R)) player.y = ny;
      else { player.vy = 0; }
    }
    player.x = clamp(player.x, PLAYER_R, world.pixelW - PLAYER_R);
    player.y = clamp(player.y, PLAYER_R, world.pixelH - PLAYER_R);
    player.aim = player.angle;

    /* تله‌های زمینی: یک بار مسلح، بعد از برخورد باز می‌شوند */
    for (const t of traps) {
      if (t.armed === false) continue;
      if (dist(player.x, player.y, t.x, t.y) < 13) {
        t.armed = false;
        beginQte('trap', t);
        return;
      }
    }

    const moved = Math.hypot(player.x - prevX, player.y - prevY);
    player.stepAcc += moved;
    const stepLen = sprint ? 58 : crouch ? 74 : 52;
    if (player.stepAcc > stepLen) {
      player.stepAcc = 0;
      const noiseMul = 1 + mods().noise;
      const pcell = cellOf(player);
      const prop = (world.props && world.props[pcell.y * world.cols + pcell.x]) || null;
      const surf = prop ? prop.type : 'wood';
      Z.Audio.step(sprint ? 0.95 : crouch ? 0.16 : 0.5, crouch);
      if (!crouch && (surf === 'puddle' || surf === 'blood')) Z.Audio.drip();
      if (!crouch && surf === 'cable') Z.Audio.clank();
      if (surf === 'papers') makeNoise(player.x, player.y, 0.12 * noiseMul);
      makeNoise(player.x, player.y, (sprint ? 1.05 : crouch ? 0.1 : 0.46) * noiseMul);
      if (sprint) spawnBurst(player.x, player.y + 5, '#7f8b7c', 1, 25);
      if (surf === 'puddle') spawnBurst(player.x, player.y + 6, '#8fb8c9', 2, 30);
      if (surf === 'blood') spawnBurst(player.x, player.y + 6, '#7a2a24', 2, 28);
    }

    const lightOn = player.flashOn && battery > 0;
    if (lightOn) {
      battery = Math.max(0, battery - 1.12 * (run.cfg.batteryDrain || 1) * (1 + mods().batteryDrain) * dt);
      if (battery <= 0) {
        player.flashOn = false;
        emitToast('باتری تمام شد. تاریکی نزدیک است.', 'danger', 2600);
        Z.Audio.sting();
      }
    }

    if (flareT > 0) flareT = Math.max(0, flareT - dt);
    if (echoCd > 0) echoCd = Math.max(0, echoCd - dt);
    if (echoPulse > 0) echoPulse = Math.max(0, echoPulse - dt * 0.8);

    const near = nearestEntity();
    let ds = lightOn ? 0.38 : -1.55;
    ds += mods().sanityRegen * 3.2;
    ds -= clamp(1 - near.d / 430, 0, 1) * 5.4;
    if (near.entity && near.entity.state === 'hunt') ds -= 1.15;
    if (rage) ds -= 0.65;
    if (crouch) ds += 0.12;
    sanity = clamp(sanity + ds * dt, 5, 100);

    updateCamera(dt);
  }

  function updateEntity(e, dt) {
    if (e.attackCd > 0) e.attackCd -= dt;
    if (e.stuck > 0) e.stuck = Math.max(0, e.stuck - dt * 0.5);
    /* مدیر، دستیار معلم است: وقتی معلم شکار می‌کند، او هم مسیر صدا را می‌بندد. */
    if (e.kind === 'modir') {
      let lead = null;
      for (const o of entities) {
        if (o !== e && o.kind === 'moalem' && (o.state === 'hunt' || rage)) { lead = o; break; }
      }
      if (lead && e.state !== 'hunt') {
        e.state = 'hunt';
        e.lastKnown = lead.lastKnown ? { x: lead.lastKnown.x, y: lead.lastKnown.y } : { x: player.x, y: player.y };
        e.huntTimer = Math.max(e.huntTimer, 2.4);
        e.repath = 0;
      }
    }

    if (rage) {
      e.state = 'hunt';
      e.lastKnown = { x: player.x, y: player.y };
      e.huntTimer = 9999;
    }

    /* وقتی بازیکن در میدان دید است، شکارچی مسیرش را زنده نگه میدارد */
    const seesPlayer = mode === 'playing' && !hiding &&
      !!player && dist(e.x, e.y, player.x, player.y) < 620 &&
      hasLOS(e.x, e.y, player.x, player.y);
    if (seesPlayer && (e.state === 'hunt' || rage)) {
      e.lastKnown = { x: player.x, y: player.y };
      e.huntTimer = Math.max(e.huntTimer, 1.8);
      e.repath = Math.min(e.repath, 0.18);
    }

    if (e.state === 'hunt') {
      e.huntTimer -= dt;
      if (e.huntTimer <= 0) {
        e.state = 'search';
        e.searchTimer = rand(3.5, 6);
        e.searchTarget = e.lastKnown ? cellOf(e.lastKnown) : cellOf(e);
        e.path = null;
        e.targetCell = null;
        e.repath = 0;
      }
    } else if (e.state === 'search') {
      e.searchTimer -= dt;
      if (e.searchTimer <= 0) {
        e.state = 'wander';
        e.path = null;
        e.targetCell = null;
        e.repath = 0;
        e.wanderTimer = 0;
      }
    }

    if (flareT > 0) {
      const d = dist(e.x, e.y, player.x, player.y);
      if (d < 250 && e.state === 'hunt') {
        e.state = 'search';
        e.searchTimer = rand(1.4, 2.6);
        e.lastKnown = { x: e.x + rand(-140, 140), y: e.y + rand(-140, 140) };
        e.path = null;
        e.repath = 0;
      }
    }

    e.repath -= dt;
    if (e.repath <= 0) {
      e.repath = e.state === 'hunt' ? rand(0.28, 0.42) : rand(0.65, 1.05);
      let target = null;
      if (e.state === 'hunt' && e.lastKnown) {
        target = cellOf(e.lastKnown);
      } else if (e.state === 'search') {
        if (!e.searchTarget) e.searchTarget = cellOf(e);
        target = e.searchTarget;
      } else {
        if (e.wanderTimer <= 0 || !e.wanderTarget) {
          const f = pick(world.floors);
          e.wanderTarget = { x: f.x, y: f.y };
          e.wanderTimer = rand(5, 9);
        }
        target = e.wanderTarget;
      }
      if (target) {
        const same = e.targetCell && e.targetCell.x === target.x && e.targetCell.y === target.y;
        if (!same || !e.path) {
          const here = cellOf(e);
          const p = bfsPath(here.x, here.y, target.x, target.y);
          if (p && p.length > 0) {
            e.path = p;
            e.pathIdx = 0;
            e.targetCell = target;
          } else {
            e.path = null;
            e.targetCell = null;
            if (e.state === 'search') e.searchTarget = pickNearCell(here.x, here.y, 6);
            if (e.state === 'wander') e.wanderTimer = 0;
          }
        }
      }
    }

    if (e.state === 'search' && e.targetCell && (!e.path || e.path.length === 0)) {
      e.searchTarget = pickNearCell(e.targetCell.x, e.targetCell.y, 6);
      e.path = null;
      e.targetCell = null;
    }

    const variantMul = e.variant === 1 ? 1.06 : e.variant === 2 ? 0.94 : 1;
    const kindMul = e.kind === 'modir' ? 0.88 : 1;
    const speed = (rage ? 174 : e.state === 'hunt' ? 154 : e.state === 'search' ? 80 : 46) *
      (run.cfg.enemySpeed || 1) * variantMul * kindMul;
    if (e.path && e.pathIdx < e.path.length) {
      const closeSight = !!seesPlayer && dist(e.x, e.y, player.x, player.y) < TILE * 3;
      /* صاف کردن مسیر: گرههایی که مستقیم دیده میشوند حذف میشوند */
      if (!closeSight) {
        while (e.pathIdx + 1 < e.path.length) {
          const nn = e.path[e.pathIdx + 1];
          const sx = nn.x * TILE + TILE / 2, sy = nn.y * TILE + TILE / 2;
          const midX = (e.x + sx) / 2, midY = (e.y + sy) / 2;
          if (!circleHitsWall(sx, sy, ENTITY_R) && !circleHitsWall(midX, midY, ENTITY_R) &&
              hasLOS(e.x, e.y, sx, sy)) e.pathIdx++;
          else break;
        }
      }
      const node = e.path[e.pathIdx];
      const wx = closeSight ? player.x : node.x * TILE + TILE / 2;
      const wy = closeSight ? player.y : node.y * TILE + TILE / 2;
      const dx = wx - e.x, dy = wy - e.y;
      const d = Math.hypot(dx, dy);
      const turn = 1 - Math.exp(-(e.state === 'hunt' || rage ? 13 : 8) * dt);
      e.vx += ((d > 0.001 ? dx / d * speed : 0) - e.vx) * turn;
      e.vy += ((d > 0.001 ? dy / d * speed : 0) - e.vy) * turn;
      const vlen = Math.hypot(e.vx, e.vy);
      if (vlen > speed) { e.vx = e.vx / vlen * speed; e.vy = e.vy / vlen * speed; }
      const mx = e.vx * dt, my = e.vy * dt;
      const moved = Math.hypot(mx, my);
      if (!closeSight && d <= Math.max(2, speed * dt * 1.3)) {
        if (!circleHitsWall(wx, e.y, ENTITY_R)) e.x = wx;
        if (!circleHitsWall(e.x, wy, ENTITY_R)) e.y = wy;
        e.vx *= 0.65; e.vy *= 0.65;
        e.pathIdx++;
        if (e.pathIdx >= e.path.length) { e.path = null; e.targetCell = null; }
      } else {
        let blocked = false;
        const nx = e.x + mx;
        if (!circleHitsWall(nx, e.y, ENTITY_R)) e.x = nx; else { e.vx = 0; blocked = true; }
        const ny = e.y + my;
        if (!circleHitsWall(e.x, ny, ENTITY_R)) e.y = ny; else { e.vy = 0; blocked = true; }
        if (blocked) {
          const p = pushOutOfWalls(e.x, e.y, ENTITY_R);
          e.x = p.x; e.y = p.y;
          e.stuck += dt;
          if (e.stuck > 0.3) {
            e.stuck = 0; e.path = null; e.targetCell = null; e.repath = 0;
            const here = cellOf(e);
            e.searchTarget = pickNearCell(here.x, here.y, 3);
            e.wanderTarget = e.searchTarget; e.wanderTimer = 0;
          }
        } else if (e.stuck > 0) e.stuck = Math.max(0, e.stuck - dt * 2);
      }
      if (moved > 0.05) e.face = angleLerp(e.face, Math.atan2(my, mx), 1 - Math.exp(-12 * dt));
      e.moveAcc += moved;
      e.dragAcc += moved;
      const ed = dist(e.x, e.y, player.x, player.y);
      if (e.dragAcc > 76 && ed < 520) {
        e.dragAcc = 0;
        Z.Audio.drag(clamp(1 - ed / 560, 0, 1));
      }
    } else {
      const decay = Math.max(0, 1 - dt * 6);
      e.vx *= decay; e.vy *= decay;
    }
    /* جداسازی موجودها از هم و از دیوار (فیزیک ساده) */
    /* جداسازی متقارن: موجودها روی هم نمیروند و در گوشهها گیر نمیکنند */
    for (const o of entities) {
      if (o === e) continue;
      const dx2 = e.x - o.x, dy2 = e.y - o.y;
      const dd = Math.hypot(dx2, dy2);
      if (dd < 0.0001) { e.x += 0.5; o.x -= 0.5; continue; }
      if (dd < ENTITY_SEP) {
        const push = (ENTITY_SEP - dd) * 0.4;
        const px = dx2 / dd * push, py = dy2 / dd * push;
        if (!circleHitsWall(e.x + px, e.y + py, ENTITY_R)) { e.x += px; e.y += py; }
        if (!circleHitsWall(o.x - px, o.y - py, ENTITY_R)) { o.x -= px; o.y -= py; }
      }
    }
    const fixed = pushOutOfWalls(e.x, e.y, ENTITY_R);
    e.x = fixed.x; e.y = fixed.y;

    const ed = dist(e.x, e.y, player.x, player.y);
    const lethal = e.kind !== 'modir' || e.state === 'hunt';
    if (ed < ENTITY_ATTACK_R && mode === 'playing' && lethal && !hiding && grabCd <= 0 && e.attackCd <= 0) {
      e.attackCd = 1.2;
      beginQte('grab', e);
    }
  }

  function updateEntities(dt) {
    for (const e of entities) {
      if (mode !== 'playing') return;
      updateEntity(e, dt);
    }
  }

  /* ---------- امواج بقا و باتری‌های تازه ---------- */
  function spawnSurvivalWave() {
    if (entities.length >= 8) return;
    const cands = world.floors.filter(f =>
      dist(f.x, f.y, player.x / TILE, player.y / TILE) > 13
    );
    if (!cands.length) return;
    for (let i = 0; i < 2 && entities.length < 8; i++) {
      const spot = findEntityCell(cands, TILE * 13);
      const k = entities.length % 2 === 1 ? 'modir' : 'moalem';
      entities.push(makeEntity(spot.x, spot.y, entities.length % 3, k));
    }
    Z.Audio.sting();
    emitToast('یک موجود دیگر بیدار شد. صدای قدم‌هایش را می‌شنوی؟', 'danger', 3200);
  }

  function spawnBatteryPickup() {
    const cands = world.floors.filter(f => {
      const d = dist(f.x, f.y, player.x / TILE, player.y / TILE);
      return d > 7 && d < 24;
    });
    if (!cands.length) return;
    const c = pick(cands);
    items.push({
      type: 'battery', cx: c.x, cy: c.y,
      x: c.x * TILE + TILE / 2, y: c.y * TILE + TILE / 2,
      taken: false, phase: rand(0, TAU), spawned: true
    });
  }

  /* =========================================================
     تعامل با جهان، یادداشت، صندوق و نتیجهٔ اجرا
     ========================================================= */
  function hideOverlays() {
    ['noteModal', 'chestOverlay', 'pauseScreen', 'deathScreen', 'winScreen', 'qteWrap', 'hideWrap'].forEach(id => {
      const el = Z.$(id);
      if (el) el.hidden = true;
    });
    hideQte();
    hiding = null; hideFrom = null;
    document.body.classList.remove('hiding');
  }

  function openNote(it) {
    const note = Z.NOTES[it.noteIndex] || Z.NOTES[0];
    if (!note) return;
    it.taken = true;
    notesRead++;
    const st = Z.data.stats;
    st.notesFound = (st.notesFound || 0) + 1;
    Z.track('note', 1);
    Z.checkAchievements();
    Z.Audio.note();
    mode = 'note';
    clearKeys();
    const title = Z.$('noteTitle'), body = Z.$('noteBody'), sign = Z.$('noteSign');
    if (title) title.textContent = note.title;
    if (body) body.innerHTML = note.paras.map(p => '<p>' + p + '</p>').join('');
    if (sign) sign.textContent = note.sign || '';
    const modal = Z.$('noteModal');
    if (modal) modal.hidden = false;
    Z.bus.emit('engine-note', { note });
    Z.bus.emit('note-open', { note });
    updateObjective();
    updateHUD();
    saveRun();
  }

  function closeNote() {
    if (mode !== 'note') return;
    const modal = Z.$('noteModal');
    if (modal) modal.hidden = true;
    mode = 'playing';
    lastFrame = performance.now();
    Z.bus.emit('note-close');
  }

  function statHTML(label, value) {
    return '<div class="stat"><b>' + value + '</b><span>' + label + '</span></div>';
  }

  function updatePrompt() {
    if (!player || mode !== 'playing' && mode !== 'paused') return;
    if (channeling) { setPrompt(''); return; }
    if (hiding) { setPrompt(''); return; }
    const it = nearestUncollectedItem(INTERACT_R);
    const ch = nearestChest(INTERACT_R + 10);
    const hd = nearestHide(INTERACT_R + 8);
    const lk = nearestLocker(INTERACT_R + 8);
    const sd = secret && !secret.door.open && dist(player.x, player.y, secret.px, secret.py) < INTERACT_R + 8 ? secret : null;
    let html = '', kind = '';
    if (it) {
      const labels = {
        fuse: 'برداشتن فیوز', battery: 'برداشتن باتری', note: 'خواندن یادداشت',
        coin: 'برداشتن سکه', stone: 'برداشتن سنگ', relic: 'برداشتن یادگار'
      };
      html = '<kbd>E</kbd> ' + (labels[it.type] || 'برداشتن');
      kind = 'item:' + it.type;
    } else if (ch) {
      html = '<kbd>E</kbd> باز کردن صندوق ' + (Z.CHESTS[ch.type] ? Z.CHESTS[ch.type].name : '');
      kind = 'chest';
    } else if (hd) {
      html = '<kbd>E</kbd> پنهان شدن در کمد';
      kind = 'hide';
    } else if (sd) {
      html = '<kbd>E</kbd> باز کردن درِ قفل‌شده';
      kind = 'secret';
    } else if (lk) {
      html = '<kbd>E</kbd> گشتن کشو';
      kind = 'locker';
    } else if (shop && dist(player.x, player.y, shop.x, shop.y) < INTERACT_R + 10) {
      html = '<kbd>E</kbd> باجهٔ خرید — باتری و آیتم بخر';
      kind = 'shop';
    } else if (checkpoint && !checkpoint.used && dist(player.x, player.y, checkpoint.x, checkpoint.y) < INTERACT_R) {
      html = '<kbd>E</kbd> استراحت در نور چراغ — ذخیرهٔ بازی';
      kind = 'checkpoint';
    } else if (dist(player.x, player.y, breaker.x, breaker.y) < INTERACT_R) {
      kind = 'breaker';
      if (powerOn) html = 'برق وصل است.';
      else if (fusesHeld >= (run.cfg.fuses || 0)) html = '<kbd>E</kbd> وصل کردن برق دروازه';
      else html = 'فیوز کم داری — ' + fa(fusesHeld) + ' از ' + fa(run.cfg.fuses || 0);
    } else if (dist(player.x, player.y, gate.x, gate.y) < INTERACT_R + 18) {
      kind = 'gate';
      html = powerOn ? '<kbd>E</kbd> عبور از دروازه' : 'دروازهٔ بی‌برق. اول تابلو برق را وصل کن.';
    }
    if (kind !== lastPromptKind) {
      lastPromptKind = kind;
      setPrompt(html);
    } else if (html && promptHTML !== html) {
      setPrompt(html);
    }
  }

  /* ---------- مخفی‌گاه و تله (QTE) ---------- */
  function hideIn(h) {
    if (!h || hiding || mode !== 'playing') return;
    hiding = h;
    hideFrom = { x: player.x, y: player.y };
    hideAngle = Math.PI / 2 - (h.rot || 0);
    player.angle = hideAngle;
    player.aim = hideAngle;
    player.vx = 0; player.vy = 0;
    player.flashOn = false;
    pitch = 0;
    document.body.classList.add('hiding');
    if (refs.hideWrap) refs.hideWrap.hidden = false;
    setPrompt('');
    Z.Audio.click();
    emitToast('در کمد پنهان شدی. E برای بیرون آمدن.', 'info', 2400);
    updateHUD();
  }

  function unhide() {
    if (!hiding) return;
    const h = hiding;
    hiding = null;
    const front = (h.rot || 0);
    const cand = [
      hideFrom || { x: h.x, y: h.y },
      { x: h.x + Math.sin(front) * 34, y: h.y + Math.cos(front) * 34 },
      { x: h.x - Math.sin(front) * 28, y: h.y - Math.cos(front) * 28 }
    ];
    let placed = false;
    for (const c of cand) {
      const px = clamp(c.x, PLAYER_R, world.pixelW - PLAYER_R);
      const py = clamp(c.y, PLAYER_R, world.pixelH - PLAYER_R);
      if (!circleHitsWall(px, py, PLAYER_R)) { player.x = px; player.y = py; placed = true; break; }
    }
    if (!placed) { player.x = clamp(h.x, PLAYER_R, world.pixelW - PLAYER_R); player.y = clamp(h.y, PLAYER_R, world.pixelH - PLAYER_R); }
    player.angle = hideAngle;
    player.aim = hideAngle;
    player.vx = 0; player.vy = 0;
    hideFrom = null;
    grabCd = Math.max(grabCd, 1.2);
    document.body.classList.remove('hiding');
    if (refs.hideWrap) refs.hideWrap.hidden = true;
    Z.Audio.click();
    makeNoise(player.x, player.y, 0.32);
    emitToast('از کمد بیرون آمدی.', 'info', 1400);
    updateHUD();
    updatePrompt();
  }

  const QTE_TUNE = {
    story: { need: 6, time: 3.4 },
    survival: { need: 8, time: 3.2 },
    challenge: { need: 9, time: 3.0 },
    free: { need: 7, time: 3.2 },
    nightmare: { need: 13, time: 2.5 }
  };

  function qteTune() {
    return QTE_TUNE[(run && run.mode) || 'story'] || QTE_TUNE.story;
  }

  function beginQte(kind, source) {
    if (qte || !player || mode !== 'playing') return;
    if (channeling) {
      channeling = false; channelT = 0;
      if (refs.channelWrap) refs.channelWrap.hidden = true;
    }
    const t = qteTune();
    qte = { kind, src: source || null, need: t.need, presses: 0, time: t.time, max: t.time };
    qtePadPrev = false;
    mode = 'qte';
    clearKeys();
    setPrompt('');
    if (document.exitPointerLock) { try { document.exitPointerLock(); } catch (err) { } }
    if (refs.qteWrap) refs.qteWrap.hidden = false;
    if (refs.qteTitle) {
      refs.qteTitle.textContent = kind === 'grab' ? 'دستش به تو رسید!' : 'پایت در تله گیر کرد!';
    }
    if (refs.qteHint) {
      refs.qteHint.textContent = kind === 'grab'
        ? 'E را پشت سر هم بزن تا آزاد شوی'
        : 'E را پشت سر هم بزن تا تله را باز کنی';
    }
    updateQteHud();
    shakeAmp = Math.max(shakeAmp, 0.9);
    try { Z.Audio.sting(); } catch (err) { }
    updateHUD();
  }

  function updateQteHud() {
    if (!qte || !refs) return;
    if (refs.qteFill) refs.qteFill.style.width = Math.min(100, (qte.presses / qte.need) * 100) + '%';
    if (refs.qteTime) refs.qteTime.textContent = fa(Math.max(0, qte.time).toFixed(1));
  }

  function hideQte() {
    qte = null;
    qtePadPrev = false;
    if (refs && refs.qteWrap) refs.qteWrap.hidden = true;
  }

  function pressQte() {
    if (!qte || mode !== 'qte') return;
    qte.presses++;
    if (qte.presses >= qte.need) { finishQte(true); return; }
    try { Z.Audio.click(); } catch (err) { }
    updateQteHud();
  }

  function updateQte(dt) {
    if (!qte) return;
    if (navigator.getGamepads) {
      let gp = null;
      const pads = navigator.getGamepads();
      for (const p of pads) { if (p && p.connected) { gp = p; break; } }
      const pressed = !!(gp && gp.buttons && gp.buttons[0] && gp.buttons[0].pressed);
      if (pressed && !qtePadPrev) pressQte();
      qtePadPrev = pressed;
      if (!qte) return;
    }
    qte.time -= dt;
    updateQteHud();
    if (qte.time <= 0) finishQte(false);
  }

  function finishQte(ok) {
    if (!qte) return;
    const q = qte;
    hideQte();
    mode = 'playing';
    lastFrame = performance.now();
    if (q.kind === 'grab') {
      if (ok) {
        const e = q.src;
        if (e) {
          const ang = Math.atan2(e.y - player.y, e.x - player.x);
          const tx = e.x + Math.cos(ang) * 70;
          const ty = e.y + Math.sin(ang) * 70;
          const safe = pushOutOfWalls(tx, ty, ENTITY_R);
          if (!circleHitsWall(safe.x, safe.y, ENTITY_R)) { e.x = safe.x; e.y = safe.y; }
          else { e.x = player.x + Math.cos(ang) * 48; e.y = player.y + Math.sin(ang) * 48; const s2 = pushOutOfWalls(e.x, e.y, ENTITY_R); e.x = s2.x; e.y = s2.y; }
          e.vx = Math.cos(ang) * 90; e.vy = Math.sin(ang) * 90;
          e.stuck = 0; e.attackCd = 1.4;
          player.vx -= Math.cos(ang) * 26; player.vy -= Math.sin(ang) * 26;
        }
        grabCd = 2.6;
        stamina = Math.max(0, stamina - 30);
        sanity = clamp(sanity - 4, 5, 100);
        makeNoise(player.x, player.y, 0.55);
        if (e) {
          /* بعد از سروصدا، موجودِ گروگان‌گیر را گیج و مشغول جست‌وجو کن */
          e.state = 'search';
          e.huntTimer = 0;
          e.searchTimer = rand(3.5, 5.5);
          e.searchTarget = null;
          e.lastKnown = { x: player.x + rand(-200, 200), y: player.y + rand(-200, 200) };
          e.repath = 0;
          e.path = null;
        }
        try { Z.Audio.checkpoint(); } catch (err) { }
        emitToast('از دستش فرار کردی. صدایش را گم کن.', 'good', 2200);
        Z.bus.emit('engine-qte', { kind: q.kind, ok: true });
      } else {
        Z.bus.emit('engine-qte', { kind: q.kind, ok: false });
        if (!useKarimiRescue('grab')) die('دستهایش دور گلویت بسته شد.');
        return;
      }
    } else {
      sanity = clamp(sanity - (ok ? 6 : 18), 5, 100);
      makeNoise(player.x, player.y, ok ? 0.5 : 1.1);
      if (ok) {
        stamina = Math.max(0, stamina - 18);
        try { Z.Audio.pickup(); } catch (err) { }
        emitToast('تله را باز کردی. خون روی زمین نیست.', 'good', 1900);
      } else {
        stamina = 0;
        shakeAmp = Math.max(shakeAmp, 1.2);
        try { Z.Audio.sting(); } catch (err) { }
        emitToast('تله پایت را زخمی کرد. لنگان راه می‌روی.', 'danger', 2600);
      }
      updateHUD();
      saveRun();
      Z.bus.emit('engine-qte', { kind: q.kind, ok });
    }
    showFpsHint(true);
  }

  function interact() {
    if (mode !== 'playing' || !player || channeling) return;
    wakeAudio();
    if (hiding) { unhide(); return; }
    const it = nearestUncollectedItem(INTERACT_R);
    if (it) { pickupItem(it); return; }
    const ch = nearestChest(INTERACT_R + 10);
    if (ch) { openWorldChest(ch); return; }
    const hd = nearestHide(INTERACT_R + 8);
    if (hd) { hideIn(hd); return; }
    if (secret && !secret.door.open && dist(player.x, player.y, secret.px, secret.py) < INTERACT_R + 8) {
      openSecretDoor(); return;
    }
    const lk = nearestLocker(INTERACT_R + 8);
    if (lk) { openLocker(lk); return; }
    if (shop && dist(player.x, player.y, shop.x, shop.y) < INTERACT_R + 10) {
      openShop(); return;
    }
    if (checkpoint && !checkpoint.used && dist(player.x, player.y, checkpoint.x, checkpoint.y) < INTERACT_R) {
      restAtCheckpoint();
      return;
    }
    if (dist(player.x, player.y, breaker.x, breaker.y) < INTERACT_R) {
      if (powerOn) { emitToast('برق از قبل وصل است.', 'info', 1600); return; }
      if (fusesHeld < (run.cfg.fuses || 0)) {
        Z.Audio.error();
        emitToast('هنوز ' + fa((run.cfg.fuses || 0) - fusesHeld) + ' فیوز کم داری.', 'danger', 2200);
        return;
      }
      startChannel();
      return;
    }
    if (dist(player.x, player.y, gate.x, gate.y) < INTERACT_R + 18) {
      if (powerOn) winRun();
      else {
        Z.Audio.error();
        emitToast('دروازه بی‌برق است. تابلو برق نزدیک دروازه است.', 'danger', 2400);
      }
    }
  }

  function pickupItem(it) {
    if (!it || it.taken) return;
    const p = { x: it.x, y: it.y };
    switch (it.type) {
      case 'fuse':
        it.taken = true;
        fusesHeld++;
        Z.data.stats.fusesFound = (Z.data.stats.fusesFound || 0) + 1;
        Z.track('fuse', 1);
        Z.Audio.fuse();
        spawnBurst(p.x, p.y, '#f4c069', 12, 90);
        emitToast('فیوز برداشته شد (' + fa(fusesHeld) + ' از ' + fa(run.cfg.fuses || 0) + ').', 'good', 1800);
        if (fusesHeld >= (run.cfg.fuses || 0)) emitToast('همهٔ فیوزها را داری. به تابلو برق برو.', 'gold', 3000);
        break;
      case 'battery':
        it.taken = true;
        if (Z.addItem('battery', 1, { silent: true })) {
          Z.bus.emit('item-gain', { id: 'battery', qty: 1 });
          emitToast('باتری یدکی برداشته شد.', 'good', 1600);
        } else {
          battery = clamp(battery + 20, 0, 100);
          emitToast('کوله پر بود؛ باتری همین‌جا شارژ شد.', 'info', 1800);
        }
        Z.Audio.pickup();
        spawnBurst(p.x, p.y, '#b5f5e4', 8, 70);
        break;
      case 'note':
        Z.Audio.note();
        openNote(it);
        return;
      case 'coin': {
        it.taken = true;
        const amount = Math.round((it.amount || 12) * (1 + mods().coinBonus));
        coinsRun += amount;
        Z.addCoins(amount, { track: true });
        Z.Audio.coin();
        spawnBurst(p.x, p.y, '#f4c069', 7, 65);
        emitToast(fa(amount) + ' سکه برداشته شد.', 'gold', 1200);
        break;
      }
      case 'stone':
        it.taken = true;
        stones++;
        Z.Audio.pickup();
        spawnBurst(p.x, p.y, '#cbbd9b', 5, 60);
        emitToast('یک سنگ برداشته شد. با Q پرتابش کن.', 'info', 1600);
        break;
      case 'relic':
        it.taken = true;
        if (Z.addItem(it.itemId, 1)) {
          const def = Z.ITEMS[it.itemId];
          emitToast('یادگار پیدا شد: ' + (def ? def.name : 'یادگار'), 'gold', 2400);
        }
        if (it.secret) {
          secretFound = true;
          emitToast('پشت در پنهان، حقیقتی بود که کسی نخواست بخواند.', 'gold', 3600);
          Z.Audio.checkpoint();
        }
        Z.Audio.pickup();
        spawnBurst(p.x, p.y, it.secret ? '#ffd487' : '#c08bff', 14, 95);
        break;
      default:
        it.taken = true;
    }
    updateHUD();
    updateObjective();
    saveRun();
  }


  /* ---------- SHOP KIOSK ---------- */
  const SHOP_ITEMS = [
    { id: 'battery',      name: 'باتری',            desc: 'شارژ چراغ‌قوه رو سریع برمی‌گردونه.', price: 45,  icon: 'battery' },
    { id: 'stone',        name: 'سنگ پرت‌کردنی',    desc: 'برای حواس‌پرتی دشمن. نجات‌بخش وقتی گیر افتادی.', price: 30,  icon: 'stone' },
    { id: 'medkit',       name: 'کیت درمان',        desc: 'آرامش رو بالا می‌بره و نفس رو برمی‌گردونه.', price: 85,  icon: 'medkit' },
    { id: 'energy_drink', name: 'نوشابه انرژی‌زا',  desc: 'یه شارژ خوب برای ادامه دادن.', price: 70,  icon: 'bolt' },
    { id: 'flare',        name: 'منور',             desc: 'یه لحظهٔ امن و نورانی می‌سازه.', price: 110, icon: 'flare' },
    { id: 'map_scrap',    name: 'تکه نقشه',         desc: 'نقشه رو لو می‌ده و مسیر رو راحت‌تر می‌کنه.', price: 120, icon: 'map' }
  ];

  function openShop() {
    if (!run || mode !== 'playing') return;
    mode = 'shop';
    clearKeys();
    renderShop();
    const modal = Z.$('modalRoot');
    if (modal) modal.hidden = false;
  }
  function closeShop() {
    if (mode !== 'shop') return;
    const modal = Z.$('modalRoot');
    if (modal) modal.hidden = true;
    mode = 'playing';
    saveRun();
  }
  const esc = (v) => (Z.U && Z.U.escapeHTML ? Z.U.escapeHTML(v) : String(v ?? ''));
  function renderShop() {
    const modal = Z.$('modalRoot');
    const card = Z.$('modalCard');
    if (!modal || !card) return;
    const coins = (Z.data && Z.data.profile) ? Z.data.profile.coins : 0;
    card.className = 'modal-card wide shop-card';
    card.innerHTML = `<div class="modal-head"><div><h2>باجهٔ خرید خانه</h2><p>با سکه‌هات بخر و زنده بمون. خرید فوری داخل کوله ذخیره میشه.</p></div>
      <button class="modal-close" data-shop="close" aria-label="بستن">${Z.UI && Z.UI.icon ? Z.UI.icon('close') : '×'}</button></div>
      <div class="shop-balance">سکهٔ شما: <b class="gold-text">${fa(coins)}</b> ${Z.UI && Z.UI.icon ? Z.UI.icon('coin') : ''}</div>
      <div class="shop-grid">${SHOP_ITEMS.map(it => {
        const owned = Z.itemCount ? Z.itemCount(it.id) : 0;
        const can = coins >= it.price;
        return `<div class="shop-item ${can ? '' : 'no-money'}">
          <div class="shop-item-icon">${Z.UI && Z.UI.icon ? Z.UI.icon(it.icon) : ''}</div>
          <div class="shop-item-body">
            <b>${esc(it.name)}</b>
            <p>${esc(it.desc)}</p>
            <div class="shop-item-meta"><span class="chip gold">${fa(it.price)} سکه</span><span class="chip">دارید: ${fa(owned)}</span></div>
          </div>
          <button class="btn ${can ? 'primary' : 'ghost'} sm" data-shop-buy="${it.id}" ${can ? '' : 'disabled'}>خرید</button>
        </div>`;
      }).join('')}</div>
      <div class="shop-foot"><span class="muted small">نکته: باتری/آیتم‌ها رو بعداً با کلیدهای عددی یا کوله استفاده کن.</span><button class="btn ghost" data-shop="close">بستن</button></div>`;
    modal.hidden = false;
  }
  function buyShopItem(id) {
    const it = SHOP_ITEMS.find(x => x.id === id);
    if (!it || !Z.data || !Z.data.profile) return;
    if ((Z.data.profile.coins || 0) < it.price) {
      emitToast('سکه کافی نداری.', 'danger', 1600); renderShop(); return;
    }
    Z.data.profile.coins -= it.price;
    const added = Z.addItem ? Z.addItem(it.id, 1, { silent: true }) : false;
    if (!added) {
      Z.data.profile.coins += it.price;
      Z.persist();
      emitToast('کوله جا نداره!', 'danger', 1600); renderShop(); return;
    }
    Z.persist();
    try { Z.Audio.coin(); } catch(e){}
    emitToast(it.name + ' خریدی! (' + fa(it.price) + ' سکه)', 'good', 1800);
    updateHUD();
    renderShop();
    Z.bus.emit('coins-changed');
  }
  function openLocker(l) {
    if (!l || l.looted || mode !== 'playing') return;
    l.looted = true;
    Z.Audio.chestRattle();
    const roll = Math.random();
    if (roll < 0.28) {
      if (Z.addItem('battery', 1, { silent: true })) emitToast('داخل کشو یک باتری بود.', 'good', 1800);
      else { battery = clamp(battery + 15, 0, 100); emitToast('باتری پیدا کردی و همان‌جا استفاده شد.', 'good', 1800); }
    } else if (roll < 0.52) {
      stones += 1; emitToast('یک سنگ داخل کشو بود.', 'info', 1700);
    } else if (roll < 0.72) {
      const amount = randi(8, 18); coinsRun += amount; Z.addCoins(amount, { track: true }); emitToast(fa(amount) + ' سکه پیدا کردی.', 'gold', 1600);
    } else if (roll < 0.86) {
      sanity = clamp(sanity + 8, 5, 100); emitToast('یادداشت قدیمی‌ای بود. کمی آرام شدی.', 'good', 1800);
    } else {
      emitToast('کشو خالی بود... فقط گرد و غبار.', 'info', 1600);
    }
    spawnBurst(l.x, l.y, '#c8a46a', 8, 70);
    updateHUD(); updateObjective(); saveRun();
  }

  function openWorldChest(c) {
    if (!c || c.taken || mode !== 'playing') return;
    c.taken = true;
    mode = 'chest';
    clearKeys();
    pendingChest = c;
    const res = Z.openChest(c.type, { free: true });
    if (!res.ok) {
      mode = 'playing';
      emitToast(res.msg || 'صندوق باز نشد.', 'danger', 2000);
      return;
    }
    Z.Audio.chestRattle();
    setTimeout(() => { if (Z.Audio) Z.Audio.chestOpen(); }, 260);
    spawnBurst(c.x, c.y, chestColor(c.type), 18, 120);
    updateHUD();
    updateObjective();
    saveRun();
    Z.bus.emit('chest-open', {
      type: c.type, chest: res.chest, rewards: res.rewards, source: 'world'
    });
  }

  function finishChest() {
    if (mode !== 'chest') return;
    const overlay = Z.$('chestOverlay');
    if (overlay) overlay.hidden = true;
    pendingChest = null;
    mode = 'playing';
    lastFrame = performance.now();
    Z.bus.emit('chest-closed');
  }

  function requestBag() {
    if (mode === 'playing') {
      togglePause();
      Z.bus.emit('request-bag');
    } else if (mode === 'paused') {
      Z.bus.emit('request-bag');
    }
  }

  function togglePause() {
    if (mode === 'playing') {
      mode = 'paused';
      clearKeys();
      saveRun();
      if (document.exitPointerLock) { try { document.exitPointerLock(); } catch (err) { } }
      hideFpsHint();
      Z.Audio.setDuck(0.35);
      Z.Audio.uiClick();
      const card = Z.$('pauseStats');
      if (card) {
        card.innerHTML =
          statHTML('زمان', faClock(playTime)) +
          statHTML('فیوز', fa(fusesHeld) + '/' + fa(run.cfg.fuses || 0)) +
          statHTML('کاوش', fa(exploredPct()) + '٪');
      }
      const ps = Z.$('pauseScreen');
      if (ps) ps.hidden = false;
      Z.bus.emit('engine-pause', getRunInfo());
    } else if (mode === 'paused') {
      mode = 'playing';
      lastFrame = performance.now();
      showFpsHint(true);
      Z.Audio.setDuck(1);
      Z.Audio.uiClick();
      const ps = Z.$('pauseScreen');
      if (ps) ps.hidden = true;
      Z.bus.emit('engine-resume');
    }
  }

  function reportPlaytime() {
    if (playTime > reportedTime) {
      Z.recordPlaytime(playTime - reportedTime);
      reportedTime = playTime;
    }
  }

  function runStatsHTML() {
    return statHTML('زمان', faClock(playTime)) +
      statHTML('فیوز', fa(fusesHeld) + '/' + fa(run.cfg.fuses || 0)) +
      statHTML('یادداشت', fa(notesRead)) +
      statHTML('کاوش', fa(exploredPct()) + '٪') +
      statHTML('سکه', fa(coinsRun)) +
      statHTML('سنگ', fa(stones));
  }

  function die(reason) {
    if (mode === 'dead' || mode === 'win' || mode === 'menu') return;
    if (useKarimiRescue(reason)) return;
    mode = 'dead';
    running = false;
    clearKeys();
    hideQte();
    hiding = null; hideFrom = null;
    document.body.classList.remove('hiding');
    if (refs.hideWrap) refs.hideWrap.hidden = true;
    if (document.exitPointerLock) { try { document.exitPointerLock(); } catch (err) { } }
    hideFpsHint();
    document.body.classList.remove('pointer-locked');
    channeling = false;
    if (refs.channelWrap) refs.channelWrap.hidden = true;
    reportPlaytime();
    const payout = 12 + Math.floor(playTime / 40) + Math.round(coinsRun * 0.25);
    Z.addCoins(payout);
    Z.recordDeath();
    Z.clearCheckpoint();
    Z.Audio.setDanger(0);
    Z.Audio.setDuck(1);
    Z.Music.play('menu');
    currentTheme = 'menu';
    shakeAmp = 1.8;
    const set = (id, txt) => { const el = Z.$(id); if (el) el.textContent = txt; };
    set('deathReason', reason || 'تاریکی از تو جلو زد.');
    const st = Z.$('deathStats');
    if (st) st.innerHTML = runStatsHTML() + statHTML('غرامت', fa(payout) + ' سکه');
    const screen = Z.$('deathScreen');
    if (screen) screen.hidden = false;
    updateHUD();
    Z.bus.emit('engine-death', Object.assign(getRunInfo(), { reason: reason || '', payout }));
  }

  function storyEnding() {
    const total = Math.max(1, (run && run.cfg && run.cfg.notes) || 6);
    const ratio = notesRead / total;
    if (ratio >= .95 && powerOn && secretFound) {
      return {
        key: 'true', label: 'پایان راستین',
        title: 'پایان راستین — پشت دیوار نور',
        text: 'همهٔ نوارها و یادداشت‌ها را شنیدی؛ معلم آزاد شد و راز مدرسهٔ سوخته با تو بیرون آمد. زیر زمین دیگر صدایی ندارد.'
      };
    }
    if (ratio >= .6) {
      return {
        key: 'save', label: 'پایان نجات',
        title: 'پایان نجات — دستی در تاریکی',
        text: 'یادداشت‌های کافی را پیدا کردی و معلم را از بند بیرون کشیدی. اما بعضی درها هنوز بسته‌اند.'
      };
    }
    if (ratio >= .25) {
      return {
        key: 'wound', label: 'پایان زخمی',
        title: 'پایان زخمی — نیمه‌راه حقیقت',
        text: 'فرار کردی، اما فقط تکه‌ای از حقیقت را با خود بردی. شب بعد، بقیه‌اش را خواهد گفت.'
      };
    }
    return {
      key: 'escape', label: 'پایان فرار',
      title: 'پایان فرار — بی‌آنکه بدانی چه بود',
      text: 'از در بیرون زدی بدون آنکه بفهمی چه چیزی در طبقه‌های پایین منتظر بود. بعضی سکوت‌ها منتظر می‌مانند.'
    };
  }

  function winRun() {
    if (mode === 'dead' || mode === 'win' || mode === 'menu') return;
    mode = 'win';
    running = false;
    clearKeys();
    if (document.exitPointerLock) { try { document.exitPointerLock(); } catch (err) { } }
    hideFpsHint();
    document.body.classList.remove('pointer-locked');
    channeling = false;
    if (refs.channelWrap) refs.channelWrap.hidden = true;
    reportPlaytime();
    Z.Audio.setDanger(0);
    Z.Audio.setDuck(1);
    Z.Music.play('victory');
    currentTheme = 'victory';
    Z.clearCheckpoint();
    Z.track('win', 1);

    let coins = 0, xp = 0, chest = null, firstClear = false, title = 'به نور رسیدی', ending = null;
    if (run.mode === 'story') {
      const ch = run.chapter;
      firstClear = Z.completeChapter(run.chapterId, { noSprint: !usedSprint });
      Z.recordWin('story', { time: playTime });
      if (firstClear) {
        coins = ch ? ch.reward.coins : 0;
        xp = ch ? Math.round(ch.reward.xp * (1 + mods().xpBonus)) : 0;
        chest = ch && ch.reward.chest ? ch.reward.chest : null;
        title = 'فصل ' + fa(run.chapterId) + ' تمام شد';
      } else {
        coins = 45 + fusesHeld * 8;
        xp = 55;
        Z.addCoins(coins, { track: true });
        Z.addXp(Math.round(xp * (1 + mods().xpBonus)), { silent: true });
        title = 'دوباره از تاریکی بیرون آمدی';
      }
      /* پایان‌بندی بر اساس تعداد یادداشت‌های خوانده‌شده و روشن بودن برق */
      ending = storyEnding();
      title = ending.title;
    } else if (run.mode === 'survival') {
      coins = 90 + Math.floor(playTime * 0.9);
      xp = 80 + Math.floor(playTime * 0.3);
      chest = 'rare';
      title = 'پنج دقیقه سکوت';
      Z.addCoins(coins, { track: true });
      Z.addXp(Math.round(xp * (1 + mods().xpBonus)), { silent: true });
      Z.addChest(chest);
      Z.recordWin('survival', { time: playTime });
    } else if (run.mode === 'challenge') {
      coins = 160 + Math.floor(timeLeft() * 1.8);
      xp = 140;
      chest = 'epic';
      title = 'سریع‌تر از تاریکی';
      Z.addCoins(coins, { track: true });
      Z.addXp(Math.round(xp * (1 + mods().xpBonus)), { silent: true });
      Z.addChest(chest);
      Z.recordWin('challenge', { time: playTime });
    } else if (run.mode === 'nightmare') {
      coins = 260 + fusesHeld * 20;
      xp = 260;
      chest = 'legendary';
      title = 'از کابوس گریختی';
      Z.addCoins(coins, { track: true });
      Z.addXp(Math.round(xp * (1 + mods().xpBonus)), { silent: true });
      Z.addChest(chest);
      Z.recordWin('nightmare', { time: playTime });
    } else {
      coins = 70 + exploredPct();
      xp = 90;
      chest = 'common';
      title = 'کاوش موفق';
      Z.addCoins(coins, { track: true });
      Z.addXp(Math.round(xp * (1 + mods().xpBonus)), { silent: true });
      Z.addChest(chest);
      Z.recordWin('free', { time: playTime });
    }
    Z.checkAchievements();
    Z.persist();

    const set = (id, txt) => { const el = Z.$(id); if (el) el.textContent = txt; };
    set('winKicker', run.mode === 'story' ? 'فصل ' + fa(run.chapterId) : 'اجرا تمام شد');
    set('winTitle', title);
    set('winSub', run.mode === 'story'
      ? (ending ? ending.text + ' ' : '') + (firstClear ? 'راه به شب بعد باز شد.' : 'این شب را قبلاً تمام کرده بودی؛ پاداش تکرار کم‌تر است.')
      : 'نور را دیدی و برگشتی. اما زیر زمین فراموش نمی‌کند.');
    const st = Z.$('winStats');
    if (st) st.innerHTML = runStatsHTML();
    const rw = Z.$('winRewards');
    if (rw) {
      rw.innerHTML =
        '<span class="chip gold"><svg class="ic"><use href="#i-coin"/></svg>' + fa(coins) + ' سکه</span>' +
        '<span class="chip teal"><svg class="ic"><use href="#i-star"/></svg>' + fa(xp) + ' تجربه</span>' +
        (chest ? '<span class="chip purple"><svg class="ic"><use href="#i-chest"/></svg>' + (Z.CHESTS[chest] ? Z.CHESTS[chest].name : 'صندوق') + '</span>' : '') +
        (ending ? '<span class="chip teal"><svg class="ic"><use href="#i-book"/></svg>' + ending.label + '</span>' : '');
    }
    const nextBtn = Z.$('nextChapterBtn');
    if (nextBtn) {
      const canNext = run.mode === 'story' && Z.chapterById(run.chapterId + 1) && Z.isChapterUnlocked(run.chapterId + 1);
      nextBtn.hidden = !canNext;
    }
    const screen = Z.$('winScreen');
    if (screen) screen.hidden = false;
    updateHUD();
    Z.bus.emit('engine-win', Object.assign(getRunInfo(), {
      firstClear, coins, xp, chest, chapterId: run.chapterId, mode: run.mode,
      ending: ending ? { key: ending.key, label: ending.label } : null
    }));
  }

  /* =========================================================
     حلقهٔ بازی
     ========================================================= */
  function markExplored() {
    if (!explored || !player) return;
    const cx = Math.floor(player.x / TILE), cy = Math.floor(player.y / TILE);
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        const x = cx + dx, y = cy + dy;
        if (x < 0 || y < 0 || x >= world.cols || y >= world.rows) continue;
        if (dx * dx + dy * dy > 6) continue;
        if (world.grid[y * world.cols + x] === 1) explored[y * world.cols + x] = 1;
      }
    }
  }

  function update(dt) {
    if (!run || !world || !player) return;
    playTime += dt;
    autoSaveClock += dt;
    saveTimer -= dt;

    if (playTime - reportedTime >= 45) {
      Z.recordPlaytime(playTime - reportedTime);
      reportedTime = playTime;
    }

    markExplored();
    updatePlayer(dt);
    if (mode !== 'playing') return;
    updateProjectiles(dt);
    updateParticles(dt);
    updateEntities(dt);
    if (mode !== 'playing') return;

    if (timers.heart > 0) timers.heart -= dt;
    const near = nearestEntity();
    if (timers.heart <= 0 && (near.d < 620 || rage)) {
      const inten = clamp(1 - near.d / 620, 0, 1);
      timers.heart = lerp(1.15, 0.36, inten);
      Z.Audio.heart(inten);
    }
    const danger = rage ? 1 : clamp(1 - near.d / 520, 0, 1);
    if (refs.danger) refs.danger.style.opacity = (danger * 0.55).toFixed(2);
    if (timers.music > 0) timers.music -= dt;
    updateMusic(dt);

    if (near.d < 740) {
      const loud = danger > 0.55;
      setStatus(loud ? 'او نزدیک است' : 'او می‌شنود', danger > 0.3);
      if (refs.status && loud) refs.status.classList.add('danger');
    } else if (sanity < 32) setStatus('آرامشت را از دست می‌دهی', true);
    else if (player.flashOn && battery > 0) setStatus('سکوت', false);
    else setStatus('در تاریکی', sanity < 55);

    timers.whisper -= dt;
    if (timers.whisper <= 0) {
      timers.whisper = rand(10, 19);
      if (sanity < 70) Z.Audio.whisper(clamp(1 - sanity / 90, 0.15, 1));
    }
    timers.ambient -= dt;
    if (timers.ambient <= 0) {
      timers.ambient = rand(7, 15);
      if (Math.random() < 0.55) Z.Audio.drip(); else Z.Audio.clank();
    }
    timers.hallu -= dt;
    if (timers.hallu <= 0) {
      timers.hallu = rand(12, 22);
      if (sanity < 62 && entities.length) {
        hallu = {
          x: player.x + rand(-260, 260), y: player.y + rand(-220, 220),
          life: 1.6, face: rand(0, TAU), variant: randi(0, 2)
        };
        Z.Audio.whisper(clamp(1 - sanity / 100, 0.2, 0.9));
        shakeAmp = Math.max(shakeAmp, 0.25);
      }
    }
    if (hallu) {
      hallu.life -= dt;
      if (hallu.life <= 0) hallu = null;
    }

    timers.intro -= dt;
    while (introQueue.length && introIdx < introQueue.length && playTime >= introQueue[introIdx].at) {
      const msg = introQueue[introIdx++];
      if (settings().hints !== false) emitToast(msg.msg, msg.cls || 'info', 3600, 'راهنما');
    }

    if (run.mode === 'survival') {
      if (playTime >= timers.spawn) {
        timers.spawn += 60;
        spawnSurvivalWave();
      }
      if (playTime >= timers.batterySpawn) {
        timers.batterySpawn += 42;
        spawnBatteryPickup();
      }
      if (timeLeft() <= 0) { winRun(); return; }
    }
    if (run.mode === 'challenge' && timeLeft() <= 0) {
      die('زمان تمام شد. تاریکی ماند و تو نه.');
      return;
    }

    if (saveTimer <= 0) saveRun();
    hudClock -= dt;
    if (hudClock <= 0) {
      hudClock = 0.16;
      updateHUD();
      updateObjective();
      updatePrompt();
    }

    storeSanityFX();
  }

  let sanityFxClock = 0;
  function storeSanityFX() {
    sanityFxClock -= 0.016;
    if (!refs || !refs.vignette) return;
    const low = sanity < 42 ? (42 - sanity) / 42 : 0;
    const flicker = low > 0 && Math.random() < low * 0.16 ? rand(0.15, 0.45) : 0;
    refs.vignette.style.opacity = (0.9 + low * 0.08 + flicker).toFixed(2);
    if (refs.grain) refs.grain.style.opacity = (0.06 + low * 0.08).toFixed(2);
  }

  /* =========================================================
     تصویرسازی
     ========================================================= */
  const CHEST_COLORS = {
    common: '#cbb083', rare: '#67b7ff', epic: '#c08bff', legendary: '#ffcb63', secret: '#6fffe0'
  };
  function chestColor(type) { return CHEST_COLORS[type] || CHEST_COLORS.common; }

  function rr(g, x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    g.beginPath();
    g.moveTo(x + rad, y);
    g.arcTo(x + w, y, x + w, y + h, rad);
    g.arcTo(x + w, y + h, x, y + h, rad);
    g.arcTo(x, y + h, x, y, rad);
    g.arcTo(x, y, x + w, y, rad);
    g.closePath();
  }

  function applyCamera(g, sx, sy) {
    g.translate(VW / 2 + sx, VH / 2 + sy);
    g.scale(ZOOM, ZOOM);
    g.translate(-camX, -camY);
  }

  function visibleBounds() {
    const hw = VW / (2 * ZOOM) + TILE * 2;
    const hh = VH / (2 * ZOOM) + TILE * 2;
    return {
      x0: Math.max(0, Math.floor((camX - hw) / TILE)),
      y0: Math.max(0, Math.floor((camY - hh) / TILE)),
      x1: Math.min(world.cols - 1, Math.ceil((camX + hw) / TILE)),
      y1: Math.min(world.rows - 1, Math.ceil((camY + hh) / TILE))
    };
  }

  function drawTiles(g, b) {
    for (let y = b.y0; y <= b.y1; y++) {
      for (let x = b.x0; x <= b.x1; x++) {
        const i = y * world.cols + x;
        const xx = x * TILE, yy = y * TILE;
        if (world.grid[i] === 0) {
          let nearFloor = false;
          if (x > 0 && world.grid[i - 1] === 1) nearFloor = true;
          else if (x < world.cols - 1 && world.grid[i + 1] === 1) nearFloor = true;
          else if (y > 0 && world.grid[i - world.cols] === 1) nearFloor = true;
          else if (y < world.rows - 1 && world.grid[i + world.cols] === 1) nearFloor = true;
          if (!nearFloor) continue;
          g.fillStyle = '#081310';
          g.fillRect(xx, yy, TILE, TILE);
          g.fillStyle = 'rgba(139, 218, 193, .022)';
          g.fillRect(xx + 2, yy + 2, TILE - 4, 3);
          g.strokeStyle = 'rgba(0, 0, 0, .35)';
          g.lineWidth = 1;
          g.strokeRect(xx + 1.5, yy + 1.5, TILE - 3, TILE - 3);
        } else {
          const h = hash2(x, y);
          const r = 19 + h * 9, gg = 36 + h * 10, bb = 31 + h * 8;
          g.fillStyle = 'rgb(' + (r | 0) + ',' + (gg | 0) + ',' + (bb | 0) + ')';
          g.fillRect(xx, yy, TILE, TILE);
          g.fillStyle = 'rgba(255, 255, 255, .018)';
          g.fillRect(xx + 1, yy + 1, TILE - 2, 2);
          g.strokeStyle = 'rgba(3, 10, 8, .22)';
          g.lineWidth = 1;
          g.strokeRect(xx + .5, yy + .5, TILE - 1, TILE - 1);
          if (h > 0.62) {
            g.strokeStyle = 'rgba(4, 12, 10, .3)';
            g.beginPath();
            g.moveTo(xx + 8 + h * 20, yy + 10);
            g.lineTo(xx + 15 + h * 16, yy + 23);
            g.lineTo(xx + 10 + h * 22, yy + 36);
            g.stroke();
          }
          if (h < 0.08) {
            g.fillStyle = 'rgba(111, 224, 192, .05)';
            g.fillRect(xx + 8, yy + 8, 3, 3);
          }
          // سایهٔ دیوارهای مجاور
          const shadow = g.createLinearGradient(xx, yy, xx, yy + 13);
          if (y > 0 && world.grid[i - world.cols] === 0) {
            shadow.addColorStop(0, 'rgba(0, 0, 0, .32)'); shadow.addColorStop(1, 'rgba(0, 0, 0, 0)');
            g.fillStyle = shadow; g.fillRect(xx, yy, TILE, 13);
          }
          if (y < world.rows - 1 && world.grid[i + world.cols] === 0) {
            const s2 = g.createLinearGradient(xx, yy + TILE, xx, yy + TILE - 11);
            s2.addColorStop(0, 'rgba(0, 0, 0, .26)'); s2.addColorStop(1, 'rgba(0, 0, 0, 0)');
            g.fillStyle = s2; g.fillRect(xx, yy + TILE - 11, TILE, 11);
          }
        }
      }
    }
  }

  function drawProp(g, p, x, y) {
    g.save();
    g.translate(x * TILE + TILE / 2, y * TILE + TILE / 2);
    g.rotate(p.rot || 0);
    if (p.type === 'papers') {
      g.fillStyle = 'rgba(205, 195, 170, .24)';
      g.fillRect(-10, -6, 16, 12);
      g.fillRect(-5, -9, 15, 11);
    } else if (p.type === 'pipe') {
      g.fillStyle = 'rgba(10, 18, 15, .6)';
      g.fillRect(-20, -4, 40, 8);
      g.fillStyle = 'rgba(139, 218, 193, .06)';
      g.fillRect(-20, -4, 40, 2);
    } else if (p.type === 'puddle') {
      g.fillStyle = 'rgba(20, 55, 58, .35)';
      g.beginPath(); g.ellipse(0, 0, 18 * (p.r || .7) * 1.5, 11 * (p.r || .7), 0, 0, TAU); g.fill();
      g.fillStyle = 'rgba(139, 218, 193, .06)';
      g.beginPath(); g.ellipse(-4, -2, 7, 3, 0, 0, TAU); g.fill();
    } else if (p.type === 'blood') {
      g.fillStyle = 'rgba(92, 22, 20, .42)';
      g.beginPath(); g.ellipse(0, 0, 15, 9, .3, 0, TAU); g.fill();
      g.beginPath(); g.ellipse(13, 6, 5, 3, 0, 0, TAU); g.fill();
      g.beginPath(); g.ellipse(-12, -5, 3, 2, 0, 0, TAU); g.fill();
    } else if (p.type === 'cable') {
      g.strokeStyle = 'rgba(8, 15, 12, .75)';
      g.lineWidth = 3;
      g.beginPath(); g.moveTo(-18, 8); g.quadraticCurveTo(0, -10, 18, 6); g.stroke();
    }
    g.restore();
  }

  function drawGate(g) {
    if (!gate) return;
    g.save();
    g.translate(gate.x, gate.y);
    const glow = powerOn ? 'rgba(244, 192, 105, .5)' : 'rgba(255, 122, 112, .22)';
    g.shadowColor = glow;
    g.shadowBlur = powerOn ? 22 : 8;
    g.fillStyle = '#111e19';
    rr(g, -31, -24, 62, 48, 6); g.fill();
    g.strokeStyle = powerOn ? 'rgba(244, 192, 105, .75)' : 'rgba(255, 122, 112, .42)';
    g.lineWidth = 2;
    g.stroke();
    g.fillStyle = powerOn ? 'rgba(244, 192, 105, .14)' : 'rgba(5, 12, 10, .8)';
    rr(g, -24, -17, 48, 34, 3); g.fill();
    g.strokeStyle = 'rgba(139, 218, 193, .14)';
    g.lineWidth = 1;
    for (let i = -12; i <= 12; i += 8) {
      g.beginPath(); g.moveTo(i, -14); g.lineTo(i, 14); g.stroke();
    }
    g.fillStyle = powerOn ? '#f4c069' : '#ff7a70';
    g.beginPath(); g.arc(20, 0, 2.6, 0, TAU); g.fill();
    g.restore();
    if (powerOn) {
      g.save();
      g.translate(gate.x, gate.y);
      g.globalCompositeOperation = 'lighter';
      const rg = g.createRadialGradient(0, 0, 4, 0, 0, 92);
      rg.addColorStop(0, 'rgba(244, 192, 105, .32)');
      rg.addColorStop(1, 'rgba(244, 192, 105, 0)');
      g.fillStyle = rg;
      g.beginPath(); g.arc(0, 0, 92, 0, TAU); g.fill();
      g.restore();
    }
  }

  function drawBreaker(g) {
    if (!breaker) return;
    g.save();
    g.translate(breaker.x, breaker.y);
    g.fillStyle = '#0d1915';
    rr(g, -13, -18, 26, 36, 4); g.fill();
    g.strokeStyle = powerOn ? 'rgba(143, 224, 164, .6)' : 'rgba(244, 192, 105, .5)';
    g.lineWidth = 1.5;
    g.stroke();
    g.fillStyle = powerOn ? '#8fe0a4' : '#f4c069';
    g.beginPath(); g.arc(-5, -9, 2.2, 0, TAU); g.fill();
    g.fillStyle = 'rgba(200, 210, 200, .18)';
    for (let i = 0; i < 4; i++) g.fillRect(-8, -2 + i * 5, 16, 2);
    g.strokeStyle = powerOn ? 'rgba(143, 224, 164, .8)' : 'rgba(244, 192, 105, .8)';
    g.lineWidth = 2.4;
    g.beginPath();
    g.moveTo(4, 5); g.lineTo(powerOn ? 9 : 7, powerOn ? -3 : 13);
    g.stroke();
    g.restore();
  }

  function drawCheckpoint(g) {
    if (!checkpoint) return;
    g.save();
    g.translate(checkpoint.x, checkpoint.y);
    const used = checkpoint.used;
    const warm = used ? 'rgba(143, 224, 164, ' : 'rgba(244, 192, 105, ';
    const pulse = .55 + Math.sin(globalT * 2.2) * .18;
    g.fillStyle = 'rgba(8, 15, 12, .8)';
    g.beginPath(); g.ellipse(0, 11, 12, 5, 0, 0, TAU); g.fill();
    g.fillStyle = '#1b2a24';
    g.fillRect(-2, -9, 4, 20);
    g.fillStyle = '#0d1a16';
    g.beginPath(); g.moveTo(-9, -9); g.lineTo(9, -9); g.lineTo(6, -17); g.lineTo(-6, -17); g.closePath(); g.fill();
    g.shadowColor = warm + '0.6)';
    g.shadowBlur = 16;
    g.fillStyle = warm + pulse + ')';
    g.beginPath(); g.ellipse(0, -9, 7, 4, 0, 0, TAU); g.fill();
    g.restore();
  }


  function drawShop(g) {
    if (!shop) return;
    g.save();
    g.translate(shop.x, shop.y);
    const pulse = 0.6 + Math.sin(globalT * 2.4) * 0.18;
    // base
    g.fillStyle = 'rgba(0,0,0,.35)';
    g.beginPath(); g.ellipse(0, 12, 16, 6, 0, 0, TAU); g.fill();
    // kiosk body
    g.fillStyle = '#1a2d28';
    rr(g, -16, -14, 32, 24, 5); g.fill();
    g.strokeStyle = 'rgba(111,224,192,.55)'; g.lineWidth = 1.5; g.stroke();
    // awning
    g.fillStyle = '#2f6b57';
    g.beginPath(); g.moveTo(-18,-14); g.lineTo(18,-14); g.lineTo(14,-22); g.lineTo(-14,-22); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(244,192,105,.55)'; g.stroke();
    // icon/coin glow
    g.shadowColor = 'rgba(244,192,105,.85)'; g.shadowBlur = 18;
    g.fillStyle = 'rgba(244,192,105,' + pulse + ')';
    g.beginPath(); g.arc(0, -2, 5.5, 0, TAU); g.fill();
    g.shadowBlur = 0;
    g.fillStyle = '#3a2a10'; g.font = 'bold 9px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('$', 0, -2);
    // label
    g.fillStyle = 'rgba(232,247,241,.92)';
    g.font = 'bold 7px sans-serif';
    g.fillText('SHOP', 0, 9);
    g.restore();
  }

  function drawItems(g) {
    for (const it of items) {
      if (it.taken) continue;
      if (Math.abs(it.x - camX) > VW / (2 * ZOOM) + 60 || Math.abs(it.y - camY) > VH / (2 * ZOOM) + 60) continue;
      const bob = Math.sin(globalT * 2.4 + (it.phase || 0)) * 1.8;
      g.save();
      g.translate(it.x, it.y + bob);
      if (it.type === 'fuse') {
        g.shadowColor = 'rgba(244, 192, 105, .8)'; g.shadowBlur = 12;
        g.fillStyle = '#d8a75f';
        rr(g, -7, -4, 14, 8, 2); g.fill();
        g.fillStyle = '#f9dfa5';
        g.fillRect(-10, -3, 3, 6); g.fillRect(7, -3, 3, 6);
        g.shadowBlur = 0;
        g.fillStyle = 'rgba(0,0,0,.4)';
        g.fillRect(-2, -4, 2, 8);
      } else if (it.type === 'battery') {
        g.shadowColor = 'rgba(111, 224, 192, .7)'; g.shadowBlur = 9;
        g.fillStyle = '#1e3a33';
        rr(g, -5, -8, 10, 16, 2); g.fill();
        g.fillStyle = '#6fe0c0';
        g.fillRect(-3, -10, 6, 3);
        g.fillStyle = 'rgba(185, 245, 228, .85)';
        g.fillRect(-5, -2, 10, 3);
        g.shadowBlur = 0;
      } else if (it.type === 'note') {
        g.rotate(-.18);
        g.fillStyle = '#d8c9a4';
        g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = 5;
        rr(g, -7, -9, 14, 18, 1); g.fill();
        g.shadowBlur = 0;
        g.strokeStyle = 'rgba(80, 62, 32, .45)'; g.lineWidth = 1;
        for (let i = -4; i <= 4; i += 4) { g.beginPath(); g.moveTo(-4, i); g.lineTo(4, i); g.stroke(); }
      } else if (it.type === 'coin') {
        g.shadowColor = 'rgba(244, 192, 105, .85)'; g.shadowBlur = 9;
        g.fillStyle = '#f4c069';
        g.beginPath(); g.arc(0, 0, 5.5, 0, TAU); g.fill();
        g.fillStyle = '#f9dfa5';
        g.beginPath(); g.arc(-1.5, -1.5, 2.4, 0, TAU); g.fill();
        g.shadowBlur = 0;
      } else if (it.type === 'stone') {
        g.fillStyle = '#8b9187';
        g.beginPath();
        g.moveTo(-6, 3); g.lineTo(-3, -5); g.lineTo(3, -6); g.lineTo(7, 0); g.lineTo(4, 6); g.lineTo(-3, 5);
        g.closePath(); g.fill();
        g.fillStyle = 'rgba(255,255,255,.25)';
        g.beginPath(); g.arc(-1, -2, 1.4, 0, TAU); g.fill();
      } else if (it.type === 'relic') {
        g.shadowColor = 'rgba(192, 139, 255, .85)'; g.shadowBlur = 13;
        g.fillStyle = '#c08bff';
        g.beginPath();
        g.moveTo(0, -8); g.lineTo(8, 0); g.lineTo(0, 8); g.lineTo(-8, 0); g.closePath(); g.fill();
        g.fillStyle = 'rgba(255, 255, 255, .45)';
        g.beginPath(); g.moveTo(0, -8); g.lineTo(4, -1); g.lineTo(0, 2); g.lineTo(-4, -1); g.closePath(); g.fill();
        g.shadowBlur = 0;
      }
      g.restore();
    }
  }

  function drawChests(g) {
    for (const c of chests) {
      if (c.taken) continue;
      if (Math.abs(c.x - camX) > VW / (2 * ZOOM) + 90 || Math.abs(c.y - camY) > VH / (2 * ZOOM) + 90) continue;
      const col = chestColor(c.type);
      const bob = Math.sin(globalT * 1.8 + (c.phase || 0)) * 1.6;
      g.save();
      g.translate(c.x, c.y + bob);
      g.shadowColor = col; g.shadowBlur = 14 + (c.type === 'legendary' ? 8 : 0);
      g.fillStyle = '#3a281a';
      rr(g, -17, -10, 34, 22, 5); g.fill();
      g.fillStyle = col;
      rr(g, -17, -16, 34, 11, 5); g.fill();
      g.fillStyle = 'rgba(0,0,0,.28)';
      rr(g, -17, -7, 34, 3, 1.5); g.fill();
      g.fillStyle = 'rgba(0,0,0,.45)';
      g.fillRect(-2.5, -8, 5, 20);
      g.shadowBlur = 0;
      g.fillStyle = col;
      rr(g, -4, -3, 8, 9, 2); g.fill();
      g.fillStyle = '#081310';
      g.beginPath(); g.arc(0, 0, 1.5, 0, TAU); g.fill();
      g.restore();
    }
  }

  function drawEntity(g, e, alpha) {
    const hunt = e.state === 'hunt' || rage;
    const avatar = creatureAvatar();
    const col = e.variant === 1 ? '#0d1a16' : e.variant === 2 ? '#101612' : '#09120f';
    g.save();
    g.translate(e.x, e.y);
    g.globalAlpha = alpha == null ? 1 : alpha;
    g.fillStyle = 'rgba(0, 0, 0, .5)';
    g.beginPath(); g.ellipse(-2, 6, 19, 12, 0, 0, TAU); g.fill();

    if (avatar.img) {
      const r = 17.5;
      const pulse = hunt ? 1 + Math.sin(globalT * 22) * .035 : 1;
      g.save();
      g.beginPath(); g.arc(0, 0, r * pulse, 0, TAU); g.clip();
      g.drawImage(avatar.img, -r, -r, r * 2, r * 2);
      const shade = g.createRadialGradient(0, -5, 1, 0, 0, r);
      shade.addColorStop(0, 'rgba(2, 7, 5, 0)');
      shade.addColorStop(.62, 'rgba(2, 7, 5, .2)');
      shade.addColorStop(1, 'rgba(2, 7, 5, .94)');
      g.fillStyle = shade;
      g.fillRect(-r, -r, r * 2, r * 2);
      g.restore();

      g.lineWidth = hunt ? 3 : 2;
      g.strokeStyle = hunt ? 'rgba(255, 122, 112, .82)' : 'rgba(111, 224, 192, .28)';
      g.beginPath(); g.arc(0, 0, r + .8, 0, TAU); g.stroke();

      g.save();
      g.rotate(e.face);
      g.strokeStyle = col;
      g.lineWidth = 4.6;
      g.lineCap = 'round';
      g.beginPath(); g.moveTo(3, -9); g.quadraticCurveTo(15, -17, 23, -12); g.stroke();
      g.beginPath(); g.moveTo(3, 9); g.quadraticCurveTo(15, 17, 23, 12); g.stroke();
      g.fillStyle = hunt ? '#ff9a8f' : 'rgba(196, 224, 214, .65)';
      g.shadowColor = hunt ? '#ff7a70' : 'transparent';
      g.shadowBlur = hunt ? 12 : 0;
      g.beginPath(); g.arc(r + 3.2, -3.5, 1.5, 0, TAU); g.fill();
      g.beginPath(); g.arc(r + 3.2, 3.5, 1.5, 0, TAU); g.fill();
      g.restore();
    } else {
      g.rotate(e.face);
      g.fillStyle = col;
      g.beginPath(); g.ellipse(0, 0, 13, 10, 0, 0, TAU); g.fill();
      g.fillStyle = e.variant === 1 ? '#132019' : '#0c1612';
      g.beginPath(); g.ellipse(9, 0, 8, 7, 0, 0, TAU); g.fill();
      g.beginPath(); g.ellipse(16, 0, 5.5, 4.6, 0, 0, TAU); g.fill();
      g.strokeStyle = col;
      g.lineWidth = 4.2;
      g.lineCap = 'round';
      g.beginPath(); g.moveTo(2, -7); g.quadraticCurveTo(13, -16, 21, -13); g.stroke();
      g.beginPath(); g.moveTo(2, 7); g.quadraticCurveTo(13, 16, 21, 13); g.stroke();
      g.strokeStyle = 'rgba(0, 0, 0, .5)';
      g.lineWidth = 1;
      g.beginPath(); g.moveTo(-11, -3); g.lineTo(9, -3); g.stroke();
      g.fillStyle = hunt ? '#ff9a8f' : 'rgba(196, 224, 214, .6)';
      g.beginPath(); g.arc(18.5, -2.1, 1.3, 0, TAU); g.fill();
      g.beginPath(); g.arc(18.5, 2.1, 1.3, 0, TAU); g.fill();
    }
    g.restore();
  }

  function drawEntities(g) {
    for (const e of entities) {
      if (Math.abs(e.x - camX) > VW / (2 * ZOOM) + 60 || Math.abs(e.y - camY) > VH / (2 * ZOOM) + 60) continue;
      drawEntity(g, e, 1);
    }
    if (hallu) drawEntity(g, hallu, clamp(hallu.life / 1.6, 0, 1) * .55);
  }

  function drawPlayer(g) {
    if (!player) return;
    const bob = Math.sin(globalT * 4) * .5;
    const lightOn = player.flashOn && battery > 0;
    const avatar = playerAvatar();
    g.save();
    g.translate(player.x, player.y);
    g.fillStyle = 'rgba(0, 0, 0, .5)';
    g.beginPath(); g.ellipse(-2, 5, 17, 11, 0, 0, TAU); g.fill();

    if (avatar.img) {
      const r = 14.5;
      g.save();
      g.translate(0, bob * .25);
      g.beginPath(); g.arc(0, 0, r, 0, TAU); g.clip();
      g.drawImage(avatar.img, -r, -r, r * 2, r * 2);
      g.restore();
      g.lineWidth = 2.2;
      g.strokeStyle = lightOn ? 'rgba(255, 225, 160, .9)' : 'rgba(111, 224, 192, .5)';
      g.beginPath(); g.arc(0, bob * .25, r + .6, 0, TAU); g.stroke();
      g.save();
      g.rotate(player.angle);
      g.fillStyle = lightOn ? '#ffe1a0' : '#6fe0c0';
      g.beginPath();
      g.moveTo(r + 5.5, 0);
      g.lineTo(r - 1, -3.8);
      g.lineTo(r - 1, 3.8);
      g.closePath(); g.fill();
      g.restore();
    } else {
      g.rotate(player.angle);
      g.fillStyle = '#16211d';
      g.beginPath(); g.ellipse(0, bob * .3, 11, 9, 0, 0, TAU); g.fill();
      g.fillStyle = '#1f3a32';
      g.beginPath(); g.ellipse(-4, 0, 7, 6, 0, 0, TAU); g.fill();
      g.fillStyle = '#2b4840';
      g.beginPath(); g.ellipse(8, 0, 5.5, 4.8, 0, 0, TAU); g.fill();
      g.fillStyle = lightOn ? '#ffe1a0' : '#34443d';
      rr(g, 11, -2.6, 7, 5.2, 2); g.fill();
      g.strokeStyle = 'rgba(185, 245, 228, .5)';
      g.lineWidth = 1.2;
      g.beginPath(); g.arc(0, 0, 12.5, -0.5, 0.5); g.stroke();
    }
    g.restore();
  }

  function drawProjectiles(g) {
    for (const p of projectiles) {
      g.fillStyle = '#d9c9a4';
      g.beginPath(); g.arc(p.x, p.y, 3, 0, TAU); g.fill();
      g.fillStyle = 'rgba(217, 201, 164, .3)';
      g.beginPath(); g.arc(p.x - p.vx * .012, p.y - p.vy * .012, 2, 0, TAU); g.fill();
    }
  }

  function drawParticles(g) {
    for (const p of particles) {
      const a = clamp(p.life / p.max, 0, 1);
      g.globalAlpha = a;
      g.fillStyle = p.color;
      g.beginPath(); g.arc(p.x, p.y, p.r * a + .3, 0, TAU); g.fill();
    }
    g.globalAlpha = 1;
  }

  function currentWeather() {
    const ch = run ? (run.chapterId || 1) : 1;
    if (run && run.mode === 'nightmare') return 'storm';
    return ['clear', 'dust', 'rain', 'fog', 'rain', 'storm'][Math.max(0, Math.min(5, ch - 1))] || 'clear';
  }

  function render() {
    if (Z.Render3D && Z.Render3D.isReady()) {
      Z.Render3D.render({
        world, player, entities, items, chests, gate, breaker, checkpoint,
        powerOn, rage, flareT, echoPulse, shake: shakeAmp,
        battery, sanity, mode, hallu, projectiles, particles,
        pitch, blind: blindMode, runMode: run ? run.mode : null,
        chapterId: run ? run.chapterId : 1, weather: currentWeather(),
        objective: settings().objective !== false,
        quality: settings().quality || 'high',
        traps, lockers, secret, hiding: !!hiding
      });
      if (mapOpen) drawMinimap();
      return;
    }
    if (!ctx || !cvs) return;
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.clearRect(0, 0, VW, VH);
    ctx.fillStyle = '#040b09';
    ctx.fillRect(0, 0, VW, VH);
    if (!world || !player) return;

    let sx = 0, sy = 0;
    if (shakeAmp > 0 && settings().shake !== false) {
      sx = rand(-1, 1) * shakeAmp * 5;
      sy = rand(-1, 1) * shakeAmp * 5;
    }
    const b = visibleBounds();
    ctx.save();
    applyCamera(ctx, sx, sy);
    drawTiles(ctx, b);
    for (let y = b.y0; y <= b.y1; y++) {
      for (let x = b.x0; x <= b.x1; x++) {
        const p = world.props[y * world.cols + x];
        if (p) drawProp(ctx, p, x, y);
      }
    }
    drawGate(ctx);
    drawBreaker(ctx);
    drawCheckpoint(ctx);
    drawShop(ctx);
    drawItems(ctx);
    drawChests(ctx);
    drawEntities(ctx);
    drawPlayer(ctx);
    drawProjectiles(ctx);
    drawParticles(ctx);
    ctx.restore();

    drawLighting(sx, sy);
    drawGlowLayer(sx, sy);
    if (mapOpen) drawMinimap();
  }

  function castLight(x, y, ang, maxD) {
    const step = 7;
    const dx = Math.cos(ang) * step, dy = Math.sin(ang) * step;
    let px = x, py = y;
    for (let d = 0; d < maxD; d += step) {
      px += dx; py += dy;
      if (isWallCell(Math.floor(px / TILE), Math.floor(py / TILE))) return d;
    }
    return maxD;
  }

  function drawLighting(sx, sy) {
    if (!lctx) return;
    lctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    lctx.globalCompositeOperation = 'source-over';
    lctx.clearRect(0, 0, VW, VH);
    lctx.fillStyle = 'rgba(2, 6, 5, ' + DARK_ALPHA + ')';
    lctx.fillRect(0, 0, VW, VH);
    lctx.globalCompositeOperation = 'destination-out';

    const px = (player.x - camX) * ZOOM + VW / 2 + sx;
    const py = (player.y - camY) * ZOOM + VH / 2 + sy;

    // هالهٔ کم‌نور اطراف بازیکن
    const amb = lctx.createRadialGradient(px, py, 4, px, py, 92);
    amb.addColorStop(0, 'rgba(0, 0, 0, .68)');
    amb.addColorStop(.55, 'rgba(0, 0, 0, .3)');
    amb.addColorStop(1, 'rgba(0, 0, 0, 0)');
    lctx.fillStyle = amb;
    lctx.beginPath(); lctx.arc(px, py, 92, 0, TAU); lctx.fill();

    const lightOn = player.flashOn && battery > 0;
    if (lightOn) {
      const range = 285 * (1 + mods().lightRange) + (flareT > 0 ? 60 : 0);
      const half = 0.5;
      const rays = 34;
      lctx.save();
      lctx.beginPath();
      lctx.moveTo(px, py);
      for (let i = 0; i <= rays; i++) {
        const a = player.angle - half + (i / rays) * half * 2;
        const d = castLight(player.x, player.y, a, range);
        const wx = player.x + Math.cos(a) * d;
        const wy = player.y + Math.sin(a) * d;
        lctx.lineTo((wx - camX) * ZOOM + VW / 2 + sx, (wy - camY) * ZOOM + VH / 2 + sy);
      }
      lctx.closePath();
      lctx.clip();
      const rad = range * ZOOM;
      const grad = lctx.createRadialGradient(px, py, 6, px, py, rad);
      grad.addColorStop(0, 'rgba(0, 0, 0, .98)');
      grad.addColorStop(.42, 'rgba(0, 0, 0, .9)');
      grad.addColorStop(.82, 'rgba(0, 0, 0, .38)');
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      lctx.fillStyle = grad;
      lctx.fillRect(0, 0, VW, VH);
      lctx.restore();
    }

    if (flareT > 0) {
      const fl = flareT / 8;
      const rad = 340 * ZOOM;
      const g2 = lctx.createRadialGradient(px, py, 8, px, py, rad);
      g2.addColorStop(0, 'rgba(0, 0, 0, ' + (.95 * fl) + ')');
      g2.addColorStop(.6, 'rgba(0, 0, 0, ' + (.55 * fl) + ')');
      g2.addColorStop(1, 'rgba(0, 0, 0, 0)');
      lctx.fillStyle = g2;
      lctx.beginPath(); lctx.arc(px, py, rad, 0, TAU); lctx.fill();
    }

    lctx.globalCompositeOperation = 'source-over';
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.drawImage(lightCvs, 0, 0, VW, VH);
  }

  function drawGlowLayer(sx, sy) {
    ctx.save();
    applyCamera(ctx, sx, sy);
    ctx.globalCompositeOperation = 'lighter';
    const glow = (x, y, r, color, a) => {
      if (Math.abs(x - camX) > VW / (2 * ZOOM) + r || Math.abs(y - camY) > VH / (2 * ZOOM) + r) return;
      const g = ctx.createRadialGradient(x, y, 1, x, y, r);
      g.addColorStop(0, color + Math.round(a * 255).toString(16).padStart(2, '0'));
      g.addColorStop(1, color + '00');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
    };
    if (gate && powerOn) glow(gate.x, gate.y, 80, '#f4c069', .18);
    if (checkpoint) glow(checkpoint.x, checkpoint.y - 8, checkpoint.used ? 34 : 52, checkpoint.used ? '#8fe0a4' : '#f4c069', .2);
    for (const c of chests) {
      if (c.taken) continue;
      glow(c.x, c.y, 34, chestColor(c.type), .13);
    }
    for (const it of items) {
      if (it.taken) continue;
      if (it.type === 'fuse') glow(it.x, it.y, 20, '#f4c069', .3);
      else if (it.type === 'relic') glow(it.x, it.y, 18, '#c08bff', .24);
      else if (it.type === 'coin') glow(it.x, it.y, 10, '#f4c069', .18);
    }
    for (const e of entities) {
      const hunt = e.state === 'hunt' || rage;
      const ex = e.x + Math.cos(e.face) * 18.5;
      const ey = e.y + Math.sin(e.face) * 18.5;
      glow(ex, ey, hunt ? 13 : 8, hunt ? '#ff7a70' : '#b5f5e4', hunt ? .3 : .12);
    }
    ctx.restore();
    ctx.globalCompositeOperation = 'source-over';
  }

  function drawMinimap() {
    if (!mctx || !world) return;
    const W = refs.minimap.width, H = refs.minimap.height;
    mctx.clearRect(0, 0, W, H);
    mctx.fillStyle = 'rgba(4, 12, 9, .75)';
    mctx.fillRect(0, 0, W, H);
    const cell = Math.min(W / world.cols, H / world.rows);
    const ox = (W - cell * world.cols) / 2, oy = (H - cell * world.rows) / 2;
    for (let y = 0; y < world.rows; y++) {
      for (let x = 0; x < world.cols; x++) {
        const i = y * world.cols + x;
        if (world.grid[i] === 0) continue;
        if (!explored[i]) continue;
        mctx.fillStyle = 'rgba(111, 224, 192, .24)';
        mctx.fillRect(ox + x * cell, oy + y * cell, Math.max(1, cell - .5), Math.max(1, cell - .5));
      }
    }
    const dot = (wx, wy, color, r) => {
      const cx = Math.floor(wx / TILE), cy = Math.floor(wy / TILE);
      mctx.fillStyle = color;
      mctx.beginPath(); mctx.arc(ox + cx * cell + cell / 2, oy + cy * cell + cell / 2, r, 0, TAU); mctx.fill();
    };
    dot(gate.x, gate.y, powerOn ? '#f4c069' : '#ff7a70', 3);
    dot(breaker.x, breaker.y, '#c08bff', 2.2);
    if (checkpoint) dot(checkpoint.x, checkpoint.y, checkpoint.used ? '#8fe0a4' : '#f4c069', 2.4);
    for (const c of chests) if (!c.taken && explored[c.cy * world.cols + c.cx]) dot(c.x, c.y, chestColor(c.type), 2);
    for (const e of entities) if (dist(player.x, player.y, e.x, e.y) < 300) dot(e.x, e.y, '#ff7a70', 2.6);
    dot(player.x, player.y, '#e9f4ef', 3.2);
  }

  /* =========================================================
     چرخهٔ زمان‌بندی و اتصال
     ========================================================= */
  function frame(now) {
    requestAnimationFrame(frame);
    if (!lastFrame) lastFrame = now;
    let dt = (now - lastFrame) / 1000;
    lastFrame = now;
    if (!isFinite(dt) || dt < 0) dt = 0;
    dt = Math.min(dt, .05);
    globalT += dt;
    if (shakeAmp > 0) shakeAmp = Math.max(0, shakeAmp - dt * 2.6);
    if (mode === 'playing') {
      /* گام زمانی ثابت: فیزیک پایدارتر و مستقل از نرخ فریم */
      const STEP = 1 / 60;
      fixedAcc += dt;
      let steps = 0;
      while (fixedAcc >= STEP && steps < 5) {
        update(STEP);
        fixedAcc -= STEP;
        steps++;
        if (mode !== 'playing') break;
      }
      if (steps >= 5) fixedAcc = 0;
    } else if (mode === 'qte') {
      fixedAcc = 0;
      updateQte(dt);
      updateParticles(dt * .5);
    } else if (mode === 'paused' || mode === 'dead' || mode === 'win' || mode === 'note' || mode === 'chest' || mode === 'shop') {
      fixedAcc = 0;
      updateParticles(dt * .25);
    }
    if (world && player) render();
  }

  function isActive() {
    return !!run && running && mode !== 'menu';
  }

  function getRunInfo() {
    return {
      active: isActive(), state: mode,
      mode: run ? run.mode : null,
      chapterId: run ? run.chapterId : 0,
      label: run ? run.label : '',
      time: playTime, timeLeft: timeLeft(), timer: timerText(),
      fuses: fusesHeld, totalFuses: run ? (run.cfg.fuses || 0) : 0,
      notes: notesRead, explored: exploredPct(), coins: coinsRun, stones,
      battery, sanity, stamina, powerOn, entities: entities.length,
      hidden: !!hiding, qte: qte ? qte.kind : null,
      secretFound, secretDoorOpen: !!(secret && secret.door.open),
      paused: mode === 'paused'
    };
  }

  function applyItemUse(use) {
    if (!use || !run) return false;
    let handled = false;
    if (use.battery) {
      const add = Math.round(use.battery * (1 + mods().batteryPickup));
      battery = clamp(battery + add, 0, 100);
      Z.Audio.pickup();
      emitToast('باتری شارژ شد: +' + fa(add) + '٪', 'good', 1800);
      handled = true;
    }
    if (use.sanity) {
      const add = Math.round(use.sanity);
      sanity = clamp(sanity + add, 5, 100);
      Z.Audio.checkpoint();
      emitToast('آرامش بازیابی شد: +' + fa(add) + '٪', 'good', 1800);
      handled = true;
    }
    if (use.stones) {
      stones += use.stones;
      Z.Audio.pickup();
      emitToast(fa(use.stones) + ' سنگ آمادهٔ پرتاب شد.', 'info', 1600);
      handled = true;
    }
    if (use.flare) {
      triggerFlare();
      handled = true;
    }
    if (use.revealMap) {
      if (explored) for (const f of world.floors) explored[f.y * world.cols + f.x] = 1;
      mapOpen = true;
      if (refs.minimapWrap) refs.minimapWrap.hidden = false;
      Z.Audio.note();
      emitToast('نقشهٔ طبقه روی ذهنت حک شد. (Tab)', 'good', 2400);
      handled = true;
    }
    if (handled) { updateHUD(); updateObjective(); saveRun(); }
    return handled;
  }

  function onKeyDownBound(e) { onKeyDown(e); }
  function onKeyUpBound(e) { onKeyUp(e); }

  function bind() {
    if (bound) return;
    bound = true;
    if (!refs) bindDOM();
    document.addEventListener('keydown', onKeyDownBound);
    document.addEventListener('keyup', onKeyUpBound);
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    window.addEventListener('pointerup', onPointerUp, { passive: true });
    window.addEventListener('pointercancel', onPointerUp, { passive: true });
    document.addEventListener('pointerlockchange', onLockChange);
    window.addEventListener('resize', resize);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && mode === 'playing') togglePause();
    });
    if (cvs) cvs.addEventListener('contextmenu', e => e.preventDefault());
    const c3 = Z.Render3D && Z.Render3D.getCanvas();
    if (c3) c3.addEventListener('contextmenu', e => e.preventDefault());
    bindTouch();
    document.addEventListener('click', (e) => {
      const buy = e.target.closest('[data-shop-buy]');
      if (buy) { e.preventDefault(); buyShopItem(buy.getAttribute('data-shop-buy')); return; }
      const act = e.target.closest('[data-shop]');
      if (act && act.getAttribute('data-shop') === 'close') { e.preventDefault(); closeShop(); return; }
    });

    const on = (id, fn) => {
      const el = Z.$(id);
      if (el) el.addEventListener('click', e => {
        e.preventDefault();
        wakeAudio();
        fn();
      });
    };
    // فصل بعد را رابط کاربری ترتیب می‌دهد (سینمایی پایان فصل و شروع فصل بعد)
    on('noteClose', closeNote);
    on('chestClose', finishChest);
    on('resumeBtn', togglePause);
    on('pauseSaveBtn', () => quitToMenu(true));
    on('pauseRestartBtn', restart);
    on('retryBtn', restart);
    on('deathMenuBtn', () => quitToMenu(false));
    on('againBtn', restart);
    on('winMenuBtn', () => quitToMenu(false));
    on('nextChapterBtn', () => {
      Z.bus.emit('request-next-chapter', getRunInfo());
    });
    on('qteWrap', pressQte);

    resize();
    requestAnimationFrame(frame);
  }

  Z.Engine = {
    bind, resize, start, resume, restart, nextChapterRun, quitToMenu,
    togglePause, requestBag, closeNote, finishChest, applyItemUse, saveRun, getRunInfo, isActive,
    die, winRun, bindDOM, hideOverlays,
    debug: {
      get snapshot() {
        return {
          mode, hiding: !!hiding, qte: qte ? qte.kind : null, grabCd,
          perk: Z.characterPerk ? Z.characterPerk(Z.data.profile.character) : null,
          perkUsed: run && run.perkUsed ? Object.assign({}, run.perkUsed) : {},
          world: world ? { cols: world.cols, rows: world.rows, floors: world.floors.length, maxD: world.maxD, rooms: world.rooms.length } : null,
          sanity, stamina, x: player ? player.x : 0, y: player ? player.y : 0,
          angle: player ? player.angle : 0,
          hides: hides.map(h => ({ x: h.x, y: h.y, rot: h.rot })),
          traps: traps.map(t => ({ x: t.x, y: t.y, rot: t.rot, armed: t.armed })),
          lockers: lockers.map(l => ({ x: l.x, y: l.y, rot: l.rot, looted: l.looted })),
          secret: secret ? { x: secret.x, y: secret.y, px: secret.px, py: secret.py, open: secret.door.open } : null,
          secretFound,
          entities: entities.map(e => ({ x: e.x, y: e.y, state: e.state, kind: e.kind }))
        };
      },
      teleport(x, y) {
        if (!player) return;
        player.x = x; player.y = y; player.vx = 0; player.vy = 0;
        camX = x; camY = y;
      },
      teleportEntity(i, x, y) {
        const e = entities[i];
        if (!e) return;
        e.x = x; e.y = y; e.path = null; e.repath = 0;
      },
      hideAt(i) {
        if (hides[i]) hideIn(hides[i]);
      },
      press(n) {
        for (let i = 0; i < (n || 1); i++) pressQte();
      },
      qteTick(sec) {
        let left = sec;
        while (left > 0 && qte && mode === 'qte') {
          const step = Math.min(left, 0.1);
          updateQte(step);
          left -= step;
        }
      }
    }
  };

})(window.ZZ);
