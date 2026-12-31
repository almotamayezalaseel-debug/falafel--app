/* Al-Mutamayiz Al-Aseel — P7.0 owner workspace.
 * Arabic-only owner UI, fixed left navigation, grouped links to real existing panels,
 * and one global search surface. Existing business features and cloud actions are kept.
 * This module only rearranges the owner view; it does not change database records or policies.
 */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const ROOT_ID = 'tab-owner-dashboard';
  const LAYOUT_ID = 'p7-admin-layout';
  const SIDEBAR_ID = 'p7-admin-sidebar';
  const MAIN_ID = 'p7-admin-main';
  let rootObserver = null;
  let mainObserver = null;
  let rebuildTimer = null;
  let moving = false;
  let lastNavSignature = '';
  let wasOwner = false;
  let savedLang = null;
  let activePanelId = '';
  let activeTargetId = '';
  let stateCheckTimer = null;
  let settingsObserver = null;
  let workspaceStarted = false;

  const CLOUD_OWNER = () => {
    try { return window.v45IsCloudOwner?.() === true && window.v21OwnerIsVerified?.() === true && navigator.onLine === true; }
    catch (_) { return false; }
  };
  const active = () => !!($(ROOT_ID)?.classList.contains('active') && CLOUD_OWNER());
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

  const GROUPS = [
    { title: 'الرئيسية والتقارير', items: [
      { id: 'v46-owner-landing', label: 'نظرة عامة ولوحة المالك' },
      { id: 'v39-owner-tools', label: 'التقارير والإحصاءات' }
    ]},
    { title: 'محتوى التطبيق والصفحات العامة', items: [
      { id: 'v46-content-manager', label: 'من نحن ولماذا نحن ومحتوى الصفحات' },
      { id: 'setting-title', label: 'اسم التطبيق والهوية والألوان' },
      { id: 'owner-home-offer-v21', label: 'عروض الصفحة الرئيسية' },
      { id: 'v56-release-section', label: 'التحديثات وروابط التطبيق', fallback: 'owner-release-app-name-v21' }
    ]},
    { title: 'المنيو والأقسام والأصناف', items: [
      { id: 'p9-menu-editor-panel', label: 'إنشاء الأصناف وتعديل الأسعار والصور' },
      { id: 'v56-addons-manager', label: 'الإضافات المجانية والمدفوعة' },
      { id: 'p9-bot-panel', label: 'إدارة تدريب المساعد' }
    ]},
    { title: 'الطلبات ومتابعة الفروع', items: [
      { id: 'p9-order-feedback-panel', label: 'طلبات العملاء والآراء' },
      { id: 'v27-owner-orders-reviews', label: 'مركز متابعة الطلبات' },
      { id: 'p9-branch-orders-panel', label: 'متابعة الطلبات حسب الفرع' }
    ]},
    { title: 'الحجوزات وطلبات المناسبات', items: [
      { id: 'p10-bookings-panel', label: 'الحجوزات السحابية ومتابعة المناسبات' }
    ]},
    { title: 'العملاء والحسابات والنقاط', items: [
      { id: 'p9-customers-panel', label: 'حسابات العملاء ونقاطهم وطلبات الاستبدال' },
      { id: 'v54-owner-auth-management', label: 'طلبات ربط الحسابات واستعادة كلمات المرور' },
    ]},
    { title: 'الفروع والعاملون والمحافظ', items: [
      { id: 'p9-branches-panel', label: 'إدارة الفروع وحالاتها' },
      { id: 'p9-workers-panel', label: 'العاملون وحساباتهم وصلاحياتهم' },
      { id: 'p9-wallets-panel', label: 'محافظ الفروع ووسائل الدفع' }
    ]},
    { title: 'الإشعارات والحملات والعروض', items: [
      { id: 'v46-fcm-owner-section', label: 'إعداد وإرسال الإشعارات الخارجية والداخلية' },
      { id: 'v46-ad-form', label: 'إنشاء إعلان وإرفاق صورة' },
      { id: 'v46-ad-list', label: 'الحملات والإعلانات السابقة' }
    ]},
    { title: 'التشغيل والمزامنة والنسخ الاحتياطي', items: [
      { id: 'v47-hours-panel', label: 'حالة التشغيل وساعات العمل ورمضان' },
      { id: 'v56-quick-sync-panel', label: 'مزامنة صنف أو قسم أو محتوى' },
      { id: 'v546-cloud-sync-center', label: 'المزامنة السحابية والنسخ الاحتياطي' },
      { id: 'p9-backup-panel', label: 'نسخة احتياطية محلية للجهاز' }
    ]},
    { title: 'إعدادات المالك والأمان', items: [
      { id: 'v46-settings-profile', label: 'الملف الشخصي وبيانات الحساب', action: 'settings' },
      { id: 'v46-settings-appearance', label: 'المظهر والألوان', action: 'settings' },
      { id: 'v46-settings-device', label: 'إعدادات الجهاز والأذونات', action: 'settings' },
      { id: 'v46-settings-device-style', label: 'ألوان الجهاز وشكل التطبيق', action: 'settings' },
      { id: 'v46-settings-privacy', label: 'الخصوصية وسياسة التطبيق', action: 'settings' },
      { id: 'v46-settings-security', label: 'المصادقة وكلمات المرور', action: 'settings' },
      { id: 'v46-settings-passkey', label: 'البصمة ومفتاح المرور', action: 'settings' },
      { id: 'p9-auth-settings-panel', label: 'المصادقة وكلمة مرور المالك' }
    ]}
  ];

  function targetElement(spec) {
    if (spec.action === 'settings') return {id:spec.id};
    let node = $(spec.id);
    if (!node && spec.fallback) node = $(spec.fallback);
    if (spec.id === 'v56-release-section' && !node) node = $(spec.fallback || 'owner-release-app-name-v21');
    if (!node) return null;
    const main = $(MAIN_ID);
    if (!main || !main.contains(node)) return null;
    return node;
  }
  function panelFor(node) {
    if (!node) return null;
    const main = $(MAIN_ID);
    if (!main) return node.parentElement || node;
    // Resolve every nested control to its direct workspace card. This lets the
    // sidebar switch cards instead of leaving the whole dashboard as one long page.
    let panel = node;
    while (panel && panel.parentElement !== main) panel = panel.parentElement;
    return panel && panel.parentElement === main ? panel : node.parentElement || node;
  }
  function labelForPanel(node) {
    const heading = node?.querySelector?.('h2,h3,h4,summary');
    const raw = String(heading?.textContent || node?.getAttribute?.('aria-label') || node?.textContent || '').replace(/\s+/g,' ').trim();
    return raw.slice(0,72) || 'إعداد إضافي';
  }
  function ensureHeader(main) {
    if (!main) return null;
    let header = $('p7-admin-main-header');
    if (!header) {
      header = document.createElement('header');
      header.id = 'p7-admin-main-header';
      header.setAttribute('data-p7-chrome','true');
      header.innerHTML = '<div class="p7-main-header-title"><b>إدارة المتميز الأصيل</b><small>مساحة عمل المالك — اختر القسم من القائمة الجانبية</small></div><div class="p7-main-header-actions" id="p7-main-header-actions"></div>';
      main.insertBefore(header, main.firstChild);
    }
    const actions = $('p7-main-header-actions');
    // Keep the existing heading, cloud status and logout visible without repeating
    // them in every settings card. Their original nodes and handlers are preserved.
    const heading = [...main.children].find(n => n !== header && n.querySelector?.('h2') && /لوحة تحكم الإدارة/.test(n.textContent || ''));
    const status = $('owner-cloud-status-v21');
    const logout = [...main.querySelectorAll(':scope > button')].find(b => /تسجيل خروج/.test(b.textContent || ''));
    if (heading && heading.parentElement !== header) header.insertBefore(heading, actions);
    if (status && status.parentElement !== actions) actions.appendChild(status);
    if (logout && logout.parentElement !== actions) actions.appendChild(logout);
    return header;
  }
  function normalizePanels(main) {
    if (!main) return [];
    ensureHeader(main);
    const cards = [];
    for (const node of [...main.children]) {
      if (!(node instanceof HTMLElement) || node.matches('[data-p7-chrome],[data-p9-hidden-workspace="true"]') || node.id === 'p6-global-search' || node.id === 'v41-search' || node.id === 'v29-owner-manager') continue;
      // Ignore a spacer-only node but keep every real section/card.
      if (!node.textContent?.trim() && !node.querySelector('input,button,select,textarea')) continue;
      if (!node.id) node.id = 'p7-auto-section-' + (cards.length + 1);
      node.dataset.p7Panel = 'true';
      cards.push(node);
    }
    return cards;
  }
  function collectNav() {
    const seenTargets = new Set();
    const seenPanels = new Set();
    const groups = [];
    const main = $(MAIN_ID);
    if (!main) return groups;
    normalizePanels(main);
    for (const group of GROUPS) {
      const items = [];
      for (const spec of group.items) {
        const target = targetElement(spec);
        if (!target) continue;
        const panel = spec.action === 'settings' ? target : panelFor(target);
        if (!panel) continue;
        const targetId = target.id || spec.id;
        const key = spec.action === 'settings' ? targetId : targetId;
        if (seenTargets.has(key)) continue;
        seenTargets.add(key);
        if (spec.action !== 'settings' && panel.id) seenPanels.add(panel.id);
        items.push({ label: spec.label, targetId, panelId: panel.id || '', action: spec.action || '' });
      }
      if (items.length) groups.push({ title: group.title, items });
    }

    // Every actual top-level admin card that does not yet have a curated link
    // receives a clear shortcut, so no existing feature is orphaned by the redesign.
    const extras = [];
    for (const panel of normalizePanels(main)) {
      if (panel.id === 'p7-admin-main-header') continue;
      if (seenPanels.has(panel.id) || seenTargets.has(panel.id)) continue;
      const heading = labelForPanel(panel);
      if (/^(لوحة تحكم الإدارة|إدارة المتميز الأصيل|الدخول موحد)/.test(heading)) continue;
      seenTargets.add(panel.id);
      extras.push({ label: heading, targetId: panel.id, panelId: panel.id, action: '' });
    }
    if (extras.length) groups.push({ title: 'أقسام أخرى موجودة في النظام', items: extras });
    return groups;
  }
  function setSidebarOpen(open) {
    const root = $(ROOT_ID);
    if (!root) return;
    const mobile = $('p7-owner-mobile-menu');
    const wasOpen = root.classList.contains('p7-sidebar-open');
    root.classList.toggle('p7-sidebar-open', !!open);
    document.body.classList.toggle('p7-admin-backdrop-open', !!open && active());
    mobile?.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (open) setTimeout(() => $('p7-owner-nav')?.querySelector('button.p7-nav-link')?.focus(), 40);
    else if (wasOpen && document.activeElement?.closest?.('#p7-admin-sidebar')) mobile?.focus();
  }

  function activatePanel(panelId, targetId, button) {
    const main = $(MAIN_ID), root = $(ROOT_ID);
    if (!main || !panelId) return false;
    let chosen = $(panelId);
    if (!chosen || chosen.parentElement !== main) return false;
    activePanelId = panelId;
    activeTargetId = targetId || panelId;
    for (const panel of normalizePanels(main)) {
      const show = panel === chosen;
      panel.hidden = !show;
      panel.setAttribute('aria-hidden', show ? 'false' : 'true');
      panel.classList.toggle('p7-panel-active', show);
    }
    document.querySelectorAll('#p7-owner-nav .p7-nav-link').forEach(x => x.removeAttribute('aria-current'));
    button?.setAttribute('aria-current','page');
    setSidebarOpen(false);
    const target = $(targetId) || chosen;
    setTimeout(() => {
      if (target && chosen.contains(target)) {
        target.scrollIntoView({behavior:'smooth',block:'start'});
        target.classList.add('p7-focus-ring');
        setTimeout(() => target.classList.remove('p7-focus-ring'),1700);
      } else chosen.scrollIntoView({behavior:'smooth',block:'start'});
    },30);
    return true;
  }

  function addStyles() {
    if ($('p7-owner-workspace-style')) return;
    const style = document.createElement('style'); style.id = 'p7-owner-workspace-style';
    style.textContent = `
      #${ROOT_ID}.p7-owner-workspace{direction:ltr!important;padding:10px!important;overflow:visible!important}
      #${LAYOUT_ID}{display:grid;grid-template-columns:286px minmax(0,1fr);gap:14px;align-items:start;direction:ltr;min-width:0}
      #${SIDEBAR_ID}{grid-column:1;grid-row:1;direction:rtl;text-align:right;position:sticky;top:10px;align-self:start;max-height:calc(100dvh - 20px);overflow:auto;overscroll-behavior:contain;scrollbar-width:thin;background:linear-gradient(180deg,#0a1423,#101c2e);border:1px solid rgba(212,175,55,.58);border-radius:17px;padding:12px;color:#fff;box-shadow:0 10px 28px #0005;z-index:40}
      #${MAIN_ID}{grid-column:2;grid-row:1;direction:rtl;text-align:right;min-width:0;overflow:visible}
      #p7-admin-main-header{position:sticky;top:8px;z-index:25;display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 14px;margin-bottom:12px;border:1px solid rgba(212,175,55,.35);border-radius:15px;background:rgba(10,20,35,.96);backdrop-filter:blur(12px);box-shadow:0 8px 24px #0004}
      #p7-admin-main-header h2{font-size:14px!important;margin:0!important;padding:0!important;border:0!important}
      #p7-admin-main-header .p7-main-header-title b{display:block;color:#f5d76e;font-size:14px}
      #p7-admin-main-header .p7-main-header-title small{display:block;color:#aebdce;font-size:10px;margin-top:3px}
      #p7-main-header-actions{display:flex;align-items:center;justify-content:flex-end;gap:7px;flex-wrap:wrap}
      #p7-main-header-actions #owner-cloud-status-v21{margin:0!important;max-width:400px}
      #p7-main-header-actions>button{white-space:nowrap}
      #${MAIN_ID}>[data-p7-panel]{animation:p7PanelIn .16s ease both;min-width:0}
      #${MAIN_ID}>[data-p7-panel][hidden]{display:none!important}
      @keyframes p7PanelIn{from{opacity:.65;transform:translateY(4px)}to{opacity:1;transform:none}}
      #${SIDEBAR_ID} .p7-brand{display:flex;align-items:center;gap:9px;padding:4px 3px 12px;border-bottom:1px solid #35445a;margin-bottom:10px}
      #${SIDEBAR_ID} .p7-brand img{width:40px;height:40px;object-fit:contain;background:#07101e;border:1px solid #d4af37;border-radius:12px;padding:3px}
      #${SIDEBAR_ID} .p7-brand strong{font-size:13px;color:#f5d76e;display:block}
      #${SIDEBAR_ID} .p7-brand small{font-size:10px;color:#aebdce;display:block;margin-top:2px}
      #${SIDEBAR_ID} .p7-nav-group{border-bottom:1px solid rgba(100,116,139,.25);padding:4px 0}
      #${SIDEBAR_ID} .p7-nav-group summary{cursor:pointer;list-style:none;font-size:11px;font-weight:1000;color:#f5d76e;padding:9px 6px;border-radius:9px;display:flex;align-items:center;justify-content:space-between;gap:8px}
      #${SIDEBAR_ID} .p7-nav-group summary::-webkit-details-marker{display:none}
      #${SIDEBAR_ID} .p7-nav-group summary:after{content:'＋';color:#94a3b8;font-size:12px}
      #${SIDEBAR_ID} .p7-nav-group[open] summary:after{content:'−'}
      #${SIDEBAR_ID} .p7-nav-link{width:100%;display:flex;align-items:center;gap:7px;min-height:38px;text-align:right;padding:8px 10px;margin:2px 0;border-radius:9px;color:#dbe5f1;background:transparent;font-size:11px;font-weight:800;line-height:1.55;border:1px solid transparent}
      #${SIDEBAR_ID} .p7-nav-link:before{content:'›';font-size:16px;color:#d4af37;line-height:1}
      #${SIDEBAR_ID} .p7-nav-link:hover,#${SIDEBAR_ID} .p7-nav-link:focus-visible,#${SIDEBAR_ID} .p7-nav-link[aria-current='page']{background:#1b2b43;border-color:rgba(212,175,55,.42);color:#fff;outline:none}
      #${SIDEBAR_ID} .p7-search-slot{margin:10px 0 8px;max-height:43vh;overflow:auto}
      #${SIDEBAR_ID} #p6-global-search{margin:0!important;padding:10px!important;border-radius:13px!important;background:#08111e!important}
      #${SIDEBAR_ID} #p6-global-search h3{font-size:12px!important}
      #${SIDEBAR_ID} #p6-global-search>p:first-of-type{display:none}
      #${SIDEBAR_ID} #p6-global-search .p6-search-actions{grid-template-columns:minmax(0,1fr) auto!important}
      #${SIDEBAR_ID} #p6-global-search-clear{grid-column:1/-1}
      #${SIDEBAR_ID} #p6-global-search-results{max-height:210px;overflow:auto}
      #${SIDEBAR_ID} #p6-global-search .p6-search-result{font-size:10px;padding:7px}
      #${SIDEBAR_ID} .p7-side-foot{font-size:10px;line-height:1.8;color:#93a4b8;padding:10px 3px 2px}
      #${ROOT_ID} #v56-owner-drawer-open,#v56-owner-drawer{display:none!important}
      #${ROOT_ID} #v41-search{display:none!important}
      body.p7-owner-active #sidebar #v29-language-toggle,body.p7-owner-active #sidebar .v43-sidebar-language{display:none!important}
      #${ROOT_ID} .p7-focus-ring{outline:3px solid #d4af37!important;outline-offset:4px!important;border-radius:13px;scroll-margin-top:18px}
      #p7-owner-mobile-menu{display:none;position:fixed;z-index:29990;left:10px;top:10px;min-height:42px;padding:9px 12px;border:1px solid #d4af37;border-radius:12px;background:#101c2e;color:#f5d76e;font-size:12px;font-weight:1000;box-shadow:0 7px 20px #0008}
      #p7-owner-backdrop{display:none;position:fixed;inset:0;z-index:29980;background:#000b;backdrop-filter:blur(2px)}
      @media(max-width:900px){
        #${LAYOUT_ID}{display:block}
        #${SIDEBAR_ID}{position:fixed;top:0;bottom:0;left:0;width:min(86vw,330px);max-height:100dvh;height:100dvh;border-radius:0 16px 16px 0;transform:translateX(-105%);transition:transform .22s ease;z-index:29985}
        #${ROOT_ID}.p7-sidebar-open #${SIDEBAR_ID}{transform:translateX(0)}
        #${MAIN_ID}{width:100%;padding-top:52px}
        #p7-admin-main-header{position:relative;top:auto;align-items:flex-start;flex-direction:column}
        #p7-main-header-actions{width:100%;justify-content:stretch}
        #p7-main-header-actions #owner-cloud-status-v21{max-width:none;width:100%}
        #p7-owner-mobile-menu{display:block}
        body.p7-owner-active.p7-admin-backdrop-open #p7-owner-backdrop{display:block}
      }
      @media(min-width:901px){#p7-owner-mobile-menu,#p7-owner-backdrop{display:none!important}}
      @media(prefers-reduced-motion:reduce){#${SIDEBAR_ID}{transition:none!important}}
    `;
    document.head.appendChild(style);
  }

  function ensureLayout() {
    const root = $(ROOT_ID); if (!root) return null;
    root.classList.add('p7-owner-workspace'); root.setAttribute('dir','ltr'); root.setAttribute('lang','ar');
    let layout = $(LAYOUT_ID), sidebar = $(SIDEBAR_ID), main = $(MAIN_ID);
    if (!layout) {
      layout = document.createElement('div'); layout.id = LAYOUT_ID;
      sidebar = document.createElement('aside'); sidebar.id = SIDEBAR_ID; sidebar.setAttribute('aria-label','قائمة إدارة المتميز الأصيل'); sidebar.setAttribute('dir','rtl');
      main = document.createElement('main'); main.id = MAIN_ID; main.setAttribute('dir','rtl');
      const old = [...root.children];
      root.appendChild(layout); layout.append(sidebar, main);
      for (const child of old) main.appendChild(child);
    }
    if (!sidebar) sidebar = $(SIDEBAR_ID);
    if (!main) main = $(MAIN_ID);
    // Any legacy module that appends directly to the dashboard is safely placed in the content area.
    if (!moving) {
      moving = true;
      [...root.children].forEach(child => { if (child !== layout && child !== sidebar && child !== main) main.appendChild(child); });
      moving = false;
    }
    if (!sidebar.querySelector('.p7-brand')) {
      sidebar.innerHTML = `<div class="p7-brand"><img src="icon-192.png" alt="شعار الشعلة"><span><strong>إدارة المتميز الأصيل</strong><small>لوحة المالك — العربية</small></span></div><div class="p7-search-slot" id="p7-search-slot"><p style="font-size:10px;color:#9fb1c6;margin:3px 2px">البحث الشامل</p></div><nav id="p7-owner-nav" aria-label="أقسام الإدارة"></nav><div class="p7-side-foot">تظهر هنا الأقسام المتاحة فعلياً في هذه النسخة. اختر أي قسم للانتقال إليه مباشرة.</div>`;
    }
    if (!$('p7-owner-mobile-menu')) {
      const mobile = document.createElement('button'); mobile.id = 'p7-owner-mobile-menu'; mobile.type = 'button'; mobile.textContent = '☰ القائمة الإدارية';
      mobile.addEventListener('click', () => setSidebarOpen(!root.classList.contains('p7-sidebar-open')));
      document.body.appendChild(mobile);
    }
    if (!$('p7-owner-backdrop')) {
      const backdrop = document.createElement('div'); backdrop.id = 'p7-owner-backdrop'; backdrop.addEventListener('click', () => setSidebarOpen(false)); document.body.appendChild(backdrop);
    }
    ensureHeader(main); normalizePanels(main);
    return {root,layout,sidebar,main};
  }

  function moveSearch(sidebar) {
    const search = $('p6-global-search');
    const slot = $('p7-search-slot');
    if (search && slot && search.parentElement !== slot) slot.appendChild(search);
    const legacy = $('v41-search'); if (legacy) legacy.hidden = true;
  }
  function scrollToSpec(item, button) {
    const root = $(ROOT_ID);
    if (item.action === 'settings' || String(item.targetId||'').startsWith('v46-settings-')) {
      setSidebarOpen(false);
      try { if (typeof window.v45OpenSettings === 'function') window.v45OpenSettings(); else window.openSettings?.(); } catch (_) {}
      const key=String(item.targetId||'v46-settings-passkey').replace(/^v46-settings-/,'');
      setTimeout(() => {
        document.querySelector(`[data-v46-settings-jump=\"${CSS.escape(key)}\"]`)?.click();
        if (active()) { $('v45-language')?.remove(); const h=$('v46-settings-appearance')?.querySelector('h3'); if(h)h.textContent='المظهر وحجم الخط'; }
        const target = $(item.targetId) || $('v50-passkey-status')?.closest('section');
        target?.scrollIntoView({behavior:'smooth',block:'center'});
        target?.classList.add('p7-focus-ring'); setTimeout(() => target?.classList.remove('p7-focus-ring'),2300);
      },180);
      return;
    }
    activatePanel(item.panelId, item.targetId, button);
  }

  function renderNav(sidebar) {
    const nav = $('p7-owner-nav'); if (!nav) return;
    const groups = collectNav();
    const signature = JSON.stringify(groups);
    if (signature === lastNavSignature) return;
    lastNavSignature = signature;
    nav.innerHTML = groups.map((g,i) => `<details class="p7-nav-group" ${i===0?'open':''}><summary>${esc(g.title)}</summary><div>${g.items.map(item => `<button class="p7-nav-link" type="button" data-target="${esc(item.targetId)}" data-panel="${esc(item.panelId)}" data-action="${esc(item.action)}">${esc(item.label)}</button>`).join('')}</div></details>`).join('');
    nav.querySelectorAll('button[data-target]').forEach(button => button.addEventListener('click', () => scrollToSpec({targetId:button.dataset.target,panelId:button.dataset.panel,action:button.dataset.action},button)));
    if (!activePanelId || !$(activePanelId) || $(activePanelId).parentElement !== $(MAIN_ID)) {
      const first = nav.querySelector('button[data-panel]');
      if (first && first.dataset.action !== 'settings') activatePanel(first.dataset.panel, first.dataset.target, first);
    } else {
      const current = [...nav.querySelectorAll('button[data-panel]')].find(b=>b.dataset.panel===activePanelId && b.dataset.target===activeTargetId);
      if (current) activatePanel(current.dataset.panel,current.dataset.target,current);
      else activatePanel(activePanelId,activePanelId);
    }
  }


  function openTarget(targetId, needle) {
    const target = $(targetId);
    if (!target) return false;
    if (/^v46-settings-/.test(String(targetId))) {
      try { if (typeof window.v45OpenSettings === 'function') window.v45OpenSettings(); else window.openSettings?.(); } catch (_) {}
      const key=String(targetId).replace(/^v46-settings-/,'');
      setTimeout(() => {
        document.querySelector(`[data-v46-settings-jump=\"${CSS.escape(key)}\"]`)?.click();
        if (active()) { $('v45-language')?.remove(); const h=$('v46-settings-appearance')?.querySelector('h3'); if(h)h.textContent='المظهر وحجم الخط'; }
        const section = $(targetId);
        section?.scrollIntoView({behavior:'smooth',block:'center'});
        section?.classList.add('p7-focus-ring');
        setTimeout(() => section?.classList.remove('p7-focus-ring'),1800);
      },140);
      return true;
    }
    const main = $(MAIN_ID);
    if (!main) return false;
    const panel = panelFor(target);
    if (!panel || panel.parentElement !== main) return false;
    const navButton = [...document.querySelectorAll('#p7-owner-nav button[data-panel]')]
      .find(b => b.dataset.panel === panel.id && b.dataset.target === target.id);
    const opened = activatePanel(panel.id,target.id,navButton);
    if (!opened) return false;
    if (needle) setTimeout(() => {
      const text = String(needle).toLocaleLowerCase('ar');
      const walker = document.createTreeWalker(target,NodeFilter.SHOW_ELEMENT);
      let node, match = null;
      while ((node=walker.nextNode())) {
        if (node.children.length===0 && String(node.textContent||'').toLocaleLowerCase('ar').includes(text)) { match=node; break; }
      }
      if (match) { match.scrollIntoView({behavior:'smooth',block:'center'}); match.classList.add('p7-focus-ring'); setTimeout(()=>match.classList.remove('p7-focus-ring'),1800); }
    },180);
    return true;
  }

  function cleanLegacyLocalAdmin() {
    const localCustomerMirror = $('v29-owner-manager');
    if (localCustomerMirror) { localCustomerMirror.hidden = true; localCustomerMirror.setAttribute('aria-hidden','true'); localCustomerMirror.style.display = 'none'; }
    // The former offline-owner entry was already blocked by enterOfflineOwner(); remove its dead UI,
    // but deliberately preserve offline customer order queues and pending sync data.
    $('p1-owner-offline')?.remove();
    // Remove the retired device-local owner PIN and stale offline-owner intent.
    // This does not touch customer sessions, carts, orders, or the customer sync queue.
    if (!window.__p7LegacyOwnerCredentialCleanup) {
      try { localStorage.removeItem('alaseel_owner_offline_credential_v45'); } catch (_) {}
      try { sessionStorage.removeItem('v45_offline_owner_active'); } catch (_) {}
      try { window.v45OfflineOwnerMode = false; window.v45OfflineOwnerIntent = false; } catch (_) {}
      window.__p7LegacyOwnerCredentialCleanup = true;
    }
    const oldQuick = $('p1-owner-quick-controls');
    if (oldQuick) oldQuick.querySelectorAll('button').forEach(b => { if (/بدون إنترنت|دخول محلي|رمز محلي/.test(b.textContent || '')) b.remove(); });
    const oldChooser = document.querySelector('#v45-owner-overlay [data-owner-mode="offline"],#v45-owner-overlay button[id*="offline"],#v45-owner-overlay button[onclick*="offlineLogin"]');
    oldChooser?.remove();
    try { delete window.p1PrepareOfflineAccess; } catch (_) { window.p1PrepareOfflineAccess = undefined; }
    const handbook = document.querySelector('#tab-owner-dashboard details');
    if (handbook) {
      document.querySelectorAll('#tab-owner-dashboard details').forEach(d => {
        const summary = d.querySelector('summary');
        if (/الدخول والتشغيل المحلي والسحابي/.test(summary?.textContent || '')) {
          const p = d.querySelectorAll('p'); if (p[0]) p[0].textContent = 'دخول المالك يتم عبر Supabase Auth والتحقق من صلاحية owner_access والمصادقة الثنائية. لا توجد لوحة إدارة محلية أو دخول مالك بدون إنترنت. عند انقطاع الاتصال تبقى طوابير طلبات العملاء محفوظة على الجهاز وتنتظر المزامنة بعد عودة الإنترنت.';
        }
        d.querySelectorAll('p').forEach(p => { p.textContent = p.textContent.replace(/إذا كان الدخول محليًا فتذكر أن تعديلاته لا تُنشر قبل المزامنة السحابية\./g,'تعديلات الإدارة تتطلب جلسة المالك السحابية الموثقة.'); });
      });
    }
  }

  function applyArabicOwnerMode() {
    const root = $(ROOT_ID); if (!root) return;
    if (active()) {
      if (!wasOwner) {
        savedLang = {lang:document.documentElement.getAttribute('lang'),dir:document.documentElement.getAttribute('dir')};
        wasOwner = true;
      }
      document.body.classList.add('p7-owner-active');
      root.setAttribute('dir','ltr');
      root.setAttribute('lang','ar');
      const languageButton = $('v29-language-toggle'); if (languageButton) languageButton.style.display = 'none';
      $('v45-language')?.remove();
      const appearanceHeading=$('v46-settings-appearance')?.querySelector('h3'); if(appearanceHeading)appearanceHeading.textContent='المظهر وحجم الخط';
    } else if (wasOwner) {
      document.body.classList.remove('p7-owner-active');
      document.body.classList.remove('p7-admin-backdrop-open');
      const languageButton = $('v29-language-toggle'); if (languageButton) languageButton.style.display = '';
      if (savedLang) {
        if (savedLang.lang == null) document.documentElement.removeAttribute('lang'); else document.documentElement.setAttribute('lang',savedLang.lang);
        if (savedLang.dir == null) document.documentElement.removeAttribute('dir'); else document.documentElement.setAttribute('dir',savedLang.dir);
      }
      wasOwner = false; savedLang = null;
      setSidebarOpen(false);
    }
  }

  function scrubAdminLanguageControl() {
    if (!active()) return;
    $('v45-language')?.remove();
    const h=$('v46-settings-appearance')?.querySelector('h3');
    if (h) h.textContent='المظهر وحجم الخط';
  }

  function startObservers() {
    const root = $(ROOT_ID); if (!root || rootObserver) return;
    rootObserver = new MutationObserver(records => {
      if (moving) return;
      const layout = $(LAYOUT_ID), main = $(MAIN_ID);
      for (const record of records) {
        for (const node of record.addedNodes) {
          if (node.nodeType !== 1 || node === layout || node.id === LAYOUT_ID || node.id === SIDEBAR_ID || node.id === MAIN_ID) continue;
          if (node.parentElement === root && main) { moving = true; main.appendChild(node); moving = false; }
        }
      }
      schedule();
    });
    rootObserver.observe(root,{childList:true,attributes:true,attributeFilter:['class']});
    if (!settingsObserver && document.body) {
      settingsObserver = new MutationObserver(() => { if (active()) scrubAdminLanguageControl(); });
      settingsObserver.observe(document.body,{childList:true,subtree:true});
    }
  }
  function schedule() {
    if (!active()) return false;
    if (rebuildTimer) clearTimeout(rebuildTimer);
    rebuildTimer = setTimeout(() => {
      rebuildTimer = null;
      const view = ensureLayout(); if (!view) return;
      moveSearch(view.sidebar); renderNav(view.sidebar); applyArabicOwnerMode();
      if (!mainObserver && view.main) {
        mainObserver = new MutationObserver(() => { schedule(); });
        mainObserver.observe(view.main,{childList:true,subtree:true});
      }
    },90);
  }

  function startAuthorizedWorkspace() {
    if (workspaceStarted || !active()) return false;
    workspaceStarted = true;
    addStyles();
    ensureLayout();
    startObservers();
    document.addEventListener('v46-owner-ready',schedule);
    document.addEventListener('v45-owner-ready',schedule);
    schedule();
    return true;
  }

  function boot() {
    const root=$(ROOT_ID);
    if (!root) return;
    // One-time removal of retired local-owner entry; never build/scan the hidden
    // admin workspace for an ordinary customer launch.
    cleanLegacyLocalAdmin();
    const check=()=>{
      applyArabicOwnerMode();
      if(active())startAuthorizedWorkspace();
    };
    document.addEventListener('v46-owner-ready',check);
    document.addEventListener('v45-owner-ready',check);
    document.addEventListener('aseel:android-safe-tab-changed',check);
    const routeObserver=new MutationObserver(check);
    routeObserver.observe(root,{attributes:true,attributeFilter:['class']});
    document.addEventListener('click',e=>{
      const target=e.target;
      if(!target?.closest)return;
      if(target.closest('#v56-owner-drawer-open')){e.preventDefault();setSidebarOpen(true);}
      const manage=target.closest('[data-v46-owner-action="manage"]');
      if(manage){
        const navButton=[...document.querySelectorAll('#p7-owner-nav button[data-target]')].find(b=>b.dataset.target==='v46-content-manager');
        if(navButton){e.preventDefault();navButton.click();}
      }
    },true);
    document.addEventListener('keydown',e=>{if(e.key==='Escape')setSidebarOpen(false);});
    document.addEventListener('visibilitychange',check);
    window.addEventListener('pageshow',check);
    window.addEventListener('focus',check);
    window.addEventListener('online',check);
    window.addEventListener('popstate',check);
    stateCheckTimer=setInterval(check,5000);
    check();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded',boot,{once:true}); else boot();
  window.P7OwnerWorkspace = Object.freeze({refresh:schedule,openMenu:()=>setSidebarOpen(true),closeMenu:()=>setSidebarOpen(false),openTarget});
})();
