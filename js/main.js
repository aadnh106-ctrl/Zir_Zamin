/* =========================================================
   زیر زمین — تمام ساحتی: راه‌اندازی، تنظیمات و فضای منو
   ========================================================= */
'use strict';
(function (Z) {
  const $ = Z.$;
  let audioReady = false;
  let menuCanvas = null;
  let menuCtx = null;
  let menuW = 0, menuH = 0, menuDPR = 1;
  let menuDots = [];
  let lastMenuFrame = 0;

  /* ---------- اعمال تنظیمات ---------- */
  function applySettings() {
    const s = (Z.data && Z.data.settings) || {};
    document.body.classList.toggle('reduce-fx', !!s.reduceFx);
    document.body.classList.toggle('no-shake', s.shake === false);
    const touch = !!s.mobileControls || ('ontouchstart' in window) || (navigator.maxTouchPoints > 0);
    document.body.classList.toggle('touch-mode', touch);

    if (Z.Audio) {
      Z.Audio.volumes.master = Number(s.master);
      Z.Audio.volumes.music = Number(s.music);
      Z.Audio.volumes.sfx = Number(s.sfx);
      Z.Audio.muted = !!s.muted;
      if (Z.Audio.ctx) Z.Audio.applyVolumes();
    }

    if (Z.Engine && Z.Engine.resize) Z.Engine.resize();
  }
  Z.applySettings = applySettings;

  /* ---------- باز کردن قفل صدا با اولین لمس ---------- */
  function unlockAudio() {
    if (!Z.Audio) return;
    const ok = Z.Audio.init();
    if (!ok) return;
    if (!audioReady) {
      audioReady = true;
      applySettings();
      const active = Z.Engine && Z.Engine.isActive && Z.Engine.isActive();
      if (!active && Z.Music) Z.Music.play('menu');
    } else if (Z.Audio.ctx && Z.Audio.ctx.state === 'suspended') {
      Z.Audio.ctx.resume();
    }
  }
  Z.unlockAudio = unlockAudio;

  function bindAudioUnlock() {
    const wake = () => unlockAudio();
    window.addEventListener('pointerdown', wake, { capture: true, passive: true });
    window.addEventListener('touchstart', wake, { capture: true, passive: true });
    window.addEventListener('keydown', wake, { capture: true });
  }

  /* ---------- پیش‌بارگذاری چهره‌ها ---------- */
  function preloadFaces() {
    const list = (Z.CHARACTERS || []).slice();
    if (Z.CREATURE) list.push(Z.CREATURE);
    list.forEach(c => {
      const img = new Image();
      img.decoding = 'async';
      img.src = c.file;
    });
  }

  /* ---------- ذرات آرام منو ---------- */
  function initMenuCanvas() {
    menuCanvas = $('menuCanvas');
    if (!menuCanvas) return;
    menuCtx = menuCanvas.getContext('2d');
    window.addEventListener('resize', resizeMenu);
    resizeMenu();
    requestAnimationFrame(stepMenu);
  }

  function resizeMenu() {
    if (!menuCanvas) return;
    menuDPR = Math.min(1.25, window.devicePixelRatio || 1);
    menuW = window.innerWidth;
    menuH = window.innerHeight;
    menuCanvas.width = Math.max(1, Math.floor(menuW * menuDPR));
    menuCanvas.height = Math.max(1, Math.floor(menuH * menuDPR));
    const count = menuW < 700 ? 12 : 22;
    if (menuDots.length !== count) {
      menuDots = Array.from({ length: count }, () => spawnDot(true));
    }
  }

  function spawnDot(anywhere) {
    return {
      x: Math.random() * menuW,
      y: anywhere ? Math.random() * menuH : menuH + 12,
      r: 0.6 + Math.random() * 1.9,
      vx: (Math.random() - .5) * .13,
      vy: -(0.06 + Math.random() * .2),
      a: .14 + Math.random() * .5,
      phase: Math.random() * Math.PI * 2,
      warm: Math.random() < .22
    };
  }

  function stepMenu(t) {
    requestAnimationFrame(stepMenu);
    if (!menuCtx || document.hidden || document.body.classList.contains('in-game')) return;
    // ~30fps: ذرات post-process سنگینی ندارند، نیازی به ۶۰ فریم نیست
    if (t - lastMenuFrame < 33) return;
    lastMenuFrame = t;

    const reduced = document.body.classList.contains('reduce-fx');
    menuCtx.setTransform(menuDPR, 0, 0, menuDPR, 0, 0);
    menuCtx.clearRect(0, 0, menuW, menuH);

    const time = t * .001;
    for (let i = 0; i < menuDots.length; i++) {
      const d = menuDots[i];
      if (!reduced) {
        d.x += d.vx;
        d.y += d.vy;
        d.vy -= .0008;
        if (d.y < -14) menuDots[i] = spawnDot(false);
        if (d.x < -14) d.x = menuW + 12;
        if (d.x > menuW + 14) d.x = -12;
      }
      const twinkle = .6 + Math.sin(time * 1.4 + d.phase) * .4;
      menuCtx.fillStyle = d.warm
        ? 'rgba(251,191,36,' + (d.a * twinkle).toFixed(3) + ')'
        : 'rgba(109,124,255,' + (d.a * twinkle).toFixed(3) + ')';
      menuCtx.beginPath();
      menuCtx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
      menuCtx.fill();
    }
  }

  /* ---------- راه‌اندازی ---------- */
  function boot() {
    if (!Z.data || !Z.UI || !Z.Engine) {
      console.warn('Zir Zamin: هستهٔ بازی بارگذاری نشد.');
      return;
    }
    preloadFaces();
    bindAudioUnlock();
    applySettings();
    initMenuCanvas();
    Z.Engine.bind();
    Z.UI.init();
    if (Z.Online && Z.Online.init) Z.Online.init();

    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && Z.Audio && Z.Audio.ctx && Z.Audio.ctx.state === 'suspended') {
        Z.Audio.ctx.resume();
      }
    });

    console.info('زیر زمین — تمام ساحتی آماده است.');
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})(window.ZZ);
