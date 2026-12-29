/* Release 55.6.0 — startup single-gate, image fallback, and unified settings.
 * This layer is deliberately local-first. It does not change database schemas,
 * authentication credentials, owner roles, or existing cloud tables.
 */
(function (root, doc) {
  'use strict';
  if (!root || !doc || root.__ASEEL_55_5_STABILITY_SETTINGS__) return;
  root.__ASEEL_55_5_STABILITY_SETTINGS__ = true;
  const $ = id => doc.getElementById(id);
  const isNativeAndroid = () => {
    try {
      return !!(root.Capacitor &&
        typeof root.Capacitor.isNativePlatform === 'function' &&
        root.Capacitor.isNativePlatform() &&
        typeof root.Capacitor.getPlatform === 'function' &&
        root.Capacitor.getPlatform() === 'android');
    } catch (_) { return false; }
  };
  const POLICY_KEY = 'almutamayiz_policy_consent_v21';
  const POLICY_VERSION = '44.0';
  const DEVICE_KEYS = {
    accent: 'aseel_v56_device_accent',
    theme: 'aseel_v56_device_theme',
    background: 'aseel_v56_device_background',
    logo: 'aseel_v56_device_logo',
    font: 'alaseel_font_scale_v45'
  };
  const ASSETS = {
    falafel: 'assets/menu-v53/falafel-plate-green.jpg',
    sandwich: 'assets/menu-v53/falafel-sandwich-handheld.jpg',
    potato: 'assets/embedded/48225d8f66a836a4.jpg',
    egg: 'assets/embedded/57704030fc63e38e.jpg',
    fries: 'assets/menu-v53/potato-fries.jpg',
    slices: 'assets/menu-v53/potato-chips.jpg',
    salad: 'assets/menu-v54-9/salad.webp',
    sauces: 'assets/menu-v53/sauces-set.jpg',
    tea: 'assets/menu-v53/tea-glass.jpg',
    samosa: 'assets/menu-v54-9/samosa.webp',
    juice: 'assets/menu-v54-9/fruit-juice.webp',
    chef: 'assets/originals/splash-chef-visual.webp',
    robot: 'assets/originals/assistant-robot-gold.png',
    addon: 'assets/originals/addons-sauces.webp'
  };

  const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  const readConsent = () => {
    if (root.__ASEEL_55_5_CONSENT_SESSION__ === true) return true;
    try {
      const value = JSON.parse(localStorage.getItem(POLICY_KEY) || 'null');
      return !!(value && value.version === POLICY_VERSION && value.acceptedAt);
    } catch (_) { return false; }
  };
  const setLayerHidden = (el, hidden) => {
    if (!el) return;
    el.hidden = !!hidden;
    el.setAttribute('aria-hidden', hidden ? 'true' : 'false');
    el.classList.toggle('hidden', !!hidden);
    el.style.display = hidden ? 'none' : '';
    el.style.pointerEvents = hidden ? 'none' : 'auto';
  };

  /* One startup path: consent first, then home. No cloud request is awaited. */
  function showPolicy() {
    const modal = $('privacy-policy-modal');
    const check = $('policy-consent-check-v21');
    const accept = $('policy-accept-v21');
    const welcome = $('v39-first-screen');
    // Keep the circular chef welcome screen visible behind the consent sheet.
    if (welcome) setLayerHidden(welcome, false);
    if (!modal || !check || !accept) {
      console.error('[55.5] privacy consent controls are missing');
      return false;
    }
    modal.hidden = false;
    modal.classList.remove('hidden');
    Object.assign(modal.style, {
      display: 'flex', position: 'fixed', inset: '0', zIndex: '130000',
      pointerEvents: 'auto', overflowY: 'auto'
    });
    check.disabled = false;
    check.style.pointerEvents = 'auto';
    accept.disabled = !check.checked;
    accept.textContent = 'موافق على سياسة الخصوصية والمتابعة';
    const hint = $('policy-read-hint-v21');
    if (hint) hint.textContent = 'راجع سياسة الخصوصية، ثم فعّل مربع الموافقة واضغط متابعة.';
    doc.body.style.overflow = 'hidden';
    return true;
  }

  function enterHome() {
    if (!readConsent()) return showPolicy();
    ['v39-first-screen', 'privacy-policy-modal', 'aseel-v56-startup-splash', 'v57-permission-onboarding'].forEach(id => setLayerHidden($(id), true));
    doc.body.style.overflow = '';
    doc.body.style.pointerEvents = 'auto';
    let switched = false;
    try {
      if (typeof root.switchTab === 'function') {
        root.switchTab('home');
        switched = true;
      }
    } catch (error) { console.warn('[55.5] home route fallback:', error?.message || error); }
    // A safe local fallback if an old router wrapper throws or fails to activate Home.
    const home = $('tab-home');
    if (home && !home.classList.contains('active')) {
      doc.querySelectorAll('.tab-section.active').forEach(node => node.classList.remove('active'));
      home.classList.add('active');
      switched = true;
    }
    doc.querySelectorAll('#v39-first-screen, #privacy-policy-modal').forEach(node => {
      if (node && !node.hidden) setLayerHidden(node, true);
    });
    try { root.renderHomeItems?.(); } catch (error) { console.warn('[55.5] home products postponed:', error?.message || error); }
    try { root.renderMenu?.(); } catch (error) { console.warn('[55.5] menu render postponed:', error?.message || error); }
    root.dispatchEvent(new CustomEvent('aseel:main-ui-ready', { detail: { version: '55.6.0', switched } }));
    return true;
  }

  function acceptPolicy() {
    const check = $('policy-consent-check-v21');
    const status = $('policy-read-hint-v21');
    if (!check?.checked) {
      if (status) status.textContent = 'فعّل مربع الموافقة أولاً حتى نتمكن من فتح التطبيق.';
      return false;
    }
    try {
      localStorage.setItem(POLICY_KEY, JSON.stringify({
        version: POLICY_VERSION,
        acceptedAt: new Date().toISOString(),
        policyUpdatedAt: '2026-12-22'
      }));
    } catch (error) {
      // The checkbox is still an explicit consent; continue for this session only.
      root.__ASEEL_55_5_CONSENT_SESSION__ = true;
      console.warn('[55.10] Consent will remain session-only because local storage is unavailable.', error);
      if (status) status.textContent = 'تم قبول الموافقة لهذه الجلسة. قد يطلب التطبيق الموافقة مجدداً عند فتحه لاحقاً.';
    }
    return enterHome();
  }

  function bootStartup() {
    // Native Android startup is owned exclusively by APP_STARTUP_GATE_V55_11.js.
    // Running this legacy coordinator as well invokes switchTab + full synchronous
    // home/menu renders more than once and blocks the WebView main thread.
    if (isNativeAndroid()) {
      root.__ASEEL_55_5_LEGACY_STARTUP_SKIPPED__ = true;
      root.__ASEEL_55_5_NATIVE_STARTUP_OWNER__ = 'APP_STARTUP_GATE_V55_11.js';
      return;
    }
    // Retain the branded circular-chef welcome screen beneath the privacy dialog.
    const welcome = $('v39-first-screen');
    if (welcome) setLayerHidden(welcome, false);
    const splash = $('aseel-v56-startup-splash');
    if (splash) {
      splash.style.pointerEvents = 'none';
      setLayerHidden(splash, true);
      splash.remove();
    }
    root.showPrivacyPolicyV21 = showPolicy;
    root.closePrivacyPolicyV21 = () => readConsent() ? enterHome() : showPolicy();
    root.acceptPolicyV21 = acceptPolicy;
    root.extra21HasConsent = readConsent;
    root.checkPolicyReachedEndV21 = () => {};
    root.updatePolicyConsentButtonV21 = () => {
      const check = $('policy-consent-check-v21'), button = $('policy-accept-v21');
      if (button) button.disabled = !(check && check.checked);
    };
    const check = $('policy-consent-check-v21');
    const accept = $('policy-accept-v21');
    if (check) {
      check.disabled = false;
      check.addEventListener('change', () => root.updatePolicyConsentButtonV21());
    }
    if (accept) {
      accept.type = 'button';
      accept.onclick = acceptPolicy;
      accept.disabled = !(check && check.checked);
    }
    // Window capture runs before the legacy document-level capture handler in 55.3/55.4.
    root.addEventListener('click', event => {
      const target = event.target;
      if (!target?.closest) return;
      if (target.closest('#policy-accept-v21')) {
        event.preventDefault(); event.stopPropagation(); event.stopImmediatePropagation();
        acceptPolicy(); return;
      }
      if (target.closest('#v39-policy-open')) {
        event.preventDefault(); event.stopPropagation(); event.stopImmediatePropagation();
        showPolicy();
      }
    }, true);
    if (readConsent()) enterHome(); else showPolicy();
  }

  /* Packaged image resolver: always resolve relative to the deployed app path. */
  function localAsset(path) {
    try { return new URL(String(path || '').replace(/^\/+/, ''), doc.baseURI).href; }
    catch (_) { return ''; }
  }
  function inferAsset(itemOrAlt) {
    if (itemOrAlt && typeof itemOrAlt === 'object') {
      try {
        const mapped = root.v55ResolveMenuImage?.(itemOrAlt, true);
        if (mapped) return mapped;
      } catch (_) {}
    }
    const raw = typeof itemOrAlt === 'string'
      ? itemOrAlt
      : [itemOrAlt?.name, itemOrAlt?.title, itemOrAlt?.description, itemOrAlt?.category].filter(Boolean).join(' ');
    const value = String(raw || '').normalize('NFKC').toLowerCase().replace(/[أإآ]/g,'ا').replace(/ة/g,'ه').replace(/ى/g,'ي');
    if (/مساعد|روبوت|robot/.test(value)) return ASSETS.robot;
    if (/شيف|شعار|chef|logo/.test(value)) return ASSETS.chef;
    // Main ingredient wins: boiled-potato plates that include egg still use the potato photo.
    if (/بطاط.*مسلوق|مسلوق.*بطاط/.test(value)) return ASSETS.potato;
    if (/بيض|egg/.test(value)) return ASSETS.egg;
    if (/شرائح|رقائق|مدور/.test(value)) return ASSETS.slices;
    if (/شيبس|شبس|بطاط.*(مقلي|اصابع)|fries/.test(value)) return ASSETS.fries;
    if (/سلطه|سلطة|salad/.test(value)) return ASSETS.salad;
    if (/صوص|اضاف|إضاف|سحاوق|كاتشب|ثوميه/.test(value)) return ASSETS.sauces;
    if (/شاي|شاهي|tea/.test(value)) return ASSETS.tea;
    if (/سمبوس|سامبوس/.test(value)) return ASSETS.samosa;
    if (/عصير|مشروب|juice|ليمون/.test(value)) return ASSETS.juice;
    if (/سندوتش|ساندوتش|ساندويتش|sandwich/.test(value)) return ASSETS.sandwich;
    if (/فلافل|طعمية|falafel/.test(value)) return ASSETS.falafel;
    if (/اضاف|إضاف/.test(value)) return ASSETS.addon;
    return '';
  }
  function findItemForImage(img) {
    const card = img.closest?.('[data-v42-item-id]');
    const id = card?.getAttribute('data-v42-item-id');
    const rows = Array.isArray(root.appItems) ? root.appItems : [];
    if (id) return rows.find(row => String(row.id) === String(id)) || { name: img.alt || '' };
    const alt = String(img.alt || '').trim();
    return rows.find(row => String(row.name || '').trim() === alt) || { name: alt };
  }
  function patchImage(img) {
    if (!img || img.tagName !== 'IMG') return;
    const item = findItemForImage(img);
    const old = String(img.getAttribute('src') || '').trim();
    if (!old) {
      const candidate = inferAsset(item);
      if (candidate) img.src = localAsset(candidate);
    } else if (!/^(https?:|data:|blob:)/i.test(old) && !/^(?:\/|\.\/|\.\.\/)/.test(old)) {
      img.src = localAsset(old);
    }
    if (img.closest?.('#home-items-grid, #menu-items-grid, .product-card')) {
      img.loading = 'eager';
      img.decoding = 'async';
    }
  }
  function onImageError(event) {
    const img = event.target;
    if (!img || img.tagName !== 'IMG' || img.dataset.aseel55FallbackDone === '1') return;
    img.dataset.aseel55FallbackDone = '1';
    const item = findItemForImage(img);
    let fallback = '';
    try { fallback = root.v55ResolveMenuImage?.(item, true) || ''; } catch (_) {}
    if (!fallback) fallback = inferAsset(item) || inferAsset(img.alt);
    fallback = /^(?:https?:|data:|blob:)/i.test(String(fallback)) ? fallback : (localAsset(fallback) || fallback);
    const current = String(img.currentSrc || img.src || '');
    if (fallback && !current.includes(fallback)) {
      img.dataset.aseel55FallbackDone = '2';
      img.src = fallback;
      return;
    }
    const emoji = doc.createElement('span');
    emoji.className = 'aseel55-image-fallback-emoji';
    emoji.setAttribute('role', 'img');
    emoji.setAttribute('aria-label', item?.name || img.alt || 'صنف');
    emoji.textContent = item?.emoji || (/بيض/.test(img.alt || '') ? '🥚' : /بطاط|شيبس|شبس/.test(img.alt || '') ? '🍟' : '🍽️');
    img.replaceWith(emoji);
  }
  doc.addEventListener('error', onImageError, true);

  function refreshPackagedImages() {
    const rows = Array.isArray(root.appItems) ? root.appItems : [];
    rows.forEach(item => {
      if (!item || typeof item !== 'object') return;
      const current = String(item.img || item.image || '').trim();
      // Prefer owner-supplied cloud/data images. For bundled/empty paths use the matching packaged item photo.
      if (/^(https?:|data:|blob:)/i.test(current)) return;
      const match = inferAsset(item);
      if (match) item.img = /^(https?:|data:|blob:)/i.test(String(match)) ? match : localAsset(match);
      else if (current) item.img = localAsset(current);
    });
    doc.querySelectorAll('img').forEach(patchImage);
    // Native startup/menu routing has a single owner. Image data is normalized
    // above and newly inserted images are handled by imageObserver; repainting
    // both full grids here duplicates startup rendering and blocks WebView.
    if (!isNativeAndroid()) {
      try { root.renderHomeItems?.(); } catch (_) {}
      try { root.renderMenu?.(); } catch (_) {}
    }
  }
  const imageObserver = new MutationObserver(records => {
    for (const record of records) for (const node of record.addedNodes || []) {
      if (node.nodeType !== 1) continue;
      if (node.tagName === 'IMG') patchImage(node);
      node.querySelectorAll?.('img').forEach(patchImage);
    }
  });
  if (doc.body) imageObserver.observe(doc.body, { childList: true, subtree: true });

  /* Unified settings screen — green/gold/light cards, split into useful sections. */
  function addSettingsStyles() {
    if ($('aseel-v555-settings-style')) return;
    const style = doc.createElement('style');
    style.id = 'aseel-v555-settings-style';
    style.textContent = `
      #v555-settings-overlay{position:fixed;top:0;right:0;bottom:0;left:0;inset:0;z-index:60000;display:none;align-items:center;justify-content:center;padding:12px;background:rgba(2,15,12,.78);backdrop-filter:blur(7px);direction:rtl}
      #v555-settings-overlay.open{display:flex}
      #v555-settings-overlay .v555-sheet{width:min(100%,580px);max-height:94vh;max-height:94dvh;overflow:auto;background:#f8faf7;color:#18251e;border:2px solid #d5b44a;border-radius:23px;box-shadow:0 24px 80px #0009;padding:14px;direction:rtl}
      #v555-settings-overlay .v555-head{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:5px 2px 12px;border-bottom:1px solid #dce5dc}
      #v555-settings-overlay .v555-brand{font-size:18px;font-weight:1000;color:#064e3b}
      #v555-settings-overlay .v555-close{width:40px;height:40px;border:0;border-radius:12px;background:#7f1d1d;color:#fff;font-size:23px;font-weight:900}
      #v555-settings-overlay .v555-intro{font-size:11px;color:#52645a;line-height:1.9;padding:10px 2px}
      #v555-settings-overlay .v555-tabs{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:7px;margin:5px 0 12px}
      #v555-settings-overlay .v555-tab{min-height:48px;border:1px solid #c8d6cb;border-radius:12px;background:#e8f0e8;color:#204b38;padding:7px 5px;font-size:11px;font-weight:1000}
      #v555-settings-overlay .v555-tab.active{background:#075b43;color:#fff;border-color:#d4af37;box-shadow:0 3px 12px #064e3b22}
      #v555-settings-overlay .v555-page{display:none;gap:10px}
      #v555-settings-overlay .v555-page.active{display:grid}
      #v555-settings-overlay .v555-card{background:#fff;border:1px solid #dbe5dc;border-radius:15px;padding:12px;box-shadow:0 3px 12px #052e1610}
      #v555-settings-overlay .v555-card h3{color:#075b43;font-size:14px;font-weight:1000;margin:0 0 8px;padding-bottom:8px;border-bottom:1px solid #e3ebe3}
      #v555-settings-overlay .v555-note{color:#5b6b60;font-size:11px;line-height:1.9;margin:7px 0}
      #v555-settings-overlay .v555-row{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:9px 0;border-bottom:1px dashed #e5e7eb}
      #v555-settings-overlay .v555-row:last-child{border-bottom:0}
      #v555-settings-overlay .v555-row b{display:block;color:#20362a;font-size:12px}
      #v555-settings-overlay .v555-row small{display:block;color:#68786d;font-size:10px;line-height:1.7;margin-top:3px}
      #v555-settings-overlay .v555-btn{display:inline-flex;align-items:center;justify-content:center;gap:7px;min-height:43px;padding:9px 12px;border:1px solid #b9cebf;border-radius:11px;background:#e8f1e9;color:#075b43;font-size:11px;font-weight:1000;cursor:pointer}
      #v555-settings-overlay .v555-btn.primary{background:#075b43;color:#fff;border-color:#d4af37}
      #v555-settings-overlay .v555-btn.gold{background:#e3bd4a;color:#332708;border-color:#b48b23}
      #v555-settings-overlay .v555-btn.danger{background:#fff0ed;color:#991b1b;border-color:#fecaca}
      #v555-settings-overlay .v555-btn:disabled{opacity:.48;cursor:not-allowed}
      #v555-settings-overlay .v555-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
      #v555-settings-overlay .v555-field{width:100%;min-height:42px;border:1px solid #cbd5cc;border-radius:10px;background:#fff;color:#183226;padding:9px;font-size:12px}
      #v555-settings-overlay .v555-status{padding:9px 10px;border-radius:10px;background:#f0f7f1;border:1px solid #d7e5d9;color:#385445;font-size:11px;line-height:1.8}
      #v555-settings-overlay .v555-switch{min-width:106px;min-height:42px;border:1px solid #94a3a0;border-radius:999px;background:#e5e7eb;color:#374151;font-size:11px;font-weight:1000;padding:8px 12px}
      #v555-settings-overlay .v555-switch[data-on="1"]{background:#dcfce7;color:#166534;border-color:#16a34a}
      #v555-settings-overlay .v555-footer{display:flex;gap:8px;margin-top:12px;padding-top:11px;border-top:1px solid #dce5dc}
      #v555-settings-overlay .v555-footer .v555-btn{flex:1}
      .aseel55-image-fallback-emoji{display:flex!important;align-items:center!important;justify-content:center!important;width:100%!important;min-height:90px!important;font-size:42px!important;background:#f1f5f9!important;border-radius:12px!important}
      @media(max-width:390px){#v555-settings-overlay .v555-tabs{grid-template-columns:repeat(2,minmax(0,1fr))}#v555-settings-overlay .v555-sheet{padding:10px}}
    `;
    doc.head.appendChild(style);
  }

  function userSnapshot() {
    try { return typeof currentUser !== 'undefined' ? currentUser : root.currentUser || null; }
    catch (_) { return root.currentUser || null; }
  }
  function accountName() { const user = userSnapshot(); return user?.name || user?.full_name || 'زائر'; }
  function accountRole() { const user = userSnapshot(); return user?.role === 'owner' || user?.role === 'admin' ? 'الإدارة' : user?.role === 'customer' ? 'عميل' : user?.role === 'worker' ? 'عامل' : 'زائر'; }
  function accountPhone() { const user = userSnapshot(); return user?.phone || user?.email || 'لم يتم تسجيل الدخول'; }

  function settingsMarkup() {
    const user = userSnapshot();
    const name = esc(accountName());
    const version = esc(root.ASEEL_RELEASE?.version || '55.6.0');
    const logged = !!user;
    return `
      <div class="v555-head"><div><div class="v555-brand" id="v555-settings-title">إعدادات المتميز الأصيل</div><small style="color:#718078;font-size:10px">تحكم واضح في الحساب والجهاز والتطبيق</small></div><button id="v555-close" class="v555-close" type="button" aria-label="إغلاق الإعدادات">×</button></div>
      <p class="v555-intro">رتّبنا الإعدادات إلى أقسام مستقلة. كل زر يوضح حالته، وأذونات Android التي لا يمكن للتطبيق سحبها ستظهر لك طريقة إدارتها من الهاتف.</p>
      <nav class="v555-tabs" aria-label="أقسام الإعدادات">
        <button class="v555-tab active" type="button" data-page="general">👤 عام والحساب</button>
        <button class="v555-tab" type="button" data-page="permissions">🔐 الأذونات</button>
        <button class="v555-tab" type="button" data-page="display">🎨 إعدادات العرض</button>
        <button class="v555-tab" type="button" data-page="privacy">🛡️ الخصوصية</button>
        <button class="v555-tab" type="button" data-page="application">📱 التطبيق</button>
        <button class="v555-tab" type="button" data-page="help">❔ المساعدة</button>
      </nav>
      <div class="v555-page active" data-page-body="general">
        <section class="v555-card"><h3>بيانات الحساب</h3><div class="v555-row"><div><b>الاسم</b><small>${name}</small></div><span class="v555-status">${logged ? accountRole() : 'زائر'}</span></div><div class="v555-row"><div><b>رقم الهاتف / البريد</b><small>${esc(accountPhone())}</small></div></div><p class="v555-note">صورة الحساب تحفظ محلياً على هذا الجهاز في الوقت الحالي، وتظهر بعد تسجيل الدخول.</p><div class="v555-grid"><button id="v555-gallery" class="v555-btn primary" type="button">🖼️ اختيار صورة من المعرض</button><button id="v555-camera-photo" class="v555-btn" type="button">📷 التقاط صورة بالكاميرا</button></div><input id="v555-profile-file" type="file" accept="image/*" hidden><input id="v555-camera-file" type="file" accept="image/*" capture="environment" hidden><p id="v555-photo-status" class="v555-status" role="status">اختر صورة من هاتفك. لا يطلب التطبيق صلاحية المعرض إلا للصورة التي تختارها.</p></section>
        <section class="v555-card"><h3>الخصوصية والمعلومات</h3><button id="v555-policy" class="v555-btn" type="button">📄 سياسة الخصوصية</button><p class="v555-note">تجد سياسة الخصوصية والشروط هنا. استعادة كلمة المرور تبقى في مكانها المخصص داخل صفحة تسجيل الدخول فقط.</p></section>
      </div>
      <div class="v555-page" data-page-body="permissions">
        <section class="v555-card"><h3>الإشعارات</h3><div class="v555-row"><div><b>إشعارات هذا الجهاز</b><small id="v555-notification-description">جارٍ فحص إذن المتصفح وتسجيل الجهاز…</small></div><button id="v555-notification-toggle" type="button" class="v555-switch" data-on="0">متوقفة</button></div><p id="v555-notification-status" class="v555-status" role="status">يعمل هذا المفتاح على تفعيل أو إيقاف تسجيل الجهاز في خدمة الإشعارات. إذن Android النهائي يمكن تغييره من إعدادات الهاتف.</p></section>
        <section class="v555-card"><h3>الكاميرا والمعرض</h3><div class="v555-row"><div><b>إذن الكاميرا</b><small id="v555-camera-description">جارٍ فحص الإذن…</small></div><button id="v555-camera-permission" class="v555-btn" type="button">طلب إذن الكاميرا</button></div><div class="v555-row"><div><b>المعرض والصور</b><small>اختيار صورة محددة من منتقي الصور؛ لا يحتاج التطبيق إلى إذن شامل لكل الصور.</small></div><button id="v555-gallery-permission" class="v555-btn" type="button">فتح المعرض</button></div><p class="v555-note">لا يستطيع التطبيق إلغاء إذن الكاميرا الذي منحه Android؛ لإيقافه نهائياً استخدم إعدادات الهاتف ← التطبيقات ← المتميز الأصيل ← الأذونات.</p></section>
        <section class="v555-card"><h3>الموقع الجغرافي</h3><div class="v555-row"><div><b>إذن الموقع</b><small id="v555-location-description">لم يتم فحص الإذن بعد.</small></div><button id="v555-location-check" class="v555-btn" type="button">فحص / طلب الموقع</button></div><p id="v555-location-status" class="v555-status" role="status">لا يتم تشغيل الموقع في الخلفية. لا يتم تحديده إلا عند ضغطك على هذا الزر أو اختيار الموقع من صفحة الطلب.</p></section>
        <section class="v555-card"><h3>الدخول بالبصمة أو مفتاح المرور</h3><p class="v555-note">يستخدم الجهاز وسيلة التحقق المتاحة مثل البصمة أو الوجه أو قفل الشاشة. هذا الخيار مرتبط بالحساب الحالي، ولا يغيّر كلمة المرور.</p><div class="v555-row"><div><b>حالة الدخول بالبصمة</b><small id="v50-passkey-status">جارٍ فحص الحساب…</small></div><button id="v50-passkey-toggle" class="v555-btn primary" type="button" disabled data-enabled="0">تفعيل الدخول بالبصمة</button></div></section>
      </div>
      <div class="v555-page" data-page-body="display">
        <section class="v555-card"><h3>ألوان واجهة التطبيق</h3><label class="v555-row"><span><b>لون الهوية</b><small>اختر لوناً مناسباً لأزرار وتفاصيل الجهاز.</small></span><select id="v555-accent" class="v555-field" style="max-width:145px"><option value="gold">ذهبي</option><option value="green">أخضر</option><option value="blue">أزرق</option><option value="red">أحمر</option></select></label><label class="v555-row"><span><b>نمط العرض</b><small>تفضيل محلي لهذا الجهاز.</small></span><select id="v555-theme" class="v555-field" style="max-width:145px"><option value="dark">داكن</option><option value="black">أسود</option><option value="light">فاتح</option></select></label><label class="v555-row"><span><b>لون الخلفية</b><small>لون خلفية صفحات التطبيق.</small></span><input id="v555-background" class="v555-field" type="color" value="#090e17" style="max-width:75px;padding:4px"></label><label class="v555-row"><span><b>الشعار العلوي</b><small>إظهار الشعار أو إخفاؤه على هذا الجهاز.</small></span><select id="v555-logo" class="v555-field" style="max-width:145px"><option value="visible">إظهار</option><option value="hidden">إخفاء</option></select></label><div class="v555-row"><div><b>حجم الخط</b><small id="v555-font-value">100%</small></div><div class="v555-grid" style="max-width:180px"><button id="v555-font-down" class="v555-btn" type="button">تصغير −</button><button id="v555-font-up" class="v555-btn" type="button">تكبير +</button></div></div><button id="v555-save-display" class="v555-btn primary" style="width:100%;margin-top:10px" type="button">حفظ إعدادات العرض</button><p id="v555-display-status" class="v555-status" role="status">هذه التفضيلات محلية ولا تغيّر مظهر التطبيق عند بقية العملاء.</p></section>
        <section class="v555-card"><h3>اسم الجهاز</h3><input id="v555-device-name" class="v555-field" maxlength="50" placeholder="مثال: هاتفي الرئيسي"><p class="v555-note">يستخدم الاسم للتعرف على هذا الجهاز في بيانات الإشعارات عندما تدعم الخدمة ذلك.</p><button id="v555-save-device" class="v555-btn" type="button" style="width:100%">حفظ اسم الجهاز</button></section>
      </div>
      <div class="v555-page" data-page-body="privacy">
        <section class="v555-card"><h3>الخصوصية والبيانات</h3><button id="v555-open-policy" class="v555-btn primary" style="width:100%" type="button">قراءة سياسة الخصوصية والشروط</button><p class="v555-note">يمكنك مراجعة ما يحفظه التطبيق محلياً وما تتم مزامنته إلى السحابة. بيانات الطلبات والحسابات لا تُحذف من هنا.</p></section>
        <section class="v555-card"><h3>المواقع المحفوظة</h3><p class="v555-note">يمكنك حذف المواقع المفضلة المحفوظة على هذا الجهاز فقط. لن يؤثر ذلك على الطلبات السابقة.</p><button id="v555-clear-locations" class="v555-btn danger" style="width:100%" type="button">حذف المواقع المفضلة من هذا الجهاز</button></section>
      </div>
      <div class="v555-page" data-page-body="application">
        <section class="v555-card"><h3>حالة التطبيق</h3><div class="v555-row"><div><b>الإصدار</b><small>${version}</small></div><span class="v555-status">${navigator.onLine ? 'متصل بالإنترنت' : 'يعمل دون اتصال'}</span></div><div class="v555-row"><div><b>التخزين المحلي</b><small>المنيو والسلة والبيانات المسموح بها تبقى على الجهاز وفق آلية التطبيق.</small></div><span class="v555-status">نشط</span></div><button id="v555-update-app" class="v555-btn primary" style="width:100%" type="button">فحص تحديث ملفات التطبيق وإعادة التحميل</button><p id="v555-update-status" class="v555-status" role="status">لن يتم حذف حسابك أو طلباتك عند تحديث الملفات.</p></section>
      </div>
      <div class="v555-page" data-page-body="help">
        <section class="v555-card"><h3>المساعدة والتشغيل</h3><p class="v555-note">إن لم تظهر الصور، تحقق من اتصال الإنترنت مرة واحدة ثم أعد تحميل ملفات التطبيق. تبقى الصور الأساسية ضمن ملفات الحزمة ويمكن عرضها دون اتصال بعد تنزيلها بنجاح.</p><div class="v555-grid"><button id="v555-refresh-home" class="v555-btn primary" type="button">إعادة تحميل الرئيسية</button><button id="v555-close-help" class="v555-btn" type="button">إغلاق الإعدادات</button></div></section>
      </div>
      <div class="v555-footer"><button id="v555-close-bottom" class="v555-btn" type="button">إغلاق</button><span class="v555-status" style="flex:1;text-align:center">المتميز الأصيل للفلافل</span></div>
    `;
  }

  function ensureSettingsOverlay() {
    addSettingsStyles();
    let overlay = $('v555-settings-overlay');
    if (!overlay) {
      overlay = doc.createElement('div');
      overlay.id = 'v555-settings-overlay';
      overlay.innerHTML = '<section class="v555-sheet" role="dialog" aria-modal="true" aria-labelledby="v555-settings-title"></section>';
      doc.body.appendChild(overlay);
      overlay.addEventListener('click', event => { if (event.target === overlay) closeSettings(); });
    }
    const sheet = overlay.querySelector('.v555-sheet');
    sheet.innerHTML = settingsMarkup();
    overlay.classList.add('open');
    const tabs = [...sheet.querySelectorAll('[data-page]')];
    tabs.forEach(tab => tab.addEventListener('click', () => selectSettingsPage(tab.dataset.page)));
    const closeButtons = ['v555-close','v555-close-bottom','v555-close-help'];
    closeButtons.forEach(id => $(id)?.addEventListener('click', closeSettings));
    bindSettingsActions();
    return overlay;
  }
  function closeSettings() { const overlay = $('v555-settings-overlay'); if (overlay) overlay.classList.remove('open'); }
  function selectSettingsPage(page) {
    const overlay = $('v555-settings-overlay'); if (!overlay) return;
    overlay.querySelectorAll('[data-page]').forEach(tab => tab.classList.toggle('active', tab.dataset.page === page));
    overlay.querySelectorAll('[data-page-body]').forEach(body => body.classList.toggle('active', body.dataset.pageBody === page));
    if (page === 'permissions') refreshPermissionStates();
    if (page === 'display') loadDisplaySettings();
  }
  function setButtonState(button, enabled, onText, offText) {
    if (!button) return;
    button.dataset.on = enabled ? '1' : '0';
    button.setAttribute('aria-pressed', String(!!enabled));
    button.textContent = enabled ? onText : offText;
  }
  function currentPushEnabled() {
    try { return ('Notification' in root) && root.Notification.permission === 'granted' && localStorage.getItem('alaseel_v46_fcm_enabled') === '1'; }
    catch (_) { return false; }
  }
  async function toggleNotifications() {
    const button = $('v555-notification-toggle'), status = $('v555-notification-status');
    if (!button || button.disabled) return;
    button.disabled = true;
    try {
      if (!('Notification' in root)) throw new Error('هذا المتصفح لا يدعم إشعارات الويب.');
      if (root.Notification.permission === 'denied') throw new Error('الإذن مرفوض من Android أو المتصفح. افتح إعدادات الموقع واجعل الإشعارات مسموحة.');
      if (currentPushEnabled()) {
        if (typeof root.v46DisablePushForThisDevice !== 'function') throw new Error('خيار إيقاف تسجيل الجهاز غير متاح في هذه النسخة.');
        status.textContent = 'جارٍ إيقاف تسجيل هذا الجهاز…';
        await root.v46DisablePushForThisDevice();
      } else {
        if (typeof root.v46EnablePush !== 'function') throw new Error('خدمة الإشعارات غير جاهزة حالياً.');
        status.textContent = 'جارٍ طلب إذن الإشعارات وتسجيل هذا الجهاز…';
        const token = await root.v46EnablePush();
        if (!token || localStorage.getItem('alaseel_v46_fcm_enabled') !== '1') throw new Error('لم يؤكد النظام تسجيل هذا الجهاز. تحقق من إعداد Firebase ثم أعد المحاولة.');
      }
      status.textContent = 'تم تحديث خيار إشعارات هذا الجهاز.';
    } catch (error) { status.textContent = error?.message || 'تعذر تغيير إعداد الإشعارات.'; }
    finally { button.disabled = false; refreshPermissionStates(); }
  }
  async function permissionState(name) {
    try { if (root.navigator.permissions?.query) { const result = await root.navigator.permissions.query({ name }); return result.state; } } catch (_) {}
    return 'unknown';
  }
  async function refreshPermissionStates() {
    const push = currentPushEnabled();
    setButtonState($('v555-notification-toggle'), push, 'إيقاف الإشعارات', 'تفعيل الإشعارات');
    const pushDescription = $('v555-notification-description');
    if (pushDescription) {
      const perm = ('Notification' in root) ? root.Notification.permission : 'unsupported';
      pushDescription.textContent = perm === 'denied' ? 'مرفوض من النظام؛ غيّر الإذن من الهاتف.' : perm === 'granted' ? (push ? 'الإذن مسموح والجهاز مسجل لاستقبال الإشعارات.' : 'الإذن مسموح لكن هذا الجهاز غير مسجل حالياً.') : 'لم يُمنح إذن الإشعارات بعد.';
    }
    const camera = await permissionState('camera');
    const cameraDescription = $('v555-camera-description');
    if (cameraDescription) cameraDescription.textContent = camera === 'granted' ? 'مسموح حالياً.' : camera === 'denied' ? 'مرفوض؛ غيّره من إعدادات Android.' : camera === 'prompt' ? 'لم يُطلب بعد.' : 'حالة الإذن غير متاحة من هذا المتصفح.';
    const location = await permissionState('geolocation');
    const locationDescription = $('v555-location-description');
    if (locationDescription) locationDescription.textContent = location === 'granted' ? 'مسموح؛ لا يعمل في الخلفية.' : location === 'denied' ? 'مرفوض؛ يمكن تغييره من إعدادات الموقع.' : location === 'prompt' ? 'لم يُطلب بعد.' : 'لم يتم تحديد الحالة.';
    const pushButton = $('v555-notification-toggle');
    if (pushButton) pushButton.disabled = !('Notification' in root) || root.Notification.permission === 'denied';
  }
  async function requestCamera() {
    const status = $('v555-camera-description');
    try {
      if (!root.navigator.mediaDevices?.getUserMedia) throw new Error('الكاميرا غير متاحة في هذا المتصفح أو يلزم HTTPS.');
      if (status) status.textContent = 'بانتظار إذن الكاميرا…';
      const stream = await root.navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
      stream.getTracks().forEach(track => track.stop());
      if (status) status.textContent = 'تم السماح بالكاميرا. أُغلقت المعاينة فوراً ولم يبدأ تصوير في الخلفية.';
    } catch (error) { if (status) status.textContent = error?.message || 'لم يتم منح إذن الكاميرا.'; }
    refreshPermissionStates();
  }
  function requestLocation() {
    const status = $('v555-location-status');
    if (!root.navigator.geolocation || !root.isSecureContext) {
      if (status) status.textContent = 'تحديد الموقع يحتاج HTTPS وإذن الموقع. يمكنك كتابة العنوان أو استخدام رابط Google Maps يدوياً.';
      return;
    }
    if (status) status.textContent = 'جارٍ طلب الموقع بعد ضغطك…';
    root.navigator.geolocation.getCurrentPosition(position => {
      const accuracy = Math.round(Number(position.coords?.accuracy) || 0);
      if (status) status.textContent = 'تم السماح بالموقع. دقة القراءة التقريبية: ' + accuracy + ' متر. لم يتم حفظ الإحداثيات أو إرسالها من صفحة الإعدادات.';
    }, error => {
      if (status) status.textContent = error?.code === 1 ? 'رفضت إذن الموقع. يمكنك السماح به من إعدادات الموقع أو كتابة عنوانك يدوياً.' : 'تعذر تحديد الموقع الآن. تحقق من GPS والإنترنت وحاول مرة أخرى.';
    }, { enableHighAccuracy: true, timeout: 12000, maximumAge: 30000 });
  }
  async function saveProfilePhoto(file) {
    const status = $('v555-photo-status');
    try {
      if (!file || !String(file.type || '').startsWith('image/')) throw new Error('اختر ملف صورة صالحاً.');
      const user = userSnapshot();
      if (!user) throw new Error('سجّل الدخول بحسابك أولاً حتى تحفظ الصورة ضمن ملفك الشخصي.');
      let dataUrl = '';
      if (typeof compressImage === 'function' && typeof fileAsDataUrl === 'function') {
        const compressed = await compressImage(file, 1000, .78);
        dataUrl = await fileAsDataUrl(compressed);
      } else {
        dataUrl = await new Promise((resolve, reject) => {
          const reader = new FileReader(); reader.onload = () => resolve(String(reader.result || ''));
          reader.onerror = () => reject(new Error('تعذر قراءة الصورة من المعرض.')); reader.readAsDataURL(file);
        });
      }
      if (!dataUrl.startsWith('data:image/')) throw new Error('تعذر تجهيز ملف الصورة.');
      user.profilePic = dataUrl;
      localStorage.setItem('almutamayiz_user_v9', JSON.stringify(user));
      try {
        if (Array.isArray(customersDB)) {
          const customer = customersDB.find(row => String(row.phone || '') === String(user.phone || ''));
          if (customer) { customer.profilePic = dataUrl; localStorage.setItem('almutamayiz_customers_v9', JSON.stringify(customersDB)); }
        }
      } catch (_) {}
      try { root.applyUserSession?.(); } catch (_) {}
      if (status) status.textContent = 'تم حفظ صورة الحساب على هذا الجهاز.';
    } catch (error) { if (status) status.textContent = error?.message || 'تعذر حفظ الصورة.'; }
  }
  function pickPhoto(camera) {
    const input = $(camera ? 'v555-camera-file' : 'v555-profile-file');
    if (!input) return;
    input.onchange = () => { const file = input.files?.[0]; if (file) saveProfilePhoto(file); input.value = ''; };
    input.click();
  }
  function loadDisplaySettings() {
    const accent = $('v555-accent'), theme = $('v555-theme'), background = $('v555-background'), logo = $('v555-logo'), name = $('v555-device-name');
    if (accent) accent.value = localStorage.getItem(DEVICE_KEYS.accent) || 'gold';
    if (theme) theme.value = localStorage.getItem(DEVICE_KEYS.theme) || 'dark';
    if (background) background.value = localStorage.getItem(DEVICE_KEYS.background) || '#090e17';
    if (logo) logo.value = localStorage.getItem(DEVICE_KEYS.logo) || 'visible';
    if (name) name.value = localStorage.getItem('aseel_v56_device_name') || '';
    const size = Number(localStorage.getItem(DEVICE_KEYS.font) || 1);
    const label = $('v555-font-value'); if (label) label.textContent = Math.round(size * 100) + '%';
  }
  function changeFont(delta) {
    const old = Number(localStorage.getItem(DEVICE_KEYS.font) || 1);
    const next = Math.min(1.35, Math.max(.85, Number((old + delta).toFixed(2))));
    localStorage.setItem(DEVICE_KEYS.font, String(next));
    doc.documentElement.style.fontSize = (next * 16) + 'px';
    const label = $('v555-font-value'); if (label) label.textContent = Math.round(next * 100) + '%';
  }
  function saveDisplay() {
    const accent = $('v555-accent')?.value || 'gold';
    const theme = $('v555-theme')?.value || 'dark';
    const background = $('v555-background')?.value || '#090e17';
    const logo = $('v555-logo')?.value || 'visible';
    try {
      localStorage.setItem(DEVICE_KEYS.accent, accent);
      localStorage.setItem(DEVICE_KEYS.theme, theme);
      localStorage.setItem(DEVICE_KEYS.background, background);
      localStorage.setItem(DEVICE_KEYS.logo, logo);
      root.v56ApplyDeviceStyle?.();
      doc.documentElement.dataset.v555Appearance = theme;
      doc.documentElement.dataset.v555Accent = accent;
      doc.documentElement.style.setProperty('--v555-background', background);
      const accents = { gold:'#d4af37', green:'#059669', blue:'#2563eb', red:'#dc2626' };
      doc.documentElement.style.setProperty('--v555-accent-color', accents[accent] || accents.gold);
      doc.documentElement.style.setProperty('--aseel-device-accent', accents[accent] || accents.gold);
      if (theme === 'light') {
        doc.body.style.setProperty('background-color', '#f4f7f2', 'important');
        doc.body.style.setProperty('color', '#1f2937', 'important');
        doc.documentElement.style.colorScheme = 'light';
      } else {
        doc.body.style.setProperty('background-color', theme === 'black' ? '#000000' : background, 'important');
        doc.body.style.setProperty('color', '#f8fafc', 'important');
        doc.documentElement.style.colorScheme = 'dark';
      }
      const status = $('v555-display-status'); if (status) status.textContent = 'تم حفظ ألوان العرض والخط والشعار لهذا الجهاز.';
    } catch (_) { const status = $('v555-display-status'); if (status) status.textContent = 'تعذر حفظ إعدادات العرض على هذا الجهاز.'; }
  }
  function bindSettingsActions() {
    $('v555-gallery')?.addEventListener('click', () => pickPhoto(false));
    $('v555-gallery-permission')?.addEventListener('click', () => pickPhoto(false));
    $('v555-camera-photo')?.addEventListener('click', () => pickPhoto(true));
    $('v555-camera-permission')?.addEventListener('click', requestCamera);
    $('v555-location-check')?.addEventListener('click', requestLocation);
    $('v555-notification-toggle')?.addEventListener('click', toggleNotifications);
    const openPolicy = () => { closeSettings(); showPolicy(); };
    $('v555-policy')?.addEventListener('click', openPolicy);
    $('v555-open-policy')?.addEventListener('click', openPolicy);
    $('v555-clear-locations')?.addEventListener('click', () => {
      if (!confirm('سيتم حذف المواقع المفضلة المحفوظة على هذا الجهاز فقط. لن تُحذف الطلبات السابقة. متابعة؟')) return;
      ['aseel_saved_delivery_locations_v56','alaseel_v39_selected_delivery_location'].forEach(key => localStorage.removeItem(key));
      $('v555-clear-locations').textContent = 'تم حذف المواقع المحفوظة';
    });
    $('v555-update-app')?.addEventListener('click', async () => {
      const status = $('v555-update-status');
      try {
        if ('serviceWorker' in navigator) {
          const registrations = await navigator.serviceWorker.getRegistrations();
          await Promise.all(registrations.map(registration => registration.update().catch(() => null)));
        }
        if (status) status.textContent = 'تم طلب فحص ملفات التطبيق. سيعاد تحميل الصفحة الآن دون حذف بيانات الحساب أو الطلبات.';
        setTimeout(() => root.location.reload(), 700);
      } catch (_) { if (status) status.textContent = 'تعذر فحص التحديث الآن. أعد المحاولة بعد عودة الاتصال.'; }
    });
    $('v555-refresh-home')?.addEventListener('click', () => {
      closeSettings();
      try { root.renderHomeItems?.(); root.renderMenu?.(); root.switchTab?.('home'); } catch (_) {}
    });
    $('v555-save-display')?.addEventListener('click', saveDisplay);
    $('v555-font-down')?.addEventListener('click', () => changeFont(-.05));
    $('v555-font-up')?.addEventListener('click', () => changeFont(.05));
    $('v555-save-device')?.addEventListener('click', () => {
      try { localStorage.setItem('aseel_v56_device_name', String($('v555-device-name')?.value || '').trim().slice(0,50)); const status = $('v555-display-status'); if (status) status.textContent = 'تم حفظ اسم الجهاز.'; } catch (_) {}
    });
    const passkey = $('v50-passkey-toggle');
    if (passkey) {
      if (typeof v50InitPasskeySettings === 'function') v50InitPasskeySettings();
      else { passkey.disabled = true; $('v50-passkey-status').textContent = 'خدمة مفتاح المرور غير متاحة في هذا المتصفح.'; }
    }
    refreshPermissionStates();
    loadDisplaySettings();
  }
  function openSettings() { ensureSettingsOverlay(); selectSettingsPage('general'); }
  root.v45OpenSettings = openSettings;
  root.v555OpenSettings = openSettings;
  root.v555CloseSettings = closeSettings;

  // Reapply the saved device look (the earlier 55.4 CSS forced blue regardless of selection).
  function applySavedAppearance() {
    const theme = localStorage.getItem(DEVICE_KEYS.theme) || 'dark';
    const accent = localStorage.getItem(DEVICE_KEYS.accent) || 'gold';
    const background = localStorage.getItem(DEVICE_KEYS.background) || '#090e17';
    doc.documentElement.dataset.v555Appearance = theme;
    doc.documentElement.dataset.v555Accent = accent;
    const accents = { gold:'#d4af37', green:'#059669', blue:'#2563eb', red:'#dc2626' };
    doc.documentElement.style.setProperty('--v555-background', background);
    doc.documentElement.style.setProperty('--v555-accent-color', accents[accent] || accents.gold);
    doc.documentElement.style.setProperty('--aseel-device-accent', accents[accent] || accents.gold);
    root.v56ApplyDeviceStyle?.();
    if (theme === 'light') { doc.body.style.setProperty('background-color', '#f4f7f2', 'important'); doc.body.style.setProperty('color', '#1f2937', 'important'); doc.documentElement.style.colorScheme='light'; }
    else { doc.body.style.setProperty('background-color', theme === 'black' ? '#000000' : background, 'important'); doc.body.style.setProperty('color', '#f8fafc', 'important'); doc.documentElement.style.colorScheme='dark'; }
  }
  function bindSettingsLauncher() {
    const original = root.v45OpenSettings;
    root.v45OpenSettings = openSettings;
    const oldButton = $('v5490-settings-sidebar-button');
    if (oldButton) oldButton.onclick = event => { event?.preventDefault?.(); openSettings(); };
    doc.addEventListener('click', event => {
      const button = event.target?.closest?.('#v5490-settings-sidebar-button, #v56-public-settings-button');
      if (button) { event.preventDefault(); event.stopImmediatePropagation(); openSettings(); }
    }, true);
    if (!doc.documentElement.dataset.v555EscapeBound) {
      doc.documentElement.dataset.v555EscapeBound = '1';
      doc.addEventListener('keydown', event => { if (event.key === 'Escape' && $('v555-settings-overlay')?.classList.contains('open')) closeSettings(); });
    }
  }

  function boot() {
    bootStartup();
    addSettingsStyles();
    bindSettingsLauncher();
    applySavedAppearance();
    refreshPackagedImages();
    // Android renders the home once through APP_STARTUP_GATE_V55_11 and the
    // menu on demand through APP_ANDROID_SAFE_INTERACTIONS. The image observer
    // covers later DOM insertions, so repeated 350/1100ms full refreshes are
    // needed only by the legacy browser/PWA startup path.
    if (!isNativeAndroid()) {
      setTimeout(refreshPackagedImages, 350);
      setTimeout(refreshPackagedImages, 1100);
    }
    // Enter Home once after the existing app scripts have completed their DOM boot.
    // Repeated forced routing caused tab changes to be overwritten during startup.
    if (!isNativeAndroid() && readConsent()) requestAnimationFrame(() => { if (readConsent()) enterHome(); });
    root.addEventListener('pageshow', () => {
      // APP_STARTUP_GATE_V55_11.js owns the native Android route after pageshow too.
      // Keep the legacy pageshow re-entry only for PWA/browser sessions.
      if (!isNativeAndroid()) {
        if (readConsent()) enterHome(); else showPolicy();
      }
      const splash = $('aseel-v56-startup-splash'); if (splash) { splash.style.pointerEvents = 'none'; setLayerHidden(splash, true); }
      refreshPackagedImages();
    });
  }
  // Defer scripts execute while readyState is often 'interactive', before DOMContentLoaded.
  // Wait for DOMContentLoaded so earlier inline startup guards bind first, then this final coordinator overrides them.
  if (doc.readyState === 'loading' || doc.readyState === 'interactive') doc.addEventListener('DOMContentLoaded', boot, { once: true });
  else boot();
})(window, document);
