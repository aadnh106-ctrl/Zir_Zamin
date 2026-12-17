/* =========================================================
   زیر زمین — موتور سه‌بعدی واقع‌گرایانه (Three.js)
   خانهٔ معلم: دیوارهای کاغذدیواری، کف چوبی، مبلمان، سایه و مه
   دید اول‌شخص، چراغ‌قوه و حالت «چشم‌بسته» (پژواک صوتی)
   ========================================================= */
'use strict';
(function (Z) {
  const TILE = Z.TILE || 48;
  const EYE = 1.62;
  const WALL_H = 3.2;
  const MAX_PARTICLES = 260;

  let THREE = null;
  let renderer = null, scene = null, camera = null, canvas = null;
  let ready = false, failed = false;
  let world = null, worldGroup = null, actorGroup = null, particleGroup = null;
  let trapShapes = [];
  let lockerShapes = [];
  let secretShape = null;
  let tex = null, mats = null, glowTex = null;
  let ambient = null, hemi = null, fill = null, flash = null, sonar = null;
  let gateLight = null, checkLight = null, lampLights = [];
  let sconceLights = [];
  let gateParts = null, breakerParts = null, checkpointParts = null;
  let dynamic = null, particleMesh = null, particleGeo = null, particlePos = null, particleCol = null;
  let ringPool = [];
  let portraitCache = Object.create(null);
  let elapsed = 0, lastTime = 0, bobPhase = 0, prevX = null, prevZ = null;
  let echoArmed = true, currentBlind = false;
  let dust = null;
  let rain = null, rainPos = null, rainGeo = null;
  let viewModel = null, vmLens = null;

  /* ---------- کمکی ---------- */
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const hash = (x, y) => {
    let h = (x * 374761393 + y * 668265263) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
  };
  const toX = wx => wx / TILE;
  const toZ = wy => wy / TILE;

  /* ---------- بافت‌های رویه‌ای ---------- */
  function canvasTexture(size, draw, nearest) {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d');
    draw(g, size);
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = nearest ? THREE.NearestFilter : THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.anisotropy = 4;
    if (t.colorSpace !== undefined && THREE.SRGBColorSpace) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  function makeTextures() {
    /* کاغذدیواری قدیمی با راه‌راه، گل‌های محو و لکه‌های رطوبت */
    const wallpaper = canvasTexture(256, (g, s) => {
      g.fillStyle = '#8d8672'; g.fillRect(0, 0, s, s);
      for (let x = 0; x < s; x++) {
        const v = 138 + Math.sin(x * 0.5) * 5 + (hash(x, 3) - .5) * 9;
        g.fillStyle = 'rgb(' + (v | 0) + ',' + ((v - 9) | 0) + ',' + ((v - 22) | 0) + ')';
        g.fillRect(x, 0, 1, s);
      }
      /* نوارهای عمودی */
      g.fillStyle = 'rgba(108,96,72,.35)';
      for (let x = 8; x < s; x += 28) g.fillRect(x, 0, 3, s);
      /* گل‌های محو */
      for (let gy = 0; gy < 6; gy++) {
        for (let gx = 0; gx < 6; gx++) {
          const cx = gx * 44 + 24 + (gy % 2 ? 18 : 0), cy = gy * 44 + 22;
          g.strokeStyle = 'rgba(92,78,58,.20)';
          g.lineWidth = 2;
          g.beginPath();
          for (let k = 0; k < 6; k++) {
            const a = k / 6 * Math.PI * 2;
            g.ellipse(cx + Math.cos(a) * 9, cy + Math.sin(a) * 9, 6, 3, a, 0, Math.PI * 2);
          }
          g.stroke();
          g.fillStyle = 'rgba(90,74,52,.16)';
          g.beginPath(); g.arc(cx, cy, 4, 0, Math.PI * 2); g.fill();
        }
      }
      /* لکه‌ها و کنده‌شدگی */
      for (let i = 0; i < 26; i++) {
        const x = hash(i * 7, 11) * s, y = hash(i * 13, 5) * s;
        const r = 4 + hash(i * 3, 9) * 22;
        const grd = g.createRadialGradient(x, y, 0, x, y, r);
        grd.addColorStop(0, 'rgba(52,42,30,.22)');
        grd.addColorStop(1, 'rgba(52,42,30,0)');
        g.fillStyle = grd; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
      }
      for (let i = 0; i < 7; i++) {
        const x = hash(i * 19, 3) * s, y = hash(i * 23, 7) * s;
        g.fillStyle = 'rgba(210,200,180,.20)';
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + 14, y + 5); g.lineTo(x + 10, y + 30); g.lineTo(x - 4, y + 22);
        g.closePath(); g.fill();
      }
    });

    /* کف چوبی — تخته‌های بلند */
    const wood = canvasTexture(512, (g, s) => {
      g.fillStyle = '#4a3423'; g.fillRect(0, 0, s, s);
      const plank = 64;
      for (let y = 0; y < s; y += plank) {
        for (let x = 0; x < s; x += 2) {
          const n = hash(x, y + 9);
          const v = 58 + n * 30;
          g.fillStyle = 'rgb(' + (v + 18 | 0) + ',' + (v | 0) + ',' + (v * .58 | 0) + ')';
          g.fillRect(x, y, 2, plank - 2);
        }
        g.fillStyle = 'rgba(20,12,8,.65)';
        g.fillRect(0, y + plank - 3, s, 3);
        g.fillStyle = 'rgba(255,230,190,.05)';
        g.fillRect(0, y + 1, s, 1);
        const off = ((y / plank) % 2) * 170;
        for (let x = off; x < s; x += 340) {
          g.fillStyle = 'rgba(24,14,9,.6)';
          g.fillRect(x, y, 2, plank - 2);
        }
      }
      for (let i = 0; i < 40; i++) {
        const x = hash(i * 5, 2) * s, y = hash(i * 11, 4) * s;
        g.strokeStyle = 'rgba(30,18,10,.28)';
        g.lineWidth = 1;
        g.beginPath();
        g.moveTo(x, y);
        g.bezierCurveTo(x + 30, y + 6, x + 40, y - 5, x + 80, y + 2);
        g.stroke();
      }
    });

    /* سقف گچی ترک‌خورده */
    const plaster = canvasTexture(256, (g, s) => {
      g.fillStyle = '#a49d8c'; g.fillRect(0, 0, s, s);
      const img = g.getImageData(0, 0, s, s);
      const d = img.data;
      for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
        const n = (hash(x + 31, y + 7) - .5) * 28;
        const i = (y * s + x) * 4;
        d[i] = clamp(164 + n, 0, 255); d[i + 1] = clamp(157 + n, 0, 255); d[i + 2] = clamp(140 + n, 0, 255);
      }
      g.putImageData(img, 0, 0);
      g.strokeStyle = 'rgba(60,52,40,.35)'; g.lineWidth = 1;
      for (let i = 0; i < 7; i++) {
        let x = hash(i * 13, 2) * s, y = hash(i * 17, 8) * s;
        g.beginPath(); g.moveTo(x, y);
        for (let k = 0; k < 4; k++) { x += (hash(i * 3 + k, 5) - .5) * 50; y += 20 + hash(i + k, 9) * 24; g.lineTo(x, y); }
        g.stroke();
      }
      for (let i = 0; i < 14; i++) {
        g.fillStyle = 'rgba(70,60,44,.12)';
        g.beginPath();
        g.ellipse(hash(i, 3) * s, hash(i, 7) * s, 8 + hash(i, 1) * 30, 4 + hash(i, 4) * 14, hash(i, 6) * 3, 0, Math.PI * 2);
        g.fill();
      }
    });

    /* چوب تیرهٔ مبلمان و قرنیز */
    const trim = canvasTexture(128, (g, s) => {
      g.fillStyle = '#4a3020'; g.fillRect(0, 0, s, s);
      for (let y = 0; y < s; y++) {
        const v = 62 + hash(3, y) * 26;
        g.fillStyle = 'rgba(' + (v + 22 | 0) + ',' + (v | 0) + ',' + (v * .55 | 0) + ',.5)';
        g.fillRect(0, y, s, 1);
      }
      g.fillStyle = 'rgba(20,10,4,.35)';
      for (let i = 0; i < 9; i++) g.fillRect(hash(i, 2) * s, 0, 1, s);
    }, true);

    /* پارچه — پرده و روتختی */
    const fabric = canvasTexture(128, (g, s) => {
      g.fillStyle = '#5b2626'; g.fillRect(0, 0, s, s);
      for (let y = 0; y < s; y += 4) { g.fillStyle = 'rgba(0,0,0,.10)'; g.fillRect(0, y, s, 2); }
      for (let x = 0; x < s; x += 4) { g.fillStyle = 'rgba(255,190,170,.04)'; g.fillRect(x, 0, 2, s); }
      for (let i = 0; i < 24; i++) {
        g.fillStyle = 'rgba(30,10,10,.18)';
        g.fillRect(hash(i, 2) * s, hash(i, 7) * s, 2 + hash(i, 4) * 10, 2 + hash(i, 6) * 8);
      }
    });

    /* فلز زنگ‌زده */
    const metal = canvasTexture(128, (g, s) => {
      g.fillStyle = '#5f6260'; g.fillRect(0, 0, s, s);
      for (let i = 0; i < 50; i++) {
        g.fillStyle = 'rgba(' + (90 + hash(i, 3) * 60 | 0) + ',' + (70 + hash(i, 5) * 40 | 0) + ',' + (45 + hash(i, 7) * 30 | 0) + ',.25)';
        g.beginPath(); g.arc(hash(i, 2) * s, hash(i, 6) * s, 1 + hash(i, 4) * 6, 0, Math.PI * 2); g.fill();
      }
      g.fillStyle = 'rgba(255,255,255,.10)';
      g.fillRect(0, 0, s, 2); g.fillRect(0, s - 2, s, 2);
      g.fillStyle = 'rgba(0,0,0,.4)';
      for (let i = 0; i < 5; i++) g.fillRect(hash(i, 9) * s, 0, 2, s);
    }, true);

    /* چوب در */
    const door = canvasTexture(256, (g, s) => {
      g.fillStyle = '#4d3322'; g.fillRect(0, 0, s, s);
      for (let y = 0; y < s; y++) {
        const v = 70 + hash(7, y) * 20;
        g.fillStyle = 'rgba(' + (v + 20 | 0) + ',' + (v | 0) + ',' + (v * .55 | 0) + ',.55)';
        g.fillRect(0, y, s, 1);
      }
      /* قاب‌های تزئینی */
      g.strokeStyle = 'rgba(24,14,8,.7)'; g.lineWidth = 8;
      g.strokeRect(28, 26, s - 56, 84);
      g.strokeRect(28, 140, s - 56, 90);
      g.strokeStyle = 'rgba(255,220,170,.08)'; g.lineWidth = 2;
      g.strokeRect(34, 32, s - 68, 72);
      g.strokeRect(34, 146, s - 68, 78);
    }, true);

    /* قالیچه */
    const rug = canvasTexture(256, (g, s) => {
      g.fillStyle = '#5e1e1e'; g.fillRect(0, 0, s, s);
      g.strokeStyle = 'rgba(214,176,110,.5)'; g.lineWidth = 6; g.strokeRect(10, 10, s - 20, s - 20);
      g.strokeStyle = 'rgba(214,176,110,.28)'; g.lineWidth = 2; g.strokeRect(24, 24, s - 48, s - 48);
      for (let i = 0; i < 30; i++) {
        g.fillStyle = 'rgba(214,176,110,' + (0.12 + hash(i, 3) * .2) + ')';
        const x = 30 + hash(i, 4) * (s - 60), y = 30 + hash(i, 8) * (s - 60);
        g.beginPath(); g.moveTo(x, y - 8); g.lineTo(x + 8, y); g.lineTo(x, y + 8); g.lineTo(x - 8, y); g.closePath(); g.fill();
      }
      g.fillStyle = 'rgba(20,8,8,.3)';
      for (let i = 0; i < 40; i++) g.fillRect(hash(i, 2) * s, hash(i, 9) * s, 3, 2);
    });

    const bump = canvasTexture(128, (g, s) => {
      const img = g.createImageData(s, s);
      const d = img.data;
      for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
        const v = 110 + hash(x, y) * 90;
        const i = (y * s + x) * 4;
        d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255;
      }
      g.putImageData(img, 0, 0);
    });
    bump.colorSpace = THREE.NoColorSpace;

    return { wallpaper, wood, plaster, trim, fabric, metal, door, rug, bump };
  }

  function makeGlowTexture() {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d');
    const grd = g.createRadialGradient(64, 64, 2, 64, 64, 64);
    grd.addColorStop(0, 'rgba(255,255,255,1)');
    grd.addColorStop(.2, 'rgba(255,255,255,.7)');
    grd.addColorStop(.55, 'rgba(255,255,255,.16)');
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(c);
    t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearFilter;
    if (t.colorSpace !== undefined && THREE.SRGBColorSpace) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  /* ---------- چهره‌ها ---------- */
  function portraitTexture(id) {
    if (portraitCache[id]) return portraitCache[id];
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const g = c.getContext('2d');
    g.fillStyle = '#07110f'; g.fillRect(0, 0, 256, 256);
    const t = new THREE.CanvasTexture(c);
    t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearFilter;
    if (t.colorSpace !== undefined && THREE.SRGBColorSpace) t.colorSpace = THREE.SRGBColorSpace;
    portraitCache[id] = t;
    const url = (Z.PORTRAITS && Z.PORTRAITS[id]) || '';
    if (url) {
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => {
        g.clearRect(0, 0, 256, 256);
        const sc = Math.max(256 / img.width, 256 / img.height);
        const w = img.width * sc, h = img.height * sc;
        g.drawImage(img, (256 - w) / 2, (256 - h) / 2, w, h);
        /* وینیت دایره‌ای تا لبه‌ها محو شوند */
        g.globalCompositeOperation = 'destination-in';
        const grd = g.createRadialGradient(128, 118, 40, 128, 128, 128);
        grd.addColorStop(0, 'rgba(0,0,0,1)');
        grd.addColorStop(.72, 'rgba(0,0,0,.95)');
        grd.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = grd; g.fillRect(0, 0, 256, 256);
        g.globalCompositeOperation = 'source-over';
        /* خراش و خون روی چهره */
        g.strokeStyle = 'rgba(60,10,8,.55)'; g.lineWidth = 2;
        g.beginPath(); g.moveTo(150, 70); g.lineTo(168, 150); g.stroke();
        g.fillStyle = 'rgba(0,0,0,.35)';
        g.fillRect(0, 0, 256, 22);
        t.needsUpdate = true;
      };
      img.src = url;
    }
    return t;
  }

  /* ---------- هندسهٔ ادغام‌شده ---------- */
  function makeQuadGeo(quads) {
    const n = quads.length;
    const pos = new Float32Array(n * 12);
    const nor = new Float32Array(n * 12);
    const uvs = new Float32Array(n * 8);
    const idx = new Uint32Array(n * 6);
    for (let i = 0; i < n; i++) {
      const q = quads[i];
      const o = i * 12, ou = i * 8, oi = i * 6;
      for (let k = 0; k < 4; k++) {
        pos[o + k * 3] = q.p[k][0];
        pos[o + k * 3 + 1] = q.p[k][1];
        pos[o + k * 3 + 2] = q.p[k][2];
        nor[o + k * 3] = q.n[0];
        nor[o + k * 3 + 1] = q.n[1];
        nor[o + k * 3 + 2] = q.n[2];
        uvs[ou + k * 2] = q.uv[k][0];
        uvs[ou + k * 2 + 1] = q.uv[k][1];
      }
      idx[oi] = i * 4; idx[oi + 1] = i * 4 + 1; idx[oi + 2] = i * 4 + 2;
      idx[oi + 3] = i * 4; idx[oi + 4] = i * 4 + 2; idx[oi + 5] = i * 4 + 3;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.computeBoundingSphere();
    return g;
  }

  function quad(list, p1, p2, p3, p4, n, uvScale) {
    list.push({
      p: [p1, p2, p3, p4], n,
      uv: [
        [p1[0] * uvScale + p1[2] * uvScale, p1[1] * uvScale],
        [p2[0] * uvScale + p2[2] * uvScale, p2[1] * uvScale],
        [p3[0] * uvScale + p3[2] * uvScale, p3[1] * uvScale],
        [p4[0] * uvScale + p4[2] * uvScale, p4[1] * uvScale]
      ]
    });
  }

  /* ---------- راه‌اندازی ---------- */
  function init(host) {
    if (ready) return true;
    if (failed) return false;
    THREE = window.THREE;
    if (!THREE) { failed = true; console.warn('Zir Zamin 3D: three.js بارگذاری نشد.'); return false; }
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
    } catch (err) {
      failed = true;
      console.warn('Zir Zamin 3D: WebGL در دسترس نیست.', err);
      return false;
    }

    canvas = renderer.domElement;
    canvas.id = 'game3d';
    canvas.className = 'game-canvas game3d';
    (host && host.parentNode ? host.parentNode : document.body).insertBefore(canvas, host ? host.nextSibling : null);

    if (renderer.outputColorSpace !== undefined && THREE.SRGBColorSpace) renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setClearColor(0x050403, 1);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.autoClear = true;

    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x050403);
    scene.fog = new THREE.FogExp2(0x080605, 0.062);

    camera = new THREE.PerspectiveCamera(72, 1, 0.05, 70);
    camera.rotation.order = 'YXZ';
    scene.add(camera);

    ambient = new THREE.AmbientLight(0x6b5a4a, 0.5);
    scene.add(ambient);
    hemi = new THREE.HemisphereLight(0x40506a, 0x0b0806, 0.42);
    scene.add(hemi);

    fill = new THREE.PointLight(0xffd9a8, 0.22, 4.5, 2);
    camera.add(fill);

    flash = new THREE.SpotLight(0xfff0c9, 2.7, 22, 0.52, 0.62, 1.2);
    flash.position.set(0.16, -0.12, 0.08);
    flash.target.position.set(0, 0, -1);
    flash.castShadow = true;
    flash.shadow.mapSize.set(1024, 1024);
    flash.shadow.bias = -0.0008;
    flash.shadow.camera.near = 0.3;
    flash.shadow.camera.far = 22;
    camera.add(flash);
    camera.add(flash.target);

    sonar = new THREE.PointLight(0x7ff0cc, 0, 20, 1.6);
    scene.add(sonar);
    gateLight = new THREE.PointLight(0xffb46b, 0, 10, 2);
    scene.add(gateLight);
    checkLight = new THREE.PointLight(0xffcf87, 0, 9, 2);
    scene.add(checkLight);

    tex = makeTextures();
    glowTex = makeGlowTexture();
    buildMaterials();
    makeRings();
    makeParticles();
    makeWeather();
    makeViewModel();
    resize();
    document.body.classList.add('webgl-3d');
    ready = true;
    return true;
  }

  function buildMaterials() {
    mats = {
      wall: new THREE.MeshStandardMaterial({
        map: tex.wallpaper, bumpMap: tex.bump, bumpScale: .012, roughness: .96, metalness: .01,
        emissive: 0x0c3a30, emissiveIntensity: 0, side: THREE.DoubleSide
      }),
      trim: new THREE.MeshStandardMaterial({
        map: tex.trim, roughness: .82, metalness: .02,
        emissive: 0x0a2a22, emissiveIntensity: 0, side: THREE.DoubleSide
      }),
      floor: new THREE.MeshStandardMaterial({
        map: tex.wood, bumpMap: tex.bump, bumpScale: .015, roughness: .88, metalness: .04,
        emissive: 0x0b322a, emissiveIntensity: 0, side: THREE.DoubleSide
      }),
      ceiling: new THREE.MeshStandardMaterial({
        map: tex.plaster, roughness: .98, metalness: 0,
        emissive: 0x083028, emissiveIntensity: 0, side: THREE.DoubleSide
      }),
      wood: new THREE.MeshStandardMaterial({ map: tex.trim, color: 0xb59a7c, roughness: .8, metalness: .03 }),
      darkWood: new THREE.MeshStandardMaterial({ map: tex.trim, color: 0x8a6c50, roughness: .85 }),
      fabric: new THREE.MeshStandardMaterial({ map: tex.fabric, roughness: .98, metalness: 0 }),
      linen: new THREE.MeshStandardMaterial({ color: 0xbdb4a0, roughness: .98 }),
      metal: new THREE.MeshStandardMaterial({ map: tex.metal, color: 0x9aa0a0, roughness: .55, metalness: .7 }),
      iron: new THREE.MeshStandardMaterial({ color: 0x2c2e2c, roughness: .5, metalness: .85 }),
      brass: new THREE.MeshStandardMaterial({ color: 0xb08a44, roughness: .35, metalness: .9 }),
      door: new THREE.MeshStandardMaterial({ map: tex.door, roughness: .84, metalness: .04 }),
      rug: new THREE.MeshStandardMaterial({ map: tex.rug, roughness: .98 }),
      glass: new THREE.MeshStandardMaterial({ color: 0x8fa8a8, roughness: .12, metalness: .2, transparent: true, opacity: .32 }),
      skin: new THREE.MeshStandardMaterial({ color: 0xc9b6a2, roughness: .92 }),
      clothA: new THREE.MeshStandardMaterial({ color: 0x35312f, roughness: 1 }),
      clothB: new THREE.MeshStandardMaterial({ color: 0x232a38, roughness: 1 }),
      grayHair: new THREE.MeshStandardMaterial({ color: 0xb9b4aa, roughness: 1 }),
      blood: new THREE.MeshStandardMaterial({ color: 0x2b0806, roughness: .5 }),
      puddle: new THREE.MeshStandardMaterial({ color: 0x0d1a1e, roughness: .08, metalness: .5, transparent: true, opacity: .8 }),
      paper: new THREE.MeshStandardMaterial({ color: 0xb6ad96, roughness: 1, side: THREE.DoubleSide }),
      cable: new THREE.MeshStandardMaterial({ color: 0x171a18, roughness: .9 }),
      flame: new THREE.MeshBasicMaterial({ color: 0xffc46b, transparent: true, opacity: .9 })
    };
  }

  function resize() {
    if (!renderer || !camera) return;
    const low = Z.data && Z.data.settings && Z.data.settings.quality === 'low';
    const dpr = Math.min(low ? 1 : 1.6, window.devicePixelRatio || 1);
    renderer.setPixelRatio(dpr);
    renderer.setSize(window.innerWidth, window.innerHeight);
    camera.aspect = window.innerWidth / Math.max(1, window.innerHeight);
    camera.updateProjectionMatrix();
  }

  function isReady() { return ready && !!scene && !!world; }

  function disposeGroup(g) {
    if (!g) return;
    g.traverse(o => { if (o.geometry) o.geometry.dispose(); });
    if (g.parent) g.parent.remove(g);
  }

  function setWorld(w) {
    if (!ready) return;
    world = w;
    if (worldGroup) { disposeGroup(worldGroup); worldGroup = null; }
    if (actorGroup) { disposeGroup(actorGroup); actorGroup = null; }
    if (particleGroup) { scene.remove(particleGroup); particleGroup = null; }
    if (dust) { scene.remove(dust); dust.geometry.dispose(); dust = null; }

    dynamic = {
      entities: new Map(), items: new Map(), chests: new Map(),
      projectiles: new Map(), hallu: null
    };
    lampLights = [];
    sconceLights = [];
    worldGroup = new THREE.Group();
    scene.add(worldGroup);
    actorGroup = new THREE.Group();
    scene.add(actorGroup);

    buildArchitecture();
    buildFurniture();
    buildGate();
    buildBreaker();
    buildCheckpoint();
    buildHides();
    buildTraps();
    buildLockers();
    buildSecret();
    buildProps();
    buildDust();
    makeParticles();
    makeRings();

    currentBlind = false;
    elapsed = 0;
    prevX = prevZ = null;
    echoArmed = true;
  }

  /* ---------- معماری خانه ---------- */
  function buildArchitecture() {
    const cols = world.cols, rows = world.rows, grid = world.grid;
    const wallQ = [], trimQ = [], floorQ = [], ceilQ = [];
    const H = WALL_H;

    const addFace = (list, x0, z0, x1, z1, n, u0, u1) => {
      list.push({
        p: [[x0, 0, z0], [x1, 0, z1], [x1, H, z1], [x0, H, z0]],
        n, uv: [[u0, 0], [u1, 0], [u1, H * .5], [u0, H * .5]]
      });
    };

    const addStrip = (list, x0, z0, x1, z1, y0, y1, n, u0, u1) => {
      list.push({
        p: [[x0, y0, z0], [x1, y0, z1], [x1, y1, z1], [x0, y1, z0]],
        n, uv: [[u0, 0], [u1, 0], [u1, (y1 - y0) * 4], [u0, (y1 - y0) * 4]]
      });
    };

    const addWallSide = (x, y, side) => {
      let x0, z0, x1, z1, nx = 0, nz = 0, u0, u1;
      if (side === 0) { // east face +X
        x0 = x1 = x + 1; z0 = y; z1 = y + 1; nx = 1; u0 = -z0 * .5; u1 = -z1 * .5;
      } else if (side === 1) { // west face -X
        x0 = x1 = x; z0 = y; z1 = y + 1; nx = -1; u0 = z0 * .5; u1 = z1 * .5;
      } else if (side === 2) { // south face +Z
        z0 = z1 = y + 1; x0 = x; x1 = x + 1; nz = 1; u0 = x0 * .5; u1 = x1 * .5;
      } else { // north face -Z
        z0 = z1 = y; x0 = x; x1 = x + 1; nz = -1; u0 = -x0 * .5; u1 = -x1 * .5;
      }
      addFace(wallQ, x0, z0, x1, z1, [nx, 0, nz], u0, u1);
      const off = 0.006;
      const ox = nx * off, oz = nz * off;
      const b0x = x0 + ox, b0z = z0 + oz, b1x = x1 + ox, b1z = z1 + oz;
      addStrip(trimQ, b0x, b0z, b1x, b1z, 0.001, 0.17, [nx, 0, nz], u0 * 2, u1 * 2);
      addStrip(trimQ, b0x, b0z, b1x, b1z, 0.98, 1.05, [nx, 0, nz], u0 * 2, u1 * 2);
      addStrip(trimQ, b0x, b0z, b1x, b1z, H - 0.12, H - 0.001, [nx, 0, nz], u0 * 2, u1 * 2);
    };

    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        if (grid[y * cols + x] !== 0) continue;
        if (x + 1 < cols && grid[y * cols + x + 1] === 1) addWallSide(x, y, 0);
        if (x - 1 >= 0 && grid[y * cols + x - 1] === 1) addWallSide(x, y, 1);
        if (y + 1 < rows && grid[(y + 1) * cols + x] === 1) addWallSide(x, y, 2);
        if (y - 1 >= 0 && grid[(y - 1) * cols + x] === 1) addWallSide(x, y, 3);
      }
    }

    for (const f of world.floors) {
      const x = f.x, y = f.y;
      floorQ.push({
        p: [[x, 0, y], [x + 1, 0, y], [x + 1, 0, y + 1], [x, 0, y + 1]],
        n: [0, 1, 0],
        uv: [[x * .25, y * .25], [x * .25 + .25, y * .25], [x * .25 + .25, y * .25 + .25], [x * .25, y * .25 + .25]]
      });
      ceilQ.push({
        p: [[x, H, y], [x, H, y + 1], [x + 1, H, y + 1], [x + 1, H, y]],
        n: [0, -1, 0],
        uv: [[x * .3, y * .3], [x * .3, y * .3 + .3], [x * .3 + .3, y * .3 + .3], [x * .3 + .3, y * .3]]
      });
    }

    const walls = new THREE.Mesh(makeQuadGeo(wallQ), mats.wall);
    const trims = new THREE.Mesh(makeQuadGeo(trimQ), mats.trim);
    const floors = new THREE.Mesh(makeQuadGeo(floorQ), mats.floor);
    const ceils = new THREE.Mesh(makeQuadGeo(ceilQ), mats.ceiling);
    walls.castShadow = true; walls.receiveShadow = true;
    trims.receiveShadow = true;
    floors.receiveShadow = true;
    ceils.receiveShadow = true;
    worldGroup.add(walls, trims, floors, ceils);
  }

  /* ---------- مبلمان ---------- */
  function addBox(parent, w, h, d, x, y, z, mat, rotY) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    if (rotY) m.rotation.y = rotY;
    m.castShadow = true; m.receiveShadow = true;
    parent.add(m);
    return m;
  }

  function addCyl(parent, rt, rb, h, x, y, z, mat, seg) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg || 10), mat);
    m.position.set(x, y, z);
    m.castShadow = true; m.receiveShadow = true;
    parent.add(m);
    return m;
  }

  function addTable(g, x, z, rot) {
    const grp = new THREE.Group();
    grp.position.set(x, 0, z); grp.rotation.y = rot || 0;
    addBox(grp, 1.05, .07, .72, 0, .76, 0, mats.darkWood);
    addBox(grp, .95, .03, .64, 0, .8, 0, mats.linen);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      addCyl(grp, .035, .045, .74, sx * .42, .37, sz * .26, mats.darkWood, 8);
    }
    /* دو صندلی */
    for (const sz of [-1, 1]) {
      const ch = new THREE.Group();
      ch.position.set(0, 0, sz * .62); ch.rotation.y = sz > 0 ? Math.PI : 0;
      addBox(ch, .44, .06, .44, 0, .46, 0, mats.wood);
      addBox(ch, .44, .55, .055, 0, .75, -.2, mats.wood);
      for (const sx of [-1, 1]) for (const oz of [-1, 1]) addCyl(ch, .022, .028, .46, sx * .17, .23, oz * .17, mats.darkWood, 6);
      grp.add(ch);
    }
    /* شمع و کتاب */
    addCyl(grp, .035, .04, .2, .28, .9, .12, mats.linen, 8);
    addBox(grp, .16, .02, .22, -.24, .82, .06, mats.fabric, .3);
    worldGroup.add(grp);
    return grp;
  }

  function addBed(g, x, z, rot) {
    const grp = new THREE.Group();
    grp.position.set(x, 0, z); grp.rotation.y = rot || 0;
    addBox(grp, 1.05, .28, 1.95, 0, .2, 0, mats.darkWood);
    addBox(grp, .98, .18, 1.82, 0, .42, 0, mats.linen);
    addBox(grp, 1.0, .08, 1.1, 0, .53, .32, mats.fabric);
    addBox(grp, .62, .12, .34, 0, .57, -.72, mats.linen);
    addBox(grp, 1.12, .75, .08, 0, .62, -1.02, mats.wood);
    worldGroup.add(grp);
    return grp;
  }

  function addCabinet(g, x, z, rot) {
    const grp = new THREE.Group();
    grp.position.set(x, 0, z); grp.rotation.y = rot || 0;
    addBox(grp, 1.0, 1.7, .44, 0, .85, 0, mats.darkWood);
    addBox(grp, .44, 1.5, .03, -.24, .86, .23, mats.wood);
    addBox(grp, .44, 1.5, .03, .24, .86, .23, mats.wood);
    addCyl(grp, .025, .025, .05, -.06, .9, .26, mats.brass, 6).rotation.x = Math.PI / 2;
    addCyl(grp, .025, .025, .05, .06, .9, .26, mats.brass, 6).rotation.x = Math.PI / 2;
    addBox(grp, 1.06, .07, .5, 0, 1.72, 0, mats.darkWood);
    worldGroup.add(grp);
    return grp;
  }

  function addShelf(g, x, z, rot) {
    const grp = new THREE.Group();
    grp.position.set(x, 0, z); grp.rotation.y = rot || 0;
    addBox(grp, 1.15, 1.9, .32, 0, .95, 0, mats.darkWood);
    for (let i = 0; i < 4; i++) addBox(grp, 1.05, .04, .3, 0, .5 + i * .4, .02, mats.wood);
    /* کتاب‌ها */
    const colors = [0x6b3a2a, 0x2c4a3a, 0x3a3a5a, 0x5a4a2a, 0x4a2a2a];
    for (let i = 0; i < 14; i++) {
      const m = new THREE.MeshBasicMaterial({ color: colors[i % colors.length] });
      const b = addBox(grp, .07 + hash(i, 2) * .05, .22 + hash(i, 4) * .1, .2, -.4 + (i % 7) * .13, .5 + Math.floor(i / 7) * .4 + .13, .02, m);
      b.rotation.z = (hash(i, 7) - .5) * .12;
    }
    worldGroup.add(grp);
    return grp;
  }

  function addClock(g, x, z, rot) {
    const grp = new THREE.Group();
    grp.position.set(x, 0, z); grp.rotation.y = rot || 0;
    addBox(grp, .52, 2.0, .36, 0, 1.0, 0, mats.darkWood);
    addBox(grp, .6, .1, .44, 0, 2.04, 0, mats.wood);
    addBox(grp, .46, .5, .04, 0, 1.55, .19, mats.brass);
    const face = new THREE.Mesh(new THREE.CircleGeometry(.2, 20), new THREE.MeshBasicMaterial({ color: 0xcfc6aa }));
    face.position.set(0, 1.55, .22); grp.add(face);
    addBox(grp, .015, .15, .01, 0, 1.58, .225, mats.iron).rotation.z = .5;
    addBox(grp, .012, .1, .01, .02, 1.54, .227, mats.iron).rotation.z = -1.1;
    addBox(grp, .34, .6, .04, 0, .55, .19, mats.brass);
    worldGroup.add(grp);
    return grp;
  }

  function addRug(x, z, w, d, rot) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mats.rug);
    m.rotation.x = -Math.PI / 2;
    m.rotation.z = rot || 0;
    m.position.set(x, .012, z);
    m.receiveShadow = true;
    worldGroup.add(m);
  }

  function addPainting(x, z, rot, portraitId) {
    const grp = new THREE.Group();
    grp.position.set(x, 1.7, z);
    grp.rotation.y = rot;
    addBox(grp, .76, .96, .07, 0, 0, 0, mats.brass);
    const t = portraitTexture(portraitId || 'moalem');
    const face = new THREE.Mesh(new THREE.PlaneGeometry(.64, .82), new THREE.MeshStandardMaterial({
      map: t, roughness: .95, transparent: true
    }));
    face.position.z = .041;
    grp.add(face);
    worldGroup.add(grp);
  }

  function addLamp(x, z) {
    const grp = new THREE.Group();
    grp.position.set(x, 0, z);
    addCyl(grp, .012, .012, .55, 0, 2.92, 0, mats.iron, 6);
    const shade = new THREE.Mesh(new THREE.CylinderGeometry(.18, .34, .24, 14, 1, true), new THREE.MeshStandardMaterial({
      color: 0x8a6a3a, emissive: 0xffb46b, emissiveIntensity: .8, roughness: .55, side: THREE.DoubleSide
    }));
    shade.position.y = 2.62; grp.add(shade);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(.075, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffdda0 }));
    bulb.position.y = 2.53; grp.add(bulb);
    const li = new THREE.PointLight(0xffc888, 1.05, 7.5, 2);
    li.position.y = 2.5; grp.add(li);
    lampLights.push(li);
    worldGroup.add(grp);
  }

  function addSconce(x, z, rot) {
    const grp = new THREE.Group();
    grp.position.set(x, 0, z); grp.rotation.y = rot;
    addBox(grp, .1, .22, .06, 0, 1.95, 0, mats.brass);
    const glow = new THREE.Mesh(new THREE.SphereGeometry(.06, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffcf88 }));
    glow.position.set(0, 1.95, .06); grp.add(glow);
    const spr = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTex, color: 0xffb768, transparent: true, opacity: .55,
      blending: THREE.AdditiveBlending, depthWrite: false
    }));
    spr.scale.set(.8, .8, 1); spr.position.set(0, 1.95, .1); grp.add(spr);
    if (sconceLights.length < 6) {
      const li = new THREE.PointLight(0xffb96b, .5, 4.6, 2);
      li.position.set(0, 1.9, .4);
      grp.add(li);
      sconceLights.push(li);
    }
    worldGroup.add(grp);
  }

  function buildFurniture() {
    const rooms = world.rooms || [];
    const cw = world.cols, ch = world.rows;
    const wallAt = (gx, gy) => (gx < 0 || gy < 0 || gx >= cw || gy >= ch) ? true : world.grid[gy * cw + gx] === 0;
    const floorAt = (gx, gy) => (gx < 0 || gy < 0 || gx >= cw || gy >= ch) ? false : world.grid[gy * cw + gx] === 1;
    const used = new Set();
    let lamps = 0;

    /* ستون‌های دیواریِ واقعیِ اطراف هر اتاق — دریچه‌ها به‌طور طبیعی کنار گذاشته می‌شوند */
    function perimeter(r) {
      const g = { n: [], s: [], w: [], e: [] };
      for (let x = r.x; x < r.x + r.w; x++) {
        if (wallAt(x, r.y - 1)) g.n.push(x);
        if (wallAt(x, r.y + r.h)) g.s.push(x);
      }
      for (let z = r.y; z < r.y + r.h; z++) {
        if (wallAt(r.x - 1, z)) g.w.push(z);
        if (wallAt(r.x + r.w, z)) g.e.push(z);
      }
      return g;
    }

    function wallPoint(r, g, key, t) {
      const list = g[key];
      if (!list || !list.length) return null;
      const c = list[Math.round(clamp(t, 0, 1) * (list.length - 1))];
      if (key === 'n') return { x: c + .5, z: r.y, rot: 0 };
      if (key === 's') return { x: c + .5, z: r.y + r.h, rot: Math.PI };
      if (key === 'w') return { x: r.x, z: c + .5, rot: Math.PI / 2 };
      return { x: r.x + r.w, z: c + .5, rot: -Math.PI / 2 };
    }

    /* لنگر روی دیوار؛ inset فاصلهٔ مرکز جسم از سطح دیوار به سمت اتاق */
    function place(r, g, key, t, inset) {
      if (!key) return null;
      const p = wallPoint(r, g, key, t);
      if (!p) return null;
      const x = p.x + Math.sin(p.rot) * inset;
      const z = p.z + Math.cos(p.rot) * inset;
      const gx = Math.floor(x), gy = Math.floor(z);
      if (!floorAt(gx, gy)) return null;
      const special = (gx === world.gate.x && gy === world.gate.y) ||
        (gx === world.breaker.x && gy === world.breaker.y) ||
        (gx === world.start.x && gy === world.start.y) ||
        (world.checkpoint && gx === world.checkpoint.cx && gy === world.checkpoint.cy) ||
        (world.hides && world.hides.some(h => h.cx === gx && h.cy === gy)) ||
        (world.lockers && world.lockers.some(l => l.cx === gx && l.cy === gy));
      if (special) return null;
      return { x, z, rot: p.rot, gx, gy };
    }

    function take(p) {
      if (!p) return false;
      const k = p.gy * cw + p.gx;
      if (used.has(k)) return false;
      used.add(k);
      return true;
    }

    function pickKey(g, pref) {
      for (const k of pref) if (g[k] && g[k].length) return k;
      return null;
    }

    rooms.forEach((r, i) => {
      const cx = r.x + r.w / 2, cz = r.y + r.h / 2;
      const g = perimeter(r);
      const big = r.w >= 4 && r.h >= 4;
      const mid = r.w >= 3 && r.h >= 3;

      if (lamps < 6 && (big || i % 2 === 0)) { addLamp(cx, cz); lamps++; }

      if (big) {
        /* تختخواب چسبیده به دیوار افقی، پاتختی کنارش، کمد روی دیوار مقابل */
        const bedKey = pickKey(g, ['n', 's', 'w', 'e']);
        const bed = place(r, g, bedKey, .34, 1.06);
        if (take(bed)) addBed(worldGroup, bed.x, bed.z, bed.rot);

        const same = bedKey;
        const opp = (bedKey === 'n') ? 's' : (bedKey === 's') ? 'n' : (bedKey === 'w') ? 'e' : 'w';
        const standKey = pickKey(g, [same, opp]);
        const stand = place(r, g, standKey, .64, .26);
        if (take(stand)) addCabinet(worldGroup, stand.x, stand.z, stand.rot);

        const ward = place(r, g, pickKey(g, [opp, same]), .52, .26);
        if (take(ward)) addCabinet(worldGroup, ward.x, ward.z, ward.rot);

        addRug(cx, cz + .15, Math.min(2.6, r.w - .8), Math.min(2.2, r.h - .8), 0);

        if (bed) {
          const pk = [bedKey];
          const pnt = place(r, g, pickKey(g, pk), .34, .06);
          if (pnt) addPainting(pnt.x, pnt.z, pnt.rot, i % 2 ? 'moalem' : 'modir');
        }
      } else if (mid) {
        const rot = r.w >= r.h ? 0 : Math.PI / 2;
        addTable(worldGroup, cx, cz, rot);
        addRug(cx, cz, Math.min(2.4, r.w - .5), Math.min(2.0, r.h - .5), rot);
        const shKey = pickKey(g, ['n', 'w', 'e', 's']);
        const sh = place(r, g, shKey, .5, .2);
        if (take(sh)) addShelf(worldGroup, sh.x, sh.z, sh.rot);
      }

      if (i % 3 === 0) {
        const ck = place(r, g, pickKey(g, ['w', 'e', 'n', 's']), .22, .2);
        if (take(ck)) addClock(worldGroup, ck.x, ck.z, ck.rot);
      }
    });

    /* چراغ‌های دیواریِ راهرو روی دیوارهای واقعی — نه میزهای شناور */
    const floors = world.floors;
    const step = Math.max(1, Math.floor(floors.length / 14));
    let sconces = 0;
    for (let i = 3; i < floors.length && sconces < 10; i += step) {
      const c = floors[i];
      if (c.x === world.gate.x && c.y === world.gate.y) continue;
      const side = findWallSide(c.x, c.y);
      if (!side) continue;
      const px = c.x + .5 + side[0] * .47;
      const pz = c.y + .5 + side[1] * .47;
      addSconce(px, pz, side[2]);
      sconces++;
    }

    /* قاب عکس روی دیوار نزدیک دروازه */
    const gs = findWallSide(world.gate.x, world.gate.y);
    addPainting(world.gate.x + .5 + gs[0] * .45, world.gate.y + .5 + gs[1] * .45, gs[2], 'moalem');

    /* قاب عکسِ خودِ بازمانده در اتاق شروع — تصویری که انتخاب کرده‌ای */
    const selfId = (Z.data && Z.data.profile && Z.data.profile.character) || 'ali';
    const ss = findWallSide(world.start.x, world.start.y);
    addPainting(world.start.x + .5 + ss[0] * .45, world.start.y + .5 + ss[1] * .45, ss[2], selfId);
  }

  /* ---------- دروازه، تابلو برق، استراحتگاه ---------- */
  function findWallSide(cx, cy) {
    const sides = [[0, -1, 0], [0, 1, Math.PI], [-1, 0, Math.PI / 2], [1, 0, -Math.PI / 2]];
    for (const s of sides) {
      const x = cx + s[0], y = cy + s[1];
      if (x < 0 || y < 0 || x >= world.cols || y >= world.rows) continue;
      if (world.grid[y * world.cols + x] === 0) return s;
    }
    return sides[0];
  }

  function buildGate() {
    const cx = world.gate.x, cy = world.gate.y;
    const side = findWallSide(cx, cy);
    const g = new THREE.Group();
    const dx = side[0], dz = side[1], rot = side[2];
    const px = cx + .5 + dx * .46, pz = cy + .5 + dz * .46;
    g.position.set(px, 0, pz);
    g.rotation.y = rot;

    const frame = new THREE.Group();
    addBox(frame, .16, 2.9, .22, -.88, 1.45, 0, mats.darkWood);
    addBox(frame, .16, 2.9, .22, .88, 1.45, 0, mats.darkWood);
    addBox(frame, 1.92, .18, .22, 0, 2.82, 0, mats.darkWood);

    const door = addBox(frame, 1.56, 2.62, .12, 0, 1.31, 0, mats.door);
    const chain = new THREE.Mesh(new THREE.TorusGeometry(.34, .022, 6, 18), mats.iron);
    chain.position.set(0, 1.48, .08); chain.rotation.x = Math.PI / 2; chain.scale.x = 1.5;
    frame.add(chain);

    gateParts = { locks: [] };
    const lockY = [0.85, 1.4, 1.95];
    lockY.forEach((y, i) => {
      addBox(frame, .13, .16, .08, -.5 + i * .5, y, .1, mats.brass);
      const l = new THREE.Mesh(new THREE.TorusGeometry(.045, .012, 6, 12), mats.brass);
      l.position.set(-.5 + i * .5, y + .1, .1); frame.add(l);
      gateParts.locks.push(l);
    });
    /* نور بالای در */
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(.07, 8, 6), mats.flame);
    bulb.position.set(0, 2.62, .18); frame.add(bulb);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTex, color: 0xffb46b, transparent: true, opacity: .5,
      blending: THREE.AdditiveBlending, depthWrite: false
    }));
    halo.scale.set(1.3, 1.3, 1); halo.position.set(0, 2.62, .22); frame.add(halo);

    const marker = makeMarker(0xf4c069, 1.2);
    marker.position.set(0, 1.5, .12);
    frame.add(marker);
    gateParts.marker = marker;

    g.add(frame);
    worldGroup.add(g);
    gateLight.position.set(px, 2.3, pz);
    gateLight.intensity = 0;
  }

  function buildBreaker() {
    const cx = world.breaker.x, cy = world.breaker.y;
    const side = findWallSide(cx, cy);
    const g = new THREE.Group();
    g.position.set(cx + .5 + side[0] * .42, 0, cy + .5 + side[1] * .42);
    g.rotation.y = side[2];
    addBox(g, .7, .95, .16, 0, 1.35, 0, mats.metal);
    for (let i = 0; i < 4; i++) {
      addBox(g, .09, .26, .05, -.24 + i * .16, 1.5, .1, mats.iron);
      addBox(g, .05, .1, .04, -.24 + i * .16, 1.62, .13, mats.brass);
    }
    const screenMat = new THREE.MeshStandardMaterial({ color: 0x1c3a36, emissive: 0xc08bff, emissiveIntensity: .7, roughness: .3 });
    addBox(g, .3, .16, .03, 0, 1.08, .1, screenMat);
    addCyl(g, .05, .05, .9, 0, .55, 0, mats.iron, 6);
    const marker = makeMarker(0xc08bff, .9);
    marker.position.set(0, 1.35, .2);
    g.add(marker);
    worldGroup.add(g);
    breakerParts = { mat: screenMat, marker };
  }

  function buildCheckpoint() {
    if (!world.checkpoint) { checkpointParts = null; return; }
    const cx = world.checkpoint.x, cy = world.checkpoint.y;
    const g = new THREE.Group();
    g.position.set(cx + .5, 0, cy + .5);
    addCyl(g, .28, .32, .05, 0, .52, 0, mats.darkWood, 12);
    addCyl(g, .04, .05, .5, 0, .27, 0, mats.darkWood, 8);
    addCyl(g, .035, .04, .22, 0, .66, 0, mats.linen, 8);
    const flame = new THREE.Mesh(new THREE.ConeGeometry(.055, .16, 8), mats.flame);
    flame.position.y = .84; g.add(flame);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTex, color: 0xffd487, transparent: true, opacity: .55,
      blending: THREE.AdditiveBlending, depthWrite: false
    }));
    halo.scale.set(1.0, 1.0, 1); halo.position.y = .84; g.add(halo);
    const marker = makeMarker(0xffd487, .95);
    marker.position.y = 1.05; g.add(marker);
    worldGroup.add(g);
    checkpointParts = { mat: mats.flame, marker, flame, halo };
    checkLight.position.set(cx + .5, 1.0, cy + .5);
  }

  /* مخفی‌گاه‌ها: کمدهایی که می‌شود داخلشان پنهان شد */
  function buildHides() {
    if (!world.hides) return;
    for (const h of world.hides) {
      addCabinet(worldGroup, toX(h.x), toZ(h.y), h.rot || 0);
    }
  }

  /* کشوهای قابل گشتن */
  function buildLockers() {
    lockerShapes = [];
    if (!world.lockers) return;
    for (const l of world.lockers) {
      const g = new THREE.Group();
      g.position.set(toX(l.x), 0, toZ(l.y));
      g.rotation.y = l.rot || 0;
      addBox(g, .52, .5, .34, 0, .25, 0, mats.darkWood);
      addBox(g, .46, .14, .03, 0, .36, .18, mats.wood);
      addBox(g, .46, .14, .03, 0, .18, .18, mats.wood);
      addCyl(g, .015, .015, .04, 0, .36, .2, mats.brass, 6).rotation.x = Math.PI / 2;
      addCyl(g, .015, .015, .04, 0, .18, .2, mats.brass, 6).rotation.x = Math.PI / 2;
      worldGroup.add(g);
      lockerShapes.push(g);
    }
  }

  /* درِ مخفی اتاق حقیقت */
  function buildSecret() {
    secretShape = null;
    if (!world.secret || !world.secret.door) return;
    const d = world.secret.door;
    const g = new THREE.Group();
    g.position.set(d.x + .5, 0, d.y + .5);
    g.rotation.y = d.rot || 0;
    addBox(g, .92, 1.9, .12, 0, .95, 0, mats.door);
    addBox(g, .78, .12, .03, 0, 1.18, .08, mats.brass);
    addBox(g, .78, .12, .03, 0, .62, .08, mats.brass);
    addCyl(g, .035, .035, .06, .28, .95, .1, mats.brass, 8).rotation.x = Math.PI / 2;
    const marker = makeMarker(0xc08bff, .9);
    marker.position.y = 2.15; g.add(marker);
    worldGroup.add(g);
    secretShape = g;
  }

  /* تله‌های فولادی: حلقه و دندان‌های فلزی روی زمین */
  function buildTraps() {
    trapShapes = [];
    if (!world.traps) return;
    for (const t of world.traps) {
      const g = new THREE.Group();
      g.position.set(toX(t.x), .012, toZ(t.y));
      g.rotation.y = t.rot || 0;
      const base = new THREE.Mesh(new THREE.CylinderGeometry(.17, .19, .025, 14), mats.iron);
      base.position.y = .012; base.receiveShadow = true; g.add(base);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(.14, .012, 6, 18), mats.metal);
      ring.rotation.x = Math.PI / 2; ring.position.y = .032; ring.castShadow = true; g.add(ring);
      for (let i = 0; i < 8; i++) {
        const a = i / 8 * Math.PI * 2;
        const tooth = new THREE.Mesh(new THREE.ConeGeometry(.016, .075, 4), mats.metal);
        tooth.position.set(Math.cos(a) * .13, .06, Math.sin(a) * .13);
        tooth.rotation.z = Math.cos(a) * .5;
        tooth.rotation.x = -Math.sin(a) * .5;
        tooth.castShadow = true;
        g.add(tooth);
      }
      worldGroup.add(g);
      trapShapes.push(g);
    }
  }

  function buildProps() {
    if (!world.props) return;
    const matsProp = {
      puddle: mats.puddle,
      blood: mats.blood,
      papers: mats.paper,
      cable: mats.cable,
      pipe: mats.iron
    };
    for (let i = 0; i < world.props.length; i++) {
      const p = world.props[i];
      if (!p) continue;
      const cx = (i % world.cols) + .5, cy = Math.floor(i / world.cols) + .5;
      if (p.type === 'pipe') {
        const pipe = new THREE.Mesh(new THREE.CylinderGeometry(.055, .055, .95, 8), matsProp.pipe);
        pipe.rotation.z = Math.PI / 2;
        pipe.rotation.y = p.rot || 0;
        pipe.position.set(cx, 2.75, cy);
        pipe.castShadow = true;
        worldGroup.add(pipe);
      } else if (p.type === 'papers') {
        const m = new THREE.Mesh(new THREE.PlaneGeometry(.42, .55), matsProp.papers);
        m.rotation.x = -Math.PI / 2; m.rotation.z = p.rot || 0;
        m.position.set(cx + .12, .016, cy - .08);
        worldGroup.add(m);
        const m2 = new THREE.Mesh(new THREE.PlaneGeometry(.34, .46), matsProp.papers);
        m2.rotation.x = -Math.PI / 2; m2.rotation.z = (p.rot || 0) + .5;
        m2.position.set(cx - .18, .017, cy + .16);
        worldGroup.add(m2);
      } else {
        const m = new THREE.Mesh(new THREE.CircleGeometry(p.type === 'puddle' ? (p.r || .7) * .7 : .32, 14), matsProp[p.type] || mats.paper);
        m.rotation.x = -Math.PI / 2; m.rotation.z = p.rot || 0;
        m.position.set(cx, .014, cy);
        if (p.type === 'puddle') m.scale.set(1.4, 1, 1);
        worldGroup.add(m);
      }
    }
    /* چند ترک روی دیوار نزدیک دروازه */
    for (let i = 0; i < 8; i++) {
      const f = world.floors[(i * 37) % world.floors.length];
      if (!f) continue;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(.5, .02), mats.blood);
      m.rotation.x = -Math.PI / 2; m.rotation.z = i * .7;
      m.position.set(f.x + .5, .015, f.y + .5);
      worldGroup.add(m);
    }
  }

  function buildDust() {
    const n = 340;
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      pos[i * 3] = world.start.x + (hash(i, 3) - .5) * 26;
      pos[i * 3 + 1] = .3 + hash(i, 7) * 2.6;
      pos[i * 3 + 2] = world.start.y + (hash(i, 11) - .5) * 26;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const m = new THREE.PointsMaterial({
      size: .018, color: 0xd8cbb4, transparent: true, opacity: .35,
      depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true
    });
    dust = new THREE.Points(g, m);
    dust.frustumCulled = false;
    scene.add(dust);
  }

  /* ---------- نشانگرها ---------- */
  function makeMarker(hex, size) {
    const mat = new THREE.SpriteMaterial({
      map: glowTex, color: hex, transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, fog: false
    });
    const s = new THREE.Sprite(mat);
    s.scale.set(size, size, 1);
    s.visible = false;
    return s;
  }

  /* ---------- موجودات ---------- */
  function buildCreature(kind, ghost) {
    kind = kind === 'modir' ? 'modir' : 'moalem';
    const g = new THREE.Group();
    const ghostly = !!ghost;
    const fade = ghostly ? .34 : 1;
    const isModir = kind === 'modir';
    const cloth = new THREE.MeshStandardMaterial({
      color: isModir ? 0x1f2632 : 0x2a2725, roughness: 1,
      transparent: ghostly, opacity: fade
    });
    const cloth2 = new THREE.MeshStandardMaterial({
      color: isModir ? 0x2b3444 : 0x3a2c26, roughness: 1,
      transparent: ghostly, opacity: fade
    });
    const skin = new THREE.MeshStandardMaterial({ color: 0xcbb8a4, roughness: .95, transparent: ghostly, opacity: fade });
    const hair = new THREE.MeshStandardMaterial({ color: 0xb5afa3, roughness: 1, transparent: ghostly, opacity: fade });
    const parts = { arms: [], legs: [], bat: null, face: null };

    if (!isModir) {
      /* معلم — پیرزن خمیده با دامن بلند و چوب‌دستی */
      const dress = new THREE.Mesh(new THREE.CylinderGeometry(.26, .52, 1.06, 16, 1), cloth);
      dress.position.y = .55; dress.castShadow = true; g.add(dress);
      const apron = new THREE.Mesh(new THREE.BoxGeometry(.34, .58, .025), cloth2);
      apron.position.set(0, .72, .2); g.add(apron);
      const torso = new THREE.Mesh(new THREE.CapsuleGeometry(.22, .3, 4, 12), cloth2);
      torso.position.y = 1.16; torso.scale.z = .8; torso.castShadow = true; g.add(torso);
      const shawl = new THREE.Mesh(new THREE.SphereGeometry(.33, 14, 10), cloth);
      shawl.scale.set(1, .55, .85); shawl.position.y = 1.3; g.add(shawl);
      const head = new THREE.Mesh(new THREE.SphereGeometry(.19, 18, 16), skin);
      head.position.y = 1.6; head.castShadow = true; g.add(head);
      const hairCap = new THREE.Mesh(new THREE.SphereGeometry(.215, 16, 12, 0, Math.PI * 2, 0, Math.PI * .62), hair);
      hairCap.position.y = 1.64; hairCap.rotation.x = -.12; g.add(hairCap);
      const bun = new THREE.Mesh(new THREE.SphereGeometry(.1, 10, 8), hair);
      bun.position.set(0, 1.68, -.16); g.add(bun);
      const nose = new THREE.Mesh(new THREE.ConeGeometry(.035, .12, 6), skin);
      nose.rotation.x = Math.PI / 2; nose.position.set(0, 1.58, .19); g.add(nose);

      const face = new THREE.Sprite(new THREE.SpriteMaterial({
        map: portraitTexture('moalem'), color: 0xffffff, transparent: true,
        depthWrite: false, fog: true, opacity: ghostly ? .4 : .98
      }));
      face.scale.set(.46, .5, 1); face.position.set(0, 1.6, .215); g.add(face);
      parts.face = face;

      for (const s of [-1, 1]) {
        const arm = new THREE.Mesh(new THREE.CapsuleGeometry(.055, .42, 4, 8), cloth);
        arm.position.set(s * .3, 1.12, .02);
        arm.rotation.z = s * .22;
        arm.castShadow = true;
        g.add(arm);
        parts.arms.push(arm);
        const hand = new THREE.Mesh(new THREE.SphereGeometry(.05, 8, 6), skin);
        hand.position.set(s * .38, .86, .03); g.add(hand);
      }
      const bat = new THREE.Mesh(new THREE.CylinderGeometry(.022, .05, .92, 8), mats.wood);
      bat.position.set(.46, .78, .16);
      bat.rotation.z = -.28; bat.rotation.x = .32;
      bat.castShadow = true; g.add(bat);
      parts.bat = bat;
      const footL = new THREE.Mesh(new THREE.SphereGeometry(.08, 8, 6), mats.skin);
      footL.scale.set(1, .7, 1.4); footL.position.set(-.12, .05, .05); g.add(footL);
      const footR = footL.clone(); footR.position.x = .12; g.add(footR);
    } else {
      /* مدیر — مرد بلندقد و لاغر با کت تیره */
      for (const s of [-1, 1]) {
        const leg = new THREE.Mesh(new THREE.CapsuleGeometry(.075, .58, 4, 8), cloth);
        leg.position.set(s * .13, .5, 0); leg.castShadow = true; g.add(leg);
        parts.legs.push(leg);
      }
      const torso = new THREE.Mesh(new THREE.CapsuleGeometry(.24, .5, 4, 12), cloth);
      torso.position.y = 1.24; torso.scale.z = .72; torso.castShadow = true; g.add(torso);
      const jacket = new THREE.Mesh(new THREE.BoxGeometry(.38, .5, .06), cloth2);
      jacket.position.set(0, 1.3, .18); g.add(jacket);
      const tie = new THREE.Mesh(new THREE.BoxGeometry(.055, .34, .02), new THREE.MeshStandardMaterial({ color: 0x7a1e1e, roughness: .8 }));
      tie.position.set(0, 1.38, .24); g.add(tie);
      const head = new THREE.Mesh(new THREE.SphereGeometry(.2, 16, 14), skin);
      head.position.y = 1.78; head.castShadow = true; g.add(head);
      const hairM = new THREE.Mesh(new THREE.SphereGeometry(.205, 14, 10, 0, Math.PI * 2, 0, Math.PI * .5), hair);
      hairM.position.y = 1.82; g.add(hairM);

      const face = new THREE.Sprite(new THREE.SpriteMaterial({
        map: portraitTexture('modir'), color: 0xffffff, transparent: true,
        depthWrite: false, fog: true, opacity: ghostly ? .4 : .98
      }));
      face.scale.set(.46, .5, 1); face.position.set(0, 1.78, .225); g.add(face);
      parts.face = face;

      for (const s of [-1, 1]) {
        const arm = new THREE.Mesh(new THREE.CapsuleGeometry(.06, .5, 4, 8), cloth);
        arm.position.set(s * .32, 1.22, 0);
        arm.rotation.z = s * .1;
        arm.castShadow = true; g.add(arm);
        parts.arms.push(arm);
        const hand = new THREE.Mesh(new THREE.SphereGeometry(.055, 8, 6), skin);
        hand.position.set(s * .36, .94, 0); g.add(hand);
      }
      /* عصای مدیر */
      const cane = new THREE.Mesh(new THREE.CylinderGeometry(.018, .025, 1.05, 6), mats.darkWood);
      cane.position.set(-.44, .52, .06); cane.rotation.z = .06; g.add(cane);
      parts.bat = cane;
    }

    const glow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTex, color: isModir ? 0x86a8ff : 0xff5a4e, transparent: true,
      blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
      opacity: ghostly ? .04 : .12
    }));
    glow.scale.set(2.2, 2.2, 1); glow.position.y = 1.1; g.add(glow);

    const marker = makeMarker(isModir ? 0x86a8ff : 0xff5a4e, 1.35);
    marker.position.y = 1.2; g.add(marker);

    g.userData = { parts, glow, marker, ghost: ghostly, kind, bodyMat: cloth, head: parts.face };
    return g;
  }

  function creatureFor(e) {
    let g = dynamic.entities.get(e);
    if (!g) {
      g = buildCreature(e.kind, false);
      dynamic.entities.set(e, g);
      actorGroup.add(g);
    }
    return g;
  }

  /* ---------- اشیا و صندوق‌ها ---------- */
  const ITEM_STYLE = {
    fuse: { color: 0xd8b26a, glow: 0xf4c069, shape: 'fuse' },
    battery: { color: 0x6fa89a, glow: 0x6fe0c0, shape: 'battery' },
    note: { color: 0xd8d0b8, glow: 0xd8d2b8, shape: 'note' },
    coin: { color: 0xd8b25a, glow: 0xf4c069, shape: 'coin' },
    stone: { color: 0x9a9488, glow: 0x8b8270, shape: 'stone' },
    relic: { color: 0xa88fd0, glow: 0xc08bff, shape: 'relic' }
  };

  function buildItem(it) {
    const st = ITEM_STYLE[it.type] || ITEM_STYLE.note;
    const g = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({
      color: st.color, emissive: st.glow, emissiveIntensity: .45,
      roughness: .55, metalness: .3
    });
    let mesh;
    if (st.shape === 'fuse') mesh = new THREE.Mesh(new THREE.CylinderGeometry(.05, .05, .22, 8), mat);
    else if (st.shape === 'battery') mesh = new THREE.Mesh(new THREE.BoxGeometry(.12, .2, .09), mat);
    else if (st.shape === 'note') mesh = new THREE.Mesh(new THREE.BoxGeometry(.22, .012, .3), mat);
    else if (st.shape === 'coin') mesh = new THREE.Mesh(new THREE.CylinderGeometry(.1, .1, .025, 14), mat);
    else if (st.shape === 'stone') mesh = new THREE.Mesh(new THREE.DodecahedronGeometry(.1), mat);
    else mesh = new THREE.Mesh(new THREE.OctahedronGeometry(.13), mat);
    mesh.position.y = .34;
    mesh.castShadow = true;
    g.add(mesh);

    /* پایهٔ کوچک چوبی */
    const stand = new THREE.Mesh(new THREE.CylinderGeometry(.15, .18, .04, 10), mats.darkWood);
    stand.position.y = .26; g.add(stand);

    const glow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTex, color: st.glow, transparent: true, opacity: .28,
      blending: THREE.AdditiveBlending, depthWrite: false, fog: false
    }));
    glow.scale.set(.85, .85, 1); glow.position.y = .38; g.add(glow);

    const marker = makeMarker(st.glow, .75);
    marker.position.y = .4; g.add(marker);

    g.userData = { mesh, glow, marker, baseY: .34 };
    return g;
  }

  function itemFor(it) {
    let g = dynamic.items.get(it);
    if (!g) { g = buildItem(it); dynamic.items.set(it, g); actorGroup.add(g); }
    return g;
  }

  const CHEST_COLORS = { common: 0xb59a72, rare: 0x67b7ff, epic: 0xc08bff, legendary: 0xffcb63, secret: 0x6fffe0 };

  function buildChest(c) {
    const g = new THREE.Group();
    const hex = CHEST_COLORS[c.type] || CHEST_COLORS.common;
    addBox(g, .66, .38, .46, 0, .19, 0, mats.darkWood);
    addBox(g, .68, .16, .48, 0, .46, 0, mats.wood);
    for (const sx of [-.25, .25]) addBox(g, .045, .6, .5, sx, .3, 0, mats.iron);
    addBox(g, .12, .04, .5, 0, .3, 0, mats.iron);
    const lockMat = new THREE.MeshStandardMaterial({ color: hex, emissive: hex, emissiveIntensity: .5, roughness: .4, metalness: .5 });
    addBox(g, .1, .13, .05, 0, .28, .26, lockMat);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTex, color: hex, transparent: true, opacity: .16,
      blending: THREE.AdditiveBlending, depthWrite: false, fog: false
    }));
    glow.scale.set(1.4, 1.4, 1); glow.position.y = .46; g.add(glow);
    const marker = makeMarker(hex, .95);
    marker.position.y = .55; g.add(marker);
    g.userData = { marker, glow };
    return g;
  }

  function chestFor(c) {
    let g = dynamic.chests.get(c);
    if (!g) { g = buildChest(c); dynamic.chests.set(c, g); actorGroup.add(g); }
    return g;
  }

  /* ---------- ذرات و حلقه‌ها ---------- */
  function makeWeather() {
    if (!scene) return;
    if (rain) { scene.remove(rain); rain.geometry.dispose(); rain = null; }
    const n = 460;
    rainGeo = new THREE.BufferGeometry();
    rainPos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      rainPos[i * 3] = (hash(i, 5) - .5) * 22;
      rainPos[i * 3 + 1] = hash(i, 9) * 8;
      rainPos[i * 3 + 2] = (hash(i, 13) - .5) * 22;
    }
    rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
    rain = new THREE.Points(rainGeo, new THREE.PointsMaterial({
      color: 0x9fb6c8, size: .035, transparent: true, opacity: .5,
      depthWrite: false, sizeAttenuation: true
    }));
    rain.frustumCulled = false;
    rain.visible = false;
    scene.add(rain);
  }

  function makeViewModel() {
    if (!camera) return;
    viewModel = new THREE.Group();
    const skin = new THREE.MeshStandardMaterial({ color: 0xc4a283, roughness: .88 });
    const sleeve = new THREE.MeshStandardMaterial({ color: 0x27302c, roughness: 1 });
    /* ساعد و دست */
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(.052, .07, .34, 10), sleeve);
    arm.rotation.x = 1.2; arm.position.set(-.03, -.05, .1); viewModel.add(arm);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(.062, 12, 10), skin);
    hand.scale.set(1, .8, 1.3); hand.position.set(.01, -.005, -.1); viewModel.add(hand);
    /* چراغ‌قوه در دست */
    const torch = new THREE.Mesh(new THREE.CylinderGeometry(.032, .042, .22, 12),
      new THREE.MeshStandardMaterial({ color: 0x1b1f1e, roughness: .55, metalness: .45 }));
    torch.rotation.x = Math.PI / 2; torch.position.set(.01, .01, -.24); viewModel.add(torch);
    vmLens = new THREE.Mesh(new THREE.CircleGeometry(.036, 14), new THREE.MeshBasicMaterial({ color: 0xffe6b0 }));
    vmLens.position.set(.01, .01, -.352); viewModel.add(vmLens);
    viewModel.position.set(.27, -.27, -.52);
    viewModel.rotation.set(-.16, -.12, .08);
    viewModel.renderOrder = 10;
    viewModel.traverse(o => { if (o.material) o.material.depthTest = false; });
    camera.add(viewModel);
  }

  function updateWeather(dt, px, pz, weather, low) {
    if (!rain) return;
    const rainy = weather === 'rain' || weather === 'storm';
    rain.visible = rainy && !low;
    if (!rain.visible) return;
    rain.position.set(px, 0, pz);
    const speed = weather === 'storm' ? 9.5 : 6;
    for (let i = 0; i < rainPos.length; i += 3) {
      rainPos[i + 1] -= speed * dt;
      if (rainPos[i + 1] < 0) {
        rainPos[i + 1] += 8;
        rainPos[i] = (hash(i, elapsed) - .5) * 22;
        rainPos[i + 2] = (hash(i + 7, elapsed) - .5) * 22;
      }
    }
    rainGeo.attributes.position.needsUpdate = true;
  }

  function makeParticles() {
    if (!scene) return;
    particleGeo = new THREE.BufferGeometry();
    particlePos = new Float32Array(MAX_PARTICLES * 3);
    particleCol = new Float32Array(MAX_PARTICLES * 3);
    particleGeo.setAttribute('position', new THREE.BufferAttribute(particlePos, 3));
    particleGeo.setAttribute('color', new THREE.BufferAttribute(particleCol, 3));
    particleGeo.setDrawRange(0, 0);
    particleMesh = new THREE.Points(particleGeo, new THREE.PointsMaterial({
      size: .07, vertexColors: true, transparent: true, opacity: .9,
      depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true
    }));
    particleMesh.frustumCulled = false;
    particleGroup = particleMesh;
    scene.add(particleMesh);
  }

  function makeRings() {
    if (!scene) return;
    if (ringPool.length) {
      for (const r of ringPool) { r.life = 0; r.mesh.visible = false; }
      return;
    }
    const geo = new THREE.RingGeometry(.94, 1, 56);
    for (let i = 0; i < 10; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0x7ff0cc, transparent: true, opacity: 0, side: THREE.DoubleSide,
        depthWrite: false, blending: THREE.AdditiveBlending
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.visible = false;
      scene.add(mesh);
      ringPool.push({ mesh, life: 0, max: 1, size: 1 });
    }
  }

  function spawnRing(x, z, hex, size, life) {
    let slot = ringPool.find(r => r.life <= 0) || ringPool[0];
    slot.life = life; slot.max = life; slot.size = size;
    slot.mesh.material.color.setHex(hex);
    slot.mesh.position.set(x, .02, z);
    slot.mesh.scale.setScalar(.6);
    slot.mesh.material.opacity = .8;
    slot.mesh.visible = true;
  }

  function updateRings(dt) {
    for (const r of ringPool) {
      if (r.life <= 0) continue;
      r.life -= dt;
      if (r.life <= 0) { r.mesh.visible = false; continue; }
      const k = 1 - r.life / r.max;
      r.mesh.scale.setScalar(.6 + k * r.size);
      r.mesh.material.opacity = (1 - k) * .8;
    }
  }

  /* ---------- فریم ---------- */
  function render(st) {
    if (!ready || !scene || !world || !st || !st.player) return false;
    const now = performance.now();
    let dt = (now - lastTime) / 1000;
    lastTime = now;
    if (!isFinite(dt) || dt < 0) dt = 0;
    dt = Math.min(dt, .05);
    elapsed += dt;

    const p = st.player;
    const px = toX(p.x), pz = toZ(p.y);
    const blind = !!st.blind;
    const low = st.quality === 'low';
    currentBlind = blind;
    if (flash) flash.castShadow = !low;

    if (prevX == null) { prevX = px; prevZ = pz; }
    const moved = Math.hypot(px - prevX, pz - prevZ);
    prevX = px; prevZ = pz;
    if (moved > .002) bobPhase += dt * 8.4; else bobPhase += dt * 1.2;
    const bob = Math.sin(bobPhase) * Math.min(.04, moved * .5 + .005);

    let shx = 0, shz = 0, shr = 0;
    const shake = st.shake || 0;
    if (shake > 0 && (!Z.data || !Z.data.settings || Z.data.settings.shake !== false)) {
      shx = Math.sin(elapsed * 37.1) * shake * .03;
      shz = Math.cos(elapsed * 41.7) * shake * .03;
      shr = Math.sin(elapsed * 29.3) * shake * .005;
    }

    camera.position.set(px + shx, EYE + bob - (st.hiding ? .34 : 0), pz + shz);
    camera.rotation.y = -p.angle - Math.PI / 2;
    camera.rotation.x = clamp(st.pitch || 0, st.hiding ? -.55 : -1.3, st.hiding ? .4 : 1.3);
    camera.rotation.z = shr;

    const echo = clamp(st.echoPulse || 0, 0, 1);
    const baseAmb = blind ? .022 : .46;
    const baseHemi = blind ? .025 : .4;
    const baseFog = blind ? .13 : .062;
    ambient.intensity = baseAmb + echo * (blind ? 1.15 : .5);
    hemi.intensity = baseHemi + echo * (blind ? .4 : .18);
    fill.intensity = blind ? .015 : .2;
    scene.fog.density = Math.max(.035, baseFog - echo * (blind ? .075 : .028));
    const weather = st.weather || 'clear';
    const fogMul = weather === 'fog' ? 2.1 : weather === 'rain' ? 1.5 : weather === 'storm' ? 1.75 : weather === 'dust' ? 1.22 : 1;
    scene.fog.density *= fogMul;
    if (weather === 'storm') ambient.intensity *= 1 + Math.max(0, Math.sin(elapsed * .6)) * .18;
    const fogHex = echo > .05 ? 0x0c2a26 : 0x080605;
    scene.fog.color.setHex(fogHex);
    scene.background.setHex(fogHex);

    mats.wall.emissiveIntensity = echo * (blind ? .5 : .18);
    mats.floor.emissiveIntensity = echo * (blind ? .34 : .12);
    mats.ceiling.emissiveIntensity = echo * (blind ? .26 : .08);
    mats.trim.emissiveIntensity = echo * (blind ? .4 : .12);

    const lightOn = !blind && !st.hiding && p.flashOn && (st.battery == null || st.battery > 0);
    flash.visible = lightOn;
    flash.intensity = lightOn ? 2.7 : 0;
    sonar.position.set(px, 1.3, pz);
    sonar.intensity = echo * (blind ? 3.4 : 1.8);

    /* دست و چراغ‌قوهٔ اول‌شخص */
    if (viewModel) {
      viewModel.visible = !blind && !st.hiding;
      const sway = Math.sin(bobPhase) * .012;
      viewModel.position.set(.27 + sway, -.28 + Math.abs(sway) * .6 - (st.pitch || 0) * .015, -.52);
      viewModel.rotation.z = .08 + Math.sin(bobPhase * .5) * .02;
      if (vmLens) vmLens.material.color.setHex(lightOn ? 0xffe6b0 : 0x39332a);
    }

    /* لامپ‌ها: سوسو و واکنش به پژواک */
    const flick = .8 + Math.sin(elapsed * 7.3) * .08 + Math.sin(elapsed * 21.7) * .05;
    for (let i = 0; i < lampLights.length; i++) {
      const l = lampLights[i];
      l.intensity = blind ? .05 + echo * 1.6 : flick * (0.9 + hash(i, 3) * .3);
    }

    gateLight.intensity = st.powerOn ? 1.2 + Math.sin(elapsed * 2.1) * .15 : .12;
    if (checkLight) checkLight.intensity = st.checkpoint && st.checkpoint.used ? .55 : 1.15;

    updateEntities(st, px, pz, blind, echo, dt);
    updateItems(st, blind, echo);
    updateChests(st, blind);
    updateProjectiles(st);
    updateParticles(st);
    updateRings(dt);
    updateStatics(st, blind, echo);
    updateTraps(st);
    updateLockers(st);
    updateSecret(st);
    updateDust(dt, px, pz);
    updateWeather(dt, px, pz, st.weather || 'clear', low);
    if (dust && low) dust.visible = false;

    if (echo > .97 && echoArmed) {
      echoArmed = false;
      spawnRing(px, pz, 0x8bdac1, blind ? 15 : 10, .95);
    }
    if (echo < .06) echoArmed = true;

    renderer.render(scene, camera);
    return true;
  }

  function updateDust(dt, px, pz) {
    if (!dust) return;
    dust.position.x = px * .0;
    dust.rotation.y = elapsed * .004;
    dust.position.y = Math.sin(elapsed * .2) * .03;
  }

  function updateEntities(st, px, pz, blind, echo, dt) {
    const list = st.entities || [];
    const seen = new Set();
    for (const e of list) {
      const g = creatureFor(e);
      seen.add(e);
      const x = toX(e.x), z = toZ(e.y);
      const hunt = e.state === 'hunt' || st.rage;
      const isModir = e.kind === 'modir';
      const walkSpeed = hunt ? 9 : 3;
      const u = g.userData;
      /* نمایش نرم: بین گامهای ثابت موتور، حرکت و چرخش موجود لرز نمیشود */
      const k = dt > 0 ? 1 - Math.exp(-16 * Math.min(dt, .05)) : 1;
      if (u.dx == null) { u.dx = x; u.dz = z; u.dFace = -(e.face || 0) + Math.PI / 2; }
      u.dx += (x - u.dx) * k;
      u.dz += (z - u.dz) * k;
      const wantFace = -(e.face || 0) + Math.PI / 2;
      u.dFace += Math.atan2(Math.sin(wantFace - u.dFace), Math.cos(wantFace - u.dFace)) * k;
      const bob = Math.sin(elapsed * walkSpeed + (u.dx + u.dz) * .01) * (hunt ? .05 : .025);
      g.position.set(u.dx, bob, u.dz);
      g.rotation.y = u.dFace;

      const d = Math.hypot(u.dx - px, u.dz - pz);
      const lit = (!blind && st.player.flashOn) ? clamp(1 - d / 14, 0, 1) : 0;
      const parts = u.parts;
      if (u.head) u.head.material.opacity = u.ghost ? .4 : (.9 + lit * .1);
      u.glow.material.opacity = (hunt ? .26 : .1) + (blind ? echo * .3 : 0);
      u.glow.material.color.setHex(hunt ? (isModir ? 0x6f9bff : 0xff4a3e) : (isModir ? 0x86a8ff : 0x6fe0c0));

      /* انیمیشن راه رفتن و دراز کردن دست هنگام نزدیک شدن */
      const swing = Math.sin(elapsed * walkSpeed * 1.6) * (hunt ? .55 : .28);
      const reach = hunt && d < 2.4;
      if (parts.arms[0]) parts.arms[0].rotation.x = reach ? -1.35 : swing;
      if (parts.arms[1]) parts.arms[1].rotation.x = reach ? -1.35 : -swing;
      if (parts.bat) parts.bat.rotation.x = .32 + Math.sin(elapsed * 2) * .04;
      if (parts.legs[0]) parts.legs[0].rotation.x = swing * .7;
      if (parts.legs[1]) parts.legs[1].rotation.x = -swing * .7;
      if (parts.face) {
        const headBob = Math.sin(elapsed * walkSpeed * 1.2) * .012;
        parts.face.position.y = (isModir ? 1.78 : 1.6) + headBob;
      }

      if (blind) {
        const pulse = Math.max(0, Math.sin(elapsed * (hunt ? 5.4 : 2.2) + (u.dx + u.dz) * .013));
        const show = pulse > .5 && d < 22;
        u.marker.visible = show;
        if (show) u.marker.material.opacity = clamp((pulse - .5) * 1.8, 0, .85) * clamp(1 - d / 24, .15, 1);
        if (pulse > .985 && d < 20) spawnRing(x, z, hunt ? (isModir ? 0x6f9bff : 0xff5a4e) : 0x6fe0c0, 4.5, .8);
      } else {
        u.marker.visible = false;
      }
    }
    for (const [e, g] of dynamic.entities) {
      if (!seen.has(e)) { actorGroup.remove(g); dynamic.entities.delete(e); }
    }

    if (st.hallu && st.hallu.life > 0) {
      if (!dynamic.hallu) { dynamic.hallu = buildCreature('moalem', true); actorGroup.add(dynamic.hallu); }
      const h = dynamic.hallu;
      h.visible = true;
      h.position.set(toX(st.hallu.x), 0, toZ(st.hallu.y));
      const a = clamp(st.hallu.life / 1.6, 0, 1) * .55;
      if (h.userData.head) h.userData.head.material.opacity = a;
      h.userData.glow.material.opacity = a * .4;
    } else if (dynamic.hallu) {
      dynamic.hallu.visible = false;
    }
  }

  function updateItems(st, blind, echo) {
    const list = st.items || [];
    const seen = new Set();
    for (const it of list) {
      const g = itemFor(it);
      seen.add(it);
      g.position.set(toX(it.x), 0, toZ(it.y));
      g.visible = !it.taken;
      if (!g.visible) continue;
      const u = g.userData;
      const spin = elapsed * (it.type === 'coin' ? 1.4 : .6) + (it.phase || 0);
      u.mesh.rotation.y = spin;
      u.mesh.position.y = u.baseY + Math.sin(spin * 1.3) * .03;
      const pulse = .5 + .5 * Math.sin(spin * 2);
      u.glow.material.opacity = .14 + pulse * .14;
      if (blind) {
        u.marker.visible = true;
        u.marker.material.opacity = .2 + pulse * .22 + echo * .25;
      } else {
        u.marker.visible = false;
      }
    }
    for (const [it, g] of dynamic.items) {
      if (!seen.has(it)) { actorGroup.remove(g); dynamic.items.delete(it); }
    }
  }

  function updateChests(st, blind) {
    const list = st.chests || [];
    const seen = new Set();
    for (const c of list) {
      const g = chestFor(c);
      seen.add(c);
      g.position.set(toX(c.x), 0, toZ(c.y));
      g.visible = !c.taken;
      if (!g.visible) continue;
      g.position.y = Math.sin(elapsed * 1.6 + (c.phase || 0)) * .012;
      const u = g.userData;
      u.glow.material.opacity = .1 + .07 * Math.sin(elapsed * 2.1 + (c.phase || 0));
      if (blind) {
        u.marker.visible = true;
        u.marker.material.opacity = .18 + .13 * Math.sin(elapsed * 2 + (c.phase || 0));
      } else u.marker.visible = false;
    }
    for (const [c, g] of dynamic.chests) {
      if (!seen.has(c)) { actorGroup.remove(g); dynamic.chests.delete(c); }
    }
  }

  function updateProjectiles(st) {
    const list = st.projectiles || [];
    const seen = new Set();
    for (const pr of list) {
      seen.add(pr);
      let m = dynamic.projectiles.get(pr);
      if (!m) {
        m = new THREE.Mesh(new THREE.SphereGeometry(.055, 7, 6), mats.wood);
        dynamic.projectiles.set(pr, m);
        actorGroup.add(m);
      }
      m.position.set(toX(pr.x), .32, toZ(pr.y));
      const a = clamp(pr.life / .8, 0, 1);
      m.scale.setScalar(.7 + a * .5);
    }
    for (const [pr, m] of dynamic.projectiles) {
      if (!seen.has(pr)) { actorGroup.remove(m); m.geometry.dispose(); dynamic.projectiles.delete(pr); }
    }
  }

  function updateParticles(st) {
    if (!particleMesh) return;
    const list = st.particles || [];
    const n = Math.min(MAX_PARTICLES, list.length);
    const tmp = new THREE.Color();
    for (let i = 0; i < n; i++) {
      const pp = list[i];
      particlePos[i * 3] = toX(pp.x);
      particlePos[i * 3 + 1] = .18 + clamp(pp.life, 0, .8) * .5;
      particlePos[i * 3 + 2] = toZ(pp.y);
      tmp.set(pp.color || '#cbbd9b');
      particleCol[i * 3] = tmp.r; particleCol[i * 3 + 1] = tmp.g; particleCol[i * 3 + 2] = tmp.b;
    }
    particleGeo.setDrawRange(0, n);
    particleGeo.attributes.position.needsUpdate = true;
    particleGeo.attributes.color.needsUpdate = true;
  }

  function updateTraps(st) {
    if (!trapShapes.length) return;
    const list = st.traps;
    for (let i = 0; i < trapShapes.length; i++) {
      const g = trapShapes[i];
      const t = list && list[i];
      const armed = !t || t.armed !== false;
      const k = armed ? 1 : .58;
      g.scale.set(k, armed ? 1 : .55, k);
      g.position.y = armed ? .012 : .006;
    }
  }

  function updateLockers(st) {
    if (!lockerShapes.length) return;
    const list = st.lockers;
    for (let i = 0; i < lockerShapes.length; i++) {
      const g = lockerShapes[i];
      const l = list && list[i];
      const looted = !!(l && l.looted);
      g.visible = !looted;
    }
  }

  function updateSecret(st) {
    if (!secretShape) return;
    const open = !!(st.secret && st.secret.door && st.secret.door.open);
    secretShape.scale.x = open ? .06 : 1;
    secretShape.visible = !open;
  }

  function updateStatics(st, blind, echo) {
    const showObj = st.objective !== false;
    if (gateParts) {
      gateParts.locks.forEach((l, i) => {
        l.rotation.z = Math.sin(elapsed * 1.3 + i) * .02;
      });
      gateParts.marker.visible = blind || showObj;
      if (blind) gateParts.marker.material.opacity = .22 + (st.powerOn ? .3 : .1) + echo * .2;
      else if (showObj) gateParts.marker.material.opacity = .08 + (st.powerOn ? .14 : .05) + Math.sin(elapsed * 2.2) * .03;
    }
    if (breakerParts) {
      breakerParts.mat.emissiveIntensity = st.powerOn ? .3 : .8 + Math.sin(elapsed * 4) * .2;
      breakerParts.marker.visible = blind || showObj;
      if (blind) breakerParts.marker.material.opacity = .2 + echo * .25;
      else if (showObj) breakerParts.marker.material.opacity = .07 + Math.sin(elapsed * 2.4) * .03;
    }
    if (checkpointParts) {
      const used = st.checkpoint && st.checkpoint.used;
      checkpointParts.marker.visible = blind || showObj;
      if (blind) checkpointParts.marker.material.opacity = .2 + echo * .2;
      else if (showObj) checkpointParts.marker.material.opacity = .06 + Math.sin(elapsed * 2) * .02;
      if (checkpointParts.halo) checkpointParts.halo.material.opacity = used ? .2 : .45 + Math.sin(elapsed * 3) * .12;
    }
  }

  /* ---------- API ---------- */
  Z.Render3D = {
    init, resize, setWorld, render, isReady,
    getCanvas: () => canvas,
    isFailed: () => failed,
    setBlind: v => { currentBlind = !!v; },
    getBlind: () => currentBlind
  };
})(window.ZZ);
