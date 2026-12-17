/* =========================================================
   زیر زمین — لایهٔ آنلاین (ذخیره در فایل JSON روی host، بدون دیتابیس)
   اگر سرور در دسترس نباشد، بازی بهصورت کاملاً آفلاین کار میکند.
   ========================================================= */
'use strict';
(function (Z) {
  const KEY = 'zirzamin.online.token';
  let token = '';
  try { token = localStorage.getItem(KEY) || ''; } catch (e) { }
  let me = null;
  let available = false;
  let tab = 'account';
  let panel = null;
  let gate = null;
  let applying = false;
  let saveTimer = null;
  let lastSaveAt = 0;
  let chatTimer = null;
  let chatScope = 'global';
  let ownerSearch = '';
  let ownerFilter = 'all';
  let ownerSort = 'trophies';

  const esc = Z.U.escapeHTML;
  const fa = Z.U.fa;
  const $ = id => document.getElementById(id);

  async function api(path, method = 'GET', body) {
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = 'Bearer ' + token;
    const r = await fetch(path, {
      method, headers,
      body: body ? JSON.stringify(body) : undefined,
      credentials: 'include',
      cache: 'no-store'
    });
    let j = {};
    try { j = await r.json(); } catch (e) { }
    if (!r.ok || !j.ok) throw new Error(j.error || ('HTTP ' + r.status));
    return j;
  }

  function toast(msg, type) {
    if (Z.UI && Z.UI.toast) Z.UI.toast({ msg, type: type || 'info', dur: 3200 });
  }

  function loggedIn() { return !!me; }
  function isOwner() { return !!(me && me.role === 'owner'); }
  function faDate(ts) {
    if (!ts) return '—';
    const d = new Date(ts);
    return fa(d.getFullYear() + '/' + String(d.getMonth() + 1).padStart(2, '0') + '/' + String(d.getDate()).padStart(2, '0'));
  }
  function timeLabel(ts) {
    const s = Math.max(0, Math.floor((Date.now() - ts) / 1000));
    if (s < 60) return 'همین الان';
    if (s < 3600) return fa(Math.floor(s / 60)) + ' دقیقه پیش';
    if (s < 86400) return fa(Math.floor(s / 3600)) + ' ساعت پیش';
    return faDate(ts);
  }

  /* ---------- اعمال دادهٔ سرور در بازی ---------- */
  function applyGame(game) {
    if (!game || typeof game !== 'object') return;
    applying = true;
    try {
      if (Z.mergeGameState) Z.mergeGameState(game);
      else {
        const d = Z.data;
        for (const k of Object.keys(d)) delete d[k];
        Object.assign(d, game);
      }
      if (Z.ensureDaily) Z.ensureDaily();
      if (Z.applySettings) Z.applySettings();
    } finally { applying = false; }
    if (Z.persist) Z.persist();
    if (Z.UI) {
      Z.UI.refreshChrome();
      if (Z.UI.refreshCurrent) Z.UI.refreshCurrent();
      else Z.UI.render('home');
    }
  }
  Z.applyRemoteGame = applyGame;

  /* ---------- ذخیرهٔ بازی درhost ---------- */
  async function saveNow(force) {
    if (!available || !token || !me || isOwner() || applying) return false;
    if (!force && Date.now() - lastSaveAt < 800) return false;
    lastSaveAt = Date.now();
    try {
      await api('/api/save', 'POST', { game: Z.data });
      return true;
    } catch (e) { return false; }
  }
  function queueSave() {
    if (!available || !token || !me || isOwner() || applying) return;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => saveNow(true), 1200);
  }
  Z.cloudSave = saveNow;

  /* ---------- حمله در جنگ قبیلهها ---------- */
  async function maybeAttack(info) {
    if (!available || !token || !me || !me.clanId || isOwner()) return;
    try {
      const m = await api('/api/me');
      if (m.user) me = m.user;
      if (!me.clanId) return;
      const w = await api('/api/war');
      const war = w.war;
      if (!war || war.status !== 'active' || (war.clanA !== me.clanId && war.clanB !== me.clanId)) return;
      const modePts = { story: 45, survival: 30, challenge: 55 };
      const diffPts = { easy: 1, normal: 1.4, nightmare: 2.1 };
      const diff = (Z.data.settings && Z.data.settings.difficulty) || 'normal';
      const pts = Math.round((modePts[info.mode] || 30) * (diffPts[diff] || 1));
      await api('/api/clan/war/attack', 'POST', { points: pts });
      toast('حمله به قبیلهٔ رقیب: +' + fa(pts) + ' امتیاز جنگ.', 'gold');
      refreshMe();
    } catch (e) { /* حملهٔ ناموفق مهم نیست */ }
  }

  async function refreshMe() {
    if (!token || !me) return;
    try {
      const m = await api('/api/me');
      if (m.user) me = m.user;
    } catch (e) { }
  }

  /* ---------- صفحهٔ ورود اجباری ---------- */
  function buildGate() {
    if (gate) return;
    gate = document.createElement('div');
    gate.id = 'loginGate';
    gate.className = 'overlay login-overlay';
    gate.hidden = true;
    gate.innerHTML = `
      <div class="login-card" role="dialog" aria-modal="true" aria-label="ورود به حساب">
        <div class="login-brand"><span class="login-mark">زز</span>
          <div><span class="kicker">زیر زمین — حساب آنلاین</span><h1>اول وارد حسابت شو</h1></div>
        </div>
        <p class="muted">همهٔ پیشرفتت در فایلهای JSON رویhost ذخیره میشود. ثبتنام عمومی بسته است؛ حسابها را مالک میسازد.</p>
        <form class="login-form" id="gateForm">
          <div class="form-row"><label>نام کاربری</label><input id="gateUser" autocomplete="username" maxlength="24" placeholder="نام کاربری"></div>
          <div class="form-row"><label>رمز عبور</label><input id="gatePass" type="password" autocomplete="current-password" maxlength="64" placeholder="رمز عبور"></div>
          <button class="btn primary wide" type="submit">ورود</button>
          <div class="online-msg" id="gateMsg"></div>
        </form>
        <button class="btn ghost wide offline-btn" id="offlineBtn" data-online="offline" hidden>ادامه بهصورت آفلاین</button>
      </div>`;
    document.body.appendChild(gate);
    gate.querySelector('#gateForm').addEventListener('submit', e => {
      e.preventDefault();
      doAuth('login', 'gate');
    });
  }
  function showGate(show) {
    if (!gate) return;
    gate.hidden = !show;
    document.body.classList.toggle('login-gated', !!show);
    if (show) {
      const u = $('gateUser');
      if (u) setTimeout(() => u.focus(), 60);
    }
  }

  /* ---------- پنل ---------- */
  function buildPanel() {
    if (panel) return;
    panel = document.createElement('div');
    panel.id = 'onlinePanel';
    panel.className = 'overlay online-overlay';
    panel.hidden = true;
    panel.innerHTML = `
      <div class="online-card" role="dialog" aria-modal="true" aria-label="حساب و قبیله">
        <div class="online-head">
          <div><span class="kicker" id="onlineKicker">حساب آنلاین</span><h2 id="onlineTitle">پیشرفتتو هر جا که باشی همراهت است</h2>
            <div class="owner-stats-strip" id="ownerStatsStrip" hidden></div></div>
          <button class="icon-btn online-close" data-online="close" title="بستن"><svg class="ic"><use href="#i-close"/></svg></button>
        </div>
        <div class="online-tabs">
          <button class="online-tab active" data-online-tab="account">حساب</button>
          <button class="online-tab" data-online-tab="clans">قبیلهها</button>
          <button class="online-tab" data-online-tab="war">جنگ قبیلها</button>
          <button class="online-tab" data-online-tab="chat">چت</button>
          <button class="online-tab" data-online-tab="top">برترینها</button>
          <button class="online-tab owner-only" data-online-tab="owner" hidden>پنل مالک</button>
        </div>
        <div class="online-body" id="onlineBody"></div>
      </div>`;
    document.body.appendChild(panel);
  }

  function addTopButton() {
    if ($('onlineBtn')) return;
    const bar = document.querySelector('.topbar-right');
    if (!bar) return;
    const b = document.createElement('button');
    b.id = 'onlineBtn';
    b.className = 'icon-btn online-btn';
    b.setAttribute('data-online', 'open');
    b.title = 'حساب، قبیله، چت و جنگ';
    b.innerHTML = `<svg class="ic"><use href="#i-crown"/></svg><span class="online-dot" id="onlineDot"></span>`;
    bar.insertBefore(b, bar.firstChild);
  }

  function open(t) {
    if (!me) { showGate(true); return; }
    if (isOwner() && Z.OwnerConsole && Z.OwnerConsole.open) { Z.OwnerConsole.open(); return; }
    buildPanel();
    if (isOwner()) tab = 'owner';
    else if (t) tab = t;
    panel.hidden = false;
    document.body.classList.toggle('owner-mode', isOwner());
    render();
  }
  function close() {
    if (isOwner()) { open('owner'); return; }
    if (panel) panel.hidden = true;
  }
  function enterOwnerConsole() {
    if (Z.OwnerConsole && Z.OwnerConsole.open) { Z.OwnerConsole.open(); return; }
    buildPanel();
    showGate(false);
    tab = 'owner';
    panel.hidden = false;
    document.body.classList.add('owner-mode', 'owner-account');
    render();
  }

  function stopChatPoll() {
    if (chatTimer) { clearInterval(chatTimer); chatTimer = null; }
  }
  function startChatPoll() {
    stopChatPoll();
    loadChat();
    chatTimer = setInterval(() => { if (panel && !panel.hidden && tab === 'chat') loadChat(); }, 3500);
  }

  function render() {
    if (!panel) return;
    const body = $('onlineBody');
    if (!body) return;
    const owner = isOwner();
    const ownerTab = panel.querySelector('[data-online-tab="owner"]');
    if (ownerTab) ownerTab.hidden = !owner;
    const ownerStrip = $('ownerStatsStrip');
    if (ownerStrip) ownerStrip.hidden = !owner;
    panel.querySelectorAll('.online-tab').forEach(el => {
      el.hidden = owner && el.dataset.onlineTab !== 'owner';
      el.classList.toggle('active', el.dataset.onlineTab === (owner ? 'owner' : tab));
    });
    const kicker = $('onlineKicker'), title = $('onlineTitle');
    if (kicker) kicker.textContent = owner ? 'کنسول مدیریت' : 'حساب آنلاین';
    if (title) title.textContent = owner ? 'همهٔ چیزها زیر نظر تو' : 'پیشرفتتو هر جا که باشی همراهت است';
    if (owner && tab !== 'owner') tab = 'owner';
    if (tab !== 'chat') stopChatPoll();
    if (tab === 'account') body.innerHTML = accountHTML();
    else if (tab === 'clans') body.innerHTML = clansHTML();
    else if (tab === 'war') body.innerHTML = warHTML();
    else if (tab === 'chat') { body.innerHTML = chatHTML(); startChatPoll(); }
    else if (tab === 'top') body.innerHTML = topHTML();
    else if (tab === 'owner') body.innerHTML = ownerHTML();
    if (tab === 'clans') loadClans();
    if (tab === 'war') loadWar();
    if (tab === 'top') loadTop();
    if (tab === 'owner') loadOwner();
  }

  function accountHTML() {
    if (!loggedIn()) {
      return `<div class="online-auth">
        <p class="muted">برای ذخیرهٔ پیشرفت رویhost وارد شو. ثبتنام عمومی بسته است؛ حسابها را مالک میسازد.</p>
        <div class="form-row"><label>نام کاربری</label><input id="panelUser" autocomplete="username" maxlength="24" placeholder="نام کاربری"></div>
        <div class="form-row"><label>رمز عبور</label><input id="panelPass" type="password" autocomplete="current-password" maxlength="64" placeholder="رمز عبور"></div>
        <div class="btn-row"><button class="btn primary" data-online="panel-login">ورود</button></div>
        <div class="online-msg" id="onMsg"></div>
      </div>`;
    }
    const p = (me && me.username) || '';
    const role = isOwner() ? '<span class="chip gold">مالک</span>' : '<span class="chip">بازیکن</span>';
    const ownerNote = isOwner() ? '<p class="muted small">حساب مالک فقط برای مدیریت است؛ بازی تو روی همین دستگاه ذخیره میشود.</p>' : '';
    return `<div class="online-account">
      <div class="online-user"><span class="online-avatar"><svg class="ic"><use href="#i-user"/></svg></span>
        <div><b>${esc(p)}</b><small>${role}</small></div></div>
      <div class="online-stat-grid">
        <div><span>جامها</span><b>${fa((me.trophies || 0))}</b></div>
        <div><span>پیروزیها</span><b>${fa((me.wins || 0))}</b></div>
        <div><span>امتیاز جنگ</span><b>${fa((me.warScore || 0))}</b></div>
        <div><span>قبیله</span><b>${me.clanId ? 'عضو' : '—'}</b></div>
      </div>
      <div class="btn-row">
        <button class="btn primary" data-online="sync">ذخیرهٔ الان</button>
        <button class="btn ghost" data-online="logout">خروج</button>
      </div>
      ${ownerNote}
      <p class="muted small">پیشرفتت (سکه، چهرههای خریداریشده، داستان و آمار) هر بار که بازی ذخیره شود در فایل JSON رویhost بهروز میشود و با ورود در دستگاه دیگری دوباره بارگذاری میشود.</p>
    </div>`;
  }

  let clansCache = [];
  function clansHTML() {
    if (!loggedIn()) return `<p class="muted">برای قبیله ساختن یا پیوستن، اول وارد شو.</p>`;
    return `
      <section class="clan-forge">
        <div class="clan-forge-head">
          <span class="kicker">پایگاه ساخت قبیله</span>
          <h3>قبیلهٔ خودت را بساز</h3>
          <p>نام و علامتی انتخاب کن که دشمن از دیدنش بترسد.</p>
        </div>
        <div class="clan-forge-body">
          <div class="clan-crest-preview" id="clanCrestPreview"><span>SHB</span><small>CLAN CREST</small></div>
          <div class="clan-forge-fields">
            <div class="form-row"><label>نام قبیله</label><input id="clanName" maxlength="30" placeholder="مثلاً شبگردان"></div>
            <div class="form-row"><label>علامت</label><input id="clanTag" maxlength="8" placeholder="مثلاً SHB"></div>
            <button class="btn primary" data-online="clan-create"><svg class="ic"><use href="#i-shield"/></svg>ساخت قبیله</button>
          </div>
        </div>
      </section>
      <div class="clan-section-head"><h3>قبیلههای فعال</h3><span>TOP CLANS</span></div>
      <div class="online-list clan-list" id="clanList"><span class="muted">در حال بارگذاری…</span></div>`;
  }
  async function loadClans() {
    const el = $('clanList');
    if (!el) return;
    try {
      const r = await api('/api/clans');
      clansCache = r.list || [];
      if (!clansCache.length) { el.innerHTML = '<p class="muted">هنوز قبیلهای نیست. اولین قبیله را بساز.</p>'; return; }
      el.innerHTML = clansCache.map((c, i) => {
        const mine = me && me.clanId === c.id;
        const tag = String(c.tag || '???').slice(0, 8).toUpperCase();
        const power = Math.min(100, 18 + (Number(c.trophies) || 0) / 120);
        return `<article class="clan-card ${mine ? 'mine' : ''}">
          <div class="clan-card-top">
            <span class="clan-rank">#${fa(i + 1)}</span>
            ${mine ? '<span class="clan-badge-mine">قبیلهٔ تو</span>' : ''}
          </div>
          <div class="clan-crest" style="--crest-hue:${(i * 57) % 360}"><b>${esc(tag)}</b><small>CLAN</small></div>
          <div class="clan-card-main">
            <h4>${esc(c.name)}</h4>
            <div class="clan-stats">
              <div><span>اعضا</span><b>${fa(c.members)}</b></div>
              <div><span>جامها</span><b>${fa(c.trophies)}</b></div>
              <div><span>پیروزی جنگ</span><b>${fa(c.warWins)}</b></div>
            </div>
            <div class="clan-meter"><i style="width:${power.toFixed(1)}%"></i></div>
            <button class="btn ${mine ? 'ghost' : 'primary'} sm clan-action" data-online="${mine ? 'clan-leave' : 'clan-join'}"${mine ? '' : ` data-id="${c.id}"`}>${mine ? 'ترک قبیله' : 'پیوستن به قبیله'}</button>
          </div>
        </article>`;
      }).join('');
    } catch (e) { el.innerHTML = '<p class="muted">نمیتوان قبیلهها را بارگذاری کرد.</p>'; }
  }

  function warHTML() { return `<div id="warBody"><span class="muted">در حال بارگذاری…</span></div>`; }
  async function loadWar() {
    const el = $('warBody');
    if (!el) return;
    try {
      const r = await api('/api/war');
      const w = r.war;
      if (!w) { el.innerHTML = '<p class="muted">در حال حاضر جنگی فعال نیست. مالک باید جنگی آغاز کند.</p>'; return; }
      const left = Math.max(0, w.endsAt - Date.now());
      const hh = Math.floor(left / 3600000), mm = Math.floor((left % 3600000) / 60000);
      const a = r.clans && r.clans.A, b = r.clans && r.clans.B;
      const mine = me && me.clanId;
      const inWar = mine && (w.clanA === mine || w.clanB === mine);
      el.innerHTML = `<div class="war-board clash-war">
        <div class="war-side ${w.clanA === mine ? 'mine' : ''}">
          <span class="war-crest">${a ? esc(String(a.tag || '?').slice(0, 6).toUpperCase()) : '?'}</span>
          <h3>${a ? esc(a.name) : '?'}</h3><b>${fa(w.scores.A)}</b><small>${a ? esc(a.tag) : ''}</small>
        </div>
        <div class="war-mid"><span>جنگ قبیلهها</span><b>${fa(hh)}:${String(mm).padStart(2, '0')}</b><small>زمان باقی</small></div>
        <div class="war-side ${w.clanB === mine ? 'mine' : ''}">
          <span class="war-crest">${b ? esc(String(b.tag || '?').slice(0, 6).toUpperCase()) : '?'}</span>
          <h3>${b ? esc(b.name) : '?'}</h3><b>${fa(w.scores.B)}</b><small>${b ? esc(b.tag) : ''}</small>
        </div>
      </div>
      <p class="muted">هر بار که برندهٔ یک بازی شوی، به قبیلهات امتیاز جنگ اضافه میشود. سختی کابوس امتیاز بیشتری دارد.</p>
      ${inWar ? '<div class="online-msg good">قبیلهٔ تو در جنگ است. بازی کن و امتیاز بگیر!</div>' : '<div class="online-msg">قبیلهٔ تو در این جنگ نیست.</div>'}`;
    } catch (e) { el.innerHTML = '<p class="muted">نمیتوان جنگ را بارگذاری کرد.</p>'; }
  }

  function topHTML() { return `<div class="online-list" id="topList"><span class="muted">در حال بارگذاری…</span></div>`; }
  async function loadTop() {
    const el = $('topList');
    if (!el) return;
    try {
      const r = await api('/api/leaderboard');
      const list = r.list || [];
      el.innerHTML = list.length ? list.map((p, i) => `<div class="online-row">
        <b>${i + 1}. ${esc(p.username)}</b><span>${fa(p.trophies)} جام • ${fa(p.wins)} برد ${p.clan ? '• ' + esc(p.clan) : ''}</span>
      </div>`).join('') : '<p class="muted">کسی هنوز بازی نکرده است.</p>';
    } catch (e) { el.innerHTML = '<p class="muted">خطا در بارگذاری.</p>'; }
  }

  /* ---------- چت ---------- */
  function chatHTML() {
    const canClan = !!(me && me.clanId) || isOwner();
    return `<div class="chat-wrap">
      <div class="chat-tabs">
        <button class="chat-tab ${chatScope === 'global' ? 'active' : ''}" data-online-chat="global">چت همگانی</button>
        <button class="chat-tab ${chatScope === 'clan' ? 'active' : ''}" data-online-chat="clan" ${canClan ? '' : 'disabled'}>چت قبیله</button>
      </div>
      <div class="chat-list" id="chatList"><span class="muted">در حال بارگذاری…</span></div>
      <div class="chat-compose">
        <input id="chatInput" maxlength="240" placeholder="پیامت را بنویس…">
        <button class="btn primary sm" data-online="chat-send">ارسال</button>
      </div>
      ${canClan ? '' : '<p class="muted small">برای چت قبیله باید عضو قبیلهای باشی.</p>'}
    </div>`;
  }
  async function loadChat() {
    const el = $('chatList');
    if (!el) return;
    try {
      const r = await api('/api/chat?scope=' + encodeURIComponent(chatScope) + '&limit=80');
      const list = r.list || [];
      if (!list.length) {
        el.innerHTML = '<p class="muted">هنوز پیامی نیست. اولین پیام را بفرست.</p>';
        return;
      }
      el.innerHTML = list.map(m => `<div class="chat-row ${m.role === 'owner' ? 'owner-chat' : ''}">
        <div class="chat-meta"><b>${esc(m.username)}</b>${m.role === 'owner' ? '<span class="chip gold">مالک</span>' : ''}<span>${timeLabel(m.at)}</span></div>
        <p>${esc(m.text)}</p>
      </div>`).join('');
      el.scrollTop = el.scrollHeight;
    } catch (e) {
      el.innerHTML = '<p class="muted">نمیتوان پیامها را بارگذاری کرد.</p>';
    }
  }

  /* ---------- پنل مالک ---------- */
  function ownerHTML() {
    return `<div class="owner-exit-row"><span class="muted">حساب مالک — فقط مدیریت</span><button class="btn ghost sm" data-online="logout">خروج</button></div>
    <div id="ownerBody"><span class="muted">در حال بارگذاری…</span></div>`;
  }
  async function loadOwner() {
    const el = $('ownerBody');
    if (!el) return;
    try {
      const [pl, cl, st, hi] = await Promise.all([
        api('/api/owner/players'), api('/api/owner/clans'), api('/api/owner/stats'), api('/api/owner/history')
      ]);
      const stats = st || {};
      const players = pl.players || [];
      const clansList = cl.clans || [];
      const clanOptions = clansList.map(c => `<option value="${c.id}">${esc(c.name)}</option>`).join('');
      const q = ownerSearch.trim().toLowerCase();
      const coinOf = p => Number(((p.game || {}).profile || {}).coins) || 0;
      let rowsData = players.filter(p => {
        if (q && !(p.username || '').toLowerCase().includes(q)) return false;
        if (ownerFilter === 'banned' && !p.banned) return false;
        if (ownerFilter === 'active' && p.banned) return false;
        if (ownerFilter === 'owner' && p.role !== 'owner') return false;
        if (ownerFilter === 'clan' && !p.clanId) return false;
        return true;
      });
      rowsData.sort((a, b) => {
        if (ownerSort === 'name') return String(a.username).localeCompare(String(b.username), 'fa');
        if (ownerSort === 'coins') return coinOf(b) - coinOf(a);
        if (ownerSort === 'wins') return (b.wins || 0) - (a.wins || 0);
        if (ownerSort === 'lastSeen') return (b.lastSeen || 0) - (a.lastSeen || 0);
        return (b.trophies || 0) - (a.trophies || 0);
      });
      const rows = rowsData.map(p => {
        const g = p.game || {};
        const prof = g.profile || {};
        const options = clansList.map(c => `<option value="${c.id}" ${p.clanId === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('');
        const avatarId = Z.characterById ? Z.characterById(prof.character || 'karimi') : null;
        return `<div class="owner-row" data-id="${esc(p.id)}" data-name="${esc(p.username)}" data-banned="${p.banned ? 'true' : 'false'}" data-role="${esc(p.role || 'player')}" data-clan="${p.clanId ? 'true' : 'false'}" data-trophies="${Number(p.trophies) || 0}" data-wins="${Number(p.wins) || 0}" data-coins="${coinOf(p)}" data-lastseen="${Number(p.lastSeen) || 0}">
          <div class="owner-main">
            <label class="owner-pick-wrap"><input class="owner-pick" type="checkbox" value="${esc(p.id)}" aria-label="انتخاب ${esc(p.username)}"></label>
            ${avatarId ? `<img class="owner-avatar" src="${avatarId.file}" alt="">` : '<span class="owner-avatar ghost-avatar">?</span>'}
            <div class="owner-ident"><b>${esc(p.username)}</b>
              ${p.banned ? '<span class="chip red">مسدود</span>' : '<span class="chip teal">فعال</span>'}
              ${p.role === 'owner' ? '<span class="chip gold">دستیار مالک</span>' : ''}
              <small>${fa(p.trophies)} جام • ${fa(p.wins)} برد • ${fa(p.warScore)} جنگ • ${p.clanId ? 'عضو قبیله' : 'بدون قبیله'} • ${p.lastSeen ? faDate(p.lastSeen) : '—'}</small>
            </div>
          </div>
          <div class="owner-grid">
            <label>سکه<input class="oe-field" data-k="coins" type="number" min="0" value="${Number(prof.coins) || 0}"></label>
            <label>جام<input class="oe-field" data-k="trophies" type="number" min="0" value="${Number(p.trophies) || 0}"></label>
            <label>برد<input class="oe-field" data-k="wins" type="number" min="0" value="${Number(p.wins) || 0}"></label>
            <label>امتیاز جنگ<input class="oe-field" data-k="warScore" type="number" min="0" value="${Number(p.warScore) || 0}"></label>
            <label>رمز عبور<input class="oe-field" data-k="password" type="password" placeholder="تغییر رمز"></label>
            <label>نقش<select class="oe-field" data-k="role">
              <option value="player" ${p.role !== 'owner' ? 'selected' : ''}>بازیکن</option>
              <option value="owner" ${p.role === 'owner' ? 'selected' : ''}>دستیار مالک</option>
            </select></label>
            <label>قبیله<select class="oe-field" data-k="clanId">
              <option value="">بدون قبیله</option>
              ${options}
            </select></label>
            <label class="oe-check"><input class="oe-field" data-k="banned" type="checkbox" ${p.banned ? 'checked' : ''}> مسدود</label>
          </div>
          <div class="btn-row">
            <button class="btn ghost sm" data-online="owner-save">ذخیره</button>
            <button class="btn ${p.banned ? 'ghost' : 'danger'} sm" data-online="owner-ban">${p.banned ? 'آنبن' : 'بن'}</button>
            <button class="btn danger sm" data-online="owner-delete">حذف</button>
          </div>
          <details class="owner-json"><summary>ویرایش کامل ذخیرهٔ بازی (JSON)</summary>
            <textarea class="oe-json" spellcheck="false" rows="8">${esc(JSON.stringify(g, null, 2))}</textarea>
            <div class="btn-row"><button class="btn ghost sm" data-online="owner-json-save">ذخیرهٔ JSON</button></div>
          </details>
        </div>`;
      }).join('');
      const bodyEl = panel && panel.querySelector('.online-body');
      const keep = {
        scroll: bodyEl ? bodyEl.scrollTop : 0,
        newUser: (($('newUser') || {}).value || ''),
        newPass: (($('newPass') || {}).value || ''),
        newCoins: (($('newCoins') || {}).value || ''),
        warA: (($('warA') || {}).value || ''),
        warB: (($('warB') || {}).value || ''),
        warHours: (($('warHours') || {}).value || ''),
        bulkAmount: (($('bulkAmount') || {}).value || ''),
        checked: Array.from(el.querySelectorAll('.owner-pick:checked')).map(c => c.value),
        openJson: Array.from(el.querySelectorAll('details.owner-json[open]')).map(d => {
          const row = d.closest('.owner-row');
          return row && row.dataset.id;
        }).filter(Boolean),
        detailsOpen: Array.from(el.querySelectorAll('details.owner-section')).map(d => d.open)
      };
      el.innerHTML = `<div class="online-stat-grid owner-stat-grid">
          <div><span>بازیکنان</span><b>${fa(stats.players || 0)}</b></div>
          <div><span>قبیلهها</span><b>${fa(stats.clans || 0)}</b></div>
          <div><span>پیامها</span><b>${fa(stats.chat || 0)}</b></div>
          <div><span>نشستها</span><b>${fa(stats.sessions || 0)}</b></div>
          <div><span>جنگ فعال</span><b>${stats.activeWar ? 'بله' : 'خیر'}</b></div>
        </div>
        <div class="owner-toolbar">
          <input id="ownerSearch" value="${esc(ownerSearch)}" placeholder="جستجوی بازیکن">
          <select id="ownerFilter" title="فیلتر">
            <option value="all" ${ownerFilter === 'all' ? 'selected' : ''}>همهٔ بازیکنان</option>
            <option value="active" ${ownerFilter === 'active' ? 'selected' : ''}>فعال</option>
            <option value="banned" ${ownerFilter === 'banned' ? 'selected' : ''}>مسدود</option>
            <option value="clan" ${ownerFilter === 'clan' ? 'selected' : ''}>عضو قبیله</option>
            <option value="owner" ${ownerFilter === 'owner' ? 'selected' : ''}>دستیار مالک</option>
          </select>
          <select id="ownerSort" title="مرتبسازی">
            <option value="trophies" ${ownerSort === 'trophies' ? 'selected' : ''}>مرتب: جامها</option>
            <option value="coins" ${ownerSort === 'coins' ? 'selected' : ''}>مرتب: سکهها</option>
            <option value="wins" ${ownerSort === 'wins' ? 'selected' : ''}>مرتب: پیروزیها</option>
            <option value="lastSeen" ${ownerSort === 'lastSeen' ? 'selected' : ''}>مرتب: آخرین ورود</option>
            <option value="name" ${ownerSort === 'name' ? 'selected' : ''}>مرتب: نام</option>
          </select>
          <button class="btn ghost sm" data-online="owner-export">${Z.UI && Z.UI.icon ? Z.UI.icon('sort') : ''} پشتیبان JSON</button>
          <button class="btn ghost sm" data-online="owner-refresh">${Z.UI && Z.UI.icon ? Z.UI.icon('refresh') : ''} تازهمسازی</button>
        </div>
        <div class="owner-bulk">
          <span>ابزار گروهی — <b id="bulkCount">۰</b> بازیکن انتخاب شد</span>
          <input id="bulkAmount" type="number" min="1" max="100000" value="1000" title="مقدار">
          <button class="btn ghost sm" data-online="bulk-grant">+ سکه</button>
          <button class="btn ghost sm" data-online="bulk-trophies">+ جام</button>
          <button class="btn ghost sm" data-online="bulk-war">+ جنگ</button>
          <button class="btn danger sm" data-online="bulk-ban">بن گروهی</button>
          <button class="btn ghost sm" data-online="bulk-unban">آنبن گروهی</button>
          <button class="btn danger sm" data-online="bulk-delete">حذف گروهی</button>
        </div>
        <details class="owner-section" open>
          <summary>ساخت حساب و جنگ</summary>
          <h3>ساخت حساب</h3>
          <div class="owner-create">
            <div class="form-row"><label>نام کاربری</label><input id="newUser" maxlength="24" placeholder="نام کاربری"></div>
            <div class="form-row"><label>رمز عبور</label><input id="newPass" maxlength="64" placeholder="رمز عبور"></div>
            <div class="form-row"><label>سکهٔ آغازین</label><input id="newCoins" type="number" min="0" value="180"></div>
            <button class="btn primary" data-online="owner-create">ساخت حساب</button>
          </div>
          <h3>جنگ جدید</h3>
          <div class="form-row"><label>قبیلهٔ A</label><select id="warA">${clanOptions}</select></div>
          <div class="form-row"><label>قبیلهٔ B</label><select id="warB">${clanOptions}</select></div>
          <div class="form-row"><label>مدت (ساعت)</label><input id="warHours" type="number" min="1" max="168" value="24"></div>
          <div class="btn-row">
            <button class="btn primary" data-online="war-start">آغاز جنگ</button>
            <button class="btn ghost" data-online="war-end">پایان جنگ</button>
          </div>
        </details>
        <h3>مدیریت بازیکنان</h3>
        <div class="online-list owner-list" id="ownerPlayers">${rows || '<p class="muted">بازیکنی پیدا نشد.</p>'}</div>
        <details class="owner-section">
          <summary>چت و تاریخ جنگها</summary>
          <div class="btn-row"><button class="btn ghost sm" data-online="owner-chat-clear">پاک کردن تمام پیامها</button></div>
          <div class="online-list">${(hi.history || []).slice(0, 8).map(h => `<div class="online-row"><b>${esc(h.clanA)} مقابل ${esc(h.clanB)}</b><span>${fa(h.scores.A)} - ${fa(h.scores.B)}</span></div>`).join('') || '<p class="muted">جنگی برگزار نشده است.</p>'}</div>
        </details>`;
      // Restore preserved state
      const setVal = (id, v) => { const n = $(id); if (n && v !== '' && v != null) n.value = v; };
      setVal('newUser', keep.newUser); setVal('newPass', keep.newPass); setVal('newCoins', keep.newCoins);
      setVal('warA', keep.warA); setVal('warB', keep.warB); setVal('warHours', keep.warHours); setVal('bulkAmount', keep.bulkAmount);
      if (keep.checked && keep.checked.length) {
        el.querySelectorAll('.owner-pick').forEach(ch => { if (keep.checked.includes(ch.value)) ch.checked = true; });
      }
      if (keep.openJson && keep.openJson.length) {
        keep.openJson.forEach(id => { const row = el.querySelector('.owner-row[data-id="'+CSS.escape(id)+'"]'); const d = row && row.querySelector('details.owner-json'); if (d) d.open = true; });
      }
      const secs = el.querySelectorAll('details.owner-section');
      if (keep.detailsOpen && keep.detailsOpen.length === secs.length) secs.forEach((d,i)=>{ d.open = !!keep.detailsOpen[i]; });
      applyOwnerFilters();
      if (bodyEl) bodyEl.scrollTop = keep.scroll;
      const cnt = $('bulkCount'); if (cnt) cnt.textContent = fa(selectedOwnerIds().length);
    } catch (e) {
      el.innerHTML = '<p class="muted">دسترسی مالک ناموفق بود. ' + esc(e.message) + '</p>';
    }
  }

  function sortOwnerRows() {
    const list = $('ownerPlayers');
    if (!list) return;
    const rows = Array.from(list.querySelectorAll('.owner-row'));
    if (!rows.length) return;
    rows.sort((a,b) => {
      if (ownerSort === 'name') return String(a.dataset.name||'').localeCompare(String(b.dataset.name||''), 'fa');
      if (ownerSort === 'coins') return (Number(b.dataset.coins)||0) - (Number(a.dataset.coins)||0);
      if (ownerSort === 'wins') return (Number(b.dataset.wins)||0) - (Number(a.dataset.wins)||0);
      if (ownerSort === 'lastSeen') return (Number(b.dataset.lastseen)||0) - (Number(a.dataset.lastseen)||0);
      return (Number(b.dataset.trophies)||0) - (Number(a.dataset.trophies)||0);
    });
    rows.forEach(r => list.appendChild(r));
  }

  function applyOwnerFilters() {
    const list = $('ownerPlayers');
    if (!list) return;
    const q = ownerSearch.trim().toLowerCase();
    let shown = 0;
    list.querySelectorAll('.owner-row').forEach(row => {
      const nameOk = !q || (row.dataset.name || '').toLowerCase().includes(q);
      const f = ownerFilter;
      const filterOk = f === 'all'
        || (f === 'banned' && row.dataset.banned === 'true')
        || (f === 'active' && row.dataset.banned !== 'true')
        || (f === 'clan' && row.dataset.clan === 'true')
        || (f === 'owner' && row.dataset.role === 'owner');
      row.hidden = !(nameOk && filterOk);
      if (!row.hidden) shown++;
    });
    const cnt = $('bulkCount');
    if (cnt) cnt.textContent = fa(shown);
  }

  function selectedOwnerIds() {
    return Array.from(document.querySelectorAll('.owner-pick:checked')).map(el => el.value);
  }

  /* ---------- اقدامات ---------- */
  function msg(text, good, where) {
    const el = (where === 'gate' ? $('gateMsg') : null) || $('onMsg') || document.querySelector('#onlineBody .online-msg');
    if (el) { el.textContent = text; el.className = 'online-msg ' + (good ? 'good' : 'bad'); }
    else toast(text, good ? 'good' : 'danger');
  }

  async function doAuth(kind, source) {
    const p = source === 'gate' ? 'gate' : 'panel';
    const u = ($(p + 'User') || {}).value || '';
    const pass = ($(p + 'Pass') || {}).value || '';
    if (!u || !pass) { msg('نام کاربری و رمز را وارد کن.', false, p); return; }
    try {
      const r = await api('/api/login', 'POST', { username: u, password: pass });
      token = r.token;
      available = true;
      try { localStorage.setItem(KEY, token); } catch (e) { }
      me = r.user;
      const m = await api('/api/me');
      if (m.user) me = m.user;
      if (me && me.role === 'player' && m.game) applyGame(m.game);
      if (isOwner() && Z.Engine && Z.Engine.isActive && Z.Engine.isActive()) Z.Engine.quitToMenu(false);
      if (isOwner()) {
        enterOwnerConsole();
        if (Z.UI) Z.UI.refreshChrome();
        toast('کنسول مدیریت باز شد. بازی با حساب مالک ممکن نیست.', 'info');
      } else {
        close();
        document.body.classList.remove('owner-mode', 'owner-account');
        if (Z.UI) Z.UI.refreshChrome();
        toast('خوش آمدی! رکوردهای قبلیت بارگذاری شد.', 'good');
      }
    } catch (e) { msg(e.message, false, p); }
  }

  function rowField(row, key) {
    return row && row.querySelector('[data-k="' + key + '"]');
  }

  async function onAction(act, el) {
    try {
      switch (act) {
        case 'open': open('account'); break;
        case 'close': close(); break;
        case 'offline': showGate(false); toast('حالت آفلاین؛ پیشرفت روی دستگاه ذخیره میشود.', 'info'); break;
        case 'gate-login': case 'panel-login': await doAuth('login', act === 'gate-login' ? 'gate' : 'panel'); break;
        case 'sync': {
          const okSave = await saveNow(true);
          msg(okSave ? 'بازی درhost ذخیره شد.' : 'ذخیره ناموفق بود.', okSave);
          break;
        }
        case 'logout': {
          try { await api('/api/logout', 'POST'); } catch (e) { }
          if (Z.OwnerConsole && Z.OwnerConsole.close) Z.OwnerConsole.close();
          dropSession();
          document.body.classList.remove('owner-mode', 'owner-account');
          if (panel) panel.hidden = true;
          tab = 'account'; render();
          showGate(available);
          toast('از حساب خارج شدی.', 'info');
          break;
        }
        case 'clan-create': {
          const name = ($('clanName') || {}).value || '';
          const tag = ($('clanTag') || {}).value || '';
          await api('/api/clan/create', 'POST', { name, tag });
          await refreshMe(); toast('قبیله ساخته شد.', 'good'); render();
          break;
        }
        case 'clan-join': {
          await api('/api/clan/join', 'POST', { clanId: el.dataset.id });
          await refreshMe(); toast('به قبیله پیوستی.', 'good'); render();
          break;
        }
        case 'clan-leave': {
          await api('/api/clan/leave', 'POST');
          await refreshMe(); toast('از قبیله خارج شدی.', 'info'); render();
          break;
        }
        case 'war-start': {
          const a = ($('warA') || {}).value, b = ($('warB') || {}).value;
          const hours = ($('warHours') || {}).value || 24;
          await api('/api/owner/war/start', 'POST', { clanA: a, clanB: b, hours: Number(hours) });
          toast('جنگ آغاز شد.', 'gold'); render();
          break;
        }
        case 'war-end': {
          await api('/api/owner/war/end', 'POST');
          toast('جنگ پایان یافت و جوایز پخش شد.', 'gold'); render();
          break;
        }
        case 'chat-send': {
          const input = $('chatInput');
          const text = input ? input.value.trim() : '';
          if (!text) { toast('پیام خالی است.', 'danger'); break; }
          await api('/api/chat', 'POST', { text, scope: chatScope });
          input.value = '';
          loadChat();
          break;
        }
        case 'owner-create': {
          const username = ($('newUser') || {}).value || '';
          const password = ($('newPass') || {}).value || '';
          const coins = ($('newCoins') || {}).value || 180;
          await api('/api/owner/account/create', 'POST', { username, password, coins: Number(coins) });
          toast('حساب ساخته شد.', 'good'); render();
          break;
        }
        case 'owner-save': {
          const row = el.closest('.owner-row');
          const id = row && row.dataset.id;
          if (!id) break;
          const num = k => Number((rowField(row, k) || {}).value || 0);
          const password = ((rowField(row, 'password') || {}).value || '').trim();
          const patch = {
            trophies: num('trophies'), wins: num('wins'), warScore: num('warScore'),
            role: (rowField(row, 'role') || {}).value || 'player',
            clanId: (rowField(row, 'clanId') || {}).value || null,
            banned: !!(rowField(row, 'banned') || {}).checked,
            game: { profile: { coins: num('coins') } }
          };
          if (password) patch.password = password;
          await api('/api/owner/player/' + id, 'POST', { patch });
          toast('بازیکن بهروز شد.', 'good'); render();
          break;
        }
        case 'owner-ban': {
          const row = el.closest('.owner-row');
          const id = row && row.dataset.id;
          if (!id) break;
          const banned = row.dataset.banned !== 'true';
          await api('/api/owner/player/' + id, 'POST', { patch: { banned } });
          toast(banned ? 'حساب مسدود شد.' : 'مسدودی برداشته شد.', banned ? 'danger' : 'good');
          render();
          break;
        }
        case 'owner-delete': {
          const row = el.closest('.owner-row');
          const id = row && row.dataset.id;
          if (!id) break;
          await api('/api/owner/player/' + id, 'DELETE');
          toast('بازیکن حذف شد.', 'info'); render();
          break;
        }
        case 'owner-json-save': {
          const row = el.closest('.owner-row');
          const id = row && row.dataset.id;
          const ta = row && row.querySelector('.oe-json');
          if (!id || !ta) break;
          let parsed;
          try { parsed = JSON.parse(ta.value); }
          catch (e) { toast('JSON نامعتبر است.', 'danger'); break; }
          await api('/api/owner/player/' + id, 'POST', { patch: { replaceGame: true, game: parsed } });
          toast('ذخیرهٔ بازیکن جایگزین شد.', 'good'); render();
          break;
        }
        case 'owner-export': {
          const r = await api('/api/owner/export');
          const blob = new Blob([JSON.stringify(r.export, null, 2)], { type: 'application/json' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = 'zirzamin-backup-' + new Date().toISOString().slice(0, 10) + '.json';
          document.body.appendChild(a); a.click(); a.remove();
          setTimeout(() => URL.revokeObjectURL(url), 1500);
          toast('پشتیبان کامل JSON دانلود شد.', 'good');
          break;
        }
        case 'owner-refresh': {
          render();
          toast('دادهها تازهمسازی شد.', 'info');
          break;
        }
        case 'bulk-grant': case 'bulk-trophies': case 'bulk-war': case 'bulk-ban': case 'bulk-unban': case 'bulk-delete': {
          const ids = selectedOwnerIds();
          if (!ids.length) { toast('اول بازیکنهایی را انتخاب کن.', 'danger'); break; }
          const map = {
            'bulk-grant': 'grantCoins', 'bulk-trophies': 'grantTrophies', 'bulk-war': 'grantWarScore',
            'bulk-ban': 'ban', 'bulk-unban': 'unban', 'bulk-delete': 'delete'
          };
          const amount = Number(($('bulkAmount') || {}).value || 1000);
          const r = await api('/api/owner/bulk', 'POST', { ids, action: map[act], amount });
          toast(fa(r.affected || ids.length) + ' بازیکن بهروز شد.', 'good');
          render();
          break;
        }
        case 'owner-chat-clear': {
          await api('/api/owner/chat', 'DELETE');
          toast('پیامها پاک شد.', 'info'); render();
          break;
        }
      }
    } catch (e) { msg(e.message, false); toast(e.message, 'danger'); }
  }

  function dropSession() {
    token = '';
    me = null;
    if (Z.OwnerConsole && Z.OwnerConsole.close) Z.OwnerConsole.close();
    try { localStorage.removeItem(KEY); } catch (e) { }
  }
  async function refreshSession() {
    if (!token) return;
    try {
      const m = await api('/api/me');
      me = m.user;
    } catch (e) { dropSession(); }
  }
  async function ping() {
    try {
      const r = await api('/api/status');
      available = true;
      const st = $('ownerStatsStrip');
      if (st && isOwner()) st.innerHTML = '<span>بازیکنان: ' + fa(r.players || 0) + '</span><span>قبیلهها: ' + fa(r.clans || 0) + '</span><span>جنگ فعال: ' + (r.activeWar ? 'بله' : 'خیر') + '</span><span>ثبتنام عمومی: بسته</span>';
      if (!r.user && token) dropSession();
      if (r.user) {
        if (token) {
          try {
            const m = await api('/api/me');
            me = m.user || me;
          } catch (e) { dropSession(); me = null; }
        } else me = null;
        if (isOwner() && Z.Engine && Z.Engine.isActive && Z.Engine.isActive()) Z.Engine.quitToMenu(false);
      } else me = null;
      if (isOwner()) {
        showGate(false);
        document.body.classList.add('owner-mode', 'owner-account');
        if (Z.OwnerConsole && Z.OwnerConsole.open) {
          Z.OwnerConsole.open();
          if (panel) panel.hidden = true;
        } else {
          if (!panel) enterOwnerConsole();
          else if (panel.hidden) { panel.hidden = false; render(); }
          else if (tab !== 'owner') { tab = 'owner'; render(); }
        }
      }
      const off = $('offlineBtn');
      if (off) off.hidden = true;
    } catch (e) {
      // No backend available (e.g. static deploy on Vercel) — run in offline mode.
      available = false;
      me = null;
      const off = $('offlineBtn');
      if (off) off.hidden = false;
      showGate(false);
      document.body.classList.toggle('owner-account', false);
      document.body.classList.toggle('owner-mode', false);
      const dot = $('onlineDot');
      if (dot) dot.className = 'online-dot off';
      addTopButton();
      return;
    }
    if (!isOwner()) showGate(!me);
    document.body.classList.toggle('owner-account', isOwner());
    document.body.classList.toggle('owner-mode', isOwner());
    const dot = $('onlineDot');
    if (dot) dot.className = 'online-dot ' + (available ? (me ? 'on' : 'ready') : 'off');
    addTopButton();
    if (panel && !panel.hidden) render();
  }

  function bind() {
    document.addEventListener('click', e => {
      const chatTab = e.target.closest('[data-online-chat]');
      if (chatTab && !chatTab.disabled) {
        e.preventDefault(); e.stopPropagation();
        chatScope = chatTab.dataset.onlineChat;
        render();
        return;
      }
      const t = e.target.closest('[data-online]');
      if (t) {
        e.preventDefault(); e.stopPropagation();
        onAction(t.dataset.online, t);
        return;
      }
      const tabEl = e.target.closest('[data-online-tab]');
      if (tabEl) {
        e.preventDefault(); e.stopPropagation();
        tab = isOwner() ? 'owner' : tabEl.dataset.onlineTab;
        render();
      }
    });
    document.addEventListener('input', e => {
      if (e.target && e.target.id === 'ownerSearch') {
        ownerSearch = e.target.value || '';
        applyOwnerFilters();
      }
      if (e.target && (e.target.id === 'ownerFilter' || e.target.id === 'ownerSort')) {
        if (e.target.id === 'ownerFilter') ownerFilter = e.target.value || 'all';
        else ownerSort = e.target.value || 'trophies';
        sortOwnerRows();
        applyOwnerFilters();
      }
      if (e.target && e.target.classList && e.target.classList.contains('owner-pick')) {
        const cnt = $('bulkCount');
        if (cnt) cnt.textContent = fa(selectedOwnerIds().length);
      }
      if (e.target && e.target.id === 'clanTag') {
        const crest = $('clanCrestPreview');
        const val = String(e.target.value || '').slice(0, 8).toUpperCase();
        if (crest) crest.querySelector('span').textContent = val || '???';
      }
    });
    document.addEventListener('keydown', e => {
      if (isOwner() && e.key === 'Escape' && !(Z.OwnerConsole && Z.OwnerConsole.isOpen())) { e.preventDefault(); e.stopImmediatePropagation(); return; }
      if (e.key === 'Escape' && panel && !panel.hidden) { close(); e.stopImmediatePropagation(); }
      if (e.key === 'Enter' && e.target && (e.target.id === 'chatInput')) {
        e.preventDefault();
        onAction('chat-send', e.target);
      }
    }, true);
    if (panel) panel.addEventListener('click', e => { if (e.target === panel && !isOwner()) close(); });
    Z.bus.on('persist', queueSave);
    Z.bus.on('engine-win', info => { saveNow(true); maybeAttack(info); });
    Z.bus.on('engine-death', () => saveNow(true));
  }

  function init() {
    addTopButton();
    buildPanel();
    buildGate();
    bind();
    refreshSession().then(ping);
    setInterval(ping, 30000);
  }

  Z.Online = { init, saveNow, applyGame, ping, isOwner, loggedIn, enterOwnerConsole, dropSession };
})(window.ZZ);
