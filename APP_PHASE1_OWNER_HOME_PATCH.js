/*
 * Al-Mutamayiz Al-Aseel — Phase 1 repair layer
 * Keeps the existing UI, Supabase schema, data, and product photos untouched.
 * Scope: cloud-only owner access, customer offline-order queue, dashboard data refresh, home assortment,
 * vertical category navigation, compact cards, and scroll-aware global bars.
 */
(function () {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const P1_OFFLINE_KEY = 'v45_offline_owner_active';
  const categoryOrder = ['falafel', 'potatoes', 'sandwiches', 'eggs', 'chips', 'variety', 'drinks'];
  const categoryWords = {
    falafel: /فلافل|طعمية|falafel|taamiya/i,
    potatoes: /بطاط|potato/i,
    sandwiches: /سندوتش|ساندويتش|سندويتش|sandwich/i,
    eggs: /بيض|egg/i,
    chips: /شيبس|شبس|شيب|chips|crisps/i,
    drinks: /شاي|شاهي|مشروب|عصير|ماء|tea|drink|juice|water/i,
  };

  function getCategory(item) {
    const name = String(item?.name || '');
    const category = String(item?.category || '');
    // A sandwich remains in its own section even when the legacy row says falafel.
    if (categoryWords.sandwiches.test(name)) return 'sandwiches';
    // Prefer the explicitly saved category for mixed dishes such as a falafel plate with chips.
    for (const id of categoryOrder) {
      if (categoryWords[id]?.test(category)) return id;
    }
    // Use the shared classifier only when the item has no recognizable saved category.
    try {
      const fromRecovery = window.v37Recovery?.categoryOf?.(item);
      if (fromRecovery && categoryOrder.includes(fromRecovery)) return fromRecovery;
    } catch (_) {}
    const text = name + ' ' + category;
    for (const id of categoryOrder) {
      if (categoryWords[id]?.test(text)) return id;
    }
    return 'variety';
  }

  function selectHomeAssortment(items) {
    const source = Array.isArray(items) ? items : [];
    const selected = [];
    for (const category of categoryOrder) {
      const matches = source.filter((item) => getCategory(item) === category);
      if (!matches.length) continue;
      const available = matches.filter((item) => item?.isUnavailable !== true && item?.available !== false);
      const pool = available.length ? available : matches;
      // Prefer one representative plate where the catalog has one, otherwise the first item.
      const plate = pool.find((item) => /صحن|طبق|plate/i.test(String(item?.name || '')));
      selected.push(plate || pool[0]);
    }
    return selected;
  }

  function renderHomeAssortment() {
    const grid = $('home-items-grid');
    if (!grid) return false;
    const cap=window.Capacitor;
    const nativeAndroid=!!(cap&&cap.isNativePlatform?.()&&cap.getPlatform?.()==='android');
    if(nativeAndroid){
      let consent=window.extra21HasConsent?.()===true||window.AseelStartupGate?.hasConsent?.()===true;
      if(!consent){
        try{const saved=JSON.parse(localStorage.getItem('almutamayiz_policy_consent_v21')||'null');consent=!!(saved&&saved.version==='44.0'&&saved.acceptedAt);}catch(_){}
      }
      const activeTab=document.querySelector('.tab-section.active[id^="tab-"]')?.id||'';
      const startup=window.__ASEEL_NATIVE_STARTUP_STABILITY__||null;
      const cloudRefreshActive=window.__ASEEL_NATIVE_CLOUD_REFRESH_ACTIVE__===true;
      const homeGate=window.__ASEEL_NATIVE_HOME_RENDER_DEFERRED__||null;
      // Phase 1 replaces the global home renderer after the native gate is installed.
      // Enforce the same first-online-refresh barrier here so the replacement cannot
      // decode all representative product photos during the protected launch window.
      // Offline customers still render the cached assortment immediately.
      const waitForOnlineRefresh=navigator.onLine!==false&&(
        startup?.quiet===true||
        cloudRefreshActive||
        homeGate?.reason!=='first-cloud-refresh-settled'
      );
      if(!consent||activeTab!=='tab-home'||waitForOnlineRefresh){
        window.__ASEEL_HOME_ASSORTMENT_DEFERRED__={
          consent,activeTab,at:Date.now(),
          reason:!consent?'consent-required':activeTab!=='tab-home'?'inactive-tab':
            cloudRefreshActive?'cloud-refresh-active':startup?.quiet?'startup-quiet-window':'waiting-for-first-cloud-refresh'
        };
        return false;
      }
    }
    const items = selectHomeAssortment(window.appItems || (typeof appItems !== 'undefined' ? appItems : []));
    const renderer = window.renderProductCards || window.renderProductCardsV22;
    if (typeof renderer === 'function') {
      grid.innerHTML = items.length
        ? renderer(items, 'home')
        : '<p class="col-span-2 text-center text-gray-400 py-8">لا توجد أصناف متاحة حالياً.</p>';
      return true;
    }
    return false;
  }

  // Replace the global renderer as well as the classic-script binding where available.
  window.renderHomeItems = renderHomeAssortment;
  try { renderHomeItems = renderHomeAssortment; } catch (_) {}

  function buildVerticalMenu() {
    const menu = $('tab-menu');
    const grid = $('menu-items-grid');
    if (!menu || !grid) return false;
    if (typeof window.addMenuCategories === 'function' && !$('v37-category-nav')) {
      try { window.addMenuCategories(); } catch (_) {}
    }
    const nav = $('v37-category-nav') || $('cat-btn-all')?.parentElement;
    if (!nav) return false;
    nav.id = 'v37-category-nav';

    let layout = $('p1-menu-layout');
    if (!layout) {
      const parent = grid.parentElement;
      if (!parent || nav.parentElement !== parent) return false;
      layout = document.createElement('div');
      layout.id = 'p1-menu-layout';
      parent.insertBefore(layout, nav);
      layout.appendChild(nav);
      layout.appendChild(grid);
    } else {
      if (nav.parentElement !== layout) layout.insertBefore(nav, layout.firstChild);
      if (grid.parentElement !== layout) layout.appendChild(grid);
    }
    nav.setAttribute('aria-label', 'أقسام قائمة الطعام');
    nav.querySelectorAll('button').forEach((button) => {
      if (!button.getAttribute('aria-label')) button.setAttribute('aria-label', button.textContent.trim());
    });
    return true;
  }

  function ownerVerifiedOnline() {
    if (!navigator.onLine) return false;
    const owner = window.currentUser || (typeof currentUser !== 'undefined' ? currentUser : null);
    if (owner?.role !== 'owner' || owner?.offline === true || window.v45OfflineOwnerMode === true) return false;
    try { return window.v21OwnerIsVerified?.() === true; } catch (_) { return false; }
  }

  let ownerLoadFlight = null;
  const previousOwnerLoader = window.loadOwnerCloudDataV21;

  function setOwnerStatus(message, bad) {
    const ids = ['v22-owner-status', 'owner-cloud-status-v21', 'owner-cloud-auth-result-v21'];
    let found = false;
    for (const id of ids) {
      const el = $(id);
      if (!el) continue;
      el.textContent = message;
      if (bad === true) el.classList.add('text-red-300');
      else el.classList.remove('text-red-300');
      found = true;
    }
    const custom = $('p1-owner-load-status');
    if (custom) custom.textContent = message;
    if (!found) console.info('[Phase 1 owner status]', message);
  }

  function withTimeout(promise, ms, label) {
    let timer;
    return Promise.race([
      Promise.resolve(promise),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error(label + ' تجاوز المهلة المحددة.')), ms);
      }),
    ]).finally(() => clearTimeout(timer));
  }

  async function forceOwnerCloudLoad(reason) {
    if (ownerLoadFlight) return ownerLoadFlight;
    ownerLoadFlight = (async () => {
      if (!ownerVerifiedOnline()) {
        setOwnerStatus('لم يتم تأكيد جلسة المالك السحابية بعد. افتح دخول المالك السحابي ثم أعد المحاولة.', true);
        return false;
      }

      // Clear only a stale offline-intent flag, and only after the live owner session is verified.
      try { sessionStorage.removeItem(P1_OFFLINE_KEY); } catch (_) {}
      window.v45OfflineOwnerIntent = false;
      if (window.v45IsCloudOwner?.() !== true || window.v45ShouldPauseBackgroundCloud?.() === true) {
        setOwnerStatus('تم التحقق من الحساب، لكن جلسة الإدارة السحابية لم تكتمل أو أن المزامنة متوقفة. أعد المحاولة بعد التحقق من الاتصال.', true);
        return false;
      }

      setOwnerStatus('تم التحقق من المالك. جارٍ تحميل بيانات الإدارة السحابية…', false);

      if (typeof previousOwnerLoader !== 'function') {
        setOwnerStatus('جلسة المالك صالحة، لكن دالة تحميل بيانات لوحة الإدارة غير موجودة في هذه النسخة.', true);
        return false;
      }

      setOwnerStatus('الجلسة جاهزة. جارٍ قراءة الطلبات والعملاء والنقاط والعاملين…', false);
      const result = await withTimeout(previousOwnerLoader(), 20000, 'تحميل بيانات لوحة الإدارة');
      const nativeStatus = $('v22-owner-status')?.textContent
        || $('owner-cloud-status-v21')?.textContent
        || 'اكتملت محاولة تحميل بيانات الإدارة.';
      const quickStatus = $('p1-owner-load-status');
      if (quickStatus) quickStatus.textContent = nativeStatus;
      const partialFailure = /تعذرت قراءة|تعذر تحميل|تعذر قراءة|خطأ|فشل|blocked|RLS/i.test(nativeStatus);
      if (result === false) {
        const messageLooksUseful = nativeStatus && !/جارٍ|لم يتم تحديث/i.test(nativeStatus);
        setOwnerStatus(messageLooksUseful
          ? nativeStatus
          : 'تم اعتماد جلسة المالك، لكن لم يؤكد محمّل لوحة الإدارة اكتمال القراءة. تحقق من الاتصال ثم أعد التحديث.', true);
        return false;
      }
      if (partialFailure && quickStatus) quickStatus.classList.add('text-red-300');
      else quickStatus?.classList.remove('text-red-300');
      return true;
    })().catch((error) => {
      console.error('[Phase 1] Owner dashboard load failed:', error);
      setOwnerStatus('تم التحقق من الحساب، لكن تعذّر تحميل بيانات الإدارة: ' + String(error?.message || 'خطأ غير معروف'), true);
      return false;
    }).finally(() => { ownerLoadFlight = null; });
    return ownerLoadFlight;
  }

  // Every existing call to the owner loader now passes through the verified hand-off.
  if (typeof previousOwnerLoader === 'function') {
    window.loadOwnerCloudDataV21 = function () { return forceOwnerCloudLoad('existing-loader'); };
    try { loadOwnerCloudDataV21 = window.loadOwnerCloudDataV21; } catch (_) {}
  }
  window.p1ForceOwnerCloudLoad = () => forceOwnerCloudLoad('manual');


  function addOwnerQuickControls() {
    const panel = $('tab-owner-dashboard');
    if (!panel || $('p1-owner-quick-controls')) return;
    const box = document.createElement('section');
    box.id = 'p1-owner-quick-controls';
    box.className = 'p1-owner-quick-controls';
    box.innerHTML = `
      <div class="p1-owner-quick-title">إدارة المالك والاتصال</div>
      <p id="p1-owner-load-status" role="status" aria-live="polite">تظهر هنا نتيجة تحميل بيانات الإدارة.</p>
      <div class="p1-owner-quick-actions">
        <button type="button" id="p1-owner-refresh">تحديث بيانات الإدارة</button>

      </div>`;
    panel.insertBefore(box, panel.firstChild);
    $('p1-owner-refresh').addEventListener('click', () => forceOwnerCloudLoad('manual'));
  }

  // Global, scroll-direction-aware header and bottom navigation on every tab.
  const style = document.createElement('style');
  style.id = 'p1-owner-home-styles';
  style.textContent = `
    #main-header{transition:transform .28s ease,opacity .22s ease;will-change:transform}
    #main-header.p1-header-hidden{transform:translateY(-110%);opacity:.98;pointer-events:none}
    .bottom-nav{transition:transform .28s ease,opacity .22s ease;will-change:transform}
    .bottom-nav.p1-bottomnav-hidden{transform:translateY(115%);opacity:.96;pointer-events:none}
    .product-img-box{height:123px!important}
    .product-card{border-radius:17px!important}
    .product-card>[class~="p-3.5"]{padding:.72rem!important;gap:.48rem!important}
    .product-card button{padding-top:.55rem!important;padding-bottom:.55rem!important;font-size:11px!important}
    .product-card h3{font-size:12px!important}
    #p1-menu-layout{display:flex;align-items:flex-start;gap:10px;width:100%;direction:rtl}
    #tab-menu #v37-category-nav{display:flex!important;flex:0 0 112px;flex-direction:column;align-items:stretch;gap:7px;position:sticky;top:10px;max-height:calc(100dvh - 116px);overflow-y:auto;overflow-x:hidden;white-space:normal;padding:4px 2px 10px;scrollbar-width:thin;z-index:2}
    #tab-menu #v37-category-nav button{flex:0 0 auto;width:100%;white-space:normal;text-align:right;line-height:1.5;border-radius:11px;padding:9px 8px;font-size:11px}
    #tab-menu #menu-items-grid{flex:1 1 auto;min-width:0;width:calc(100% - 122px);display:grid;grid-template-columns:minmax(0,1fr);gap:10px}
    #tab-menu #menu-items-grid>.product-card{min-width:0}
    .p1-owner-quick-controls{margin:0 0 14px;padding:13px;border:1px solid rgba(212,175,55,.62);border-radius:15px;background:linear-gradient(135deg,#111c2e,#17263d);color:#fff}
    .p1-owner-quick-title{font-weight:900;color:#f5d76e;font-size:14px;margin-bottom:6px}
    #p1-owner-load-status{font-size:11px;line-height:1.8;color:#dbeafe;margin:5px 0 10px}
    .p1-owner-quick-actions{display:grid;grid-template-columns:1fr 1fr;gap:8px}
    .p1-owner-quick-actions button{min-height:42px;padding:9px 7px;border-radius:10px;font-size:11px;font-weight:900;background:#26364e;color:#fff;border:1px solid rgba(212,175,55,.55)}
    .p1-owner-quick-actions button:first-child{background:#d4af37;color:#111;border-color:#f5d76e}
    @media(min-width:620px){#tab-menu #menu-items-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
    @media(max-width:370px){#tab-menu #v37-category-nav{flex-basis:100px}#tab-menu #menu-items-grid{width:calc(100% - 110px)}.p1-owner-quick-actions{grid-template-columns:1fr}}
  `;
  document.head.appendChild(style);

  const lastPositions = new WeakMap();
  let lastWindowPosition = 0;
  function updateBars(event) {
    // Release 55.7 owns the single scroll policy. Keep this legacy listener inert
    // once the unified runtime has been installed, avoiding class tug-of-war.
    if (window.ASEEL_SETTINGS_SCROLL_COMPAT?.version === '55.7.0') return;
    const header = $('main-header');
    const navs = document.querySelectorAll('.bottom-nav');
    const target = event?.target;
    const isWindowScroll = !target || target === document || target === document.documentElement || target === document.body || target === window;
    let source = isWindowScroll ? window : target;
    if (!isWindowScroll && !(source instanceof Element)) return;
    const position = isWindowScroll ? (window.scrollY || document.documentElement.scrollTop || 0) : (Number(source.scrollTop) || 0);
    const previous = isWindowScroll ? lastWindowPosition : (lastPositions.get(source) || 0);
    const delta = position - previous;
    if (isWindowScroll) lastWindowPosition = position;
    else lastPositions.set(source, position);
    if (position < 24 || delta < -3) {
      header?.classList.remove('p1-header-hidden');
      navs.forEach((nav) => nav.classList.remove('p1-bottomnav-hidden'));
    } else if (delta > 4 && position > 60) {
      header?.classList.add('p1-header-hidden');
      navs.forEach((nav) => nav.classList.add('p1-bottomnav-hidden'));
    }
  }
  window.addEventListener('scroll', updateBars, { passive: true });
  document.addEventListener('scroll', updateBars, { passive: true, capture: true });
  window.addEventListener('resize', () => {
    $('main-header')?.classList.remove('p1-header-hidden');
    document.querySelectorAll('.bottom-nav').forEach((nav) => nav.classList.remove('p1-bottomnav-hidden'));
  }, { passive: true });

  const originalSwitchTab = window.switchTab;
  if (typeof originalSwitchTab === 'function' && !originalSwitchTab.__p1Bars) {
    const wrappedSwitchTab = function () {
      const result = originalSwitchTab.apply(this, arguments);
      $('main-header')?.classList.remove('p1-header-hidden');
      document.querySelectorAll('.bottom-nav').forEach((nav) => nav.classList.remove('p1-bottomnav-hidden'));
      return result;
    };
    wrappedSwitchTab.__p1Bars = true;
    window.switchTab = wrappedSwitchTab;
    try { switchTab = wrappedSwitchTab; } catch (_) {}
  }

  function initialize() {
    try { buildVerticalMenu(); } catch (error) { console.warn('[Phase 1] Vertical menu layout postponed:', error); }
    try { renderHomeAssortment(); } catch (error) { console.warn('[Phase 1] Home assortment render postponed:', error); }
    try { addOwnerQuickControls(); } catch (_) {}
    // The category builder is allowed to re-paint its buttons; the surrounding side layout remains.
  }

  document.addEventListener('v46-owner-ready', () => {
    setTimeout(() => {
      addOwnerQuickControls();
      if (ownerVerifiedOnline()) forceOwnerCloudLoad('owner-ready-event');
    }, 80);
  });
  document.addEventListener('aseel:menu-items-refreshed', () => {
    setTimeout(() => { try { renderHomeAssortment(); buildVerticalMenu(); } catch (_) {} }, 60);
  });
  window.addEventListener('load', () => {
    initialize();
    setTimeout(initialize, 700);
  }, { once: true });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initialize, { once: true });
  else setTimeout(initialize, 0);
})();
