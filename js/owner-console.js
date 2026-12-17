/* =========================================================
   ZIRZAMIN CLOUD CONSOLE
   پنل مدیریت مالک — بازسازی کامل با رابط ابری مدرن
   تمام APIها و عملیات قدیمی حفظ شدهاند.
   ========================================================= */
(function (Z) {
  'use strict';
  if (!Z || !Z.U) return;

  const KEY = 'zirzamin.online.token';
  const esc = s => Z.U.escapeHTML(s);
  const fa = s => Z.U.fa(s);
  const num = n => (Number(n) || 0).toLocaleString('en-US');
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));

  let root, viewEl, drawer, drawerBody, scrim, modalWrap, toasts;
  let token = '';
  try { token = localStorage.getItem(KEY) || ''; } catch (e) { }
  let me = null;
  let view = 'overview';
  let D = {
    players: [], clans: [], stats: {}, history: [], chat: [], war: null,
    warClans: { A: null, B: null }, skins: [],
    content: { banner: {}, news: [] }
  };
  let f = { q: '', status: 'all', sort: 'lastSeen' };
  let selected = new Set();
  let bulkAmount = '1000';
  let busy = false;
  let warTimer = null;
  let scrimMode = null;
  let pendingConfirm = null;
  let lastLost = 0;

  /* ---------- آیکونها ---------- */
  const P = {
    grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
    users: '<circle cx="9" cy="8" r="3.2"/><path d="M3 20v-1.5A3.5 3.5 0 0 1 6.5 15h5A3.5 3.5 0 0 1 15 18.5V20"/><path d="M16 5.2a3.2 3.2 0 0 1 0 5.6M17 15a3.5 3.5 0 0 1 4 3.5V20"/>',
    shield: '<path d="M12 3 4.5 6v5.5c0 4.3 3.1 7.4 7.5 9.5 4.4-2.1 7.5-5.2 7.5-9.5V6z"/><path d="m9 12 2 2 4-4"/>',
    war: '<path d="M5 21V4"/><path d="M5 5h12l-2.5 3.5L17 12H5"/><path d="m14 16 5-5M16 21l3-3"/>',
    chat: '<path d="M4 5h16v11H9l-5 4z"/><path d="M8 9h8M8 12h5"/>',
    db: '<ellipse cx="12" cy="6" rx="8" ry="3"/><path d="M4 6v6c0 1.7 3.6 3 8 3s8-1.3 8-3V6"/><path d="M4 12v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>',
    refresh: '<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/>',
    bell: '<path d="M6 17h12l-1.5-2.5V11a4.5 4.5 0 0 0-9 0v3.5z"/><path d="M10 20a2 2 0 0 0 4 0"/>',
    logout: '<path d="M10 4H5v16h5"/><path d="m15 8 4 4-4 4M19 12H9"/>',
    menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    download: '<path d="M12 3v12M7 10l5 5 5-5M4 19h16"/>',
    trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5"/>',
    check: '<path d="m5 12 4.5 4.5L19 7"/>',
    x: '<path d="m6 6 12 12M18 6 6 18"/>',
    edit: '<path d="M4 20h4l11-11-4-4L4 16z"/><path d="m14 6 4 4"/>',
    more: '<circle cx="5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="19" cy="12" r="1.3"/>',
    coin: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5v9M9.6 9.9c0-1.1 1-1.7 2.4-1.7s2.4.6 2.4 1.7-1 1.4-2.4 1.7-2.4.7-2.4 1.9 1 1.7 2.4 1.7 2.4-.6 2.4-1.7"/>',
    trophy: '<path d="M8 4h8v4a4 4 0 0 1-8 0z"/><path d="M8 6H5v2a3 3 0 0 0 3 3M16 6h3v2a3 3 0 0 1-3 3M12 12v4M8.5 20h7M10 20v-4h4v4"/>',
    activity: '<path d="M3 12h4l3-7 4 14 3-7h4"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3.5 2"/>',
    alert: '<path d="M12 4 2.5 20h19z"/><path d="M12 10v4M12 17h.01"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M18.4 5.6l-1.8 1.8M7.4 16.6l-1.8 1.8"/>',
    cloud: '<path d="M7 18h10a4 4 0 0 0 .5-8A6 6 0 0 0 6 9.5 4.3 4.3 0 0 0 7 18z"/>',
    user: '<circle cx="12" cy="8" r="3.5"/><path d="M5 20c.6-4 3.2-6 7-6s6.4 2 7 6"/>',
    zap: '<path d="M13 2 5 14h6l-1 8 9-13h-6z"/>',
    server: '<rect x="3" y="4" width="18" height="7" rx="2"/><rect x="3" y="13" width="18" height="7" rx="2"/><path d="M7 7.5h.01M7 16.5h.01"/>',
    copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
    eye: '<path d="M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6-10-6-10-6z"/><circle cx="12" cy="12" r="2.6"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
    photo: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9" r="1.6"/><path d="m4 18 5-5 3.5 3.5L16 13l4 4"/>',
    mega: '<path d="M4 10v4h3l8 4V6L7 10z"/><path d="M18 9a4 4 0 0 1 0 6M7 14l1.5 5h3L10 14"/>',
    news: '<path d="M4 5h16v14H4z"/><path d="M7 9h6M7 12h10M7 15h10"/><circle cx="9" cy="9" r=".6"/>',
    chevron: '<path d="m9 6 6 6-6 6"/>',
    save: '<path d="M5 3h12l3 3v15H5z"/><path d="M8 3v6h8V3M8 21v-7h8v7"/>'
  };
  function sprite() {
    return '<svg class="oc-sprite" aria-hidden="true"><defs>' +
      Object.keys(P).map(k => '<symbol id="oc-i-' + k + '" viewBox="0 0 24 24">' + P[k] + '</symbol>').join('') +
      '</defs></svg>';
  }
  function ic(n, cls) { return '<svg class="oc-ic ' + (cls || '') + '"><use href="#oc-i-' + n + '"/></svg>'; }

  /* ---------- ابزارها ---------- */
  function ago(ts) {
    if (!ts) return '—';
    const s = Math.max(0, Math.floor((Date.now() - ts) / 1000));
    if (s < 60) return 'همین الان';
    if (s < 3600) return fa(Math.floor(s / 60)) + ' دقیقه پیش';
    if (s < 86400) return fa(Math.floor(s / 3600)) + ' ساعت پیش';
    if (s < 2592000) return fa(Math.floor(s / 86400)) + ' روز پیش';
    return fa(new Date(ts).toLocaleDateString('fa-IR'));
  }
  function dateOf(ts) { return ts ? fa(new Date(ts).toLocaleDateString('fa-IR')) : '—'; }
  function coinOf(p) { return Number(((p && p.game && p.game.profile) || {}).coins) || 0; }
  function clanOf(p) { return D.clans.find(c => c.id === p.clanId) || null; }
  function playerById(id) { return D.players.find(p => p.id === id) || null; }
  function avatar(p, cls) {
    const ch = Z.characterById && Z.characterById(((p.game || {}).profile || {}).character || 'karimi');
    if (ch && ch.file) return '<img class="oc-avatar ' + (cls || '') + '" src="' + esc(ch.file) + '" alt="">';
    return '<span class="oc-avatar initial ' + (cls || '') + '">' + esc(String(p.username || '?').charAt(0).toUpperCase()) + '</span>';
  }
  function countdown(ts) {
    const left = Math.max(0, ts - Date.now());
    const h = Math.floor(left / 3600000), m = Math.floor((left % 3600000) / 60000), s = Math.floor((left % 60000) / 1000);
    return String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
  }

  /* ---------- API ---------- */
  function currentToken() {
    try { return localStorage.getItem(KEY) || ''; } catch (e) { return token; }
  }
  async function api(path, method, body) {
    const headers = { 'Content-Type': 'application/json' };
    token = currentToken();
    if (token) headers.Authorization = 'Bearer ' + token;
    const r = await fetch(path, {
      method: method || 'GET', headers,
      body: body ? JSON.stringify(body) : undefined,
      credentials: 'include',
      cache: 'no-store'
    });
    let j = {};
    try { j = await r.json(); } catch (e) { }
    if (r.status === 401) { sessionLost(); throw new Error('نشست منقضی شد. دوباره وارد شو.'); }
    if (!r.ok || !j.ok) throw new Error(j.error || ('HTTP ' + r.status));
    return j;
  }
  function sessionLost() {
    const now = Date.now();
    if (now - lastLost < 3000) return;
    lastLost = now;
    try { localStorage.removeItem(KEY); } catch (e) { }
    token = ''; me = null;
    if (Z.Online && Z.Online.dropSession) Z.Online.dropSession();
    close();
    document.body.classList.remove('owner-mode', 'owner-account');
    if (Z.Online && Z.Online.ping) Z.Online.ping();
  }

  function toast(msg, type) {
    if (!toasts) return;
    const el = document.createElement('div');
    el.className = 'oc-toast ' + (type || '');
    el.innerHTML = ic(type === 'bad' ? 'alert' : type === 'good' ? 'check' : 'info') + '<span>' + esc(msg) + '</span>';
    toasts.appendChild(el);
    setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 260); }, 3200);
  }

  /* ---------- ساخت پوسته ---------- */
  function build() {
    if (root) return;
    root = document.createElement('div');
    root.id = 'ownerConsole';
    root.hidden = true;
    root.setAttribute('role', 'region');
    root.setAttribute('aria-label', 'کنسول مدیریت');
    root.innerHTML = sprite() + `
      <aside class="oc-sidebar" id="ocSidebar">
        <div class="oc-brand">
          <span class="oc-brand-mark">${ic('cloud')}</span>
          <span class="oc-brand-text"><b class="oc-ltr">ZIRZAMIN</b><small class="oc-ltr">CLOUD CONSOLE</small></span>
        </div>
        <div class="oc-side-scroll">
          <div class="oc-nav-label">Workspace</div>
          <button class="oc-nav-item active" data-oc-view="overview">${ic('grid')}<span>نمای کلی</span></button>
          <button class="oc-nav-item" data-oc-view="players">${ic('users')}<span>بازیکنان</span><i class="oc-nav-count" id="ocNavPlayers">0</i></button>
          <button class="oc-nav-item" data-oc-view="clans">${ic('shield')}<span>قبیلهها</span><i class="oc-nav-count" id="ocNavClans">0</i></button>
          <button class="oc-nav-item" data-oc-view="wars">${ic('war')}<span>جنگها</span></button>
          <button class="oc-nav-item" data-oc-view="chat">${ic('chat')}<span>پیامها</span><i class="oc-nav-count" id="ocNavChat">0</i></button>
          <div class="oc-nav-label">Content</div>
          <button class="oc-nav-item" data-oc-view="skins">${ic('photo')}<span>اسکینها</span><i class="oc-nav-count" id="ocNavSkins">0</i></button>
          <button class="oc-nav-item" data-oc-view="banner">${ic('mega')}<span>بنر تبلیغاتی</span></button>
          <button class="oc-nav-item" data-oc-view="news">${ic('news')}<span>اخبار بازی</span><i class="oc-nav-count" id="ocNavNews">0</i></button>
          <div class="oc-nav-label">System</div>
          <button class="oc-nav-item" data-oc-view="backup">${ic('db')}<span>پشتیبان و سیستم</span></button>
        </div>
        <div class="oc-side-foot">
          <div class="oc-health"><span class="oc-pulse"></span><div><b>همهٔ سرویسها فعال</b><small class="oc-ltr">API · Storage · Realtime</small></div></div>
          <div class="oc-side-user" id="ocSideUser"></div>
        </div>
      </aside>
      <div class="oc-main">
        <header class="oc-topbar">
          <button class="oc-icon-btn oc-menu-btn" data-oc="menu" title="منو" aria-label="منو">${ic('menu')}</button>
          <div class="oc-crumb"><span class="oc-crumb-hide oc-ltr">Cloud Console</span>${ic('chevron', 'sm')}<b id="ocCrumb">نمای کلی</b></div>
          <div class="oc-topbar-spacer"></div>
          <label class="oc-search">${ic('search', 'sm')}<input id="ocGlobalSearch" placeholder="جستجوی بازیکن…" autocomplete="off"><kbd>/</kbd></label>
          <div class="oc-top-actions">
            <button class="oc-icon-btn" data-oc="refresh" title="تازهمسازی" aria-label="تازهمسازی">${ic('refresh')}</button>
            <button class="oc-icon-btn" data-oc="notifications" title="اعلانها" aria-label="اعلانها">${ic('bell')}</button>
          </div>
        </header>
        <main class="oc-content" id="ocContent"><div class="oc-content-inner" id="ocView"></div></main>
      </div>
      <div class="oc-scrim" id="ocScrim"></div>
      <aside class="oc-drawer" id="ocDrawer" aria-hidden="true"></aside>
      <div class="oc-modal-wrap" id="ocModalWrap"><div class="oc-modal" id="ocModal" role="dialog" aria-modal="true"></div></div>
      <div class="oc-toasts" id="ocToasts" aria-live="polite"></div>`;
    document.body.appendChild(root);

    viewEl = $('#ocView', root);
    drawer = $('#ocDrawer', root);
    scrim = $('#ocScrim', root);
    modalWrap = $('#ocModalWrap', root);
    toasts = $('#ocToasts', root);
    bind();
  }

  /* ---------- بارگذاری ---------- */
  async function load() {
    if (busy) return;
    busy = true;
    try {
      const [pl, cl, st, hi, wa, sk, ct] = await Promise.all([
        api('/api/owner/players'), api('/api/owner/clans'),
        api('/api/owner/stats'), api('/api/owner/history'), api('/api/war'),
        api('/api/owner/skins').catch(() => ({ skins: [] })),
        api('/api/content').catch(() => ({ banner: {}, news: [] }))
      ]);
      D.players = pl.players || [];
      D.clans = cl.clans || [];
      D.stats = st || {};
      D.history = hi.history || [];
      D.war = wa.war || null;
      D.warClans = (wa.clans || { A: null, B: null });
      D.skins = sk.skins || [];
      D.content = { banner: ct.banner || {}, news: ct.news || [] };
      try { const ch = await api('/api/owner/chat'); D.chat = ch.list || []; } catch (e) { }
      try { const m = await api('/api/me'); if (m.user) me = m.user; } catch (e) { }
      render();
    } catch (e) {
      toast(e.message || 'بارگذاری دادهها ناموفق بود.', 'bad');
    } finally { busy = false; }
  }

  /* ---------- رندر ---------- */
  const TITLES = {
    overview: 'نمای کلی', players: 'بازیکنان', clans: 'قبیلهها', wars: 'جنگها', chat: 'پیامها',
    skins: 'اسکینها', banner: 'بنر تبلیغاتی', news: 'اخبار بازی', backup: 'پشتیبان و سیستم'
  };
  function render() {
    if (!root || root.hidden) return;
    stopCountdown();
    const crumb = $('#ocCrumb', root);
    if (crumb) crumb.textContent = TITLES[view] || '';
    $$('.oc-nav-item', root).forEach(b => b.classList.toggle('active', b.dataset.ocView === view));
    const np = $('#ocNavPlayers', root), nc = $('#ocNavClans', root), nch = $('#ocNavChat', root);
    const nsk = $('#ocNavSkins', root), nnews = $('#ocNavNews', root);
    if (np) np.textContent = String(D.players.length);
    if (nc) nc.textContent = String(D.clans.length);
    if (nch) nch.textContent = String(D.chat.length);
    if (nsk) nsk.textContent = String(D.skins.length);
    if (nnews) nnews.textContent = String(D.content.news.length);
    const su = $('#ocSideUser', root);
    if (su) su.innerHTML = avatar({ username: (me && me.username) || 'owner', game: {} }) +
      '<div><b>' + esc((me && me.username) || 'owner') + '</b><small>Owner · Full access</small></div>' +
      '<button class="oc-icon-btn danger" data-oc="logout" title="خروج" aria-label="خروج">' + ic('logout') + '</button>';

    if (view === 'overview') viewEl.innerHTML = overviewHTML();
    else if (view === 'players') viewEl.innerHTML = playersHTML();
    else if (view === 'clans') viewEl.innerHTML = clansHTML();
    else if (view === 'wars') viewEl.innerHTML = warsHTML();
    else if (view === 'chat') viewEl.innerHTML = chatHTML();
    else if (view === 'skins') viewEl.innerHTML = skinsHTML();
    else if (view === 'banner') viewEl.innerHTML = promoHTML();
    else if (view === 'news') viewEl.innerHTML = newsHTML();
    else if (view === 'backup') viewEl.innerHTML = backupHTML();
    startCountdown();
  }
  function setView(v) {
    view = v;
    closeDrawer(); closeModal(); closeSidebar();
    $('#ocGlobalSearch', root).value = '';
    f.q = '';
    render();
    const c = $('#ocContent', root); if (c) c.scrollTop = 0;
  }

  function head(eyebrow, title, sub, actions) {
    return '<div class="oc-page-head"><div><div class="oc-eyebrow">' + esc(eyebrow) + '</div>' +
      '<h1>' + esc(title) + '</h1><p>' + esc(sub) + '</p></div>' +
      '<div class="oc-page-actions">' + (actions || '') + '</div></div>';
  }
  function kpi(label, value, foot, iconName, color, bars) {
    return '<div class="oc-kpi" style="--oc-kpi-color:' + color + '">' +
      '<div class="oc-kpi-top"><span class="oc-kpi-label">' + esc(label) + '</span><span class="oc-kpi-icon">' + ic(iconName) + '</span></div>' +
      '<div class="oc-kpi-value">' + value + '</div>' +
      '<div class="oc-kpi-foot"><span class="oc-kpi-tag">' + esc(foot.split('|')[0]) + '</span><span>' + esc(foot.split('|')[1] || '') + '</span>' +
      '<span class="oc-kpi-bars">' + (bars || [30, 55, 40, 72, 48, 88, 65]).map(h => '<i style="height:' + h + '%"></i>').join('') + '</span></div></div>';
  }

  /* ---------- نمای کلی ---------- */
  function overviewHTML() {
    const s = D.stats || {};
    const week = D.players.filter(p => p.createdAt && Date.now() - p.createdAt < 604800000).length;
    const w = D.war && D.war.status === 'active' ? D.war : null;
    const a = w ? (D.warClans && D.warClans.A) : null;
    const b = w ? (D.warClans && D.warClans.B) : null;
    const total = w ? ((w.scores.A || 0) + (w.scores.B || 0)) || 1 : 1;
    const aPct = w ? Math.round(((w.scores.A || 0) / total) * 100) : 50;
    const recent = D.players.slice().sort((x, y) => (y.lastSeen || 0) - (x.lastSeen || 0)).slice(0, 5);

    return head('Workspace / Overview', 'نمای کلی', 'وضعیت لحظهای پلتفرم و دسترسی سریع به ابزارهای مدیریتی.',
      '<button class="oc-btn" data-oc="refresh">' + ic('refresh') + 'تازهمسازی</button>' +
      '<button class="oc-btn primary" data-oc="create-account">' + ic('plus') + 'حسابใหม่</button>') +
      '<div class="oc-kpis">' +
        kpi('بازیکنان', num(D.players.length), '+' + fa(week) + '|در ۷ روز اخیر', 'users', '#6d7cff') +
        kpi('قبیلهها', num(D.clans.length), fa(D.history.length) + '|جنگ ثبت شده', 'shield', '#22d3ee', [20, 45, 35, 60, 42, 70, 55]) +
        kpi('نشستهای فعال', num(s.sessions || 0), 'زنده|اتصالهای باز', 'activity', '#34d399', [15, 30, 25, 50, 40, 58, 72]) +
        kpi('پیامها', num(D.chat.length), 'چت|همگانی و قبیله', 'chat', '#a78bfa', [10, 25, 40, 30, 55, 48, 80]) +
      '</div>' +
      '<div class="oc-grid two">' +
        '<div class="oc-stack">' +
          '<section class="oc-card"><div class="oc-card-head"><div><div class="oc-card-title">' + ic('users') + 'بازیکنان اخیر</div><div class="oc-card-sub">آخرین افرادی که وارد بازی شدهاند</div></div>' +
            '<button class="oc-btn sm ghost" data-oc="go-view" data-view="players">همهٔ بازیکنان ' + ic('chevron', 'sm') + '</button></div>' +
            '<div class="oc-card-body tight"><div class="oc-table-wrap"><table class="oc-table"><thead><tr><th>بازیکن</th><th>وضعیت</th><th>جام</th><th>سکه</th><th>آخرین ورود</th></tr></thead><tbody>' +
            (recent.length ? recent.map(p => '<tr><td data-label="بازیکن"><div class="oc-person">' + avatar(p) + '<div><b>' + esc(p.username) + '</b><small>' + esc(p.id.slice(0, 8)) + '…</small></div></div></td>' +
              '<td data-label="وضعیت">' + (p.banned ? '<span class="oc-badge danger">مسدود</span>' : '<span class="oc-badge success">فعال</span>') + '</td>' +
              '<td data-label="جام" class="num">' + num(p.trophies) + '</td><td data-label="سکه" class="num">' + num(coinOf(p)) + '</td>' +
              '<td data-label="آخرین ورود">' + ago(p.lastSeen) + '</td></tr>').join('') :
              '<tr><td colspan="5"><div class="oc-empty">' + ic('users') + '<b>بازیکنی وجود ندارد</b>اولین حساب را بساز.</div></td></tr>') +
            '</tbody></table></div></div></section>' +
          '<section class="oc-card"><div class="oc-card-head"><div><div class="oc-card-title">' + ic('zap') + 'دسترسی سریع</div><div class="oc-card-sub">عملیات پرکاربرد مدیریتی</div></div></div>' +
            '<div class="oc-card-body"><div class="oc-quick">' +
              '<button class="oc-quick-item" data-oc="create-account"><span class="oc-quick-icon">' + ic('plus') + '</span><span><b>ساخت حساب</b><small>بازیکن جدید</small></span></button>' +
              '<button class="oc-quick-item" data-oc="go-view" data-view="wars"><span class="oc-quick-icon">' + ic('war') + '</span><span><b>مدیریت جنگ</b><small>آغاز یا پایان</small></span></button>' +
              '<button class="oc-quick-item" data-oc="export"><span class="oc-quick-icon">' + ic('download') + '</span><span><b>پشتیبانگیری</b><small>خروجی JSON</small></span></button>' +
              '<button class="oc-quick-item" data-oc="go-view" data-view="players"><span class="oc-quick-icon">' + ic('users') + '</span><span><b>مدیریت بازیکنان</b><small>ویرایش و بن</small></span></button>' +
            '</div></div></section>' +
        '</div>' +
        '<div class="oc-stack">' +
          '<section class="oc-card"><div class="oc-card-head"><div><div class="oc-card-title">' + ic('war') + 'جنگ فعلی</div><div class="oc-card-sub">' + (w ? 'در حال برگزاری' : 'هیچ جنگ فعالی نیست') + '</div></div>' +
            (w ? '<span class="oc-badge warn">Live</span>' : '') + '</div><div class="oc-card-body">' +
            (w ? '<div class="oc-war">' +
                '<div class="oc-war-side a">' + clanAvatar(a) + '<b>' + esc(a ? a.name : '?') + '</b><small>' + esc(a ? a.tag : '') + '</small><strong>' + num(w.scores.A) + '</strong></div>' +
                '<div class="oc-war-mid"><span>زمان باقی</span><b data-countdown="' + w.endsAt + '">' + countdown(w.endsAt) + '</b><small>' + ic('activity', 'sm') + '</small></div>' +
                '<div class="oc-war-side b">' + clanAvatar(b) + '<b>' + esc(b ? b.name : '?') + '</b><small>' + esc(b ? b.tag : '') + '</small><strong>' + num(w.scores.B) + '</strong></div>' +
              '</div><div class="oc-progress"><i class="a" style="width:' + aPct + '%"></i><i class="b" style="width:' + (100 - aPct) + '%"></i></div>' +
              '<div style="margin-top:14px"><button class="oc-btn sm wide" data-oc="go-view" data-view="wars">جزئیات و پایان جنگ</button></div>' :
              '<div class="oc-empty">' + ic('war') + '<b>جنگی در جریان نیست</b>از بخش جنگها میتوانی جنگ جدیدی آغاز کنی.' +
              '<div style="margin-top:12px"><button class="oc-btn sm primary" data-oc="go-view" data-view="wars">آغاز جنگ</button></div></div>') +
            '</div></section>' +
          '<section class="oc-card"><div class="oc-card-head"><div><div class="oc-card-title">' + ic('server') + 'وضعیت سیستم</div><div class="oc-card-sub">زیرساخت و ذخیرهسازی</div></div></div>' +
            '<div class="oc-card-body"><div class="oc-kv"><span>API</span><b class="oc-badge success">Operational</b></div>' +
            '<div class="oc-kv"><span>ذخیرهسازی</span><b class="oc-ltr">' + esc(s.dataDir || 'data/') + '</b></div>' +
            '<div class="oc-kv"><span>نسخهٔ پروتکل</span><b class="oc-ltr">v1.0</b></div>' +
            '<div class="oc-kv"><span>ثبتنام عمومی</span><b class="oc-badge danger">بسته</b></div>' +
            '<div class="oc-kv"><span>مالک</span><b class="oc-ltr">' + esc((me && me.username) || 'owner') + '</b></div>' +
            '</div></section>' +
        '</div>' +
      '</div>';
  }
  function clanAvatar(c) {
    if (!c) return '<span class="oc-avatar initial">' + ic('shield') + '</span>';
    return '<span class="oc-avatar initial">' + esc(String(c.tag || c.name || '?').charAt(0)) + '</span>';
  }

  /* ---------- بازیکنان ---------- */
  function filteredPlayers() {
    const q = f.q.trim().toLowerCase();
    let list = D.players.filter(p => {
      if (q && !String(p.username || '').toLowerCase().includes(q)) return false;
      if (f.status === 'banned' && !p.banned) return false;
      if (f.status === 'active' && p.banned) return false;
      if (f.status === 'owner' && p.role !== 'owner') return false;
      if (f.status === 'clan' && !p.clanId) return false;
      return true;
    });
    list.sort((a, b) => {
      if (f.sort === 'name') return String(a.username).localeCompare(String(b.username), 'fa');
      if (f.sort === 'coins') return coinOf(b) - coinOf(a);
      if (f.sort === 'wins') return (b.wins || 0) - (a.wins || 0);
      if (f.sort === 'trophies') return (b.trophies || 0) - (a.trophies || 0);
      return (b.lastSeen || 0) - (a.lastSeen || 0);
    });
    return list;
  }
  const FILTERS = [['all', 'همه'], ['active', 'فعال'], ['banned', 'مسدود'], ['clan', 'عضو قبیله'], ['owner', 'دستیار مالک']];
  function playersHTML() {
    const list = filteredPlayers();
    const counts = {
      all: D.players.length,
      active: D.players.filter(p => !p.banned).length,
      banned: D.players.filter(p => p.banned).length,
      clan: D.players.filter(p => p.clanId).length,
      owner: D.players.filter(p => p.role === 'owner').length
    };
    return head('Workspace / Players', 'بازیکنان', 'مدیریت حسابها، سطوح دسترسی و داراییهای بازیکنان.',
      '<button class="oc-btn" data-oc="export">' + ic('download') + 'پشتیبان</button>' +
      '<button class="oc-btn primary" data-oc="create-account">' + ic('plus') + 'ساخت حساب</button>') +
      '<section class="oc-card"><div class="oc-toolbar">' +
        '<div class="oc-search-inline">' + ic('search', 'sm') + '<input class="oc-input sm" id="ocPlayerSearch" value="' + esc(f.q) + '" placeholder="جستجو بر اساس نام کاربری…"></div>' +
        '<div class="oc-filter-chips">' + FILTERS.map(x => '<button class="oc-chip ' + (f.status === x[0] ? 'active' : '') + '" data-oc="filter" data-status="' + x[0] + '">' + x[1] + '<span class="oc-count">' + counts[x[0]] + '</span></button>').join('') + '</div>' +
        '<select class="oc-select sm" id="ocPlayerSort" style="width:auto;min-width:150px">' +
          [['lastSeen', 'مرتب: آخرین ورود'], ['trophies', 'مرتب: جامها'], ['coins', 'مرتب: سکهها'], ['wins', 'مرتب: پیروزیها'], ['name', 'مرتب: نام']]
            .map(x => '<option value="' + x[0] + '" ' + (f.sort === x[0] ? 'selected' : '') + '>' + x[1] + '</option>').join('') +
        '</select>' +
      '</div>' +
      '<div class="oc-bulkbar" id="ocBulkBar" ' + (selected.size ? '' : 'hidden') + '>' +
        '<span><b>' + selected.size + '</b> بازیکن انتخاب شد</span>' +
        '<input class="oc-input sm oc-ltr" id="ocBulkAmount" type="number" min="1" max="100000" value="' + esc(bulkAmount) + '" title="مقدار">' +
        '<button class="oc-btn sm" data-oc="bulk" data-action="grantCoins">+ سکه</button>' +
        '<button class="oc-btn sm" data-oc="bulk" data-action="grantTrophies">+ جام</button>' +
        '<button class="oc-btn sm" data-oc="bulk" data-action="grantWarScore">+ امتیاز جنگ</button>' +
        '<button class="oc-btn sm" data-oc="bulk" data-action="unban">آنبن گروهی</button>' +
        '<button class="oc-btn sm danger" data-oc="bulk" data-action="ban">بن گروهی</button>' +
        '<button class="oc-btn sm danger" data-oc="bulk" data-action="delete">حذف گروهی</button>' +
      '</div>' +
      '<div class="oc-card-body tight"><div class="oc-table-wrap"><table class="oc-table"><thead><tr>' +
        '<th class="check-col"><input class="oc-checkbox" type="checkbox" data-oc="select-all" ' + (list.length && list.every(p => selected.has(p.id)) ? 'checked' : '') + ' aria-label="انتخاب همه"></th>' +
        '<th>بازیکن</th><th>وضعیت</th><th>قبیله</th><th>جام</th><th>برد</th><th>سکه</th><th>آخرین ورود</th><th class="actions-col">عملیات</th>' +
      '</tr></thead><tbody>' + (list.length ? list.map(p => playerRow(p)).join('') :
        '<tr><td colspan="9"><div class="oc-empty">' + ic('search') + '<b>بازیکنی پیدا نشد</b>فیلترها یا جستجو را تغییر بده.</div></td></tr>') +
      '</tbody></table></div></div>' +
      '<div class="oc-foot-note"><span>نمایش ' + fa(list.length) + ' از ' + fa(D.players.length) + ' بازیکن</span><span class="oc-ltr">Owner console · v1.0</span></div>' +
      '</section>';
  }
  function playerRow(p) {
    const cl = clanOf(p);
    return '<tr data-id="' + esc(p.id) + '">' +
      '<td class="check-col" data-label="انتخاب"><input class="oc-checkbox oc-pick" type="checkbox" value="' + esc(p.id) + '" ' + (selected.has(p.id) ? 'checked' : '') + ' aria-label="انتخاب ' + esc(p.username) + '"></td>' +
      '<td data-label="بازیکن"><div class="oc-person">' + avatar(p) + '<div><b>' + esc(p.username) + '</b><small>' + esc(p.id.slice(0, 8)) + '…</small></div></div></td>' +
      '<td data-label="وضعیت">' + (p.banned ? '<span class="oc-badge danger">مسدود</span>' : '<span class="oc-badge success">فعال</span>') +
        (p.role === 'owner' ? ' <span class="oc-badge accent">دستیار</span>' : '') + '</td>' +
      '<td data-label="قبیله">' + (cl ? esc(cl.name) + ' <span class="oc-badge plain oc-ltr">' + esc(cl.tag) + '</span>' : '<span class="oc-faint">—</span>') + '</td>' +
      '<td data-label="جام" class="num">' + num(p.trophies) + '</td>' +
      '<td data-label="برد" class="num">' + num(p.wins) + '</td>' +
      '<td data-label="سکه" class="num">' + num(coinOf(p)) + '</td>' +
      '<td data-label="آخرین ورود">' + ago(p.lastSeen) + '</td>' +
      '<td class="actions-col" data-label="عملیات"><div class="oc-row-actions">' +
        '<button class="oc-icon-btn" data-oc="player-open" data-id="' + esc(p.id) + '" title="ویرایش" aria-label="ویرایش ' + esc(p.username) + '">' + ic('edit', 'sm') + '</button>' +
        '<button class="oc-icon-btn danger" data-oc="player-delete" data-id="' + esc(p.id) + '" title="حذف" aria-label="حذف ' + esc(p.username) + '">' + ic('trash', 'sm') + '</button>' +
      '</div></td></tr>';
  }

  /* ---------- قبیلهها ---------- */
  function clansHTML() {
    return head('Workspace / Clans', 'قبیلهها', 'ساختار قبیلها، رهبران و عملکرد آنها در جنگها.',
      '<button class="oc-btn" data-oc="go-view" data-view="wars">' + ic('war') + 'مدیریت جنگها</button>') +
      '<section class="oc-card"><div class="oc-card-head"><div><div class="oc-card-title">' + ic('shield') + 'همهٔ قبیلهها</div><div class="oc-card-sub">' + num(D.clans.length) + ' قبیلهٔ ثبت شده</div></div></div>' +
      '<div class="oc-card-body tight"><div class="oc-table-wrap"><table class="oc-table"><thead><tr><th>قبیله</th><th>علامت</th><th>رهبر</th><th>اعضا</th><th>جام</th><th>جنگها</th><th>ایجاد</th><th class="actions-col">عملیات</th></tr></thead><tbody>' +
      (D.clans.length ? D.clans.map(c => {
        const leader = playerById(c.leaderId);
        return '<tr data-id="' + esc(c.id) + '">' +
          '<td data-label="قبیله"><div class="oc-person">' + clanAvatar(c) + '<div><b>' + esc(c.name) + '</b><small>' + esc(c.id.slice(0, 8)) + '…</small></div></div></td>' +
          '<td data-label="علامت"><span class="oc-badge info plain oc-ltr">' + esc(c.tag) + '</span></td>' +
          '<td data-label="رهبر">' + (leader ? esc(leader.username) : '—') + '</td>' +
          '<td data-label="اعضا" class="num">' + num((c.members || []).length) + '</td>' +
          '<td data-label="جام" class="num">' + num(c.trophies) + '</td>' +
          '<td data-label="جنگها" class="num"><span style="color:var(--oc-green)">' + num(c.warWins) + '</span> / <span style="color:var(--oc-red)">' + num(c.warLosses) + '</span></td>' +
          '<td data-label="ایجاد">' + dateOf(c.createdAt) + '</td>' +
          '<td class="actions-col" data-label="عملیات"><div class="oc-row-actions"><button class="oc-icon-btn" data-oc="clan-edit" data-id="' + esc(c.id) + '" title="ویرایش" aria-label="ویرایش قبیله">' + ic('edit', 'sm') + '</button></div></td></tr>';
      }).join('') : '<tr><td colspan="8"><div class="oc-empty">' + ic('shield') + '<b>قبیلهای ثبت نشده است</b>قبیلها توسط بازیکنان ساخته میشوند.</div></td></tr>') +
      '</tbody></table></div></div></section>';
  }

  /* ---------- جنگها ---------- */
  function warsHTML() {
    const w = D.war && D.war.status === 'active' ? D.war : null;
    const a = w && D.warClans ? D.warClans.A : null;
    const b = w && D.warClans ? D.warClans.B : null;
    const total = w ? ((w.scores.A || 0) + (w.scores.B || 0)) || 1 : 1;
    const aPct = w ? Math.round(((w.scores.A || 0) / total) * 100) : 50;
    const clanOpts = D.clans.map(c => '<option value="' + esc(c.id) + '">' + esc(c.name) + ' (' + esc(c.tag) + ')</option>').join('');

    return head('Workspace / Wars', 'جنگ قبیلها', 'آغاز، نظارت و پایان جنگها و توزیع جوایز.',
      '<button class="oc-btn" data-oc="refresh">' + ic('refresh') + 'تازهمسازی</button>') +
      '<div class="oc-grid two"><section class="oc-card"><div class="oc-card-head"><div><div class="oc-card-title">' + ic('activity') + 'جنگ در جریان</div><div class="oc-card-sub">' + (w ? 'امتیازها زنده بهروز میشوند' : 'در حال حاضر جنگ فعالی وجود ندارد') + '</div></div>' +
        (w ? '<span class="oc-badge warn">Live</span>' : '<span class="oc-badge">Idle</span>') + '</div><div class="oc-card-body">' +
        (w ? '<div class="oc-war">' +
            '<div class="oc-war-side a">' + clanAvatar(a) + '<b>' + esc(a ? a.name : '?') + '</b><small>' + esc(a ? a.tag : '') + '</small><strong>' + num(w.scores.A) + '</strong></div>' +
            '<div class="oc-war-mid"><span>زمان باقی</span><b data-countdown="' + w.endsAt + '">' + countdown(w.endsAt) + '</b><small>ساعت:دقیقه:ثانیه</small></div>' +
            '<div class="oc-war-side b">' + clanAvatar(b) + '<b>' + esc(b ? b.name : '?') + '</b><small>' + esc(b ? b.tag : '') + '</small><strong>' + num(w.scores.B) + '</strong></div>' +
          '</div><div class="oc-progress"><i class="a" style="width:' + aPct + '%"></i><i class="b" style="width:' + (100 - aPct) + '%"></i></div>' +
          '<div class="oc-kv" style="margin-top:12px"><span>آغاز جنگ</span><b>' + dateOf(w.startsAt) + '</b></div>' +
          '<div class="oc-kv"><span>تعداد حملات</span><b class="oc-ltr">' + num((w.attacks || []).length) + '</b></div>' +
          '<button class="oc-btn danger wide" style="margin-top:14px" data-oc="war-end">' + ic('x') + 'پایان جنگ و پخش جوایز</button>' :
          '<div class="oc-empty">' + ic('war') + '<b>هیچ جنگ فعالی نیست</b>با فرم کنار، جنگ بعدی را آغاز کن.</div>') +
      '</div></section>' +
      '<section class="oc-card"><div class="oc-card-head"><div><div class="oc-card-title">' + ic('plus') + 'آغاز جنگ جدید</div><div class="oc-card-sub">انتخاب دو قبیله و مدت زمان</div></div></div>' +
      '<div class="oc-card-body"><div class="oc-form-grid">' +
        '<label class="oc-field full">قبیلهٔ A<select class="oc-select oc-ltr" id="ocWarA">' + clanOpts + '</select></label>' +
        '<label class="oc-field full">قبیلهٔ B<select class="oc-select oc-ltr" id="ocWarB">' + clanOpts + '</select></label>' +
        '<label class="oc-field full">مدت جنگ (ساعت)<input class="oc-input oc-ltr" id="ocWarHours" type="number" min="1" max="168" value="24"></label>' +
      '</div><button class="oc-btn primary wide" style="margin-top:14px" data-oc="war-start" ' + (D.clans.length < 2 ? 'disabled' : '') + '>' + ic('zap') + 'آغاز جنگ</button>' +
      (D.clans.length < 2 ? '<p class="oc-card-sub" style="margin-top:8px">حداقل دو قبیله لازم است.</p>' : '') +
      '</div></section></div>' +
      '<section class="oc-card" style="margin-top:16px"><div class="oc-card-head"><div><div class="oc-card-title">' + ic('clock') + 'تاریخ جنگها</div><div class="oc-card-sub">آخرین ' + num(D.history.length) + ' جنگ برگزار شده</div></div></div>' +
      '<div class="oc-card-body tight"><div class="oc-table-wrap"><table class="oc-table"><thead><tr><th>قبیلهٔ A</th><th>قبیلهٔ B</th><th>نتیجه</th><th>برنده</th><th>زمان</th></tr></thead><tbody>' +
      (D.history.length ? D.history.slice(0, 12).map(h => {
        const winner = h.winner ? (D.clans.find(c => c.id === h.winner) || {}).name : null;
        const ca = D.clans.find(c => c.id === h.clanA) || {};
        const cb = D.clans.find(c => c.id === h.clanB) || {};
        return '<tr><td data-label="قبیلهٔ A">' + esc(ca.name || h.clanA || '—') + '</td><td data-label="قبیلهٔ B">' + esc(cb.name || h.clanB || '—') + '</td>' +
          '<td data-label="نتیجه" class="num">' + num(h.scores && h.scores.A) + ' — ' + num(h.scores && h.scores.B) + '</td>' +
          '<td data-label="برنده">' + (winner ? '<span class="oc-badge success">' + esc(winner) + '</span>' : '<span class="oc-badge">مساوی</span>') + '</td>' +
          '<td data-label="زمان">' + dateOf(h.endedAt || h.startsAt) + '</td></tr>';
      }).join('') : '<tr><td colspan="5"><div class="oc-empty">' + ic('clock') + '<b>جنگی برگزار نشده است</b>پس از اولین جنگ، تاریخ آن در اینجا نمایش داده میشود.</div></td></tr>') +
      '</tbody></table></div></div></section>';
  }

  /* ---------- چت ---------- */
  function chatHTML() {
    return head('Workspace / Messages', 'پیامها', 'نظارت بر چت همگانی و قبیلهای و پاکسازی آن.',
      '<button class="oc-btn danger" data-oc="clear-chat">' + ic('trash') + 'پاک کردن همه</button>') +
      '<section class="oc-card"><div class="oc-card-head"><div><div class="oc-card-title">' + ic('chat') + 'آخرین پیامها</div><div class="oc-card-sub">' + num(D.chat.length) + ' پیام ذخیره شده</div></div></div>' +
      '<div class="oc-chat-list">' + (D.chat.length ? D.chat.slice().reverse().map(m =>
        '<div class="oc-msg ' + (m.role === 'owner' ? 'owner' : '') + '">' +
        '<span class="oc-avatar initial">' + esc(String(m.username || '?').charAt(0).toUpperCase()) + '</span>' +
        '<div class="oc-msg-body"><div class="oc-msg-meta"><b>' + esc(m.username) + '</b>' +
        (m.role === 'owner' ? '<span class="oc-badge accent">مالک</span>' : '') +
        (m.scope === 'clan' ? '<span class="oc-badge info">قبیله</span>' : '') +
        '<time>' + ago(m.at) + '</time></div><p>' + esc(m.text) + '</p></div></div>').join('') :
        '<div class="oc-empty">' + ic('chat') + '<b>پیامی وجود ندارد</b>پیامهای بازیکنان در اینجا نمایش داده میشوند.</div>') +
      '</div></section>';
  }

  /* ---------- اسکینها ---------- */
  function skinsHTML() {
    const builtin = (Z.CHARACTERS || []).filter(c => !c.__customSkin);
    const cost = id => num((Z.PORTRAIT_COSTS || {})[id] || 0);
    return head('Content / Skins', 'اسکینهای بازی', 'چهرههای جدید آپلود کن تا بازیکنان بتوانند آنها را بخرند و انتخاب کنند.',
      '<button class="oc-btn" data-oc="refresh">' + ic('refresh') + 'تازهمسازی</button>' +
      '<button class="oc-btn primary" data-oc="skin-upload">' + ic('plus') + 'آپلود اسکین</button>') +
      '<div class="oc-grid two">' +
        '<section class="oc-card"><div class="oc-card-head"><div><div class="oc-card-title">' + ic('photo') + 'اسکینهای آپلودشده</div>' +
          '<div class="oc-card-sub">' + num(D.skins.length) + ' چهرهٔ سفارشی — ذخیره در pics/</div></div></div>' +
          '<div class="oc-card-body"><div class="oc-skin-grid">' +
            (D.skins.length ? D.skins.map(s =>
              '<article class="oc-skin-card" style="--skin-accent:' + esc(s.accent || '#6d7cff') + '">' +
                '<img class="oc-skin-thumb" src="' + esc(s.file) + '" alt="' + esc(s.name) + '" loading="lazy">' +
                '<div class="oc-skin-body"><b>' + esc(s.name) + '</b>' +
                  '<span class="oc-skin-id">' + esc(s.id) + '</span>' +
                  '<span class="oc-skin-desc">' + esc(s.desc || 'بدون توضیحات') + '</span>' +
                  '<div class="oc-skin-meta"><span class="oc-skin-price">' + num(s.price) + ' سکه</span>' +
                    '<button class="oc-icon-btn danger" data-oc="skin-delete" data-id="' + esc(s.id) + '" title="حذف اسکین">' + ic('trash', 'sm') + '</button>' +
                  '</div></div></article>').join('') :
              '<div class="oc-empty">' + ic('photo') + '<b>هنوز اسکینی آپلود نشده</b>اولین چهرهٔ اختصاصی بازی را بساز.</div>') +
          '</div></div></section>' +
        '<section class="oc-card"><div class="oc-card-head"><div><div class="oc-card-title">' + ic('users') + 'چهرههای داخلی</div>' +
          '<div class="oc-card-sub">' + num(builtin.length) + ' چهرهٔ پیشفرض بازی</div></div></div>' +
          '<div class="oc-card-body"><div class="oc-skin-grid">' +
            builtin.map(c =>
              '<article class="oc-skin-card" style="--skin-accent:' + esc(c.accent || '#6d7cff') + '">' +
                '<img class="oc-skin-thumb" src="' + esc(c.file) + '" alt="' + esc(c.name) + '" loading="lazy">' +
                '<div class="oc-skin-body"><b>' + esc(c.name) + '</b><span class="oc-skin-id">' + esc(c.id) + '</span>' +
                  '<div class="oc-skin-meta"><span class="oc-skin-price">' + cost(c.id) + ' سکه</span>' +
                    '<span class="oc-badge success">داخلی</span></div></div></article>').join('') +
          '</div></div></section></div>';
  }

  function toneColor(t) {
    return { teal: '#22d3ee', amber: '#fbbf24', purple: '#a78bfa', red: '#fb7185' }[t] || '#6d7cff';
  }

  /* ---------- بنر تبلیغاتی ---------- */
  function promoHTML() {
    const b = D.content.banner || {};
    const tone = b.tone || 'blue';
    const tones = [['blue', 'آبی'], ['teal', 'فیروزهای'], ['amber', 'کهربایی'], ['purple', 'بنفش'], ['red', 'قرمز']];
    return head('Content / Promo', 'بنر شناور تبلیغاتی', 'پیامی شناور داخل منو و بازی — ریسپانسیو و قابل بستهشدن توسط بازیکن.',
      '') +
      '<div class="oc-grid two">' +
        '<section class="oc-card"><div class="oc-card-head"><div class="oc-card-title">' + ic('mega') + 'تنظیمات بنر</div></div>' +
          '<div class="oc-card-body"><div class="oc-form-card"><div class="oc-form-grid">' +
            '<label class="oc-field full">عنوان<input class="oc-input" id="ocBannerTitle" maxlength="70" value="' + esc(b.title || '') + '" placeholder="مثلاً فصل جدید آغاز شد"></label>' +
            '<label class="oc-field full">متن<input class="oc-input" id="ocBannerText" maxlength="180" value="' + esc(b.text || '') + '" placeholder="توضیح کوتاه تبلیغ"></label>' +
            '<label class="oc-field">دکمه<input class="oc-input" id="ocBannerCta" maxlength="30" value="' + esc(b.cta || '') + '" placeholder="اطلاعات بیشتر"></label>' +
            '<label class="oc-field">لینک<input class="oc-input oc-ltr" id="ocBannerHref" maxlength="180" value="' + esc(b.href || '#home') + '" placeholder="#modes"></label>' +
            '<label class="oc-field">رنگ<select class="oc-select" id="ocBannerTone">' +
              tones.map(x => '<option value="' + x[0] + '" ' + (tone === x[0] ? 'selected' : '') + '>' + x[1] + '</option>').join('') +
            '</select></label>' +
            '<label class="oc-field">نمایش<select class="oc-select" id="ocBannerEnabled">' +
              '<option value="1" ' + (b.enabled ? 'selected' : '') + '>فعال</option>' +
              '<option value="0" ' + (!b.enabled ? 'selected' : '') + '>غیرفعال</option></select></label>' +
          '</div>' +
          '<div class="oc-form-note">لینک داخلی با # شروع میشود، مثل <span class="oc-ltr">#modes</span> یا <span class="oc-ltr">#news</span>. لینک http(s) در تب جدید باز میشود.</div>' +
          '<div class="oc-form-actions"><button class="oc-btn primary" data-oc="banner-save">' + ic('save') + 'ذخیره بنر</button></div>' +
        '</div></div></section>' +
        '<section class="oc-card"><div class="oc-card-head"><div><div class="oc-card-title">' + ic('eye') + 'پیشنمایش</div>' +
          '<div class="oc-card-sub">' + (b.enabled ? 'بنر فعال است' : 'بنر غیرفعال است') + '</div></div></div>' +
          '<div class="oc-card-body"><div class="oc-banner-preview" style="--preview-accent:' + toneColor(tone) + '">' +
            '<small>PROMO BANNER</small><b>' + esc(b.title || 'عنوان بنر') + '</b>' +
            '<span>' + esc(b.text || 'متن تبلیغاتی اینجا نمایش داده میشود.') + '</span>' +
            '<em>' + esc(b.cta || 'اطلاعات بیشتر') + '</em></div>' +
            '<div class="oc-form-note" style="margin-top:12px">آخرین بهروزرسانی: ' + esc(ago(b.updatedAt)) + '</div>' +
        '</div></section></div>';
  }

  /* ---------- اخبار ---------- */
  function newsHTML() {
    return head('Content / News', 'اخبار بازی', 'اطلاعیهها و بهروزرسانیها را برای بازیکنان منتشر کن.',
      '<button class="oc-btn" data-oc="refresh">' + ic('refresh') + 'تازهمسازی</button>') +
      '<div class="oc-grid two">' +
        '<section class="oc-card"><div class="oc-card-head"><div class="oc-card-title">' + ic('plus') + 'خبر جدید</div></div>' +
          '<div class="oc-card-body"><div class="oc-form-card"><div class="oc-form-grid">' +
            '<label class="oc-field full">عنوان خبر<input class="oc-input" id="ocNewsTitle" maxlength="90" placeholder="مثلاً بهروزرسانی نسخهٔ ۱.۱"></label>' +
            '<label class="oc-field full">متن خبر<textarea class="oc-textarea" id="ocNewsText" rows="4" maxlength="700" placeholder="جزئیات بهروزرسانی را بنویس…"></textarea></label>' +
            '<label class="oc-field">برچسب<input class="oc-input" id="ocNewsTag" maxlength="24" value="اطلاعیه"></label>' +
          '</div><div class="oc-form-actions"><button class="oc-btn primary" data-oc="news-add">' + ic('plus') + 'انتشار خبر</button></div></div></div></section>' +
        '<section class="oc-card"><div class="oc-card-head"><div><div class="oc-card-title">' + ic('news') + 'اخبار منتشرشده</div>' +
          '<div class="oc-card-sub">' + num(D.content.news.length) + ' خبر — حداکثر ۵۰ خبر نگه داشته میشود</div></div></div>' +
          '<div class="oc-card-body"><div class="oc-news-list">' +
            (D.content.news.length ? D.content.news.map(n =>
              '<article class="oc-news-item"><div><div class="oc-news-item-head">' +
                '<span class="oc-news-tag">' + esc(n.tag || 'اطلاعیه') + '</span><b>' + esc(n.title) + '</b>' +
                '<time class="oc-news-time">' + esc(dateOf(n.createdAt)) + '</time></div>' +
                '<p>' + esc(n.text) + '</p></div>' +
                '<button class="oc-icon-btn danger" data-oc="news-delete" data-id="' + esc(n.id) + '" title="حذف خبر">' + ic('trash', 'sm') + '</button></article>').join('') :
              '<div class="oc-empty">' + ic('news') + '<b>خبری منتشر نشده</b>اولین اطلاعیه را بنویس.</div>') +
          '</div></div></section></div>';
  }

  /* ---------- پشتیبان ---------- */
  function backupHTML() {
    const s = D.stats || {};
    return head('System / Backup', 'پشتیبان و سیستم', 'خروجی کامل دادهها و وضعیت ذخیرهسازی پلتفرم.',
      '<button class="oc-btn primary" data-oc="export">' + ic('download') + 'دانلود پشتیبان</button>') +
      '<div class="oc-grid auto">' +
        '<section class="oc-card"><div class="oc-card-head"><div class="oc-card-title">' + ic('download') + 'خروجی کامل</div></div><div class="oc-card-body">' +
          '<p class="oc-card-sub">تمام حسابها، قبیلهها، جنگها، تاریخچه و پیامها در یک فایل JSON قابل بازگردانی ذخیره میشود.</p>' +
          '<button class="oc-btn primary wide" style="margin-top:14px" data-oc="export">' + ic('download') + 'ساخت فایل پشتیبان</button>' +
        '</div></section>' +
        '<section class="oc-card"><div class="oc-card-head"><div class="oc-card-title">' + ic('server') + 'اطلاعات سیستم</div></div><div class="oc-card-body">' +
          '<div class="oc-kv"><span>بازیکنان</span><b class="oc-ltr">' + num(D.players.length) + '</b></div>' +
          '<div class="oc-kv"><span>قبیلهها</span><b class="oc-ltr">' + num(D.clans.length) + '</b></div>' +
          '<div class="oc-kv"><span>نشستهای فعال</span><b class="oc-ltr">' + num(s.sessions || 0) + '</b></div>' +
          '<div class="oc-kv"><span>پیامها</span><b class="oc-ltr">' + num(D.chat.length) + '</b></div>' +
          '<div class="oc-kv"><span>مسیر داده</span><b class="oc-ltr">' + esc(s.dataDir || 'data/') + '</b></div>' +
          '<div class="oc-kv"><span>جنگ فعال</span><b>' + (s.activeWar ? '<span class="oc-badge warn">بله</span>' : '<span class="oc-badge">خیر</span>') + '</b></div>' +
        '</div></section>' +
        '<section class="oc-card"><div class="oc-card-head"><div class="oc-card-title" style="color:var(--oc-red)">' + ic('alert') + 'منطقهٔ خطر</div></div><div class="oc-card-body">' +
          '<div class="oc-danger-zone"><b>پاک کردن تمام پیامها</b><p class="oc-card-sub" style="margin:5px 0 12px">این عملیات غیرقابل بازگشت است. در صورت نیاز ابتدا پشتیبان بگیر.</p>' +
          '<button class="oc-btn danger wide" data-oc="clear-chat">' + ic('trash') + 'پاک کردن پیامها</button></div>' +
        '</div></section>' +
      '</div>';
  }

  /* ---------- شمارش معکوس ---------- */
  function startCountdown() {
    stopCountdown();
    if (!$('[data-countdown]', root)) return;
    warTimer = setInterval(() => {
      $$('[data-countdown]', root).forEach(el => { el.textContent = countdown(Number(el.dataset.countdown)); });
    }, 1000);
  }
  function stopCountdown() { if (warTimer) { clearInterval(warTimer); warTimer = null; } }

  /* ---------- دراوِر بازیکن ---------- */
  function openPlayer(id) {
    const p = playerById(id);
    if (!p) return;
    const g = p.game || {}, prof = g.profile || {};
    const clOpts = '<option value="">بدون قبیله</option>' + D.clans.map(c =>
      '<option value="' + esc(c.id) + '" ' + (p.clanId === c.id ? 'selected' : '') + '>' + esc(c.name) + '</option>').join('');
    drawer.innerHTML =
      '<div class="oc-drawer-head">' + avatar(p) + '<div><h2>' + esc(p.username) + '</h2>' +
        '<span class="oc-badge ' + (p.banned ? 'danger' : 'success') + '">' + (p.banned ? 'مسدود' : 'فعال') + '</span> ' +
        '<span class="oc-badge accent">' + (p.role === 'owner' ? 'دستیار مالک' : 'بازیکن') + '</span></div>' +
        '<button class="oc-icon-btn" data-oc="close-drawer" aria-label="بستن">' + ic('x') + '</button></div>' +
      '<div class="oc-drawer-body">' +
        '<div class="oc-kv"><span>شناسه</span><b class="oc-ltr">' + esc(p.id) + '</b></div>' +
        '<div class="oc-kv"><span>ایجاد حساب</span><b>' + dateOf(p.createdAt) + '</b></div>' +
        '<div class="oc-kv"><span>آخرین ورود</span><b>' + ago(p.lastSeen) + '</b></div>' +
        '<div class="oc-section-title">' + ic('edit', 'sm') + 'ویرایش حساب</div>' +
        '<div class="oc-form-grid">' +
          '<label class="oc-field full">نام کاربری<input class="oc-input oc-ltr" data-p="username" value="' + esc(p.username) + '"></label>' +
          '<label class="oc-field full">رمز عبور جدید<input class="oc-input oc-ltr" data-p="password" type="password" placeholder="برای تغییر رمز وارد کن" autocomplete="new-password"></label>' +
          '<label class="oc-field">نقش<select class="oc-select" data-p="role"><option value="player" ' + (p.role !== 'owner' ? 'selected' : '') + '>بازیکن</option><option value="owner" ' + (p.role === 'owner' ? 'selected' : '') + '>دستیار مالک</option></select></label>' +
          '<label class="oc-field">قبیله<select class="oc-select" data-p="clanId">' + clOpts + '</select></label>' +
          '<label class="oc-field">سکه<input class="oc-input oc-ltr" data-p="coins" type="number" min="0" value="' + num(coinOf(p)) + '"></label>' +
          '<label class="oc-field">جام<input class="oc-input oc-ltr" data-p="trophies" type="number" min="0" value="' + num(p.trophies) + '"></label>' +
          '<label class="oc-field">پیروزی<input class="oc-input oc-ltr" data-p="wins" type="number" min="0" value="' + num(p.wins) + '"></label>' +
          '<label class="oc-field">امتیاز جنگ<input class="oc-input oc-ltr" data-p="warScore" type="number" min="0" value="' + num(p.warScore) + '"></label>' +
        '</div>' +
        '<div class="oc-switch-row" style="margin-top:14px"><div><b>مسدود کردن حساب</b><small>دسترسی بازیکن و تمام نشستهای او لغو میشود</small></div>' +
          '<label class="oc-switch"><input type="checkbox" data-p="banned" ' + (p.banned ? 'checked' : '') + '><i></i></label></div>' +
        '<div class="oc-section-title">' + ic('db', 'sm') + 'ذخیرهٔ بازی (JSON)</div>' +
        '<textarea class="oc-textarea" id="ocJson" spellcheck="false" rows="9">' + esc(JSON.stringify(g, null, 2)) + '</textarea>' +
        '<button class="oc-btn sm wide" style="margin-top:8px" data-oc="json-save" data-id="' + esc(p.id) + '">' + ic('save', 'sm') + 'جایگزینی ذخیرهٔ JSON</button>' +
        '<div class="oc-section-title">' + ic('alert', 'sm') + 'منطقهٔ خطر</div>' +
        '<div class="oc-danger-zone"><b>حذف دائمی حساب</b><p class="oc-card-sub" style="margin:5px 0 12px">تمام دادههای بازیکن حذف میشود.</p>' +
          '<button class="oc-btn danger wide" data-oc="player-delete" data-id="' + esc(p.id) + '">' + ic('trash') + 'حذف بازیکن</button></div>' +
      '</div>' +
      '<div class="oc-drawer-foot"><button class="oc-btn primary wide" data-oc="player-save" data-id="' + esc(p.id) + '">' + ic('check') + 'ذخیرهٔ تغییرات</button>' +
        '<button class="oc-btn" data-oc="close-drawer">بستن</button></div>';
    drawer.classList.add('open');
    drawer.setAttribute('aria-hidden', 'false');
    openScrim('drawer');
  }
  function closeDrawer() {
    if (!drawer) return;
    drawer.classList.remove('open');
    drawer.setAttribute('aria-hidden', 'true');
    if (scrimMode === 'drawer') closeScrim();
  }
  function openScrim(mode) { scrimMode = mode; scrim.classList.add('show'); }
  function closeScrim() { scrimMode = null; scrim.classList.remove('show'); }
  function closeSidebar() {
    if (!$('#ocSidebar', root)) return;
    $('#ocSidebar', root).classList.remove('open');
    if (scrimMode === 'sidebar') closeScrim();
  }
  function toggleSidebar() {
    const s = $('#ocSidebar', root);
    const openIt = !s.classList.contains('open');
    s.classList.toggle('open', openIt);
    if (openIt) openScrim('sidebar'); else closeScrim();
  }

  /* ---------- مودالها ---------- */
  function openModal(html) { $('#ocModal', root).innerHTML = html; modalWrap.classList.add('show'); }
  function closeModal() { if (modalWrap) modalWrap.classList.remove('show'); pendingConfirm = null; }

  function confirmModal(title, text, onYes, yesLabel, danger) {
    pendingConfirm = onYes;
    openModal('<div class="oc-modal-icon">' + ic(danger ? 'alert' : 'info') + '</div><h3>' + esc(title) + '</h3><p>' + esc(text) + '</p>' +
      '<div class="oc-modal-foot"><button class="oc-btn" data-oc="modal-close">بیخیال</button>' +
      '<button class="oc-btn ' + (danger ? 'danger' : 'primary') + '" data-oc="confirm-yes">' + esc(yesLabel || 'بله، انجام بده') + '</button></div>');
  }
  function createAccountModal() {
    openModal('<div class="oc-card-title">' + ic('plus') + 'ساخت حساب بازیکن</div>' +
      '<p>حساب جدید توسط مالک ایجاد میشود؛ ثبتنام عمومی بسته است.</p>' +
      '<div class="oc-form-grid">' +
        '<label class="oc-field full">نام کاربری<input class="oc-input oc-ltr" id="ocNewUser" maxlength="24" placeholder="username"></label>' +
        '<label class="oc-field full">رمز عبور<input class="oc-input oc-ltr" id="ocNewPass" type="password" maxlength="64" placeholder="password"></label>' +
        '<label class="oc-field">سکهٔ آغازین<input class="oc-input oc-ltr" id="ocNewCoins" type="number" min="0" value="180"></label>' +
        '<label class="oc-field">نقش<select class="oc-select" id="ocNewRole"><option value="player">بازیکن</option><option value="owner">دستیار مالک</option></select></label>' +
      '</div><div class="oc-modal-foot"><button class="oc-btn" data-oc="modal-close">لغو</button>' +
      '<button class="oc-btn primary" data-oc="create-submit">' + ic('check') + 'ساخت حساب</button></div>');
    setTimeout(() => { const u = $('#ocNewUser', root); if (u) u.focus(); }, 50);
  }
  function clanModal(id) {
    const c = D.clans.find(x => x.id === id);
    if (!c) return;
    const members = (c.members || []).map(mid => playerById(mid)).filter(Boolean);
    openModal('<div class="oc-card-title">' + ic('shield') + 'ویرایش قبیله</div><p>' + esc(c.name) + '</p>' +
      '<div class="oc-form-grid">' +
        '<label class="oc-field full">نام قبیله<input class="oc-input" id="ocClanName" value="' + esc(c.name) + '" maxlength="30"></label>' +
        '<label class="oc-field">علامت<input class="oc-input oc-ltr" id="ocClanTag" value="' + esc(c.tag) + '" maxlength="8"></label>' +
        '<label class="oc-field">رهبر<select class="oc-select" id="ocClanLeader">' + members.map(m =>
          '<option value="' + esc(m.id) + '" ' + (m.id === c.leaderId ? 'selected' : '') + '>' + esc(m.username) + '</option>').join('') + '</select></label>' +
      '</div><div class="oc-modal-foot"><button class="oc-btn" data-oc="modal-close">لغو</button>' +
      '<button class="oc-btn primary" data-oc="clan-save" data-id="' + esc(c.id) + '">' + ic('check') + 'ذخیره</button></div>');
  }

  function skinUploadModal() {
    openModal('<div class="oc-card-title">' + ic('photo') + 'آپلود اسکین جدید</div>' +
      '<p>تصویر چهرهٔ بازمانده را انتخاب کن. حداکثر ۱.۲ مگابایت — JPG / PNG / GIF / WebP.</p>' +
      '<div class="oc-form-grid">' +
        '<label class="oc-field full">فایل تصویر<div class="oc-file-drop">' + ic('photo') +
          '<input class="oc-input" type="file" id="ocSkinFile" accept="image/jpeg,image/png,image/gif,image/webp"></div></label>' +
        '<label class="oc-field full">نام اسکین<input class="oc-input" id="ocSkinName" maxlength="30" placeholder="مثلاً سارا"></label>' +
        '<label class="oc-field">قیمت (سکه)<input class="oc-input oc-ltr" id="ocSkinPrice" type="number" min="0" max="100000" value="300"></label>' +
        '<label class="oc-field">رنگ<input class="oc-input oc-ltr" id="ocSkinAccent" type="color" value="#6d7cff"></label>' +
        '<label class="oc-field full">توضیحات<input class="oc-input" id="ocSkinDesc" maxlength="140" placeholder="یک جمله دربارهٔ این چهره"></label>' +
      '</div><div class="oc-modal-foot"><button class="oc-btn" data-oc="modal-close">لغو</button>' +
      '<button class="oc-btn primary" data-oc="skin-submit">' + ic('check') + 'آپلود اسکین</button></div>');
  }

  /* ---------- عملیات ---------- */
  function downloadBackup(data) {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'zirzamin-backup-' + new Date().toISOString().slice(0, 10) + '.json';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }
  async function logout() {
    try { await api('/api/logout', 'POST'); } catch (e) { }
    try { localStorage.removeItem(KEY); } catch (e) { }
    token = ''; me = null;
    close();
    document.body.classList.remove('owner-mode', 'owner-account');
    selected.clear();
    if (Z.Online && Z.Online.ping) Z.Online.ping();
    toast('از حساب مالک خارج شدی.', 'info');
  }

  function readFileAsDataURL(file) {
    return new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result || ''));
      r.onerror = () => reject(new Error('خواندن فایل ناموفق بود.'));
      r.readAsDataURL(file);
    });
  }

  async function onAction(act, el) {
    try {
      switch (act) {
        case 'menu': toggleSidebar(); break;
        case 'refresh': await load(); toast('دادهها تازهمسازی شد.', 'good'); break;
        case 'notifications':
          toast('جنگ ' + (D.war && D.war.status === 'active' ? 'فعال' : 'غیرفعال') + ' · ' + D.players.length + ' بازیکن · ' + D.clans.length + ' قبیله.', 'info');
          break;
        case 'go-view': setView(el.dataset.view); break;
        case 'create-account': createAccountModal(); break;
        case 'create-submit': {
          const username = ($('#ocNewUser', root) || {}).value || '';
          const password = ($('#ocNewPass', root) || {}).value || '';
          const coins = Number(($('#ocNewCoins', root) || {}).value || 180);
          const role = ($('#ocNewRole', root) || {}).value || 'player';
          await api('/api/owner/account/create', 'POST', { username, password, coins, role });
          closeModal(); await load(); toast('حساب ساخته شد.', 'good');
          break;
        }
        case 'export': {
          const r = await api('/api/owner/export');
          downloadBackup(r.export);
          toast('پشتیبان JSON دانلود شد.', 'good');
          break;
        }
        case 'clear-chat':
          confirmModal('پاک کردن تمام پیامها', 'تمام پیامهای چت همگانی و قبیلهها حذف میشود. این عملیات غیرقابل بازگشت است.', async () => {
            await api('/api/owner/chat', 'DELETE');
            await load(); toast('پیامها پاک شد.', 'good');
          }, 'پاک کن', true);
          break;
        case 'player-open': openPlayer(el.dataset.id); break;
        case 'close-drawer': closeDrawer(); break;
        case 'modal-close': closeModal(); break;
        case 'confirm-yes': {
          const fn = pendingConfirm; closeModal(); if (fn) await fn();
          break;
        }
        case 'player-save': {
          const id = el.dataset.id;
          const val = k => { const n = drawer.querySelector('[data-p="' + k + '"]'); return n ? n.value : ''; };
          const checked = k => { const n = drawer.querySelector('[data-p="' + k + '"]'); return !!(n && n.checked); };
          const patch = {
            username: val('username'),
            trophies: Number(val('trophies')) || 0,
            wins: Number(val('wins')) || 0,
            warScore: Number(val('warScore')) || 0,
            role: val('role') || 'player',
            clanId: val('clanId') || null,
            banned: checked('banned'),
            game: { profile: { coins: Number(val('coins')) || 0 } }
          };
          if (String(val('password')).trim()) patch.password = String(val('password'));
          await api('/api/owner/player/' + id, 'POST', { patch });
          await load(); openPlayer(id); toast('بازیکن بهروز شد.', 'good');
          break;
        }
        case 'json-save': {
          const id = el.dataset.id;
          let parsed;
          try { parsed = JSON.parse($('#ocJson', root).value); }
          catch (e) { toast('JSON نامعتبر است.', 'bad'); break; }
          await api('/api/owner/player/' + id, 'POST', { patch: { replaceGame: true, game: parsed } });
          await load(); openPlayer(id); toast('ذخیرهٔ بازیکن جایگزین شد.', 'good');
          break;
        }
        case 'player-delete': {
          const id = el.dataset.id;
          const p = playerById(id);
          confirmModal('حذف بازیکن', 'حساب «' + ((p && p.username) || id) + '» و تمام دادههای آن دائمی حذف میشود.', async () => {
            await api('/api/owner/player/' + id, 'DELETE');
            selected.delete(id); closeDrawer(); await load(); toast('بازیکن حذف شد.', 'good');
          }, 'حذف کن', true);
          break;
        }
        case 'bulk': {
          const ids = Array.from(selected);
          if (!ids.length) { toast('اول بازیکنهایی را انتخاب کن.', 'bad'); break; }
          const action = el.dataset.action;
          if (action === 'delete') {
            confirmModal('حذف گروهی بازیکنان', fa(ids.length) + ' حساب دائمی حذف میشود.', async () => {
              const r = await api('/api/owner/bulk', 'POST', { ids, action: 'delete' });
              selected.clear(); await load(); toast(fa(r.affected || ids.length) + ' بازیکن حذف شد.', 'good');
            }, 'حذف کن', true);
          } else {
            const r = await api('/api/owner/bulk', 'POST', { ids, action, amount: Number(bulkAmount) || 1000 });
            await load(); toast(fa(r.affected || ids.length) + ' بازیکن بهروز شد.', 'good');
          }
          break;
        }
        case 'clan-edit': clanModal(el.dataset.id); break;
        case 'clan-save': {
          const id = el.dataset.id;
          await api('/api/owner/clan/' + id, 'POST', {
            name: ($('#ocClanName', root) || {}).value || '',
            tag: ($('#ocClanTag', root) || {}).value || '',
            leaderId: ($('#ocClanLeader', root) || {}).value || ''
          });
          closeModal(); await load(); toast('قبیله بهروز شد.', 'good');
          break;
        }
        case 'war-start': {
          const clanA = ($('#ocWarA', root) || {}).value, clanB = ($('#ocWarB', root) || {}).value;
          const hours = Number(($('#ocWarHours', root) || {}).value || 24);
          if (!clanA || !clanB || clanA === clanB) { toast('دو قبیلهٔ متفاوت انتخاب کن.', 'bad'); break; }
          await api('/api/owner/war/start', 'POST', { clanA, clanB, hours });
          await load(); toast('جنگ آغاز شد.', 'good');
          break;
        }
        case 'war-end': {
          confirmModal('پایان جنگ', 'جنگ فعلی پایان مییابد و جوایز به اعضای قبیلها پخش میشود.', async () => {
            await api('/api/owner/war/end', 'POST');
            await load(); toast('جنگ پایان یافت. جوایز پخش شد.', 'good');
          }, 'پایان جنگ');
          break;
        }
        case 'skin-upload': skinUploadModal(); break;
        case 'skin-submit': {
          const input = $('#ocSkinFile', root);
          const file = input && input.files && input.files[0];
          if (!file) { toast('اول یک تصویر انتخاب کن.', 'bad'); break; }
          if (file.size > 1200 * 1024) { toast('حجم تصویر خیلی زیاد است (۱.۲ مگابایت).', 'bad'); break; }
          if (['image/jpeg', 'image/png', 'image/gif', 'image/webp'].indexOf(file.type) < 0) {
            toast('فرمت تصویر نامعتبر است.', 'bad'); break;
          }
          const name = ($('#ocSkinName', root) || {}).value || '';
          if (!String(name).trim()) { toast('نام اسکین لازم است.', 'bad'); break; }
          const dataUrl = await readFileAsDataURL(file);
          await api('/api/owner/skins', 'POST', {
            name, mime: file.type, data: dataUrl,
            price: Number(($('#ocSkinPrice', root) || {}).value || 0),
            accent: ($('#ocSkinAccent', root) || {}).value || '#6d7cff',
            desc: ($('#ocSkinDesc', root) || {}).value || ''
          });
          closeModal(); await load();
          if (Z.Content && Z.Content.refresh) Z.Content.refresh();
          toast('اسکین آپلود شد و به بازی اضافه شد.', 'good');
          break;
        }
        case 'skin-delete': {
          const id = el.dataset.id;
          confirmModal('حذف اسکین', 'این چهره و تصویر آن دائمی حذف میشود.', async () => {
            await api('/api/owner/skins/' + encodeURIComponent(id), 'DELETE');
            await load();
            if (Z.Content && Z.Content.refresh) Z.Content.refresh();
            toast('اسکین حذف شد.', 'good');
          }, 'حذف کن', true);
          break;
        }
        case 'banner-save': {
          const v = id => { const n = $('#' + id, root); return n ? n.value : ''; };
          await api('/api/owner/content/banner', 'POST', {
            title: v('ocBannerTitle'), text: v('ocBannerText'), cta: v('ocBannerCta'),
            href: v('ocBannerHref'), tone: v('ocBannerTone'), enabled: v('ocBannerEnabled') === '1'
          });
          await load();
          if (Z.Content && Z.Content.refresh) Z.Content.refresh();
          toast('بنر ذخیره شد.', 'good');
          break;
        }
        case 'news-add': {
          const v = id => { const n = $('#' + id, root); return n ? n.value : ''; };
          await api('/api/owner/content/news', 'POST', {
            title: v('ocNewsTitle'), text: v('ocNewsText'), tag: v('ocNewsTag')
          });
          await load();
          if (Z.Content && Z.Content.refresh) Z.Content.refresh();
          toast('خبر منتشر شد.', 'good');
          break;
        }
        case 'news-delete': {
          const id = el.dataset.id;
          confirmModal('حذف خبر', 'این خبر دائمی حذف میشود.', async () => {
            await api('/api/owner/content/news/' + encodeURIComponent(id), 'DELETE');
            await load();
            if (Z.Content && Z.Content.refresh) Z.Content.refresh();
            toast('خبر حذف شد.', 'good');
          }, 'حذف کن', true);
          break;
        }
        case 'logout': await logout(); break;
      }
    } catch (e) { toast(e.message || 'عملیات ناموفق بود.', 'bad'); }
  }

  /* ---------- اتصال رویدادها ---------- */
  function bind() {
    root.addEventListener('click', e => {
      if (e.target === scrim) {
        if (scrimMode === 'drawer') closeDrawer(); else closeSidebar();
        return;
      }
      if (e.target === modalWrap) { closeModal(); return; }
      const nv = e.target.closest('[data-oc-view]');
      if (nv) { setView(nv.dataset.ocView); return; }
      const act = e.target.closest('[data-oc]');
      if (act) {
        const a = act.dataset.oc;
        if (a === 'select-all') return;
        if (a === 'filter') {
          f.status = act.dataset.status; render(); return;
        }
        onAction(a, act);
        return;
      }
      const row = e.target.closest('.oc-table tbody tr[data-id]');
      if (row && view === 'players' && !e.target.closest('.oc-pick')) openPlayer(row.dataset.id);
    });
    root.addEventListener('change', e => {
      const t = e.target;
      if (t.classList && t.classList.contains('oc-pick')) {
        if (t.checked) selected.add(t.value); else selected.delete(t.value);
        const bar = $('#ocBulkBar', root);
        if (bar) bar.hidden = selected.size === 0;
        const cnt = $('#ocBulkBar b', root); if (cnt) cnt.textContent = String(selected.size);
      } else if (t.dataset && t.dataset.oc === 'select-all') {
        const list = filteredPlayers();
        list.forEach(p => { if (t.checked) selected.add(p.id); else selected.delete(p.id); });
        $$('.oc-pick', root).forEach(c => { c.checked = t.checked; });
        const bar = $('#ocBulkBar', root);
        if (bar) bar.hidden = selected.size === 0;
        const cnt = $('#ocBulkBar b', root); if (cnt) cnt.textContent = String(selected.size);
      } else if (t.id === 'ocPlayerSort') {
        f.sort = t.value; render();
      }
    });
    root.addEventListener('input', e => {
      const t = e.target;
      if (t.id === 'ocPlayerSearch') {
        f.q = t.value || '';
        const pos = t.selectionStart;
        render();
        const n = $('#ocPlayerSearch', root);
        if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (err) { } }
      } else if (t.id === 'ocGlobalSearch') {
        const v = t.value || '';
        if (v && view !== 'players') { view = 'players'; f.q = v; render(); }
        else if (view === 'players') {
          f.q = v;
          const pos = t.selectionStart;
          render();
          const n = $('#ocGlobalSearch', root);
          if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (err) { } }
        }
      } else if (t.id === 'ocBulkAmount') {
        bulkAmount = t.value;
      }
    });
    document.addEventListener('keydown', e => {
      if (!root || root.hidden) return;
      if (e.key === '/') {
        const tag = (e.target.tagName || '').toLowerCase();
        if (tag !== 'input' && tag !== 'textarea' && tag !== 'select') {
          e.preventDefault();
          const s = $('#ocGlobalSearch', root); if (s) s.focus();
        }
      }
      if (e.key === 'Escape') {
        e.preventDefault(); e.stopImmediatePropagation();
        if (modalWrap.classList.contains('show')) closeModal();
        else if (drawer.classList.contains('open')) closeDrawer();
        else closeSidebar();
      }
    }, true);
  }

  /* ---------- API عمومی ---------- */
  function open() {
    if (isOpen()) return;
    build();
    root.hidden = false;
    document.body.classList.remove('login-gated');
    const gate = document.getElementById('loginGate');
    if (gate) gate.hidden = true;
    document.body.classList.add('owner-console-open', 'owner-mode', 'owner-account');
    if (!D.players.length) load(); else render();
  }
  function close() {
    document.body.classList.remove('owner-console-open');
    if (!root || root.hidden) return;
    root.hidden = true;
    closeDrawer(); closeModal(); closeSidebar(); stopCountdown();
  }
  function isOpen() { return !!(root && !root.hidden); }

  Z.OwnerConsole = { open, close, isOpen, render: load, setView };
})(window.ZZ);
