/* =========================================================
   زیر زمین — لایهٔ هسته: داده‌ها، ذخیره‌سازی، پیشرفت و اقتصاد
   ========================================================= */
'use strict';
window.ZZ = window.ZZ || {};
(function (Z) {

  /* ---------- ابزارهای عمومی ---------- */
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const rand = (a, b) => a + Math.random() * (b - a);
  const randi = (a, b) => Math.floor(a + Math.random() * (b - a + 1));
  const pick = arr => arr[(Math.random() * arr.length) | 0];
  const shuffle = arr => {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = (Math.random() * (i + 1)) | 0;
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  };
  const dist = (x1, y1, x2, y2) => Math.hypot(x2 - x1, y2 - y1);
  const fa = n => String(n).replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[d]);
  const faClock = sec => {
    const s = Math.max(0, Math.floor(sec));
    return fa(Math.floor(s / 60)) + ':' + fa(String(s % 60).padStart(2, '0'));
  };
  const round = (n, d = 0) => {
    const p = Math.pow(10, d);
    return Math.round(n * p) / p;
  };
  const uid = () => Math.random().toString(36).slice(2, 9);
  const escapeHTML = s => String(s).replace(/[&<>"']/g, c => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
  const hashString = s => {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0);
  };
  const mulberry32 = seed => {
    let a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };

  Z.U = { clamp, lerp, rand, randi, pick, shuffle, dist, fa, faClock, round, uid, escapeHTML, hashString, mulberry32 };
  const $ = id => document.getElementById(id);
  Z.$ = $;

  /* ---------- گذرگاه رویداد ---------- */
  const listeners = {};
  Z.bus = {
    on(name, fn) { (listeners[name] || (listeners[name] = [])).push(fn); return () => this.off(name, fn); },
    off(name, fn) { if (listeners[name]) listeners[name] = listeners[name].filter(f => f !== fn); },
    emit(name, payload) { (listeners[name] || []).slice().forEach(f => { try { f(payload); } catch (e) { console.warn(e); } }); }
  };

  /* ---------- آیتم‌ها ---------- */
  const RARITY = {
    common: { id: 'common', name: 'معمولی', color: '#a9b6b0', weight: 100 },
    uncommon: { id: 'uncommon', name: 'کمیاب', color: '#79d99c', weight: 55 },
    rare: { id: 'rare', name: 'نادر', color: '#67b7ff', weight: 24 },
    epic: { id: 'epic', name: 'حماسی', color: '#c08bff', weight: 9 },
    legendary: { id: 'legendary', name: 'افسانه‌ای', color: '#ffcb63', weight: 3 }
  };

  const ITEMS = {
    battery: {
      id: 'battery', name: 'باتری یدکی', icon: 'battery', cat: 'consumable', rarity: 'common',
      desc: 'یک باتری قلمی صنعتی با بار باقی‌مانده. انرژی چراغ‌قوه را بازیابی می‌کند.',
      lore: 'روی برچسبش با ماژیک نوشته شده: «برای شب‌های طولانی».',
      use: { battery: 45 }, value: 22, stack: true
    },
    medkit: {
      id: 'medkit', name: 'جعبهٔ آرام‌بخش', icon: 'medkit', cat: 'consumable', rarity: 'uncommon',
      desc: 'قرص‌های آرام‌بخش و یک شیشه آب کوچک. آرامش از دست رفته را بازمی‌گرداند.',
      lore: 'از کابینت پرستاری طبقهٔ منهای دو.',
      use: { sanity: 50 }, value: 45, stack: true
    },
    stone: {
      id: 'stone', name: 'سنگ پرتابی', icon: 'stone', cat: 'consumable', rarity: 'common',
      desc: 'یک تکه سنگ کوچک. صدایش توجه او را جلب می‌کند — جای دیگری.',
      lore: 'گاهی نجات، فقط یک صدای اشتباه است.',
      use: { stones: 2 }, value: 16, stack: true
    },
    flare: {
      id: 'flare', name: 'منور اضطراری', icon: 'flare', cat: 'consumable', rarity: 'rare',
      desc: 'نور شدید و کوتاه. موجودات را گیج و رد تو را پاک می‌کند.',
      lore: 'تاریخ انقضایش گذشته؛ در این تاریکی فرقی نمی‌کند.',
      use: { flare: 1 }, value: 90, stack: true
    },
    torch_miner: {
      id: 'torch_miner', name: 'چراغ معدنچی', icon: 'flashlight', cat: 'equipment', slot: 'light', rarity: 'rare',
      desc: 'چراغی سنگین اما پرنور. مصرف باتری را کم و برد نور را زیاد می‌کند.',
      lore: 'از انبار تجهیزات معدن قدیمی، در یقهٔ یک کاپشن.',
      effects: { batteryDrain: -0.22, lightRange: 0.16 }, value: 260
    },
    torch_uv: {
      id: 'torch_uv', name: 'چراغ فرابنفش', icon: 'flashlight', cat: 'equipment', slot: 'light', rarity: 'epic',
      desc: 'پرتو بنفشش لکه‌های قدیمی خون را روشن می‌کند. مصرف باتری کمتر، برد بیشتر.',
      lore: 'در آزمایشگاه پژواک استفاده می‌شد؛ برای دیدن آنچه نباید دیده شود.',
      effects: { batteryDrain: -0.12, lightRange: 0.22, sanityRegen: 0.06 }, value: 620
    },
    boots_soft: {
      id: 'boots_soft', name: 'چکمهٔ نمدی', icon: 'boots', cat: 'equipment', slot: 'boots', rarity: 'uncommon',
      desc: 'کف نمدی، قدم‌ها را نرم می‌کند. صدای کمتری تولید می‌کنی.',
      lore: 'اندازه‌اش کمی بزرگ است؛ لای آن یک تکه روزنامه از ۱۳ سال پیش است.',
      effects: { noise: -0.28 }, value: 180
    },
    boots_runner: {
      id: 'boots_runner', name: 'چکمهٔ دونده', icon: 'boots', cat: 'equipment', slot: 'boots', rarity: 'rare',
      desc: 'سبک و چابک؛ سریع‌تر می‌دوی، اما صدای قدم‌هایت بیشتر می‌شود.',
      lore: 'کفش یکی از نگهبان‌ها؛ او دیگر نیازی به دویدن ندارد.',
      effects: { moveSpeed: 0.09, noise: 0.08 }, value: 300
    },
    boots_silent: {
      id: 'boots_silent', name: 'چکمهٔ خاموش', icon: 'boots', cat: 'equipment', slot: 'boots', rarity: 'epic',
      desc: 'جنس چرمی نرم و بی‌صدا. تقریباً هیچ صدایی از قدم‌هایت بیرون نمی‌آید.',
      lore: 'روی آستری‌اش شعری با نخ سفید دوخته شده: «شنیده نشو، دیده نشو، نمردی».',
      effects: { noise: -0.42, moveSpeed: 0.03 }, value: 700
    },
    charm_bell: {
      id: 'charm_bell', name: 'زنگ نگهبان', icon: 'bell', cat: 'equipment', slot: 'charm', rarity: 'rare',
      desc: 'زنگی کوچک و بی‌صدا. حضورش شنوایی موجودات را نسبت به تو کم می‌کند.',
      lore: 'زنگ درب ورودی بخش ب۱؛ از چنگ یک نگهبان باز شده.',
      effects: { hearing: -0.18, sanityRegen: 0.04 }, value: 280
    },
    charm_photo: {
      id: 'charm_photo', name: 'عکس سارا', icon: 'photo', cat: 'equipment', slot: 'charm', rarity: 'epic',
      desc: 'لبخند سارا در قاب کوچک. حضورش آرامشت را حفظ می‌کند.',
      lore: 'پشت عکس نوشته: «برای برادری که همیشه دیر می‌رسد».',
      effects: { sanityRegen: 0.16, hearing: -0.06 }, value: 780
    },
    charm_compass: {
      id: 'charm_compass', name: 'قطب‌نمای شکسته', icon: 'compass', cat: 'equipment', slot: 'charm', rarity: 'legendary',
      desc: 'سوزنش همیشه به سمت نزدیک‌ترین گنج می‌چرخد. جادو نیست؛ حافظه است.',
      lore: 'از جیب دکتر کاظمی؛ او همیشه راه خروج را پیدا می‌کرد.',
      effects: { chestSense: 1, coinBonus: 0.15, sanityRegen: 0.08 }, value: 1500
    },
    map_scrap: {
      id: 'map_scrap', name: 'نقشهٔ پاره', icon: 'map', cat: 'tool', rarity: 'uncommon',
      desc: 'بخشی از نقشهٔ دستی طبقه. در بازی استفاده کن تا راهروهای پیموده‌شده آشکار شوند.',
      lore: 'با مداد قرمز روی آن نوشته: «اینجا نایست».',
      use: { revealMap: 1 }, value: 70, stack: true
    },
    relic_badge: {
      id: 'relic_badge', name: 'نشان بیمارستان', icon: 'badge', cat: 'collectible', rarity: 'rare',
      desc: 'نشان برنزی بیمارستان امید. کلکسیونی؛ می‌توانی نگهش داری یا بفروشی.',
      lore: 'شماره‌اش ۰-۱۴ است. پرونده‌ای با همین شماره وجود ندارد.',
      value: 140
    },
    relic_tape: {
      id: 'relic_tape', name: 'نوار کاست ناشناس', icon: 'tape', cat: 'collectible', rarity: 'epic',
      desc: 'نوار کاستی با برچسب ناخوانا. صدای باران و بعد، نفس کشیدن.',
      lore: 'وقتی نزدیکش می‌گیری، صدای سارا را می‌شنوی.',
      value: 320
    },
    relic_doll: {
      id: 'relic_doll', name: 'عروسک سوخته', icon: 'doll', cat: 'collectible', rarity: 'uncommon',
      desc: 'عروسکی پارچه‌ای با یک چشم دکمه‌ای. بوی دود و پلاستیک می‌دهد.',
      lore: 'روی لباسش با گچ نوشته: «مرا جا نگذار».',
      value: 80
    },
    relic_key: {
      id: 'relic_key', name: 'کلید زنگ‌خورده', icon: 'key', cat: 'collectible', rarity: 'legendary',
      desc: 'کلیدی که به هیچ قفلی نمی‌خورد. اما در تاریکی، گرم می‌شود.',
      lore: 'شاید فقط در را باز می‌کند که از آن می‌ترسی.',
      value: 900
    },
    relic_letter: {
      id: 'relic_letter', name: 'نامهٔ ناتمام', icon: 'letter', cat: 'collectible', rarity: 'rare',
      desc: 'نامه‌ای که هرگز فرستاده نشد. دست‌خطش به دکتر کاظمی شبیه است.',
      lore: '«... اگر این را می‌خوانی، پروژه پژواک اشتباه بود. او فقط می‌خواست بشنود.»',
      value: 160
    },
    relic_gear: {
      id: 'relic_gear', name: 'چرخ‌دندهٔ سوخته', icon: 'gear', cat: 'collectible', rarity: 'uncommon',
      desc: 'قطعه‌ای از ژنراتور قدیمی. سنگین و آغشته به روغن.',
      lore: 'ژنراتور هنوز هم گاهی، وقتی کسی نیست، روشن می‌شود.',
      value: 70
    },
    energy_drink: {
      id: 'energy_drink', name: 'نوشیدنی انرژی‌زا', icon: 'bolt', cat: 'consumable', rarity: 'uncommon',
      desc: 'یک قوطی کوچک و خاک‌گرفته. هم باتری بدنت را بالا می‌برد، هم اعصابت را.',
      lore: 'تاریخش گذشته، اما هنوزEnough برق توی رگ‌هایت می‌اندازد.',
      use: { battery: 20, sanity: 18 }, value: 55, stack: true
    },
    boots_ghost: {
      id: 'boots_ghost', name: 'کفش ارواح', icon: 'boots', cat: 'equipment', slot: 'boots', rarity: 'legendary',
      desc: 'سبک، نرم و تقریباً نامرئی. بهترین دوست یک فراری حرفه‌ای.',
      lore: 'شاید مال کسی بوده که واقعاً یاد گرفت چطور شنیده نشود.',
      effects: { noise: -0.55, moveSpeed: 0.06 }, value: 1400
    },
    charm_echo: {
      id: 'charm_echo', name: 'گوی پژواک', icon: 'spark', cat: 'equipment', slot: 'charm', rarity: 'epic',
      desc: 'گوی کوچکی که گرم می‌شود وقتی چیزی نزدیک است. حس ششم تاریکی.',
      lore: 'داخلش چیزی تکان می‌خورد؛ شاید یک پیچ، شاید یک قلب.',
      effects: { hearing: -0.12, sanityRegen: 0.1, chestSense: 1 }, value: 860
    },
    relic_radio: {
      id: 'relic_radio', name: 'بی‌سیم خاموش', icon: 'tape', cat: 'collectible', rarity: 'epic',
      desc: 'بی‌سیمی که دیگر کار نمی‌کند، اما گاهی خش‌خش می‌دهد.',
      lore: 'آخرین فرکانس رویش ۱۴.۷ است؛ همان که سارا از آن صدا زد.',
      value: 360
    }
  };

  for (const key in ITEMS) ITEMS[key].rarityMeta = RARITY[ITEMS[key].rarity];

  /* ---------- بازمانده‌ها و موجود ---------- */
  const CHARACTERS = [
    {
      id: 'ali', name: 'علی', file: 'pics/ali.jpg', accent: '#67b7ff',
      desc: 'بی‌صداترین قدم‌ها؛ بازمانده‌ای که از تاریکی نمی‌ترسد.',
      perk: { id: 'echo', name: 'رادار صدا', icon: 'eye', desc: 'صداهای دور را بهتر تشخیص میدهد و نور چراغقت را کمی پهنتر میکند.', effects: { hearing: 0.25, lightRange: 0.08 } }
    },
    {
      id: 'ghasem', name: 'قاسم', file: 'pics/ghasem.jpg', accent: '#f4c069',
      desc: 'نگهبان سابق بیمارستان؛ درهای قفل را زودتر باز می‌کند.',
      perk: { id: 'cell', name: 'باتری پایدار', icon: 'bolt', desc: 'باتری کمتر تمام میشود و باتریهای پیداشده را پرتر میگیرد.', effects: { batteryDrain: -0.18, batteryPickup: 0.4 } }
    },
    {
      id: 'heidari', name: 'حیدری', file: 'pics/heidari.jpg', accent: '#79d99c',
      desc: 'تعمیرکار ژنراتور؛ با سیم، فیوز و تابلوهای برق دوست است.',
      perk: { id: 'silent', name: 'گام بیصدا', icon: 'flashlight', desc: 'قدمهای آهستهتر و بیصداتر برمیدارد.', effects: { noise: -0.3, moveSpeed: 0.05 } }
    },
    {
      id: 'karimi', name: 'کریمی', file: 'pics/karimi.jpg', accent: '#ffb3ac',
      desc: 'پرستار شب؛ آرامش را حتی در تاریکی حفظ می‌کند.',
      perk: { id: 'pastil', name: 'پاستیل', icon: 'star', desc: 'یک بار در هر بازی، وقتی گیر میافتد یا جان میدهد، پاستیل او را نجات میدهد.', special: 'rescue', effects: { sanityRegen: 0.1 } }
    },
    {
      id: 'moein', name: 'معین', file: 'pics/moein.jpg', accent: '#c08bff',
      desc: 'داوطلب تیم نجات؛ سریع‌تر از سایه می‌دود.',
      perk: { id: 'nighteye', name: 'دید شب', icon: 'eye', desc: 'در تاریکی بیشتر میبیند و آرامشش دیرتر تمام میشود.', effects: { lightRange: 0.3, sanityRegen: 0.25 } }
    },
    {
      id: 'norozi', name: 'نوروزی', file: 'pics/norozi.jpg', accent: '#6fe0c0',
      desc: 'نگهبان برج مراقبت؛ صداهای دور را زودتر می‌شنود.',
      perk: { id: 'fortune', name: 'دست خوش', icon: 'coin', desc: 'سکه و تجربهٔ بیشتری از هر بازی میگیرد.', effects: { coinBonus: 0.35, xpBonus: 0.15 } }
    },
    {
      id: 'parsa', name: 'پارسا', file: 'pics/parsa.jpg', accent: '#ffe1a0',
      desc: 'دانشجوی مهندسی؛ نقشه‌ها و راهروهای فرعی را بهتر می‌خواند.',
      perk: { id: 'lockpick', name: 'قفلگشا', icon: 'key', desc: 'صندوقها و مسیرهای فرعی را زودتر پیدا میکند و سریعتر حرکت میکند.', effects: { chestSense: 1.2, moveSpeed: 0.08 } }
    }
  ];

  const CREATURE = {
    id: 'moalem', name: 'معلم', file: 'pics/moalem.jpg', accent: '#ff7a70',
    desc: 'پیرزن کور خانه؛ چشمی ندارد، اما هر صدا را تا آخرین اتاق می‌بیند.'
  };

  /* دستیار معلم — مدیر مدرسهٔ قدیمی؛ در سایهٔ او راه می‌رود. */
  const HELPER = {
    id: 'modir', name: 'مدیر', file: 'pics/modir.jpg', accent: '#9fb5ff',
    desc: 'دستیار معلم؛ سنگین‌قدم و کم‌حرف، اما صدای تو را به او می‌رساند.'
  };

  const characterById = id => CHARACTERS.find(c => c.id === id) || CHARACTERS[0];
  Z.CHARACTERS = CHARACTERS;
  Z.CREATURE = CREATURE;
  Z.HELPER = HELPER;
  Z.characterById = characterById;
  const characterPerk = id => {
    const c = characterById(id);
    return (c && c.perk) || { id: 'none', name: 'بدون قابلیت', icon: 'info', desc: 'این چهره قابلیت ویژهای ندارد.', effects: {} };
  };
  Z.characterPerk = characterPerk;

  /* ---------- اقتصاد چهرهها: فقط کریمی رایگان است ---------- */
  const PORTRAIT_COSTS = {
    karimi: 0, ali: 250, ghasem: 300, heidari: 350,
    moein: 450, norozi: 500, parsa: 550
  };
  Z.PORTRAIT_COSTS = PORTRAIT_COSTS;
  function portraitCost(id) { return PORTRAIT_COSTS[id] == null ? 999999 : PORTRAIT_COSTS[id]; }
  Z.portraitCost = portraitCost;
  function ownsPortrait(id) {
    return !!(state.ownedPortraits && state.ownedPortraits.includes(id));
  }
  Z.ownsPortrait = ownsPortrait;
  function buyPortrait(id) {
    if (!characterById(id) || !CHARACTERS.some(c => c.id === id)) return { ok: false, msg: 'چهرهٔ نامعتبر.' };
    if (ownsPortrait(id)) return { ok: true, msg: 'already', owned: true };
    const cost = portraitCost(id);
    if ((state.profile.coins || 0) < cost) {
      Z.bus.emit('toast', { msg: 'سکهات کافی نیست. ' + fa(cost) + ' سکه لازم است.', type: 'danger' });
      return { ok: false, msg: 'coins' };
    }
    state.profile.coins -= cost;
    state.totalCoinsSpent = (state.totalCoinsSpent || 0) + cost;
    if (!Array.isArray(state.ownedPortraits)) state.ownedPortraits = [];
    state.ownedPortraits.push(id);
    persist();
    Z.bus.emit('portrait-bought', { id, cost });
    return { ok: true, msg: 'bought', cost };
  }
  Z.buyPortrait = buyPortrait;
  function selectPortrait(id) {
    if (!CHARACTERS.some(c => c.id === id)) return { ok: false, msg: 'چهرهٔ نامعتبر.' };
    if (!ownsPortrait(id)) {
      const r = buyPortrait(id);
      if (!r.ok) return r;
    }
    state.profile.character = id;
    persist();
    return { ok: true, msg: 'selected' };
  }
  Z.selectPortrait = selectPortrait;

  const itemLevel = i => ({ common: 1, uncommon: 2, rare: 3, epic: 4, legendary: 5 }[i.rarity] || 1);

  /* ---------- فصل‌های داستان ---------- */
  const CHAPTERS = [
    {
      id: 1, title: 'شب اول — صدای اولین قدم', floor: 'اتاق مهمان', tag: 'ورود',
      summary: 'در اتاق مهمان به هوش می‌آیی و در قفل است. سه فیوز را پیدا کن، برق را برگردان و از پله‌ها پایین برو. معلم کور است، اما هر صدایی را می‌بیند.',
      location: 'خانهٔ معلم — طبقهٔ مهمان',
      config: { fuses: 3, batteries: 3, notes: 3, enemies: 1, enemySpeed: 0.92, hearing: 0.95, batteryDrain: 1, chests: 2, map: true },
      reward: { coins: 120, xp: 90, chest: 'common' },
      intro: [
        { art: 'hospital', kicker: 'شب اول', title: 'خانهٔ معلم', text: 'ساعت ۲:۱۹ بامداد. آخرین چیزی که یادت هست، صدای زنگ در و بوی چای نبات است. حالا در اتاقی ناشناس بیدار می‌شوی؛ در قفل است و پنجره‌ها میخ‌کوبی شده‌اند.', speaker: 'راوی' },
        { art: 'corridor', kicker: 'قانون خانه', title: 'او کور است', text: 'روی دیوار با خطی لرزان نوشته‌اند: «او نمی‌بیند. او می‌شنود. هر قدم، هر نفس، هر ضربان.» زیرش با خون اضافه شده: «صبح که شد، اگر زنده بودی، فرار کن.»', speaker: 'دیوار' },
        { art: 'fuse', kicker: 'هدف', title: 'سه فیوز', text: 'سه فیوز در این طبقه پنهان شده‌اند. برق دروازه را که برگردانی، قفل پله‌ها باز می‌شود. اما برق، خانه را هم بیدار می‌کند.', speaker: 'آرمان' }
      ],
      outro: [
        { art: 'door', kicker: 'پله‌ها باز شد', title: 'نفس نکش', text: 'قفل با تق‌تق باز شد. از پله‌ها صدای کشیده شدن چیزی می‌آید؛ سنگین، بی‌عجله. روی پاگرد، جای دستی خونین روی دیوار مانده و یک نوار کاست کهنه.', speaker: 'راوی' },
        { art: 'tape', kicker: 'نوار کاست', title: 'اسمت را صدا می‌زند', text: 'صدای دختری جوان: «اگه اینو می‌شنوی، از پله‌های آشپزخونه نرو. مدیر اون‌جاست. اون به معلم خبر می‌ده... و معلم هیچ‌وقت اسم کسی رو فراموش نمی‌کنه.»', speaker: 'نوار کاست' }
      ]
    },
    {
      id: 2, title: 'شب دوم — خانهٔ خالی', floor: 'هال و آشپزخانه', tag: 'جست‌وجو',
      summary: 'چهار فیوز را در هال و آشپزخانه پیدا کن. عکس‌های خانوادگی روی دیوارند، اما هیچ‌کدام صورت ندارند. صدای سماور خاموش، هنوز می‌جوشد.',
      location: 'خانهٔ معلم — هال اصلی',
      config: { fuses: 4, batteries: 3, notes: 4, enemies: 1, enemySpeed: 1.02, hearing: 1.02, batteryDrain: 1.05, chests: 2, map: true },
      reward: { coins: 160, xp: 120, chest: 'rare' },
      intro: [
        { art: 'parking', kicker: 'شب دوم', title: 'خانهٔ خالی', text: 'هال بزرگ است و بوی چای سوخته می‌دهد. روی طاقچه، قاب عکس‌هایی از شاگردان قدیمی است؛ صورت همه با ناخن خراشیده شده. فقط یک قاب سالم مانده: پیرزنی با چشمان بسته.', speaker: 'آرمان' },
        { art: 'blood', kicker: 'رد پا', title: 'ردِ خیس', text: 'از آشپزخانه تا پله‌ها رد پای خیس کشیده شده. سماور خاموش است، اما بخار از دهانه‌اش بلند می‌شود. انگار کسی همین حالا آنجا ایستاده بود.', speaker: 'راوی' }
      ],
      outro: [
        { art: 'eyes', kicker: 'دفترچه', title: 'شاگردها', text: 'پشت دفتر آشپزخانه، فهرستی از اسم‌ها بود. هر اسم با خط قرمز خط خورده بود، جز آخرین اسم: «آرمان — مهمان امشب». دست خط، لرزان و آشنا بود.', speaker: 'راوی' },
        { art: 'lab', kicker: 'حقیقت', title: 'مدرسهٔ قدیمی', text: 'بریدهٔ روزنامه‌ای روی دیوار: «آتش‌سوزی مدرسهٔ شبانه‌روزی — ۹ شاگرد جان باختند.» عکس مدرسه، همان خانه است. معلم هیچ‌وقت شاگردهایش را رها نکرد.', speaker: 'راوی' }
      ]
    },
    {
      id: 3, title: 'شب سوم — اتاق مدیر', floor: 'اتاق کار مدیر', tag: 'دستیار',
      summary: 'پنج فیوز را از اتاق مدیر بیرون بکش. مدیر، دستیار معلم، در راهروها نگهبانی می‌دهد و صدای تو را به او می‌رساند.',
      location: 'خانهٔ معلم — اتاق مدیر',
      config: { fuses: 5, batteries: 2, notes: 5, enemies: 2, enemySpeed: 1.1, hearing: 1.12, batteryDrain: 1.15, chests: 3, map: true },
      reward: { coins: 220, xp: 160, chest: 'epic' },
      intro: [
        { art: 'lab', kicker: 'شب سوم', title: 'اتاق مدیر', text: 'اتاقی پر از پرونده و مهر و دفتر حضور و غیاب. روی میز، نامه‌های ناتمام به پدر و مادرهاست: «فرزند شما ماندگار شد.» پشت صندلی، سایه‌ای بلندقد نفس می‌کشد.', speaker: 'آرمان' },
        { art: 'eyes', kicker: 'هشدار', title: 'دو تا هستند', text: 'صدای دو نفر می‌آید: یکی سبک و لرزان، یکی سنگین و منظم. معلم با صدا شکار می‌کند؛ مدیر با صدا راه را می‌بندد. بین آن‌ها نمان.', speaker: 'راوی' }
      ],
      outro: [
        { art: 'tape', kicker: 'اعتراف', title: 'مدیر', text: 'نوار ضبط‌شدهٔ مدیر: «من فقط نظم را حفظ می‌کنم. بچه‌ها باید بمانند تا درسشان تمام شود. معلم می‌شنود، من در را می‌بندم. همین.»', speaker: 'نوار کاست' },
        { art: 'door', kicker: 'زیرزمین', title: 'پلهٔ آخر', text: 'پشت قفسه، دری کوتاه به زیرزمین باز می‌شود. هوای سرد و بوی خاک نمور بیرون می‌زند. از پایین، صدای معلم می‌آید که آرام اسمت را صدا می‌زند.', speaker: 'راوی' }
      ]
    },
    {
      id: 4, title: 'شب چهارم — زیرزمین', floor: 'زیرزمین خانه', tag: 'تاریکی',
      summary: 'شش فیوز در زیرزمین پنهان شده‌اند. میزهای مدرسه، شیشه‌های مربا و دری که سه سال باز نشده. صدای آب، صدای تو را می‌پوشاند.',
      location: 'خانهٔ معلم — زیرزمین',
      config: { fuses: 6, batteries: 2, notes: 6, enemies: 2, enemySpeed: 1.2, hearing: 1.2, batteryDrain: 1.25, chests: 3, map: false },
      reward: { coins: 300, xp: 220, chest: 'epic' },
      intro: [
        { art: 'pump', kicker: 'شب چهارم', title: 'زیرزمین', text: 'زیرزمین پر از میز و صندلی کوچک است؛ همه رو به دیوار. روی هر میز یک دفتر باز مانده. آب از لوله‌ها می‌چکد و صدای پمپ، هر قدمت را می‌پوشاند. شاید تنها جای امن باشد.', speaker: 'آرمان' },
        { art: 'fuse', kicker: 'هدف', title: 'شش فیوز', text: 'شش فیوز در قوطی‌های زنگ‌زده و پشت دیگ‌های قدیمی پنهان‌اند. اگر برق را وصل کنی، پله‌های حیاط باز می‌شوند. اما هر بار که برق می‌آید، او نزدیک‌تر می‌شود.', speaker: 'راوی' }
      ],
      outro: [
        { art: 'blood', kicker: 'دیوار', title: 'اسم‌ها', text: 'روی دیوار زیرزمین، صدها اسم با گچ نوشته شده. بعضی خط خورده‌اند، بعضی تازه. زیر همه، یک جمله: «هیچ شاگردی نباید تنها برود.»', speaker: 'راوی' },
        { art: 'sara', kicker: 'عکس', title: 'پسر معلم', text: 'پشت قاب شکسته، عکسی از معلم جوان و پسرش است. پسر همان کلاه و کوله‌ای را دارد که روی اولین میز گذاشته شده. آتش‌سوزی مدرسه، پسر او را هم گرفته بود.', speaker: 'راوی' }
      ]
    },
    {
      id: 5, title: 'شب پنجم — حیاط پشتی', floor: 'حیاط و انبار', tag: 'نزدیک در',
      summary: 'هفت فیوز را در حیاط و انبار پیدا کن. در خروج از دور دیده می‌شود، اما کلیدش در چاه است و مدیر جلوی در قدم می‌زند.',
      location: 'خانهٔ معلم — حیاط پشتی',
      config: { fuses: 7, batteries: 2, notes: 7, enemies: 3, enemySpeed: 1.3, hearing: 1.28, batteryDrain: 1.35, chests: 3, map: false },
      reward: { coins: 420, xp: 320, chest: 'legendary' },
      intro: [
        { art: 'corridor', kicker: 'شب پنجم', title: 'حیاط پشتی', text: 'هوا سرد است و مه تا زانو می‌رسد. در چوبی حیاط از دور پیدا است؛ با سه قفل و زنجیر. مدیر زیر درخت خشک قدم می‌زند. هر بار که برمی‌گردد، به سمت صدا می‌چرخد.', speaker: 'آرمان' },
        { art: 'door', kicker: 'کلید', title: 'چاه', text: 'کلید درهای خروج، ته چاه کنار انبار است. طناب پوسیده است و آب سیاه. اگر کلید را بگیری، صدای چلپ‌چلپ آب تا خانه می‌رسد.', speaker: 'راوی' }
      ],
      outro: [
        { art: 'light', kicker: 'نزدیکِ در', title: 'یک قدم مانده', text: 'کلید در جیبت است و در خروج فقط چند قدم فاصله دارد. اما پشت سرت، معلم با صدای مادرت اسمت را صدا می‌زند: «آرمان، پسرم، کجا می‌روی؟»', speaker: 'معلم' },
        { art: 'eyes', kicker: 'انتخاب', title: 'برنگرد', text: 'فرار کنی، صبح را می‌بینی. برگردی، شاید بتوانی برای همیشه این خانه را خاموش کنی. معلم منتظر جواب است. مدیر پشت در ایستاده.', speaker: 'راوی' }
      ]
    },
    {
      id: 6, title: 'شب آخر — درِ خروج', floor: 'دروازهٔ اصلی', tag: 'پایان',
      summary: 'هشت فیوز را وصل کن، قفل‌های در خروج را باز کن و انتخاب نهایی را بگیر: فرار از خانه یا آزاد کردن معلم از خودش.',
      location: 'خانهٔ معلم — درِ خروج',
      config: { fuses: 8, batteries: 2, notes: 8, enemies: 3, enemySpeed: 1.38, hearing: 1.35, batteryDrain: 1.45, chests: 4, map: false, final: true },
      reward: { coins: 700, xp: 550, chest: 'legendary' },
      intro: [
        { art: 'door', kicker: 'شب آخر', title: 'درِ خروج', text: 'در بزرگ چوبی با هشت قفل و زنجیر. پشتش، نور سرد سپیده‌دم از لای شکاف می‌آید. روی چارچوب با میخ نوشته‌اند: «هر که رفت، برنگشت. هر که ماند، شاگرد شد.»', speaker: 'راوی' },
        { art: 'sara', kicker: 'حقیقت', title: 'معلم', text: 'در دفتر خاطراتش خواندی: او معلم بود، نه هیولا. آتش مدرسه پسرش را گرفت؛ از آن شب، هر صدایی را شاگرد خودش می‌دید. مدیر فقط نظم این مدرسهٔ مرده را حفظ می‌کند.', speaker: 'راوی' },
        { art: 'fuse', kicker: 'آخرین کار', title: 'هشت فیوز', text: 'هشت فیوز آخر، قفل در خروج را باز می‌کنند. اگر برق را کامل قطع کنی، خانه برای همیشه ساکت می‌شود. اما معلم هم در تاریکی می‌ماند. انتخاب با توست.', speaker: 'آرمان' }
      ],
      outro: [
        { art: 'generator', kicker: 'خاموشی', title: 'آخرین صدا', text: 'فیوز آخر جا افتاد. خانه با یک لرزش طولانی ساکت شد. معلم در تاریکی ایستاد، سرش را کج کرد و برای اولین بار، چیزی نگفت. سکوت، شبیه بخشش بود.', speaker: 'راوی' },
        { art: 'light', kicker: 'سپیده‌دم', title: 'خارج', text: 'در باز شد و هوای سرد صبح به صورتت خورد. پشت سرت، خانه در مه فرو رفت. روی پله‌ها یک دفتر جا مانده بود؛ اولین صفحه‌اش خالی بود و روی جلد نوشته بود: «شاگرد آزاد».', speaker: 'راوی' },
        { art: 'hospital', kicker: 'پایان واقعی', title: 'صدای بعدی', text: 'سال بعد، نامه‌ای بی‌فرستنده رسید. داخلش فقط یک نوار کاست بود. صدای پیرزنی که آرام می‌گفت: «اگر این را می‌شنوی، یعنی هنوز زنده‌ای. اسم من را به یاد داری؟»', speaker: 'نوار کاست' }
      ]
    }
  ];

  const MODES = {
    story: {
      id: 'story', name: 'حالت داستان', short: 'داستان', icon: 'book', accent: 'amber',
      tagline: 'شش شب، یک خانه، یک معلم کور.',
      desc: 'مسیر اصلی بازی؛ شب‌به‌شب در خانهٔ معلم جلو برو، فیوزها را پیدا کن، قفل در خروج را باز کن و راز مدرسهٔ سوخته را کشف کن. پیشرفت هر شب ذخیره می‌شود.',
      goals: ['پیدا کردن فیوزها', 'وصل کردن برق دروازه', 'فرار از طبقه', 'کشف یادداشت‌های داستانی'],
      reward: 'سکه، تجربه و صندوق داستانی'
    },
    survival: {
      id: 'survival', name: 'حالت بقا', short: 'بقا', icon: 'skull', accent: 'red',
      tagline: 'پنج دقیقه. بدون دروازه. بدون پایان.',
      desc: 'در یک طبقهٔ بی‌پایان گیر افتاده‌ای. هر ۶۰ ثانیه یک موجود جدید بیدار می‌شود. تا می‌توانی زنده بمان و رکورد بزن. باتری‌ها دوباره ظاهر می‌شوند؛ ترس نه.',
      goals: ['زنده ماندن تا پایان زمان', 'مدیریت باتری و آرامش', 'جمع‌آوری غنیمت', 'ثبت رکورد شخصی'],
      reward: 'سکه، تجربه و صندوق بر اساس رکورد'
    },
    challenge: {
      id: 'challenge', name: 'حالت چالش', short: 'چالش', icon: 'flame', accent: 'blue',
      tagline: 'سه دقیقه و نیم. یک اشتباه، کافی است.',
      desc: 'سه فیوز، یک دروازه، یک موجود سریع و نقشی که هرگز کامل نمی‌بینی. محدودیت زمان و باتری، بهترین تو را می‌خواهد.',
      goals: ['فرار پیش از پایان زمان', 'زنده ماندن بدون نقشه', 'جمع‌آوری سه فیوز', 'شکستن رکورد زمانی'],
      reward: 'سکهٔ بیشتر، تجربه و صندوق کمیاب'
    },
    free: {
      id: 'free', name: 'کاوش آزاد', short: 'آزاد', icon: 'compass', accent: 'green',
      tagline: 'بی‌خطر بگرد. همه‌چیز را پیدا کن.',
      desc: 'بدون موجود، بدون محدودیت زمان. طبقه را کاوش کن، صندوق‌ها را باز کن، یادداشت‌ها و یادگارها را جمع کن و با سیستم بازی آشنا شو.',
      goals: ['کاوش کامل طبقه', 'باز کردن صندوق‌ها', 'پیدا کردن یادگارها', 'خواندن یادداشت‌ها'],
      reward: 'سکه، آیتم و تجربهٔ کاوش'
    },
    nightmare: {
      id: 'nightmare', name: 'حالت کابوس', short: 'کابوس', icon: 'skull', accent: 'purple',
      tagline: 'تاریک‌تر. سریع‌تر. بی‌رحم‌تر.',
      desc: 'نسخهٔ سخت بازی: نقشه ندارید، باتری زود تمام می‌شود، موجودها سریع‌ترند و یک اشتباه کافی است. فقط برای کسانی که واقعاً می‌خواهند بترسند.',
      goals: ['فرار با منابع محدود', 'زنده ماندن بدون نقشه', 'مدیریت کامل صدا و نور', 'گرفتن پاداش بزرگ'],
      reward: 'سکه و تجربهٔ بسیار بیشتر'
    }
  };

  /* ---------- صندوق‌ها ---------- */
  const CHESTS = {
    common: {
      id: 'common', name: 'صندوق معمولی', icon: 'chest', price: 140,
      desc: 'چوب کهنه و قفل زنگ‌زده. چیزهای کوچک، اما به‌کارآمد.',
      coins: [35, 90], xp: [18, 35], items: 1,
      weights: { common: 70, uncommon: 25, rare: 5 }
    },
    rare: {
      id: 'rare', name: 'صندوق کمیاب', icon: 'chest', price: 340,
      desc: 'فلز آبی‌رنگ با نشان بیمارستان. احتمال تجهیزات خوب.',
      coins: [90, 180], xp: [35, 60], items: 2,
      weights: { common: 20, uncommon: 45, rare: 28, epic: 7 }
    },
    epic: {
      id: 'epic', name: 'صندوق حماسی', icon: 'chest', price: 760,
      desc: 'نور بنفش از لای درزش بیرون می‌زند. چیزی ارزشمند داخل است.',
      coins: [180, 320], xp: [65, 105], items: 2,
      weights: { uncommon: 22, rare: 44, epic: 28, legendary: 6 }
    },
    legendary: {
      id: 'legendary', name: 'صندوق افسانه‌ای', icon: 'chest', price: 1600,
      desc: 'طلای سوخته و قفل شکسته. فقط افسانه‌ها از این صندوق بیرون آمده‌اند.',
      coins: [360, 620], xp: [130, 200], items: 3,
      weights: { rare: 25, epic: 52, legendary: 23 }
    },
    secret: {
      id: 'secret', name: 'صندوق راز', icon: 'chest', price: null,
      desc: 'صندوقی که در هیچ فهرستی نیست. بوی باران و خاک نمور می‌دهد.',
      coins: [700, 1100], xp: [250, 380], items: 3,
      weights: { epic: 35, legendary: 65 }, guaranteedLegendary: true
    }
  };

  /* ---------- دستاوردها ---------- */
  const ACHIEVEMENTS = [
    { id: 'first_step', name: 'اولین قدم', icon: 'bolt', desc: 'فصل اول داستان را کامل کن.', reward: { coins: 80, xp: 40 }, check: s => s.story.completed.includes(1) },
    { id: 'listener', name: 'کسی که شنید', icon: 'eye', desc: 'فصل سوم را کامل کن و راز پژواک را کشف کن.', reward: { coins: 160, xp: 80 }, check: s => s.story.completed.includes(3) },
    { id: 'homecoming', name: 'بازگشت به نور', icon: 'sun', desc: 'داستان را کامل کن.', reward: { coins: 400, xp: 220, chest: 'legendary' }, check: s => s.story.completed.includes(5) },
    { id: 'escape3', name: 'فرارکننده', icon: 'door', desc: 'سه مأموریت را با موفقیت تمام کن.', reward: { coins: 120, xp: 60 }, check: s => s.stats.wins >= 3 },
    { id: 'chest10', name: 'صندوق‌شکن', icon: 'chest', desc: '۱۰ صندوق باز کن.', reward: { coins: 100, xp: 50, chest: 'rare' }, check: s => s.stats.chestsOpened >= 10 },
    { id: 'chest30', name: 'کلکسیونر صندوق', icon: 'chest', desc: '۳۰ صندوق باز کن.', reward: { coins: 260, xp: 120, chest: 'epic' }, check: s => s.stats.chestsOpened >= 30 },
    { id: 'note5', name: 'خوانندهٔ تاریکی', icon: 'letter', desc: '۵ یادداشت پیدا کن.', reward: { coins: 90, xp: 50 }, check: s => s.stats.notesFound >= 5 },
    { id: 'fuse30', name: 'فیوز‌یاب', icon: 'bolt', desc: 'در مجموع ۳۰ فیوز پیدا کن.', reward: { coins: 140, xp: 70 }, check: s => s.stats.fusesFound >= 30 },
    { id: 'survive', name: 'پنج دقیقه سکوت', icon: 'clock', desc: 'در حالت بقا ۵ دقیقه زنده بمان.', reward: { coins: 220, xp: 120, chest: 'rare' }, check: s => s.stats.bestSurvival >= 300 },
    { id: 'speed', name: 'سریع‌تر از تاریکی', icon: 'flame', desc: 'چالش را در کمتر از ۱۸۰ ثانیه تمام کن.', reward: { coins: 200, xp: 120, chest: 'epic' }, check: s => s.stats.bestChallenge > 0 && s.stats.bestChallenge <= 180 },
    { id: 'level5', name: 'کارشناس', icon: 'star', desc: 'به سطح ۵ برس.', reward: { coins: 150, xp: 60 }, check: s => s.profile.level >= 5 },
    { id: 'level10', name: 'افسانهٔ زیر زمین', icon: 'crown', desc: 'به سطح ۱۰ برس.', reward: { coins: 300, xp: 150, chest: 'epic' }, check: s => s.profile.level >= 10 },
    { id: 'collector', name: 'آرشیویست', icon: 'badge', desc: '۲۰ آیتم جمع کن.', reward: { coins: 160, xp: 80 }, check: s => s.stats.itemsFound >= 20 },
    { id: 'quiet', name: 'بی‌صدا', icon: 'boots', desc: 'یک فصل را بدون دویدن کامل کن.', reward: { coins: 180, xp: 100, chest: 'rare' }, check: s => s.stats.noSprintRuns >= 1 },
    { id: 'stones', name: 'صدای اشتباه', icon: 'stone', desc: '۵ سنگ پرتاب کن.', reward: { coins: 70, xp: 40 }, check: s => s.stats.stonesThrown >= 5 },
    { id: 'deaths', name: 'یک بار دیگر', icon: 'skull', desc: 'برای اولین بار گرفتار شو.', reward: { coins: 40, xp: 20 }, check: s => s.stats.deaths >= 1 },
    { id: 'chapter5', name: 'تصمیم سخت', icon: 'door', desc: 'فصل پنجم را کامل کن.', reward: { coins: 220, xp: 120, chest: 'epic' }, check: s => s.story.completed.includes(5) },
    { id: 'true_end', name: 'پژواکِ خاموش', icon: 'sun', desc: 'پایان واقعی داستان را ببین.', reward: { coins: 600, xp: 320, chest: 'legendary' }, check: s => s.story.completed.includes(6) },
    { id: 'nightmare_win', name: 'فرار از کابوس', icon: 'skull', desc: 'حالت کابوس را یک بار ببَر.', reward: { coins: 260, xp: 160, chest: 'epic' }, check: s => (s.stats.nightmareWins || 0) >= 1 },
    { id: 'rich', name: 'جیب‌های پر', icon: 'coin', desc: 'مجموعاً ۲۰۰۰ سکه جمع کن.', reward: { coins: 200, xp: 100 }, check: s => s.stats.coinsEarned >= 2000 },
    { id: 'survivor10', name: 'ده جان', icon: 'heart', desc: '۱۰ بار در مجموع ببر.', reward: { coins: 300, xp: 180, chest: 'epic' }, check: s => s.stats.wins >= 10 }
  ];

  /* ---------- مأموریت‌های روزانه ---------- */
  const DAILY_POOL = [
    { id: 'fuse', text: '۳ فیوز پیدا کن', event: 'fuse', goal: 3, reward: { coins: 70, xp: 45 } },
    { id: 'chest', text: '۲ صندوق باز کن', event: 'chest', goal: 2, reward: { coins: 80, xp: 50 } },
    { id: 'note', text: '۲ یادداشت بخوان', event: 'note', goal: 2, reward: { coins: 60, xp: 40 } },
    { id: 'win', text: 'یک مأموریت را کامل کن', event: 'win', goal: 1, reward: { coins: 120, xp: 70, chest: 'common' } },
    { id: 'playtime', text: '۵ دقیقه بازی کن', event: 'playtime', goal: 300, reward: { coins: 90, xp: 50 } },
    { id: 'coins', text: '۱۵۰ سکه جمع کن', event: 'coins', goal: 150, reward: { coins: 100, xp: 40 } },
    { id: 'stone', text: '۳ سنگ پرتاب کن', event: 'stone', goal: 3, reward: { coins: 55, xp: 35 } },
    { id: 'item', text: '۳ آیتم جمع کن', event: 'item', goal: 3, reward: { coins: 65, xp: 45 } },
    { id: 'explore', text: '۱ صندوق افسانه‌ای باز کن', event: 'chest_epic', goal: 1, reward: { coins: 150, xp: 90 } },
    { id: 'survive2', text: '۲ دقیقه در حالت بقا دوام بیاور', event: 'survive_time', goal: 120, reward: { coins: 100, xp: 70 } },
    { id: 'nohit', text: 'یک بازی را بدون گرفتار شدن کامل کن', event: 'win', goal: 1, reward: { coins: 130, xp: 80, chest: 'rare' } }
  ];

  /* ---------- توانایی‌ها ---------- */
  const ABILITIES = [
    { id: 'breath', name: 'نفس عمیق', icon: 'heart', desc: 'بازیابی آرامش در تاریکی را افزایش می‌دهد.', per: '+۸٪ بازیابی آرامش در هر سطح', max: 3, cost: l => 120 + l * 110, req: l => 1 },
    { id: 'softstep', name: 'گام نرم', icon: 'boots', desc: 'صدای قدم‌هایت را کم می‌کند.', per: '−۶٪ صدای حرکت در هر سطح', max: 3, cost: l => 140 + l * 120, req: l => 2 },
    { id: 'nighteye', name: 'چشم شب', icon: 'eye', desc: 'برد نور و دید محیطی را زیاد می‌کند.', per: '+۴٪ برد نور در هر سطح', max: 3, cost: l => 160 + l * 130, req: l => 3 },
    { id: 'batterysaver', name: 'باتری‌ساز', icon: 'battery', desc: 'مصرف باتری را کم و باتری‌های پیدا‌شده را پربارتر می‌کند.', per: '−۴٪ مصرف باتری در هر سطح', max: 3, cost: l => 150 + l * 120, req: l => 2 },
    { id: 'luck', name: 'بخت تاریکی', icon: 'spark', desc: 'سکه و تجربهٔ بیشتری از همه‌چیز به دست می‌آوری.', per: '+۸٪ سکه و تجربه در هر سطح', max: 3, cost: l => 180 + l * 150, req: l => 4 }
  ];

  /* ---------- یادداشت‌های جهان ---------- */
  const NOTES = [
    {
      title: 'گزارش مدیر — شب اول', sign: '— مدیر، دفتر حضور و غیاب',
      paras: [
        'مهمان تازه ساعت ۲:۱۹ رسید. اتاق مهمان را آماده کردم. چای نبات گذاشتم کنار تخت، مثل همیشه.',
        'معلم گفت صدای نفسش را از پشت در می‌شنود. گفت امشب شاگرد جدید داریم و نباید بگذارد برود.',
        'من فقط در را قفل می‌کنم. بقیه‌اش با اوست.'
      ]
    },
    {
      title: 'قانون‌های خانه — روی دیوار', sign: '— با گچ سفید',
      paras: [
        '۱. ساعت ۲ بامداد به بعد از اتاقت بیرون نیا.',
        '۲. اگر اسمت را شنیدی، جواب نده. او صدای جواب را تا صبح دنبال می‌کند.',
        '۳. چراغ‌قوه را به صورتش نگیر. او نمی‌بیند، اما از نور بدش می‌آید.',
        '۴. اگر مدیر را دیدی، فرار نکن. راه برو. او فقط دویدن را می‌شنود.'
      ]
    },
    {
      title: 'روی دیوار، با زغال', sign: '',
      paras: [
        'سه فیوز. تابلو کنار دروازه. وقتی برق برگردد، پله‌ها باز می‌شوند.',
        'ندو. نفس نکش. نگذار صدایت را بشنود.',
        'اگر این را می‌خوانی، شاید دیر شده. من دیگر پایین نمی‌مانم. ترجیح می‌دهم بمیرم تا اینکه دوباره صدایش را بشنوم.'
      ]
    },
    {
      title: 'دفتر خاطرات معلم — صفحهٔ آخر', sign: '— معلم',
      paras: [
        'امشب دوباره صدای پسرکم را شنیدم. از توی دیوارها. اسمم را می‌زد، همان‌طور که قبل از آتش صدا می‌زد.',
        'مدیر می‌گوید باید شاگردهای جدید را نگه دارم تا مدرسه خالی نماند. شاید حق با او باشد. مدرسهٔ خالی، مرده است.',
        'اگر تا صبح برنگشتم، پشت درِ خروج را نگاه کن. کلیدش ته چاه است. ریتم قدیمی را بزن. می‌فهمم.'
      ]
    },
    {
      title: 'برچسب نوار کاست', sign: '— روی جلد',
      paras: [
        'کلاس شبانه — نوار ۷ — موضوع: شاگردی که رفت.',
        'بعد از آتش، معلم دیگر درس نمی‌داد. فقط می‌نشست و به صدای خانه گوش می‌داد.',
        'توصیه: خانه را تخلیه کنید. اما مدیر گفت شاگردها جایی برای رفتن ندارند.'
      ]
    },
    {
      title: 'پروندهٔ شاگرد شمارهٔ ۷', sign: '— دفتر پذیرش',
      paras: [
        'نام: آرمان. سن: ۱۹. وضعیت: مهمان. دلیل حضور: زنگ در نیمه‌شب.',
        'معلم گفت صدایش شبیه پسر خودش است. برای همین اتاق مهمان را دادیم، نه انبار.',
        'مدیر نوشت: «اگر صبح بیدار شد، اجازهٔ رفتن ندارد. اگر بیدار نشد، شاگرد می‌ماند.»'
      ]
    },
    {
      title: 'نامهٔ ناتمام مدیر', sign: '— ناتمام',
      paras: [
        'اگر این نامه به دست کسی می‌رسد، بدانید خانه مقصر نیست؛ ما مقصریم.',
        'معلم فکر می‌کند هنوز مدرسه است. من فکر می‌کنم هنوز مدیرم. شاید هر دو دیوانه شده‌ایم.',
        'صدایش شبیه باران است. اگر شنیدید، جواب ندهید. اگر جواب دادید، دیگر صدای خودتان نیست.'
      ]
    },
    {
      title: 'آخرین پیام بی‌سیم', sign: '— بسامد ۱۴.۷',
      paras: [
        '... کسی صدای من را می‌شنود؟ من در حیاط پشتی‌ام.',
        'در خروج سه قفل دارد و کلیدش ته چاه است. تکرار می‌کنم: کلید ته چاه.',
        'اگر کسی می‌آید... اسم من آرمان است. خواهرم سارا... او...'
      ]
    },
    {
      title: 'پشت جلد دفتر', sign: '— با خودکار آبی',
      paras: [
        'اوه. پس تو هم شنیدی.',
        'نگران نباش. این‌جا هیچ‌کس تنها نمی‌میرد. این‌جا همه‌چیز صدا دارد: آب، فلز، استخوان، خاطره.',
        'فقط یک کار کن: وقتی صدایت کرد، برنگرد. چون او فقط اسم کسی را می‌گوید که قبلاً رفته.'
      ]
    },
    {
      title: 'یادداشت آرمان', sign: '— برای خودم',
      paras: [
        'سارا، اگر این را می‌خوانی، بدان که سه شب است نخوابیده‌ام. هر بار چشمانم را می‌بندم، صدای در را می‌شنوم.',
        'همیشه از تاریکی می‌ترسیدم. حالا فقط از این می‌ترسم که یک روز صدای تو را از تاریکی بشنوم و جواب بدهم.',
        'دارم می‌آیم. فقط... جواب نده.'
      ]
    },
    {
      title: 'عکس پشت قاب', sign: '— با جوهر محو',
      paras: [
        'معلم جوان، کنار تختهٔ کلاس. پسرش روی صندلی اول نشسته.',
        'پشت عکس: «اولین روز مدرسه — ۱۳۷۸.» همان کلاه و کوله‌ای که حالا روی اولین میز زیرزمین است.',
        'آتش‌سوزی سال بعد بود. از آن روز، معلم هر صدای بچه‌ای را پسر خودش می‌شنود.'
      ]
    },
    {
      title: 'آخرین یادداشت معلم', sign: '— معلم',
      paras: [
        'شاگرد جدید نمی‌خواهد بماند. هیچ‌کدام نمی‌خواستند.',
        'من فقط می‌خواستم کسی باشد که صبح‌ها سلام کند. مدیر می‌گوید این خانه مدرسه است. شاید من فقط تنهایی را اشتباه فهمیده‌ام.',
        'اگر کسی این را پیدا کرد: فیوزهای اصلی، قفل‌های در خروج را باز می‌کنند. برق را که قطع کنی، من هم ساکت می‌شوم.',
        'لطفاً... در را پشت سرت نبند.'
      ]
    },
    {
      title: 'پیام روی تختهٔ کلاس', sign: '— خط گچی',
      paras: [
        'درس امروز: گوش دادن.',
        'تکلیف: صدای پای خودت را بشنو. بعد صدای کسی را که دنبالش است.',
        'آخرین ورودی دفتر: «اسم من آرمان است. یکی هست؟»',
        'پاسخ مدیر: [در قفل است.]'
      ]
    }
  ];

  /* ---------- وضعیت پیش‌فرض ---------- */
  function defaultState() {
    return {
      version: 3,
      createdAt: Date.now(),
      profile: { name: 'آرمان', character: 'karimi', level: 1, xp: 0, coins: 180 },
      ownedPortraits: ['karimi'],
      settings: {
        master: 75, music: 55, sfx: 80, muted: false,
        shake: true, hints: true, quality: 'high', reduceFx: false,
        mobileControls: false, difficulty: 'normal', objective: true, hotbar: true
      },
      story: { completed: [], current: 1, seenIntros: [], seenOutros: [] },
      inventory: [
        { id: 'battery', qty: 2 },
        { id: 'stone', qty: 3 },
        { id: 'relic_badge', qty: 1 }
      ],
      capacity: 24,
      equipped: { light: null, boots: null, charm: null },
      abilities: { breath: 0, softstep: 0, nighteye: 0, batterysaver: 0, luck: 0 },
      chests: { common: 1, rare: 0, epic: 0, legendary: 0, secret: 0 },
      chestHistory: [],
      daily: { date: '', missions: [] },
      achievements: [],
      stats: {
        runs: 0, wins: 0, deaths: 0, chestsOpened: 0, fusesFound: 0,
        notesFound: 0, playTime: 0, bestSurvival: 0, bestChallenge: 0,
        coinsEarned: 0, itemsFound: 0, stonesThrown: 0, noSprintRuns: 0,
        nightmareWins: 0, secretsFound: 0
      },
      lastRun: null,
      seenIntro: false,
      totalCoinsSpent: 0
    };
  }

  /* ---------- ذخیره‌سازی ---------- */
  const KEY = 'zirzamin.save.v3';

  // Merge any saved data (local or host) with defaults so missing fields
  // never wipe the continue-game snapshot, settings or owned portraits.
  function mergeWithDefaults(game) {
    const base = defaultState();
    if (!game || typeof game !== 'object' || Array.isArray(game)) return base;
    const merged = Object.assign({}, base, game);
    merged.profile = Object.assign(base.profile, game.profile || {});
    merged.settings = Object.assign(base.settings, game.settings || {});
    merged.story = Object.assign(base.story, game.story || {});
    merged.stats = Object.assign(base.stats, game.stats || {});
    merged.abilities = Object.assign(base.abilities, game.abilities || {});
    merged.equipped = Object.assign(base.equipped, game.equipped || {});
    merged.chests = Object.assign(base.chests, game.chests || {});
    if (!Array.isArray(merged.inventory) || !merged.inventory.length) merged.inventory = base.inventory;
    if (!Array.isArray(merged.chestHistory)) merged.chestHistory = [];
    if (!merged.daily || typeof merged.daily !== 'object') merged.daily = base.daily;
    if (!merged.profile || typeof merged.profile !== 'object') merged.profile = base.profile;
    if (!Array.isArray(merged.ownedPortraits) || !merged.ownedPortraits.length) merged.ownedPortraits = ['karimi'];
    if (!merged.ownedPortraits.includes('karimi')) merged.ownedPortraits.unshift('karimi');
    const curChar = merged.profile.character;
    if (curChar && !merged.ownedPortraits.includes(curChar)) merged.ownedPortraits.push(curChar);
    return merged;
  }
  Z.mergeGameState = function (game) {
    const merged = mergeWithDefaults(game);
    for (const k of Object.keys(state)) delete state[k];
    Object.assign(state, merged);
    return state;
  };

  function loadState() {
    let raw = null;
    try { raw = localStorage.getItem(KEY); } catch (e) { /* private mode */ }
    if (!raw) return defaultState();
    try {
      return mergeWithDefaults(JSON.parse(raw));
    } catch (e) {
      return defaultState();
    }
  }

  const state = loadState();
  Z.data = state;
  Z.currentCharacter = () => characterById(state.profile.character);

  function persist() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* ignore */ }
    Z.bus.emit('persist');
  }
  Z.persist = persist;

  function resetSave() {
    const fresh = defaultState();
    for (const k of Object.keys(state)) delete state[k];
    Object.assign(state, fresh);
    persist();
    Z.bus.emit('reset');
  }
  Z.resetSave = resetSave;

  /* ---------- سطح و تجربه ---------- */
  function xpForLevel(level) { return Math.round(100 + (level - 1) * 90 + Math.pow(level, 1.35) * 8); }
  function addXp(amount, opts = {}) {
    if (!amount || amount <= 0) return;
    const p = state.profile;
    p.xp += Math.round(amount);
    let leveled = 0;
    while (p.xp >= xpForLevel(p.level)) {
      p.xp -= xpForLevel(p.level);
      p.level++;
      leveled++;
      const bonus = 40 + p.level * 12;
      state.profile.coins += bonus;
      state.stats.coinsEarned += bonus;
      if (leveled) Z.bus.emit('levelup', { level: p.level, coins: bonus, abilityUnlocked: p.level });
    }
    if (leveled) {
      checkAchievements();
      persist();
    } else if (!opts.silent) {
      persist();
    }
  }
  Z.addXp = addXp;
  Z.xpForLevel = xpForLevel;

  function addCoins(n, opts = {}) {
    if (!n) return;
    state.profile.coins = Math.max(0, state.profile.coins + Math.round(n));
    if (n > 0) state.stats.coinsEarned += Math.round(n);
    if (opts.track) track('coins', Math.round(n));
    persist();
  }
  Z.addCoins = addCoins;

  /* ---------- کوله‌پشتی ---------- */
  function findEntry(id) { return state.inventory.find(e => e.id === id); }
  function inventoryUsed() { return state.inventory.length; }
  function canAdd(id, qty = 1) {
    const def = ITEMS[id];
    if (!def) return false;
    if (def.stack && findEntry(id)) return true;
    return state.inventory.length < state.capacity;
  }

  function addItem(id, qty = 1, opts = {}) {
    const def = ITEMS[id];
    if (!def) return false;
    if (!canAdd(id)) {
      Z.bus.emit('toast', { msg: 'کوله‌پشتی پر است. یک آیتم را دور بریز.', type: 'danger' });
      return false;
    }
    const entry = findEntry(id);
    if (entry) entry.qty += qty;
    else state.inventory.push({ id, qty });
    state.stats.itemsFound += qty;
    track('item', qty);
    if (!opts.silent) {
      Z.bus.emit('item-gain', { id, qty });
      persist();
    }
    return true;
  }
  Z.addItem = addItem;
  Z.canAddItem = canAdd;

  function removeItem(id, qty = 1) {
    const e = findEntry(id);
    if (!e) return false;
    e.qty -= qty;
    if (e.qty <= 0) {
      state.inventory = state.inventory.filter(x => x !== e);
      for (const slot in state.equipped) if (state.equipped[slot] === id) state.equipped[slot] = null;
    }
    persist();
    return true;
  }
  Z.removeItem = removeItem;

  function itemCount(id) {
    const e = findEntry(id);
    return e ? e.qty : 0;
  }
  Z.itemCount = itemCount;

  function useItem(id) {
    const def = ITEMS[id];
    if (!def || !def.use) return { ok: false, msg: 'این آیتم قابل استفاده نیست.' };
    if (!findEntry(id)) return { ok: false, msg: 'این آیتم را نداری.' };
    if ((def.use.battery || def.use.sanity || def.use.stones || def.use.flare) && !(Z.Engine && Z.Engine.isActive())) {
      return { ok: false, msg: 'این آیتم را فقط داخل بازی می‌توانی استفاده کنی.' };
    }
    if (def.use.revealMap && !(Z.Engine && Z.Engine.isActive())) {
      return { ok: false, msg: 'نقشه را فقط داخل بازی می‌توانی استفاده کنی.' };
    }
    let handled = false;
    if (def.use.xp) { addXp(def.use.xp); handled = true; }
    if (def.use.coins) { addCoins(def.use.coins); handled = true; }
    if (Z.Engine && Z.Engine.isActive()) {
      handled = Z.Engine.applyItemUse(def.use) || handled;
    }
    if (!handled) return { ok: false, msg: 'استفاده در این لحظه ممکن نیست.' };
    removeItem(id, 1);
    persist();
    return { ok: true, def };
  }
  Z.useItem = useItem;

  function discardItem(id) {
    const e = findEntry(id);
    if (!e) return;
    const def = ITEMS[id];
    removeItem(id, e.qty);
    // اشیای کلکسیونی و تجهیزات، بخشی از ارزش را برمی‌گردانند
    if (def && def.value) {
      const refund = Math.round(def.value * (def.cat === 'collectible' ? 0.55 : 0.3));
      addCoins(refund);
      Z.bus.emit('toast', { msg: '«' + def.name + '» دور ریخته شد. ' + fa(refund) + ' سکه بازیابی شد.', type: 'info' });
    }
  }
  Z.discardItem = discardItem;

  function equipItem(id) {
    const def = ITEMS[id];
    if (!def || !def.slot) return { ok: false, msg: 'این آیتم قابل تجهیز نیست.' };
    if (!findEntry(id)) return { ok: false, msg: 'این آیتم را نداری.' };
    const slot = def.slot;
    if (state.equipped[slot] === id) return { ok: true, already: true };
    state.equipped[slot] = id;
    persist();
    Z.bus.emit('equip-changed');
    return { ok: true, def };
  }
  Z.equipItem = equipItem;

  function unequip(slot) {
    state.equipped[slot] = null;
    persist();
    Z.bus.emit('equip-changed');
  }
  Z.unequip = unequip;

  function sortInventory(mode) {
    const order = { equipment: 0, consumable: 1, tool: 2, collectible: 3 };
    const rar = { legendary: 0, epic: 1, rare: 2, uncommon: 3, common: 4 };
    state.inventory.sort((a, b) => {
      const da = ITEMS[a.id], db = ITEMS[b.id];
      if (!da || !db) return 0;
      if (mode === 'rarity') return (rar[da.rarity] - rar[db.rarity]) || (order[da.cat] - order[db.cat]);
      if (mode === 'name') return da.name.localeCompare(db.name, 'fa');
      return (order[da.cat] - order[db.cat]) || (rar[da.rarity] - rar[db.rarity]);
    });
    persist();
  }
  Z.sortInventory = sortInventory;

  /* ---------- توانایی‌ها ---------- */
  function abilityCost(id) {
    const def = ABILITIES.find(a => a.id === id);
    if (!def) return Infinity;
    const lvl = state.abilities[id] || 0;
    if (lvl >= def.max) return Infinity;
    return def.cost(lvl);
  }
  Z.abilityCost = abilityCost;

  function upgradeAbility(id) {
    const def = ABILITIES.find(a => a.id === id);
    if (!def) return { ok: false, msg: 'مهارت نامعتبر.' };
    const lvl = state.abilities[id] || 0;
    if (lvl >= def.max) return { ok: false, msg: 'این مهارت در بالاترین سطح است.' };
    if (state.profile.level < def.req(lvl)) return { ok: false, msg: 'سطح ' + fa(def.req(lvl)) + ' لازم است.' };
    const cost = def.cost(lvl);
    if (state.profile.coins < cost) return { ok: false, msg: 'سکه کافی نداری. (' + fa(cost) + ' سکه لازم است)' };
    state.profile.coins -= cost;
    state.totalCoinsSpent += cost;
    state.abilities[id] = lvl + 1;
    persist();
    Z.bus.emit('ability-upgraded', { id, level: lvl + 1 });
    return { ok: true, def, level: lvl + 1 };
  }
  Z.upgradeAbility = upgradeAbility;

  /* ---------- محاسبهٔ تأثیر تجهیزات و مهارت‌ها ---------- */
  function modifiers() {
    const mods = {
      batteryDrain: 0, noise: 0, hearing: 0, sanityRegen: 0, lightRange: 0,
      moveSpeed: 0, coinBonus: 0, xpBonus: 0, chestSense: 0, batteryPickup: 0
    };
    for (const slot in state.equipped) {
      const id = state.equipped[slot];
      const def = id && ITEMS[id];
      if (!def || !def.effects) continue;
      for (const k in def.effects) mods[k] = (mods[k] || 0) + def.effects[k];
    }
    const perk = characterPerk(state.profile.character);
    if (perk && perk.effects) {
      for (const k in perk.effects) mods[k] = (mods[k] || 0) + perk.effects[k];
    }
    const ab = state.abilities;
    mods.sanityRegen += (ab.breath || 0) * 0.08;
    mods.noise -= (ab.softstep || 0) * 0.06;
    mods.lightRange += (ab.nighteye || 0) * 0.04;
    mods.batteryDrain -= (ab.batterysaver || 0) * 0.04;
    mods.batteryPickup += (ab.batterysaver || 0) * 0.1;
    mods.coinBonus += (ab.luck || 0) * 0.08;
    mods.xpBonus += (ab.luck || 0) * 0.08;
    mods.noise = clamp(mods.noise, -0.7, 0.6);
    mods.hearing = clamp(mods.hearing, -0.7, 0.5);
    mods.batteryDrain = clamp(mods.batteryDrain, -0.6, 0.8);
    return mods;
  }
  Z.modifiers = modifiers;

  /* ---------- صندوق‌ها ---------- */
  function addChest(type, n = 1) {
    if (!CHESTS[type]) return;
    state.chests[type] = (state.chests[type] || 0) + n;
    Z.bus.emit('chest-gain', { type, n });
    persist();
  }
  Z.addChest = addChest;

  function itemPoolByRarity(rarity) {
    return Object.values(ITEMS).filter(i => i.rarity === rarity && i.cat !== 'tool');
  }

  function randomItemByRarity(rarity) {
    const pool = itemPoolByRarity(rarity);
    return pool.length ? pick(pool).id : 'battery';
  }

  function rollChest(typeId) {
    const c = CHESTS[typeId];
    if (!c) return null;
    const rewards = {
      coins: randi(c.coins[0], c.coins[1]),
      xp: randi(c.xp[0], c.xp[1]),
      items: []
    };
    const entries = Object.entries(c.weights);
    const total = entries.reduce((s, [, w]) => s + w, 0);
    const count = c.items;
    for (let i = 0; i < count; i++) {
      let roll = Math.random() * total;
      let chosen = entries[0][0];
      for (const [r, w] of entries) { roll -= w; if (roll <= 0) { chosen = r; break; } }
      if (c.guaranteedLegendary && i === 0) chosen = 'legendary';
      rewards.items.push({ id: randomItemByRarity(chosen), rarity: chosen, qty: 1 });
    }
    return rewards;
  }

  function openChest(typeId, opts = {}) {
    if (!opts.free && !state.chests[typeId]) return { ok: false, msg: 'این صندوق را نداری.' };
    const c = CHESTS[typeId];
    const rewards = rollChest(typeId);
    if (!rewards) return { ok: false, msg: 'صندوق نامعتبر.' };
    if (!opts.free) state.chests[typeId]--;
    // جوایز
    addCoins(rewards.coins, { track: true });
    addXp(rewards.xp, { silent: true });
    const gained = [];
    for (const it of rewards.items) {
      if (addItem(it.id, 1, { silent: true })) gained.push(it);
      else { addCoins(45); gained.push({ ...it, converted: true }); }
    }
    rewards.items = gained;
    state.stats.chestsOpened++;
    state.chestHistory.unshift({ type: typeId, date: Date.now(), coins: rewards.coins, xp: rewards.xp, items: gained.map(g => g.id) });
    state.chestHistory = state.chestHistory.slice(0, 30);
    track('chest', 1);
    if (typeId === 'epic' || typeId === 'legendary' || typeId === 'secret') track('chest_epic', 1);
    addXp(0, { silent: true });
    checkAchievements();
    persist();
    return { ok: true, rewards, chest: c };
  }
  Z.openChest = openChest;
  Z.CHESTS = CHESTS;
  Z.ITEMS = ITEMS;
  Z.RARITY = RARITY;
  Z.MODES = MODES;
  Z.CHAPTERS = CHAPTERS;
  Z.ACHIEVEMENTS = ACHIEVEMENTS;
  Z.ABILITIES = ABILITIES;
  Z.NOTES = NOTES;

  /* ---------- دستاوردها ---------- */
  function checkAchievements() {
    let unlockedAny = [];
    for (const a of ACHIEVEMENTS) {
      if (state.achievements.includes(a.id)) continue;
      let ok = false;
      try { ok = !!a.check(state); } catch (e) { ok = false; }
      if (!ok) continue;
      state.achievements.push(a.id);
      if (a.reward.coins) addCoins(a.reward.coins);
      if (a.reward.xp) addXp(a.reward.xp, { silent: true });
      if (a.reward.chest) addChest(a.reward.chest);
      unlockedAny.push(a);
    }
    if (unlockedAny.length) {
      persist();
      unlockedAny.forEach(a => Z.bus.emit('achievement', a));
    }
    return unlockedAny;
  }
  Z.checkAchievements = checkAchievements;

  /* ---------- مأموریت‌های روزانه ---------- */
  function localDateKey() {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  Z.localDateKey = localDateKey;

  function ensureDaily() {
    const today = localDateKey();
    if (state.daily.date === today && state.daily.missions && state.daily.missions.length === 3) return;
    const seed = hashString(today + 'zirzamin');
    const rng = mulberry32(seed);
    const pool = DAILY_POOL.slice();
    const chosen = [];
    while (chosen.length < 3 && pool.length) {
      const idx = Math.floor(rng() * pool.length);
      chosen.push(pool.splice(idx, 1)[0]);
    }
    state.daily = {
      date: today,
      missions: chosen.map(m => ({ id: m.id, progress: 0, claimed: false }))
    };
    persist();
  }
  Z.ensureDaily = ensureDaily;

  function dailyDef(id) { return DAILY_POOL.find(m => m.id === id); }
  Z.dailyDef = dailyDef;

  function track(event, amount = 1) {
    ensureDaily();
    let changed = false;
    for (const m of state.daily.missions) {
      const def = dailyDef(m.id);
      if (!def || def.event !== event || m.claimed) continue;
      if (m.progress >= def.goal) continue;
      m.progress = Math.min(def.goal, m.progress + amount);
      changed = true;
    }
    if (changed) persist();
  }
  Z.track = track;

  function claimDaily(id) {
    ensureDaily();
    const m = state.daily.missions.find(x => x.id === id);
    const def = dailyDef(id);
    if (!m || !def) return { ok: false, msg: 'مأموریت پیدا نشد.' };
    if (m.claimed) return { ok: false, msg: 'قبلاً دریافت شده.' };
    if (m.progress < def.goal) return { ok: false, msg: 'مأموریت کامل نشده.' };
    m.claimed = true;
    addCoins(def.reward.coins);
    addXp(def.reward.xp, { silent: true });
    if (def.reward.chest) addChest(def.reward.chest);
    persist();
    return { ok: true, reward: def.reward, def };
  }
  Z.claimDaily = claimDaily;

  /* ---------- داستان ---------- */
  function chapterById(id) { return CHAPTERS.find(c => c.id === id); }
  Z.chapterById = chapterById;

  function isChapterUnlocked(id) {
    if (id <= 1) return true;
    return state.story.completed.includes(id - 1);
  }
  Z.isChapterUnlocked = isChapterUnlocked;

  function completeChapter(id, opts = {}) {
    const firstClear = !state.story.completed.includes(id);
    if (firstClear) {
      state.story.completed.push(id);
      state.story.completed.sort((a, b) => a - b);
      state.story.current = Math.min(CHAPTERS.length, id + 1);
    }
    const ch = chapterById(id);
    if (ch && firstClear) {
      state.profile.coins += ch.reward.coins;
      state.stats.coinsEarned += ch.reward.coins;
      addXp(Math.round(ch.reward.xp * (1 + modifiers().xpBonus)), { silent: true });
      if (ch.reward.chest) addChest(ch.reward.chest);
    }
    if (opts.noSprint && firstClear) {
      state.stats.noSprintRuns++;
    }
    checkAchievements();
    persist();
    return firstClear;
  }
  Z.completeChapter = completeChapter;

  /* ---------- رکورد و آمار ---------- */
  function recordRunStart() {
    state.stats.runs++;
    persist();
  }
  Z.recordRunStart = recordRunStart;

  function recordWin(mode, result) {
    state.stats.wins++;
    if (mode === 'survival') state.stats.bestSurvival = Math.max(state.stats.bestSurvival, Math.floor(result.time));
    if (mode === 'challenge') {
      const t = Math.floor(result.time);
      state.stats.bestChallenge = state.stats.bestChallenge === 0 ? t : Math.min(state.stats.bestChallenge, t);
    }
    if (mode === 'nightmare') state.stats.nightmareWins = (state.stats.nightmareWins || 0) + 1;
    checkAchievements();
    persist();
  }
  Z.recordWin = recordWin;

  function recordDeath() {
    state.stats.deaths++;
    checkAchievements();
    persist();
  }
  Z.recordDeath = recordDeath;

  function recordPlaytime(seconds) {
    state.stats.playTime += seconds;
    track('playtime', seconds);
    persist();
  }
  Z.recordPlaytime = recordPlaytime;

  /* ---------- اسنپ‌شات ادامهٔ بازی ---------- */
  function saveCheckpoint(snapshot) {
    state.lastRun = snapshot;
    persist();
  }
  Z.saveCheckpoint = saveCheckpoint;

  function clearCheckpoint() {
    state.lastRun = null;
    persist();
  }
  Z.clearCheckpoint = clearCheckpoint;

  /* ---------- راه‌اندازی اولیه ---------- */
  ensureDaily();

  // ذخیره‌سازی خودکار هنگام بستن
  window.addEventListener('beforeunload', () => { if (Z.Engine && Z.Engine.isActive()) Z.Engine.saveRun(); persist(); });

})(window.ZZ);
