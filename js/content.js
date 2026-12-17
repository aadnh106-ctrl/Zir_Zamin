/* =========================================================
   ZIRZAMIN — CONTENT BRIDGE
   اسکینهای آپلودشده، بنر شناور تبلیغاتی و اخبار بازی
   ========================================================= */
(function (Z) {
  'use strict';
  if (!Z || !Z.U) return;

  const $ = (s, r) => (r || document).querySelector(s);
  const esc = s => Z.U.escapeHTML(s);
  const fa = s => Z.U.fa(s);
  const DISMISS_KEY = 'zirzamin.promo.dismissed';

  let banner = null;
  let news = [];
  let skins = [];
  let ready = false;

  function dateOf(ts) {
    if (!ts) return '';
    try { return fa(new Date(ts).toLocaleDateString('fa-IR', { day: 'numeric', month: 'short' })); }
    catch (e) { return ''; }
  }

  /* ---------- اسکینها وارد لیست چهرهها میشوند ---------- */
  function mergeSkins(list) {
    skins = Array.isArray(list) ? list : [];
    if (!Array.isArray(Z.CHARACTERS) || !Z.PORTRAIT_COSTS) return;
    for (let i = Z.CHARACTERS.length - 1; i >= 0; i--) {
      if (Z.CHARACTERS[i].__customSkin) Z.CHARACTERS.splice(i, 1);
    }
    skins.forEach(s => {
      if (!s || !s.id || Z.CHARACTERS.some(c => c.id === s.id)) return;
      Z.CHARACTERS.push({
        id: s.id, name: s.name, file: s.file,
        accent: s.accent || '#6d7cff',
        desc: s.desc || 'اسکین اختصاصی که مالک بازی اضافه کرده است.',
        perk: {
          id: 'none', name: 'بدون قابلیت', icon: 'info',
          desc: 'چهرهٔ تزئینی است و قابلیت ویژهای ندارد.', effects: {}
        },
        __customSkin: true
      });
      Z.PORTRAIT_COSTS[s.id] = Number(s.price) || 0;
    });
  }

  /* ---------- ساخت المانهای ثابت ---------- */
  function buildChrome() {
    const app = $('#app');
    if (app && !$('#promoBanner')) {
      const el = document.createElement('div');
      el.id = 'promoBanner';
      el.className = 'promo-banner';
      el.hidden = true;
      el.innerHTML =
        '<button class="promo-close" id="promoClose" aria-label="بستن تبلیغ">' +
          '<svg class="ic"><use href="#i-close"/></svg></button>' +
        '<span class="promo-kicker" id="promoKicker">پیشنهاد ویژه</span>' +
        '<div class="promo-main"><b class="promo-title" id="promoTitle"></b>' +
        '<span class="promo-text" id="promoText"></span></div>' +
        '<button class="btn primary sm promo-cta" id="promoCta"></button>';
      app.appendChild(el);
    }

    const side = $('.side-nav');
    if (side && !side.querySelector('[data-view="news"]')) {
      const b = document.createElement('button');
      b.className = 'nav-btn';
      b.dataset.view = 'news';
      b.innerHTML = '<svg class="ic"><use href="#i-bell"/></svg><span>اخبار بازی</span>';
      side.appendChild(b);
    }
    const mobile = $('.mobile-nav');
    if (mobile && !mobile.querySelector('[data-view="news"]')) {
      const b = document.createElement('button');
      b.className = 'mnav';
      b.dataset.view = 'news';
      b.innerHTML = '<svg class="ic"><use href="#i-bell"/></svg><span>اخبار</span>';
      mobile.appendChild(b);
    }
    const views = $('#views');
    if (views && !views.querySelector('[data-view-panel="news"]')) {
      const sec = document.createElement('section');
      sec.className = 'view';
      sec.id = 'view-news';
      sec.dataset.viewPanel = 'news';
      sec.innerHTML = '<div class="news-wrap" id="newsContent"></div>';
      views.appendChild(sec);
    }
  }

  /* ---------- بنر شناور ---------- */
  function bannerSig() {
    return String((banner && (banner.updatedAt || (banner.title + '|' + banner.text))) || 'none');
  }
  function renderBanner() {
    const el = $('#promoBanner');
    if (!el) return;
    if (!banner || !banner.enabled || !(banner.title || banner.text)) { el.hidden = true; return; }
    let dismissed = '';
    try { dismissed = localStorage.getItem(DISMISS_KEY) || ''; } catch (e) { }
    if (dismissed === bannerSig()) { el.hidden = true; return; }

    el.className = 'promo-banner tone-' + esc(banner.tone || 'blue');
    const title = $('#promoTitle'), text = $('#promoText'), cta = $('#promoCta');
    if (title) title.textContent = banner.title || '';
    if (text) text.textContent = banner.text || '';
    if (cta) {
      if (banner.cta) { cta.hidden = false; cta.textContent = banner.cta; }
      else cta.hidden = true;
    }
    el.hidden = false;
  }

  function followBanner() {
    const href = String((banner && banner.href) || '#home');
    if (href.charAt(0) === '#') {
      const view = href.slice(1);
      if (Z.UI && Z.UI.navigate && document.querySelector('[data-view-panel="' + view + '"]')) {
        Z.UI.navigate(view);
      }
    } else if (/^https?:\/\//i.test(href)) {
      window.open(href, '_blank', 'noopener,noreferrer');
    } else if (href.charAt(0) === '/') {
      window.location.assign(href);
    }
  }

  /* ---------- اخبار ---------- */
  function renderNews() {
    const wrap = $('#newsContent');
    if (!wrap) return;
    if (!news.length) {
      wrap.innerHTML =
        '<div class="news-head"><span class="kicker">Game Feed</span>' +
        '<h1>اخبار بازی</h1><p>تازهترین اطلاعیهها و بهروزرسانیها اینجا نمایش داده میشود.</p></div>' +
        '<div class="panel news-empty"><svg class="ic"><use href="#i-bell"/></svg>' +
        '<h3>هنوز خبری منتشر نشده</h3><p>وقتی مالک بازی خبری بگذارد، اینجا میبینیاش.</p></div>';
      return;
    }
    wrap.innerHTML =
      '<div class="news-head"><span class="kicker">Game Feed</span>' +
      '<h1>اخبار بازی</h1><p>' + fa(news.length) + ' خبر منتشر شده — آخرین بهروزرسانی ' +
      esc(dateOf(news[0].createdAt)) + '.</p></div>' +
      '<div class="news-grid">' + news.map((n, i) =>
        '<article class="news-card ' + (i === 0 ? 'news-lead' : '') + '">' +
          '<div class="news-card-top"><span class="news-tag">' + esc(n.tag || 'اطلاعیه') + '</span>' +
          '<time>' + esc(dateOf(n.createdAt)) + '</time></div>' +
          '<h2>' + esc(n.title) + '</h2><p>' + esc(n.text) + '</p>' +
          (i === 0 ? '<span class="news-pin">جدیدترین</span>' : '') +
        '</article>').join('') + '</div>';
  }

  /* ---------- بارگذاری از سرور ---------- */
  async function refresh() {
    try {
      const [sr, cr] = await Promise.all([
        fetch('/api/skins', { cache: 'no-store' }),
        fetch('/api/content', { cache: 'no-store' })
      ]);
      const sk = await sr.json().catch(() => ({}));
      const ct = await cr.json().catch(() => ({}));
      if (sk && sk.ok) mergeSkins(sk.list);
      if (ct && ct.ok) {
        banner = ct.banner || null;
        news = Array.isArray(ct.news) ? ct.news : [];
        renderBanner();
        renderNews();
      }
      if (ready && Z.UI) {
        if (Z.UI.refreshChrome) Z.UI.refreshChrome();
        if (Z.UI.refreshCurrent) Z.UI.refreshCurrent();
      }
    } catch (e) { /* در حالت آفلاین بازی بدون محتوای جدید کار میکند */ }
  }

  function init() {
    buildChrome();
    ready = true;
    const close = $('#promoClose');
    if (close) close.addEventListener('click', () => {
      const el = $('#promoBanner');
      if (el) el.hidden = true;
      try { localStorage.setItem(DISMISS_KEY, bannerSig()); } catch (e) { }
    });
    const cta = $('#promoCta');
    if (cta) cta.addEventListener('click', followBanner);
    refresh();
  }

  Z.Content = { init, refresh, mergeSkins, renderBanner, renderNews };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})(window.ZZ);
